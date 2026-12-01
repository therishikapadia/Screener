/**
 * Pure portfolio analytics: split adjustment, dividends, value history, XIRR and
 * FIFO capital gains (Indian listed-equity rules). No React, no fetching — easy to test.
 */

export interface Tx {
  id: string;
  ticker: string;
  type: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  date: string; // YYYY-MM-DD
  portfolio?: string;
}

export interface AdjustedTx extends Tx {
  /** Cumulative split/bonus factor applied (1 = unchanged) */
  splitFactor: number;
}

export interface MarketSeries {
  closes: [string, number][];
  dividends: { date: string; amount: number }[];
  splits: { date: string; ratio: number }[];
}

export type MarketData = Record<string, MarketSeries | null>;

const DAY = 864e5;
const toDay = (s: string) => s.slice(0, 10);
const ms = (s: string) => Date.parse(toDay(s) + 'T00:00:00Z');

/** Chronological order; same-day trades keep their original order */
export function sortTx<T extends Tx>(txs: T[]): T[] {
  return txs
    .map((t, i) => [t, i] as const)
    .sort((a, b) => toDay(a[0].date).localeCompare(toDay(b[0].date)) || a[1] - b[1])
    .map(([t]) => t);
}

/* ---------------- splits ---------------- */

/**
 * Restates every trade in today's share terms. A split/bonus dated after the trade multiplies
 * quantity and divides price, so cost is unchanged and quantities match today's (split-adjusted) prices.
 */
export function adjustForSplits(txs: Tx[], market: MarketData): AdjustedTx[] {
  return txs.map((t) => {
    const splits = market[t.ticker]?.splits ?? [];
    let f = 1;
    for (const s of splits) if (toDay(s.date) > toDay(t.date)) f *= s.ratio;
    return f === 1 ? { ...t, splitFactor: 1 } : { ...t, quantity: t.quantity * f, price: t.price / f, splitFactor: f };
  });
}

export interface SplitEvent {
  ticker: string;
  date: string;
  ratio: number;
}

