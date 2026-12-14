-- BLOODCHAOS security update 1: stop clients from changing duel outcomes or minting XP.
-- Apply after the matching app build is ready. This is safe to re-run.

-- Clients may create and read rooms, but only trusted database functions may
-- transition room state or assign the winner.
drop policy if exists "duel participants can update room" on public.duel_rooms;
revoke update on table public.duel_rooms from public, anon, authenticated;

-- Host can cancel only their own empty waiting room. No client-supplied winner
-- or status is accepted by this operation.
create or replace function public.bc_cancel_duel(p_room_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_changed integer;
begin
  perform public.bc_require_active_account();
  if auth.uid() is null then
    raise exception 'Нужно войти в аккаунт.';
  end if;

  update public.duel_rooms
     set status = 'cancelled'
   where id = p_room_id
     and host_id = auth.uid()
     and status = 'waiting'
     and guest_id is null;

  get diagnostics v_changed = row_count;
  return v_changed = 1;
end;
$$;

revoke all on function public.bc_cancel_duel(uuid) from public, anon;
grant execute on function public.bc_cancel_duel(uuid) to authenticated;

-- The old client RPC accepted any XP amount (up to 100 per call) and was
-- callable repeatedly. XP writes will be reintroduced only through verified
-- server-side match/reward operations in the next update.
revoke all on function public.bc_add_xp(integer) from public, anon, authenticated;
grant execute on function public.bc_add_xp(integer) to service_role;
