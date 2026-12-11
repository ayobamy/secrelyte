/**
 * Landing and /security copy, kept as data so the honesty and voice rules can be checked by
 * tests instead of by eye. Every capability carries a status. Live means it ships today; Next
 * means it is designed and not shipped, and the page must say so wherever it appears.
 *
 * The only factual claims allowed here are the ones in the security docs: the threat model
 * (section 7), the security promises and ADR-0004. Copy follows the Figma file (Desktop 1440,
 * Mobile 390 and Desktop Security frames). Where the mobile frame words a line differently,
 * the mobile wording sits next to the desktop one as `mobile*`.
 */

export type Status = 'live' | 'next';

/** The capability ledger. Tests pin these lists; a capability may not drift between them. */
export const LIVE_CAPABILITIES = [
  'signup',
  'recovery-kit',
  'client-side-encryption',
  'masked-reveal',
  'idle-lock',
  'password-change',
] as const;

export const NEXT_CAPABILITIES = [
  'share-links',
  'recipient-verification',
  'open-notifications',
  'revocation',
  'claude-interface',
] as const;

export type Capability = (typeof LIVE_CAPABILITIES)[number] | (typeof NEXT_CAPABILITIES)[number];

/** A sample value for the demo vault. Not a credential; it fails every real key format. */
export const DEMO_SECRET = 'sk_live_demo_4eQx9mT2wLc7Rk8v';
export const DEMO_KEY_NAME = 'STRIPE_SECRET_KEY';
export const DEMO_RECIPIENT = 'dana@agency.com';
/** Truncated ciphertext and nonce, as the mock frames print them. */
export const DEMO_CIPHER = '7c2e91f40ad8b3e6…';
export const DEMO_NONCE = '8a4f21c0e917b5d3…';

/** The public repository the evidence links point into. */
export const REPO = {
  label: 'github.com/ayobamy/secrelyte',
  href: 'https://github.com/ayobamy/secrelyte',
  blob: 'https://github.com/ayobamy/secrelyte/blob/main/',
  tree: 'https://github.com/ayobamy/secrelyte/tree/main/',
} as const;

/** Live capabilities, stated once under the hero. Parameters live in the guarantee section. */
export const LIVE_STRIP = [
  'Re-masks after 30s',
  'Locks after 15 min idle',
  '24-word recovery kit',
  'No third-party scripts on vault pages',
] as const;

/** The same strip on a phone: two short lines instead of four items. */
export const LIVE_STRIP_MOBILE = [
  'Re-masks after 30s. Locks after 15 min idle.',
  '24-word recovery kit. Zero third-party scripts.',
] as const;

export const LIVE_TODAY_LABEL = 'today';

/** The hero's vault frame. */
export const HERO_PREVIEW = {
  crumbRoot: 'Vault',
  crumbProduct: 'Stripe',
  masked: '3 keys masked',
  revealed: '1 value on screen. Esc hides it now.',
  productsLabel: 'Products',
  products: [
    { name: 'Stripe', keys: 3 },
    { name: 'Postgres', keys: 2 },
    { name: 'Resend', keys: 1 },
  ],
  environment: 'production',
  version: 'v3',
  otherKeys: [
    { name: 'STRIPE_WEBHOOK_SECRET', version: 'v1' },
    { name: 'STRIPE_RESTRICTED_KEY', version: 'v2' },
  ],
  reveal: 'Reveal for 30s',
  revealShort: 'Reveal',
  hide: 'Hide now',
  server: {
    title: 'Server record',
    mobileTitle: 'On our server',
    badge: 'Ciphertext only',
    rows: [
      ['Key', DEMO_KEY_NAME],
      ['Value', '7c2e91f40ad8…'],
      ['Vault key', 'Wrapped locally'],
    ],
    mobileRows: [
      ['key_name', DEMO_KEY_NAME],
      ['ciphertext', '7c2e91f40ad8b3e6...'],
    ],
  },
  caption: 'A working preview of a Secrelyte vault. Reveal shows one sample value for 30 seconds.',
} as const;

/** Chapter 2: what the browser does, and the request that leaves it. */
export const GUARANTEE = {
  title: 'Your password stays in the browser.',
  lead: 'The server only sees a derived login key, product names, and key names. Never your password or secret values.',
  mobileLead: 'The server holds no key to open it. Only ciphertext crosses.',
  browserTitle: 'In your browser',
  browserNote: 'Local memory only',
  steps: [
    { id: 'password', title: 'Master password', detail: 'Never leaves device', tag: 'Input' },
    {
      id: 'argon2id',
      title: 'Argon2id',
      detail: '64 MiB, 3 iterations in Web Worker',
      tag: 'KDF',
    },
    {
      id: 'hkdf',
      title: 'HKDF key split',
      detail: 'Login key + local encryption key',
      tag: 'Derived',
    },
    {
      id: 'seal',
      title: 'XChaCha20-Poly1305',
      detail: 'Seals secret & wraps X25519 keys',
      tag: 'AEAD',
    },
  ],
  capabilityLabel: 'Server decryption capability',
  capability: 'None (holds no key)',
  requestTitle: 'Outbound request',
  endpoint: 'POST /rest/v1/secrets',
  requestStatus: '201 Created',
  requestRows: [
    ['key_name', DEMO_KEY_NAME],
    ['nonce', DEMO_NONCE],
    ['ciphertext', DEMO_CIPHER],
  ],
  mobileRequestLines: [
    'key_name    STRIPE_SECRET_KEY',
    'nonce       8a4f21c0e917b5d3...',
    'ciphertext  7c2e91f40ad8b3e6...',
  ],
  policyTitle: 'Vault response policy (CSP)',
  policyGrade: 'Grade A',
  policy: [
    ['default-src', 'none'],
    ['script-src', 'nonce only'],
    ['third-party', 'blocked'],
  ],
  mobilePolicy: 'CSP Grade A: default-src none, nonce scripts only',
} as const;

