import Link from 'next/link';

// Unknown routes stay inside the shell, so the rail and the Guide are still there.
export default function NotFound() {
  return (
    <div className="card p-6 max-w-xl">
      <div className="text-[11.5px] font-semibold uppercase tracking-[.12em]" style={{ color: 'var(--rasp)' }}>Not found</div>
      <h1 className="font-display text-[24px] font-semibold mt-1">This page isn&apos;t on the map</h1>
      <p className="text-[14px] muted mt-1.5">The link may be out of date. The catalog lists every licensed dataset in the share.</p>
      <Link href="/" className="btn btn-primary mt-4">Back to the catalog</Link>
    </div>
  );
}
