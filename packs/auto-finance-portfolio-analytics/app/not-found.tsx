import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="card max-w-md w-full p-8 text-center">
        <div className="eyebrow">404</div>
        <h1 className="mt-2 text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-sm" style={{ color: 'var(--text-2)' }}>
          This example has five screens: overview, credit risk, collections, dealers, and Ask. Pick one from the menu, or start at the overview.
        </p>
        <Link href="/" className="btn btn-primary mt-5"><ArrowLeft className="w-4 h-4" aria-hidden />Portfolio overview</Link>
      </div>
    </div>
  );
}
