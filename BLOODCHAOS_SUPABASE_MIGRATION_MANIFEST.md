# BLOODCHAOS Supabase migration manifest (read-only reconciliation)

Generated: 2026-12-20  
Database project: `xqesmgtcxzafhsclwway`  
Repository branch inspected: `main`  
Scope: compare live `supabase_migrations.schema_migrations` records with SQL files under both repository migration directories.

> This is a reconciliation manifest, not an instruction to replay or rename migrations. It is documentation only. No database or source migration files were changed.

## Counts

- Live migration records: **73**
- Repository SQL migration files: **71**
- Exact version + name matches: **29**
- Same-name matches with timestamp mismatch: **33**
- Possible timestamp embedded in the database migration name: **2**
- Live entries with no reliable same-name source mapping: **9**
- Repository files with no same-name live entry after the two possible timestamp-name normalizations: **8**

The two possible timestamp-name normalizations are not confirmed historical equivalences. They are marked as candidates only:
- DB name `20261217070000_bc_coin_cases_v1` appears to correspond to file `20261217070000_bc_coin_cases_v1.sql`, while the DB version is `20261216220050`.
- DB name `20261217080000_bc_coin_profile_frames_expansion_v1` appears to correspond to file `20261217080000_bc_coin_profile_frames_expansion_v1.sql`, while the DB version is `20261216220635`.

## Live migration rows

