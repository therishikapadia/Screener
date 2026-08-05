const fs = require('fs');
const path = require('path');
const { neon } = require('@neondatabase/serverless');

// Read .env.local
const envPath = path.join(__dirname, '../../.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const dbUrlLine = envContent.split('\n').find(line => line.startsWith('DATABASE_URL='));
if (!dbUrlLine) {
  console.error('DATABASE_URL not found in .env.local');
  process.exit(1);
}

const databaseUrl = dbUrlLine.replace('DATABASE_URL=', '').replace(/"/g, '').trim();
const sql = neon(databaseUrl);

async function run() {
  try {
    console.log('Running database migrations...');
    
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
    console.log('Created user_alerts table');

    await sql`
      CREATE TABLE IF NOT EXISTS user_fair_values (
        user_id INTEGER NOT NULL,
        ticker VARCHAR(20) NOT NULL,
        fair_value NUMERIC NOT NULL,
        PRIMARY KEY (user_id, ticker)
      )
    `;
    console.log('Created user_fair_values table');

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
    await sql`
      CREATE TABLE IF NOT EXISTS user_email_settings (
        user_id INTEGER PRIMARY KEY,
        email VARCHAR(255) NOT NULL,
        email_alerts_enabled BOOLEAN DEFAULT FALSE,
        target_alerts_enabled BOOLEAN DEFAULT TRUE,
        technical_alerts_enabled BOOLEAN DEFAULT TRUE
      )
    `;
    console.log('Created user_email_settings table');
    
    console.log('Migrations applied successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

run();
