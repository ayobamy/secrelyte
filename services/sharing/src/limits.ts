/**
 * Share policy from the sharing protocol, section 6. The server enforces every one of these
 * before it writes; the browser checks the payload size first so a too-large share fails
 * without a round trip.
 */
export const SHARE_MAX_EXPIRY_HOURS = 720;
export const SHARE_MAX_VIEWS = 20;
export const SHARE_MAX_ITEMS = 50;
export const SHARES_PER_HOUR = 20;

/** Plaintext payload cap (test matrix row 14: at the cap accepted, one byte over rejected). */
export const SHARE_MAX_PAYLOAD_BYTES = 64 * 1024;

/** XChaCha20-Poly1305 adds a 16-byte tag, so this is the largest ciphertext the cap allows. */
export const AEAD_TAG_BYTES = 16;
export const SHARE_MAX_CIPHERTEXT_BYTES = SHARE_MAX_PAYLOAD_BYTES + AEAD_TAG_BYTES;
