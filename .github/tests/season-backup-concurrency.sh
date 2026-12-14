#!/usr/bin/env bash
set -euo pipefail

: "${PGPASSWORD:=postgres}"
export PGPASSWORD

DB_ARGS=(-h localhost -U postgres -d bloodchaos_test -v ON_ERROR_STOP=1)
USER_ID="00000000-0000-0000-0000-000000000003"

# Both transactions pause before calling the merge RPC, then race to update
# different keys for the same account. The profile/backup row locks must
# serialize them without losing either device's delta.
(
  psql "${DB_ARGS[@]}" <<SQL
BEGIN;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','${USER_ID}',false);
SELECT pg_sleep(0.2);
SELECT public.bc_merge_user_backup('{"parallel_device_a":"A"}'::jsonb,'{}'::text[]);
COMMIT;
SQL
) &
pid_a=$!

(
  psql "${DB_ARGS[@]}" <<SQL
BEGIN;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','${USER_ID}',false);
SELECT pg_sleep(0.2);
SELECT public.bc_merge_user_backup('{"parallel_device_b":"B"}'::jsonb,'{}'::text[]);
COMMIT;
SQL
) &
pid_b=$!

wait "$pid_a"
wait "$pid_b"

result=$(psql "${DB_ARGS[@]}" -At -c "
  SELECT set_config('request.jwt.claim.sub','${USER_ID}',false);
  SELECT
    (public.bc_merge_user_backup('{}'::jsonb,'{}'::text[])->'payload' ? 'parallel_device_a')
    AND
    (public.bc_merge_user_backup('{}'::jsonb,'{}'::text[])->'payload' ? 'parallel_device_b');
" | tail -n 1)
if [[ "$result" != "t" ]]; then
  echo "Concurrent cloud backup merges lost an update: $result" >&2
  exit 1
fi

echo "BLOODCHAOS concurrent cloud-backup merge test passed"
