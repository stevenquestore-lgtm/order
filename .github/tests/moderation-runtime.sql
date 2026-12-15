\set ON_ERROR_STOP on

-- Apply the production moderation migration before this script.
INSERT INTO public.bc_admin_roles(user_id,role) VALUES
 ('00000000-0000-0000-0000-000000000001','owner'),
 ('00000000-0000-0000-0000-000000000002','admin'),
 ('00000000-0000-0000-0000-000000000003','moderator'),
 ('00000000-0000-0000-0000-000000000007','owner');

-- Verify function/table grants and internal helper isolation.
DO $$
BEGIN
  IF has_function_privilege('anon','public.bc_admin_list_players()','EXECUTE')
     OR has_function_privilege('anon','public.bc_admin_set_sanction(uuid,text,text,integer)','EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute an admin RPC';
  END IF;
  IF NOT has_function_privilege('authenticated','public.bc_admin_list_players()','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.bc_admin_set_sanction(uuid,text,text,integer)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute guarded admin RPCs';
  END IF;
  IF has_function_privilege('authenticated','public.bc_admin_require_owner()','EXECUTE')
     OR has_function_privilege('authenticated','public.bc_consume_chat_rate_limit(uuid)','EXECUTE')
     OR has_function_privilege('authenticated','public.bc_guard_chat_insert()','EXECUTE')
     OR has_function_privilege('authenticated','public.bc_guard_dm_insert()','EXECUTE')
     OR has_function_privilege('authenticated','public.bc_guard_report_insert()','EXECUTE')
     OR has_function_privilege('authenticated','public.bc_guard_user_backup_write()','EXECUTE')
     OR has_function_privilege('authenticated','public.bc_award_duel_rewards(uuid,uuid,uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated can execute an internal SECURITY DEFINER helper';
  END IF;
  IF has_function_privilege('anon','public.bc_my_active_sanction()','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.bc_my_active_sanction()','EXECUTE') THEN
    RAISE EXCEPTION 'active-sanction RPC grants are incorrect';
  END IF;
  IF has_function_privilege('authenticated','public.bc_add_xp(integer)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.bc_add_xp(integer)','EXECUTE') THEN
    RAISE EXCEPTION 'bc_add_xp is not restricted to service_role';
  END IF;
  IF has_table_privilege('authenticated','public.bc_admin_roles','SELECT')
     OR has_table_privilege('authenticated','public.bc_user_sanctions','SELECT')
     OR has_table_privilege('authenticated','public.bc_admin_audit','SELECT')
     OR has_table_privilege('authenticated','public.bc_chat_rate_limits','SELECT') THEN
    RAISE EXCEPTION 'authenticated can directly read internal moderation tables';
  END IF;
  IF NOT has_table_privilege('authenticated','public.user_backups','SELECT')
     OR has_table_privilege('authenticated','public.user_backups','INSERT')
     OR has_table_privilege('authenticated','public.user_backups','UPDATE')
     OR has_table_privilege('authenticated','public.user_backups','DELETE') THEN
    RAISE EXCEPTION 'cloud backup table grants are incorrect';
  END IF;
END $$;

-- A normal player has no moderation powers despite having EXECUTE on guarded RPCs.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
DO $$
BEGIN
  PERFORM * FROM public.bc_admin_list_players();
  RAISE EXCEPTION 'ordinary player listed admin players';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
DO $$
BEGIN
  PERFORM public.bc_admin_set_sanction(
    '00000000-0000-0000-0000-000000000005','account_lock','not allowed',1
  );
  RAISE EXCEPTION 'ordinary player created a sanction';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

-- Moderator can review reports, but cannot inspect private chat or administer accounts.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.bc_admin_list_players();
  IF n<>7 THEN RAISE EXCEPTION 'moderator player list returned % rows',n; END IF;
  SELECT count(*) INTO n FROM public.bc_admin_list_reports();
  IF n<>1 THEN RAISE EXCEPTION 'moderator report list returned % rows',n; END IF;
  IF NOT public.bc_admin_resolve_report(1) THEN RAISE EXCEPTION 'moderator could not resolve a report'; END IF;
END $$;
DO $$
BEGIN
  PERFORM * FROM public.bc_admin_list_chat();
  RAISE EXCEPTION 'moderator inspected private chat';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
DO $$
BEGIN
  PERFORM public.bc_admin_adjust_xp(
    '00000000-0000-0000-0000-000000000005',10,'add'
  );
  RAISE EXCEPTION 'moderator adjusted player XP';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

-- Admin can manage ordinary players, but cannot change roles or sanction another admin/owner.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
DO $$
DECLARE n integer; sanction_id uuid; xp bigint;
BEGIN
  SELECT count(*) INTO n FROM public.bc_admin_list_chat();
  IF n<>1 THEN RAISE EXCEPTION 'admin chat listing returned % rows',n; END IF;
  xp:=public.bc_admin_adjust_xp('00000000-0000-0000-0000-000000000005',17,'add');
  IF xp<>17 THEN RAISE EXCEPTION 'admin XP adjustment returned %',xp; END IF;
  sanction_id:=public.bc_admin_set_sanction(
    '00000000-0000-0000-0000-000000000005','chat_mute','test mute',1
  );
  PERFORM set_config('test.chat_mute_id',sanction_id::text,false);
END $$;
DO $$
BEGIN
  PERFORM public.bc_admin_set_role('00000000-0000-0000-0000-000000000004','moderator');
  RAISE EXCEPTION 'admin changed a role';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
DO $$
BEGIN
  PERFORM public.bc_admin_set_sanction(
    '00000000-0000-0000-0000-000000000001','account_lock','cannot sanction owner',1
  );
  RAISE EXCEPTION 'admin sanctioned an owner';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

-- Owner alone can change roles, notify users, and administer privileged accounts.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE n integer;
BEGIN
  IF NOT public.bc_admin_set_role('00000000-0000-0000-0000-000000000004','moderator') THEN
    RAISE EXCEPTION 'owner could not promote a player to moderator';
  END IF;
  n:=public.bc_admin_send_notification(
    '00000000-0000-0000-0000-000000000004','Test notice','Moderation runtime test','info'
  );
  IF n<>1 THEN RAISE EXCEPTION 'owner notification count was %',n; END IF;
END $$;
DO $$
BEGIN
  PERFORM public.bc_admin_set_role('00000000-0000-0000-0000-000000000001','admin');
  RAISE EXCEPTION 'owner changed own role';
EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%Нельзя менять собственную роль%' THEN RAISE; END IF;
END $$;
DO $$
BEGIN
  PERFORM public.bc_admin_set_role('00000000-0000-0000-0000-000000000007','admin');
  RAISE EXCEPTION 'owner changed another owner role';
EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%Роль владельца нельзя изменить%' THEN RAISE; END IF;
END $$;
RESET ROLE;

-- A chat mute blocks sending, while an account lock blocks chat, DMs and reports.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE sanction_id uuid;
BEGIN
  sanction_id:=public.bc_admin_set_sanction(
    '00000000-0000-0000-0000-000000000006','account_lock','test account lock',1
  );
  PERFORM set_config('test.account_lock_id',sanction_id::text,false);
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
DO $$
DECLARE n integer; actual_name text;
BEGIN
  INSERT INTO public.chat_messages(room_id,user_id,username,content)
  VALUES('general',auth.uid(),'forged-name','moderation test chat');
  SELECT username INTO actual_name FROM public.chat_messages
  WHERE content='moderation test chat';
  IF actual_name<>'PlayerFour' THEN RAISE EXCEPTION 'chat trigger did not replace forged username'; END IF;
  INSERT INTO public.user_reports(reporter_id,reported_id,reason)
  VALUES(auth.uid(),'00000000-0000-0000-0000-000000000005','runtime report');
END $$;
SELECT pg_sleep(1.25);
DO $$
BEGIN
  INSERT INTO public.direct_messages(sender_id,recipient_id,content)
  VALUES(auth.uid(),'00000000-0000-0000-0000-000000000005','runtime dm');
END $$;
DO $$
BEGIN
  INSERT INTO public.direct_messages(sender_id,recipient_id,content)
  VALUES(auth.uid(),'00000000-0000-0000-0000-000000000006','locked recipient dm');
  RAISE EXCEPTION 'DM to account-locked recipient was accepted';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
DO $$
BEGIN
  IF NOT public.bc_user_is_restricted('chat_mute') THEN
    RAISE EXCEPTION 'chat-mute sanction is not active';
  END IF;
  PERFORM * FROM public.bc_my_active_sanction();
  INSERT INTO public.chat_messages(room_id,user_id,username,content)
  VALUES('general',auth.uid(),'TargetFive','muted chat');
  RAISE EXCEPTION 'chat-mute account sent a message';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
DO $$
BEGIN
  IF NOT public.bc_user_is_restricted('account_lock') THEN
    RAISE EXCEPTION 'account-lock sanction is not active';
  END IF;
  INSERT INTO public.chat_messages(room_id,user_id,username,content)
  VALUES('general',auth.uid(),'LockedSix','locked chat');
  RAISE EXCEPTION 'account-locked user sent chat';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
DO $$
BEGIN
  INSERT INTO public.direct_messages(sender_id,recipient_id,content)
  VALUES(auth.uid(),'00000000-0000-0000-0000-000000000004','locked dm');
  RAISE EXCEPTION 'account-locked user sent a DM';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
DO $$
BEGIN
  INSERT INTO public.user_reports(reporter_id,reported_id,reason)
  VALUES(auth.uid(),'00000000-0000-0000-0000-000000000004','locked report');
  RAISE EXCEPTION 'account-locked user filed a report';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

-- Sanction revocation is auditable and restores the affected user's access.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
BEGIN
  IF NOT public.bc_admin_revoke_sanction(current_setting('test.chat_mute_id')::uuid) THEN
    RAISE EXCEPTION 'owner could not revoke a chat mute';
  END IF;
  IF NOT public.bc_admin_revoke_sanction(current_setting('test.account_lock_id')::uuid) THEN
    RAISE EXCEPTION 'owner could not revoke an account lock';
  END IF;
END $$;
RESET ROLE;

SELECT 'BLOODCHAOS account/chat/moderation runtime tests passed' AS result;
