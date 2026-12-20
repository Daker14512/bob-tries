"""Minimal Binance REST client (Spot + USDⓈ-M Futures), signed with HMAC-SHA256. Only needs `requests`."""
import hashlib
import io
import zipfile
import hmac
import math
import time
from urllib.parse import urlencode

import pandas as pd
import requests

URLS = {
    ("spot", False): "https://api.binance.com",
    ("spot", True): "https://testnet.binance.vision",
    ("futures", False): "https://fapi.binance.com",
    ("futures", True): "https://testnet.binancefuture.com",
}
PUBLIC_SPOT_DATA = "https://data-api.binance.vision"   # public market data mirror, no key needed

INTERVAL_MS = {"1m": 60_000, "3m": 180_000, "5m": 300_000, "15m": 900_000, "30m": 1_800_000,
               "1h": 3_600_000, "2h": 7_200_000, "4h": 14_400_000, "6h": 21_600_000,
               "8h": 28_800_000, "12h": 43_200_000, "1d": 86_400_000}


class BinanceError(RuntimeError):
    pass


class Binance:
    def __init__(self, market="spot", testnet=True, api_key="", api_secret="", base_url=None, timeout=10):
        self.market = market
        self.base = base_url or URLS[(market, testnet)]
        self.key, self.secret = api_key, api_secret.encode()
        self.s = requests.Session()
        self.s.headers["X-MBX-APIKEY"] = api_key
        self.timeout = timeout
        self.p = "/fapi/v1" if market == "futures" else "/api/v3"
        self._filters = {}
        self._time_offset = 0

    # ---------- low level ----------
    def _req(self, method, path, params=None, signed=False, base=None):
        params = {k: v for k, v in (params or {}).items() if v is not None}
        if signed:
            params["timestamp"] = int(time.time() * 1000) + self._time_offset
            params["recvWindow"] = 5000
            q = urlencode(params)
            params["signature"] = hmac.new(self.secret, q.encode(), hashlib.sha256).hexdigest()
        url = (base or self.base) + path
        for attempt in range(4):
            try:
                r = self.s.request(method, url, params=params, timeout=self.timeout)
            except requests.RequestException as e:
                if attempt == 3:
                    raise BinanceError(f"network: {e}") from e
                time.sleep(2 ** attempt)
                continue
            if r.status_code in (418, 429) or r.status_code >= 500:   # rate limit / server error
                time.sleep(int(r.headers.get("Retry-After", 2 ** attempt)))
                continue
            data = r.json()
            if r.status_code != 200:
                if isinstance(data, dict) and data.get("code") == -1021 and attempt < 3:   # clock skew
                    self.sync_time()
                    continue
                raise BinanceError(f"{r.status_code} {data}")
            return data
        raise BinanceError(f"gave up on {path}")

    def sync_time(self):
        t = self._req("GET", f"{self.p}/time")["serverTime"]
        self._time_offset = t - int(time.time() * 1000)

    # ---------- market data ----------
    def klines(self, symbol, interval, limit=500, start=None, end=None, public_base=None) -> pd.DataFrame:
        raw = self._req("GET", f"{self.p}/klines", {"symbol": symbol, "interval": interval, "limit": limit,
                                                    "startTime": start, "endTime": end}, base=public_base)
        return klines_to_df(raw)

    def price(self, symbol) -> float:
        return float(self._req("GET", f"{self.p}/ticker/price", {"symbol": symbol})["price"])

    def filters(self, symbol) -> dict:
        if symbol not in self._filters:
            info = self._req("GET", f"{self.p}/exchangeInfo", {"symbol": symbol} if self.market == "spot" else None)
            sym = next(s for s in info["symbols"] if s["symbol"] == symbol)
            f = {x["filterType"]: x for x in sym["filters"]}
            lot = f.get("MARKET_LOT_SIZE") or f["LOT_SIZE"]
            if float(lot.get("stepSize", 0)) == 0:
                lot = f["LOT_SIZE"]
            notional = f.get("NOTIONAL") or f.get("MIN_NOTIONAL") or {}
            self._filters[symbol] = {
                "step": float(lot["stepSize"]), "min_qty": float(lot["minQty"]),
                "max_qty": float(lot["maxQty"]),
                "tick": float(f["PRICE_FILTER"]["tickSize"]),
                "min_notional": float(notional.get("minNotional", notional.get("notional", 0)) or 0),
                "base": sym["baseAsset"], "quote": sym["quoteAsset"],
            }
        return self._filters[symbol]

    def round_qty(self, symbol, qty) -> float:
        f = self.filters(symbol)
        step = f["step"]
        dec = max(0, -int(math.floor(math.log10(step)))) if step < 1 else 0
        q = math.floor(qty / step + 1e-9) * step
        return round(min(q, f["max_qty"]), dec)

    def round_price(self, symbol, price) -> float:
        tick = self.filters(symbol)["tick"]
        dec = max(0, -int(math.floor(math.log10(tick)))) if tick < 1 else 0
        return round(round(price / tick) * tick, dec)

    # ---------- account ----------
    def balance(self, asset) -> float:
        """Free balance (spot) / available balance (futures)."""
        if self.market == "futures":
            for b in self._req("GET", "/fapi/v2/balance", signed=True):
                if b["asset"] == asset:
                    return float(b["availableBalance"])
            return 0.0
        for b in self._req("GET", "/api/v3/account", signed=True)["balances"]:
            if b["asset"] == asset:
                return float(b["free"])
        return 0.0

    def futures_equity(self, asset="USDT") -> float:
        for b in self._req("GET", "/fapi/v2/balance", signed=True):
            if b["asset"] == asset:
                return float(b["balance"]) + float(b.get("crossUnPnl", 0))
        return 0.0

    def futures_position(self, symbol) -> float:
        """Signed position size (negative = short)."""
        for p in self._req("GET", "/fapi/v2/positionRisk", {"symbol": symbol}, signed=True):
            if p["symbol"] == symbol:
                return float(p["positionAmt"])
        return 0.0

    def set_leverage(self, symbol, lev):
        return self._req("POST", "/fapi/v1/leverage", {"symbol": symbol, "leverage": int(lev)}, signed=True)

    # ---------- orders ----------
    def market_order(self, symbol, side, qty, reduce_only=False) -> dict:
        p = {"symbol": symbol, "side": side, "type": "MARKET", "quantity": f"{qty:.8f}".rstrip("0").rstrip(".")}
        if self.market == "futures":
            p["newOrderRespType"] = "RESULT"
            if reduce_only:
                p["reduceOnly"] = "true"
        else:
            p["newOrderRespType"] = "FULL"
        return self._req("POST", f"{self.p}/order", p, signed=True)

    def test_order(self, symbol, side, qty) -> dict:
        """Validate a MARKET order (signature, permissions, filters) without executing it."""
        return self._req("POST", f"{self.p}/order/test", {"symbol": symbol, "side": side, "type": "MARKET",
                                                          "quantity": f"{qty:.8f}".rstrip("0").rstrip(".")}, signed=True)

    def api_permissions(self) -> dict:
        """Spot/wallet API key restrictions (enableWithdrawals, ipRestrict, enableFutures...). Mainnet only."""
        return self._req("GET", "/sapi/v1/account/apiRestrictions", signed=True, base="https://api.binance.com")

    def stop_market(self, symbol, side, stop_price) -> dict:
        """Futures exchange-side protective stop that closes the whole position.
        Binance moved conditional orders to the Algo Order API: POST /fapi/v1/algoOrder, id = algoId."""
        return self._req("POST", "/fapi/v1/algoOrder", {
            "algoType": "CONDITIONAL", "symbol": symbol, "side": side, "type": "STOP_MARKET",
            "closePosition": "true", "triggerPrice": self.round_price(symbol, stop_price),
            "workingType": "MARK_PRICE"}, signed=True)

    def cancel_stop(self, symbol, algo_id):
        return self._req("DELETE", "/fapi/v1/algoOrder", {"symbol": symbol, "algoId": algo_id}, signed=True)

    def cancel(self, symbol, order_id):
        return self._req("DELETE", f"{self.p}/order", {"symbol": symbol, "orderId": order_id}, signed=True)

    # ---------- futures account setup ----------
    def hedge_mode(self) -> bool:
        return bool(self._req("GET", "/fapi/v1/positionSide/dual", signed=True)["dualSidePosition"])

    def set_margin_type(self, symbol, margin_type="ISOLATED"):
        try:
            self._req("POST", "/fapi/v1/marginType", {"symbol": symbol, "marginType": margin_type}, signed=True)
        except BinanceError as e:
            if "-4046" not in str(e):        # -4046 = already this margin type
                raise

    def funding_info(self, symbol) -> dict:
        """Current funding: {'rate': last funding rate, 'next': next funding time in ms}."""
        d = self._req("GET", "/fapi/v1/premiumIndex", {"symbol": symbol})
        return {"rate": float(d["lastFundingRate"]), "next": int(d["nextFundingTime"])}


