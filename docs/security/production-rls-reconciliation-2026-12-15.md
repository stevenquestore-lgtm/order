# BLOODCHAOS Production RLS reconciliation audit

Date: 2026-12-15  
Project: `xqesmgtcxzafhsclwway` (eu-west-1)  
Audited branch baseline: `security/season-pass-server-authority-v5` at `edff0925c9e1e28c2432355cacaa6d3656d1bb73`

## Scope and safety

This document records read-only observations from the live Production catalog. No production DDL, data writes, privilege changes, migration application, APK installation, or PR merge were performed.

Several migration versions are recorded as applied in Production but their original SQL files are absent from the repository and exact-path commit history searches. This report is not a reconstruction of those historical files. Do not run `supabase db push` until migration-source drift is reconciled.

## Live RLS findings

The live `pg_policies` catalog contains 14 policies with direct `auth.uid()` calls (rather than consistently using scalar-subquery form). Affected policies:

| Table | Policy | Command |
|---|---|---|
| chat_messages | bc chat send allowed | INSERT |
| direct_messages | bc participants read direct messages | SELECT |
| direct_messages | bc send direct messages | INSERT |
| duel_authority | duel participants can read authoritative state | SELECT |
| duel_rooms | bc duel room participants can read | SELECT |
| profiles | bc users update own username | UPDATE |
| user_backups | bc users create own backup | INSERT |
| user_backups | bc users read own backup | SELECT |
| user_backups | bc users update own backup | UPDATE |
| user_blocks | bc users manage own blocks | ALL |
| user_blocks | bc users read relevant blocks | SELECT |
| user_reports | bc users read own reports | SELECT |
| user_reports | bc users submit reports | INSERT |
| xp_ledger | users read own xp ledger | SELECT |

The two `bc_notifications` policies already use `(SELECT auth.uid())`; they are not part of the raw-call remediation list.

### Safe optimization approach

For each affected policy, preserve the existing predicate exactly and change only direct `auth.uid()` invocations to scalar-subquery form `(SELECT auth.uid())`. Do not alter role targets, command types, restrictive/permissive mode, or any other predicate. Pay particular attention to nested subqueries in the direct-message and chat policies. Verify the resulting policy definitions against the pre-change catalog before applying a migration.

## Confirmed user_blocks overlap

Live policies:

- `bc users read relevant blocks`: SELECT, authenticated, predicate allows either participant to read.
- `bc users manage own blocks`: ALL, authenticated, USING requires `auth.uid() = blocker_id`; WITH CHECK requires the same and rejects self-blocks.
- `bc blocks unavailable to locked accounts`: restrictive ALL policy; both USING and WITH CHECK reject account-locked users.

The ALL policy overlaps SELECT with the dedicated read policy. A semantics-preserving cleanup candidate is to replace the ALL policy with:
- INSERT: WITH CHECK `(SELECT auth.uid()) = blocker_id AND blocker_id <> blocked_id`
- UPDATE: USING `(SELECT auth.uid()) = blocker_id`; WITH CHECK the same ownership check plus `blocker_id <> blocked_id`
- DELETE: USING `(SELECT auth.uid()) = blocker_id`

Keep the dedicated SELECT policy and restrictive account-lock policy unchanged. Before applying, test INSERT/UPDATE/DELETE/SELECT as owner, blocked participant, unrelated authenticated user, locked user, and anonymous role. In particular, ensure UPDATE cannot move a row to another blocker or create a self-block.

## Administrative surface observations

Read-only checks previously confirmed:
- `bc_admin_roles` and `bc_admin_audit` have RLS enabled.
- Direct table privileges are not granted to `anon` or `authenticated`.
- Administrative RPC functions checked are SECURITY DEFINER, not executable by `anon`, and contain server-side admin/owner guard references.
- Mutating admin RPCs inspected include audit writes/references.

Do not mass-revoke EXECUTE from SECURITY DEFINER functions. Function access and internal authorization must be assessed individually; indiscriminate revocation can break the app.

## Remaining configuration warning

Supabase Auth password leak protection is reported disabled. This is an Auth dashboard setting, not a SQL migration. Enable it only after reviewing the project's Auth configuration and expected signup/password-reset behavior.

## Required next steps before Production changes

1. Reconcile the missing applied migration sources. If exact historical source cannot be recovered, create a clearly labelled current-schema reconstruction from catalog definitions; never present it as the original migration.
2. Create any new migration using `supabase migration new <descriptive-name>` via the Supabase CLI, as required by the project workflow. Do not invent a migration filename.
3. Apply the proposed RLS changes first to a disposable/local test database, then verify effective policy behavior for all cases above.
4. Run Supabase advisors and regression checks.
5. Only then consider applying the reviewed additive migration to Production with explicit approval.

