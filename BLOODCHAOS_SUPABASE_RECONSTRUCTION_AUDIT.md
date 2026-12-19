# BLOODCHAOS Supabase Migration Reconstruction Audit

Date: 2026-12-20  
Project: `xqesmgtcxzafhsclwway`  
Repository: `stevenquestore-lgtm/order`  
Scope: read-only catalog and migration-history inspection. No SQL was applied.

## Executive status

**Migration history is not yet safe to normalize or replay.** The live database contains 73 migration-history entries; the repository contains 71 migration files across `supabase/migrations` and `bloodchaos-ban/supabase/migrations`. Earlier name reconciliation found 9 applied history entries with no same-named source file and 8 repository files with no same-named history entry.

The existence of feature tables/functions in the live catalog does not prove that every index, trigger, policy, grant, constraint, or function body matches the missing source migration. Treat these cases as **schema-present / history-unmatched** until a full object-level comparison is completed.

## 1. Applied database history entries without same-named source files

The following nine entries were present in the live migration history but no same-named file was found in the repository migration folders during the audit:

1. `20261214022332_bloodchaos_notifications_admin_control_v2`
2. `20261214022609_bloodchaos_owner_only_role_management`
3. `20261214022624_bloodchaos_admin_audit_all_mutations`
4. `20261214022648_bloodchaos_xp_admin_bounds`
5. `20261214210104_pre_bloodchaos_migration_backup_20261215`
6. `20261216212633_bloodchaos_bcoin_winter_collectibles`
7. `20261216221510_bc_commander_rank_achievements_v1`
8. `20261216221614_bc_commander_leaderboard_rank_fix`
9. `20261217175810_bc_winter_wonder_collection_schedule_fix`

Targeted GitHub commit searches found related application commits for cloud notifications/Admin Control and winter collectibles/scheduled events, but did not establish the original SQL text for all nine migrations. A related application commit is not a substitute for the original database migration.

## 2. Repository migration files without same-named history entries

These eight files were present locally but had no same-named record in live migration history:

1. `bloodchaos-ban/supabase/migrations/20261217132000_bc_command_center_technology_tree_v2.sql`
2. `bloodchaos-ban/supabase/migrations/20261217133000_bc_command_center_research_lab_v1.sql`
3. `bloodchaos-ban/supabase/migrations/20261217170000_bc_command_center_department_operations_v1.sql`
4. `bloodchaos-ban/supabase/migrations/20261217170000_bc_underground_loadout_combat_perks_v1.sql`
5. `bloodchaos-ban/supabase/migrations/20261217190000_bc_command_center_defense_perimeter_v1.sql`
6. `bloodchaos-ban/supabase/migrations/20261217213000_bc_command_center_project_blood_campaign_v1.sql`
7. `bloodchaos-ban/supabase/migrations/20261217214000_bc_armory_project_blood_relic_v1.sql`
8. `bloodchaos-ban/supabase/migrations/20261219010000_bc_coin_remove_client_ledger_payload.sql`

Read-only catalog checks confirmed that the principal COMMAND CENTER tables and feature functions named by these files exist in production. Several live function bodies have subsequently evolved beyond earlier local migration definitions. Do not replay these files just because their migration-history records are absent.

## 3. Object-level findings

### COMMAND CENTER / UNDERGROUND

- The target COMMAND CENTER state, research-event, department-operation, defense-state, and PROJECT BLOOD campaign tables exist.
- RLS is enabled on the five inspected COMMAND CENTER tables. Direct authenticated/anonymous table access is not granted; the feature is expected to use server-side RPC functions.
- Four relevant triggers were present for research unlock tracking, department operations, defense, and PROJECT BLOOD.
- The live function bodies for the technology-tree operation and the three UNDERGROUND operations matched the corresponding local source bodies in direct comparison.
- The live department-operations function is longer than the local migration definition. The live PROJECT BLOOD implementation has later development beyond the local v1 file; later campaign revisions exist in repository history.
- The live armory action matches the later relic implementation rather than the earlier loadout-era definition.
- The PROJECT BLOOD table has duplicate CHECK constraints over `choices`. This is redundant but was not changed.

### Admin, notifications, sanctions, and audit

The live catalog contains:

- `bc_notifications`
- `bc_user_sanctions`
- `bc_admin_audit`
- owner/admin RPC functions for listing audit and sanctions, sending notifications, creating/revoking sanctions, and checking the current account's sanctions.

Observed controls:

- RLS is enabled on the three inspected admin/notification tables.
- `bc_notifications` has authenticated-user policies limited to reading and marking the caller's own notifications.
- No direct table policies were present for the inspected audit and sanctions tables.
- The inspected admin RPC functions are SECURITY DEFINER, have EXECUTE granted to authenticated users, and not to anon/public.
- Sensitive audit/sanction RPC functions call `bc_admin_require_owner()`; sanction operations also apply role checks to protect owner/admin accounts.
- `bc_my_active_sanction()` scopes results to `auth.uid()`.

These are catalog observations, not a full security review of every function reachable from the admin UI. The bodies of the helper functions and all mutation paths still need a separate pass.

### Winter Wonder / BCoin collectibles

The live catalog contains the winter event schedule, box catalog, per-user box collection, winter claim/collection tables, and server-side winter RPC functions. RLS is enabled on the inspected schedule/catalog/collection tables, with no direct table policies returned by the catalog query. The server RPC path is therefore important and must be preserved.

The live database also contains the ten-box collection and server-owned reward/event logic. The repository has a related migration `20261218020000_bc_winter_wonder_events_collection_v2.sql`, but it is not interchangeable with the missing `20261217175810_bc_winter_wonder_collection_schedule_fix` history entry.

### BCoin ledger

The live `bc_coin_action` body does not match the repository's `20261219010000_bc_coin_remove_client_ledger_payload.sql` source. The live function still follows the older response shape that includes ledger/history data. The intended migration would change the client response contract; it must not be applied until the current app consumers and the exact live function definition are reconciled.

## 4. Migration-history anomalies