def klines_to_df(raw) -> pd.DataFrame:
    cols = ["open_time", "open", "high", "low", "close", "volume", "close_time"]
    df = pd.DataFrame([r[:7] for r in raw], columns=cols)
    for c in ["open", "high", "low", "close", "volume"]:
        df[c] = df[c].astype(float)
    df.index = pd.to_datetime(df.open_time, unit="ms", utc=True)
    df.index.name = "time"
    return df


def download(symbol, interval, days, market="spot") -> pd.DataFrame:
    """Download history from the public endpoints (no API key)."""
    if market == "spot":
        c, base = Binance("spot", False), PUBLIC_SPOT_DATA
    else:
        c, base = Binance("futures", False), None
    step = INTERVAL_MS[interval]
    end = int(time.time() * 1000)
    start = end - days * 86_400_000
    parts = []
    while start < end:
        df = c.klines(symbol, interval, 1000, start=start, public_base=base)
        if df.empty:
            break
        parts.append(df)
        start = int(df.open_time.iloc[-1]) + step
        time.sleep(0.2)
    out = pd.concat(parts)
    out = out[~out.index.duplicated()]
    return out[out.close_time < time.time() * 1000][["open", "high", "low", "close", "volume"]]


def download_funding(symbol, days) -> pd.Series:
    """Funding-rate history of a USDⓈ-M perpetual (public). Index = funding time (UTC), value = rate."""
    c = Binance("futures", False)
    start = int(time.time() * 1000) - days * 86_400_000
    rows = []
    while True:
        d = c._req("GET", "/fapi/v1/fundingRate", {"symbol": symbol, "startTime": start, "limit": 1000})
        if not d:
            break
        rows += d
        start = int(d[-1]["fundingTime"]) + 1
        if len(d) < 1000:
            break
        time.sleep(0.3)
    s = pd.Series([float(r["fundingRate"]) for r in rows],
                  index=pd.to_datetime([int(r["fundingTime"]) for r in rows], unit="ms", utc=True).floor("s"),
                  name="rate")
    s.index.name = "time"
    return s[~s.index.duplicated()]


