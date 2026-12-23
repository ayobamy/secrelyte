#!/usr/bin/env node
/**
 * Secrelyte exact-match leak guard CLI.
 *
 * Scans staged git diffs, agent tool outputs, or stdin against a local
 * HMAC-SHA-256 hash index exported from the browser vault. Never writes or
 * prints matched plaintext secret values.
 *
 * Usage:
 *   node scripts/secrelyte-guard.mjs scan --index <path> --key <path> [--file <path>] [--redact]
 *   node scripts/secrelyte-guard.mjs status --index <path>
 *   node scripts/secrelyte-guard.mjs install --project <slug> [--git] [--claude] [--codex]
 */

import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

function fromBase64Url(input) {
  const padded = input.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function hmacHex(keyBuf, text) {
  return createHmac('sha256', keyBuf).update(text, 'utf8').digest('hex');
}

function extractCandidates(text, knownLengths) {
  if (!text || knownLengths.size === 0) return [];
  const candidates = new Set();
  const consider = (raw) => {
    if (knownLengths.has(raw.length)) candidates.add(raw);
    const stripped = raw.replace(/^['"`]+|['"`,;)]+$/g, '');
    if (stripped.length !== raw.length && knownLengths.has(stripped.length)) {
      candidates.add(stripped);
    }
  };

  for (const line of text.split(/\r?\n/)) {
    const trimmedLine = line.trim();
    if (trimmedLine) consider(trimmedLine);
    for (const tok of line.split(/[\s"'`,;()[\]{}<>]+/)) {
      if (!tok) continue;
      consider(tok);
      if ((tok.startsWith('+') || tok.startsWith('-')) && tok.length > 1) {
        consider(tok.slice(1));
      }
      const eqIdx = tok.indexOf('=');
      if (eqIdx > 0 && eqIdx < tok.length - 1) consider(tok.slice(eqIdx + 1));
      const colonIdx = tok.indexOf(':');
      if (colonIdx > 0 && colonIdx < tok.length - 1) consider(tok.slice(colonIdx + 1));
    }
  }
  return [...candidates];
}

function parseFlags(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const name = arg.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[name] = true;
      } else {
        flags[name] = next;
        i += 1;
      }
    }
  }
  return flags;
}

function readStdin() {
  return readFileSync(0, 'utf8');
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);
  const defaultDir = path.join(homedir(), '.config', 'secrelyte');
  const indexPath =
    typeof flags.index === 'string' ? flags.index : path.join(defaultDir, 'guard-hashes.json');
  const keyPath = typeof flags.key === 'string' ? flags.key : path.join(defaultDir, 'guard.key');

  if (cmd === 'status') {
    if (!existsSync(indexPath)) {
      console.error(`Index not found at ${indexPath}`);
      process.exit(1);
    }
    const parsed = JSON.parse(readFileSync(indexPath, 'utf8'));
    console.log(
      JSON.stringify({
        ok: true,
        version: parsed.version,
        algorithm: parsed.algorithm,
        keyCount: parsed.keyCount,
        projectCount: parsed.projectCount,
        generatedAt: parsed.generatedAt,
      }),
    );
    return;
  }

  if (cmd === 'install') {
    const project = typeof flags.project === 'string' ? flags.project : 'default-project';
    const hooks = [];
    if (flags.git) hooks.push('git pre-commit (.git/hooks/pre-commit)');
    if (flags.claude) hooks.push('Claude Code PostToolUse redaction hook');
    if (flags.codex) hooks.push('Codex tool-output redaction hook');
    if (hooks.length === 0) hooks.push('git pre-commit (.git/hooks/pre-commit)');

    console.log(`Secrelyte Leak Guard setup for project: ${project}`);
    console.log(`Index path: ${indexPath}`);
    console.log(`Key path:   ${keyPath}`);
    console.log(`Hooks:      ${hooks.join(', ')}`);
    console.log('');
    console.log('# .git/hooks/pre-commit');
    console.log('git diff --cached | node scripts/secrelyte-guard.mjs scan');
    return;
  }

  if (cmd === 'scan') {
    if (!existsSync(indexPath) || !existsSync(keyPath)) {
      console.error('Missing guard index or key file. Export both from /leak-guard first.');
      process.exit(2);
    }
    const index = JSON.parse(readFileSync(indexPath, 'utf8'));
    const keyBuf = fromBase64Url(readFileSync(keyPath, 'utf8'));
    const text = typeof flags.file === 'string' ? readFileSync(flags.file, 'utf8') : readStdin();

    const byHmac = new Map();
    const lengths = new Set();
    for (const entry of index.entries ?? []) {
      byHmac.set(entry.hmacHex, entry);
      lengths.add(entry.valueLength);
    }

    const candidates = extractCandidates(text, lengths);
    const hits = [];
    const seen = new Set();
    for (const candidate of candidates) {
      const digest = hmacHex(keyBuf, candidate);
      const entry = byHmac.get(digest);
      if (entry) {
        hits.push({ token: candidate, entry });
        seen.add(entry.hmacHex);
      }
    }

    if (flags.redact) {
      let output = text;
      hits.sort((a, b) => b.token.length - a.token.length);
      for (const { token, entry } of hits) {
        output = output.split(token).join(`[REDACTED:${entry.keyName}]`);
      }
      process.stdout.write(output);
      return;
    }

    if (hits.length > 0) {
      const unique = [...seen].map((h) => byHmac.get(h));
      for (const u of unique) {
        console.error(
          `BLOCKED: matched vault key ${u.keyName} (${u.product}) [hash:${u.hmacHex.slice(0, 12)}]`,
        );
      }
      process.exit(1);
    }

    console.log('OK: zero vault secret matches found.');
    return;
  }

  console.error('Usage: secrelyte-guard <scan|status|install> [options]');
  process.exit(2);
}

main();
