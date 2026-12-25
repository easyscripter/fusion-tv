// Тесты модуля главной страницы (home.js) и моста FusionIptv (ui.js): node test-home.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Минимальная заглушка jQuery для проверки DOM-структуры, текста, классов, событий и экранирования
function makeJq() {
    function Node(tag, cls) {
        this.tag = tag || 'div';
        this.classes = cls ? cls.split(/\s+/).filter(Boolean) : [];
        this.attrs = {};
        this.styles = {};
        this.children = [];
        this.listeners = {};
        this._text = '';
        this._html = '';
        this.removed = false;
    }
    Node.prototype.hasClass = function (c) { return this.classes.indexOf(c) >= 0; };
    Node.prototype.findAll = function (sel) {
        const res = [];
        const walk = (n) => {
            n.children.forEach((ch) => {
                if (sel.startsWith('.') && ch.hasClass(sel.slice(1))) res.push(ch);
                else if (ch.tag === sel) res.push(ch);
                walk(ch);
            });
        };
        walk(this);
        return res;
    };

    function wrap(nodes) {
        const list = Array.isArray(nodes) ? nodes : [nodes];
        const obj = {
            length: list.length,
            0: list[0],
            _nodes: list,
            addClass(c) { list.forEach((n) => c.split(/\s+/).forEach((x) => { if (x && !n.hasClass(x)) n.classes.push(x); })); return obj; },
            removeClass(c) { list.forEach((n) => { n.classes = n.classes.filter((x) => x !== c); }); return obj; },
            hasClass(c) { return !!(list[0] && list[0].hasClass(c)); },
            attr(k, v) {
                if (v === undefined) return list[0] ? list[0].attrs[k] : undefined;
                list.forEach((n) => { n.attrs[k] = String(v); });
                return obj;
            },
            css(k, v) {
                if (typeof k === 'object') {
                    Object.keys(k).forEach((p) => list.forEach((n) => { n.styles[p] = k[p]; }));
                } else if (v === undefined) {
                    return list[0] ? list[0].styles[k] : undefined;
                } else {
                    list.forEach((n) => { n.styles[k] = v; });
                }
                return obj;
            },
            text(v) {
                if (v === undefined) return list[0] ? list[0]._text : '';
                list.forEach((n) => { n._text = String(v); });
                return obj;
            },
            html(v) {
                if (v === undefined) {
                    if (!list[0]) return '';
                    return list[0]._html || list[0]._text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
                }
                list.forEach((n) => { n._html = String(v); });
                return obj;
            },
            append(...args) {
                args.forEach((a) => {
                    if (!a) return;
                    if (typeof a === 'string') {
                        const parsed = parseHtml(a);
                        list.forEach((n) => parsed.forEach((c) => n.children.push(c)));
                    } else if (a._nodes) {
                        list.forEach((n) => a._nodes.forEach((c) => n.children.push(c)));
                    }
                });
                return obj;
            },
            empty() { list.forEach((n) => { n.children = []; n._text = ''; n._html = ''; }); return obj; },
            remove() { list.forEach((n) => { n.removed = true; }); return obj; },
            find(sel) {
                const found = [];
                list.forEach((n) => n.findAll(sel).forEach((c) => found.push(c)));
                return wrap(found);
            },
            on(ev, fn) {
                ev.split(/\s+/).forEach((e) => {
                    list.forEach((n) => { (n.listeners[e] || (n.listeners[e] = [])).push(fn); });
                });
                return obj;
            },
            trigger(ev, ...args) {
                list.forEach((n) => { (n.listeners[ev] || []).forEach((fn) => fn.apply(n, args)); });
                return obj;
            },
            eq(i) { return wrap(list[i] ? [list[i]] : []); }
        };
        return obj;
    }

    function parseHtml(str) {
        const s = str.trim();
        const m = s.match(/^<([a-z0-9]+)([^>]*)>/i);
        if (!m) return [new Node('text')];
        const tag = m[1].toLowerCase();
        const attrStr = m[2] || '';
        const clsMatch = attrStr.match(/class="([^"]*)"/);
        const node = new Node(tag, clsMatch ? clsMatch[1] : '');
        const idMatch = attrStr.match(/id="([^"]*)"/);
        if (idMatch) node.attrs.id = idMatch[1];
        return [node];
    }

    const headNode = new Node('head');
    function $(sel) {
        if (sel === 'head') return wrap(headNode);
        if (typeof sel === 'string' && sel.trim().startsWith('<')) return wrap(parseHtml(sel));
        if (sel && sel._nodes) return sel;
        return wrap([]);
    }
    $._head = headNode;
    return $;
}

function loadHome(opts) {
    const o = opts || {};
    const $ = makeJq();
    const rows = [];
    const appListeners = [];
    const ctx = {
        window: {},
        $: $,
        Promise: Promise,
        Date: Date,
        Math: Math,
        Array: Array,
        Object: Object,
        String: String,
        Lampa: o.noLampa ? undefined : {
            ContentRows: o.noContentRows ? undefined : {
                add(row) { rows.push(row); }
            },
            Listener: {
                follow(name, fn) { if (name === 'app') appListeners.push(fn); }
            }
        }
    };
    ctx.window = ctx;
    if (o.appready) ctx.appready = true;
    if (o.fusionIptv) ctx.FusionIptv = o.fusionIptv;
    if (o.fusionSport) ctx.FusionSport = o.fusionSport;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'home.js'), 'utf8'), ctx);
    return { ctx, $, rows, appListeners };
}

// 1. epgNow: текущая передача, прогресс 0-100%, границы и пустой список
{
    const { ctx } = loadHome({ noLampa: true });
    const H = ctx.IptvHome;
    const progs = [
        [1000, 2000, 'Прошлая', 'd1'],
        [2000, 3000, 'Текущая', 'd2'],
        [3000, 4000, 'Будущая', 'd3']
    ];
    const cur = H.epgNow(progs, 2500);
    assert.ok(cur, 'epgNow должен находить текущую передачу');
    assert.strictEqual(cur.title, 'Текущая');
    assert.strictEqual(cur.percent, 50);
    assert.strictEqual(H.epgNow(progs, 2000).percent, 0);
    assert.strictEqual(H.epgNow(progs, 2999).percent, 100);
    assert.strictEqual(H.epgNow(progs, 5000), null);
    assert.strictEqual(H.epgNow([], 2500), null);
    assert.strictEqual(H.epgNow(null, 2500), null);
}

