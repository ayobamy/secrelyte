import { z } from 'zod';
import type { PlanId } from './billing';

export const GuardActionTaken = z.enum(['blocked_commit', 'redacted_locally', 'blocked_paste']);
export type GuardActionTaken = z.infer<typeof GuardActionTaken>;

export const GuardProjectSlug = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9._-]*$/i, 'use letters, numbers, dots, underscores, or hyphens');

export const UpsertGuardProjectInput = z.object({
  productSlug: GuardProjectSlug,
  keysIndexed: z.number().int().min(0).max(50000),
  gitHookActive: z.boolean().default(true),
  claudeHookActive: z.boolean().default(true),
  codexHookActive: z.boolean().default(true),
  clipboardOptIn: z.boolean().default(false),
});
export type UpsertGuardProjectInput = z.infer<typeof UpsertGuardProjectInput>;

export const RecordGuardEventInput = z.object({
  projectSlug: GuardProjectSlug,
  sourceSurface: z.string().trim().min(1).max(120),
  matchedKeyName: z.string().trim().min(1).max(120),
  matchHashPrefix: z.string().regex(/^[0-9a-f]{8,16}$/, 'must be 8 to 16 lowercase hex characters'),
  actionTaken: GuardActionTaken,
});
export type RecordGuardEventInput = z.infer<typeof RecordGuardEventInput>;

export type GuardProjectDto = {
  id: string;
  productSlug: string;
  keysIndexed: number;
  gitHookActive: boolean;
  claudeHookActive: boolean;
  codexHookActive: boolean;
  clipboardOptIn: boolean;
  lastSyncedAt: string;
};

export type GuardEventDto = {
  id: string;
  projectSlug: string;
  sourceSurface: string;
  matchedKeyName: string;
  matchHashPrefix: string;
  actionTaken: GuardActionTaken;
  detectedAt: string;
};

export type GuardStateDto = {
  plan: PlanId;
  projectLimit: number | null;
  projects: GuardProjectDto[];
  events: GuardEventDto[];
  blockedThisMonth: number;
  gitBlockedThisMonth: number;
  agentBlockedThisMonth: number;
  totalKeysIndexed: number;
};
