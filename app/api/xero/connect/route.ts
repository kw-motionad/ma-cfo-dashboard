import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isSignedIn } from '@/lib/auth';
import { authorizeUrl } from '@/lib/xero';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!(await isSignedIn())) return NextResponse.redirect(new URL('/login', req.url));
  const state = randomBytes(24).toString('base64url');
  const res = NextResponse.redirect(authorizeUrl(state));
  res.cookies.set('xero_state', state, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 600 });
  return res;
}
