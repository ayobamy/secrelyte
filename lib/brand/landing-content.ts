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
  title: 'Security, verified in public.',
  lead: 'What we test in CI, how you can inspect it in DevTools, and what zero knowledge cannot do for you.',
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
  limitsTitle: 'All six limits of zero knowledge.',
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
