# BLOODCHAOS Global Evolution ×10 — Stage 1 Audit

Audit date: 2026-12-28  
Repository: `stevenquestore-lgtm/order`  
Production Android app: `bloodchaos-ban/`  
Production package: `com.bloodchaos.ban`

## 1. Release baseline

- Published production release: `v1.7.433`.
- Android `versionCode`: `549`.
- Release source commit: `3ff7e5acb98609982fa5f2f1acc6f4027c247c41`.
- Main currently points to `5c2a4acaa920a4e6f7e3ffba90311ca4100c0304`, which updates the production updater manifest after release publication.
- `bloodchaos-ban/latest.json` reports APK SHA-256 `c22637fa38eda47eb72a63e1d50dcc91666c0a7e4e3cf32758941dadd1d0962a` and size 37,149,552 bytes.
- The release contains the versioned APK, latest APK alias, and separate music archive (176 tracks; 431,836,341 bytes).
- The release workflow completed successfully on 2026-12-28. The latest validation, Tik Blood validation, and Winter Wonder validation runs for the release source commit also completed successfully.
- CI success is not a physical Android-device test. Playback, login and navigation still require a real device for final acceptance.

## 2. Repository inventory

The recursive Git tree at the current main tree SHA was complete (not truncated):

| Item | Count |
|---|---:|
| Total repository paths | 721 |
| App web assets under `bloodchaos-ban/app/src/main/assets/www/` | 316 |
| JavaScript files in that app asset tree | 56 |
| CSS files in that app asset tree | 15 |
| `.test.cjs` test files | 97 |
| GitHub Actions workflows | 14 |
| SQL migration files across both migration directories | 124 |
| Legacy/shared `supabase/migrations/` files | 18 |
| App `bloodchaos-ban/supabase/migrations/` files | 106 |

The repository root is a separate BLOODCHAOS ORDER Vite/Three.js prototype. Its build artifacts are not production BLOODCHAOS Android updates.

## 3. Active navigation observed in production HTML

The primary navigation is Home, Games, Products, Profile, and More. The More menu currently contains:
- BCoin Showcase
- ONLINE
- System
- BLOODCHAOS MUSIC
- TIK BLOOD
- HIKARI

The active HTML does not expose a BCOIN CENTRAL tab. The app navigation handler explicitly rejects a request to switch to `bcoin-central`. Legacy Central code and test files remain in the repository and must not be mistaken for an active destination or revived.

## 4. Audit findings and risks

### P1 — HIKARI guide contradicts the active app surface
`hikari-guide.js` still tells users to open BCOIN CENTRAL, COMMAND CENTER, UNDERGROUND, standalone BLOOD AI and other old destinations. It also describes legacy sections that are not in the active More menu. The guide must be reconciled with current navigation and actual active controls before changing its behavior.

### P1 — migration history requires read-only reconciliation
There are 124 local SQL migration files. Four duplicate timestamp groups remain in the app migration directory:
- `20261217133000`: command-center research lab / underground secret codex
- `20261217150000`: blueprint armory kits / underground branching story
- `20261217170000`: command-center department operations / underground loadout combat perks
- `20261218020000`: Winter Wonder collection / Winter Wonder events collection

The existing `BLOODCHAOS_MIGRATION_RECONCILIATION.md` is based on an earlier 98-file/101-applied-record snapshot and is now stale. Do not replay, rename, delete, fabricate, or mark migrations applied as a shortcut. Before any database write, obtain a fresh read-only comparison against production and preserve account, BCoin, inventory, research, room, reward and save data.

### P1 — test inventory and workflow mapping are not equivalent
97 test files exist. A static scan of all 14 workflow YAML files found 74 test files explicitly referenced and 23 not explicitly referenced. This is a mapping gap, not proof that all 23 tests are obsolete or unexecuted. Classify them by active product surface, legacy surface, and integration/runtime dependency before modifying CI.

### P2 — project map is stale
`BLOODCHAOS_PROJECT_MAP.md` still describes release 1.7.294 / versionCode 410 and an earlier review commit. It must be refreshed against the current production shell and release baseline.

### P2 — music/network lifecycle needs runtime verification
The production APK uses a separately downloaded offline music archive (about 431.8 MB). Source and tests cover range resume, integrity checks, cancellation and playback lifecycle, but CI alone cannot prove that music downloads do not starve registration, HIKARI, or Tik Blood on actual Android devices under VPN and non-VPN conditions.

