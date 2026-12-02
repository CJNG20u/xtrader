from __future__ import annotations

import math
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone

from .broker import BrokerBase, BrokerError, RawAccount, SyntheticBroker
from .db import Database
from .instruments import (
    SUPPORTED_INSTRUMENTS,
    leverage_from_margin_rate,
    margin_per_unit_usd,
    pip_value_usd_per_unit,
    synthetic_price,
)
from .models import AccountSummary
from .runtime_config import RuntimeConfig


def _max_units(
    free_margin: float,
    symbol: str,
    price: float,
    margin_rate: float,
) -> int:
    per_unit = margin_per_unit_usd(symbol, price, margin_rate)
    if per_unit <= 0 or free_margin <= 0:
        return 0
    return max(0, int(math.floor(free_margin / per_unit)))


async def build_account_summary(
    broker: BrokerBase,
    db: Database,
    runtime: RuntimeConfig,
    *,
    persist_baseline: bool = True,
    message: str | None = None,
) -> AccountSummary:
    raw: RawAccount = await broker.account_summary()
    cap = float(runtime.virtual_bankroll_cap or 0)

    if cap > 0:
        state = await db.get_virtual_state()
        needs_baseline = (
            state is None
            or state["baseline_balance"] is None
            or abs(float(state["base_cap"]) - cap) > 1e-9
            or float(state["baseline_balance"]) <= 0
        )
        if needs_baseline:
            if persist_baseline:
                await db.set_virtual_state(raw.balance, raw.nav, cap)
            baseline_balance = raw.balance
            baseline_nav = raw.nav
        else:
            baseline_balance = float(state["baseline_balance"])
            baseline_nav = float(state["baseline_nav"])

        effective_balance = max(0.0, cap + (raw.balance - baseline_balance))
        effective_nav = max(0.0, cap + (raw.nav - baseline_nav))
        effective_margin_used = min(raw.margin_used, effective_nav)
        effective_margin_available = max(0.0, effective_nav - effective_margin_used)
        virtual_pnl = effective_balance - cap
        cap_display: float | None = cap
    else:
        effective_balance = raw.balance
        effective_nav = raw.nav
        effective_margin_used = raw.margin_used
        effective_margin_available = raw.margin_available
        virtual_pnl = 0.0
        cap_display = None

    try:
        specs = await broker.instrument_specs()
    except BrokerError:
        specs = {}
    try:
        pricing = await broker.pricing(SUPPORTED_INSTRUMENTS)
    except BrokerError:
        pricing = {}

    max_units: dict[str, int] = {}
    for symbol in SUPPORTED_INSTRUMENTS:
        price_data = pricing.get(symbol)
        spec = specs.get(symbol)
        if price_data:
            price = price_data.mid
            margin_rate = spec.margin_rate if spec else raw.margin_rate
        else:
            price = synthetic_price(symbol)
            margin_rate = raw.margin_rate
        max_units[symbol] = _max_units(
            effective_margin_available, symbol, price, margin_rate
        )

    eur_price = (
        pricing["EUR_USD"].mid if "EUR_USD" in pricing else synthetic_price("EUR_USD")
    )
    risk_budget = max(0.0, effective_nav * runtime.risk_percent / 100.0)
    risk_per_unit = 20.0 * pip_value_usd_per_unit("EUR_USD", eur_price)
    risk_units = int(risk_budget / risk_per_unit) if risk_per_unit > 0 else 0
    margin_units = max_units.get("EUR_USD", 0)
    limiting_factor = "FREE_MARGIN" if margin_units < risk_units else "RISK_RULE"
    max_next_units = max(0, min(risk_units, margin_units))
    max_next_notional = max_next_units * eur_price

    configs = await db.list_bot_configs()
    total_bots = len(configs)
    active_bots = (
        0
        if runtime.kill_switch
        else sum(1 for row in configs if bool(row["enabled"]))
    )

    orders = await db.list_orders(500)
    closed_orders = [
        row
        for row in orders
        if row["pnl"] is not None
        and row["status"] in {"closed", "filled"}
    ]
    wins = sum(1 for row in closed_orders if float(row["pnl"]) > 0)
    win_rate = (wins / len(closed_orders) * 100) if closed_orders else 0.0

    today = datetime.now(timezone.utc).date().isoformat()
    stored_date = await db.kv_get("daily_date")
    daily_start = await db.kv_get("daily_start_equity")
    if stored_date != today or daily_start is None:
        daily_start = effective_nav
        await db.kv_set("daily_date", today)
        await db.kv_set("daily_start_equity", daily_start)
    daily_start = float(daily_start)
    daily_pnl = effective_nav - daily_start
    daily_pnl_pct = (daily_pnl / daily_start * 100) if daily_start > 0 else 0.0

    await db.record_equity_snapshot(
        runtime.environment, effective_nav, effective_balance, broker.source
    )

    leverage = leverage_from_margin_rate(raw.margin_rate)
    return AccountSummary(
        connected=broker.is_live,
        environment=runtime.environment,
        source=broker.source,  # type: ignore[arg-type]
        account_id=runtime.account_id or "DEMO-000-000-000",
        currency=raw.currency,
        balance=round(raw.balance, 2),
        nav=round(raw.nav, 2),
        unrealized_pl=round(raw.unrealized_pl, 2),
        realized_pl=round(raw.realized_pl, 2),
        margin_available=round(raw.margin_available, 2),
        margin_used=round(raw.margin_used, 2),
        margin_rate=raw.margin_rate,
        leverage=leverage,
        open_trade_count=raw.open_trade_count,
        open_position_count=raw.open_position_count,
        pending_order_count=raw.pending_order_count,
        virtual_bankroll_cap=cap_display,
        virtual_pnl=round(virtual_pnl, 2),
        effective_balance=round(effective_balance, 2),
        effective_nav=round(effective_nav, 2),
        effective_margin_available=round(effective_margin_available, 2),
        effective_margin_used=round(effective_margin_used, 2),
        max_next_trade_units=max_next_units,
        max_units_by_instrument=max_units,
        max_next_trade_notional_usd=round(max_next_notional, 2),
        max_next_trade_risk_usd=round(risk_budget, 2),
        max_next_trade_limiting_factor=limiting_factor,  # type: ignore[arg-type]
        active_risk_percent=round(runtime.risk_percent, 3),
        daily_pnl=round(daily_pnl, 2),
        daily_pnl_percent=round(daily_pnl_pct, 2),
        win_rate=round(win_rate, 1),
        active_bots_count=active_bots,
        total_bots_count=total_bots,
        kill_switch=runtime.kill_switch,
        last_updated=raw.last_updated,
        stale=False,
        message=message or (None if broker.is_live else SyntheticBroker().message),
    )


