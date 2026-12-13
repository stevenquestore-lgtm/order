const DICT = {
"Mission":"ЗАДАНИЕ","Cash":"ДЕНЬГИ","Respect":"РЕПУТАЦИЯ","Condition":"СОСТОЯНИЕ","Solmar Bay":"СОЛМАР-БЭЙ","Solmar Bay · Free Roam":"СОЛМАР-БЭЙ · СВОБОДНЫЙ РЕЖИМ","Free roam":"Свободный режим","Next job":"Следующее задание","Courier run":"Курьерский заказ","Story complete":"История завершена","Cold Package":"Холодный груз","Three Drops":"Три передачи","Last Light":"Последний свет","First Run":"Первый рейс","Harbor Lights":"Огни гавани","Job":"Заказ",
"Collect the crate from the marked corner.":"Заберите груз в отмеченном месте.","Then run it across town before the clock runs out.":"Доставьте его через весь город, пока не вышло время.","Crate secured — deliver it across town.":"Груз у вас. Доставьте его через город.","Deliver the crate to the drop across town.":"Отвезите груз в точку передачи на другом конце города.","Reach the pier with the crate.":"Доберитесь с грузом до пирса.","Hold the harbour until the heat clears.":"Скройтесь в гавани, пока полиция не потеряет след.","The harbour lights are behind you.":"Огни гавани остались позади.","Free roam — press C for courier work.":"Свободный режим. Нажмите C, чтобы взять заказ.","Collect the parcel at the marked corner.":"Заберите посылку в отмеченном месте.","Drop the parcel across town.":"Доставьте посылку через весь город.","Parcel up — clock is running.":"Посылка у вас. Время пошло.","Paid and clear.":"Оплата получена. Вы вне опасности.","Press C for another run.":"Нажмите C, чтобы взять новый заказ.","The parcel went cold.":"Посылка потеряна.","Another run is available shortly.":"Скоро появится новый заказ.","The job comes back around — stand by.":"Заказ скоро вернётся. Ожидайте.","Press C for a courier run while you wait.":"Пока ждёте, нажмите C для курьерского заказа.","The city is yours. Press C for a courier run.":"Город в вашем распоряжении. Нажмите C для нового заказа.","Catch your breath.":"Переведите дух.","The next job is close. Press C for a courier run.":"Скоро новое задание. Нажмите C для заказа.","The job slipped.":"Заказ сорван.","It comes back around.":"Скоро появится снова.","Nobody is watching. Yet.":"Пока никто не заметил.","Clear — keep holding.":"Чисто. Продолжайте ждать.","Back on the street.":"Вы снова на улице.","Saved.":"Сохранено.","Sound off.":"Звук выключен.","Sound on.":"Звук включён.","Solmar Bay. One last job.":"Солмар-Бэй. Последнее дело.","Welcome back to Solmar Bay.":"С возвращением в Солмар-Бэй.","Someone saw that.":"Вас заметили.","Nobody was watching.":"Никто не видел.","Shoved. Somebody is calling it in.":"Вы толкнули прохожего. Кто-то уже вызывает полицию.","Nothing but warm air.":"Удар пришёлся в пустоту.","You clipped someone. Keep moving.":"Вы задели прохожего. Продолжайте движение.","You just hit a cruiser.":"Вы врезались в полицейскую машину.","Courier run started.":"Курьерский заказ начат.","Finish the job you are on first.":"Сначала завершите текущее задание.","The dispatcher is quiet.":"Диспетчер пока молчит.","Job marker — walk into the ring.":"Метка задания. Войдите в отмеченную зону.","You made the harbour — hold until the heat dies.":"Вы добрались до гавани. Переждите, пока спадёт розыск.","The SBPD had the block closed. They took the cash in your pocket and let you walk.":"Полиция перекрыла квартал. У вас забрали деньги и отпустили.","The SBPD had the block closed before you cleared the lights.":"Полиция перекрыла квартал раньше, чем вы успели скрыться.","The clock ran out.":"Время вышло.","Drop-off":"Точка передачи","Pickup":"Забор груза","New Game":"НОВАЯ ИГРА","Continue":"ПРОДОЛЖИТЬ","Controls":"УПРАВЛЕНИЕ","Paused":"ПАУЗА","Resume":"ПРОДОЛЖИТЬ","Save":"СОХРАНИТЬ","Restart":"ЗАНОВО","Sound: On":"ЗВУК: ВКЛ","Sound: Off":"ЗВУК: ВЫКЛ","Quit to title":"В ГЛАВНОЕ МЕНЮ","Busted":"ПОЙМАНЫ","Walk It Off":"ВЕРНУТЬСЯ В ГОРОД","Keep Driving":"ПРОДОЛЖИТЬ ПОЕЗДКУ","Title Screen":"ГЛАВНОЕ МЕНЮ","No save yet":"СОХРАНЕНИЙ ПОКА НЕТ","Click New Game to enter the city":"Нажмите «Новая игра», чтобы войти в город","An original open-world crime story":"ИСТОРИЯ ОТКРЫТОГО МИРА","Last light on the coast":"ПОСЛЕДНИЙ СВЕТ НА ПОБЕРЕЖЬЕ","Solmar Bay keeps its own time.":"У Солмар-Бэй свои правила.","Explore Solmar Bay.":"Исследуйте Солмар-Бэй.","Kestrel GT":"Кестрел GT","Marlin 440":"Марлин 440","Coral Compact":"Корал Компакт","Vista Wagon":"Виста Универсал","Pelican Pickup":"Пикап Пеликан","Sandpiper Buggy":"Багги Сэндпайпер","SBPD Cruiser":"Патрульная машина","Car":"Автомобиль","an earlier session":"предыдущая сессия"
};
export function t(value){
 if(value==null)return '';
 const s=String(value);
 if(DICT[s])return DICT[s];
 let m;
 if((m=/^Mission (\d+) · (.+)$/.exec(s)))return 'ЗАДАНИЕ '+m[1]+' · '+t(m[2]);
 if((m=/^Mission (\d+) failed$/.exec(s)))return 'ЗАДАНИЕ '+m[1]+' ПРОВАЛЕНО';
 if((m=/^Mission (\d+) retry$/.exec(s)))return 'ПОВТОР ЗАДАНИЯ '+m[1];
 if((m=/^Mission (\d+) on ice$/.exec(s)))return 'ЗАДАНИЕ '+m[1]+' ОТЛОЖЕНО';
 if((m=/^Collect drop (\d) of 3\.$/.exec(s)))return 'Заберите посылку '+m[1]+' из 3.';
 if((m=/^The scanner is warm — (\d) stars?\.$/.exec(s)))return 'Полиция близко. Уровень розыска: '+m[1]+'/5.';
 if((m=/^Wanted (\d) — get to the harbour and hold\.$/.exec(s)))return 'Розыск: '+m[1]+'/5. Доберитесь до гавани и переждите.';
 if((m=/^Still (\d) stars? — stay in the light\.$/.exec(s)))return 'Розыск: '+m[1]+'/5. Оставайтесь в освещённой зоне.';
 if((m=/^(\d+) m to (?:the marker|go)\.$/.exec(s)))return 'До цели: '+m[1]+' м.';
 if((m=/^Drop (\d) of 3 — keep moving\.$/.exec(s)))return 'Передача '+m[1]+' из 3. Не останавливайтесь.';
 if((m=/^(.+) failed — (.+)$/.exec(s)))return 'Задание провалено: '+t(m[2]);
 if((m=/^(.+) complete — \+\$(\d+)$/.exec(s)))return 'Задание «'+t(m[1])+'» выполнено. Награда: 
 if((m=/^\+(\d+) respect$/.exec(s)))return '+'+m[1]+' к репутации';
 if((m=/^Courier run paid — \+\$(\d+)$/.exec(s)))return 'Курьерский заказ оплачен: +$'+m[1];
 if((m=/^(\d+)\/3 missions · \$(\d+) · (.+)$/.exec(s)))return 'Выполнено заданий: '+m[1]+'/3 · return 'Вы садитесь в автомобиль: '+t(m[1])+'.';
 if(s==='<kbd>E</kbd> Get out · <kbd>Space</kbd> handbrake · <kbd>H</kbd> horn')return '<kbd>E</kbd> Выйти · <kbd>Space</kbd> Ручной тормоз · <kbd>H</kbd> Сигнал';
 if(s.startsWith('<kbd>E</kbd> Take the '))return '<kbd>E</kbd> Сесть: '+t(s.slice(22));
 return s;
}
+m[2]+' · '+m[3];
 if((m=/^You take the (.+)\.$/.exec(s)))return 'Вы садитесь в автомобиль: '+t(m[1])+'.';
 if(s==='<kbd>E</kbd> Get out · <kbd>Space</kbd> handbrake · <kbd>H</kbd> horn')return '<kbd>E</kbd> Выйти · <kbd>Space</kbd> Ручной тормоз · <kbd>H</kbd> Сигнал';
 if(s.startsWith('<kbd>E</kbd> Take the '))return '<kbd>E</kbd> Сесть: '+t(s.slice(22));
 return s;
}
+m[2];
 if((m=/^\+(\d+) respect$/.exec(s)))return '+'+m[1]+' к репутации';
 if((m=/^Courier run paid — \+\$(\d+)$/.exec(s)))return 'Курьерский заказ оплачен: +$'+m[1];
 if((m=/^(\d+)\/3 missions · \$(\d+) · (.+)$/.exec(s)))return 'Выполнено заданий: '+m[1]+'/3 · return 'Вы садитесь в автомобиль: '+t(m[1])+'.';
 if(s==='<kbd>E</kbd> Get out · <kbd>Space</kbd> handbrake · <kbd>H</kbd> horn')return '<kbd>E</kbd> Выйти · <kbd>Space</kbd> Ручной тормоз · <kbd>H</kbd> Сигнал';
 if(s.startsWith('<kbd>E</kbd> Take the '))return '<kbd>E</kbd> Сесть: '+t(s.slice(22));
 return s;
}
+m[2]+' · '+m[3];
 if((m=/^You take the (.+)\.$/.exec(s)))return 'Вы садитесь в автомобиль: '+t(m[1])+'.';
 if(s==='<kbd>E</kbd> Get out · <kbd>Space</kbd> handbrake · <kbd>H</kbd> horn')return '<kbd>E</kbd> Выйти · <kbd>Space</kbd> Ручной тормоз · <kbd>H</kbd> Сигнал';
 if(s.startsWith('<kbd>E</kbd> Take the '))return '<kbd>E</kbd> Сесть: '+t(s.slice(22));
 return s;
}
