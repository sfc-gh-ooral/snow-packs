import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl p-8 text-center">
      <h1 className="text-xl font-semibold" style={{ color: 'var(--ink)' }}>Page not found</h1>
      <p className="mt-2" style={{ color: 'var(--ink-2)' }}>That page is not on the docket.</p>
      <Link href="/" className="btn mt-4 inline-flex">Back to the queue</Link>
    </div>
  );
}
