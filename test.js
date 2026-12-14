// node test.js [ссылка на плейлист]. Без ссылки гоняет только синтетические проверки.
const assert = require('assert');
const C = require('./core.js');

// --- парсер ---
const sample = [
    '﻿#EXTM3U url-tvg="https://e/x.xml.gz,https://other"',
    '#EXTINF:0 tvg-id="ch1" tvg-name="A" tvg-logo="http://l/a.png" tvg-rec="7", Первый HD',
    '#EXTGRP:1. Federal/Федеральные',
    'http://h/ch1/mono.m3u8?token=t',
    '#EXTINF:-1 tvg-id="ch2" tvg-logo="bad" group-title="Кино" catchup="append" catchup-source="?s=${start}&e=${end}" catchup-days="3",B, C',
    '#EXTVLCOPT:http-referrer=http://r/',
    'http://h/ch2.m3u8|user-agent=UA',
    '#EXTINF:0,Без урл', 'rtmp://nope', ''
].join('\n');
const p = C.parseM3U(sample);
assert.strictEqual(p.epg, 'https://e/x.xml.gz');
assert.strictEqual(p.channels.length, 2);
const [a, b] = p.channels;
assert.deepStrictEqual([a.id, a.name, a.group, a.groupOrder, a.logo], ['ch1', 'Первый HD', 'Federal/Федеральные', 1, 'http://l/a.png']);
assert.deepStrictEqual(a.catchup, { type: 'shift', source: '', days: 7 });
assert.deepStrictEqual([b.name, b.logo, b.group, b.referer, b.ua, b.url], ['C', '', 'Кино', 'http://r/', 'UA', 'http://h/ch2.m3u8']);
assert.throws(() => C.parseM3U('<html>'));

// --- архив ---
assert.strictEqual(C.catchupUrl(a, 100, 200, 300), 'http://h/ch1/mono.m3u8?token=t&utc=100&lutc=300');
assert.strictEqual(C.catchupUrl(b, 100, 200, 300), 'http://h/ch2.m3u8?s=100&e=200');
assert.strictEqual(C.catchupUrl({ url: 'u', catchup: null }, 1, 2), '');

