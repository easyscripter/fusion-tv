// Спорт-центр для Лампы: выбор видов спорта, лиг и любимых команд, лента событий. Использует SportCore (собирается в один файл через build.sh).
(function () {
    if (window.fusion_sport_ready || typeof Lampa === 'undefined' || !window.SportCore) return;
    window.fusion_sport_ready = true;

    var SC = window.SportCore;
    var KEY = 'fusion_sport_cfg', NAME = 'Fusion TV - Спорт-центр';
    var WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

    function now() { return Math.floor(Date.now() / 1000); }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function hm(t) { var d = new Date(t * 1000); return two(d.getHours()) + ':' + two(d.getMinutes()); }
    function dm(t) { var d = new Date(t * 1000); return two(d.getDate()) + '.' + two(d.getMonth() + 1); }
    function esc(s) { return $('<i>').text(s).html(); }
    function dayLabel(t) {
        var diff = Math.round((SC.dayStart(t) - SC.dayStart(now())) / 86400), d = new Date(t * 1000);
        return (diff === 0 ? 'Сегодня' : diff === -1 ? 'Вчера' : diff === 1 ? 'Завтра' : WD[d.getDay()]) + ', ' + dm(t);
    }
    function getCfg() { return SC.normalizeCfg(Lampa.Storage.get(KEY, '{}')); }
    function saveCfg(c) { Lampa.Storage.set(KEY, SC.normalizeCfg(c)); }
    function clone(c) { return JSON.parse(JSON.stringify(c)); }

    // ---------- сеть ----------
    function getJson(url) {
        return new Promise(function (res, rej) {
            var done = false, timer = setTimeout(function () { if (!done) { done = true; rej(new Error('Таймаут')); } }, 15000);
            function ok(v) { if (done) return; done = true; clearTimeout(timer); res(v); }
            function fail(e) { if (done) return; done = true; clearTimeout(timer); rej(e instanceof Error ? e : new Error('Ошибка загрузки')); }
            if (typeof window.fetch === 'function') {
                window.fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(ok, fail);
            } else {
                new Lampa.Reguest().native(url, function (t) { try { ok(typeof t === 'string' ? JSON.parse(t) : t); } catch (e) { fail(e); } }, fail, false, { dataType: 'text' });
            }
        });
    }
    var DEPS = { get: getJson, now: now, wait: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); } };

    var CSS = '.sprt{display:flex;flex-direction:column;padding:0 1.5em;box-sizing:border-box}' +
        '.sprt__menu{flex-shrink:0;position:relative;margin-bottom:.6em}.sprt__main{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column}' +
        '.sprt__scr{flex:1;min-height:0;position:relative;overflow:hidden}.sprt__scr .scroll{height:100%}.sprt__scr .scroll__content{height:100%;max-height:100%;-webkit-overflow-scrolling:touch;touch-action:pan-y}.sprt__scr .scroll__body{padding-bottom:5em;box-sizing:border-box}.sprt__menu .scroll__body{display:flex;flex-wrap:nowrap}' +
        '.sprt__foot{flex-shrink:0;padding:.6em 0 .3em;display:none}.sprt__foot .sprt-bar{margin-top:0}' +
        '.sprt-cat{padding:.55em 1.1em;border-radius:2em;font-size:1em;display:flex;align-items:center;white-space:nowrap;margin-right:.5em;flex-shrink:0;background:rgba(255,255,255,.06)}.sprt-cat.sub{font-size:.92em;opacity:.85}' +
        '.sprt-cat.active{background:rgba(59,130,246,.45)}.sprt-cat.focus{background:#fff;color:#000;opacity:1}.sprt-cat span{opacity:.5;margin-left:.5em}' +
        '.sprt-head{margin-bottom:.6em}.sprt-head__t{font-size:1.6em;font-weight:600}.sprt-head__s{opacity:.6;margin-top:.2em;font-size:.95em}' +
        '.sprt-day{font-size:1.1em;font-weight:600;margin:.9em 0 .4em;opacity:.8}' +
        // сетка карточек: три в ряд, «главное сегодня» — по две крупных
        '.sprt-cards{display:flex;flex-wrap:wrap;gap:.6em;margin-bottom:.4em}' +
        '.sprt-card{box-sizing:border-box;width:calc(33.333% - .4em);padding:.7em .9em;border-radius:.5em;background:rgba(255,255,255,.08);border:2px solid transparent;display:flex;flex-direction:column}' +
        '.sprt-card.big{width:calc(50% - .3em);padding:.9em 1.1em;background:rgba(251,191,36,.14);border-color:rgba(251,191,36,.55)}' +
        '.sprt-card.fav{border-color:rgba(251,191,36,.55)}.sprt-card.focus{background:#fff;color:#000;border-color:#fff}' +
        '.sprt-card__top{display:flex;justify-content:space-between;align-items:baseline;font-size:.8em;opacity:.75;margin-bottom:.4em}.sprt-card__top b{font-size:1.25em;opacity:1}' +
        '.sprt-card__lg{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-right:.6em}.sprt-card__st{white-space:nowrap}' +
        '.sprt-card.live .sprt-card__st{color:#ef4444;font-weight:700;opacity:1}.sprt-card.focus.live .sprt-card__st{color:#b91c1c}' +
        '.sprt-tm{display:flex;align-items:center;height:2.3em}.sprt-tm img{width:1.8em;height:1.8em;object-fit:contain;margin-right:.7em;flex-shrink:0}.sprt-card.big .sprt-tm{height:2.8em;font-size:1.15em}' +
        '.sprt-tm__n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sprt-tm__s{font-weight:700;font-size:1.25em;margin-left:.8em;min-width:1.5em;text-align:right}' +
        '.sprt-card__title{font-size:1.1em;line-height:1.3;min-height:4.6em;display:flex;align-items:center}' +
        '.sprt-card__foot.has{color:#4ade80;opacity:1;font-weight:600}.sprt-card.focus .sprt-card__foot.has{color:#15803d}' +
        '.sprt-card__foot{margin-top:.4em;font-size:.75em;opacity:.6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-height:1.2em}' +
        '@media (max-width:1100px){.sprt-card{width:calc(50% - .3em)}}@media (max-width:700px){.sprt-card,.sprt-card.big{width:100%}.sprt-tr{padding:.35em .5em}.sprt-tr__c{width:2.7em;font-size:.88em}}' +
        // таблицы: выбор лиги, карточки «мои команды», строки с колонками
        '.sprt-chips{display:flex;flex-wrap:wrap;gap:.5em;margin-bottom:.4em}.sprt-chip{padding:.5em 1em;border-radius:2em;background:rgba(255,255,255,.1);font-size:.95em}.sprt-chip.on{background:rgba(59,130,246,.55)}.sprt-chip.focus{background:#fff;color:#000}' +
        '.sprt-mine__pos{font-size:1.6em;font-weight:700;margin-left:.6em;white-space:nowrap}' +
        '.sprt-tr{display:flex;align-items:center;padding:.35em .8em;border-radius:.4em;margin-bottom:.2em;background:rgba(255,255,255,.06);border:2px solid transparent;box-sizing:border-box}.sprt-tr.hd{background:none;opacity:.6}' +
        '.sprt-tr.fav{background:rgba(251,191,36,.16);border-color:rgba(251,191,36,.5)}.sprt-tr.focus{background:#fff;color:#000;border-color:#fff}' +
        '.sprt-tr__p{width:2.4em;flex-shrink:0;opacity:.8}.sprt-tr__n{flex:1;min-width:0;display:flex;align-items:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.sprt-tr__n img{width:1.5em;height:1.5em;object-fit:contain;margin-right:.6em;flex-shrink:0}' +
        '.sprt-tr__c{width:4.2em;flex-shrink:0;text-align:right;white-space:nowrap}.sprt-tr__c:last-child{font-weight:700}' +
        '.sprt-empty{padding:2em;opacity:.7;line-height:1.5}.sprt-sub{font-size:1.1em;font-weight:600;margin:1em 0 .5em}' +
        '.sprt-grid{display:flex;flex-wrap:wrap;gap:.5em}.sprt-tile{display:flex;align-items:center;padding:.7em 1.1em;border-radius:.4em;background:rgba(255,255,255,.08);font-size:1.05em}' +
        '.sprt-tile img{width:1.6em;height:1.6em;object-fit:contain;margin-right:.6em}.sprt-tile.on{background:rgba(59,130,246,.55)}.sprt-tile.focus{background:#fff;color:#000}' +
        '.sprt-tile.on::before{content:"✓ ";margin-right:.3em}' +
        '.sprt-bar{display:flex;gap:.6em;margin-top:1.4em}.sprt-btn{padding:.7em 1.4em;border-radius:.4em;background:rgba(255,255,255,.14)}.sprt-btn.focus{background:#fff;color:#000}';

    function Comp() {
        var self = this;
        var html = $('<div class="sprt"><div class="sprt__menu"></div><div class="sprt__main"><div class="sprt-head"></div><div class="sprt__scr"></div><div class="sprt__foot"></div></div></div>');
        var box = html.find('.sprt__main'), foot = html.find('.sprt__foot');
        var menuScroll = new Lampa.Scroll({ horizontal: true, mask: true, over: true });
        var listScroll = new Lampa.Scroll({ mask: true, over: true, step: 250 });
        html.find('.sprt__menu').append(menuScroll.render());
        html.find('.sprt__scr').append(listScroll.render());

        var cfg = getCfg(), view = 'feed', events = [], failed = 0, total = 0, updated = 0, sig = '', loading = false, loadSeq = 0;
        var lastMenu = null, lastCard = null, lastFoot = null, inFoot = false, menuEls = {}, zone = 'sport_menu', inited = false, timer = null;
        var dr = null, steps = [], si = 0, setupSeq = 0; // состояние мастера настройки
        var bc = {}, sportCh = [], cardIndex = {}, scanKey = ''; // где смотреть: передачи плейлиста по событиям, спортивные каналы, карточки по id

        var fitTimer = null, fitTimers = [];
        function fit() {
            var top = 0, e = html[0];
            while (e) { top += e.offsetTop || 0; e = e.offsetParent; }
            var vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
            var nav = $('.navigation-bar:visible');
            var navH = nav.length ? (nav.outerHeight() || 0) : 0;
            html.css('height', Math.max(200, Math.floor(vh - top - navH - 8)) + 'px');
        }
        function scheduleFit() {
            clearTimeout(fitTimer);
            fitTimer = setTimeout(function () { fitTimer = null; if (html.closest('body').length) fit(); }, 80);
        }
        $(window).on('resize orientationchange', scheduleFit);
        if (window.visualViewport && window.visualViewport.addEventListener) window.visualViewport.addEventListener('resize', scheduleFit);
        [300, 1000, 2500].forEach(function (ms) { fitTimers.push(setTimeout(function () { if (html.closest('body').length) fit(); }, ms)); });

        function toMenu() { zone = 'sport_menu'; Lampa.Controller.toggle('sport_menu'); }
        function toList() { zone = 'sport_list'; Lampa.Controller.toggle('sport_list'); }
        function clearFoot() { inFoot = false; lastFoot = null; foot.empty().hide(); }
        function focusFoot(el) {
            inFoot = true;
            var target = el || lastFoot || foot.find('.selector')[0] || false;
            Lampa.Controller.collectionSet(foot);
            Lampa.Controller.collectionFocus(target, foot);
        }
        function focusScroll(el) {
            inFoot = false;
            var sr = listScroll.render();
            Lampa.Controller.collectionSet(sr);
            Lampa.Controller.collectionFocus(el || lastCard || false, sr);
        }
        function head(title, sub) { box.find('.sprt-head').empty().append($('<div class="sprt-head__t"></div>').text(title)).append($('<div class="sprt-head__s"></div>').text(sub || '')); }
        function empty(text) { clearFoot(); listScroll.clear(); listScroll.reset(); lastCard = null; listScroll.append($('<div class="sprt-empty"></div>').text(text)); }

        // ---------- меню ----------
        function viewName(v) {
            if (v === 'feed') return 'Моя лента';
            if (v === 'fav') return '★ Мои команды';
            if (v === 'live') return '● Сейчас в эфире';
            if (v === 'setup') return 'Настройка';
            if (v === 'tables') return 'Таблицы';
            if (v.indexOf('sport:') === 0) { var s = SC.sportInfo(v.slice(6)); return s ? s.name : ''; }
            var l = SC.leagueInfo(v.slice(3)); return l ? l.name : '';
        }
        function pick(v) {
            if (v === 'feed') return events;
            if (v === 'fav') return events.filter(function (e) { return SC.isFav(e, cfg.teams); });
            if (v === 'live') return events.filter(function (e) { return e.state === 'in'; });
            if (v.indexOf('sport:') === 0) return events.filter(function (e) { var l = SC.leagueInfo(e.lg); return l && l.sport === v.slice(6); });
            return events.filter(function (e) { return e.lg === v.slice(3); });
        }
        function buildMenu() {
            var list = [{ id: 'feed', name: 'Моя лента', n: pick('feed').length }, { id: 'fav', name: '★ Мои команды', n: pick('fav').length }, { id: 'live', name: '● Сейчас в эфире', n: pick('live').length }, { id: 'tables', name: '▤ Таблицы', n: '' }];
            cfg.sports.forEach(function (sid) {
                var s = SC.sportInfo(sid), ls = cfg.leagues.filter(function (l) { return SC.leagueInfo(l).sport === sid; });
                list.push({ id: 'sport:' + sid, name: s.name, n: pick('sport:' + sid).length });
                if (ls.length > 1) ls.forEach(function (l) { list.push({ id: 'lg:' + l, name: SC.leagueInfo(l).name, n: pick('lg:' + l).length, sub: true }); });
            });
            list.push({ id: 'refresh', name: '⟳ Обновить', n: '' }, { id: 'setup', name: '⚙ Настроить', n: '' });
            // перестройка заменяет все вкладки: запоминаем, на какой стоял курсор, и возвращаем его на новую
            var keepId = null;
            Object.keys(menuEls).forEach(function (id) { if (menuEls[id][0] === lastMenu) keepId = id; });
            menuScroll.clear(); menuScroll.reset(); menuEls = {};
            list.forEach(function (e) {
                var el = $('<div class="sprt-cat selector"><div></div><span></span></div>').toggleClass('sub', !!e.sub);
                el.children().first().text(e.name); el.children().last().text(e.n);
                el.on('hover:focus', function () { lastMenu = el[0]; menuScroll.update(el); });
                el.on('hover:enter', function () {
                    if (e.id === 'setup') { startSetup(false); return toList(); }
                    if (e.id === 'refresh') return load(true);
                    // вкладка переключает раздел, курсор остаётся на ней: чтобы листать вкладки дальше; вниз — в содержимое
                    show(e.id, false);
                });
                menuEls[e.id] = el; menuScroll.append(el);
            });
            markCat();
            if (keepId && menuEls[keepId]) {
                lastMenu = menuEls[keepId][0];
                if (Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'sport_menu') {
                    Lampa.Controller.collectionSet(menuScroll.render());
                    Lampa.Controller.collectionFocus(lastMenu, menuScroll.render());
                }
            }
        }
        function markCat() { Object.keys(menuEls).forEach(function (id) { menuEls[id].toggleClass('active', id === view); }); }

        // ---------- лента ----------
        function statusLine() {
            var s = updated ? 'обновлено ' + hm(updated) : '';
            if (failed) s += (s ? ' · ' : '') + 'часть данных не загрузилась (' + failed + ' из ' + total + ')';
            return s;
        }

        // «▶ Матч! Футбол 1»: матч найден в телепрограмме плейлиста пользователя
        function applyBadge(ev, el) {
            var m = bc[ev.id];
            if (!m || !m.length) return;
            var names = m.slice(0, 2).map(function (x) { return x.ch.name; }).join(', ') + (m.length > 2 ? ' +' + (m.length - 2) : '');
            el.find('.sprt-card__foot').addClass('has').text('▶ ' + names);
        }

        function eventCard(ev, big) {
            var lg = SC.leagueInfo(ev.lg), fav = SC.isFav(ev, cfg.teams);
            var el = $('<div class="sprt-card selector"><div class="sprt-card__top"><span class="sprt-card__lg"></span><span class="sprt-card__st"></span></div><div class="sprt-card__body"></div><div class="sprt-card__foot"></div></div>')
                .toggleClass('live', ev.state === 'in').toggleClass('fav', fav).toggleClass('big', !!big);
            el.find('.sprt-card__lg').text(lg ? lg.name : '');
            // время всегда, статус (LIVE, завершён) рядом; у многодневных турниров вместо времени — дата
            el.find('.sprt-card__st').empty().append($('<b></b>').text(ev.tour && ev.end ? dm(ev.start) : hm(ev.start))).append(ev.status ? $('<span></span>').text(' · ' + ev.status) : '');
            var body = el.find('.sprt-card__body');
            if (ev.tour) {
                body.append($('<div class="sprt-card__title"></div>').text(ev.name));
            } else {
                [ev.home, ev.away].forEach(function (t) {
                    var row = $('<div class="sprt-tm"></div>');
                    if (t.logo) row.append($('<img loading="lazy">').attr('src', t.logo).on('error', function () { $(this).remove(); }));
                    var star = SC.isFav({ lg: ev.lg, home: t, away: null }, cfg.teams);
                    row.append($('<div class="sprt-tm__n"></div>').text((star ? '★ ' : '') + t.name));
                    row.append($('<div class="sprt-tm__s"></div>').text(ev.state === 'pre' ? '' : t.score));
                    body.append(row);
                });
            }
            var foot = [];
            if (ev.venue) foot.push(ev.venue);
            if (ev.tv.length) foot.push('📺 ' + ev.tv.join(', '));
            el.find('.sprt-card__foot').text(foot.join(' · '));
            cardIndex[ev.id] = el; applyBadge(ev, el);
            el.on('hover:focus', function () { lastCard = el[0]; listScroll.update(el); }).on('hover:enter hover:long', function () { eventMenu(ev); });
            return el;
        }

        function renderFeed(keepIdx) {
            cardIndex = {};
            var list = pick(view), t = now(), today = SC.dayStart(t);
            head(viewName(view), (list.length ? list.length + ' событий' : '') + (statusLine() ? (list.length ? ' · ' : '') + statusLine() : ''));
            listScroll.clear(); listScroll.reset(); lastCard = null;
            if (!list.length) {
                empty(loading ? 'Загрузка...' : view === 'fav' ? (cfg.teams.length ? 'У ваших команд нет матчей в ближайшие дни' : 'Любимых команд пока нет. Выберите их в «Настроить» или удерживайте OK на матче') : view === 'live' ? 'Сейчас нет матчей в прямом эфире' : 'Событий в ближайшие дни нет');
                return;
            }
            // главное: сегодняшние матчи любимых команд — сверху, крупными карточками (идущие, затем по времени)
            var main = list.filter(function (e) { return SC.dayStart(e.start) === today && SC.isFav(e, cfg.teams); });
            main.sort(function (a, b) { return (b.state === 'in') - (a.state === 'in') || (a.state === 'post') - (b.state === 'post') || a.start - b.start; });
            // идущие турниры, начавшиеся раньше сегодняшнего дня, собираем отдельно, чтобы они не терялись среди вчерашних дат
            var ongoing = list.filter(function (e) { return e.tour && e.state === 'in' && e.start < today && main.indexOf(e) < 0; });
            var rest = list.filter(function (e) { return ongoing.indexOf(e) < 0 && main.indexOf(e) < 0; });
            var cards = [], firstUpcoming = null;
            function section(title, evs, big, upcoming) {
                if (!evs.length) return;
                listScroll.append($('<div class="sprt-day"></div>').text(title));
                var g = $('<div class="sprt-cards"></div>');
                evs.forEach(function (e) {
                    var c = eventCard(e, big);
                    g.append(c); cards.push(c);
                    if (!firstUpcoming && (upcoming === true || (upcoming === 'auto' && e.state !== 'post'))) firstUpcoming = c;
                });
                listScroll.append(g);
            }
            section('★ Сегодня играют ваши команды', main, true, true);
            section('Идут сейчас', ongoing, false, true);
            SC.groupByDay(rest).forEach(function (g) { section(dayLabel(g.ts), g.events, false, g.ts >= today ? 'auto' : false); });
            // без запомненной позиции начинаем с главного, затем с ближайшего незавершённого события, а не с вчерашних результатов
            var pick0 = keepIdx !== undefined && cards[keepIdx] ? cards[keepIdx] : (firstUpcoming || cards[0]);
            lastCard = pick0 ? pick0[0] : null;
        }

        function focusIdx() { var all = listScroll.render().find('.sprt-card'); return all.index(all.filter('.focus')); }

        // поиск матчей в телепрограмме плейлиста: один раз на набор событий, карточки обновляются на месте
        function scanBroadcast() {
            var I = window.FusionIptv;
            if (!I || !I.configured()) return;
            var evs = events.filter(function (e) { return !e.tour; });
            var key = evs.map(function (e) { return e.id; }).join('|');
            if (key === scanKey) return;
            I.ready().then(function () {
                var r = SC.findBroadcasts(evs, I.channels(), I.programs, now());
                bc = r.byEvent; sportCh = r.sport; scanKey = key;
                evs.forEach(function (e) { if (cardIndex[e.id]) applyBadge(e, cardIndex[e.id]); });
            }, function () { });
        }

        // «Где смотреть»: передачи с этим матчем в плейлисте, а если точной передачи нет — спортивные каналы
        function whereMenu(ev) {
            var I = window.FusionIptv;
            var back = function () { toList(); };
            if (!I || !I.configured()) { Lampa.Noty.show('Добавьте плейлист в Настройки → FusionTV'); return back(); }
            Lampa.Noty.show('Ищу в плейлисте...');
            I.ready().then(function () {
                var r = SC.findBroadcasts([ev], I.channels(), I.programs, now()), m = r.byEvent[ev.id] || [], items, title;
                if (m.length) {
                    title = 'Где смотреть: ' + ev.name;
                    items = m.map(function (x) { return { title: esc(x.ch.name + ' · ' + hm(x.prog[0]) + ' ' + (x.prog[2] || '')), ch: x.ch, prog: x.prog }; });
                } else {
                    title = 'Точной передачи в программе нет. Спортивные каналы';
                    var t = ev.start;
                    items = r.sport.slice(0, 15).map(function (c) {
                        var cur = I.programs(c).filter(function (p) { return p[0] <= t && t < p[1]; })[0];
                        return { title: esc(c.name + (cur ? ' · ' + cur[2] : '')), ch: c, prog: ev.state === 'post' ? cur : null };
                    });
                }
                if (!items.length) { Lampa.Noty.show('В плейлисте нет подходящих каналов'); return back(); }
                Lampa.Select.show({ title: esc(title), items: items, onBack: back, onSelect: function (a) { back(); I.watch(a.ch, a.prog); } });
            }, function (e) { Lampa.Noty.show(esc('Плейлист: ' + (e && e.message || 'не загрузился'))); back(); });
        }

        function eventMenu(ev) {
            var items = [{ title: '▶ Где смотреть', act: 'where' }], lg = SC.leagueInfo(ev.lg);
            if (!ev.tour && lg && lg.teams) {
                [ev.home, ev.away].forEach(function (t) {
                    if (!t.id) return;
                    var on = SC.isFav({ lg: ev.lg, home: t, away: null }, cfg.teams);
                    items.push({ title: esc((on ? 'Убрать из любимых: ' : '★ В любимые: ') + t.name), act: 'fav', t: t });
                });
            }
            items.push({ title: 'Подробности', act: 'info' });
            var idx = focusIdx();
            Lampa.Select.show({
                title: esc(ev.name), items: items, onBack: function () { toList(); },
                onSelect: function (a) {
                    if (a.act === 'where') return whereMenu(ev);
                    if (a.act === 'info') {
                        Lampa.Noty.show(esc(ev.name + ' · ' + dayLabel(ev.start) + ' ' + hm(ev.start) + (ev.venue ? ' · ' + ev.venue : '') + (ev.tv.length ? ' · ' + ev.tv.join(', ') : '')));
                        return toList();
                    }
                    var t = a.t, k = cfg.teams.filter(function (x) { return !(x.lg === ev.lg && x.id === t.id); });
                    if (k.length === cfg.teams.length) k.push({ lg: ev.lg, id: t.id, name: t.name, logo: t.logo });
                    cfg.teams = k; saveCfg(cfg); cfg = getCfg();
                    buildMenu(); renderFeed(idx < 0 ? undefined : idx); finishRender();
                    toList();
                }
            });
        }

        // перерисовка списка: новые элементы попадают в набор навигации Лампы
        function finishRender() {
            var sr = listScroll.render();
            Lampa.Controller.collectionSet(sr);
            if (Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'sport_list') Lampa.Controller.collectionFocus(lastCard || false, sr);
        }

        function show(v, focusList) {
            view = v; markCat(); clearFoot();
            if (v === 'tables') { renderTables(); if (focusList) toList(); return; }
            renderFeed();
            finishRender();
            scanBroadcast();
            if (focusList) toList();
        }

        // ---------- таблицы ----------
        var tblLg = null, tblSeq = 0;
        function tableLeagues() { return cfg.leagues.filter(function (l) { return SC.hasTable(l); }); }
        function ordinalName(r) { return r.pos + '-е место'; }

        // atChip: после выбора лиги или правки любимых остаёмся у вкладок, а при входе в раздел — вверху экрана
        var tblAtChip = false;
        function renderTables(atChip) {
            tblAtChip = !!atChip;
            var seq = ++tblSeq, lgs = tableLeagues();
            head('Таблицы', '');
            listScroll.clear(); listScroll.reset(); lastCard = null;
            if (!lgs.length) { empty('У выбранных лиг нет турнирных таблиц'); finishRender(); return; }
            if (!tblLg || lgs.indexOf(tblLg) < 0) {
                var favLg = cfg.teams.filter(function (t) { return lgs.indexOf(t.lg) >= 0; })[0];
                tblLg = favLg ? favLg.lg : lgs[0];
            }
            var favLgs = [];
            cfg.teams.forEach(function (t) { if (lgs.indexOf(t.lg) >= 0 && favLgs.indexOf(t.lg) < 0) favLgs.push(t.lg); });
            var need = favLgs.slice(); if (need.indexOf(tblLg) < 0) need.push(tblLg);
            listScroll.append($('<div class="sprt-empty"></div>').text('Загрузка таблиц...'));
            finishRender();
            var tables = {};
            // сначала выбранная лига, остальные следом: источники с лимитом запросов (TheSportsDB) не должны задерживать показ
            // таблицы TheSportsDB (лимит запросов) идут по одной, остальные источники — параллельно
            var tsdbChain = Promise.resolve();
            Promise.all(need.map(function (id) {
                var run = function () { return SC.loadTable(DEPS, id).then(function (t) { tables[id] = t; }, function () { tables[id] = undefined; }); };
                if (SC.leagueInfo(id).src !== 't') return run();
                return (tsdbChain = tsdbChain.then(run));
            })).then(function () {
                if (seq !== tblSeq || view !== 'tables') return;
                drawTables(lgs, favLgs, tables);
            });
        }

        function drawTables(lgs, favLgs, tables) {
            listScroll.clear(); listScroll.reset(); lastCard = null;
            head('Таблицы', SC.leagueInfo(tblLg).name);
            var firstFocus = null, firstMine = null;
            // выбор лиги
            var chips = $('<div class="sprt-chips"></div>');
            lgs.forEach(function (id) {
                var c = $('<div class="sprt-chip selector"></div>').text(SC.leagueInfo(id).name).toggleClass('on', id === tblLg);
                c.on('hover:focus', function () { lastCard = c[0]; listScroll.update(c); }).on('hover:enter', function () { tblLg = id; renderTables(true); });
                if (id === tblLg) firstFocus = c;
                chips.append(c);
            });

            // мои команды во всех таблицах
            var mine = [];
            cfg.teams.forEach(function (t) {
                var tb = tables[t.lg]; if (!tb) return;
                SC.favInTable(tb, [t], t.lg).forEach(function (r) { mine.push({ lg: t.lg, row: r, cols: tb.cols }); });
            });
            if (mine.length) {
                listScroll.append($('<div class="sprt-day"></div>').text('★ Мои команды в таблицах'));
                var cards = $('<div class="sprt-cards"></div>');
                mine.forEach(function (m) {
                    var el = $('<div class="sprt-card fav selector"><div class="sprt-card__top"><span class="sprt-card__lg"></span><span></span></div><div class="sprt-card__body"></div><div class="sprt-card__foot"></div></div>');
                    el.find('.sprt-card__lg').text(SC.leagueInfo(m.lg).name + (m.row.group ? ' · ' + m.row.group : ''));
                    var row = $('<div class="sprt-tm"></div>');
                    if (m.row.logo) row.append($('<img loading="lazy">').attr('src', m.row.logo).on('error', function () { $(this).remove(); }));
                    row.append($('<div class="sprt-tm__n"></div>').text(m.row.name)).append($('<div class="sprt-mine__pos"></div>').text(ordinalName(m.row)));
                    el.find('.sprt-card__body').append(row);
                    el.find('.sprt-card__foot').text(m.cols.map(function (c, i) { return c + ' ' + m.row.v[i]; }).join(' · '));
                    el.on('hover:focus', function () { lastCard = el[0]; listScroll.update(el); }).on('hover:enter', function () { tblLg = m.lg; renderTables(true); });
                    if (!firstMine) firstMine = el;
                    cards.append(el);
                });
                listScroll.append(cards);
            }

            // вкладки лиг и полная таблица выбранной лиги — под блоком «мои команды»
            listScroll.append($('<div class="sprt-day"></div>').text('Таблицы лиг'));
            listScroll.append(chips);
            var tb = tables[tblLg];
            if (!tb) {
                listScroll.append($('<div class="sprt-empty"></div>').text(tb === undefined ? 'Не удалось загрузить таблицу' : 'У этой лиги нет таблицы или сезон ещё не начался'));
            } else {
                var favIds = {};
                cfg.teams.forEach(function (t) { if (t.lg === tblLg) favIds[t.id] = 1; });
                tb.groups.forEach(function (g) {
                    if (g.name) listScroll.append($('<div class="sprt-day"></div>').text(g.name));
                    var hd = $('<div class="sprt-tr hd"><span class="sprt-tr__p">#</span><span class="sprt-tr__n"></span></div>');
                    tb.cols.forEach(function (c) { hd.append($('<span class="sprt-tr__c"></span>').text(c)); });
                    var box = $('<div></div>').append(hd);
                    g.rows.forEach(function (r) {
                        var on = !!favIds[r.id];
                        var el = $('<div class="sprt-tr selector"><span class="sprt-tr__p"></span><span class="sprt-tr__n"><span></span></span></div>').toggleClass('fav', on);
                        el.find('.sprt-tr__p').text(r.pos);
                        if (r.logo) el.find('.sprt-tr__n').prepend($('<img loading="lazy">').attr('src', r.logo).on('error', function () { $(this).remove(); }));
                        el.find('.sprt-tr__n span').text((on ? '★ ' : '') + r.name);
                        r.v.forEach(function (v) { el.append($('<span class="sprt-tr__c"></span>').text(v)); });
                        el.on('hover:focus', function () { lastCard = el[0]; listScroll.update(el); }).on('hover:enter hover:long', function () { rowMenu(r); });
                        box.append(el);
                    });
                    listScroll.append(box);
                });
            }
            // фокус: при входе — первая карточка «мои команды» (экран остаётся вверху), иначе вкладка выбранной лиги
            var f = tblAtChip ? firstFocus : (firstMine || firstFocus);
            lastCard = f ? f[0] : null;
            finishRender();
        }

        function rowMenu(r) {
            var lg = SC.leagueInfo(tblLg);
            if (!lg || !lg.teams) return;
            var on = cfg.teams.some(function (t) { return t.lg === tblLg && t.id === r.id; });
            Lampa.Select.show({
                title: esc(r.name), onBack: function () { toList(); },
                items: [{ title: on ? 'Убрать из любимых' : '★ В любимые' }],
                onSelect: function () {
                    var k = cfg.teams.filter(function (t) { return !(t.lg === tblLg && t.id === r.id); });
                    if (k.length === cfg.teams.length) k.push({ lg: tblLg, id: r.id, name: r.name, logo: r.logo });
                    cfg.teams = k; saveCfg(cfg); cfg = getCfg();
                    buildMenu(); renderTables(true); toList();
                }
            });
        }

        // ---------- загрузка ----------
        function load(force, quiet) {
            var ids = cfg.leagues.slice();
            if (!ids.length) { events = []; buildMenu(); return startSetup(true); }
            var seq = ++loadSeq;
            loading = true;
            if (!quiet && view !== 'setup' && view !== 'tables') { renderFeed(); finishRender(); }
            // ESPN и КХЛ показываем сразу (partial), медленная очередь TheSportsDB дополнит ленту позже
            function apply(r, partial) {
                if (seq !== loadSeq) return;
                var s = r.events.map(function (e) { return e.id + e.state + e.status + (e.home ? e.home.score + ':' + e.away.score : ''); }).join('|') + '#' + r.failed;
                var changed = s !== sig;
                sig = s; events = r.events; failed = r.failed; total = r.total; updated = now(); loading = !!partial;
                if (view === 'tables') { buildMenu(); return; }
                if (view === 'setup') return;
                if (quiet && !changed) { scanBroadcast(); return; }
                var idx = quiet ? focusIdx() : -1;
                buildMenu(); renderFeed(idx >= 0 ? idx : undefined); finishRender();
                scanBroadcast();
            }
            // при фоновом обновлении с готовой лентой частичный результат не показываем: без матчей TheSportsDB лента мигала бы
            var usePartial = !quiet || !events.length;
            return SC.loadLeagues(DEPS, ids, { force: !!force, partial: usePartial ? function (r) { apply(r, true); } : undefined }).then(function (r) { apply(r, false); }).catch(function (e) { loading = false; if (seq === loadSeq && !quiet && view !== 'setup' && view !== 'tables') empty('Не удалось загрузить: ' + (e && e.message || e)); });
        }

        // ---------- мастер настройки: вид спорта → лига → любимая команда ----------
        function effectiveLeagues() { return dr.leagues.filter(function (l) { return dr.sports.indexOf(SC.leagueInfo(l).sport) >= 0; }); }
        function computeSteps() {
            var st = [{ t: 'sports' }];
            if (dr.sports.some(function (id) { return SC.sportInfo(id).leagues.length > 1; })) st.push({ t: 'leagues' });
            effectiveLeagues().forEach(function (l) { if (SC.leagueInfo(l).teams) st.push({ t: 'teams', lg: l }); });
            return st;
        }
        function startSetup(first) {
            cfg = getCfg(); dr = clone(cfg); si = 0; steps = computeSteps(); view = 'setup'; markCat();
            renderStep(first);
        }
        function tile(label, on, onToggle, logo) {
            var el = $('<div class="sprt-tile selector"></div>').toggleClass('on', on);
            if (logo) el.append($('<img loading="lazy">').attr('src', logo).on('error', function () { $(this).remove(); }));
            el.append($('<span></span>').text(label));
            el.on('hover:focus', function () { lastCard = el[0]; listScroll.update(el); }).on('hover:enter', function () { el.toggleClass('on', onToggle()); });
            return el;
        }
        function toggleIn(arr, v) { var i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); return i < 0; }

        function renderStep(first) {
            var seq = ++setupSeq, step = steps[si];
            listScroll.clear(); listScroll.reset(); lastCard = null; inFoot = false; lastFoot = null;
            var title = 'Шаг ' + (si + 1) + ' из ' + steps.length + ': ';
            var body = $('<div></div>');
            listScroll.append(body);

            function bar() {
                var b = $('<div class="sprt-bar"></div>');
                var last = si === steps.length - 1;
                if (si || !first) {
                    var back = $('<div class="sprt-btn selector"></div>').text(si ? '‹ Назад' : 'Отмена');
                    back.on('hover:focus', function () { lastFoot = back[0]; inFoot = true; }).on('hover:enter', function () { if (si) { si--; steps = computeSteps(); renderStep(first); } else cancel(); });
                    b.append(back);
                }
                var next = $('<div class="sprt-btn selector"></div>').text(last ? 'Готово' : 'Далее ›');
                next.on('hover:focus', function () { lastFoot = next[0]; inFoot = true; }).on('hover:enter', function () { advance(first); });
                b.append(next);
                return b;
            }
            // кнопки Назад/Далее закреплены внизу вне прокрутки — на телефонах всегда доступны без прокрутки длинного списка команд
            function ready() { finishList(first); }
            foot.empty().append(bar()).show();

            if (step.t === 'sports') {
                head(title + 'виды спорта', 'Отметьте, за чем следите (OK — выбрать)');
                var g = $('<div class="sprt-grid"></div>');
                SC.SPORTS.forEach(function (s) {
                    g.append(tile(s.name, dr.sports.indexOf(s.id) >= 0, function () {
                        var on = toggleIn(dr.sports, s.id);
                        // лиги вида спорта сбрасываем; при включении сразу выбираем первую в списке как подсказку
                        dr.leagues = dr.leagues.filter(function (id) { return SC.leagueInfo(id).sport !== s.id; });
                        if (on) dr.leagues.push(s.leagues[0].id);
                        steps = computeSteps();
                        return on;
                    }));
                });
                body.append(g); ready();
            } else if (step.t === 'leagues') {
                head(title + 'лиги', 'Чемпионаты разных стран, включая Россию и страны СНГ');
                dr.sports.forEach(function (sid) {
                    var s = SC.sportInfo(sid);
                    if (s.leagues.length < 2) return;
                    body.append($('<div class="sprt-sub"></div>').text(s.name));
                    var g = $('<div class="sprt-grid"></div>');
                    s.leagues.forEach(function (l) { g.append(tile(l.name, dr.leagues.indexOf(l.id) >= 0, function () { var on = toggleIn(dr.leagues, l.id); steps = computeSteps(); return on; })); });
                    body.append(g);
                });
                ready();
            } else {
                var lg = SC.leagueInfo(step.lg);
                head(title + 'любимые команды', lg.name + ' — по желанию, можно пропустить');
                body.append($('<div class="sprt-empty"></div>').text('Загрузка команд...'));
                SC.loadTeams(DEPS, step.lg).then(function (list) { return list; }, function () { return null; }).then(function (list) {
                    if (seq !== setupSeq) return;
                    body.empty();
                    if (!list || !list.length) body.append($('<div class="sprt-empty"></div>').text(list ? 'Список команд пуст' : 'Не удалось загрузить команды. Можно продолжить без них'));
                    else {
                        var g = $('<div class="sprt-grid"></div>'), cur = null;
                        list.forEach(function (t) {
                            // у F1 в одном списке команды и пилоты: у каждой группы свой заголовок
                            if (t.group && t.group !== cur) { cur = t.group; if (g.children().length) body.append(g); body.append($('<div class="sprt-sub"></div>').text(cur)); g = $('<div class="sprt-grid"></div>'); }
                            g.append(tile(t.name, dr.teams.some(function (x) { return x.lg === step.lg && x.id === t.id; }), function () {
                                var k = dr.teams.filter(function (x) { return !(x.lg === step.lg && x.id === t.id); });
                                if (k.length === dr.teams.length) k.push({ lg: step.lg, id: t.id, name: t.name, logo: t.logo });
                                var on = k.length > dr.teams.length; dr.teams = k; return on;
                            }, t.logo));
                        });
                        body.append(g);
                    }
                    ready();
                });
            }
        }

        function finishList(first) {
            if (first || zone === 'sport_list') toList();
            else if (listScroll.render().find('.selector').length) Lampa.Controller.collectionSet(listScroll.render());
        }
        function advance(first) {
            var step = steps[si];
            if (step.t === 'sports' && !dr.sports.length) return Lampa.Noty.show('Выберите хотя бы один вид спорта');
            if (step.t === 'leagues') {
                var bad = dr.sports.filter(function (sid) { return !dr.leagues.some(function (l) { return SC.leagueInfo(l).sport === sid; }); });
                if (bad.length) return Lampa.Noty.show(esc('Выберите лигу: ' + SC.sportInfo(bad[0]).name));
            }
            steps = computeSteps();
            if (si < steps.length - 1) { si++; return renderStep(first); }
            saveCfg(dr); cfg = getCfg(); dr = null; view = 'feed'; sig = ''; clearFoot();
            Lampa.Noty.show('Спорт-центр настроен');
            buildMenu(); load(false); lastMenu = menuEls.feed && menuEls.feed[0]; toMenu();
        }
        function cancel() { dr = null; view = 'feed'; clearFoot(); buildMenu(); renderFeed(); finishRender(); toMenu(); }

        // ---------- жизненный цикл ----------
        this.create = function () {
            if (window.FusionIptv && window.FusionIptv.stat) window.FusionIptv.stat('used');
            return html;
        };
        this.render = function () { return html; };

        this.start = function () {
            if (Lampa.Activity.active() && Lampa.Activity.active().activity !== this.activity) return;
            fit();
            // вкладки сверху: влево/вправо по вкладкам (с первой — боковое меню Лампы), вниз — в содержимое
            Lampa.Controller.add('sport_menu', {
                toggle: function () { zone = 'sport_menu'; Lampa.Controller.collectionSet(menuScroll.render()); Lampa.Controller.collectionFocus(lastMenu || false, menuScroll.render()); },
                up: function () { Lampa.Controller.toggle('head'); },
                down: function () { if (box.find('.selector').length) toList(); },
                right: function () { if (Navigator.canmove('right')) Navigator.move('right'); },
                left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('menu'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.add('sport_list', {
                toggle: function () {
                    zone = 'sport_list';
                    var hasScroll = listScroll.render().find('.selector').length > 0;
                    var hasFoot = foot.find('.selector').length > 0;
                    if (hasFoot && (!hasScroll || inFoot)) focusFoot();
                    else focusScroll();
                },
                up: function () {
                    if (inFoot) {
                        if (listScroll.render().find('.selector').length) focusScroll(lastCard || listScroll.render().find('.selector').last()[0]);
                        else toMenu();
                    } else if (Navigator.canmove('up')) Navigator.move('up');
                    else toMenu();
                },
                down: function () {
                    if (Navigator.canmove('down')) Navigator.move('down');
                    else if (!inFoot && foot.find('.selector').length) focusFoot();
                },
                right: function () { if (Navigator.canmove('right')) Navigator.move('right'); },
                left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('menu'); },
                back: function () { toMenu(); }
            });
            // боковое меню Лампы и закрытые окна возвращают управление в 'content'
            Lampa.Controller.add('content', {
                toggle: function () { zone === 'sport_list' && box.find('.selector').length ? toList() : toMenu(); },
                left: function () { Lampa.Controller.toggle('menu'); },
                back: function () { Lampa.Activity.backward(); }
            });
            if (!inited) {
                inited = true;
                buildMenu();
                if (!cfg.leagues.length) { this.activity.loader(false); startSetup(true); }
                else { this.activity.loader(true); load(false).then(function () { self.activity.loader(false); }, function () { self.activity.loader(false); }); toMenu(); }
            } else Lampa.Controller.toggle(zone);
            // живые счёт и статус обновляем раз в минуту, пока экран открыт
            clearInterval(timer);
            timer = setInterval(function () { if (view !== 'setup' && view !== 'tables' && cfg.leagues.length && !Lampa.Player.opened()) load(false, true); }, 60000);
        };

        this.pause = function () { clearInterval(timer); };
        this.stop = function () { clearInterval(timer); };
        this.destroy = function () { clearInterval(timer); clearTimeout(fitTimer); fitTimers.forEach(clearTimeout); loadSeq++; setupSeq++; $(window).off('resize orientationchange', scheduleFit); if (window.visualViewport && window.visualViewport.removeEventListener) window.visualViewport.removeEventListener('resize', scheduleFit); menuScroll.destroy(); listScroll.destroy(); html.remove(); };
    }

    var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5l3.8 2.8-1.4 4.4H9.6l-1.4-4.4z"/><path d="M12 3v4.5M15.8 10.3L20 9M14.4 14.7l2.6 3.5M9.6 14.7l-2.6 3.5M8.2 10.3L4 9"/></svg>';

    function openSport() {
        Lampa.Activity.push({ url: '', title: NAME, component: 'fusion_sport', page: 1 });
    }

    // «Где смотреть» для запуска матча с главной страницы Lampa
    function whereFromHome(ev) {
        var I = window.FusionIptv;
        var prev = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        var back = function () { if (prev) Lampa.Controller.toggle(prev); };
        if (!I || !I.configured()) { Lampa.Noty.show('Добавьте плейлист в Настройки → FusionTV'); return back(); }
        Lampa.Noty.show('Ищу в плейлисте...');
        I.ready().then(function () {
            var r = SC.findBroadcasts([ev], I.channels(), I.programs, now()), m = r.byEvent[ev.id] || [], items, title;
            if (m.length) {
                title = 'Где смотреть: ' + ev.name;
                items = m.map(function (x) { return { title: esc(x.ch.name + ' · ' + hm(x.prog[0]) + ' ' + (x.prog[2] || '')), ch: x.ch, prog: x.prog }; });
            } else {
                title = 'Точной передачи в программе нет. Спортивные каналы';
                var t = ev.start;
                items = r.sport.slice(0, 15).map(function (c) {
                    var cur = I.programs(c).filter(function (p) { return p[0] <= t && t < p[1]; })[0];
                    return { title: esc(c.name + (cur ? ' · ' + cur[2] : '')), ch: c, prog: ev.state === 'post' ? cur : null };
                });
            }
            if (!items.length) { Lampa.Noty.show('В плейлисте нет подходящих каналов'); return back(); }
            Lampa.Select.show({ title: esc(title), items: items, onBack: back, onSelect: function (a) { back(); I.watch(a.ch, a.prog); } });
        }, function (e) { Lampa.Noty.show(esc('Плейлист: ' + (e && e.message || 'не загрузился'))); back(); });
    }

    // Мост для главной страницы Lampa: сегодняшние матчи любимых команд из Спорт-центра
    window.FusionSport = {
        hasFavTeams: function () { return getCfg().teams.length > 0; },
        todayFavEvents: function () {
            var cfg = getCfg();
            if (!cfg.teams.length) return Promise.resolve([]);
            var lgIds = [];
            cfg.teams.forEach(function (t) { if (t && t.lg && lgIds.indexOf(t.lg) < 0) lgIds.push(t.lg); });
            if (!lgIds.length) return Promise.resolve([]);
            var today = SC.dayStart(now());
            // back: 1 и fwd: 1 нужны из-за разницы часовых поясов (например, матчи НХЛ/НБА в 03:00–06:00 МСК лежат в вчерашней дате ESPN)
            return SC.loadLeagues(DEPS, lgIds, { back: 1, fwd: 1 }).then(function (r) {
                var list = (r && r.events || []).filter(function (e) {
                    return e && SC.isFav(e, cfg.teams) && (SC.dayStart(e.start) === today || e.state === 'in');
                });
                list.sort(function (a, b) {
                    return (b.state === 'in') - (a.state === 'in') || (a.state === 'post') - (b.state === 'post') || a.start - b.start;
                });
                return list;
            });
        },
        isFavTeam: function (lg, team) { return SC.isFav({ lg: lg, home: team, away: null }, getCfg().teams); },
        leagueName: function (lg) { var info = SC.leagueInfo(lg); return info ? info.name : ''; },
        whereMenu: whereFromHome,
        openSport: openSport
    };

    function add() {
        $('head').append('<style>' + CSS + '</style>');
        Lampa.Component.add('fusion_sport', Comp);
        var item = $('<li class="menu__item selector"><div class="menu__ico">' + ICON + '</div><div class="menu__text">' + NAME + '</div></li>');
        item.on('hover:enter', openSport);
        $('.menu .menu__list').eq(0).append(item);
    }

    if (window.appready) add();
    else Lampa.Listener.follow('app', function (e) { if (e.type == 'ready') add(); });
})();
