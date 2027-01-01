'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { isSignedIn } from '@/lib/auth';
import { db } from '@/lib/supabase';
import { diffLoan, parseLoanForm } from '@/lib/loan-form';

async function guard() {
  if (!(await isSignedIn())) redirect('/login');
}

function back(q: Record<string, string>): never {
  revalidatePath('/');
  revalidatePath('/loans');
  redirect(`/loans?${new URLSearchParams(q).toString()}`);
}

async function logChanges(account: string, changes: { field: string; old_value: string | null; new_value: string | null }[]) {
  if (!changes.length) return;
  await db().from('cfo_loan_changes').insert(changes.map((c) => ({ account, ...c })));
}

export async function saveLoan(form: FormData) {
  await guard();
  const id = Number(form.get('id'));
  if (!Number.isInteger(id) || id <= 0) back({ error: 'That account could not be found.' });
  const parsed = parseLoanForm(form);
  if (!parsed.ok) back({ error: parsed.error, open: String(id) });

  const { data: before, error: readErr } = await db().from('cfo_loans').select('*').eq('id', id).maybeSingle();
  if (readErr || !before) back({ error: 'That account could not be found.' });

  const changes = diffLoan(before, parsed.value);
  if (!changes.length) back({ saved: parsed.value.account, nochange: '1' });

  const { error } = await db().from('cfo_loans').update({ ...parsed.value, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) back({ error: error.code === '23505' ? `Another account is already named ${parsed.value.account}.` : 'Saving failed. Try again.', open: String(id) });

  await logChanges(parsed.value.account, changes);
  back({ saved: parsed.value.account });
}

export async function addLoan(form: FormData) {
  await guard();
  const parsed = parseLoanForm(form);
  if (!parsed.ok) back({ error: parsed.error, open: 'new' });

  const { error } = await db().from('cfo_loans').insert({ ...parsed.value, active: true });
  if (error) back({ error: error.code === '23505' ? `An account named ${parsed.value.account} already exists.` : 'Adding failed. Try again.', open: 'new' });

  await logChanges(parsed.value.account, [{ field: 'added', old_value: null, new_value: parsed.value.account }]);
  back({ saved: parsed.value.account });
}

/** Sets the balance to zero, moving the account to the paid-off list. */
export async function markPaidOff(form: FormData) {
  await guard();
  const id = Number(form.get('id'));
  const { data: before } = await db().from('cfo_loans').select('account, balance, xero_account').eq('id', id).maybeSingle();
  if (!before) back({ error: 'That account could not be found.' });
  const { error } = await db().from('cfo_loans').update({ balance: 0, xero_account: null, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) back({ error: 'Saving failed. Try again.' });
  await logChanges(before.account, [{ field: 'balance', old_value: String(before.balance), new_value: '0 (paid off)' }]);
  back({ saved: before.account });
}

/** Hides an account from the dashboard without deleting its history. */
export async function setActive(form: FormData) {
  await guard();
  const id = Number(form.get('id'));
  const active = form.get('active') === 'true';
  const { data: before } = await db().from('cfo_loans').select('account').eq('id', id).maybeSingle();
  if (!before) back({ error: 'That account could not be found.' });
  const { error } = await db().from('cfo_loans').update({ active, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) back({ error: 'Saving failed. Try again.' });
  await logChanges(before.account, [{ field: active ? 'restored' : 'hidden', old_value: null, new_value: null }]);
  back({ saved: before.account });
}
