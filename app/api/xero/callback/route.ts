import { NextResponse, type NextRequest } from 'next/server';
import { isSignedIn } from '@/lib/auth';
import { completeConnection } from '@/lib/xero';
import { runSync } from '@/lib/sync';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const home = (q: string) => {
    const res = NextResponse.redirect(new URL(`/?${q}`, req.url));
    res.cookies.delete('xero_state');
    return res;
  };
  if (!(await isSignedIn())) return NextResponse.redirect(new URL('/login', req.url));

  const url = req.nextUrl;
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  const expected = req.cookies.get('xero_state')?.value;
  if (url.searchParams.get('error')) return home('xero=denied');
  if (!state || !expected || state !== expected || !code) return home('xero=bad_state');

  try {
    await completeConnection(code);
    await runSync('connect');
    return home('xero=connected');
  } catch (e) {
    console.error('Xero connect failed', e);
    return home('xero=failed');
  }
}
