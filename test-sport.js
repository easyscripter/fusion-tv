// Тесты ядра спорт-центра: node test-sport.js [live]. С аргументом live дополнительно проверяет живые ответы ESPN и TheSportsDB.
const assert = require('assert');
const S = require('./sport-core.js');

// --- каталог ---
assert.ok(S.leagueInfo('e:soccer/rus.1'), 'РПЛ в каталоге');
['5193', '4354', '4649', '4622'].forEach(id => assert.strictEqual(S.leagueInfo('t:' + id).src, 't'));
assert.strictEqual(S.leagueInfo('k:khl').src, 'k');
assert.strictEqual(S.leagueInfo('t:4920'), null, 'КХЛ больше не из TheSportsDB');
assert.strictEqual(S.leagueInfo('e:nope'), null);
const ids = {};
S.SPORTS.forEach(s => s.leagues.forEach(l => { assert.ok(!ids[l.id], 'дубль ' + l.id); ids[l.id] = 1; assert.strictEqual(l.sport, s.id); }));

// --- настройки ---
const cfg = S.normalizeCfg({
    sports: ['soccer', 'soccer', 'xx'], leagues: ['e:soccer/eng.1', 'e:soccer/eng.1', 'e:nope', 'e:hockey/nhl'],
    teams: [{ lg: 'e:soccer/eng.1', id: 368, name: 'Everton' }, { lg: 'e:soccer/eng.1', id: '368' }, { lg: 'e:hockey/nhl', id: '1' }, { lg: 'e:nope', id: '1' }, null]
});
assert.deepStrictEqual(cfg.sports, ['soccer']);
assert.deepStrictEqual(cfg.leagues, ['e:soccer/eng.1'], 'лига другого вида спорта и неизвестные отброшены');
assert.deepStrictEqual(cfg.teams, [{ lg: 'e:soccer/eng.1', id: '368', name: 'Everton', logo: '' }]);
const mig = S.normalizeCfg({ sports: ['hockey'], leagues: ['t:4920'], teams: [{ lg: 't:4920', id: '5', name: 'Старая' }] });
assert.deepStrictEqual([mig.leagues, mig.teams], [['k:khl'], []], 'выбор КХЛ переезжает на официальный источник, старые команды сбрасываются');
assert.deepStrictEqual(S.normalizeCfg(null), { sports: [], leagues: [], teams: [] });

// --- время ---
assert.strictEqual(S.isoSec('2026-12-06T14:00Z'), Date.UTC(2026, 11, 6, 14) / 1000);
assert.strictEqual(S.isoSec('2026-12-07T11:00:00'), Date.UTC(2026, 11, 7, 11) / 1000);
assert.strictEqual(S.isoSec('мусор'), 0);

// --- разбор ESPN ---
const NOW = S.isoSec('2026-12-06T15:00Z');
const lgE = S.leagueInfo('e:soccer/eng.1');
const raw = {
    id: '1', date: '2026-12-06T14:00Z', name: 'Fulham at Everton',
    status: { type: { name: 'STATUS_FULL_TIME', state: 'post', shortDetail: 'FT' } },
    competitions: [{ venue: { fullName: 'Arena' }, broadcasts: [{ names: ['Peacock', 'Peacock'] }], competitors: [
        { homeAway: 'home', score: '2', team: { id: '368', displayName: 'Everton', logo: 'https://a/e.png' } },
        { homeAway: 'away', score: '2', team: { id: '370', displayName: 'Fulham', logo: 'javascript:alert(1)' } }] }]
};
const ev = S.parseEspn(raw, lgE, NOW);
assert.strictEqual(ev.id, 'e:soccer/eng.1#1');
assert.deepStrictEqual([ev.home.name, ev.home.score, ev.away.name, ev.away.score, ev.state, ev.status, ev.tour], ['Everton', '2', 'Fulham', '2', 'post', 'Завершён', false]);
assert.strictEqual(ev.away.logo, '', 'небезопасный логотип отброшен');
assert.deepStrictEqual(ev.tv, ['Peacock']);
raw.status.type = { name: 'STATUS_IN_PROGRESS', state: 'in', shortDetail: "63'" };
assert.strictEqual(S.parseEspn(raw, lgE, NOW).status, "LIVE · 63'");
raw.status.type = { name: 'STATUS_POSTPONED', state: 'pre' };
assert.strictEqual(S.parseEspn(raw, lgE, NOW).status, 'Перенесён');
// турнир без сторон
const tour = S.parseEspn({ id: '9', date: '2026-11-30T05:00Z', endDate: '2026-12-07T04:59Z', name: 'Open', competitions: [] }, S.leagueInfo('e:tennis/wta'), NOW);
assert.deepStrictEqual([tour.tour, tour.state, tour.home], [true, 'in', null]);
assert.strictEqual(S.parseEspn({ id: '1', date: 'bad' }, lgE, NOW), null);

