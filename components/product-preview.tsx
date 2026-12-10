'use client';

import { useEffect, useState } from 'react';
import { CountdownRing } from '@/components/countdown-ring';
import { StatusTag } from '@/components/landing/status-tag';
import { DEMO_KEY_NAME, DEMO_SECRET } from '@/lib/brand/landing-content';
import { formatRevealSeconds, revealRatio, revealRemaining } from '@/lib/reveal-timer';

const MASK = '•'.repeat(22);

const PRODUCTS = [
  { name: 'Stripe', keys: 3, active: true },
  { name: 'Postgres', keys: 2, active: false },
  { name: 'Resend', keys: 1, active: false },
] as const;

const OTHER_KEYS = [
  { name: 'STRIPE_WEBHOOK_SECRET', version: 'v1' },
  { name: 'STRIPE_RESTRICTED_KEY', version: 'v2' },
] as const;

const SERVER_ROWS = [
  ['name', DEMO_KEY_NAME],
  ['bound to', 'product, secret id, v3'],
  ['vault key', 'wrapped'],
] as const;

/** A product's initial on a small tile, the way the vault lists it. */
function ProductTile({ name, active }: { name: string; active: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid h-5 w-5 shrink-0 place-items-center rounded-[5px] font-mono text-[12px] font-semibold ${active ? 'bg-ink text-canvas' : 'bg-raised text-muted ring-1 ring-line'}`}
    >
      {name[0]}
    </span>
  );
}

/**
 * The hero's working product, framed as the app: the vault's sidebar, the open product with
 * its keys, and an inspector showing what our server stores for the same secret, behind an
 * amber seam. Reveal is keyboard-operable, shows the value with a countdown ring and re-masks
 * at 30 seconds. The inspector never changes when you reveal. That contrast is the guarantee.
 *
 * On first load the value is on screen for a moment, then sealed: dots, then the ciphertext
 * row written on the server side. The plaintext is drawn from a data attribute by CSS, so it
 * is never text in the document, and it is dropped after the first interaction so the
 * sequence cannot replay.
 */
export function ProductPreview() {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const [touched, setTouched] = useState(false);

  const remaining = startedAt === null ? 0 : revealRemaining(startedAt, now);
  const revealed = startedAt !== null && remaining > 0;
  const state = revealed ? 'revealed' : 'masked';

  useEffect(() => {
    if (startedAt === null) {
      return;
    }
    const id = window.setInterval(() => {
      const t = Date.now();
      if (revealRemaining(startedAt, t) === 0) {
        setStartedAt(null);
        setAnnouncement('Masked again.');
        return;
      }
      setNow(t);
    }, 100);
    // Escape hides the value from anywhere on the page while it is on screen.
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setStartedAt(null);
        setAnnouncement('Hidden.');
      }
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [startedAt]);

  function toggle() {
    setTouched(true);
    if (revealed) {
      setStartedAt(null);
      setAnnouncement('Hidden.');
      return;
    }
    const t = Date.now();
    setNow(t);
    setStartedAt(t);
    setAnnouncement('Revealed. It masks itself again in 30 seconds.');
  }

  return (
    <figure aria-labelledby="preview-caption" className="app-frame">
      <figcaption id="preview-caption" className="sr-only">
        A working preview of a Secrelyte vault. Reveal shows one sample value for 30 seconds.
      </figcaption>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      {/* Window chrome: where you are, and the state of the vault. */}
      <div className="flex h-11 items-center justify-between gap-3 border-b border-line px-4">
        <p className="flex min-w-0 items-center gap-2 text-[13px]">
          <span className="text-faint">Vault</span>
          <span aria-hidden className="text-faint">
            /
          </span>
          <span className="truncate font-medium text-ink">Stripe</span>
        </p>
        <p
          className={`flex shrink-0 items-center gap-2 font-mono text-[12px] ${revealed ? 'text-exposed-ink' : 'text-faint'}`}
        >
          <span
            aria-hidden
            className={`h-1.5 w-1.5 rounded-full ${revealed ? 'bg-exposed' : 'bg-sealed'}`}
          />
          {revealed ? '1 value on screen' : '3 keys, masked'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[11.5rem_minmax(0,1fr)] lg:grid-cols-[12.5rem_minmax(0,1fr)_24rem]">
        {/* Sidebar */}
        <div className="hidden border-r border-line bg-inset px-3 py-4 md:block">
          <p className="px-2 text-[12px] font-medium text-faint">Products</p>
          <ul aria-label="Products" className="mt-2 space-y-0.5">
            {PRODUCTS.map((p) => (
              <li
                key={p.name}
                className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] ${p.active ? 'bg-raised text-ink' : 'text-muted'}`}
              >
                <ProductTile name={p.name} active={p.active} />
                <span className="flex-1 truncate">{p.name}</span>
                <span className="font-mono text-[12px] text-faint">{p.keys}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 px-2 text-[12px] font-medium text-faint">Sharing</p>
          <p className="mt-2 flex items-center justify-between gap-2 px-2 py-1.5 text-[13px] text-faint">
            Links
            <StatusTag status="next" />
          </p>
        </div>

        {/* The open product */}
        <div className="min-w-0 px-4 pt-5 pb-6 sm:px-6 lg:pr-20">
          <div className="flex items-center gap-2.5">
            <ProductTile name="Stripe" active />
            <p className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Stripe</p>
            <span className="pill">production</span>
          </div>

          <ul aria-label="Keys in Stripe" className="mt-5 border-t border-line">
            <li className="py-4">
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-[13px] font-medium text-ink">{DEMO_KEY_NAME}</p>
                <p className="font-mono text-[12px] text-faint">v3</p>
              </div>

              <div className="value-box mt-3 px-3.5 py-2.5" data-state={state}>
                <div className="flex h-7 items-center justify-between gap-3">
                  {revealed ? (
                    <p
                      className="unmask min-w-0 truncate font-mono text-[15px] text-ink"
                      translate="no"
                    >
                      {DEMO_SECRET}
                    </p>
                  ) : (
                    <p className="relative min-w-0 flex-1 font-mono text-[15px] tracking-[0.16em]">
                      <span className="sr-only">Masked value</span>
                      {touched ? null : (
                        <span aria-hidden className="intro-plain" data-plain={DEMO_SECRET} />
                      )}
                      <span aria-hidden className="seal-in sealed-dots">
                        {MASK}
                      </span>
                    </p>
                  )}
                  <span
                    aria-hidden
                    className={revealed ? 'shrink-0 text-exposed-ink' : 'invisible shrink-0'}
                  >
                    <CountdownRing ratio={revealRatio(remaining)} label="" size={20} />
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="stack-swap min-w-0 text-sm leading-5 text-muted">
                  <span className={revealed ? 'invisible' : undefined}>
                    Masked by default. One value at a time.
                  </span>
                  <span className={revealed ? undefined : 'invisible'}>
                    Masks again in{' '}
                    <span className="font-mono text-exposed-ink tabular-nums">
                      {formatRevealSeconds(remaining)}
                    </span>
                    . Esc hides it now.
                  </span>
                </p>
                <button
                  type="button"
                  onClick={toggle}
                  className={
                    revealed
                      ? 'h-8 min-w-[8.5rem] shrink-0 rounded-full bg-raised px-4 text-[13px] font-medium text-ink ring-1 ring-line-strong transition-[transform,background-color] duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-line-strong active:scale-[0.98]'
                      : 'h-8 min-w-[8.5rem] shrink-0 rounded-full bg-ink px-4 text-[13px] font-medium text-canvas transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:opacity-90 active:scale-[0.98]'
                  }
                >
                  {revealed ? 'Hide now' : 'Reveal for 30s'}
                </button>
              </div>
            </li>
            {OTHER_KEYS.map((key) => (
              <li
                key={key.name}
                className="flex items-center justify-between gap-3 border-t border-line py-3"
              >
                <p className="min-w-0 truncate font-mono text-[13px] text-muted">{key.name}</p>
                <p className="flex shrink-0 items-center gap-3">
                  <span className="sr-only">Masked</span>
                  <span aria-hidden className="sealed-dots font-mono text-[13px] tracking-[0.16em]">
                    ••••••••
                  </span>
                  <span className="font-mono text-[12px] text-faint">{key.version}</span>
                </p>
              </li>
            ))}
          </ul>
        </div>

        {/* What our server stores for the same secret */}
        <div className="seam min-w-0 bg-inset px-4 pt-10 pb-6 sm:px-6 md:col-span-2 lg:col-span-1 lg:pt-5 lg:pl-20">
          <span className="seam-chip">
            <span className="sr-only">Crossing to the server: </span>
            ciphertext
          </span>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] font-medium text-ink">On our server</p>
            <p className="seal-badge flex items-center gap-1.5 font-mono text-[12px] text-sealed-ink">
              <span aria-hidden className="sealed-dot" />
              sealed
            </p>
          </div>
          <dl className="mt-4 grid grid-cols-[5.25rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 border-t border-line pt-4 font-mono text-[12px]">
            <dt className="text-faint">{SERVER_ROWS[0][0]}</dt>
            <dd className="truncate text-ink">{SERVER_ROWS[0][1]}</dd>
            <dt className="text-faint">ciphertext</dt>
            <dd className="min-w-0 text-ink">
              <span className="seal-cipher inline-block max-w-full truncate align-bottom">
                7c2e91f40ad8b3e6a91c5f07e2b3…
              </span>
            </dd>
            {SERVER_ROWS.slice(1).map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-faint">{label}</dt>
                <dd className="truncate text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <p
            className="server-note stack-swap mt-5 border-t border-line pt-4 text-sm leading-5 text-muted"
            data-state={state}
          >
            <span className={revealed ? 'invisible' : undefined}>
              The same secret, as we store it. The name is readable. The value is not.
            </span>
            <span className={revealed ? undefined : 'invisible'}>
              Unchanged. The reveal happened in your browser.
            </span>
          </p>
        </div>
      </div>
    </figure>
  );
}
