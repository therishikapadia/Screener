import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// ADD TRANSACTION TO PORTFOLIO
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { portfolioName, ticker, type, quantity, price, date } = await request.json();

    if (!portfolioName || !ticker || !type || !quantity || !price || !date) {
      return NextResponse.json({ error: 'All transaction fields are required' }, { status: 400 });
    }

    // Find the portfolio ID owned by this user
    const portfolios = await sql`
      SELECT id FROM portfolios WHERE user_id = ${user.userId} AND name = ${portfolioName} LIMIT 1
    `;

    if (portfolios.length === 0) {
      return NextResponse.json({ error: 'Portfolio not found' }, { status: 404 });
    }

    const portfolioId = portfolios[0].id;

    // Insert transaction
    const result = await sql`
      INSERT INTO transactions (portfolio_id, ticker, type, quantity, price, date)
      VALUES (${portfolioId}, ${ticker}, ${type}, ${quantity}, ${price}, ${date})
      RETURNING id, ticker, type, quantity, price, date
    `;

    return NextResponse.json({ success: true, transaction: result[0] });
  } catch (error: any) {
    console.error('Add transaction error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error adding transaction' },
      { status: 500 }
    );
  }
}

// SECURELY DELETE TRANSACTION
export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Transaction ID is required' }, { status: 400 });
    }

    const transId = Number(id);

    // Delete if owned by user
    const result = await sql`
      DELETE FROM transactions 
      WHERE id = ${transId} AND portfolio_id IN (
        SELECT id FROM portfolios WHERE user_id = ${user.userId}
      )
      RETURNING id
    `;

    if (result.length === 0) {
      return NextResponse.json({ error: 'Transaction not found or unauthorized' }, { status: 404 });
    }

    return NextResponse.json({ success: true, id: result[0].id });
  } catch (error: any) {
    console.error('Delete transaction error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error deleting transaction' },
      { status: 500 }
    );
  }
}
