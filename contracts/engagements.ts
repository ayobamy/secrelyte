import { z } from 'zod';
import { Uuid } from './primitives';

export const PROVIDER_ROTATION_URLS: Record<string, string> = {
  Stripe: 'https://dashboard.stripe.com/apikeys',
  Supabase: 'https://supabase.com/dashboard/projects',
  GitHub: 'https://github.com/settings/tokens',
  Resend: 'https://resend.com/api-keys',
  Vercel: 'https://vercel.com/account/tokens',
  Postgres: 'https://supabase.com/dashboard/projects',
  OpenAI: 'https://platform.openai.com/api-keys',
};

export const CreateEngagementInput = z.object({
  id: Uuid,
  name: z.string().trim().min(1).max(120),
  clientLabel: z.string().trim().min(1).max(120),
});
export type CreateEngagementInput = z.infer<typeof CreateEngagementInput>;

export const AttachEngagementItemInput = z.object({
  itemType: z.enum(['share', 'request']),
  itemId: Uuid,
  keyLabel: z.string().trim().min(1).max(120),
  providerLabel: z.string().trim().min(1).max(60).default('Other'),
});
export type AttachEngagementItemInput = z.infer<typeof AttachEngagementItemInput>;

export const MarkRotatedInput = z.object({
  engagementItemId: Uuid,
});
export type MarkRotatedInput = z.infer<typeof MarkRotatedInput>;

export type EngagementItemDto = {
  id: string;
  itemType: 'share' | 'request';
  itemId: string;
  keyLabel: string;
  providerLabel: string;
  rotatedAt: string | null;
  createdAt: string;
  viewCount: number;
  revokedAt: string | null;
  expiresAt: string | null;
};

export type EngagementDto = {
  id: string;
  name: string;
  clientLabel: string;
  status: 'active' | 'ended';
  endedAt: string | null;
  createdAt: string;
  items: EngagementItemDto[];
};
