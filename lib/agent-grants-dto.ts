import type { AgentGrantDto } from '@/contracts/agent-grants';

export function mapAgentGrantRow(r: Record<string, unknown>): AgentGrantDto {
  return {
    id: String(r.id),
    agentName: String(r.agent_name),
    projectSlug: String(r.project_slug),
    keyNames: Array.isArray(r.key_names) ? r.key_names.map(String) : [],
    status: String(r.status) as AgentGrantDto['status'],
    leaseMinutes: Number(r.lease_minutes ?? 15),
    approvalExpiresAt: new Date(String(r.approval_expires_at)).toISOString(),
    approvedAt: r.approved_at ? new Date(String(r.approved_at)).toISOString() : null,
    leaseExpiresAt: r.lease_expires_at ? new Date(String(r.lease_expires_at)).toISOString() : null,
    revokedAt: r.revoked_at ? new Date(String(r.revoked_at)).toISOString() : null,
    approvalSource: r.approval_source
      ? (String(r.approval_source) as AgentGrantDto['approvalSource'])
      : null,
    createdAt: new Date(String(r.created_at)).toISOString(),
  };
}
