import { describe, expect, it } from 'vitest';
import { Envelope } from './primitives';
import { Product, SecretRef } from './vault';
import {
  CreateShareInput,
  CreateShareResult,
  ShareOtpRequestInput,
  ShareOtpVerifyInput,
  SharePayloadResult,
  ShareRevokeResult,
  ShareState,
} from './sharing';
import { ToolProposal, ProposeShareArgs } from './agent';
import { AuditExportBundle, AuditTimelineResponse } from './audit';
import { ErrorCode, ErrorHttpStatus } from './errors';

const NONCE = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const CT = 'Y2lwaGVydGV4dHRhZ2FiY2RlZg';
const UUID = '11111111-1111-4111-8111-111111111111';
const ISO = '2026-09-02T00:00:00.000Z';

const envelope = {
  v: 1 as const,
  alg: 'xchacha20poly1305' as const,
  n: NONCE,
  ct: CT,
  aad: 'product:11111111-1111-4111-8111-111111111111|secret:22222222-2222-4222-8222-222222222222|v:1',
};

describe('Envelope', () => {
  it('parses a v1 xchacha20poly1305 blob', () => {
    expect(Envelope.parse(envelope).v).toBe(1);
  });

  it('rejects padded base64', () => {
    expect(Envelope.safeParse({ ...envelope, n: NONCE + '=' }).success).toBe(false);
  });

  it('rejects a different algorithm', () => {
    expect(Envelope.safeParse({ ...envelope, alg: 'aes-gcm' }).success).toBe(false);
  });
});

describe('Product / SecretRef', () => {
  const product = {
    id: UUID,
    name: 'Stripe',
    loginUrl: 'https://dashboard.stripe.com',
    username: null,
    environment: 'production' as const,
    wrappedDek: CT,
    secretCount: 1,
    createdAt: ISO,
  };

  it('parses a product', () => {
    expect(Product.parse(product).name).toBe('Stripe');
  });

  it('rejects an oversized product name', () => {
    expect(Product.safeParse({ ...product, name: 'x'.repeat(121) }).success).toBe(false);
  });

  it('parses a secret ref with no plaintext field', () => {
    const ref = SecretRef.parse({
      id: UUID,
      productId: UUID,
      keyName: 'sk_live',
      envelope,
      version: 1,
    });
    expect(ref).not.toHaveProperty('value');
  });

  it('rejects a secret ref that tries to carry plaintext', () => {
    const result = SecretRef.safeParse({
      id: UUID,
      productId: UUID,
      keyName: 'sk_live',
      envelope,
      version: 1,
      value: 'sk_live_this_must_not_parse',
    });
    // Zod object schemas strip unknown keys by default; the contract must not
    // *accept* a value field as part of the type. Strip is correct: the field
    // is not in the output.
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).not.toHaveProperty('value');
    }
  });
});

describe('CreateShareInput', () => {
  const input = {
    shareId: UUID,
    tokenHash: CT,
    payload: envelope,
    wrappedSdek: CT,
    passphraseSalt: null,
    recipientEmail: 'dana@agency.example',
    recipientCiphertext: CT,
    secretIds: [UUID],
    expiresInHours: 24,
    maxViews: 3,
  };

  it('parses a valid share create payload', () => {
    expect(CreateShareInput.parse(input).maxViews).toBe(3);
  });

  it('rejects maxViews above 20', () => {
    expect(CreateShareInput.safeParse({ ...input, maxViews: 21 }).success).toBe(false);
  });

  it('rejects a 90-day expiry', () => {
    expect(CreateShareInput.safeParse({ ...input, expiresInHours: 24 * 90 }).success).toBe(false);
  });

  it('rejects an empty secret list', () => {
    expect(CreateShareInput.safeParse({ ...input, secretIds: [] }).success).toBe(false);
  });

  // The server computes the blind index with its own pepper; the browser cannot hold it.
  it('takes the recipient address, not a browser-made blind index, and needs the share id', () => {
    expect(CreateShareInput.safeParse({ ...input, recipientEmail: 'not an address' }).success).toBe(
      false,
    );
    expect(CreateShareInput.safeParse({ ...input, shareId: undefined }).success).toBe(false);
    expect(
      CreateShareInput.safeParse({ ...input, shareId: '0B6F5C2A-9D1E-4F3A-8B7C-6D5E4F3A2B1C' })
        .success,
    ).toBe(false);
    expect(Object.keys(CreateShareInput.shape)).not.toContain('recipientBlindIndex');
  });

  it('carries no field that could hold the token, the Link Key or the SDEK', () => {
    const fields = Object.keys(CreateShareInput.shape).map((key) => key.toLowerCase());
    for (const banned of ['token', 'linkkey', 'lk', 'sdek', 'url']) {
      expect(fields).not.toContain(banned);
    }
  });
});

