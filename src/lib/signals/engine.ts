/**
 * Momentum signal engine — TypeScript port of stock-signals (indicators.py, build_panel.py,
 * experiments.prep, rules.py, scan.py). Pure functions: no fetching, no I/O.
 *
 * Score for a stock on a day = percentile rank among liquid universe stocks of
 *   0.8 × mean(rank(vam), rank(mom_12_1), rank(sma50_200), rank(trend_quality)) + 0.2 × rank(dist_52wh)
 * re-ranked so labels are true percentiles. Rules were frozen on 2006–2020 data.
 */

export interface Bar {
  date: string; // YYYY-MM-DD (exchange-local)
  close: number; // dividend+split adjusted (yfinance auto_adjust=True)
  volume: number;
}

export type SignalLabel = 'STRONG' | 'POSITIVE' | 'NEUTRAL' | 'WEAK' | 'AVOID';

/** Raw indicator values for one stock on the as-of date */
export interface Features {
  vam: number; // volatility-adjusted 12-1m momentum (custom)
  mom_12_1: number; // 12-month return skipping the last month
  sma50_200: number; // 50-DMA vs 200-DMA spread
  trend_quality: number; // log-price regression slope × R² over 6 months (custom)
  dist_52wh: number; // 0 = at 52-week high, -0.3 = 30% below
  px_sma200: number; // price vs 200-DMA
  rsi2: number; // 2-day RSI (informational)
  turnover: number; // 60-day median of close × volume (liquidity filter only)
}

export interface SignalRow {
  sym: string; // NSE symbol without suffix, e.g. "RELIANCE"
  label: SignalLabel;
  score: number; // final percentile 0..1
  raw: number; // pre-re-rank composite (used to place stocks outside the universe)
  pct: {
    vam: number;
    mom_12_1: number;
    sma50_200: number;
    trend_quality: number;
    dist_52wh: number;
  };
  ret12_1: number;
  belowHigh: number; // fraction below 52-week high (0.12 = 12% below)
  above200: boolean;
  rsi2: number | null;
}

export const MOM_COLS = ['vam', 'mom_12_1', 'sma50_200', 'trend_quality'] as const;
const LABELS: [number, SignalLabel][] = [
  [0.8, 'STRONG'],
  [0.6, 'POSITIVE'],
  [0.4, 'NEUTRAL'],
  [0.2, 'WEAK'],
  [0.0, 'AVOID'],
];

export function labelFor(pct: number): SignalLabel {
  for (const [cut, name] of LABELS) if (pct >= cut) return name;
  return 'AVOID';
}

/* ---------------- cleaning (build_panel.clean) ---------------- */

export function cleanBars(bars: Bar[]): Bar[] {
  const b = bars.filter((x) => x.close > 0 && x.volume > 0);
  // Yahoo India bad ticks: a >45% one-day jump that fully reverses next day
  const r = b.map((x, i) => (i === 0 ? NaN : x.close / b[i - 1].close - 1));
  return b.filter((_, i) => {
    const next = i + 1 < b.length ? r[i + 1] : NaN;
    const bad = Math.abs(r[i]) > 0.45 && Math.abs(r[i] + next) < 0.1;
    return !bad;
  });
}

/* ---------------- indicators at the last bar (indicators.py) ---------------- */

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

/** Sample std (ddof=1), as pandas .std() */
const std = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
};

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};

/** Wilder-style RSI via pandas ewm(alpha=1/n, adjust=False, min_periods=n) over the full history */
function rsiLast(close: number[], n: number): number | null {
  const a = 1 / n;
  let up: number | null = null;
  let dn: number | null = null;
  let count = 0;
  for (let i = 1; i < close.length; i++) {
    const d = close[i] - close[i - 1];
    const u = Math.max(d, 0);
    const v = Math.max(-d, 0);
    up = up === null ? u : (1 - a) * up + a * u;
    dn = dn === null ? v : (1 - a) * dn + a * v;
    count++;
  }
  if (up === null || dn === null || count < n || dn === 0) return null;
  return 100 - 100 / (1 + up / dn);
}

