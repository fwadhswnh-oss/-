# Security Specification — غرفة (Ghurfa)

## 1. Data Invariants
1. **Room Code Format**: Every room ID MUST match `^[A-Z0-9]{4}$`. No blanket listing of `/rooms` is permitted; players must know the 4-character code to read `/rooms/{roomCode}`.
2. **Host Authority**: Only the room's `hostId` can mutate `status`, `gameId`, `phaseId`, `phaseIndex`, `phaseEndsAt`, `roundNumber`, `publicState`, `roundResults`, `hostComment`, and `roundMemory` (or write `/secrets/{playerId}`).
3. **Secret Isolation**: `/rooms/{roomCode}/secrets/{playerId}` is readable ONLY by `request.auth.uid == playerId`. Listing `/secrets` is strictly denied (`allow list: if false`).
4. **Action Ownership**: `/rooms/{roomCode}/actions/{actionId}` can only be created with `playerId == request.auth.uid` by a member of that room, and cannot be forged for another player.
5. **Bounded Arrays & Strings**: `roundMemory` is capped at `<= 12` entries; `memberIds` is capped at `<= 10` players; every string has explicit `.size()` bounds.
6. **Immutable Ownership**: `createdAt`, `code`, and `uid`/`playerId` cannot be altered after creation.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Room Create**: `request.auth == null` creating `/rooms/ABCD`.
2. **Invalid Room Code ID**: Creating `/rooms/invalid_long_id_12345` violating `^[A-Z0-9]{4}$`.
3. **Blanket Room Scrape**: Calling `list` on `/rooms` collection.
4. **Ghost Field Injection on Room**: Creating/updating `/rooms/ABCD` with shadow field `isAdmin: true`.
5. **Non-Host Phase Hijack**: Non-host user updating `phaseId` or `roundResults` on `/rooms/ABCD`.
6. **Secret Snooping (Get)**: Player B reading `/rooms/ABCD/secrets/PlayerA_UID`.
7. **Secret Collection Dump (List)**: Any player calling `list` on `/rooms/ABCD/secrets`.
8. **Secret Forging**: Non-host Player A writing their own `/rooms/ABCD/secrets/PlayerA_UID` to change their role.
9. **Action Impersonation**: Player A creating `/rooms/ABCD/actions/act1` with `playerId: "PlayerB_UID"`.
10. **Score Tampering by Another Player**: Player A updating `/rooms/ABCD/players/PlayerB_UID` `score: 99999`.
11. **Oversized Payload (Denial of Wallet)**: Creating a player with `name` of 5,000 characters.
12. **Immutable Field Mutation**: Updating `createdAt` or `code` on `/rooms/ABCD`.
