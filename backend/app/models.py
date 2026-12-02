from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

Direction = Literal["buy", "sell"]
Granularity = Literal["M15", "H1", "H4"]
StrategyId = Literal["session_breakout", "ema_rsi_pullback", "bollinger_mean_reversion"]
SessionId = Literal["london_open", "london_ny_overlap", "all"]


class ApiModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="ignore",
    )


class HealthResponse(ApiModel):
    status: str
    version: str
    environment: str
    connected: bool
    kill_switch: bool
    database: str
    time: datetime


class AccountSummary(ApiModel):
    connected: bool
    environment: str
    source: Literal["oanda", "synthetic"]
    account_id: str
    currency: str = "USD"
    balance: float
    nav: float
    unrealized_pl: float = 0.0
    realized_pl: float = 0.0
    margin_available: float
    margin_used: float
    margin_rate: float
    leverage: float
    open_trade_count: int = 0
    open_position_count: int = 0
    pending_order_count: int = 0
    virtual_bankroll_cap: float | None = None
    virtual_pnl: float = 0.0
    effective_balance: float
    effective_nav: float
    effective_margin_available: float
    effective_margin_used: float
    max_next_trade_units: int = 0
    max_units_by_instrument: dict[str, int] = Field(default_factory=dict)
    max_next_trade_notional_usd: float = 0.0
    max_next_trade_risk_usd: float = 0.0
    max_next_trade_limiting_factor: Literal["RISK_RULE", "FREE_MARGIN"] = "FREE_MARGIN"
    active_risk_percent: float = 0.0
    daily_pnl: float = 0.0
    daily_pnl_percent: float = 0.0
    win_rate: float = 0.0
    active_bots_count: int = 0
    total_bots_count: int = 0
    kill_switch: bool = False
    last_updated: datetime
    stale: bool = False
    message: str | None = None


class Position(ApiModel):
    id: str
    instrument: str
    type: Literal["LONG", "SHORT"]
    units: float
    open_price: float
    current_price: float
    unrealized_pl: float
    margin_used: float
    stop_loss: float | None = None
    take_profit: float | None = None
    opened_at: datetime | None = None


class TradePreviewRequest(ApiModel):
    instrument: str = "EUR_USD"
    direction: Direction = "buy"
    risk_percent: float | None = Field(default=None, gt=0, le=100)
    stop_loss_pips: float | None = Field(default=None, gt=0, le=5000)
    take_profit_pips: float | None = Field(default=None, gt=0, le=10000)
    atr: float | None = Field(default=None, gt=0)
    atr_stop_multiplier: float | None = Field(default=None, gt=0, le=20)
    atr_take_profit_multiplier: float | None = Field(default=None, gt=0, le=50)
    entry_price: float | None = Field(default=None, gt=0)
    units: int | None = Field(default=None, ge=1)


class TradePreviewResponse(ApiModel):
    instrument: str
    direction: Direction
    entry_price: float
    bid: float
    ask: float
    spread_pips: float
    pip_size: float
    stop_loss_pips: float
    take_profit_pips: float
    stop_loss_price: float
    take_profit_price: float
    risk_percent: float
    risk_amount: float
    recommended_units: int
    required_margin: float
    dollar_risk: float
    pip_value: float
    notional: float
    margin_available: float
    remaining_free_margin: float
    leverage: float
    max_units_by_risk: int
    max_units_by_margin: int
    account_balance: float
    virtual_bankroll_cap: float | None
    valid: bool
    reasons: list[str] = Field(default_factory=list)


class TradeOrderRequest(ApiModel):
    instrument: str = "EUR_USD"
    direction: Direction
    units: int = Field(gt=0)
    stop_loss_pips: float = Field(default=20, gt=0, le=5000)
    take_profit_pips: float = Field(default=40, gt=0, le=10000)
    risk_percent: float | None = None
    strategy: str | None = None
    confirm: bool = False


class OrderResult(ApiModel):
    accepted: bool
    order_id: str | None = None
    status: str
    message: str
    preview: TradePreviewResponse | None = None
    trade: "TradeLog | None" = None


class PerformanceMetrics(ApiModel):
    start: datetime | None = None
    end: datetime | None = None
    bars: int = 0
    starting_balance: float = 0
    final_balance: float = 0
    dollar_pnl: float = 0
    total_return_pct: float = 0
    max_drawdown_pct: float = 0
    dollar_max_drawdown: float = 0
    win_rate: float = 0
    profit_factor: float = 0
    sharpe: float = 0
    sortino: float = 0
    trades: int = 0
    avg_trade: float = 0
    exposure_pct: float = 0


