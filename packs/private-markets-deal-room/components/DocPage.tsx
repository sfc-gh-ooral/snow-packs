'use client';

// One page of a deal document (the SVG copy the generator writes next to each PDF), with the
// AI_EXTRACT citation box of the selected field drawn on top. Boxes are percentages of the page width and height from the top-left; pages are 1-based.
import type { ExtractedField } from '@/lib/types';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export function DocPage({ file, fields, active }: { file: string; fields: ExtractedField[]; active?: string }) {
  const name = file.replace(/\.pdf$/, '');
  return (
    <div className="relative w-full" style={{ aspectRatio: '612 / 792', border: '1px solid var(--rule-2)', background: '#fff' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${BASE}/docs/${name}.svg`} alt={`First page of ${file}`} className="absolute inset-0 w-full h-full" />
      <svg viewBox="0 0 612 792" className="absolute inset-0 w-full h-full" aria-hidden>
        {fields.flatMap((f) => f.boxes.filter((b) => b.page === 1).map((b, i) => {
          const on = f.key === active;
          const x1 = b.upperLeft[0] * 6.12, y1 = b.upperLeft[1] * 7.92, x2 = b.lowerRight[0] * 6.12, y2 = b.lowerRight[1] * 7.92;
          return <rect key={`${f.key}${i}`} x={x1 - 2} y={y1 - 2} width={x2 - x1 + 4} height={y2 - y1 + 4}
            fill={on ? 'rgba(216,178,106,.35)' : 'rgba(125,90,23,.07)'} stroke={on ? '#7d5a17' : 'rgba(125,90,23,.35)'} strokeWidth={on ? 1.6 : 0.8} />;
        }))}
      </svg>
    </div>
  );
}
