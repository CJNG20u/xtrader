from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, Request

from ..bankroll import safe_account_summary
from ..broker import BrokerError, SyntheticBroker, create_broker
from ..db import Database
from ..models import (
    AccountSummary,
    EquityHistoryPoint,
    EquityHistoryResponse,
    Position,
)
from ..runtime_config import load_runtime
from .deps import get_db, get_settings

router = APIRouter(prefix="/api/account", tags=["account"])

RANGE_DELTAS = {
    "1D": timedelta(days=1),
    "1W": timedelta(weeks=1),
    "1M": timedelta(days=30),
    "ALL": timedelta(days=3650),
}


def _equity_points(rows, fallback_start, current_equity):
    raw: list[tuple[datetime, float]] = []
    for row in rows:
        try:
            raw.append((datetime.fromisoformat(row["timestamp"]), float(row["equity"])))
        except (TypeError, ValueError):
            continue
    if fallback_start and (
        not raw or (raw and fallback_start[0] < raw[0][0] - timedelta(minutes=1))
    ):
        raw.insert(0, fallback_start)
    now = datetime.now(timezone.utc)
    if not raw or (now - raw[-1][0]).total_seconds() > 10:
        raw.append((now, current_equity))
    if len(raw) == 1:
        # Keep the chart renderable on a freshly deployed instance by anchoring
        # the first observed snapshot one minute earlier.
        raw.insert(0, (raw[0][0] - timedelta(minutes=1), raw[0][1]))

    points: list[EquityHistoryPoint] = []
    peak = 0.0
    for stamp, equity in raw:
        peak = max(peak, equity)
        drawdown = -((peak - equity) / peak * 100) if peak > 0 else 0.0
        points.append(
            EquityHistoryPoint(
                timestamp=stamp,
                equity=round(equity, 2),
                drawdown_percent=round(drawdown, 3),
            )
        )
    return points


@router.get("/summary", response_model=AccountSummary)
async def account_summary(
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    return await safe_account_summary(broker, db, runtime)


@router.get("/equity", response_model=EquityHistoryResponse)
async def equity_history(
    request: Request,
    range: str = Query(default="1M", alias="range"),
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    account = await safe_account_summary(broker, db, runtime)
    key = range.upper() if range else "1M"
    now = datetime.now(timezone.utc)
    since = now - RANGE_DELTAS.get(key, RANGE_DELTAS["1M"])
    rows = await db.list_equity_snapshots(since)

    baseline_time = since
    baseline_equity = account.effective_nav
    state = await db.get_virtual_state()
    if state is not None:
        try:
            baseline_time = max(since, datetime.fromisoformat(state["started_at"]))
        except (TypeError, ValueError):
            pass
        baseline_equity = (
            float(runtime.virtual_bankroll_cap)
            if runtime.virtual_bankroll_cap > 0
            else float(state["baseline_nav"])
        )
    return EquityHistoryResponse(
        range=key,
        points=_equity_points(rows, (baseline_time, baseline_equity), account.effective_nav),
    )


@router.get("/positions", response_model=list[Position])
async def open_positions(
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    try:
        return await broker.positions()
    except BrokerError:
        return await SyntheticBroker().positions()
