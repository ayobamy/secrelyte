import { NextResponse } from 'next/server';
import { Uuid } from '@/contracts/primitives';
import { ShareOtpRequestInput } from '@/contracts/sharing';
import { createRuntimeShareAccessDeps, requestShareOtp } from '@/services/sharing/server';
import {
  clientIpFromRequest,
  fromThisSite,
  readBoundedJson,
  refuseShareJson,
} from '@/lib/share-http';
import { readErrorBits } from '@/lib/signup-errors';

export const runtime = 'nodejs';

const MAX_BODY_CHARS = 4096;

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  if (!fromThisSite(req)) return refuseShareJson(403, 'FORBIDDEN');
  const { id } = await context.params;
  if (!Uuid.safeParse(id).success) return refuseShareJson(400, 'INVALID_SHARE_ID');

  const body = await readBoundedJson(req, MAX_BODY_CHARS);
  if (!body.ok) return refuseShareJson(body.status, body.error);
  const parsed = ShareOtpRequestInput.safeParse(body.body);
  if (!parsed.success) return refuseShareJson(400, 'INVALID_BODY');

  try {
    const outcome = await requestShareOtp(
      createRuntimeShareAccessDeps(),
      id,
      parsed.data.email,
      clientIpFromRequest(req),
    );
    if (!outcome.ok) {
      return refuseShareJson(
        outcome.status,
        outcome.error,
        outcome.retryAfterSeconds ? { retryAfterSeconds: outcome.retryAfterSeconds } : {},
      );
    }
    return NextResponse.json(
      { message: outcome.message },
      { status: 202, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('shares: otp failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'SHARE_OTP_FAILED');
  }
}
