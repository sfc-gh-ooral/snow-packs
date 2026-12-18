import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md text-center space-y-3">
        <p className="eyebrow">404</p>
        <h1 className="font-serif text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="text-ink-2">That page is not in the change desk.</p>
        <Link href="/" className="btn btn-ink no-underline">Back to the inbox</Link>
      </div>
    </main>
  );
}
