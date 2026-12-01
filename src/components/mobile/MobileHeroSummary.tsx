'use client';

import React from 'react';
import { RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import type { Totals } from './types';
import { inr, inrCompact, signed, toneClass } from './ui';

interface MobileHeroSummaryProps {
  totals: Totals;
  loading: boolean;
  lastUpdated: Date | null;
  onRefresh: () => void;
}

export function MobileHeroSummary({ totals, loading, lastUpdated, onRefresh }: MobileHeroSummaryProps) {
  const dayUp = totals.todayProfit >= 0;
  const [whole, fraction] = inr(totals.currentValue).split('.');

  return (
    <section className="px-4 pt-2 pb-4">
      <div className="text-sm text-[var(--text-2)]">Current value</div>
      <div className="num mt-1 text-[38px] leading-none font-semibold tracking-tight text-[var(--text-1)]">
        {whole}
        <span className="text-2xl text-[var(--text-3)]">.{fraction}</span>
      </div>

      <div className="mt-3 flex items-center gap-2 flex-wrap">
        <span
          className={`num inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-sm font-semibold ${
            dayUp ? 'bg-[var(--gain-soft)] text-[var(--gain)]' : 'bg-[var(--loss-soft)] text-[var(--loss)]'
          }`}
        >
          {dayUp ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
          {signed(totals.todayProfit, (x) => inr(x, 0))} ({signed(totals.todayReturn, (x) => x.toFixed(2))}%)
        </span>
        <span className="text-sm text-[var(--text-2)]">today</span>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="press ml-auto inline-flex items-center gap-1.5 h-8 px-2 rounded-full text-xs text-[var(--text-3)]"
          aria-label="Refresh prices"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading
            ? 'Updating'
            : lastUpdated
              ? lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
              : 'Refresh'}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 rounded-3xl bg-[var(--surface)] border border-[var(--hairline)] divide-x divide-[var(--hairline)]">
        <Stat label="Invested" value={inrCompact(totals.totalCost)} />
        <Stat
          label="Total P&L"
          value={signed(totals.totalUnrealized, inrCompact)}
          sub={`${signed(totals.unrealizedReturn, (x) => x.toFixed(2))}%`}
          tone={toneClass(totals.totalUnrealized)}
        />
        <Stat
          label="Realized"
          value={signed(totals.totalRealized, inrCompact)}
          tone={toneClass(totals.totalRealized)}
          sub={totals.portfolioBeta !== null ? `β ${totals.portfolioBeta.toFixed(2)}` : undefined}
        />
      </div>
    </section>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="px-3 py-3 min-w-0">
      <div className="text-xs text-[var(--text-3)]">{label}</div>
      <div className={`num mt-1 text-[15px] font-semibold truncate ${tone ?? 'text-[var(--text-1)]'}`}>{value}</div>
      {sub && <div className={`num text-xs mt-0.5 ${tone ?? 'text-[var(--text-2)]'}`}>{sub}</div>}
    </div>
  );
}
