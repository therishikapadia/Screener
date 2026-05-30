import { NextResponse } from 'next/server';
import YahooFinanceClass from 'yahoo-finance2';

const yahooFinance = new YahooFinanceClass();

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get('symbol') || 'RELIANCE.NS';
    const range = searchParams.get('range') || '1m'; // 1w, 1m, 6m, 1y

    const now = new Date();
    let period1 = new Date();
    let yahooInterval = '1d';

    switch (range.toLowerCase()) {
      case '1w':
        period1.setDate(now.getDate() - 7);
        yahooInterval = '1h';
        break;
      case '1m':
        period1.setMonth(now.getMonth() - 1);
        yahooInterval = '1d';
        break;
      case '6m':
        period1.setMonth(now.getMonth() - 6);
        yahooInterval = '1d';
        break;
      case '1y':
        period1.setFullYear(now.getFullYear() - 1);
        yahooInterval = '1d';
        break;
      case '5y':
        period1.setFullYear(now.getFullYear() - 5);
        yahooInterval = '1wk';
        break;
      case 'max':
        period1 = new Date('1970-01-01');
        yahooInterval = '1mo';
        break;
    }

    // Fetch history for ticker and benchmark Nifty 50 (^NSEI)
    const benchmarkSymbol = '^NSEI';

    const [stockChart, benchmarkChart] = await Promise.all([
      (yahooFinance.chart as any)(symbol, { period1, interval: yahooInterval }).catch((err: any) => {
        console.error(`Chart failed for ${symbol}:`, err);
        return null;
      }),
      (yahooFinance.chart as any)(benchmarkSymbol, { period1, interval: yahooInterval }).catch((err: any) => {
        console.error(`Chart failed for ${benchmarkSymbol}:`, err);
        return null;
      }),
    ]);

    if (!stockChart) {
      return NextResponse.json({ error: `Could not fetch historical data for ${symbol}` }, { status: 404 });
    }

    // Process and align data
    const stockQuotes = stockChart.quotes || [];
    const benchmarkQuotes = benchmarkChart ? benchmarkChart.quotes || [] : [];

    // Map by date for easy alignment
    const benchmarkMap = new Map<string, number>();
    benchmarkQuotes.forEach((q: any) => {
      if (q.date && q.close !== undefined && q.close !== null) {
        const dateStr = new Date(q.date).toISOString().split('T')[0];
        benchmarkMap.set(dateStr, q.close);
      }
    });

    // We will align by dates in the stock chart
    const alignedData = stockQuotes
      .map((q: any) => {
        if (!q.date || q.close === undefined || q.close === null) return null;
        const dateObj = new Date(q.date);
        const dateStr = dateObj.toISOString().split('T')[0];
        
        // Format label based on range
        let label = dateStr;
        if (range === '1w') {
          label = dateObj.toLocaleDateString('en-IN', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
        } else {
          label = dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        }

        const benchmarkClose = benchmarkMap.get(dateStr);

        return {
          date: dateStr,
          label,
          stock: q.close,
          benchmark: benchmarkClose || null,
        };
      })
      .filter((item: any) => item !== null);

    // Calculate percentage changes starting from index 0 for indexing/benchmarking
    if (alignedData.length > 0) {
      const initialStock = alignedData[0].stock;
      
      // Find the first valid benchmark price to baseline it
      let initialBenchmark = 1;
      for (const item of alignedData as any[]) {
        if (item.benchmark) {
          initialBenchmark = item.benchmark;
          break;
        }
      }

      alignedData.forEach((item: any) => {
        (item as any).stockReturn = initialStock ? ((item.stock - initialStock) / initialStock) * 100 : 0;
        if (item.benchmark) {
          (item as any).benchmarkReturn = ((item.benchmark - initialBenchmark) / initialBenchmark) * 100;
        } else {
          (item as any).benchmarkReturn = null;
        }
      });
    }

    return NextResponse.json({
      success: true,
      symbol,
      range,
      data: alignedData,
    });
  } catch (error: any) {
    console.error('API Chart error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
