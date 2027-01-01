import Link from 'next/link';
import { loadDashboard } from '@/lib/data';
import { ComboChart } from '@/components/charts';
import { $0, CAT, months, signed0 } from '@/components/fmt';

export const dynamic = 'force-dynamic';

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const d = await loadDashboard();
  const { sales: s, cash: c, forecast: f, aging: a, pipeline: p, model: m } = d;
  const cashNow = d.snapshot?.totals.cash ?? null;
  const last = c.months.length ? c.months[c.months.length - 2] ?? c.months[c.months.length - 1] : null;

  return (
    <div>
      <section className="hero">
        <div className="wrap">
          <div className="herogrid four">
            <div>
              <span className="hero-num2 tab">{$0(cashNow)}</span>
              <p className="hero-lbl">Cash in the bank</p>
            </div>
            <div>
              <span className="hero-num2 tab">{c.runwayMonths == null ? (!c.months.length ? '—' : c.avgNet >= 0.05 * c.avgOut ? 'Growing' : 'Break-even') : months(c.runwayMonths)}</span>
              <p className="hero-lbl">{c.runwayMonths == null && c.months.length ? (c.avgNet >= 0.05 * c.avgOut ? 'Cash is rising' : 'Cash in ≈ cash out') : 'Runway at current burn'}</p>
            </div>
            <div>
              <span className="hero-num2 tab">{$0(s.ytd)}</span>
              <p className="hero-lbl">Revenue {s.year} · <span className={s.gap >= 0 ? 'up' : 'down'}>{signed0(s.gap)} vs pace</span></p>
            </div>
            <div>
              <span className="hero-num2 tab">{$0(m.summary.total)}</span>
              <p className="hero-lbl">Business debt</p>
            </div>
          </div>
        </div>
      </section>

      <main className="wrap body">
        {q.synced ? <p className="banner">Refreshed from Xero{d.pipeline ? ' and HubSpot' : ''}.</p> : null}
        {q.xero === 'connected' ? <p className="banner">Xero is connected and the first sync ran.</p> : null}
        {q.xero === 'sync_failed' ? <p className="banner bad">The refresh failed. The numbers below are from the last good sync.</p> : null}
        {q.xero === 'failed' || q.xero === 'bad_state' || q.xero === 'denied' ? <p className="banner bad">Connecting to Xero didn&apos;t finish. Try Connect Xero again.</p> : null}

        <section className="tiles">
          <Link href="/cash#aging" className="card link">
            <p className="kicker">Owed to you</p>
            <span className="big tab">{$0(a.total)}</span>
            <p className="note"><span className={a.overdue > 0 ? 'down' : ''}>{$0(a.overdue)} past due</span> · {a.debtors.length} customers</p>
          </Link>
          <Link href="/cash#forecast" className="card link">
            <p className="kicker">Lowest cash, next 13 weeks</p>
            <span className={`big tab${f.low && f.low.balance < d.settings.minCash ? ' hot' : ''}`}>{$0(f.low?.balance)}</span>
            <p className="note">{f.low ? `Week of ${f.low.label}` : '—'}{f.belowMin ? ` · ${f.belowMin} weeks under ${$0(d.settings.minCash)}` : ''}</p>
          </Link>
          <Link href="/sales" className="card link">
            <p className="kicker">Needed per month to hit {$0(d.settings.revenueGoal)}</p>
            <span className="big tab">{$0(s.needPerMonth)}</span>
            <p className="note">Plan pace is {$0(s.monthlyTarget)} a month</p>
          </Link>
          <Link href="/pipeline" className="card link">
            <p className="kicker">Weighted pipeline</p>
            <span className="big tab">{p ? $0(p.weighted) : '—'}</span>
            <p className="note">{p ? `${p.count} open deals · ${$0(p.openTotal)} total` : 'Connect HubSpot to see deals'}</p>
          </Link>
        </section>

        <section className="grid2">
          <div className="card">
            <h2 className="sec">Revenue, last 12 months</h2>
            <p className="note">Monthly revenue from Xero against the {$0(s.monthlyTarget)} monthly plan.</p>
            {s.months.length ? (
              <ComboChart ariaLabel="Monthly revenue for the last 12 months against the monthly plan"
                categories={s.months.map((x) => x.label)}
                bars={[{ name: 'Revenue', color: CAT.teal, values: s.months.map((x) => x.revenue) }]}
                refLine={{ value: s.monthlyTarget, label: 'Plan' }} height={230} />
            ) : <p className="empty">Revenue shows here after the next Xero sync.</p>}
          </div>
          <div className="card">
            <h2 className="sec">Cash, next 13 weeks</h2>
            <p className="note">Projected balance from invoices due, bills, recurring costs and loan payments.</p>
            <ComboChart ariaLabel="Projected cash balance by week for the next 13 weeks"
              categories={f.weeks.map((w) => w.label)}
              lines={[{ name: 'Balance', color: CAT.ink, values: f.weeks.map((w) => w.balance) }]}
              refLine={{ value: d.settings.minCash, label: 'Minimum' }} height={230} />
          </div>
        </section>

        <section className="grid2">
          <div className="card">
            <h2 className="sec">Cash in and out</h2>
            <p className="note">Last month: {last ? `${$0(last.received)} in, ${$0(last.spent)} out` : '—'}. <Link href="/cash">See the cash tab</Link></p>
            {c.months.length ? (
              <ComboChart ariaLabel="Net cash flow by month" categories={c.months.map((x) => x.label)}
                bars={[{ name: 'Net cash', color: CAT.teal, negColor: CAT.red, values: c.months.map((x) => x.net) }]} height={200} />
            ) : <p className="empty">Cash flow shows here after the next Xero sync.</p>}
          </div>
          <div className="card">
            <h2 className="sec">Biggest customers this year</h2>
            {s.customers.length ? (
              <ul className="bars">
                {s.customers.slice(0, 6).map((x) => (
                  <li key={x.name}>
                    <div className="lbl"><span>{x.name}</span><span className="v tab">{$0(x.revenue)} · {x.share}%</span></div>
                    <div className="track"><div className="fill" style={{ width: `${(x.revenue / s.customers[0].revenue) * 100}%`, background: x.type === 'ongoing' ? CAT.teal : CAT.ink }} /></div>
                  </li>
                ))}
              </ul>
            ) : <p className="empty">Customer revenue shows here once this year has invoices in Xero.</p>}
          </div>
        </section>
      </main>
    </div>
  );
}
