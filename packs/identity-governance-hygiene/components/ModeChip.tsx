'use client';

// Header Live/Sample switch. Live needs a Snowflake connection on the server; without one,
// switching to Live opens setup steps instead (the app never asks for credentials in the browser).
import { X } from 'lucide-react';
import { useState } from 'react';
import { HOSTED_EXAMPLE } from '@/lib/hosted';
import { type Mode, setPreferredMode } from '@/lib/mode';
import { useMode } from '@/lib/use-mode';
import { Overlay } from './Overlay';

const REPO = 'https://github.com/sfc-gh-ooral/snow-packs/tree/main/packs/identity-governance-hygiene';

const STEPS: { title: string; code?: string; note?: string }[] = [
  { title: 'Run the setup script in Snowflake', code: 'sql/setup.sql', note: 'Open it in a Snowsight worksheet as ACCOUNTADMIN and Run All. It creates the database, warehouse, runtime role, semantic view, and Cortex Agent, and grants the runtime role to you.' },
  { title: 'Create a key pair and register it on your user', note: 'The openssl and ALTER USER steps are in .env.example. Keep the key outside the repository.' },
  { title: 'Copy .env.example to .env.local and fill in', code: 'SNOWFLAKE_ACCOUNT=<orgname>-<account_name>\nSNOWFLAKE_USERNAME=<YOUR_USER>\nSNOWFLAKE_PRIVATE_KEY_PATH=/absolute/path/to/igh_rsa_key.p8' },
  { title: 'Restart with npm run dev and choose Live', note: 'Every screen and the Identity Agent then read from Snowflake. Run sql/cleanup.sql when you are finished.' },
];

export function ModeSwitch() {
  const state = useMode();
  const [help, setHelp] = useState(false);
  if (!state) return null;
  const { configured, mode } = state;

  const choose = (next: Mode) => {
    if (next === mode) return;
    if (next === 'live' && !configured) { setHelp(true); return; }
    setPreferredMode(next);
    window.location.reload(); // every screen refetches from the chosen source
  };

  return (
    <>
      <div className="mode-switch" role="radiogroup" aria-label="Data mode">
        <button role="radio" aria-checked={mode === 'sample'} className={mode === 'sample' ? 'mode-option active' : 'mode-option'} onClick={() => choose('sample')} title="Bundled synthetic data; AI answers are recorded samples">
          <span className="mode-pulse sample" />Sample
        </button>
        <button role="radio" aria-checked={mode === 'live'} className={mode === 'live' ? 'mode-option active' : configured ? 'mode-option' : 'mode-option unavailable'} onClick={() => choose('live')} title={configured ? 'Data and AI answers from your Snowflake account' : 'Needs a Snowflake connection'}>
          <span className="mode-pulse live" />Live
        </button>
      </div>
      {help && <LiveSetupDialog onClose={() => setHelp(false)} />}
    </>
  );
}

function LiveSetupDialog({ onClose }: { onClose: () => void }) {
  return (
    <Overlay layerClass="drawer-layer setup-layer" panelClass="setup-dialog" labelledBy="setup-title" onClose={onClose}>
        <div className="drawer-header">
          <div>
            <span className="eyebrow">LIVE MODE</span>
            <h2 id="setup-title">Connect your Snowflake account</h2>
            <p className="setup-lede">{HOSTED_EXAMPLE
              ? 'This hosted example runs only on synthetic data in your browser. Clone the repository and follow these steps to run the same app against your own Snowflake account.'
              : 'No Snowflake connection is configured on this server, so the app is showing Sample data. For security, the app never takes credentials in the browser. Set them up once on the machine running the app:'}</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close setup steps"><X size={18} /></button>
        </div>
        <ol className="setup-steps">
          {STEPS.map((step, index) => <li key={step.title}><span className="setup-index">{index + 1}</span><div><strong>{step.title}</strong>{step.code && <pre>{step.code}</pre>}{step.note && <p>{step.note}</p>}</div></li>)}
        </ol>
        <div className="setup-foot">Full guide: <a href={`${REPO}#live-mode-deploy-to-your-account`} target="_blank" rel="noreferrer">Live mode: deploy to your account</a> in the README.</div>
    </Overlay>
  );
}
