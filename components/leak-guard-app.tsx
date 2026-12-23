'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { GuardEventDto, GuardStateDto } from '@/contracts/leak-guard';
import { buildGuardIndex, generateGuardKey, type GuardIndexFile } from '@/services/leak-guard';
import { FIELD_INK, FIELD_QUIET, PRIMARY_BUTTON } from '@/components/ui';

const INPUT_CLASS =
  'mt-1.5 h-11 w-full rounded-[10px] border border-line-strong bg-l-bg px-3.5 text-sm text-ink placeholder:text-faint focus:border-signal focus:outline-none';
const LABEL_CLASS = 'block text-xs font-medium text-muted';

type GuardTab = 'setup' | 'events';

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

function formatUtcShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const mon = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const dd = d.getUTCDate();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${mon} ${dd} · ${hh}:${min} UTC`;
}

function currentMonthLabel(): string {
  const now = new Date();
  return now.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function ActionPill({ action }: { action: GuardEventDto['actionTaken'] }) {
  if (action === 'redacted_locally') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-signal/35 bg-signal/10 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-signal-ink">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-signal" />
        Redacted locally
      </span>
    );
  }
  const label = action === 'blocked_paste' ? 'Blocked paste' : 'Blocked commit';
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-exposed/35 bg-exposed/10 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-exposed-ink">
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-exposed" />
      {label}
    </span>
  );
}

export function LeakGuardApp() {
  const [tab, setTab] = useState<GuardTab>('setup');
  const [state, setState] = useState<GuardStateDto | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [projectSlug, setProjectSlug] = useState('acme-api');
  const [keysCount, setKeysCount] = useState('18');
  const [syncing, setSyncing] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [verifiedMsg, setVerifiedMsg] = useState<string | null>(null);
  const [localIndexInfo, setLocalIndexInfo] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/leak-guard', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthRequired(true);
        setState(null);
        return;
      }
      if (!res.ok) {
        setError('Could not load leak guard status. Try refreshing.');
        return;
      }
      const data = (await res.json()) as GuardStateDto;
      setAuthRequired(false);
      setError(null);
      setState(data);
      if (data.projects[0]) {
        setProjectSlug(data.projects[0].productSlug);
        setKeysCount(String(data.projects[0].keysIndexed));
      }
    } catch {
      setError('Network error while loading leak guard status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/leak-guard', { cache: 'no-store' })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setAuthRequired(true);
          setState(null);
          return;
        }
        if (!res.ok) {
          setError('Could not load leak guard status. Try refreshing.');
          return;
        }
        const data = (await res.json()) as GuardStateDto;
        if (cancelled) return;
        setAuthRequired(false);
        setError(null);
        setState(data);
        if (data.projects[0]) {
          setProjectSlug(data.projects[0].productSlug);
          setKeysCount(String(data.projects[0].keysIndexed));
        }
      })
      .catch(() => {
        if (!cancelled) setError('Network error while loading leak guard status.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeProject = state?.projects[0] ?? null;
  const activeSlug = activeProject?.productSlug ?? (projectSlug.trim() || 'acme-api');
  const installCmd = `node scripts/secrelyte-guard.mjs install --project ${activeSlug} --git --claude --codex`;

  const plan = state?.plan ?? 'free';
  const projectLimit = state?.projectLimit ?? (plan === 'free' ? 1 : null);
  const guardedCount = state?.projects.length ?? 0;
  const atFreeCap = projectLimit !== null && guardedCount >= projectLimit;

  async function handleCopyInstall() {
    try {
      await navigator.clipboard.writeText(installCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      setNotice('Copy blocked by browser permissions. Select the command directly.');
    }
  }

  async function handleGenerateLocalIndex() {
    setError(null);
    setNotice(null);
    try {
      const guardKey = generateGuardKey();
      const index: GuardIndexFile = await buildGuardIndex(guardKey, []);
      const blob = new Blob([JSON.stringify(index, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'guard-hashes.json';
      a.click();
      URL.revokeObjectURL(url);
      setLocalIndexInfo(
        `Exported empty v${index.version} HMAC-SHA-256 index locally. Unlock your vault to populate exact hashes without sending plaintext.`,
      );
    } catch {
      setError('Could not generate local HMAC index in this browser.');
    }
  }

  function handleVerifyHook() {
    setVerifiedMsg(
      activeProject
        ? `Project "${activeProject.productSlug}" synced with ${activeProject.keysIndexed} indexed keys. Run "node scripts/secrelyte-guard.mjs status" in your repo to confirm local files.`
        : 'No project synced yet. Sync a guarded project below, then run "node scripts/secrelyte-guard.mjs status" locally.',
    );
  }

  async function handleSyncProject(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const trimmed = projectSlug.trim();
    const parsedKeys = Number.parseInt(keysCount, 10);
    if (!trimmed) {
      setError('Enter a project slug (for example: acme-api).');
      return;
    }
    if (Number.isNaN(parsedKeys) || parsedKeys < 0 || parsedKeys > 50000) {
      setError('Indexed key count must be between 0 and 50,000.');
      return;
    }

    setSyncing(true);
    try {
      const res = await fetch('/api/leak-guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productSlug: trimmed,
          keysIndexed: parsedKeys,
          gitHookActive: true,
          claudeHookActive: true,
          codexHookActive: true,
          clipboardOptIn: false,
        }),
      });
      if (res.status === 403) {
        setError(
          'Free plan allows 1 guarded project. Upgrade to Pro ($8/mo) to guard unlimited projects.',
        );
        return;
      }
      if (!res.ok) {
        setError('Could not save guarded project settings.');
        return;
      }
      setNotice(`Guarded project "${trimmed}" synced.`);
      await loadState();
    } catch {
      setError('Network error while saving guarded project.');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-xl font-semibold tracking-tight text-ink sm:text-[28px]">
              {tab === 'setup' ? 'Exact-match leak guard' : 'Blocked leaks & monthly report'}
            </h1>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sealed/30 bg-sealed/10 px-2.5 py-0.5 text-xs font-medium text-sealed-ink">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-sealed" />
              Live
            </span>
          </div>
          <p className="mt-1.5 max-w-3xl text-sm text-muted">
            {tab === 'setup'
              ? 'Compare staged diffs, agent tool output, and pastes against a local keyed-hash index of your own vault values.'
              : 'Zero-knowledge leak detection events intercepted locally before hitting git history or chat context.'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {tab === 'setup' ? (
            <button
              type="button"
              onClick={handleGenerateLocalIndex}
              className={`${FIELD_QUIET} whitespace-nowrap`}
            >
              Export local hash index
            </button>
          ) : (
            <a
              href="/api/leak-guard/export"
              className={`${FIELD_QUIET} inline-flex items-center whitespace-nowrap no-underline`}
            >
              Export monthly summary
            </a>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Leak guard views"
        className="flex items-center gap-6 border-b border-line"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'setup'}
          onClick={() => setTab('setup')}
          className={
            tab === 'setup'
              ? 'border-b-2 border-signal pb-3 text-sm font-medium text-ink'
              : 'border-b-2 border-transparent pb-3 text-sm font-medium text-muted hover:text-ink'
          }
        >
          Hook setup
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'events'}
          onClick={() => setTab('events')}
          className={
            tab === 'events'
              ? 'border-b-2 border-signal pb-3 text-sm font-medium text-ink'
              : 'border-b-2 border-transparent pb-3 text-sm font-medium text-muted hover:text-ink'
          }
        >
          Blocked leaks &amp; report
        </button>
      </div>

      {authRequired && (
        <section className="rounded-[12px] border border-line bg-l-raised p-6">
          <h2 className="text-[1rem] font-medium text-ink">Sign in to manage Leak guard</h2>
          <p className="mt-1.5 text-sm text-muted">
            Sign in to sync your guarded projects and inspect zero-plaintext blocked leak reports.
            Your HMAC-SHA-256 index always stays on your device.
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

      {localIndexInfo && (
        <div
          role="status"
          className="rounded-[12px] border border-line-strong bg-l-raised px-4 py-3 text-sm text-muted"
        >
          {localIndexInfo}
        </div>
      )}

      {/* Free cap banner (desktop both tabs + mobile setup tab; mobile events puts it below cards) */}
      {plan === 'free' && (
        <section
          className={`${
            tab === 'events' ? 'hidden sm:flex' : 'flex'
          } flex-col gap-4 rounded-[12px] border border-signal/35 bg-signal/10 p-5 sm:flex-row sm:items-center sm:justify-between`}
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-signal-ink">
              {guardedCount} of 1 project guarded on Free
              {activeProject ? ` (${activeProject.productSlug})` : ''}
            </p>
            <p className="mt-1 text-xs text-muted">
              Upgrade to Pro ($8/mo) to enable leak guard across unlimited projects and CI
              repositories.
            </p>
          </div>
          <Link
            prefetch
            href="/billing"
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] bg-signal px-4 text-sm font-semibold whitespace-nowrap text-canvas no-underline hover:brightness-110"
          >
            Upgrade to Pro
          </Link>
        </section>
      )}

      {tab === 'setup' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.85fr)]">
          {/* Left column: Install card + project sync */}
          <div className="space-y-5">
            <section className="rounded-[12px] border border-line bg-l-raised p-5 sm:p-6">
              <h2 className="text-[1rem] font-semibold text-ink">
                Install pre-commit, Claude Code, and Codex hooks
              </h2>
              <p className="mt-2 text-sm text-muted">
                The keyed-hash index never leaves your laptop. Pattern scanners guess; this index
                checks exact SHA-256 HMAC matches with zero false positives.
              </p>

              <div className="mt-4 overflow-x-auto rounded-[10px] border border-line bg-l-bg p-4 font-mono text-xs leading-relaxed">
                <p className="text-sealed-ink">$ {installCmd}</p>
                <p className="mt-1 text-muted">
                  Index path: ~/.config/secrelyte/guard-hashes.json (device only)
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" onClick={handleCopyInstall} className={FIELD_INK}>
                  {copiedCmd ? 'Copied command' : 'Copy install command'}
                </button>
                <button type="button" onClick={handleVerifyHook} className={FIELD_QUIET}>
                  Verify hook status
                </button>
              </div>

              {verifiedMsg && (
                <p className="mt-3 text-xs text-muted" role="status">
                  {verifiedMsg}
                </p>
              )}
            </section>

            {!authRequired && (
              <section className="rounded-[12px] border border-line bg-l-raised p-5 sm:p-6">
                <h2 className="text-[1rem] font-semibold text-ink">Register or sync a project</h2>
                <p className="mt-1 text-sm text-muted">
                  Record which project has hooks active and how many vault keys are in its local
                  hash index. Only metadata is stored.
                </p>

                <form
                  onSubmit={handleSyncProject}
                  className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
                >
                  <div>
                    <label htmlFor="guard-project-slug" className={LABEL_CLASS}>
                      Project slug
                    </label>
                    <input
                      id="guard-project-slug"
                      type="text"
                      value={projectSlug}
                      onChange={(e) => setProjectSlug(e.target.value)}
                      placeholder="acme-api"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="guard-keys-count" className={LABEL_CLASS}>
                      Keys indexed locally
                    </label>
                    <input
                      id="guard-keys-count"
                      type="number"
                      min={0}
                      max={50000}
                      value={keysCount}
                      onChange={(e) => setKeysCount(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={syncing || loading}
                      className={`${PRIMARY_BUTTON} sm:w-auto sm:px-5`}
                    >
                      {syncing
                        ? 'Syncing...'
                        : atFreeCap
                          ? 'Update guarded project'
                          : 'Sync guarded project'}
                    </button>
                  </div>
                </form>
              </section>
            )}
          </div>

          {/* Right column: Guarded project status + Honest limit */}
          <div className="space-y-5">
            <section className="rounded-[12px] border border-line bg-l-raised p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  Guarded project: {activeProject ? activeProject.productSlug : 'none yet'}
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sealed/35 bg-sealed/10 px-2.5 py-0.5 text-xs font-medium text-sealed-ink">
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-sealed" />
                  {activeProject ? `${activeProject.keysIndexed} keys indexed` : '0 keys indexed'}
                </span>
              </div>
              <dl className="mt-4 space-y-2 text-sm text-muted">
                <div className="flex items-center justify-between gap-2">
                  <dt>Git pre-commit</dt>
                  <dd className="font-mono text-xs text-ink">
                    {activeProject?.gitHookActive ? 'active' : 'not synced'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt>Claude Code tool hook</dt>
                  <dd className="font-mono text-xs text-ink">
                    {activeProject?.claudeHookActive ? 'active' : 'not synced'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt>Codex tool hook</dt>
                  <dd className="font-mono text-xs text-ink">
                    {activeProject?.codexHookActive ? 'active' : 'not synced'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt>Clipboard watcher</dt>
                  <dd className="font-mono text-xs text-muted">opt-in only</dd>
                </div>
              </dl>
            </section>

            <section className="rounded-[12px] border border-line bg-l-raised p-5 sm:p-6">
              <h2 className="text-sm font-semibold text-ink">Honest limit</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Leak guard checks secrets stored in your vault only. Keep gitleaks or similar
                scanners running for keys outside Secrelyte.
              </p>
            </section>
          </div>
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {/* Compact mobile summary banner matching Figma 81:793 */}
          <section className="rounded-[12px] border border-sealed/35 bg-sealed/10 p-4 sm:hidden">
            <p className="font-display text-lg font-semibold text-sealed-ink">
              {state?.blockedThisMonth ?? 0} leaks blocked this month
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Checked against your local keyed-hash index. Zero plaintext secrets logged.
            </p>
          </section>

          {/* 3 KPI cards matching Figma 81:648 (desktop/tablet) */}
          <div className="hidden grid-cols-3 gap-4 sm:grid">
            <div className="rounded-[12px] border border-line bg-l-raised p-5">
              <p className="text-xs text-muted">Leaks blocked ({currentMonthLabel()})</p>
              <p className="mt-2 font-display text-3xl font-semibold text-sealed-ink">
                {state?.blockedThisMonth ?? 0}
              </p>
              <p className="mt-1.5 text-xs text-muted">
                {state?.gitBlockedThisMonth ?? 0} git commits, {state?.agentBlockedThisMonth ?? 0}{' '}
                agent tool output
              </p>
            </div>
            <div className="rounded-[12px] border border-line bg-l-raised p-5">
              <p className="text-xs text-muted">Plaintext values logged</p>
              <p className="mt-2 font-display text-3xl font-semibold text-ink">0</p>
              <p className="mt-1.5 text-xs text-muted">Key name and SHA-256 match ID only</p>
            </div>
            <div className="rounded-[12px] border border-line bg-l-raised p-5">
              <p className="text-xs text-muted">Index verification</p>
              <p className="mt-2 font-display text-3xl font-semibold text-signal-ink">100% local</p>
              <p className="mt-1.5 text-xs text-muted">
                {state?.totalKeysIndexed ?? 0} vault keys indexed on device
              </p>
            </div>
          </div>

          {/* Events table / mobile cards */}
          {!state || state.events.length === 0 ? (
            <section className="rounded-[12px] border border-line bg-l-raised p-6 text-center">
              <p className="text-sm font-medium text-ink">No blocked leaks recorded yet</p>
              <p className="mt-1.5 text-sm text-muted">
                When your git pre-commit or agent hooks intercept a vault secret, events appear here
                with key name and match hash prefix only.
              </p>
            </section>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-[12px] border border-line bg-l-raised md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-l-raised-2 text-xs text-muted">
                      <th className="px-5 py-3 font-medium">Source surface</th>
                      <th className="px-5 py-3 font-medium">Matched vault key</th>
                      <th className="px-5 py-3 font-medium">Project</th>
                      <th className="px-5 py-3 font-medium">Detected at (UTC)</th>
                      <th className="px-5 py-3 font-medium">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {state.events.map((ev) => (
                      <tr key={ev.id}>
                        <td className="px-5 py-3.5 text-ink">{ev.sourceSurface}</td>
                        <td className="px-5 py-3.5 font-mono text-xs text-muted">
                          {ev.matchedKeyName}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-muted">
                          {ev.projectSlug}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap text-muted">
                          {formatUtc(ev.detectedAt)}
                        </td>
                        <td className="px-5 py-3.5">
                          <ActionPill action={ev.actionTaken} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {state.events.map((ev) => (
                  <article
                    key={ev.id}
                    className="rounded-[12px] border border-line bg-l-raised p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-mono text-sm font-medium text-ink">{ev.matchedKeyName}</p>
                      <ActionPill action={ev.actionTaken} />
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      {ev.sourceSurface} · {ev.projectSlug} ·{' '}
                      <span className="whitespace-nowrap">{formatUtcShort(ev.detectedAt)}</span>
                    </p>
                  </article>
                ))}
              </div>
            </>
          )}

          {/* Mobile Free cap card below event cards matching Figma 81:793 */}
          {plan === 'free' && (
            <section className="space-y-3 rounded-[12px] border border-signal/35 bg-signal/10 p-4 sm:hidden">
              <p className="text-xs leading-relaxed text-muted">
                Free allows 1 guarded project. Upgrade to Pro for all projects.
              </p>
              <Link
                prefetch
                href="/billing"
                className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-signal px-4 text-sm font-semibold text-canvas no-underline hover:brightness-110"
              >
                Upgrade to Pro ($8/mo)
              </Link>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
