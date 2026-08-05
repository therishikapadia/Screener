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

export interface FactorScoreResult {
  compositeScore: number;
  breakdown: {
    quality: number | null;
    valuation: number | null;
    growth: number | null;
    financialHealth: number | null;
    momentum: number | null;
  };
}

export type ActionType = 'STRONG BUY' | 'ACCUMULATE' | 'HOLD' | 'REDUCE' | 'STRONG SELL';

export interface ActionIndicatorResult {
  fairValue: number | null;
  marginOfSafety: number | null; // Percentage
  action: ActionType | 'N/A';
}

/**
 * 1. Calculate Quality-Valuation Factor Score (0 - 100)
 * Uses dynamic re-weighting so missing data doesn't skew results with fake defaults.
 */
export function calculateFactorScore(data: StockFinancials): FactorScoreResult {
  const scores: { value: number | null; weight: number; name: keyof FactorScoreResult['breakdown'] }[] = [];

  // A. Quality Score (Weight: 30%) - Normalized 0-25% ROCE to 0-100
  let qualityScore: number | null = null;
  if (data.roce != null && !isNaN(data.roce)) {
    qualityScore = Math.min(100, Math.max(0, (data.roce / 25) * 100));
  }
  scores.push({ value: qualityScore, weight: 0.30, name: 'quality' });

  // B. Valuation Score (Weight: 25%) - Relative P/E vs Sector
  let valuationScore: number | null = null;
  if (data.peRatio != null && data.peRatio > 0) {
    const benchmarkPe = data.sectorPe && data.sectorPe > 0 ? data.sectorPe : 25; // Default sector P/E benchmark
    const relValuation = benchmarkPe / data.peRatio;
    valuationScore = Math.min(100, Math.max(0, relValuation * 50));
  }
  scores.push({ value: valuationScore, weight: 0.25, name: 'valuation' });

  // C. Growth Score (Weight: 20%) - Normalized -10% to +30% growth range
  let growthScore: number | null = null;
  if (data.growthRate != null && !isNaN(data.growthRate)) {
    growthScore = Math.min(100, Math.max(0, ((data.growthRate + 10) / 40) * 100));
  }
  scores.push({ value: growthScore, weight: 0.20, name: 'growth' });

  // D. Financial Health Score (Weight: 15%) - Debt to Equity
  let healthScore: number | null = null;
  if (data.debtToEquity != null && !isNaN(data.debtToEquity)) {
    if (data.debtToEquity <= 0.5) {
      healthScore = 100;
    } else {
      healthScore = Math.max(0, 100 - (data.debtToEquity - 0.5) * 50);
    }
  }
  scores.push({ value: healthScore, weight: 0.15, name: 'financialHealth' });

  // E. Momentum Score (Weight: 10%) - Relative distance to 50 DMA (-20% to +20%)
  let momentumScore: number | null = null;
  if (data.dma50 != null && data.dma50 > 0 && data.currentPrice > 0) {
    const rawRs = ((data.currentPrice - data.dma50) / data.dma50) * 100;
    momentumScore = Math.min(100, Math.max(0, ((rawRs + 20) / 40) * 100));
  }
  scores.push({ value: momentumScore, weight: 0.10, name: 'momentum' });

  // Filter valid metrics and dynamically adjust weights
  const validScores = scores.filter((s) => s.value !== null);

  if (validScores.length === 0) {
    return {
      compositeScore: 50, // Neutral fallback
      breakdown: { quality: null, valuation: null, growth: null, financialHealth: null, momentum: null },
    };
  }

  const totalValidWeight = validScores.reduce((sum, item) => sum + item.weight, 0);

  const compositeScore = validScores.reduce((sum, item) => {
    const normalizedWeight = item.weight / totalValidWeight;
    return sum + (item.value as number) * normalizedWeight;
  }, 0);

  return {
    compositeScore: Math.round(compositeScore),
    breakdown: {
      quality: qualityScore != null ? Math.round(qualityScore) : null,
      valuation: valuationScore != null ? Math.round(valuationScore) : null,
      growth: growthScore != null ? Math.round(growthScore) : null,
      financialHealth: healthScore != null ? Math.round(healthScore) : null,
      momentum: momentumScore != null ? Math.round(momentumScore) : null,
    },
  };
}

/**
 * 2. Calculate Fair Value & Buy/Sell Action Indicator (PEG-Based GARP Model)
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
