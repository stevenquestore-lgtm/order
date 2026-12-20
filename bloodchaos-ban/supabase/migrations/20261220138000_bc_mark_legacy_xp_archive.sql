-- BLOODCHAOS BC ECONOMY 2.0
-- Explicitly mark retained historical XP and retired secondary balances as non-spendable archives.
comment on column public.profiles.xp is 'LEGACY ARCHIVE ONLY: XP progression is retired; BCoin is the only spendable game currency.';
comment on table public.xp_ledger is 'LEGACY ARCHIVE ONLY: historical XP audit entries; no new gameplay XP awards.';
comment on column public.bc_arcade_accounts.daily_xp is 'LEGACY ARCHIVE ONLY: retired Arcade XP counter.';
comment on column public.bc_arcade_accounts.verified_xp is 'LEGACY ARCHIVE ONLY: retired verified Arcade XP counter.';
comment on column public.bc_arcade_sessions.reward_xp is 'LEGACY ARCHIVE ONLY: historical field; new sessions do not award XP.';
comment on column public.bc_coin_season_accounts.xp is 'LEGACY ARCHIVE ONLY: old XP-based season track is retired.';
comment on column public.bc_coin_season_accounts.daily_xp is 'LEGACY ARCHIVE ONLY: old XP-based season track is retired.';
comment on column public.bc_season_accounts.xp is 'LEGACY ARCHIVE ONLY: old Blood Pass XP is retired; previously unlocked rewards remain archived.';
comment on column public.bc_steel_accounts.daily_xp is 'LEGACY ARCHIVE ONLY: Steel Arena no longer awards XP.';
comment on column public.bc_steel_rewards.xp is 'LEGACY ARCHIVE ONLY: historical Steel Arena XP; new rewards set this to zero.';
comment on column public.bc_steel_runs.xp_awarded is 'LEGACY ARCHIVE ONLY: historical Steel Arena XP; new runs set this to zero.';
comment on column public.duel_rewards.xp_awarded is 'LEGACY ARCHIVE ONLY: historical Duel XP; new rewards set this to zero.';
comment on column public.bc_pet_accounts.xp is 'LEGACY ARCHIVE ONLY: companion XP progression is frozen; retained for Hikari compatibility.';
comment on column public.bc_steel_accounts.credits is 'LEGACY NON-SPENDABLE BALANCE: Steel Arena garage now uses BCoin; old values are archived in legacy_credits.';
comment on column public.bc_steel_accounts.daily_credits is 'LEGACY ARCHIVE ONLY: old Steel Arena credit counter.';
comment on column public.bc_steel_accounts.legacy_credits is 'ARCHIVE ONLY: previous Steel Arena credits; not a spendable currency.';
comment on column public.bc_steel_rewards.credits is 'LEGACY ARCHIVE ONLY: historical Steel Arena credits; new rewards set this to zero.';
comment on column public.bc_steel_runs.credits_awarded is 'LEGACY ARCHIVE ONLY: historical Steel Arena credits; new runs set this to zero.';
comment on column public.bc_casino_accounts.balance is 'LEGACY NON-SPENDABLE BALANCE: BLOOD Casino uses the shared BCoin wallet; this field remains zero for compatibility.';
comment on column public.bc_casino_accounts.legacy_balance is 'ARCHIVE ONLY: historical casino tokens converted once to BCoin; not spendable.';
