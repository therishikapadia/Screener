'use client';

import React, { useState } from 'react';
import { ArrowDownUp, Check, Copy, PackageOpen, Search, Star, X } from 'lucide-react';
import type { Holding } from './types';
import type { SignalRow } from '../../lib/signals/present';
import { SignalBadge } from './MobileSignals';
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  Segmented,
  Sheet,
  actionTone,
  displayTicker,
  inr,
  signed,
  toneClass,
} from './ui';

interface MobileHoldingsViewProps {
  holdings: Holding[];
  totalCount: number;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  sortBy: string | null;
  sortOrder: 'asc' | 'desc';
  setSort: (key: string, order: 'asc' | 'desc') => void;
  onSelect: (ticker: string) => void;
  onAddStock: () => void;
  onCopyAll: () => void;
  copiedAll: boolean;
  isLoadingQuotes: boolean;
  watchItems: Holding[];
  view: 'HOLDINGS' | 'WATCH';
  setView: (v: 'HOLDINGS' | 'WATCH') => void;
  onSearch: () => void;
  signalOf: (ticker: string) => SignalRow | null;
}

const SORT_OPTIONS = [
  { key: 'currentValue', label: 'Current value' },
  { key: 'unrealizedPl', label: 'Profit & loss' },
  { key: 'dayChange', label: "Today's change" },
  { key: 'ticker', label: 'Name' },
  { key: 'signal', label: 'Momentum signal' },
  { key: 'buySellSuggestion', label: 'Margin of safety' },
];

