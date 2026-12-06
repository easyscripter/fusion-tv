// Ядро спорт-центра без привязки к Лампе: каталог видов спорта и лиг, разбор событий двух источников, загрузка с кэшем.
// Работает и в браузере (window.SportCore), и в node (module.exports). Код на ES5: Лампа живёт на старых ТВ.
//
// Источники (оба без ключа и с открытым CORS):
//  - ESPN (site.api.espn.com): большинство лиг мира, счёт и статус вживую, команды с логотипами;
//  - TheSportsDB (бесплатный ключ): лиги СНГ, которых нет в ESPN. Выдаёт ближайшие и прошедшие 15 матчей лиги,
//    лимит ~30 запросов в минуту, поэтому его запросы идут по одному и с паузой;
//  - официальный бэкенд мобильного приложения КХЛ (khl.api.webcaster.pro): календарь, счёт и команды КХЛ на русском.
(function (root) {
    var ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
    var TSDB = 'https://www.thesportsdb.com/api/v1/json/123/';
    var ESPN2 = 'https://site.api.espn.com/apis/v2/sports/';
    var KHL = 'https://khl.api.webcaster.pro/api/khl_mobile/';
    var DAY = 86400;
    // выбор КХЛ из TheSportsDB (прежний источник) переезжает на официальный; команды старого источника не подходят
    var LEGACY = { 't:4920': 'k:khl' };

    // l: [идентификатор в источнике, название, источник]; 'e' — ESPN (идентификатор «вид/слаг»), 't' — TheSportsDB (числовой id лиги), 'k' — официальный API КХЛ
    var SPORTS = [
        { id: 'soccer', name: 'Футбол', teams: true, leagues: [
            ['soccer/rus.1', 'Россия · РПЛ', 'e'], ['5193', 'Россия · Кубок', 't', 'Russia_Cup'], ['4354', 'Украина · УПЛ', 't', 'Ukrainian_Premier_League'], ['4649', 'Казахстан · Премьер-лига', 't', 'Kazakhstan_Premier_League'],
            ['4622', 'Беларусь · Высшая лига', 't', 'Belarus_Vyscha_Liga'], ['4638', 'Грузия · Эровнули', 't', 'Georgian_Erovnuli_Liga'], ['4619', 'Армения · Премьер-лига', 't', 'Armenian_Premier_League'],
            ['4693', 'Азербайджан · Премьер-лига', 't', 'Azerbaijani_Premier_League'], ['4794', 'Узбекистан · Суперлига', 't', 'Uzbekistan_Super_League'],
            ['soccer/eng.1', 'Англия · АПЛ', 'e'], ['soccer/eng.2', 'Англия · Чемпионшип', 'e'], ['soccer/eng.fa', 'Англия · Кубок FA', 'e'],
            ['soccer/esp.1', 'Испания · Ла Лига', 'e'], ['soccer/esp.2', 'Испания · Сегунда', 'e'], ['soccer/esp.copa_del_rey', 'Испания · Кубок короля', 'e'],
            ['soccer/ger.1', 'Германия · Бундеслига', 'e'], ['soccer/ger.2', 'Германия · 2. Бундеслига', 'e'],
            ['soccer/ita.1', 'Италия · Серия A', 'e'], ['soccer/ita.2', 'Италия · Серия B', 'e'],
            ['soccer/fra.1', 'Франция · Лига 1', 'e'], ['soccer/fra.2', 'Франция · Лига 2', 'e'],
            ['soccer/ned.1', 'Нидерланды · Эредивизи', 'e'], ['soccer/por.1', 'Португалия · Примейра', 'e'], ['soccer/tur.1', 'Турция · Суперлига', 'e'],
            ['soccer/sco.1', 'Шотландия · Премьершип', 'e'], ['soccer/bel.1', 'Бельгия · Про-лига', 'e'], ['soccer/gre.1', 'Греция · Суперлига', 'e'],
            ['soccer/aut.1', 'Австрия · Бундеслига', 'e'], ['soccer/sui.1', 'Швейцария · Суперлига', 'e'], ['soccer/den.1', 'Дания · Суперлига', 'e'],
            ['soccer/swe.1', 'Швеция · Аллсвенскан', 'e'], ['soccer/nor.1', 'Норвегия · Элитсерия', 'e'], ['soccer/cze.1', 'Чехия · Первая лига', 'e'],
            ['soccer/uefa.champions', 'Лига чемпионов УЕФА', 'e'], ['soccer/uefa.europa', 'Лига Европы УЕФА', 'e'], ['soccer/uefa.europa.conf', 'Лига конференций УЕФА', 'e'],
            ['soccer/uefa.nations', 'Лига наций УЕФА', 'e'], ['soccer/uefa.euro', 'Чемпионат Европы', 'e'], ['soccer/fifa.world', 'Чемпионат мира', 'e'],
            ['soccer/usa.1', 'США · MLS', 'e'], ['soccer/bra.1', 'Бразилия · Серия A', 'e'], ['soccer/arg.1', 'Аргентина · Примера', 'e'],
            ['soccer/mex.1', 'Мексика · Лига MX', 'e'], ['soccer/jpn.1', 'Япония · J-лига', 'e'], ['soccer/chn.1', 'Китай · Суперлига', 'e'],
            ['soccer/conmebol.libertadores', 'Кубок Либертадорес', 'e']
        ] },
        { id: 'hockey', name: 'Хоккей', teams: true, leagues: [['khl', 'КХЛ', 'k'], ['hockey/nhl', 'НХЛ', 'e']] },
        { id: 'basketball', name: 'Баскетбол', teams: true, leagues: [['basketball/nba', 'НБА', 'e'], ['basketball/wnba', 'WNBA', 'e']] },
        { id: 'football', name: 'Американский футбол', teams: true, leagues: [['football/nfl', 'НФЛ', 'e']] },
        { id: 'baseball', name: 'Бейсбол', teams: true, leagues: [['baseball/mlb', 'MLB', 'e']] },
        { id: 'tennis', name: 'Теннис', teams: false, leagues: [['tennis/atp', 'ATP', 'e'], ['tennis/wta', 'WTA', 'e']] },
        { id: 'mma', name: 'MMA', teams: false, leagues: [['mma/ufc', 'UFC', 'e']] },
        { id: 'racing', name: 'Автоспорт', teams: true, leagues: [['racing/f1', 'Формула 1', 'e']] },
        { id: 'golf', name: 'Гольф', teams: false, leagues: [['golf/pga', 'PGA Tour', 'e']] }
    ];

    var BY_LEAGUE = {};
    SPORTS.forEach(function (s) {
        s.leagues = s.leagues.map(function (l) {
            // идентификатор лиги в приложении: «источник:идентификатор в источнике»
            var o = { id: l[2] + ':' + l[0], ref: l[0], name: l[1], src: l[2], q: l[3] || '', sport: s.id, sportName: s.name, teams: s.teams };
            BY_LEAGUE[o.id] = o;
            return o;
        });
    });

    function sportInfo(id) { for (var i = 0; i < SPORTS.length; i++) if (SPORTS[i].id === id) return SPORTS[i]; return null; }
    function leagueInfo(id) { return BY_LEAGUE[id] || null; }

    // сохранённые настройки приводим к допустимому виду: чужие/устаревшие лиги и команды отбрасываем
    function normalizeCfg(c) {
        c = c && typeof c === 'object' ? c : {};
        c = { sports: c.sports, leagues: (Array.isArray(c.leagues) ? c.leagues : []).map(function (id) { return LEGACY[id] || id; }), teams: (Array.isArray(c.teams) ? c.teams : []).filter(function (t) { return !(t && LEGACY[t.lg]); }) };
        var sports = (Array.isArray(c.sports) ? c.sports : []).filter(function (id, i, a) { return sportInfo(id) && a.indexOf(id) === i; });
        var leagues = (Array.isArray(c.leagues) ? c.leagues : []).filter(function (id, i, a) { return BY_LEAGUE[id] && a.indexOf(id) === i && sports.indexOf(BY_LEAGUE[id].sport) >= 0; });
        var seen = {};
        var teams = (Array.isArray(c.teams) ? c.teams : []).filter(function (t) {
            if (!t || !BY_LEAGUE[t.lg] || !t.id || leagues.indexOf(t.lg) < 0) return false;
            var k = t.lg + '|' + t.id;
            return seen[k] ? false : (seen[k] = true);
        }).map(function (t) { return { lg: t.lg, id: String(t.id), name: String(t.name || ''), logo: String(t.logo || '') }; });
        return { sports: sports, leagues: leagues, teams: teams };
    }

    // ---------- время ----------
    function two(n) { return (n < 10 ? '0' : '') + n; }
    // «2026-12-06T14:00Z» и «2026-12-07T11:00:00» (TheSportsDB, UTC без Z) → секунды; Date.parse на старых ТВ с неполным ISO ненадёжен
    function isoSec(s) {
        var m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d))?)?/.exec(String(s || ''));
        if (!m) return 0;
        return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) / 1000);
    }
    function dayStart(t) { var d = new Date(t * 1000); return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 1000); }
    function ymd(t) { var d = new Date(t * 1000); return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()); }

    // ---------- разбор событий ----------
    function safeImg(u) { u = String(u || ''); return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; }
    function scoreOf(v) { return v === undefined || v === null || v === '' ? '' : String(v); }

    function isTbd(t) { return /^(TBD|TBA)$/i.test(String(t.displayName || t.name || t.abbreviation || '')) || Number(t.id) < 0; }

    function espnLabel(state, type) {
        var n = type.name || '', sd = type.shortDetail || type.detail || '';
        if (/POSTPONED/.test(n)) return 'Перенесён';
        if (/CANCEL/.test(n)) return 'Отменён';
        if (/DELAY|SUSPEND/.test(n)) return 'Задержка';
        if (state === 'in') return 'LIVE' + (sd ? ' · ' + sd : '');
        if (state === 'post') return !sd || /^(FT|Final)$/i.test(sd) ? 'Завершён' : 'Завершён · ' + sd;
        return '';
    }

    // событие ESPN → общий вид. Командные игры: home/away; турниры, гонки и бои без двух сторон: tour = true, показываем название
    function parseEspn(e, lg, nowSec) {
        if (!e || !e.id) return null;
        var start = isoSec(e.date);
        if (!start) return null;
        var comp = (e.competitions && e.competitions[0]) || {};
        var type = ((e.status || comp.status || {}).type) || {};
        var cs = comp.competitors || [], home = null, away = null;
        cs.forEach(function (c) {
            if (!c || !c.team) return;
            // ещё не определённая сторона плей-офф и кубков приходит заглушкой «TBD» с отрицательным id
            var tbd = isTbd(c.team);
            var side = tbd ? { id: '', name: 'Определится', logo: '', score: '' } : { id: String(c.team.id || ''), name: c.team.displayName || c.team.name || '', logo: safeImg(c.team.logo), score: scoreOf(c.score) };
            side.tbd = tbd;
            if (c.homeAway === 'away') away = away || side; else if (c.homeAway === 'home') home = home || side;
        });
        var end = isoSec(e.endDate);
        var state = type.state === 'pre' || type.state === 'in' || type.state === 'post' ? type.state : (end && nowSec >= start && nowSec <= end ? 'in' : nowSec > (end || start + 3 * 3600) ? 'post' : 'pre');
        var tv = [];
        (comp.broadcasts || []).forEach(function (b) { (b.names || []).forEach(function (n) { if (n && tv.indexOf(n) < 0) tv.push(n); }); });
        // обе стороны неизвестны (финал кубка до решающих игр): показываем как событие с названием, а не двумя «TBD»
        var note = ((comp.notes || [])[0] || {}).headline || '', both = !!(home && away && home.tbd && away.tbd);
        return {
            id: lg.id + '#' + e.id, lg: lg.id, name: both ? (note || 'Матч') + ' · участники определятся' : (e.name || e.shortName || ''), start: start, end: end,
            state: state, status: espnLabel(state, type), home: both ? null : home, away: both ? null : away, tour: both || !(home && away),
            venue: (comp.venue && comp.venue.fullName) || '', tv: tv
        };
    }

    // событие TheSportsDB → общий вид
    function parseTsdb(e, lg, nowSec) {
        if (!e || !e.idEvent) return null;
        var start = isoSec(e.strTimestamp) || isoSec((e.dateEvent || '') + 'T' + (e.strTime || '00:00:00'));
        if (!start) return null;
        var hs = scoreOf(e.intHomeScore), as = scoreOf(e.intAwayScore), st = String(e.strStatus || '');
        var postponed = /postp/i.test(String(e.strPostponed || '')) || /postp/i.test(st);
        var finished = /^(FT|AET|PEN|AOT|Match Finished|Finished|Final)/i.test(st) || (hs !== '' && as !== '' && nowSec > start + 4 * 3600);
        var live = !finished && !postponed && nowSec >= start && nowSec <= start + 4 * 3600 && (hs !== '' || /^(1H|2H|HT|LIVE|P\d|OT|ET)/i.test(st));
        var state = finished ? 'post' : live ? 'in' : 'pre';
        var label = postponed ? 'Перенесён' : state === 'in' ? 'LIVE' : state === 'post' ? 'Завершён' : '';
        var hn = e.strHomeTeam || '', an = e.strAwayTeam || '';
        if (!hn || !an) return null;
        return {
            id: lg.id + '#' + e.idEvent, lg: lg.id, name: e.strEvent || (hn + ' vs ' + an), start: start, end: 0,
            state: state, status: label, tour: false,
            home: { id: String(e.idHomeTeam || ''), name: hn, logo: safeImg(e.strHomeTeamBadge), score: hs },
            away: { id: String(e.idAwayTeam || ''), name: an, logo: safeImg(e.strAwayTeamBadge), score: as },
            venue: e.strVenue || '', tv: []
        };
    }

    // событие КХЛ → общий вид. type_id 18 — игра, 24 — трансляция той же игры: id берём по матчу, дубли потом уберёт общий фильтр
    function parseKhl(x, lg, nowSec) {
        var e = x && x.event;
        if (!e || !e.team_a || !e.team_b || !e.start_at) return null;
        var start = Math.floor(+e.start_at / 1000);
        if (!start) return null;
        var key = String(e.game_state_key || ''), sc = /^([0-9]+):([0-9]+)$/.exec(String(e.score || ''));
        var finished = /finish|end|final/i.test(key) || +e.period === -1;
        var postponed = /postpon|cancel|move/i.test(key);
        var pre = /not_yet|schedul|announc|wait/i.test(key);
        // неизвестный статус давно начавшейся игры считаем завершённой: иначе она осталась бы «LIVE» навсегда
        var state = finished ? 'post' : postponed || pre ? 'pre' : nowSec > start + 4 * 3600 ? 'post' : nowSec >= start ? 'in' : 'pre';
        var label = postponed ? (/cancel/i.test(key) ? 'Отменён' : 'Перенесён') : state === 'post' ? 'Завершён' + (e.scores && e.scores.bullitt ? ' · по буллитам' : e.scores && e.scores.overtime ? ' · в овертайме' : '') : state === 'in' ? 'LIVE' + (+e.period > 0 ? ' · ' + e.period + ' пер.' : '') : '';
        function side(t, n) { return { id: String(t.id || ''), name: t.name || '', logo: safeImg(t.image), score: sc && state !== 'pre' ? sc[n] : '' }; }
        return {
            id: lg.id + '#' + (e.match_id || e.khl_id || e.id), lg: lg.id, name: e.name || (e.team_a.name + ' - ' + e.team_b.name), start: start, end: 0,
            state: state, status: label, tour: false, home: side(e.team_a, 1), away: side(e.team_b, 2), venue: e.location || '', tv: [], prio: +e.type_id === 18 ? 1 : 0
        };
    }

    // ---------- загрузка ----------
    // deps: { get(url) → Promise<json>, now() → секунды, wait(ms) → Promise }
    var cache = {};
    function cached(key, ttl, force, nowSec, fn) {
        var c = cache[key];
        if (!force && c && nowSec - c.t < ttl) return Promise.resolve(c.v);
        return fn().then(function (v) { cache[key] = { t: nowSec, v: v }; return v; });
    }
    // ответ из кэша: очереди с паузой между запросами не ждут, если сети не касались
    function hit(key, ttl, force, nowSec) { var c = cache[key]; return !force && !!c && nowSec - c.t < ttl; }
    function clearCache() { cache = {}; }

    // очередь с ограничением параллельности; сбой одной задачи не останавливает остальные
    // task.cached() == true — ответ придёт из кэша, паузу gap после него не держим; после последней задачи пауза тоже не нужна
    function pool(tasks, n, gap, wait) {
        var res = new Array(tasks.length), i = 0, active = 0;
        return new Promise(function (done) {
            if (!tasks.length) return done(res);
            function next() {
                while (active < n && i < tasks.length) {
                    (function (k) {
                        var free = tasks[k].cached && tasks[k].cached();
                        active++;
                        tasks[k]().then(function (v) { res[k] = { ok: true, v: v }; }, function (e) { res[k] = { ok: false, e: e }; })
                            .then(function () { return gap && !free && i < tasks.length ? wait(gap) : null; })
                            .then(function () { active--; if (i >= tasks.length && !active) done(res); else next(); });
                    })(i++);
                }
            }
            next();
        });
    }

    function espnDay(deps, lg, t, force, nowSec) {
        var day = ymd(t), today = dayStart(nowSec), ttl = t < today ? 1800 : 90;
        return cached('e|' + lg.ref + '|' + day, ttl, force, nowSec, function () {
            return deps.get(ESPN + lg.ref + '/scoreboard?dates=' + day).then(function (j) {
                return (j && j.events || []).map(function (e) { return parseEspn(e, lg, nowSec); }).filter(Boolean);
            });
        });
    }
    function khlEvents(deps, lg, from, to, force, nowSec) {
        return cached('k|' + lg.ref + '|' + from, 90, force, nowSec, function () {
            var out = [];
            function page(n) {
                var u = KHL + 'events_v2.json?locale=ru&order_direction=asc&page=' + n + '&q%5Bstart_at_gt_time_from_unixtime%5D=' + from + '&q%5Bstart_at_lt_time_from_unixtime%5D=' + to;
                return deps.get(u).then(function (j) {
                    var a = Array.isArray(j) ? j : [];
                    a.forEach(function (x) { var ev = parseKhl(x, lg, nowSec); if (ev) out.push(ev); });
                    // страница — 16 игр; короткая значит последняя
                    return a.length >= 16 && n < 12 ? page(n + 1) : out;
                });
            }
            return page(1);
        });
    }
    function tsdbList(deps, lg, kind, force, nowSec) {
        return cached('t|' + lg.ref + '|' + kind, 600, force, nowSec, function () {
            return deps.get(TSDB + (kind === 'next' ? 'eventsnextleague.php?id=' : 'eventspastleague.php?id=') + lg.ref).then(function (j) {
                return (j && j.events || []).map(function (e) { return parseTsdb(e, lg, nowSec); }).filter(Boolean);
            });
        });
    }

    // События выбранных лиг в окне [сегодня − back, сегодня + fwd] дней. Возвращает { events, failed, total }:
    // failed — сколько запросов не удалось (часть данных может быть неполной), total — сколько всего
    function loadLeagues(deps, ids, opts) {
        opts = opts || {};
        var nowSec = deps.now(), back = opts.back === undefined ? 1 : opts.back, fwd = opts.fwd === undefined ? 6 : opts.fwd;
        var from = dayStart(nowSec) - back * DAY, to = dayStart(nowSec) + (fwd + 1) * DAY;
        // КХЛ и TheSportsDB отдают календарь списком, а не по дням, поэтому смотрим дальше: в перерывах сезона ближайшие игры бывают через 2-3 недели
        var far = dayStart(nowSec) + (opts.farDays || 21) * DAY;
        var espnTasks = [], tsdbTasks = [];
        ids.forEach(function (id) {
            var lg = BY_LEAGUE[id];
            if (!lg) return;
            if (lg.src === 'k') {
                espnTasks.push(function () { return khlEvents(deps, lg, from, far, opts.force, nowSec); });
            } else if (lg.src === 'e') {
                for (var d = -back; d <= fwd; d++) (function (off) { espnTasks.push(function () { return espnDay(deps, lg, nowSec + off * DAY, opts.force, nowSec); }); })(d);
            } else {
                ['past', 'next'].forEach(function (kind) {
                    var t = function () { return tsdbList(deps, lg, kind, opts.force, nowSec); };
                    t.cached = function () { return hit('t|' + lg.ref + '|' + kind, 600, opts.force, nowSec); };
                    tsdbTasks.push(t);
                });
            }
        });
        var gap = opts.tsdbGap === undefined ? 2200 : opts.tsdbGap;
        var espnP = pool(espnTasks, 6, 0, deps.wait), tsdbP = pool(tsdbTasks, 1, gap, deps.wait);
        // ESPN и КХЛ отдаём сразу (opts.partial), не дожидаясь медленной очереди TheSportsDB
        if (opts.partial && tsdbTasks.length) espnP.then(function (r0) { opts.partial(build(r0)); });
        return Promise.all([espnP, tsdbP]).then(function (r) { return build(r[0].concat(r[1])); });
        function build(all) {
            var seen = {}, events = [], failed = 0;
            all.forEach(function (x) {
                if (!x.ok) return failed++;
                x.v.slice().sort(function (a, b) { return (b.prio || 0) - (a.prio || 0); }).forEach(function (ev) {
                    // событие одного дня запрашивается из соседних суток ESPN и TheSportsDB: id убирает дубли
                    // турнир, начавшийся раньше окна, но ещё идущий, остаётся в ленте
                    var lgSrc = BY_LEAGUE[ev.lg] && BY_LEAGUE[ev.lg].src;
                    if (seen[ev.id] || (ev.end || ev.start) < from || ev.start >= (lgSrc === 'e' ? to : far)) return;
                    seen[ev.id] = true; events.push(ev);
                });
            });
            events.sort(function (a, b) { return a.start - b.start || (a.name < b.name ? -1 : 1); });
            return { events: events, failed: failed, total: all.length };
        }
    }

    // команды лиги для выбора любимой
    function loadTeams(deps, lgId) {
        var lg = BY_LEAGUE[lgId], nowSec = deps.now();
        if (!lg || !lg.teams) return Promise.resolve([]);
        return cached('teams|' + lgId, 6 * 3600, false, nowSec, function () {
            if (lg.src === 'e' && lg.sport === 'racing') return f1Favorites(deps, lg);
            if (lg.src === 'k') {
                return deps.get(KHL + 'teams_v2.json?locale=ru').then(function (j) {
                    return (Array.isArray(j) ? j : []).map(function (x) { var t = (x && x.team) || {}; return { id: String(t.id || ''), name: t.name || '', logo: safeImg(t.image) }; });
                });
            }
            if (lg.src === 'e') return espnTeams(deps, lg);
            // lookup_all_teams на бесплатном ключе игнорирует id и всегда отдаёт одну и ту же английскую лигу, поэтому ищем по названию лиги.
            // Поиск выдаёт лишь 10 команд, остальные добираем из ближайших и прошедших матчей лиги
            var seen = {}, out = [];
            function put(id, name, logo) { id = String(id || ''); if (id && name && !seen[id]) { seen[id] = true; out.push({ id: id, name: name, logo: safeImg(logo) }); } }
            function fromEvents(kind) {
                return deps.get(TSDB + (kind === 'next' ? 'eventsnextleague.php?id=' : 'eventspastleague.php?id=') + lg.ref).then(function (j) {
                    ((j && j.events) || []).forEach(function (e) { put(e.idHomeTeam, e.strHomeTeam, e.strHomeTeamBadge); put(e.idAwayTeam, e.strAwayTeam, e.strAwayTeamBadge); });
                });
            }
            function search() {
                if (!lg.q) return Promise.resolve();
                return deps.get(TSDB + 'search_all_teams.php?l=' + lg.q).then(function (j) {
                    ((j && j.teams) || []).forEach(function (t) { if (String(t.strLeague || '').split(' ').join('_') === lg.q) put(t.idTeam, t.strTeam, t.strBadge || t.strTeamBadge); });
                });
            }
            var pause = function () { return deps.wait ? deps.wait(2200) : Promise.resolve(); };
            var fails = 0, soft = function () { fails++; };
            return search().catch(soft).then(pause).then(function () { return fromEvents('next'); }).catch(soft).then(pause)
                .then(function () { return fromEvents('past'); }).catch(soft).then(function () { if (fails === 3) throw new Error('Команды недоступны'); return out; });
        }).then(function (list) {
            return list.filter(function (t) { return t.id && t.name; }).sort(function (a, b) { var ga = a.group || '', gb = b.group || ''; return ga < gb ? -1 : ga > gb ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
        });
    }

    // ---------- турнирные таблицы ----------
    // Таблица — { cols: [заголовки], groups: [{ name, rows: [{ pos, id, name, logo, v: [значения по cols] }] }] }.
    // id строки совпадает с id команды (или пилота) в событиях и в списке любимых.
    function statMap(e) { var m = {}; ((e && e.stats) || []).forEach(function (x) { m[x.name] = x; }); return m; }
    function sv(m, k) { var x = m[k]; return x === undefined || x === null ? '' : (x.displayValue !== undefined && x.displayValue !== null ? String(x.displayValue) : String(x.value === undefined ? '' : x.value)); }
    function nv(m, k) { var x = m[k], n = x && x.value !== undefined && x.value !== '' ? Number(x.value) : NaN; return n; }
    var ESPN_TABLE = {
        soccer: { cols: ['И', 'В', 'Н', 'П', 'Мячи', 'О'], row: function (m) { return [sv(m, 'gamesPlayed'), sv(m, 'wins'), sv(m, 'ties'), sv(m, 'losses'), sv(m, 'pointsFor') + ':' + sv(m, 'pointsAgainst'), sv(m, 'points')]; } },
        hockey: { cols: ['И', 'В', 'П', 'ПО', 'О'], row: function (m) { return [sv(m, 'gamesPlayed'), sv(m, 'wins'), sv(m, 'losses'), sv(m, 'otLosses'), sv(m, 'points')]; } },
        basketball: { cols: ['В', 'П', '%', 'Серия'], row: function (m) { return [sv(m, 'wins'), sv(m, 'losses'), sv(m, 'winPercent'), sv(m, 'streak')]; } },
        football: { cols: ['В', 'П', 'Н', '%'], row: function (m) { return [sv(m, 'wins'), sv(m, 'losses'), sv(m, 'ties'), sv(m, 'winPercent')]; } },
        baseball: { cols: ['В', 'П', '%', 'Отст.'], row: function (m) { return [sv(m, 'wins'), sv(m, 'losses'), sv(m, 'winPercent'), sv(m, 'gamesBehind')]; } },
        racing: { cols: ['Очки'], row: function (m) { return [sv(m, 'championshipPts') || sv(m, 'points')]; } }
    };
    function logoOf(t) { return safeImg((t.logos && t.logos[0] && t.logos[0].href) || t.logo || (t.flag && t.flag.href)); }

    // место: официальное (rank / playoffSeed), иначе порядок после сортировки по очкам или проценту побед
    function rankRows(rows) {
        var ranked = rows.some(function (r) { return isFinite(r.rank); });
        rows.sort(function (a, b) {
            if (ranked) return (isFinite(a.rank) ? a.rank : 1e9) - (isFinite(b.rank) ? b.rank : 1e9);
            return (isFinite(b.score) ? b.score : -1e9) - (isFinite(a.score) ? a.score : -1e9);
        });
        return rows.map(function (r, i) { return { pos: isFinite(r.rank) ? r.rank : i + 1, id: r.id, name: r.name, logo: r.logo, v: r.v }; });
    }

    function parseEspnTable(j, sport) {
        var spec = ESPN_TABLE[sport];
        if (!spec) return null;
        var groups = [];
        (function walk(node) {
            var entries = node && node.standings && node.standings.entries;
            if (entries && entries.length) {
                var rows = entries.map(function (e) {
                    var who = e.team || e.athlete || {}, m = statMap(e);
                    var rk = nv(m, 'rank'); if (!isFinite(rk)) rk = nv(m, 'playoffSeed');
                    var sc = nv(m, 'points'); if (!isFinite(sc)) sc = nv(m, 'championshipPts'); if (!isFinite(sc)) sc = nv(m, 'winPercent');
                    return { id: String(who.id || ''), name: who.displayName || who.name || '', logo: logoOf(who), rank: rk, score: sc, v: spec.row(m) };
                }).filter(function (r) { return r.id && r.name; });
                if (rows.length) groups.push({ name: node.name || '', rows: rankRows(rows) });
            }
            (node && node.children || []).forEach(walk);
        })(j);
        if (!groups.length) return null;
        // у одной группы с названием лиги заголовок повторял бы название вкладки
        if (groups.length === 1) groups[0].name = '';
        // F1: два зачёта подряд — «Личный зачёт» и «Кубок конструкторов»
        if (sport === 'racing') groups.forEach(function (g) { g.name = /constructor/i.test(g.name) ? 'Кубок конструкторов' : /driver/i.test(g.name) ? 'Личный зачёт' : g.name; });
        return { cols: spec.cols, groups: groups };
    }

    var TSDB_COLS = ['И', 'В', 'Н', 'П', 'Мячи', 'О'];
    function parseTsdbTable(j) {
        var rows = ((j && j.table) || []).map(function (r) {
            return { id: String(r.idTeam || ''), name: r.strTeam || '', logo: safeImg(r.strBadge), rank: Number(r.intRank), score: Number(r.intPoints), v: [String(r.intPlayed || ''), String(r.intWin || ''), String(r.intDraw || ''), String(r.intLoss || ''), (r.intGoalsFor || '0') + ':' + (r.intGoalsAgainst || '0'), String(r.intPoints || '')] };
        }).filter(function (r) { return r.id && r.name; });
        return rows.length ? { cols: TSDB_COLS, groups: [{ name: '', rows: rankRows(rows) }] } : null;
    }

    // КХЛ: последний сезон, регулярный чемпионат, по конференциям; сортировка по очкам, затем по проценту очков
    function parseKhlTable(j) {
        var seasons = (Array.isArray(j) ? j : []).filter(function (x) { return x && x.stages; });
        seasons.sort(function (a, b) { return parseInt(String(b.season), 10) - parseInt(String(a.season), 10); });
        var st = seasons[0] && seasons[0].stages.filter(function (x) { return x.type === 'regular'; })[0];
        var list = st && st.regular || [];
        if (!list.length) return null;
        var by = {}, order = [];
        list.forEach(function (t) {
            var k = t.conference || '';
            if (!by[k]) { by[k] = []; order.push(k); }
            var n = function (v) { return Number(v) || 0; };
            by[k].push({ id: String(t.id || ''), name: t.name || '', logo: safeImg(t.image), score: n(t.pts) + n(t.pts_pct) / 1000,
                v: [String(t.gp || ''), String(n(t.w) + n(t.otw) + n(t.sow)), String(n(t.otl) + n(t.sol)), String(t.l || ''), (t.gf || '0') + ':' + (t.ga || '0'), String(t.pts || '')] });
        });
        var groups = order.map(function (k) { return { name: k, rows: rankRows(by[k].filter(function (r) { return r.id && r.name; })) }; });
        if (groups.length === 1) groups[0].name = '';
        return { cols: ['И', 'В', 'ПО', 'П', 'Ш', 'О'], groups: groups };
    }

    function hasTable(lgId) {
        var lg = BY_LEAGUE[lgId];
        return !!lg && (lg.src !== 'e' || !!ESPN_TABLE[lg.sport]);
    }

    // TheSportsDB знает сезон строкой: «2026-2027» у сезонов через новый год и «2026» у календарных лиг; перебираем варианты
    function tsdbTable(deps, lg, nowSec) {
        var d = new Date(nowSec * 1000), y = d.getFullYear(), split = d.getMonth() >= 5 ? y + '-' + (y + 1) : (y - 1) + '-' + y;
        var cands = [split, String(y), String(y - 1)], i = 0, answered = false, lastErr = null;
        var pause = function () { return deps.wait ? deps.wait(2200) : Promise.resolve(); };
        function next() {
            // ошибка одного сезона (лимит запросов, таймаут) не отменяет остальные; отказ только если не ответил ни один
            if (i >= cands.length) return answered ? Promise.resolve(null) : Promise.reject(lastErr || new Error('Таблица недоступна'));
            var season = cands[i++];
            return deps.get(TSDB + 'lookuptable.php?l=' + lg.ref + '&s=' + season).then(function (j) {
                answered = true;
                var t = parseTsdbTable(j);
                return t || pause().then(next);
            }, function (e) { lastErr = e; return pause().then(next); });
        }
        return next();
    }

    // Таблица лиги или null, если у лиги таблицы нет
    function loadTable(deps, lgId, force) {
        var lg = BY_LEAGUE[lgId], nowSec = deps.now();
        if (!lg || !hasTable(lgId)) return Promise.resolve(null);
        return cached('table|' + lgId, 900, force, nowSec, function () {
            if (lg.src === 'k') return deps.get(KHL + 'tables_v2.json?locale=ru').then(parseKhlTable);
            if (lg.src === 't') return tsdbTable(deps, lg, nowSec);
            return deps.get(ESPN2 + lg.ref + '/standings').then(function (j) { return parseEspnTable(j, lg.sport); });
        });
    }

    // строки любимых команд лиги в таблице: [{ pos, name, group, v }]
    function favInTable(table, teams, lgId) {
        var out = [];
        if (!table) return out;
        table.groups.forEach(function (g) {
            g.rows.forEach(function (r) {
                for (var i = 0; i < teams.length; i++) if (teams[i].lg === lgId && teams[i].id === r.id) { out.push({ pos: r.pos, id: r.id, name: r.name, logo: r.logo, group: g.name, v: r.v }); break; }
            });
        });
        return out;
    }

    // Участники таблицы: [{ id, name, logo, group }]. Эндпоинт «teams» у ESPN не отдаёт CORS и из браузера не читается,
    // а таблица (apis/v2/.../standings) читается; в ней есть и команды, и пилоты F1
    function standingsEntities(j) {
        var out = [];
        (function walk(node) {
            var entries = node && node.standings && node.standings.entries;
            (entries || []).forEach(function (e) {
                var who = e.team || e.athlete || {}, id = String(who.id || ''), name = who.displayName || who.name || '';
                if (id && name) out.push({ id: id, name: name, logo: logoOf(who), node: node.name || '' });
            });
            ((node && node.children) || []).forEach(walk);
        })(j);
        return out;
    }

    function espnTeams(deps, lg) {
        function fromStandings() {
            return deps.get(ESPN2 + lg.ref + '/standings').then(function (j) { return standingsEntities(j).map(function (t) { return { id: t.id, name: t.name, logo: t.logo }; }); }).catch(function () { return []; });
        }
        function fromTeams() {
            return deps.get(ESPN + lg.ref + '/teams?limit=200').then(function (j) {
                var l = j && j.sports && j.sports[0] && j.sports[0].leagues && j.sports[0].leagues[0];
                return ((l && l.teams) || []).map(function (x) { var t = x.team || {}; return { id: String(t.id || ''), name: t.displayName || t.name || '', logo: logoOf(t) }; });
            }).catch(function () { return []; });
        }
        // у кубков без таблицы остаются команды из ближайших матчей
        function fromEvents() {
            return loadLeagues(deps, [lg.id], { back: 7, fwd: 14 }).then(function (r) {
                var out = [], seen = {};
                r.events.forEach(function (e) { [e.home, e.away].forEach(function (t) { if (t && t.id && !seen[t.id]) { seen[t.id] = 1; out.push({ id: t.id, name: t.name, logo: t.logo }); } }); });
                return out;
            }).catch(function () { return []; });
        }
        return fromStandings().then(function (l) { return l.length ? l : fromTeams(); }).then(function (l) { return l.length ? l : fromEvents(); }).then(function (l) { if (!l.length) throw new Error('Список недоступен'); return l; });
    }

    // F1: любимые — команды (конструкторы) и пилоты, у каждой записи group для заголовка в списке
    function f1Favorites(deps, lg) {
        return deps.get(ESPN2 + lg.ref + '/standings').then(function (j) {
            var out = standingsEntities(j).map(function (t) { return { id: t.id, name: t.name, logo: t.logo, group: /driver/i.test(t.node) ? 'Пилоты' : 'Команды' }; });
            if (!out.length) throw new Error('Список недоступен');
            return out;
        });
    }

    // ---------- где смотреть: матч → передача в телепрограмме плейлиста пользователя ----------
    // Названия команд в источниках английские, а в телепрограмме русские («Everton» и «Эвертон», «Liverpool» и «Ливерпуль»).
    // Сравниваем «скелеты» слов: русские и латинские буквы приводятся к общему звучанию, гласные выбрасываются, повторы схлопываются;
    // небольшие расхождения (Southampton и «Саутгемптон») прощаются расстоянием Левенштейна.
    var CYR = { 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'ж': 'J', 'з': 's', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'ф': 'f', 'х': 'h', 'ц': 's', 'ч': 'X', 'ш': 'W', 'щ': 'W' };
    var LAT = 'bdfghklmnprstv';
    // диакритика: «München», «Atlético», «Saint-Étienne»
    var FOLD = { 'á': 'a', 'à': 'a', 'â': 'a', 'ä': 'a', 'ã': 'a', 'å': 'a', 'æ': 'ae', 'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e', 'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i', 'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'õ': 'o', 'ø': 'o', 'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u', 'ý': 'y', 'ÿ': 'y', 'ñ': 'n', 'ç': 'c', 'ß': 'ss', 'ł': 'l', 'š': 's', 'ž': 'z', 'č': 'c', 'ć': 'c', 'đ': 'd', 'ő': 'o', 'ű': 'u', 'ğ': 'g', 'ş': 's', 'ı': 'i' };
    function fold(t) { return String(t || '').toLowerCase().replace(/[^ -~а-яё]/g, function (c) { return FOLD[c] !== undefined ? FOLD[c] : ' '; }); }
    function skel(word) {
        var w = fold(word).split('ё').join('е');
        // w в начале слова — «в» (Wolverhampton), внутри — гласная (Newcastle, Swansea); gh перед t и на конце немое (Brighton)
        w = w.replace(/^w/, 'v').replace(/gh(?=t)|gh$/g, '').replace(/kh/g, 'h').replace(/cht/g, 'ht').replace(/gn/g, 'n').replace(/gl(?=i)/g, 'l').replace(/cc(?=[ei])/g, 'X').replace(/sch/g, 'W').replace(/sh/g, 'W').replace(/ch/g, 'X').replace(/zh/g, 'J').replace(/ts/g, 's').replace(/tz/g, 's').replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/q/g, 'k').replace(/w/g, '').replace(/x/g, 'ks');
        var out = '', last = '', i, c, m;
        for (i = 0; i < w.length; i++) {
            c = w.charAt(i);
            m = CYR[c] || (c === 'z' ? 's' : (LAT.indexOf(c) >= 0 || c === 'W' || c === 'X' || c === 'J' ? c : ''));
            if (m) { if (m !== last) out += m; last = m; }
        }
        return out;
    }
    // ключ слова: скелет, а для слишком коротких скелетов («Lille» → «l») само слово — иначе «Ле-Ман» совпало бы с «Lille»
    function wkey(p) { var k = skel(p); return k.length < 2 ? (k ? '=' + fold(p) : '') : k; }
    function words(text) { return fold(text).split(/[^a-zа-яё0-9]+/).filter(Boolean); }
    function dist(a, b, max) {
        if (Math.abs(a.length - b.length) > max) return max + 1;
        var prev = [], cur, i, j;
        for (j = 0; j <= b.length; j++) prev[j] = j;
        for (i = 1; i <= a.length; i++) {
            cur = [i];
            for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
            prev = cur;
        }
        return prev[b.length];
    }
    // слово есть в тексте: точно или с поправкой (одна буква у слов от 5 знаков, две — от 8; первая буква совпадает)
    function has(ts, k) {
        if (ts.set[k]) return true;
        var nv = k.replace(/v/g, '');
        if (nv.length >= 3 && ts.set2[nv]) return true;   // «Ипсвич» и Ipswich: латинская w пропадает, русская «в» нет
        var max = k.length >= 9 ? 2 : k.length >= 6 ? 1 : 0, i, t;
        if (!max) return false;
        for (i = 0; i < ts.arr.length; i++) { t = ts.arr[i]; if (t.length >= 4 && t.charAt(0) === k.charAt(0) && dist(t, k, max) <= max) return true; }
        return false;
    }
    // служебные приставки клубов, которых нет в телепрограмме
    var GENERIC = { fc: 1, cf: 1, ac: 1, as: 1, sc: 1, fk: 1, bk: 1, hc: 1, afc: 1, sv: 1, vfl: 1, vfb: 1, fsv: 1, cd: 1, ud: 1, sd: 1, rc: 1, ca: 1, ss: 1, kv: 1, hk: 1, club: 1, stade: 1, de: 1, the: 1, of: 1, 'фк': 1, 'хк': 1 };
    // слова, которые в телепрограмме обычно опускают: «Лестер», а не «Leicester City»
    var OPTIONAL = { city: 1, united: 1, utd: 1, town: 1, rovers: 1, wanderers: 1, albion: 1, hotspur: 1, county: 1 };
    // города с несколькими клубами: там отличает именно второе слово, поэтому требуем название целиком
    var MULTI = { makhachkala: 1, manchester: 1, madrid: 1, sheffield: 1, nottingham: 1, milan: 1, london: 1, bristol: 1 };
    // сокращения и названия, которые транслитерация не покрывает; в телепрограмме должны быть все слова варианта
    var ALIAS = [['bayern', 'бавария'], ['paris saint', 'псж'], ['paris saint', 'пари сен жермен'], ['cska', 'цска'], ['atletico madrid', 'атлетико'], ['real madrid', 'реал'],
        ['manchester united', 'ман юнайтед'], ['manchester united', 'ман юнайтед'], ['manchester city', 'ман сити'], ['inter milan', 'интер'], ['internazionale', 'интер'], ['newcastle', 'ньюкасл'],
        ['wolverhampton', 'вулверхэмптон'], ['wolverhampton', 'вулвз'], ['tottenham', 'тоттенхэм'], ['brighton', 'брайтон'], ['leverkusen', 'байер'], ['rb leipzig', 'лейпциг'],
        ['getafe', 'хетафе'], ['cologne', 'кёльн'], ['hamburg', 'гамбург'], ['stuttgart', 'штутгарт'], ['werder', 'вердер'], ['genoa', 'дженоа'], ['auxerre', 'осер'], ['angers', 'анже'],
        ['le havre', 'гавр'], ['le mans', 'ле ман'], ['lorient', 'лорьян'], ['rennais', 'ренн'], ['troyes', 'труа'], ['akhmat', 'ахмат'], ['lille', 'лилль']];
    // когда в тексте есть эти слова, команда с таким названием не подходит (aliasOnly — только для коротких форм: «Реал» — это не обязательно Мадрид)
    var NEG = [['athletic club', 'madrid мадрид', false], ['atletico madrid', 'bilbao бильбао', true], ['dinamo moscow', 'makhachkala махачкала', false],
        ['real madrid', 'sociedad сосьедад betis бетис mallorca майорка мальорка oviedo овьедо valladolid вальядолид zaragoza сарагоса', true]];
    // слова названия, которые обязаны быть в тексте; loose — достаточно первого слова (российские лиги: город опускают)
    function needWords(name, loose) {
        var items = words(name).filter(function (p) { return !GENERIC[p]; }).map(function (p) { return { p: p, k: wkey(p) }; }).filter(function (x) { return x.k; });
        if (!items.length) return [];
        if (!items.some(function (x) { return MULTI[x.p]; }) && loose) { var f = items.filter(function (x) { return x.k.length >= 3 && x.k.charAt(0) !== '='; })[0] || items[0]; return [f.k]; }
        if (items.some(function (x) { return MULTI[x.p]; })) return items.map(function (x) { return x.k; });
        var core = items.filter(function (x) { return !OPTIONAL[x.p]; });
        var long = core.filter(function (x) { return x.k.length >= 3 && x.k.charAt(0) !== '='; });
        return (long.length ? long : core.length ? core : items).map(function (x) { return x.k; });
    }
    function teamWords(name) { return needWords(name, false); }
    function teamMatcher(name, loose) {
        var need = needWords(name, loose), low = fold(name), alts = [], deny = [], denyAlias = [];
        ALIAS.forEach(function (a) { if (low.indexOf(a[0]) >= 0) alts.push(words(a[1]).map(wkey).filter(Boolean)); });
        NEG.forEach(function (n) { if (low.indexOf(n[0]) >= 0) (n[2] ? denyAlias : deny).push.apply(n[2] ? denyAlias : deny, words(n[1]).map(wkey).filter(Boolean)); });
        return function (ts) {
            if (deny.some(function (k) { return ts.set[k]; })) return false;
            if (need.length && need.every(function (k) { return has(ts, k); })) return true;
            if (denyAlias.some(function (k) { return ts.set[k]; })) return false;
            return alts.some(function (ws) { return ws.length && ws.every(function (k) { return has(ts, k); }); });
        };
    }
    var textCache = {};
    function textSet(title, desc) {
        var key = title + '|' + desc, c = textCache[key];
        if (c) return c;
        c = { set: {}, set2: {}, arr: [] };
        words(title + ' ' + (desc || '')).forEach(function (p) { var k = wkey(p); if (k && !c.set[k]) { c.set[k] = 1; c.set2[k.replace(/v/g, '')] = 1; c.arr.push(k); } });
        return (textCache[key] = c);
    }
    // команда встречается в тексте передачи (для проверки названий)
    function matchTeam(name, text, loose) { return teamMatcher(name, loose)(textSet(String(text), '')); }
    var SPORT_CH = /(матч|match|спорт|sport|футбол|football|хоккей|hockey|кхл|khl|eurosport|евроспорт|setanta|сетанта|viasat|nba|nhl|ufc|единоборств|fight|бокс|box|формул|f1|arena|баскет|basket|теннис|tennis|motor|авто)/i;
    // описание передачи учитываем, только если по названию это спорт: в выпуске новостей команды могут просто упоминаться
    var SPORT_TITLE = /(футбол|хоккей|баскет|теннис|матч|чемпионат|лига|кубок|кхл|нба|нхл|трансляц|football|hockey|basketball|league|cup|live)/i;
    // обзоры и записи — не прямой эфир: показываем их после настоящих трансляций
    var RECAP = /(обзор|повтор|запись|итоги|лучшие моменты|highlights|replay|review)/i;
    var NOT_SPORT = /(news|новост|18\+|adult|xxx)/i;

    // Для каждого события находит передачи в телепрограмме каналов: обе команды в названии/описании и начало рядом со временем матча.
    // channels: [{ id, name, group }], progsOf(ch) → [[начало, конец, название, описание]] (по возрастанию начала).
    // Возвращает { byEvent: { id события: [{ ch, prog }] }, sport: [каналы спортивной тематики] }
    function findBroadcasts(events, channels, progsOf, nowSec) {
        var byEvent = {}, sport = [];
        textCache = {}; // кэш разбора текстов живёт только в пределах одного поиска, иначе растёт за сессию
        var list = events.filter(function (e) { return !e.tour && e.home && e.away; }).map(function (e) { var loose = /^e:soccer[/]rus[.]1$|^t:/.test(e.lg); return { e: e, a: teamMatcher(e.home.name, loose), b: teamMatcher(e.away.name, loose), out: [] }; });
        channels.forEach(function (ch) {
            if (SPORT_CH.test(ch.name + ' ' + (ch.group || '')) && !NOT_SPORT.test(ch.name + ' ' + (ch.group || ''))) sport.push(ch);
            var progs = progsOf(ch);
            if (!progs || !progs.length || !list.length) return;
            list.forEach(function (x) {
                var st = x.e.start;
                // первая передача, заканчивающаяся после начала матча (минус запас на раннюю трансляцию)
                var lo = 0, hi = progs.length;
                while (lo < hi) { var mid = (lo + hi) >> 1; if (progs[mid][1] > st - 1800) hi = mid; else lo = mid + 1; }
                for (var i = lo; i < progs.length && progs[i][0] <= st + 1800; i++) {
                    var p = progs[i];
                    if (p[1] < st + 600) continue;
                    var title = p[2] || '', set = textSet(title, ''), ok = x.a(set) && x.b(set);
                    if (!ok && p[3] && SPORT_TITLE.test(title)) { set = textSet(title, p[3]); ok = x.a(set) && x.b(set); }
                    if (ok) { x.out.push({ ch: ch, prog: p, recap: RECAP.test(title) }); break; }
                }
            });
        });
        list.forEach(function (x) {
            if (!x.out.length) return;
            x.out.sort(function (m, n) { return (m.recap ? 1 : 0) - (n.recap ? 1 : 0) || Math.abs(m.prog[0] - x.e.start) - Math.abs(n.prog[0] - x.e.start) || (m.ch.name < n.ch.name ? -1 : 1); });
            byEvent[x.e.id] = x.out.slice(0, 8);
        });
        return { byEvent: byEvent, sport: sport };
    }

    // ---------- выборки ----------
    function isFav(ev, teams) {
        for (var i = 0; i < teams.length; i++) {
            var t = teams[i];
            if (t.lg === ev.lg && ((ev.home && ev.home.id === t.id) || (ev.away && ev.away.id === t.id))) return true;
        }
        return false;
    }
    // события по локальным дням; внутри дня — по времени
    function groupByDay(events) {
        var by = {}, out = [];
        events.forEach(function (e) {
            var d = dayStart(e.start);
            if (!by[d]) { by[d] = { ts: d, events: [] }; out.push(by[d]); }
            by[d].events.push(e);
        });
        out.forEach(function (g) { g.events.sort(function (a, b) { return a.start - b.start; }); });
        return out.sort(function (a, b) { return a.ts - b.ts; });
    }

    var api = {
        SPORTS: SPORTS, sportInfo: sportInfo, leagueInfo: leagueInfo, normalizeCfg: normalizeCfg,
        parseEspn: parseEspn, parseTsdb: parseTsdb, parseKhl: parseKhl, findBroadcasts: findBroadcasts, skel: skel, teamWords: teamWords, matchTeam: matchTeam, parseEspnTable: parseEspnTable, parseTsdbTable: parseTsdbTable, parseKhlTable: parseKhlTable, hasTable: hasTable, loadTable: loadTable, favInTable: favInTable, loadLeagues: loadLeagues, loadTeams: loadTeams, clearCache: clearCache,
        isFav: isFav, groupByDay: groupByDay, dayStart: dayStart, isoSec: isoSec, ymd: ymd
    };
    if (typeof module !== 'undefined') module.exports = api;
    else root.SportCore = api;
})(typeof window !== 'undefined' ? window : this);