class EquityPoint(ApiModel):
    time: datetime
    equity: float
    drawdown_pct: float = 0
    phase: Literal["in_sample", "out_of_sample"]


class EquityHistoryPoint(ApiModel):
    timestamp: datetime
    equity: float
    drawdown_percent: float = 0


class EquityHistoryResponse(ApiModel):
    range: str
    points: list[EquityHistoryPoint]


class BacktestTrade(ApiModel):
    id: int
    instrument: str
    direction: Literal["LONG", "SHORT"]
    units: float
    entry_time: datetime
    exit_time: datetime
    entry_price: float
    exit_price: float
    pnl: float
    return_pct: float
    stop_loss: float | None = None
    take_profit: float | None = None
    phase: Literal["in_sample", "out_of_sample"]


class ParameterSweepRow(ApiModel):
    id: str
    sl_atr: float
    tp_atr: float
    risk_percent: float
    net_return_percent: float
    net_profit_usd: float
    sharpe_ratio: float
    oos_sharpe_ratio: float
    profit_factor: float
    max_drawdown_percent: float
    max_drawdown_usd: float
    total_trades: int


class BacktestRequest(ApiModel):
    strategy: StrategyId = "session_breakout"
    instrument: str = "EUR_USD"
    granularity: Granularity = "M15"
    starting_balance: float = Field(default=10_000, gt=0, le=100_000_000)
    risk_percent: float = Field(default=1.0, gt=0, le=20)
    session: SessionId = "london_open"
    atr_stop_multiplier: float = Field(default=1.5, gt=0, le=20)
    atr_take_profit_multiplier: float = Field(default=2.0, gt=0, le=50)
    spread_pips: float = Field(default=1.0, ge=0, le=50)
    split_ratio: float = Field(default=0.7, gt=0.3, lt=0.9)
    start: date | None = None
    end: date | None = None
    use_cache: bool = True
    include_sweep: bool = False
    params: dict[str, float] = Field(default_factory=dict)


class BacktestResult(ApiModel):
    id: str
    request: BacktestRequest
    in_sample: PerformanceMetrics
    out_of_sample: PerformanceMetrics
    equity_curve: list[EquityPoint]
    trades: list[BacktestTrade]
    parameter_sweep: list[ParameterSweepRow] = Field(default_factory=list)
    data_source: str
    bars: int
    cached: bool
    duration_ms: int
    created_at: datetime


class StrategyInfo(ApiModel):
    id: StrategyId
    name: str
    description: str
    default_params: dict[str, Any] = Field(default_factory=dict)
    sessions: list[SessionId] = Field(default_factory=list)


class BotConfig(ApiModel):
    id: str
    name: str
    strategy: StrategyId
    instrument: str
    granularity: Granularity
    enabled: bool = False
    risk_percent: float = 1.0
    session: SessionId = "london_open"
    atr_stop_multiplier: float = 1.5
    atr_take_profit_multiplier: float = 2.0
    spread_pips: float = 1.0
    updated_at: datetime | None = None


class BotConfigUpdate(ApiModel):
    name: str | None = None
    strategy: StrategyId | None = None
    instrument: str | None = None
    granularity: Granularity | None = None
    enabled: bool | None = None
    risk_percent: float | None = Field(default=None, gt=0, le=20)
    session: SessionId | None = None
    atr_stop_multiplier: float | None = Field(default=None, gt=0, le=20)
    atr_take_profit_multiplier: float | None = Field(default=None, gt=0, le=50)
    spread_pips: float | None = Field(default=None, ge=0, le=50)


class BotConfigCreate(ApiModel):
    name: str = Field(min_length=1, max_length=120)
    strategy: StrategyId = "session_breakout"
    instrument: str = "EUR_USD"
    granularity: Granularity = "H1"
    enabled: bool = False
    risk_percent: float = Field(default=1.0, gt=0, le=20)
    session: SessionId = "london_open"
    atr_stop_multiplier: float = Field(default=1.5, gt=0, le=20)
    atr_take_profit_multiplier: float = Field(default=2.0, gt=0, le=50)
    spread_pips: float = Field(default=1.0, ge=0, le=50)


class GuardrailState(ApiModel):
    max_risk_percent: float
    daily_max_drawdown_percent: float
    max_concurrent_usd_pairs: int
    daily_start_equity: float
    daily_pnl: float
    daily_drawdown_percent: float
    daily_blocked: bool
    open_usd_pairs: int
    margin_available: float


