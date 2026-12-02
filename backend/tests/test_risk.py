from __future__ import annotations

from datetime import datetime, timezone

import pytest

from app.bankroll import build_account_summary
from app.broker import SyntheticBroker
from app.db import Database
from app.instruments import get_spec
from app.models import Position, TradePreviewRequest
from app.risk import build_trade_preview, evaluate_guardrails
from app.runtime_config import RuntimeConfig


def runtime(cap: float = 1000) -> RuntimeConfig:
    return RuntimeConfig(
        environment="practice",
        account_id="",
        access_token="",
        virtual_bankroll_cap=cap,
        kill_switch=False,
        risk_percent=1.0,
        daily_max_drawdown_pct=3.0,
        max_concurrent_usd_pairs=2,
    )


@pytest.mark.asyncio
async def test_virtual_cap_scales_balance():
    db = Database(":memory:")
    # SQLite :memory: needs a shared connection for schema; use a temp file instead.
    import tempfile

    db = Database(tempfile.mktemp(suffix=".db"))
    await db.init()
    cfg = runtime(1000)
    summary = await build_account_summary(SyntheticBroker(), db, cfg)
    assert summary.effective_balance == 1000
    assert summary.balance == 100_000
    assert summary.virtual_bankroll_cap == 1000
    assert summary.effective_margin_available <= 1000
    assert summary.max_units_by_instrument["EUR_USD"] > 0
    assert summary.leverage == pytest.approx(30.0, rel=0.01)


@pytest.mark.asyncio
async def test_preview_risk_and_margin():
    db = Database(":memory:")
    import tempfile

    db = Database(tempfile.mktemp(suffix=".db"))
    await db.init()
    cfg = runtime(1000)
    summary = await build_account_summary(SyntheticBroker(), db, cfg)
    spec = get_spec("EUR_USD")
    preview = await build_trade_preview(
        TradePreviewRequest(direction="buy", stop_loss_pips=20, risk_percent=1.0),
        account=summary,
        spec=spec,
        bid=1.0874,
        ask=1.0875,
        spread_pips=1.0,
        default_risk_percent=cfg.risk_percent,
    )
    assert preview.valid
    assert preview.recommended_units > 0
    assert preview.dollar_risk <= preview.risk_amount + 0.01
    assert preview.required_margin <= preview.margin_available
    assert preview.stop_loss_price < preview.entry_price
    assert preview.take_profit_price > preview.entry_price


@pytest.mark.asyncio
async def test_preview_yen_pip_value():
    db = Database(":memory:")
    import tempfile

    db = Database(tempfile.mktemp(suffix=".db"))
    await db.init()
    summary = await build_account_summary(SyntheticBroker(), db, runtime(1000))
    preview = await build_trade_preview(
        TradePreviewRequest(
            instrument="USD_JPY", direction="sell", stop_loss_pips=20, risk_percent=1.0
        ),
        account=summary,
        spec=get_spec("USD_JPY"),
        bid=149.79,
        ask=149.80,
        spread_pips=1.0,
        default_risk_percent=1.0,
    )
    assert preview.recommended_units > 0
    assert preview.dollar_risk <= 10.01
    assert preview.stop_loss_price > preview.entry_price


def test_guardrails_block_daily_drawdown():
    cfg = runtime(1000)
    from app.models import AccountSummary, TradePreviewResponse

    account = AccountSummary(
        connected=True,
        environment="practice",
        source="oanda",
        account_id="x",
        balance=1000,
        nav=950,
        margin_available=900,
        margin_used=50,
        margin_rate=0.0333,
        leverage=30,
        effective_balance=1000,
        effective_nav=950,
        effective_margin_available=900,
        effective_margin_used=50,
        last_updated=datetime.now(timezone.utc),
    )
    preview = TradePreviewResponse(
        instrument="EUR_USD",
        direction="buy",
        entry_price=1.1,
        bid=1.0999,
        ask=1.1001,
        spread_pips=1,
        pip_size=0.0001,
        stop_loss_pips=20,
        take_profit_pips=40,
        stop_loss_price=1.098,
        take_profit_price=1.104,
        risk_percent=1,
        risk_amount=10,
        recommended_units=1000,
        required_margin=36,
        dollar_risk=2,
        pip_value=0.0001,
        notional=1100,
        margin_available=900,
        remaining_free_margin=864,
        leverage=30,
        max_units_by_risk=5000,
        max_units_by_margin=20000,
        account_balance=1000,
        virtual_bankroll_cap=1000,
        valid=True,
    )
    positions = [
        Position(
            id="1",
            instrument="GBP_USD",
            type="LONG",
            units=1000,
            open_price=1.27,
            current_price=1.27,
            unrealized_pl=0,
            margin_used=40,
        )
    ]
    decision = evaluate_guardrails(
        account=account,
        preview=preview,
        runtime=cfg,
        positions=positions,
        instrument="EUR_USD",
        daily_start_equity=1000,
        daily_pnl=-40,
    )
    assert not decision.allowed
    assert any("drawdown" in r.lower() for r in decision.reasons)
