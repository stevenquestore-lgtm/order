-- Permit the seven-wave reward package while retaining a finite daily Steel Arena cap.
alter table public.bc_steel_wave_daily
  drop constraint if exists bc_steel_wave_daily_rewarded_check;
alter table public.bc_steel_wave_daily
  add constraint bc_steel_wave_daily_rewarded_check
  check (rewarded>=0 and rewarded<=3000);
