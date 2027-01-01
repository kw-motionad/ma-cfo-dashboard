import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isSignedIn } from '@/lib/auth';
import { db } from '@/lib/supabase';
import { CATEGORIES } from '@/lib/loan-form';
import type { Snapshot } from '@/lib/xero-parse';
import { addLoan, markPaidOff, saveLoan, setActive } from './actions';

export const dynamic = 'force-dynamic';

type Row = {
  id: number; account: string; category: string; balance: number; apr: number | null; apr_text: string | null;
  payment: number | null; maturity: string | null; notes: string | null; xero_account: string | null; active: boolean; updated_at: string;
};

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const TZ = process.env.APP_TIMEZONE || 'America/New_York';
const when = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
const FIELD_LABEL: Record<string, string> = {
  account: 'Name', category: 'Category', balance: 'Balance', apr: 'APR', payment: 'Payment', maturity: 'Maturity',
  notes: 'Notes', xero_account: 'Xero account', added: 'Added', hidden: 'Hidden from dashboard', restored: 'Back on dashboard'
};
const moneyField = (f: string) => f === 'balance' || f === 'payment';
const showVal = (f: string, v: string | null) => (v == null ? '—' : moneyField(f) && !Number.isNaN(Number(v)) ? usd.format(Number(v)) : v);

