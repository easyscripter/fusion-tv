// Интерфейс IPTV-плагина для Лампы. Использует IptvCore и IptvQR (собираются в один файл через build.sh).
(function () {
    if (window.iptv_lite_ready || typeof Lampa === 'undefined') return;
    window.iptv_lite_ready = true;

    var C = window.IptvCore, QR = window.IptvQR;
    var DAY = 86400, PAGE = 48;
    var K = { url: 'iptv_lite_url', playlists: 'iptv_lite_playlists', activePl: 'iptv_lite_active_pl', plOpts: 'iptv_lite_pl_opts', epg: 'iptv_lite_epg', fav: 'iptv_lite_fav', hist: 'iptv_lite_hist', cat: 'iptv_lite_cat', auto: 'iptv_lite_auto', every: 'iptv_lite_every', arch: 'iptv_lite_arch', adult: 'iptv_lite_adult', recent: 'iptv_lite_recent', recentAdult: 'iptv_lite_recent_adult', epgRun: 'iptv_lite_epg_run', seen: 'iptv_lite_seen', stats: 'iptv_lite_stats', home: 'iptv_lite_home', homeSource: 'iptv_lite_home_source', homePos: 'iptv_lite_home_pos', homeSport: 'iptv_lite_home_sport', newYear: 'iptv_lite_newyear' };
    // номер счётчика Яндекс Метрики; JS-код Метрики не подключаем, только запрос картинки
    var METRIKA = '114935785';
    // CHANGELOG.md встраивает build.sh: «## версия», под ней пункты «- текст»; новая версия сверху, окно «Что нового» покажется один раз после обновления
    var CHANGELOG = [];
    String(window.IptvChangelog || '').split('\n').forEach(function (l) {
        var m = l.match(/^##\s+(\S+)/);
        if (m) CHANGELOG.push([m[1], []]);
        else if ((m = l.match(/^[-*]\s+(.+)/)) && CHANGELOG.length) CHANGELOG[CHANGELOG.length - 1][1].push(m[1].trim());
    });
    var NAME = 'FusionTV', VERSION = CHANGELOG.length ? CHANGELOG[0][0] : '?', AUTHOR = 'easyscripter', TG = 'fusion_iptv_plugin';
    // страницы отправки ссылок и получения логов лежат рядом с плагином
    var BASE_URL = (function () { try { return document.currentScript.src.replace(/[^\/]*$/, ''); } catch (e) { return ''; } })();
    var SENDER = BASE_URL ? BASE_URL + 'send.html' : '';
    var LOG_PAGE = (BASE_URL || 'https://easyscripter.github.io/fusion-tv/') + 'log.html';
    var NTFY = 'https://ntfy.sh/';
    var LOG = C.createLogger(120);
    function log(tag, msg) { try { LOG.push(tag, msg); } catch (e) { } }

    var S = { channels: [], epgUrl: '', epg: {}, epgUpdated: 0, busy: false, onEpg: null, dirty: false, plStatus: {} };

    // индивидуальные настройки плейлиста (хранятся по pl.id, с откатом на глобальные значения для совместимости)
    function plOptsAll() {
        var o = Lampa.Storage.get(K.plOpts, '{}');
        if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { o = {}; } }
        return o && typeof o === 'object' ? o : {};
    }
    function plOpt(plId, field, def) {
        var all = plOptsAll();
        if (plId && all[plId] && field in all[plId]) return all[plId][field];
        return def;
    }
    function setPlOpt(plId, field, val) {
        var all = plOptsAll();
        if (!all[plId] || typeof all[plId] !== 'object') all[plId] = {};
        all[plId][field] = val;
        Lampa.Storage.set(K.plOpts, all);
    }
    function boolVal(v) { return v === true || v === 'true' || v === '1' || v === 1; }
    function autoOn(plId) { return boolVal(plOpt(plId, 'auto', Lampa.Storage.get(K.auto, 'true'))); }
    // срок архива в днях и период автообновления EPG в часах — индивидуально под плейлист
    var ARCH_MAX = 30;
    function archiveSettingFor(plId) { var n = +plOpt(plId, 'arch', Lampa.Storage.get(K.arch, 'auto')); return n > 0 ? Math.min(n, ARCH_MAX) : 0; }
    function archiveDaysFor(ch) { if (!ch || !ch.catchup) return 0; return archiveSettingFor(ch.playlistId) || Math.min(ch.catchup.days || 0, ARCH_MAX); }
    function everyHours(plId) { var n = +plOpt(plId, 'every', Lampa.Storage.get(K.every, '24')); return n > 0 ? n : 24; }
    function hideAdult(plId) { return boolVal(plOpt(plId, 'adult', Lampa.Storage.get(K.adult, 'false'))); }
    var ADULT = /взросл|(^|[^\d])18\s*\+|\+\s*18|for\s*adults?|adults?\s*only|^\s*adults?\s*$|xxx|эрот|erotic|porn|порно/i;
    function flag(k, def) { return boolVal(Lampa.Storage.get(k, def)); }
    function recentOn(plId) { return boolVal(plOpt(plId, 'recent', Lampa.Storage.get(K.recent, 'true'))); }
    function recentAdultOn(plId) { return boolVal(plOpt(plId, 'recentAdult', Lampa.Storage.get(K.recentAdult, 'true'))); }
    function isNewYearOn() {
        var mode = String(Lampa.Storage.get(K.newYear, 'auto'));
        if (mode === 'on' || mode === 'true') return true;
        if (mode === 'off' || mode === 'false') return false;
        var d = new Date(), m = d.getMonth(), day = d.getDate();
        return m === 11 || (m === 0 && day <= 15);
    }
    function stat(kind) {
        // сбой счётчика не должен мешать плагину
        try {
            if (!METRIKA) return;
            C.stat(kind, {
                on: flag(K.stats, 'true'), date: new Date(),
                get: function (k, def) { return Lampa.Storage.get(k, def); },
                set: function (k, v) { Lampa.Storage.set(k, v); },
                send: function (path) {
                    var img = new Image();
                    // без cookies и Referer: оба свойства должны быть заданы до src
                    img.crossOrigin = 'anonymous';
                    img.referrerPolicy = 'no-referrer';
                    img.src = 'https://mc.yandex.ru/watch/' + METRIKA + '?page-url=' +
                        encodeURIComponent('https://easyscripter.github.io/fusion-tv/ping/' + path) + '&rnd=' + Date.now();
                }
            });
        } catch (e) { }
    }
    function arr(k) { var v = Lampa.Storage.get(k, '[]'); return Array.isArray(v) ? v : []; }
    function key(ch) { return ch.id || ch.name; }
    function now() { return Math.floor(Date.now() / 1000); }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function hm(t) { var d = new Date(t * 1000); return two(d.getHours()) + ':' + two(d.getMinutes()); }
    function dm(t) { var d = new Date(t * 1000); return two(d.getDate()) + '.' + two(d.getMonth() + 1); }
    // Noty и Select вставляют текст в DOM как HTML, а названия каналов и передач приходят из внешних файлов: всё это экранируем
    function esc(s) { return $('<i>').text(s).html(); }
    var WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    // «Сегодня, 03.12» / «Вчера, 02.12» / «Пн, 30.11»: по заголовку видно, за какой день листается телегид
    function dayLabel(t) {
        var d = new Date(t * 1000), a = new Date(d.getFullYear(), d.getMonth(), d.getDate()), n = new Date(), b = new Date(n.getFullYear(), n.getMonth(), n.getDate());
        var diff = Math.round((a - b) / 86400000);
        return (diff === 0 ? 'Сегодня' : diff === -1 ? 'Вчера' : diff === 1 ? 'Завтра' : WD[d.getDay()]) + ', ' + dm(t);
    }
    function range(p) { return hm(p[0]) + '–' + hm(p[1]); }
    function isFav(ch) { return arr(K.fav).indexOf(key(ch)) >= 0; }
    function toggleFav(ch) {
        var all = arr(K.fav), k = key(ch), rest = all.filter(function (x) { return x !== k; });
        Lampa.Storage.set(K.fav, rest.length === all.length ? all.concat([k]) : rest);
    }
    function favChannels() {
        var fav = arr(K.fav);
        return S.channels.filter(function (c) { return fav.indexOf(key(c)) >= 0; });
    }
    // недавние: ключи в порядке просмотра, новые сверху
    function recentChannels() {
        var act = activePlaylistId();
        if (act !== 'all' && !recentOn(act)) return [];
        var by = {};
        S.channels.forEach(function (c) { by[key(c)] = c; });
        return arr(K.hist).map(function (k) { return by[k]; }).filter(function (c) { return c && recentOn(c.playlistId) && (recentAdultOn(c.playlistId) || !ADULT.test(c.group || '')); });
    }
    var homeListeners = [];
    function homeConfig() {
        var src = String(Lampa.Storage.get(K.homeSource, 'both'));
        if (src !== 'fav' && src !== 'recent') src = 'both';
        var pos = String(Lampa.Storage.get(K.homePos, 'top'));
        if (pos !== 'bottom') pos = 'top';
        return { enabled: flag(K.home, 'true'), source: src, position: pos, sportLive: flag(K.homeSport, 'true') };
    }
    function notifyHome() {
        var cfg = homeConfig();
        homeListeners.forEach(function (fn) { try { fn(cfg); } catch (e) { } });
    }
    function openPlugin() {
        Lampa.Activity.push({ url: '', title: NAME, component: 'iptv_lite', page: 1 });
    }
    function homeCardMenu(ch, list, onChanged) {
        var fav = isFav(ch);
        var items = [{ title: 'Смотреть', act: 'play' }, { title: fav ? 'Убрать из избранного' : 'В избранное', act: 'fav' }];
        if (ch.catchup) items.push({ title: 'Архив (' + archiveDaysFor(ch) + ' дн.)', act: 'arch' });
        items.push({ title: 'Открыть ' + NAME, act: 'open' });
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var back = function () { if (prev) Lampa.Controller.toggle(prev); };
        Lampa.Select.show({
            title: esc(ch.name), items: items, onBack: back,
            onSelect: function (a) {
                if (a.act === 'play') { back(); playLive(ch, list && list.length ? list : S.channels); }
                else if (a.act === 'arch') archiveMenu(ch, back, list && list.length ? list : S.channels);
                else if (a.act === 'open') { back(); openPlugin(); }
                else {
                    toggleFav(ch);
                    Lampa.Noty.show(fav ? 'Убрано из избранного' : 'Добавлено в избранное');
                    if (typeof onChanged === 'function') onChanged();
                    back();
                }
            }
        });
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
            r.onblocked = function () { rej(new Error('IndexedDB занята')); };
            r.onsuccess = function () {
                var db = r.result;
                try {
                    var t = db.transaction('kv', mode), q = fn(t.objectStore('kv'));
                    t.oncomplete = function () { var v = q && q.result; db.close(); res(v); };
                    // квота или сбой записи: без onabort промис висел бы вечно
                    t.onabort = t.onerror = function () { db.close(); rej(t.error || new Error('Транзакция отменена')); };
                } catch (e) { db.close(); rej(e); }
            };
        });
    }

    function loadEpgCache() {
        return kv('readonly', function (s) { return s.get('epg'); }).then(function (d) {
            if (d && d.map && typeof d.map === 'object') { S.epg = d.map; S.epgUpdated = +d.updated || 0; S.bounds = null; }
        }).catch(function () { });
    }

    // ---------- плейлист ----------
    // S.raw — все загруженные плейлисты, S.channels — то, что видит пользователь (активный плейлист и без категорий 18+, если так настроено)
    function activePlaylistId() {
        var id = String(Lampa.Storage.get(K.activePl, 'all') || 'all');
        if (id === 'all') return 'all';
        var ok = allPlaylists().some(function (p) { return p.enabled !== false && p.id === id; });
        return ok ? id : 'all';
    }
    function activePlaylistName() {
        var id = activePlaylistId();
        if (id === 'all') return 'Все плейлисты';
        var hit = allPlaylists().filter(function (p) { return p.id === id; })[0];
        return hit ? hit.name : 'Все плейлисты';
    }
    function setActivePlaylist(id) {
        Lampa.Storage.set(K.activePl, id || 'all');
        applyFilters();
        if (S.refresh) S.refresh();
    }
    function applyFilters() {
        var act = activePlaylistId();
        var base = S.raw || [];
        if (act !== 'all') base = base.filter(function (c) { return c.playlistId === act; });
        S.channels = base.filter(function (c) { return !hideAdult(c.playlistId) || !ADULT.test(c.group); });
    }

    // настройки применяются сразу, без перезагрузки Лампы: экран плагина (если открыт) перестраивается через S.refresh,
    // а если экрана нет, при следующем открытии всё загрузится заново
    var applyTimer = null, applyReload = false, loadSeq = 0;
    function applyOffscreen(rl) {
        S.dirty = true;
        if (rl) { loadSeq++; S.raw = []; S.channels = []; readyP = null; }
        else applyFilters();
    }
    function applySettings(reload) {
        applyReload = applyReload || !!reload;
        clearTimeout(applyTimer);
        if (!S.refresh) { var rl0 = applyReload; applyReload = false; return applyOffscreen(rl0); }
        applyTimer = setTimeout(function () {
            var rl = applyReload; applyReload = false;
            if (!S.refresh) return applyOffscreen(rl);
            S.dirty = false;
            if (!rl) { applyFilters(); return S.refresh(); }
            Lampa.Noty.show('Плейлист: загрузка...');
            loadPlaylist().then(function (p) { if (p && p.stale) return; Lampa.Noty.show('Плейлист обновлён: ' + S.channels.length + ' каналов'); S.refresh(); })
                .catch(function (e) { Lampa.Noty.show(esc(String(e && e.message || e))); });
        }, 300);
    }
    // ручное обновление: работает и при закрытом экране плагина, и при открытом (тогда экран перестраивается)
    var plBusy = false;
    function refreshPlaylist() {
        if (plBusy) { Lampa.Noty.show('Плейлист уже обновляется'); return Promise.resolve(); }
        plBusy = true;
        Lampa.Noty.show('Плейлист: загрузка...');
        return loadPlaylist().then(function (p) {
            if (p && p.stale) return;
            Lampa.Noty.show('Плейлист обновлён: ' + S.channels.length + ' каналов');
            if (S.refresh) S.refresh();
            // новая ссылка на EPG из плейлиста; если EPG ещё не грузили, подтягиваем
            if (!S.epgUpdated && epgUrl() && !S.busy) updateEpg();
        }).catch(function (e) { Lampa.Noty.show(esc(String(e && e.message || e))); })
            .then(function () { plBusy = false; });
    }
    function fetchPlaylistText(url, seq) {
        function req(u) {
            return new Promise(function (res, rej) {
                new Lampa.Reguest().native(u, res, function (e) { rej(e || {}); }, false, { dataType: 'text' });
            });
        }
        function fail(e) {
            throw new Error('Не удалось загрузить плейлист' + (e && e.status ? ' [' + e.status + ']' : ''));
        }
        return req(url).catch(function (e) {
            if (seq === loadSeq && (!e || !e.status) && /^http:\/\//i.test(url)) {
                var httpsUrl = url.replace(/^http:\/\//i, 'https://');
                log('playlist', 'retry https ' + httpsUrl);
                return req(httpsUrl).catch(fail);
            }
            fail(e);
        });
    }
    function loadPlaylist() {
        var pls = allPlaylists().filter(function (x) { return x.enabled !== false && x.url; });
        if (!pls.length) return Promise.reject(new Error('Ссылка на плейлист не задана'));
        var seq = ++loadSeq;
        S.plStatus = {};
        log('playlist', 'load count=' + pls.length + ' ' + pls.map(function (x) { return x.name + ':' + x.url; }).join(' | '));
        var tasks = pls.map(function (pl) {
            return fetchPlaylistText(pl.url, seq).then(function (txt) {
                var p = C.parseM3U(String(txt));
                if (!p.channels.length) throw new Error('В плейлисте нет каналов');
                p.channels.forEach(function (c) { c.playlistId = pl.id; c.playlistName = pl.name; });
                return { pl: pl, ok: true, parsed: p };
            }).catch(function (e) {
                return { pl: pl, ok: false, error: String(e && e.message || e) };
            });
        });
        return Promise.all(tasks).then(function (results) {
            if (seq !== loadSeq) return { channels: S.channels, epg: S.epgUrl, stale: true };
            var allCh = [], epg = '', firstErr = '', okCount = 0;
            results.forEach(function (r) {
                if (r.ok) {
                    okCount++;
                    S.plStatus[r.pl.id] = { ok: true, count: r.parsed.channels.length, error: '', epg: r.pl.epg || r.parsed.epg || '' };
                    allCh = allCh.concat(r.parsed.channels);
                    if (!epg && (r.pl.epg || r.parsed.epg)) epg = r.pl.epg || r.parsed.epg;
                } else {
                    S.plStatus[r.pl.id] = { ok: false, count: 0, error: r.error, epg: r.pl.epg || '' };
                    if (!firstErr) firstErr = r.error;
                    log('playlist', 'err [' + r.pl.name + '] ' + r.error);
                }
            });
            if (!okCount) throw new Error(firstErr || 'Не удалось загрузить плейлист');
            S.raw = allCh; applyFilters();
            S.epgUrl = epg; S.plUpdated = Date.now(); S.plError = okCount < results.length ? ('Ошибок: ' + (results.length - okCount)) : '';
            var types = Object.create(null), archCnt = 0;
            allCh.forEach(function (c) { if (c.catchup) { archCnt++; types[c.catchup.type] = (types[c.catchup.type] || 0) + 1; } });
            var ts = Object.keys(types).map(function (k) { return k + ':' + types[k]; }).join(', ');
            log('playlist', 'ok pl=' + okCount + '/' + results.length + ' ch=' + allCh.length + ' arch=' + archCnt + (ts ? ' (' + ts + ')' : '') + (epg ? ' epg=' + epg : ''));
            return { channels: allCh, epg: epg, partial: okCount < results.length };
        }).catch(function (e) { var msg = String(e && e.message || e); if (seq === loadSeq) S.plError = msg; log('playlist', 'err ' + msg); throw e; });
    }
    function extraPlaylists() {
        return arr(K.playlists).filter(function (x) { return x && typeof x === 'object' && String(x.url || '').trim(); });
    }
    function saveExtraPlaylists(list) {
        Lampa.Storage.set(K.playlists, list);
    }
    function allPlaylists() {
        var out = [];
        var mainUrl = String(Lampa.Storage.get(K.url, '') || '').trim();
        if (mainUrl) out.push({ id: 'main', name: String(plOpt('main', 'name', 'Основной') || 'Основной').trim(), url: mainUrl, epg: String(Lampa.Storage.get(K.epg, '') || '').trim(), enabled: true, primary: true });
        extraPlaylists().forEach(function (p, i) {
            out.push({
                id: p.id || ('pl_' + (i + 1)),
                name: String(p.name || ('Плейлист ' + (i + 2))).trim(),
                url: String(p.url || '').trim(),
                epg: String(p.epg || '').trim(),
                enabled: p.enabled !== false,
                primary: false
            });
        });
        return out;
    }

    // ---------- EPG ----------
    function epgUrl() {
        var act = activePlaylistId();
        if (act !== 'all') {
            var st = S.plStatus && S.plStatus[act];
            if (st && st.epg) return st.epg;
            var hit = allPlaylists().filter(function (p) { return p.id === act; })[0];
            if (hit && hit.epg) return hit.epg;
        }
        return Lampa.Storage.get(K.epg, '') || S.epgUrl;
    }

    function updateEpg() {
        var url = epgUrl();
        if (S.busy) return Lampa.Noty.show('EPG уже обновляется');
        if (!url) return Lampa.Noty.show('Нет ссылки на EPG');
        if (typeof window.fetch !== 'function') return Lampa.Noty.show('EPG: браузер не поддерживает fetch');
        S.busy = true; S.epgError = '';
        Lampa.Storage.set(K.epgRun, Date.now());
        // избранное и недавние: весь архив; остальные: сутки назад и двое суток вперёд (после суточного автообновления остаётся запас).
        // Словари без прототипа: id канала вроде «constructor» или «__proto__» иначе ломает разбор.
        var keep = Object.create(null), favs = Object.create(null), known = Object.create(null);
        arr(K.fav).concat(arr(K.hist)).forEach(function (k) { favs[k] = 1; });
        (S.raw || S.channels).forEach(function (c) { if (c.id) known[c.id] = 1; });
        S.channels.forEach(function (c) { if (favs[key(c)]) keep[c.id || key(c)] = Math.max(archiveDaysFor(c), 1); });
        Object.keys(favs).forEach(function (k) { if (!keep[k]) keep[k] = 1; });
        var t = now(), map = Object.create(null), shown = 0, MAXCH = 700;
        var haveKnown = Object.keys(known).length > 0, epgStart = Date.now();
        log('epg', 'load ' + url);
        Lampa.Noty.show('EPG: загрузка...');
        C.loadEpg(url, {
            fetch: window.fetch.bind(window),
            // самый дешёвый отсев первым: каналов, которых нет в плейлисте, EPG не хранит вовсе (их в XMLTV бывает в разы больше)
            channel: function (id) { return keep[id] || !haveKnown || known[id]; },
            accept: function (id, s, e) { return keep[id] ? (e >= t - keep[id] * DAY && s <= t + 2 * DAY) : (e >= t - DAY && s <= t + 2 * DAY); },
            onBatch: function (b) {
                b.forEach(function (p) {
                    var a = map[p.ch] || (map[p.ch] = []);
                    if (a.length >= MAXCH && !keep[p.ch]) return; // у избранного лимита нет: иначе длинный архив вытеснил бы эфир
                    // описание нужно только для ещё не прошедших передач, и только ближайших 12 часов у обычных каналов
                    var d = p.end <= t || (!keep[p.ch] && p.start > t + 12 * 3600) ? '' : p.desc;
                    a.push([p.start, p.end, p.title, d]);
                });
            },
            onProgress: function (n) { var m = Math.floor(n / 52428800); if (m > shown) { shown = m; Lampa.Noty.show('EPG: обработано ' + (m * 50) + ' МБ'); } }
        }).then(function () {
            if (!Object.keys(map).length) throw new Error('в файле нет подходящих передач (проверьте ссылку и id каналов)');
            var plain = {};
            Object.keys(map).forEach(function (k) {
                var a = map[k].sort(function (x, y) { return x[0] - y[0]; }), o = [];
                // дубли (несколько источников в одном файле) убираем: одинаковое начало = одна передача
                a.forEach(function (p) { if (!o.length || o[o.length - 1][0] !== p[0]) o.push(p); });
                plain[k] = o;
            });
            map = plain;
            S.epg = map; S.epgUpdated = Date.now(); S.bounds = null;
            log('epg', 'ok ch=' + Object.keys(map).length + ' ' + ((Date.now() - epgStart) / 1000).toFixed(1) + 's');
            Lampa.Noty.show('EPG обновлён');
            // ошибка перерисовки экрана не должна мешать сохранению и показываться как ошибка загрузки
            try { if (S.onEpg) S.onEpg(); } catch (e) { }
            // без IndexedDB EPG просто живёт до закрытия Лампы
            return kv('readwrite', function (s) { return s.put({ updated: S.epgUpdated, map: map }, 'epg'); }).catch(function () { });
        }).catch(function (e) {
            map = null;
            S.epgError = String(e && e.message || e).replace(/^EPG:\s*/, '');
            log('epg', 'err ' + S.epgError);
            Lampa.Noty.show('EPG: ' + esc(S.epgError));
        }).then(function () { S.busy = false; Lampa.Storage.set(K.epgRun, 0); });
    }

    // реальные границы загруженного EPG: дальше них таймлайн листать незачем, там пусто
    function epgBounds() {
        if (S.bounds) return S.bounds;
        var lo = Infinity, hi = 0;
        Object.keys(S.epg).forEach(function (k) { var a = S.epg[k]; if (a.length) { lo = Math.min(lo, a[0][0]); hi = Math.max(hi, a[a.length - 1][1]); } });
        return (S.bounds = lo === Infinity ? { lo: now() - DAY, hi: now() + DAY } : { lo: lo, hi: hi });
    }

    // прошедшие передачи в пределах срока архива канала (из плейлиста или заданного пользователем)
    function pastPrograms(ch) {
        var t = now(), days = archiveDaysFor(ch);
        return (S.epg[ch.id] || []).filter(function (p) { return p[1] <= t && p[0] >= t - days * DAY; });
    }

    // ---------- воспроизведение ----------
    function remember(ch) {
        if (!recentOn(ch.playlistId) || (!recentAdultOn(ch.playlistId) && ADULT.test(ch.group || ''))) return;
        var h = arr(K.hist).filter(function (k) { return k !== key(ch); });
        h.unshift(key(ch));
        Lampa.Storage.set(K.hist, h.slice(0, 30));
    }

    // list — каналы текущей категории: по ним переключают каналы стрелки вверх/вниз, PgUp/PgDn и цифры
    function playLive(ch, list, arch) {
        IptvPlayer.open(ch, list, {
            progs: function (c) { return S.epg[c.id] || []; },
            now: now, hm: hm, dayLabel: dayLabel, archiveDays: archiveDaysFor, catchupUrl: C.catchupUrl, onPlay: remember, isFav: isFav, toggleFav: toggleFav, log: log,
            favChannels: favChannels,
            recentChannels: recentChannels,
            // для 2-го экрана отдаём каналы из всех включённых плейлистов, чтобы удобно было брать разные источники
            allChannels: function () {
                var base = S.raw && S.raw.length ? S.raw : S.channels;
                return base.filter(function (c) { return !hideAdult(c.playlistId) || !ADULT.test(c.group); });
            },
            getStore: function (k, def) { return Lampa.Storage.get(k, def); },
            setStore: function (k, v) { Lampa.Storage.set(k, v); },
            newYear: isNewYearOn,
            // категории для гида: все, избранное и группы плейлиста в порядке плейлиста
            groups: function () {
                var fav = arr(K.fav), by = {}, ord = {}, names = [];
                var out = [{ name: 'Все каналы', list: S.channels }];
                var fv = S.channels.filter(function (c) { return fav.indexOf(key(c)) >= 0; });
                if (fv.length) out.push({ name: 'Избранное', list: fv });
                S.channels.forEach(function (c) { if (!by[c.group]) { by[c.group] = []; ord[c.group] = c.groupOrder; names.push(c.group); } by[c.group].push(c); });
                names.sort(function (a, b) { return ord[a] - ord[b]; }).forEach(function (g) { out.push({ name: g, list: by[g] }); });
                return out;
            }
        }, arch);
    }

    function playArchive(ch, list, i, chList) {
        if (!list || !list[i]) return;
        playLive(ch, chList && chList.length ? chList : S.channels, list[i]);
    }

    // архив до 30 дней: сначала выбор дня, затем передачи этого дня, чтобы в списке не было сотен пунктов
    function archiveMenu(ch, back, chList) {
        var list = pastPrograms(ch);
        if (!list.length) { Lampa.Noty.show('Нет программы в EPG. Добавьте канал в избранное и обновите EPG'); return back(); }
        var days = [], by = {};
        list.slice().reverse().forEach(function (p) {
            var d = dayLabel(p[0]);
            if (!by[d]) { by[d] = []; days.push(d); }
            by[d].push(p);
        });
        function pickDay() {
            Lampa.Select.show({
                title: 'Архив: ' + esc(ch.name),
                items: days.map(function (d) { return { title: esc(d) + ' (' + by[d].length + ')', d: d }; }),
                onSelect: function (a) { setTimeout(function () { pickProgram(a.d); }, 0); },
                onBack: back
            });
        }
        function pickProgram(d) {
            Lampa.Select.show({
                title: esc(ch.name + ' · ' + d),
                items: by[d].map(function (p) { return { title: esc(hm(p[0]) + '  ' + p[2]), p: p }; }),
                onSelect: function (a) { back(); playArchive(ch, list, list.indexOf(a.p), chList); },
                onBack: function () { setTimeout(pickDay, 0); }
            });
        }
        pickDay();
    }

    // ---------- ввод ссылок: пульт и QR ----------
    function editUrl(storeKey, title, done) {
        Lampa.Input.edit({ title: title, free: true, nosave: true, value: Lampa.Storage.get(storeKey, '') }, function (v) {
            if (v !== undefined && v !== null) Lampa.Storage.set(storeKey, String(v).trim());
            done();
        });
    }

    function qrFlow(done, targetPl) {
        if (!SENDER || !(window.crypto && window.crypto.getRandomValues)) { Lampa.Noty.show('QR-ввод недоступен на этом устройстве'); return done(); }
        var topic = 'lampa-iptv-' + rnd(20);
        var link = SENDER + '#' + topic;
        var box = $('<div style="text-align:center"></div>');
        box.append(qrBox(link));
        box.append('<div style="margin-top:1em">' + (targetPl ? 'Отправьте ссылку и/или EPG для «' + esc(targetPl.name || 'Плейлист') + '»' : 'Наведите камеру телефона и отправьте ссылки') + '</div>');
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
                    if (targetPl && !targetPl.primary) {
                        var list = extraPlaylists();
                        for (var i = 0; i < list.length; i++) {
                            if ((list[i].id || ('pl_' + (i + 1))) === targetPl.id) {
                                if (pl) list[i].url = pl;
                                if (ep) list[i].epg = ep;
                                saveExtraPlaylists(list);
                                break;
                            }
                        }
                    } else {
                        if (pl) Lampa.Storage.set(K.url, pl);
                        if (ep) Lampa.Storage.set(K.epg, ep);
                    }
                    Lampa.Noty.show(pl || ep ? 'Ссылки получены' : 'Ссылки не приняты: нужен адрес http(s)');
                    return close(function () { done(!!(pl || ep)); });
                }
                timer = setTimeout(poll, 3000);
            }).catch(function () { timer = setTimeout(poll, 5000); });
        }
        Lampa.Modal.open({ title: targetPl ? 'QR: ' + esc(targetPl.name || 'Плейлист') : 'Ссылки с телефона', html: box, size: 'small', onBack: function () { close(); } });
        poll();
    }

    function openExternal(link) {
        var pf = Lampa.Platform;
        // в приложении под Android window.open не уводит из WebView
        if (pf && pf.is && pf.is('android') && Lampa.Android && Lampa.Android.openBrowser) Lampa.Android.openBrowser(link);
        else window.open(link, '_blank', 'noopener,noreferrer');
    }
    function qrBox(link) {
        var q = QR(0, 'M'); q.addData(link); q.make();
        // ширина от высоты экрана: иначе Лампа растягивает SVG на всё окно и верх кода уезжает за край
        return $('<div style="display:inline-block;width:32vh;background:#fff;padding:12px;border-radius:8px"></div>')
            .html(q.createSvgTag({ margin: 0, scalable: true }).replace('<svg', '<svg style="display:block;height:auto"'));
    }

    // на ТВ ссылку открыть нечем, поэтому там только QR; на телефоне и компьютере есть ещё кнопка
    function showTelegram() {
        var link = 'https://t.me/' + TG;
        var box = $('<div style="text-align:center"></div>');
        box.append(qrBox(link));
        box.append('<div style="margin-top:1em">Вопросы и новости о плагине. Наведите камеру телефона или найдите в Telegram</div>');
        box.append($('<div style="margin-top:.5em;font-size:1.3em;font-weight:bold"></div>').text('@' + TG));
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var params = { title: 'Мы в Telegram', html: box, size: 'small', onBack: function () { Lampa.Modal.close(); if (prev) Lampa.Controller.toggle(prev); } };
        var pf = Lampa.Platform;
        // кнопка вне прокрутки: иначе фокус на ней увозит верх QR-кода за край окна
        params.buttons_position = 'outside';
        if (!(pf && pf.tv && pf.tv())) params.buttons = [{
            name: 'Открыть Telegram',
            onSelect: function () { openExternal(link); }
        }];
        Lampa.Modal.open(params);
    }

    // ---------- первый запуск и «Что нового» ----------
    var WELCOME = [
        ['1. Добавьте плейлист', 'Нужна ссылка M3U или M3U8 от вашего провайдера. Удобнее всего отправить её с телефона по QR-коду'],
        ['2. Смотрите', 'Слева категории, справа телегид. Прошедшие передачи открываются из архива, если он есть у канала'],
        ['3. Спорт-центр', 'Отдельный пункт бокового меню: матчи, таблицы и где смотреть'],
        ['Настройки', 'Настройки → FusionTV. Вопросы и новости: Telegram @' + TG]
    ];

    function infoModal(title, rows, buttons) {
        var box = $('<div class="iptvl-modal-body"></div>');
        rows.forEach(function (row) {
            // selector: чтобы длинный текст листался пультом
            box.append($('<div class="iptvl-diag selector"></div>').append($('<b></b>').text(row[0]), $('<div></div>').text(row[1])));
        });
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var close = function () { Lampa.Modal.close(); if (prev) Lampa.Controller.toggle(prev); };
        var params = { title: title, html: box, size: 'medium', buttons_position: 'outside', onBack: close };
        if (buttons) params.buttons = buttons.map(function (b) { return { name: b[0], onSelect: function () { close(); if (b[1]) b[1](); } }; });
        Lampa.Modal.open(params);
    }

    function showChangelog() {
        var rows = CHANGELOG.map(function (v) { return ['Версия ' + v[0], '• ' + v[1].join('\n• ')]; });
        infoModal('Что нового в ' + NAME, rows, [['Понятно']]);
    }

    // новому пользователю (нет плейлиста) — первые шаги, обновившемуся — список изменений; каждое один раз
    function showIntro(reload) {
        var seen = String(Lampa.Storage.get(K.seen, ''));
        // 'v' нужен: Storage превращает «0.10» в число 0.1
        if (seen === 'v' + VERSION) return;
        Lampa.Storage.set(K.seen, 'v' + VERSION);
        if (seen || Lampa.Storage.get(K.url, '')) return showChangelog();
        // после отмены ссылки нет: перезагрузка только снова покажет ту же ошибку
        var reloadIfUrl = function () { if (Lampa.Storage.get(K.url, '')) reload(); };
        infoModal('Добро пожаловать в ' + NAME, WELCOME, [
            ['Загрузить по QR', function () { qrFlow(reloadIfUrl); }],
            ['Ввести ссылку', function () { editUrl(K.url, 'Ссылка на плейлист', reloadIfUrl); }],
            ['Позже']
        ]);
    }

    // ---------- экран: слева категории, справа телегид-таймлайн ----------
    // окно телегида шириной SPAN листается по границам передач
    var SPAN = 4 * 3600, STEP = SPAN, ROWS = 24;
    var CSS = '.iptvl{display:flex;padding:0 1.5em;box-sizing:border-box}' +
        '.iptvl__menu{width:14em;flex-shrink:0;position:relative}' +
        '.iptvl__list{flex:1;min-width:0;padding-left:1em;display:flex;flex-direction:column}.iptvl__scr{flex:1;min-height:0;position:relative;overflow:hidden}' +
        // у .scroll высота по содержимому, поэтому он не знал, где край, и не прокручивался
        '.iptvl__menu .scroll,.iptvl__scr .scroll{height:100%}' +
        '.iptvl__menu .scroll__content,.iptvl__scr .scroll__content{height:100%;max-height:100%;-webkit-overflow-scrolling:touch;touch-action:pan-y}' +
        '.iptvl__menu .scroll__body,.iptvl__scr .scroll__body{padding-bottom:4.5em;box-sizing:border-box}' +
        '.iptvl-cat{padding:.7em 1em;border-radius:.4em;font-size:1.1em;display:flex;justify-content:space-between}' +
        '.iptvl-cat.active{background:rgba(255,255,255,.12)}.iptvl-cat.focus{background:#fff;color:#000}.iptvl-cat span{opacity:.5;margin-left:.5em}' +
        '.iptvl-cat--pl{background:rgba(59,130,246,.22);border:1px solid rgba(96,165,250,.35);margin-bottom:.45em;font-weight:600}' +
        '.iptvl-cat--pl.focus{background:#fff;color:#000;border-color:#fff}' +
        '.iptvl-pls{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2.5em 2em;box-sizing:border-box;width:100%;height:100%;overflow-y:auto}' +
        '.iptvl-pls__ico{width:3.8em;height:3.8em;opacity:.92;margin-bottom:.8em}' +
        '.iptvl-pls__ico svg{width:100%;height:100%}' +
        '.iptvl-pls__title{font-size:2em;font-weight:600;margin-bottom:.4em;text-align:center}' +
        '.iptvl-pls__desc{max-width:34em;text-align:center;opacity:.75;line-height:1.45;margin-bottom:1.8em;font-size:1.05em}' +
        '.iptvl-pls__desc span{display:inline-block;padding:.1em .45em;border-radius:.3em;background:rgba(255,255,255,.12);color:#fff}' +
        '.iptvl-pls__list{width:100%;max-width:44em;display:flex;flex-direction:column;gap:.7em;box-sizing:border-box}' +
        '.iptvl-pls__item{display:flex;align-items:center;justify-content:space-between;width:100%;padding:1.15em 1.5em;border-radius:.7em;background:rgba(255,255,255,.08);cursor:pointer;box-sizing:border-box;font-size:1.05em}' +
        '.iptvl-pls__item.focus{background:#fff;color:#000}' +
        '.iptvl-pls__name{font-size:1.05em;font-weight:600}' +
        '.iptvl-pls__meta{font-size:.88em;opacity:.65;margin-left:1em;white-space:nowrap}' +
        '.iptvl-pls__add{width:100%;max-width:44em;margin-top:.7em;padding:1.15em 1.5em;border-radius:.7em;background:rgba(255,255,255,.14);text-align:center;font-size:1.05em;font-weight:500;cursor:pointer;box-sizing:border-box}' +
        '.iptvl-pls__add.focus{background:#fff;color:#000}' +
        '.iptvl-pls__hint{margin-top:1em;font-size:.88em;opacity:.5;text-align:center}' +
        '.iptvl-head{display:flex;height:3.8em;align-items:stretch;margin-bottom:.4em}' +
        '.iptvl-hl{width:12em;flex-shrink:0;display:flex;gap:.4em;padding-right:.5em}' +
        '.iptvl-btn{flex:1;border-radius:.4em;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;font-size:.95em}.iptvl-btn.focus{background:#fff;color:#000}' +
        '.iptvl-ax{flex:1;position:relative}.iptvl-date{position:absolute;top:0;left:0;right:0;height:1.5em;font-weight:600;font-size:1em;display:flex;align-items:center}.iptvl-tick{position:absolute;top:1.5em;bottom:0;border-left:1px solid rgba(255,255,255,.25);padding-left:.4em;font-size:.9em;opacity:.8;display:flex;align-items:center}' +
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
        '.iptvl-empty{padding:2em;opacity:.7;line-height:1.5}' +
        '.iptvl-diag{padding:.5em .7em;border-radius:.4em;line-height:1.4;white-space:pre-line}.iptvl-diag.focus{background:#fff;color:#000}' +
        '.iptvl-modal-body{padding-bottom:4.5em;box-sizing:border-box}' +
        '.iptvl-ny{position:relative}' +
        '.iptvl-ny .iptvl-cat.active{background:rgba(251,191,36,.2);box-shadow:inset 3px 0 0 #fbbf24}' +
        '.iptvl-ny-badge{margin:.3em 0 .6em;padding:.45em .8em;border-radius:.4em;background:linear-gradient(90deg,rgba(220,38,38,.35),rgba(251,191,36,.25));border:1px solid rgba(251,191,36,.35);font-size:.9em;text-align:center;color:#fef3c7}' +
        '.iptvl-ny-garland{position:absolute;left:1.5em;right:1.5em;top:0;height:6px;display:flex;justify-content:space-around;pointer-events:none;z-index:4}' +
        '.iptvl-ny-garland i{width:6px;height:6px;border-radius:50%;display:block;animation:iptvlNyTwinkle 2.4s infinite alternate}' +
        '.iptvl-ny-garland i:nth-child(4n+1){background:#ef4444;box-shadow:0 0 6px #ef4444}' +
        '.iptvl-ny-garland i:nth-child(4n+2){background:#fbbf24;box-shadow:0 0 6px #fbbf24;animation-delay:.6s}' +
        '.iptvl-ny-garland i:nth-child(4n+3){background:#22c55e;box-shadow:0 0 6px #22c55e;animation-delay:1.2s}' +
        '.iptvl-ny-garland i:nth-child(4n+4){background:#38bdf8;box-shadow:0 0 6px #38bdf8;animation-delay:1.8s}' +
        '.iptvl-ny-snow{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;pointer-events:none;z-index:3}' +
        '.iptvl-ny-snow span{position:absolute;top:-12px;width:5px;height:5px;border-radius:50%;background:rgba(255,255,255,.55);animation:iptvlNyFall linear infinite}' +
        '@keyframes iptvlNyTwinkle{from{opacity:.45}to{opacity:1}}' +
        '@keyframes iptvlNyFall{0%{transform:translateY(0) translateX(0);opacity:0}15%{opacity:.55}85%{opacity:.4}100%{transform:translateY(82vh) translateX(22px);opacity:0}}' +
        '@media (prefers-reduced-motion:reduce){.iptvl-ny-garland i,.iptvl-ny-snow span{animation:none!important}.iptvl-ny-snow{display:none}}';

    // прокрутка не работала без явной высоты: считаем её от верха блока до низа экрана;
    // offsetTop не зависит от transform, кэшируем последнюю высоту и троттлим resize
    function bindFit(node) {
        var fitTimer = null, orientTimer = null, fitTimers = [], lastH = 0;
        function navBarHeight(vh) {
            var nav = document.querySelector('.navigation-bar');
            if (!nav || !nav.getBoundingClientRect) return 0;
            var cs = window.getComputedStyle ? window.getComputedStyle(nav) : null;
            if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0)) return 0;
            var r = nav.getBoundingClientRect();
            // вычитаем только видимую горизонтальную нижнюю панель (на iPad в альбомном режиме она вертикальная или скрыта)
            if (r.height > 0 && r.width > r.height && r.height < vh * 0.35 && r.top >= vh * 0.5 && r.top < vh) {
                return Math.max(0, Math.min(r.height, vh - r.top));
            }
            return 0;
        }
        function fit() {
            if (!node || !document.body || !document.body.contains(node)) return;
            var top = 0, e = node;
            while (e) { top += e.offsetTop || 0; e = e.offsetParent; }
            var vv = window.visualViewport;
            var vh = (vv && vv.height && (!vv.scale || Math.abs(vv.scale - 1) < 0.05)) ? vv.height : window.innerHeight;
            var navH = navBarHeight(vh);
            var h = Math.max(200, Math.floor(vh - top - navH - 8));
            if (h !== lastH) { lastH = h; node.style.height = h + 'px'; }
        }
        function scheduleFit() {
            clearTimeout(fitTimer);
            fitTimer = setTimeout(function () { fitTimer = null; fit(); }, 80);
        }
        function onOrient() {
            scheduleFit();
            clearTimeout(orientTimer);
            // на iPadOS Safari размеры после поворота стабилизируются с задержкой
            orientTimer = setTimeout(function () { orientTimer = null; fit(); }, 350);
        }
        $(window).on('resize', scheduleFit).on('orientationchange', onOrient);
        if (window.visualViewport && window.visualViewport.addEventListener) window.visualViewport.addEventListener('resize', scheduleFit);
        [300, 1000, 2500].forEach(function (ms) { fitTimers.push(setTimeout(fit, ms)); });
        return {
            fit: fit,
            destroy: function () {
                clearTimeout(fitTimer);
                clearTimeout(orientTimer);
                fitTimers.forEach(clearTimeout);
                $(window).off('resize', scheduleFit).off('orientationchange', onOrient);
                if (window.visualViewport && window.visualViewport.removeEventListener) window.visualViewport.removeEventListener('resize', scheduleFit);
            }
        };
    }

    function decorateNewYear(html) {
        html.find('.iptvl-ny-garland,.iptvl-ny-snow').remove();
        html.toggleClass('iptvl-ny', isNewYearOn());
        if (!isNewYearOn()) return;
        var gar = $('<div class="iptvl-ny-garland"></div>');
        for (var i = 0; i < 16; i++) gar.append('<i></i>');
        html.prepend(gar);
        var snow = $('<div class="iptvl-ny-snow"></div>');
        for (var j = 0; j < 12; j++) {
            var left = ((j * 8.3 + 3) % 97).toFixed(1);
            var dur = (8 + (j % 5) * 2.2).toFixed(1);
            var delay = (-(j * 1.1)).toFixed(1);
            var sz = 3 + (j % 3) * 1.5;
            snow.append($('<span></span>').css({ left: left + '%', width: sz + 'px', height: sz + 'px', animationDuration: dur + 's', animationDelay: delay + 's' }));
        }
        html.append(snow);
    }

    function Comp() {
        var html = $('<div class="iptvl"><div class="iptvl-pls"></div><div class="iptvl__menu"></div><div class="iptvl__list"><div class="iptvl-head"></div><div class="iptvl__scr"></div></div></div>');
        decorateNewYear(html);
        var plsBox = html.find('.iptvl-pls');
        var menuWrap = html.find('.iptvl__menu');
        var listBox = html.find('.iptvl__list');
        var menuScroll = new Lampa.Scroll({ mask: true, over: true });
        var listScroll = new Lampa.Scroll({ mask: true, over: true, step: 250 });
        var mode = 'playlists', lastPlEl = null, zone = 'iptv_pls';
        var lastMenu, lastCard, cat = 'fav', chans = [], shown = 0, grid, inited = false, wsAbs = null, moved = false, refRow = null, menuEls = {}, query = '', tls = [], self = this;

        function setMode(next) {
            mode = next;
            if (next === 'playlists') {
                plsBox.show();
                menuWrap.hide();
                listBox.hide();
            } else {
                plsBox.hide();
                menuWrap.show();
                listBox.show();
            }
        }
        function showPlaylistsScreen(focusCtrl) {
            setMode('playlists');
            renderPlaylistsScreen();
            if (focusCtrl !== false) Lampa.Controller.toggle('iptv_pls');
        }
        function openSelectedPlaylist(pl) {
            setActivePlaylist(pl.id);
            setMode('guide');
            var saved = Lampa.Storage.get(K.cat, 'fav');
            cat = (saved === 'fav' && !favChannels().length) || (saved === 'recent' && !recentOn()) || (saved.indexOf('g:') === 0 && !S.channels.some(function (c) { return 'g:' + c.group === saved; })) ? 'all' : saved;
            buildMenu();
            showCat(cat, false);
            Lampa.Controller.toggle('iptv_menu');
        }
        function renderPlaylistsScreen() {
            var pls = allPlaylists();
            plsBox.empty();
            var ico = $('<div class="iptvl-pls__ico"></div>').html(ICON_COLOR);
            var title = $('<div class="iptvl-pls__title">Выберите плейлист</div>');
            var desc = $('<div class="iptvl-pls__desc"></div>');
            if (!pls.length) {
                desc.html('Для того чтобы добавить свой плейлист, нажмите кнопку ниже и укажите ссылку <span>M3U / M3U8</span> или отправьте её по QR-коду.');
            } else {
                desc.text('Нажмите OK, чтобы открыть телегид выбранного плейлиста. Удерживайте OK для настроек плейлиста.');
            }
            plsBox.append(ico, title, desc);
            if (pls.length) {
                var listEl = $('<div class="iptvl-pls__list"></div>');
                pls.forEach(function (pl) {
                    var st = S.plStatus && S.plStatus[pl.id];
                    var meta = pl.enabled === false ? 'Выключен' : st ? (st.ok ? st.count + ' кан.' : 'Ошибка загрузки') : '';
                    var item = $('<div class="iptvl-pls__item selector"><div class="iptvl-pls__name"></div><div class="iptvl-pls__meta"></div></div>');
                    item.find('.iptvl-pls__name').text(pl.name || 'Плейлист');
                    item.find('.iptvl-pls__meta').text(meta);
                    item.on('hover:focus', function () { lastPlEl = item[0]; });
                    item.on('hover:enter', function () {
                        if (pl.enabled === false) {
                            Lampa.Noty.show('Плейлист выключен. Удерживайте OK, чтобы включить');
                            return;
                        }
                        if (!S.raw || !S.raw.length) {
                            self.activity.loader(true);
                            loadPlaylist().catch(function () { }).then(function () {
                                self.activity.loader(false);
                                openSelectedPlaylist(pl);
                            });
                        } else {
                            openSelectedPlaylist(pl);
                        }
                    });
                    item.on('hover:long', function () {
                        openPlaylistSettingsMenu(pl, function () {
                            renderPlaylistsScreen();
                            Lampa.Controller.toggle('iptv_pls');
                        });
                    });
                    item.on('contextmenu', function (e) {
                        e.preventDefault();
                        openPlaylistSettingsMenu(pl, function () {
                            renderPlaylistsScreen();
                            Lampa.Controller.toggle('iptv_pls');
                        });
                    });
                    listEl.append(item);
                });
                plsBox.append(listEl);
            }
            var addBtn = $('<div class="iptvl-pls__add selector">Добавить новый плейлист</div>');
            addBtn.on('hover:focus', function () { lastPlEl = addBtn[0]; });
            addBtn.on('hover:enter', function () {
                Lampa.Select.show({
                    title: 'Добавить новый плейлист',
                    items: [
                        { title: 'Ввести ссылку M3U/M3U8', act: 'url' },
                        { title: 'Отправить с телефона (QR-код)', act: 'qr' }
                    ],
                    onBack: function () { Lampa.Controller.toggle('iptv_pls'); },
                    onSelect: function (a) {
                        if (a.act === 'qr') {
                            qrFlow(function (got) {
                                if (got) {
                                    self.load();
                                } else {
                                    renderPlaylistsScreen();
                                    Lampa.Controller.toggle('iptv_pls');
                                }
                            });
                        } else {
                            setTimeout(function () {
                                Lampa.Input.edit({ title: 'Ссылка на плейлист M3U/M3U8', free: true, nosave: true, value: '' }, function (u) {
                                    var url = String(u || '').trim();
                                    if (!url) { renderPlaylistsScreen(); return Lampa.Controller.toggle('iptv_pls'); }
                                    setTimeout(function () {
                                        var mainUrl = String(Lampa.Storage.get(K.url, '') || '').trim();
                                        if (!mainUrl) {
                                            Lampa.Storage.set(K.url, url);
                                            self.load();
                                            return;
                                        }
                                        var list = extraPlaylists();
                                        Lampa.Input.edit({ title: 'Название плейлиста', free: true, nosave: true, value: 'Плейлист ' + (list.length + 2) }, function (nm) {
                                            var id = 'pl_' + Date.now();
                                            list.push({ id: id, name: String(nm || '').trim() || ('Плейлист ' + (list.length + 2)), url: url, epg: '', enabled: true });
                                            saveExtraPlaylists(list);
                                            self.load();
                                        });
                                    }, 0);
                                });
                            }, 0);
                        }
                    }
                });
            });
            plsBox.append(addBtn);
            if (pls.length) {
                plsBox.append('<div class="iptvl-pls__hint">Долгое нажатие OK на плейлисте — настройки</div>');
            }
        }
        function openPlaylistSettingsMenu(pl, done) {
            var list = extraPlaylists();
            var isMain = !!pl.primary;
            var extraIdx = -1;
            if (!isMain) {
                for (var i = 0; i < list.length; i++) if ((list[i].id || ('pl_' + (i + 1))) === pl.id) { extraIdx = i; break; }
            }
            var every = everyHours(pl.id);
            var isAuto = autoOn(pl.id);
            var archVal = String(plOpt(pl.id, 'arch', Lampa.Storage.get(K.arch, 'auto')));
            var archLabels = { 'auto': 'Из плейлиста', '1': '1 день', '3': '3 дня', '7': '7 дней', '14': '14 дней', '30': '30 дней' };
            var isAdultHidden = hideAdult(pl.id);
            var isRec = recentOn(pl.id);
            var isRecAdult = recentAdultOn(pl.id);
            var items = [
                { title: 'Синхронизация', separator: true },
                { title: 'Обновить сейчас', subtitle: 'Перезагрузить плейлист и сбросить кеш', act: 'cache' },
                { title: 'Обновить EPG сейчас', subtitle: S.epgUpdated ? 'Обновлён ' + dm(S.epgUpdated / 1000) + ' ' + hm(S.epgUpdated / 1000) : 'Загрузить телепрограмму', act: 'epg_now' },
                { title: 'Автообновление EPG', subtitle: isAuto ? 'Включено (каждые ' + every + ' ч.)' : 'Выключено', act: 'auto' },
                { title: 'Периодичность', subtitle: 'Каждые ' + every + ' ч.', act: 'every' },
                { title: 'Источники', separator: true },
                { title: 'Изменить ссылку', subtitle: 'Адрес плейлиста M3U / M3U8', act: 'url' },
                { title: 'Ссылка на EPG', subtitle: pl.epg ? esc(pl.epg) : 'Из плейлиста', act: 'epg' },
                { title: 'Отправить через QR-код', subtitle: 'Ссылка и EPG с телефона', act: 'qr' },
                { title: 'Архив', separator: true },
                { title: 'Срок архива', subtitle: archLabels[archVal] || 'Из плейлиста', act: 'arch' },
                { title: 'Каналы и вид', separator: true },
                { title: 'Скрыть категории 18+', subtitle: isAdultHidden ? 'Включено' : 'Выключено', act: 'adult' },
                { title: 'Недавнее', subtitle: isRec ? 'Включено' : 'Выключено', act: 'recent' },
                { title: 'Каналы 18+ в недавнем', subtitle: isRecAdult ? 'Включено' : 'Выключено', act: 'recentAdult' },
                { title: 'Плейлист', separator: true },
                { title: 'Изменить название', act: 'name' }
            ];
            if (!isMain) items.push({ title: pl.enabled !== false ? 'Выключить' : 'Включить', subtitle: 'Скрыть или показать в списке', act: 'toggle' });
            items.push({ title: 'Удалить плейлист', subtitle: 'С подтверждением', act: 'del' });
            Lampa.Select.show({
                title: 'Настройки: ' + esc(pl.name || 'Плейлист'),
                items: items,
                onBack: done,
                onSelect: function (a) {
                    var reopen = function () { setTimeout(function () { openPlaylistSettingsMenu(pl, done); }, 0); };
                    if (a.act === 'epg_now') {
                        updateEpg();
                        reopen();
                    } else if (a.act === 'auto') {
                        setPlOpt(pl.id, 'auto', !isAuto);
                        reopen();
                    } else if (a.act === 'every') {
                        setTimeout(function () {
                            Lampa.Select.show({
                                title: 'Периодичность обновления',
                                items: [['6', 'Каждые 6 часов'], ['12', 'Каждые 12 часов'], ['24', 'Раз в сутки'], ['72', 'Раз в 3 суток']].map(function (x) {
                                    return { title: x[1], val: x[0], selected: String(every) === x[0] };
                                }),
                                onBack: reopen,
                                onSelect: function (opt) { setPlOpt(pl.id, 'every', opt.val); reopen(); }
                            });
                        }, 0);
                    } else if (a.act === 'arch') {
                        setTimeout(function () {
                            Lampa.Select.show({
                                title: 'Срок архива',
                                items: [['auto', 'Из плейлиста'], ['1', '1 день'], ['3', '3 дня'], ['7', '7 дней'], ['14', '14 дней'], ['30', '30 дней']].map(function (x) {
                                    return { title: x[1], val: x[0], selected: archVal === x[0] };
                                }),
                                onBack: reopen,
                                onSelect: function (opt) { setPlOpt(pl.id, 'arch', opt.val); reopen(); }
                            });
                        }, 0);
                    } else if (a.act === 'adult') {
                        setPlOpt(pl.id, 'adult', !isAdultHidden);
                        applyFilters();
                        reopen();
                    } else if (a.act === 'recent') {
                        setPlOpt(pl.id, 'recent', !isRec);
                        reopen();
                    } else if (a.act === 'recentAdult') {
                        setPlOpt(pl.id, 'recentAdult', !isRecAdult);
                        reopen();
                    } else if (a.act === 'epg') {
                        Lampa.Input.edit({ title: 'Ссылка на EPG (пусто — из плейлиста)', free: true, nosave: true, value: pl.epg || '' }, function (v) {
                            if (v !== undefined && v !== null) {
                                var val = String(v).trim();
                                if (isMain) Lampa.Storage.set(K.epg, val);
                                else if (extraIdx >= 0) { list[extraIdx].epg = val; saveExtraPlaylists(list); }
                            }
                            done();
                        });
                    } else if (a.act === 'qr') {
                        qrFlow(function (got) {
                            if (got) self.load();
                            else done();
                        }, pl);
                    } else if (a.act === 'cache') {
                        S.plStatus = {};
                        refreshPlaylist().then(done);
                    } else if (a.act === 'toggle' && extraIdx >= 0) {
                        list[extraIdx].enabled = !(list[extraIdx].enabled !== false);
                        saveExtraPlaylists(list);
                        self.load();
                    } else if (a.act === 'name') {
                        Lampa.Input.edit({ title: 'Название плейлиста', free: true, nosave: true, value: pl.name || '' }, function (v) {
                            var nm = String(v || '').trim();
                            if (nm) {
                                if (isMain) setPlOpt('main', 'name', nm);
                                else if (extraIdx >= 0) { list[extraIdx].name = nm; saveExtraPlaylists(list); }
                                (S.raw || []).forEach(function (c) { if (c.playlistId === pl.id) c.playlistName = nm; });
                            }
                            done();
                        });
                    } else if (a.act === 'url') {
                        Lampa.Input.edit({ title: 'Ссылка M3U/M3U8', free: true, nosave: true, value: pl.url || '' }, function (v) {
                            var u = String(v || '').trim();
                            if (u) {
                                if (isMain) Lampa.Storage.set(K.url, u);
                                else if (extraIdx >= 0) { list[extraIdx].url = u; saveExtraPlaylists(list); }
                                self.load();
                            } else done();
                        });
                    } else if (a.act === 'del') {
                        setTimeout(function () {
                            Lampa.Select.show({
                                title: 'Удалить плейлист «' + esc(pl.name || 'Плейлист') + '»?',
                                items: [
                                    { title: 'Да, удалить', act: 'yes' },
                                    { title: 'Отмена', act: 'no' }
                                ],
                                onBack: function () { setTimeout(function () { openPlaylistSettingsMenu(pl, done); }, 0); },
                                onSelect: function (c) {
                                    if (c.act !== 'yes') return setTimeout(function () { openPlaylistSettingsMenu(pl, done); }, 0);
                                    if (activePlaylistId() === pl.id) Lampa.Storage.set(K.activePl, 'all');
                                    if (isMain) Lampa.Storage.set(K.url, '');
                                    else if (extraIdx >= 0) { list.splice(extraIdx, 1); saveExtraPlaylists(list); }
                                    self.load();
                                }
                            });
                        }, 0);
                    }
                }
            });
        }
        setMode('playlists');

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

        var fitCtl = bindFit(html[0]);

        function buildMenu() {
            var groups = {}, order = {};
            S.channels.forEach(function (c) { groups[c.group] = (groups[c.group] || 0) + 1; order[c.group] = c.groupOrder; });
            var list = [{ id: 'back_pls', name: '← К плейлистам', n: '' }];
            list.push({ id: 'search', name: 'Поиск', n: query }, { id: 'fav', name: '★ Избранное', n: favChannels().length }, { id: 'all', name: 'Все', n: S.channels.length });
            if (recentOn()) list.splice(list.length - 1, 0, { id: 'recent', name: 'Недавнее', n: recentChannels().length });
            Object.keys(groups).sort(function (a, b) { return order[a] - order[b]; }).forEach(function (g) { list.push({ id: 'g:' + g, name: g, n: groups[g] }); });
            list.push({ id: 'reload', name: '⟳ Обновить плейлист', n: '' });
            menuScroll.clear(); menuScroll.reset(); menuEls = {};
            if (isNewYearOn()) menuScroll.append($('<div class="iptvl-ny-badge">❄ С Новым годом!</div>'));
            list.forEach(function (e) {
                var el = $('<div class="iptvl-cat selector' + (e.id === 'back_pls' ? ' iptvl-cat--pl' : '') + '"><div></div><span></span></div>');
                el.children().first().text(e.name); el.children().last().text(e.n);
                if (e.id === 'search') {
                    el.children().first().prepend('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" style="display:inline-block!important;width:1.1em!important;height:1.1em!important;max-width:none!important;vertical-align:-.15em;margin-right:.45em"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>');
                }
                el.on('hover:focus', function () { lastMenu = el[0]; menuScroll.update(el); });
                el.on('hover:enter', function () {
                    if (e.id === 'back_pls') showPlaylistsScreen(true);
                    else if (e.id === 'search') search();
                    else if (e.id === 'reload') refreshPlaylist().then(function () { if (menuEls.reload) { lastMenu = menuEls.reload[0]; toMenu(); } });
                    else showCat(e.id, true);
                });
                menuEls[e.id] = el;
                menuScroll.append(el);
            });
            markCat();
        }

        function markCat() { Object.keys(menuEls).forEach(function (id) { menuEls[id].toggleClass('active', id === cat); }); }

        function header(ws) {
            var h = listBox.find('.iptvl-head').empty();
            var hl = $('<div class="iptvl-hl"></div>'), ax = $('<div class="iptvl-ax"></div>');
            [['◀ Раньше', -STEP], ['К эфиру', 0], ['Позже ▶', STEP]].forEach(function (b) {
                var el = $('<div class="iptvl-btn selector"></div>').text(b[0]);
                el.on('hover:enter', function () { b[1] ? moveWindow(b[1]) : toNow(); });
                el.on('hover:focus', function () { lastCard = el[0]; });
                hl.append(el);
            });
            var first = Math.ceil(ws / 3600) * 3600;
            for (var t = first; t < ws + SPAN; t += 3600) {
                $('<div class="iptvl-tick"></div>').css('left', ((t - ws) / SPAN * 100) + '%').text(hm(t) + (hm(t) === '00:00' ? ' ' + dm(t) : '')).appendTo(ax);
            }
            var d1 = dayLabel(ws), d2 = dayLabel(ws + SPAN - 1);
            $('<div class="iptvl-date"></div>').text(d1 === d2 ? d1 : d1 + ' → ' + d2).prependTo(ax);
            h.append(hl).append(ax);
        }

        function showCat(id, focusList) {
            // начало окна пересчитываем, пока пользователь сам не листал (EPG мог прийти позже) и при смене категории
            if (id !== cat || !moved) { wsAbs = null; moved = false; }
            refRow = null;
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

        // начало окна — начало передачи, а не круглый час: сначала передача, идущая сейчас на первом канале списка
        function initialStart() {
            var t = now(), a = chans.length ? (S.epg[chans[0].id] || []) : [];
            for (var i = 0; i < a.length; i++) if (a[i][0] <= t && t < a[i][1]) return a[i][0] > t - SPAN + 900 ? a[i][0] : t - 3600;
            return Math.floor((t - 3600) / 900) * 900;
        }
        function winStart() { if (wsAbs === null) wsAbs = initialStart(); return wsAbs; }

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

        function focusOf(n) { return function () { lastCard = n[0]; refRow = n.closest('.iptvl-row')[0] || refRow; listScroll.update(n); if (n.closest('.iptvl-row').index() >= shown - 6) more(true); }; }

        // таймлайн одного канала; перерисовывается на месте при сдвиге окна, чтобы не терять вертикальную прокрутку
        function fillTl(tl, ch) {
            var t = now(), ws = winStart(), we = ws + SPAN;
            tl.empty();
            (S.epg[ch.id] || []).forEach(function (p) {
                if (p[1] <= ws || p[0] >= we) return;
                var l = Math.max(p[0], ws), r = Math.min(p[1], we);
                var b = $('<div class="iptvl-pr selector"><div class="iptvl-pr__t"></div><div class="iptvl-pr__n"></div></div>')
                    .css({ left: ((l - ws) / SPAN * 100) + '%', width: ((r - l) / SPAN * 100) + '%' })
                    .data('p', p).toggleClass('past', p[1] <= t).toggleClass('now', p[0] <= t && t < p[1]);
                b.find('.iptvl-pr__t').text(range(p));
                b.find('.iptvl-pr__n').text(p[2]);
                b.on('hover:focus', focusOf(b)).on('hover:long', function () { cardMenu(ch); }).on('hover:enter', function () {
                    if (p[0] <= t && t < p[1]) return playLive(ch, chans);
                    if (p[1] <= t) { var pl = pastPrograms(ch), i = pl.indexOf(p); return i >= 0 ? playArchive(ch, pl, i, chans) : Lampa.Noty.show('Архив для этой передачи недоступен'); }
                    Lampa.Noty.show(esc(hm(p[0]) + ' ' + p[2] + (p[3] ? ': ' + p[3] : '')));
                });
                tl.append(b);
            });
            if (t >= ws && t < we) tl.append($('<div class="iptvl-now"></div>').css('left', ((t - ws) / SPAN * 100) + '%'));
        }

        // листание по передачам: окно перескакивает к границе следующей (или предыдущей) передачи канала в фокусе, а не на фиксированное число часов
        // dir — знак сдвига; keep — строка в фокусе (пульт): по её программе считаем границу и в ней же остаётся фокус
        function nextStart(ref, dir) {
            var ws = winStart(), we = ws + SPAN, a = S.epg[ref.id] || [], ns = null, i;
            if (dir > 0) { for (i = 0; i < a.length; i++) if (a[i][1] > we) { ns = a[i][0] > ws ? a[i][0] : we; break; } }
            else { for (i = a.length - 1; i >= 0; i--) if (a[i][0] < ws) { ns = a[i][0]; break; } }
            if (ns === null) ns = ws + dir * SPAN;
            if (Math.abs(ns - ws) < 900) ns = ws + dir * 900;
            return clampStart(ns, ref);
        }
        // окно не уходит глубже архива опорного канала (его срок и его EPG) и дальше его EPG вперёд, но и не выталкивает текущее положение
        function clampStart(ns, ref) {
            var ws = winStart(), a = (ref && S.epg[ref.id]) || [], b = a.length ? { lo: a[0][0], hi: a[a.length - 1][1] } : epgBounds();
            var depth = Math.max(archiveDaysFor(ref), 1) * DAY;
            var lo = Math.min(ws, Math.max(now() - depth, b.lo)), hi = Math.max(ws, Math.min(now() + 2 * DAY, b.hi - 900));
            return Math.max(lo, Math.min(hi, ns));
        }
        // окно времени возвращается к текущему эфиру, фокус — на передачу в эфире первой строки
        function toNow() {
            var was = winStart();
            wsAbs = null; moved = false;
            if (winStart() === was) return;
            header(winStart());
            tls.forEach(function (x) { fillTl(x.tl, x.ch); });
            var n = listBox.find('.iptvl-row').first().find('.iptvl-pr.now');
            lastCard = n.length ? n[0] : null;
            if (Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'iptv_list') Lampa.Controller.toggle('iptv_list');
        }

        function moveWindow(delta, keep, target) {
            if (!delta) return;
            var dir = delta > 0 ? 1 : -1, ref = chans[0];
            if (keep && keep.length) { var x = tls.filter(function (y) { return y.tl[0] === keep.find('.iptvl-tl')[0]; })[0]; if (x) ref = x.ch; }
            if (!(keep && keep.length) && refRow) { var y = tls.filter(function (z) { return z.tl.closest('.iptvl-row')[0] === refRow; })[0]; if (y) ref = y.ch; }
            if (!ref) return;
            var next = target ? clampStart(target[0], ref) : nextStart(ref, dir);
            if (next === winStart()) return;
            wsAbs = next; moved = true; lastCard = null;
            header(winStart());
            tls.forEach(function (x) { fillTl(x.tl, x.ch); });
            if (keep && keep.length) {
                // с пульта фокус переходит на соседнюю передачу (target); при листании кнопкой — на текущую, иначе на крайнюю
                var prs = keep.find('.iptvl-pr'), cur = prs.filter('.now');
                var n = target ? prs.filter(function () { return $(this).data('p') === target; }) : (cur.length ? cur : dir > 0 ? prs.first() : prs.last());
                if (!n.length) n = dir > 0 ? prs.first() : prs.last();
                lastCard = (n.length ? n : keep.find('.iptvl-ch'))[0];
            }
            if (Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'iptv_list') Lampa.Controller.toggle('iptv_list');
        }

        // пульт: у края окна стрелка сдвигает таймлайн, если дальше в EPG есть передачи
        function focusRow() { return listBox.find('.iptvl-pr.focus').closest('.iptvl-row'); }
        // стрелка двигает фокус на соседнюю передачу; окно листается, только когда соседней передачи в нём нет:
        // тогда следующая (предыдущая) передача становится первой в окне
        function edgeShift(dir) {
            var row = focusRow();
            if (!row.length) return false;
            var prs = row.find('.iptvl-pr'), foc = prs.filter('.focus'), cur = foc.data('p');
            if (!cur || !(dir > 0 ? foc[0] === prs.last()[0] : foc[0] === prs.first()[0])) return false;
            var a = S.epg[tls.filter(function (x) { return x.tl[0] === row.find('.iptvl-tl')[0]; })[0].ch.id] || [], i = a.indexOf(cur), q = a[i + dir];
            if (!q) return false;
            moveWindow(dir, row, q);
            return true;
        }

        // свайп пальцем и перетаскивание мышью: один жест листает один блок; вертикальную прокрутку не трогаем
        var drag = null, dragged = false;
        function dragStart(x, y, target) {
            drag = $(target).closest('.iptvl-tl, .iptvl-ax').length ? { x: x, y: y } : null;
        }
        function dragEnd(x, y) {
            var s = drag; drag = null;
            if (!s) return;
            var dx = x - s.x, dy = y - s.y;
            if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            dragged = true; setTimeout(function () { dragged = false; }, 0);
            moveWindow(dx < 0 ? STEP : -STEP);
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
            moveWindow(d > 0 ? STEP : -STEP);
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
            if (ch.catchup) items.push({ title: 'Архив (' + archiveDaysFor(ch) + ' дн.)', act: 'arch' });
            var back = function () { Lampa.Controller.toggle('iptv_list'); };
            Lampa.Select.show({
                title: esc(ch.name), items: items, onBack: back,
                onSelect: function (a) {
                    if (a.act === 'play') { back(); playLive(ch, chans); }
                    else if (a.act === 'arch') archiveMenu(ch, back, chans);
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
            var pls = allPlaylists().filter(function (x) { return x.enabled !== false && x.url; });
            if (!pls.length) {
                S.raw = []; S.channels = []; S.plStatus = {};
                renderPlaylistsScreen();
                setMode('playlists');
                self.activity.loader(false);
                self.start();
                return;
            }
            this.activity.loader(true);
            loadPlaylist().then(function () {
                if (autoOn() && Date.now() - S.epgUpdated > everyHours() * 3600000 && epgUrl()) { clearTimeout(S.epgTimer); S.epgTimer = setTimeout(updateEpg, 3000); }
            }).catch(function () {
                S.raw = []; S.channels = [];
            }).then(function () {
                self.activity.loader(false);
                renderPlaylistsScreen();
                // сразу показываем экран выбора плейлиста (не смешиваем каналы из всех плейлистов!)
                setMode('playlists');
                self.start();
            });
        };

        this.create = function () { stat('used'); return html; };
        this.render = function () { return html; };

        this.start = function () {
            if (Lampa.Activity.active() && Lampa.Activity.active().activity !== this.activity) return;
            fitCtl.fit();
            if (inited && S.dirty) { S.dirty = false; return this.load(); }
            if (!inited) {
                inited = true;
                S.onEpg = function () { if (mode === 'guide') { showCat(cat, false); buildMenu(); } };
                S.refresh = function () {
                    decorateNewYear(html);
                    if (mode === 'playlists') return renderPlaylistsScreen();
                    if (cat === 'recent' && !recentOn()) cat = 'all';
                    if (cat.indexOf('g:') === 0 && !S.channels.some(function (c) { return 'g:' + c.group === cat; })) cat = 'all';
                    buildMenu(); showCat(cat, false);
                };
                loadEpgCache().then(function () { self.load(); });
                return;
            }
            var up = function () { if (Navigator.canmove('up')) Navigator.move('up'); else Lampa.Controller.toggle('head'); };
            Lampa.Controller.add('iptv_pls', {
                toggle: function () { zone = 'iptv_pls'; Lampa.Controller.collectionSet(plsBox); Lampa.Controller.collectionFocus(lastPlEl || false, plsBox); },
                up: up, down: function () { Navigator.move('down'); },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.add('iptv_menu', {
                toggle: function () { zone = 'iptv_menu'; Lampa.Controller.collectionSet(menuScroll.render()); Lampa.Controller.collectionFocus(lastMenu || false, menuScroll.render()); },
                up: up, down: function () { Navigator.move('down'); },
                right: function () { if (chans.length) Lampa.Controller.toggle('iptv_list'); },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { showPlaylistsScreen(true); }
            });
            Lampa.Controller.add('iptv_list', {
                toggle: function () { zone = 'iptv_list'; Lampa.Controller.collectionSet(listBox); Lampa.Controller.collectionFocus(lastCard || false, listBox); },
                up: up, down: function () { Navigator.move('down'); },
                right: function () { if (!edgeShift(1) && Navigator.canmove('right')) Navigator.move('right'); },
                left: function () {
                    // с первой передачи строки фокус уходит на карточку канала (окно времени листают кнопка «Раньше», свайп и колесо)
                    var foc = listBox.find('.iptvl-pr.focus');
                    if (foc.length && foc[0] === foc.closest('.iptvl-row').find('.iptvl-pr').first()[0]) {
                        var cell = foc.closest('.iptvl-row').find('.iptvl-ch');
                        Lampa.Controller.collectionFocus(cell[0], listBox);
                    } else if (Navigator.canmove('left')) Navigator.move('left');
                    else Lampa.Controller.toggle('iptv_menu');
                },
                back: function () { Lampa.Controller.toggle('iptv_menu'); }
            });
            // боковое меню Лампы, закрытие плеера и модальных окон возвращают управление в 'content';
            // без него из бокового меню нельзя вернуться на экран плагина
            Lampa.Controller.add('content', {
                toggle: function () {
                    if (mode === 'playlists') return Lampa.Controller.toggle('iptv_pls');
                    Lampa.Controller.toggle(zone === 'iptv_list' && chans.length ? 'iptv_list' : 'iptv_menu');
                },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { if (mode === 'guide') showPlaylistsScreen(true); else Lampa.Activity.backward(); }
            });
            Lampa.Controller.toggle(mode === 'playlists' ? 'iptv_pls' : 'iptv_menu');
            showIntro(function () { self.load(); });
        };

        this.pause = function () { };
        this.stop = function () { };
        this.destroy = function () { fitCtl.destroy(); $(window).off('mouseup', mouseUp); S.onEpg = null; S.refresh = null; menuScroll.destroy(); listScroll.destroy(); html.remove(); };
    }

    var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M3.1 18.7A10.6 10.6 0 1 1 20.9 18.7A8.95 8.95 0 1 0 3.1 18.7Z" fill="currentColor"/>' +
        '<path d="M5.6 18.1A7.75 7.75 0 1 1 18.4 18.1A6.55 6.55 0 1 0 5.6 18.1Z" fill="currentColor" fill-opacity="0.58"/>' +
        '<path d="M9.6 11.4c0-.8.9-1.3 1.6-.88l4.55 2.75c.67.41.67 1.38 0 1.79l-4.55 2.75c-.7.42-1.6-.08-1.6-.88z" fill="currentColor"/>' +
        '</svg>';
    var ICON_COLOR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="ftv-ico-g" x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse">' +
        '<stop offset="0%" stop-color="#b43cf7"/><stop offset="50%" stop-color="#3a6ff8"/><stop offset="100%" stop-color="#2ee4f5"/>' +
        '</linearGradient></defs>' +
        '<rect x="0" y="0" width="24" height="24" rx="5.5" fill="url(#ftv-ico-g)"/>' +
        '<path d="M5.4 17.6A8.4 8.4 0 1 1 18.6 17.6A7.1 7.1 0 1 0 5.4 17.6Z" fill="#fff"/>' +
        '<path d="M7.3 17.1A6.2 6.2 0 1 1 16.7 17.1A5.25 5.25 0 1 0 7.3 17.1Z" fill="#fff" fill-opacity="0.62"/>' +
        '<path d="M10.1 11.7c0-.65.72-1.05 1.28-.71l3.65 2.2c.54.33.54 1.11 0 1.44l-3.65 2.2c-.56.34-1.28-.06-1.28-.71z" fill="#fff"/>' +
        '</svg>';

    function menuState(name, loaded) {
        var item = $('.menu .menu__item').filter(function () { return $(this).find('.menu__text').text().trim() === name; });
        return { name: name, loaded: loaded, found: item.length > 0, hidden: item.hasClass('hidden') };
    }
    // имя файла расширения без параметров: в них бывают токены
    function pluginNames() {
        var list = Lampa.Storage.get('plugins', '[]');
        return (Array.isArray(list) ? list : []).filter(function (p) { return p && p.url && p.status !== 0; })
            .map(function (p) { return p.name || String(p.url).split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop(); });
    }
    function diagnostics() {
        var missing = [];
        if (typeof window.fetch !== 'function') missing.push('fetch');
        if (typeof window.ReadableStream === 'undefined') missing.push('потоковое чтение (большой EPG может уронить Lampa)');
        if (typeof window.DecompressionStream === 'undefined') missing.push('распаковку .gz');
        if (!window.indexedDB) missing.push('IndexedDB (EPG не сохраняется)');
        return C.diagnose({
            menu: [menuState(NAME, true), menuState('Fusion TV - Спорт-центр', !!window.fusion_sport_ready)],
            playlist: { url: !!Lampa.Storage.get(K.url, ''), count: (S.raw || []).length, error: S.plError },
            epg: { busy: S.busy, unfinished: !!+Lampa.Storage.get(K.epgRun, 0), error: S.epgError, channels: Object.keys(S.epg).length,
                updated: S.epgUpdated ? dm(S.epgUpdated / 1000) + ' ' + hm(S.epgUpdated / 1000) : '' },
            missing: missing, plugins: pluginNames()
        });
    }

    // сначала заново грузим плейлист (так видна его текущая ошибка), потом открываем окно с итогами
    var diagBusy = false;
    function runDiagnostics() {
        if (diagBusy) return;
        diagBusy = true;
        Lampa.Noty.show('Диагностика...');
        loadPlaylist().catch(function () { }).then(function () {
            diagBusy = false;
            var box = $('<div class="iptvl-modal-body"></div>');
            diagnostics().forEach(function (row) {
                // selector: чтобы длинный список листался пультом
                box.append($('<div class="iptvl-diag selector"></div>').append($('<b></b>').text(row[0] + ': '), $('<span></span>').text(row[1])));
            });
            var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
            Lampa.Modal.open({ title: 'Диагностика FusionTV ' + VERSION, html: box, size: 'medium', onBack: function () { Lampa.Modal.close(); if (prev) Lampa.Controller.toggle(prev); } });
        });
    }

    // ---------- сбор и отправка логов (ТВ, приставки, телефоны, планшеты, браузер) ----------
    function logRnd(n) {
        if (window.crypto && window.crypto.getRandomValues) return rnd(n);
        var out = '', chars = '0123456789abcdefghijklmnopqrstuvwxyz';
        for (var i = 0; i < n; i++) out += chars.charAt(Math.floor(Math.random() * 36));
        return out;
    }

    function postText(url, body) {
        return new Promise(function (res, rej) {
            var done = false, x = null, ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            var timer = setTimeout(function () {
                if (done) return;
                done = true;
                if (ctl) try { ctl.abort(); } catch (e) { }
                if (x) try { x.abort(); } catch (e) { }
                rej(new Error('Таймаут отправки'));
            }, 15000);
            function ok() { if (done) return; done = true; clearTimeout(timer); res(); }
            function fail(e) { if (done) return; done = true; clearTimeout(timer); rej(e); }
            if (typeof window.fetch === 'function') {
                fetch(url, ctl ? { method: 'POST', body: body, signal: ctl.signal } : { method: 'POST', body: body })
                    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); })
                    .then(ok, fail);
                return;
            }
            x = new XMLHttpRequest();
            x.open('POST', url, true);
            x.timeout = 15000;
            x.onload = function () { if (x.status >= 200 && x.status < 300) ok(); else fail(new Error('HTTP ' + x.status)); };
            x.onerror = function () { fail(new Error('Нет сети')); };
            x.ontimeout = function () { fail(new Error('Таймаут отправки')); };
            x.send(body);
        });
    }

    function tzLabel(d) {
        var off = -d.getTimezoneOffset(), sign = off >= 0 ? '+' : '-', a = Math.abs(off);
        return 'UTC' + sign + two(Math.floor(a / 60)) + ':' + two(a % 60);
    }

    function buildLogText() {
        var d = new Date(), pf = Lampa.Platform;
        var plat = pf && pf.current ? pf.current() : '?';
        var tv = !!(pf && pf.tv && pf.tv());
        var scr = typeof window.innerWidth === 'number' ? window.innerWidth + 'x' + window.innerHeight : '?';
        var header = [
            NAME + ' ' + VERSION + ' | ' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()) + ' (' + tzLabel(d) + ')',
            'Platform: ' + plat + ', tv=' + tv + ', screen=' + scr + ', player_iptv=' + (Lampa.Storage.field ? Lampa.Storage.field('player_iptv') : '?') + ', arch=' + Lampa.Storage.get(K.arch, 'auto'),
            'UA: ' + (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent.slice(0, 200) : '?')
        ];
        diagnostics().forEach(function (row) { header.push(row[0] + ': ' + row[1]); });
        return LOG.format(header);
    }

    function copyText(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(function () { Lampa.Noty.show('Логи скопированы'); }, function () { copyFallback(text); });
        } else copyFallback(text);
    }

    function copyFallback(text) {
        try {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
            document.body.appendChild(ta);
            ta.focus(); ta.select();
            var ok = document.execCommand && document.execCommand('copy');
            document.body.removeChild(ta);
            Lampa.Noty.show(ok ? 'Логи скопированы' : 'Копирование недоступно на этом устройстве — используйте QR');
        } catch (e) { Lampa.Noty.show('Копирование недоступно — используйте QR'); }
    }

    function downloadLog(text) {
        try {
            var d = new Date();
            var name = 'fusiontv-log-' + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + '-' + two(d.getHours()) + two(d.getMinutes()) + '.txt';
            var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
            var url = window.URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url; a.download = name;
            document.body.appendChild(a); a.click();
            document.body.removeChild(a);
            setTimeout(function () { try { window.URL.revokeObjectURL(url); } catch (e) { } }, 5000);
            Lampa.Noty.show('Файл ' + name + ' скачан');
        } catch (e) { Lampa.Noty.show('Скачивание недоступно — используйте QR'); }
    }

    var logBusy = false;
    function sendLogsQr(back) {
        if (logBusy) return;
        logBusy = true;
        var text = buildLogText(), chunks = C.chunkText(text, 3200);
        var topic = 'lampa-log-' + logRnd(20);
        Lampa.Noty.show('Отправка логов...');
        var i = 0;
        (function next() {
            if (i >= chunks.length) {
                logBusy = false;
                var link = LOG_PAGE + '#' + topic;
                var box = $('<div style="text-align:center"></div>');
                box.append(qrBox(link));
                box.append('<div style="margin-top:1em">Отсканируйте QR телефоном: откроется страница с логом (токены скрыты), его можно скопировать или скачать и прислать в @' + TG + '</div>');
                box.append($('<div style="margin-top:.5em;font-size:.9em;opacity:.75;word-break:break-all"></div>').text(topic));
                var pf = Lampa.Platform;
                var params = { title: 'Логи ' + NAME + ' ' + VERSION, html: box, size: 'small', buttons_position: 'outside', onBack: function () { Lampa.Modal.close(); back(); } };
                if (!(pf && pf.tv && pf.tv())) params.buttons = [{
                    name: 'Открыть страницу лога',
                    onSelect: function () { openExternal(link); }
                }];
                Lampa.Modal.open(params);
                return;
            }
            postText(NTFY + topic, chunks[i++]).then(next, function (e) {
                logBusy = false;
                Lampa.Noty.show('Не удалось отправить логи: ' + esc(String(e && e.message || e)));
                back();
            });
        })();
    }

    function showLogsScreen(back) {
        var lines = buildLogText().split('\n').filter(Boolean);
        var box = $('<div class="iptvl-modal-body"></div>');
        for (var i = 0; i < lines.length; i += 6) {
            box.append($('<div class="iptvl-diag selector" style="font-size:.9em;word-break:break-all"></div>').text(lines.slice(i, i + 6).join('\n')));
        }
        Lampa.Modal.open({ title: 'Логи ' + NAME + ' (' + LOG.size() + ')', html: box, size: 'medium', onBack: function () { Lampa.Modal.close(); back(); } });
    }

    function showLogs() {
        var pf = Lampa.Platform, isTv = !!(pf && pf.tv && pf.tv());
        var items = [
            { title: 'Получить на телефон (QR-код)', act: 'qr' },
            { title: 'Посмотреть на экране (' + LOG.size() + ' записей)', act: 'view' }
        ];
        if (!isTv) items.push({ title: 'Скопировать в буфер', act: 'copy' });
        if (!isTv && typeof Blob !== 'undefined' && window.URL && typeof window.URL.createObjectURL === 'function') {
            items.push({ title: 'Скачать файл (.txt)', act: 'dl' });
        }
        items.push({ title: 'Очистить логи', act: 'clear' });
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var back = function () { if (prev) Lampa.Controller.toggle(prev); };
        Lampa.Select.show({
            title: 'Логи ' + NAME,
            items: items,
            onBack: back,
            onSelect: function (a) {
                if (a.act === 'qr') sendLogsQr(back);
                else if (a.act === 'view') showLogsScreen(back);
                else if (a.act === 'copy') { copyText(buildLogText()); back(); }
                else if (a.act === 'dl') { downloadLog(buildLogText()); back(); }
                else { LOG.clear(); Lampa.Noty.show('Логи очищены'); back(); }
            }
        });
    }

    function managePlaylists() {
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var back = function () { if (prev) Lampa.Controller.toggle(prev); refreshSettings(); };
        function applyAndReopen() {
            applySettings(true);
            setTimeout(openList, 0);
        }
        function openItem(idx) {
            var list = extraPlaylists(), p = list[idx];
            if (!p) return openList();
            var enabled = p.enabled !== false;
            Lampa.Select.show({
                title: esc(p.name || ('Плейлист ' + (idx + 2))),
                items: [
                    { title: enabled ? 'Выключить' : 'Включить', act: 'toggle' },
                    { title: 'Переименовать', act: 'name' },
                    { title: 'Изменить ссылку', act: 'url' },
                    { title: 'Ссылка на EPG' + (p.epg ? ' (задана)' : ''), act: 'epg' },
                    { title: 'Удалить', act: 'del' }
                ],
                onBack: function () { setTimeout(openList, 0); },
                onSelect: function (a) {
                    if (a.act === 'toggle') {
                        p.enabled = !enabled;
                        saveExtraPlaylists(list);
                        applyAndReopen();
                    } else if (a.act === 'name') {
                        Lampa.Input.edit({ title: 'Название плейлиста', free: true, nosave: true, value: p.name || '' }, function (v) {
                            var nm = String(v || '').trim();
                            if (nm) { p.name = nm; saveExtraPlaylists(list); applyAndReopen(); }
                            else setTimeout(function () { openItem(idx); }, 0);
                        });
                    } else if (a.act === 'url') {
                        Lampa.Input.edit({ title: 'Ссылка M3U/M3U8', free: true, nosave: true, value: p.url || '' }, function (v) {
                            var u = String(v || '').trim();
                            if (u) { p.url = u; saveExtraPlaylists(list); applyAndReopen(); }
                            else setTimeout(function () { openItem(idx); }, 0);
                        });
                    } else if (a.act === 'epg') {
                        Lampa.Input.edit({ title: 'Ссылка на EPG (пусто — авто)', free: true, nosave: true, value: p.epg || '' }, function (v) {
                            if (v !== undefined && v !== null) { p.epg = String(v).trim(); saveExtraPlaylists(list); applyAndReopen(); }
                            else setTimeout(function () { openItem(idx); }, 0);
                        });
                    } else if (a.act === 'del') {
                        setTimeout(function () {
                            Lampa.Select.show({
                                title: 'Удалить плейлист «' + esc(p.name || ('Плейлист ' + (idx + 2))) + '»?',
                                items: [
                                    { title: 'Да, удалить', act: 'yes' },
                                    { title: 'Отмена', act: 'no' }
                                ],
                                onBack: function () { setTimeout(function () { openItem(idx); }, 0); },
                                onSelect: function (c) {
                                    if (c.act !== 'yes') return setTimeout(function () { openItem(idx); }, 0);
                                    if (activePlaylistId() === p.id) Lampa.Storage.set(K.activePl, 'all');
                                    list.splice(idx, 1);
                                    saveExtraPlaylists(list);
                                    applyAndReopen();
                                }
                            });
                        }, 0);
                    }
                }
            });
        }
        function addNew() {
            Lampa.Input.edit({ title: 'Ссылка на дополнительный плейлист', free: true, nosave: true, value: '' }, function (u) {
                var url = String(u || '').trim();
                if (!url) return setTimeout(openList, 0);
                setTimeout(function () {
                    var list = extraPlaylists();
                    Lampa.Input.edit({ title: 'Название (необязательно)', free: true, nosave: true, value: 'Плейлист ' + (list.length + 2) }, function (nm) {
                        var id = 'pl_' + Date.now();
                        list.push({ id: id, name: String(nm || '').trim() || ('Плейлист ' + (list.length + 2)), url: url, epg: '', enabled: true });
                        saveExtraPlaylists(list);
                        applyAndReopen();
                    });
                }, 0);
            });
        }
        function openList() {
            var list = extraPlaylists();
            var items = [{ title: '+ Добавить плейлист', act: 'add' }];
            list.forEach(function (p, i) {
                var st = S.plStatus && S.plStatus[p.id];
                var badge = p.enabled === false ? ' [выкл]' : st ? (st.ok ? ' [' + st.count + ' кан.]' : ' [ошибка]') : '';
                items.push({ title: esc((p.name || ('Плейлист ' + (i + 2))) + badge), act: 'item', idx: i });
            });
            Lampa.Select.show({
                title: 'Дополнительные плейлисты',
                items: items,
                onBack: back,
                onSelect: function (a) {
                    if (a.act === 'add') setTimeout(addNew, 0);
                    else setTimeout(function () { openItem(a.idx); }, 0);
                }
            });
        }
        openList();
    }

    function addSettings() {
        var C0 = 'iptv_lite', api = Lampa.SettingsApi;
        if (!api) return;
        var P = function (comp, param, field, extra) { api.addParam(Object.assign({ component: comp, param: param, field: field }, extra || {})); };
        var stamp = function () { return S.epgUpdated ? ' (обновлён ' + dm(S.epgUpdated / 1000) + ' ' + hm(S.epgUpdated / 1000) + ')' : ''; };
        var label = function (text) { return function (item) { item.find('.settings-param__name').text(text()); }; };
        var dirty = function () { applySettings(false); };
        api.addComponent({ component: C0, name: NAME, icon: ICON });

        // главная страница настроек — только общие разделы плагина;
        // ссылки, EPG, архив и отображение каналов настраиваются индивидуально у каждого плейлиста (долгое нажатие OK)
        var sections = [
            ['appearance', 'Оформление', function (c) {
                P(c, { name: K.newYear, type: 'select', values: { 'auto': 'Авто (зима/Новый год)', 'on': 'Всегда включено', 'off': 'Выключено' }, default: 'auto' }, { name: 'Новогоднее настроение', description: 'Лёгкая гирлянда, снежинки и праздничный акцент' }, { onChange: dirty });
                P(c, { type: 'button' }, { name: 'Обновить все плейлисты', description: 'Архив, EPG и фильтры настраиваются индивидуально для каждого плейлиста (долгое нажатие OK)' }, { onRender: label(function () { return 'Обновить все плейлисты' + (S.plUpdated ? ' (обновлён ' + dm(S.plUpdated / 1000) + ' ' + hm(S.plUpdated / 1000) + ')' : ''); }), onChange: function () { refreshPlaylist().then(refreshSettings); } });
            }],
            ['home', 'На главной', function (c) {
                P(c, { name: K.home, type: 'trigger', default: true }, { name: 'Показывать на главной', description: 'Строки избранных и недавних каналов на главной странице Lampa' }, { onChange: notifyHome });
                P(c, { name: K.homeSource, type: 'select', values: { 'both': 'Избранное и недавние', 'fav': 'Только избранное', 'recent': 'Только недавние' }, default: 'both' }, { name: 'Какие каналы' }, { onChange: notifyHome });
                P(c, { name: K.homeSport, type: 'trigger', default: true }, { name: 'Сегодня играют (Спорт)', description: 'Матчи любимых команд из Спорт-центра на сегодня' }, { onChange: notifyHome });
                P(c, { name: K.homePos, type: 'select', values: { 'top': 'Вверху главной', 'bottom': 'Внизу главной' }, default: 'top' }, { name: 'Позиция на главной' }, { onChange: notifyHome });
            }],
            ['clear', 'Очистка', function (c) {
                [['Очистить недавние', K.hist], ['Очистить избранное', K.fav]].forEach(function (b) {
                    P(c, { type: 'button' }, { name: b[0] }, {
                        onRender: label(function () { return b[0] + ' (' + arr(b[1]).length + ')'; }),
                        onChange: function () { Lampa.Storage.set(b[1], []); applySettings(false); Lampa.Noty.show('Готово'); refreshSettings(); }
                    });
                });
            }],
            ['about', 'О плагине', function (c) {
                P(c, { type: 'static' }, { name: 'Версия' }, { onRender: label(function () { return 'Версия: ' + VERSION; }) });
                P(c, { type: 'static' }, { name: 'Автор' }, { onRender: label(function () { return 'Сделано ' + AUTHOR; }) });
                P(c, { type: 'button' }, { name: 'Диагностика', description: 'Проверить, почему что-то не загружается' }, { onChange: runDiagnostics });
                P(c, { type: 'button' }, { name: 'Логи для поддержки', description: 'Снять и передать логи с ТВ, телефона или браузера (токены скрываются)' }, { onChange: showLogs });
                P(c, { type: 'button' }, { name: 'Мы в Telegram', description: 'Вопросы и новости: @' + TG }, { onChange: showTelegram });
                P(c, { type: 'button' }, { name: 'Что нового' }, { onChange: showChangelog });
                P(c, { name: K.stats, type: 'trigger', default: true }, { name: 'Анонимная статистика', description: 'Собирать ли анонимную статистику для улучшения работы плагина' });
            }]
        ];
        // addComponent добавляет папку в общий список настроек Лампы: страницы разделов открываем только из FusionTV, поэтому их папки убираем
        var hideFolders = function (e) {
            if (e && e.body && e.body.find) e.body.find('.settings-folder').filter(function () { return /^iptv_lite_/.test($(this).data('component') || ''); }).remove();
        };
        if (Lampa.Settings && Lampa.Settings.listener) Lampa.Settings.listener.follow('open', hideFolders);
        sections.forEach(function (sec) {
            var comp = C0 + '_' + sec[0];
            api.addComponent({ component: comp, name: sec[1], icon: ICON });
            sec[2](comp);
            P(C0, { type: 'button' }, { name: sec[1] }, {
                onChange: function () { Lampa.Settings.create(comp, { onBack: function () { Lampa.Settings.create(C0); } }); }
            });
        });
    }

    // Доступ для спорт-центра: каналы и телепрограмма пользовательского плейлиста, воспроизведение
    var readyP = null;
    window.FusionIptv = {
        stat: stat,
        bindFit: bindFit,
        configured: function () { return allPlaylists().some(function (x) { return x.enabled !== false && x.url; }); },
        playlists: allPlaylists,
        activePlaylist: activePlaylistId,
        setActivePlaylist: setActivePlaylist,
        reload: function () { applySettings(true); },
        // плейлист и EPG загружаются, даже если экран IPTV ещё не открывали
        ready: function () {
            if (S.raw && S.raw.length && S.epgUpdated) return Promise.resolve();
            if (!readyP) {
                readyP = (S.epgUpdated ? Promise.resolve() : loadEpgCache()).then(function () { return S.raw && S.raw.length ? null : loadPlaylist(); })
                    .then(function () { readyP = null; }, function (e) { readyP = null; throw e; });
            }
            return readyP;
        },
        channels: function () { return S.channels; },
        favChannels: favChannels,
        recentChannels: recentChannels,
        isFav: isFav,
        toggleFav: toggleFav,
        play: function (ch, list) { playLive(ch, list && list.length ? list : S.channels); },
        cardMenu: homeCardMenu,
        openPlugin: openPlugin,
        homeConfig: homeConfig,
        onHomeChange: function (fn) { if (typeof fn === 'function') homeListeners.push(fn); },
        programs: function (ch) { return (ch.id && S.epg[ch.id]) || []; },
        // передача p (из programs) на канале ch: идущую и будущую открывает в эфире, прошедшую — из архива, если он есть
        watch: function (ch, p) {
            if (p && p[1] <= now()) {
                var pl = pastPrograms(ch), i = pl.indexOf(p);
                if (i >= 0) return playArchive(ch, pl, i, S.channels);
                return Lampa.Noty.show('Архив для этой передачи недоступен');
            }
            // передача ещё не началась: открываем канал, но предупреждаем, что сейчас в эфире другое
            if (p && p[0] > now()) Lampa.Noty.show('Передача начнётся в ' + hm(p[0]) + ', сейчас в эфире другая');
            playLive(ch, S.channels);
        }
    };

    function add() {
        var pf = Lampa.Platform;
        log('init', NAME + ' ' + VERSION + ' plat=' + (pf && pf.current ? pf.current() : '?') + ' tv=' + !!(pf && pf.tv && pf.tv()) +
            ' fetch=' + (typeof window.fetch === 'function') + ' stream=' + (typeof window.ReadableStream !== 'undefined') + ' gz=' + (typeof window.DecompressionStream !== 'undefined'));
        var errCnt = 0;
        if (window.addEventListener) {
            window.addEventListener('error', function (e) {
                if (errCnt++ < 20 && e) log('js', (e.message || 'error') + (e.filename ? ' @' + String(e.filename).split(/[?#]/)[0].split('/').pop() + ':' + (e.lineno || 0) : ''));
            });
            window.addEventListener('unhandledrejection', function (e) {
                if (errCnt++ < 20 && e) log('js', 'rejection ' + String(e.reason && e.reason.message || e.reason || ''));
            });
        }
        addSettings();
        $('head').append('<style>' + CSS + '</style>');
        Lampa.Component.add('iptv_lite', Comp);
        var ico = ICON;
        var item = $('<li class="menu__item selector"><div class="menu__ico">' + ico + '</div><div class="menu__text">' + NAME + '</div></li>');
        item.on('hover:enter', openPlugin);
        $('.menu .menu__list').eq(0).append(item);
        stat('installed');
    }

    if (window.appready) add();
    else Lampa.Listener.follow('app', function (e) { if (e.type == 'ready') add(); });
})();
