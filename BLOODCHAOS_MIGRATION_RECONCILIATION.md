# BLOODCHAOS Supabase migration reconciliation

Review target: production project `xqesmgtcxzafhsclwway`, repository `main` as of 2026-12-19.

## Findings

The repository has two migration directories:

- `supabase/migrations/` — legacy/shared platform migrations.
- `bloodchaos-ban/supabase/migrations/` — BAN/BLOODCHAOS feature migrations.

The live database reports 73 applied migration records. The repository currently contains 71 SQL migration files across those two directories, but filenames and database migration history are not fully aligned.

Verified facts:

- 64 database migration names have a same-named source migration file after normalizing the timestamp prefix.
- 9 applied database migration names have no same-named migration file in the current repository.
- 8 repository migration names are not present in the database migration history.
- Four timestamp collisions exist in `bloodchaos-ban/supabase/migrations/`:
  - `20261217133000`: research lab / underground secret codex.
  - `20261217150000`: armory kits / underground branching story.
  - `20261217170000`: department operations / underground loadout combat perks.
  - `20261218020000`: Winter Wonder collection / Winter Wonder events collection.

The database migration records and repository files also use different timestamps for several same-named migrations. A filename-only timestamp comparison is therefore not a reliable indication that a migration is missing or pending.

## Exact unmatched records

### Applied in production, no same-named source file found in the current repository

| Applied DB version | Applied migration name |
|---|---|
| `20261214022332` | `bloodchaos_notifications_admin_control_v2` |
| `20261214022609` | `bloodchaos_owner_only_role_management` |
| `20261214022624` | `bloodchaos_admin_audit_all_mutations` |
| `20261214022648` | `bloodchaos_xp_admin_bounds` |
| `20261214210104` | `pre_bloodchaos_migration_backup_20261215` |
| `20261216212633` | `bloodchaos_bcoin_winter_collectibles` |
| `20261216221510` | `bc_commander_rank_achievements_v1` |
| `20261216221614` | `bc_commander_leaderboard_rank_fix` |
| `20261217175810` | `bc_winter_wonder_collection_schedule_fix` |

### Source migration file exists, but no same-named applied DB record was found

| Repository file | Status |
|---|---|
| `bloodchaos-ban/supabase/migrations/20261217132000_bc_command_center_technology_tree_v2.sql` | Unmatched; schema comparison required |
| `bloodchaos-ban/supabase/migrations/20261217133000_bc_command_center_research_lab_v1.sql` | Unmatched; schema comparison required |
| `bloodchaos-ban/supabase/migrations/20261217170000_bc_command_center_department_operations_v1.sql` | Unmatched; schema comparison required |
| `bloodchaos-ban/supabase/migrations/20261217170000_bc_underground_loadout_combat_perks_v1.sql` | Unmatched; schema comparison required |
| `bloodchaos-ban/supabase/migrations/20261217190000_bc_command_center_defense_perimeter_v1.sql` | Unmatched; schema comparison required |
| `bloodchaos-ban/supabase/migrations/20261217213000_bc_command_center_project_blood_campaign_v1.sql` | Unmatched; schema comparison required |
| `bloodchaos-ban/supabase/migrations/20261217214000_bc_armory_project_blood_relic_v1.sql` | Unmatched; schema comparison required |
| `bloodchaos-ban/supabase/migrations/20261219010000_bc_coin_remove_client_ledger_payload.sql` | Unmatched; schema comparison required |

The two migration directories also have separate `config.toml` files and the same production project is referenced by the application. This is another reason not to run a blind CLI migration command from either directory until the canonical migration working directory is explicitly selected.

## Read-only production schema cross-check

A read-only catalog query was run against the live database for the objects named by the eight unmatched repository migrations. The principal target objects are already present:

- Tables: `bc_command_center_state`, `bc_command_center_research_events`, `bc_command_center_operations_state`, `bc_command_center_defense_state`, `bc_command_center_project_blood_campaign`.
- Columns: `bc_command_center_state.active_research`, `bc_command_center_state.unlocked_technologies`.
- Functions: `bc_armory_action`, `bc_coin_action`, `bc_command_center_action`, `bc_command_center_defense_action`, `bc_command_center_operations_action`, `bc_command_center_project_blood_campaign_action`, `bc_command_center_track_research_unlock`, `bc_commander_training_action`, `bc_underground_boss_action`, `bc_underground_room_action`.

This confirms that the named feature objects exist in production, but it does **not** prove that every function body, trigger, policy, grant, or index exactly matches the local SQL file. Therefore these eight files must be classified as **schema-present / history-unmatched**, not automatically as pending migrations. Compare full object definitions before any replay.

## Safety decision

**No production migration was applied, repaired, deleted, renamed, or replayed during this audit.** No database table, account, BCoin balance, research, room, reward, or save data was changed.

The nine missing source migrations were not recoverable by searching the current default branch. The current schema alone is not enough to reconstruct their original migration intent safely. The eight unmatched local migrations also need object-by-object comparison with the live schema before anyone decides whether they are pending, superseded, or already represented by another migration.

## Required reconciliation procedure

1. Export a read-only snapshot of the live schema, including tables, columns, constraints, indexes, policies, triggers, functions, views, and grants.
2. Compare each unmatched local migration's intended objects and operations with the live schema.
3. Recover the nine missing applied migration sources from trusted historical artifacts/backups if available; otherwise create clearly labelled reconstruction records from verified schema evidence, never pretending they are original files.
4. Resolve the four duplicate local timestamps only after establishing the actual applied order and checking references in CI/workflows.
5. Select one canonical migration directory/sequence and explicitly mark the legacy directory's ownership and status.
6. Validate a fresh disposable database from the canonical migration chain, then compare its schema to production.
7. Only after a reviewed diff and a separate explicit approval may any production migration be applied.

## Do not do

- Do not run `supabase db reset` against production.
- Do not run `schema.sql` against the live database as a blanket repair.
- Do not mark migrations as applied merely to silence drift warnings.
- Do not delete the unmatched files; they may contain unrecoverable business logic.