// 2. buildCard: логотип, монограмма при отсутствии/ошибке, EPG, hover:enter и hover:long
{
    const calls = [];
    const chWithLogo = { id: 'c1', name: 'Первый <канал>', logo: 'https://img/1.png', url: 'http://1' };
    const chNoLogo = { id: 'c2', name: 'НТВ', logo: '', url: 'http://2' };
    const list = [chWithLogo, chNoLogo];
    const nowSec = Math.floor(Date.now() / 1000);
    const { ctx } = loadHome({
        fusionIptv: {
            programs(ch) { return ch.id === 'c1' ? [[nowSec - 300, nowSec + 300, 'Новости <24>', '']] : []; },
            play(ch, l) { calls.push(['play', ch.id, l.length]); },
            cardMenu(ch, l) { calls.push(['menu', ch.id, l.length]); }
        }
    });
    const H = ctx.IptvHome;

    // Карточка с логотипом и EPG
    const c1 = H.buildCard(chWithLogo, list);
    assert.ok(c1 && typeof c1.render === 'function', 'buildCard должен возвращать объект с render()');
    const el1 = c1.render();
    assert.ok(el1.hasClass('iptvh-card') && el1.hasClass('selector'));
    assert.strictEqual(el1.find('.iptvh-card__name').text(), 'Первый <канал>');
    assert.strictEqual(el1.find('img').attr('src'), 'https://img/1.png');
    assert.strictEqual(el1.find('.iptvh-card__view').length, 1);
    assert.strictEqual(el1.find('.iptvh-card__bar').length, 1);
    assert.strictEqual(el1.find('.iptvh-card__prog').text(), 'Новости <24>');
    assert.strictEqual(el1.find('.iptvh-card__fill').css('width'), '50%');

    // Ошибка загрузки логотипа -> показывается монограмма
    el1.find('img').trigger('error');
    assert.strictEqual(el1.find('.iptvh-card__mono').length, 1);
    assert.strictEqual(el1.find('.iptvh-card__mono').text(), 'П<');

    // hover:enter -> play(ch, list); hover:long -> cardMenu(ch, list)
    el1.trigger('hover:enter');
    el1.trigger('hover:long');
    assert.deepStrictEqual(calls, [['play', 'c1', 2], ['menu', 'c1', 2]]);

    // Карточка без логотипа и без EPG
    const c2 = H.buildCard(chNoLogo, list);
    const el2 = c2.render();
    assert.strictEqual(el2.find('img').length, 0);
    assert.strictEqual(el2.find('.iptvh-card__mono').text(), 'НТ');
    assert.strictEqual(el2.find('.iptvh-card__bar').length, 0);
    assert.strictEqual(el2.find('.iptvh-card__prog').length, 0);
}

// 3. init, защита от повторной инициализации, syncRows и отсутствие ContentRows
{
    let cfg = { enabled: true, source: 'both', position: 'top' };
    let onChangeCb = null;
    const { ctx, rows } = loadHome({
        appready: true,
        fusionIptv: {
            configured: () => true,
            homeConfig: () => cfg,
            onHomeChange: (fn) => { onChangeCb = fn; }
        }
    });
    assert.strictEqual(rows.length, 3, 'Должны зарегистрироваться 3 строки (спорт + избранное + недавние)');
    assert.strictEqual(rows[0].name, 'fusion_tv_sport_today');
    assert.strictEqual(rows[1].name, 'fusion_tv_fav');
    assert.strictEqual(rows[2].name, 'fusion_tv_recent');
    assert.deepStrictEqual(Array.from(rows[0].screen), ['main']);
    assert.strictEqual(rows[0].index, 0);
    assert.strictEqual(rows[1].index, 1);
    assert.strictEqual(rows[2].index, 2);

    // Повторный init() не дублирует строки
    ctx.IptvHome.init();
    assert.strictEqual(rows.length, 3);

    // Смена позиции на bottom обновляет index без перезапуска
    cfg = { enabled: true, source: 'both', position: 'bottom' };
    assert.ok(typeof onChangeCb === 'function', 'home.js должен подписаться на onHomeChange');
    onChangeCb(cfg);
    assert.strictEqual(rows[0].index, 97);
    assert.strictEqual(rows[1].index, 98);
    assert.strictEqual(rows[2].index, 99);

    // Отсутствие Lampa.ContentRows не ломает загрузку
    assert.doesNotThrow(() => loadHome({ appready: true, noContentRows: true }));
}

// 4. Асинхронные колбэки ContentRows: !configured, disabled, source filter, empty, ready error, success + onMore
async function testRowCallbacks() {
    let configured = false;
    let cfg = { enabled: true, source: 'both', position: 'top' };
    let readyCalls = 0;
    let readyShouldFail = false;
    let favList = [];
    let recentList = [];
    let openedPlugin = 0;

    const { rows } = loadHome({
        appready: true,
        fusionIptv: {
            configured: () => configured,
            homeConfig: () => cfg,
            onHomeChange: () => { },
            ready: () => {
                readyCalls++;
                return readyShouldFail ? Promise.reject(new Error('net err')) : Promise.resolve();
            },
            favChannels: () => favList,
            recentChannels: () => recentList,
            programs: () => [],
            openPlugin: () => { openedPlugin++; }
        }
    });

    const callRow = (row) => new Promise((res) => row.call({}, 'main')(res));
    const favRowObj = rows.find((x) => x.name === 'fusion_tv_fav');

    // !configured() -> { results: [] } и без вызова ready()
    let r = await callRow(favRowObj);
    assert.strictEqual(r.results.length, 0);
    assert.strictEqual(readyCalls, 0);

    // configured + выключено в настройках -> { results: [] } и без ready()
    configured = true;
    cfg = { enabled: false, source: 'both', position: 'top' };
    r = await callRow(favRowObj);
    assert.strictEqual(r.results.length, 0);
    assert.strictEqual(readyCalls, 0);

    // source = 'recent' -> строка fav возвращает пусто
    cfg = { enabled: true, source: 'recent', position: 'top' };
    r = await callRow(favRowObj);
    assert.strictEqual(r.results.length, 0);
    assert.strictEqual(readyCalls, 0);

    // ошибка ready() -> { results: [] } без падения
    cfg = { enabled: true, source: 'both', position: 'top' };
    readyShouldFail = true;
    r = await callRow(favRowObj);
    assert.strictEqual(r.results.length, 0);
    assert.strictEqual(readyCalls, 1);

    // успех с пустым списком -> { results: [] }
    readyShouldFail = false;
    r = await callRow(favRowObj);
    assert.strictEqual(r.results.length, 0);

    // успех с каналами (>12 штук) -> title, results, view === results.length (чтобы прокручивались все), createInstance на элементе, onMore
    favList = [];
    for (let i = 1; i <= 15; i++) favList.push({ id: 'f' + i, name: 'Fav ' + i, url: 'http://f' + i });
    r = await callRow(favRowObj);
    assert.strictEqual(r.title, 'FusionTV — Избранное');
    assert.strictEqual(r.results.length, 15);
    assert.strictEqual(r.params.items.view, 15, 'view должен покрывать все каналы для корректной горизонтальной прокрутки');
    assert.strictEqual(r.params.createInstance, undefined, 'createInstance не должен быть на params строки (иначе Lampa заменит Line вместо Card)');
    assert.strictEqual(typeof r.results[0].params.createInstance, 'function');
    const inst = r.results[0].params.createInstance(r.results[0]);
    assert.strictEqual(typeof inst.use, 'function', 'Lampa Main вызывает card.use(...) в onInstance');
    inst.use({ onEnter: () => { throw new Error('Main onEnter не должен подменять запуск канала'); } });
    inst.create();
    assert.strictEqual(typeof inst.visible, 'function');
    assert.ok(inst.render(true).hasClass('iptvh-card'));
    r.onMore();
    assert.strictEqual(openedPlugin, 1);

    // длинный список избранного ограничивается MAX_HOME (40) карточками на главной
    favList = [];
    for (let i = 1; i <= 55; i++) favList.push({ id: 'f' + i, name: 'Fav ' + i, url: 'http://f' + i });
    r = await callRow(favRowObj);
    assert.strictEqual(r.results.length, 40, 'строка на главной должна ограничиваться 40 карточками');
    assert.strictEqual(r.params.items.view, 40);
}

