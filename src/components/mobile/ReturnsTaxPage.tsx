'use client';

import React, { useState } from 'react';
import { ChevronDown, Coins, Hourglass, Info, Scissors } from 'lucide-react';
import { formatSplit } from '../../lib/portfolio-math';
import type { PortfolioAnalytics } from './usePortfolioAnalytics';
import type { Holding } from './types';
import { Badge, EmptyState, SectionLabel, displayTicker, inr, inrCompact, signed, toneClass } from './ui';

const pctStr = (r: number | null | undefined) => (r == null ? '—' : `${signed(r * 100, (x) => x.toFixed(1))}%`);
const card = 'rounded-3xl bg-[var(--surface)] border border-[var(--hairline)]';

export function ReturnsTaxPage({ a, holdings, loading }: { a: PortfolioAnalytics; holdings: Holding[]; loading: boolean }) {
  const { summary, tax, xirrs, dividends, splits } = a;
  const [openFy, setOpenFy] = useState<string | null>(null);
  const [showAllDivs, setShowAllDivs] = useState(false);

  const invested = holdings.reduce((s, h) => s + h.totalCost, 0);
  const value = holdings.reduce((s, h) => s + h.currentValue, 0);
  const realized = holdings.reduce((s, h) => s + h.realizedPl, 0);
  const totalReturn = value - invested + realized + summary.totalDividends;

  const perStock = holdings
    .filter((h) => h.quantity > 0)
    .map((h) => ({ h, x: xirrs.perStock[h.ticker] ?? null, div: summary.dividendsByTicker[h.ticker] || 0 }))
    .sort((p, q) => (q.x ?? -Infinity) - (p.x ?? -Infinity));

  return (
    <div className="pb-6">
      {/* Returns */}
      <div className={`${card} p-4`}>
        <div className="text-[13px] text-[var(--text-2)]">XIRR · annualised return</div>
        <div className={`num text-[34px] leading-tight font-semibold tracking-tight ${xirrs.overall != null ? toneClass(xirrs.overall) : ''}`}>
          {loading && xirrs.overall == null ? '…' : pctStr(xirrs.overall)}
        </div>
        <p className="text-[13px] text-[var(--text-2)] mt-1">
          Accounts for when you invested each rupee, plus sales and dividends.
        </p>
        <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-[var(--hairline)]">
          <Mini label="Total return" value={signed(totalReturn, inrCompact)} tone={toneClass(totalReturn)} />
          <Mini label="Dividends earned" value={inrCompact(summary.totalDividends)} />
        </div>
      </div>

      {/* Tax-planning callouts */}
      {(summary.ltcgRoom > 1000 || summary.turningLongSoon.length > 0) && (
        <>
          <SectionLabel>Tax planning · {summary.fy}</SectionLabel>
          <div className="flex flex-col gap-2">
            {summary.ltcgRoom > 1000 && (
              <Callout icon={<Coins className="w-5 h-5" />} tone="gain" title={`${inr(summary.ltcgRoom, 0)} of long-term gains can be booked tax-free`}>
                You&apos;ve used {inr(summary.realizedLtThisFy, 0)} of the {inr(summary.exemption, 0)} LTCG exemption this year. Selling and rebuying
                (“tax harvesting”) resets your cost base higher.
              </Callout>
            )}
            {summary.turningLongSoon.slice(0, 3).map((l, i) => (
              <Callout key={i} icon={<Hourglass className="w-5 h-5" />} tone="warn" title={`${displayTicker(l.ticker)} turns long-term in ${l.daysToLongTerm} day${l.daysToLongTerm === 1 ? '' : 's'}`}>
                {Math.round(l.quantity)} shares bought {fmt(l.buyDate)} with {inr(l.gain, 0)} gain. Selling now is taxed at 20%; waiting drops it to 12.5%.
              </Callout>
            ))}
          </div>
        </>
      )}

      {/* Unrealized split */}
      <SectionLabel>Unrealised gains</SectionLabel>
      <div className={`${card} p-4 grid grid-cols-2 gap-3`}>
        <Mini label="Short-term (≤ 1 yr)" value={signed(summary.stUnrealized, inrCompact)} tone={toneClass(summary.stUnrealized)} />
        <Mini label="Long-term (> 1 yr)" value={signed(summary.ltUnrealized, inrCompact)} tone={toneClass(summary.ltUnrealized)} />
      </div>

      {/* Realized gains by FY */}
      <SectionLabel>Capital gains by financial year</SectionLabel>
      {tax.length === 0 ? (
        <div className={card}>
          <EmptyState title="No sales yet" body="Realised gains and an estimated tax figure appear here once you sell shares." />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {tax.map((t) => {
            const open = openFy === t.fy;
            return (
              <div key={t.fy} className={`${card} overflow-hidden`}>
                <button type="button" onClick={() => setOpenFy(open ? null : t.fy)} className="w-full text-left p-4" aria-expanded={open}>
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] font-semibold">{t.fy}</span>
                    <span className="flex items-center gap-1 text-[13px] text-[var(--text-2)]">
                      Est. tax <span className="num font-semibold text-[var(--text-1)]">{inr(t.estimatedTax, 0)}</span>
                      <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <Mini label="Short-term" value={signed(t.stcg, (x) => inr(x, 0))} tone={toneClass(t.stcg)} />
                    <Mini label="Long-term" value={signed(t.ltcg, (x) => inr(x, 0))} tone={toneClass(t.ltcg)} sub={`${inrCompact(t.exemption)} exempt`} />
                  </div>
                </button>
                {open && (
                  <ul className="border-t border-[var(--hairline)] divide-y divide-[var(--hairline)] anim-rise">
                    {t.lots.map((l, i) => (
                      <li key={i} className="px-4 py-3 flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[15px] font-medium">{displayTicker(l.ticker)}</span>
                            <Badge tone={l.longTerm ? 'info' : 'neutral'}>{l.longTerm ? 'LTCG' : 'STCG'}</Badge>
                          </div>
                          <div className="num text-[13px] text-[var(--text-2)] truncate">
                            {Math.round(l.quantity * 100) / 100} · {fmt(l.buyDate)} → {fmt(l.sellDate)}
                          </div>
                        </div>
                        <span className={`num text-[15px] font-semibold ${toneClass(l.gain)}`}>{signed(l.gain, (x) => inr(x, 0))}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
          <p className="flex gap-2 text-xs text-[var(--text-3)] leading-relaxed px-1 mt-1">
            <Info className="w-4 h-4 shrink-0" />
            Estimate only: FIFO matching, 20% STCG / 12.5% LTCG for sales from 23 Jul 2024 (15% / 10% before), plus 4% cess. Ignores surcharge,
            grandfathering of pre-2018 purchases, loss carry-forward and your slab. Confirm with your broker&apos;s tax P&amp;L.
          </p>
        </div>
      )}

      {/* Per-stock */}
      {perStock.length > 0 && (
        <>
          <SectionLabel>Return by stock</SectionLabel>
          <ul className={`${card} divide-y divide-[var(--hairline)] overflow-hidden`}>
            {perStock.map(({ h, x, div }) => (
              <li key={h.ticker} className="px-4 py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-medium">{displayTicker(h.ticker)}</div>
                  <div className="num text-[13px] text-[var(--text-2)]">
                    {signed(h.unrealizedReturn, (v) => v.toFixed(1))}% absolute{div > 0 ? ` · ${inrCompact(div)} dividends` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className={`num text-[15px] font-semibold ${x != null ? toneClass(x) : 'text-[var(--text-3)]'}`}>{pctStr(x)}</div>
                  <div className="text-[11px] text-[var(--text-3)]">XIRR</div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Dividends */}
      <SectionLabel>Dividends received</SectionLabel>
      {dividends.length === 0 ? (
        <div className={card}>
          <EmptyState icon={<Coins className="w-7 h-7" />} title="No dividends yet" body="Dividends paid on shares you held before each ex-date show up here." />
        </div>
      ) : (
        <div className={`${card} overflow-hidden`}>
          <div className="grid grid-cols-2 gap-3 p-4 border-b border-[var(--hairline)]">
            <Mini label={`This ${summary.fy.replace('FY ', 'FY ')}`} value={inr(summary.fyDividends, 0)} />
            <Mini label="All time" value={inr(summary.totalDividends, 0)} />
          </div>
          <ul className="divide-y divide-[var(--hairline)]">
            {(showAllDivs ? dividends : dividends.slice(0, 6)).map((d, i) => (
              <li key={i} className="px-4 py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-medium">{displayTicker(d.ticker)}</div>
                  <div className="num text-[13px] text-[var(--text-2)]">
                    {inr(d.perShare)} × {Math.round(d.shares * 100) / 100} · ex-date {fmt(d.date)}
                  </div>
                </div>
                <span className="num text-[15px] font-semibold text-[var(--gain)]">+{inr(d.amount, 0)}</span>
              </li>
            ))}
          </ul>
          {dividends.length > 6 && (
            <button type="button" onClick={() => setShowAllDivs((v) => !v)} className="w-full h-12 text-sm font-medium border-t border-[var(--hairline)]">
              {showAllDivs ? 'Show less' : `Show all ${dividends.length}`}
            </button>
          )}
        </div>
      )}
      <p className="text-xs text-[var(--text-3)] px-1 mt-2">Gross amounts before TDS, based on shares held the day before each ex-date.</p>

      {/* Corporate actions */}
      {splits.length > 0 && (
        <>
          <SectionLabel>Splits & bonus issues applied</SectionLabel>
          <ul className={`${card} divide-y divide-[var(--hairline)] overflow-hidden`}>
            {splits.map((s, i) => (
              <li key={i} className="px-4 py-3 flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[var(--info-soft)] text-[var(--info)] flex items-center justify-center shrink-0">
                  <Scissors className="w-5 h-5" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-medium">{displayTicker(s.ticker)}</div>
                  <div className="text-[13px] text-[var(--text-2)]">
                    {formatSplit(s.ratio)} on {fmt(s.date)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-xs text-[var(--text-3)] px-1 mt-2">
            Earlier trades are restated in today&apos;s share terms (quantity × ratio, price ÷ ratio), so your quantity and average cost match the
            current share price.
          </p>
        </>
      )}
    </div>
  );
}

const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });

function Mini({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-[var(--text-2)]">{label}</div>
      <div className={`num text-lg font-semibold mt-0.5 truncate ${tone ?? ''}`}>{value}</div>
      {sub && <div className="text-xs text-[var(--text-3)]">{sub}</div>}
    </div>
  );
}

function Callout({ icon, title, children, tone }: { icon: React.ReactNode; title: string; children: React.ReactNode; tone: 'gain' | 'warn' }) {
  return (
    <div className="flex gap-3 p-4 rounded-3xl bg-[var(--surface)] border border-[var(--hairline)]">
      <span
        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
          tone === 'gain' ? 'bg-[var(--gain-soft)] text-[var(--gain)]' : 'bg-[var(--warn-soft)] text-[var(--warn)]'
        }`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <div className="text-[15px] font-semibold leading-snug">{title}</div>
        <p className="text-[13px] text-[var(--text-2)] mt-1 leading-relaxed">{children}</p>
      </div>
    </div>
  );
}