- The live migration history contains 73 entries.
- The repository contains 71 migration files across two migration directories.
- The migration history contains a duplicate migration name: `bc_winter_wonder_rewards_v1`.
- Four local migration files share duplicate timestamps (identified in the earlier reconciliation).
- There are two Supabase `config.toml` files, one at the repository root and one under `bloodchaos-ban/supabase`. The canonical CLI working directory should be explicitly documented before any future CLI migration command.

## 5. Safe recovery plan

1. Export a complete read-only schema snapshot for all affected tables, functions, triggers, policies, indexes, constraints, grants, and dependencies.
2. Recover original SQL for the nine missing applied migrations from trusted repository history/branches, deployment artifacts, or Supabase migration backups. If original SQL cannot be recovered, create a clearly labelled **reconstruction** from live definitions; never present reconstructed SQL as original.
3. Compare every recovered/reconstructed object against the live database and current application call sites.
4. Create a canonical migration manifest that maps each live migration-history entry to exactly one source file or an explicitly documented unrecoverable/reconstructed record.
5. Resolve duplicate names/timestamps and the two Supabase config locations in source control only after the manifest is reviewed.
6. Only after explicit approval, prepare a separate, minimal forward-only migration for any verified functional change. Do not reset the database or replay historical migrations.

## 6. Explicitly not done

- No SQL migrations applied.
- No DDL, RLS, grants, functions, triggers, indexes, or constraints changed.
- No account, profile, BCoin balance, ledger row, research, room, reward, or save data changed.
- No migration history records inserted, deleted, or renamed.
- No production release or APK update triggered.

**Status:** audit/reconstruction documentation only; database remains untouched.


### Commander achievements, leaderboard, and XP bounds

A second catalog pass confirmed:

- `bc_commander_achievement_unlocks`, `bc_commander_medal_unlocks`, `bc_commander_training_state`, and `bc_commander_weekly_exam_state` exist with RLS enabled. No direct table policies were returned for these tables.
- `bc_commander_progress_action()` calculates commander progression from confirmed arcade sessions, duel wins, and Steel Arena results; it unlocks achievement IDs and returns a leaderboard. It still derives progression from XP-weighted activity counts.
- `bc_commander_weekly_exam_action()` stores the weekly five-question exam state, permits at most two attempts, and records medal unlocks. The daily training path awards BC through `bc_coin_accounts` / `bc_coin_ledger`.
- The live `bc_admin_adjust_xp()` function enforces a maximum input of 2,147,483,647 and requires `bc_admin_require_owner()`. The live `bc_add_xp()` function still accepts authenticated users and clamps each award to 0–100.
- XP remains present in the production schema and in server-side progression functions. This audit did not remove or rewrite it. Any future XP-to-BC migration must first preserve rank/achievement state and historical user progress; removing the client-facing XP UI does not mean the backend XP system is already retired.


## 7. Additional source-recovery pass (2026-12-20)

A further read-only recovery pass was performed after the initial audit:

- Inspected recursive Git trees for the migration-recovery validation branch, canonical-Supabase-config fix branch, production-RLS audit branch, and this reconstruction branch. The nine exact missing migration filenames were not present in those inspected trees.
- Queried GitHub commit history by each expected migration path under both likely migration roots (bloodchaos-ban/supabase/migrations/ and supabase/migrations/). No path-history commits were returned for the tested missing files.
- Exact GitHub code-search queries for all nine names returned no matches. GitHub marked these code-search responses as incomplete, so this is supporting evidence only, not proof that no copy exists anywhere.
- The latest Actions artifact listing shows thousands of retained artifacts, mostly APK and validation artifacts. The first 100 newest entries did not identify a SQL migration dump or source archive. A full artifact-by-artifact archive inspection has not been completed.
- The original SQL for all nine missing applied migrations therefore remains NOT RECOVERED. No item is promoted to original-source-recovered on the basis of feature code, current live objects, or inferred migration names.

### Recovery classification

| Applied migration | Current classification |
|---|---|
| 20261214022332_bloodchaos_notifications_admin_control_v2 | Original SQL not recovered; live-object reconstruction candidate |
| 20261214022609_bloodchaos_owner_only_role_management | Original SQL not recovered; live-object reconstruction candidate |
| 20261214022624_bloodchaos_admin_audit_all_mutations | Original SQL not recovered; live-object reconstruction candidate |
| 20261214022648_bloodchaos_xp_admin_bounds | Original SQL not recovered; live-object reconstruction candidate |
| 20261214210104_pre_bloodchaos_migration_backup_20261215 | Original SQL not recovered; purpose/content not inferable from name alone |
| 20261216212633_bloodchaos_bcoin_winter_collectibles | Original SQL not recovered; live-object reconstruction candidate |
| 20261216221510_bc_commander_rank_achievements_v1 | Original SQL not recovered; live-object reconstruction candidate |
| 20261216221614_bc_commander_leaderboard_rank_fix | Original SQL not recovered; live-object reconstruction candidate |
| 20261217175810_bc_winter_wonder_collection_schedule_fix | Original SQL not recovered; live-object reconstruction candidate |

Reconstruction candidate means that relevant live objects can be inspected and documented; it does NOT mean the original migration's complete DDL, ordering, data changes, or intent have been reconstructed. The backup-named entry is deliberately not reconstructed from its name.

### Next safe step

Continue read-only inspection of retained deployment artifacts/backups if a trusted SQL dump or migration archive can be identified. Otherwise, produce a separate, clearly labelled reconstruction package from live catalog definitions and compare it with current app call sites. Do not insert reconstructed files into the historical migration sequence or mark them as originals. Any future baseline/manifest repair must be a reviewed source-control operation and must not replay historical migrations against production.


Artifact inventory follow-up: additional paginated Actions artifact listings covering pages 10–20, 30, and 35 (including the date range around 2026-12-16 through 2026-12-17) also contained no artifact names suggesting SQL, schema, migration, Supabase, database dump, or backup exports. This is a name-based inventory only; artifact archives were not downloaded or inspected, and the scan does not cover every page. No trusted migration SQL source was recovered from the inspected artifacts.


## 8. Live-object snapshot and app compatibility pass

