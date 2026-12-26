# BLOODCHAOS Railway migration — working status

Updated: 2026-12-27

## Target architecture
- Railway API + the existing Railway PostgreSQL are the primary backend for account identity, sessions, profiles, BCoin, and cloud saves.
- The Android/WebView app keeps its UI and game clients.
- Video feeds, music/media delivery, AI, and voice stay on their existing external providers/CDNs; do not proxy large media through Railway.
- Keep the existing Tik Blood feed route unchanged.
- Do not disable Supabase, deploy Railway production, merge this branch, or publish an APK until the client migration and end-to-end checks are complete and explicitly approved.

## Branch
- Work branch: `railway-simple-auth`
- Production base currently observed: latest release `v1.7.426`.
- Existing Railway API and PostgreSQL services are live. Do not replace the database or create a second backend.

## Implemented on this branch (not deployed)
- HIKARI AI client calls now go through Railway instead of Supabase Edge Functions. The Railway endpoint preserves message validation and rate limits; it requires `GROQ_API_KEY` in the Railway service environment before AI replies can work. The old Groq secret cannot be read from Supabase through the available connection.
- Seasonal WINTER WONDER rewards, ten-box collection, completion reward, event calendar, shared gift drops, and winter gift casino are ported to Railway. Latest reward odds and five-minute/60-second event cadence are preserved.
- New Year 2027 contest registration, participant list, deadline finalization and winner draw are ported to Railway.
- HIKARI Durak v2 is ported to Railway PostgreSQL and routed through the Railway API for Railway-authenticated sessions. Automated syntax/regression CI passed for this migration; live PostgreSQL function execution and in-app match verification are still pending.
- Marketplace product/review tables and authenticated API routes are ported to Railway. Multi-image uploads now target the Railway S3-compatible bucket through the backend, with private credentials held in Railway service variables. Marketplace client has been switched to Railway for new Railway sessions; CI is being extended to cover its syntax and UI/data contracts. Owner-role bootstrap and runtime photo upload verification are still pending.
- HIKARI Durak v2 moved to Railway PostgreSQL: full server-authoritative podkidnoy rules, turn/session persistence, restart recovery, request idempotency, 30-minute expiry, and daily BCoin rewards (300/350/400 for up to three valid wins). The client routes Railway-authenticated accounts to `/api/hikari/durak/action`; Supabase fallback remains only for legacy sessions/accounts until final cutover.
- Railway S3-compatible bucket `bc-market-images` provisioned in the production environment (Amsterdam region); API service now has bucket reference variables without exposing credentials in source. Marketplace code has not yet been switched to this storage.
- `POST /api/auth/signup`: immediate account activation; no email verification requirement; password is stored as scrypt hash; creates profile and zero-balance wallet; returns access + refresh session.
- `POST /api/auth/login`: login no longer rejects accounts based on email verification.
- `POST /api/auth/refresh`: refresh no longer requires email verification.
- `authUser`: validates the signed access token and existing user without an email-verification gate.
- `GET /api/wallet`: returns BCoin balance and latest 100 ledger entries.
- `POST /api/wallet/transactions`: authenticated, idempotent ledger transaction; balance cannot go below zero; maximum transaction magnitude 1,000,000 BCoin.
- `GET /api/state?namespace=...` and `PUT /api/state?namespace=...`: authenticated JSONB cloud save/load per account and namespace; bounded request size.
- `schema.sql`: adds `bc_user_state` plus Railway BCoin catalog, inventory, request-idempotency and profile-frame equipment tables; extends the existing wallet/ledger for lifetime and daily statistics.
- `package.json`: adds `npm run check` using `node --check server.js`.

