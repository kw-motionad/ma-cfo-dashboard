import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { runSync } from '@/lib/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Called by Vercel Cron (see vercel.json), which sends "Authorization: Bearer $CRON_SECRET".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get('authorization') || '';
  const want = `Bearer ${secret}`;
  const ok = !!secret && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
  if (!ok) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const result = await runSync('cron');
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
