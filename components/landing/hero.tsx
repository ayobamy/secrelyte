'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CountdownRing } from '@/components/countdown-ring';
import { DEMO_KEY_NAME, DEMO_SECRET, REPO, V53_HERO } from '@/lib/brand/landing-content';
import { HERO_BODY, HERO_HEADLINE, HERO_LINES } from '@/lib/brand/hero-copy';
import { formatRevealSeconds, revealRatio, revealRemaining } from '@/lib/reveal-timer';

const SEALED_MASK = Array(18).fill('•').join('');

/**
 * Promoted v5.3 Chapter 1 (`166:2892` desktop, `167:2470` tablet, `167:2659` mobile):
 * commanding two-line Geist SemiBold hero with zero badge chrome above it, clear primary + source
 * CTAs, and the interactive Browser-vs-Server live product demonstration (`Demo data`).
 */
export function Hero() {
  const [locked, setLocked] = useState(false);
  const [demoOpen, setDemoOpen] = useState(true);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [announcement, setAnnouncement] = useState('');

  const liveRemaining = startedAt !== null ? revealRemaining(startedAt, now) : 0;
  const remaining = locked ? 0 : startedAt !== null ? liveRemaining : demoOpen ? 28_000 : 0;
  const revealed = !locked && remaining > 0;

  useEffect(() => {
    if (!revealed) return;
    const id =
      startedAt !== null
        ? window.setInterval(() => {
            const t = Date.now();
            if (revealRemaining(startedAt, t) === 0) {
              setStartedAt(null);
              setAnnouncement('Masked again.');
              return;
            }
            setNow(t);
          }, 100)
        : null;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setDemoOpen(false);
        setStartedAt(null);
        setAnnouncement('Hidden.');
      }
    }
    window.addEventListener('keydown', onKey);
    return () => {
      if (id !== null) window.clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [revealed, startedAt]);

  function toggleReveal() {
    if (revealed) {
      setDemoOpen(false);
      setStartedAt(null);
      setAnnouncement('Hidden.');
      return;
    }
    setLocked(false);
    setDemoOpen(false);
    const t = Date.now();
    setNow(t);
    setStartedAt(t);
    setAnnouncement('Revealed. Masks again automatically in 30 seconds.');
  }

  function toggleLock() {
    if (locked) {
      setLocked(false);
      setDemoOpen(false);
      setStartedAt(null);
      setAnnouncement('Vault ready. Secret remains sealed.');
      return;
    }
    setLocked(true);
    setDemoOpen(false);
    setStartedAt(null);
    setAnnouncement('Demo vault locked. Keys wiped from memory.');
  }

  return (
    <section
      aria-labelledby="hero-title"
      className="wrap flex flex-col items-center pt-11 pb-12 md:pt-[72px] md:pb-[72px] xl:pt-[108px] xl:pb-[104px]"
    >
      <div className="flex w-full max-w-[960px] flex-col items-start text-left md:items-center md:text-center">
        <h1 id="hero-title" aria-label={HERO_HEADLINE} className="l-display w-full">
          <span className="block text-ink">{HERO_LINES[0]}</span>
          <span className="block text-muted">{HERO_LINES[1]}</span>
        </h1>
        <p className="mt-5 max-w-[600px] text-[15px] leading-[23px] text-muted md:mt-6 md:text-[18px] md:leading-[28px]">
          {HERO_BODY}
        </p>

        <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center md:mt-8">
          <Link
            prefetch
            href="/signup"
            className="inline-flex h-11 items-center justify-center rounded-[8px] bg-signal px-5 text-[14px] font-semibold whitespace-nowrap text-canvas no-underline transition-[filter,transform] duration-200 hover:brightness-110 active:scale-[0.98]"
          >
            {V53_HERO.primaryCta}
          </Link>
          <a
            href={REPO.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] border border-line-strong bg-l-raised px-5 text-[14px] font-medium whitespace-nowrap text-ink no-underline transition-colors duration-200 hover:bg-l-raised-2"
          >
            {V53_HERO.secondaryCta} <span aria-hidden>↗</span>
          </a>
        </div>

        <p className="mt-4 font-jmono text-[12px] text-faint">{V53_HERO.microcopy}</p>
      </div>

      {/* Product Showcase: Browser Memory vs Server Storage */}
      <figure
        aria-labelledby="hero-showcase-caption"
        className="mt-10 w-full overflow-hidden rounded-[12px] border border-line bg-l-raised md:mt-14"
      >
        <figcaption id="hero-showcase-caption" className="sr-only">
          Authentic vault demonstration showing client-side decryption versus encrypted network
          requests received by Secrelyte servers.
        </figcaption>
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>

        {/* Top Chrome */}
        <div className="flex items-center justify-between gap-3 border-b border-line bg-inset px-4 py-3 md:px-6 md:py-3.5">
          <span className="font-jmono text-[12.5px] font-medium text-ink md:text-[13px]">
            {V53_HERO.frameCrumb}
          </span>
          <span className="font-jmono text-[12px] text-faint">{V53_HERO.demoBadge}</span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12">
          {/* Left Pane: Your browser */}
          <div className="flex flex-col justify-between gap-4 border-b border-line p-4 md:p-6 xl:col-span-7 xl:border-r xl:border-b-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[13px] font-semibold text-ink">
                {V53_HERO.browserLabel}
              </span>
              <span className="font-jmono text-[12px] text-faint">{V53_HERO.envs.join(' / ')}</span>
            </div>

            <div className="flex flex-col gap-2.5">
              {/* Highlighted Primary Secret Row */}
              <div
                className={`rounded-[10px] border p-3.5 transition-colors duration-200 ${
                  revealed ? 'border-l-exposed-border bg-l-exposed-well' : 'border-line bg-inset'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-jmono text-[12.5px] font-medium text-ink">
                      {DEMO_KEY_NAME}
                    </span>
                    <span className="font-jmono text-[12px] text-faint">· v3</span>
                  </div>
                  {revealed ? (
                    <div className="flex shrink-0 items-center gap-2 font-jmono text-[12px] text-exposed-ink">
                      <span className="tabular-nums">{formatRevealSeconds(remaining)}</span>
                      <CountdownRing
                        ratio={revealRatio(remaining)}
                        label={`${formatRevealSeconds(remaining)} remaining`}
                        size={16}
                      />
                    </div>
                  ) : (
                    <span className="shrink-0 font-jmono text-[12px] text-sealed-ink">
                      {locked ? 'Locked' : 'Sealed'}
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                  {revealed ? (
                    <span className="font-jmono text-[12.5px] text-ink">{DEMO_SECRET}</span>
                  ) : (
                    <span className="font-jmono text-[12px] text-sealed-ink">
                      {SEALED_MASK} · v3 · 7c2e91f4…
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={toggleReveal}
                    className="inline-flex h-7 items-center justify-center rounded-[6px] border border-line-strong bg-l-raised-2 px-2.5 font-jmono text-[12px] text-ink transition-colors duration-150 hover:bg-l-raised"
                  >
                    {revealed ? 'Hide (Esc)' : 'Reveal 30s'}
                  </button>
                </div>
              </div>

              {/* Sealed Sibling Rows */}
              {V53_PRIVATE_ROWS_FALLBACK.map((row) => (
                <div
                  key={row.name}
                  className="flex items-center justify-between gap-3 rounded-[10px] border border-line bg-inset px-3.5 py-3"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate font-jmono text-[12.5px] font-medium text-ink">
                      {row.name}
                    </span>
                    <span className="truncate font-jmono text-[12px] text-faint">
                      {SEALED_MASK} · {row.version} · {row.cipher}
                    </span>
                  </div>
                  <span className="shrink-0 font-jmono text-[12px] text-sealed-ink">Sealed</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[8px] border border-line bg-inset px-3.5 py-2.5">
              <span className="font-jmono text-[12px] text-faint">{V53_HERO.idleNote}</span>
              <button
                type="button"
                onClick={toggleLock}
                className="inline-flex h-7 items-center justify-center gap-1.5 rounded-[6px] border border-line-strong bg-l-raised px-2.5 font-jmono text-[12px] text-ink transition-colors duration-150 hover:bg-l-raised-2"
              >
                {locked ? 'Reopen demo' : 'Lock'}
              </button>
            </div>
          </div>

          {/* Right Pane: What our server receives */}
          <div className="flex flex-col justify-between gap-4 p-4 md:p-6 xl:col-span-5">
            <div className="flex flex-col gap-4">
              <span className="font-sans text-[13px] font-semibold text-ink">
                {V53_HERO.serverLabel}
              </span>

              <div className="flex flex-col divide-y divide-line border-y border-line">
                {V53_HERO.serverRows.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-4 py-2.5 text-[12.5px]"
                  >
                    <span className="text-muted">{item.label}</span>
                    <span
                      className={`font-jmono text-[12px] ${
                        item.tone === 'sealed' ? 'text-sealed-ink' : 'text-muted'
                      }`}
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-[10px] border border-line bg-canvas p-3 min-[390px]:p-3.5">
                <pre className="font-jmono text-[11px] leading-[18px] break-all whitespace-pre-wrap text-sealed-ink min-[390px]:text-[12px] min-[390px]:leading-[19px] min-[390px]:break-normal min-[390px]:whitespace-pre">
                  {V53_HERO.payloadLines.join('\n')}
                </pre>
              </div>
            </div>

            <p className="text-[12.5px] leading-[19px] text-faint">{V53_HERO.serverFootnote}</p>
          </div>
        </div>
      </figure>
    </section>
  );
}

const V53_PRIVATE_ROWS_FALLBACK = [
  { name: 'STRIPE_WEBHOOK_SECRET', version: 'v1', cipher: '19fa0c72…' },
  { name: 'STRIPE_RESTRICTED_KEY', version: 'v2', cipher: 'a91c5f07…' },
] as const;