Added a separate read-only reconstruction record: `BLOODCHAOS_SUPABASE_LIVE_OBJECT_SNAPSHOT.md`. It documents current live definitions and controls for admin/notifications/roles/audit/sanctions, XP bounds and remaining XP dependencies, winter collectibles/schedule, BCoin response contract, COMMAND CENTER and PROJECT BLOOD. It is explicitly labelled as a live reconstruction record, not original migration SQL.

A key compatibility check is now confirmed against current app source: `bloodchaos-ban/app/src/main/assets/www/bloodchaos-coins.js` reads `state.ledger` and renders the BCoin history panel. The live `bc_coin_action(text,jsonb,uuid)` currently returns this ledger under `state.ledger`. Therefore the repository migration `20261219010000_bc_coin_remove_client_ledger_payload.sql` would break an existing app consumer if applied as-is. Keep it unapplied until the UI/API contract is intentionally changed and verified; do not remove ledger storage or rows.

Additional verified details:
- The current `online.js` RPC wrappers match the live signatures for the main winter action, BCoin action, commander progression, and core COMMAND CENTER actions inspected.
- Winter Wonder uses `bc_winter_wonder_action(text,uuid)` in the current app wrapper; the separate `bc_winter_wonder_collection_action(text,uuid)` also exists live.
- The current admin RPC functions are SECURITY DEFINER and use the owner/admin authorization helper; role changes are owner-only. Notifications have own-row SELECT and UPDATE policies; audit/sanction tables have no direct policies in the inspected catalog pass.
- Commander progression and leaderboard still calculate rank from XP-weighted arcade, duel, and Steel Arena reward records. The production backend is not XP-free.
- The PROJECT BLOOD campaign table contains two redundant CHECK constraints for the same JSON object condition; no cleanup was performed.

This pass remains read-only. No SQL, schema, policy, grant, function, trigger, data, migration history, or production release was changed.


## 9. Canonical migration reconciliation manifest

Added `BLOODCHAOS_SUPABASE_MIGRATION_MANIFEST.md` with all 73 live migration-history rows mapped against all 71 repository SQL migration files. The reconciliation now distinguishes:
- 29 exact version + name matches;
- 33 same-name matches with timestamp differences;
- 2 possible cases where the timestamp prefix appears embedded in the database migration name;
- 9 live entries with no reliable same-name source mapping;
- 8 repository files with no same-name live entry after those two possible timestamp-name normalizations.

This explains why simple filename matching can misleadingly report 11 rather than 9 missing entries: two DB migration names appear to contain the timestamp prefix that belongs to the source filename. These are marked as candidates only, not confirmed mappings. The manifest also records the duplicate `bc_winter_wonder_rewards_v1` history label. No files were renamed and no migration-history rows were touched.


## Latest continuation — timestamp migration verification pass 1

Read-only comparison confirmed the live presence and signatures of the BCoin equipment/season/contracts/cases and Underground campaign/boss/room/codex/story RPCs, with RLS enabled on the checked backing tables. These are recorded as live-object/signature matches only, not exact original-SQL matches. The legacy season-XP listener trigger is absent from the live trigger catalog while its function remains. Details and exact object lengths are in the migration manifest. No database or user data was changed.


## Additional RLS verification

A read-only catalog check confirmed RLS is enabled on the inspected Winter Wonder and PROJECT BLOOD tables. Winter Wonder tables, PROJECT BLOOD campaign, and board have no direct policies; visual investigation has one policy. Their intended access path therefore relies primarily on SECURITY DEFINER RPCs and their EXECUTE ACLs. No grants or policies were changed. See the migration manifest for the table-by-table counts.


## Function-body comparison — verified batch

A normalized comparison of repository PL/pgSQL bodies against live `pg_get_functiondef()` confirms 12 current bodies match their latest source implementation: PROJECT BLOOD campaign/investigation/board, Winter Wonder action/collection, BCoin cases/contracts, Underground boss/room/story, Commander training, and Armory. The Underground story match requires the documented three-step hardening patch; boss/room match the later loadout-combat-perks migration rather than their earlier base files. The migration manifest records the exact source filenames and comparison limits. No production changes were made.


## Function-body comparison — verified batch 2

Further matches: BCoin equipment, season action, season award helper, season reward helper, and Underground campaign action match their latest repository function bodies. The COMMAND CENTER comparison is clarified in the later correction below: live `bc_command_center_action` matches technology-tree v2 exactly; the research-lab file is an older, smaller replacement body and is not the live implementation. BCoin season helper function parity does not change the separate finding that the season progress trigger is absent.


## Correction — COMMAND CENTER function source mapping

A fresh direct comparison of live `pg_proc.prosrc` against both repository files corrects the earlier discrepancy classification. Live `bc_command_center_action(text,text,text)` is an exact normalized body match to `20261217132000_bc_command_center_technology_tree_v2.sql` (16,492 characters on each side). Both contain the expanded technology nodes `deep_scan`, `strategic_reserve`, `recycling_matrix`, and `thermal_regulator`. The prior statement that these nodes were absent from the live body was incorrect and is withdrawn.

The later-named `20261217133000_bc_command_center_research_lab_v1.sql` contains a shorter six-node function body and does not match live. Replaying it after the v2 body would replace the expanded catalogue with the smaller one, so it must be treated as a potential downgrade and must not be replayed. Neither the 13:20 technology-tree v2 nor the 13:30 research-lab migration appears as a named row in the live migration history, even though the v2 function body and its two research-state columns are present live. The function source is therefore recovered by body parity, but its exact deployment/history event remains unaccounted for.

Additional recoverable XP/Commander body matches: `bc_season_add_activity`, `bc_commander_training_pass_xp_trigger`, `bc_underground_campaign_pass_xp_trigger`, and `bc_commander_weekly_exam_action` match `20261216231412_bc_commander_2_progression_weekly_exam_medals_pass_xp.sql`; `bc_commander_weekly_exam_retry` matches `20261216231426_bc_commander_weekly_exam_retry_v1.sql`; and `bc_commander_training_action` matches the later `20261217170000_bc_underground_loadout_combat_perks_v1.sql`, not the earlier daily-training source. These are body matches only, not full migration/ACL/trigger equivalence.

The live `bc_commander_progress_action` and the admin/XP admin RPC bodies still have no verified original-source match in the recovered repository migrations. The four admin-related missing migration records remain unrecovered. No SQL, schema, data, grants, trigger, or migration-history changes were made.


