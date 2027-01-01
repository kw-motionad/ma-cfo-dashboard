// Pure finance math for Sales, Cash and Pipeline. No database, no network — unit-tested in tests/.
import type { BankMonth, CustomerRevenue, OpenItem, Pipeline, PnlMonth } from './xero-parse.ts';

export type Settings = {
  revenueGoal: number;          // e.g. 2,000,000
  stretchGoal: number;          // e.g. 3,000,000
  flagshipName: string;         // e.g. "John Deere"
  flagshipTargetShare: number;  // percent, e.g. 39
  ongoingTargetShare: number;   // percent, e.g. 65
  minCash: number;              // warn when the forecast dips below this
};
export const DEFAULT_SETTINGS: Settings = {
  revenueGoal: 2000000, stretchGoal: 3000000, flagshipName: 'John Deere', flagshipTargetShare: 39, ongoingTargetShare: 65, minCash: 50000
};

export type Cadence = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annual';
export type Recurring = { name: string; amount: number; cadence: Cadence; day_of_month: number | null; next_date: string | null; active: boolean };
export type LoanPayment = { account: string; payment: number | null; balance: number; active: boolean };

const r2 = (x: number) => Math.round(x * 100) / 100;
const DAY = 864e5;
const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (t: Date) => t.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => iso(new Date(d(s).getTime() + n * DAY));
const daysBetween = (a: string, b: string) => Math.round((d(b).getTime() - d(a).getTime()) / DAY);

// ─────────────────────────────── Sales ───────────────────────────────

export type SalesModel = {
  year: string;
  ytd: number;
  pace: number;                  // where revenue should be today to hit the goal evenly
  gap: number;                   // ytd − pace (positive = ahead)
  monthlyTarget: number;
  needPerMonth: number;          // per month for the rest of the year to hit the goal
  trailing12: number;
  months: (PnlMonth & { target: number })[];
  cumulative: { label: string; actual: number | null; pace: number }[];
  customers: (CustomerRevenue & { share: number; type: 'ongoing' | 'project' })[];
  customerTotal: number;
  flagship: { name: string; revenue: number; share: number; target: number; over: boolean } | null;
  ongoingShare: number | null;
  pipelineThisYear: number | null;   // weighted open deals expected to close this year
};

export function salesModel(
  pnl: PnlMonth[] | undefined, customers: CustomerRevenue[] | undefined, settings: Settings,
  customerTypes: Record<string, 'ongoing' | 'project'>, today: string, pipeline?: Pipeline | null
): SalesModel {
  const year = today.slice(0, 4);
  const months = (pnl || []).map((m) => ({ ...m, target: r2(settings.revenueGoal / 12) }));
  const ytd = r2(months.filter((m) => m.start.startsWith(year)).reduce((a, m) => a + m.revenue, 0));
  const jan1 = `${year}-01-01`;
  const daysInYear = daysBetween(jan1, `${Number(year) + 1}-01-01`);
  const frac = Math.min(1, (daysBetween(jan1, today) + 1) / daysInYear);
  const pace = r2(settings.revenueGoal * frac);
  const monthIdx = Number(today.slice(5, 7)) - 1;
  const monthsLeft = 12 - monthIdx;

  const cumulative: SalesModel['cumulative'] = [];
  let run = 0;
  for (let i = 0; i < 12; i++) {
    const start = `${year}-${String(i + 1).padStart(2, '0')}-01`;
    const m = months.find((x) => x.start === start);
    if (m && i <= monthIdx) run += m.revenue;
    cumulative.push({ label: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i], actual: i <= monthIdx ? r2(run) : null, pace: r2((settings.revenueGoal / 12) * (i + 1)) });
  }

  const flagKey = settings.flagshipName.trim().toLowerCase();
  const typeOf = (name: string): 'ongoing' | 'project' =>
    customerTypes[name] ?? (flagKey && name.toLowerCase().includes(flagKey) ? 'ongoing' : 'project');
  const list = (customers || []).filter((c) => c.revenue > 0);
  const customerTotal = r2(list.reduce((a, c) => a + c.revenue, 0));
  const withShare = list.map((c) => ({ ...c, share: customerTotal ? Math.round((c.revenue / customerTotal) * 1000) / 10 : 0, type: typeOf(c.name) }));
  const flagRows = flagKey ? withShare.filter((c) => c.name.toLowerCase().includes(flagKey)) : [];
  const flagRev = r2(flagRows.reduce((a, c) => a + c.revenue, 0));
  const flagShare = customerTotal ? Math.round((flagRev / customerTotal) * 1000) / 10 : 0;
  const ongoing = withShare.filter((c) => c.type === 'ongoing').reduce((a, c) => a + c.revenue, 0);

  const pipelineThisYear = pipeline
    ? r2(pipeline.open.filter((x) => !x.closeDate || x.closeDate.startsWith(year)).reduce((a, x) => a + x.amount * x.probability, 0))
    : null;

  return {
    year, ytd, pace, gap: r2(ytd - pace), monthlyTarget: r2(settings.revenueGoal / 12),
    needPerMonth: r2(Math.max(0, settings.revenueGoal - ytd) / monthsLeft),
    trailing12: r2(months.reduce((a, m) => a + m.revenue, 0)),
    months, cumulative, customers: withShare, customerTotal,
    flagship: flagKey && customerTotal ? { name: settings.flagshipName, revenue: flagRev, share: flagShare, target: settings.flagshipTargetShare, over: flagShare > settings.flagshipTargetShare + 5 } : null,
    ongoingShare: customerTotal ? Math.round((ongoing / customerTotal) * 1000) / 10 : null,
    pipelineThisYear
  };
}