// timeshift="7" (hls.gd), flussonic, flussonic-ts, xc, append с существующим query, относительный/пустой default, даты и шапка #EXTM3U
const archPl = C.parseM3U([
    '#EXTM3U catchup="flussonic" catchup-days="5"',
    '#EXTINF:0 tvg-id="c1" timeshift="7", HlsGd',
    'https://ru3.hls.gd/ch001/mono.m3u8?token=tok',
    '#EXTINF:0 tvg-id="c2", InheritFlussonic',
    'http://s/ch/index.m3u8?token=t',
    '#EXTINF:0 tvg-id="c3" catchup="Flussonic" catchup-days="3", FlussonicVideo',
    'http://s/ch/video.m3u8?token=t',
    '#EXTINF:0 tvg-id="c4" catchup="flussonic-ts" catchup-days="3", FlussonicTs',
    'http://s/ch/mpegts?token=t',
    '#EXTINF:0 tvg-id="c5" catchup="xc" catchup-days="3", Xc',
    'http://s:8080/live/user/pass/12345.m3u8',
    '#EXTINF:0 tvg-id="c6" catchup="append" catchup-source="?utc=${start}&lutc=${timestamp}" catchup-days="3", AppendQ',
    'http://s/ch/mono.m3u8?token=t',
    '#EXTINF:0 tvg-id="c7" catchup="default" catchup-source="archive-${start}-${duration}.m3u8" catchup-days="3", RelSrc',
    'http://s/ch/mono.m3u8?token=t',
    '#EXTINF:0 tvg-id="c8" catchup="default" catchup-source="http://s/a/${(b)Y}-${(b)m}-${(b)d}/${(b)H}-${(b)M}-${(e)H}.m3u8" catchup-days="3", DateTpl',
    'http://s/ch/live.m3u8',
    '#EXTINF:0 tvg-id="c9" catchup="default" catchup-days="3", EmptyDefault',
    'http://s/ch/live.m3u8',
    '#EXTINF:0 tvg-id="c10" timeshift="0", NoArch',
    'http://s/ch/live.m3u8',
    '#EXTINF:0 tvg-id="c11" catchup-type=shift timeshift=4, Unquoted',
    'http://s/ch/live.m3u8'
].join('\n'));
const tStart = Date.UTC(2026, 11, 14, 4, 30, 0) / 1000;
const tEnd = tStart + 3600;
const tNow = tStart + 7200;
const byId = Object.fromEntries(archPl.channels.map(c => [c.id, c]));
// c1 наследует hType=flussonic из шапки, но проверим отдельно плейлист без catchup в шапке (как у hls.gd)
const hlsGd = C.parseM3U('#EXTM3U url-tvg="https://epg.team/3.1.xml.gz"\n#EXTINF:0 tvg-id="ch001" timeshift="7", Первый HD\nhttps://ru3.hls.gd/ch001/mono.m3u8?token=tok').channels[0];
assert.deepStrictEqual(hlsGd.catchup, { type: 'shift', source: '', days: 7 });
assert.strictEqual(C.catchupUrl(hlsGd, tStart, tEnd, tNow), 'https://ru3.hls.gd/ch001/mono.m3u8?token=tok&utc=' + tStart + '&lutc=' + tNow);
assert.strictEqual(C.catchupUrl(byId.c1, tStart, tEnd, tNow), 'https://ru3.hls.gd/ch001/mono-' + tStart + '-3600.m3u8?token=tok');
assert.strictEqual(C.catchupUrl(byId.c2, tStart, tEnd, tNow), 'http://s/ch/index-' + tStart + '-3600.m3u8?token=t');
assert.strictEqual(C.catchupUrl(byId.c3, tStart, tEnd, tNow), 'http://s/ch/archive-' + tStart + '-3600.m3u8?token=t');
assert.strictEqual(C.catchupUrl(byId.c4, tStart, tEnd, tNow), 'http://s/ch/timeshift_abs-' + tStart + '.ts?token=t');
assert.strictEqual(C.catchupUrl(byId.c5, tStart, tEnd, tNow), 'http://s:8080/timeshift/user/pass/60/2026-12-14:04-30/12345.m3u8');
assert.strictEqual(C.catchupUrl(byId.c6, tStart, tEnd, tNow), 'http://s/ch/mono.m3u8?token=t&utc=' + tStart + '&lutc=' + tNow);
assert.strictEqual(C.catchupUrl(byId.c7, tStart, tEnd, tNow), 'http://s/ch/archive-' + tStart + '-3600.m3u8?token=t');
assert.strictEqual(C.catchupUrl(byId.c8, tStart, tEnd, tNow), 'http://s/a/2026-12-14/04-30-05.m3u8');
assert.strictEqual(C.catchupUrl(byId.c9, tStart, tEnd, tNow), 'http://s/ch/live.m3u8?utc=' + tStart + '&lutc=' + tNow);
assert.strictEqual(byId.c10.catchup, null);
assert.deepStrictEqual(byId.c11.catchup, { type: 'shift', source: '', days: 4 });

