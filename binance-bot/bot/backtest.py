"""Bar-by-bar backtester. Signal at bar close -> fill at next bar open (+slippage), fees on both sides."""
import math

import numpy as np
import pandas as pd

from .risk import RiskManager
from .strategies import build


def run(df: pd.DataFrame, cfg: dict, start_equity: float = 1000.0, trade_from: int = 0) -> dict:
    """trade_from: bars before this index are only indicator warm-up (no trading, not in the stats)."""
    data = build(df, cfg)
    rm = RiskManager(cfg)
    bt = cfg.get("backtest", {})
    fee = bt.get("fee", 0.001)
    slip = bt.get("slippage_bps", 2) / 1e4
    allow_short = cfg.get("market") == "futures" and cfg.get("allow_short", True)

    equity, pos, pending = start_equity, None, 0
    day, day_eq, blocked = None, equity, False
    trades, curve = [], []

    o, h, l, c = (data[k].to_numpy() for k in ("open", "high", "low", "close"))
    sig, xl, xs, a = data.signal.to_numpy(), data.exit_long.to_numpy(), data.exit_short.to_numpy(), data.atr.to_numpy()
    idx = data.index

    def close_pos(price, reason, t):
        nonlocal equity, pos
        px = price * (1 - pos.side * slip)
        pnl = (px - pos.entry) * pos.qty * pos.side - fee * px * pos.qty
        equity += pnl
        trades.append({"open": pos.opened_at, "close": str(t), "side": "LONG" if pos.side == 1 else "SHORT",
                       "entry": pos.entry, "exit": px, "qty": pos.qty, "pnl": pnl,
                       "r": pnl / (pos.risk_per_unit * pos.qty), "reason": reason})
        pos = None

    for i in range(trade_from, len(data)):
        t = idx[i]
        if t.date() != day:
            day, day_eq, blocked = t.date(), equity, False

        # 1) fill the order decided at the previous close, at this bar's open
        if pending and pos is None and not blocked and not math.isnan(a[i - 1]):
            px = o[i] * (1 + pending * slip)
            pos = rm.open(pending, px, a[i - 1], equity, str(t))
            if pos:
                equity -= fee * px * pos.qty
        pending = 0

        # 2) stop-loss / take-profit inside this bar
        if pos:
            if (pos.side == 1 and o[i] <= pos.sl) or (pos.side == -1 and o[i] >= pos.sl):
                close_pos(o[i], "sl-gap", t)          # gapped through the stop
            else:
                hit = rm.hit(pos, h[i], l[i])
                if hit:
                    close_pos(hit[1], hit[0], t)

        # 3) bar closed: strategy exit, trailing, new signal
        if pos and ((pos.side == 1 and xl[i]) or (pos.side == -1 and xs[i])):
            close_pos(c[i], "signal", t)
        if pos:
            rm.trail(pos, c[i], a[i])

        mtm = equity + ((c[i] - pos.entry) * pos.qty * pos.side if pos else 0)
        curve.append(mtm)
        if rm.daily_limit_hit(day_eq, mtm):
            blocked = True
        if pos is None and not blocked and sig[i] != 0 and (sig[i] == 1 or allow_short):
            pending = int(sig[i])

    if pos:
        close_pos(c[-1], "end", idx[-1])
        curve[-1] = equity
    eq = pd.Series(curve, index=idx[trade_from:])
    return {"trades": pd.DataFrame(trades), "equity": eq, "stats": stats(pd.DataFrame(trades), eq, start_equity)}


def stats(tr: pd.DataFrame, eq: pd.Series, start: float) -> dict:
    dd = (eq / eq.cummax() - 1).min() if len(eq) else 0
    rets = eq.resample("1D").last().pct_change().dropna()
    sharpe = float(rets.mean() / rets.std() * np.sqrt(365)) if len(rets) > 1 and rets.std() > 0 else 0.0
    if tr.empty:
        last = float(eq.iloc[-1]) if len(eq) else start
        return {"trades": 0, "final_equity": round(last, 2), "return_pct": round((last / start - 1) * 100, 2),
                "max_drawdown_pct": round(dd * 100, 2), "sharpe": round(sharpe, 2)}
    wins, losses = tr[tr.pnl > 0], tr[tr.pnl <= 0]
    gp, gl = wins.pnl.sum(), -losses.pnl.sum()
    return {
        "trades": len(tr),
        "win_rate_pct": round(len(wins) / len(tr) * 100, 1),
        "profit_factor": round(gp / gl, 2) if gl > 0 else float("inf"),
        "avg_r": round(tr.r.mean(), 2),
        "final_equity": round(float(eq.iloc[-1]), 2),
        "return_pct": round((eq.iloc[-1] / start - 1) * 100, 2),
        "max_drawdown_pct": round(dd * 100, 2),
        "sharpe": round(sharpe, 2),
        "exits": tr.reason.value_counts().to_dict(),
    }