export type HowStep = {
  id: 'pick' | 'reveal' | 'send' | 'watch';
  n: string;
  name: string;
  status: Status;
  capability: Capability;
  title: string;
  body: string;
  /** The one-line product moment the mobile frame shows instead of the full mock. */
  mobileSummary?: string;
  mobileBody?: string;
};

export const HOW = {
  steps: [
    {
      id: 'pick',
      n: '01',
      name: 'Pick',
      status: 'live',
      capability: 'client-side-encryption',
      title: 'Name the product, pick the key.',
      body: 'Your vault lists products and key names. Values stay ciphertext until you ask to see one.',
      mobileBody: 'Values stay ciphertext until you ask to see a value.',
    },
    {
      id: 'reveal',
      n: '02',
      name: 'Reveal',
      status: 'live',
      capability: 'masked-reveal',
      title: 'One value at a time, for 30 seconds.',
      body: 'Reveal decrypts on your device with a visible countdown. At 30 seconds it masks itself again.',
    },
    {
      id: 'send',
      n: '03',
      name: 'Send',
      status: 'next',
      capability: 'share-links',
      title: 'A link that expires, with a view limit.',
      body: 'Share links will expire and carry a view limit. The recipient proves the inbox with a code first.',
      mobileSummary: 'Recipient: dana@agency.com (24 hours, 3 views)',
    },
    {
      id: 'watch',
      n: '04',
      name: 'Watch',
      status: 'next',
      capability: 'open-notifications',
      title: 'Know when it opens. Revoke at any time.',
      body: 'You will be notified when a link opens, and you can revoke it at any time.',
      mobileSummary: 'Secret viewed 2m ago (1 of 3 views used)',
    },
  ] satisfies HowStep[],
} as const;

/** Chapter 3: the two steps that ship today. */
export const LIVE_TODAY = {
  title: 'Pick and reveal.',
  continuation: 'Built for daily vault work.',
  lead: 'Both ship today. Every value stays ciphertext until you explicitly unmask one.',
} as const;

/** Chapter 4: the two steps that are Next. */
export const COMING_NEXT = {
  title: 'Send and watch.',
  continuation: 'Designed next, labelled plainly.',
  lead: 'Share links and open alerts are Next, not shipped yet. When they land, every link carries an expiry, view limit, and inbox check.',
} as const;

/** The Pick mock: a product filter over sealed key names. */
export const PICK_DEMO = {
  filterLabel: 'Filter by product',
  all: 'All',
  sealed: 'Sealed',
  products: [
    {
      name: 'Stripe',
      keys: [
        DEMO_KEY_NAME,
        'STRIPE_WEBHOOK_SECRET',
        'STRIPE_RESTRICTED_KEY',
        'STRIPE_PUBLISHABLE_KEY',
      ],
    },
    { name: 'Postgres', keys: ['DATABASE_URL', 'DIRECT_URL'] },
    { name: 'Resend', keys: ['RESEND_API_KEY'] },
  ],
  picked: '7c2e91f4…',
  mobilePicked: '7c2e91f4...',
} as const;

export const REVEAL_DEMO = {
  left: '28s left',
  masked: 'Masked',
  maskedKeys: ['STRIPE_WEBHOOK_SECRET', 'STRIPE_RESTRICTED_KEY'],
  mobileLine: 'sk_live_demo_4eQx9mT2...   28s left',
} as const;

export const SEND_DEMO = {
  title: 'Share secret',
  rows: [
    ['Recipient', DEMO_RECIPIENT],
    ['Expires', '24 hours'],
    ['View limit', '3 views'],
    ['Verification', 'Email code'],
  ],
} as const;

export const WATCH_DEMO = {
  revoke: 'Revoke',
  revoked: 'Preview only. Revocation is Next, so nothing changed.',
  events: [
    { title: 'Secret viewed', detail: '1 of 3 views used', when: '2m ago', latest: true },
    { title: 'Inbox verified', detail: '6-digit code matched', when: '3m ago', latest: false },
    { title: 'Link created', detail: 'Expires in 22 hours', when: '2h ago', latest: false },
  ],
} as const;

/**
 * The assistant interface: plain-language requests routed through an AI assistant. It is Next.
 * The copy names no vendor or model and claims nothing about which assistants will work. The
 * export and capability id keep their original names so the ledger tests stay as they are.
 */
