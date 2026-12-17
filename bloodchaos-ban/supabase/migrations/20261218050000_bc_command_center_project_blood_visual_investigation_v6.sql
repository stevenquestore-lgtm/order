create table if not exists public.bc_command_center_project_blood_investigation (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  inspected_objects jsonb not null default '[]'::jsonb check (jsonb_typeof(inspected_objects) = 'array'),
  opened_containers jsonb not null default '[]'::jsonb check (jsonb_typeof(opened_containers) = 'array'),
  solved_terminals jsonb not null default '[]'::jsonb check (jsonb_typeof(solved_terminals) = 'array'),
  document_fragments jsonb not null default '[]'::jsonb check (jsonb_typeof(document_fragments) = 'array'),
  document_assembled boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_command_center_project_blood_investigation enable row level security;
revoke all on table public.bc_command_center_project_blood_investigation from public, anon, authenticated;
grant all on table public.bc_command_center_project_blood_investigation to service_role;
create or replace function public.bc_command_center_project_blood_investigation_action(p_action text default 'load',p_target text default null,p_code text default null)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
 v_user uuid:=auth.uid(); v_action text:=lower(coalesce(p_action,'load'));
 v_target text:=lower(coalesce(p_target,'')); v_code text:=btrim(coalesce(p_code,''));
 v_state public.bc_command_center_project_blood_investigation%rowtype;
 v_campaign public.bc_command_center_project_blood_campaign%rowtype;
 v_base public.bc_command_center_state%rowtype;
 v_phase integer:=1; v_project_done boolean:=false; v_room text:='';
 v_room_unlocked boolean:=false; v_result jsonb:='{}'::jsonb;
 v_fragment text:=''; v_fragment_text text:='';
begin
 if v_user is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 if v_action not in ('load','inspect_object','open_container','solve_terminal','assemble_document') then raise exception 'Неизвестное действие визуального расследования.'; end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_base from public.bc_command_center_state where user_id=v_user for update;
 v_project_done:=v_base.project_blood_completed_at is not null;
 insert into public.bc_command_center_project_blood_campaign(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_campaign from public.bc_command_center_project_blood_campaign where user_id=v_user for update;
 v_phase:=v_campaign.current_phase;
 insert into public.bc_command_center_project_blood_investigation(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_state from public.bc_command_center_project_blood_investigation where user_id=v_user for update;
 if v_action='load' then
  return jsonb_build_object('inspectedObjects',v_state.inspected_objects,'openedContainers',v_state.opened_containers,
   'solvedTerminals',v_state.solved_terminals,'documentFragments',v_state.document_fragments,'documentAssembled',v_state.document_assembled,
   'unlockedRooms',jsonb_build_object('maintenance_bay',v_phase>=2,'observation_vault',v_phase>=3,'origin_chamber',v_phase>=5 and v_project_done),
   'progress',jsonb_build_object('objects',jsonb_array_length(v_state.inspected_objects),'containers',jsonb_array_length(v_state.opened_containers),
    'terminals',jsonb_array_length(v_state.solved_terminals),'fragments',jsonb_array_length(v_state.document_fragments)));
 end if;
 if v_target='' then raise exception 'Не выбран объект расследования.'; end if;
 if v_target in ('fuse_panel','maintenance_terminal','maintenance_locker') then v_room:='maintenance_bay';
 elsif v_target in ('signal_map','archive_terminal','evidence_case') then v_room:='observation_vault';
 elsif v_target in ('command_console','core_terminal','origin_reliquary') then v_room:='origin_chamber';
 else raise exception 'Объект не найден в материалах операции.'; end if;
 v_room_unlocked:=case v_room when 'maintenance_bay' then v_phase>=2 when 'observation_vault' then v_phase>=3 else v_phase>=5 and v_project_done end;
 if not v_room_unlocked then raise exception 'Эта зона пока запечатана. Продолжай основную операцию.'; end if;
 if v_action='inspect_object' then
  if v_target in ('fuse_panel','maintenance_terminal','maintenance_locker') then
   v_result:=case v_target
    when 'fuse_panel' then jsonb_build_object('title','ПОВРЕЖДЁННЫЙ БЛОК ПИТАНИЯ','text','На клеммах остались три свежие отметки: 7 · 3 · 1. Похоже, это не ремонтная маркировка, а код сервисного терминала. Внутри корпуса застрял обрывок служебной записки.')
    when 'maintenance_terminal' then jsonb_build_object('title','СЕРВИСНЫЙ ТЕРМИНАЛ','text','Терминал обслуживал закрытый канал команд. На экране виден запрос трёхзначного кода. Подсказка записана на блоке питания.')
    else jsonb_build_object('title','ЗАПЕРТЫЙ КОНТЕЙНЕР','text','Защитный шкаф опломбирован. Замок связан с сервисным терминалом: сначала восстанови питание и расшифруй код.') end;
  elsif v_target in ('signal_map','archive_terminal','evidence_case') then
   v_result:=case v_target
    when 'signal_map' then jsonb_build_object('title','КАРТА СИГНАЛЬНЫХ МАРШРУТОВ','text','На карте отмечена дата 09.17 — день первой передачи из архива. Рядом красным карандашом обведён узел наблюдения.')
    when 'archive_terminal' then jsonb_build_object('title','ТЕРМИНАЛ ЧЁРНОГО АРХИВА','text','Архивный терминал принимает четырёхзначный ключ. На карте осталась дата 09.17. После успешного входа откроется контейнер с документами.')
    else jsonb_build_object('title','КЕЙС ДОКАЗАТЕЛЬСТВ','text','Внутри находятся фрагменты личного дела основателя. Электронный замок ожидает подтверждения с терминала архива.') end;
  else
   v_result:=case v_target
    when 'command_console' then jsonb_build_object('title','ПУСТОЙ КОМАНДНЫЙ ПУЛЬТ','text','В журнале пульта повторяется одна строка: «ПЕРЕДАЧА КОМАНДОВАНИЯ — 05/12». Последний доступ к ядру был выполнен самим основателем.')
    when 'core_terminal' then jsonb_build_object('title','ТЕРМИНАЛ ИСХОДНОГО ЯДРА','text','Терминал принимает четырёхзначный ключ. Запись командного пульта содержит дату 05/12.')
    else jsonb_build_object('title','РЕЛИКВАРИЙ ИСТОКОВ','text','За стеклом лежит последний фрагмент исходного документа. Контейнер связан с терминалом ядра.') end;
  end if;
  if not (v_state.inspected_objects ? v_target) then
   update public.bc_command_center_project_blood_investigation set inspected_objects=inspected_objects||jsonb_build_array(v_target),updated_at=clock_timestamp()
   where user_id=v_user returning * into v_state;
  end if;
 elsif v_action='solve_terminal' then
  if v_target not in ('maintenance_terminal','archive_terminal','core_terminal') then raise exception 'Это не терминал расшифровки.'; end if;
  if not (v_state.inspected_objects ? v_target) then raise exception 'Сначала осмотри терминал и найди подсказку.'; end if;
  if v_target='maintenance_terminal' then
   if v_code<>'731' then raise exception 'КОД НЕ ПРИНЯТ. Ищи три отметки на блоке питания.'; end if;
  elsif v_target='archive_terminal' then
   if not (v_state.solved_terminals ? 'maintenance_terminal') then raise exception 'Сначала расшифруй сервисный терминал в комнате обслуживания.'; end if;
   if v_code<>'0917' then raise exception 'КОД НЕ ПРИНЯТ. Проверь дату на карте сигналов.'; end if;
  else
   if not (v_state.solved_terminals ? 'archive_terminal') then raise exception 'Сначала открой архивный канал.'; end if;
   if v_code<>'0512' then raise exception 'КОД НЕ ПРИНЯТ. Проверь запись на командном пульте.'; end if;
  end if;
  if not (v_state.solved_terminals ? v_target) then
   update public.bc_command_center_project_blood_investigation set solved_terminals=solved_terminals||jsonb_build_array(v_target),updated_at=clock_timestamp()
   where user_id=v_user returning * into v_state;
  end if;
  v_result:=jsonb_build_object('title','ДОСТУП ПОДТВЕРЖДЁН','text','Шифр принят. Терминал сохранил ключ в защищённом журнале расследования.');
 elsif v_action='open_container' then
  if v_target not in ('maintenance_locker','evidence_case','origin_reliquary') then raise exception 'Этот объект не является контейнером.'; end if;
  if v_target='maintenance_locker' then
   if not (v_state.inspected_objects ? 'fuse_panel') or not (v_state.solved_terminals ? 'maintenance_terminal') then raise exception 'Сначала осмотри блок питания и расшифруй сервисный терминал.'; end if;
   v_fragment:='fragment_alpha';v_fragment_text:='ФРАГМЕНТ A · «Первый командир не покидал комплекс. Его голос продолжал отдавать приказы после официального закрытия проекта».';
  elsif v_target='evidence_case' then
   if not (v_state.inspected_objects ? 'signal_map') or not (v_state.solved_terminals ? 'archive_terminal') then raise exception 'Сначала изучи карту и открой терминал чёрного архива.'; end if;
   v_fragment:='fragment_beta';v_fragment_text:='ФРАГМЕНТ B · «Сеть BLOOD была построена не для обороны. Она готовила преемника, способного принять командование».';
  else
   if not (v_state.inspected_objects ? 'command_console') or not (v_state.solved_terminals ? 'core_terminal') then raise exception 'Сначала осмотри командный пульт и расшифруй терминал ядра.'; end if;
   v_fragment:='fragment_gamma';v_fragment_text:='ФРАГМЕНТ C · «Архитектор нулевого протокола — первый командир BLOOD. Его личность сохранена в исходном ядре».';
  end if;
  if not (v_state.opened_containers ? v_target) then
   update public.bc_command_center_project_blood_investigation
   set opened_containers=opened_containers||jsonb_build_array(v_target),
       document_fragments=case when document_fragments ? v_fragment then document_fragments else document_fragments||jsonb_build_array(v_fragment) end,
       updated_at=clock_timestamp() where user_id=v_user returning * into v_state;
  end if;
  v_result:=jsonb_build_object('title','КОНТЕЙНЕР ВСКРЫТ','text',v_fragment_text);
 elsif v_action='assemble_document' then
  if jsonb_array_length(v_state.document_fragments)<>3 or jsonb_array_length(v_state.solved_terminals)<>3 or jsonb_array_length(v_state.opened_containers)<>3 then
   raise exception 'Недостаточно материалов. Нужны три фрагмента, три контейнера и три расшифрованных терминала.';
  end if;
  if not v_state.document_assembled then
   update public.bc_command_center_project_blood_investigation set document_assembled=true,updated_at=clock_timestamp()
   where user_id=v_user returning * into v_state;
  end if;
  v_result:=jsonb_build_object('title','ДОСЬЕ ZERO / 01 ВОССТАНОВЛЕНО','text','Все три фрагмента соединены. Архитектор Нулевого Протокола — не внешний противник, а первый командир BLOOD. Он создал испытание, чтобы найти преемника. Последняя строка документа: «КОМАНДОВАНИЕ ПЕРЕДАНО. ДОСТУП ОТКРЫТ».');
 end if;
 select * into v_state from public.bc_command_center_project_blood_investigation where user_id=v_user;
 return jsonb_build_object('inspectedObjects',v_state.inspected_objects,'openedContainers',v_state.opened_containers,
  'solvedTerminals',v_state.solved_terminals,'documentFragments',v_state.document_fragments,'documentAssembled',v_state.document_assembled,
  'unlockedRooms',jsonb_build_object('maintenance_bay',v_phase>=2,'observation_vault',v_phase>=3,'origin_chamber',v_phase>=5 and v_project_done),
  'progress',jsonb_build_object('objects',jsonb_array_length(v_state.inspected_objects),'containers',jsonb_array_length(v_state.opened_containers),
   'terminals',jsonb_array_length(v_state.solved_terminals),'fragments',jsonb_array_length(v_state.document_fragments)),'result',v_result);
end;
$function$;
revoke all on function public.bc_command_center_project_blood_investigation_action(text,text,text) from public, anon;
grant execute on function public.bc_command_center_project_blood_investigation_action(text,text,text) to authenticated;