// безопасность прототипа, краевые URL (без пути, /root, //cdn, пробелы/одинарные кавычки), flussonic-варианты, xc, none и Infinity
const edgePl = C.parseM3U([
    '#EXTM3U catchup="flussonic" catchup-days="5"',
    '#EXTINF:0 tvg-id="e1" catchup="default" catchup-source="http://s/${constructor}/${__proto__}/${start}.m3u8" catchup-days="3", ProtoSafe',
    'http://s/live.m3u8',
    '#EXTINF:0 tvg-id="e2" catchup="default" catchup-source="archive-${start}.m3u8" catchup-days="3", HostOnlyRel',
    'http://s',
    '#EXTINF:0 tvg-id="e3" catchup="default" catchup-source="/root/archive.m3u8" catchup-days="3", RootRel',
    'https://s/a/b/live.m3u8?token=t',
    '#EXTINF:0 tvg-id="e4" catchup="default" catchup-source="//cdn.s/a.m3u8" catchup-days="3", ProtoRel',
    'https://s/live.m3u8',
    "#EXTINF:0 tvg-id='e5' catchup='default' catchup-source=' ?utc=${start} ' catchup-days='3', SpacedSingle",
    'http://s/live.m3u8?token=t',
    '#EXTINF:0 tvg-id="e6" catchup="flussonic-ts" catchup-days="3", FsTsHostOnly',
    'http://s',
    '#EXTINF:0 tvg-id="e7" catchup="flussonic" catchup-days="3", FsWithTs',
    'http://s/ch/stream.ts?token=t',
    '#EXTINF:0 tvg-id="e8" catchup="flussonic" catchup-days="3", FsNoExt',
    'http://s/ch/live',
    '#EXTINF:0 tvg-id="e9" catchup="fs" catchup-days="3", FsAlias',
    'http://s/ch/index.m3u8?token=t',
    '#EXTINF:0 tvg-id="e10" catchup="xc" catchup-days="3", XcNoLiveNoExt',
    'http://s:8080/user/pass/9876',
    '#EXTINF:0 tvg-id="e11" catchup="xc" catchup-days="3", XcFallback',
    'http://s:8080/custom/stream.m3u8?token=t',
    '#EXTINF:0 tvg-id="e12" catchup="none", NoneOverridesHead',
    'http://s/live.m3u8',
    '#EXTINF:0 tvg-id="e13" timeshift="Infinity", InfDays',
    'http://s/live.m3u8'
].join('\n'));
const eById = Object.fromEntries(edgePl.channels.map(c => [c.id, c]));
assert.strictEqual(C.catchupUrl(eById.e1, tStart, tEnd, tNow), 'http://s/${constructor}/${__proto__}/' + tStart + '.m3u8');
assert.strictEqual(C.catchupUrl(eById.e2, tStart, tEnd, tNow), 'http://s/archive-' + tStart + '.m3u8');
assert.strictEqual(C.catchupUrl(eById.e3, tStart, tEnd, tNow), 'https://s/root/archive.m3u8?token=t');
assert.strictEqual(C.catchupUrl(eById.e4, tStart, tEnd, tNow), 'https://cdn.s/a.m3u8');
assert.strictEqual(C.catchupUrl(eById.e5, tStart, tEnd, tNow), 'http://s/live.m3u8?token=t&utc=' + tStart);
assert.strictEqual(C.catchupUrl(eById.e6, tStart, tEnd, tNow), 'http://s/timeshift_abs-' + tStart + '.ts');
assert.strictEqual(C.catchupUrl(eById.e7, tStart, tEnd, tNow), 'http://s/ch/timeshift_abs-' + tStart + '.ts?token=t');
assert.strictEqual(C.catchupUrl(eById.e8, tStart, tEnd, tNow), 'http://s/ch/live/archive-' + tStart + '-3600.m3u8');
assert.strictEqual(C.catchupUrl(eById.e9, tStart, tEnd, tNow), 'http://s/ch/index-' + tStart + '-3600.m3u8?token=t');
assert.strictEqual(C.catchupUrl(eById.e10, tStart, tEnd, tNow), 'http://s:8080/timeshift/user/pass/60/2026-12-14:04-30/9876.ts');
assert.strictEqual(C.catchupUrl(eById.e11, tStart, tEnd, tNow), 'http://s:8080/custom/stream.m3u8?token=t&utc=' + tStart + '&lutc=' + tNow);
assert.strictEqual(eById.e12.catchup, null);
assert.strictEqual(eById.e13.catchup, null);
// #EXTM3U catchup="none" не глушит канал с явным timeshift="7", но отключает каналы без своего архива
const noneHeadPl = C.parseM3U('#EXTM3U catchup="none"\n#EXTINF:0 tvg-id="n1" timeshift="7", WithTs\nhttp://s/1.m3u8\n#EXTINF:0 tvg-id="n2", Plain\nhttp://s/2.m3u8');
assert.deepStrictEqual(noneHeadPl.channels[0].catchup, { type: 'shift', source: '', days: 7 });
assert.strictEqual(noneHeadPl.channels[1].catchup, null);

// --- время XMLTV ---
assert.strictEqual(C.xmltvTime('20261129123445 +0000'), Date.UTC(2026, 10, 29, 12, 34, 45) / 1000);
assert.strictEqual(C.xmltvTime('20261129153445 +0300'), C.xmltvTime('20261129123445 +0000'));

// --- статистика ---
const mem = {}, sent = [];
const stat = (kind, y, m, d, on = true) => {
    sent.length = 0;
    C.stat(kind, { on, date: new Date(y, m - 1, d, 12), get: (k, def) => k in mem ? mem[k] : def, set: (k, v) => { mem[k] = v; }, send: p => sent.push(p) });
    return sent.slice();
};
assert.deepStrictEqual(stat('installed', 2026, 12, 7, false), []);
assert.deepStrictEqual(mem, {});
assert.deepStrictEqual(stat('installed', 2026, 12, 7), ['installed/day', 'installed/month']);
assert.deepStrictEqual(stat('used', 2026, 12, 7), ['used/day', 'used/month']);
assert.deepStrictEqual(stat('installed', 2026, 12, 7), []);
assert.deepStrictEqual(stat('installed', 2026, 12, 8), ['installed/day']);
assert.deepStrictEqual(stat('installed', 2027, 1, 8), ['installed/day', 'installed/month']);

