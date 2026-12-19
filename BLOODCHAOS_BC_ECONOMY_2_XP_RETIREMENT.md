# BLOODCHAOS — BC Economy 2.0 / XP Retirement

Status: implementation branch created; read-only audit in progress.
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
   - Pet progression is out of scope for active gameplay retirement; legacy pet XP is preserved as historical data unless its remaining use is proven.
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
