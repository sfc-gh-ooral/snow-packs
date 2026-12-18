'use client';

// App shell: top bar with the Sample/Live switch, the review rail, and the page canvas.
// Below 950 px the rail is hidden and a bottom tab bar carries every screen.
import { CircleHelp, FileCheck2, Fingerprint, LayoutDashboard, ListChecks, Moon, ShieldCheck, Sun, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { type ReactNode, Suspense, useEffect, useState } from 'react';
import { data } from '@/lib/client';
import { useMode } from '@/lib/use-mode';
import { ModeSwitch } from './ModeChip';
import { formatDate } from './ui';

export const QUEUES = [
  { code: 'OWNERLESS_ACCESS', label: 'Ownerless access' },
  { code: 'STALE_LEAVER_ACCESS', label: 'Stale leaver access' },
  { code: 'WEAK_AUTHENTICATION', label: 'Weak authentication' },
  { code: 'EXCESSIVE_ACCESS', label: 'Excessive access' },
  { code: 'POOR_DESCRIPTION', label: 'Poor descriptions' },
];

const NAV = [
  { href: '/', label: 'Overview', rail: 'Control room', icon: LayoutDashboard },
  { href: '/queue/', label: 'Remediation', rail: 'Work queue', icon: ListChecks },
  { href: '/identity/', label: 'Identity 360', rail: 'Identity 360', icon: UserRound },
  { href: '/decisions/', label: 'Decision log', rail: 'Decision log', icon: FileCheck2 },
];
const norm = (p: string) => (p.endsWith('/') ? p : `${p}/`).replace(new RegExp('^' + (process.env.NEXT_PUBLIC_BASE_PATH ?? '/try')), '') || '/';

function ThemeToggle() {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    const saved = localStorage.getItem('igh-theme');
    const isDark = saved ? saved === 'dark' : !window.matchMedia('(prefers-color-scheme: light)').matches;
    setDark(isDark);
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  }, []);
  const flip = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    localStorage.setItem('igh-theme', next ? 'dark' : 'light');
  };
  return <button className="icon-button" onClick={flip} aria-label="Toggle color theme">{dark ? <Sun size={17} /> : <Moon size={17} />}</button>;
}

function Rail() {
  const path = norm(usePathname());
  const queue = useSearchParams().get('use_case');
  const mode = useMode();
  const [openCount, setOpenCount] = useState<number>();
  const [asOf, setAsOf] = useState<string>();
  useEffect(() => {
    data.overview().then((o) => { setOpenCount(o.open_findings); setAsOf(o.mode.as_of_date); }).catch(() => undefined);
  }, [path]);
  return (
    <aside className="side-rail">
      <div className="rail-section">
        <span className="rail-label">Review surface</span>
        {NAV.map(({ href, rail, icon: Icon }) => (
          <Link key={href} href={href} className={path === href && !(href === '/queue/' && queue) ? 'rail-link active' : 'rail-link'}>
            <Icon size={16} /> {rail}{href === '/queue/' && <span className="rail-count">{openCount ?? '—'}</span>}
          </Link>
        ))}
      </div>
      <div className="rail-section queue-list">
        <span className="rail-label">Use cases</span>
        {QUEUES.map((item) => <Link key={item.code} href={`/queue/?use_case=${item.code}`} className={queue === item.code ? 'rail-link active' : 'rail-link'}><span className="queue-dot" />{item.label}</Link>)}
      </div>
      <div className="rail-footer"><CircleHelp size={15} /> <span>{mode?.mode === 'live' ? 'Live Snowflake data' : 'Sample data'} · {asOf ? formatDate(asOf) : '—'}</span></div>
    </aside>
  );
}

function TopNav() {
  const path = norm(usePathname());
  return (
    <nav className="primary-nav" aria-label="Primary navigation">
      {NAV.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={path === href ? 'nav-button active' : 'nav-button'}><Icon size={16} />{label}</Link>)}
    </nav>
  );
}

// Below 950 px the top navigation and rail are hidden, so every screen is reachable from a bottom tab bar.
function TabBar() {
  const path = norm(usePathname());
  return (
    <nav className="tab-bar" aria-label="Screens">
      {NAV.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={path === href ? 'tab-link active' : 'tab-link'} aria-current={path === href ? 'page' : undefined}><Icon size={18} /><span>{label}</span></Link>)}
    </nav>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <Link href="/" className="brand" aria-label="Go to overview">
          <span className="brand-mark"><ShieldCheck size={22} /></span>
          <span><strong>Identity Governance</strong><small>HYGIENE CONSOLE</small></span>
        </Link>
        <TopNav />
        <div className="topbar-actions">
          <ModeSwitch />
          <ThemeToggle />
          <span className="avatar" aria-label="Reviewer"><span><Fingerprint size={14} /></span></span>
        </div>
      </header>
      <div className="workspace">
        <Suspense fallback={<aside className="side-rail" />}><Rail /></Suspense>
        <main className="main-content">{children}</main>
      </div>
      <TabBar />
    </div>
  );
}
