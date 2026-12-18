import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="max-w-xl space-y-3 py-10">
      <div className="smallcaps">404</div>
      <h1 className="serif text-[28px] leading-tight">Page not found</h1>
      <p className="text-sm text-2">That link doesn&apos;t match a screen in the deal room.</p>
      <Link href="/" className="btn btn-primary no-underline">Funds and pipeline</Link>
    </div>
  );
}
