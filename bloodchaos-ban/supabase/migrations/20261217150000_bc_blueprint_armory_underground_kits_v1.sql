
alter table public.bc_command_center_state add column if not exists blueprint_inventory jsonb not null default '[]'::jsonb, add column if not exists unlocked_kits jsonb not null default '{}'::jsonb, add column if not exists equipped_kit text;

create or replace function public.bc_armory_action(p_action text default 'load', p_kit_id text default null)
returns jsonb language plpgsql security definer set search_path=''
as $f$
declare
 u uuid:=auth.uid(); a text:=lower(coalesce(p_action,'load')); k text:=lower(coalesce(p_kit_id,'')); s public.bc_command_center_state%rowtype;
 catalog jsonb:=jsonb_build_array(
 jsonb_build_object('id','bp01','operationId','op01','name','ПЕРЕХВАТЧИК СИГНАЛА','rarity','common','rarityLabel','ОБЫЧНЫЙ','description','Схема компактного анализатора частот.'),
 jsonb_build_object('id','bp02','operationId','op02','name','ПОЛИГОННЫЙ ПРИЦЕЛ','rarity','rare','rarityLabel','РЕДКИЙ','description','Оптический модуль для точного наведения.'),
 jsonb_build_object('id','bp03','operationId','op03','name','ШИФРОВАЛЬНЫЙ КЛЮЧ','rarity','epic','rarityLabel','ЭПИЧЕСКИЙ','description','Ключ к закрытым разведывательным протоколам.'),
 jsonb_build_object('id','bp04','operationId','op04','name','УСИЛЕННЫЙ ЗАТВОР','rarity','common','rarityLabel','ОБЫЧНЫЙ','description','Чертёж усиленного оружейного механизма.'),
 jsonb_build_object('id','bp05','operationId','op05','name','БАЛЛИСТИЧЕСКИЙ КОМПЕНСАТОР','rarity','rare','rarityLabel','РЕДКИЙ','description','Стабилизатор тяжёлых боевых модулей.'),
 jsonb_build_object('id','bp06','operationId','op06','name','ТАКТИЧЕСКИЙ ЭНЕРГОБЛОК','rarity','epic','rarityLabel','ЭПИЧЕСКИЙ','description','Энергоузел штурмового комплекта.'),
 jsonb_build_object('id','bp07','operationId','op07','name','БРОНЕПАНЕЛЬ СТРАЖА','rarity','rare','rarityLabel','РЕДКИЙ','description','Сегмент композитной защиты босса-стража.'),
 jsonb_build_object('id','bp08','operationId','op08','name','ЯДРО АВТОНОМНОСТИ','rarity','epic','rarityLabel','ЭПИЧЕСКИЙ','description','Схема автономного питания экипировки.'),
 jsonb_build_object('id','bp09','operationId','op09','name','ПЕЧАТЬ БУНКЕРА','rarity','legendary','rarityLabel','ЛЕГЕНДАРНЫЙ','description','Редчайшая печать из глубинного хранилища.'),
 jsonb_build_object('id','bp10','operationId','op10','name','ПРОТОКОЛ BLOOD','rarity','mythic','rarityLabel','МИФИЧЕСКИЙ','description','Финальный чертёж проекта BLOODCHAOS.'));
begin
 if u is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 perform 1 from public.profiles p where p.id=u for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(u) on conflict(user_id) do nothing;
 select * into s from public.bc_command_center_state where user_id=u for update;
 if a='equip' then
  if k not in ('recon_kit','assault_kit','warden_kit') then raise exception 'Неизвестный комплект.'; end if;
  if coalesce(s.unlocked_kits,'{}'::jsonb)->>k is distinct from 'true' then raise exception 'Сначала собери все чертежи комплекта.'; end if;
  update public.bc_command_center_state set equipped_kit=k,updated_at=clock_timestamp() where user_id=u returning * into s;
 elsif a='unequip' then
  update public.bc_command_center_state set equipped_kit=null,updated_at=clock_timestamp() where user_id=u returning * into s;
 elsif a<>'load' then raise exception 'Неизвестное действие архива.'; end if;
 return jsonb_build_object('blueprints',catalog,'inventory',coalesce(s.blueprint_inventory,'[]'::jsonb),'unlockedKits',coalesce(s.unlocked_kits,'{}'::jsonb),'equippedKit',s.equipped_kit,
 'kits',jsonb_build_array(
 jsonb_build_object('id','recon_kit','name','РАЗВЕДЧИК','subtitle','RECON KIT','description','+10% BCOIN за операции 01–03.','requires',jsonb_build_array('bp01','bp02','bp03')),
 jsonb_build_object('id','assault_kit','name','ШТУРМОВИК','subtitle','ASSAULT KIT','description','+10% BCOIN за операции 04–06.','requires',jsonb_build_array('bp04','bp05','bp06')),
 jsonb_build_object('id','warden_kit','name','СТРАЖ','subtitle','WARDEN KIT','description','+10% BCOIN за операции 07–10.','requires',jsonb_build_array('bp07','bp08','bp09','bp10'))));
