import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const SESSION_COOKIE = 'ma_session';
const MAX_AGE = 60 * 60 * 24 * 90; // 90 days: sign in once in Wavebox and stay signed in

function secret(): string {
  const s = process.env.SESSION_SECRET?.trim();
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set to at least 32 characters.');
  return s;
}

function sign(value: string): string {
  return createHmac('sha256', secret()).update(value).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const REQUIRED = ['APP_PASSWORD', 'SESSION_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'XERO_CLIENT_ID', 'XERO_CLIENT_SECRET', 'XERO_REDIRECT_URI', 'CRON_SECRET'];

/** Which settings this deployment can see — names and yes/no only, never values. Shown only while sign-in is broken. */
export function settingsCheck(): { env: string; host: string; vars: { name: string; set: boolean; note?: string }[]; lookalikes: string[] } {
  const vars = REQUIRED.map((name) => {
    const raw = process.env[name];
    const v = raw?.trim() || '';
    const note = raw != null && !v ? 'present but empty' : name === 'SESSION_SECRET' && v && v.length < 32 ? `only ${v.length} characters` : undefined;
    return { name, set: !!v && !note, note };
  });
  // Names that look like ours but aren't exact (typos, spaces, lowercase).
  const exact = new Set(REQUIRED);
  const lookalikes = Object.keys(process.env).filter((k) => !exact.has(k) && REQUIRED.some((r) => k.trim().toUpperCase() === r || k.toUpperCase().replace(/[^A-Z]/g, '') === r.replace(/_/g, '')));
  return { env: process.env.VERCEL_ENV || 'unknown', host: process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || 'unknown', vars, lookalikes };
}

/** Why sign-in can't work yet, in plain words, or null when the settings look right. */
export function setupProblem(): string | null {
  if (!process.env.APP_PASSWORD?.trim()) return 'APP_PASSWORD isn\'t set in Vercel (or the app wasn\'t redeployed after adding it).';
  const s = process.env.SESSION_SECRET?.trim() || '';
  if (s.length < 32) return `SESSION_SECRET in Vercel must be at least 32 characters (it's ${s.length}).`;
  return null;
}

export function checkPassword(input: string): boolean {
  const pw = process.env.APP_PASSWORD?.trim();
  if (!pw) return false;
  // Trim both sides so a stray space from copy-paste doesn't lock you out. Compare HMACs so lengths don't leak.
  return safeEqual(sign(`pw:${input.trim()}`), sign(`pw:${pw}`));
}

export async function createSession() {
  const expires = Date.now() + MAX_AGE * 1000;
  const payload = `v1.${expires}`;
  (await cookies()).set(SESSION_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: MAX_AGE
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export function verifySessionValue(value: string | undefined): boolean {
  if (!value) return false;
  const i = value.lastIndexOf('.');
  if (i < 0) return false;
  const payload = value.slice(0, i), mac = value.slice(i + 1);
  if (!safeEqual(mac, sign(payload))) return false;
  const expires = Number(payload.split('.')[1]);
  return Number.isFinite(expires) && expires > Date.now();
}

export async function isSignedIn(): Promise<boolean> {
  return verifySessionValue((await cookies()).get(SESSION_COOKIE)?.value);
}
