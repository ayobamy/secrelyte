'use client';

import { useEffect, useState } from 'react';
import { CountdownRing } from '@/components/countdown-ring';
import { DEMO_KEY_NAME, DEMO_SECRET, HERO_PREVIEW } from '@/lib/brand/landing-content';
import { formatRevealSeconds, revealRatio, revealRemaining } from '@/lib/reveal-timer';

const DESKTOP_MASK = Array(22).fill('•').join(' ');
const MOBILE_MASK = Array(11).fill('•').join(' ');

/** A product's initial on a small tile, the way the vault lists it. */
function ProductTile({ name, active }: { name: string; active: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid size-5 shrink-0 place-items-center rounded-[5px] text-[12px] font-semibold ${active ? 'bg-ink text-canvas' : 'bg-l-raised text-faint'}`}
    >
      {name[0]}
    </span>
  );
}

/**
 * The hero's working product, framed as the app (Figma 12:129 and, on a phone, 14:95): the
 * vault's sidebar, the open product with its keys, and a floating inspector showing what our
 * server stores for the same secret. Reveal is keyboard-operable, shows the value with a
 * countdown ring and re-masks at 30 seconds; Escape hides it at once. The inspector never
 * changes when you reveal. That contrast is the guarantee.
 *
 * On first load the value is on screen for a moment, then sealed. The plaintext is drawn from
 * a data attribute by CSS, so it is never text in the document, and it is dropped after the
 * first interaction so the sequence cannot replay.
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
    <figure
      aria-labelledby="preview-caption"
      className="relative font-inter leading-[normal] md:h-[510px]"
    >
      <figcaption id="preview-caption" className="sr-only">
        {HERO_PREVIEW.caption}
      </figcaption>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <div className="app-frame md:h-[472px]">
        {/* Window chrome: where you are, and the state of the vault. */}
        <div className="flex items-center justify-between gap-3 border-b border-line bg-inset px-[14px] py-[10px] md:h-11 md:px-5 md:py-0">
          <p className="flex min-w-0 items-center gap-1 text-[12px] font-medium text-ink md:gap-2 md:text-[13px]">
            <span className="md:font-normal md:text-faint">{HERO_PREVIEW.crumbRoot}</span>
            <span aria-hidden className="md:font-normal md:text-faint">
              /
            </span>
            <span className="truncate">{HERO_PREVIEW.crumbProduct}</span>
          </p>
          <p
            className={`flex shrink-0 items-center gap-1.5 text-[12px] font-medium md:gap-[7px] md:text-[12.5px] md:font-normal ${revealed ? 'text-exposed-ink' : 'text-faint'}`}
          >
            <span
              aria-hidden
              className={`size-1.5 rounded-full ${revealed ? 'bg-exposed-ink' : 'bg-sealed-ink'}`}
            />
            {revealed ? HERO_PREVIEW.revealed : HERO_PREVIEW.masked}
          </p>
        </div>

        <div className="lg:grid lg:h-[428px] lg:grid-cols-[180px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)]">
          {/* Sidebar */}
          <div className="hidden flex-col gap-1.5 border-r border-line bg-inset px-[14px] pt-[22px] pb-5 lg:flex">
            <p className="pb-1.5 pl-2.5 text-[12px] font-medium text-faint">
              {HERO_PREVIEW.productsLabel}
            </p>
            <ul aria-label={HERO_PREVIEW.productsLabel} className="flex flex-col gap-1.5">
              {HERO_PREVIEW.products.map((p, i) => (
                <li
                  key={p.name}
                  className={`flex items-center justify-between rounded-[8px] px-2.5 py-2 ${i === 0 ? 'bg-l-raised-2' : ''}`}
                >
                  <span className="flex items-center gap-2.5">
                    <ProductTile name={p.name} active={i === 0} />
                    <span
                      className={`text-[13px] ${i === 0 ? 'font-medium text-ink' : 'text-muted'}`}
                    >
                      {p.name}
                    </span>
                  </span>
                  {/* text-3 on the raised-2 row would fall under 4.5:1, so the count is text-2. */}
                  <span className={`text-[12px] ${i === 0 ? 'text-muted' : 'text-faint'}`}>
                    {p.keys}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* The open product */}
          <div className="min-w-0 px-[14px] py-4 md:flex md:flex-col md:gap-6 md:px-7 md:pt-9 md:pb-8 lg:px-11">
            <div className="hidden items-center gap-3 md:flex">
              <p className="text-[22px] font-semibold tracking-[-0.02em] text-ink">
                {HERO_PREVIEW.crumbProduct}
              </p>
              <span className="rounded-full border border-line px-3 py-[5px] text-[12px] text-muted">
                {HERO_PREVIEW.environment}
              </span>
            </div>

            <ul aria-label="Keys in Stripe">
              <li className="flex flex-col gap-3 md:gap-[14px] md:border-y md:border-line md:py-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-mono text-[12px] font-medium text-ink md:text-[13px] md:font-normal">
                    {DEMO_KEY_NAME}
                  </p>
                  <p className="hidden text-[12px] text-faint md:block">{HERO_PREVIEW.version}</p>
                </div>

                <div
                  className="value-box flex items-center justify-between gap-3 py-2 pr-2 pl-3 md:pl-[18px]"
                  data-state={state}
                >
                  {revealed ? (
                    <p
                      className="unmask flex min-w-0 items-center gap-3 font-mono text-[13px] text-ink md:text-[14px]"
                      translate="no"
                    >
                      <span className="truncate">{DEMO_SECRET}</span>
                      <span aria-hidden className="shrink-0 text-exposed-ink">
                        <CountdownRing ratio={revealRatio(remaining)} label="" size={20} />
                      </span>
                      <span className="sr-only">
                        Masks again in {formatRevealSeconds(remaining)}.
                      </span>
                    </p>
                  ) : (
                    <p className="relative min-w-0 flex-1 overflow-hidden font-mono text-[13px] whitespace-nowrap text-muted md:text-[14px]">
                      <span className="sr-only">Masked value</span>
                      {touched ? null : (
                        <span aria-hidden className="intro-plain" data-plain={DEMO_SECRET} />
                      )}
                      <span aria-hidden className="seal-in inline-block">
                        <span className="md:hidden">{MOBILE_MASK}</span>
                        <span className="hidden md:inline">{DESKTOP_MASK}</span>
                      </span>
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={toggle}
                    className={`shrink-0 rounded-[7px] px-3 py-1.5 text-[12px] font-medium transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] md:rounded-[8px] md:px-4 md:py-2 md:text-[13px] ${revealed ? 'border border-line-strong bg-l-raised text-ink hover:bg-l-raised-2' : 'bg-ink text-canvas hover:opacity-90'}`}
                  >
                    {revealed ? (
                      HERO_PREVIEW.hide
                    ) : (
                      <>
                        {HERO_PREVIEW.revealShort}
                        <span className="hidden md:inline">
                          {HERO_PREVIEW.reveal.slice(HERO_PREVIEW.revealShort.length)}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </li>
              {HERO_PREVIEW.otherKeys.map((key) => (
                <li
                  key={key.name}
                  className="hidden items-center gap-7 py-2.5 whitespace-nowrap md:mt-6 md:flex"
                >
                  <p className="font-mono text-[13px] text-muted">{key.name}</p>
                  <p className="font-mono text-[13px] text-faint">
                    <span className="sr-only">Masked</span>
                    <span aria-hidden>••••••••</span>
                  </p>
                  <p className="text-[12px] text-faint">{key.version}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* What our server stores, on a phone: a strip under the key. */}
        <div className="flex flex-col gap-2 border-t border-line bg-inset p-[14px] md:hidden">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[12px] font-semibold text-ink">{HERO_PREVIEW.server.mobileTitle}</p>
            <p className="seal-badge flex items-center gap-[5px] text-[12px] font-medium text-sealed-ink">
              <span aria-hidden className="size-1.5 rounded-full bg-sealed-ink" />
              {HERO_PREVIEW.server.badge}
            </p>
          </div>
          {HERO_PREVIEW.server.mobileRows.map(([label, value], i) => (
            <p
              key={label}
              className={`l-pre font-mono text-[12px] ${i === 0 ? 'text-muted' : 'text-sealed-ink'}`}
            >
              {`${label.padEnd(12)}${value}`}
            </p>
          ))}
        </div>

        <div aria-hidden className="frame-fade hidden md:block" />
      </div>

      {/* What our server stores for the same secret: the floating inspector. */}
      <div className="inspector absolute top-[286px] right-6 hidden w-[340px] flex-col gap-[14px] px-6 py-5 md:flex lg:right-8 lg:w-[380px] xl:w-[420px]">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] font-medium text-ink">{HERO_PREVIEW.server.title}</p>
          <p className="seal-badge flex items-center gap-1.5 text-[12.5px] text-sealed-ink">
            <span aria-hidden className="size-1.5 rounded-full bg-sealed-ink" />
            {HERO_PREVIEW.server.badge}
          </p>
        </div>
        <dl className="flex flex-col gap-2.5 border-t border-line pt-3 text-[13px]">
          {HERO_PREVIEW.server.rows.map(([label, value], i) => (
            <div key={label} className="flex items-center justify-between gap-3">
              <dt className="text-faint">{label}</dt>
              <dd>
                {i === 0 ? (
                  <span className="font-mono text-[12.5px] text-ink">{value}</span>
                ) : i === 1 ? (
                  <span className="cipher-chip">{value}</span>
                ) : (
                  <span className="text-muted">{value}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </figure>
  );
}
