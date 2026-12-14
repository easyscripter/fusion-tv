// Ядро IPTV-плагина без привязки к Лампе: парсер M3U, ссылки архива, потоковый разбор XMLTV.
// Работает и в браузере (window.IptvCore), и в node (module.exports).
(function (root) {
    var HAS = Object.prototype.hasOwnProperty;
    var ATTR = /([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^\s,"'>]+))/g;
    var XML_ATTR = /([\w-]+)=(?:"([^"]*)"|'([^']*)')/g;

    function attrs(s) {
        var o = Object.create(null), m;
        ATTR.lastIndex = 0;
        while ((m = ATTR.exec(s))) o[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : m[4]);
        return o;
    }

    function xmlAttrs(s) {
        var o = {}, m;
        XML_ATTR.lastIndex = 0;
        while ((m = XML_ATTR.exec(s))) o[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : m[3];
        return o;
    }

    function parseDays(a) {
        var n = +a['catchup-days'];
        if (n > 0 && isFinite(n)) return n;
        n = +a['tvg-rec'];
        if (n > 0 && isFinite(n)) return n;
        n = +a.timeshift;
        return n > 0 && isFinite(n) ? n : 0;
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
        var hType = (head.catchup || head['catchup-type'] || '').toLowerCase();
        var hSrc = head['catchup-source'] || '';
        var hDays = parseDays(head);
        var out = { epg: (head['url-tvg'] || head['x-tvg-url'] || '').split(',')[0], channels: [] };
        var cur = null;

        for (var i = 1; i < lines.length; i++) {
            var l = lines[i].trim();
            if (!l) continue;
            if (l.indexOf('#EXTINF') === 0) {
                var c = /,([^,"]*)$/.exec(l);
                var a = attrs(c ? l.slice(0, c.index) : l);
                var ownType = (a.catchup || a['catchup-type'] || '').toLowerCase();
                var hasDays = ('catchup-days' in a) || ('tvg-rec' in a) || ('timeshift' in a);
                var days = hasDays ? parseDays(a) : hDays;
                var cType = ownType || (hasDays && hType === 'none' ? '' : hType);
                var cSrc = ('catchup-source' in a) ? a['catchup-source'] : hSrc;
                if (cType === 'none') days = 0;
                else if (!days && !hasDays && (cType || cSrc)) days = 7;
                cur = {
                    id: a['tvg-id'] || '',
                    name: ((c && c[1]) || a['tvg-name'] || '').trim(),
                    logo: /^https?:/.test(a['tvg-logo'] || '') ? a['tvg-logo'] : '',
                    group: a['group-title'] || '',
                    // tvg-rec/timeshift без catchup-source означает архив в виде ?utc=&lutc=
                    catchup: days > 0 ? { type: cType || (cSrc ? 'default' : 'shift'), source: cSrc || '', days: days } : null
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

    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    function splitQuery(url) {
        var i = url.indexOf('?');
        return i < 0 ? { base: url, qs: '' } : { base: url.slice(0, i), qs: url.slice(i) };
    }

    function replaceLastSegment(base, seg) {
        var proto = base.indexOf('://');
        var pathStart = proto < 0 ? 0 : base.indexOf('/', proto + 3);
        if (pathStart < 0) return base + '/' + seg;
        return base.slice(0, base.lastIndexOf('/') + 1) + seg;
    }

    function joinQuery(url, q) {
        var sep = url.indexOf('?') < 0 ? '?' : '&';
        if (q.charAt(0) === '?' || q.charAt(0) === '&') return url + sep + q.slice(1);
        return url + q;
    }

    function datePart(d, f) {
        if (f === 'Y') return String(d.getUTCFullYear());
        if (f === 'm') return pad2(d.getUTCMonth() + 1);
        if (f === 'd') return pad2(d.getUTCDate());
        if (f === 'H') return pad2(d.getUTCHours());
        if (f === 'M') return pad2(d.getUTCMinutes());
        if (f === 'S') return pad2(d.getUTCSeconds());
        return '';
    }

    function expandCatchup(tpl, start, end, now) {
        var dur = Math.max(1, end - start), off = Math.max(0, now - start);
        var map = {
            start: start, utc: start, utcstart: start, begin: start,
            end: end, utcend: end, stop: end,
            duration: dur, dur: dur,
            timestamp: now, lutc: now, now: now,
            offset: off
        };
        var db = null, de = null, dn = null;
        function getDate(w) {
            if (w === 'e') return de || (de = new Date(end * 1000));
            if (w === 'n') return dn || (dn = new Date(now * 1000));
            return db || (db = new Date(start * 1000));
        }
        return tpl.replace(/\$\{(\([ben]\)[YmdHMS]|\w+)\}|\{(\([ben]\)[YmdHMS]|\w+)\}/g, function (m, a, b) {
            var k = a || b;
            if (k.charAt(0) === '(') return datePart(getDate(k.charAt(1)), k.charAt(3));
            if (k.length === 1 && 'YmdHMS'.indexOf(k) >= 0) return datePart(getDate('b'), k);
            var low = k.toLowerCase();
            return HAS.call(map, low) ? map[low] : m;
        });
    }

    function resolveRelative(baseUrl, rel) {
        rel = rel.trim();
        if (/^https?:\/\//i.test(rel)) return rel;
        if (rel.indexOf('//') === 0) {
            var sc = /^https?:/i.exec(baseUrl);
            return (sc ? sc[0] : 'http:') + rel;
        }
        if (rel.charAt(0) === '?' || rel.charAt(0) === '&') return joinQuery(baseUrl, rel);
        var sp = splitQuery(baseUrl), res;
        if (rel.charAt(0) === '/') {
            var orig = /^https?:\/\/[^/]+/i.exec(sp.base);
            res = (orig ? orig[0] : '') + rel;
        } else {
            res = replaceLastSegment(sp.base, rel);
        }
        return sp.qs && res.indexOf('?') < 0 ? res + sp.qs : res;
    }

    function flussonicUrl(url, start, end, tsOnly) {
        var dur = Math.max(1, end - start), sp = splitQuery(url), base = sp.base, qs = sp.qs;
        if (tsOnly || /\/mpegts$/i.test(base) || /\.ts$/i.test(base)) {
            return replaceLastSegment(base, 'timeshift_abs-' + start + '.ts') + qs;
        }
        var m = /\/(index|mono)\.m3u8$/i.exec(base);
        if (m) return replaceLastSegment(base, m[1] + '-' + start + '-' + dur + '.m3u8') + qs;
        if (/\.m3u8$/i.test(base)) return replaceLastSegment(base, 'archive-' + start + '-' + dur + '.m3u8') + qs;
        return base.replace(/\/$/, '') + '/archive-' + start + '-' + dur + '.m3u8' + qs;
    }

    function xcUrl(url, start, end, now) {
        var m = /^(https?:\/\/[^/]+)(?:\/live)?\/([^/]+)\/([^/]+)\/(\d+)(?:\.(ts|m3u8))?(\?.*)?$/i.exec(url);
        if (!m) return joinQuery(url, '?utc=' + start + '&lutc=' + now);
        var durMin = Math.max(1, Math.round((end - start) / 60)), d = new Date(start * 1000);
        var stamp = datePart(d, 'Y') + '-' + datePart(d, 'm') + '-' + datePart(d, 'd') + ':' + datePart(d, 'H') + '-' + datePart(d, 'M');
        return m[1] + '/timeshift/' + m[2] + '/' + m[3] + '/' + durMin + '/' + stamp + '/' + m[4] + '.' + (m[5] || 'ts') + (m[6] || '');
    }

    // start/end — секунды unix. Поддержка shift/timeshift, append, default, flussonic(-hls/-ts)/fs, xc.
    function catchupUrl(ch, start, end, now) {
        var c = ch.catchup;
        if (!c) return '';
        now = now || Math.floor(Date.now() / 1000);
        var type = (c.type || '').toLowerCase();
        var src = c.source ? expandCatchup(c.source, start, end, now).trim() : '';
        if (src) return type === 'append' ? joinQuery(ch.url, src) : resolveRelative(ch.url, src);
        if (type === 'flussonic' || type === 'flussonic-hls' || type === 'flussonic-ts' || type === 'fs') {
            return flussonicUrl(ch.url, start, end, type === 'flussonic-ts');
        }
        if (type === 'xc') return xcUrl(ch.url, start, end, now);
        return joinQuery(ch.url, '?utc=' + start + '&lutc=' + now);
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
                    var h = xmlAttrs(el.slice(0, el.indexOf('>')));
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

    // Маскировка токенов, логинов и паролей в URL перед записью/отправкой лога.
    function sanitizeUrl(text) {
        return String(text == null ? '' : text).replace(/https?:\/\/[^\s"'<>]+/gi, function (u) {
            u = u.replace(/^(https?:\/\/)[^/\s@]+@/i, '$1***@');
            u = u.replace(/([?&](?:token|key|api_key|apikey|pass|password|pwd|auth|hash|sig|sign|secret|user|username|login|sid|session|device|u|p)=)[^&#]*/gi, '$1***');
            u = u.replace(/([?&]q=)[^&#]{16,}/gi, '$1***');
            u = u.replace(/(\/(?:live|timeshift)\/)[^/?#]+\/[^/?#]+(\/)/i, '$1***/***$2');
            var sp = splitQuery(u), base = sp.base, proto = base.indexOf('://'), p0 = proto < 0 ? -1 : base.indexOf('/', proto + 3);
            if (p0 >= 0) {
                var host = base.slice(0, p0), segs = base.slice(p0 + 1).split('/');
                if (segs.length === 3 && /^\d+(?:\.(?:ts|m3u8))?$/i.test(segs[2]) && !/^(?:pl|live|timeshift|hls|thls|epg|api|v\d+)$/i.test(segs[0])) {
                    segs[0] = '***';
                    segs[1] = '***';
                }
                for (var i = 0; i < segs.length; i++) {
                    var s = segs[i];
                    var mExt = /^([A-Za-z0-9_-]{10,})(\.(?:m3u8?|xml(?:\.gz)?))?$/i.exec(s);
                    if (mExt && !/^(?:archive-|index-|mono-|timeshift|dvr-|ch\d+$)/i.test(mExt[1])) segs[i] = '***' + (mExt[2] || '');
                }
                base = host + '/' + segs.join('/');
            }
            return base + sp.qs;
        });
    }

    function utf8Len(s) {
        var n = 0, i, c;
        for (i = 0; i < s.length; i++) {
            c = s.charCodeAt(i);
            if (c < 0x80) n += 1;
            else if (c < 0x800) n += 2;
            else if (c >= 0xD800 && c <= 0xDBFF) { n += 4; i++; }
            else n += 3;
        }
        return n;
    }

    // Нарезка текста по строкам на куски не больше maxBytes в UTF-8 (для лимита 4 КБ в ntfy.sh).
    function chunkText(text, maxBytes) {
        maxBytes = maxBytes || 3200;
        var lines = String(text || '').split('\n'), out = [], cur = '', curB = 0;
        for (var i = 0; i < lines.length; i++) {
            var ln = lines[i], lb = utf8Len(ln);
            if (lb > maxBytes) { ln = cut(ln, Math.floor(maxBytes / 3)); lb = utf8Len(ln); }
            if (cur && curB + 1 + lb > maxBytes) { out.push(cur); cur = ln; curB = lb; }
            else { cur = cur ? cur + '\n' + ln : ln; curB = cur ? (curB ? curB + 1 + lb : lb) : 0; }
        }
        if (cur) out.push(cur);
        return out;
    }

    // Кольцевой буфер логов фиксированного размера: не растёт в памяти на слабых ТВ.
    function createLogger(max) {
        max = max > 0 ? max : 120;
        var entries = [];
        return {
            push: function (tag, msg) {
                entries.push({ t: Math.floor(Date.now() / 1000), tag: String(tag || 'app'), msg: cut(sanitizeUrl(String(msg == null ? '' : msg)), 240) });
                if (entries.length > max) entries.shift();
            },
            size: function () { return entries.length; },
            list: function () { return entries.slice(); },
            clear: function () { entries.length = 0; },
            format: function (header) {
                var out = [];
                if (Array.isArray(header) && header.length) {
                    for (var h = 0; h < header.length; h++) out.push(sanitizeUrl(header[h]));
                    out.push('');
                }
                for (var i = 0; i < entries.length; i++) {
                    var e = entries[i], d = new Date(e.t * 1000);
                    out.push(pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()) + ' [' + e.tag + '] ' + e.msg);
                }
                return out.join('\n');
            }
        };
    }

    var api = { stat: stat, diagnose: diagnose, parseM3U: parseM3U, catchupUrl: catchupUrl, loadEpg: loadEpg, xmltvTime: xmltvTime, groupInfo: groupInfo, sanitizeUrl: sanitizeUrl, chunkText: chunkText, createLogger: createLogger };
    if (typeof module !== 'undefined') module.exports = api;
    else root.IptvCore = api;
})(typeof window !== 'undefined' ? window : this);
