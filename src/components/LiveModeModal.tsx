import React, { useState } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';

interface LiveModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmLive: () => Promise<void>;
  isSwitching: boolean;
}

export const LiveModeModal: React.FC<LiveModeModalProps> = ({
  isOpen,
  onClose,
  onConfirmLive,
  isSwitching,
}) => {
  const [acknowledged, setAcknowledged] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  if (!isOpen) return null;

  const canConfirm = acknowledged && confirmText.trim().toUpperCase() === 'LIVE' && !isSwitching;

  const handleConfirm = async () => {
    if (!canConfirm) return;
    await onConfirmLive();
    setAcknowledged(false);
    setConfirmText('');
  };

  const handleCancel = () => {
    setAcknowledged(false);
    setConfirmText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-mode-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border border-rose-500/40 bg-[#0F1623] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 id="live-mode-modal-title" className="text-base font-semibold text-slate-100">
                Switch to Live Real Money
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                OANDA fxTrade Production Execution
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Cancel switch to live mode"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-slate-400 hover:bg-[#1E293B] hover:text-slate-100 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-md border border-amber-500/25 bg-amber-500/5 p-3.5 text-xs leading-relaxed text-amber-200/90">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <p>
              Switching to <strong className="text-amber-200">LIVE REAL MONEY</strong> routes all active bots and manual order closures to your funded OANDA fxTrade account (<span className="font-mono tabular-nums">001-004-91044718-002</span>). Capital is at immediate risk.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#334155] bg-[#0B0F17] accent-rose-500 cursor-pointer"
            />
            <span className="text-xs text-slate-300 leading-relaxed">
              I have verified my Risk Guardrails, Daily Max Drawdown cutoff, and active bot allocations for live execution.
            </span>
          </label>

          <div>
            <label
              htmlFor="confirm-live-input"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Type <span className="font-mono font-semibold text-rose-400">LIVE</span> to authorize production routing
            </label>
            <input
              id="confirm-live-input"
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="LIVE"
              autoComplete="off"
              className="w-full min-h-[44px] rounded-md border border-[#1E293B] bg-[#0B0F17] px-3 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:border-rose-500/70 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleCancel}
            className="min-h-[44px] px-4 py-2 rounded-md border border-[#1E293B] bg-transparent text-xs font-medium text-slate-300 hover:bg-[#1E293B]/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            Stay in Practice
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm}
            className={`min-h-[44px] px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              canConfirm
                ? 'bg-rose-600 hover:bg-rose-500 text-white cursor-pointer'
                : 'bg-rose-950/50 text-rose-400/50 border border-rose-900/40 cursor-not-allowed'
            }`}
          >
            {isSwitching ? 'Connecting Live...' : 'Confirm Live Mode'}
          </button>
        </div>
      </div>
    </div>
  );
};