// заглушки TBD: обе стороны не определены — событие с названием, одна — «Определится» без id
const tbdRaw = (a, b) => ({ id: '77', date: '2026-12-12T01:00Z', name: 'TBD at TBD', status: { type: { state: 'pre' } }, competitions: [{ notes: [{ headline: 'NBA Cup Championship' }], competitors: [
    { homeAway: 'home', team: { id: a, displayName: a === '-1' ? 'TBD' : 'Everton', abbreviation: a === '-1' ? 'TBD' : 'EVE' } }, { homeAway: 'away', team: { id: b, displayName: 'TBD', abbreviation: 'TBD' } }] }] });
const tb = S.parseEspn(tbdRaw('-1', '-2'), lgE, NOW);
assert.deepStrictEqual([tb.tour, tb.home, tb.name], [true, null, 'NBA Cup Championship · участники определятся']);
const tb1 = S.parseEspn(tbdRaw('368', '-2'), lgE, NOW);
assert.deepStrictEqual([tb1.tour, tb1.home.name, tb1.away.name, tb1.away.id], [false, 'Everton', 'Определится', '']);

// --- разбор TheSportsDB ---
const lgT = S.leagueInfo('t:4354');
const t1 = S.parseTsdb({ idEvent: '5', strTimestamp: '2026-12-07T11:00:00', strHomeTeam: 'Zorya', strAwayTeam: 'Kudrivka', idHomeTeam: '10', idAwayTeam: '11', intHomeScore: null, intAwayScore: null }, lgT, NOW);
assert.deepStrictEqual([t1.state, t1.home.id, t1.home.score, t1.start], ['pre', '10', '', S.isoSec('2026-12-07T11:00Z')]);
const t2 = S.parseTsdb({ idEvent: '6', strTimestamp: '2026-12-01T11:00:00', strHomeTeam: 'A', strAwayTeam: 'B', intHomeScore: '1', intAwayScore: '0', strStatus: 'Match Finished' }, lgT, NOW);
assert.deepStrictEqual([t2.state, t2.status, t2.home.score], ['post', 'Завершён', '1']);
assert.strictEqual(S.parseTsdb({ idEvent: '7', strTimestamp: '2026-12-01T11:00:00', strHomeTeam: 'A' }, lgT, NOW), null, 'без второй команды события нет');


// --- разбор КХЛ (официальный API) ---
const lgK = S.leagueInfo('k:khl');
const kev = (o) => ({ event: Object.assign({ id: 1, khl_id: 902720, match_id: '902720', type_id: 18, game_state_key: 'finished', period: -1, score: '3:2', start_at: NOW * 1000 - 3600e3, location: 'Минск', name: 'А - Б', scores: {},
    team_a: { id: 38, name: 'Динамо Мн', image: 'https://i/a.png' }, team_b: { id: 8, name: 'Динамо М', image: 'http://i/insecure.png' } }, o) });
const k1 = S.parseKhl(kev({}), lgK, NOW);
assert.deepStrictEqual([k1.state, k1.status, k1.home.name, k1.home.score, k1.away.score, k1.away.logo, k1.id], ['post', 'Завершён', 'Динамо Мн', '3', '2', '', 'k:khl#902720']);
const k2 = S.parseKhl(kev({ game_state_key: 'not_yet_started', period: null, score: '0:0', start_at: NOW * 1000 + 3600e3 }), lgK, NOW);
assert.deepStrictEqual([k2.state, k2.home.score, k2.status], ['pre', '', '']);
const k3 = S.parseKhl(kev({ game_state_key: 'in_progress', period: 2, score: '1:1' }), lgK, NOW);
assert.deepStrictEqual([k3.state, k3.status], ['in', 'LIVE · 2 пер.']);
assert.strictEqual(S.parseKhl({ event: { id: 1 } }, lgK, NOW), null);

// --- таблицы ---
const st = (o) => Object.keys(o).map(k => ({ name: k, value: parseFloat(o[k]) || 0, displayValue: String(o[k]) }));
const soccerJson = { children: [{ name: 'League', standings: { entries: [
    { team: { id: '2', displayName: 'Бета', logos: [{ href: 'https://l/b.png' }] }, stats: st({ gamesPlayed: 5, wins: 2, ties: 1, losses: 2, pointsFor: 7, pointsAgainst: 6, points: 7, rank: 2 }) },
    { team: { id: '1', displayName: 'Альфа' }, stats: st({ gamesPlayed: 5, wins: 4, ties: 0, losses: 1, pointsFor: 9, pointsAgainst: 3, points: 12, rank: 1 }) }] } }] };
