import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePnlMonthly, parseBankSummary, openItems, revenueByCustomer, monthStart, monthEnd } from '../lib/xero-parse.ts';
import { salesModel, cashModel, forecast13, agingModel, pipelineModel, occurrences, DEFAULT_SETTINGS } from '../lib/finance.ts';

const cell = (v: string) => ({ Value: v });
const row = (vals: string[], type = 'Row') => ({ RowType: type, Cells: vals.map(cell) });

test('month helpers', () => {
  assert.equal(monthStart('2027-01-15'), '2027-01-01');
  assert.equal(monthStart('2027-01-15', 1), '2026-12-01');
  assert.equal(monthStart('2027-03-31', 13), '2026-02-01');
  assert.equal(monthEnd('2028-02-01'), '2028-02-29');
});

test('P&L by month: latest first in Xero, oldest first out', () => {
  const json = { Reports: [{ Rows: [
    row(['', 'Jan 27', 'Dec 26', 'Nov 26'], 'Header'),
    { RowType: 'Section', Title: 'Income', Rows: [row(['Sales', '10', '200', '150']), row(['Total Income', '10', '200', '150'], 'SummaryRow')] },
    { RowType: 'Section', Title: 'Less Cost of Sales', Rows: [row(['Total Cost of Sales', '0', '50', '40'], 'SummaryRow')] },
    { RowType: 'Section', Title: '', Rows: [row(['Gross Profit', '10', '150', '110'])] },
    { RowType: 'Section', Title: 'Less Operating Expenses', Rows: [row(['Total Operating Expenses', '30', '90', '80'], 'SummaryRow')] },
    { RowType: 'Section', Title: '', Rows: [row(['Net Profit', '-20', '60', '30'])] }
  ] }] };
  const m = parsePnlMonthly(json, '2027-01-01');
  assert.deepEqual(m.map((x) => x.label), ['Nov 26', 'Dec 26', 'Jan 27']);
  assert.deepEqual(m.map((x) => x.revenue), [150, 200, 10]);
  assert.deepEqual(m.map((x) => x.netProfit), [30, 60, -20]);
  assert.equal(m[1].cogs, 50);
});

test('P&L falls back to summing income rows', () => {
  const json = { Reports: [{ Rows: [row(['', 'Jan 27'], 'Header'), { RowType: 'Section', Title: 'Revenue', Rows: [row(['A', '5']), row(['B', '7'])] }] }] };
  assert.equal(parsePnlMonthly(json, '2027-01-01')[0].revenue, 12);
});

test('bank summary total row', () => {
  const json = { Reports: [{ Rows: [
    row(['Bank Accounts', 'Opening Balance', 'Cash Received', 'Cash Spent', 'Closing Balance'], 'Header'),
    { RowType: 'Section', Title: '', Rows: [row(['Truist', '100', '50', '30', '120']), row(['Savings', '10', '0', '0', '10']), row(['Total', '110', '50', '30', '130'], 'SummaryRow')] }
  ] }] };
  assert.deepEqual(parseBankSummary(json), { opening: 110, received: 50, spent: 30, closing: 130 });
});

test('open items and revenue by customer', () => {
  const docs = [
    { Contact: { Name: 'John Deere' }, AmountDue: 75000, SubTotal: 75000, DueDateString: '2027-01-30T00:00:00' },
    { Contact: { Name: 'Britax' }, AmountDue: 0, SubTotal: 20000 },
    { Contact: { Name: 'John Deere' }, AmountDue: 10, SubTotal: 75000 }
  ];
  assert.equal(openItems(docs).length, 2);
  assert.deepEqual(revenueByCustomer(docs), [{ name: 'John Deere', revenue: 150000 }, { name: 'Britax', revenue: 20000 }]);
});

test('sales pacing against the $2M goal', () => {
  const pnl = [
    { label: 'Dec 26', start: '2026-12-01', revenue: 180000, cogs: 0, grossProfit: 0, opex: 0, netProfit: 0 },
    { label: 'Jan 27', start: '2027-01-01', revenue: 90000, cogs: 0, grossProfit: 0, opex: 0, netProfit: 0 }
  ];
  const customers = [{ name: 'John Deere', revenue: 75000 }, { name: 'Britax', revenue: 15000 }];
  const s = salesModel(pnl, customers, DEFAULT_SETTINGS, {}, '2027-01-31');
  assert.equal(s.ytd, 90000);
  assert.equal(s.monthlyTarget, 166666.67);
  assert.equal(s.pace, Math.round(2000000 * 31 / 365 * 100) / 100);
  assert.equal(s.trailing12, 270000);
  assert.equal(s.needPerMonth, Math.round((2000000 - 90000) / 12 * 100) / 100);
  assert.equal(s.flagship?.share, 83.3);
  assert.equal(s.flagship?.over, true);
  assert.equal(s.ongoingShare, 83.3);          // John Deere defaults to ongoing
  assert.equal(s.cumulative[0].actual, 90000);
  assert.equal(s.cumulative[1].actual, null);
  assert.equal(s.cumulative[11].pace, 2000000);
});