export function MobileHoldingsView({
  holdings,
  totalCount,
  searchQuery,
  setSearchQuery,
  sortBy,
  sortOrder,
  setSort,
  onSelect,
  onAddStock,
  onCopyAll,
  copiedAll,
  isLoadingQuotes,
  watchItems,
  view,
  setView,
  onSearch,
  signalOf,
}: MobileHoldingsViewProps) {
  const [sortOpen, setSortOpen] = useState(false);
  const sortLabel = SORT_OPTIONS.find((o) => o.key === sortBy)?.label ?? 'Name';

  const switcher = (
    <Segmented
      className="mb-3"
      value={view}
      onChange={setView}
      options={[
        { value: 'HOLDINGS', label: `Holdings${totalCount ? ` · ${totalCount}` : ''}` },
        { value: 'WATCH', label: `Watchlist${watchItems.length ? ` · ${watchItems.length}` : ''}` },
      ]}
    />
  );

  if (view === 'WATCH') {
    return (
      <div className="px-4 pb-6">
        {switcher}
        {watchItems.length === 0 ? (
          <EmptyState
            icon={<Star className="w-7 h-7" />}
            title="Your watchlist is empty"
            body="Search for a stock and tap the star to follow its price without buying it."
            action={<Button onClick={onSearch}>Find stocks</Button>}
          />
        ) : (
          <>
            <ul className="bg-[var(--surface)] rounded-3xl border border-[var(--hairline)] divide-y divide-[var(--hairline)] overflow-hidden">
              {watchItems.map((w) => (
                <WatchRow key={w.ticker} w={w} onSelect={onSelect} loading={isLoadingQuotes} signal={signalOf(w.ticker)} />
              ))}
            </ul>
            <Button variant="secondary" className="w-full mt-3" onClick={onSearch}>
              <Search className="w-5 h-5" /> Add stocks
            </Button>
          </>
        )}
      </div>
    );
  }

  if (totalCount === 0) {
    return (
      <div className="px-4 pb-6">
        {switcher}
        <EmptyState
          icon={<PackageOpen className="w-7 h-7" />}
          title="No holdings yet"
          body="Search for a stock and log your first buy to start tracking value, P&L and alerts."
          action={<Button onClick={onAddStock}>Add your first stock</Button>}
        />
      </div>
    );
  }

  return (
    <div className="px-4 pb-6">
      {switcher}
      <div className="flex items-center gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="w-[18px] h-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-3)] pointer-events-none" />
          <input
            type="search"
            inputMode="search"
            placeholder="Filter holdings"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-11 pl-10 pr-10 rounded-2xl bg-[var(--surface)] border border-[var(--hairline)] text-[15px] text-[var(--text-1)] placeholder:text-[var(--text-3)] focus:outline-none focus:border-[var(--text-3)]"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear filter"
              onClick={() => setSearchQuery('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-[var(--text-3)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <IconButton label={copiedAll ? 'Copied' : 'Copy holdings'} onClick={onCopyAll} className="bg-[var(--surface)] border border-[var(--hairline)]">
          {copiedAll ? <Check className="w-5 h-5 text-[var(--gain)]" /> : <Copy className="w-5 h-5" />}
        </IconButton>
      </div>

      <div className="flex items-center justify-between px-1 mb-2">
        <span className="text-sm text-[var(--text-2)]">
          {holdings.length} {holdings.length === 1 ? 'stock' : 'stocks'}
        </span>
        <button
          type="button"
          onClick={() => setSortOpen(true)}
          className="press inline-flex items-center gap-1.5 h-9 px-2 -mr-2 text-sm font-medium text-[var(--text-1)]"
        >
          <ArrowDownUp className="w-4 h-4 text-[var(--text-2)]" />
          {sortLabel}
          <span className="text-[var(--text-3)]">{sortOrder === 'asc' ? '↑' : '↓'}</span>
        </button>
      </div>

      {holdings.length === 0 ? (
        <EmptyState title={`No match for “${searchQuery}”`} body="Try a different symbol or company name." />
      ) : (
        <ul className="bg-[var(--surface)] rounded-3xl border border-[var(--hairline)] divide-y divide-[var(--hairline)] overflow-hidden">
          {holdings.map((h) => (
            <HoldingRow key={h.ticker} h={h} onSelect={onSelect} loading={isLoadingQuotes} signal={signalOf(h.ticker)} />
          ))}
        </ul>
      )}

      <Sheet open={sortOpen} onClose={() => setSortOpen(false)} title="Sort holdings">
        <div className="flex flex-col">
          {SORT_OPTIONS.map((o) => {
            const active = sortBy === o.key;
            return (
              <div key={o.key} className="flex items-center gap-2 py-1">
                <span className={`flex-1 text-[15px] ${active ? 'font-semibold text-[var(--text-1)]' : 'text-[var(--text-1)]'}`}>
                  {o.label}
                </span>
                {(['desc', 'asc'] as const).map((ord) => {
                  const on = active && sortOrder === ord;
                  return (
                    <button
                      key={ord}
                      type="button"
                      onClick={() => {
                        setSort(o.key, ord);
                        setSortOpen(false);
                      }}
                      className={`press h-10 px-3 rounded-xl text-sm font-medium ${
                        on ? 'bg-[var(--text-1)] text-[var(--app-bg)]' : 'bg-[var(--surface-2)] text-[var(--text-2)]'
                      }`}
                    >
                      {o.key === 'ticker' ? (ord === 'asc' ? 'A→Z' : 'Z→A') : ord === 'desc' ? 'High' : 'Low'}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </Sheet>
    </div>
  );
}

function HoldingRow({ h, onSelect, loading, signal }: { h: Holding; onSelect: (t: string) => void; loading: boolean; signal: SignalRow | null }) {
  const dayPct: number = h.quote?.changePercent ?? 0;
  const priceMissing = !h.currentPrice;

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(h.ticker)}
        className="w-full text-left px-4 py-3.5 active:bg-[var(--surface-2)] transition-colors"
      >
        <div className="flex items-baseline justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-base font-semibold tracking-tight text-[var(--text-1)] truncate">
              {displayTicker(h.ticker)}
            </span>
            {signal && <SignalBadge label={signal.label} compact />}
          </div>
          {priceMissing ? (
            <span className={`h-4 w-20 rounded bg-[var(--surface-2)] ${loading ? 'animate-pulse' : ''}`} />
          ) : (
            <span className={`num text-base font-semibold ${toneClass(h.unrealizedPl)}`}>
              {signed(h.unrealizedPl, (x) => inr(x, 0))}
            </span>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-3 mt-0.5">
          <span className="text-[13px] text-[var(--text-2)] truncate">{h.quote?.name || displayTicker(h.ticker)}</span>
          {!priceMissing && (
            <span className={`num text-[13px] font-medium ${toneClass(h.unrealizedPl)}`}>
              {signed(h.unrealizedReturn, (x) => x.toFixed(2))}%
            </span>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-3 mt-2 text-[13px]">
          <span className="num text-[var(--text-3)]">
            {h.quantity} × {inr(h.avgCost)}
          </span>
          {!priceMissing && (
            <span className="num text-[var(--text-2)]">
              {inr(h.currentPrice)}{' '}
              <span className={toneClass(dayPct)}>({signed(dayPct, (x) => x.toFixed(2))}%)</span>
            </span>
          )}
        </div>
      </button>
    </li>
  );
}

function WatchRow({ w, onSelect, loading, signal }: { w: Holding; onSelect: (t: string) => void; loading: boolean; signal: SignalRow | null }) {
  const dayPct: number = w.quote?.changePercent ?? 0;
  const low: number = w.quote?.fiftyTwoWeekLow || 0;
  const high: number = w.quote?.fiftyTwoWeekHigh || 0;
  const pos = high > low && w.currentPrice ? Math.min(100, Math.max(0, ((w.currentPrice - low) / (high - low)) * 100)) : null;
  return (
    <li>
      <button type="button" onClick={() => onSelect(w.ticker)} className="w-full text-left px-4 py-3.5 active:bg-[var(--surface-2)] transition-colors">
        <div className="flex items-baseline justify-between gap-3">
          <span className="flex items-center gap-2 min-w-0">
            <span className="text-base font-semibold tracking-tight truncate">{displayTicker(w.ticker)}</span>
            {signal && <SignalBadge label={signal.label} compact />}
          </span>
          {w.currentPrice ? (
            <span className="num text-base font-semibold">{inr(w.currentPrice)}</span>
          ) : (
            <span className={`h-4 w-20 rounded bg-[var(--surface-2)] ${loading ? 'animate-pulse' : ''}`} />
          )}
        </div>
        <div className="flex items-baseline justify-between gap-3 mt-0.5">
          <span className="text-[13px] text-[var(--text-2)] truncate">{w.quote?.name || displayTicker(w.ticker)}</span>
          {w.currentPrice > 0 && (
            <span className={`num text-[13px] font-medium ${toneClass(dayPct)}`}>{signed(dayPct, (x) => x.toFixed(2))}%</span>
          )}
        </div>
        {pos !== null && (
          <div className="flex items-center gap-2 mt-2.5">
            <span className="text-[11px] text-[var(--text-3)] w-12">52W</span>
            <div className="relative flex-1 h-1 rounded-full bg-[var(--surface-3)]">
              <span className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--text-1)]" style={{ left: `${pos}%` }} />
            </div>
            <span className="num text-[11px] text-[var(--text-3)] w-10 text-right">{Math.round(pos)}%</span>
          </div>
        )}
      </button>
    </li>
  );
}

export function ActionBadge({ action }: { action: string }) {
  return <Badge tone={actionTone(action)}>{action}</Badge>;
}
