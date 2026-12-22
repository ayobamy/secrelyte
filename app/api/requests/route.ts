import { NextResponse } from 'next/server';
import { CreateSecretRequestInput } from '@/contracts/requests';
import { actorFromRequest, safeAppendAuditEvent } from '@/services/audit/server';
import { fromB64url } from '@/services/crypto';
import { bytesToPgHex } from '@/lib/bytea';
import { fromThisSite, readBoundedJson, refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

const MAX_BODY_CHARS = 16_384;

const DB_REFUSALS = new Set(['AUTH_REQUIRED', 'INVALID_REQUEST', 'NOT_FOUND', 'REQUEST_QUOTA']);

export async function GET() {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (!user) {
      const status = sessionRefusalStatus(authError);
      return refuseShareJson(status, status === 503 ? 'AUTH_UNAVAILABLE' : 'AUTH_REQUIRED');
    }
    const { data, error } = await supabase.rpc('list_own_secret_requests');
    if (error) throw error;
    const rows = (Array.isArray(data) ? data : []).map((row) => ({
      id: String(row.id),
      productId: String(row.product_id),
      productName: String(row.product_name),
      productEnvironment: String(row.product_environment),
      keyName: String(row.key_name),
      clientCiphertext: String(row.client_ciphertext),
      sealedValue: row.sealed_value ? String(row.sealed_value) : null,
      expiresAt: new Date(String(row.expires_at)).toISOString(),
      submittedAt: row.submitted_at ? new Date(String(row.submitted_at)).toISOString() : null,
      acceptedAt: row.accepted_at ? new Date(String(row.accepted_at)).toISOString() : null,
      revokedAt: row.revoked_at ? new Date(String(row.revoked_at)).toISOString() : null,
      createdAt: new Date(String(row.created_at)).toISOString(),
    }));
    return NextResponse.json(
      { requests: rows },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('requests: list failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'REQUEST_LIST_FAILED');
  }
}

export async function POST(req: Request) {
  if (!fromThisSite(req)) return refuseShareJson(403, 'FORBIDDEN');
  const body = await readBoundedJson(req, MAX_BODY_CHARS);
  if (!body.ok) return refuseShareJson(body.status, body.error);
  const parsed = CreateSecretRequestInput.safeParse(body.body);
  if (!parsed.success) return refuseShareJson(400, 'INVALID_BODY');

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (!user) {
      const status = sessionRefusalStatus(authError);
      return refuseShareJson(status, status === 503 ? 'AUTH_UNAVAILABLE' : 'AUTH_REQUIRED');
    }

    const tokenHashBytes = await fromB64url(parsed.data.tokenHash);
    const clientCtBytes = await fromB64url(parsed.data.clientCiphertext);
    const publicKeyBytes = await fromB64url(parsed.data.publicKey);
    if (tokenHashBytes.byteLength !== 32 || publicKeyBytes.byteLength !== 32) {
      return refuseShareJson(400, 'INVALID_BODY');
    }

    const { data, error } = await supabase.rpc('create_secret_request', {
      p_id: parsed.data.requestId,
      p_product_id: parsed.data.productId,
      p_token_hash: bytesToPgHex(tokenHashBytes),
      p_key_name: parsed.data.keyName,
      p_client_ciphertext: bytesToPgHex(clientCtBytes),
      p_public_key: bytesToPgHex(publicKeyBytes),
      p_expires_in_hours: parsed.data.expiresInHours,
    });
    if (error?.code === '23505') return refuseShareJson(409, 'REQUEST_CONFLICT');
    if (error?.code === 'P0001' && DB_REFUSALS.has(error.message)) {
      const status =
        error.message === 'REQUEST_QUOTA'
          ? 429
          : error.message === 'NOT_FOUND'
            ? 404
            : error.message === 'AUTH_REQUIRED'
              ? 401
              : 400;
      return refuseShareJson(status, error.message);
    }
    if (error) throw error;

    const expiresAt = new Date(String(data)).toISOString();
    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'request.created',
      resourceType: 'secret_request',
      resourceId: parsed.data.requestId,
      actor: await actorFromRequest(req, { type: 'user', id: user.id, label: user.email }),
      payload: {
        requestId: parsed.data.requestId,
        keyName: parsed.data.keyName,
        expiresInHours: parsed.data.expiresInHours,
      },
    });

    return NextResponse.json(
      { id: parsed.data.requestId, expiresAt },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('requests: create failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'REQUEST_CREATE_FAILED');
  }
}
