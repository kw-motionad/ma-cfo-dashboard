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
};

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

type XeroInvoice = { AmountDue?: number | string; DueDateString?: string; DueDate?: string };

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
