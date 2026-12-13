-- BLOODCHAOS ADMIN CENTER RPCs
-- Run after admin-owner-setup.sql. Uses server-side role checks.
alter table public.user_reports
  add column if not exists status text not null default 'open'
  check (status in ('open','resolved'));

create or replace function public.bc_admin_list_players()
returns table(user_id uuid, username text, xp bigint, created_at timestamptz, role text)
language plpgsql
security definer
set search_path = ''
as $$
begin
 if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then
   raise exception 'Недостаточно прав.';
 end if;
 return query
 select p.id,p.username,p.xp,p.created_at,coalesce(r.role,'player')
 from public.profiles p
 left join public.bc_admin_roles r on r.user_id=p.id
 order by p.created_at desc
 limit 300;
end;
$$;
revoke all on function public.bc_admin_list_players() from public, anon;
grant execute on function public.bc_admin_list_players() to authenticated;

create or replace function public.bc_admin_list_reports()
returns table(id bigint, reporter_username text, reported_username text, reason text, created_at timestamptz, status text)
language plpgsql
security definer
set search_path = ''
as $$
begin
 if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then
   raise exception 'Недостаточно прав.';
 end if;
 return query
 select ur.id,coalesce(a.username,'Удалённый игрок'),coalesce(b.username,'Удалённый игрок'),ur.reason,ur.created_at,ur.status
 from public.user_reports ur
 left join public.profiles a on a.id=ur.reporter_id
 left join public.profiles b on b.id=ur.reported_id
 order by (ur.status='open') desc,ur.created_at desc
 limit 300;
end;
$$;
revoke all on function public.bc_admin_list_reports() from public, anon;
grant execute on function public.bc_admin_list_reports() to authenticated;

create or replace function public.bc_admin_resolve_report(p_report_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
 if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then
   raise exception 'Недостаточно прав.';
 end if;
 update public.user_reports set status='resolved' where id=p_report_id;
 return found;
end;
$$;
revoke all on function public.bc_admin_resolve_report(bigint) from public, anon;
grant execute on function public.bc_admin_resolve_report(bigint) to authenticated;
