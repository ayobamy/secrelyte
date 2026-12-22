'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useState } from 'react';
import {
  AAD,
  derivePublicKey,
  normalizeEmail,
  openFromSealedBox,
  openString,
  sealString,
  toB64url,
  utf8String,
  zeroize,
} from '@/services/crypto';
import { generateShareToken, hashShareToken, shareTokenToPath } from '@/services/sharing';
import {
  bytesFromWire,
  bytesToEnvelope,
  envelopeToBytes,
  getSecretKey,
  getVaultKey,
  isUnlocked,
  sealSecretValue,
  secretInsertRow,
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

type SecretRequestRow = {
  id: string;
  productId: string;
  productName: string;
  productEnvironment: string;
  keyName: string;
  clientCiphertext: string;
  sealedValue: string | null;
  expiresAt: string;
  submittedAt: string | null;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

type ProductRow = {
  id: string;
  name: string;
  wrapped_dek: unknown;
  environment: string;
};

type RequestsLoadState =
  | { kind: 'loading' }
  | { kind: 'unauthenticated' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; requests: SecretRequestRow[] };

type RequestStatusKind = 'received' | 'waiting' | 'accepted' | 'revoked' | 'expired';

const EXPIRY_OPTIONS = [
  { hours: 1, label: '1 hour' },
  { hours: 24, label: '24 hours' },
  { hours: 72, label: '3 days' },
  { hours: 168, label: '7 days' },
] as const;

function classifyRequest(
  req: SecretRequestRow,
  nowMs: number,
): {
  kind: RequestStatusKind;
  label: string;
  expiresLabel: string;
} {
  if (req.acceptedAt) {
    return { kind: 'accepted', label: 'Moved to vault', expiresLabel: 'Stored' };
  }
  if (req.revokedAt) {
    return { kind: 'revoked', label: 'Revoked', expiresLabel: formatPast(req.revokedAt, nowMs) };
  }
  if (req.submittedAt && req.sealedValue) {
    return { kind: 'received', label: 'Received', expiresLabel: 'Ready' };
  }
  const expMs = Date.parse(req.expiresAt);
  if (Number.isFinite(expMs) && expMs <= nowMs) {
    return { kind: 'expired', label: 'Expired', expiresLabel: formatPast(req.expiresAt, nowMs) };
  }
  return { kind: 'waiting', label: 'Waiting', expiresLabel: formatRemaining(req.expiresAt, nowMs) };
}

function formatRemaining(iso: string, nowMs: number): string {
  const diffMin = Math.max(1, Math.round((Date.parse(iso) - nowMs) / 60_000));
  if (diffMin < 60) return `${diffMin}m left`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 48) return `${diffHours}h left`;
  return `${Math.round(diffHours / 24)}d left`;
}

function formatPast(iso: string, nowMs: number): string {
  const diffMin = Math.max(1, Math.round((nowMs - Date.parse(iso)) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 48) return `${diffHours}h ago`;
  return `${Math.round(diffHours / 24)}d ago`;
}

async function decryptClientEmail(row: SecretRequestRow): Promise<string | null> {
  if (!isUnlocked()) return null;
  try {
    const vk = getVaultKey();
    const bytes = bytesFromWire(row.clientCiphertext);
    const aad = AAD.requestClient(row.id);
    const env = await bytesToEnvelope(bytes, aad);
    return await openString(vk, env, aad);
  } catch {
    return null;
  }
}

export function RequestsApp() {
  const ids = useId();
  const [state, setState] = useState<RequestsLoadState>({ kind: 'loading' });
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [clients, setClients] = useState<Record<string, string>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [productsLoading, setProductsLoading] = useState(false);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [productId, setProductId] = useState('');
  const [keyName, setKeyName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [expiresInHours, setExpiresInHours] = useState<number>(24);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdLink, setCreatedLink] = useState<{
    url: string;
    email: string;
    productName: string;
  } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Accept ("Move to vault") side panel state
  const [acceptTarget, setAcceptTarget] = useState<SecretRequestRow | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const fetchRequests = useCallback(async (): Promise<RequestsLoadState> => {
    try {
      const res = await fetch('/api/requests', { method: 'GET', cache: 'no-store' });
      if (res.status === 401) return { kind: 'unauthenticated' };
      if (!res.ok) {
        return { kind: 'error', message: 'Could not load request links right now.' };
      }
      const data = (await res.json()) as { requests?: SecretRequestRow[] };
      return { kind: 'ready', requests: Array.isArray(data.requests) ? data.requests : [] };
    } catch {
      return { kind: 'error', message: 'Could not reach Secrelyte to load your request links.' };
    }
  }, []);

  useEffect(() => {
    let active = true;
    const syncUnlocked = () => {
      if (active) setVaultUnlocked(isUnlocked());
    };
    syncUnlocked();
    const unsub = subscribeUnlocked(syncUnlocked);
    void fetchRequests().then((next) => {
      if (active) {
        setState(next);
        setNowMs(Date.now());
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [fetchRequests]);

  useEffect(() => {
    if (state.kind !== 'ready' || !vaultUnlocked || state.requests.length === 0) return;
    let active = true;
    void Promise.all(
      state.requests.map(async (row) => [row.id, await decryptClientEmail(row)] as const),
    ).then((pairs) => {
      if (!active) return;
      const next: Record<string, string> = {};
      for (const [id, email] of pairs) {
        if (email) next[id] = email;
      }
      setClients(next);
    });
    return () => {
      active = false;
    };
  }, [state, vaultUnlocked]);

  const loadProducts = useCallback(async () => {
    setProductsLoading(true);
    setCreateError(null);
    try {
      const supabase = createBrowserSupabase();
      const { data, error } = await supabase
        .from('products')
        .select('id,name,wrapped_dek,environment')
        .order('created_at', { ascending: true });
      if (error) {
        setCreateError('Could not load vault products.');
        return;
      }
      const rows = (data ?? []) as ProductRow[];
      setProducts(rows);
      if (rows.length > 0) {
        setProductId((prev) => (rows.some((p) => p.id === prev) ? prev : rows[0].id));
      }
    } catch {
      setCreateError('Could not load vault products.');
    } finally {
      setProductsLoading(false);
    }
  }, []);

  function openComposer(prefill?: { productId: string; keyName: string }) {
    setComposerOpen(true);
    setCreateError(null);
    setCreatedLink(null);
    setCopiedUrl(false);
    if (prefill) {
      setProductId(prefill.productId);
      setKeyName(prefill.keyName);
    }
    if (vaultUnlocked) {
      void loadProducts();
    }
  }

  async function handleCreateRequest(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreatedLink(null);
    setCopiedUrl(false);

    if (!isUnlocked()) {
      setCreateError('Unlock your vault first so your X25519 key is available in memory.');
      return;
    }
    const product = products.find((p) => p.id === productId);
    if (!product) {
      setCreateError('Select a destination product first.');
      return;
    }
    const cleanKey = keyName.trim();
    const cleanEmail = clientEmail.trim();
    if (!cleanKey) {
      setCreateError('Enter the key name you are requesting.');
      return;
    }
    if (!cleanEmail.includes('@')) {
      setCreateError('Enter a valid client email address.');
      return;
    }

    setCreating(true);
    const rawToken = await generateShareToken();
    try {
      const requestId = crypto.randomUUID();
      const publicKey = await derivePublicKey(getSecretKey());
      const publicKeyB64 = await toB64url(publicKey);
      const tokenHash = await hashShareToken(rawToken);
      const tokenSlug = await shareTokenToPath(rawToken);
      const clientEnv = await sealString(
        getVaultKey(),
        normalizeEmail(cleanEmail),
        AAD.requestClient(requestId),
      );
      const clientCt = await toB64url(await envelopeToBytes(clientEnv));

      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId,
          productId: product.id,
          tokenHash: await toB64url(tokenHash),
          keyName: cleanKey,
          clientCiphertext: clientCt,
          publicKey: publicKeyB64,
          expiresInHours,
        }),
      });

      if (res.status === 401) {
        setState({ kind: 'unauthenticated' });
        return;
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setCreateError(
          body.error === 'REQUEST_QUOTA'
            ? 'Hourly request limit reached. Try again later.'
            : 'Could not create this request link right now.',
        );
        return;
      }

      const pkPin = publicKeyB64.slice(0, 16);
      const url = `${window.location.origin}/r/${tokenSlug}#pk=${pkPin}`;
      setCreatedLink({ url, email: normalizeEmail(cleanEmail), productName: product.name });
      setKeyName('');
      setClientEmail('');

      const refreshed = await fetchRequests();
      setState(refreshed);
      setNowMs(Date.now());
    } catch {
      setCreateError('Could not generate or save this request link.');
    } finally {
      await zeroize(rawToken);
      setCreating(false);
    }
  }

  async function handleAcceptIntoVault() {
    if (!acceptTarget || !acceptTarget.sealedValue) return;
    if (!isUnlocked()) {
      setAcceptError('Unlock your vault first so your private key is in RAM.');
      return;
    }

    setAccepting(true);
    setAcceptError(null);
    try {
      const sk = getSecretKey();
      const pk = await derivePublicKey(sk);
      const sealedBytes = bytesFromWire(acceptTarget.sealedValue);
      const plainBytes = await openFromSealedBox(pk, sk, sealedBytes);
      let plainValue = '';
      try {
        plainValue = utf8String(plainBytes);
      } finally {
        await zeroize(plainBytes);
      }

      const supabase = createBrowserSupabase();
      const { data: prodData, error: prodErr } = await supabase
        .from('products')
        .select('id,name,wrapped_dek,environment')
        .eq('id', acceptTarget.productId)
        .single();
      if (prodErr || !prodData) {
        setAcceptError('Could not load the destination product key.');
        return;
      }

      const secretId = crypto.randomUUID();
      const sealed = await withProductDek(prodData.id, bytesFromWire(prodData.wrapped_dek), (dek) =>
        sealSecretValue({
          dek,
          productId: prodData.id,
          secretId,
          version: 1,
          value: plainValue,
        }),
      );

      const { error: insertErr } = await supabase.from('secrets').insert(
        secretInsertRow({
          id: secretId,
          productId: prodData.id,
          keyName: acceptTarget.keyName,
          ciphertext: sealed.ciphertext,
          nonce: sealed.nonce,
          version: 1,
        }),
      );
      if (insertErr) {
        setAcceptError('Could not store the re-sealed secret in your vault.');
        return;
      }

      const acceptRes = await fetch(`/api/requests/${encodeURIComponent(acceptTarget.id)}/accept`, {
        method: 'POST',
        cache: 'no-store',
      });
      if (!acceptRes.ok) {
        setAcceptError('Secret stored in vault, but could not clear the pending inbox entry.');
        return;
      }

      const acceptedIso = new Date().toISOString();
      const movedKey = acceptTarget.keyName;
      const movedProduct = acceptTarget.productName;
      setState((prev) =>
        prev.kind === 'ready'
          ? {
              kind: 'ready',
              requests: prev.requests.map((r) =>
                r.id === acceptTarget.id ? { ...r, acceptedAt: acceptedIso, sealedValue: null } : r,
              ),
            }
          : prev,
      );
      setAcceptTarget(null);
      setActionMessage(`${movedKey} unwrapped in RAM and stored under ${movedProduct}.`);
    } catch {
      setAcceptError('Could not unwrap or re-seal this submission.');
    } finally {
      setAccepting(false);
    }
  }

  async function handleRevoke(reqId: string) {
    setActionMessage(null);
    const res = await fetch(`/api/requests/${encodeURIComponent(reqId)}/revoke`, {
      method: 'POST',
      cache: 'no-store',
    });
    if (res.status === 401) {
      setState({ kind: 'unauthenticated' });
      return;
    }
    if (!res.ok) return;
    const revokedIso = new Date().toISOString();
    setState((prev) =>
      prev.kind === 'ready'
        ? {
            kind: 'ready',
            requests: prev.requests.map((r) =>
              r.id === reqId ? { ...r, revokedAt: revokedIso, sealedValue: null } : r,
            ),
          }
        : prev,
    );
    if (acceptTarget?.id === reqId) setAcceptTarget(null);
  }

  async function copyCreatedUrl() {
    if (!createdLink) return;
    try {
      await navigator.clipboard.writeText(createdLink.url);
      setCopiedUrl(true);
    } catch {
      setCopiedUrl(false);
    }
  }

  return (
    <div className="app-field flex min-h-full flex-1 flex-col">
      <SiteHeader variant="app" current="requests" />
      <main
        id="content"
        className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        {state.kind === 'loading' ? (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
                Request links
              </h1>
              <p className="mt-1 text-sm text-muted">
                Secrets sealed to your X25519 public key land here ready to unwrap into your vault.
              </p>
            </div>
            <Card className="bg-l-raised">
              <CardBody className="space-y-4">
                <div className="h-5 w-44 animate-pulse rounded bg-l-raised-2" />
                <div className="h-10 w-full animate-pulse rounded bg-l-raised-2" />
                <div className="h-10 w-full animate-pulse rounded bg-l-raised-2" />
              </CardBody>
              <CardFactBand tone="neutral">Client-side crypto_box_seal encryption</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'unauthenticated' ? (
          <div className="mx-auto max-w-[30rem] py-8">
            <Card className="bg-l-raised">
              <CardBody className="space-y-5">
                <div>
                  <p className="font-jmono text-xs text-signal-ink">Owner session required</p>
                  <h1 className="mt-2 font-display text-[1.5rem] font-semibold tracking-[-0.02em] text-ink">
                    Request links
                  </h1>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Sign in to create one-time request links for clients and move incoming sealed
                    credentials into your vault. No client account is required.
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
              <CardFactBand>Sealed in client browser to your X25519 public key</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'error' ? (
          <div className="mx-auto max-w-[34rem] space-y-5 py-8">
            <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
              Request links
            </h1>
            <InlineAlert>{state.message}</InlineAlert>
            <button
              type="button"
              onClick={() => {
                setState({ kind: 'loading' });
                void fetchRequests().then(setState);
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
                  Incoming &amp; pending requests
                </h1>
                <p className="mt-1 text-[13px] text-muted sm:text-sm">
                  Secrets sealed to your X25519 public key land here ready to unwrap into your
                  vault.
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
                  className={`${PRIMARY_BUTTON} h-9 w-auto px-4 text-[13px] whitespace-nowrap`}
                >
                  {composerOpen ? 'Close composer' : '+ New request link'}
                </button>
              </div>
            </header>

            {actionMessage ? (
              <div
                className="notice flex items-center justify-between gap-3 px-4 py-3"
                data-tone="sealed"
              >
                <p className="text-sm text-sealed-ink">{actionMessage}</p>
                <Link
                  prefetch
                  href="/vault"
                  className={`${SMALL_QUIET} whitespace-nowrap no-underline`}
                >
                  Open vault
                </Link>
              </div>
            ) : null}

            {composerOpen ? (
              <div className="grid gap-5 lg:grid-cols-2">
                <Card className="min-w-0 bg-l-raised">
                  <CardBody className="space-y-4">
                    <h2 className="text-[16px] font-semibold text-ink">Create request link</h2>

                    {!vaultUnlocked ? (
                      <div
                        className="notice flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
                        data-tone="attention"
                      >
                        <p className="text-sm text-ink">
                          Unlock your vault first so your X25519 public key can be pinned into the
                          link.
                        </p>
                        <Link
                          prefetch
                          href="/vault"
                          className={`${SMALL_INK} shrink-0 whitespace-nowrap no-underline`}
                        >
                          Unlock vault first
                        </Link>
                      </div>
                    ) : (
                      <form onSubmit={(e) => void handleCreateRequest(e)} className="space-y-4">
                        {createError ? <InlineAlert>{createError}</InlineAlert> : null}

                        {productsLoading ? (
                          <div className="h-24 animate-pulse rounded-[8px] bg-l-raised-2" />
                        ) : products.length === 0 ? (
                          <p className="text-sm text-muted">
                            Add a product in your{' '}
                            <Link prefetch href="/vault" className="text-signal-ink underline">
                              vault
                            </Link>{' '}
                            first so incoming secrets have a destination.
                          </p>
                        ) : (
                          <>
                            <div className="space-y-1.5">
                              <label
                                htmlFor={`${ids}-prod`}
                                className="block text-xs font-medium text-muted"
                              >
                                Product
                              </label>
                              <select
                                id={`${ids}-prod`}
                                value={productId}
                                onChange={(e) => setProductId(e.target.value)}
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
                                htmlFor={`${ids}-key`}
                                className="block text-xs font-medium text-muted"
                              >
                                Key name requested
                              </label>
                              <input
                                id={`${ids}-key`}
                                type="text"
                                required
                                placeholder="STRIPE_SECRET_KEY"
                                value={keyName}
                                onChange={(e) => setKeyName(e.target.value)}
                                className="h-10 w-full rounded-[8px] border border-line-strong bg-inset px-3 font-jmono text-sm text-ink placeholder:text-faint"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label
                                htmlFor={`${ids}-client`}
                                className="block text-xs font-medium text-muted"
                              >
                                Client email
                              </label>
                              <input
                                id={`${ids}-client`}
                                type="email"
                                required
                                placeholder="client@acme.com"
                                value={clientEmail}
                                onChange={(e) => setClientEmail(e.target.value)}
                                className="h-10 w-full rounded-[8px] border border-line-strong bg-inset px-3 text-sm text-ink placeholder:text-faint"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label
                                htmlFor={`${ids}-exp`}
                                className="block text-xs font-medium text-muted"
                              >
                                Expires in
                              </label>
                              <select
                                id={`${ids}-exp`}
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

                            <button
                              type="submit"
                              disabled={creating}
                              className={`${PRIMARY_BUTTON} h-10`}
                            >
                              {creating ? <BusyDot /> : null}
                              Generate request link
                            </button>
                          </>
                        )}
                      </form>
                    )}
                  </CardBody>
                </Card>

                <Card className="min-w-0 self-start bg-l-raised">
                  <CardBody className="min-w-0 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-[15px] font-semibold text-ink">
                        {createdLink
                          ? `Link ready for ${createdLink.email}`
                          : 'How the client sends it'}
                      </h2>
                      {createdLink ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-l-signal-line bg-inset px-2.5 py-1 font-jmono text-xs text-signal-ink">
                          <StateDot tone="attention" />
                          Awaiting client
                        </span>
                      ) : null}
                    </div>

                    {createdLink ? (
                      <>
                        <p className="text-sm text-muted">
                          Your browser generated a one-time request link pinned to your X25519
                          public key. Copy it now.
                        </p>
                        <div className="flex flex-col gap-2.5 rounded-[8px] border border-line bg-inset p-3 sm:flex-row sm:items-center sm:justify-between">
                          <p className="min-w-0 font-jmono text-xs break-all text-sealed-ink">
                            {createdLink.url}
                          </p>
                          <button
                            type="button"
                            onClick={() => void copyCreatedUrl()}
                            className={`${SMALL_INK} shrink-0 whitespace-nowrap`}
                          >
                            {copiedUrl ? 'Copied' : 'Copy link'}
                          </button>
                        </div>
                      </>
                    ) : null}

                    <div className="rounded-[8px] border border-line bg-inset p-4">
                      <p className="text-xs font-semibold text-ink">Zero-knowledge handoff</p>
                      <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-5 text-muted">
                        <li>Client opens the one-time link. No Secrelyte account needed.</li>
                        <li>
                          Value is encrypted in the client browser directly to your X25519 public
                          key (crypto_box_seal).
                        </li>
                        <li>
                          Secrelyte stores ciphertext only until you unwrap and move it into{' '}
                          {createdLink ? createdLink.productName : 'your vault'}.
                        </li>
                      </ol>
                    </div>
                  </CardBody>
                </Card>
              </div>
            ) : null}

            <div
              className={`grid gap-5 ${
                acceptTarget ? 'lg:grid-cols-[minmax(0,1fr)_340px]' : 'grid-cols-1'
              }`}
            >
              <div className="min-w-0">
                {state.requests.length === 0 ? (
                  <Card className="bg-l-raised">
                    <CardBody className="space-y-3">
                      <p className="text-[15px] font-medium text-ink">No request links yet</p>
                      <p className="text-sm leading-6 text-muted">
                        Send a one-time request link so a client can paste a key encrypted directly
                        to your X25519 public key without ever putting plaintext in email or chat.
                      </p>
                    </CardBody>
                    <CardFactBand>
                      Client-side X25519 sealed box; server never sees plaintext
                    </CardFactBand>
                  </Card>
                ) : (
                  <>
                    <div className="hidden overflow-hidden rounded-[12px] border border-line bg-l-raised md:block">
                      <table className="w-full border-collapse text-left text-[13px]">
                        <thead className="border-b border-line bg-l-raised-2 text-[12px] font-medium text-muted">
                          <tr>
                            <th scope="col" className="px-4 py-3">
                              Requested key
                            </th>
                            <th scope="col" className="px-4 py-3">
                              Client
                            </th>
                            <th scope="col" className="px-4 py-3">
                              Status
                            </th>
                            <th scope="col" className="px-4 py-3">
                              Expires
                            </th>
                            <th scope="col" className="px-4 py-3 text-right">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {state.requests.map((row) => {
                            const status = classifyRequest(row, nowMs);
                            const isSelected = acceptTarget?.id === row.id;
                            const clientText =
                              clients[row.id] ??
                              (vaultUnlocked ? 'Sealed client' : 'Unlock vault to view');
                            return (
                              <tr
                                key={row.id}
                                className={`border-b border-line last:border-b-0 ${
                                  isSelected ? 'bg-l-raised-2' : ''
                                }`}
                              >
                                <td
                                  className={`px-4 py-3.5 ${
                                    isSelected ? 'border-l-2 border-l-sealed' : ''
                                  }`}
                                >
                                  <p className="font-jmono text-[12.5px] font-medium text-ink">
                                    {row.keyName}
                                  </p>
                                  <p className="mt-0.5 text-xs text-muted">{row.productName}</p>
                                </td>
                                <td className="px-4 py-3.5 text-xs text-muted">{clientText}</td>
                                <td className="px-4 py-3.5">
                                  <span className="inline-flex items-center gap-2 text-xs whitespace-nowrap">
                                    <StateDot
                                      tone={
                                        status.kind === 'received'
                                          ? 'sealed'
                                          : status.kind === 'waiting'
                                            ? 'attention'
                                            : status.kind === 'revoked'
                                              ? 'error'
                                              : undefined
                                      }
                                    />
                                    <span
                                      className={
                                        status.kind === 'received'
                                          ? 'text-sealed-ink'
                                          : status.kind === 'waiting'
                                            ? 'text-signal-ink'
                                            : status.kind === 'revoked'
                                              ? 'text-exposed-ink'
                                              : 'text-muted'
                                      }
                                    >
                                      {status.label}
                                    </span>
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 font-jmono text-xs whitespace-nowrap text-muted">
                                  {status.expiresLabel}
                                </td>
                                <td className="px-4 py-3.5 text-right">
                                  {status.kind === 'received' ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAcceptError(null);
                                        setAcceptTarget(row);
                                      }}
                                      className={`${SMALL_INK} whitespace-nowrap`}
                                    >
                                      Move to vault
                                    </button>
                                  ) : status.kind === 'waiting' ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleRevoke(row.id)}
                                      className="inline-flex h-8 items-center justify-center rounded-[8px] border border-l-exposed-border bg-inset px-3 text-xs font-medium whitespace-nowrap text-exposed-ink hover:bg-l-raised-2"
                                    >
                                      Revoke
                                    </button>
                                  ) : status.kind === 'accepted' ? (
                                    <Link
                                      prefetch
                                      href="/vault"
                                      className={`${SMALL_QUIET} whitespace-nowrap no-underline`}
                                    >
                                      View vault
                                    </Link>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openComposer({
                                          productId: row.productId,
                                          keyName: row.keyName,
                                        })
                                      }
                                      className={`${SMALL_QUIET} whitespace-nowrap`}
                                    >
                                      Recreate
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <ul className="space-y-3 md:hidden">
                      {state.requests.map((row) => {
                        const status = classifyRequest(row, nowMs);
                        const clientText =
                          clients[row.id] ??
                          (vaultUnlocked ? 'Sealed client' : 'Unlock vault to view');
                        return (
                          <li
                            key={row.id}
                            className="min-w-0 overflow-hidden rounded-[12px] border border-line bg-l-raised p-4"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate font-jmono text-sm font-medium text-ink">
                                  {row.keyName}
                                </p>
                                <p className="mt-0.5 text-xs text-muted">
                                  {row.productName} · {clientText}
                                </p>
                              </div>
                              <span className="font-jmono text-xs whitespace-nowrap text-muted">
                                {status.expiresLabel}
                              </span>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                              <span className="inline-flex items-center gap-2 text-xs whitespace-nowrap">
                                <StateDot
                                  tone={
                                    status.kind === 'received'
                                      ? 'sealed'
                                      : status.kind === 'waiting'
                                        ? 'attention'
                                        : status.kind === 'revoked'
                                          ? 'error'
                                          : undefined
                                  }
                                />
                                <span
                                  className={
                                    status.kind === 'received'
                                      ? 'text-sealed-ink'
                                      : status.kind === 'waiting'
                                        ? 'text-signal-ink'
                                        : status.kind === 'revoked'
                                          ? 'text-exposed-ink'
                                          : 'text-muted'
                                  }
                                >
                                  {status.label}
                                </span>
                              </span>
                              {status.kind === 'received' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAcceptError(null);
                                    setAcceptTarget(row);
                                  }}
                                  className={`${SMALL_INK} whitespace-nowrap`}
                                >
                                  Move to vault
                                </button>
                              ) : status.kind === 'waiting' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleRevoke(row.id)}
                                  className="inline-flex h-8 items-center justify-center rounded-[8px] border border-l-exposed-border bg-inset px-3 text-xs font-medium whitespace-nowrap text-exposed-ink"
                                >
                                  Revoke
                                </button>
                              ) : status.kind === 'accepted' ? (
                                <Link
                                  prefetch
                                  href="/vault"
                                  className={`${SMALL_QUIET} whitespace-nowrap no-underline`}
                                >
                                  View vault
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openComposer({
                                      productId: row.productId,
                                      keyName: row.keyName,
                                    })
                                  }
                                  className={`${SMALL_QUIET} whitespace-nowrap`}
                                >
                                  Recreate
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
              </div>

              {acceptTarget ? (
                <aside
                  aria-label="Move secret to vault"
                  className="min-w-0 self-start rounded-[12px] border border-line bg-l-raised p-5"
                >
                  <span
                    className="pill h-auto gap-1.5 px-2.5 py-1 font-jmono text-xs"
                    data-tone="sealed"
                  >
                    <StateDot tone="sealed" />
                    Sealed to your X25519 key
                  </span>
                  <h2 className="mt-3 font-jmono text-[15px] font-semibold text-ink">
                    {acceptTarget.keyName}
                  </h2>
                  <p className="mt-2 text-xs leading-5 text-muted">
                    Unwrap client submission in RAM and re-seal under your{' '}
                    <span className="text-ink">{acceptTarget.productName}</span> product key.
                  </p>
                  {acceptError ? (
                    <div className="mt-3">
                      <InlineAlert>{acceptError}</InlineAlert>
                    </div>
                  ) : null}
                  <div className="mt-4 space-y-2.5">
                    <button
                      type="button"
                      disabled={accepting || !vaultUnlocked}
                      onClick={() => void handleAcceptIntoVault()}
                      className={`${SMALL_INK} h-10 w-full justify-center whitespace-nowrap`}
                    >
                      {accepting ? <BusyDot /> : null}
                      Accept into {acceptTarget.productName}
                    </button>
                    {!vaultUnlocked ? (
                      <Link
                        prefetch
                        href="/vault"
                        className={`${PRIMARY_BUTTON} h-9 text-[13px] whitespace-nowrap`}
                      >
                        Unlock vault first
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      disabled={accepting}
                      onClick={() => setAcceptTarget(null)}
                      className="flex h-8 w-full items-center justify-center rounded-[8px] text-xs font-medium text-muted transition-colors hover:text-ink"
                    >
                      Cancel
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
