-- Fix the two garage purchase branches that referenced an undeclared PL/pgSQL variable.
-- Keep the existing function body and replace only the request-id variable with its
-- declared RPC parameter. This preserves all balances, purchases and idempotency records.
do $fix$
declare
  v_definition text;
begin
  v_definition := pg_get_functiondef('public.bc_steel_action(text,jsonb,uuid)'::regprocedure);
  if position('v_request_id::text' in v_definition) = 0 then
    raise exception 'Expected stale Steel Arena request-id references were not found; refusing an ambiguous patch.';
  end if;
  v_definition := replace(v_definition, 'v_request_id::text', 'p_request_id::text');
  execute v_definition;
end
$fix$;

revoke all on function public.bc_steel_action(text,jsonb,uuid) from public, anon;
grant execute on function public.bc_steel_action(text,jsonb,uuid) to authenticated;
