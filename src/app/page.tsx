'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Plus, 
  Trash2, 
  RefreshCw, 
  FileCode, 
  TrendingUp, 
  AlertCircle, 
  Layers, 
  ChevronRight, 
  X, 
  Settings, 
  HelpCircle,
  FolderPlus,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  Lock,
  User,
  LogOut,
  Database,
  CheckCircle2,
  Sun,
  Moon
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
  news?: any[];
  error?: boolean;
}

const DEFAULT_METRIC_OPTIONS = [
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

export default function Dashboard() {
  // Theme State
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  // Session State
  const [currentUser, setCurrentUser] = useState<{ id: number; username: string } | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);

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
    'pbRatio', 'industryPb', 'roce', 'roc', 'beta'
  ]);
  const [showMetricConfig, setShowMetricConfig] = useState<boolean>(false);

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

  // Sync theme with HTML body
  useEffect(() => {
    const savedTheme = localStorage.getItem('screener_theme') as 'dark' | 'light' | null;
    if (savedTheme) {
      setTheme(savedTheme);
      document.body.className = savedTheme;
    } else {
      document.body.className = 'dark';
    }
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
      } finally {
        setSessionLoading(false);
      }
    }

    const savedMetrics = localStorage.getItem('screener_visible_metrics');
    if (savedMetrics) {
      try {
        setVisibleMetrics(JSON.parse(savedMetrics));
      } catch (e) {}
    }

    checkSession();
  }, []);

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

  // Fetch live quotes from stock api
  const fetchStockData = async (symbolsToFetch: string[]) => {
    if (symbolsToFetch.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/stocks?symbols=${symbolsToFetch.join(',')}`);
      const json = await response.json();
      if (json.success && json.data) {
        const newData = { ...stockData };
        json.data.forEach((quote: StockQuote) => {
          newData[quote.symbol] = quote;
        });
        setStockData(newData);
      } else {
        setError(json.error || 'Failed to fetch stock quotes');
      }
    } catch (err: any) {
      setError(err.message || 'Error updating market data');
    } finally {
      setLoading(false);
    }
  };

  // Auto-fetch stock data when symbols change
  useEffect(() => {
    if (activeSymbols.length > 0) {
      fetchStockData(activeSymbols);
    }
  }, [activeSymbols.length]);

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
  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tickerInput || !qtyInput || !priceInput) return;

    let formattedTicker = tickerInput.trim().toUpperCase();
    if (!formattedTicker.includes('.') && /^[A-Z]+$/.test(formattedTicker)) {
      formattedTicker = `${formattedTicker}.NS`; // Append NSE by default
    }

    const qty = parseFloat(qtyInput);
    const price = parseFloat(priceInput);
    
    if (isNaN(qty) || qty <= 0 || isNaN(price) || price <= 0) {
      alert('Invalid quantity or price');
      return;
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
      } else {
        alert(json.error || 'Failed to record transaction');
      }
    } catch (err) {
      console.error('Error logging transaction', err);
    } finally {
      setLoading(false);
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
  const handleJsonImport = async (e: React.FormEvent) => {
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
      } else {
        setJsonError(json.error || 'Server bulk sync failed');
      }
    } catch (err: any) {
      setJsonError(err.message || 'Invalid JSON syntax');
    } finally {
      setLoading(false);
    }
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

  // Calculate holdings rollup per portfolio or globally
  const portfolioHoldings = useMemo(() => {
    const transactionsToProcess = isMaster
      ? Object.values(portfolios).flat()
      : portfolios[selectedPortfolio] || [];

    const holdingsMap: { [ticker: string]: { qty: number; spend: number; totalSoldIncome: number; totalSoldCost: number } } = {};
    
    transactionsToProcess.forEach((t) => {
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
        const quote = stockData[ticker] || { price: 0, changePercent: 0, name: ticker, sector: 'N/A', industry: 'N/A', pbRatio: null, industryPb: null, roce: null, roc: null, beta: null, marketCap: 0 };
        const currentPrice = quote.price || 0;
        const avgCost = metrics.qty > 0 ? (metrics.spend / metrics.qty) : 0;
        const currentValue = metrics.qty * currentPrice;
        const totalCost = metrics.qty * avgCost;

        const unrealizedPl = currentValue - totalCost;
        const unrealizedReturn = totalCost > 0 ? (unrealizedPl / totalCost) * 100 : 0;
        const realizedPl = metrics.totalSoldIncome - metrics.totalSoldCost;

        return {
          ticker,
          quantity: metrics.qty,
          avgCost,
          currentPrice,
          currentValue,
          totalCost,
          unrealizedPl,
          unrealizedReturn,
          realizedPl,
          quote
        };
      })
      .filter((h) => h.quantity > 0 || h.realizedPl !== 0);
  }, [portfolios, selectedPortfolio, stockData, isMaster]);

  // Aggregate Portfolio Totals
  const totals = useMemo(() => {
    let totalCost = 0;
    let currentValue = 0;
    let totalRealized = 0;
    let weightedBetaSum = 0;
    let betaWeightDenominator = 0;

    portfolioHoldings.forEach((h) => {
      totalCost += h.totalCost;
      currentValue += h.currentValue;
      totalRealized += h.realizedPl;

      if (h.quantity > 0 && h.quote.beta !== undefined && h.quote.beta !== null) {
        weightedBetaSum += h.currentValue * h.quote.beta;
        betaWeightDenominator += h.currentValue;
      }
    });

    const totalUnrealized = currentValue - totalCost;
    const unrealizedReturn = totalCost > 0 ? (totalUnrealized / totalCost) * 100 : 0;
    const portfolioBeta = betaWeightDenominator > 0 ? (weightedBetaSum / betaWeightDenominator) : null;

    return {
      totalCost,
      currentValue,
      totalUnrealized,
      unrealizedReturn,
      totalRealized,
      totalCombinedPl: totalUnrealized + totalRealized,
      portfolioBeta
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

  // Volume & price anomalies alert generation
  const activeAlerts = useMemo(() => {
    const alerts: Array<{ symbol: string; type: string; desc: string }> = [];

    portfolioHoldings.forEach((h) => {
      if (h.quantity === 0) return;
      const quote = h.quote;

      if (Math.abs(quote.changePercent) >= 3.0) {
        alerts.push({
          symbol: h.ticker,
          type: 'PRICE_VOLATILITY',
          desc: `Intraday swing of ${quote.changePercent.toFixed(2)}% (Current Price: ₹${quote.price})`
        });
      }

      if (quote.volume > 0 && quote.avgVolume10Day > 0 && quote.volume > 2.5 * quote.avgVolume10Day) {
        const multiplier = (quote.volume / quote.avgVolume10Day).toFixed(1);
        alerts.push({
          symbol: h.ticker,
          type: 'VOLUME_SPIKE',
          desc: `Trading volume is ${multiplier}x normal average volume (${quote.volume.toLocaleString('en-IN')} shares)`
        });
      }

      if (quote.volume > 0 && quote.avgVolume10Day > 0 && quote.volume < 0.2 * quote.avgVolume10Day) {
        alerts.push({
          symbol: h.ticker,
          type: 'VOLUME_DECLINE',
          desc: `Extremely thin volume detected relative to average levels (${quote.volume.toLocaleString('en-IN')} shares)`
        });
      }

      if (quote.fiftyTwoWeekHigh > 0 && quote.price >= 0.99 * quote.fiftyTwoWeekHigh) {
        alerts.push({
          symbol: h.ticker,
          type: 'HIGH_52W',
          desc: `Trading near 52-week High of ₹${quote.fiftyTwoWeekHigh} (Current: ₹${quote.price})`
        });
      }

      if (quote.fiftyTwoWeekLow > 0 && quote.price <= 1.01 * quote.fiftyTwoWeekLow) {
        alerts.push({
          symbol: h.ticker,
          type: 'LOW_52W',
          desc: `Trading near 52-week Low of ₹${quote.fiftyTwoWeekLow} (Current: ₹${quote.price})`
        });
      }
    });

    return alerts;
  }, [portfolioHoldings]);

  // Loading Session Screen
  if (sessionLoading) {
    return (
      <div className="flex flex-col min-h-screen bg-[var(--background)] text-[var(--foreground)] justify-center items-center font-mono text-xs gap-3">
        <RefreshCw className="w-5 h-5 animate-spin text-[var(--text-muted)]" />
        <span>Verifying terminal connection...</span>
      </div>
    );
  }

  // Auth Screen (Shown only when unauthenticated)
  if (!currentUser) {
    return (
      <div className="flex flex-col min-h-screen bg-[var(--background)] text-[var(--foreground)] justify-center items-center px-4 selection:bg-neutral-800">
        <div className="w-full max-w-md border border-[var(--border)] bg-[var(--card-bg)] p-8 shadow-2xl animate-in fade-in-50 duration-300">
          
          <div className="flex justify-center items-center gap-2 mb-6">
            <span className="text-xl font-bold tracking-tighter uppercase font-mono">Screener Cloud Terminal</span>
            <span className="text-[10px] px-1.5 py-0.5 border border-[var(--border)] text-[var(--text-muted)] font-mono">v1.2</span>
          </div>

          <div className="flex border border-[var(--border)] bg-black mb-6 text-xs font-mono">
            <button
              onClick={() => { setAuthMode('LOGIN'); setAuthError(null); }}
              className={`flex-1 py-3 text-center transition-colors font-bold ${authMode === 'LOGIN' ? 'bg-white text-black' : 'text-neutral-500 hover:text-white'}`}
            >
              LOG IN
            </button>
            <button
              onClick={() => { setAuthMode('SIGNUP'); setAuthError(null); }}
              className={`flex-1 py-3 text-center transition-colors font-bold ${authMode === 'SIGNUP' ? 'bg-white text-black' : 'text-neutral-500 hover:text-white'}`}
            >
              CREATE KEY
            </button>
          </div>

          {authError && (
            <div className="border border-red-950 bg-red-950/20 text-red-500 p-3 mb-4 text-[11px] font-mono flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="flex flex-col gap-4 text-xs font-mono">
            <div className="flex flex-col gap-1.5">
              <label className="text-[var(--text-muted)]">USERNAME</label>
              <div className="relative">
                <User className="absolute left-3 top-3 w-4 h-4 text-neutral-600" />
                <input
                  type="text"
                  required
                  placeholder="e.g. alpha_trader"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="w-full bg-black border border-[var(--border)] pl-9 pr-3 py-2.5 text-white focus:outline-none focus:border-white rounded-none placeholder-neutral-700"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[var(--text-muted)]">PASSPHRASE</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 w-4 h-4 text-neutral-600" />
                <input
                  type="password"
                  required
                  placeholder="Minimum 6 characters"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full bg-black border border-[var(--border)] pl-9 pr-3 py-2.5 text-white focus:outline-none focus:border-white rounded-none placeholder-neutral-700"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full bg-[var(--foreground)] text-[var(--background)] hover:opacity-90 transition-colors py-3 mt-2 font-bold uppercase tracking-tight flex items-center justify-center gap-2 cursor-pointer"
            >
              {authLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <span>INITIALIZE TERMINAL</span>
              )}
            </button>
          </form>

          <div className="mt-8 pt-4 border-t border-[var(--border)] text-center text-[10px] text-[var(--text-muted)] uppercase font-mono">
            Powered by Neon Cloud PostgreSQL Serverless
          </div>
        </div>
      </div>
    );
  }

  // Authenticated Dashboard Layout
  return (
    <div className="flex flex-col min-h-screen bg-[var(--background)] text-[var(--foreground)] px-4 md:px-8 py-6 selection:bg-neutral-800 transition-colors duration-200">
      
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

      {/* HEADER SECTION */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-[var(--border)] pb-6 mb-8 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tighter">SCREENER</h1>
            <span className="text-xs px-2 py-0.5 border border-[var(--border)] text-[var(--text-muted)] font-mono">IND_MARKET</span>
            <span className="text-[10px] px-1.5 py-0.5 bg-neutral-900 border border-[var(--border)] text-green-500 font-mono flex items-center gap-1">
              <Database className="w-2.5 h-2.5" /> NEON_CLOUD
            </span>
          </div>
          <p className="text-[var(--text-muted)] text-xs mt-1">Stark high-contrast multi-portfolio holdings tracker & benchmark toolkit</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
          {/* Theme switcher toggle button */}
          <button
            onClick={toggleTheme}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-[var(--border)] hover:border-[var(--foreground)] text-xs text-[var(--text-muted)] hover:text-[var(--foreground)] transition-all cursor-pointer font-mono"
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
          <div className="flex items-center gap-2 border border-[var(--border)] bg-[var(--card-bg)] px-3 py-1.5 font-mono text-xs text-[var(--text-muted)]">
            <User className="w-3.5 h-3.5 text-neutral-600" />
            <span className="font-bold text-[var(--foreground)] uppercase">{currentUser.username}</span>
            <button
              onClick={handleLogout}
              className="ml-3 pl-3 border-l border-[var(--border)] text-red-500 hover:text-red-600 hover:underline font-bold transition-all flex items-center gap-1.5 cursor-pointer"
              title="Logout session"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>LOGOUT</span>
            </button>
          </div>

          {/* Portfolio Tabs Selector */}
          <div className="flex border border-[var(--border)] rounded bg-black overflow-hidden text-xs items-center">
            <button
              onClick={() => setSelectedPortfolio('MASTER_ROLLUP')}
              className={`px-3 py-2 border-r border-[var(--border)] transition-colors font-semibold ${isMaster ? 'bg-white text-black font-bold' : 'text-neutral-400 hover:text-white'}`}
            >
              Master Rollup View
            </button>
            {Object.keys(portfolios).map((name) => (
              <div key={name} className="flex items-center border-r border-[var(--border)] bg-black text-xs">
                <button
                  onClick={() => setSelectedPortfolio(name)}
                  className={`px-3 py-2 transition-colors ${selectedPortfolio === name ? 'bg-white text-black font-semibold' : 'text-neutral-400 hover:text-white'}`}
                >
                  {name}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeletePortfolio(name);
                  }}
                  className="px-1.5 py-2 text-neutral-600 hover:text-red-500 transition-colors border-l border-neutral-900"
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
            className="flex items-center gap-1.5 px-3 py-2 border border-[var(--border)] hover:border-[var(--foreground)] text-xs text-[var(--text-muted)] hover:text-[var(--foreground)] transition-all cursor-pointer font-mono"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            + Portfolio
          </button>

          <button
            onClick={() => fetchStockData(activeSymbols)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 border border-[var(--border)] hover:border-[var(--foreground)] text-xs transition-all disabled:opacity-50 font-mono cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          
          <button
            onClick={() => setShowJsonImport(!showJsonImport)}
            className="flex items-center gap-1.5 px-3 py-2 border border-[var(--border)] hover:border-[var(--foreground)] text-xs transition-all font-mono cursor-pointer"
          >
            <FileCode className="w-3.5 h-3.5" />
            Bulk Import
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
      <section className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4">
          <div className="text-[var(--text-muted)] text-xs font-mono">TOTAL VALUE</div>
          <div className="text-2xl font-bold mt-1 tracking-tight">₹{totals.currentValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
          <div className="text-xs text-[var(--text-muted)] mt-2 font-mono">Cost Basis: ₹{totals.totalCost.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
        </div>

        <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4">
          <div className="text-[var(--text-muted)] text-xs font-mono">UNREALIZED P&L</div>
          <div className={`text-2xl font-bold mt-1 tracking-tight flex items-center gap-1 ${totals.totalUnrealized >= 0 ? 'text-green-500' : 'text-red-500'}`}>
            {totals.totalUnrealized >= 0 ? '+' : ''}
            ₹{totals.totalUnrealized.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <div className={`text-xs mt-2 font-semibold ${totals.unrealizedReturn >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {totals.unrealizedReturn >= 0 ? '+' : ''}{totals.unrealizedReturn.toFixed(2)}%
          </div>
        </div>

        <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4">
          <div className="text-[var(--text-muted)] text-xs font-mono">REALIZED P&L</div>
          <div className={`text-2xl font-bold mt-1 tracking-tight ${totals.totalRealized >= 0 ? 'text-green-500' : 'text-red-500'}`}>
            {totals.totalRealized >= 0 ? '+' : ''}
            ₹{totals.totalRealized.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-2 font-mono">Locked-in portfolio gains</div>
        </div>

        <div className="border border-[var(--border)] bg-[var(--card-bg)] p-4">
          <div className="text-[var(--text-muted)] text-xs font-mono">PORTFOLIO VOLATILITY (BETA)</div>
          <div className="text-2xl font-bold mt-1 tracking-tight flex items-center gap-2">
            {totals.portfolioBeta !== null ? totals.portfolioBeta.toFixed(2) : 'N/A'}
            {totals.portfolioBeta !== null && (
              <span className="text-xs font-mono px-1.5 py-0.5 border border-[var(--border)] text-[var(--text-muted)] self-center">
                {totals.portfolioBeta > 1.0 ? 'HIGH_VOL' : totals.portfolioBeta < 1.0 ? 'STABLE' : 'MARKET'}
              </span>
            )}
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-2">Weighted average beta vs Nifty 50</div>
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
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-6">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-lg font-bold tracking-tight uppercase font-mono">
                  {isMaster ? 'Cross-Portfolio Rollup' : `${selectedPortfolio} Holdings`}
                </h2>
                <p className="text-[var(--text-muted)] text-xs mt-1">Active holdings and financial returns</p>
              </div>

              {/* Dynamic metric config toggle */}
              <div className="relative">
                <button
                  onClick={() => setShowMetricConfig(!showMetricConfig)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 border border-[var(--border)] hover:border-[var(--foreground)] text-xs font-mono cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Metrics
                </button>

                {showMetricConfig && (
                  <div className="absolute right-0 mt-2 w-56 border border-[var(--border)] bg-[var(--background)] p-4 z-50 shadow-2xl">
                    <div className="text-xs font-bold font-mono text-[var(--text-muted)] mb-2 border-b border-[var(--border)] pb-1.5">VISIBLE COLUMNS</div>
                    <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
                      {DEFAULT_METRIC_OPTIONS.map((m) => (
                        <label key={m.key} className="flex items-center gap-2 text-xs cursor-pointer hover:text-[var(--foreground)] text-[var(--text-muted)]">
                          <input
                            type="checkbox"
                            checked={visibleMetrics.includes(m.key)}
                            onChange={() => toggleMetric(m.key)}
                            className="rounded-none bg-black border-[var(--border)] text-white accent-white focus:ring-0 w-3.5 h-3.5"
                          />
                          {m.label}
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[900px]">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--text-muted)] font-mono uppercase">
                    <th className="py-3 pr-4 font-semibold">TICKER</th>
                    <th className="py-3 px-4 font-semibold text-right">QUANTITY</th>
                    <th className="py-3 px-4 font-semibold text-right">AVG COST</th>
                    <th className="py-3 px-4 font-semibold text-right">PRICE</th>
                    {visibleMetrics.includes('pbRatio') && <th className="py-3 px-4 font-semibold text-right">P/B RATIO</th>}
                    {visibleMetrics.includes('industryPb') && <th className="py-3 px-4 font-semibold text-right">IND P/B</th>}
                    {visibleMetrics.includes('roce') && <th className="py-3 px-4 font-semibold text-right">ROCE (%)</th>}
                    {visibleMetrics.includes('roc') && <th className="py-3 px-4 font-semibold text-right">ROC (%)</th>}
                    {visibleMetrics.includes('beta') && <th className="py-3 px-4 font-semibold text-right">BETA</th>}
                    {visibleMetrics.includes('peRatio') && <th className="py-3 px-4 font-semibold text-right">P/E</th>}
                    {visibleMetrics.includes('dividendYield') && <th className="py-3 px-4 font-semibold text-right">DIV YIELD</th>}
                    {visibleMetrics.includes('debtToEquity') && <th className="py-3 px-4 font-semibold text-right">D/E</th>}
                    {visibleMetrics.includes('profitMargin') && <th className="py-3 px-4 font-semibold text-right">MARGIN</th>}
                    <th className="py-3 px-4 font-semibold text-right">UNREALIZED P&L</th>
                    <th className="py-3 pl-4 font-semibold text-right">MARKET VALUE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {portfolioHoldings.length === 0 ? (
                    <tr>
                      <td colSpan={20} className="py-8 text-center text-[var(--text-muted)] font-mono">
                        No transactions registered yet. Log shares below or sync offline sheets.
                      </td>
                    </tr>
                  ) : (
                    portfolioHoldings.map((h) => {
                      const isUp = h.unrealizedPl >= 0;
                      return (
                        <tr
                          key={h.ticker}
                          onClick={() => {
                            setChartTicker(h.ticker);
                          }}
                          className={`hover:opacity-90 transition-colors cursor-pointer group ${chartTicker === h.ticker ? 'bg-[var(--border)]/10 font-bold' : ''}`}
                        >
                          <td className="py-3 pr-4 font-bold border-r border-[var(--border)]/50">
                            <span className="group-hover:underline">{h.ticker}</span>
                            <div className="text-[10px] text-[var(--text-muted)] font-normal truncate max-w-[120px]">{h.quote.name || 'Stock'}</div>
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
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
              <div>
                <h2 className="text-lg font-bold tracking-tight uppercase font-mono flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" />
                  NIFTY 50 BENCHMARKING
                </h2>
                <p className="text-[var(--text-muted)] text-xs mt-1">
                  Comparing <span className="text-[var(--foreground)] font-semibold">{chartTicker}</span> vs Nifty 50 Benchmark (`^NSEI`)
                </p>
              </div>

              {/* Time Horizon Selection */}
              <div className="flex border border-[var(--border)] bg-black overflow-hidden text-xs rounded font-mono">
                {['1W', '1M', '6M', '1Y'].map((range) => (
                  <button
                    key={range}
                    onClick={() => setChartRange(range)}
                    className={`px-3 py-1.5 transition-colors ${chartRange === range ? 'bg-white text-black font-semibold' : 'text-neutral-400 hover:text-white'}`}
                  >
                    {range}
                  </button>
                ))}
              </div>
            </div>

            {chartLoading ? (
              <div className="h-72 flex justify-center items-center font-mono text-xs text-[var(--text-muted)]">
                Fetching chart records...
              </div>
            ) : chartData.length === 0 ? (
              <div className="h-72 flex justify-center items-center font-mono text-xs text-[var(--text-muted)] border border-dashed border-[var(--border)]">
                Select a holding from the table to load comparison analytics.
              </div>
            ) : (
              <div className="relative w-full h-[300px]">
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
            <div className="border border-[var(--border)] bg-[var(--card-bg)] p-6">
              <h2 className="text-lg font-bold tracking-tight uppercase font-mono mb-4">
                {selectedPortfolio} Logged Transactions
              </h2>
              <div className="overflow-x-auto">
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
        <div className="flex flex-col gap-8">
          
          {/* MANAGE PORTFOLIOS & ADD TRANSACTIONS */}
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-6">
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

          {/* ASSET ALLOCATIONS PANEL */}
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-6">
            <h2 className="text-sm font-bold tracking-tight uppercase font-mono mb-6 border-b border-[var(--border)] pb-2">PORTFOLIO DIVERSIFICATION</h2>
            
            {/* Market Cap Size Breakdown */}
            <div className="mb-6">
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
              <div className="grid grid-cols-3 text-[10px] text-[var(--text-muted)] mt-2 font-mono">
                <div>Large Cap: &gt; ₹20k Cr</div>
                <div className="text-center">Mid: ₹5k - ₹20k Cr</div>
                <div className="text-right">Small: &lt; ₹5k Cr</div>
              </div>
            </div>

            {/* Sector Diversification list */}
            <div>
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

          {/* DYNAMIC VOLATILITY & ALERTS ENGINE */}
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-6">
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
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-bold text-[var(--foreground)] bg-neutral-900 px-1 py-0.5">{a.symbol}</span>
                      <span className="text-[10px] text-[var(--text-muted)] border border-[var(--border)] px-1 font-bold">{a.type}</span>
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-1 leading-relaxed">{a.desc}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* LATEST PORTFOLIO NEWS FEED */}
          <div className="border border-[var(--border)] bg-[var(--card-bg)] p-6">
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

                  // Sort news items by providerPublishTime descending
                  const sortedNews = [...newsItems].sort((a, b) => b.providerPublishTime - a.providerPublishTime).slice(0, 5);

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
                          {new Date(n.providerPublishTime * 1000).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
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

      {/* FOOTER METRICS EXPLANATIONS AND HELP */}
      <footer className="border-t border-[var(--border)] mt-12 pt-6 text-[var(--text-muted)] text-[10px] font-mono flex flex-col md:flex-row justify-between gap-4">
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
