from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from ..bankroll import safe_account_summary
from ..broker import BrokerError, create_broker
from ..db import Database
from ..instruments import SUPPORTED_INSTRUMENTS
from ..models import BotConfig, BotConfigCreate, BotConfigUpdate, BotStatus
from ..runtime_config import load_runtime
from .deps import get_db, get_settings, get_worker

router = APIRouter(prefix="/api/bot", tags=["bot"])


class KillSwitchUpdate(BaseModel):
    enabled: bool


def _row_to_config(row) -> BotConfig:
    return BotConfig(
        id=row["id"],
        name=row["name"],
        strategy=row["strategy"],
        instrument=row["instrument"],
        granularity=row["granularity"],
        enabled=bool(row["enabled"]),
        risk_percent=row["risk_percent"],
        session=row["session"],
        atr_stop_multiplier=row["atr_stop_multiplier"],
        atr_take_profit_multiplier=row["atr_take_profit_multiplier"],
        spread_pips=row["spread_pips"],
        updated_at=datetime.fromisoformat(row["updated_at"]),
    )


async def _status(request: Request, db: Database):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    account = await safe_account_summary(broker, db, runtime)
    try:
        positions = await broker.positions()
    except BrokerError:
        positions = []
    return await get_worker(request).status(account=account, positions=positions)


@router.get("/configs", response_model=list[BotConfig])
async def list_configs(db: Database = Depends(get_db)):
    rows = await db.list_bot_configs()
    return [_row_to_config(row) for row in rows]


@router.post("/configs", response_model=BotConfig, status_code=201)
async def create_config(
    payload: BotConfigCreate,
    db: Database = Depends(get_db),
):
    if payload.instrument not in SUPPORTED_INSTRUMENTS:
        raise HTTPException(status_code=400, detail="Unsupported instrument")
    config_id = f"cfg-{uuid.uuid4().hex[:12]}"
    data = {
        "id": config_id,
        "name": payload.name.strip(),
        "strategy": payload.strategy,
        "instrument": payload.instrument,
        "granularity": payload.granularity,
        "enabled": payload.enabled,
        "risk_percent": payload.risk_percent,
        "session": payload.session,
        "atr_stop_multiplier": payload.atr_stop_multiplier,
        "atr_take_profit_multiplier": payload.atr_take_profit_multiplier,
        "spread_pips": payload.spread_pips,
    }
    await db.save_bot_config(data)
    await db.insert_audit(
        uuid.uuid4().hex,
        "info",
        "bot",
        f"Strategy configuration created: {data['name']}",
        {"configId": config_id, **payload.model_dump()},
    )
    row = await db.get_bot_config(config_id)
    return _row_to_config(row)


@router.put("/configs/{config_id}", response_model=BotConfig)
async def update_config(
    config_id: str,
    payload: BotConfigUpdate,
    request: Request,
    db: Database = Depends(get_db),
):
    row = await db.get_bot_config(config_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Bot configuration not found")
    data = dict(row)
    updates = payload.model_dump(exclude_none=True)
    data.update(updates)
    if data["instrument"] not in SUPPORTED_INSTRUMENTS:
        raise HTTPException(status_code=400, detail="Unsupported instrument")
    await db.save_bot_config(data)
    await db.insert_audit(
        uuid.uuid4().hex,
        "info",
        "bot",
        f"Strategy configuration updated: {data['name']}",
        updates,
    )
    updated = await db.get_bot_config(config_id)
    return _row_to_config(updated)


@router.get("/status", response_model=BotStatus)
async def bot_status(request: Request, db: Database = Depends(get_db)):
    return await _status(request, db)


@router.post("/start", response_model=BotStatus)
async def start_bot(request: Request, db: Database = Depends(get_db)):
    await get_worker(request).start()
    await db.insert_audit(
        uuid.uuid4().hex,
        "info",
        "bot",
        "Bot scheduler started (kill switch state unchanged)",
        {},
    )
    return await _status(request, db)


@router.post("/stop", response_model=BotStatus)
async def stop_bot(request: Request, db: Database = Depends(get_db)):
    await get_worker(request).stop()
    await db.insert_audit(
        uuid.uuid4().hex,
        "warning",
        "bot",
        "Bot scheduler stopped",
        {},
    )
    return await _status(request, db)


@router.post("/kill-switch", response_model=BotStatus)
async def set_kill_switch(
    payload: KillSwitchUpdate,
    request: Request,
    db: Database = Depends(get_db),
):
    await db.set_setting("kill_switch", payload.enabled)
    await db.insert_audit(
        uuid.uuid4().hex,
        "critical" if payload.enabled else "warning",
        "guardrail",
        "EMERGENCY KILL SWITCH ENGAGED — all order execution blocked"
        if payload.enabled
        else "Kill switch disengaged — bot may execute if running",
        {"enabled": payload.enabled},
    )
    return await _status(request, db)
