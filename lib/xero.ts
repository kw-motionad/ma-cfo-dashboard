import 'server-only';
import { db } from './supabase';
import {
  monthEnd, monthLabel, monthStart, openItems, parseBalanceSheet, parseBankSummary, parsePnlMonthly, revenueByCustomer,
  summarizeReceivables, type BankMonth, type Snapshot
} from './xero-parse';

// Read-only granular scopes (required for Xero apps created on or after 2 March 2026).
export const XERO_SCOPES = [
  'offline_access',
  'accounting.reports.balancesheet.read',
  'accounting.reports.profitandloss.read',
  'accounting.reports.banksummary.read',
  'accounting.invoices.read'
].join(' ');

const AUTH_URL = 'https://login.xero.com/identity/connect/authorize';
const TOKEN_URL = 'https://identity.xero.com/connect/token';
const API = 'https://api.xero.com/api.xro/2.0';

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set.`);
  return v;
}

export function authorizeUrl(state: string): string {
  const p = new URLSearchParams({
    response_type: 'code',
    client_id: env('XERO_CLIENT_ID'),
    redirect_uri: env('XERO_REDIRECT_URI'),
    scope: XERO_SCOPES,
    state
  });
  return `${AUTH_URL}?${p.toString()}`;
}

type TokenSet = { access_token: string; refresh_token: string; expires_in: number };

async function tokenRequest(body: Record<string, string>): Promise<TokenSet> {
  const basic = Buffer.from(`${env('XERO_CLIENT_ID')}:${env('XERO_CLIENT_SECRET')}`).toString('base64');
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
    cache: 'no-store'
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Xero token request failed (${res.status}): ${json.error || 'unknown error'}`);
  return json as TokenSet;
}

async function saveTokens(t: TokenSet, tenantId: string, tenantName: string | null) {
  const { error } = await db().from('cfo_xero_connection').upsert({
    id: 1,
    tenant_id: tenantId,
    tenant_name: tenantName,
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: new Date(Date.now() + (t.expires_in - 60) * 1000).toISOString(),
    updated_at: new Date().toISOString()
  });
  if (error) throw new Error(`Could not save the Xero connection: ${error.message}`);
}

/** Finishes the OAuth flow: swaps the code for tokens and picks the Motion Adrenaline organisation. */
export async function completeConnection(code: string): Promise<string> {
  const t = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: env('XERO_REDIRECT_URI') });
  const res = await fetch('https://api.xero.com/connections', {
    headers: { Authorization: `Bearer ${t.access_token}`, Accept: 'application/json' },
    cache: 'no-store'
  });
  const orgs = (await res.json().catch(() => [])) as { tenantId: string; tenantName: string; tenantType: string }[];
  const list = Array.isArray(orgs) ? orgs.filter((o) => o.tenantType === 'ORGANISATION') : [];
  if (!list.length) throw new Error('No Xero organisation was authorised.');
  const wanted = (process.env.XERO_TENANT_NAME || 'Motion Adrenaline').toLowerCase();
  const org = list.find((o) => o.tenantName.toLowerCase() === wanted) || list[0];
  await saveTokens(t, org.tenantId, org.tenantName);
  return org.tenantName;
}

export async function connectionStatus(): Promise<{ connected: boolean; tenantName: string | null }> {
  const { data } = await db().from('cfo_xero_connection').select('tenant_name').eq('id', 1).maybeSingle();
  return { connected: !!data, tenantName: data?.tenant_name ?? null };
}

/** Returns a valid access token, refreshing (and storing the rotated refresh token) when needed. */
async function accessToken(): Promise<{ token: string; tenantId: string; tenantName: string | null }> {
  const { data, error } = await db().from('cfo_xero_connection').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Xero is not connected yet.');
  if (new Date(data.expires_at).getTime() > Date.now()) {
    return { token: data.access_token, tenantId: data.tenant_id, tenantName: data.tenant_name };
  }
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: data.refresh_token });
  await saveTokens(t, data.tenant_id, data.tenant_name);
  return { token: t.access_token, tenantId: data.tenant_id, tenantName: data.tenant_name };
}

