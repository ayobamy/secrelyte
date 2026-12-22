import { NextResponse } from 'next/server';
import { REQUEST_MAX_SEALED_BYTES, SubmitSecretRequestInput } from '@/contracts/requests';
import { actorFromRequest, safeAppendAuditEvent } from '@/services/audit/server';
import { fromB64url, toB64url } from '@/services/crypto';
import { hashShareToken } from '@/services/sharing';
import { bytesFromWire } from '@/services/vault';
import { bytesToPgHex } from '@/lib/bytea';
import { fromThisSite, readBoundedJson, refuseShareJson } from '@/lib/share-http';
import { readErrorBits } from '@/lib/signup-errors';
import { createAdminSupabase } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

const MAX_BODY_CHARS = 96_000;

async function tokenHashFromSlug(slug: string): Promise<Uint8Array | null> {
  if (!slug || slug.length < 16 || slug.length > 128) return null;
  try {
    const raw = await fromB64url(slug);
    if (raw.byteLength !== 32) return null;
    return await hashShareToken(raw);
  } catch {
    return null;
  }
}

export async function GET(_req: Request, context: { params: Promise<{ token: string }> }) {
  const { token: slug } = await context.params;
  const hash = await tokenHashFromSlug(slug);
  if (!hash) {
    return NextResponse.json(
      { status: 'unavailable' },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const admin = createAdminSupabase();
    const { data, error } = await admin.rpc('resolve_secret_request_by_token_hash', {
      p_token_hash: bytesToPgHex(hash),
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (
      !row ||
      row.submitted_at ||
      row.accepted_at ||
      row.revoked_at ||
      Date.parse(String(row.expires_at)) <= Date.now()
    ) {
      return NextResponse.json(
        { status: 'unavailable' },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const pkBytes = bytesFromWire(row.public_key);
    return NextResponse.json(
      {
        status: 'open',
        keyName: String(row.key_name),
        productName: String(row.product_name),
        publicKey: await toB64url(pkBytes),
        expiresAt: new Date(String(row.expires_at)).toISOString(),
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('requests: resolve failed', bits.code || 'no-code', bits.status);
    return NextResponse.json(
      { status: 'unavailable' },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function POST(req: Request, context: { params: Promise<{ token: string }> }) {
  if (!fromThisSite(req)) return refuseShareJson(403, 'FORBIDDEN');
  const { token: slug } = await context.params;
  const hash = await tokenHashFromSlug(slug);
  if (!hash) return refuseShareJson(410, 'REQUEST_UNAVAILABLE');

  const body = await readBoundedJson(req, MAX_BODY_CHARS);
  if (!body.ok) return refuseShareJson(body.status, body.error);
  const parsed = SubmitSecretRequestInput.safeParse(body.body);
  if (!parsed.success) return refuseShareJson(400, 'INVALID_BODY');

  try {
    const sealedBytes = await fromB64url(parsed.data.sealedValue);
    if (sealedBytes.byteLength < 48 || sealedBytes.byteLength > REQUEST_MAX_SEALED_BYTES) {
      return refuseShareJson(400, 'INVALID_BODY');
    }

    const admin = createAdminSupabase();
    const { data, error } = await admin.rpc('submit_secret_request', {
      p_token_hash: bytesToPgHex(hash),
      p_sealed_value: bytesToPgHex(sealedBytes),
    });
    if (error?.code === 'P0001' && error.message === 'REQUEST_UNAVAILABLE') {
      return refuseShareJson(410, 'REQUEST_UNAVAILABLE');
    }
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (row?.user_id && row?.id) {
      await safeAppendAuditEvent({
        userId: String(row.user_id),
        eventType: 'request.submitted',
        resourceType: 'secret_request',
        resourceId: String(row.id),
        actor: await actorFromRequest(req, { type: 'recipient', label: 'external-client' }),
        payload: {
          requestId: String(row.id),
          keyName: String(row.key_name ?? ''),
        },
      });
    }

    return NextResponse.json(
      { submitted: true },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('requests: submit failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'REQUEST_SUBMIT_FAILED');
  }
}
