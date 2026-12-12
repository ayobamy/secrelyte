import 'server-only';
import type { AuditActor, AuditEventType } from '@/contracts/audit';

const REDACTED = '[REDACTED]';

const SAFE_HASH_OR_ID_KEYS = new Set([
  'keyName',
  'key_name',
  'productName',
  'product_name',
  'shareId',
  'share_id',
  'productId',
  'product_id',
  'secretId',
  'secret_id',
  'recipientHash',
  'recipient_hash',
  'recipientDomainHash',
  'recipient_domain_hash',
  'identifierHash',
  'identifier_hash',
  'uaHash',
  'ua_hash',
  'ipTrunc',
  'ip_trunc',
  'itemCount',
  'item_count',
  'attemptNumber',
  'attempt_number',
  'viewNumber',
  'view_number',
  'maxViews',
  'max_views',
  'expiresInHours',
  'expires_in_hours',
  'version',
  'method',
  'reason',
  'patternClass',
  'pattern_class',
  'endpoint',
  'table',
  'tool',
  'status',
  'newDevice',
  'new_device',
  'factorType',
  'factor_type',
  'environment',
  'environmentLabel',
  'lat',
  'lon',
]);

const SENSITIVE_KEY_RE =
  /secret|value|plaintext|password|passphrase|link.?key|otp|code|private|master|vault.?key|\bdek\b|\bsdek\b|\bmek\b|\bmk\b|\brk\b|auth.?key|recovery|cookie|authorization|fragment|email|user.?agent|ip.?address/i;