| DB version | DB migration name | Mapping status | Candidate source file |
|---|---|---|---|
| 20261214022332 | `bloodchaos_notifications_admin_control_v2` | NO_SOURCE | — |
| 20261214022609 | `bloodchaos_owner_only_role_management` | NO_SOURCE | — |
| 20261214022624 | `bloodchaos_admin_audit_all_mutations` | NO_SOURCE | — |
| 20261214022648 | `bloodchaos_xp_admin_bounds` | NO_SOURCE | — |
| 20261214100333 | `duel_client_write_lockdown` | EXACT | `supabase/migrations/20261214100333_duel_client_write_lockdown.sql` |
| 20261214100338 | `duel_authoritative_simulation` | EXACT | `supabase/migrations/20261214100338_duel_authoritative_simulation.sql` |
| 20261214210104 | `pre_bloodchaos_migration_backup_20261215` | NO_SOURCE | — |
| 20261214210154 | `duel_simulation_hardening` | EXACT | `supabase/migrations/20261214210154_duel_simulation_hardening.sql` |
| 20261214210158 | `duel_room_rpc_rate_limits` | EXACT | `supabase/migrations/20261214210158_duel_room_rpc_rate_limits.sql` |
| 20261214210200 | `account_chat_moderation_hardening` | EXACT | `supabase/migrations/20261214210200_account_chat_moderation_hardening.sql` |
| 20261214210205 | `casino_server_authority` | EXACT | `supabase/migrations/20261214210205_casino_server_authority.sql` |
| 20261214210208 | `pet_progression_server_authority` | EXACT | `supabase/migrations/20261214210208_pet_progression_server_authority.sql` |
| 20261214210210 | `steel_arena_server_authority` | EXACT | `supabase/migrations/20261214210210_steel_arena_server_authority.sql` |
| 20261214210212 | `season_pass_server_authority` | EXACT | `supabase/migrations/20261214210212_season_pass_server_authority.sql` |
| 20261214210214 | `cloud_backup_conflict_safe_merge` | EXACT | `supabase/migrations/20261214210214_cloud_backup_conflict_safe_merge.sql` |
| 20261214210216 | `sync_pet_local_preferences` | EXACT | `supabase/migrations/20261214210216_sync_pet_local_preferences.sql` |
| 20261214212539 | `legacy_pet_progress_import` | EXACT | `supabase/migrations/20261214212539_legacy_pet_progress_import.sql` |
| 20261214212544 | `legacy_casino_garage_and_arcade_confirmation` | EXACT | `supabase/migrations/20261214212544_legacy_casino_garage_and_arcade_confirmation.sql` |
| 20261216051958 | `unlock_hikari_cosmetics_without_pet_levels` | EXACT | `supabase/migrations/20261216051958_unlock_hikari_cosmetics_without_pet_levels.sql` |
| 20261216210146 | `bloodchaos_bcoin_economy_v1` | EXACT | `supabase/migrations/20261216210146_bloodchaos_bcoin_economy_v1.sql` |
| 20261216210540 | `bloodchaos_bcoin_daily_bonus_separate_from_game_cap` | EXACT | `supabase/migrations/20261216210540_bloodchaos_bcoin_daily_bonus_separate_from_game_cap.sql` |
| 20261216210644 | `bloodchaos_bcoin_daily_three_games_mission` | EXACT | `supabase/migrations/20261216210644_bloodchaos_bcoin_daily_three_games_mission.sql` |
| 20261216212408 | `bloodchaos_bcoin_verified_game_modes` | EXACT | `supabase/migrations/20261216212408_bloodchaos_bcoin_verified_game_modes.sql` |
| 20261216212633 | `bloodchaos_bcoin_winter_collectibles` | NO_SOURCE | — |
| 20261216214503 | `bloodchaos_bcoin_profile_equipment` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217030000_bloodchaos_bcoin_profile_equipment.sql` |
| 20261216215305 | `bc_coin_season_pass_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217045200_bc_coin_season_pass_v1.sql` |
| 20261216215420 | `bc_coin_season_cosmetic_milestones` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217050000_bc_coin_season_cosmetic_milestones.sql` |
| 20261216215855 | `bc_coin_contracts_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217060000_bc_coin_contracts_v1.sql` |
| 20261216220050 | `20261217070000_bc_coin_cases_v1` | POSSIBLE_NAME_TIMESTAMP_DUPLICATION | `bloodchaos-ban/supabase/migrations/20261217070000_bc_coin_cases_v1.sql` |
| 20261216220635 | `20261217080000_bc_coin_profile_frames_expansion_v1` | POSSIBLE_NAME_TIMESTAMP_DUPLICATION | `bloodchaos-ban/supabase/migrations/20261217080000_bc_coin_profile_frames_expansion_v1.sql` |
| 20261216221510 | `bc_commander_rank_achievements_v1` | NO_SOURCE | — |
| 20261216221614 | `bc_commander_leaderboard_rank_fix` | NO_SOURCE | — |
| 20261216222312 | `bc_underground_campaign_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217090000_bc_underground_campaign_v1.sql` |
| 20261216222821 | `bc_underground_boss_battles_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217110000_bc_underground_boss_battles_v1.sql` |
| 20261216222927 | `bc_underground_boss_battle_resume_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217111500_bc_underground_boss_battle_resume_v1.sql` |
| 20261216223659 | `bc_underground_secret_rooms_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217123000_bc_underground_secret_rooms_v1.sql` |
| 20261216224655 | `bc_underground_secret_codex_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217133000_bc_underground_secret_codex_v1.sql` |
| 20261216224733 | `bc_underground_secret_codex_hardening_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217134500_bc_underground_secret_codex_hardening_v1.sql` |
| 20261216225220 | `bc_underground_branching_story_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217150000_bc_underground_branching_story_v1.sql` |
| 20261216225325 | `bc_underground_branching_story_hardening_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217151500_bc_underground_branching_story_hardening_v1.sql` |
| 20261216230657 | `bc_commander_training_daily_v1` | EXACT | `bloodchaos-ban/supabase/migrations/20261216230657_bc_commander_training_daily_v1.sql` |
| 20261216231412 | `bc_commander_2_progression_weekly_exam_medals_pass_xp` | EXACT | `bloodchaos-ban/supabase/migrations/20261216231412_bc_commander_2_progression_weekly_exam_medals_pass_xp.sql` |
| 20261216231426 | `bc_commander_weekly_exam_retry_v1` | EXACT | `bloodchaos-ban/supabase/migrations/20261216231426_bc_commander_weekly_exam_retry_v1.sql` |
| 20261216231548 | `bc_commander_pass_xp_trigger_permissions_hardening` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261216231439_bc_commander_pass_xp_trigger_permissions_hardening.sql` |
| 20261217104300 | `bc_command_center_solo_base_v1` | EXACT | `bloodchaos-ban/supabase/migrations/20261217104300_bc_command_center_solo_base_v1.sql` |
| 20261217114626 | `bc_command_center_department_perks_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217124500_bc_command_center_department_perks_v1.sql` |
| 20261217123404 | `bc_blueprint_armory_underground_kits_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217150000_bc_blueprint_armory_underground_kits_v1.sql` |
| 20261217162839 | `bc_command_center_weekly_mastery_project_v1` | EXACT | `bloodchaos-ban/supabase/migrations/20261217162839_bc_command_center_weekly_mastery_project_v1.sql` |
| 20261217163116 | `bc_command_center_mastery_rewards_hardening_v1` | EXACT | `bloodchaos-ban/supabase/migrations/20261217163116_bc_command_center_mastery_rewards_hardening_v1.sql` |
| 20261217163215 | `bc_command_center_repeatable_weekly_contracts_v1` | EXACT | `bloodchaos-ban/supabase/migrations/20261217163215_bc_command_center_repeatable_weekly_contracts_v1.sql` |
| 20261217165342 | `bc_command_center_project_blood_campaign_story_v2` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217225000_bc_command_center_project_blood_campaign_story_v2.sql` |
| 20261217165735 | `bc_command_center_project_blood_campaign_scene_archive_v3` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217232000_bc_command_center_project_blood_campaign_scene_archive_v3.sql` |
| 20261217171510 | `bc_command_center_project_blood_secret_rooms_v4` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217235000_bc_command_center_project_blood_secret_rooms_v4.sql` |
| 20261217171822 | `bc_command_center_project_blood_secret_ending_replay_v5` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261217235500_bc_command_center_project_blood_secret_ending_replay_v5.sql` |
| 20261217175605 | `bc_winter_wonder_rewards_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218010000_bc_winter_wonder_rewards_v1.sql` |
| 20261217175620 | `bc_winter_wonder_rewards_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218010000_bc_winter_wonder_rewards_v1.sql` |
| 20261217175643 | `bc_winter_wonder_collection_v2` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218020000_bc_winter_wonder_collection_v2.sql` |
| 20261217175648 | `bc_winter_wonder_events_collection_v2` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218020000_bc_winter_wonder_events_collection_v2.sql` |
| 20261217175810 | `bc_winter_wonder_collection_schedule_fix` | NO_SOURCE | — |
| 20261217180213 | `bc_winter_wonder_server_cooldown_v3` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218030000_bc_winter_wonder_server_cooldown_v3.sql` |
| 20261217180741 | `bc_winter_wonder_completion_v4` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218040000_bc_winter_wonder_completion_v4.sql` |
| 20261217183002 | `bc_command_center_project_blood_visual_investigation_v6` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218050000_bc_command_center_project_blood_visual_investigation_v6.sql` |
| 20261217183341 | `bc_command_center_project_blood_visual_investigation_read_policy_v7` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218051000_bc_command_center_project_blood_visual_investigation_read_policy_v7.sql` |
| 20261217183512 | `bc_command_center_project_blood_visual_investigation_assemble_fix_v8` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218052000_bc_command_center_project_blood_visual_investigation_assemble_fix_v8.sql` |
| 20261217183533 | `bc_command_center_project_blood_visual_investigation_assemble_gate_v9` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218053000_bc_command_center_project_blood_visual_investigation_assemble_gate_v9.sql` |
| 20261217185924 | `bc_command_center_project_blood_investigation_board_v10` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218060000_bc_command_center_project_blood_investigation_board_v10.sql` |
| 20261217190405 | `bc_command_center_project_blood_board_identity_gate_v11` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218061000_bc_command_center_project_blood_board_identity_gate_v11.sql` |
| 20261218030839 | `bc_admin_diagnostics_owner_only` | EXACT | `bloodchaos-ban/supabase/migrations/20261218030839_bc_admin_diagnostics_owner_only.sql` |
| 20261218032014 | `bc_admin_diagnostics_owner_role_policy` | EXACT | `bloodchaos-ban/supabase/migrations/20261218032014_bc_admin_diagnostics_owner_role_policy.sql` |
| 20261218161527 | `fix_command_center_mastery_json_escaping_v1` | EXACT | `bloodchaos-ban/supabase/migrations/20261218161527_fix_command_center_mastery_json_escaping_v1.sql` |
| 20261218161819 | `optimize_auth_uid_rls_initplans_v1` | EXACT | `bloodchaos-ban/supabase/migrations/20261218161819_optimize_auth_uid_rls_initplans_v1.sql` |
| 20261218220303 | `hikari_learning_readonly_snapshot_v1` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218210000_hikari_learning_readonly_snapshot_v1.sql` |
| 20261218220305 | `retire_legacy_coin_season_xp_trigger` | NAME_MATCH_TIMESTAMP_DIFF | `bloodchaos-ban/supabase/migrations/20261218220000_retire_legacy_coin_season_xp_trigger.sql` |

