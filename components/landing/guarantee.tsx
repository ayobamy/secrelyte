import { DEMO_KEY_NAME, DEMO_SECRET, GUARANTEE } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';

const CIPHER = '7c2e 91f4 0ad8 b3e6 a91c 5f07 e2b3 4d61 19fa 0c72 b84e d3a5';

function step(id: string) {
  const found = GUARANTEE.steps.find((s) => s.id === id);
  if (!found) {
    throw new Error(`Missing guarantee step: ${id}`);
  }
  return found;
}

/**
 * The guarantee as a picture of one value: split, the point on the left and, on the right,
 * the value becoming ciphertext with no card around it. Plaintext and every key stay above the
 * amber line (this browser); only the sealed result drops below it (our server). The amber
 * line is the section's one accent.
 */
export function Guarantee() {
  const argon = step('argon2id');
  const hkdf = step('hkdf');
  const seal = step('seal');
  const stored = step('ciphertext');
  return (
    <section id="guarantee" aria-labelledby="guarantee-title" className="wrap section">
      <div className="grid grid-cols-1 gap-14 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <SectionHeading
            id="guarantee-title"
            title={GUARANTEE.title}
            continuation={GUARANTEE.continuation}
          >
            {GUARANTEE.alsoStored}
          </SectionHeading>
        </div>

        <figure data-reveal aria-labelledby="flow-caption" className="min-w-0 lg:col-span-7">
          <figcaption id="flow-caption" className="sr-only">
            One value, sealed. In your browser the value is typed, Argon2id and HKDF derive the
            keys, and XChaCha20-Poly1305 seals the value. Only the ciphertext crosses to our server,
            which holds no key to open it.
          </figcaption>

          <p className="flow-zone">{GUARANTEE.lit}</p>
          <ol className="flow mt-5">
            <li>
              <p className="flow-label">Plaintext</p>
              <div className="inset mt-2 px-4 py-3">
                <p className="font-mono text-[12px] text-faint">{DEMO_KEY_NAME}</p>
                <p className="mt-1 truncate font-mono text-[15px] text-ink" translate="no">
                  {DEMO_SECRET}
                </p>
              </div>
            </li>
            <li>
              <p className="flow-label">Keys</p>
              <p className="mt-1 text-[0.9375rem] text-ink">
                {argon.title} <span className="text-muted">{argon.detail}</span>
              </p>
              <p className="mt-0.5 text-[0.9375rem] text-ink">
                {hkdf.title} <span className="text-muted">{hkdf.detail}</span>
              </p>
            </li>
            <li>
              <p className="flow-label">Sealed</p>
              <p className="mt-1 text-[0.9375rem] text-ink">
                {seal.title} <span className="text-muted">{seal.detail}</span>
              </p>
            </li>
          </ol>

          <div className="flow-boundary" role="presentation">
            <span>only ciphertext crosses</span>
          </div>

          <p className="flow-zone">{GUARANTEE.dark}</p>
          <div className="mt-5 grid grid-cols-1 gap-8 sm:grid-cols-2">
            <div>
              <p className="flow-label">{stored.title}</p>
              <p className="mt-2 font-mono text-[13px] leading-6 break-words text-sealed-ink">
                {CIPHER}
              </p>
              <p className="mt-2 text-sm text-muted">{stored.detail}</p>
            </div>
            <div>
              <p className="flow-label">{GUARANTEE.canDo}</p>
              <p className="mt-2 text-[1.75rem] leading-tight font-semibold tracking-[-0.03em] text-ink">
                {GUARANTEE.verdict}
              </p>
            </div>
          </div>
        </figure>
      </div>
    </section>
  );
}
