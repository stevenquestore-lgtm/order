# BLOODCHAOS GLOBAL UPGRADE — Stage 1 audit

Audit date: 2026-12-24
Target: production Android application in `bloodchaos-ban/`, branch `main`.
Scope: read-only repository, workflow, startup/network, release, test, and migration-documentation audit.
No production code, SQL, database, account, BCoin, inventory, research, room, reward, or save data was changed in this stage.

## 1. Production identity and release source

Verified from `bloodchaos-ban/latest.json` and `bloodchaos-ban/app/build.gradle`:

- Android application ID: `com.bloodchaos.ban`.
- Published version: `1.7.385`.
- Published versionCode: `501`.
- Updater manifest points to the matching v1.7.385 APK and contains its SHA-256 and size.
- Production Supabase project ref is `xqesmgtcxzafhsclwway`.
- The production Android app lives under `bloodchaos-ban/app/`.
- Repository-root BLOODCHAOS ORDER is a separate Vite/Three.js prototype and must not be used as the production APK source.

The current release workflow `.github/workflows/bloodchaos-ban.yml` has both a `push` trigger on `main` for `bloodchaos-ban/**` and `workflow_dispatch`. It auto-increments version metadata, validates the canonical Supabase URL and publishable key, and handles production signing/publication. This is newer than the instructions in `bloodchaos-ban/README.md`, which still describe production publishing as manual-only.

## 2. Network and startup findings

Confirmed existing protections in the current production source:

- Android uses `ConnectivityManager.registerDefaultNetworkCallback` and dispatches native network state to the WebView.
- Network state includes internet capability, validated capability, VPN transport, and transport type.
- The web client listens for native network changes, browser `online`, page-show, and foreground events.
- Supabase requests have bounded timeouts; safe GET/HEAD requests retry selected transient HTTP/network failures. Mutating requests are not blindly replayed.
- Failed initial startup schedules reconnect recovery with capped exponential backoff.
- Auth recovery obtains the persisted Supabase session and re-runs profile synchronization without clearing local storage or signing the user out.
- Supabase's browser SDK is packaged locally in the APK rather than fetched from a runtime CDN.

Specific diagnostic gap: Android currently initializes the `blocked` field in network status to `false` and does not derive it from a validated connectivity probe. Therefore the field must not be interpreted as a real VPN/provider/block-detection result. The Android callback reports network availability/capability changes, but that alone does not prove that the Supabase endpoint is reachable from a particular carrier, DNS resolver, or VPN.

This is a confirmed observation for Stage 2 investigation, not a claim that the current network recovery code is broken.

## 3. Relevant tests and CI evidence

The repository contains dedicated tests for:
- Android network startup and automatic reconnect recovery.
- Online auth runtime and account-access recovery.
- Startup/login restoration.
- BCOIN CENTRAL timeout and failure isolation.
- App resource lifecycle.
- Winter Wonder riddle startup and click handling.
- Economy idempotency and reward refresh.

The workflow-run record for commit `2de9a96f1b25679432496927f142a4bafd558937` reports successful completion for:
- Build and publish BLOODCHAOS Android updates.
- BLOODCHAOS PR validation.
- Winter Wonder 2.0 validation.
- PROJECT BLOOD visual validation.
- The separate BLOODCHAOS ORDER Android prototype build.

This is CI evidence only; it is not a physical-device or carrier/VPN matrix test.

## 4. Documentation drift

Two actionable documentation mismatches were found:

1. `bloodchaos-ban/README.md` says the production workflow is manual-only, but the current workflow also publishes automatically on qualifying pushes to `main`.
2. `BLOODCHAOS_PROJECT_MAP.md` still records version 1.7.294 / versionCode 410 and an older workflow description, while the actual updater manifest and Gradle file now report 1.7.385 / 501.

The root `README.md` is correctly about the separate BLOODCHAOS ORDER prototype; it is not the production app guide. Keep this separation explicit.

## 5. Migration and database safety

The existing `BLOODCHAOS_MIGRATION_RECONCILIATION.md` documents unresolved migration-history drift as of its 2026-12-22 review:
- 98 local SQL migration files versus 101 applied production migration records.
- 85 normalized names matched; 16 applied records and 14 local migration names remained unmatched.
- Duplicate local timestamp groups remain.
- The report explicitly prohibits database reset, blanket schema replay, fabricated migration history, and deletion/renaming of unmatched migration files.

This audit did not connect to or mutate the production database. The reconciliation report is treated as a safety warning and a prerequisite for any future migration work, not as permission to alter production.

## 6. Open pull-request backlog

The repository search returned 65 open pull requests, many of them draft or staged feature branches. They cover overlapping HIKARI, BCOIN CENTRAL, Tik Blood, startup, and UI work. They must be triaged by base/head commit, dependency order, merge state, and current production relevance; they must not be merged as a batch.

PR #198 (daily riddle startup fix) is closed and its merge commit is `2de9a96f1b25679432496927f142a4bafd558937`. PR #187 remains an open draft and is not assumed to be part of the production release.

## 7. Stage 1 conclusions and Stage 2 entry criteria

Priority order for the next stage:

1. Verify native network-monitor lifecycle on startup, WebView recreation, app resume, and Android versions supported by the project.
2. Replace the misleading hard-coded `blocked=false` diagnostic with explicit, truthful states: transport available, Android-validated internet, Supabase endpoint reachable/unreachable, and last successful server check. Do not label a provider/VPN block without evidence.
3. Check how DNS, TLS, captive portals, VPN routing, and Supabase request failures are surfaced and classified.
4. Ensure initial startup, session restoration, profile sync, and reconnect do not create duplicate concurrent initialization.
5. Add deterministic tests for network transitions, no-internet-but-connected Wi-Fi, VPN handoff, DNS/TLS failure, timeout, and account identity changes.
6. Only after tests pass, consider targeted code changes in an isolated branch and run full validation plus signed APK/update compatibility checks.

## 8. Explicit non-changes

- No changes to production code or SQL.
- No database migrations or live Supabase writes.
- No changes to balances, BCoin ledger, account progress, research, rooms, inventory, rewards, or saves.
- No merge of unrelated open PRs.
- No production APK publication from this audit.
- No claim of physical-device testing.
