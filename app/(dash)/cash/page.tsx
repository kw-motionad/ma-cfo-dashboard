import { loadDashboard } from '@/lib/data';
import { ComboChart, Switch } from '@/components/charts';
import { $, $0, CAT, months, signed0 } from '@/components/fmt';

export const dynamic = 'force-dynamic';

const AGING_COLORS = ['#8fb3a8', '#4a7a6d', '#5f6a72', '#2a2e32', '#c62828'];

export default async function CashPage() {
  const d = await loadDashboard();
  const { cash: c, forecast: f, aging: a, settings: g } = d;
  const mcats = c.months.map((x) => x.label);

  return (
    <div>
      <section className="hero">
        <div className="wrap">
          <div className="herogrid four">
            <div><span className="hero-num2 tab">{$0(c.cash)}</span><p className="hero-lbl">Cash in the bank</p></div>
            <div>
              <span className="hero-num2 tab">{c.runwayMonths == null ? (!c.months.length ? '—' : c.avgNet >= 0.05 * c.avgOut ? 'Growing' : 'Break-even') : months(c.runwayMonths)}</span>
              <p className="hero-lbl">{c.runwayMonths == null ? (c.avgNet >= 0.05 * c.avgOut ? 'Runway · cash rose on average' : 'Runway · cash in ≈ cash out') : 'Runway at current burn'}</p>
            </div>
            <div>
              <span className={`hero-num2 tab ${c.avgNet >= 0 ? 'up' : 'down'}`}>{c.months.length ? signed0(c.avgNet) : '—'}</span>
              <p className="hero-lbl">Net cash per month · last 3 months</p>
            </div>
            <div><span className="hero-num2 tab">{months(c.coverageMonths)}</span><p className="hero-lbl">Of spending covered by cash</p></div>
          </div>
          <div className="herorow">
            <span><b className="tab">{$0(c.avgIn)}</b> in / <b className="tab">{$0(c.avgOut)}</b> out, monthly average</span>
            <span><b className="tab">{$0(c.monthlyFixed)}</b> fixed costs and loan payments a month</span>
          </div>
        </div>
      </section>

      <main className="wrap body">
        <section id="flow">
          <h2 className="sec">01 / Cash in and out, by month</h2>
          {c.months.length ? (
            <Switch views={[
              { label: 'In vs. out', content: (
                <ComboChart ariaLabel="Cash received and spent by month" categories={mcats}
                  bars={[{ name: 'Cash in', color: CAT.teal, values: c.months.map((x) => x.received) }, { name: 'Cash out', color: CAT.ink, values: c.months.map((x) => x.spent) }]} height={270} />
              ) },
              { label: 'Net', content: (
                <ComboChart ariaLabel="Net cash flow by month" categories={mcats}
                  bars={[{ name: 'Net cash', color: CAT.teal, negColor: CAT.red, values: c.months.map((x) => x.net) }]} height={270} />
              ) },
              { label: 'Balance', content: (
                <ComboChart ariaLabel="Month-end bank balance" categories={mcats}
                  lines={[{ name: 'Closing balance', color: CAT.ink, values: c.months.map((x) => x.closing) }]}
                  refLine={{ value: g.minCash, label: 'Minimum' }} height={270} />
              ) }
            ]} />
          ) : <p className="empty">Monthly cash flow shows here after the next Xero sync. If the sync warns about the bank summary, click Reconnect Xero to approve it.</p>}
          <p className="note">The current month is partial. Runway and averages use the last three complete months.</p>
        </section>

        <section id="forecast">
          <div className="toolbar">
            <h2 className="sec">02 / Next 13 weeks</h2>
            <a className="btn light" href="/settings#recurring">Edit recurring costs</a>
          </div>
          <p className="note">
            Starts at today&apos;s cash. Customer invoices land on their due date (overdue ones in week 2), bills on their due date (overdue ones in week 1),
            recurring costs on their schedule and loan payments on the 1st. {d.recurring.length ? '' : <b>Add payroll, rent and software on the Edit page so this is complete.</b>}
          </p>
          <Switch views={[
            { label: 'Balance', content: (
              <ComboChart ariaLabel="Projected weekly cash balance" categories={f.weeks.map((w) => w.label)}
                lines={[{ name: 'Projected balance', color: CAT.ink, values: f.weeks.map((w) => w.balance) }]}
                refLine={{ value: g.minCash, label: `Minimum ${$0(g.minCash)}` }} height={270} />
            ) },
            { label: 'In & out', content: (
              <ComboChart ariaLabel="Projected weekly cash in and out" categories={f.weeks.map((w) => w.label)}
                bars={[{ name: 'Coming in', color: CAT.teal, values: f.weeks.map((w) => w.inflow) }, { name: 'Going out', color: CAT.ink, values: f.weeks.map((w) => w.outflow) }]} height={270} />
            ) }
          ]} />
          <details className="more">
            <summary>Week by week ({$0(f.totalIn)} in, {$0(f.totalOut)} out over 13 weeks)</summary>
            <div className="tablewrap">
              <table>
                <thead><tr><th>Week of</th><th className="r">In</th><th className="r">Out</th><th className="r">Balance</th><th>Biggest items</th></tr></thead>
                <tbody>
                  {f.weeks.map((w) => (
                    <tr key={w.start}>
                      <td>{w.label}</td><td className="r soft">{$0(w.inflow)}</td><td className="r soft">{$0(w.outflow)}</td>
                      <td className={`r bal${w.balance < g.minCash ? ' hot' : ''}`}>{$0(w.balance)}</td>
                      <td className="notes">{w.lines.slice(0, 3).map((l) => `${l.name} ${l.amount >= 0 ? '+' : '−'}${$0(Math.abs(l.amount))}`).join(' · ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>

        <section id="aging">
          <h2 className="sec">03 / Who owes you</h2>
          <p className="headline">{$0(a.total)} unpaid · <span className={a.overdue > 0 ? 'down' : ''}>{$0(a.overdue)} past due</span></p>
          {a.total > 0 ? (
            <>
              <div className="stack tall" role="img" aria-label="Unpaid invoices by how overdue they are">
                {a.buckets.map((b, i) => b.amount > 0 ? <span key={b.label} style={{ width: `${(b.amount / a.total) * 100}%`, background: AGING_COLORS[i] }} title={`${b.label}: ${$(b.amount)}`} /> : null)}
              </div>
              <ul className="legend">
                {a.buckets.map((b, i) => (
                  <li key={b.label}><span className="sw" style={{ background: AGING_COLORS[i] }} /><span className="cat">{b.label}</span><span className="amt tab">{$0(b.amount)}</span><span className="dim">{b.count}</span></li>
                ))}
              </ul>
              <div className="tablewrap">
                <table>
                  <thead><tr><th>Customer</th><th className="r">Unpaid</th><th className="r">Past due</th><th className="r">Oldest</th><th className="r">Invoices</th></tr></thead>
                  <tbody>
                    {a.debtors.slice(0, 12).map((x) => (
                      <tr key={x.name}>
                        <td>{x.name}</td><td className="r bal">{$(x.total)}</td>
                        <td className={`r${x.overdue > 0 ? ' hot' : ' soft'}`}>{$(x.overdue)}</td>
                        <td className="r soft">{x.oldestDays ? `${x.oldestDays} days late` : 'On time'}</td><td className="r soft">{x.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : <p className="empty">No unpaid customer invoices in the last sync.</p>}
        </section>

        {d.snapshot?.billsOpen?.length ? (
          <section>
            <h2 className="sec">04 / Bills to pay</h2>
            <div className="tablewrap">
              <table>
                <thead><tr><th>Supplier</th><th>Due</th><th className="r">Amount</th></tr></thead>
                <tbody>
                  {[...d.snapshot.billsOpen].sort((x, y) => (x.due || '').localeCompare(y.due || '')).slice(0, 15).map((b, i) => (
                    <tr key={`${b.name}-${i}`}><td>{b.name}</td><td className={b.due && b.due < d.today ? 'hot' : 'soft'}>{b.due || '—'}</td><td className="r bal">{$(b.amount)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
