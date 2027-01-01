import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseApr, parseMoney, parseLoanForm, diffLoan } from '../lib/loan-form.ts';

const form = (o: Record<string, string>) => ({ get: (k: string) => (k in o ? o[k] : null) });

test('money parsing', () => {
  assert.equal(parseMoney('$179,317.00'), 179317);
  assert.equal(parseMoney(' 12.5 '), 12.5);
  assert.equal(parseMoney(''), null);
  assert.ok(Number.isNaN(parseMoney('abc') as number));
  assert.ok(Number.isNaN(parseMoney('1.234') as number));
});

test('APR parsing keeps approximate marks', () => {
  assert.deepEqual(parseApr('7.75'), { apr: 7.75, text: '7.75%' });
  assert.deepEqual(parseApr('8%'), { apr: 8, text: '8.00%' });
  assert.deepEqual(parseApr('~10%'), { apr: 10, text: '~10%' });
  assert.deepEqual(parseApr('12.675'), { apr: 12.675, text: '12.675%' });
  assert.deepEqual(parseApr(''), { apr: null, text: null });
  assert.equal(parseApr('abc'), null);
  assert.equal(parseApr('150'), null);
});

test('form validation', () => {
  const ok = parseLoanForm(form({ account: 'Truist LOC', category: 'Loan / LOC', balance: '$1,000.00', apr: '8', payment: '', maturity: '4/18/31', notes: ' hi ', xero_account: '' }));
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.value, { account: 'Truist LOC', category: 'Loan / LOC', balance: 1000, apr: 8, apr_text: '8.00%', payment: null, maturity: '4/18/31', notes: 'hi', xero_account: null });
  assert.equal(parseLoanForm(form({ account: '', category: 'Loan / LOC', balance: '1' })).ok, false);
  assert.equal(parseLoanForm(form({ account: 'X', category: 'Mortgage', balance: '1' })).ok, false);
  assert.equal(parseLoanForm(form({ account: 'X', category: 'Credit card', balance: '-5' })).ok, false);
  assert.equal(parseLoanForm(form({ account: 'X', category: 'Credit card', balance: '5', apr: 'lots' })).ok, false);
});

test('diff logs only real changes, APR as text', () => {
  const before = { account: 'Truist LOC', category: 'Loan / LOC' as const, balance: 179317, apr: 7.75, apr_text: '7.75%', payment: 3957.72, maturity: '4/18/31', notes: null, xero_account: null };
  assert.deepEqual(diffLoan(before as any, { ...before }), []);
  // Supabase returns numerics as strings; those must not count as changes.
  assert.deepEqual(diffLoan({ ...before, balance: '179317.00', apr: '7.750', payment: '3957.72' } as any, { ...before }), []);
  const d = diffLoan(before as any, { ...before, apr: 8, apr_text: '8.00%', payment: 4000 });
  assert.deepEqual(d, [{ field: 'apr', old_value: '7.75%', new_value: '8.00%' }, { field: 'payment', old_value: '3957.72', new_value: '4000' }]);
});
