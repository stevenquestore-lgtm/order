-- HIKARI 3.0: authenticated, read-only snapshot of authoritative game progress.
-- This function deliberately excludes BCoin balances, purchases, reward claims,
-- XP, credentials, chat contents, and mutable game actions.
create or replace function public.bc_hikari_learning_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
begin
  if v_user is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'generatedAt', statement_timestamp(),
    'commandCenter', coalesce((
      select jsonb_build_object(
        'departmentLevels', s.department_levels,
        'totalUpgrades', s.total_upgrades,
        'activeResearch', s.active_research,
        'unlockedTechnologies', s.unlocked_technologies,
        'masteryClaimed', s.department_mastery_claimed,
        'projectBloodStartedAt', s.project_blood_started_at,
        'projectBloodCompletedAt', s.project_blood_completed_at
      )
      from public.bc_command_center_state s
      where s.user_id = v_user
    ), '{}'::jsonb),
    'research', jsonb_build_object(
      'completedCount', (
        select count(*)::integer
        from public.bc_command_center_research_events e
        where e.user_id = v_user
      ),
      'completed', coalesce((
        select jsonb_agg(jsonb_build_object(
          'technologyId', e.technology_id,
          'completedAt', e.completed_at
        ) order by e.completed_at desc)
        from public.bc_command_center_research_events e
        where e.user_id = v_user
      ), '[]'::jsonb)
    ),
    'departmentOperations', coalesce((
      select jsonb_build_object(
        'operationDate', s.operation_date,
        'claimed', s.claimed_operations,
        'commendationPoints', s.commendation_points
      )
      from public.bc_command_center_operations_state s
      where s.user_id = v_user
    ), '{}'::jsonb),
    'weeklyContracts', coalesce((
      select jsonb_build_object(
        'weekStart', s.week_start,
        'claimed', s.claimed_contracts
      )
      from public.bc_command_center_weekly_state s
      where s.user_id = v_user
    ), '{}'::jsonb),
    'commanderTraining', coalesce((
      select jsonb_build_object(
        'trainingDate', s.training_date,
        'solved', s.solved,
        'bonusClaimed', s.bonus_claimed
      )
      from public.bc_commander_training_state s
      where s.user_id = v_user
    ), '{}'::jsonb),
    'weeklyExam', coalesce((
      select jsonb_build_object(
        'weekStart', s.week_start,
        'completed', s.completed,
        'bestScore', s.best_score,
        'passed', s.passed
      )
      from public.bc_commander_weekly_exam_state s
      where s.user_id = v_user
    ), '{}'::jsonb),
    'projectBloodCampaign', coalesce((
      select jsonb_build_object(
        'currentPhase', s.current_phase,
        'battleState', s.battle_state,
        'completedAt', s.completed_at,
        'secretIdentityRevealed', s.secret_identity_revealed,
        'secretEndingUnlocked', s.secret_ending_unlocked,
        'secretClueCount', jsonb_array_length(coalesce(s.secret_clues, '[]'::jsonb)),
        'archivedSceneCount', jsonb_array_length(coalesce(s.scene_archive, '[]'::jsonb))
      )
      from public.bc_command_center_project_blood_campaign s
      where s.user_id = v_user
    ), '{}'::jsonb),
    'projectBloodInvestigation', coalesce((
      select jsonb_build_object(
        'inspectedObjectCount', jsonb_array_length(coalesce(s.inspected_objects, '[]'::jsonb)),
        'openedContainerCount', jsonb_array_length(coalesce(s.opened_containers, '[]'::jsonb)),
        'solvedTerminalCount', jsonb_array_length(coalesce(s.solved_terminals, '[]'::jsonb)),
        'documentFragmentCount', jsonb_array_length(coalesce(s.document_fragments, '[]'::jsonb)),
        'documentAssembled', s.document_assembled
      )
      from public.bc_command_center_project_blood_investigation s
      where s.user_id = v_user
    ), '{}'::jsonb),
    'projectBloodBoard', coalesce((
      select jsonb_build_object(
        'verifiedLinkCount', jsonb_array_length(coalesce(s.verified_links, '[]'::jsonb)),
        'attempts', s.attempts,
        'completedAt', s.completed_at
      )
      from public.bc_command_center_project_blood_board s
      where s.user_id = v_user
    ), '{}'::jsonb),
    'underground', jsonb_build_object(
      'profile', coalesce((
        select jsonb_build_object('difficulty', p.difficulty, 'startedAt', p.started_at)
        from public.bc_underground_profiles p
        where p.user_id = v_user
      ), '{}'::jsonb),
      'story', coalesce((
        select jsonb_build_object(
          'difficulty', s.difficulty,
          'currentStage', s.current_stage,
          'endingId', s.ending_id,
          'completedAt', s.completed_at
        )
        from public.bc_underground_story_state s
        where s.user_id = v_user
      ), '{}'::jsonb),
      'rooms', coalesce((
        select jsonb_agg(jsonb_build_object(
          'difficulty', r.difficulty,
          'roomId', r.room_id,
          'foundItemCount', jsonb_array_length(coalesce(r.found_items, '[]'::jsonb)),
          'rewardClaimed', r.reward_claimed
        ) order by r.updated_at desc)
        from public.bc_underground_room_progress r
        where r.user_id = v_user
      ), '[]'::jsonb),
      'bosses', coalesce((
        select jsonb_build_object(
          'battles', count(*)::integer,
          'wins', count(*) filter (where b.state = 'won')::integer,
          'latestState', (array_agg(b.state order by b.updated_at desc))[1]
        )
        from public.bc_underground_boss_battles b
        where b.user_id = v_user
      ), '{}'::jsonb),
      'achievementCount', (
        select count(*)::integer
        from public.bc_underground_achievements a
        where a.user_id = v_user
      ),
      'endingCount', (
        select count(*)::integer
        from public.bc_underground_endings e
        where e.user_id = v_user
      )
    ),
    'steelArena', coalesce((
      select jsonb_build_object(
        'completedRuns', count(*) filter (where r.status = 'finished')::integer,
        'wins', count(*) filter (where r.status = 'finished' and r.won)::integer,
        'bestValidatedKills', coalesce(max(r.validated_kills), 0),
        'bestValidatedWave', coalesce(max(r.validated_wave), 0),
        'latestFinishedAt', max(r.finished_at)
      )
      from public.bc_steel_runs r
      where r.user_id = v_user
    ), '{}'::jsonb),
    'arcade', coalesce((
      select jsonb_object_agg(g.game, g.sessions)
      from (
        select a.game, count(*)::integer as sessions
        from public.bc_arcade_sessions a
        where a.user_id = v_user
          and a.status = 'completed'
          and a.finished_at is not null
        group by a.game
      ) g
    ), '{}'::jsonb),
    'defense', coalesce((
      select jsonb_build_object(
        'turretLevel', d.turret_level,
        'shieldLevel', d.shield_level,
        'sensorLevel', d.sensor_level,
        'lastAlertDate', d.last_alert_date,
        'lastAlertSuccess', coalesce((d.last_alert_result->>'success')::boolean, false)
      )
      from public.bc_command_center_defense_state d
      where d.user_id = v_user
    ), '{}'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.bc_hikari_learning_snapshot() from public;
revoke all on function public.bc_hikari_learning_snapshot() from anon;
grant execute on function public.bc_hikari_learning_snapshot() to authenticated;
