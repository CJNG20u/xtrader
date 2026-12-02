import React from 'react';
import { Activity, Bot, FlaskConical, SlidersHorizontal } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export type TerminalTab = 'dashboard' | 'backtest' | 'bots' | 'settings';

interface NavigationProps {
  activeTab: TerminalTab;
  onSelectTab: (tab: TerminalTab) => void;
  activeBotsCount: number;
  openPositionsCount: number;
  environment: 'practice' | 'live';
}

const NAV_ITEMS: Array<{
  id: TerminalTab;
  label: string;
  mobileLabel: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'dashboard',
    label: 'Live Monitor',
    mobileLabel: 'Monitor',
    description: 'Equity, positions & audit log',
    icon: Activity,
  },
  {
    id: 'backtest',
    label: 'Backtest Lab',
    mobileLabel: 'Backtest',
    description: 'Walk-forward & sweep optimizer',
    icon: FlaskConical,
  },
  {
    id: 'bots',
    label: 'Bots & Risk',
    mobileLabel: 'Bots',
    description: 'Deployment & guardrails',
    icon: Bot,
  },
  {
    id: 'settings',
    label: 'Broker & API',
    mobileLabel: 'Broker',
    description: 'OANDA v20 configuration',
    icon: SlidersHorizontal,
  },
];

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onSelectTab,
  activeBotsCount,
  openPositionsCount,
  environment,
}) => {
  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:w-60 z-40 border-r border-[#1E293B] bg-[#0D121C]">
        {/* Brand Wordmark */}
        <div className="flex h-14 items-center gap-2.5 border-b border-[#1E293B] px-5">
          <svg
            viewBox="0 0 32 32"
            fill="none"
            className="h-6 w-6 shrink-0"
            aria-hidden="true"
          >
            <rect width="32" height="32" rx="6" fill="#0B0F17" stroke="#1E293B" strokeWidth="1.5" />
            <path
              d="M7 22L12.5 16L17 18.8L25 10"
              stroke="#10B981"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M20.5 10H25V14.5"
              stroke="#10B981"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">
            Meridian FX
          </span>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Primary terminal navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const counter =
              item.id === 'dashboard'
                ? openPositionsCount
                : item.id === 'bots'
                ? activeBotsCount
                : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-md px-3 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500 ${
                  isActive
                    ? 'bg-[#162032] text-slate-50 border border-[#263449]'
                    : 'text-slate-400 hover:bg-[#131B29] hover:text-slate-200 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-emerald-400' : 'text-slate-500'
                    }`}
                  />
                  <span className="text-sm font-medium truncate whitespace-nowrap">
                    {item.label}
                  </span>
                </div>
                {counter !== null && (
                  <span className="font-mono text-xs tabular-nums text-slate-400">
                    {counter}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Environment Context + PWA Install */}
        <div className="border-t border-[#1E293B] p-4 space-y-3">
          <div className="text-xs text-slate-400 space-y-1">
            <div className="flex items-center justify-between">
              <span>Broker Feed</span>
              <span className="font-mono text-slate-200">OANDA v20</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Routing</span>
              <span
                className={`font-mono ${
                  environment === 'live' ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {environment === 'live' ? 'fxTrade Live' : 'fxPractice'}
              </span>
            </div>
          </div>

          <PWAInstallButton variant="sidebar" />
        </div>
      </aside>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile terminal navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#1E293B] bg-[#0D121C]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
                  isActive ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[11px] font-medium tracking-tight leading-none">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
