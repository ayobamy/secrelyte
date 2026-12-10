/**
 * Landing page copy, kept as data so the honesty and voice rules can be checked by tests
 * instead of by eye. Every capability carries a status. Live means it ships today; Next means
 * it is designed and not shipped, and the page must say so wherever it appears.
 *
 * The only factual claims allowed here are the ones in the security docs: the threat model
 * (section 7), the security promises and ADR-0004. Each section says its point in a two-tone
 * heading and at most two lines of body; the product visual carries the rest.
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

/** Live capabilities, stated once under the hero. Parameters live in the guarantee section. */
export const LIVE_STRIP = [
  'Re-masks after 30s',
  'Locks after 15 min idle',
  '24-word recovery kit',
  'No third-party scripts on vault pages',
] as const;

/**
 * Section headings are two-tone: a white title, then a muted continuation in the same
 * sentence. No eyebrow labels.
 */
export const GUARANTEE = {
  title: 'Your password stays in the browser.',
  continuation: 'The server holds no key to open it.',
  lit: 'This browser',
  dark: 'Our server',
  holds: 'What it holds',
  canDo: 'What it can do with it',
  verdict: 'Nothing. It has no key.',
  alsoStored:
    'It also receives a login key in place of your password, and stores product and key names, readable.',
  steps: [
    { id: 'password', zone: 'browser', title: 'Password', detail: 'Typed here. Never sent.' },
    {
      id: 'argon2id',
      zone: 'browser',
      title: 'Argon2id',
      detail: '64 MiB, 3 iterations, parallelism 1, in a Web Worker',
    },
    { id: 'hkdf', zone: 'browser', title: 'HKDF', detail: 'Two keys out' },
    {
      id: 'encryption-key',
      zone: 'browser',
      title: 'Encryption key',
      detail: 'Stays in memory on this device',
    },
    {
      id: 'keypair',
      zone: 'browser',
      title: 'Vault key, X25519 keypair',
      detail: 'Generated here. They leave only wrapped.',
    },
    {
      id: 'seal',
      zone: 'browser',
      title: 'XChaCha20-Poly1305',
      detail: 'Each secret bound to its product, secret id and version',
    },
    {
      id: 'ciphertext',
      zone: 'server',
      title: 'Ciphertext and wrapped keys',
      detail: 'Stored. Cannot be opened here.',
    },
  ],
} as const;

export type HowStep = {
  id: 'pick' | 'reveal' | 'send' | 'watch';
  n: string;
  name: string;
  status: Status;
  capability: Capability;
  title: string;
  body: string;
};

export const HOW = {
  title: 'Pick. Reveal. Send. Watch.',
  continuation: 'Two ship today. Two are next, and say so.',
  steps: [
    {
      id: 'pick',
      n: '01',
      name: 'Pick',
      status: 'live',
      capability: 'client-side-encryption',
      title: 'Name the product, pick the key.',
      body: 'Your vault lists products and key names. Values stay ciphertext until you ask to see one.',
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
    },
    {
      id: 'watch',
      n: '04',
      name: 'Watch',
      status: 'next',
      capability: 'open-notifications',
      title: 'Know when it opens. Revoke at any time.',
      body: 'You will be notified when a link opens, and you can revoke it at any time.',
    },
  ] satisfies HowStep[],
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
  request: 'send the stripe keys to dana@agency.com for 24 hours',
  recipient: 'dana@agency.com',
  keys: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
  sender: 'Your assistant',
  proposes: 'will propose. Nothing runs until you choose.',
  receives: 'What the assistant will receive',
  footnote: 'Names are enough to route the request. The values stay sealed in your vault.',
} as const;

/** The page that holds the full proof, every limit and every answer. */
export const SECURITY_PAGE = {
  href: '/security',
  title: 'Security, stated.',
  lead: 'What we test, how you can check it, and what zero knowledge cannot do for you.',
  evidenceLink: 'How to check each one',
  limitsLink: 'All six limits',
  faqLink: 'All nine answers',
  checkLabel: 'How to check it',
  faqContinuation: 'All nine, in plain words.',
} as const;