## Network investigation (2026-12-26)
- Railway service domain is provisioned and its managed domain has no DNS/certificate setup issue.
- Railway HTTP edge logs show requests from Android WebView to `/api/tik-blood/feed` returning HTTP 200, and `/health` plus `/health/db` returning HTTP 200. This is evidence that the Railway API and PostgreSQL are up and that at least one Android app network path reaches Railway; it does not prove every carrier/Wi-Fi path is clear.
- The app still has many direct Supabase REST/RPC/realtime dependencies. Supabase was previously restricted with HTTP 402 due to egress quota. This is the strongest known explanation for online app sections failing even while ordinary internet works; it is not evidence that Android's entire internet connection is broken.
- Updated `online.js` so Railway is checked first, including a real `/health/db` round-trip. Startup and session recovery now attempt Railway independently of Supabase initialization; a Railway session no longer triggers automatic Supabase health probes on every network change. The manual network refresh reports Railway reachability separately from legacy Supabase availability.
- This is diagnostic/client resilience work only. It does not magically replace the remaining Supabase RPCs; active features still need to be moved to Railway before Supabase can be retired.

## Update 2026-12-27 — final client dependencies under migration

- Commander profile rating and the Online leaderboard now use `POST /api/commander/progress` for Railway-authenticated accounts. Rating is computed from server-verified completed arcade sessions and finished Steel Arena rewards; it does not read XP. Tank Duel is not counted because its player-facing UI is retired.
- Hikari Speechify voice catalogue and generated MP3 playback now use `POST /api/hikari/tts` on Railway. The app-side `hikari-voice.js` no longer references Supabase. The Railway endpoint preserves Russian female Simba 3.5 catalogue filtering, configured/default voice selection, selected-voice validation, audio playback, and separate rate limits for catalogue and speech requests.
- **Operational requirement:** Railway API needs `SPEECHIFY_API_KEY`; `SPEECHIFY_VOICE_ID` is optional and selects the configured default. The connected Railway session currently lacks member-level access, so variable presence and production deployment cannot be verified from this workspace. Do not claim Hikari voice is live until this is checked against the deployed API.
- Draft/validation PR #242 targets `main`; it is not merged. Full PR validation is running, and the Tik Blood feed validation is separate. Tik Blood source was not changed.
- No Railway production deployment, release APK build, Android installation, or device-level no-VPN verification has been completed.

## Important incomplete work
- The client still initializes the legacy Supabase SDK when configuration is present because several active sections still depend on it. Railway-authenticated BCoin core actions now bypass Supabase, but other game rewards, Steel Arena progression, cases, Hikari/Durak, market products/reviews/storage, and some profile/online modules remain to be migrated in feature groups.
- New registration, login, refresh, logout and session restore use Railway for new Railway accounts. The legacy Supabase JS client is still initialized when configured because not-yet-migrated modules still call its RPC/PostgREST/realtime/storage APIs; it is no longer the account authority for Railway sessions.
- `online.js` now has no global-chat/direct-message channel state or DOM cleanup references; regression coverage checks that removal while preserving account, notifications and admin controls. Remaining online dependencies still need an active-screen audit: profile/backup, notifications, duel, sanctions/reports and legacy RPC paths. Do not automatically port dormant legacy Command Center/Commander functionality just because old code or RPC references exist.
- Railway login restores the server profile nickname and shows the authenticated app profile. Legacy Supabase-specific account recovery callbacks remain for older sessions but the new password-reset flow is not yet implemented.
- The app's localStorage save backup now syncs to Railway JSONB namespace `app_backup`, including game save/settings keys previously excluded from the old generic backup. This provides cross-reinstall restore for data stored in localStorage.
- The primary BCoin storefront (`load`, daily +5 claim, purchase), profile-frame equip/unequip, and BCoin case openings use Railway for Railway-authenticated accounts. Prices, ownership, balance checks and idempotency are enforced server-side. Case odds are generated on the server; duplicate rewards return 25% of item value (minimum 10 BC) as compensation.\n- Mini-game server sessions (`range`, `quiz`, `blastar`, `brick_blast`, `snappy_frog`) now use Railway for Railway-authenticated accounts. Session timing, duplicate requests, daily 25 BC mini-game reward cap, and the three-games +15 BC daily mission are enforced by PostgreSQL-backed Railway endpoints. The client adapter preserves the existing `BloodChaosArcadeAPI` response contract.\n- Legacy Supabase accounts still use the old RPC path until they register/login on Railway. BCoin cases, Season 2, contracts, Hikari/Durak, Steel Arena upgrades/modules/equipment/progression/cosmetics and other online modules still need migration.
- Steel Arena garage state, run lifecycle, vehicle/paint purchases, permanent upgrades, modules, tactical equipment, cosmetics, progression contracts and seven-wave per-wave BCoin rewards now use Railway for Railway-authenticated accounts. Server validation enforces prices, ownership, idempotency, the seven-wave clock, required kills, 3 BC per validated enemy, +300 BC for wave 7, and a 3,000 BC daily Steel Arena cap. The client adapters preserve the existing response shapes. Legacy garage import is not yet migrated.
- Password reset email recovery remains to be implemented after immediate registration/login works.
- No live API deployment, database migration, APK build, or production switch has been performed as part of this branch work.

