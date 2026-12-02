import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  closePosition,
  fetchAccountSummary,
  fetchBots,
  fetchBrokerConfig,
  fetchEquityHistory,
  fetchOpenPositions,
  fetchRiskGuardrails,
  fetchTradeLogs,
  fetchUpcomingNewsEvents,
  placeSimulatedOrder,
  resetPracticeBalance,
  restoreSamplePositions,
  runBacktest,
  saveBacktestAsBot,
  saveBrokerConfig,
  subscribeMarketTicks,
  switchTradingEnvironment,
  toggleBotDeployment,
  toggleKillSwitch,
  updateRiskGuardrails,
  updateVirtualBankrollCap,
  type AccountSummary,
  type BacktestRequest,
  type BacktestResult,
  type BotConfig,
  type BrokerConfig,
  type ChartTimeRange,
  type CurrencyPair,
  type EconomicEvent,
  type EquityCurvePoint,
  type OrderSizingRequest,
  type Position,
  type RiskGuardrails,
  type TradeLog,
} from './services/api';
import { LiveModeModal } from './components/LiveModeModal';
import { Navigation, type TerminalTab } from './components/Navigation';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OrderSizingModal } from './components/OrderSizingModal';
import { TopStatusBar } from './components/TopStatusBar';
import { BacktestLabView } from './views/BacktestLabView';
import { BotsRiskView } from './views/BotsRiskView';
import { DashboardView } from './views/DashboardView';
import { SettingsBrokerView } from './views/SettingsBrokerView';
import { formatCurrency } from './utils/format';

