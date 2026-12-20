# BLOODCHAOS — BC Economy 2.0 / XP Retirement

Status: draft implementation in PR #101; automated validation in progress. Production Supabase and main remain untouched.
Branch: `feature/bc-economy-2-xp-retirement`
Base: `main` at `fbb6eb6d94c47c7db91bafa5ca433150b09cf3e7`

## Product decision
BCoin is the only spendable/earnable game currency. XP is retired from player-facing gameplay, progression, rewards, and administration. Non-currency progression (Commander rank, medals, achievements, campaign completion) remains and must be based on verified gameplay/challenges, not XP. No XP-to-BC 1:1 conversion.

## Preservation invariants
- Preserve auth accounts, profiles, BCoin account balances, BCoin ledger, inventory, purchases, research, Command Center rooms/upgrades, Underground state, achievements, rewards, collections, and backups.
- Preserve historical XP records in an archive until dependency checks and parity tests pass; do not drop tables/columns in the first migration.
- Do not change Hikari placement, startup/auth, Tik Blood, music, or unrelated modules.
- Keep production database untouched until the implementation is validated and explicitly approved for deployment.
- Keep the existing BCoin RPC response contract (including ledger data) until all clients and tests prove it can change safely.

## Verified production observations (read-only)
- `public.profiles.xp` exists; current profile row count: 1; total XP: 1300.
- `public.xp_ledger` exists; row count: 1; total recorded XP: 100.
- XP-related functions exist: `bc_add_xp`, `bc_admin_adjust_xp`.
- Commander progression currently has an XP-derived score/rank path (see live RPC definition and source migration; must be replaced with a non-XP verified score).
- XP-named columns remain in `bc_arcade_accounts`, `bc_arcade_sessions`, `bc_coin_season_accounts`, `bc_pet_accounts`, `bc_season_accounts`, `bc_steel_accounts`, `bc_steel_rewards`, `bc_steel_runs`, and `duel_rewards`.
- Live triggers named `bc_commander_training_pass_xp` and `bc_underground_campaign_pass_xp` call season activity logic. These names/definitions need semantic review; do not blindly remove.
- Live migration history includes Commander weekly exam XP/medals/pass XP and legacy XP-trigger retirement migrations.
- BCoin account/ledger infrastructure already exists and must remain the source of truth.

## Implementation workstream
1. Complete repository and live-schema dependency inventory: every XP identifier, UI label, RPC, trigger, policy, scheduled job, edge function, test, backup payload, and migration.
2. Define replacement contracts:
   - BCoin rewards for verified game results and approved missions.
   - Commander rating from verified Arcade/Duel/Steel Arena/Underground achievements, independent of XP.
   - Season progress from explicit challenge/activity counters, not XP.
   - Retire old pet gameplay progression and APIs; preserve Hikari's current location, chat/voice assistant, outfits and accessories. Legacy pet XP remains archive-only.
3. Add forward-only, backward-compatible database migration(s): introduce replacement fields/functions first, preserve legacy data, disable only confirmed obsolete award paths, and keep RLS/ACL/security properties.
4. Update client UI and all call sites to remove XP display/award/admin controls and use BCoin or non-currency progress.
5. Update automated tests and SQL runtime fixtures; add regression tests for balances, ledger idempotency, rank parity, season progression, and save preservation.
6. Run validation, JS syntax, SQL checks, Android debug build, signed candidate build, signature/version metadata checks, and inspect complete diff.
7. Only after all gates pass, prepare production migration and release notes. No automatic production deploy from this branch.

## Known hazards
- Do not convert the current 1300 profile XP or 100 ledger XP into BCoin.
- Do not drop `xp_ledger`, XP columns, or legacy tables until all references are mapped and archive strategy is tested.
- Do not remove Commander rank/medal/achievement features with XP.
- Do not modify the existing BCoin ledger response contract as part of this work without a separate verified client migration.
- Do not replay old migrations on production.


## Implementation checkpoint — 2026-12-20

Draft PR: https://github.com/stevenquestore-lgtm/order/pull/101

Implemented in the isolated feature branch so far:

