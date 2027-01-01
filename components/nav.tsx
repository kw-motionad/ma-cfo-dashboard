'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/', label: 'Overview' },
  { href: '/sales', label: 'Sales' },
  { href: '/cash', label: 'Cash' },
  { href: '/debt', label: 'Debt' },
  { href: '/pipeline', label: 'Pipeline' },
  { href: '/projects', label: 'Projects' }
];

export default function Nav() {
  const path = usePathname();
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));
  return (
    <nav className="tabs" aria-label="Dashboard sections">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className={active(t.href) ? 'on' : ''} aria-current={active(t.href) ? 'page' : undefined}>{t.label}</Link>
      ))}
      <Link href="/settings" className={`edit${path.startsWith('/settings') || path.startsWith('/loans') ? ' on' : ''}`}>Edit</Link>
    </nav>
  );
}
