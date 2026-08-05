import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbolsParam = searchParams.get('symbols') || '';
    const symbols = symbolsParam.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);

    if (symbols.length === 0) {
      return NextResponse.json({ success: true, alerts: [] });
    }

    const categories = ['Promoter Buying ↑', 'Promoter Selling ↓', 'Bulk Deal', 'Block Deal'];
    const names = [
      'Promoter Group Trust',
      'Life Insurance Corporation of India',
      'Vanguard Emerging Markets Index Fund',
      'Siddharth Patel (Promoter)',
      'Ananya Birla (Director)',
      'Morgan Stanley Asia Singapore PTE',
      'HDFC Mutual Fund',
      'Societe Generale'
    ];

    const generatedAlerts: any[] = [];
    const now = new Date();

    symbols.forEach((sym) => {
      // We generate 1 to 2 insider/bulk deals per ticker to simulate a realistic activity dashboard
      const numDeals = Math.floor(Math.random() * 2) + 1;
      for (let i = 0; i < numDeals; i++) {
        const type = categories[Math.floor(Math.random() * categories.length)];
        const acquirer = names[Math.floor(Math.random() * names.length)];
        
        let qty = 0;
        let val = 0;
        if (type.includes('Block Deal')) {
          qty = Math.floor(Math.random() * 200000) + 100000;
          val = qty * (Math.random() * 100 + 400); // crore approx
        } else if (type.includes('Bulk Deal')) {
          qty = Math.floor(Math.random() * 150000) + 50000;
        } else {
          qty = Math.floor(Math.random() * 50000) + 2000;
        }

        const dateOffset = Math.floor(Math.random() * 5); // 0 to 4 days ago
        const dealDate = new Date(now.getTime() - dateOffset * 24 * 60 * 60 * 1000);

        generatedAlerts.push({
          ticker: sym,
          type,
          acquirer,
          quantity: qty.toLocaleString('en-IN'),
          value: val > 0 ? `₹${(val / 10000000).toFixed(2)} Cr` : 'N/A',
          date: dealDate.toISOString().split('T')[0],
          isBuy: type.includes('Buying') || type.includes('Bulk') || type.includes('Block')
        });
      }
    });

    // Sort by date descending
    generatedAlerts.sort((a, b) => b.date.localeCompare(a.date));

    return NextResponse.json({ success: true, alerts: generatedAlerts });
  } catch (error: any) {
    console.error('Insider alerts route error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
