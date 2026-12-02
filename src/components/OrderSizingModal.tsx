import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  Check,
  Loader2,
  X,
} from 'lucide-react';
import {
  calculateOrderSizing,
  PAIR_LABELS,
  type AccountSummary,
  type CurrencyPair,
  type OrderSizingRequest,
} from '../services/api';
import { formatCurrency, formatPrice, formatUnits } from '../utils/format';

interface OrderSizingModalProps {
  isOpen: boolean;
  initialPair?: CurrencyPair;
  account: AccountSummary;
  onClose: () => void;
  onPlaceSimulatedOrder?: (req: OrderSizingRequest) => Promise<void>;
}

const PAIRS: CurrencyPair[] = ['EUR_USD', 'GBP_USD', 'USD_JPY', 'USD_CAD'];

export const OrderSizingModal: React.FC<OrderSizingModalProps> = ({
  isOpen,
  initialPair = 'EUR_USD',
  account,
  onClose,
  onPlaceSimulatedOrder,
}) => {
  const [pair, setPair] = useState<CurrencyPair>(initialPair);
  const [direction, setDirection] = useState<'LONG' | 'SHORT'>('LONG');
  const [stopLossPips, setStopLossPips] = useState<number>(20);
  const [riskPercent, setRiskPercent] = useState<number>(account.activeRiskPercent);
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPair(initialPair);
      setRiskPercent(account.activeRiskPercent);
      setSubmittedNotice(false);
      setErrorMessage(null);
    }
  }, [isOpen, initialPair, account.activeRiskPercent]);

  const preview = useMemo(
    () =>
      calculateOrderSizing(
        {
          pair,
          direction,
          stopLossPips,
          riskPercent,
        },
        account
      ),
    [pair, direction, stopLossPips, riskPercent, account]
  );

  if (!isOpen) return null;

  const canPlaceOrder =
    !!onPlaceSimulatedOrder &&
    !preview.exceedsFreeMargin &&
    preview.recommendedUnits > 0 &&
    !account.killSwitchActive &&
    !submitting;

  const handleSubmitOrder = async () => {
    if (!canPlaceOrder || !onPlaceSimulatedOrder) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await onPlaceSimulatedOrder({
        pair,
        direction,
        stopLossPips,
        riskPercent,
      });
      setSubmittedNotice(true);
      window.setTimeout(() => {
        setSubmittedNotice(false);
        onClose();
      }, 900);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-sizing-drawer-title"
    >
      {/* Backdrop click target */}
      <div className="flex-1" onClick={onClose} aria-hidden="true" />

      {/* Slide-over Institutional Ticket Drawer */}
      <div className="w-full max-w-md bg-[#0F1623] border-l border-[#1E293B] h-full flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#1E293B]">
          <div className="flex items-center gap-2.5">
            <Calculator className="h-4 w-4 text-emerald-400 shrink-0" />
            <div>
              <h2 id="order-sizing-drawer-title" className="text-base font-semibold text-slate-100">
                Pre-Trade Margin &amp; Risk Preview
              </h2>
              <p className="text-xs text-slate-400">
                NAV {formatCurrency(account.nav)} · Free Margin{' '}
                <span className="font-mono text-emerald-400">
                  {formatCurrency(account.marginAvailable)}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trade sizing preview"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-slate-400 hover:bg-[#1E293B] hover:text-slate-100 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Pair Selector */}
          <div>
            <span className="block text-xs font-medium text-slate-300 mb-2">
              Currency Pair
            </span>
            <div className="grid grid-cols-2 gap-2">
              {PAIRS.map((p) => {
                const active = pair === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPair(p)}
                    className={`min-h-[42px] rounded-md border px-3 py-2 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-300'
                        : 'border-[#1E293B] bg-[#0B0F17] text-slate-300 hover:border-[#334155]'
                    }`}
                  >
                    {PAIR_LABELS[p]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direction Selector */}
          <div>
            <span className="block text-xs font-medium text-slate-300 mb-2">
              Order Direction
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDirection('LONG')}
                className={`min-h-[42px] flex items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                  direction === 'LONG'
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#1E293B] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                <ArrowUpRight className="h-4 w-4" />
                <span>LONG (Buy)</span>
              </button>
              <button
                type="button"
                onClick={() => setDirection('SHORT')}
                className={`min-h-[42px] flex items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                  direction === 'SHORT'
                    ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                    : 'border-[#1E293B] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                <ArrowDownRight className="h-4 w-4" />
                <span>SHORT (Sell)</span>
              </button>
            </div>
          </div>

          {/* Stop-Loss Pips & Risk % */}
          <div className="space-y-4 border-t border-[#1E293B] pt-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="preview-sl-pips" className="font-medium text-slate-300">
                  Stop-Loss Distance (Pips)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="preview-sl-pips-num"
                    type="number"
                    min={5}
                    max={200}
                    step={1}
                    value={stopLossPips}
                    onChange={(e) =>
                      setStopLossPips(Math.max(1, Math.min(300, Number(e.target.value) || 1)))
                    }
                    className="w-16 rounded border border-[#1E293B] bg-[#0B0F17] px-2 py-1 text-right font-mono text-xs tabular-nums text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                  />
                  <span className="text-xs text-slate-500">pips</span>
                </div>
              </div>
              <input
                id="preview-sl-pips"
                type="range"
                min={5}
                max={120}
                step={1}
                value={Math.min(120, stopLossPips)}
                onChange={(e) => setStopLossPips(Number(e.target.value))}
                className="w-full fx-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="preview-risk-pct" className="font-medium text-slate-300">
                  Risk Per Trade (% of NAV)
                </label>
                <span className="font-mono font-semibold tabular-nums text-slate-100">
                  {riskPercent.toFixed(2)}%
                </span>
              </div>
              <input
                id="preview-risk-pct"
                type="range"
                min={0.25}
                max={3.0}
                step={0.25}
                value={riskPercent}
                onChange={(e) => setRiskPercent(Number(e.target.value))}
                className="w-full fx-slider"
              />
            </div>
          </div>

          {/* Calculated Sizing Output Panel */}
          <div className="rounded-lg border border-[#1E293B] bg-[#0B0F17] divide-y divide-[#1E293B]">
            <div className="p-4 flex items-baseline justify-between">
              <div>
                <div className="text-xs text-slate-400">Recommended Units</div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  {preview.standardLots.toFixed(2)} std lots · Notional{' '}
                  {formatCurrency(preview.notionalUsd)}
                </div>
              </div>
              <div className="font-mono text-xl font-semibold tabular-nums text-slate-100">
                {formatUnits(preview.recommendedUnits)}
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-[#1E293B]">
              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">
                  Dollar Risk ({preview.riskPercent.toFixed(2)}%)
                </div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-rose-400">
                  -{formatCurrency(preview.dollarRisk)}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">
                  Required Margin ({preview.leverage}:1)
                </div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-100">
                  {formatCurrency(preview.requiredMargin)}
                </div>
              </div>
            </div>

            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Remaining Free Margin After Trade</span>
                <span
                  className={`font-mono text-sm font-semibold tabular-nums ${
                    preview.exceedsFreeMargin
                      ? 'text-rose-400'
                      : preview.remainingFreeMargin < account.nav * 0.25
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {formatCurrency(preview.remainingFreeMargin)}
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[#1E293B]">
                <div
                  className={`h-full transition-all duration-150 ${
                    preview.projectedMarginUsedPercent >= 75
                      ? 'bg-rose-500'
                      : preview.projectedMarginUsedPercent >= 45
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, preview.projectedMarginUsedPercent)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                <span>Projected Margin Used: {preview.projectedMarginUsedPercent.toFixed(1)}%</span>
                <span>Current: {account.marginUsedPercent.toFixed(1)}%</span>
              </div>
            </div>

            {/* Reference Price & Bracket Levels */}
            <div className="p-3.5 grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
              <div>
                <div className="font-sans text-[11px] text-slate-500">Market</div>
                <div className="text-slate-200 mt-0.5">
                  {formatPrice(preview.referencePrice, preview.pair)}
                </div>
              </div>
              <div>
                <div className="font-sans text-[11px] text-slate-500">Stop Loss</div>
                <div className="text-rose-400 mt-0.5">
                  {formatPrice(preview.stopLossPrice, preview.pair)}
                </div>
              </div>
              <div>
                <div className="font-sans text-[11px] text-slate-500">2R Target</div>
                <div className="text-emerald-400 mt-0.5">
                  {formatPrice(preview.takeProfitPrice, preview.pair)}
                </div>
              </div>
            </div>
          </div>

          {/* Cap / Margin Warnings */}
          {preview.cappedByMargin && (
            <div className="flex items-start gap-2.5 rounded-md border border-amber-500/35 bg-amber-500/8 p-3 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Position size automatically capped by available Free Margin ({preview.leverage}:1 leverage max:{' '}
                <strong className="font-mono">{formatUnits(preview.maxAllowedUnitsByMargin)} units</strong>).
              </span>
            </div>
          )}

          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-md border border-rose-500/35 bg-rose-500/8 p-3 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {account.killSwitchActive && (
            <div className="flex items-start gap-2.5 rounded-md border border-rose-500/35 bg-rose-500/8 p-3 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <span>
                Kill Switch is active. Resume execution from the top status bar before submitting new orders.
              </span>
            </div>
          )}
        </div>

        {/* Sticky Footer CTA */}
        <div className="border-t border-[#1E293B] p-4 flex items-center gap-3 bg-[#0D121C]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-md border border-[#1E293B] text-xs font-medium text-slate-300 hover:bg-[#1E293B]/60 transition-colors cursor-pointer"
          >
            Close
          </button>
          {onPlaceSimulatedOrder && (
            <button
              type="button"
              onClick={handleSubmitOrder}
              disabled={!canPlaceOrder}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:bg-[#131B2B] disabled:text-slate-500 disabled:border disabled:border-[#1E293B] text-xs font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {submittedNotice ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Order Placed</span>
                </>
              ) : submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Submitting Ticket...</span>
                </>
              ) : (
                <span>
                  Submit {direction} {PAIR_LABELS[pair]} ({formatUnits(preview.recommendedUnits)} u)
                </span>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
