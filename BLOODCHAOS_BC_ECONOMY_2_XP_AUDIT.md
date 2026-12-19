# BLOODCHAOS — BC Economy 2.0 / XP dependency audit

Audit date: 2026-12-20
Branch: `feature/bc-economy-2-xp-retirement`
Base: `main` at `fbb6eb6d94c47c7db91bafa5ca433150b09cf3e7`
Scope: read-only repository and production Supabase inspection. No production writes.

## Verified repository state

- Repository: `stevenquestore-lgtm/order`; default branch: `main`.
- Working branch exists and is exactly one commit ahead of main; no source-code changes yet. Its only change so far is the product/architecture plan.
- Recursive tree at the working branch contains 398 files (tree response not truncated).
- The repository contains two app surfaces: production Android app under `bloodchaos-ban/app/` and a separate root Vite/Three.js prototype. Economy changes must target the production Android app and its canonical Supabase migrations, not the prototype.
- The production release workflow is `.github/workflows/bloodchaos-ban.yml`; validation workflow is `.github/workflows/bloodchaos-validation.yml`. Do not publish from this feature branch.

## Confirmed client-side XP dependencies

### `bloodchaos-ban/app/src/main/assets/www/bcoin-central.js`
- Commander rank calculation is currently based on numeric XP thresholds.
- UI renders current XP, XP remaining to next rank, rank-tree threshold states, and leaderboard rank derived from `p.xp`.
- Commander state snapshot exports XP-based rank fields. This is a primary client migration target.

### `bloodchaos-ban/app/src/main/assets/www/online.js`
- Player list and global ranking query `profiles.xp`.
- Profile lookup reads XP and paints it in the online profile.
- `syncXp()` reads `profiles.xp`, updates UI and ranking; listens to `bc:xp-awarded`.
- Admin player list renders XP and has XP adjustment controls.
- Admin status/help text still advertises XP administration.
- This is not safe to remove by hiding a label only: queries, state, listeners, and RPC actions must be migrated together.

### Other inspected clients
- `steel-arena.js` posts a `bc-steel-reward-confirmed` message carrying an `xp` property.
- `pet-brain.js` and `pet-companion-os.js` listen for `bc:xp-awarded`; the visible Hikari surface is retained, so pet legacy state must be separated from retired XP gameplay rather than deleted casually.
- `bloodchaos-coins.js` contains no direct XP references in the inspected source and remains the BCoin client contract.
- `bc-underground-2.js` contained no direct XP references in the inspected source.

## Confirmed live Supabase XP dependencies

Read-only catalog query against project `xqesmgtcxzafhsclwway` returned XP-named columns in:
- `profiles.xp`
- `xp_ledger.amount` and ledger metadata
- `bc_arcade_accounts.daily_xp, verified_xp`
- `bc_arcade_sessions.reward_xp`
- `bc_coin_season_accounts.daily_xp, xp`
- `bc_season_accounts.xp`
- `bc_steel_accounts.daily_xp`
- `bc_steel_rewards.xp`
- `bc_steel_runs.xp_awarded`
- `duel_rewards.xp_awarded`
- `bc_pet_accounts.xp` (legacy pet XP; preserve until compatibility use is mapped)

The broad catalog search also matched unrelated columns whose names merely contain the letters `xp` (for example `expires_at`); those are false positives, not XP mechanics.

Live XP-related functions include:
- `bc_add_xp(integer)`
- `bc_admin_adjust_xp(uuid,bigint,text)`
- XP-aware game/season/Commander functions including `bc_arcade_action`, `bc_award_duel_rewards`, `bc_coin_season_action`, `bc_commander_progress_action`, `bc_commander_weekly_exam_action`, `bc_season_action`, `bc_steel_action`, and pet compatibility functions.
- Trigger functions `bc_commander_training_pass_xp_trigger()` and `bc_underground_campaign_pass_xp_trigger()`.

Live triggers found:
- `bc_commander_training_state.bc_commander_training_pass_xp`
- `bc_underground_story_state.bc_underground_campaign_pass_xp`

These trigger names and callers need body-level review before any detachment or replacement.

## Confirmed migration-level XP dependencies

- `20261216231412_bc_commander_2_progression_weekly_exam_medals_pass_xp.sql` awards verified BLOOD PASS XP.
- `20261217045200_bc_coin_season_pass_v1.sql` implements a season account whose level and rewards are calculated from XP derived from trusted positive BCoin ledger entries.
- `20261218220000_retire_legacy_coin_season_xp_trigger.sql` detaches one legacy season-XP listener but leaves its function for compatibility.
- Existing migration `20261219010000_bc_coin_remove_client_ledger_payload.sql` changes the BCoin RPC response contract. Do not apply it blindly: the client must be checked for ledger consumption and the live RPC contract must be compared before any adoption.

## Required next inspections before implementation

1. Inspect full definitions and call paths for every XP-related live RPC, trigger, and policy; map exact source migrations and identify drift from live schema.
2. Scan all production client scripts, HTML, CSS, tests, workflows, Edge Functions, backup/restore payloads, and migration files for XP award/read/admin paths. GitHub code search API returned no indexed matches, so source inspection must use repository tree and file retrieval rather than treating empty search results as proof of absence.
3. Identify the authoritative non-XP Commander rating inputs and verify source events are server-validated.
4. Define season progression from explicit activity/challenge counters and reward claim state; do not infer levels from XP or from arbitrary BCoin ledger entries.
5. Define reward amounts and idempotency keys for Arcade, Duel, Steel Arena, Underground, Command Center, Research, Tasks, and Events.
6. Write forward-only migration(s) and regression fixtures only after the above contracts are established.

## Preservation / safety gates

- No production SQL has been written.
- Do not convert XP into BCoin at 1:1 or otherwise mint BCoin from historic XP.
- Do not drop `profiles.xp`, `xp_ledger`, or XP columns in the first migration.
- Preserve all BCoin balances, ledger rows, inventory, purchase history, profile/account data, Command Center rooms/upgrades, research, Underground progress, medals, achievements, rewards, and collections.
- Keep the existing BCoin RPC response payload (including `state.ledger`) until every client and test proves a compatible migration.
- Keep Hikari in its existing location; preserve cosmetics and legacy companion state adapters.
- No production deploy, Supabase migration apply, PR merge, or APK publication from this audit step.
