<!-- autopilot:start -->
# FusionTV — IPTV-плагин для Lampa

IPTV-плагин для Lampa (M3U, EPG, архив, избранное, спорт-центр, QR-ввод) на Vanilla JS (ES5) без npm-зависимостей.

## Точки входа

- `core.js`, `sport-core.js` — парсеры M3U/XMLTV/архива и спорт-источников (`window.IptvCore`, `window.SportCore`, `module.exports` для Node).
- `player.js` — оверлей эфира и архива (`window.IptvPlayer`: `open(ch, list, env, arch)`, `close()`), контроллер `iptv_player`, пауза/плей и выбор аудиодорожки, субтитров и масштаба экрана прямо из плашки.
- `sport.js` — экран спорт-центра (`fusion_sport`) и мост `window.FusionSport`.
- `ui.js` — экран плагина (`iptv_lite`), настройки (`iptv_lite*`), IndexedDB-кэш EPG и мост `window.FusionIptv` (`playLive`, `playArchive`, `archiveMenu`, `watch`).
- `home.js` — строки спорт-матчей, избранного и недавних каналов на главной Lampa (`Lampa.ContentRows`, `window.IptvHome`).
- `send.html`, `vendor/qrcode.js`, `CHANGELOG.md` — веб-отправитель ссылок для QR-ввода, QR-библиотека и источник версии (верхний `##`).
- `build.sh` — сборка `vendor/qrcode.js`, `CHANGELOG.md` и всех исходников (`core.js`..`home.js`) в единый `iptv.js`.

## Команды

| Команда | Что делает |
|---------|------------|
| `sh build.sh` | Собрать `iptv.js` и проверить синтаксис (`node --check iptv.js`) → `built iptv.js (311296 bytes)` |
| `node test.js && node test-player.js && node test-sport.js && node test-home.js` | Прогнать все автотесты (ядро + `test-mem.js`, плеер, спорт-центр, главная) → `synthetic ok`, `player ok`, `sport tests ok`, `home ok` |
| `node test-player.js` | Одиночный тест плеера (`IptvPlayer`, пауза, `st.native`, архив) |
| `node test-home.js` | Одиночный тест главной страницы и маршрутизации `watch`/`archiveMenu` → `IptvPlayer.open` |
| `sh build.sh && node test.js && node test-player.js && node test-sport.js && node test-home.js` | Полная сборка и прогон всех тестов одной командой |

## Подводные камни

- Строгий ES5 во всех исходниках (`var`, `function`, `+`; без `let`/`const`/стрелок/`class`/шаблонных строк/`async`/`await`) ради старых ТВ-браузеров.
- `iptv.js` — артефакт сборки; вручную не править, после изменений пересобирать через `sh build.sh`.
- Архив запускается только через `IptvPlayer.open(ch, list, env, arch)` (`playArchive` → `playLive(ch, ..., list[i])`): прямой вызов `Lampa.Player.play` в обход `IptvPlayer` ломает единый экран и падает в `test-home.js`.
- В `player.js` класс `fp-open` на `document.body` скрывает штатные оверлеи Lampa; кнопки «Аудио», «Субтитры» и «Масштаб» в плашке сначала пробуют триггерить `hover:enter` на `.player-panel__tracks` / `.player-panel__subs` / `.player-panel__size` (если кнопка есть и не `.hide`), а при отсутствии открывают собственный `Lampa.Select.show` по событиям `PlayerVideo` (`tracks`/`subs`), `video().audioTracks`/`textTracks` и `Lampa.PlayerVideo.size`.
- Пока открыт `Lampa.Select` (контроллер `select`/`modal`/`input`), `onKey` в `player.js` не перехватывает клавиши, а после закрытия `onToggle` возвращает фокус на `iptv_player`; `IptvPlayer.close()` обязан снять `fp-open`, все подписки `PlayerVideo.listener` (`pause`/`play`/`tracks`/`subs` и др.) и `Controller.listener` (`toggle`).
- Пауза в `IptvPlayer` синхронизируется по событиям `PlayerVideo` `pause`/`play`, а `togglePause(want)` пробует `PlayerVideo.playpause` / `play` с фоллбэком на `video().play`/`pause` через флаг `pauseEv`.
- При смене настроек без открытого экрана плагина (`!S.refresh`) `applyOffscreen(rl)` при смене URL сбрасывает `S.raw`, `S.channels` и `readyP = null`, иначе обновляет `S.channels` через `applyFilters()`.
- `window.FusionIptv.ready()` сбрасывает `readyP = null` и при успехе, и при ошибке, чтобы следующий заход мог повторить загрузку.
- В `Lampa.ContentRows` `params.createInstance` на объекте строки заменяет саму `Line`; кастомные карточки задаются через `results[i].params.createInstance` и обязаны иметь метод `use()`.

## Как здесь работает Autopilot

Сборка ведётся навыком `/autopilot`. Требования, спецификация и таски — в `.autopilot/`.
Прогресс — `.autopilot/dashboard.html`. Требование из `manifest.md` может снять
только пользователь. Прерванную сборку продолжает «продолжи автопилот».

### Правка без автопилота

Мелкий баг или доводка после сборки — обычная сессия, без прогона.

Сначала прочитай:
1. `.autopilot/PROGRESS.md` — что не доделано, известные баги, о чём договорились с пользователем.
2. Что правили после последней сборки — первая строка таблицы в «История git».
3. Только если правка их касается: почему сделано так — `docs/adr/`; что значат слова — `CONTEXT.md`;
   что именно просили — `manifest.md` в папке сборки (указана в начале `PROGRESS.md`).

После правки:
- коммит — по правилам из «История git»;
- строка в «Правки без автопилота» в `PROGRESS.md`: дата — что — почему;
- починенный пункт из «Не доделано» или «Известные баги» — удали;
- договорились с пользователем о том, что следующая сборка не должна пересматривать, —
  строка в «Договорились», его словами.

### История git

Целиком не читай — бери срез под вопрос:

| Вопрос | Команда |
|---|---|
| что правили после последней сборки | `git log --oneline "$(git log -1 --format=%h --grep='^Autopilot: сборка сдана')"..HEAD -- . ':(exclude).autopilot'` |
| всё, что делали ради требования | `git log --oneline --grep="R02"` |
| история файла | `git log --oneline -10 -- <файл>` |
| когда появился или исчез код | `git log --oneline -S "<фрагмент>"` |
| почему строка такая | `git blame -L <с>,<по> <файл>`, затем `git show <sha>` |
| что внутри коммита | `git show --stat <sha>` |

Срез длиннее ~30 коммитов — отдай его субагенту и возьми выжимку в десять строк.

Коммит: заголовок — что (`fix: даты в одном формате`), тело — почему, трейлер
`--trailer "Requirements: R02"`, если правка касается требования из `manifest.md`.
Заголовок `Autopilot: сборка сдана` пишет только автопилот — по нему находят последнюю сборку.
<!-- autopilot:end -->
