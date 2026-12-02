import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, Calculator, RefreshCw, Search, X } from 'lucide-react';
import { CapitalBuyingPowerPanel } from '../components/CapitalBuyingPowerPanel';
import type {
  AccountSummary,
  ChartTimeRange,
  CurrencyPair,
  EquityCurvePoint,
  Position,
  TradeLog,
} from '../services/api';
import {
  formatCurrency,
  formatPrice,
  formatSignedCurrency,
  formatSignedPercent,
  formatSignedPips,
  formatUnits,
} from '../utils/format';

interface DashboardViewProps {
  account: AccountSummary;
  equityHistory: EquityCurvePoint[];
  chartRange: ChartTimeRange;
  onChangeChartRange: (range: ChartTimeRange) => void;
  isLoadingChart: boolean;
  positions: Position[];
  onClosePosition: (positionId: string) => Promise<void>;
  onRestorePositions: () => Promise<void>;
  onOpenOrderSizing: (pair?: CurrencyPair) => void;
  tradeLogs: TradeLog[];
}

const CHART_RANGES: ChartTimeRange[] = ['1D', '1W', '1M', 'ALL'];

const STATUS_LABELS: Record<TradeLog['status'], string> = {
  FILLED: 'Filled',
  CLOSED_TP: 'Take Profit',
  CLOSED_SL: 'Stop Loss',
  MANUAL_CLOSE: 'Manual Close',
  REJECTED: 'Rejected',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  account,
  equityHistory,
  chartRange,
  onChangeChartRange,
  isLoadingChart,
  positions,
  onClosePosition,
  onRestorePositions,
  onOpenOrderSizing,
  tradeLogs,
}) => {
  const [closingId, setClosingId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [logFilter, setLogFilter] = useState<'ALL' | 'WIN' | 'LOSS' | 'MANUAL'>('ALL');
  const [logSearch, setLogSearch] = useState('');

  const handleCloseTrade = async (id: string) => {
    setClosingId(id);
    try {
      await onClosePosition(id);
    } finally {
      setClosingId(null);
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    try {
      await onRestorePositions();
    } finally {
      setRestoring(false);
    }
  };

  const chartStats = useMemo(() => {
    if (equityHistory.length < 2) {
      return { returnPct: 0, maxDd: 0 };
    }
    const first = equityHistory[0].equity;
    const last = equityHistory[equityHistory.length - 1].equity;
    const returnPct = first > 0 ? ((last - first) / first) * 100 : 0;
    const maxDd = equityHistory.reduce((min, pt) => Math.min(min, pt.drawdownPercent), 0);
    return { returnPct, maxDd };
  }, [equityHistory]);

  const filteredLogs = useMemo(() => {
    return tradeLogs.filter((log) => {
      if (logFilter === 'WIN' && log.pnl <= 0) return false;
      if (logFilter === 'LOSS' && log.pnl >= 0) return false;
      if (logFilter === 'MANUAL' && log.status !== 'MANUAL_CLOSE') return false;
      if (logSearch.trim()) {
        const q = logSearch.trim().toLowerCase();
        return (
          log.displayPair.toLowerCase().includes(q) ||
          log.strategyName.toLowerCase().includes(q) ||
          log.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tradeLogs, logFilter, logSearch]);

  const dailyPositive = account.dailyPnl >= 0;

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-100">
            Live Monitor
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Real-time OANDA portfolio telemetry, buying power, open exposure, and execution audit trail
          </p>
        </div>
        <div className="text-xs text-slate-400 font-mono tabular-nums">
          Account {account.accountId}
        </div>
      </div>

      {/* v2.0 Capital & Buying Power 4-Card Strip */}
      <CapitalBuyingPowerPanel
        account={account}
        onOpenOrderSizing={() => onOpenOrderSizing('EUR_USD')}
      />

      {/* Account KPI Strip (Single-Elevation Divided Container) */}
      <section
        aria-label="Account key performance indicators"
        className="rounded-lg border border-[#1E293B] bg-[#0F1623] grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#1E293B]"
      >
        <div className="p-4">
          <div className="text-xs text-slate-400">Account Balance</div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-semibold tabular-nums text-slate-100">
            {formatCurrency(account.balance)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Settled {account.currency}</div>
        </div>

        <div className="p-4 border-l border-[#1E293B] sm:border-l-0">
          <div className="text-xs text-slate-400">Net Equity</div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-semibold tabular-nums text-slate-100">
            {formatCurrency(account.equity)}
          </div>
          <div
            className={`mt-1 font-mono text-xs tabular-nums ${
              account.openPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatSignedCurrency(account.openPnl)} open
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Daily P&amp;L</div>
          <div
            className={`mt-1.5 font-mono text-lg sm:text-xl font-semibold tabular-nums ${
              dailyPositive ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatSignedPercent(account.dailyPnlPercent)}
          </div>
          <div
            className={`mt-1 font-mono text-xs tabular-nums ${
              dailyPositive ? 'text-emerald-400/80' : 'text-rose-400/80'
            }`}
          >
            {formatSignedCurrency(account.dailyPnl)} today
          </div>
        </div>

        <div className="p-4 border-l border-[#1E293B] sm:border-l-0 sm:border-t xl:border-t-0">
          <div className="text-xs text-slate-400">Win Rate</div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-semibold tabular-nums text-slate-100">
            {account.winRate.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {tradeLogs.length} logged trades
          </div>
        </div>

        <div className="p-4 col-span-2 sm:col-span-2 xl:col-span-1 sm:border-t xl:border-t-0">
          <div className="text-xs text-slate-400">Active Bots</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`font-mono text-lg sm:text-xl font-semibold tabular-nums ${
                account.killSwitchActive
                  ? 'text-rose-400'
                  : account.activeBotsCount > 0
                  ? 'text-emerald-400'
                  : 'text-slate-300'
              }`}
            >
              {account.activeBotsCount} / {account.totalBotsCount}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {account.killSwitchActive
              ? 'Paused by Kill Switch'
              : account.activeBotsCount > 0
              ? 'Automated execution active'
              : 'All strategies standby'}
          </div>
        </div>
      </section>

      {/* Equity Curve & Drawdown Interactive Chart */}
      <section
        aria-label="Equity curve and drawdown chart"
        className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 sm:p-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#1E293B]">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Equity Curve &amp; Drawdown
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
              <span>
                Period Return:{' '}
                <strong
                  className={
                    chartStats.returnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }
                >
                  {formatSignedPercent(chartStats.returnPct)}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>
                Max Drawdown:{' '}
                <strong className="text-rose-400">
                  {chartStats.maxDd.toFixed(2)}%
                </strong>
              </span>
            </div>
          </div>

          <div
            className="inline-flex items-center rounded-md border border-[#1E293B] bg-[#0B0F17] p-0.5 self-start sm:self-auto"
            role="group"
            aria-label="Chart timeframe selector"
          >
            {CHART_RANGES.map((range) => {
              const active = chartRange === range;
              return (
                <button
                  key={range}
                  type="button"
                  onClick={() => onChangeChartRange(range)}
                  className={`min-h-[36px] px-3 py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#1E293B] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {range}
                </button>
              );
            })}
          </div>
        </div>

        <div className={`mt-4 transition-opacity duration-150 ${isLoadingChart ? 'opacity-50' : 'opacity-100'}`}>
          {/* Equity Chart */}
          <div className="h-[230px] sm:h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={equityHistory}
                syncId="monitor-equity"
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#1E293B' }}
                  tickLine={false}
                  minTickGap={28}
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
                  formatter={(value: unknown) => [
                    formatCurrency(Number(value)),
                    'Equity',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="equity"
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#equityFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Drawdown Sub-Chart */}
          <div className="mt-2 pt-2 border-t border-[#1E293B]/60">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-medium text-slate-500">
                Underwater Drawdown (%)
              </span>
            </div>
            <div className="h-[88px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={equityHistory}
                  syncId="monitor-equity"
                  margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="ddFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.04} />
                      <stop offset="95%" stopColor="#F43F5E" stopOpacity={0.28} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" hide />
                  <YAxis
                    domain={['auto', 0]}
                    width={72}
                    tickFormatter={(v: number) => `${v.toFixed(1)}%`}
                    tick={{ fill: '#64748B', fontSize: 10, fontFamily: 'JetBrains Mono' }}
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
                    formatter={(value: unknown) => [
                      `${Number(value).toFixed(2)}%`,
                      'Drawdown',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="drawdownPercent"
                    stroke="#F43F5E"
                    strokeWidth={1.5}
                    fill="url(#ddFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* Active Positions */}
      <section
        aria-label="Active positions"
        className="rounded-lg border border-[#1E293B] bg-[#0F1623]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#1E293B]">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Active Positions</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {positions.length} open exposure{positions.length === 1 ? '' : 's'} · Streaming mid-market ticks
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="font-mono text-xs tabular-nums text-slate-400">
              Net Open:{' '}
              <span
                className={`font-semibold ${
                  account.openPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatSignedCurrency(account.openPnl)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenOrderSizing('EUR_USD')}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Simulate Order</span>
            </button>
          </div>
        </div>

        {positions.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-medium text-slate-200">No open positions</p>
            <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
              All currency pairs are currently flat. Active bots will submit market orders on the next verified signal.
            </p>
            <button
              type="button"
              onClick={handleRestore}
              disabled={restoring}
              className="mt-4 inline-flex items-center gap-2 min-h-[44px] rounded-md border border-[#1E293B] bg-[#131B2B] px-4 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${restoring ? 'animate-spin' : ''}`} />
              <span>{restoring ? 'Restoring...' : 'Load Sample Positions'}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1E293B] text-xs font-medium text-slate-400">
                    <th className="py-3 pl-5 pr-3">Pair</th>
                    <th className="py-3 px-3">Direction</th>
                    <th className="py-3 px-3 text-right">Units</th>
                    <th className="py-3 px-3 text-right">Entry</th>
                    <th className="py-3 px-3 text-right">Current</th>
                    <th className="py-3 px-3 text-right">Stop Loss</th>
                    <th className="py-3 px-3 text-right">Take Profit</th>
                    <th className="py-3 px-3 text-right">Unrealized P&amp;L</th>
                    <th className="py-3 pl-3 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/80 text-sm">
                  {positions.map((pos) => {
                    const isLong = pos.direction === 'LONG';
                    const isProfit = pos.unrealizedPnl >= 0;
                    const isClosing = closingId === pos.id;
                    return (
                      <tr
                        key={pos.id}
                        className="hover:bg-[#141D2E]/70 transition-colors"
                      >
                        <td className="py-3 pl-5 pr-3">
                          <div className="font-mono font-semibold text-slate-100">
                            {pos.displayPair}
                          </div>
                          <div className="text-xs text-slate-500">{pos.strategyName}</div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${
                              isLong ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {isLong ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDownRight className="h-3.5 w-3.5" />
                            )}
                            {pos.direction}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-200">
                          {formatUnits(pos.units)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                          {formatPrice(pos.entryPrice, pos.pair)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-100">
                          {formatPrice(pos.currentPrice, pos.pair)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-400/90">
                          {formatPrice(pos.stopLoss, pos.pair)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-400/90">
                          {formatPrice(pos.takeProfit, pos.pair)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          <div
                            className={`font-semibold ${
                              isProfit ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatSignedCurrency(pos.unrealizedPnl)}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatSignedPips(pos.unrealizedPips)} pips
                          </div>
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleCloseTrade(pos.id)}
                            disabled={isClosing}
                            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-600 hover:text-white hover:border-rose-500 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>{isClosing ? 'Closing...' : 'Close Trade'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Position Rows */}
            <div className="md:hidden divide-y divide-[#1E293B]">
              {positions.map((pos) => {
                const isLong = pos.direction === 'LONG';
                const isProfit = pos.unrealizedPnl >= 0;
                const isClosing = closingId === pos.id;
                return (
                  <div key={pos.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-base font-semibold text-slate-100">
                            {pos.displayPair}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 font-mono text-xs font-semibold ${
                              isLong ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {isLong ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDownRight className="h-3.5 w-3.5" />
                            )}
                            {pos.direction}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {pos.strategyName} · {formatUnits(pos.units)} units
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div
                          className={`text-sm font-semibold ${
                            isProfit ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatSignedCurrency(pos.unrealizedPnl)}
                        </div>
                        <div className="text-xs text-slate-500">
                          {formatSignedPips(pos.unrealizedPips)} pips
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Entry</span>
                        <span className="text-slate-300">
                          {formatPrice(pos.entryPrice, pos.pair)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Current</span>
                        <span className="text-slate-100 font-medium">
                          {formatPrice(pos.currentPrice, pos.pair)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Stop Loss</span>
                        <span className="text-rose-400/90">
                          {formatPrice(pos.stopLoss, pos.pair)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Take Profit</span>
                        <span className="text-emerald-400/90">
                          {formatPrice(pos.takeProfit, pos.pair)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCloseTrade(pos.id)}
                      disabled={isClosing}
                      className="w-full min-h-[44px] flex items-center justify-center gap-1.5 rounded-md border border-rose-500/35 bg-rose-500/10 text-xs font-medium text-rose-300 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{isClosing ? 'Closing Position...' : 'Close Trade at Market'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Recent Trade Audit Log */}
      <section
        aria-label="Recent trade audit log"
        className="rounded-lg border border-[#1E293B] bg-[#0F1623]"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 px-4 sm:px-5 py-4 border-b border-[#1E293B]">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Recent Trade Audit Log</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Immutable execution ledger with pip capture and fill status
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Filter pair or strategy..."
                aria-label="Filter trade audit log"
                className="w-full sm:w-48 min-h-[38px] rounded-md border border-[#1E293B] bg-[#0B0F17] pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div
              className="inline-flex items-center rounded-md border border-[#1E293B] bg-[#0B0F17] p-0.5"
              role="group"
              aria-label="Audit log outcome filter"
            >
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'WIN', label: 'Profit' },
                  { id: 'LOSS', label: 'Loss' },
                  { id: 'MANUAL', label: 'Manual' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLogFilter(tab.id)}
                  className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    logFilter === tab.id
                      ? 'bg-[#1E293B] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          {filteredLogs.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-400">
              No executions match the active filter.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs font-medium text-slate-400">
                  <th className="py-3 pl-5 pr-3">Timestamp (UTC)</th>
                  <th className="py-3 px-3">Pair</th>
                  <th className="py-3 px-3">Strategy</th>
                  <th className="py-3 px-3 text-right">Pips</th>
                  <th className="py-3 px-3 text-right">Realized P&amp;L</th>
                  <th className="py-3 pl-3 pr-5 text-right">Execution Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/70 text-xs sm:text-sm">
                {filteredLogs.map((log) => {
                  const win = log.pnl >= 0;
                  return (
                    <tr key={log.id} className="hover:bg-[#141D2E]/60 transition-colors">
                      <td className="py-3 pl-5 pr-3 font-mono text-xs tabular-nums text-slate-400 whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td className="py-3 px-3 font-mono font-medium text-slate-100 whitespace-nowrap">
                        {log.displayPair}{' '}
                        <span
                          className={`text-[11px] ${
                            log.direction === 'LONG' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {log.direction}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                        {log.strategyName}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                          log.pips >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatSignedPips(log.pips)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                          win ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatSignedCurrency(log.pnl)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            log.status === 'CLOSED_TP' || log.status === 'FILLED'
                              ? 'text-emerald-400'
                              : log.status === 'CLOSED_SL' || log.status === 'REJECTED'
                              ? 'text-rose-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {STATUS_LABELS[log.status]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
};