# ---------- Binance public data archive (data.binance.vision) ----------
# Same official data as the API, as monthly/daily zip files. Works where the API is geo-restricted.
ARCHIVE = "https://data.binance.vision/data"


def _archive_csv(url: str) -> pd.DataFrame | None:
    r = requests.get(url, timeout=60)
    if r.status_code == 404:
        return None
    r.raise_for_status()
    with zipfile.ZipFile(io.BytesIO(r.content)) as z:
        raw = z.read(z.namelist()[0]).decode()
    first = raw.split("\n", 1)[0].split(",")[0]
    return pd.read_csv(io.StringIO(raw), header=0 if not first.strip().isdigit() else None)


def _months(days: int):
    end = pd.Timestamp.now(tz="UTC").tz_localize(None)
    cur = (end - pd.Timedelta(days=days)).to_period("M")
    while cur < end.to_period("M"):
        yield cur
        cur += 1


def download_archive(symbol, interval, days, market="futures") -> pd.DataFrame:
    seg = "futures/um" if market == "futures" else "spot"
    parts = []
    for m in _months(days):
        d = _archive_csv(f"{ARCHIVE}/{seg}/monthly/klines/{symbol}/{interval}/{symbol}-{interval}-{m}.zip")
        if d is not None:
            parts.append(d)
    today = pd.Timestamp.now(tz="UTC").normalize()
    day = today.replace(day=1)
    while day < today:   # current month is only published as daily files
        d = _archive_csv(f"{ARCHIVE}/{seg}/daily/klines/{symbol}/{interval}/{symbol}-{interval}-{day.date()}.zip")
        if d is not None:
            parts.append(d)
        day += pd.Timedelta(days=1)
    raw = pd.concat([p.iloc[:, :7].set_axis(range(7), axis=1) for p in parts])
    t = raw[0].astype("int64")
    t = t.where(t < 10**14, t // 1000)   # newer spot files use microseconds
    df = pd.DataFrame({"open": raw[1].astype(float).values, "high": raw[2].astype(float).values,
                       "low": raw[3].astype(float).values, "close": raw[4].astype(float).values,
                       "volume": raw[5].astype(float).values},
                      index=pd.to_datetime(t.values, unit="ms", utc=True))
    df.index.name = "time"
    df = df[~df.index.duplicated()].sort_index()
    return df[df.index >= pd.Timestamp.now(tz="UTC") - pd.Timedelta(days=days)]


def download_funding_archive(symbol, days) -> pd.Series:
    rows = []
    for m in _months(days):
        d = _archive_csv(f"{ARCHIVE}/futures/um/monthly/fundingRate/{symbol}/{symbol}-fundingRate-{m}.zip")
        if d is not None:
            rows.append(d.iloc[:, [0, 2]].set_axis(["t", "rate"], axis=1))
    d = pd.concat(rows)
    s = pd.Series(d.rate.astype(float).values, index=pd.to_datetime(d.t.astype("int64").values, unit="ms", utc=True).floor("s"),
                  name="rate")
    s.index.name = "time"
    return s[~s.index.duplicated()].sort_index()
