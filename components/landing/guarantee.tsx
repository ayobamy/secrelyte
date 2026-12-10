import { GUARANTEE } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';

const CIPHER = [
  '7c2e 91f4',
  '0ad8 b3e6',
  'a91c 5f07',
  'e2b3 4d61',
  '19fa 0c72',
  'b84e d3a5',
] as const;

/**
 * The guarantee as one picture. The lit side, a step up in surface, holds every step that
 * touches plaintext, from the password to the cipher. The amber chip on the seam is the only
 * thing that crosses. The dark side says what the server holds and what it can do with it.
 */
export function Guarantee() {
  const browser = GUARANTEE.steps.filter((step) => step.zone === 'browser');
  const server = GUARANTEE.steps.filter((step) => step.zone === 'server');
  return (
    <section id="guarantee" aria-labelledby="guarantee-title" className="wrap section">
      <SectionHeading
        id="guarantee-title"
        title={GUARANTEE.title}
        continuation={GUARANTEE.continuation}
      />

      <figure
        data-reveal
        aria-labelledby="split-caption"
        className="frame mt-14 grid grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
      >
        <figcaption id="split-caption" className="sr-only">
          Your password, the encryption key and every plaintext value stay in your browser. The
          server receives a login key derived from your password, ciphertext, wrapped keys, and
          product and key names, which it stores readable. It holds no key that opens the
          ciphertext.
        </figcaption>

        <div className="relative bg-raised px-5 py-7 sm:px-8 sm:py-8">
          <p className="flex items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-ink">{GUARANTEE.lit}</span>
            <span className="font-mono text-[12px] text-faint">plaintext stays here</span>
          </p>
          <ol className="flow-rail mt-6">
            {browser.map((step) => (
              <li
                key={step.id}
                className="grid grid-cols-1 gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[12rem_minmax(0,1fr)]"
              >
                <p className="text-sm font-medium text-ink">{step.title}</p>
                <p className="text-sm text-muted">{step.detail}</p>
              </li>
            ))}
          </ol>
          <span className="seam-chip">
            <span className="sr-only">Crossing to the server: </span>
            ciphertext
          </span>
        </div>

        <div className="flex flex-col border-t border-line-strong bg-inset px-5 pt-10 pb-7 sm:px-8 lg:border-t-0 lg:border-l lg:pt-8 lg:pl-16">
          <p className="flex items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-ink">{GUARANTEE.dark}</span>
            <span className="font-mono text-[12px] text-faint">no key</span>
          </p>
          <div className="mt-6">
            <p className="text-[13px] text-faint">{GUARANTEE.holds}</p>
            {server.map((item) => (
              <div key={item.id} className="mt-2">
                <p className="text-sm font-medium text-ink">{item.title}</p>
                <p className="text-sm text-muted">{item.detail}</p>
              </div>
            ))}
            <p className="mt-4 grid grid-cols-3 gap-x-4 gap-y-1.5 font-mono text-[13px] text-sealed-ink">
              {CIPHER.map((row) => (
                <span key={row}>{row}</span>
              ))}
            </p>
          </div>
          <div className="mt-auto border-t border-line pt-6 max-lg:mt-8">
            <p className="text-[13px] text-faint">{GUARANTEE.canDo}</p>
            <p className="mt-2 text-[1.75rem] leading-tight font-semibold tracking-[-0.03em] text-ink sm:text-[2rem]">
              {GUARANTEE.verdict}
            </p>
            <p className="mt-3 text-sm leading-6 text-muted">{GUARANTEE.alsoStored}</p>
          </div>
        </div>
      </figure>
    </section>
  );
}
