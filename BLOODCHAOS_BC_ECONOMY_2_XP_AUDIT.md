# BLOODCHAOS — BC Economy 2.0 / XP dependency audit

Audit date: 2026-12-20
Branch: `feature/bc-economy-2-xp-retirement`
Base: `main` at `fbb6eb6d94c47c7db91bafa5ca433150b09cf3e7`
Scope: initial read-only repository and production Supabase inspection, followed by isolated feature-branch implementation. No production writes.

## Verified repository state

- Repository: `stevenquestore-lgtm/order`; default branch: `main`.
- Working branch contains an isolated draft implementation and PR #101; it is not merged into main.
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
- The un-applied ledger-removal draft was replaced by `20261219010000_bc_coin_preserve_client_ledger_payload.sql`, an intentional no-op. The live client still consumes `state.ledger`; keep that RPC payload until every installed client is migrated.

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
- Keep Hikari in its existing location; preserve her wardrobe/accessories and dedicated Winter Arcade. Retire the old pet gameplay API; retain its historical database rows without exposing pet progression.
- No production deploy, Supabase migration apply, PR merge, or APK publication from this audit step.


## Implementation findings and current status

The initial dependency lists above record the state before implementation. The following items have since been addressed in the draft branch:

- `bcoin-central.js`: Commander now uses verified rating points and preserves the 20-rank ladder/achievement identifiers. A one-time legacy rating offset is seeded from existing XP minus already-counted verified results, so the existing rank is not downgraded; the runtime Commander RPC never reads XP.
- `online.js`: XP reads, XP display, XP event listener and XP admin controls were removed; profile/ranking use Commander rating and the admin list uses `bc_admin_list_players_v2`.
- `steel-arena.js`: wallet and garage purchases now use BCoin; client XP/credit reward payloads were removed.
- `app.js`: Arcade local XP awards were removed; holiday tree cosmetics migrate once from legacy XP thresholds to game-count milestones; Blood Pass is read-only archive; casino local balance is no longer treated as spendable currency.
- `hikari-learning.js`: Commander context reads rating, rank thresholds and achievements instead of XP.
- `hikari-snowball.js`: server-confirmed daily reward is BCoin, not XP/bond/happiness.
- `pet-brain.js` and `pet-companion-os.js` are not loaded by the current Hikari page. The final forward migration `20261220142000` retires all old pet gameplay RPC actions and leaves only Hikari appearance load/update (skin and accessory). Existing companion rows and old progression values remain stored and unchanged as archive data.
- `blood-ai.js`: dormant help copy now describes BCoin and the retired XP system instead of teaching the old mechanics.

Additional currency inventory:
- Only two separate spendable secondary balances were found in the live schema: `bc_steel_accounts.credits` and `bc_casino_accounts.balance`.
- Both are migrated to the shared BCoin wallet with one-time idempotent ledger entries; their old values are retained in `legacy_credits` and `legacy_balance`.
- `commendation_points` and `expedition_score` are progression/score metrics, not spendable currencies.

Important live/source drift:
- The live `bc_casino_action` RPC is materially older than the server-authority implementation present in the repository source migration. The draft uses a new forward-only replacement based on the server-authoritative action contract, then routes all casino spend/earn deltas through BCoin.
- Live migration history and the nested config point to `bloodchaos-ban/supabase/` as the current migration source; root `supabase/` appears legacy. Verify the CLI project link and working directory before applying anything. The draft migrations are not applied.

## Current safety status

- Production Supabase: untouched.
- `main`: untouched.
- PR #101: draft only, not merged.
- Production release workflow: not triggered.
- APK: no release candidate published.
- XP history/columns: retained and documented as archive-only.
- BCoin RPC response including `state.ledger`: preserved.
- PostgreSQL 17 runtime tests passed in GitHub Actions run `50629811517` for Season 2.0 activity/rewards, Commander rating/achievement unlocks, and Hikari-only appearance with retired pet actions.
- Full validation workflow passed on commit `08ca7af863702e68f40038959438dc90fd326f34`, including JavaScript syntax, SQL syntax, regression suites, debug APK build, signed release-candidate build, APK signature/metadata verification, and old-to-new APK upgrade compatibility.
- Security review explicitly restricts the Commander rating RPC and XP-free admin player listing to authenticated users; PostgreSQL runtime coverage confirms anonymous callers cannot execute the Commander RPC and verifies that a 1300-point legacy Commander remains at rating 1300 / rank 6 after the one-time snapshot.
- Validation artifacts were uploaded as `BLOODCHAOS-debug-validation-only` and `BLOODCHAOS-1.7.294-signed-candidate`; these are CI artifacts only, not a production release or auto-update publication.
- PR #101 remains open and mergeable but intentionally unmerged; no production migration or release workflow was run.


Additional integration completed after the initial checkpoint:
- Private room prototype selectively ported from `recovery/v1.7.159-private`; current mainline app code was retained rather than merging the older branch wholesale. The prototype passcode is client-side only and is not secure access control for paid/private content.
- Tik Blood sound preference now defaults ON under a new preference key; playback is started on the first user gesture to respect mobile autoplay restrictions.
- Hikari remains in place; the optional Winter Arcade now awards one server-authoritative 5 BC daily claim.
- Season 2.0 is separate from the archived legacy season table: 30 levels, 100 activity points per level, daily cap 100. Verified sources include Arcade, Duel, Steel Arena, contracts, Underground operations/bosses/secret rooms, Winter Wonder, Hikari Winter Arcade and daily login. Casino and store transactions do not generate season activity.


