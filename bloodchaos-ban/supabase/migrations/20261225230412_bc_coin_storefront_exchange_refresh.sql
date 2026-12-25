-- BLOODCHAOS BCoin Exchange: expand the collectible storefront without changing balances or purchase rules.
insert into public.bc_coin_catalog
  (id,title,description,price,category,rarity,reward_type,active,max_per_user,sort_order)
values
  ('commander_crimson_frame','РАМКА КОМАНДИРА · CRIMSON','Алая рамка элитного подразделения с металлическими углами и красным свечением.',280,'profile','epic','collectible',true,1,8),
  ('commander_aurora_frame','РАМКА КОМАНДИРА · AURORA','Северное сияние вокруг профиля. Холодная бирюзовая легендарная серия.',360,'profile','legendary','collectible',true,1,9),
  ('commander_royal_frame','РАМКА КОМАНДИРА · ROYAL','Королевская фиолетовая рамка с короной командира.',420,'profile','legendary','collectible',true,1,11),
  ('hikari_rose_portrait','ХИКАРИ · ROSE','Коллекционный портрет Хикари в розовой цветочной серии. Предмет коллекции.',340,'characters','legendary','collectible',true,1,12),
  ('hikari_night_portrait','ХИКАРИ · NIGHT','Ночной портрет Хикари с лунным сиянием. Эпическая коллекция.',260,'characters','epic','collectible',true,1,13),
  ('emblem_dragon','ЭМБЛЕМА · DRAGON','Знак драконьего ордена для коллекции командира.',180,'collectible','epic','collectible',true,1,21),
  ('emblem_phoenix','ЭМБЛЕМА · PHOENIX','Легендарный знак феникса — символ возрождения и победы.',300,'collectible','legendary','collectible',true,1,22),
  ('emblem_raven','ЭМБЛЕМА · RAVEN','Сдержанная эмблема разведывательного подразделения.',140,'collectible','rare','collectible',true,1,23)
on conflict (id) do update set
  title=excluded.title,
  description=excluded.description,
  price=excluded.price,
  category=excluded.category,
  rarity=excluded.rarity,
  reward_type=excluded.reward_type,
  active=excluded.active,
  max_per_user=excluded.max_per_user,
  sort_order=excluded.sort_order;
