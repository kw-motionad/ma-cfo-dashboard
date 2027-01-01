'use client';

import { useActionState } from 'react';
import { login } from '../actions';

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action}>
      <p className="tag">Business debt dashboard</p>
      <input type="password" name="password" placeholder="Password" autoComplete="current-password" required autoFocus />
      <button type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
      {state?.error ? <p className="err" role="alert">{state.error}</p> : null}
    </form>
  );
}