// 5. Мост window.FusionIptv и настройки «На главной» в ui.js
async function testUiBridge() {
    const $ = makeJq();
    const store = {};
    const settingsComponents = [];
    const settingsParams = [];
    const pushedActivities = [];
    const playerOpens = [];
    let selectOpts = null;
    let reguestCalls = 0;
    let failFirstPlaylist = true;

    const m3u = [
        '#EXTM3U',
        '#EXTINF:-1 tvg-id="c1" group-title="Общие" catchup="default" catchup-days="3",Первый канал',
        'http://stream/1',
        '#EXTINF:-1 tvg-id="c2" group-title="18+",Ночной',
        'http://stream/2'
    ].join('\n');

    const core = require('./core.js');
    const ctx = {
        window: {},
        document: { currentScript: { src: 'https://example.com/iptv.js' } },
        $: $,
        IptvCore: core,
        IptvQR: () => ({ addData() { }, make() { }, createSvgTag() { return '<svg/>'; } }),
        IptvChangelog: '## 1.0\n- test\n',
        IptvPlayer: { open(ch, list, env) { playerOpens.push({ ch, list, env }); } },
        Image: function () { },
        Promise: Promise,
        Date: Date,
        Math: Math,
        Array: Array,
        Object: Object,
        String: String,
        RegExp: RegExp,
        Error: Error,
        setTimeout: setTimeout,
        clearTimeout: clearTimeout,
        appready: true,
        Lampa: {
            Storage: {
                get(k, def) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : def; },
                set(k, v) { store[k] = v; }
            },
            SettingsApi: {
                addComponent(c) { settingsComponents.push(c); },
                addParam(p) { settingsParams.push(p); }
            },
            Settings: { listener: { follow() { } }, update() { }, create() { } },
            Component: { add() { } },
            Listener: { follow() { } },
            Activity: { push(a) { pushedActivities.push(a); } },
            Controller: { enabled: () => ({ name: 'content' }), toggle() { } },
            Noty: { show() { } },
            Select: { show(o) { selectOpts = o; } },
            Reguest: function () {
                this.native = function (url, ok, err) {
                    reguestCalls++;
                    if (failFirstPlaylist) {
                        failFirstPlaylist = false;
                        return err({ status: 500 });
                    }
                    ok(m3u);
                };
            }
        }
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8'), ctx);
    const api = ctx.FusionIptv;

    // Новые методы моста присутствуют
    ['favChannels', 'recentChannels', 'isFav', 'toggleFav', 'play', 'cardMenu', 'openPlugin', 'homeConfig', 'onHomeChange'].forEach((m) => {
        assert.strictEqual(typeof api[m], 'function', 'FusionIptv.' + m + ' должен быть функцией');
    });

    // Подраздел настроек iptv_lite_home зарегистрирован с 4 параметрами
    assert.ok(settingsComponents.some((c) => c.component === 'iptv_lite_home'), 'Подраздел iptv_lite_home должен быть зарегистрирован');
    const homeParams = settingsParams.filter((p) => p.component === 'iptv_lite_home');
    assert.strictEqual(homeParams.length, 4, 'В разделе iptv_lite_home должно быть 4 настройки');

    // Дефолтная конфигурация homeConfig() и подписка onHomeChange
    assert.deepStrictEqual(
        JSON.parse(JSON.stringify(api.homeConfig())),
        { enabled: true, source: 'both', position: 'top', sportLive: true }
    );
    let changedCfg = null;
    api.onHomeChange((c) => { changedCfg = JSON.parse(JSON.stringify(c)); });
    store.iptv_lite_home_pos = 'bottom';
    const posParam = homeParams.find((p) => p.param.name === 'iptv_lite_home_pos');
    assert.ok(posParam && typeof posParam.onChange === 'function');
    posParam.onChange();
    assert.deepStrictEqual(changedCfg, { enabled: true, source: 'both', position: 'bottom', sportLive: true });

    // ready() при ошибке сбрасывает readyP и позволяет повторить загрузку; параллельные вызовы разделяют один запрос
    store.iptv_lite_url = 'https://example.com/list.m3u8';
    await assert.rejects(() => api.ready());
    await Promise.all([api.ready(), api.ready()]);
    assert.strictEqual(reguestCalls, 2);

    // Избранное, недавние и фильтры (recentOn, recentAdultOn)
    const ch1 = api.channels()[0];
    const ch2 = api.channels()[1];
    assert.strictEqual(api.isFav(ch1), false);
    api.toggleFav(ch1);
    assert.strictEqual(api.isFav(ch1), true);
    assert.strictEqual(api.favChannels().length, 1);

    store.iptv_lite_hist = ['c1', 'c2'];
    assert.strictEqual(api.recentChannels().length, 2);
    store.iptv_lite_recent_adult = 'false';
    assert.strictEqual(api.recentChannels().length, 1);
    store.iptv_lite_recent = 'false';
    assert.strictEqual(api.recentChannels().length, 0);

    // play() и openPlugin()
    api.play(ch1, [ch1]);
    assert.strictEqual(playerOpens.length, 1);
    assert.strictEqual(playerOpens[0].ch.id, 'c1');
    assert.strictEqual(playerOpens[0].list.length, 1);

    api.openPlugin();
    assert.strictEqual(pushedActivities.length, 1);
    assert.strictEqual(pushedActivities[0].component, 'iptv_lite');

    // cardMenu()
    let menuChanged = 0;
    api.cardMenu(ch1, [ch1], () => { menuChanged++; });
    assert.ok(selectOpts && selectOpts.items.length === 4, 'В меню канала с архивом должно быть 4 пункта');
    const favItem = selectOpts.items.find((i) => i.act === 'fav');
    selectOpts.onSelect(favItem);
    assert.strictEqual(menuChanged, 1);
    assert.strictEqual(api.isFav(ch1), false);
}

