# Заметки по кодовой базе FusionTV

## 1. Структура файлов и конвенции

### Файлы проекта
- `core.js` — парсер M3U (`parseM3U`), генератор ссылок архива (`catchupUrl`), потоковый парсер XMLTV (`loadEpg`), статистика/диагностика (`window.IptvCore` и `module.exports`).
- `player.js` — собственный экран плеера эфира/архива и полноэкранный телегид (`window.IptvPlayer`).
- `sport-core.js` — каталог видов спорта/лиг, загрузчики ESPN / TheSportsDB / КХЛ, `findBroadcasts`, `dayStart`, `groupByDay` (`window.SportCore` и `module.exports`).
- `sport.js` — экран спорт-центра (`fusion_sport`) и мост `window.FusionSport`.
- `ui.js` — экран плагина (`iptv_lite`), настройки (`iptv_lite*`), IndexedDB-кэш EPG (БД `iptv_lite`, store `kv`, ключ `'epg'`), мост `window.FusionIptv`.
- `home.js` — строки избранного, недавних и «Сегодня играют» на главной Lampa (`Lampa.ContentRows`, `window.IptvHome`).
- `vendor/qrcode.js` — сторонняя библиотека QR-кода (MIT), оборачивается в `window.IptvQR`.
- `CHANGELOG.md` — список изменений; верхний заголовок `## <версия>` задаёт `VERSION` плагина (сейчас `## 0.9`).
- `iptv.js` — артефакт сборки (вручную не править; пересобирать через `sh build.sh`).
- Тесты: `test.js`, `test-player.js`, `test-sport.js`, `test-home.js`.

### Конвенции кода
- **Строгий ES5** во всех исходниках плагина (`var`, `function`, `+`; без `let`/`const`, стрелок, `class`, шаблонных строк, `async`/`await`) ради старых ТВ-браузеров.
- Без npm-зависимостей (тесты используют встроенные `assert`, `fs`, `vm`, `path`).
- Внешние строки экранируются (`esc(...)`) перед вставкой в `Lampa.Noty.show`, `Lampa.Select.show`, `innerHTML`.

### Команды
- Сборка: `sh build.sh`
- Все тесты: `node test.js && node test-player.js && node test-sport.js && node test-home.js`
- Тесты плеера: `node test-player.js`

---

## 2. `player.js` (`window.IptvPlayer`)

Публичный интерфейс: `{ open: open, close: close }`.

### Константы и переменные модуля
- `CTRL = 'iptv_player'`
- `HIDE_MS = 6000`, `ZAP_MS = 450`, `NUM_MS = 1500`, `CAR_MS = 2500`, `RETRY_MS = 3000`, `RETRIES = 2`, `SEEK = 10`, `SWIPE_SEEK = 30`
- `GROWS = 8`, `GSPAN = 3 * 3600`, `DAYSEC = 86400`
- `st = null`, `styled = false`, `registered = false`
- `BTNS`: `[['retry', 'Повторить'], ['prev', '◀'], ['next', '▶'], ['guide', 'Гид'], ['channel', 'О канале'], ['program', 'О передаче'], ['nextp', 'Далее'], ['fav', '♡'], ['live', 'Эфир'], ['close', '✕']]`
- Строка 12 (скрытие штатного плеера Lampa):
  `.fp-open .player-panel,.fp-open .player-info,.fp-open .player-footer,.fp-open .player-video__paused{display:none!important}`

### Поля состояния `st`
`env`, `list`, `idx`, `root`, `info`, `touch`, `shown`, `more`, `focus` (`'guide'`), `started`, `error`, `wait`, `retry`, `q`, `prev`, `tap`, `osd`, `car`, `logo`, `chName`, `badge`, `qual`, `left`, `clock`, `title`, `t0`, `t1`, `val`, `next`, `moreBox`, `guideBox`, `guide`, `arch` (сейчас всегда `null` при `open()`), `btnEls`, `tick`, `hideTimer`, `osdTimer`, `carTimer`, `retryTimer`, `zapTimer`, `num`, `numTimer`.