## Status

Audit evidence committed to a separate audit branch. No production changes made. PR #19 remains a Draft; APK 1.3.45 remains an uninstalled candidate and is not claimed device-tested.


## Follow-up verification (2026-12-15)

A second read-only pass checked backup manifests, table ACLs, focused integrity metadata, and Supabase advisors.

### Backup evidence and migration-source drift

- Production contains both `bc_pre_migration_backup_20261215` and `bc_pre_legacy_import_backup_20261215` snapshot schemas.
- Their manifests record table names, capture timestamps, row counts, and (for the later snapshot) original RLS-enabled flags.
- This confirms that backup snapshots exist in Production and gives a concrete catalog-level clue for the missing backup migration, but it does not recover the original SQL text or prove that the snapshot SQL in Git is byte-for-byte identical.
- The original SQL for the five missing applied migration versions remains unrecovered. Keep the earlier warning: do not run `supabase db push` until the source history is reconciled.

### RLS-enabled tables with no policies

The security advisor reports 19 public tables with RLS enabled and no policies. A direct ACL check found no table-level SELECT/INSERT/UPDATE/DELETE grants to `anon` or `authenticated` on those tables. This is consistent with a deliberately closed server-owned data model, not evidence that those tables should receive permissive policies. Do not add policies merely to silence the linter.

### SECURITY DEFINER advisor review

The security advisor reports 35 SECURITY DEFINER functions executable by `authenticated`. This warning is a prompt for per-function authorization review, not proof of an exploit. The inspected admin functions have owner/admin guard logic; the inspected pet, casino, and arcade RPCs require an authenticated UID, lock the caller's profile row, reject account-locked users, and operate on the caller's own server-owned state. The inspected definitions use an empty `search_path`. This sample review is not a complete line-by-line audit of all 35 functions, so retain the warning and finish reviewing the remaining functions before treating the surface as fully cleared. Do not mass-revoke EXECUTE: those RPCs are part of the app's intended API.

### Advisor summary

- Security: 35 authenticated-callable SECURITY DEFINER function notices (WARN), 1 leaked-password-protection setting notice (WARN), and 19 RLS-enabled/no-policy notices (INFO).
- Performance: 14 RLS auth-function per-row evaluation notices (WARN), 1 multiple-permissive-policy notice on `user_blocks` SELECT (WARN), 13 unindexed foreign-key notices (INFO), 4 unused-index notices (INFO), and 41 no-primary-key notices on snapshot tables (INFO).
- The no-primary-key findings concern the two snapshot schemas, not the corresponding live application tables; do not add indexes or primary keys to historical snapshots simply to silence advisories.
- The `user_blocks` SELECT overlap is confirmed: the ALL policy and dedicated SELECT policy both apply to authenticated SELECT. Preserve semantics and test all role cases before changing it.
- Password leak protection is an Auth configuration item; review signup and password-reset impact before enabling it.

### Current safety status

All checks in this follow-up were read-only. No Production DDL, data writes, grants, migration application, APK rebuild, or PR merge were performed. The app's in-place update was user-tested only for successful launch, account continuity, and an apparently intact pet screen; casino, arcade, garage, and broader regression checks remain pending.


### Expanded SECURITY DEFINER inventory and duel cancellation follow-up

A complete catalog inventory found 49 SECURITY DEFINER functions in `public`; 35 are executable by `authenticated`, matching the advisor's warning count. None of the 49 has a missing function-level configuration. Two use `search_path=public` rather than an empty path:

- `bc_add_xp(integer)`: not executable by `anon` or `authenticated` in the current ACL snapshot. Its current exposure is therefore not equivalent to a callable client RPC; keep it on the hardening list, but do not change grants speculatively.
- `bc_cancel_duel(uuid)`: executable by `authenticated`, uses `search_path=public`, and currently checks that the caller is authenticated and is the host of a waiting room, but does not check `account_lock` or serialize against the caller's profile row. Other room-entry and active-duel RPCs do perform account-lock checks and profile locking. This is a consistency gap: a locked account may still cancel its own waiting room. It does not allow cancelling another player's room because the update is constrained by `host_id=auth.uid()`.