## Current migration order
1. Complete PR validation and resolve any remaining outdated regression tests.
2. Confirm Railway API deployment is built from this branch/merged commit and verify PostgreSQL schema/runtime functions, Hikari Durak, marketplace image upload, admin, notifications, and wallet/game persistence.
3. Configure and verify Railway `SPEECHIFY_API_KEY`; `SPEECHIFY_VOICE_ID` is optional. Hikari's client now calls Railway `/api/hikari/tts`, not Supabase.
4. Run the signed Android release workflow only after Railway is live; install the candidate and verify signup/login, session restore, game rewards, marketplace, Hikari voice, and update persistence on an Android device.
5. Verify Wi-Fi/mobile data without VPN and inspect affected mobile screens visually. Tik Blood code remains untouched.

## Verification required before production
1. The Railway backend validation workflow must pass, including the new Railway-only runtime, Commander rating, Hikari Speechify and existing marketplace/network tests.
2. The full BLOODCHAOS PR validation and Tik Blood feed validation must pass.
3. Confirm Railway service deployment, database readiness, and required environment variables without exposing secret values.
4. Test signup, duplicate email/nickname, login, refresh rotation, logout, token expiry, password hash handling, wallet idempotency, insufficient balance, and state round-trips.
5. Test Hikari AI and Speechify voice catalogue/audio playback, Durak gameplay/rewards, marketplace products/reviews/photos, admin actions, and BCoin persistence.
6. Visually inspect affected screens and test navigation/interactions on mobile; test Wi-Fi and mobile data without VPN.
7. Only then merge to main and let the production Android workflow publish the signed release APK.

## Safety constraints
- Never store plaintext passwords.
- Do not reset or replace the Railway PostgreSQL database.
- Do not run destructive Supabase migration/reset commands.
- Do not break the existing Railway Tik Blood feed.


## Update 2026-12-27 — legacy RPC cleanup

- Removed 18 unused browser API shims that only exposed retired legacy systems (old Season 2/contracts wrappers, Command Center/Project Blood, Armory, Commander Training/weekly exam, and Underground). Source audit of the active app entry point and the relevant current game/event scripts found no consumers for these APIs.
- The Android app no longer loads the Supabase browser SDK or bundled config; the config resolver returns null, the manual setup panel is removed, and the production build no longer requires a Supabase publishable key. Legacy RPC fallback code remains dormant in source for now; new Railway sessions use Railway routes. Tik Blood remains unchanged.
- General chat and direct-message UI/client state remains removed; tank duel, admin and notifications are separate.
- Added regression coverage for removed chat and retired API shims; workflow invokes the test.
- Static syntax checks passed for the changed client/test files. GitHub Actions was not run, and no APK was built or published. Railway verifier access is currently blocked by resource-role permissions.
