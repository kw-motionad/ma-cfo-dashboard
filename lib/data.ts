import 'server-only';
import { cache } from 'react';
import { db } from './supabase';
import { buildModel, type Loan, type Model } from './model';
import type { Snapshot } from './xero-parse';
import {
  agingModel, cashModel, DEFAULT_SETTINGS, forecast13, pipelineModel, salesModel,
  type Aging, type CashModel, type Forecast, type PipelineModel, type Recurring, type SalesModel, type Settings
} from './finance';

export type Dashboard = {
  today: string;
  model: Model;
  snapshot: Snapshot | null;
  takenAt: string | null;
  lastSync: { ran_at: string; ok: boolean; message: string | null; trigger: string } | null;
  xeroConnected: boolean;
  loansUpdatedAt: string | null;
  settings: Settings;
  recurring: (Recurring & { id: number })[];
  customerTypes: Record<string, 'ongoing' | 'project'>;
  sales: SalesModel;
  cash: CashModel;
  forecast: Forecast;
  aging: Aging;
  pipeline: PipelineModel | null;
  setupMissing: boolean;   // the 003 migration hasn't been run yet
};

function todayIn(tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Everything the tabs show, loaded once per request. */
export const loadDashboard = cache(async (): Promise<Dashboard> => {
  const sb = db();
  const [loans, snap, log, conn, set, rec, types] = await Promise.all([
    sb.from('cfo_loans').select('*'),
    sb.from('cfo_snapshots').select('taken_at, data').order('taken_at', { ascending: false }).limit(1).maybeSingle(),
    sb.from('cfo_sync_log').select('ran_at, ok, message, trigger').order('ran_at', { ascending: false }).limit(1).maybeSingle(),
    sb.from('cfo_xero_connection').select('id').eq('id', 1).maybeSingle(),
    sb.from('cfo_settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('cfo_recurring').select('*').order('amount', { ascending: false }),
    sb.from('cfo_customer_types').select('*')
  ]);
  if (loans.error) throw new Error(`Could not read loans: ${loans.error.message}`);

  const today = todayIn(process.env.APP_TIMEZONE || 'America/New_York');
  const rows = (loans.data || []) as (Loan & { updated_at?: string })[];
  const snapshot = (snap.data?.data as Snapshot) ?? null;
  const loansUpdatedAt = rows.reduce<string | null>((m, r) => (r.updated_at && (!m || r.updated_at > m) ? r.updated_at : m), null);

  const s = set.data;
  const settings: Settings = s ? {
    revenueGoal: Number(s.revenue_goal), stretchGoal: Number(s.stretch_goal), flagshipName: s.flagship_name,
    flagshipTargetShare: Number(s.flagship_target_share), ongoingTargetShare: Number(s.ongoing_target_share), minCash: Number(s.min_cash)
  } : DEFAULT_SETTINGS;
  const recurring = ((rec.data || []) as any[]).map((r) => ({
    id: r.id, name: r.name, amount: Number(r.amount), cadence: r.cadence, day_of_month: r.day_of_month, next_date: r.next_date, active: r.active
  }));
  const customerTypes: Record<string, 'ongoing' | 'project'> = {};
  for (const t of (types.data || []) as { name: string; type: 'ongoing' | 'project' }[]) customerTypes[t.name] = t.type;

  const model = buildModel(rows, snapshot);
  const loanPayments = model.rows.map((r) => ({ account: r.account, payment: r.payment, balance: r.effectiveBalance, active: r.active }));
  const cashNow = snapshot?.totals.cash ?? 0;

  return {
    today, model, snapshot,
    takenAt: snap.data?.taken_at ?? null,
    lastSync: log.data ?? null,
    xeroConnected: !!conn.data,
    loansUpdatedAt,
    settings, recurring, customerTypes,
    sales: salesModel(snapshot?.pnl, snapshot?.customersYtd, settings, customerTypes, today, snapshot?.pipeline),
    cash: cashModel(cashNow, snapshot?.bank, recurring, loanPayments, today),
    forecast: forecast13(cashNow, snapshot?.arOpen, snapshot?.billsOpen, recurring, loanPayments, today, settings.minCash),
    aging: agingModel(snapshot?.arOpen, today),
    pipeline: pipelineModel(snapshot?.pipeline, today),
    setupMissing: !!set.error || !!rec.error || !!types.error
  };
});
