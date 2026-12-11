# Заметки по кодовой базе FusionTV (`iptv`)

## 1. Структура файлов, сборка и тесты

### Исходные файлы и артефакты
- `core.js` — независимое от Lampa ядро: парсер M3U (`parseM3U`), генерация URL архива (`catchupUrl`), разбор XMLTV-времени (`xmltvTime`), потоковый парсер EPG (`loadEpg`), диагностика (`diagnose`), статистика (`stat`), разбор префикса группы (`groupInfo`).
- `player.js` — экран плеера поверх штатного `Lampa.Player`: OSD, плашка с телегидом, «О канале» / «О передаче», карусель каналов, полноэкранный гид с таймлайном и архивом, управление пультом и жестами.
- `sport-core.js` — независимое от Lampa ядро спорт-центра (каталог видов спорта и лиг, парсеры ESPN / TheSportsDB / КХЛ, таблицы, поиск трансляций в EPG `findBroadcasts`, загрузка с кэшем).
- `sport.js` — UI-компонент спорт-центра для Lampa (`fusion_sport`).
- `ui.js` — основной интерфейс IPTV (`iptv_lite`), настройки `Lampa.SettingsApi`, кэш EPG в IndexedDB, загрузка плейлиста/EPG, публичный мост `window.FusionIptv`.
- `vendor/qrcode.js` — сторонняя библиотека генерации QR-кодов (MIT).
- `CHANGELOG.md` — история версий в формате `## <номер>` и списков `- ...`; верхний раздел определяет `VERSION` плагина.
- `iptv.js` — собранный единый файл плагина (результат `build.sh`; руками не редактируется).
- `send.html` — веб-страница для отправки ссылок M3U/EPG с телефона через `ntfy.sh` по QR-коду.
- Тесты: `test.js`, `test-mem.js` (вызывается из `test.js`), `test-player.js`, `test-sport.js`.

### Порядок сборки (`build.sh`)
`sh build.sh`:
1. Проверяет наличие хотя бы одного заголовка `## ` в `CHANGELOG.md`.
2. Формирует `iptv.js` конкатенацией:
   - `window.IptvQR = (function(){` + `vendor/qrcode.js` + `return qrcode; })();`
   - `window.IptvChangelog = <JSON-строка CHANGELOG.md>;`
   - `core.js` → `player.js` → `sport-core.js` → `sport.js` → `ui.js`.
3. Проверяет синтаксис итогового файла: `node --check iptv.js`.

### Команды запуска тестов
- Все модульные тесты: `node test.js && node test-player.js && node test-sport.js`

---

## 2. Код-конвенции

- **ES5** во всех исходниках плагина (`core.js`, `player.js`, `sport-core.js`, `sport.js`, `ui.js`): только `var`, только `function (...)`, конкатенация через `+`, без `let`/`const`/стрелочных функций/`class`/шаблонных строк/`async`/`await`. Тесты (`test*.js`) пишутся на современном Node.js + встроенный `assert`.
- **Модули**: ядра — UMD IIFE (`module.exports` / `root.<Name>`); UI — IIFE с флагом защиты от повторной загрузки и проверкой `typeof Lampa === 'undefined'`.
- **CSS**: строка `var CSS = ...`, инжектится в `<head>` через `$('head').append('<style>' + CSS + '</style>')`. Префиксы: `iptvl*` (`ui.js`), `fp*` (`player.js`), `sprt*` (`sport.js`). Для навигации пультом Lampa — классы `.selector`, `.focus`, `.active`.
- **Тексты и экранирование**: русский язык прямо в коде (без `Lampa.Lang`). Внешние строки экранируются через `esc(s)` (`$('<i>').text(s).html()` или замена `[&<>]`).

---

## 3. Сущности, ключи, поля и функции

