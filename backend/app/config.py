from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Environment-level defaults. Runtime values can be overridden in SQLite."""

    model_config = SettingsConfigDict(
        env_file=(".env", "backend/.env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Forex Lab"
    version: str = "2.0.0"

    oanda_env: Literal["practice", "live"] = "practice"
    oanda_account_id: str = ""
    oanda_access_token: str = ""

    virtual_allocation_cap: float = Field(default=1000.0, ge=0)
    database_path: str = "/data/forex_lab.db"
    candle_dir: str = "/data/candles"
    static_dir: str = ""

    default_risk_pct: float = Field(default=1.0, gt=0, le=100)
    daily_max_drawdown_pct: float = Field(default=3.0, gt=0, le=100)
    max_concurrent_usd_pairs: int = Field(default=2, ge=1, le=20)
    news_filter_enabled: bool = True
    news_pause_minutes_before: int = Field(default=30, ge=1, le=240)
    news_pause_minutes_after: int = Field(default=15, ge=1, le=240)
    kill_switch: bool = True

    bot_poll_seconds: int = Field(default=20, ge=5, le=3600)
    ws_interval_seconds: float = Field(default=2.0, ge=0.5, le=60)
    synthetic_bars: int = Field(default=6000, ge=300, le=100_000)
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def db_path(self) -> Path:
        return Path(self.database_path).expanduser().resolve()

    @property
    def candles_path(self) -> Path:
        return Path(self.candle_dir).expanduser().resolve()

    @property
    def cors_origin_list(self) -> list[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
