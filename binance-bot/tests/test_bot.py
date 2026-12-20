import copy
import json
import math
import os
import sys
import tempfile
import unittest
import unittest.mock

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


class Futures(unittest.TestCase):
    def test_funding_charged_to_longs_paid_to_shorts(self):
        idx = pd.date_range("2024-01-01", periods=48, freq="1h", tz="UTC")
        fund = pd.Series([0.001, 0.001], index=pd.to_datetime(["2024-01-01 08:00:00.005", "2024-01-01 16:00:00"], utc=True, format="ISO8601"))
        f = backtest.funding_per_bar(idx, fund.set_axis(fund.index.floor("s")))
        self.assertEqual(f[8], 0.001)
        self.assertEqual(f[16], 0.001)
        self.assertEqual(f.sum(), 0.002)

    def test_funding_changes_results(self):
        c = {**copy.deepcopy(CFG), "market": "futures"}
        c["strategy"]["name"] = "donchian"
        df = synthetic(3000)
        rate = pd.Series(0.001, index=pd.date_range(df.index[0], df.index[-1], freq="8h"))
        a = backtest.run(df, c)["stats"]
        b = backtest.run(df, c, funding=rate)["stats"]
        self.assertEqual(a["funding_paid"], 0)
        self.assertNotEqual(b["funding_paid"], 0)
        self.assertNotEqual(a["final_equity"], b["final_equity"])

    def test_stop_beyond_liquidation_is_refused(self):
        c = {**copy.deepcopy(CFG), "market": "futures", "leverage": 20}
        rm = RiskManager(c)
        self.assertIsNone(rm.open(1, 100.0, 4.0, 10_000))     # stop 6% away, liquidation ~4.5% away
        p = rm.open(1, 100.0, 1.0, 10_000)                     # stop 1.5% away: ok
        self.assertLess(p.extra["liq"], p.sl)
        self.assertAlmostEqual(RiskManager(c).liquidation_price(-1, 100.0), 100 * (1 + 1 / 20 - 0.005))


class FakeFuturesEx:
    """Live futures exchange double: records orders, lets the test close the position 'on the exchange'."""
    def __init__(self, df):
        self.df, self.i, self.amt, self.orders, self.stops = df, 300, 0.0, [], {}

    def klines(self, *a, **k):
        return FakeEx.klines(self, *a, **k)

    def price(self, _):
        return float(self.df.close.iloc[self.i])

    def futures_equity(self, _):
        return 1000.0

    def filters(self, _):
        return {"step": 0.001, "min_qty": 0.001, "min_notional": 5, "base": "BTC", "quote": "USDT", "max_qty": 1e9}

    def round_qty(self, _, q):
        return round(math.floor(q / 0.001 + 1e-9) * 0.001, 3)

    def futures_position(self, _):
        return self.amt

    def market_order(self, sym, side, qty, reduce_only=False):
        self.orders.append((side, qty, reduce_only))
        self.amt = round(self.amt + (qty if side == "BUY" else -qty), 8)   # exchange reports exact decimals
        return {"avgPrice": str(self.price(sym)), "executedQty": str(qty)}

    def stop_market(self, sym, side, px):
        self.stops[len(self.stops) + 1] = px
        return {"algoId": len(self.stops)}

    def cancel_stop(self, sym, algo_id):
        self.stops.pop(algo_id, None)


