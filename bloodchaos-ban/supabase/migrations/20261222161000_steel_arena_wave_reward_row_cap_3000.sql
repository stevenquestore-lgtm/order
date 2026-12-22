-- Permit the final wave's 3 BC per enemy plus 300 BC victory reward.
alter table public.bc_steel_wave_rewards
  drop constraint if exists bc_steel_wave_rewards_reward_check;
alter table public.bc_steel_wave_rewards
  add constraint bc_steel_wave_rewards_reward_check
  check (reward>=0 and reward<=3000);
