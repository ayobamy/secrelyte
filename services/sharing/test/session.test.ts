import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  formatShareSessionSetCookie,
  mintShareSession,
  readCookieFromHeader,
  SHARE_SESSION_COOKIE,
  SHARE_SESSION_TTL_SECONDS,
  verifyShareSessionCookie,
} from '../src/session';

const SECRET = Uint8Array.from(randomBytes(32));
const SHARE_A = '11111111-1111-4111-8111-111111111111';
const SHARE_B = '22222222-2222-4222-8222-222222222222';

describe('share session cookie', () => {
  it('mints and verifies a scoped cookie and rejects link B (task 4.10)', () => {
    const now = 1_700_000_000;
    const minted = mintShareSession(SECRET, SHARE_A, now);

    const okA = verifyShareSessionCookie(SECRET, SHARE_A, minted.cookieValue, now + 10);
    expect(okA.ok).toBe(true);
    if (okA.ok) {
      expect(okA.sessionTokenHash).toEqual(minted.sessionTokenHash);
    }

    const wrongLink = verifyShareSessionCookie(SECRET, SHARE_B, minted.cookieValue, now + 10);
    expect(wrongLink).toEqual({ ok: false });
  });

  it('rejects expired or tampered cookies and wrong signing secrets', () => {
    const now = 1_700_000_000;
    const minted = mintShareSession(SECRET, SHARE_A, now);

    expect(
      verifyShareSessionCookie(
        SECRET,
        SHARE_A,
        minted.cookieValue,
        now + SHARE_SESSION_TTL_SECONDS + 1,
      ),
    ).toEqual({ ok: false });

    const tampered = `${minted.cookieValue.slice(0, -1)}${minted.cookieValue.endsWith('A') ? 'B' : 'A'}`;
    expect(verifyShareSessionCookie(SECRET, SHARE_A, tampered, now + 1)).toEqual({ ok: false });

    const otherSecret = Uint8Array.from(randomBytes(32));
    expect(verifyShareSessionCookie(otherSecret, SHARE_A, minted.cookieValue, now + 1)).toEqual({
      ok: false,
    });
  });

  it('formats HttpOnly SameSite=Strict cookie headers and parses cookie strings', () => {
    const header = formatShareSessionSetCookie('val123', true);
    expect(header).toContain(`${SHARE_SESSION_COOKIE}=val123`);
    expect(header).toContain('HttpOnly');
    expect(header).toContain('SameSite=Strict');
    expect(header).toContain('Secure');
    expect(
      readCookieFromHeader(`other=1; ${SHARE_SESSION_COOKIE}=val123`, SHARE_SESSION_COOKIE),
    ).toBe('val123');
  });
});
