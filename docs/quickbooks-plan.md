# QuickBooks Online connection — plan for the February cutover

Goal: the dashboard keeps updating through the move from Xero to QuickBooks Online (QBO), with no month of missing numbers.

## How it will work
- One "books" layer in the code (`lib/books.ts`) with two sources behind it: the existing Xero sync and a new QuickBooks sync. Both fill the same snapshot the pages already read, so Overview, Sales, Cash and Debt don't change.
- A setting in Vercel, `BOOKS_PROVIDER` (`xero` or `quickbooks`), picks the live source. During February both can run so the numbers can be compared side by side before switching.
- Sign-in to QuickBooks works like Xero: an Intuit developer app, a "Connect QuickBooks" button, read-only accounting access, tokens stored in Supabase, hourly sync.

## What maps across
| Dashboard needs | Xero today | QuickBooks source |
|---|---|---|
| Revenue by month, P&L | P&L report | Profit and Loss report |
| Owed to you, aging | Aged receivables | A/R Aging report + open invoices |
| Bills due | Open bills | Open bills |
| Cash balance | Bank summary | Bank-type account balances |
| Biggest customers | Invoices by contact | Sales by Customer report |
| Project billed-so-far | — (typed in) | Invoices linked to the QuickBooks project/job, if projects are set up there |

## Steps
1. Create the Intuit developer app (Kirk signs in; read-only accounting scope) and add the callback `https://ma-cfo.vercel.app/api/quickbooks/callback`.
2. Build the QuickBooks sync and the `BOOKS_PROVIDER` switch. Keep Xero as the live source.
3. After QuickBooks has the converted data, connect it and compare the two snapshots for the same month.
4. Flip `BOOKS_PROVIDER` to `quickbooks`, redeploy, then disconnect Xero.
5. Optional: fill "Billed so far" on the Projects tab automatically from QuickBooks.

## Decisions needed
- Cutover date, and which QuickBooks plan (Plus/Advanced are needed for classes; projects need Plus or higher).
- With Tom: how jobs/projects and classes will be set up in QuickBooks, so the dashboard can match projects to invoices.
- Data conversion: QuickBooks' partner Dataswitcher moves contacts and transactions but not Xero Projects, budgets or attachments; Xero tracking categories become QuickBooks Locations.