export const CLAUDE = {
  status: 'next' as Status,
  capability: 'claude-interface' as Capability,
  title: 'Ask in plain language.',
  continuation: 'Your AI assistant sees names, never values.',
  lead: 'This part is Next, not live. When it ships, your assistant proposes each action as a card, and nothing runs until you confirm it.',
  request: 'Send the Stripe keys to dana@agency.com for 24 hours',
  recipient: DEMO_RECIPIENT,
  keys: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
  cardTitle: 'Share 2 secrets from Stripe',
  awaiting: 'Awaiting confirmation',
  rows: {
    secrets: 'Secrets',
    recipient: 'Recipient',
    access: 'Access',
    accessValue: '24 hours, up to 3 views',
  },
  cancel: 'Cancel',
  confirm: 'Confirm share',
  cancelled: 'Cancelled. Nothing was sent.',
  confirmed: 'Preview only. The assistant interface is Next, so nothing was sent.',
  again: 'Show the card again',
  visibleTitle: 'Visible to assistant',
  visibleBadge: 'Zero secret values',
  visible: [
    ['Product name', 'Stripe'],
    ['Key names', '2 readable identifiers'],
    ['Recipient', DEMO_RECIPIENT],
  ],
  valuesLabel: 'Secret values',
  valuesValue: 'Never sent',
  footnote: 'Routing needs names only. Decryption keys stay inside your vault.',
  mobileProposed: ['Proposed: Share 2 keys', 'dana@agency.com (24h, 3 views)'],
  mobileVisibleTitle: 'Visible to assistant (zero values)',
  mobileVisible: [
    'Product: Stripe',
    'Keys: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET',
    'Secret values: Never sent',
  ],
} as const;

export type EvidenceCard = {
  title: string;
  /** The landing ledger's line. */
  body: string;
  /** The /security ledger's line, where it differs. */
  securityBody: string;
  /** The phone ledger's shorter title. */
  mobileTitle: string;
  /** Repository path the row links to. A trailing slash links a directory. */
  file: string;
  /** How a visitor checks it, on /security. */
  check: string;
};

export const EVIDENCE = {
  title: 'The guarantee is tested, not promised.',
  /** Where the desktop frame breaks the title. */
  titleLines: ['The guarantee is tested,', 'not promised.'] as [string, string],
  lead: 'Four checks that run in CI or on every page. The repo is public so you can audit each file yourself.',
  cards: [
    {
      title: 'A real browser looks for the plaintext.',
      body: 'CI runs signup, store and reveal end to end, then checks outgoing requests for the secret.',
      securityBody:
        'CI runs signup, store and reveal end to end, then checks outgoing requests for the secret.',
      mobileTitle: 'Browser checks outgoing requests for plaintext',
      file: 'e2e/no-plaintext-egress.spec.ts',
      check:
        'Store a secret with DevTools open and read the request body. Only ciphertext crosses.',
    },
    {
      title: 'Row-level security, forced on every Postgres table.',
      body: 'Tested in CI as a real second user, not with the service key.',
      securityBody: 'Tested in CI as a real second user, not with the service key.',
      mobileTitle: 'RLS forced on every Postgres table',
      file: 'supabase/tests/02_rls.sql',
      check:
        'Verified in CI: a second authenticated user fails the build if it can read any of your rows.',
    },
    {
      title: '100% branch coverage on the crypto module.',
      body: 'Its outputs are pinned by frozen test vectors and fail the build below 100%.',
      securityBody: 'Its outputs are pinned by frozen test vectors.',
      mobileTitle: '100% branch coverage on crypto module',
      file: 'services/crypto/',
      check: 'Verified in CI: the crypto suite fails the build below 100% branch coverage.',
    },
    {
      title: 'No third-party scripts on vault pages.',
      body: 'A strict Content-Security-Policy decides what may run where secrets are decrypted.',
      securityBody:
        'A strict Content-Security-Policy decides what may run where secrets are decrypted.',
      mobileTitle: 'Strict CSP on vault pages',
      file: 'lib/security-headers.ts',
      check:
        'Open /vault and read the Content-Security-Policy response header. Only nonce-matched scripts may run.',
    },
  ] satisfies EvidenceCard[],
  ciLabel: 'CI workflow:',
  ciFile: '.github/workflows/ci.yml',
} as const;

/** The page that holds the full proof, every limit and every answer. */
export const SECURITY_PAGE = {
  href: '/security',
  badge: 'Open core security architecture · AGPL-3.0',
  title: 'Inspect the code. Verify every security promise.',
  lead: 'All vault cryptography, RLS policies, and plaintext-egress tests live in the public AGPL-3.0 core repository.',
  topCards: [
    {
      badge: 'Planned · Funded by Founding Pro',
      title: 'Third-party crypto review',
      body: 'An independent third-party audit of our key hierarchy, Argon2id/HKDF, and XChaCha20-Poly1305 AAD is planned and not yet scheduled. Reports publish unredacted here.',
      meta: 'status: planned · unscheduled',
      tone: 'signal' as const,
      href: '/pricing#pro',
      external: false,
    },
    {
      badge: '100% branch coverage · Live',
      title: 'Open-core crypto & CI tests',
      body: 'Reproduce locally: 63 crypto tests at 100% branch coverage, 105 pgTAP RLS tests as a real second user, and Playwright network egress checks.',
      meta: 'github.com/ayobamy/secrelyte',
      tone: 'sealed' as const,
      href: REPO.href,
      external: true,
    },
    {
      badge: '/.well-known/security.txt · Live',
      title: 'Vulnerability disclosure',
      body: 'Report security issues directly through our documented security.txt contact and coordinated disclosure policy before public writeups.',
      meta: '/.well-known/security.txt',
      tone: 'sealed' as const,
      href: '/.well-known/security.txt',
      external: false,
    },
  ] as const,
  requestLabel: 'Outbound request: POST /rest/v1/secrets',
  requestLines: [
    'key_name     STRIPE_SECRET_KEY',
    'nonce        8a4f21c0e917b5d3...',
    'ciphertext   7c2e91f40ad8b3e6...',
  ],
  ciLabel: 'CI workflow: .github/workflows/ci.yml',
  ciJobs: [
    ['gate', 'Typecheck, lint, crypto 100% branch coverage, unit tests'],
    ['database', 'pgTAP RLS suite signed in as a real second user'],
    ['vault-e2e', 'Playwright full signup -> store -> reveal egress watcher'],
  ],
  checksTitle: 'Four checks that gate every deploy.',
  checkLabel: 'Verification step',
  limitsTitle: 'Six limits, stated plainly.',
  faqTitle: 'All nine questions, with direct anchors.',
  evidenceLink: 'How to check each one on /security',
  limitsLink: 'All six limits',
  mobileLimitsLink: 'All six limits on /security',
  faqLink: 'All nine answers',
} as const;

