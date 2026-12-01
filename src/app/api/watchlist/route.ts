import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Created lazily so a deploy works without running /api/migrate first
let tableReady: Promise<unknown> | null = null;
function ensureTable() {
  tableReady ??= sql`
    CREATE TABLE IF NOT EXISTS user_watchlist (
      user_id INTEGER NOT NULL,
      ticker VARCHAR(20) NOT NULL,
      added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, ticker)
    )
  `.catch((e) => {
    tableReady = null;
    throw e;
  });
  return tableReady;
}

const TICKER_RE = /^[A-Z0-9^&.\-]{1,20}$/;

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    await ensureTable();
    const rows = await sql`
      SELECT ticker FROM user_watchlist WHERE user_id = ${user.userId} ORDER BY added_at ASC
    `;
    return NextResponse.json({ success: true, tickers: rows.map((r) => r.ticker as string) });
  } catch (error) {
    console.error('Watchlist GET failed', error);
    return NextResponse.json({ error: 'Failed to load watchlist' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { ticker } = await request.json();
    const t = String(ticker || '').trim().toUpperCase();
    if (!TICKER_RE.test(t)) return NextResponse.json({ error: 'Invalid ticker' }, { status: 400 });
    await ensureTable();
    const count = await sql`SELECT COUNT(*)::int AS n FROM user_watchlist WHERE user_id = ${user.userId}`;
    if ((count[0]?.n ?? 0) >= 50) {
      return NextResponse.json({ error: 'Watchlist is limited to 50 stocks' }, { status: 400 });
    }
    await sql`
      INSERT INTO user_watchlist (user_id, ticker) VALUES (${user.userId}, ${t})
      ON CONFLICT (user_id, ticker) DO NOTHING
    `;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Watchlist POST failed', error);
    return NextResponse.json({ error: 'Failed to add to watchlist' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const t = (new URL(request.url).searchParams.get('ticker') || '').trim().toUpperCase();
    if (!TICKER_RE.test(t)) return NextResponse.json({ error: 'Invalid ticker' }, { status: 400 });
    await ensureTable();
    await sql`DELETE FROM user_watchlist WHERE user_id = ${user.userId} AND ticker = ${t}`;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Watchlist DELETE failed', error);
    return NextResponse.json({ error: 'Failed to remove from watchlist' }, { status: 500 });
  }
}
