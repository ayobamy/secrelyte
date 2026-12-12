'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { SharePayloadResult, ShareState } from '@/contracts/sharing';
import { AuthenticationError, asLk, fromB64url, zeroize, type LK } from '@/services/crypto';
import { openShare, SharePassphraseRequiredError, type ShareItem } from '@/services/sharing';
import { CLIPBOARD_CLEAR_MS, type ClipboardState } from '@/services/vault';
import { AuthShell, Card, CardBody, CardFactBand } from '@/components/auth-shell';
import { CountdownRing } from '@/components/countdown-ring';
import { SiteHeader } from '@/components/site-header';
import {
  ArrowDot,
  BusyDot,
  InlineAlert,
  PRIMARY_BUTTON,
  QUIET_BUTTON,
  SMALL_INK,
  SMALL_QUIET,
  StateDot,
} from '@/components/ui';
import { ClipboardNotice } from '@/components/vault-parts';
import { formatRevealSeconds, REVEAL_MS, revealRatio, revealRemaining } from '@/lib/reveal-timer';

const MASK = '••••••••••';

type FragmentStatus = 'checking' | 'ready' | 'missing';
type RecipientStep = 'unavailable' | 'locked' | 'email' | 'otp' | 'passphrase' | 'revealed';

function parseFragmentLinkKey(hash: string): Promise<LK | null> {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return Promise.resolve(null);
  const k = new URLSearchParams(raw).get('k');
  if (!k) return Promise.resolve(null);
  return fromB64url(k)
    .then((bytes) => (bytes.byteLength === 32 ? asLk(bytes) : null))
    .catch(() => null);
}

function stepFromInitial(initial: ShareState): RecipientStep {
  if (initial.state === 'unavailable') return 'unavailable';
  if (initial.state === 'locked') return 'locked';
  return 'email';
}

