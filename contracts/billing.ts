import { z } from 'zod';

export const PlanId = z.enum(['free', 'pro', 'studio', 'team', 'founding_pro']);
export type PlanId = z.infer<typeof PlanId>;

export const CheckoutPlanInput = z.object({
  plan: z.enum(['pro', 'studio', 'founding_pro']),
});
export type CheckoutPlanInput = z.infer<typeof CheckoutPlanInput>;

export type BillingStatusDto = {
  plan: PlanId;
  status: 'active' | 'past_due' | 'canceled';
  billingInterval: 'monthly' | 'yearly';
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  sharesUsedMonth: number;
  sharesLimit: number | null;
  requestsUsedMonth: number;
  requestsLimit: number | null;
  periodResetsAt: string;
  checkoutConfigured: boolean;
  portalUrl: string | null;
};
