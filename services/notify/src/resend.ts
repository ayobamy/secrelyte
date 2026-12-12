import 'server-only';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

const UNSAFE_PATTERNS = [
  /#k=/i,
  /sk_(?:live|test)_[A-Za-z0-9]{6,}/,
  /whsec_[A-Za-z0-9]{6,}/,
  /sb_secret_[A-Za-z0-9_]{6,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

export class UnsafeEmailPayloadError extends Error {
  constructor() {
    super('UNSAFE_EMAIL_PAYLOAD');
    this.name = 'UnsafeEmailPayloadError';
  }
}

export class ResendDeliveryError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`RESEND_DELIVERY_FAILED_${status}`);
    this.name = 'ResendDeliveryError';
    this.status = status;
  }
}

export type EmailSenderConfig = {
  apiKey: string;
  from: string;
};

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

/**
 * Ensures zero plaintext secret markers or `#k=` Link Key fragments ever appear inside an
 * outbound email body (sharing protocol section 3 & 4, task 4.6).
 */
export function assertEmailBodySafe(text: string, html: string): void {
  const combined = `${text}\n${html}`;
  for (const pattern of UNSAFE_PATTERNS) {
    if (pattern.test(combined)) throw new UnsafeEmailPayloadError();
  }
}

async function sendResendEmail(
  config: EmailSenderConfig,
  payload: { to: string; subject: string; text: string; html: string },
  fetchImpl: FetchLike = fetch,
): Promise<{ id: string | null }> {
  assertEmailBodySafe(payload.text, payload.html);
  const res = await fetchImpl(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.from,
      to: [payload.to],
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    }),
  });
  if (!res.ok) throw new ResendDeliveryError(res.status);
  const body = (await res.json().catch(() => ({}))) as { id?: unknown };
  return { id: typeof body.id === 'string' ? body.id : null };
}

export type ShareCreatedEmailInput = {
  to: string;
  itemCount: number;
  expiresAt: string;
  maxViews: number;
};

/** Tells a recipient that a zero-knowledge share is waiting; never transmits secrets or links with `#k=`. */
export async function sendShareCreatedEmail(
  config: EmailSenderConfig,
  input: ShareCreatedEmailInput,
  fetchImpl?: FetchLike,
): Promise<{ id: string | null }> {
  const keysLabel = input.itemCount === 1 ? '1 encrypted key' : `${input.itemCount} encrypted keys`;
  const text = [
    `An encrypted Secrelyte share (${keysLabel}) was prepared for this email address.`,
    `The sender will share the full link with the decryption fragment separately. Keeping the fragment out of this email ensures no single channel can open your keys.`,
    `Expiry: ${input.expiresAt}. Maximum views: ${input.maxViews}.`,
  ].join('\n\n');
  const html = `<p>An encrypted Secrelyte share (${keysLabel}) was prepared for this email address.</p><p>The sender will pass you the full link separately. When you open it, enter this email address to receive a one-time 6-digit verification code.</p><p>Expiry: ${input.expiresAt}. Maximum views: ${input.maxViews}.</p>`;
  return sendResendEmail(
    config,
    { to: input.to, subject: 'Encrypted secret share waiting for verification', text, html },
    fetchImpl,
  );
}

export type ShareOtpEmailInput = {
  to: string;
  code: string;
  ttlMinutes?: number;
};

/** Sends a single-use 6-digit verification code for opening a share link. */
export async function sendShareOtpEmail(
  config: EmailSenderConfig,
  input: ShareOtpEmailInput,
  fetchImpl?: FetchLike,
): Promise<{ id: string | null }> {
  const ttl = input.ttlMinutes ?? 10;
  const text = [
    `Your Secrelyte verification code is: ${input.code}`,
    `This code works once and expires in ${ttl} minutes. After verification, your share session stays open for 15 minutes.`,
    `If you did not request this code, ignore this message.`,
  ].join('\n\n');
  const html = `<p>Your Secrelyte verification code is: <strong>${input.code}</strong></p><p>This code works once and expires in ${ttl} minutes.</p><p>If you did not request this code, ignore this message.</p>`;
  return sendResendEmail(
    config,
    { to: input.to, subject: `Secrelyte verification code: ${input.code}`, text, html },
    fetchImpl,
  );
}

export type OwnerShareAlertEvent =
  'viewed' | 'locked' | 'unavailable_attempt' | 'wrong_email_threshold';

export type OwnerShareAlertInput = {
  to: string;
  event: OwnerShareAlertEvent;
  shareId: string;
  occurredAt: string;
  viewCount?: number;
  maxViews?: number;
};

const ALERT_SUBJECT: Record<OwnerShareAlertEvent, string> = {
  viewed: 'Your shared secret link was opened',
  locked: 'High priority: Your shared secret link was locked after 5 failed attempts',
  unavailable_attempt: 'Attempt on an unavailable shared secret link',
  wrong_email_threshold: 'Repeated unrecognized email lookups on your shared secret link',
};

/** Sends a real-time owner notification on share views, lockouts, or suspicious probes. */
export async function sendOwnerShareAlertEmail(
  config: EmailSenderConfig,
  input: OwnerShareAlertInput,
  fetchImpl?: FetchLike,
): Promise<{ id: string | null }> {
  const subject = ALERT_SUBJECT[input.event];
  const counts =
    input.viewCount !== undefined && input.maxViews !== undefined
      ? ` Views used: ${input.viewCount} of ${input.maxViews}.`
      : '';
  const text = `${subject} (share ${input.shareId}) at ${input.occurredAt}.${counts} If this was not expected, revoke the share immediately and rotate the credentials at your provider.`;
  const html = `<p><strong>${subject}</strong> (share <code>${input.shareId}</code>) at ${input.occurredAt}.${counts}</p><p>Revoking stops future opens. If a key was already viewed, rotate it at your provider.</p>`;
  return sendResendEmail(config, { to: input.to, subject, text, html }, fetchImpl);
}
