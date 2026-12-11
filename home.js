// Строки каналов FusionTV на главной странице Lampa (строго ES5).
(function () {
    if (window.iptv_home_ready) return;

    var CSS = '.iptvh-card{width:18em;flex-shrink:0;margin-right:1.2em;padding:.85em 1em;border-radius:.65em;background:rgba(255,255,255,.08);box-sizing:border-box;transition:transform .15s,background .15s,box-shadow .15s;position:relative}' +
        '.iptvh-card.focus{background:rgba(255,255,255,.18);box-shadow:0 0 0 .18em #fff;transform:scale(1.03)}' +
        '.iptvh-card__head{display:flex;align-items:center;gap:.75em}' +
        '.iptvh-card__logo{width:3.4em;height:2.6em;flex-shrink:0;border-radius:.4em;background:rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;overflow:hidden}' +
        '.iptvh-card__logo img{max-width:90%;max-height:90%;object-fit:contain;display:block}' +
        '.iptvh-card__mono{font-weight:700;font-size:1.05em;letter-spacing:.04em;opacity:.85}' +
        '.iptvh-card__name{flex:1;min-width:0;font-size:1.05em;font-weight:600;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}' +
        '.iptvh-card__epg{margin-top:.65em}' +
        '.iptvh-card__prog{font-size:.85em;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.iptvh-card__bar{margin-top:.35em;height:.24em;border-radius:.2em;background:rgba(255,255,255,.18);overflow:hidden}' +
        '.iptvh-card__fill{height:100%;background:#fff;border-radius:.2em}';

    var inited = false;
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
                var head = $('<div class="iptvh-card__head"></div>');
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
                var nameEl = $('<div class="iptvh-card__name"></div>').text((ch && ch.name) || '');
                head.append(logoBox).append(nameEl);
                el.append(head);

                var progs = api && api.programs && ch ? api.programs(ch) : [];
                var cur = epgNow(progs);
                if (cur) {
                    var epgEl = $('<div class="iptvh-card__epg"></div>');
                    var progEl = $('<div class="iptvh-card__prog"></div>').text(cur.title);
                    var barEl = $('<div class="iptvh-card__bar"></div>');
                    var fillEl = $('<div class="iptvh-card__fill"></div>').css('width', cur.percent + '%');
                    barEl.append(fillEl);
                    epgEl.append(progEl).append(barEl);
                    el.append(epgEl);
                }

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
                    var items = list.map(function (ch) {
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
                                view: 12,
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
        var cfg = api && api.homeConfig ? api.homeConfig() : { enabled: true, source: 'both', position: 'top' };
        var bottom = cfg.position === 'bottom';
        if (favRow) favRow.index = bottom ? 98 : 0;
        if (recentRow) recentRow.index = bottom ? 99 : 1;
    }

    function init() {
        if (inited || window.iptv_home_ready) return;
        if (!window.Lampa || !Lampa.ContentRows || typeof Lampa.ContentRows.add !== 'function') return;
        inited = true;
        window.iptv_home_ready = true;

        if (typeof $ === 'function') {
            $('head').append('<style id="iptvh-css">' + CSS + '</style>');
        }

        favRow = {
            name: 'fusion_tv_fav',
            title: 'FusionTV — Избранное',
            index: 0,
            screen: ['main'],
            call: makeCall('fav', 'FusionTV — Избранное')
        };
        recentRow = {
            name: 'fusion_tv_recent',
            title: 'FusionTV — Недавние',
            index: 1,
            screen: ['main'],
            call: makeCall('recent', 'FusionTV — Недавние')
        };

        syncRows();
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