export const EVIDENCE = {
  title: 'The guarantee is tested, not promised.',
  continuation: 'Four checks, in CI or on every page.',
  cards: [
    {
      title: 'A real browser looks for the plaintext.',
      body: 'CI runs signup, store and reveal end to end, then checks the outgoing requests for the secret.',
      check:
        'Store a secret with your browser’s network tab open and read the request body. You will find ciphertext, not the value.',
    },
    {
      title: 'Row-level security, forced on every Postgres table.',
      body: 'Tested in CI as a real second user, not with the service key.',
      check:
        'A browser cannot show you this one. A CI job signs in as a second user and fails the build if it can read your rows.',
    },
    {
      title: '100% branch coverage on the crypto module.',
      body: 'Its outputs are pinned by frozen test vectors.',
      check:
        'A browser cannot show you this one either. The crypto suite runs in CI and fails the build below 100% of branches.',
    },
    {
      title: 'No third-party scripts on vault pages.',
      body: 'A strict Content-Security-Policy decides what may run where secrets are decrypted.',
      check:
        'Open the vault page, then read the Content-Security-Policy response header in the network tab. Only scripts that carry the page’s one-time nonce may run.',
    },
  ],
} as const;

export type Limit = {
  n: string;
  title: string;
  body: string;
  status?: Status;
};

export const LIMITS = {
  title: 'Limits, stated.',
  continuation: 'Zero knowledge has costs. These are ours.',
  items: [
    {
      n: '01',
      title: 'Lose the password and the recovery kit, and the data is gone.',
      body: 'Nobody can restore it, including us. So the vault opens only after you type back three randomly chosen words from the kit.',
    },
    {
      n: '02',
      title: 'A compromised device reads what you read.',
      body: 'Malware or an unlocked laptop beats any vault. Locking after 15 minutes idle shrinks the window. It does not close it.',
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

export const FAQ = {
  title: 'Questions, answered plainly.',
  continuation: 'Five here. All nine on the security page.',
  items: [
    {
      q: 'Can Secrelyte read my secrets?',
      a: 'No. Your password never leaves your browser. Argon2id and HKDF derive your keys on your device, and each secret is encrypted with XChaCha20-Poly1305 before it is sent. The server stores ciphertext it cannot open.',
    },
    {
      q: 'What is the recovery kit?',
      a: 'Twenty-four words (BIP-39) in a PDF, issued at signup. If you lose both the password and the kit, the data is gone. Nobody can restore it, including us.',
    },
    {
      q: 'Why do I have to type three words back?',
      a: 'So the kit exists before your secrets do. The vault opens only after you type back three randomly chosen words from it.',
    },
    {
      q: 'What happens when I change my password?',
      a: 'Your keys are rewrapped under the new password. Your recovery kit stays valid.',
    },
    {
      q: 'Can I share a secret with someone today?',
      a: 'Not yet. Share links are Next: they will expire, carry a view limit, ask the recipient to prove the inbox with a code, notify you when they open, and be revocable at any time.',
    },
    {
      q: 'Does my AI assistant see my keys?',
      a: 'The assistant interface is Next. When it ships, your assistant sees product and key names, never values. It proposes an action and you confirm it.',
    },
    {
      q: 'What does the server store?',
      a: 'Ciphertext for every secret, your vault key and X25519 keypair in wrapped form, and the names of your products and keys. At login it receives a key derived from your password, never the password itself.',
    },
    {
      q: 'How can I check any of this?',
      a: 'Store a secret with your browser’s network tab open and read the request body. In CI, a real browser runs signup, store and reveal, then checks the outgoing requests for the plaintext secret.',
    },
    {
      q: 'Why does the vault lock by itself?',
      a: 'After 15 minutes idle the vault locks and wipes its keys from memory, so an unattended tab stops being an open vault.',
    },
  ],
} as const;

/** Five questions on the landing page; /security answers all nine. */
export const LANDING_FAQ = [0, 1, 4, 5, 6].map((i) => FAQ.items[i]);

export const CLOSING = {
  title: 'Your secrets, in the light.',
  continuation: 'Our server, in the dark.',
  lead: 'Create a vault in your browser, download your recovery kit, type back three words, and it opens.',
} as const;