async function xeroGet(path: string, token: string, tenantId: string): Promise<unknown> {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${token}`, 'xero-tenant-id': tenantId, Accept: 'application/json' },
    cache: 'no-store'
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Xero ${path.split('?')[0]} failed (${res.status}) ${text.slice(0, 200)}`);
  }
  return res.json();
}

function todayIn(tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

type Doc = { AmountDue?: number; Total?: number; SubTotal?: number; DueDateString?: string; DueDate?: string; Contact?: { Name?: string } };

async function allInvoices(token: string, tenantId: string, query: string): Promise<Doc[]> {
  const out: Doc[] = [];
  for (let page = 1; page <= 30; page++) {
    const json = (await xeroGet(`/Invoices?${query}&summaryOnly=true&page=${page}`, token, tenantId)) as { Invoices?: Doc[] };
    const batch = json.Invoices || [];
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}

/** Explains a Xero failure in plain words; a 401/403 on a report usually means the connection predates a new permission. */
function why(part: string, e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/\((401|403)\)/.test(msg)) return `${part}: Xero refused access. Click Connect Xero again to approve the new read permissions.`;
  return `${part}: ${msg}`;
}

/** Pulls everything the dashboard shows from Xero. The balance sheet is required; each other part fails on its own. */
export async function fetchSnapshot(): Promise<Snapshot> {
  const { token, tenantId, tenantName } = await accessToken();
  const asOf = todayIn(process.env.APP_TIMEZONE || 'America/New_York');
  const year = asOf.slice(0, 4);
  const warnings: string[] = [];

  const bs = parseBalanceSheet(await xeroGet(`/Reports/BalanceSheet?date=${asOf}`, token, tenantId));

  const arWhere = encodeURIComponent('Type=="ACCREC"');
  let arDocs: Doc[] = [];
  try { arDocs = await allInvoices(token, tenantId, `where=${arWhere}&Statuses=AUTHORISED`); }
  catch (e) { warnings.push(why('Unpaid invoices', e)); }

  let billsOpen: Snapshot['billsOpen'];
  try {
    const apWhere = encodeURIComponent('Type=="ACCPAY"');
    billsOpen = openItems(await allInvoices(token, tenantId, `where=${apWhere}&Statuses=AUTHORISED`));
  } catch (e) { warnings.push(why('Unpaid bills', e)); }

  let customersYtd: Snapshot['customersYtd'];
  try {
    const ytdWhere = encodeURIComponent(`Type=="ACCREC" AND Date>=DateTime(${year},01,01)`);
    customersYtd = revenueByCustomer(await allInvoices(token, tenantId, `where=${ytdWhere}&Statuses=AUTHORISED,PAID`));
  } catch (e) { warnings.push(why('Revenue by customer', e)); }

  let pnl: Snapshot['pnl'];
  try {
    const latest = monthStart(asOf);
    const json = await xeroGet(`/Reports/ProfitAndLoss?fromDate=${latest}&toDate=${monthEnd(latest)}&periods=11&timeframe=MONTH`, token, tenantId);
    pnl = parsePnlMonthly(json, latest);
  } catch (e) { warnings.push(why('Profit and loss', e)); }

  let bank: BankMonth[] | undefined;
  try {
    const months: BankMonth[] = [];
    for (let back = 11; back >= 0; back--) {
      const start = monthStart(asOf, back);
      const end = back === 0 ? asOf : monthEnd(start);
      const b = parseBankSummary(await xeroGet(`/Reports/BankSummary?fromDate=${start}&toDate=${end}`, token, tenantId));
      months.push({ label: monthLabel(start), start, ...b });
    }
    bank = months;
  } catch (e) { warnings.push(why('Cash in and out', e)); }

  return {
    tenantName,
    reportDate: bs.reportDate,
    asOf,
    totals: bs.totals,
    lines: bs.lines,
    receivables: summarizeReceivables(arDocs, asOf),
    arOpen: openItems(arDocs),
    billsOpen,
    customersYtd,
    pnl,
    bank,
    warnings
  };
}
