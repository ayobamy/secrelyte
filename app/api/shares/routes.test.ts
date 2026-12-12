import { describe, expect, it } from 'vitest';
import { POST as otpPost } from './[id]/otp/route';
import { POST as verifyPost } from './[id]/verify/route';
import { GET as payloadGet } from './[id]/payload/route';
import { POST as revokePost } from './[id]/revoke/route';

const SHARE_ID = '11111111-1111-4111-8111-111111111111';

describe('share access API routes', () => {
  it('refuses cross-site Origin/Fetch Metadata with 403 on write routes', async () => {
    const req = new Request(`http://127.0.0.1:3000/api/shares/${SHARE_ID}/otp`, {
      method: 'POST',
      headers: {
        'sec-fetch-site': 'cross-site',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ email: 'dana@example.com' }),
    });
    const res = await otpPost(req, { params: Promise.resolve({ id: SHARE_ID }) });
    expect(res.status).toBe(403);

    const revReq = new Request(`http://127.0.0.1:3000/api/shares/${SHARE_ID}/revoke`, {
      method: 'POST',
      headers: { origin: 'https://evil.example', host: '127.0.0.1:3000' },
    });
    const revRes = await revokePost(revReq, { params: Promise.resolve({ id: SHARE_ID }) });
    expect(revRes.status).toBe(403);
  });

  it('refuses non-JSON and bad share ids before touching backend deps', async () => {
    const nonJson = new Request(`http://127.0.0.1:3000/api/shares/${SHARE_ID}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: 'code=123456',
    });
    expect((await verifyPost(nonJson, { params: Promise.resolve({ id: SHARE_ID }) })).status).toBe(
      415,
    );

    const badUuid = new Request('http://127.0.0.1:3000/api/shares/not-a-uuid/payload', {
      method: 'GET',
    });
    expect(
      (await payloadGet(badUuid, { params: Promise.resolve({ id: 'not-a-uuid' }) })).status,
    ).toBe(400);
  });
});
