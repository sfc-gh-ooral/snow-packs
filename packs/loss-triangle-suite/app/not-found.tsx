import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex items-center justify-center p-6" style={{ minHeight: '60vh' }}>
      <div className="max-w-md text-center space-y-3">
        <p className="text-sm font-semibold" style={{ color: 'var(--color-accent-light)' }}>404</p>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text-primary)' }}>Page not found</h1>
        <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
          This example has a dashboard, an AI agent, a triangle explorer, segment analysis and a consistency test.
        </p>
        <Link href="/" className="inline-block rounded-lg px-4 py-2.5 text-sm font-semibold text-white"
          style={{ background: 'var(--color-accent)' }}>
          Back to the dashboard
        </Link>
      </div>
    </div>
  );
}