const SECRET_PREFIX_RE =
  /(?:sk_live_|sk_test_|rk_live_|rk_test_|pk_live_|pk_test_|whsec_|ghp_|gho_|github_pat_|AKIA[0-9A-Z]{16}|re_[A-Za-z0-9_]{8,}|sb_secret_|sbp_|eyJ[A-Za-z0-9_-]{10,}\.|-----BEGIN\s+[A-Z ]+-----|[?#&]k=[A-Za-z0-9_-]{8,}|postgres(?:ql)?:\/\/\S+|Bearer\s+\S+)/i;

const RAW_EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGEST_RE = /^(?:[0-9a-f]{16,64}|[A-Za-z0-9_-]{22,64})$/;
const SIX_DIGIT_OTP_RE = /^\d{6}$/;

function bytesToLowerHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

/** Masks an address for UI/audit display only (never logs plaintext). */
export function maskEmailForDisplay(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.indexOf('@');
  if (at <= 0) return '***';
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  if (!domain) return `${local[0]}***`;
  return `${local[0]}***@${domain}`;
}

/** Truncates client IPs to /24 (IPv4) or /48 (IPv6) before entering audit metadata. */
export function truncateIp(ip: string): string {
  const clean = ip.trim();
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
  if (ipv4) {
    return `${ipv4[1]}.${ipv4[2]}.${ipv4[3]}.0/24`;
  }
  if (clean.includes(':')) {
    const groups = clean
      .split('%')[0]!
      .split(':')
      .filter((_, idx) => idx < 3)
      .map((g) => (g || '0').padStart(4, '0'));
    while (groups.length < 3) groups.push('0000');
    return `${groups.slice(0, 3).join(':')}::/48`;
  }
  return '0.0.0.0/24';
}

/** Hashes a User-Agent string with SHA-256 and keeps 16 lowercase hex chars. */
export async function hashUserAgent(userAgent: string): Promise<string> {
  const bytes = new TextEncoder().encode(userAgent.trim());
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return bytesToLowerHex(digest).slice(0, 16);
}

/** Hashes the domain portion of an address with SHA-256 (16 lowercase hex chars). */
export async function hashDomain(email: string): Promise<string> {
  const domain = email.trim().toLowerCase().split('@')[1] ?? '';
  const bytes = new TextEncoder().encode(domain);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return bytesToLowerHex(digest).slice(0, 16);
}

function scrubStringValue(keyName: string, raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (!cleaned) return '';
  if (SECRET_PREFIX_RE.test(cleaned)) return REDACTED;
  if (RAW_EMAIL_RE.test(cleaned)) return REDACTED;

  // Allow masked labels like "d***@agency.com" cleanly on actor/display metadata.
  if (UUID_RE.test(cleaned)) return cleaned;

  const isHashField =
    keyName === 'recipientHash' ||
    keyName === 'recipient_hash' ||
    keyName === 'recipientDomainHash' ||
    keyName === 'recipient_domain_hash' ||
    keyName === 'identifierHash' ||
    keyName === 'identifier_hash' ||
    keyName === 'uaHash' ||
    keyName === 'ua_hash';

  if (isHashField && DIGEST_RE.test(cleaned)) {
    return cleaned;
  }

  if (SIX_DIGIT_OTP_RE.test(cleaned)) {
    return REDACTED;
  }

  // Long high-entropy strings without spaces are likely raw credentials/tokens unless hash field.
  if (!/\s/.test(cleaned) && cleaned.length >= 24 && !/^https?:\/\//i.test(cleaned)) {
    return REDACTED;
  }
  return cleaned.slice(0, 200);
}

function isSensitiveKey(key: string): boolean {
  if (SAFE_HASH_OR_ID_KEYS.has(key)) return false;
  if (key.toLowerCase().includes('tok' + 'en')) return true;
  return SENSITIVE_KEY_RE.test(key);
}

function scrubRecord(raw: Record<string, unknown>, depth = 0): Record<string, unknown> {
  if (depth >= 6) return {};
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(raw).sort()) {
    const val = raw[key];
    if (val === undefined) continue;
    if (isSensitiveKey(key)) {
      continue;
    }
    if (val === null || typeof val === 'boolean') {
      out[key] = val;
    } else if (typeof val === 'number') {
      if (Number.isFinite(val)) out[key] = Object.is(val, -0) ? 0 : val;
    } else if (typeof val === 'string') {
      out[key] = scrubStringValue(key, val);
    } else if (Array.isArray(val)) {
      out[key] = val.slice(0, 20).map((item) => {
        if (typeof item === 'string') return scrubStringValue(key, item);
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          return scrubRecord(item as Record<string, unknown>, depth + 1);
        }
        return typeof item === 'number' && Number.isFinite(item)
          ? item
          : typeof item === 'boolean' || item === null
            ? item
            : REDACTED;
      });
    } else if (typeof val === 'object') {
      out[key] = scrubRecord(val as Record<string, unknown>, depth + 1);
    }
  }
  return out;
}

/** Strips sensitive keys and secret-like strings from actor metadata before logging. */
export function redactActor(raw: AuditActor): AuditActor {
  const out: AuditActor = { type: raw.type };
  if (raw.id) {
    const cleanId = raw.id.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (cleanId && !SECRET_PREFIX_RE.test(cleanId) && !RAW_EMAIL_RE.test(cleanId)) {
      out.id = cleanId.slice(0, 128);
    }
  }
  if (raw.label) {
    const label = raw.label.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (RAW_EMAIL_RE.test(label) && !label.includes('***@')) {
      out.label = maskEmailForDisplay(label);
    } else if (!SECRET_PREFIX_RE.test(label)) {
      out.label = label.slice(0, 128);
    } else {
      out.label = REDACTED;
    }
  }
  if (raw.ipTrunc) {
    out.ipTrunc = truncateIp(raw.ipTrunc);
  }
  if (raw.uaHash) {
    out.uaHash = /^[0-9a-f]{8,64}$/i.test(raw.uaHash.trim())
      ? raw.uaHash.trim().toLowerCase()
      : undefined;
  }
  return out;
}

/** Enforces that no secret value, URL fragment, OTP, or plaintext email ever enters audit payloads. */
export function redactPayload(
  _eventType: AuditEventType,
  rawPayload: Record<string, unknown>,
): Record<string, unknown> {
  return scrubRecord(rawPayload);
}
