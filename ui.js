// Интерфейс IPTV-плагина для Лампы. Использует IptvCore и IptvQR (собираются в один файл через build.sh).
(function () {
    if (window.iptv_lite_ready || typeof Lampa === 'undefined') return;
    window.iptv_lite_ready = true;

    var C = window.IptvCore, QR = window.IptvQR;
    var DAY = 86400, PAGE = 48;
    var K = { url: 'iptv_lite_url', epg: 'iptv_lite_epg', fav: 'iptv_lite_fav', hist: 'iptv_lite_hist', cat: 'iptv_lite_cat', auto: 'iptv_lite_auto' };
    var NAME = 'FusionTV', VERSION = '0.2';
    // страница отправки с телефона лежит рядом с плагином
    var SENDER = (function () { try { return document.currentScript.src.replace(/[^\/]*$/, '') + 'send.html'; } catch (e) { return ''; } })();
    var NTFY = 'https://ntfy.sh/';

    var S = { channels: [], epgUrl: '', epg: {}, epgUpdated: 0, busy: false, onEpg: null, dirty: false };

    function autoOn() { var v = Lampa.Storage.get(K.auto, 'true'); return !(v === false || v === 'false' || v === '0' || v === 0); }
    function arr(k) { var v = Lampa.Storage.get(k, '[]'); return Array.isArray(v) ? v : []; }
    function key(ch) { return ch.id || ch.name; }
    function now() { return Math.floor(Date.now() / 1000); }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function hm(t) { var d = new Date(t * 1000); return two(d.getHours()) + ':' + two(d.getMinutes()); }
    function dm(t) { var d = new Date(t * 1000); return two(d.getDate()) + '.' + two(d.getMonth() + 1); }
    // Noty и Select вставляют текст в DOM как HTML, а названия каналов и передач приходят из внешних файлов: всё это экранируем
    function esc(s) { return $('<i>').text(s).html(); }
    function range(p) { return hm(p[0]) + '–' + hm(p[1]); }
    function isFav(ch) { return arr(K.fav).indexOf(key(ch)) >= 0; }
    function toggleFav(ch) {
        var all = arr(K.fav), k = key(ch), rest = all.filter(function (x) { return x !== k; });
        Lampa.Storage.set(K.fav, rest.length === all.length ? all.concat([k]) : rest);
    }
    function refreshSettings() { if (Lampa.Settings.update) Lampa.Settings.update(); }
    // ссылки от телефона принимаем только http(s)
    function safeUrl(v) { v = String(v || '').trim(); return /^https?:\/\/\S+$/i.test(v) ? v : ''; }
    // тема ntfy.sh публична: угадавший её мог бы подменить плейлист, поэтому только криптослучайные символы
    function rnd(n) {
        var a = new Uint8Array(n);
        window.crypto.getRandomValues(a);
        return Array.prototype.map.call(a, function (b) { return (b % 36).toString(36); }).join('');
    }

    // ---------- хранилище EPG (IndexedDB, один ключ) ----------
    function kv(mode, fn) {
        return new Promise(function (res, rej) {
            if (!window.indexedDB) return rej(new Error('Нет IndexedDB'));
            var r = indexedDB.open('iptv_lite', 1);
            r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
            r.onerror = function () { rej(r.error); };
            r.onsuccess = function () {
                var t = r.result.transaction('kv', mode), q = fn(t.objectStore('kv'));
                t.oncomplete = function () { var v = q && q.result; r.result.close(); res(v); };
                t.onerror = function () { rej(t.error); };
            };
        });
    }

    function loadEpgCache() {
        return kv('readonly', function (s) { return s.get('epg'); }).then(function (d) {
            if (d) { S.epg = d.map; S.epgUpdated = d.updated; }
        }).catch(function () { });
    }

    // ---------- плейлист ----------
    function loadPlaylist() {
        var url = Lampa.Storage.get(K.url, '');
        if (!url) return Promise.reject(new Error('Ссылка на плейлист не задана'));
        return new Promise(function (res, rej) {
            new Lampa.Reguest().native(url, res, function (e) { rej(new Error('Не удалось загрузить плейлист' + (e && e.status ? ' [' + e.status + ']' : ''))); }, false, { dataType: 'text' });
        }).then(function (txt) {
            var p = C.parseM3U(String(txt));
            S.channels = p.channels;
            S.epgUrl = p.epg;
            return p;
        });
    }

    // ---------- EPG ----------
    function epgUrl() { return Lampa.Storage.get(K.epg, '') || S.epgUrl; }

    function updateEpg() {
        var url = epgUrl();
        if (S.busy) return Lampa.Noty.show('EPG уже обновляется');
        if (!url) return Lampa.Noty.show('Нет ссылки на EPG');
        S.busy = true;
        // избранное и недавние: весь архив; остальные: только «сейчас и дальше», чтобы вместить 4000 каналов
        var keep = {};
        arr(K.fav).concat(arr(K.hist)).forEach(function (k) { keep[k] = 1; });
        var t = now(), map = {}, shown = 0;
        Lampa.Noty.show('EPG: загрузка...');
        C.loadEpg(url, {
            fetch: window.fetch.bind(window),
            accept: function (id, s, e) { return keep[id] ? (e >= t - 7 * DAY && s <= t + 2 * DAY) : (e >= t - 3600 * 3 && s <= t + 3600 * 12); },
            onBatch: function (b) { b.forEach(function (p) { (map[p.ch] = map[p.ch] || []).push([p.start, p.end, p.title, p.desc.slice(0, 300)]); }); },
            onProgress: function (n) { var m = Math.floor(n / 52428800); if (m > shown) { shown = m; Lampa.Noty.show('EPG: обработано ' + (m * 50) + ' МБ'); } }
        }).then(function () {
            Object.keys(map).forEach(function (k) { map[k].sort(function (a, b) { return a[0] - b[0]; }); });
            S.epg = map; S.epgUpdated = Date.now();
            Lampa.Noty.show('EPG обновлён');
            if (S.onEpg) S.onEpg();
            // без IndexedDB EPG просто живёт до закрытия Лампы
            return kv('readwrite', function (s) { return s.put({ updated: S.epgUpdated, map: map }, 'epg'); }).catch(function () { });
        }).catch(function (e) {
            Lampa.Noty.show('EPG: ' + esc(String(e && e.message || e)));
        }).then(function () { S.busy = false; });
    }

    function progIndex(id, t) {
        var a = S.epg[id] || [];
        for (var i = 0; i < a.length; i++) if (a[i][0] <= t && t < a[i][1]) return i;
        return -1;
    }

    // прошедшие передачи в пределах глубины архива канала
    function pastPrograms(ch) {
        var t = now(), days = ch.catchup ? ch.catchup.days : 0;
        return (S.epg[ch.id] || []).filter(function (p) { return p[1] <= t && p[0] >= t - days * DAY; });
    }

    // ---------- воспроизведение ----------
    function remember(ch) {
        var h = arr(K.hist).filter(function (k) { return k !== key(ch); });
        h.unshift(key(ch));
        Lampa.Storage.set(K.hist, h.slice(0, 30));
    }

    // list — каналы текущей категории: по ним Лампа переключает каналы клавишами CH+/CH−, PgUp/PgDn и цифрами
    function playLive(ch, list) {
        remember(ch);
        if (!Lampa.Player.iptv || !Lampa.Player.programReady) return Lampa.Player.play({ title: ch.name, url: ch.url });
        list = list && list.indexOf(ch) >= 0 ? list : [ch];
        Lampa.Player.iptv({
            url: ch.url, locked: false, position: list.indexOf(ch), total: list.length,
            onGetChannel: function (pos) {
                var c = list[pos] || ch;
                // каждый раз новый объект: Лампа сравнивает каналы по ссылке и иначе не переключится
                var out = { name: c.name, group: c.group, url: c.url, icons: [], original: c };
                Lampa.Player.programReady({ channel: out, position: Math.max(0, progIndex(c.id, now())), total: (S.epg[c.id] || []).length });
                return out;
            },
            onPlay: function (c) { remember(c.original); },
            onGetProgram: function (c, pos, box) {
                box = $(box).empty();
                (S.epg[c.original.id] || []).slice(pos, pos + 2).forEach(function (p) {
                    box.append($('<div style="padding:.2em 0"></div>').text(range(p) + '  ' + p[2]));
                });
            },
            onMenu: function () { }
        });
    }

    function playArchive(ch, list, i) {
        var conv = function (p) { return { title: ch.name + ' — ' + p[2], url: C.catchupUrl(ch, p[0], p[1]), need_check_live_stream: true }; };
        Lampa.Player.play(conv(list[i]));
        Lampa.Player.playlist(list.slice(i, i + 20).map(conv));
    }

    function archiveMenu(ch, back) {
        var list = pastPrograms(ch);
        if (!list.length) { Lampa.Noty.show('Нет программы в EPG. Добавьте канал в избранное и обновите EPG'); return back(); }
        var items = list.slice().reverse().slice(0, 200).map(function (p) { return { title: esc(dm(p[0]) + ' ' + hm(p[0]) + '  ' + p[2]), p: p }; });
        Lampa.Select.show({
            title: 'Архив: ' + esc(ch.name),
            items: items,
            onSelect: function (a) { playArchive(ch, list, list.indexOf(a.p)); },
            onBack: back
        });
    }

    // ---------- ввод ссылок: пульт и QR ----------
    function editUrl(storeKey, title, done) {
        Lampa.Input.edit({ title: title, free: true, nosave: true, value: Lampa.Storage.get(storeKey, '') }, function (v) {
            if (v !== undefined && v !== null) Lampa.Storage.set(storeKey, String(v).trim());
            done();
        });
    }

    function qrFlow(done) {
        if (!SENDER || !(window.crypto && window.crypto.getRandomValues)) { Lampa.Noty.show('QR-ввод недоступен на этом устройстве'); return done(); }
        var topic = 'lampa-iptv-' + rnd(20);
        var link = SENDER + '#' + topic;
        var q = QR(0, 'M'); q.addData(link); q.make();
        var box = $('<div style="text-align:center"></div>');
        box.append($('<div style="display:inline-block;background:#fff;padding:12px;border-radius:8px"></div>').html(q.createSvgTag(6, 0)));
        box.append('<div style="margin-top:1em">Наведите камеру телефона и отправьте ссылки</div>');
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var stop = false, timer, until = Date.now() + 10 * 60 * 1000;

        function close(next) { stop = true; clearTimeout(timer); Lampa.Modal.close(); if (prev) Lampa.Controller.toggle(prev); if (next) next(); else done(); }
        function poll() {
            if (stop) return;
            if (Date.now() > until) return close();
            fetch(NTFY + topic + '/json?poll=1&since=all').then(function (r) { return r.text(); }).then(function (t) {
                var got = null;
                t.split('\n').forEach(function (l) {
                    if (!l) return;
                    try { var m = JSON.parse(l); if (m.event === 'message') got = JSON.parse(m.message); } catch (e) { }
                });
                if (got) {
                    var pl = safeUrl(got.playlist), ep = safeUrl(got.epg);
                    if (pl) Lampa.Storage.set(K.url, pl);
                    if (ep) Lampa.Storage.set(K.epg, ep);
                    Lampa.Noty.show(pl || ep ? 'Ссылки получены' : 'Ссылки не приняты: нужен адрес http(s)');
                    return close(function () { done(!!(pl || ep)); });
                }
                timer = setTimeout(poll, 3000);
            }).catch(function () { timer = setTimeout(poll, 5000); });
        }
        Lampa.Modal.open({ title: 'Ссылки с телефона', html: box, size: 'small', onBack: function () { close(); } });
        poll();
    }

    // ---------- экран: слева категории, справа телегид-таймлайн ----------
    var SPAN = 4 * 3600, BACK = 3600, STEP = 3 * 3600, ROWS = 24;
    var CSS = '.iptvl{display:flex;padding:0 1.5em;box-sizing:border-box}' +
        '.iptvl__menu{width:14em;flex-shrink:0;position:relative}' +
        '.iptvl__list{flex:1;min-width:0;padding-left:1em;display:flex;flex-direction:column}.iptvl__scr{flex:1;min-height:0;position:relative;overflow:hidden}' +
        // у .scroll высота по содержимому, поэтому он не знал, где край, и не прокручивался
        '.iptvl__menu .scroll,.iptvl__scr .scroll{height:100%}' +
        '.iptvl-cat{padding:.7em 1em;border-radius:.4em;font-size:1.1em;display:flex;justify-content:space-between}' +
        '.iptvl-cat.active{background:rgba(255,255,255,.12)}.iptvl-cat.focus{background:#fff;color:#000}.iptvl-cat span{opacity:.5;margin-left:.5em}' +
        '.iptvl-head{display:flex;height:2.6em;align-items:stretch;margin-bottom:.4em}' +
        '.iptvl-hl{width:12em;flex-shrink:0;display:flex;gap:.4em;padding-right:.5em}' +
        '.iptvl-btn{flex:1;border-radius:.4em;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;font-size:.95em}.iptvl-btn.focus{background:#fff;color:#000}' +
        '.iptvl-ax{flex:1;position:relative}.iptvl-tick{position:absolute;top:0;bottom:0;border-left:1px solid rgba(255,255,255,.25);padding-left:.4em;font-size:.9em;opacity:.8;display:flex;align-items:center}' +
        '.iptvl-row{display:flex;height:4.4em;margin-bottom:.35em}' +
        '.iptvl-ch{width:12em;flex-shrink:0;display:flex;align-items:center;padding:0 .6em;border-radius:.4em;background:rgba(255,255,255,.08);margin-right:.5em;position:relative}.iptvl-ch.focus{background:#fff;color:#000}' +
        '.iptvl-ch__img{width:3.2em;height:3em;flex-shrink:0;display:flex;align-items:center;justify-content:center;margin-right:.6em}.iptvl-ch__img img{max-width:100%;max-height:100%;object-fit:contain}' +
        '.iptvl-ch__name{font-size:.95em;line-height:1.2;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}' +
        '.iptvl-star{position:absolute;top:.1em;right:.3em;color:#fbbf24;font-size:.8em}' +
        '.iptvl-tl{flex:1;position:relative;overflow:hidden;border-radius:.4em;background:rgba(255,255,255,.04)}' +
        '.iptvl-pr{position:absolute;top:2px;bottom:2px;box-sizing:border-box;border-radius:.3em;background:rgba(255,255,255,.1);border:1px solid rgba(0,0,0,.35);padding:.3em .5em;overflow:hidden;white-space:nowrap}' +
        '.iptvl-pr.past{opacity:.6}.iptvl-pr.now{background:rgba(59,130,246,.45)}.iptvl-pr.focus{background:#fff;color:#000;opacity:1}' +
        '.iptvl-pr__t{font-size:.8em;opacity:.7}.iptvl-pr__n{overflow:hidden;text-overflow:ellipsis}' +
        '.iptvl-now{position:absolute;top:0;bottom:0;width:2px;background:#ef4444;z-index:2;pointer-events:none}' +
        '.iptvl-empty{padding:2em;opacity:.7;line-height:1.5}';

    function Comp() {
        var html = $('<div class="iptvl"><div class="iptvl__menu"></div><div class="iptvl__list"><div class="iptvl-head"></div><div class="iptvl__scr"></div></div></div>');
        var listBox = html.find('.iptvl__list');
        var menuScroll = new Lampa.Scroll({ mask: true, over: true });
        var listScroll = new Lampa.Scroll({ mask: true, over: true, step: 250 });
        var lastMenu, lastCard, cat = 'fav', chans = [], shown = 0, grid, inited = false, shift = 0, menuEls = {}, query = '', tls = [], self = this;

        // подгрузка строк при прокрутке колесом/мышью, где фокус не двигается
        function ensure() {
            if (!grid || shown >= chans.length) return;
            var last = grid.children().last();
            if (last.length && last.offset().top < listBox.offset().top + listBox.height() + 400) more();
        }
        listScroll.onEnd = ensure;
        html.on('wheel touchmove', function () { setTimeout(ensure, 50); setTimeout(ensure, 300); });

        html.find('.iptvl__menu').append(menuScroll.render());
        html.find('.iptvl__scr').append(listScroll.render());

        // прокрутка не работала без явной высоты: считаем её от верха блока до низа экрана
        // offsetTop не зависит от transform: при открытии экран анимируется, и offset() давал завышенный верх (пустота внизу)
        function fit() {
            var top = 0, e = html[0];
            while (e) { top += e.offsetTop || 0; e = e.offsetParent; }
            html.css('height', Math.max(200, window.innerHeight - top - 8) + 'px');
        }
        $(window).on('resize', fit);
        [300, 1000, 2500].forEach(function (ms) { setTimeout(function () { if (html.closest('body').length) fit(); }, ms); });

        function favChannels() {
            var fav = arr(K.fav);
            return S.channels.filter(function (c) { return fav.indexOf(key(c)) >= 0; });
        }

        // недавние: ключи в порядке просмотра, новые сверху
        function recentChannels() {
            var by = {};
            S.channels.forEach(function (c) { by[key(c)] = c; });
            return arr(K.hist).map(function (k) { return by[k]; }).filter(Boolean);
        }

        function buildMenu() {
            var groups = {}, order = {};
            S.channels.forEach(function (c) { groups[c.group] = (groups[c.group] || 0) + 1; order[c.group] = c.groupOrder; });
            var list = [{ id: 'search', name: 'Поиск', n: query }, { id: 'fav', name: '★ Избранное', n: favChannels().length }, { id: 'recent', name: 'Недавнее', n: recentChannels().length }, { id: 'all', name: 'Все', n: S.channels.length }];
            Object.keys(groups).sort(function (a, b) { return order[a] - order[b]; }).forEach(function (g) { list.push({ id: 'g:' + g, name: g, n: groups[g] }); });
            menuScroll.clear(); menuScroll.reset(); menuEls = {};
            list.forEach(function (e) {
                var el = $('<div class="iptvl-cat selector"><div></div><span></span></div>');
                el.children().first().text(e.name); el.children().last().text(e.n);
                if (e.id === 'search') {
                    el.children().first().prepend('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" style="display:inline-block!important;width:1.1em!important;height:1.1em!important;max-width:none!important;vertical-align:-.15em;margin-right:.45em"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>');
                }
                el.on('hover:focus', function () { lastMenu = el[0]; menuScroll.update(el); });
                el.on('hover:enter', function () { e.id === 'search' ? search() : showCat(e.id, true); });
                menuEls[e.id] = el;
                menuScroll.append(el);
            });
            markCat();
        }

        function markCat() { Object.keys(menuEls).forEach(function (id) { menuEls[id].toggleClass('active', id === cat); }); }

        function header(ws) {
            var h = listBox.find('.iptvl-head').empty();
            var hl = $('<div class="iptvl-hl"></div>'), ax = $('<div class="iptvl-ax"></div>');
            [['◀ −3 ч', -STEP], ['+3 ч ▶', STEP]].forEach(function (b) {
                var el = $('<div class="iptvl-btn selector"></div>').text(b[0]);
                el.on('hover:enter', function () { moveWindow(b[1]); });
                el.on('hover:focus', function () { lastCard = el[0]; });
                hl.append(el);
            });
            var first = Math.ceil(ws / 3600) * 3600;
            for (var t = first; t < ws + SPAN; t += 3600) {
                $('<div class="iptvl-tick"></div>').css('left', ((t - ws) / SPAN * 100) + '%').text(hm(t) + (hm(t) === '00:00' ? ' ' + dm(t) : '')).appendTo(ax);
            }
            h.append(hl).append(ax);
        }

        function showCat(id, focusList) {
            cat = id;
            if (id !== 'search') Lampa.Storage.set(K.cat, id);
            var q = query.toLowerCase();
            chans = id === 'fav' ? favChannels() : id === 'recent' ? recentChannels() : id === 'all' ? S.channels : id === 'search' ? S.channels.filter(function (c) { return c.name.toLowerCase().indexOf(q) >= 0; }) : S.channels.filter(function (c) { return 'g:' + c.group === id; });
            listScroll.clear(); listScroll.reset();
            shown = 0; lastCard = null; tls = [];
            header(winStart());
            grid = $('<div></div>');
            listScroll.append(grid);
            if (!chans.length) grid.append($('<div class="iptvl-empty"></div>').text(id === 'fav' ? 'Избранное пусто. Удерживайте OK на канале, чтобы добавить.' : id === 'recent' ? 'Пока ничего не смотрели' : id === 'search' ? 'Ничего не найдено по запросу «' + query + '»' : S.channels.length ? 'Нет каналов' : 'Плейлист не загружен. Добавьте плейлист в Настройки → FusionTV.и задайте ссылку.'));
            more();
            markCat();
            if (focusList && chans.length) Lampa.Controller.toggle('iptv_list');
        }

        function winStart() { return Math.floor((now() - BACK) / 900) * 900 + shift; }

        function row(ch) {
            var fav = isFav(ch);
            var el =$('<div class="iptvl-row"><div class="iptvl-ch selector"><div class="iptvl-ch__img"></div><div class="iptvl-ch__name"></div></div><div class="iptvl-tl"></div></div>');
            var cell = el.find('.iptvl-ch');
            cell.find('.iptvl-ch__name').text(ch.name);
            if (ch.logo) { var img = $('<img loading="lazy">').attr('src', ch.logo).on('error', function () { img.remove(); }); cell.find('.iptvl-ch__img').append(img); }
            if (fav) cell.append('<div class="iptvl-star">★</div>');

            cell.on('hover:focus', focusOf(cell)).on('hover:enter', function () { playLive(ch, chans); }).on('hover:long', function () { cardMenu(ch); });

            var tl = el.find('.iptvl-tl');
            tls.push({ ch: ch, tl: tl });
            fillTl(tl, ch);
            return el;
        }

        function focusOf(n) { return function () { lastCard = n[0]; listScroll.update(n); if (n.closest('.iptvl-row').index() >= shown - 6) more(true); }; }

        // таймлайн одного канала; перерисовывается на месте при сдвиге окна, чтобы не терять вертикальную прокрутку
        function fillTl(tl, ch) {
            var t = now(), ws = winStart(), we = ws + SPAN;
            tl.empty();
            (S.epg[ch.id] || []).forEach(function (p) {
                if (p[1] <= ws || p[0] >= we) return;
                var l = Math.max(p[0], ws), r = Math.min(p[1], we);
                var b = $('<div class="iptvl-pr selector"><div class="iptvl-pr__t"></div><div class="iptvl-pr__n"></div></div>')
                    .css({ left: ((l - ws) / SPAN * 100) + '%', width: ((r - l) / SPAN * 100) + '%' })
                    .toggleClass('past', p[1] <= t).toggleClass('now', p[0] <= t && t < p[1]);
                b.find('.iptvl-pr__t').text(range(p));
                b.find('.iptvl-pr__n').text(p[2]);
                b.on('hover:focus', focusOf(b)).on('hover:long', function () { cardMenu(ch); }).on('hover:enter', function () {
                    if (p[0] <= t && t < p[1]) return playLive(ch, chans);
                    if (p[1] <= t) { var pl = pastPrograms(ch), i = pl.indexOf(p); return i >= 0 ? playArchive(ch, pl, i) : Lampa.Noty.show('Архив для этой передачи недоступен'); }
                    Lampa.Noty.show(esc(hm(p[0]) + ' ' + p[2] + (p[3] ? ': ' + p[3] : '')));
                });
                tl.append(b);
            });
            if (t >= ws && t < we) tl.append($('<div class="iptvl-now"></div>').css('left', ((t - ws) / SPAN * 100) + '%'));
        }

        // сдвиг окна телегида: кнопки ±3 ч и свайп по таймлайну
        // keep — строка в фокусе (пульт): после сдвига фокус остаётся в ней, на крайней передаче окна
        function moveWindow(delta, keep) {
            if (!delta) return;
            shift += delta; lastCard = null;
            header(winStart());
            tls.forEach(function (x) { fillTl(x.tl, x.ch); });
            if (keep && keep.length) {
                var prs = keep.find('.iptvl-pr'), n = delta > 0 ? prs.first() : prs.last();
                lastCard = (n.length ? n : keep.find('.iptvl-ch'))[0];
            }
            if (Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'iptv_list') Lampa.Controller.toggle('iptv_list');
        }

        // пульт: у края окна стрелка сдвигает таймлайн, если дальше в EPG есть передачи
        function focusRow() { return listBox.find('.iptvl-pr.focus').closest('.iptvl-row'); }
        function edgeShift(dir) {
            var row = focusRow();
            if (!row.length) return false;
            var p = (S.epg[tls.filter(function (x) { return x.tl[0] === row.find('.iptvl-tl')[0]; })[0].ch.id] || []);
            var ws = winStart(), we = ws + SPAN;
            if (dir > 0 && p.length && p[p.length - 1][1] > we) { moveWindow(STEP, row); return true; }
            if (dir < 0 && p.length && p[0][0] < ws && row.find('.iptvl-pr').first().hasClass('focus')) { moveWindow(-STEP, row); return true; }
            return false;
        }

        // свайп пальцем и перетаскивание мышью: окно едет за указателем, шаг 15 минут; вертикальную прокрутку не трогаем
        var drag = null, dragged = false;
        function dragStart(x, y, target) {
            drag = $(target).closest('.iptvl-tl, .iptvl-ax').length ? { x: x, y: y, w: html.find('.iptvl-tl').first().width() || 1 } : null;
        }
        function dragEnd(x, y) {
            var s = drag; drag = null;
            if (!s) return;
            var dx = x - s.x, dy = y - s.y;
            if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            dragged = true; setTimeout(function () { dragged = false; }, 0);
            moveWindow(Math.round(-dx / s.w * SPAN / 900) * 900);
        }
        html.on('touchstart', function (e) { var t = e.originalEvent.touches; if (t.length === 1) dragStart(t[0].clientX, t[0].clientY, e.target); else drag = null; });
        html.on('touchend touchcancel', function (e) { var t = e.originalEvent.changedTouches; if (t && t.length) dragEnd(t[0].clientX, t[0].clientY); else drag = null; });
        html.on('mousedown', function (e) { if (e.which === 1) dragStart(e.clientX, e.clientY, e.target); });
        $(window).on('mouseup', mouseUp);
        function mouseUp(e) { if (drag) dragEnd(e.clientX, e.clientY); }
        // после перетаскивания мышью не считаем отпускание кнопки кликом по передаче
        html[0].addEventListener('click', function (e) { if (dragged) { e.stopPropagation(); e.preventDefault(); } }, true);

        // горизонтальное колесо или Shift+колесо
        var wheelAt = 0;
        html.on('wheel', function (e) {
            var o = e.originalEvent, d = Math.abs(o.deltaX) > Math.abs(o.deltaY) ? o.deltaX : (o.shiftKey ? o.deltaY : 0);
            if (!d) return;
            e.preventDefault();
            if (Date.now() - wheelAt < 150) return;
            wheelAt = Date.now();
            moveWindow(d > 0 ? 3600 : -3600);
        });

        // «Все» — 4000+ каналов, поэтому строки рисуем порциями по мере прокрутки
        function more(refocus) {
            if (shown >= chans.length) return;
            chans.slice(shown, shown + ROWS).forEach(function (c) { grid.append(row(c)); });
            shown = Math.min(chans.length, shown + ROWS);
            // новые строки должны попасть в набор элементов навигации, иначе пульт упрётся в прежнюю последнюю строку;
            // подгрузка может прийти от прокрутки (onEnd), а не от фокуса, поэтому проверяем активный контроллер
            var inList = Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'iptv_list';
            if (refocus || (inList && lastCard)) { Lampa.Controller.collectionSet(listBox); Lampa.Controller.collectionFocus(lastCard, listBox); }
        }

        function cardMenu(ch) {
            var fav = isFav(ch);
            var items = [{ title: 'Смотреть', act: 'play' }, { title: fav ? 'Убрать из избранного' : 'В избранное', act: 'fav' }];
            if (ch.catchup) items.push({ title: 'Архив (' + ch.catchup.days + ' дн.)', act: 'arch' });
            var back = function () { Lampa.Controller.toggle('iptv_list'); };
            Lampa.Select.show({
                title: esc(ch.name), items: items, onBack: back,
                onSelect: function (a) {
                    if (a.act === 'play') playLive(ch, chans);
                    else if (a.act === 'arch') archiveMenu(ch, back);
                    else {
                        toggleFav(ch);
                        if (!fav) Lampa.Noty.show('Добавлено. Обновите EPG, чтобы загрузить архив этого канала');
                        buildMenu(); showCat(cat, false); back();
                    }
                }
            });
        }

        function resetSearch() {
            query = '';
            var prev = Lampa.Storage.get(K.cat, 'all');
            buildMenu();
            lastMenu = menuEls.search[0];
            showCat(prev === 'search' ? 'all' : prev, false);
            toMenu();
        }

        function search() {
            var edit = function () {
                Lampa.Input.edit({ title: 'Поиск канала', free: true, nosave: true, value: query }, function (v) {
                    var q = String(v || '').trim();
                    if (!q) return query ? resetSearch() : toMenu();
                    query = q;
                    buildMenu();
                    lastMenu = menuEls.search[0];
                    showCat('search', true);
                });
            };
            if (!query) return edit();
            pick('Поиск: «' + esc(query) + '»', [{ title: 'Изменить запрос', act: 'edit' }, { title: 'Сбросить поиск', act: 'reset' }],
                function (a) { a.act === 'edit' ? later(edit) : resetSearch(); }, toMenu);
        }

        // Select внутри onSelect другого Select открываем на следующем тике, чтобы первый успел закрыться
        function later(fn) { setTimeout(fn, 0); }
        function pick(title, items, onSelect, onBack) { Lampa.Select.show({ title: title, items: items, onSelect: onSelect, onBack: onBack }); }
        function toMenu() { Lampa.Controller.toggle('iptv_menu'); }
        function reload(changed) { if (changed !== false) self.load(); else toMenu(); }


        this.load = function () {
            this.activity.loader(true);
            loadPlaylist().then(function () {
                var saved = Lampa.Storage.get(K.cat, 'fav');
                cat = saved === 'fav' && !favChannels().length ? 'all' : saved;
                buildMenu(); showCat(cat, false);
                if (autoOn() && Date.now() - S.epgUpdated > DAY * 1000 && epgUrl()) updateEpg();
            }).catch(function (e) {
                S.channels = []; buildMenu(); showCat('all', false);
                grid.empty().append($('<div class="iptvl-empty"></div>').text(e.message + '. Добавьте плейлист в Настройки → FusionTV.'));
            }).then(function () { self.activity.loader(false); self.start(); });
        };

        this.create = function () { return html; };
        this.render = function () { return html; };

        this.start = function () {
            if (Lampa.Activity.active() && Lampa.Activity.active().activity !== this.activity) return;
            fit();
            if (inited && S.dirty) { S.dirty = false; return this.load(); }
            if (!inited) {
                inited = true;
                S.onEpg = function () { showCat(cat, false); buildMenu(); };
                loadEpgCache().then(function () { self.load(); });
                return;
            }
            var up = function () { if (Navigator.canmove('up')) Navigator.move('up'); else Lampa.Controller.toggle('head'); };
            Lampa.Controller.add('iptv_menu', {
                toggle: function () { Lampa.Controller.collectionSet(menuScroll.render()); Lampa.Controller.collectionFocus(lastMenu || false, menuScroll.render()); },
                up: up, down: function () { Navigator.move('down'); },
                right: function () { if (chans.length) Lampa.Controller.toggle('iptv_list'); },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.add('iptv_list', {
                toggle: function () { Lampa.Controller.collectionSet(listBox); Lampa.Controller.collectionFocus(lastCard || false, listBox); },
                up: up, down: function () { Navigator.move('down'); },
                right: function () { if (!edgeShift(1) && Navigator.canmove('right')) Navigator.move('right'); },
                left: function () { if (edgeShift(-1)) return; if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('iptv_menu'); },
                back: function () { Lampa.Controller.toggle('iptv_menu'); }
            });
            // боковое меню Лампы, закрытие плеера и модальных окон возвращают управление в 'content';
            // без него из бокового меню нельзя вернуться на экран плагина
            Lampa.Controller.add('content', {
                toggle: function () { Lampa.Controller.toggle('iptv_menu'); },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.toggle('iptv_menu');
        };

        this.pause = function () { };
        this.stop = function () { };
        this.destroy = function () { $(window).off('resize', fit).off('mouseup', mouseUp); S.onEpg = null; menuScroll.destroy(); listScroll.destroy(); html.remove(); };
    }

    var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 21h6M12 17v4"/><path d="M10.5 8.5v5l4-2.5z" fill="currentColor"/></svg>';

    function addSettings() {
        var C0 = 'iptv_lite', api = Lampa.SettingsApi;
        if (!api) return;
        var P = function (param, field, extra) { api.addParam(Object.assign({ component: C0, param: param, field: field }, extra || {})); };
        var stamp = function () { return S.epgUpdated ? ' (обновлён ' + dm(S.epgUpdated / 1000) + ' ' + hm(S.epgUpdated / 1000) + ')' : ''; };
        var label = function (text) { return function (item) { item.find('.settings-param__name').text(text()); }; };
        api.addComponent({ component: C0, name: NAME, icon: ICON });

        P({ type: 'title' }, { name: 'Источники' });
        P({ name: K.url, type: 'input', values: '', default: '', placeholder: 'https://.../playlist.m3u8' }, { name: 'Ссылка на плейлист', description: 'M3U или M3U8' }, { onChange: function () { S.dirty = true; } });
        P({ type: 'button' }, { name: 'Ввести ссылки с телефона (QR)' }, { onChange: function () { qrFlow(function (got) { if (got) { S.dirty = true; refreshSettings(); } }); } });

        P({ type: 'title' }, { name: 'Программа передач (EPG)' });
        P({ name: K.epg, type: 'input', values: '', default: '', placeholder: 'пусто: из плейлиста' }, { name: 'Ссылка на EPG', description: '.xml или .xml.gz. Если пусто, берётся адрес из плейлиста' });
        P({ type: 'button' }, { name: 'Обновить EPG сейчас' }, { onRender: label(function () { return 'Обновить EPG сейчас' + stamp(); }), onChange: updateEpg });
        P({ name: K.auto, type: 'trigger', default: true }, { name: 'Автообновление раз в сутки' });

        P({ type: 'title' }, { name: 'Каналы' });
        [['Очистить недавние', K.hist], ['Очистить избранное', K.fav]].forEach(function (b) {
            P({ type: 'button' }, { name: b[0] }, {
                onRender: label(function () { return b[0] + ' (' + arr(b[1]).length + ')'; }),
                onChange: function () { Lampa.Storage.set(b[1], []); S.dirty = true; Lampa.Noty.show('Готово'); refreshSettings(); }
            });
        });

        P({ type: 'title' }, { name: 'О плагине' });
        P({ type: 'static' }, { name: NAME }, { onRender: label(function () { return NAME + ' ' + VERSION + ' · каналов: ' + S.channels.length + ', EPG: ' + Object.keys(S.epg).length; }) });
    }

    function add() {
        addSettings();
        $('head').append('<style>' + CSS + '</style>');
        Lampa.Component.add('iptv_lite', Comp);
        var ico = ICON;
        var item = $('<li class="menu__item selector"><div class="menu__ico">' + ico + '</div><div class="menu__text">' + NAME + '</div></li>');
        item.on('hover:enter', function () { Lampa.Activity.push({ url: '', title: NAME, component: 'iptv_lite', page: 1 }); });
        $('.menu .menu__list').eq(0).append(item);
    }

    if (window.appready) add();
    else Lampa.Listener.follow('app', function (e) { if (e.type == 'ready') add(); });
})();