export type Limit = {
  n: string;
  title: string;
  body: string;
  /** The /security wording, where it is shorter. */
  securityBody?: string;
  status?: Status;
};

export const LIMITS = {
  title: 'What zero knowledge cannot do.',
  titleLines: ['What zero knowledge', 'cannot do.'] as [string, string],
  lead: 'Every security guarantee has a cost. These are the three sharpest; all six are documented on /security.',
  items: [
    {
      n: '01',
      title: 'Lose the password and the recovery kit, and the data is gone.',
      body: 'Nobody can restore it, including us. So the vault opens only after you type back three randomly chosen words from the kit.',
      securityBody:
        'Nobody can restore it, including us. The vault opens only after you type back three random words from the kit.',
    },
    {
      n: '02',
      title: 'A compromised device reads what you read.',
      body: 'Malware or an unlocked laptop beats any vault. Locking after 15 minutes idle shrinks the window. It does not close it.',
      securityBody:
        'Malware or an unlocked laptop beats any vault. Locking after 15 minutes idle shrinks the window.',
    },
    {
      n: '03',
      title: 'We can see names, not values.',
      body: 'The server knows you have a product called Stripe with three keys. It cannot see what is in them.',
    },
    {
      n: '04',
      title: 'The code we serve is part of the trust.',
      body: 'Decryption runs in JavaScript we ship, so a compromised build could read what you read. A strict Content-Security-Policy narrows that path.',
      securityBody:
        'Decryption runs in JavaScript we ship. A strict Content-Security-Policy narrows that path.',
    },
    {
      n: '05',
      title: 'A weak password is still weak.',
      body: 'Argon2id makes every guess expensive. It does not fix password123.',
    },
    {
      n: '06',
      title: 'Revoking a share will not un-see a key.',
      body: 'If someone already viewed it, revoking cannot take it back. Rotate the credential with the provider.',
      status: 'next',
    },
  ] satisfies Limit[],
} as const;

/** The three sharpest limits, shown on the landing page; /security shows all six. */
export const LANDING_LIMITS = LIMITS.items.filter((item) => ['01', '02', '03'].includes(item.n));

export type Question = {
  /** The answer's anchor on /security. */
  anchor: string;
  q: string;
  /** The phone's shorter question, where the mobile frame words it differently. */
  mobileQ?: string;
  /** The landing page's answer. */
  a: string;
  /** The /security answer. */
  security: string;
};

export const FAQ = {
  title: 'Questions, answered plainly.',
  lead: 'Five here. All nine on the security page.',
  items: [
    {
      anchor: 'read-secrets',
      q: 'Can Secrelyte read my secrets?',
      a: 'No. Your password never leaves your browser. Argon2id and HKDF derive your keys on your device, and each secret is encrypted with XChaCha20-Poly1305 before it is sent. The server stores ciphertext it cannot open.',
      security:
        'No. Your password never leaves your browser. Argon2id and HKDF derive keys locally, and XChaCha20-Poly1305 seals each value before upload.',
    },
    {
      anchor: 'recovery-kit',
      q: 'What is the recovery kit?',
      a: 'Twenty-four words (BIP-39) in a PDF, issued at signup. If you lose both the password and the kit, the data is gone. Nobody can restore it, including us.',
      security:
        'Twenty-four BIP-39 words in a PDF issued at signup. Lose both password and kit, and the data is gone permanently.',
    },
    {
      anchor: 'three-words',
      q: 'Why do I have to type three words back?',
      a: 'So the kit exists before your secrets do. The vault opens only after you type back three randomly chosen words from it.',
      security:
        'So the kit exists before your secrets do. The vault opens only after you verify three randomly chosen words.',
    },
    {
      anchor: 'password-change',
      q: 'What happens when I change my password?',
      a: 'Your keys are rewrapped under the new password. Your recovery kit stays valid.',
      security: 'Your keys are rewrapped under the new password. Your recovery kit stays valid.',
    },
    {
      anchor: 'share-links',
      q: 'Can I share a secret with someone today?',
      mobileQ: 'Can I share a secret today?',
      a: 'Not yet. Share links are Next: they will expire, carry a view limit, ask the recipient to prove the inbox with a code, notify you when they open, and be revocable at any time.',
      security:
        'Not yet. Share links are Next: expiry, view limits, inbox code verification, open notifications, and revocation.',
    },
    {
      anchor: 'ai-assistant',
      q: 'Does my AI assistant see my keys?',
      a: 'The assistant interface is Next. When it ships, your assistant sees product and key names, never values. It proposes an action and you confirm it.',
      security:
        'The assistant interface is Next. When it ships, it sees product and key names only, never values, and requires confirmation.',
    },
    {
      anchor: 'server-storage',
      q: 'What does the server store?',
      a: 'Ciphertext for every secret, your vault key and X25519 keypair in wrapped form, and the names of your products and keys. At login it receives a key derived from your password, never the password itself.',
      security:
        'Ciphertext for every secret, wrapped vault and X25519 keys, product and key names, and a derived login key.',
    },
    {
      anchor: 'how-to-check',
      q: 'How can I check any of this?',
      a: 'Store a secret with your browser’s network tab open and read the request body. In CI, a real browser runs signup, store and reveal, then checks the outgoing requests for the plaintext secret.',
      security:
        'Store a secret with DevTools open and inspect the request payload, or audit e2e/no-plaintext-egress.spec.ts on GitHub.',
    },
    {
      anchor: 'idle-lock',
      q: 'Why does the vault lock by itself?',
      a: 'After 15 minutes idle the vault locks and wipes its keys from memory, so an unattended tab stops being an open vault.',
      security:
        'After 15 minutes idle, the vault locks and wipes keys from memory so an unattended tab stops being an open vault.',
    },
  ] satisfies Question[],
} as const;