// 6. Фильтрация 18+ при смене iptv_lite_adult без открытия экрана плагина
async function testAdultFilterWithoutPlugin() {
    const $ = makeJq();
    const store = { iptv_lite_url: 'https://example.com/list1.m3u8' };
    const settingsParams = [];
    const m3u = [
        '#EXTM3U',
        '#EXTINF:-1 tvg-id="c1" group-title="Общие",Первый канал',
        'http://stream/1',
        '#EXTINF:-1 tvg-id="c2" group-title="18+",Ночной',
        'http://stream/2'
    ].join('\n');

    const core = require('./core.js');
    const ctx = {
        window: {},
        document: { currentScript: { src: 'https://example.com/iptv.js' } },
        $: $,
        IptvCore: core,
        IptvQR: () => ({ addData() { }, make() { }, createSvgTag() { return '<svg/>'; } }),
        IptvChangelog: '## 1.0\n- test\n',
        IptvPlayer: { open() { } },
        Image: function () { },
        Promise: Promise,
        Date: Date,
        Math: Math,
        Array: Array,
        Object: Object,
        String: String,
        RegExp: RegExp,
        Error: Error,
        setTimeout: setTimeout,
        clearTimeout: clearTimeout,
        appready: true,
        Lampa: {
            Storage: {
                get(k, def) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : def; },
                set(k, v) { store[k] = v; }
            },
            SettingsApi: {
                addComponent() { },
                addParam(p) { settingsParams.push(p); }
            },
            Settings: { listener: { follow() { } }, update() { }, create() { } },
            Component: { add() { } },
            Listener: { follow() { } },
            Activity: { push() { } },
            Controller: { enabled: () => ({ name: 'content' }), toggle() { } },
            Noty: { show() { } },
            Select: { show() { } },
            Reguest: function () {
                this.native = function (url, ok) { ok(m3u); };
            }
        }
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8'), ctx);
    const api = ctx.FusionIptv;

    await api.ready();
    const [ch1, ch2] = api.channels();
    api.toggleFav(ch1);
    api.toggleFav(ch2);
    store.iptv_lite_hist = ['c1', 'c2'];
    assert.strictEqual(api.channels().length, 2);
    assert.strictEqual(api.favChannels().length, 2);
    assert.strictEqual(api.recentChannels().length, 2);

    store.iptv_lite_pl_opts = { main: { adult: true } };
    api.setActivePlaylist('all');
    assert.strictEqual(api.channels().length, 1, 'После включения скрытия 18+ для плейлиста канал 18+ должен исчезнуть из channels()');
    assert.strictEqual(api.favChannels().length, 1, 'После включения скрытия 18+ для плейлиста канал 18+ должен исчезнуть из favChannels()');
    assert.strictEqual(api.favChannels()[0].id, 'c1');
    assert.strictEqual(api.recentChannels().length, 1, 'После включения скрытия 18+ для плейлиста канал 18+ должен исчезнуть из recentChannels()');

    store.iptv_lite_pl_opts = { main: { adult: false } };
    api.setActivePlaylist('all');
    assert.strictEqual(api.channels().length, 2, 'После выключения скрытия 18+ для плейлиста канал 18+ должен вернуться в channels()');
    assert.strictEqual(api.favChannels().length, 2);
    assert.strictEqual(api.recentChannels().length, 2);
}

// 7. Перезагрузка плейлиста при смене iptv_lite_url без открытия экрана плагина
async function testPlaylistReloadWithoutPlugin() {
    const $ = makeJq();
    const store = { iptv_lite_url: 'https://example.com/list1.m3u8' };
    const settingsParams = [];
    const requestedUrls = [];
    const playlists = {
        'https://example.com/list1.m3u8': '#EXTM3U\n#EXTINF:-1 tvg-id="c1" group-title="Общие",Старый канал\nhttp://stream/1',
        'https://example.com/list2.m3u8': '#EXTM3U\n#EXTINF:-1 tvg-id="c9" group-title="Общие",Новый канал\nhttp://stream/9'
    };

    const core = require('./core.js');
    const ctx = {
        window: {},
        document: { currentScript: { src: 'https://example.com/iptv.js' } },
        $: $,
        IptvCore: core,
        IptvQR: () => ({ addData() { }, make() { }, createSvgTag() { return '<svg/>'; } }),
        IptvChangelog: '## 1.0\n- test\n',
        IptvPlayer: { open() { } },
        Image: function () { },
        Promise: Promise,
        Date: Date,
        Math: Math,
        Array: Array,
        Object: Object,
        String: String,
        RegExp: RegExp,
        Error: Error,
        setTimeout: setTimeout,
        clearTimeout: clearTimeout,
        appready: true,
        Lampa: {
            Storage: {
                get(k, def) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : def; },
                set(k, v) { store[k] = v; }
            },
            SettingsApi: {
                addComponent() { },
                addParam(p) { settingsParams.push(p); }
            },
            Settings: { listener: { follow() { } }, update() { }, create() { } },
            Component: { add() { } },
            Listener: { follow() { } },
            Activity: { push() { } },
            Controller: { enabled: () => ({ name: 'content' }), toggle() { } },
            Noty: { show() { } },
            Select: { show() { } },
            Reguest: function () {
                this.native = function (url, ok, err) {
                    requestedUrls.push(url);
                    if (playlists[url]) return ok(playlists[url]);
                    err({ status: 404 });
                };
            }
        }
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8'), ctx);
    const api = ctx.FusionIptv;

    await api.ready();
    assert.deepStrictEqual(requestedUrls, ['https://example.com/list1.m3u8']);
    assert.strictEqual(api.channels()[0].id, 'c1');

    const refreshParam = settingsParams.find((p) => p.field && p.field.name === 'Обновить все плейлисты');
    assert.ok(refreshParam && typeof refreshParam.onChange === 'function', 'Кнопка обновления плейлистов должна иметь onChange');

    store.iptv_lite_url = 'https://example.com/list2.m3u8';
    refreshParam.onChange();

    await api.ready();
    assert.strictEqual(api.channels().length, 1);
    assert.strictEqual(api.channels()[0].id, 'c9');
    assert.strictEqual(api.channels()[0].name, 'Новый канал');
}