The function body qualifies the application table as `public.duel_rooms` and the identity call as `auth.uid()`; the non-empty search path is still unnecessary for a SECURITY DEFINER function and should be changed to `SET search_path TO ''` in a properly versioned migration. A safe follow-up should also apply the same profile-lock/account-lock sequence used by the other duel RPCs, with a regression test proving: an unlocked host can cancel their own waiting room; a locked host cannot; a non-host cannot; a playing or finished room cannot be cancelled by this RPC. No Production change was made.

### Review scope qualification

The inventory establishes exposure and configuration for all 49 SECURITY DEFINER functions. The full body review remains focused on the 35 client-callable functions and trigger/helper call chains; do not describe the entire function surface as fully audited until each callable function and its dependencies have a recorded authorization and ownership check.


### Proposed correction for `bc_cancel_duel(uuid)` (not applied)

The function should follow the duel RPC's per-user advisory-lock and room-before-profile row-lock ordering. The following is a review-ready replacement body; it is intentionally recorded here rather than inserted into an already-applied migration or executed against Production.

```sql
create or replace function public.bc_cancel_duel(p_room_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := (select auth.uid());
  v_host uuid;
  v_status text;
  v_guest uuid;
  v_changed integer;
begin
  if v_user is null then
    raise exception 'Нужно войти в аккаунт.' using errcode='42501';
  end if;

  -- Match the per-player serialization key used by create/join/match RPCs.
  perform pg_advisory_xact_lock(
    hashtextextended('bloodchaos_duel_user:' || v_user::text, 0)
  );

  -- Lock the room before the profile, matching join's room -> profile order.
  select r.host_id, r.status, r.guest_id
    into v_host, v_status, v_guest
  from public.duel_rooms r
  where r.id = p_room_id
  for update;

  if not found
     or v_host is distinct from v_user
     or v_status <> 'waiting'
     or v_guest is not null then
    return false;
  end if;

  perform 1 from public.profiles p where p.id = v_user for update;
  if not found then
    raise exception 'Профиль командира не найден.';
  end if;

  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;

  update public.duel_rooms r
     set status = 'cancelled'
   where r.id = p_room_id
     and r.host_id = v_user
     and r.status = 'waiting'
     and r.guest_id is null;

  get diagnostics v_changed = row_count;
  return v_changed = 1;
end;
$function$;

revoke all on function public.bc_cancel_duel(uuid) from public, anon, authenticated;
grant execute on function public.bc_cancel_duel(uuid) to authenticated;
```

Before using this patch, create its migration filename with `supabase migration new <descriptive_name>` in the repository's configured CLI environment; do not edit the already-applied `20261214210158` migration. Apply it first to a disposable/test Supabase branch, not Production.

Required regression cases:
1. Authenticated, unlocked host cancels their own waiting room with no guest -> returns true and status becomes cancelled.
2. Same host calls again -> returns false.
3. Authenticated but account-locked host -> raises 42501 and leaves room waiting.
4. Non-host attempts cancellation -> returns false and leaves room unchanged.
5. Room already playing, finished, or cancelled -> returns false and leaves status unchanged.
6. Missing room ID -> returns false.
7. Concurrent cancel versus join -> no double transition; outcome is one valid serialized state, with no deadlock.

The exact SQL above has not been executed or tested yet. It is a proposed patch pending a disposable database test and migration generation through the Supabase CLI.


### Callable-function scan result

A fresh live ACL/catalog count confirms: 49 total SECURITY DEFINER functions; 35 executable by `authenticated`; 0 executable by `anon`; 0 with missing per-function configuration; 2 with `search_path=public`. A lexical screen of the 35 authenticated-callable definitions found no function lacking all of the following marker families: caller identity (`auth.uid()`), the shared admin owner guard, or the explicit admin-role guard. This is only a triage filter, not a proof of authorization correctness; nested helper behavior and exact object-level authorization still require manual review. The two non-empty search paths remain `bc_cancel_duel(uuid)` and `bc_add_xp(integer)`; the latter is not executable by `anon` or `authenticated` under the current ACL snapshot.


### Legacy save storage verification (2026-12-15, read-only)

A live aggregate-only query (no save values or user identifiers selected) returned:
- `public.profiles`: 1 row.
- `public.user_backups`: 1 row, revision 1.
- The single backup payload still contains the legacy keys `bc_tank_pet_v1`, `bc_casino_v1`, `bc_arcade`, and `bc_daily`.
- The new server-owned account tables currently contain 0 rows: `bc_pet_accounts`, `bc_casino_accounts`, `bc_steel_accounts`, `bc_arcade_accounts`, `bc_arcade_sessions`, and `bc_arcade_requests`.
- The three one-time import functions and `bc_arcade_action` exist in Production; import markers are 0 for pet, casino, and steel.

