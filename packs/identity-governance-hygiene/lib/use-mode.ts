'use client';

// The data source the server is using for this browser: Live only when Snowflake is configured and
// the user hasn't chosen Sample. The hosted example has no server and is always Sample.
import { useEffect, useState } from 'react';
import { HOSTED_EXAMPLE } from './hosted';
import { type Mode, preferSample } from './mode';

let resolved: Promise<{ configured: boolean; mode: Mode }> | undefined;

export function resolveMode() {
  resolved ??= HOSTED_EXAMPLE
    ? Promise.resolve({ configured: false, mode: 'sample' as Mode })
    : fetch('/api/mode').then((r) => r.json()).then((j: { mode: Mode }) => {
        const configured = j.mode === 'live';
        return { configured, mode: (configured && !preferSample() ? 'live' : 'sample') as Mode };
      }).catch(() => ({ configured: false, mode: 'sample' as Mode }));
  return resolved;
}

export function useMode() {
  const [state, setState] = useState<{ configured: boolean; mode: Mode }>();
  useEffect(() => { resolveMode().then(setState); }, []);
  return state;
}
