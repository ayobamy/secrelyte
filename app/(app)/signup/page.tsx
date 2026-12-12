import { AuthShell } from '@/components/auth-shell';
import { SignupForm } from '@/components/auth-forms';
import { SiteHeader } from '@/components/site-header';
import { Eyebrow, StateDot } from '@/components/ui';

const PIPELINE_STEPS = [
  { label: 'Argon2id (64 MiB, 3 iterations)', detail: 'Derives master seed locally' },
  { label: 'HKDF key split', detail: 'Login key sent, encryption key stays in memory' },
  { label: 'X25519 + vault key', detail: 'Wrapped locally, backed by 24-word recovery PDF' },
] as const;

export default function SignupPage() {
  return (
    <AuthShell
      header={<SiteHeader variant="auth" authLink={{ href: '/login', label: 'Unlock' }} />}
      eyebrow="Step 1 of 2 / Credentials"
      title="Create an account"
      lead="Choose a strong master password. We cannot reset or recover it."
      aside={
        <>
          <div className="my-auto flex max-w-[520px] flex-col gap-6">
            <Eyebrow>Zero-knowledge onboarding</Eyebrow>
            <h2 className="font-display text-[36px] leading-[40px] font-semibold tracking-[-0.03em] text-ink">
              Your vault keys are born in this browser.
            </h2>
            <p className="text-[15px] leading-[24px] text-muted">
              Before anything reaches our server, your device derives a login key, wraps a fresh
              vault key, and creates your 24-word recovery kit locally.
            </p>

            <div className="rounded-[12px] border border-line bg-l-raised p-5">
              <div className="flex items-center justify-between gap-2 pb-4">
                <span className="text-[12.5px] font-medium text-muted">
                  Local derivation pipeline
                </span>
                <span className="inline-flex items-center gap-1.5 font-jmono text-[12px] text-sealed-ink">
                  <StateDot tone="sealed" />
                  Web Worker
                </span>
              </div>
              <ul className="flex flex-col divide-y divide-line border-t border-line">
                {PIPELINE_STEPS.map((step) => (
                  <li
                    key={step.label}
                    className="flex flex-col gap-1 py-3 text-[13px] sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                  >
                    <span className="font-medium text-ink">{step.label}</span>
                    <span className="text-[12.5px] text-muted sm:text-right">{step.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-faint">
            <span>Zero third-party scripts</span>
            <span>Grade A CSP</span>
            <span>Open source on GitHub</span>
          </p>
        </>
      }
    >
      <SignupForm />
    </AuthShell>
  );
}