Interpretation: the legacy save material is still present in the cloud backup payload, while no new server-authoritative account rows have been created yet. This is not proof of lost progress. It means the one-time import path has not been confirmed as executed for the account. Do not invoke imports blindly: first inspect only sanitized key shapes and the client call path, then validate exact field mapping and pristine-state guards. Preserve the original backup payload until a verified, idempotent import and post-import comparison succeed.

### Repository/application source mismatch requiring resolution

The audited repository's `main` and `security/season-pass-server-authority-v5` branches currently expose the same small `src/main.js` / `index.html` entry point. The fetched `src/main.js` is a standalone Three.js third-person city prototype; it contains no Supabase client, pet, casino, garage, arcade, authentication, or cloud-save integration. The HTML entry point loads only `/src/main.js`. This does not match the Android BLOODCHAOS application workflow described in the release/audit history.

Before making client-side import fixes or producing another APK from this repository, identify the actual mobile app source/repository or build artifact source. Do not assume the current web prototype is the production Android app. The Supabase migration SQL can still be audited independently, but client invocation and device persistence cannot be verified from this source tree.

All checks in this section were read-only. No backup payload values were printed, and no Production data, schema, grants, migrations, or APK artifacts were changed.


### Follow-up: import-before-merge ordering and source repository discovery

The legacy keys are still present in the sole Production backup row. However, the live `bc_merge_user_backup` implementation deliberately removes legacy server-owned keys (`bc_tank_pet_v1`, `bc_casino_v1`, `bc_steel_garage_v1`, `bc_arcade`, and related keys) while processing a merge. Therefore, the client must successfully extract and submit the legacy pet/casino/garage state to the one-time import RPCs before its first post-migration backup merge can strip those keys. The current client invocation order is not verifiable from the `order` repository's checked entry point. Treat this as a preservation-critical sequencing risk; do not call merge or import manually against Production until the client payload mapping and account identity are verified.

The connected GitHub account's accessible repositories were also inspected. `bloodchaos` is a separate Unity third-person city prototype (README describes “Чепрасов: Последний район”); `blood` is a Tanks Blitz companion; `-` is a New Year 2027 Android game; and `2281337` is a separate cluster-ban utility. None of their inspected project manifests/entry points identifies the BLOODCHAOS pet/casino/garage Android app whose Production data is in this Supabase project. The app source repository remains unidentified from the currently accessible repository list.

No Production changes were made. Keep the one existing legacy backup row intact until the correct Android app source and import-before-merge call path are established.


### Correction and client migration-path audit (2026-12-15)

The earlier statement that the Android app source was not present in this repository was incorrect. The actual Android app is under `bloodchaos-ban/`; the relevant WebView source is `bloodchaos-ban/app/src/main/assets/www/`, and the release validation workflow builds `bloodchaos-ban/app`. The root-level `src/main.js` is unrelated to the BLOODCHAOS Android APK. The source mismatch section above is superseded by this correction.

The workflow run `49399250458` (`BLOODCHAOS PR validation`, commit `edff0925c9e1e28c2432355cacaa6d3656d1bb73`) completed successfully. Its steps include JS syntax validation, SQL syntax validation, debug APK build, signed release candidate build, signature/metadata verification, and old-to-new package/version/signing-certificate compatibility checks. This is CI validation, not a physical-device test.

Client flow findings:
- `online.js` calls `bloodAuthChanged()` in `syncProfile()`, which synchronously dispatches `bc:auth-state`, then proceeds to `await syncLocalBackup()`. Event listeners in `app.js` start asynchronous pet/casino loads/imports, but the event dispatch does not await those listeners. Thus the first backup merge can race the pet/casino legacy import calls.
- The pet importer reads `bc_tank_pet_v1` from localStorage (plus its current pet store). The casino importer reads a local archive `bc_casino_legacy_v1`, built from local `bc_casino_v1`. Both import calls occur after a server load. The cloud backup's legacy values are not restored into localStorage because `backupKeyExcluded()` excludes `bc_tank_pet_v1` and `bc_casino_v1`; `bc_merge_user_backup` strips these keys from the remote payload.
- The garage import path DOES exist in `steel-arena.js`: `loadGarage()` loads the server state, then calls `BloodChaosSteelAPI.importLegacy` with local `bc_steel_garage_v1`. The HTML/iframe flow loads Steel Arena separately. The live backup payload currently has no `bc_steel_garage_v1` key, so no claim is made that garage legacy progress exists in cloud backup.
- Arcade has local `bc_arcade` stats and server-confirmed session start/finish actions, but no legacy arcade import call was found in the shipped `app.js` / `online.js` / `steel-arena.js` sources. The live cloud backup contains the legacy `bc_arcade` key; the backup merge excludes/strips it. Existing arcade XP/best/played values are therefore not yet shown to be transferred into server-owned arcade state.

