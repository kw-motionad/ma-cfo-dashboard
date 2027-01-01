import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBalanceSheet, summarizeReceivables, num } from '../lib/xero-parse.ts';
import { buildModel, type Loan } from '../lib/model.ts';

const row = (name: string, v: string, id = 'x') => ({ RowType: 'Row', Cells: [{ Value: name, Attributes: [{ Id: 'account', Value: id }] }, { Value: v }] });
const sum = (name: string, v: string) => ({ RowType: 'SummaryRow', Cells: [{ Value: name }, { Value: v }] });

// Shaped like Xero's Reports/BalanceSheet answer.
const BS = {
  Reports: [{
    ReportID: 'BalanceSheet', ReportDate: '1 January 2027',
    Rows: [
      { RowType: 'Header', Cells: [{ Value: '' }, { Value: '1 Jan 2027' }] },
      { RowType: 'Section', Title: 'Assets', Rows: [] },
      { RowType: 'Section', Title: 'Bank', Rows: [row('Truist Operating', '150000.00'), row('Truist Savings', '10271.82'), sum('Total Bank', '160271.82')] },
      { RowType: 'Section', Title: 'Current Assets', Rows: [row('Accounts Receivable', '121839.25'), row('Prepayments', '8023.19'), sum('Total Current Assets', '129862.44')] },
      { RowType: 'Section', Title: 'Fixed Assets', Rows: [row('Equipment', '259175.00'), sum('Total Fixed Assets', '259175.00')] },
      { RowType: 'Section', Title: '', Rows: [sum('Total Assets', '549309.26')] },
      { RowType: 'Section', Title: 'Liabilities', Rows: [] },
      { RowType: 'Section', Title: 'Current Liabilities', Rows: [row('Truist LOC 004', '179317.00'), row('Payroll Liabilities', '200890.22'), sum('Total Current Liabilities', '380207.22')] },
      { RowType: 'Section', Title: 'Non-current Liabilities', Rows: [row('Thread Capital Loan', '132921.31'), sum('Total Non-current Liabilities', '132921.31')] },
      { RowType: 'Section', Title: '', Rows: [sum('Total Liabilities', '513128.53')] },
      { RowType: 'Section', Title: '', Rows: [sum('Net Assets', '36180.73')] }
    ]
  }]
};

test('num handles Xero number text', () => {
  assert.equal(num('1234.56'), 1234.56);
  assert.equal(num('(12.00)'), -12);
  assert.equal(num('-5'), -5);
  assert.equal(num(''), 0);
  assert.equal(num(undefined), 0);
});

test('balance sheet totals match what Xero reported on 1 Jan 2027', () => {
  const { totals, lines, reportDate } = parseBalanceSheet(BS);
  assert.equal(reportDate, '1 January 2027');
  assert.equal(totals.cash, 160271.82);
  assert.equal(totals.totalAssets, 549309.26);
  assert.equal(totals.currentLiabilities, 380207.22);
  assert.equal(totals.nonCurrentLiabilities, 132921.31);
  assert.equal(totals.totalLiabilities, 513128.53);
  assert.equal(totals.netAssets, 36180.73);
  // Same working capital Xero's own summary gave: -90,072.96
  assert.equal(totals.workingCapital, -90072.96);
  assert.equal(lines.filter((l) => /liabilit/i.test(l.section)).length, 3);
});

test('missing balance sheet throws', () => {
  assert.throws(() => parseBalanceSheet({}), /no balance sheet/);
});

test('receivables split by due date', () => {
  const r = summarizeReceivables([
    { AmountDue: 1000, DueDateString: '2026-12-01T00:00:00' },
    { AmountDue: 500, DueDateString: '2027-01-15T00:00:00' },
    { AmountDue: 0, DueDateString: '2026-11-01T00:00:00' }
  ], '2027-01-01');
  assert.deepEqual(r, { total: 1500, count: 2, overdue: 1000, overdueCount: 1 });
});

const L = (account: string, category: Loan['category'], balance: number, apr: number | null, payment: number | null, xero_account: string | null = null): Loan =>
  ({ account, category, balance, apr, apr_text: apr == null ? null : `${apr}%`, payment, maturity: null, notes: null, xero_account, active: true });

// The loan sheet as of 12/22/26.
const SHEET: Loan[] = [
  L('Truist LOC 004 term out', 'Loan / LOC', 179317.00, 7.75, 3957.72),
  L('Thread Capital (NC Rural)', 'Loan / LOC', 132921.31, 5.5, 3073.89),
  L('Truist Enterprise Visa 0012', 'Credit card', 82937.72, 0, null),
  L('WF LOC 3995', 'Loan / LOC', 13674.33, 12.67, null),
  L('Melio credit line', 'Loan / LOC', 13275.33, 6.5, null),
  L('Amex 8001', 'Credit card', 12086.58, 9, 1156.00),
  L('WF 0934', 'Credit card', 10991.12, 29, null),
  L('Ramp card', 'Credit card', 7918.70, null, null),
  L('Gusto payroll loan', 'Other liability', 5135.05, null, null),
  L('open AP', 'Other liability', 1935.14, null, null),
  L('Truist Money Market', 'Other liability', 10.00, null, null),
  L('Navitas (Quail)', 'Loan / LOC', 0, 10, 1450.75)
];

test('model reproduces the loan sheet totals', () => {
  const m = buildModel(SHEET, null);
  assert.equal(m.summary.total, 460202.28);
  assert.equal(m.summary.payment, 8187.61);
  assert.equal(m.summary.interest, 2339.87);
  assert.equal(m.summary.accounts, 11);
  assert.equal(m.summary.missingApr, 4);
  assert.equal(m.summary.wapr, 6.31);
  assert.equal(m.summary.topAccount, 'Truist LOC 004 term out');
  assert.equal(m.byCategory.find((c) => c.category === 'Loan / LOC')?.balance, 339187.97);
  assert.equal(m.byCategory.find((c) => c.category === 'Credit card')?.balance, 113934.12);
  assert.equal(m.byCategory.find((c) => c.category === 'Other liability')?.balance, 7080.19);
  assert.equal(m.gap, null);
});

test('mapped Xero account overrides the manual balance', () => {
  const snap = { tenantName: 'MA', reportDate: '', asOf: '2027-01-01', ...parseBalanceSheet(BS), receivables: { total: 0, count: 0, overdue: 0, overdueCount: 0 } };
  const loans = [L('Thread Capital (NC Rural)', 'Loan / LOC', 1, 5.5, null, 'thread capital loan'), L('Ghost', 'Loan / LOC', 50, null, null, 'Not In Xero')];
  const m = buildModel(loans, snap);
  const thread = m.rows.find((r) => r.account.startsWith('Thread'))!;
  assert.equal(thread.effectiveBalance, 132921.31);
  assert.equal(thread.balanceSource, 'xero');
  assert.equal(m.rows.find((r) => r.account === 'Ghost')!.balanceSource, 'manual (Xero account not found)');
  assert.equal(m.gap, 380157.22);
});
