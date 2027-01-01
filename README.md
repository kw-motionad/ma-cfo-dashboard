# MA Debt — Motion Adrenaline CFO dashboard

A private dashboard for Motion Adrenaline's debt and cash position. It pulls the balance sheet and unpaid invoices from Xero once a day (plus a **Refresh from Xero** button), joins them with your loan terms, and shows everything in the goal-sheet look. One password, no Claude login, and it stays signed in for 90 days.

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

Then **Deployments → ⋯ → Redeploy** so the settings take effect.

### 6. Sign in and connect Xero
1. Open your Vercel address and sign in with `APP_PASSWORD`.
2. Click **Connect Xero** in the banner, sign in to Xero, and approve access for **Motion Adrenaline**.
3. You'll land back on the dashboard with the first sync done.

### 7. Add it to Wavebox
Add the Vercel address as a custom app in Wavebox, use `MA Debt Icon 512.png` as the icon, and sign in once. The login lasts 90 days.

---

## How it stays current
- **Daily sync:** Vercel runs `/api/sync` every day at 11:00 UTC (6 or 7 AM Eastern). Change the time in `vercel.json`. On Vercel's free Hobby plan, scheduled jobs run at most once a day. For hourly syncs, move to Pro and change the schedule to `0 * * * *`.
- **Refresh from Xero** button: pulls fresh numbers on demand.
- **Xero connection:** each sync renews the Xero sign-in. If the app goes unused for about 60 days, Xero drops the connection, and you click **Connect Xero** again.

## Updating loan terms
Loan balances, APRs, payments and notes live in Supabase → **Table Editor → `cfo_loans`**. Edit them there, or edit `supabase/seed.sql` and run it again.

**Let Xero drive a balance:** section **07 / Liabilities in Xero** on the dashboard lists every Xero liability account. Copy an account's exact name into that loan's `xero_account` column. From then on, that loan's balance comes from Xero. If the name doesn't match, the dashboard says so under the account and falls back to the manual balance.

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
