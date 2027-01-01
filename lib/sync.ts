import 'server-only';
import { db } from './supabase';
import { fetchSnapshot } from './xero';

/** Pulls a fresh snapshot from Xero, stores it, and logs the run. */
export async function runSync(trigger: 'cron' | 'manual' | 'connect'): Promise<{ ok: boolean; message: string }> {
  try {
    const snap = await fetchSnapshot();
    const { error } = await db().from('cfo_snapshots').insert({ source: 'xero', data: snap });
    if (error) throw new Error(error.message);
    // Keep the table small: drop snapshots older than 400 days.
    await db().from('cfo_snapshots').delete().lt('taken_at', new Date(Date.now() - 400 * 864e5).toISOString());
    await db().from('cfo_sync_log').insert({ trigger, ok: true, message: `Balance sheet ${snap.reportDate}` });
    return { ok: true, message: 'Synced from Xero.' };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db().from('cfo_sync_log').insert({ trigger, ok: false, message }).then(() => {}, () => {});
    return { ok: false, message };
  }
}
