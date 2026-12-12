import { NextResponse } from 'next/server';

export function fromThisSite(req: Request): boolean {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return false;
  const origin = req.headers.get('origin');
  if (origin === null) return true;
  const host = (req.headers.get('x-forwarded-host') ?? req.headers.get('host'))?.split(',')[0];
  try {
    return host !== undefined && new URL(origin).host === host.trim();
  } catch {
    return false;
  }
}

export function clientIpFromRequest(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return '127.0.0.1';
}

export function isSecureRequest(req: Request): boolean {
  if (req.headers.get('x-forwarded-proto') === 'https') return true;
  try {
    return new URL(req.url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function refuseShareJson(
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
) {
  return NextResponse.json(
    { error, ...extra },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export type BoundedJsonResult =
  | { ok: true; body: unknown }
  | {
      ok: false;
      status: 400 | 413 | 415;
      error: 'UNSUPPORTED_MEDIA_TYPE' | 'BODY_TOO_LARGE' | 'INVALID_JSON';
    };

export async function readBoundedJson(req: Request, maxChars: number): Promise<BoundedJsonResult> {
  if (req.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') {
    return { ok: false, status: 415, error: 'UNSUPPORTED_MEDIA_TYPE' };
  }
  if (Number(req.headers.get('content-length') ?? 0) > maxChars) {
    return { ok: false, status: 413, error: 'BODY_TOO_LARGE' };
  }
  const raw = await req.text();
  if (raw.length > maxChars) return { ok: false, status: 413, error: 'BODY_TOO_LARGE' };
  try {
    return { ok: true, body: JSON.parse(raw) };
  } catch {
    return { ok: false, status: 400, error: 'INVALID_JSON' };
  }
}
