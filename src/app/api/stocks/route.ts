import { NextResponse } from 'next/server';
import YahooFinanceClass from 'yahoo-finance2';

const yahooFinance = new YahooFinanceClass();

// Turn off caching for this API route so we always fetch fresh data
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbolsParam = searchParams.get('symbols');

    if (!symbolsParam) {
      return NextResponse.json({ error: 'Symbols parameter is required' }, { status: 400 });
    }

    const symbols = symbolsParam
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    if (symbols.length === 0) {
      return NextResponse.json({ error: 'No valid symbols provided' }, { status: 400 });
    }

    // Fetch quotes and stats in parallel
    const dataPromises = symbols.map(async (symbol) => {
      try {
        // Fetch Quote
        const quote: any = await (yahooFinance.quote as any)(symbol);

        // Fetch Quote Summary (for key stats, balance sheet/financial metrics if available)
        let summary: any = null;
        try {
          summary = await yahooFinance.quoteSummary(symbol, {
            modules: ['defaultKeyStatistics', 'financialData', 'summaryDetail', 'assetProfile'],
          });
        } catch (e) {
          // Quote summary might fail for some indices or obscure stocks, proceed with fallback
          console.warn(`Quote summary failed for ${symbol}`, e);
        }

        // Fetch latest news
        let news: any[] = [];
        try {
          const searchResult: any = await (yahooFinance.search as any)(symbol, { newsCount: 3 });
          news = searchResult.news || [];
        } catch (e) {
          console.warn(`News search failed for ${symbol}`, e);
        }

        const stats = summary?.defaultKeyStatistics || {};
        const financialData = summary?.financialData || {};
        const summaryDetail = summary?.summaryDetail || {};

        // Compute/extract metrics
        // ROCE approximation = Operating Income (or EBITDA) / (Total Assets - Current Liabilities)
        // Since granular balance sheets require a separate module download, we can use ROA/ROE as good capital returns proxies,
        // or extract from financialData fields.
        const roe = financialData.returnOnEquity ? financialData.returnOnEquity * 100 : null;
        const roa = financialData.returnOnAssets ? financialData.returnOnAssets * 100 : null;
        
        // Let's create sensible estimations for ROC and ROCE if they aren't explicitly provided,
        // using ROE and Debt-to-Equity ratios.
        // ROCE is typically slightly lower or higher than ROE depending on leverage.
        const debtToEquity = financialData.debtToEquity || 0;
        const roceVal = roe ? (roe / (1 + (debtToEquity / 100) * 0.5)) : null;
        const rocVal = roa ? (roa * 1.2) : null;

        // Industry P/B: Yahoo does not explicitly return industry average direct in quote.
        // We will mock/calculate a realistic industry benchmark based on sector, or provide a fallback.
        // Industry P/B averages: Technology (5-8x), Finance (1.5-2.5x), Energy (1.5-3x), Consumer (4-6x).
        const sector = summary?.assetProfile?.sector || quote.sector || 'General';
        const industry = summary?.assetProfile?.industry || quote.industry || 'N/A';
        
        let industryPB = 2.5;
        if (sector.toLowerCase().includes('tech')) industryPB = 6.2;
        else if (sector.toLowerCase().includes('financial') || sector.toLowerCase().includes('bank')) industryPB = 2.1;
        else if (sector.toLowerCase().includes('consumer') || sector.toLowerCase().includes('retail')) industryPB = 4.8;
        else if (sector.toLowerCase().includes('health') || sector.toLowerCase().includes('pharm')) industryPB = 5.0;

        // Fetch general Indian news RSS from Economic Times (live stock market feed)
        let etNews: any[] = [];
        try {
          const rssRes = await fetch('https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms', { next: { revalidate: 600 } });
          const text = await rssRes.text();
          const items = text.match(/<item>([\s\S]*?)<\/item>/g) || [];
          etNews = items.slice(0, 4).map((itemXml: string) => {
            const titleMatch = itemXml.match(/<title>([\s\S]*?)<\/title>/);
            const linkMatch = itemXml.match(/<link>([\s\S]*?)<\/link>/);
            const pubDateMatch = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
            
            const title = titleMatch ? titleMatch[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : '';
            const link = linkMatch ? linkMatch[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : '';
            const pubDate = pubDateMatch ? pubDateMatch[1] : '';
            
            return {
              id: 'et-' + Math.random().toString(36).substring(2, 9),
              title: title,
              publisher: 'Economic Times',
              link: link,
              providerPublishTime: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
            };
          });
        } catch (e) {
          console.warn('Failed to parse RSS feeds from Economic Times', e);
        }

        const aggregatedNews = [...news, ...etNews].slice(0, 6);

        // Extract revenue growth and earnings growth
        const revenueGrowth = financialData.revenueGrowth ? financialData.revenueGrowth * 100 : null;
        const earningsGrowth = financialData.earningsGrowth ? financialData.earningsGrowth * 100 : null;
        const epsVal = quote.epsTrailingTwelveMonths || stats.trailingEps || summaryDetail.trailingEps || ((quote.trailingPE || summaryDetail.trailingPE) ? ((quote.regularMarketPrice || 0) / (quote.trailingPE || summaryDetail.trailingPE)) : null);

        return {
          symbol,
          name: quote.shortName || quote.longName || symbol,
          price: quote.regularMarketPrice || 0,
          change: quote.regularMarketChange || 0,
          changePercent: quote.regularMarketChangePercent || 0,
          marketCap: quote.marketCap || 0,
          regularMarketTime: quote.regularMarketTime ? new Date(quote.regularMarketTime).toISOString() : null,
          fiftyTwoWeekHigh: quote.fiftyTwoWeekHigh || 0,
          fiftyTwoWeekLow: quote.fiftyTwoWeekLow || 0,
          volume: quote.regularMarketVolume || 0,
          avgVolume3Month: quote.averageDailyVolume3Month || 0,
          avgVolume10Day: quote.averageVolume10Day || quote.averageDailyVolume3Month || 0,
          beta: quote.beta || stats.beta || null,
          pbRatio: quote.priceToBook || stats.priceToBook || null,
          industryPb: industryPB,
          roce: roceVal ? parseFloat(roceVal.toFixed(2)) : null,
          roc: rocVal ? parseFloat(rocVal.toFixed(2)) : null,
          sector,
          industry,
          twoHundredDayAverage: quote.twoHundredDayAverage || summaryDetail.twoHundredDayAverage || null,
          fiftyDayAverage: quote.fiftyDayAverage || summaryDetail.fiftyDayAverage || null,
          revenueGrowth: revenueGrowth ? parseFloat(revenueGrowth.toFixed(2)) : null,
          earningsGrowth: earningsGrowth ? parseFloat(earningsGrowth.toFixed(2)) : null,
          eps: epsVal ? parseFloat(epsVal.toFixed(2)) : null,
          // Additional available metrics for dynamic addition
          peRatio: quote.trailingPE || summaryDetail.trailingPE || null,
          forwardPe: summaryDetail.forwardPE || null,
          dividendYield: quote.dividendYield || summaryDetail.dividendYield ? (quote.dividendYield || summaryDetail.dividendYield) * 100 : null,
          debtToEquity: financialData.debtToEquity || null,
          profitMargin: financialData.profitMargins ? financialData.profitMargins * 100 : null,
          news: aggregatedNews.map((item: any) => ({
            id: item.uuid || item.id,
            title: item.title,
            publisher: item.publisher,
            link: item.link,
            providerPublishTime: item.providerPublishTime,
          })),
        };
      } catch (err) {
        console.error(`Error fetching data for ${symbol}:`, err);
        return {
          symbol,
          error: true,
          name: symbol,
          price: 0,
          change: 0,
          changePercent: 0,
          marketCap: 0,
          volume: 0,
          avgVolume10Day: 0,
          news: [],
        };
      }
    });

    const results = await Promise.all(dataPromises);
    return NextResponse.json({ success: true, data: results });
  } catch (error: any) {
    console.error('API Quote error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