// 8. Строка «Сегодня играют» (сегодняшние матчи любимых команд из Спорт-центра)
async function testSportTodayRow() {
    let cfg = { enabled: true, source: 'both', position: 'top', sportLive: true };
    let hasFav = false;
    let todayEvents = [];
    let todayCalls = 0;
    let whereOpened = [];
    let sportOpened = 0;

    const { rows } = loadHome({
        appready: true,
        fusionIptv: {
            configured: () => false,
            homeConfig: () => cfg,
            onHomeChange: () => { }
        },
        fusionSport: {
            hasFavTeams: () => hasFav,
            todayFavEvents: () => { todayCalls++; return Promise.resolve(todayEvents); },
            isFavTeam: (lg, t) => t && t.id === 't1',
            leagueName: () => 'КХЛ',
            whereMenu: (ev) => { whereOpened.push(ev.id); },
            openSport: () => { sportOpened++; }
        }
    });

    const sportRowObj = rows.find((x) => x.name === 'fusion_tv_sport_today');
    const callRow = (row) => new Promise((res) => row.call({}, 'main')(res));

    // Нет любимых команд -> пусто, без сетевого запроса
    let r = await callRow(sportRowObj);
    assert.strictEqual(r.results.length, 0);
    assert.strictEqual(todayCalls, 0);

    // Выключено в настройках -> пусто
    hasFav = true;
    cfg = { enabled: true, source: 'both', position: 'top', sportLive: false };
    r = await callRow(sportRowObj);
    assert.strictEqual(r.results.length, 0);
    assert.strictEqual(todayCalls, 0);

    // Включено и есть сегодняшние матчи любимой команды (идущий + предстоящий)
    cfg = { enabled: true, source: 'both', position: 'top', sportLive: true };
    todayEvents = [
        {
            id: 'ev1',
            lg: 'khl',
            name: 'СКА — ЦСКА',
            state: 'in',
            status: '2-й период',
            start: 1700000000,
            home: { id: 't1', name: 'СКА', logo: 'https://img/ska.png', score: '2' },
            away: { id: 't2', name: 'ЦСКА', logo: 'https://img/cska.png', score: '1' },
            tv: ['КХЛ ТВ'],
            venue: ''
        },
        {
            id: 'ev2',
            lg: 'khl',
            name: 'СКА — Динамо',
            state: 'pre',
            status: '',
            start: 1700010000,
            home: { id: 't1', name: 'СКА', logo: '', score: '0' },
            away: { id: 't3', name: 'Динамо', logo: '', score: '0' },
            tv: [],
            venue: ''
        }
    ];
    r = await callRow(sportRowObj);
    assert.strictEqual(r.title, 'Fusion TV - Спорт-центр — Сегодня играют');
    assert.strictEqual(r.results.length, 2);
    assert.strictEqual(r.params.items.view, 2);
    assert.strictEqual(r.params.createInstance, undefined);
    const cardLive = r.results[0].params.createInstance(r.results[0]);
    assert.strictEqual(typeof cardLive.use, 'function');
    assert.strictEqual(typeof cardLive.visible, 'function');
    const elLive = cardLive.render();
    assert.ok(elLive.hasClass('iptvh-sport'));
    assert.strictEqual(elLive.find('.iptvh-sport__lg').text(), 'КХЛ');
    assert.ok(elLive.find('.iptvh-sport__live').text().indexOf('LIVE') >= 0);
    assert.strictEqual(elLive.find('.iptvh-card__name').text(), 'СКА — ЦСКА');
    elLive.trigger('hover:enter');
    assert.deepStrictEqual(whereOpened, ['ev1']);

    // Предстоящий матч: время вместо LIVE и без счёта
    const cardPre = r.results[1].params.createInstance(r.results[1]);
    const elPre = cardPre.render();
    assert.strictEqual(elPre.find('.iptvh-sport__live').length, 0);
    assert.strictEqual(elPre.find('.iptvh-sport__st').length, 1);
    assert.strictEqual(elPre.find('.iptvh-sport__sc').text(), '');

    r.onMore();
    assert.strictEqual(sportOpened, 1);

    // Проверяем мост window.FusionSport из sport.js: back >= 1 для учёта часовых поясов ESPN (НХЛ/НБА ночью по МСК)
    const $s = makeJq();
    let capturedOpts = null;
    const sportStore = {
        fusion_sport_cfg: {
            sports: ['hockey'],
            leagues: ['e:hockey/nhl'],
            teams: [{ lg: 'e:hockey/nhl', id: '26', name: 'Florida Panthers', logo: '' }]
        }
    };
    const nowT = Math.floor(Date.now() / 1000);
    const today0 = require('./sport-core.js').dayStart(nowT);
    const sportCtx = {
        window: {},
        $: $s,
        Promise: Promise,
        Date: Date,
        Math: Math,
        Array: Array,
        Object: Object,
        String: String,
        JSON: JSON,
        setTimeout: setTimeout,
        clearTimeout: clearTimeout,
        setInterval: () => 0,
        clearInterval: () => { },
        appready: true,
        SportCore: Object.assign({}, require('./sport-core.js'), {
            loadLeagues(deps, ids, opts) {
                capturedOpts = opts;
                return Promise.resolve({
                    events: [{
                        id: 'nhl1', lg: 'e:hockey/nhl', name: 'Florida Panthers — Pittsburgh Penguins',
                        state: 'post', status: 'Завершён', start: today0 + 3 * 3600,
                        home: { id: '26', name: 'Florida Panthers', logo: '', score: '2' },
                        away: { id: '16', name: 'Pittsburgh Penguins', logo: '', score: '0' },
                        tv: [], venue: ''
                    }, {
                        id: 'nhl2', lg: 'e:hockey/nhl', name: 'Florida Panthers — Boston Bruins',
                        state: 'in', status: '3-й период', start: today0 - 3600,
                        home: { id: '26', name: 'Florida Panthers', logo: '', score: '3' },
                        away: { id: '1', name: 'Boston Bruins', logo: '', score: '2' },
                        tv: [], venue: ''
                    }]
                });
            }
        }),
        Lampa: {
            Storage: {
                get(k, def) { return Object.prototype.hasOwnProperty.call(sportStore, k) ? sportStore[k] : def; },
                set(k, v) { sportStore[k] = v; }
            },
            Component: { add() { } },
            Listener: { follow() { } },
            Activity: { push() { } },
            Controller: { enabled: () => ({ name: 'content' }), toggle() { } },
            Noty: { show() { } },
            Select: { show() { } }
        }
    };
    sportCtx.window = sportCtx;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'sport.js'), 'utf8'), sportCtx);
    assert.ok(sportCtx.FusionSport && sportCtx.FusionSport.hasFavTeams());
    const evs = await sportCtx.FusionSport.todayFavEvents();
    assert.ok(capturedOpts && capturedOpts.back >= 1 && capturedOpts.fwd >= 1, 'todayFavEvents должен запрашивать back>=1 и fwd>=1 из-за часовых поясов ESPN');
    assert.strictEqual(evs.length, 2, 'идущий матч, начавшийся до полуночи, должен оставаться в Сегодня играют');
    assert.strictEqual(evs[0].id, 'nhl2');
    assert.strictEqual(evs[1].id, 'nhl1');
}

// 9. Единый плеер IptvPlayer для всех запусков архива (FusionIptv.watch и cardMenu -> Архив)
async function testUnifiedArchive() {
    const $ = makeJq();
    const store = { iptv_lite_url: 'https://example.com/list.m3u8' };
    const playerOpens = [];
    let directPlayerCalls = 0;
    let selectOpts = null;
    const nowSec = Math.floor(Date.now() / 1000);
    const pastProg = [nowSec - 3600, nowSec - 1800, 'Прошедший матч', 'Описание'];
    const liveProg = [nowSec - 1800, nowSec + 1800, 'Прямой эфир', ''];

    const m3u = [
        '#EXTM3U',
        '#EXTINF:-1 tvg-id="c1" group-title="Спорт" catchup="default" catchup-days="3",Матч ТВ',
        'http://stream/1',
        '#EXTINF:-1 tvg-id="c2" group-title="Общие",Первый',
        'http://stream/2'
    ].join('\n');

    const fakeIdb = {
        open() {
            const req = {};
            setTimeout(() => {
                req.result = {
                    transaction() {
                        const tx = {
                            objectStore() {
                                return { get() { return { result: { updated: Date.now(), map: { c1: [pastProg, liveProg] } } }; } };
                            }
                        };
                        setTimeout(() => { if (tx.oncomplete) tx.oncomplete(); }, 0);
                        return tx;
                    },
                    close() { }
                };
                if (req.onsuccess) req.onsuccess();
            }, 0);
            return req;
        }
    };

    const core = require('./core.js');
    const ctx = {
        window: {},
        indexedDB: fakeIdb,
        document: { currentScript: { src: 'https://example.com/iptv.js' } },
        $: $,
        IptvCore: core,
        IptvQR: () => ({ addData() { }, make() { }, createSvgTag() { return '<svg/>'; } }),
        IptvChangelog: '## 1.0\n- test\n',
        IptvPlayer: { open(ch, list, env, arch) { playerOpens.push({ ch, list, env, arch }); } },
        Image: function () { },
        Promise: Promise,
        Date: Date,
        Math: Math,
        Array: Array,
        Object: Object,
        String: String,
        RegExp: RegExp,
        Error: Error,
        setTimeout: setTimeout,
        clearTimeout: clearTimeout,
        appready: true,
        Lampa: {
            Storage: {
                get(k, def) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : def; },
                set(k, v) { store[k] = v; }
            },
            SettingsApi: { addComponent() { }, addParam() { } },
            Settings: { listener: { follow() { } }, update() { }, create() { } },
            Component: { add() { } },
            Listener: { follow() { } },
            Activity: { push() { } },
            Controller: { enabled: () => ({ name: 'content' }), toggle() { } },
            Noty: { show() { } },
            Select: { show(o) { selectOpts = o; } },
            Player: {
                play() { directPlayerCalls++; },
                playlist() { directPlayerCalls++; }
            },
            Reguest: function () {
                this.native = function (url, ok) { ok(m3u); };
            }
        }
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8'), ctx);
    const api = ctx.FusionIptv;

    await api.ready();
    const ch1 = api.channels()[0];
    const progs = api.programs(ch1);
    assert.strictEqual(progs.length, 2);

    // 1) FusionIptv.watch(ch, pastProg) -> IptvPlayer.open(ch, S.channels, env, pastProg)
    api.watch(ch1, progs[0]);
    assert.strictEqual(directPlayerCalls, 0, 'watch не должен вызывать Lampa.Player.play напрямую');
    assert.strictEqual(playerOpens.length, 1, 'watch должен открывать архив через IptvPlayer.open');
    assert.strictEqual(playerOpens[0].ch.id, 'c1');
    assert.strictEqual(playerOpens[0].list.length, 2, 'watch должен передавать S.channels');
    assert.strictEqual(playerOpens[0].arch, progs[0], 'watch должен передавать архивную передачу 4-м аргументом');

    // 2) cardMenu(ch, [ch1]) -> «Архив» -> выбор дня -> выбор передачи -> IptvPlayer.open(ch, [ch1], env, pastProg)
    api.cardMenu(ch1, [ch1]);
    const archItem = selectOpts.items.find((x) => x.act === 'arch');
    assert.ok(archItem, 'в cardMenu должен быть пункт «Архив»');
    selectOpts.onSelect(archItem);
    // выбираем день
    selectOpts.onSelect(selectOpts.items[0]);
    await new Promise((r) => setTimeout(r, 10));
    // выбираем передачу
    selectOpts.onSelect(selectOpts.items[0]);
    assert.strictEqual(directPlayerCalls, 0, 'archiveMenu не должен вызывать Lampa.Player.play напрямую');
    assert.strictEqual(playerOpens.length, 2, 'archiveMenu должен открывать архив через IptvPlayer.open');
    assert.strictEqual(playerOpens[1].list.length, 1, 'homeCardMenu должен пробрасывать переданный list в playArchive');
    assert.strictEqual(playerOpens[1].arch, progs[0]);
}

