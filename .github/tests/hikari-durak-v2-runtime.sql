do $durak_v2_test$
declare
  v_user uuid:=gen_random_uuid();
  v_email text:='hikari-durak-v2-'||gen_random_uuid()::text||'@example.invalid';
  v_start jsonb; v_result jsonb; v_state jsonb; v_sid uuid; v_snapshot jsonb; v_failed boolean:=false;
begin
  insert into auth.users(id,aud,role,email,encrypted_password,created_at,updated_at,is_sso_user,is_anonymous)
    values(v_user,'authenticated','authenticated',v_email,'',clock_timestamp(),clock_timestamp(),false,false)
    on conflict(id) do nothing;
  insert into public.profiles(id,username) values(v_user,'durakv2test')
    on conflict(id) do update set username=excluded.username;
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('bc.test.durak_user',v_user::text,false);

  -- Hikari must beat the opening card and then beat a legal throw-in.
  v_start:=public.bc_hikari_durak_action('start',jsonb_build_object('mode','podkidnoy'),gen_random_uuid());
  v_sid:=(v_start->>'session_id')::uuid;
  v_state:=jsonb_build_object('engine_version','2','mode','podkidnoy','deck','[]'::jsonb,
    'player_hand','[0,18,2,3,4,5,6]'::jsonb,'ai_hand','[1,19,10,11,12,13]'::jsonb,
    'trump_suit',3,'trump_hidden',false,'phase','player_attack','table','[]'::jsonb,
    'defender_limit',0,'player_limit',0,'winner',null,'event','none','message','');
  update public.bc_hikari_durak_sessions set state=v_state,started_at=clock_timestamp()-interval '3 minutes' where id=v_sid;
  v_result:=public.bc_hikari_durak_action('attack',jsonb_build_object('session_id',v_sid,'card',0),gen_random_uuid());
  if v_result->'game'->'table'->0->>'defense'<>'1' then raise exception 'Hikari failed to beat the opening card'; end if;
  if v_result->'game'->>'phase'<>'player_attack' then raise exception 'Player should be able to throw in after Hikari defends'; end if;
  v_result:=public.bc_hikari_durak_action('attack',jsonb_build_object('session_id',v_sid,'card',18),gen_random_uuid());
  if jsonb_array_length(v_result->'game'->'table')<>2 or v_result->'game'->'table'->1->>'defense'<>'19' then
    raise exception 'Hikari failed to beat the throw-in';
  end if;
  update public.bc_hikari_durak_sessions set status='abandoned' where id=v_sid;

  -- If Hikari cannot beat, she takes the complete table and player keeps initiative.
  v_start:=public.bc_hikari_durak_action('start',jsonb_build_object('mode','podkidnoy'),gen_random_uuid());
  v_sid:=(v_start->>'session_id')::uuid;
  v_state:=jsonb_build_object('engine_version','2','mode','podkidnoy','deck','[]'::jsonb,
    'player_hand','[0,2,3,4,5,6]'::jsonb,'ai_hand','[9,10,11,18,19,20]'::jsonb,
    'trump_suit',3,'trump_hidden',false,'phase','player_attack','table','[]'::jsonb,
    'defender_limit',0,'player_limit',0,'winner',null,'event','none','message','');
  update public.bc_hikari_durak_sessions set state=v_state where id=v_sid;
  v_result:=public.bc_hikari_durak_action('attack',jsonb_build_object('session_id',v_sid,'card',0),gen_random_uuid());
  if v_result->'game'->>'phase'<>'player_attack' or jsonb_array_length(v_result->'game'->'table')<>0 then
    raise exception 'Hikari should pick up the table and return the attack to the player';
  end if;
  if not exists(select 1 from jsonb_array_elements_text((select state->'ai_hand' from public.bc_hikari_durak_sessions where id=v_sid)) c where c::integer=0) then
    raise exception 'Picked-up card was not added to Hikari hand';
  end if;
  update public.bc_hikari_durak_sessions set status='abandoned' where id=v_sid;

  -- AI transfer in perevodnoy.
  v_start:=public.bc_hikari_durak_action('start',jsonb_build_object('mode','perevodnoy'),gen_random_uuid());
  v_sid:=(v_start->>'session_id')::uuid;
  v_state:=jsonb_build_object('engine_version','2','mode','perevodnoy','deck','[]'::jsonb,
    'player_hand','[0,2,3,4,5,6]'::jsonb,'ai_hand','[9,10,11,18,19,20]'::jsonb,
    'trump_suit',3,'trump_hidden',false,'phase','player_attack','table','[]'::jsonb,
    'defender_limit',0,'player_limit',0,'winner',null,'event','none','message','');
  update public.bc_hikari_durak_sessions set state=v_state where id=v_sid;
  v_result:=public.bc_hikari_durak_action('attack',jsonb_build_object('session_id',v_sid,'card',0),gen_random_uuid());
  if v_result->'game'->>'phase'<>'player_defend' or v_result->'game'->>'event'<>'hikari_transfer' then
    raise exception 'Hikari did not transfer in perevodnoy mode';
  end if;
  update public.bc_hikari_durak_sessions set status='abandoned' where id=v_sid;

  -- Hikari must not transfer if the player (the next defender) cannot cover every transferred attack.
  v_start:=public.bc_hikari_durak_action('start',jsonb_build_object('mode','perevodnoy'),gen_random_uuid());
  v_sid:=(v_start->>'session_id')::uuid;
  v_state:=jsonb_build_object('engine_version','2','mode','perevodnoy','deck','[]'::jsonb,
    'player_hand','[0,2]'::jsonb,'ai_hand','[9,10]'::jsonb,
    'trump_suit',3,'trump_hidden',false,'phase','player_attack','table','[]'::jsonb,
    'defender_limit',0,'player_limit',0,'winner',null,'event','none','message','');
  update public.bc_hikari_durak_sessions set state=v_state where id=v_sid;
  v_result:=public.bc_hikari_durak_action('attack',jsonb_build_object('session_id',v_sid,'card',0),gen_random_uuid());
  if v_result->'game'->>'event'<>'hikari_pickup' or v_result->'game'->>'phase'<>'player_attack'
     or jsonb_array_length(v_result->'game'->'table')<>0 then
    raise exception 'Hikari transferred an attack without enough cards to defend the new table';
  end if;
  update public.bc_hikari_durak_sessions set status='abandoned' where id=v_sid;

  -- Player cannot transfer if Hikari (the next defender) has too few cards to cover the new table.
  v_start:=public.bc_hikari_durak_action('start',jsonb_build_object('mode','perevodnoy'),gen_random_uuid());
  v_sid:=(v_start->>'session_id')::uuid;
  v_state:=jsonb_build_object('engine_version','2','mode','perevodnoy','deck','[]'::jsonb,
    'player_hand','[9,2,3,4]'::jsonb,'ai_hand','[1]'::jsonb,
    'trump_suit',3,'trump_hidden',false,'phase','player_defend',
    'table',jsonb_build_array(jsonb_build_object('attack',0,'defense',null)),
    'defender_limit',0,'player_limit',0,'winner',null,'event','none','message','');
  update public.bc_hikari_durak_sessions set state=v_state where id=v_sid;
  v_snapshot:=public.bc_hikari_durak_action_snapshot(v_state);
  if coalesce((v_snapshot->>'canTransfer')::boolean,true)
     or jsonb_array_length(v_snapshot->'legalTransferCards')<>0 then
    raise exception 'Client was offered a transfer that the next defender cannot cover';
  end if;
  v_failed:=false;
  begin
    perform public.bc_hikari_durak_action('transfer',jsonb_build_object('session_id',v_sid,'card',9),gen_random_uuid());
  exception when others then v_failed:=true;
  end;
  if not v_failed then raise exception 'Server accepted an impossible transfer'; end if;
  update public.bc_hikari_durak_sessions set status='abandoned' where id=v_sid;

  -- Player transfer: Hikari must beat both cards and return initiative.
  v_start:=public.bc_hikari_durak_action('start',jsonb_build_object('mode','perevodnoy'),gen_random_uuid());
  v_sid:=(v_start->>'session_id')::uuid;
  v_state:=jsonb_build_object('engine_version','2','mode','perevodnoy','deck','[]'::jsonb,
    'player_hand','[9,2,3,4,5]'::jsonb,'ai_hand','[1,10,19,20,21,22]'::jsonb,
    'trump_suit',3,'trump_hidden',false,'phase','player_defend',
    'table',jsonb_build_array(jsonb_build_object('attack',0,'defense',null)),
    'defender_limit',0,'player_limit',0,'winner',null,'event','none','message','');
  update public.bc_hikari_durak_sessions set state=v_state where id=v_sid;
  v_result:=public.bc_hikari_durak_action('transfer',jsonb_build_object('session_id',v_sid,'card',9),gen_random_uuid());
  if v_result->'game'->>'phase'<>'player_attack' or jsonb_array_length(v_result->'game'->'table')<>2 then
    raise exception 'Player transfer was not resolved as a two-card attack';
  end if;
  if v_result->'game'->'table'->0->>'defense'<>'1' or v_result->'game'->'table'->1->>'defense'<>'10' then
    raise exception 'Hikari did not beat both cards after transfer';
  end if;
  update public.bc_hikari_durak_sessions set status='abandoned' where id=v_sid;

  -- Hikari throws in a matching rank after the player defends.
  v_start:=public.bc_hikari_durak_action('start',jsonb_build_object('mode','podkidnoy'),gen_random_uuid());
  v_sid:=(v_start->>'session_id')::uuid;
  v_state:=jsonb_build_object('engine_version','2','mode','podkidnoy','deck','[]'::jsonb,
    'player_hand','[1,2,3,4,5,6]'::jsonb,'ai_hand','[9,10,11,18,19,20]'::jsonb,
    'trump_suit',3,'trump_hidden',false,'phase','player_defend',
    'table',jsonb_build_array(jsonb_build_object('attack',0,'defense',null)),
    'defender_limit',0,'player_limit',6,'winner',null,'event','none','message','');
  update public.bc_hikari_durak_sessions set state=v_state where id=v_sid;
  v_result:=public.bc_hikari_durak_action('defend',jsonb_build_object('session_id',v_sid,'card',1),gen_random_uuid());
  if v_result->'game'->>'event'<>'hikari_throwin' or jsonb_array_length(v_result->'game'->'table')<>2
     or v_result->'game'->'table'->1->>'attack'<>'9' then
    raise exception 'Hikari failed to throw in after defense';
  end if;
  update public.bc_hikari_durak_sessions set status='abandoned' where id=v_sid;

  -- Hidden trump remains secret while server still returns exact legal cover cards.
  v_state:=jsonb_build_object('engine_version','2','mode','potainoy','deck','[]'::jsonb,
    'player_hand','[27,2,3,4,5,6]'::jsonb,'ai_hand','[0,1,2,3,4,5]'::jsonb,
    'trump_suit',3,'trump_hidden',true,'phase','player_defend',
    'table',jsonb_build_array(jsonb_build_object('attack',0,'defense',null)),
    'defender_limit',0,'player_limit',6,'winner',null,'event','none','message','');
  v_snapshot:=public.bc_hikari_durak_action_snapshot(v_state);
  if v_snapshot->>'trumpSuit' is not null or v_snapshot->>'trumpHidden'<>'true' then
    raise exception 'Potainoy mode leaked the hidden trump suit';
  end if;
  if not exists(select 1 from jsonb_array_elements_text(v_snapshot->'legalDefenseCards') c where c::integer=27) then
    raise exception 'Hidden-trump legal card was not available to the player';
  end if;
