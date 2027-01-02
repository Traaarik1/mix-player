// Английский интерфейс: переводим тексты прямо на странице, не трогая названия треков, артистов и альбомов.
// Целые строки — по словарю, длинные фразы внутри строк — по словарю, числа с «треков/мин» — шаблонами.
const EN = {
  'Сообщить о проблеме': 'Report a problem', 'Расскажи, что сломалось. Журнал приложится сам': 'Tell us what broke. The log is attached automatically', 'Что случилось?': 'What happened?', 'Что случилось? Например: песня остановилась, когда погас экран': 'What happened? For example: the song stopped when the screen turned off', 'Что ещё будет в сообщении': 'What else the message contains', 'Ключей и номера телефона в сообщении нет. Отправишь его ты сам, в Telegram или другом приложении.': 'The message has no keys or phone number. You send it yourself, in Telegram or another app.',
  'Бот для поиска музыки': 'Music search bot', 'Музыкальный бот': 'Music bot', 'Сменить бота': 'Change bot', 'Найти': 'Find', 'Укажи своего бота, и у песен появится кнопка «Найти»': 'Set your own bot and songs get a “Find” button',
  'Найти полный трек в Telegram': 'Find the full track in Telegram', 'Найти через бота': 'Find via bot', 'Найти через бота в Telegram': 'Find via bot in Telegram', 'Открыть бота в Telegram': 'Open the bot in Telegram',
  'Напиши имя бота в Telegram, через которого ты находишь треки. Mix будет открывать его с уже вставленным названием песни': 'Enter the Telegram bot you use to find tracks. Mix will open it with the song title already filled in',
  'Отправь название боту, потом перешли трек в свой канал': 'Send the title to the bot, then forward the track to your channel',
  'Счёт начался заново': 'Counting starts over', 'Включи музыку, и здесь появятся топы. Всё прежнее осталось во «Всё время».': 'Play some music and your tops will appear here. Everything before is still in “All time”.',
  'Пульт подключён': 'Remote connected', 'Пульт отключён': 'Remote disconnected',
  'Показать с картинками': 'Show with pictures',
  'Ниже весь трек-лист: плюс — в «Хочу скачать»': 'Full tracklist below: plus adds to “Wishlist”',
  'серых у тебя нет': 'you don’t have the grey ones', 'Плюс — в «Хочу скачать»': 'Plus adds to “Wishlist”', 'Серые — нет в библиотеке': 'Grey ones aren’t in your library', 'Этого трека у тебя нет. Плюс добавит его в «Хочу скачать»': 'You don’t have this track. Plus adds it to “Wishlist”',
  'Добавь песню файлом или в свой канал, и Mix сам заменит превью полной версией.': 'Add the song as a file or to your channel, and Mix will replace the preview with the full version.',
  'Профиль': 'Profile', 'На повторе': 'On repeat', 'Ночное': 'Late night', 'Ещё не слушал': 'Not played yet', 'В этот день': 'On this day',
  'Разные артисты': 'Various artists', 'Альбом': 'Album', 'Сейчас:': 'Now:', 'Все названия уже подтверждены. Уточняю альбомы': 'All titles are already confirmed. Checking albums',
  'Текста с привязкой ко времени для этой песни пока нет. Mix проверит ещё раз сам.': 'No synced lyrics for this song yet. Mix will check again by itself.', 'Текста с привязкой ко времени пока нет': 'No synced lyrics yet', 'Эквалайзер снова ровный: его случайно сдвинули ручки темы': 'Equalizer is flat again: the theme knobs had moved it by accident',
  'Поделиться песней': 'Share song', 'Пластинка': 'Record', 'Строчка': 'Lyric', 'Строчка из песни': 'Line from the song', 'Весь трек': 'Full song', 'Библиотека': 'Library', 'Таймер сна': 'Sleep timer', 'Караоке': 'Karaoke', 'Здесь только музыка, слов нет': 'Just music here, no words', 'Текст этой песни пока не нашёлся': 'No lyrics found for this song yet', 'Другая ссылка': 'Another link', 'Ищу на YouTube…': 'Looking on YouTube…', 'Ссылка с YouTube': 'YouTube link', 'Найти на YouTube': 'Find on YouTube', 'Проверяю видео…': 'Checking the video…', 'официальное видео на YouTube': 'official video on YouTube', 'Друг послушает песню целиком: ': 'Your friend will hear the full song: ', 'Сам не нашёл. Вставь ссылку с YouTube, и друг послушает песню целиком. Без неё будет отрывок.': 'Could not find it. Paste a YouTube link and your friend will hear the full song. Without it there will be a short preview.', 'Это не ссылка на видео YouTube': 'This is not a YouTube video link', 'Это видео нельзя включить на другом сайте': 'This video cannot be played on another site', 'Поделиться итогами': 'Share your year', 'Уйдут карточка и ссылка. Сам файл не отправляется.': 'A card and a link will be sent. The audio file itself is not sent.', 'Уйдут карточка и ссылка на Mix.': 'A card and a link to Mix will be sent.', 'Отправить': 'Send', 'Только ссылка': 'Link only', 'Картинка': 'Picture', 'Итоги года': 'Year in review', 'Плейлист сохранён': 'Playlist saved', 'Пока мало прослушиваний для итогов': 'Not enough listening yet for a review',
  'Рэп и хип-хоп': 'Rap & hip-hop', 'Электроника': 'Electronic', 'Инди и альтернатива': 'Indie & alternative', 'Рок': 'Rock', 'Поп': 'Pop', 'Метал': 'Metal', 'R&B и соул': 'R&B & soul', 'Саундтреки': 'Soundtracks',
  'Детская музыка': 'Kids', 'Джаз и блюз': 'Jazz & blues', 'Классика': 'Classical', 'Регги': 'Reggae', 'Фолк': 'Folk', 'Латино': 'Latin', 'Шансон': 'Chanson',
  'К текущей строке': 'Back to current line',
  'Выбери трек в библиотеке справа': 'Pick a track in the library on the right', 'Добавь свою музыку справа': 'Add your music on the right',
  'Пока тихо': 'All quiet', 'Нажми на трек, чтобы включить': 'Tap a track to play it',
  'Твоя музыка в красивом плеере': 'Your music in a beautiful player',
  'Добавь свои треки — и слушай сразу: переходы как у диджея, тексты песен, обложки и названия Mix найдёт сам.': 'Add your tracks and listen right away: DJ-style crossfades, lyrics, and Mix finds covers and titles by itself.',
  'Выбрать музыку': 'Choose music',
  'Выбрать файлы': 'Choose files',
  'или перетащи их прямо сюда': 'or drop them right here',
  'Из «Файлов» на телефоне': 'From Files on your phone',
  'Музыка на всех устройствах': 'Music on all your devices',
  'Храни треки в своём закрытом Telegram-канале — это бесплатное облако без ограничений. Mix подтянет их и на телефон, и на компьютер, и они будут играть без интернета.': 'Keep tracks in your private Telegram channel — free unlimited cloud storage. Mix brings them to your phone and computer, and they play offline.',
  'Создай закрытый канал': 'Create a private channel',
  'В Telegram: «Новое сообщение» → «Создать канал»': 'In Telegram: New message → New channel',
  'Кидай туда mp3': 'Drop mp3 files there',
  'С телефона или компьютера, как обычные файлы': 'From your phone or computer, like any files',
  'Подключи его здесь': 'Connect it here',
  'Один раз, около пяти минут': 'Once, about five minutes',
  'Здесь пока пусто': 'Nothing here yet',
  'Попробуй другой фильтр сверху.': 'Try another filter above.',
  'Включи любой трек или свою волну': 'Play any track or your wave',
  'Слушать всё': 'Play all',
  'Добавь свою музыку': 'Add your music',
  'Mix играет треки, которые есть у тебя': 'Mix plays the tracks you have',
  'или перетащи mp3 прямо в окно': 'or drop mp3 files into the window',
  'Создай приложение': 'Create an application',
  'Скопируй страницу целиком': 'Copy the whole page',
  'Вставь сюда скопированное': 'Paste what you copied',
  'Ключи и вход хранятся только на этом устройстве, Mix никуда их не отправляет. Mix читает список чатов, выбранный канал с музыкой и свой файл синхронизации в «Избранном».': 'Keys and login stay on this device only; Mix never sends them anywhere. Mix reads your chat list, the chosen music channel and its own sync file in Saved Messages.',
  'Нашёл не всё — допиши недостающий ключ ниже.': 'Found only one key — type the missing one below.',
  'Ключи не нашлись. Скопируй страницу my.telegram.org/apps, где написано App api_id.': 'No keys found. Copy the my.telegram.org/apps page that shows App api_id.',
  'Нажми на поле и вставь вручную.': 'Tap the field and paste manually.',
  'api_id — это число из 5–10 цифр со страницы my.telegram.org.': 'api_id is a 5–10 digit number from my.telegram.org.',
  'api_hash — строка из 32 букв и цифр. Проверь, что скопировал её целиком.': 'api_hash is a 32-character string. Make sure you copied all of it.',
  'Авторы': 'Artists', 'Альбом или плейлист': 'Album or playlist', 'Альбомов пока нет': 'No albums yet', 'Альбомы': 'Albums', 'Артист': 'Artist',
  'Артист и название': 'Artist and title', 'Без артиста': 'No artist', 'Без названия': 'Untitled', 'Без перехода': 'No crossfade',
  'Без интернета волне нечего играть: треки ещё не скачаны': 'Offline, the wave has nothing to play: tracks are not downloaded yet',
  'Без ключа распознавание работает несколько раз в день. Бесплатный ключ на': 'Without a key, recognition works a few times a day. Free key at',
  'Без него плеер не сможет сохранять музыку': 'Without it the player cannot save music',
  'Бесконечный поток: твои треки вперемешку с похожими. Пропуски и лайки меняют его на ходу': 'An endless stream: your tracks mixed with similar ones. Skips and likes reshape it on the fly',
  'Браузер': 'Browser',
  'Браузер заблокировал окно мини-плеера. Разреши всплывающие окна для этой страницы': 'The browser blocked the mini player. Allow pop-ups for this page',
  'В Mix названия верные': 'Titles are correct in Mix', 'В «Хочу скачать»': 'To “Wishlist”', 'В интернете': 'On the web', 'В любимое': 'Like',
  'В очереди': 'Queued', 'В очередь': 'Add to queue',
  'В этом коде твои ключи Telegram. Сам по себе он не даёт войти в аккаунт, но никому его не показывай': 'This code contains your Telegram keys. It can’t log in by itself, but don’t show it to anyone',
  'Введи номер и код из Telegram. Всё остальное подтянется само': 'Enter your number and the Telegram code. Everything else syncs by itself',
  'Вернуть исходное название': 'Restore original title', 'Включи любой трек, и история появится здесь': 'Play any track and your history will appear here',
  'Включить распознавание по звуку': 'Enable recognition by sound', 'Во все песни (пока 30 секунд)': 'To all songs (30-second preview for now)',
  'Войти': 'Log in', 'Волна': 'Wave', 'Волне нечего играть: все треки отмечены как «не моё»': 'Nothing for the wave: all tracks are marked “not for me”',
  'Все названия в порядке': 'All titles are fine', 'Все треки уже подтверждены': 'All tracks are already confirmed', 'Вставить': 'Paste',
  'Вставь ссылку на плейлист': 'Paste a playlist link', 'Вся музыка': 'All music', 'Всё верно, дальше': 'Looks right, continue',
  'Всё время': 'All time', 'Выбери канал с музыкой': 'Choose your music channel',
  'Выбери свой канал. Mix скачает из него все аудиофайлы и будет подтягивать новые': 'Choose your channel. Mix will download all audio files from it and keep fetching new ones',
  'Выбери трек': 'Pick a track', 'Выбрано вручную': 'Chosen manually', 'Выбрать канал': 'Choose channel',
  'Выбрать свой канал с музыкой': 'Choose your music channel', 'Выше': 'Up', 'ГБ': 'GB', 'Год': 'Year', 'Готово': 'Done',
  'Громкие треки чуть тише, тихие — громче, чтобы не крутить звук от песни к песне': 'Loud tracks a bit quieter, quiet ones louder — no more volume riding between songs',
  'Громкость': 'Volume', 'Выключить звук': 'Mute', 'Перетащи, чтобы поменять порядок': 'Drag to change the order', 'Ты пригласил': 'You invited', 'Удерживай строчку, чтобы добавить её в профиль. Текст: LRCLIB': 'Hold a line to add it to your profile. Lyrics: LRCLIB', 'Свести сейчас': 'Mix now', 'Ровный звук': 'Even volume', 'Сводится с': 'Mixing into', 'Дальше:': 'Next:', 'Дальше ничего нет': 'Nothing next', 'Включи песню, и сведёшь её со следующей': 'Play a song to mix it into the next one', 'Пока не с чем сводить': 'Nothing to mix with yet', 'Кроссфейдер': 'Crossfader', 'Длина перехода': 'Crossfade length', 'Веди вправо: песня перейдёт в следующую': 'Drag right to move into the next song', 'Включить звук': 'Unmute', 'Давно не слушал': 'Haven’t heard in a while', 'Дальше': 'Up next',
  'Дальше нет треков, которые можно включить': 'No playable tracks further on', 'Дальше по списку': 'Next in list',
  'Дата выхода: новые': 'Release date: newest', 'Дата выхода: старые': 'Release date: oldest', 'Дискография': 'Discography',
  'Длина перехода': 'Crossfade length', 'Для подборки нужен интернет': 'Recommendations need internet', 'Добавить': 'Add',
  'Добавить в любимое, альбом или мою музыку': 'Add to likes, album or my music', 'Добавить в плейлист': 'Add to playlist',
  'Добавить в плейлист или альбом': 'Add to playlist or album', 'Добавить во все песни или в плейлист': 'Add to all songs or a playlist',
  'Добавить файлы': 'Add files', 'Добавить файлы с компьютера': 'Add files from computer', 'Добавлено': 'Added', 'Добавлено в «': 'Added to “',
  'Добавлено в «Хочу скачать»': 'Added to “Wishlist”', 'Добавлено в любимое': 'Added to likes',
  'Добавлено. Полная версия заменит превью, когда появится в канале': 'Added. The full version will replace the preview once it appears in your channel',
  'Добавлять похожие (бесплатно доступно только 30 секунд)': 'Add similar tracks (only 30-second previews are free)',
  'Другая подборка': 'Another mix', 'Другой': 'Other', 'Дубликатов нет': 'No duplicates', 'Дубликаты': 'Duplicates',
  'Если стоит блокировщик рекламы, отключи его для этой страницы': 'If you use an ad blocker, disable it for this page',
  'Ещё': 'More', 'Ещё не скачан': 'Not downloaded yet', 'Ещё раз': 'Try again',
  'За последние 4 месяца у твоих артистов ничего не выходило. Mix проверяет раз в сутки': 'Your artists released nothing in the last 4 months. Mix checks once a day',
  'Загружаю список чатов…': 'Loading chats…', 'Закрыть': 'Close', 'Заново распознать всё, что не подтверждено по звуку или тобой': 'Re-recognize everything not confirmed by sound or by you',
  'Запустить мою волну': 'Start my wave', 'Звук не совпадает с названием': 'Sound doesn’t match the title', 'Здесь будет любимое': 'Your likes will be here',
  'Играть': 'Play', 'Играть / пауза': 'Play / pause', 'Играть следующим': 'Play next', 'Из Apple Music': 'From Apple Music', 'Из Deezer': 'From Deezer',
  'Из Spotify': 'From Spotify', 'Из этого альбома у тебя пока ничего нет': 'You have nothing from this album yet', 'Избранное': 'Saved Messages',
  'Изменить название': 'Edit title', 'Или впиши сам': 'Or type it yourself', 'Импорт': 'Import', 'Импорт плейлиста': 'Import playlist',
  'Инструкция для друга': 'Guide for a friend', 'Исправлен первый пост: «': 'First post fixed: “', 'Исправлено': 'Fixed', 'Исправлено само': 'Fixed automatically',
  'Исправлять и в канале': 'Fix in the channel too', 'Исправляю посты в канале': 'Fixing posts in the channel', 'Итоги': 'Stats',
  'Ищу альбомы…': 'Looking for albums…', 'Ищу заново': 'Searching again', 'Ищу новинки…': 'Looking for new releases…', 'Ищу текст…': 'Looking for lyrics…', 'Ищу…': 'Searching…',
  'Каждый трек в библиотеке встречается один раз': 'Every track in your library appears once', 'Как Шазам': 'Like Shazam', 'Какой это трек?': 'Which track is this?',
  'Канал': 'Channel', 'Канал больше не меняем. Названия исправляются только в Mix': 'The channel is no longer edited. Titles are fixed only in Mix',
  'Канал не найден. Возможно, ты из него вышел': 'Channel not found. Maybe you left it', 'Ключ AcoustID': 'AcoustID key',
  'Ключи api_id и api_hash — бесплатно на my.telegram.org → API development tools (Mix сам покажет, как)': 'api_id and api_hash keys are free at my.telegram.org → API development tools (Mix will show you how)',
  'Код': 'Code', 'Код из Telegram': 'Code from Telegram', 'Код не подошёл, проверь и введи снова': 'Wrong code, check and enter it again',
  'Код не подошёл. Скопируй его на компьютере ещё раз': 'Wrong code. Copy it on the computer again', 'Код плеера не загрузился за 8 секунд': 'The player code didn’t load in 8 seconds',
  'Код пришёл в чат «Telegram» в приложении': 'The code was sent to the “Telegram” chat in the app', 'Код с компьютера': 'Code from computer', 'Код скопирован': 'Code copied',
  'Код устарел, введи номер заново': 'The code expired, enter your number again', 'Лишние копии убраны': 'Extra copies removed', 'Любимое': 'Liked',
  'Любимое за месяц': 'Top of the month', 'Месяц': 'Month', 'Микс': 'Mix', 'Мини-плеер: маленькое окно поверх остальных': 'Mini player: a small window on top of others',
  'Моя волна': 'My wave', 'Музыка': 'Music', 'Музыка из твоего канала': 'Music from your channel',
  'На устройстве': 'On device', 'Наведи камеру iPhone на код и открой ссылку': 'Point your iPhone camera at the code and open the link',
  'Нажать «Подключить Telegram» и войти своим номером': 'Tap “Connect Telegram” and log in with your number', 'Нажми «Поделиться», затем': 'Tap “Share”, then',
  'Нажми «⋯» у любого трека и выбери «Добавить в плейлист»': 'Tap “⋯” on any track and choose “Add to playlist”',
  'Нажми на альбом — увидишь, каких песен не хватает': 'Tap an album to see which songs are missing', 'Нажми на поле и вставь код вручную': 'Tap the field and paste the code manually',
  'Нажми на сердечко у трека, и он появится в этом списке': 'Tap the heart on a track and it will appear here',
  'Нажми плюс у похожего трека в Волне. Он попадёт сюда, а когда полная версия появится в твоём канале, сама заменит превью': 'Tap plus on a similar track in the Wave. It lands here, and when the full version appears in your channel it replaces the preview',
  'Нажми плюс у трека и выбери «В очередь»': 'Tap plus on a track and choose “Add to queue”', 'Нажми там «Подключить телефон» и вставь код сюда': 'Tap “Connect phone” there and paste the code here',
  'Нажми — откроется вся дискография': 'Tap to open the full discography', 'Нажми — откроется дискография': 'Tap to open the discography', 'Нажми, чтобы скрыть': 'Tap to hide',
  'Назад': 'Back', 'Название': 'Title', 'Название возвращено': 'Title restored', 'Найдено в интернете': 'Found on the web', 'Найдено по тексту песни': 'Found by lyrics',
  'Найди вручную или попробуй распознать ещё раз': 'Find it manually or try to recognize again', 'Найти': 'Find', 'Найти все треки': 'Recognize all tracks', 'Найти канал': 'Find channel',
  'Найти трек или артиста': 'Search tracks or artists',
  'Например, «В дорогу»': 'For example, “Road trip”', 'Не загрузился код плеера': 'The player code didn’t load', 'Не моё': 'Not for me',
  'Не нашлась в каталоге или он сейчас недоступен — открой артиста чуть позже': 'Not found in the catalog or it’s unavailable — open the artist a bit later',
  'Не нашёл ни одной песни': 'No songs found', 'Не открывается хранилище': 'Storage won’t open', 'Не получилось открыть этот файл': 'Couldn’t open this file',
  'Не получилось подключиться': 'Couldn’t connect', 'Не получилось распознать': 'Couldn’t recognize', 'Не получилось скопировать': 'Couldn’t copy', 'Не получилось, проверь интернет': 'Failed, check your internet',
  'Не распознан': 'Not recognized', 'Не распознано': 'Not recognized', 'Не распознаны': 'Not recognized', 'Не сейчас': 'Not now', 'Не скачано': 'Not downloaded', 'Не трогать канал': 'Don’t touch the channel',
  'Не удалось получить список чатов. Проверь интернет и попробуй ещё раз': 'Couldn’t load chats. Check your internet and try again',
  'Не узнал. Попробуй ближе к источнику звука, на более громком месте': 'Didn’t recognize. Try closer to the sound, at a louder part',
  'Недавние': 'Recent', 'Недостающие — в «Хочу скачать»': 'Missing ones go to “Wishlist”', 'Неизвестный артист': 'Unknown artist',
  'Нет прав редактировать посты в этом канале. Исправления сохранены только в Mix': 'No rights to edit posts in this channel. Fixes are saved only in Mix',
  'Нет связи с Telegram': 'No connection to Telegram', 'Нет связи с Telegram, канал обновлю позже': 'No connection to Telegram, will update the channel later', 'Нет связи с Telegram, отправлю позже': 'No connection to Telegram, will send later',
  'Никого не нашлось': 'No one found', 'Ничего не играет': 'Nothing playing', 'Ничего не нашлось': 'Nothing found',
  'Ничего не нашлось. Попробуй короче: только артист или только название': 'Nothing found. Try shorter: just the artist or just the title',
  'Новая версия включится при следующем запуске': 'The new version will start next launch', 'Новинки': 'New releases', 'Новинок нет': 'No new releases',
  'Новое в канале': 'New in channel', 'Новое для тебя': 'New for you', 'Новые релизы твоих артистов за 4 месяца': 'New releases from your artists in the last 4 months',
  'Новые треки из канала будут проверяться сами, как только скачаются': 'New tracks from the channel will be checked automatically once downloaded',
  'Новый альбом или плейлист': 'New album or playlist', 'Новый плейлист': 'New playlist', 'Номер не подошёл, введи в формате +7…': 'Invalid number, use the +1… format',
  'Номер телефона в формате +7…': 'Phone number in +1… format', 'Нравится: будет больше такого': 'Like: more like this', 'Нужно войти в Telegram заново': 'You need to log in to Telegram again',
  'Облачный пароль': 'Cloud password', 'Обновить': 'Refresh', 'Они появятся, когда в библиотеке будет музыка': 'They’ll appear once your library has music',
  'Они соберутся сами, когда Mix распознает треки и узнает, с каких они альбомов': 'They’ll build themselves once Mix recognizes tracks and their albums',
  'Оставить': 'Keep', 'Оставить по одной во всех': 'Keep one of each', 'Оставить этот': 'Keep this one', 'Оставлена одна копия': 'One copy kept',
  'Оставь одну копию, остальные уберутся из Mix. Лайки и плейлисты перейдут на оставленную. Посты в канале не трогаются': 'Keep one copy, the rest are removed from Mix. Likes and playlists move to the kept one. Channel posts aren’t touched',
  'Остановить': 'Stop', 'Открой': 'Open',
  'Открыть ссылку на телефоне в Safari → «Поделиться» → «На экран Домой»': 'Open the link on the phone in Safari → “Share” → “Add to Home Screen”',
  'Откуда брать музыку?': 'Where to get music?', 'Отмена': 'Cancel', 'Отправить': 'Send', 'Отправить в канал файлы с компьютера': 'Send computer files to the channel',
  'Отправить в канал?': 'Send to channel?', 'Отправлено': 'Sent', 'Отправляю в канал': 'Sending to channel',
  'Очередь': 'Queue', 'Очистить': 'Clear', 'Пароль': 'Password', 'Пароль не подошёл': 'Wrong password', 'Пауза / играть': 'Pause / play',
  'Перемешивать': 'Shuffle', 'Переход между треками': 'Crossfade', 'Плейлист': 'Playlist', 'Плейлист «': 'Playlist “', 'Плейлист пока пустой': 'The playlist is empty',
  'Плейлисты': 'Playlists',
  'По автору': 'By artist', 'По альбому': 'By album', 'По запросу «': 'For “', 'По звуку': 'By sound', 'По названию': 'By title', 'По названию файла': 'By file name',
  'Повторять': 'Repeat', 'Подбираю, первый раз это около 30 секунд': 'Picking tracks, the first time takes about 30 seconds',
  'Подборка соберётся сама, когда ты послушаешь больше музыки': 'The mix will build itself as you listen to more music',
  'Подборка строится по твоей музыке. Добавь треки, и она появится': 'The mix is built from your music. Add tracks and it will appear',
  'Микс дня': 'Daily mix', 'Обновляется каждое утро': 'New every morning', 'Забытое любимое и немного нового': 'Forgotten favourites and a few new songs', 'Слушать микс дня': 'Play the daily mix',
  'Вы оба слушаете': 'You both listen to', 'Общие артисты': 'Artists in common', 'Общих артистов пока нет': 'No artists in common yet', 'Тир-лист картинкой': 'Tier list as an image', 'Картинка не получилась': 'Could not make the image',
  'Подборки': 'Mixes', 'Подключаем Telegram': 'Connecting Telegram', 'Подключаюсь…': 'Connecting…',
  'Подключи Telegram-канал, и Mix проверит названия всех треков': 'Connect a Telegram channel and Mix will check all track titles',
  'Подключи свой канал с музыкой': 'Connect your music channel', 'Подключить': 'Connect', 'Подключить Telegram': 'Connect Telegram', 'Подключить телефон': 'Connect phone',
  'Поднеси телефон к музыке и нажми. Слушаю 12 секунд, плеер на это время встанет на паузу': 'Hold your phone to the music and tap. I listen for 12 seconds; the player pauses meanwhile',
  'Поиск не ответил. Проверь интернет': 'Search didn’t respond. Check your internet', 'Пока нет авторов': 'No artists yet', 'Пока нет. Нажми плюс, чтобы создать первый': 'None yet. Tap plus to create the first one',
  'Пока нечего проверять': 'Nothing to check yet', 'Пока нечего считать': 'Nothing to count yet', 'Пока ничего не нашлось. Послушай ещё немного и обнови подборку': 'Nothing yet. Listen a bit more and refresh the mix',
  'Пока пусто': 'Empty for now', 'Показать все треки': 'Show all tracks', 'Полная версия на месте': 'The full version is here', 'Понятно': 'Got it', 'Популярное': 'Popular',
  'Послушать 30 секунд': 'Listen to 30 seconds', 'Постов, которые нельзя исправить в канале': 'Posts that can’t be fixed in the channel',
  'Похожие артисты': 'Similar artists', 'Почти готово': 'Almost done', 'Появится, когда в библиотеке будет музыка': 'Appears once your library has music',
  'Превью 30 секунд': '30-second preview', 'Превью не загрузилось, проверь интернет': 'The preview didn’t load, check your internet', 'Принять': 'Accept', 'Принять все': 'Accept all',
  'Проверка названий': 'Title check', 'Проверь канал': 'Check the channel', 'Проверь сомнительные': 'Check doubtful ones', 'Проверяю…': 'Checking…', 'Просмотрено': 'Scanned',
  'Радио по треку «': 'Radio from “', 'Радио по этому треку': 'Radio from this track', 'Разделы': 'Sections', 'Разобрать': 'Parse',
  'Распознавание по звуку': 'Recognition by sound', 'Распознаю названия: осталось': 'Recognizing titles: left', 'Распознаю треки': 'Recognizing tracks', 'Распознаю…': 'Recognizing…',
  'Ровная громкость': 'Even volume', 'Ровно': 'Flat', 'Самые длинные': 'Longest', 'Сбросить': 'Reset', 'Сверено по звуку': 'Checked by sound', 'Свернуть': 'Collapse',
  'Свой ключ AudD (необязательно)': 'Your own AudD key (optional)', 'Сейчас': 'Now', 'Сейчас играет': 'Now playing',
  'Сейчас треки ищутся только по названию файла. По звуку получится точнее': 'Tracks are matched by file name only. By sound is more accurate',
  'Сервис текстов сейчас не отвечает. Попробуй чуть позже': 'The lyrics service isn’t responding. Try a bit later', 'Сервис тоже не узнал этот трек': 'The service didn’t recognize this track either',
  'Синглы': 'Singles',
  'Синхронизация позже: нет связи': 'Sync later: no connection', 'Синхронизация: нужно войти в Telegram': 'Sync: log in to Telegram', 'Синхронизация: обнови плеер на этом устройстве': 'Sync: update the player on this device',
  'Синхронизирую…': 'Syncing…', 'Скачано': 'Downloaded', 'Скачивается': 'Downloading', 'Скопировано': 'Copied', 'Скопировать': 'Copy', 'Скопировать код': 'Copy code',
  'Скопировать название': 'Copy title', 'Скопировать название, чтобы найти и скачать': 'Copy the title to find and download it', 'Скопируй сюда': 'Copy here',
  'Следуй подсказкам на телефоне: иконка на экран «Домой», затем вход': 'Follow the hints on your phone: icon to the Home Screen, then log in',
  'Слушай музыку, и здесь появятся твои топ-артисты и треки': 'Listen to music and your top artists and tracks will appear here',
  'Слушать 12 секунд': 'Listen for 12 seconds', 'Слушать вперемешку': 'Shuffle play', 'Слушаю…': 'Listening…',
  'Сначала добавь музыку': 'Add music first', 'Сначала новые': 'Newest first', 'Сначала старые': 'Oldest first',
  'Сначала останавливаю текущую загрузку, выбери канал ещё раз через пару секунд': 'Stopping the current download first, choose the channel again in a few seconds',
  'Создай приложение: название': 'Create an app: name', 'Создать плейлист': 'Create playlist', 'Сообщение удалено из канала': 'The message was deleted from the channel',
  'Сортировка': 'Sorting', 'Сохранено': 'Saved', 'Сохранить': 'Save', 'Среди твоих треков': 'Among your tracks',
  'Срезать тишину в начале и конце треков, чтобы на стыке не было паузы': 'Trim silence at the start and end of tracks so there’s no gap between them',
  'Ссылка скопирована': 'Link copied', 'Сыграет следующим': 'Plays next', 'Твои сохранённые сообщения': 'Your saved messages', 'Твой номер': 'Your number',
  'Твоё и похожее': 'Yours and similar',
  'Текст загрузится, когда появится интернет': 'Lyrics will load when you’re online', 'Текст песни': 'Lyrics', 'Текст: LRCLIB': 'Lyrics: LRCLIB', 'Удерживай строчку, чтобы добавить её в профиль. Текст:': 'Hold a line to add it to your profile. Lyrics:', 'Текст: Lastwave Lyrics, clashgram.org': 'Lyrics: Lastwave Lyrics, clashgram.org',
  'Текста этой песни пока нет в базе. Mix проверит ещё раз сам': 'No lyrics for this song yet. Mix will check again by itself', 'Текста этой песни пока нет в базе': 'No lyrics for this song yet', 'Топ артистов': 'Top artists', 'Топ треков': 'Top tracks',
  'Точнее, но бесплатно только несколько раз в день': 'More accurate, but free only a few times a day', 'Трек ещё не скачан, а Telegram сейчас недоступен': 'The track isn’t downloaded and Telegram is unavailable',
  'Трек из другого канала': 'Track from another channel', 'Треки распознаются по звуку и по названию файла': 'Tracks are recognized by sound and file name',
  'Треки у тебя': 'Your tracks', 'Треков этого автора больше нет': 'No more tracks by this artist', 'Ты ещё ничего не слушал': 'You haven’t listened to anything yet',
  'У каждого свой Mix: вход через свой Telegram, своя музыка из своего канала, свои лайки и плейлисты. Твои данные он не увидит, а ты — его': 'Everyone has their own Mix: their own Telegram login, music from their own channel, own likes and playlists. They won’t see your data and you won’t see theirs',
  'У тебя включена двухэтапная проверка. Введи облачный пароль Telegram': 'Two-step verification is on. Enter your Telegram cloud password',
  'Убрано из «': 'Removed from “', 'Убрано из любимого': 'Removed from likes', 'Убрать из любимого': 'Unlike', 'Убрать из очереди': 'Remove from queue',
  'Убрать из плейлиста': 'Remove from playlist', 'Убрать из списка': 'Remove from list', 'Удалить «': 'Delete “', 'Удалить трек': 'Delete track', 'Только из Mix': 'Only from Mix', 'Удалить везде': 'Delete everywhere', 'Удаляю из канала…': 'Deleting from the channel…', 'Трек удалён': 'Track deleted', 'Удалён из Mix и из канала': 'Deleted from Mix and the channel', 'Убран из Mix. В канале трек остался': 'Removed from Mix. Still in the channel',
  'Вернуть файл из канала будет нельзя. Прослушивания в итогах останутся.': 'The file in the channel can’t be restored. Your listening stats stay.', 'Трек пропадёт из Mix на этом устройстве. Прослушивания в итогах останутся.': 'The track will be removed from Mix on this device. Your listening stats stay.', 'Трек пропадёт из Mix и насовсем удалится из канала': 'The track will leave Mix and be permanently deleted from the channel', 'Не удалилось: ': 'Couldn’t delete: ', 'в этом канале у тебя нет права удалять': 'you have no right to delete in this channel', 'Трек остался на месте': 'The track is still here',
  'Рандом': 'Random', 'Любая из твоих песен, без алгоритмов': 'Any of your songs, no algorithms', 'Без интернета включить нечего: треки ещё не скачаны': 'Nothing to play offline: tracks are not downloaded yet', 'Все песни': 'All songs',
  'Картинка плейлиста': 'Playlist picture', 'Сменить картинку': 'Change picture', 'Выбрать своё фото': 'Choose a photo', 'Вернуть обложки песен': 'Use song covers again', 'Или обложка песни отсюда': 'Or a cover of a song in it', 'Картинка плейлиста обновлена': 'Playlist picture updated', 'Снова обложки песен': 'Song covers are back',
  'Удалить плейлист': 'Delete playlist', 'Удалить плейлист «': 'Delete playlist “', 'Удалить файл с устройства': 'Delete file from device',
  'Уже подключал Mix на компьютере?': 'Already connected Mix on a computer?', 'Умный микс': 'Smart mix', 'Устройства синхронизированы': 'Devices synced',
  'Файл удалён, трек скачается снова при прослушивании': 'File deleted, the track will download again when played', 'Файлы': 'Files', 'Хочу скачать': 'Wishlist',
  'Часто слушаю': 'On repeat', 'Часть постов обновить не вышло, попробую при следующем запуске': 'Some posts couldn’t be updated, will retry next launch',
  'Чаще слушаю': 'Most played', 'Читаю…': 'Reading…', 'Что играет?': 'What’s playing?', 'Что сейчас играет?': 'What’s playing now?', 'Эквалайзер': 'Equalizer',
  'Эти треки уже есть': 'These tracks are already here', 'Это идёт в фоне': 'This runs in the background', 'Это инструментальный трек, слов нет': 'This is an instrumental track, no lyrics',
  'Не хватило места на устройстве, не добавлено: ': 'Not enough space on this device, not added: ', 'Не удалось прочитать, не добавлено: ': 'Couldn’t read, not added: ', 'Это не аудиофайлы': 'These aren’t audio files', 'Это он': 'That’s it', 'Это устройство уже подключено': 'This device is already connected',
  'весь альбом': 'full album', 'нет в библиотеке': 'not in library', 'превью 30 секунд': '30-second preview',
  'сингл': 'single', 'минут музыки': 'minutes of music', 'прослушиваний': 'plays', 'разных треков': 'different tracks', 'артистов': 'artists',
  'выкл': 'off', 'скачан': 'downloaded', 'совпадение': 'match', 'у тебя': 'yours', 'есть': 'have', 'из': 'of',
  // новые разделы
  'Настройки': 'Settings', 'Язык': 'Language', 'Воспроизведение': 'Playback', 'Распознавание': 'Recognition', 'Друзья': 'Friends', 'Память': 'Storage',
  'Слушать': 'Listen', 'Тема фона': 'Background theme', 'Лава-лампа': 'Lava lamp', 'Шары': 'Orbs', 'О Mix': 'About Mix', 'О Mix и поддержка': 'About Mix and support', 'Вопросы, конфиденциальность, условия': 'FAQ, privacy, terms',
  'Случайная тема': 'Random theme', 'Теперь при каждом запуске новая тема': 'A new theme every time you open Mix', 'Тема': 'Theme', 'Фон': 'Background', 'Основная': 'Main', 'Классическая': 'Classic', 'Вертушка': 'Turntable', 'Нижняя полоска плеера': 'Player bottom bar', 'Нажимай, чтобы добавить или убрать кнопку. Порядок — как нажимал.': 'Tap to add or remove a button. They go in the order you tap.', 'Мини-плеер': 'Mini player', 'Перемешивание': 'Shuffle', 'Повтор': 'Repeat', 'Пауза': 'Pause', 'Включить следующий': 'Play the next one', 'Меняет весь вид: расположение, форму кнопок и шрифты. Все функции остаются.': 'Changes the whole look: layout, button shapes and fonts. Every feature stays.',
  'Mix для друга': 'Mix for a friend', 'Спокойное': 'Calm', 'Синхронизация': 'Sync', 'Синхронизировать сейчас': 'Sync now', 'Бас': 'Bass', 'Середина': 'Mids', 'Срез': 'Slice', 'Разрез': 'Cut', 'Глубокий бас': 'Sub bass', 'Низкая середина': 'Low mids', 'Голос': 'Voice', 'Чёткость': 'Clarity', 'Воздух': 'Air', 'Тяни полосы вверх и вниз': 'Drag the strips up and down', 'дБ': 'dB', 'Гц': 'Hz', 'кГц': 'kHz', 'Верха': 'Treble', 'Пуск': 'Start', 'Стоп': 'Stop', 'Скорость': 'Speed', 'Обычная': 'Normal', 'Быстрее': 'Faster', 'Режим «экономия»': 'Battery saver', 'Работает': 'Working', 'Итоги года — картинка': 'Year in Mix — image', 'Поделиться «Сейчас слушаю»': 'Share “Now playing”', 'Энергичное': 'Energetic', 'Совместный плейлист': 'Shared playlist', 'совместный': 'shared', 'Ссылка-приглашение': 'Invite link', 'Открыть инструкцию': 'Open guide',
  'Распознавать заново': 'Recognize again', 'Ключ AcoustID для распознавания по звуку': 'AcoustID key for recognition by sound',
  'Плавный переход, срез тишины': 'Crossfade, silence trimming', 'Частоты под твои наушники': 'Frequencies for your headphones',
  'Отправь другу — там всё по шагам': 'Send it to a friend — everything is step by step',
};

