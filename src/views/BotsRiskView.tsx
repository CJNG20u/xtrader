import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CalendarClock,
  Check,
  OctagonAlert,
  PauseCircle,
  PlayCircle,
  Shield,
} from 'lucide-react';
import type {
  BotConfig,
  CurrencyPair,
  EconomicEvent,
  RiskGuardrails,
} from '../services/api';
import { formatSignedCurrency, formatSignedPercent } from '../utils/format';

interface BotsRiskViewProps {
  bots: BotConfig[];
  killSwitchActive: boolean;
  guardrails: RiskGuardrails;
  upcomingNews: EconomicEvent[];
  onToggleBot: (botId: string, deploy: boolean) => Promise<void>;
  onSaveGuardrails: (next: RiskGuardrails) => Promise<void>;
  onOpenOrderSizing: (pair?: CurrencyPair) => void;
}

export const BotsRiskView: React.FC<BotsRiskViewProps> = ({
  bots,
  killSwitchActive,
  guardrails,
  upcomingNews,
  onToggleBot,
  onSaveGuardrails,
  onOpenOrderSizing,
}) => {
  const [togglingBotId, setTogglingBotId] = useState<string | null>(null);
  const [draft, setDraft] = useState<RiskGuardrails>(guardrails);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setDraft(guardrails);
  }, [guardrails]);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(guardrails);

  const handleBotToggle = async (bot: BotConfig) => {
    setTogglingBotId(bot.id);
    try {
      await onToggleBot(bot.id, !bot.deployed);
    } finally {
      setTogglingBotId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedToast(false);
    try {
      await onSaveGuardrails(draft);
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const deployedCount = bots.filter((b) => b.deployed).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-100">
            Bot Deployment &amp; Risk Guardrails
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Promote validated strategies to the live OANDA runner and enforce hard portfolio risk limits
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {killSwitchActive
              ? `Kill Switch Active · ${deployedCount} armed, 0 running`
              : `${deployedCount} of ${bots.length} strategies deployed`}
          </span>
          <button
            type="button"
            onClick={() => onOpenOrderSizing('EUR_USD')}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Calculator className="h-3.5 w-3.5 shrink-0" />
            <span>Simulate Order / Size Preview</span>
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Saved & Validated Strategy Cards */}
        <section
          aria-label="Validated strategy runners"
          className="xl:col-span-7 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">
              Validated Strategies
            </h2>
            <span className="text-xs text-slate-400">
              Walk-forward verified · Toggle to route orders
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {bots.map((bot) => {
              const isBusy = togglingBotId === bot.id;
              const isRunning = bot.status === 'RUNNING';
              const isHalted = bot.status === 'STOPPED_KILL_SWITCH';

              return (
                <article
                  key={bot.id}
                  className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 sm:p-5 transition-colors"
                >
                  {/* Top Row: Strategy Name + Deployment Switch */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-100 truncate">
                        {bot.name}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                        <span className="font-mono font-medium text-slate-200">
                          {bot.displayPair}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{bot.timeframe}</span>
                        <span aria-hidden="true">·</span>
                        <span>{bot.strategyLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{bot.sessionLabel}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${
                          isRunning
                            ? 'text-emerald-400'
                            : isHalted
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {isRunning ? (
                          <PlayCircle className="h-3.5 w-3.5" />
                        ) : isHalted ? (
                          <OctagonAlert className="h-3.5 w-3.5" />
                        ) : (
                          <PauseCircle className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isRunning ? 'Running' : isHalted ? 'Halted' : 'Standby'}
                        </span>
                      </span>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={bot.deployed}
                        aria-label={`Deploy ${bot.name} to live runner`}
                        disabled={isBusy}
                        onClick={() => handleBotToggle(bot)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:opacity-50 ${
                          bot.deployed
                            ? isHalted
                              ? 'bg-amber-500/30 border-amber-500/50'
                              : 'bg-emerald-600 border-emerald-500'
                            : 'bg-[#0B0F17] border-[#334155]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-150 ${
                            bot.deployed ? 'translate-x-5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Performance Metrics Row */}
                  <div className="mt-4 pt-4 border-t border-[#1E293B] grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono tabular-nums">
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">
                        Backtest Sharpe
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-slate-100">
                        {bot.sharpeRatio.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">
                        OOS Sharpe
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-amber-400">
                        {bot.oosSharpeRatio.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">
                        Backtest Ret.
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-emerald-400">
                        {formatSignedPercent(bot.backtestReturnPercent, 1)}
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">
                        Max Drawdown
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-rose-400">
                        -{bot.maxDrawdownPercent.toFixed(1)}%
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <div className="font-sans text-[11px] text-slate-500">
                        Live P&amp;L
                      </div>
                      <div
                        className={`mt-0.5 text-sm font-semibold ${
                          bot.livePnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatSignedCurrency(bot.livePnl)}
                      </div>
                    </div>
                  </div>

                  {/* Strategy Execution Footnote */}
                  <div className="mt-3 pt-3 border-t border-[#1E293B]/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    <span>
                      SL {bot.params.slAtr.toFixed(1)}x ATR · TP {bot.params.tpAtr.toFixed(1)}x ATR · Risk{' '}
                      {bot.params.riskPercent.toFixed(2)}%
                    </span>
                    <div className="flex items-center gap-3 font-sans">
                      <span>
                        {bot.tradesThisWeek} trades this week · Last: {bot.lastSignalAt}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenOrderSizing(bot.pair)}
                        className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer whitespace-nowrap"
                      >
                        <Calculator className="h-3 w-3" />
                        <span>Preview Sizing</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Right: Global Risk Guardrails & News Filter */}
        <div className="xl:col-span-5 space-y-5">
          <form
            onSubmit={handleSave}
            className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 sm:p-5 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#1E293B] pb-3.5">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  Global Risk Guardrails
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Pre-trade hard circuit breakers enforced across every bot
                </p>
              </div>
              <Shield className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            </div>

            {/* Max Risk Per Trade */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label
                  htmlFor="max-risk-trade"
                  className="font-medium text-slate-200"
                >
                  Max Risk Per Trade (%)
                </label>
                <span className="font-mono font-semibold tabular-nums text-emerald-400">
                  {draft.maxRiskPerTradePercent.toFixed(2)}%
                </span>
              </div>
              <input
                id="max-risk-trade"
                type="range"
                min={0.25}
                max={3.0}
                step={0.25}
                value={draft.maxRiskPerTradePercent}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    maxRiskPerTradePercent: Number(e.target.value),
                  })
                }
                className="w-full fx-slider"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Position sizing engine caps stop-loss risk per order at this equity threshold.
              </p>
            </div>

            {/* Daily Max Drawdown Cutoff */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label
                  htmlFor="daily-dd-cutoff"
                  className="font-medium text-slate-200"
                >
                  Daily Max Drawdown Cutoff (%)
                </label>
                <span className="font-mono font-semibold tabular-nums text-rose-400">
                  -{draft.dailyMaxDrawdownCutoffPercent.toFixed(1)}%
                </span>
              </div>
              <input
                id="daily-dd-cutoff"
                type="range"
                min={1.0}
                max={8.0}
                step={0.5}
                value={draft.dailyMaxDrawdownCutoffPercent}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    dailyMaxDrawdownCutoffPercent: Number(e.target.value),
                  })
                }
                className="w-full fx-slider"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Automatically engages the Kill Switch until 00:00 UTC rollover if intraday drawdown hits limit.
              </p>
            </div>

            {/* Max Concurrent Correlated Pairs */}
            <div>
              <label
                htmlFor="max-correlated"
                className="block text-xs font-medium text-slate-200 mb-1.5"
              >
                Max Concurrent Correlated Pairs
              </label>
              <select
                id="max-correlated"
                value={draft.maxConcurrentCorrelatedPairs}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    maxConcurrentCorrelatedPairs: Number(e.target.value),
                  })
                }
                className="w-full min-h-[42px] rounded-md border border-[#1E293B] bg-[#0B0F17] px-3 text-sm text-slate-100 focus:border-emerald-500/70 focus:outline-none cursor-pointer"
              >
                <option value={1}>1 pair per base/quote currency (e.g. max 1 USD-pair)</option>
                <option value={2}>2 correlated pairs simultaneously</option>
                <option value={3}>3 correlated pairs simultaneously</option>
                <option value={4}>Unlimited (disable correlation guard)</option>
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                Prevents stacked directional USD exposure across EUR/USD, GBP/USD, and USD/JPY.
              </p>
            </div>

            {/* Macro News Filter Toggle */}
            <div className="border-t border-[#1E293B] pt-4 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-200">
                    High-Impact News Filter (NFP / FOMC / CPI)
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400 leading-relaxed">
                    Pause new entries {draft.newsPauseMinutesBefore} min before and{' '}
                    {draft.newsPauseMinutesAfter} min after tier-1 central bank releases.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.newsFilterEnabled}
                  aria-label="Toggle high-impact news filter"
                  onClick={() =>
                    setDraft({ ...draft, newsFilterEnabled: !draft.newsFilterEnabled })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    draft.newsFilterEnabled
                      ? 'bg-emerald-600 border-emerald-500'
                      : 'bg-[#0B0F17] border-[#334155]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-150 ${
                      draft.newsFilterEnabled ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {draft.newsFilterEnabled && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label
                      htmlFor="news-before"
                      className="block text-[11px] text-slate-400 mb-1"
                    >
                      Pause Before (min)
                    </label>
                    <input
                      id="news-before"
                      type="number"
                      min={5}
                      max={120}
                      step={5}
                      value={draft.newsPauseMinutesBefore}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          newsPauseMinutesBefore: Math.max(5, Number(e.target.value)),
                        })
                      }
                      className="w-full min-h-[38px] rounded-md border border-[#1E293B] bg-[#0B0F17] px-3 text-xs font-mono text-slate-100 focus:border-emerald-500/70 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="news-after"
                      className="block text-[11px] text-slate-400 mb-1"
                    >
                      Resume After (min)
                    </label>
                    <input
                      id="news-after"
                      type="number"
                      min={5}
                      max={120}
                      step={5}
                      value={draft.newsPauseMinutesAfter}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          newsPauseMinutesAfter: Math.max(5, Number(e.target.value)),
                        })
                      }
                      className="w-full min-h-[38px] rounded-md border border-[#1E293B] bg-[#0B0F17] px-3 text-xs font-mono text-slate-100 focus:border-emerald-500/70 focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Submit Bar */}
            <div className="pt-2 flex items-center justify-between gap-3">
              <div className="text-xs">
                {savedToast ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                    <Check className="h-3.5 w-3.5" />
                    Guardrails updated
                  </span>
                ) : isDirty ? (
                  <span className="text-amber-400">Unsaved changes</span>
                ) : (
                  <span className="text-slate-500">All rules synchronized</span>
                )}
              </div>

              <button
                type="submit"
                disabled={!isDirty || saving}
                className={`min-h-[42px] px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  isDirty && !saving
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                    : 'bg-[#131B2B] text-slate-500 border border-[#1E293B] cursor-not-allowed'
                }`}
              >
                {saving ? 'Saving...' : 'Save Guardrails'}
              </button>
            </div>
          </form>

          {/* Upcoming High-Impact Economic Calendar */}
          <section
            aria-label="Upcoming high-impact macro events"
            className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 sm:p-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-semibold text-slate-100">
                  Upcoming High-Impact Releases
                </h2>
              </div>
              <span
                className={`text-xs font-medium ${
                  draft.newsFilterEnabled ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {draft.newsFilterEnabled ? 'Blackout Armed' : 'Filter Off'}
              </span>
            </div>

            <ul className="divide-y divide-[#1E293B]/70 mt-1">
              {upcomingNews.map((evt) => (
                <li
                  key={evt.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-200 truncate">
                      <span className="font-mono text-amber-400 mr-2">{evt.currency}</span>
                      {evt.title}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                      {evt.scheduledUtc}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                    {evt.countdown}
                  </span>
                </li>
              ))}
            </ul>

            {!draft.newsFilterEnabled && (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5 text-[11px] text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  News blackout filter is currently disabled. Bots may experience elevated slippage during NFP and FOMC announcements.
                </span>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