/** Five questions on the landing page; /security answers all nine. */
export const LANDING_FAQ = [0, 1, 4, 5, 6].map((i) => FAQ.items[i]);

export const CLOSING = {
  title: 'Your secrets, in the light.',
  continuation: 'Our server, in the dark.',
  lead: 'Create a vault in your browser, download your recovery kit, type back three words, and it opens.',
} as const;

export const FOOTER = {
  line: 'We cannot read your secrets. If you lose the password and the recovery kit, the data is gone. That is the product, not a disclaimer.',
  mobileLine:
    'We cannot read your secrets. If you lose the password and the recovery kit, the data is gone.',
} as const;

/**
 * Promoted v5.3 Marketing Website baseline data (Figma node 188:2498 / 166:2868),
 * preserving all capability ledger, voice, and honesty invariants.
 */
export const V53_HERO = {
  primaryCta: 'Create a free vault',
  secondaryCta: 'View source on GitHub',
  microcopy: 'Open core · Self-hostable · Free for individuals.',
  frameCrumb: 'Vault / Stripe · Production',
  demoBadge: 'Demo data',
  browserLabel: 'Your browser',
  envs: ['Production', 'Staging', 'Dev'] as const,
  serverLabel: 'What our server receives',
  idleNote: 'Auto-locks after 15 min idle',
  serverRows: [
    { label: 'Master password', value: 'Never sent', tone: 'sealed' },
    { label: 'Secret value', value: 'Encrypted ciphertext', tone: 'sealed' },
    { label: 'Product & key names', value: 'Readable metadata', tone: 'secondary' },
  ],
  payloadLines: [
    'POST /rest/v1/secrets -> 201',
    '{',
    `  "key_name": "${DEMO_KEY_NAME}",`,
    `  "nonce": "${DEMO_NONCE}",`,
    `  "ciphertext": "${DEMO_CIPHER}"`,
    '}',
  ],
  serverFootnote: 'Verify in your browser Network tab. Plaintext never crosses.',
} as const;

export const V53_PRIVATE_TODAY = {
  title: 'Private by architecture. Ready today.',
  lead: 'Organize keys by product and environment, reveal one value at a time, and inspect every security check in public CI.',
  products: [
    {
      name: 'Stripe',
      count: 3,
      rows: [
        { key: DEMO_KEY_NAME, version: 'v3', cipher: DEMO_CIPHER },
        { key: 'STRIPE_WEBHOOK_SECRET', version: 'v1', cipher: '19fa0c72b84e…' },
        { key: 'STRIPE_RESTRICTED_KEY', version: 'v2', cipher: 'a91c5f07e2b3…' },
      ],
    },
    {
      name: 'Postgres',
      count: 2,
      rows: [
        { key: 'DATABASE_URL', version: 'v4', cipher: '4d82e109c7ab…' },
        { key: 'POSTGRES_READONLY_URL', version: 'v1', cipher: 'f193b8a204cd…' },
      ],
    },
    {
      name: 'Resend',
      count: 1,
      rows: [{ key: 'RESEND_API_KEY', version: 'v2', cipher: '9b44e0a1c782…' }],
    },
    {
      name: 'Vercel',
      count: 2,
      rows: [
        { key: 'VERCEL_OIDC_SECRET', version: 'v1', cipher: '3c8f11d902be…' },
        { key: 'EDGE_CONFIG_TOKEN', version: 'v2', cipher: '6e21a90c4f71…' },
      ],
    },
  ],
  featureTitle: 'Organize by product. Reveal one key for 30 seconds.',
  featureBody:
    'Filter secrets across Production, Staging, and Dev without exposing values. When you inspect one key, a 30-second countdown hides it automatically, Esc clears it sooner, and 15 minutes idle locks the vault.',
  recoveryTitle: 'Save your 24-word recovery kit, confirm three words.',
  recoveryBody:
    'At signup, your browser generates a 24-word BIP-39 PDF. Confirming three selected words opens your vault so recovery exists before you store secrets.',
  recoveryWords: [
    { index: 'Word 04', word: 'anchor' },
    { index: 'Word 11', word: 'harbor' },
    { index: 'Word 19', word: 'timber' },
  ] as const,
  ciTitle: 'Tested in public CI. Honest about its limits.',
  ciBody:
    'Zero-plaintext egress (e2e/no-plaintext-egress.spec.ts), 105 RLS tests as a second user (supabase/tests/02_rls.sql), 63 crypto tests at 100% branch coverage (services/crypto/), and strict CSP (lib/security-headers.ts).',
  auditNote:
    'Internal CI vs. Independent Audit: An independent third-party audit is planned and not yet scheduled.',
  securityLink: 'Read security architecture & all 6 limits on /security',
} as const;

