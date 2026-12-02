/**
 * Meridian FX — Live API adapter for the FastAPI backend in `backend/`.
 *
 * The UI components consume the typed contracts exported here. Every function
 * below talks to the same-origin `/api` surface (Vite proxies it in dev, and the
 * FastAPI container serves both the API and the built PWA in production).
 */

export type TradingEnvironment = 'practice' | 'live';
export type CurrencyPair = 'EUR_USD' | 'GBP_USD' | 'USD_JPY' | 'USD_CAD';
export type Timeframe = 'M15' | 'H1' | 'H4';
export type SessionFilter = 'ALL_HOURS' | 'LONDON_OPEN' | 'LONDON_NY_OVERLAP';
export type StrategyType =
  | 'SESSION_BREAKOUT'
  | 'EMA_TREND_RSI_PULLBACK'
  | 'BOLLINGER_MEAN_REVERSION';
export type ChartTimeRange = '1D' | '1W' | '1M' | 'ALL';

export interface AccountSummary {
  environment: TradingEnvironment;
  accountId: string;
  currency: string;
  balance: number;
  nav: number;
  equity: number;
  openPnl: number;
  dailyPnl: number;
  dailyPnlPercent: number;
  marginAvailable: number;
  marginUsed: number;
  marginUsedPercent: number;
  leverage: number;
  virtualBankrollCap: number;
  maxNextTradeUnits: number;
  maxNextTradeNotionalUsd: number;
  maxNextTradeRiskUsd: number;
  maxNextTradeLimitingFactor: 'RISK_RULE' | 'FREE_MARGIN';
  activeRiskPercent: number;
  winRate: number;
  activeBotsCount: number;
  totalBotsCount: number;
  killSwitchActive: boolean;
}

export interface EquityCurvePoint {
  timestamp: string;
  label: string;
  equity: number;
  drawdownPercent: number;
}

export interface Position {
  id: string;
  pair: CurrencyPair;
  displayPair: string;
  direction: 'LONG' | 'SHORT';
  units: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  takeProfit: number;
  unrealizedPnl: number;
  unrealizedPips: number;
  openedAt: string;
  strategyName: string;
  pipSize: number;
  pipValueUsdPerUnit: number;
}

export interface TradeLog {
  id: string;
  timestamp: string;
  pair: CurrencyPair;
  displayPair: string;
  direction: 'LONG' | 'SHORT';
  strategyName: string;
  units: number;
  entryPrice: number;
  exitPrice: number;
  pips: number;
  pnl: number;
  status: 'FILLED' | 'CLOSED_TP' | 'CLOSED_SL' | 'MANUAL_CLOSE' | 'REJECTED';
}

export interface BacktestRequest {
  pair: CurrencyPair;
  timeframe: Timeframe;
  startDate: string;
  endDate: string;
  sessionFilter: SessionFilter;
  strategy: StrategyType;
  stopLossAtrMultiplier: number;
  takeProfitAtrMultiplier: number;
  riskPercentPerTrade: number;
  simulatedSpreadPips: number;
  inSampleSplitPercent: number;
  startingBankroll: number;
}

export interface BacktestEquityPoint {
  date: string;
  inSampleEquity: number | null;
  outOfSampleEquity: number | null;
  drawdownPercent: number;
  phase: 'IS' | 'OOS';
}

export interface ParameterSweepRow {
  id: string;
  slAtr: number;
  tpAtr: number;
  riskPercent: number;
  netReturnPercent: number;
  netProfitUsd: number;
  sharpeRatio: number;
  oosSharpeRatio: number;
  profitFactor: number;
  maxDrawdownPercent: number;
  maxDrawdownUsd: number;
  totalTrades: number;
}

export interface BacktestResult {
  request: BacktestRequest;
  startingBankroll: number;
  endingEquity: number;
  netProfitUsd: number;
  netReturnPercent: number;
  sharpeRatio: number;
  profitFactor: number;
  maxDrawdownPercent: number;
  maxDrawdownUsd: number;
  avgPositionUnits: number;
  totalTrades: number;
  winRatePercent: number;
  inSampleReturnPercent: number;
  inSampleProfitUsd: number;
  outOfSampleReturnPercent: number;
  outOfSampleProfitUsd: number;
  inSampleSharpe: number;
  outOfSampleSharpe: number;
  splitDate: string;
  equityCurve: BacktestEquityPoint[];
  parameterSweep: ParameterSweepRow[];
  executionTimeMs: number;
}

export interface BotConfig {
  id: string;
  name: string;
  strategy: StrategyType;
  strategyLabel: string;
  pair: CurrencyPair;
  displayPair: string;
  timeframe: Timeframe;
  sessionFilter: SessionFilter;
  sessionLabel: string;
  sharpeRatio: number;
  oosSharpeRatio: number;
  maxDrawdownPercent: number;
  winRatePercent: number;
  profitFactor: number;
  backtestReturnPercent: number;
  deployed: boolean;
  status: 'RUNNING' | 'PAUSED' | 'STOPPED_KILL_SWITCH';
  livePnl: number;
  tradesThisWeek: number;
  lastSignalAt: string;
  params: {
    slAtr: number;
    tpAtr: number;
    riskPercent: number;
  };
}

export interface RiskGuardrails {
  maxRiskPerTradePercent: number;
  dailyMaxDrawdownCutoffPercent: number;
  maxConcurrentCorrelatedPairs: number;
  newsFilterEnabled: boolean;
  newsPauseMinutesBefore: number;
  newsPauseMinutesAfter: number;
}

export interface EconomicEvent {
  id: string;
  title: string;
  currency: string;
  impact: 'HIGH' | 'MEDIUM';
  scheduledUtc: string;
  countdown: string;
}

