'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { isSignedIn } from '@/lib/auth';
import { db } from '@/lib/supabase';
import { parseMoney } from '@/lib/loan-form';

const CADENCES = ['weekly', 'biweekly', 'monthly', 'quarterly', 'annual'];

async function guard() { if (!(await isSignedIn())) redirect('/login'); }
function back(q: Record<string, string>, hash = ''): never {
  for (const p of ['/', '/sales', '/cash', '/settings']) revalidatePath(p);
  redirect(`/settings?${new URLSearchParams(q).toString()}${hash}`);
}
const txt = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);

export async function saveGoals(form: FormData) {
  await guard();
  const goal = parseMoney(txt(form, 'revenue_goal', 20));
  const stretch = parseMoney(txt(form, 'stretch_goal', 20));
  const minCash = parseMoney(txt(form, 'min_cash', 20));
  const share = Number(txt(form, 'flagship_target_share', 6));
  const ongoing = Number(txt(form, 'ongoing_target_share', 6));
  const flagship = txt(form, 'flagship_name', 80);
  const bad = [goal, stretch, minCash].some((v) => v == null || Number.isNaN(v) || v < 0) || !(share >= 0 && share <= 100) || !(ongoing >= 0 && ongoing <= 100);
  if (bad) back({ error: 'Goals must be dollar amounts and shares must be between 0 and 100.' }, '#goals');
  const { error } = await db().from('cfo_settings').upsert({
    id: 1, revenue_goal: goal, stretch_goal: stretch, min_cash: minCash, flagship_name: flagship,
    flagship_target_share: share, ongoing_target_share: ongoing, updated_at: new Date().toISOString()
  });
  if (error) back({ error: 'Saving goals failed. Has the database update (003) been run?' }, '#goals');
  back({ saved: 'Goals' }, '#goals');
}

export async function addRecurring(form: FormData) {
  await guard();
  const name = txt(form, 'name', 80);
  const amount = parseMoney(txt(form, 'amount', 20));
  const cadence = txt(form, 'cadence', 12);
  const dayRaw = txt(form, 'day_of_month', 2);
  const day = dayRaw ? Number(dayRaw) : null;
  const next = txt(form, 'next_date', 10) || null;
  if (!name) back({ error: 'Name the cost, like "Payroll" or "Rent".' }, '#recurring');
  if (amount == null || Number.isNaN(amount) || amount <= 0) back({ error: `Amount for ${name} must be a dollar amount.` }, '#recurring');
  if (!CADENCES.includes(cadence)) back({ error: 'Pick how often it happens.' }, '#recurring');
  if (day != null && !(Number.isInteger(day) && day >= 1 && day <= 31)) back({ error: 'Day of month must be 1–31.' }, '#recurring');
  if (next && !/^\d{4}-\d{2}-\d{2}$/.test(next)) back({ error: 'Next date must be a date.' }, '#recurring');
  if ((cadence === 'weekly' || cadence === 'biweekly') && !next) back({ error: `For a ${cadence} cost, give the next date it's paid.` }, '#recurring');
  const { error } = await db().from('cfo_recurring').insert({ name, amount, cadence, day_of_month: day, next_date: next, active: true });
  if (error) back({ error: 'Adding failed. Has the database update (003) been run?' }, '#recurring');
  back({ saved: name }, '#recurring');
}

export async function removeRecurring(form: FormData) {
  await guard();
  const id = Number(form.get('id'));
  if (!Number.isInteger(id) || id <= 0) back({ error: 'That cost could not be found.' }, '#recurring');
  const { error } = await db().from('cfo_recurring').delete().eq('id', id);
  if (error) back({ error: 'Removing failed. Try again.' }, '#recurring');
  back({ saved: 'Recurring costs' }, '#recurring');
}

export async function setCustomerType(form: FormData) {
  await guard();
  const name = txt(form, 'name', 200);
  const type = txt(form, 'type', 10);
  if (!name || !['ongoing', 'project'].includes(type)) back({ error: 'Pick ongoing or project.' }, '#customers');
  const { error } = await db().from('cfo_customer_types').upsert({ name, type });
  if (error) back({ error: 'Saving failed. Has the database update (003) been run?' }, '#customers');
  back({ saved: name }, '#customers');
}