### P2 — monolithic client and backend surfaces
The main app shell and Railway backend are large. Avoid a big-bang rewrite. Any modularization must be incremental, covered by regression tests, and visually verified on mobile.

### Explicit exclusions
- Do not restore or optimize BCOIN CENTRAL.
- Do not alter Private password/access behavior or move Cluster Ban without a separate explicit authorization.
- Do not delete historical XP/pet records or compatibility storage during UI/economy cleanup.
- Do not redesign Tik Blood merely as part of unrelated cleanup; preserve the current single mixed-feed direction unless a reproducible defect requires a focused fix.
- Do not publish debug, validation, or candidate APKs as production.

## 5. Test and release evidence

Latest successful runs for release source commit `3ff7e5acb98609982fa5f2f1acc6f4027c247c41`:
- BLOODCHAOS PR validation run #4897 — success.
- Tik Blood feed validation run #914 — success.
- Winter Wonder 2.0 validation run #197 — success.
- Production Android release run #1785 — success.

The production workflow `.github/workflows/bloodchaos-ban.yml` is the production publication path. It checks release signing configuration and Railway health/database/auth readiness before building a signed release. If signing is unavailable, the workflow produces a debug validation artifact only.

## 6. Ten-stage execution sequence

1. **Audit and inventory** — complete current-state mapping, risk register, and test ownership.
2. **Network reliability** — inspect Android/WebView/Railway request lifecycle, reconnect behavior, music-download contention, VPN and non-VPN behavior.
3. **Accounts and persistence** — validate registration/login/recovery, account isolation, backup restore and data preservation.
4. **BCoin economy** — make BCoin the active reward currency while retaining historical XP compatibility and preserving balances/ledger idempotency.
5. **HIKARI** — align contextual guide, voice/text and controls with the active app; remove obsolete destination instructions without deleting saved cosmetics/progress.
6. **Games and Steel Arena** — verify gameplay, mobile controls, server-confirmed rewards and seven-wave progression where applicable.
7. **Home and seasonal experience** — verify winter tree, riddles, free upgrades and seasonal reward integrity.
8. **Tik Blood and music** — preserve current mixed feed; test video playback, downloader cancellation, backgrounding and audio ownership.
9. **Marketplace and profile** — verify product catalog/admin operations, reviews, profile rendering and reward display.
10. **Integration and release** — full regression, migration reconciliation, security review, visual/mobile verification, signed APK, checksum, release and rollback notes.

## 7. Execution gates

- One isolated branch and PR per stage.
- No direct production database mutation during code audit.
- No merge of a stage with failing relevant tests.
- No destructive schema or data changes without verified backup and a compatibility/rollback plan.
- For every UI change, inspect the rendered screen and interaction path on a mobile viewport. CI/source inspection is not visual acceptance.
- A physical Android test is required before claiming device-level acceptance.
- Only the production release workflow may publish the production APK.


## 8. Production Railway deployment drift — verified after initial audit

Read-only inspection of the production Railway project found:
- Service: `BLOODCHAOS API`; latest deployment status is `SUCCESS`.
- Public API: `https://bloodchaos-api-production.up.railway.app`.
- Latest deployed backend commit: `de28278e75a3c39d8afed2f295008caf7cb82c7e`.
- Current GitHub `main`: `5c2a4acaa920a4e6f7e3ffba90311ca4100c0304`, 13 commits ahead of the deployed Railway commit.
- `bloodchaos-ban/railway-backend/schema.sql` and `package.json` match the deployed commit, but `server.js` does not.

The current Android Tik Blood client builds video URLs through `/api/tik-blood/video`. The current `main` backend contains that proxy route, including a host allowlist for `cdn.pixabay.com`; the currently deployed Railway backend does not. A read-only Railway verifier requested the route with a non-Pixabay host and expected the route's 403 allowlist response, but production returned **404 Not Found**. This confirms deployment drift, not an APK compilation issue.

The current backend also changes feed-cache refresh behavior. These backend changes must be tested against an isolated Railway deployment and then deployed to production as a separate, verified backend step. Do not treat the successful Android APK workflow as proof that Railway has deployed the matching backend.

Railway sandbox creation was attempted for isolated verification but was refused because the connected Railway GitHub App cannot push to `stevenquestore-lgtm/order`. Production deployment was not attempted. Restore the required GitHub App repository permission before relying on Railway sandbox or deploy operations.
