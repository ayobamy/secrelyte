'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { IDLE_LOCK_MS, isUnlocked, lockKeys, subscribeUnlocked } from '@/services/vault';
import { createBrowserSupabase } from '@/lib/supabase/browser';
import { AppFooter, Card, CardBody, CardFactBand } from '@/components/auth-shell';
import { StatusTag } from '@/components/landing/status-tag';
import { SiteHeader } from '@/components/site-header';
import {
  ArrowDot,
  BusyDot,
  InlineAlert,
  PRIMARY_BUTTON,
  QUIET_BUTTON,
  SMALL_QUIET,
  StateDot,
} from '@/components/ui';

type AccountTab = 'security' | 'sessions' | 'delete';

type AccountState =
  | { kind: 'loading' }
  | { kind: 'unauthenticated' }
  | { kind: 'error'; message: string }
  | {
      kind: 'ready';
      email: string;
      recoveryAckedAt: string | null;
    };

const IDLE_MINUTES = Math.round(IDLE_LOCK_MS / 60_000);

export function AccountSettings() {
  const router = useRouter();
  const [tab, setTab] = useState<AccountTab>('security');
  const [state, setState] = useState<AccountState>({ kind: 'loading' });
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [signingOut, setSigningOut] = useState<'local' | 'global' | null>(null);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const loadAccount = useCallback(async (): Promise<AccountState> => {
    try {
      const supabase = createBrowserSupabase();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (error || !user) {
        return { kind: 'unauthenticated' };
      }

      let recoveryAckedAt: string | null = null;
      const keysRes = await supabase.rpc('get_own_keys');
      if (!keysRes.error && keysRes.data) {
        const row = Array.isArray(keysRes.data) ? keysRes.data[0] : keysRes.data;
        if (row && typeof row === 'object' && 'recovery_kit_acked_at' in row) {
          const raw = (row as { recovery_kit_acked_at?: string | null }).recovery_kit_acked_at;
          recoveryAckedAt = typeof raw === 'string' ? raw : null;
        }
      }

      return {
        kind: 'ready',
        email: user.email ?? 'Signed-in owner',
        recoveryAckedAt,
      };
    } catch {
      return { kind: 'error', message: 'Could not load account settings right now.' };
    }
  }, []);

  useEffect(() => {
    let active = true;
    const syncUnlocked = () => {
      if (active) setVaultUnlocked(isUnlocked());
    };
    syncUnlocked();
    const unsub = subscribeUnlocked(syncUnlocked);
    void loadAccount().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadAccount]);

  async function handleSignOut(scope: 'local' | 'global') {
    setSigningOut(scope);
    setSessionError(null);
    setSessionMessage(null);
    try {
      await lockKeys();
      const supabase = createBrowserSupabase();
      const { error } =
        scope === 'global'
          ? await supabase.auth.signOut({ scope: 'global' })
          : await supabase.auth.signOut();
      if (error) {
        setSessionError('Could not revoke session. Check your connection and try again.');
        return;
      }
      if (scope === 'global') {
        setSessionMessage('All sessions signed out. Redirecting to login...');
      }
      router.push('/login');
    } catch {
      setSessionError('Could not revoke session. Check your connection and try again.');
    } finally {
      setSigningOut(null);
    }
  }

  return (
    <div className="app-field flex min-h-full flex-1 flex-col">
      <SiteHeader variant="app" current="account" />
      <main id="content" className="mx-auto w-full max-w-[920px] flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {state.kind === 'loading' ? (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
                Account settings
              </h1>
              <p className="mt-1 text-sm text-muted">Loading your security preferences...</p>
            </div>
            <Card className="bg-l-raised">
              <CardBody className="space-y-4">
                <div className="h-5 w-40 animate-pulse rounded bg-l-raised-2" />
                <div className="h-12 w-full animate-pulse rounded bg-l-raised-2" />
                <div className="h-12 w-full animate-pulse rounded bg-l-raised-2" />
              </CardBody>
              <CardFactBand tone="neutral">Keys stay in local browser memory</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'unauthenticated' ? (
          <div className="mx-auto max-w-[30rem] py-8">
            <Card className="bg-l-raised">
              <CardBody className="space-y-5">
                <div>
                  <p className="font-jmono text-xs text-signal-ink">Owner session required</p>
                  <h1 className="mt-2 font-display text-[1.5rem] font-semibold tracking-[-0.02em] text-ink">
                    Account settings
                  </h1>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Sign in to manage master password rotation, active browser sessions, and
                    recovery kit verification status.
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    prefetch
                    href="/login"
                    className={`${PRIMARY_BUTTON} whitespace-nowrap sm:flex-1`}
                  >
                    Unlock vault
                    <ArrowDot />
                  </Link>
                  <Link
                    prefetch
                    href="/signup"
                    className={`${QUIET_BUTTON} shrink-0 whitespace-nowrap`}
                  >
                    Create a vault
                  </Link>
                </div>
              </CardBody>
              <CardFactBand>Zero-knowledge keys never leave your browser</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'error' ? (
          <div className="mx-auto max-w-[34rem] space-y-5 py-8">
            <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
              Account settings
            </h1>
            <InlineAlert>{state.message}</InlineAlert>
            <button
              type="button"
              onClick={() => {
                setState({ kind: 'loading' });
                void loadAccount().then(setState);
              }}
              className={QUIET_BUTTON}
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h1 className="font-display text-[1.5rem] font-semibold tracking-[-0.025em] text-ink sm:text-[2rem]">
                  Account settings
                </h1>
                <p className="mt-1 font-jmono text-[13px] text-muted">{state.email}</p>
              </div>
              <Link
                prefetch
                href="/billing"
                className={`${SMALL_QUIET} h-9 self-start px-4 whitespace-nowrap no-underline sm:self-auto`}
              >
                Billing &amp; plan
              </Link>
            </header>

            <div
              role="tablist"
              aria-label="Account sections"
              className="flex gap-5 border-b border-line sm:gap-7"
            >
              {(
                [
                  { id: 'security', label: 'Security & Passkeys', shortLabel: 'Security' },
                  { id: 'sessions', label: 'Sessions & Recovery', shortLabel: 'Sessions' },
                  { id: 'delete', label: 'Delete Account', shortLabel: 'Delete' },
                ] as const
              ).map((item) => {
                const active = tab === item.id;
                const isDanger = item.id === 'delete';
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.id)}
                    className={`relative -mb-px shrink-0 border-b-2 pb-3 text-[13.5px] font-medium whitespace-nowrap ${
                      active
                        ? isDanger
                          ? 'border-b-exposed text-exposed-ink'
                          : 'border-b-signal text-ink'
                        : 'border-b-transparent text-muted hover:text-ink'
                    }`}
                  >
                    <span className="sm:hidden">{item.shortLabel}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {tab === 'security' ? (
              <div className="space-y-5" role="tabpanel" aria-label="Security and passkeys">
                <Card className="bg-l-raised">
                  <CardBody className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold text-ink">Master password</h2>
                      <p className="mt-1 text-sm leading-6 text-muted">
                        Rewraps vault keys in your browser first, then updates your login key. Your
                        recovery kit stays valid.
                      </p>
                    </div>
                    <Link
                      prefetch
                      href="/vault"
                      className={`${SMALL_QUIET} h-9 shrink-0 px-4 whitespace-nowrap no-underline`}
                    >
                      Change password in vault
                    </Link>
                  </CardBody>
                </Card>

                <Card className="bg-l-raised">
                  <div className="divide-y divide-line">
                    <div className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-7 sm:py-5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">Idle auto-lock</p>
                        <p className="mt-0.5 text-xs leading-5 text-muted">
                          Wipes decrypted keys from RAM after inactivity while keeping your session.
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center self-start rounded-full border border-line-strong bg-l-raised-2 px-3 py-1 font-jmono text-xs whitespace-nowrap text-ink sm:self-auto">
                        {IDLE_MINUTES} minutes
                      </span>
                    </div>

                    <div className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-7 sm:py-5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-ink">Lock when tab is hidden</p>
                          <StatusTag status="next" />
                        </div>
                        <p className="mt-0.5 text-xs leading-5 text-muted">
                          Opt-in browser tab lock. Keys always wipe automatically when the browser
                          closes.
                        </p>
                      </div>
                      <span className="shrink-0 font-jmono text-xs whitespace-nowrap text-faint">
                        Planned
                      </span>
                    </div>

                    <div className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-7 sm:py-5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-ink">24-hour recovery delay</p>
                          <StatusTag status="next" />
                        </div>
                        <p className="mt-0.5 text-xs leading-5 text-muted">
                          Stages password recovery for 24 hours and emails a one-click cancel link.
                        </p>
                      </div>
                      <span className="shrink-0 font-jmono text-xs whitespace-nowrap text-faint">
                        Planned
                      </span>
                    </div>
                  </div>
                </Card>

                <Card className="bg-l-raised">
                  <CardBody className="space-y-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-[15px] font-semibold text-ink">Passkey unlock</h2>
                          <StatusTag status="next" />
                        </div>
                        <p className="mt-1 text-sm leading-6 text-muted">
                          Derive your unlock key with WebAuthn PRF. Password and recovery kit remain
                          fallback.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled
                        className={`${SMALL_QUIET} h-9 shrink-0 px-4 whitespace-nowrap`}
                      >
                        + Add passkey
                      </button>
                    </div>
                    <div className="rounded-[8px] border border-line bg-inset px-4 py-3 text-xs text-muted">
                      No passkeys registered yet. WebAuthn PRF unlock is designed and scheduled in
                      the next milestone.
                    </div>
                  </CardBody>
                </Card>
              </div>
            ) : tab === 'sessions' ? (
              <div className="space-y-5" role="tabpanel" aria-label="Sessions and recovery">
                <Card className="bg-l-raised">
                  <div className="divide-y divide-line">
                    <div className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-7 sm:py-5">
                      <div className="min-w-0">
                        <h2 className="text-[15px] font-semibold text-ink">Active sessions</h2>
                        <p className="mt-1 text-sm text-muted">
                          Sessions hold your login token only. Decryption keys stay in memory on
                          this device.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={signingOut !== null}
                        onClick={() => void handleSignOut('global')}
                        className={`${SMALL_QUIET} h-9 shrink-0 px-4 whitespace-nowrap`}
                      >
                        {signingOut === 'global' ? <BusyDot /> : null}
                        Sign out all sessions
                      </button>
                    </div>

                    <div className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-7 sm:py-5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">Current browser session</p>
                        <p
                          className={`mt-0.5 font-jmono text-xs ${
                            vaultUnlocked ? 'text-sealed-ink' : 'text-muted'
                          }`}
                        >
                          {vaultUnlocked
                            ? 'Unlocked in RAM on this device'
                            : 'Signed in · vault keys locked'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className="pill h-auto gap-1.5 px-2.5 py-1 font-jmono text-xs"
                          data-tone="sealed"
                        >
                          <StateDot tone="sealed" />
                          This browser
                        </span>
                        <button
                          type="button"
                          disabled={signingOut !== null}
                          onClick={() => void handleSignOut('local')}
                          className={`${SMALL_QUIET} whitespace-nowrap`}
                        >
                          {signingOut === 'local' ? <BusyDot /> : null}
                          Sign out
                        </button>
                      </div>
                    </div>

                    {sessionError || sessionMessage ? (
                      <div className="space-y-2 px-5 py-4 sm:px-7">
                        {sessionError ? <InlineAlert>{sessionError}</InlineAlert> : null}
                        {sessionMessage ? (
                          <p className="font-jmono text-xs text-sealed-ink">{sessionMessage}</p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </Card>

                <Card className="bg-l-raised">
                  <CardBody className="space-y-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-[15px] font-semibold text-ink">
                          Recovery kit regeneration
                        </h2>
                        {state.recoveryAckedAt ? (
                          <span
                            className="pill h-auto gap-1.5 px-2.5 py-1 font-jmono text-xs"
                            data-tone="sealed"
                          >
                            <StateDot tone="sealed" />
                            Verified at signup
                          </span>
                        ) : (
                          <span className="pill h-auto gap-1.5 px-2.5 py-1 font-jmono text-xs">
                            <StateDot tone="attention" />
                            Verification pending
                          </span>
                        )}
                        <StatusTag status="next" />
                      </div>
                      <button
                        type="button"
                        disabled
                        className={`${SMALL_QUIET} h-9 shrink-0 px-4 whitespace-nowrap`}
                      >
                        Regenerate recovery kit
                      </button>
                    </div>
                    <p className="text-sm leading-6 text-muted">
                      Your 24-word BIP-39 recovery kit was generated in browser memory at signup.
                      In-app regeneration with 3-word re-verification is scheduled next.
                    </p>
                    <div className="rounded-[8px] border border-line bg-inset px-4 py-3 text-xs leading-5 text-muted">
                      If you lose both your master password and your recovery kit, your vault data
                      is permanently gone. Secrelyte cannot restore it.
                    </div>
                  </CardBody>
                </Card>
              </div>
            ) : (
              <div className="space-y-5" role="tabpanel" aria-label="Delete account">
                <div className="rounded-[12px] border border-l-exposed-border bg-l-raised p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className="pill h-auto gap-1.5 px-2.5 py-1 font-jmono text-xs"
                      data-tone="error"
                    >
                      <StateDot tone="error" />
                      Permanent action
                    </span>
                    <StatusTag status="next" />
                  </div>

                  <h2 className="mt-4 font-display text-[1.25rem] font-semibold text-ink">
                    Schedule account deletion
                  </h2>
                  <p className="mt-1.5 text-sm leading-6 text-muted">
                    Account deletion will wait through a 7-day grace period before destroying your
                    encrypted vault.
                  </p>

                  <ul className="mt-4 list-disc space-y-2 rounded-[8px] border border-line bg-inset py-3.5 pr-4 pl-8 text-xs leading-5 text-muted">
                    <li>
                      7-day grace period in read-only mode with a cancel link emailed to{' '}
                      {state.email}
                    </li>
                    <li>All active share links revoked immediately when the grace period ends</li>
                    <li>Products, secrets, and wrapped keys hard deleted from Postgres</li>
                    <li>
                      Pseudonymized audit log retained 30 days for security investigation, then
                      deleted
                    </li>
                  </ul>

                  <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-muted">
                      Grace-period deletion is designed and not yet wired to the backend.
                    </p>
                    <button
                      type="button"
                      disabled
                      className="inline-flex h-10 shrink-0 cursor-not-allowed items-center justify-center rounded-[8px] border border-l-exposed-border bg-l-raised-2 px-4 text-sm font-medium whitespace-nowrap text-faint"
                    >
                      Schedule account deletion
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
      <AppFooter />
    </div>
  );
}
