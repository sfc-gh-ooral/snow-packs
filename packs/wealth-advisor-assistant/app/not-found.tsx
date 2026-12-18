import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="card max-w-md p-6 space-y-3">
      <p className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>404</p>
      <h1 className="page-title">Page not found</h1>
      <p className="text-sm text-2">This example has five screens: Morning brief, Book overview, Client prep, Coach and Supervision log.</p>
      <Link href="/" className="btn btn-primary no-underline">Back to the morning brief</Link>
    </div>
  );
}
