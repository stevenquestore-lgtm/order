create table if not exists public.bc_command_center_project_blood_board (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  verified_links jsonb not null default '[]'::jsonb check (jsonb_typeof(verified_links) = 'array'),
  attempts integer not null default 0 check (attempts >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_command_center_project_blood_board enable row level security;
revoke all on table public.bc_command_center_project_blood_board from public, anon, authenticated;
grant all on table public.bc_command_center_project_blood_board to service_role;

create or replace function public.bc_command_center_project_blood_board_action(
  p_action text default 'load',
  p_nodes jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_action text := lower(coalesce(p_action, 'load'));
  v_nodes jsonb := coalesce(p_nodes, '[]'::jsonb);
  v_sorted_nodes jsonb := '[]'::jsonb;
  v_campaign public.bc_command_center_project_blood_campaign%rowtype;
  v_base public.bc_command_center_state%rowtype;
  v_state public.bc_command_center_project_blood_board%rowtype;
  v_clue_count integer := 0;
  v_unlocked boolean := false;
  v_link text := '';
  v_hint text := '';
  v_result jsonb := '{}'::jsonb;
begin
  if v_user is null then
    raise exception 'Войди в аккаунт командира.' using errcode = '42501';
  end if;
  if v_action not in ('load', 'connect', 'submit') then
    raise exception 'Неизвестное действие доски расследования.';
  end if;

  perform 1 from public.profiles p where p.id = v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode = '42501';
  end if;

  insert into public.bc_command_center_state(user_id)
  values (v_user) on conflict (user_id) do nothing;
  select * into v_base
  from public.bc_command_center_state
  where user_id = v_user for update;

  insert into public.bc_command_center_project_blood_campaign(user_id)
  values (v_user) on conflict (user_id) do nothing;
  select * into v_campaign
  from public.bc_command_center_project_blood_campaign
  where user_id = v_user for update;

  v_clue_count := jsonb_array_length(coalesce(v_campaign.secret_clues, '[]'::jsonb));
  v_unlocked := v_campaign.current_phase >= 5
    and v_base.project_blood_completed_at is not null
    and v_clue_count >= 6;

  if not v_unlocked then
    return jsonb_build_object(
      'unlocked', false,
      'cluesFound', v_clue_count,
      'cluesRequired', 6,
      'phase', v_campaign.current_phase,
      'projectCompleted', v_base.project_blood_completed_at is not null,
      'message', 'Доска откроется после завершения PROJECT BLOOD и сбора всех шести секретных улик.'
    );
  end if;

  insert into public.bc_command_center_project_blood_board(user_id)
  values (v_user) on conflict (user_id) do nothing;
  select * into v_state
  from public.bc_command_center_project_blood_board
  where user_id = v_user for update;

  if v_action = 'load' then
    return jsonb_build_object(
      'unlocked', true,
      'verifiedLinks', v_state.verified_links,
      'attempts', v_state.attempts,
      'completed', v_state.completed_at is not null,
      'completedAt', v_state.completed_at,
      'cluesFound', v_clue_count,
      'result', v_result
    );
  end if;

  if v_action = 'connect' then
    if jsonb_typeof(v_nodes) <> 'array' then
      raise exception 'Выбери доказательства на доске.';
    end if;
    if jsonb_array_length(v_nodes) not in (3, 4) then
      raise exception 'Для одной связи выбери 3 или 4 карточки: доказательства и подозреваемого.';
    end if;
    if exists (
      select 1 from jsonb_array_elements_text(v_nodes) as n(value)
      where n.value not in (
        'photo_voiceprint', 'photo_operator_badge', 'photo_core_chamber',
        'doc_service_log', 'doc_founder_manifest', 'doc_identity_key', 'doc_origin_record',
        'suspect_architect', 'suspect_archivist', 'suspect_external'
      )
    ) then
      raise exception 'На доске есть неизвестная карточка.';
    end if;

    select coalesce(jsonb_agg(value order by value), '[]'::jsonb)
    into v_sorted_nodes
    from (
      select jsonb_array_elements_text(v_nodes) as value
    ) q;

    if jsonb_array_length(v_sorted_nodes) <> (
      select count(distinct value) from jsonb_array_elements_text(v_nodes) as n(value)
    ) then
      raise exception 'Одна и та же карточка выбрана несколько раз.';
    end if;

    if v_sorted_nodes = jsonb_build_array('doc_service_log', 'photo_operator_badge', 'suspect_architect') then
      v_link := 'internal_command';
    elsif v_sorted_nodes = jsonb_build_array('doc_founder_manifest', 'photo_voiceprint', 'suspect_architect') then
      v_link := 'voice_identity';
    elsif v_sorted_nodes = jsonb_build_array('doc_identity_key', 'doc_origin_record', 'photo_core_chamber', 'suspect_architect') then
      v_link := 'origin_creator';
    else
      v_link := '';
    end if;

    if v_link = '' then
      update public.bc_command_center_project_blood_board
      set attempts = attempts + 1, updated_at = clock_timestamp()
      where user_id = v_user returning * into v_state;
      v_hint := case
        when not (v_sorted_nodes ? 'suspect_architect')
          then 'Проверь, кому принадлежат жетон, голос и исходный протокол. Один из подозреваемых — ложный след.'
        when v_sorted_nodes ? 'suspect_archivist' or v_sorted_nodes ? 'suspect_external'
          then 'Архивариус и внешний оператор встречаются в материалах, но ищи того, кто создал сам комплекс.'
        else 'Сопоставляй фото с документом, который объясняет его значение. Для каждой версии нужна одна логическая цепочка.'
      end;
      return jsonb_build_object(
        'unlocked', true,
        'verifiedLinks', v_state.verified_links,
        'attempts', v_state.attempts,
        'completed', v_state.completed_at is not null,
        'result', jsonb_build_object('ok', false, 'title', 'СВЯЗЬ НЕ ПОДТВЕРЖДЕНА', 'text', v_hint)
      );
    end if;

    if not (v_state.verified_links ? v_link) then
      update public.bc_command_center_project_blood_board
      set verified_links = verified_links || jsonb_build_array(v_link),
          updated_at = clock_timestamp()
      where user_id = v_user returning * into v_state;
    end if;

    v_result := jsonb_build_object(
      'ok', true,
      'linkId', v_link,
      'title', 'ЛОГИЧЕСКАЯ СВЯЗЬ ПОДТВЕРЖДЕНА',
      'text', case v_link
        when 'internal_command' then 'Доступ к внутреннему командному узлу связан с жетоном основателя. Версия о внешнем взломе ослаблена.'
        when 'voice_identity' then 'Голосовая биометрия совпадает с первым командиром, а манифест подтверждает перенос личности.'
        else 'Ключ личности, исходная запись и камера ядра указывают на одного создателя комплекса.'
      end
    );
  elsif v_action = 'submit' then
    if jsonb_array_length(v_state.verified_links) < 3 then
      raise exception 'Сначала подтверди все три логические связи на доске.';
    end if;
    if v_state.completed_at is null then
      update public.bc_command_center_project_blood_board
      set completed_at = clock_timestamp(), updated_at = clock_timestamp()
      where user_id = v_user returning * into v_state;
    end if;
    v_result := jsonb_build_object(
      'ok', true,
      'title', 'ДОСЬЕ ZERO / 01 · ДОКАЗАНО',
      'text', 'Все три цепочки подтверждены. Архитектор Нулевого Протокола — первый командир BLOOD. Он не захватил комплекс: он создал его и перенёс свою личность в исходное ядро. Дело закрыто.'
    );
  end if;

  select * into v_state
  from public.bc_command_center_project_blood_board
  where user_id = v_user;

  return jsonb_build_object(
    'unlocked', true,
    'verifiedLinks', v_state.verified_links,
    'attempts', v_state.attempts,
    'completed', v_state.completed_at is not null,
    'completedAt', v_state.completed_at,
    'cluesFound', v_clue_count,
    'result', v_result
  );
end;
$function$;

revoke all on function public.bc_command_center_project_blood_board_action(text, jsonb) from public, anon;
grant execute on function public.bc_command_center_project_blood_board_action(text, jsonb) to authenticated;
