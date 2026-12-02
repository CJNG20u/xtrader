from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from .instruments import (
    InstrumentSpec,
    get_spec,
    margin_per_unit_usd,
    pip_value_usd_per_unit,
    synthetic_price,
)
from .models import (
    AccountSummary,
    Direction,
    Position,
    TradePreviewRequest,
    TradePreviewResponse,
)
from .runtime_config import RuntimeConfig


def calculate_atr_pips(atr: float, spec: InstrumentSpec) -> float:
    if atr <= 0 or spec.pip_size <= 0:
        return 0.0
    return atr / spec.pip_size


async def build_trade_preview(
    request: TradePreviewRequest,
    *,
    account: AccountSummary,
    spec: InstrumentSpec,
    bid: float,
    ask: float,
    spread_pips: float,
    default_risk_percent: float,
    units_override: int | None = None,
) -> TradePreviewResponse:
    is_buy = request.direction == "buy"
    entry = request.entry_price or (ask if is_buy else bid)
    pip = spec.pip_size

    stop_pips = request.stop_loss_pips
    if stop_pips is None and request.atr:
        stop_pips = calculate_atr_pips(request.atr, spec) * (request.atr_stop_multiplier or 1.5)
    if stop_pips is None or stop_pips <= 0:
        stop_pips = 20.0

    take_profit_pips = request.take_profit_pips
    if take_profit_pips is None and request.atr:
        take_profit_pips = calculate_atr_pips(request.atr, spec) * (
            request.atr_take_profit_multiplier or 2.0
        )
    if take_profit_pips is None or take_profit_pips <= 0:
        take_profit_pips = stop_pips * 2.0

    risk_percent = float(request.risk_percent or default_risk_percent)
    risk_amount = max(0.0, account.effective_balance * risk_percent / 100.0)

    pip_value = pip_value_usd_per_unit(spec.symbol, entry)
    margin_per_unit = margin_per_unit_usd(spec.symbol, entry, spec.margin_rate)
    free_margin = max(0.0, account.effective_margin_available)

    units_by_risk = (
        int(math.floor(risk_amount / (stop_pips * pip_value)))
        if stop_pips * pip_value > 0
        else 0
    )
    units_by_margin = (
        int(math.floor(free_margin / margin_per_unit)) if margin_per_unit > 0 else 0
    )
    max_units = min(units_by_risk, units_by_margin)

    reasons: list[str] = []
    if units_by_margin < 1:
        reasons.append(
            f"Insufficient free margin: ${free_margin:,.2f} available, "
            f"${margin_per_unit * spec.min_units:,.2f} required for the minimum trade."
        )
    if units_by_risk < 1:
        reasons.append(
            f"Risk budget ${risk_amount:,.2f} is too small for a {stop_pips:g}-pip stop "
            f"at ${pip_value:,.6f}/pip per unit."
        )

    if units_override is not None:
        recommended = max(0, int(units_override))
        if recommended > units_by_margin:
            reasons.append(
                f"Requested {recommended:,} units requires ${recommended * margin_per_unit:,.2f} "
                f"margin but only ${free_margin:,.2f} is available."
            )
    else:
        recommended = max(0, max_units)

    required_margin = recommended * margin_per_unit
    dollar_risk = recommended * stop_pips * pip_value
    notional = recommended * entry if spec.base != "USD" else float(recommended)
    remaining = free_margin - required_margin

    sl_price = entry - stop_pips * pip if is_buy else entry + stop_pips * pip
    tp_price = entry + take_profit_pips * pip if is_buy else entry - take_profit_pips * pip

    if recommended <= 0:
        reasons.append("No trade size satisfies both the risk budget and available margin.")

    return TradePreviewResponse(
        instrument=spec.symbol,
        direction=request.direction,
        entry_price=round(entry, spec.display_precision),
        bid=round(bid, spec.display_precision),
        ask=round(ask, spec.display_precision),
        spread_pips=round(spread_pips, 2),
        pip_size=pip,
        stop_loss_pips=round(stop_pips, 2),
        take_profit_pips=round(take_profit_pips, 2),
        stop_loss_price=round(sl_price, spec.display_precision),
        take_profit_price=round(tp_price, spec.display_precision),
        risk_percent=round(risk_percent, 3),
        risk_amount=round(risk_amount, 2),
        recommended_units=recommended,
        required_margin=round(required_margin, 2),
        dollar_risk=round(dollar_risk, 2),
        pip_value=round(pip_value, 8),
        notional=round(notional, 2),
        margin_available=round(free_margin, 2),
        remaining_free_margin=round(remaining, 2),
        leverage=account.leverage,
        max_units_by_risk=units_by_risk,
        max_units_by_margin=units_by_margin,
        account_balance=account.effective_balance,
        virtual_bankroll_cap=account.virtual_bankroll_cap,
        valid=len(reasons) == 0,
        reasons=reasons,
    )


