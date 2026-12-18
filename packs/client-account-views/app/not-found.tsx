import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="panel max-w-xl mx-auto mt-8 p-6 space-y-3">
      <div className="eyebrow">404</div>
      <h1 className="text-[22px] font-semibold">This page isn’t on the desk</h1>
      <p className="text-[13px] text-2">The link may be out of date. The account desk, architecture, load lab and cost model are in the top navigation.</p>
      <Link href="/" className="btn btn-primary"><ArrowLeft className="w-4 h-4" aria-hidden />Back to the account desk</Link>
    </section>
  );
}
