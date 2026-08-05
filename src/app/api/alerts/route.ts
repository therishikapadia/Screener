import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET ALL ALERTS FOR USER
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const alerts = await sql`
      SELECT id, ticker, target_price, condition, triggered, created_at 
      FROM user_alerts 
      WHERE user_id = ${user.userId}
      ORDER BY ticker ASC, target_price ASC
    `;

    // Fetch sent email logs for local simulation display
    const emailLogs = await sql`
      SELECT id, ticker, alert_type, subject, body, sent_at
      FROM sent_emails_log
      WHERE user_id = ${user.userId}
      ORDER BY sent_at DESC
      LIMIT 50
    `;

    // Fetch custom fair value overrides
    const fairValues = await sql`
      SELECT ticker, fair_value FROM user_fair_values WHERE user_id = ${user.userId}
    `;

    // Fetch user email settings
    const emailSettingsRes = await sql`
      SELECT email, email_alerts_enabled, target_alerts_enabled, technical_alerts_enabled 
      FROM user_email_settings 
      WHERE user_id = ${user.userId}
      LIMIT 1
    `;
    
    const emailSettings = emailSettingsRes.length > 0 ? {
      email: emailSettingsRes[0].email,
      emailAlertsEnabled: !!emailSettingsRes[0].email_alerts_enabled,
      targetAlertsEnabled: !!emailSettingsRes[0].target_alerts_enabled,
      technicalAlertsEnabled: !!emailSettingsRes[0].technical_alerts_enabled,
    } : {
      email: '',
      emailAlertsEnabled: false,
      targetAlertsEnabled: true,
      technicalAlertsEnabled: true,
    };

    return NextResponse.json({ 
      success: true, 
      alerts: alerts.map(a => ({
        id: String(a.id),
        ticker: a.ticker,
        targetPrice: Number(a.target_price),
        condition: a.condition,
        triggered: !!a.triggered,
        createdAt: a.created_at
      })),
      emailLogs,
      fairValues: fairValues.reduce((acc: any, curr) => {
        acc[curr.ticker] = Number(curr.fair_value);
        return acc;
      }, {}),
      emailSettings
    });
  } catch (error: any) {
    console.error('Fetch alerts error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

// CREATE ALERT OR CUSTOM FAIR VALUE
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { type } = body;

    // Handle Email Settings Save
    if (type === 'EMAIL_SETTINGS') {
      const { email, emailAlertsEnabled, targetAlertsEnabled, technicalAlertsEnabled } = body;
      if (!email || !email.includes('@')) {
        return NextResponse.json({ error: 'Valid email address is required' }, { status: 400 });
      }
      await sql`
        INSERT INTO user_email_settings (user_id, email, email_alerts_enabled, target_alerts_enabled, technical_alerts_enabled)
        VALUES (${user.userId}, ${email}, ${emailAlertsEnabled === true || emailAlertsEnabled === 'true'}, ${targetAlertsEnabled === true || targetAlertsEnabled === 'true'}, ${technicalAlertsEnabled === true || technicalAlertsEnabled === 'true'})
        ON CONFLICT (user_id) DO UPDATE SET 
          email = EXCLUDED.email, 
          email_alerts_enabled = EXCLUDED.email_alerts_enabled,
          target_alerts_enabled = EXCLUDED.target_alerts_enabled,
          technical_alerts_enabled = EXCLUDED.technical_alerts_enabled
      `;
      return NextResponse.json({ success: true, message: 'Email settings saved successfully' });
    }

    const { ticker, targetPrice, condition, fairValue } = body;
    const cleanTicker = String(ticker || '').trim().toUpperCase();

    // 1. Handle Custom Fair Value Save
    if (type === 'FAIR_VALUE') {
      if (fairValue === null || isNaN(Number(fairValue))) {
        await sql`
          DELETE FROM user_fair_values 
          WHERE user_id = ${user.userId} AND ticker = ${cleanTicker}
        `;
        return NextResponse.json({ success: true, message: 'Custom fair value reset' });
      }

      await sql`
        INSERT INTO user_fair_values (user_id, ticker, fair_value)
        VALUES (${user.userId}, ${cleanTicker}, ${Number(fairValue)})
        ON CONFLICT (user_id, ticker) DO UPDATE SET fair_value = EXCLUDED.fair_value
      `;
      return NextResponse.json({ success: true, message: 'Fair value saved' });
    }

    // 2. Handle Target Price Alert Save
    if (!cleanTicker || isNaN(Number(targetPrice)) || !condition) {
      return NextResponse.json({ error: 'Missing alert fields' }, { status: 400 });
    }

    await sql`
      INSERT INTO user_alerts (user_id, ticker, target_price, condition)
      VALUES (${user.userId}, ${cleanTicker}, ${Number(targetPrice)}, ${condition})
    `;

    return NextResponse.json({ success: true, message: 'Target alert created successfully' });
  } catch (error: any) {
    console.error('Create alert error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

// DELETE AN ALERT OR TARGET
export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Alert ID is required' }, { status: 400 });
    }

    await sql`
      DELETE FROM user_alerts 
      WHERE user_id = ${user.userId} AND id = ${Number(id)}
    `;

    return NextResponse.json({ success: true, message: 'Alert deleted successfully' });
  } catch (error: any) {
    console.error('Delete alert error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
