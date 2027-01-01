import { redirect } from 'next/navigation';
import { isSignedIn } from '@/lib/auth';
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
      </div>
    </main>
  );
}