export interface BrokerConfig {
  oandaEnv: TradingEnvironment;
  oandaAccountId: string;
  oandaAccessToken: string;
  restEndpoint: string;
  streamEndpoint: string;
}

export interface ConnectionTestResult {
  connected: boolean;
  latencyMs: number;
  environment: TradingEnvironment;
  endpoint: string;
  accountCurrency: string;
  serverTimeUtc: string;
  message: string;
}

export interface OrderSizingRequest {
  pair: CurrencyPair;
  direction: 'LONG' | 'SHORT';
  stopLossPips: number;
  riskPercent?: number;
}

export interface OrderSizingPreview {
  pair: CurrencyPair;
  displayPair: string;
  direction: 'LONG' | 'SHORT';
  referencePrice: number;
  stopLossPrice: number;
  takeProfitPrice: number;
  stopLossPips: number;
  riskPercent: number;
  dollarRisk: number;
  recommendedUnits: number;
  standardLots: number;
  notionalUsd: number;
  requiredMargin: number;
  remainingFreeMargin: number;
  projectedMarginUsedPercent: number;
  leverage: number;
  exceedsFreeMargin: boolean;
  cappedByMargin: boolean;
  maxAllowedUnitsByMargin: number;
}

export const STRATEGY_LABELS: Record<StrategyType, string> = {
  SESSION_BREAKOUT: 'Session Breakout',
  EMA_TREND_RSI_PULLBACK: 'EMA Trend + RSI Pullback',
  BOLLINGER_MEAN_REVERSION: 'Bollinger Mean Reversion',
};

export const SESSION_LABELS: Record<SessionFilter, string> = {
  ALL_HOURS: 'All Hours (24h)',
  LONDON_OPEN: 'London Open (07:00–11:00 UTC)',
  LONDON_NY_OVERLAP: 'London/NY Overlap (12:00–16:00 UTC)',
};

export const PAIR_LABELS: Record<CurrencyPair, string> = {
  EUR_USD: 'EUR/USD',
  GBP_USD: 'GBP/USD',
  USD_JPY: 'USD/JPY',
  USD_CAD: 'USD/CAD',
};

export const BANKROLL_PRESETS = [500, 1000, 5000, 25000, 100000] as const;

const PAIR_MARKET_SPECS: Record<
  CurrencyPair,
  { price: number; pipSize: number; pipValueUsdPerUnit: number; decimals: number }
> = {
  EUR_USD: { price: 1.08792, pipSize: 0.0001, pipValueUsdPerUnit: 0.0001, decimals: 5 },
  GBP_USD: { price: 1.26715, pipSize: 0.0001, pipValueUsdPerUnit: 0.0001, decimals: 5 },
  USD_JPY: { price: 151.695, pipSize: 0.01, pipValueUsdPerUnit: 0.0000659, decimals: 3 },
  USD_CAD: { price: 1.39245, pipSize: 0.0001, pipValueUsdPerUnit: 0.0000718, decimals: 5 },
};

// -----------------------------------------------------------------------------
// Backend transport + mapping helpers
// -----------------------------------------------------------------------------

const API_BASE = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '');
const API_ROOT = `${API_BASE}/api`;
const priceCache = new Map<CurrencyPair, number>();

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_ROOT}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }
  if (!response.ok) {
    const detail =
      (payload as { detail?: string; message?: string } | null)?.detail ??
      (payload as { message?: string } | null)?.message ??
      response.statusText;
    throw new Error(typeof detail === 'string' ? detail : `Request failed (${response.status})`);
  }
  return payload as T;
}