class LiveFutures(unittest.TestCase):
    def test_shorts_and_detects_exchange_close(self):
        from bot.trader import Trader
        with tempfile.TemporaryDirectory() as d:
            c = {**copy.deepcopy(CFG), "market": "futures", "leverage": 3}
            c["strategy"]["name"] = "donchian"
            c["state_file"] = os.path.join(d, "s.json")
            t = Trader(c, "paper")           # build in paper mode, then switch to live with the fake exchange
            t.mode, t.ex = "live", FakeFuturesEx(synthetic(1500))
            sides = set()
            for _ in range(1000):
                t.step()
                if t.state["pos"]:
                    sides.add(t.state["pos"].side)
                    self.assertIn("stop_id", t.state["pos"].extra)
                t.ex.i += 1
            self.assertEqual(sides, {1, -1})
            self.assertTrue(any(o[2] for o in t.ex.orders))          # closes are reduce-only
            # simulate the exchange stop firing
            while t.ex.i < 1490:
                t.step()
                if t.state["pos"]:
                    break
                t.ex.i += 1
            self.assertIsNotNone(t.state["pos"])
            old_stop = t.state["pos"].extra["stop_id"]
            t.ex.amt = 0.0                     # exchange stop fired
            t.step()                           # same candle -> no new signal this step
            self.assertIsNone(t.state["pos"])
            self.assertNotIn(old_stop, t.ex.stops)   # leftover exchange stop cancelled


class Check(unittest.TestCase):
    def test_check_passes_on_healthy_account_and_places_no_real_order(self):
        import main
        ex = FakeFuturesEx(synthetic(1500))
        ex.i = 1400
        ex._time_offset = 12
        ex.sync_time = lambda: None
        ex.hedge_mode = lambda: False
        ex.tested = []
        ex.test_order = lambda sym, side, q: ex.tested.append((side, q)) or {}
        ex.api_permissions = lambda: {"enableWithdrawals": False, "ipRestrict": True, "enableFutures": True}
        c = {**copy.deepcopy(CFG), "market": "futures", "leverage": 3, "testnet": False}
        old = os.environ.copy()
        os.environ.update(BINANCE_API_KEY="k", BINANCE_API_SECRET="s")
        try:
            with unittest.mock.patch("bot.exchange.Binance", return_value=ex):
                with self.assertRaises(SystemExit) as e:
                    main.run_check(c)
        finally:
            os.environ.clear(); os.environ.update(old)
        self.assertEqual(e.exception.code, 0)
        self.assertEqual(len(ex.tested), 1)
        self.assertEqual(ex.orders, [])            # no real order sent

    def test_check_fails_if_key_can_withdraw(self):
        import main
        ex = FakeFuturesEx(synthetic(1500))
        ex.i, ex._time_offset, ex.sync_time, ex.hedge_mode = 1400, 0, (lambda: None), (lambda: False)
        ex.test_order = lambda *a: {}
        ex.api_permissions = lambda: {"enableWithdrawals": True, "ipRestrict": True, "enableFutures": True}
        c = {**copy.deepcopy(CFG), "market": "futures", "leverage": 3, "testnet": False}
        with unittest.mock.patch.dict(os.environ, {"BINANCE_API_KEY": "k", "BINANCE_API_SECRET": "s"}):
            with unittest.mock.patch("bot.exchange.Binance", return_value=ex):
                with self.assertRaises(SystemExit) as e:
                    main.run_check(c)
        self.assertEqual(e.exception.code, 1)


class CheckOwnPosition(unittest.TestCase):
    def test_restart_with_bots_own_position_passes_foreign_fails(self):
        import main
        with tempfile.TemporaryDirectory() as d:
            sf = os.path.join(d, "s.json")
            c = {**copy.deepcopy(CFG), "market": "futures", "leverage": 3, "testnet": True, "state_file": sf}
            codes = []
            for state_side, amt in ((-1, -0.05), (1, -0.05)):
                json.dump({"pos": {"side": state_side}}, open(sf, "w"))
                ex = FakeFuturesEx(synthetic(1500))
                ex.i, ex._time_offset, ex.sync_time, ex.hedge_mode = 1400, 0, (lambda: None), (lambda: False)
                ex.test_order = lambda *a: {}
                ex.amt = amt
                with unittest.mock.patch.dict(os.environ, {"BINANCE_API_KEY": "k", "BINANCE_API_SECRET": "s"}):
                    with unittest.mock.patch("bot.exchange.Binance", return_value=ex):
                        with self.assertRaises(SystemExit) as e:
                            main.run_check(c)
                codes.append(e.exception.code)
            self.assertEqual(codes, [0, 1])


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
