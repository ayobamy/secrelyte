'use client';

import { useEffect } from 'react';

/**
 * Opens the first landing question on wide screens only. The desktop frame (Figma 13:180) shows
 * it open and the phone frame (14:209) closed; an `open` attribute cannot differ by breakpoint,
 * so the server renders every question closed and this opens the flagged one from 768px up.
 * The FAQ sits far below the fold, so the change happens before anyone scrolls to it.
 */
export function FaqDesktopOpen() {
  useEffect(() => {
    if (!window.matchMedia('(min-width: 768px)').matches) return;
    for (const item of document.querySelectorAll<HTMLDetailsElement>(
      'details[data-desktop-open]',
    )) {
      item.open = true;
    }
  }, []);
  return null;
}
