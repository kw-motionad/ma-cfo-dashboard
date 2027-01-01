import { loadDashboard } from '@/lib/data';
import { $, $0 } from '@/components/fmt';
import { addRecurring, removeRecurring, saveGoals, setCustomerType } from './actions';

export const dynamic = 'force-dynamic';

const CADENCE_LABEL: Record<string, string> = { weekly: 'Every week', biweekly: 'Every 2 weeks', monthly: 'Monthly', quarterly: 'Quarterly', annual: 'Yearly' };
const PER_MONTH: Record<string, number> = { weekly: 52 / 12, biweekly: 26 / 12, monthly: 1, quarterly: 1 / 3, annual: 1 / 12 };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const d = await loadDashboard();
  const g = d.settings;
  const monthlyRecurring = d.recurring.reduce((a, r) => a + r.amount * (PER_MONTH[r.cadence] || 0), 0);
  const customers = d.sales.customers;

  return (
    <div>
      <section className="hero slim"><div className="wrap"><h1 className="page-title">Edit</h1><p className="hero-lbl">Goals, recurring costs, customers and loans</p></div></section>
      <main className="wrap body">
        {q.error ? <p className="banner bad" role="alert">{q.error}</p> : null}
        {q.saved ? <p className="banner">Saved {q.saved}.</p> : null}

        <section id="goals">
          <h2 className="sec">01 / Goals</h2>
          <form action={saveGoals} className="loanform">
            <div className="fields">
              <label>Revenue goal ($)<input name="revenue_goal" inputMode="decimal" defaultValue={g.revenueGoal.toFixed(2)} /></label>
              <label>Stretch goal ($)<input name="stretch_goal" inputMode="decimal" defaultValue={g.stretchGoal.toFixed(2)} /></label>
              <label>Cash warning level ($)<input name="min_cash" inputMode="decimal" defaultValue={g.minCash.toFixed(2)} /><small>The 13-week forecast flags weeks below this.</small></label>
              <label>Flagship client<input name="flagship_name" defaultValue={g.flagshipName} maxLength={80} /></label>
              <label>Flagship planned share (%)<input name="flagship_target_share" inputMode="decimal" defaultValue={g.flagshipTargetShare} /></label>
              <label>Ongoing work target (%)<input name="ongoing_target_share" inputMode="decimal" defaultValue={g.ongoingTargetShare} /></label>
            </div>
            <div className="actions"><button className="btn" type="submit">Save goals</button></div>
          </form>
        </section>

        <section id="recurring">
          <h2 className="sec">02 / Recurring costs</h2>
          <p className="small">Payroll, rent, software and anything else that goes out on a schedule. These feed the 13-week forecast and runway. Currently {$0(monthlyRecurring)} a month.</p>
          {d.recurring.length ? (
            <div className="tablewrap"><table>
              <thead><tr><th>Cost</th><th>How often</th><th>When</th><th className="r">Amount</th><th className="r">Per month</th><th /></tr></thead>
              <tbody>{d.recurring.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td><td className="soft">{CADENCE_LABEL[r.cadence]}</td>
                  <td className="soft">{r.next_date ? `next ${r.next_date}` : r.day_of_month ? `day ${r.day_of_month}` : '1st'}</td>
                  <td className="r bal">{$(r.amount)}</td><td className="r soft">{$0(r.amount * (PER_MONTH[r.cadence] || 0))}</td>
                  <td className="r"><form action={removeRecurring}><input type="hidden" name="id" value={r.id} /><button className="btn light" type="submit">Remove</button></form></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <p className="empty">No recurring costs yet. Add payroll first; it&apos;s usually the biggest.</p>}
          <form action={addRecurring} className="loanform">
            <div className="fields">
              <label>Cost<input name="name" placeholder="e.g. Payroll (Gusto)" required maxLength={80} /></label>
              <label>Amount ($)<input name="amount" inputMode="decimal" placeholder="0.00" required /></label>
              <label>How often
                <select name="cadence" defaultValue="monthly">{Object.entries(CADENCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </label>
              <label>Day of month<input name="day_of_month" inputMode="numeric" placeholder="1–31" /><small>For monthly, quarterly, yearly.</small></label>
              <label>Next date<input name="next_date" type="date" /><small>Needed for weekly and every-2-weeks.</small></label>
            </div>
            <div className="actions"><button className="btn" type="submit">Add cost</button></div>
          </form>
        </section>

        <section id="customers">
          <h2 className="sec">03 / Customers: ongoing or project</h2>
          <p className="small">Sets the ongoing vs. project mix on the Sales tab. {g.flagshipName} counts as ongoing unless you change it.</p>
          {customers.length ? (
            <div className="tablewrap"><table>
              <thead><tr><th>Customer</th><th className="r">Revenue {d.sales.year}</th><th>Type</th></tr></thead>
              <tbody>{customers.map((c) => (
                <tr key={c.name}>
                  <td>{c.name}</td><td className="r soft">{$0(c.revenue)}</td>
                  <td>
                    <form action={setCustomerType} className="inline">
                      <input type="hidden" name="name" value={c.name} />
                      <button type="submit" name="type" value="ongoing" className={`chip${c.type === 'ongoing' ? ' on' : ''}`}>Ongoing</button>
                      <button type="submit" name="type" value="project" className={`chip${c.type === 'project' ? ' on' : ''}`}>Project</button>
                    </form>
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <p className="empty">Customers appear here after a Xero sync with this year&apos;s invoices.</p>}
        </section>

        <section>
          <h2 className="sec">04 / Loans and cards</h2>
          <p className="small">Rates, payments, balances and notes for every account, with a change history.</p>
          <div className="actions"><a className="btn" href="/loans">Edit loans</a></div>
        </section>
      </main>
    </div>
  );
}
