'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  PROVIDER_ROTATION_URLS,
  type EngagementDto,
  type EngagementItemDto,
} from '@/contracts/engagements';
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

type LoadState =
  | { kind: 'loading' }
  | { kind: 'unauthenticated' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; engagements: EngagementDto[]; chainHeadHash: string | null };

function formatUtcShort(iso: string): string {
  return `${iso.replace('T', ' ').slice(0, 16)} UTC`;
}

function isItemActive(item: EngagementItemDto, nowMs: number): boolean {
  if (item.revokedAt) return false;
  if (item.expiresAt && Date.parse(item.expiresAt) <= nowMs) return false;
  return true;
}

export function EngagementsApp() {
  const ids = useId();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Create form state
  const [composerOpen, setComposerOpen] = useState(false);
  const [name, setName] = useState('');
  const [clientLabel, setClientLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Two-step offboarding confirmation state
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rotatingItemId, setRotatingItemId] = useState<string | null>(null);

  const fetchEngagements = useCallback(async (): Promise<LoadState> => {
    try {
      const res = await fetch('/api/engagements', { method: 'GET', cache: 'no-store' });
      if (res.status === 401) return { kind: 'unauthenticated' };
      if (!res.ok) {
        return { kind: 'error', message: 'Could not load engagements right now.' };
      }
      const data = (await res.json()) as {
        engagements?: EngagementDto[];
        chainHeadHash?: string | null;
      };
      const list = Array.isArray(data.engagements) ? data.engagements : [];
      return {
        kind: 'ready',
        engagements: list,
        chainHeadHash: typeof data.chainHeadHash === 'string' ? data.chainHeadHash : null,
      };
    } catch {
      return { kind: 'error', message: 'Could not reach Secrelyte to load your engagements.' };
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchEngagements().then((next) => {
      if (!active) return;
      setState(next);
      setNowMs(Date.now());
      if (next.kind === 'ready' && next.engagements.length > 0) {
        setSelectedId((prev) =>
          prev && next.engagements.some((e) => e.id === prev) ? prev : next.engagements[0].id,
        );
      }
    });
    return () => {
      active = false;
    };
  }, [fetchEngagements]);

  const selected = useMemo(() => {
    if (state.kind !== 'ready') return null;
    return state.engagements.find((e) => e.id === selectedId) ?? state.engagements[0] ?? null;
  }, [state, selectedId]);

  async function handleCreateEngagement(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanClient = clientLabel.trim();
    if (!cleanName || !cleanClient) {
      setCreateError('Enter both an engagement name and a client or contractor label.');
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const id = crypto.randomUUID();
      const res = await fetch('/api/engagements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, name: cleanName, clientLabel: cleanClient }),
      });
      if (res.status === 401) {
        setState({ kind: 'unauthenticated' });
        return;
      }
      if (!res.ok) {
        setCreateError('Could not create engagement right now.');
        return;
      }

      setName('');
      setClientLabel('');
      setComposerOpen(false);
      const refreshed = await fetchEngagements();
      setState(refreshed);
      setSelectedId(id);
      setNowMs(Date.now());
    } catch {
      setCreateError('Could not create engagement right now.');
    } finally {
      setCreating(false);
    }
  }

  async function handleEndEngagement() {
    if (!selected) return;
    setEnding(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/engagements/${encodeURIComponent(selected.id)}/end`, {
        method: 'POST',
        cache: 'no-store',
      });
      if (res.status === 401) {
        setState({ kind: 'unauthenticated' });
        return;
      }
      if (!res.ok) {
        setActionError('Could not end this engagement right now. Try again.');
        return;
      }
      const data = (await res.json()) as { endedAt?: string };
      const endedAt = data.endedAt ?? new Date().toISOString();
      setState((prev) =>
        prev.kind === 'ready'
          ? {
              ...prev,
              engagements: prev.engagements.map((eng) =>
                eng.id === selected.id
                  ? {
                      ...eng,
                      status: 'ended',
                      endedAt,
                      items: eng.items.map((it) => ({
                        ...it,
                        revokedAt: it.revokedAt ?? endedAt,
                      })),
                    }
                  : eng,
              ),
            }
          : prev,
      );
      setConfirmEndOpen(false);
      setNowMs(Date.now());
    } catch {
      setActionError('Could not reach Secrelyte to end this engagement.');
    } finally {
      setEnding(false);
    }
  }

  async function handleMarkRotated(itemId: string) {
    if (!selected) return;
    setRotatingItemId(itemId);
    setActionError(null);
    try {
      const res = await fetch(`/api/engagements/${encodeURIComponent(selected.id)}/rotate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engagementItemId: itemId }),
      });
      if (res.status === 401) {
        setState({ kind: 'unauthenticated' });
        return;
      }
      if (!res.ok) {
        setActionError('Could not record rotation right now.');
        return;
      }
      const data = (await res.json()) as { rotatedAt?: string };
      const rotatedAt = data.rotatedAt ?? new Date().toISOString();
      setState((prev) =>
        prev.kind === 'ready'
          ? {
              ...prev,
              engagements: prev.engagements.map((eng) =>
                eng.id === selected.id
                  ? {
                      ...eng,
                      items: eng.items.map((it) => (it.id === itemId ? { ...it, rotatedAt } : it)),
                    }
                  : eng,
              ),
            }
          : prev,
      );
    } catch {
      setActionError('Could not reach Secrelyte to record rotation.');
    } finally {
      setRotatingItemId(null);
    }
  }

  return (
    <div className="app-field flex min-h-full flex-1 flex-col">
      <SiteHeader variant="app" current="engagements" />
      <main
        id="content"
        className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        {state.kind === 'loading' ? (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
                Engagements
              </h1>
              <p className="mt-1 text-sm text-muted">
                Group shared credentials by client or contractor. End an engagement to revoke and
                audit in one click.
              </p>
            </div>
            <Card className="bg-l-raised">
              <CardBody className="space-y-4">
                <div className="h-5 w-48 animate-pulse rounded bg-l-raised-2" />
                <div className="h-12 w-full animate-pulse rounded bg-l-raised-2" />
                <div className="h-12 w-full animate-pulse rounded bg-l-raised-2" />
              </CardBody>
              <CardFactBand tone="neutral">Atomic offboarding &amp; verifiable proof</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'unauthenticated' ? (
          <div className="mx-auto max-w-[30rem] py-8">
            <Card className="bg-l-raised">
              <CardBody className="space-y-5">
                <div>
                  <p className="font-jmono text-xs text-signal-ink">Owner session required</p>
                  <h1 className="mt-2 font-display text-[1.5rem] font-semibold tracking-[-0.02em] text-ink">
                    Engagements
                  </h1>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Sign in to group client credentials, end engagements with one-click revocation,
                    and export verifiable offboarding proof.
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
              <CardFactBand>Hash-chained offboarding proof without plaintext values</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'error' ? (
          <div className="mx-auto max-w-[34rem] space-y-5 py-8">
            <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
              Engagements
            </h1>
            <InlineAlert>{state.message}</InlineAlert>
            <button
              type="button"
              onClick={() => {
                setState({ kind: 'loading' });
                void fetchEngagements().then(setState);
              }}
              className={QUIET_BUTTON}
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="space-y-5 sm:space-y-6">
            <header className="flex flex-col justify-between gap-3 sm:gap-4 md:flex-row md:items-center">
              <div>
                <h1 className="font-display text-[1.5rem] font-semibold tracking-[-0.025em] text-ink sm:text-[2rem]">
                  Engagements
                </h1>
                <p className="mt-1 text-[13px] text-muted sm:text-sm">
                  Group shared credentials by client or contractor. End an engagement to revoke and
                  audit in one click.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setComposerOpen((v) => !v);
                  setCreateError(null);
                }}
                className="inline-flex h-9 shrink-0 items-center justify-center self-start rounded-[10px] bg-signal px-4 text-[13px] font-semibold whitespace-nowrap text-canvas transition-[filter] hover:brightness-110 md:self-auto"
              >
                {composerOpen ? 'Close' : '+ New engagement'}
              </button>
            </header>

            {composerOpen ? (
              <Card className="bg-l-raised">
                <CardBody>
                  <form onSubmit={(e) => void handleCreateEngagement(e)} className="space-y-4">
                    <h2 className="text-[15px] font-semibold text-ink">New client engagement</h2>
                    {createError ? <InlineAlert>{createError}</InlineAlert> : null}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`${ids}-name`}
                          className="block text-xs font-medium text-muted"
                        >
                          Engagement name
                        </label>
                        <input
                          id={`${ids}-name`}
                          type="text"
                          required
                          placeholder="Acme Corp Q4 Launch"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="h-10 w-full rounded-[8px] border border-line-strong bg-inset px-3 text-sm text-ink placeholder:text-faint"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`${ids}-client`}
                          className="block text-xs font-medium text-muted"
                        >
                          Client or contractor
                        </label>
                        <input
                          id={`${ids}-client`}
                          type="text"
                          required
                          placeholder="Acme Corp"
                          value={clientLabel}
                          onChange={(e) => setClientLabel(e.target.value)}
                          className="h-10 w-full rounded-[8px] border border-line-strong bg-inset px-3 text-sm text-ink placeholder:text-faint"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => setComposerOpen(false)}
                        className={`${SMALL_QUIET} h-9 px-4`}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creating}
                        className={`${PRIMARY_BUTTON} h-9 w-auto px-4 text-[13px]`}
                      >
                        {creating ? <BusyDot /> : null}
                        Create engagement
                      </button>
                    </div>
                  </form>
                </CardBody>
              </Card>
            ) : null}

            {state.engagements.length === 0 ? (
              <Card className="bg-l-raised">
                <CardBody className="space-y-3">
                  <p className="text-[15px] font-medium text-ink">No engagements yet</p>
                  <p className="text-sm leading-6 text-muted">
                    Create an engagement for a client project or contractor. Ending it revokes every
                    attached share and request link atomically and produces a verifiable offboarding
                    proof bundle.
                  </p>
                </CardBody>
                <CardFactBand>
                  Zero-knowledge proof: revocations and rotation state, never secret values
                </CardFactBand>
              </Card>
            ) : (
              <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
                <aside aria-label="Engagement list" className="min-w-0 space-y-2.5">
                  {state.engagements.map((eng) => {
                    const activeLinks = eng.items.filter((i) => isItemActive(i, nowMs)).length;
                    const viewedCount = eng.items.filter((i) => i.viewCount > 0).length;
                    const isSelected = selected?.id === eng.id;
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(eng.id);
                          setConfirmEndOpen(false);
                          setActionError(null);
                        }}
                        className={`w-full rounded-[12px] border p-4 text-left ${
                          isSelected
                            ? 'border-line-strong border-l-2 border-l-signal bg-l-raised-2'
                            : 'border-line bg-l-raised hover:border-line-strong'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`min-w-0 truncate text-sm font-semibold ${
                              isSelected ? 'text-ink' : 'text-muted'
                            }`}
                          >
                            {eng.name}
                          </p>
                          {eng.status === 'active' ? (
                            <span
                              className="pill h-auto shrink-0 gap-1.5 px-2 py-0.5 font-jmono text-[11px]"
                              data-tone="sealed"
                            >
                              <StateDot tone="sealed" />
                              Active
                            </span>
                          ) : (
                            <span className="pill h-auto shrink-0 px-2 py-0.5 font-jmono text-[11px]">
                              Ended
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs text-muted">
                          {eng.status === 'active'
                            ? `${activeLinks} active ${activeLinks === 1 ? 'link' : 'links'}, ${viewedCount} viewed`
                            : eng.endedAt
                              ? `Ended ${formatUtcShort(eng.endedAt)}`
                              : 'Ended'}
                        </p>
                      </button>
                    );
                  })}
                </aside>

                {selected ? (
                  <section aria-label={selected.name} className="min-w-0 space-y-5">
                    {actionError ? <InlineAlert>{actionError}</InlineAlert> : null}

                    {selected.status === 'active' ? (
                      <Card className="min-w-0 overflow-hidden bg-l-raised">
                        <CardBody className="min-w-0 space-y-5">
                          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <h2 className="font-display text-[1.25rem] font-semibold text-ink">
                                  {selected.name}
                                </h2>
                                <span
                                  className="pill h-auto gap-1.5 px-2.5 py-0.5 font-jmono text-xs"
                                  data-tone="sealed"
                                >
                                  <StateDot tone="sealed" />
                                  Active
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-muted">
                                Client: {selected.clientLabel}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setConfirmEndOpen((v) => !v)}
                              className="inline-flex h-9 shrink-0 items-center justify-center self-start rounded-[8px] border border-l-exposed-border bg-inset px-3.5 text-xs font-medium whitespace-nowrap text-exposed-ink hover:bg-l-raised-2 sm:self-auto"
                            >
                              End engagement
                            </button>
                          </div>

                          {confirmEndOpen ? (
                            <div
                              className="notice flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
                              data-tone="error"
                            >
                              <p className="text-xs leading-5 text-ink">
                                Ending <span className="font-semibold">{selected.name}</span>{' '}
                                revokes every active share and request link immediately and opens
                                the provider rotation checklist.
                              </p>
                              <div className="flex shrink-0 items-center gap-2">
                                <button
                                  type="button"
                                  disabled={ending}
                                  onClick={() => setConfirmEndOpen(false)}
                                  className={`${SMALL_QUIET} whitespace-nowrap`}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={ending}
                                  onClick={() => void handleEndEngagement()}
                                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] border border-l-exposed-border bg-l-raised-2 px-3 text-xs font-medium whitespace-nowrap text-exposed-ink"
                                >
                                  {ending ? <BusyDot /> : null}
                                  Confirm offboarding
                                </button>
                              </div>
                            </div>
                          ) : null}

                          <div className="grid gap-3 sm:grid-cols-3">
                            <div className="rounded-[10px] border border-line bg-inset px-4 py-3">
                              <p className="text-xs text-muted">Active links</p>
                              <p className="mt-1 font-display text-[1.5rem] font-semibold text-ink tabular-nums">
                                {selected.items.filter((i) => isItemActive(i, nowMs)).length}
                              </p>
                            </div>
                            <div className="rounded-[10px] border border-line bg-inset px-4 py-3">
                              <p className="text-xs text-muted">Keys viewed</p>
                              <p className="mt-1 font-display text-[1.5rem] font-semibold text-ink tabular-nums">
                                {selected.items.filter((i) => i.viewCount > 0).length}
                              </p>
                            </div>
                            <div className="rounded-[10px] border border-line bg-inset px-4 py-3">
                              <p className="text-xs text-muted">Tracked credentials</p>
                              <p className="mt-1 font-display text-[1.5rem] font-semibold text-ink tabular-nums">
                                {selected.items.length}
                              </p>
                            </div>
                          </div>

                          {selected.items.length === 0 ? (
                            <div className="rounded-[10px] border border-line bg-inset px-4 py-4 text-xs leading-5 text-muted">
                              No share or request links attached to this engagement yet. Create
                              links in{' '}
                              <Link prefetch href="/shares" className="text-signal-ink underline">
                                Shares
                              </Link>{' '}
                              or{' '}
                              <Link prefetch href="/requests" className="text-signal-ink underline">
                                Requests
                              </Link>{' '}
                              to track them here.
                            </div>
                          ) : (
                            <div className="overflow-x-auto rounded-[10px] border border-line bg-inset">
                              <table className="w-full border-collapse text-left text-[13px]">
                                <thead className="border-b border-line bg-l-raised-2 text-[12px] font-medium text-muted">
                                  <tr>
                                    <th scope="col" className="px-4 py-2.5">
                                      Secret key
                                    </th>
                                    <th scope="col" className="px-4 py-2.5">
                                      Provider
                                    </th>
                                    <th scope="col" className="px-4 py-2.5">
                                      Status
                                    </th>
                                    <th scope="col" className="px-4 py-2.5">
                                      Views
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {selected.items.map((item) => {
                                    const active = isItemActive(item, nowMs);
                                    return (
                                      <tr
                                        key={item.id}
                                        className="border-b border-line last:border-b-0"
                                      >
                                        <td className="px-4 py-3 font-jmono text-xs font-medium text-ink">
                                          {item.keyLabel}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-muted">
                                          {item.providerLabel}
                                        </td>
                                        <td className="px-4 py-3">
                                          <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap">
                                            <StateDot tone={active ? 'sealed' : undefined} />
                                            <span
                                              className={active ? 'text-sealed-ink' : 'text-muted'}
                                            >
                                              {active ? 'Active' : 'Revoked'}
                                            </span>
                                          </span>
                                        </td>
                                        <td className="px-4 py-3 font-jmono text-xs whitespace-nowrap text-muted">
                                          {item.viewCount > 0
                                            ? `${item.viewCount} ${item.viewCount === 1 ? 'view' : 'views'}`
                                            : 'Not opened yet'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </CardBody>
                      </Card>
                    ) : (
                      <div className="space-y-5">
                        <div
                          className="notice flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                          data-tone="sealed"
                        >
                          <div>
                            <p className="text-sm font-semibold text-sealed-ink">
                              Offboarding complete: {selected.name}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              All active links terminated immediately. Revocation event committed to
                              your hash-chained audit log.
                            </p>
                          </div>
                          {selected.endedAt ? (
                            <span className="shrink-0 font-jmono text-xs whitespace-nowrap text-sealed-ink">
                              {formatUtcShort(selected.endedAt)}
                            </span>
                          ) : null}
                        </div>

                        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
                          <Card className="min-w-0 bg-l-raised">
                            <div className="divide-y divide-line">
                              <div className="px-5 py-4 sm:px-6">
                                <h2 className="text-[15px] font-semibold text-ink">
                                  Provider rotation checklist (
                                  {selected.items.filter((i) => !i.rotatedAt).length} of{' '}
                                  {selected.items.length} pending)
                                </h2>
                                <p className="mt-1 text-xs leading-5 text-muted">
                                  Honest limit: revoking cannot un-see a viewed key. Rotate each
                                  credential that was opened.
                                </p>
                              </div>

                              {selected.items.length === 0 ? (
                                <div className="px-5 py-4 text-xs text-muted sm:px-6">
                                  No credentials were attached to this engagement.
                                </div>
                              ) : (
                                selected.items.map((item) => {
                                  const providerUrl = PROVIDER_ROTATION_URLS[item.providerLabel];
                                  return (
                                    <div
                                      key={item.id}
                                      className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6"
                                    >
                                      <div className="min-w-0">
                                        <p className="truncate font-jmono text-xs font-semibold text-ink">
                                          {item.keyLabel}
                                        </p>
                                        <p className="mt-0.5 text-xs text-muted">
                                          {item.providerLabel} ·{' '}
                                          {item.viewCount > 0
                                            ? `Viewed ${item.viewCount} ${item.viewCount === 1 ? 'time' : 'times'}`
                                            : 'Not opened'}
                                        </p>
                                      </div>
                                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                                        {item.rotatedAt ? (
                                          <span
                                            className="pill h-auto gap-1.5 px-2.5 py-1 font-jmono text-xs"
                                            data-tone="sealed"
                                          >
                                            <StateDot tone="sealed" />
                                            Rotated
                                          </span>
                                        ) : (
                                          <>
                                            {providerUrl ? (
                                              <a
                                                href={providerUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className={`${SMALL_QUIET} whitespace-nowrap no-underline`}
                                              >
                                                Open {item.providerLabel} ↗
                                              </a>
                                            ) : null}
                                            <button
                                              type="button"
                                              disabled={rotatingItemId === item.id}
                                              onClick={() => void handleMarkRotated(item.id)}
                                              className={`${SMALL_INK} whitespace-nowrap`}
                                            >
                                              {rotatingItemId === item.id ? <BusyDot /> : null}
                                              Mark rotated
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </Card>

                          <Card className="min-w-0 self-start bg-l-raised">
                            <CardBody className="space-y-4">
                              <h2 className="text-[15px] font-semibold text-ink">
                                Offboarding proof
                              </h2>
                              <p className="text-xs leading-5 text-muted">
                                Forward this verifiable summary to {selected.clientLabel} counsel.
                                Contains share revocations, viewed keys, rotation state, and your
                                audit chain head SHA-256 without secret values.
                              </p>
                              <div className="rounded-[8px] border border-line bg-inset px-3.5 py-2.5 font-jmono text-xs">
                                <p className="text-[11px] text-faint">Chain head SHA-256</p>
                                <p className="mt-1 truncate text-sealed-ink">
                                  {state.chainHeadHash
                                    ? `${state.chainHeadHash.slice(0, 20)}...`
                                    : 'Verified on export'}
                                </p>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <a
                                  href={`/api/engagements/${encodeURIComponent(selected.id)}/proof`}
                                  download
                                  className={`${SMALL_INK} whitespace-nowrap no-underline`}
                                >
                                  Export JSON proof
                                </a>
                                <Link
                                  prefetch
                                  href="/audit"
                                  className={`${SMALL_QUIET} whitespace-nowrap no-underline`}
                                >
                                  Audit log
                                </Link>
                              </div>
                            </CardBody>
                          </Card>
                        </div>
                      </div>
                    )}
                  </section>
                ) : null}
              </div>
            )}
          </div>
        )}
      </main>
      <AppFooter />
    </div>
  );
}
