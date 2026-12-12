import { NextResponse } from 'next/server';
import { CreateShareInput } from '@/contracts/sharing';
import { actorFromRequest, hashDomain, safeAppendAuditEvent } from '@/services/audit/server';
import { sendShareCreatedEmail } from '@/services/notify';
import {
  createShare,
  type CreateShareDeps,
  type CreateShareRecordResult,
  type ShareRecord,
} from '@/services/sharing';
import { bytesToPgHex } from '@/lib/bytea';
import { getBlindIndexPepper, getResendConfig } from '@/lib/env.server';
import { fromThisSite } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

/** 64 KiB of ciphertext is about 87,400 base64url characters; the rest of a share is small. */
const MAX_BODY_CHARS = 131_072;

const refuse = (status: number, error: string) => NextResponse.json({ error }, { status });

type Supabase = Awaited<ReturnType<typeof createServerSupabase>>;

/** create_share's refusals, raised as P0001 with the code as the message (migration 0015). */
const DB_REFUSALS = new Set([
  'AUTH_REQUIRED',
  'INVALID_SHARE',
  'PAYLOAD_TOO_LARGE',
  'NOT_FOUND',
  'SHARE_QUOTA',
]);

/** Writes the share through create_share as the signed-in user: the only way in. */
function sessionDeps(supabase: Supabase, pepper: Uint8Array | null): CreateShareDeps {
  return {
    pepper,
    createShareRecord: async (record: ShareRecord): Promise<CreateShareRecordResult> => {
      const { data, error } = await supabase.rpc('create_share', {
        p_id: record.id,
        p_token_hash: bytesToPgHex(record.token_hash),
        p_payload_ciphertext: bytesToPgHex(record.payload_ciphertext),
        p_payload_nonce: bytesToPgHex(record.payload_nonce),
        p_wrapped_sdek: bytesToPgHex(record.wrapped_sdek),
        p_passphrase_salt: record.passphrase_salt ? bytesToPgHex(record.passphrase_salt) : null,
        p_recipient_blind_index: bytesToPgHex(record.recipient_blind_index),
        p_recipient_ciphertext: bytesToPgHex(record.recipient_ciphertext),
        p_secret_ids: record.secret_ids,
        p_expires_in_hours: record.expires_in_hours,
        p_max_views: record.max_views,
      });
      if (error?.code === '23505') return { ok: false, error: 'SHARE_CONFLICT' };
      if (error?.code === 'P0001' && DB_REFUSALS.has(error.message)) {
        return {
          ok: false,
          error: error.message as Exclude<CreateShareRecordResult, { ok: true }>['error'],
        };
      }
      if (error) throw error;
      return { ok: true, expiresAt: new Date(String(data)).toISOString() };
    },
  };
}

export async function GET() {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (!user) {
      const status = sessionRefusalStatus(authError);
      return refuse(status, status === 503 ? 'AUTH_UNAVAILABLE' : 'AUTH_REQUIRED');
    }
    const { data, error } = await supabase.rpc('list_own_shares');
    if (error) throw error;
    const rows = (Array.isArray(data) ? data : []).map((row) => ({
      id: String(row.id),
      recipientCiphertext: String(row.recipient_ciphertext),
      itemCount: Number(row.item_count),
      expiresAt: new Date(String(row.expires_at)).toISOString(),
      maxViews: Number(row.max_views),
      viewCount: Number(row.view_count),
      revokedAt: row.revoked_at ? new Date(String(row.revoked_at)).toISOString() : null,
      lockedAt: row.locked_at ? new Date(String(row.locked_at)).toISOString() : null,
      createdAt: new Date(String(row.created_at)).toISOString(),
    }));
    return NextResponse.json(
      { shares: rows },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('shares: list failed', bits.code || 'no-code', bits.status);
    return refuse(500, 'SHARE_LIST_FAILED');
  }
}

export async function POST(req: Request) {
  if (!fromThisSite(req)) return refuse(403, 'FORBIDDEN');
  if (req.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') {
    return refuse(415, 'UNSUPPORTED_MEDIA_TYPE');
  }
  // A declared length over the cap is refused before anything is read or looked up.
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_CHARS) {
    return refuse(413, 'BODY_TOO_LARGE');
  }

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (!user) {
      const status = sessionRefusalStatus(authError);
      return refuse(status, status === 503 ? 'AUTH_UNAVAILABLE' : 'AUTH_REQUIRED');
    }

    const raw = await req.text();
    if (raw.length > MAX_BODY_CHARS) return refuse(413, 'BODY_TOO_LARGE');
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return refuse(400, 'INVALID_JSON');
    }
    const parsed = CreateShareInput.safeParse(json);
    if (!parsed.success) return refuse(400, 'INVALID_BODY');

    const outcome = await createShare(
      sessionDeps(supabase, getBlindIndexPepper()),
      user.id,
      parsed.data,
    );
    if (!outcome.ok) return refuse(outcome.status, outcome.error);

    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'share.created',
      resourceType: 'share',
      resourceId: parsed.data.shareId,
      actor: await actorFromRequest(req, { type: 'user', id: user.id, label: user.email }),
      payload: {
        shareId: parsed.data.shareId,
        itemCount: parsed.data.secretIds.length,
        expiresInHours: parsed.data.expiresInHours,
        maxViews: parsed.data.maxViews,
        recipientDomainHash: await hashDomain(parsed.data.recipientEmail),
      },
    });

    const resend = getResendConfig();
    if (resend) {
      try {
        await sendShareCreatedEmail(resend, {
          to: parsed.data.recipientEmail,
          itemCount: parsed.data.secretIds.length,
          expiresAt: outcome.result.expiresAt,
          maxViews: parsed.data.maxViews,
        });
      } catch (mailErr) {
        const bits = readErrorBits(mailErr);
        console.error('shares: email notify failed', bits.code || 'no-code', bits.status);
      }
    }

    return NextResponse.json(outcome.result, { status: 201 });
  } catch (err) {
    // Codes only: the body holds the recipient address and ciphertext, neither belongs in logs.
    const bits = readErrorBits(err);
    console.error('shares: create failed', bits.code || 'no-code', bits.status);
    return refuse(500, 'SHARE_FAILED');
  }
}