export const V53_SECURITY_ARCH = {
  title: 'Security starts on your device.',
  lead: 'Before a secret ever touches the network, your browser derives a device-only key and seals the value. Our servers store ciphertext alongside the minimal metadata needed to organize your vault.',
  boundaryLeft: 'Your device · Browser memory',
  boundaryCenter: 'Trust boundary · Plaintext stops here',
  boundaryCenterShort: 'Trust boundary · Plaintext stops',
  boundaryRight: 'Secrelyte server · Postgres RLS',
  stages: [
    {
      num: '01',
      title: 'Entered in your browser',
      desc: 'You type your master password and secret value locally. Neither leaves browser memory.',
      trace: `password + ${DEMO_SECRET.slice(0, 17)}…`,
      tone: 'exposed',
    },
    {
      num: '02',
      title: 'Encrypted locally before upload',
      desc: 'Argon2id and HKDF split a login key from a device-only encryption key in a Web Worker. XChaCha20-Poly1305 seals the secret with a 24-byte nonce bound to product, ID, and version.',
      trace: 'Vault key stays in local memory',
      tone: 'sealed',
    },
    {
      num: '03',
      title: 'Only ciphertext crosses the boundary',
      desc: 'Plaintext is stripped before a network request leaves your tab. Only authenticated ciphertext, a nonce, and non-secret routing fields reach the API.',
      trace: 'ciphertext + nonce -> HTTPS',
      tone: 'sealed',
    },
  ] as const,
  encryptedGroup: {
    title: 'Encrypted secret values',
    subtitle: 'Unreadable to Secrelyte servers',
    rows: [
      { key: 'ciphertext', value: DEMO_CIPHER, sealed: true },
      { key: 'nonce', value: DEMO_NONCE, sealed: true },
      { key: 'master_key', value: 'never stored', sealed: false },
    ],
  },
  metadataGroup: {
    title: 'Readable metadata',
    subtitle: 'Used to list and isolate your vault',
    rows: [
      { key: 'product', value: 'Stripe', primary: true },
      { key: 'key_name', value: DEMO_KEY_NAME, primary: true },
      { key: 'environment', value: 'Production · v3', primary: false },
      { key: 'isolation', value: 'Postgres RLS (forced)', primary: false },
    ],
  },
  footnote:
    'Row Level Security isolates every account in Postgres. Losing both your password and 24-word recovery kit makes stored ciphertext permanently unrecoverable.',
  linkLabel: 'Inspect full threat model on /security',
} as const;

export const V53_NEXT_WORKFLOWS = {
  title: 'Next: sharing across clients, teams, and agents.',
  lead: 'Secrelyte starts as a private browser vault today. Next, we are adding controlled sharing, client handovers, leak prevention, and scoped coding-agent access.',
  items: [
    {
      title: 'Expiring share links & client requests',
      status: 'next' as const,
      desc: 'Send view-limited links verified by email code, or collect client API keys encrypted directly in their browser without requiring a client account.',
    },
    {
      title: 'Scoped AI agent access',
      status: 'next' as const,
      desc: 'Approve short-lived CLI and coding-agent runs from your phone with automatic 15-minute expiry while keeping secret values out of prompts and logs.',
    },
    {
      title: 'Exact-match leak prevention',
      status: 'next' as const,
      desc: 'Local pre-commit and coding-agent hooks check diffs against a device-only keyed hash of your vault values (keep gitleaks for outside keys).',
    },
    {
      title: 'Client engagements & handover',
      status: 'next' as const,
      desc: 'Track every key shared during a project, revoke active links in one confirmed step, complete provider rotation checklists, and export a tamper-evident log.',
    },
  ],
} as const;

export const V53_PRICING = {
  title: 'Charge humans, never agents.',
  lead: 'Start free with the live browser vault. Annual billing saves 17% on Pro; Studio and Team remain billed monthly.',
  monthlyLabel: 'Monthly',
  annualLabel: 'Annual (Pro -17%)',
  cards: [
    {
      id: 'free',
      name: 'Free',
      monthlyPrice: '$0',
      monthlyUnit: '/ forever',
      annualPrice: '$0',
      annualUnit: '/ forever',
      subtitle: 'Personal browser vault live today',
      recommended: false,
      bullets: [
        { text: 'Browser vault & 24-word kit (Live)', live: true },
        { text: '5 shares & 2 requests / mo (Next)', live: false },
        { text: '1 leak guard project (Next)', live: false },
      ],
      cta: 'Create a free vault',
      href: '/signup',
      external: false,
    },
    {
      id: 'pro',
      name: 'Pro',
      monthlyPrice: '$8',
      monthlyUnit: '/ mo ($80/yr)',
      annualPrice: '$80',
      annualUnit: '/ year · $6.67/mo',
      subtitle: 'Solo developers sharing & automating',
      annualSubtitle: 'Save 17% with annual billing',
      recommended: true,
      bullets: [
        { text: 'Browser vault & 24-word kit (Live)', live: true },
        { text: 'Unlimited shares, requests & CLI (Next)', live: false },
        { text: 'Scoped agent access & 1-yr audit (Next)', live: false },
      ],
      cta: 'Start free, upgrade to Pro',
      href: '/signup',
      external: false,
    },
    {
      id: 'studio',
      name: 'Studio',
      monthlyPrice: '$24',
      monthlyUnit: '/ mo flat (5 seats)',
      annualPrice: '$24',
      annualUnit: '/ mo flat (5 seats)',
      subtitle: 'Agencies · Billed monthly',
      recommended: false,
      bullets: [
        { text: 'Up to 5 human seats', live: false },
        { text: 'Engagements & handover (Next)', live: false },
        { text: 'Shared team vaults & audit log (Next)', live: false },
      ],
      cta: 'Explore Studio',
      href: '/pricing#studio',
      external: false,
    },
    {
      id: 'self-host',
      name: 'Self-host',
      monthlyPrice: '$0',
      monthlyUnit: 'AGPL-3.0',
      annualPrice: '$0',
      annualUnit: 'AGPL-3.0',
      subtitle: 'Docker + Postgres open core',
      recommended: false,
      bullets: [
        { text: 'Open-core vault & Postgres RLS (Live)', live: true },
        { text: 'Community GitHub support', live: false },
        { text: 'Core sharing & leak guard (Next)', live: false },
      ],
      cta: 'Self-host guide',
      href: REPO.href,
      external: true,
    },
  ],
  footnote:
    'Team ($7/user/mo for 6+ seats, billed monthly) on /pricing · Founding Pro pre-sale (100 spots): $60 yr 1 funds planned audit.',
  compareLabel: 'Compare all plans on /pricing',
} as const;

