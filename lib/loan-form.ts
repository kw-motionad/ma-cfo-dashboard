// Pure parsing and diffing for the Edit loans page. No database access — unit-tested in tests/.

export const CATEGORIES = ['Loan / LOC', 'Credit card', 'Other liability'] as const;
export type Category = (typeof CATEGORIES)[number];

export type LoanFields = {
  account: string;
  category: Category;
  balance: number;
  apr: number | null;
  apr_text: string | null;
  payment: number | null;
  maturity: string | null;
  notes: string | null;
  xero_account: string | null;
};

export type ParseResult = { ok: true; value: LoanFields } | { ok: false; error: string };

const clean = (v: FormDataEntryValue | null | undefined, max: number) => String(v ?? '').trim().slice(0, max);

/** "$1,234.56" → 1234.56; "" → null; junk → NaN. */
export function parseMoney(s: string): number | null {
  const t = s.replace(/[$,\s]/g, '');
  if (!t) return null;
  if (!/^-?\d+(\.\d{0,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100) / 100;
}

/** "7.75", "7.75%", "~10%" → { apr: 7.75 | 10, text: "7.75%" | "~10%" }; "" → nulls. */
export function parseApr(s: string): { apr: number | null; text: string | null } | null {
  const t = s.trim();
  if (!t) return { apr: null, text: null };
  const m = /^(~)?\s*(\d{1,3}(?:\.\d{1,3})?)\s*%?$/.exec(t);
  if (!m) return null;
  const apr = Number(m[2]);
  if (apr > 100) return null;
  const fixed = m[2].includes('.') ? apr.toFixed(Math.max(2, m[2].split('.')[1].length)) : apr.toFixed(2);
  return { apr, text: `${m[1] ? '~' : ''}${m[1] ? m[2] : fixed}%` };
}

/** Reads one loan from the Edit loans form. */
export function parseLoanForm(form: { get(name: string): FormDataEntryValue | null }): ParseResult {
  const account = clean(form.get('account'), 120);
  if (!account) return { ok: false, error: 'Give the account a name.' };

  const category = clean(form.get('category'), 40) as Category;
  if (!CATEGORIES.includes(category)) return { ok: false, error: 'Pick a category.' };

  const balance = parseMoney(clean(form.get('balance'), 20));
  if (balance === null || Number.isNaN(balance) || balance < 0) return { ok: false, error: `Balance for ${account} must be a dollar amount, like 12500.00.` };

  const apr = parseApr(clean(form.get('apr'), 12));
  if (!apr) return { ok: false, error: `APR for ${account} must be a percent, like 7.75 or ~10%.` };

  const payment = parseMoney(clean(form.get('payment'), 20));
  if (payment !== null && (Number.isNaN(payment) || payment < 0)) return { ok: false, error: `Payment for ${account} must be a dollar amount or blank.` };

  return {
    ok: true,
    value: {
      account,
      category,
      balance,
      apr: apr.apr,
      apr_text: apr.text,
      payment,
      maturity: clean(form.get('maturity'), 40) || null,
      notes: clean(form.get('notes'), 500) || null,
      xero_account: clean(form.get('xero_account'), 200) || null
    }
  };
}

const show = (v: unknown) => (v == null || v === '' ? null : String(v));

/** Fields that changed, as text, for the change history. apr_text is logged through apr. */
export function diffLoan(before: Partial<LoanFields>, after: LoanFields): { field: string; old_value: string | null; new_value: string | null }[] {
  const out: { field: string; old_value: string | null; new_value: string | null }[] = [];
  const same = (a: unknown, b: unknown) => (a == null || a === '' ? null : typeof b === 'number' ? Number(a) : String(a)) === (b == null || b === '' ? null : b);
  const fields: (keyof LoanFields)[] = ['account', 'category', 'balance', 'apr', 'payment', 'maturity', 'notes', 'xero_account'];
  for (const f of fields) {
    if (f === 'apr') {
      if (!same(before.apr, after.apr) || show(before.apr_text) !== show(after.apr_text)) {
        out.push({ field: 'apr', old_value: show(before.apr_text) ?? show(before.apr), new_value: show(after.apr_text) });
      }
      continue;
    }
    if (!same(before[f], after[f])) out.push({ field: f, old_value: show(before[f]), new_value: show(after[f]) });
  }
  return out;
}
