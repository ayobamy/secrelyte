'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { AgentGrantDto, AgentGrantsStateDto } from '@/contracts/agent-grants';
import { FIELD_QUIET } from '@/components/ui';

function formatTimeUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${min} UTC`;
}

function formatRemaining(iso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.parse(iso) - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function AgentGrantApprove({ grantId }: { grantId: string }) {
  const [grant, setGrant] = useState<AgentGrantDto | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/agent-grants', { cache: 'no-store' })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setAuthRequired(true);
          return;
        }
        if (!res.ok) {
          setError('Could not load grant request.');
          return;
        }
        const data = (await res.json()) as AgentGrantsStateDto;
        if (cancelled) return;
        const found = data.grants.find((g) => g.id === grantId) ?? null;
        setGrant(found);
      })
      .catch(() => {
        if (!cancelled) setError('Network error while loading grant request.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [grantId]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  async function decide(action: 'approve' | 'deny') {
    if (!grant) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/agent-grants/${grant.id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: action === 'approve' ? JSON.stringify({ approvalSource: 'mobile_pwa' }) : undefined,
      });
      if (res.status === 410) {
        setGrant({ ...grant, status: 'expired' });
        return;
      }
      if (!res.ok) {
        setError(`Could not ${action} this request.`);
        return;
      }
      const updated = (await res.json()) as AgentGrantDto;
      setGrant(updated);
    } catch {
      setError('Network error while updating request.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-[12px] border border-line bg-l-raised p-6 text-center text-sm text-muted">
        Loading grant request...
      </section>
    );
  }

  if (authRequired) {
    return (
      <section className="rounded-[12px] border border-line bg-l-raised p-6">
        <h1 className="font-display text-xl font-semibold text-ink">Sign in to approve</h1>
        <p className="mt-2 text-sm text-muted">
          Sign in to verify and approve or deny this agent credential request.
        </p>
        <div className="mt-5">
          <Link
            prefetch
            href="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-signal px-4 text-sm font-semibold text-canvas no-underline hover:brightness-110"
          >
            Sign in
          </Link>
        </div>
      </section>
    );
  }

  if (!grant) {
    return (
      <section className="space-y-4 rounded-[12px] border border-line bg-l-raised p-6">
        <h1 className="font-display text-xl font-semibold text-ink">Grant request not found</h1>
        <p className="text-sm text-muted">
          This request may have expired or belongs to another account.
        </p>
        <Link prefetch href="/agents" className={`${FIELD_QUIET} w-full no-underline`}>
          Back to active grants
        </Link>
      </section>
    );
  }

  const isExpired =
    grant.status === 'expired' ||
    (grant.status === 'pending' && Date.parse(grant.approvalExpiresAt) <= nowMs);

  if (isExpired) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Agent access request</h1>
          <p className="mt-1.5 text-sm text-muted">
            Approval windows expire after 5 minutes for process safety.
          </p>
        </div>

        <section className="space-y-4 rounded-[12px] border border-exposed/35 bg-exposed/10 p-5">
          <h2 className="text-[1rem] font-semibold text-exposed-ink">
            Request expired · {grant.agentName}
          </h2>
          <p className="text-sm leading-relaxed text-muted">
            Approval window closed at {formatTimeUtc(grant.approvalExpiresAt)} after 5 minutes. No
            credentials were decrypted or injected.
          </p>
          <button
            type="button"
            disabled
            className="inline-flex h-11 w-full cursor-not-allowed items-center justify-center rounded-[10px] border border-line bg-l-raised-2 px-4 text-sm font-medium text-faint"
          >
            Approval unavailable (expired)
          </button>
          <p className="text-xs text-muted">
            Re-run secrelyte run in your terminal to trigger a new request.
          </p>
        </section>

        <Link prefetch href="/agents" className={`${FIELD_QUIET} w-full no-underline`}>
          Back to active grants
        </Link>
      </div>
    );
  }

  if (grant.status !== 'pending') {
    return (
      <div className="space-y-5">
        <section className="space-y-3 rounded-[12px] border border-line bg-l-raised p-6">
          <h1 className="font-display text-xl font-semibold text-ink">
            {grant.status === 'approved'
              ? `Approved for ${grant.leaseMinutes} minutes`
              : grant.status === 'denied'
                ? 'Request denied'
                : 'Grant revoked'}
          </h1>
          <p className="text-sm text-muted">
            {grant.agentName} · {grant.projectSlug} ({grant.keyNames.join(', ')})
          </p>
        </section>
        <Link prefetch href="/agents" className={`${FIELD_QUIET} w-full no-underline`}>
          Back to active grants
        </Link>
      </div>
    );
  }

  return (
    <section className="space-y-5 rounded-[12px] border border-line bg-l-raised p-6">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-signal/35 bg-signal/10 px-3 py-1 text-xs font-medium text-signal-ink">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-signal" />
        Pending your approval
      </span>

      <div>
        <h1 className="font-display text-2xl font-semibold leading-tight text-ink">
          Allow {grant.agentName} to run with {grant.projectSlug}?
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-muted">
          Approval window closes in {formatRemaining(grant.approvalExpiresAt, nowMs)}. Approved
          credentials decrypt in local process memory for a {grant.leaseMinutes}-minute lease.
        </p>
      </div>

      <div className="rounded-[10px] border border-line bg-l-bg p-4">
        <p className="text-xs text-muted">Keys requested ({grant.keyNames.length})</p>
        <ul className="mt-2 space-y-1 font-mono text-xs text-ink">
          {grant.keyNames.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
      </div>

      {error && (
        <p role="alert" className="text-xs text-exposed-ink">
          {error}
        </p>
      )}

      <div className="space-y-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void decide('approve')}
          className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-signal px-4 text-sm font-semibold text-canvas hover:brightness-110 disabled:opacity-50"
        >
          Approve for {grant.leaseMinutes}m
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void decide('deny')}
          className="inline-flex h-11 w-full items-center justify-center rounded-[10px] border border-exposed/40 bg-exposed/10 px-4 text-sm font-medium text-exposed-ink hover:bg-exposed/15 disabled:opacity-50"
        >
          Deny request
        </button>
      </div>

      <p className="text-center text-xs text-muted">
        Protected by session verification on this device
      </p>
    </section>
  );
}
