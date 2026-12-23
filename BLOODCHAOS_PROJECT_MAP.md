# BLOODCHAOS project map and release source of truth

Last reviewed against `main` commit `adb76ebaf70939ff2068dd652ade59549bfe3774` (2026-12-19).

## Product boundaries

| Area | Canonical path | Role |
|---|---|---|
| Production BLOODCHAOS Android | `bloodchaos-ban/app/` | Main user-facing Android app |
| Production updater manifest | `bloodchaos-ban/latest.json` | Version, versionCode, release URL, SHA-256, size |
| Production release workflow | `.github/workflows/bloodchaos-ban.yml` | Only workflow that publishes signed APK + GitHub Release + updater manifest |
| BLOODCHAOS validation | `.github/workflows/bloodchaos-validation.yml` | Tests and validation only; no production publication |
| BAN debug build | `bloodchaos-ban/.github/workflows/android-apk.yml` | Debug artifact only |
| BLOODCHAOS ORDER prototype | Repository root (`src/`, `package.json`, `capacitor.config.json`) | Separate Three.js/Vite project; not the production app |

## Production identity checked

- Android package: `com.bloodchaos.ban`
- Current manifest version: `1.7.294`
- Current versionCode: `410`
- Current release: [v1.7.294](https://github.com/stevenquestore-lgtm/order/releases/tag/v1.7.294)
- Current APK checksum: `7561d01dea8d5eb942f039582935c5935ffe730802d066b07757312b80eec8a8`

Do not copy the ORDER prototype APK or any debug/validation/candidate artifact into the BLOODCHAOS updater.

## Workflow responsibilities

1. Production publication is manual and belongs to `.github/workflows/bloodchaos-ban.yml`.
2. `.github/workflows/bloodchaos-validation.yml` runs regression tests and build gates; it does not publish to Releases.
3. `bloodchaos-ban/.github/workflows/android-apk.yml` is nested below the repository's root `.github/workflows` directory and is **not loaded as an active GitHub Actions workflow**. The validation workflow itself builds the BAN debug APK.
4. Root `.github/workflows/android-apk.yml` builds the separate ORDER prototype.
5. The production workflow checks the configured Supabase project ref before building.

## Repository protection observation

At review time, `main` was not protected and the repository had no rulesets. This map records the observed state; it does not silently change repository permissions or merge policy. A later hardening step should configure required checks only after the exact required check names and the user's preferred merge process are agreed.

## Data safety

- The production Supabase project is `xqesmgtcxzafhsclwway`.
- Do not reset the production database, replay the full schema over it, or delete legacy XP/pet records as part of UI cleanup.
- Migration history and source files are not yet fully reconciled. Follow `BLOODCHAOS_MIGRATION_RECONCILIATION.md` before applying any new SQL migration.
- Keep old records readable until a verified compatibility/migration plan exists.

## Product-surface boundary retained by the audit branch

- The visible navigation entry still opens HIKARI in the same place. Her avatar, chat, voice input/output, accessories, and wardrobe remain.
- The old companion mood, connection-status card, achievements/history, and safety note are hidden from the user interface.
- The legacy companion state/sync code and storage keys remain in place as a compatibility adapter for existing Hikari cosmetics and saved state. No pet tables, records, local storage keys, or offline queues are deleted.
- The standalone BLOOD AI screen and its client UI script are removed from the app shell. HIKARI still uses `BloodChaosOnline.askBloodAI` in `online.js` and the existing server-side `blood-ai` Edge Function as its answer backend. The backend is not the retired standalone screen.
- The old BLOOD PASS page is removed from the app shell. `BloodSeasonPass.paintProfile` remains to preserve previously earned seasonal rewards in the profile.
- XP records, XP reward logic, and XP-to-BC conversion are **not changed in this step**. That is a separate economy migration and must not be mixed into this product-surface cleanup.