## XP / Commander source recovery and admin RPC review

Read-only body comparisons added six confirmed matches: the season activity helper, two legacy XP trigger handlers, and weekly exam action match `20261216231412_bc_commander_2_progression_weekly_exam_medals_pass_xp.sql`; weekly exam retry matches `20261216231426_bc_commander_weekly_exam_retry_v1.sql`; the current Commander training action matches the later loadout/combat-perks migration. The earlier daily-training source is not the current implementation. The live Commander progress/rank action still has no verified source-body match in the recovered files.

The admin/XP admin function bodies remain unrecovered because the four relevant applied migration records have no recovered SQL source. The live sensitive admin RPCs inspected are SECURITY DEFINER with empty search_path and authenticated-only EXECUTE ACLs (no anon/PUBLIC entry in the inspected ACLs); role changes are owner-only, while player/report listing uses the owner/admin/moderator role gate. This is a catalog snapshot, not a complete security audit. No SQL or grants were changed.

## WINTER WONDER completion and event-schedule verification

The live `bc_winter_wonder_award_completion()` trigger function and `bc_winter_wonder_completion_action(text)` both match `20261218040000_bc_winter_wonder_completion_v4.sql` exactly after normalization. The live completion-award trigger is present on `bc_winter_wonder_box_collection`. Current schedule table contains 48 rows: 21 snowstorm, 21 golden-minute, and 6 gift-storm events, with distinct start times within each event key. The applied history includes `bc_winter_wonder_collection_schedule_fix` at version `20261217175810`, but its original SQL remains unrecovered. The live history also contains duplicate `bc_winter_wonder_rewards_v1` labels at `20261217175605` and `20261217175620`. No schedule rows, triggers, or migration history were changed.


## Reconciliation of the eight repository migrations absent from live history

The eight source-only files were compared against current live objects. “Absent from history” does not mean “not applied”: several have strong live-object evidence, but no matching migration-history row. The following are body/object comparisons, not proof of the exact deployment event.

| Repository migration | Live evidence | Assessment / replay safety |
|---|---|---|
| `20261217132000_bc_command_center_technology_tree_v2.sql` | `bc_command_center_action` matches the live body exactly; both added research-state columns exist. | Current implementation is already present; migration-history provenance unresolved. Do not replay merely to repair history. |
| `20261217133000_bc_command_center_research_lab_v1.sql` | Same function name, but source body is a smaller six-node definition; live matches v2. | **Potential downgrade. Do not replay.** |
| `20261217170000_bc_command_center_department_operations_v1.sql` | Both tables and research-unlock trigger exist; helper function body matches. Operations action exists but live body is longer and does not match this source. | Partially present / later function divergence. Do not replay the full file until exact live replacement history is understood. |
| `20261217170000_bc_underground_loadout_combat_perks_v1.sql` | Boss, room and Commander training function bodies match live. Its armory body is older and differs from live. | Mixed-version file; current armory body matches the later relic migration. Do not replay the whole file. |
| `20261217190000_bc_command_center_defense_perimeter_v1.sql` | Defense state table, action function and defense-event trigger are present live. | Strong evidence the migration's main objects are already deployed; history row is absent. Do not replay without provenance check. |
| `20261217213000_bc_command_center_project_blood_campaign_v1.sql` | Campaign table exists; source action body is shorter than live. Live action matches later campaign/secret-ending and investigation/board revisions. | **Potential downgrade. Do not replay.** |
| `20261217214000_bc_armory_project_blood_relic_v1.sql` | `bc_armory_action` body matches live exactly. | Function is already present; history row absent. Do not replay just to mark history. |
| `20261219010000_bc_coin_remove_client_ledger_payload.sql` | Source omits the ledger from the load response; live `bc_coin_action` still returns `state.ledger`. Current app `bloodchaos-coins.js` reads `state.ledger` to render transaction history. | **Do not apply.** It would remove data required by the current transaction-history UI unless the app/API contract is intentionally changed first. The server-side ledger itself is not being removed. |

The 17:00 timestamp is shared by the department-operations and underground-loadout source files; both are present in the repository but neither appears as a same-name live migration-history entry. Current live objects demonstrate partial/full deployment, while function-body differences show why replaying entire files is unsafe.

No DDL, SQL writes, data updates, policy/grant changes, trigger changes, or migration-history edits were made.


## ACL correction — XP award RPC (2026-12-20)

A fresh direct `pg_proc.proacl` check corrects one statement in the earlier XP summary: live `bc_add_xp(integer)` does **not** have an authenticated EXECUTE grant. Its explicit ACL contains only `postgres` and `service_role`; no `authenticated` or `PUBLIC` entry is present. The function is SECURITY DEFINER, has `search_path=public`, requires a non-null `auth.uid()`, updates only `public.profiles` for that caller, and clamps a single award to 0–100. The previous statement that this function accepts authenticated execution is withdrawn. This ACL observation does not establish whether the app calls it through a trusted server path; that call path remains to be checked before drawing a runtime conclusion.

The same catalog pass reconfirmed `bc_admin_adjust_xp` has an explicit `authenticated` EXECUTE grant and uses the empty search path plus `bc_admin_require_owner()` gate. `bc_commander_progress_action` is also explicitly executable by `authenticated` and uses an empty search path. These are current catalog facts only; original SQL for the four missing admin migrations remains unrecovered. No grants or database objects were changed.


## Consolidated admin / XP / Winter Wonder pass (2026-12-20)

### Admin RPC and client call-path checks

The production `online.js` client invokes `bc_admin_adjust_xp` from the admin XP controls, `bc_admin_set_role` from the role selector, and the audited list/revoke/send-notification RPCs from the corresponding admin UI. The UI only renders XP/role mutation controls for `owner` / `admin`, while the database remains the authority: `bc_admin_adjust_xp` calls `bc_admin_require_owner()`, and `bc_admin_set_role` independently requires the current role to be exactly `owner`, rejects self-change, and limits target roles to player/admin/moderator. The admin list, sanction, notification, and audit functions inspected are SECURITY DEFINER with empty `search_path` and authenticated EXECUTE ACL; each privileged path calls the owner/admin guard, except role mutation's stricter owner-only check. No grant changes were made.

