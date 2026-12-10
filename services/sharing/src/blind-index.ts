import { normalizeEmail, utf8 } from '@/services/crypto';

/**
 * HMAC-SHA256(pepper, owner id || 0x00 || normalized address): the equality lookup for "is
 * this the address the owner shared with?" without storing the address (data model,
 * shared_links). Bound to the owner, so the same person shared with by two customers gets two
 * unrelated values and a database copy shows no cross-customer contact graph. Every lookup the
 * protocol makes is within one owner's shares (the recipient check is per share, "new
 * recipient" is per owner), so the binding costs nothing.
 *
 * Server side only: the pepper is a server secret, passed in here, never read from the
 * environment by this service.
 */
export async function recipientBlindIndex(
  pepper: Uint8Array,
  ownerId: string,
  email: string,
): Promise<Uint8Array> {
  if (pepper.byteLength !== 32) throw new Error('blind index pepper must be 32 bytes');
  const owner = utf8(ownerId.toLowerCase());
  const address = utf8(normalizeEmail(email));
  const message = new Uint8Array(owner.byteLength + 1 + address.byteLength);
  message.set(owner, 0);
  message.set(address, owner.byteLength + 1);
  const key = await crypto.subtle.importKey(
    'raw',
    Uint8Array.from(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, message));
}
