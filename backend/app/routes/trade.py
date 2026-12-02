from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from ..bankroll import build_account_summary
from ..broker import BrokerError, create_broker
from ..db import Database
from ..models import (
    AuditEvent,
    ClosePositionRequest,
    ClosePositionResponse,
    OrderResult,
    TradeLog,
    TradeOrderRequest,
    TradePreviewRequest,
    TradePreviewResponse,
)
from ..runtime_config import load_runtime
from ..trading import close_tracked_position, execute_trade, prepare_trade
from .deps import get_db, get_settings

router = APIRouter(prefix="/api", tags=["trading"])


@router.post("/trade/preview", response_model=TradePreviewResponse)
async def preview_trade(
    payload: TradePreviewRequest,
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    _, preview = await prepare_trade(broker, db, runtime, payload)
    return preview


@router.post("/trade/execute", response_model=OrderResult)
async def execute_market_order(
    payload: TradeOrderRequest,
    request: Request,
    db: Database = Depends(get_db),
):
    if not payload.confirm:
        raise HTTPException(
            status_code=400,
            detail="Order confirmation required. Set confirm=true after reviewing the risk preview.",
        )
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    return await execute_trade(
        broker,
        db,
        runtime,
        payload,
        source="manual",
        strategy=payload.strategy,
    )


@router.post("/trade/close", response_model=ClosePositionResponse)
@router.post("/account/positions/close", response_model=ClosePositionResponse)
async def close_open_position(
    payload: ClosePositionRequest,
    request: Request,
    db: Database = Depends(get_db),
):
    if not payload.position_id and not payload.instrument:
        raise HTTPException(
            status_code=400, detail="Provide either positionId or instrument."
        )
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    try:
        positions = await broker.positions()
    except BrokerError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    target = next(
        (
            position
            for position in positions
            if (payload.position_id and position.id == payload.position_id)
            or (
                payload.instrument
                and position.instrument == payload.instrument
                and not payload.position_id
            )
        ),
        None,
    )
    if target is None:
        raise HTTPException(status_code=404, detail="Open position not found")

    try:
        result = await close_tracked_position(
            broker,
            db,
            runtime,
            target,
            reason="manual close from terminal",
            source="manual",
        )
    except BrokerError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    account = await build_account_summary(broker, db, runtime)
    try:
        remaining = await broker.positions()
    except BrokerError:
        remaining = []
    return ClosePositionResponse(
        accepted=bool(result.get("accepted")),
        message=str(result.get("message") or result.get("status") or ""),
        trade=result["trade_log"],
        account=account,
        positions=remaining,
    )


@router.get("/trades", response_model=list[TradeLog])
async def list_trades(
    db: Database = Depends(get_db),
    limit: int = Query(default=200, ge=1, le=1000),
):
    rows = await db.list_orders(limit)
    out: list[TradeLog] = []
    for row in rows:
        try:
            out.append(
                TradeLog(
                    id=row["id"],
                    timestamp=row["created_at"],
                    instrument=row["instrument"],
                    direction=row["direction"],
                    units=row["units"],
                    entry_price=row["entry_price"],
                    exit_price=row["exit_price"],
                    stop_loss=row["stop_loss"],
                    take_profit=row["take_profit"],
                    pnl=row["pnl"],
                    status=row["status"],
                    reason=row["reason"],
                    strategy=row["strategy"],
                    order_id=row["order_id"],
                    risk_amount=row["risk_amount"],
                    margin_required=row["margin_required"],
                    source=row["source"],
                    environment=row["environment"],
                )
            )
        except Exception:
            continue
    return out


@router.get("/audit", response_model=list[AuditEvent])
async def list_audit(
    db: Database = Depends(get_db),
    limit: int = Query(default=200, ge=1, le=1000),
):
    rows = await db.list_audit(limit)
    out: list[AuditEvent] = []
    for row in rows:
        details = None
        if row["details"]:
            try:
                details = json.loads(row["details"])
            except (TypeError, json.JSONDecodeError):
                details = {"raw": row["details"]}
        out.append(
            AuditEvent(
                id=row["id"],
                timestamp=row["timestamp"],
                level=row["level"],
                category=row["category"],
                message=row["message"],
                details=details,
            )
        )
    return out
