import { hkdfSha256 } from './hkdf';
import { KDF, type LK } from './types';
import { zeroize } from './zeroize';

/**
 * The key that wraps a share's SDEK (cryptography spec section 4, step 6). With a passphrase
 * the two factors are mixed, LK || Argon2id(passphrase), under their own info string, so the
 * passphrase adds to the Link Key and a weak one never weakens the link-only case.
 */
export async function deriveShareWrapKey(lk: LK, passphraseKey?: Uint8Array): Promise<Uint8Array> {
  if (!passphraseKey) {
    return hkdfSha256({ ikm: lk, info: KDF.shareWrapInfo, length: 32 });
  }
  const ikm = new Uint8Array(lk.byteLength + passphraseKey.byteLength);
  ikm.set(lk, 0);
  ikm.set(passphraseKey, lk.byteLength);
  try {
    return await hkdfSha256({ ikm, info: KDF.shareWrapPassphraseInfo, length: 32 });
  } finally {
    await zeroize(ikm);
  }
}
