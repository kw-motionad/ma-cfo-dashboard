import { redirect } from 'next/navigation';
import { isSignedIn } from '@/lib/auth';
import { loadDashboard } from '@/lib/data';
import Nav from '@/components/nav';
import { logout, refreshNow } from '../actions';

export const dynamic = 'force-dynamic';

const TZ = process.env.APP_TIMEZONE || 'America/New_York';
const when = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : 'never';

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  if (!(await isSignedIn())) redirect('/login');
  const d = await loadDashboard();
  const warnings = d.snapshot?.warnings || [];

  return (
    <div>
      <header className="topbar">
        <div className="wrap">
          <div className="brandrow">
            <div className="brand"><img src="/ma-sun.png" alt="" width={30} height={30} /><span>MOTION ADRENALINE</span></div>
            <div className="syncbox">
              <span className="tag">Synced {when(d.takenAt)}</span>
              <form action={refreshNow}><button className="btn ghost" type="submit">Refresh</button></form>
            </div>
          </div>
          <Nav />
        </div>
      </header>

      <div className="wrap notices">
        {!d.xeroConnected ? <p className="banner">Xero isn&apos;t connected yet. <a href="/api/xero/connect">Connect Xero</a></p> : null}
        {d.lastSync && !d.lastSync.ok ? <p className="banner bad">Last sync failed ({when(d.lastSync.ran_at)}): {d.lastSync.message}</p> : null}
        {warnings.length ? (
          <details className="banner warn">
            <summary>{warnings.length} part{warnings.length > 1 ? 's' : ''} of the last sync didn&apos;t load. {warnings.some((w) => /Connect Xero again/.test(w)) ? <a href="/api/xero/connect">Reconnect Xero</a> : null}</summary>
            <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </details>
        ) : null}
        {d.setupMissing ? <p className="banner warn">Goals and recurring costs use defaults until the database update (<code>003_sales_cash.sql</code>) is run in Supabase.</p> : null}
      </div>

      {children}

      <footer className="foot">
        <div className="wrap">
          <div>
            <p className="hero-lbl">Where the numbers come from</p>
            <p className="foot-line">Xero for cash, sales and liabilities · HubSpot for pipeline · your loan list and goals.</p>
          </div>
          <div className="footlinks">
            <a href="/settings">Edit</a>
            <form action={logout}><button type="submit">Sign out</button></form>
            <span className="foot-year">{d.today.slice(0, 4)}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
