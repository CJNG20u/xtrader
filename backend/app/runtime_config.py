from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from .config import Settings
from .db import Database


@dataclass
class RuntimeConfig:
    environment: Literal["practice", "live"]
    account_id: str
    access_token: str
    virtual_bankroll_cap: float
    kill_switch: bool
    risk_percent: float
    daily_max_drawdown_pct: float
    max_concurrent_usd_pairs: int
    news_filter_enabled: bool = True
    news_pause_minutes_before: int = 30
    news_pause_minutes_after: int = 15

    @property
    def configured(self) -> bool:
        return bool(self.account_id.strip() and self.access_token.strip())

    @property
    def base_url(self) -> str:
        if self.environment == "live":
            return "https://api-fxtrade.oanda.com"
        return "https://api-fxpractice.oanda.com"

    def token_preview(self) -> str | None:
        token = self.access_token.strip()
        if not token:
            return None
        if len(token) <= 8:
            return "•" * len(token)
        return f"{token[:4]}…{token[-4:]}"


async def load_runtime(db: Database, settings: Settings) -> RuntimeConfig:
    stored = await db.get_settings()

    def pick(key: str, default):
        value = stored.get(key)
        return default if value is None else value

    environment = str(pick("oanda_env", settings.oanda_env)).lower()
    if environment not in {"practice", "live"}:
        environment = "practice"

    return RuntimeConfig(
        environment=environment,  # type: ignore[arg-type]
        account_id=str(pick("oanda_account_id", settings.oanda_account_id) or ""),
        access_token=str(pick("oanda_access_token", settings.oanda_access_token) or ""),
        virtual_bankroll_cap=max(0.0, float(pick("virtual_bankroll_cap", settings.virtual_allocation_cap))),
        kill_switch=bool(pick("kill_switch", settings.kill_switch)),
        risk_percent=float(pick("risk_percent", settings.default_risk_pct)),
        daily_max_drawdown_pct=float(
            pick("daily_max_drawdown_pct", settings.daily_max_drawdown_pct)
        ),
        max_concurrent_usd_pairs=int(
            pick("max_concurrent_usd_pairs", settings.max_concurrent_usd_pairs)
        ),
        news_filter_enabled=bool(
            pick("news_filter_enabled", settings.news_filter_enabled)
        ),
        news_pause_minutes_before=int(
            pick("news_pause_minutes_before", settings.news_pause_minutes_before)
        ),
        news_pause_minutes_after=int(
            pick("news_pause_minutes_after", settings.news_pause_minutes_after)
        ),
    )