The `online.js` client file contains no `bc_add_xp` call. Its XP award pathway emits/listens for `bc:xp-awarded` and syncs the profile, while Commander rank and weekly exam use their own authenticated RPCs. Repository-wide exact code search also returned no `bc_add_xp` match on the indexed default branch. This does not rule out an external Edge Function or unindexed branch caller; the live ACL remains restricted to postgres/service_role, so a direct authenticated client call would be denied.

### Winter Wonder live invariants

A fresh read-only query confirms 48 schedule rows: 21 `golden_minute`, 21 `snowstorm`, and 6 `gift_storm`. The live box catalog contains 10 boxes. There is one completion-reward row in the table snapshot. The active trigger is `bc_winter_wonder_completion_award` AFTER INSERT on `bc_winter_wonder_box_collection`, invoking SECURITY DEFINER function `bc_winter_wonder_award_completion()` with empty `search_path`. Its body checks that the user's collection count reaches the catalog count, inserts one 500-BCoin completion reward using `ON CONFLICT (user_id) DO NOTHING`, increments the user's BCoin account, and writes a matching ledger entry. This is a material economy invariant: do not replay, replace, or detach this trigger without preserving exactly-once reward semantics and the ledger/account updates.

The schedule row counts and trigger definition are live catalog/data observations, not proof that the missing `collection_schedule_fix` source file has been reconstructed. That migration's original SQL remains missing. No DDL, data writes, ACL changes, or trigger changes were made.


## Commander rank / weekly exam live logic pass (2026-12-20)

The current live `bc_commander_progress_action('load')` implementation derives Commander rank XP from validated activity counts, not directly from `profiles.xp`: completed arcade sessions with positive reward contribute 10 each; finished duels where the user is the recorded winner and has positive `xp_awarded` contribute 40 each; finished Steel Arena runs meeting mode-specific minimum duration contribute 20 each when either run/reward XP is positive. The total is capped at 100,000 and mapped to 20 ranks with thresholds from 100 through 14,000. It inserts achievement unlocks idempotently (`ON CONFLICT DO NOTHING`). The leaderboard is computed from the same three authoritative activity sources; its final JSON rank assignment contains all 20 thresholds. This is the live behavior; it does not prove which missing historical migration introduced it. Do not replace it with a profile.xp sort or a truncated rank mapping.

The live weekly exam locks the caller's profile row, uses five fixed questions, requires at least 4/5 to pass, and permits at most two attempts in a UTC-week keyed state row. Passing unlocks `weekly_exam_pass`; a perfect score unlocks `perfect_exam`. Other medal unlocks are derived from authoritative training, UNDERGROUND story, and claimed secret-room records. The retry RPC requires a completed, failed first attempt and calls the main exam RPC after incrementing the attempt. These are compatibility-sensitive progression rules; do not reconstruct by guessing or reset their state.

This confirms live semantics for Commander rank and exam, but the original SQL files `bc_commander_rank_achievements_v1` and `bc_commander_leaderboard_rank_fix` remain unrecovered. No data or schema changes were made.


## Security Advisor and Edge Function review (2026-12-20)

### Supabase Security Advisor

The live security check is complete and reports two warning categories:

1. auth_leaked_password_protection — compromised-password protection is disabled in Supabase Auth. This is a project Auth setting, not a SQL migration. No setting was changed.
2. authenticated_security_definer_function_executable — 62 public SECURITY DEFINER functions are executable by authenticated. This is a broad lint warning, not proof that all 62 are exploitable. A focused catalog scan found 61/62 have search_path set to the empty string. The sole exception is bc_cancel_duel(uuid), whose function body schema-qualifies its table reference (public.duel_rooms) and limits cancellation to the caller's own waiting room where no guest has joined. This is a hardening candidate, not an observed cross-user access flaw.

The 17 admin-prefixed SECURITY DEFINER functions visible in the focused scan have database-side role checks: owner-only RPCs call bc_admin_require_owner() or compare bc_current_admin_role() to owner; player/report moderation RPCs allow owner/admin/moderator and reject locked accounts. Sensitive chat/DM/audit/sanction reads are owner-gated. bc_admin_set_role is owner-only, rejects self-change and refuses to modify an existing owner. bc_admin_adjust_xp is owner-gated and validates the 0..2,147,483,647 range and overflow. This confirms server-side authorization for the inspected administrative RPCs; it does not mean the generic lint warning should be ignored for all 62 functions.

The scan also found 55/62 functions directly reference auth.uid(), 44/62 check bc_user_is_restricted, and 17/62 contain explicit admin guard references. The remaining functions must be interpreted individually: several admin read functions delegate authorization to bc_admin_require_owner(), and bc_is_admin() delegates to the current-role helper. No ACL, function, or Auth setting was changed.

### Edge Functions deployed in production

Four active functions were inspected. All currently have verify_jwt=false, so endpoint-specific controls matter:

- blood-ai (v8): intentionally supports guest access. It validates POST/JSON, bounds message count/content/context, accepts only user/assistant roles, requires the final message to be from the user, and has an in-memory per-IP limit of 8 requests/minute. The in-memory throttle is instance-local and can reset on cold starts/scale-out; it is not a durable global quota. Public exposure is intentional but creates an abuse/cost surface for the configured Groq key.
- hikari-tts (v9): requires the public Supabase anon/publishable API key in the apikey header, limits text to 2,000 characters, and applies an in-memory per-IP limit of 8 requests/minute. The publishable/anon key is not a user identity credential, and the per-instance throttle is not a global quota. The Speechify secret remains server-side in environment variables.
- tik-blood-feed (v9): public feed endpoint uses the server-side Pixabay key and accepts caller-supplied exclusion IDs / refresh hints. It has caching, bounded fan-out (five parallel search buckets), and query timeout, but no explicit per-IP request throttle or durable caller quota was found in the inspected source. This is an abuse/cost hardening candidate; no evidence here establishes active abuse.
- tik-blood-video (v1): public GET/HEAD proxy only permits HTTPS cdn.pixabay.com/video/ sources and checks redirect destination host before returning the stream; supports Range requests. It has no caller quota in the inspected source. The allowlist constrains destinations, but unauthenticated proxy bandwidth remains a resource-abuse consideration.

