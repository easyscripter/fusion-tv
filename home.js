// Строки каналов FusionTV на главной странице Lampa (строго ES5).
(function () {
    if (window.iptv_home_ready) return;

    var CSS = '.iptvh-card{width:21em;flex-shrink:0;margin-right:1.5em;position:relative;box-sizing:border-box}' +
        '.iptvh-card:last-child{margin-right:0}' +
        '.iptvh-card__view{position:relative;width:100%;padding-bottom:56.25%;border-radius:1em;background:rgba(255,255,255,.08);overflow:hidden;transition:transform .15s,background .15s,box-shadow .15s}' +
        '.iptvh-card.focus .iptvh-card__view{background:rgba(255,255,255,.15);box-shadow:0 0 0 .25em #fff;transform:scale(1.02)}' +
        '.iptvh-card__logo{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;padding:1em;box-sizing:border-box}' +
        '.iptvh-card__logo img{width:100%;height:100%;object-fit:contain;display:block}' +
        '.iptvh-card__mono{font-weight:700;font-size:2.4em;letter-spacing:.06em;opacity:.85}' +
        '.iptvh-card__bar{position:absolute;left:0;right:0;bottom:0;height:.28em;background:rgba(0,0,0,.45);overflow:hidden}' +
        '.iptvh-card__fill{height:100%;background:#fff}' +
        '.iptvh-card__meta{margin-top:.7em}' +
        '.iptvh-card__name{font-size:1.15em;font-weight:600;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.iptvh-card__prog{margin-top:.22em;font-size:.92em;opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.iptvh-sport .iptvh-card__view{background:linear-gradient(135deg,rgba(251,191,36,.18),rgba(255,255,255,.08))}' +
        '.iptvh-sport__in{position:absolute;top:0;left:0;right:0;bottom:0;padding:.85em 1em;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between}' +
        '.iptvh-sport__top{display:flex;justify-content:space-between;align-items:center;gap:.5em;font-size:.82em}' +
        '.iptvh-sport__lg{opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.iptvh-sport__live{color:#ef4444;font-weight:700;white-space:nowrap;flex-shrink:0}' +
        '.iptvh-sport__st{opacity:.82;font-weight:600;white-space:nowrap;flex-shrink:0}' +
        '.iptvh-sport__body{display:flex;flex-direction:column;gap:.45em;margin:auto 0}' +
        '.iptvh-sport__tm{display:flex;align-items:center;gap:.55em}' +
        '.iptvh-sport__tm img{width:1.65em;height:1.65em;object-fit:contain;flex-shrink:0;display:block}' +
        '.iptvh-sport__tn{flex:1;min-width:0;font-size:1em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.iptvh-sport__sc{font-size:1.15em;font-weight:700;flex-shrink:0;margin-left:.3em}' +
        '.iptvh-sport__tour{font-size:1.05em;font-weight:600;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}';

    var inited = false;
    var MAX_HOME = 40;
    var sportRow = null;
    var favRow = null;
    var recentRow = null;

    function monogram(name) {
        var s = String(name || '').replace(/^\s+|\s+$/g, '');
        if (!s) return 'TV';
        var parts = s.split(/\s+/);
        if (parts.length >= 2) return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
        return s.slice(0, 2).toUpperCase();
    }

    function epgNow(programs, nowSec) {
        if (!Array.isArray(programs) || !programs.length) return null;
        var t = typeof nowSec === 'number' ? nowSec : Math.floor(Date.now() / 1000);
        for (var i = 0; i < programs.length; i++) {
            var p = programs[i];
            if (p && p[0] <= t && t < p[1]) {
                var dur = p[1] - p[0];
                var pct = dur > 0 ? Math.round(((t - p[0]) / dur) * 100) : 0;
                if (pct < 0) pct = 0;
                if (pct > 100) pct = 100;
                return {
                    start: p[0],
                    end: p[1],
                    title: String(p[2] || ''),
                    desc: String(p[3] || ''),
                    percent: pct
                };
            }
        }
        return null;
    }

    function buildCard(ch, list) {
        var el = null;
        var card = {
            create: function () {
                if (el) return;
                var api = window.FusionIptv;
                el = $('<div class="iptvh-card selector"></div>');
                var view = $('<div class="iptvh-card__view"></div>');
                var logoBox = $('<div class="iptvh-card__logo"></div>');
                var showMono = function () {
                    logoBox.empty().append($('<div class="iptvh-card__mono"></div>').text(monogram(ch.name)));
                };
                if (ch && ch.logo) {
                    var img = $('<img loading="lazy">').attr('src', ch.logo).on('error', function () {
                        img.remove();
                        showMono();
                    });
                    logoBox.append(img);
                } else {
                    showMono();
                }
                view.append(logoBox);

                var progs = api && api.programs && ch ? api.programs(ch) : [];
                var cur = epgNow(progs);
                if (cur) {
                    var barEl = $('<div class="iptvh-card__bar"></div>');
                    var fillEl = $('<div class="iptvh-card__fill"></div>').css('width', cur.percent + '%');
                    barEl.append(fillEl);
                    view.append(barEl);
                }
                el.append(view);

                var meta = $('<div class="iptvh-card__meta"></div>');
                var nameEl = $('<div class="iptvh-card__name"></div>').text((ch && ch.name) || '');
                meta.append(nameEl);
                if (cur) {
                    var progEl = $('<div class="iptvh-card__prog"></div>').text(cur.title);
                    meta.append(progEl);
                }
                el.append(meta);

                el.on('hover:focus', function () {
                    if (typeof card.onFocus === 'function') card.onFocus(el[0], ch);
                });
                el.on('hover:enter', function () {
                    var curApi = window.FusionIptv;
                    if (curApi && curApi.play) curApi.play(ch, list);
                });
                el.on('hover:long', function () {
                    var curApi = window.FusionIptv;
                    if (curApi && curApi.cardMenu) curApi.cardMenu(ch, list);
                });
            },
            render: function (js) {
                if (!el) card.create();
                return js ? el[0] : el;
            },
            use: function () { return card; },
            visible: function () { },
            destroy: function () {
                if (el) {
                    el.remove();
                    el = null;
                }
            }
        };
        return card;
    }

    function two(n) { return (n < 10 ? '0' : '') + n; }
    function hm(t) { var d = new Date(t * 1000); return two(d.getHours()) + ':' + two(d.getMinutes()); }
    function dm(t) { var d = new Date(t * 1000); return two(d.getDate()) + '.' + two(d.getMonth() + 1); }

    function buildSportCard(ev) {
        var el = null;
        var card = {
            create: function () {
                if (el) return;
                var sportApi = window.FusionSport;
                el = $('<div class="iptvh-card iptvh-sport selector"></div>');
                var view = $('<div class="iptvh-card__view"></div>');
                var inner = $('<div class="iptvh-sport__in"></div>');

                var top = $('<div class="iptvh-sport__top"></div>');
                var lgName = sportApi && sportApi.leagueName ? sportApi.leagueName(ev.lg) : '';
                top.append($('<div class="iptvh-sport__lg"></div>').text(lgName));
                if (ev.state === 'in') {
                    var liveText = '● LIVE' + (ev.status && !/^live$/i.test(ev.status) ? ' · ' + ev.status : '');
                    top.append($('<div class="iptvh-sport__live"></div>').text(liveText));
                } else {
                    var timeStr = ev.start ? (ev.tour && ev.end ? dm(ev.start) : hm(ev.start)) : '';
                    var stText = timeStr + (ev.status ? (timeStr ? ' · ' : '') + ev.status : '');
                    top.append($('<div class="iptvh-sport__st"></div>').text(stText));
                }
                inner.append(top);

                var body = $('<div class="iptvh-sport__body"></div>');
                if (ev.tour) {
                    body.append($('<div class="iptvh-sport__tour"></div>').text(ev.name || ''));
                } else {
                    [ev.home, ev.away].forEach(function (t) {
                        if (!t) return;
                        var row = $('<div class="iptvh-sport__tm"></div>');
                        if (t.logo) {
                            var img = $('<img loading="lazy">').attr('src', t.logo).on('error', function () { img.remove(); });
                            row.append(img);
                        }
                        var star = sportApi && sportApi.isFavTeam && sportApi.isFavTeam(ev.lg, t);
                        row.append($('<div class="iptvh-sport__tn"></div>').text((star ? '★ ' : '') + (t.name || '')));
                        var sc = ev.state === 'pre' ? '' : (t.score !== undefined && t.score !== null ? String(t.score) : '');
                        row.append($('<div class="iptvh-sport__sc"></div>').text(sc));
                        body.append(row);
                    });
                }
                inner.append(body);
                view.append(inner);
                el.append(view);

                var meta = $('<div class="iptvh-card__meta"></div>');
                meta.append($('<div class="iptvh-card__name"></div>').text(ev.name || ''));
                var sub = [];
                if (ev.tv && ev.tv.length) sub.push('📺 ' + ev.tv.join(', '));
                if (ev.venue) sub.push(ev.venue);
                if (sub.length) meta.append($('<div class="iptvh-card__prog"></div>').text(sub.join(' · ')));
                el.append(meta);

                el.on('hover:focus', function () {
                    if (typeof card.onFocus === 'function') card.onFocus(el[0], ev);
                });
                el.on('hover:enter', function () {
                    var curSport = window.FusionSport;
                    if (curSport && curSport.whereMenu) curSport.whereMenu(ev);
                });
                el.on('hover:long', function () {
                    var curSport = window.FusionSport;
                    if (!window.Lampa || !Lampa.Select || !curSport) return;
                    var prev = Lampa.Controller && Lampa.Controller.enabled && Lampa.Controller.enabled().name;
                    var back = function () { if (prev && Lampa.Controller) Lampa.Controller.toggle(prev); };
                    Lampa.Select.show({
                        title: $('<i>').text(ev.name || '').html(),
                        items: [
                            { title: '▶ Где смотреть', act: 'where' },
                            { title: 'Открыть Спорт-центр', act: 'open' }
                        ],
                        onBack: back,
                        onSelect: function (a) {
                            if (a.act === 'where' && curSport.whereMenu) { back(); curSport.whereMenu(ev); }
                            else if (a.act === 'open' && curSport.openSport) { back(); curSport.openSport(); }
                        }
                    });
                });
            },
            render: function (js) {
                if (!el) card.create();
                return js ? el[0] : el;
            },
            use: function () { return card; },
            visible: function () { },
            destroy: function () {
                if (el) {
                    el.remove();
                    el = null;
                }
            }
        };
        return card;
    }

    function makeSportCall(title) {
        return function () {
            return function (done) {
                var api = window.FusionIptv;
                var sportApi = window.FusionSport;
                var cfg = api && api.homeConfig ? api.homeConfig() : { enabled: true, source: 'both', position: 'top', sportLive: true };
                if (!cfg.enabled || cfg.sportLive === false) return done({ results: [] });
                if (!sportApi || !sportApi.hasFavTeams || !sportApi.hasFavTeams()) return done({ results: [] });
                var p;
                try {
                    p = sportApi.todayFavEvents();
                } catch (e) {
                    return done({ results: [] });
                }
                Promise.resolve(p).then(function (events) {
                    if (!events || !events.length) return done({ results: [] });
                    var items = events.slice(0, MAX_HOME).map(function (ev) {
                        return {
                            name: ev.name || '',
                            title: ev.name || '',
                            params: {
                                createInstance: function () {
                                    return buildSportCard(ev);
                                }
                            }
                        };
                    });
                    done({
                        title: title,
                        results: items,
                        params: {
                            items: {
                                view: items.length,
                                mapping: 'line'
                            }
                        },
                        onMore: function () {
                            if (sportApi.openSport) sportApi.openSport();
                        }
                    });
                }).catch(function () {
                    done({ results: [] });
                });
            };
        };
    }

    function makeCall(kind, title) {
        return function () {
            return function (done) {
                var api = window.FusionIptv;
                if (!api || !api.configured || !api.configured()) return done({ results: [] });
                var cfg = api.homeConfig ? api.homeConfig() : { enabled: true, source: 'both', position: 'top' };
                if (!cfg.enabled) return done({ results: [] });
                if (kind === 'fav' && cfg.source === 'recent') return done({ results: [] });
                if (kind === 'recent' && cfg.source === 'fav') return done({ results: [] });
                var p;
                try {
                    p = api.ready();
                } catch (e) {
                    return done({ results: [] });
                }
                Promise.resolve(p).then(function () {
                    var list = kind === 'fav' ? api.favChannels() : api.recentChannels();
                    if (!list || !list.length) return done({ results: [] });
                    var items = list.slice(0, MAX_HOME).map(function (ch) {
                        return {
                            name: ch.name,
                            title: ch.name,
                            params: {
                                createInstance: function () {
                                    return buildCard(ch, list);
                                }
                            }
                        };
                    });
                    done({
                        title: title,
                        results: items,
                        params: {
                            items: {
                                view: items.length,
                                mapping: 'line'
                            }
                        },
                        onMore: function () {
                            if (api.openPlugin) api.openPlugin();
                        }
                    });
                }).catch(function () {
                    done({ results: [] });
                });
            };
        };
    }

    function syncRows() {
        var api = window.FusionIptv;
        var cfg = api && api.homeConfig ? api.homeConfig() : { enabled: true, source: 'both', position: 'top', sportLive: true };
        var bottom = cfg.position === 'bottom';
        if (sportRow) sportRow.index = bottom ? 97 : 0;
        if (favRow) favRow.index = bottom ? 98 : 1;
        if (recentRow) recentRow.index = bottom ? 99 : 2;
    }

    function init() {
        if (inited || window.iptv_home_ready) return;
        if (!window.Lampa || !Lampa.ContentRows || typeof Lampa.ContentRows.add !== 'function') return;
        inited = true;
        window.iptv_home_ready = true;

        if (typeof $ === 'function') {
            $('head').append('<style id="iptvh-css">' + CSS + '</style>');
        }

        sportRow = {
            name: 'fusion_tv_sport_today',
            title: 'Fusion TV - Спорт-центр — Сегодня играют',
            index: 0,
            screen: ['main'],
            call: makeSportCall('Fusion TV - Спорт-центр — Сегодня играют')
        };
        favRow = {
            name: 'fusion_tv_fav',
            title: 'FusionTV — Избранное',
            index: 1,
            screen: ['main'],
            call: makeCall('fav', 'FusionTV — Избранное')
        };
        recentRow = {
            name: 'fusion_tv_recent',
            title: 'FusionTV — Недавние',
            index: 2,
            screen: ['main'],
            call: makeCall('recent', 'FusionTV — Недавние')
        };

        syncRows();
        Lampa.ContentRows.add(sportRow);
        Lampa.ContentRows.add(favRow);
        Lampa.ContentRows.add(recentRow);

        var api = window.FusionIptv;
        if (api && typeof api.onHomeChange === 'function') {
            api.onHomeChange(syncRows);
        }
    }

    window.IptvHome = {
        epgNow: epgNow,
        buildCard: buildCard,
        buildSportCard: buildSportCard,
        syncRows: syncRows,
        init: init
    };

    if (window.Lampa) {
        if (window.appready) init();
        else if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
            Lampa.Listener.follow('app', function (e) { if (e && e.type == 'ready') init(); });
        }
    }
})();