end
$durak_v2_test$;


do $durak_v2_full_match_test$
declare
  v_user uuid:=nullif(current_setting('bc.test.durak_user',true),'')::uuid;
  v_mode text;
  v_start jsonb;
  v_result jsonb;
  v_game jsonb;
  v_sid uuid;
  v_action text;
  v_card integer;
  v_steps integer;
  v_winner text;
begin
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  foreach v_mode in array array['podkidnoy','perevodnoy','potainoy'] loop
    v_start:=public.bc_hikari_durak_action('start',jsonb_build_object('mode',v_mode),gen_random_uuid());
    v_sid:=(v_start->>'session_id')::uuid;
    update public.bc_hikari_durak_sessions set started_at=clock_timestamp()-interval '3 minutes' where id=v_sid;
    v_game:=v_start->'game';
    v_winner:=null;
    for v_steps in 1..400 loop
      exit when v_winner is not null;
      if v_game->>'phase'='player_attack' then
        if jsonb_array_length(coalesce(v_game->'table','[]'::jsonb))=0 then
          v_action:='attack';
          select value::integer into v_card from jsonb_array_elements_text(v_game->'legalAttackCards') limit 1;
          if v_card is null then raise exception 'No legal opening attack card in mode %',v_mode; end if;
          v_result:=public.bc_hikari_durak_action(v_action,jsonb_build_object('session_id',v_sid,'card',v_card),gen_random_uuid());
        elsif jsonb_array_length(coalesce(v_game->'legalAttackCards','[]'::jsonb))>0 and random()<0.25 then
          v_action:='attack';
          select value::integer into v_card from jsonb_array_elements_text(v_game->'legalAttackCards') limit 1;
          v_result:=public.bc_hikari_durak_action(v_action,jsonb_build_object('session_id',v_sid,'card',v_card),gen_random_uuid());
        else
          v_result:=public.bc_hikari_durak_action('finish_attack',jsonb_build_object('session_id',v_sid),gen_random_uuid());
        end if;
      elsif v_game->>'phase'='player_defend' then
        if coalesce((v_game->>'canFinishDefense')::boolean,false) then
          v_result:=public.bc_hikari_durak_action('finish_defense',jsonb_build_object('session_id',v_sid),gen_random_uuid());
        elsif jsonb_array_length(coalesce(v_game->'legalDefenseCards','[]'::jsonb))>0 then
          select value::integer into v_card from jsonb_array_elements_text(v_game->'legalDefenseCards') limit 1;
          v_result:=public.bc_hikari_durak_action('defend',jsonb_build_object('session_id',v_sid,'card',v_card),gen_random_uuid());
        elsif coalesce((v_game->>'canTransfer')::boolean,false) then
          select value::integer into v_card from jsonb_array_elements_text(v_game->'legalTransferCards') limit 1;
          v_result:=public.bc_hikari_durak_action('transfer',jsonb_build_object('session_id',v_sid,'card',v_card),gen_random_uuid());
        else
          v_result:=public.bc_hikari_durak_action('pickup',jsonb_build_object('session_id',v_sid),gen_random_uuid());
        end if;
      else
        raise exception 'Unexpected phase % in mode %',v_game->>'phase',v_mode;
      end if;
      v_game:=v_result->'game';
      v_winner:=v_result->>'winner';
    end loop;
    if v_winner is null then raise exception 'Full match did not finish in 400 actions for mode %',v_mode; end if;
    if not exists(select 1 from public.bc_hikari_durak_sessions where id=v_sid and status='completed') then
      raise exception 'Completed match not persisted for mode %',v_mode;
    end if;
    if coalesce((select reward_bc from public.bc_hikari_durak_sessions where id=v_sid),0)>400 then
      raise exception 'Reward exceeds the configured win reward in mode %',v_mode;
    end if;
  end loop;
