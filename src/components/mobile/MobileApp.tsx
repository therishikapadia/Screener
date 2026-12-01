'use client';

/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  biometricAuthenticate,
  biometricAvailable,
  isAppLockEnabled,
  setAppLockEnabled,
  useNativeBackButton,
} from '../../lib/native';
import type { AdjustedTx, MarketData } from '../../lib/portfolio-math';
import { usePortfolioAnalytics } from './usePortfolioAnalytics';
import { PortfolioPerformance } from './PortfolioPerformance';
import { signalFor, type SignalRow, type SignalsResponse } from '../../lib/signals/present';
import { HowSignalsWorkSheet, SignalStockSheet, SignalsPage } from './MobileSignals';
import type { Allocations, Anomaly, HealthScore, Holding, MobileTab, Portfolios, PriceAlert, Totals } from './types';
import { MobileHeader } from './MobileHeader';
import { MobileHeroSummary } from './MobileHeroSummary';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileHoldingsView } from './MobileHoldingsView';
import { HoldingDetailSheet } from './HoldingDetailSheet';
import { MobileChartsView } from './MobileChartsView';
import { AlertFormSheet, FairValueSheet, MobileAlertsView } from './MobileAlertsView';
import { MobileMoreView, type MorePage } from './MobileMoreView';
import { AccountSheet, ImportSheet, PortfolioSheet, QuickActionsSheet, TransactionSheet } from './MobileSheets';
import { MobileStockSearch } from './MobileStockSearch';

type SheetId = null | 'QUICK' | 'SEARCH' | 'TXN' | 'IMPORT' | 'PORTFOLIOS' | 'ACCOUNT' | 'ALERT' | 'FAIR_VALUE';

type Setter<T> = (v: T) => void;

export interface MobileAppProps {
  username: string;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  onLogout: () => void;

  portfolios: Portfolios;
  selectedPortfolio: string;
  setSelectedPortfolio: Setter<string>;
  onCreatePortfolio: (name: string) => Promise<void>;
  onDeletePortfolio: (name: string) => void;

  holdings: Holding[];
  watchItems: Holding[];
  watchlist: string[];
  onToggleWatch: (ticker: string) => void;
  scopeTx: AdjustedTx[];
  allPortfoliosHoldingsTickers: string[];
  marketData: MarketData;
  benchmarkCloses: [string, number][];
  marketLoading: boolean;
  signals: SignalsResponse | null;
  signalsLoading: boolean;
  onRefreshSignals: () => void;
  totals: Totals;
  loading: boolean;
  lastUpdated: Date | null;
  onRefresh: () => Promise<void> | void;
  sortBy: string | null;
  sortOrder: 'asc' | 'desc';
  setSort: (key: string, order: 'asc' | 'desc') => void;
  onCopyAll: () => void;
  copiedAll: boolean;
  onCopySingle: (h: Holding) => void;
  copiedTicker: string | null;
  onQuickAdd: (data: { portfolio: string; ticker: string; type: 'BUY' | 'SELL'; quantity: number; price: number; date: string }) => Promise<void>;

  chart: {
    ticker: string;
    setTicker: Setter<string>;
    range: string;
    setRange: Setter<string>;
    data: any[];
    loading: boolean;
  };

  anomalies: Anomaly[];
  alerts: PriceAlert[];
  alertForm: {
    ticker: string;
    setTicker: Setter<string>;
    price: string;
    setPrice: Setter<string>;
    condition: 'ABOVE' | 'BELOW';
    setCondition: Setter<'ABOVE' | 'BELOW'>;
    submit: (e: React.FormEvent) => Promise<boolean>;
  };
  onDeleteAlert: (id: string) => void;
  fairValueForm: {
    ticker: string;
    setTicker: Setter<string>;
    value: string;
    setValue: Setter<string>;
    submit: (e: React.FormEvent) => Promise<boolean>;
  };
  onRunAlertCheck: () => void;

