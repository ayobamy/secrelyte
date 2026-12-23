'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { AgentGrantDto, AgentGrantsStateDto } from '@/contracts/agent-grants';
import { FIELD_INK, FIELD_QUIET } from '@/components/ui';

type AgentsTab = 'active' | 'approval';

const INPUT_CLASS =
  'mt-1.5 h-11 w-full rounded-[10px] border border-line-strong bg-l-bg px-3.5 text-sm text-ink placeholder:text-faint focus:border-signal focus:outline-none';
const LABEL_CLASS = 'block text-xs font-medium text-muted';

function formatRemaining(iso: string | null): string {
  if (!iso) return '0m 0s';
  const diffSec = Math.max(0, Math.floor((Date.parse(iso) - Date.now()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function formatUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

function StatusPill({ status }: { status: AgentGrantDto['status'] }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-sealed/35 bg-sealed/10 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-sealed-ink">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-sealed" />
        Active
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-signal/35 bg-signal/10 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-signal-ink">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-signal" />
        Pending
      </span>
    );
  }
  if (status === 'denied' || status === 'revoked') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-exposed/35 bg-exposed/10 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-exposed-ink">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-exposed" />
        {status === 'denied' ? 'Denied' : 'Revoked'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-l-raised-2 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-muted">
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-signal" />
      Expired
    </span>
  );
}

export function AgentGrantsApp() {
  const [tab, setTab] = useState<AgentsTab>('active');
  const [state, setState] = useState<AgentGrantsStateDto | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [agentName, setAgentName] = useState('Codex CLI');
  const [projectSlug, setProjectSlug] = useState('acme-api');
  const [keysInput, setKeysInput] = useState('STRIPE_SECRET_KEY, RESEND_API_KEY');
  const [leaseMinutes, setLeaseMinutes] = useState('15');
  const [creating, setCreating] = useState(false);

  const [copiedCli, setCopiedCli] = useState(false);
  const [copiedMcp, setCopiedMcp] = useState(false);

  const loadGrants = useCallback(async () => {
    try {
      const res = await fetch('/api/agent-grants', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthRequired(true);
        setState(null);
        return;
      }
      if (!res.ok) {
        setError('Could not load agent grants.');
        return;
      }
      const data = (await res.json()) as AgentGrantsStateDto;
      setAuthRequired(false);
      setError(null);
      setState(data);
    } catch {
      setError('Network error while loading agent grants.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/agent-grants', { cache: 'no-store' })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setAuthRequired(true);
          setState(null);
          return;
        }
        if (!res.ok) {
          setError('Could not load agent grants.');
          return;
        }
        const data = (await res.json()) as AgentGrantsStateDto;
        if (cancelled) return;
        setAuthRequired(false);
        setError(null);
        setState(data);
      })
      .catch(() => {
        if (!cancelled) setError('Network error while loading agent grants.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const grants = state?.grants ?? [];
  const activeGrants = grants.filter((g) => g.status === 'approved');
  const pendingGrants = grants.filter((g) => g.status === 'pending');
  const logGrants = grants.filter((g) => g.status !== 'pending');

  const cliCommand = 'secrelyte run --project acme-api -- pnpm start';
  const mcpConfig = JSON.stringify(
    {
      mcpServers: {
        secrelyte: {
          command: 'node',
          args: ['scripts/secrelyte-mcp.mjs'],
        },
      },
    },
    null,
    2,
  );

  async function copyText(text: string, which: 'cli' | 'mcp') {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'cli') {
        setCopiedCli(true);
        setTimeout(() => setCopiedCli(false), 2000);
      } else {
        setCopiedMcp(true);
        setTimeout(() => setCopiedMcp(false), 2000);
      }
    } catch {
      setNotice('Copy blocked by browser permissions.');
    }
  }

  async function handleCreateGrant(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const keyNames = keysInput
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    if (keyNames.length === 0) {
      setError('Enter at least one key name (comma separated).');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/agent-grants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentName: agentName.trim(),
          projectSlug: projectSlug.trim(),
          keyNames,
          leaseMinutes: Number.parseInt(leaseMinutes, 10) || 15,
        }),
      });
      if (!res.ok) {
        setError('Could not create agent grant request.');
        return;
      }
      setShowCreate(false);
      setTab('approval');
      setNotice('Grant request created. Approve or deny within 5 minutes.');
      await loadGrants();
    } catch {
      setError('Network error while creating agent grant.');
    } finally {
      setCreating(false);
    }
  }

  async function handleAction(id: string, action: 'approve' | 'deny' | 'revoke') {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/agent-grants/${id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: action === 'approve' ? JSON.stringify({ approvalSource: 'web' }) : undefined,
      });
      if (res.status === 410) {
        setError('Approval window expired. Re-run secrelyte run to create a new request.');
        await loadGrants();
        return;
      }
      if (!res.ok) {
        setError(`Could not ${action} agent grant.`);
        return;
      }
      setNotice(
        action === 'approve'
          ? 'Agent grant approved for 15 minutes.'
          : action === 'deny'
            ? 'Agent grant request denied.'
            : 'Agent grant revoked.',
      );
      await loadGrants();
    } catch {
      setError(`Network error during ${action}.`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevokeAll() {
    setBusyId('all');
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/agent-grants/revoke-all', { method: 'POST' });
      if (!res.ok) {
        setError('Could not revoke active grants.');
        return;
      }
      setNotice('All active and pending agent grants revoked.');
      await loadGrants();
    } catch {
      setError('Network error while revoking active grants.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-[28px]">
              {tab === 'active' ? 'Agent grants' : 'Grant approval & access log'}
            </h1>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sealed/30 bg-sealed/10 px-2.5 py-0.5 text-xs font-medium text-sealed-ink">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-sealed" />
              Live
            </span>
          </div>
          <p className="mt-1.5 max-w-3xl text-sm text-muted">
            {tab === 'active'
              ? 'Scoped, expiring sessions so CLI tools and AI agents use credentials without seeing values.'
              : 'Approve one-off agent requests with server-verified project and key scope.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tab === 'active' ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sealed/35 bg-sealed/10 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-sealed-ink">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-sealed" />
                Agents free on Pro
              </span>
              <button
                type="button"
                onClick={() => setShowCreate((v) => !v)}
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] bg-signal px-4 text-sm font-semibold whitespace-nowrap text-canvas hover:brightness-110"
              >
                + New agent grant
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void loadGrants()}
                className="inline-flex h-10 items-center justify-center rounded-[10px] border border-line-strong bg-l-raised-2 px-4 text-sm font-medium text-ink hover:bg-l-raised"
              >
                Refresh
              </button>
              <button
                type="button"
                disabled={
                  busyId === 'all' || (activeGrants.length === 0 && pendingGrants.length === 0)
                }
                onClick={handleRevokeAll}
                className="inline-flex h-10 items-center justify-center rounded-[10px] border border-exposed/40 bg-exposed/10 px-4 text-sm font-medium whitespace-nowrap text-exposed-ink hover:bg-exposed/15 disabled:opacity-50"
              >
                Revoke all active
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Agent grants views"
        className="flex items-center gap-6 border-b border-line"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'active'}
          onClick={() => setTab('active')}
          className={
            tab === 'active'
              ? 'border-b-2 border-signal pb-3 text-sm font-medium text-ink'
              : 'border-b-2 border-transparent pb-3 text-sm font-medium text-muted hover:text-ink'
          }
        >
          Active grants &amp; MCP
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'approval'}
          onClick={() => setTab('approval')}
          className={
            tab === 'approval'
              ? 'border-b-2 border-signal pb-3 text-sm font-medium text-ink'
              : 'border-b-2 border-transparent pb-3 text-sm font-medium text-muted hover:text-ink'
          }
        >
          Approval &amp; access log
          {pendingGrants.length > 0 ? ` (${pendingGrants.length})` : ''}
        </button>
      </div>

      {authRequired && (
        <section className="rounded-[12px] border border-line bg-l-raised p-6">
          <h2 className="text-[1rem] font-medium text-ink">Sign in to manage Agent grants</h2>
          <p className="mt-1.5 text-sm text-muted">
            Sign in to create time-boxed credential leases for CLI tools and AI agents. Plaintext
            values never leave your local process.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              prefetch
              href="/login"
              className={`${FIELD_INK} inline-flex items-center no-underline`}
            >
              Sign in
            </Link>
            <Link
              prefetch
              href="/signup"
              className={`${FIELD_QUIET} inline-flex items-center no-underline`}
            >
              Create a free vault
            </Link>
          </div>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[12px] border border-exposed/40 bg-exposed/10 px-4 py-3 text-sm text-exposed-ink"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-[12px] border border-sealed/35 bg-sealed/10 px-4 py-3 text-sm text-sealed-ink"
        >
          {notice}
        </div>
      )}

      {showCreate && !authRequired && (
        <section className="rounded-[12px] border border-line-strong bg-l-raised p-5 sm:p-6">
          <h2 className="text-[1rem] font-semibold text-ink">New agent grant request</h2>
          <p className="mt-1 text-sm text-muted">
            Request a scoped lease by key name only. Approval window stays open for 5 minutes.
          </p>
          <form onSubmit={handleCreateGrant} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="grant-agent-name" className={LABEL_CLASS}>
                Agent or CLI name
              </label>
              <input
                id="grant-agent-name"
                type="text"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="grant-project-slug" className={LABEL_CLASS}>
                Project slug
              </label>
              <input
                id="grant-project-slug"
                type="text"
                value={projectSlug}
                onChange={(e) => setProjectSlug(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="grant-key-names" className={LABEL_CLASS}>
                Key names (comma separated, never values)
              </label>
              <input
                id="grant-key-names"
                type="text"
                value={keysInput}
                onChange={(e) => setKeysInput(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="grant-lease-mins" className={LABEL_CLASS}>
                Lease duration (minutes, 5 to 60)
              </label>
              <input
                id="grant-lease-mins"
                type="number"
                min={5}
                max={60}
                value={leaseMinutes}
                onChange={(e) => setLeaseMinutes(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={creating || loading}
                className="inline-flex h-11 items-center justify-center rounded-[10px] bg-signal px-5 text-sm font-semibold text-canvas hover:brightness-110 disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create grant request'}
              </button>
              <button type="button" onClick={() => setShowCreate(false)} className={FIELD_QUIET}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {tab === 'active' ? (
        <div className="space-y-5">
          {/* Active grants table */}
          {activeGrants.length === 0 ? (
            <section className="rounded-[12px] border border-line bg-l-raised p-6 text-center">
              <p className="text-sm font-medium text-ink">No active agent grants</p>
              <p className="mt-1.5 text-sm text-muted">
                Create a grant request above or run the CLI command below to lease credentials for a
                single local process.
              </p>
            </section>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-[12px] border border-line bg-l-raised md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-l-raised-2 text-xs text-muted">
                      <th className="px-5 py-3 font-medium">Agent &amp; project</th>
                      <th className="px-5 py-3 font-medium">Key names (no values)</th>
                      <th className="px-5 py-3 font-medium">Lease expires in</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {activeGrants.map((g) => (
                      <tr key={g.id}>
                        <td className="px-5 py-3.5 font-medium text-ink">
                          {g.agentName} ·{' '}
                          <span className="font-normal text-muted">{g.projectSlug}</span>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-muted">
                          {g.keyNames.join(', ')}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap text-signal-ink">
                          {formatRemaining(g.leaseExpiresAt)} left
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusPill status={g.status} />
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={busyId === g.id}
                            onClick={() => void handleAction(g.id, 'revoke')}
                            className="inline-flex h-8 items-center justify-center rounded-[8px] border border-exposed/40 bg-exposed/10 px-3 text-xs font-medium text-exposed-ink hover:bg-exposed/15"
                          >
                            Revoke
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {activeGrants.map((g) => (
                  <article key={g.id} className="rounded-[12px] border border-line bg-l-raised p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-ink">
                        {g.agentName} · {g.projectSlug}
                      </p>
                      <StatusPill status={g.status} />
                    </div>
                    <p className="mt-1.5 font-mono text-xs text-muted">{g.keyNames.join(', ')}</p>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-signal-ink">
                        {formatRemaining(g.leaseExpiresAt)} left
                      </span>
                      <button
                        type="button"
                        disabled={busyId === g.id}
                        onClick={() => void handleAction(g.id, 'revoke')}
                        className="inline-flex h-8 items-center justify-center rounded-[8px] border border-exposed/40 bg-exposed/10 px-3 text-xs font-medium text-exposed-ink"
                      >
                        Revoke
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {/* Bottom 2-column row matching Figma 78:494 */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.85fr)]">
            <section className="rounded-[12px] border border-line bg-l-raised p-5 sm:p-6">
              <h2 className="text-[1rem] font-semibold text-ink">
                Run locally or expose handles via MCP
              </h2>
              <p className="mt-1.5 text-sm text-muted">
                secrelyte run injects env vars into one process only. The MCP server returns key
                names and never returns plaintext values.
              </p>

              <div className="mt-4 overflow-x-auto rounded-[10px] border border-line bg-l-bg p-4 font-mono text-xs leading-relaxed">
                <p className="text-sealed-ink">$ {cliCommand}</p>
                <p className="mt-1 text-muted">mcp://secrelyte/acme-api → handles only, 15m TTL</p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void copyText(cliCommand, 'cli')}
                  className={FIELD_QUIET}
                >
                  {copiedCli ? 'Copied CLI command' : 'Copy CLI command'}
                </button>
                <button
                  type="button"
                  onClick={() => void copyText(mcpConfig, 'mcp')}
                  className={FIELD_QUIET}
                >
                  {copiedMcp ? 'Copied MCP config' : 'Copy MCP config'}
                </button>
              </div>
            </section>

            <section className="self-start rounded-[12px] border border-signal/35 bg-signal/10 p-5 sm:p-6">
              <h2 className="text-sm font-semibold text-signal-ink">Charge humans, never agents</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Unlimited CLI runs, MCP sessions, and phone approvals are included in Pro ($8/mo)
                with zero per-agent fees.
              </p>
            </section>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Pending approval + Process-scoped injection side card matching Figma 78:630 */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.85fr)]">
            <div className="space-y-4">
              {pendingGrants.length === 0 ? (
                <section className="rounded-[12px] border border-line bg-l-raised p-6">
                  <p className="text-sm font-medium text-ink">No pending grant requests</p>
                  <p className="mt-1 text-sm text-muted">
                    Pending agent requests appear here for 5 minutes before expiring automatically.
                  </p>
                </section>
              ) : (
                pendingGrants.map((g) => (
                  <section
                    key={g.id}
                    className="rounded-[12px] border border-line bg-l-raised p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-[1rem] font-semibold text-ink">
                        Pending grant request · {g.agentName}
                      </h2>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-signal/35 bg-signal/10 px-2.5 py-0.5 text-xs font-medium text-signal-ink">
                        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-signal" />
                        Approval window closes in {formatRemaining(g.approvalExpiresAt)}
                      </span>
                    </div>

                    <dl className="mt-4 divide-y divide-line rounded-[10px] border border-line bg-l-bg px-4 text-sm">
                      <div className="flex items-center justify-between gap-4 py-2.5">
                        <dt className="text-muted">Project</dt>
                        <dd className="font-mono text-xs text-ink">{g.projectSlug}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-2.5">
                        <dt className="text-muted">Key names</dt>
                        <dd className="text-right font-mono text-xs text-ink">
                          {g.keyNames.join(', ')}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-2.5">
                        <dt className="text-muted">Duration</dt>
                        <dd className="text-right text-xs text-ink">
                          Credential lease: {g.leaseMinutes} minutes (auto-revokes)
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-2.5">
                        <dt className="text-muted">Key visibility</dt>
                        <dd className="text-right text-xs font-medium text-sealed-ink">
                          Agents receive handles/env for 1 process only
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={busyId === g.id}
                        onClick={() => void handleAction(g.id, 'approve')}
                        className="inline-flex h-10 items-center justify-center rounded-[10px] bg-signal px-4 text-sm font-semibold text-canvas hover:brightness-110 disabled:opacity-50"
                      >
                        Approve for {g.leaseMinutes}m
                      </button>
                      <button
                        type="button"
                        disabled={busyId === g.id}
                        onClick={() => void handleAction(g.id, 'deny')}
                        className="inline-flex h-10 items-center justify-center rounded-[10px] border border-exposed/40 bg-exposed/10 px-4 text-sm font-medium text-exposed-ink hover:bg-exposed/15 disabled:opacity-50"
                      >
                        Deny request
                      </button>
                      <Link
                        prefetch
                        href={`/agents/${g.id}`}
                        className="text-xs font-medium text-muted underline underline-offset-4 hover:text-ink"
                      >
                        Open mobile approval link
                      </Link>
                    </div>
                  </section>
                ))
              )}
            </div>

            <section className="self-start rounded-[12px] border border-sealed/35 bg-sealed/10 p-5 sm:p-6">
              <h2 className="text-sm font-semibold text-sealed-ink">
                Process-scoped injection only
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Approving injects env vars for 15m in 1 local shell. Values never enter AI model
                context or server logs.
              </p>
            </section>
          </div>

          {/* Access log matching Figma 78:630 */}
          <section className="rounded-[12px] border border-line bg-l-raised p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-ink">Which agent used which key, when</h2>
            {logGrants.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                Approved, denied, revoked, and expired agent sessions are logged here.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-line">
                {logGrants.map((g) => (
                  <li
                    key={g.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex flex-wrap items-center gap-2.5 text-sm">
                      <StatusPill status={g.status} />
                      <span className="font-medium text-ink">
                        {g.agentName} · {g.projectSlug}
                      </span>
                      <span className="font-mono text-xs text-muted">{g.keyNames.join(', ')}</span>
                      <span className="text-xs text-muted">
                        {g.status === 'approved'
                          ? g.approvalSource === 'mobile_pwa'
                            ? 'Approved from mobile PWA'
                            : 'Injected via secrelyte run'
                          : g.status === 'expired'
                            ? 'Session expired cleanly'
                            : g.status === 'denied'
                              ? 'Request denied'
                              : 'Revoked manually'}
                      </span>
                    </div>
                    <span className="font-mono text-xs whitespace-nowrap text-muted">
                      {formatUtc(g.approvedAt ?? g.revokedAt ?? g.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
