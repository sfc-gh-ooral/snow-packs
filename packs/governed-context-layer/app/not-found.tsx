import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="max-w-xl py-16 fade-up">
      <div className="eyebrow mb-2">404 · Page not found</div>
      <h1 className="text-[26px] md:text-[32px] font-semibold leading-[1.1] tracking-[-0.02em]">This page isn&apos;t in the ledger.</h1>
      <p className="text-2 mt-2 text-[14.5px] leading-relaxed">The link may be out of date. Every governed definition is still one click away.</p>
      <div className="flex flex-wrap gap-2 mt-5">
        <Link href="/" className="btn btn-primary">Back to the overview<ArrowRight className="w-4 h-4" aria-hidden /></Link>
        <Link href="/inventory" className="btn">Open the inventory</Link>
      </div>
    </div>
  );
}
