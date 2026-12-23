# Leak Guard Service (`services/leak-guard`)

Zero-knowledge exact-match leak detection. Builds a device-local HMAC-SHA-256
index from the user's own vault values and matches staged git diffs, agent tool
output, and pasted text with zero false positives and zero plaintext stored in
the index.

## Invariants

- The 32-byte HMAC guard key is generated on-device and never leaves the
  browser or workstation.
- The serialized index contains only `keyName`, `product`, `valueLength`, and
  `hmacHex` (never plaintext secret values).
- Event records store only `matchedKeyName` and a 12-character hex prefix of
  the HMAC match ID.