// 10. Восстановление контроллера перед открытием плеера/«Где смотреть» из Lampa.Select и защита от гонки loadPlaylist
async function testSelectFocusAndRace() {
    // 10a. homeCardMenu -> Смотреть и Архив восстанавливают 'content' до IptvPlayer.open
    let activeCtrl = 'content';
    let selectOpts = null;
    const ctrlsAtOpen = [];
    const nowSec = Math.floor(Date.now() / 1000);
    const pastProg = [nowSec - 3600, nowSec - 1800, 'Вчерашняя', ''];
    const m3u1 = '#EXTM3U\n#EXTINF:-1 tvg-id="c1" catchup="default" catchup-days="3",Старый\nhttp://old/1\n';
    const m3u2 = '#EXTM3U\n#EXTINF:-1 tvg-id="c2",Новый\nhttp://new/2\n';
    const store = { iptv_lite_url: 'https://example.com/1.m3u8' };
    const pendingReqs = [];
    const settingsParams = [];
    const fakeIdb = {
        open() {
            const req = {};
            setTimeout(() => {
                req.result = {
                    transaction() {
                        const tx = {
                            objectStore() {
                                return { get() { return { result: { updated: Date.now(), map: { c1: [pastProg] } } }; } };
                            }
                        };
                        setTimeout(() => { if (tx.oncomplete) tx.oncomplete(); }, 0);
                        return tx;
                    },
                    close() { }
                };
                if (req.onsuccess) req.onsuccess();
            }, 0);
            return req;
        }
    };
    const ctx = {
        window: {},
        indexedDB: fakeIdb,
        document: { currentScript: { src: 'https://example.com/iptv.js' } },
        $: makeJq(),
        IptvCore: require('./core.js'),
        IptvQR: () => ({ addData() { }, make() { }, createSvgTag() { return '<svg/>'; } }),
        IptvChangelog: '## 1.0\n- test\n',
        IptvPlayer: { open() { ctrlsAtOpen.push(activeCtrl); } },
        Image: function () { },
        Promise: Promise, Date: Date, Math: Math, Array: Array, Object: Object, String: String, RegExp: RegExp, Error: Error,
        setTimeout: setTimeout, clearTimeout: clearTimeout, appready: true,
        Lampa: {
            Storage: {
                get(k, def) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : def; },
                set(k, v) { store[k] = v; }
            },
            SettingsApi: { addComponent() { }, addParam(p) { settingsParams.push(p); } },
            Settings: { listener: { follow() { } }, update() { }, create() { } },
            Component: { add() { } },
            Listener: { follow() { } },
            Activity: { push() { } },
            Controller: { enabled: () => ({ name: activeCtrl }), toggle(n) { activeCtrl = n; } },
            Noty: { show() { } },
            Select: { show(o) { selectOpts = o; activeCtrl = 'select'; } },
            Reguest: function () {
                this.native = function (url, ok) { pendingReqs.push({ url, ok }); };
            }
        }
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8'), ctx);
    const api = ctx.FusionIptv;

    // 10b. Гонка при смене URL: старый запрос приходит позже, но не перезаписывает новый список
    const p1 = api.ready();
    await new Promise((r) => setTimeout(r, 15));
    assert.strictEqual(pendingReqs.length, 1);
    store.iptv_lite_url = 'https://example.com/2.m3u8';
    api.reload();
    const p2 = api.ready();
    await new Promise((r) => setTimeout(r, 15));
    assert.strictEqual(pendingReqs.length, 2);
    // Сначала завершается новый запрос, потом устаревший старый
    pendingReqs[1].ok(m3u2);
    await p2;
    assert.strictEqual(api.channels().length, 1);
    assert.strictEqual(api.channels()[0].id, 'c2');
    pendingReqs[0].ok(m3u1);
    await p1;
    assert.strictEqual(api.channels().length, 1, 'устаревший ответ loadPlaylist не должен перезаписывать актуальные каналы');
    assert.strictEqual(api.channels()[0].id, 'c2');

    // Проверка восстановления контроллера из homeCardMenu -> Смотреть и Архив
    const ch1 = { id: 'c1', name: 'Канал 1', url: 'http://1', catchup: 1 };
    activeCtrl = 'content';
    api.cardMenu(ch1, [ch1]);
    assert.strictEqual(activeCtrl, 'select');
    selectOpts.onSelect(selectOpts.items.find((i) => i.act === 'play'));
    assert.strictEqual(ctrlsAtOpen[0], 'content', 'перед playLive из cardMenu контроллер должен вернуться в content');

    activeCtrl = 'content';
    api.cardMenu(ch1, [ch1]);
    selectOpts.onSelect(selectOpts.items.find((i) => i.act === 'arch'));
    selectOpts.onSelect(selectOpts.items[0]);
    await new Promise((r) => setTimeout(r, 10));
    selectOpts.onSelect(selectOpts.items[0]);
    assert.strictEqual(ctrlsAtOpen[1], 'content', 'перед playArchive из archiveMenu контроллер должен вернуться в content');

    // 10c. home.js hover:long на спортивной карточке восстанавливает контроллер перед whereMenu
    let ctrlAtWhere = null;
    activeCtrl = 'content';
    const { ctx: hCtx } = loadHome({
        fusionSport: {
            leagueName: () => 'NHL',
            whereMenu: () => { ctrlAtWhere = activeCtrl; }
        }
    });
    hCtx.Lampa.Controller = { enabled: () => ({ name: activeCtrl }), toggle(n) { activeCtrl = n; } };
    hCtx.Lampa.Select = { show(o) { selectOpts = o; activeCtrl = 'select'; } };
    const sc = hCtx.IptvHome.buildSportCard({ id: 'e1', name: 'A — B', lg: 'nhl', state: 'in', status: 'Live' });
    sc.render().trigger('hover:long');
    assert.strictEqual(activeCtrl, 'select');
    selectOpts.onSelect(selectOpts.items.find((i) => i.act === 'where'));
    assert.strictEqual(ctrlAtWhere, 'content', 'перед whereMenu из hover:long контроллер должен вернуться в content');
}