// ─────────────────────────────── Cash ───────────────────────────────

export type CashModel = {
  cash: number;
  months: (BankMonth & { net: number })[];
  avgIn: number; avgOut: number; avgNet: number;   // last 3 complete months
  runwayMonths: number | null;   // at current net burn; null when cash is growing
  coverageMonths: number | null; // months of average spending covered by cash on hand
  monthlyFixed: number;          // recurring costs + loan payments, per month
};

const PER_MONTH: Record<Cadence, number> = { weekly: 52 / 12, biweekly: 26 / 12, monthly: 1, quarterly: 1 / 3, annual: 1 / 12 };

export function cashModel(cash: number, bank: BankMonth[] | undefined, recurring: Recurring[], loans: LoanPayment[], today: string): CashModel {
  const months = (bank || []).map((m) => ({ ...m, net: r2(m.received - m.spent) }));
  const thisMonth = today.slice(0, 7);
  const complete = months.filter((m) => !m.start.startsWith(thisMonth)).slice(-3);
  const avg = (f: (m: (typeof months)[number]) => number) => (complete.length ? r2(complete.reduce((a, m) => a + f(m), 0) / complete.length) : 0);
  const avgIn = avg((m) => m.received), avgOut = avg((m) => m.spent), avgNet = r2(avgIn - avgOut);
  const monthlyFixed = r2(
    recurring.filter((r) => r.active).reduce((a, r) => a + r.amount * PER_MONTH[r.cadence], 0) +
    loans.filter((l) => l.active && l.balance > 0).reduce((a, l) => a + (l.payment || 0), 0)
  );
  return {
    cash, months, avgIn, avgOut, avgNet,
    runwayMonths: complete.length && avgNet < 0 ? Math.round((cash / -avgNet) * 10) / 10 : null,
    coverageMonths: avgOut > 0 ? Math.round((cash / avgOut) * 10) / 10 : null,
    monthlyFixed
  };
}

export type ForecastWeek = { start: string; label: string; inflow: number; outflow: number; net: number; balance: number; lines: { name: string; amount: number }[] };
export type Forecast = { weeks: ForecastWeek[]; low: ForecastWeek | null; belowMin: number; totalIn: number; totalOut: number };

function mondayOf(s: string): string {
  const day = d(s).getUTCDay(); // 0 = Sunday
  return addDays(s, day === 0 ? -6 : 1 - day);
}
function clampDay(y: number, m: number, day: number): string {
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m, Math.min(day, last))));
}

