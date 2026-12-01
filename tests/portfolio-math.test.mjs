import * as m from '../src/lib/portfolio-math.ts';
import assert from 'node:assert/strict';
const tx = (id, ticker, type, quantity, price, date) => ({ id, ticker, type, quantity, price, date });
const near = (a, b, eps = 0.01, msg='') => assert.ok(Math.abs(a - b) < eps, `${msg} expected ${b} got ${a}`);

// Splits: bought 10 @ 1000 before a 1:2 split → 20 @ 500
const market = { 'X.NS': { closes: [['2024-01-02', 1000], ['2024-06-03', 520], ['2024-12-02', 600]], dividends: [{ date: '2024-08-01', amount: 5 }], splits: [{ date: '2024-05-01', ratio: 2 }] } };
const adj = m.adjustForSplits([tx('1','X.NS','BUY',10,1000,'2024-01-02'), tx('2','X.NS','BUY',4,550,'2024-06-03')], market);
assert.equal(adj[0].quantity, 20); assert.equal(adj[0].price, 500); assert.equal(adj[1].quantity, 4);
assert.equal(m.formatSplit(2), '1:2 split'); assert.equal(m.formatSplit(1.5), '1:2 bonus');

// Dividends: 24 shares held before ex-date 2024-08-01 × 5
const div = m.dividendsReceived(adj, market);
assert.equal(div.length, 1); near(div[0].amount, 120);

// History: last point value = 24 × 600
const h = m.valueHistory(adj, market, [['2024-01-02', 100], ['2024-06-03', 110], ['2024-12-02', 121]]);
near(h.at(-1).value, 14400); near(h.at(-1).invested, 10000 + 2200);
// Benchmark sim: 10000/100=100 units + 2200/110=20 units → 120×121
near(h.at(-1).benchmark, 14520);

// XIRR: -1000 then +1100 exactly one year later ≈ 10%
near(m.xirr([{date:'2023-01-01',amount:-1000},{date:'2024-01-01',amount:1100}]), 0.1, 0.001, 'xirr');
assert.equal(m.xirr([{date:'2024-01-01',amount:-1000}]), null);

// FY
assert.equal(m.fyOf('2025-03-31'), 'FY 2024-25'); assert.equal(m.fyOf('2025-04-01'), 'FY 2025-26');

// FIFO + long-term boundary (held > 12 months)
const f = m.fifoLots(m.adjustForSplits([
  tx('a','Y.NS','BUY',10,100,'2023-01-10'), tx('b','Y.NS','BUY',10,200,'2024-06-01'),
  tx('c','Y.NS','SELL',15,300,'2025-01-11'),
], {}));
assert.equal(f.realized.length, 2);
assert.equal(f.realized[0].longTerm, true); near(f.realized[0].gain, 2000);
assert.equal(f.realized[1].longTerm, false); near(f.realized[1].gain, 500);
assert.equal(f.open[0].quantity, 5);
// Exactly 12 months is NOT long-term; one day more is
assert.equal(m.fifoLots([tx('1','Z','BUY',1,1,'2024-01-10'),tx('2','Z','SELL',1,2,'2025-01-10')].map(t=>({...t,splitFactor:1}))).realized[0].longTerm, false);
assert.equal(m.fifoLots([tx('1','Z','BUY',1,1,'2024-01-10'),tx('2','Z','SELL',1,2,'2025-01-11')].map(t=>({...t,splitFactor:1}))).realized[0].longTerm, true);

// Tax FY 2024-25 (post 23 Jul): STCG 500 @20% + LTCG 2000 under 1.25L exemption → 100 × 1.04
const t = m.taxByFy(f.realized);
assert.equal(t[0].fy, 'FY 2024-25'); near(t[0].estimatedTax, 104); assert.equal(t[0].taxableLtcg, 0);

// Big LTCG: 3L LT gain, STCL -50k → LT 2.5L - 1.25L exempt = 1.25L @12.5% = 15625 ×1.04
const R = (gain, longTerm, sellDate) => ({ ticker:'Q', buyDate:'2020-01-01', sellDate, quantity:1, buyPrice:0, sellPrice:gain, gain, longTerm, fy: m.fyOf(sellDate) });
const t2 = m.taxByFy([R(300000,true,'2025-06-01'), R(-50000,false,'2025-07-01')]);
near(t2[0].taxableLtcg, 125000); near(t2[0].estimatedTax, 16250);
// LT loss must not offset ST gain: ST 1L, LT -50k → tax 20000×1.04
near(m.taxByFy([R(100000,false,'2025-06-01'), R(-50000,true,'2025-07-01')])[0].estimatedTax, 20800);
// Old-rate FY 2023-24: ST 1L @15%, LT 1.5L -1L exempt @10% → (15000+5000)×1.04
near(m.taxByFy([R(100000,false,'2023-06-01'), R(150000,true,'2023-07-01')])[0].estimatedTax, 20800);

// Unrealized lot days to long-term
const u = m.unrealizedLots([{ticker:'Y.NS', buyDate:'2026-01-01', quantity:5, price:100}], {'Y.NS':150}, new Date('2026-12-01T10:00:00Z'));
assert.equal(u[0].longTerm, false); near(u[0].gain, 250); assert.equal(u[0].daysToLongTerm, 32);
console.log('all portfolio-math tests passed');
