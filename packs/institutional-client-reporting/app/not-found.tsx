import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="max-w-md mx-auto text-center py-16 space-y-3">
      <p className="eyebrow">404</p>
      <h1 className="serif text-[34px] leading-tight">Page not found</h1>
      <p className="text-2">This example has four sections: Firm view, Client view, Quarterly letter and Deliver.</p>
      <Link href="/" className="btn btn-primary no-underline">Back to the Firm view</Link>
    </div>
  );
}
