#!/usr/bin/env node
/**
 * Secrelyte zero-knowledge MCP handle server (stdio JSON-RPC 2.0).
 *
 * Returns credential handles (`secrelyte://handle/<project>/<keyName>`) and
 * never exposes plaintext secret values to any LLM or MCP client.
 *
 * Supported MCP methods:
 *   - initialize
 *   - tools/list
 *   - tools/call (`list_credential_handles`, `propose_agent_grant`)
 */

import { createInterface } from 'node:readline';

const SERVER_INFO = {
  name: 'secrelyte-mcp',
  version: '0.1.0',
};

const TOOLS = [
  {
    name: 'list_credential_handles',
    description:
      'List opaque credential handles for a Secrelyte project. Returns key names and handles only, never plaintext secret values.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'Project slug, e.g. acme-api' },
        keys: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional key names to format as handles',
        },
      },
      required: ['project'],
    },
  },
  {
    name: 'propose_agent_grant',
    description:
      'Propose a time-boxed, process-scoped credential lease requiring explicit human approval in Secrelyte. Never returns secret values.',
    inputSchema: {
      type: 'object',
      properties: {
        agentName: { type: 'string' },
        project: { type: 'string' },
        keyNames: { type: 'array', items: { type: 'string' } },
        leaseMinutes: { type: 'integer', minimum: 5, maximum: 60 },
      },
      required: ['agentName', 'project', 'keyNames'],
    },
  },
];

export function handleMcpRequest(msg) {
  const id = msg?.id ?? null;
  const method = msg?.method;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: TOOLS },
    };
  }

  if (method === 'tools/call') {
    const name = msg?.params?.name;
    const args = msg?.params?.arguments ?? {};

    if (name === 'list_credential_handles') {
      const project = String(args.project ?? '').trim();
      if (!project || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(project)) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'Invalid project slug' },
        };
      }
      const keys = Array.isArray(args.keys)
        ? args.keys.map((k) => String(k).trim()).filter(Boolean)
        : [];
      const handles = keys.map((keyName) => ({
        keyName,
        handle: `secrelyte://handle/${project}/${keyName}`,
        valueIncluded: false,
      }));
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                project,
                mode: 'handles_only',
                valuesIncluded: false,
                handles,
              }),
            },
          ],
        },
      };
    }

    if (name === 'propose_agent_grant') {
      const agentName = String(args.agentName ?? '').trim();
      const project = String(args.project ?? '').trim();
      const keyNames = Array.isArray(args.keyNames)
        ? args.keyNames.map((k) => String(k).trim()).filter(Boolean)
        : [];
      const leaseMinutes = Number.isInteger(args.leaseMinutes)
        ? Math.min(60, Math.max(5, args.leaseMinutes))
        : 15;

      if (!agentName || !project || keyNames.length === 0) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'agentName, project, and keyNames are required' },
        };
      }

      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'approval_required',
                approvalWindowSeconds: 300,
                leaseMinutes,
                agentName,
                project,
                keyNames,
                valuesIncluded: false,
                cliCommand: `secrelyte run --project ${project} -- <command>`,
              }),
            },
          ],
        },
      };
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unknown tool: ${String(name)}` },
    };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${String(method)}` },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const req = JSON.parse(trimmed);
      const res = handleMcpRequest(req);
      process.stdout.write(`${JSON.stringify(res)}\n`);
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`,
      );
    }
  });
}