const tbl = S.parseEspnTable(soccerJson, 'soccer');
assert.deepStrictEqual([tbl.cols.length, tbl.groups.length, tbl.groups[0].name], [6, 1, '']);
assert.deepStrictEqual(tbl.groups[0].rows.map(r => r.name + r.pos), ['Альфа1', 'Бета2'], 'строки по месту');
assert.deepStrictEqual(tbl.groups[0].rows[1].v, ['5', '2', '1', '2', '7:6', '7']);
assert.strictEqual(tbl.groups[0].rows[1].logo, 'https://l/b.png');
// без rank порядок по очкам; несколько групп сохраняют названия
const nhl = S.parseEspnTable({ children: [{ name: 'East', standings: { entries: [{ team: { id: '1', displayName: 'A' }, stats: st({ points: 10 }) }, { team: { id: '2', displayName: 'B' }, stats: st({ points: 30 }) }] } }, { name: 'West', standings: { entries: [{ team: { id: '3', displayName: 'C' }, stats: st({ points: 1 }) }] } }] }, 'hockey');
assert.deepStrictEqual([nhl.groups.map(g => g.name), nhl.groups[0].rows.map(r => r.name)], [['East', 'West'], ['B', 'A']]);
assert.strictEqual(S.parseEspnTable(soccerJson, 'tennis'), null, 'у тенниса таблицы нет');
assert.strictEqual(S.hasTable('e:tennis/atp'), false);
assert.strictEqual(S.hasTable('e:soccer/eng.1') && S.hasTable('k:khl') && S.hasTable('t:4354'), true);
// F1: два зачёта
const f1 = S.parseEspnTable({ children: [{ name: 'Driver Standings', standings: { entries: [{ athlete: { id: '9', displayName: 'Пилот' }, stats: st({ rank: 1, championshipPts: 100 }) }] } }, { name: 'Constructor Standings', standings: { entries: [{ team: { id: '5', displayName: 'Команда' }, stats: st({ rank: 1, points: 150 }) }] } }] }, 'racing');
assert.deepStrictEqual([f1.groups.map(g => g.name), f1.groups[0].rows[0].v, f1.groups[1].rows[0].v], [['Личный зачёт', 'Кубок конструкторов'], ['100'], ['150']]);
// TheSportsDB
const tt = S.parseTsdbTable({ table: [{ idTeam: '7', strTeam: 'Зоря', intRank: '2', intPlayed: '10', intWin: '5', intDraw: '2', intLoss: '3', intGoalsFor: '12', intGoalsAgainst: '9', intPoints: '17' }, { idTeam: '8', strTeam: 'Шахтёр', intRank: '1', intPlayed: '10', intWin: '7', intDraw: '1', intLoss: '2', intGoalsFor: '20', intGoalsAgainst: '5', intPoints: '22' }] });
assert.deepStrictEqual([tt.groups[0].rows.map(r => r.name), tt.groups[0].rows[1].v], [['Шахтёр', 'Зоря'], ['10', '5', '2', '3', '12:9', '17']]);
assert.strictEqual(S.parseTsdbTable({ table: null }), null);
// КХЛ: последний сезон, конференции, сортировка по очкам
const kt = (id, name, pts, conf) => ({ id, name, gp: '10', w: '3', otw: '1', sow: '1', otl: '1', sol: '1', l: '3', pts: String(pts), pts_pct: '50', gf: '20', ga: '15', conference: conf, image: 'https://i/k.png' });
const khlT = S.parseKhlTable([{ season: '2024/2025', stages: [{ type: 'regular', regular: [kt(1, 'Старый', 99, 'З')] }] }, { season: '2026/2027', stages: [{ type: 'regular', regular: [kt(2, 'Б', 10, 'Запад'), kt(3, 'А', 20, 'Запад'), kt(4, 'В', 5, 'Восток')] }, { type: 'playoff', regular: [] }] }]);
assert.deepStrictEqual([khlT.groups.map(g => g.name), khlT.groups[0].rows.map(r => r.name + r.pos), khlT.groups[0].rows[0].v], [['Запад', 'Восток'], ['А1', 'Б2'], ['10', '5', '2', '3', '20:15', '20']]);
// любимые в таблице
const fr = S.favInTable(khlT, [{ lg: 'k:khl', id: '2' }, { lg: 'k:khl', id: '4' }, { lg: 'e:soccer/eng.1', id: '3' }], 'k:khl');
assert.deepStrictEqual(fr.map(r => r.name + r.pos + r.group), ['Б2Запад', 'В1Восток']);
// --- где смотреть ---
['Everton:Эвертон', 'Liverpool:Ливерпуль', 'Manchester City:Манчестер Сити', 'Tottenham Hotspur:Тоттенхэм Хотспур', 'Leicester City:Лестер Сити', 'Chelsea:Челси', 'Fulham:Фулхэм', 'Celtic:Селтик', 'Wolverhampton Wanderers:Вулверхэмптон Вондерерс', 'Real Madrid:Реал Мадрид', 'Barcelona:Барселона', 'Juventus:Ювентус', 'Borussia Dortmund:Боруссия Дортмунд', 'Zenit St Petersburg:Зенит']
    .forEach(p => { const [en, ru] = p.split(':'); const w = S.teamWords(ru); assert.ok(S.teamWords(en).length && w.length, en); assert.ok(S.teamWords(en).filter(k => w.indexOf(k) >= 0).length >= 1, 'скелеты ' + en + ' и ' + ru + ' пересекаются: ' + S.teamWords(en) + ' / ' + w); });
