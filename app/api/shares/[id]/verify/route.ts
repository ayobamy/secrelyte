import { NextResponse } from 'next/server';
import { Uuid } from '@/contracts/primitives';
import { ShareOtpVerifyInput } from '@/contracts/sharing';
import {
  createRuntimeShareAccessDeps,
  formatShareSessionSetCookie,
  verifyShareOtp,
} from '@/services/sharing/server';
import {
  clientIpFromRequest,
  fromThisSite,
  isSecureRequest,
  readBoundedJson,
  refuseShareJson,
} from '@/lib/share-http';
import { readErrorBits } from '@/lib/signup-errors';

export const runtime = 'nodejs';

const MAX_BODY_CHARS = 1024;

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  if (!fromThisSite(req)) return refuseShareJson(403, 'FORBIDDEN');
  const { id } = await context.params;
  if (!Uuid.safeParse(id).success) return refuseShareJson(400, 'INVALID_SHARE_ID');

  const body = await readBoundedJson(req, MAX_BODY_CHARS);
  if (!body.ok) return refuseShareJson(body.status, body.error);
  const parsed = ShareOtpVerifyInput.safeParse(body.body);
  if (!parsed.success) return refuseShareJson(400, 'INVALID_BODY');

  try {
    const outcome = await verifyShareOtp(
      createRuntimeShareAccessDeps(),
      id,
      parsed.data.code,
      clientIpFromRequest(req),
    );
    if (!outcome.ok) {
      const extra: Record<string, unknown> = {};
      if ('remainingAttempts' in outcome) extra.remainingAttempts = outcome.remainingAttempts;
      if ('retryAfterSeconds' in outcome && outcome.retryAfterSeconds !== undefined) {
        extra.retryAfterSeconds = outcome.retryAfterSeconds;
      }
      return refuseShareJson(outcome.status, outcome.error, extra);
    }

    const res = NextResponse.json(outcome.result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
    res.headers.append(
      'Set-Cookie',
      formatShareSessionSetCookie(outcome.cookieValue, isSecureRequest(req)),
    );
    return res;
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('shares: verify failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'SHARE_VERIFY_FAILED');
  }
}
