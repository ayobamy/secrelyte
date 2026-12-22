'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useState } from 'react';
import type {
  AuditDetectionAlert,
  AuditEntry,
  AuditTimelineResponse,
  AuditVerificationResult,
} from '@/contracts/audit';
import { verifyAuditChain } from '@/services/audit';
import { AppFooter, Card, CardBody, CardFactBand } from '@/components/auth-shell';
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

type AuditLoadState =
  | { kind: 'loading' }
  | { kind: 'unauthenticated' }
  | { kind: 'error'; message: string }
  | {
      kind: 'ready';
      entries: AuditEntry[];
      totalCount: number;
      verification: AuditVerificationResult;
      clientVerified: AuditVerificationResult;
      alerts: AuditDetectionAlert[];
      checkedAt: string;
    };

const EVENT_LABELS: Record<string, string> = {
  'auth.signup': 'Account created',
  'auth.login': 'Vault unlock',
  'auth.login_failed': 'Failed unlock',
  'auth.password_changed': 'Password rotated',
  'auth.recovery_used': 'Recovery kit used',
  'auth.mfa_enrolled': 'Second factor added',
  'auth.mfa_removed': 'Second factor removed',
  'vault.product_created': 'Product added',
  'vault.product_updated': 'Product updated',
  'vault.product_deleted': 'Product deleted',
  'vault.secret_created': 'Secret stored',
  'vault.secret_updated': 'Secret rotated',
  'vault.secret_deleted': 'Secret deleted',
  'vault.secret_revealed': 'Secret revealed',
  'share.created': 'Share link created',
  'share.otp_sent': 'Verification code sent',
  'share.otp_failed': 'Invalid verification code',
  'share.locked': 'Share locked (5 strikes)',
  'share.viewed': 'Share decrypted',
  'share.revoked': 'Share revoked',
  'share.expired_access_attempt': 'Unavailable link probed',
  'request.created': 'Request link created',
  'request.submitted': 'Client secret received',
  'request.accepted': 'Secret moved to vault',
  'request.revoked': 'Request link revoked',
  'engagement.created': 'Engagement created',
  'engagement.ended': 'Engagement offboarded',
  'engagement.item_rotated': 'Credential marked rotated',
  'agent.tool_proposed': 'Agent action proposed',
  'agent.tool_confirmed': 'Agent action approved',
  'agent.tool_rejected': 'Agent action rejected',
  'agent.injection_suspected': 'Injection marker flagged',
  'security.rate_limited': 'Rate limit enforced',
  'security.tamper_detected': 'Tamper alert',
};

function shortHash(hex: string): string {
  return `sha256:${hex.slice(0, 8)}`;
}

function formatUtcTimestamp(iso: string): string {
  const clean = iso.replace('T', ' ').slice(0, 16);
  return `${clean} UTC`;
}

function formatActor(entry: AuditEntry): string {
  const primary = entry.actor.label ?? entry.actor.type;
  return entry.actor.ipTrunc ? `${primary} (${entry.actor.ipTrunc})` : primary;
}

function formatResource(entry: AuditEntry): string {
  const parts: string[] = [];
  if (typeof entry.payload.productName === 'string' && entry.payload.productName) {
    parts.push(entry.payload.productName);
  }
  if (typeof entry.payload.keyName === 'string' && entry.payload.keyName) {
    parts.push(entry.payload.keyName);
  }
  if (parts.length > 0) return parts.join(' · ');
  if (entry.resourceType && entry.resourceId) {
    return `${entry.resourceType}:${entry.resourceId.slice(0, 8)}`;
  }
  return entry.resourceType ?? 'account';
}

