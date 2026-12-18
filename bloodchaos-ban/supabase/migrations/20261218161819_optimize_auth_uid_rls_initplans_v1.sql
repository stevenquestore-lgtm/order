-- Wrap auth.uid() calls in scalar subqueries so Postgres can evaluate them once per statement.
-- Policy roles, permissive/restrictive mode, command scope, and predicates are otherwise unchanged.
do $$
declare p record;
begin
 for p in
  select schemaname,tablename,policyname,qual,with_check
  from pg_policies
  where schemaname='public'
   and tablename in ('chat_messages','direct_messages','duel_authority','duel_rooms','profiles','user_backups','user_blocks','user_reports','xp_ledger')
   and (coalesce(qual,'') like '%auth.uid()%' or coalesce(with_check,'') like '%auth.uid()%')
 loop
  execute format('alter policy %I on %I.%I%s%s',
   p.policyname,p.schemaname,p.tablename,
   case when p.qual is not null then format(' using (%s)',replace(p.qual,'auth.uid()','(select auth.uid())')) else '' end,
   case when p.with_check is not null then format(' with check (%s)',replace(p.with_check,'auth.uid()','(select auth.uid())')) else '' end
  );
 end loop;
end $$;
