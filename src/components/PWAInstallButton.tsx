import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <div className="text-xs text-emerald-400 font-medium">
          Installed — Running in standalone application mode
        </div>
      );
    }
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center justify-center gap-2 rounded-md border border-[#1E293B] bg-[#131B2B] text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-500 ${
          variant === 'sidebar'
            ? 'w-full px-3 py-2 text-xs font-medium min-h-[40px]'
            : 'px-4 py-2.5 text-sm font-medium min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>Install Terminal App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center gap-2 rounded-md border border-[#1E293B] bg-[#131B2B] text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-500 ${
            variant === 'sidebar'
              ? 'w-full px-3 py-2 text-xs font-medium min-h-[40px]'
              : 'px-4 py-2.5 text-sm font-medium min-h-[44px]'
          }`}
        >
          <Share className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-lg border border-[#1E293B] bg-[#0F1623] p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 id="ios-install-title" className="text-base font-semibold text-slate-100">
                  Install Meridian FX on iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#1E293B]/60 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2.5 text-sm text-slate-300 list-decimal list-inside">
                <li>
                  Tap the <strong className="text-slate-100">Share</strong> button in the Safari toolbar.
                </li>
                <li>
                  Scroll down and select <strong className="text-slate-100">Add to Home Screen</strong>.
                </li>
                <li>
                  Confirm <strong className="text-slate-100">Add</strong> to launch Meridian FX full-screen.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-md bg-emerald-600 hover:bg-emerald-500 text-sm font-medium text-white transition-colors cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (variant === 'settings') {
    return (
      <div className="text-xs text-slate-400">
        Install prompt activates automatically in supported browsers (Chrome, Edge, Safari iOS).
      </div>
    );
  }

  return null;
};