function LoanFields({ r, xeroNames }: { r?: Row; xeroNames: string[] }) {
  const linked = !!r?.xero_account;
  return (
    <div className="fields">
      <label className="span2">Account name<input name="account" defaultValue={r?.account ?? ''} required maxLength={120} /></label>
      <label>Category
        <select name="category" defaultValue={r?.category ?? 'Loan / LOC'}>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label>Balance ($)
        <input name="balance" inputMode="decimal" defaultValue={r ? Number(r.balance).toFixed(2) : ''} placeholder="0.00" required />
        {linked ? <small>Follows Xero while linked. This number is only used if the Xero account goes missing.</small> : null}
      </label>
      <label>APR (%)<input name="apr" defaultValue={r?.apr_text ?? ''} placeholder="7.75 or ~10%" /></label>
      <label>Monthly payment ($)<input name="payment" inputMode="decimal" defaultValue={r?.payment == null ? '' : Number(r.payment).toFixed(2)} placeholder="blank if not listed" /></label>
      <label>Maturity<input name="maturity" defaultValue={r?.maturity ?? ''} placeholder="e.g. 4/18/31" maxLength={40} /></label>
      <label>Balance from Xero
        <select name="xero_account" defaultValue={r?.xero_account ?? ''}>
          <option value="">Not linked (use the balance above)</option>
          {r?.xero_account && !xeroNames.includes(r.xero_account) ? <option value={r.xero_account}>{r.xero_account} (not found in latest sync)</option> : null}
          {xeroNames.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className="span3">Notes / to verify<textarea name="notes" rows={2} defaultValue={r?.notes ?? ''} maxLength={500} /></label>
    </div>
  );
}

export default async function LoansPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!(await isSignedIn())) redirect('/login');
  const q = await searchParams;
  const sb = db();
  const [loans, snap, changes] = await Promise.all([
    sb.from('cfo_loans').select('*').order('balance', { ascending: false }),
    sb.from('cfo_snapshots').select('data').order('taken_at', { ascending: false }).limit(1).maybeSingle(),
    sb.from('cfo_loan_changes').select('*').order('changed_at', { ascending: false }).limit(30)
  ]);
  const rows = (loans.data || []) as Row[];
  const xeroNames = Array.from(new Set(((snap.data?.data as Snapshot | undefined)?.lines || [])
    .filter((l) => /liabilit/i.test(l.section)).map((l) => l.name))).sort();
  const active = rows.filter((r) => r.active);
  const hidden = rows.filter((r) => !r.active);

  return (
    <div>
      <header className="hero slim">
        <div className="wrap">
          <div className="brandrow">
            <div className="brand"><img src="/ma-sun.png" alt="" width={30} height={30} /><span>MOTION ADRENALINE</span></div>
            <Link href="/" className="tag backlink">← Back to dashboard</Link>
          </div>
          <h1 className="page-title">Edit loans</h1>
          <p className="hero-lbl">Rates, payments, balances and notes · changes show on the dashboard right away</p>
        </div>
      </header>

      <main className="wrap body">
        {q.error ? <p className="banner bad" role="alert">{q.error}</p> : null}
        {q.saved ? <p className="banner">{q.nochange ? `Nothing changed on ${q.saved}.` : `Saved ${q.saved}.`}</p> : null}

        <section>
          <h2 className="sec">01 / Accounts on the dashboard</h2>
          <p className="small">Click an account to edit it. Interest, average APR and totals recalculate from these numbers.</p>
          <div className="loanlist">
            {active.map((r) => (
              <details key={r.id} className="loan" open={q.open === String(r.id)}>
                <summary>
                  <span className="lname">{r.account}</span>
                  <span className="lmeta">{r.category}</span>
                  <span className="lmeta tab">{r.apr_text || 'no APR'}</span>
                  <span className="lbal tab">{usd.format(Number(r.balance))}{r.xero_account ? <em> · Xero</em> : null}</span>
                </summary>
                <form action={saveLoan} className="loanform">
                  <input type="hidden" name="id" value={r.id} />
                  <LoanFields r={r} xeroNames={xeroNames} />
                  <div className="actions">
                    <button className="btn" type="submit">Save changes</button>
                    <span className="small">Last changed {when(r.updated_at)}</span>
                  </div>
                </form>
                <div className="actions secondary">
                  {Number(r.balance) > 0 ? (
                    <form action={markPaidOff}><input type="hidden" name="id" value={r.id} /><button className="btn light" type="submit">Mark paid off</button></form>
                  ) : null}
                  <form action={setActive}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="active" value="false" /><button className="btn light" type="submit">Hide from dashboard</button></form>
                </div>
              </details>
            ))}
          </div>
        </section>

        <section>
          <h2 className="sec">02 / Add an account</h2>
          <details className="loan" open={q.open === 'new'}>
            <summary><span className="lname">+ New loan, line or card</span></summary>
            <form action={addLoan} className="loanform">
              <LoanFields xeroNames={xeroNames} />
              <div className="actions"><button className="btn" type="submit">Add account</button></div>
            </form>
          </details>
        </section>

        {hidden.length ? (
          <section>
            <h2 className="sec">03 / Hidden accounts</h2>
            <div className="tablewrap"><table><tbody>
              {hidden.map((r) => (
                <tr key={r.id}>
                  <td>{r.account}</td><td className="soft">{r.category}</td><td className="r">{usd.format(Number(r.balance))}</td>
                  <td className="r"><form action={setActive}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="active" value="true" /><button className="btn light" type="submit">Show again</button></form></td>
                </tr>
              ))}
            </tbody></table></div>
          </section>
        ) : null}

        <section>
          <h2 className="sec">{hidden.length ? '04' : '03'} / Change history</h2>
          {changes.data?.length ? (
            <div className="tablewrap"><table>
              <thead><tr><th>When</th><th>Account</th><th>What</th><th>From</th><th>To</th></tr></thead>
              <tbody>
                {changes.data.map((c: { id: number; changed_at: string; account: string; field: string; old_value: string | null; new_value: string | null }) => (
                  <tr key={c.id}>
                    <td className="soft">{when(c.changed_at)}</td><td>{c.account}</td><td>{FIELD_LABEL[c.field] || c.field}</td>
                    <td className="soft">{['added', 'hidden', 'restored'].includes(c.field) ? '' : showVal(c.field, c.old_value)}</td>
                    <td>{['added', 'hidden', 'restored'].includes(c.field) ? '' : showVal(c.field, c.new_value)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          ) : <p className="small">No changes yet. Edits you make here are listed with the old and new values.</p>}
        </section>
      </main>
    </div>
  );
}