function post<T>(path: string, body?: unknown): Promise<T> {
  return api<T>(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function put<T>(path: string, body?: unknown): Promise<T> {
  return api<T>(path, {
    method: 'PUT',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function asPair(instrument: string): CurrencyPair {
  if (instrument in PAIR_LABELS) return instrument as CurrencyPair;
  return 'EUR_USD';
}

function displayPair(pair: CurrencyPair): string {
  return PAIR_LABELS[pair];
}

function pipSizeFor(pair: CurrencyPair): number {
  return pair === 'USD_JPY' ? 0.01 : 0.0001;
}

function pipValueUsdPerUnit(pair: CurrencyPair, price: number): number {
  const spec = PAIR_MARKET_SPECS[pair];
  if (pair.endsWith('_USD')) return spec.pipSize;
  return spec.pipSize / Math.max(price, 1e-9);
}

function notionalUsdPerUnit(pair: CurrencyPair, price: number): number {
  return pair.startsWith('USD_') ? 1 : price;
}

function fallbackPrice(pair: CurrencyPair): number {
  return priceCache.get(pair) ?? PAIR_MARKET_SPECS[pair].price;
}

function formatTimestamp(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function strategyToBackend(strategy: StrategyType): string {
  switch (strategy) {
    case 'EMA_TREND_RSI_PULLBACK':
      return 'ema_rsi_pullback';
    case 'BOLLINGER_MEAN_REVERSION':
      return 'bollinger_mean_reversion';
    default:
      return 'session_breakout';
  }
}

function strategyFromBackend(strategy: string): StrategyType {
  switch (strategy) {
    case 'ema_rsi_pullback':
      return 'EMA_TREND_RSI_PULLBACK';
    case 'bollinger_mean_reversion':
      return 'BOLLINGER_MEAN_REVERSION';
    default:
      return 'SESSION_BREAKOUT';
  }
}

function sessionToBackend(session: SessionFilter): string {
  switch (session) {
    case 'LONDON_OPEN':
      return 'london_open';
    case 'LONDON_NY_OVERLAP':
      return 'london_ny_overlap';
    default:
      return 'all';
  }
}

function sessionFromBackend(session: string): SessionFilter {
  switch (session) {
    case 'london_open':
      return 'LONDON_OPEN';
    case 'london_ny_overlap':
      return 'LONDON_NY_OVERLAP';
    default:
      return 'ALL_HOURS';
  }
}

interface BackendAccount {
  environment?: string;
  accountId?: string;
  currency?: string;
  balance?: number;
  nav?: number;
  effectiveBalance?: number;
  effectiveNav?: number;
  unrealizedPl?: number;
  marginAvailable?: number;
  marginUsed?: number;
  effectiveMarginAvailable?: number;
  effectiveMarginUsed?: number;
  leverage?: number;
  virtualBankrollCap?: number | null;
  maxNextTradeUnits?: number;
  maxNextTradeNotionalUsd?: number;
  maxNextTradeRiskUsd?: number;
  maxNextTradeLimitingFactor?: 'RISK_RULE' | 'FREE_MARGIN';
  activeRiskPercent?: number;
  dailyPnl?: number;
  dailyPnlPercent?: number;
  winRate?: number;
  activeBotsCount?: number;
  totalBotsCount?: number;
  killSwitch?: boolean;
}

interface BackendPosition {
  id: string;
  instrument: string;
  type: 'LONG' | 'SHORT';
  units: number;
  openPrice: number;
  currentPrice: number;
  unrealizedPl?: number;
  marginUsed?: number;
  stopLoss?: number | null;
  takeProfit?: number | null;
  openedAt?: string | null;
}

interface BackendTradeLog {
  id: string;
  timestamp: string;
  instrument: string;
  direction: 'buy' | 'sell';
  units: number;
  entryPrice?: number | null;
  exitPrice?: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
  pnl?: number | null;
  status: 'submitted' | 'filled' | 'closed' | 'rejected' | 'cancelled';
  reason?: string | null;
  strategy?: string | null;
  source?: string;
  environment?: string;
}

interface BackendBotConfig {
  id: string;
  name: string;
  strategy: string;
  instrument: string;
  granularity: Timeframe;
  enabled: boolean;
  riskPercent: number;
  session: string;
  atrStopMultiplier: number;
  atrTakeProfitMultiplier: number;
  spreadPips: number;
}

interface BackendBotStatus {
  running?: boolean;
  killSwitch?: boolean;
  connected?: boolean;
  workerState?: string;
  lastSignal?: { barTime?: string } | null;
}

interface BackendSettings {
  environment: TradingEnvironment;
  accountId: string;
  tokenConfigured?: boolean;
  tokenPreview?: string | null;
  virtualBankrollCap: number;
  killSwitch: boolean;
  riskPercent: number;
  dailyMaxDrawdownPct: number;
  maxConcurrentUsdPairs: number;
  newsFilterEnabled?: boolean;
  newsPauseMinutesBefore?: number;
  newsPauseMinutesAfter?: number;
}

function mapAccount(raw: BackendAccount): AccountSummary {
  const balance = Number(raw.effectiveBalance ?? raw.balance ?? 0);
  const nav = Number(raw.effectiveNav ?? raw.nav ?? balance);
  const marginAvailable = Number(raw.effectiveMarginAvailable ?? raw.marginAvailable ?? 0);
  const marginUsed = Number(raw.effectiveMarginUsed ?? raw.marginUsed ?? 0);
  return {
    environment: raw.environment === 'live' ? 'live' : 'practice',
    accountId: raw.accountId ?? 'DEMO-000-000-000',
    currency: raw.currency ?? 'USD',
    balance,
    nav,
    equity: nav,
    openPnl: nav - balance,
    dailyPnl: Number(raw.dailyPnl ?? 0),
    dailyPnlPercent: Number(raw.dailyPnlPercent ?? 0),
    marginAvailable,
    marginUsed,
    marginUsedPercent: nav > 0 ? Math.min(100, (marginUsed / nav) * 100) : 0,
    leverage: Number(raw.leverage ?? 30),
    virtualBankrollCap: Number(raw.virtualBankrollCap ?? balance),
    maxNextTradeUnits: Number(raw.maxNextTradeUnits ?? 0),
    maxNextTradeNotionalUsd: Number(raw.maxNextTradeNotionalUsd ?? 0),
    maxNextTradeRiskUsd: Number(raw.maxNextTradeRiskUsd ?? 0),
    maxNextTradeLimitingFactor: raw.maxNextTradeLimitingFactor ?? 'FREE_MARGIN',
    activeRiskPercent: Number(raw.activeRiskPercent ?? 0),
    winRate: Number(raw.winRate ?? 0),
    activeBotsCount: Number(raw.activeBotsCount ?? 0),
    totalBotsCount: Number(raw.totalBotsCount ?? 0),
    killSwitchActive: Boolean(raw.killSwitch),
  };
}

function mapPosition(raw: BackendPosition): Position {
  const pair = asPair(raw.instrument);
  const pipSize = pipSizeFor(pair);
  const pipValue = pipValueUsdPerUnit(pair, raw.currentPrice);
  const direction = raw.type === 'SHORT' ? 'SHORT' : 'LONG';
  const signedDiff =
    direction === 'LONG'
      ? raw.currentPrice - raw.openPrice
      : raw.openPrice - raw.currentPrice;
  const pips = signedDiff / pipSize;
  const pnl = Number(raw.unrealizedPl ?? pips * raw.units * pipValue);
  const defaultStop = direction === 'LONG' ? raw.openPrice - 20 * pipSize : raw.openPrice + 20 * pipSize;
  const defaultTarget = direction === 'LONG' ? raw.openPrice + 40 * pipSize : raw.openPrice - 40 * pipSize;
  return {
    id: raw.id,
    pair,
    displayPair: displayPair(pair),
    direction,
    units: Math.abs(Number(raw.units)),
    entryPrice: Number(raw.openPrice),
    currentPrice: Number(raw.currentPrice),
    stopLoss: Number(raw.stopLoss ?? defaultStop),
    takeProfit: Number(raw.takeProfit ?? defaultTarget),
    unrealizedPnl: pnl,
    unrealizedPips: pips,
    openedAt: formatTimestamp(raw.openedAt),
    strategyName: 'OANDA Position',
    pipSize,
    pipValueUsdPerUnit: pipValue,
  };
}

function mapTradeLog(raw: BackendTradeLog): TradeLog {
  const pair = asPair(raw.instrument);
  const pipSize = pipSizeFor(pair);
  const direction = raw.direction === 'buy' ? 'LONG' : 'SHORT';
  const entry = Number(raw.entryPrice ?? 0);
  const exit = Number(raw.exitPrice ?? raw.entryPrice ?? 0);
  const signedDiff =
    raw.exitPrice != null ? (direction === 'LONG' ? exit - entry : entry - exit) : 0;
  const pips = signedDiff / pipSize;
  const pipValue = pipValueUsdPerUnit(pair, exit || entry || fallbackPrice(pair));
  const pnl = Number(raw.pnl ?? pips * Number(raw.units) * pipValue);

  let status: TradeLog['status'];
  if (raw.status === 'rejected' || raw.status === 'cancelled') {
    status = 'REJECTED';
  } else if (raw.status === 'closed') {
    status = raw.source === 'manual' ? 'MANUAL_CLOSE' : pnl >= 0 ? 'CLOSED_TP' : 'CLOSED_SL';
  } else {
    status = 'FILLED';
  }

  return {
    id: raw.id,
    timestamp: formatTimestamp(raw.timestamp),
    pair,
    displayPair: displayPair(pair),
    direction,
    strategyName: raw.strategy ? STRATEGY_LABELS[strategyFromBackend(raw.strategy)] : 'Manual Order',
    units: Math.abs(Number(raw.units)),
    entryPrice: entry,
    exitPrice: exit,
    pips,
    pnl,
    status,
  };
}

function mapBot(raw: BackendBotConfig, status: BackendBotStatus | null): BotConfig {
  const pair = asPair(raw.instrument);
  const strategy = strategyFromBackend(raw.strategy);
  const enabled = Boolean(raw.enabled);
  const killSwitch = Boolean(status?.killSwitch);
  const botStatus: BotConfig['status'] = !enabled
    ? 'PAUSED'
    : killSwitch
    ? 'STOPPED_KILL_SWITCH'
    : 'RUNNING';
  const lastSignal = status?.lastSignal?.barTime
    ? formatTimestamp(status.lastSignal.barTime).slice(11, 16)
    : enabled
    ? 'Awaiting tick'
    : 'Paused';
  return {
    id: raw.id,
    name: raw.name,
    strategy,
    strategyLabel: STRATEGY_LABELS[strategy],
    pair,
    displayPair: displayPair(pair),
    timeframe: raw.granularity,
    sessionFilter: sessionFromBackend(raw.session),
    sessionLabel:
      raw.session === 'london_open'
        ? 'London Open'
        : raw.session === 'london_ny_overlap'
        ? 'London/NY Overlap'
        : 'All Hours',
    sharpeRatio: 0,
    oosSharpeRatio: 0,
    maxDrawdownPercent: 0,
    winRatePercent: 0,
    profitFactor: 0,
    backtestReturnPercent: 0,
    deployed: enabled,
    status: botStatus,
    livePnl: 0,
    tradesThisWeek: 0,
    lastSignalAt: lastSignal,
    params: {
      slAtr: Number(raw.atrStopMultiplier),
      tpAtr: Number(raw.atrTakeProfitMultiplier),
      riskPercent: Number(raw.riskPercent),
    },
  };
}

function mapSettings(raw: BackendSettings): BrokerConfig {
  const live = raw.environment === 'live';
  return {
    oandaEnv: live ? 'live' : 'practice',
    oandaAccountId: raw.accountId ?? '',
    // Never send the stored token back to the browser. The backend preserves it
    // when the field is left blank on save.
    oandaAccessToken: '',
    restEndpoint: live
      ? 'https://api-fxtrade.oanda.com/v3'
      : 'https://api-fxpractice.oanda.com/v3',
    streamEndpoint: live
      ? 'https://stream-fxtrade.oanda.com/v3'
      : 'https://stream-fxpractice.oanda.com/v3',
  };
}

async function refreshPrices(): Promise<void> {
  try {
    const data = await api<{
      prices?: Record<string, { mid?: number }>;
    }>('/prices');
    for (const [symbol, quote] of Object.entries(data.prices ?? {})) {
      const pair = asPair(symbol);
      if (quote?.mid) priceCache.set(pair, Number(quote.mid));
    }
  } catch {
    // Pricing is best-effort; account/position data remains authoritative.
  }
}

function equityLabel(range: ChartTimeRange, timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;
  if (range === '1D') {
    return `${String(date.getUTCHours()).padStart(2, '0')}:00`;
  }
  if (range === 'ALL') {
    return date.toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    });
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

// -----------------------------------------------------------------------------
// Account, equity, positions and virtual bankroll
// -----------------------------------------------------------------------------

export async function fetchAccountSummary(): Promise<AccountSummary> {
  await refreshPrices();
  const raw = await api<BackendAccount>('/account/summary');
  return mapAccount(raw);
}

export async function updateVirtualBankrollCap(amount: number): Promise<{
  account: AccountSummary;
  positions: Position[];
}> {
  const sanitized = Math.max(100, Math.min(10000000, Math.round(amount)));
  await post<BackendAccount>('/bankroll/cap', {
    cap: sanitized,
    resetBaseline: true,
  });
  const [account, positions] = await Promise.all([
    fetchAccountSummary(),
    fetchOpenPositions(),
  ]);
  return { account, positions };
}

export async function resetPracticeBalance(): Promise<{
  account: AccountSummary;
  positions: Position[];
  tradeLogs: TradeLog[];
}> {
  await post('/practice/reset');
  const [account, positions, tradeLogs] = await Promise.all([
    fetchAccountSummary(),
    fetchOpenPositions(),
    fetchTradeLogs(),
  ]);
  return { account, positions, tradeLogs };
}

export function calculateOrderSizing(
  req: OrderSizingRequest,
  accountSnapshot?: AccountSummary
): OrderSizingPreview {
  const acct = accountSnapshot ?? {
    nav: 0,
    activeRiskPercent: 1,
    marginAvailable: 0,
    marginUsed: 0,
    leverage: 30,
  } as AccountSummary;
  const spec = PAIR_MARKET_SPECS[req.pair];
  const refPrice = fallbackPrice(req.pair);
  const stopPips = Math.max(1, req.stopLossPips);
  const riskPct = req.riskPercent ?? acct.activeRiskPercent;

  const dollarRisk = Math.max(0, acct.nav * (riskPct / 100));
  const riskPerUnitUsd = stopPips * pipValueUsdPerUnit(req.pair, refPrice);
  const idealUnits = riskPerUnitUsd > 0 ? Math.floor(dollarRisk / riskPerUnitUsd) : 0;

  const unitNotionalMultiplier = notionalUsdPerUnit(req.pair, refPrice);
  const maxAllowedUnitsByMargin = Math.max(
    0,
    Math.floor((acct.marginAvailable * acct.leverage) / unitNotionalMultiplier)
  );

  const cappedByMargin = idealUnits > maxAllowedUnitsByMargin;
  const recommendedUnits = Math.max(0, Math.min(idealUnits, maxAllowedUnitsByMargin));
  const notionalUsd = Number((recommendedUnits * unitNotionalMultiplier).toFixed(2));
  const requiredMargin = Number((notionalUsd / acct.leverage).toFixed(2));
  const remainingFreeMargin = Number(Math.max(0, acct.marginAvailable - requiredMargin).toFixed(2));
  const projectedMarginUsed = acct.marginUsed + requiredMargin;
  const projectedMarginUsedPercent =
    acct.nav > 0 ? Number(Math.min(100, (projectedMarginUsed / acct.nav) * 100).toFixed(1)) : 0;

  const slOffset = stopPips * spec.pipSize;
  const tpOffset = stopPips * 2 * spec.pipSize;
  const stopLossPrice = Number(
    (req.direction === 'LONG' ? refPrice - slOffset : refPrice + slOffset).toFixed(spec.decimals)
  );
  const takeProfitPrice = Number(
    (req.direction === 'LONG' ? refPrice + tpOffset : refPrice - tpOffset).toFixed(spec.decimals)
  );

  return {
    pair: req.pair,
    displayPair: PAIR_LABELS[req.pair],
    direction: req.direction,
    referencePrice: refPrice,
    stopLossPrice,
    takeProfitPrice,
    stopLossPips: stopPips,
    riskPercent: riskPct,
    dollarRisk: Number(dollarRisk.toFixed(2)),
    recommendedUnits,
    standardLots: Number((recommendedUnits / 100000).toFixed(2)),
    notionalUsd,
    requiredMargin,
    remainingFreeMargin,
    projectedMarginUsedPercent,
    leverage: acct.leverage,
    exceedsFreeMargin: requiredMargin > acct.marginAvailable || recommendedUnits === 0,
    cappedByMargin,
    maxAllowedUnitsByMargin,
  };
}

export async function placeSimulatedOrder(req: OrderSizingRequest): Promise<{
  position: Position;
  positions: Position[];
  account: AccountSummary;
}> {
  const direction = req.direction === 'LONG' ? 'buy' : 'sell';
  const preview = await post<{
    recommendedUnits?: number;
    valid?: boolean;
    reasons?: string[];
    takeProfitPips?: number;
  }>('/trade/preview', {
    instrument: req.pair,
    direction,
    riskPercent: req.riskPercent,
    stopLossPips: req.stopLossPips,
    takeProfitPips: req.stopLossPips * 2,
  });
  const units = Number(preview.recommendedUnits ?? 0);
  if (units <= 0) {
    throw new Error(
      (preview.reasons ?? []).join(' ') || 'No position size satisfies the risk and margin limits.'
    );
  }

  const result = await post<{
    accepted?: boolean;
    message?: string;
    trade?: { id?: string };
  }>('/trade/execute', {
    instrument: req.pair,
    direction,
    units,
    stopLossPips: req.stopLossPips,
    takeProfitPips: Number(preview.takeProfitPips ?? req.stopLossPips * 2),
    riskPercent: req.riskPercent,
    strategy: 'manual',
    confirm: true,
  });
  if (!result.accepted) {
    throw new Error(result.message || 'Order rejected by backend guardrails.');
  }

  const [positions, account] = await Promise.all([
    fetchOpenPositions(),
    fetchAccountSummary(),
  ]);
  const target =
    positions.find(
      (position) =>
        position.pair === req.pair && position.direction === req.direction
    ) ?? positions[0];
  if (!target) {
    throw new Error('Order was accepted but no open position was returned.');
  }
  return { position: target, positions, account };
}

export async function fetchEquityHistory(range: ChartTimeRange): Promise<EquityCurvePoint[]> {
  const data = await api<{
    points?: Array<{ timestamp: string; equity: number; drawdownPercent?: number }>;
  }>(`/account/equity?range=${encodeURIComponent(range)}`);
  return (data.points ?? []).map((point) => ({
    timestamp: point.timestamp,
    label: equityLabel(range, point.timestamp),
    equity: Number(point.equity),
    drawdownPercent: Number(point.drawdownPercent ?? 0),
  }));
}

export async function fetchOpenPositions(): Promise<Position[]> {
  const rows = await api<BackendPosition[]>('/account/positions');
  return rows.map(mapPosition);
}

export async function closePosition(positionId: string): Promise<{
  closedLog: TradeLog;
  positions: Position[];
  account: AccountSummary;
}> {
  const result = await post<{
    accepted: boolean;
    message: string;
    trade: BackendTradeLog;
    account: BackendAccount;
    positions: BackendPosition[];
  }>('/trade/close', { positionId });
  if (!result.accepted) {
    throw new Error(result.message || 'Position close was rejected.');
  }
  return {
    closedLog: mapTradeLog(result.trade),
    positions: (result.positions ?? []).map(mapPosition),
    account: mapAccount(result.account),
  };
}

export async function restoreSamplePositions(): Promise<{
  positions: Position[];
  account: AccountSummary;
}> {
  const [positions, account] = await Promise.all([
    fetchOpenPositions(),
    fetchAccountSummary(),
  ]);
  return { positions, account };
}

export async function fetchTradeLogs(): Promise<TradeLog[]> {
  const rows = await api<BackendTradeLog[]>('/trades?limit=200');
  return rows.map(mapTradeLog);
}

// -----------------------------------------------------------------------------
// Bots, kill switch and risk guardrails
// -----------------------------------------------------------------------------

export async function fetchBots(): Promise<BotConfig[]> {
  const [configs, status] = await Promise.all([
    api<BackendBotConfig[]>('/bot/configs'),
    api<BackendBotStatus>('/bot/status').catch(() => null),
  ]);
  return configs.map((config) => mapBot(config, status));
}

export async function toggleKillSwitch(activate: boolean): Promise<{
  account: AccountSummary;
  bots: BotConfig[];
}> {
  await post('/bot/kill-switch', { enabled: activate });
  const [account, bots] = await Promise.all([fetchAccountSummary(), fetchBots()]);
  return { account, bots };
}

export async function toggleBotDeployment(
  botId: string,
  deploy: boolean
): Promise<{ bots: BotConfig[]; account: AccountSummary }> {
  await put(`/bot/configs/${encodeURIComponent(botId)}`, { enabled: deploy });
  const [bots, account] = await Promise.all([fetchBots(), fetchAccountSummary()]);
  return { bots, account };
}

export async function saveBacktestAsBot(result: BacktestResult): Promise<{
  created: BotConfig;
  bots: BotConfig[];
}> {
  const { request } = result;
  const createdRaw = await post<BackendBotConfig>('/bot/configs', {
    name: `${PAIR_LABELS[request.pair]} ${STRATEGY_LABELS[request.strategy].split(' ')[0]} (${request.timeframe})`,
    strategy: strategyToBackend(request.strategy),
    instrument: request.pair,
    granularity: request.timeframe,
    enabled: false,
    riskPercent: request.riskPercentPerTrade,
    session: sessionToBackend(request.sessionFilter),
    atrStopMultiplier: request.stopLossAtrMultiplier,
    atrTakeProfitMultiplier: request.takeProfitAtrMultiplier,
    spreadPips: request.simulatedSpreadPips,
  });
  const bots = await fetchBots();
  const created = bots.find((bot) => bot.id === createdRaw.id) ?? mapBot(createdRaw, null);
  return { created, bots };
}

export async function fetchRiskGuardrails(): Promise<RiskGuardrails> {
  const settings = await api<BackendSettings>('/settings');
  return {
    maxRiskPerTradePercent: Number(settings.riskPercent),
    dailyMaxDrawdownCutoffPercent: Number(settings.dailyMaxDrawdownPct),
    maxConcurrentCorrelatedPairs: Number(settings.maxConcurrentUsdPairs),
    newsFilterEnabled: settings.newsFilterEnabled ?? true,
    newsPauseMinutesBefore: Number(settings.newsPauseMinutesBefore ?? 30),
    newsPauseMinutesAfter: Number(settings.newsPauseMinutesAfter ?? 15),
  };
}

export async function updateRiskGuardrails(next: RiskGuardrails): Promise<{
  guardrails: RiskGuardrails;
  account: AccountSummary;
}> {
  await put('/settings', {
    riskPercent: next.maxRiskPerTradePercent,
    dailyMaxDrawdownPct: next.dailyMaxDrawdownCutoffPercent,
    maxConcurrentUsdPairs: next.maxConcurrentCorrelatedPairs,
    newsFilterEnabled: next.newsFilterEnabled,
    newsPauseMinutesBefore: next.newsPauseMinutesBefore,
    newsPauseMinutesAfter: next.newsPauseMinutesAfter,
  });
  const [guardrails, account] = await Promise.all([
    fetchRiskGuardrails(),
    fetchAccountSummary(),
  ]);
  return { guardrails, account };
}

export async function fetchUpcomingNewsEvents(): Promise<EconomicEvent[]> {
  const events = await api<
    Array<{
      id: string;
      title: string;
      currency: string;
      impact: 'HIGH' | 'MEDIUM';
      scheduledUtc: string;
      countdown: string;
    }>
  >('/news/events');
  return events.map((event) => ({
    id: event.id,
    title: event.title,
    currency: event.currency,
    impact: event.impact,
    scheduledUtc: `${formatTimestamp(event.scheduledUtc).slice(0, 16)} UTC`,
    countdown: event.countdown,
  }));
}

// -----------------------------------------------------------------------------
// Broker connection (OANDA v20 configuration)
// -----------------------------------------------------------------------------

export async function fetchBrokerConfig(): Promise<BrokerConfig> {
  const settings = await api<BackendSettings>('/settings');
  return mapSettings(settings);
}

function backendEndpoint(env: TradingEnvironment): string {
  return env === 'live'
    ? 'https://api-fxtrade.oanda.com/v3'
    : 'https://api-fxpractice.oanda.com/v3';
}

export async function saveBrokerConfig(next: BrokerConfig): Promise<{
  brokerConfig: BrokerConfig;
  account: AccountSummary;
}> {
  const token = next.oandaAccessToken.trim();
  const includeToken = token.length > 0 && !token.includes('…');
  await put('/settings', {
    environment: next.oandaEnv,
    accountId: next.oandaAccountId.trim(),
    ...(includeToken ? { accessToken: token } : {}),
  });
  const [brokerConfig, account] = await Promise.all([
    fetchBrokerConfig(),
    fetchAccountSummary(),
  ]);
  return { brokerConfig, account };
}

export async function testOandaConnection(
  config: BrokerConfig
): Promise<ConnectionTestResult> {
  const token = config.oandaAccessToken.trim();
  const result = await post<{
    connected: boolean;
    latencyMs: number;
    environment: string;
    endpoint: string;
    accountCurrency: string;
    serverTimeUtc: string;
    message: string;
  }>('/broker/test', {
    environment: config.oandaEnv,
    accountId: config.oandaAccountId,
    accessToken: token.includes('…') ? '' : token,
  });
  return {
    connected: Boolean(result.connected),
    latencyMs: Number(result.latencyMs),
    environment: result.environment === 'live' ? 'live' : 'practice',
    endpoint: result.endpoint || backendEndpoint(config.oandaEnv),
    accountCurrency: result.accountCurrency ?? 'USD',
    serverTimeUtc: result.serverTimeUtc,
    message: result.message,
  };
}

export async function switchTradingEnvironment(env: TradingEnvironment): Promise<{
  account: AccountSummary;
  brokerConfig: BrokerConfig;
  positions: Position[];
}> {
  await put('/settings', { environment: env });
  const [account, brokerConfig, positions] = await Promise.all([
    fetchAccountSummary(),
    fetchBrokerConfig(),
    fetchOpenPositions(),
  ]);
  return { account, brokerConfig, positions };
}

// -----------------------------------------------------------------------------
// Live account/position streaming (WebSocket with polling fallback)
// -----------------------------------------------------------------------------

export function subscribeMarketTicks(
  onTick: (payload: { positions: Position[]; account: AccountSummary }) => void
): () => void {
  let stopped = false;
  let socket: WebSocket | null = null;
  let pollTimer: number | undefined;

  const emit = (account: BackendAccount, positions: BackendPosition[]) => {
    if (stopped) return;
    onTick({
      positions: positions.map(mapPosition),
      account: mapAccount(account),
    });
  };

  const startPolling = () => {
    if (stopped || pollTimer !== undefined) return;
    const poll = async () => {
      if (stopped) return;
      try {
        const [account, positions] = await Promise.all([
          api<BackendAccount>('/account/summary'),
          api<BackendPosition[]>('/account/positions'),
        ]);
        emit(account, positions);
      } catch {
        // Keep the last known state; retry on the next interval.
      }
    };
    void poll();
    pollTimer = window.setInterval(poll, 5000);
  };

  try {
    const wsRoot = API_BASE
      ? API_BASE.replace(/^http/i, 'ws')
      : `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`;
    socket = new WebSocket(`${wsRoot}/api/ws`);
    socket.onmessage = (event) => {
      try {
        const snapshot = JSON.parse(event.data) as {
          account?: BackendAccount;
          positions?: BackendPosition[];
        };
        if (snapshot.account && snapshot.positions) {
          emit(snapshot.account, snapshot.positions);
        }
      } catch {
        // Ignore malformed frames.
      }
    };
    socket.onclose = () => {
      if (!stopped) startPolling();
    };
    socket.onerror = () => {
      if (!stopped && socket?.readyState !== WebSocket.OPEN) startPolling();
    };
  } catch {
    startPolling();
  }

  return () => {
    stopped = true;
    if (pollTimer !== undefined) window.clearInterval(pollTimer);
    if (socket) {
      socket.onclose = null;
      socket.close();
    }
  };
}

// -----------------------------------------------------------------------------
// Walk-forward backtest engine (FastAPI/backtesting.py)
// -----------------------------------------------------------------------------

function mapEquityCurve(
  points: Array<{
    time: string;
    equity: number;
    drawdownPct?: number;
    phase: 'in_sample' | 'out_of_sample';
  }>
): BacktestEquityPoint[] {
  if (points.length === 0) return [];
  const lastInSample = [...points].reverse().find((point) => point.phase === 'in_sample');
  const firstOutOfSample = points.find((point) => point.phase === 'out_of_sample');
  const lastInSampleEquity = lastInSample?.equity ?? null;
  const firstOutOfSampleEquity = firstOutOfSample?.equity ?? null;

  return points.map((point) => {
    const inSample = point.phase === 'in_sample';
    return {
      date: point.time.slice(0, 10),
      inSampleEquity: inSample
        ? Number(point.equity)
        : point === firstOutOfSample
        ? lastInSampleEquity
        : null,
      outOfSampleEquity: !inSample
        ? Number(point.equity)
        : point === lastInSample
        ? firstOutOfSampleEquity ?? Number(point.equity)
        : null,
      drawdownPercent: Number(point.drawdownPct ?? 0),
      phase: inSample ? 'IS' : 'OOS',
    };
  });
}

export async function runBacktest(request: BacktestRequest): Promise<BacktestResult> {
  const raw = await post<{
    request: {
      startingBalance: number;
    };
    inSample: {
      startingBalance: number;
      finalBalance: number;
      dollarPnl: number;
      totalReturnPct: number;
      maxDrawdownPct: number;
      dollarMaxDrawdown: number;
      winRate: number;
      profitFactor: number;
      sharpe: number;
      trades: number;
    };
    outOfSample: {
      startingBalance: number;
      finalBalance: number;
      dollarPnl: number;
      totalReturnPct: number;
      maxDrawdownPct: number;
      dollarMaxDrawdown: number;
      winRate: number;
      profitFactor: number;
      sharpe: number;
      trades: number;
    };
    equityCurve: Array<{
      time: string;
      equity: number;
      drawdownPct?: number;
      phase: 'in_sample' | 'out_of_sample';
    }>;
    trades?: Array<{ units: number; direction: 'LONG' | 'SHORT'; pnl: number }>;
    parameterSweep?: Array<{
      id: string;
      slAtr: number;
      tpAtr: number;
      riskPercent: number;
      netReturnPercent: number;
      netProfitUsd: number;
      sharpeRatio: number;
      oosSharpeRatio: number;
      profitFactor: number;
      maxDrawdownPercent: number;
      maxDrawdownUsd: number;
      totalTrades: number;
    }>;
    durationMs: number;
  }>('/backtest/run', {
    strategy: strategyToBackend(request.strategy),
    instrument: request.pair,
    granularity: request.timeframe,
    startingBalance: request.startingBankroll,
    riskPercent: request.riskPercentPerTrade,
    session: sessionToBackend(request.sessionFilter),
    atrStopMultiplier: request.stopLossAtrMultiplier,
    atrTakeProfitMultiplier: request.takeProfitAtrMultiplier,
    spreadPips: request.simulatedSpreadPips,
    splitRatio: request.inSampleSplitPercent / 100,
    start: request.startDate,
    end: request.endDate,
    useCache: true,
    includeSweep: true,
  });

  const is = raw.inSample;
  const oos = raw.outOfSample;
  const starting = Number(raw.request?.startingBalance ?? request.startingBankroll);
  const netProfit = Number(is.dollarPnl) + Number(oos.dollarPnl);
  const totalTrades = Number(is.trades) + Number(oos.trades);
  const wins = (Number(is.winRate) / 100) * Number(is.trades) + (Number(oos.winRate) / 100) * Number(oos.trades);
  const rawTrades = raw.trades ?? [];
  const avgUnits =
    rawTrades.length > 0
      ? rawTrades.reduce((sum, trade) => sum + Math.abs(Number(trade.units)), 0) /
        rawTrades.length
      : 0;

  return {
    request: { ...request, startingBankroll: starting },
    startingBankroll: starting,
    endingEquity: Number(oos.finalBalance),
    netProfitUsd: netProfit,
    netReturnPercent: starting > 0 ? (netProfit / starting) * 100 : 0,
    sharpeRatio: Number(oos.sharpe || is.sharpe),
    profitFactor: Number(oos.profitFactor || is.profitFactor),
    maxDrawdownPercent: Math.max(Number(is.maxDrawdownPct), Number(oos.maxDrawdownPct)),
    maxDrawdownUsd: Math.max(
      Number(is.dollarMaxDrawdown),
      Number(oos.dollarMaxDrawdown)
    ),
    avgPositionUnits: avgUnits,
    totalTrades,
    winRatePercent: totalTrades > 0 ? (wins / totalTrades) * 100 : 0,
    inSampleReturnPercent: Number(is.totalReturnPct),
    inSampleProfitUsd: Number(is.dollarPnl),
    outOfSampleReturnPercent: Number(oos.totalReturnPct),
    outOfSampleProfitUsd: Number(oos.dollarPnl),
    inSampleSharpe: Number(is.sharpe),
    outOfSampleSharpe: Number(oos.sharpe),
    splitDate:
      (raw.equityCurve ?? []).find((point) => point.phase === 'out_of_sample')?.time.slice(0, 10) ??
      request.endDate,
    equityCurve: mapEquityCurve(raw.equityCurve ?? []),
    parameterSweep: (raw.parameterSweep ?? []).map((row) => ({
      id: row.id,
      slAtr: Number(row.slAtr),
      tpAtr: Number(row.tpAtr),
      riskPercent: Number(row.riskPercent),
      netReturnPercent: Number(row.netReturnPercent),
      netProfitUsd: Number(row.netProfitUsd),
      sharpeRatio: Number(row.sharpeRatio),
      oosSharpeRatio: Number(row.oosSharpeRatio),
      profitFactor: Number(row.profitFactor),
      maxDrawdownPercent: Number(row.maxDrawdownPercent),
      maxDrawdownUsd: Number(row.maxDrawdownUsd),
      totalTrades: Number(row.totalTrades),
    })),
    executionTimeMs: Number(raw.durationMs),
  };
}
