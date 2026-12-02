from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone
from typing import Any

from .bankroll import build_account_summary
from .broker import BrokerBase, BrokerError
from .db import Database, iso
from .instruments import get_spec, synthetic_price
from .models import (
    AccountSummary,
    OrderResult,
    Position,
    TradeLog,
    TradeOrderRequest,
    TradePreviewRequest,
    TradePreviewResponse,
)
from .risk import build_trade_preview, evaluate_guardrails, synthetic_prices
from .runtime_config import RuntimeConfig


async def get_daily_context(
    db: Database, account: AccountSummary, runtime: RuntimeConfig
) -> dict[str, Any]:
    today = datetime.now(timezone.utc).date().isoformat()
    stored_date = await db.kv_get("daily_date")
    start_equity = await db.kv_get("daily_start_equity")
    blocked = bool(await db.kv_get("daily_blocked") or False)

    if stored_date != today or not start_equity:
        start_equity = account.effective_nav
        blocked = False
        await db.kv_set("daily_date", today)
        await db.kv_set("daily_start_equity", start_equity)
        await db.kv_set("daily_blocked", False)
        await db.insert_audit(
            uuid.uuid4().hex,
            "info",
            "risk",
            f"New trading day {today}: daily equity baseline ${start_equity:,.2f}",
            {"dailyStartEquity": start_equity},
        )

    start_equity = float(start_equity)
    daily_pnl = account.effective_nav - start_equity
    drawdown_pct = max(0.0, -daily_pnl / start_equity * 100) if start_equity > 0 else 0.0
    should_block = drawdown_pct >= runtime.daily_max_drawdown_pct

    if should_block and not blocked:
        blocked = True
        await db.kv_set("daily_blocked", True)
        await db.insert_audit(
            uuid.uuid4().hex,
            "critical",
            "guardrail",
            (
                f"Daily drawdown cutoff triggered at {drawdown_pct:.2f}% "
                f"(limit {runtime.daily_max_drawdown_pct:.2f}%). Trading blocked for today."
            ),
            {
                "dailyPnl": round(daily_pnl, 2),
                "drawdownPct": round(drawdown_pct, 3),
                "limitPct": runtime.daily_max_drawdown_pct,
            },
        )
    elif not should_block and blocked and stored_date != today:
        blocked = False
        await db.kv_set("daily_blocked", False)

    return {
        "start_equity": start_equity,
        "daily_pnl": daily_pnl,
        "drawdown_pct": drawdown_pct,
        "blocked": blocked,
    }


async def prepare_trade(
    broker: BrokerBase,
    db: Database,
    runtime: RuntimeConfig,
    request: TradePreviewRequest,
) -> tuple[AccountSummary, TradePreviewResponse]:
    account = await build_account_summary(broker, db, runtime)
    specs = await broker.instrument_specs()
    spec = specs.get(request.instrument) or get_spec(request.instrument)
    try:
        prices = await broker.pricing([request.instrument])
        price = prices.get(request.instrument)
    except BrokerError:
        price = None
    if price is None:
        bid, ask, spread = synthetic_prices(request.instrument)
    else:
        bid, ask, spread = price.bid, price.ask, price.spread_pips or spec.default_spread_pips

    preview = await build_trade_preview(
        request,
        account=account,
        spec=spec,
        bid=bid,
        ask=ask,
        spread_pips=spread,
        default_risk_percent=runtime.risk_percent,
    )
    return account, preview


def _order_row(
    *,
    order_id: str,
    request: TradeOrderRequest,
    preview: TradePreviewResponse,
    runtime: RuntimeConfig,
    status: str,
    reason: str | None,
    source: str,
    strategy: str | None,
    config_id: str | None,
    broker_order_id: str | None = None,
    fill_price: float | None = None,
) -> dict[str, Any]:
    return {
        "id": order_id,
        "created_at": iso(),
        "instrument": request.instrument,
        "direction": request.direction,
        "units": preview.recommended_units,
        "entry_price": fill_price if fill_price is not None else preview.entry_price,
        "stop_loss": preview.stop_loss_price,
        "take_profit": preview.take_profit_price,
        "status": status,
        "reason": reason,
        "strategy": strategy,
        "order_id": broker_order_id,
        "risk_amount": preview.dollar_risk,
        "margin_required": preview.required_margin,
        "source": source,
        "environment": runtime.environment,
        "config_id": config_id,
    }


def _to_trade_log(row: dict[str, Any]) -> TradeLog:
    return TradeLog(
        id=row["id"],
        timestamp=datetime.fromisoformat(row["created_at"]),
        instrument=row["instrument"],
        direction=row["direction"],  # type: ignore[arg-type]
        units=row["units"],
        entry_price=row.get("entry_price"),
        exit_price=row.get("exit_price"),
        stop_loss=row.get("stop_loss"),
        take_profit=row.get("take_profit"),
        pnl=row.get("pnl"),
        status=row["status"],  # type: ignore[arg-type]
        reason=row.get("reason"),
        strategy=row.get("strategy"),
        order_id=row.get("order_id"),
        risk_amount=row.get("risk_amount"),
        margin_required=row.get("margin_required"),
        source=row.get("source", "manual"),
        environment=row.get("environment", "practice"),
    )


