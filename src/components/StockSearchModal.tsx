'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Search, X, Plus, Loader2, ArrowUpRight, ArrowDownRight, TrendingUp } from 'lucide-react';

export interface StockSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  marketCap: number;
  dayHigh: number;
  dayLow: number;
}

interface StockSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  portfolios: Record<string, any[]>;
  selectedPortfolio: string;
  onAddTransaction: (data: {
    portfolio: string;
    ticker: string;
    type: 'BUY' | 'SELL';
    quantity: number;
    price: number;
    date: string;
  }) => Promise<void>;
  theme?: string;
}

export const StockSearchModal: React.FC<StockSearchModalProps> = ({
  isOpen,
  onClose,
  portfolios,
  selectedPortfolio,
  onAddTransaction,
  theme = 'dark',
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<StockSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedStock, setSelectedStock] = useState<StockSearchResult | null>(null);

  // Quick Add State
  const defaultPortfolio =
    selectedPortfolio !== 'MASTER_ROLLUP' && portfolios[selectedPortfolio]
      ? selectedPortfolio
      : Object.keys(portfolios)[0] || '';

  const [targetPortfolio, setTargetPortfolio] = useState(defaultPortfolio);
  const [transType, setTransType] = useState<'BUY' | 'SELL'>('BUY');
  const [quantity, setQuantity] = useState('1');
  const [price, setPrice] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);

  // Auto focus input when modal opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setSuccessMessage('');
    } else {
      setQuery('');
      setResults([]);
      setSelectedStock(null);
    }
  }, [isOpen]);

  // Sync target portfolio if default changes
  useEffect(() => {
    if (defaultPortfolio) {
      setTargetPortfolio(defaultPortfolio);
    }
  }, [defaultPortfolio]);

  // Debounced search
  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/stocks/search?q=${encodeURIComponent(query.trim())}`);
        const data = await res.json();
        if (data.success) {
          setResults(data.results || []);
        }
      } catch (err) {
        console.error('Failed to search stocks:', err);
      } finally {
        setSearching(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query]);

  // When a stock is selected, populate the price
  const handleSelectStock = (stock: StockSearchResult) => {
    setSelectedStock(stock);
    setPrice(stock.price > 0 ? String(stock.price) : '');
    setSuccessMessage('');
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStock) return;

    const numQty = parseFloat(quantity);
    const numPrice = parseFloat(price);

    if (isNaN(numQty) || numQty <= 0 || isNaN(numPrice) || numPrice <= 0) {
      alert('Please provide a valid quantity and price');
      return;
    }

    setSubmitting(true);
    try {
      await onAddTransaction({
        portfolio: targetPortfolio,
        ticker: selectedStock.symbol,
        type: transType,
        quantity: numQty,
        price: numPrice,
        date,
      });

      setSuccessMessage(`Added ${numQty} shares of ${selectedStock.symbol} to ${targetPortfolio}`);
      setTimeout(() => {
        setSuccessMessage('');
        setSelectedStock(null);
        setQuantity('1');
      }, 2000);
    } catch (err) {
      console.error('Failed to add transaction from search:', err);
      alert('Error adding stock transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="w-full max-w-lg bg-[var(--card-bg)] border border-[var(--border)] max-h-[92vh] sm:max-h-[85vh] flex flex-col shadow-2xl rounded-t-xl sm:rounded-none overflow-hidden animate-in fade-in slide-in-from-bottom-6 sm:slide-in-from-bottom-2 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL HEADER / SEARCH BAR */}
        <div className="p-3 sm:p-4 border-b border-[var(--border)] flex items-center gap-2">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search stock symbol or name (e.g. RELIANCE, TCS, Tata)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-sm sm:text-base text-[var(--foreground)] placeholder-[var(--text-muted)] focus:outline-none font-mono"
          />
          {searching && <Loader2 className="w-4 h-4 animate-spin text-[var(--text-muted)] shrink-0" />}
          {query && !searching && (
            <button
              onClick={() => {
                setQuery('');
                setResults([]);
                setSelectedStock(null);
              }}
              className="text-[var(--text-muted)] hover:text-[var(--foreground)] p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={onClose}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--foreground)] ml-1 cursor-pointer border border-[var(--border)] rounded text-xs px-2"
          >
            ESC
          </button>
        </div>

        {/* NOTIFICATION FEEDBACK */}
        {successMessage && (
          <div className="bg-green-950/60 border-b border-green-800 text-green-400 text-xs px-4 py-2 font-mono flex items-center justify-between">
            <span>✓ {successMessage}</span>
          </div>
        )}

        {/* RESULTS & PREVIEW BODY */}
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)] p-0">
          {/* If stock is selected for quick add, show quick add action card at top */}
          {selectedStock && (
            <div className="p-4 bg-[var(--background)] border-b border-[var(--border)]">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm font-mono text-[var(--foreground)] bg-neutral-900 border border-[var(--border)] px-1.5 py-0.5">
                      {selectedStock.symbol}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)] font-mono uppercase">
                      {selectedStock.exchange}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-muted)] truncate max-w-[280px] mt-0.5">
                    {selectedStock.name}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-base font-bold font-mono">
                    {selectedStock.currency === 'INR' ? '₹' : '$'}
                    {selectedStock.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </div>
                  <div
                    className={`text-[11px] font-mono font-bold flex items-center justify-end gap-0.5 ${
                      selectedStock.changePercent >= 0 ? 'text-green-500' : 'text-red-500'
                    }`}
                  >
                    {selectedStock.changePercent >= 0 ? (
                      <ArrowUpRight className="w-3 h-3 inline" />
                    ) : (
                      <ArrowDownRight className="w-3 h-3 inline" />
                    )}
                    {selectedStock.changePercent >= 0 ? '+' : ''}
                    {selectedStock.changePercent.toFixed(2)}%
                  </div>
                </div>
              </div>

              {/* QUICK ADD TRANSACTION FORM */}
              <form onSubmit={handleQuickAddSubmit} className="flex flex-col gap-3 font-mono text-xs mt-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] uppercase block mb-1">Portfolio</label>
                    <select
                      value={targetPortfolio}
                      onChange={(e) => setTargetPortfolio(e.target.value)}
                      className="w-full bg-[var(--card-bg)] border border-[var(--border)] p-2 text-xs focus:outline-none"
                    >
                      {Object.keys(portfolios).map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] uppercase block mb-1">Action</label>
                    <div className="flex border border-[var(--border)] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setTransType('BUY')}
                        className={`flex-1 py-1.5 font-bold ${
                          transType === 'BUY'
                            ? 'bg-green-600 text-white'
                            : 'bg-[var(--card-bg)] text-[var(--text-muted)]'
                        }`}
                      >
                        BUY
                      </button>
                      <button
                        type="button"
                        onClick={() => setTransType('SELL')}
                        className={`flex-1 py-1.5 font-bold ${
                          transType === 'SELL'
                            ? 'bg-red-600 text-white'
                            : 'bg-[var(--card-bg)] text-[var(--text-muted)]'
                        }`}
                      >
                        SELL
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] uppercase block mb-1">Qty</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full bg-[var(--card-bg)] border border-[var(--border)] p-2 text-xs focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] uppercase block mb-1">Price (₹)</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="w-full bg-[var(--card-bg)] border border-[var(--border)] p-2 text-xs focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] uppercase block mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full bg-[var(--card-bg)] border border-[var(--border)] p-2 text-xs focus:outline-none"
                      style={{ colorScheme: theme }}
                    />
                  </div>
                </div>

                <div className="flex gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedStock(null)}
                    className="px-3 py-2 border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--foreground)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 bg-[var(--foreground)] text-[var(--background)] py-2 font-bold uppercase tracking-wider flex items-center justify-center gap-1.5"
                  >
                    {submitting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    Add To {targetPortfolio}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SEARCH RESULTS LIST */}
          {results.length > 0 ? (
            results.map((stock) => (
              <div
                key={stock.symbol}
                onClick={() => handleSelectStock(stock)}
                className={`p-3 sm:p-4 flex items-center justify-between hover:bg-neutral-900/40 cursor-pointer transition-colors ${
                  selectedStock?.symbol === stock.symbol ? 'bg-neutral-900/60' : ''
                }`}
              >
                <div className="flex-1 min-w-0 pr-3">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs sm:text-sm font-mono text-[var(--foreground)]">
                      {stock.symbol}
                    </span>
                    <span className="text-[10px] px-1 py-0.2 border border-[var(--border)] text-[var(--text-muted)] font-mono">
                      {stock.exchange}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">{stock.name}</div>
                  {stock.dayHigh > 0 && stock.dayLow > 0 && (
                    <div className="text-[10px] text-[var(--text-muted)] font-mono mt-1">
                      H: ₹{stock.dayHigh.toFixed(1)} | L: ₹{stock.dayLow.toFixed(1)}
                    </div>
                  )}
                </div>

                <div className="text-right shrink-0 flex flex-col items-end">
                  <div className="text-xs sm:text-sm font-bold font-mono">
                    {stock.currency === 'INR' ? '₹' : '$'}
                    {stock.price > 0 ? stock.price.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '--'}
                  </div>
                  <div
                    className={`text-[10px] sm:text-xs font-mono font-semibold flex items-center gap-0.5 mt-0.5 ${
                      stock.changePercent >= 0 ? 'text-green-500' : 'text-red-500'
                    }`}
                  >
                    {stock.changePercent >= 0 ? '+' : ''}
                    {stock.changePercent.toFixed(2)}%
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectStock(stock);
                    }}
                    className="mt-1 text-[10px] px-2 py-0.5 bg-[var(--foreground)] text-[var(--background)] font-mono font-bold flex items-center gap-0.5 rounded-xs"
                  >
                    <Plus className="w-2.5 h-2.5" /> Add
                  </button>
                </div>
              </div>
            ))
          ) : query && !searching ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)] font-mono">
              No matching stocks found for "{query}". Try searching by NSE ticker (e.g. INFY, TCS, RELIANCE).
            </div>
          ) : !query ? (
            <div className="p-6 text-center text-xs text-[var(--text-muted)] font-mono">
              <TrendingUp className="w-6 h-6 mx-auto mb-2 text-neutral-600" />
              Type any stock symbol or company name to check live price and add directly to your portfolio.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
