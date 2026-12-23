import { z } from 'zod';

export const AgentGrantStatus = z.enum(['pending', 'approved', 'denied', 'revoked', 'expired']);
export type AgentGrantStatus = z.infer<typeof AgentGrantStatus>;

export const AgentGrantApprovalSource = z.enum(['web', 'mobile_pwa', 'cli']);
export type AgentGrantApprovalSource = z.infer<typeof AgentGrantApprovalSource>;

export const CreateAgentGrantInput = z.object({
  agentName: z.string().trim().min(1).max(64),
  projectSlug: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9._-]*$/i, 'use letters, numbers, dots, underscores, or hyphens'),
  keyNames: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(120)
        .regex(/^[A-Z0-9_.-]+$/i, 'use key names only, never secret values'),
    )
    .min(1)
    .max(20),
  leaseMinutes: z.number().int().min(5).max(60).default(15),
});
export type CreateAgentGrantInput = z.infer<typeof CreateAgentGrantInput>;

export const ApproveAgentGrantInput = z.object({
  approvalSource: AgentGrantApprovalSource.default('web'),
});
export type ApproveAgentGrantInput = z.infer<typeof ApproveAgentGrantInput>;

export type AgentGrantDto = {
  id: string;
  agentName: string;
  projectSlug: string;
  keyNames: string[];
  status: AgentGrantStatus;
  leaseMinutes: number;
  approvalExpiresAt: string;
  approvedAt: string | null;
  leaseExpiresAt: string | null;
  revokedAt: string | null;
  approvalSource: AgentGrantApprovalSource | null;
  createdAt: string;
};

export type AgentGrantsStateDto = {
  grants: AgentGrantDto[];
  activeCount: number;
  pendingCount: number;
};
