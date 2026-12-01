'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, Search, Star, X } from 'lucide-react';
import type { StockSearchResult } from '../StockSearchModal';
import type { Portfolios } from './types';
import { Button, Field, IconButton, Segmented, Sheet, inputClass, inr, signed, toneClass } from './ui';

interface Props {
  open: boolean;
  onClose: () => void;
  portfolios: Portfolios;
  selectedPortfolio: string;
  heldTickers: Set<string>;
  onAddTransaction: (data: {
    portfolio: string;
    ticker: string;
    type: 'BUY' | 'SELL';
    quantity: number;
    price: number;
    date: string;
  }) => Promise<void>;
  onCreatePortfolio: () => void;
  watchlist: Set<string>;
  onToggleWatch: (ticker: string) => void;
}

const today = () => new Date().toISOString().split('T')[0];

export function MobileStockSearch({ open, onClose, portfolios, selectedPortfolio, heldTickers, onAddTransaction, onCreatePortfolio, watchlist, onToggleWatch }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<StockSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stock, setStock] = useState<StockSearchResult | null>(null);
  const [type, setType] = useState<'BUY' | 'SELL'>('BUY');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const [date, setDate] = useState(today);
  const [portfolio, setPortfolio] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const names = Object.keys(portfolios);

  const reset = () => {
    setQuery('');
    setResults([]);
    setStock(null);
    setDone(null);
    setError(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  useEffect(() => {
    if (open && !stock) {
      const t = setTimeout(() => inputRef.current?.focus(), 250);
      return () => clearTimeout(t);
    }
  }, [open, stock]);

  // Debounced search
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        const res = await fetch(`/api/stocks/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const data = await res.json();
        if (data.success) setResults(data.results || []);
        else setError(data.error || 'Search failed');
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setError('Could not reach the server');
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  const pick = (s: StockSearchResult) => {
    setStock(s);
    setPrice(s.price > 0 ? s.price.toFixed(2) : '');
    setQty('1');
    setType('BUY');
    setDate(today());
    setPortfolio(selectedPortfolio !== 'MASTER_ROLLUP' && portfolios[selectedPortfolio] ? selectedPortfolio : names[0] || '');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stock) return;
    const q = parseFloat(qty);
    const p = parseFloat(price);
    if (!(q > 0) || !(p > 0) || !portfolio) return;
    setSubmitting(true);
    try {
      await onAddTransaction({ portfolio, ticker: stock.symbol, type, quantity: q, price: p, date });
      setDone(`${type === 'BUY' ? 'Bought' : 'Sold'} ${q} ${stock.symbol.replace(/\.(NS|BO)$/, '')} in ${portfolio}`);
      setTimeout(close, 1200);
    } catch (err) {
      setError((err as Error).message || 'Failed to save');
    } finally {
      setSubmitting(false);
    }
  };

  const total = (parseFloat(qty) || 0) * (parseFloat(price) || 0);

  return (
    <Sheet
      open={open}
      onClose={stock && !done ? () => setStock(null) : close}
      tall
      title={stock ? undefined : 'Search stocks'}
      footer={
        stock && !done && names.length > 0 ? (
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-xs text-[var(--text-3)]">Total</div>
              <div className="num text-lg font-semibold truncate">{inr(total)}</div>
            </div>
            <Button
              type="submit"
              form="search-add-form"
              variant={type === 'BUY' ? 'gain' : 'loss'}
              className="flex-1"
              disabled={submitting || !(parseFloat(qty) > 0) || !(parseFloat(price) > 0) || !portfolio}
            >
              {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : type === 'BUY' ? 'Log buy' : 'Log sell'}
            </Button>
          </div>
        ) : undefined
      }
    >
      {done ? (
        <div className="flex flex-col items-center text-center py-16 gap-3 anim-rise">
          <CheckCircle2 className="w-14 h-14 text-[var(--gain)]" />
          <p className="text-lg font-semibold">{done}</p>
        </div>
      ) : stock ? (
        <div className="anim-rise">
          <div className="flex items-center gap-1 -ml-3 mb-3">
            <IconButton label="Back to results" onClick={() => setStock(null)}>
              <ArrowLeft className="w-5 h-5" />
            </IconButton>
            <div className="min-w-0 flex-1">
              <div className="text-lg font-semibold truncate">{stock.symbol.replace(/\.(NS|BO)$/, '')}</div>
              <div className="text-[13px] text-[var(--text-2)] truncate">{stock.name}</div>
            </div>
            <WatchStar on={watchlist.has(stock.symbol)} onClick={() => onToggleWatch(stock.symbol)} />
          </div>
          <div className="flex items-baseline gap-3 mb-5">
            <span className="num text-[28px] font-semibold tracking-tight">{inr(stock.price)}</span>
            <span className={`num text-sm font-medium ${toneClass(stock.changePercent)}`}>
              {signed(stock.changePercent, (x) => x.toFixed(2))}%
            </span>
          </div>

          {names.length === 0 ? (
            <div className="text-center py-6">
              <p className="text-[15px] text-[var(--text-2)] mb-4">Create a portfolio first.</p>
              <Button
                onClick={() => {
                  close();
                  onCreatePortfolio();
                }}
              >
                Create portfolio
              </Button>
            </div>
          ) : (
            <form id="search-add-form" onSubmit={submit} className="flex flex-col gap-4">
              <Segmented
                value={type}
                onChange={setType}
                options={[
                  { value: 'BUY', label: 'Buy' },
                  { value: 'SELL', label: 'Sell' },
                ]}
              />
              <Field label="Portfolio">
                <select className={inputClass} value={portfolio} onChange={(e) => setPortfolio(e.target.value)}>
                  {names.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Quantity">
                  <input className={`${inputClass} num`} type="number" inputMode="decimal" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} />
                </Field>
                <Field label="Price (₹)">
                  <input className={`${inputClass} num`} type="number" inputMode="decimal" min="0" step="any" value={price} onChange={(e) => setPrice(e.target.value)} />
                </Field>
              </div>
              <Field label="Trade date">
                <input className={inputClass} type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
              </Field>
              {error && <p className="text-sm text-[var(--loss)] bg-[var(--loss-soft)] rounded-2xl px-4 py-3">{error}</p>}
            </form>
          )}
        </div>
      ) : (
        <>
          <div className="relative sticky top-0 bg-[var(--surface)] pb-3 z-10">
            <Search className="w-5 h-5 absolute left-4 top-6 -translate-y-1/2 text-[var(--text-3)] pointer-events-none" />
            <input
              ref={inputRef}
              type="search"
              inputMode="search"
              autoCapitalize="characters"
              autoCorrect="off"
              placeholder="Company or symbol"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) setResults([]);
              }}
              className={`${inputClass} pl-12 pr-12`}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  inputRef.current?.focus();
                }}
                className="absolute right-1 top-0 w-12 h-12 flex items-center justify-center text-[var(--text-3)]"
              >
                {searching ? <Loader2 className="w-5 h-5 animate-spin" /> : <X className="w-5 h-5" />}
              </button>
            )}
          </div>

          {error && <p className="text-sm text-[var(--loss)] px-1 py-2">{error}</p>}

          {!query.trim() ? (
            <p className="text-sm text-[var(--text-3)] text-center py-10">Try “HDFC”, “Tata” or “INFY”</p>
          ) : results.length === 0 && !searching ? (
            <p className="text-sm text-[var(--text-3)] text-center py-10">No matches for “{query}”</p>
          ) : (
            <ul className="-mx-2">
              {results.map((s) => (
                <li key={s.symbol} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => pick(s)}
                    className="flex-1 min-w-0 flex items-center gap-3 px-2 py-3 rounded-2xl text-left active:bg-[var(--surface-2)]"
                  >
                    <span className="w-11 h-11 rounded-2xl bg-[var(--surface-2)] flex items-center justify-center text-sm font-semibold shrink-0">
                      {s.symbol.slice(0, 2)}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-1.5">
                        <span className="text-[15px] font-semibold truncate">{s.symbol.replace(/\.(NS|BO)$/, '')}</span>
                        <span className="text-[11px] text-[var(--text-3)]">{s.exchange}</span>
                        {heldTickers.has(s.symbol) && (
                          <span className="text-[11px] font-semibold text-[var(--info)]">Held</span>
                        )}
                      </span>
                      <span className="block text-[13px] text-[var(--text-2)] truncate">{s.name}</span>
                    </span>
                    <span className="text-right shrink-0">
                      <span className="num block text-[15px] font-medium">{s.price > 0 ? inr(s.price) : '—'}</span>
                      <span className={`num block text-[13px] ${toneClass(s.changePercent)}`}>
                        {signed(s.changePercent || 0, (x) => x.toFixed(2))}%
                      </span>
                    </span>
                  </button>
                  <WatchStar on={watchlist.has(s.symbol)} onClick={() => onToggleWatch(s.symbol)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Sheet>
  );
}

function WatchStar({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <IconButton label={on ? 'Remove from watchlist' : 'Add to watchlist'} onClick={onClick}>
      <Star className={`w-5 h-5 ${on ? 'fill-[var(--warn)] text-[var(--warn)]' : 'text-[var(--text-3)]'}`} />
    </IconButton>
  );
}
