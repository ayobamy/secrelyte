import { describe, expect, it } from 'vitest';
import { handleMcpRequest } from './secrelyte-mcp.mjs';

describe('secrelyte-mcp handle server', () => {
  it('lists tools and returns opaque handles without secret values', () => {
    const listRes = handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(listRes.result?.tools?.map((t: { name: string }) => t.name)).toEqual([
      'list_credential_handles',
      'propose_agent_grant',
    ]);

    const handleRes = handleMcpRequest({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'list_credential_handles',
        arguments: { project: 'acme-api', keys: ['STRIPE_SECRET_KEY', 'RESEND_API_KEY'] },
      },
    });
    const parsed = JSON.parse(handleRes.result?.content?.[0]?.text ?? '{}');
    expect(parsed.mode).toBe('handles_only');
    expect(parsed.valuesIncluded).toBe(false);
    expect(parsed.handles).toEqual([
      {
        keyName: 'STRIPE_SECRET_KEY',
        handle: 'secrelyte://handle/acme-api/STRIPE_SECRET_KEY',
        valueIncluded: false,
      },
      {
        keyName: 'RESEND_API_KEY',
        handle: 'secrelyte://handle/acme-api/RESEND_API_KEY',
        valueIncluded: false,
      },
    ]);
  });

  it('proposes a time-boxed agent grant requiring explicit human approval', () => {
    const res = handleMcpRequest({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'propose_agent_grant',
        arguments: {
          agentName: 'Codex CLI',
          project: 'acme-api',
          keyNames: ['STRIPE_SECRET_KEY'],
          leaseMinutes: 15,
        },
      },
    });
    const parsed = JSON.parse(res.result?.content?.[0]?.text ?? '{}');
    expect(parsed.status).toBe('approval_required');
    expect(parsed.approvalWindowSeconds).toBe(300);
    expect(parsed.leaseMinutes).toBe(15);
    expect(parsed.valuesIncluded).toBe(false);
  });
});