## Repository files without same-name live rows

| Repository-only file |
|---|
| `bloodchaos-ban/supabase/migrations/20261217132000_bc_command_center_technology_tree_v2.sql` |
| `bloodchaos-ban/supabase/migrations/20261217133000_bc_command_center_research_lab_v1.sql` |
| `bloodchaos-ban/supabase/migrations/20261217170000_bc_command_center_department_operations_v1.sql` |
| `bloodchaos-ban/supabase/migrations/20261217170000_bc_underground_loadout_combat_perks_v1.sql` |
| `bloodchaos-ban/supabase/migrations/20261217190000_bc_command_center_defense_perimeter_v1.sql` |
| `bloodchaos-ban/supabase/migrations/20261217213000_bc_command_center_project_blood_campaign_v1.sql` |
| `bloodchaos-ban/supabase/migrations/20261217214000_bc_armory_project_blood_relic_v1.sql` |
| `bloodchaos-ban/supabase/migrations/20261219010000_bc_coin_remove_client_ledger_payload.sql` |

## Interpretation rules

1. `EXACT` means both the migration version and name match a repository filename prefix/name exactly.
2. `NAME_MATCH_TIMESTAMP_DIFF` means a file with the same migration name exists, but its timestamp prefix differs from the applied DB version. This does not prove that the file content is the exact applied SQL.
3. `POSSIBLE_NAME_TIMESTAMP_DUPLICATION` means the DB migration name itself contains the source file's timestamp prefix. This is a naming anomaly candidate, not an authenticated match.
4. `NO_SOURCE` means no reliable same-name source file was identified. The nine entries in the prior audit fall in this category.
5. Repository-only files are not automatically safe to apply. Several may be superseded, represented in later live functions, or intentionally untracked in migration history.

