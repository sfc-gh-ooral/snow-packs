import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui';

export default function NotFound() {
  return (
    <Card className="max-w-xl">
      <div className="eyebrow mb-2">Page not found</div>
      <h1 className="font-display text-[28px] font-semibold leading-tight">There&apos;s nothing at this address</h1>
      <p className="text-[14px] mt-2" style={{ color: 'var(--ink-2)' }}>The link may be out of date. Every screen is in the menu, or start from the workforce overview.</p>
      <Link href="/" className="btn btn-ghost mt-4"><ArrowLeft className="w-4 h-4" aria-hidden />Workforce overview</Link>
    </Card>
  );
}
