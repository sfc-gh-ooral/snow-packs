import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="max-w-md mx-auto text-center py-16">
      <div className="eyebrow mb-2">404</div>
      <h1 className="display text-[26px] font-semibold">That page is not on this desk</h1>
      <p className="text-sm text-2 mt-2">The link may be old, or the order is outside the sample data set.</p>
      <Link href="/" className="btn mt-5 inline-flex no-underline">Back to submission health</Link>
    </div>
  );
}