// Слова и фразы кнопок, подписей и подсказок. В названия песен и артистов этот список не лезет: песня «Солнце» останется «Солнцем».
const UI = {
  'Всё': 'All', 'Все': 'All', 'Добавлено недавно': 'Recently added', 'сингл': 'single', 'Инструменты': 'Tools', 'Продолжить': 'Continue', 'Слушать волну': 'Play wave', 'Спокойнее': 'Calmer', 'Бодрее': 'More energy', 'Знакомое': 'Familiar', 'Новое для меня': 'New to me', 'Для тебя': 'For you', 'Вперемешку': 'Shuffle',
  'Удалить': 'Delete', 'Убрать': 'Remove', 'Прослушивания в итогах останутся.': 'Your listening history will stay.', 'Не удалилось:': 'Could not delete:', 'нужно заново войти в Telegram': 'you need to log in to Telegram again', 'Mix открыт в другой вкладке, удали там': 'Mix is open in another tab, delete it there', 'под этим номером в канале не музыка': 'the channel message with this number is not music', 'нет связи с Telegram': 'no connection to Telegram', 'Telegram не отвечает': 'Telegram is not responding', 'нет связи': 'no connection',
  'Русский': 'Russian', 'Включить': 'Turn on', 'Верхняя панель': 'Top bar', 'Нажимай, чтобы добавить или убрать раздел. Порядок — как нажимал. «Ещё» всегда последняя.': 'Tap to add or remove a section. They appear in the order you tap. “More” is always last.', 'Как было': 'Reset',
  'Перевод текста песен': 'Lyrics translation', 'Под каждой строкой — перевод. Бесплатно: встроенный переводчик браузера или MyMemory.': 'A translation under every line. Free: the built-in browser translator or MyMemory.', 'Не переводить': 'Off', 'На русский': 'To Russian', 'На английский': 'To English', 'Стекло': 'Glass', 'Солнце': 'Sun', 'Живая обложка': 'Live cover', 'Вода': 'Water', 'Смена обложки': 'Cover change', 'Наплыв': 'Dissolve', 'Переворот': 'Flip', 'Пиксели': 'Pixels',
  'Журнал ошибок': 'Error log', 'Пусто — всё работает': 'Empty, everything works', 'Показать': 'Show', 'Отправить себе в Telegram': 'Send to myself in Telegram', 'Выкл': 'Off', 'Без живого фона и анимаций: меньше памяти и заряда, для слабых телефонов': 'No live background or animations: less memory and battery, for weaker phones', 'Лайки, плейлисты и история общие на всех устройствах, где ты вошёл в тот же Telegram': 'Likes, playlists and history are shared across all devices logged in to the same Telegram', 'Не работает: на этом устройстве не подключён Telegram': 'Not working: Telegram is not connected on this device', 'Запускается…': 'Starting…', 'Нет связи, повторю': 'No connection, will retry', 'Нет связи': 'No connection', 'Ошибка': 'Error', 'ошибка': 'error', 'Последняя:': 'Last:', 'Если на компьютере и телефоне разные лайки или плейлисты': 'If likes or playlists differ between your computer and phone', 'Войти в Telegram заново': 'Log in to Telegram again', 'Если пишет «Нет связи с Telegram», а интернет есть': 'If it says “No connection to Telegram” but the internet works', 'Статистика Mix': 'Mix statistics', 'Видно только тебе': 'Only you can see this', 'установок': 'installs', 'пользователей': 'users', 'Подробная статистика': 'Detailed statistics',
  'Всё уже скачано — играет без интернета': 'Everything is downloaded and plays offline', 'Нет интернета, докачаю позже': 'No internet, will finish later', 'Нет связи с Telegram, попробуй позже': 'No connection to Telegram, try later', 'Картинка сохранена': 'Picture saved', 'Сначала включи трек': 'Play a track first', 'Сейчас слушаю': 'Listening now', 'Поделиться плейлистом с музыкой': 'Share playlist with music', 'Этот трек сейчас недоступен — включил следующий': 'This track is unavailable now, playing the next one', '+10 похожих': '+10 similar', 'Перемешать дальше': 'Shuffle upcoming', 'Нечего добавить': 'Nothing to add', 'Перемешал': 'Shuffled', 'Сначала выбери трек — в библиотеке или в «Волне»': 'Pick a track first, in the library or in Wave', 'твоего музыкального бота': 'your music bot',
  'Похоже на то, что ты слушаешь. Нравится трек — скопируй название, найди и кинь в канал': 'Similar to what you listen to. If you like a track, copy its name, find it and drop it into your channel', 'Mix смотрит дискографии артистов, которых у тебя больше всего. Это займёт пару минут.': 'Mix is checking the discographies of your top artists. This takes a couple of minutes.', 'API-токен': 'API token', 'даёт 300 распознаваний один раз.': 'gives 300 recognitions once.', 'нет файла': 'no file', 'Сведение': 'Blend', 'Группа не найдена: возможно, ты из неё вышел': 'Group not found: you may have left it', 'Сначала подключи Telegram': 'Connect Telegram first', 'Нет групп. Создай группу в Telegram и добавь туда друга.': 'No groups. Create a group in Telegram and add your friend to it.', 'Загружаю треки группы…': 'Loading group tracks…', 'Пока пусто — перешлите туда треки': 'Empty for now, forward some tracks there', 'В совместный плейлист можно добавить только трек из Telegram': 'Only a track from Telegram can go into a shared playlist', 'Не получилось добавить: проверь интернет': 'Could not add: check your internet', 'Не хватило места на устройстве, не добавлено:': 'Not enough space on the device, not added:', 'Не удалось прочитать, не добавлено:': 'Could not read, not added:', 'AcoustID не принял ключ. Проверь его в «Проверке названий»': 'AcoustID rejected the key. Check it in “Check titles”', 'Mix снимает с трека звуковой «отпечаток» и ищет его в открытой базе AcoustID. Так находится даже файл с названием вроде track_123.mp3. Нужен бесплатный ключ.': 'Mix takes an audio “fingerprint” of the track and looks it up in the open AcoustID database. This finds even a file named like track_123.mp3. You need a free key.', 'и войди через MusicBrainz или Google.': 'and log in with MusicBrainz or Google.', 'Telegram просит подождать, продолжу позже': 'Telegram asks to wait, will continue later', 'Удерживай строчку, чтобы добавить её в профиль. Текст: LRCLIB': 'Hold a line to add it to your profile. Lyrics: LRCLIB', 'Лимит бесплатного перевода на сегодня исчерпан': 'The free translation limit for today is used up', 'Перевод сейчас недоступен': 'Translation is unavailable now',
  'Любимые артисты': 'Favorite artists', 'Любимая музыка': 'Favorite music', 'Цитаты': 'Quotes', 'Цитата': 'Quote', 'Тир-лист треков': 'Track tier list', 'Тир-лист альбомов': 'Album tier list', 'Тир-лист Mix': 'Mix tier list', 'Открой текст песни в большом плеере и удерживай строчку (на компьютере — правая кнопка), чтобы она появилась здесь.': 'Open the lyrics in the big player and hold a line (right-click on a computer) to see it here.', 'Цитат пока нет': 'No quotes yet', 'Появятся, когда послушаешь музыку.': 'They will appear once you listen to some music.', 'Поставь сердечко любимым трекам, и они появятся здесь.': 'Like your favorite tracks and they will appear here.', 'Сменить баннер': 'Change banner', 'Поставить баннер': 'Set banner', 'Мой профиль': 'My profile', 'Друг': 'Friend', 'Выбрать': 'Choose', 'Добавить друга': 'Add a friend', 'Друг виден здесь, если у тебя есть доступ к его каналу с музыкой в Telegram. Твой профиль друзья видят так же — через твой канал.': 'A friend shows up here if you have access to their music channel in Telegram. Friends see your profile the same way, through your channel.', 'В канале друга нет файла Mix. Пусть друг откроет Mix хотя бы раз': 'There is no Mix file in your friend’s channel. Ask them to open Mix at least once', 'Файл Mix не читается': 'The Mix file cannot be read', 'Это профиль по ссылке. Свой можно собрать в разделе «Профиль».': 'This is a profile from a link. You can build your own in Profile.', 'Загружаю профиль друга…': 'Loading your friend’s profile…', 'Убрать из друзей': 'Remove friend', 'Слушает за месяц': 'Listening this month', 'Трек не открылся: проверь интернет': 'The track did not open: check your internet', 'Цитата в профиль': 'Quote for your profile', 'В профиль': 'Add to profile', 'Подпись, необязательно': 'Caption, optional', 'Цитата в профиле': 'Quote added to your profile', 'Трек': 'Track', 'Поиск': 'Search', 'Ничего не найдено': 'Nothing found', '← Выше': '← Higher', 'Ниже →': 'Lower →', 'Аватарка обновлена': 'Profile photo updated', 'Не получилось открыть картинку': 'Could not open the picture', 'Баннер обновлён': 'Banner updated', 'Оформление профиля': 'Profile look', 'Цвет': 'Color', 'Как в плеере': 'Same as player', 'Блоки': 'Blocks', 'Подбирать самому': 'Pick automatically', 'Поделиться': 'Share', 'Ссылка на профиль повреждена': 'The profile link is broken', 'Поделиться профилем': 'Share profile', 'Ссылка': 'Link', 'По ссылке профиль откроется у любого, без Telegram. Фото и баннер в ссылку не помещаются, они есть на картинке.': 'Anyone can open the profile by link, without Telegram. The photo and banner do not fit in the link, but they are in the picture.', 'Картинка профиля': 'Profile picture card', 'Профиль Mix': 'Mix profile', 'Этот браузер не умеет делать ссылку на профиль': 'This browser cannot create a profile link', 'Мой профиль в Mix': 'My Mix profile', 'Не получилось скопировать ссылку': 'Could not copy the link', 'Сменить фото': 'Change photo', 'Никнейм': 'Nickname', 'О себе, необязательно': 'About you, optional', 'Выбери канал друга с музыкой. Он должен быть у тебя в Telegram: попроси у друга ссылку-приглашение на его канал.': 'Choose your friend’s music channel. It must be in your Telegram: ask your friend for an invite link.', 'Загружаю список…': 'Loading the list…', 'Нет каналов': 'No channels', 'Не удалось получить список. Проверь интернет': 'Could not get the list. Check your internet', 'Этого трека нет в твоей библиотеке': 'This track is not in your library',
  'Telegram спросит только номер и код. Лайки, плейлисты и исправленные названия приедут сами, а музыка скачается из канала.': 'Telegram will only ask for your number and a code. Likes, playlists and fixed titles will arrive on their own, and music will download from the channel.', 'QR-код не загрузился, воспользуйся кнопкой «Скопировать код»': 'The QR code did not load, use the “Copy code” button', 'На iPhone у приложения с иконки своё хранилище, поэтому код нужно перенести туда.': 'On iPhone the Home Screen app has its own storage, so the code has to be moved there.', '«На экран “Домой”»': '“Add to Home Screen”', 'и «Добавить».': 'and “Add”.', 'Mix с новой иконки': 'Mix from the new icon', ', нажми «Подключить Telegram» и вставь код.': ', tap “Connect Telegram” and paste the code.', 'Канал друга закрытый: попроси его добавить тебя в канал или сделать канал публичным': 'Your friend’s channel is private: ask them to add you or make it public', 'Канал друга закрытый: попроси добавить тебя в канал или сделать его публичным': 'Your friend’s channel is private: ask to be added or to make it public', 'В плейлисте нет треков из твоего канала': 'This playlist has no tracks from your channel', 'Отправить ссылку': 'Send link', 'Ссылка на плейлист повреждена': 'The playlist link is broken', 'Не получилось переслать треки': 'Could not forward the tracks', 'Ничего не переслалось': 'Nothing was forwarded', 'Нет интернета': 'No internet', 'Файл пришёл пустым': 'The file came back empty', 'На устройстве закончилось место для музыки': 'The device has no space left for music', 'Mix открыт в другой вкладке или окне — Telegram работает там. Закрой лишнюю вкладку': 'Mix is open in another tab or window and Telegram works there. Close the extra tab', 'войти': 'log in',
  'Первый раз? Mix входит в Telegram от твоего имени, как любое приложение для Telegram. Для этого Telegram выдаёт бесплатные ключи — один раз, около пяти минут.': 'First time? Mix logs in to Telegram on your behalf, like any Telegram app. Telegram gives free keys for this, once, in about five minutes.', 'Войди по номеру телефона. Код придёт в сам Telegram, не по СМС. Сайт на английском — это нормально.': 'Log in with your phone number. The code arrives in Telegram itself, not by SMS.', 'Если просят: App title —': 'If asked: App title is', ', остальное пустым → «Create application».': ', leave the rest empty → “Create application”.', 'Выдели весь текст и скопируй': 'Select all the text and copy it', 'Ctrl+A, затем Ctrl+C': 'Ctrl+A, then Ctrl+C', 'Telegram пришлёт код для входа, как при входе в новое приложение.': 'Telegram will send a login code, as with any new app.', 'Telegram не принял api_id или api_hash. Скопируй их с my.telegram.org ещё раз.': 'Telegram rejected the api_id or api_hash. Copy them from my.telegram.org again.', 'Telegram временно не даёт войти: слишком много попыток. Попробуй позже.': 'Telegram is blocking login for now: too many attempts. Try later.', 'Telegram подключён. Подтягиваю музыку и настройки': 'Telegram connected. Loading music and settings', 'Группа': 'Group', 'Волна подстроилась': 'Wave adjusted', 'Обычная скорость': 'Normal speed', 'Синхронизация не удалась:': 'Sync failed:', 'Синхронизировано': 'Synced', 'Отправлено в «Избранное»': 'Sent to Saved Messages', 'Не получилось:': 'Failed:', 'Журнал очищен': 'Log cleared', 'Максимум 7 разделов': '7 sections at most', 'Нужен хотя бы один раздел': 'At least one section is needed', 'Войти в Telegram заново? Канал, музыка, лайки и плейлисты останутся.': 'Log in to Telegram again? Your channel, music, likes and playlists will stay.', 'Таймер сна выключен': 'Sleep timer off', 'Спокойной ночи': 'Good night',
  'Басы': 'Bass', 'Вокал': 'Vocal', 'Ярко': 'Bright', 'Ночь': 'Night', 'Рэп': 'Rap', 'Электро': 'Electro', 'Джаз': 'Jazz', 'Акустика': 'Acoustic', 'Подкаст': 'Podcast', '1к': '1k', '2.4к': '2.4k', '6к': '6k', '15к': '15k', 'Выбери трек в Mix': 'Pick a track in Mix', 'Текст': 'Lyrics', 'Может понравиться': 'You may like', 'обложка': 'cover',
  'Этот браузер не умеет записывать звук. Нужен Safari, Chrome или Firefox и адрес https.': 'This browser cannot record sound. Use Safari, Chrome or Firefox over https.', 'Нет доступа к микрофону. Разреши его в настройках браузера.': 'No microphone access. Allow it in the browser settings.', 'Микрофон не найден или занят другим приложением.': 'The microphone is missing or used by another app.', 'Запись оборвалась. Попробуй ещё раз.': 'Recording was interrupted. Try again.', 'Отменено.': 'Cancelled.', 'Бесплатные запросы без токена на сегодня кончились. Подожди до завтра или введи токен AudD в настройках.': 'Free requests without a token are used up for today. Wait until tomorrow or enter an AudD token in settings.', 'AudD не принял токен: он неверный или его пробный период закончился.': 'AudD rejected the token: it is wrong or its trial has ended.', 'Лимит запросов AudD исчерпан.': 'The AudD request limit is used up.', 'Нет связи с сервисом распознавания.': 'No connection to the recognition service.', 'Сервис не смог разобрать запись. Попробуй ещё раз, ближе к источнику звука.': 'The service could not make out the recording. Try again, closer to the sound.', 'Файл слишком большой для распознавания (больше 10 МБ).': 'The file is too big to recognize (over 10 MB).', 'Сервис распознавания вернул ошибку.': 'The recognition service returned an error.',
  'Spotify-ссылки читаются только в Mix на компьютере (через ярлык Mix на рабочем столе). На телефоне вставь список песен текстом.': 'Spotify links only work in Mix on a computer (via the Mix desktop shortcut). On a phone, paste the song list as text.', 'Spotify не отдал плейлист. Обнови ярлык Mix: перезапусти его': 'Spotify did not return the playlist. Restart the Mix shortcut', 'Ссылки Apple Music читаются только в Mix на компьютере (через ярлык Mix). На телефоне вставь список песен текстом.': 'Apple Music links only work in Mix on a computer (via the Mix shortcut). On a phone, paste the song list as text.', 'Apple Music не отдал плейлист. Перезапусти ярлык Mix': 'Apple Music did not return the playlist. Restart the Mix shortcut', 'Такую ссылку Mix пока не читает. Работают Deezer, Spotify и Apple Music; из другого сервиса скопируй список песен и вставь текстом': 'Mix cannot read this link yet. Deezer, Spotify and Apple Music work; from other services copy the song list and paste it as text', 'или': 'or', 'или просто список песен, по одной в строке: «Артист - Название». Что у тебя есть, попадёт в новый плейлист, остальное — в «Хочу скачать».': 'or just a list of songs, one per line: “Artist - Title”. What you have goes into a new playlist, the rest into “Want to download”.', 'Свои плейлисты и лайки на компьютере и телефоне у тебя уже общие: они синхронизируются через «Избранное» в твоём Telegram на всех устройствах, где ты вошёл.': 'Your playlists and likes are already shared between computer and phone: they sync through Saved Messages in your Telegram on every device you are logged in on.', 'Добавляйте треки: «⋯» у трека → «Добавить в плейлист» → этот совместный плейлист. Или просто пересылайте треки в эту группу в Telegram.': 'Add tracks: “⋯” on a track → “Add to playlist” → this shared playlist. Or just forward tracks to this Telegram group.',
};
// Числа со словами: «698 треков, 1937 мин» и т. п.
const PAT = [
  [/^Итоги (\d{4})$/, '$1 in review'], [/Дискография: /g, 'Discography: '], [/Артист · с (\d+) года/g, 'Artist · since $1'], [/^Артист$/, 'Artist'], [/ · нет в библиотеке/g, ' · not in library'], [/ · нет у тебя/g, ' · you don’t have it'],
  [/(\d[\d\s]*)\s(трек|трека|треков)(?![А-Яа-яЁё])/g, (m, n) => `${n.trim()} ${n.trim() === '1' ? 'track' : 'tracks'}`],
  [/(\d[\d\s]*)\s(автор|автора|авторов)(?![А-Яа-яЁё])/g, (m, n) => `${n.trim()} ${n.trim() === '1' ? 'artist' : 'artists'}`],
  [/(\d[\d\s]*)\s(альбом|альбома|альбомов)(?![А-Яа-яЁё])/g, (m, n) => `${n.trim()} ${n.trim() === '1' ? 'album' : 'albums'}`],
  [/(\d[\d\s]*)\s(синглов|сингла|сингл)(?![А-Яа-яЁё])/g, (m, n) => `${n.trim()} singles`],
  [/(\d+)\sмин(?![А-Яа-яЁё])/g, '$1 min'], [/На устройстве: ([\d,.]+) ГБ/g, 'On device: $1 GB'], [/Микс (\d+) с(?![А-Яа-яЁё])/g, 'Mix $1s'], [/Сведение (\d+) с(?![А-Яа-яЁё])/g, 'Blend $1s'], [/(\d+) с(?![А-Яа-яЁё])/g, '$1 s'],
  [/^Пропустил «(.*)»: сейчас не открывается$/, 'Skipped “$1”: it won’t open right now'], [/^Пропустил (.*): сейчас не открываются$/, 'Skipped $1: they won’t open right now'], [/через (\d+:\d\d)/g, 'in $1'], [/^Все (\d+)$/, 'All $1'], [/Записей: (\d+)/g, 'Entries: $1'], [/, последняя /g, ', last '], [/Скачать для офлайна \((\d+)\)/g, 'Download for offline ($1)'], [/Скачиваю для офлайна: (\d+) из (\d+)/g, 'Downloading for offline: $1 of $2'], [/Скачано для офлайна: (\d+)/g, 'Downloaded for offline: $1'], [/По запросу «(.*)» треков нет\. Попробуй часть названия или имя артиста\./g, 'No tracks for “$1”. Try part of the title or the artist name.'], [/По запросу «(.*)» авторов нет\./g, 'No artists for “$1”.'],
  [/^Удалить «(.*)»\?/g, 'Delete “$1”?'], [/^Удалить плейлист «(.*)»\? Треки останутся в библиотеке\./g, 'Delete playlist “$1”? The tracks will stay in your library.'], [/«(.*)» удалён в Telegram, убрал и отсюда/g, '“$1” was deleted in Telegram, removed here too'], [/Удалены в Telegram, убрал и отсюда: (\d+)/g, 'Deleted in Telegram, removed here too: $1'], [/Добавлено в «(.*)»/g, 'Added to “$1”'], [/Убрано из «(.*)»/g, 'Removed from “$1”'], [/^Добавил (\d+)/g, 'Added $1'], [/Добавлено: /g, 'Added: '], [/^Скопировано: /g, 'Copied: '], [/В очереди: (\d+)/g, 'In queue: $1'], [/В плейлисте: (\d+)/g, 'In playlist: $1'], [/Усну через (\d+) мин/g, 'Sleeping in $1 min'], [/^Плейлист «(.*)» добавлен$/g, 'Playlist “$1” added'], [/^Поделиться «(.*)»$/g, 'Share “$1”'], [/Сохраняю в твой канал: (\d+) из (\d+)/g, 'Saving to your channel: $1 of $2'], [/Сохранено в твой канал: /g, 'Saved to your channel: '], [/^Ещё от /g, 'More from '], [/^Похоже на /g, 'Similar to '], [/^Соавтор: /g, 'With: '], [/Выбрано (\d+) из (\d+)/g, 'Selected $1 of $2'], [/^Не больше (\d+)/g, 'No more than $1'], [/Скачано (\d+) из (\d+)/g, 'Downloaded $1 of $2'], [/Исправлено: /g, 'Fixed: '], [/, совпадение (\d+)%/g, ', $1% match'],
  [/есть (\d+) из (\d+)/g, 'have $1 of $2'], [/(?<![А-Яа-яЁё])есть (\d+)(?![А-Яа-яЁё])/g, 'have $1'], [/(\d+) из (\d+)/g, '$1 of $2'], [/(\d+) раз(?![А-Яа-яЁё])/g, '$1×'], [/(\d+) повторов/g, '$1 duplicates'], [/(\d+) копии/g, '$1 copies'],
  [/Распознаю названия: осталось (\d+)/g, 'Recognizing titles: $1 left'], [/Уточняю альбомы: осталось (\d+)/g, 'Checking albums: $1 left'], [/Сверено по звуку: (\d+)/g, 'Checked by sound: $1'], [/осталось (\d+)/g, '$1 left'],
  [/Не скачано: (\d+), проверятся после скачивания/g, 'Not downloaded: $1, will be checked after download'],
  [/Дискография: (\d+) (альбомов|альбома|альбом)/g, 'Discography: $1 albums'], [/, (\d+) сингл(?:ов|а)?/g, ', $1 singles'],
  [/Показать все треки \((\d+)\)/g, 'Show all tracks ($1)'], [/Принять все \((\d+)\)/g, 'Accept all ($1)'], [/Не распознаны: (\d+)/g, 'Not recognized: $1'],
  [/Не хватает: (\d+)/g, 'Missing: $1'], [/Проверь сомнительные: (\d+)/g, 'Check doubtful ones: $1'], [/Исправлено само: (\d+)/g, 'Fixed automatically: $1'],
  [/Ищу заново: (.+)\. Это идёт в фоне/g, 'Searching again: $1. Runs in the background'], [/Треки у тебя: (\d+)/g, 'Your tracks: $1'],
  [/У тебя есть (\d+), нет (\d+)/g, 'You have $1, missing $2'], [/(\d+) песен\./g, '$1 songs.'], [/ · у тебя /g, ' · yours: '], [/ · сингл/g, ' · single'], [/Совпадение (\d+)%/g, 'Match $1%'], [/По названию файла, совпадение (\d+)%/g, 'By file name, $1% match'], [/По звуку, совпадение (\d+)%/g, 'By sound, $1% match'], [/новое · /g, 'new · '],
];
const ALL = { ...UI, ...EN };
const LONG = Object.keys(ALL).filter(k => k.length >= 14).sort((a, b) => b.length - a.length);
// где лежат названия треков, артистов, альбомов: там переводим только целую строку из словаря
const CONTENT = '.ttl, .t, .a, #npTitle, #npArtist, #fTitle, #fArtist, .lyrics, .album b, .artist b, .arthead b, .was, .is, .fnext, .ktxt, .qrow .ttl, .recap, .kstage, #viewTitle, .stcut';
const CYR = /[А-Яа-яЁё]/;