const DEFAULT_BACKTEST_REQUEST: BacktestRequest = {
  pair: 'EUR_USD',
  timeframe: 'H1',
  startDate: '2025-01-01',
  endDate: '2026-11-30',
  sessionFilter: 'LONDON_NY_OVERLAP',
  strategy: 'SESSION_BREAKOUT',
  stopLossAtrMultiplier: 1.5,
  takeProfitAtrMultiplier: 2.8,
  riskPercentPerTrade: 1.0,
  simulatedSpreadPips: 0.8,
  inSampleSplitPercent: 70,
  startingBankroll: 100000,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TerminalTab>('dashboard');
  const [isInitializing, setIsInitializing] = useState(true);

  // Core Terminal State
  const [account, setAccount] = useState<AccountSummary | null>(null);
  const [chartRange, setChartRange] = useState<ChartTimeRange>('1M');
  const [equityHistory, setEquityHistory] = useState<EquityCurvePoint[]>([]);
  const [isLoadingChart, setIsLoadingChart] = useState(false);
  const [positions, setPositions] = useState<Position[]>([]);
  const [tradeLogs, setTradeLogs] = useState<TradeLog[]>([]);

  // Backtest Lab State
  const [backtestRequest, setBacktestRequest] = useState<BacktestRequest>(
    DEFAULT_BACKTEST_REQUEST
  );
  const [backtestResult, setBacktestResult] = useState<BacktestResult | null>(null);
  const [isRunningBacktest, setIsRunningBacktest] = useState(false);

  // Bots & Risk State
  const [bots, setBots] = useState<BotConfig[]>([]);
  const [guardrails, setGuardrails] = useState<RiskGuardrails | null>(null);
  const [upcomingNews, setUpcomingNews] = useState<EconomicEvent[]>([]);

  // Broker, Bankroll Simulator & Modals
  const [brokerConfig, setBrokerConfig] = useState<BrokerConfig | null>(null);
  const [showLiveModal, setShowLiveModal] = useState(false);
  const [isSwitchingEnv, setIsSwitchingEnv] = useState(false);
  const [isUpdatingKillSwitch, setIsUpdatingKillSwitch] = useState(false);
  const [isUpdatingBankroll, setIsUpdatingBankroll] = useState(false);
  const [isResettingBalance, setIsResettingBalance] = useState(false);

  // Pre-Trade Margin & Risk Check Preview Drawer
  const [orderSizingOpen, setOrderSizingOpen] = useState(false);
  const [orderSizingPair, setOrderSizingPair] = useState<CurrencyPair>('EUR_USD');

  // Confirmation Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Initial bootstrap load
  useEffect(() => {
    let mounted = true;

    async function loadInitialState() {
      try {
        const [
          acct,
          history,
          pos,
          logs,
          botList,
          risk,
          news,
          broker,
          initialBacktest,
        ] = await Promise.all([
          fetchAccountSummary(),
          fetchEquityHistory('1M'),
          fetchOpenPositions(),
          fetchTradeLogs(),
          fetchBots(),
          fetchRiskGuardrails(),
          fetchUpcomingNewsEvents(),
          fetchBrokerConfig(),
          runBacktest(DEFAULT_BACKTEST_REQUEST),
        ]);

        if (!mounted) return;
        setAccount(acct);
        setEquityHistory(history);
        setPositions(pos);
        setTradeLogs(logs);
        setBots(botList);
        setGuardrails(risk);
        setUpcomingNews(news);
        setBrokerConfig(broker);
        setBacktestResult(initialBacktest);
      } finally {
        if (mounted) setIsInitializing(false);
      }
    }

    loadInitialState();

    return () => {
      mounted = false;
    };
  }, []);

  // Simulated streaming price ticks
  useEffect(() => {
    const unsubscribe = subscribeMarketTicks(({ positions: nextPos, account: nextAcct }) => {
      setPositions(nextPos);
      setAccount(nextAcct);
    });
    return unsubscribe;
  }, []);

  const handleOpenOrderSizing = useCallback((pair?: CurrencyPair) => {
    setOrderSizingPair(pair ?? 'EUR_USD');
    setOrderSizingOpen(true);
  }, []);

  const handleChangeChartRange = useCallback(async (range: ChartTimeRange) => {
    setChartRange(range);
    setIsLoadingChart(true);
    try {
      const data = await fetchEquityHistory(range);
      setEquityHistory(data);
    } finally {
      setIsLoadingChart(false);
    }
  }, []);

  const handleRequestEnvToggle = useCallback(async () => {
    if (!account) return;
    if (account.environment === 'practice') {
      setShowLiveModal(true);
    } else {
      setIsSwitchingEnv(true);
      try {
        const {
          account: nextAcct,
          brokerConfig: nextBroker,
          positions: nextPos,
        } = await switchTradingEnvironment('practice');
        setAccount(nextAcct);
        setBrokerConfig(nextBroker);
        setPositions(nextPos);
        const history = await fetchEquityHistory(chartRange);
        setEquityHistory(history);
      } finally {
        setIsSwitchingEnv(false);
      }
    }
  }, [account, chartRange]);

  const handleConfirmLive = useCallback(async () => {
    setIsSwitchingEnv(true);
    try {
      const {
        account: nextAcct,
        brokerConfig: nextBroker,
        positions: nextPos,
      } = await switchTradingEnvironment('live');
      setAccount(nextAcct);
      setBrokerConfig(nextBroker);
      setPositions(nextPos);
      const history = await fetchEquityHistory(chartRange);
      setEquityHistory(history);
      setShowLiveModal(false);
    } finally {
      setIsSwitchingEnv(false);
    }
  }, [chartRange]);

  const handleToggleKillSwitch = useCallback(async () => {
    if (!account) return;
    setIsUpdatingKillSwitch(true);
    try {
      const { account: nextAcct, bots: nextBots } = await toggleKillSwitch(
        !account.killSwitchActive
      );
      setAccount(nextAcct);
      setBots(nextBots);
    } finally {
      setIsUpdatingKillSwitch(false);
    }
  }, [account]);

  const handleClosePosition = useCallback(
    async (positionId: string) => {
      try {
        const { closedLog, positions: nextPos, account: nextAcct } =
          await closePosition(positionId);
        setPositions(nextPos);
        setAccount(nextAcct);
        setTradeLogs((prev) => [closedLog, ...prev]);
      } catch (error) {
        showToast(
          `Close rejected: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    },
    [showToast]
  );

  const handleRestorePositions = useCallback(async () => {
    const { positions: nextPos, account: nextAcct } = await restoreSamplePositions();
    setPositions(nextPos);
    setAccount(nextAcct);
  }, []);

  const handlePlaceSimulatedOrder = useCallback(
    async (req: OrderSizingRequest) => {
      try {
        const { position, positions: nextPos, account: nextAcct } =
          await placeSimulatedOrder(req);
        setPositions(nextPos);
        setAccount(nextAcct);
        showToast(
          `Submitted ${position.direction} ${position.displayPair} (${position.units.toLocaleString()} units).`
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        showToast(`Order rejected: ${message}`);
        throw error;
      }
    },
    [showToast]
  );

  const handleUpdateVirtualBankroll = useCallback(
    async (amount: number) => {
      setIsUpdatingBankroll(true);
      try {
        const { account: nextAcct, positions: nextPos } =
          await updateVirtualBankrollCap(amount);
        setAccount(nextAcct);
        setPositions(nextPos);

        const updatedBtReq: BacktestRequest = {
          ...backtestRequest,
          startingBankroll: nextAcct.virtualBankrollCap,
        };
        setBacktestRequest(updatedBtReq);

        const [history, btResult] = await Promise.all([
          fetchEquityHistory(chartRange),
          runBacktest(updatedBtReq),
        ]);
        setEquityHistory(history);
        setBacktestResult(btResult);
        showToast(
          `Simulated bankroll cap set to ${formatCurrency(nextAcct.virtualBankrollCap)}. Position sizing and backtest recalculated.`
        );
      } finally {
        setIsUpdatingBankroll(false);
      }
    },
    [backtestRequest, chartRange, showToast]
  );

  const handleResetPracticeBalance = useCallback(async () => {
    setIsResettingBalance(true);
    try {
      const { account: nextAcct, positions: nextPos } = await resetPracticeBalance();
      setAccount(nextAcct);
      setPositions(nextPos);
      const history = await fetchEquityHistory(chartRange);
      setEquityHistory(history);
      showToast(
        `Virtual balance reset to ${formatCurrency(nextAcct.virtualBankrollCap)} with $0.00 session P&L.`
      );
    } finally {
      setIsResettingBalance(false);
    }
  }, [chartRange, showToast]);

  const handleRunBacktest = useCallback(async (req: BacktestRequest) => {
    setIsRunningBacktest(true);
    try {
      const res = await runBacktest(req);
      setBacktestResult(res);
    } finally {
      setIsRunningBacktest(false);
    }
  }, []);

  const handleSaveBacktestAsBot = useCallback(async (res: BacktestResult) => {
    const { bots: nextBots } = await saveBacktestAsBot(res);
    setBots(nextBots);
    const nextAcct = await fetchAccountSummary();
    setAccount(nextAcct);
  }, []);

  const handleToggleBot = useCallback(async (botId: string, deploy: boolean) => {
    const { bots: nextBots, account: nextAcct } = await toggleBotDeployment(
      botId,
      deploy
    );
    setBots(nextBots);
    setAccount(nextAcct);
  }, []);

  const handleSaveGuardrails = useCallback(async (next: RiskGuardrails) => {
    const { guardrails: saved, account: nextAcct } = await updateRiskGuardrails(next);
    setGuardrails(saved);
    setAccount(nextAcct);
  }, []);

  const handleSaveBrokerConfig = useCallback(
    async (next: BrokerConfig) => {
      const { brokerConfig: savedBroker, account: nextAcct } =
        await saveBrokerConfig(next);
      setBrokerConfig(savedBroker);
      setAccount(nextAcct);
      const history = await fetchEquityHistory(chartRange);
      setEquityHistory(history);
    },
    [chartRange]
  );

  if (isInitializing || !account || !guardrails || !brokerConfig) {
    return (
      <div className="min-h-screen bg-[#0B0F17] flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-3 text-center">
          <div className="mx-auto h-8 w-8 rounded-md border border-[#1E293B] bg-[#0F1623] flex items-center justify-center">
            <div className="h-3.5 w-3.5 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          </div>
          <div className="font-display text-sm font-semibold text-slate-200">
            Initializing Meridian FX Terminal
          </div>
          <div className="text-xs text-slate-500">
            Loading OANDA account state &amp; walk-forward engine...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      {/* Desktop Sidebar & Mobile Bottom Tab Bar */}
      <Navigation
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeBotsCount={account.activeBotsCount}
        openPositionsCount={positions.length}
        environment={account.environment}
      />

      {/* Main Terminal Viewport */}
      <div className="lg:pl-60 flex flex-col min-h-screen">
        <TopStatusBar
          account={account}
          onRequestEnvToggle={handleRequestEnvToggle}
          onToggleKillSwitch={handleToggleKillSwitch}
          isUpdatingKillSwitch={isUpdatingKillSwitch}
        />

        <main className="flex-1 px-3.5 sm:px-5 lg:px-6 pt-5 pb-20 lg:pb-8 max-w-[1600px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              account={account}
              equityHistory={equityHistory}
              chartRange={chartRange}
              onChangeChartRange={handleChangeChartRange}
              isLoadingChart={isLoadingChart}
              positions={positions}
              onClosePosition={handleClosePosition}
              onRestorePositions={handleRestorePositions}
              onOpenOrderSizing={handleOpenOrderSizing}
              tradeLogs={tradeLogs}
            />
          )}

          {activeTab === 'backtest' && (
            <BacktestLabView
              account={account}
              request={backtestRequest}
              result={backtestResult}
              isRunning={isRunningBacktest}
              isUpdatingBankroll={isUpdatingBankroll}
              isResettingBalance={isResettingBalance}
              onChangeRequest={setBacktestRequest}
              onRunBacktest={handleRunBacktest}
              onSaveAsBot={handleSaveBacktestAsBot}
              onUpdateBankroll={handleUpdateVirtualBankroll}
              onResetBalance={handleResetPracticeBalance}
              onOpenOrderSizing={handleOpenOrderSizing}
            />
          )}

          {activeTab === 'bots' && (
            <BotsRiskView
              bots={bots}
              killSwitchActive={account.killSwitchActive}
              guardrails={guardrails}
              upcomingNews={upcomingNews}
              onToggleBot={handleToggleBot}
              onSaveGuardrails={handleSaveGuardrails}
              onOpenOrderSizing={handleOpenOrderSizing}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsBrokerView
              account={account}
              brokerConfig={brokerConfig}
              isUpdatingBankroll={isUpdatingBankroll}
              isResettingBalance={isResettingBalance}
              onSaveBrokerConfig={handleSaveBrokerConfig}
              onRequestLiveSwitch={() => setShowLiveModal(true)}
              onUpdateBankroll={handleUpdateVirtualBankroll}
              onResetBalance={handleResetPracticeBalance}
            />
          )}
        </main>
      </div>

      {/* Live Real Money Safety Confirmation Modal */}
      <LiveModeModal
        isOpen={showLiveModal}
        onClose={() => setShowLiveModal(false)}
        onConfirmLive={handleConfirmLive}
        isSwitching={isSwitchingEnv}
      />

      {/* Pre-Trade Margin & Risk Check Preview Drawer */}
      <OrderSizingModal
        isOpen={orderSizingOpen}
        initialPair={orderSizingPair}
        account={account}
        onClose={() => setOrderSizingOpen(false)}
        onPlaceSimulatedOrder={handlePlaceSimulatedOrder}
      />

      {/* Confirmation Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 lg:bottom-5 right-4 z-50 max-w-md flex items-start gap-2.5 rounded-md border border-emerald-500/40 bg-[#0D1A16] px-4 py-3 text-xs text-emerald-100 shadow-2xl"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
            className="ml-1 text-emerald-300/70 hover:text-emerald-100 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* PWA Offline Indicator */}
      <OfflineIndicator />
    </div>
  );
}
