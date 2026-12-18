'use client';

import { useCallback, useEffect, useState } from 'react';

/** A URL query parameter as state, so drill-downs can be linked and the Back button works in the static export. */
export function useParam(name: string): [string | null, (v: string | null) => void] {
  const [value, setValue] = useState<string | null>(null);
  useEffect(() => {
    const read = () => { setValue(new URLSearchParams(window.location.search).get(name)); };
    read();
    window.addEventListener('popstate', read);
    return () => { window.removeEventListener('popstate', read); };
  }, [name]);
  const set = useCallback((v: string | null) => {
    const u = new URL(window.location.href);
    if (v === null) u.searchParams.delete(name); else u.searchParams.set(name, v);
    window.history.pushState(null, '', u);
    setValue(v);
  }, [name]);
  return [value, set];
}
