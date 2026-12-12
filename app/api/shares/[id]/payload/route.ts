import { NextResponse } from 'next/server';
import { Uuid } from '@/contracts/primitives';
import {
  createRuntimeShareAccessDeps,
  readSharePayloadWithSession,
} from '@/services/sharing/server';
import { refuseShareJson } from '@/lib/share-http';
import { readErrorBits } from '@/lib/signup-errors';

export const runtime = 'nodejs';

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!Uuid.safeParse(id).success) return refuseShareJson(400, 'INVALID_SHARE_ID');

  try {
    const outcome = await readSharePayloadWithSession(
      createRuntimeShareAccessDeps(),
      id,
      req.headers.get('cookie'),
    );
    if (!outcome.ok) return refuseShareJson(outcome.status, outcome.error);
    return NextResponse.json(outcome.result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('shares: payload failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'SHARE_PAYLOAD_FAILED');
  }
}
