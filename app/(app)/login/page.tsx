import { AuthShell } from '@/components/auth-shell';
import { LoginForm } from '@/components/auth-forms';
import { SiteHeader } from '@/components/site-header';

const CLIENT_GUARANTEES = [
  { label: 'Local storage', value: '0 bytes' },
  { label: 'Auto-mask', value: '30 seconds' },
  { label: 'Idle lock', value: '15 minutes' },
] as const;

export default function LoginPage() {
  return (
    <AuthShell
      header={<SiteHeader variant="auth" authLink={{ href: '/signup', label: 'Create a vault' }} />}
      eyebrow="This device"
      title="Unlock"
      lead="Enter your email and master password to decrypt locally. The server only ever sees a key derived from it."
      aside={
        <>
          <div className="my-auto flex max-w-[520px] flex-col gap-5">
            <h2 className="font-display text-[38px] leading-[42px] font-semibold tracking-[-0.03em]">
              <span className="block text-ink">Your secrets, in the light.</span>
              <span className="block text-muted">Our server, in the dark.</span>
            </h2>
            <p className="text-[15px] leading-[24px] text-muted">
              Unlocking fetches your wrapped vault key and unwraps it locally in RAM. Nothing is
              written to browser storage.
            </p>
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {CLIENT_GUARANTEES.map((item) => (
                <div
                  key={item.label}
                  className="rounded-[12px] border border-line bg-l-raised px-4 py-3.5"
                >
                  <p className="text-[12px] text-faint">{item.label}</p>
                  <p className="mt-1 font-display text-[17px] font-semibold text-ink">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[12px] text-faint">
            Wrong password fails at local unwrap before opening your vault.
          </p>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
