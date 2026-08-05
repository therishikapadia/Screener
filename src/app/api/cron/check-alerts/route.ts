import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import YahooFinanceClass from 'yahoo-finance2';

const yahooFinance = new YahooFinanceClass();

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const runAll = searchParams.get('runAll') === 'true'; // allows manual trigger

    // 1. Get all active alerts
    const activeAlerts = await sql`
      SELECT id, user_id, ticker, target_price, condition 
      FROM user_alerts 
      WHERE triggered = FALSE
    `;

    // 2. Get all tickers currently held in portfolios to run technical checks on
    const portfolioTickersResult = await sql`
      SELECT DISTINCT t.ticker, p.user_id 
      FROM transactions t
      JOIN portfolios p ON t.portfolio_id = p.id
    `;

    // Combine all tickers
    const targetTickers = Array.from(new Set(activeAlerts.map(a => a.ticker)));
    const portfolioTickers = Array.from(new Set(portfolioTickersResult.map(t => t.ticker)));
    const allTickers = Array.from(new Set([...targetTickers, ...portfolioTickers]));

    if (allTickers.length === 0) {
      return NextResponse.json({ success: true, message: 'No tickers to evaluate.' });
    }

    // 3. Fetch quotes for all tickers
    const quotesMap: { [ticker: string]: any } = {};
    await Promise.all(
      allTickers.map(async (ticker) => {
        try {
          const quote: any = await yahooFinance.quote(ticker);
          let summary: any = null;
          try {
            summary = await yahooFinance.quoteSummary(ticker, { modules: ['summaryDetail'] });
          } catch (e) {}

          quotesMap[ticker] = {
            price: quote.regularMarketPrice || 0,
            volume: quote.regularMarketVolume || 0,
            avgVolume10Day: quote.averageVolume10Day || quote.averageDailyVolume3Month || 0,
            fiftyTwoWeekHigh: quote.fiftyTwoWeekHigh || 0,
            fiftyTwoWeekLow: quote.fiftyTwoWeekLow || 0,
            twoHundredDayAverage: quote.twoHundredDayAverage || summary?.summaryDetail?.twoHundredDayAverage || null,
            fiftyDayAverage: quote.fiftyDayAverage || summary?.summaryDetail?.fiftyDayAverage || null,
          };
        } catch (err) {
          console.error(`Failed to fetch quote for alert check of ${ticker}`, err);
        }
      })
    );

    const alertsTriggered: string[] = [];

    // Fetch all user email settings
    let emailSettingsList: any[] = [];
    try {
      emailSettingsList = await sql`
        SELECT user_id, email, email_alerts_enabled, target_alerts_enabled, technical_alerts_enabled
        FROM user_email_settings
      `;
    } catch (e) {
      console.error('Failed to fetch user email settings', e);
    }
    const settingsMap: { [userId: number]: any } = {};
    emailSettingsList.forEach((curr) => {
      settingsMap[curr.user_id] = {
        email: curr.email,
        emailAlertsEnabled: !!curr.email_alerts_enabled,
        targetAlertsEnabled: !!curr.target_alerts_enabled,
        technicalAlertsEnabled: !!curr.technical_alerts_enabled
      };
    });

    // 4. Evaluate target price alerts
    for (const alert of activeAlerts) {
      const quote = quotesMap[alert.ticker];
      if (!quote) continue;

      let triggerHit = false;
      if (alert.condition === 'ABOVE' && quote.price >= alert.target_price) {
        triggerHit = true;
      } else if (alert.condition === 'BELOW' && quote.price <= alert.target_price) {
        triggerHit = true;
      }

      if (triggerHit) {
        // Mark as triggered
        await sql`
          UPDATE user_alerts SET triggered = TRUE WHERE id = ${alert.id}
        `;

        const userSettings = settingsMap[alert.user_id];
        const emailEnabled = userSettings ? (userSettings.emailAlertsEnabled && userSettings.targetAlertsEnabled) : true;
        const recipientEmail = userSettings && userSettings.email ? userSettings.email : 'simulated-inbox@screener.com';

        if (emailEnabled) {
          const subject = `ALERT TRIGGERED: ${alert.ticker} hit target ₹${alert.target_price}`;
          const body = `Recipient: ${recipientEmail}\n\nHello, \n\nYour alert for ${alert.ticker} has been triggered. The stock is currently trading at ₹${quote.price}, which is ${alert.condition.toLowerCase()} your target of ₹${alert.target_price}.\n\nGood luck,\nScreener Dashboard`;

          // Log simulated email
          await sql`
            INSERT INTO sent_emails_log (user_id, ticker, alert_type, subject, body)
            VALUES (${alert.user_id}, ${alert.ticker}, 'TARGET_ALERT', ${subject}, ${body})
          `;
        }

        alertsTriggered.push(`${alert.ticker} target ₹${alert.target_price}`);
      }
    }

    // 5. Evaluate technical alerts for users' portfolio holdings
    for (const hold of portfolioTickersResult) {
      const quote = quotesMap[hold.ticker];
      if (!quote) continue;

      const userSettings = settingsMap[hold.user_id];
      const emailEnabled = userSettings ? (userSettings.emailAlertsEnabled && userSettings.technicalAlertsEnabled) : true;
      const recipientEmail = userSettings && userSettings.email ? userSettings.email : 'simulated-inbox@screener.com';

      if (!emailEnabled) {
        continue; // Skip evaluating/logging technical alerts for this user since they are disabled
      }

      // Ensure we don't spam duplicate technical emails within a brief window (e.g. last 12 hours)
      const recentEmails = await sql`
        SELECT id FROM sent_emails_log 
        WHERE user_id = ${hold.user_id} 
          AND ticker = ${hold.ticker} 
          AND sent_at > NOW() - INTERVAL '12 hours'
      `;

      if (recentEmails.length > 0 && !runAll) {
        continue; // Skip to avoid duplicates
      }

      // Check crossing 200 DMA
      if (quote.twoHundredDayAverage) {
        const diffPercent = Math.abs(quote.price - quote.twoHundredDayAverage) / quote.twoHundredDayAverage;
        if (diffPercent < 0.01) {
          const subject = `TECHNICAL ALERT: ${hold.ticker} crossing 200 DMA`;
          const body = `Recipient: ${recipientEmail}\n\nDear Investor,\n\nYour portfolio stock ${hold.ticker} is trading at ₹${quote.price}, which is crossing / near its 200 Day Moving Average (₹${quote.twoHundredDayAverage.toFixed(2)}).`;
          
          await sql`
            INSERT INTO sent_emails_log (user_id, ticker, alert_type, subject, body)
            VALUES (${hold.user_id}, ${hold.ticker}, 'DMA_200', ${subject}, ${body})
          `;
          alertsTriggered.push(`${hold.ticker} crossing 200 DMA`);
        }
      }

      // Check crossing 50 DMA
      if (quote.fiftyDayAverage) {
        const diffPercent = Math.abs(quote.price - quote.fiftyDayAverage) / quote.fiftyDayAverage;
        if (diffPercent < 0.01) {
          const subject = `TECHNICAL ALERT: ${hold.ticker} crossing 50 DMA`;
          const body = `Recipient: ${recipientEmail}\n\nDear Investor,\n\nYour portfolio stock ${hold.ticker} is trading at ₹${quote.price}, which is crossing / near its 50 Day Moving Average (₹${quote.fiftyDayAverage.toFixed(2)}).`;
          
          await sql`
            INSERT INTO sent_emails_log (user_id, ticker, alert_type, subject, body)
            VALUES (${hold.user_id}, ${hold.ticker}, 'DMA_50', ${subject}, ${body})
          `;
          alertsTriggered.push(`${hold.ticker} crossing 50 DMA`);
        }
      }

      // Volume spike > 3x average
      if (quote.volume > 0 && quote.avgVolume10Day > 0 && quote.volume > 3.0 * quote.avgVolume10Day) {
        const times = (quote.volume / quote.avgVolume10Day).toFixed(1);
        const subject = `VOLUME SPIKE: ${hold.ticker} volume is ${times}x average`;
        const body = `Recipient: ${recipientEmail}\n\n${hold.ticker} is experiencing a massive volume spike today. Current trading volume is ${quote.volume.toLocaleString('en-IN')} shares, which is ${times}x the 10-day average volume (${quote.avgVolume10Day.toLocaleString('en-IN')} shares).`;
        
        await sql`
          INSERT INTO sent_emails_log (user_id, ticker, alert_type, subject, body)
          VALUES (${hold.user_id}, ${hold.ticker}, 'VOLUME_SPIKE', ${subject}, ${body})
        `;
        alertsTriggered.push(`${hold.ticker} volume spike`);
      }

      // 52 Week High
      if (quote.fiftyTwoWeekHigh > 0 && quote.price >= 0.995 * quote.fiftyTwoWeekHigh) {
        const subject = `TECHNICAL ALERT: ${hold.ticker} trading near 52-Week High`;
        const body = `Recipient: ${recipientEmail}\n\n${hold.ticker} has reached ₹${quote.price}, which is near or at its 52-Week High of ₹${quote.fiftyTwoWeekHigh}.`;

        await sql`
          INSERT INTO sent_emails_log (user_id, ticker, alert_type, subject, body)
          VALUES (${hold.user_id}, ${hold.ticker}, 'HIGH_52W', ${subject}, ${body})
        `;
        alertsTriggered.push(`${hold.ticker} 52W High`);
      }

      // 52 Week Low
      if (quote.fiftyTwoWeekLow > 0 && quote.price <= 1.005 * quote.fiftyTwoWeekLow) {
        const subject = `TECHNICAL ALERT: ${hold.ticker} trading near 52-Week Low`;
        const body = `Recipient: ${recipientEmail}\n\n${hold.ticker} is trading at ₹${quote.price}, which is near or at its 52-Week Low of ₹${quote.fiftyTwoWeekLow}.`;

        await sql`
          INSERT INTO sent_emails_log (user_id, ticker, alert_type, subject, body)
          VALUES (${hold.user_id}, ${hold.ticker}, 'LOW_52W', ${subject}, ${body})
        `;
        alertsTriggered.push(`${hold.ticker} 52W Low`);
      }
    }

    return NextResponse.json({
      success: true,
      message: `Checked ${allTickers.length} tickers. Triggers: ${alertsTriggered.length}`,
      triggered: alertsTriggered
    });
  } catch (error: any) {
    console.error('Alert engine error:', error);
    return NextResponse.json({ error: error.message || 'Alert checker failed' }, { status: 500 });
  }
}
