# MA Debt — Motion Adrenaline CFO dashboard

A private CFO dashboard for Motion Adrenaline: sales against the goal, cash flow and runway, a 13-week cash forecast, who owes you, debt, and the HubSpot pipeline. It pulls the balance sheet and unpaid invoices from Xero once a day (plus a **Refresh from Xero** button), joins them with your loan terms, and shows everything in the goal-sheet look. One password, no Claude login, and it stays signed in for 90 days.

**Stack:** Next.js on Vercel · Supabase (Postgres) for storage · Xero API (read-only).

---

## Setup (about 30–60 minutes)

### 1. Put the code on GitHub
1. On github.com, create a new **private** repo in `kw-motionad`, named something like `ma-cfo-dashboard`.
2. Upload the contents of this folder (or `git init`, commit and push). `.env` files are ignored on purpose.

### 2. Supabase: create the tables
1. Use a new Supabase project (recommended, to keep finance data separate) or your existing one. Tables are prefixed `cfo_` so they won't collide.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, and run it.
3. Paste all of `supabase/seed.sql` and run it. This loads your 17 accounts from the loan sheet (12/22/26).
4. From **Project Settings → API**, copy the **Project URL** and the **service_role / secret** key for step 4.

> Row Level Security is on with no policies, so the public "anon" key can't read anything. Only the server, using the secret key, can.

### 3. Vercel: import the repo
1. In Vercel, **Add New → Project**, import the repo, and deploy. The first deploy will show errors until the settings below are added. That's expected.
2. Note your app address, e.g. `https://ma-cfo-dashboard.vercel.app`.

### 4. Xero: create the API app
1. Go to **developer.xero.com → My Apps → New app**.
2. Choose **Web app**. Name: `MA Debt`. Company URL: `https://motionadrenaline.com`.
3. **Redirect URI:** `https://YOUR-APP.vercel.app/api/xero/callback` (your Vercel address from step 3).
4. Create the app. Under **Configuration**, copy the **Client ID** and generate a **Client secret**.

The app only asks Xero for read-only access: `accounting.reports.balancesheet.read` and `accounting.invoices.read` (plus `offline_access` so it can stay connected).

### 5. Vercel: add the settings
In Vercel → your project → **Settings → Environment Variables**, add each of these (see `.env.example`):

| Name | Value |
|---|---|
| `APP_PASSWORD` | The password you'll type to view the dashboard. Make it long. |
| `SESSION_SECRET` | A long random string (e.g. from a password manager, 40+ characters). |
| `SUPABASE_URL` | From step 2. |
| `SUPABASE_SERVICE_ROLE_KEY` | From step 2. Secret. |
| `XERO_CLIENT_ID` | From step 4. |
| `XERO_CLIENT_SECRET` | From step 4. Secret. |
| `XERO_REDIRECT_URI` | `https://YOUR-APP.vercel.app/api/xero/callback`. Must match Xero exactly. |
| `CRON_SECRET` | Another long random string. Vercel uses it to call the daily sync. |
| `HUBSPOT_TOKEN` | Optional. HubSpot private app token with `crm.objects.deals.read` only. |

Then **Deployments → ⋯ → Redeploy** so the settings take effect.

### 6. Sign in and connect Xero
1. Open your Vercel address and sign in with `APP_PASSWORD`.
2. Click **Connect Xero** in the banner, sign in to Xero, and approve access for **Motion Adrenaline**.
3. You'll land back on the dashboard with the first sync done.

### 7. Add it to Wavebox
Add the Vercel address as a custom app in Wavebox, use `MA Debt Icon 512.png` as the icon, and sign in once. The login lasts 90 days.

---

## Tabs
- **Overview** — cash, runway, revenue vs. goal pace, debt; who owes you, lowest cash in the next 13 weeks, what's needed per month, weighted pipeline.
- **Sales** — revenue vs. the $2M plan (monthly, cumulative with goal and stretch pace, or profit), revenue by customer (bars or donut) with the flagship-concentration check, ongoing vs. project mix, and whether the pipeline covers the rest of the goal.
- **Cash** — cash in and out by month (in vs. out, net, or balance), runway from the last three complete months, a 13-week forecast (balance or in & out, with a week-by-week table), unpaid invoices by age and by customer, and bills to pay.
- **Debt** — the loan list, balances, interest and Xero's liabilities.
- **Pipeline** — HubSpot deals by stage (weighted or total), by expected close month, and the top deals.
- **Edit** — goals, recurring costs (they drive the forecast and runway), customer types, and loans.