export const V53_LANDING_FAQ = [
  {
    anchor: 'read-secrets',
    q: 'Can Secrelyte read my secrets?',
    a: 'No. Your master password never leaves your browser. Argon2id (Web Worker) and HKDF derive a local encryption key on your device, and XChaCha20-Poly1305 seals each secret before upload.',
    security:
      'No. Your master password never leaves your browser. Argon2id and HKDF derive keys locally, and XChaCha20-Poly1305 seals each secret before upload.',
  },
  {
    anchor: 'recovery-kit',
    q: 'What happens if I lose my password and recovery kit?',
    a: 'Your stored ciphertext is permanently unrecoverable. Neither Secrelyte nor billing support can decrypt or reset your vault without those credentials.',
    security:
      'Your stored ciphertext is permanently unrecoverable. Nobody can decrypt or reset your vault.',
  },
  {
    anchor: 'share-links',
    q: 'Which features are live today versus coming next?',
    a: 'Live today: encrypted personal vault, 24-word recovery kit, 30s reveal timer, and 15-minute idle lock. Coming Next: expiring share links, request links, scoped AI agent access, leak guard hooks, and agency handovers.',
    security:
      'Live today: encrypted vault, 24-word kit, 30s reveal, 15-min idle lock. Next: share links, requests, scoped AI agent access, leak guard, engagements.',
  },
] as const;

export const V53_CLOSING = {
  title: 'Your secrets, in the light.',
  continuation: 'Our server, in the dark.',
  lead: 'Create a free vault in your browser, save your 24-word recovery kit, confirm three words, and encrypt your first secret.',
  primaryCta: 'Create a free vault',
} as const;

