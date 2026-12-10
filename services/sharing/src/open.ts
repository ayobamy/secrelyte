import {
  AAD,
  AuthenticationError,
  asBytes16,
  deriveMasterKey,
  deriveShareWrapKey,
  discardMk,
  open,
  utf8String,
  zeroize,
  type EnvelopeV1,
  asSdek,
  type LK,
} from '@/services/crypto';
import { bytesToEnvelope } from '@/services/vault';
import type { ShareItem } from './build';

export class SharePassphraseRequiredError extends Error {
  constructor() {
    super('SHARE_PASSPHRASE_REQUIRED');
    this.name = 'SharePassphraseRequiredError';
  }
}

export type OpenShareInput = {
  shareId: string;
  /** From the URL fragment, in the recipient's browser only. */
  linkKey: LK;
  passphrase?: string;
  payload: EnvelopeV1;
  /** nonce || ciphertext of the SDEK, as stored. */
  wrappedSdek: Uint8Array;
  passphraseSalt: Uint8Array | null;
};

/**
 * The recipient side of buildShare (sharing protocol section 4, step 7). Every AAD is rebuilt
 * from the share id, never taken from the stored envelope. What stops a server from swapping
 * in another share's ciphertext is the Link Key: only the share it came with unwraps under it.
 * Anything that does not authenticate fails as AuthenticationError.
 */
export async function openShare(input: OpenShareInput): Promise<ShareItem[]> {
  if (input.passphraseSalt && !input.passphrase) throw new SharePassphraseRequiredError();
  let wrapKey: Uint8Array | null = null;
  let sdek: Uint8Array | null = null;
  let plaintext: Uint8Array | null = null;
  try {
    if (input.passphraseSalt && input.passphrase) {
      const passphraseKey = await deriveMasterKey(
        input.passphrase,
        asBytes16(input.passphraseSalt),
      );
      try {
        wrapKey = await deriveShareWrapKey(input.linkKey, passphraseKey);
      } finally {
        await discardMk(passphraseKey);
      }
    } else {
      wrapKey = await deriveShareWrapKey(input.linkKey);
    }
    const wrapAad = AAD.shareWrap(input.shareId);
    sdek = asSdek(await open(wrapKey, await bytesToEnvelope(input.wrappedSdek, wrapAad), wrapAad));
    plaintext = await open(sdek, input.payload, AAD.share(input.shareId));
    return parseItems(utf8String(plaintext));
  } finally {
    await zeroize(wrapKey, sdek, plaintext);
  }
}

function parseItems(json: string): ShareItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new AuthenticationError('share payload is not JSON');
  }
  if (
    !Array.isArray(parsed) ||
    !parsed.every(
      (item: unknown) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as ShareItem).keyName === 'string' &&
        typeof (item as ShareItem).value === 'string',
    )
  ) {
    throw new AuthenticationError('share payload has the wrong shape');
  }
  return parsed as ShareItem[];
}
