# Supplemental recovery search — 2026-12-20

## Scope of this pass

This pass extended the read-only reconstruction audit. It did not run SQL against Supabase, alter application code, change migration history, modify data, or publish a release.

### Branch-tree search

- Enumerated the first 100 branches returned by the repository branches endpoint.
- Recursively inspected each of those 100 branch trees for the exact nine unresolved migration filenames listed below.
- No exact filename was found in those 100 branch trees.
- This is a bounded search result, not proof that no source exists anywhere in GitHub history or in branches beyond the first returned page.

Unresolved applied migration names:

1. `20261214022332_bloodchaos_notifications_admin_control_v2`
2. `20261214022609_bloodchaos_owner_only_role_management`
3. `20261214022624_bloodchaos_admin_audit_all_mutations`
4. `20261214022648_bloodchaos_xp_admin_bounds`
5. `20261214210104_pre_bloodchaos_migration_backup_20261215`
6. `20261216212633_bloodchaos_bcoin_winter_collectibles`
7. `20261216221510_bc_commander_rank_achievements_v1`
8. `20261216221614_bc_commander_leaderboard_rank_fix`
9. `20261217175810_bc_winter_wonder_collection_schedule_fix`

### Actions artifact spot-check

- The repository Actions artifacts endpoint reports 3,472 artifacts at the time of this check.
- Artifact pagination and naming were sampled, including the signed `BLOODCHAOS-1.7.159-signed` artifact (artifact ID `17140302552`, workflow run `50105432694`, main commit `16ca684b828c206ec55f35bfdb00d36ce9618bbd`).
- The downloaded 1.7.159 ZIP was inspected: it contains only `BLOODCHAOS-1.7.159.apk` (287,041,482 bytes), no SQL migration source.
- This was not a complete download and inspection of all 3,472 artifacts. Do not treat it as proof that no artifact contains SQL.

## Recovery conclusion

No new exact source copy was recovered in this pass. Keep all nine items classified as **unrecovered source / mapping unresolved** unless a byte-for-byte or otherwise authoritative original is found. Do not synthesize replacement migrations from live catalog state, function bodies, neighboring migration names, or feature descriptions.

Previously recovered predecessor implementations and later live function bodies remain useful provenance evidence, but they are not interchangeable with the missing original migrations.

## Safety boundary

No DDL/DML, migration replay, schema change, RLS/grant/function/trigger/index/constraint modification, migration-history repair, backup payload read/write, app runtime change, or production release was performed.
