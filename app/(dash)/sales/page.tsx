import { loadDashboard } from '@/lib/data';
import { ComboChart, Donut, Switch } from '@/components/charts';
import { $0, CAT, PALETTE, signed0 } from '@/components/fmt';

export const dynamic = 'force-dynamic';

export default async function SalesPage() {
  const d = await loadDashboard();
  const s = d.sales, g = d.settings;
  const cats = s.months.map((x) => x.label);
  const stretchPace = s.cumulative.map((x, i) => Math.round((g.stretchGoal / 12) * (i + 1)));
  const remaining = Math.max(0, g.revenueGoal - s.ytd);
  const top = s.customers.slice(0, 7);
  const rest = s.customers.slice(7).reduce((a, c) => a + c.revenue, 0);
  const donutParts = [...top.map((c, i) => ({ name: c.name, value: c.revenue, color: PALETTE[i % PALETTE.length] })), ...(rest > 0 ? [{ name: 'Everyone else', value: rest, color: '#e3e7ea' }] : [])];
  const ongoingPct = s.ongoingShare ?? 0;

  return (
    <div>
      <section className="hero">
        <div className="wrap">
          <div className="herogrid">
            <div>
              <span className="hero-num tab">{$0(s.ytd)}</span>
              <p className="hero-lbl">Revenue {s.year} to date</p>
            </div>
            <div>
              <span className={`hero-num2 tab ${s.gap >= 0 ? 'up' : 'down'}`}>{signed0(s.gap)}</span>
              <p className="hero-lbl">vs. {$0(g.revenueGoal)} pace ({$0(s.pace)} by today)</p>
            </div>
          </div>
          <div className="progress" aria-label="Progress toward the revenue goal">
            <div className="bar"><span style={{ width: `${Math.min(100, (s.ytd / g.stretchGoal) * 100)}%` }} />
              <i style={{ left: `${(s.pace / g.stretchGoal) * 100}%` }} title="Where you should be today" />
              <em style={{ left: `${(g.revenueGoal / g.stretchGoal) * 100}%` }} />
            </div>
            <div className="plabels"><span>$0</span><span style={{ left: `${(g.revenueGoal / g.stretchGoal) * 100}%` }}>{$0(g.revenueGoal)} goal</span><span>{$0(g.stretchGoal)} stretch</span></div>
          </div>
          <div className="herorow">
            <span><b className="tab">{$0(s.needPerMonth)}</b> a month needed from here</span>
            <span><b className="tab">{$0(s.trailing12)}</b> last 12 months</span>
            <span><b className="tab">{$0(remaining)}</b> left to the goal</span>
          </div>
        </div>
      </section>

      <main className="wrap body">
        <section>
          <h2 className="sec">01 / Revenue against the plan</h2>
          {s.months.length ? (
            <Switch views={[
              { label: 'Monthly', content: (
                <ComboChart ariaLabel="Monthly revenue against the monthly plan" categories={cats}
                  bars={[{ name: 'Revenue', color: CAT.teal, values: s.months.map((x) => x.revenue) }]}
                  refLine={{ value: s.monthlyTarget, label: `Plan ${$0(s.monthlyTarget)}` }} height={280} />
              ) },
              { label: `${s.year} cumulative`, content: (
                <ComboChart ariaLabel="Cumulative revenue this year against goal and stretch pace" categories={s.cumulative.map((x) => x.label)}
                  lines={[
                    { name: 'Actual', color: CAT.teal, values: s.cumulative.map((x) => x.actual) },
                    { name: `${$0(g.revenueGoal)} pace`, color: CAT.ink, values: s.cumulative.map((x) => x.pace), dashed: true },
                    { name: `${$0(g.stretchGoal)} stretch`, color: CAT.grey, values: stretchPace, dashed: true }
                  ]} height={280} />
              ) },
              { label: 'Profit', content: (
                <ComboChart ariaLabel="Monthly revenue, gross profit and net profit" categories={cats}
                  bars={[
                    { name: 'Revenue', color: '#c9d4d0', values: s.months.map((x) => x.revenue) },
                    { name: 'Gross profit', color: CAT.teal, values: s.months.map((x) => x.grossProfit) },
                    { name: 'Net profit', color: CAT.ink, negColor: CAT.red, values: s.months.map((x) => x.netProfit) }
                  ]} height={280} />
              ) }
            ]} />
          ) : <p className="empty">Monthly revenue shows here after the next Xero sync. If the sync warns about the profit and loss report, click Reconnect Xero to approve it.</p>}
        </section>

        <section className="grid2">
          <div className="card">
            <h2 className="sec">02 / Who the revenue comes from</h2>
            {s.customers.length ? (
              <Switch views={[
                { label: 'Bars', content: (
                  <ul className="bars">
                    {s.customers.slice(0, 10).map((x) => (
                      <li key={x.name}>
                        <div className="lbl"><span>{x.name} <small className="typetag">{x.type}</small></span><span className="v tab">{$0(x.revenue)} · {x.share}%</span></div>
                        <div className="track"><div className="fill" style={{ width: `${(x.revenue / s.customers[0].revenue) * 100}%`, background: x.type === 'ongoing' ? CAT.teal : CAT.ink }} /></div>
                      </li>
                    ))}
                  </ul>
                ) },
                { label: 'Donut', content: <Donut parts={donutParts} center={$0(s.customerTotal)} sub={`${s.year} invoiced`} ariaLabel="Share of this year's revenue by customer" /> }
              ]} />
            ) : <p className="empty">Shows once this year has invoices in Xero.</p>}
            {s.flagship ? (
              <p className={`callout${s.flagship.over ? ' hotbox' : ''}`}>
                <b>{s.flagship.name}</b> is <b>{s.flagship.share}%</b> of invoiced revenue this year, against a plan of {s.flagship.target}%.{' '}
                {s.flagship.over ? 'That concentration is above plan; growing the other accounts lowers the risk.' : 'That\u2019s within plan.'}
              </p>
            ) : null}
          </div>

          <div className="card">
            <h2 className="sec">03 / Ongoing vs. project work</h2>
            <p className="note">Target mix: {g.ongoingTargetShare}% ongoing / {100 - g.ongoingTargetShare}% project. Tag customers on the Edit page.</p>
            {s.ongoingShare != null ? (
              <>
                <div className="stack tall" role="img" aria-label={`Ongoing ${ongoingPct}%, project ${Math.round((100 - ongoingPct) * 10) / 10}%`}>
                  <span style={{ width: `${ongoingPct}%`, background: CAT.teal }} />
                  <span style={{ width: `${100 - ongoingPct}%`, background: CAT.ink }} />
                </div>
                <div className="stackmark" style={{ left: `${g.ongoingTargetShare}%` }}>Target</div>
                <ul className="legend">
                  <li><span className="sw" style={{ background: CAT.teal }} /><span className="cat" style={{ color: 'var(--teal)' }}>Ongoing</span><span className="amt">{ongoingPct}%</span></li>
                  <li><span className="sw" style={{ background: CAT.ink }} /><span className="cat">Project</span><span className="amt">{Math.round((100 - ongoingPct) * 10) / 10}%</span></li>
                </ul>
              </>
            ) : <p className="empty">Shows once this year has invoices in Xero.</p>}

            <h2 className="sec" style={{ marginTop: 28 }}>04 / Can the pipeline close the gap?</h2>
            {s.pipelineThisYear != null ? (
              <>
                <div className="gapbars">
                  <div><span>Left to the goal</span><div className="track"><div className="fill" style={{ width: '100%', background: CAT.ink }} /></div><b className="tab">{$0(remaining)}</b></div>
                  <div><span>Weighted pipeline closing {s.year}</span><div className="track"><div className="fill" style={{ width: `${remaining ? Math.min(100, (s.pipelineThisYear / remaining) * 100) : 100}%`, background: CAT.teal }} /></div><b className="tab">{$0(s.pipelineThisYear)}</b></div>
                </div>
                <p className="note">{remaining === 0 ? 'Goal reached.' : s.pipelineThisYear >= remaining ? 'Weighted pipeline covers the rest of the goal.' : `${$0(remaining - s.pipelineThisYear)} still needs to be found beyond what's in the pipeline.`}</p>
              </>
            ) : <p className="empty">Connect HubSpot (see the Pipeline tab) to compare the pipeline with the goal.</p>}
          </div>
        </section>
      </main>
    </div>
  );
}
