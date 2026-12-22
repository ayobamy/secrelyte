import { AuthenticationError } from './errors';
import { getSodium } from './sodium';
import { asX25519PublicKey, type X25519PublicKey, type X25519SecretKey } from './types';

/**
 * Derives the 32-byte X25519 public key corresponding to a 32-byte secret key.
 */
export async function derivePublicKey(secretKey: X25519SecretKey): Promise<X25519PublicKey> {
  const sodium = await getSodium();
  return asX25519PublicKey(sodium.crypto_scalarmult_base(secretKey));
}

/**
 * Seals plaintext anonymously to a recipient's X25519 public key (libsodium crypto_box_seal).
 * Uses an ephemeral X25519 keypair per call so only the holder of the matching secret key can
 * open the ciphertext.
 */
export async function sealToPublicKey(
  publicKey: X25519PublicKey,
  plaintext: Uint8Array,
): Promise<Uint8Array> {
  const sodium = await getSodium();
  return sodium.crypto_box_seal(plaintext, publicKey);
}

/**
 * Opens an anonymous X25519 sealed box. Throws AuthenticationError if the ciphertext is
 * truncated, tampered with, or sealed to a different public key.
 */
export async function openFromSealedBox(
  publicKey: X25519PublicKey,
  secretKey: X25519SecretKey,
  ciphertext: Uint8Array,
): Promise<Uint8Array> {
  const sodium = await getSodium();
  if (ciphertext.byteLength < sodium.crypto_box_SEALBYTES) {
    throw new AuthenticationError();
  }
  try {
    return sodium.crypto_box_seal_open(ciphertext, publicKey, secretKey);
  } catch {
    throw new AuthenticationError();
  }
}
