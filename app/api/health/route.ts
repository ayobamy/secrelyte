import { NextResponse } from 'next/server';
import { isEeAvailable } from '@/lib/ee';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      edition: isEeAvailable() ? 'ee' : 'community',
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
