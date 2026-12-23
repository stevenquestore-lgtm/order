# BLOODCHAOS Supabase live-object reconstruction snapshot

Date: 2026-12-20  
Project ref: `xqesmgtcxzafhsclwway`  
Repository: `stevenquestore-lgtm/order`  
Method: read-only PostgreSQL catalog queries and read-only inspection of current application source on `main`.

> This is a reconstruction record from the live database, not the original SQL text of the missing migrations. It must not be replayed as a migration. No database writes were performed.

## Scope and evidence

Inspected the live migration history, selected public tables and columns, RLS flags, policies, constraints, indexes, triggers, selected function definitions/security properties/ACLs, and current app RPC call sites in `online.js` and BCoin UI files.

The server reports PostgreSQL 17.12. Migration history currently contains 73 entries. This snapshot focuses on the missing applied migrations listed in the main reconstruction audit. The pre-migration backup record is excluded from reconstruction because its purpose and payload cannot be inferred safely.

## 1. Notifications, admin roles, audit, sanctions

### Live tables

- `bc_notifications`: RLS enabled; primary key and user/creator foreign keys; title/body/kind checks; index on `(user_id, created_at DESC)`.
- `bc_admin_roles`: RLS enabled; primary key on `user_id`; role constrained to owner/admin/moderator.
- `bc_admin_audit`: RLS enabled; no direct RLS policies observed; actor foreign key uses `ON DELETE SET NULL`; created-time index.
- `bc_user_sanctions`: RLS enabled; no direct RLS policies observed in the catalog pass. Reads/mutations are mediated by privileged RPCs.

### Policies

- Notifications: authenticated users can SELECT only rows with `user_id = auth.uid()`; UPDATE policy also constrains both the existing row and new row to the caller's own `user_id`.
- No direct table policies were observed for audit or sanctions. The intended app path is the owner/admin RPC layer.
- Admin roles had RLS enabled and no direct table policies in the inspected catalog result.

### RPCs and privilege model

Live SECURITY DEFINER functions include:

- `bc_admin_require_owner()`
- `bc_admin_list_audit()`
- `bc_admin_list_sanctions()`
- `bc_admin_set_role(uuid,text)`
- `bc_admin_set_sanction(uuid,text,text,integer)`
- `bc_admin_revoke_sanction(uuid)`
- `bc_admin_send_notification(uuid,text,text,text)`
- `bc_my_active_sanction()`

These functions are owned by postgres and use an empty search_path setting, except where noted elsewhere. The inspected admin RPC ACLs grant EXECUTE to authenticated and postgres, not anon/public. The owner-check helper itself is not granted to authenticated directly; it is called internally by privileged routines.

Important authorization distinctions:
- `bc_admin_require_owner()` accepts current roles owner/admin, blocks account-locked users, and locks/checks the caller profile.
- `bc_admin_set_role()` is stricter: only owner can change roles; self-change and changing an owner are rejected.
- Sanction creation/revocation checks protect owner/admin targets from non-owner actions and record audit/notification rows.
- `bc_my_active_sanction()` scopes results to `auth.uid()`.

These are verified current definitions, not proof that the original migration had identical ordering or ancillary statements.

## 2. XP bounds and remaining XP dependencies

Live definitions:
- `bc_admin_adjust_xp(uuid,bigint,text)`: owner-gated; accepts 0 through 2,147,483,647; prevents overflow when adding; writes an audit record.
- `bc_add_xp(integer)`: authenticated caller only; adds a clamped amount from 0 to 100 to the caller's profile XP.
- `profiles.xp` remains an integer column with a nonnegative check.
- `xp_ledger` remains present with authenticated own-row read policy.
- XP remains embedded in commander progression and game reward records.

The current `bc_commander_progress_action(text)` derives rank from completed arcade sessions with XP rewards, confirmed duel XP rewards, and Steel Arena XP rewards. It calculates weighted progression, unlocks achievements, and returns an XP-based leaderboard. The weekly exam remains a five-question flow with a maximum of two attempts and unlocks medals; it also records activity through the season subsystem.

**Conclusion:** the production backend is not XP-free. Any eventual conversion must preserve current profile XP, XP ledgers, rank/achievement unlocks, historical arcade/duel/Steel records, and any seasonal compatibility. No XP data was changed.

## 3. Winter Wonder / BCoin collectibles

### Live tables and controls

- `bc_winter_wonder_claims`: server claim history, request id, rarity/reward fields, BCoin awarded, box/event metadata; RLS enabled.
- `bc_winter_wonder_box_claims`: gift-to-box claim idempotency records; RLS enabled.
- `bc_winter_wonder_event_schedule`: scheduled event rows; RLS enabled.
- `bc_winter_wonder_box_catalog`: ten-box catalog; RLS enabled.
- `bc_winter_wonder_box_collection`: per-user discovered boxes; RLS enabled.
- `bc_winter_wonder_completion_rewards`: completion reward state; RLS enabled.
- Inspected winter tables have no direct user RLS policies in the catalog result. The RPC path is therefore essential.

