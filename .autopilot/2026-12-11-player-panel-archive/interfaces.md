# Границы и правила проекта

## Правила проекта (из прошлой сборки — не пересматривать)

- «не будем все каналы, только недавние и избранные» — на главную выводятся только избранные и недавние каналы (R04i прошлой сборки)
- По нажатию на карточку канала с главной сразу запускается воспроизведение («сразу запускать канал», R03i прошлой сборки)
- Карточки каналов на главной горизонтальные (логотип, название, текущая передача и прогресс-бар из EPG), отображение включено по умолчанию при наличии плейлиста, позиция верх/низ задаётся в настройках FusionTV (R01, R04i прошлой сборки)
- Строгий ES5 во всех исходниках (`var`, `function`, `+`; без `let`/`const`, стрелок, `class`, шаблонных строк, `async`/`await`).
- `iptv.js` — артефакт сборки; вручную не править, пересобирать через `sh build.sh` после правок исходников.
- Стек: Vanilla JS (ES5), без npm-зависимостей, Node.js для проверки синтаксиса и автотестов.
- Сборка и проверка синтаксиса: `sh build.sh`
- Полная проверка (одной командой): `sh build.sh && node test.js && node test-player.js && node test-sport.js && node test-home.js`
- Одиночный тест: `node test-player.js` или `node test-home.js`
- Не трогать: папку `brand/`, `CHANGELOG.md` (версию не менять, если не просили), не относящиеся к задаче файлы `core.js`, `sport-core.js`, `sport.js`, `home.js`.

## Границы, решённые в спецификации

### 1. `player.js` (`window.IptvPlayer`)
- **Владеет:** экраном оверлея плеера (`fp`), состоянием паузы (`st.paused`), режимом временного показа штатной панели Lampa (`st.native`), обработкой клавиш пульта/клавиатуры, переключением каналов, полноэкранным гидом, стартом эфира и архива внутри `IptvPlayer`.
- **Экспортирует:**
  - `IptvPlayer.open(ch, list, env, arch)` — опциональный 4-й аргумент `arch` (`[start, end, title, desc]` или `null`/`undefined`). Если `arch` передан, плеер сразу стартует в архивном режиме (`st.arch = arch`) с `catchupUrl`, бейджем «Архив», кнопкой «Эфир» и автопереходом по `ended`. При отсутствии `arch` поведение полностью обратно совместимо (прямой эфир).
  - `IptvPlayer.close()` — без изменений сигнатуры; при закрытии из режима `st.native` корректно снимает подписки и восстанавливает состояние.
- **Скрывает:** внутреннее управление `fp-open`, `st.root.style.display`, подписки `Lampa.PlayerPanel.listener` и `Lampa.PlayerVideo.listener` (`play`/`pause`), логику переключения контроллера между `iptv_player` и `'player'`.

### 2. `ui.js` (вызовы `IptvPlayer` и мост `window.FusionIptv`)
- **Владеет:** формированием `env` для `IptvPlayer`, точками запуска эфира и архива (`playLive`, `playArchive`, `archiveMenu`, таймлайн `fillTl`, `FusionIptv.watch`).
- **Контракт вызовов:**
  - `playLive(ch, list, arch)` передаёт опциональный `arch` 4-м аргументом в `IptvPlayer.open(ch, list, env, arch)`.
  - `playArchive(ch, list, i, chList)` открывает архивную передачу `list[i]` через `playLive(ch, chList && chList.length ? chList : S.channels, list[i])` вместо прямого `Lampa.Player.play` / `Lampa.Player.playlist`.
  - `archiveMenu(ch, back, chList)` пробрасывает `chList` в `playArchive` (из `cardMenu` передаётся `chans`, из `homeCardMenu` — `list || S.channels`).
  - `fillTl` (`ui.js:615`) передаёт `chans` в `playArchive(ch, pl, i, chans)`.
  - `FusionIptv.watch(ch, p)` (`ui.js:994`) передаёт `S.channels` в `playArchive(ch, pl, i, S.channels)`.
- **Скрывает:** внутреннюю выборку `pastPrograms(ch)` и построение `env`. `sport.js` не меняется, так как уже вызывает `FusionIptv.watch(ch, prog)`.

### Тестовые швы
- `test-player.js`: расширенные моки `Lampa.PlayerVideo` (`playpause`, `pause`, `play`, события `pause`/`play`, `video().paused`), `Lampa.PlayerPanel` (`show`, `visible`, `listener`), `Lampa.Controller` (`enabled`, `toggle`, `listener` для проверки `onToggle`) — тестируют паузу/плей, клавиши пульта, вход/выход из штатной панели Lampa, отсутствие конфликтов фокуса/клавиш и старт `IptvPlayer.open(..., arch)`.
- `test-home.js` (или отдельный блок в `test-player.js` / `test-home.js`): проверка, что `FusionIptv.watch(ch, pastProg)` и `playArchive` вызывают `IptvPlayer.open` с 4-м аргументом `arch`, а не `Lampa.Player.play` напрямую.

## Построено тасками

- T01: `IptvPlayer.open(ch, list, env, arch?)`, `IptvPlayer.close()`; `ui.js` (`playArchive` / `playLive` / `archiveMenu` / `fillTl` / `FusionIptv.watch`) переведены на `IptvPlayer.open`.
