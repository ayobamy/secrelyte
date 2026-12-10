import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { getClientEnv } from '@/lib/env';

/**
 * The caller's own Supabase session, read from the request cookies the browser client wrote.
 * Queries run as that user, so row-level security decides what they can read and write.
 */
export async function createServerSupabase() {
  const env = getClientEnv();
  const store = await cookies();
  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          // A refreshed session is written back on the response. Route handlers allow it.
          for (const { name, value, options } of list) store.set(name, value, options);
        },
      },
    },
  );
}