export function ShareRecipient({ initialState }: { initialState: ShareState }) {
  const ids = useId();
  const linkKeyRef = useRef<LK | null>(null);
  const [fragmentStatus, setFragmentStatus] = useState<FragmentStatus>(() =>
    initialState.state === 'verify_required' ? 'checking' : 'ready',
  );
  const [step, setStep] = useState<RecipientStep>(() => stepFromInitial(initialState));
  const [email, setEmail] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [passphraseAttempts, setPassphraseAttempts] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [sealedResult, setSealedResult] = useState<SharePayloadResult | null>(null);
  const [items, setItems] = useState<ShareItem[]>([]);
  const [revealedIndex, setRevealedIndex] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState(REVEAL_MS);
  const [clip, setClip] = useState<ClipboardState>('idle');
  const clipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    if (initialState.state !== 'verify_required') return undefined;
    void parseFragmentLinkKey(window.location.hash).then((key) => {
      if (!active) {
        if (key) void zeroize(key);
        return;
      }
      linkKeyRef.current = key;
      setFragmentStatus(key ? 'ready' : 'missing');
    });
    return () => {
      active = false;
      const key = linkKeyRef.current;
      linkKeyRef.current = null;
      if (key) void zeroize(key);
    };
  }, [initialState.state]);

  useEffect(() => {
    if (revealedIndex === null) return undefined;
    const startedAt = Date.now();
    const interval = setInterval(() => {
      const left = revealRemaining(startedAt, Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        setRevealedIndex(null);
      }
    }, 250);
    return () => clearInterval(interval);
  }, [revealedIndex]);

  useEffect(() => {
    return () => {
      if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
    };
  }, []);

  async function clearClipboard() {
    if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
    try {
      await navigator.clipboard.writeText('');
      setClip('cleared');
    } catch {
      setClip('clear-pending');
    }
  }

  async function copyItemValue(value: string) {
    if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
    try {
      await navigator.clipboard.writeText(value);
      setClip('holding');
      clipTimerRef.current = setTimeout(() => {
        void clearClipboard();
      }, CLIPBOARD_CLEAR_MS);
    } catch {
      setError('Could not write to the clipboard in this browser.');
    }
  }

  async function decryptPayload(data: SharePayloadResult, secretPassphrase?: string) {
    const lk = linkKeyRef.current;
    if (!lk) {
      setFragmentStatus('missing');
      return;
    }
    try {
      const [wrappedSdek, passphraseSalt] = await Promise.all([
        fromB64url(data.wrappedSdek),
        data.passphraseSalt ? fromB64url(data.passphraseSalt) : Promise.resolve(null),
      ]);
      const decrypted = await openShare({
        shareId: data.shareId,
        linkKey: lk,
        passphrase: secretPassphrase,
        payload: data.payload,
        wrappedSdek,
        passphraseSalt,
      });
      setItems(decrypted);
      setPassphrase('');
      setRevealedIndex(null);
      setError(null);
      setStep('revealed');
    } catch (err) {
      if (err instanceof SharePassphraseRequiredError) {
        setError(null);
        setStep('passphrase');
        return;
      }
      if (err instanceof AuthenticationError) {
        if (data.passphraseSalt) {
          setPassphraseAttempts((n) => n + 1);
          setError('Passphrase did not unwrap the key. Check it and try again.');
          setStep('passphrase');
        } else {
          setError('Could not decrypt this share with the fragment key in your URL.');
        }
        return;
      }
      setError('Could not decrypt this share locally.');
    }
  }

  async function handleOtpRequest(e: FormEvent) {
    e.preventDefault();
    if (initialState.state !== 'verify_required') return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/shares/${initialState.shareId}/otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setError(
          res.status === 429
            ? 'Too many verification attempts. Wait before requesting another code.'
            : 'Verification could not start right now.',
        );
        return;
      }
      setOtpNotice(
        json.message ?? 'If that address is authorized, a verification code has been sent.',
      );
      setStep('otp');
    } catch {
      setError('Could not reach Secrelyte. Check your connection.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyCode(e: FormEvent) {
    e.preventDefault();
    if (initialState.state !== 'verify_required') return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/shares/${initialState.shareId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as SharePayloadResult & {
        error?: string;
        remainingAttempts?: number;
      };
      if (res.status === 401) {
        const left = json.remainingAttempts ?? 0;
        setError(
          left > 0
            ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} remaining.`
            : 'Incorrect or expired code. Request a new code.',
        );
        return;
      }
      if (res.status === 423) {
        setStep('locked');
        return;
      }
      if (res.status === 410) {
        setStep('unavailable');
        return;
      }
      if (!res.ok) {
        setError(
          res.status === 429
            ? 'Too many attempts. Wait before trying again.'
            : 'Verification failed right now.',
        );
        return;
      }
      setSealedResult(json);
      await decryptPayload(json);
    } catch {
      setError('Could not reach Secrelyte. Check your connection.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePassphrase(e: FormEvent) {
    e.preventDefault();
    if (!sealedResult) return;
    setBusy(true);
    setError(null);
    try {
      await decryptPayload(sealedResult, passphrase);
    } finally {
      setBusy(false);
    }
  }

  async function handleRefreshSession() {
    if (!sealedResult) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/shares/${sealedResult.shareId}/payload`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) {
        setItems([]);
        setRevealedIndex(null);
        setStep('unavailable');
        return;
      }
      const next = (await res.json()) as SharePayloadResult;
      setSealedResult(next);
    } catch {
      setError('Could not verify active share status.');
    } finally {
      setBusy(false);
    }
  }

  const factAside =
    step === 'revealed'
      ? 'XChaCha20-Poly1305'
      : fragmentStatus === 'missing'
        ? 'Missing fragment'
        : 'Client-side only';

  return (
    <AuthShell
      header={<SiteHeader variant="app" current="share" />}
      eyebrow="Encrypted handoff"
      title="Share"
      lead="Verify control of the recipient address to unwrap the sealed keys in this tab. The link key never leaves your browser."
      busy={busy}
    >
      <Card className="bg-l-raised">
        {step === 'unavailable' ? (
          <CardBody className="space-y-5">
            <p className="text-[15px] font-medium text-ink">This link is invalid or has expired.</p>
            <p className="text-sm leading-6 text-muted">
              Ask the sender to create a fresh share if you still need access.
            </p>
            <Link prefetch href="/" className={QUIET_BUTTON}>
              Back to Secrelyte
            </Link>
          </CardBody>
        ) : step === 'locked' ? (
          <CardBody className="space-y-5">
            <p className="text-[15px] font-medium text-exposed-ink">
              This share link is locked after too many incorrect codes.
            </p>
            <p className="text-sm leading-6 text-muted">
              The owner has been notified. Ask the sender for a new share link if access is still
              needed.
            </p>
          </CardBody>
        ) : fragmentStatus === 'checking' ? (
          <CardBody className="space-y-3">
            <p className="flex items-center gap-2 font-mono text-xs text-muted">
              <StateDot tone="attention" />
              Checking link fragment in this tab...
            </p>
          </CardBody>
        ) : fragmentStatus === 'missing' ? (
          <CardBody className="space-y-5">
            <InlineAlert id={`${ids}-missing-fragment`}>
              This link is incomplete. Ask the sender to resend the full link.
            </InlineAlert>
            <p className="text-sm leading-6 text-muted">
              No server request was sent. The decryption fragment after #k= stays on your device
              only.
            </p>
          </CardBody>
        ) : step === 'email' ? (
          <CardBody className="space-y-5">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-4 font-mono text-[11px] text-muted">
              <span>
                {initialState.state === 'verify_required' && initialState.itemCount
                  ? `${initialState.itemCount} encrypted item${initialState.itemCount === 1 ? '' : 's'}`
                  : 'Encrypted share'}
              </span>
              <span className="flex items-center gap-1.5 text-sealed-ink">
                <StateDot tone="sealed" />
                fragment held locally
              </span>
            </div>
            <form onSubmit={handleOtpRequest} className="space-y-4">
              <div>
                <label htmlFor={`${ids}-email`} className="field-label">
                  Recipient email
                </label>
                <input
                  id={`${ids}-email`}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="email"
                  className="field mt-2"
                />
              </div>
              {error ? <InlineAlert id={`${ids}-email-error`}>{error}</InlineAlert> : null}
              <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
                {busy ? <BusyDot /> : null}
                Send verification code
                <ArrowDot />
              </button>
            </form>
          </CardBody>
        ) : step === 'otp' ? (
          <CardBody className="space-y-5">
            {otpNotice ? (
              <p className="notice px-4 py-3 text-sm leading-6 text-ink" data-tone="sealed">
                {otpNotice}
              </p>
            ) : null}
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div>
                <label htmlFor={`${ids}-code`} className="field-label">
                  6-digit verification code
                </label>
                <input
                  id={`${ids}-code`}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="000000"
                  autoComplete="one-time-code"
                  className="field field-mono mt-2 tracking-[0.22em]"
                />
              </div>
              {error ? <InlineAlert id={`${ids}-otp-error`}>{error}</InlineAlert> : null}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button type="submit" disabled={busy} className={`${PRIMARY_BUTTON} sm:flex-1`}>
                  {busy ? <BusyDot /> : null}
                  Verify and decrypt
                  <ArrowDot />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('email');
                  }}
                  className={QUIET_BUTTON}
                >
                  Change email
                </button>
              </div>
            </form>
          </CardBody>
        ) : step === 'passphrase' ? (
          <CardBody className="space-y-5">
            <p className="text-sm leading-6 text-muted">
              The sender required an extra passphrase for this share. It stays on this device only.
            </p>
            <form onSubmit={handlePassphrase} className="space-y-4">
              <div>
                <label htmlFor={`${ids}-passphrase`} className="field-label">
                  Share passphrase
                </label>
                <input
                  id={`${ids}-passphrase`}
                  type="password"
                  required
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  className="field mt-2"
                />
              </div>
              {error ? (
                <InlineAlert id={`${ids}-pass-error`}>
                  {error} ({passphraseAttempts} failed local check
                  {passphraseAttempts === 1 ? '' : 's'}).
                </InlineAlert>
              ) : null}
              <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
                {busy ? <BusyDot /> : null}
                Unlock locally
                <ArrowDot />
              </button>
            </form>
          </CardBody>
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-inset px-5 py-3 font-mono text-[11px] text-muted sm:px-7">
              <span>
                View {sealedResult?.viewCount ?? 1} of {sealedResult?.maxViews ?? 1}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRefreshSession()}
                className={SMALL_QUIET}
              >
                Check access
              </button>
            </div>
            <ul>
              {items.map((item, idx) => {
                const open = revealedIndex === idx;
                return (
                  <li
                    key={`${item.keyName}-${idx}`}
                    className="key-row border-b border-line px-5 py-4 sm:px-7"
                    data-active={open}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="min-w-0 truncate font-mono text-[13px] font-medium text-ink">
                        {item.keyName}
                      </p>
                      {open ? null : (
                        <div className="flex shrink-0 items-center gap-3">
                          <span
                            aria-hidden
                            className="sealed-dots font-mono text-xs text-sealed-ink"
                          >
                            {MASK}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setRemainingMs(REVEAL_MS);
                              setRevealedIndex(idx);
                            }}
                            className={SMALL_QUIET}
                          >
                            Reveal for 30s
                          </button>
                        </div>
                      )}
                    </div>
                    {open ? (
                      <div className="mt-3 space-y-3">
                        <div className="value-box px-3.5 py-3" data-state="revealed">
                          <div className="flex items-center justify-between gap-3">
                            <p className="min-w-0 font-mono text-[15px] leading-6 break-all text-ink">
                              {item.value}
                            </p>
                            <span aria-hidden className="shrink-0 text-exposed-ink">
                              <CountdownRing ratio={revealRatio(remainingMs)} label="" size={22} />
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="font-mono text-xs text-exposed-ink tabular-nums">
                            Masks in {formatRevealSeconds(remainingMs)}
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void copyItemValue(item.value)}
                              className={SMALL_INK}
                            >
                              Copy
                            </button>
                            <button
                              type="button"
                              onClick={() => setRevealedIndex(null)}
                              className={SMALL_QUIET}
                            >
                              Hide now
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <ClipboardNotice clip={clip} onClear={() => void clearClipboard()} variant="band" />
            {error ? (
              <div className="px-5 py-3 sm:px-7">
                <InlineAlert>{error}</InlineAlert>
              </div>
            ) : null}
            <p className="px-5 py-4 text-xs leading-5 text-muted sm:px-7">
              Revoking cannot un-see a viewed key. Rotate it at the provider after use.
            </p>
          </div>
        )}
        <CardFactBand aside={factAside}>Zero third-party scripts</CardFactBand>
      </Card>
    </AuthShell>
  );
}