All four have wildcard CORS. This is compatible with public mobile/WebView use but is not an authentication boundary. No Edge Function was deployed or modified.

### Recovery implications

The Security Advisor output is a current-state diagnostic and cannot recover the missing historical SQL. In particular, do not mass-revoke authenticated EXECUTE from the 62 functions: that would break intentional client RPC workflows. Any hardening must be staged by endpoint/function, preserve current app call paths, and be validated against a non-production environment first.


## Historical source recovery evidence pass (2026-12-20)

### Earlier admin SQL artifacts located — not exact migration recovery

Two historical repository SQL setup artifacts were located and inspected: `bloodchaos-ban/supabase/admin-owner-setup.sql`, `admin-center.sql`, and `admin-power-tools.sql`. They contain predecessor implementations for role storage/current-role helpers, moderator player/report listing, owner-gated chat/DM administration, XP adjustment, and related RPCs. Their present blob revisions are distinct setup scripts, not the original timestamped migration files recorded live on 2026-12-14. PR #8 and PR #12 historical patches also contain earlier iterations of online/social/admin SQL, including a 794-line `20261214200000_online_social_moderation_hardening.sql` patch in PR #8 and a later `20261214200000_account_chat_moderation_hardening.sql` patch in PR #12. These artifacts establish historical implementation lineage, but they are not byte-identical copies of the four live migration names `bloodchaos_notifications_admin_control_v2`, `bloodchaos_owner_only_role_management`, `bloodchaos_admin_audit_all_mutations`, or `bloodchaos_xp_admin_bounds`. Keep those four classified NO_SOURCE for exact migration reconstruction; use the artifacts only as supporting provenance and behavior history.

### Winter Wonder schedule source comparison

The historical commit `a7898b7b0d5ae4d76477b2b6893a1f93a5459c9b` contains the complete initial Winter Wonder schedule/collection SQL. It creates the three event types and seeds UTC daily windows from 2026-12-18 through 2027-01-07: 21 snowstorm rows, 21 golden-minute rows, and six weekend gift-storm rows. The live table currently has exactly 48 rows with those counts and exact windows/bonus values (25, 100, and 75 respectively). Thus the observable live schedule data matches the initial seed exactly; no additional rows or changed window/bonus values attributable to the missing `bc_winter_wonder_collection_schedule_fix` are visible. This does not recover the missing migration's original SQL or rule out a no-op/constraint/index/repair operation. Keep the migration source classified NO_SOURCE while recording that no data delta is currently observable against the initial seed.

### BCoin winter collectible lineage

The historical commit `cc0e0336284b608f8d3338b91c25074225119cef` adds client-side visual editions for Winter BCoin collectibles, but it is not the missing database migration. Live catalog/inventory/account/ledger tables exist alongside Winter Wonder collection tables. The migration `20261216212633_bloodchaos_bcoin_winter_collectibles` remains without a verified original SQL source; visual UI code alone cannot establish catalog seed, inventory grants, uniqueness, or ledger semantics. Do not infer or regenerate its DDL from the client artwork.

### Search conclusion

Exact GitHub commit searches for all nine live NO_SOURCE migration identifiers returned no matching commits. Branch inspection of the available admin/security/Commander/Winter branches did not reveal the nine exact timestamped filenames. The historical PR artifacts above are useful provenance, not exact source recovery. The backup-named migration remains wholly unresolved and must not be reconstructed from its name or current schema snapshot.


### BCoin winter collectible live catalog check

The live `bc_coin_catalog` contains two active holiday collectibles relevant to the missing winter-collectibles lineage: `winter_frost_emblem` (120 BC, rare, one per user) and `winter_snow_globe` (160 BC, rare, one per user). Both use reward_type `collectible`. This confirms the current catalog state only; it does not recover the original migration's seed SQL or prove how historical inventory/ownership was initialized. No catalog or inventory rows were changed.


## Historical PR source-to-live comparison — admin and Commander (2026-12-20)

### PR #12 consolidated account/chat/moderation migration

Recovered the full added-file patch for `supabase/migrations/20261214200000_account_chat_moderation_hardening.sql` from historical PR #12. Parsed 27 `CREATE OR REPLACE FUNCTION` definitions from that patch and compared normalized PL/pgSQL bodies with the live public schema. 20 of 27 bodies match exactly after normalization:

`bc_create_profile`, `bc_user_is_restricted`, `bc_my_active_sanction`, `bc_award_duel_rewards`, `bc_current_admin_role`, `bc_admin_require_owner`, `bc_consume_chat_rate_limit`, `bc_guard_chat_insert`, `bc_guard_report_insert`, `bc_admin_list_players`, `bc_admin_list_reports`, `bc_admin_list_chat`, `bc_admin_list_direct_messages`, `bc_admin_list_sanctions`, `bc_admin_list_audit`, `bc_admin_delete_chat_message`, `bc_admin_delete_direct_message`, `bc_admin_send_notification`, `bc_admin_clear_chat`, and `bc_admin_clear_direct_messages`.

Seven functions in that PR #12 patch do not match the live body: `bc_guard_dm_insert`, `bc_guard_user_backup_write`, `bc_admin_adjust_xp`, `bc_admin_set_role`, `bc_admin_resolve_report`, `bc_admin_set_sanction`, and `bc_admin_revoke_sanction`. These differences indicate later hardening or replacement, not an exact full-migration match.

Historical PR #10 also contains an earlier, 579-line `20261214200000_chat_moderation_authority.sql` patch. PR #12 contains the later, 926-line `20261214200000_account_chat_moderation_hardening.sql` patch. Both are provenance sources for the administrative subsystem, but neither file has the same version/name as the four missing live history records at 02:23:32–02:26:48 UTC. Therefore the four original migration files remain unrecovered; PR #12 provides a strong consolidated ancestor for many live function bodies, not proof of the exact four source files or their exact execution order.

### Commander rank and leaderboard

