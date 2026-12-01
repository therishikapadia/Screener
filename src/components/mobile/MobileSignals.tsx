'use client';

import React, { useMemo, useState } from 'react';
import { Activity, Info, RefreshCw, Search, ShieldAlert, Star, TrendingUp, X } from 'lucide-react';
import {
  BACKTEST,
  COMPONENTS,
  LABEL_META,
  LABEL_ORDER,
  explainSignal,
  type SignalLabel,
  type SignalRow,
  type SignalsResponse,
} from '../../lib/signals/present';
import { Badge, Button, Chip, EmptyState, IconButton, SectionLabel, Sheet, signed, toneClass } from './ui';

const pct0 = (x: number) => `${(x * 100).toFixed(0)}%`;
const fmtAsOf = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export function SignalBadge({ label, compact }: { label: SignalLabel; compact?: boolean }) {
  return <Badge tone={LABEL_META[label].tone}>{compact ? LABEL_META[label].short : label}</Badge>;
}

function RegimePill({ regime }: { regime: 'RISK-ON' | 'RISK-OFF' }) {
  const on = regime === 'RISK-ON';
  return (
    <span
      className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-semibold ${
        on ? 'bg-[var(--gain-soft)] text-[var(--gain)]' : 'bg-[var(--warn-soft)] text-[var(--warn)]'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${on ? 'bg-[var(--gain)]' : 'bg-[var(--warn)]'}`} />
      Market {on ? 'risk-on' : 'risk-off'}
    </span>
  );
}

/* ---------- breakdown (used in stock sheets) ---------- */

export function SignalBreakdown({
  row,
  data,
  onHowItWorks,
}: {
  row: (SignalRow & { outside?: boolean }) | null;
  data: SignalsResponse | null;
  onHowItWorks: () => void;
}) {
  if (!data) {
    return <div className="h-40 rounded-3xl bg-[var(--surface-2)] animate-pulse" />;
  }
  if (!row) {
    return (
      <div className="rounded-3xl bg-[var(--surface-2)] p-4 text-[13px] text-[var(--text-2)]">
        No momentum signal for this stock — it needs at least ~400 trading days of NSE price history.
      </div>
    );
  }
  return (
    <div className="rounded-3xl bg-[var(--surface-2)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <SignalBadge label={row.label} />
            <span className="num text-sm font-semibold">{Math.round(row.score * 100)}/100</span>
          </div>
          <div className="text-xs text-[var(--text-3)] mt-1.5">
            Percentile vs {data.universeSize} liquid NSE stocks · {fmtAsOf(data.asOf)}
          </div>
        </div>
        <button type="button" onClick={onHowItWorks} className="press inline-flex items-center gap-1 h-8 shrink-0 whitespace-nowrap text-xs font-medium text-[var(--text-2)]">
          <Info className="w-4 h-4" /> How it works
        </button>
      </div>

      <p className="text-[13px] text-[var(--text-1)] leading-relaxed mt-3">{explainSignal(row, data.universeSize)}</p>

      <div className="flex flex-col gap-3 mt-4">
        {COMPONENTS.map((c) => {
          const v = row.pct[c.key];
          return (
            <div key={c.key}>
              <div className="flex justify-between text-[13px]">
                <span className="text-[var(--text-2)]">{c.name}</span>
                <span className="num font-medium">{Math.round(v * 100)}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-[var(--surface-3)] overflow-hidden">
                <div
                  className={`h-full rounded-full ${v >= 0.6 ? 'bg-[var(--gain)]' : v >= 0.4 ? 'bg-[var(--text-3)]' : 'bg-[var(--loss)]'}`}
                  style={{ width: `${Math.max(3, v * 100)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-[var(--hairline)]">
        <RegimePill regime={data.regime} />
        {row.outside && <span className="text-[11px] text-[var(--text-3)] text-right">Not in the signal universe · ranked against it</span>}
      </div>
    </div>
  );
}

/* ---------- how it works ---------- */

export function HowSignalsWorkSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const test = BACKTEST.periods[2];
  return (
    <Sheet open={open} onClose={onClose} tall title="How momentum signals work">
      <p className="text-[15px] text-[var(--text-2)] leading-relaxed">
        Every trading day, each liquid NSE stock in a ~200-stock universe gets a score from price action only. It&apos;s the percentile rank of a
        blend of five measures, each worth 20%:
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {COMPONENTS.map((c) => (
          <li key={c.key} className="rounded-2xl bg-[var(--surface-2)] px-4 py-3">
            <div className="text-[15px] font-medium">{c.name}</div>
            <div className="text-[13px] text-[var(--text-2)]">{c.hint}</div>
          </li>
        ))}
      </ul>

      <SectionLabel>Labels</SectionLabel>
      <div className="rounded-3xl bg-[var(--surface-2)] divide-y divide-[var(--hairline)]">
        {LABEL_ORDER.map((l) => {
          const e = BACKTEST.labelEdge[l];
          return (
            <div key={l} className="flex items-center gap-3 px-4 py-3">
              <span className="w-24 shrink-0">
                <SignalBadge label={l} />
              </span>
              <span className="flex-1 text-[13px] text-[var(--text-2)]">{LABEL_META[l].blurb}</span>
              <span className={`num text-[13px] font-semibold ${toneClass(e.d60)}`}>{signed(e.d60, (x) => x.toFixed(1))}%</span>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-[var(--text-3)] mt-2 px-1">
        Right column: average 60-day return vs the average stock, 2021–2026 (data the rules never saw while being designed).
      </p>

      <SectionLabel>Backtest (with costs)</SectionLabel>
      <div className="rounded-3xl bg-[var(--surface-2)] divide-y divide-[var(--hairline)]">
        {BACKTEST.periods.map((p) => (
          <div key={p.name} className="px-4 py-3">
            <div className="flex justify-between text-[13px]">
              <span className="font-medium">{p.name}</span>
              <span className="text-[var(--text-3)]">{p.range}</span>
            </div>
            <div className="num grid grid-cols-3 gap-2 mt-2 text-[13px]">
              <span>
                Strategy <b className="text-[var(--gain)]">{pct0(p.strategy)}</b>
              </span>
              <span className="text-[var(--text-2)]">Nifty {pct0(p.nifty)}</span>
              <span className="text-[var(--text-2)]">Max fall {pct0(p.maxDD)}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-[var(--text-3)] mt-2 px-1 leading-relaxed">
        Yearly growth (CAGR). {BACKTEST.rules} On held-out data the strategy returned {pct0(test.strategy)} a year vs {pct0(test.nifty)} for
        the Nifty, and {pct0(BACKTEST.costs2x)} with double the trading costs.
      </p>

      <div className="mt-5 flex gap-3 rounded-3xl bg-[var(--warn-soft)] p-4">
        <ShieldAlert className="w-5 h-5 shrink-0 text-[var(--warn)]" />
        <div className="text-[13px] leading-relaxed">
          <p className="font-semibold text-[var(--text-1)]">Not investment advice</p>
          <p className="text-[var(--text-2)] mt-1">
            Momentum can reverse quickly. The strategy lagged the Nifty in 2025 ({pct0(BACKTEST.recentYears[1].strategy)} vs{' '}
            {pct0(BACKTEST.recentYears[1].nifty)}). Past results use Yahoo data with some survivorship bias. Signals ignore fundamentals, news and
            your own goals.
          </p>
        </div>
      </div>
    </Sheet>
  );
}

/* ---------- full list page ---------- */

export function SignalsPage({
  data,
  loading,
  held,
  watched,
  onSelect,
  onRefresh,
  onHowItWorks,
}: {
  data: SignalsResponse | null;
  loading: boolean;
  held: Set<string>;
  watched: Set<string>;
  onSelect: (row: SignalRow) => void;
  onRefresh: () => void;
  onHowItWorks: () => void;
}) {
  const [filter, setFilter] = useState<SignalLabel | 'ALL' | 'MINE'>('ALL');
  const [q, setQ] = useState('');

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    data?.rows.forEach((r) => (c[r.label] = (c[r.label] || 0) + 1));
    return c;
  }, [data]);

  const rows = useMemo(() => {
    if (!data) return [];
    const query = q.trim().toUpperCase();
    return data.rows.filter((r) => {
      const t = `${r.sym}.NS`;
      if (filter === 'MINE' && !held.has(t) && !watched.has(t)) return false;
      if (filter !== 'ALL' && filter !== 'MINE' && r.label !== filter) return false;
      return !query || r.sym.includes(query);
    });
  }, [data, filter, q, held, watched]);

  if (!data) {
    return loading ? (
      <div className="flex flex-col gap-2 pb-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-16 rounded-2xl bg-[var(--surface)] animate-pulse" />
        ))}
        <p className="text-center text-[13px] text-[var(--text-3)] mt-2">Scoring ~200 NSE stocks… the first run takes about 15 seconds.</p>
      </div>
    ) : (
      <EmptyState
        icon={<Activity className="w-7 h-7" />}
        title="Signals unavailable"
        body="Couldn't load the latest scores."
        action={<Button onClick={onRefresh}>Try again</Button>}
      />
    );
  }

  return (
    <div className="pb-6">
      <div className="flex items-center justify-between gap-2">
        <RegimePill regime={data.regime} />
        <span className="flex items-center gap-1.5 text-xs text-[var(--text-3)]">
          {(data.refreshing || loading) && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
          Close of {fmtAsOf(data.asOf)}
        </span>
      </div>
      <p className="text-[13px] text-[var(--text-2)] mt-3 leading-relaxed">
        {data.regime === 'RISK-ON'
          ? 'Nifty 50 is above its 200-day average: the strategy runs fully invested.'
          : 'Nifty 50 is below its 200-day average: the strategy halves its exposure.'}{' '}
        <button type="button" onClick={onHowItWorks} className="font-medium text-[var(--text-1)] underline underline-offset-2">
          How it works
        </button>
      </p>

      <div className="relative mt-4">
        <Search className="w-[18px] h-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-3)] pointer-events-none" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${data.universeSize} stocks`}
          autoCapitalize="characters"
          autoCorrect="off"
          className="w-full h-11 pl-10 pr-10 rounded-2xl bg-[var(--surface)] border border-[var(--hairline)] text-[15px] placeholder:text-[var(--text-3)] focus:outline-none focus:border-[var(--text-3)]"
        />
        {q && (
          <button type="button" aria-label="Clear search" onClick={() => setQ('')} className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-[var(--text-3)]">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 mt-3 pb-1">
        <Chip active={filter === 'ALL'} onClick={() => setFilter('ALL')}>
          All
        </Chip>
        <Chip active={filter === 'MINE'} onClick={() => setFilter('MINE')}>
          Mine
        </Chip>
        {LABEL_ORDER.map((l) => (
          <Chip key={l} active={filter === l} onClick={() => setFilter(l)}>
            {LABEL_META[l].short} · {counts[l] || 0}
          </Chip>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No stocks match" body={filter === 'MINE' ? 'None of your holdings or watchlist stocks are in the signal universe.' : undefined} />
      ) : (
        <ul className="mt-3 bg-[var(--surface)] rounded-3xl border border-[var(--hairline)] divide-y divide-[var(--hairline)] overflow-hidden">
          {rows.map((r) => {
            const rank = data.rows.indexOf(r) + 1;
            const t = `${r.sym}.NS`;
            return (
              <li key={r.sym}>
                <button type="button" onClick={() => onSelect(r)} className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-[var(--surface-2)]">
                  <span className="num w-7 text-[13px] text-[var(--text-3)] text-right shrink-0">{rank}</span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[15px] font-semibold truncate">{r.sym}</span>
                      {held.has(t) && <span className="text-[11px] font-semibold text-[var(--info)]">Held</span>}
                      {!held.has(t) && watched.has(t) && <Star className="w-3.5 h-3.5 fill-[var(--warn)] text-[var(--warn)]" />}
                    </span>
                    <span className="num block text-[13px] text-[var(--text-2)]">
                      {signed(r.ret12_1 * 100, (x) => x.toFixed(0))}% 12m ·{' '}
                      {r.belowHigh < 0.005 ? 'at 52W high' : `${(r.belowHigh * 100).toFixed(0)}% off high`}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1 shrink-0">
                    <SignalBadge label={r.label} compact />
                    <span className="num text-[11px] text-[var(--text-3)]">{Math.round(r.score * 100)}/100</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-[var(--text-3)] mt-3 px-1 leading-relaxed">
        Rule-based price-momentum ranking, not a recommendation to buy or sell. Do your own research.
      </p>
    </div>
  );
}

/* ---------- sheet for any universe stock ---------- */

export function SignalStockSheet({
  row,
  data,
  watching,
  onToggleWatch,
  onBuy,
  onClose,
  onHowItWorks,
}: {
  row: SignalRow | null;
  data: SignalsResponse | null;
  watching: boolean;
  onToggleWatch: (ticker: string) => void;
  onBuy: (ticker: string) => void;
  onClose: () => void;
  onHowItWorks: () => void;
}) {
  if (!row) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  const t = `${row.sym}.NS`;
  return (
    <Sheet
      open
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          {row.sym}
          <IconButton label={watching ? 'Remove from watchlist' : 'Add to watchlist'} onClick={() => onToggleWatch(t)} className="-my-2">
            <Star className={`w-5 h-5 ${watching ? 'fill-[var(--warn)] text-[var(--warn)]' : 'text-[var(--text-3)]'}`} />
          </IconButton>
        </span>
      }
      subtitle="Momentum signal"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => onToggleWatch(t)}>
            <Star className="w-5 h-5" /> {watching ? 'Watching' : 'Watch'}
          </Button>
          <Button variant="gain" onClick={() => onBuy(t)}>
            <TrendingUp className="w-5 h-5" /> Log a buy
          </Button>
        </div>
      }
    >
      <SignalBreakdown row={row} data={data} onHowItWorks={onHowItWorks} />
    </Sheet>
  );
}
