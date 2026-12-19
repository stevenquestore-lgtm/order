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
