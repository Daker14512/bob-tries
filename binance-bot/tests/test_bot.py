import copy
import json
import os
import sys
import tempfile
import unittest

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from bot import backtest  # noqa: E402
from bot.risk import Position, RiskManager  # noqa: E402
from bot.strategies import STRATEGIES, build  # noqa: E402
from main import synthetic  # noqa: E402

CFG = json.load(open(os.path.join(os.path.dirname(__file__), "..", "config.example.json")))


class NoLookAhead(unittest.TestCase):
    def test_signals_do_not_change_when_future_is_removed(self):
        df = synthetic(3000)
        for name in STRATEGIES:
            c = copy.deepcopy(CFG)
            c["strategy"]["name"] = name
            full = build(df, c)
            for cut in (1500, 2200, 2999):
                part = build(df.iloc[:cut], c)
                self.assertEqual(int(full.signal.iloc[cut - 1]), int(part.signal.iloc[-1]), f"{name} @ {cut}")


class Risk(unittest.TestCase):
    def test_position_size_risks_one_percent(self):
        rm = RiskManager(CFG)
        p = rm.open(1, 100.0, 2.0, 10_000)
        self.assertAlmostEqual((p.entry - p.sl) * p.qty, 100.0)   # 1% of 10k
        self.assertAlmostEqual(p.tp - p.entry, 2 * (p.entry - p.sl))

    def test_short_levels_and_trailing_only_tightens(self):
        rm = RiskManager({**CFG, "market": "futures"})
        p = rm.open(-1, 100.0, 2.0, 10_000)
        self.assertGreater(p.sl, 100)
        self.assertLess(p.tp, 100)
        rm.trail(p, 90.0, 1.0)
        self.assertLessEqual(p.sl, 100.0)          # break-even reached
        sl = p.sl
        rm.trail(p, 99.0, 1.0)                     # price goes back up: stop must not loosen
        self.assertEqual(p.sl, sl)

    def test_both_touched_assumes_stop(self):
        p = Position(1, 100, 1, 95, 110, 5)
        self.assertEqual(RiskManager.hit(p, 111, 94), ("sl", 95))


class Backtest(unittest.TestCase):
    def test_runs_and_spot_is_long_only(self):
        res = backtest.run(synthetic(4000), CFG)
        self.assertGreater(res["stats"]["trades"], 0)
        self.assertTrue((res["trades"].side == "LONG").all())

    def test_futures_can_short(self):
        c = {**copy.deepcopy(CFG), "market": "futures"}
        c["strategy"]["name"] = "donchian"
        res = backtest.run(synthetic(4000), c)
        self.assertIn("SHORT", set(res["trades"].side))


class Optimize(unittest.TestCase):
    def test_walk_forward_small_grid(self):
        from bot import optimize
        old = optimize.GRIDS["donchian"]
        optimize.GRIDS["donchian"] = {"strategy.params.entry_n": [20, 30], "risk.sl_atr": [1.5, 2.5]}
        try:
            r = optimize.walk_forward(synthetic(4000), CFG, "donchian", 1500, 500, min_trades=3, workers=2,
                                      log=lambda *_: None)
        finally:
            optimize.GRIDS["donchian"] = old
        self.assertGreaterEqual(len(r["folds"]), 4)
        self.assertEqual(len(r["picks"]), len(r["folds"]))
        self.assertIn(r["latest"]["strategy.params.entry_n"], (20, 30))
        # out-of-sample curve starts after the first training window
        self.assertEqual(r["folds"].test_from.iloc[0], synthetic(4000).index[300 + 1500].date())

    def test_apply_sets_pairs(self):
        from bot.optimize import apply
        c = apply(CFG, "rsi_bollinger", {"rsi": (25, 75), "risk.sl_atr": 3.0})
        self.assertEqual((c["strategy"]["params"]["rsi_low"], c["strategy"]["params"]["rsi_high"]), (25, 75))
        self.assertEqual(c["risk"]["sl_atr"], 3.0)
        self.assertEqual(CFG["risk"]["sl_atr"], 1.5)   # original untouched


class FakeEx:
    """Stands in for the exchange in paper mode."""
    def __init__(self, df):
        self.df, self.i = df, 300

    def klines(self, *a, **k):
        d = self.df.iloc[self.i - 300:self.i + 1].copy()
        d["close_time"] = 0
        d.iloc[-1, d.columns.get_loc("close_time")] = 2**62   # last candle still open
        return d

    def price(self, _):
        return float(self.df.close.iloc[self.i])


class Paper(unittest.TestCase):
    def test_paper_loop_trades_and_persists(self):
        from bot.trader import Trader
        with tempfile.TemporaryDirectory() as d:
            c = copy.deepcopy(CFG)
            c["strategy"]["name"] = "donchian"
            c["state_file"] = os.path.join(d, "s.json")
            t = Trader(c, "paper")
            t.ex = FakeEx(synthetic(1500))
            opened = 0
            for _ in range(1000):
                had = t.state["pos"] is not None
                t.step()
                opened += (not had) and t.state["pos"] is not None
                t.ex.i += 1
            self.assertGreater(opened, 0)
            self.assertNotEqual(t.state["paper_equity"], 1000)
            t2 = Trader(c, "paper")
            self.assertEqual(t2.state["last_bar"], t.state["last_bar"])


if __name__ == "__main__":
    unittest.main()
