import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="max-w-xl mx-auto px-5 py-24 text-center">
      <h1 className="serif text-4xl mb-2">Page not found</h1>
      <p className="text-2 mb-5">That page does not exist in this example.</p>
      <Link className="btn btn-primary" href="/">Back to the catalog</Link>
    </main>
  );
}
