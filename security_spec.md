# DocuTrack Vault — Login Database Security Spec

## 1. Data Invariants
1. **No plaintext passwords or credentials**: Passwords and OAuth tokens are managed exclusively by Firebase Authentication and never stored in Firestore.
2. **Strict single-owner PII isolation**: Every `/users/{userId}` document contains personal email data. Only the authenticated owner (`request.auth.uid == userId`) can `get`, `create`, `update`, or `delete` their own document.
3. **Zero collection enumeration**: `allow list` on `/users` is explicitly denied (`false`) so no user can scrape or enumerate other accounts.
4. **Token-bound email integrity**: `incoming().email` must strictly equal `request.auth.token.email` on `create` and remain immutable on `update`.
5. **Immutable identity & audit fields**: `uid`, `email`, and `createdAt` cannot be changed after document creation.
6. **Server-enforced timestamps**: `createdAt`, `lastLoginAt`, and `updatedAt` must equal `request.time`.
7. **Strict schema allowlisting**: Shadow/ghost fields (such as `role`, `isAdmin`, `password`, or `isVerified`) are rejected on both `create` and `update`.
8. **Path ID hardening**: Document ID path parameter `userId` must match `^[a-zA-Z0-9_\\-]+$` and have length `<= 128`.

## 2. Adversarial ("Dirty Dozen") Test Payloads
1. **Unauthenticated get**: Read `/users/userA` with `auth == null` → `PERMISSION_DENIED`.
2. **Cross-user get (PII leak)**: Read `/users/userB` while authenticated as `userA` → `PERMISSION_DENIED`.
3. **Collection list enumeration**: Query `collection(db, 'users')` while authenticated as `userA` → `PERMISSION_DENIED`.
4. **Cross-user create (UID spoofing)**: Write `/users/userB` while authenticated as `userA` → `PERMISSION_DENIED`.
5. **Body UID spoofing**: Create `/users/userA` with `uid: 'userB'` → `PERMISSION_DENIED`.
6. **Email spoofing**: Create `/users/userA` with `email: 'admin@other.com'` when token email is `userA@example.com` → `PERMISSION_DENIED`.
7. **Shadow / privilege-escalation field on create**: Create `/users/userA` containing `role: 'admin'` or `isAdmin: true` → `PERMISSION_DENIED`.
8. **Client-forged timestamp on create**: Create `/users/userA` with `createdAt: '2020-01-01T00:00:00Z'` instead of `serverTimestamp()` → `PERMISSION_DENIED`.
9. **Oversized displayName**: Create `/users/userA` with 500-character `displayName` → `PERMISSION_DENIED`.
10. **Invalid authProvider enum**: Create `/users/userA` with `authProvider: 'magiclink'` → `PERMISSION_DENIED`.
11. **Shadow update / immutable field tamper**: Update `/users/userA` changing `createdAt`, `uid`, or `email`, or adding `isVerified: true` → `PERMISSION_DENIED`.
12. **Cross-user delete**: Delete `/users/userB` while authenticated as `userA` → `PERMISSION_DENIED`.

## 3. Verification Note on Email/Password & Google Auth
- Both `password` and `google` sign-in providers bind `request.auth.uid` and `request.auth.token.email`.
- On account creation, `email` is verified against `request.auth.token.email` rather than requiring pre-verified `email_verified` so newly registered Email/Password users can save their own `/users/{uid}` profile immediately while receiving a verification email.
- Users should still review and harden rules further before broad public deployment.