Each part of the sync loads on its own. If one fails, the rest still update, and a yellow note at the top says which part and why.

## After updating to the Sales / Cash / Pipeline version
1. **Database:** run `supabase/migrations/003_sales_cash.sql` once in the Supabase SQL Editor (new setups get it from `schema.sql`).
2. **Xero:** the app now also reads the Profit & Loss and Bank Summary reports (`accounting.reports.profitandloss.read`, `accounting.reports.banksummary.read`). Click **Connect Xero** (or **Reconnect Xero** in the yellow note) once to approve them.
3. **HubSpot (optional):** create a private app with only the `crm.objects.deals.read` scope, add its token to Vercel as `HUBSPOT_TOKEN`, and redeploy. The Pipeline tab explains the steps. Qwilr proposals show up if Qwilr is connected to HubSpot.
4. **Recurring costs:** add payroll, rent and software on the Edit page so the 13-week forecast is complete.

## How the numbers are worked out
- **Revenue** is Xero's monthly Profit & Loss income (accrual). **By customer** uses this year's invoices before tax, so it can differ slightly from P&L (credit notes aren't subtracted).
- **Pace** is the goal spread evenly over the year: where revenue should be by today.
- **Runway** = cash ÷ average monthly net outflow over the last three complete months. If cash rose on average, it shows "Growing" (or "Break-even" when in and out are within 5%).
- **13-week forecast** starts at today's cash; invoices land on their due date (overdue ones in week 2), bills on their due date (overdue in week 1), recurring costs on schedule, loan payments on the 1st.
- **Pipeline** weights each open deal by its HubSpot stage probability.

## How it stays current
- **Daily sync:** Vercel runs `/api/sync` every day at 11:00 UTC (6 or 7 AM Eastern). Change the time in `vercel.json`. On Vercel's free Hobby plan, scheduled jobs run at most once a day. For hourly syncs, move to Pro and change the schedule to `0 * * * *`.
- **Refresh from Xero** button: pulls fresh numbers on demand.
- **Xero connection:** each sync renews the Xero sign-in. If the app goes unused for about 60 days, Xero drops the connection, and you click **Connect Xero** again.

## Updating loan terms
Click **Edit loans** on the dashboard (section 06, or the footer). From there you can:
- change any account's APR, monthly payment, balance, maturity, category or notes
- add a new loan, line of credit or card
- **Mark paid off** (sets the balance to $0 and moves it to the paid-off list) or **Hide from dashboard** (and show it again later)
- link an account's balance to Xero by picking its Xero account from a list

Every change is recorded in **Change history** with the old and new value and the time. Interest, average APR and totals recalculate from these numbers the moment you save.

APR accepts `7.75`, `7.75%` or `~10%` for an approximate rate. Dollar amounts accept `$1,234.56` or `1234.56`.

**When a balance follows Xero:** once an account is linked, its balance comes from the latest Xero sync. The manual balance is kept only as a fallback in case the Xero account is renamed or removed (the dashboard flags that). APR, payment and notes always stay manual, since Xero doesn't track them.

**If you set up the database before the Edit loans page existed,** run `supabase/migrations/002_loan_changes.sql` once in the Supabase SQL Editor to add the change-history table. New setups get it from `schema.sql`.

You can still edit `cfo_loans` directly in Supabase → Table Editor. Changes made there won't appear in the change history.

## Moving to QuickBooks (February)
All accounting calls live in `lib/xero.ts`, and the parsing is in `lib/xero-parse.ts`. The dashboard only reads the snapshot shape (`Snapshot` in `lib/xero-parse.ts`). A QuickBooks version adds `lib/quickbooks.ts` that returns the same shape from the QuickBooks Balance Sheet report and open invoices, plus its own connect/callback routes. The page, tables and loan terms don't change.

## Local development
```
cp .env.example .env.local   # fill in values; use http://localhost:3000/api/xero/callback as a second redirect URI in Xero
npm install
npm run dev
npm test                     # parsing and math tests
```
Note: the login cookie is `secure`, so on plain `http://localhost` some browsers won't keep you signed in. Vercel previews are the easiest way to test.

## Security notes
- One shared password, checked server-side, with a signed, httpOnly cookie. Change `SESSION_SECRET` to sign everyone out.
- Pages send `noindex`, so search engines won't list the site.
- All Xero access is read-only. Tokens live only in Supabase, readable only with the service key.
- Want per-person logins later (you and Tom)? The natural upgrade is Supabase Auth with Google sign-in, limited to allowed emails.