  txnForm: {
    targetPortfolio: string;
    setTargetPortfolio: Setter<string>;
    ticker: string;
    setTicker: Setter<string>;
    type: 'BUY' | 'SELL';
    setType: Setter<'BUY' | 'SELL'>;
    qty: string;
    setQty: Setter<string>;
    price: string;
    setPrice: Setter<string>;
    date: string;
    setDate: Setter<string>;
    submit: (e: React.FormEvent) => Promise<boolean>;
  };
  onDeleteTransaction: (id: string) => void;

  importForm: {
    text: string;
    setText: Setter<string>;
    error: string | null;
    submit: (e: React.FormEvent) => Promise<boolean>;
  };

  health: HealthScore;
  allocations: Allocations;
  insiderDeals: any[];
  emailLogs: any[];
  email: React.ComponentProps<typeof MobileMoreView>['email'];
}

export function MobileApp(p: MobileAppProps) {
  const [tab, setTab] = useState<MobileTab>('HOLDINGS');
  const [sheet, setSheet] = useState<SheetId>(null);
  const [detailTicker, setDetailTicker] = useState<string | null>(null);
  const [morePage, setMorePage] = useState<MorePage>('ROOT');
  const [filter, setFilter] = useState('');
  const [holdingsView, setHoldingsView] = useState<'HOLDINGS' | 'WATCH'>('HOLDINGS');
  const [showPortfolioChart, setShowPortfolioChart] = useState(true);
  const [signalSheet, setSignalSheet] = useState<SignalRow | null>(null);
  const [howSignals, setHowSignals] = useState(false);
  const signalOf = (ticker: string) => signalFor(p.signals, ticker);
  const heldSet = useMemo(() => new Set(p.holdings.filter((h) => h.quantity > 0).map((h) => h.ticker)), [p.holdings]);

  const analytics = usePortfolioAnalytics(p.scopeTx, p.marketData, p.benchmarkCloses, p.holdings);
  const watchSet = useMemo(() => new Set(p.watchlist), [p.watchlist]);

  // App lock (native only): supported when the device has fingerprint or a screen lock
  const [lockSupported, setLockSupported] = useState(false);
  const [lockDetail, setLockDetail] = useState<string | undefined>();
  const [lockEnabled, setLockEnabled] = useState(false);
  useEffect(() => {
    let alive = true;
    biometricAvailable().then((r) => {
      if (!alive) return;
      setLockEnabled(isAppLockEnabled());
      setLockSupported(r.available || r.reason === 'none_enrolled');
      if (!r.available && r.reason === 'none_enrolled') setLockDetail('Set up a fingerprint or screen lock in Android settings first');
    });
    return () => {
      alive = false;
    };
  }, []);
  const toggleLock = async (on: boolean) => {
    if (on) {
      // Confirm the user can actually unlock before turning it on
      const r = await biometricAuthenticate('Confirm to turn on app lock');
      if (!r.success) return;
    }
    setAppLockEnabled(on);
    setLockEnabled(on);
  };

  const closeSheet = () => setSheet(null);

  // Android back: sheets/sub-pages pop themselves via useBackHandler; at root, go Home first.
  useNativeBackButton(() => {
    if (tab !== 'HOLDINGS') {
      setTab('HOLDINGS');
      return true;
    }
    return false;
  });

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return p.holdings;
    return p.holdings.filter((h) => h.ticker.toLowerCase().includes(q) || String(h.quote?.name || '').toLowerCase().includes(q));
  }, [p.holdings, filter]);

  const livePrices = useMemo(() => {
    const m: Record<string, number> = {};
    p.holdings.forEach((h) => {
      if (h.currentPrice) m[h.ticker] = h.currentPrice;
    });
    return m;
  }, [p.holdings]);

  const heldTickers = useMemo(() => new Set(p.holdings.map((h) => h.ticker)), [p.holdings]);

  const detail = detailTicker
    ? p.holdings.find((h) => h.ticker === detailTicker && h.quantity > 0) ?? p.watchItems.find((w) => w.ticker === detailTicker) ?? null
    : null;
  const alertLive = livePrices[p.alertForm.ticker.toUpperCase()] ?? livePrices[`${p.alertForm.ticker.toUpperCase()}.NS`];

  const openTrade = (ticker: string, type: 'BUY' | 'SELL', price: number) => {
    p.txnForm.setTicker(ticker.replace(/\.NS$/i, ''));
    p.txnForm.setType(type);
    p.txnForm.setPrice(price ? price.toFixed(2) : '');
    p.txnForm.setQty('');
    if (p.selectedPortfolio !== 'MASTER_ROLLUP') p.txnForm.setTargetPortfolio(p.selectedPortfolio);
    setDetailTicker(null);
    setSheet('TXN');
  };

  const openManualTxn = () => {
    p.txnForm.setTicker('');
    p.txnForm.setQty('');
    p.txnForm.setPrice('');
    p.txnForm.setType('BUY');
    if (p.selectedPortfolio !== 'MASTER_ROLLUP') p.txnForm.setTargetPortfolio(p.selectedPortfolio);
    setSheet('TXN');
  };

  const openAlertFor = (ticker: string, price: number) => {
    p.alertForm.setTicker(ticker);
    p.alertForm.setPrice(price ? (price * 1.05).toFixed(2) : '');
    p.alertForm.setCondition('ABOVE');
    setDetailTicker(null);
    setTab('ALERTS');
    setSheet('ALERT');
  };

  /* ---------- pull to refresh ---------- */
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const startY = useRef<number | null>(null);
  const THRESHOLD = 72;

  const onTouchStart = (e: React.TouchEvent) => {
    startY.current = window.scrollY <= 0 && !refreshing ? e.touches[0].clientY : null;
    setDragging(startY.current !== null);
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (startY.current === null) return;
    const dy = e.touches[0].clientY - startY.current;
    if (dy <= 0 || window.scrollY > 0) {
      setPull(0);
      return;
    }
    setPull(Math.min(110, dy * 0.5));
  };
  const onTouchEnd = async () => {
    if (startY.current === null) return;
    startY.current = null;
    setDragging(false);
    if (pull >= THRESHOLD) {
      setRefreshing(true);
      setPull(THRESHOLD * 0.75);
      try {
        await p.onRefresh();
      } finally {
        setRefreshing(false);
        setPull(0);
      }
    } else {
      setPull(0);
    }
  };

  return (
    <div className="xl:hidden min-h-dvh bg-[var(--app-bg)] text-[var(--text-1)]">
      <MobileHeader
        username={p.username}
        selectedPortfolio={p.selectedPortfolio}
        onOpenPortfolios={() => setSheet('PORTFOLIOS')}
        onOpenSearch={() => setSheet('SEARCH')}
        onOpenAccount={() => setSheet('ACCOUNT')}
      />

      <div
        aria-hidden={pull === 0}
        className="flex justify-center overflow-hidden"
        style={{ height: pull, transition: dragging ? undefined : 'height 200ms ease' }}
      >
        <RefreshCw
          className={`w-5 h-5 mt-3 text-[var(--text-2)] ${refreshing ? 'animate-spin' : ''}`}
          style={{ transform: refreshing ? undefined : `rotate(${pull * 3}deg)`, opacity: Math.min(1, pull / THRESHOLD) }}
        />
      </div>

      <main
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        className="pb-[calc(var(--sab)+96px)]"
      >
        {tab === 'HOLDINGS' && (
          <div className="anim-fade">
            <MobileHeroSummary totals={p.totals} loading={p.loading} lastUpdated={p.lastUpdated} onRefresh={() => p.onRefresh()} />
            <MobileHoldingsView
              holdings={filtered}
              totalCount={p.holdings.length}
              searchQuery={filter}
              setSearchQuery={setFilter}
              sortBy={p.sortBy}
              sortOrder={p.sortOrder}
              setSort={p.setSort}
              onSelect={setDetailTicker}
              onAddStock={() => setSheet('QUICK')}
              onCopyAll={p.onCopyAll}
              copiedAll={p.copiedAll}
              isLoadingQuotes={p.loading}
              watchItems={p.watchItems}
              view={holdingsView}
              setView={setHoldingsView}
              onSearch={() => setSheet('SEARCH')}
              signalOf={signalOf}
            />
          </div>
        )}

        {tab === 'CHARTS' && (
          <div className="anim-fade pt-2">
            <MobileChartsView
              chartTicker={p.chart.ticker}
              setChartTicker={p.chart.setTicker}
              chartRange={p.chart.range}
              setChartRange={p.chart.setRange}
              chartData={p.chart.data}
              chartLoading={p.chart.loading}
              holdings={p.holdings}
              watchItems={p.watchItems}
              showPortfolio={showPortfolioChart}
              setShowPortfolio={setShowPortfolioChart}
              portfolioView={<PortfolioPerformance history={analytics.history} loading={p.marketLoading} xirr={analytics.xirrs.overall} />}
            />
          </div>
        )}

        {tab === 'ALERTS' && (
          <div className="anim-fade pt-2">
            <MobileAlertsView
              anomalies={p.anomalies}
              alerts={p.alerts}
              livePrices={livePrices}
              onNewAlert={() => {
                p.alertForm.setTicker('');
                p.alertForm.setPrice('');
                setSheet('ALERT');
              }}
              onDeleteAlert={p.onDeleteAlert}
              onOpenFairValue={() => setSheet('FAIR_VALUE')}
              onRunCheck={p.onRunAlertCheck}
              loading={p.loading}
            />
          </div>
        )}

        {tab === 'MORE' && (
          <div className="anim-fade pt-2">
            <MobileMoreView
              page={morePage}
              setPage={setMorePage}
              health={p.health}
              allocations={p.allocations}
              holdings={p.holdings}
              portfolios={p.portfolios}
              selectedPortfolio={p.selectedPortfolio}
              insiderDeals={p.insiderDeals}
              emailLogs={p.emailLogs}
              onDeleteTransaction={p.onDeleteTransaction}
              onOpenPortfolios={() => setSheet('PORTFOLIOS')}
              onOpenImport={() => setSheet('IMPORT')}
              email={p.email}
              loading={p.loading}
              analytics={analytics}
              marketLoading={p.marketLoading}
              appLock={{ supported: lockSupported, enabled: lockEnabled, onToggle: toggleLock, detail: lockDetail }}
              signals={p.signals}
              signalsPage={
                <SignalsPage
                  data={p.signals}
                  loading={p.signalsLoading}
                  held={heldSet}
                  watched={watchSet}
                  onRefresh={p.onRefreshSignals}
                  onHowItWorks={() => setHowSignals(true)}
                  onSelect={(r) => {
                    const t = `${r.sym}.NS`;
                    // Stocks you hold or watch open their full stock sheet
                    if (heldSet.has(t) || watchSet.has(t)) setDetailTicker(t);
                    else setSignalSheet(r);
                  }}
                />
              }
            />
          </div>
        )}
      </main>

      <MobileBottomNav
        activeTab={tab}
        setActiveTab={(t) => {
          if (t === tab && t === 'MORE') setMorePage('ROOT');
          setTab(t);
        }}
        alertsCount={p.anomalies.length}
        onPrimaryAction={() => setSheet('QUICK')}
      />

      {/* Sheets */}
      <HoldingDetailSheet
        holding={detail}
        onClose={() => setDetailTicker(null)}
        onTrade={openTrade}
        onChart={(t) => {
          p.chart.setTicker(t);
          setShowPortfolioChart(false);
          setDetailTicker(null);
          setTab('CHARTS');
        }}
        onAlert={openAlertFor}
        onCopy={p.onCopySingle}
        copied={!!detail && p.copiedTicker === detail.ticker}
        watching={!!detail && watchSet.has(detail.ticker)}
        onToggleWatch={p.onToggleWatch}
        dividends={detail ? analytics.summary.dividendsByTicker[detail.ticker] || 0 : 0}
        xirr={detail ? analytics.xirrs.perStock[detail.ticker] ?? null : null}
        splits={detail ? analytics.splits.filter((sp) => sp.ticker === detail.ticker) : []}
        signal={detail ? signalOf(detail.ticker) : null}
        signals={p.signals}
        onHowSignalsWork={() => setHowSignals(true)}
      />

      <SignalStockSheet
        row={signalSheet}
        data={p.signals}
        watching={!!signalSheet && watchSet.has(`${signalSheet.sym}.NS`)}
        onToggleWatch={p.onToggleWatch}
        onBuy={(t) => {
          setSignalSheet(null);
          openTrade(t, 'BUY', 0);
        }}
        onClose={() => setSignalSheet(null)}
        onHowItWorks={() => setHowSignals(true)}
      />

      <HowSignalsWorkSheet open={howSignals} onClose={() => setHowSignals(false)} />

      <QuickActionsSheet
        open={sheet === 'QUICK'}
        onClose={closeSheet}
        onSearch={() => setSheet('SEARCH')}
        onManual={openManualTxn}
        onImport={() => setSheet('IMPORT')}
      />

      <MobileStockSearch
        open={sheet === 'SEARCH'}
        onClose={closeSheet}
        portfolios={p.portfolios}
        selectedPortfolio={p.selectedPortfolio}
        heldTickers={heldTickers}
        onAddTransaction={p.onQuickAdd}
        onCreatePortfolio={() => setSheet('PORTFOLIOS')}
        watchlist={watchSet}
        onToggleWatch={p.onToggleWatch}
      />

      <TransactionSheet
        open={sheet === 'TXN'}
        onClose={closeSheet}
        portfolios={p.portfolios}
        targetPortfolio={p.txnForm.targetPortfolio}
        setTargetPortfolio={p.txnForm.setTargetPortfolio}
        ticker={p.txnForm.ticker}
        setTicker={p.txnForm.setTicker}
        type={p.txnForm.type}
        setType={p.txnForm.setType}
        qty={p.txnForm.qty}
        setQty={p.txnForm.setQty}
        price={p.txnForm.price}
        setPrice={p.txnForm.setPrice}
        date={p.txnForm.date}
        setDate={p.txnForm.setDate}
        onSubmit={p.txnForm.submit}
        onCreatePortfolio={() => setSheet('PORTFOLIOS')}
        loading={p.loading}
      />

      <ImportSheet
        open={sheet === 'IMPORT'}
        onClose={closeSheet}
        text={p.importForm.text}
        setText={p.importForm.setText}
        error={p.importForm.error}
        onSubmit={p.importForm.submit}
        loading={p.loading}
      />

      <PortfolioSheet
        open={sheet === 'PORTFOLIOS'}
        onClose={closeSheet}
        portfolios={p.portfolios}
        selected={p.selectedPortfolio}
        onSelect={p.setSelectedPortfolio}
        onCreate={p.onCreatePortfolio}
        onDelete={p.onDeletePortfolio}
      />

      <AccountSheet
        open={sheet === 'ACCOUNT'}
        onClose={closeSheet}
        username={p.username}
        theme={p.theme}
        toggleTheme={p.toggleTheme}
        onLogout={p.onLogout}
      />

      <AlertFormSheet
        open={sheet === 'ALERT'}
        onClose={closeSheet}
        ticker={p.alertForm.ticker}
        setTicker={p.alertForm.setTicker}
        price={p.alertForm.price}
        setPrice={p.alertForm.setPrice}
        condition={p.alertForm.condition}
        setCondition={p.alertForm.setCondition}
        onSubmit={p.alertForm.submit}
        loading={p.loading}
        livePrice={alertLive}
      />

      <FairValueSheet
        open={sheet === 'FAIR_VALUE'}
        onClose={closeSheet}
        ticker={p.fairValueForm.ticker}
        setTicker={p.fairValueForm.setTicker}
        value={p.fairValueForm.value}
        setValue={p.fairValueForm.setValue}
        onSubmit={p.fairValueForm.submit}
        loading={p.loading}
      />
    </div>
  );
}
