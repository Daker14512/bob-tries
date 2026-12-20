"""Live / paper trading loop.

- Every `poll_seconds`: read the last price and close the position if stop-loss / take-profit is hit.
- When a new candle closes: rebuild the strategy on closed candles only, apply exit signal,
  break-even / trailing stop, then open a new trade on a fresh signal.
State (open position, daily equity) is saved to a JSON file so a restart does not lose the trade.
"""
import json
import logging
import os
import time
from datetime import datetime, timezone

import requests

from .exchange import PUBLIC_SPOT_DATA, Binance, BinanceError
from .risk import Position, RiskManager
from .strategies import build

log = logging.getLogger("bot")


class Notifier:
    def __init__(self, cfg):
        t = cfg.get("telegram") or {}
        self.token = os.getenv("TELEGRAM_TOKEN") or t.get("token")
        self.chat = os.getenv("TELEGRAM_CHAT_ID") or t.get("chat_id")

    def __call__(self, msg):
        log.info(msg)
        if self.token and self.chat:
            try:
                requests.post(f"https://api.telegram.org/bot{self.token}/sendMessage",
                              data={"chat_id": self.chat, "text": msg}, timeout=5)
            except requests.RequestException as e:
                log.warning("telegram: %s", e)


class Trader:
    def __init__(self, cfg: dict, mode: str):
        assert mode in ("paper", "live")
        self.cfg, self.mode = cfg, mode
        self.symbol, self.interval = cfg["symbol"], cfg["interval"]
        self.market = cfg.get("market", "spot")
        self.allow_short = self.market == "futures" and cfg.get("allow_short", True)
        self.rm = RiskManager(cfg)
        self.notify = Notifier(cfg)
        self.state_file = cfg.get("state_file", f"state_{mode}_{self.symbol}.json")
        self.fee = cfg.get("backtest", {}).get("fee", 0.001)

        if mode == "live":
            key, sec = os.getenv("BINANCE_API_KEY", ""), os.getenv("BINANCE_API_SECRET", "")
            if not key or not sec:
                raise SystemExit("Set BINANCE_API_KEY and BINANCE_API_SECRET environment variables.")
            if not cfg.get("testnet", True) and os.getenv("I_UNDERSTAND_REAL_MONEY") != "yes":
                raise SystemExit("testnet=false trades REAL money. Set I_UNDERSTAND_REAL_MONEY=yes to continue.")
            self.ex = Binance(self.market, cfg.get("testnet", True), key, sec, cfg.get("base_url"))
            self.ex.sync_time()
            if self.market == "futures":
                if self.ex.hedge_mode():
                    raise SystemExit("Account is in Hedge Mode. Switch Futures to One-way Mode (Preferences) first.")
                self.ex.set_margin_type(self.symbol, cfg.get("margin_type", "ISOLATED"))
                self.ex.set_leverage(self.symbol, cfg.get("leverage", 1))
            self.data_base = None
        else:  # paper: real public prices, simulated fills
            self.ex = Binance(self.market, False)
            self.data_base = PUBLIC_SPOT_DATA if self.market == "spot" else None

        self.state = self._load()

    # ---------- state ----------
    def _load(self):
        if os.path.exists(self.state_file):
            with open(self.state_file) as f:
                s = json.load(f)
            if s.get("pos"):
                s["pos"] = Position(**s["pos"])
            return s
        return {"pos": None, "last_bar": None, "day": None, "day_equity": None,
                "paper_equity": self.cfg.get("paper_equity", 1000.0), "blocked": False}

    def _save(self):
        s = dict(self.state)
        s["pos"] = s["pos"].to_dict() if s["pos"] else None
        tmp = self.state_file + ".tmp"
        with open(tmp, "w") as f:
            json.dump(s, f, indent=2)
        os.replace(tmp, self.state_file)

    # ---------- account ----------
    def equity(self, price: float) -> float:
        pos = self.state["pos"]
        if self.mode == "paper":
            unreal = (price - pos.entry) * pos.qty * pos.side if pos else 0
            return self.state["paper_equity"] + unreal
        if self.market == "futures":
            return self.ex.futures_equity(self.ex.filters(self.symbol)["quote"])
        f = self.ex.filters(self.symbol)
        return self.ex.balance(f["quote"]) + self.ex.balance(f["base"]) * price

    # ---------- orders ----------
    def _open(self, side: int, price: float, atr: float):
        eq = self.equity(price)
        pos = self.rm.open(side, price, atr, eq, datetime.now(timezone.utc).isoformat())
        if not pos:
            log.warning("signal skipped: no valid size (or stop beyond liquidation price - lower the leverage)")
            return
        if self.mode == "live":
            qty = self.ex.round_qty(self.symbol, pos.qty)
            f = self.ex.filters(self.symbol)
            if self.market == "spot":   # cannot spend more quote than we have
                qty = min(qty, self.ex.round_qty(self.symbol, self.ex.balance(f["quote"]) * 0.995 / price))
            if qty < f["min_qty"] or qty * price < f["min_notional"]:
                log.warning("size %.8f below exchange minimum (min_qty %s, min_notional %s) - skip",
                            qty, f["min_qty"], f["min_notional"])
                return
            r = self.ex.market_order(self.symbol, "BUY" if side == 1 else "SELL", qty)
            fill = float(r.get("avgPrice") or 0) or (float(r["cummulativeQuoteQty"]) / float(r["executedQty"])
                                                     if float(r.get("executedQty", 0)) else price)
            got = float(r.get("executedQty", qty))
            if self.market == "spot":   # commission paid in base asset reduces what we hold
                got -= sum(float(x["commission"]) for x in r.get("fills", []) if x["commissionAsset"] == f["base"])
            # keep the same stop *distance* around the real fill price
            pos.sl += fill - pos.entry
            if pos.tp is not None:
                pos.tp += fill - pos.entry
            pos.entry, pos.qty = fill, got
            self._place_exchange_stop(pos)
        else:
            self.state["paper_equity"] -= self.fee * price * pos.qty
        self.state["pos"] = pos
        self.notify(f"OPEN {'LONG' if side == 1 else 'SHORT'} {self.symbol} qty={pos.qty:.6f} @ {pos.entry:.4f} "
                    f"SL={pos.sl:.4f} TP={pos.tp if pos.tp is None else round(pos.tp, 4)} [{self.mode}]")

    def _close(self, price: float, reason: str):
        pos = self.state["pos"]
        if self.mode == "live":
            self._cancel_exchange_stop(pos)
            f = self.ex.filters(self.symbol)
            if self.market == "futures":
                qty = abs(self.ex.futures_position(self.symbol))
                if qty > 0:
                    r = self.ex.market_order(self.symbol, "SELL" if pos.side == 1 else "BUY",
                                             self.ex.round_qty(self.symbol, qty), reduce_only=True)
                    price = float(r.get("avgPrice") or price)
            else:
                qty = self.ex.round_qty(self.symbol, min(pos.qty, self.ex.balance(f["base"])))
                if qty >= f["min_qty"]:
                    r = self.ex.market_order(self.symbol, "SELL", qty)
                    if float(r.get("executedQty", 0)):
                        price = float(r["cummulativeQuoteQty"]) / float(r["executedQty"])
        pnl = (price - pos.entry) * pos.qty * pos.side - self.fee * price * pos.qty
        if self.mode == "paper":
            self.state["paper_equity"] += pnl   # entry fee was already taken when the trade opened
        self.state["pos"] = None
        self.notify(f"CLOSE {self.symbol} @ {price:.4f} ({reason}) pnl~{pnl:+.2f} R={pnl / (pos.risk_per_unit * pos.qty):+.2f} "
                    f"[{self.mode}]")

    def _paper_funding(self, pos):
        """Paper futures: charge/credit funding when a funding time passes while a position is open."""
        now = time.time() * 1000
        nxt = self.state.get("next_funding")
        if nxt is None or now >= nxt:
            rate = self.state.get("funding_rate", 0.0)   # rate announced for the funding time that just passed
            if nxt is not None and pos:
                cost = pos.side * rate * pos.qty * self.ex.price(self.symbol)
                self.state["paper_equity"] -= cost
                log.info("funding %.4f%% -> %+.4f", rate * 100, -cost)
            info = self.ex.funding_info(self.symbol)
            self.state["next_funding"], self.state["funding_rate"] = info["next"], info["rate"]


    def _place_exchange_stop(self, pos):
        if self.mode != "live" or self.market != "futures" or not self.cfg.get("exchange_stop", True):
            return
        try:
            r = self.ex.stop_market(self.symbol, "SELL" if pos.side == 1 else "BUY", pos.sl)
            pos.extra["stop_id"] = r["algoId"]
            pos.extra["stop_px"] = pos.sl
        except BinanceError as e:
            log.warning("exchange stop not placed (bot still watches the stop): %s", e)

    def _cancel_exchange_stop(self, pos):
        sid = pos.extra.pop("stop_id", None)
        if sid:
            try:
                self.ex.cancel_stop(self.symbol, sid)
            except BinanceError as e:
                log.warning("cancel stop: %s", e)

    # ---------- loop ----------
    def _closed_bars(self):
        df = self.ex.klines(self.symbol, self.interval, 600, public_base=self.data_base)
        return df[df.close_time < time.time() * 1000][["open", "high", "low", "close", "volume"]]

    def step(self):
        price = self.ex.price(self.symbol)
        pos = self.state["pos"]
        today = datetime.now(timezone.utc).date().isoformat()
        if self.state["day"] != today:
            self.state.update(day=today, day_equity=self.equity(price), blocked=False)

        # 0) futures: did the exchange close our position (exchange stop, liquidation, manual)?
        if self.mode == "live" and self.market == "futures":
            amt = self.ex.futures_position(self.symbol)
            if pos and amt == 0:
                self._cancel_exchange_stop(pos)   # leftover stop if closed manually (error ignored if it fired)
                self.state["pos"] = None
                self.notify(f"Position {self.symbol} was closed on the exchange (stop / liquidation / manual) "
                            f"near {price:.4f}")
                pos = None
            elif not pos and amt != 0:
                log.warning("exchange shows a position of %s not opened by this bot - not trading until it is closed",
                            amt)
                self._save()
                return
        if self.mode == "paper" and self.market == "futures":
            self._paper_funding(pos)

        # 1) stop / target on live price
        if pos:
            hit = self.rm.hit(pos, price, price)
            if hit:
                self._close(price, hit[0])
                pos = None

        # 2) daily loss limit
        eq = self.equity(price)
        if not self.state["blocked"] and self.rm.daily_limit_hit(self.state["day_equity"], eq):
            self.state["blocked"] = True
            self.notify(f"Daily loss limit hit (equity {eq:.2f}); no new trades until 00:00 UTC.")
            if pos and self.cfg["risk"].get("close_on_daily_limit", True):
                self._close(price, "daily-limit")
                pos = None

        # 3) new closed candle -> strategy
        bars = self._closed_bars()
        last = str(bars.index[-1])
        if last != self.state["last_bar"]:
            self.state["last_bar"] = last
            sig = build(bars, self.cfg).iloc[-1]
            close, atr = float(sig.close), float(sig.atr)
            log.info("bar %s close=%.4f signal=%d atr=%.4f equity=%.2f pos=%s",
                     last, close, sig.signal, atr, eq, "none" if not pos else ("LONG" if pos.side == 1 else "SHORT"))
            if pos and ((pos.side == 1 and sig.exit_long) or (pos.side == -1 and sig.exit_short)):
                self._close(price, "signal")
                pos = None
            if pos:
                old = pos.sl
                self.rm.trail(pos, close, atr)
                if pos.sl != old:
                    log.info("stop moved %.4f -> %.4f", old, pos.sl)
                    if pos.extra.get("stop_id"):
                        self._cancel_exchange_stop(pos)
                        self._place_exchange_stop(pos)
            if pos is None and not self.state["blocked"] and sig.signal != 0 and (sig.signal == 1 or self.allow_short):
                self._open(int(sig.signal), price, atr)
        self._save()

    def run(self):
        self.notify(f"Bot start: {self.symbol} {self.interval} {self.market} strategy={self.cfg['strategy']['name']} "
                    f"mode={self.mode}{' TESTNET' if self.mode == 'live' and self.cfg.get('testnet', True) else ''}")
        poll = self.cfg.get("poll_seconds", 20)
        while True:
            try:
                self.step()
            except BinanceError as e:
                log.error("exchange error: %s", e)
            except KeyboardInterrupt:
                raise
            except Exception:
                log.exception("unexpected error")
            time.sleep(poll)
