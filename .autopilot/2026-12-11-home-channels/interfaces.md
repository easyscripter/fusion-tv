# Границы и интерфейсы

## Правила проекта
- Весь код плагина (`core.js`, `player.js`, `sport-core.js`, `sport.js`, `ui.js`, `home.js`) пишется строго на **ES5**: только `var`, `function (...)`, конкатенация `+`, без `let`/`const`/стрелочных функций/`class`/шаблонных строк/`async`/`await`.
- `iptv.js` — артефакт сборки `sh build.sh`, руками не правится (но пересобирается командой `sh build.sh`).
- Стек: Node.js (без npm-зависимостей), чистый браузерный ES5 + jQuery (`$`) + Lampa API.
- **Одна команда проверки:** `sh build.sh && node test.js && node test-player.js && node test-sport.js && node test-home.js`
- **Запуск одного теста:** `node test-home.js`
- **Не трогать:** папку `brand/`, файлы `core.js`, `player.js`, `sport-core.js`, `sport.js`, `send.html`, `vendor/`.
- Все пользовательские тексты — на русском языке; внешние строки (названия каналов, передач) экранируются перед вставкой в HTML.
- Навигация пультом Lampa опирается на `.selector`, события `hover:enter`, `hover:long`, `hover:focus`.
- Тесты (`test*.js`) — чистый Node.js + встроенный `assert`, без внешних зависимостей.

## Границы, решённые в спецификации

### 1. Мост `window.FusionIptv` и настройки (`ui.js`)
**Владеет:**
- Ключами `Lampa.Storage` для отображения на главной:
  - `K.home = 'iptv_lite_home'` (boolean, по умолчанию `'true'`)
  - `K.homeSource = 'iptv_lite_home_source'` (`'both' | 'fav' | 'recent'`, по умолчанию `'both'`)
  - `K.homePos = 'iptv_lite_home_pos'` (`'top' | 'bottom'`, по умолчанию `'top'`)
- Подразделом настроек `iptv_lite_home` («На главной») в `addSettings()` с параметрами `trigger` (вкл/выкл) и `select` (источник, позиция).
- Данными плейлиста, избранного, истории, EPG и запуском плеера.

**Публикует в `window.FusionIptv`:**
- Существующие: `stat(kind)`, `configured()`, `ready()`, `channels()`, `programs(ch)`, `watch(ch, prog)`
- Новые:
  - `favChannels()` → `Channel[]` (избранные каналы с учётом текущих фильтров `S.channels`)
  - `recentChannels()` → `Channel[]` (недавние каналы с учётом `recentOn()` и `S.channels`)
  - `isFav(ch)` → `boolean`
  - `toggleFav(ch)` → `void`
  - `play(ch, list)` → `void` (запускает `playLive(ch, list)`, где `list` — список переключения каналов в плеере)
  - `cardMenu(ch, list, onChanged)` → `void` (открывает `Lampa.Select.show`: «Смотреть», «В избранное»/«Убрать из избранного», «Архив» при наличии, «Открыть FusionTV»; при изменении избранного вызывает `onChanged()`)
  - `openPlugin()` → `void` (`Lampa.Activity.push({ url: '', title: NAME, component: 'iptv_lite', page: 1 })`)
  - `homeConfig()` → `{ enabled: boolean, source: 'both'|'fav'|'recent', position: 'top'|'bottom' }`
  - `onHomeChange(fn)` → `void` (регистрирует колбэк, вызываемый при изменении любой из настроек `K.home`, `K.homeSource`, `K.homePos`)

**Скрывает:**
- Внутреннее состояние `S`, ключи `K.*`, IndexedDB-кэш EPG, `Lampa.Reguest`, фильтрацию 18+, обёртку `IptvPlayer.open`.
- `ready()` при ошибке загрузки плейлиста сбрасывает `readyP = null`, чтобы следующий заход на главную мог повторить загрузку.

### 2. Модуль строк на главной (`home.js`)
**Владеет:**
- Регистрацией и обновлением строк `fusion_tv_fav` («FusionTV — Избранное») и `fusion_tv_recent` («FusionTV — Недавние») в `Lampa.ContentRows` (`screen: ['main']`).
- Вычислением текущей передачи и прогресса EPG для карточки канала.
- Рендерингом горизонтальных карточек каналов в стиле Lampa (`.iptvh-card`) и их CSS-стилями (`iptvh-*`).
- Обработкой `hover:enter` (сразу запуск канала через `FusionIptv.play(ch, list)`), `hover:long` (`FusionIptv.cardMenu(ch, list, ...)`), и «Ещё» (`FusionIptv.openPlugin()`).
- Глобальным флагом защиты от повторной инициализации `window.iptv_home_ready`.

**Публикует:**
- Для тестируемости в Node.js (по аналогии с `player.js` / `core.js`): `window.IptvHome = { epgNow: epgNow, buildCard: buildCard, syncRows: syncRows, init: init }` (в обычном браузере автоинициализируется по `window.appready` / `Lampa.Listener.follow('app', ...)`).

**Скрывает:**
- Верстку карточки, fallback-монограмму при отсутствии/ошибке логотипа, DOM-слушатели, объекты строк `Lampa.ContentRows`.

### 3. Сборка (`build.sh`)
- Добавляет `home.js` в конкатенацию после `ui.js`: `cat core.js player.js sport-core.js sport.js ui.js home.js`.

## Тестовые швы
1. `window.IptvHome` (`epgNow`, `buildCard`, `syncRows`, `init`) + заглушки `Lampa.ContentRows`, `Lampa.Listener`, `window.FusionIptv`, `$` — проверяется новым файлом `test-home.js` через `vm.runInThisContext` (как `test-player.js`).
2. Синтаксическая и сборочная проверка: `sh build.sh` (`node --check iptv.js`) + прогон всех существующих тестов `node test.js && node test-player.js && node test-sport.js && node test-home.js`.

## Что построили завершённые таски

### T01 — Каналы FusionTV на главной странице Lampa
- `window.FusionIptv`: `favChannels()`, `recentChannels()`, `isFav(ch)`, `toggleFav(ch)`, `play(ch, list)`, `cardMenu(ch, list, onChanged)`, `openPlugin()`, `homeConfig()`, `onHomeChange(fn)`
- `window.IptvHome`: `epgNow(programs, nowSec)`, `buildCard(ch, list)`, `syncRows()`, `init()`
- `Lampa.Storage` keys: `iptv_lite_home`, `iptv_lite_home_source`, `iptv_lite_home_pos`; Settings component: `iptv_lite_home`
- `Lampa.ContentRows`: `fusion_tv_fav` (`index` 0/98), `fusion_tv_recent` (`index` 1/99), `screen: ['main']`

