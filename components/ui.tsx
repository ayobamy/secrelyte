import type { ReactNode } from 'react';

/**
 * Shared dark v4.2 UI primitives matching Figma `01 · Design System` (`115:1451`..`115:1455`).
 * Class strings stay separated so buttons and links keep native semantics and accessibility props.
 */
export const EASE = 'duration-200 ease-[cubic-bezier(0.32,0.72,0,1)]';

/** Primary amber CTA (`Variant=Primary` in 115:1451). Disabled shifts to muted raised surface. */
export const PRIMARY_BUTTON = `group inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-signal px-5 text-[14px] font-semibold text-canvas no-underline transition-[filter,transform] ${EASE} hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-l-raised-2 disabled:text-faint disabled:hover:brightness-100 disabled:active:scale-100`;

/** Secondary raised dark pill/button (`Variant=Secondary`). */
export const QUIET_BUTTON = `inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border border-line-strong bg-l-raised-2 px-5 text-[14px] font-medium text-ink no-underline transition-colors ${EASE} hover:bg-l-raised`;

/** Row & form action buttons matching dark v4.2 Figma tables and drawers. */
const PILL = `inline-flex shrink-0 items-center justify-center gap-2 rounded-[8px] transition-[filter,background-color,transform] ${EASE} active:scale-[0.98] disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-l-raised-2 disabled:text-faint disabled:active:scale-100`;
const PILL_INK = `${PILL} bg-ink font-medium text-canvas hover:bg-ink/90`;
const PILL_RING = `${PILL} border border-line-strong bg-l-raised-2 font-medium text-ink hover:bg-l-raised`;
export const SMALL_INK = `${PILL_INK} h-8 px-3.5 text-[13px]`;
export const SMALL_QUIET = `${PILL_RING} h-8 px-3.5 text-[13px]`;
export const FIELD_INK = `${PILL_INK} h-11 px-4 text-[13.5px]`;
export const FIELD_QUIET = `${PILL_RING} h-11 px-4 text-[13.5px]`;
export const LOCK_BUTTON = `${PILL_RING} h-8 px-3 text-[13px]`;

/** Inline cross-link underlined in amber so links read unmistakably before hover. */
export const TEXT_LINK = `rounded-sm py-1 font-medium text-ink underline decoration-signal/70 decoration-[1.5px] underline-offset-4 transition-colors ${EASE} hover:text-signal-ink`;

/** Compact trailing arrow inside primary buttons matching Figma `Create vault ->` & `Unlock ->`. */
export function ArrowDot() {
  return (
    <span aria-hidden className={`transition-transform ${EASE} group-hover:translate-x-0.5`}>
      →
    </span>
  );
}

/** Spinner inside busy submit buttons while Argon2id runs locally. */
export function BusyDot() {
  return (
    <span aria-hidden className="grid h-5 w-5 shrink-0 place-items-center">
      <span className="spinner text-canvas" />
    </span>
  );
}

/** Eyebrow heading label in amber sans/mono matching dark v4.2 context headers. */
export function Eyebrow({ children, center = false }: { children: ReactNode; center?: boolean }) {
  return (
    <p
      className={`flex items-center gap-2.5 text-[12px] font-medium tracking-[0.04em] text-signal-ink ${center ? 'justify-center' : ''}`}
    >
      {children}
    </p>
  );
}

/** Restrained emblem glow marker on centered standalone cards (404 / locked). */
export function Beacon() {
  return (
    <div aria-hidden className="beacon">
      <span className="beacon-beam" />
      <span className="beacon-node" />
      <svg className="beacon-split h-8 w-20" viewBox="0 0 80 32" focusable="false">
        <path d="M40 0 L6 30" />
        <path d="M40 0 L40 32" />
        <path d="M40 0 L74 30" />
      </svg>
    </div>
  );
}

/** Semantic status dot: sealed green, attention amber, exposed coral, or neutral. */
export function StateDot({ tone }: { tone?: 'sealed' | 'attention' | 'error' }) {
  return <span aria-hidden className="state-dot" data-tone={tone} />;
}

/** Announced alert banner with left status dot on `#1C1214` dark error surface. */
export function InlineAlert({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <div
      id={id}
      role="alert"
      className="notice rise flex items-start gap-2.5 px-4 py-3 text-sm leading-6 text-exposed-ink"
      data-tone="error"
    >
      <span aria-hidden className="state-dot mt-[9px]" data-tone="error" />
      <p className="min-w-0 text-ink">{children}</p>
    </div>
  );
}

/** Field-specific validation error below an input, tied via aria-describedby. */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="field-message mt-2" data-tone="error">
      {children}
    </p>
  );
}