/** CUSTOM trend quality: annualised slope of log-price regression × R² over n days */
function trendQualityLast(close: number[], n = 126): number | null {
  if (close.length < n) return null;
  const y = close.slice(-n).map(Math.log);
  const xm = (n - 1) / 2;
  const ym = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const xc = i - xm;
    sxy += xc * (y[i] - ym);
    sxx += xc * xc;
    syy += (y[i] - ym) ** 2;
  }
  const b = sxy / sxx;
  const r2 = syy > 0 ? (b * b * sxx) / syy : 0;
  return b * 250 * r2;
}

/** Features on the final bar; null when there isn't enough history (pandas would yield NaN). */
export function computeFeatures(bars: Bar[]): Features | null {
  const c = bars.map((b) => b.close);
  const N = c.length;
  // build_panel skips stocks with < 400 clean rows
  if (N < 400) return null;
  const last = N - 1;

  const sma = (n: number) => mean(c.slice(N - n));
  const sma50 = sma(50);
  const sma200 = sma(200);

  // ret(close, n, skip) = close.shift(skip) / close.shift(n) - 1
  const mom_12_1 = c[last - 21] / c[last - 250] - 1;

  // vol_adj_momentum: r / (std of log diffs over 250 × sqrt(250))
  const logDiffs: number[] = [];
  for (let i = N - 250; i < N; i++) logDiffs.push(Math.log(c[i]) - Math.log(c[i - 1]));
  const vol = std(logDiffs) * Math.sqrt(250);
  const vam = mom_12_1 / vol;

  // dist_52w_high: close / rolling(250, min_periods=200).max() - 1
  const dist_52wh = c[last] / Math.max(...c.slice(Math.max(0, N - 250))) - 1;

  const tq = trendQualityLast(c);
  const turnover = median(bars.slice(N - 60).map((b) => b.close * b.volume));

  if (!Number.isFinite(vam) || tq === null || !Number.isFinite(mom_12_1)) return null;
  return {
    vam,
    mom_12_1,
    sma50_200: sma50 / sma200 - 1,
    trend_quality: tq,
    dist_52wh,
    px_sma200: c[last] / sma200 - 1,
    rsi2: rsiLast(c, 2) ?? NaN,
    turnover,
  };
}

/* ---------------- cross-sectional ranking (pandas rank(pct=True), method='average') ---------------- */

export function pctRank(values: number[]): number[] {
  const idx = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(values.length);
  const n = values.length;
  for (let i = 0; i < n; ) {
    let j = i;
    while (j + 1 < n && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j + 2) / 2; // 1-based average rank of the tie group
    for (let k = i; k <= j; k++) out[idx[k][1]] = avg / n;
    i = j + 1;
  }
  return out;
}

/** Percentile of `v` if it were inserted into `dist` (average-rank convention) */
export function pctAgainst(dist: number[], v: number): number {
  let less = 0;
  let equal = 0;
  for (const x of dist) {
    if (x < v) less++;
    else if (x === v) equal++;
  }
  const n = dist.length + 1;
  return (less + (equal + 2) / 2) / n;
}

export interface Snapshot {
  asOf: string;
  regime: 'RISK-ON' | 'RISK-OFF';
  rows: SignalRow[]; // liquid universe, best first
  /** Raw component values of the liquid universe, for scoring stocks outside it */
  dist: Record<(typeof MOM_COLS)[number] | 'dist_52wh' | 'raw', number[]>;
}

function toRow(sym: string, f: Features, pct: SignalRow['pct'], raw: number, score: number): SignalRow {
  return {
    sym,
    label: labelFor(score),
    score,
    raw,
    pct,
    ret12_1: f.mom_12_1,
    belowHigh: -f.dist_52wh,
    above200: f.px_sma200 > 0,
    rsi2: Number.isFinite(f.rsi2) ? f.rsi2 : null,
  };
}

