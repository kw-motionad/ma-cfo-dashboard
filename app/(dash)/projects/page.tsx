import { loadDashboard } from '@/lib/data';
import { loadProjects, summarize, STATUSES, STATUS_LABEL, type Project } from '@/lib/projects';
import { $0 } from '@/components/fmt';
import { addProject, deleteProject, setStatus, updateProject } from './actions';

export const dynamic = 'force-dynamic';

const OPEN = ['active', 'on_hold', 'pitching'];

function Fields({ p }: { p?: Project }) {
  return (
    <div className="fields">
      <label>Project<input name="name" defaultValue={p?.name} placeholder="e.g. STIHL spring launch spot" required maxLength={120} /></label>
      <label>Client<input name="client" defaultValue={p?.client} placeholder="e.g. STIHL" maxLength={120} /></label>
      <label>Type
        <select name="kind" defaultValue={p?.kind ?? 'project'}><option value="project">Project</option><option value="ongoing">Ongoing / retainer</option></select>
      </label>
      <label>Status
        <select name="status" defaultValue={p?.status ?? 'active'}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
      </label>
      <label>Budget ($)<input name="budget" inputMode="decimal" defaultValue={p ? p.budget.toFixed(2) : ''} placeholder="0.00" /></label>
      <label>Billed so far ($)<input name="billed" inputMode="decimal" defaultValue={p ? p.billed.toFixed(2) : ''} placeholder="0.00" /><small>Typed in for now; fills from QuickBooks later.</small></label>
      <label>Start<input name="start_date" type="date" defaultValue={p?.start_date ?? ''} /></label>
      <label>Due<input name="due_date" type="date" defaultValue={p?.due_date ?? ''} /></label>
      <label className="span3">Notes<textarea name="notes" rows={2} defaultValue={p?.notes} maxLength={2000} /></label>
    </div>
  );
}

function Row({ p, today }: { p: Project; today: string }) {
  const left = Math.max(0, p.budget - p.billed);
  const pctBilled = p.budget > 0 ? Math.min(100, Math.round((p.billed / p.budget) * 100)) : 0;
  const late = p.status === 'active' && p.due_date && p.due_date < today;
  return (
    <details className="loan proj" id={`p${p.id}`}>
      <summary>
        <span className="proj-main"><b>{p.name}</b><span className="soft">{p.client || 'No client'}{p.kind === 'ongoing' ? ' · ongoing' : ''}</span></span>
        <span className={`pstat ${p.status}`}>{STATUS_LABEL[p.status]}</span>
        <span className="proj-bar" title={`${pctBilled}% billed`}><i style={{ width: `${pctBilled}%` }} /></span>
        <span className="r tab">{$0(p.billed)} <span className="soft">of {$0(p.budget)}</span></span>
        <span className="r tab soft">{$0(left)} left</span>
        <span className={`r soft${late ? ' late' : ''}`}>{p.due_date ? `${late ? 'Overdue · ' : 'Due '}${p.due_date}` : '—'}</span>
      </summary>
      <div className="proj-body">
        <form action={setStatus} className="inline">
          <input type="hidden" name="id" value={p.id} />
          {STATUSES.map((s) => <button key={s} type="submit" name="status" value={s} className={`chip${p.status === s ? ' on' : ''}`}>{STATUS_LABEL[s]}</button>)}
        </form>
        <form action={updateProject} className="loanform">
          <input type="hidden" name="id" value={p.id} />
          <Fields p={p} />
          <div className="actions"><button className="btn" type="submit">Save project</button></div>
        </form>
        <form action={deleteProject} className="inline del">
          <input type="hidden" name="id" value={p.id} />
          <label className="small"><input type="checkbox" name="confirm" value="yes" /> Delete this project permanently</label>
          <button className="btn light" type="submit">Delete</button>
        </form>
      </div>
    </details>
  );
}

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const [d, { projects, missing }] = await Promise.all([loadDashboard(), loadProjects()]);
  const s = summarize(projects, d.today);
  const open = projects.filter((p) => OPEN.includes(p.status));
  const closed = projects.filter((p) => !OPEN.includes(p.status));

  return (
    <div>
      <section className="hero">
        <div className="wrap">
          <div className="herogrid four">
            <div><span className="hero-num2 tab">{s.activeCount}</span><p className="hero-lbl">Active projects{s.overdueCount ? ` · ${s.overdueCount} overdue` : ''}</p></div>
            <div><span className="hero-num2 tab">{$0(s.budget)}</span><p className="hero-lbl">Budget on open work</p></div>
            <div><span className="hero-num2 tab">{$0(s.leftToBill)}</span><p className="hero-lbl">Left to bill</p></div>
            <div><span className="hero-num2 tab">{$0(s.pitchingValue)}</span><p className="hero-lbl">Pitching · {s.pitchingCount} projects</p></div>
          </div>
        </div>
      </section>
      <main className="wrap body">
        {q.error ? <p className="banner bad" role="alert">{q.error}</p> : null}
        {q.saved ? <p className="banner">Saved {q.saved}.</p> : null}
        {missing ? <p className="banner warn">Projects can&apos;t be saved until the database update (<code>005_projects.sql</code>) is run in Supabase.</p> : null}

        <section>
          <h2 className="sec">01 / Open work</h2>
          <p className="small">Projects live here, not in Xero or QuickBooks, so they carry over when the books move. Click a project to edit it.</p>
          {open.length ? <div className="projlist">{open.map((p) => <Row key={p.id} p={p} today={d.today} />)}</div>
            : <p className="empty">No open projects yet. Add your first one below.</p>}
        </section>

        <section id="add">
          <h2 className="sec">02 / Add a project</h2>
          <form action={addProject} className="loanform">
            <Fields />
            <div className="actions"><button className="btn" type="submit">Add project</button></div>
          </form>
        </section>

        {closed.length ? (
          <section>
            <h2 className="sec">03 / Done and cancelled</h2>
            <div className="projlist">{closed.map((p) => <Row key={p.id} p={p} today={d.today} />)}</div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
