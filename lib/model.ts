// Pure dashboard math: joins loan terms with the latest Xero snapshot. Unit-tested in tests/.
import type { BalanceLine, Snapshot } from './xero-parse.ts';

export type Loan = {
  account: string;
  category: 'Loan / LOC' | 'Credit card' | 'Other liability';
  balance: number;
  apr: number | null;
  apr_text: string | null;
  payment: number | null;
  maturity: string | null;
  notes: string | null;
  xero_account: string | null;
  active: boolean;
};

export type LoanRow = Loan & {
  effectiveBalance: number;
  balanceSource: 'xero' | 'manual' | 'manual (Xero account not found)';
  interest: number | null;      // estimated monthly interest
};

export type Model = {
  rows: LoanRow[];
  summary: {
    total: number; payment: number; paymentCount: number; interest: number; annualInterest: number;
    wapr: number | null; accounts: number; missingApr: number; topAccount: string; topShare: number | null;
  };
  byCategory: { category: string; balance: number; share: number; count: number }[];
  xeroLiabilities: BalanceLine[];
  gap: number | null;           // Xero total liabilities − loan total
};

const r2 = (x: number) => Math.round(x * 100) / 100;
const ORDER = ['Loan / LOC', 'Credit card', 'Other liability'];

export function buildModel(loans: Loan[], snap: Snapshot | null): Model {
  const xeroLiabilities = (snap?.lines || []).filter((l) => /liabilit/i.test(l.section));
  const byName = new Map(xeroLiabilities.map((l) => [l.name.trim().toLowerCase(), l]));

  const rows: LoanRow[] = loans.filter((l) => l.active).map((l) => {
    let effectiveBalance = Number(l.balance) || 0;
    let balanceSource: LoanRow['balanceSource'] = 'manual';
    if (l.xero_account) {
      const hit = byName.get(l.xero_account.trim().toLowerCase());
      if (hit) { effectiveBalance = Math.abs(hit.amount); balanceSource = 'xero'; }
      else balanceSource = 'manual (Xero account not found)';
    }
    const apr = l.apr == null ? null : Number(l.apr);
    const interest = apr == null || effectiveBalance <= 0 ? (effectiveBalance > 0 ? null : 0) : r2(effectiveBalance * apr / 100 / 12);
    return { ...l, apr, payment: l.payment == null ? null : Number(l.payment), effectiveBalance: r2(effectiveBalance), balanceSource, interest };
  }).sort((a, b) => b.effectiveBalance - a.effectiveBalance);

  const active = rows.filter((r) => r.effectiveBalance > 0);
  const total = r2(active.reduce((a, r) => a + r.effectiveBalance, 0));
  const withApr = active.filter((r) => r.apr != null);
  const aprBal = withApr.reduce((a, r) => a + r.effectiveBalance, 0);
  const interest = r2(active.reduce((a, r) => a + (r.interest || 0), 0));
  const top = active[0];

  const cats = Array.from(new Set(active.map((r) => r.category)))
    .sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

  return {
    rows,
    summary: {
      total,
      payment: r2(active.reduce((a, r) => a + (r.payment || 0), 0)),
      paymentCount: active.filter((r) => (r.payment || 0) > 0).length,
      interest,
      annualInterest: r2(interest * 12),
      wapr: aprBal ? r2(withApr.reduce((a, r) => a + r.effectiveBalance * (r.apr as number), 0) / aprBal) : null,
      accounts: active.length,
      missingApr: active.length - withApr.length,
      topAccount: top?.account || '',
      topShare: total && top ? Math.round((top.effectiveBalance / total) * 1000) / 10 : null
    },
    byCategory: cats.map((c) => {
      const rs = active.filter((r) => r.category === c);
      const bal = r2(rs.reduce((a, r) => a + r.effectiveBalance, 0));
      return { category: c, balance: bal, share: total ? Math.round((bal / total) * 1000) / 10 : 0, count: rs.length };
    }),
    xeroLiabilities,
    gap: snap ? r2(snap.totals.totalLiabilities - total) : null
  };
}
