'use client';

import React, { useMemo, useState } from 'react';
import { Area, ComposedChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LineChart as LineChartIcon } from 'lucide-react';
import type { HistoryPoint } from '../../lib/portfolio-math';
import { EmptyState, Segmented, inr, inrCompact, signed, toneClass } from './ui';

const RANGES = ['1M', '6M', '1Y', 'ALL'] as const;
type Range = (typeof RANGES)[number];

const cutoff = (r: Range) => {
  const d = new Date();
  if (r === '1M') d.setMonth(d.getMonth() - 1);
  else if (r === '6M') d.setMonth(d.getMonth() - 6);
  else if (r === '1Y') d.setFullYear(d.getFullYear() - 1);
  else return '';
  return d.toISOString().slice(0, 10);
};

const fmtDate = (d: string, long: boolean) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-IN', long ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });

export function PortfolioPerformance({
  history,
  loading,
  xirr,
}: {
  history: HistoryPoint[];
  loading: boolean;
  xirr: number | null;
}) {
  const [range, setRange] = useState<Range>('1Y');

  const data = useMemo(() => {
    const from = cutoff(range);
    const pts = from ? history.filter((p) => p.date >= from) : history;
    // Keep the chart light: at most ~180 points
    const step = Math.max(1, Math.ceil(pts.length / 180));
    return pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  }, [history, range]);

  const first = data[0];
  const last = data[data.length - 1];
  const longSpan = data.length > 1 && Date.parse(last.date) - Date.parse(first.date) > 400 * 864e5;

  // Gain over the window, excluding new money added during it
  const flowsIn = first && last ? last.invested - first.invested : 0;
  const periodGain = first && last ? last.value - first.value - flowsIn : 0;
  const base = first ? first.value + Math.max(0, flowsIn) : 0;
  const periodPct = base > 0 ? (periodGain / base) * 100 : 0;
  const benchGain =
    first?.benchmark != null && last?.benchmark != null ? last.benchmark - first.benchmark - flowsIn : null;

  if (loading && history.length === 0) {
    return <div className="mx-4 h-80 rounded-3xl bg-[var(--surface)] animate-pulse" />;
  }
  if (history.length < 2) {
    return (
      <EmptyState
        icon={<LineChartIcon className="w-7 h-7" />}
        title="Not enough history yet"
        body="Your portfolio's value over time appears here once there are a few days of trading after your first buy."
      />
    );
  }

  return (
    <div>
      <div className="px-4">
        <div className="text-sm text-[var(--text-2)]">Portfolio value</div>
        <div className="num text-[32px] leading-none font-semibold tracking-tight mt-1">{inr(last.value, 0)}</div>
        <div className={`num text-sm font-medium mt-2 ${toneClass(periodGain)}`}>
          {signed(periodGain, (x) => inr(x, 0))} ({signed(periodPct, (x) => x.toFixed(2))}%){' '}
          <span className="text-[var(--text-3)] font-normal">{range === 'ALL' ? 'all time' : `past ${range}`}</span>
        </div>
      </div>

      <div className="h-64 mt-4 px-1">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="pv-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--gain)" stopOpacity={0.25} />
                <stop offset="100%" stopColor="var(--gain)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(d) => fmtDate(d, longSpan)}
              tick={{ fill: 'var(--text-3)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={32}
            />
            <YAxis
              orientation="right"
              tickFormatter={(v) => inrCompact(v)}
              tick={{ fill: 'var(--text-3)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={56}
              domain={['auto', 'auto']}
            />
            <Tooltip
              cursor={{ stroke: 'var(--text-3)', strokeWidth: 1 }}
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--hairline)',
                borderRadius: 14,
                color: 'var(--text-1)',
                fontSize: 13,
              }}
              labelFormatter={(d) => fmtDate(String(d), true)}
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              formatter={(v: any, name: any) => [inr(Number(v), 0), name]}
            />
            <Area type="monotone" dataKey="value" name="Value" stroke="var(--gain)" strokeWidth={2.25} fill="url(#pv-fill)" />
            <Line type="stepAfter" dataKey="invested" name="Invested" stroke="var(--text-3)" strokeWidth={1.5} strokeDasharray="3 4" dot={false} />
            <Line type="monotone" dataKey="benchmark" name="Same money in Nifty 50" stroke="var(--info)" strokeWidth={1.75} dot={false} connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="px-4 mt-3">
        <Segmented options={RANGES.map((r) => ({ value: r, label: r }))} value={range} onChange={setRange} />
      </div>

      <div className="px-4 mt-5 grid grid-cols-3 gap-2">
        <Stat label="Invested" value={inrCompact(last.invested)} swatch="border-dashed border-[var(--text-3)]" />
        <Stat
          label="If in Nifty 50"
          value={last.benchmark != null ? inrCompact(last.benchmark) : '—'}
          sub={benchGain != null ? `you ${periodGain - benchGain >= 0 ? 'beat' : 'trail'} by ${inrCompact(Math.abs(periodGain - benchGain))}` : undefined}
          swatch="bg-[var(--info)]"
        />
        <Stat
          label="XIRR"
          value={xirr != null ? `${signed(xirr * 100, (x) => x.toFixed(1))}%` : '—'}
          sub="annualised"
          tone={xirr != null ? toneClass(xirr) : undefined}
        />
      </div>
      <p className="px-5 mt-3 text-xs text-[var(--text-3)] leading-relaxed">
        The Nifty line invests each of your buys (and withdraws each sale) in the index on the same day, so you can compare like for like.
      </p>
    </div>
  );
}

function Stat({ label, value, sub, swatch, tone }: { label: string; value: string; sub?: string; swatch?: string; tone?: string }) {
  return (
    <div className="rounded-2xl bg-[var(--surface)] border border-[var(--hairline)] p-3 min-w-0">
      <div className="flex items-center gap-1.5 text-xs text-[var(--text-2)]">
        {swatch && <span className={`w-2.5 h-2.5 rounded-full shrink-0 border ${swatch}`} />}
        <span className="truncate">{label}</span>
      </div>
      <div className={`num text-base font-semibold mt-1 truncate ${tone ?? ''}`}>{value}</div>
      {sub && <div className="text-[11px] text-[var(--text-3)] mt-0.5 leading-tight">{sub}</div>}
    </div>
  );
}