export function tr(s) {
  if (!s || !CYR.test(s)) return s;
  const t = s.trim(); if (ALL[t]) return s.replace(t, () => ALL[t]);
  let out = s;
  for (const [re, to] of PAT) out = out.replace(re, to); // сначала числа со словами, потом длинные фразы
  for (const k of LONG) if (out.includes(k)) out = out.split(k).join(ALL[k]);
  return out;
}
function trText(node) {
  const v = node.nodeValue; if (!v || !CYR.test(v)) return;
  const inContent = !node.parentElement?.closest('#viewSub') && node.parentElement?.closest(CONTENT);
  const t = v.trim();
  if (inContent) {
    // заголовок экрана — словарь (Вся музыка, Альбомы…), а названия альбомов/плейлистов не трогаем
    if (EN[t]) node.nodeValue = v.replace(t, EN[t]);
    else if (node.parentElement?.closest('#viewTitle, .a, .is')) { const n = v.replace(/(\d[\d\s]*)\s(трек|трека|треков)(?![А-Яа-яЁё])/g, (m, x) => `${x.trim()} ${x.trim() === '1' ? 'track' : 'tracks'}`).replace(/ · нет в библиотеке$/, ' · not in library').replace(/ · сингл$/, ' · single'); if (n !== v) node.nodeValue = n; }
    return;
  }
  const n = tr(v); if (n !== v) node.nodeValue = n;
}
const ATTRS = ['title', 'placeholder', 'aria-label'];
function trEl(el) {
  for (const a of ATTRS) { const v = el.getAttribute?.(a); if (!v || !CYR.test(v)) continue; const n = tr(v); if (n !== v) el.setAttribute(a, n); } // та же строка снова разбудила бы наблюдателя — и так без конца
}
function walk(root) {
  if (root.nodeType === 3) return trText(root);
  if (root.nodeType !== 1) return;
  trEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? trText(n) : trEl(n);
}
let obs = null;
export function setLang(lang) {
  document.documentElement.lang = lang === 'en' ? 'en' : 'ru';
  obs?.disconnect(); obs = null;
  if (lang !== 'en') return;
  walk(document.body);
  obs = new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') trText(m.target);
      else if (m.type === 'attributes') trEl(m.target);
      else for (const n of m.addedNodes) walk(n);
    }
  });
  obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  // системные окна подтверждения тоже на английском
  const c = window.confirm; window.confirm = msg => c.call(window, tr(String(msg)));
}
export const defaultLang = () => (navigator.language || '').toLowerCase().startsWith('ru') ? 'ru' : 'en';
