// Pure parsing of Xero API answers. No network, no secrets — unit-tested in tests/.

export type BalanceLine = { section: string; name: string; accountId: string | null; amount: number };

export type BalanceTotals = {
  cash: number;
  currentAssets: number;         // bank + other current assets
  totalAssets: number;
  currentLiabilities: number;
  nonCurrentLiabilities: number;
  totalLiabilities: number;
  netAssets: number;
  workingCapital: number;
};

export type Receivables = { total: number; count: number; overdue: number; overdueCount: number };

export type Snapshot = {
  tenantName: string | null;
  reportDate: string;            // as Xero labels it, e.g. "1 January 2027"
  asOf: string;                  // ISO date we asked for
  totals: BalanceTotals;
  lines: BalanceLine[];
  receivables: Receivables;
  // Added with Sales / Cash / Pipeline. Optional so older snapshots still load.
  pnl?: PnlMonth[];
  bank?: BankMonth[];
  arOpen?: OpenItem[];
  billsOpen?: OpenItem[];
  customersYtd?: CustomerRevenue[];
  pipeline?: Pipeline | null;
  warnings?: string[];
};

export type Deal = { name: string; amount: number; probability: number; stage: string; closeDate: string | null };
export type Pipeline = { open: Deal[]; wonYtd: number; wonYtdCount: number; stageOrder: string[] };

