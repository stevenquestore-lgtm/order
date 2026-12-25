\set ON_ERROR_STOP on
CREATE TABLE public.bc_coin_catalog (
  id text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  price integer NOT NULL CHECK (price > 0),
  category text NOT NULL CHECK (category IN ('collectible','characters','holiday','profile')),
  rarity text NOT NULL CHECK (rarity IN ('rare','epic','legendary')),
  reward_type text NOT NULL DEFAULT 'collectible',
  active boolean NOT NULL DEFAULT true,
  max_per_user integer NOT NULL CHECK (max_per_user > 0),
  sort_order integer NOT NULL DEFAULT 0
);
INSERT INTO public.bc_coin_catalog
  (id,title,description,price,category,rarity,reward_type,active,max_per_user,sort_order)
VALUES
  ('commander_frost_frame','FROST','existing',260,'profile','epic','collectible',true,1,5),
  ('commander_ember_frame','EMBER','existing',320,'profile','legendary','collectible',true,1,6),
  ('commander_void_frame','VOID','existing',450,'profile','legendary','collectible',true,1,7),
  ('anime_gold','GOLD','existing',300,'characters','legendary','collectible',true,1,10),
  ('winter_frost_emblem','FROST EMBLEM','existing',120,'holiday','rare','collectible',true,1,20),
  ('commander_gold_frame','GOLD FRAME','existing',220,'profile','epic','collectible',true,1,30),
  ('winter_snow_globe','SNOW GLOBE','existing',160,'holiday','rare','collectible',true,1,40);

\i bloodchaos-ban/supabase/migrations/20261226190000_bc_coin_storefront_exchange_refresh.sql

DO $$
DECLARE
  total_count integer;
  new_count integer;
  profile_count integer;
  character_count integer;
  emblem_count integer;
BEGIN
  SELECT count(*) INTO total_count FROM public.bc_coin_catalog;
  SELECT count(*) INTO new_count FROM public.bc_coin_catalog WHERE id IN (
    'commander_crimson_frame','commander_aurora_frame','commander_royal_frame',
    'hikari_rose_portrait','hikari_night_portrait','emblem_dragon','emblem_phoenix','emblem_raven'
  );
  SELECT count(*) INTO profile_count FROM public.bc_coin_catalog WHERE id IN ('commander_crimson_frame','commander_aurora_frame','commander_royal_frame') AND category='profile' AND active;
  SELECT count(*) INTO character_count FROM public.bc_coin_catalog WHERE id IN ('hikari_rose_portrait','hikari_night_portrait') AND category='characters' AND active;
  SELECT count(*) INTO emblem_count FROM public.bc_coin_catalog WHERE id IN ('emblem_dragon','emblem_phoenix','emblem_raven') AND category='collectible' AND active;
  IF total_count <> 15 OR new_count <> 8 OR profile_count <> 3 OR character_count <> 2 OR emblem_count <> 3 THEN
    RAISE EXCEPTION 'BCoin catalog seed mismatch: total %, new %, profile %, characters %, emblems %', total_count,new_count,profile_count,character_count,emblem_count;
  END IF;
  IF EXISTS (SELECT 1 FROM public.bc_coin_catalog WHERE price <= 0 OR max_per_user <> 1) THEN
    RAISE EXCEPTION 'BCoin catalog seed has invalid price or purchase limit';
  END IF;
  IF (SELECT count(*) FROM public.bc_coin_catalog WHERE id IN ('commander_frost_frame','commander_ember_frame','commander_void_frame','anime_gold','winter_frost_emblem','commander_gold_frame','winter_snow_globe')) <> 7 THEN
    RAISE EXCEPTION 'Existing BCoin catalog entries were not preserved';
  END IF;
END $$;

-- Replaying the migration must update the same eight IDs, not duplicate rows.
\i bloodchaos-ban/supabase/migrations/20261226190000_bc_coin_storefront_exchange_refresh.sql
DO $$
BEGIN
  IF (SELECT count(*) FROM public.bc_coin_catalog) <> 15 THEN
    RAISE EXCEPTION 'BCoin catalog migration is not idempotent';
  END IF;
END $$;
