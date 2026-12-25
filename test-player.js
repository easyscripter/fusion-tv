// Тесты экрана плеера на заглушках DOM и Лампы: node test-player.js
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const mk = () => {
    const node = {
        children: [], style: {}, className: '', _l: {},
        set textContent(v) { this._t = v; },
        get textContent() { return this._t; },
        set innerHTML(v) { this._html = v; this.children = []; },
        get innerHTML() { return this._html || ''; },
        appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
        removeChild(c) { this.children = this.children.filter((x) => x !== c); },
        addEventListener(n, f) { this._l[n] = f; },
        getBoundingClientRect() { return { left: 0, width: 100 }; },
        get firstChild() { return this._fc || (this._fc = mk()); },
        get lastChild() { return this._lc || (this._lc = mk()); }
    };
    return node;
};
const findCls = (root, cls) => {
    const out = [];
    const walk = (n) => {
        if (!n) return;
        if (n.className && n.className.split(/\s+/).indexOf(cls) >= 0) out.push(n);
        (n.children || []).forEach(walk);
    };
    walk(root);
    return out;
};
const timers = [];
const H = {}, PH = {}, CH = {}, PPH = {}, log = [];
let ctrl, keys, opened = false, toggled = [], curCtrl = 'prev';
let videoObj = { currentTime: 5, paused: false };
let panelVisible = false, panelShown = 0;
const bodyClasses = new Set();
global.document = {
    createElement: mk,
    head: mk(),
    body: Object.assign(mk(), {
        classList: {
            add(c) { bodyClasses.add(c); },
            remove(c) { bodyClasses.delete(c); },
            contains(c) { return bodyClasses.has(c); }
        }
    })
};
global.window = { ontouchstart: 1 };
global.setTimeout = (f) => { timers.push(f); return timers.length; };
global.clearTimeout = () => { };
global.setInterval = () => 0;
global.clearInterval = () => { };
let lastSelect = null, panelBtns = {};
const noop = { remove() { } };
global.Lampa = {
    Controller: {
        enabled: () => ({ name: curCtrl }),
        add: (n, c) => { ctrl = c; },
        toggle: (n) => { curCtrl = n; toggled.push(n); if (CH.toggle) CH.toggle({ name: n }); },
        listener: {
            follow: (n, f) => { CH[n] = f; },
            remove: (n, f) => { if (CH[n] === f) delete CH[n]; }
        }
    },
    Keypad: { listener: { follow: (n, f) => { keys = f; }, remove: (n, f) => { if (keys === f) keys = null; } } },
    Noty: { show: (m) => log.push('noty:' + m) },
    Platform: { tv: () => false },
    Select: { show: (opts) => { lastSelect = opts; curCtrl = 'select'; log.push('select:' + opts.title); } },
    Player: {
        listener: { follow: (n, f) => { PH[n] = f; }, remove: (n, f) => { if (PH[n] === f) delete PH[n]; } },
        opened: () => opened,
        play: (i) => { opened = true; log.push('play ' + i.url); },
        close() { opened = false; },
        runas() { }
    },
    PlayerPanel: {
        render: () => ({
            find: (sel) => {
                const b = panelBtns[sel];
                if (!b) return { length: 0 };
                return {
                    length: 1,
                    hasClass: (c) => !!b.hidden && c === 'hide',
                    trigger: (ev) => { log.push('panelBtn:' + sel + ':' + ev); if (b.onTrigger) b.onTrigger(); }
                };
            }
        })
    },
    PlayerVideo: {
        listener: { follow: (n, f) => { H[n] = f; }, remove: (n, f) => { if (H[n] === f) delete H[n]; } },
        video: () => videoObj,
        size: (v) => log.push('size:' + v),
        playpause: () => {
            log.push('playpause');
            if (videoObj) {
                videoObj.paused = !videoObj.paused;
                if (videoObj.paused && H.pause) H.pause();
                else if (!videoObj.paused && H.play) H.play();
            }
        },
        play: () => {
            log.push('vplay');
            if (videoObj) {
                videoObj.paused = false;
                if (H.play) H.play();
            }
        },
        pause: () => {
            log.push('vpause');
            if (videoObj) {
                videoObj.paused = true;
                if (H.pause) H.pause();
            }
        },
        to: (t) => log.push('seek ' + t),
        destroy() { },
        url: (u) => log.push('url ' + u)
    },
    Storage: { field: () => '', set: (k, v) => log.push('set:' + k + '=' + v) }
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
function run(start, fn, arch) {
    log.length = 0; toggled = []; opened = false; curCtrl = 'prev';
    videoObj = { currentTime: 5, paused: false };
    lastSelect = null; panelBtns = {}; timers.length = 0;
    IP.open(start, [A, B, E], env(), arch);
    try { fn(); } finally { IP.close(); }
    return log.slice();
}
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
l = run(A, () => { ctrl.right(); ctrl.right(); ctrl.enter(); keys({ code: 405 }); });
assert.deepStrictEqual(l, ['play live1', 'noty:Канал добавлен в избранное', 'noty:Канал убран из избранного']);

// красная кнопка открывает и закрывает гид; цифры и CH+ переключают каналы
l = run(A, () => { keys({ code: 403 }); keys({ code: 403 }); keys({ code: 427 }); flush(); });
assert.deepStrictEqual(l, ['play live1', 'url live2']);

// внешний плеер: экран плагина закрывается и возвращает прежний контроллер
run(A, () => { PH.external(); });
assert.strictEqual(toggled[toggled.length - 1], 'prev');

// R01: пауза/плей кнопкой в плашке и аппаратными клавишами (эфир и архив), сброс при смене канала, безопасная работа без playpause/video
{
    const btnByText = (t) => findCls(document.body, 'fp-btn').find((b) => b.textContent === t || b.innerHTML === t);
    const badgeEl = () => findCls(document.body, 'fp-badge')[0];

    // кнопка «Пауза» в прямом эфире и смена текста на «Плей» + бейдж «Пауза»
    l = run(A, () => {
        const b = btnByText('Пауза');
        assert.ok(b, 'в плашке должна быть кнопка «Пауза»');
        b.onclick();
        assert.strictEqual(b.textContent, 'Плей');
        assert.strictEqual(badgeEl().textContent, 'Пауза');
        assert.strictEqual(badgeEl().style.display, '');
        // аппаратная клавиша Space (32) снимает паузу
        keys({ code: 32 });
        assert.strictEqual(b.textContent, 'Пауза');
        assert.strictEqual(badgeEl().style.display, 'none');
        // MediaPlayPause (179), Pause (19), Tizen PlayPause (10252), MediaPlay (415)
        keys({ code: 179 });
        assert.strictEqual(b.textContent, 'Плей');
        keys({ code: 415 });
        assert.strictEqual(b.textContent, 'Пауза');
        keys({ code: 19 });
        assert.strictEqual(b.textContent, 'Плей');
        keys({ code: 10252 });
        assert.strictEqual(b.textContent, 'Пауза');
        // при переключении канала состояние паузы сбрасывается
        keys({ code: 179 });
        assert.strictEqual(b.textContent, 'Плей');
        keys({ code: 427 }); flush();
        assert.strictEqual(b.textContent, 'Пауза');
        assert.strictEqual(badgeEl().style.display, 'none');
    });
    assert.ok(l.includes('playpause'), 'кнопка паузы должна вызывать Lampa.PlayerVideo.playpause');

    // пауза в архиве показывает бейдж «Пауза · Архив»
    run(A, () => {
        guide(); ctrl.left(); ctrl.enter();
        assert.strictEqual(badgeEl().textContent, 'Архив');
        keys({ code: 32 });
        assert.strictEqual(badgeEl().textContent, 'Пауза · Архив');
        keys({ code: 32 });
        assert.strictEqual(badgeEl().textContent, 'Архив');
    });

    // безопасный фоллбэк без playpause и без video
    const origPP = Lampa.PlayerVideo.playpause;
    const origPlay = Lampa.PlayerVideo.play;
    Lampa.PlayerVideo.playpause = undefined;
    Lampa.PlayerVideo.play = undefined;
    run(A, () => {
        let pausedCalls = 0, playedCalls = 0;
        videoObj = { currentTime: 5, paused: false, pause() { pausedCalls++; this.paused = true; }, play() { playedCalls++; this.paused = false; } };
        keys({ code: 32 });
        assert.strictEqual(pausedCalls, 1);
        assert.strictEqual(badgeEl().textContent, 'Пауза');
        keys({ code: 415 });
        assert.strictEqual(playedCalls, 1);
        assert.strictEqual(badgeEl().style.display, 'none');
        // совсем без video не падает
        videoObj = null;
        assert.doesNotThrow(() => { keys({ code: 32 }); keys({ code: 415 }); });
    });
    Lampa.PlayerVideo.playpause = origPP;
    Lampa.PlayerVideo.play = origPlay;
}

// R02, R03, R04, R06i: «Аудио», «Субтитры», «Масштаб» и «PiP» через компактное меню «⋯ Ещё» (триггер .player-panel__* + fallback через Lampa.Select / PlayerVideo)
{
    const btnByText = (t) => findCls(document.body, 'fp-btn').find((b) => b.textContent === t || b.innerHTML === t);
    const openMore = (act) => {
        btnByText('⋯ Ещё').onclick();
        if (!lastSelect || lastSelect.title !== 'Меню плеера') btnByText('⋯ Ещё').onclick();
        assert.strictEqual(lastSelect.title, 'Меню плеера');
        const it = lastSelect.items.find((x) => x.act === act);
        assert.ok(it, 'в меню плеера должен быть пункт ' + act);
        lastSelect.onSelect(it);
        if (act !== 'pip' && timers.length) timers.pop()();
    };

    // 1. Аудиодорожки: без дорожек -> Noty; с дорожками из PlayerVideo.listener('tracks') -> Select и переключение
    l = run(A, () => {
        openMore('tracks');
        assert.ok(log.includes('noty:Нет доступных аудиодорожек'));
        const tracks = [{ name: 'Русский', selected: true }, { name: 'English', selected: false }];
        H.tracks({ tracks });
        openMore('tracks');
        assert.ok(lastSelect && lastSelect.title === 'Аудиодорожка');
        assert.strictEqual(lastSelect.items.length, 2);
        // пока открыт Select, горячие клавиши FusionTV (цифры, CH+, пауза) не перехватываются
        const before = log.length;
        keys({ code: 49 }); keys({ code: 427 }); keys({ code: 32 });
        assert.strictEqual(log.length, before);
        lastSelect.onSelect(lastSelect.items[1]);
        assert.strictEqual(tracks[0].selected, false);
        assert.strictEqual(tracks[1].selected, true);
        assert.strictEqual(curCtrl, 'iptv_player');
    });

    // 2. Субтитры: без субтитров -> Noty; с субтитрами -> Select с пунктом «Выключить» и переключением
    run(A, () => {
        openMore('subs');
        assert.ok(log.includes('noty:Нет доступных субтитров'));
        const subs = [{ label: 'RU', selected: false, mode: 'disabled' }];
        H.subs({ subs });
        openMore('subs');
        assert.ok(lastSelect && lastSelect.title === 'Субтитры');
        assert.strictEqual(lastSelect.items[0].title, 'Выключить');
        lastSelect.onSelect(lastSelect.items[1]);
        assert.strictEqual(subs[0].selected, true);
        assert.strictEqual(subs[0].mode, 'showing');
        assert.strictEqual(curCtrl, 'iptv_player');
        openMore('subs');
        lastSelect.onSelect(lastSelect.items[0]);
        assert.strictEqual(subs[0].selected, false);
        assert.strictEqual(subs[0].mode, 'disabled');
    });

    // 3. Масштаб экрана: Select -> Lampa.PlayerVideo.size + Storage.set + возврат контроллера
    l = run(A, () => {
        openMore('size');
        assert.ok(lastSelect && lastSelect.title === 'Масштаб экрана');
        const cover = lastSelect.items.find((x) => x.val === 'cover');
        assert.ok(cover);
        lastSelect.onSelect(cover);
        assert.strictEqual(curCtrl, 'iptv_player');
    });
    assert.ok(l.includes('size:cover'));
    assert.ok(l.includes('set:player_size=cover'));

    // 4. При наличии видимых кнопок в Lampa.PlayerPanel триггерит их напрямую (hover:enter)
    l = run(A, () => {
        panelBtns['.player-panel__tracks'] = { hidden: false };
        panelBtns['.player-panel__subs'] = { hidden: false };
        panelBtns['.player-panel__size'] = { hidden: false };
        openMore('tracks');
        ctrl.enter(); openMore('subs');
        ctrl.enter(); openMore('size');
    });
    assert.ok(l.includes('panelBtn:.player-panel__tracks:hover:enter'));
    assert.ok(l.includes('panelBtn:.player-panel__subs:hover:enter'));
    assert.ok(l.includes('panelBtn:.player-panel__size:hover:enter'));

    // 5. Фоллбэк масштаба без PlayerVideo.size (transform + актуальный Storage.field) и асинхронный playpause
    const origSize = Lampa.PlayerVideo.size;
    const origField = Lampa.Storage.field;
    const origPP2 = Lampa.PlayerVideo.playpause;
    let storedSize = 's115';
    Lampa.PlayerVideo.size = undefined;
    Lampa.Storage.field = (k) => (k === 'player_size' ? storedSize : '');
    Lampa.PlayerVideo.playpause = () => { log.push('async-playpause'); }; // без синхронного события и без смены video.paused
    run(A, () => {
        videoObj = { currentTime: 5, paused: false, style: {} };
        openMore('size');
        assert.strictEqual(lastSelect.items.find((x) => x.val === 's115').selected, true, 'openSize должен читать актуальный player_size');
        lastSelect.onSelect(lastSelect.items.find((x) => x.val === 's130'));
        assert.strictEqual(videoObj.style.objectFit, 'contain');
        assert.strictEqual(videoObj.style.transform, 'scale(1.3)');
        storedSize = 'cover';
        ctrl.enter();
        openMore('size');
        assert.strictEqual(lastSelect.items.find((x) => x.val === 'cover').selected, true);
        lastSelect.onSelect(lastSelect.items.find((x) => x.val === 'cover'));
        assert.strictEqual(videoObj.style.objectFit, 'cover');
        assert.strictEqual(videoObj.style.transform, '');
        // асинхронный playpause: статус паузы и бейдж переключаются оптимистично
        ctrl.enter();
        keys({ code: 32 });
        assert.strictEqual(findCls(document.body, 'fp-badge')[0].textContent, 'Пауза');
        keys({ code: 32 });
        assert.strictEqual(findCls(document.body, 'fp-badge')[0].style.display, 'none');
    });
    Lampa.PlayerVideo.size = origSize;
    Lampa.Storage.field = origField;
    Lampa.PlayerVideo.playpause = origPP2;

    // 6. PiP (картинка в картинке) через меню «⋯ Ещё» и скрытие при document.pictureInPictureEnabled === false
    run(A, () => {
        let pipCalled = 0;
        const origPipEnabled = global.document.pictureInPictureEnabled;
        global.document.pictureInPictureEnabled = true;
        videoObj = { currentTime: 5, paused: false, requestPictureInPicture: () => { pipCalled++; } };
        openMore('pip');
        assert.strictEqual(pipCalled, 1, 'должен вызываться requestPictureInPicture');
        global.document.pictureInPictureEnabled = false;
        ctrl.enter();
        btnByText('⋯ Ещё').onclick();
        assert.strictEqual(lastSelect.items.find((x) => x.act === 'pip'), undefined, 'PiP не должен показываться при pictureInPictureEnabled === false');
        global.document.pictureInPictureEnabled = origPipEnabled;
    });
}

// R05: IptvPlayer.open(ch, list, env, arch) сразу стартует в архивном режиме с бейджем, кнопкой «Эфир», перемоткой и автопереходом по ended
{
    const btnByText = (t) => findCls(document.body, 'fp-btn').find((b) => b.textContent === t || b.innerHTML === t);
    const badgeEl = () => findCls(document.body, 'fp-badge')[0];

    l = run(A, () => {
        assert.strictEqual(badgeEl().textContent, 'Архив', 'при старте с arch должен показываться бейдж «Архив»');
        const liveBtn = btnByText('Эфир');
        assert.ok(liveBtn && liveBtn.style.display === '', 'при старте с arch должна быть видна кнопка «Эфир»');
        // скрываем плашку и перематываем вправо
        ctrl.back();
        ctrl.right();
        // окончание архивной передачи переводит в прямой эфир
        H.ended();
        assert.strictEqual(liveBtn.style.display, 'none', 'после перехода в эфир кнопка «Эфир» должна скрыться');
    }, EPG[1]);
    assert.deepStrictEqual(l, ['play arch?96400-99999', 'seek 15', 'url live1']);
}

// Фикс синхронного события external при открытии внешнего плеера (не падает с null.started / null.hideTimer)
{
    const origPlay = Lampa.Player.play;
    const origClose = Lampa.Player.close;
    let closedCalled = 0;
    Lampa.Player.play = (i) => {
        opened = true;
        log.push('ext-play ' + i.url);
        if (PH.external) PH.external();
    };
    Lampa.Player.close = () => { closedCalled++; opened = false; };
    l = run(A, () => {
        assert.strictEqual(bodyClasses.has('fp-open'), false, 'fp-open должен быть снят после синхронного external');
        assert.strictEqual(closedCalled, 0, 'onExternal не должен вызывать Lampa.Player.close()');
        assert.strictEqual(curCtrl, 'prev', 'контроллер должен вернуться на prev');
    });
    assert.deepStrictEqual(l, ['ext-play live1']);
    Lampa.Player.play = origPlay;
    Lampa.Player.close = origClose;
    opened = false;
}

// Мультипросмотр: памятка 1 раз, 50/50 <-> PiP, swap, ◀/▶ фокус+muted, ▲/▼ переключение канала, изоляция ошибки, Back остаётся на активном канале
{
    const btnByText = (t) => findCls(document.body, 'fp-btn').find((b) => b.textContent === t || b.innerHTML === t);
    const store = {};
    log.length = 0; toggled = []; opened = false; curCtrl = 'prev';
    videoObj = { currentTime: 5, paused: false };
    lastSelect = null; panelBtns = {}; timers.length = 0;
    IP.open(A, [A, B, E], env({
        favChannels: () => [B],
        recentChannels: () => [A, B],
        allChannels: () => [A, B],
        getStore: (k, def) => (k in store ? store[k] : def),
        setStore: (k, v) => { store[k] = v; }
    }));
    try {
        btnByText('⋯ Ещё').onclick();
        lastSelect.onSelect(lastSelect.items.find((x) => x.act === 'mv'));
        timers.pop()();
        assert.strictEqual(store.iptv_lite_mv_tip, '1', 'памятка должна отметиться как показанная');
        assert.ok(log.some((x) => x.indexOf('Открывается 2 потока одновременно') >= 0), 'должна показаться памятка');
        assert.strictEqual(lastSelect.items[0].name, 'Избранное', 'сначала должно быть Избранное');
        // выбираем категорию «Избранное» -> канал B
        lastSelect.onSelect(lastSelect.items[0]);
        timers.pop()();
        assert.strictEqual(lastSelect.items[0].ch, B);
        lastSelect.onSelect(lastSelect.items[0]);

        const mvBox = findCls(document.body, 'fp-mv')[0];
        assert.ok(mvBox, 'контейнер мультипросмотра должен появиться');
        assert.strictEqual(mvBox.className, 'fp-mv fp-mv--split');
        const vids = findCls(mvBox, 'fp-mv-vid');
        assert.strictEqual(vids.length, 2, 'должно быть 2 video элемента');
        assert.strictEqual(vids[0].muted, false, 'левое окно активное со звуком');
        assert.strictEqual(vids[1].muted, true, 'правое окно на muted');

        // ▶ переносит фокус и звук на правое окно
        ctrl.right();
        assert.strictEqual(vids[0].muted, true);
        assert.strictEqual(vids[1].muted, false);

        // OK открывает меню действий: переключаем в PiP
        ctrl.enter();
        assert.strictEqual(lastSelect.title, 'Мультипросмотр');
        lastSelect.onSelect(lastSelect.items.find((x) => x.act === 'layout'));
        assert.strictEqual(mvBox.className, 'fp-mv fp-mv--pip');

        // Ошибка на 2-м окне не закрывает основное
        vids[1]._l.error();
        const errs = findCls(mvBox, 'fp-mv-err');
        assert.strictEqual(errs[0].style.display, 'none', 'ошибка не должна затрагивать 1-е окно');
        assert.strictEqual(errs[1].style.display, 'flex', 'ошибка должна отображаться во 2-м окне');

        // Назад закрывает 2-й экран и остаётся на активном канале (B) в полноэкранном IptvPlayer
        ctrl.back();
        assert.strictEqual(findCls(document.body, 'fp-mv').length, 0, 'fp-mv должен удалиться');
        assert.ok(log.some((x) => x === 'url live2'), 'после закрытия 2-го экрана должен открыться активный канал B');
    } finally {
        IP.close();
    }
}

// Перемотка прямого эфира: «↺ С начала» и timeshift по стрелке влево
{
    const btnByText = (t) => findCls(document.body, 'fp-btn').find((b) => b.textContent === t || b.innerHTML === t);
    l = run(A, () => {
        const rb = btnByText('↺ С начала');
        assert.ok(rb && rb.style.display === '', 'кнопка «↺ С начала» должна быть видна на канале с catchup');
        rb.onclick();
        assert.strictEqual(rb.style.display, 'none', 'после «↺ С начала» кнопка должна скрыться');
        const liveBtn = btnByText('Эфир');
        assert.ok(liveBtn && liveBtn.style.display === '', 'после «↺ С начала» должна показаться кнопка «Эфир»');
        liveBtn.onclick();
        assert.strictEqual(rb.style.display, '', 'после возврата в эфир «↺ С начала» снова видна');
        // скрываем плашку и жмём влево -> timeshift на 10 сек назад
        ctrl.back();
        ctrl.left();
        assert.strictEqual(liveBtn.style.display, '', 'стрелка влево в эфире включает timeshift');
    });
    assert.deepStrictEqual(l, ['play live1', 'url arch?99999-100000', 'url live1', 'url arch?99999-100000']);
}

// Восстановление Hls.js после mediaError в мультипросмотре
{
    const btnByText = (t) => findCls(document.body, 'fp-btn').find((b) => b.textContent === t || b.innerHTML === t);
    const hlsLog = [];
    const origHls = global.window.Hls;
    function FakeHls() {
        this._ev = {};
        this.on = (n, f) => { this._ev[n] = f; };
        this.loadSource = (u) => { hlsLog.push('load:' + u); };
        this.attachMedia = () => { hlsLog.push('attach'); };
        this.recoverMediaError = () => { hlsLog.push('recover'); };
        this.swapAudioCodec = () => { hlsLog.push('swapAudio'); };
        this.startLoad = () => { hlsLog.push('startLoad'); };
        this.destroy = () => { hlsLog.push('destroy'); };
        FakeHls.last = this;
    }
    FakeHls.isSupported = () => true;
    FakeHls.Events = { ERROR: 'hlsError', MANIFEST_PARSED: 'hlsManifestParsed' };
    FakeHls.ErrorTypes = { MEDIA_ERROR: 'mediaError', NETWORK_ERROR: 'networkError' };
    global.window.Hls = FakeHls;

    log.length = 0; toggled = []; opened = false; curCtrl = 'prev';
    videoObj = { currentTime: 5, paused: false };
    lastSelect = null; panelBtns = {}; timers.length = 0;
    IP.open(A, [A, B], env({
        favChannels: () => [B],
        recentChannels: () => [],
        allChannels: () => [A, B],
        getStore: () => '1',
        setStore: () => {}
    }));
    try {
        btnByText('⋯ Ещё').onclick();
        lastSelect.onSelect(lastSelect.items.find((x) => x.act === 'mv'));
        timers.pop()();
        lastSelect.onSelect(lastSelect.items[0]);
        timers.pop()();
        lastSelect.onSelect(lastSelect.items[0]);
        const hls2 = FakeHls.last;
        hls2._ev.hlsError(null, { fatal: true, type: 'mediaError' });
        hls2._ev.hlsError(null, { fatal: true, type: 'mediaError' });
        assert.ok(hlsLog.includes('recover'), 'должен вызываться recoverMediaError');
        assert.ok(hlsLog.includes('swapAudio'), 'на 2-й попытке должен вызываться swapAudioCodec');
        const errs = findCls(document.body, 'fp-mv-err');
        assert.strictEqual(errs[1].style.display, 'none', 'после успешного восстановления ошибка не должна показываться');
    } finally {
        IP.close();
        global.window.Hls = origHls;
    }
}

console.log('player ok');
