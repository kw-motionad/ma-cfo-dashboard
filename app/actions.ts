'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { checkPassword, clearSession, createSession, isSignedIn, setupProblem } from '@/lib/auth';
import { runSync } from '@/lib/sync';

export async function login(_prev: { error?: string } | undefined, form: FormData): Promise<{ error?: string }> {
  const problem = setupProblem();
  if (problem) return { error: `Sign-in isn't set up yet: ${problem}` };
  const pw = String(form.get('password') || '');
  if (!checkPassword(pw)) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return { error: 'That password is not right.' };
  }
  await createSession();
  redirect('/');
}

export async function logout() {
  await clearSession();
  redirect('/login');
}

export async function refreshNow(): Promise<void> {
  if (!(await isSignedIn())) redirect('/login');
  const r = await runSync('manual');
  revalidatePath('/');
  redirect(r.ok ? '/?synced=1' : '/?xero=sync_failed');
}
