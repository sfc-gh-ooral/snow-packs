'use client';

// Shared modal layer for the proposal drawer, the Identity Agent panel, and the Live setup dialog.
// It renders into document.body, so no transformed ancestor (the page's entrance animation) can trap
// its position: fixed, and it sits above the header and tab bar. It behaves as a modal dialog: focus
// moves inside on open, Tab stays inside, Escape or a backdrop click closes it, and focus returns to
// the control that opened it.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Overlay({ layerClass, panelClass, label, labelledBy, onClose, children }: {
  layerClass: string; panelClass: string; label?: string; labelledBy?: string; onClose: () => void; children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const [mounted, setMounted] = useState(false);
  close.current = onClose;

  useEffect(() => {
    setMounted(true);
    const opener = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; opener?.focus?.(); };
  }, []);

  useEffect(() => {
    if (!mounted || !panel.current) return;
    const root = panel.current;
    (root.querySelector<HTMLElement>('[data-autofocus]') ?? root.querySelector<HTMLElement>(FOCUSABLE) ?? root).focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); close.current(); return; }
      if (event.key !== 'Tab') return;
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) { event.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mounted]);

  if (!mounted) return null;
  return createPortal(
    <div className={layerClass} role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={panel} className={panelClass} role="dialog" aria-modal="true" aria-label={label} aria-labelledby={labelledBy} tabIndex={-1}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
