# Contributing to Secrelyte

Thank you for helping improve Secrelyte. This repository is open-core: the core
application is licensed under `AGPL-3.0-only` ([LICENSE](./LICENSE)) and
commercial features under `ee/` are source-visible under
[ee/LICENSE](./ee/LICENSE).

## Developer Certificate of Origin (DCO) and License Grant

Every commit in a pull request must include a `Signed-off-by` trailer (use
`git commit -s`), certifying the Developer Certificate of Origin (v1.1):

```text
Signed-off-by: Your Name <you@example.com>
```

By submitting a contribution to this repository, you certify that:

1. You have the right to submit the contribution under the DCO v1.1 terms
   (https://developercertificate.org/).
2. You grant Secrelyte a perpetual, worldwide, non-exclusive, royalty-free,
   irrevocable copyright and patent license to use, reproduce, modify,
   distribute, and sublicense your contribution in both the AGPL-3.0 core and
   Secrelyte's commercial cloud and `ee/` distributions.

This dual-licensing grant allows outside fixes and improvements to ship in both
the open-source community release and the hosted service.

## Architectural Rules

- **Zero-knowledge invariant:** No plaintext secret, master password, recovery
  phrase, or vault key may ever leave the browser or appear in logs, error
  messages, or telemetry.
- **Crypto isolation:** `libsodium-wrappers-sumo` may only be imported inside
  `services/crypto`. `services/crypto` requires 100% branch coverage.
- **Open-core boundary:** Core modules (`services/`, `contracts/`, `lib/`) must
  never statically import from `ee/`. Deleting `ee/` must still build and pass
  core tests cleanly.

## Verification Before Opening a Pull Request

Run the local verification gates before pushing:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm check:crypto
pnpm check:eslint-boundary
pnpm test
pnpm test:crypto
```

## Security Disclosures

Do not open public issues for security vulnerabilities. Follow the disclosure
instructions published at `/.well-known/security.txt` (source in
`public/.well-known/security.txt`).
