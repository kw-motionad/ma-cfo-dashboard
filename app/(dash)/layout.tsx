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
  let d: Awaited<ReturnType<typeof loadDashboard>>;
  try {
    d = await loadDashboard();
  } catch (e) {
    return <SetupError message={e instanceof Error ? e.message : String(e)} />;
  }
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
        {d.xeroConnected && d.lastSync && !d.lastSync.ok ? <p className="banner bad">Last sync failed ({when(d.lastSync.ran_at)}): {d.lastSync.message}</p> : null}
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

function SetupError({ message }: { message: string }) {
  const m = message.toLowerCase();
  const hint = /supabase_url|service_role_key must be set/.test(m)
    ? 'SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in Vercel. Add both, then redeploy.'
    : /invalid api key|jwt|unauthorized|401|invalid.*key|no api key/.test(m)
    ? 'Supabase rejected the key. SUPABASE_SERVICE_ROLE_KEY must be the secret (service_role) key from Supabase → Project Settings → API keys — not the anon/publishable key — and SUPABASE_URL must be https://shdykpzeoswskergcrwd.supabase.co.'
    : /does not exist|relation|schema cache|could not find the table/.test(m)
    ? 'A database table is missing. Run supabase/schema.sql (and the files in supabase/migrations) in the Supabase SQL Editor for the ma-cfo project.'
    : /fetch failed|enotfound|getaddrinfo|network/.test(m)
    ? 'The app couldn\'t reach Supabase. Check SUPABASE_URL is exactly https://shdykpzeoswskergcrwd.supabase.co and the project isn\'t paused.'
    : 'Check the Supabase settings in Vercel, then redeploy.';
  return (
    <main className="login">
      <div style={{ maxWidth: 560 }}>
        <div className="brand" style={{ marginBottom: 20 }}><img src="/ma-sun.png" alt="" width={30} height={30} /><span>MOTION ADRENALINE</span></div>
        <p className="tag">The dashboard can&apos;t load its data</p>
        <p style={{ fontSize: 18, lineHeight: 1.5, margin: '10px 0' }}>{hint}</p>
        <p className="small-light">Error: {message.slice(0, 300)}</p>
        <form action={logout} style={{ marginTop: 18 }}><button className="btn ghost" type="submit">Sign out</button></form>
      </div>
    </main>
  );
}
