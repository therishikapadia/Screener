# Screener - Indian Equity Portfolio & Technical Alerts Dashboard

A high-contrast finance terminal and benchmark toolkit built with **Next.js** and backed by **PostgreSQL (Neon serverless)**. It aggregates real-time quotes, tracks multi-portfolio returns against Nifty 50, evaluates target alerts, calculates custom stock health scores, and retrieves news.

---

## Key Features

1. **Multi-Portfolio Holdings Tracker:** Record buy/sell transaction logs and aggregate unrealized/realized P&L in real-time.
2. **Dynamic Sortable Metrics:** Sort stock listings ascending or descending by ticker, quantity, price, P/B, ROCE, Expected Return, Margin of Safety, and more.
3. **Advanced Alerts Engine:**
   - **Target Price Alerts:** Set target price triggers (`ABOVE` or `BELOW`) per stock.
   - **Technical Alerts:** Automated detection when prices cross their 50/200 Day Moving Averages (DMA), hit 52-week High/Low, or experience heavy volume spikes (>3x average).
   - **Simulated Mailbox Logs:** Live audit panel displaying alert emails sent out by the system.
4. **Custom Scores & Actions:**
   - **Expected Return Score:** Calculates long-term returns prospective score.
   - **Valuation & Action:** Suggests buy/sell directions based on dynamic or custom Fair Value offsets.
5. **Portfolio Health Score:** Overall score (out of 100) combining ROCE quality, valuation margins, sector diversification, and price momentum.
6. **Insider Trading & Bulk Deals:** Live simulated feed of Indian block/bulk deals and promoter transactions.
7. **Aggregated News Feed:** Multi-source news streams combining Yahoo Finance search feeds and live parsed **Economic Times RSS Feeds**.

---

## How it Works: Metrics & Calculations

### 1. Expected Return Score (Quant-Inspired Model)
To prevent scale mismatches and raw percentage distortions, the **Expected Return Score** uses a **weighted normalized model** (0 to 100):

$$\text{Score} = 0.35 \cdot \text{ROCE}_{norm} + 0.25 \cdot \text{ROC}_{norm} + 0.20 \cdot \text{Growth}_{norm} + 0.20 \cdot \text{RS}_{norm} - 0.10 \cdot \text{ValuationPenalty}_{norm}$$

*   **ROCE & ROC Normalization:** Scales metrics assuming $25\%$ ROCE and $22\%$ ROC correspond to $100\%$ score:
    - $\text{ROCE}_{norm} = \min(100, \max(0, \text{ROCE} \times 4))$
    - $\text{ROC}_{norm} = \min(100, \max(0, \text{ROC} \times 4.5))$
*   **Growth Normalization:** YoY revenue or earnings growth:
    - $\text{Growth}_{norm} = \min(100, \max(0, \text{Growth} \times 4))$
*   **Relative Strength Momentum ($RS_{norm}$):** Calculated as the percentage distance of the current price relative to its 50-Day Moving Average (50 DMA):
    - $\text{RS} = \frac{\text{Price} - 50\text{DMA}}{50\text{DMA}} \times 100$
    - $\text{RS}_{norm} = \min(100, \max(0, (\text{RS} + 20) \times 2.5))$ (scales a $-20\%$ to $+20\%$ momentum range to 0–100)
*   **Valuation Penalty ($ValuationPenalty_{norm}$):** Penalizes premium P/B relative to sector:
    - $\text{Penalty} = \text{if } P/B > Industry\ P/B \text{ then } \min\left(100, \left(\frac{P/B}{Industry\ P/B} - 1\right) \times 50\right) \text{ else } 0$

---

### 2. Valuation & Action (Earnings-Multiple Hybrid)
Instead of scaling price by ROCE directly, the valuation model uses a sector P/E and P/B hybrid ratio adjusted for growth:

*   **Valuation Ratio:** Calculated using P/E ratio relative to sector standards (e.g., tech = 35, consumer = 28, health = 25, general = 20):
    - $\text{Valuation Ratio} = \text{if } P/E > 0 \text{ then } \frac{Sector\ P/E}{P/E} \text{ else fallback to } \frac{Industry\ P/B}{P/B}$
    - Bounded between $0.4\text{x}$ and $2.5\text{x}$ to avoid outliers.
*   **Fair Value (FV):** Computes market-based multiple adjusted by growth:
    - $\text{Formula FV} = \text{Current Price} \times \text{Bounded Valuation Ratio} \times \left(1 + \frac{\text{Growth}}{100}\right)$
    *(Custom Fair Value targets override this formula if manually set by the user).*
*   **Margin of Safety (MoS %):**
    - $\text{MoS \%} = \frac{\text{Fair Value} - \text{Current Price}}{\text{Fair Value}} \times 100$
*   **5-Tier Precision Actions:**
    - **MoS > 20%:** `STRONG BUY`
    - **10% to 20%:** `ACCUMULATE`
    - **-10% to 10%:** `HOLD`
    - **-20% to -10%:** `REDUCE`
    - **< -20%:** `STRONG SELL`

---

## Getting Started

1. **Install Dependencies:**
   ```bash
   npm install
   ```
2. **Environment Variables (.env.local):**
   Create a `.env.local` containing:
   ```env
   DATABASE_URL="postgresql://<user>:<password>@<host>/neondb?sslmode=require"
   JWT_SECRET="your-secret-session-key"
   ```
3. **Database Setup:**
   Run migrations to set up target alerts, custom fair values, and email log tables:
   ```bash
   node src/lib/run-migration.js
   ```
4. **Start Development Server:**
   ```bash
   npm run dev
   ```
