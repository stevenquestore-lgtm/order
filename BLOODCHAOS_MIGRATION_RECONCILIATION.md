# BLOODCHAOS Supabase migration reconciliation

Review target: production project `xqesmgtcxzafhsclwway`, repository `main` at commit `0cbe3658d7050844844011e76a65b48172bd64a0`, reviewed 2026-12-22.

## Scope and exclusions

This maintenance pass explicitly excludes Tik Blood, all Tik Blood code and migrations, Private password/access logic, and API protection/rate-limiting work. No changes were made to those areas.

## Current inventory

The repository has two migration directories:

- `supabase/migrations/` — legacy/shared platform migrations.
- `bloodchaos-ban/supabase/migrations/` — BLOODCHAOS feature migrations.

Baseline inventory before the FK-index migration on 2026-12-22:

- 97 SQL migration files across both directories.
- 100 applied migration records in production.
- 84 database migration names matched a local source file after removing the timestamp prefix.
- 16 applied database migration names had no same-named source file in the repository.
- 14 local migration names had no same-named applied database record.
- Four duplicate timestamp groups existed in `bloodchaos-ban/supabase/migrations/`.

Post-migration inventory: 98 local SQL files and 101 applied production records; 85 normalized names match, with 16 applied records and 14 local migrations still unmatched. The new FK-index migration is the one additional matched file/record.

The inventory compares normalized migration names, not timestamps. Production assigned different version timestamps to several migrations whose local filenames use a timestamp prefix; therefore a timestamp-only comparison is not meaningful.

## Applied database records without same-named local sources

| Applied DB version | Applied migration name |
|---|---|
| `20261214022332` | `bloodchaos_notifications_admin_control_v2` |
| `20261214022609` | `bloodchaos_owner_only_role_management` |
| `20261214022624` | `bloodchaos_admin_audit_all_mutations` |
| `20261214022648` | `bloodchaos_xp_admin_bounds` |
| `20261214210104` | `pre_bloodchaos_migration_backup_20261215` |
| `20261216212633` | `bloodchaos_bcoin_winter_collectibles` |
| `20261216220050` | `20261217070000_bc_coin_cases_v1` |
| `20261216220635` | `20261217080000_bc_coin_profile_frames_expansion_v1` |
| `20261216221510` | `bc_commander_rank_achievements_v1` |
| `20261216221614` | `bc_commander_leaderboard_rank_fix` |
| `20261217175810` | `bc_winter_wonder_collection_schedule_fix` |
| `20261221164325` | `20261221100000_bc_steel_arena_reforged_vehicle_roster` |
| `20261221164328` | `20261221120000_bc_steel_arena_modular_system` |
| `20261221164330` | `20261221140000_bc_steel_arena_tactical_equipment` |
| `20261221164332` | `20261221160000_bc_steel_arena_progression_contracts` |
| `20261221164336` | `20261221180000_bc_steel_arena_collection_cosmetics` |

These records must not be deleted or fabricated into "original" SQL files. The five 2026-12-21 Steel Arena records appear to have been applied under timestamp-prefixed names; compare their exact SQL against the corresponding local files before classifying them as missing logic.

## Local source migrations without same-named production records

| Repository file | Required treatment |
|---|---|
| `bloodchaos-ban/supabase/migrations/20261217070000_bc_coin_cases_v1.sql` | Compare live function/table definitions; production history uses a timestamp-prefixed name. |
| `bloodchaos-ban/supabase/migrations/20261217080000_bc_coin_profile_frames_expansion_v1.sql` | Compare live schema; production history uses a timestamp-prefixed name. |
| `bloodchaos-ban/supabase/migrations/20261217132000_bc_command_center_technology_tree_v2.sql` | Object-by-object comparison required. |
| `bloodchaos-ban/supabase/migrations/20261217133000_bc_command_center_research_lab_v1.sql` | Object-by-object comparison required. |
| `bloodchaos-ban/supabase/migrations/20261217170000_bc_command_center_department_operations_v1.sql` | Object-by-object comparison required. |
| `bloodchaos-ban/supabase/migrations/20261217170000_bc_underground_loadout_combat_perks_v1.sql` | Object-by-object comparison required. |
| `bloodchaos-ban/supabase/migrations/20261217190000_bc_command_center_defense_perimeter_v1.sql` | Object-by-object comparison required. |
| `bloodchaos-ban/supabase/migrations/20261217213000_bc_command_center_project_blood_campaign_v1.sql` | Object-by-object comparison required. |
| `bloodchaos-ban/supabase/migrations/20261217214000_bc_armory_project_blood_relic_v1.sql` | Object-by-object comparison required. |
| `bloodchaos-ban/supabase/migrations/20261221100000_bc_steel_arena_reforged_vehicle_roster.sql` | Compare with applied record `20261221164325`. |
| `bloodchaos-ban/supabase/migrations/20261221120000_bc_steel_arena_modular_system.sql` | Compare with applied record `20261221164328`. |
| `bloodchaos-ban/supabase/migrations/20261221140000_bc_steel_arena_tactical_equipment.sql` | Compare with applied record `20261221164330`. |
| `bloodchaos-ban/supabase/migrations/20261221160000_bc_steel_arena_progression_contracts.sql` | Compare with applied record `20261221164332`. |
| `bloodchaos-ban/supabase/migrations/20261221180000_bc_steel_arena_collection_cosmetics.sql` | Compare with applied record `20261221164336`. |

