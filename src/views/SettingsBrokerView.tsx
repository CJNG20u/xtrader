import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import {
  testOandaConnection,
  type AccountSummary,
  type BrokerConfig,
  type ConnectionTestResult,
  type TradingEnvironment,
} from '../services/api';
import { BankrollSimulatorCard } from '../components/BankrollSimulatorCard';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface SettingsBrokerViewProps {
  account: AccountSummary;
  brokerConfig: BrokerConfig;
  isUpdatingBankroll: boolean;
  isResettingBalance: boolean;
  onSaveBrokerConfig: (next: BrokerConfig) => Promise<void>;
  onRequestLiveSwitch: () => void;
  onUpdateBankroll: (amount: number) => Promise<void>;
  onResetBalance: () => Promise<void>;
}

export const SettingsBrokerView: React.FC<SettingsBrokerViewProps> = ({
  account,
  brokerConfig,
  isUpdatingBankroll,
  isResettingBalance,
  onSaveBrokerConfig,
  onRequestLiveSwitch,
  onUpdateBankroll,
  onResetBalance,
}) => {
  const [draft, setDraft] = useState<BrokerConfig>(brokerConfig);
  const [showToken, setShowToken] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    setDraft(brokerConfig);
  }, [brokerConfig]);

  const restEndpoint =
    draft.oandaEnv === 'live'
      ? 'https://api-fxtrade.oanda.com/v3'
      : 'https://api-fxpractice.oanda.com/v3';
  const streamEndpoint =
    draft.oandaEnv === 'live'
      ? 'https://stream-fxtrade.oanda.com/v3'
      : 'https://stream-fxpractice.oanda.com/v3';

  const handleEnvSelect = (env: TradingEnvironment) => {
    if (env === 'live' && brokerConfig.oandaEnv !== 'live') {
      onRequestLiveSwitch();
      return;
    }
    setDraft({
      ...draft,
      oandaEnv: env,
      restEndpoint:
        env === 'live'
          ? 'https://api-fxtrade.oanda.com/v3'
          : 'https://api-fxpractice.oanda.com/v3',
      streamEndpoint:
        env === 'live'
          ? 'https://stream-fxtrade.oanda.com/v3'
          : 'https://stream-fxpractice.oanda.com/v3',
    });
    setTestResult(null);
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await testOandaConnection({
        ...draft,
        restEndpoint,
        streamEndpoint,
      });
      setTestResult(res);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveMessage(null);
    try {
      await onSaveBrokerConfig({
        ...draft,
        restEndpoint,
        streamEndpoint,
      });
      setSaveMessage('Broker configuration saved.');
      window.setTimeout(() => setSaveMessage(null), 3500);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-100">
          Settings &amp; Broker Connection
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
          Configure OANDA v20 REST and streaming credentials, verify latency, and manage terminal installation
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* OANDA v20 Broker Form */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-8 rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 sm:p-6 space-y-5"
        >
          <div className="border-b border-[#1E293B] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                OANDA v20 API Credentials
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Isolated via <span className="font-mono text-slate-300">src/services/api.ts</span> for backend proxy wiring
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                draft.oandaEnv === 'live' ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {draft.oandaEnv === 'live' ? (
                <ShieldCheck className="h-4 w-4" />
              ) : (
                <ShieldAlert className="h-4 w-4" />
              )}
              <span>{draft.oandaEnv === 'live' ? 'fxTrade Live' : 'fxPractice Demo'}</span>
            </span>
          </div>

          {/* OANDA_ENV Selector */}
          <div>
            <span className="block text-xs font-medium text-slate-300 mb-2">
              <span className="font-mono text-slate-200">OANDA_ENV</span> — Execution Environment
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleEnvSelect('practice')}
                className={`min-h-[56px] rounded-md border p-3.5 text-left transition-colors cursor-pointer ${
                  draft.oandaEnv === 'practice'
                    ? 'border-amber-500/60 bg-amber-500/10'
                    : 'border-[#1E293B] bg-[#0B0F17] hover:border-[#334155]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-semibold text-amber-300">
                    practice
                  </span>
                  {draft.oandaEnv === 'practice' && (
                    <span className="text-[11px] font-medium text-amber-400">Selected</span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  Simulated paper funds via api-fxpractice.oanda.com
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleEnvSelect('live')}
                className={`min-h-[56px] rounded-md border p-3.5 text-left transition-colors cursor-pointer ${
                  draft.oandaEnv === 'live'
                    ? 'border-emerald-500/60 bg-emerald-500/10'
                    : 'border-[#1E293B] bg-[#0B0F17] hover:border-[#334155]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-semibold text-emerald-300">
                    live
                  </span>
                  {draft.oandaEnv === 'live' && (
                    <span className="text-[11px] font-medium text-emerald-400">Selected</span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  Real capital execution via api-fxtrade.oanda.com
                </div>
              </button>
            </div>
          </div>

          {/* OANDA_ACCOUNT_ID */}
          <div>
            <label
              htmlFor="oanda-account-id"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              <span className="font-mono text-slate-200">OANDA_ACCOUNT_ID</span>
            </label>
            <input
              id="oanda-account-id"
              type="text"
              value={draft.oandaAccountId}
              onChange={(e) => setDraft({ ...draft, oandaAccountId: e.target.value })}
              placeholder="101-004-28491032-001"
              className="w-full min-h-[44px] rounded-md border border-[#1E293B] bg-[#0B0F17] px-3.5 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:border-emerald-500/70 focus:outline-none"
            />
          </div>

          {/* Masked OANDA_ACCESS_TOKEN */}
          <div>
            <label
              htmlFor="oanda-access-token"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              <span className="font-mono text-slate-200">OANDA_ACCESS_TOKEN</span>
            </label>
            <div className="relative">
              <input
                id="oanda-access-token"
                type={showToken ? 'text' : 'password'}
                value={draft.oandaAccessToken}
                onChange={(e) => setDraft({ ...draft, oandaAccessToken: e.target.value })}
                placeholder="Enter personal access token"
                autoComplete="off"
                className="w-full min-h-[44px] rounded-md border border-[#1E293B] bg-[#0B0F17] pl-3.5 pr-12 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:border-emerald-500/70 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                aria-label={showToken ? 'Hide access token' : 'Reveal access token'}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              In production, transmit credentials strictly to your authenticated backend runner via HTTPS — never persist raw live tokens in browser storage.
            </p>
          </div>

          {/* Resolved Endpoints */}
          <div className="rounded-md border border-[#1E293B] bg-[#0B0F17] p-3.5 space-y-2 text-xs font-mono">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="font-sans text-slate-400">REST Endpoint</span>
              <span className="text-slate-200 break-all">{restEndpoint}</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pt-2 border-t border-[#1E293B]/70">
              <span className="font-sans text-slate-400">Pricing Stream</span>
              <span className="text-slate-200 break-all">{streamEndpoint}</span>
            </div>
          </div>

          {/* Connection Test Output */}
          {testResult && (
            <div
              role="status"
              className={`rounded-md border p-3.5 text-xs ${
                testResult.connected
                  ? 'border-emerald-500/35 bg-emerald-500/8 text-emerald-200'
                  : 'border-rose-500/35 bg-rose-500/8 text-rose-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {testResult.connected ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-medium">{testResult.message}</div>
                    <div className="mt-1 font-mono text-[11px] opacity-80">
                      Endpoint: {testResult.endpoint} · UTC {testResult.serverTimeUtc.slice(11, 19)}
                    </div>
                  </div>
                </div>
                <div className="font-mono font-semibold tabular-nums whitespace-nowrap shrink-0">
                  {testResult.latencyMs} ms
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#1E293B]">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={isTesting}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border border-[#1E293B] bg-[#131B2B] px-4 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/50 hover:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {isTesting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                  <span>Testing Handshake...</span>
                </>
              ) : (
                <>
                  <PlugZap className="h-4 w-4 text-emerald-400" />
                  <span>Test Connection</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-3 justify-end">
              {saveMessage && (
                <span className="text-xs font-medium text-emerald-400">
                  {saveMessage}
                </span>
              )}
              <button
                type="submit"
                disabled={isSaving}
                className="min-h-[44px] px-5 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {isSaving ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </div>
        </form>

        {/* Right Side: Virtual Bankroll Simulator, PWA & Integration Reference */}
        <div className="xl:col-span-4 space-y-5">
          <BankrollSimulatorCard
            currentBankroll={account.virtualBankrollCap}
            environment={account.environment}
            onUpdateBankroll={onUpdateBankroll}
            onResetBalance={onResetBalance}
            isUpdating={isUpdatingBankroll}
            isResetting={isResettingBalance}
          />

          <section className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2 border-b border-[#1E293B] pb-3">
              <Smartphone className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Progressive Web App
              </h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Install Meridian FX directly to your mobile home screen or desktop dock for standalone execution without browser chrome and offline asset caching.
            </p>
            <div className="pt-1">
              <PWAInstallButton variant="settings" />
            </div>
          </section>

          <section className="rounded-lg border border-[#1E293B] bg-[#0F1623] p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-100 border-b border-[#1E293B] pb-3">
              Backend Adapter Contract
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Every API request in this terminal is isolated inside{' '}
              <span className="font-mono text-slate-200">src/services/api.ts</span> with strict TypeScript contracts:
            </p>
            <ul className="space-y-1.5 text-xs font-mono text-slate-300">
              <li>· AccountSummary &amp; EquityCurvePoint</li>
              <li>· Position &amp; TradeLog</li>
              <li>· BacktestRequest &amp; BacktestResult</li>
              <li>· BotConfig &amp; RiskGuardrails</li>
              <li>· BrokerConfig &amp; ConnectionTestResult</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
