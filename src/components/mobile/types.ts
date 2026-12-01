/* eslint-disable @typescript-eslint/no-explicit-any */

export type MobileTab = 'HOLDINGS' | 'CHARTS' | 'ALERTS' | 'MORE';

export interface Transaction {
  id: string;
  ticker: string;
  type: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  date: string;
}

export type Portfolios = Record<string, Transaction[]>;

export interface Holding {
  ticker: string;
  quantity: number;
  avgCost: number;
  currentPrice: number;
  currentValue: number;
  totalCost: number;
  unrealizedPl: number;
  unrealizedReturn: number;
  realizedPl: number;
  quote: any;
  fairValue: number | null | undefined;
  marginOfSafety: number | null | undefined;
  action: string;
}

export interface Totals {
  totalCost: number;
  currentValue: number;
  totalUnrealized: number;
  unrealizedReturn: number;
  totalRealized: number;
  todayProfit: number;
  todayReturn: number;
  portfolioBeta: number | null;
}

export interface Anomaly {
  symbol: string;
  type: string;
  desc: string;
  date: string;
}

export interface PriceAlert {
  id: string;
  ticker: string;
  targetPrice: number;
  condition: 'ABOVE' | 'BELOW';
}

export interface Allocations {
  large: number;
  mid: number;
  small: number;
  sectors: { name: string; percentage: number; value: number }[];
}

export interface HealthScore {
  score: number;
  roce: number;
  valuation: number;
  diversification: number;
  momentum: number;
}
