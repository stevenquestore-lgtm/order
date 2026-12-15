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
