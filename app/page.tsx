import { redirect } from 'next/navigation';
import { isSignedIn } from '@/lib/auth';
import { loadDashboard } from '@/lib/data';
import { logout, refreshNow } from './actions';

export const dynamic = 'force-dynamic';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const $ = (v: number | null | undefined) => (v == null ? '—' : usd.format(v));
const $0 = (v: number | null | undefined) => (v == null ? '—' : usd0.format(v));
const TZ = process.env.APP_TIMEZONE || 'America/New_York';
const when = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '—';

const CAT_COLOR: Record<string, string> = { 'Loan / LOC': 'var(--teal)', 'Credit card': 'var(--card-ink)', 'Other liability': 'var(--grey)' };

const NOTICES: Record<string, { text: string; bad?: boolean }> = {
  connected: { text: 'Xero is connected and the first sync ran.' },
  denied: { text: 'Xero access was not granted. Connect again when you are ready.', bad: true },
  bad_state: { text: 'That Xero sign-in link expired. Start the connection again.', bad: true },
  failed: { text: 'Connecting to Xero failed. Check the Xero keys in Vercel and try again.', bad: true },
  sync_failed: { text: 'The refresh from Xero failed. The numbers below are from the last good sync.', bad: true }
};

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!(await isSignedIn())) redirect('/login');
  const params = await searchParams;
  const d = await loadDashboard();
  const { model: m, snapshot: s } = d;
  const t = s?.totals;
  const notice = params.xero ? NOTICES[params.xero] : params.synced ? { text: 'Refreshed from Xero.' } : null;

  const maxBal = Math.max(1, ...m.rows.map((r) => r.effectiveBalance));
  const interestRows = m.rows.filter((r) => r.effectiveBalance > 0 && (r.interest || 0) > 0).sort((a, b) => (b.interest || 0) - (a.interest || 0));
  const maxInt = Math.max(1, ...interestRows.map((r) => r.interest || 0));
  const activeRows = m.rows.filter((r) => r.effectiveBalance > 0);
  const zeroRows = m.rows.filter((r) => r.effectiveBalance <= 0);

  return (
    <div>
      <header className="hero">
        <div className="wrap">
          <div className="brandrow">
            <div className="brand"><img src="/ma-sun.png" alt="" width={30} height={30} /><span>MOTION ADRENALINE</span></div>
            <span className="tag">{new Date().getFullYear()} / Business debt</span>
          </div>
          <div className="herogrid">
            <div>
              <span className="hero-num tab">{$(m.summary.total)}</span>
              <p className="hero-lbl">Total business debt</p>
            </div>
            <div>
              <span className="hero-num2 tab">{t ? $(t.cash) : '—'}</span>
              <p className="hero-lbl">Cash in the bank · Xero</p>
            </div>
          </div>
          <div className="herorow">
            <span><b>{m.summary.accounts}</b> accounts with a balance</span>
            <span><b className="tab">{t ? $0(t.totalLiabilities) : '—'}</b> total liabilities in Xero</span>
            <span>Synced <b>{when(d.takenAt)}</b></span>
          </div>
        </div>
      </header>

      <main className="wrap body">
        {notice ? <p className={`banner${notice.bad ? ' bad' : ''}`}>{notice.text}</p> : null}
        {!d.xeroConnected ? (
          <p className="banner">Xero isn&apos;t connected yet. <a href="/api/xero/connect">Connect Xero</a></p>
        ) : null}
        {d.lastSync && !d.lastSync.ok ? (
          <p className="banner bad">Last sync failed ({when(d.lastSync.ran_at)}): {d.lastSync.message}</p>
        ) : null}

        <p className="lede">
          Business debt stands at <b className="tab">{$(m.summary.total)}</b> across <b>{m.summary.accounts}</b> accounts.{' '}
          {m.summary.topAccount ? <><b>{m.summary.topAccount}</b> is the largest, at <b>{m.summary.topShare?.toFixed(1)}%</b> of the total, and estimated interest runs about <b className="tab">{$(m.summary.interest)}</b> a month.</> : null}
        </p>

        <section>
          <div className="toolbar">
            <h2 className="sec">01 / Live from Xero</h2>
            <form action={refreshNow}><button className="btn light" type="submit">Refresh from Xero</button></form>
          </div>
          <p className="small">Balance sheet {s?.reportDate ? `as of ${s.reportDate}` : 'not synced yet'} · synced {when(d.takenAt)}</p>
          <div className="tiles">
            <div className="card">
              <p className="kicker">Owed to you</p>
              <span className="big tab">{s ? $(s.receivables.total) : '—'}</span>
              <p className="note">{s ? `${s.receivables.count} unpaid invoices · ${$0(s.receivables.overdue)} past due` : 'Unpaid customer invoices'}</p>
            </div>
            <div className="card">
              <p className="kicker">Total liabilities</p>
              <span className="big tab">{t ? $(t.totalLiabilities) : '—'}</span>
              <p className="note">Current {t ? $0(t.currentLiabilities) : '—'} · long-term {t ? $0(t.nonCurrentLiabilities) : '—'}</p>
            </div>
            <div className="card">
              <p className="kicker">Working capital</p>
              <span className={`big tab${t && t.workingCapital < 0 ? ' hot' : ''}`}>{t ? $(t.workingCapital) : '—'}</span>
              <p className="note">Bank and current assets minus current liabilities</p>
            </div>
            <div className="card">
              <p className="kicker">Net equity</p>
              <span className="big tab">{t ? $(t.netAssets) : '—'}</span>
              <p className="note">Total assets minus total liabilities</p>
            </div>
          </div>
          {m.gap != null ? (
            <p className="callout">
              Xero carries <b className="tab">{$(Math.abs(m.gap))}</b> {m.gap >= 0 ? 'more' : 'less'} in liabilities than the loan list&apos;s{' '}
              <b className="tab">{$(m.summary.total)}</b>. Xero&apos;s total includes items the loan list doesn&apos;t, such as accrued expenses and payroll
              liabilities, so a gap isn&apos;t necessarily an error. Reconcile it each month.
            </p>
          ) : null}
        </section>

        <section>
          <h2 className="sec">02 / Debt by category</h2>
          <p className="headline">Where the debt sits.</p>
          <div className="stack" role="img" aria-label="Business debt split by category">
            {m.byCategory.map((c) => (
              <span key={c.category} style={{ width: `${c.share}%`, background: CAT_COLOR[c.category] }} title={`${c.category}: ${$(c.balance)} (${c.share}%)`} />
            ))}
          </div>
          <ul className="legend">
            {m.byCategory.map((c) => (
              <li key={c.category}>
                <span className="sw" style={{ background: CAT_COLOR[c.category] }} />
                <span className="cat" style={{ color: c.category === 'Other liability' ? 'var(--muted)' : CAT_COLOR[c.category] }}>{c.category}</span>
                <span className="amt tab">{$(c.balance)}</span>
                <span className="dim">{c.share}%</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="sec">03 / What the debt costs</h2>
          <div className="tiles">
            <div className="card">
              <h3>Listed monthly payments</h3>
              <span className="big tab">{$(m.summary.payment)}</span>
              <p className="note">Only {m.summary.paymentCount} accounts with a balance list a payment, so the real monthly outflow is higher.</p>
            </div>
            <div className="card">
              <h3>Estimated interest</h3>
              <span className="big tab">{$(m.summary.interest)}</span>
              <p className="note">Per month, about {$(m.summary.annualInterest)} a year (balance × APR ÷ 12).</p>
            </div>
            <div className="card">
              <h3>Average APR</h3>
              <span className="big tab">{m.summary.wapr == null ? '—' : `${m.summary.wapr.toFixed(2)}%`}</span>
              <p className="note">Weighted by balance. {m.summary.missingApr} accounts with no APR listed are left out.</p>
            </div>
          </div>
        </section>

        <section className="grid2">
          <div className="card">
            <h2 className="sec">04 / Balance by account</h2>
            <ul className="legend key" aria-hidden="true">
              {Object.entries(CAT_COLOR).map(([c, col]) => <li key={c}><span className="sw" style={{ background: col }} />{c}</li>)}
            </ul>
            <ul className="bars">
              {activeRows.map((r) => (
                <li key={r.account} title={[r.category, r.apr_text ? `APR ${r.apr_text}` : 'APR not listed', r.notes].filter(Boolean).join(' · ')}>
                  <div className="lbl"><span>{r.account}</span><span className="v tab">{$0(r.effectiveBalance)}</span></div>
                  <div className="track"><div className="fill" style={{ width: `${(r.effectiveBalance / maxBal) * 100}%`, background: CAT_COLOR[r.category] }} /></div>
                </li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h2 className="sec">05 / Interest by account</h2>
            <p className="note">Estimated monthly interest and APR. Red marks 20% or more.</p>
            <ul className="bars">
              {interestRows.map((r) => (
                <li key={r.account}>
                  <div className="lbl"><span>{r.account}</span><span className="v tab">{$(r.interest)} · {r.apr_text}</span></div>
                  <div className="track"><div className="fill" style={{ width: `${((r.interest || 0) / maxInt) * 100}%`, background: (r.apr || 0) >= 20 ? 'var(--red)' : 'var(--teal)' }} /></div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section>
          <div className="toolbar">
            <h2 className="sec">06 / All business accounts</h2>
            <a className="btn light" href="/loans">Edit loans</a>
          </div>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th><th>Category</th><th className="r">Balance</th><th className="r">APR</th>
                  <th className="r">Payment / mo.</th><th className="r">Interest / mo.</th><th>Maturity</th><th>Notes / to verify</th>
                </tr>
              </thead>
              <tbody>
                {activeRows.map((r) => (
                  <tr key={r.account}>
                    <td>{r.account}{r.balanceSource !== 'manual' ? <div className="src">{r.balanceSource === 'xero' ? 'Balance from Xero' : 'Xero account not found; manual balance'}</div> : null}</td>
                    <td>{r.category}</td>
                    <td className="r bal">{$(r.effectiveBalance)}</td>
                    <td className={`r${(r.apr || 0) >= 20 ? ' hot' : ''}`}>{r.apr_text || '—'}</td>
                    <td className="r soft">{r.payment == null ? '—' : $(r.payment)}</td>
                    <td className="r soft">{r.interest == null ? '—' : $(r.interest)}</td>
                    <td>{r.maturity || '—'}</td>
                    <td className="notes">{r.notes}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>Total business debt</td>
                  <td className="r">{$(m.summary.total)}</td><td />
                  <td className="r">{$(m.summary.payment)}</td>
                  <td className="r">{$(m.summary.interest)}</td><td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
          {zeroRows.length ? (
            <details className="more">
              <summary>Paid-off and zero-balance accounts ({zeroRows.length})</summary>
              <div className="tablewrap">
                <table><tbody>
                  {zeroRows.map((r) => (
                    <tr key={r.account} className="zero"><td>{r.account}</td><td>{r.category}</td><td className="r">{$(r.effectiveBalance)}</td><td className="notes">{r.notes}</td></tr>
                  ))}
                </tbody></table>
              </div>
            </details>
          ) : null}
        </section>

        {m.xeroLiabilities.length ? (
          <section>
            <h2 className="sec">07 / Liabilities in Xero</h2>
            <p className="small">Every liability account on Xero&apos;s balance sheet. To make a loan&apos;s balance follow Xero, copy its name here into that loan&apos;s xero_account field in Supabase.</p>
            <div className="tablewrap">
              <table>
                <thead><tr><th>Xero account</th><th>Section</th><th className="r">Balance</th></tr></thead>
                <tbody>
                  {m.xeroLiabilities.map((l) => (
                    <tr key={`${l.section}-${l.name}`}><td>{l.name}</td><td className="soft">{l.section}</td><td className="r bal">{$(l.amount)}</td></tr>
                  ))}
                </tbody>
                <tfoot><tr><td colSpan={2}>Total liabilities</td><td className="r">{t ? $(t.totalLiabilities) : '—'}</td></tr></tfoot>
              </table>
            </div>
          </section>
        ) : null}
      </main>

      <footer className="foot">
        <div className="wrap">
          <div>
            <p className="hero-lbl">Where the numbers come from</p>
            <p className="foot-line">Cash and liabilities from Xero. Loan terms from the loan list.</p>
          </div>
          <div style={{ display: 'flex', gap: 18, alignItems: 'flex-end' }}>
            <a href="/loans" style={{ color: '#aeb6bb', fontSize: 14 }}>Edit loans</a>
            <form action={logout}><button type="submit">Sign out</button></form>
            <span className="foot-year">{new Date().getFullYear()}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
