import { describe, expect, it, vi } from 'vitest';
import {
  assertEmailBodySafe,
  ResendDeliveryError,
  sendOwnerShareAlertEmail,
  sendShareCreatedEmail,
  sendShareOtpEmail,
  UnsafeEmailPayloadError,
  type FetchLike,
} from '../src';

describe('Resend notifications', () => {
  const config = { apiKey: 're_test_1234', from: 'Secrelyte <noreply@secrelyte.com>' };

  it('sends share created email without any #k= fragment or secret values', async () => {
    const fetchMock = vi.fn<FetchLike>(
      async () => new Response(JSON.stringify({ id: 'email_1' }), { status: 200 }),
    );
    const res = await sendShareCreatedEmail(
      config,
      {
        to: 'dana@agency.example',
        itemCount: 2,
        expiresAt: '2026-12-13T12:00:00.000Z',
        maxViews: 3,
      },
      fetchMock,
    );
    expect(res).toEqual({ id: 'email_1' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0]!;
    const body = JSON.parse(String(init.body));
    expect(body.to).toEqual(['dana@agency.example']);
    expect(body.text).not.toContain('#k=');
    expect(body.html).not.toContain('#k=');
  });

  it('sends OTP email and owner alert email', async () => {
    const fetchMock = vi.fn<FetchLike>(
      async () => new Response(JSON.stringify({ id: 'email_2' }), { status: 200 }),
    );
    await sendShareOtpEmail(config, { to: 'dana@agency.example', code: '482910' }, fetchMock);
    await sendOwnerShareAlertEmail(
      config,
      {
        to: 'owner@example.com',
        event: 'locked',
        shareId: 'a0000000-0000-4000-8000-000000000001',
        occurredAt: '2026-12-12T12:05:00.000Z',
      },
      fetchMock,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, secondInit] = fetchMock.mock.calls[1]!;
    expect(String(secondInit.body)).toContain('High priority');
  });

  it('rejects outbound email containing secret prefixes or link fragments', () => {
    expect(() => assertEmailBodySafe('https://x/s/abc#k=secret', '<p>hi</p>')).toThrow(
      UnsafeEmailPayloadError,
    );
    expect(() => assertEmailBodySafe('key is sk_live_abcdef123', '<p>hi</p>')).toThrow(
      UnsafeEmailPayloadError,
    );
  });

  it('throws ResendDeliveryError on non-2xx responses', async () => {
    const fetchMock = vi.fn(async () => new Response('rate limit', { status: 429 }));
    await expect(
      sendShareOtpEmail(config, { to: 'dana@example.com', code: '123456' }, fetchMock),
    ).rejects.toThrow(ResendDeliveryError);
  });
});