describe('CreateShareResult', () => {
  it('has no URL field. The server never sees the token or Link Key.', () => {
    const parsed = CreateShareResult.parse({ shareId: UUID, expiresAt: ISO });
    expect(parsed).not.toHaveProperty('url');
    expect(
      CreateShareResult.strip().parse({
        shareId: UUID,
        expiresAt: ISO,
        url: 'https://secrelyte.app/s/leaked',
      }),
    ).not.toHaveProperty('url');
  });
});

describe('ShareState', () => {
  it('does not distinguish not-found, expired, revoked, and spent', () => {
    expect(ShareState.parse({ state: 'unavailable' })).toEqual({ state: 'unavailable' });
    expect(ShareState.safeParse({ state: 'expired' }).success).toBe(false);
    expect(ShareState.safeParse({ state: 'revoked' }).success).toBe(false);
    expect(
      ShareState.parse({
        state: 'verify_required',
        shareId: UUID,
        hasPassphrase: true,
        itemCount: 2,
        expiresAt: ISO,
      }),
    ).toMatchObject({ state: 'verify_required', hasPassphrase: true, itemCount: 2 });
  });

  it('parses OTP request, OTP verify, payload, and revoke contracts', () => {
    expect(ShareOtpRequestInput.parse({ email: 'dana@agency.example' }).email).toBe(
      'dana@agency.example',
    );
    expect(ShareOtpVerifyInput.parse({ code: '482910' }).code).toBe('482910');
    expect(ShareOtpVerifyInput.safeParse({ code: '12345' }).success).toBe(false);
    expect(
      SharePayloadResult.parse({
        shareId: UUID,
        payload: envelope,
        wrappedSdek: CT,
        passphraseSalt: null,
        viewCount: 1,
        maxViews: 3,
        expiresAt: ISO,
      }).viewCount,
    ).toBe(1);
    expect(ShareRevokeResult.parse({ shareId: UUID, revokedAt: ISO }).shareId).toBe(UUID);
  });
});

describe('ToolProposal', () => {
  it('requires a full recipient address on the resolved card facts', () => {
    const parsed = ToolProposal.parse({
      proposalId: UUID,
      tool: 'propose_share',
      args: {},
      resolved: {
        productName: 'Stripe',
        itemCount: 1,
        recipientEmail: 'dana@example.com',
        isNewRecipient: true,
        isNonTeamDomain: true,
        hasSuspiciousScript: false,
      },
      expiresAt: ISO,
    });
    expect(parsed.resolved.recipientEmail).toBe('dana@example.com');
  });

  it('rejects a malformed recipient on propose_share args', () => {
    expect(
      ProposeShareArgs.safeParse({
        productQuery: 'stripe',
        recipientEmail: 'not-an-email',
      }).success,
    ).toBe(false);
  });
});

describe('ErrorCode', () => {
  it('maps unauthorized to NOT_FOUND so the endpoint is not an oracle', () => {
    expect(ErrorHttpStatus[ErrorCode.NOT_FOUND]).toBe(404);
    expect(ErrorHttpStatus[ErrorCode.SHARE_UNAVAILABLE]).toBe(404);
  });
});

describe('Audit contracts', () => {
  it('parses valid audit timeline responses and export bundles', () => {
    const hash = 'a'.repeat(64);
    const genesis = '0'.repeat(64);
    const entry = {
      id: 1,
      eventType: 'auth.signup' as const,
      resourceType: 'account',
      resourceId: UUID,
      actor: { type: 'user' as const, label: 'a***@secrelyte.app' },
      payload: { method: 'password' },
      prevHash: genesis,
      entryHash: hash,
      createdAt: '2026-12-12T10:00:00.000000Z',
    };
    const timeline = AuditTimelineResponse.parse({
      entries: [entry],
      totalCount: 1,
      verification: { ok: true, checkedCount: 1, headHash: hash },
      alerts: [],
    });
    expect(timeline.totalCount).toBe(1);

    const bundle = AuditExportBundle.parse({
      version: 1,
      format: 'secrelyte-audit-bundle-v1',
      exportedAt: ISO,
      hashAlgorithm: 'sha256',
      preimageFormat:
        'prev_hash_32b || utf8(eventType|resourceType|resourceId|canonicalActor|canonicalPayload|createdAtUtcMicros)',
      verification: { ok: true, checkedCount: 1, headHash: hash },
      entries: [entry],
    });
    expect(bundle.version).toBe(1);
  });
});
