"""Money management the forex way: fixed % risk per trade, ATR stop, R:R take-profit,
break-even, ATR trailing stop and a daily loss limit."""
from dataclasses import dataclass, field, asdict


@dataclass
class Position:
    side: int            # 1 long, -1 short
    entry: float
    qty: float
    sl: float
    tp: float | None
    risk_per_unit: float  # |entry - initial sl| = 1R
    opened_at: str = ""
    breakeven_done: bool = False
    extra: dict = field(default_factory=dict)

    def to_dict(self):
        return asdict(self)


class RiskManager:
    def __init__(self, cfg: dict):
        r = cfg["risk"]
        self.risk_pct = r.get("risk_per_trade", 0.01)
        self.sl_atr = r.get("sl_atr", 1.5)
        self.tp_rr = r.get("tp_rr", 2.0)              # take-profit = tp_rr * R (0/None = no TP)
        self.trail_atr = r.get("trailing_atr")         # None = no trailing stop
        self.be_r = r.get("breakeven_at_r")            # move SL to entry after +X R
        self.max_daily_loss = r.get("max_daily_loss", 0.03)
        self.max_pos_pct = r.get("max_position_pct", 1.0)  # max notional / equity (x leverage on futures)
        self.futures = cfg.get("market") == "futures"
        self.leverage = cfg.get("leverage", 1) if self.futures else 1
        self.mmr = r.get("maintenance_margin", 0.005)   # Binance BTC/ETH small-position tier: 0.4-0.5%

    def open(self, side: int, price: float, atr: float, equity: float, when: str = "") -> Position | None:
        if not atr or atr <= 0 or equity <= 0:
            return None
        dist = self.sl_atr * atr
        qty = (equity * self.risk_pct) / dist
        max_qty = equity * self.max_pos_pct * self.leverage / price
        qty = min(qty, max_qty)
        if qty <= 0:
            return None
        sl = price - side * dist
        tp = price + side * dist * self.tp_rr if self.tp_rr else None
        p = Position(side, price, qty, sl, tp, dist, when)
        if self.futures and self.leverage > 1:
            liq = self.liquidation_price(side, price)
            p.extra["liq"] = liq
            if (side == 1 and sl <= liq) or (side == -1 and sl >= liq):
                return None   # the stop sits beyond the liquidation price: leverage too high for this stop
        return p

    def liquidation_price(self, side: int, entry: float) -> float:
        """Approximate ISOLATED-margin liquidation price (margin = notional / leverage)."""
        return entry * (1 - side * (1 / self.leverage - self.mmr))

    def trail(self, p: Position, close: float, atr: float) -> None:
        """Called once per closed bar: break-even and trailing stop only ever tighten the stop."""
        if self.be_r and not p.breakeven_done and (close - p.entry) * p.side >= self.be_r * p.risk_per_unit:
            p.sl = max(p.sl, p.entry) if p.side == 1 else min(p.sl, p.entry)
            p.breakeven_done = True
        if self.trail_atr and atr > 0:
            new = close - p.side * self.trail_atr * atr
            p.sl = max(p.sl, new) if p.side == 1 else min(p.sl, new)

    @staticmethod
    def hit(p: Position, high: float, low: float) -> tuple[str, float] | None:
        """Stop/target hit inside a bar. If both are touched, assume the stop (conservative)."""
        if p.side == 1:
            if low <= p.sl:
                return "sl", p.sl
            if p.tp is not None and high >= p.tp:
                return "tp", p.tp
        else:
            if high >= p.sl:
                return "sl", p.sl
            if p.tp is not None and low <= p.tp:
                return "tp", p.tp
        return None

    def daily_limit_hit(self, day_start_equity: float, equity: float) -> bool:
        return self.max_daily_loss and equity <= day_start_equity * (1 - self.max_daily_loss)
