'use client';

import { X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useDialogKeys } from '@/lib/use-dialog-keys';

/** Side panel for drill-downs. Portaled to <body> so page animations never trap it under the header. */
export function Drawer({ title, onClose, children }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  useDialogKeys(true, onClose);
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);
  return createPortal(
    <>
      <div className="fixed inset-0 z-50 bg-black/40" onClick={onClose} aria-hidden />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Details'}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3 border-b" style={{ background: 'var(--paper)', borderColor: 'var(--rule)' }}>
          <div className="serif text-[18px] min-w-0 truncate">{title}</div>
          <button className="btn !px-2" onClick={onClose} aria-label="Close"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-5">{children}</div>
      </aside>
    </>,
    document.body,
  );
}