end
$durak_v2_full_match_test$;


do $durak_v2_reward_test$
declare
  v_user uuid:=gen_random_uuid();
  v_email text:='hikari-durak-reward-'||gen_random_uuid()::text||'@example.invalid';
  v_start jsonb; v_result jsonb; v_state jsonb; v_sid uuid;
  v_expected integer; v_index integer:=0;
  v_rewards integer[]:=array[300,350,400,0];
begin
  insert into auth.users(id,aud,role,email,encrypted_password,created_at,updated_at,is_sso_user,is_anonymous)
    values(v_user,'authenticated','authenticated',v_email,'',clock_timestamp(),clock_timestamp(),false,false);
  insert into public.profiles(id,username) values(v_user,'durakrewardtest') on conflict(id) do update set username=excluded.username;
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  foreach v_expected in array v_rewards loop
    v_index:=v_index+1;
    v_start:=public.bc_hikari_durak_action('start',jsonb_build_object('mode','podkidnoy'),gen_random_uuid());
    v_sid:=(v_start->>'session_id')::uuid;
    v_state:=jsonb_build_object('engine_version','2','mode','podkidnoy','deck','[]'::jsonb,
      'player_hand','[0]'::jsonb,'ai_hand','[1]'::jsonb,'trump_suit',3,'trump_hidden',false,
      'phase','player_attack','table','[]'::jsonb,'defender_limit',0,'player_limit',0,
      'winner',null,'event','none','message','');
    update public.bc_hikari_durak_sessions set state=v_state,turn_count=7,
      started_at=clock_timestamp()-interval '3 minutes' where id=v_sid;
    v_result:=public.bc_hikari_durak_action('attack',jsonb_build_object('session_id',v_sid,'card',0),gen_random_uuid());
    if v_result->'game'->'table'->0->>'defense'<>'1' then raise exception 'Reward fixture attack was not defended'; end if;
    v_result:=public.bc_hikari_durak_action('finish_attack',jsonb_build_object('session_id',v_sid),gen_random_uuid());
    if v_result->>'winner'<>'player' then raise exception 'Reward fixture did not finish as a player win'; end if;
    if (v_result->>'reward_bc')::integer<>v_expected then
      raise exception 'Daily reward % expected %, received %',v_index,v_expected,v_result->>'reward_bc';
    end if;
  end loop;
  if (select balance from public.bc_coin_accounts where user_id=v_user)<>1050 then
    raise exception 'Three daily wins must add exactly 1050 BC';
  end if;
  if (select count(*) from public.bc_coin_ledger where user_id=v_user and source='hikari_durak')<>3 then
    raise exception 'Expected exactly three idempotent Hikari Durak ledger entries';
  end if;
  if (select wins from public.bc_hikari_durak_daily where user_id=v_user and reward_date=current_date)<>3 then
    raise exception 'Daily Hikari Durak win cap was not enforced';
  end if;
