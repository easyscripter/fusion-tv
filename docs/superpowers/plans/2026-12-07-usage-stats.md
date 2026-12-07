# Статистика использования: план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** видеть в Яндекс Метрике, у скольких устройств FusionTV установлен и сколько им пользуются, за день и за месяц.

**Architecture:** решение «что отправить» — чистая функция в `core.js`, она тестируется в node. `ui.js` даёт ей хранилище Lampa и отправку запросом картинки.

**Tech Stack:** ES5, Lampa, node для тестов, без новых зависимостей.

**Spec:** `docs/superpowers/specs/2026-12-07-usage-stats-design.md`

## Global Constraints

- Код на ES5.
- Адреса: `https://easyscripter.github.io/fusion-tv/ping/{installed|used}/{day|month}`. Ни идентификаторов, ни плейлиста, ни настроек.
- Каждый адрес не чаще раза в свой период.
- Ошибки счётчика молча игнорируются и не мешают плагину.
- `iptv.js` не правится руками, он собирается `sh build.sh`.
- Коммиты через `git commit -F <файл>`, без трейлеров Claude; после коммита `git log -1`.
- Ветка `feat/usage-stats` от `feat/telegram-onboarding` (та ещё не в `main`).

## Review Focus

- Номер счётчика пуст: ничего не отправляется и даты не запоминаются, иначе после подстановки номера первый период пропадёт.
- Первый запуск после обновления: `installed` уходит раньше, чем человек увидит переключатель.
- Lampa при старте восстанавливает открытый раздел: это тоже засчитается как `used`.
- Lampa не выключают сутками: новый день посчитается только при следующем запуске (`installed`) или открытии раздела (`used`).
- Дата берётся по часам телевизора, а сутки в отчёте по поясу счётчика: на границе возможны расхождения.

---

### Task 1: Функция отбора сигналов

**Files:**
- Modify: `core.js` (рядом с `diagnose`, экспорт в `api`)
- Test: `test.js` (перед асинхронным блоком EPG)

**Interfaces:**
- Produces: `IptvCore.stat(kind, o)`, где `kind` — `'installed'` или `'used'`, `o = { on: boolean, date: Date, get: function(key, def), set: function(key, value), send: function(path) }`. `path` — `kind + '/day'` или `kind + '/month'`. Ключи хранилища: `'iptv_lite_stat_' + kind + '_' + period`.

- [ ] **Step 1: Написать падающий тест**

```js
// --- статистика ---
const mem = {}, sent = [];
const stat = (kind, y, m, d, on = true) => {
    sent.length = 0;
    C.stat(kind, { on, date: new Date(y, m - 1, d, 12), get: (k, def) => k in mem ? mem[k] : def, set: (k, v) => { mem[k] = v; }, send: p => sent.push(p) });
    return sent.slice();
};
assert.deepStrictEqual(stat('installed', 2026, 12, 7, false), []);
assert.deepStrictEqual(mem, {});
assert.deepStrictEqual(stat('installed', 2026, 12, 7), ['installed/day', 'installed/month']);
assert.deepStrictEqual(stat('used', 2026, 12, 7), ['used/day', 'used/month']);
assert.deepStrictEqual(stat('installed', 2026, 12, 7), []);
assert.deepStrictEqual(stat('installed', 2026, 12, 8), ['installed/day']);
assert.deepStrictEqual(stat('installed', 2027, 1, 8), ['installed/day', 'installed/month']);
```

- [ ] **Step 2:** `node test.js` — FAIL, `C.stat is not a function`.
- [ ] **Step 3:** реализовать `stat(kind, o)` в `core.js`. Метки периода: `'d' + год-месяц-день` и `'m' + год-месяц` по местному времени. Сначала `set`, потом `send`.
- [ ] **Step 4:** `node test.js` — PASS.
- [ ] **Step 5:** коммит `core.js`, `test.js`, `docs/superpowers/`: «Статистика: отбор сигналов за день и месяц».

### Task 2: Отправка, переключатель, версия 0.8

**Files:**
- Modify: `ui.js` (`K`, `addSettings` раздел `about`, `add`, `Comp` у `this.create` ~732, `window.FusionIptv`)
- Modify: `sport.js` (`this.create` ~574)
- Modify: `README.md`, `CHANGELOG.md`

**Interfaces:**
- Consumes: `C.stat(kind, o)` из Task 1.
- Produces: `window.FusionIptv.stat(kind)` — для `sport.js`.

- [ ] **Step 1:** в `ui.js` добавить `K.stats = 'iptv_lite_stats'`, константу `METRIKA = '114935785'` (номер счётчика от автора; JS-код Метрики не подключать) и функцию `stat(kind)`. Она целиком в `try/catch`, при пустом `METRIKA` сразу выходит, `on` берёт из `flag(K.stats, 'true')`, а отправляет так:

```js
new Image().src = 'https://mc.yandex.ru/watch/' + METRIKA + '?page-url=' +
    encodeURIComponent('https://easyscripter.github.io/fusion-tv/ping/' + path) + '&rnd=' + Date.now();
```

- [ ] **Step 2:** вызвать `stat('installed')` в конце `add()`, `stat('used')` в `this.create` экрана ТВ, `window.FusionIptv.stat('used')` в `this.create` спорт-центра (с проверкой, что `window.FusionIptv` есть).
- [ ] **Step 3:** в «О плагине» добавить `trigger` `K.stats`, по умолчанию `true`: «Анонимная статистика», описание «Раз в день и раз в месяц сообщает в Яндекс Метрику, что плагин установлен и открывался. Ссылки и настройки не отправляются».
- [ ] **Step 4:** в `README.md` раздел «Статистика»: то же, плюс что Яндекс видит IP и тип устройства и где это выключить. В `CHANGELOG.md` сверху `## 0.8` с пунктом об анонимной статистике и переключателе.
- [ ] **Step 5:** `sh build.sh && node test.js && node test-player.js && node test-sport.js` — всё без ошибок.
- [ ] **Step 6:** коммит `ui.js sport.js README.md CHANGELOG.md iptv.js` (`iptv.js` — только если он отслеживается git): «Статистика использования через Яндекс Метрику, версия 0.8».

### Task 3: Проверка на живом счётчике

- [ ] **Step 1:** собрать `sh build.sh`.
- [ ] **Step 2:** запустить плагин в Lampa, открыть ТВ. В отчёте Метрики по адресам страниц должны появиться все четыре адреса.
- [ ] **Step 3:** если их нет, остановиться и пересмотреть способ отправки с автором. Не публиковать в `main`.