## Additional audit checkpoint — 2026-12-20

Read-only production snapshot (values may change if the app continues to be used before deployment):
- BCoin wallet: balance 485; lifetime earned 1,195; lifetime spent 710; ledger entries 23; inventory rows 2.
- Existing server-owned casino balance: 530; existing Steel Arena credits: 50. The forward migrations convert these two server balances exactly once into BCoin. At the snapshot values, the resulting wallet balance would be 1,065 (485 + 530 + 50), before any intervening transactions. Both old balances remain in non-spendable archive columns.
- Existing progress rows: 9 Steel runs / 6 Steel rewards; 4 Arcade sessions; 1 Command Center state; 1 Underground profile / 3 story rows; 1 Hikari appearance row.
- Existing XP archive totals: profile 1,300; old coin-season 480; Blood Pass 222; Arcade daily 10 / verified 30 / session rewards 30; Steel daily 200 / reward 600 / run 600; retired pet 99. These values are not converted to BCoin and are not deleted.

Additional fixes from the dependency audit:
- The old Hikari importer now accepts only appearance fields (skin/accessory). A PostgreSQL runtime test confirms imported level, XP, needs, and pet achievements remain unchanged.
- Season 2.0 now counts verified Commander-training ledger events (5 points) and a passed weekly exam (20 points), using unique event keys and an idempotent weekly-exam trigger.
- Confirmed legacy Commander-training and Underground-story XP triggers are dropped by the retirement migration; medals and other verified progression remain.
- The BCoin state.ledger response remains unchanged for installed-client compatibility.

Validation:
- Commander rating, Hikari retirement/appearance import, and Season 2.0 PostgreSQL runtime jobs all passed in GitHub Actions run 50634740816.
- The Android/JS validation job was still building the debug APK at the time of this note.
- Production Supabase, main, and production release workflow remain untouched.


## Final validation checkpoint — 2026-12-20

- Latest full GitHub Actions run: 50635844866 — all four jobs succeeded: JS/SQL/regression validation and Android build, Commander rating PostgreSQL runtime, Season 2.0 PostgreSQL runtime, and Hikari-only pet retirement PostgreSQL runtime.
- Signed candidate: BLOODCHAOS 1.7.294. Release signature/metadata checks passed; old-to-new package ID, versionCode and signing-certificate compatibility check passed. Candidate artifact ID: 17370281733.
- Hikari client now syncs only skin/accessory; retired gameplay actions are blocked client-side and server-side. Old queued/pending gameplay actions are discarded during account sync; only pending cosmetic updates are replayed. The old connection-status label is removed. Hikari chat/voice assistant, wardrobe, accessories and Winter Arcade remain.
- Season 2.0 includes verified Commander training (5 activity points per ledger event) and weekly exam pass (20 points), with idempotent event keys. Runtime tests passed.
- Production snapshot remains unchanged; no Supabase migrations were applied. `main` remains unchanged. PR #101 remains open and draft; no release was published.
- Candidate artifact ZIP is approximately 381 MB. Treat it as an internal test candidate for now; review bundled asset weight before wider distribution.


## Full migration-chain runtime checkpoint — 2026-12-20

- GitHub Actions run 50638683413: `full-economy-runtime`, `commander-rating-runtime`, `season2-runtime`, and `pet-retirement-runtime` all passed; the main validation job had completed all JS/SQL/regression checks and was building the APK at this checkpoint.
- The full economy test replays all 13 PR migrations against an isolated PostgreSQL 17 database built from the canonical app schema plus the existing BCoin baseline tables.
- Verified server-owned balances: starting BCoin 485 + Casino 530 + Steel 50 = 1065 BCoin; lifetime earned 1195 -> 1775; lifetime spent remains 710. Casino/Steel source balances are zeroed and preserved as archive values (530 / 50).
- Re-running the Steel and Casino conversion migrations does not double-credit the wallet; exactly two conversion ledger entries remain.
- Untrusted local Casino balance 1234 and Steel credits 900 are archived, not minted into BCoin. Existing server-owned progress blocks local overwrite.
- Arcade, Duel and Steel Arena reward triggers were exercised; Arcade/Duel/Steel rewards are BCoin-only, Duel retry is idempotent, and XP reward fields remain zero. Existing Duel trigger is reused; no duplicate payout trigger is installed.
- Existing profile XP 1300, old season XP 480 / daily 190, Hikari level 50 / archived XP 99, Royal skin, Santa accessory and two inventory entries remain unchanged in the isolated migration test.
- Production Supabase remains untouched; no migration has been applied to production. `main` remains unchanged and PR #101 remains draft.


## Final signed candidate checkpoint — 2026-12-20

- Latest GitHub Actions run 50638683413: all five jobs succeeded — full economy migration-chain runtime, Commander rating runtime, Season 2.0 runtime, Hikari-only pet retirement runtime, and full validation/build.
- Signed APK candidate version 1.7.294 is uploaded as artifact `BLOODCHAOS-1.7.294-signed-candidate` (artifact ID 17371471413). Signature/metadata verification and old-to-new installed-APK compatibility checks passed.
- Candidate artifact ZIP size: 381,242,959 bytes (about 363.5 MiB). This is an internal test candidate; bundled media/assets should be reviewed before wider distribution.
- No production migration was applied, no production release was published, `main` remains unchanged, and PR #101 remains draft.
