'use client';

import React from 'react';
import { BellPlus, Check, Copy, LineChart, Star } from 'lucide-react';
import { formatSplit, type SplitEvent } from '../../lib/portfolio-math';
import type { Holding } from './types';
import { ActionBadge } from './MobileHoldingsView';
import { Button, IconButton, Sheet, displayTicker, inr, inrCompact, pct, signed, toneClass } from './ui';
import type { SignalRow, SignalsResponse } from '../../lib/signals/present';
import { SignalBadge, SignalBreakdown } from './MobileSignals';

interface HoldingDetailSheetProps {
  holding: Holding | null;
  onClose: () => void;
  onTrade: (ticker: string, type: 'BUY' | 'SELL', price: number) => void;
  onChart: (ticker: string) => void;
  onAlert: (ticker: string, price: number) => void;
  onCopy: (h: Holding) => void;
  copied: boolean;
  watching: boolean;
  onToggleWatch: (ticker: string) => void;
  dividends: number;
  xirr: number | null;
  splits: SplitEvent[];
  signal: (SignalRow & { outside?: boolean }) | null;
  signals: SignalsResponse | null;
  onHowSignalsWork: () => void;
}

export function HoldingDetailSheet({
  holding: h,
  onClose,
  onTrade,
  onChart,
  onAlert,
  onCopy,
  copied,
  watching,
  onToggleWatch,
  dividends,
  xirr,
  splits,
  signal,
  signals,
  onHowSignalsWork,
}: HoldingDetailSheetProps) {
  if (!h) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  const owned = h.quantity > 0;

  const q = h.quote || {};
  const dayPct: number = q.changePercent ?? 0;
  const dayAbs: number = q.change ?? 0;
  const low: number = q.fiftyTwoWeekLow || 0;
  const high: number = q.fiftyTwoWeekHigh || 0;
  const rangePos = high > low ? Math.min(100, Math.max(0, ((h.currentPrice - low) / (high - low)) * 100)) : null;
  const avgPos = high > low ? Math.min(100, Math.max(0, ((h.avgCost - low) / (high - low)) * 100)) : null;

  const num = (v: number | null | undefined, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d));

  const fundamentals: [string, string][] = [
    ['P/E', num(q.peRatio)],
    ['P/B', num(q.pbRatio)],
    ['Industry P/B', num(q.industryPb)],
    ['ROCE', q.roce != null ? `${q.roce}%` : '—'],
    ['ROC', q.roc != null ? `${q.roc}%` : '—'],
    ['Beta', num(q.beta)],
    ['Div. yield', pct(q.dividendYield)],
    ['Debt / equity', num(q.debtToEquity, 1)],
    ['Profit margin', pct(q.profitMargin, 1)],
    ['EPS', q.eps != null ? inr(q.eps) : '—'],
    ['50 DMA', q.fiftyDayAverage ? inr(q.fiftyDayAverage, 0) : '—'],
    ['Market cap', q.marketCap ? inrCompact(q.marketCap) : '—'],
  ];

  return (
    <Sheet
      open
      onClose={onClose}
      tall
      title={
        <span className="flex items-center gap-2">
          {displayTicker(h.ticker)}
          {q.exchange && <span className="text-xs font-medium text-[var(--text-3)]">{q.exchange}</span>}
          <IconButton
            label={watching ? 'Remove from watchlist' : 'Add to watchlist'}
            onClick={() => onToggleWatch(h.ticker)}
            className="-my-2"
          >
            <Star className={`w-5 h-5 ${watching ? 'fill-[var(--warn)] text-[var(--warn)]' : 'text-[var(--text-3)]'}`} />
          </IconButton>
        </span>
      }
      subtitle={q.name || q.sector}
      footer={
        owned ? (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="loss" onClick={() => onTrade(h.ticker, 'SELL', h.currentPrice)}>
              Sell
            </Button>
            <Button variant="gain" onClick={() => onTrade(h.ticker, 'BUY', h.currentPrice)}>
              Buy more
            </Button>
          </div>
        ) : (
          <Button variant="gain" className="w-full" onClick={() => onTrade(h.ticker, 'BUY', h.currentPrice)}>
            Buy
          </Button>
        )
      }
    >
      {/* Price */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="num text-[32px] leading-none font-semibold tracking-tight">{inr(h.currentPrice)}</div>
          <div className={`num mt-2 text-sm font-medium ${toneClass(dayPct)}`}>
            {signed(dayAbs, (x) => x.toFixed(2))} ({signed(dayPct, (x) => x.toFixed(2))}%) today
          </div>
        </div>
        {signal && <SignalBadge label={signal.label} />}
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-3 gap-2 mt-5">
        <QuickAction icon={<LineChart className="w-5 h-5" />} label="Chart" onClick={() => onChart(h.ticker)} />
        <QuickAction icon={<BellPlus className="w-5 h-5" />} label="Alert" onClick={() => onAlert(h.ticker, h.currentPrice)} />
        <QuickAction
          icon={copied ? <Check className="w-5 h-5 text-[var(--gain)]" /> : <Copy className="w-5 h-5" />}
          label={copied ? 'Copied' : 'Copy'}
          onClick={() => onCopy(h)}
        />
      </div>

      {/* Momentum signal */}
      <h3 className="mt-7 mb-2 text-[13px] font-semibold uppercase tracking-wide text-[var(--text-3)]">Momentum signal</h3>
      <SignalBreakdown row={signal} data={signals} onHowItWorks={onHowSignalsWork} />

      {/* 52-week range */}
      {rangePos !== null && (
        <div className="mt-6">
          <div className="flex justify-between text-[13px] text-[var(--text-2)] mb-2">
            <span>52-week range</span>
            <span className="text-[var(--text-3)]">{Math.round(rangePos)}% of range</span>
          </div>
          <div className="relative h-2 rounded-full bg-[var(--surface-2)]">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[var(--loss)] via-[var(--warn)] to-[var(--gain)] opacity-60"
              style={{ width: `${rangePos}%` }}
            />
            {owned && avgPos !== null && (
              <span
                className="absolute -top-1 w-0.5 h-4 bg-[var(--text-2)]"
                style={{ left: `${avgPos}%` }}
                title="Your average cost"
              />
            )}
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[var(--text-1)] ring-4 ring-[var(--surface)]"
              style={{ left: `${rangePos}%` }}
            />
          </div>
          <div className="num flex justify-between text-[13px] mt-2">
            <span className="text-[var(--text-2)]">{inr(low, 0)}</span>
            {owned && avgPos !== null && <span className="text-[var(--text-3)]">┃ your avg {inr(h.avgCost, 0)}</span>}
            <span className="text-[var(--text-2)]">{inr(high, 0)}</span>
          </div>
        </div>
      )}

      {/* Position */}
      {owned && (
      <>
      <h3 className="mt-7 mb-2 text-[13px] font-semibold uppercase tracking-wide text-[var(--text-3)]">Your position</h3>
      <div className="rounded-3xl bg-[var(--surface-2)] p-4 grid grid-cols-2 gap-y-4 gap-x-3">
        <Metric label="Shares" value={String(h.quantity)} />
        <Metric label="Avg. cost" value={inr(h.avgCost)} />
        <Metric label="Invested" value={inr(h.totalCost, 0)} />
        <Metric label="Current value" value={inr(h.currentValue, 0)} />
        <Metric
          label="Unrealized P&L"
          value={signed(h.unrealizedPl, (x) => inr(x, 0))}
          sub={`${signed(h.unrealizedReturn, (x) => x.toFixed(2))}%`}
          tone={toneClass(h.unrealizedPl)}
        />
        <Metric label="Realized P&L" value={signed(h.realizedPl, (x) => inr(x, 0))} tone={toneClass(h.realizedPl)} />
        <Metric label="Dividends earned" value={inr(dividends, 0)} tone={dividends > 0 ? 'text-[var(--gain)]' : undefined} />
        <Metric label="XIRR" value={xirr != null ? `${signed(xirr * 100, (x) => x.toFixed(1))}%` : '—'} tone={xirr != null ? toneClass(xirr) : undefined} />
      </div>
      {splits.length > 0 && (
        <p className="text-[13px] text-[var(--text-2)] mt-2 px-1">
          Adjusted for {splits.map((sp) => `${formatSplit(sp.ratio)} (${new Date(sp.date + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })})`).join(', ')}.
        </p>
      )}
      </>
      )}

      {/* Valuation */}
      <h3 className="mt-7 mb-2 text-[13px] font-semibold uppercase tracking-wide text-[var(--text-3)]">Valuation</h3>
      <div className="rounded-3xl bg-[var(--surface-2)] p-4">
        <div className="flex items-center justify-between gap-3 mb-4">
          <span className="text-[13px] text-[var(--text-2)]">Fair-value model (PEG)</span>
          <ActionBadge action={h.action} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Metric label="Fair value" value={h.fairValue ? inr(h.fairValue, 0) : '—'} />
          <Metric
            label="Margin of safety"
            value={pct(h.marginOfSafety, 1)}
            tone={h.marginOfSafety != null ? toneClass(h.marginOfSafety) : undefined}
          />
        </div>
      </div>

      {/* Fundamentals */}
      <h3 className="mt-7 mb-2 text-[13px] font-semibold uppercase tracking-wide text-[var(--text-3)]">Fundamentals</h3>
      <div className="rounded-3xl bg-[var(--surface-2)] px-4 divide-y divide-[var(--hairline)]">
        {fundamentals.map(([k, v]) => (
          <div key={k} className="flex justify-between py-3 text-[15px]">
            <span className="text-[var(--text-2)]">{k}</span>
            <span className="num font-medium">{v}</span>
          </div>
        ))}
      </div>
      {q.sector && (
        <p className="text-[13px] text-[var(--text-3)] mt-3 px-1">
          {q.sector}
          {q.industry && q.industry !== 'N/A' ? ` · ${q.industry}` : ''}
        </p>
      )}
    </Sheet>
  );
}

function QuickAction({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press h-16 rounded-2xl bg-[var(--surface-2)] flex flex-col items-center justify-center gap-1 text-[13px] font-medium"
    >
      {icon}
      {label}
    </button>
  );
}

function Metric({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-[var(--text-2)]">{label}</div>
      <div className={`num text-base font-semibold mt-0.5 truncate ${tone ?? ''}`}>{value}</div>
      {sub && <div className={`num text-[13px] ${tone ?? 'text-[var(--text-2)]'}`}>{sub}</div>}
    </div>
  );
}
