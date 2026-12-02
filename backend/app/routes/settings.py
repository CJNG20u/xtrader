from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request

from ..bankroll import build_account_summary, reset_virtual_balance
from ..broker import BrokerError, create_broker
from ..db import Database
from ..models import (
    AccountSummary,
    AppSettings,
    AppSettingsUpdate,
    BankrollCapUpdate,
    BrokerConnectionTestRequest,
    BrokerConnectionTestResult,
    ResetBalanceResponse,
)
from ..runtime_config import RuntimeConfig, load_runtime
from .deps import get_db, get_settings

router = APIRouter(prefix="/api", tags=["settings"])

KEY_MAP = {
    "environment": "oanda_env",
    "account_id": "oanda_account_id",
    "access_token": "oanda_access_token",
    "virtual_bankroll_cap": "virtual_bankroll_cap",
    "kill_switch": "kill_switch",
    "risk_percent": "risk_percent",
    "daily_max_drawdown_pct": "daily_max_drawdown_pct",
    "max_concurrent_usd_pairs": "max_concurrent_usd_pairs",
    "news_filter_enabled": "news_filter_enabled",
    "news_pause_minutes_before": "news_pause_minutes_before",
    "news_pause_minutes_after": "news_pause_minutes_after",
}


def _as_settings(runtime: RuntimeConfig, settings) -> AppSettings:
    return AppSettings(
        environment=runtime.environment,
        account_id=runtime.account_id,
        token_configured=bool(runtime.access_token),
        token_preview=runtime.token_preview(),
        virtual_bankroll_cap=runtime.virtual_bankroll_cap,
        kill_switch=runtime.kill_switch,
        risk_percent=runtime.risk_percent,
        daily_max_drawdown_pct=runtime.daily_max_drawdown_pct,
        max_concurrent_usd_pairs=runtime.max_concurrent_usd_pairs,
        news_filter_enabled=runtime.news_filter_enabled,
        news_pause_minutes_before=runtime.news_pause_minutes_before,
        news_pause_minutes_after=runtime.news_pause_minutes_after,
        database_path=str(settings.db_path),
        candle_dir=str(settings.candles_path),
        bot_poll_seconds=settings.bot_poll_seconds,
    )