const mk = (id, h, a, start) => ({ id, lg: 'e:soccer/eng.1', name: h + ' at ' + a, start, end: 0, state: 'pre', status: '', tour: false, home: { id: '1', name: h, logo: '', score: '' }, away: { id: '2', name: a, logo: '', score: '' }, venue: '', tv: [] });
const T0 = S.isoSec('2026-12-07T17:30Z');
const channels = [{ id: 'm1', name: 'Матч! Футбол 1', group: 'Спорт' }, { id: 'm2', name: 'Матч! Футбол 2', group: 'Спорт' }, { id: 'n1', name: 'Первый канал', group: 'Федеральные' }, { id: 'x', name: 'Sport News 18+', group: 'Взрослые' }, { id: 'eu', name: 'Eurosport 1', group: 'Спорт' }];
const epg = {
    m1: [[T0 - 7200, T0 - 600, 'Футбол. Обзор тура', ''], [T0 - 300, T0 + 8000, 'Футбол. Чемпионат Англии. Эвертон — Фулхэм. Прямая трансляция', '']],
    m2: [[T0 + 600, T0 + 9000, 'Футбол. Чемпионат Англии. Ливерпуль — Челси', 'Прямая трансляция'], [T0 - 9000, T0 - 8000, 'Футбол. Эвертон — Фулхэм (запись)', '']],
    n1: [[T0, T0 + 3600, 'Новости', 'Эвертон и Фулхэм упомянуты в выпуске']],
    eu: [[T0 - 3600, T0 + 3600, 'Теннис', '']]
};
const progsOf = (ch) => epg[ch.id] || [];
const evA = mk('A', 'Everton', 'Fulham', T0), evB = mk('B', 'Liverpool', 'Manchester City', T0), evC = mk('C', 'Fulham', 'Everton', T0 + 86400);
const bc = S.findBroadcasts([evA, evB, evC, { id: 'T', tour: true, home: null, away: null, start: T0 }], channels, progsOf, T0);
assert.deepStrictEqual((bc.byEvent.A || []).map(m => m.ch.id), ['m1'], 'эвертон—фулхэм: по программе; запись другого дня и новости с упоминанием не подходят');
// обзор после настоящей трансляции
const bc3 = S.findBroadcasts([evA], [{ id: 'r', name: 'Обзор ТВ' }, { id: 'l', name: 'Лайв ТВ' }], (ch) => ch.id === 'r' ? [[T0, T0 + 3000, 'Эвертон — Фулхэм. Обзор матча', '']] : [[T0 + 900, T0 + 9000, 'Футбол. Эвертон — Фулхэм', '']], T0);
assert.deepStrictEqual(bc3.byEvent.A.map(m => m.ch.id), ['l', 'r'], 'прямая трансляция выше обзора');
assert.strictEqual(bc.byEvent.B, undefined, 'ливерпуль — челси не годится для ливерпуль — сити');
assert.strictEqual(bc.byEvent.C, undefined, 'через сутки — нет передачи');
assert.deepStrictEqual(bc.sport.map(c => c.id), ['m1', 'm2', 'eu'], 'спортивные каналы по названию и группе, без 18+');
// алиасы и русские названия КХЛ
const khlEv = { id: 'K', lg: 'k:khl', name: '', start: T0, end: 0, state: 'pre', tour: false, home: { id: '38', name: 'Динамо Мн', score: '' }, away: { id: '8', name: 'Динамо М', score: '' }, tv: [] };
const psg = mk('P', 'Paris Saint-Germain', 'Bayern Munich', T0);
const bc2 = S.findBroadcasts([khlEv, psg], [{ id: 'k', name: 'КХЛ ТВ', group: '' }, { id: 'f', name: 'Футбол', group: '' }], (ch) => ch.id === 'k' ? [[T0, T0 + 9000, 'Хоккей. КХЛ. Динамо Минск — Динамо Москва', '']] : [[T0 - 600, T0 + 8000, 'Лига чемпионов. ПСЖ — Бавария', '']], T0);
assert.deepStrictEqual([(bc2.byEvent.K || []).map(m => m.ch.id), (bc2.byEvent.P || []).map(m => m.ch.id)], [['k'], ['f']], 'КХЛ по-русски и алиасы ПСЖ/Бавария');

