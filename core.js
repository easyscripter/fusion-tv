// Ядро IPTV-плагина без привязки к Лампе: парсер M3U, ссылки архива, потоковый разбор XMLTV.
// Работает и в браузере (window.IptvCore), и в node (module.exports).
(function (root) {
    var ATTR = /([\w-]+)="([^"]*)"/g;

    function attrs(s) {
        var o = {}, m;
        ATTR.lastIndex = 0;
        while ((m = ATTR.exec(s))) o[m[1].toLowerCase()] = m[2];
        return o;
    }

    // "10. Sport/Спорт" -> {order: 10, name: "Sport/Спорт"}
    function groupInfo(g) {
        var m = /^\s*(\d+)\.\s*(.*)$/.exec(g || '');
        return m ? { order: +m[1], name: m[2] } : { order: 9999, name: (g || '').trim() };
    }

    function parseM3U(text) {
        var lines = text.split(/\r?\n/);
        if (lines[0].replace(/^﻿/, '').indexOf('#EXTM3U') !== 0) throw new Error('Playlist is not valid');
        var head = attrs(lines[0]);
        var out = { epg: (head['url-tvg'] || head['x-tvg-url'] || '').split(',')[0], channels: [] };
        var cur = null;

        for (var i = 1; i < lines.length; i++) {
            var l = lines[i].trim();
            if (!l) continue;
            if (l.indexOf('#EXTINF') === 0) {
                var a = attrs(l), c = /,([^,"]*)$/.exec(l);
                var days = +a['catchup-days'] || +a['tvg-rec'] || 0;
                cur = {
                    id: a['tvg-id'] || '',
                    name: ((c && c[1]) || a['tvg-name'] || '').trim(),
                    logo: /^https?:/.test(a['tvg-logo'] || '') ? a['tvg-logo'] : '',
                    group: a['group-title'] || '',
                    // tvg-rec без catchup-source у tvteam означает архив в виде ?utc=&lutc=
                    catchup: days ? { type: a.catchup || (a['catchup-source'] ? 'default' : 'shift'), source: a['catchup-source'] || '', days: days } : null
                };
            } else if (cur && l.indexOf('#EXTGRP:') === 0) {
                if (!cur.group) cur.group = l.slice(8);
            } else if (cur && l.indexOf('#EXTVLCOPT:') === 0) {
                var kv = /^#EXTVLCOPT:http-(referrer|user-agent)=(.*)$/i.exec(l);
                if (kv) cur[kv[1].toLowerCase() === 'referrer' ? 'referer' : 'ua'] = kv[2];
            } else if (cur && l.charAt(0) !== '#') {
                if (/^https?:\/\//.test(l)) {
                    var parts = l.split('|');
                    cur.url = parts[0];
                    parts.slice(1).join('|').split('&').forEach(function (p) {
                        var e = /^([^=]+)=(.*)$/.exec(p); // значение может содержать «=» (user-agent)
                        if (!e) return;
                        if (/^referer$/i.test(e[1])) cur.referer = e[2];
                        if (/^user-agent$/i.test(e[1])) cur.ua = e[2];
                    });
                    var g = groupInfo(cur.group);
                    cur.group = g.name;
                    cur.groupOrder = g.order;
                    out.channels.push(cur);
                }
                cur = null;
            }
        }
        return out;
    }

    // start/end — секунды unix. shortcut: flussonic/xc-шаблоны не разбираем, добавить когда появится провайдер с ними.
    function catchupUrl(ch, start, end, now) {
        var c = ch.catchup;
        if (!c) return '';
        now = now || Math.floor(Date.now() / 1000);
        if (c.type === 'shift' || c.type === 'timeshift') {
            return ch.url + (ch.url.indexOf('?') < 0 ? '?' : '&') + 'utc=' + start + '&lutc=' + now;
        }
        var map = { start: start, utc: start, end: end, utcend: end, duration: end - start, timestamp: now, lutc: now, offset: now - start };
        var src = c.source.replace(/\$\{(\w+)\}|\{(\w+)\}/g, function (m, a, b) {
            var k = a || b;
            return k in map ? map[k] : m;
        });
        if (c.type === 'append') return ch.url + src;
        return /^https?:/.test(src) ? src : ch.url;
    }

    // "20261129123445 +0300" -> unix секунды
    function xmltvTime(s) {
        var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-])?(\d\d)?(\d\d)?/.exec(s || '');
        if (!m) return 0;
        var t = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) / 1000;
        var off = m[7] ? (m[7] === '-' ? -1 : 1) * ((+m[8] || 0) * 3600 + (+m[9] || 0) * 60) : 0;
        return t - off;
    }

    // CDATA отдаём как есть, сущности раскрываем. Результат — обычный текст: в HTML его нужно экранировать на выводе.
    function unesc(s) {
        return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(?:(amp|lt|gt|quot|apos|nbsp)|#(\d+)|#x([0-9a-f]+));/gi, function (m, cdata, name, dec, hex) {
            if (cdata !== undefined) return cdata;
            if (name) return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[name.toLowerCase()];
            var cp = dec ? +dec : parseInt(hex, 16);
            return cp > 0 && cp <= 0x10FFFF ? String.fromCodePoint(cp) : m;
        });
    }

    // V8: подстрока держит в памяти всю строку, из которой вырезана, то есть весь сетевой кусок XMLTV.
    // Без настоящей копии фильтр не экономит память, и WebView на ТВ и планшетах падает.
    function own(s) { return JSON.parse(JSON.stringify(s)); }

    // обрезка без половинки суррогатной пары (эмодзи на границе) в конце
    function cut(s, n) {
        if (s.length <= n) return s;
        var c = s.charCodeAt(n - 1);
        return s.slice(0, c >= 0xD800 && c <= 0xDBFF ? n - 1 : n);
    }

    var MAX_BUF = 4 * 1024 * 1024; // одна передача не бывает больше: защита от бесконечного потока без </programme>

    // Потоковый разбор. opts: {fetch, accept(channelId, start, end), onBatch(arr), onProgress(bytes), signal, max, stallMs}
    // В onBatch попадают только принятые программы, поэтому память не растёт.
    // Чтобы не вешать интерфейс и не убивать WebView на слабых ТВ: разбор нарезан по времени с отдачей управления,
    // число принятых передач ограничено (opts.max), оборванный поток (opts.stallMs без данных) отменяется.
    function loadEpg(url, opts) {
        var f = opts.fetch || fetch;
        var batch = [], buf = '', bytes = 0, total = 0, max = opts.max || 400000, stallMs = opts.stallMs || 60000;
        var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, stalled = false, timer = null, reader = null;

        function stop() { clearTimeout(timer); }
        function kick() {
            clearTimeout(timer);
            timer = setTimeout(function () { stalled = true; if (ctl) ctl.abort(); if (reader) try { reader.cancel(); } catch (e) { } }, stallMs);
        }
        function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

        function take(chunk, last) {
            buf += chunk;
            var pos = 0, a, b;
            while ((a = buf.indexOf('<programme ', pos)) >= 0 && (b = buf.indexOf('</programme>', a)) >= 0) {
                var el = buf.slice(a, b);
                pos = b + 12;
                try {
                    var h = attrs(el.slice(0, el.indexOf('>')));
                    if (!h.channel || (opts.channel && !opts.channel(h.channel))) continue;
                    var st = xmltvTime(h.start), en = xmltvTime(h.stop);
                    if (!st || !en || !opts.accept(h.channel, st, en)) continue;
                    var t = /<title[^>]*>([\s\S]*?)<\/title>/.exec(el), d = /<desc[^>]*>([\s\S]*?)<\/desc>/.exec(el);
                    batch.push({ ch: own(h.channel), start: st, end: en, title: own(cut(unesc((t && t[1]) || ''), 200)), desc: own(cut(unesc((d && d[1]) || ''), 300)) });
                    total++;
                } catch (e) { /* битая передача не должна ронять весь разбор */ }
            }
            if (last) buf = '';
            else {
                // оставляем только недочитанную передачу или хвост, в котором мог начаться «<programme »;
                // иначе блок <channel> перед передачами копился бы и пересканировался целиком
                buf = buf.slice(a >= 0 ? a : Math.max(pos, buf.length - 10));
                if (buf.length > MAX_BUF) throw new Error('Некорректный EPG: слишком большой элемент');
            }
            if (batch.length >= 500 || (last && batch.length)) { opts.onBatch(batch); batch = []; }
        }

        function fail(e) {
            stop();
            if (reader) try { reader.cancel(); } catch (x) { }
            throw stalled ? new Error('EPG: сервер не отвечает') : e;
        }

        if (opts.signal && ctl) opts.signal.addEventListener('abort', function () { ctl.abort(); });
        kick();
        return f(url, { signal: ctl ? ctl.signal : opts.signal }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            var gz = /\.gz($|\?)/.test(url), dec = new TextDecoder(), slice = Date.now();
            var body = r.body;
            if (gz && typeof DecompressionStream === 'undefined') throw new Error('Нет DecompressionStream: используйте EPG в .xml');
            // старые WebView отдают ответ без потока: читаем целиком, но разбираем кусками
            if (!body || !body.getReader) {
                if (gz) throw new Error('Этот браузер не умеет потоковое чтение: используйте EPG в .xml');
                stop(); // таймаут зависшего потока тут неприменим: r.text() молчит, пока качает всё тело
                return r.text().then(function (txt) {
                    var i = 0, STEP = 1 << 20;
                    return (function next() {
                        if (i >= txt.length) { take('', true); return total; }
                        take(txt.slice(i, i += STEP), false);
                        bytes = i; if (opts.onProgress) opts.onProgress(bytes);
                        kick();
                        return total >= max ? (take('', true), total) : tick().then(next);
                    })();
                });
            }
            if (gz) body = body.pipeThrough(new DecompressionStream('gzip'));
            reader = body.getReader();
            return (function pump() {
                return reader.read().then(function (x) {
                    kick();
                    if (stalled) throw new Error('stalled');
                    if (x.done) { take(dec.decode(), true); return total; }
                    bytes += x.value.length;
                    take(dec.decode(x.value, { stream: true }), false);
                    if (opts.onProgress) opts.onProgress(bytes);
                    if (total >= max) { take('', true); try { reader.cancel(); } catch (e) { } return total; }
                    // раз в ~30 мс отдаём управление, иначе поток данных заморозит интерфейс
                    if (Date.now() - slice > 30) { slice = Date.now(); return tick().then(pump); }
                    return pump();
                });
            })();
        }).then(function (n) { stop(); return n; }, fail);
    }

    // Диагностика для «О плагине»: на ТВ нет консоли. info собирает интерфейс, результат — строки [что, состояние].
    // info: {menu: [{name, loaded, found, hidden}], playlist: {url, count, error}, epg: {updated, channels, error, unfinished, busy}, missing: [], plugins: []}
    function diagnose(info) {
        var out = [], lost = false;
        info.menu.forEach(function (m) {
            if (m.loaded && (!m.found || m.hidden)) lost = true;
            out.push([m.name, !m.loaded ? 'не загрузился' : !m.found ? 'пункта в меню нет' : m.hidden ? 'пункт меню скрыт' : 'в порядке']);
        });
        var p = info.playlist, e = info.epg;
        out.push(['Плейлист', !p.url ? 'ссылка не задана' : p.error ? p.error : p.count ? 'каналов: ' + p.count : 'ещё не загружался']);
        out.push(['Телепрограмма', e.busy ? 'загружается' : e.unfinished ? 'прошлая загрузка не завершилась (Lampa закрылась или упала)' :
            e.error ? e.error : e.updated ? 'обновлена ' + e.updated + ', каналов: ' + e.channels : 'не загружена']);
        out.push(['Устройство', info.missing.length ? 'не поддерживает: ' + info.missing.join(', ') : 'всё нужное есть']);
        out.push(['Другие расширения', info.plugins.length ? info.plugins.join(', ') : 'нет']);
        if (lost) out.push(['Совет', 'пункт меню может убирать другое расширение: отключайте их по одному и перезапускайте Lampa']);
        return out;
    }

    // Анонимная статистика: каждый сигнал не чаще раза в день и раза в месяц по местному времени.
    function stat(kind, o) {
        if (!o.on) return;
        var month = o.date.getFullYear() + '-' + (o.date.getMonth() + 1);
        [['day', 'd' + month + '-' + o.date.getDate()], ['month', 'm' + month]].forEach(function (p) {
            var key = 'iptv_lite_stat_' + kind + '_' + p[0];
            if (o.get(key, '') === p[1]) return;
            o.set(key, p[1]);
            o.send(kind + '/' + p[0]);
        });
    }

    var api = { stat: stat, diagnose: diagnose, parseM3U: parseM3U, catchupUrl: catchupUrl, loadEpg: loadEpg, xmltvTime: xmltvTime, groupInfo: groupInfo };
    if (typeof module !== 'undefined') module.exports = api;
    else root.IptvCore = api;
})(typeof window !== 'undefined' ? window : this);
