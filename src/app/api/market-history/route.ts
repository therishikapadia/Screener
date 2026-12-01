import { NextResponse } from 'next/server';
import YahooFinanceClass from 'yahoo-finance2';

const yahooFinance = new YahooFinanceClass({ suppressNotices: ['yahooSurvey'] });

export const dynamic = 'force-dynamic';

/**
 * Daily (or weekly, for long spans) closes plus dividend and split events for a set of
 * symbols, and the Nifty 50 benchmark. Prices from Yahoo are split-adjusted, so callers
 * must split-adjust transaction quantities with the returned splits.
 *
 * GET /api/market-history?symbols=TCS.NS,INFY.NS&from=2023-04-01
 */
const BENCHMARK = '^NSEI';
const SYMBOL_RE = /^[A-Z0-9^&.\-]{1,20}$/;

interface SeriesOut {
  closes: [string, number][]; // [YYYY-MM-DD, close]
  dividends: { date: string; amount: number }[];
  splits: { date: string; ratio: number }[];
}

const day = (d: Date | string | number) => new Date(d).toISOString().slice(0, 10);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbols = Array.from(
      new Set(
        (searchParams.get('symbols') || '')
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter((s) => SYMBOL_RE.test(s)),
      ),
    ).slice(0, 60);

    const fromParam = searchParams.get('from');
    const from = fromParam && !isNaN(Date.parse(fromParam)) ? new Date(fromParam) : new Date(Date.now() - 365 * 864e5);
    // Cap history at 10 years; use weekly bars beyond ~3 years to keep payloads small
    const minFrom = new Date(Date.now() - 10 * 365 * 864e5);
    const period1 = from < minFrom ? minFrom : from;
    period1.setDate(period1.getDate() - 7); // a few days of slack for the first valuation
    const spanDays = (Date.now() - period1.getTime()) / 864e5;
    const interval = spanDays > 3 * 365 ? '1wk' : '1d';

    const fetchOne = async (symbol: string): Promise<[string, SeriesOut | null]> => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const r: any = await (yahooFinance.chart as any)(symbol, { period1, interval, events: 'div|split' });
        const closes: [string, number][] = [];
        for (const q of r.quotes || []) {
          if (typeof q.close === 'number' && Number.isFinite(q.close)) closes.push([day(q.date), q.close]);
        }
        const dividends = (r.events?.dividends || []).map((d: { date: Date; amount: number }) => ({ date: day(d.date), amount: d.amount }));
        const splits = (r.events?.splits || [])
          .filter((s: { numerator: number; denominator: number }) => s.numerator > 0 && s.denominator > 0)
          .map((s: { date: Date; numerator: number; denominator: number }) => ({ date: day(s.date), ratio: s.numerator / s.denominator }));
        return [symbol, { closes, dividends, splits }];
      } catch (err) {
        console.warn(`market-history: ${symbol} failed`, (err as Error).message);
        return [symbol, null];
      }
    };

    const results = await Promise.all([...symbols, BENCHMARK].map(fetchOne));
    const data: Record<string, SeriesOut | null> = Object.fromEntries(results);
    const benchmark = data[BENCHMARK];
    delete data[BENCHMARK];

    return NextResponse.json(
      { success: true, interval, symbols: data, benchmark: benchmark?.closes ?? [] },
      // Market data is the same for every user: let the CDN cache it briefly
      { headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' } },
    );
  } catch (error) {
    console.error('market-history error', error);
    return NextResponse.json({ error: 'Failed to load market history' }, { status: 500 });
  }
}