Live `bc_commander_progress_action(text)` exists and its body is 9,030 characters. It calculates rank from completed arcade sessions, winning duel reward records, and completed Steel Arena runs, then assembles rank/achievement/leaderboard data. The repository migration `20261216231412_bc_commander_2_progression_weekly_exam_medals_pass_xp.sql` contains weekly exam state/medal tables, exam RPC, and legacy season-pass XP triggers; it does not define `bc_commander_progress_action`. The adjacent retry migration defines only the retry RPC. Thus those files are not the missing rank/achievement or leaderboard-fix source. Live behavior is known, but exact DDL, achievement seed/configuration, and leaderboard fix SQL remain unrecovered.

### Winter Wonder schedule-fix classification

The checked-in `20261218020000_bc_winter_wonder_events_collection_v2.sql` defines the schedule table and seeds 48 rows using deterministic UTC windows. The live schedule has the same 48 rows and values. The live current action body is from the later cooldown v3 source. No additional schedule-fix data effect is observable. The missing schedule-fix SQL may have been a no-op, duplicate cleanup, constraint/index correction, or another non-data change; evidence is insufficient to classify its exact operation.


### Commander weekly exam exact-source check

Compared `bc_commander_weekly_exam_action(text,text)` in live PostgreSQL with `20261216231412_bc_commander_2_progression_weekly_exam_medals_pass_xp.sql`: normalized PL/pgSQL bodies match exactly (7,756 characters). This confirms that the weekly-exam/medal RPC in the repository file is the live implementation. The same file does not define `bc_commander_progress_action(text)`; the live rank/achievement/leaderboard function remains 9,030 characters with no exact source found in the checked-in commander migrations, `schema.sql`, or `duel-rooms.sql`. This narrows the gap: exam logic is source-backed; rank/leaderboard logic is not.


## Follow-up pass: XP bounds, Commander runtime snapshot, collectibles, backup (2026-12-20)

### XP admin bounds — current live behavior confirmed, original migration not recovered

Live migration history confirms `20261214022648 / bloodchaos_xp_admin_bounds` is applied. The current live `bc_admin_adjust_xp(uuid,bigint,text)` has these guardrails: owner authorization; rejects null/negative amounts and values above 2,147,483,647; accepts only add/subtract/set; locks the target profile row; rejects add overflow above the signed 32-bit XP ceiling; prevents subtraction below zero; and writes before/after details to `bc_admin_audit`. The predecessor `admin-power-tools.sql` implementation only rejects negative values and has no explicit 32-bit ceiling/overflow guard. PR #12's consolidated migration version also differs from the current live body. Therefore the exact applied bounds migration source remains NO_SOURCE, but its intended behavior is now documented from the live function. No XP values or functions were changed.

### Commander rank/achievement/leaderboard — live runtime behavior captured

The live `bc_commander_progress_action(text)` body derives verified progress from completed arcade sessions (10 points each), winning duel reward records (40 each), and qualifying finished Steel Arena runs (20 each); caps calculated score at 100,000; maps score thresholds to 20 ranks; unlocks 12 achievement IDs idempotently; and returns personal rank/progress/stats, achievement cards, and a top-10 leaderboard. The leaderboard recomputes verified scores from source records and then maps ranks. The exact original migration and separate leaderboard-rank-fix SQL remain unrecovered. The live function is evidence of current behavior, not a substitute migration. Do not replay/recreate it over production.

### Winter BCoin collectibles — catalog state vs event collection are distinct

Live catalog rows are confirmed for `winter_frost_emblem` (120 BC, rare, holiday, collectible, active, max one/user) and `winter_snow_globe` (160 BC, rare, holiday, collectible, active, max one/user). The historical commit `58f148170da8b80bac9b1d9e49eef5b84a55751c` is the Winter Wonder ten-box collection/event SQL, not the BCoin catalog seed. Visual commits `cc0e0336284b608f8d3338b91c25074225119cef`, `0ea69ee129d9a86693d6b6d09155157cc8b3ed28`, and `e83ef0df7084320e3be2cf0a8539c2693ab1cbe3` establish artwork/client presentation only. The catalog seeding SQL for the missing `bloodchaos_bcoin_winter_collectibles` migration is still not recovered. No catalog or inventory writes were performed.

### Backup-named migration — still unresolved

The applied history entry `20261214210104_pre_bloodchaos_migration_backup_20261215` has no corresponding source file, commit, PR patch, or verified backup artifact located in this pass. It may have been an archive/backup operation rather than a schema migration; the name alone is not proof of content. Do not synthesize or replay it.

### Exact applied migration names reconfirmed

A fresh read-only query reconfirmed all nine unresolved history rows and their exact versions/names. None of the history rows was edited.


## Follow-up pass 2: historical lineage and backup provenance (2026-12-20)

### Commander rank UI lineage recovered; server migration remains missing

Commit `a8de030214ba4dd11b632d7c99372ef036b590a0` (`Render commander ranks achievements and leaderboard`, 2026-12-16) recovers the client-side rank presentation: 20 rank thresholds from 0 to 14,000 and the corresponding Russian/English rank names, plus the 3 displayed activity counters and achievement/leaderboard rendering. This corroborates the threshold sequence in the live RPC. It does not contain the SQL definition for `bc_commander_progress_action`, nor prove the applied migrations `bc_commander_rank_achievements_v1` or `bc_commander_leaderboard_rank_fix`. Those two exact server migration sources remain NO_SOURCE.

### Backup-named applied record: surrounding backup lineage recovered, exact record still not

The applied record `20261214210104 / pre_bloodchaos_migration_backup_20261215` has no matching file in either current migration directory. However, the surrounding repository lineage is now clearer:

- Commit `3a3ca34ff3947a0d1e56500a52f44aec8e69bdca` added the initial private per-account `user_backups` table and user-owned RLS policies as `bloodchaos-ban/supabase/account-backup.sql` (not a timestamped migration).
- Commit `331aefbff759852262abc446b24b6216e11494be` hardened that setup: revoked direct authenticated writes, added a trigger to filter server-owned/secret keys, and introduced `bc_merge_user_backup(jsonb,text[])` with row locking, key-level deltas, deletion support, payload limits and revision tracking.
- Commit `5de6bb9006b6eb4a05105fac695ec65a8bfcc77a` explicitly allowed the local-only pet preferences key while continuing to block pet economy/progress keys.
- Current checked-in migration `supabase/migrations/20261214210214_cloud_backup_conflict_safe_merge.sql` contains the merge RPC and revision addition; `20261214210216_sync_pet_local_preferences.sql` contains the later safe-preferences update.
- `20261214210200_account_chat_moderation_hardening.sql` also includes the backup table's hardened read-only client access and is a consolidated security migration.

