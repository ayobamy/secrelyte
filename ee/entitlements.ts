import type { PlanId } from '@/contracts/billing';

export type EeEntitlements = {
  edition: 'ee' | 'community';
  unlimitedShares: boolean;
  unlimitedRequests: boolean;
  engagements: boolean;
  auditExport: boolean;
  maxSeats: number;
};

export type EditionEnv = Readonly<Record<string, string | undefined>>;

export function isEeEnabled(env: EditionEnv = process.env): boolean {
  return env.SECRELYTE_EDITION !== 'community';
}

export function resolvePlanEntitlements(
  plan: PlanId,
  env: EditionEnv = process.env,
): EeEntitlements {
  if (!isEeEnabled(env)) {
    return {
      edition: 'community',
      unlimitedShares: false,
      unlimitedRequests: false,
      engagements: false,
      auditExport: false,
      maxSeats: 1,
    };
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
