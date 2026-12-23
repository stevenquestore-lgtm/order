do $durak_v2_test$
declare
  v_user uuid:='00000000-0000-4000-8000-000000000092';
  v_email text:='hikari-durak-v2-'||gen_random_uuid()::text||'@example.invalid';
  v_start jsonb; v_result jsonb; v_state jsonb; v_sid uuid; v_snapshot jsonb;
begin
  insert into auth.users(id,aud,role,email,encrypted_password,created_at,updated_at,is_sso_user,is_anonymous)
    values(v_user,'authenticated','authenticated',v_email,'',clock_timestamp(),clock_timestamp(),false,false)
    on conflict(id) do nothing;
  insert into public.profiles(id,username) values(v_user,'durakv2test')
    on conflict(id) do update set username=excluded.username;
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);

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
