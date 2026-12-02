import React from 'react';
import { Calculator } from 'lucide-react';
import type { AccountSummary } from '../services/api';
import { formatCurrency, formatUnits } from '../utils/format';

interface CapitalBuyingPowerPanelProps {
  account: AccountSummary;
  onOpenOrderSizing: () => void;
}

export const CapitalBuyingPowerPanel: React.FC<CapitalBuyingPowerPanelProps> = ({
  account,
  onOpenOrderSizing,
}) => {
  const freeMarginPct =
    account.nav > 0 ? Math.max(0, Math.min(100, (account.marginAvailable / account.nav) * 100)) : 0;

  const utilizationBarColor =
    account.marginUsedPercent >= 65
      ? 'bg-rose-500'
      : account.marginUsedPercent >= 35
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const isVirtualCapActive =
    account.environment === 'practice' && account.virtualBankrollCap !== 100000;

  return (
    <section
      aria-label="Capital and buying power overview"
      className="space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-medium text-slate-200">Capital &amp; Buying Power</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {account.leverage}:1 Leverage
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {account.activeRiskPercent.toFixed(2)}% Risk Rule
          </span>
          {isVirtualCapActive && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-400 font-mono tabular-nums">
                Sim Cap {formatCurrency(account.virtualBankrollCap)}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenOrderSizing}
          className="min-h-[34px] inline-flex items-center gap-1.5 rounded-md border border-[#1E293B] bg-[#0F1623] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Calculator className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>Pre-Trade Size Preview</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Card 1: Total Balance & NAV */}
        <div className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Total Balance</span>
            <span className="text-[11px] text-slate-500">
              {account.environment === 'practice' ? 'Practice USD' : 'Live USD'}
            </span>
          </div>
          <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-100">
            {formatCurrency(account.balance)}
          </div>
          <div className="mt-2 pt-2 border-t border-[#1E293B]/70 flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="font-sans text-slate-500">Net Asset Value (NAV)</span>
            <span className="text-slate-200 font-medium">{formatCurrency(account.nav)}</span>
          </div>
        </div>

        {/* Card 2: Available to Trade (Free Margin) */}
        <div className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">
              Available to Trade
            </span>
            <span className="text-[11px] text-slate-500">Free Margin</span>
          </div>
          <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-emerald-400">
            {formatCurrency(account.marginAvailable)}
          </div>
          <div className="mt-2 pt-2 border-t border-[#1E293B]/70 flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="font-sans text-slate-500">Unallocated NAV</span>
            <span className="text-emerald-400/90 font-medium">
              {freeMarginPct.toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Card 3: Margin Used + Utilization Bar */}
        <div className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Margin Used</span>
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                account.marginUsedPercent >= 65
                  ? 'text-rose-400'
                  : account.marginUsedPercent >= 35
                  ? 'text-amber-400'
                  : 'text-slate-200'
              }`}
            >
              {account.marginUsedPercent.toFixed(1)}%
            </span>
          </div>
          <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-100">
            {formatCurrency(account.marginUsed)}
          </div>
          <div className="mt-2.5 space-y-1.5">
            <div
              className="h-1.5 w-full overflow-hidden rounded-sm bg-[#1E293B]"
              role="progressbar"
              aria-valuenow={Math.round(account.marginUsedPercent)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Margin utilization percentage"
            >
              <div
                className={`h-full transition-all duration-200 ${utilizationBarColor}`}
                style={{ width: `${Math.min(100, account.marginUsedPercent)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Locked in open trades</span>
              <span className="font-mono tabular-nums">{account.leverage}:1 margin</span>
            </div>
          </div>
        </div>

        {/* Card 4: Max Next Trade Capacity */}
        <div className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">
              Max Next Trade Capacity
            </span>
            <span className="text-[11px] text-slate-500">
              {account.maxNextTradeLimitingFactor === 'FREE_MARGIN'
                ? 'Margin Cap'
                : `${account.activeRiskPercent.toFixed(1)}% Risk Cap`}
            </span>
          </div>
          <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-100">
            {formatUnits(account.maxNextTradeUnits)}{' '}
            <span className="text-xs font-normal text-slate-400">units</span>
          </div>
          <div className="mt-2 pt-2 border-t border-[#1E293B]/70 flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="font-sans text-slate-500">Max Notional</span>
            <span className="text-slate-200 font-medium">
              {formatCurrency(account.maxNextTradeNotionalUsd)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