### Live RPC and trigger

- `bc_winter_wonder_action(text,uuid)`: SECURITY DEFINER; authenticated EXECUTE grant; loads claim history, box collection, active/next schedule event, and claims rewards. Claims are idempotent by request UUID, use a 60-second cooldown, award BCoin through the BCoin account/ledger, and store reward/box/event data.
- `bc_winter_wonder_collection_action(text,uuid)`: separate SECURITY DEFINER RPC also exists for collection load/claim operations.
- `bc_winter_wonder_award_completion()`: trigger function invoked after insert on `bc_winter_wonder_box_collection`.

### App call-site comparison

Current `online.js` calls `bc_winter_wonder_action` for the winter feature and maps the returned box/event fields into the collection API. The current live function signature matches that wrapper's RPC argument names.

## 4. BCoin ledger response contract — confirmed app dependency

Live `bc_coin_action(text,jsonb,uuid)` is SECURITY DEFINER, owned by postgres, and executable by authenticated. Its `load` response currently includes:
- account balance / lifetime earned / spent / daily state,
- catalog and inventory,
- `state.ledger` with the latest 25 ledger rows.

The current app file `bloodchaos-ban/app/src/main/assets/www/bloodchaos-coins.js` explicitly reads `state.ledger` and renders it into the BCoin transaction-history panel (current inspected file blob: `013693e56542b26ecbeb2ea4c6313a4bf6c12443`).

**Critical compatibility finding:** the repository migration `20261219010000_bc_coin_remove_client_ledger_payload.sql` intends to remove this response field, but the current app still consumes it. Applying that migration without first changing and verifying the UI would break the transaction-history panel. This migration must remain unapplied until an intentional UI/API contract change is reviewed. Do not remove ledger rows or the ledger table.

## 5. COMMAND CENTER and PROJECT BLOOD

Live tables inspected include:
- `bc_command_center_state`
- `bc_command_center_research_events`
- `bc_command_center_operations_state`
- `bc_command_center_defense_state`
- `bc_command_center_project_blood_campaign`
- investigation and board tables for PROJECT BLOOD.

RLS is enabled on these tables. No direct policies were returned for the core state/event tables in the focused policy query; the app is expected to use SECURITY DEFINER RPCs. The PROJECT BLOOD investigation table has an authenticated own-row SELECT policy; board access is not exposed through a broad table policy.

Live triggers:
- research unlock tracking on `bc_command_center_state`;
- department-operation event tracking on `bc_command_center_operations_state`;
- defense event tracking on `bc_command_center_defense_state`;
- identity-reveal board gate on `bc_command_center_project_blood_campaign`.

The PROJECT BLOOD campaign table has two duplicate CHECK constraints enforcing `jsonb_typeof(choices) = 'object'`. This is redundant but left unchanged.

Current app `online.js` has RPC wrappers for `bc_command_center_action`, `bc_command_center_defense_action`, `bc_command_center_operations_action`, weekly/mastery functions, and PROJECT BLOOD campaign/investigation/board functions. The main command-center feature is not relying on direct client writes to the core state tables.

## 6. Recovered / reconstructed / unresolved classification

| Missing applied migration | Status from this pass |
|---|---|
| `20261214022332_bloodchaos_notifications_admin_control_v2` | Live notifications schema, policies, and send RPC inspected; original SQL not recovered |
| `20261214022609_bloodchaos_owner_only_role_management` | Live role table and role RPC inspected; original SQL not recovered |
| `20261214022624_bloodchaos_admin_audit_all_mutations` | Live audit table and mutation RPC audit writes inspected; original SQL not recovered |
| `20261214022648_bloodchaos_xp_admin_bounds` | Live XP functions and profile constraint inspected; original SQL not recovered |
| `20261214210104_pre_bloodchaos_migration_backup_20261215` | Unresolved; do not reconstruct from its name |
| `20261216212633_bloodchaos_bcoin_winter_collectibles` | Live collectible tables and winter RPC inspected; original SQL not recovered |
| `20261216221510_bc_commander_rank_achievements_v1` | Live achievement state and progression function inspected; original SQL not recovered |
| `20261216221614_bc_commander_leaderboard_rank_fix` | Current leaderboard logic inspected; original SQL not recovered |
| `20261217175810_bc_winter_wonder_collection_schedule_fix` | Live event schedule and winter RPC inspected; original SQL not recovered |

“Inspected” means the current live objects were documented. It does not certify complete equivalence to the missing historical migration.

## 7. Remaining work

1. Retrieve the exact SQL body for each relevant live function in smaller, individually verifiable exports; store these as reconstruction evidence, not historical migration files.
2. Finish dependency tracing for the winter collection RPC and the app's returned fields.
3. Compare all relevant current app call sites against the current live RPC signatures and response keys.
4. Build a canonical manifest mapping every live migration-history version to a source file, a reconstruction record, or an explicitly unresolved backup entry.
5. Keep all changes source-control-only until the user separately approves any forward-only production migration.

