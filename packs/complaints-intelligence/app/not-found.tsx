// 404 in the case-file style: docket header and a way back to the overview and the queue.
import Link from 'next/link';
import { Docket } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="space-y-5">
      <Docket eyebrow="Not found" title="No case file at this address">
        The page may have moved, or the link is incomplete. Complaints open from the queue.
      </Docket>
      <div className="flex gap-2 flex-wrap">
        <Link href="/" className="btn btn-primary">Back to the overview</Link>
        <Link href="/queue" className="btn">Open the queue</Link>
      </div>
    </div>
  );
}
