"""Forex-style strategies.

Each strategy takes an OHLCV DataFrame (index = candle open time, UTC) and
returns it with these columns added:
    signal      1 = open long, -1 = open short, 0 = nothing   (acted on at bar close)
    exit_long   True = close an open long
    exit_short  True = close an open short
    atr         ATR used by the risk manager for stop-loss / take-profit distance
Signals only use data up to and including the current closed bar.
"""
import pandas as pd

from . import indicators as ind


def _finish(df: pd.DataFrame, long_e, short_e, exit_l, exit_s, atr_n: int) -> pd.DataFrame:
    df["signal"] = 0
    df.loc[long_e.fillna(False), "signal"] = 1
    df.loc[short_e.fillna(False), "signal"] = -1
    df["exit_long"] = exit_l.fillna(False)
    df["exit_short"] = exit_s.fillna(False)
    df["atr"] = ind.atr(df, atr_n)
    return df


def ema_cross(df, fast=9, slow=21, trend=200, adx_n=14, adx_min=20, atr_n=14, **_):
    """Trend following: EMA crossover, only with the EMA-200 trend and when ADX says there is a trend."""
    df = df.copy()
    f, s, t = ind.ema(df.close, fast), ind.ema(df.close, slow), ind.ema(df.close, trend)
    a = ind.adx(df, adx_n)
    up = (f > s) & (f.shift() <= s.shift())
    dn = (f < s) & (f.shift() >= s.shift())
    return _finish(df, up & (df.close > t) & (a > adx_min), dn & (df.close < t) & (a > adx_min), dn, up, atr_n)


def rsi_bollinger(df, bb_n=20, bb_k=2.0, rsi_n=14, rsi_low=30, rsi_high=70, atr_n=14, **_):
    """Mean reversion (range market): price outside the Bollinger band + RSI extreme; exit at the middle band."""
    df = df.copy()
    lo, mid, hi = ind.bollinger(df.close, bb_n, bb_k)
    r = ind.rsi(df.close, rsi_n)
    return _finish(df, (df.close < lo) & (r < rsi_low), (df.close > hi) & (r > rsi_high),
                   df.close >= mid, df.close <= mid, atr_n)


def donchian_breakout(df, entry_n=20, exit_n=10, atr_n=20, **_):
    """Turtle breakout: break of the 20-bar high/low, exit on the opposite 10-bar channel."""
    df = df.copy()
    lo_e, hi_e = ind.donchian(df, entry_n)
    lo_x, hi_x = ind.donchian(df, exit_n)
    return _finish(df, df.close > hi_e, df.close < lo_e, df.close < lo_x, df.close > hi_x, atr_n)


def macd_trend(df, fast=12, slow=26, signal=9, trend=200, atr_n=14, **_):
    """MACD crosses its signal line in the direction of the EMA-200."""
    df = df.copy()
    line, sig, _h = ind.macd(df.close, fast, slow, signal)
    t = ind.ema(df.close, trend)
    up = (line > sig) & (line.shift() <= sig.shift())
    dn = (line < sig) & (line.shift() >= sig.shift())
    return _finish(df, up & (df.close > t) & (line < 0), dn & (df.close < t) & (line > 0), dn, up, atr_n)


def regime(df, adx_n=14, trend_adx=25, range_adx=20, **kw):
    """Regime switch: ADX high -> trend strategy (EMA cross); ADX low -> mean reversion (RSI + Bollinger)."""
    a = ind.adx(df, adx_n)
    tr = ema_cross(df, **kw)
    mr = rsi_bollinger(df, **kw)
    out = tr.copy()
    out["signal"] = 0
    out.loc[a > trend_adx, "signal"] = tr["signal"]
    out.loc[a < range_adx, "signal"] = mr["signal"]
    out["exit_long"] = tr["exit_long"] | mr["exit_long"]
    out["exit_short"] = tr["exit_short"] | mr["exit_short"]
    return out


STRATEGIES = {
    "ema_cross": ema_cross,
    "rsi_bollinger": rsi_bollinger,
    "donchian": donchian_breakout,
    "macd_trend": macd_trend,
    "regime": regime,
}


def apply_filters(df: pd.DataFrame, htf: str | None = None, htf_ema: int = 50,
                  hours_utc: list[int] | None = None) -> pd.DataFrame:
    """Forex-style filters on a frame that already has `signal`.

    htf       Multi-timeframe filter, e.g. "4h": longs only when the higher-timeframe close is
              above its EMA, shorts only below. Uses the last *closed* higher-TF bar (no look-ahead).
    hours_utc [start, end): only open trades in these UTC hours (like trading only the London/NY session).
    """
    df = df.copy()
    if htf:
        h = df[["close"]].resample(htf, label="left", closed="left").last().dropna()
        h["ema"] = ind.ema(h.close, htf_ema)
        h["bias"] = (h.close > h.ema).astype(int) - (h.close < h.ema).astype(int)
        # a higher-TF bar is only known after it closes -> shift its value to the next bar's start
        bias = h["bias"].shift(1).reindex(df.index, method="ffill").fillna(0)
        df.loc[(df.signal == 1) & (bias != 1), "signal"] = 0
        df.loc[(df.signal == -1) & (bias != -1), "signal"] = 0
    if hours_utc:
        start, end = hours_utc
        hrs = df.index.hour
        ok = (hrs >= start) & (hrs < end) if start < end else (hrs >= start) | (hrs < end)
        df.loc[~ok, "signal"] = 0
    return df


def build(df: pd.DataFrame, cfg: dict) -> pd.DataFrame:
    s = cfg["strategy"]
    out = STRATEGIES[s["name"]](df, **s.get("params", {}))
    f = cfg.get("filters", {})
    return apply_filters(out, f.get("htf"), f.get("htf_ema", 50), f.get("hours_utc"))