// российские лиги: город в названии команды в телепрограмме опускают
const rpl = Object.assign(mk('R', 'Akron Tolyatti', 'Gazovik Orenburg', T0), { lg: 'e:soccer/rus.1' });
const progR = () => [[T0, T0 + 8000, 'Футбол. Чемпионат России. Акрон — Газовик', '']];
assert.ok(S.findBroadcasts([rpl], [{ id: 'q', name: 'Матч' }], progR, T0).byEvent.R, 'РПЛ: по первому слову');
assert.strictEqual(S.findBroadcasts([Object.assign({}, rpl, { lg: 'e:soccer/eng.2' })], [{ id: 'q', name: 'Матч' }], progR, T0).byEvent.R, undefined, 'в других лигах требуем название целиком');

// --- группировка и избранное ---
const g = S.groupByDay([{ start: S.isoSec('2026-12-07T10:00Z') }, { start: S.isoSec('2026-12-06T10:00Z') }, { start: S.isoSec('2026-12-07T09:00Z') }]);
assert.ok(g.length >= 2 && g[0].ts < g[1].ts);
assert.ok(S.isFav(ev, [{ lg: 'e:soccer/eng.1', id: '370' }]));
assert.ok(!S.isFav(ev, [{ lg: 'e:soccer/eng.2', id: '370' }]), 'команда привязана к лиге');

// --- загрузка с заглушками ---

