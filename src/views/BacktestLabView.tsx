import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpDown, BookmarkPlus, Check, Loader2, Play } from 'lucide-react';
import { BankrollSimulatorCard } from '../components/BankrollSimulatorCard';
import { CapitalBuyingPowerPanel } from '../components/CapitalBuyingPowerPanel';
import {
  PAIR_LABELS,
  SESSION_LABELS,
  STRATEGY_LABELS,
  type AccountSummary,
  type BacktestRequest,
  type BacktestResult,
  type CurrencyPair,
  type ParameterSweepRow,
  type SessionFilter,
  type StrategyType,
  type Timeframe,
} from '../services/api';
import {
  formatCurrency,
  formatSignedCurrency,
  formatSignedPercent,
  formatUnits,
} from '../utils/format';

interface BacktestLabViewProps {
  account: AccountSummary;
  request: BacktestRequest;
  result: BacktestResult | null;
  isRunning: boolean;
  isUpdatingBankroll: boolean;
  isResettingBalance: boolean;
  onChangeRequest: (next: BacktestRequest) => void;
  onRunBacktest: (req: BacktestRequest) => Promise<void>;
  onSaveAsBot: (res: BacktestResult) => Promise<void>;
  onUpdateBankroll: (amount: number) => Promise<void>;
  onResetBalance: () => Promise<void>;
  onOpenOrderSizing: (pair?: CurrencyPair) => void;
}

const PAIRS: CurrencyPair[] = ['EUR_USD', 'GBP_USD', 'USD_JPY', 'USD_CAD'];
const TIMEFRAMES: Timeframe[] = ['M15', 'H1', 'H4'];
const SESSIONS: SessionFilter[] = ['ALL_HOURS', 'LONDON_OPEN', 'LONDON_NY_OVERLAP'];
const STRATEGIES: StrategyType[] = [
  'SESSION_BREAKOUT',
  'EMA_TREND_RSI_PULLBACK',
  'BOLLINGER_MEAN_REVERSION',
];

type SortField = 'sharpeRatio' | 'oosSharpeRatio' | 'netReturnPercent' | 'profitFactor' | 'maxDrawdownPercent';

