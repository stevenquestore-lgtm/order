# BLOODCHAOS GLOBAL UPGRADE — Stage 3: data and migration integrity audit

Audit date: 2026-12-24
Target Supabase project: `xqesmgtcxzafhsclwway`
Repository baseline: `main`; candidate code is being accumulated for the later combined update.

## Scope

Read-only review of production migration history, the current repository migration files, BCoin ledger consistency, and preserved progression records. No SQL, schema, account, wallet, inventory, research, room, reward, or save data was changed.

## Production project status

- Supabase project status: `ACTIVE_HEALTHY`.
- PostgreSQL engine: 17; current reported version: 17.12.0.002.

## Migration inventory

Current read-only inventory:

- 111 local SQL migration files: 18 in the shared `supabase/migrations/` directory and 93 in `bloodchaos-ban/supabase/migrations/`.
- 114 applied production migration records.
- 104 normalized migration names match after removing filename timestamp prefixes.
- 7 local migration names have no exact normalized match in production history.
- 9 applied production migration names have no exact normalized match in the current repository.

### Local migrations without an exact applied-history name

- `bc_command_center_technology_tree_v2`
- `bc_command_center_research_lab_v1`
- `bc_command_center_department_operations_v1`
- `bc_underground_loadout_combat_perks_v1`
- `bc_command_center_defense_perimeter_v1`
- `bc_command_center_project_blood_campaign_v1`
- `bc_armory_project_blood_relic_v1`

A read-only catalog check confirmed the expected major tables, columns, and function signatures associated with these files are present in production. This establishes object presence only; it does not prove byte-for-byte equivalence between each historical migration and the current live function definition. Several functions may have been replaced by later migrations.

### Applied records without an exact local source

- `bloodchaos_notifications_admin_control_v2`
- `bloodchaos_owner_only_role_management`
- `bloodchaos_admin_audit_all_mutations`
- `bloodchaos_xp_admin_bounds`
- `pre_bloodchaos_migration_backup_20261215`
- `bloodchaos_bcoin_winter_collectibles`
- `bc_commander_rank_achievements_v1`
- `bc_commander_leaderboard_rank_fix`
- `bc_winter_wonder_collection_schedule_fix`

A search of the current repository did not recover standalone source files for these records. Do not fabricate replacement migration files, mark records applied, replay migrations, rename files, or reset the database. Recovery should use trusted Git history, archived PR patches, or verified object definitions.

## BCoin integrity snapshot

Read-only aggregate checks returned:

- 3 BCoin accounts and 104 ledger rows.
- Total current wallet balance: 810 BC.
- Total lifetime earned: 3,500 BC; total lifetime spent: 2,690 BC.
- No negative wallet balances, negative ledger balances, duplicate non-null idempotency keys, or account/latest-ledger balance mismatches among accounts with ledger history.
- No ledger user without a wallet account.
- One wallet account has no ledger rows; its balance and lifetime totals are all zero. It was left unchanged.
- No ledger rows missing source or idempotency key.
- No negative inventory purchase prices; 5 inventory rows are present.

The snapshot is aggregate-only and does not identify account holders. These checks are a point-in-time consistency check, not a guarantee against future runtime bugs.

## Progression and save-preservation indicators

The read-only catalog contains one Command Center state row, one Underground profile row, and five BCoin inventory rows. No research event rows were present at the time of the check. No rows were modified.

## Supabase advisor findings — deferred, not changed

The critical-severity advisor query returned no findings. Warning-level checks reported:

- 71 `SECURITY DEFINER` functions executable by the authenticated role. Each must be reviewed individually for its intended authorization guard; this is not proof that all 71 are exploitable.
- One table, `public.user_blocks`, has overlapping permissive SELECT policies with different semantics.
- Leaked-password protection is disabled in Supabase Auth.

API protection/rate-limiting and authorization hardening were explicitly deferred by the user. No function grants, RLS policies, Auth settings, or API controls were changed in this stage. Do not bulk-revoke or rewrite these objects.

## Decision and next steps

1. Preserve the current production database and migration history exactly as they are.
2. Recover the nine missing applied migration sources from trusted history or document each as unrecoverable; never reconstruct and replay them by guesswork.
3. For the seven local unmatched migrations, compare current function definitions and table constraints against later source migrations to establish which changes were superseded and which are still required.
4. Keep API security hardening in a separate future scope, as requested.
5. Continue the global app audit only after the migration discrepancies are classified. Any required schema work must be additive, isolated, tested against a disposable PostgreSQL database, and separately approved before production application.

## Explicit non-changes

- No production SQL or DDL was executed.
- No migrations were applied, rolled back, renamed, deleted, or marked as applied.
- No BCoin balances, ledger rows, accounts, inventory, research, rooms, rewards, or saves were changed.
- No API protection, RLS, function grants, or Auth settings were changed.
- No production APK was published.
