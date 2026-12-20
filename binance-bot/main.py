"""CLI.

  python main.py download  -c config.json --days 365        # fetch history to data/
  python main.py backtest  -c config.json [--csv file]      # test the strategy on history
  python main.py compare   -c config.json [--csv file]      # backtest every strategy side by side
  python main.py optimize  -c config.json --strategy donchian  # walk-forward optimisation
  python main.py paper     -c config.json                   # real prices, simulated orders
  python main.py live      -c config.json                   # real orders (testnet by default)
"""
import argparse
import copy
import json
import logging
import os

import numpy as np
import pandas as pd

from bot import backtest
from bot.exchange import (INTERVAL_MS, BinanceError, download, download_archive, download_funding,
                          download_funding_archive)
from bot.strategies import STRATEGIES


def load_csv(path):
    df = pd.read_csv(path, index_col=0)
    df.index = pd.to_datetime(df.index, utc=True, format="ISO8601")
    return df


def synthetic(n=8000, interval="1h", seed=7):
    """Random-walk prices with trending and ranging phases, for offline testing only."""
    rng = np.random.default_rng(seed)
    drift = np.repeat(rng.normal(0, 0.0015, n // 400 + 1), 400)[:n]
    vol = np.repeat(rng.uniform(0.004, 0.012, n // 300 + 1), 300)[:n]
    close = 30000 * np.exp(np.cumsum(drift + rng.normal(0, 1, n) * vol))
    op = np.r_[close[0], close[:-1]]
    hi = np.maximum(op, close) * (1 + np.abs(rng.normal(0, vol / 2)))
    lo = np.minimum(op, close) * (1 - np.abs(rng.normal(0, vol / 2)))
    idx = pd.date_range("2024-01-01", periods=n, freq=interval, tz="UTC")
    return pd.DataFrame({"open": op, "high": hi, "low": lo, "close": close, "volume": 1.0}, index=idx)


def data_path(cfg):
    return os.path.join("data", f"{cfg['symbol']}_{cfg['interval']}_{cfg.get('market', 'spot')}.csv")


def funding_path(cfg):
    return os.path.join("data", f"{cfg['symbol']}_funding.csv")


def get_funding(cfg):
    """Funding-rate history for futures backtests (None for spot or if not downloaded)."""
    if cfg.get("market") != "futures" or not os.path.exists(funding_path(cfg)):
        if cfg.get("market") == "futures":
            print("WARNING: no funding history found - backtest ignores funding costs")
        return None
    return load_csv(funding_path(cfg))["rate"]


def get_data(cfg, args):
    if args.csv:
        return load_csv(args.csv)
    if args.synthetic:
        return synthetic(interval=cfg["interval"].replace("m", "min"))
    p = data_path(cfg)
    if not os.path.exists(p):
        raise SystemExit(f"{p} not found: run `python main.py download -c ...` first, or use --synthetic")
    return load_csv(p)


def print_stats(name, st):
    print(f"\n=== {name} ===")
    for k, v in st.items():
        print(f"  {k:18} {v}")


def run_optimize(cfg, df, a, funding=None):
    from bot import optimize
    bars_per_day = 86_400_000 / INTERVAL_MS[cfg["interval"]]
    names = list(optimize.GRIDS) if a.strategy == "all" else [a.strategy or cfg["strategy"]["name"]]
    summary = []
    for name in names:
        r = optimize.walk_forward(df, cfg, name, int(a.train_days * bars_per_day), int(a.test_days * bars_per_day),
                                  min_trades=a.min_trades, funding=funding)
        pd.set_option("display.width", 250, "display.max_colwidth", 120)
        print(r["folds"].to_string(index=False))
        print_stats(f"{name}: out-of-sample (walk-forward, re-optimised every fold)", r["oos"])
        print(f"  default params OOS   {r['default_oos']['return_pct']}% (dd {r['default_oos']['max_drawdown_pct']}%, {r['default_oos']['trades']} trades)")
        print(f"  buy & hold same span {r['buy_hold_pct']}%")
        print(f"  most chosen values   {r['stability']}")
        summary.append({"strategy": name, "oos_ret%": r["oos"]["return_pct"],
                        "long/short": r["oos"].get("longs/shorts", "0/0"), "pnl L/S": r["oos"].get("pnl_long/short", ""), "oos_dd%": r["oos"]["max_drawdown_pct"],
                        "oos_pf": r["oos"].get("profit_factor"), "oos_trades": r["oos"]["trades"],
                        "default_ret%": r["default_oos"]["return_pct"], "buy_hold%": r["buy_hold_pct"]})
        if a.save and r["latest"] and len(names) == 1:
            with open(a.save, "w") as f:
                json.dump(optimize.apply(cfg, name, r["latest"]), f, indent=2)
            print(f"\nsaved latest best parameters -> {a.save}")
    if len(summary) > 1:
        print("\n=== summary (out-of-sample only) ===")
        print(pd.DataFrame(summary).set_index("strategy").to_string())


def fetch(cfg, days, source="auto"):
    """Download candles (+ funding for futures) for cfg's symbol/interval; archive fallback."""
    os.makedirs("data", exist_ok=True)
    market = cfg.get("market", "spot")
    try:
        if source == "archive":
            raise BinanceError("archive requested")
        df = download(cfg["symbol"], cfg["interval"], days, market)
        fund = download_funding(cfg["symbol"], days) if market == "futures" else None
    except BinanceError as e:
        print(f"{cfg['symbol']}: API unavailable ({str(e)[:60]}...) -> data.binance.vision archive")
        df = download_archive(cfg["symbol"], cfg["interval"], days, market)
        fund = download_funding_archive(cfg["symbol"], days) if market == "futures" else None
    df.to_csv(data_path(cfg))
    print(f"saved {len(df)} candles {df.index[0]} .. {df.index[-1]} -> {data_path(cfg)}")
    if fund is not None:
        fund.to_csv(funding_path(cfg))
        print(f"saved {len(fund)} funding rates (mean {fund.mean() * 100:.4f}% / 8h) -> {funding_path(cfg)}")


def run_check(cfg):
    """Pre-flight for live trading. Places NO real order: uses Binance's order/test endpoint."""
    from bot.exchange import Binance
    from bot.risk import RiskManager
    from bot.strategies import build

    ok = True

    def res(good, msg):
        nonlocal ok
        ok &= bool(good)
        print(("  OK    " if good else "  FAIL  ") + msg)

    def warn(good, msg):
        print(("  OK    " if good else "  WARN  ") + msg)

    key, sec = os.getenv("BINANCE_API_KEY", ""), os.getenv("BINANCE_API_SECRET", "")
    market, sym, testnet = cfg.get("market", "spot"), cfg["symbol"], cfg.get("testnet", True)
    print(f"{sym} {cfg['interval']} {market} {'TESTNET' if testnet else 'REAL ACCOUNT'} "
          f"strategy={cfg['strategy']['name']} leverage={cfg.get('leverage', 1)}")
    res(key and sec, "BINANCE_API_KEY / BINANCE_API_SECRET are set")
    if not (key and sec):
        raise SystemExit(1)
    ex = Binance(market, testnet, key, sec, cfg.get("base_url"))
    try:
        ex.sync_time()
        off = abs(ex._time_offset)   # the client corrects for this offset when signing
        res(off < 5000, f"clock offset vs Binance {ex._time_offset} ms (bot corrects it; must be < 5000)")
        warn(off < 1000, "PC clock within 1 s of Binance (Windows: Settings > Time > Sync now)")
        f = ex.filters(sym)
        res(True, f"symbol filters: step {f['step']}, min qty {f['min_qty']}, min notional {f['min_notional']}")
        if not testnet:
            try:
                p = ex.api_permissions()
                res(not p.get("enableWithdrawals"), "API key cannot withdraw (should be OFF)")
                warn(p.get("ipRestrict"), "API key restricted to your IP (recommended if your IP is fixed)")
                if market == "futures":
                    res(p.get("enableFutures"), "API key has Futures permission")
                else:
                    res(p.get("enableSpotAndMarginTrading"), "API key has Spot trading permission")
            except BinanceError as e:
                res(False, f"could not read API key permissions: {e}")
        price = ex.price(sym)
        if market == "futures":
            res(not ex.hedge_mode(), "Futures account in One-way Mode")
            eq = ex.futures_equity(f["quote"])
            amt = ex.futures_position(sym)
            state_file = cfg.get("state_file", f"state_live_{sym}.json")
            own = None
            if os.path.exists(state_file):
                with open(state_file, encoding="utf-8") as fh:
                    own = json.load(fh).get("pos")
            if amt and own and (amt > 0) == (own["side"] == 1):
                res(True, f"open {sym} position {amt} is the bot's own trade (it will keep managing it)")
            else:
                res(amt == 0, f"no {sym} position opened outside the bot (found {amt})")
        else:
            eq = ex.balance(f["quote"]) + ex.balance(f["base"]) * price
        res(eq > 0, f"equity {eq:.2f} {f['quote']}")
        bars = ex.klines(sym, cfg["interval"], 600)
        sig = build(bars[["open", "high", "low", "close", "volume"]].iloc[:-1], cfg).iloc[-1]
        pos = RiskManager(cfg).open(1, price, float(sig.atr), eq)
        if pos is None:
            res(False, "position sizing failed (stop beyond liquidation? lower leverage)")
        else:
            qty = ex.round_qty(sym, pos.qty)
            notional = qty * price
            print(f"        example long now: qty {qty} (~{notional:.2f} {f['quote']}), stop {pos.sl:.4f} "
                  f"({(price - pos.sl) / price * 100:.2f}% away), risk ~{(price - pos.sl) * qty:.2f} {f['quote']}")
            if market == "futures":
                print(f"        margin needed ~{notional / cfg.get('leverage', 1):.2f}, "
                      f"est. liquidation {pos.extra.get('liq', float('nan')):.4f}")
            res(qty >= f["min_qty"] and notional >= f["min_notional"],
                "trade size meets exchange minimum (if not: more capital or higher risk_per_trade)")
            try:
                ex.test_order(sym, "BUY", max(qty, f["min_qty"]))
                res(True, "test order accepted by Binance (not executed)")
            except BinanceError as e:
                res(False, f"test order rejected: {e}")
    except BinanceError as e:
        res(False, f"exchange error: {e}")
    print("\nALL CHECKS PASSED" if ok else "\nSOME CHECKS FAILED - fix them before running live")
    raise SystemExit(0 if ok else 1)


def run_multi(cfg, a):
    """Walk-forward the same strategies on many symbols: an edge that only works on one coin is probably luck."""
    from bot import optimize
    symbols = (a.symbols or "BTCUSDT,ETHUSDT").split(",")
    names = list(optimize.GRIDS) if a.strategy in (None, "all") else a.strategy.split(",")
    bars_per_day = 86_400_000 / INTERVAL_MS[cfg["interval"]]
    rows = []
    for sym in symbols:
        c = copy.deepcopy(cfg)
        c["symbol"] = sym
        if not os.path.exists(data_path(c)):
            fetch(c, a.days, a.source)
        df, fund = load_csv(data_path(c)), get_funding(c)
        for name in names:
            try:
                r = optimize.walk_forward(df, c, name, int(a.train_days * bars_per_day),
                                          int(a.test_days * bars_per_day), min_trades=a.min_trades,
                                          funding=fund, log=lambda *_: None)
            except (ValueError, KeyError) as e:
                print(f"{sym} {name}: skipped ({e})")
                continue
            o = r["oos"]
            rows.append({"symbol": sym, "strategy": name, "oos_ret%": o["return_pct"], "oos_dd%": o["max_drawdown_pct"],
                         "pf": o.get("profit_factor", 0), "trades": o["trades"],
                         "pnl L/S": o.get("pnl_long/short", ""), "default_ret%": r["default_oos"]["return_pct"],
                         "buy_hold%": r["buy_hold_pct"], "oos_from": str(r["folds"].test_from.iloc[0])})
            print(f"{sym:10} {name:14} oos {o['return_pct']:+7.2f}%  dd {o['max_drawdown_pct']:7.2f}%  "
                  f"trades {o['trades']:4}  L/S {o.get('pnl_long/short', '')}", flush=True)
    t = pd.DataFrame(rows)
    pd.set_option("display.width", 250)
    print("\n=== per symbol (out-of-sample) ===")
    print(t.to_string(index=False))
    g = t.groupby("strategy")
    agg = pd.DataFrame({
        "symbols": g.size(),
        "profitable": g["oos_ret%"].apply(lambda x: f"{(x > 0).sum()}/{len(x)}"),
        "median_ret%": g["oos_ret%"].median().round(2),
        "mean_ret%": g["oos_ret%"].mean().round(2),
        "worst_ret%": g["oos_ret%"].min().round(2),
        "median_dd%": g["oos_dd%"].median().round(2),
        "beat_default": g.apply(lambda x: f"{(x['oos_ret%'] > x['default_ret%']).sum()}/{len(x)}", include_groups=False),
    }).sort_values("median_ret%", ascending=False)
    print("\n=== summary across symbols ===")
    print(agg.to_string())
    if a.trades_out:
        t.to_csv(a.trades_out, index=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["download", "backtest", "compare", "optimize", "multi", "check", "paper", "live"])
    ap.add_argument("-c", "--config", default="config.json")
    ap.add_argument("--csv")
    ap.add_argument("--synthetic", action="store_true", help="use generated prices (offline test)")
    ap.add_argument("--days", type=int, default=365)
    ap.add_argument("--equity", type=float, default=1000.0)
    ap.add_argument("--trades-out")
    ap.add_argument("--source", choices=["auto", "archive"], default="auto",
                    help="download: API (falls back to the data.binance.vision archive) or archive only")
    ap.add_argument("--strategy", default=None, help="optimize: one strategy name or 'all'")
    ap.add_argument("--train-days", type=int, default=730)
    ap.add_argument("--test-days", type=int, default=180)
    ap.add_argument("--min-trades", type=int, default=10, help="optimize: min trades in a train window")
    ap.add_argument("--symbols", help="multi: comma-separated symbols, e.g. BTCUSDT,ETHUSDT,SOLUSDT")
    ap.add_argument("--save", help="optimize: write a config with the latest fold's best parameters here")
    a = ap.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s",
                        handlers=[logging.StreamHandler(), logging.FileHandler("bot.log", encoding="utf-8")])
    with open(a.config, encoding="utf-8") as f:
        cfg = json.load(f)

    if a.cmd == "download":
        fetch(cfg, a.days, a.source)
    elif a.cmd == "backtest":
        res = backtest.run(get_data(cfg, a), cfg, a.equity, funding=get_funding(cfg))
        print_stats(f"{cfg['symbol']} {cfg['interval']} {cfg['strategy']['name']}", res["stats"])
        if a.trades_out:
            res["trades"].to_csv(a.trades_out, index=False)
    elif a.cmd == "compare":
        df, fund = get_data(cfg, a), get_funding(cfg)
        rows = []
        for name in STRATEGIES:
            c = copy.deepcopy(cfg)
            c["strategy"]["name"] = name
            st = backtest.run(df, c, a.equity, funding=fund)["stats"]
            rows.append({"strategy": name, **{k: v for k, v in st.items() if k not in ("exits", "avg_r", "sharpe")}})
        print(pd.DataFrame(rows).set_index("strategy").to_string())
    elif a.cmd == "check":
        run_check(cfg)
    elif a.cmd == "multi":
        run_multi(cfg, a)
    elif a.cmd == "optimize":
        run_optimize(cfg, get_data(cfg, a), a, get_funding(cfg))
    else:
        from bot.trader import Trader
        Trader(cfg, a.cmd).run()


if __name__ == "__main__":
    main()
