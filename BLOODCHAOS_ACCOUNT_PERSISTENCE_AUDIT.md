# BLOODCHAOS Global Evolution ×10 — Stage 3 Account and Persistence Audit

Audit date: 2026-12-28
Baseline: main after Stage 2 merge `f4b7751cb869e585ddddb1cfe09152c8bdd21373`.

## Production auth path

The active Android client uses Railway:
- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `GET /api/auth/me`
- `POST /api/auth/logout`

The client stores a Railway access/refresh session in localStorage. Access tokens are short-lived; refresh tokens are rotated by the server and expire after 30 days. Logout attempts a best-effort backup flush, revokes the refresh token, clears the local session and emits auth-state changes.

Signup validates email, username, password length and repeated password in the client and server. Server writes user, profile and initial wallet inside a DB transaction. It creates a session after that transaction commits. Rate limiting is present (5 registration attempts/hour per email, 10 login attempts/10 minutes per email).

The current product intentionally auto-verifies accounts on signup. A separate resend-verification and verify-link path exists in the backend but is not part of the current primary signup UI.

## Production proof checks

On the live Railway deployment `d53620e0-5381-47b5-b9ce-c7bc2e25262f`:
- Invalid signup input is rejected with HTTP 400 before account creation (Railway verifier `92f5b727-e775-4521-bfdd-1146d9d2cdf5`, VERIFIED).
- Unauthenticated read of `/api/state?namespace=app_backup` is rejected with HTTP 401 (Railway verifier `483ef550-d765-43b7-ae76-24f560691940`, VERIFIED).
- `/health` and `/health/db` were previously verified HTTP 200 on this deployment.

These checks are non-destructive. No real account, wallet, email, password, or save data was created or modified.

## Account isolation and backup behavior

The client:
- Associates the Railway session with a specific user ID.
- Calls `/api/auth/me` after restoring a saved refresh token.
- Uses a per-account backup base record (`bc_backup_base_v1`) and queues local changes for the previous account before switching.
- Preserves legacy data in `bc_legacy_preserve_v1` during migration.
- Excludes session credentials, Supabase auth keys and internal backup bookkeeping from cloud snapshots.
- Verifies the active user ID before applying backup responses, and HIKARI dialogue is namespaced per account with generation guards.

The Railway state API authenticates every request and scopes rows by both `user_id` and namespace. This prevents unauthenticated access and cross-user row selection.

## Findings requiring follow-up before claiming full account-stage acceptance

### P1 — cloud backup is whole-document last-write-wins
`GET /api/state` returns the full namespace payload; `PUT /api/state` replaces it with a full JSON document. The client computes a local three-way merge using its saved base, but the server does not expose a revision/ETag or perform a row-locked key-level merge. Two devices writing the same account concurrently can still race: a later stale PUT may overwrite a remote change made after that device's GET. This is a real multi-device conflict risk. A follow-up should add an additive revision/CAS or transactional delta-merge API, retain backwards compatibility, and test two concurrent clients. Do not change the live route until the concurrency behavior is tested against a staging database and backup.

### P1 — password recovery is not available in the active app
The backend has email token storage with a `reset` purpose in its schema, but current `server.js` exposes no password-reset request/confirm routes, and the active login panel has no "forgot password" control. This is a feature gap, not an outage. Add a one-time, expiring, non-enumerating email recovery flow and revoke all active sessions after password reset. Test token expiry, reuse, invalid token, mismatched passwords, rate limiting, and session revocation.

### P2 — signup can commit an account before session creation
Signup commits the user/profile/wallet transaction, then creates the refresh session in a separate query. If session creation fails after commit, the client can see an error even though the account now exists; retrying registration then reports duplicate email. Consider making session creation part of the same transaction or safely handling a post-commit retry without exposing credentials. Test DB failure between commit and session creation.

### P2 — state payload replacement has no explicit schema/version guard
The state endpoint accepts arbitrary JSON and replaces the namespace payload. Keep the existing size bound and account scope. Add revisioned writes before allowing concurrent merge changes. Never include wallet/ledger/server-authoritative balances in client-owned backup state.

## Data safety invariants

- BCoin balances, lifetime earned/spent, inventory, ledger and server-confirmed rewards remain in server-owned Railway tables, never restored from localStorage backup.
- Never import or overwrite one user's backup under another user's ID.
- Never clear local data until the authenticated account identity is confirmed and the remote state is loaded.
- Do not replay old Supabase migrations or copy old backup payloads wholesale into Railway without a per-key compatibility review.
- Keep the existing Private access mechanism unchanged.

## Stage 3 exit criteria

1. A verified multi-device conflict-safe backup strategy with tests.
2. A tested password recovery flow or an explicit product decision to defer it.
3. Signup/session atomicity or safe recovery after session creation failure.
4. Production auth and state access verifiers remain green.
5. No destructive data migration without a fresh backup and rollback plan.
