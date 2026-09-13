import { NextResponse } from 'next/server';
import YahooFinanceClass from 'yahoo-finance2';

const yahooFinance = new YahooFinanceClass();

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q');

    if (!query || query.trim().length === 0) {
      return NextResponse.json({ success: true, results: [] });
    }

    const trimmed = query.trim();

    // Search Yahoo Finance
    const searchRes: any = await (yahooFinance.search as any)(trimmed, {
      newsCount: 0,
      quotesCount: 8,
    });

    const rawQuotes: any[] = searchRes.quotes || [];

    // Filter to equities, ETFs, indices
    const filteredQuotes = rawQuotes.filter((q: any) => {
      // Prioritize stocks and equities
      return (
        q.isYahooFinance !== false &&
        (q.quoteType === 'EQUITY' || q.quoteType === 'ETF' || q.quoteType === 'MUTUALFUND' || !q.quoteType)
      );
    });

    // If query is an Indian symbol like RELIANCE, TCS without suffix, make sure we test appending .NS if not in top list
    const candidateSymbols = filteredQuotes.slice(0, 6).map((q: any) => q.symbol);
    const upper = trimmed.toUpperCase();
    if (!upper.includes('.') && !candidateSymbols.includes(`${upper}.NS`)) {
      candidateSymbols.unshift(`${upper}.NS`);
    }

    // Deduplicate symbols
    const uniqueSymbols = Array.from(new Set(candidateSymbols)).slice(0, 6);

    // Fetch live quotes for these symbols to get current price, change %, day high/low
    const quotePromises = uniqueSymbols.map(async (symbol) => {
      try {
        const quote: any = await (yahooFinance.quote as any)(symbol);
        if (!quote) return null;
        return {
          symbol: quote.symbol,
          name: quote.shortName || quote.longName || quote.symbol,
          exchange: quote.exchange || quote.fullExchangeName || 'NSE',
          price: quote.regularMarketPrice || 0,
          change: quote.regularMarketChange || 0,
          changePercent: quote.regularMarketChangePercent || 0,
          currency: quote.currency || 'INR',
          marketCap: quote.marketCap || 0,
          dayHigh: quote.regularMarketDayHigh || 0,
          dayLow: quote.regularMarketDayLow || 0,
        };
      } catch (err) {
        // Fallback info from search quote if quote fetch fails
        const matched = filteredQuotes.find((q) => q.symbol === symbol);
        if (matched) {
          return {
            symbol: matched.symbol,
            name: matched.shortname || matched.longname || matched.symbol,
            exchange: matched.exchDisp || matched.exchange || 'NSE',
            price: 0,
            change: 0,
            changePercent: 0,
            currency: 'INR',
            marketCap: 0,
            dayHigh: 0,
            dayLow: 0,
          };
        }
        return null;
      }
    });

    const results = (await Promise.all(quotePromises)).filter(Boolean);

    return NextResponse.json({ success: true, results });
  } catch (error: any) {
    console.error('Stock search error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Search failed' }, { status: 500 });
  }
}
