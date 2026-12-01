// Parity check: TS signal engine vs the Python stock-signals scan.py output for the same date.
import YF from 'yahoo-finance2';
import { readFileSync } from 'node:fs';
import { cleanBars, scoreUniverse } from '../src/lib/signals/engine.ts';
import { UNIVERSE, BENCHMARK } from '../src/lib/signals/universe.ts';
const yf = new YF({ suppressNotices: ['yahooSurvey'] });
// Usage: node scripts/validate-signals.mjs <path/to/current_signals.csv> <as-of YYYY-MM-DD>
const [CSV_PATH, CUTOFF] = process.argv.slice(2);
if (!CSV_PATH || !CUTOFF) { console.error('usage: node scripts/validate-signals.mjs <current_signals.csv> <as-of date>'); process.exit(1); }
const istDay = (d) => new Date(new Date(d).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
async function bars(sym) {
  for (let t = 0; t < 3; t++) {
    try {
      const r = await yf.chart(sym, { period1: new Date(Date.now() - 800 * 864e5), interval: '1d' });
      return r.quotes.filter(q => q.close != null).map(q => ({ date: istDay(q.date), close: q.adjclose ?? q.close, volume: q.volume ?? 0 })).filter(b => b.date <= CUTOFF);
    } catch (e) { if (String(e.message).includes('No data')) return []; await new Promise(r => setTimeout(r, 1000)); }
  }
  return [];
}
const t0 = Date.now();
const series = {};
const list = [...UNIVERSE];
let i = 0;
await Promise.all(Array.from({ length: 8 }, async () => { while (i < list.length) { const s = list[i++]; series[s] = cleanBars(await bars(s + '.NS')); } }));
const nifty = (await bars(BENCHMARK));
const snap = scoreUniverse(series, nifty);
console.log('fetch+score secs', ((Date.now() - t0) / 1000).toFixed(1), 'asOf', snap.asOf, 'regime', snap.regime, 'n', snap.rows.length);
const csv = readFileSync(CSV_PATH, 'utf8').trim().split('\n');
const hdr = csv[0].split(','); const ref = Object.fromEntries(csv.slice(1).map(l => { const v = l.split(','); return [v[0], Object.fromEntries(hdr.map((h, k) => [h, v[k]]))]; }));
const mine = Object.fromEntries(snap.rows.map(r => [r.sym, r]));
const onlyRef = Object.keys(ref).filter(s => !mine[s]), onlyMine = Object.keys(mine).filter(s => !ref[s]);
console.log('ref n', Object.keys(ref).length, 'onlyRef', onlyRef.join(' '), '| onlyMine', onlyMine.join(' '), '| ref regime', Object.values(ref)[0].market_regime);
let labelSame = 0, maxDiff = 0, worst = '';
for (const s of Object.keys(ref)) { if (!mine[s]) continue; const d = Math.abs(mine[s].score - +ref[s].score_pct); if (d > maxDiff) { maxDiff = d; worst = s; } if (mine[s].label === ref[s].label) labelSame++; }
console.log('labels identical', labelSame, '/', Object.keys(ref).filter(s => mine[s]).length, '| max score diff', maxDiff.toFixed(4), worst);
for (const s of ['LAURUSLABS', 'RELIANCE', worst]) if (mine[s]) console.log(s, 'mine', mine[s].score.toFixed(3), mine[s].label, mine[s].ret12_1.toFixed(3), mine[s].rsi2?.toFixed(1), '| ref', ref[s].score_pct, ref[s].label, ref[s].ret_12_1, ref[s].rsi2);