/** Dates a recurring cost falls on between from and to (inclusive). */
export function occurrences(r: Recurring, from: string, to: string): string[] {
  const out: string[] = [];
  if (r.cadence === 'weekly' || r.cadence === 'biweekly') {
    const step = r.cadence === 'weekly' ? 7 : 14;
    let cur = r.next_date || from;
    while (cur < from) cur = addDays(cur, step);
    while (cur <= to) { out.push(cur); cur = addDays(cur, step); }
    return out;
  }
  const monthsStep = r.cadence === 'monthly' ? 1 : r.cadence === 'quarterly' ? 3 : 12;
  const anchor = r.next_date || from;
  const day = r.day_of_month || Number(anchor.slice(8, 10)) || 1;
  let y = Number(anchor.slice(0, 4)), m = Number(anchor.slice(5, 7)) - 1;
  if (!r.next_date) { y = Number(from.slice(0, 4)); m = Number(from.slice(5, 7)) - 1; }
  for (let i = 0; i < 200; i++) {
    const date = clampDay(y, m, day);
    if (date > to) break;
    if (date >= from) out.push(date);
    m += monthsStep; while (m > 11) { m -= 12; y++; }
  }
  return out;
}

/**
 * 13-week cash look-ahead. Customer invoices land on their due date (overdue ones in week 2, a conservative guess);
 * bills on their due date (overdue ones in week 1); recurring costs on their schedule; loan payments on the 1st.
 */
export function forecast13(
  cash: number, arOpen: OpenItem[] | undefined, billsOpen: OpenItem[] | undefined,
  recurring: Recurring[], loans: LoanPayment[], today: string, minCash: number
): Forecast {
  const start = mondayOf(today);
  const weeks: ForecastWeek[] = Array.from({ length: 13 }, (_, i) => {
    const s = addDays(start, i * 7);
    const [, mm, dd] = s.split('-');
    return { start: s, label: `${Number(mm)}/${Number(dd)}`, inflow: 0, outflow: 0, net: 0, balance: 0, lines: [] };
  });
  const end = addDays(start, 13 * 7 - 1);
  const idx = (date: string) => Math.floor(daysBetween(start, date) / 7);
  const put = (i: number, name: string, amount: number) => {
    if (i < 0 || i > 12) return;
    if (amount >= 0) weeks[i].inflow += amount; else weeks[i].outflow += -amount;
    weeks[i].lines.push({ name, amount: r2(amount) });
  };

  for (const a of arOpen || []) put(!a.due || a.due < start ? 1 : idx(a.due), a.name, a.amount);
  for (const b of billsOpen || []) put(!b.due || b.due < start ? 0 : idx(b.due), b.name, -b.amount);
  for (const r of recurring.filter((x) => x.active && x.amount > 0)) {
    for (const date of occurrences(r, start, end)) put(idx(date), r.name, -r.amount);
  }
  for (const l of loans.filter((x) => x.active && x.balance > 0 && (x.payment || 0) > 0)) {
    for (const date of occurrences({ name: l.account, amount: l.payment || 0, cadence: 'monthly', day_of_month: 1, next_date: null, active: true }, start, end)) {
      put(idx(date), l.account, -(l.payment || 0));
    }
  }

  let bal = cash;
  for (const w of weeks) {
    w.inflow = r2(w.inflow); w.outflow = r2(w.outflow); w.net = r2(w.inflow - w.outflow);
    bal = r2(bal + w.net); w.balance = bal;
    w.lines.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  }
  const low = weeks.reduce<ForecastWeek | null>((m, w) => (!m || w.balance < m.balance ? w : m), null);
  return {
    weeks, low,
    belowMin: weeks.filter((w) => w.balance < minCash).length,
    totalIn: r2(weeks.reduce((a, w) => a + w.inflow, 0)),
    totalOut: r2(weeks.reduce((a, w) => a + w.outflow, 0))
  };
}

// ─────────────────────────────── Who owes you ───────────────────────────────

export type Aging = {
  buckets: { label: string; amount: number; count: number }[];
  debtors: { name: string; total: number; overdue: number; oldestDays: number; count: number }[];
  total: number; overdue: number;
};

