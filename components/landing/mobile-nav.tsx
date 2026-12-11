'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Mark } from '@/components/mark';
import { REPO } from '@/lib/brand/landing-content';

const DRAWER_LINKS = [
  {
    href: '/security',
    label: 'Security & Limits',
    detail: 'Public CI tests, strict CSP, and 6 documented limits',
    external: false,
  },
  {
    href: '/pricing',
    label: 'Pricing',
    detail: 'Free $0 · Pro $8/mo or $80/yr · Studio $24/mo · Self-host',
    external: false,
  },
  {
    href: REPO.href,
    label: 'GitHub Source',
    detail: 'Public repository · AGPL-3.0 open core',
    external: true,
  },
  {
    href: '/legal',
    label: 'Legal Hub',
    detail: 'Terms, Privacy Policy, EU DPA, Zero-Knowledge Clause',
    external: false,
  },
] as const;

/**
 * Mobile marketing navigation drawer matching Figma `Landing / Mobile Navigation Open (390)`
 * (`167:2969`). Handles Escape dismissal, restores trigger focus on close, and keeps every
 * internal route prefetched.
 */
export function MobileNav({ current }: { current?: string }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div className="md:hidden">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-marketing-nav"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center justify-center rounded-[8px] border border-line-strong bg-l-raised-2 px-3 text-[13px] font-medium text-ink transition-colors duration-200 hover:bg-l-raised"
      >
        Menu
      </button>

      {open ? (
        <div
          id="mobile-marketing-nav"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
          className="fixed inset-0 z-50 flex h-dvh w-screen flex-col justify-between overflow-y-auto bg-base font-inter"
        >
          <div className="flex flex-col">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <Link
                prefetch
                href="/"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 text-ink no-underline"
              >
                <Mark size={22} weight={2.6} title="" />
                <span className="font-sans text-[16px] font-semibold tracking-[-0.02em]">
                  Secrelyte
                </span>
              </Link>
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                className="inline-flex h-9 items-center justify-center rounded-[8px] border border-line-strong bg-l-raised-2 px-3 text-[13px] font-medium text-ink transition-colors duration-200 hover:bg-l-raised"
              >
                Close
              </button>
            </div>

            <nav aria-label="Mobile sections" className="flex flex-col px-5">
              {DRAWER_LINKS.map((item) =>
                item.external ? (
                  <a
                    key={item.href}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpen(false)}
                    className="flex flex-col gap-1 border-b border-line py-5 no-underline"
                  >
                    <span className="font-sans text-[18px] font-medium text-ink">
                      {item.label} <span aria-hidden>↗</span>
                    </span>
                    <span className="text-[13px] text-muted">{item.detail}</span>
                  </a>
                ) : (
                  <Link
                    key={item.href}
                    prefetch
                    href={item.href}
                    aria-current={current === item.href ? 'page' : undefined}
                    onClick={() => setOpen(false)}
                    className="flex flex-col gap-1 border-b border-line py-5 no-underline"
                  >
                    <span className="font-sans text-[18px] font-medium text-ink">{item.label}</span>
                    <span className="text-[13px] text-muted">{item.detail}</span>
                  </Link>
                ),
              )}
            </nav>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-line bg-inset px-5 pt-5 pb-7">
            <Link
              prefetch
              href="/signup"
              onClick={() => setOpen(false)}
              className="inline-flex h-11 items-center justify-center rounded-[8px] bg-signal px-5 text-[14px] font-semibold text-canvas no-underline transition-[filter] duration-200 hover:brightness-110"
            >
              Create a free vault
            </Link>
            <Link
              prefetch
              href="/login"
              onClick={() => setOpen(false)}
              className="inline-flex h-11 items-center justify-center rounded-[8px] border border-line-strong bg-l-raised-2 px-5 text-[14px] font-medium text-ink no-underline transition-colors duration-200 hover:bg-l-raised"
            >
              Unlock existing vault
            </Link>
            <p className="pt-1 text-center font-jmono text-[12px] text-faint">
              Open core (AGPL-3.0) · Commercial team license
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
