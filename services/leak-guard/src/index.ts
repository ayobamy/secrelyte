/**
 * Zero-knowledge exact-match leak guard core.
 *
 * Builds a device-local HMAC-SHA-256 index from vault secret values and scans
 * staged diffs, agent tool output, or pasted text without ever storing or
 * transmitting plaintext secret values.
 */

export const GUARD_INDEX_VERSION = 1 as const;
export const MIN_GUARD_VALUE_LENGTH = 8;

export type GuardSecretInput = {
  keyName: string;
  product: string;
  value: string;
};

export type GuardIndexEntry = {
  keyName: string;
  product: string;
  valueLength: number;
  hmacHex: string;
};

export type GuardIndexFile = {
  version: typeof GUARD_INDEX_VERSION;
  algorithm: 'hmac-sha256';
  generatedAt: string;
  projectCount: number;
  keyCount: number;
  entries: GuardIndexEntry[];
};

export type GuardMatch = {
  keyName: string;
  product: string;
  matchHashPrefix: string;
  valueLength: number;
};

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function importHmacKey(guardKeyB64: string): Promise<CryptoKey> {
  const raw = fromBase64Url(guardKeyB64);
  if (raw.length < 32) {
    throw new Error('GUARD_KEY_TOO_SHORT');
  }
  const keyBuf = new ArrayBuffer(raw.byteLength);
  new Uint8Array(keyBuf).set(raw);
  return globalThis.crypto.subtle.importKey(
    'raw',
    keyBuf,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

async function hmacHex(key: CryptoKey, value: string): Promise<string> {
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return toHex(new Uint8Array(sig));
}

export function generateGuardKey(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function buildGuardIndex(
  guardKeyB64: string,
  secrets: readonly GuardSecretInput[],
): Promise<GuardIndexFile> {
  const key = await importHmacKey(guardKeyB64);
  const entries: GuardIndexEntry[] = [];
  const projects = new Set<string>();

  for (const item of secrets) {
    const trimmed = item.value;
    if (trimmed.length < MIN_GUARD_VALUE_LENGTH) continue;
    projects.add(item.product);
    entries.push({
      keyName: item.keyName,
      product: item.product,
      valueLength: trimmed.length,
      hmacHex: await hmacHex(key, trimmed),
    });
  }

  return {
    version: GUARD_INDEX_VERSION,
    algorithm: 'hmac-sha256',
    generatedAt: new Date().toISOString(),
    projectCount: projects.size,
    keyCount: entries.length,
    entries,
  };
}

/**
 * Extracts exact candidate tokens from diffs, JSON, URLs, and .env lines.
 * Coarse pass preserves URLs and base64 strings; fine pass splits on `=` and `:`.
 */
export function extractCandidates(text: string, knownLengths: ReadonlySet<number>): string[] {
  if (!text || knownLengths.size === 0) return [];
  const candidates = new Set<string>();

  const consider = (raw: string) => {
    if (knownLengths.has(raw.length)) {
      candidates.add(raw);
    }
    const stripped = raw.replace(/^['"`]+|['"`,;)]+$/g, '');
    if (stripped.length !== raw.length && knownLengths.has(stripped.length)) {
      candidates.add(stripped);
    }
  };

  for (const line of text.split(/\r?\n/)) {
    const trimmedLine = line.trim();
    if (trimmedLine) consider(trimmedLine);

    const coarseTokens = line.split(/[\s"'`,;()[\]{}<>]+/);
    for (const tok of coarseTokens) {
      if (!tok) continue;
      consider(tok);

      // Git diff prefix (`+` or `-`) directly attached to a token
      if ((tok.startsWith('+') || tok.startsWith('-')) && tok.length > 1) {
        consider(tok.slice(1));
      }

      // KEY=VALUE or header:value
      const eqIdx = tok.indexOf('=');
      if (eqIdx > 0 && eqIdx < tok.length - 1) {
        consider(tok.slice(eqIdx + 1));
      }
      const colonIdx = tok.indexOf(':');
      if (colonIdx > 0 && colonIdx < tok.length - 1) {
        consider(tok.slice(colonIdx + 1));
      }
    }
  }

  return [...candidates];
}

export async function scanTextWithIndex(
  guardKeyB64: string,
  index: GuardIndexFile,
  text: string,
): Promise<GuardMatch[]> {
  if (!text || index.entries.length === 0) return [];
  const key = await importHmacKey(guardKeyB64);

  const byHmac = new Map<string, GuardIndexEntry>();
  const lengths = new Set<number>();
  for (const entry of index.entries) {
    byHmac.set(entry.hmacHex, entry);
    lengths.add(entry.valueLength);
  }

  const candidates = extractCandidates(text, lengths);
  const seen = new Set<string>();
  const matches: GuardMatch[] = [];

  for (const candidate of candidates) {
    const digest = await hmacHex(key, candidate);
    const hit = byHmac.get(digest);
    if (hit && !seen.has(hit.hmacHex)) {
      seen.add(hit.hmacHex);
      matches.push({
        keyName: hit.keyName,
        product: hit.product,
        matchHashPrefix: hit.hmacHex.slice(0, 12),
        valueLength: hit.valueLength,
      });
    }
  }

  return matches;
}

export async function redactTextWithIndex(
  guardKeyB64: string,
  index: GuardIndexFile,
  text: string,
): Promise<{ redactedText: string; matches: GuardMatch[] }> {
  if (!text || index.entries.length === 0) {
    return { redactedText: text, matches: [] };
  }
  const key = await importHmacKey(guardKeyB64);
  const byHmac = new Map<string, GuardIndexEntry>();
  const lengths = new Set<number>();
  for (const entry of index.entries) {
    byHmac.set(entry.hmacHex, entry);
    lengths.add(entry.valueLength);
  }

  const candidates = extractCandidates(text, lengths);
  const matchedTokens: Array<{ token: string; entry: GuardIndexEntry }> = [];
  const seen = new Set<string>();
  const matches: GuardMatch[] = [];

  for (const candidate of candidates) {
    const digest = await hmacHex(key, candidate);
    const hit = byHmac.get(digest);
    if (hit) {
      matchedTokens.push({ token: candidate, entry: hit });
      if (!seen.has(hit.hmacHex)) {
        seen.add(hit.hmacHex);
        matches.push({
          keyName: hit.keyName,
          product: hit.product,
          matchHashPrefix: hit.hmacHex.slice(0, 12),
          valueLength: hit.valueLength,
        });
      }
    }
  }

  let redactedText = text;
  // Replace longest matches first to avoid partial overlap
  matchedTokens.sort((a, b) => b.token.length - a.token.length);
  for (const { token, entry } of matchedTokens) {
    redactedText = redactedText.split(token).join(`[REDACTED:${entry.keyName}]`);
  }

  return { redactedText, matches };
}
