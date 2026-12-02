import React, { useEffect, useState } from 'react';
import { RotateCcw, Wallet } from 'lucide-react';
import { BANKROLL_PRESETS } from '../services/api';
import { formatCurrency } from '../utils/format';

interface BankrollSimulatorCardProps {
  currentBankroll: number;
  environment: 'practice' | 'live';
  onUpdateBankroll: (amount: number) => Promise<void>;
  onResetBalance: () => Promise<void>;
  isUpdating?: boolean;
  isResetting?: boolean;
  compact?: boolean;
}

export const BankrollSimulatorCard: React.FC<BankrollSimulatorCardProps> = ({
  currentBankroll,
  environment,
  onUpdateBankroll,
  onResetBalance,
  isUpdating = false,
  isResetting = false,
  compact = false,
}) => {
  const [customValue, setCustomValue] = useState<string>(String(currentBankroll));

  useEffect(() => {
    setCustomValue(String(currentBankroll));
  }, [currentBankroll]);

  const handleCustomApply = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(customValue.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(parsed) || parsed < 100) return;
    await onUpdateBankroll(parsed);
  };

  return (
    <div
      className={
        compact
          ? 'space-y-3 border-b border-[#1E293B] pb-4'
          : 'rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 sm:p-5 space-y-4'
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-amber-400 shrink-0" />
            <h3 className={compact ? 'text-xs font-semibold text-slate-200' : 'text-sm font-semibold text-slate-100'}>
              Simulated Bankroll Cap
            </h3>
          </div>
          {!compact && (
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Constrain OANDA Practice&apos;s $100k default balance to test realistic small-account sizing, free margin, and dollar drawdowns.
            </p>
          )}
        </div>
        <span className="font-mono text-xs font-semibold tabular-nums text-amber-300 whitespace-nowrap">
          {formatCurrency(currentBankroll)}
        </span>
      </div>

      {/* Quick-Select Preset Buttons */}
      <div
        className="grid grid-cols-3 sm:grid-cols-5 gap-1.5"
        role="group"
        aria-label="Quick-select starting bankroll presets"
      >
        {BANKROLL_PRESETS.map((preset) => {
          const isActive = currentBankroll === preset;
          const label =
            preset >= 1000 ? `$${(preset / 1000).toLocaleString()}k` : `$${preset}`;
          return (
            <button
              key={preset}
              type="button"
              disabled={isUpdating}
              onClick={() => onUpdateBankroll(preset)}
              className={`min-h-[38px] rounded-md border px-2 py-1.5 font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                isActive
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-[#1E293B] bg-[#0B0F17] text-slate-300 hover:border-[#334155] hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Custom Dollar Amount Form */}
      <form onSubmit={handleCustomApply} className="flex items-center gap-2">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
            $
          </span>
          <input
            type="number"
            min={100}
            max={10000000}
            step={100}
            value={customValue}
            onChange={(e) => setCustomValue(e.target.value)}
            aria-label="Custom simulated bankroll amount in USD"
            placeholder="Custom USD amount"
            className="w-full min-h-[40px] rounded-md border border-[#1E293B] bg-[#0B0F17] pl-7 pr-3 font-mono text-xs tabular-nums text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={isUpdating || Number(customValue) === currentBankroll || Number(customValue) < 100}
          className="min-h-[40px] rounded-md border border-[#1E293B] bg-[#131B2B] px-3.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {isUpdating ? 'Applying...' : 'Apply Cap'}
        </button>
      </form>

      {/* Reset Virtual Balance */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <span className="text-[11px] text-slate-500">
          {environment === 'live'
            ? 'Live balance active — cap applies to Backtest Lab & Practice mode.'
            : 'Clears mock P&L and restores selected starting bankroll.'}
        </span>
        <button
          type="button"
          onClick={onResetBalance}
          disabled={isResetting || environment === 'live'}
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <RotateCcw className={`h-3.5 w-3.5 ${isResetting ? 'animate-spin' : ''}`} />
          <span>{isResetting ? 'Resetting...' : 'Reset Virtual Balance'}</span>
        </button>
      </div>
    </div>
  );
};