## Known anomalies

- The live history contains a duplicate migration name: `bc_winter_wonder_rewards_v1` appears at versions `20261217175605` and `20261217175620`.
- Many migration timestamps differ between live history and the current repository. Do not rewrite timestamps or insert history records until each mapping is validated against original SQL and live object state.
- The two timestamp-in-name cases require review of deployment history before any canonicalization.
- The pre-migration backup record remains unresolved and must not be reconstructed from its name alone.

## Next safe actions

1. Recover exact SQL/deployment evidence for the nine `NO_SOURCE` entries.
2. Validate every timestamp-shifted match by comparing file SQL with live object definitions and relevant historical commits.
3. Determine whether the two timestamp-in-name cases are CLI naming mistakes or separate applied migrations.
4. Determine whether the duplicate Winter Wonder history entries represent two distinct applied SQL scripts or an accidental duplicate label.
5. Only then propose a canonical source-control manifest. Do not modify live migration history, replay migrations, or run production DDL as part of this reconciliation.


## Timestamp-different migration verification — pass 1 (2026-12-20)

This pass inspected the SQL source for the timestamp-different mappings and checked the corresponding live public objects in PostgreSQL. This is object-presence/signature verification, not proof that the original applied SQL is byte-for-byte identical to the repository file.

### Confirmed live object presence

The following source-backed objects exist in the live database with RLS enabled on the listed tables:

- BCoin: `bc_coin_equipment`, `bc_coin_season_accounts`, `bc_coin_contract_claims`, `bc_coin_case_openings`.
- Underground: `bc_underground_profiles`, `bc_underground_claims`, `bc_underground_boss_battles`, `bc_underground_boss_rewards`.

Live RPC signatures were found for:
- `bc_coin_equipment_action(text,text)`
- `bc_coin_season_action(text)`, `bc_coin_season_award_from_ledger()`, `bc_coin_season_reward_amount(integer)`
- `bc_coin_contracts_action(text,text)`
- `bc_coin_cases_action(text,text,uuid)`
- `bc_underground_action(text,text,text)`
- `bc_underground_boss_action(text,text,uuid,text)`
- `bc_underground_room_action(text,text,text)`
- `bc_underground_secret_codex()`, `bc_underground_story_action(text,text)`

The live RPCs inspected are SECURITY DEFINER except the immutable reward amount helper. This confirms deployed API/object presence and current security mode only; exact body parity and historical sequencing remain open.

### Important negative check — legacy season XP trigger

Repository file `20261218220000_retire_legacy_coin_season_xp_trigger.sql` drops trigger `bc_coin_season_progress` while retaining the trigger function for compatibility. A read-only catalog query found **no live trigger** named `bc_coin_season_progress` and no non-internal trigger currently bound to `bc_coin_season_award_from_ledger()`. The function itself still exists. Therefore the live state is consistent with the trigger having been detached, but this alone does not establish which exact migration removed it or when.

### BCoin case, contracts, season and equipment API

Live function signatures and lengths:
- `bc_coin_cases_action(text,text,uuid)`: 7,552 chars, SECURITY DEFINER.
- `bc_coin_contracts_action(text,text)`: 7,083 chars, SECURITY DEFINER.
- `bc_coin_equipment_action(text,text)`: 2,207 chars, SECURITY DEFINER.
- `bc_coin_season_action(text)`: 2,250 chars, SECURITY DEFINER.
- `bc_coin_season_award_from_ledger()`: 2,509 chars, SECURITY DEFINER.
- `bc_coin_season_reward_amount(integer)`: 300 chars, not SECURITY DEFINER.

Live Underground function lengths:
- `bc_underground_action(text,text,text)`: 10,364 chars, SECURITY DEFINER.
- `bc_underground_boss_action(text,text,uuid,text)`: 10,746 chars, SECURITY DEFINER.
- `bc_underground_room_action(text,text,text)`: 11,401 chars, SECURITY DEFINER.
- `bc_underground_secret_codex()`: 1,651 chars, SECURITY DEFINER.
- `bc_underground_story_action(text,text)`: 6,766 chars, SECURITY DEFINER.

### Classification limits

- These findings are classified as **LIVE_OBJECT_PRESENT / SIGNATURE_MATCH**, not **EXACT_SQL_MATCH**.
- A function may have been replaced by a later migration, so current definition presence does not prove which historical migration produced it.
- The duplicate Winter Wonder migration label and the missing original SQL entries remain unresolved.
- No DDL, data writes, trigger changes, migration-history edits, or migration replay were performed.


### Winter Wonder and PROJECT BLOOD RLS policy verification

A second read-only catalog pass checked current RLS flags and direct policy counts:

