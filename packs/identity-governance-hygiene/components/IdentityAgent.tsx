'use client';

// Identity Agent panel: a Cortex Agent chat scoped to the identity on screen. Live calls DATA_AGENT_RUN
// server-side; Sample replays answers recorded from the live agent, labelled as samples.
import { Fragment, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Bot, Check, Clock3, Database, Loader2, Send, Sparkles, X } from 'lucide-react';
import { data } from '@/lib/client';
import { Overlay } from './Overlay';
import { SAMPLE_DELAY_MS } from '@/lib/sample-timing';
import questionTemplates from '@/lib/sample/agent-questions.json';
import type { AgentAnswer, IdentityDetail, Mode } from '@/lib/types';

// Work the live path performs, in order (see sql/setup.sql: agent, semantic view, runtime role).
const STEPS = [
  'Planning with the Cortex Agent IDENTITY_GOVERNANCE_AGENT',
  'Writing SQL with Cortex Analyst on IDENTITY_GOVERNANCE_SV',
  'Running the query as IDENTITY_GOVERNANCE_HYGIENE_RUNTIME',
  'Drafting the answer from the result rows',
];
const LIVE_STEP_ESTIMATE_MS = 5000;

export function IdentityAgent({ identity, mode, open, onClose }: { identity: IdentityDetail | null; mode: Mode; open: boolean; onClose: () => void }) {
  const templates = questionTemplates;
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AgentAnswer | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [plannedMs, setPlannedMs] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    if (!open) {
      requestId.current += 1;
      setQuestion('');
      setAnswer(null);
      setError('');
      setBusy(false);
    }
  }, [open, identity?.identity_id]);

  if (!open || !identity) return null;
  const suggestions = templates.map((template) => template.replace('{name}', identity.display_name));

  const ask = async (value = question) => {
    const text = value.trim();
    if (!text || busy) return;
    const id = ++requestId.current;
    setQuestion(text);
    setAnswer(null);
    setError('');
    setBusy(true);
    // Sample timing comes from the data source itself (lib/sample-timing.ts); the steps pace to its midpoint.
    setPlannedMs(mode === 'sample' ? (SAMPLE_DELAY_MS.ask[0] + SAMPLE_DELAY_MS.ask[1]) / 2 : LIVE_STEP_ESTIMATE_MS * STEPS.length);
    try {
      // The panel is scoped to the person on screen: a free-form Live question that doesn't name them gets that
      // context, so the agent doesn't have to ask who "this person" is. Suggested questions already name them.
      const scoped = mode === 'live' && !text.toLowerCase().includes(identity.display_name.toLowerCase())
        ? `About ${identity.display_name} (${identity.identity_id}): ${text}` : text;
      const result = await data.ask(scoped);
      if (id === requestId.current) setAnswer(result);
    } catch (reason) {
      if (id === requestId.current) setError((reason as Error).message);
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  };

  return (
    <Overlay layerClass="agent-layer" panelClass="agent-panel" label="Identity Agent" onClose={onClose}>
        <div className="agent-header">
          <div className="agent-title">
            <span className="agent-mark"><Bot size={17} /></span>
            <span><strong>Identity Agent</strong><small>Powered by Cortex Agents · Cortex Analyst</small></span>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close Identity Agent"><X size={18} /></button>
        </div>
        <div className="agent-context">
          <span className="eyebrow">CURRENT CONTEXT</span>
          <strong>{identity.display_name}</strong>
          <small>{identity.department} · {identity.finding_count} linked finding{identity.finding_count === 1 ? '' : 's'}</small>
        </div>
        <div className="agent-body">
          <div className="agent-suggestions">
            <span className="eyebrow">TRY A QUESTION</span>
            {suggestions.map((prompt) => <button key={prompt} onClick={() => ask(prompt)} disabled={busy}>{prompt}<Sparkles size={13} /></button>)}
          </div>
          {busy && <AgentProgress key={question} plannedMs={plannedMs} live={mode === 'live'} />}
          {error && <div className="agent-error" role="alert">{error}</div>}
          {answer && <AgentResult answer={answer} />}
        </div>
        <form className="agent-compose" onSubmit={(event) => { event.preventDefault(); void ask(); }}>
          <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={mode === 'sample' ? 'Pick a suggested question in Sample mode' : 'Ask about this identity'} aria-label="Ask Identity Agent" disabled={busy} />
          <button type="submit" aria-label="Send question" disabled={busy}><Send size={16} /></button>
        </form>
    </Overlay>
  );
}

