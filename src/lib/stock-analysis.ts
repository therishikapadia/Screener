// Types for stock financial metrics input
export interface StockFinancials {
  currentPrice: number;
  eps?: number | null;
  peRatio?: number | null;
  sectorPe?: number | null;
  roce?: number | null; // as percentage, e.g., 18 for 18%
  growthRate?: number | null; // as percentage, e.g., 15 for 15%
  debtToEquity?: number | null; // ratio, e.g., 0.4
  dma50?: number | null; // 50-day moving average price
  customFairValue?: number | null;
}

export type ActionType = 'STRONG BUY' | 'ACCUMULATE' | 'HOLD' | 'REDUCE' | 'STRONG SELL';

export interface ActionIndicatorResult {
  fairValue: number | null;
  marginOfSafety: number | null; // Percentage
  action: ActionType | 'N/A';
}

/**
 * Calculate Fair Value & Buy/Sell Action Indicator (PEG-Based GARP Model)
 */
export function calculateActionIndicator(data: StockFinancials): ActionIndicatorResult {
  let fairValue: number | null = null;

  // Custom user override takes highest priority
  if (data.customFairValue != null && data.customFairValue > 0) {
    fairValue = data.customFairValue;
  } else if (data.eps != null && data.eps > 0) {
    // PEG-Based GARP Formula
    const growth = data.growthRate != null ? Math.max(-5, Math.min(35, data.growthRate)) : 10;
    const roce = data.roce != null ? Math.max(0, Math.min(40, data.roce)) : 15;

    // Quality multiplier scaling factor
    const qualityMultiplier = 0.8 + roce / 100;

    // Sustainable Fair P/E bounded between 10x and 40x
    const fairPe = Math.min(40, Math.max(10, growth * qualityMultiplier));

    fairValue = Number((data.eps * fairPe).toFixed(2));
  }

  // If Fair Value or Current Price is invalid, return N/A
  if (fairValue === null || !data.currentPrice || data.currentPrice <= 0) {
    return {
      fairValue: fairValue,
      marginOfSafety: null,
      action: 'N/A',
    };
  }

  // Margin of Safety calculation
  const marginOfSafety = ((fairValue - data.currentPrice) / data.currentPrice) * 100;

  // Determine Action Triggers
  let action: ActionType = 'HOLD';
  if (marginOfSafety > 25) {
    action = 'STRONG BUY';
  } else if (marginOfSafety >= 10) {
    action = 'ACCUMULATE';
  } else if (marginOfSafety >= -10) {
    action = 'HOLD';
  } else if (marginOfSafety >= -25) {
    action = 'REDUCE';
  } else {
    action = 'STRONG SELL';
  }

  return {
    fairValue,
    marginOfSafety: Number(marginOfSafety.toFixed(2)),
    action,
  };
}