- All six Winter Wonder tables checked have RLS enabled and **zero direct table policies**: claims, box claims, event schedule, box catalog, box collection, completion rewards.
- PROJECT BLOOD campaign and board tables have RLS enabled and **zero direct table policies**.
- PROJECT BLOOD visual investigation has RLS enabled and **one direct policy**.

This confirms the intended privileged-RPC access pattern for most of these tables, but it also means access safety depends on the SECURITY DEFINER RPC bodies and EXECUTE ACLs. The investigation table is an exception with an explicit read policy. This is a security-sensitive distinction to preserve when comparing source migrations; do not add blanket policies or direct client grants as a reconstruction shortcut.

The checked live Winter Wonder RPCs are present as SECURITY DEFINER: `bc_winter_wonder_action(text,uuid)`, `bc_winter_wonder_collection_action(text,uuid)`, `bc_winter_wonder_completion_action(text)`; the completion trigger function is also present. The PROJECT BLOOD RPCs are present as SECURITY DEFINER: campaign action, visual investigation action, and board action. The identity-board gate trigger function exists but is not SECURITY DEFINER.

No policy, grant, trigger, function, schema, or data changes were made.


## Function-body comparison — verified batch (2026-12-20)

Compared extracted PL/pgSQL function bodies from the repository with `pg_get_functiondef()` from the live database. Comparison ignores SQL comments and normalizes case/whitespace/punctuation; it checks executable body logic, not the complete CREATE statement, ACLs, owner, volatility, or trigger wiring.

### Body matches confirmed

The following repository bodies normalize identically to the live function body:

| Live function | Repository source | Result |
|---|---|---|
| `bc_command_center_project_blood_campaign_action` | `20261217235500_bc_command_center_project_blood_secret_ending_replay_v5.sql` | BODY_MATCH |
| `bc_command_center_project_blood_investigation_action` | `20261218053000_bc_command_center_project_blood_visual_investigation_assemble_gate_v9.sql` | BODY_MATCH |
| `bc_command_center_project_blood_board_action` | `20261218060000_bc_command_center_project_blood_investigation_board_v10.sql` | BODY_MATCH |
| `bc_winter_wonder_action` | `20261218030000_bc_winter_wonder_server_cooldown_v3.sql` | BODY_MATCH |
| `bc_winter_wonder_collection_action` | `20261218020000_bc_winter_wonder_collection_v2.sql` | BODY_MATCH |
| `bc_coin_cases_action` | `20261217070000_bc_coin_cases_v1.sql` | BODY_MATCH |
| `bc_coin_contracts_action` | `20261217060000_bc_coin_contracts_v1.sql` | BODY_MATCH |
| `bc_underground_boss_action` | `20261217170000_bc_underground_loadout_combat_perks_v1.sql` | BODY_MATCH |
| `bc_underground_room_action` | `20261217170000_bc_underground_loadout_combat_perks_v1.sql` | BODY_MATCH |
| `bc_commander_training_action` | `20261217170000_bc_underground_loadout_combat_perks_v1.sql` | BODY_MATCH |
| `bc_armory_action` | `20261217214000_bc_armory_project_blood_relic_v1.sql` | BODY_MATCH |
| `bc_underground_story_action` | `20261217150000_bc_underground_branching_story_v1.sql` plus `20261217151500_bc_underground_branching_story_hardening_v1.sql` | BODY_MATCH_AFTER_PATCH |

### Superseded local source versions identified

The earlier standalone source bodies for `bc_underground_boss_action`, `bc_underground_room_action`, and `bc_underground_story_action` do **not** match the live versions by themselves. Later source migrations replace/harden them. The live boss and room bodies match the later combined loadout/combat-perks migration. The live story body matches the base story migration after applying all three explicit text replacements from the story-hardening migration.

This is important for reconstruction: do not mark the earlier base files as exact current definitions, and do not replay them after their later replacements without preserving migration order.

### Scope / limitations

- 12 function-body comparisons above passed normalized equality.
- This is strong evidence for current function logic, not proof of original migration timestamps, complete migration-history correctness, or ACL/trigger parity.
- Earlier first-pass RPC signatures and RLS observations remain separately recorded.
- No DDL, data writes, grants, trigger changes, migration-history edits, or migration replay were performed.


## Function-body comparison — verified batch 2 (2026-12-20)

Additional normalized body comparisons against live `pg_get_functiondef()`:

| Live function | Repository source | Result |
|---|---|---|
| `bc_coin_equipment_action` | `20261217080000_bc_coin_profile_frames_expansion_v1.sql` | BODY_MATCH |
| `bc_coin_season_action` | `20261217050000_bc_coin_season_cosmetic_milestones.sql` | BODY_MATCH |
| `bc_coin_season_award_from_ledger` | `20261217050000_bc_coin_season_cosmetic_milestones.sql` | BODY_MATCH |
| `bc_coin_season_reward_amount` | `20261217045200_bc_coin_season_pass_v1.sql` | BODY_MATCH |
| `bc_underground_action` | `20261217150000_bc_blueprint_armory_underground_kits_v1.sql` | BODY_MATCH |
| `bc_command_center_action` | `20261217132000_bc_command_center_technology_tree_v2.sql` | BODY_MATCH |

