'use client';

import type React from "react";

import { useEffect, useState } from 'react';

/** Props that make a non-button element (a table row) keyboard-operable: focusable, Enter and Space activate. */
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

/** True below Tailwind's `md` breakpoint (768px). Charts use it to angle category labels on phones. */
export function useBelowMd() {
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setBelow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return below;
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