## 8. Safety

No SQL writes, DDL, RLS changes, grants, function changes, trigger changes, data updates, migration-history edits, or production releases were performed. This file is documentation only.


## Additional live checks — admin RPCs and Winter Wonder (2026-12-20)

- Production admin client `online.js` calls `bc_admin_adjust_xp`, `bc_admin_set_role`, and admin notification/audit/sanction RPCs. The database enforces owner/admin checks in SECURITY DEFINER functions; role changes are owner-only, cannot target the caller, and are limited to player/admin/moderator. No permission changes were made.
- `bc_add_xp(integer)` is SECURITY DEFINER with `search_path=public` but its explicit ACL grants EXECUTE only to postgres and service_role, not authenticated or PUBLIC. The inspected `online.js` contains no direct call. It must not be opened to authenticated users merely to make a presumed client call work; first identify any trusted server caller.
- Winter Wonder has 48 schedule entries (21 golden minute, 21 snowstorm, 6 gift storm) and 10 catalog boxes. An AFTER INSERT trigger on the collection table invokes the SECURITY DEFINER completion handler. Once the full 10-box collection is reached, the handler awards 500 BCoin exactly once, updates account balance/lifetime earned, and writes the ledger record. Preserve this complete transaction invariant.

These are read-only observations. Original source for the missing schedule-fix migration remains unrecovered; do not infer its SQL from current rows.


## Security review snapshot — 2026-12-20

- Supabase Security Advisor: compromised-password protection disabled; 62 public SECURITY DEFINER functions callable by authenticated users. This is a lint finding, not proof of exploitability. Focused scan: 61/62 have empty search_path; the exception is bc_cancel_duel(uuid), whose only table reference is schema-qualified and whose update is scoped to the caller's own unjoined waiting room. Treat as a hardening candidate.
- Admin SECURITY DEFINER RPCs inspected enforce database-side owner/admin/moderator checks as appropriate. Do not remove authenticated EXECUTE globally; many RPCs are intended app entry points.
- Four active Edge Functions have verify_jwt=false: blood-ai (intentional guest access; in-memory 8/min IP throttle), hikari-tts (public API-key header plus text bounds and in-memory 8/min throttle), tik-blood-feed (bounded five-bucket fan-out/cache/timeout but no explicit per-IP quota), and tik-blood-video (Pixabay CDN allowlist + Range proxy, no caller quota found). In-memory throttles are per-instance and not durable global quotas. Public endpoints have potential abuse/cost exposure; no active abuse was established.
- Wildcard CORS is present on these public functions and is not an authentication control. No endpoint, JWT setting, secret, SQL function, grant, or Auth setting was changed.


## Additional provenance notes — 2026-12-20

- Historical admin setup SQL exists in `bloodchaos-ban/supabase/admin-owner-setup.sql`, `admin-center.sql`, and `admin-power-tools.sql`. PR #8/#12 patches contain earlier and later account/social/admin SQL iterations. These are predecessor artifacts, not exact copies of the four missing 2026-12-14 migration files. They support behavior lineage only; exact migration files remain unrecovered.
- Historical Winter Wonder initial SQL commit `a7898b7b0d5ae4d76477b2b6893a1f93a5459c9b` seeds 21 snowstorm, 21 golden-minute and six weekend gift-storm UTC windows (18 Dec 2026–7 Jan 2027). The live table has exactly those 48 rows and same values. No observable schedule data delta attributable to the missing schedule-fix migration is present; its original SQL remains missing.
- Commit `cc0e0336284b608f8d3338b91c25074225119cef` contains Winter BCoin collectible visual UI, not the missing database migration. It cannot prove catalog/inventory DDL or ledger semantics. The backup-named migration remains unresolved.


## Follow-up pass 3 — Winter Wonder live catalog (2026-12-20)

- Event schedule checks: nonnegative bonus, ends_at > starts_at, event_key limited to snowstorm/golden_minute/gift_storm; unique (event_key, starts_at); index on starts_at/ends_at.
- Claims: unique (user_id, request_id), nonnegative BCoin, rarity enum-like check.
- Box claims: unique (user_id, gift_request_id), ten allowed box codes.
- Box collection: PK (user_id, box_id), auth user/catalog FKs.
- Completion rewards: PK user_id, reward fixed at 500.
- Completion trigger: AFTER INSERT on collection table invokes `bc_winter_wonder_award_completion()`.
- Inspected Winter Wonder tables have RLS enabled and no direct policies in `pg_policies`; operations are RPC-mediated.
- Duplicate applied history remains: versions `20261217175605` and `20261217175620`, both `bc_winter_wonder_rewards_v1`.

This does not reconstruct the missing collection schedule fix. No production object or data changed.
