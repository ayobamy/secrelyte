import { describe, expect, it } from 'vitest';
import { isEeEnabled, resolvePlanEntitlements } from './entitlements';

describe('ee entitlements', () => {
  it('enables ee edition by default and disables when SECRELYTE_EDITION=community', () => {
    expect(isEeEnabled({})).toBe(true);
    expect(isEeEnabled({ SECRELYTE_EDITION: 'community' })).toBe(false);
  });

  it('resolves free, pro, founding_pro, studio, and team entitlements', () => {
    expect(resolvePlanEntitlements('free', {})).toEqual({
      edition: 'ee',
      unlimitedShares: false,
      unlimitedRequests: false,
      engagements: false,
      auditExport: false,
      maxSeats: 1,
    });

    expect(resolvePlanEntitlements('pro', {})).toEqual({
      edition: 'ee',
      unlimitedShares: true,
      unlimitedRequests: true,
      engagements: false,
      auditExport: true,
      maxSeats: 1,
    });

    expect(resolvePlanEntitlements('founding_pro', {})).toEqual(resolvePlanEntitlements('pro', {}));

    expect(resolvePlanEntitlements('studio', {})).toEqual({
      edition: 'ee',
      unlimitedShares: true,
      unlimitedRequests: true,
      engagements: true,
      auditExport: true,
      maxSeats: 5,
    });

    expect(resolvePlanEntitlements('team', {})).toEqual({
      edition: 'ee',
      unlimitedShares: true,
      unlimitedRequests: true,
      engagements: true,
      auditExport: true,
      maxSeats: 25,
    });
  });

  it('falls back to community edition when SECRELYTE_EDITION=community', () => {
    expect(resolvePlanEntitlements('studio', { SECRELYTE_EDITION: 'community' })).toEqual({
      edition: 'community',
      unlimitedShares: false,
      unlimitedRequests: false,
      engagements: false,
      auditExport: false,
      maxSeats: 1,
    });
  });
});
