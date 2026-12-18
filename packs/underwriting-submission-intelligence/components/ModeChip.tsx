'use client';

// Header Live/Sample switch. Live needs a Snowflake connection on the server; without one,
// switching to Live opens setup steps instead (the app never asks for credentials in the browser).
import { Database, FlaskConical, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HOSTED_EXAMPLE } from '@/lib/hosted';
import { fetchMode } from '@/lib/client';
import { type Mode, preferSample, setPreferredMode } from '@/lib/mode';
import { useDialogKeys } from '@/lib/use-dialog-keys';

const REPO = 'https://github.com/sfc-gh-ooral/snow-packs/tree/main/packs/underwriting-submission-intelligence';

export function ModeChip() {
  const [configured, setConfigured] = useState<boolean>();
  const [mode, setMode] = useState<Mode>();
  const [help, setHelp] = useState(false);
  useDialogKeys(help, () => setHelp(false));
  const [modeError, setModeError] = useState<string>();

  useEffect(() => {
    const done = (c: boolean) => { setConfigured(c); setMode(c && !preferSample() ? 'live' : 'sample'); };
    if (HOSTED_EXAMPLE) return done(false);
    fetchMode().then(done).catch((e) => setModeError((e as Error).message));
  }, []);
  if (modeError) return <span role="alert" className="text-xs font-semibold rounded-md px-2.5 py-1" style={{ background: '#B42318', color: '#fff' }} title={modeError}>Mode check failed: {modeError}</span>;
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
      <div className="inline-flex items-center rounded-lg p-0.5 text-xs font-semibold" style={{ background: 'var(--marine-2)' }} role="radiogroup" aria-label="Environment">
        <button role="radio" aria-checked={!live} onClick={() => choose('sample')} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1" style={!live ? { background: 'var(--saffron)', color: '#0F2A3A' } : { color: 'var(--bar-muted)' }}
          title="Bundled synthetic data; AI answers are scripted samples">
          <FlaskConical className="w-3.5 h-3.5" aria-hidden />Sample
        </button>
        <button role="radio" aria-checked={live} onClick={() => choose('live')} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1" style={live ? { background: '#5CC2B4', color: '#0E1A21' } : { color: 'var(--bar-muted)' }}
          title={configured ? 'Data and AI answers from your Snowflake account' : 'Needs a Snowflake connection'}>
          {live && <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" aria-hidden />}<Database className="w-3.5 h-3.5" aria-hidden />Live
        </button>
      </div>

      {help && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={() => setHelp(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="live-help-title" className="sheet fade-in max-w-lg w-full p-5"
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 mb-3">
              <h2 id="live-help-title" className="text-base font-semibold">Connect Snowflake to use Live mode</h2>
              <button className="btn !px-2" onClick={() => setHelp(false)} aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            {HOSTED_EXAMPLE ? (
              <p className="text-sm text-ink-2">This hosted example runs only on synthetic data in your browser. To use Live mode,
                clone the <a className="underline" href={REPO} target="_blank" rel="noreferrer">repository</a> and follow
                &ldquo;Live mode: deploy to your account&rdquo; in the README.</p>
            ) : (
              <>
                <p className="text-sm text-ink-2 mb-3">No Snowflake connection is configured on this server. For security, the app
                  doesn&apos;t take credentials in the browser. Set them up once on the machine running the app:</p>
                <ol className="text-sm space-y-2 list-decimal pl-5 mb-3">
                  <li>Run <code>sql/setup.sql</code> in a Snowsight worksheet as ACCOUNTADMIN.</li>
                  <li>Create a key pair and register the public key on your user (steps in <code>.env.example</code>).</li>
                  <li>Copy <code>.env.example</code> to <code>.env.local</code> and fill in:</li>
                </ol>
                <pre className="text-xs rounded-lg p-3 mb-3 overflow-x-auto" style={{ background: 'var(--sheet-2)' }}>{`SNOWFLAKE_ACCOUNT=<orgname>-<account_name>
SNOWFLAKE_USERNAME=<YOUR_USER>
SNOWFLAKE_PRIVATE_KEY_PATH=/absolute/path/to/quorvane_rsa_key.p8`}</pre>
                <p className="text-sm text-ink-2">Then restart with <code>npm run dev</code> and switch to Live.{' '}
                  <a className="underline" href={`${REPO}#live-mode-deploy-to-your-account`} target="_blank" rel="noreferrer">Full guide</a></p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