### Corrected COMMAND CENTER research-lab classification

A fresh direct comparison of live `pg_proc.prosrc` against both repository files corrects the earlier mismatch classification. Live `bc_command_center_action(text,text,text)` is an exact normalized body match to `20261217132000_bc_command_center_technology_tree_v2.sql` (16,492 characters on each side). Both contain the expanded nodes `deep_scan`, `strategic_reserve`, `recycling_matrix`, and `thermal_regulator`. The earlier claim that those nodes were absent live was incorrect and is withdrawn.

The later-named `20261217133000_bc_command_center_research_lab_v1.sql` contains a shorter six-node function body and does not match live. Replaying it after the v2 body would replace the expanded catalogue with the smaller one; treat it as a potential downgrade and do not replay it. Neither the 13:20 technology-tree v2 nor the 13:30 research-lab migration appears as a named row in the live migration history, although the v2 function body and its two research-state columns exist live. The function source is recovered by body parity, but its exact deployment/history event remains unaccounted for.

### Clarification on BCoin season trigger

The season action and award function bodies match the later cosmetic-milestones migration source, but the live catalog still has no active `bc_coin_season_progress` trigger. Function-body parity does not imply trigger parity; the detached trigger remains separately documented.

No database objects, data, grants, triggers, or migration history were changed.


### Additional Commander / XP body matches

| Live function | Repository source | Result |
|---|---|---|
| `bc_season_add_activity` | `20261216231412_bc_commander_2_progression_weekly_exam_medals_pass_xp.sql` | BODY_MATCH |
| `bc_commander_training_pass_xp_trigger` | same | BODY_MATCH |
| `bc_underground_campaign_pass_xp_trigger` | same | BODY_MATCH |
| `bc_commander_weekly_exam_action` | same | BODY_MATCH |
| `bc_commander_weekly_exam_retry` | `20261216231426_bc_commander_weekly_exam_retry_v1.sql` | BODY_MATCH |
| `bc_commander_training_action` | `20261217170000_bc_underground_loadout_combat_perks_v1.sql` | BODY_MATCH; later replacement, not the earlier daily-training source |

The live `bc_commander_progress_action` and admin/XP admin RPC bodies have no verified original-source match among recovered repository migrations. The four admin-related missing migration records remain unrecovered. Body equality does not establish ACL, trigger, ownership, or full migration equivalence.

### WINTER WONDER completion / schedule verification

| Live function/object | Repository source / live evidence | Result |
|---|---|---|
| `bc_winter_wonder_award_completion()` | `20261218040000_bc_winter_wonder_completion_v4.sql` | BODY_MATCH |
| `bc_winter_wonder_completion_action(text)` | `20261218040000_bc_winter_wonder_completion_v4.sql` | BODY_MATCH |
| `bc_winter_wonder_completion_award` trigger | Live trigger on `bc_winter_wonder_box_collection` | PRESENT |

Live schedule table snapshot: 48 rows total — 21 `snowstorm`, 21 `golden_minute`, and 6 `gift_storm`; each event key has distinct start times. Applied migration history contains `bc_winter_wonder_collection_schedule_fix` version `20261217175810`, but the exact source SQL remains unrecovered. Applied history also has duplicate `bc_winter_wonder_rewards_v1` names at versions `20261217175605` and `20261217175620`. The current `bc_winter_wonder_action` matches the later server-cooldown v3 source; the earlier v1 and events v2 definitions are not the current body. No schedule data, triggers, or migration history were changed.

### Admin / XP source status

The four missing applied admin-related migration records remain without recovered SQL source: notifications admin control v2, owner-only role management, admin audit all mutations, and XP admin bounds. The corresponding live admin RPC bodies therefore remain unverified against original source. Catalog snapshot: sensitive admin RPCs inspected are SECURITY DEFINER, owned by postgres, use empty search_path, and have EXECUTE ACLs for authenticated/postgres only; no anon/PUBLIC entry appeared in those ACLs. `bc_admin_set_role` is owner-only; player/report listing uses owner/admin/moderator authorization. `bc_admin_adjust_xp` remains owner-gated and bounded to 0..2,147,483,647, with audit behavior. This is not a substitute for recovered original SQL or a full security audit.


## Eight source-only migrations — live object reconciliation

These repository files have no same-name live migration-history row after the earlier timestamp/name normalization. The live catalog was queried to distinguish absent history from absent objects.

