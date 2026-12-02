import React from 'react';
import { OctagonAlert, Play, ShieldCheck, ShieldAlert } from 'lucide-react';
import type { AccountSummary } from '../services/api';
import { formatCurrency, formatSignedCurrency } from '../utils/format';

interface TopStatusBarProps {
  account: AccountSummary;
  onRequestEnvToggle: () => void;
  onToggleKillSwitch: () => void;
  isUpdatingKillSwitch: boolean;
}

export const TopStatusBar: React.FC<TopStatusBarProps> = ({
  account,
  onRequestEnvToggle,
  onToggleKillSwitch,
  isUpdatingKillSwitch,
}) => {
  const isLive = account.environment === 'live';
  const openPnlPositive = account.openPnl >= 0;

  return (
    <header className="sticky top-0 z-30 border-b border-[#1E293B] bg-[#0B0F17]/95 backdrop-blur-md">
      <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-5 lg:px-6">
        {/* Left: Environment Mode Toggle */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onRequestEnvToggle}
            title={
              isLive
                ? 'Click to switch back to Practice Demo account'
                : 'Click to switch to Live Real Money execution'
            }
            className={`min-h-[40px] flex items-center gap-2 rounded-md border px-2.5 sm:px-3 py-1.5 text-xs font-semibold tracking-tight transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${
              isLive
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20 focus-visible:outline-emerald-500'
                : 'border-amber-500/40 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20 focus-visible:outline-amber-500'
            }`}
          >
            {isLive ? (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {isLive ? 'LIVE REAL MONEY' : 'PRACTICE DEMO'}
            </span>
            <span className="sm:hidden">{isLive ? 'LIVE' : 'PRACTICE'}</span>
          </button>

          <span className="hidden xl:inline text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
            {account.accountId}
          </span>
        </div>

        {/* Center: Live Account Metrics Strip */}
        <div className="flex items-center gap-3 sm:gap-5 md:gap-7 overflow-x-auto no-scrollbar py-1">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2 whitespace-nowrap shrink-0">
            <span className="text-[10px] sm:text-xs text-slate-400">Balance</span>
            <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-slate-100">
              {formatCurrency(account.balance)}
            </span>
          </div>

          <div className="h-4 w-px bg-[#1E293B] shrink-0 hidden sm:block" aria-hidden="true" />

          <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2 whitespace-nowrap shrink-0">
            <span className="text-[10px] sm:text-xs text-slate-400">Open P&amp;L</span>
            <span
              className={`font-mono text-xs sm:text-sm font-semibold tabular-nums ${
                openPnlPositive ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatSignedCurrency(account.openPnl)}
            </span>
          </div>

          <div className="h-4 w-px bg-[#1E293B] shrink-0 hidden md:block" aria-hidden="true" />

          <div className="hidden md:flex items-baseline gap-2 whitespace-nowrap shrink-0">
            <span className="text-xs text-slate-400">Margin Used</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                account.marginUsedPercent > 50
                  ? 'text-rose-400'
                  : account.marginUsedPercent > 25
                  ? 'text-amber-400'
                  : 'text-slate-200'
              }`}
            >
              {account.marginUsedPercent.toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Right: Emergency Kill Switch */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleKillSwitch}
            disabled={isUpdatingKillSwitch}
            className={`min-h-[40px] flex items-center gap-1.5 sm:gap-2 rounded-md border px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold tracking-tight transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${
              account.killSwitchActive
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 focus-visible:outline-amber-500'
                : 'border-rose-500/50 bg-rose-500/12 text-rose-300 hover:bg-rose-600 hover:text-white hover:border-rose-500 focus-visible:outline-rose-500'
            }`}
          >
            {account.killSwitchActive ? (
              <>
                <Play className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Resume Bots</span>
                <span className="sm:hidden">Resume</span>
              </>
            ) : (
              <>
                <OctagonAlert className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">KILL SWITCH</span>
                <span className="sm:hidden">KILL</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Active Kill Switch Alert Strip */}
      {account.killSwitchActive && (
        <div className="flex items-center justify-between gap-3 border-t border-rose-500/30 bg-rose-950/40 px-4 py-1.5 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <OctagonAlert className="h-3.5 w-3.5 text-rose-400 shrink-0" />
            <span>
              Emergency Kill Switch active — All automated strategy runners are halted. Manual position closure remains enabled.
            </span>
          </div>
          <span className="font-mono text-[11px] text-rose-300 whitespace-nowrap hidden sm:inline">
            0 / {account.totalBotsCount} bots active
          </span>
        </div>
      )}
    </header>
  );
};
