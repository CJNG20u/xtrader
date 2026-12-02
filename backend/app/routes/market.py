from __future__ import annotations

import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from ..broker import create_broker
from ..candles import (
    GRANULARITIES,
    cache_status,
    load_candles,
)
from ..db import Database
from ..instruments import INSTRUMENTS, SUPPORTED_INSTRUMENTS
from ..models import (
    CacheEntry,
    CacheRefreshRequest,
    CacheRefreshResponse,
    CacheStatus,
    Candle,
    CandleResponse,
    NewsEvent,
)
from ..news import upcoming_news
from ..runtime_config import load_runtime
from .deps import get_db, get_settings

router = APIRouter(prefix="/api", tags=["market"])


def _cache_entry(item: dict) -> CacheEntry:
    return CacheEntry(
        instrument=item["instrument"],
        granularity=item["granularity"],
        rows=item["rows"],
        latest=item["latest"],
        source=item["source"],
        stale=item["stale"],
        parquet_bytes=item["parquet_bytes"],
    )


@router.get("/candles/{instrument}/{granularity}", response_model=CandleResponse)
async def candles(
    instrument: str,
    granularity: str,
    request: Request,
    limit: int = Query(default=500, ge=10, le=5000),
    db: Database = Depends(get_db),
):
    if instrument not in SUPPORTED_INSTRUMENTS:
        raise HTTPException(status_code=404, detail="Unsupported instrument")
    if granularity not in GRANULARITIES:
        raise HTTPException(status_code=404, detail="Unsupported granularity")
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    load = await load_candles(broker, db, settings, instrument, granularity)
    df = load.df.tail(limit)
    return CandleResponse(
        instrument=instrument,
        granularity=granularity,
        source=load.source,
        count=len(df),
        candles=[
            Candle(
                time=ts.to_pydatetime(),
                open=float(row["open"]),
                high=float(row["high"]),
                low=float(row["low"]),
                close=float(row["close"]),
                volume=float(row.get("volume", 0) or 0),
                complete=bool(row.get("complete", True)),
            )
            for ts, row in df.iterrows()
        ],
    )


@router.get("/cache/status", response_model=CacheStatus)
async def get_cache_status(
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    entries = await cache_status(db, settings)
    return CacheStatus(
        entries=[_cache_entry(e) for e in entries],
        directory=str(settings.candles_path),
        total_rows=sum(e["rows"] for e in entries),
    )


@router.post("/cache/refresh", response_model=CacheRefreshResponse)
async def refresh_cache(
    payload: CacheRefreshRequest,
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    started = time.perf_counter()
    sources: set[str] = set()
    targets = set()
    for instrument in payload.instruments:
        if instrument not in SUPPORTED_INSTRUMENTS:
            raise HTTPException(status_code=400, detail=f"Unsupported instrument: {instrument}")
        for granularity in payload.granularities:
            if granularity not in GRANULARITIES:
                raise HTTPException(status_code=400, detail=f"Unsupported granularity: {granularity}")
            load = await load_candles(
                broker,
                db,
                settings,
                instrument,
                granularity,
                force=payload.force,
            )
            sources.add(load.source)
            targets.add((instrument, granularity))
    entries = await cache_status(db, settings)
    refreshed = [
        _cache_entry(e) for e in entries if (e["instrument"], e["granularity"]) in targets
    ]
    return CacheRefreshResponse(
        refreshed=refreshed,
        source=",".join(sorted(sources)) if sources else "cached",
        duration_ms=int((time.perf_counter() - started) * 1000),
    )


@router.get("/instruments")
async def instruments():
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
        ]
    }


@router.get("/news/events", response_model=list[NewsEvent])
@router.get("/news", response_model=list[NewsEvent])
async def news_events():
    return upcoming_news()


@router.get("/prices")
async def prices(request: Request, db: Database = Depends(get_db)):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    quotes = await broker.pricing(SUPPORTED_INSTRUMENTS)
    return {
        "prices": {
            symbol: {
                "bid": quote.bid,
                "ask": quote.ask,
                "mid": quote.mid,
                "spreadPips": quote.spread_pips,
                "time": quote.time,
            }
            for symbol, quote in quotes.items()
        },
        "source": broker.source,
        "time": datetime.now(timezone.utc),
    }
