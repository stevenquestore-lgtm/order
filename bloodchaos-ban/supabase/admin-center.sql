-- BLOODCHAOS ADMIN CENTER RPCs
-- Run after admin-owner-setup.sql. Uses server-side role checks.
alter table public.user_reports add column if not exists status text not null default 'new';
do $social$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid='public.user_reports'::regclass and contype='c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.user_reports drop constraint %I',c.conname);
  end loop;
end;
$social$;
update public.user_reports
set status=case when status in ('closed','resolved') then 'closed'
                when status='reviewed' then 'reviewed' else 'new' end;
alter table public.user_reports alter column status set default 'new';
alter table public.user_reports add constraint user_reports_status_allowed_check
check(status in ('new','reviewed','closed'));

create or replace function public.bc_admin_list_players()
returns table(user_id uuid, username text, xp bigint, created_at timestamptz, role text)
language plpgsql
security definer
set search_path = ''
as $$
begin
 perform public.bc_assert_account_active();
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
 perform public.bc_assert_account_active();
 if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then
   raise exception 'Недостаточно прав.';
 end if;
 return query
 select ur.id,coalesce(a.username,'Удалённый игрок'),coalesce(b.username,'Удалённый игрок'),ur.reason,ur.created_at,ur.status
 from public.user_reports ur
 left join public.profiles a on a.id=ur.reporter_id
 left join public.profiles b on b.id=ur.reported_id
 order by (ur.status<>'closed') desc,ur.created_at desc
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
 perform public.bc_assert_account_active();
 if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then
   raise exception 'Недостаточно прав.';
 end if;
 update public.user_reports set status='closed' where id=p_report_id and status<>'closed';
 if found then perform public.bc_admin_audit_event('resolve_report',p_report_id::text,'{}'::jsonb); end if;
 return found;
end;
$$;
revoke all on function public.bc_admin_resolve_report(bigint) from public, anon;
grant execute on function public.bc_admin_resolve_report(bigint) to authenticated;