def synthetic_prices(symbol: str) -> tuple[float, float, float]:
    spec = get_spec(symbol)
    mid = synthetic_price(symbol)
    half = spec.default_spread_price / 2
    return mid - half, mid + half, spec.default_spread_pips


@dataclass
class GuardrailCheck:
    name: str
    passed: bool
    detail: str


@dataclass
class GuardrailDecision:
    allowed: bool
    checks: list[GuardrailCheck] = field(default_factory=list)
    reasons: list[str] = field(default_factory=list)


def evaluate_guardrails(
    *,
    account: AccountSummary,
    preview: TradePreviewResponse,
    runtime: RuntimeConfig,
    positions: list[Position],
    instrument: str,
    daily_start_equity: float,
    daily_pnl: float,
) -> GuardrailDecision:
    checks: list[GuardrailCheck] = []
    reasons: list[str] = []

    def check(name: str, passed: bool, detail: str) -> None:
        checks.append(GuardrailCheck(name=name, passed=passed, detail=detail))
        if not passed:
            reasons.append(detail)

    check(
        "Kill switch",
        not runtime.kill_switch,
        "Kill switch is ON — every order is blocked."
        if runtime.kill_switch
        else "Kill switch is off.",
    )
    check(
        "OANDA connection",
        account.connected,
        "OANDA is connected."
        if account.connected
        else "No live OANDA session is configured; orders cannot be executed.",
    )

    actual_risk_pct = (
        preview.dollar_risk / account.effective_balance * 100
        if account.effective_balance > 0
        else 100.0
    )
    check(
        "Max risk per trade",
        actual_risk_pct <= runtime.risk_percent + 1e-6,
        (
            f"Trade risk {actual_risk_pct:.2f}% is within the "
            f"{runtime.risk_percent:.2f}% limit."
        )
        if actual_risk_pct <= runtime.risk_percent + 1e-6
        else (
            f"Trade risk {actual_risk_pct:.2f}% exceeds the "
            f"{runtime.risk_percent:.2f}% per-trade limit."
        ),
    )

    daily_drawdown_pct = (
        max(0.0, -daily_pnl / daily_start_equity * 100) if daily_start_equity > 0 else 0.0
    )
    check(
        "Daily drawdown",
        daily_drawdown_pct < runtime.daily_max_drawdown_pct,
        (
            f"Daily drawdown {daily_drawdown_pct:.2f}% is below the "
            f"{runtime.daily_max_drawdown_pct:.2f}% cutoff."
        )
        if daily_drawdown_pct < runtime.daily_max_drawdown_pct
        else (
            f"Daily drawdown {daily_drawdown_pct:.2f}% reached the "
            f"{runtime.daily_max_drawdown_pct:.2f}% cutoff. Trading is blocked until tomorrow."
        ),
    )

    usd_pairs = {
        p.instrument
        for p in positions
        if "USD" in p.instrument and p.units > 0
    }
    already_open = instrument in usd_pairs
    check(
        "Correlated USD exposure",
        already_open or len(usd_pairs) < runtime.max_concurrent_usd_pairs,
        (
            f"{len(usd_pairs)} open USD pair(s); maximum is "
            f"{runtime.max_concurrent_usd_pairs}."
        )
        if already_open or len(usd_pairs) < runtime.max_concurrent_usd_pairs
        else (
            f"Blocked: {len(usd_pairs)} USD pairs already open "
            f"(max {runtime.max_concurrent_usd_pairs})."
        ),
    )

    check(
        "Margin availability",
        preview.required_margin <= preview.margin_available + 1e-6,
        (
            f"Required margin ${preview.required_margin:,.2f} ≤ available "
            f"${preview.margin_available:,.2f}."
        )
        if preview.required_margin <= preview.margin_available + 1e-6
        else (
            f"Required margin ${preview.required_margin:,.2f} exceeds available "
            f"${preview.margin_available:,.2f}."
        ),
    )

    check(
        "Positive position size",
        preview.recommended_units > 0,
        f"Recommended size {preview.recommended_units:,} units."
        if preview.recommended_units > 0
        else "Calculated position size is zero.",
    )

    return GuardrailDecision(allowed=not reasons, checks=checks, reasons=reasons)
