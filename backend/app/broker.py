from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import httpx
import pandas as pd

from .instruments import (
    INSTRUMENTS,
    SUPPORTED_INSTRUMENTS,
    InstrumentSpec,
    get_spec,
    synthetic_price,
    with_margin_rate,
)
from .models import Position
from .runtime_config import RuntimeConfig


class BrokerError(RuntimeError):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


class BrokerAuthError(BrokerError):
    def __init__(self, message: str = "OANDA rejected the access token (401)."):
        super().__init__(message, status_code=401)


@dataclass
class RawAccount:
    balance: float
    nav: float
    unrealized_pl: float
    realized_pl: float
    margin_available: float
    margin_used: float
    margin_rate: float
    currency: str = "USD"
    open_trade_count: int = 0
    open_position_count: int = 0
    pending_order_count: int = 0
    last_updated: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


@dataclass
class Price:
    instrument: str
    bid: float
    ask: float
    time: datetime
    spread_pips: float = 0.0

    @property
    def mid(self) -> float:
        return (self.bid + self.ask) / 2


class BrokerBase:
    source = "synthetic"
    is_live = False

    async def account_summary(self) -> RawAccount:
        raise NotImplementedError

    async def positions(self) -> list[Position]:
        raise NotImplementedError

    async def pricing(self, instruments: list[str]) -> dict[str, Price]:
        raise NotImplementedError

    async def instrument_specs(self) -> dict[str, InstrumentSpec]:
        return {symbol: get_spec(symbol) for symbol in SUPPORTED_INSTRUMENTS}

    async def candles(
        self,
        instrument: str,
        granularity: str,
        count: int = 5000,
        from_time: datetime | None = None,
        to_time: datetime | None = None,
    ) -> pd.DataFrame:
        return pd.DataFrame()

    async def place_market_order(
        self,
        instrument: str,
        units: int,
        stop_loss: float | None = None,
        take_profit: float | None = None,
        client_tag: str | None = None,
    ) -> dict[str, Any]:
        raise NotImplementedError

    async def close_position(self, instrument: str, long_units: str = "ALL", short_units: str = "ALL") -> dict[str, Any]:
        raise NotImplementedError


class SyntheticBroker(BrokerBase):
    """Deterministic demo broker used when credentials are absent or OANDA is unreachable."""

    source = "synthetic"
    is_live = False

    def __init__(self, message: str | None = None):
        self.message = message

    async def account_summary(self) -> RawAccount:
        now = datetime.now(timezone.utc)
        price = synthetic_price("EUR_USD", now.timestamp())
        units = 2000.0
        open_price = 1.0820
        unrealized = (price - open_price) * units
        margin_used = price * units * 0.0333333
        balance = 100_000.0
        nav = balance + unrealized
        return RawAccount(
            balance=balance,
            nav=nav,
            unrealized_pl=unrealized,
            realized_pl=0.0,
            margin_available=nav - margin_used,
            margin_used=margin_used,
            margin_rate=0.0333333,
            currency="USD",
            open_trade_count=1,
            open_position_count=1,
            pending_order_count=0,
            last_updated=now,
        )

    async def positions(self) -> list[Position]:
        now = datetime.now(timezone.utc)
        price = synthetic_price("EUR_USD", now.timestamp())
        units = 2000.0
        open_price = 1.0820
        unrealized = (price - open_price) * units
        return [
            Position(
                id="demo-position-1",
                instrument="EUR_USD",
                type="LONG",
                units=units,
                open_price=open_price,
                current_price=price,
                unrealized_pl=unrealized,
                margin_used=price * units * 0.0333333,
                opened_at=now,
            )
        ]

    async def pricing(self, instruments: list[str]) -> dict[str, Price]:
        now = datetime.now(timezone.utc)
        out: dict[str, Price] = {}
        for symbol in instruments:
            spec = get_spec(symbol)
            mid = synthetic_price(symbol, now.timestamp())
            half = spec.default_spread_price / 2
            out[symbol] = Price(
                instrument=symbol,
                bid=round(mid - half, spec.display_precision),
                ask=round(mid + half, spec.display_precision),
                time=now,
                spread_pips=spec.default_spread_pips,
            )
        return out

    async def place_market_order(self, *args: Any, **kwargs: Any) -> dict[str, Any]:
        raise BrokerError(
            "Synthetic demo mode cannot place orders. Add OANDA_ACCOUNT_ID and "
            "OANDA_ACCESS_TOKEN in Settings, then disable the kill switch.",
            400,
        )

    async def close_position(self, *args: Any, **kwargs: Any) -> dict[str, Any]:
        raise BrokerError("Synthetic demo mode cannot close OANDA positions.", 400)


