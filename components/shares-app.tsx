'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { AAD, openString } from '@/services/crypto';
import { buildShare, SHARE_MAX_VIEWS, type ShareItem } from '@/services/sharing';
import {
  bytesFromWire,
  bytesToEnvelope,
  getVaultKey,
  isUnlocked,
  openSecretValue,
  subscribeUnlocked,
  withProductDek,
} from '@/services/vault';
import { createBrowserSupabase } from '@/lib/supabase/browser';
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

type ShareRow = {
  id: string;
  recipientCiphertext: string;
  itemCount: number;
  expiresAt: string;
  maxViews: number;
  viewCount: number;
  revokedAt: string | null;
  lockedAt: string | null;
  createdAt: string;
};

type ProductRow = {
  id: string;
  name: string;
  wrapped_dek: unknown;
  environment: string;
};

type SecretRow = {
  id: string;
  product_id: string;
  key_name: string;
  ciphertext: unknown;
  nonce: unknown;
  version: number;
};

type SharesLoadState =
  | { kind: 'loading' }
  | { kind: 'unauthenticated' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; shares: ShareRow[] };

type ShareStatusKind = 'active' | 'revoked' | 'locked' | 'expired' | 'used_up';

const EXPIRY_OPTIONS = [
  { hours: 1, label: '1 hour' },
  { hours: 24, label: '24 hours' },
  { hours: 72, label: '3 days' },
  { hours: 168, label: '7 days' },
] as const;

function classifyShare(
  share: ShareRow,
  nowMs: number,
): {
  kind: ShareStatusKind;
  label: string;
} {
  if (share.revokedAt) {
    return { kind: 'revoked', label: `Revoked ${formatRelativePast(share.revokedAt, nowMs)}` };
  }
  if (share.lockedAt) {
    return { kind: 'locked', label: 'Locked (5 strikes)' };
  }
  if (share.viewCount >= share.maxViews) {
    return { kind: 'used_up', label: 'Used up' };
  }
  const expMs = Date.parse(share.expiresAt);
  if (Number.isFinite(expMs) && expMs <= nowMs) {
    return { kind: 'expired', label: `Expired ${formatRelativePast(share.expiresAt, nowMs)}` };
  }
  return { kind: 'active', label: `Active (${formatRemaining(share.expiresAt, nowMs)})` };
}

function formatRemaining(iso: string, nowMs: number): string {
  const diffMin = Math.max(1, Math.round((Date.parse(iso) - nowMs) / 60_000));
  if (diffMin < 60) return `${diffMin}m left`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 48) return `${diffHours}h left`;
  return `${Math.round(diffHours / 24)}d left`;
}

