'use client';

// Header Live/Sample switch. Live needs a Snowflake connection on the server; without one,
// switching to Live opens setup steps instead (the app never asks for credentials in the browser).
import { Database, FlaskConical, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HOSTED_EXAMPLE } from '@/lib/hosted';
import { type Mode, preferSample, setPreferredMode } from '@/lib/mode';
import { useDialogKeys } from '@/lib/use-dialog-keys';

const REPO = 'https://github.com/sfc-gh-ooral/snow-packs/tree/main/packs/governed-context-layer';

export function ModeChip() {
  const [configured, setConfigured] = useState<boolean>();
  const [mode, setMode] = useState<Mode>();
  const [help, setHelp] = useState(false);
  useDialogKeys(help, () => setHelp(false));

  useEffect(() => {
    const done = (c: boolean) => { setConfigured(c); setMode(c && !preferSample() ? 'live' : 'sample'); };
    if (HOSTED_EXAMPLE) return done(false);
    fetch('/api/mode').then((r) => r.json()).then((j) => done(j.mode === 'live')).catch(() => done(false));
  }, []);
  if (!mode) return null;

  const choose = (next: Mode) => {
    if (next === mode) return;
    if (next === 'live' && !configured) { setHelp(true); return; }
    setPreferredMode(next);
    window.location.reload(); // every screen refetches from the chosen source
  };
  const live = mode === 'live';

  return (
    <>
      <div className="flex items-center rounded-[10px] p-0.5 border" style={{ background: 'var(--surface-2)', borderColor: 'var(--line)' }}
        role="radiogroup" aria-label="Data source">
        {(['sample', 'live'] as const).map((m) => {
          const on = mode === m;
          return (
            <button key={m} role="radio" aria-checked={on} onClick={() => choose(m)}
              title={m === 'sample' ? 'Bundled synthetic data; AI answers are scripted samples' : configured ? 'Data and AI answers from your Snowflake account' : 'Needs a Snowflake connection'}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-xs font-semibold transition-colors"
              style={on ? { background: m === 'live' ? 'var(--accord)' : 'var(--sample)', color: '#0b0e12' } : { color: 'var(--text-2)' }}>
              {m === 'live' ? <Database className="w-3.5 h-3.5" aria-hidden /> : <FlaskConical className="w-3.5 h-3.5" aria-hidden />}
              {m === 'live' ? 'Live' : 'Sample'}
            </button>
          );
        })}
      </div>
      <span className="hidden xl:inline-flex pill pill-quiet mono" title="Environment">{live ? 'env: snowflake' : 'env: sample'}</span>

      {help && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" onClick={() => setHelp(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="live-help-title" className="panel fade-up max-w-lg w-full p-5"
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 mb-3">
              <h2 id="live-help-title" className="text-base font-semibold">Connect Snowflake to use Live mode</h2>
              <button className="btn !px-2" onClick={() => setHelp(false)} aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            {HOSTED_EXAMPLE ? (
              <p className="text-sm text-2">This hosted example runs only on synthetic data in your browser. To use Live mode,
                clone the <a className="underline" href={REPO} target="_blank" rel="noreferrer">repository</a> and follow
                &ldquo;Live mode: deploy to your account&rdquo; in the README.</p>
            ) : (
              <>
                <p className="text-sm text-2 mb-3">No Snowflake connection is configured on this server. For security, the app
                  doesn&apos;t take credentials in the browser. Set them up once on the machine running the app:</p>
                <ol className="text-sm space-y-2 list-decimal pl-5 mb-3">
                  <li>Run <code>sql/setup.sql</code> in a Snowsight worksheet as ACCOUNTADMIN (about 1–6 minutes).</li>
                  <li>Create a key pair and register the public key on your user (steps in <code>.env.example</code>).</li>
                  <li>Copy <code>.env.example</code> to <code>.env.local</code> and fill in:</li>
                </ol>
                <pre className="text-xs rounded-lg p-3 mb-3 overflow-x-auto" style={{ background: 'var(--surface-2)' }}>{`SNOWFLAKE_ACCOUNT=<orgname>-<account_name>
SNOWFLAKE_USERNAME=<YOUR_USER>
SNOWFLAKE_PRIVATE_KEY_PATH=/absolute/path/to/gcl_rsa_key.p8`}</pre>
                <p className="text-sm text-2">Then restart with <code>npm run dev</code> and switch to Live.{' '}
                  <a className="underline" href={`${REPO}#live-mode-deploy-to-your-account`} target="_blank" rel="noreferrer">Full guide</a></p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