## Duplicate local timestamp groups

- `20261217133000`: command-center research lab / underground secret codex.
- `20261217150000`: blueprint armory kits / underground branching story.
- `20261217170000`: department operations / underground loadout combat perks.
- `20261218020000`: Winter Wonder collection / Winter Wonder events collection.

Do not rename these files until their actual applied order, references, and CI assumptions are established. Renaming already-applied migrations can create a second source of drift.

## Live schema checks

Production project status: `ACTIVE_HEALTHY`, PostgreSQL 17.

Read-only catalog checks on 2026-12-22 found:

- No ordinary tables in the `public` schema without a primary key.
- 20 foreign-key columns initially lacked a matching leading index; an additive migration (`20261222162947_add_missing_fk_indexes_non_tikblood.sql`) has now created all 20 indexes in production and the catalog verification found all 20 present.
- `user_blocks` has overlapping permissive SELECT policies. One policy allows owners to manage their own block rows, another allows either participant to read relevant rows, and a separate account-lock policy gates operations. Do not combine these blindly: policy semantics differ, and a rewrite must preserve the read-own-or-relevant-block behavior and account-lock restrictions.

The 20 indexes added and verified are:

`chat_messages(user_id)`, `direct_messages(recipient_id)`, `user_blocks(blocked_id)`, `user_reports(reported_id)`, `duel_rooms(guest_id)`, `duel_rooms(host_id)`, `duel_rooms(winner_id)`, `bc_notifications(created_by)`, `bc_user_sanctions(created_by)`, `bc_admin_audit(actor_id)`, `duel_authority(winner_id)`, `duel_rewards(user_id)`, `bc_steel_rewards(user_id)`, `bc_coin_inventory(item_id)`, `bc_coin_equipment(item_id)`, `bc_coin_case_openings(item_id)`, `bc_underground_boss_rewards(battle_id)`, `bc_winter_wonder_claims(box_id)`, `bc_winter_wonder_box_collection(box_id)`, `bc_steel_wave_rewards(run_id)`.

The pre-migration catalog check confirmed no valid index with the FK column as its leading key. All affected tables were small (8–64 kB total relation size at review time). The migration used additive `CREATE INDEX IF NOT EXISTS` statements only; it did not alter rows, constraints, balances, or save data.

## Read-only economy integrity checks

Aggregate checks on production confirmed no negative BCoin balances or lifetime totals, no duplicate ledger `(user, source, source_key)` entries, no duplicate case-opening request IDs, and no mismatch between the current BCoin account balance and the latest/net ledger balance. Legacy XP values remain present in historical/compatibility columns in season and Steel Arena records; those fields were deliberately left untouched so old progress is not erased.

## Safety decision

One additive production migration was applied: `20261222162947` (`add_missing_fk_indexes_non_tikblood`). It created 20 verified FK indexes. No tables, rows, accounts, BCoin balances, research, rooms, rewards, or saves were modified. No existing migration was repaired, deleted, renamed, or replayed.

The migration history remains a reconciliation task. The source repository and production history are not sufficiently aligned to safely replay or blanket-repair migrations. The five Steel Arena timestamp-prefixed records should be matched against their local SQL before any reconciliation operation.

## Required next procedure

1. Diff full live definitions for the 14 unmatched local migrations and the 16 unmatched applied records.
2. Recover original sources from trusted historical artifacts where possible; otherwise label reconstructions clearly as reconstructions.
3. Establish one canonical migration directory and explicit ownership for the legacy directory.
4. Resolve timestamp collisions only after checking production order and all references.
5. Completed: reviewed and added the 20 missing FK indexes in migration `20261222162947`; post-apply catalog verification found all 20.
6. Rewrite the `user_blocks` policies only with a behavior-preserving test matrix.
7. Validate a fresh disposable database from the canonical chain and compare it with production.
8. Keep production changes additive and separately reviewed.

## Prohibited shortcuts

- Never run `supabase db reset` against production.
- Never run `schema.sql` against the live database as a blanket repair.
- Never mark migrations applied just to silence drift warnings.
- Never delete unmatched migration files.
- Never remove legacy XP fields that are still required to import old saves or preserve historical records.
- Never alter Tik Blood, Private password/access logic, or API protection in this maintenance scope.