test('cash model: runway from last 3 complete months', () => {
  const bank = [
    { label: 'Oct', start: '2026-10-01', opening: 0, received: 100, spent: 150, closing: 0 },
    { label: 'Nov', start: '2026-11-01', opening: 0, received: 100, spent: 150, closing: 0 },
    { label: 'Dec', start: '2026-12-01', opening: 0, received: 100, spent: 150, closing: 0 },
    { label: 'Jan', start: '2027-01-01', opening: 0, received: 0, spent: 999, closing: 0 }
  ];
  const c = cashModel(1000, bank, [{ name: 'Rent', amount: 3000, cadence: 'monthly', day_of_month: 1, next_date: null, active: true }],
    [{ account: 'Truist', payment: 3957.72, balance: 1, active: true }, { account: 'Paid', payment: 500, balance: 0, active: true }], '2027-01-15');
  assert.equal(c.avgNet, -50);
  assert.equal(c.runwayMonths, 20);
  assert.equal(c.coverageMonths, 6.7);
  assert.equal(c.monthlyFixed, 6957.72);
});

test('recurring occurrences', () => {
  assert.deepEqual(occurrences({ name: 'Rent', amount: 1, cadence: 'monthly', day_of_month: 31, next_date: null, active: true }, '2027-01-04', '2027-03-05'),
    ['2027-01-31', '2027-02-28']);
  assert.deepEqual(occurrences({ name: 'Payroll', amount: 1, cadence: 'biweekly', day_of_month: null, next_date: '2027-01-08', active: true }, '2027-01-04', '2027-02-05'),
    ['2027-01-08', '2027-01-22', '2027-02-05']);
});

test('13-week forecast', () => {
  const f = forecast13(
    10000,
    [{ name: 'John Deere', due: '2027-01-20', amount: 75000 }, { name: 'Late Co', due: '2026-11-01', amount: 5000 }],
    [{ name: 'Adobe', due: '2026-12-01', amount: 1000 }],
    [{ name: 'Payroll', amount: 20000, cadence: 'biweekly', day_of_month: null, next_date: '2027-01-08', active: true }],
    [{ account: 'Truist', payment: 4000, balance: 1, active: true }],
    '2027-01-06', 50000
  );
  assert.equal(f.weeks[0].start, '2027-01-04');            // Monday
  assert.equal(f.weeks[0].outflow, 21000);                 // overdue bill + payroll 1/8
  assert.equal(f.weeks[1].inflow, 5000);                   // overdue invoice lands week 2
  assert.equal(f.weeks[2].inflow, 75000);                  // 1/20 is in the week of 1/18
  assert.equal(f.weeks[4].outflow, 24000);                 // 2/1 loan payment + 2/5 payroll
  assert.equal(f.weeks[12].balance, r(10000 + 80000 - 1000 - 20000 * 7 - 4000 * 3));
  assert.ok(f.belowMin > 0);
});
const r = (x: number) => Math.round(x * 100) / 100;

test('aging buckets and debtors', () => {
  const a = agingModel([
    { name: 'A', due: '2027-01-20', amount: 100 },
    { name: 'B', due: '2026-12-20', amount: 50 },
    { name: 'B', due: '2026-09-01', amount: 25 }
  ], '2027-01-10');
  assert.deepEqual(a.buckets.map((b) => b.amount), [100, 50, 0, 0, 25]);
  assert.equal(a.overdue, 75);
  assert.equal(a.debtors[0].name, 'B');
  assert.equal(a.debtors[0].oldestDays, 131);
});

test('pipeline weighting', () => {
  const p = pipelineModel({ stageOrder: ['Proposal', 'Negotiation'], wonYtd: 50000, wonYtdCount: 1, open: [
    { name: 'FEIN', amount: 100000, probability: 0.4, stage: 'Proposal', closeDate: '2027-03-15' },
    { name: 'Old', amount: 10000, probability: 0.5, stage: 'Negotiation', closeDate: '2026-12-01' }
  ] }, '2027-01-10')!;
  assert.equal(p.weighted, 45000);
  assert.equal(p.byStage[0].weighted, 40000);
  assert.equal(p.byMonth[0].label, 'Overdue');
  assert.equal(p.byMonth.find((m) => m.label === 'Mar 27')?.weighted, 40000);
  assert.equal(p.top[0].name, 'FEIN');
});
