import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // 1. Create user_alerts table
    await sql`
      CREATE TABLE IF NOT EXISTS user_alerts (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        ticker VARCHAR(20) NOT NULL,
        target_price NUMERIC NOT NULL,
        condition VARCHAR(10) NOT NULL CHECK (condition IN ('ABOVE', 'BELOW')),
        triggered BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;

    // 2. Create user_fair_values table
    await sql`
      CREATE TABLE IF NOT EXISTS user_fair_values (
        user_id INTEGER NOT NULL,
        ticker VARCHAR(20) NOT NULL,
        fair_value NUMERIC NOT NULL,
        PRIMARY KEY (user_id, ticker)
      )
    `;

    // 3. Create sent_emails_log table for local simulation and audit
    await sql`
      CREATE TABLE IF NOT EXISTS sent_emails_log (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        ticker VARCHAR(20) NOT NULL,
        alert_type VARCHAR(50) NOT NULL,
        subject VARCHAR(255) NOT NULL,
        body TEXT NOT NULL,
        sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;

    // 4. Create user_email_settings table
    await sql`
      CREATE TABLE IF NOT EXISTS user_email_settings (
        user_id INTEGER PRIMARY KEY,
        email VARCHAR(255) NOT NULL,
        email_alerts_enabled BOOLEAN DEFAULT FALSE,
        target_alerts_enabled BOOLEAN DEFAULT TRUE,
        technical_alerts_enabled BOOLEAN DEFAULT TRUE
      )
    `;

    // 5. Create user_watchlist table (also created lazily by /api/watchlist)
    await sql`
      CREATE TABLE IF NOT EXISTS user_watchlist (
        user_id INTEGER NOT NULL,
        ticker VARCHAR(20) NOT NULL,
        added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, ticker)
      )
    `;

    return NextResponse.json({ success: true, message: 'Migrations applied successfully' });
  } catch (error: any) {
    console.error('Migration error:', error);
    return NextResponse.json({ error: error.message || 'Migration failed' }, { status: 500 });
  }
}