This lineage proves a cloud-backup implementation exists and documents its evolution. It does **not** prove that the separate applied history record named `pre_bloodchaos_migration_backup_20261215` was that implementation, a database snapshot, or a particular SQL payload. Keep that migration classified as NO_SOURCE / provenance unresolved; do not copy a neighboring migration into its place.

### Validation scope

The backup SQL and CI fixture files were read only. No account backup payloads were selected or modified; no database changes or migration commands were executed.


## Follow-up pass 3: Winter Wonder live catalog details (2026-12-20)

Read-only catalog inspection of all six Winter Wonder tables confirms the following live details:

- `bc_winter_wonder_event_schedule`: checks enforce nonnegative bonus coins, end after start, and event key in snowstorm/golden_minute/gift_storm; unique key on (event_key, starts_at); primary key id; active window index on (starts_at, ends_at).
- `bc_winter_wonder_claims`: unique (user_id, request_id), nonnegative awarded BCoin, allowed rarity set common/rare/epic/legendary/mythic.
- `bc_winter_wonder_box_claims`: unique (user_id, gift_request_id), constrained ten-box code set.
- `bc_winter_wonder_box_collection`: primary key (user_id, box_id), foreign keys to auth.users and box catalog.
- `bc_winter_wonder_completion_rewards`: one row per user, reward amount constrained to 500.
- The collection completion award trigger exists: AFTER INSERT on `bc_winter_wonder_box_collection`, calling `bc_winter_wonder_award_completion()`.
- The inspected Winter Wonder tables have RLS enabled but no direct policies returned by `pg_policies`; access is therefore through the SECURITY DEFINER RPC path, and must be treated as such during any future security change.
- Duplicate live migration history rows are reconfirmed: `20261217175605` and `20261217175620`, both named `bc_winter_wonder_rewards_v1`.

These catalog facts do not recover the missing `bc_winter_wonder_collection_schedule_fix` SQL. The schedule seed parity noted in the previous section remains evidence of current rows only; it does not prove whether the missing migration performed DDL, cleanup, or a no-op. No table, trigger, policy, constraint, index, history row or user reward was modified.



## Follow-up pass 4: Actions artifact inspection (2026-12-20)

The known validation run `50514750407` on commit `9fa079481a92b5baa5b03cc363759d0986731b7a` exposes two unexpired artifacts:

- `BLOODCHAOS-1.7.294-signed-candidate` (artifact `17320606305`): downloaded and inspected as ZIP; it contains exactly one file, `app-release.apk`. The APK contains 219 entries; the only Supabase-named entries are the client config and Supabase JS vendor bundle. No SQL or migration files are present.
- `BLOODCHAOS-debug-validation-only` (artifact `17320816319`): downloaded and inspected as ZIP; it contains exactly one file, `app-debug.apk`. No SQL or migration files are present.

These two artifacts therefore do not recover any of the nine missing SQL sources. This is a bounded result for this specific Actions run and its two artifacts, not proof that every historical Actions artifact has been inspected. No APK was installed or changed, and no production release was created.



## Follow-up pass 5: additional historical Actions artifacts (2026-12-20)

Additional workflow runs tied to historical repository commits were enumerated and their available artifacts downloaded and inspected as ZIP archives:

- Run `50119913639` (2026-12-17): `BLOODCHAOS-ORDER-Android-APK` — one entry, APK only.
- Run `50119862630` (2026-12-17): `BLOODCHAOS-ORDER-Android-APK` — one entry, APK only.
- Run `49918562540` (2026-12-16): `BLOODCHAOS-ORDER-Android-APK` — one entry, APK only.
- Run `49184317257` (2026-12-14): `BLOODCHAOS-1.2.1-signed` — one entry, APK only.
- Run `49389709453` (2026-12-14): debug validation and signed candidate artifacts — each one APK entry only.

No SQL or migration files were present in these five additional artifacts. This expands the bounded Actions sample but does not establish that all historical workflow artifacts or all runs have been inspected. No APK was installed, no release was published, and no production database or user data was changed.



## Follow-up pass 6: commit-lineage cross-check (2026-12-20)

Additional history searches were run for migration, Supabase, admin roles, winter collectibles, Commander achievements, and backup migration. The inspected relevant commits clarify several nearby features but do not recover the nine exact applied migration sources:

- Admin role lineage: commits `badcddec6d01916062b31ea6abc0d31f17fff7a5`, `4000113a3ffe7855aa82acaf0f60c71d162c1d74`, and `6152dcc3a61385be12ab08c9a0a164d8bb4e25ea` add profile-row locking to serialize role changes with sanctions. They are later hardening changes, not the original `bloodchaos_owner_only_role_management` or `bloodchaos_admin_audit_all_mutations` migration source.
- Winter collectibles: commits `dc80d3dc3a5871f575437a4dd852aa81cb3b20ae`, `a0a3978fddb5c2e3d06df30395d20b286060842e`, and `ae38520112f50a1640cea67478331451548985ac` are UI/CSS presentation changes for catalog collectibles; they do not contain the missing server-side catalog seed migration.
- Commander achievements: commit `868bf81b6b0aba18d488283feeaa0ec419741745` implements local arcade duel achievements, and `ba0f434eed6c3116a4b7c883cdffcc97d3e9c25f` is presentation CSS. Neither is the missing server-side Commander rank/leaderboard migration.
- Backup lineage: commit `e2aeaa780b1aa9f5fce656579de29b297ef36b7c` wires a separate pet-preference backup migration into PostgreSQL CI; it does not identify the applied backup-named record `pre_bloodchaos_migration_backup_20261215`.

These results are lineage evidence and negative checks, not recovered SQL. The nine exact source files remain unrecovered. No SQL was applied and no live Supabase object or user data was changed.
