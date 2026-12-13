-- BLOODCHAOS OWNER POWER TOOLS
-- Run after admin-owner-setup.sql and admin-center.sql.
-- All mutation RPCs require owner/admin server-side role.

create or replace function public.bc_admin_require_owner()
returns void language plpgsql stable security definer set search_path=''
as $$
begin
 if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin') then
  raise exception 'Недостаточно прав: требуется owner/admin.';
 end if;
end; $$;
revoke all on function public.bc_admin_require_owner() from public,anon,authenticated;

create or replace function public.bc_admin_list_chat()
returns table(id bigint,room_id text,username text,content text,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $$
begin
 perform public.bc_admin_require_owner();
 return query select m.id,m.room_id,m.username,m.content,m.created_at
 from public.chat_messages m order by m.created_at desc limit 100;
end; $$;
revoke all on function public.bc_admin_list_chat() from public,anon;
grant execute on function public.bc_admin_list_chat() to authenticated;

create or replace function public.bc_admin_list_direct_messages()
returns table(id bigint,sender_username text,recipient_username text,content text,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $$
begin
 perform public.bc_admin_require_owner();
 return query select d.id,coalesce(s.username,'Удалённый игрок'),coalesce(r.username,'Удалённый игрок'),d.content,d.created_at
 from public.direct_messages d
 left join public.profiles s on s.id=d.sender_id
 left join public.profiles r on r.id=d.recipient_id
 order by d.created_at desc limit 100;
end; $$;
revoke all on function public.bc_admin_list_direct_messages() from public,anon;
grant execute on function public.bc_admin_list_direct_messages() to authenticated;

create or replace function public.bc_admin_delete_chat_message(p_message_id bigint)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 perform public.bc_admin_require_owner();
 delete from public.chat_messages where id=p_message_id;
 return found;
end; $$;
revoke all on function public.bc_admin_delete_chat_message(bigint) from public,anon;
grant execute on function public.bc_admin_delete_chat_message(bigint) to authenticated;

create or replace function public.bc_admin_delete_direct_message(p_message_id bigint)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 perform public.bc_admin_require_owner();
 delete from public.direct_messages where id=p_message_id;
 return found;
end; $$;
revoke all on function public.bc_admin_delete_direct_message(bigint) from public,anon;
grant execute on function public.bc_admin_delete_direct_message(bigint) to authenticated;

create or replace function public.bc_admin_clear_chat()
returns bigint language plpgsql security definer set search_path=''
as $$
declare n bigint;
begin
 perform public.bc_admin_require_owner();
 delete from public.chat_messages;
 get diagnostics n = row_count;
 return n;
end; $$;
revoke all on function public.bc_admin_clear_chat() from public,anon;
grant execute on function public.bc_admin_clear_chat() to authenticated;

create or replace function public.bc_admin_clear_direct_messages()
returns bigint language plpgsql security definer set search_path=''
as $$
declare n bigint;
begin
 perform public.bc_admin_require_owner();
 delete from public.direct_messages;
 get diagnostics n = row_count;
 return n;
end; $$;
revoke all on function public.bc_admin_clear_direct_messages() from public,anon;
grant execute on function public.bc_admin_clear_direct_messages() to authenticated;

create or replace function public.bc_admin_adjust_xp(p_user_id uuid,p_amount bigint,p_mode text)
returns bigint language plpgsql security definer set search_path=''
as $$
declare result_xp bigint;
begin
 perform public.bc_admin_require_owner();
 if p_amount < 0 then raise exception 'Количество должно быть неотрицательным.'; end if;
 if p_mode not in ('add','subtract','set') then raise exception 'Неизвестный режим.'; end if;
 update public.profiles
 set xp = case
  when p_mode='add' then xp + p_amount
  when p_mode='subtract' then greatest(0,xp-p_amount)
  else p_amount
 end
 where id=p_user_id
 returning xp into result_xp;
 if not found then raise exception 'Игрок не найден.'; end if;
 return result_xp;
end; $$;
revoke all on function public.bc_admin_adjust_xp(uuid,bigint,text) from public,anon;
grant execute on function public.bc_admin_adjust_xp(uuid,bigint,text) to authenticated;