class OandaBroker(BrokerBase):
    source = "oanda"
    is_live = True

    def __init__(self, config: RuntimeConfig, http: httpx.AsyncClient):
        self.config = config
        self.http = http
        self.base_url = config.base_url
        self._specs: dict[str, InstrumentSpec] = {}

    @property
    def headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.config.access_token}",
            "Content-Type": "application/json",
            "Accept-Datetime-Format": "RFC3339",
        }

    def _url(self, path: str) -> str:
        return f"{self.base_url}{path}"

    async def _request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        try:
            response = await self.http.request(
                method,
                self._url(path),
                headers=self.headers,
                params=params,
                json=json_body,
                timeout=20.0,
            )
        except httpx.TransportError as exc:
            fallback = await asyncio.to_thread(
                self._sync_oandapy_fallback, method, path, params, json_body
            )
            if fallback is not None:
                return fallback
            raise BrokerError(f"OANDA network error: {exc}", 503) from exc

        if response.status_code in (401, 403):
            raise BrokerAuthError(
                f"OANDA authentication failed ({response.status_code}). Check the account ID and token."
            )
        if response.status_code >= 400:
            try:
                body = response.json()
                detail = body.get("errorMessage") or body.get("errorCode") or response.text
            except ValueError:
                detail = response.text
            raise BrokerError(f"OANDA {response.status_code}: {detail}", response.status_code)
        if not response.content:
            return {}
        return response.json()

    def _sync_oandapy_fallback(
        self,
        method: str,
        path: str,
        params: dict[str, Any] | None,
        json_body: dict[str, Any] | None,
    ) -> dict[str, Any] | None:
        """Last-resort synchronous fallback via oandapyV20 for GET requests."""
        if method.upper() != "GET" or json_body is not None:
            return None
        try:
            from oandapyV20 import API  # type: ignore

            api = API(access_token=self.config.access_token, environment=self.config.environment)
            account = self.config.account_id
            if path == f"/v3/accounts/{account}/summary":
                from oandapyV20.endpoints.accounts import AccountSummary

                return api.request(AccountSummary(accountID=account))
            if path == f"/v3/accounts/{account}/openPositions":
                from oandapyV20.endpoints.positions import OpenPositions

                return api.request(OpenPositions(accountID=account))
            if path == f"/v3/accounts/{account}/pricing":
                from oandapyV20.endpoints.pricing import PricingInfo

                return api.request(
                    PricingInfo(accountID=account, params={"instruments": (params or {}).get("instruments", "")})
                )
        except Exception:
            return None
        return None

    async def account_summary(self) -> RawAccount:
        body = await self._request("GET", f"/v3/accounts/{self.config.account_id}/summary")
        account = body.get("account", {})
        margin_rate = float(account.get("marginRate") or 0.0333333)
        return RawAccount(
            balance=float(account.get("balance", 0)),
            nav=float(account.get("NAV", account.get("balance", 0))),
            unrealized_pl=float(account.get("unrealizedPL", 0)),
            realized_pl=float(account.get("pl", 0)),
            margin_available=float(account.get("marginAvailable", 0)),
            margin_used=float(account.get("marginUsed", 0)),
            margin_rate=margin_rate,
            currency=account.get("currency", "USD"),
            open_trade_count=int(account.get("openTradeCount", 0)),
            open_position_count=int(account.get("openPositionCount", 0)),
            pending_order_count=int(account.get("pendingOrderCount", 0)),
            last_updated=datetime.now(timezone.utc),
        )

    async def instrument_specs(self) -> dict[str, InstrumentSpec]:
        if self._specs:
            return self._specs
        try:
            body = await self._request(
                "GET", f"/v3/accounts/{self.config.account_id}/instruments"
            )
            for item in body.get("instruments", []):
                symbol = item.get("name")
                if symbol not in INSTRUMENTS:
                    continue
                pip_location = int(item.get("pipLocation", -4))
                self._specs[symbol] = InstrumentSpec(
                    symbol=symbol,
                    base=symbol.split("_")[0],
                    quote=symbol.split("_")[1],
                    pip_size=10.0**pip_location,
                    display_precision=int(item.get("displayPrecision", 5)),
                    default_spread_pips=get_spec(symbol).default_spread_pips,
                    margin_rate=float(item.get("marginRate") or get_spec(symbol).margin_rate),
                    min_units=int(float(item.get("minimumTradeSize", 1))),
                )
        except BrokerError:
            pass
        for symbol in SUPPORTED_INSTRUMENTS:
            self._specs.setdefault(symbol, get_spec(symbol))
        return self._specs

    async def pricing(self, instruments: list[str]) -> dict[str, Price]:
        if not instruments:
            return {}
        body = await self._request(
            "GET",
            f"/v3/accounts/{self.config.account_id}/pricing",
            params={"instruments": ",".join(instruments)},
        )
        specs = await self.instrument_specs()
        out: dict[str, Price] = {}
        for item in body.get("prices", []):
            symbol = item.get("instrument")
            if symbol not in instruments:
                continue
            try:
                bids = item.get("bids") or []
                asks = item.get("asks") or []
                bid = float(bids[0]["price"]) if bids else float(item.get("closeoutBid"))
                ask = float(asks[0]["price"]) if asks else float(item.get("closeoutAsk"))
            except (TypeError, ValueError, KeyError, IndexError):
                continue
            spec = specs.get(symbol, get_spec(symbol))
            out[symbol] = Price(
                instrument=symbol,
                bid=bid,
                ask=ask,
                time=datetime.now(timezone.utc),
                spread_pips=round((ask - bid) / spec.pip_size, 2),
            )
        return out

    async def positions(self) -> list[Position]:
        body = await self._request(
            "GET", f"/v3/accounts/{self.config.account_id}/openPositions"
        )
        raw_positions = body.get("positions", [])
        symbols = sorted({p.get("instrument") for p in raw_positions if p.get("instrument")})
        prices: dict[str, Price] = {}
        if symbols:
            try:
                prices = await self.pricing(symbols)
            except BrokerError:
                prices = {}

        out: list[Position] = []
        for item in raw_positions:
            symbol = item.get("instrument", "")
            spec = get_spec(symbol)
            for side, label in (("long", "LONG"), ("short", "SHORT")):
                side_data = item.get(side) or {}
                units = abs(float(side_data.get("units", 0) or 0))
                if units <= 0:
                    continue
                price = prices.get(symbol)
                if price:
                    current = price.bid if label == "LONG" else price.ask
                else:
                    current = synthetic_price(symbol)
                trade_ids = side_data.get("tradeIDs") or []
                out.append(
                    Position(
                        id=str(trade_ids[0]) if trade_ids else f"{symbol}-{label.lower()}",
                        instrument=symbol,
                        type=label,  # type: ignore[arg-type]
                        units=units,
                        open_price=float(side_data.get("averagePrice", current)),
                        current_price=current,
                        unrealized_pl=float(side_data.get("unrealizedPL", 0) or 0),
                        margin_used=float(side_data.get("marginUsed", 0) or 0)
                        or units * current * spec.margin_rate,
                        opened_at=None,
                    )
                )
        return out

    async def candles(
        self,
        instrument: str,
        granularity: str,
        count: int = 5000,
        from_time: datetime | None = None,
        to_time: datetime | None = None,
    ) -> pd.DataFrame:
        params: dict[str, Any] = {
            "granularity": granularity,
            "price": "M",
            "count": min(max(count, 1), 5000),
        }
        if from_time:
            params["from"] = from_time.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
            params.pop("count", None)
        if to_time:
            params["to"] = to_time.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        body = await self._request(
            "GET", f"/v3/instruments/{instrument}/candles", params=params
        )
        rows = []
        for candle in body.get("candles", []):
            mid = candle.get("mid") or {}
            if not mid:
                continue
            rows.append(
                {
                    "time": pd.Timestamp(candle["time"]),
                    "open": float(mid["o"]),
                    "high": float(mid["h"]),
                    "low": float(mid["l"]),
                    "close": float(mid["c"]),
                    "volume": float(candle.get("volume", 0) or 0),
                    "complete": bool(candle.get("complete", True)),
                }
            )
        if not rows:
            return pd.DataFrame(
                columns=["open", "high", "low", "close", "volume", "complete"]
            )
        df = pd.DataFrame(rows).set_index("time")
        df.index = pd.to_datetime(df.index, utc=True)
        return df.sort_index()

    async def place_market_order(
        self,
        instrument: str,
        units: int,
        stop_loss: float | None = None,
        take_profit: float | None = None,
        client_tag: str | None = None,
    ) -> dict[str, Any]:
        spec = get_spec(instrument)
        order: dict[str, Any] = {
            "type": "MARKET",
            "instrument": instrument,
            "units": str(int(units)),
            "timeInForce": "FOK",
            "positionFill": "DEFAULT",
        }
        if stop_loss:
            order["stopLossOnFill"] = {"price": f"{stop_loss:.{spec.display_precision}f}"}
        if take_profit:
            order["takeProfitOnFill"] = {"price": f"{take_profit:.{spec.display_precision}f}"}
        if client_tag:
            order["clientExtensions"] = {"tag": client_tag[:128], "comment": "forex-lab"}

        try:
            body = await self._request(
                "POST", f"/v3/accounts/{self.config.account_id}/orders", json_body={"order": order}
            )
        except BrokerError as exc:
            return {
                "accepted": False,
                "status": "rejected",
                "message": str(exc),
                "raw": None,
            }

        fill = body.get("orderFillTransaction")
        created = body.get("orderCreateTransaction")
        rejected = body.get("orderRejectTransaction") or body.get("orderCancelTransaction")
        if rejected:
            return {
                "accepted": False,
                "status": "rejected",
                "message": rejected.get("reason") or rejected.get("rejectReason") or "Order rejected by OANDA",
                "order_id": rejected.get("id"),
                "raw": body,
            }
        if fill:
            return {
                "accepted": True,
                "status": "filled",
                "message": "Market order filled",
                "order_id": fill.get("id") or (created or {}).get("id"),
                "fill_price": float(fill.get("price", 0) or 0),
                "trade_opened": fill.get("tradeOpened"),
                "raw": body,
            }
        return {
            "accepted": True,
            "status": "submitted",
            "message": "Order submitted",
            "order_id": (created or {}).get("id"),
            "raw": body,
        }

    async def close_position(
        self, instrument: str, long_units: str = "ALL", short_units: str = "ALL"
    ) -> dict[str, Any]:
        body = await self._request(
            "PUT",
            f"/v3/accounts/{self.config.account_id}/positions/{instrument}/close",
            json_body={"longUnits": long_units, "shortUnits": short_units},
        )
        return {
            "accepted": True,
            "status": "closed",
            "message": "Position close submitted",
            "raw": body,
        }


def create_broker(config: RuntimeConfig, http: httpx.AsyncClient | None = None) -> BrokerBase:
    if config.configured and http is not None:
        return OandaBroker(config, http)
    return SyntheticBroker()
