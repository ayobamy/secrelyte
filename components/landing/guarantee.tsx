import { DEMO_KEY_NAME, DEMO_SECRET, GUARANTEE } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';

const CIPHER_ROWS = ['7c2e 91f4', '0ad8 b3e6', 'a91c 5f07', 'e2b3 4d61'] as const;

/**
 * The page's one dark band, for the brand's own metaphor: your browser is lit, the server is
 * dark. The lit panel holds every step that touches plaintext; one amber line carries the
 * sealed value across the seam; the dark side says what the server holds and what it can do.
 */
export function Guarantee() {
  const browser = GUARANTEE.steps.filter((step) => step.zone === 'browser');
  const server = GUARANTEE.steps.filter((step) => step.zone === 'server');
  return (
    <section id="guarantee" aria-labelledby="guarantee-title" className="dark-band mt-24 lg:mt-32">
      <div className="wrap py-20 lg:py-28">
        <SectionHeading
          id="guarantee-title"
          title={GUARANTEE.title}
          continuation={GUARANTEE.continuation}
        />

        <figure
          data-reveal
          aria-labelledby="split-caption"
          className="dark-line mt-12 grid grid-cols-1 overflow-hidden rounded-[var(--radius)] border lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
        >
          <figcaption id="split-caption" className="sr-only">
            Your password, the encryption key and every plaintext value stay in your browser. The
            server receives a login key derived from your password, ciphertext, wrapped keys, and
            product and key names, which it stores readable. It holds no key that opens the
            ciphertext.
          </figcaption>

          <div className="lit relative grid grid-cols-1 gap-10 bg-paper p-6 pb-12 text-ink sm:p-8 sm:pb-12 lg:grid-cols-2 lg:gap-8 lg:pb-8">
            <div className="min-w-0">
              <p className="text-xs text-ink">
                {GUARANTEE.lit} <span className="text-muted">· {GUARANTEE.litNote}</span>
              </p>
              <ol className="flow-rail mt-6 space-y-3.5">
                {browser.map((step) => (
                  <li key={step.id}>
                    <p className="text-sm font-semibold text-ink">{step.title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-muted">{step.detail}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flex min-w-0 flex-col justify-center gap-5">
              <div className="inset px-4 py-3.5">
                <p className="font-mono text-[11px] text-muted">{DEMO_KEY_NAME}</p>
                <p className="mt-1 truncate font-mono text-[13px] text-ink" translate="no">
                  {DEMO_SECRET}
                </p>
                <p className="mt-2 text-xs text-muted">Plaintext, on this device only.</p>
              </div>
              <div aria-hidden className="lg:-mr-8">
                <div className="cross-line" />
              </div>
              <p className="font-mono text-[11px] text-muted">sealed before it leaves</p>
            </div>

            <span className="seam-chip">
              <span className="sr-only">Crossing to the server: </span>
              ciphertext
            </span>
          </div>

          <div className="flex flex-col gap-8 p-6 pt-12 sm:p-8 sm:pt-12 lg:pt-8 lg:pl-12">
            <p className="text-xs">
              {GUARANTEE.dark} <span className="text-muted">· {GUARANTEE.darkNote}</span>
            </p>
            <div>
              <p className="text-xs text-muted">{GUARANTEE.holds}</p>
              {server.map((item) => (
                <div key={item.id} className="dark-line mt-3 border-t pt-3">
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="mt-0.5 text-xs text-muted">{item.detail}</p>
                  <p className="dark-sealed mt-3 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[12px] sm:grid-cols-4">
                    {CIPHER_ROWS.map((row) => (
                      <span key={row}>{row}</span>
                    ))}
                  </p>
                </div>
              ))}
            </div>
            <div className="dark-line border-t pt-3">
              <p className="text-xs text-muted">{GUARANTEE.canDo}</p>
              <p className="mt-2 text-[1.75rem] leading-tight font-semibold tracking-[-0.025em] sm:text-[2rem]">
                {GUARANTEE.verdict}
              </p>
              <p className="mt-3 text-sm leading-6 text-muted">{GUARANTEE.alsoStored}</p>
            </div>
          </div>
        </figure>
      </div>
    </section>
  );
}