| File | Live comparison | Classification | Replay decision |
|---|---|---|---|
| `20261217132000_bc_command_center_technology_tree_v2.sql` | Function body exact match; research columns present | LIVE_OBJECT_MATCH / HISTORY_UNACCOUNTED | Do not replay solely to repair history |
| `20261217133000_bc_command_center_research_lab_v1.sql` | Smaller function body than live v2 | STALE_REPLACEMENT_BODY | Do not replay — potential downgrade |
| `20261217170000_bc_command_center_department_operations_v1.sql` | Tables + trigger present; unlock helper body matches; operations action differs (live body longer) | PARTIAL_OBJECT_MATCH / LIVE_FUNCTION_DIVERGENCE | Do not replay whole file |
| `20261217170000_bc_underground_loadout_combat_perks_v1.sql` | Boss, room and training bodies match; armory body is older than live | MIXED_VERSION_SOURCE | Do not replay whole file |
| `20261217190000_bc_command_center_defense_perimeter_v1.sql` | Defense table, action function and defense-event trigger present | LIVE_OBJECT_MATCH / HISTORY_UNACCOUNTED | Do not replay solely to repair history |
| `20261217213000_bc_command_center_project_blood_campaign_v1.sql` | Campaign table present; action body superseded by later live revisions | STALE_REPLACEMENT_BODY | Do not replay — potential downgrade |
| `20261217214000_bc_armory_project_blood_relic_v1.sql` | Armory action body exact match | LIVE_OBJECT_MATCH / HISTORY_UNACCOUNTED | Do not replay solely to repair history |
| `20261219010000_bc_coin_remove_client_ledger_payload.sql` | Source response omits ledger; live response includes `state.ledger`; client reads it | CLIENT_API_CONTRACT_BREAK | Do not apply without coordinated app/API change |

Important: `bc_coin_ledger` is not being dropped by this file. The risk is removal of the ledger array from the RPC response, which the current app uses for transaction history.


## Follow-up provenance and runtime mapping (2026-12-20)

### Nine NO_SOURCE entries — additional evidence

- Four 2026-12-14 admin entries have historical predecessor artifacts in `bloodchaos-ban/supabase/admin-owner-setup.sql`, `admin-center.sql`, and `admin-power-tools.sql`, plus historical PR #8/#12 patches. These are not exact copies of the four timestamped applied migration files and cannot be substituted into migration history.
- The 2026-12-16 BCoin winter collectibles entry has a related client visual commit (`cc0e0336284b608f8d3338b91c25074225119cef`), but no verified database migration source. UI art does not establish server catalog, inventory, grants, or ledger DDL.
- The Winter Wonder schedule-fix entry has no original SQL source. The live schedule's 48 rows exactly match the earlier initial schedule seed commit (`a7898b7b0d5ae4d76477b2b6893a1f93a5459c9b`): 21 snowstorm, 21 golden-minute, six weekend gift-storm rows with the same UTC windows and bonuses. No data-level delta attributable to the missing fix is visible; a non-data DDL/repair/no-op effect cannot be ruled out.
- The Commander rank/leaderboard entries have live behavior snapshots and later app consumers, but no exact original migration SQL. Do not treat function behavior reconstruction as recovery of the original DDL or grants.
- The 2026-12-15 backup-named entry remains fully unresolved. No source SQL or verified backup artifact has been found.

### Eight repository-only SQL files — live behavior mapping

These files are not automatically pending migrations. Prior normalized live function-body comparisons establish:

- `20261217132000_bc_command_center_technology_tree_v2.sql`: its live `bc_command_center_action` body matches; migration history/name mismatch remains unresolved.
- `20261217133000_bc_command_center_research_lab_v1.sql`: does not match the live `bc_command_center_action` body; research-lab nodes such as `deep_scan` and `strategic_reserve` are absent from the live definition. Do not replay.
- `20261217170000_bc_command_center_department_operations_v1.sql`: live implementation is longer than this local source; exact parity is not established.
- `20261217170000_bc_underground_loadout_combat_perks_v1.sql`: live boss, room, and commander-training function bodies match this later source; these functions are not evidence that the full migration file was applied verbatim.
- `20261217190000_bc_command_center_defense_perimeter_v1.sql`: the live defense state/trigger path exists; full migration parity is not established by the current function-body checks.
- `20261217213000_bc_command_center_project_blood_campaign_v1.sql`: live campaign behavior is represented by later campaign/story/ending revisions; do not replay the base file over later state.
- `20261217214000_bc_armory_project_blood_relic_v1.sql`: live armory action body matches the relic source, but this does not prove all DDL/index/ACL effects of the file.
- `20261219010000_bc_coin_remove_client_ledger_payload.sql`: do not apply as-is. The current client reads `state.ledger` from `bc_coin_action('load')` to render BCoin transaction history; removing it would break the current wallet UI contract.

### Safety status

All follow-up work remains read-only. No missing SQL was fabricated, no migration version/name was inserted or rewritten, and no DDL, RLS, ACL, trigger, data, Auth setting, Edge Function, or production release was changed.


## Historical PR #12 function parity — 2026-12-20

