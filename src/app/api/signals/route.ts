import { NextResponse, after } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { isStale, loadLatest, refreshSnapshot, scoreExtras } from '@/lib/signals/server';

export const dynamic = 'force-dynamic';
// A full refresh is ~10s, but Yahoo can be slow; leave headroom
export const maxDuration = 120;

const TICKER_RE = /^[A-Z0-9&.\-]{1,20}$/;

/**
 * GET /api/signals?symbols=RELIANCE.NS,ZOMATO.NS
 * Latest momentum-signal snapshot for the whole universe, plus scores for any requested
 * symbols outside it (ranked against the same day's universe). Stale snapshots are served
 * immediately and refreshed in the background.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    let snap = await loadLatest();
    let refreshing = false;

    if (!snap) {
      // First run ever: nothing to serve yet, compute inline
      snap = await refreshSnapshot();
      if (!snap) {
        return NextResponse.json({ success: true, pending: true, message: 'Signals are being computed. Try again in a minute.' });
      }
    } else if (isStale(snap)) {
      refreshing = true;
      after(async () => {
        try {
          await refreshSnapshot();
        } catch (err) {
          console.error('Signal refresh failed', err);
        }
      });
    }

    const requested = Array.from(
      new Set(
        (new URL(request.url).searchParams.get('symbols') || '')
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter((s) => TICKER_RE.test(s)),
      ),
    ).slice(0, 40);

    const inUniverse = new Set(snap.rows.map((r) => r.sym));
    const outside = requested.filter((t) => !inUniverse.has(t.replace(/\.(NS|BO)$/i, '')) || t.endsWith('.BO'));
    const extras = outside.length ? await scoreExtras(snap, outside) : {};

    return NextResponse.json({
      success: true,
      asOf: snap.asOf,
      computedAt: snap.computedAt,
      regime: snap.regime,
      universeSize: snap.rows.length,
      rows: snap.rows,
      extras,
      refreshing,
    });
  } catch (error) {
    console.error('signals error', error);
    return NextResponse.json({ error: 'Failed to load signals' }, { status: 500 });
  }
}
