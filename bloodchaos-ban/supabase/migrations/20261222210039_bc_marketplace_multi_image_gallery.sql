alter table public.bc_market_products
  add column if not exists image_urls jsonb not null default '[]'::jsonb,
  add column if not exists image_paths jsonb not null default '[]'::jsonb;
update public.bc_market_products
set image_urls = case when image_url is not null and image_url <> '' then jsonb_build_array(image_url) else '[]'::jsonb end,
    image_paths = case when image_path is not null and image_path <> '' then jsonb_build_array(image_path) else '[]'::jsonb end
where image_urls = '[]'::jsonb and image_paths = '[]'::jsonb;
alter table public.bc_market_products
  add constraint bc_market_products_image_urls_array_check check (jsonb_typeof(image_urls) = 'array' and jsonb_array_length(image_urls) <= 12),
  add constraint bc_market_products_image_paths_array_check check (jsonb_typeof(image_paths) = 'array' and jsonb_array_length(image_paths) <= 12);