export const BacktestLabView: React.FC<BacktestLabViewProps> = ({
  account,
  request,
  result,
  isRunning,
  isUpdatingBankroll,
  isResettingBalance,
  onChangeRequest,
  onRunBacktest,
  onSaveAsBot,
  onUpdateBankroll,
  onResetBalance,
  onOpenOrderSizing,
}) => {
  const [sortField, setSortField] = useState<SortField>('sharpeRatio');
  const [sortAsc, setSortAsc] = useState(false);
  const [savingBot, setSavingBot] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const rrRatio = (
    request.takeProfitAtrMultiplier / Math.max(0.1, request.stopLossAtrMultiplier)
  ).toFixed(2);
  const oosPercent = 100 - request.inSampleSplitPercent;

  const updateField = <K extends keyof BacktestRequest>(
    key: K,
    value: BacktestRequest[K]
  ) => {
    onChangeRequest({ ...request, [key]: value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);
    await onRunBacktest(request);
  };

  const handleLoadSweepParams = async (row: ParameterSweepRow) => {
    const updated: BacktestRequest = {
      ...request,
      stopLossAtrMultiplier: row.slAtr,
      takeProfitAtrMultiplier: row.tpAtr,
    };
    onChangeRequest(updated);
    setSavedNotice(false);
    await onRunBacktest(updated);
  };

  const handleSaveToBots = async () => {
    if (!result) return;
    setSavingBot(true);
    try {
      await onSaveAsBot(result);
      setSavedNotice(true);
    } finally {
      setSavingBot(false);
    }
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'maxDrawdownPercent');
    }
  };

  const sortedSweep = useMemo(() => {
    if (!result) return [];
    return [...result.parameterSweep].sort((a, b) => {
      const diff = a[sortField] - b[sortField];
      return sortAsc ? diff : -diff;
    });
  }, [result, sortField, sortAsc]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-100">
            Backtest &amp; Optimizer Lab
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Walk-forward validation, spread-adjusted simulation, and ATR parameter sweep
          </p>
        </div>
        {result && (
          <div className="text-xs font-mono tabular-nums text-slate-400">
            Last run: {PAIR_LABELS[result.request.pair]} · {result.request.timeframe} ·{' '}
            {result.executionTimeMs}ms
          </div>
        )}
      </div>

      {/* v2.0 Capital & Buying Power 4-Card Strip */}
      <CapitalBuyingPowerPanel
        account={account}
        onOpenOrderSizing={() => onOpenOrderSizing(request.pair)}
      />

      {/* Main 12-Column Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Control Panel */}
        <div className="xl:col-span-4 rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 sm:p-5 space-y-5">
          {/* Virtual Bankroll Cap Simulator */}
          <BankrollSimulatorCard
            currentBankroll={request.startingBankroll}
            environment={account.environment}
            onUpdateBankroll={onUpdateBankroll}
            onResetBalance={onResetBalance}
            isUpdating={isUpdatingBankroll}
            isResetting={isResettingBalance}
            compact
          />

          <form onSubmit={handleSubmit} className="space-y-5">
          <div className="border-b border-[#1E293B] pb-3">
            <h2 className="text-base font-semibold text-slate-100">Strategy Configuration</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Define market regime, execution rules, and walk-forward split
            </p>
          </div>

          {/* Instrument & Timeframe */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-4">
            <div>
              <label
                htmlFor="bt-pair"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Currency Pair
              </label>
              <select
                id="bt-pair"
                value={request.pair}
                onChange={(e) => updateField('pair', e.target.value as CurrencyPair)}
                className="w-full min-h-[42px] rounded-md border border-[#1E293B] bg-[#0B0F17] px-3 text-sm font-mono text-slate-100 focus:border-emerald-500/70 focus:outline-none cursor-pointer"
              >
                {PAIRS.map((p) => (
                  <option key={p} value={p}>
                    {p} ({PAIR_LABELS[p]})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">
                Timeframe
              </span>
              <div
                className="grid grid-cols-3 rounded-md border border-[#1E293B] bg-[#0B0F17] p-0.5"
                role="group"
                aria-label="Timeframe selector"
              >
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => updateField('timeframe', tf)}
                    className={`min-h-[38px] rounded text-xs font-mono font-medium transition-colors cursor-pointer ${
                      request.timeframe === tf
                        ? 'bg-[#1E293B] text-emerald-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Date Range */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="bt-start-date"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Start Date
              </label>
              <input
                id="bt-start-date"
                type="date"
                value={request.startDate}
                onChange={(e) => updateField('startDate', e.target.value)}
                className="w-full min-h-[42px] rounded-md border border-[#1E293B] bg-[#0B0F17] px-2.5 text-xs font-mono text-slate-100 focus:border-emerald-500/70 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="bt-end-date"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                End Date
              </label>
              <input
                id="bt-end-date"
                type="date"
                value={request.endDate}
                onChange={(e) => updateField('endDate', e.target.value)}
                className="w-full min-h-[42px] rounded-md border border-[#1E293B] bg-[#0B0F17] px-2.5 text-xs font-mono text-slate-100 focus:border-emerald-500/70 focus:outline-none"
              />
            </div>
          </div>

          {/* Session & Strategy */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="bt-session"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Session Filter
              </label>
              <select
                id="bt-session"
                value={request.sessionFilter}
                onChange={(e) =>
                  updateField('sessionFilter', e.target.value as SessionFilter)
                }
                className="w-full min-h-[42px] rounded-md border border-[#1E293B] bg-[#0B0F17] px-3 text-sm text-slate-100 focus:border-emerald-500/70 focus:outline-none cursor-pointer"
              >
                {SESSIONS.map((s) => (
                  <option key={s} value={s}>
                    {SESSION_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bt-strategy"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Strategy Model
              </label>
              <select
                id="bt-strategy"
                value={request.strategy}
                onChange={(e) => updateField('strategy', e.target.value as StrategyType)}
                className="w-full min-h-[42px] rounded-md border border-[#1E293B] bg-[#0B0F17] px-3 text-sm text-slate-100 focus:border-emerald-500/70 focus:outline-none cursor-pointer"
              >
                {STRATEGIES.map((st) => (
                  <option key={st} value={st}>
                    {STRATEGY_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-4 border-t border-[#1E293B] pt-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="sl-atr" className="text-slate-300 font-medium">
                  Stop Loss ATR Multiplier
                </label>
                <span className="font-mono font-semibold tabular-nums text-slate-100">
                  {request.stopLossAtrMultiplier.toFixed(1)}x ATR
                </span>
              </div>
              <input
                id="sl-atr"
                type="range"
                min={0.5}
                max={4.0}
                step={0.1}
                value={request.stopLossAtrMultiplier}
                onChange={(e) =>
                  updateField('stopLossAtrMultiplier', Number(e.target.value))
                }
                className="w-full fx-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="tp-atr" className="text-slate-300 font-medium">
                  Take Profit ATR Multiplier
                </label>
                <span className="font-mono font-semibold tabular-nums text-slate-100">
                  {request.takeProfitAtrMultiplier.toFixed(1)}x ATR{' '}
                  <span className="text-slate-400 font-normal">({rrRatio}R)</span>
                </span>
              </div>
              <input
                id="tp-atr"
                type="range"
                min={1.0}
                max={6.0}
                step={0.1}
                value={request.takeProfitAtrMultiplier}
                onChange={(e) =>
                  updateField('takeProfitAtrMultiplier', Number(e.target.value))
                }
                className="w-full fx-slider"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="risk-pct" className="text-slate-300 font-medium">
                    Risk / Trade
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-100">
                    {request.riskPercentPerTrade.toFixed(2)}%
                  </span>
                </div>
                <input
                  id="risk-pct"
                  type="range"
                  min={0.25}
                  max={3.0}
                  step={0.25}
                  value={request.riskPercentPerTrade}
                  onChange={(e) =>
                    updateField('riskPercentPerTrade', Number(e.target.value))
                  }
                  className="w-full fx-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="spread-pips" className="text-slate-300 font-medium">
                    Sim Spread
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-100">
                    {request.simulatedSpreadPips.toFixed(1)} pips
                  </span>
                </div>
                <input
                  id="spread-pips"
                  type="range"
                  min={0.1}
                  max={3.0}
                  step={0.1}
                  value={request.simulatedSpreadPips}
                  onChange={(e) =>
                    updateField('simulatedSpreadPips', Number(e.target.value))
                  }
                  className="w-full fx-slider"
                />
              </div>
            </div>

            {/* Walk-Forward IS / OOS Split */}
            <div className="border-t border-[#1E293B] pt-4">
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="wf-split" className="text-slate-300 font-medium">
                  Walk-Forward Split (IS / OOS)
                </label>
                <span className="font-mono font-semibold tabular-nums">
                  <span className="text-emerald-400">{request.inSampleSplitPercent}%</span>
                  <span className="text-slate-500"> / </span>
                  <span className="text-amber-400">{oosPercent}%</span>
                </span>
              </div>
              <input
                id="wf-split"
                type="range"
                min={50}
                max={85}
                step={5}
                value={request.inSampleSplitPercent}
                onChange={(e) =>
                  updateField('inSampleSplitPercent', Number(e.target.value))
                }
                className="w-full fx-slider fx-slider-amber"
              />
              <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-sm bg-[#1E293B]">
                <div
                  className="bg-emerald-500 transition-all duration-150"
                  style={{ width: `${request.inSampleSplitPercent}%` }}
                />
                <div
                  className="bg-amber-500 transition-all duration-150"
                  style={{ width: `${oosPercent}%` }}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                <span>In-Sample Optimization</span>
                <span>Out-of-Sample Validation</span>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isRunning}
            className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800/60 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {isRunning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Simulating Walk-Forward...</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>Run Backtest</span>
              </>
            )}
          </button>
          </form>
        </div>

        {/* Right Results Workspace */}
        <div className="xl:col-span-8 space-y-5">
          {/* Metrics Summary Strip */}
          {result && (
            <>
              <section
                aria-label="Backtest performance summary"
                className="rounded-lg border border-[#1E293B] bg-[#0F1623]"
              >
                <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#1E293B]">
                  <div className="p-4">
                    <div className="text-xs text-slate-400">Net Return</div>
                    <div
                      className={`mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums ${
                        result.netReturnPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatSignedPercent(result.netReturnPercent)}
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-xs tabular-nums ${
                        result.netProfitUsd >= 0 ? 'text-emerald-400/80' : 'text-rose-400/80'
                      }`}
                    >
                      {formatSignedCurrency(result.netProfitUsd)}
                    </div>
                  </div>
                  <div className="p-4 border-l border-[#1E293B] sm:border-l-0">
                    <div className="text-xs text-slate-400">Sharpe Ratio</div>
                    <div className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-slate-100">
                      {result.sharpeRatio.toFixed(2)}
                    </div>
                    <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                      End {formatCurrency(result.endingEquity)}
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="text-xs text-slate-400">Profit Factor</div>
                    <div className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-slate-100">
                      {result.profitFactor.toFixed(2)}
                    </div>
                    <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                      Win {result.winRatePercent.toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-4 border-l border-[#1E293B] sm:border-l-0">
                    <div className="text-xs text-slate-400">Max Drawdown</div>
                    <div className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-rose-400">
                      -{result.maxDrawdownPercent.toFixed(2)}%
                    </div>
                    <div className="mt-0.5 font-mono text-xs tabular-nums text-rose-400/80">
                      -{formatCurrency(result.maxDrawdownUsd)}
                    </div>
                  </div>
                  <div className="p-4 col-span-2 sm:col-span-1">
                    <div className="text-xs text-slate-400">Avg Size / Trades</div>
                    <div className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-slate-100">
                      {formatUnits(result.avgPositionUnits)}
                      <span className="text-xs font-normal text-slate-400"> u</span>
                    </div>
                    <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                      {result.totalTrades} trades
                    </div>
                  </div>
                </div>

                {/* IS vs OOS Validation Breakdown Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#1E293B] px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
                    <span className="text-slate-400">
                      In-Sample:{' '}
                      <strong className="text-emerald-400">
                        {formatSignedPercent(result.inSampleReturnPercent)}
                      </strong>{' '}
                      ({formatSignedCurrency(result.inSampleProfitUsd)} · Sharpe{' '}
                      {result.inSampleSharpe.toFixed(2)})
                    </span>
                    <span className="text-slate-600" aria-hidden="true">
                      /
                    </span>
                    <span className="text-slate-400">
                      Out-of-Sample:{' '}
                      <strong className="text-amber-400">
                        {formatSignedPercent(result.outOfSampleReturnPercent)}
                      </strong>{' '}
                      ({formatSignedCurrency(result.outOfSampleProfitUsd)} · Sharpe{' '}
                      {result.outOfSampleSharpe.toFixed(2)})
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveToBots}
                    disabled={savingBot || savedNotice}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-md border border-[#1E293B] bg-[#131B2B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
                  >
                    {savedNotice ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Saved to Bots</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="h-3.5 w-3.5 text-emerald-400" />
                        <span>{savingBot ? 'Saving...' : 'Promote to Bots'}</span>
                      </>
                    )}
                  </button>
                </div>
              </section>

              {/* Walk-Forward Equity Chart */}
              <section
                aria-label="In-Sample vs Out-of-Sample equity curve"
                className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 sm:p-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#1E293B]">
                  <div>
                    <h2 className="text-base font-semibold text-slate-100">
                      Walk-Forward Equity Curve
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Simulated{' '}
                      <span className="font-mono text-slate-200">
                        {formatCurrency(result.startingBankroll)}
                      </span>{' '}
                      bankroll · Avg{' '}
                      <span className="font-mono text-slate-200">
                        {formatUnits(result.avgPositionUnits)} units
                      </span>{' '}
                      · Split{' '}
                      <span className="font-mono text-slate-300">{result.splitDate}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span className="flex items-center gap-1.5 text-slate-300">
                      <span className="inline-block h-2 w-3 rounded-[1px] bg-emerald-500" />
                      In-Sample ({result.request.inSampleSplitPercent}%)
                    </span>
                    <span className="flex items-center gap-1.5 text-slate-300">
                      <span className="inline-block h-2 w-3 rounded-[1px] bg-amber-500" />
                      Out-of-Sample ({100 - result.request.inSampleSplitPercent}%)
                    </span>
                  </div>
                </div>

                <div
                  className={`mt-4 h-[270px] sm:h-[300px] w-full transition-opacity duration-150 ${
                    isRunning ? 'opacity-45' : 'opacity-100'
                  }`}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={result.equityCurve}
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="isFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                        </linearGradient>
                        <linearGradient id="oosFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                        axisLine={{ stroke: '#1E293B' }}
                        tickLine={false}
                        minTickGap={34}
                      />
                      <YAxis
                        domain={['auto', 'auto']}
                        width={76}
                        tickFormatter={(v: number) =>
                          v >= 10000
                            ? `$${(v / 1000).toFixed(1)}k`
                            : `$${Math.round(v).toLocaleString()}`
                        }
                        tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B0F17',
                          borderColor: '#334155',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontFamily: 'JetBrains Mono',
                        }}
                        labelStyle={{ color: '#94A3B8', marginBottom: '4px' }}
                        formatter={(value: unknown, name: unknown) => {
                          if (value === null || value === undefined) return ['—', String(name)];
                          const label =
                            name === 'inSampleEquity' ? 'In-Sample Equity' : 'Out-of-Sample Equity';
                          return [formatCurrency(Number(value)), label];
                        }}
                      />
                      <ReferenceLine
                        x={result.splitDate}
                        stroke="#F59E0B"
                        strokeDasharray="4 4"
                        strokeOpacity={0.75}
                        label={{
                          value: 'OOS Split',
                          position: 'insideTopRight',
                          fill: '#F59E0B',
                          fontSize: 11,
                          fontFamily: 'JetBrains Mono',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="inSampleEquity"
                        stroke="#10B981"
                        strokeWidth={2}
                        fill="url(#isFill)"
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="outOfSampleEquity"
                        stroke="#F59E0B"
                        strokeWidth={2}
                        fill="url(#oosFill)"
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Parameter Sweep Results Table */}
              <section
                aria-label="Parameter sweep optimization results"
                className="rounded-lg border border-[#1E293B] bg-[#0F1623]"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#1E293B]">
                  <div>
                    <h2 className="text-base font-semibold text-slate-100">
                      Parameter Sweep Results
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Grid neighborhood across Stop Loss and Take Profit ATR multiples
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">
                    Click column headers to sort · Load any row to inspect curve
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#1E293B] text-xs font-medium text-slate-400">
                        <th className="py-3 pl-5 pr-3 whitespace-nowrap">SL / TP ATR</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleSort('netReturnPercent')}
                            className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                          >
                            <span>Net Return</span>
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleSort('sharpeRatio')}
                            className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                          >
                            <span>Sharpe</span>
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleSort('oosSharpeRatio')}
                            className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                          >
                            <span>OOS Sharpe</span>
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleSort('profitFactor')}
                            className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                          >
                            <span>PF</span>
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleSort('maxDrawdownPercent')}
                            className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                          >
                            <span>Max DD</span>
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]/70 text-xs sm:text-sm font-mono tabular-nums">
                      {sortedSweep.map((row) => {
                        const isSelected =
                          row.slAtr === Number(request.stopLossAtrMultiplier.toFixed(1)) &&
                          row.tpAtr === Number(request.takeProfitAtrMultiplier.toFixed(1));
                        return (
                          <tr
                            key={row.id}
                            className={`transition-colors ${
                              isSelected
                                ? 'bg-[#172336]'
                                : 'hover:bg-[#141D2E]/60'
                            }`}
                          >
                            <td className="py-2.5 pl-5 pr-3 text-slate-100 whitespace-nowrap">
                              {row.slAtr.toFixed(1)}x / {row.tpAtr.toFixed(1)}x
                              {isSelected && (
                                <span className="ml-2 font-sans text-[11px] font-medium text-emerald-400">
                                  Active
                                </span>
                              )}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right whitespace-nowrap ${
                                row.netReturnPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              <div>{formatSignedPercent(row.netReturnPercent)}</div>
                              <div className="text-[11px] opacity-75">
                                {formatSignedCurrency(row.netProfitUsd)}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-slate-100 whitespace-nowrap">
                              {row.sharpeRatio.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-amber-400 whitespace-nowrap">
                              {row.oosSharpeRatio.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-slate-300 whitespace-nowrap">
                              {row.profitFactor.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-rose-400 whitespace-nowrap">
                              <div>-{row.maxDrawdownPercent.toFixed(2)}%</div>
                              <div className="text-[11px] opacity-75">
                                -{formatCurrency(row.maxDrawdownUsd)}
                              </div>
                            </td>
                            <td className="py-2.5 pl-3 pr-5 text-right font-sans whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleLoadSweepParams(row)}
                                disabled={isSelected || isRunning}
                                className={`min-h-[32px] px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                                  isSelected
                                    ? 'text-slate-500 cursor-default'
                                    : 'border border-[#1E293B] bg-[#0B0F17] text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 cursor-pointer'
                                }`}
                              >
                                {isSelected ? 'Loaded' : 'Apply'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
