# services/sharing

Share creation, recipient verification, revocation. Recipients are not auth users.

**Owns:** share payload assembly and opening (`buildShare`, `openShare`), token generation and
hashing, the recipient blind index, the server policy for creating a share (`createShare`).
Later slices: OTP verify, share sessions, `consume_share`, revocation.
**Does not own:** email delivery, vault CRUD, crypto primitives, the HTTP route
(`app/api/shares/route.ts` wires `createShare` to the signed-in user's database access).
**Imports:** `contracts/sharing`, `services/crypto`, `services/vault` (envelope byte encoding).
**Contracts:** `CreateShareInput`, `CreateShareResult`, `ShareState`.

The pepper for the blind index is passed in, never read from the environment here. The blind
index is bound to the owner: HMAC-SHA256(pepper, owner id || 0x00 || normalized address).
Shares are written only by the `create_share` database function (migration 0015), which
re-checks ownership, the caps and the hourly quota as the signed-in user; direct table writes
are revoked. The design lives in the local spec (`docs/implementation/05-share-flow.md`,
`docs/technical/05-secure-sharing-protocol.md`).
