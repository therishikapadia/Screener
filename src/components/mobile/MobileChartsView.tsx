'use client';

/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';
import { LineChart as LineChartIcon } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from 'recharts';
import type { Holding } from './types';
import { Chip, EmptyState, Segmented, displayTicker, inr, signed, toneClass } from './ui';

interface MobileChartsViewProps {
  chartTicker: string;
  setChartTicker: (ticker: string) => void;
  chartRange: string;
  setChartRange: (range: string) => void;
  chartData: any[];
  chartLoading: boolean;
  holdings: Holding[];
  watchItems: Holding[];
  showPortfolio: boolean;
  setShowPortfolio: (v: boolean) => void;
  portfolioView: React.ReactNode;
}

const RANGES = ['1W', '1M', '6M', '1Y'] as const;

export function MobileChartsView({
  chartTicker,
  setChartTicker,
  chartRange,
  setChartRange,
  chartData,
  chartLoading,
  holdings,
  watchItems,
  showPortfolio,
  setShowPortfolio,
  portfolioView,
}: MobileChartsViewProps) {
  const isIndex = chartTicker === '^NSEI';
  const active = holdings.find((h) => h.ticker === chartTicker) ?? watchItems.find((h) => h.ticker === chartTicker);
  const watchOnly = watchItems.filter((w) => !holdings.some((h) => h.ticker === w.ticker));
  const pick = (t: string) => {
    setShowPortfolio(false);
    setChartTicker(t);
  };
  const last = chartData.length > 0 ? chartData[chartData.length - 1] : null;
  const stockRet: number | null = last && typeof last.stockReturn === 'number' ? last.stockReturn : null;
  const benchRet: number | null = last && typeof last.benchmarkReturn === 'number' ? last.benchmarkReturn : null;
  const alpha = stockRet !== null && benchRet !== null ? stockRet - benchRet : null;

  return (
    <div className="pb-6">
      <div className="flex gap-2 overflow-x-auto no-scrollbar px-4 pb-1">
        <Chip active={showPortfolio} onClick={() => setShowPortfolio(true)}>
          My portfolio
        </Chip>
        <Chip active={!showPortfolio && isIndex} onClick={() => pick('^NSEI')}>
          Nifty 50
        </Chip>
        {holdings.map((h) => (
          <Chip key={h.ticker} active={!showPortfolio && chartTicker === h.ticker} onClick={() => pick(h.ticker)}>
            {displayTicker(h.ticker)}
          </Chip>
        ))}
        {watchOnly.map((h) => (
          <Chip key={h.ticker} active={!showPortfolio && chartTicker === h.ticker} onClick={() => pick(h.ticker)}>
            ☆ {displayTicker(h.ticker)}
          </Chip>
        ))}
      </div>

      {showPortfolio ? (
        <div className="mt-4">{portfolioView}</div>
      ) : (
      <>

      <div className="px-4 mt-4">
        <div className="text-sm text-[var(--text-2)]">
          {isIndex ? 'Nifty 50 index' : active?.quote?.name || displayTicker(chartTicker)}
        </div>
        <div className="flex items-baseline gap-3 mt-1">
          <span className={`num text-[32px] leading-none font-semibold tracking-tight ${stockRet !== null ? toneClass(stockRet) : ''}`}>
            {stockRet !== null ? `${signed(stockRet, (x) => x.toFixed(2))}%` : '—'}
          </span>
          <span className="text-sm text-[var(--text-3)]">over {chartRange}</span>
        </div>
        {active && (
          <div className="num text-sm text-[var(--text-2)] mt-2">
            {inr(active.currentPrice)} · {signed(active.quote?.changePercent ?? 0, (x) => x.toFixed(2))}% today
          </div>
        )}
      </div>

      <div className="mt-4 h-72 px-1">
        {chartLoading ? (
          <div className="h-full mx-3 rounded-3xl bg-[var(--surface)] animate-pulse" />
        ) : chartData.length === 0 ? (
          <EmptyState icon={<LineChartIcon className="w-7 h-7" />} title="No chart data" body="Pick a stock above to compare it against the Nifty 50." />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--text-3)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                minTickGap={24}
              />
              <YAxis
                orientation="right"
                tickFormatter={(v) => `${v}%`}
                tick={{ fill: 'var(--text-3)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={44}
              />
              <ReferenceLine y={0} stroke="var(--text-3)" strokeDasharray="2 4" />
              <Tooltip
                cursor={{ stroke: 'var(--text-3)', strokeWidth: 1 }}
                contentStyle={{
                  background: 'var(--surface)',
                  border: '1px solid var(--hairline)',
                  borderRadius: 14,
                  color: 'var(--text-1)',
                  fontSize: 13,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
                }}
                labelStyle={{ color: 'var(--text-2)', marginBottom: 4 }}
                formatter={(v: any, name: any) => [`${Number(v).toFixed(2)}%`, name]}
              />
              <Line
                type="monotone"
                dataKey="stockReturn"
                name={isIndex ? 'Nifty 50' : displayTicker(chartTicker)}
                stroke="var(--text-1)"
                strokeWidth={2.25}
                dot={false}
                activeDot={{ r: 5 }}
              />
              {!isIndex && (
                <Line
                  type="monotone"
                  dataKey="benchmarkReturn"
                  name="Nifty 50"
                  stroke="var(--info)"
                  strokeWidth={1.75}
                  strokeDasharray="5 4"
                  dot={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="px-4 mt-3">
        <Segmented
          options={RANGES.map((r) => ({ value: r, label: r }))}
          value={chartRange as (typeof RANGES)[number]}
          onChange={setChartRange}
        />
      </div>

      {!isIndex && (
        <div className="px-4 mt-5 grid grid-cols-3 gap-2">
          <CompareStat label={displayTicker(chartTicker)} value={stockRet} swatch="bg-[var(--text-1)]" />
          <CompareStat label="Nifty 50" value={benchRet} swatch="bg-[var(--info)]" />
          <CompareStat label="vs index" value={alpha} />
        </div>
      )}
      </>
      )}
    </div>
  );
}

function CompareStat({ label, value, swatch }: { label: string; value: number | null; swatch?: string }) {
  return (
    <div className="rounded-2xl bg-[var(--surface)] border border-[var(--hairline)] p-3 min-w-0">
      <div className="flex items-center gap-1.5 text-xs text-[var(--text-2)] truncate">
        {swatch && <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${swatch}`} />}
        {label}
      </div>
      <div className={`num text-base font-semibold mt-1 ${value !== null ? toneClass(value) : ''}`}>
        {value !== null ? `${signed(value, (x) => x.toFixed(2))}%` : '—'}
      </div>
    </div>
  );
}
