'use client';

import '../lib/api-origin'; // must run before any fetch: routes /api calls to Vercel in the Android app
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Plus, 
  Trash2, 
  RefreshCw, 
  FileCode, 
  TrendingUp, 
  AlertCircle, 
  X,
  Settings, 
  FolderPlus,
  User,
  LogOut,
  Database,
  CheckCircle2,
  Sun,
  Moon,
  Mail,
  Bell,
  ArrowUpDown,
  ShieldAlert,
  Activity,
  Copy,
  Check,
  Search
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid
} from 'recharts';
import { calculateActionIndicator } from '../lib/stock-analysis';
import { signalFor, LABEL_META, type SignalsResponse } from '../lib/signals/present';
import { StockSearchModal } from '../components/StockSearchModal';
import { requestNotificationPermission, sendAlertNotification } from '../lib/notifications';
import { MobileApp } from '../components/mobile/MobileApp';
import { Button, Field, Segmented, inputClass } from '../components/mobile/ui';
import { onAppResume, syncSystemBars, clearWidget, updateWidget } from '../lib/native';
import { adjustForSplits, sortTx, type AdjustedTx, type MarketData } from '../lib/portfolio-math';
import { AppLock } from '../components/mobile/AppLock';
import { Logo } from '../components/Logo';

// Default to NSE when a bare symbol like "RELIANCE" is entered
const normalizeTicker = (raw: string) => {
  const t = raw.trim().toUpperCase();
  return !t.includes('.') && /^[A-Z0-9&-]+$/.test(t) && !t.startsWith('^') ? `${t}.NS` : t;
};

// Types
interface Transaction {
  id: string;
  ticker: string;
  type: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  date: string;
}

interface Portfolios {
  [key: string]: Transaction[];
}

interface StockQuote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  marketCap: number;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
  volume: number;
  avgVolume10Day: number;
  avgVolume3Month: number;
  beta: number | null;
  pbRatio: number | null;
  industryPb: number | null;
  roce: number | null;
  roc: number | null;
  sector: string;
  industry: string;
  peRatio?: number | null;
  forwardPe?: number | null;
  dividendYield?: number | null;
  debtToEquity?: number | null;
  profitMargin?: number | null;
  regularMarketTime?: string | null;
  news?: any[];
  error?: boolean;
  twoHundredDayAverage?: number | null;
  fiftyDayAverage?: number | null;
  revenueGrowth?: number | null;
  earningsGrowth?: number | null;
  eps?: number | null;
}

const DEFAULT_METRIC_OPTIONS = [
  { key: 'signal', label: 'Momentum Signal' },
  { key: 'buySellSuggestion', label: 'Valuation & Action' },
  { key: 'pbRatio', label: 'P/B Ratio' },
  { key: 'industryPb', label: 'Industry P/B' },
  { key: 'roce', label: 'ROCE (%)' },
  { key: 'roc', label: 'ROC (%)' },
  { key: 'beta', label: 'Beta (Volatility)' },
  { key: 'peRatio', label: 'P/E Ratio' },
  { key: 'dividendYield', label: 'Div Yield (%)' },
  { key: 'debtToEquity', label: 'Debt/Equity' },
  { key: 'profitMargin', label: 'Profit Margin (%)' }
];

const getSectorPe = (sec?: string | null): number => {
  if (!sec) return 25;
  const s = sec.toLowerCase();
  if (s.includes('tech') || s.includes('software')) return 35;
  if (s.includes('consumer') || s.includes('retail')) return 28;
  if (s.includes('health') || s.includes('pharm') || s.includes('biotech')) return 25;
  if (s.includes('finance') || s.includes('bank') || s.includes('insurance')) return 15;
  if (s.includes('energy') || s.includes('oil') || s.includes('gas')) return 12;
  if (s.includes('utility') || s.includes('utilities')) return 15;
  if (s.includes('industrial') || s.includes('manufacturing')) return 20;
  return 20;
};

const EMPTY_QUOTE = { price: 0, changePercent: 0, sector: 'N/A', industry: 'N/A', pbRatio: null, industryPb: null, roce: null, roc: null, beta: null, marketCap: 0 };

/** Valuation model inputs/outputs for one symbol (used by holdings and the watchlist) */
function analyzeQuote(ticker: string, rawQuote: StockQuote | undefined, customFairValue: number | undefined) {
  const quote: StockQuote = rawQuote || ({ ...EMPTY_QUOTE, symbol: ticker, name: ticker } as unknown as StockQuote);
  const currentPrice = quote.price || 0;
  const financialsInput = {
    currentPrice,
    eps: quote.eps,
    peRatio: quote.peRatio,
    sectorPe: getSectorPe(quote.sector),
    roce: quote.roce,
    growthRate: quote.revenueGrowth || quote.earningsGrowth,
    debtToEquity: quote.debtToEquity != null ? quote.debtToEquity / 100 : null, // Convert % to ratio (e.g. 40% -> 0.4)
    dma50: quote.fiftyDayAverage || currentPrice,
    customFairValue: customFairValue !== undefined ? customFairValue : null
  };
  const indicator = calculateActionIndicator(financialsInput);
  return {
    quote,
    currentPrice,
    fairValue: indicator.fairValue,
    marginOfSafety: indicator.marginOfSafety,
    action: indicator.action,
  };
}

