// Тесты экрана плеера на заглушках DOM и Лампы: node test-player.js
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const mk = () => ({ children: [], style: {}, className: '', _l: {}, set textContent(v) { this._t = v; }, get textContent() { return this._t; }, set innerHTML(v) { this.children = []; }, appendChild(c) { this.children.push(c); return c; }, removeChild() { }, addEventListener(n, f) { this._l[n] = f; }, getBoundingClientRect() { return { left: 0, width: 100 }; }, get firstChild() { return mk(); }, get lastChild() { return mk(); } });
const timers = [];
const H = {}, PH = {}, log = [];
let ctrl, keys, opened = false, toggled = [];
global.document = { createElement: mk, head: mk(), body: Object.assign(mk(), { classList: { add() { }, remove() { } } }) };
global.window = { ontouchstart: 1 };
global.setTimeout = (f) => { timers.push(f); return timers.length; };
global.clearTimeout = () => { };
global.setInterval = () => 0;
global.clearInterval = () => { };
const noop = { remove() { } };
global.Lampa = {
    Controller: { enabled: () => ({ name: 'prev' }), add: (n, c) => { ctrl = c; }, toggle: (n) => toggled.push(n), listener: { follow() { }, remove() { } } },
    Keypad: { listener: { follow: (n, f) => { keys = f; }, remove() { } } },
    Noty: { show: (m) => log.push('noty:' + m) },
    Platform: { tv: () => false },
    Player: { listener: { follow: (n, f) => { PH[n] = f; }, remove() { } }, opened: () => opened, play: (i) => { opened = true; log.push('play ' + i.url); }, close() { opened = false; }, runas() { } },
    PlayerVideo: { listener: { follow: (n, f) => { H[n] = f; }, remove() { } }, video: () => ({ currentTime: 5 }), to: (t) => log.push('seek ' + t), destroy() { }, url: (u) => log.push('url ' + u) },
    Storage: { field: () => '' }
};
vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'player.js'), 'utf8'));
const IP = global.window.IptvPlayer || global.IptvPlayer;

const T = 100000, favs = {};
const EPG = [[T - 7200, T - 3600, 'Утро', 'd'], [T - 3600, T - 1, 'Новости', ''], [T - 1, T + 3600, 'Шоу', 'Описание'], [T + 3600, T + 7200, 'Фильм', '']];
const A = { name: 'A', url: 'live1', catchup: 1 }, B = { name: 'B', url: 'live2' }, E = { name: 'E', url: 'live3', catchup: 1 };
function env(extra) {
    return Object.assign({
        progs: (c) => (c === E ? [] : EPG), now: () => T, hm: (t) => 'h' + t, dayLabel: () => 'Сегодня',
        archiveDays: (c) => (c.catchup ? 3 : 0), catchupUrl: (c, s, e) => 'arch?' + s + '-' + e,
        groups: () => [{ name: 'Все', list: [A, B, E] }], isFav: (c) => !!favs[c.name], toggleFav: (c) => { favs[c.name] = !favs[c.name]; }
    }, extra);
}
function run(start, fn) { log.length = 0; toggled = []; opened = false; IP.open(start, [A, B, E], env()); try { fn(); } finally { IP.close(); } return log.slice(); }
const flush = () => { const t = timers.splice(0); t.forEach((f) => f()); };
const guide = () => ctrl.enter();   // фокус по умолчанию на «Гид»

// фокус по умолчанию на «Гид»: OK открывает гид, влево — прошлая передача, OK — архив
let l = run(A, () => { guide(); ctrl.left(); ctrl.enter(); });
assert.deepStrictEqual(l, ['play live1', 'url arch?96400-99999']);

// будущая передача не запускается
l = run(A, () => { guide(); ctrl.right(); ctrl.enter(); });
assert.deepStrictEqual(l, ['play live1', 'noty:Передача ещё не началась']);

// канал без архива: прошлая передача отклоняется
l = run(B, () => { guide(); ctrl.left(); ctrl.enter(); });
assert.deepStrictEqual(l, ['play live2', 'noty:Для этой передачи нет архива']);

// границы расписания: левее первой и правее последней передачи курсор не уходит
l = run(A, () => { guide(); for (let i = 0; i < 10; i++) ctrl.left(); ctrl.enter(); });
assert.deepStrictEqual(l, ['play live1', 'url arch?92800-96400']);
l = run(A, () => { guide(); for (let i = 0; i < 10; i++) ctrl.right(); ctrl.enter(); });
assert.deepStrictEqual(l, ['play live1', 'noty:Передача ещё не началась']);

// пустой телегид: стрелки не падают, OK включает эфир
l = run(E, () => { guide(); ctrl.left(); ctrl.right(); ctrl.enter(); });
assert.deepStrictEqual(l, ['play live3', 'url live3']);

// конец архивной передачи: к следующей из архива, потом в эфир
l = run(A, () => { guide(); ctrl.left(); ctrl.left(); ctrl.enter(); H.ended(); H.ended(); H.ended(); });
assert.deepStrictEqual(l, ['play live1', 'url arch?92800-96400', 'url arch?96400-99999', 'url live1']);

// ошибка потока: две попытки, затем кнопка «Повторить» (OK повторяет, а не открывает гид)
l = run(A, () => {
    H.error(); flush(); H.error(); flush(); H.error();
    ctrl.enter();
});
assert.deepStrictEqual(l, ['play live1', 'url live1', 'url live1', 'url live1']);
// нефатальный сбой не запускает повтор
l = run(A, () => { H.error({ fatal: false }); flush(); });
assert.deepStrictEqual(l, ['play live1']);

// избранное: кнопка ♥ и жёлтая клавиша
l = run(A, () => { for (let i = 0; i < 4; i++) ctrl.right(); ctrl.enter(); keys({ code: 405 }); });
assert.deepStrictEqual(l, ['play live1', 'noty:Канал добавлен в избранное', 'noty:Канал убран из избранного']);

// красная кнопка открывает и закрывает гид; цифры и CH+ переключают каналы
l = run(A, () => { keys({ code: 403 }); keys({ code: 403 }); keys({ code: 427 }); flush(); });
assert.deepStrictEqual(l, ['play live1', 'url live2']);

// внешний плеер: экран плагина закрывается и возвращает прежний контроллер
run(A, () => { PH.external(); });
assert.strictEqual(toggled[toggled.length - 1], 'prev');

console.log('player ok');
