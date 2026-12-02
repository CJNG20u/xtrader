from __future__ import annotations

from dataclasses import dataclass, replace


@dataclass(frozen=True)
class InstrumentSpec:
    symbol: str
    base: str
    quote: str
    pip_size: float
    display_precision: int
    default_spread_pips: float
    margin_rate: float
    min_units: int = 1
    max_units: int = 100_000_000

    @property
    def default_spread_price(self) -> float:
        return self.default_spread_pips * self.pip_size


INSTRUMENTS: dict[str, InstrumentSpec] = {
    "EUR_USD": InstrumentSpec("EUR_USD", "EUR", "USD", 0.0001, 5, 1.0, 0.0333333),
    "GBP_USD": InstrumentSpec("GBP_USD", "GBP", "USD", 0.0001, 5, 1.3, 0.0333333),
    "USD_JPY": InstrumentSpec("USD_JPY", "USD", "JPY", 0.01, 3, 1.1, 0.0333333),
    "USD_CAD": InstrumentSpec("USD_CAD", "USD", "CAD", 0.0001, 5, 1.4, 0.0333333),
}

SUPPORTED_INSTRUMENTS = list(INSTRUMENTS)


def get_spec(symbol: str) -> InstrumentSpec:
    if symbol in INSTRUMENTS:
        return INSTRUMENTS[symbol]
    base, _, quote = symbol.partition("_")
    pip = 0.01 if quote == "JPY" else 0.0001
    precision = 3 if quote == "JPY" else 5
    return InstrumentSpec(symbol, base or symbol[:3], quote or "USD", pip, precision, 1.5, 0.05)


def with_margin_rate(symbol: str, margin_rate: float | None) -> InstrumentSpec:
    spec = get_spec(symbol)
    if margin_rate and margin_rate > 0:
        return replace(spec, margin_rate=margin_rate)
    return spec


def quote_per_usd(symbol: str, price: float) -> float:
    """How many units of the quote currency one USD buys."""
    spec = get_spec(symbol)
    if spec.quote == "USD":
        return 1.0
    return max(price, 1e-9)


def quote_to_usd(symbol: str, price: float) -> float:
    """USD value of one unit of the quote currency."""
    spec = get_spec(symbol)
    if spec.quote == "USD":
        return 1.0
    return 1.0 / max(price, 1e-9)


def notional_usd_per_unit(symbol: str, price: float) -> float:
    """USD notional represented by one unit of the base currency."""
    spec = get_spec(symbol)
    if spec.base == "USD":
        return 1.0
    if spec.quote == "USD":
        return max(price, 1e-9)
    return max(price, 1e-9) * quote_to_usd(symbol, price)


def pip_value_usd_per_unit(symbol: str, price: float) -> float:
    spec = get_spec(symbol)
    return spec.pip_size * quote_to_usd(symbol, price)


def margin_per_unit_usd(symbol: str, price: float, margin_rate: float | None = None) -> float:
    spec = get_spec(symbol)
    rate = margin_rate if margin_rate and margin_rate > 0 else spec.margin_rate
    return notional_usd_per_unit(symbol, price) * rate


def leverage_from_margin_rate(margin_rate: float | None, fallback: float = 30.0) -> float:
    if margin_rate and margin_rate > 0:
        return round(1.0 / margin_rate, 2)
    return fallback


def synthetic_price(symbol: str, at: float | None = None) -> float:
    """Deterministic demo price; `at` is epoch seconds."""
    import math
    import time

    t = at if at is not None else time.time()
    spec = get_spec(symbol)
    bases = {"EUR_USD": 1.0875, "GBP_USD": 1.2710, "USD_JPY": 149.80, "USD_CAD": 1.3580}
    base = bases.get(symbol, 1.0)
    slow = math.sin(t / 86_400.0 * math.tau) * 0.0012
    fast = math.sin(t / 900.0 * math.tau) * 0.00035
    return round(base * (1 + slow + fast), spec.display_precision)
