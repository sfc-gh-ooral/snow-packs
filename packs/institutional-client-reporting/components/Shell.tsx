'use client';

// App frame: a dark left rail (wordmark, sections, client picker, Sample/Live switch) on desktop;
// on phones a top bar with a scrolling section strip.
import { Building2, FileSignature, LayoutDashboard, Send } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CLIENTS } from '@/lib/clients';
import { isClientId } from '@/lib/icr-data';
import { ClientProvider, useClient } from './ClientContext';
import { ModeChip } from './ModeChip';

const NAV = [
  { href: '/', label: 'Firm view', icon: LayoutDashboard },
  { href: '/client/', label: 'Client view', icon: Building2 },
  { href: '/letter/', label: 'Quarterly letter', icon: FileSignature },
  { href: '/deliver/', label: 'Deliver', icon: Send },
];

export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="5" fill="#8A2433" />
      <rect x="8" y="7" width="15" height="19" rx="1.5" fill="#FFFFFF" />
      <rect x="10.5" y="9" width="13" height="17" rx="1" fill="#F0D6DA" opacity=".9" />
      <rect x="8" y="7" width="3" height="19" fill="#5E1622" />
      <path d="M14 13h6M14 16h6M14 19h4" stroke="#8A2433" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function ClientPicker({ compact = false }: { compact?: boolean }) {
  const { client, setClient } = useClient();
  return (
    <label className={compact ? 'flex items-center gap-2 min-w-0' : 'block'}>
      <span className={compact ? 'sr-only' : 'block text-[11px] uppercase tracking-[.12em] font-semibold mb-1.5'} style={{ color: 'var(--rail-2)' }}>Client</span>
      <select value={client} onChange={(e) => isClientId(e.target.value) && setClient(e.target.value)}
        className="w-full min-w-0 text-[13px] rounded px-2 py-1.5" aria-label="Client"
        style={{ background: compact ? 'var(--surface)' : 'rgba(255,255,255,.07)', color: compact ? 'var(--ink)' : 'var(--rail-ink)', border: `1px solid ${compact ? 'var(--border)' : 'rgba(255,255,255,.16)'}` }}>
        {CLIENTS.map((c) => <option key={c.id} value={c.id} style={{ color: '#16202A' }}>{c.id} · {c.short}</option>)}
      </select>
    </label>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const norm = path.endsWith('/') ? path : path + '/';
  const active = (href: string) => (href === '/' ? norm === '/' : norm.startsWith(href));
  const clientScreen = norm !== '/';
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden lg:flex flex-col w-[248px] shrink-0 sticky top-0 h-screen p-4 gap-6" style={{ background: 'var(--rail)', color: 'var(--rail-ink)' }}>
        <Link href="/" className="flex items-center gap-2.5 no-underline px-1">
          <Mark />
          <span className="leading-tight">
            <span className="block serif text-[17px]">Institutional Client</span>
            <span className="block serif text-[17px] -mt-0.5">Reporting</span>
          </span>
        </Link>
        <nav aria-label="Main" className="flex flex-col gap-0.5">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="rail-link" aria-current={active(href) ? 'page' : undefined}><Icon className="w-4 h-4" aria-hidden />{label}</Link>
          ))}
        </nav>
        <div><ClientPicker /></div>
        <div className="mt-auto space-y-3">
          <ModeChip />
          <p className="text-[11px] leading-snug" style={{ color: 'var(--rail-2)' }}>Fernhollow Asset Management · as of 16 Oct 2026, performance through 30 Sep 2026</p>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden sticky top-0 z-30" style={{ background: 'var(--rail)', color: 'var(--rail-ink)' }}>
          <div className="px-4 h-14 flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 no-underline min-w-0"><Mark size={26} />
              <span className="serif text-[15px] whitespace-nowrap overflow-hidden text-ellipsis">Institutional Client Reporting</span></Link>
            <div className="ml-auto shrink-0"><ModeChip /></div>
          </div>
        </header>
        <nav aria-label="Main (mobile)" className="lg:hidden flex gap-1 overflow-x-auto px-2 border-b" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          {NAV.map(({ href, label }) => <Link key={href} href={href} className="strip-link" aria-current={active(href) ? 'page' : undefined}>{label}</Link>)}
        </nav>
        {clientScreen && <div className="lg:hidden px-4 pt-3"><ClientPicker compact /></div>}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-7 py-6 sm:py-8">{children}</main>
        <footer className="border-t text-xs muted" style={{ borderColor: 'var(--border)' }}>
          <div className="max-w-[1280px] mx-auto px-4 sm:px-7 py-4 flex flex-wrap gap-x-6 gap-y-1">
            <span>Synthetic data. Fernhollow Asset Management, its clients, issuers and indexes are fictional.</span>
            <span>Illustrative example, not an official Snowflake product. Simplified performance methods; not GIPS-compliant, not investment advice.</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return <ClientProvider><Frame>{children}</Frame></ClientProvider>;
}