### Ключевые функции и события Lampa
- `open(ch, list, env)`: создаёт DOM, вешает `fp-open` на `document.body`, подписывается на `Lampa.Keypad.listener` (`keydown`), `Lampa.Player.listener` (`destroy`, `external`), `Lampa.Controller.listener` (`toggle`), `Lampa.PlayerVideo.listener` (`error`, `videosize`, `loadeddata`, `ended`), запускает `tick` (1 с), вызывает `start()` и `showInfo(true)`.
- `start(auto)`: при `ar = st.arch` строит `catchupUrl(ch, ar[0], ar[1])`, ставит `title = ch.name + ' — ' + ar[2]` и `need_check_live_stream: true`. При уже открытом `Lampa.Player` вызывает `Lampa.PlayerVideo.destroy(); Lampa.PlayerVideo.url(url);`, иначе `Lampa.Player.play(item)` и `Lampa.Controller.toggle(CTRL)`.
- `onToggle(e)`: перехватывает переключения контроллера на `/^player/` и через `setTimeout(..., 0)` возвращает `CTRL`.
- `onKey(e)`: `403`/`458`/`71` (гид), `405` (избранное), `457` (инфо), `48..57`/`96..105` (цифры), `33`/`427` и `34`/`428` (CH+/CH- или скролл гида).
- `activate()` / `back()`: управление плашкой и гидом; `back()` закрывает уровни `guide -> more -> shown -> close()`.
- `close()`: снимает все таймеры, `tick`, подписки, удаляет `fp-open` и `s.root`, закрывает `Lampa.Player` если открыт, сбрасывает `runas('')`, возвращает `s.prev`.
- `Lampa.PlayerPanel` в текущем коде не используется.

---

## 3. `ui.js` и `sport.js`

- `playLive(ch, list)` (`ui.js:296–311`): вызывает `IptvPlayer.open(ch, list, env)`.
- `playArchive(ch, list, i)` (`ui.js:313–317`): сейчас вызывает `Lampa.Player.play(...)` + `Lampa.Player.playlist(...)` без `IptvPlayer`.
- Три точки вызова `playArchive`:
  1. `archiveMenu(ch, back)` (`ui.js:341`) — вызывается из `homeCardMenu(ch, list, onChanged)` (`ui.js:114`) и `Comp -> cardMenu(ch)` (`ui.js:740`).
  2. Основной таймлайн `Comp -> fillTl(tl, ch)` (`ui.js:615`) — имеет `chans` (текущий список каналов категории).
  3. `window.FusionIptv.watch(ch, p)` (`ui.js:994`) — вызывается из Спорт-центра (`sport.js:266` `whereMenu` и `sport.js:649` `whereFromHome`, используемого с главной).

---

## 4. `test-player.js`

- Загружает `player.js` в `vm.runInThisContext` с минимальным DOM-моком (`mk()`) и моками `Lampa` (`Controller`, `Keypad`, `Noty`, `Player`, `PlayerVideo`, `Storage`, `Platform`).
- Синхронные таймеры через `timers[]` и `flush()`.
- Покрывает 10 сценариев (гид, архив из гида, запрет будущего/без архива, границы расписания, пустой гид, `ended` в архиве, `error` с ретраями, избранное через кнопку и жёлтую клавишу, красная клавиша и CH+, `external`).

---

## 5. Изменения после прошлой сборки

- `home.js`: широкоформатные карточки 16:9 (`buildCard` с `use()`), спортивная карточка `buildSportCard`, строка «Fusion TV - Спорт-центр — Сегодня играют» (`sportRow`), `params.createInstance` на элементах `results[i].params` и `view: items.length`.
- `sport.js`: мост `window.FusionSport` (`todayFavEvents` с `{ back: 1, fwd: 1 }` для ночных матчей ESPN, `whereMenu: whereFromHome`, вызывающий `FusionIptv.watch`).
- `ui.js`: настройка `K.homeSport` (`iptv_lite_home_sport`) и `homeConfig().sportLive`.
- `CHANGELOG.md`: верхняя версия `## 0.9`.
