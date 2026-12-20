-- BLOODCHAOS BCoin ledger response compatibility.
-- Intentionally no-op: the current mobile client still consumes state.ledger from bc_coin_action.
-- Do not remove the client ledger payload until every installed client has migrated to a replacement.
do $$
begin
  raise notice 'BCoin state.ledger response retained for client compatibility; no schema or function changes applied.';
end;
$$;
