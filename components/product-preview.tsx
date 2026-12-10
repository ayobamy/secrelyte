'use client';

import { useEffect, useState } from 'react';
import { CountdownRing } from '@/components/countdown-ring';
import { DEMO_KEY_NAME, DEMO_SECRET } from '@/lib/brand/landing-content';
import { formatRevealSeconds, revealRatio, revealRemaining } from '@/lib/reveal-timer';

const MASK = '•'.repeat(22);

const OTHER_KEYS = [
  { name: 'STRIPE_WEBHOOK_SECRET', version: 'v1' },
  { name: 'STRIPE_RESTRICTED_KEY', version: 'v2' },
] as const;

const SERVER_ROWS = [
  ['name', DEMO_KEY_NAME],
  ['bound to', 'product, secret id, v3'],
  ['vault key', 'wrapped'],
] as const;

/**
 * The hero's live product moment, in one wide frame: this browser on the left, what our
 * server stores on the right, an amber seam between them. Reveal is keyboard-operable, turns
 * the value box exposed-red with a countdown ring, and re-masks at 30 seconds. The server
 * column never changes when you reveal. That contrast is the guarantee, shown.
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
    <figure aria-labelledby="preview-caption">
      <figcaption id="preview-caption" className="sr-only">
        A working preview of a Secrelyte vault. Reveal shows one sample value for 30 seconds.
      </figcaption>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-line bg-base font-mono text-[11px] font-semibold text-ink"
          >
            S
          </span>
          <p className="truncate text-sm font-semibold text-ink">Stripe</p>
          <span className="pill">production</span>
        </div>
        <p
          className={`shrink-0 font-mono text-[11px] ${revealed ? 'text-exposed-ink' : 'text-muted'}`}
        >
          {revealed ? '1 value on screen' : '3 keys, masked'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 px-4 pt-5 pb-6 sm:px-6 lg:pr-14">
          <p className="text-xs text-muted">This browser</p>
          <ul aria-label="Keys in Stripe" className="mt-3">
            <li className="pb-4">
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-[12.5px] font-medium text-ink">{DEMO_KEY_NAME}</p>
                <p className="font-mono text-[11px] text-muted">v3</p>
              </div>

              <div className="value-box mt-2.5 px-3.5 py-2.5" data-state={state}>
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

              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="stack-swap min-w-0 text-xs leading-5 text-muted">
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
                      ? 'h-9 min-w-[8.5rem] shrink-0 rounded-full bg-paper px-4 text-sm text-ink ring-1 ring-line transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-base active:scale-[0.98]'
                      : 'h-9 min-w-[8.5rem] shrink-0 rounded-full bg-ink px-4 text-sm text-paper transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-ink/90 active:scale-[0.98]'
                  }
                >
                  {revealed ? 'Hide now' : 'Reveal for 30s'}
                </button>
              </div>
            </li>
            {OTHER_KEYS.map((key) => (
              <li
                key={key.name}
                className="flex items-center justify-between gap-3 border-t border-line py-2.5"
              >
                <p className="min-w-0 truncate font-mono text-[12.5px] text-muted">{key.name}</p>
                <p className="flex shrink-0 items-center gap-3">
                  <span className="sr-only">Masked</span>
                  <span aria-hidden className="sealed-dots font-mono text-[13px] tracking-[0.16em]">
                    ••••••••
                  </span>
                  <span className="font-mono text-[11px] text-muted">{key.version}</span>
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="seam min-w-0 bg-base px-4 pt-7 pb-6 sm:px-6 lg:pt-5 lg:pl-10">
          <span className="seam-chip">
            <span className="sr-only">Crossing to the server: </span>
            ciphertext
          </span>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted">On our server</p>
            <p className="seal-badge flex items-center gap-1.5 font-mono text-[11px] text-sealed-ink">
              <span aria-hidden className="sealed-dot" />
              sealed
            </p>
          </div>
          <dl className="mt-3 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 font-mono text-[12px]">
            <dt className="text-muted">{SERVER_ROWS[0][0]}</dt>
            <dd className="truncate text-ink">{SERVER_ROWS[0][1]}</dd>
            <dt className="text-muted">ciphertext</dt>
            <dd className="min-w-0 text-ink">
              <span className="seal-cipher inline-block max-w-full truncate align-bottom">
                7c2e91f40ad8b3e6a91c5f07e2b3…
              </span>
            </dd>
            {SERVER_ROWS.slice(1).map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted">{label}</dt>
                <dd className="truncate text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <p
            className="server-note stack-swap mt-4 border-t border-line pt-3 text-xs leading-5 text-muted"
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