@router.get("/settings", response_model=AppSettings)
async def get_app_settings(
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    return _as_settings(runtime, settings)


@router.put("/settings", response_model=AppSettings)
async def update_app_settings(
    payload: AppSettingsUpdate,
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    previous = await load_runtime(db, settings)

    if payload.environment is not None:
        await db.set_setting(KEY_MAP["environment"], payload.environment)
    if payload.account_id is not None:
        await db.set_setting(KEY_MAP["account_id"], payload.account_id.strip())
    if payload.clear_token:
        await db.set_setting(KEY_MAP["access_token"], "")
    elif payload.access_token is not None and payload.access_token.strip():
        await db.set_setting(KEY_MAP["access_token"], payload.access_token.strip())
    if payload.virtual_bankroll_cap is not None:
        await db.set_setting(KEY_MAP["virtual_bankroll_cap"], max(0.0, payload.virtual_bankroll_cap))
    if payload.kill_switch is not None:
        await db.set_setting(KEY_MAP["kill_switch"], payload.kill_switch)
    if payload.risk_percent is not None:
        await db.set_setting(KEY_MAP["risk_percent"], payload.risk_percent)
    if payload.daily_max_drawdown_pct is not None:
        await db.set_setting(KEY_MAP["daily_max_drawdown_pct"], payload.daily_max_drawdown_pct)
    if payload.max_concurrent_usd_pairs is not None:
        await db.set_setting(
            KEY_MAP["max_concurrent_usd_pairs"], payload.max_concurrent_usd_pairs
        )
    if payload.news_filter_enabled is not None:
        await db.set_setting(KEY_MAP["news_filter_enabled"], payload.news_filter_enabled)
    if payload.news_pause_minutes_before is not None:
        await db.set_setting(
            KEY_MAP["news_pause_minutes_before"], payload.news_pause_minutes_before
        )
    if payload.news_pause_minutes_after is not None:
        await db.set_setting(
            KEY_MAP["news_pause_minutes_after"], payload.news_pause_minutes_after
        )

    runtime = await load_runtime(db, settings)
    if runtime.virtual_bankroll_cap != previous.virtual_bankroll_cap:
        broker = create_broker(runtime, request.app.state.http)
        try:
            await reset_virtual_balance(db, broker, runtime)
        except BrokerError:
            # The baseline will be re-established on the next account summary.
            pass

    audit_details = payload.model_dump(exclude_none=True)
    audit_details.pop("access_token", None)
    await db.insert_audit(
        uuid.uuid4().hex,
        "info",
        "settings",
        "Application settings updated",
        audit_details,
    )
    return _as_settings(runtime, settings)


@router.post("/settings/virtual-bankroll", response_model=AccountSummary)
@router.post("/bankroll/cap", response_model=AccountSummary)
async def update_virtual_bankroll_cap(
    payload: BankrollCapUpdate,
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    await db.set_setting(KEY_MAP["virtual_bankroll_cap"], max(0.0, payload.cap))
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    if payload.reset_baseline:
        try:
            await reset_virtual_balance(db, broker, runtime)
        except BrokerError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
    await db.insert_audit(
        uuid.uuid4().hex,
        "info",
        "bankroll",
        f"Virtual bankroll cap set to ${payload.cap:,.2f}",
        {"cap": payload.cap, "resetBaseline": payload.reset_baseline},
    )
    return await build_account_summary(broker, db, runtime)


@router.post("/bankroll/reset", response_model=ResetBalanceResponse)
@router.post("/practice/reset", response_model=ResetBalanceResponse)
async def reset_practice_balance(
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    broker = create_broker(runtime, request.app.state.http)
    try:
        result = await reset_virtual_balance(db, broker, runtime)
        account = await build_account_summary(broker, db, runtime)
    except BrokerError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return ResetBalanceResponse(
        ok=True,
        message=(
            f"Virtual balance reset. Baseline ${result.baseline_balance:,.2f}, "
            f"cap ${result.cap:,.2f}. No OANDA orders were modified."
        ),
        cap=result.cap,
        baseline_balance=result.baseline_balance,
        account=account,
    )


@router.post("/broker/test", response_model=BrokerConnectionTestResult)
@router.post("/settings/test-connection", response_model=BrokerConnectionTestResult)
async def test_broker_connection(
    payload: BrokerConnectionTestRequest,
    request: Request,
    db: Database = Depends(get_db),
):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    token = payload.access_token.strip() or runtime.access_token
    test_runtime = RuntimeConfig(
        environment=payload.environment,
        account_id=payload.account_id.strip() or runtime.account_id,
        access_token=token,
        virtual_bankroll_cap=runtime.virtual_bankroll_cap,
        kill_switch=runtime.kill_switch,
        risk_percent=runtime.risk_percent,
        daily_max_drawdown_pct=runtime.daily_max_drawdown_pct,
        max_concurrent_usd_pairs=runtime.max_concurrent_usd_pairs,
        news_filter_enabled=runtime.news_filter_enabled,
        news_pause_minutes_before=runtime.news_pause_minutes_before,
        news_pause_minutes_after=runtime.news_pause_minutes_after,
    )
    endpoint = test_runtime.base_url.rstrip("/") + "/v3"
    started = time.perf_counter()
    if not test_runtime.configured:
        return BrokerConnectionTestResult(
            connected=False,
            latency_ms=int((time.perf_counter() - started) * 1000),
            environment=test_runtime.environment,
            endpoint=endpoint,
            account_currency="USD",
            server_time_utc=datetime.now(timezone.utc),
            message=(
                "OANDA credentials are incomplete. Provide both OANDA_ACCOUNT_ID "
                "and OANDA_ACCESS_TOKEN."
            ),
        )

    broker = create_broker(test_runtime, request.app.state.http)
    try:
        raw = await broker.account_summary()
        latency = int((time.perf_counter() - started) * 1000)
        return BrokerConnectionTestResult(
            connected=True,
            latency_ms=latency,
            environment=test_runtime.environment,
            endpoint=endpoint,
            account_currency=raw.currency,
            server_time_utc=datetime.now(timezone.utc),
            message=(
                f"Authenticated with OANDA v20 ({test_runtime.environment.upper()}) — "
                f"account {test_runtime.account_id} ready."
            ),
        )
    except BrokerError as exc:
        return BrokerConnectionTestResult(
            connected=False,
            latency_ms=int((time.perf_counter() - started) * 1000),
            environment=test_runtime.environment,
            endpoint=endpoint,
            account_currency="USD",
            server_time_utc=datetime.now(timezone.utc),
            message=str(exc),
        )


@router.get("/health")
async def health(request: Request, db: Database = Depends(get_db)):
    settings = get_settings(request)
    runtime = await load_runtime(db, settings)
    return {
        "status": "ok",
        "version": settings.version,
        "environment": runtime.environment,
        "connected": runtime.configured,
        "killSwitch": runtime.kill_switch,
        "database": str(settings.db_path),
        "time": datetime.now(timezone.utc),
    }
