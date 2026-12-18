'use client';

// App shell: olive left rail (top tab strip on phones), period and "Viewing as" switches, Sample/Live chip.
import { BarChart3, Building2, LineChart, MessageSquareText, NotebookPen } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { Mark } from '@/components/Mark';
import { ModeChip } from '@/components/ModeChip';
import { getPersona, setPersona as savePersona } from '@/lib/mode';
import { DEFAULT_PERIOD, type Persona, PERSONAS, PERIODS, type PeriodKey } from '@/lib/types';

const NAV = [
  { href: '/', label: 'Consolidated', icon: Building2 },
  { href: '/variance', label: 'Budget vs actual', icon: BarChart3 },
  { href: '/outlook', label: 'Outlook', icon: LineChart },
  { href: '/commentary', label: 'Commentary', icon: NotebookPen },
  { href: '/ask', label: 'Ask finance', icon: MessageSquareText },
];

interface Ctx { period: PeriodKey; setPeriod: (p: PeriodKey) => void; persona: Persona; setPersona: (p: Persona) => void; ready: boolean }
const FinanceCtx = createContext<Ctx>({ period: DEFAULT_PERIOD, setPeriod: () => {}, persona: 'cfo', setPersona: () => {}, ready: false });
export const useFinance = () => useContext(FinanceCtx);

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [period, setPeriod] = useState<PeriodKey>(DEFAULT_PERIOD);
  const [persona, setPersonaState] = useState<Persona>('cfo');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Read the saved persona once on mount (localStorage isn't available during the static render).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPersonaState(getPersona());
    setReady(true);
  }, []);
  const setPersona = (p: Persona) => { savePersona(p); setPersonaState(p); };
  const active = (href: string) => (href === '/' ? path === '/' || path.startsWith('/entity') : path.startsWith(href));
  const who = PERSONAS.find((p) => p.key === persona)!;

  return (
    <FinanceCtx.Provider value={{ period, setPeriod, persona, setPersona, ready }}>
      <div className="app">
        <aside className="rail">
          <Link href="/" className="flex items-center gap-2.5 px-4 pt-5 pb-6 rail-brand">
            <Mark />
            <span className="leading-tight"><span className="block font-semibold text-[15px]">CFO Intelligence</span>
              <span className="block text-[11px] rail-dim">Marrowind Financial Group · FY2026</span></span>
          </Link>
          <nav aria-label="Screens" className="rail-nav">
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className={`rail-link ${active(href) ? 'is-active' : ''}`} aria-current={active(href) ? 'page' : undefined}>
                <Icon className="w-4 h-4 shrink-0" aria-hidden />{label}
              </Link>
            ))}
          </nav>
          <div className="rail-foot">
            Synthetic data. Illustrative logic, not a close or consolidation system of record, and not accounting advice.
          </div>
        </aside>

        <div className="main">
          <header className="topbar">
            <div className="seg" role="radiogroup" aria-label="Reporting period">
              {PERIODS.map((p) => (
                <button key={p.key} role="radio" aria-checked={period === p.key} onClick={() => setPeriod(p.key)} title={p.label}>{p.short}</button>
              ))}
            </div>
            <label className="viewas">
              <span className="text-3 text-xs">Viewing as</span>
              <select value={persona} onChange={(e) => setPersona(e.target.value as Persona)} aria-label="Viewing as" title={who.scope}>
                {PERSONAS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>
            <div className="ml-auto"><ModeChip /></div>
          </header>
          {persona === 'uk' && (
            <div className="rap-banner" role="note">Row access policy applied: the UK controller role sees Marrowind Bank UK plc only.</div>
          )}
          <main className="content fade-in" key={path}>{ready ? children : null}</main>
        </div>
      </div>
    </FinanceCtx.Provider>
  );
}
