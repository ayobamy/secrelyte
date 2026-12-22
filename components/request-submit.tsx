'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useState } from 'react';
import {
  asX25519PublicKey,
  fromB64url,
  sealToPublicKey,
  toB64url,
  utf8,
  zeroize,
} from '@/services/crypto';
import { Mark } from '@/components/mark';
import { AppFooter, Card, CardBody } from '@/components/auth-shell';
import { BusyDot, InlineAlert, PRIMARY_BUTTON, StateDot } from '@/components/ui';

type ResolveState =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'pin_mismatch' }
  | {
      kind: 'open';
      keyName: string;
      productName: string;
      publicKey: string;
      expiresAt: string;
    }
  | { kind: 'submitted'; keyName: string; productName: string };

function readFragmentPin(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.replace(/^#/, '');
  const params = new URLSearchParams(hash);
  const pk = params.get('pk');
  return pk && pk.length >= 8 ? pk : null;
}

export function RequestSubmit({ slug }: { slug: string }) {
  const inputId = useId();
  const [state, setState] = useState<ResolveState>({ kind: 'loading' });
  const [secretValue, setSecretValue] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadMetadata = useCallback(async (): Promise<ResolveState> => {
    try {
      const res = await fetch(`/api/r/${encodeURIComponent(slug)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) return { kind: 'unavailable' };
      const data = (await res.json()) as {
        status?: string;
        keyName?: string;
        productName?: string;
        publicKey?: string;
        expiresAt?: string;
      };
      if (data.status !== 'open' || !data.keyName || !data.productName || !data.publicKey) {
        return { kind: 'unavailable' };
      }
      const pin = readFragmentPin();
      if (pin && !data.publicKey.startsWith(pin)) {
        return { kind: 'pin_mismatch' };
      }
      return {
        kind: 'open',
        keyName: data.keyName,
        productName: data.productName,
        publicKey: data.publicKey,
        expiresAt: data.expiresAt ?? '',
      };
    } catch {
      return { kind: 'unavailable' };
    }
  }, [slug]);

  useEffect(() => {
    let active = true;
    void loadMetadata().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [loadMetadata]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (state.kind !== 'open') return;
    const trimmed = secretValue.trim();
    if (!trimmed) {
      setSubmitError('Paste the secret value before encrypting and sending.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    const plainBytes = utf8(trimmed);
    try {
      const pkBytes = asX25519PublicKey(await fromB64url(state.publicKey));
      const sealed = await sealToPublicKey(pkBytes, plainBytes);
      const sealedB64 = await toB64url(sealed);

      const res = await fetch(`/api/r/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sealedValue: sealedB64 }),
      });
      if (res.status === 410) {
        setState({ kind: 'unavailable' });
        return;
      }
      if (!res.ok) {
        setSubmitError('Could not deliver the encrypted secret right now. Try again.');
        return;
      }

      setSecretValue('');
      setState({ kind: 'submitted', keyName: state.keyName, productName: state.productName });
    } catch {
      setSubmitError('Could not encrypt or send this secret.');
    } finally {
      await zeroize(plainBytes);
      setSubmitting(false);
    }
  }

  return (
    <div className="app-dark app-field flex min-h-dvh flex-col bg-base text-ink">
      <header className="border-b border-line bg-base font-inter">
        <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <Link prefetch href="/" className="flex items-center gap-2 text-ink no-underline">
            <Mark size={22} />
            <span className="text-[1rem] font-semibold tracking-tight">Secrelyte</span>
          </Link>
          <span className="rounded-full border border-line-strong bg-l-raised-2 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-muted sm:px-3">
            <span className="sm:hidden">Secret request</span>
            <span className="hidden sm:inline">Zero-knowledge secret request</span>
          </span>
        </div>
      </header>

      <main
        id="content"
        className="mx-auto flex w-full max-w-[580px] flex-1 items-center px-4 py-10 sm:px-6"
      >
        {state.kind === 'loading' ? (
          <Card className="w-full bg-l-raised">
            <CardBody className="space-y-4">
              <div className="h-5 w-48 animate-pulse rounded bg-l-raised-2" />
              <div className="h-8 w-3/4 animate-pulse rounded bg-l-raised-2" />
              <div className="h-11 w-full animate-pulse rounded bg-l-raised-2" />
            </CardBody>
          </Card>
        ) : state.kind === 'pin_mismatch' ? (
          <Card className="w-full bg-l-raised">
            <CardBody className="space-y-4">
              <span
                className="pill h-auto gap-1.5 px-2.5 py-1 font-jmono text-xs"
                data-tone="error"
              >
                <StateDot tone="error" />
                Public key mismatch
              </span>
              <h1 className="font-display text-[1.35rem] font-semibold text-ink">
                Refused to encrypt
              </h1>
              <p className="text-sm leading-6 text-muted">
                The X25519 public key returned by the server does not match the fingerprint pinned
                in your link. Ask the requester for a fresh link before pasting any secret.
              </p>
            </CardBody>
          </Card>
        ) : state.kind === 'unavailable' ? (
          <Card className="w-full bg-l-raised">
            <CardBody className="space-y-4">
              <span className="pill h-auto gap-1.5 px-2.5 py-1 font-jmono text-xs">
                <StateDot />
                Link unavailable
              </span>
              <h1 className="font-display text-[1.35rem] font-semibold text-ink">
                This request link cannot be used
              </h1>
              <p className="text-sm leading-6 text-muted">
                It may have expired, been revoked, or already received a secret. Ask the requester
                to generate a new one-time link.
              </p>
            </CardBody>
          </Card>
        ) : state.kind === 'submitted' ? (
          <Card className="w-full bg-l-raised">
            <CardBody className="space-y-4">
              <span
                className="pill h-auto gap-1.5 px-2.5 py-1 font-jmono text-xs"
                data-tone="sealed"
              >
                <StateDot tone="sealed" />
                Encrypted and delivered
              </span>
              <h1 className="font-display text-[1.35rem] font-semibold text-ink">
                {state.keyName} sent for {state.productName}
              </h1>
              <p className="text-sm leading-6 text-muted">
                Your browser encrypted the value locally to the requester&apos;s X25519 public key
                before sending it. This one-time link is now closed and you can close this tab.
              </p>
            </CardBody>
          </Card>
        ) : (
          <Card className="w-full bg-l-raised">
            <CardBody className="space-y-5">
              <span
                className="pill h-auto max-w-full gap-1.5 px-3 py-1 font-jmono text-xs"
                data-tone="sealed"
              >
                <StateDot tone="sealed" />
                <span className="sm:hidden">Encrypted to X25519 key</span>
                <span className="hidden sm:inline">
                  Encrypted locally to requester&apos;s X25519 key
                </span>
              </span>

              <div>
                <h1 className="font-display text-[1.4rem] font-semibold tracking-[-0.02em] text-balance text-ink">
                  Send {state.keyName} for {state.productName}
                </h1>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Paste the secret below. Your browser encrypts it directly to the requester&apos;s
                  X25519 public key before anything leaves this tab. No Secrelyte account needed.
                </p>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {submitError ? <InlineAlert>{submitError}</InlineAlert> : null}

                <div className="space-y-1.5">
                  <label htmlFor={inputId} className="block text-xs font-medium text-muted">
                    Secret value
                  </label>
                  <div className="flex items-center rounded-[10px] border border-line-strong bg-inset pr-2 focus-within:border-signal">
                    <input
                      id={inputId}
                      type={revealed ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck={false}
                      value={secretValue}
                      onChange={(e) => setSecretValue(e.target.value)}
                      placeholder="Paste credential value..."
                      className="h-11 min-w-0 flex-1 bg-transparent px-3.5 font-jmono text-sm text-ink placeholder:text-faint focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setRevealed((v) => !v)}
                      className="shrink-0 rounded-[6px] px-2.5 py-1 text-xs font-medium text-muted hover:text-ink"
                    >
                      {revealed ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={submitting} className={PRIMARY_BUTTON}>
                  {submitting ? <BusyDot /> : null}
                  Encrypt and send
                </button>
              </form>

              <div className="rounded-[8px] border border-line bg-inset px-4 py-3 text-xs leading-5">
                <p className="truncate font-jmono text-sealed-ink">
                  Recipient public key: {state.publicKey.slice(0, 16)}...
                </p>
                <p className="mt-1 text-muted">
                  Encrypted locally (crypto_box_seal). Zero third-party scripts.
                </p>
              </div>
            </CardBody>
          </Card>
        )}
      </main>

      <AppFooter />
    </div>
  );
}
