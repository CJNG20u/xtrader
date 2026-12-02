from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request

from ..backtest import BacktestRunError, run_backtest
from ..broker import create_broker
from ..db import Database
from ..instruments import INSTRUMENTS
from ..models import BacktestRequest, BacktestResult, StrategyInfo
from ..runtime_config import load_runtime
from ..strategies import STRATEGY_REGISTRY
from .deps import get_db, get_settings

router = APIRouter(prefix="/api/backtest", tags=["backtest"])


@router.get("/strategies", response_model=list[StrategyInfo])
async def list_strategies():
    return [
        StrategyInfo(
            id=strategy_id,
            name=data["name"],
            description=data["description"],
            default_params=data["default_params"],
            sessions=data["sessions"],
        )
        for strategy_id, data in STRATEGY_REGISTRY.items()
    ]


@router.get("/instruments")
async def list_backtest_instruments():
    return {
        "instruments": [
            {
                "symbol": spec.symbol,
                "base": spec.base,
                "quote": spec.quote,
                "pipSize": spec.pip_size,
                "displayPrecision": spec.display_precision,
                "defaultSpreadPips": spec.default_spread_pips,
                "marginRate": spec.margin_rate,
            }
            for spec in INSTRUMENTS.values()
        ],
        "granularities": ["M15", "H1", "H4"],
        "sessions": [
            {"id": "london_open", "name": "London Open (07:00–12:00 UTC)"},
            {"id": "london_ny_overlap", "name": "London/NY Overlap (12:00–17:00 UTC)"},
            {"id": "all", "name": "All sessions"},
        ],
    }


@router.post("/run", response_model=BacktestResult)
async def run_backtest_endpoint(
    payload: BacktestRequest,
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    try:
        return await run_backtest(broker, db, settings, payload)
    except BacktestRunError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
