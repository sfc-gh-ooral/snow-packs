// Minimal markdown for agent answers: paragraphs, bullets and **bold**. Builds React nodes, never HTML strings.
import type { ReactNode } from 'react';

function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong>
    : p.length > 2 && p.startsWith('*') && p.endsWith('*') ? <em key={i}>{p.slice(1, -1)}</em> : p));
}

export function Md({ text }: { text: string }) {
  const blocks = text.replace(/\r/g, '').split(/\n{2,}/);
  return (
    <div className="md">
      {blocks.map((b, i) => {
        const lines = b.split('\n').filter((l) => l.trim());
        if (lines.length && lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
          return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-*•]\s+/, ''))}</li>)}</ul>;
        }
        if (lines.some((l) => /^\|.*\|$/.test(l.trim()))) return null; // tables are shown from the result set instead
        return <p key={i}>{inline(lines.join(' ').replace(/^#+\s*/, ''))}</p>;
      })}
    </div>
  );
}
