import YahooFinanceClass from 'yahoo-finance2';
import { sql } from '@/lib/db';
import { cleanBars, scoreAgainst, scoreUniverse, type Bar, type SignalRow, type Snapshot } from './engine';
import { BENCHMARK, UNIVERSE } from './universe';

const yahooFinance = new YahooFinanceClass({ suppressNotices: ['yahooSurvey'] });

const IST_OFFSET_MS = 5.5 * 3600e3;
const HISTORY_DAYS = 800; // ≈ 545 trading days; the engine needs ≥ 400 clean bars
const CONCURRENCY = 8;

const istNow = () => new Date(Date.now() + IST_OFFSET_MS);
const istDay = (d: Date | string | number) => new Date(new Date(d).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

/** Today's bar is only final after the close (15:30 IST) plus a settling margin */
function lastCompleteDay(): string {
  const now = istNow();
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const today = now.toISOString().slice(0, 10);
  if (minutes >= 15 * 60 + 45) return today;
  const y = new Date(now.getTime() - 864e5);
  return y.toISOString().slice(0, 10);
}

/** Expected as-of date for a fresh snapshot (last weekday with a complete bar; holidays ignored) */
function expectedAsOf(): string {
  const d = new Date(lastCompleteDay() + 'T00:00:00Z');
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Daily bars with dividend+split-adjusted closes (matches yfinance auto_adjust=True) */
export async function fetchBars(yahooSymbol: string): Promise<Bar[]> {
  const cutoff = lastCompleteDay();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r: any = await (yahooFinance.chart as any)(yahooSymbol, {
        period1: new Date(Date.now() - HISTORY_DAYS * 864e5),
        interval: '1d',
      });
      return (r.quotes || [])
        .filter((q: { close: number | null }) => q.close != null)
        .map((q: { date: Date; close: number; adjclose?: number; volume?: number }) => ({
          date: istDay(q.date),
          close: q.adjclose ?? q.close,
          volume: q.volume ?? 0,
        }))
        .filter((b: Bar) => b.date <= cutoff);
    } catch (err) {
      const msg = String((err as Error).message || '');
      if (msg.includes('No data found') || msg.includes('delisted')) return [];
      await new Promise((res) => setTimeout(res, 800 * (attempt + 1)));
    }
  }
  return [];
}

async function mapLimited<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

export async function computeSnapshot(): Promise<Snapshot> {
  const bars = await mapLimited([...UNIVERSE], CONCURRENCY, (s) => fetchBars(`${s}.NS`).then(cleanBars));
  const series: Record<string, Bar[]> = {};
  UNIVERSE.forEach((s, i) => (series[s] = bars[i]));
  const nifty = await fetchBars(BENCHMARK);
  const snap = scoreUniverse(series, nifty);
  if (snap.rows.length < 60) {
    // Mirrors backtest min_stocks: too few stocks means a data outage, not a market
    throw new Error(`Signal refresh produced only ${snap.rows.length} stocks; keeping previous snapshot`);
  }
  return snap;
}

/* ---------------- storage ---------------- */

let tablesReady: Promise<unknown> | null = null;
function ensureTables() {
  tablesReady ??= Promise.all([
    sql`CREATE TABLE IF NOT EXISTS signal_snapshots (
      id SERIAL PRIMARY KEY,
      as_of DATE NOT NULL,
      regime VARCHAR(10) NOT NULL,
      computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      payload JSONB NOT NULL
    )`,
    sql`CREATE TABLE IF NOT EXISTS signal_jobs (
      name VARCHAR(40) PRIMARY KEY,
      started_at TIMESTAMPTZ NOT NULL
    )`,
  ]).catch((e) => {
    tablesReady = null;
    throw e;
  });
  return tablesReady;
}

export interface StoredSnapshot extends Snapshot {
  computedAt: string;
}

export async function loadLatest(): Promise<StoredSnapshot | null> {
  await ensureTables();
  const rows = await sql`SELECT payload, computed_at FROM signal_snapshots ORDER BY computed_at DESC LIMIT 1`;
  if (!rows.length) return null;
  return { ...(rows[0].payload as Snapshot), computedAt: new Date(rows[0].computed_at as string).toISOString() };
}

async function save(snap: Snapshot) {
  await sql`INSERT INTO signal_snapshots (as_of, regime, payload) VALUES (${snap.asOf}, ${snap.regime}, ${JSON.stringify(snap)})`;
  // Keep a month of history
  await sql`DELETE FROM signal_snapshots WHERE computed_at < now() - interval '30 days'`;
}

/** True when this caller won the refresh lock (others skip; stale locks expire after 5 min) */
async function claimRefresh(): Promise<boolean> {
  await ensureTables();
  const r = await sql`
    INSERT INTO signal_jobs (name, started_at) VALUES ('refresh', now())
    ON CONFLICT (name) DO UPDATE SET started_at = now()
    WHERE signal_jobs.started_at < now() - interval '5 minutes'
    RETURNING name`;
  return r.length > 0;
}

async function releaseRefresh() {
  await sql`UPDATE signal_jobs SET started_at = to_timestamp(0) WHERE name = 'refresh'`;
}

export function isStale(s: StoredSnapshot): boolean {
  const age = Date.now() - Date.parse(s.computedAt);
  if (age > 6 * 3600e3) return true;
  // A newer trading day has closed: refresh, but don't hammer Yahoo on market holidays
  return expectedAsOf() > s.asOf && age > 30 * 60e3;
}

/** Recompute and store, unless another instance is already doing it. Returns the new snapshot if computed. */
export async function refreshSnapshot(): Promise<StoredSnapshot | null> {
  if (!(await claimRefresh())) return null;
  try {
    const snap = await computeSnapshot();
    await save(snap);
    return { ...snap, computedAt: new Date().toISOString() };
  } finally {
    await releaseRefresh();
  }
}

/* ---------------- stocks outside the universe ---------------- */

const extraCache = new Map<string, SignalRow | null>();

export async function scoreExtras(snap: Snapshot, tickers: string[]): Promise<Record<string, SignalRow | null>> {
  const out: Record<string, SignalRow | null> = {};
  const todo = tickers.filter((t) => {
    const key = `${snap.asOf}:${t}`;
    if (extraCache.has(key)) {
      out[t] = extraCache.get(key)!;
      return false;
    }
    return true;
  });
  const results = await mapLimited(todo, CONCURRENCY, async (t) => {
    const bars = cleanBars(await fetchBars(t));
    return scoreAgainst(snap, t.replace(/\.(NS|BO)$/i, ''), bars);
  });
  todo.forEach((t, i) => {
    extraCache.set(`${snap.asOf}:${t}`, results[i]);
    out[t] = results[i];
  });
  if (extraCache.size > 2000) extraCache.clear();
  return out;
}
