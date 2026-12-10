import { CountdownRing } from '@/components/countdown-ring';
import { PreviewButton } from '@/components/landing/preview-button';
import { StatusTag } from '@/components/landing/status-tag';
import { CLAUDE, DEMO_KEY_NAME, DEMO_SECRET } from '@/lib/brand/landing-content';

/*
 * Product moments for the four steps. In the Live panels, controls are illustrations (the hero
 * card is the operable demo). In the Next panels, controls are real buttons that say plainly
 * that nothing happened, because the capability has not shipped.
 */

const FILTERS = ['All', 'Stripe', 'Postgres', 'Resend'] as const;

const STRIPE_KEYS = [
  { name: DEMO_KEY_NAME, sealed: '7c2e91f40ad8b3e6' },
  { name: 'STRIPE_WEBHOOK_SECRET', sealed: '19fa0c72b84ed3a5' },
  { name: 'STRIPE_RESTRICTED_KEY', sealed: 'a91c5f07e2b34d61' },
] as const;

/** Pick: filter by product, then the key by its readable name. Every value is still sealed. */
export function PickFragment() {
  return (
    <div className="chip-card overflow-hidden">
      <ul
        aria-label="Filter by product"
        className="flex flex-wrap gap-1.5 border-b border-line px-4 py-3"
      >
        {FILTERS.map((name) => (
          <li
            key={name}
            className={
              name === 'Stripe'
                ? 'rounded-full bg-ink px-3 py-1 text-[13px] font-medium text-canvas'
                : 'rounded-full px-3 py-1 text-[13px] text-muted ring-1 ring-line-strong'
            }
          >
            {name}
          </li>
        ))}
      </ul>
      <ul aria-label="Keys in Stripe">
        {STRIPE_KEYS.map((key, i) => (
          <li
            key={key.name}
            className="key-row flex items-center justify-between gap-4 border-b border-line px-4 py-3 last:border-b-0"
            data-active={i === 0 ? 'true' : 'false'}
          >
            <span className="min-w-0 truncate font-mono text-[13px] text-ink">{key.name}</span>
            <span className="shrink-0 font-mono text-[12px] text-sealed-ink max-[400px]:hidden">
              {key.sealed}…
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RevealFragment() {
  return (
    <div className="chip-card p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-[13px] font-medium text-ink">{DEMO_KEY_NAME}</p>
        <p className="font-mono text-[12px] text-muted">v3</p>
      </div>
      <div className="value-box mt-3 px-3.5 py-3" data-state="revealed">
        <div className="flex h-7 items-center justify-between gap-3">
          <p className="min-w-0 truncate font-mono text-[15px] text-ink" translate="no">
            {DEMO_SECRET}
          </p>
          <span aria-hidden className="shrink-0 text-exposed-ink">
            <CountdownRing ratio={1} label="" size={20} />
          </span>
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-muted">
        Plaintext on screen, with a visible countdown. At{' '}
        <span className="font-mono text-exposed-ink">30s</span> it masks itself again.
      </p>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
        <p className="font-mono text-[13px] text-muted">STRIPE_WEBHOOK_SECRET</p>
        <p className="flex items-center gap-2">
          <span className="sr-only">Masked</span>
          <span aria-hidden className="sealed-dots font-mono text-[13px] tracking-[0.16em]">
            ••••••••
          </span>
        </p>
      </div>
    </div>
  );
}

export function SendFragment() {
  const rows = [
    ['To', CLAUDE.recipient],
    ['Expires', '24 hours'],
    ['View limit', '3 views'],
    ['Recipient', 'Proves the inbox with a code'],
  ] as const;
  return (
    <div className="chip-card p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink">New share link</p>
        <StatusTag status="next" />
      </div>
      <p className="mt-1 font-mono text-[12px] text-muted">Stripe · {DEMO_KEY_NAME}</p>
      <dl className="mt-4 divide-y divide-line border-y border-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-2.5 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <PreviewButton
        label="Create link"
        hint="Designed, not shipped."
        response="Preview only. Share links are Next, so no link was created."
      />
    </div>
  );
}

export function WatchFragment() {
  return (
    <div className="chip-card p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm font-semibold text-ink">
          {DEMO_KEY_NAME} <span className="font-normal text-muted">to {CLAUDE.recipient}</span>
        </p>
        <StatusTag status="next" />
      </div>
      <ol className="mt-4 space-y-3 border-l border-line pl-4">
        <li className="relative text-sm text-ink">
          <span
            aria-hidden
            className="absolute top-1.5 -left-[1.3rem] h-2 w-2 rounded-full bg-ink ring-4 ring-paper"
          />
          Opened, code verified
          <span className="block text-[13px] text-faint">2 minutes ago · 1 of 3 views used</span>
        </li>
        <li className="relative text-sm text-ink">
          <span
            aria-hidden
            className="absolute top-1.5 -left-[1.3rem] h-2 w-2 rounded-full bg-line ring-4 ring-paper"
          />
          Link created
          <span className="block text-[13px] text-faint">22 hours ago · 24-hour expiry</span>
        </li>
      </ol>
      <div className="mt-4 border-t border-line pt-3">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted">Expires in</span>
          <span className="font-mono text-ink">1h 52m</span>
        </div>
        <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full bg-line">
          <div className="h-full w-[8%] rounded-full bg-ink" />
        </div>
      </div>
      <PreviewButton
        label="Revoke"
        tone="exposed"
        hint="Revoking cannot un-see a viewed key. Rotate it."
        response="Preview only. Revocation is Next, so nothing changed."
      />
    </div>
  );
}
