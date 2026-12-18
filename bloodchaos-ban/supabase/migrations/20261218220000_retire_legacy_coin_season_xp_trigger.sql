-- Retire the legacy season-XP listener.
-- Historical season records and already-earned cosmetics remain untouched.
-- BCoin ledger entries must no longer create XP or automatic season-pass rewards.
drop trigger if exists bc_coin_season_progress on public.bc_coin_ledger;

comment on function public.bc_coin_season_award_from_ledger() is
  'Legacy season-XP trigger function retained for historical compatibility; trigger intentionally detached by HIKARI/BLOODCHAOS economy retirement.';
