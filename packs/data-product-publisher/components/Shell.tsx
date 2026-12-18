'use client';

// App frame: wordmark, four tabs and the Sample/Live switch in one top bar. On phones the tabs
// move to a scrolling strip under the bar.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ModeChip } from './ModeChip';

const TABS = [
  { href: '/', label: 'Catalog' },
  { href: '/package', label: 'Package & publish' },
  { href: '/preview', label: 'Consumer preview' },
  { href: '/usage', label: 'Usage & revenue' },
];

export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#0B6B57" />
      <rect x="7" y="17" width="14" height="7" rx="2" fill="#FFFFFF" opacity=".55" />
      <rect x="9.5" y="12" width="14" height="7" rx="2" fill="#FFFFFF" opacity=".78" />
      <rect x="12" y="7" width="14" height="7" rx="2" fill="#FFFFFF" />
    </svg>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));
  const nav = TABS.map((t) => (
    <Link key={t.href} href={t.href} className="tab" aria-current={active(t.href) ? 'page' : undefined}>{t.label}</Link>
  ));
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center gap-2 sm:gap-4">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 no-underline min-w-0">
            <Mark />
            <span className="leading-tight">
              <span className="block text-[13.5px] sm:text-[15px] font-semibold whitespace-nowrap">Data Product Publisher</span>
              <span className="hidden sm:block text-xs muted">Northwind Data · provider workspace</span>
            </span>
          </Link>
          <nav aria-label="Main" className="hidden lg:flex items-center gap-1 mx-auto">{nav}</nav>
          <div className="ml-auto lg:ml-0 shrink-0"><ModeChip /></div>
        </div>
        <nav aria-label="Main (mobile)" className="lg:hidden flex gap-1 overflow-x-auto px-3 pb-2">{nav}</nav>
      </header>
      <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 py-6 sm:py-8">{children}</main>
      <footer className="border-t text-xs muted" style={{ borderColor: 'var(--border)' }}>
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap gap-x-6 gap-y-1">
          <span>Synthetic data. Northwind Data, its issuers and its consumers are fictional.</span>
          <span>Illustrative example, not an official Snowflake product; not investment, pricing or legal advice.</span>
        </div>
      </footer>
    </div>
  );
}
