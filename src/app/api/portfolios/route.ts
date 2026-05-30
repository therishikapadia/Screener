import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET ALL PORTFOLIOS AND NESTED TRANSACTIONS
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch user portfolios
    const portfolios = await sql`
      SELECT id, name FROM portfolios WHERE user_id = ${user.userId}
    `;

    if (portfolios.length === 0) {
      return NextResponse.json({ success: true, portfolios: {} });
    }

    const portfolioIds = portfolios.map((p) => p.id);

    // Fetch all transactions for these portfolios
    const transactions = await sql`
      SELECT id, portfolio_id, ticker, type, quantity, price, date 
      FROM transactions 
      WHERE portfolio_id = ANY(${portfolioIds})
      ORDER BY date ASC, id ASC
    `;

    // Format output to match existing frontend state shape
    const formattedPortfolios: { [key: string]: any[] } = {};
    
    // Initialize empty arrays for all portfolios
    portfolios.forEach((p) => {
      formattedPortfolios[p.name] = [];
    });

    // Populate transactions
    transactions.forEach((t) => {
      const port = portfolios.find((p) => p.id === t.portfolio_id);
      if (port) {
        formattedPortfolios[port.name].push({
          id: String(t.id),
          ticker: t.ticker,
          type: t.type,
          quantity: Number(t.quantity),
          price: Number(t.price),
          date: t.date,
        });
      }
    });

    return NextResponse.json({ success: true, portfolios: formattedPortfolios });
  } catch (error: any) {
    console.error('Fetch portfolios error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error fetching portfolios' },
      { status: 500 }
    );
  }
}

// CREATE SINGLE OR BULK SYNC PORTFOLIOS/TRANSACTIONS
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { name, bulk } = body;

    // Handle Bulk Portfolios Import (Sync from localStorage)
    if (bulk && typeof bulk === 'object') {
      // Begin manual transaction/sequential inserts
      for (const [portName, transList] of Object.entries(bulk)) {
        if (!portName || !Array.isArray(transList)) continue;

        // 1. Insert portfolio (ignore if exists)
        const portResult = await sql`
          INSERT INTO portfolios (user_id, name)
          VALUES (${user.userId}, ${portName})
          ON CONFLICT (user_id, name) DO UPDATE SET name = EXCLUDED.name
          RETURNING id
        `;
        const portId = portResult[0].id;

        // 2. Insert transactions
        for (const t of transList) {
          await sql`
            INSERT INTO transactions (portfolio_id, ticker, type, quantity, price, date)
            VALUES (${portId}, ${t.ticker}, ${t.type}, ${t.quantity}, ${t.price}, ${t.date})
          `;
        }
      }

      return NextResponse.json({ success: true, message: 'Bulk portfolios synchronized successfully' });
    }

    // Handle Single Portfolio Creation
    if (!name || String(name).trim() === '') {
      return NextResponse.json({ error: 'Portfolio name is required' }, { status: 400 });
    }

    const cleanName = String(name).trim();

    // Check if exists
    const existing = await sql`
      SELECT id FROM portfolios WHERE user_id = ${user.userId} AND name = ${cleanName} LIMIT 1
    `;

    if (existing.length > 0) {
      return NextResponse.json({ error: 'Portfolio already exists' }, { status: 400 });
    }

    const result = await sql`
      INSERT INTO portfolios (user_id, name)
      VALUES (${user.userId}, ${cleanName})
      RETURNING id, name
    `;

    return NextResponse.json({ success: true, portfolio: result[0] });
  } catch (error: any) {
    console.error('Create portfolio error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error creating portfolio' },
      { status: 500 }
    );
  }
}

// DELETE A PORTFOLIO BY NAME
export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const name = searchParams.get('name');

    if (!name) {
      return NextResponse.json({ error: 'Portfolio name is required' }, { status: 400 });
    }

    const result = await sql`
      DELETE FROM portfolios 
      WHERE user_id = ${user.userId} AND name = ${name}
      RETURNING id
    `;

    if (result.length === 0) {
      return NextResponse.json({ error: 'Portfolio not found' }, { status: 44 });
    }

    return NextResponse.json({ success: true, message: `Portfolio ${name} deleted successfully` });
  } catch (error: any) {
    console.error('Delete portfolio error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error deleting portfolio' },
      { status: 500 }
    );
  }
}
