import type { SignalLabel, SignalRow } from './engine';

export type { SignalLabel, SignalRow };

export interface SignalsResponse {
  asOf: string;
  computedAt: string;
  regime: 'RISK-ON' | 'RISK-OFF';
  universeSize: number;
  rows: SignalRow[];
  extras: Record<string, SignalRow | null>;
  refreshing: boolean;
}

/** Signal for an app ticker ("RELIANCE.NS"), from the universe or the outside-universe extras */
export function signalFor(data: SignalsResponse | null, ticker: string): (SignalRow & { outside: boolean }) | null {
  if (!data) return null;
  const extra = data.extras[ticker];
  if (extra) return { ...extra, outside: true };
  if (ticker.endsWith('.NS')) {
    const sym = ticker.slice(0, -3);
    const row = data.rows.find((r) => r.sym === sym);
    if (row) return { ...row, outside: false };
  }
  return null;
}

export const LABEL_META: Record<SignalLabel, { tone: 'gain' | 'info' | 'neutral' | 'warn' | 'loss'; short: string; blurb: string }> = {
  STRONG: { tone: 'gain', short: 'Strong', blurb: 'Top 20% — the kind of stock the strategy holds' },
  POSITIVE: { tone: 'info', short: 'Positive', blurb: '60th–80th percentile' },
  NEUTRAL: { tone: 'neutral', short: 'Neutral', blurb: 'Middle of the pack' },
  WEAK: { tone: 'warn', short: 'Weak', blurb: '20th–40th percentile' },
  AVOID: { tone: 'loss', short: 'Avoid', blurb: 'Bottom 20% — weakest momentum' },
};

export const LABEL_ORDER: SignalLabel[] = ['STRONG', 'POSITIVE', 'NEUTRAL', 'WEAK', 'AVOID'];

export const COMPONENTS: { key: keyof SignalRow['pct']; name: string; hint: string; weight: string }[] = [
  { key: 'vam', name: 'Risk-adjusted momentum', hint: '12-month return (skipping last month) ÷ volatility', weight: '20%' },
  { key: 'mom_12_1', name: '12-month momentum', hint: 'Return over the past year, excluding the last month', weight: '20%' },
  { key: 'sma50_200', name: 'Trend (50 vs 200-day avg)', hint: 'How far the 50-day average is above the 200-day', weight: '20%' },
  { key: 'trend_quality', name: 'Trend smoothness', hint: '6-month uptrend steepness × how straight the line is', weight: '20%' },
  { key: 'dist_52wh', name: 'Near 52-week high', hint: 'Closer to the yearly high ranks higher', weight: '20%' },
];

const topOrBottom = (p: number) => (p >= 0.5 ? `top ${Math.max(1, Math.round((1 - p) * 100))}%` : `bottom ${Math.max(1, Math.round(p * 100))}%`);

/** Deterministic plain-English reason for the label (code explains; nothing is generated). */
export function explainSignal(r: SignalRow, universeSize: number): string {
  const parts: string[] = [];
  const strong = COMPONENTS.filter((c) => r.pct[c.key] >= 0.8).map((c) => c.name.toLowerCase());
  const weak = COMPONENTS.filter((c) => r.pct[c.key] < 0.25).map((c) => c.name.toLowerCase());
  parts.push(`Ranks in the ${topOrBottom(r.score)} of ${universeSize} liquid NSE stocks on price momentum.`);
  if (strong.length === COMPONENTS.length) parts.push('Strong on all five measures.');
  else if (weak.length === COMPONENTS.length) parts.push('Weak on all five measures.');
  else {
    if (strong.length) parts.push(`Strongest on ${list(strong)}.`);
    if (weak.length) parts.push(`Lagging on ${list(weak)}.`);
  }
  const ret = `${r.ret12_1 >= 0 ? 'Up' : 'Down'} ${Math.abs(r.ret12_1 * 100).toFixed(0)}% over 12 months (ex-last month)`;
  const high = r.belowHigh < 0.005 ? 'at its 52-week high' : `${(r.belowHigh * 100).toFixed(0)}% below its 52-week high`;
  parts.push(`${ret}, ${high}, ${r.above200 ? 'above' : 'below'} its 200-day average.`);
  return parts.join(' ');
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/** From stock-signals/results.json (frozen rules; 2021–Nov 2026 was held out until the rules were fixed). */
export const BACKTEST = {
  rules: 'Hold the top 30 by score, keep while inside the top 60, rebalance every 21 trading days; half exposure when RISK-OFF. 0.2% cost per side.',
  periods: [
    { name: 'Train', range: '2006–2016', strategy: 0.3666, nifty: 0.0684, equal: 0.2469, maxDD: -0.336 },
    { name: 'Validation', range: '2017–2020', strategy: 0.22, nifty: 0.1461, equal: 0.1537, maxDD: -0.208 },
    { name: 'Test (held out)', range: '2021–Nov 2026', strategy: 0.2275, nifty: 0.1128, equal: 0.1891, maxDD: -0.2451 },
  ],
  /** Test period: average forward return minus the same-day universe average, in % */
  labelEdge: {
    STRONG: { d20: 0.425, d60: 1.207 },
    POSITIVE: { d20: 0.136, d60: 0.542 },
    NEUTRAL: { d20: -0.163, d60: -0.385 },
    WEAK: { d20: -0.087, d60: -0.396 },
    AVOID: { d20: -0.324, d60: -1.007 },
  } as Record<SignalLabel, { d20: number; d60: number }>,
  recentYears: [
    { year: 2024, strategy: 0.2435, nifty: 0.088 },
    { year: 2025, strategy: 0.0302, nifty: 0.1051 },
    { year: 2026, strategy: 0.0388, nifty: 0.0008 },
  ],
  costs2x: 0.2192,
};
