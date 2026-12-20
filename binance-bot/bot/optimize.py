"""Walk-forward optimisation (how forex EA builders test robustness).

The history is cut into folds. In each fold every parameter set is backtested on the TRAIN window
(e.g. 2 years), the best one is chosen, and only that one is run on the next TEST window (e.g. 6 months)
that the optimiser never saw. The test windows are chained together: that out-of-sample result is the
honest estimate of what the strategy would have done live. A strategy that only shines in-sample is overfit.
"""
import copy
import itertools
import math
import os
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

import pandas as pd

from . import backtest

# grids: dotted config path -> values to try
_RISK_TREND = {"risk.sl_atr": [1.5, 2.0, 3.0], "risk.tp_rr": [0, 2.0, 3.0], "risk.trailing_atr": [None, 2.5, 4.0]}
GRIDS = {
    "donchian": {"strategy.params.entry_n": [10, 20, 30, 55], "strategy.params.exit_n": [5, 10, 20],
                 **_RISK_TREND, "filters.htf": [None, "1D"]},
    "ema_cross": {"strategy.params.fast": [5, 9, 13], "strategy.params.slow": [21, 34, 55],
                  "strategy.params.adx_min": [15, 20, 25], "risk.sl_atr": [1.5, 2.5], "risk.tp_rr": [0, 2.0, 3.0],
                  "risk.trailing_atr": [None, 3.0], "filters.htf": [None, "1D"]},
    "rsi_bollinger": {"strategy.params.bb_n": [14, 20, 30], "strategy.params.bb_k": [1.5, 2.0, 2.5],
                      "rsi": [(25, 75), (30, 70), (35, 65)], "risk.sl_atr": [1.0, 1.5, 2.5],
                      "risk.tp_rr": [1.0, 1.5, 2.0], "risk.trailing_atr": [None], "filters.htf": [None, "1D"]},
    "macd_trend": {"macd": [(8, 21), (12, 26)], "strategy.params.trend": [100, 200], "risk.sl_atr": [1.5, 2.5],
                   "risk.tp_rr": [0, 2.0, 3.0], "risk.trailing_atr": [None, 3.0], "filters.htf": [None, "1D"]},
}
# grid keys that are pairs -> the two config paths they set
PAIRS = {"rsi": ("strategy.params.rsi_low", "strategy.params.rsi_high"),
         "macd": ("strategy.params.fast", "strategy.params.slow")}


def _set(cfg, path, val):
    if path in PAIRS:
        for p, v in zip(PAIRS[path], val):
            _set(cfg, p, v)
        return
    *head, last = path.split(".")
    d = cfg
    for k in head:
        d = d.setdefault(k, {})
    d[last] = val


def apply(cfg: dict, strategy: str, params: dict) -> dict:
    c = copy.deepcopy(cfg)
    c["strategy"]["name"] = strategy
    for k, v in params.items():
        _set(c, k, v)
    return c


def combos(strategy: str) -> list[dict]:
    g = GRIDS[strategy]
    out = []
    for vals in itertools.product(*g.values()):
        p = dict(zip(g, vals))
        if p.get("strategy.params.exit_n", 0) >= p.get("strategy.params.entry_n", 1e9):
            continue
        if p.get("strategy.params.fast", 0) >= p.get("strategy.params.slow", 1e9):
            continue
        out.append(p)
    return out


def score(st: dict, min_trades: int) -> float:
    """Return / max drawdown (Calmar-like), with a minimum number of trades so luck does not win."""
    if st["trades"] < min_trades:
        return -math.inf
    return st["return_pct"] / max(abs(st["max_drawdown_pct"]), 5.0)


# ---- worker process (data passed once, not per task) ----
_DF = _FUND = None


def _init(df, funding):
    global _DF, _FUND
    _DF, _FUND = df, funding


def _eval(job):
    cfg, a, b, warm, min_trades = job
    st = backtest.run(_DF.iloc[a:b], cfg, 1000.0, trade_from=warm, funding=_FUND)["stats"]
    return score(st, min_trades), st


def walk_forward(df: pd.DataFrame, cfg: dict, strategy: str, train_bars: int, test_bars: int,
                 warmup: int = 300, min_trades: int = 10, workers: int | None = None, log=print,
                 funding: pd.Series | None = None) -> dict:
    grid = combos(strategy)
    folds = []
    ts = warmup + train_bars
    while ts + test_bars // 2 <= len(df):
        folds.append(ts)
        ts += test_bars
    if not folds:
        raise ValueError("not enough data for one train + test window")
    log(f"{strategy}: {len(grid)} parameter sets x {len(folds)} folds")

    equity, base_equity = 1000.0, 1000.0
    rows, oos_curves, base_curves, oos_trades, base_trades, picks = [], [], [], [], [], []
    with ProcessPoolExecutor(workers or os.cpu_count(), initializer=_init, initargs=(df, funding)) as ex:
        for ts in folds:
            te = min(ts + test_bars, len(df))
            jobs = [(apply(cfg, strategy, p), ts - train_bars - warmup, ts, warmup, min_trades) for p in grid]
            res = list(ex.map(_eval, jobs, chunksize=8))
            best = max(range(len(grid)), key=lambda i: res[i][0])
            if res[best][0] == -math.inf:
                log(f"  fold {df.index[ts].date()}: no parameter set made {min_trades} trades, skipped")
                continue
            params = grid[best]
            picks.append(params)
            test = backtest.run(df.iloc[ts - warmup:te], apply(cfg, strategy, params), equity, trade_from=warmup,
                                funding=funding)
            base = backtest.run(df.iloc[ts - warmup:te], apply(cfg, strategy, {}), base_equity, trade_from=warmup,
                                funding=funding)
            equity, base_equity = float(test["equity"].iloc[-1]), float(base["equity"].iloc[-1])
            oos_curves.append(test["equity"]); base_curves.append(base["equity"]); oos_trades.append(test["trades"])
            base_trades.append(base["trades"])
            rows.append({"test_from": df.index[ts].date(), "test_to": df.index[te - 1].date(),
                         "train_score": round(res[best][0], 2), "train_ret%": res[best][1]["return_pct"],
                         "test_ret%": test["stats"]["return_pct"], "test_dd%": test["stats"]["max_drawdown_pct"],
                         "test_trades": test["stats"]["trades"], "default_ret%": base["stats"]["return_pct"],
                         "params": short(params)})

    oos = pd.concat(oos_curves)
    trades = pd.concat(oos_trades) if oos_trades else pd.DataFrame()
    first, last = oos.index[0], oos.index[-1]
    bh = df.close.loc[last] / df.open.loc[first] - 1
    return {"folds": pd.DataFrame(rows), "oos": backtest.stats(trades, oos, 1000.0),
            "default_oos": backtest.stats(pd.concat(base_trades), pd.concat(base_curves), 1000.0),
            "buy_hold_pct": round(bh * 100, 2), "picks": picks, "latest": picks[-1] if picks else None,
            "stability": stability(picks)}


def short(p: dict) -> str:
    return " ".join(f"{k.split('.')[-1]}={v}" for k, v in p.items())


def stability(picks: list[dict]) -> dict:
    """How often each value was chosen across folds. Values that keep coming back are more trustworthy."""
    out = {}
    for k in (picks[0] if picks else {}):
        c = Counter(str(p[k]) for p in picks)
        v, n = c.most_common(1)[0]
        out[k.split(".")[-1]] = f"{v} ({n}/{len(picks)})"
    return out