### Ключи `Lampa.Storage` (`K` в `ui.js`)
- `K.url` = `'iptv_lite_url'`
- `K.epg` = `'iptv_lite_epg'`
- `K.fav` = `'iptv_lite_fav'` — массив `key(ch)`; хелперы: `arr(K.fav)`, `isFav(ch)`, `toggleFav(ch)`, `favChannels()`.
- `K.hist` = `'iptv_lite_hist'` — массив `key(ch)` (до 30 элементов, новые в начале); хелперы: `remember(ch)`, `recentChannels()`.
- `K.cat` = `'iptv_lite_cat'`
- `K.auto` = `'iptv_lite_auto'`, `K.every` = `'iptv_lite_every'`, `K.arch` = `'iptv_lite_arch'`
- `K.adult` = `'iptv_lite_adult'` (`hideAdult()`, `ADULT` regex по `ch.group`)
- `K.recent` = `'iptv_lite_recent'` (`recentOn()`), `K.recentAdult` = `'iptv_lite_recent_adult'` (`recentAdultOn()`)
- `K.epgRun` = `'iptv_lite_epg_run'`, `K.seen` = `'iptv_lite_seen'`, `K.stats` = `'iptv_lite_stats'`

### Объект канала (`ch`) и EPG (`prog`)
- `ch`: `{ id, name, logo, group, groupOrder, url, catchup, referer?, ua? }`
  - `key(ch)` в `ui.js` = `ch.id || ch.name`
  - Программы в `S.epg[ch.id]`: массив кортежей `[start, end, title, desc]` (unix-секунды).
  - Текущая передача: `p[0] <= t && t < p[1]`.
- Кэш EPG: IndexedDB `'iptv_lite'`, store `'kv'`, ключ `'epg'` (`{ updated, map }`).

### Состояние `S`, загрузка и публичный мост `window.FusionIptv` (`ui.js`)
- `S`: `{ channels, raw, epgUrl, epg, epgUpdated, busy, onEpg, dirty, plUpdated, plError, ... }`
- `loadPlaylist()` загружает M3U через `Lampa.Reguest().native`, заполняет `S.raw` и вызывает `applyFilters()` → `S.channels`.
- `window.FusionIptv = { stat, configured, ready, channels, programs, watch }`:
  - `configured()` — `!!Lampa.Storage.get(K.url, '')`
  - `ready()` — кэшированный промис `readyP`: при необходимости вызывает `loadEpgCache()`, затем `loadPlaylist()` если `S.raw` пуст.
  - `channels()` — `S.channels`
  - `programs(ch)` — `(ch.id && S.epg[ch.id]) || []`
  - `watch(ch, p)` — запускает `playLive(ch, S.channels)` или архив.
- `playLive(ch, list)` вызывает `IptvPlayer.open(ch, list, env)`, где `env.onPlay = remember`.
- `cardMenu(ch)` — `Lampa.Select.show` («Смотреть», «В избранное»/«Убрать из избранного», «Архив»).

### Настройки (`addSettings()` в `ui.js`)
- Корневой компонент `C0 = 'iptv_lite'`, подразделы `iptv_lite_<sec>` (`playlist`, `epg`, `archive`, `clear`, `about`), скрываемые из корневого меню через `hideFolders` по `/^iptv_lite_/`.
- Хелпер `P(comp, param, field, extra)` → `Lampa.SettingsApi.addParam(...)`.
- Типы: `'input'`, `'button'`, `'trigger'`, `'select'`, `'static'`.

### Инициализация
- `ui.js`: `window.appready ? add() : Lampa.Listener.follow('app', function (e) { if (e.type == 'ready') add(); });`
- В `add()`: `addSettings()`, вставка `<style>`, `Lampa.Component.add('iptv_lite', Comp)`, пункт меню `.menu__list`, `stat('installed')`.

---

## 4. Существующие тесты
- Чистый Node.js + `assert`, без внешних зависимостей.
- `test.js` тестирует `core.js` (+ запускает `test-mem.js`).
- `test-sport.js` тестирует `sport-core.js` с инъекцией `deps`.
- `test-player.js` тестирует `player.js` через `vm.runInThisContext` с лёгкими заглушками `document`, `window`, `Lampa` (`Controller`, `Keypad`, `Noty`, `Platform`, `Player`, `PlayerVideo`, `Storage`).
