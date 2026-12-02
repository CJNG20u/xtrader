/**
 * Meridian FX — Isolated API & Market Data Service Layer (v2.0)
 *
 * All mock data, simulated order execution, real-time buying power / margin math,
 * virtual bankroll cap simulation, walk-forward backtesting, and OANDA v20 broker
 * configuration handlers live in this module.
 * Replace the function bodies below with real REST / WebSocket calls
 * against your backend trading engine without modifying UI components.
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
// Internal Mock State Store (simulates persistent server state during session)
// -----------------------------------------------------------------------------

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const ACCOUNT_LEVERAGE = 50; // 50:1 OANDA US/major pairs leverage
const REFERENCE_STOP_PIPS_FOR_CAPACITY = 20;

let currentEnv: TradingEnvironment = 'practice';
let killSwitchActive = false;
let virtualBankrollCap = 100000;

const envBalances: Record<
  TradingEnvironment,
  { balance: number; dailyRealized: number; accountId: string }
> = {
  practice: {
    balance: 100000.0,
    dailyRealized: 642.8,
    accountId: '101-004-28491032-001',
  },
  live: {
    balance: 42850.0,
    dailyRealized: 285.4,
    accountId: '001-004-91044718-002',
  },
};

const BASE_POSITIONS_100K: Position[] = [
  {
    id: 'POS-90412',
    pair: 'EUR_USD',
    displayPair: 'EUR/USD',
    direction: 'LONG',
    units: 120000,
    entryPrice: 1.08425,
    currentPrice: 1.08792,
    stopLoss: 1.0814,
    takeProfit: 1.0912,
    unrealizedPnl: 440.4,
    unrealizedPips: 36.7,
    openedAt: '2026-12-02 08:15 UTC',
    strategyName: 'Session Breakout',
    pipSize: 0.0001,
    pipValueUsdPerUnit: 0.0001,
  },
  {
    id: 'POS-90415',
    pair: 'GBP_USD',
    displayPair: 'GBP/USD',
    direction: 'SHORT',
    units: 80000,
    entryPrice: 1.2694,
    currentPrice: 1.26715,
    stopLoss: 1.2731,
    takeProfit: 1.2618,
    unrealizedPnl: 180.0,
    unrealizedPips: 22.5,
    openedAt: '2026-12-02 12:30 UTC',
    strategyName: 'EMA Trend + RSI Pullback',
    pipSize: 0.0001,
    pipValueUsdPerUnit: 0.0001,
  },
  {
    id: 'POS-90419',
    pair: 'USD_JPY',
    displayPair: 'USD/JPY',
    direction: 'LONG',
    units: 100000,
    entryPrice: 151.84,
    currentPrice: 151.695,
    stopLoss: 151.28,
    takeProfit: 152.95,
    unrealizedPnl: -95.59,
    unrealizedPips: -14.5,
    openedAt: '2026-12-02 13:45 UTC',
    strategyName: 'Bollinger Mean Reversion',
    pipSize: 0.01,
    pipValueUsdPerUnit: 0.0000659,
  },
];

function scalePositionsForBankroll(bankroll: number): Position[] {
  const ratio = bankroll / 100000;
  return BASE_POSITIONS_100K.map((p) => {
    const rawUnits = p.units * ratio;
    const step = rawUnits >= 10000 ? 1000 : rawUnits >= 1000 ? 100 : 10;
    const scaledUnits = Math.max(100, Math.round(rawUnits / step) * step);
    const nextPnl = Number((p.unrealizedPips * scaledUnits * p.pipValueUsdPerUnit).toFixed(2));
    return {
      ...p,
      units: scaledUnits,
      unrealizedPnl: nextPnl,
    };
  });
}

let positions: Position[] = scalePositionsForBankroll(virtualBankrollCap);

let tradeLogs: TradeLog[] = [
  {
    id: 'TRD-88421',
    timestamp: '2026-12-02 14:12:08',
    pair: 'EUR_USD',
    displayPair: 'EUR/USD',
    direction: 'LONG',
    strategyName: 'Session Breakout',
    units: 100000,
    entryPrice: 1.0811,
    exitPrice: 1.08535,
    pips: 42.5,
    pnl: 425.0,
    status: 'CLOSED_TP',
  },
  {
    id: 'TRD-88418',
    timestamp: '2026-12-02 11:45:22',
    pair: 'USD_CAD',
    displayPair: 'USD/CAD',
    direction: 'SHORT',
    strategyName: 'Bollinger Mean Reversion',
    units: 90000,
    entryPrice: 1.3948,
    exitPrice: 1.3919,
    pips: 29.0,
    pnl: 187.52,
    status: 'CLOSED_TP',
  },
  {
    id: 'TRD-88412',
    timestamp: '2026-12-02 09:05:44',
    pair: 'GBP_USD',
    displayPair: 'GBP/USD',
    direction: 'LONG',
    strategyName: 'EMA Trend + RSI Pullback',
    units: 75000,
    entryPrice: 1.2718,
    exitPrice: 1.2696,
    pips: -22.0,
    pnl: -165.0,
    status: 'CLOSED_SL',
  },
  {
    id: 'TRD-88407',
    timestamp: '2026-12-01 16:30:03',
    pair: 'USD_JPY',
    displayPair: 'USD/JPY',
    direction: 'SHORT',
    strategyName: 'Session Breakout',
    units: 100000,
    entryPrice: 152.32,
    exitPrice: 151.78,
    pips: 54.0,
    pnl: 355.8,
    status: 'CLOSED_TP',
  },
  {
    id: 'TRD-88399',
    timestamp: '2026-12-01 13:18:51',
    pair: 'EUR_USD',
    displayPair: 'EUR/USD',
    direction: 'SHORT',
    strategyName: 'EMA Trend + RSI Pullback',
    units: 110000,
    entryPrice: 1.0869,
    exitPrice: 1.0844,
    pips: 25.0,
    pnl: 275.0,
    status: 'FILLED',
  },
  {
    id: 'TRD-88392',
    timestamp: '2026-12-01 08:02:17',
    pair: 'GBP_USD',
    displayPair: 'GBP/USD',
    direction: 'LONG',
    strategyName: 'Session Breakout',
    units: 80000,
    entryPrice: 1.2665,
    exitPrice: 1.2649,
    pips: -16.0,
    pnl: -128.0,
    status: 'CLOSED_SL',
  },
];

let bots: BotConfig[] = [
  {
    id: 'BOT-01',
    name: 'LDN Open Breakout Alpha',
    strategy: 'SESSION_BREAKOUT',
    strategyLabel: 'Session Breakout',
    pair: 'EUR_USD',
    displayPair: 'EUR/USD',
    timeframe: 'M15',
    sessionFilter: 'LONDON_OPEN',
    sessionLabel: 'London Open',
    sharpeRatio: 2.18,
    oosSharpeRatio: 1.94,
    maxDrawdownPercent: 3.8,
    winRatePercent: 61.4,
    profitFactor: 1.86,
    backtestReturnPercent: 28.4,
    deployed: true,
    status: 'RUNNING',
    livePnl: 1420.6,
    tradesThisWeek: 9,
    lastSignalAt: '14:15 UTC',
    params: { slAtr: 1.5, tpAtr: 2.8, riskPercent: 0.75 },
  },
  {
    id: 'BOT-02',
    name: 'Overlap Trend Pullback v2',
    strategy: 'EMA_TREND_RSI_PULLBACK',
    strategyLabel: 'EMA Trend + RSI Pullback',
    pair: 'GBP_USD',
    displayPair: 'GBP/USD',
    timeframe: 'H1',
    sessionFilter: 'LONDON_NY_OVERLAP',
    sessionLabel: 'London/NY Overlap',
    sharpeRatio: 1.87,
    oosSharpeRatio: 1.62,
    maxDrawdownPercent: 4.5,
    winRatePercent: 57.2,
    profitFactor: 1.68,
    backtestReturnPercent: 22.1,
    deployed: true,
    status: 'RUNNING',
    livePnl: 865.2,
    tradesThisWeek: 6,
    lastSignalAt: '12:30 UTC',
    params: { slAtr: 1.8, tpAtr: 3.2, riskPercent: 1.0 },
  },
  {
    id: 'BOT-03',
    name: 'JPY Mean Reversion Guard',
    strategy: 'BOLLINGER_MEAN_REVERSION',
    strategyLabel: 'Bollinger Mean Reversion',
    pair: 'USD_JPY',
    displayPair: 'USD/JPY',
    timeframe: 'H1',
    sessionFilter: 'ALL_HOURS',
    sessionLabel: 'All Hours',
    sharpeRatio: 1.74,
    oosSharpeRatio: 1.51,
    maxDrawdownPercent: 5.1,
    winRatePercent: 64.8,
    profitFactor: 1.59,
    backtestReturnPercent: 19.6,
    deployed: true,
    status: 'RUNNING',
    livePnl: 260.21,
    tradesThisWeek: 11,
    lastSignalAt: '13:45 UTC',
    params: { slAtr: 2.0, tpAtr: 2.2, riskPercent: 0.5 },
  },
  {
    id: 'BOT-04',
    name: 'CAD H4 Structural Breakout',
    strategy: 'SESSION_BREAKOUT',
    strategyLabel: 'Session Breakout',
    pair: 'USD_CAD',
    displayPair: 'USD/CAD',
    timeframe: 'H4',
    sessionFilter: 'LONDON_NY_OVERLAP',
    sessionLabel: 'London/NY Overlap',
    sharpeRatio: 1.52,
    oosSharpeRatio: 1.38,
    maxDrawdownPercent: 6.2,
    winRatePercent: 53.5,
    profitFactor: 1.44,
    backtestReturnPercent: 15.8,
    deployed: false,
    status: 'PAUSED',
    livePnl: 0,
    tradesThisWeek: 0,
    lastSignalAt: 'Paused',
    params: { slAtr: 1.6, tpAtr: 3.0, riskPercent: 0.75 },
  },
];

let riskGuardrails: RiskGuardrails = {
  maxRiskPerTradePercent: 1.0,
  dailyMaxDrawdownCutoffPercent: 3.0,
  maxConcurrentCorrelatedPairs: 1,
  newsFilterEnabled: true,
  newsPauseMinutesBefore: 30,
  newsPauseMinutesAfter: 15,
};

let brokerConfig: BrokerConfig = {
  oandaEnv: 'practice',
  oandaAccountId: '101-004-28491032-001',
  oandaAccessToken: '8f4c9a2e71b3d05e6a4f912c8e7d3b1a-5c2e9f01a8d4b7e2c3f6a1d9e0b4c7a2',
  restEndpoint: 'https://api-fxpractice.oanda.com/v3',
  streamEndpoint: 'https://stream-fxpractice.oanda.com/v3',
};

const UPCOMING_NEWS: EconomicEvent[] = [
  {
    id: 'EVT-1',
    title: 'US Non-Farm Payrolls (NFP)',
    currency: 'USD',
    impact: 'HIGH',
    scheduledUtc: '2026-12-04 13:30 UTC',
    countdown: 'In 2d 02h',
  },
  {
    id: 'EVT-2',
    title: 'FOMC Interest Rate Decision & Press Conf.',
    currency: 'USD',
    impact: 'HIGH',
    scheduledUtc: '2026-12-16 19:00 UTC',
    countdown: 'In 14d 08h',
  },
  {
    id: 'EVT-3',
    title: 'ECB Monetary Policy Statement',
    currency: 'EUR',
    impact: 'HIGH',
    scheduledUtc: '2026-12-17 13:15 UTC',
    countdown: 'In 15d 02h',
  },
  {
    id: 'EVT-4',
    title: 'BoE Bank Rate & MPC Vote',
    currency: 'GBP',
    impact: 'HIGH',
    scheduledUtc: '2026-12-17 12:00 UTC',
    countdown: 'In 15d 01h',
  },
];

// -----------------------------------------------------------------------------
// Helper Calculations
// -----------------------------------------------------------------------------

function getLivePairPrice(pair: CurrencyPair): number {
  const existing = positions.find((p) => p.pair === pair);
  return existing ? existing.currentPrice : PAIR_MARKET_SPECS[pair].price;
}

function positionNotionalUsd(pair: CurrencyPair, units: number, price: number): number {
  return pair.startsWith('USD_') ? units : units * price;
}

function computeAccountSummary(): AccountSummary {
  const base = envBalances[currentEnv];
  const openPnl = positions.reduce((sum, p) => sum + p.unrealizedPnl, 0);
  const nav = base.balance + openPnl;
  const dailyPnl = base.dailyRealized + openPnl;
  const dailyPnlPercent = base.balance > 0 ? (dailyPnl / base.balance) * 100 : 0;

  const notionalUsd = positions.reduce(
    (sum, p) => sum + positionNotionalUsd(p.pair, p.units, p.currentPrice),
    0
  );
  const marginUsed = notionalUsd / ACCOUNT_LEVERAGE;
  const marginAvailable = Math.max(0, nav - marginUsed);
  const marginUsedPercent = nav > 0 ? Math.min(100, (marginUsed / nav) * 100) : 0;

  // Max Next Trade Capacity: minimum of (active risk-per-trade rule at 20-pip EUR/USD stop)
  // and (Free Margin * leverage buying power)
  const eurUsdPrice = getLivePairPrice('EUR_USD');
  const activeRiskPct = riskGuardrails.maxRiskPerTradePercent;
  const riskBudgetUsd = Math.max(0, nav * (activeRiskPct / 100));
  const riskRuleUnits = Math.floor(riskBudgetUsd / (REFERENCE_STOP_PIPS_FOR_CAPACITY * 0.0001));
  const freeMarginNotionalCap = marginAvailable * ACCOUNT_LEVERAGE;
  const marginCapUnits = Math.floor(freeMarginNotionalCap / eurUsdPrice);

  const limitingFactor: 'RISK_RULE' | 'FREE_MARGIN' =
    marginCapUnits < riskRuleUnits ? 'FREE_MARGIN' : 'RISK_RULE';
  const maxNextTradeUnits = Math.max(0, Math.min(riskRuleUnits, marginCapUnits));
  const maxNextTradeNotionalUsd = Number((maxNextTradeUnits * eurUsdPrice).toFixed(2));

  const winningLogs = tradeLogs.filter((t) => t.pnl > 0).length;
  const winRate = tradeLogs.length > 0 ? (winningLogs / tradeLogs.length) * 100 : 0;
  const activeBotsCount = killSwitchActive
    ? 0
    : bots.filter((b) => b.deployed && b.status === 'RUNNING').length;

  return {
    environment: currentEnv,
    accountId: base.accountId,
    currency: 'USD',
    balance: Number(base.balance.toFixed(2)),
    nav: Number(nav.toFixed(2)),
    equity: Number(nav.toFixed(2)),
    openPnl: Number(openPnl.toFixed(2)),
    dailyPnl: Number(dailyPnl.toFixed(2)),
    dailyPnlPercent: Number(dailyPnlPercent.toFixed(2)),
    marginAvailable: Number(marginAvailable.toFixed(2)),
    marginUsed: Number(marginUsed.toFixed(2)),
    marginUsedPercent: Number(marginUsedPercent.toFixed(1)),
    leverage: ACCOUNT_LEVERAGE,
    virtualBankrollCap,
    maxNextTradeUnits,
    maxNextTradeNotionalUsd,
    maxNextTradeRiskUsd: Number(riskBudgetUsd.toFixed(2)),
    maxNextTradeLimitingFactor: limitingFactor,
    activeRiskPercent: activeRiskPct,
    winRate: Number(winRate.toFixed(1)),
    activeBotsCount,
    totalBotsCount: bots.length,
    killSwitchActive,
  };
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hashString(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 33) ^ str.charCodeAt(i);
  }
  return Math.abs(hash) + 17;
}

// -----------------------------------------------------------------------------
// Public Service Functions
// -----------------------------------------------------------------------------

export async function fetchAccountSummary(): Promise<AccountSummary> {
  await delay(60);
  return computeAccountSummary();
}

export async function updateVirtualBankrollCap(amount: number): Promise<{
  account: AccountSummary;
  positions: Position[];
}> {
  await delay(140);
  const sanitized = Math.max(100, Math.min(10000000, Math.round(amount)));
  virtualBankrollCap = sanitized;

  if (currentEnv === 'practice') {
    const scale = sanitized / 100000;
    envBalances.practice.balance = Number(sanitized.toFixed(2));
    envBalances.practice.dailyRealized = Number((642.8 * scale).toFixed(2));
    if (positions.length > 0) {
      positions = scalePositionsForBankroll(sanitized);
    }
  }

  return {
    account: computeAccountSummary(),
    positions: positions.map((p) => ({ ...p })),
  };
}

export async function resetPracticeBalance(): Promise<{
  account: AccountSummary;
  positions: Position[];
  tradeLogs: TradeLog[];
}> {
  await delay(200);
  envBalances.practice.balance = Number(virtualBankrollCap.toFixed(2));
  envBalances.practice.dailyRealized = 0;
  positions = [];

  return {
    account: computeAccountSummary(),
    positions: [],
    tradeLogs: tradeLogs.map((t) => ({ ...t })),
  };
}

export function calculateOrderSizing(
  req: OrderSizingRequest,
  accountSnapshot?: AccountSummary
): OrderSizingPreview {
  const acct = accountSnapshot ?? computeAccountSummary();
  const spec = PAIR_MARKET_SPECS[req.pair];
  const refPrice = getLivePairPrice(req.pair);
  const stopPips = Math.max(1, req.stopLossPips);
  const riskPct = req.riskPercent ?? acct.activeRiskPercent;

  const dollarRisk = Math.max(0, acct.nav * (riskPct / 100));
  const riskPerUnitUsd = stopPips * spec.pipValueUsdPerUnit;
  const idealUnits = riskPerUnitUsd > 0 ? Math.floor(dollarRisk / riskPerUnitUsd) : 0;

  const unitNotionalMultiplier = req.pair.startsWith('USD_') ? 1 : refPrice;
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
  await delay(240);
  const preview = calculateOrderSizing(req);
  if (preview.recommendedUnits <= 0 || preview.exceedsFreeMargin) {
    throw new Error('Insufficient free margin for this order.');
  }

  const spec = PAIR_MARKET_SPECS[req.pair];
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(
    now.getUTCDate()
  ).padStart(2, '0')} ${String(now.getUTCHours()).padStart(2, '0')}:${String(
    now.getUTCMinutes()
  ).padStart(2, '0')} UTC`;

  const newPos: Position = {
    id: `POS-${Math.floor(90500 + Math.random() * 499)}`,
    pair: req.pair,
    displayPair: PAIR_LABELS[req.pair],
    direction: req.direction,
    units: preview.recommendedUnits,
    entryPrice: preview.referencePrice,
    currentPrice: preview.referencePrice,
    stopLoss: preview.stopLossPrice,
    takeProfit: preview.takeProfitPrice,
    unrealizedPnl: 0,
    unrealizedPips: 0,
    openedAt: stamp,
    strategyName: 'Manual Sized Ticket',
    pipSize: spec.pipSize,
    pipValueUsdPerUnit: spec.pipValueUsdPerUnit,
  };

  positions = [newPos, ...positions];

  return {
    position: newPos,
    positions: positions.map((p) => ({ ...p })),
    account: computeAccountSummary(),
  };
}

export async function fetchEquityHistory(range: ChartTimeRange): Promise<EquityCurvePoint[]> {
  await delay(90);
  const summary = computeAccountSummary();
  const baseEquity = Math.max(100, summary.nav);

  const counts: Record<ChartTimeRange, number> = {
    '1D': 24,
    '1W': 28,
    '1M': 30,
    ALL: 48,
  };

  const count = counts[range];
  const rand = seededRandom(hashString(`${currentEnv}-${range}-${virtualBankrollCap}-curve`));

  const totalGrowthFactor: Record<ChartTimeRange, number> = {
    '1D': 0.011,
    '1W': 0.034,
    '1M': 0.089,
    ALL: 0.245,
  };

  const startEquity = baseEquity / (1 + totalGrowthFactor[range]);
  const rawSeries: number[] = [];
  let running = startEquity;
  const stepDrift = (baseEquity - startEquity) / count;
  const volatility =
    baseEquity *
    (range === '1D' ? 0.0018 : range === '1W' ? 0.0042 : range === '1M' ? 0.0068 : 0.011);

  for (let i = 0; i < count; i++) {
    if (i === count - 1) {
      running = baseEquity;
    } else {
      const shock = (rand() - 0.46) * volatility;
      running = Math.max(startEquity * 0.88, running + stepDrift + shock);
    }
    rawSeries.push(running);
  }

  let peak = rawSeries[0];
  const now = new Date('2026-12-02T15:00:00Z');

  return rawSeries.map((eq, idx) => {
    if (eq > peak) peak = eq;
    const dd = peak > 0 ? -((peak - eq) / peak) * 100 : 0;
    const pointDate = new Date(now);
    let label = '';
    if (range === '1D') {
      pointDate.setHours(now.getHours() - (count - 1 - idx));
      label = `${String(pointDate.getUTCHours()).padStart(2, '0')}:00`;
    } else if (range === '1W') {
      pointDate.setHours(now.getHours() - (count - 1 - idx) * 6);
      label = pointDate.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
    } else if (range === '1M') {
      pointDate.setDate(now.getDate() - (count - 1 - idx));
      label = pointDate.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
    } else {
      pointDate.setDate(now.getDate() - (count - 1 - idx) * 5);
      label = pointDate.toLocaleDateString('en-US', {
        month: 'short',
        year: '2-digit',
        timeZone: 'UTC',
      });
    }

    return {
      timestamp: pointDate.toISOString(),
      label,
      equity: Number(eq.toFixed(2)),
      drawdownPercent: Number(dd.toFixed(2)),
    };
  });
}

export async function fetchOpenPositions(): Promise<Position[]> {
  await delay(60);
  return positions.map((p) => ({ ...p }));
}

export async function closePosition(positionId: string): Promise<{
  closedLog: TradeLog;
  positions: Position[];
  account: AccountSummary;
}> {
  await delay(240);
  const idx = positions.findIndex((p) => p.id === positionId);
  if (idx === -1) {
    throw new Error(`Position ${positionId} not found`);
  }

  const target = positions[idx];
  positions = positions.filter((p) => p.id !== positionId);

  envBalances[currentEnv].balance += target.unrealizedPnl;
  envBalances[currentEnv].dailyRealized += target.unrealizedPnl;

  const now = new Date();
  const stamp = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(
    now.getUTCDate()
  ).padStart(2, '0')} ${String(now.getUTCHours()).padStart(2, '0')}:${String(
    now.getUTCMinutes()
  ).padStart(2, '0')}:${String(now.getUTCSeconds()).padStart(2, '0')}`;

  const closedLog: TradeLog = {
    id: `TRD-${Math.floor(88500 + Math.random() * 900)}`,
    timestamp: stamp,
    pair: target.pair,
    displayPair: target.displayPair,
    direction: target.direction,
    strategyName: target.strategyName,
    units: target.units,
    entryPrice: target.entryPrice,
    exitPrice: target.currentPrice,
    pips: target.unrealizedPips,
    pnl: target.unrealizedPnl,
    status: 'MANUAL_CLOSE',
  };

  tradeLogs = [closedLog, ...tradeLogs];

  return {
    closedLog,
    positions: positions.map((p) => ({ ...p })),
    account: computeAccountSummary(),
  };
}

export async function restoreSamplePositions(): Promise<{
  positions: Position[];
  account: AccountSummary;
}> {
  await delay(180);
  const refBankroll = currentEnv === 'practice' ? virtualBankrollCap : envBalances.live.balance;
  positions = scalePositionsForBankroll(refBankroll);
  return {
    positions: positions.map((p) => ({ ...p })),
    account: computeAccountSummary(),
  };
}

export async function fetchTradeLogs(): Promise<TradeLog[]> {
  await delay(70);
  return tradeLogs.map((t) => ({ ...t }));
}

export async function toggleKillSwitch(activate: boolean): Promise<{
  account: AccountSummary;
  bots: BotConfig[];
}> {
  await delay(180);
  killSwitchActive = activate;
  bots = bots.map((b) => {
    if (activate) {
      return {
        ...b,
        status: b.deployed ? 'STOPPED_KILL_SWITCH' : 'PAUSED',
      };
    }
    return {
      ...b,
      status: b.deployed ? 'RUNNING' : 'PAUSED',
    };
  });
  return {
    account: computeAccountSummary(),
    bots: bots.map((b) => ({ ...b })),
  };
}

export async function switchTradingEnvironment(env: TradingEnvironment): Promise<{
  account: AccountSummary;
  brokerConfig: BrokerConfig;
  positions: Position[];
}> {
  await delay(200);
  currentEnv = env;
  const refBankroll = env === 'practice' ? virtualBankrollCap : envBalances.live.balance;
  if (positions.length > 0) {
    positions = scalePositionsForBankroll(refBankroll);
  }
  brokerConfig = {
    ...brokerConfig,
    oandaEnv: env,
    oandaAccountId: envBalances[env].accountId,
    restEndpoint:
      env === 'live'
        ? 'https://api-fxtrade.oanda.com/v3'
        : 'https://api-fxpractice.oanda.com/v3',
    streamEndpoint:
      env === 'live'
        ? 'https://stream-fxtrade.oanda.com/v3'
        : 'https://stream-fxpractice.oanda.com/v3',
  };
  return {
    account: computeAccountSummary(),
    brokerConfig: { ...brokerConfig },
    positions: positions.map((p) => ({ ...p })),
  };
}

export function subscribeMarketTicks(
  onTick: (payload: { positions: Position[]; account: AccountSummary }) => void
): () => void {
  const interval = window.setInterval(() => {
    if (positions.length === 0) return;

    positions = positions.map((pos) => {
      const pipMove = (Math.random() - 0.492) * 1.9;
      const priceDelta = pipMove * pos.pipSize;
      const decimals = pos.pair === 'USD_JPY' ? 3 : 5;
      const nextPrice = Number((pos.currentPrice + priceDelta).toFixed(decimals));

      const signedPriceDiff =
        pos.direction === 'LONG' ? nextPrice - pos.entryPrice : pos.entryPrice - nextPrice;
      const nextPips = Number((signedPriceDiff / pos.pipSize).toFixed(1));
      const nextPnl = Number((nextPips * pos.units * pos.pipValueUsdPerUnit).toFixed(2));

      return {
        ...pos,
        currentPrice: nextPrice,
        unrealizedPips: nextPips,
        unrealizedPnl: nextPnl,
      };
    });

    onTick({
      positions: positions.map((p) => ({ ...p })),
      account: computeAccountSummary(),
    });
  }, 2200);

  return () => window.clearInterval(interval);
}

// -----------------------------------------------------------------------------
// Walk-Forward Backtest Engine (Bankroll-Aware Parameter-Sensitive Simulation)
// -----------------------------------------------------------------------------

export async function runBacktest(request: BacktestRequest): Promise<BacktestResult> {
  const startedAt = performance.now();
  await delay(520);

  // Exclude startingBankroll from the return-path seed so changing starting capital
  // scales dollar equity, dollar P&L, dollar drawdown, and unit sizes proportionally!
  const { startingBankroll: _bankroll, ...strategyKey } = request;
  void _bankroll;
  const startingCapital = Math.max(100, request.startingBankroll || virtualBankrollCap);
  const rand = seededRandom(hashString(JSON.stringify(strategyKey)));

  const strategyEdge: Record<
    StrategyType,
    { baseEdge: number; baseWinRate: number; tradeFreq: number }
  > = {
    SESSION_BREAKOUT: { baseEdge: 0.24, baseWinRate: 0.56, tradeFreq: 1.0 },
    EMA_TREND_RSI_PULLBACK: { baseEdge: 0.22, baseWinRate: 0.54, tradeFreq: 0.85 },
    BOLLINGER_MEAN_REVERSION: { baseEdge: 0.19, baseWinRate: 0.63, tradeFreq: 1.15 },
  };

  const sessionBonus: Record<SessionFilter, number> = {
    ALL_HOURS: -0.02,
    LONDON_OPEN: 0.05,
    LONDON_NY_OVERLAP: 0.07,
  };

  const tfTradesScale: Record<Timeframe, number> = {
    M15: 2.3,
    H1: 1.25,
    H4: 0.65,
  };

  const pairVolBonus: Record<CurrencyPair, number> = {
    EUR_USD: 0.03,
    GBP_USD: 0.04,
    USD_JPY: 0.02,
    USD_CAD: 0.01,
  };

  const tfAtrPips: Record<Timeframe, number> = {
    M15: 11,
    H1: 19,
    H4: 36,
  };

  const prior = strategyEdge[request.strategy];
  const rrRatio =
    request.takeProfitAtrMultiplier / Math.max(0.4, request.stopLossAtrMultiplier);
  const spreadPenalty = (request.simulatedSpreadPips - 0.6) * 0.045;
  const rrSweetSpot = Math.max(-0.08, 0.06 - Math.abs(rrRatio - 1.9) * 0.04);

  const start = new Date(request.startDate || '2025-01-01');
  const end = new Date(request.endDate || '2026-11-30');
  const daySpan = Math.max(
    45,
    Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
  );

  const totalPoints = 64;
  const splitIndex = Math.max(
    12,
    Math.min(
      totalPoints - 8,
      Math.round((totalPoints * request.inSampleSplitPercent) / 100)
    )
  );

  const expectedTrades = Math.max(
    36,
    Math.round((daySpan / 3.2) * tfTradesScale[request.timeframe] * prior.tradeFreq)
  );

  const effectiveEdge =
    prior.baseEdge +
    sessionBonus[request.sessionFilter] +
    pairVolBonus[request.pair] +
    rrSweetSpot -
    spreadPenalty;

  let equity = startingCapital;
  let peak = equity;
  let maxDDPercent = 0;
  let maxDDUsd = 0;
  let splitEquity = startingCapital;

  const isReturns: number[] = [];
  const oosReturns: number[] = [];
  const curve: BacktestEquityPoint[] = [];

  for (let i = 0; i < totalPoints; i++) {
    const t = i / (totalPoints - 1);
    const pointDate = new Date(start.getTime() + t * (end.getTime() - start.getTime()));
    const dateLabel = pointDate.toISOString().slice(0, 10);
    const isOOS = i >= splitIndex;

    const phaseEdge = isOOS ? effectiveEdge * 0.82 : effectiveEdge;
    const periodRisk = request.riskPercentPerTrade * 0.01;
    const noise = (rand() - 0.45) * periodRisk * 2.9;
    const stepReturn = phaseEdge * periodRisk * 1.45 + noise;

    if (i > 0) {
      equity = Math.max(startingCapital * 0.45, equity * (1 + stepReturn));
      if (isOOS) {
        oosReturns.push(stepReturn);
      } else {
        isReturns.push(stepReturn);
      }
    }

    if (i === splitIndex - 1) {
      splitEquity = equity;
    }

    if (equity > peak) peak = equity;
    const ddUsd = peak - equity;
    const ddPct = peak > 0 ? -(ddUsd / peak) * 100 : 0;
    if (Math.abs(ddPct) > maxDDPercent) maxDDPercent = Math.abs(ddPct);
    if (ddUsd > maxDDUsd) maxDDUsd = ddUsd;

    const isVal = !isOOS || i === splitIndex ? Number(equity.toFixed(2)) : null;
    const oosVal = isOOS || i === splitIndex - 1 ? Number(equity.toFixed(2)) : null;

    curve.push({
      date: dateLabel,
      inSampleEquity: isVal,
      outOfSampleEquity: oosVal,
      drawdownPercent: Number(ddPct.toFixed(2)),
      phase: isOOS ? 'OOS' : 'IS',
    });
  }

  const calcSharpe = (rets: number[]): number => {
    if (rets.length < 2) return 0;
    const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
    const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length;
    const std = Math.sqrt(variance) || 0.0001;
    return Number(((mean / std) * Math.sqrt(52)).toFixed(2));
  };

  const allReturns = [...isReturns, ...oosReturns];
  const sharpeRatio = Math.max(-0.8, Math.min(3.4, calcSharpe(allReturns)));
  const inSampleSharpe = Math.max(-0.8, Math.min(3.6, calcSharpe(isReturns)));
  const outOfSampleSharpe = Math.max(-1.0, Math.min(3.2, calcSharpe(oosReturns)));

  const netProfitUsd = Number((equity - startingCapital).toFixed(2));
  const netReturnPercent = Number(((netProfitUsd / startingCapital) * 100).toFixed(2));
  const inSampleProfitUsd = Number((splitEquity - startingCapital).toFixed(2));
  const inSampleReturnPercent = Number(
    ((inSampleProfitUsd / startingCapital) * 100).toFixed(2)
  );
  const outOfSampleProfitUsd = Number((equity - splitEquity).toFixed(2));
  const outOfSampleReturnPercent = Number(
    ((outOfSampleProfitUsd / splitEquity) * 100).toFixed(2)
  );

  // Average position size in units using average equity, ATR stop pips, and 50:1 leverage cap
  const avgEquity = (startingCapital + equity) / 2;
  const spec = PAIR_MARKET_SPECS[request.pair];
  const avgStopPips = tfAtrPips[request.timeframe] * request.stopLossAtrMultiplier;
  const avgRiskUsd = avgEquity * (request.riskPercentPerTrade / 100);
  const riskUnits = Math.floor(avgRiskUsd / Math.max(0.00001, avgStopPips * spec.pipValueUsdPerUnit));
  const unitNotionalMult = request.pair.startsWith('USD_') ? 1 : spec.price;
  const marginMaxUnits = Math.floor((avgEquity * ACCOUNT_LEVERAGE) / unitNotionalMult);
  const avgPositionUnits = Math.max(100, Math.min(riskUnits, marginMaxUnits));

  const wins = allReturns.filter((r) => r > 0).reduce((a, b) => a + b, 0);
  const losses = Math.abs(allReturns.filter((r) => r < 0).reduce((a, b) => a + b, 0)) || 0.001;
  const profitFactor = Number(Math.max(0.65, Math.min(3.2, wins / losses)).toFixed(2));
  const winRatePercent = Number(
    Math.max(36, Math.min(76, prior.baseWinRate * 100 + (effectiveEdge - 0.18) * 35)).toFixed(1)
  );

  const slCandidates = [
    Math.max(0.5, Number((request.stopLossAtrMultiplier - 0.4).toFixed(1))),
    Number(request.stopLossAtrMultiplier.toFixed(1)),
    Math.min(4.0, Number((request.stopLossAtrMultiplier + 0.4).toFixed(1))),
  ];
  const tpCandidates = [
    Math.max(1.0, Number((request.takeProfitAtrMultiplier - 0.6).toFixed(1))),
    Number(request.takeProfitAtrMultiplier.toFixed(1)),
    Math.min(6.0, Number((request.takeProfitAtrMultiplier + 0.6).toFixed(1))),
  ];

  const parameterSweep: ParameterSweepRow[] = [];
  let rowIdx = 1;
  for (const sl of slCandidates) {
    for (const tp of tpCandidates) {
      const isCurrent =
        sl === Number(request.stopLossAtrMultiplier.toFixed(1)) &&
        tp === Number(request.takeProfitAtrMultiplier.toFixed(1));

      if (isCurrent) {
        parameterSweep.push({
          id: `SWP-${rowIdx++}`,
          slAtr: sl,
          tpAtr: tp,
          riskPercent: request.riskPercentPerTrade,
          netReturnPercent,
          netProfitUsd,
          sharpeRatio,
          oosSharpeRatio: outOfSampleSharpe,
          profitFactor,
          maxDrawdownPercent: Number(maxDDPercent.toFixed(2)),
          maxDrawdownUsd: Number(maxDDUsd.toFixed(2)),
          totalTrades: expectedTrades,
        });
      } else {
        const localRr = tp / Math.max(0.4, sl);
        const deltaScore =
          0.06 - Math.abs(localRr - 2.0) * 0.035 - rrSweetSpot + (rand() - 0.5) * 0.14;
        const rowSharpe = Number(
          Math.max(0.25, Math.min(3.3, sharpeRatio + deltaScore * 3.2)).toFixed(2)
        );
        const rowOosSharpe = Number(
          Math.max(0.1, Math.min(3.0, rowSharpe * (0.78 + rand() * 0.16))).toFixed(2)
        );
        const rowRet = Number((netReturnPercent + deltaScore * 42).toFixed(2));
        const rowProfitUsd = Number(((startingCapital * rowRet) / 100).toFixed(2));
        const rowPf = Number(
          Math.max(0.75, Math.min(3.1, profitFactor + deltaScore * 1.4)).toFixed(2)
        );
        const rowDdPct = Number(
          Math.max(
            1.8,
            maxDDPercent * (1 - deltaScore * 0.8 + (sl - request.stopLossAtrMultiplier) * 0.12)
          ).toFixed(2)
        );
        const rowDdUsd = Number(
          (((startingCapital + Math.max(0, rowProfitUsd * 0.6)) * rowDdPct) / 100).toFixed(2)
        );
        const rowTrades = Math.max(
          24,
          Math.round(expectedTrades * (1 + (request.stopLossAtrMultiplier - sl) * 0.08))
        );

        parameterSweep.push({
          id: `SWP-${rowIdx++}`,
          slAtr: sl,
          tpAtr: tp,
          riskPercent: request.riskPercentPerTrade,
          netReturnPercent: rowRet,
          netProfitUsd: rowProfitUsd,
          sharpeRatio: rowSharpe,
          oosSharpeRatio: rowOosSharpe,
          profitFactor: rowPf,
          maxDrawdownPercent: rowDdPct,
          maxDrawdownUsd: rowDdUsd,
          totalTrades: rowTrades,
        });
      }
    }
  }

  parameterSweep.sort((a, b) => b.sharpeRatio - a.sharpeRatio);

  return {
    request: { ...request, startingBankroll: startingCapital },
    startingBankroll: startingCapital,
    endingEquity: Number(equity.toFixed(2)),
    netProfitUsd,
    netReturnPercent,
    sharpeRatio,
    profitFactor,
    maxDrawdownPercent: Number(maxDDPercent.toFixed(2)),
    maxDrawdownUsd: Number(maxDDUsd.toFixed(2)),
    avgPositionUnits,
    totalTrades: expectedTrades,
    winRatePercent,
    inSampleReturnPercent,
    inSampleProfitUsd,
    outOfSampleReturnPercent,
    outOfSampleProfitUsd,
    inSampleSharpe,
    outOfSampleSharpe,
    splitDate: curve[splitIndex]?.date ?? request.endDate,
    equityCurve: curve,
    parameterSweep,
    executionTimeMs: Math.round(performance.now() - startedAt),
  };
}

// -----------------------------------------------------------------------------
// Bot Deployment & Risk Guardrails
// -----------------------------------------------------------------------------

export async function fetchBots(): Promise<BotConfig[]> {
  await delay(80);
  return bots.map((b) => ({ ...b }));
}

export async function toggleBotDeployment(
  botId: string,
  deploy: boolean
): Promise<{ bots: BotConfig[]; account: AccountSummary }> {
  await delay(180);
  bots = bots.map((b) => {
    if (b.id !== botId) return b;
    const nextStatus = !deploy
      ? 'PAUSED'
      : killSwitchActive
      ? 'STOPPED_KILL_SWITCH'
      : 'RUNNING';
    return {
      ...b,
      deployed: deploy,
      status: nextStatus,
      lastSignalAt: deploy ? 'Awaiting tick' : 'Paused',
    };
  });
  return {
    bots: bots.map((b) => ({ ...b })),
    account: computeAccountSummary(),
  };
}

export async function saveBacktestAsBot(result: BacktestResult): Promise<{
  created: BotConfig;
  bots: BotConfig[];
}> {
  await delay(220);
  const { request } = result;
  const newBot: BotConfig = {
    id: `BOT-0${bots.length + 1}`,
    name: `${PAIR_LABELS[request.pair]} ${STRATEGY_LABELS[request.strategy].split(' ')[0]} (${request.timeframe})`,
    strategy: request.strategy,
    strategyLabel: STRATEGY_LABELS[request.strategy],
    pair: request.pair,
    displayPair: PAIR_LABELS[request.pair],
    timeframe: request.timeframe,
    sessionFilter: request.sessionFilter,
    sessionLabel:
      request.sessionFilter === 'ALL_HOURS'
        ? 'All Hours'
        : request.sessionFilter === 'LONDON_OPEN'
        ? 'London Open'
        : 'London/NY Overlap',
    sharpeRatio: result.sharpeRatio,
    oosSharpeRatio: result.outOfSampleSharpe,
    maxDrawdownPercent: result.maxDrawdownPercent,
    winRatePercent: result.winRatePercent,
    profitFactor: result.profitFactor,
    backtestReturnPercent: result.netReturnPercent,
    deployed: false,
    status: 'PAUSED',
    livePnl: 0,
    tradesThisWeek: 0,
    lastSignalAt: 'Saved from Lab',
    params: {
      slAtr: request.stopLossAtrMultiplier,
      tpAtr: request.takeProfitAtrMultiplier,
      riskPercent: request.riskPercentPerTrade,
    },
  };
  bots = [newBot, ...bots];
  return { created: newBot, bots: bots.map((b) => ({ ...b })) };
}

export async function fetchRiskGuardrails(): Promise<RiskGuardrails> {
  await delay(70);
  return { ...riskGuardrails };
}

export async function updateRiskGuardrails(next: RiskGuardrails): Promise<{
  guardrails: RiskGuardrails;
  account: AccountSummary;
}> {
  await delay(200);
  riskGuardrails = { ...next };
  return {
    guardrails: { ...riskGuardrails },
    account: computeAccountSummary(),
  };
}

export async function fetchUpcomingNewsEvents(): Promise<EconomicEvent[]> {
  await delay(50);
  return UPCOMING_NEWS.map((e) => ({ ...e }));
}

// -----------------------------------------------------------------------------
// Broker Connection (OANDA v20 Configuration)
// -----------------------------------------------------------------------------

export async function fetchBrokerConfig(): Promise<BrokerConfig> {
  await delay(60);
  return { ...brokerConfig };
}

export async function saveBrokerConfig(next: BrokerConfig): Promise<{
  brokerConfig: BrokerConfig;
  account: AccountSummary;
}> {
  await delay(220);
  currentEnv = next.oandaEnv;
  envBalances[currentEnv].accountId =
    next.oandaAccountId.trim() || envBalances[currentEnv].accountId;
  brokerConfig = {
    ...next,
    restEndpoint:
      next.oandaEnv === 'live'
        ? 'https://api-fxtrade.oanda.com/v3'
        : 'https://api-fxpractice.oanda.com/v3',
    streamEndpoint:
      next.oandaEnv === 'live'
        ? 'https://stream-fxtrade.oanda.com/v3'
        : 'https://stream-fxpractice.oanda.com/v3',
  };
  return {
    brokerConfig: { ...brokerConfig },
    account: computeAccountSummary(),
  };
}

export async function testOandaConnection(
  config: BrokerConfig
): Promise<ConnectionTestResult> {
  const simulatedLatency = Math.round(28 + Math.random() * 34);
  await delay(380 + simulatedLatency);

  const accountValid = config.oandaAccountId.trim().length >= 8;
  const tokenValid = config.oandaAccessToken.trim().length >= 16;
  const endpoint =
    config.oandaEnv === 'live'
      ? 'https://api-fxtrade.oanda.com/v3'
      : 'https://api-fxpractice.oanda.com/v3';

  if (!accountValid || !tokenValid) {
    return {
      connected: false,
      latencyMs: simulatedLatency,
      environment: config.oandaEnv,
      endpoint,
      accountCurrency: 'USD',
      serverTimeUtc: new Date().toISOString(),
      message: !accountValid
        ? 'Authentication rejected: OANDA_ACCOUNT_ID format is invalid.'
        : 'Authentication rejected: OANDA_ACCESS_TOKEN is missing or too short.',
    };
  }

  return {
    connected: true,
    latencyMs: simulatedLatency,
    environment: config.oandaEnv,
    endpoint,
    accountCurrency: 'USD',
    serverTimeUtc: new Date().toISOString(),
    message: `Authenticated with OANDA v20 (${config.oandaEnv.toUpperCase()}) — Pricing stream ready.`,
  };
}