export function AuditTimeline() {
  const ids = useId();
  const [category, setCategory] = useState('all');
  const [actor, setActor] = useState('all');
  const [days, setDays] = useState('30');
  const [state, setState] = useState<AuditLoadState>({ kind: 'loading' });
  const [verifying, setVerifying] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const fetchTimeline = useCallback(
    async (cat: string, act: string, rng: string): Promise<AuditLoadState> => {
      try {
        const qs = new URLSearchParams({ category: cat, actor: act, days: rng });
        const res = await fetch(`/api/audit?${qs.toString()}`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (res.status === 401) {
          return { kind: 'unauthenticated' };
        }
        if (!res.ok) {
          return { kind: 'error', message: 'Could not load the audit log right now.' };
        }
        const data = (await res.json()) as AuditTimelineResponse;
        const ascending = [...data.entries].sort((a, b) => a.id - b.id);
        const clientVerified =
          cat === 'all' && act === 'all' && rng === 'all'
            ? await verifyAuditChain(ascending)
            : data.verification;

        return {
          kind: 'ready',
          entries: data.entries,
          totalCount: data.totalCount,
          verification: data.verification,
          clientVerified,
          alerts: data.alerts,
          checkedAt: new Date().toISOString(),
        };
      } catch {
        return { kind: 'error', message: 'Could not reach Secrelyte to verify your audit log.' };
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    void fetchTimeline(category, actor, days).then((nextState) => {
      if (active) setState(nextState);
    });
    return () => {
      active = false;
    };
  }, [category, actor, days, fetchTimeline]);

  function reloadNow() {
    setState({ kind: 'loading' });
    setExportMessage(null);
    void fetchTimeline(category, actor, days).then((nextState) => {
      setState(nextState);
    });
  }

  async function runIntegrityCheck() {
    setVerifying(true);
    setExportMessage(null);
    try {
      const [verifyRes, fullRes] = await Promise.all([
        fetch('/api/audit/verify', { method: 'POST', cache: 'no-store' }),
        fetch('/api/audit?category=all&actor=all&days=all', { method: 'GET', cache: 'no-store' }),
      ]);
      if (verifyRes.status === 401 || fullRes.status === 401) {
        setState({ kind: 'unauthenticated' });
        return;
      }
      if (!verifyRes.ok || !fullRes.ok) {
        setExportMessage('Integrity check failed to run.');
        return;
      }
      const verified = (await verifyRes.json()) as {
        verification: AuditVerificationResult;
        alerts: AuditDetectionAlert[];
        checkedAt: string;
      };
      const fullData = (await fullRes.json()) as AuditTimelineResponse;
      const clientCheck = await verifyAuditChain([...fullData.entries].sort((a, b) => a.id - b.id));
      setState((prev) =>
        prev.kind === 'ready'
          ? {
              ...prev,
              verification: verified.verification,
              clientVerified: clientCheck,
              alerts: verified.alerts,
              checkedAt: verified.checkedAt,
            }
          : prev,
      );
      setExportMessage(
        verified.verification.ok && clientCheck.ok
          ? `Verified ${verified.verification.checkedCount} chained entries cleanly.`
          : `Integrity check flagged entry #${verified.verification.firstBrokenId ?? clientCheck.firstBrokenId ?? 'unknown'}.`,
      );
    } finally {
      setVerifying(false);
    }
  }

  const effectiveVerification =
    state.kind === 'ready'
      ? state.verification.ok && state.clientVerified.ok
        ? state.verification
        : !state.verification.ok
          ? state.verification
          : state.clientVerified
      : null;

  return (
    <div className="app-field flex min-h-full flex-1 flex-col">
      <SiteHeader variant="app" current="audit" />
      <main
        id="content"
        className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        {state.kind === 'loading' ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
                  Hash-chained audit timeline
                </h1>
                <p className="mt-1 text-sm text-muted">
                  Append-only security log with SHA-256 chain links, masked actors, and anomaly
                  alerts.
                </p>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-l-signal-line bg-l-raised-2 px-3 py-1 font-jmono text-xs text-signal-ink">
                <StateDot tone="attention" />
                Verifying chain...
              </span>
            </div>
            <Card className="bg-l-raised">
              <CardBody className="space-y-4">
                <div className="h-5 w-48 animate-pulse rounded bg-l-raised-2" />
                <div className="h-10 w-full animate-pulse rounded bg-l-raised-2" />
                <div className="h-10 w-full animate-pulse rounded bg-l-raised-2" />
                <div className="h-10 w-full animate-pulse rounded bg-l-raised-2" />
              </CardBody>
              <CardFactBand tone="neutral">SHA-256 predecessor verification</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'unauthenticated' ? (
          <div className="mx-auto max-w-[30rem] py-8">
            <Card className="bg-l-raised">
              <CardBody className="space-y-5">
                <div>
                  <p className="font-jmono text-xs text-signal-ink">Owner session required</p>
                  <h1 className="mt-2 font-display text-[1.5rem] font-semibold tracking-[-0.02em] text-ink">
                    Hash-chained audit timeline
                  </h1>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Sign in to read and independently verify your SHA-256 append-only security log.
                    No secret values ever enter the log.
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
              <CardFactBand>Row-level security scoped to authenticated owner</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'error' ? (
          <div className="mx-auto max-w-[34rem] space-y-5 py-8">
            <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
              Hash-chained audit timeline
            </h1>
            <InlineAlert>{state.message}</InlineAlert>
            <button type="button" onClick={reloadNow} className={QUIET_BUTTON}>
              Retry verification
            </button>
          </div>
        ) : (
          <div className="space-y-5 sm:space-y-6">
            <header className="flex flex-col justify-between gap-3 sm:gap-4 lg:flex-row lg:items-center">
              <div>
                <h1 className="font-display text-[1.5rem] font-semibold tracking-[-0.025em] text-ink sm:text-[2rem]">
                  Hash-chained audit timeline
                </h1>
                <p className="mt-1 text-[13px] text-muted sm:text-sm">
                  Append-only security log with SHA-256 chain links, masked actors, and anomaly
                  alerts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                {effectiveVerification?.ok ? (
                  <span
                    className="pill h-auto gap-2 px-3 py-1.5 font-jmono text-xs"
                    data-tone="sealed"
                  >
                    <StateDot tone="sealed" />
                    Chain verified · {effectiveVerification.headHash.slice(0, 8)}...
                  </span>
                ) : (
                  <span
                    className="pill h-auto gap-2 px-3 py-1.5 font-jmono text-xs"
                    data-tone="error"
                  >
                    <StateDot tone="error" />
                    Chain mismatch · #{effectiveVerification?.firstBrokenId ?? 'unknown'}
                  </span>
                )}
                <a
                  href="/api/audit/export?format=json"
                  download
                  className={`${SMALL_INK} whitespace-nowrap no-underline`}
                >
                  Export verifiable bundle
                </a>
              </div>
            </header>

            <section
              aria-label="Audit filters"
              className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor={`${ids}-cat`} className="sr-only">
                  Event category
                </label>
                <select
                  id={`${ids}-cat`}
                  value={category}
                  onChange={(e) => {
                    setState({ kind: 'loading' });
                    setExportMessage(null);
                    setCategory(e.target.value);
                  }}
                  className="h-8 rounded-full border border-line-strong bg-l-raised-2 px-3 text-xs font-medium text-ink sm:h-9 sm:px-3.5"
                >
                  <option value="all">Event: All types</option>
                  <option value="auth">Event: Auth</option>
                  <option value="vault">Event: Vault</option>
                  <option value="share">Event: Sharing</option>
                  <option value="security">Event: Security</option>
                </select>

                <label htmlFor={`${ids}-actor`} className="sr-only">
                  Actor filter
                </label>
                <select
                  id={`${ids}-actor`}
                  value={actor}
                  onChange={(e) => {
                    setState({ kind: 'loading' });
                    setExportMessage(null);
                    setActor(e.target.value);
                  }}
                  className="h-8 rounded-full border border-line-strong bg-l-raised-2 px-3 text-xs font-medium text-ink sm:h-9 sm:px-3.5"
                >
                  <option value="all">Actor: All</option>
                  <option value="user">Actor: Owner</option>
                  <option value="recipient">Actor: Recipient</option>
                  <option value="system">Actor: System</option>
                </select>

                <label htmlFor={`${ids}-days`} className="sr-only">
                  Time range
                </label>
                <select
                  id={`${ids}-days`}
                  value={days}
                  onChange={(e) => {
                    setState({ kind: 'loading' });
                    setExportMessage(null);
                    setDays(e.target.value);
                  }}
                  className="h-8 rounded-full border border-line-strong bg-l-raised-2 px-3 text-xs font-medium text-ink sm:h-9 sm:px-3.5"
                >
                  <option value="7">Range: Last 7 days</option>
                  <option value="30">Range: Last 30 days</option>
                  <option value="90">Range: Last 90 days</option>
                  <option value="all">Range: All history</option>
                </select>
              </div>

              <span className="inline-flex items-center rounded-full border border-l-signal-line bg-inset px-3 py-1 font-jmono text-xs text-signal-ink">
                Free: 30d retention · Pro: 1 year
              </span>
            </section>

            {state.alerts.length > 0 ? (
              <section aria-label="Detection alerts" className="space-y-3">
                {state.alerts.map((alert, idx) => (
                  <div
                    key={`${alert.rule}-${idx}`}
                    role="alert"
                    className="notice rise flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5"
                    data-tone="error"
                  >
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-exposed-ink">{alert.title}</p>
                      <p className="mt-1 text-xs leading-5 text-muted">{alert.detail}</p>
                    </div>
                    {alert.rule === 'chain_break' ? (
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => void runIntegrityCheck()}
                        className={`${SMALL_QUIET} shrink-0 self-start sm:self-auto`}
                      >
                        Run integrity check
                      </button>
                    ) : (
                      <span className="shrink-0 self-start rounded-[8px] border border-l-exposed-border px-2.5 py-1 font-jmono text-[11px] text-exposed-ink sm:self-auto">
                        {alert.severity === 'high' ? 'High severity' : 'Anomaly alert'}
                      </span>
                    )}
                  </div>
                ))}
              </section>
            ) : null}

            {state.entries.length === 0 ? (
              <Card className="bg-l-raised">
                <CardBody className="space-y-3">
                  <p className="text-[15px] font-medium text-ink">No matching audit entries yet</p>
                  <p className="text-sm leading-6 text-muted">
                    Signup, share creation, OTP verification, revocation, and detection events
                    append automatically to your hash chain.
                  </p>
                </CardBody>
                <CardFactBand aside={`Total entries: ${state.totalCount}`}>
                  Append-only trigger enforced
                </CardFactBand>
              </Card>
            ) : (
              <>
                <div className="hidden overflow-hidden rounded-[12px] border border-line bg-l-raised md:block">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead className="border-b border-line bg-l-raised-2 text-[12px] font-medium text-muted">
                      <tr>
                        <th scope="col" className="px-4 py-3">
                          Event
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Product & key
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Actor (masked)
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Timestamp (UTC)
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Entry hash
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.entries.map((entry) => (
                        <tr key={entry.id} className="border-b border-line last:border-b-0">
                          <td className="px-4 py-3.5 font-medium text-ink">
                            {EVENT_LABELS[entry.eventType] ?? entry.eventType}
                          </td>
                          <td className="px-4 py-3.5 font-jmono text-[12px] text-muted">
                            {formatResource(entry)}
                          </td>
                          <td className="px-4 py-3.5 font-jmono text-[12px] text-muted">
                            {formatActor(entry)}
                          </td>
                          <td className="px-4 py-3.5 font-jmono text-[12px] text-muted tabular-nums">
                            {formatUtcTimestamp(entry.createdAt)}
                          </td>
                          <td className="px-4 py-3.5 font-jmono text-[12px] text-sealed-ink">
                            {shortHash(entry.entryHash)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <ul className="space-y-3 md:hidden">
                  {state.entries.map((entry) => (
                    <li
                      key={entry.id}
                      className="rounded-[12px] border border-line bg-l-raised p-4"
                    >
                      <p className="text-sm font-medium text-ink">
                        {EVENT_LABELS[entry.eventType] ?? entry.eventType} · {formatResource(entry)}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-jmono text-xs text-muted">
                        <span>{formatActor(entry)}</span>
                        <span aria-hidden>·</span>
                        <span className="whitespace-nowrap">
                          {formatUtcTimestamp(entry.createdAt)}
                        </span>
                      </p>
                      <p className="mt-2 font-jmono text-xs text-sealed-ink">
                        {shortHash(entry.entryHash)}
                      </p>
                    </li>
                  ))}
                </ul>
              </>
            )}

            <section
              aria-label="Verifiable export and integrity check"
              className="grid gap-4 lg:grid-cols-[1.35fr_1fr]"
            >
              <Card className="min-w-0 overflow-hidden bg-l-raised">
                <CardBody className="min-w-0 space-y-4">
                  <div>
                    <h2 className="text-[16px] font-semibold text-ink">
                      Export signed audit bundle
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-muted">
                      Includes entry sequence numbers, masked actor identifiers, resource names,
                      timestamps, and previous/current SHA-256 chain hashes. Never includes
                      plaintext secrets.
                    </p>
                  </div>
                  <div className="min-w-0 overflow-hidden rounded-[8px] border border-line bg-inset px-4 py-3 font-jmono text-xs leading-6 text-muted">
                    <p className="text-sealed-ink">
                      Verified {effectiveVerification?.checkedCount ?? 0} / {state.totalCount}{' '}
                      entries
                    </p>
                    <p className="mt-0.5 break-all">
                      Head SHA-256: {effectiveVerification?.headHash ?? '0'.repeat(64)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <a
                      href="/api/audit/export?format=json"
                      download
                      className={`${SMALL_INK} whitespace-nowrap no-underline`}
                    >
                      Download JSON with hashes
                    </a>
                    <a
                      href="/api/audit/export?format=csv"
                      download
                      className={`${SMALL_QUIET} whitespace-nowrap no-underline`}
                    >
                      Download CSV summary
                    </a>
                  </div>
                </CardBody>
              </Card>

              <div
                className="notice flex h-full min-w-0 flex-col justify-between gap-4 px-5 py-6 sm:px-7 sm:py-7"
                data-tone={effectiveVerification?.ok ? 'sealed' : 'error'}
              >
                <div className="min-w-0 space-y-2">
                  <p
                    className={`text-[15px] font-semibold ${
                      effectiveVerification?.ok ? 'text-sealed-ink' : 'text-exposed-ink'
                    }`}
                  >
                    {effectiveVerification?.ok
                      ? 'Chain verification passed'
                      : 'Chain verification failed'}
                  </p>
                  <p className="text-sm leading-6 text-muted">
                    {effectiveVerification?.ok
                      ? `Every append-only row matches its predecessor hash across ${effectiveVerification.checkedCount} verified entries. No UPDATE or DELETE gaps exist.`
                      : `Hash chain mismatch at entry #${effectiveVerification?.firstBrokenId ?? 'unknown'}. Treat as a security incident and rotate exposed credentials.`}
                  </p>
                  {exportMessage ? (
                    <p className="font-jmono text-xs text-signal-ink">{exportMessage}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <span className="font-jmono text-xs whitespace-nowrap text-muted">
                    Checked {formatUtcTimestamp(state.checkedAt)}
                  </span>
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void runIntegrityCheck()}
                    className={`${SMALL_QUIET} whitespace-nowrap`}
                  >
                    {verifying ? <BusyDot /> : null}
                    Run integrity check
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
      <AppFooter />
    </div>
  );
}
