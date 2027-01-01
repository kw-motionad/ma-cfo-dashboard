import 'server-only';
import { db } from './supabase';
import { buildModel, type Loan, type Model } from './model';
import type { Snapshot } from './xero-parse';

export type Dashboard = {
  model: Model;
  snapshot: Snapshot | null;
  takenAt: string | null;
  lastSync: { ran_at: string; ok: boolean; message: string | null; trigger: string } | null;
  xeroConnected: boolean;
  loansUpdatedAt: string | null;
};

export async function loadDashboard(): Promise<Dashboard> {
  const sb = db();
  const [loans, snap, log, conn] = await Promise.all([
    sb.from('cfo_loans').select('*'),
    sb.from('cfo_snapshots').select('taken_at, data').order('taken_at', { ascending: false }).limit(1).maybeSingle(),
    sb.from('cfo_sync_log').select('ran_at, ok, message, trigger').order('ran_at', { ascending: false }).limit(1).maybeSingle(),
    sb.from('cfo_xero_connection').select('id').eq('id', 1).maybeSingle()
  ]);
  if (loans.error) throw new Error(`Could not read loans: ${loans.error.message}`);

  const rows = (loans.data || []) as (Loan & { updated_at?: string })[];
  const snapshot = (snap.data?.data as Snapshot) ?? null;
  const loansUpdatedAt = rows.reduce<string | null>((m, r) => (r.updated_at && (!m || r.updated_at > m) ? r.updated_at : m), null);

  return {
    model: buildModel(rows, snapshot),
    snapshot,
    takenAt: snap.data?.taken_at ?? null,
    lastSync: log.data ?? null,
    xeroConnected: !!conn.data,
    loansUpdatedAt
  };
}