end
$durak_v2_reward_test$;


do $durak_v2_legacy_compatibility$
declare
  v_user uuid:=gen_random_uuid();
  v_email text:='hikari-durak-legacy-'||gen_random_uuid()::text||'@example.invalid';
  v_legacy jsonb; v_loaded jsonb; v_new jsonb; v_legacy_id uuid; v_new_id uuid;
begin
  insert into auth.users(id,aud,role,email,encrypted_password,created_at,updated_at,is_sso_user,is_anonymous)
    values(v_user,'authenticated','authenticated',v_email,'',clock_timestamp(),clock_timestamp(),false,false);
  insert into public.profiles(id,username) values(v_user,'duraklegacytest')
    on conflict(id) do update set username=excluded.username;
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);

  -- Old APK protocol: start has no mode and must continue using the legacy action contract.
  v_legacy:=public.bc_hikari_durak_action('start','{}'::jsonb,gen_random_uuid());
  v_legacy_id:=(v_legacy->>'session_id')::uuid;
  if (select state ? 'engine_version' from public.bc_hikari_durak_sessions where id=v_legacy_id) then
    raise exception 'Legacy APK start was incorrectly routed to the v2 engine';
  end if;
  v_loaded:=public.bc_hikari_durak_action('load',jsonb_build_object('session_id',v_legacy_id),null);
  if v_loaded->>'status'<>'active' then raise exception 'Legacy APK cannot resume its active game'; end if;

  -- New APK detects the old save, starts a v2 game, and cleanly retires only that old match.
  v_loaded:=public.bc_hikari_durak_action('load',jsonb_build_object('session_id',v_legacy_id,'client_version',2),null);
  if v_loaded->>'status'<>'legacy' then raise exception 'New APK did not receive the legacy-save upgrade signal'; end if;
  v_new:=public.bc_hikari_durak_action('start',jsonb_build_object('mode','podkidnoy'),gen_random_uuid());
  v_new_id:=(v_new->>'session_id')::uuid;
  if (select status from public.bc_hikari_durak_sessions where id=v_legacy_id)<>'abandoned' then
    raise exception 'Legacy session was not cleanly retired when starting the new rules engine';
  end if;
  if (select state->>'engine_version' from public.bc_hikari_durak_sessions where id=v_new_id)<>'2' then
    raise exception 'New APK did not start the v2 rules engine';
  end if;
  v_loaded:=public.bc_hikari_durak_action('start',jsonb_build_object('mode','perevodnoy'),gen_random_uuid());
  if (v_loaded->>'session_id')::uuid<>v_new_id then
    raise exception 'Active v2 session was not recovered when a new start request arrived';
  end if;
end
$durak_v2_legacy_compatibility$;
