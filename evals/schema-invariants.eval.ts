import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migrationsDir = 'supabase/migrations';
const files = readdirSync(migrationsDir)
  .filter((name) => name.endsWith('.sql'))
  .sort();

function read(name: string): string {
  return readFileSync(`${migrationsDir}/${name}`, 'utf8');
}

describe('schema invariants eval', () => {
  it('ships every numbered migration from the spec', () => {
    expect(files).toEqual([
      '0001_extensions_and_lockdown.sql',
      '0002_user_keys.sql',
      '0003_products.sql',
      '0004_secrets.sql',
      '0005_shared_links.sql',
      '0006_share_verifications.sql',
      '0007_audit_log.sql',
      '0008_consume_share.sql',
      '0009_atomic_password_rotation.sql',
      '0010_cleanup_jobs.sql',
      '0011_vault_key_rpcs.sql',
      '0012_service_role_user_keys.sql',
      '0013_store_signup_keys.sql',
      '0014_repair_legacy_json_wraps.sql',
      '0015_create_share.sql',
      '0016_share_access_and_revoke.sql',
      '0017_audit_append_and_verify.sql',
      '0018_secret_requests.sql',
      '0019_engagements.sql',
      '0020_user_plans.sql',
      '0021_leak_guard.sql',
      '0022_agent_grants.sql',
    ]);
  });

  it('never installs pgsodium', () => {
    for (const name of files) {
      expect(read(name)).not.toMatch(/CREATE EXTENSION(?:\s+IF NOT EXISTS)?\s+pgsodium/i);
    }
  });

  it('enables and forces RLS on every public table', () => {
    const sql = files.map(read).join('\n');
    const tables = [...sql.matchAll(/CREATE TABLE public\.(\w+)/g)].map((m) => m[1]);
    expect(tables.length).toBeGreaterThanOrEqual(6);
    for (const table of tables) {
      expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
      expect(sql).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY`);
    }
  });

  it('pins search_path on SECURITY DEFINER functions', () => {
    const sql = files.map(read).join('\n');
    const definers = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)/g)].map(
      (m) => m[1],
    );
    expect(definers).toEqual(
      expect.arrayContaining([
        'consume_share',
        'rotate_wrapped_keys',
        'audit_immutable',
        'get_own_keys',
        'ack_recovery_kit',
        'kdf_params_for_email',
        'store_signup_keys',
        'revoke_share',
        'list_own_shares',
        'verify_share_otp',
        'append_audit_event',
        'list_own_audit_chain',
        'create_secret_request',
        'list_own_secret_requests',
        'resolve_secret_request_by_token_hash',
        'submit_secret_request',
        'accept_secret_request',
        'revoke_secret_request',
        'create_engagement',
        'attach_engagement_item',
        'list_own_engagements',
        'end_engagement',
        'mark_engagement_item_rotated',
        'get_own_plan_usage',
        'set_user_plan_from_webhook',
        'upsert_guard_project',
        'list_own_guard_projects',
        'record_guard_event',
        'list_own_guard_events',
        'create_agent_grant',
        'list_own_agent_grants',
        'approve_agent_grant',
        'deny_agent_grant',
        'revoke_agent_grant',
        'revoke_all_active_agent_grants',
      ]),
    );
    expect(sql).toContain("SECURITY DEFINER\nSET search_path = ''");
    expect(sql).toContain("LANGUAGE plpgsql SET search_path = '' AS $$");
  });

  it('keeps the OWASP Argon2id floor in chk_kdf', () => {
    expect(read('0002_user_keys.sql')).toContain("(kdf_params->>'m')::int >= 19456");
  });

  it('does not grant consume_share to anon or authenticated', () => {
    const sql = read('0008_consume_share.sql');
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.consume_share(uuid) FROM PUBLIC, anon, authenticated',
    );
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.consume_share(uuid) TO service_role');
  });

  // A direct table write would skip every share cap; create_share is the only way in.
  it('writes shares through create_share only, as the signed-in user', () => {
    const sql = read('0015_create_share.sql');
    expect(sql).toContain('REVOKE INSERT, UPDATE ON public.shared_links FROM authenticated;');
    expect(sql).toMatch(/\) FROM PUBLIC, anon, service_role;/);
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.create_share\([^)]*\) TO authenticated;/,
    );
    expect(sql).toContain('pg_advisory_xact_lock');
    expect(sql).toContain('v_owner uuid := auth.uid()');
  });

  // Rolling 0015 back must leave sharing dark, not reopen direct writes to every signed-in user.
  it('never grants direct share writes back on rollback', () => {
    const rollback = readFileSync('supabase/rollbacks/0015_rollback.sql', 'utf8');
    // No GRANT statement at all, in any spelling (ON TABLE, ON ALL TABLES, unqualified names).
    const statements = rollback
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(statements).not.toMatch(/\bGRANT\b/i);
    expect(rollback).toContain('DROP FUNCTION IF EXISTS public.create_share');
  });

  it('grants revoke_share and list_own_shares only to authenticated and avoids GRANT in 0016 rollback', () => {
    const sql = read('0016_share_access_and_revoke.sql');
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.revoke_share\(uuid\)\s+FROM PUBLIC, anon, service_role;/,
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.revoke_share\(uuid\)\s+TO authenticated;/,
    );
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.list_own_shares\(\)\s+FROM PUBLIC, anon, service_role;/,
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.list_own_shares\(\)\s+TO authenticated;/,
    );

    const rollback = readFileSync('supabase/rollbacks/0016_rollback.sql', 'utf8');
    const statements = rollback
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(statements).not.toMatch(/\bGRANT\b/i);
    expect(rollback).toContain('DROP TABLE IF EXISTS public.share_sessions');
  });

  it('grants append_audit_event only to service_role and list_own_audit_chain only to authenticated', () => {
    const sql = read('0017_audit_append_and_verify.sql');
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.append_audit_event\([^)]*\)\s+FROM PUBLIC, anon, authenticated;/,
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.append_audit_event\([^)]*\)\s+TO service_role;/,
    );
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.list_own_audit_chain\(int\)\s+FROM PUBLIC, anon, service_role;/,
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.list_own_audit_chain\(int\)\s+TO authenticated;/,
    );
    expect(sql).toContain('pg_advisory_xact_lock');

    const rollback = readFileSync('supabase/rollbacks/0017_rollback.sql', 'utf8');
    const statements = rollback
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(statements).not.toMatch(/\bGRANT\b/i);
    expect(rollback).toContain('DROP FUNCTION IF EXISTS public.append_audit_event');
  });

  it('locks secret_requests behind SECURITY DEFINER RPCs and avoids GRANT in 0018 rollback', () => {
    const sql = read('0018_secret_requests.sql');
    expect(sql).toContain('REVOKE ALL ON public.secret_requests FROM PUBLIC, anon, authenticated;');
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.submit_secret_request(bytea, bytea) TO service_role;',
    );
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.create_secret_request(uuid, uuid, bytea, text, bytea, bytea, int) TO authenticated;',
    );
    expect(sql).toContain('pg_advisory_xact_lock');

    const rollback = readFileSync('supabase/rollbacks/0018_rollback.sql', 'utf8');
    const statements = rollback
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(statements).not.toMatch(/\bGRANT\b/i);
    expect(rollback).toContain('DROP TABLE IF EXISTS public.secret_requests');
  });

  it('locks engagements behind SECURITY DEFINER RPCs and avoids GRANT in 0019 rollback', () => {
    const sql = read('0019_engagements.sql');
    expect(sql).toContain('REVOKE ALL ON public.engagements FROM PUBLIC, anon, authenticated;');
    expect(sql).toContain(
      'REVOKE ALL ON public.engagement_items FROM PUBLIC, anon, authenticated;',
    );
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.end_engagement(uuid) TO authenticated;',
    );

    const rollback = readFileSync('supabase/rollbacks/0019_rollback.sql', 'utf8');
    const statements = rollback
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(statements).not.toMatch(/\bGRANT\b/i);
    expect(rollback).toContain('DROP TABLE IF EXISTS public.engagements');
  });

  it('locks user_plans behind service_role webhook RPC and avoids GRANT in 0020 rollback', () => {
    const sql = read('0020_user_plans.sql');
    expect(sql).toContain('REVOKE ALL ON public.user_plans FROM PUBLIC, anon, authenticated;');
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.set_user_plan_from_webhook(uuid, text, text, text, text, text, text, timestamptz, boolean) TO service_role;',
    );

    const rollback = readFileSync('supabase/rollbacks/0020_rollback.sql', 'utf8');
    const statements = rollback
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(statements).not.toMatch(/\bGRANT\b/i);
    expect(rollback).toContain('DROP TABLE IF EXISTS public.user_plans');
  });
});
