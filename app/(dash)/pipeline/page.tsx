import { loadDashboard } from '@/lib/data';
import { ComboChart, Switch } from '@/components/charts';
import { $0, CAT } from '@/components/fmt';

export const dynamic = 'force-dynamic';

export default async function PipelinePage() {
  const d = await loadDashboard();
  const p = d.pipeline;

  if (!p) {
    return (
      <div>
        <section className="hero"><div className="wrap"><h1 className="page-title">Pipeline</h1><p className="hero-lbl">Open deals from HubSpot, weighted by stage</p></div></section>
        <main className="wrap body">
          <section className="card">
            <h2 className="sec">Connect HubSpot</h2>
            <ol className="steps">
              <li>In HubSpot, open <b>Settings → Integrations → Private Apps</b> (it may be listed under <b>Legacy Apps</b>) and create an app named <b>MA Debt</b>.</li>
              <li>Under Scopes, tick <b>crm.objects.deals.read</b> only. Create the app and copy its access token.</li>
              <li>In Vercel → Settings → Environment Variables, add <code>HUBSPOT_TOKEN</code> with that token, then redeploy.</li>
              <li>Click <b>Refresh</b> at the top. Deals show here, and the Sales tab compares the pipeline with your goal.</li>
            </ol>
            <p className="note">The app only reads deals. If Qwilr is connected to HubSpot, accepted Qwilr proposals that update deals will show up here too.</p>
          </section>
        </main>
      </div>
    );
  }

  const gap = Math.max(0, d.settings.revenueGoal - d.sales.ytd);
  return (
    <div>
      <section className="hero">
        <div className="wrap">
          <div className="herogrid four">
            <div><span className="hero-num2 tab">{$0(p.weighted)}</span><p className="hero-lbl">Weighted pipeline</p></div>
            <div><span className="hero-num2 tab">{$0(p.openTotal)}</span><p className="hero-lbl">Total open · {p.count} deals</p></div>
            <div><span className="hero-num2 tab">{$0(p.wonYtd)}</span><p className="hero-lbl">Won {d.today.slice(0, 4)} · {p.wonYtdCount} deals</p></div>
            <div><span className="hero-num2 tab">{gap ? `${Math.round((p.weighted / gap) * 100)}%` : '—'}</span><p className="hero-lbl">Of the remaining goal covered</p></div>
          </div>
        </div>
      </section>

      <main className="wrap body">
        <section className="grid2">
          <div className="card">
            <h2 className="sec">01 / By stage</h2>
            <Switch views={[
              { label: 'Weighted', content: (
                <ul className="bars">{p.byStage.map((s) => (
                  <li key={s.stage}><div className="lbl"><span>{s.stage} <small className="typetag">{s.count}</small></span><span className="v tab">{$0(s.weighted)}</span></div>
                    <div className="track"><div className="fill" style={{ width: `${(s.weighted / Math.max(1, ...p.byStage.map((x) => x.weighted))) * 100}%`, background: CAT.teal }} /></div></li>
                ))}</ul>
              ) },
              { label: 'Total', content: (
                <ul className="bars">{p.byStage.map((s) => (
                  <li key={s.stage}><div className="lbl"><span>{s.stage} <small className="typetag">{s.count}</small></span><span className="v tab">{$0(s.total)}</span></div>
                    <div className="track"><div className="fill" style={{ width: `${(s.total / Math.max(1, ...p.byStage.map((x) => x.total))) * 100}%`, background: CAT.ink }} /></div></li>
                ))}</ul>
              ) }
            ]} />
          </div>
          <div className="card">
            <h2 className="sec">02 / Expected to close</h2>
            <ComboChart ariaLabel="Pipeline by expected close month, total and weighted" categories={p.byMonth.map((m) => m.label)}
              bars={[{ name: 'Total', color: '#c9d4d0', values: p.byMonth.map((m) => m.total) }, { name: 'Weighted', color: CAT.teal, values: p.byMonth.map((m) => m.weighted) }]}
              refLine={{ value: d.sales.monthlyTarget, label: 'Monthly plan' }} height={250} />
            <p className="note">&ldquo;Overdue&rdquo; means the close date has passed but the deal is still open. Worth updating in HubSpot.</p>
          </div>
        </section>

        <section>
          <h2 className="sec">03 / Top deals</h2>
          <div className="tablewrap">
            <table>
              <thead><tr><th>Deal</th><th>Stage</th><th>Close date</th><th className="r">Amount</th><th className="r">Odds</th><th className="r">Weighted</th></tr></thead>
              <tbody>
                {p.top.map((x, i) => (
                  <tr key={`${x.name}-${i}`}>
                    <td>{x.name}</td><td className="soft">{x.stage}</td>
                    <td className={x.closeDate && x.closeDate < d.today ? 'hot' : 'soft'}>{x.closeDate || '—'}</td>
                    <td className="r">{$0(x.amount)}</td><td className="r soft">{Math.round(x.probability * 100)}%</td><td className="r bal">{$0(x.weighted)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
