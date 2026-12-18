'use client';

import { FileText, Gauge, Landmark, MessageSquareText, Moon, Sun } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ModeChip } from './ModeChip';

const TABS = [
  { href: '/', label: 'Funds and pipeline', icon: Landmark },
  { href: '/documents/', label: 'Document intake', icon: FileText },
  { href: '/monitoring/', label: 'Portfolio monitoring', icon: Gauge },
  { href: '/ask/', label: 'Ask the deal room', icon: MessageSquareText },
];

function ThemeToggle() {
  const [dark, setDark] = useState<boolean>();
  useEffect(() => { setDark(document.documentElement.classList.contains('dark')); }, []);
  if (dark === undefined) return null;
  const flip = () => {
    const next = !dark; setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('pmdr-theme', next ? 'dark' : 'light');
  };
  return (
    <button onClick={flip} className="p-1.5" style={{ color: 'var(--bar-dim)' }} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname().replace(/\/?$/, '/');
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40" style={{ background: 'var(--bar)', color: 'var(--bar-ink)' }}>
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 flex items-center gap-4 pt-3">
          <Link href="/" className="flex items-center gap-2.5 no-underline min-w-0">
            <span aria-hidden className="grid place-items-center w-8 h-8 shrink-0 serif text-[15px] font-bold" style={{ border: '1px solid #d8b26a', color: '#d8b26a' }}>PM</span>
            <span className="serif text-[17px] leading-tight truncate">Private Markets Deal Room</span>
          </Link>
          <span className="hidden md:inline text-[11px] tracking-[.12em] uppercase" style={{ color: 'var(--bar-dim)' }}>Synthetic data</span>
          <div className="ml-auto flex items-center gap-2 shrink-0"><ThemeToggle /><ModeChip /></div>
        </div>
        <nav className="max-w-[1320px] mx-auto px-2 sm:px-4 tabs" aria-label="Screens">
          {TABS.map(({ href, label, icon: Icon }) => {
            const on = href === '/' ? path === '/' : path.startsWith(href);
            return (
              <Link key={href} href={href} className="tab inline-flex items-center gap-1.5" aria-current={on ? 'page' : undefined}>
                <Icon className="w-3.5 h-3.5" aria-hidden />{label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-6 fade-up">{children}</main>
      <footer className="border-t text-xs muted" style={{ borderColor: 'var(--rule)' }}>
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap gap-x-4 gap-y-1">
          <span>Private Markets Deal Room · an illustrative Snowflake example on synthetic data.</span>
          <span>Not investment, legal, or valuation advice. Fund metrics are simplified.</span>
        </div>
      </footer>
    </div>
  );
}