// 11. Фоллбэк http:// -> https:// при загрузке плейлиста (Mixed Content / 301 без CORS)
async function testPlaylistHttpsFallback() {
    const m3u = '#EXTM3U\n#EXTINF:-1 tvg-id="c1",Канал 1\nhttps://stream/1.m3u8\n';

    function runCase(initialUrl, handler) {
        const store = { iptv_lite_url: initialUrl };
        const requested = [];
        const ctx = {
            window: {},
            document: { currentScript: { src: 'https://example.com/iptv.js' } },
            $: makeJq(),
            IptvCore: require('./core.js'),
            IptvQR: () => ({ addData() { }, make() { }, createSvgTag() { return '<svg/>'; } }),
            IptvChangelog: '## 1.0\n- test\n',
            IptvPlayer: { open() { } },
            Image: function () { },
            Promise: Promise, Date: Date, Math: Math, Array: Array, Object: Object, String: String, RegExp: RegExp, Error: Error,
            setTimeout: setTimeout, clearTimeout: clearTimeout, appready: true,
            Lampa: {
                Storage: {
                    get(k, def) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : def; },
                    set(k, v) { store[k] = v; }
                },
                SettingsApi: { addComponent() { }, addParam() { } },
                Settings: { listener: { follow() { } }, update() { }, create() { } },
                Component: { add() { } },
                Listener: { follow() { } },
                Activity: { push() { } },
                Controller: { enabled: () => ({ name: 'content' }), toggle() { } },
                Noty: { show() { } },
                Select: { show() { } },
                Reguest: function () {
                    this.native = function (url, ok, err) {
                        requested.push(url);
                        handler(url, ok, err);
                    };
                }
            }
        };
        ctx.window = ctx;
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8'), ctx);
        return { api: ctx.FusionIptv, requested };
    }

    // 11a. http:// падает с status=0 -> повтор по https:// -> успех
    {
        const { api, requested } = runCase('http://tv.samuray.team/lst?key=abc', (url, ok, err) => {
            if (url.startsWith('http://')) err({ status: 0 });
            else ok(m3u);
        });
        await api.ready();
        assert.deepStrictEqual(requested, [
            'http://tv.samuray.team/lst?key=abc',
            'https://tv.samuray.team/lst?key=abc'
        ]);
        assert.strictEqual(api.channels().length, 1);
        assert.strictEqual(api.channels()[0].id, 'c1');
    }

    // 11b. http:// падает с status=0, https:// отвечает 403 -> ошибка содержит [403]
    {
        const { api, requested } = runCase('http://tv.samuray.team/lst?key=bad', (url, ok, err) => {
            if (url.startsWith('http://')) err({ status: 0 });
            else err({ status: 403 });
        });
        let errMsg = '';
        try { await api.ready(); } catch (e) { errMsg = e.message; }
        assert.deepStrictEqual(requested, [
            'http://tv.samuray.team/lst?key=bad',
            'https://tv.samuray.team/lst?key=bad'
        ]);
        assert.ok(errMsg.indexOf('[403]') >= 0, 'ожидали статус [403] от https-фоллбэка, получили: ' + errMsg);
    }

    // 11c. http:// вернул HTTP 404 -> фоллбэк на https:// не делается
    {
        const { api, requested } = runCase('http://tv.samuray.team/lst?key=404', (url, ok, err) => {
            err({ status: 404 });
        });
        let errMsg = '';
        try { await api.ready(); } catch (e) { errMsg = e.message; }
        assert.deepStrictEqual(requested, ['http://tv.samuray.team/lst?key=404']);
        assert.ok(errMsg.indexOf('[404]') >= 0);
    }

    // 11d. https:// упал с status=0 -> повторного запроса нет
    {
        const { api, requested } = runCase('https://tv.samuray.team/lst?key=down', (url, ok, err) => {
            err({ status: 0 });
        });
        let failed = false;
        try { await api.ready(); } catch (e) { failed = true; }
        assert.strictEqual(failed, true);
        assert.deepStrictEqual(requested, ['https://tv.samuray.team/lst?key=down']);
    }
}