end;$f$;
revoke all on function public.bc_armory_action(text,text) from public,anon;
grant execute on function public.bc_armory_action(text,text) to authenticated;

create or replace function public.bc_underground_blueprint_drop()
returns trigger language plpgsql security definer set search_path=''
as $t$
declare b text; inv jsonb;
begin
 b:=case new.operation_id when 'op01' then 'bp01' when 'op02' then 'bp02' when 'op03' then 'bp03' when 'op04' then 'bp04' when 'op05' then 'bp05' when 'op06' then 'bp06' when 'op07' then 'bp07' when 'op08' then 'bp08' when 'op09' then 'bp09' when 'op10' then 'bp10' end;
 if b is null then return new; end if;
 insert into public.bc_command_center_state(user_id) values(new.user_id) on conflict(user_id) do nothing;
 select coalesce(blueprint_inventory,'[]'::jsonb) into inv from public.bc_command_center_state where user_id=new.user_id;
 if not (inv ? b) then inv:=inv||jsonb_build_array(b); end if;
 update public.bc_command_center_state set blueprint_inventory=inv,
 unlocked_kits=jsonb_strip_nulls(jsonb_build_object(
 'recon_kit',case when inv @> '["bp01","bp02","bp03"]'::jsonb then true end,
 'assault_kit',case when inv @> '["bp04","bp05","bp06"]'::jsonb then true end,
 'warden_kit',case when inv @> '["bp07","bp08","bp09","bp10"]'::jsonb then true end)),updated_at=clock_timestamp()
 where user_id=new.user_id;
 return new;
end;$t$;
revoke all on function public.bc_underground_blueprint_drop() from public,anon,authenticated;
drop trigger if exists bc_underground_blueprint_drop on public.bc_underground_claims;
create trigger bc_underground_blueprint_drop after insert on public.bc_underground_claims for each row execute function public.bc_underground_blueprint_drop();

