import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-10">
      <Card className="text-center">
        <p className="text-sm font-semibold text-accent">404</p>
        <h1 className="mt-1 text-xl font-semibold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-muted">This page isn&apos;t part of the Sales Performance example.</p>
        <Link href="/" className="btn-primary mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Territory overview
        </Link>
      </Card>
    </div>
  );
}
