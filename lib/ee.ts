import { existsSync } from 'node:fs';
import path from 'node:path';
import type { PlanId } from '@/contracts/billing';

export type EditionEntitlements = {
  edition: 'ee' | 'community';
  unlimitedShares: boolean;
  unlimitedRequests: boolean;
  engagements: boolean;
  auditExport: boolean;
  maxSeats: number;
};

const COMMUNITY_DEFAULTS: EditionEntitlements = {
  edition: 'community',
  unlimitedShares: false,
  unlimitedRequests: false,
  engagements: false,
  auditExport: false,
  maxSeats: 1,
};

/**
 * Checks whether the optional commercial `ee/` directory is present on disk
 * and not disabled via `SECRELYTE_EDITION=community`.
 *
 * Core has zero static imports into `ee/`, so deleting `ee/` leaves the
 * AGPL-3.0 core buildable and runnable with community defaults.
 */
export type EditionEnv = Readonly<Record<string, string | undefined>>;

export function isEeAvailable(
  rootDir: string = process.cwd(),
  env: EditionEnv = process.env,
): boolean {
  if (env.SECRELYTE_EDITION === 'community') return false;
  return (
    existsSync(path.join(rootDir, 'ee', 'LICENSE')) &&
    existsSync(path.join(rootDir, 'ee', 'entitlements.ts'))
  );
}

/**
 * Resolves server-side entitlements for a plan without statically importing
 * `ee/`. Database-level quotas remain enforced inside Postgres SECURITY DEFINER
 * functions (`create_share`, `create_secret_request`, `get_own_plan_usage`).
 */
export function getEditionEntitlements(
  plan: PlanId,
  options?: { rootDir?: string; env?: EditionEnv },
): EditionEntitlements {
  const rootDir = options?.rootDir ?? process.cwd();
  const env = options?.env ?? process.env;

  if (!isEeAvailable(rootDir, env)) {
    return { ...COMMUNITY_DEFAULTS };
  }

  switch (plan) {
    case 'pro':
    case 'founding_pro':
      return {
        edition: 'ee',
        unlimitedShares: true,
        unlimitedRequests: true,
        engagements: false,
        auditExport: true,
        maxSeats: 1,
      };
    case 'studio':
      return {
        edition: 'ee',
        unlimitedShares: true,
        unlimitedRequests: true,
        engagements: true,
        auditExport: true,
        maxSeats: 5,
      };
    case 'team':
      return {
        edition: 'ee',
        unlimitedShares: true,
        unlimitedRequests: true,
        engagements: true,
        auditExport: true,
        maxSeats: 25,
      };
    case 'free':
    default:
      return {
        edition: 'ee',
        unlimitedShares: false,
        unlimitedRequests: false,
        engagements: false,
        auditExport: false,
        maxSeats: 1,
      };
  }
}