CREATE OR REPLACE FUNCTION public.bc_underground_action(p_action text DEFAULT 'load'::text, p_difficulty text DEFAULT NULL::text, p_operation_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid(); v_action text:=lower(coalesce(p_action,'load'));
 v_difficulty text; v_start timestamptz; v_factor integer; v_reward_factor numeric;
 v_arcade integer:=0; v_range integer:=0; v_quiz integer:=0; v_steel integer:=0;
 v_kills integer:=0; v_wave integer:=0; v_bosses integer:=0; v_wins integer:=0;
 v_op record; v_progress integer; v_target integer; v_reward integer; v_claimed boolean;
 v_missions jsonb:='[]'::jsonb; v_account public.bc_coin_accounts%rowtype; v_kit text;
begin
 if v_user is null then raise exception 'Войди в аккаунт, чтобы открыть UNDERGROUND.' using errcode='42501'; end if;
 if v_action not in ('load','difficulty','claim') then raise exception 'Неизвестное действие UNDERGROUND.'; end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(v_user) on conflict(user_id) do nothing;
 select equipped_kit into v_kit from public.bc_command_center_state where user_id=v_user;
 insert into public.bc_underground_profiles(user_id) values(v_user) on conflict(user_id) do nothing;
 select difficulty,started_at into v_difficulty,v_start from public.bc_underground_profiles where user_id=v_user for update;
 if v_action='difficulty' then
  if p_difficulty not in ('normal','hard','nightmare') then raise exception 'Выбери корректную сложность.'; end if;
  update public.bc_underground_profiles set difficulty=p_difficulty,updated_at=clock_timestamp()
  where user_id=v_user returning difficulty into v_difficulty;
 end if;
 if v_action='claim' and p_operation_id not in ('op01','op02','op03','op04','op05','op06','op07','op08','op09','op10') then
  raise exception 'Неизвестная операция.';
 end if;
 v_factor:=case v_difficulty when 'hard' then 2 when 'nightmare' then 3 else 1 end;
 v_reward_factor:=case v_difficulty when 'hard' then 1.5 when 'nightmare' then 2 else 1 end;
 select count(*)::integer into v_arcade from public.bc_arcade_sessions s
 where s.user_id=v_user and s.status='completed' and s.reward_xp>0 and s.finished_at>=v_start and s.finished_at is not null;
 select count(*)::integer into v_range from public.bc_arcade_sessions s
 where s.user_id=v_user and s.status='completed' and s.game='range' and s.reward_xp>0 and s.finished_at>=v_start and s.finished_at is not null;
 select count(*)::integer into v_quiz from public.bc_arcade_sessions s
 where s.user_id=v_user and s.status='completed' and s.game='quiz' and s.reward_xp>0 and s.finished_at>=v_start and s.finished_at is not null;
 select count(*)::integer,coalesce(sum(s.validated_kills),0)::integer,coalesce(max(s.validated_wave),0)::integer,
  coalesce(sum(s.validated_bosses),0)::integer,count(*) filter(where s.won)::integer
 into v_steel,v_kills,v_wave,v_bosses,v_wins
 from public.bc_steel_runs s
 where s.user_id=v_user and s.status='finished' and s.finished_at>=v_start
 and s.elapsed_seconds>=case s.mode when 'capture' then 45 when 'defense' then 90 else 60 end
 and exists(select 1 from public.bc_steel_rewards r where r.run_id=s.id and r.user_id=v_user);
 select count(*)::integer into v_bosses
 from public.bc_underground_boss_battles b
 where b.user_id=v_user and b.state='won' and b.started_at>=v_start;
 if v_action='claim' then
  v_progress:=case p_operation_id when 'op01' then v_arcade when 'op02' then v_range when 'op03' then v_quiz
   when 'op04' then v_steel when 'op05' then v_kills when 'op06' then v_wave when 'op07' then v_bosses
   when 'op08' then v_arcade when 'op09' then v_bosses when 'op10' then v_bosses end;
  v_target:=(case p_operation_id when 'op01' then 1 when 'op02' then 3 when 'op03' then 3
   when 'op04' then 1 when 'op05' then 20 when 'op06' then 5 when 'op07' then 1
   when 'op08' then 10 when 'op09' then 3 when 'op10' then 5 end)*v_factor;
  if p_operation_id='op10' and (v_wins<5*v_factor or v_arcade<20*v_factor) then
   raise exception 'Финальная операция ещё не пройдена: нужны победы Steel Arena и подтверждённые аркадные сессии.';
  end if;
  if v_progress<v_target then raise exception 'Операция ещё не пройдена. Заверши подтверждённые игровые испытания.'; end if;
  v_reward:=round((case p_operation_id when 'op01' then 5 when 'op02' then 5 when 'op03' then 5
   when 'op04' then 8 when 'op05' then 10 when 'op06' then 12 when 'op07' then 15
   when 'op08' then 15 when 'op09' then 20 when 'op10' then 40 end)*v_reward_factor*case when v_kit='recon_kit' and p_operation_id in ('op01','op02','op03') then 1.10 when v_kit='assault_kit' and p_operation_id in ('op04','op05','op06') then 1.10 when v_kit='warden_kit' and p_operation_id in ('op07','op08','op09','op10') then 1.10 else 1 end)::integer;
  insert into public.bc_underground_claims(user_id,difficulty,operation_id,reward_amount)
  values(v_user,v_difficulty,p_operation_id,v_reward) on conflict(user_id,difficulty,operation_id) do nothing;
  if not found then return jsonb_build_object('claimed',false,'reason','already_claimed','difficulty',v_difficulty,'operationId',p_operation_id); end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;
  update public.bc_coin_accounts set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
  where user_id=v_user returning * into v_account;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
  values(v_user,v_reward,v_account.balance,'earn','underground_reward','underground:'||v_difficulty||':'||p_operation_id,
   'BCOIN UNDERGROUND · '||p_operation_id||' · '||upper(v_difficulty))
  on conflict(user_id,source_key) do nothing;
  return jsonb_build_object('claimed',true,'operationId',p_operation_id,'difficulty',v_difficulty,'reward',v_reward,'balance',v_account.balance);
 end if;
 for v_op in
  select * from (values
   ('op01','ПЕРВЫЙ СИГНАЛ','Заверши одну подтверждённую аркадную сессию.','АРХИВ 01 · ВХОД В СИСТЕМУ','arcade',1,5,false),
   ('op02','ТИХИЙ ПОЛИГОН','Заверши 3 подтверждённые сессии боевого тира.','АРХИВ 02 · ПОЛИГОН','range',3,5,false),
   ('op03','КОД ДОСТУПА','Заверши 3 тактические викторины. Откроется первая секретная комната.','АРХИВ 03 · ШИФР','quiz',3,5,false),
   ('op04','СТАЛЬНОЙ КОРИДОР','Заверши подтверждённую операцию Steel Arena.','АРХИВ 04 · КОРИДОР','steel',1,8,false),
   ('op05','ЗАЧИСТКА','Набери 20 подтверждённых уничтожений в Steel Arena.','АРХИВ 05 · ПРОТОКОЛ ЗАЧИСТКИ','kills',20,10,false),
   ('op06','ВОСЬМАЯ ВОЛНА','Достигни 5-й подтверждённой волны. Откроется вторая секретная комната.','АРХИВ 06 · ВОЛНА','wave',5,12,false),
   ('op07','СТРАЖ ХРАНИЛИЩА','Победи первого подтверждённого босса Steel Arena.','АРХИВ 07 · СТРАЖ','bosses',1,15,true),
   ('op08','ЧЁРНОЕ ДОСЬЕ','Заверши 10 аркадных операций. Получишь доступ к архиву коллекционера.','АРХИВ 08 · ДОСЬЕ','arcade',10,15,false),
   ('op09','СЕРДЦЕ БУНКЕРА','Победи 3 подтверждённых босса. Откроется последняя секретная комната.','АРХИВ 09 · ЯДРО','bosses',3,20,true),
   ('op10','ПРОТОКОЛ BLOODCHAOS','Победи 5 боссов, одержи 5 побед Steel Arena и заверши 20 аркадных сессий.','АРХИВ 10 · ФИНАЛ','bosses',5,40,true)
  ) as m(id,title,description,dossier,metric,target,reward,boss)
 loop
  v_progress:=case v_op.metric when 'arcade' then v_arcade when 'range' then v_range when 'quiz' then v_quiz
   when 'steel' then v_steel when 'kills' then v_kills when 'wave' then v_wave when 'bosses' then v_bosses else 0 end;
  v_target:=v_op.target*v_factor;
  select exists(select 1 from public.bc_underground_claims c where c.user_id=v_user and c.difficulty=v_difficulty and c.operation_id=v_op.id) into v_claimed;
  v_reward:=round(v_op.reward*v_reward_factor)::integer;
  v_missions:=v_missions||jsonb_build_array(jsonb_build_object('id',v_op.id,'title',v_op.title,'description',v_op.description,
   'dossier',v_op.dossier,'metric',v_op.metric,'progress',least(v_progress,v_target),'rawProgress',v_progress,
   'target',v_target,'reward',v_reward,'claimed',v_claimed,'available',v_progress>=v_target and not v_claimed,
   'boss',v_op.boss,'secretRoom',v_op.id in ('op03','op06','op09')));
 end loop;
 return jsonb_build_object('difficulty',v_difficulty,'startedAt',v_start,
  'stats',jsonb_build_object('arcade',v_arcade,'range',v_range,'quiz',v_quiz,'steel',v_steel,'kills',v_kills,'wave',v_wave,'bosses',v_bosses,'wins',v_wins),
  'missions',v_missions,
  'rooms',jsonb_build_array(
   jsonb_build_object('id','room01','title','ШИФРОВАЯ КОМНАТА','unlocked',v_quiz>=3*v_factor,'requires','Операция 03'),
   jsonb_build_object('id','room02','title','ЗАПЕЧАТАННЫЙ АРХИВ','unlocked',v_wave>=5*v_factor,'requires','Операция 06'),
   jsonb_build_object('id','room03','title','ЯДРО БУНКЕРА','unlocked',v_bosses>=3*v_factor,'requires','Операция 09')),
  'dossier',jsonb_build_array(
   jsonb_build_object('id','file01','title','ПРОТОКОЛ ПРОБУЖДЕНИЯ','unlocked',v_arcade>=1*v_factor),
   jsonb_build_object('id','file02','title','КАРТА ПОЛИГОНА','unlocked',v_range>=3*v_factor),
   jsonb_build_object('id','file03','title','ШИФР СЕКТОРА 9','unlocked',v_quiz>=3*v_factor),
   jsonb_build_object('id','file04','title','СТАЛЬНОЙ КОРИДОР','unlocked',v_steel>=1*v_factor),
   jsonb_build_object('id','file05','title','СПИСОК ЦЕЛЕЙ','unlocked',v_kills>=20*v_factor),
   jsonb_build_object('id','file06','title','ЗАПИСИ ВОЛНЫ','unlocked',v_wave>=5*v_factor),
   jsonb_build_object('id','file07','title','ДОСЬЕ СТРАЖА','unlocked',v_bosses>=1*v_factor),
   jsonb_build_object('id','file08','title','ЧЁРНЫЙ АРХИВ','unlocked',v_arcade>=10*v_factor),
   jsonb_build_object('id','file09','title','СЕРДЦЕ БУНКЕРА','unlocked',v_bosses>=3*v_factor),
   jsonb_build_object('id','file10','title','ФИНАЛЬНЫЙ ПРОТОКОЛ','unlocked',v_bosses>=5*v_factor and v_wins>=5*v_factor and v_arcade>=20*v_factor)),
  'serverTime',clock_timestamp());
end;
$function$