export default function Dashboard() {
  // Theme State
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  // Session State
  const [currentUser, setCurrentUser] = useState<{ id: number; username: string } | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  // Network failure on launch (bundled app opened offline) — distinct from "not logged in"
  const [offline, setOffline] = useState(false);
  const [sessionAttempt, setSessionAttempt] = useState(0);

  // Authentication UI State
  const [authMode, setAuthMode] = useState<'LOGIN' | 'SIGNUP'>('LOGIN');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Database Migration State
  const [showMigrationModal, setShowMigrationModal] = useState(false);
  const [localDataToMigrate, setLocalDataToMigrate] = useState<Portfolios | null>(null);
  const [migrating, setMigrating] = useState(false);

  // Main Portfolios Data State (Fetched from Database)
  const [portfolios, setPortfolios] = useState<Portfolios>({});

  const [selectedPortfolio, setSelectedPortfolio] = useState<string>('MASTER_ROLLUP');
  const [newPortfolioName, setNewPortfolioName] = useState<string>('');
  
  // Custom Visible Metrics Toggles
  const [visibleMetrics, setVisibleMetrics] = useState<string[]>([
    'signal', 'buySellSuggestion', 'pbRatio', 'industryPb', 'roce', 'roc', 'beta'
  ]);
  const [showMetricConfig, setShowMetricConfig] = useState<boolean>(false);
  const metricDropdownRef = useRef<HTMLDivElement>(null);

  // Close metrics dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (metricDropdownRef.current && !metricDropdownRef.current.contains(event.target as Node)) {
        setShowMetricConfig(false);
      }
    }
    if (showMetricConfig) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showMetricConfig]);

  // Sorting state
  const [sortBy, setSortBy] = useState<string>('ticker');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Custom targets, overrides, and simulated email logs
  const [customFairValues, setCustomFairValues] = useState<{ [ticker: string]: number }>({});
  const [alerts, setAlerts] = useState<any[]>([]);
  const [emailLogs, setEmailLogs] = useState<any[]>([]);
  const [insiderAlerts, setInsiderAlerts] = useState<any[]>([]);
  const [activeRightTab, setActiveRightTab] = useState<'HEALTH' | 'ALERTS' | 'INSIDER' | 'EMAILS'>('HEALTH');

  // Alert Form states
  const [alertTicker, setAlertTicker] = useState('');
  const [alertPrice, setAlertPrice] = useState('');
  const [alertCondition, setAlertCondition] = useState<'ABOVE' | 'BELOW'>('ABOVE');
  const [fvOverrideTicker, setFvOverrideTicker] = useState('');
  const [fvOverrideValue, setFvOverrideValue] = useState('');

  // Column widths for resizable columns
  const [columnWidths, setColumnWidths] = useState<{ [key: string]: number }>({
    ticker: 120,
    quantity: 90,
    avgCost: 100,
    price: 100,
    signal: 130,
    buySellSuggestion: 150,
    pbRatio: 90,
    industryPb: 90,
    roce: 90,
    roc: 90,
    beta: 80,
    peRatio: 80,
    dividendYield: 90,
    debtToEquity: 80,
    profitMargin: 90,
    unrealizedPl: 120,
    currentValue: 120
  });

  // Copy functionality states
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedTicker, setCopiedTicker] = useState<string | null>(null);

  // Email notifications state
  const [emailAddress, setEmailAddress] = useState('');
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(false);
  const [targetAlertsEnabled, setTargetAlertsEnabled] = useState(true);
  const [technicalAlertsEnabled, setTechnicalAlertsEnabled] = useState(true);

  // Form State
  const [tickerInput, setTickerInput] = useState('');
  const [transType, setTransType] = useState<'BUY' | 'SELL'>('BUY');
  const [qtyInput, setQtyInput] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [dateInput, setDateInput] = useState(new Date().toISOString().split('T')[0]);
  const [targetPortfolio, setTargetPortfolio] = useState('');

  // JSON Import State
  const [jsonText, setJsonText] = useState('');
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);

  // API State
  const [stockData, setStockData] = useState<{ [symbol: string]: StockQuote }>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Watchlist & market history (splits, dividends, closes for analytics)
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [marketData, setMarketData] = useState<MarketData>({});
  const [benchmarkCloses, setBenchmarkCloses] = useState<[string, number][]>([]);
  const [marketLoading, setMarketLoading] = useState(false);
  const [signals, setSignals] = useState<SignalsResponse | null>(null);
  const [signalsLoading, setSignalsLoading] = useState(false);

  // Stock search modal (shared by desktop and mobile)
  const [showSearchModal, setShowSearchModal] = useState(false);

  // Chart & Benchmarking State
  const [chartTicker, setChartTicker] = useState<string>('^NSEI'); // Default to Nifty 50 benchmark
  const [chartRange, setChartRange] = useState<string>('1M'); // 1W, 1M, 6M, 1Y
  const [chartData, setChartData] = useState<any[]>([]);
  const [chartLoading, setChartLoading] = useState(false);

  // Active Portfolio Tab
  const isMaster = selectedPortfolio === 'MASTER_ROLLUP';

  // Toggle Theme helper
  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    localStorage.setItem('screener_theme', nextTheme);
  };

  // Restore saved theme once on mount
  useEffect(() => {
    const savedTheme = localStorage.getItem('screener_theme') as 'dark' | 'light' | null;
    if (savedTheme === 'dark' || savedTheme === 'light') setTheme(savedTheme);
  }, []);

  // Apply theme to <body>, browser chrome and Android system bars
  useEffect(() => {
    document.body.className = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#f4f4f5');
    syncSystemBars(theme);
  }, [theme]);

  // 1. Initial Session Check on mount
  useEffect(() => {
    async function checkSession() {
      try {
        const res = await fetch('/api/auth/me');
        const json = await res.json();
        if (json.success && json.user) {
          setCurrentUser(json.user);
          await loadPortfolios();
        }
      } catch (e) {
        console.error('Session validation failed', e);
        setOffline(true);
      } finally {
        setSessionLoading(false);
      }
    }

    const savedMetrics = localStorage.getItem('screener_visible_metrics');
    if (savedMetrics) {
      try {
        const valid = new Set(DEFAULT_METRIC_OPTIONS.map((m) => m.key));
        // 'expectedReturn' was replaced by the momentum signal column
        const parsed = (JSON.parse(savedMetrics) as string[]).map((k) => (k === 'expectedReturn' ? 'signal' : k)).filter((k) => valid.has(k));
        setVisibleMetrics(Array.from(new Set(parsed)));
      } catch (e) {}
    }

    checkSession();
  }, [sessionAttempt]);

  // 2. Load portfolios from cloud database
  const loadPortfolios = async () => {
    try {
      const res = await fetch('/api/portfolios');
      const json = await res.json();
      if (json.success && json.portfolios) {
        setPortfolios(json.portfolios);
        
        // Select first portfolio as default target if active targets are empty
        const keys = Object.keys(json.portfolios);
        if (keys.length > 0) {
          setTargetPortfolio(keys[0]);
        }
      }
    } catch (e) {
      console.error('Failed to load portfolios from database', e);
    }
  };

  // 3. Check for localStorage data on successful Login/Signup to offer sync
  const checkLocalStorageMigration = () => {
    const saved = localStorage.getItem('screener_portfolios');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Object.keys(parsed).length > 0) {
          setLocalDataToMigrate(parsed);
          setShowMigrationModal(true);
          return;
        }
      } catch (e) {}
    }
    // No data to migrate, just load portfolios
    loadPortfolios();
  };



  const handleAddAlert = async (e: React.FormEvent): Promise<boolean> => {
    e.preventDefault();
    if (!alertTicker || !alertPrice) return false;
    try {
      setLoading(true);
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker: normalizeTicker(alertTicker),
          targetPrice: parseFloat(alertPrice),
          condition: alertCondition
        })
      });
      const json = await res.json();
      if (json.success) {
        setAlertTicker('');
        setAlertPrice('');
        fetchAlertsAndInsider();
        return true;
      }
      alert(json.error || 'Failed to save alert');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
    return false;
  };

  const handleDeleteAlert = async (id: string) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/alerts?id=${id}`, {
        method: 'DELETE'
      });
      const json = await res.json();
      if (json.success) {
        fetchAlertsAndInsider();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveFairValue = async (e: React.FormEvent): Promise<boolean> => {
    e.preventDefault();
    if (!fvOverrideTicker) return false;
    try {
      setLoading(true);
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'FAIR_VALUE',
          ticker: normalizeTicker(fvOverrideTicker),
          fairValue: fvOverrideValue ? parseFloat(fvOverrideValue) : null
        })
      });
      const json = await res.json();
      if (json.success) {
        setFvOverrideTicker('');
        setFvOverrideValue('');
        fetchAlertsAndInsider();
        return true;
      }
      alert(json.error || 'Failed to save fair value');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
    return false;
  };

  const handleTriggerAlertCheck = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/cron/check-alerts?runAll=true');
      const data = await res.json();
      if (data.success) {
        if (data.triggered && data.triggered.length > 0) {
          data.triggered.forEach((alertMsg: string) => {
            sendAlertNotification({
              title: '🎯 Price Target Triggered!',
              body: alertMsg,
            });
          });
        }
        alert(`Alert evaluation complete!\n\nTriggered: ${data.triggered && data.triggered.length > 0 ? data.triggered.join(', ') : 'None'}`);
        fetchAlertsAndInsider();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  // Get active symbols across all portfolios
  const activeSymbols = useMemo(() => {
    const symbols = new Set<string>();
    Object.values(portfolios).forEach((transactions) => {
      transactions.forEach((t) => {
        symbols.add(t.ticker);
      });
    });
    return Array.from(symbols);
  }, [portfolios]);

  const fetchAlertsAndInsider = async () => {
    try {
      const res = await fetch('/api/alerts');
      const data = await res.json();
      if (data.success) {
        setAlerts(data.alerts || []);
        setEmailLogs(data.emailLogs || []);
        setCustomFairValues(data.fairValues || {});
        if (data.emailSettings) {
          setEmailAddress(data.emailSettings.email || '');
          setEmailAlertsEnabled(!!data.emailSettings.emailAlertsEnabled);
          setTargetAlertsEnabled(!!data.emailSettings.targetAlertsEnabled);
          setTechnicalAlertsEnabled(!!data.emailSettings.technicalAlertsEnabled);
        }
      }

      if (activeSymbols.length > 0) {
        const insiderRes = await fetch(`/api/insider-deals?symbols=${activeSymbols.join(',')}`);
        const insiderData = await insiderRes.json();
        if (insiderData.success) {
          setInsiderAlerts(insiderData.alerts || []);
        }
      }
    } catch (err) {
      console.error('Failed to load alerts/insider info', err);
    }
  };

  const copyHoldingsToClipboard = () => {
    const activeHoldings = sortedHoldings.filter((h) => h.quantity > 0);
    if (activeHoldings.length === 0) return;
    const header = "Ticker\tQuantity\tBuy Price\tCurrent Price\n";
    const rows = activeHoldings.map((h) => 
      `${h.ticker}\t${h.quantity}\t${h.avgCost.toFixed(2)}\t${h.currentPrice.toFixed(2)}`
    ).join('\n');
    navigator.clipboard.writeText(header + rows);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1500);
  };

  const copySingleHolding = (h: any) => {
    const text = `${h.ticker} | Qty: ${h.quantity} | Buy Price: ₹${h.avgCost.toFixed(2)} | Current Price: ₹${h.currentPrice.toFixed(2)}`;
    navigator.clipboard.writeText(text);
    setCopiedTicker(h.ticker);
    setTimeout(() => setCopiedTicker(null), 1500);
  };

  const handleResizeStart = (colKey: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.pageX;
    const startWidth = columnWidths[colKey] || 100;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.pageX - startX;
      setColumnWidths((prev) => ({
        ...prev,
        [colKey]: Math.max(50, startWidth + deltaX)
      }));
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleSaveEmailSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'EMAIL_SETTINGS',
          email: emailAddress,
          emailAlertsEnabled,
          targetAlertsEnabled,
          technicalAlertsEnabled
        })
      });
      const data = await res.json();
      if (data.success) {
        fetchAlertsAndInsider();
      } else {
        setError(data.error || 'Failed to save email settings');
      }
    } catch (err: any) {
      setError(err.message || 'Error saving email settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchAlertsAndInsider();
    }
  }, [currentUser, activeSymbols.length]);

  // Fetch live quotes from stock api
  const fetchStockData = async (symbolsToFetch: string[]) => {
    if (symbolsToFetch.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/stocks?symbols=${symbolsToFetch.join(',')}`);
      const json = await response.json();
      if (json.success && json.data) {
        setStockData((prev) => {
          const newData = { ...prev };
          json.data.forEach((quote: StockQuote) => {
            newData[quote.symbol] = quote;
          });
          return newData;
        });
        setLastUpdated(new Date());
      } else {
        setError(json.error || 'Failed to fetch stock quotes');
      }
    } catch (err: any) {
      setError(err.message || 'Error updating market data');
    } finally {
      setLoading(false);
    }
  };

  // Symbols needing live quotes: holdings + watchlist
  const quoteSymbols = useMemo(
    () => Array.from(new Set([...activeSymbols, ...watchlist])).sort(),
    [activeSymbols, watchlist]
  );
  const quoteKey = quoteSymbols.join(',');

  // Auto-fetch stock data when the symbol set changes
  useEffect(() => {
    if (quoteSymbols.length > 0) {
      fetchStockData(quoteSymbols);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteKey]);

  // Market history (closes, dividends, splits) since the first trade, for analytics
  const firstTradeDate = useMemo(() => {
    let min = '';
    Object.values(portfolios).forEach((list) => list.forEach((t) => {
      const d = String(t.date || '').slice(0, 10);
      if (d && (!min || d < min)) min = d;
    }));
    return min;
  }, [portfolios]);
  const activeKey = [...activeSymbols].sort().join(',');

  const fetchMarketHistory = async () => {
    if (!activeKey) {
      setMarketData({});
      setBenchmarkCloses([]);
      return;
    }
    setMarketLoading(true);
    try {
      const res = await fetch(`/api/market-history?symbols=${encodeURIComponent(activeKey)}&from=${firstTradeDate}`);
      const json = await res.json();
      if (json.success) {
        setMarketData(json.symbols || {});
        setBenchmarkCloses(json.benchmark || []);
      }
    } catch (err) {
      console.error('Failed to load market history', err);
    } finally {
      setMarketLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) fetchMarketHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeKey, firstTradeDate]);

  // Momentum signals (universe snapshot + any held/watched stocks outside it)
  const fetchSignals = async (attempt = 0) => {
    setSignalsLoading(true);
    try {
      const res = await fetch(`/api/signals?symbols=${encodeURIComponent(quoteKey)}`);
      const json = await res.json();
      if (json.success && json.pending && attempt < 3) {
        setTimeout(() => fetchSignals(attempt + 1), 20000);
        return;
      }
      if (json.success && json.rows) setSignals(json as SignalsResponse);
    } catch (err) {
      console.error('Failed to load signals', err);
    } finally {
      setSignalsLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) fetchSignals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, quoteKey]);

  // Watchlist
  const fetchWatchlist = async () => {
    try {
      const res = await fetch('/api/watchlist');
      const json = await res.json();
      if (json.success) setWatchlist(json.tickers || []);
    } catch (err) {
      console.error('Failed to load watchlist', err);
    }
  };

  useEffect(() => {
    if (currentUser) fetchWatchlist();
  }, [currentUser]);

  const toggleWatch = async (rawTicker: string) => {
    const ticker = normalizeTicker(rawTicker);
    const watching = watchlist.includes(ticker);
    // Optimistic update, rolled back on failure
    setWatchlist((prev) => (watching ? prev.filter((t) => t !== ticker) : [...prev, ticker]));
    try {
      const res = watching
        ? await fetch(`/api/watchlist?ticker=${encodeURIComponent(ticker)}`, { method: 'DELETE' })
        : await fetch('/api/watchlist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ticker }),
          });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Watchlist update failed');
    } catch (err) {
      setWatchlist((prev) => (watching ? [...prev, ticker] : prev.filter((t) => t !== ticker)));
      alert((err as Error).message);
    }
  };

  // Fetch historical chart data for benchmark
  const fetchChartData = async (ticker: string, range: string) => {
    setChartLoading(true);
    try {
      const response = await fetch(`/api/stocks/chart?symbol=${encodeURIComponent(ticker)}&range=${range.toLowerCase()}`);
      const json = await response.json();
      if (json.success && json.data) {
        setChartData(json.data);
      }
    } catch (err) {
      console.error('Error fetching chart data:', err);
    } finally {
      setChartLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchChartData(chartTicker, chartRange);
    }
  }, [chartTicker, chartRange, currentUser]);

  // Authentication: SIGNUP or LOGIN Form submission
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usernameInput || !passwordInput) return;

    setAuthError(null);
    setAuthLoading(true);

    try {
      const endpoint = authMode === 'LOGIN' ? '/api/auth/login' : '/api/auth/signup';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput, password: passwordInput })
      });

      const data = await response.json();
      if (response.ok && data.success) {
        setCurrentUser(data.user);
        // Prompt migration of offline data if any exists
        checkLocalStorageMigration();
      } else {
        setAuthError(data.error || 'Authentication failed. Please verify criteria.');
      }
    } catch (err: any) {
      setAuthError('Server connection timed out. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Logout
  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      clearWidget();
      setWatchlist([]);
      setMarketData({});
      setSignals(null);
      setCurrentUser(null);
      setPortfolios({});
      setSelectedPortfolio('MASTER_ROLLUP');
      // Keep visible metrics preserved
    } catch (err) {
      console.error('Logout failed', err);
    }
  };

  // Perform migration from LocalStorage into cloud Neon Database
  const handleMigrateData = async (shouldMigrate: boolean) => {
    setMigrating(true);
    try {
      if (shouldMigrate && localDataToMigrate) {
        // Send bulk insert request
        await fetch('/api/portfolios', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bulk: localDataToMigrate })
        });
      }
      // Clean up localStorage to prevent repeated prompts
      localStorage.removeItem('screener_portfolios');
      setLocalDataToMigrate(null);
      setShowMigrationModal(false);
      await loadPortfolios();
    } catch (e) {
      console.error('Migration failed', e);
      alert('Failed to sync. Please try again.');
    } finally {
      setMigrating(false);
    }
  };

  // Add transaction directly to Cloud Database
  const handleAddTransaction = async (e: React.FormEvent): Promise<boolean> => {
    e.preventDefault();
    if (!tickerInput || !qtyInput || !priceInput) return false;
    if (!targetPortfolio) {
      alert('Choose a portfolio first');
      return false;
    }

    const formattedTicker = normalizeTicker(tickerInput);

    const qty = parseFloat(qtyInput);
    const price = parseFloat(priceInput);

    if (isNaN(qty) || qty <= 0 || isNaN(price) || price <= 0) {
      alert('Invalid quantity or price');
      return false;
    }

    try {
      setLoading(true);
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          portfolioName: targetPortfolio,
          ticker: formattedTicker,
          type: transType,
          quantity: qty,
          price,
          date: dateInput
        })
      });

      const json = await res.json();
      if (json.success) {
        await loadPortfolios();
        // Reset fields
        setTickerInput('');
        setQtyInput('');
        setPriceInput('');
        return true;
      }
      alert(json.error || 'Failed to record transaction');
    } catch (err) {
      console.error('Error logging transaction', err);
    } finally {
      setLoading(false);
    }
    return false;
  };

  // Quick Add Transaction directly from Search Modal
  const handleQuickAddStockTransaction = async (data: {
    portfolio: string;
    ticker: string;
    type: 'BUY' | 'SELL';
    quantity: number;
    price: number;
    date: string;
  }) => {
    let formattedTicker = data.ticker.trim().toUpperCase();
    if (!formattedTicker.includes('.') && /^[A-Z]+$/.test(formattedTicker)) {
      formattedTicker = `${formattedTicker}.NS`;
    }

    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        portfolioName: data.portfolio,
        ticker: formattedTicker,
        type: data.type,
        quantity: data.quantity,
        price: data.price,
        date: data.date,
      }),
    });

    const json = await res.json();
    if (json.success) {
      await loadPortfolios();
    } else {
      throw new Error(json.error || 'Failed to record transaction');
    }
  };

  // Securely delete transaction from Database
  const handleDeleteTransaction = async (id: string) => {
    if (!confirm('Are you sure you want to delete this transaction record?')) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/transactions?id=${id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (json.success) {
        await loadPortfolios();
      } else {
        alert(json.error || 'Failed to delete transaction');
      }
    } catch (err) {
      console.error('Error deleting transaction', err);
    } finally {
      setLoading(false);
    }
  };

  // Create new portfolio on Cloud DB
  const handleCreatePortfolio = async (nameToCreate: string) => {
    if (!nameToCreate.trim()) return;
    const cleanName = nameToCreate.trim();
    
    try {
      setLoading(true);
      const res = await fetch('/api/portfolios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName })
      });

      const json = await res.json();
      if (json.success) {
        await loadPortfolios();
        setSelectedPortfolio(cleanName);
        setTargetPortfolio(cleanName);
      } else {
        alert(json.error || 'Failed to create portfolio');
      }
    } catch (err) {
      console.error('Error creating portfolio', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePortfolioSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleCreatePortfolio(newPortfolioName);
    setNewPortfolioName('');
  };

  // Delete portfolio from DB
  const handleDeletePortfolio = async (name: string) => {
    if (!confirm(`Delete portfolio "${name}" and all its historical transactions permanently from the cloud?`)) return;
    
    try {
      setLoading(true);
      const res = await fetch(`/api/portfolios?name=${encodeURIComponent(name)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (json.success) {
        await loadPortfolios();
        if (selectedPortfolio === name) {
          setSelectedPortfolio('MASTER_ROLLUP');
        }
      } else {
        alert(json.error || 'Failed to delete portfolio');
      }
    } catch (err) {
      console.error('Error deleting portfolio', err);
    } finally {
      setLoading(false);
    }
  };

  // Bulk JSON transaction import
  const handleJsonImport = async (e: React.FormEvent): Promise<boolean> => {
    e.preventDefault();
    setJsonError(null);
    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed)) {
        throw new Error('JSON must be a list (array) of transactions');
      }

      // Format transactions grouped by portfolio to align with bulk sync API structure
      const groupedData: { [key: string]: any[] } = {};

      parsed.forEach((t: any, index: number) => {
        if (!t.portfolio || !t.ticker || !t.type || !t.quantity || !t.price) {
          throw new Error(`Transaction at index ${index} is missing key properties (portfolio, ticker, type, quantity, price)`);
        }

        const portName = String(t.portfolio).trim();
        const ticker = String(t.ticker).trim().toUpperCase();
        const type = t.type === 'SELL' ? 'SELL' : 'BUY';
        const quantity = parseFloat(t.quantity);
        const price = parseFloat(t.price);
        const date = t.date ? String(t.date) : new Date().toISOString().split('T')[0];

        if (isNaN(quantity) || quantity <= 0 || isNaN(price) || price <= 0) {
          throw new Error(`Transaction at index ${index} contains invalid quantity or price`);
        }

        if (!groupedData[portName]) {
          groupedData[portName] = [];
        }

        groupedData[portName].push({
          ticker,
          type,
          quantity,
          price,
          date
        });
      });

      // Submit bulk payload to database portfolios endpoint
      setLoading(true);
      const response = await fetch('/api/portfolios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bulk: groupedData })
      });

      const json = await response.json();
      if (response.ok && json.success) {
        await loadPortfolios();
        setShowJsonImport(false);
        setJsonText('');
        alert(`Successfully synchronized ${parsed.length} items to database cloud`);
        return true;
      }
      setJsonError(json.error || 'Server bulk sync failed');
    } catch (err: any) {
      setJsonError(err.message || 'Invalid JSON syntax');
    } finally {
      setLoading(false);
    }
    return false;
  };

  const toggleMetric = (key: string) => {
    let updated;
    if (visibleMetrics.includes(key)) {
      updated = visibleMetrics.filter((m) => m !== key);
    } else {
      updated = [...visibleMetrics, key];
    }
    setVisibleMetrics(updated);
    localStorage.setItem('screener_visible_metrics', JSON.stringify(updated));
  };

  // Transactions restated for splits/bonuses (identity until market history loads)
  const adjustedPortfolios = useMemo(() => {
    const out: { [name: string]: AdjustedTx[] } = {};
    Object.entries(portfolios).forEach(([name, list]) => {
      out[name] = sortTx(adjustForSplits(list.map((t) => ({ ...t, portfolio: name })), marketData));
    });
    return out;
  }, [portfolios, marketData]);

  const allAdjustedTx = useMemo(() => sortTx(Object.values(adjustedPortfolios).flat()), [adjustedPortfolios]);

  const scopeTx = useMemo(
    () => (isMaster ? allAdjustedTx : adjustedPortfolios[selectedPortfolio] || []),
    [isMaster, allAdjustedTx, adjustedPortfolios, selectedPortfolio]
  );

  // Calculate holdings rollup per portfolio or globally
  const portfolioHoldings = useMemo(() => {
    const holdingsMap: { [ticker: string]: { qty: number; spend: number; totalSoldIncome: number; totalSoldCost: number } } = {};
    
    scopeTx.forEach((t) => {
      if (!holdingsMap[t.ticker]) {
        holdingsMap[t.ticker] = { qty: 0, spend: 0, totalSoldIncome: 0, totalSoldCost: 0 };
      }
      
      const holding = holdingsMap[t.ticker];
      if (t.type === 'BUY') {
        const oldCost = holding.qty * (holding.qty > 0 ? (holding.spend / holding.qty) : 0);
        holding.qty += t.quantity;
        holding.spend = oldCost + (t.quantity * t.price);
      } else {
        const avgBuyCost = holding.qty > 0 ? (holding.spend / holding.qty) : 0;
        const sellQty = Math.min(t.quantity, holding.qty);
        
        holding.totalSoldIncome += sellQty * t.price;
        holding.totalSoldCost += sellQty * avgBuyCost;
        
        holding.qty = Math.max(0, holding.qty - sellQty);
        holding.spend = holding.qty * avgBuyCost;
      }
    });

    return Object.entries(holdingsMap)
      .map(([ticker, metrics]) => {
        const analysis = analyzeQuote(ticker, stockData[ticker], customFairValues[ticker]);
        const currentPrice = analysis.currentPrice;
        const avgCost = metrics.qty > 0 ? (metrics.spend / metrics.qty) : 0;
        const currentValue = metrics.qty * currentPrice;
        const totalCost = metrics.qty * avgCost;

        const unrealizedPl = currentValue - totalCost;
        const unrealizedReturn = totalCost > 0 ? (unrealizedPl / totalCost) * 100 : 0;
        const realizedPl = metrics.totalSoldIncome - metrics.totalSoldCost;

        return {
          ...analysis,
          ticker,
          quantity: metrics.qty,
          avgCost,
          currentValue,
          totalCost,
          unrealizedPl,
          unrealizedReturn,
          realizedPl,
        };
      })
      .filter((h) => h.quantity > 0 || h.realizedPl !== 0);
  }, [scopeTx, stockData, customFairValues]);

  // Watchlist rows share the holding shape (zero position) so the same UI can render them
  const watchItems = useMemo(
    () =>
      watchlist.map((ticker) => ({
        ...analyzeQuote(ticker, stockData[ticker], customFairValues[ticker]),
        ticker,
        quantity: 0,
        avgCost: 0,
        currentValue: 0,
        totalCost: 0,
        unrealizedPl: 0,
        unrealizedReturn: 0,
        realizedPl: 0,
      })),
    [watchlist, stockData, customFairValues]
  );

  // Sorted Holdings
  const sortedHoldings = useMemo(() => {
    const holdings = portfolioHoldings.filter((h) => h.quantity > 0);
    if (!sortBy) return holdings;

    return holdings.sort((a, b) => {
      let valA: any = null;
      let valB: any = null;

      if (sortBy === 'ticker') { valA = a.ticker; valB = b.ticker; }
      else if (sortBy === 'quantity') { valA = a.quantity; valB = b.quantity; }
      else if (sortBy === 'avgCost') { valA = a.avgCost; valB = b.avgCost; }
      else if (sortBy === 'price') { valA = a.currentPrice; valB = b.currentPrice; }
      else if (sortBy === 'unrealizedPl') { valA = a.unrealizedPl; valB = b.unrealizedPl; }
      else if (sortBy === 'currentValue') { valA = a.currentValue; valB = b.currentValue; }
      else if (sortBy === 'signal') { valA = signalFor(signals, a.ticker)?.score ?? -1; valB = signalFor(signals, b.ticker)?.score ?? -1; }
      else if (sortBy === 'buySellSuggestion') { valA = a.marginOfSafety; valB = b.marginOfSafety; }
      else if (sortBy === 'dayChange') { valA = a.quote.changePercent ?? 0; valB = b.quote.changePercent ?? 0; }
      else {
        const key = sortBy as keyof typeof a.quote;
        valA = a.quote[key] !== undefined && a.quote[key] !== null ? a.quote[key] : -999999;
        valB = b.quote[key] !== undefined && b.quote[key] !== null ? b.quote[key] : -999999;
      }

      if (valA === null || valA === undefined) return 1;
      if (valB === null || valB === undefined) return -1;

      if (typeof valA === 'string') {
        return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      } else {
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      }
    });
  }, [portfolioHoldings, sortBy, sortOrder, signals]);

  // Aggregate Portfolio Totals
  const totals = useMemo(() => {
    let totalCost = 0;
    let currentValue = 0;
    let totalRealized = 0;
    let todayProfit = 0;
    let weightedBetaSum = 0;
    let betaWeightDenominator = 0;

    portfolioHoldings.forEach((h) => {
      totalCost += h.totalCost;
      currentValue += h.currentValue;
      totalRealized += h.realizedPl;
      todayProfit += h.quantity * (h.quote.change || 0);

      if (h.quantity > 0 && h.quote.beta !== undefined && h.quote.beta !== null) {
        weightedBetaSum += h.currentValue * h.quote.beta;
        betaWeightDenominator += h.currentValue;
      }
    });

    const totalUnrealized = currentValue - totalCost;
    const unrealizedReturn = totalCost > 0 ? (totalUnrealized / totalCost) * 100 : 0;
    const portfolioBeta = betaWeightDenominator > 0 ? (weightedBetaSum / betaWeightDenominator) : null;
    const prevValue = currentValue - todayProfit;
    const todayReturn = prevValue > 0 ? (todayProfit / prevValue) * 100 : 0;

    return {
      totalCost,
      currentValue,
      totalUnrealized,
      unrealizedReturn,
      totalRealized,
      totalCombinedPl: totalUnrealized + totalRealized,
      portfolioBeta,
      todayProfit,
      todayReturn
    };
  }, [portfolioHoldings]);

  // Allocations computation
  const allocations = useMemo(() => {
    const totalVal = totals.currentValue || 1;
    
    let largeCapVal = 0;
    let midCapVal = 0;
    let smallCapVal = 0;

    const sectorMap: { [sector: string]: number } = {};

    portfolioHoldings.forEach((h) => {
      if (h.quantity === 0) return;
      const mcap = h.quote.marketCap || 0;
      const val = h.currentValue;

      if (mcap >= 200000000000) {
        largeCapVal += val;
      } else if (mcap >= 50000000000) {
        midCapVal += val;
      } else {
        smallCapVal += val;
      }

      const sector = h.quote.sector || 'Others';
      sectorMap[sector] = (sectorMap[sector] || 0) + val;
    });

    const sectorAllocations = Object.entries(sectorMap)
      .map(([name, val]) => ({
        name,
        percentage: (val / totalVal) * 100,
        value: val
      }))
      .sort((a, b) => b.value - a.value);

    return {
      large: (largeCapVal / totalVal) * 100,
      mid: (midCapVal / totalVal) * 100,
      small: (smallCapVal / totalVal) * 100,
      sectors: sectorAllocations
    };
  }, [portfolioHoldings, totals.currentValue]);

  // Portfolio Health Score
  const healthScoreDetails = useMemo(() => {
    if (portfolioHoldings.length === 0) {
      return { score: 0, roce: 0, valuation: 0, diversification: 0, momentum: 0 };
    }
    const totalVal = totals.currentValue || 1;

    // 1. ROCE Quality (weighted average ROCE scaled)
    const weightedRoceSum = portfolioHoldings.reduce((sum, h) => sum + (h.quote.roce || 12) * h.currentValue, 0);
    const avgRoce = weightedRoceSum / totalVal;
    const roceQuality = Math.round(Math.min(100, Math.max(20, avgRoce * 4.5)));

    // 2. Valuation Score (average pb vs industry pb)
    const weightedValSum = portfolioHoldings.reduce((sum, h) => {
      const ratio = h.quote.pbRatio && h.quote.industryPb ? (h.quote.industryPb / h.quote.pbRatio) : 1.0;
      return sum + Math.min(2.0, ratio) * h.currentValue;
    }, 0);
    const avgValRatio = weightedValSum / totalVal;
    const valuationScore = Math.round(Math.min(100, Math.max(20, avgValRatio * 50)));

    // 3. Diversification Score (sector count & weights)
    const numSectors = allocations.sectors.length;
    const maxSectorWeight = allocations.sectors.length > 0 ? allocations.sectors[0].percentage : 100;
    const diversificationScore = Math.round(Math.min(100, Math.max(10, (numSectors * 15) + (100 - maxSectorWeight))));

    // 4. Momentum Score (average price performance)
    const weightedMomentum = portfolioHoldings.reduce((sum, h) => sum + (h.quote.changePercent || 0) * h.currentValue, 0) / totalVal;
    const momentumScore = Math.round(Math.min(100, Math.max(10, 50 + weightedMomentum * 10)));

    const score = Math.round((roceQuality + valuationScore + diversificationScore + momentumScore) / 4);

    return {
      score,
      roce: roceQuality,
      valuation: valuationScore,
      diversification: diversificationScore,
      momentum: momentumScore
    };
  }, [portfolioHoldings, totals.currentValue, allocations.sectors]);

  // Volume & price anomalies alert generation
  const activeAlerts = useMemo(() => {
    const alerts: Array<{ symbol: string; type: string; desc: string; date: string }> = [];
    const currentDateStr = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    portfolioHoldings.forEach((h) => {
      if (h.quantity === 0) return;
      const quote = h.quote;
      // Format actual market quote date/time if provided, fallback to current formatted date
      let alertDateStr = currentDateStr;
      if (quote.regularMarketTime) {
        try {
          alertDateStr = new Date(quote.regularMarketTime).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
          });
        } catch (e) {}
      }

      if (Math.abs(quote.changePercent) >= 3.0) {
        alerts.push({
          symbol: h.ticker,
          type: 'PRICE_VOLATILITY',
          desc: `Intraday swing of ${quote.changePercent.toFixed(2)}% (Current Price: ₹${quote.price})`,
          date: alertDateStr
        });
      }

      if (quote.volume > 0 && quote.avgVolume10Day > 0 && quote.volume > 2.5 * quote.avgVolume10Day) {
        const multiplier = (quote.volume / quote.avgVolume10Day).toFixed(1);
        alerts.push({
          symbol: h.ticker,
          type: 'VOLUME_SPIKE',
          desc: `Trading volume is ${multiplier}x normal average volume (${quote.volume.toLocaleString('en-IN')} shares)`,
          date: alertDateStr
        });
      }

      if (quote.volume > 0 && quote.avgVolume10Day > 0 && quote.volume < 0.2 * quote.avgVolume10Day) {
        alerts.push({
          symbol: h.ticker,
          type: 'VOLUME_DECLINE',
          desc: `Extremely thin volume detected relative to average levels (${quote.volume.toLocaleString('en-IN')} shares)`,
          date: alertDateStr
        });
      }

      if (quote.fiftyTwoWeekHigh > 0 && quote.price >= 0.99 * quote.fiftyTwoWeekHigh) {
        alerts.push({
          symbol: h.ticker,
          type: 'HIGH_52W',
          desc: `Trading near 52-week High of ₹${quote.fiftyTwoWeekHigh} (Current: ₹${quote.price})`,
          date: alertDateStr
        });
      }

      if (quote.fiftyTwoWeekLow > 0 && quote.price <= 1.01 * quote.fiftyTwoWeekLow) {
        alerts.push({
          symbol: h.ticker,
          type: 'LOW_52W',
          desc: `Trading near 52-week Low of ₹${quote.fiftyTwoWeekLow} (Current: ₹${quote.price})`,
          date: alertDateStr
        });
      }
    });

    return alerts;
  }, [portfolioHoldings]);

  // Home-screen widget: today's P&L across ALL portfolios (independent of the selected one)
  useEffect(() => {
    if (!currentUser || Object.keys(stockData).length === 0) return;
    const qty: Record<string, number> = {};
    const cost: Record<string, number> = {};
    allAdjustedTx.forEach((t) => {
      const q = qty[t.ticker] || 0;
      if (t.type === 'BUY') {
        qty[t.ticker] = q + t.quantity;
        cost[t.ticker] = (cost[t.ticker] || 0) + t.quantity * t.price;
      } else {
        const sell = Math.min(q, t.quantity);
        const avg = q > 0 ? (cost[t.ticker] || 0) / q : 0;
        qty[t.ticker] = q - sell;
        cost[t.ticker] = (cost[t.ticker] || 0) - sell * avg;
      }
    });
    let value = 0, invested = 0, todayPl = 0;
    for (const [ticker, q] of Object.entries(qty)) {
      const quote = stockData[ticker];
      if (q <= 0 || !quote?.price) continue;
      value += q * quote.price;
      invested += cost[ticker] || 0;
      todayPl += q * (quote.change || 0);
    }
    if (value <= 0) return;
    const prev = value - todayPl;
    updateWidget({
      value,
      todayPl,
      todayPct: prev > 0 ? (todayPl / prev) * 100 : 0,
      totalPl: value - invested,
      totalPct: invested > 0 ? ((value - invested) / invested) * 100 : 0,
      portfolio: 'All portfolios',
      updatedAt: Date.now(),
    });
  }, [currentUser, allAdjustedTx, stockData]);

  // Request notification permissions once user logs in
  useEffect(() => {
    if (currentUser) {
      requestNotificationPermission();
    }
  }, [currentUser]);

  // Fire native/web notifications when active anomalies trigger.
  // Keyed per symbol+signal+day so price refreshes don't re-notify the same event.
  useEffect(() => {
    activeAlerts.forEach((alert) => {
      sendAlertNotification({
        title: `⚠️ Market Alert: ${alert.symbol}`,
        body: `${alert.type}: ${alert.desc}`,
        dedupeKey: `${alert.symbol}|${alert.type}|${alert.date}`,
      });
    });
  }, [activeAlerts]);

  // Refresh quotes when the user returns to the app/tab
  const activeSymbolsRef = useRef(quoteSymbols);
  useEffect(() => {
    activeSymbolsRef.current = quoteSymbols;
  }, [quoteSymbols]);
  useEffect(() => {
    if (!currentUser) return;
    return onAppResume(() => {
      if (activeSymbolsRef.current.length > 0) fetchStockData(activeSymbolsRef.current);
    });
  }, [currentUser]);

  // Offline on launch: keep the user's session, just ask to retry
  if (offline && !currentUser) {
    return (
      <div className="flex flex-col min-h-dvh bg-[var(--app-bg)] text-[var(--text-1)] justify-center items-center gap-3 px-8 text-center">
        <Logo size={64} className="rounded-[18px] mb-3" />
        <h1 className="text-xl font-semibold">You&apos;re offline</h1>
        <p className="text-[15px] text-[var(--text-2)] max-w-xs">Screener needs an internet connection to load your portfolio and live prices.</p>
        <Button
          className="mt-4 w-full max-w-xs"
          onClick={() => {
            setOffline(false);
            setSessionLoading(true);
            setSessionAttempt((n) => n + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  // Loading Session Screen
  if (sessionLoading) {
    return (
      <div className="flex flex-col min-h-dvh bg-[var(--app-bg)] text-[var(--text-2)] justify-center items-center gap-3 text-sm">
        <RefreshCw className="w-6 h-6 animate-spin" />
        <span>Loading your portfolio…</span>
      </div>
    );
  }

  // Auth Screen (Shown only when unauthenticated)
  if (!currentUser) {
    const isLogin = authMode === 'LOGIN';
    return (
      <div className="min-h-dvh flex flex-col justify-center bg-[var(--app-bg)] text-[var(--text-1)] px-5 pt-[calc(var(--sat)+40px)] pb-[calc(var(--sab)+40px)]">
        <div className="w-full max-w-sm mx-auto anim-rise">
          <Logo size={60} className="rounded-[18px] mb-6" />
          <h1 className="text-[28px] font-semibold tracking-tight">
            {isLogin ? 'Welcome back' : 'Create your account'}
          </h1>
          <p className="text-[15px] text-[var(--text-2)] mt-1 mb-8">
            Track Indian stock portfolios, P&amp;L and price alerts in one place.
          </p>

          <Segmented
            value={authMode}
            onChange={(m) => { setAuthMode(m); setAuthError(null); }}
            options={[
              { value: 'LOGIN', label: 'Log in' },
              { value: 'SIGNUP', label: 'Sign up' },
            ]}
            className="mb-6"
          />

          {authError && (
            <div role="alert" className="flex items-start gap-2 rounded-2xl bg-[var(--loss-soft)] text-[var(--loss)] px-4 py-3 mb-4 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="flex flex-col gap-4">
            <Field label="Username">
              <input
                type="text"
                required
                autoComplete="username"
                autoCapitalize="off"
                autoCorrect="off"
                placeholder="e.g. alpha_trader"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Password" hint={isLogin ? undefined : 'At least 6 characters'}>
              <input
                type="password"
                required
                minLength={isLogin ? undefined : 6}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                placeholder="••••••••"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Button type="submit" disabled={authLoading} className="w-full mt-2">
              {authLoading ? <RefreshCw className="w-5 h-5 animate-spin" /> : isLogin ? 'Log in' : 'Create account'}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  // Authenticated Dashboard Layout
  return (
    <div className="flex flex-col min-h-screen bg-[var(--background)] text-[var(--foreground)] xl:px-8 xl:py-6 selection:bg-neutral-800 transition-colors duration-200">
      
      {/* LOCALSTORAGE MIGRATION DIALOG */}
      {showMigrationModal && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="w-full max-w-md border border-[var(--border)] bg-[var(--card-bg)] p-6 shadow-2xl font-mono text-xs">
            <div className="flex items-center gap-2 mb-4 text-amber-500">
              <Database className="w-5 h-5" />
              <h3 className="font-bold text-sm tracking-tight uppercase">Offline Data Identified</h3>
            </div>
            
            <p className="text-[var(--text-muted)] leading-relaxed mb-4">
              We identified transaction logs stored inside your local web browser. Would you like to automatically synchronize them to your secure Neon cloud database?
            </p>

            <div className="border border-[var(--border)] p-3 bg-neutral-900/20 mb-6 max-h-32 overflow-y-auto">
              <div className="font-bold text-[var(--text-muted)] mb-1 border-b border-[var(--border)] pb-1">IDENTIFIED DATA</div>
              {localDataToMigrate && Object.entries(localDataToMigrate).map(([name, list]) => (
                <div key={name} className="flex justify-between py-1 text-[var(--text-muted)]">
                  <span>{name}</span>
                  <span className="font-bold">{list.length} transactions</span>
                </div>
              ))}
            </div>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => handleMigrateData(false)}
                disabled={migrating}
                className="px-4 py-2 border border-[var(--border)] hover:border-[var(--foreground)] text-[var(--text-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
              >
                Discard & Fresh Start
              </button>
              <button
                onClick={() => handleMigrateData(true)}
                disabled={migrating}
                className="px-4 py-2 bg-[var(--foreground)] text-[var(--background)] hover:opacity-90 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {migrating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Sync to Neon DB
              </button>
            </div>
          </div>
        </div>
      )}

      <AppLock onLogout={handleLogout} />

      {/* MOBILE EXPERIENCE (< xl) */}
      <MobileApp
        username={currentUser.username}
        theme={theme}
        toggleTheme={toggleTheme}
        onLogout={handleLogout}
        portfolios={portfolios}
        selectedPortfolio={selectedPortfolio}
        setSelectedPortfolio={setSelectedPortfolio}
        onCreatePortfolio={handleCreatePortfolio}
        onDeletePortfolio={handleDeletePortfolio}
        holdings={sortedHoldings}
        watchItems={watchItems}
        watchlist={watchlist}
        onToggleWatch={toggleWatch}
        scopeTx={scopeTx}
        allPortfoliosHoldingsTickers={activeSymbols}
        marketData={marketData}
        benchmarkCloses={benchmarkCloses}
        marketLoading={marketLoading}
        signals={signals}
        signalsLoading={signalsLoading}
        onRefreshSignals={() => fetchSignals()}
        totals={totals}
        loading={loading}
        lastUpdated={lastUpdated}
        onRefresh={async () => {
          await Promise.all([fetchStockData(quoteSymbols), fetchAlertsAndInsider()]);
        }}
        sortBy={sortBy}
        sortOrder={sortOrder}
        setSort={(key, order) => {
          setSortBy(key);
          setSortOrder(order);
        }}
        onCopyAll={copyHoldingsToClipboard}
        copiedAll={copiedAll}
        onCopySingle={copySingleHolding}
        copiedTicker={copiedTicker}
        onQuickAdd={handleQuickAddStockTransaction}
        chart={{
          ticker: chartTicker,
          setTicker: setChartTicker,
          range: chartRange,
          setRange: setChartRange,
          data: chartData,
          loading: chartLoading,
        }}
        anomalies={activeAlerts}
        alerts={alerts}
        alertForm={{
          ticker: alertTicker,
          setTicker: setAlertTicker,
          price: alertPrice,
          setPrice: setAlertPrice,
          condition: alertCondition,
          setCondition: setAlertCondition,
          submit: handleAddAlert,
        }}
        onDeleteAlert={handleDeleteAlert}
        fairValueForm={{
          ticker: fvOverrideTicker,
          setTicker: setFvOverrideTicker,
          value: fvOverrideValue,
          setValue: setFvOverrideValue,
          submit: handleSaveFairValue,
        }}
        onRunAlertCheck={handleTriggerAlertCheck}
        txnForm={{
          targetPortfolio,
          setTargetPortfolio,
          ticker: tickerInput,
          setTicker: setTickerInput,
          type: transType,
          setType: setTransType,
          qty: qtyInput,
          setQty: setQtyInput,
          price: priceInput,
          setPrice: setPriceInput,
          date: dateInput,
          setDate: setDateInput,
          submit: handleAddTransaction,
        }}
        onDeleteTransaction={handleDeleteTransaction}
        importForm={{
          text: jsonText,
          setText: setJsonText,
          error: jsonError,
          submit: handleJsonImport,
        }}
        health={healthScoreDetails}
        allocations={allocations}
        insiderDeals={insiderAlerts}
        emailLogs={emailLogs}
        email={{
          address: emailAddress,
          setAddress: setEmailAddress,
          enabled: emailAlertsEnabled,
          setEnabled: setEmailAlertsEnabled,
          targets: targetAlertsEnabled,
          setTargets: setTargetAlertsEnabled,
          technical: technicalAlertsEnabled,
          setTechnical: setTechnicalAlertsEnabled,
          onSave: handleSaveEmailSettings,
        }}
      />
      {/* DESKTOP EXPERIENCE (hidden xl:flex xl:flex-col) */}
      <div className="hidden xl:flex xl:flex-col">

      {/* HEADER SECTION */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center border-b border-[var(--border)] pb-4 sm:pb-6 mb-6 sm:mb-8 gap-4">
        <div className="w-full lg:w-auto">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tighter">SCREENER</h1>
            <span className="text-[11px] sm:text-xs px-2 py-0.5 border border-[var(--border)] text-[var(--text-muted)] font-mono">IND_MARKET</span>
            <span className="text-[10px] px-1.5 py-0.5 bg-neutral-900 border border-[var(--border)] text-green-500 font-mono flex items-center gap-1">
              <Database className="w-2.5 h-2.5" /> NEON_CLOUD
            </span>
          </div>
          <p className="text-[var(--text-muted)] text-[11px] sm:text-xs mt-1">Stark high-contrast multi-portfolio holdings tracker & benchmark toolkit</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto">
          {/* Theme switcher toggle button */}
          <button
            onClick={toggleTheme}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 border border-[var(--border)] hover:border-[var(--foreground)] text-xs text-[var(--text-muted)] hover:text-[var(--foreground)] transition-all cursor-pointer font-mono"
            title="Toggle theme"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>LIGHT</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-indigo-500" />
                <span>DARK</span>
              </>
            )}
          </button>

          {/* Active User Widget & Explicit Logout Button */}
          <div className="flex items-center gap-2 border border-[var(--border)] bg-[var(--card-bg)] px-2.5 sm:px-3 py-1.5 font-mono text-xs text-[var(--text-muted)]">
            <User className="w-3.5 h-3.5 text-neutral-600" />
            <span className="font-bold text-[var(--foreground)] uppercase max-w-[100px] truncate">{currentUser.username}</span>
            <button
              onClick={handleLogout}
              className="ml-2 pl-2 border-l border-[var(--border)] text-red-500 hover:text-red-600 hover:underline font-bold transition-all flex items-center gap-1 cursor-pointer"
              title="Logout session"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">LOGOUT</span>
            </button>
          </div>

          {/* Portfolio Tabs Selector - horizontally scrollable on mobile */}
          <div className="flex border border-[var(--border)] rounded bg-black overflow-x-auto text-xs items-center max-w-full">
            <button
              onClick={() => setSelectedPortfolio('MASTER_ROLLUP')}
              className={`px-2.5 sm:px-3 py-1.5 sm:py-2 border-r border-[var(--border)] transition-colors font-semibold whitespace-nowrap ${isMaster ? 'bg-white text-black font-bold' : 'text-neutral-400 hover:text-white'}`}
            >
              Master Rollup
            </button>
            {Object.keys(portfolios).map((name) => (
              <div key={name} className="flex items-center border-r border-[var(--border)] bg-black text-xs whitespace-nowrap">
                <button
                  onClick={() => setSelectedPortfolio(name)}
                  className={`px-2.5 sm:px-3 py-1.5 sm:py-2 transition-colors ${selectedPortfolio === name ? 'bg-white text-black font-semibold' : 'text-neutral-400 hover:text-white'}`}
                >
                  {name}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeletePortfolio(name);
                  }}
                  className="px-1.5 py-1.5 sm:py-2 text-neutral-600 hover:text-red-500 transition-colors border-l border-neutral-900"
                  title={`Delete ${name}`}
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>

          <button
            onClick={() => {
              const name = prompt("Enter new portfolio name:");
              if (name && name.trim()) {
                handleCreatePortfolio(name);
              }
            }}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 border border-[var(--border)] hover:border-[var(--foreground)] text-xs text-[var(--text-muted)] hover:text-[var(--foreground)] transition-all cursor-pointer font-mono"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">+ Portfolio</span>
          </button>

          {/* Quick Search & Add Stock Button */}
          <button
            onClick={() => setShowSearchModal(true)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 bg-[var(--foreground)] text-[var(--background)] hover:opacity-90 text-xs font-mono font-bold transition-all cursor-pointer"
            title="Search stocks & view live price"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search Stock</span>
          </button>

          <button
            onClick={() => fetchStockData(quoteSymbols)}
            disabled={loading}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 border border-[var(--border)] hover:border-[var(--foreground)] text-xs transition-all disabled:opacity-50 font-mono cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          
          <button
            onClick={() => setShowJsonImport(!showJsonImport)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 border border-[var(--border)] hover:border-[var(--foreground)] text-xs transition-all font-mono cursor-pointer"
          >
            <FileCode className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Bulk Import</span>
            <span className="sm:hidden">Import</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="border border-red-900 bg-red-950/20 text-red-500 p-4 mb-6 text-sm flex items-center gap-2 font-mono">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* CORE HERO P&L CARDS */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-4 mb-4 sm:mb-8">
        <div className="border border-[var(--border)] bg-[var(--card-bg)] p-3 sm:p-4">
          <div className="text-[var(--text-muted)] text-[10px] sm:text-xs font-mono">TOTAL VALUE</div>
          <div className="text-lg sm:text-2xl font-bold mt-0.5 sm:mt-1 tracking-tight">₹{totals.currentValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
          <div className="text-[10px] sm:text-xs text-[var(--text-muted)] mt-1 sm:mt-2 font-mono truncate">Cost: ₹{totals.totalCost.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
        </div>

        <div className="border border-[var(--border)] bg-[var(--card-bg)] p-3 sm:p-4">
          <div className="text-[var(--text-muted)] text-[10px] sm:text-xs font-mono">TODAY'S PROFIT</div>
          <div className={`text-lg sm:text-2xl font-bold mt-0.5 sm:mt-1 tracking-tight flex items-center gap-0.5 ${totals.todayProfit >= 0 ? 'text-green-500' : 'text-red-500'}`}>
            {totals.todayProfit >= 0 ? '+' : ''}
            ₹{totals.todayProfit.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <div className={`text-[10px] sm:text-xs mt-1 sm:mt-2 font-semibold ${totals.todayReturn >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {totals.todayReturn >= 0 ? '+' : ''}{totals.todayReturn.toFixed(2)}%
          </div>
        </div>

        <div className="border border-[var(--border)] bg-[var(--card-bg)] p-3 sm:p-4">
          <div className="text-[var(--text-muted)] text-[10px] sm:text-xs font-mono">UNREALIZED P&L</div>
          <div className={`text-lg sm:text-2xl font-bold mt-0.5 sm:mt-1 tracking-tight flex items-center gap-0.5 ${totals.totalUnrealized >= 0 ? 'text-green-500' : 'text-red-500'}`}>
            {totals.totalUnrealized >= 0 ? '+' : ''}
            ₹{totals.totalUnrealized.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <div className={`text-[10px] sm:text-xs mt-1 sm:mt-2 font-semibold ${totals.unrealizedReturn >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {totals.unrealizedReturn >= 0 ? '+' : ''}{totals.unrealizedReturn.toFixed(2)}%
          </div>
        </div>

        <div className="border border-[var(--border)] bg-[var(--card-bg)] p-3 sm:p-4">
          <div className="text-[var(--text-muted)] text-[10px] sm:text-xs font-mono">REALIZED P&L</div>
          <div className={`text-lg sm:text-2xl font-bold mt-0.5 sm:mt-1 tracking-tight ${totals.totalRealized >= 0 ? 'text-green-500' : 'text-red-500'}`}>
            {totals.totalRealized >= 0 ? '+' : ''}
            ₹{totals.totalRealized.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] sm:text-xs text-[var(--text-muted)] mt-1 sm:mt-2 font-mono truncate">Locked gains</div>
        </div>

        <div className="border border-[var(--border)] bg-[var(--card-bg)] p-3 sm:p-4 col-span-2 lg:col-span-1">
          <div className="text-[var(--text-muted)] text-[10px] sm:text-xs font-mono">PORTFOLIO VOLATILITY (BETA)</div>
          <div className="text-lg sm:text-2xl font-bold mt-0.5 sm:mt-1 tracking-tight flex items-center gap-2">
            {totals.portfolioBeta !== null ? totals.portfolioBeta.toFixed(2) : 'N/A'}
            {totals.portfolioBeta !== null && (
              <span className="text-[9px] sm:text-xs font-mono px-1 py-0.5 border border-[var(--border)] text-[var(--text-muted)]">
                {totals.portfolioBeta > 1.0 ? 'HIGH_VOL' : totals.portfolioBeta < 1.0 ? 'STABLE' : 'MARKET'}
              </span>
            )}
          </div>
          <div className="text-[10px] sm:text-xs text-[var(--text-muted)] mt-1 sm:mt-2">vs Nifty 50</div>
        </div>
      </section>


      {/* BULK IMPORT POPUP PANEL */}
      {showJsonImport && (
        <section className="border border-[var(--border)] bg-[var(--card-bg)] p-6 mb-8 max-w-xl animate-in fade-in-50 duration-200">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-bold tracking-tight uppercase font-mono">Bulk Import Transactions</h3>
            <button onClick={() => setShowJsonImport(false)} className="text-[var(--text-muted)] hover:text-[var(--foreground)] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2 mb-4">
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Paste raw transaction JSON arrays below. The data will merge into your Neon cloud database automatically.
            </p>
            <button
              type="button"
              onClick={() => {
                const sample = `[\n  {\n    "portfolio": "Retirement",\n    "ticker": "TCS.NS",\n    "type": "BUY",\n    "quantity": 10,\n    "price": 3450.00,\n    "date": "2026-05-15"\n  },\n  {\n    "portfolio": "Trading Alpha",\n    "ticker": "INFY.NS",\n    "type": "SELL",\n    "quantity": 5,\n    "price": 1620.50,\n    "date": "2026-05-20"\n  }\n]`;
                setJsonText(sample);
                navigator.clipboard.writeText(sample);
              }}
              className="text-[10px] px-2 py-1 shrink-0 border border-[var(--border)] hover:border-[var(--foreground)] text-[var(--text-muted)] hover:text-[var(--foreground)] font-mono transition-all cursor-pointer rounded uppercase"
              title="Copy JSON sample to clipboard and insert it in the input area below"
            >
              Copy & Use Sample
            </button>
          </div>
          <form onSubmit={handleJsonImport}>
            <textarea
              className="w-full h-40 bg-[var(--background)] border border-[var(--border)] p-3 font-mono text-xs text-[var(--foreground)] placeholder-neutral-500 focus:border-[var(--border-active)] focus:outline-none mb-3"
              placeholder={`[\n  {\n    "portfolio": "Retirement",\n    "ticker": "TCS.NS",\n    "type": "BUY",\n    "quantity": 10,\n    "price": 3450.00,\n    "date": "2026-05-15"\n  },\n  {\n    "portfolio": "Trading Alpha",\n    "ticker": "INFY.NS",\n    "type": "SELL",\n    "quantity": 5,\n    "price": 1620.50,\n    "date": "2026-05-20"\n  }\n]`}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
            />
            {jsonError && (
              <div className="text-xs text-red-500 font-mono mb-3">{jsonError}</div>
            )}
            <div className="flex gap-2 justify-end font-mono">
              <button
                type="button"
                onClick={() => setShowJsonImport(false)}
                className="px-4 py-2 border border-[var(--border)] hover:border-[var(--foreground)] text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 bg-[var(--foreground)] text-[var(--background)] hover:opacity-90 text-xs font-semibold cursor-pointer"
              >
                Import to DB
              </button>
            </div>
          </form>
        </section>
      )}

      {/* MAIN TWO COLUMN GRID */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        
        {/* LEFT COLUMN: HOLDINGS & TRANSACTIONS */}
        <div className="xl:col-span-2 flex flex-col gap-8">
          
          {/* ACTIVE HOLDINGS TABLE */}
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
              <div>
                <h2 className="text-base sm:text-lg font-bold tracking-tight uppercase font-mono">
                  {isMaster ? 'Cross-Portfolio Rollup' : `${selectedPortfolio} Holdings`}
                </h2>
                <p className="text-[var(--text-muted)] text-[11px] sm:text-xs mt-0.5">Active holdings and financial returns</p>
              </div>

              {/* Dynamic metric config toggle */}
              <div ref={metricDropdownRef} className="flex items-center gap-2 relative self-end sm:self-auto">
                <button
                  onClick={copyHoldingsToClipboard}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 border border-[var(--border)] hover:border-[var(--foreground)] text-xs font-mono cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedAll ? 'Copied!' : 'Copy All'}
                </button>

                <button
                  onClick={() => setShowMetricConfig(!showMetricConfig)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 border border-[var(--border)] hover:border-[var(--foreground)] text-xs font-mono cursor-pointer transition-colors ${showMetricConfig ? 'bg-[var(--foreground)] text-[var(--background)]' : ''}`}
                >
                  <Settings className="w-3.5 h-3.5" />
                  Metrics
                </button>

                {showMetricConfig && (
                  <div className="absolute right-0 top-full mt-2 w-64 border border-[var(--border)] bg-[var(--background)] p-4 z-50 shadow-2xl animate-in fade-in-50 duration-150">
                    <div className="flex items-center justify-between pb-2 mb-3 border-b border-[var(--border)]">
                      <div className="text-xs font-bold font-mono text-[var(--foreground)]">VISIBLE COLUMNS</div>
                      <button
                        onClick={() => setShowMetricConfig(false)}
                        className="p-1 hover:bg-neutral-800 text-[var(--text-muted)] hover:text-white rounded transition-colors cursor-pointer"
                        title="Close metrics menu"
                        aria-label="Close"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-col gap-2.5 max-h-64 overflow-y-auto pr-1">
                      {DEFAULT_METRIC_OPTIONS.map((m) => (
                        <label key={m.key} className="flex items-center gap-2 text-xs cursor-pointer hover:text-[var(--foreground)] text-[var(--text-muted)] select-none">
                          <input
                            type="checkbox"
                            checked={visibleMetrics.includes(m.key)}
                            onChange={() => toggleMetric(m.key)}
                            className="rounded-none bg-black border-[var(--border)] text-white accent-white focus:ring-0 w-3.5 h-3.5 cursor-pointer"
                          />
                          <span>{m.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-[var(--border)] flex justify-between items-center text-[10px] font-mono text-[var(--text-muted)]">
                      <span>{visibleMetrics.length} of {DEFAULT_METRIC_OPTIONS.length} active</span>
                      <button
                        type="button"
                        onClick={() => setShowMetricConfig(false)}
                        className="px-2.5 py-1 bg-[var(--foreground)] text-[var(--background)] font-bold uppercase hover:opacity-90 transition-opacity cursor-pointer text-xs"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="block sm:hidden text-[10px] font-mono text-[var(--text-muted)] mb-2 flex items-center gap-1">
              <span>← Swipe table horizontally to view all metrics →</span>
            </div>

            <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
              <table className="w-full text-left text-xs border-collapse min-w-[900px]" style={{ tableLayout: 'fixed' }}>
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--text-muted)] font-mono uppercase select-none">
                    <th 
                      onClick={() => toggleSort('ticker')} 
                      className="py-3 pr-4 font-semibold cursor-pointer hover:text-white relative group"
                      style={{ width: columnWidths.ticker }}
                    >
                      <span className="flex items-center gap-1">TICKER {sortBy === 'ticker' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                      <div 
                        onMouseDown={(e) => handleResizeStart('ticker', e)}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                      />
                    </th>
                    <th 
                      onClick={() => toggleSort('quantity')} 
                      className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                      style={{ width: columnWidths.quantity }}
                    >
                      <span className="flex items-center justify-end gap-1">QUANTITY {sortBy === 'quantity' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                      <div 
                        onMouseDown={(e) => handleResizeStart('quantity', e)}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                      />
                    </th>
                    <th 
                      onClick={() => toggleSort('avgCost')} 
                      className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                      style={{ width: columnWidths.avgCost }}
                    >
                      <span className="flex items-center justify-end gap-1">AVG COST {sortBy === 'avgCost' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                      <div 
                        onMouseDown={(e) => handleResizeStart('avgCost', e)}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                      />
                    </th>
                    <th 
                      onClick={() => toggleSort('price')} 
                      className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                      style={{ width: columnWidths.price }}
                    >
                      <span className="flex items-center justify-end gap-1">PRICE {sortBy === 'price' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                      <div 
                        onMouseDown={(e) => handleResizeStart('price', e)}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                      />
                    </th>
                    {visibleMetrics.includes('signal') && (
                      <th 
                        onClick={() => toggleSort('signal')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.signal }}
                        title="Momentum signal: percentile rank among liquid NSE stocks (backtested 2006–2026)"
                      >
                        <span className="flex items-center justify-end gap-1">SIGNAL {sortBy === 'signal' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('signal', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    {visibleMetrics.includes('buySellSuggestion') && (
                      <th 
                        onClick={() => toggleSort('buySellSuggestion')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.buySellSuggestion }}
                      >
                        <span className="flex items-center justify-end gap-1">VALUATION / ACTION {sortBy === 'buySellSuggestion' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('buySellSuggestion', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    {visibleMetrics.includes('pbRatio') && (
                      <th 
                        onClick={() => toggleSort('pbRatio')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.pbRatio }}
                      >
                        <span className="flex items-center justify-end gap-1">P/B RATIO {sortBy === 'pbRatio' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('pbRatio', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    {visibleMetrics.includes('industryPb') && (
                      <th 
                        onClick={() => toggleSort('industryPb')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.industryPb }}
                      >
                        <span className="flex items-center justify-end gap-1">IND P/B {sortBy === 'industryPb' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('industryPb', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    {visibleMetrics.includes('roce') && (
                      <th 
                        onClick={() => toggleSort('roce')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.roce }}
                      >
                        <span className="flex items-center justify-end gap-1">ROCE (%) {sortBy === 'roce' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('roce', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    {visibleMetrics.includes('roc') && (
                      <th 
                        onClick={() => toggleSort('roc')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.roc }}
                      >
                        <span className="flex items-center justify-end gap-1">ROC (%) {sortBy === 'roc' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('roc', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    {visibleMetrics.includes('beta') && (
                      <th 
                        onClick={() => toggleSort('beta')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.beta }}
                      >
                        <span className="flex items-center justify-end gap-1">BETA {sortBy === 'beta' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('beta', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    {visibleMetrics.includes('peRatio') && (
                      <th 
                        onClick={() => toggleSort('peRatio')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.peRatio }}
                      >
                        <span className="flex items-center justify-end gap-1">P/E {sortBy === 'peRatio' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('peRatio', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    {visibleMetrics.includes('dividendYield') && (
                      <th 
                        onClick={() => toggleSort('dividendYield')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.dividendYield }}
                      >
                        <span className="flex items-center justify-end gap-1">DIV YIELD {sortBy === 'dividendYield' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('dividendYield', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    {visibleMetrics.includes('debtToEquity') && (
                      <th 
                        onClick={() => toggleSort('debtToEquity')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.debtToEquity }}
                      >
                        <span className="flex items-center justify-end gap-1">D/E {sortBy === 'debtToEquity' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('debtToEquity', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    {visibleMetrics.includes('profitMargin') && (
                      <th 
                        onClick={() => toggleSort('profitMargin')} 
                        className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                        style={{ width: columnWidths.profitMargin }}
                      >
                        <span className="flex items-center justify-end gap-1">MARGIN {sortBy === 'profitMargin' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                        <div 
                          onMouseDown={(e) => handleResizeStart('profitMargin', e)}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                        />
                      </th>
                    )}
                    <th 
                      onClick={() => toggleSort('unrealizedPl')} 
                      className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                      style={{ width: columnWidths.unrealizedPl }}
                    >
                      <span className="flex items-center justify-end gap-1">UNREALIZED P&L {sortBy === 'unrealizedPl' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                      <div 
                        onMouseDown={(e) => handleResizeStart('unrealizedPl', e)}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                      />
                    </th>
                    <th 
                      onClick={() => toggleSort('currentValue')} 
                      className="py-3 pl-4 font-semibold text-right cursor-pointer hover:text-white relative group"
                      style={{ width: columnWidths.currentValue }}
                    >
                      <span className="flex items-center justify-end gap-1">MARKET VALUE {sortBy === 'currentValue' ? (sortOrder === 'asc' ? '↑' : '↓') : <ArrowUpDown className="w-3 h-3 text-neutral-600" />}</span>
                      <div 
                        onMouseDown={(e) => handleResizeStart('currentValue', e)}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-neutral-500 bg-transparent z-10"
                      />
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {sortedHoldings.length === 0 ? (
                    <tr>
                      <td colSpan={30} className="py-8 text-center text-[var(--text-muted)] font-mono">
                        No transactions registered yet. Log shares below or sync offline sheets.
                      </td>
                    </tr>
                  ) : (
                    sortedHoldings.map((h) => {
                      const isUp = h.unrealizedPl >= 0;
                      return (
                        <tr
                          key={h.ticker}
                          onClick={() => {
                            setChartTicker(h.ticker);
                          }}
                          className={`hover:opacity-90 transition-colors cursor-pointer group ${chartTicker === h.ticker ? 'bg-[var(--border)]/10 font-bold' : ''}`}
                        >
                          <td className="py-3 pr-4 font-bold border-r border-[var(--border)]/50 relative group/cell">
                            <div className="flex items-center justify-between gap-1.5 w-full">
                              <div className="truncate">
                                <span className="group-hover:underline">{h.ticker}</span>
                                <div className="text-[10px] text-[var(--text-muted)] font-normal truncate max-w-[120px]">{h.quote.name || 'Stock'}</div>
                              </div>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copySingleHolding(h);
                                }}
                                className="opacity-0 group-hover/cell:opacity-100 p-1 hover:text-white text-[var(--text-muted)] transition-opacity cursor-pointer flex-shrink-0"
                                title="Copy details"
                              >
                                {copiedTicker === h.ticker ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono">{h.quantity}</td>
                          <td className="py-3 px-4 text-right font-mono">₹{h.avgCost.toFixed(2)}</td>
                          <td className="py-3 px-4 text-right font-mono">
                            ₹{h.currentPrice.toFixed(2)}
                            {h.quote.changePercent !== undefined && (
                              <div className={`text-[10px] ${h.quote.changePercent >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                {h.quote.changePercent >= 0 ? '+' : ''}{h.quote.changePercent.toFixed(2)}%
                              </div>
                            )}
                          </td>
                          
                          {/* Dynamic Metric Columns */}
                          {visibleMetrics.includes('signal') && (() => {
                            const sig = signalFor(signals, h.ticker);
                            const tone = sig ? LABEL_META[sig.label].tone : 'neutral';
                            const cls = tone === 'gain' ? 'border-green-800 text-green-500 bg-green-950/20' : tone === 'info' ? 'border-indigo-800 text-indigo-400 bg-indigo-950/20' : tone === 'warn' ? 'border-amber-800 text-amber-500 bg-amber-950/20' : tone === 'loss' ? 'border-red-800 text-red-500 bg-red-950/20' : 'border-neutral-700 text-neutral-400';
                            return (
                              <td className="py-3 px-4 text-right font-mono font-semibold">
                                {sig ? (
                                  <span className={`px-2 py-0.5 border text-[11px] font-bold ${cls}`} title={`Top ${Math.round((1 - sig.score) * 100)}% on momentum${sig.outside ? ' (ranked against the signal universe)' : ''}`}>
                                    {sig.label} {Math.round(sig.score * 100)}
                                  </span>
                                ) : (
                                  <span className="text-neutral-600 text-[11px]">—</span>
                                )}
                              </td>
                            );
                          })()}
                          {visibleMetrics.includes('buySellSuggestion') && (
                            <td className="py-3 px-4 text-right font-mono text-[11px]">
                              <div className="font-semibold text-white">FV: {h.fairValue !== null && h.fairValue !== undefined ? `₹${h.fairValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '-'}</div>
                              <div className="text-[9px] text-[var(--text-muted)]">MoS: {h.marginOfSafety !== null && h.marginOfSafety !== undefined ? `${h.marginOfSafety.toFixed(1)}%` : '-'}</div>
                              <span className={`inline-block text-[8px] font-bold px-1.5 py-0.25 mt-1 border ${
                                h.action === 'STRONG BUY' ? 'border-emerald-500 bg-emerald-950/30 text-emerald-400 font-extrabold' : 
                                h.action === 'ACCUMULATE' ? 'border-green-800 bg-green-950/20 text-green-500' : 
                                h.action === 'STRONG SELL' ? 'border-rose-500 bg-rose-950/30 text-rose-400 font-extrabold' : 
                                h.action === 'REDUCE' ? 'border-red-800 bg-red-950/20 text-red-500' : 
                                'border-neutral-700 bg-neutral-900/50 text-neutral-400'
                              }`}>
                                {h.action}
                              </span>
                            </td>
                          )}
                          {visibleMetrics.includes('pbRatio') && (
                            <td className="py-3 px-4 text-right font-mono text-[var(--text-muted)]">
                              {h.quote.pbRatio !== null && h.quote.pbRatio !== undefined ? h.quote.pbRatio.toFixed(2) : '-'}
                            </td>
                          )}
                          {visibleMetrics.includes('industryPb') && (
                            <td className="py-3 px-4 text-right font-mono text-[var(--text-muted)]">
                              {h.quote.industryPb !== null && h.quote.industryPb !== undefined ? h.quote.industryPb.toFixed(2) : '-'}
                            </td>
                          )}
                          {visibleMetrics.includes('roce') && (
                            <td className="py-3 px-4 text-right font-mono text-[var(--text-muted)]">
                              {h.quote.roce !== null && h.quote.roce !== undefined ? `${h.quote.roce}%` : '-'}
                            </td>
                          )}
                          {visibleMetrics.includes('roc') && (
                            <td className="py-3 px-4 text-right font-mono text-[var(--text-muted)]">
                              {h.quote.roc !== null && h.quote.roc !== undefined ? `${h.quote.roc}%` : '-'}
                            </td>
                          )}
                          {visibleMetrics.includes('beta') && (
                            <td className="py-3 px-4 text-right font-mono text-[var(--text-muted)]">
                              {h.quote.beta !== null && h.quote.beta !== undefined ? h.quote.beta.toFixed(2) : '-'}
                            </td>
                          )}
                          {visibleMetrics.includes('peRatio') && (
                            <td className="py-3 px-4 text-right font-mono text-[var(--text-muted)]">
                              {h.quote.peRatio !== null && h.quote.peRatio !== undefined ? h.quote.peRatio.toFixed(2) : '-'}
                            </td>
                          )}
                          {visibleMetrics.includes('dividendYield') && (
                            <td className="py-3 px-4 text-right font-mono text-[var(--text-muted)]">
                              {h.quote.dividendYield !== null && h.quote.dividendYield !== undefined ? `${h.quote.dividendYield.toFixed(2)}%` : '-'}
                            </td>
                          )}
                          {visibleMetrics.includes('debtToEquity') && (
                            <td className="py-3 px-4 text-right font-mono text-[var(--text-muted)]">
                              {h.quote.debtToEquity !== null && h.quote.debtToEquity !== undefined ? `${h.quote.debtToEquity.toFixed(1)}` : '-'}
                            </td>
                          )}
                          {visibleMetrics.includes('profitMargin') && (
                            <td className="py-3 px-4 text-right font-mono text-[var(--text-muted)]">
                              {h.quote.profitMargin !== null && h.quote.profitMargin !== undefined ? `${h.quote.profitMargin.toFixed(1)}%` : '-'}
                            </td>
                          )}

                          <td className={`py-3 px-4 text-right font-mono font-semibold ${isUp ? 'text-green-500' : 'text-red-500'}`}>
                            {isUp ? '+' : ''}₹{h.unrealizedPl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            <div className="text-[10px]">
                              {isUp ? '+' : ''}{h.unrealizedReturn.toFixed(2)}%
                            </div>
                          </td>
                          <td className="py-3 pl-4 text-right font-mono font-bold">
                            ₹{h.currentValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* HISTORICAL BENCHMARK CHART */}
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
              <div>
                <h2 className="text-base sm:text-lg font-bold tracking-tight uppercase font-mono flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" />
                  NIFTY 50 BENCHMARKING
                </h2>
                <p className="text-[var(--text-muted)] text-xs mt-1">
                  Comparing <span className="text-[var(--foreground)] font-semibold">{chartTicker}</span> vs Nifty 50 Benchmark (`^NSEI`)
                </p>
              </div>

              {/* Time Horizon Selection */}
              <div className="flex border border-[var(--border)] bg-black overflow-hidden text-xs rounded font-mono shrink-0">
                {['1W', '1M', '6M', '1Y'].map((range) => (
                  <button
                    key={range}
                    onClick={() => setChartRange(range)}
                    className={`px-2.5 sm:px-3 py-1 sm:py-1.5 transition-colors text-xs ${chartRange === range ? 'bg-white text-black font-semibold' : 'text-neutral-400 hover:text-white'}`}
                  >
                    {range}
                  </button>
                ))}
              </div>
            </div>

            {chartLoading ? (
              <div className="h-64 sm:h-72 flex justify-center items-center font-mono text-xs text-[var(--text-muted)]">
                Fetching chart records...
              </div>
            ) : chartData.length === 0 ? (
              <div className="h-64 sm:h-72 flex justify-center items-center font-mono text-xs text-[var(--text-muted)] border border-dashed border-[var(--border)]">
                Select a holding from the table to load comparison analytics.
              </div>
            ) : (
              <div className="relative w-full h-[260px] sm:h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid stroke="#161616" strokeDasharray="3 3" />
                    <XAxis 
                      dataKey="label" 
                      stroke="#404040" 
                      tick={{ fill: '#888888', fontSize: 10 }}
                      dy={10} 
                    />
                    <YAxis 
                      stroke="#404040" 
                      tickFormatter={(val) => `${val}%`}
                      tick={{ fill: '#888888', fontSize: 10 }}
                      dx={-10}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#000', borderColor: '#262626', color: '#fff', fontSize: 11 }}
                      labelClassName="font-mono text-neutral-500"
                    />
                    <Legend wrapperStyle={{ fontSize: 10, fontFamily: 'monospace', paddingTop: 10 }} />
                    <Line 
                      type="monotone" 
                      dataKey="stockReturn" 
                      name={chartTicker} 
                      stroke={theme === 'dark' ? '#ffffff' : '#0f172a'} 
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="benchmarkReturn" 
                      name="Nifty 50" 
                      stroke="#888888" 
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* DETAILED TRANSACTION LOG */}
          {!isMaster && (
            <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-base sm:text-lg font-bold tracking-tight uppercase font-mono">
                  {selectedPortfolio} Logged Transactions
                </h2>
                <span className="sm:hidden text-[10px] font-mono text-[var(--text-muted)]">← Scroll →</span>
              </div>
              <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
                <table className="w-full text-left text-xs border-collapse min-w-[600px]">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--text-muted)] font-mono">
                      <th className="py-2.5 font-normal">DATE</th>
                      <th className="py-2.5 px-4 font-normal">SYMBOL</th>
                      <th className="py-2.5 px-4 font-normal text-right">TYPE</th>
                      <th className="py-2.5 px-4 font-normal text-right">QTY</th>
                      <th className="py-2.5 px-4 font-normal text-right">PRICE</th>
                      <th className="py-2.5 px-4 font-normal text-right">TOTAL</th>
                      <th className="py-2.5 pl-4 font-normal text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] font-mono">
                    {portfolios[selectedPortfolio]?.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-neutral-700">No transactions recorded for this account.</td>
                      </tr>
                    ) : (
                      portfolios[selectedPortfolio]?.map((t) => (
                        <tr key={t.id} className="hover:opacity-90">
                          <td className="py-2.5 text-[var(--text-muted)]">{t.date}</td>
                          <td className="py-2.5 px-4 font-bold">{t.ticker}</td>
                          <td className="py-2.5 px-4 text-right">
                            <span className={`px-1.5 py-0.5 border text-[10px] font-bold ${t.type === 'BUY' ? 'border-green-900 text-green-500 bg-green-950/10' : 'border-red-900 text-red-500 bg-red-950/10'}`}>
                              {t.type}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right">{t.quantity}</td>
                          <td className="py-2.5 px-4 text-right">₹{t.price.toFixed(2)}</td>
                          <td className="py-2.5 px-4 text-right">₹{(t.quantity * t.price).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                          <td className="py-2.5 pl-4 text-right">
                            <button
                              onClick={() => handleDeleteTransaction(t.id)}
                              className="text-[var(--text-muted)] hover:text-red-500 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: ACTIONS, ALLOCATIONS & ALERTS */}
        <div className="flex flex-col gap-6 sm:gap-8">
          
          {/* MANAGE PORTFOLIOS & ADD TRANSACTIONS */}
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4 sm:p-6">
            <h2 className="text-sm font-bold tracking-tight uppercase font-mono mb-4 border-b border-[var(--border)] pb-2">ADD TRANSACTION</h2>
            <form onSubmit={handleAddTransaction} className="flex flex-col gap-4 text-xs">
              <div className="flex flex-col gap-1.5">
                <label className="text-[var(--text-muted)] font-mono">PORTFOLIO TARGET</label>
                <select
                  value={targetPortfolio}
                  onChange={(e) => setTargetPortfolio(e.target.value)}
                  className="bg-[var(--background)] border border-[var(--border)] p-2.5 text-[var(--foreground)] focus:outline-none focus:border-[var(--border-active)] rounded-none"
                  style={{ colorScheme: theme }}
                >
                  {Object.keys(portfolios).map((name) => (
                    <option key={name} value={name} className="bg-[var(--card-bg)] text-[var(--foreground)]">{name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[var(--text-muted)] font-mono">TICKER (E.G. TCS)</label>
                  <input
                    type="text"
                    required
                    placeholder="RELIANCE"
                    value={tickerInput}
                    onChange={(e) => setTickerInput(e.target.value)}
                    className="bg-[var(--background)] border border-[var(--border)] p-2.5 text-[var(--foreground)] uppercase placeholder-neutral-500 focus:outline-none focus:border-[var(--border-active)]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[var(--text-muted)] font-mono">TYPE</label>
                  <div className="flex border border-[var(--border)] overflow-hidden rounded">
                    <button
                      type="button"
                      onClick={() => setTransType('BUY')}
                      className={`flex-1 py-2 font-semibold text-center cursor-pointer transition-colors ${transType === 'BUY' ? 'bg-[var(--foreground)] text-[var(--background)]' : 'bg-[var(--background)] text-[var(--text-muted)] hover:text-[var(--foreground)]'}`}
                    >
                      BUY
                    </button>
                    <button
                      type="button"
                      onClick={() => setTransType('SELL')}
                      className={`flex-1 py-2 font-semibold text-center cursor-pointer transition-colors ${transType === 'SELL' ? 'bg-[var(--foreground)] text-[var(--background)]' : 'bg-[var(--background)] text-[var(--text-muted)] hover:text-[var(--foreground)]'}`}
                    >
                      SELL
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[var(--text-muted)] font-mono">QUANTITY</label>
                  <input
                    type="number"
                    required
                    step="any"
                    placeholder="10"
                    value={qtyInput}
                    onChange={(e) => setQtyInput(e.target.value)}
                    className="bg-[var(--background)] border border-[var(--border)] p-2.5 text-[var(--foreground)] placeholder-neutral-500 focus:outline-none focus:border-[var(--border-active)]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[var(--text-muted)] font-mono">PRICE (₹)</label>
                  <input
                    type="number"
                    required
                    step="any"
                    placeholder="2500"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    className="bg-[var(--background)] border border-[var(--border)] p-2.5 text-[var(--foreground)] placeholder-neutral-500 focus:outline-none focus:border-[var(--border-active)]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[var(--text-muted)] font-mono">DATE</label>
                <input
                  type="date"
                  required
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="bg-[var(--background)] border border-[var(--border)] p-2.5 text-[var(--foreground)] focus:outline-none focus:border-[var(--border-active)]"
                  style={{ colorScheme: theme }}
                />
              </div>

              <button
                type="submit"
                disabled={loading || Object.keys(portfolios).length === 0}
                className="bg-[var(--foreground)] text-[var(--background)] hover:opacity-90 cursor-pointer transition-colors py-2.5 font-bold tracking-tight uppercase disabled:opacity-50"
              >
                Log Transaction
              </button>
            </form>

            {/* CREATE PORTFOLIO SUB-SECTION */}
            <h2 className="text-sm font-bold tracking-tight uppercase font-mono mt-8 mb-4 border-b border-[var(--border)] pb-2">CREATE NEW PORTFOLIO</h2>
            <form onSubmit={handleCreatePortfolioSubmit} className="flex gap-2 text-xs">
              <input
                type="text"
                required
                placeholder="e.g. Mutual Funds"
                value={newPortfolioName}
                onChange={(e) => setNewPortfolioName(e.target.value)}
                className="bg-[var(--background)] border border-[var(--border)] p-2.5 text-[var(--foreground)] flex-1 placeholder-neutral-500 focus:outline-none focus:border-[var(--border-active)]"
              />
              <button
                type="submit"
                className="px-4 bg-[var(--foreground)] text-[var(--background)] hover:opacity-90 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New
              </button>
            </form>
          </div>

          {/* TABBED ADDITIONAL METRICS & ENGINE CONTROL PANEL */}
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4 sm:p-6">
            {/* Tabs selector */}
            <div className="flex border border-[var(--border)] bg-black text-xs font-mono mb-4 sm:mb-6 overflow-x-auto">
              <button
                onClick={() => setActiveRightTab('HEALTH')}
                className={`flex-1 min-w-[65px] py-2 text-center transition-colors font-bold text-[11px] sm:text-xs ${activeRightTab === 'HEALTH' ? 'bg-white text-black font-bold' : 'text-neutral-500 hover:text-white'}`}
              >
                HEALTH
              </button>
              <button
                onClick={() => setActiveRightTab('ALERTS')}
                className={`flex-1 min-w-[65px] py-2 text-center transition-colors font-bold text-[11px] sm:text-xs ${activeRightTab === 'ALERTS' ? 'bg-white text-black font-bold' : 'text-neutral-500 hover:text-white'}`}
              >
                ALERTS
              </button>
              <button
                onClick={() => setActiveRightTab('INSIDER')}
                className={`flex-1 min-w-[65px] py-2 text-center transition-colors font-bold text-[11px] sm:text-xs ${activeRightTab === 'INSIDER' ? 'bg-white text-black font-bold' : 'text-neutral-500 hover:text-white'}`}
              >
                INSIDER
              </button>
              <button
                onClick={() => setActiveRightTab('EMAILS')}
                className={`flex-1 min-w-[65px] py-2 text-center transition-colors font-bold text-[11px] sm:text-xs ${activeRightTab === 'EMAILS' ? 'bg-white text-black font-bold' : 'text-neutral-500 hover:text-white'}`}
              >
                MAILS
              </button>
            </div>

            {/* TAB CONTENT: HEALTH */}
            {activeRightTab === 'HEALTH' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-sm font-bold tracking-tight uppercase font-mono mb-4 border-b border-[var(--border)] pb-2 flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-green-500" />
                    Portfolio Health Score
                  </h3>
                  
                  {/* Big score representation */}
                  <div className="flex items-center gap-4 border border-[var(--border)] p-4 bg-neutral-900/20 mb-4">
                    <div className="text-3xl font-black font-mono bg-white text-black px-3 py-1">
                      {healthScoreDetails.score}
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--text-muted)] font-bold uppercase">PORTFOLIO HEALTH STATUS</div>
                      <div className="text-xs font-bold font-mono">
                        {healthScoreDetails.score >= 80 ? 'EXCELLENT' : healthScoreDetails.score >= 60 ? 'HEALTHY' : 'NEEDS ADJUSTMENT'}
                      </div>
                    </div>
                  </div>

                  {/* Components */}
                  <div className="flex flex-col gap-3 text-xs font-mono">
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">ROCE Quality</span>
                      <span className="font-bold">{healthScoreDetails.roce}/100</span>
                    </div>
                    <div className="w-full bg-neutral-900 h-1">
                      <div style={{ width: `${healthScoreDetails.roce}%` }} className="bg-[var(--foreground)] h-full" />
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Valuation Score</span>
                      <span className="font-bold">{healthScoreDetails.valuation}/100</span>
                    </div>
                    <div className="w-full bg-neutral-900 h-1">
                      <div style={{ width: `${healthScoreDetails.valuation}%` }} className="bg-[var(--foreground)] h-full" />
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Diversification Score</span>
                      <span className="font-bold">{healthScoreDetails.diversification}/100</span>
                    </div>
                    <div className="w-full bg-neutral-900 h-1">
                      <div style={{ width: `${healthScoreDetails.diversification}%` }} className="bg-[var(--foreground)] h-full" />
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Momentum Score</span>
                      <span className="font-bold">{healthScoreDetails.momentum}/100</span>
                    </div>
                    <div className="w-full bg-neutral-900 h-1">
                      <div style={{ width: `${healthScoreDetails.momentum}%` }} className="bg-[var(--foreground)] h-full" />
                    </div>
                  </div>
                </div>

                {/* Market Cap Size Breakdown */}
                <div className="border-t border-[var(--border)] pt-4">
                  <div className="text-[10px] text-[var(--text-muted)] font-bold font-mono tracking-wider mb-3">INR MARKET CAP ALLOCATIONS</div>
                  <div className="flex h-4 border border-[var(--border)] overflow-hidden font-mono text-[9px] font-bold text-center">
                    {allocations.large > 0 && (
                      <div style={{ width: `${allocations.large}%` }} className="bg-[var(--foreground)] text-[var(--background)] flex items-center justify-center truncate">
                        LARGE ({allocations.large.toFixed(0)}%)
                      </div>
                    )}
                    {allocations.mid > 0 && (
                      <div style={{ width: `${allocations.mid}%` }} className="bg-neutral-500 text-white flex items-center justify-center truncate">
                        MID ({allocations.mid.toFixed(0)}%)
                      </div>
                    )}
                    {allocations.small > 0 && (
                      <div style={{ width: `${allocations.small}%` }} className="bg-neutral-800 text-neutral-400 flex items-center justify-center truncate">
                        SMALL ({allocations.small.toFixed(0)}%)
                      </div>
                    )}
                    {allocations.large === 0 && allocations.mid === 0 && allocations.small === 0 && (
                      <div className="w-full bg-neutral-950 text-neutral-700 flex items-center justify-center">NO DATA</div>
                    )}
                  </div>
                </div>

                {/* Sector Diversification list */}
                <div className="border-t border-[var(--border)] pt-4">
                  <div className="text-[10px] text-[var(--text-muted)] font-bold font-mono tracking-wider mb-3">SECTOR WEIGHTS</div>
                  <div className="flex flex-col gap-2.5 max-h-60 overflow-y-auto">
                    {allocations.sectors.length === 0 ? (
                      <div className="text-xs text-[var(--text-muted)] font-mono">No sector holdings identified.</div>
                    ) : (
                      allocations.sectors.map((s) => (
                        <div key={s.name} className="text-xs font-mono">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[var(--text-muted)] font-bold">{s.name}</span>
                            <span className="text-[var(--text-muted)] font-semibold">{s.percentage.toFixed(1)}%</span>
                          </div>
                          <div className="w-full bg-neutral-900 h-1">
                            <div style={{ width: `${s.percentage}%` }} className="bg-[var(--foreground)] h-full" />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: ALERTS */}
            {activeRightTab === 'ALERTS' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-sm font-bold tracking-tight uppercase font-mono mb-4 border-b border-[var(--border)] pb-2 flex items-center gap-1.5">
                    <Bell className="w-4 h-4 text-amber-500" />
                    Target Price & Custom FV
                  </h3>

                  {/* Add target alert form */}
                  <form onSubmit={handleAddAlert} className="flex flex-col gap-2.5 mb-6 text-xs font-mono border border-[var(--border)] p-3 bg-neutral-900/10">
                    <div className="font-bold text-[var(--text-muted)] uppercase text-[10px]">Set Price Target Alert</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        placeholder="TICKER"
                        value={alertTicker}
                        onChange={(e) => setAlertTicker(e.target.value)}
                        className="bg-[var(--background)] border border-[var(--border)] p-2 text-white w-24 uppercase focus:outline-none"
                      />
                      <input
                        type="number"
                        step="any"
                        required
                        placeholder="PRICE"
                        value={alertPrice}
                        onChange={(e) => setAlertPrice(e.target.value)}
                        className="bg-[var(--background)] border border-[var(--border)] p-2 text-white flex-1 focus:outline-none"
                      />
                      <select
                        value={alertCondition}
                        onChange={(e) => setAlertCondition(e.target.value as 'ABOVE' | 'BELOW')}
                        className="bg-[var(--background)] border border-[var(--border)] p-2 text-white font-mono focus:outline-none"
                      >
                        <option value="ABOVE">ABOVE</option>
                        <option value="BELOW">BELOW</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="bg-white text-black hover:bg-neutral-200 py-2 font-bold uppercase transition-all cursor-pointer"
                    >
                      Add Price Target Alert
                    </button>
                  </form>

                  {/* Custom FV Override Form */}
                  <form onSubmit={handleSaveFairValue} className="flex flex-col gap-2.5 mb-6 text-xs font-mono border border-[var(--border)] p-3 bg-neutral-900/10">
                    <div className="font-bold text-[var(--text-muted)] uppercase text-[10px]">Override Fair Value (₹)</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        placeholder="TICKER"
                        value={fvOverrideTicker}
                        onChange={(e) => setFvOverrideTicker(e.target.value)}
                        className="bg-[var(--background)] border border-[var(--border)] p-2 text-white w-24 uppercase focus:outline-none"
                      />
                      <input
                        type="number"
                        step="any"
                        placeholder="FAIR VALUE (empty to reset)"
                        value={fvOverrideValue}
                        onChange={(e) => setFvOverrideValue(e.target.value)}
                        className="bg-[var(--background)] border border-[var(--border)] p-2 text-white flex-1 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="bg-white text-black hover:bg-neutral-200 py-2 font-bold uppercase transition-all cursor-pointer"
                    >
                      Save Fair Value
                    </button>
                  </form>

                  {/* Manual Cron Trigger */}
                  <button
                    onClick={handleTriggerAlertCheck}
                    disabled={loading}
                    className="w-full mb-6 py-2 border border-amber-800 text-amber-500 hover:bg-amber-950/20 font-mono text-xs font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    Run Manual Alert Check
                  </button>

                  {/* Active target alerts list */}
                  <div className="font-bold text-[var(--text-muted)] uppercase text-[10px] mb-2 font-mono">Active Price Targets</div>
                  <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
                    {alerts.length === 0 ? (
                      <div className="text-xs text-[var(--text-muted)] font-mono py-2 text-center border border-dashed border-[var(--border)]">No active targets.</div>
                    ) : (
                      alerts.map((a) => (
                        <div key={a.id} className="flex justify-between items-center text-xs font-mono border border-[var(--border)] p-2 bg-neutral-900/20">
                          <div>
                            <span className="font-bold text-white bg-neutral-800 px-1 py-0.5 mr-2">{a.ticker}</span>
                            <span className="text-[var(--text-muted)]">if {a.condition.toLowerCase()}</span>
                            <span className="text-white font-bold ml-1.5">₹{a.targetPrice.toLocaleString('en-IN')}</span>
                          </div>
                          <button
                            onClick={() => handleDeleteAlert(a.id)}
                            className="text-red-500 hover:text-red-600 font-bold transition-all"
                          >
                            REMOVE
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Email Alerts Setup Form */}
                  <form onSubmit={handleSaveEmailSettings} className="flex flex-col gap-3 mt-6 pt-6 border-t border-[var(--border)] text-xs font-mono">
                    <h4 className="font-bold text-white uppercase text-[10px] flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-indigo-500" />
                      Email Alerts Configuration
                    </h4>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] text-[var(--text-muted)] uppercase">Recipient Email Address</label>
                      <input
                        type="email"
                        required
                        placeholder="investor@example.com"
                        value={emailAddress}
                        onChange={(e) => setEmailAddress(e.target.value)}
                        className="bg-[var(--background)] border border-[var(--border)] p-2 text-white w-full focus:outline-none"
                      />
                    </div>
                    
                    <div className="flex flex-col gap-2.5 mt-1">
                      <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[var(--text-muted)] hover:text-white">
                        <input
                          type="checkbox"
                          checked={emailAlertsEnabled}
                          onChange={(e) => setEmailAlertsEnabled(e.target.checked)}
                          className="rounded-none bg-black border-[var(--border)] text-white accent-white focus:ring-0 w-3.5 h-3.5"
                        />
                        ENABLE EMAIL NOTIFICATIONS
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[var(--text-muted)] hover:text-white ml-2">
                        <input
                          type="checkbox"
                          checked={targetAlertsEnabled}
                          onChange={(e) => setTargetAlertsEnabled(e.target.checked)}
                          className="rounded-none bg-black border-[var(--border)] text-white accent-white focus:ring-0 w-3.5 h-3.5"
                        />
                        RECEIVE PRICE TARGET ALERTS
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[var(--text-muted)] hover:text-white ml-2">
                        <input
                          type="checkbox"
                          checked={technicalAlertsEnabled}
                          onChange={(e) => setTechnicalAlertsEnabled(e.target.checked)}
                          className="rounded-none bg-black border-[var(--border)] text-white accent-white focus:ring-0 w-3.5 h-3.5"
                        />
                        RECEIVE TECHNICAL ALERTS
                      </label>
                    </div>

                    <button
                      type="submit"
                      className="bg-white text-black hover:bg-neutral-200 py-2 font-bold uppercase transition-all cursor-pointer mt-1"
                    >
                      Save Email Config
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* TAB CONTENT: INSIDER */}
            {activeRightTab === 'INSIDER' && (
              <div className="flex flex-col gap-4">
                <h3 className="text-sm font-bold tracking-tight uppercase font-mono border-b border-[var(--border)] pb-2 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-500" />
                  Insider & Bulk Deals
                </h3>
                <div className="flex flex-col gap-3 max-h-96 overflow-y-auto pr-1">
                  {insiderAlerts.length === 0 ? (
                    <div className="text-xs text-[var(--text-muted)] py-4 text-center border border-dashed border-[var(--border)]">
                      No recent insider transactions or bulk deals detected.
                    </div>
                  ) : (
                    insiderAlerts.map((deal, idx) => (
                      <div key={idx} className="border border-[var(--border)] p-3 bg-neutral-900/10 font-mono text-xs">
                        <div className="flex justify-between items-start mb-1.5">
                          <div>
                            <span className="font-bold text-white bg-neutral-800 px-1 py-0.5 mr-1.5">{deal.ticker}</span>
                            <span className={`text-[9px] px-1 py-0.25 font-bold uppercase ${deal.type.includes('Buying') || deal.type.includes('Bulk') ? 'border border-green-800 bg-green-950/20 text-green-500' : 'border border-rose-800 bg-rose-950/20 text-rose-500'}`}>
                              {deal.type}
                            </span>
                          </div>
                          <span className="text-[10px] text-[var(--text-muted)]">{deal.date}</span>
                        </div>
                        <div className="text-[var(--text-muted)] text-[11px] leading-tight mb-1">
                          <span className="font-bold text-neutral-300">{deal.acquirer}</span>
                        </div>
                        <div className="flex justify-between text-[10px] text-[var(--text-muted)] pt-1 border-t border-neutral-900">
                          <span>Qty: <strong className="text-white">{deal.quantity}</strong></span>
                          {deal.value !== 'N/A' && <span>Value: <strong className="text-white">{deal.value}</strong></span>}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB CONTENT: EMAILS */}
            {activeRightTab === 'EMAILS' && (
              <div className="flex flex-col gap-4">
                <h3 className="text-sm font-bold tracking-tight uppercase font-mono border-b border-[var(--border)] pb-2 flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-indigo-500" />
                  Simulated Mailbox Logs
                </h3>
                <p className="text-[10px] text-[var(--text-muted)] leading-relaxed font-mono">
                  This panel logs all technical alerts and price targets sent to your email inbox. (Nodemailer simulated environment).
                </p>
                <div className="flex flex-col gap-3.5 max-h-96 overflow-y-auto pr-1">
                  {emailLogs.length === 0 ? (
                    <div className="text-xs text-[var(--text-muted)] py-4 text-center border border-dashed border-[var(--border)]">
                      Inbox is empty. Trigger alert checks to generate mail logs.
                    </div>
                  ) : (
                    emailLogs.map((log: any) => (
                      <div key={log.id} className="border border-[var(--border)] bg-neutral-950 p-3 font-mono text-[11px] leading-relaxed relative">
                        <div className="absolute right-3 top-3 text-[9px] text-[var(--text-muted)]">
                          {new Date(log.sent_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                        <div className="text-green-500 font-bold mb-1 uppercase tracking-tight text-[10px]">
                          [{log.alert_type}] DELIVERED
                        </div>
                        <div className="text-white font-bold mb-1.5">Subject: {log.subject}</div>
                        <div className="text-[var(--text-muted)] whitespace-pre-wrap font-sans bg-black p-2 border border-neutral-900 mt-2 text-xs">
                          {log.body}
                        </div>
                        <div className="text-[9px] text-[var(--text-muted)] mt-2">
                          Sent: {new Date(log.sent_at).toLocaleDateString('en-IN')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* DYNAMIC VOLATILITY & ALERTS ENGINE */}
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4 sm:p-6">
            <div className="flex items-center gap-2 mb-4 border-b border-[var(--border)] pb-2">
              <h2 className="text-sm font-bold tracking-tight uppercase font-mono">MARKET ANOMALY ALERTS</h2>
              {activeAlerts.length > 0 && (
                <span className="text-[9px] bg-red-950 border border-red-800 text-red-500 px-1.5 font-bold font-mono animate-pulse">
                  {activeAlerts.length} TRIGGERED
                </span>
              )}
            </div>

            <div className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
              {activeAlerts.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)] py-4 text-center border border-dashed border-[var(--border)]">
                  Zero volume/price alarms triggered. Stable conditions.
                </div>
              ) : (
                activeAlerts.map((a, idx) => (
                  <div key={idx} className="border-l-2 border-[var(--foreground)] pl-3 py-1 font-mono">
                    <div className="flex items-center justify-between gap-1.5 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[var(--foreground)] bg-neutral-900 px-1 py-0.5">{a.symbol}</span>
                        <span className="text-[10px] text-[var(--text-muted)] border border-[var(--border)] px-1 font-bold">{a.type}</span>
                      </div>
                      <span className="text-[9px] text-[var(--text-muted)] font-mono">{a.date}</span>
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-1 leading-relaxed">{a.desc}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* LATEST PORTFOLIO NEWS FEED */}
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4 sm:p-6">
            <h2 className="text-sm font-bold tracking-tight uppercase font-mono mb-4 border-b border-[var(--border)] pb-2">TICKER SPECIFIC NEWS</h2>
            <div className="flex flex-col gap-4 max-h-80 overflow-y-auto">
              {portfolioHoldings.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)] text-center py-2">No active stock holdings to build news.</div>
              ) : (
                (() => {
                  const newsItems: any[] = [];
                  portfolioHoldings.forEach((h) => {
                    if (h.quote.news && Array.isArray(h.quote.news)) {
                      h.quote.news.forEach((item) => {
                        newsItems.push({
                          ...item,
                          ticker: h.ticker
                        });
                      });
                    }
                  });

                  if (newsItems.length === 0) {
                    return <div className="text-xs text-[var(--text-muted)] text-center py-2">No news feeds found.</div>;
                  }

                  // Sort news items by publish time descending
                  const parseNewsEpoch = (timeVal: any): number => {
                    if (!timeVal) return 0;
                    if (typeof timeVal === 'number') {
                      return timeVal < 1e11 ? timeVal * 1000 : timeVal;
                    }
                    if (typeof timeVal === 'string') {
                      const parsed = Date.parse(timeVal);
                      if (!isNaN(parsed)) return parsed;
                      const num = Number(timeVal);
                      if (!isNaN(num)) return num < 1e11 ? num * 1000 : num;
                    }
                    return 0;
                  };

                  const sortedNews = [...newsItems]
                    .sort((a, b) => parseNewsEpoch(b.providerPublishTime) - parseNewsEpoch(a.providerPublishTime))
                    .slice(0, 6);

                  const formatNewsTimestamp = (timeVal: any): string => {
                    const epoch = parseNewsEpoch(timeVal);
                    if (!epoch) return 'Recent';
                    const diffMs = Date.now() - epoch;
                    if (diffMs > 0 && diffMs < 24 * 60 * 60 * 1000) {
                      const hours = Math.floor(diffMs / (60 * 60 * 1000));
                      if (hours === 0) {
                        const mins = Math.max(1, Math.floor(diffMs / (60 * 1000)));
                        return `${mins}m ago`;
                      }
                      return `${hours}h ago`;
                    }
                    return new Date(epoch).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    });
                  };

                  return sortedNews.map((n, idx) => (
                    <a
                      key={idx}
                      href={n.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex flex-col gap-1 hover:opacity-90 p-1.5 rounded transition-all"
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-[9px] font-bold font-mono px-1 bg-neutral-800 text-neutral-300">{n.ticker}</span>
                        <span className="text-[9px] text-[var(--text-muted)] font-mono">
                          {formatNewsTimestamp(n.providerPublishTime)}
                        </span>
                      </div>
                      <h4 className="text-xs text-[var(--text-muted)] font-bold group-hover:underline leading-snug line-clamp-2">{n.title}</h4>
                      <span className="text-[9px] text-[var(--text-muted)] font-mono">{n.publisher}</span>
                    </a>
                  ));
                })()
              )}
            </div>
          </div>

        </div>

      </div>
      </div>

      {/* STOCK SEARCH & QUICK-ADD MODAL */}
      <StockSearchModal
        isOpen={showSearchModal}
        onClose={() => setShowSearchModal(false)}
        portfolios={portfolios}
        selectedPortfolio={selectedPortfolio}
        onAddTransaction={handleQuickAddStockTransaction}
        theme={theme}
      />

      {/* FOOTER METRICS EXPLANATIONS AND HELP */}
      <footer className="hidden xl:flex border-t border-[var(--border)] mt-12 pt-6 text-[var(--text-muted)] text-[10px] font-mono flex-col md:flex-row justify-between gap-4">
        <div>
          <span>SCREENER CORE SYSTEM V1.2.0. CLOUD PERSISTED OVER SECURE POSTGRESQL.</span>
        </div>
        <div className="flex gap-4">
          <span>* ROCE computed as ROI proxies adjusted for Indian corporate averages.</span>
          <span>* Alerts update in real time with quote updates.</span>
        </div>
      </footer>

    </div>
  );
}