async def safe_account_summary(
    broker: BrokerBase,
    db: Database,
    runtime: RuntimeConfig,
    *,
    persist_baseline: bool = True,
) -> AccountSummary:
    try:
        return await build_account_summary(
            broker, db, runtime, persist_baseline=persist_baseline
        )
    except BrokerError as exc:
        fallback = SyntheticBroker()
        summary = await build_account_summary(
            fallback,
            db,
            runtime,
            persist_baseline=False,
            message=f"Live OANDA unavailable — showing demo data. {exc}",
        )
        summary.connected = False
        return summary


@dataclass
class ResetResult:
    cap: float
    baseline_balance: float
    baseline_nav: float


async def reset_virtual_balance(
    db: Database, broker: BrokerBase, runtime: RuntimeConfig
) -> ResetResult:
    raw = await broker.account_summary()
    cap = float(runtime.virtual_bankroll_cap or 0)
    await db.set_virtual_state(raw.balance, raw.nav, cap, started_at=datetime.now(timezone.utc))
    await db.clear_equity_snapshots()
    today = datetime.now(timezone.utc).date().isoformat()
    await db.kv_set("daily_date", today)
    await db.kv_set("daily_start_equity", cap if cap > 0 else raw.nav)
    await db.kv_set("daily_blocked", False)
    await db.insert_audit(
        uuid.uuid4().hex,
        "info",
        "bankroll",
        f"Virtual balance baseline reset to ${raw.balance:,.2f} (cap ${cap:,.2f})",
        {"cap": cap, "balance": raw.balance, "nav": raw.nav},
    )
    return ResetResult(cap=cap, baseline_balance=raw.balance, baseline_nav=raw.nav)
