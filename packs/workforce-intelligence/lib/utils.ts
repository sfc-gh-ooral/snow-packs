import type React from "react";
import { useSyncExternalStore } from 'react';

// Makes a clickable non-button element (a table row, a card) operable by keyboard:
// focusable, announced as a button, activated by Enter or Space.
export function pressable(onActivate: () => void, label?: string) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': label,
    onClick: onActivate,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onActivate();
      }
    },
  };
}

// An accent colour used as text. Theme tokens map to their AA-safe `-text` variant;
// any other colour is darkened in light mode by --text-mix (no change in dark mode).
export function toText(color: string) {
  const token = color.match(/^var\(--(teal|coral|violet|amber|rose|good|bad)\)$/);
  return token ? `var(--${token[1]}-text)` : `color-mix(in srgb, ${color} var(--text-mix), #000)`;
}

// True below Tailwind's `md` breakpoint. Static export renders the desktop layout first.
const PHONE = '(max-width: 767px)';
export function useIsPhone() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(PHONE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}

/** Keyboard and mouse activation for table rows. No role, so the cells stay readable to screen readers. */
export function rowPressable(onActivate: () => void, _label?: string) {
  return {
    tabIndex: 0,
    onClick: onActivate,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onActivate();
      }
    },
  };
}