/** Parses Xero's number text: "1234.56", "-12.00", "(12.00)", "" → number. */
export function num(v: unknown): number {
  if (v == null) return 0;
  const s = String(v).trim();
  if (!s) return 0;
  const neg = /^\(.*\)$/.test(s);
  const n = parseFloat(s.replace(/[(),\s$]/g, ''));
  if (Number.isNaN(n)) return 0;
  return neg ? -n : n;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

type XeroCell = { Value?: string; Attributes?: { Id?: string; Value?: string }[] };
type XeroRow = { RowType?: string; Title?: string; Cells?: XeroCell[]; Rows?: XeroRow[] };

/** Reads Xero's Reports/BalanceSheet JSON into account lines and the totals the dashboard uses. */
export function parseBalanceSheet(json: unknown): { reportDate: string; lines: BalanceLine[]; totals: BalanceTotals } {
  const report = (json as { Reports?: { ReportDate?: string; Rows?: XeroRow[] }[] })?.Reports?.[0];
  if (!report || !Array.isArray(report.Rows)) throw new Error('Xero returned no balance sheet.');

  const lines: BalanceLine[] = [];
  const sums = new Map<string, number>();

  for (const section of report.Rows) {
    if (section.RowType !== 'Section') continue;
    const title = (section.Title || '').trim();
    for (const row of section.Rows || []) {
      const cells = row.Cells || [];
      if (row.RowType === 'Row') {
        const name = (cells[0]?.Value || '').trim();
        if (!name) continue;
        const accountId = cells[0]?.Attributes?.find((a) => a.Id === 'account')?.Value ?? null;
        lines.push({ section: title, name, accountId, amount: r2(num(cells[1]?.Value)) });
      } else if (row.RowType === 'SummaryRow') {
        const label = (cells[0]?.Value || '').trim().toLowerCase();
        if (label) sums.set(label, r2(num(cells[1]?.Value)));
      }
    }
  }

  const get = (...labels: string[]) => {
    for (const l of labels) { const v = sums.get(l.toLowerCase()); if (v != null) return v; }
    return null;
  };
  const sumSection = (re: RegExp) => r2(lines.filter((l) => re.test(l.section)).reduce((a, l) => a + l.amount, 0));

  const cash = get('Total Bank') ?? sumSection(/^bank$/i);
  const otherCurrent = get('Total Current Assets') ?? sumSection(/^current assets$/i);
  const currentLiabilities = get('Total Current Liabilities') ?? sumSection(/^current liabilities$/i);
  const nonCurrentLiabilities = get('Total Non-Current Liabilities', 'Total Non-current Liabilities', 'Total Long Term Liabilities')
    ?? sumSection(/^(non-current|long term) liabilities$/i);
  const totalLiabilities = get('Total Liabilities') ?? r2(currentLiabilities + nonCurrentLiabilities);
  const totalAssets = get('Total Assets') ?? sumSection(/assets|bank/i);
  const netAssets = get('Net Assets') ?? r2(totalAssets - totalLiabilities);
  const currentAssets = r2(cash + otherCurrent);

  return {
    reportDate: (report.ReportDate || '').trim(),
    lines,
    totals: {
      cash, currentAssets, totalAssets, currentLiabilities, nonCurrentLiabilities, totalLiabilities, netAssets,
      workingCapital: r2(currentAssets - currentLiabilities)
    }
  };
}

type XeroInvoice = { AmountDue?: number | string; DueDateString?: string; DueDate?: string; Contact?: { Name?: string } };

/** Adds up unpaid customer invoices (ACCREC, AUTHORISED) and the part past due as of `today` (YYYY-MM-DD). */
export function summarizeReceivables(invoices: XeroInvoice[], today: string): Receivables {
  let total = 0, overdue = 0, count = 0, overdueCount = 0;
  for (const inv of invoices) {
    const due = num(inv.AmountDue);
    if (due <= 0) continue;
    total += due; count++;
    const d = dueDate(inv);
    if (d && d < today) { overdue += due; overdueCount++; }
  }
  return { total: r2(total), count, overdue: r2(overdue), overdueCount };
}

function dueDate(inv: XeroInvoice): string | null {
  if (inv.DueDateString) return inv.DueDateString.slice(0, 10);
  const m = /\/Date\((\d+)/.exec(inv.DueDate || '');
  return m ? new Date(Number(m[1])).toISOString().slice(0, 10) : null;
}

// ───────────────────────── Added for Sales and Cash ─────────────────────────

export type PnlMonth = { label: string; start: string; revenue: number; cogs: number; grossProfit: number; opex: number; netProfit: number };
export type BankMonth = { label: string; start: string; opening: number; received: number; spent: number; closing: number };
export type OpenItem = { name: string; due: string | null; amount: number };
export type CustomerRevenue = { name: string; revenue: number };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** First day of the month `back` months before the month of `isoDate`, as YYYY-MM-DD. */
export function monthStart(isoDate: string, back = 0): string {
  const [y, m] = isoDate.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 - back, 1));
  return d.toISOString().slice(0, 10);
}
export function monthEnd(start: string): string {
  const [y, m] = start.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
export function monthLabel(start: string): string {
  const [y, m] = start.split('-').map(Number);
  return `${MONTHS[m - 1]} ${String(y).slice(2)}`;
}

/**
 * Reads Xero's ProfitAndLoss report run for the latest month with periods=N&timeframe=MONTH.
 * Xero lists the latest period first; `latestStart` is the first day of that latest month.
 * Returns months oldest → newest.
 */
export function parsePnlMonthly(json: unknown, latestStart: string): PnlMonth[] {
  const report = (json as { Reports?: { Rows?: XeroRow[] }[] })?.Reports?.[0];
  if (!report || !Array.isArray(report.Rows)) throw new Error('Xero returned no profit and loss report.');
  const header = report.Rows.find((r) => r.RowType === 'Header');
  const periods = Math.max(0, (header?.Cells?.length ?? 1) - 1);
  if (!periods) throw new Error('The profit and loss report had no months.');

  const byLabel = new Map<string, number[]>();
  const incomeRows: number[][] = [];
  for (const section of report.Rows) {
    if (section.RowType !== 'Section') continue;
    const title = (section.Title || '').trim().toLowerCase();
    for (const row of section.Rows || []) {
      const cells = row.Cells || [];
      const label = (cells[0]?.Value || '').trim().toLowerCase();
      const vals = Array.from({ length: periods }, (_, i) => r2(num(cells[i + 1]?.Value)));
      if (row.RowType === 'SummaryRow' || (row.RowType === 'Row' && !title)) {
        if (label) byLabel.set(label, vals);
      } else if (row.RowType === 'Row' && /income|revenue|sales/.test(title) && !/other/.test(title)) {
        incomeRows.push(vals);
      }
    }
  }
  const pick = (...labels: string[]) => { for (const l of labels) { const v = byLabel.get(l); if (v) return v; } return null; };
  const zeros = Array(periods).fill(0);
  const revenue = pick('total income', 'total trading income', 'total revenue', 'total operating revenue', 'total sales')
    ?? zeros.map((_, i) => r2(incomeRows.reduce((a, r) => a + r[i], 0)));
  const cogs = pick('total cost of sales', 'total direct costs', 'total cost of goods sold') ?? zeros;
  const gross = pick('gross profit') ?? revenue.map((v, i) => r2(v - cogs[i]));
  const opex = pick('total operating expenses', 'total expenses', 'total overheads') ?? zeros;
  const net = pick('net profit', 'net income', 'net profit (loss)') ?? gross.map((v, i) => r2(v - opex[i]));

  const out: PnlMonth[] = [];
  for (let i = periods - 1; i >= 0; i--) {
    const start = monthStart(latestStart, i);
    out.push({ label: monthLabel(start), start, revenue: revenue[i], cogs: cogs[i], grossProfit: gross[i], opex: opex[i], netProfit: net[i] });
  }
  return out;
}

/** Reads Xero's BankSummary report for one period: the Total row's opening, received, spent and closing. */
export function parseBankSummary(json: unknown): { opening: number; received: number; spent: number; closing: number } {
  const report = (json as { Reports?: { Rows?: XeroRow[] }[] })?.Reports?.[0];
  if (!report || !Array.isArray(report.Rows)) throw new Error('Xero returned no bank summary.');
  const header = (report.Rows.find((r) => r.RowType === 'Header')?.Cells || []).map((c) => (c.Value || '').toLowerCase());
  const col = (re: RegExp, fallback: number) => { const i = header.findIndex((h) => re.test(h)); return i > 0 ? i : fallback; };
  const io = col(/opening/, 1), ir = col(/received/, 2), is = col(/spent/, 3), ic = col(/closing/, 4);
  let total: XeroCell[] | null = null;
  const accounts: XeroCell[][] = [];
  for (const section of report.Rows) {
    for (const row of section.Rows || []) {
      if (row.RowType === 'SummaryRow') total = row.Cells || null;
      else if (row.RowType === 'Row') accounts.push(row.Cells || []);
    }
  }
  const sumCol = (i: number) => r2(accounts.reduce((a, c) => a + num(c[i]?.Value), 0));
  const get = (i: number) => (total ? r2(num(total[i]?.Value)) : sumCol(i));
  return { opening: get(io), received: get(ir), spent: get(is), closing: get(ic) };
}

type XeroDoc = { AmountDue?: number | string; Total?: number | string; SubTotal?: number | string; DueDateString?: string; DueDate?: string; Contact?: { Name?: string } };

/** Open invoices or bills as simple items: who, when due, how much is still owed. */
export function openItems(docs: XeroDoc[]): OpenItem[] {
  return docs
    .map((d) => ({ name: (d.Contact?.Name || 'Unknown').trim(), due: dueDate(d), amount: r2(num(d.AmountDue)) }))
    .filter((i) => i.amount > 0);
}

/** Revenue (before tax) by customer from the year's invoices, largest first. */
export function revenueByCustomer(docs: XeroDoc[]): CustomerRevenue[] {
  const m = new Map<string, number>();
  for (const d of docs) {
    const name = (d.Contact?.Name || 'Unknown').trim();
    const v = num(d.SubTotal ?? d.Total);
    m.set(name, (m.get(name) || 0) + v);
  }
  return Array.from(m, ([name, revenue]) => ({ name, revenue: r2(revenue) }))
    .filter((c) => c.revenue !== 0)
    .sort((a, b) => b.revenue - a.revenue);
}