/** Splits that happened while the user held shares (for display) */
export function splitsWhileHeld(txs: Tx[], market: MarketData): SplitEvent[] {
  const out: SplitEvent[] = [];
  const firstBuy: Record<string, string> = {};
  sortTx(txs).forEach((t) => {
    if (t.type === 'BUY' && !firstBuy[t.ticker]) firstBuy[t.ticker] = toDay(t.date);
  });
  for (const [ticker, start] of Object.entries(firstBuy)) {
    for (const s of market[ticker]?.splits ?? []) if (toDay(s.date) > start) out.push({ ticker, date: toDay(s.date), ratio: s.ratio });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export const formatSplit = (r: number) => {
  // 2 → "1:2 split", 1.5 → "bonus 1:2" (one extra for every two)
  if (Number.isInteger(r)) return `1:${r} split`;
  const extra = r - 1;
  for (let den = 1; den <= 10; den++) {
    const num = extra * den;
    if (Math.abs(num - Math.round(num)) < 1e-6) return `${Math.round(num)}:${den} bonus`;
  }
  return `×${r.toFixed(2)}`;
};

/* ---------------- dividends ---------------- */

export interface DividendReceipt {
  ticker: string;
  date: string;
  perShare: number;
  shares: number;
  amount: number;
}

/** Dividends earned: shares held before each ex-date × dividend per share (split-adjusted). */
export function dividendsReceived(adjTxs: AdjustedTx[], market: MarketData): DividendReceipt[] {
  const byTicker: Record<string, AdjustedTx[]> = {};
  sortTx(adjTxs).forEach((t) => (byTicker[t.ticker] ||= []).push(t));
  const out: DividendReceipt[] = [];
  for (const [ticker, list] of Object.entries(byTicker)) {
    for (const d of market[ticker]?.dividends ?? []) {
      const ex = toDay(d.date);
      let shares = 0;
      for (const t of list) {
        if (toDay(t.date) >= ex) break;
        shares += t.type === 'BUY' ? t.quantity : -Math.min(t.quantity, shares);
      }
      if (shares > 1e-9) out.push({ ticker, date: ex, perShare: d.amount, shares, amount: shares * d.amount });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/* ---------------- history ---------------- */

export interface HistoryPoint {
  date: string;
  value: number;
  invested: number;
  /** Value if the same cash flows had gone into the Nifty 50 */
  benchmark: number | null;
}

export function valueHistory(adjTxs: AdjustedTx[], market: MarketData, benchmark: [string, number][]): HistoryPoint[] {
  const txs = sortTx(adjTxs);
  if (txs.length === 0) return [];
  const start = toDay(txs[0].date);

  // Timeline: benchmark trading days (fallback to the union of symbol dates)
  let dates = benchmark.map(([d]) => d).filter((d) => d >= start);
  if (dates.length === 0) {
    const set = new Set<string>();
    Object.values(market).forEach((m) => m?.closes.forEach(([d]) => d >= start && set.add(d)));
    dates = [...set].sort();
  }
  if (dates.length === 0) return [];

  const ptr: Record<string, number> = {};
  const last: Record<string, number> = {};
  const qty: Record<string, number> = {};
  const cost: Record<string, number> = {};
  let bPtr = 0;
  let bLast: number | null = null;
  let units = 0;
  let ti = 0;
  const out: HistoryPoint[] = [];

  for (const d of dates) {
    while (bPtr < benchmark.length && benchmark[bPtr][0] <= d) bLast = benchmark[bPtr++][1];

    while (ti < txs.length && toDay(txs[ti].date) <= d) {
      const t = txs[ti++];
      const q = qty[t.ticker] || 0;
      if (t.type === 'BUY') {
        qty[t.ticker] = q + t.quantity;
        cost[t.ticker] = (cost[t.ticker] || 0) + t.quantity * t.price;
        if (bLast) units += (t.quantity * t.price) / bLast;
      } else {
        const sell = Math.min(t.quantity, q);
        const avg = q > 0 ? (cost[t.ticker] || 0) / q : 0;
        qty[t.ticker] = q - sell;
        cost[t.ticker] = (cost[t.ticker] || 0) - sell * avg;
        if (bLast) units = Math.max(0, units - (sell * t.price) / bLast);
      }
      if (last[t.ticker] === undefined) last[t.ticker] = t.price;
    }

    let value = 0;
    let invested = 0;
    for (const tk of Object.keys(qty)) {
      if (qty[tk] <= 1e-9) continue;
      const closes = market[tk]?.closes ?? [];
      let p = ptr[tk] || 0;
      while (p < closes.length && closes[p][0] <= d) last[tk] = closes[p++][1];
      ptr[tk] = p;
      value += qty[tk] * (last[tk] || 0);
      invested += cost[tk] || 0;
    }
    out.push({ date: d, value, invested, benchmark: bLast ? units * bLast : null });
  }
  return out;
}

/* ---------------- XIRR ---------------- */

export interface CashFlow {
  date: string;
  amount: number; // negative = money in (buy), positive = money out (sell, dividend, current value)
}

/** Annualised money-weighted return. Returns null when undefined (e.g. no outflow/inflow pair). */
export function xirr(flows: CashFlow[]): number | null {
  const cf = flows.filter((f) => Number.isFinite(f.amount) && f.amount !== 0);
  if (!cf.some((f) => f.amount < 0) || !cf.some((f) => f.amount > 0)) return null;
  const t0 = Math.min(...cf.map((f) => ms(f.date)));
  const yrs = cf.map((f) => (ms(f.date) - t0) / (365 * DAY));
  // Under ~a month the annualised figure is meaningless noise
  if (Math.max(...yrs) < 30 / 365) return null;
  const npv = (r: number) => cf.reduce((s, f, i) => s + f.amount / Math.pow(1 + r, yrs[i]), 0);

  // Bisection on a bracket where NPV changes sign (robust; Newton can diverge)
  let lo = -0.9999;
  let hi = 10;
  let fLo = npv(lo);
  const fHi = npv(hi);
  if (fLo * fHi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = npv(mid);
    if (Math.abs(fm) < 1e-7 || hi - lo < 1e-9) return mid;
    if (fLo * fm < 0) hi = mid;
    else {
      lo = mid;
      fLo = fm;
    }
  }
  return (lo + hi) / 2;
}

export function cashFlows(adjTxs: AdjustedTx[], dividends: DividendReceipt[], currentValue: number, today = new Date().toISOString().slice(0, 10)): CashFlow[] {
  const flows: CashFlow[] = adjTxs.map((t) => ({
    date: toDay(t.date),
    amount: (t.type === 'BUY' ? -1 : 1) * t.quantity * t.price,
  }));
  dividends.forEach((d) => flows.push({ date: d.date, amount: d.amount }));
  if (currentValue > 0) flows.push({ date: today, amount: currentValue });
  return flows;
}

/* ---------------- capital gains (FIFO) ---------------- */

export interface RealizedLot {
  ticker: string;
  buyDate: string;
  sellDate: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  gain: number;
  longTerm: boolean;
  fy: string;
}

export interface OpenLot {
  ticker: string;
  buyDate: string;
  quantity: number;
  price: number;
}

/** Indian financial year label for a date, e.g. "FY 2025-26" */
export function fyOf(date: string): string {
  const [y, m] = toDay(date).split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `FY ${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export const currentFy = () => fyOf(new Date().toISOString());

const isLongTerm = (buy: string, sell: string) => {
  // Listed equity is long-term when held for more than 12 months
  const b = new Date(toDay(buy) + 'T00:00:00Z');
  b.setUTCFullYear(b.getUTCFullYear() + 1);
  return ms(sell) > b.getTime();
};

/** FIFO lot matching per ticker (demat holdings are FIFO for tax purposes). */
export function fifoLots(adjTxs: AdjustedTx[]): { realized: RealizedLot[]; open: OpenLot[] } {
  const lots: Record<string, OpenLot[]> = {};
  const realized: RealizedLot[] = [];
  for (const t of sortTx(adjTxs)) {
    const queue = (lots[t.ticker] ||= []);
    if (t.type === 'BUY') {
      queue.push({ ticker: t.ticker, buyDate: toDay(t.date), quantity: t.quantity, price: t.price });
      continue;
    }
    let remaining = t.quantity;
    while (remaining > 1e-9 && queue.length) {
      const lot = queue[0];
      const q = Math.min(lot.quantity, remaining);
      realized.push({
        ticker: t.ticker,
        buyDate: lot.buyDate,
        sellDate: toDay(t.date),
        quantity: q,
        buyPrice: lot.price,
        sellPrice: t.price,
        gain: q * (t.price - lot.price),
        longTerm: isLongTerm(lot.buyDate, t.date),
        fy: fyOf(t.date),
      });
      lot.quantity -= q;
      remaining -= q;
      if (lot.quantity <= 1e-9) queue.shift();
    }
  }
  return { realized, open: Object.values(lots).flat() };
}

export interface FyTaxSummary {
  fy: string;
  stcg: number;
  ltcg: number;
  exemption: number;
  taxableLtcg: number;
  estimatedTax: number;
  lots: RealizedLot[];
}

// Budget 2024: sales on/after 23 Jul 2024 → STCG 20%, LTCG 12.5%; before → 15% / 10%.
const RATE_CHANGE = '2024-07-23';
const CESS = 0.04;

/**
 * Indicative tax on realised equity gains per FY. Short-term losses offset long-term gains;
 * leftover losses are not carried forward here. Ignores surcharge, STT, grandfathering (pre-2018
 * buys) and the slab-rate rebate — this is an estimate, not tax advice.
 */
export function taxByFy(realized: RealizedLot[]): FyTaxSummary[] {
  const groups: Record<string, RealizedLot[]> = {};
  realized.forEach((r) => (groups[r.fy] ||= []).push(r));
  return Object.entries(groups)
    .map(([fy, lots]) => {
      const fyStart = Number(fy.slice(3, 7));
      const exemption = fyStart >= 2024 ? 125000 : 100000;
      const sum = (f: (l: RealizedLot) => boolean) => lots.filter(f).reduce((s, l) => s + l.gain, 0);
      const stcg = sum((l) => !l.longTerm);
      const ltcg = sum((l) => l.longTerm);

      // 1. Net within each term; a bucket's leftover loss reduces its sibling (old/new rate) bucket
      const net = (oldV: number, newV: number): [number, number, number] => {
        const total = oldV + newV;
        if (total <= 0) return [0, 0, total]; // [old, new, leftover loss]
        if (oldV < 0) return [0, total, 0];
        if (newV < 0) return [total, 0, 0];
        return [oldV, newV, 0];
      };
      const [stOld, stNew, stLoss] = net(
        sum((l) => !l.longTerm && l.sellDate < RATE_CHANGE),
        sum((l) => !l.longTerm && l.sellDate >= RATE_CHANGE),
      );
      let [ltOld, ltNew] = net(
        sum((l) => l.longTerm && l.sellDate < RATE_CHANGE),
        sum((l) => l.longTerm && l.sellDate >= RATE_CHANGE),
      );

      // 2. Short-term losses may offset long-term gains (higher-rate bucket first); not vice versa
      let loss = -stLoss;
      const useNew = Math.min(loss, ltNew);
      ltNew -= useNew;
      loss -= useNew;
      ltOld -= Math.min(loss, ltOld);

      // 3. Annual LTCG exemption, applied to the higher-taxed bucket first
      const ltNewTaxable = Math.max(0, ltNew - exemption);
      const ltOldTaxable = Math.max(0, ltOld - Math.max(0, exemption - ltNew));

      const estimatedTax = (stOld * 0.15 + stNew * 0.2 + ltOldTaxable * 0.1 + ltNewTaxable * 0.125) * (1 + CESS);
      return {
        fy,
        stcg,
        ltcg,
        exemption,
        taxableLtcg: ltNewTaxable + ltOldTaxable,
        estimatedTax,
        lots: lots.sort((a, b) => b.sellDate.localeCompare(a.sellDate)),
      };
    })
    .sort((a, b) => b.fy.localeCompare(a.fy));
}

export interface UnrealizedLot extends OpenLot {
  currentPrice: number;
  gain: number;
  longTerm: boolean;
  /** Days until this lot becomes long-term (0 if already) */
  daysToLongTerm: number;
}

export function unrealizedLots(open: OpenLot[], prices: Record<string, number>, today = new Date()): UnrealizedLot[] {
  const todayStr = today.toISOString().slice(0, 10);
  return open
    .filter((l) => l.quantity > 1e-9 && prices[l.ticker])
    .map((l) => {
      const p = prices[l.ticker];
      const lt = isLongTerm(l.buyDate, todayStr);
      const anniversary = new Date(l.buyDate + 'T00:00:00Z');
      anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 1);
      const days = lt ? 0 : Math.max(1, Math.ceil((anniversary.getTime() + DAY - ms(todayStr)) / DAY));
      return { ...l, currentPrice: p, gain: l.quantity * (p - l.price), longTerm: lt, daysToLongTerm: days };
    });
}