function formatRelativePast(iso: string, nowMs: number): string {
  const diffMin = Math.max(1, Math.round((nowMs - Date.parse(iso)) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 48) return `${diffHours}h ago`;
  return `${Math.round(diffHours / 24)}d ago`;
}

function formatUtcShort(iso: string): string {
  return `${iso.replace('T', ' ').slice(0, 16)} UTC`;
}

async function decryptRecipient(share: ShareRow): Promise<string | null> {
  if (!isUnlocked()) return null;
  try {
    const vk = getVaultKey();
    const bytes = bytesFromWire(share.recipientCiphertext);
    const aad = AAD.shareRecipient(share.id);
    const env = await bytesToEnvelope(bytes, aad);
    return await openString(vk, env, aad);
  } catch {
    return null;
  }
}

export function SharesApp() {
  const ids = useId();
  const [state, setState] = useState<SharesLoadState>({ kind: 'loading' });
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [recipients, setRecipients] = useState<Record<string, string>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Create drawer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [vaultCatalogLoading, setVaultCatalogLoading] = useState(false);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [secrets, setSecrets] = useState<SecretRow[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedSecretIds, setSelectedSecretIds] = useState<string[]>([]);
  const [recipientInput, setRecipientInput] = useState('');
  const [expiresInHours, setExpiresInHours] = useState<number>(24);
  const [maxViews, setMaxViews] = useState<number>(3);
  const [passphrase, setPassphrase] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Two-step revoke state
  const [revokeTarget, setRevokeTarget] = useState<ShareRow | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const fetchShares = useCallback(async (): Promise<SharesLoadState> => {
    try {
      const res = await fetch('/api/shares', { method: 'GET', cache: 'no-store' });
      if (res.status === 401) return { kind: 'unauthenticated' };
      if (!res.ok) {
        return { kind: 'error', message: 'Could not load share links right now.' };
      }
      const data = (await res.json()) as { shares?: ShareRow[] };
      return { kind: 'ready', shares: Array.isArray(data.shares) ? data.shares : [] };
    } catch {
      return { kind: 'error', message: 'Could not reach Secrelyte to load your share links.' };
    }
  }, []);

  useEffect(() => {
    let active = true;
    const syncUnlocked = () => {
      if (active) setVaultUnlocked(isUnlocked());
    };
    syncUnlocked();
    const unsub = subscribeUnlocked(syncUnlocked);
    void fetchShares().then((next) => {
      if (active) {
        setState(next);
        setNowMs(Date.now());
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [fetchShares]);

  useEffect(() => {
    if (state.kind !== 'ready' || !vaultUnlocked || state.shares.length === 0) return;
    let active = true;
    void Promise.all(
      state.shares.map(async (share) => {
        const email = await decryptRecipient(share);
        return [share.id, email] as const;
      }),
    ).then((pairs) => {
      if (!active) return;
      const next: Record<string, string> = {};
      for (const [id, email] of pairs) {
        if (email) next[id] = email;
      }
      setRecipients(next);
    });
    return () => {
      active = false;
    };
  }, [state, vaultUnlocked]);

  const loadVaultCatalog = useCallback(async () => {
    setVaultCatalogLoading(true);
    setCreateError(null);
    try {
      const supabase = createBrowserSupabase();
      const [prodRes, secRes] = await Promise.all([
        supabase
          .from('products')
          .select('id,name,wrapped_dek,environment')
          .order('created_at', { ascending: true }),
        supabase
          .from('secrets')
          .select('id,product_id,key_name,ciphertext,nonce,version')
          .order('key_name', { ascending: true }),
      ]);
      if (prodRes.error || secRes.error) {
        setCreateError('Could not load vault secrets for sharing.');
        return;
      }
      const prodRows = (prodRes.data ?? []) as ProductRow[];
      const secRows = (secRes.data ?? []) as SecretRow[];
      setProducts(prodRows);
      setSecrets(secRows);
      if (prodRows.length > 0) {
        setSelectedProductId((prev) =>
          prodRows.some((p) => p.id === prev) ? prev : prodRows[0].id,
        );
      }
    } catch {
      setCreateError('Could not load vault secrets for sharing.');
    } finally {
      setVaultCatalogLoading(false);
    }
  }, []);

  const productSecrets = useMemo(
    () => secrets.filter((s) => s.product_id === selectedProductId),
    [secrets, selectedProductId],
  );

  function openComposer() {
    setComposerOpen(true);
    setCreateError(null);
    setCreatedUrl(null);
    setCopiedUrl(false);
    setSelectedSecretIds([]);
    if (vaultUnlocked) {
      void loadVaultCatalog();
    }
  }

  function toggleSecretSelection(secretId: string) {
    setSelectedSecretIds((prev) =>
      prev.includes(secretId) ? prev.filter((id) => id !== secretId) : [...prev, secretId],
    );
  }

  async function handleCreateShare(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreatedUrl(null);
    setCopiedUrl(false);

    if (!isUnlocked()) {
      setCreateError('Unlock your vault first so keys are available in local memory.');
      return;
    }
    const product = products.find((p) => p.id === selectedProductId);
    if (!product) {
      setCreateError('Choose a product first.');
      return;
    }
    const chosen = productSecrets.filter((s) => selectedSecretIds.includes(s.id));
    if (chosen.length === 0) {
      setCreateError('Select at least one secret to seal into this link.');
      return;
    }
    const trimmedEmail = recipientInput.trim();
    if (!trimmedEmail.includes('@')) {
      setCreateError('Enter a valid recipient email address.');
      return;
    }

    setCreating(true);
    try {
      const items: ShareItem[] = await withProductDek(
        product.id,
        bytesFromWire(product.wrapped_dek),
        async (dek) => {
          const out: ShareItem[] = [];
          for (const sec of chosen) {
            const value = await openSecretValue({
              dek,
              productId: product.id,
              secretId: sec.id,
              version: sec.version,
              ciphertext: bytesFromWire(sec.ciphertext),
              nonce: bytesFromWire(sec.nonce),
            });
            out.push({ keyName: sec.key_name, value });
          }
          return out;
        },
      );

      const built = await buildShare({
        items,
        secretIds: chosen.map((s) => s.id),
        recipientEmail: trimmedEmail,
        ownerVaultKey: getVaultKey(),
        expiresInHours,
        maxViews,
        passphrase: passphrase.trim() || undefined,
      });

      const res = await fetch('/api/shares', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(built.request),
      });

      if (res.status === 401) {
        setState({ kind: 'unauthenticated' });
        return;
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setCreateError(
          body.error === 'SHARE_QUOTA'
            ? 'Hourly share limit reached. Try again later.'
            : 'Could not create the share link right now.',
        );
        return;
      }

      const shareUrl = built.url(window.location.origin);
      setCreatedUrl(shareUrl);
      setRecipientInput('');
      setPassphrase('');
      setSelectedSecretIds([]);

      const refreshed = await fetchShares();
      setState(refreshed);
      setNowMs(Date.now());
    } catch {
      setCreateError('Could not seal or save this share link.');
    } finally {
      setCreating(false);
    }
  }

  async function copyCreatedUrl() {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      setCopiedUrl(true);
    } catch {
      setCopiedUrl(false);
    }
  }

  async function confirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    setRevokeError(null);
    try {
      const res = await fetch(`/api/shares/${encodeURIComponent(revokeTarget.id)}/revoke`, {
        method: 'POST',
        cache: 'no-store',
      });
      if (res.status === 401) {
        setState({ kind: 'unauthenticated' });
        return;
      }
      if (!res.ok) {
        setRevokeError('Could not revoke this link. Try again.');
        return;
      }
      const revokedIso = new Date().toISOString();
      setState((prev) =>
        prev.kind === 'ready'
          ? {
              kind: 'ready',
              shares: prev.shares.map((s) =>
                s.id === revokeTarget.id ? { ...s, revokedAt: revokedIso } : s,
              ),
            }
          : prev,
      );
      setNowMs(Date.now());
      setRevokeTarget(null);
    } catch {
      setRevokeError('Could not reach Secrelyte to revoke this link.');
    } finally {
      setRevoking(false);
    }
  }

  function reloadNow() {
    setState({ kind: 'loading' });
    void fetchShares().then((next) => {
      setState(next);
      setNowMs(Date.now());
    });
  }

  return (
    <div className="app-field flex min-h-full flex-1 flex-col">
      <SiteHeader variant="app" current="shares" />
      <main
        id="content"
        className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        {state.kind === 'loading' ? (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
                Share links
              </h1>
              <p className="mt-1 text-sm text-muted">
                Expiring, view-limited links verified by recipient email code.
              </p>
            </div>
            <Card className="bg-l-raised">
              <CardBody className="space-y-4">
                <div className="h-5 w-40 animate-pulse rounded bg-l-raised-2" />
                <div className="h-10 w-full animate-pulse rounded bg-l-raised-2" />
                <div className="h-10 w-full animate-pulse rounded bg-l-raised-2" />
              </CardBody>
              <CardFactBand tone="neutral">Link key stays in the URL fragment (#k=)</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'unauthenticated' ? (
          <div className="mx-auto max-w-[30rem] py-8">
            <Card className="bg-l-raised">
              <CardBody className="space-y-5">
                <div>
                  <p className="font-jmono text-xs text-signal-ink">Owner session required</p>
                  <h1 className="mt-2 font-display text-[1.5rem] font-semibold tracking-[-0.02em] text-ink">
                    Share links
                  </h1>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Sign in to create expiring, view-limited share links or revoke active links.
                    Decryption keys stay in the URL fragment and never reach the server.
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
              <CardFactBand>Recipient email code + browser-side XChaCha20-Poly1305</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'error' ? (
          <div className="mx-auto max-w-[34rem] space-y-5 py-8">
            <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
              Share links
            </h1>
            <InlineAlert>{state.message}</InlineAlert>
            <button type="button" onClick={reloadNow} className={QUIET_BUTTON}>
              Retry
            </button>
          </div>
        ) : (
          <div className="space-y-5 sm:space-y-6">
            <header className="flex flex-col justify-between gap-3 sm:gap-4 md:flex-row md:items-center">
              <div>
                <h1 className="font-display text-[1.5rem] font-semibold tracking-[-0.025em] text-ink sm:text-[2rem]">
                  Share links
                </h1>
                <p className="mt-1 text-[13px] text-muted sm:text-sm">
                  Expiring, view-limited links verified by recipient email code.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className="pill h-auto gap-2 px-3 py-1.5 font-jmono text-xs"
                  data-tone={vaultUnlocked ? 'sealed' : undefined}
                >
                  <StateDot tone={vaultUnlocked ? 'sealed' : 'attention'} />
                  {vaultUnlocked ? 'Unlocked in RAM' : 'Vault locked'}
                </span>
                <button
                  type="button"
                  onClick={() => (composerOpen ? setComposerOpen(false) : openComposer())}
                  className={`${SMALL_INK} h-9 px-4 whitespace-nowrap`}
                >
                  {composerOpen ? 'Close composer' : 'New share link'}
                </button>
              </div>
            </header>

            {composerOpen ? (
              <Card className="min-w-0 overflow-hidden bg-l-raised">
                <CardBody className="min-w-0 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[16px] font-semibold text-ink">Create a share link</h2>
                      <p className="mt-1 text-sm text-muted">
                        Selected values are decrypted in your browser and resealed under a fresh
                        one-time link key.
                      </p>
                    </div>
                  </div>

                  {!vaultUnlocked ? (
                    <div
                      className="notice flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
                      data-tone="attention"
                    >
                      <p className="text-sm text-ink">
                        Your vault keys are not in memory. Unlock your vault before sealing a new
                        share link.
                      </p>
                      <Link
                        prefetch
                        href="/vault"
                        className={`${SMALL_INK} shrink-0 whitespace-nowrap no-underline`}
                      >
                        Unlock vault first
                      </Link>
                    </div>
                  ) : createdUrl ? (
                    <div className="space-y-4">
                      <div className="notice space-y-2 px-4 py-3.5" data-tone="sealed">
                        <p className="text-sm font-medium text-sealed-ink">
                          Share link sealed and ready
                        </p>
                        <p className="text-xs leading-5 text-muted">
                          Copy this URL now. The #k= key exists only in your browser and cannot be
                          recovered after you close this panel.
                        </p>
                      </div>
                      <div className="min-w-0 overflow-hidden rounded-[8px] border border-line bg-inset px-4 py-3 font-jmono text-xs break-all text-ink">
                        {createdUrl}
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          onClick={() => void copyCreatedUrl()}
                          className={`${SMALL_INK} whitespace-nowrap`}
                        >
                          {copiedUrl ? 'Copied link' : 'Copy link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCreatedUrl(null);
                            setCopiedUrl(false);
                          }}
                          className={`${SMALL_QUIET} whitespace-nowrap`}
                        >
                          Create another
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleCreateShare(e)} className="space-y-4">
                      {createError ? <InlineAlert>{createError}</InlineAlert> : null}

                      {vaultCatalogLoading ? (
                        <div className="h-24 animate-pulse rounded-[8px] bg-l-raised-2" />
                      ) : products.length === 0 ? (
                        <p className="text-sm text-muted">
                          Add a product and secret in your{' '}
                          <Link prefetch href="/vault" className="text-signal-ink underline">
                            vault
                          </Link>{' '}
                          before creating a share link.
                        </p>
                      ) : (
                        <>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <label
                                htmlFor={`${ids}-product`}
                                className="block text-xs font-medium text-muted"
                              >
                                Product
                              </label>
                              <select
                                id={`${ids}-product`}
                                value={selectedProductId}
                                onChange={(e) => {
                                  setSelectedProductId(e.target.value);
                                  setSelectedSecretIds([]);
                                }}
                                className="h-10 w-full rounded-[8px] border border-line-strong bg-inset px-3 text-sm text-ink"
                              >
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} ({p.environment})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="space-y-1.5">
                              <label
                                htmlFor={`${ids}-recipient`}
                                className="block text-xs font-medium text-muted"
                              >
                                Recipient email
                              </label>
                              <input
                                id={`${ids}-recipient`}
                                type="email"
                                required
                                placeholder="dana@agency.com"
                                value={recipientInput}
                                onChange={(e) => setRecipientInput(e.target.value)}
                                className="h-10 w-full rounded-[8px] border border-line-strong bg-inset px-3 text-sm text-ink placeholder:text-faint"
                              />
                            </div>
                          </div>

                          <fieldset className="space-y-2">
                            <legend className="text-xs font-medium text-muted">
                              Secrets to include
                            </legend>
                            {productSecrets.length === 0 ? (
                              <p className="text-xs text-faint">
                                No secrets stored under this product yet.
                              </p>
                            ) : (
                              <div className="grid gap-2 sm:grid-cols-2">
                                {productSecrets.map((sec) => {
                                  const checked = selectedSecretIds.includes(sec.id);
                                  return (
                                    <label
                                      key={sec.id}
                                      className={`flex cursor-pointer items-center gap-2.5 rounded-[8px] border px-3 py-2 text-xs transition-colors ${
                                        checked
                                          ? 'border-l-signal-line bg-l-raised-2 text-ink'
                                          : 'border-line bg-inset text-muted hover:border-line-strong'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleSecretSelection(sec.id)}
                                        className="h-4 w-4 accent-signal"
                                      />
                                      <span className="truncate font-jmono">{sec.key_name}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                          </fieldset>

                          <div className="grid gap-4 sm:grid-cols-3">
                            <div className="space-y-1.5">
                              <label
                                htmlFor={`${ids}-expiry`}
                                className="block text-xs font-medium text-muted"
                              >
                                Expires in
                              </label>
                              <select
                                id={`${ids}-expiry`}
                                value={expiresInHours}
                                onChange={(e) => setExpiresInHours(Number(e.target.value))}
                                className="h-10 w-full rounded-[8px] border border-line-strong bg-inset px-3 text-sm text-ink"
                              >
                                {EXPIRY_OPTIONS.map((opt) => (
                                  <option key={opt.hours} value={opt.hours}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="space-y-1.5">
                              <label
                                htmlFor={`${ids}-views`}
                                className="block text-xs font-medium text-muted"
                              >
                                Max views (1 to {SHARE_MAX_VIEWS})
                              </label>
                              <input
                                id={`${ids}-views`}
                                type="number"
                                min={1}
                                max={SHARE_MAX_VIEWS}
                                value={maxViews}
                                onChange={(e) =>
                                  setMaxViews(
                                    Math.min(
                                      SHARE_MAX_VIEWS,
                                      Math.max(1, Number(e.target.value) || 1),
                                    ),
                                  )
                                }
                                className="h-10 w-full rounded-[8px] border border-line-strong bg-inset px-3 text-sm text-ink"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label
                                htmlFor={`${ids}-passphrase`}
                                className="block text-xs font-medium text-muted"
                              >
                                Optional passphrase
                              </label>
                              <input
                                id={`${ids}-passphrase`}
                                type="password"
                                autoComplete="new-password"
                                placeholder="Sent out of band"
                                value={passphrase}
                                onChange={(e) => setPassphrase(e.target.value)}
                                className="h-10 w-full rounded-[8px] border border-line-strong bg-inset px-3 text-sm text-ink placeholder:text-faint"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                            <button
                              type="button"
                              onClick={() => setComposerOpen(false)}
                              className={`${SMALL_QUIET} h-9 px-4 whitespace-nowrap`}
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={creating || selectedSecretIds.length === 0}
                              className={`${PRIMARY_BUTTON} h-9 w-auto px-4 whitespace-nowrap`}
                            >
                              {creating ? <BusyDot /> : null}
                              Seal share link
                            </button>
                          </div>
                        </>
                      )}
                    </form>
                  )}
                </CardBody>
              </Card>
            ) : null}

            <div
              className={`grid gap-5 ${
                revokeTarget ? 'lg:grid-cols-[minmax(0,1fr)_340px]' : 'grid-cols-1'
              }`}
            >
              <div className="min-w-0">
                {state.shares.length === 0 ? (
                  <Card className="bg-l-raised">
                    <CardBody className="space-y-3">
                      <p className="text-[15px] font-medium text-ink">No share links created yet</p>
                      <p className="text-sm leading-6 text-muted">
                        Create an expiring, view-limited link to send credentials without pasting
                        plaintext into email or chat.
                      </p>
                    </CardBody>
                    <CardFactBand>
                      Recipient proves inbox ownership with a 6-digit code before decryption
                    </CardFactBand>
                  </Card>
                ) : (
                  <>
                    <div className="hidden overflow-hidden rounded-[12px] border border-line bg-l-raised md:block">
                      <table className="w-full border-collapse text-left text-[13px]">
                        <thead className="border-b border-line bg-l-raised-2 text-[12px] font-medium text-muted">
                          <tr>
                            <th scope="col" className="px-4 py-3">
                              Share
                            </th>
                            <th scope="col" className="px-4 py-3">
                              Recipient
                            </th>
                            <th scope="col" className="px-4 py-3">
                              Status
                            </th>
                            <th scope="col" className="px-4 py-3">
                              Views
                            </th>
                            <th scope="col" className="px-4 py-3 text-right">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {state.shares.map((share) => {
                            const status = classifyShare(share, nowMs);
                            const isTargeted = revokeTarget?.id === share.id;
                            const recipientText =
                              recipients[share.id] ??
                              (vaultUnlocked ? 'Sealed recipient' : 'Unlock vault to view');
                            return (
                              <tr
                                key={share.id}
                                className={`border-b border-line transition-colors last:border-b-0 ${
                                  isTargeted ? 'bg-l-raised-2' : ''
                                }`}
                              >
                                <td
                                  className={`px-4 py-3.5 ${
                                    isTargeted ? 'border-l-2 border-l-exposed' : ''
                                  }`}
                                >
                                  <p className="font-jmono text-[12.5px] font-medium text-ink">
                                    {share.itemCount} {share.itemCount === 1 ? 'secret' : 'secrets'}
                                  </p>
                                  <p className="mt-0.5 font-jmono text-[11px] whitespace-nowrap text-faint">
                                    {formatUtcShort(share.createdAt)}
                                  </p>
                                </td>
                                <td className="px-4 py-3.5 font-jmono text-[12px] text-muted">
                                  {recipientText}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span className="inline-flex items-center gap-2 text-xs whitespace-nowrap">
                                    <StateDot
                                      tone={
                                        status.kind === 'active'
                                          ? 'sealed'
                                          : status.kind === 'revoked' || status.kind === 'locked'
                                            ? 'error'
                                            : undefined
                                      }
                                    />
                                    <span
                                      className={
                                        status.kind === 'active'
                                          ? 'text-sealed-ink'
                                          : status.kind === 'revoked' || status.kind === 'locked'
                                            ? 'text-exposed-ink'
                                            : 'text-muted'
                                      }
                                    >
                                      {status.label}
                                    </span>
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 font-jmono text-[12px] whitespace-nowrap text-muted tabular-nums">
                                  {share.viewCount} of {share.maxViews}
                                </td>
                                <td className="px-4 py-3.5 text-right">
                                  {status.kind === 'active' ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRevokeError(null);
                                        setRevokeTarget(share);
                                      }}
                                      className="inline-flex h-8 items-center justify-center rounded-[8px] border border-l-exposed-border bg-inset px-3 text-xs font-medium whitespace-nowrap text-exposed-ink transition-colors hover:bg-l-raised-2"
                                    >
                                      Revoke
                                    </button>
                                  ) : (
                                    <Link
                                      prefetch
                                      href="/audit"
                                      className={`${SMALL_QUIET} whitespace-nowrap no-underline`}
                                    >
                                      View audit
                                    </Link>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <ul className="space-y-3 md:hidden">
                      {state.shares.map((share) => {
                        const status = classifyShare(share, nowMs);
                        const isTargeted = revokeTarget?.id === share.id;
                        const recipientText =
                          recipients[share.id] ??
                          (vaultUnlocked ? 'Sealed recipient' : 'Unlock vault to view');
                        return (
                          <li
                            key={share.id}
                            className={`min-w-0 overflow-hidden rounded-[12px] border p-4 ${
                              isTargeted
                                ? 'border-l-exposed-border bg-l-raised-2'
                                : 'border-line bg-l-raised'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-jmono text-sm font-medium text-ink">
                                  {share.itemCount} {share.itemCount === 1 ? 'secret' : 'secrets'}
                                </p>
                                <p className="mt-1 truncate font-jmono text-xs text-muted">
                                  {recipientText}
                                </p>
                                <p className="mt-0.5 font-jmono text-[11px] whitespace-nowrap text-faint">
                                  {formatUtcShort(share.createdAt)}
                                </p>
                              </div>
                              <span className="font-jmono text-xs whitespace-nowrap text-muted tabular-nums">
                                {share.viewCount} of {share.maxViews}
                              </span>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                              <span className="inline-flex items-center gap-2 text-xs whitespace-nowrap">
                                <StateDot
                                  tone={
                                    status.kind === 'active'
                                      ? 'sealed'
                                      : status.kind === 'revoked' || status.kind === 'locked'
                                        ? 'error'
                                        : undefined
                                  }
                                />
                                <span
                                  className={
                                    status.kind === 'active'
                                      ? 'text-sealed-ink'
                                      : status.kind === 'revoked' || status.kind === 'locked'
                                        ? 'text-exposed-ink'
                                        : 'text-muted'
                                  }
                                >
                                  {status.label}
                                </span>
                              </span>
                              {status.kind === 'active' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRevokeError(null);
                                    setRevokeTarget(share);
                                  }}
                                  className="inline-flex h-8 items-center justify-center rounded-[8px] border border-l-exposed-border bg-inset px-3 text-xs font-medium whitespace-nowrap text-exposed-ink"
                                >
                                  Revoke
                                </button>
                              ) : (
                                <Link
                                  prefetch
                                  href="/audit"
                                  className={`${SMALL_QUIET} whitespace-nowrap no-underline`}
                                >
                                  View audit
                                </Link>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
              </div>

              {revokeTarget ? (
                <aside
                  aria-label="Revoke active link"
                  className="min-w-0 self-start rounded-[12px] border border-line bg-l-raised p-5"
                >
                  <h2 className="text-[15px] font-semibold text-ink">Revoke active link</h2>
                  <p className="mt-2 text-xs leading-5 text-muted">
                    Stop future opens for{' '}
                    {recipients[revokeTarget.id] ? (
                      <span className="font-jmono text-ink">{recipients[revokeTarget.id]}</span>
                    ) : (
                      <span>
                        this recipient ({revokeTarget.itemCount}{' '}
                        {revokeTarget.itemCount === 1 ? 'secret' : 'secrets'}, created{' '}
                        <span className="font-jmono text-ink">
                          {formatUtcShort(revokeTarget.createdAt)}
                        </span>
                        )
                      </span>
                    )}
                    . Active sessions terminate immediately.
                  </p>
                  <div className="mt-4 rounded-[8px] border border-line bg-inset p-3 text-xs leading-5 text-muted">
                    Future opens stop immediately. Anyone who already viewed the key may have saved
                    it; rotate the key at the provider.
                  </div>
                  {revokeError ? (
                    <div className="mt-3">
                      <InlineAlert>{revokeError}</InlineAlert>
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={revoking}
                      onClick={() => setRevokeTarget(null)}
                      className={`${SMALL_QUIET} whitespace-nowrap`}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={revoking}
                      onClick={() => void confirmRevoke()}
                      className="inline-flex h-8 items-center justify-center gap-2 rounded-[8px] border border-l-exposed-border bg-l-raised-2 px-3.5 text-[13px] font-medium whitespace-nowrap text-exposed-ink transition-colors hover:bg-inset disabled:opacity-50"
                    >
                      {revoking ? <BusyDot /> : null}
                      Revoke now
                    </button>
                  </div>
                </aside>
              ) : null}
            </div>
          </div>
        )}
      </main>
      <AppFooter />
    </div>
  );
}