function AgentProgress({ plannedMs, live }: { plannedMs: number; live: boolean }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Date.now() - started), 120);
    return () => window.clearInterval(timer);
  }, []);
  // Live calls have no fixed length: steps advance on an estimate and the last one holds until the answer arrives.
  const step = Math.min(STEPS.length - 1, Math.floor(elapsed / (plannedMs / STEPS.length)));
  return (
    <div className="agent-progress" role="status" aria-live="polite">
      <div className="agent-progress-head">
        <span><Loader2 size={14} className="spin" /> Working{live ? ' · live Cortex Agent call' : ''}</span>
        <span className="mono">{(elapsed / 1000).toFixed(1)} s</span>
      </div>
      <ol>
        {STEPS.map((label, index) => (
          <li key={label} className={index < step ? 'done' : index === step ? 'active' : ''}>
            {index < step ? <Check size={13} /> : index === step ? <Loader2 size={13} className="spin" /> : <span className="step-dot" />}
            {label}
          </li>
        ))}
      </ol>
    </div>
  );
}

function AgentResult({ answer }: { answer: AgentAnswer }) {
  const sample = answer.source === 'sample';
  return (
    <div className="agent-answer">
      <div className="answer-meta">
        {sample
          ? <span className="answer-label sample"><Bot size={14} /> SAMPLE AI RESPONSE · recorded from the live agent{answer.recorded_latency_ms ? ` in ${(answer.recorded_latency_ms / 1000).toFixed(1)} s` : ''}</span>
          : <span className="answer-label live"><Clock3 size={14} /> LIVE · {answer.role} · {answer.latency_ms?.toLocaleString()} ms</span>}
      </div>
      <Markdown text={answer.text} />
      {answer.tools.length > 0 && <div className="agent-sources">{answer.tools.map((tool) => <span key={tool}>Tool: {tool}</span>)}</div>}
      {answer.sql && (
        <details className="agent-evidence">
          <summary><Database size={13} /> SQL generated by Cortex Analyst</summary>
          <pre>{answer.sql}</pre>
        </details>
      )}
      {answer.table && answer.table.rows.length > 0 && (
        <details className="agent-evidence">
          <summary><Database size={13} /> Result rows ({answer.table.rows.length})</summary>
          <div className="agent-table-wrap">
            <table>
              <thead><tr>{answer.table.columns.map((column) => <th key={column}>{column.replace(/_/g, ' ').toLowerCase()}</th>)}</tr></thead>
              <tbody>{answer.table.rows.map((row, index) => <tr key={index}>{row.map((value, cell) => <td key={cell}>{value ?? '—'}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}

// Minimal Markdown for agent answers: paragraphs, bullet and numbered lists, and **bold**. Builds elements, never HTML.
function Markdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  return (
    <div className="agent-markdown">
      {blocks.map((block, index) => {
        const lines = block.split('\n');
        if (lines.every((line) => /^\s*[-*]\s+/.test(line))) return <ul key={index}>{lines.map((line, i) => <li key={i}>{inline(line.replace(/^\s*[-*]\s+/, ''))}</li>)}</ul>;
        if (lines.every((line) => /^\s*\d+\.\s+/.test(line))) return <ol key={index}>{lines.map((line, i) => <li key={i}>{inline(line.replace(/^\s*\d+\.\s+/, ''))}</li>)}</ol>;
        return <p key={index}>{lines.map((line, i) => <Fragment key={i}>{i > 0 && <br />}{inline(line)}</Fragment>)}</p>;
      })}
    </div>
  );
}

function inline(line: string): ReactNode[] {
  return line.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) => (
    part.startsWith('**') && part.endsWith('**') ? <strong key={index}>{part.slice(2, -2)}</strong> : <Fragment key={index}>{part}</Fragment>
  ));
}