- Commander rank now derives from verified Arcade, Duel and Steel Arena results as a rating, preserving the existing 20-rank ladder and achievement IDs. A one-time legacy rating offset preserves each existing rank without minting BCoin or retaining XP as a runtime dependency.
- Commander UI, online profile/ranking and Hikari's read-only Commander context now use rating rather than XP.
- Arcade and Duel completion paths no longer award XP; verified BCoin reward paths are used.
- Steel Arena garage purchases now use the shared BCoin wallet. Existing server-owned garage credits are converted once to BCoin and archived; untrusted client-imported legacy credits are archived, not minted.
- BLOOD Casino is moved onto the shared BCoin wallet. The previous server token balance is converted once and archived; client-imported legacy balances are archived. Daily wheel prizes have been reduced to a controlled BCoin scale, and the old daily free token balance grant is removed.
- Hikari Winter Arcade now claims one fixed, server-authoritative 5 BC daily reward, with a unique daily ledger key; no XP/bond/happiness reward is emitted from that minigame.
- Legacy Blood Pass progression is retired. Previously unlocked collection rewards remain readable in a read-only archive; season XP actions and listeners are disabled.
- XP award/admin endpoints are retired, and the admin player list now uses an XP-free RPC.
- Legacy companion XP progression is frozen; Hikari stays in its current place and its Commander guidance uses rating.
- Holiday tree unlocks migrate once from old XP thresholds to non-currency game-count milestones, preserving previously unlocked cosmetics.
- New automated tests cover BCoin-only rewards, legacy-balance conversion/archive, Blood Pass retirement, Hikari guidance, Private room prototype, Tik Blood default-on soundtrack and Season 2.0 activity progression.

New forward-only migration files currently in the branch:
- `20261220120000_bc_commander_rating_replaces_xp.sql` (includes a one-time rank-preservation snapshot; runtime rank calculation is XP-free)
- `20261220123000_bc_arcade_duel_rewards_bcoin_only.sql`
- `20261220130000_bc_steel_arena_bcoin_only.sql`
- `20261220133000_bc_retire_blood_pass_xp.sql`
- `20261220134000_bc_retire_xp_admin_and_reward_apis.sql`
- `20261220135000_bc_retire_companion_xp.sql`
- `20261220136000_bc_casino_unified_bcoin.sql`
- `20261220137000_bc_hikari_snowball_bcoin_reward.sql`
- `20261220138000_bc_mark_legacy_xp_archive.sql`
- `20261220139000_bc_season_2_activity_progress.sql`
- `20261220140000_bc_retire_legacy_season_xp_rpc_contracts.sql`
- `20261220141000_bc_season_2_verified_activity_independent_of_coin_cap.sql`
- `20261219010000_bc_coin_preserve_client_ledger_payload.sql` (intentional no-op compatibility migration)

Important: XP columns and the XP ledger are deliberately retained as historical archive fields. No XP is converted to BCoin. Existing server-owned Steel/Casino spendable balances are converted to BCoin exactly once with idempotent ledger entries.

## Remaining deployment gates

1. Complete full repository and Supabase function/trigger/ACL dependency scan, including Underground, Command Center, Research, Tasks, Events, backups and Edge Functions.
2. Finish the Store 2.0 redesign. Season 2.0 now has a separate verified-activity backend and compact BCOIN CENTRAL panel; complete runtime validation and balance tuning. The XP-based pass remains retired. Old Blood Pass/coin-season RPCs return only archived unlocks and cosmetics; Season 2.0 uses a separate activity account and rewards.
3. Resolve the canonical Supabase CLI working directory: the repository contains both root `supabase/` and `bloodchaos-ban/supabase/` configs/migration folders. Do not apply migrations until this is verified.
4. Obtain a clean full GitHub validation run, including JS syntax, all regression tests, SQL parse checks and Android debug build.
5. Perform SQL runtime validation on an isolated disposable database/branch before any production migration. No disposable Supabase branch has been created.
6. Review the complete diff, verify all legacy balances and progress preservation, then prepare one combined release candidate.

No production SQL has been applied, no PR has been merged, and no APK has been published.


## Previous feature integration

- The Private room prototype from `recovery/v1.7.159-private` was selectively ported; the older branch was not merged wholesale because current `main` contains substantially newer app code. The home card, password gate, Google Drive catalogue, CSS and markup are now present in this feature branch.
- Private access currently uses a client-side test passcode and device-local catalogue. It is not secure paid-content access control: the passcode can be extracted from the APK and Google Drive files shared as “anyone with the link” remain directly accessible. Do not monetize or publish sensitive content behind this prototype.
- Tik Blood soundtrack preference now defaults ON using a new versioned preference key. On mobile, actual playback begins on the first permitted user gesture; the sound toggle remains visible, and track titles remain hidden.
- Hikari remains in its existing location as the voice assistant. The optional Hikari Winter Arcade reward now grants one server-authoritative 5 BC daily claim; old pet XP/bond/happiness progression is not awarded by this minigame.

## Season 2.0 activity rules

Season 2.0 is a fresh activity track, separate from the archived XP-based season account:
- 30 levels; 100 activity points per level; 3,000 total points.
- Daily activity cap: 100 points. Verified Arcade/Duel/Steel activity advances the season even when the daily BCoin payout cap is exhausted.
- Verified sources: mini_game 10, tank_duel 20, steel_arena 15, contract_reward 10, underground_reward 25, underground_boss 25, underground_room 15, winter_wonder 25, hikari_snowball 5, daily_login 5.
- Casino gambling, store purchases, legacy balance conversion and season reward ledger entries do not generate activity points.
- Level rewards are credited automatically as BCoin; old season unlocks and cosmetics remain in the legacy account/inventory.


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
