'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { isSignedIn } from '@/lib/auth';
import { db } from '@/lib/supabase';
import { parseMoney } from '@/lib/loan-form';
import { STATUSES } from '@/lib/projects';

async function guard() { if (!(await isSignedIn())) redirect('/login'); }
function back(q: Record<string, string>, hash = ''): never {
  revalidatePath('/projects');
  redirect(`/projects?${new URLSearchParams(q).toString()}${hash}`);
}
const txt = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);
const date = (v: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

function read(form: FormData) {
  const name = txt(form, 'name', 120);
  const budgetRaw = txt(form, 'budget', 20);
  const billedRaw = txt(form, 'billed', 20);
  const budget = budgetRaw ? parseMoney(budgetRaw) : 0;
  const billed = billedRaw ? parseMoney(billedRaw) : 0;
  const status = txt(form, 'status', 12) || 'active';
  const kind = txt(form, 'kind', 10) === 'ongoing' ? 'ongoing' : 'project';
  if (!name) return { error: 'Give the project a name.' };
  if (budget == null || Number.isNaN(budget) || budget < 0) return { error: `Budget for ${name} must be a dollar amount.` };
  if (billed == null || Number.isNaN(billed) || billed < 0) return { error: `Billed so far for ${name} must be a dollar amount.` };
  if (!(STATUSES as readonly string[]).includes(status)) return { error: 'Pick a status.' };
  return {
    row: {
      name, client: txt(form, 'client', 120), kind, status, budget, billed,
      start_date: date(txt(form, 'start_date', 10)), due_date: date(txt(form, 'due_date', 10)),
      notes: txt(form, 'notes', 2000), updated_at: new Date().toISOString()
    }
  };
}

export async function addProject(form: FormData) {
  await guard();
  const r = read(form);
  if ('error' in r) back({ error: r.error! }, '#add');
  const { error } = await db().from('cfo_projects').insert(r.row);
  if (error) back({ error: 'Adding failed. Has the database update (005) been run?' }, '#add');
  back({ saved: r.row!.name });
}

export async function updateProject(form: FormData) {
  await guard();
  const id = Number(form.get('id'));
  if (!Number.isInteger(id) || id <= 0) back({ error: 'That project could not be found.' });
  const r = read(form);
  if ('error' in r) back({ error: r.error! }, `#p${id}`);
  const { error } = await db().from('cfo_projects').update(r.row).eq('id', id);
  if (error) back({ error: 'Saving failed. Try again.' }, `#p${id}`);
  back({ saved: r.row!.name }, `#p${id}`);
}

export async function setStatus(form: FormData) {
  await guard();
  const id = Number(form.get('id'));
  const status = txt(form, 'status', 12);
  if (!Number.isInteger(id) || id <= 0 || !(STATUSES as readonly string[]).includes(status)) back({ error: 'Pick a status.' });
  const { error } = await db().from('cfo_projects').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) back({ error: 'Saving failed. Try again.' });
  back({}, `#p${id}`);
}

export async function deleteProject(form: FormData) {
  await guard();
  const id = Number(form.get('id'));
  if (!Number.isInteger(id) || id <= 0) back({ error: 'That project could not be found.' });
  if (txt(form, 'confirm', 10) !== 'yes') back({ error: 'Tick the box to confirm deleting.' }, `#p${id}`);
  const { error } = await db().from('cfo_projects').delete().eq('id', id);
  if (error) back({ error: 'Deleting failed. Try again.' });
  back({ saved: 'Project deleted' });
}
