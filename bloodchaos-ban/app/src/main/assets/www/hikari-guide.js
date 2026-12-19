/* HIKARI 2.0 · contextual guide, mission tutor and safe voice navigation */
(()=>{'use strict';
 const sections=[
  {id:'home',label:'Главная',aliases:['главная','главную','домой','штаб'],summary:'Главный экран штаба и быстрый доступ к разделам.',explain:'Главная — стартовый экран BLOODCHAOS. Отсюда переходи в «Игры», BCOIN CENTRAL, витрину, профиль, ONLINE, музыку и системные инструменты.',steps:['Выбери раздел в основной навигации.','Для игровых режимов открой «Игры».','Для BCoin и серверных игровых систем открой BCOIN CENTRAL.','Для аккаунта и сетевых функций открой ONLINE.']},
  {id:'games',label:'Игры',aliases:['игры','игру','аркада','тир','викторина','steel arena','стальная арена','казино'],summary:'Аркадные мини-игры, тактическая викторина и Steel Arena.',explain:'В аркаде есть тир, тактическая викторина, трёхмерная Steel Arena и BLOOD CASINO с виртуальными жетонами. Тир проверяет меткость и распознавание целей; викторина — тактику; Steel Arena — управление танком и выполнение боевых задач.',steps:['Для быстрой тренировки открой «Тир: приоритетные цели».','Для проверки знаний открой «Классы и тактика» и начни викторину.','Для 3D-боя нажми «Запустить Стальную арену», выбери машину, режим, карту и погоду.','Перед началом операции проверь управление и цель миссии.']},
  {id:'missions',label:'Цели командира',aliases:['цели командира','миссии','миссию','задания','задание','ежедневные задания','ежедневные миссии'],summary:'Локальные цели и статистика выполнения мини-игр.',explain:'«Цели командира» показывает задания, связанные со статистикой мини-игр на устройстве. Это отдельный экран от серверных заданий BCOIN CENTRAL. Сверяй статус на самой карточке; не считай локальный результат подтверждённой серверной наградой.',steps:['Открой карточку нужного задания и прочитай условие.','Перейди в указанный игровой режим.','Заверши полноценную сессию, а не просто открой игру.','Вернись к целям и проверь, обновился ли статус.']},
  {id:'market',label:'Маркет',aliases:['маркет','магазин','предложения'],summary:'Каталог предложений проекта.',explain:'Маркет показывает предложения и условия получения. Перед оплатой проверь название, стоимость, состав и способ выдачи. Хикари не совершает покупки от твоего имени.',steps:['Открой карточку предложения.','Проверь цену и что входит в набор.','Подтверждай покупку только сам.','После операции проверь инвентарь и историю.']},
  {id:'bcoin-central',label:'BCOIN CENTRAL',aliases:['bcoin central','blood central','блад централ','блуд централ','би коин централ','центр bcoin'],summary:'Единый центр BCoin, заданий, базы, UNDERGROUND и сюжетных систем.',explain:'BCOIN CENTRAL объединяет сезонные награды, ежедневные и недельные задания, COMMAND CENTER, BCOIN UNDERGROUND, командирскую тренировку, недельный экзамен и историю наград. BCoin — основная валюта проекта; сплав, данные и энергоячейки в COMMAND CENTER — отдельные ресурсы развития базы.',steps:['Открой BCOIN CENTRAL и дождись загрузки нужной панели.','Для базы выбери COMMAND CENTER.','Для секретных операций, комнат и боссов открой UNDERGROUND.','Для ежедневных логических заданий открой «Задания командира» → «Тренировка».','Перед повторной попыткой получения награды проверь её статус и баланс.']},
  {id:'wallet',label:'Кошелёк BCoin',aliases:['кошелёк','баланс','баланс bcoin'],summary:'Баланс, начисления, расходы и инвентарь командира в едином серверном кошельке.',explain:'Кошелёк BCOIN CENTRAL показывает подтверждённый сервером баланс BCoin, суммарно заработанные и потраченные монеты, дневные начисления и количество предметов. Подробный журнал операций не загружается в приложение.',steps:['Открой BCOIN CENTRAL → «КОШЕЛЁК».','Проверь статус подключения счёта и текущий баланс.','Сверь суммарные начисления, расходы и количество предметов.','Если данные устарели, нажми «ОБНОВИТЬ ДАННЫЕ» и дождись статуса подключения.','Не повторяй покупку или получение награды, пока не убедился, что сервер подтвердил результат.']},
  {id:'winter-wonder',label:'WINTER WONDER · ПОДАРКИ',aliases:['winter wonder','новогодние подарки','зимняя коллекция','коллекция подарков','подарки'],summary:'Новогодние подарки, коллекция из десяти коробок и подтверждение серверных наград.',explain:'WINTER WONDER выдаёт подарки только после подтверждения сервером. Если связь оборвалась, статус может быть неизвестен: кнопка «ПОВТОРИТЬ ПРОВЕРКУ» повторяет тот же запрос, а не создаёт новую выдачу. После подтверждения проверь коллекцию и обновлённый баланс кошелька.',steps:['Открой кнопку «КОЛЛЕКЦИЯ» в зимнем блоке.','Посмотри найденные коробки и расписание событий.','После открытия подарка дождись сообщения «ПОДАРОК ПОДТВЕРЖДЁН СЕРВЕРОМ».','Если появилось «ПОВТОРИТЬ ПРОВЕРКУ», нажми один раз и дождись ответа.','После подтверждения проверь коллекцию и баланс BCoin.']},
  {id:'command-center',label:'COMMAND CENTER',aliases:['command center','командный центр','командный центр базы','база','штаб базы'],summary:'Развитие личной базы, пять отделов, исследования и PROJECT BLOOD.',explain:'COMMAND CENTER — отдельная система развития базы. В ней есть ежедневные поставки, операции пяти отделов, недельные контракты, пять отделов, исследования, оборона и снаряжение, PROJECT BLOOD, мастерство и рубежи базы. Ресурсы базы: сплав, данные и энергоячейки.',steps:['Забери доступные ежедневные поставки, если условия выполнены.','Посмотри операции отделов и недельные контракты.','Выбери отдел по текущей цели: разведка усиливает научные отчёты; лаборатория снижает расход данных; арсенал — сплава; логистика повышает ежедневную поставку сплава; безопасность снижает расход энергии и открывает оборонные технологии.','Проверяй требования и цену исследования до запуска.','Продвигайся по рубежам и открывай PROJECT BLOOD по условиям кампании.']},
  {id:'command-center-operations',label:'Операции COMMAND CENTER',aliases:['операции отделов','операции пяти отделов'],summary:'Пять ежедневных поручений: разведка, лаборатория, арсенал, логистика и безопасность.',explain:'Каждое поручение засчитывается только после реального действия в игре и серверной проверки. Разведка — найти секретный предмет в UNDERGROUND; лаборатория — завершить и забрать новую технологию; арсенал — победить босса; логистика — завершить операцию UNDERGROUND и подтвердить её награду; безопасность — успешно отразить ежедневную тревогу. Награда выдаётся ресурсами базы: сплавом, данными и энергоячейками, это не BCoin. Каждое поручение можно получить один раз за серверный день; каждая пятая выдача добавляет бонус ресурсов.',steps:['Открой COMMAND CENTER → «Операции».','Выбери карточку отдела и прочитай её условие и прогресс.','Выполни соответствующее действие в игре сегодня.','Вернись в COMMAND CENTER и дождись серверного обновления прогресса.','Нажми «ЗАБРАТЬ» один раз и проверь ресурсы базы. Если ответ завис, используй «ПОВТОРИТЬ ПРОВЕРКУ» и затем сверь статус.']},
  {id:'command-center-departments',label:'Отделы COMMAND CENTER',aliases:['отделы штаба','пять отделов','развитие отделов'],summary:'Пять подразделений базы и их постоянные эффекты.',explain:'Разведка увеличивает данные в ежедневном научном отчёте; лаборатория снижает стоимость улучшений по данным; арсенал снижает стоимость по сплаву; логистика повышает ежедневную поставку сплава; безопасность снижает расход энергоячеек и открывает оборонные технологии. Каждый отдел развивается отдельно.',steps:['Открой COMMAND CENTER → «Отделы штаба».','Сравни уровень и эффект каждого отдела.','Выбери улучшение, учитывая нехватку ресурсов и долгосрочную цель.','Перед подтверждением проверь стоимость сплава, данных и энергоячеек.']},
  {id:'command-center-research',label:'Исследования COMMAND CENTER',aliases:['исследования','лабораторию','исследовательский центр'],summary:'Технологические проекты и постоянные улучшения базы.',explain:'В исследовательском центре отображаются открытые, закрытые и активные технологии. Доступ зависит от уровня соответствующего отдела и ресурсов. Запущенное исследование может иметь таймер; после его завершения нужно забрать результат в самой панели.',steps:['Открой COMMAND CENTER → «Лаборатория».','Выбери технологию и проверь требуемый уровень отдела.','Сверь стоимость ресурсов и эффект технологии.','После запуска следи за таймером.','Когда исследование завершится, вернись и забери результат.']},
  {id:'command-center-defense',label:'Оборона COMMAND CENTER',aliases:['оборону','оборона','оборонный периметр','снаряжение'],summary:'Оборонные модули и архив чертежей.',explain:'Оборонный периметр содержит модули защиты и ежедневные события тревоги. Архив снаряжения хранит чертежи и постоянные комплекты. Доступность конкретного модуля зависит от состояния базы и требований системы.',steps:['Открой COMMAND CENTER → «Оборона и снаряжение».','Проверь активные модули и требования следующего улучшения.','Изучи чертёж и бонус комплекта до подтверждения действия.','Проверь результат после серверного ответа.']},
  {id:'underground',label:'BCOIN UNDERGROUND',aliases:['underground','андеграунд','подземелье','бункер','операции бункера','секретные операции'],summary:'Десять секретных операций, боссы, комнаты, сюжет и досье.',explain:'UNDERGROUND — одиночная кампания из десяти операций. Здесь выбирается сложность: нормально, сложно или кошмар. Отдельные вкладки ведут к операциям, пошаговым боям с боссами, запечатанным комнатам, сюжету и секретному досье. Комнаты открываются по требованиям, затем нужно исследовать все объекты.',steps:['Выбери сложность кампании.','Открой вкладку «Операции» и посмотри условие следующей операции.','Для босса перейди во вкладку «Боссы», выбери доступного противника и начни бой.','В бою следи за здоровьем, энергией и журналом ходов; используй доступные действия по ситуации.','В «Комнатах» открой доступный сектор и обыщи каждый объект.','После сбора улик изучай сюжет и досье.']},
  {id:'underground-bosses',label:'Боссы UNDERGROUND',aliases:['боссы бункера','босс бункера'],summary:'Пошаговые серверные бои с боссами подземного комплекса.',explain:'Битвы с боссами проходят по ходам и подтверждаются сервером. Следи за своим здоровьем, здоровьем противника, энергией и журналом боя. Действие недоступно, если не хватает энергии или босс ещё закрыт. После победы проверь результат и статус награды.',steps:['Открой UNDERGROUND → «Боссы».','Выбери босса со статусом «Начать бой».','Перед каждым ходом проверь здоровье и энергию.','Выбирай доступное боевое действие и читай результат хода.','После победы проверь, подтверждена ли победа, и только затем рассматривай получение награды.']},
  {id:'underground-rooms',label:'Комнаты UNDERGROUND',aliases:['запечатанные комнаты','комнаты бункера'],summary:'Запечатанные сектора и поиск скрытых объектов.',explain:'Комнаты открываются по требованиям предыдущих операций. Внутри каждого сектора есть несколько объектов. Изучи каждый доступный объект; когда весь сектор исследован, появится возможность подтвердить награду или перейти дальше.',steps:['Открой UNDERGROUND → «Комнаты».','Выбери сектор со статусом «Исследовать».','Нажми «Обыскать» у каждого ещё не найденного объекта.','Используй найденные подсказки для терминалов и сюжетных загадок.','Когда все объекты найдены, проверь статус тайника.']},
  {id:'underground-story',label:'Сюжет UNDERGROUND',aliases:['сюжет бункера','история бункера'],summary:'Сюжетные записи подземного комплекса.',explain:'Сюжетная вкладка собирает историю комплекса и открывается по мере выполнения операций и исследования комнат. Читай записи последовательно: они дают контекст к секретному досье и PROJECT BLOOD.',steps:['Открой UNDERGROUND → «Сюжет».','Читай доступные записи по порядку.','Если следующая запись закрыта, вернись к условиям операций и комнат.','Сопоставляй сюжетные сведения с найденными документами.']},
  {id:'underground-dossier',label:'Досье UNDERGROUND',aliases:['досье','секретное досье'],summary:'Коллекция документов комплекса и секретная концовка.',explain:'Досье собирает документы комплекса. Часть материалов открывается после операций, исследования комнат и сбора улик. Сверяй счётчик коллекции и требования следующего файла.',steps:['Открой UNDERGROUND → «Досье».','Проверь, какие материалы уже открыты.','Если запись закрыта, прочитай указанное требование.','Продолжай операции и исследование комнат, затем вернись к досье.']},
  {id:'weekly-contracts',label:'Контракты командира',aliases:['контракты','недельные контракты','ежедневные контракты'],summary:'Серверные ежедневные и недельные задания командира.',explain:'Контракты командира содержат ежедневные и недельные задачи. В карточке показываются прогресс, оставшееся условие, место выполнения и статус получения. Некоторые карточки дают быстрый переход к тиру, викторине, дуэлям или Steel Arena.',steps:['Открой BCOIN CENTRAL → «Контракты командира».','Выбери карточку и прочитай условие, прогресс и срок обновления.','Используй указанный переход к нужному игровому режиму.','После выполнения вернись и проверь серверный прогресс.','Не отправляй повторный запрос получения, если статус уже «Получено».']},
  {id:'training',label:'Командирская тренировка',aliases:['тренировка','командирская тренировка','логика','криптография','тактика','ежедневная тренировка'],summary:'Три ежедневных интеллектуальных испытания.',explain:'Тренировка состоит из трёх испытаний: логика, криптография и тактика. На каждое даётся до двух попыток. За правильные ответы начисляется BCoin; закрытие всех трёх даёт дополнительный бонус. Перед ответом внимательно прочитай вопрос и объяснение.',steps:['Открой BCOIN CENTRAL → «Задания командира» → «Тренировка».','Прочитай условие первого испытания.','Выбери один вариант ответа и дождись серверного подтверждения.','Если ответ неверный, используй оставшуюся попытку после повторного анализа.','Повтори для остальных двух испытаний и проверь общий статус.']},
  {id:'weekly-exam',label:'Недельный экзамен',aliases:['недельный экзамен','экзамен','экзамен командира'],summary:'Пять вопросов на логику, криптографию и тактику.',explain:'Недельный экзамен содержит пять вопросов. Для успешного результата требуется минимум четыре правильных ответа. Предусмотрено не более двух попыток за неделю; статус и доступность повтора показывает сама карточка экзамена.',steps:['Открой BCOIN CENTRAL → «Задания командира» → «Недельный экзамен».','Читайте каждый вопрос и все варианты целиком.','Выбирай ответ после анализа, а не наугад.','После завершения проверь итог и доступность второй попытки.']},
  {id:'project-blood',label:'PROJECT BLOOD',aliases:['project blood','проект блуд','проект blood','секретная кампания','кампания'],summary:'Сюжетная кампания из пяти фаз и расследование происхождения сигнала.',explain:'PROJECT BLOOD проходит пять фаз: собрать три уникальных фрагмента сигнала в UNDERGROUND; завершить три исследования COMMAND CENTER; выполнить операции всех пяти отделов; победить трёх боссов UNDERGROUND; завершить финальную операцию и разобраться с источником сигнала. В фазах встречаются сюжетные выборы — внимательно читай последствия каждого решения.',steps:['Открой COMMAND CENTER → PROJECT BLOOD.','Посмотри текущую фазу и точное условие прогресса.','Выполняй требуемые действия в соответствующих системах: UNDERGROUND, исследованиях, отделах или боях с боссами.','Вернись в кампанию и проверь, засчитана ли фаза.','В финале прочитай описание двух вариантов решения до подтверждения выбора.']},
  {id:'investigation',label:'Расследование PROJECT BLOOD',aliases:['расследование','комнаты расследования','отсек обслуживания','наблюдательный архив','камера истоков'],summary:'Три исследовательские комнаты и поиск объектов.',explain:'Расследование открывает комнаты по мере продвижения кампании. В отсеке обслуживания, наблюдательном архиве и камере истоков нужно изучать терминалы, карты, блоки и контейнеры. Выбирай объект, читай описание и выполняй действие поиска или ввода кода, когда оно доступно.',steps:['Открой PROJECT BLOOD и перейди к расследованию.','Выбери доступную комнату.','Осмотри все три объекта в секторе.','Если терминал просит код, сначала найди подсказки в комнате и досье.','Собери все улики и проверь статус открытия доски расследования.']},
  {id:'investigation-board',label:'Доска расследования',aliases:['доска расследования','доска улик','улики','подозреваемые'],summary:'Связи между фотографиями, документами и подозреваемыми.',explain:'Доска расследования открывается после прохождения кампании и сбора шести секретных улик. На ней сопоставляются фотографии, документы и подозреваемые. Нужно выбирать подходящие карточки и подтверждать логические связи, а не просто собирать все карточки подряд.',steps:['Заверши PROJECT BLOOD и собери шесть секретных улик.','Открой доску расследования.','Прочитай описание каждой фотографии, документа и подозреваемого.','Для каждого вопроса выбери доказательства, которые подтверждают связь.','Проверь подтверждённые связи и заверши раскрытие материалов.']},
  {id:'bcoins',label:'Витрина',aliases:['витрина','витрину','bcoin','бкоин','монеты','баланс','кейсы','инвентарь'],summary:'Баланс BCoin, предложения, предметы и история операций.',explain:'Витрина показывает баланс BCoin, каталог и доступные игровые предметы. После покупки или получения награды сервер должен подтвердить операцию. Если экран завис, не повторяй трату вслепую: сначала обнови баланс и проверь инвентарь.',steps:['Сначала проверь баланс BCoin.','Открой карточку предмета и внимательно прочитай стоимость и условия.','Подтверждай операцию один раз.','После ответа сервера проверь баланс и инвентарь.','Если был тайм-аут, обнови данные и проверь, завершилась ли первая операция.']},
  {id:'online',label:'ONLINE',aliases:['online','онлайн','чат','дуэль','аккаунт','личные сообщения'],summary:'Вход в аккаунт, игроки, чаты и сетевые дуэли.',explain:'ONLINE отвечает за аккаунт и сетевые функции: профиль, общий чат, личные сообщения и дуэли. Для серверного прогресса нужен вход и доступ к сети.',steps:['Проверь, что вход выполнен.','Для общего чата выбери комнату.','Для личного сообщения выбери игрока.','Для дуэли создай комнату или подключись к сопернику.']},
  {id:'profile',label:'Профиль',aliases:['профиль','мой профиль','эмблема','ник','позывной'],summary:'Данные командира, эмблема и достижения.',explain:'Профиль показывает данные командира и его коллекции. После изменения дождись подтверждения сохранения; не очищай данные приложения для исправления обычной ошибки отображения.',steps:['Проверь позывной и эмблему.','Открой блок достижений или сезонных предметов.','После изменения дождись статуса сохранения.']},
  {id:'system',label:'Система',aliases:['система','систему','настройки','диагностика','уведомления','ошибка приложения'],summary:'Настройки приложения и диагностика.',explain:'Системный раздел содержит настройки и диагностические сведения. Для разбора сбоя сохрани точный текст ошибки и отметь, включён ли внешний VPN. Не очищай данные и не переустанавливай приложение ради первичной диагностики.',steps:['Открой «Система».','Запусти диагностику, если она доступна.','Сохрани точный текст ошибки и состояние VPN.','Не очищай хранилище и не удаляй приложение без отдельной причины.']},
  {id:'music',label:'BLOODCHAOS MUSIC',aliases:['музыка','музыку','bloodchaos music','плеер','трек','песня'],summary:'Музыкальная библиотека и управление воспроизведением.',explain:'В музыкальном разделе выбирай треки, управляй воспроизведением и громкостью. Если один трек не запускается, проверь другой и сохрани текст ошибки.',steps:['Выбери трек из списка.','Нажми воспроизведение.','Используй паузу, следующий трек и громкость.','Если файл не играет, попробуй другой трек.']},
  {id:'tikblood',label:'TIK BLOOD',aliases:['tik blood','тик блуд','тикблуд','лента видео','видео'],summary:'Лента коротких видеороликов с подгрузкой новых партий.',explain:'TIK BLOOD загружает ролики партиями и запоминает просмотренные видео на устройстве. Это не архив из тысяч MP4 внутри APK: новые клипы подгружаются по мере просмотра.',steps:['Открой TIK BLOOD и дождись первого ролика.','Используй кнопки плеера для управления.','Если ролик завис, дождись автоматической повторной попытки.','При повторном сбое запиши, включён ли внешний VPN и какой текст ошибки появился.']},
  {id:'pet',label:'ХИКАРИ',aliases:['хикари','hikari','голосовой помощник','проводник'],summary:'Голосовой помощник, учитель и проводник по BLOODCHAOS.',explain:'Хикари понимает текущий раздел, может объяснить его, показать последовательность действий и перейти к поддерживаемым экранам по голосовой команде. Она не тратит BCoin, не забирает награды и не меняет настройки без твоего действия.',steps:['Нажми «Говорить с Хикари» и произнеси команду или вопрос.','Скажи «объясни этот раздел» или «проведи меня по шагам».','Для перехода скажи, например, «открой BCOIN CENTRAL», «открой бункер» или «открой Steel Arena».','Для игрового действия сначала попроси объяснить условия; подтверждение остаётся за тобой.']},
  {id:'cluster-ban',label:'Кластерный бан',aliases:['кластерный бан','cluster ban','vpn','фильтр','кластеры'],summary:'Отдельный VPN-фильтр для сетевого трафика Tanks Blitz.',explain:'Кластерный бан — отдельный сетевой инструмент для Tanks Blitz, а не обязательная часть входа в BLOODCHAOS. Android обычно разрешает только один активный VPN-интерфейс. Не запускай два VPN-туннеля одновременно.',steps:['Проверь, какой VPN активен в Android.','Если используешь внешний VPN, не запускай второй VPN-туннель одновременно.','Проверяй вход в BLOODCHAOS отдельно от фильтра.','Для сбоя запиши состояние VPN и точный текст ошибки.']},
  {id:'ai',label:'BLOOD AI',aliases:['blood ai','блад аи','искусственный интеллект'],summary:'Текстовый AI-раздел.',explain:'BLOOD AI — отдельный AI-раздел. Хикари может передавать ему контекст текущего экрана, чтобы ответы были связаны с открытым разделом.',steps:['Открой BLOOD AI.','Задай вопрос конкретно.','Не отправляй пароли, коды подтверждения или приватные ключи.']}
 ];
 const normalise=value=>String(value||'').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim();
 const byId=id=>document.getElementById(id);
 function isVisible(el){
  if(!el||el.hidden||el.getAttribute?.('aria-hidden')==='true'||el.closest?.('[hidden],.hidden,details:not([open])'))return false;
  try{const style=typeof getComputedStyle==='function'?getComputedStyle(el):null;if(style&&(style.display==='none'||style.visibility==='hidden'))return false}catch(e){}
  return true;
 }
 function cleanText(el,max=500){
  return el?String(el.innerText||el.textContent||'').replace(/\s+/g,' ').trim().slice(0,max):'';
 }
 function inViewport(el){
  if(!isVisible(el))return false;
  try{const r=el.getBoundingClientRect(),height=Number(window.innerHeight)||900;return r.bottom>0&&r.top<height}catch(e){return true}
 }
 function closestPanel(candidates){
  const visible=candidates.map(([id,sectionId])=>({el:byId(id),section:sections.find(x=>x.id===sectionId)})).filter(x=>x.el&&x.section&&isVisible(x.el));
  if(!visible.length)return null;
  const active=document.activeElement;
  const focused=visible.find(x=>x.el.contains?.(active));if(focused)return focused;
  const height=Number(window.innerHeight)||900;
  const inView=visible.map(x=>{let top=0,bottom=height;try{const r=x.el.getBoundingClientRect();top=r.top;bottom=r.bottom}catch(e){}return {...x,top,bottom}}).filter(x=>x.bottom>0&&x.top<height);
  if(!inView.length)return visible[0];
  return inView.sort((a,b)=>Math.abs(a.top-110)-Math.abs(b.top-110))[0];
 }
 function current(){
  const tab=document.querySelector('.tab.active[data-tab]');
  const topId=tab?.dataset.tab||'home';
  const root=topId==='home'?byId('homeDashboard'):byId(topId);
  let section=sections.find(x=>x.id===topId)||sections[0],panel=null;
  if(topId==='bcoin-central'){
   const boardPanel=root?.querySelector('.bc-pbb-panel'),investigationPanel=root?.querySelector('.bc-pbi-panel');
   if(inViewport(boardPanel)){section=sections.find(x=>x.id==='investigation-board')||section;panel=boardPanel}
   else if(inViewport(investigationPanel)){section=sections.find(x=>x.id==='investigation')||section;panel=investigationPanel}
   const selectedU2=root?.querySelector('[data-u2-tab][aria-selected="true"]');
   if(!panel&&selectedU2&&inViewport(byId('bcUnderground'))){
    const id=selectedU2.getAttribute('data-u2-tab');
    const map={operations:'underground',bosses:'underground-bosses',rooms:'underground-rooms',story:'underground-story',dossier:'underground-dossier'};
    section=sections.find(x=>x.id===map[id])||section;panel=byId('bcUnderground');
   }else if(!panel){
    const chosen=closestPanel([
     ['bcCentralWalletPanel','wallet'],
     
     ['bcCommanderTraining','training'],
     ['bcCommanderWeeklyExam','weekly-exam'],
     ['bcCentralContracts','weekly-contracts'],
     ['bcCcProjectBloodCampaign','project-blood'],
     ['bcCcResearch','command-center-research'],
     ['bcCcDefense','command-center-defense'],
     ['bcCcDepartmentOps','command-center-operations'],
     ['bcCcDepartments','command-center-departments'],
     ['bcCcMilestones','command-center'],
     ['bcCcCommandDashboard','command-center'],
     ['bcUnderground','underground']
    ]);
    if(chosen){section=chosen.section;panel=chosen.el}
    else if(isVisible(byId('bcCentralUndergroundFold'))&&byId('bcCentralUndergroundFold')?.open)section=sections.find(x=>x.id==='underground')||section;
    else if(isVisible(byId('bcCentralCommandFold'))&&byId('bcCentralCommandFold')?.open)section=sections.find(x=>x.id==='command-center')||section;
   }
  }
  const winterCollectionCard=byId('bcWinterCollectionUI')?.querySelector('.bc-ny-collection-card');
  const winterGiftCard=document.querySelector('.bc-ny-modal .bc-ny-card:not(.bc-ny-collection-card)');
  const winterPanel=isVisible(winterCollectionCard)?winterCollectionCard:isVisible(winterGiftCard)?winterGiftCard:null;
  if(winterPanel){section=sections.find(x=>x.id==='winter-wonder')||section;panel=winterPanel;}
  let subheading='';
  const source=panel||root;
  if(source){
   const headings=[...source.querySelectorAll('h1,h2,h3,h4')];
   const visible=headings.find(isVisible);
   if(visible)subheading=cleanText(visible,110);
  }
  return {section,root,topId,subheading,panel};
 }
 function addVisibleText(out,id,max=420){
  const el=byId(id);if(!isVisible(el))return;
  const value=cleanText(el,max);if(value)out.push(value);
 }
 function nestedContext(root,out){
  if(!root)return;
  root.querySelectorAll('details[open]').forEach(el=>{if(isVisible(el)){const t=cleanText(el.querySelector('summary')||el,90);if(t)out.push('Открытый подраздел: '+t)}});
  root.querySelectorAll('[aria-selected="true"],[data-u2-tab].active,.casino-tab.active').forEach(el=>{if(isVisible(el)){const t=cleanText(el,70);if(t)out.push('Выбранная вкладка: '+t)}});
 }
 function steelContext(out){
  if(!isVisible(byId('steelArenaOverlay')))return;
  const frame=byId('steelArenaFrame');let doc=null;
  try{doc=frame?.contentDocument||frame?.contentWindow?.document}catch(e){}
  if(!doc)return;
  const ids=['menuScreen','loadingScreen','resultScreen','waveValue','waveTimerValue','objectiveValue','objectiveHint','hpValue','killsValue','radarThreat','resultText'];
  for(const id of ids){const el=doc.getElementById(id);if(el&&isVisible(el)){const t=cleanText(el,160);if(t)out.push('STEEL ARENA · '+t)}}
  const mode=doc.querySelector('[data-mode].selected'),map=doc.querySelector('[data-map].selected'),weather=doc.querySelector('[data-weather].selected'),tank=doc.querySelector('[data-class].selected');
  for(const [label,el] of [['Режим',mode],['Карта',map],['Погода',weather],['Машина',tank]])if(el)out.push('STEEL ARENA · '+label+': '+cleanText(el,55));
 }
 function liveSnapshot(){
  const {section,root,topId,subheading}=current(),out=[];
  out.push('Экран: '+section.label+(subheading?' · '+subheading:''));
  nestedContext(root,out);
  if(section.id==='games'){
   ['arcadeVerifiedStatus','dailyMission','dailyChallenges','dailyChallengeList','arcadeReady','arcadeTime','arcadeScore','arcadeHits','arcadeCombo','arcadeThreat','quizQuestion','quizAnswers','quizFeedback','casinoLobbyProgressLabel','casinoLobbyDaily'].forEach(id=>addVisibleText(out,id,260));
   const casinoTab=root?.querySelector('.casino-tab.active');if(casinoTab)out.push('Режим BLOOD CASINO: '+cleanText(casinoTab,60));
   steelContext(out);
  }
  if(section.id==='missions')['missionDailyState','missionList'].forEach(id=>addVisibleText(out,id,600));
  if(section.id==='wallet'){
   ['bcCentralWalletStatus','bcCentralBalance','bcCentralEarned','bcCentralSpent','bcCentralDaily','bcCentralInventoryCount'].forEach(id=>addVisibleText(out,id,520));
  }
  if(section.id==='weekly-contracts')['bcCentralWalletStatus','bcCentralBalance'].forEach(id=>addVisibleText(out,id,420));
  if(section.id==='winter-wonder'){
   const winterCard=document.querySelector('.bc-ny-modal .bc-ny-card');
   if(isVisible(winterCard)){const details=cleanText(winterCard,1300);if(details)out.push('WINTER WONDER · ТЕКУЩИЙ СТАТУС: '+details)}
  }
  if(topId==='bcoin-central'){
   const panels={
    'wallet':['bcCentralWalletStatus','bcCentralBalance','bcCentralEarned','bcCentralSpent','bcCentralDaily','bcCentralInventoryCount'],
    'underground':['bcUndergroundCompleted','bcUndergroundMissions'],
    'underground-bosses':['bcUndergroundBosses','bcUndergroundKills','bcUndergroundBossList','bcUndergroundBattleTitle','bcUndergroundBattleLog','bcUndergroundBattleActions','bcUndergroundBattleTurn','bcUndergroundPlayerHpText','bcUndergroundBossHpText','bcUndergroundEnergy'],
    'underground-rooms':['bcUndergroundRooms','bcUndergroundRoomExplorer'],
    'underground-story':['bcUndergroundStory'],
    'underground-dossier':['bcUndergroundSecretCodex','bcUndergroundDossier'],
    'command-center':['bcCcLevel','bcCcResources','bcCcCommandDashboard','bcCcMissions','bcCcMilestones'],
    'command-center-operations':['bcCcDepartmentOps','bcCcWeeklyContracts','bcCcMissions'],
    'command-center-departments':['bcCcDepartments','bcCcAdvisor'],
    'command-center-research':['bcCcResearch'],
    'command-center-defense':['bcCcDefense','bcCcArmory'],
    'project-blood':['bcCcProjectBloodCampaign','bcCcCampaignError'],
    'training':['bcCommanderTraining'],
    'weekly-exam':['bcCommanderWeeklyExam'],
    'weekly-contracts':['bcCentralContracts','bcCcWeeklyContracts']
   };
   ['bcCentralLogin','bcCcLogin','bcCentralError','bcCcError'].forEach(id=>addVisibleText(out,id,180));
   (panels[section.id]||['bcCcLevel','bcCcResources','bcCcCommandDashboard','bcCcMissions','bcUndergroundCompleted','bcUndergroundMissions','bcCentralContracts']).forEach(id=>addVisibleText(out,id,520));
   if(section.id==='investigation'){const el=root?.querySelector('.bc-pbi-panel');const t=cleanText(el,1250);if(t)out.push('Расследование · '+t)}
   if(section.id==='investigation-board'){const el=root?.querySelector('.bc-pbb-panel');const t=cleanText(el,1250);if(t)out.push('Доска улик · '+t)}
  }
  if(section.id==='bcoins')['bcCoinLogin','bcCoinBalance','bcCoinDailyStatus','bcCoinMissionStatus','bcCoinMissionCount','bcCoinErrorText'].forEach(id=>addVisibleText(out,id,300));
  if(section.id==='online')['duelRoomStatus','roomTitle'].forEach(id=>addVisibleText(out,id,200));
  if(section.id==='profile')['commanderRank','commanderLevel','commanderFrameStatus','profileSaveStatus'].forEach(id=>addVisibleText(out,id,180));
  if(section.id==='tikblood')['tikBloodStatus','tikBloodNowPlaying'].forEach(id=>addVisibleText(out,id,160));
  return out.join('\n').slice(0,2300);
 }
 function buildContext(){
  const {section,topId}=current();
  const notes={
   games:'ТИР: раунд 30 секунд; до пяти целей; тяжёлая цель требует двух попаданий; ложные и союзные цели нельзя путать с противниками. ТАКТИЧЕСКАЯ ВИКТОРИНА: пять сценариев; читай объяснение после ответа. STEEL ARENA: три режима — выживание (волны), захват сектора (удерживай центральную зону, прогресс растёт без врагов рядом), оборона (выдержи 90 секунд); карты Депо, Каньон, Арктика; погода ясная, дождь, снег, пыль. Машины: средняя 100 HP, разведчик 75 HP, тяжёлая 145 HP. ПК: W/S движение, A/D поворот, мышь обзор и наведение, ЛКМ огонь, Shift рывок. Android: виртуальный стик, кнопки «Огонь» и «Рывок». Укрытия блокируют снаряды; между волнами выбери одно улучшение.',
   'investigation':'PROJECT BLOOD INVESTIGATION: осмотри три комнаты, три объекта в каждой, собирай фрагменты, вскрывай контейнеры и решай терминалы по найденным подсказкам. Терминальные коды проверяются сервером.',
   'wallet':'КОШЕЛЁК BCOIN CENTRAL: серверный источник истины для баланса, начислений, расходов, дневной статистики и инвентаря. Кнопка «ОБНОВИТЬ ДАННЫЕ» повторно загружает данные. Не предлагай повторять покупку или награду вслепую; сначала проверь обновлённый баланс.',
   'weekly-contracts':'КОНТРАКТЫ КОМАНДИРА: ежедневный контракт — одна подтверждённая сессия в тире и одна в тактической викторине за текущий день, награда 10 BC. Недельный контракт дуэлей — три серверно подтверждённые победы, награда 25 BC. Недельный контракт Steel Arena — пять завершённых операций с минимальной длительностью режима (выживание 60 секунд, захват 45 секунд, оборона 90 секунд), награда 30 BC. Получение защищено уникальной записью аккаунт + контракт + период: если первый запрос уже начислил BC, повтор вернёт already_claimed вместо второй выплаты. При тайм-ауте нажми «ПОВТОРИТЬ ПРОВЕРКУ» один раз и затем сверь баланс и журнал.',
   'winter-wonder':'WINTER WONDER: подарок считается полученным только после серверного подтверждения. При тайм-ауте используй «ПОВТОРИТЬ ПРОВЕРКУ» — повторяется тот же idempotency ID, чтобы не выдать награду дважды. После подтверждения проверь зимнюю коллекцию и операции BCoin. Не обещай награду до серверного ответа.',
   'command-center-operations':'ЕЖЕДНЕВНЫЕ ОПЕРАЦИИ ОТДЕЛОВ: intel — найти секретный предмет в UNDERGROUND; laboratory — завершить исследование и забрать новую технологию; arsenal — победить босса UNDERGROUND; logistics — завершить операцию UNDERGROUND и подтвердить награду; security — успешно отразить ежедневную тревогу. Каждая карточка имеет прогресс 0/1 и серверный статус claimed. Награды — ресурсы базы (сплав, данные, энергоячейки), не валюта BCoin. Каждая операция доступна один раз за серверный день. Каждая пятая полученная операция добавляет бонус +100 сплава, +50 данных и +50 энергоячеек. Сервер блокирует параллельные начисления профилем и сохраняет claimed_operations; при неизвестном ответе используй «ПОВТОРИТЬ ПРОВЕРКУ» и перечитай карточку, не повторяй получение многократно.',
   'investigation-board':'ДОСКА РАССЛЕДОВАНИЯ: нужна завершённая кампания и шесть секретных улик; выбери три–четыре карточки, соедини доказательства, подтверди три логические цепочки и заверши расследование.',
   'bcoin-central':'COMMAND CENTER: ежедневные поставки; операции пяти отделов; недельные контракты; отделы разведка, лаборатория, арсенал, логистика и безопасность; исследования; оборона; PROJECT BLOOD; мастерство и рубежи. Ресурсы базы — сплав, данные, энергоячейки, это не BCoin. UNDERGROUND: 10 операций, сложности нормально/сложно/кошмар, боссы, комнаты, сюжет и досье. Тренировка: логика, криптография, тактика; две попытки на испытание. Недельный экзамен: пять вопросов, нужно минимум четыре правильных ответа, максимум две попытки за неделю. PROJECT BLOOD: 1) три уникальных фрагмента сигнала; 2) три завершённых исследования; 3) операции всех пяти отделов; 4) победить трёх боссов UNDERGROUND; 5) финальная операция. Доска расследования требует завершить кампанию и собрать шесть секретных улик.',
   missions:'Цели командира на отдельной странице используют локальную статистику мини-игр. Это не то же самое, что серверные операции и контракты BCOIN CENTRAL. После игровой сессии возвращайся к карточке и проверяй фактический статус.',
   bcoins:'BCoin — основная валюта проекта. Для спорной или зависшей операции не советуй нажимать повторно вслепую: сначала обнови серверные данные и проверь баланс, историю и инвентарь.'
  };
  return 'КОНТЕКСТ HIKARI 2.0: текущий раздел — '+section.label+'. '+section.summary+'\nОБЪЯСНЕНИЕ И АЛГОРИТМ РАЗДЕЛА: '+section.explain+' '+section.steps.join(' ')+'\nБАЗА ЗНАНИЙ ПО МЕХАНИКАМ: '+(notes[section.id]||notes[topId]||'Используй только подтверждённые элементы интерфейса и уточняй, если раздел или игровой режим не определён.')+'\nАКТУАЛЬНЫЙ ЭКРАН И СТАТУСЫ ИЗ ИНТЕРФЕЙСА:\n'+liveSnapshot()+'\nСначала учитывай фактический экран и статусы. Давай короткие нумерованные шаги и используй только подтверждённые названия кнопок. Не выдумывай данные и не считай локальный статус серверным подтверждением. Не выполняй покупки, траты BCoin, получение наград, удаление данных, смену аккаунта или изменение VPN.';
 }
 function clickVisible(el){if(!el||el.disabled||!isVisible(el))return false;el.click();return true}
 function openTop(id){
  const button=document.querySelector('.tab[data-tab="'+id+'"]');
  if(!clickVisible(button))return false;
  return true;
 }
 function openFold(id,childId){
  const fold=byId(id);if(!fold)return false;
  fold.open=true;
  if(childId){const child=byId(childId);if(child){const parent=child.closest('details');if(parent)parent.open=true;child.scrollIntoView?.({behavior:'smooth',block:'center'});return true}}
  fold.scrollIntoView?.({behavior:'smooth',block:'start'});return true;
 }
 function scrollTo(id){const el=byId(id);if(!el)return false;el.scrollIntoView?.({behavior:'smooth',block:'center'});return true}
 function openTopAndFold(tab,foldId,childId){if(!openTop(tab))return false;const fold=byId(foldId);if(!fold){byId(tab)?.scrollIntoView?.({behavior:'smooth',block:'start'});return true}return openFold(foldId,childId)}
 function openUndergroundTab(id){
  if(!openTopAndFold('bcoin-central','bcCentralUndergroundFold'))return false;
  const button=document.querySelector('[data-u2-tab="'+id+'"]');
  if(button)return clickVisible(button);
  byId('bcUnderground')?.scrollIntoView?.({behavior:'smooth',block:'center'});
  return true;
 }
 function scrollProjectPanel(selector){const host=byId('bcCcProjectBloodCampaign');if(!host)return false;const target=host.querySelector(selector)||host;target.scrollIntoView?.({behavior:'smooth',block:'center'});return true}
 function navigate(target){
  const routes={
   wallet:()=>openTop('bcoin-central')&&scrollTo('bcCentralWalletPanel'),
   
   winterWonder:()=>{let button=document.querySelector('.bc-ny-collection-button');if(!isVisible(button)){openTop('home');button=document.querySelector('.bc-ny-collection-button')}return clickVisible(button)},

   underground:()=>openTopAndFold('bcoin-central','bcCentralUndergroundFold'),
   bosses:()=>openUndergroundTab('bosses'),
   rooms:()=>openUndergroundTab('rooms'),
   undergroundStory:()=>openUndergroundTab('story'),
   dossier:()=>openUndergroundTab('dossier'),
   command:()=>openTopAndFold('bcoin-central','bcCentralCommandFold'),
   operations:()=>openTopAndFold('bcoin-central','bcCentralCommandFold')&&openFold('bcCcFoldOperations'),
   departments:()=>openTopAndFold('bcoin-central','bcCentralCommandFold')&&openFold('bcCcFoldDepartments'),
   research:()=>openTopAndFold('bcoin-central','bcCentralCommandFold')&&openFold('bcCcFoldResearch'),
   defense:()=>openTopAndFold('bcoin-central','bcCentralCommandFold')&&openFold('bcCcFoldSecurity'),
   project:()=>openTopAndFold('bcoin-central','bcCentralCommandFold')&&openFold('bcCcFoldCampaign'),
   investigation:()=>openTopAndFold('bcoin-central','bcCentralCommandFold')&&openFold('bcCcFoldCampaign')&&scrollProjectPanel('.bc-pbi-panel'),
   investigationBoard:()=>openTopAndFold('bcoin-central','bcCentralCommandFold')&&openFold('bcCcFoldCampaign')&&scrollProjectPanel('.bc-pbb-panel'),
   training:()=>openTopAndFold('bcoin-central','bcCentralTasksFold','bcCommanderTraining'),
   exam:()=>openTopAndFold('bcoin-central','bcCentralTasksFold','bcCommanderWeeklyExam'),
   contracts:()=>openTopAndFold('bcoin-central','bcCentralTasksFold','bcCentralContracts'),
   steel:()=>openTop('games')&&clickVisible(byId('launchSteelArena')),
   quiz:()=>openTop('games')&&scrollTo('quizStart'),
   range:()=>openTop('games')&&scrollTo('arcadeBoard'),
   missions:()=>openTop('missions'),
   store:()=>openTop('bcoins')
  };
  if(routes[target])return !!routes[target]();
  const section=sections.find(x=>x.id===target);return section?openTop(section.id):false;
 }
 function handleRequest(input){
  const text=normalise(input);if(!text)return null;
  const command=text.replace(/^хикари\s*/,'');
  const state=current();
  if(/операц|отдел/.test(command)&&/сбой|ошиб|не получ|не подтверж|завис|не работает/.test(command)){
   return {handled:true,answer:'Не нажимай получение операции много раз. Сначала проверь прогресс карточки и статус «получено». Если связь оборвалась, нажми «ПОВТОРИТЬ ПРОВЕРКУ» один раз: приложение перечитает серверный статус. Награда за уже полученную сегодня операцию повторно не начисляется. Эти награды пополняют ресурсы базы, а не баланс BCoin.'};
  }
  if(/контракт/.test(command)&&/сбой|ошиб|не получ|не подтверж|завис|не работает/.test(command)){
   return {handled:true,answer:'Не нажимай получение контракта много раз. Нажми «ПОВТОРИТЬ ПРОВЕРКУ» один раз: сервер хранит отдельную запись получения для аккаунта, контракта и периода, поэтому уже начисленная награда не должна выдаваться повторно. После ответа обнови баланс и проверь статус карточки. Если сбой остаётся, пришли точный текст ошибки.'};
  }
  if(/подар|winter wonder|зимн/.test(command)&&/сбой|ошиб|не получ|не подтверж|завис|не работает/.test(command)){
   return {handled:true,answer:'Не нажимай открытие подарка много раз подряд. Если видишь «ПОВТОРИТЬ ПРОВЕРКУ», нажми один раз: проверка использует тот же ID запроса и защищает от двойной выдачи. После подтверждения проверь коллекцию и баланс BCoin. Если ошибка остаётся, пришли её точный текст — я не буду считать награду полученной без ответа сервера.'};
  }
  if(/разбери ошибку|разбор ошибки|почему ошибка|что пошло не так|последн.*ошибк|диагностируй ошибку/.test(command)){
   return {handled:true,answer:window.HikariCoach?.explainLastError?.()||'Модуль разбора ошибок ещё подключается.'};
  }
  if(/разбери последнюю попытку|проанализируй мои действия|что я сделал не так|разбор моей попытки/.test(command)){
   const history=window.HikariCoach?.getDiagnostics?.()||'История действий в этом сеансе пока недоступна.';
   return {handled:true,answer:'РАЗБОР ТВОЕЙ ПОСЛЕДНЕЙ ПОПЫТКИ:\n'+history+'\n\nТекущий экран:\n'+liveSnapshot()+'\n\nЯ отделяю зафиксированные события от предположений. Если не хватает данных, уточню один конкретный момент.'};
  }
  if(/^(стоп|остановись|замолчи|хватит говорить)$/.test(command)){const stopped=clickVisible(byId('hikariStopSpeaking'));return {handled:true,stop:true,answer:stopped?'Озвучка остановлена. Я слушаю тебя.':'Сейчас я не говорю. Можешь задать следующий вопрос.'}}
  if(/объясни|расскажи|поясни/.test(command)&&/(этот|текущ|здесь|данный).*(раздел|экран|вкладк)|раздел.*сейчас/.test(command)){
   return {handled:true,answer:state.section.label+'. '+state.section.explain+'\n\nЧто сейчас открыто:\n'+liveSnapshot()};
  }
  if(/как управлять танком|управление танком|кнопки управления|как играть в steel|как играть в стальную арену/.test(command)){
   return {handled:true,answer:'STEEL ARENA — управление:\n• ПК: W / S — вперёд и назад; A / D — поворот машины; мышь — обзор и наведение; ЛКМ — огонь; Shift или кнопка «Рывок» — уклонение.\n• Android: левый виртуальный стик — движение и поворот; кнопка «Огонь» — стрельба; «Рывок» — уклонение.\n• Укрытия блокируют снаряды. Следи за бронёй, радаром, волной и целью операции. Между волнами выбирай одно улучшение.'};
  }
  if(/чем отличаются режимы|какой режим выбрать|режимы steel arena/.test(command)){
   return {handled:true,answer:'В Steel Arena три режима:\n1. Выживание — бесконечные волны; цель — уничтожать противников и продержаться как можно дольше.\n2. Захват сектора — удерживай центральную зону; прогресс растёт, когда ты внутри и рядом нет врагов.\n3. Оборона позиции — продержись 90 секунд и не покидай поле боя.\nМожно выбрать карту «Депо», «Каньон» или «Арктика» и погоду перед запуском.'};
  }
  if(/как пройти тир|правила тира|как играть в тир/.test(command)){
   return {handled:true,answer:'Тир длится 30 секунд. Отличай вражеские цели от ложных и своих, быстрые цели старайся не упускать. Тяжёлой бронированной цели нужны два попадания. Одновременно может быть до пяти целей, а плотность растёт каждые восемь секунд. Смотри на точность, попадания и серию.'};
  }
  if(/как пройти викторину|правила викторины|как играть в викторину/.test(command)){
   return {handled:true,answer:'Тактическая викторина состоит из пяти боевых сценариев. В каждом прочитай ситуацию, оцени классы техники, перезарядку, укрытия и направление угрозы, затем выбери один ответ. После выбора прочитай объяснение — оно показывает тактическую причину правильного решения.'};
  }
  if(/что (мне )?делать дальше|какая следующая цель|какое следующее задание|покажи прогресс|какие задания|статус миссий/.test(command)){
   const snap=liveSnapshot();
   const daily=window.BloodChaosCentralDailySnapshot?.()||null;
   const readyContract=daily?.dailyContracts?.find(item=>item.available&&!item.claimed);
   const activeContract=daily?.dailyContracts?.find(item=>!item.claimed&&item.progress<item.target);
   const nextChallenge=daily?.training?.challenges?.find(item=>!item.solved);
   const centralNextGoal=readyContract?'Ближайшая цель уже выполнена: «'+readyContract.title+'». Нажми «ЗАБРАТЬ» на её карточке один раз и дождись подтверждения сервера.':
    activeContract?'Следующая цель: «'+activeContract.title+'» — '+activeContract.progress+' из '+activeContract.target+'. '+activeContract.description+'. Продолжай в указанном режиме, затем вернись за наградой.':
    nextChallenge?'Следующая цель обучения: «'+nextChallenge.title+'». Открой «Задания командира» → «Тренировка», прочитай условие и заверши испытание.':
    'Проверь первый незавершённый контракт или операцию на текущем экране. Если блок заданий ещё не загружен, открой «ЗАДАНИЯ» и снова спроси меня.';
   const advice=state.section.id==='command-center-operations'?'Сверь прогресс пяти отделов. Для каждой карточки выполни указанное реальное действие сегодня, дождись отметки 1/1 и забери ресурсы один раз. При тайм-ауте используй «ПОВТОРИТЬ ПРОВЕРКУ» и проверь статус.':state.section.id==='weekly-contracts'?'Сверь прогресс и срок на каждой карточке. Выполни условие в указанном режиме, дождись серверного прогресса и забирай награду один раз. Если ответ завис, используй «ПОВТОРИТЬ ПРОВЕРКУ», затем проверь подтверждённый баланс.':state.section.id==='wallet'&&state.topId!=='bcoin-central'?'Сначала обнови кошелёк и проверь баланс, суммарные начисления, расходы и количество предметов. Если статус счёта не подключён, не повторяй награды вслепую.':state.section.id==='winter-wonder'?'Дождись серверного подтверждения подарка. При неизвестном статусе используй «ПОВТОРИТЬ ПРОВЕРКУ», затем проверь коллекцию и баланс BCoin.':state.section.id==='training'?'Начни с первого незакрытого испытания. На каждое даётся не более двух попыток; прочитай объяснение после ответа.':state.section.id==='weekly-exam'?'Ответь на текущий вопрос после анализа всех вариантов. Для сдачи нужно минимум четыре правильных ответа; не расходуй вторую попытку без разбора ошибок.':state.section.id==='project-blood'?'Смотри на текущую фазу PROJECT BLOOD и выполняй только её условие. Прогресс фазы должен обновиться в самой кампании.':state.section.id==='underground-bosses'?'Выбирай только доступного босса. В бою сверяй здоровье и энергию перед каждым ходом.':state.section.id==='underground-rooms'?'Открой доступную комнату и исследуй каждый объект; тайник появляется после полного осмотра сектора.':state.section.id.startsWith('command-center')?'Ориентируйся на ближайшую цель и фактические ресурсы базы. Перед улучшением или исследованием проверь требования и цену.':state.section.id.startsWith('underground')?'Открой первую доступную операцию и выполни её условие на выбранной сложности.':state.topId==='bcoin-central'&&(state.section.id==='bcoin-central'||state.section.id==='wallet')?centralNextGoal:state.section.id==='games'?'Выбери один режим и заверши полноценную сессию. После неё проверь статус задания и серверное подтверждение.':'Начни с первого незавершённого задания, которое видно на открытом экране. После выполнения вернись и проверь обновление статуса.';
   const coaching=window.HikariCoach?.getDiagnostics?.()||'';
   return {handled:true,answer:'Текущий статус:\n'+snap+'\n\nРекомендация: '+advice+(coaching?'\n\nДействия и результаты этого сеанса:\n'+coaching:'')};
  }
  if(/как.*(?:забрать|получить).*операц|операц.*как.*(?:забрать|получить)/.test(command)){
   return {handled:true,answer:'1. Открой COMMAND CENTER → «Операции». 2. Выбери отдел и проверь условие. 3. Выполни действие в нужной игровой системе сегодня. 4. Вернись и дождись прогресса 1/1. 5. Нажми «ЗАБРАТЬ» один раз и проверь ресурсы базы. Если ответ сервера потерялся, нажми «ПОВТОРИТЬ ПРОВЕРКУ» и проверь карточку.'};
  }
  if(/как.*(?:забрать|получить).*контракт|контракт.*как.*(?:забрать|получить)/.test(command)){
   return {handled:true,answer:'1. Открой BCOIN CENTRAL → «Контракты командира». 2. Проверь прогресс и срок карточки. 3. Если условие выполнено, нажми «ЗАБРАТЬ» один раз. 4. Дождись серверного подтверждения и проверь баланс BCoin. Если запрос завис, нажми «ПОВТОРИТЬ ПРОВЕРКУ» — серверная запись контракта защищает от повторного начисления.'};
  }
  if(/покажи шаги|проведи меня|что делать|с чего начать|по шагам|обучи меня|научи меня/.test(command)){
   const coaching=window.HikariCoach?.getDiagnostics?.()||'';
   return {handled:true,answer:state.section.label+' — пошагово:\n'+state.section.steps.map((step,i)=>(i+1)+'. '+step).join('\n')+'\n\nТекущий экран:\n'+liveSnapshot()+(coaching?'\n\nЧто уже происходило в этом сеансе:\n'+coaching:'')};
  }
  const routes=[
   {target:'wallet',aliases:['кошелёк','баланс bcoin','баланс']},
   {target:'winterWonder',aliases:['зимнюю коллекцию','новогодние подарки','коллекцию подарков','подарки','winter wonder']},
   {target:'undergroundStory',aliases:['сюжет underground','сюжет бункера','историю бункера','сюжет']},
   {target:'dossier',aliases:['досье','секретное досье']},
   {target:'bosses',aliases:['боссов','боссы','босс']},
   {target:'rooms',aliases:['комнаты','комнату','секретные комнаты']},
   {target:'underground',aliases:['underground','андеграунд','бункер','подземелье']},
   {target:'investigationBoard',aliases:['доска расследования','доску расследования','доска улик']},
   {target:'investigation',aliases:['расследование','комнаты расследования']},
   {target:'project',aliases:['project blood','проект блуд','проект blood','секретную кампанию']},
   {target:'research',aliases:['исследования','лабораторию','лаборатория']},
   {target:'defense',aliases:['оборону','оборона','снаряжение']},
   {target:'operations',aliases:['операции отделов','операции пяти отделов']},
   {target:'departments',aliases:['отделы','отделов','развитие отделов']},
   {target:'training',aliases:['тренировку','тренировка','ежедневную тренировку']},
   {target:'exam',aliases:['недельный экзамен','экзамен']},
   {target:'contracts',aliases:['контракты','недельные контракты']},
   {target:'command',aliases:['command center','командный центр','базу','база']},
   {target:'steel',aliases:['steel arena','стальную арену','стальная арена']},
   {target:'quiz',aliases:['викторину','викторина','тактику']},
   {target:'range',aliases:['тир','боевой тир']},
   {target:'missions',aliases:['цели командира','миссии','задания']},
   {target:'store',aliases:['витрину','магазин','баланс']}
  ];
  if(/^(начни|начать|запусти|старт)(?:\s|$)/.test(command)){
   if(/викторин/.test(command)){const ok=openTop('games')&&clickVisible(byId('quizStart'));return {handled:true,answer:ok?'Запускаю тактическую викторину. Будет пять сценариев; внимательно анализируй каждый вопрос.':'Кнопка викторины пока недоступна.'}}
   if(/(?:^|\s)тир(?:\s|$)/.test(command)){const ok=openTop('games')&&clickVisible(byId('arcadeStart'));return {handled:true,answer:ok?'Запускаю тренировочный тир. Отличай противников от ложных целей и помни: тяжёлой цели нужны два попадания.':'Кнопка тира пока недоступна.'}}
   if(/(операци|бой|стальн)/.test(command)){let doc=null;try{doc=byId('steelArenaFrame')?.contentDocument}catch(e){}const overlay=byId('steelArenaOverlay');if(!isVisible(overlay)){const opened=openTop('games')&&clickVisible(byId('launchSteelArena'));return {handled:true,answer:opened?'Открываю меню Steel Arena. Выбери машину, режим, карту и погоду; затем скажи «начни операцию».':'Не удалось открыть меню Steel Arena.'}}const start=doc?.getElementById('startGame');const ok=clickVisible(start);return {handled:true,answer:ok?'Начинаю Steel Arena с выбранными параметрами. Следи за бронёй, целью операции и укрытиями.':'Кнопка старта пока недоступна. Проверь, завершилась ли загрузка арены.'}}
  }
  const target=routes.find(route=>route.aliases.some(alias=>command.includes(normalise(alias))));
  if(/^(открой|перейди|зайди|переключи|покажи|запусти)(?:\s|$)/.test(command)&&target){
   const opened=navigate(target.target);
   const sectionId=['steel','quiz','range'].includes(target.target)?'games':target.target==='store'?'bcoins':target.target==='missions'?'missions':target.target==='wallet'?'wallet':target.target==='winterWonder'?'winter-wonder':target.target==='operations'?'command-center-operations':target.target==='departments'?'command-center-departments':target.target==='research'?'command-center-research':target.target==='defense'?'command-center-defense':target.target==='command'?'command-center':'bcoin-central';
   return {handled:true,answer:opened?'Открываю нужный раздел. '+(sections.find(x=>x.id===sectionId)?.summary||'Перехожу к выбранному экрану.'):'Нашла нужный экран, но он ещё не готов в интерфейсе. Сначала открой BCOIN CENTRAL или соответствующий раздел вручную.'};
  }
  if(/^(открой|перейди|зайди|переключи|покажи)(?:\s|$)/.test(command)){
   const section=sections.find(x=>x.aliases.some(alias=>command.includes(normalise(alias))));
   if(section){const opened=navigate(section.id);return {handled:true,answer:opened?'Открываю раздел «'+section.label+'». '+section.summary:'Кнопка раздела сейчас недоступна. Открой его через основную навигацию.'}}
  }
  return null;
 }
 window.HikariGuide=Object.freeze({version:'2.0.0-alpha.2',sections:sections.map(({id,label,summary})=>({id,label,summary})),getContext:buildContext,getLiveSnapshot:liveSnapshot,getCurrentSection:()=>current().section.id,handleRequest});
})();