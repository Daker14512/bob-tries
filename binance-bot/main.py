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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["download", "backtest", "compare", "optimize", "paper", "live"])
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
    ap.add_argument("--save", help="optimize: write a config with the latest fold's best parameters here")
    a = ap.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s",
                        handlers=[logging.StreamHandler(), logging.FileHandler("bot.log")])
    with open(a.config) as f:
        cfg = json.load(f)

    if a.cmd == "download":
        os.makedirs("data", exist_ok=True)
        market = cfg.get("market", "spot")
        try:
            if a.source == "archive":
                raise BinanceError("archive requested")
            df = download(cfg["symbol"], cfg["interval"], a.days, market)
            fund = download_funding(cfg["symbol"], a.days) if market == "futures" else None
        except BinanceError as e:
            print(f"API unavailable ({str(e)[:80]}...) -> using data.binance.vision archive")
            df = download_archive(cfg["symbol"], cfg["interval"], a.days, market)
            fund = download_funding_archive(cfg["symbol"], a.days) if market == "futures" else None
        df.to_csv(data_path(cfg))
        print(f"saved {len(df)} candles {df.index[0]} .. {df.index[-1]} -> {data_path(cfg)}")
        if fund is not None:
            fund.to_csv(funding_path(cfg))
            print(f"saved {len(fund)} funding rates (mean {fund.mean() * 100:.4f}% / 8h) -> {funding_path(cfg)}")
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
    elif a.cmd == "optimize":
        run_optimize(cfg, get_data(cfg, a), a, get_funding(cfg))
    else:
        from bot.trader import Trader
        Trader(cfg, a.cmd).run()


if __name__ == "__main__":
    main()