/**
 * Scores the universe on its latest common date (scan.py). `series` maps symbol → clean bars.
 * Only stocks that traded on the as-of date are scored, like pandas' p.xs(last).
 */
export function scoreUniverse(series: Record<string, Bar[]>, nifty: Bar[]): Snapshot {
  const asOf = Object.values(series).reduce((m, b) => (b.length && b[b.length - 1].date > m ? b[b.length - 1].date : m), '');

  const feats: { sym: string; f: Features }[] = [];
  for (const [sym, bars] of Object.entries(series)) {
    if (!bars.length || bars[bars.length - 1].date !== asOf) continue;
    const f = computeFeatures(bars);
    if (f) feats.push({ sym, f });
  }

  // Liquidity filter: keep stocks above the 20th percentile of turnover that day
  const liq = pctRank(feats.map((x) => x.f.turnover));
  const liquid = feats.filter((_, i) => liq[i] > 0.2);

  const rk = (key: keyof Features) => pctRank(liquid.map((x) => x.f[key]));
  const ranks = {
    vam: rk('vam'),
    mom_12_1: rk('mom_12_1'),
    sma50_200: rk('sma50_200'),
    trend_quality: rk('trend_quality'),
    dist_52wh: rk('dist_52wh'),
  };
  const raw = liquid.map((_, i) => {
    const mom = (ranks.vam[i] + ranks.mom_12_1[i] + ranks.sma50_200[i] + ranks.trend_quality[i]) / 4;
    return 0.8 * mom + 0.2 * ranks.dist_52wh[i];
  });
  const final = pctRank(raw);

  const rows = liquid
    .map((x, i) =>
      toRow(
        x.sym,
        x.f,
        { vam: ranks.vam[i], mom_12_1: ranks.mom_12_1[i], sma50_200: ranks.sma50_200[i], trend_quality: ranks.trend_quality[i], dist_52wh: ranks.dist_52wh[i] },
        raw[i],
        final[i],
      ),
    )
    .sort((a, b) => b.score - a.score);

  // Market regime: Nifty 50 above its 200-DMA on the as-of date
  const n = nifty.filter((b) => b.date <= asOf);
  let regime: Snapshot['regime'] = 'RISK-OFF';
  if (n.length >= 200 && n[n.length - 1].date === asOf) {
    const s200 = mean(n.slice(-200).map((b) => b.close));
    regime = n[n.length - 1].close > s200 ? 'RISK-ON' : 'RISK-OFF';
  }

  return {
    asOf,
    regime,
    rows,
    dist: {
      vam: liquid.map((x) => x.f.vam),
      mom_12_1: liquid.map((x) => x.f.mom_12_1),
      sma50_200: liquid.map((x) => x.f.sma50_200),
      trend_quality: liquid.map((x) => x.f.trend_quality),
      dist_52wh: liquid.map((x) => x.f.dist_52wh),
      raw,
    },
  };
}

/** Scores a stock outside the universe by placing it in the universe's distribution for the same day. */
export function scoreAgainst(snapshot: Snapshot, sym: string, bars: Bar[]): SignalRow | null {
  if (!bars.length || bars[bars.length - 1].date !== snapshot.asOf) return null;
  const f = computeFeatures(bars);
  if (!f) return null;
  const pct = {
    vam: pctAgainst(snapshot.dist.vam, f.vam),
    mom_12_1: pctAgainst(snapshot.dist.mom_12_1, f.mom_12_1),
    sma50_200: pctAgainst(snapshot.dist.sma50_200, f.sma50_200),
    trend_quality: pctAgainst(snapshot.dist.trend_quality, f.trend_quality),
    dist_52wh: pctAgainst(snapshot.dist.dist_52wh, f.dist_52wh),
  };
  const raw = 0.8 * ((pct.vam + pct.mom_12_1 + pct.sma50_200 + pct.trend_quality) / 4) + 0.2 * pct.dist_52wh;
  return toRow(sym, f, pct, raw, pctAgainst(snapshot.dist.raw, raw));
}
