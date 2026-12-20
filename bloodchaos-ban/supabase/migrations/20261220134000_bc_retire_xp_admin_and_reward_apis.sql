-- BLOODCHAOS BC ECONOMY 2.0
-- Disable legacy XP award/admin endpoints and provide an XP-free admin player listing.

CREATE OR REPLACE FUNCTION public.bc_add_xp(p_amount integer)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  raise exception 'XP progression has been retired. Use BCoin rewards and Commander rating.';
end;
$function$;

CREATE OR REPLACE FUNCTION public.bc_admin_adjust_xp(p_user_id uuid, p_amount bigint, p_mode text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.bc_admin_require_owner();
  raise exception 'XP administration has been retired. BCoin is the only game currency.';
end;
$function$;

CREATE OR REPLACE FUNCTION public.bc_season_unlock_rewards(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Historical Blood Pass rewards remain in their archive; no new XP unlocks.
  return;
end;
$function$;

CREATE OR REPLACE FUNCTION public.bc_admin_list_players_v2()
 RETURNS TABLE(user_id uuid, username text, created_at timestamp with time zone, role text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.bc_user_is_restricted('account_lock')
     or coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then
    raise exception 'Недостаточно прав.' using errcode='42501';
  end if;
  return query
    select p.id,p.username,p.created_at,coalesce(r.role,'player')
    from public.profiles p
    left join public.bc_admin_roles r on r.user_id=p.id
    order by p.created_at desc limit 300;
end;
$function$;

revoke execute on function public.bc_add_xp(integer) from public, anon, authenticated;
revoke execute on function public.bc_admin_adjust_xp(uuid,bigint,text) from public, anon, authenticated;
revoke execute on function public.bc_admin_list_players() from public, anon, authenticated;
revoke execute on function public.bc_season_unlock_rewards(uuid) from public, anon, authenticated;
revoke all on function public.bc_admin_list_players_v2() from public, anon;
grant execute on function public.bc_admin_list_players_v2() to authenticated;