export function agingModel(arOpen: OpenItem[] | undefined, today: string): Aging {
  const labels = ['Not yet due', '1–30 days', '31–60 days', '61–90 days', '90+ days'];
  const buckets = labels.map((label) => ({ label, amount: 0, count: 0 }));
  const by = new Map<string, { name: string; total: number; overdue: number; oldestDays: number; count: number }>();
  for (const a of arOpen || []) {
    const late = a.due ? daysBetween(a.due, today) : 0;
    const b = late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4;
    buckets[b].amount += a.amount; buckets[b].count++;
    const e = by.get(a.name) || { name: a.name, total: 0, overdue: 0, oldestDays: 0, count: 0 };
    e.total += a.amount; e.count++;
    if (late > 0) { e.overdue += a.amount; e.oldestDays = Math.max(e.oldestDays, late); }
    by.set(a.name, e);
  }
  buckets.forEach((b) => { b.amount = r2(b.amount); });
  const debtors = Array.from(by.values()).map((e) => ({ ...e, total: r2(e.total), overdue: r2(e.overdue) }))
    .sort((a, b) => b.overdue - a.overdue || b.total - a.total);
  const total = r2(buckets.reduce((a, b) => a + b.amount, 0));
  return { buckets, debtors, total, overdue: r2(total - buckets[0].amount) };
}

// ─────────────────────────────── Pipeline ───────────────────────────────

export type PipelineModel = {
  openTotal: number; weighted: number; count: number; wonYtd: number; wonYtdCount: number;
  byStage: { stage: string; total: number; weighted: number; count: number }[];
  byMonth: { label: string; total: number; weighted: number }[];
  top: (Pipeline['open'][number] & { weighted: number })[];
};

export function pipelineModel(p: Pipeline | null | undefined, today: string): PipelineModel | null {
  if (!p) return null;
  const stages = new Map<string, { stage: string; total: number; weighted: number; count: number }>();
  for (const s of p.stageOrder) stages.set(s, { stage: s, total: 0, weighted: 0, count: 0 });
  const ym = today.slice(0, 7);
  const monthKeys: string[] = [];
  for (let i = 0; i < 6; i++) {
    const t = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + i, 1));
    monthKeys.push(iso(t).slice(0, 7));
  }
  const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const months = [{ key: 'past', label: 'Overdue', total: 0, weighted: 0 },
    ...monthKeys.map((k) => ({ key: k, label: `${NAMES[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`, total: 0, weighted: 0 })),
    { key: 'later', label: 'Later', total: 0, weighted: 0 }];

  for (const x of p.open) {
    const w = x.amount * x.probability;
    const s = stages.get(x.stage) || { stage: x.stage, total: 0, weighted: 0, count: 0 };
    s.total += x.amount; s.weighted += w; s.count++; stages.set(x.stage, s);
    const k = !x.closeDate ? 'later' : x.closeDate.slice(0, 7) < ym ? 'past' : monthKeys.includes(x.closeDate.slice(0, 7)) ? x.closeDate.slice(0, 7) : 'later';
    const m = months.find((mm) => mm.key === k)!;
    m.total += x.amount; m.weighted += w;
  }
  return {
    openTotal: r2(p.open.reduce((a, x) => a + x.amount, 0)),
    weighted: r2(p.open.reduce((a, x) => a + x.amount * x.probability, 0)),
    count: p.open.length, wonYtd: p.wonYtd, wonYtdCount: p.wonYtdCount,
    byStage: Array.from(stages.values()).filter((s) => s.count > 0).map((s) => ({ ...s, total: r2(s.total), weighted: r2(s.weighted) })),
    byMonth: months.filter((m) => m.key !== 'past' || m.total > 0).map(({ label, total, weighted }) => ({ label, total: r2(total), weighted: r2(weighted) })),
    top: p.open.map((x) => ({ ...x, weighted: r2(x.amount * x.probability) })).sort((a, b) => b.weighted - a.weighted).slice(0, 10)
  };
}
