import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="card p-6 max-w-xl">
      <h1 className="page-title mb-2">Page not found</h1>
      <p className="text-sm text-2 mb-4">This screen isn&apos;t part of the board pack. The consolidated results are the place to start.</p>
      <Link href="/" className="btn btn-primary"><ArrowLeft className="w-4 h-4" aria-hidden />Consolidated results</Link>
    </div>
  );
}
