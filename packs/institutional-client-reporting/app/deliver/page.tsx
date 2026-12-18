'use client';

// Deliver: the client's data as a Snowflake share. Shows the share's grants, then counts every
// shared view as the firm and as the client's role (exactly the share's grants), and previews rows.
import { Database, Share2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { data } from '@/lib/client';
import type { Delivery } from '@/lib/icr-data';
import { clientName } from '@/lib/clients';
import { useClient } from '@/components/ClientContext';
import { Reasoning } from '@/components/Reasoning';
import { useAsync } from '@/components/useAsync';
import { ErrorBox, Kpi, PageHeader, Section, SourceTag, StackedRows, Stat } from '@/components/ui';

const cell = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 4 }) : String(v ?? ''));

export default function DeliverPage() {
  const { client } = useClient();
  const { data: d, error, loading } = useAsync(() => data.delivery(client), [client]);
  return (
    <>
      <PageHeader eyebrow={`${clientName(client)} · data delivery`} title="Deliver as a share"
        sub="The same governed views behind the portal, delivered to the client's own Snowflake account. Nothing is copied; the row access policy keeps the share to this client's rows."
        powered={['Secure Data Sharing (provider side)', 'Row Access Policy with INVOKER_SHARE()', 'Secure views']}>
        <SourceTag p={d?.provenance} />
      </PageHeader>
      {error ? <ErrorBox error={error} /> : loading || !d ? <Reasoning kind="delivery" client={client} /> : <Body d={d} />}
    </>
  );
}

function Body({ d }: { d: Delivery }) {
  const [tab, setTab] = useState(d.preview[0]?.view);
  const p = d.preview.find((x) => x.view === tab) ?? d.preview[0];
  const firmRows = d.objects.reduce((a, o) => a + o.firmRows, 0);
  const clientRows = d.objects.reduce((a, o) => a + o.clientRows, 0);
  const leaks = d.objects.filter((o) => o.clientClients > 1).length;
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Share" value={d.share.replace('_SHARE', '')} note={`${d.share} · created ${d.createdOn ?? 'not found'}`} />
        <Kpi label="Objects shared" value={String(d.objects.length)} note="Secure views in the CLIENT schema" />
        <Kpi label="Rows the client receives" value={clientRows.toLocaleString('en-US')} note={`of ${firmRows.toLocaleString('en-US')} across all clients`} color="var(--teal)" />
        <Kpi label="Other clients' rows visible" value={String(leaks)} note={leaks ? 'Check the policy' : 'Every view returns one client'} color={leaks ? 'var(--danger)' : 'var(--teal)'} />
      </div>
      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-5 items-start">
        <Section title="What each view returns" right={<span className="text-xs muted">Counted live as each role</span>}>
          <div className="scroll-x hidden md:block"><table className="tbl [&_th]:whitespace-normal">
            <thead><tr><th>Shared view</th><th className="num">Firm rows</th><th className="num">Firm clients</th><th className="num">Client rows</th><th className="num">Client clients</th></tr></thead>
            <tbody>{d.objects.map((o) => (
              <tr key={o.view}><td className="mono text-xs">CLIENT.{o.view}</td><td className="num muted">{o.firmRows.toLocaleString('en-US')}</td><td className="num muted">{o.firmClients}</td>
                <td className="num font-semibold">{o.clientRows.toLocaleString('en-US')}</td>
                <td className="num"><span className={`pill ${o.clientClients === 1 ? 'pill-teal' : 'pill-danger'}`}>{o.clientClients}</span></td></tr>
            ))}</tbody>
          </table></div>
          <ul className="grid gap-2 md:hidden">{d.objects.map((o) => (
            <li key={o.view} className="rounded p-3" style={{ background: 'var(--surface-2)' }}>
              <div className="mono text-xs mb-2" style={{ overflowWrap: 'anywhere' }}>CLIENT.{o.view}</div>
              <div className="grid grid-cols-4 gap-2">
                <Stat label="Firm rows">{o.firmRows.toLocaleString('en-US')}</Stat><Stat label="Firm clients">{o.firmClients}</Stat>
                <Stat label="Client rows"><b>{o.clientRows.toLocaleString('en-US')}</b></Stat>
                <Stat label="Client clients"><span className={`pill ${o.clientClients === 1 ? 'pill-teal' : 'pill-danger'}`}>{o.clientClients}</span></Stat>
              </div>
            </li>
          ))}</ul>
          <p className="text-xs muted mt-2">Firm counts run as <code>ICR_FIRM_ROLE</code>; client counts as <code>{d.role}</code>, which holds exactly the grants this share carries.</p>
        </Section>
        <div className="grid gap-5">
          <Section title="Share grants" right={<span className="pill pill-line"><Share2 className="w-3 h-3" aria-hidden />SHOW GRANTS TO SHARE</span>}>
            <ul className="grid gap-1 text-[13px]">{d.grants.map((g) => (
              <li key={g.privilege + g.name} className="flex flex-wrap gap-2"><span className="pill pill-ox">{g.privilege}</span><span className="text-2 text-xs">{g.grantedOn}</span><span className="mono text-xs" style={{ overflowWrap: 'anywhere' }}>{g.name}</span></li>
            ))}</ul>
            <p className="text-xs muted mt-3">Consumer accounts: {d.consumerAccounts || 'none yet'}. A share can&apos;t be mounted in the account that created it, so this example previews it with the client role instead.</p>
          </Section>
          <Section title="Turn it on for the client">
            <pre className="text-xs mono p-3 rounded overflow-x-auto" style={{ background: 'var(--surface-2)' }}>{`-- Provider (the firm)
ALTER SHARE ${d.share}
  ADD ACCOUNTS = <client_org>.<client_account>;
-- OPS.CLIENT_ENTITLEMENTS already maps
-- ${d.share} to client ${d.clientId}

-- Consumer (the client)
CREATE DATABASE fernhollow_reporting
  FROM SHARE <provider_org>.<provider_account>.${d.share};
SELECT * FROM fernhollow_reporting.CLIENT.PERFORMANCE;`}</pre>
          </Section>
        </div>
      </div>
      <Section title="Preview: what the client sees" right={
        <div className="seg" role="radiogroup" aria-label="Preview view">{d.preview.map((x) => <button key={x.view} role="radio" aria-checked={x.view === p.view} onClick={() => setTab(x.view)}>{x.view}</button>)}</div>}>
        <div className="flex items-center gap-2 text-[13px] mb-3" style={{ color: 'var(--teal)' }}><ShieldCheck className="w-4 h-4" aria-hidden />Queried as <code>{d.role}</code>: only {d.clientName}</div>
        <div className="scroll-x hidden md:block"><table className="tbl min-w-[560px]">
          <thead><tr>{p.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{p.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{cell(v)}</td>)}</tr>)}</tbody>
        </table></div>
        <StackedRows columns={p.columns} rows={p.rows} fmt={cell} />
        <p className="text-xs muted mt-2 flex items-center gap-1.5"><Database className="w-3.5 h-3.5" aria-hidden />INSTITUTIONAL_REPORTING_DEMO.CLIENT.{p.view}</p>
      </Section>
    </div>
  );
}