async def execute_trade(
    broker: BrokerBase,
    db: Database,
    runtime: RuntimeConfig,
    request: TradeOrderRequest,
    *,
    source: str = "manual",
    strategy: str | None = None,
    config_id: str | None = None,
    account: AccountSummary | None = None,
    positions: list[Position] | None = None,
    enforce_daily: bool = True,
) -> OrderResult:
    preview_request = TradePreviewRequest(
        instrument=request.instrument,
        direction=request.direction,
        risk_percent=request.risk_percent,
        stop_loss_pips=request.stop_loss_pips,
        take_profit_pips=request.take_profit_pips,
        units=request.units,
    )
    account = account or await build_account_summary(broker, db, runtime)
    specs = await broker.instrument_specs()
    spec = specs.get(request.instrument) or get_spec(request.instrument)
    try:
        prices = await broker.pricing([request.instrument])
        price = prices.get(request.instrument)
    except BrokerError:
        price = None
    if price is None:
        bid, ask, spread = synthetic_prices(request.instrument)
    else:
        bid, ask, spread = price.bid, price.ask, price.spread_pips or spec.default_spread_pips

    preview = await build_trade_preview(
        preview_request,
        account=account,
        spec=spec,
        bid=bid,
        ask=ask,
        spread_pips=spread,
        default_risk_percent=runtime.risk_percent,
    )
    if positions is None:
        try:
            positions = await broker.positions()
        except BrokerError:
            positions = []

    daily = await get_daily_context(db, account, runtime)
    decision = evaluate_guardrails(
        account=account,
        preview=preview,
        runtime=runtime,
        positions=positions,
        instrument=request.instrument,
        daily_start_equity=daily["start_equity"],
        daily_pnl=daily["daily_pnl"],
    )
    if daily["blocked"]:
        decision.allowed = False
        decision.reasons.append(
            f"Daily loss cutoff already active ({daily['drawdown_pct']:.2f}%)."
        )

    order_id = uuid.uuid4().hex
    if not decision.allowed:
        reason = " | ".join(decision.reasons)
        row = _order_row(
            order_id=order_id,
            request=request,
            preview=preview,
            runtime=runtime,
            status="rejected",
            reason=reason,
            source=source,
            strategy=strategy,
            config_id=config_id,
        )
        await db.insert_order(row)
        await db.insert_audit(
            uuid.uuid4().hex,
            "warning",
            "guardrail",
            f"Order rejected for {request.instrument}: {reason}",
            {"checks": [c.__dict__ for c in decision.checks], "preview": preview.model_dump()},
        )
        return OrderResult(
            accepted=False,
            status="rejected",
            message=reason,
            preview=preview,
            trade=_to_trade_log(row),
        )

    row = _order_row(
        order_id=order_id,
        request=request,
        preview=preview,
        runtime=runtime,
        status="submitted",
        reason=None,
        source=source,
        strategy=strategy,
        config_id=config_id,
    )
    await db.insert_order(row)

    units = preview.recommended_units if request.direction == "buy" else -preview.recommended_units
    result = await broker.place_market_order(
        request.instrument,
        units,
        stop_loss=preview.stop_loss_price,
        take_profit=preview.take_profit_price,
        client_tag=order_id,
    )
    accepted = bool(result.get("accepted"))
    status = str(result.get("status") or ("filled" if accepted else "rejected"))
    fill_price = result.get("fill_price")
    reason = None if accepted else result.get("message")
    await db.update_order(
        order_id,
        {
            "status": status if accepted else "rejected",
            "order_id": result.get("order_id"),
            "entry_price": fill_price or preview.entry_price,
            "reason": reason,
        },
    )
    row.update(
        {
            "status": status if accepted else "rejected",
            "order_id": result.get("order_id"),
            "entry_price": fill_price or preview.entry_price,
            "reason": reason,
        }
    )
    await db.insert_audit(
        uuid.uuid4().hex,
        "info" if accepted else "error",
        "order",
        (
            f"{source} {request.direction.upper()} {preview.recommended_units:,} "
            f"{request.instrument} @ {preview.entry_price} — {status}"
        ),
        {
            "orderId": result.get("order_id"),
            "units": preview.recommended_units,
            "requiredMargin": preview.required_margin,
            "risk": preview.dollar_risk,
            "message": result.get("message"),
        },
    )
    return OrderResult(
        accepted=accepted,
        order_id=result.get("order_id"),
        status=status,
        message=str(result.get("message") or ""),
        preview=preview,
        trade=_to_trade_log(row),
    )


async def close_tracked_position(
    broker: BrokerBase,
    db: Database,
    runtime: RuntimeConfig,
    position: Position,
    *,
    reason: str,
    source: str = "bot",
) -> dict[str, Any]:
    result = await broker.close_position(position.instrument)
    order_id = uuid.uuid4().hex
    direction = "sell" if position.type == "LONG" else "buy"
    row = {
        "id": order_id,
        "created_at": iso(),
        "instrument": position.instrument,
        "direction": direction,
        "units": position.units,
        "entry_price": position.open_price,
        "exit_price": position.current_price,
        "stop_loss": position.stop_loss,
        "take_profit": position.take_profit,
        "pnl": position.unrealized_pl,
        "status": "closed" if result.get("accepted") else "rejected",
        "reason": reason,
        "strategy": None,
        "order_id": result.get("order_id"),
        "risk_amount": None,
        "margin_required": None,
        "source": source,
        "environment": runtime.environment,
        "config_id": None,
    }
    await db.insert_order(row)
    await db.insert_audit(
        uuid.uuid4().hex,
        "info" if result.get("accepted") else "error",
        "order",
        f"Close {position.instrument} {position.type} {position.units:,.0f} units — {reason}",
        {"pnl": position.unrealized_pl, "message": result.get("message")},
    )
    result["log_id"] = order_id
    result["trade_log"] = _to_trade_log(row)
    return result
