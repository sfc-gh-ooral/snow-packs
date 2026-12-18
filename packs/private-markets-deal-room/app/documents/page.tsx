'use client';

import { FileUp, RefreshCw, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DocPage } from '@/components/DocPage';
import { Reasoning, type ReasoningKind } from '@/components/Reasoning';
import { ErrorNote, Ledger, SampleAi, Skeleton, SourceBadge, qLabel } from '@/components/ui';
import { useAsync } from '@/components/useAsync';
import { useParam } from '@/components/useParam';
import { data } from '@/lib/client';
import { HOSTED_EXAMPLE } from '@/lib/hosted';
import { DOC_TYPES, type DocMeta, type ExtractedField, type Extraction } from '@/lib/types';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
// Values compare equal when they differ only in spacing, case or a trailing "x" (5.00 and 5.00x).
const same = (a = '', b = '') => a.trim().toLowerCase().replace(/x$/, '') === b.trim().toLowerCase().replace(/x$/, '');
const TYPE_SHORT: Record<string, string> = { 'Quarterly report': 'Report', 'Term sheet': 'Term sheet', 'Deal memo': 'IC memo' };

function Fields({ fields, active, onPick, compare }: { fields: ExtractedField[]; active?: string; onPick: (k: string) => void; compare?: ExtractedField[] }) {
  return (
    <div>
      {fields.map((f) => {
        const again = compare?.find((c) => c.key === f.key);
        const unchanged = again && same(again.value, f.value);
        return (
          <button key={f.key} onClick={() => onPick(f.key)} className="w-full text-left py-2 px-2 grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] gap-3 text-sm border-b"
            style={{ background: active === f.key ? 'var(--brass-soft)' : undefined, borderColor: 'var(--rule)' }} aria-pressed={active === f.key}>
            <span className="smallcaps pt-0.5">{f.label}</span>
            <span className="min-w-0">
              <span className={/^\$|x$|^\d/.test(f.value) ? 'mono' : ''} style={{ overflowWrap: 'anywhere' }}>{f.value || <span className="muted">Not found</span>}</span>
              {again && <span className={`block text-[11px] mt-0.5 ${unchanged ? '' : 'font-semibold'}`} style={{ color: unchanged ? 'var(--ok)' : 'var(--watch)' }}>{unchanged ? 'Same on re-run' : `Re-run: ${again.value}`}</span>}
              {f.boxes.length === 0 && f.value && <span className="block text-[11px] muted">No page box returned</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Upload() {
  const [type, setType] = useState<string>(DOC_TYPES[0]);
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<{ busy?: boolean; res?: Extraction; error?: string; url?: string }>({});
  const [active, setActive] = useState<string>();
  const go = async () => {
    if (!file) return;
    setState({ busy: true });
    try {
      const b64 = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => bad(r.error); r.readAsDataURL(file); });
      const res = await data.upload(file.name, b64, type);
      setState({ res, url: URL.createObjectURL(file) });
    } catch (e) { setState({ error: e instanceof Error ? e.message : String(e) }); }
  };
  return (
    <Ledger title={<span className="inline-flex items-center gap-2"><FileUp className="w-4 h-4" aria-hidden />Upload a document</span>}
      sub="Live mode: the PDF is staged with PUT, read with AI_EXTRACT using the template for its type, and parsed with AI_PARSE_DOCUMENT">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs"><span className="smallcaps block mb-1">Document type</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className="btn !font-normal">{DOC_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
        </label>
        <label className="text-xs min-w-0"><span className="smallcaps block mb-1">PDF (up to 4 MB)</span>
          <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-xs max-w-full" />
        </label>
        <button className="btn btn-primary" disabled={!file || state.busy || HOSTED_EXAMPLE} onClick={go}>Extract fields</button>
      </div>
      {HOSTED_EXAMPLE && <p className="text-xs muted mt-3">This hosted example has no Snowflake connection, so uploads are turned off. Pick any document above to see what AI_EXTRACT returned for it.</p>}
      <div className="mt-4 space-y-3">
        {state.busy && <Reasoning kind="upload" />}
        {state.error && <p className="text-sm" role="alert" style={{ color: 'var(--breach)' }}>{state.error}</p>}
        {state.res && (
          <div className="grid md:grid-cols-2 gap-4">
            {state.url && <iframe title="Uploaded PDF" src={state.url} className="w-full h-[420px]" style={{ border: '1px solid var(--rule-2)' }} />}
            <div className="min-w-0"><div className="flex flex-wrap gap-2 mb-2"><SampleAi p={state.res} /><span className="badge mono">{state.res.stage}/{state.res.file}</span>{state.res.parsedChars != null && <ParseBadge chars={state.res.parsedChars} chunks={state.res.chunks ?? 0} />}</div>
              <Fields fields={state.res.fields} active={active} onPick={setActive} /></div>
          </div>
        )}
      </div>
    </Ledger>
  );
}

export default function DocumentsPage() {
  const { data: list, error } = useAsync(() => data.documents(), []);
  const [file, setFile] = useParam('file');
  const [filter, setFilter] = useState('All');
  const [q, setQ] = useState('');
  const docs = useMemo(() => (list?.docs ?? []).filter((d) => (filter === 'All' || d.docType === filter) && (!q || `${d.title} ${d.file}`.toLowerCase().includes(q.toLowerCase()))), [list, filter, q]);
  const current = file ?? list?.docs.find((d) => d.file === 'QR_PC06_2026Q3.pdf')?.file ?? list?.docs[0]?.file ?? null;

  if (error) return <ErrorNote error={error} />;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="serif text-[28px] leading-tight">Document intake</h1>
          <p className="text-sm muted">Company reports, credit term sheets and IC memos on the DEAL_DOCS stage. Pick one to see its fields next to the page.</p>
        </div>
        <SourceBadge p={list} what="DIRECTORY(@DEAL_DOCS) · DOC_EXTRACT" />
      </div>
      <div className="grid lg:grid-cols-[18rem_minmax(0,1fr)] gap-4 items-start">
        <section className="ledger">
          <div className="p-3 space-y-2 border-b" style={{ borderColor: 'var(--rule)' }}>
            <label className="flex items-center gap-2 px-2 py-1.5" style={{ border: '1px solid var(--rule-2)' }}>
              <Search className="w-3.5 h-3.5 muted" aria-hidden /><span className="sr-only">Filter documents</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Company, project or file" className="w-full bg-transparent text-sm outline-none min-w-0" />
            </label>
            <div className="flex flex-wrap gap-1">{['All', ...DOC_TYPES].map((t) => (
              <button key={t} onClick={() => setFilter(t)} className={`pill ${filter === t ? 'pill-brass' : 'pill-neutral'}`} aria-pressed={filter === t}>{t === 'All' ? `All ${list ? `(${list.docs.length})` : ''}` : TYPE_SHORT[t]}</button>
            ))}</div>
          </div>
          <ul className="max-h-[260px] lg:max-h-[720px] overflow-y-auto">
            {!list && <li className="p-4"><Skeleton lines={8} /></li>}
            {list && docs.length === 0 && <li className="p-4 text-sm muted">No documents match.</li>}
            {docs.map((d: DocMeta) => (
              <li key={d.file}>
                <button onClick={() => setFile(d.file)} className="w-full text-left px-3 py-2 border-b text-sm" aria-current={d.file === current ? 'true' : undefined}
                  style={{ borderColor: 'var(--rule)', background: d.file === current ? 'var(--brass-soft)' : undefined }}>
                  <div className="font-semibold truncate">{d.company || d.title}</div>
                  <div className="flex items-center gap-2 text-[11px] muted min-w-0"><span className="shrink-0">{TYPE_SHORT[d.docType]}{d.quarter && ` · ${qLabel(d.quarter)}`}</span><span className="mono truncate">{d.file}</span></div>
                </button>
              </li>
            ))}
          </ul>
        </section>
        {current ? <Viewer key={current} file={current} /> : <div className="ledger p-6"><Skeleton lines={10} /></div>}
      </div>
      <Upload />
    </div>
  );
}

function Viewer({ file }: { file: string }) {
  const { data: d, error } = useAsync(() => data.document(file), [file]);
  const [active, setActive] = useState<string>();
  const [run, setRun] = useState<{ kind?: ReasoningKind; res?: Extraction; error?: string }>({});
  useEffect(() => { setActive(undefined); }, [file]);
  const rerun = async () => {
    setRun({ kind: 'extract' });
    try { setRun({ res: await data.reextract(file) }); } catch (e) { setRun({ error: e instanceof Error ? e.message : String(e) }); }
  };
  if (error) return <ErrorNote error={error} />;
  if (!d) return <div className="ledger p-6"><Skeleton lines={10} /></div>;
  const matching = run.res ? run.res.fields.filter((f) => same(d.fields.find((x) => x.key === f.key)?.value, f.value)).length : 0;
  return (
    <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 items-start min-w-0">
      <section className="ledger">
        <div className="ledger-head">
          <div className="min-w-0"><h2 className="serif text-[17px] truncate">{d.meta.title}</h2><p className="text-xs muted mono truncate">@DEAL_DOCS/{d.meta.file}</p></div>
          <a className="text-xs underline shrink-0" href={`${BASE}/docs/${d.meta.file}`} target="_blank" rel="noreferrer">Open PDF</a>
        </div>
        <div className="ledger-body"><DocPage file={d.meta.file} fields={d.fields} active={active} /></div>
      </section>
      <div className="space-y-4 min-w-0">
        <Ledger title="Extracted fields" sub="AI_EXTRACT with citations (Preview). Pick a field to highlight it on the page."
          right={<ParseBadge chars={run.res?.parsedChars ?? d.parsedChars} chunks={run.res?.chunks ?? d.chunks} />}>
          <Fields fields={d.fields} active={active} onPick={setActive} compare={run.res?.fields} />
        </Ledger>
        <Ledger title="Run AI_EXTRACT again" sub="Re-reads this PDF now, compares each field with the stored result, and re-parses its text and search chunks with AI_PARSE_DOCUMENT">
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-primary" onClick={rerun} disabled={!!run.kind}><RefreshCw className="w-4 h-4" aria-hidden />Re-extract</button>
            {run.res && <SampleAi p={run.res} />}
            {run.res && <span className="text-xs muted">{matching} of {run.res.fields.length} fields identical</span>}
          </div>
          {run.kind && <div className="mt-3"><Reasoning kind={run.kind} /></div>}
          {run.error && <p className="text-sm mt-3" role="alert" style={{ color: 'var(--breach)' }}>{run.error}</p>}
        </Ledger>
      </div>
    </div>
  );
}

function ParseBadge({ chars, chunks }: { chars: number; chunks: number }) {
  return <span className="badge">AI_PARSE_DOCUMENT: {chars.toLocaleString()} chars · {chunks} search chunk{chunks === 1 ? '' : 's'}</span>;
}
