'use client';

import { useMemo } from 'react';
import {
  cashFlows,
  currentFy,
  dividendsReceived,
  fifoLots,
  splitsWhileHeld,
  taxByFy,
  unrealizedLots,
  valueHistory,
  xirr,
  fyOf,
  type AdjustedTx,
  type MarketData,
} from '../../lib/portfolio-math';
import type { Holding } from './types';

export function usePortfolioAnalytics(
  scopeTx: AdjustedTx[],
  market: MarketData,
  benchmark: [string, number][],
  holdings: Holding[],
) {
  const prices = useMemo(() => {
    const m: Record<string, number> = {};
    holdings.forEach((h) => {
      if (h.currentPrice) m[h.ticker] = h.currentPrice;
    });
    return m;
  }, [holdings]);

  const dividends = useMemo(() => dividendsReceived(scopeTx, market), [scopeTx, market]);
  const splits = useMemo(() => splitsWhileHeld(scopeTx, market), [scopeTx, market]);
  const history = useMemo(() => {
    const h = valueHistory(scopeTx, market, benchmark);
    // End the series at today's live value so the chart matches the headline numbers
    const held = holdings.filter((x) => x.quantity > 0);
    if (h.length === 0 || held.length === 0 || held.some((x) => !x.currentPrice)) return h;
    const today = new Date().toISOString().slice(0, 10);
    const live = held.reduce((s, x) => s + x.currentValue, 0);
    const invested = held.reduce((s, x) => s + x.totalCost, 0);
    const last = h[h.length - 1];
    const point = { date: today, value: live, invested, benchmark: last.benchmark };
    return last.date === today ? [...h.slice(0, -1), point] : [...h, point];
  }, [scopeTx, market, benchmark, holdings]);
  const lots = useMemo(() => fifoLots(scopeTx), [scopeTx]);
  const tax = useMemo(() => taxByFy(lots.realized), [lots]);
  const unrealized = useMemo(() => unrealizedLots(lots.open, prices), [lots, prices]);

  const xirrs = useMemo(() => {
    const value = holdings.reduce((s, h) => s + h.currentValue, 0);
    const pricesReady = holdings.every((h) => h.quantity === 0 || h.currentPrice > 0);
    const overall = pricesReady ? xirr(cashFlows(scopeTx, dividends, value)) : null;
    const perStock: Record<string, number | null> = {};
    holdings.forEach((h) => {
      const tx = scopeTx.filter((t) => t.ticker === h.ticker);
      const divs = dividends.filter((d) => d.ticker === h.ticker);
      perStock[h.ticker] = h.currentPrice > 0 ? xirr(cashFlows(tx, divs, h.currentValue)) : null;
    });
    return { overall, perStock };
  }, [scopeTx, dividends, holdings]);

  const summary = useMemo(() => {
    const fy = currentFy();
    const totalDividends = dividends.reduce((s, d) => s + d.amount, 0);
    const fyDividends = dividends.filter((d) => fyOf(d.date) === fy).reduce((s, d) => s + d.amount, 0);
    const dividendsByTicker: Record<string, number> = {};
    dividends.forEach((d) => (dividendsByTicker[d.ticker] = (dividendsByTicker[d.ticker] || 0) + d.amount));

    const stUnrealized = unrealized.filter((l) => !l.longTerm).reduce((s, l) => s + l.gain, 0);
    const ltUnrealized = unrealized.filter((l) => l.longTerm).reduce((s, l) => s + l.gain, 0);
    const thisFy = tax.find((t) => t.fy === fy);
    const exemption = thisFy?.exemption ?? 125000;
    const realizedLtThisFy = Math.max(0, thisFy?.ltcg ?? 0);
    // Long-term gains that can still be booked tax-free this FY (harvesting room)
    const ltcgRoom = Math.max(0, Math.min(exemption - realizedLtThisFy, ltUnrealized));
    const turningLongSoon = unrealized
      .filter((l) => !l.longTerm && l.gain > 0 && l.daysToLongTerm <= 60)
      .sort((a, b) => a.daysToLongTerm - b.daysToLongTerm);

    return { fy, totalDividends, fyDividends, dividendsByTicker, stUnrealized, ltUnrealized, exemption, realizedLtThisFy, ltcgRoom, turningLongSoon };
  }, [dividends, unrealized, tax]);

  return { dividends, splits, history, tax, unrealized, xirrs, summary };
}

export type PortfolioAnalytics = ReturnType<typeof usePortfolioAnalytics>;
