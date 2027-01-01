import { redirect } from 'next/navigation';
import { isSignedIn, settingsCheck, setupProblem } from '@/lib/auth';
import LoginForm from './form';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await isSignedIn()) redirect('/');
  return (
    <main className="login">
      <div>
        <div className="brand" style={{ marginBottom: 20 }}>
          <img src="/ma-sun.png" alt="" width={30} height={30} />
          <span>MOTION ADRENALINE</span>
        </div>
        <LoginForm />
        {setupProblem() ? <SettingsCheck /> : null}
      </div>
    </main>
  );
}

function SettingsCheck() {
  const c = settingsCheck();
  return (
    <div className="setupcheck">
      <p className="tag">What this deployment can see</p>
      <p className="small-light">Environment: <b>{c.env}</b> · project address: <b>{c.host}</b></p>
      <ul>
        {c.vars.map((v) => (
          <li key={v.name}><span className={v.set ? 'ok' : 'no'}>{v.set ? '✓' : '✗'}</span> {v.name}{v.note ? ` (${v.note})` : ''}</li>
        ))}
      </ul>
      {c.lookalikes.length ? <p className="small-light">Close but not exact names found: {c.lookalikes.map((k) => `"${k}"`).join(', ')}. Rename them to match exactly.</p> : null}
      <p className="small-light">Only names are checked, never values. This list disappears once sign-in is set up.</p>
    </div>
  );
}
