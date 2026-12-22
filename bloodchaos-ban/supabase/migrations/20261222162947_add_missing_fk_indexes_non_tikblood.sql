-- Additive performance indexes for verified public-schema foreign keys.
-- Applied to production as migration version 20261222162947.
-- Tik Blood, Private access, and API protection are intentionally out of scope.
CREATE INDEX IF NOT EXISTS idx_chat_messages_user_id_fk ON public.chat_messages (user_id);
CREATE INDEX IF NOT EXISTS idx_direct_messages_recipient_id_fk ON public.direct_messages (recipient_id);
CREATE INDEX IF NOT EXISTS idx_user_blocks_blocked_id_fk ON public.user_blocks (blocked_id);
CREATE INDEX IF NOT EXISTS idx_user_reports_reported_id_fk ON public.user_reports (reported_id);
CREATE INDEX IF NOT EXISTS idx_duel_rooms_guest_id_fk ON public.duel_rooms (guest_id);
CREATE INDEX IF NOT EXISTS idx_duel_rooms_host_id_fk ON public.duel_rooms (host_id);
CREATE INDEX IF NOT EXISTS idx_duel_rooms_winner_id_fk ON public.duel_rooms (winner_id);
CREATE INDEX IF NOT EXISTS idx_bc_notifications_created_by_fk ON public.bc_notifications (created_by);
CREATE INDEX IF NOT EXISTS idx_bc_user_sanctions_created_by_fk ON public.bc_user_sanctions (created_by);
CREATE INDEX IF NOT EXISTS idx_bc_admin_audit_actor_id_fk ON public.bc_admin_audit (actor_id);
CREATE INDEX IF NOT EXISTS idx_duel_authority_winner_id_fk ON public.duel_authority (winner_id);
CREATE INDEX IF NOT EXISTS idx_duel_rewards_user_id_fk ON public.duel_rewards (user_id);
CREATE INDEX IF NOT EXISTS idx_bc_steel_rewards_user_id_fk ON public.bc_steel_rewards (user_id);
CREATE INDEX IF NOT EXISTS idx_bc_coin_inventory_item_id_fk ON public.bc_coin_inventory (item_id);
CREATE INDEX IF NOT EXISTS idx_bc_coin_equipment_item_id_fk ON public.bc_coin_equipment (item_id);
CREATE INDEX IF NOT EXISTS idx_bc_coin_case_openings_item_id_fk ON public.bc_coin_case_openings (item_id);
CREATE INDEX IF NOT EXISTS idx_bc_underground_boss_rewards_battle_id_fk ON public.bc_underground_boss_rewards (battle_id);
CREATE INDEX IF NOT EXISTS idx_bc_winter_wonder_claims_box_id_fk ON public.bc_winter_wonder_claims (box_id);
CREATE INDEX IF NOT EXISTS idx_bc_winter_wonder_box_collection_box_id_fk ON public.bc_winter_wonder_box_collection (box_id);
CREATE INDEX IF NOT EXISTS idx_bc_steel_wave_rewards_run_id_fk ON public.bc_steel_wave_rewards (run_id);