// ---- реальные названия ESPN ↔ русские формы телепрограммы (таблица)
{
const T={
eng:[['AFC Bournemouth','Борнмут'],['Arsenal','Арсенал'],['Aston Villa','Астон Вилла'],['Brentford','Брентфорд'],['Brighton & Hove Albion','Брайтон'],['Chelsea','Челси'],['Coventry City','Ковентри'],['Crystal Palace','Кристал Пэлас'],['Everton','Эвертон'],['Fulham','Фулхэм'],['Hull City','Халл Сити'],['Ipswich Town','Ипсвич'],['Leeds United','Лидс Юнайтед'],['Liverpool','Ливерпуль'],['Manchester City','Манчестер Сити'],['Manchester United','Манчестер Юнайтед'],['Newcastle United','Ньюкасл'],['Nottingham Forest','Ноттингем Форест'],['Sunderland','Сандерленд'],['Tottenham Hotspur','Тоттенхэм']],
esp:[['Alavés','Алавес'],['Athletic Club','Атлетик Бильбао'],['Atlético Madrid','Атлетико Мадрид'],['Barcelona','Барселона'],['Celta Vigo','Сельта'],['Deportivo','Депортиво'],['Elche','Эльче'],['Espanyol','Эспаньол'],['Getafe','Хетафе'],['Levante','Леванте'],['Málaga','Малага'],['Osasuna','Осасуна'],['Racing Santander','Расинг Сантандер'],['Rayo Vallecano','Райо Вальекано'],['Real Betis','Бетис'],['Real Madrid','Реал Мадрид'],['Real Sociedad','Реал Сосьедад'],['Sevilla','Севилья'],['Valencia','Валенсия'],['Villarreal','Вильярреал']],
ger:[['1. FC Union Berlin','Унион Берлин'],['Bayer Leverkusen','Байер'],['Bayern Munich','Бавария'],['Borussia Dortmund','Боруссия Дортмунд'],['Borussia Mönchengladbach','Боруссия Мёнхенгладбах'],['Eintracht Frankfurt','Айнтрахт Франкфурт'],['FC Augsburg','Аугсбург'],['FC Cologne','Кёльн'],['Hamburg SV','Гамбург'],['Mainz','Майнц'],['RB Leipzig','РБ Лейпциг'],['SC Freiburg','Фрайбург'],['SC Paderborn 07','Падерборн'],['SV Elversberg','Эльверсберг'],['Schalke 04','Шальке'],['TSG Hoffenheim','Хоффенхайм'],['VfB Stuttgart','Штутгарт'],['Werder Bremen','Вердер']],
ita:[['AC Milan','Милан'],['AS Roma','Рома'],['Atalanta','Аталанта'],['Bologna','Болонья'],['Cagliari','Кальяри'],['Como','Комо'],['Fiorentina','Фиорентина'],['Frosinone','Фрозиноне'],['Genoa','Дженоа'],['Internazionale','Интер'],['Juventus','Ювентус'],['Lazio','Лацио'],['Lecce','Лечче'],['Monza','Монца'],['Napoli','Наполи'],['Parma','Парма'],['Sassuolo','Сассуоло'],['Torino','Торино'],['Udinese','Удинезе'],['Venezia','Венеция']],
fra:[['AJ Auxerre','Осер'],['AS Monaco','Монако'],['Angers','Анже'],['Brest','Брест'],['Le Havre AC','Гавр'],['Le Mans','Ле-Ман'],['Lens','Ланс'],['Lille','Лилль'],['Lorient','Лорьян'],['Lyon','Лион'],['Marseille','Марсель'],['Nice','Ницца'],['Paris FC','Пари'],['Paris Saint-Germain','ПСЖ'],['Stade Rennais','Ренн'],['Strasbourg','Страсбур'],['Toulouse','Тулуза'],['Troyes','Труа']]
};
const R={rus:[['Akhmat Grozny','Ахмат'],['Akron Tolyatti','Акрон'],['CSKA Moscow','ЦСКА'],['Dinamo Moscow','Динамо'],['Dynamo Makhachkala','Динамо Махачкала'],['FC Baltika Kaliningrad','Балтика'],['Fakel Voronezh','Факел'],['Gazovik Orenburg','Газовик'],['Krasnodar','Краснодар'],['Krylia Sovetov','Крылья Советов'],['Lokomotiv Moscow','Локомотив'],['Rodina Moscow','Родина'],['Rostov','Ростов'],['Rubin Kazan','Рубин'],['Spartak Moscow','Спартак'],['Zenit St Petersburg','Зенит']]};
    const KNOWN_MISS = { 'Paris FC': 1 };   // «Пари» неотличимо от «Пари Сен-Жермен»
    function checkGroups(groups, loose) {
        Object.keys(groups).forEach(function (lg) {
            groups[lg].forEach(function (p) {
                if (!KNOWN_MISS[p[0]]) assert.ok(S.matchTeam(p[0], 'Футбол. ' + p[1] + ' — Ктото', loose), 'не найдено: ' + p[0] + ' ~ ' + p[1]);
                groups[lg].forEach(function (q) { if (q[0] !== p[0]) assert.ok(!S.matchTeam(p[0], 'Футбол. ' + q[1] + ' — Ктото', loose), 'ложное: ' + p[0] + ' на «' + q[1] + '»'); });
            });
        });
    }
    checkGroups(T, false);
    checkGroups(R, true);
}
(async () => {
    const calls = [];
    const day = S.ymd(NOW), tomorrow = S.ymd(NOW + 86400);
    raw.status.type = { state: 'post', shortDetail: 'FT' };
    const deps = {
        now: () => NOW, wait: () => Promise.resolve(),
        get: (u) => {
            calls.push(u);
            if (u.indexOf('thesportsdb') >= 0) return Promise.resolve({ events: [{ idEvent: '5', strTimestamp: '2026-12-07T11:00:00', strHomeTeam: 'Z', strAwayTeam: 'K' }] });
            if (u.indexOf('dates=' + tomorrow) >= 0) return Promise.reject(new Error('503'));
            return Promise.resolve({ events: u.indexOf('dates=' + day) >= 0 ? [raw] : [] });
        }
    };
    const r = await S.loadLeagues(deps, ['e:soccer/eng.1', 't:4354'], { tsdbGap: 0 });
    assert.strictEqual(r.total, 8 + 2);
    assert.strictEqual(r.failed, 1, 'сбой одного дня не валит остальные');
    assert.deepStrictEqual(r.events.map(e => e.id), ['e:soccer/eng.1#1', 't:4354#5']);
    const before = calls.length;
    await S.loadLeagues(deps, ['e:soccer/eng.1', 't:4354'], { tsdbGap: 0 });
    assert.ok(calls.length - before <= 1, 'повторная загрузка идёт из кэша (кроме упавшего дня)');
    const all = await S.loadLeagues({ now: () => NOW, wait: () => Promise.resolve(), get: () => Promise.reject(new Error('x')) }, ['e:hockey/nhl'], { force: true });
    assert.deepStrictEqual([all.events.length, all.failed, all.total], [0, 8, 8]);
    const tm = await S.loadTeams({ now: () => NOW, get: () => Promise.resolve({ sports: [{ leagues: [{ teams: [{ team: { id: 2, displayName: 'Б', logos: [{ href: 'https://l/b.png' }] } }, { team: { id: 1, displayName: 'А' } }, { team: {} }] }] }] }) }, 'e:soccer/eng.1');
    assert.deepStrictEqual(tm.map(t => t.name), ['А', 'Б']);
    assert.deepStrictEqual(await S.loadTeams({ now: () => NOW, get: () => Promise.reject(new Error('no')) }, 'e:tennis/atp'), [], 'у лиг без команд список пуст');

    // загрузка таблицы: сезон TheSportsDB подбирается перебором, результат кэшируется
    S.clearCache();
    const tcalls = [];
    const tsd = { now: () => NOW, wait: () => Promise.resolve(), get: (u) => { tcalls.push(u); return Promise.resolve(u.indexOf('s=2026') > 0 && u.indexOf('s=2026-') < 0 ? { table: [{ idTeam: '1', strTeam: 'К', intRank: '1', intPoints: '3' }] } : { table: null }); } };
    const ct = await S.loadTable(tsd, 't:4649');
    assert.ok(ct && ct.groups[0].rows.length === 1 && tcalls.length === 2, 'после 2026-2027 пробуется календарный 2026');
    await S.loadTable(tsd, 't:4649');
    assert.strictEqual(tcalls.length, 2, 'повторный запрос из кэша');
    assert.strictEqual(await S.loadTable(tsd, 'e:tennis/atp'), null);
    // любимые F1: команды и пилоты с группами
    S.clearCache();
    const f1urls = [];
const f1d = { now: () => NOW, wait: () => Promise.resolve(), get: (u) => { f1urls.push(u); return Promise.resolve({ children: [
    { name: 'Driver Standings', standings: { entries: [{ athlete: { id: '5829', displayName: 'Kimi Antonelli', flag: { href: 'https://f/i.png' } } }] } },
    { name: 'Constructor Standings', standings: { entries: [{ team: { id: '106842', displayName: 'Ferrari' } }] } }] }); } };
const f1f = await S.loadTeams(f1d, 'e:racing/f1');
assert.deepStrictEqual(f1f.map(t => t.group + ':' + t.name), ['Команды:Ferrari', 'Пилоты:Kimi Antonelli']);
assert.ok(f1urls.every(u => u.indexOf('/apis/v2/') > 0), 'без эндпоинта teams: у него нет CORS');
// командные лиги ESPN: из таблицы; если таблицы нет — из матчей
S.clearCache();
const eu = [];
const ed = { now: () => NOW, wait: () => Promise.resolve(), get: (u) => { eu.push(u); return u.indexOf('/standings') > 0 ? Promise.resolve({ children: [{ name: 'L', standings: { entries: [{ team: { id: '2', displayName: 'Б' } }, { team: { id: '1', displayName: 'А' } }] } }] }) : Promise.resolve({}); } };
assert.deepStrictEqual((await S.loadTeams(ed, 'e:soccer/eng.1')).map(t => t.name), ['А', 'Б']);
assert.ok(eu.every(u => u.indexOf('/teams') < 0));
S.clearCache();
const cup = { now: () => NOW, wait: () => Promise.resolve(), get: (u) => u.indexOf('/standings') > 0 ? Promise.reject(new Error('404')) : u.indexOf('/teams') > 0 ? Promise.reject(new Error('cors')) : Promise.resolve({ events: [raw] }) };
raw.status.type = { state: 'post', shortDetail: 'FT' };
assert.deepStrictEqual((await S.loadTeams(cup, 'e:soccer/eng.fa')).map(t => t.name), ['Everton', 'Fulham']);

    // команды TheSportsDB: поиск по названию лиги + команды из матчей; чужая лига в ответе отбрасывается
    S.clearCache();
    const urls = [];
    const tdeps = { now: () => NOW, wait: () => Promise.resolve(), get: (u) => { urls.push(u); return Promise.resolve(
        u.indexOf('search_all_teams') >= 0 ? { teams: [{ idTeam: '1', strTeam: 'Ак Барс', strLeague: 'Ukrainian Premier League' }, { idTeam: '9', strTeam: 'Wigan', strLeague: 'English League 1' }] }
        : u.indexOf('eventsnextleague') >= 0 ? { events: [{ idEvent: '1', idHomeTeam: '1', strHomeTeam: 'Ак Барс', idAwayTeam: '2', strAwayTeam: 'Авангард', strAwayTeamBadge: 'https://b/a.png' }] }
        : { events: [{ idEvent: '2', idHomeTeam: '3', strHomeTeam: 'Салават', idAwayTeam: '2', strAwayTeam: 'Авангард' }] }); } };
    const khl = await S.loadTeams(tdeps, 't:4354');
    assert.deepStrictEqual(khl.map(t => t.name), ['Авангард', 'Ак Барс', 'Салават']);
    assert.ok(urls.every(u => u.indexOf('lookup_all_teams') < 0) && urls.some(u => u.indexOf('l=Ukrainian_Premier_League') > 0));
    assert.ok(!khl.some(t => t.name === 'Wigan'), 'команды чужой лиги не попадают в список');
    // КХЛ: страницы по 16 игр читаются до короткой; игра и её трансляция (type 24) схлопываются в одну запись
    S.clearCache();
    const kcalls = [];
    const full = Array.from({ length: 16 }, (_, i) => kev({ id: 100 + i, khl_id: 500 + i, match_id: String(500 + i), start_at: NOW * 1000 + (i + 1) * 60e3, game_state_key: 'not_yet_started' }));
    const kdeps = { now: () => NOW, wait: () => Promise.resolve(), get: (u) => { kcalls.push(u); return Promise.resolve(u.indexOf('page=1') > 0 ? full : [kev({ id: 7, match_id: '500', type_id: 24, start_at: NOW * 1000 + 60e3, game_state_key: 'not_yet_started' })]); } };
    const kr = await S.loadLeagues(kdeps, ['k:khl'], { tsdbGap: 0 });
    assert.strictEqual(kcalls.length, 2, 'вторая страница читается, третья нет');
    assert.ok(kcalls[0].indexOf('q%5Bstart_at_gt_time_from_unixtime%5D=') > 0 && kcalls[0].indexOf('locale=ru') > 0);
    assert.strictEqual(kr.events.length, 16, 'трансляция того же матча не дублирует игру');
    assert.strictEqual(kr.failed, 0);
    // перерыв в сезоне: ближайшие игры КХЛ и TheSportsDB через 9 дней всё равно попадают в ленту, а ESPN остаётся в окне недели
    S.clearCache();
    const later = (days, extra) => kev(Object.assign({ id: 900 + days, khl_id: 900 + days, match_id: String(900 + days), start_at: NOW * 1000 + days * 86400e3, game_state_key: 'not_yet_started' }, extra || {}));
    const kfar = { now: () => NOW, wait: () => Promise.resolve(), get: (u) => u.indexOf('thesportsdb') >= 0 ? Promise.resolve({ events: [{ idEvent: '31', strTimestamp: '2026-12-20T11:00:00', strHomeTeam: 'A', strAwayTeam: 'B' }, { idEvent: '32', strTimestamp: '2027-03-30T11:00:00', strHomeTeam: 'C', strAwayTeam: 'D' }] }) : u.indexOf('khl.api') >= 0 ? Promise.resolve([later(9), later(40)]) : Promise.resolve({ events: [] }) };
    const fr2 = await S.loadLeagues(kfar, ['k:khl', 't:4354'], { tsdbGap: 0 });
    assert.deepStrictEqual(fr2.events.map(e => e.id).sort(), ['k:khl#909', 't:4354#31'], 'дальше трёх недель не показываем');
    const kt = await S.loadTeams({ now: () => NOW, get: () => Promise.resolve([{ team: { id: 16, name: 'ЦСКА', image: 'https://i/c.png' } }, { team: { id: 8, name: 'Динамо М' } }, {}]) }, 'k:khl');
    assert.deepStrictEqual(kt.map(t => t.name), ['Динамо М', 'ЦСКА']);

    if (process.argv[2] === 'live') {
        S.clearCache();
        const live = { now: () => Math.floor(Date.now() / 1000), wait: (ms) => new Promise(r => setTimeout(r, ms)), get: (u) => fetch(u).then(x => { if (!x.ok) throw new Error(u + ' ' + x.status); return x.json(); }) };
        const res = await S.loadLeagues(live, ['e:soccer/rus.1', 'e:basketball/nba', 'k:khl'], { tsdbGap: 2500 });
        console.log('live: событий', res.events.length, 'сбоев', res.failed, 'из', res.total);
        assert.ok(res.events.length > 0);
        const teams = await S.loadTeams(live, 'e:soccer/rus.1');
        console.log('live: команд РПЛ', teams.length);
        const kt2 = await S.loadTeams(live, 'k:khl');
        console.log('live: команд КХЛ', kt2.length);
        assert.ok(kt2.length >= 20 && kt2.some(t => t.name === 'ЦСКА'));
        assert.ok(teams.length >= 10);
    }
    console.log('sport tests ok');
})().catch(e => { console.error(e); process.exit(1); });