// --- XMLTV из синтетического потока: разрез посреди тега, фильтры по каналу и окну ---
(async () => {
    const xml = '<tv><channel id="ch1"><display-name>Первый</display-name></channel>' +
        '<programme channel="ch1" start="20261201000000 +0000" stop="20261201010000 +0000"><title>Новости &amp; погода</title></programme>' +
        '<programme channel="ch1" start="20261201020000 +0000" stop="20261201030000 +0000"><title><![CDATA[A <b> & B]]></title></programme>' +
        '<programme channel="chX" start="20261201000000 +0000" stop="20261201010000 +0000"><title>Чужой</title></programme>' +
        '<programme channel="ch1" start="20250101000000 +0000" stop="20250101010000 +0000"><title>Старое</title></programme></tv>';
    const bytes = new TextEncoder().encode(xml);
    const fakeFetch = async () => ({ ok: true, body: new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 37) c.enqueue(bytes.slice(i, i + 37)); c.close(); } }) });
    const got = [];
    const from = C.xmltvTime('20261130000000'), to = C.xmltvTime('20261203000000');
    const n = await C.loadEpg('http://x/e.xml', { fetch: fakeFetch, accept: (id, s, e) => id === 'ch1' && e >= from && s <= to, onBatch: x => got.push(...x) });
    assert.strictEqual(n, 2);
    assert.strictEqual(got[0].title, 'Новости & погода');
    assert.strictEqual(got[1].title, 'A <b> & B');

    // числовые сущности: &#34; &#x22;
    const q = await C.loadEpg('http://x/e.xml', { fetch: async () => ({ ok: true, body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('<programme channel="a" start="20261201000000" stop="20261201010000"><title>Миссия &#34;НЛО&#x22; &#171;x&#187;</title></programme>')); c.close(); } }) }), accept: () => true, onBatch: x => assert.strictEqual(x[0].title, 'Миссия "НЛО" «x»') });
    assert.strictEqual(q, 1);

    // поток без </programme> не должен копиться бесконечно
    const endless = async () => ({ ok: true, body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('<programme x="' + 'a'.repeat(5 * 1024 * 1024))); c.close(); } }) });
    await assert.rejects(C.loadEpg('http://x/e.xml', { fetch: endless, accept: () => true, onBatch() { } }), /слишком большой/);

    // ответ без потока (старый WebView), лимит передач и зависший поток
    const mk = n => '<programme channel="a" start="2026120100' + String(n % 60).padStart(2, '0') + '00" stop="20261201230000"><title>t' + n + '</title></programme>';
    const bigXml = Array.from({ length: 50 }, (_, i) => mk(i)).join('');
    assert.strictEqual(await C.loadEpg('http://x/e.xml', { fetch: async () => ({ ok: true, text: async () => bigXml }), accept: () => true, onBatch() { } }), 50);
    assert.strictEqual(await C.loadEpg('http://x/e.xml', { fetch: async () => ({ ok: true, body: new ReadableStream({ start(c) { for (let i = 0; i < 50; i++) c.enqueue(new TextEncoder().encode(mk(i))); c.close(); } }) }), accept: () => true, max: 10, onBatch() { } }), 10);
    const hang = async () => ({ ok: true, body: new ReadableStream({ start() { } , cancel() { } }) });
    await assert.rejects(C.loadEpg('http://x/e.xml', { fetch: hang, accept: () => true, onBatch() { }, stallMs: 50 }), /не отвечает/);

    // «=» внутри значения user-agent не теряется
    assert.strictEqual(C.parseM3U('#EXTM3U\n#EXTINF:0,A\nhttp://h/a|user-agent=Mozilla/5.0 (x=y)&referer=http://r/').channels[0].ua, 'Mozilla/5.0 (x=y)');

    // длинные название и описание обрезаются, эмодзи на границе не рвётся
    const long = '<programme channel="a" start="20261201000000" stop="20261201010000"><title>' + 'т'.repeat(199) + '😀хвост</title><desc>' + 'о'.repeat(299) + '😀хвост</desc></programme>';
    await C.loadEpg('http://x/e.xml', { fetch: async () => ({ ok: true, text: async () => long }), accept: () => true, onBatch: x => assert.deepStrictEqual([x[0].title, x[0].desc], ['т'.repeat(199), 'о'.repeat(299)]) });

    // утечка памяти: отдельный процесс с --expose-gc
    require('child_process').execFileSync(process.execPath, ['--expose-gc', require('path').join(__dirname, 'test-mem.js')], { stdio: 'inherit' });
    // диагностика: пропавший пункт меню, незавершённый EPG, неподдерживаемые функции
    const diag = x => new Map(C.diagnose(Object.assign({ menu: [], playlist: {}, epg: {}, missing: [], plugins: [] }, x)));
    const bad = diag({ menu: [{ name: 'S', loaded: true, found: false }], playlist: { url: true, count: 5 }, epg: { unfinished: true }, missing: ['fetch'], plugins: ['a.js'] });
    assert.strictEqual(bad.get('S'), 'пункта в меню нет');
    assert.strictEqual(bad.get('Плейлист'), 'каналов: 5');
    assert.match(bad.get('Телепрограмма'), /не завершилась/);
    assert.strictEqual(bad.get('Устройство'), 'не поддерживает: fetch');
    assert.strictEqual(bad.get('Другие расширения'), 'a.js');
    assert.ok(bad.has('Совет'));
    assert.ok(!diag({ menu: [{ name: 'S', loaded: true, found: true }] }).has('Совет'));
    assert.strictEqual(C.diagnose({ menu: [{}, {}], playlist: {}, epg: {}, missing: [], plugins: [] }).length, 6);

    // логи: маскировка секретов в URL, кольцевой буфер, нарезка под лимит UTF-8 (ntfy.sh)
    assert.strictEqual(C.sanitizeUrl('load https://hls.gd/pl/41/brmnf6c73bhw/playlist.m3u8'), 'load https://hls.gd/pl/41/***/playlist.m3u8');
    assert.strictEqual(C.sanitizeUrl('https://ru3.hls.gd/ch001/mono.m3u8?token=secret123&utc=100&lutc=200'), 'https://ru3.hls.gd/ch001/mono.m3u8?token=***&utc=100&lutc=200');
    assert.strictEqual(C.sanitizeUrl('http://user:pass@s:8080/live/myu/myp/123.m3u8'), 'http://***@s:8080/live/***/***/123.m3u8');
    assert.strictEqual(C.sanitizeUrl('http://s:8080/timeshift/myu/myp/60/2026-12-14:04-30/123.ts'), 'http://s:8080/timeshift/***/***/60/2026-12-14:04-30/123.ts');
    assert.strictEqual(C.sanitizeUrl('http://s/ch/archive-1700000000-3600.m3u8?key=abc'), 'http://s/ch/archive-1700000000-3600.m3u8?key=***');
    assert.strictEqual(C.sanitizeUrl('http://s/ch/timeshift_abs-1700000000.ts?auth=xyz'), 'http://s/ch/timeshift_abs-1700000000.ts?auth=***');
    assert.strictEqual(C.sanitizeUrl('https://tv.samuray.team/thls/x1234567890/index.m3u8?device=d7b10458945165652638b7c9eb9f1247'), 'https://tv.samuray.team/thls/***/index.m3u8?device=***');
    assert.strictEqual(C.sanitizeUrl('http://chcdn.samuray.team/epg.xml.gz?q=eyJ1c2VySWQiOiJsZWQifQ.GCxq7UKxXtuhZputOQJa8z'), 'http://chcdn.samuray.team/epg.xml.gz?q=***');
    assert.strictEqual(C.sanitizeUrl('http://chcdn.samuray.team/epg.xml.gz?q=eyJ1c2Vy%3D%2B~a/b==&x=1'), 'http://chcdn.samuray.team/epg.xml.gz?q=***&x=1');
    assert.strictEqual(C.sanitizeUrl('https://example.com/search?q=sport'), 'https://example.com/search?q=sport');
    assert.strictEqual(C.sanitizeUrl('http://s:8080/myu/myp/12345.ts'), 'http://s:8080/***/***/12345.ts');
    assert.strictEqual(C.sanitizeUrl('http://s:8080/myu/myp/12345.m3u8'), 'http://s:8080/***/***/12345.m3u8');
    assert.strictEqual(C.sanitizeUrl('http://s/pl/41/12345.m3u8'), 'http://s/pl/41/12345.m3u8');
    assert.strictEqual(C.sanitizeUrl('https://provider.tld/pl/a1b2c3d4e5f6g7h8.m3u8'), 'https://provider.tld/pl/***.m3u8');
    assert.strictEqual(C.sanitizeUrl('https://provider.tld/secretkey12345.m3u'), 'https://provider.tld/***.m3u');
    assert.strictEqual(C.sanitizeUrl('https://provider.tld/epg_secret_key123.xml.gz'), 'https://provider.tld/***.xml.gz');

    const lg = C.createLogger(3);
    assert.strictEqual(lg.size(), 0);
    lg.push('a', 'one https://h/x?token=sec');
    lg.push('b', 'two');
    lg.push('c', 'three');
    lg.push('d', 'four');
    assert.strictEqual(lg.size(), 3);
    assert.strictEqual(lg.list().length, 3);
    assert.deepStrictEqual(lg.list().map(e => e.tag), ['b', 'c', 'd']);
    const fmt = lg.format(['HDR 1', 'Плейлист: err https://h/pl?token=hdrsecret&q=AbCdEfGhIjKlMnOpQrSt']);
    assert.ok(fmt.startsWith('HDR 1\nПлейлист: err https://h/pl?token=***&q=***\n\n'));
    assert.ok(!fmt.includes('hdrsecret') && !fmt.includes('AbCdEfGhIjKlMnOpQrSt'));
    assert.ok(fmt.includes('[d] four'));
    lg.push('e', 'url https://h/x?token=sec');
    assert.ok(!lg.format().includes('sec') && lg.format().includes('token=***'));
    // маскировка до обрезки: длинное сообщение (>240 символов) с секретами в хвосте не должно допускать утечки
    const pad = 'x'.repeat(205);
    lg.push('long', pad + ' https://h/secretSegment12345/epg.xml.gz?token=tok999&q=VeryLongSignedTokenValue987654321%3D');
    const longMsg = lg.list()[lg.size() - 1].msg;
    assert.ok(longMsg.length <= 240);
    assert.ok(!longMsg.includes('secretSegment12345') && !longMsg.includes('tok999') && !longMsg.includes('VeryLongSigned'));
    lg.clear();
    assert.strictEqual(lg.size(), 0);
    assert.strictEqual(lg.list().length, 0);

    const bigLog = Array.from({ length: 40 }, (_, i) => '10:00:' + String(i).padStart(2, '0') + ' [player] Кириллица и https://s/ch/mono.m3u8?token=***').join('\n');
    const chunks = C.chunkText(bigLog, 500);
    assert.ok(chunks.length > 2);
    chunks.forEach(ch => assert.ok(Buffer.byteLength(ch, 'utf8') <= 500));
    assert.strictEqual(chunks.join('\n'), bigLog);
    // длинная строка > maxBytes режется без превышения лимита UTF-8
    const overLine = 'Привет'.repeat(30);
    const overChunks = C.chunkText('start\n' + overLine + '\nend', 60);
    assert.ok(overChunks.length >= 1);
    overChunks.forEach(ch => assert.ok(Buffer.byteLength(ch, 'utf8') <= 60));
    const joinedOver = overChunks.join('\n');
    assert.ok(joinedOver.startsWith('start\n') && joinedOver.endsWith('\nend') && joinedOver.length < overLine.length);
    console.log('synthetic ok');

    // --- живые данные, если дана ссылка ---
    const url = process.argv[2];
    if (!url) return;
    const pl = C.parseM3U(await (await fetch(url)).text());
    const groups = {};
    pl.channels.forEach(c => groups[c.group] = (groups[c.group] || 0) + 1);
    console.log('channels', pl.channels.length, 'groups', Object.keys(groups).length, 'epg', pl.epg.replace(/\/\/([^/]+).*/, '//$1/...'));
    const fav = pl.channels.slice(0, 5);
    const want = new Set(fav.map(c => c.id));
    const now = Math.floor(Date.now() / 1000);
    let cnt = 0, peak = 0;
    const t0 = Date.now();
    await C.loadEpg(pl.epg, { accept: (id, s, e) => want.has(id) && e >= now - 7 * 86400 && s <= now + 2 * 86400, onBatch: x => cnt += x.length, onProgress: () => { peak = Math.max(peak, process.memoryUsage().rss); } });
    console.log('epg full:', cnt, 'programmes for 5 channels,', ((Date.now() - t0) / 1000).toFixed(1), 's, peak rss', (peak / 1048576).toFixed(0), 'MB');
    const f = fav[0];
    const ex = await fetch(C.catchupUrl(f, now - 7200, now - 3600, now));
    console.log('archive', f.name, ex.status, (await ex.text()).includes('dvr-'));
})().catch(e => { console.error(e); process.exit(1); });
