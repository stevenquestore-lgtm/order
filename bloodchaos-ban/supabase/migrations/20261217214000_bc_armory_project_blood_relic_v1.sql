CREATE OR REPLACE FUNCTION public.bc_armory_action(p_action text DEFAULT 'load'::text, p_kit_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 u uuid:=auth.uid(); a text:=lower(coalesce(p_action,'load')); k text:=lower(coalesce(p_kit_id,'')); s public.bc_command_center_state%rowtype;
 catalog jsonb:=jsonb_build_array(
 jsonb_build_object('id','bp01','operationId','op01','name','ПЕРЕХВАТЧИК СИГНАЛА','rarity','common','rarityLabel','ОБЫЧНЫЙ','description','Схема компактного анализатора частот.'),
 jsonb_build_object('id','bp02','operationId','op02','name','ПОЛИГОННЫЙ ПРИЦЕЛ','rarity','rare','rarityLabel','РЕДКИЙ','description','Оптический модуль для точного наведения.'),
 jsonb_build_object('id','bp03','operationId','op03','name','ШИФРОВАЛЬНЫЙ КЛЮЧ','rarity','epic','rarityLabel','ЭПИЧЕСКИЙ','description','Ключ к закрытым разведывательным протоколам.'),
 jsonb_build_object('id','bp04','operationId','op04','name','УСИЛЕННЫЙ ЗАТВОР','rarity','common','rarityLabel','ОБЫЧНЫЙ','description','Чертёж усиленного оружейного механизма.'),
 jsonb_build_object('id','bp05','operationId','op05','name','БАЛЛИСТИЧЕСКИЙ КОМПЕНСАТОР','rarity','rare','rarityLabel','РЕДКИЙ','description','Стабилизатор тяжёлых боевых модулей.'),
 jsonb_build_object('id','bp06','operationId','op06','name','ТАКТИЧЕСКИЙ ЭНЕРГОБЛОК','rarity','epic','rarityLabel','ЭПИЧЕСКИЙ','description','Энергоузел штурмового комплекта.'),
 jsonb_build_object('id','bp07','operationId','op07','name','БРОНЕПАНЕЛЬ СТРАЖА','rarity','rare','rarityLabel','РЕДКИЙ','description','Сегмент композитной защиты босса-стража.'),
 jsonb_build_object('id','bp08','operationId','op08','name','ЯДРО АВТОНОМНОСТИ','rarity','epic','rarityLabel','ЭПИЧЕСКИЙ','description','Схема автономного питания экипировки.'),
 jsonb_build_object('id','bp09','operationId','op09','name','ПЕЧАТЬ БУНКЕРА','rarity','legendary','rarityLabel','ЛЕГЕНДАРНЫЙ','description','Редчайшая печать из глубинного хранилища.'),
 jsonb_build_object('id','bp10','operationId','op10','name','ПРОТОКОЛ BLOOD','rarity','mythic','rarityLabel','МИФИЧЕСКИЙ','description','Финальный чертёж проекта BLOODCHAOS.'),
 jsonb_build_object('id','bp11','operationId','mastery','name','АРХИТЕКТУРНЫЙ ЧЕРТЁЖ','rarity','mythic','rarityLabel','МИФИЧЕСКИЙ','description','Уникальная схема за полное развитие пяти отделов.'),
 jsonb_build_object('id','bp12','operationId','project_blood_campaign','name','РЕЛИКВИЯ КРОВАВОГО ЯДРА','rarity','mythic','rarityLabel','МИФИЧЕСКИЙ','description','Секретный чертёж, выдаваемый только за победу в финальной операции PROJECT BLOOD.'));
begin
 if u is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 perform 1 from public.profiles p where p.id=u for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(u) on conflict(user_id) do nothing;
 select * into s from public.bc_command_center_state where user_id=u for update;
 if a='equip' then
  if k not in ('recon_kit','assault_kit','warden_kit') then raise exception 'Неизвестный комплект.'; end if;
  if coalesce(s.unlocked_kits,'{}'::jsonb)->>k is distinct from 'true' then raise exception 'Сначала собери все чертежи комплекта.'; end if;
  update public.bc_command_center_state set equipped_kit=k,updated_at=clock_timestamp() where user_id=u returning * into s;
 elsif a='unequip' then
  update public.bc_command_center_state set equipped_kit=null,updated_at=clock_timestamp() where user_id=u returning * into s;
 elsif a<>'load' then raise exception 'Неизвестное действие архива.'; end if;
 return jsonb_build_object('blueprints',catalog,'inventory',coalesce(s.blueprint_inventory,'[]'::jsonb),'unlockedKits',coalesce(s.unlocked_kits,'{}'::jsonb),'equippedKit',s.equipped_kit,
 'kits',jsonb_build_array(
 jsonb_build_object('id','recon_kit','name','РАЗВЕДЧИК','subtitle','RECON KIT','description','+10% BCOIN за операции 01–03 · +15% урона Стражу архива · +10% награды Шифровой комнаты · +1 попытка в каждом ежедневном испытании.','requires',jsonb_build_array('bp01','bp02','bp03')),
 jsonb_build_object('id','assault_kit','name','ШТУРМОВИК','subtitle','ASSAULT KIT','description','+10% BCOIN за операции 04–06 · +15% урона Сборщику · +10% награды Запечатанного архива · +1 BC за верный ответ.','requires',jsonb_build_array('bp04','bp05','bp06')),
 jsonb_build_object('id','warden_kit','name','СТРАЖ','subtitle','WARDEN KIT','description','+10% BCOIN за операции 07–10 · +15% урона Ядру · −15% входящего урона в боях с боссами · +10% награды Ядра бункера · +2 BC к дневному бонусу.','requires',jsonb_build_array('bp07','bp08','bp09','bp10'))));
end;$function$

revoke all on function public.bc_armory_action(text,text) from public,anon;
grant execute on function public.bc_armory_action(text,text) to authenticated;