A fresh aggregate-only Production query confirmed: 1 backup row; legacy keys `bc_tank_pet_v1`, `bc_casino_v1`, `bc_arcade`, `bc_daily`, and `bc_challenges_v1` occur in that row; `bc_steel_garage_v1` does not. Server account row counts remain pet=0, casino=0, steel=0, arcade=0; pet/casino/steel import markers remain 0. No payload values or user identifiers were selected.

Priority before next release:
1. Make backup restore/import ordering explicit and await import completion before any merge that strips legacy keys.
2. Provide a safe, idempotent migration for the legacy arcade summary, or explicitly preserve it outside the stripped backup until a supported conversion is designed.
3. Test Steel Arena import on the existing device with local `bc_steel_garage_v1` present; do not infer its presence from cloud backup.
4. Add a non-destructive test proving that import is idempotent and that a populated server account is never overwritten by legacy data.

No Production writes, DDL, imports, merges, grants, APK publication, or PR merges were performed during this audit.


### Client-side legacy migration ordering fix prepared (2026-12-15)

Implemented on the existing PR head branch `security/season-pass-server-authority-v5` (PR #19), not merged:
- `online.js` now fetches the signed-in user's existing backup payload before starting first-login migration work.
- Legacy pet/casino local keys are hydrated from that user's remote backup only when the local key is absent.
- Cloud legacy values for pet, casino, arcade, daily challenges are copied into `bc_legacy_preserve_v1`, with separate `remote` and `local` snapshots so differing local/cloud copies are retained.
- Auth-state dispatch now supports `waitUntil(promise)`; `syncProfile` waits for pet and casino legacy import attempts before allowing `syncLocalBackup`.
- If backup preparation or either import is not confirmed (including transient RPC failure), backup merge is paused rather than allowing the server merge function to strip legacy keys. This is a fail-closed preservation guard.
- Pet import success now records the per-user completion marker, preventing the gate from treating a successful import as unfinished.
- Casino legacy archive lookup now refreshes from localStorage at migration time, so cloud-hydrated legacy state is visible even though the casino module initialized earlier.

Verification:
- The current PR workflow run `49508020591` (run #114, head `e90a1c2fde1609ddbd8811f2cc79b25b23050a71`) has passed the JavaScript syntax check; SQL syntax validation is in progress at the time of this report update. Android build and signing/upgrade checks have not yet completed.
- Source-level checks confirm the backup gate, promise barrier, dual local/cloud archive, pet/casino wait hooks, and existing Steel Arena legacy importer are present.
- `bc_legacy_preserve_v1` is not in the client or SQL exclusion lists, so it remains eligible for normal backup payload merge. The SQL function excludes only the named legacy keys and permits ordinary string-valued keys.
- Arcade legacy state is now preserved in the archive but is not yet imported into server-owned arcade account rows. No arcade conversion is claimed.

No Production DDL, RPC imports, backup merge, user data writes, APK publishing, or PR merge were performed. The fix is committed to the PR branch for CI review only.


### Follow-up: preserve legacy arcade counters across devices

Extended the client archive handling:
- The remote legacy payload and current device's local legacy payload are retained separately under `bc_legacy_preserve_v1`.
- If a later device already receives only the preservation archive (because the original legacy keys were previously stripped by the merge), the archive is rehydrated from the backup and the restore event is still dispatched.
- Legacy arcade `xp`, `best`, and `played` counters are reconciled by taking the greatest non-negative bounded value from current, remote-archive, and local-archive snapshots. This restores the historical local arcade level/statistics display without minting server-verified arcade XP or bypassing the server's session verification.
- The separate server-authoritative arcade counters remain unchanged; a dedicated one-time server migration is still outstanding.

Latest implementation commit on PR head: `b710f951d6afb4f1a9d3070a3480997b67f9598e` (subsequent workflow runs are queued/in progress). The current validation run for this exact head is `49508288638` (run #115); no conclusion yet. Previous run `49508020591` passed JavaScript syntax and SQL syntax checks, then proceeded into the Android debug build, but it targeted the prior code revision and is not final verification of the latest head.

All changes remain on the unmerged PR branch. No Production writes or APK publication.
