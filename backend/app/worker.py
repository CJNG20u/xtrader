from __future__ import annotations

import asyncio
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

from .bankroll import build_account_summary
from .broker import BrokerAuthError, BrokerError, BrokerBase, create_broker
from .candles import GRANULARITY_SECONDS, load_candles
from .config import Settings
from .db import Database
from .instruments import get_spec
from .models import (
    AccountSummary,
    BotStatus,
    GuardrailState,
    Position,
    TradeOrderRequest,
)
from .news import upcoming_news
from .risk import build_trade_preview, synthetic_prices
from .runtime_config import RuntimeConfig, load_runtime
from .strategies import latest_signal, live_exit_signal
from .trading import close_tracked_position, execute_trade


class BotWorker:
    def __init__(self, db: Database, settings: Settings, http: httpx.AsyncClient):
        self.db = db
        self.settings = settings
        self.http = http
        self._task: asyncio.Task | None = None
        self.worker_state = "stopped"
        self.last_heartbeat: datetime | None = None
        self.last_error: str | None = None
        self.last_account: AccountSummary | None = None
        self.last_positions: list[Position] = []
        self.last_signal: dict[str, Any] | None = None
        self._last_auth_audit = 0.0

    @property
    def running(self) -> bool:
        return self._task is not None and not self._task.done()

    async def start(self) -> None:
        if self.running:
            return
        self.worker_state = "starting"
        self._task = asyncio.create_task(self._loop(), name="forex-lab-bot-worker")

    async def stop(self) -> None:
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        self._task = None
        self.worker_state = "stopped"
        self.last_heartbeat = datetime.now(timezone.utc)

    async def _loop(self) -> None:
        while True:
            try:
                await self.run_cycle()
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # never let the scheduler die
                self.last_error = str(exc)
                self.worker_state = "error"
                await self.db.insert_audit(
                    uuid.uuid4().hex,
                    "error",
                    "worker",
                    f"Bot worker cycle failed: {exc}",
                    {},
                )
            self.last_heartbeat = datetime.now(timezone.utc)
            await asyncio.sleep(max(5, self.settings.bot_poll_seconds))

    async def run_cycle(self) -> None:
        runtime = await load_runtime(self.db, self.settings)
        self.last_heartbeat = datetime.now(timezone.utc)

        if runtime.kill_switch:
            self.worker_state = "paused (kill switch)"
            return
        if not runtime.configured:
            self.worker_state = "waiting for OANDA credentials"
            return

        broker = create_broker(runtime, self.http)
        if not broker.is_live:
            self.worker_state = "waiting for OANDA credentials"
            return

        if runtime.news_filter_enabled:
            now = datetime.now(timezone.utc)
            for event in upcoming_news(now):
                window_start = event.scheduled_utc - timedelta(
                    minutes=runtime.news_pause_minutes_before
                )
                window_end = event.scheduled_utc + timedelta(
                    minutes=runtime.news_pause_minutes_after
                )
                if window_start <= now <= window_end:
                    self.worker_state = f"paused (news blackout: {event.title})"
                    return

        configs = [dict(row) for row in await self.db.list_bot_configs() if row["enabled"]]
        if not configs:
            self.worker_state = "idle (no enabled strategies)"
            return

        try:
            account = await build_account_summary(broker, self.db, runtime)
            positions = await broker.positions()
        except BrokerAuthError as exc:
            self.last_error = str(exc)
            self.worker_state = "auth error"
            if time.monotonic() - self._last_auth_audit > 300:
                self._last_auth_audit = time.monotonic()
                await self.db.insert_audit(
                    uuid.uuid4().hex, "critical", "auth", str(exc), {}
                )
            return
        except BrokerError as exc:
            self.last_error = str(exc)
            self.worker_state = "connection error"
            return

        self.last_account = account
        self.last_positions = positions
        self.last_error = None

        from .trading import get_daily_context

        daily = await get_daily_context(self.db, account, runtime)
        if daily["blocked"]:
            self.worker_state = "blocked (daily drawdown)"
            return

        opened_any = False
        for config in configs:
            try:
                opened = await self._process_config(broker, runtime, config)
                opened_any = opened_any or opened
            except BrokerAuthError as exc:
                self.last_error = str(exc)
                self.worker_state = "auth error"
                return
            except BrokerError as exc:
                self.last_error = str(exc)
                await self.db.insert_audit(
                    uuid.uuid4().hex,
                    "error",
                    "worker",
                    f"{config['name']}: {exc}",
                    {"configId": config["id"]},
                )
            except Exception as exc:
                self.last_error = str(exc)
                await self.db.insert_audit(
                    uuid.uuid4().hex,
                    "error",
                    "worker",
                    f"{config['name']} failed: {exc}",
                    {"configId": config["id"]},
                )

        if opened_any:
            try:
                self.last_positions = await broker.positions()
                self.last_account = await build_account_summary(broker, self.db, runtime)
            except BrokerError:
                pass
        self.worker_state = "running"
        self.last_heartbeat = datetime.now(timezone.utc)

    async def _prepare_frame(self, broker: BrokerBase, instrument: str, granularity: str):
        await load_candles(
            broker, self.db, self.settings, instrument, granularity, force=False
        )
        df = await self.db.candles_df(instrument, granularity)
        is_live = broker.is_live
        if is_live and not df.empty:
            interval = GRANULARITY_SECONDS.get(granularity, 3600)
            age = (datetime.now(timezone.utc) - df.index[-1].to_pydatetime()).total_seconds()
            if age > interval * 1.1:
                recent = await broker.candles(instrument, granularity, count=300)
                if not recent.empty:
                    recent = recent[recent["complete"] != False]  # noqa: E712
                    if not recent.empty:
                        await self.db.upsert_candles(recent, instrument, granularity, "oanda")
                        df = await self.db.candles_df(instrument, granularity)
        if "complete" in df.columns:
            complete_df = df[df["complete"].astype(bool)]
            if len(complete_df) >= 100:
                df = complete_df
        return df.tail(700)

    async def _process_config(
        self, broker: BrokerBase, runtime: RuntimeConfig, config: dict[str, Any]
    ) -> bool:
        instrument = config["instrument"]
        granularity = config["granularity"]
        strategy = config["strategy"]
        session = config["session"]
        config_id = config["id"]

        df = await self._prepare_frame(broker, instrument, granularity)
        if df.empty or len(df) < 70:
            return False

        bar_time = df.index[-1].isoformat()
        processed = await self.db.kv_get(f"bar:{config_id}")
        if processed and processed.get("time") == bar_time:
            return False

        positions = [p for p in self.last_positions if p.instrument == instrument]
        if positions:
            if live_exit_signal(df, strategy, session, positions[0].type):
                for position in positions:
                    await close_tracked_position(
                        broker,
                        self.db,
                        runtime,
                        position,
                        reason=f"strategy exit ({strategy}/{session})",
                        source="bot",
                    )
                await self.db.kv_set(
                    f"bar:{config_id}", {"time": bar_time, "action": "close"}
                )
                return False
            await self.db.kv_set(f"bar:{config_id}", {"time": bar_time, "action": "hold"})
            return False

        signal = latest_signal(df, strategy, session)
        if not signal:
            await self.db.kv_set(
                f"bar:{config_id}", {"time": bar_time, "action": "none"}
            )
            return False

        spec = get_spec(instrument)
        atr = float(signal["atr"])
        stop_pips = max(2.0, atr / spec.pip_size * float(config["atr_stop_multiplier"]))
        take_profit_pips = max(
            2.0, atr / spec.pip_size * float(config["atr_take_profit_multiplier"])
        )
        self.last_signal = {
            "configId": config_id,
            "instrument": instrument,
            "strategy": strategy,
            "session": session,
            "action": signal["action"],
            "barTime": bar_time,
            "atr": atr,
            "stopPips": round(stop_pips, 2),
            "takeProfitPips": round(take_profit_pips, 2),
        }

        # First pass: size the order from risk and margin.
        account = self.last_account or await build_account_summary(broker, self.db, runtime)
        specs = await broker.instrument_specs()
        spec = specs.get(instrument) or spec
        try:
            prices = await broker.pricing([instrument])
            price = prices.get(instrument)
        except BrokerError:
            price = None
        if price is None:
            bid, ask, spread = synthetic_prices(instrument)
        else:
            bid, ask, spread = price.bid, price.ask, price.spread_pips or spec.default_spread_pips

        from .models import TradePreviewRequest

        preview = await build_trade_preview(
            TradePreviewRequest(
                instrument=instrument,
                direction=signal["action"],  # type: ignore[arg-type]
                risk_percent=float(config["risk_percent"]),
                stop_loss_pips=stop_pips,
                take_profit_pips=take_profit_pips,
            ),
            account=account,
            spec=spec,
            bid=bid,
            ask=ask,
            spread_pips=spread,
            default_risk_percent=runtime.risk_percent,
        )
        if preview.recommended_units < 1:
            await self.db.kv_set(
                f"bar:{config_id}",
                {"time": bar_time, "action": "rejected", "reason": "size_zero"},
            )
            await self.db.insert_audit(
                uuid.uuid4().hex,
                "warning",
                "guardrail",
                f"{config['name']}: calculated size is zero — {', '.join(preview.reasons)}",
                {"preview": preview.model_dump()},
            )
            return False

        request = TradeOrderRequest(
            instrument=instrument,
            direction=signal["action"],  # type: ignore[arg-type]
            units=preview.recommended_units,
            stop_loss_pips=stop_pips,
            take_profit_pips=take_profit_pips,
            risk_percent=float(config["risk_percent"]),
            strategy=strategy,
            confirm=True,
        )
        result = await execute_trade(
            broker,
            self.db,
            runtime,
            request,
            source="bot",
            strategy=strategy,
            config_id=config_id,
            account=account,
            positions=self.last_positions,
        )
        await self.db.kv_set(
            f"bar:{config_id}",
            {
                "time": bar_time,
                "action": "order" if result.accepted else "rejected",
                "orderId": result.order_id,
            },
        )
        return result.accepted

    async def status(
        self, account: AccountSummary | None = None, positions: list[Position] | None = None
    ) -> BotStatus:
        runtime = await load_runtime(self.db, self.settings)
        configs = await self.db.list_bot_configs()
        enabled = sum(1 for c in configs if c["enabled"])
        account = account or self.last_account
        positions = positions if positions is not None else self.last_positions

        guardrails = None
        if account:
            start_equity = float(await self.db.kv_get("daily_start_equity") or account.effective_nav)
            daily_pnl = account.effective_nav - start_equity
            drawdown_pct = (
                max(0.0, -daily_pnl / start_equity * 100) if start_equity > 0 else 0.0
            )
            usd_pairs = len({p.instrument for p in positions if "USD" in p.instrument})
            guardrails = GuardrailState(
                max_risk_percent=runtime.risk_percent,
                daily_max_drawdown_percent=runtime.daily_max_drawdown_pct,
                max_concurrent_usd_pairs=runtime.max_concurrent_usd_pairs,
                daily_start_equity=round(start_equity, 2),
                daily_pnl=round(daily_pnl, 2),
                daily_drawdown_percent=round(drawdown_pct, 3),
                daily_blocked=bool(await self.db.kv_get("daily_blocked") or False),
                open_usd_pairs=usd_pairs,
                margin_available=account.effective_margin_available,
            )

        return BotStatus(
            running=self.running,
            kill_switch=runtime.kill_switch,
            connected=bool(account and account.connected),
            token_configured=runtime.configured,
            environment=runtime.environment,
            worker_state=self.worker_state,
            last_heartbeat=self.last_heartbeat,
            last_error=self.last_error,
            configs_enabled=enabled,
            open_positions=len(positions),
            guardrails=guardrails,
            last_signal=self.last_signal,
        )
