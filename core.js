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

    var MAX_BUF = 4 * 1024 * 1024; // одна передача не бывает больше: защита от бесконечного потока без </programme>

    // Потоковый разбор. opts: {fetch, accept(channelId, start, end), onBatch(arr), onProgress(bytes), signal}
    // В onBatch попадают только принятые программы, поэтому память не растёт.
    function loadEpg(url, opts) {
        var f = opts.fetch || fetch;
        var batch = [], buf = '', bytes = 0, total = 0;

        function take(chunk, last) {
            buf += chunk;
            var pos = 0, a, b;
            while ((a = buf.indexOf('<programme ', pos)) >= 0 && (b = buf.indexOf('</programme>', a)) >= 0) {
                var el = buf.slice(a, b);
                pos = b + 12;
                var h = attrs(el.slice(0, el.indexOf('>')));
                var st = xmltvTime(h.start), en = xmltvTime(h.stop);
                if (!opts.accept(h.channel, st, en)) continue;
                var t = /<title[^>]*>([\s\S]*?)<\/title>/.exec(el), d = /<desc[^>]*>([\s\S]*?)<\/desc>/.exec(el);
                batch.push({ ch: h.channel, start: st, end: en, title: unesc((t && t[1]) || ''), desc: unesc((d && d[1]) || '') });
                total++;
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

        return f(url, { signal: opts.signal }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            var body = r.body;
            if (/\.gz($|\?)/.test(url)) {
                if (typeof DecompressionStream === 'undefined') throw new Error('Нет DecompressionStream');
                body = body.pipeThrough(new DecompressionStream('gzip'));
            }
            var reader = body.getReader(), dec = new TextDecoder();
            return (function pump() {
                return reader.read().then(function (x) {
                    if (x.done) { take(dec.decode(), true); return total; }
                    bytes += x.value.length;
                    take(dec.decode(x.value, { stream: true }), false);
                    if (opts.onProgress) opts.onProgress(bytes);
                    return pump();
                });
            })();
        });
    }

    var api = { parseM3U: parseM3U, catchupUrl: catchupUrl, loadEpg: loadEpg, xmltvTime: xmltvTime, groupInfo: groupInfo };
    if (typeof module !== 'undefined') module.exports = api;
    else root.IptvCore = api;
})(typeof window !== 'undefined' ? window : this);
