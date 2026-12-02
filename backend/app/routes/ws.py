from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..bankroll import safe_account_summary
from ..broker import BrokerError, create_broker
from ..models import AuditEvent, TradeLog
from ..runtime_config import load_runtime
from ..trading import get_daily_context

router = APIRouter(tags=["websocket"])


def _serialize(model) -> dict:
    return model.model_dump(mode="json", by_alias=True)


async def _snapshot(state) -> dict:
    from ..db import Database

    db: Database = state.db
    settings = state.settings
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, state.http)
    account = await safe_account_summary(broker, db, runtime)
    try:
        positions = await broker.positions()
    except BrokerError:
        positions = []
    bot = await state.worker.status(account=account, positions=positions)

    rows = await db.list_orders(30)
    trades = []
    for row in rows:
        try:
            trades.append(
                _serialize(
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
            )
        except Exception:
            continue

    audit_rows = await db.list_audit(12)
    audit = []
    import json

    for row in audit_rows:
        details = None
        if row["details"]:
            try:
                details = json.loads(row["details"])
            except Exception:
                details = None
        audit.append(
            _serialize(
                AuditEvent(
                    id=row["id"],
                    timestamp=row["timestamp"],
                    level=row["level"],
                    category=row["category"],
                    message=row["message"],
                    details=details,
                )
            )
        )

    return {
        "type": "snapshot",
        "account": _serialize(account),
        "positions": [_serialize(p) for p in positions],
        "bot": _serialize(bot),
        "trades": trades,
        "audit": audit,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.websocket("/api/ws")
async def live_feed(websocket: WebSocket):
    await websocket.accept()
    state = websocket.app.state
    interval = max(0.5, float(state.settings.ws_interval_seconds))
    try:
        while True:
            snapshot = await _snapshot(state)
            await websocket.send_json(snapshot)
            await __import__("asyncio").sleep(interval)
    except WebSocketDisconnect:
        return
    except Exception:
        try:
            await websocket.close()
        except Exception:
            pass