// 12. bindFit: iPad landscape (вертикальный .navigation-bar), portrait (нижняя панель), скрытая панель и visualViewport.scale
async function testBindFitLayout() {
    function runFitCase(opts) {
        const node = { offsetTop: opts.top || 64, offsetParent: null, style: { height: '' } };
        const nav = opts.nav || null;
        const winListeners = {};
        const jq = makeJq();
        const wrappedJq = function (arg) {
            if (arg && arg.document === ctx.document) {
                const api = {
                    on(ev, fn) { winListeners[ev] = fn; return api; },
                    off(ev) { delete winListeners[ev]; return api; }
                };
                return api;
            }
            return jq(arg);
        };
        const ctx = {
            window: {},
            innerHeight: opts.innerHeight || 820,
            visualViewport: opts.visualViewport || null,
            getComputedStyle: () => (opts.navStyle || { display: 'flex', visibility: 'visible', opacity: '1' }),
            document: {
                currentScript: { src: 'https://example.com/iptv.js' },
                body: { contains: (n) => n === node },
                querySelector: (sel) => (sel === '.navigation-bar' ? nav : null)
            },
            $: wrappedJq,
            IptvCore: require('./core.js'),
            IptvQR: () => ({ addData() { }, make() { }, createSvgTag() { return '<svg/>'; } }),
            IptvChangelog: '## 1.0\n- test\n',
            IptvPlayer: { open() { } },
            Image: function () { },
            Promise: Promise, Date: Date, Math: Math, Array: Array, Object: Object, String: String, RegExp: RegExp, Error: Error,
            parseFloat: parseFloat, setTimeout: setTimeout, clearTimeout: clearTimeout, appready: true,
            Lampa: {
                Storage: { get(k, d) { return d; }, set() { } },
                SettingsApi: { addComponent() { }, addParam() { } },
                Settings: { listener: { follow() { } }, update() { }, create() { } },
                Component: { add() { } },
                Listener: { follow() { } },
                Activity: { push() { } },
                Controller: { enabled: () => ({ name: 'content' }), toggle() { } },
                Noty: { show() { } },
                Select: { show() { } },
                Reguest: function () { this.native = function () { }; }
            }
        };
        ctx.window = ctx;
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8'), ctx);
        const ctl = ctx.FusionIptv.bindFit(node);
        ctl.fit();
        ctl.destroy();
        return node.style.height;
    }

    // 12a. iPad landscape: вертикальный .navigation-bar на всю высоту экрана не должен сжимать UI до 200px
    assert.strictEqual(
        runFitCase({
            innerHeight: 820,
            top: 64,
            nav: { offsetHeight: 820, getBoundingClientRect: () => ({ top: 0, bottom: 820, width: 72, height: 820 }) }
        }),
        '748px',
        'вертикальный .navigation-bar на iPad в альбомном режиме не должен вычитаться из высоты'
    );

    // 12b. Портретный режим: горизонтальный нижний .navigation-bar корректно вычитается
    assert.strictEqual(
        runFitCase({
            innerHeight: 1024,
            top: 64,
            nav: { offsetHeight: 64, getBoundingClientRect: () => ({ top: 960, bottom: 1024, width: 768, height: 64 }) }
        }),
        '888px',
        'видимый горизонтальный нижний .navigation-bar должен вычитаться из высоты'
    );

    // 12c. Скрытый или уехавший за экран .navigation-bar не вычитается
    assert.strictEqual(
        runFitCase({
            innerHeight: 820,
            top: 64,
            nav: { offsetHeight: 64, getBoundingClientRect: () => ({ top: 756, bottom: 820, width: 1180, height: 64 }) },
            navStyle: { display: 'flex', visibility: 'hidden', opacity: '1' }
        }),
        '748px',
        'скрытый через visibility:hidden .navigation-bar не должен вычитаться'
    );
    assert.strictEqual(
        runFitCase({
            innerHeight: 820,
            top: 64,
            nav: { offsetHeight: 64, getBoundingClientRect: () => ({ top: 820, bottom: 884, width: 1180, height: 64 }) }
        }),
        '748px',
        'уехавший за нижнюю границу экрана .navigation-bar не должен вычитаться'
    );

    // 12d. visualViewport: при scale=1 используется vv.height, при pinch-zoom (scale>1) — innerHeight
    assert.strictEqual(
        runFitCase({
            innerHeight: 820,
            top: 64,
            visualViewport: { height: 780, scale: 1 }
        }),
        '708px',
        'при scale=1 должна использоваться visualViewport.height'
    );
    assert.strictEqual(
        runFitCase({
            innerHeight: 820,
            top: 64,
            visualViewport: { height: 500, scale: 1.5 }
        }),
        '748px',
        'при pinch-zoom (scale>1) не должен сжимать высоту по visualViewport.height'
    );
}

async function testMultiplePlaylists() {
    const store = {
        iptv_lite_url: 'https://p1.example/main.m3u',
        iptv_lite_playlists: [
            { id: 'pl2', name: 'Второй', url: 'https://p2.example/list.m3u', enabled: true },
            { id: 'pl3', name: 'Выключенный', url: 'https://p3.example/off.m3u', enabled: false },
            { id: 'pl4', name: 'Битый', url: 'https://p4.example/bad.m3u', enabled: true }
        ]
    };
    const requested = [];
    const ctx = {
        console, Promise, Set, Map, Date, Math, Object, Array, String, Number, Boolean, RegExp, Error, JSON,
        setTimeout, clearTimeout, setInterval, clearInterval,
        document: { currentScript: { src: 'https://example.com/iptv.js' }, head: { appendChild() {} }, body: { appendChild() {} }, createElement: () => ({ style: {}, appendChild() {}, addEventListener() {} }), querySelector: () => null },
        window: { addEventListener() {}, removeEventListener() {} },
        navigator: { userAgent: 'node' },
        IptvCore: require('./core.js'),
        IptvQR: () => ({ addData() {}, make() {}, createSvgTag: () => '<svg></svg>' }),
        IptvChangelog: '## 0.9.3\n- test',
        IptvPlayer: { open() {}, close() {} },
        $: () => ({ on() { return this; }, off() { return this; }, find() { return this; }, append() { return this; }, text() { return this; }, html() { return this; }, eq() { return this; }, addClass() { return this; }, toggleClass() { return this; }, remove() { return this; }, length: 0 }),
        Lampa: {
            Storage: {
                get: (k, d) => (k in store ? store[k] : d),
                set: (k, v) => { store[k] = v; },
                field: () => ''
            },
            Reguest: function () {
                this.native = (url, ok, err) => {
                    requested.push(url);
                    if (url.indexOf('p1.example') >= 0) ok('#EXTM3U\n#EXTINF:-1 tvg-id="c1",One\nhttps://s1/live1.m3u8\n');
                    else if (url.indexOf('p2.example') >= 0) ok('#EXTM3U\n#EXTINF:-1 tvg-id="c2",Two\nhttps://s2/live2.m3u8\n');
                    else err({ status: 500 });
                };
            },
            Noty: { show() {} },
            SettingsApi: { addComponent() {}, addParam() {} },
            Settings: { listener: { follow() {} }, create() {}, update() {} },
            Component: { add() {} },
            Platform: { current: () => 'browser', tv: () => false },
            Listener: { follow() {} },
            Controller: { enabled: () => ({ name: 'content' }), toggle() {} },
            Select: { show() {} }
        }
    };
    ctx.window.IptvCore = ctx.IptvCore;
    ctx.window.IptvQR = ctx.IptvQR;
    ctx.window.IptvChangelog = ctx.IptvChangelog;
    ctx.window.IptvPlayer = ctx.IptvPlayer;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8'), ctx);
    const api = ctx.window.FusionIptv;
    assert.strictEqual(api.configured(), true);
    assert.strictEqual(api.playlists().length, 4, 'allPlaylists должен вернуть основной + все дополнительные');
    await api.ready();
    assert.deepStrictEqual(requested, ['https://p1.example/main.m3u', 'https://p2.example/list.m3u', 'https://p4.example/bad.m3u'], 'выключенный плейлист не должен запрашиваться');
    const chs = api.channels();
    assert.strictEqual(chs.length, 2, 'каналы из рабочих плейлистов должны объединиться несмотря на ошибку одного');
    assert.strictEqual(chs[0].playlistName, 'Основной');
    assert.strictEqual(chs[1].playlistName, 'Второй');
    // Переключение активного плейлиста на лету (как в официальном IPTV Lampa)
    assert.strictEqual(api.activePlaylist(), 'all');
    api.setActivePlaylist('pl2');
    assert.strictEqual(api.activePlaylist(), 'pl2');
    assert.strictEqual(api.channels().length, 1);
    assert.strictEqual(api.channels()[0].name, 'Two');
    api.setActivePlaylist('pl3'); // выключенный плейлист -> откат к 'all'
    assert.strictEqual(api.activePlaylist(), 'all');
    assert.strictEqual(api.channels().length, 2);
}

Promise.resolve()
    .then(testRowCallbacks)
    .then(testUiBridge)
    .then(testAdultFilterWithoutPlugin)
    .then(testPlaylistReloadWithoutPlugin)
    .then(testSportTodayRow)
    .then(testUnifiedArchive)
    .then(testSelectFocusAndRace)
    .then(testPlaylistHttpsFallback)
    .then(testBindFitLayout)
    .then(testMultiplePlaylists)
    .then(() => {
        console.log('home ok');
    }).catch((err) => {
        console.error(err);
        process.exit(1);
    });
