'use client';

// The client the client-facing screens show. Kept in the URL (?c=C02) and in localStorage, so a
// deep link opens the right client and the choice survives navigation.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isClientId, type ClientId } from '@/lib/icr-data';

const KEY = 'icr-client';
const Ctx = createContext<{ client: ClientId; setClient: (c: ClientId) => void }>({ client: 'C02', setClient: () => {} });

export function ClientProvider({ children }: { children: React.ReactNode }) {
  const [client, setState] = useState<ClientId>('C02');
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('c');
    const saved = window.localStorage.getItem(KEY);
    const pick = isClientId(q) ? q : isClientId(saved) ? saved : null;
    if (pick) setState(pick);
  }, []);
  const setClient = useCallback((c: ClientId) => {
    setState(c);
    window.localStorage.setItem(KEY, c);
    const u = new URL(window.location.href);
    if (u.searchParams.has('c') || u.pathname !== '/') { u.searchParams.set('c', c); window.history.replaceState(null, '', u); }
  }, []);
  return <Ctx.Provider value={{ client, setClient }}>{children}</Ctx.Provider>;
}
export const useClient = () => useContext(Ctx);