class BotStatus(ApiModel):
    running: bool
    kill_switch: bool
    connected: bool
    token_configured: bool
    environment: str
    worker_state: str
    last_heartbeat: datetime | None = None
    last_error: str | None = None
    configs_enabled: int = 0
    open_positions: int = 0
    guardrails: GuardrailState | None = None
    last_signal: dict[str, Any] | None = None


class TradeLog(ApiModel):
    id: str
    timestamp: datetime
    instrument: str
    direction: Literal["buy", "sell"]
    units: float
    entry_price: float | None = None
    exit_price: float | None = None
    stop_loss: float | None = None
    take_profit: float | None = None
    pnl: float | None = None
    status: Literal["submitted", "filled", "closed", "rejected", "cancelled"]
    reason: str | None = None
    strategy: str | None = None
    order_id: str | None = None
    risk_amount: float | None = None
    margin_required: float | None = None
    source: str = "bot"
    environment: str = "practice"


class ClosePositionRequest(ApiModel):
    position_id: str | None = None
    instrument: str | None = None


class ClosePositionResponse(ApiModel):
    accepted: bool
    message: str
    trade: TradeLog
    account: AccountSummary
    positions: list[Position] = Field(default_factory=list)


class BrokerConnectionTestRequest(ApiModel):
    environment: Literal["practice", "live"] = "practice"
    account_id: str = ""
    access_token: str = ""


class BrokerConnectionTestResult(ApiModel):
    connected: bool
    latency_ms: int
    environment: str
    endpoint: str
    account_currency: str = "USD"
    server_time_utc: datetime
    message: str


class NewsEvent(ApiModel):
    id: str
    title: str
    currency: str
    impact: Literal["HIGH", "MEDIUM"]
    scheduled_utc: datetime
    countdown: str


class AuditEvent(ApiModel):
    id: str
    timestamp: datetime
    level: Literal["info", "warning", "error", "critical"]
    category: str
    message: str
    details: dict[str, Any] | None = None


class AppSettings(ApiModel):
    environment: str
    account_id: str
    token_configured: bool
    token_preview: str | None = None
    virtual_bankroll_cap: float
    kill_switch: bool
    risk_percent: float
    daily_max_drawdown_pct: float
    max_concurrent_usd_pairs: int
    news_filter_enabled: bool = True
    news_pause_minutes_before: int = 30
    news_pause_minutes_after: int = 15
    database_path: str
    candle_dir: str
    bot_poll_seconds: int


class AppSettingsUpdate(ApiModel):
    environment: Literal["practice", "live"] | None = None
    account_id: str | None = None
    access_token: str | None = None
    clear_token: bool = False
    virtual_bankroll_cap: float | None = Field(default=None, ge=0)
    kill_switch: bool | None = None
    risk_percent: float | None = Field(default=None, gt=0, le=100)
    daily_max_drawdown_pct: float | None = Field(default=None, gt=0, le=100)
    max_concurrent_usd_pairs: int | None = Field(default=None, ge=1, le=20)
    news_filter_enabled: bool | None = None
    news_pause_minutes_before: int | None = Field(default=None, ge=1, le=240)
    news_pause_minutes_after: int | None = Field(default=None, ge=1, le=240)


class BankrollCapUpdate(ApiModel):
    cap: float = Field(ge=0)
    reset_baseline: bool = True


class ResetBalanceResponse(ApiModel):
    ok: bool
    message: str
    cap: float
    baseline_balance: float
    account: AccountSummary


class Candle(ApiModel):
    time: datetime
    open: float
    high: float
    low: float
    close: float
    volume: float
    complete: bool = True


class CandleResponse(ApiModel):
    instrument: str
    granularity: str
    source: str
    count: int
    candles: list[Candle]


class CacheEntry(ApiModel):
    instrument: str
    granularity: str
    rows: int
    latest: datetime | None = None
    source: str = "unknown"
    stale: bool = True
    parquet_bytes: int = 0


class CacheStatus(ApiModel):
    entries: list[CacheEntry]
    directory: str
    total_rows: int


class CacheRefreshRequest(ApiModel):
    instruments: list[str] = Field(default_factory=lambda: ["EUR_USD", "GBP_USD", "USD_JPY", "USD_CAD"])
    granularities: list[Granularity] = Field(default_factory=lambda: ["M15", "H1", "H4"])
    force: bool = False


class CacheRefreshResponse(ApiModel):
    refreshed: list[CacheEntry]
    source: str
    duration_ms: int


TradeLog.model_rebuild()
OrderResult.model_rebuild()
