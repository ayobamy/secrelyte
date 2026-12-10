import {
  AAD,
  asBytes16,
  deriveMasterKey,
  deriveShareWrapKey,
  discardMk,
  generateLinkKey,
  generateSdek,
  getSodium,
  normalizeEmail,
  seal,
  sealString,
  toB64url,
  utf8,
  zeroize,
  type VK,
} from '@/services/crypto';
import { envelopeToBytes } from '@/services/vault';
import type { CreateShareInput } from '@/contracts/sharing';
import { SHARE_MAX_ITEMS, SHARE_MAX_PAYLOAD_BYTES } from './limits';
import { generateShareToken, hashShareToken, shareTokenToPath } from './token';

export type ShareItem = { keyName: string; value: string };

export type BuildShareOptions = {
  items: ShareItem[];
  /** The vault rows the items came from; the server re-checks that the caller owns each. */
  secretIds: string[];
  recipientEmail: string;
  /** Seals the recipient address so the owner's UI can show it later. Never sent. */
  ownerVaultKey: VK;
  expiresInHours: number;
  maxViews: number;
  /** Optional second factor, given to the recipient out of band. Never sent. */
  passphrase?: string;
};

export type BuiltShare = {
  request: CreateShareInput;
  /** The only place the link exists: the server never sees the token or the Link Key. */
  url: (appUrl: string) => string;
};

/** One item per shared secret, 1 to 50 of them: item_count is the number of secret ids. */
export class InvalidShareError extends Error {
  constructor() {
    super('SHARE_ITEMS_MISMATCH');
    this.name = 'InvalidShareError';
  }
}

export class ShareTooLargeError extends Error {
  constructor() {
    super('SHARE_PAYLOAD_TOO_LARGE');
    this.name = 'ShareTooLargeError';
  }
}

/**
 * Builds a share in the owner's browser (cryptography spec section 4). A fresh SDEK seals the
 * items, never a product DEK, so the share covers these items at this moment and nothing
 * else. The SDEK is wrapped under a key derived from the Link Key (and the passphrase, if
 * any). The request carries ciphertext, the token's hash and the recipient address; the
 * Link Key, the SDEK, the wrap key and the token stay in this function and the URL closure.
 */
export async function buildShare(options: BuildShareOptions): Promise<BuiltShare> {
  const count = options.items.length;
  if (count < 1 || count > SHARE_MAX_ITEMS || count !== options.secretIds.length) {
    throw new InvalidShareError();
  }
  const plaintext = utf8(JSON.stringify(options.items));
  if (plaintext.byteLength > SHARE_MAX_PAYLOAD_BYTES) {
    await zeroize(plaintext);
    throw new ShareTooLargeError();
  }

  const shareId = crypto.randomUUID();
  const sdek = await generateSdek();
  const lk = await generateLinkKey();
  const token = await generateShareToken();
  let wrapKey: Uint8Array | null = null;
  try {
    const payload = await seal(sdek, plaintext, AAD.share(shareId));

    let passphraseSalt: Uint8Array | null = null;
    if (options.passphrase) {
      const sodium = await getSodium();
      passphraseSalt = sodium.randombytes_buf(16);
      const passphraseKey = await deriveMasterKey(options.passphrase, asBytes16(passphraseSalt));
      try {
        wrapKey = await deriveShareWrapKey(lk, passphraseKey);
      } finally {
        await discardMk(passphraseKey);
      }
    } else {
      wrapKey = await deriveShareWrapKey(lk);
    }
    const wrappedSdek = await envelopeToBytes(await seal(wrapKey, sdek, AAD.shareWrap(shareId)));
    const recipient = await sealString(
      options.ownerVaultKey,
      normalizeEmail(options.recipientEmail),
      AAD.shareRecipient(shareId),
    );

    const tokenPath = await shareTokenToPath(token);
    const linkKey = await toB64url(lk);
    const request: CreateShareInput = {
      shareId,
      tokenHash: await toB64url(await hashShareToken(token)),
      payload,
      wrappedSdek: await toB64url(wrappedSdek),
      passphraseSalt: passphraseSalt ? await toB64url(passphraseSalt) : null,
      recipientEmail: normalizeEmail(options.recipientEmail),
      recipientCiphertext: await toB64url(await envelopeToBytes(recipient)),
      secretIds: options.secretIds,
      expiresInHours: options.expiresInHours,
      maxViews: options.maxViews,
    };
    return {
      request,
      url: (appUrl) => `${appUrl.replace(/\/+$/, '')}/s/${tokenPath}#k=${linkKey}`,
    };
  } finally {
    await zeroize(sdek, wrapKey, lk, token, plaintext);
  }
}