The complete added-file patch for PR #12's `20261214200000_account_chat_moderation_hardening.sql` was recovered. Of 27 function bodies in that patch, 20 exactly match live normalized PL/pgSQL bodies; seven differ (`bc_guard_dm_insert`, `bc_guard_user_backup_write`, `bc_admin_adjust_xp`, `bc_admin_set_role`, `bc_admin_resolve_report`, `bc_admin_set_sanction`, `bc_admin_revoke_sanction`). PR #10 also retains an earlier 579-line consolidated moderation migration. These establish source lineage, but neither is the exact original SQL for the four separate 2026-12-14 admin history entries.

Live `bc_commander_progress_action(text)` is 9,030 characters and is not defined by the checked-in weekly-exam/medals migration; that file defines exam state, medals, exam RPC and legacy season XP triggers. The separate retry file defines only the retry RPC. Therefore the missing rank/achievement and leaderboard-fix SQL remain unrecovered despite the current runtime function being inspected.


### Commander source verification — 2026-12-20

- Exact normalized live-body match: `bc_commander_weekly_exam_action(text,text)` (7,756 chars) equals the definition in `20261216231412_bc_commander_2_progression_weekly_exam_medals_pass_xp.sql`.
- The same migration does not define `bc_commander_progress_action(text)`. Live rank/achievement/leaderboard function is 9,030 chars; it is absent from the checked-in Commander migrations and the inspected consolidated `schema.sql` / `duel-rooms.sql`. Original rank/achievement and leaderboard-fix source remains unrecovered.


## Follow-up pass — exact runtime evidence (2026-12-20)

### XP bounds migration

Live `bc_admin_adjust_xp(uuid,bigint,text)` enforces owner-only access, non-null amount in [0, 2,147,483,647], valid add/subtract/set mode, row locking, signed-32-bit add-overflow prevention, floor-at-zero subtraction, and before/after audit logging. The older checked-in `admin-power-tools.sql` predecessor lacks the upper bound/overflow guard; the PR #12 migration implementation also differs from the current live body. The applied `bloodchaos_xp_admin_bounds` source remains NO_SOURCE; live behavior is documented, not reconstructed as a migration.

### Commander progress RPC

Live `bc_commander_progress_action(text)` calculates verified score as arcade completed sessions ×10 + winning duel reward records ×40 + qualifying finished Steel Arena runs ×20; caps at 100,000; maps 20 rank thresholds; idempotently unlocks 12 achievements; returns rank/progress/stats, achievement cards, and top-10 leaderboard. Exact original rank/achievement migration and leaderboard-fix source remain NO_SOURCE. Do not replace or replay the live RPC.

### Winter BCoin collectibles

Live catalog rows: `winter_frost_emblem` = 120 BC, rare/holiday/collectible, active, max one/user; `winter_snow_globe` = 160 BC with the same category/rarity/type/active/limit. Commit `58f148170da8b80bac9b1d9e49eef5b84a55751c` is the separate Winter Wonder ten-box event collection migration, not the BCoin catalog seed. Visual commits do not recover catalog seed SQL. The missing collectibles migration remains NO_SOURCE.

### Backup-named migration

No exact source or verified backup artifact found for `20261214210104_pre_bloodchaos_migration_backup_20261215`. Treat as unresolved archive/backup provenance; never infer or replay from its name.


## Follow-up pass 2 — historical lineage (2026-12-20)

### Commander UI source

Commit `a8de030214ba4dd11b632d7c99372ef036b590a0` adds the BCOIN Central client presentation for 20 commander rank thresholds (0–14,000), rank names, arcade/duel/Steel counters, achievements and leaderboard. This corroborates the live RPC's thresholds, but contains no server RPC SQL. The applied `bc_commander_rank_achievements_v1` and `bc_commander_leaderboard_rank_fix` source migrations remain NO_SOURCE.

### Cloud-backup lineage vs the backup-named migration

The applied record `20261214210104 / pre_bloodchaos_migration_backup_20261215` still has no matching source file. Related, independently evidenced cloud-backup history is:

- `3a3ca34ff3947a0d1e56500a52f44aec8e69bdca`: initial `user_backups` table/RLS setup in `bloodchaos-ban/supabase/account-backup.sql`.
- `331aefbff759852262abc446b24b6216e11494be`: conflict-safe merge hardening, no direct client writes, sanitizing trigger and `bc_merge_user_backup` delta RPC.
- `5de6bb9006b6eb4a05105fac695ec65a8bfcc77a`: permits only the local-only pet preferences key in cloud backup.
- Current migrations `20261214210200_account_chat_moderation_hardening.sql`, `20261214210214_cloud_backup_conflict_safe_merge.sql`, and `20261214210216_sync_pet_local_preferences.sql` show the later hardened state and evolution.

This is related backup feature lineage, not proof of the contents or purpose of the separate `pre_bloodchaos_migration_backup_20261215` history row. That applied row remains NO_SOURCE / provenance unresolved and must not be reconstructed by copying adjacent SQL.