export const PRICING_PAGE = {
  badge: 'Open core (AGPL-3.0 + hosted cloud)',
  title: 'Simple pricing. Charge humans, never agents.',
  lead: 'Start free. Pay when credentials cross client, contractor, or AI agent boundaries. Zero-knowledge encryption stays identical across every plan.',
  presaleBadge: 'Founding member pre-sale',
  presaleLimit: '100 spots only',
  presaleCopy:
    '$60 for your first year of Pro (reg. $80/yr). Funds our planned third-party crypto audit.',
  presaleCta: 'Claim Founding Pro ($60)',
  plans: [
    {
      id: 'free',
      name: 'Free',
      monthlyPrice: '$0',
      monthlyUnit: 'forever for individuals',
      annualPrice: '$0',
      annualUnit: 'forever for individuals',
      cta: 'Create a vault',
      href: '/signup',
      external: false,
      recommended: false,
      bullets: [
        { text: 'Encrypted vault + 24-word recovery kit (Live)', live: true },
        { text: '5 share links / month (Next)', live: false },
        { text: '2 request links / month (Next)', live: false },
        { text: 'Leak guard on 1 project (Next)', live: false },
        { text: 'Zero-knowledge verified client-side (Live)', live: true },
      ],
    },
    {
      id: 'pro',
      name: 'Pro',
      monthlyPrice: '$8',
      monthlyUnit: 'per month ($80 / year)',
      annualPrice: '$80',
      annualUnit: 'per year ($6.67 / mo, save 17%)',
      cta: 'Start Pro',
      href: '/signup',
      external: false,
      recommended: true,
      bullets: [
        { text: 'Unlimited share & request links (Next)', live: false },
        { text: 'CLI & local encrypted cache (Next)', live: false },
        { text: 'Scoped AI agent grants, agents free (Next)', live: false },
        { text: 'Leak guard across all projects (Next)', live: false },
        { text: '1-year hash-chained audit history (Next)', live: false },
      ],
    },
    {
      id: 'studio',
      name: 'Studio',
      monthlyPrice: '$24',
      monthlyUnit: 'flat / month, up to 5 seats (monthly only)',
      annualPrice: '$24',
      annualUnit: 'flat / month, up to 5 seats (monthly only)',
      cta: 'Start Studio',
      href: '/signup',
      external: false,
      recommended: false,
      bullets: [
        { text: 'Everything in Pro, up to 5 people (Next)', live: false },
        { text: 'Client engagements & 1-click offboard (Next)', live: false },
        { text: 'Client handover between accounts (Next)', live: false },
        { text: 'Exportable audit proof PDF/JSON (Next)', live: false },
        { text: 'Shared team vaults in commercial edition (Next)', live: false },
      ],
    },
    {
      id: 'team',
      name: 'Team',
      monthlyPrice: '$7',
      monthlyUnit: 'per user / month (6+ seats, monthly only)',
      annualPrice: '$7',
      annualUnit: 'per user / month (6+ seats, monthly only)',
      cta: 'Choose Team',
      href: '/signup',
      external: false,
      recommended: false,
      bullets: [
        { text: 'Everything in Studio for 6+ seats (Next)', live: false },
        { text: 'Role-based access control (Next)', live: false },
        { text: 'Shared team vaults (Next)', live: false },
        { text: 'SAML / SSO on roadmap (Next)', live: false },
        { text: 'Unlimited machines & AI agents (Next)', live: false },
      ],
    },
    {
      id: 'self-host',
      name: 'Self-host',
      monthlyPrice: '$0',
      monthlyUnit: 'AGPL-3.0 open core',
      annualPrice: '$0',
      annualUnit: 'AGPL-3.0 open core',
      cta: 'View repo on GitHub',
      href: REPO.href,
      external: true,
      recommended: false,
      bullets: [
        { text: 'Run with Docker + Postgres (Live)', live: true },
        { text: 'Full crypto core, sharing & request links (Next)', live: false },
        { text: 'CLI, leak guard & local cache (Next)', live: false },
        { text: 'Audit log (Next) & core vault UI (Live)', live: false },
        { text: 'Community GitHub support only', live: false },
      ],
    },
  ],
  faqTitle: 'Billing & zero-knowledge FAQ',
  faqLead: 'Plain answers about taxes, agent seats, cancellations, and self-hosting.',
  faqs: [
    {
      n: '01.',
      q: 'Do you charge per AI agent or machine identity?',
      a: 'Never. You pay per human seat only. Machine identities, CI runners, and AI agent grants will not carry per-agent fees when those Next workflows launch.',
    },
    {
      n: '02.',
      q: 'What happens to my secrets if I cancel a paid plan?',
      a: 'Nothing is deleted automatically. Your vault remains encrypted and accessible under Free tier limits, and existing secrets stay intact.',
    },
    {
      n: '03.',
      q: 'How are sales tax, VAT, and invoices handled?',
      a: 'A Merchant of Record (Polar, Paddle, or Lemon Squeezy, to be finalized before billing launch) will collect global VAT/sales tax and issue invoices without Secrelyte handling payment card numbers.',
    },
    {
      n: '04.',
      q: 'What is open core (AGPL-3.0) vs hosted commercial features?',
      a: 'The personal browser vault, cryptography, core sharing, and self-hosting live in the AGPL-3.0 open-source repository. Commercial agency and team workflows (engagements, handovers, RBAC shared vaults) sit under commercial terms.',
    },
    {
      n: '05.',
      q: 'What happens if I lose both my password and recovery kit?',
      a: 'Your stored ciphertext is gone permanently. Billing support can cancel a subscription, never reset or read an encrypted vault.',
    },
  ],
} as const;

export const LEGAL_PAGE = {
  title: 'Legal, EU DPA & zero-knowledge terms',
  subtitle:
    'Effective date: Pending owner confirmation · Legal entity: Pending entity registration · EU data hosting: Frankfurt / Dublin',
  downloadCta: 'DPA PDF (pending legal entity)',
  pills: [
    { id: 'zk-clause', label: 'Zero-Knowledge Clause' },
    { id: 'terms', label: 'Terms of Service' },
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'dpa', label: 'EU Data Processing Addendum (DPA)' },
  ],
  zkClauseTitle: 'Plain-language zero-knowledge data-loss clause',
  zkClauseBody:
    'If you lose both your master password and your 24-word recovery kit, your vault data is permanently gone. Billing support can cancel a subscription, never reset or read an encrypted vault.',
  termsTitle: 'Terms of Service & Limitation of Liability',
  termsItems: [
    '1. Account responsibility: Users encrypt production secrets client-side and maintain offline backups of their 24-word recovery kit.',
    '2. Liability cap: To the maximum extent permitted by law, aggregate liability of the operating legal entity (pending confirmation) for direct damages is capped at fees paid in the prior 12 months.',
    '3. Open core notice: Core vault software is licensed under AGPL-3.0; hosted Pro, Studio, and Team features follow commercial subscription terms.',
  ],
  subprocessorsTitle: 'EU Data Residency & Subprocessors',
  subprocessorsLead:
    'Account metadata, ciphertext blobs, and auth records are structured for EU hosting with zero third-party analytics scripts on vault or share pages.',
  subprocessors: [
    { name: 'Supabase (EU)', detail: 'Encrypted DB & Auth · EU-Central' },
    { name: 'Vercel', detail: 'App hosting · Zero plaintext storage' },
    { name: 'Resend', detail: 'Transactional & planned OTP delivery emails' },
    { name: 'Merchant of Record', detail: 'Polar / Paddle / Lemon Squeezy (pending selection)' },
  ],
  privacyTitle: 'Privacy Policy & Cryptography Scope',
  privacyItems: [
    'Plaintext master passwords and secret values never cross into server logs or application databases.',
    'Product names, key names, version counters, and timestamps are readable metadata used to organize your vault.',
    'Security vulnerability reports go to security@secrelyte.app (PGP key fingerprint published in /.well-known/security.txt once finalized).',
  ],
} as const;
