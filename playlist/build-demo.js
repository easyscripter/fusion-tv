#!/usr/bin/env node
'use strict';

var fs = require('fs');
var path = require('path');
var zlib = require('zlib');

var ROOT = path.resolve(__dirname, '..');
var CONFIG_PATH = path.join(__dirname, 'sources.json');
var OUT_M3U = path.join(ROOT, 'demo.m3u');
var OUT_STATUS = path.join(ROOT, 'demo-status.json');

var CATEGORIES = [
  'Федеральные',
  'Кино и сериалы',
  'Новости',
  'Спорт',
  'Познавательные'
];

var CONCURRENCY = 12;
var PROBE_TIMEOUT_MS = 7000;
var FETCH_TIMEOUT_MS = 20000;
var MAX_REDIRECTS = 3;
var USER_AGENT = 'Mozilla/5.0 (compatible; FusionTV-PlaylistBuilder/1.0)';

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function fetchWithTimeout(url, opts, timeoutMs) {
  var controller = new AbortController();
  var timer = setTimeout(function () { controller.abort(); }, timeoutMs);
  var reqOpts = Object.assign({ signal: controller.signal }, opts || {});
  reqOpts.headers = Object.assign({ 'User-Agent': USER_AGENT }, reqOpts.headers || {});
  return fetch(url, reqOpts).finally(function () { clearTimeout(timer); });
}

function parseAttr(line, key) {
  var re = new RegExp(key + '="([^"]*)"', 'i');
  var m = line.match(re);
  return m ? m[1].trim() : '';
}

function parseM3U(text) {
  var lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
  var out = [];
  var meta = null;
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line) continue;
    if (line.indexOf('#EXTINF:') === 0) {
      var comma = line.lastIndexOf(',');
      var rawName = comma >= 0 ? line.slice(comma + 1).trim() : '';
      meta = {
        name: rawName,
        tvgId: parseAttr(line, 'tvg-id'),
        tvgLogo: parseAttr(line, 'tvg-logo'),
        groupTitle: parseAttr(line, 'group-title')
      };
    } else if (line[0] !== '#') {
      if (meta && meta.name) {
        meta.url = line;
        out.push(meta);
      }
      meta = null;
    }
  }
  return out;
}

function cleanDisplayName(name) {
  return String(name || '')
    .replace(/\s*\[Geo-blocked\]/gi, '')
    .replace(/\s*\[Not 24\/7\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseResolutionScore(name) {
  var m = String(name || '').match(/(\d{3,4})p/i);
  if (m) return parseInt(m[1], 10);
  if (/4k|2160/i.test(name)) return 2160;
  if (/\buhd\b/i.test(name)) return 2160;
  if (/\bfhd\b/i.test(name)) return 1080;
  if (/\bhd\b/i.test(name)) return 720;
  return 0;
}

function normalizeKey(name) {
  return cleanDisplayName(name)
    .toLowerCase()
    .replace(/\(\s*\d{3,4}[pi]\s*\)/gi, '')
    .replace(/\s+\+\d+\b/g, '')
    .replace(/\b(hd|fhd|sd|uhd|4k)\b/gi, '')
    .replace(/[^a-zа-яё0-9]+/gi, '');
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchFederal(name, tvgId, patterns) {
  var idLow = String(tvgId || '').toLowerCase();
  var nameLow = String(name || '').toLowerCase();
  // Exclude spin-off/archive/sub-channels like "NTV Sledstviye veli", "STS Love", "Smotrim"
  if (/smotrim|sledstviye|kvn tv|love|vainah|europa/i.test(nameLow)) {
    if (!/^channel one \(russia\)/i.test(nameLow)) return -1;
  }
  for (var i = 0; i < patterns.length; i++) {
    var p = String(patterns[i]).toLowerCase();
    if (p.indexOf('.ru') >= 0) {
      var reId = new RegExp('(^|[^a-z0-9])' + escapeRegExp(p) + '(@|$)');
      if (reId.test(idLow)) return i;
    } else {
      var reName = new RegExp('(^|[^a-zа-яё0-9])' + escapeRegExp(p) + '([^a-zа-яё0-9]|$)', 'i');
      if (reName.test(nameLow)) return i;
    }
  }
  return -1;
}

function matchesAny(haystack, patterns) {
  var low = String(haystack || '').toLowerCase();
  for (var i = 0; i < patterns.length; i++) {
    if (low.indexOf(String(patterns[i]).toLowerCase()) >= 0) return i;
  }
  return -1;
}

function classify(ch, cfg) {
  var name = ch.name || '';
  var rawGroup = (ch.groupTitle || '').toLowerCase();
  var tvgId = (ch.tvgId || '').toLowerCase();
  var hay = (name + ' ' + tvgId + ' ' + rawGroup).toLowerCase();

  // Exclude non-24/7, non-HTTPS, and unwanted genres
  if (!ch.url || ch.url.indexOf('https://') !== 0) return null;
  if (/\[not 24\/7\]/i.test(name)) return null;
  if (/^https?:\/\/\d{1,3}(?:\.\d{1,3}){3}[:/]/i.test(ch.url)) return null;
  if (matchesAny(hay, cfg.excludePatterns || []) >= 0) return null;

  // Exclude explicit non-target iptv-org groups unless federal match
  var fedIdx = matchFederal(name, tvgId, cfg.federalPriority || []);
  var isRuDomain = /\.ru(?:@|$)/i.test(tvgId) || /[а-яё]/i.test(name);

  if (fedIdx >= 0 && isRuDomain && !/news|sport/i.test(rawGroup) && !/24|news|новости/i.test(name)) {
    return { category: 'Федеральные', priority: fedIdx };
  }
  if (fedIdx >= 0 && isRuDomain && /rossiya 24|russia-24|россия 24|match tv|matchtv|матч тв/i.test(name + ' ' + tvgId)) {
    return { category: 'Федеральные', priority: fedIdx };
  }

  // Exact category mapping for the 5 voted groups
  if (/(^|[;, ])news([;, ]|$)|business/i.test(rawGroup)) {
    return { category: 'Новости', priority: isRuDomain ? 0 : 100 };
  }
  if (/(^|[;, ])sports?([;, ]|$)/i.test(rawGroup)) {
    return { category: 'Спорт', priority: isRuDomain ? 0 : 100 };
  }
  if (/(^|[;, ])(movies?|series|classic)([;, ]|$)/i.test(rawGroup)) {
    return { category: 'Кино и сериалы', priority: isRuDomain ? 0 : 100 };
  }
  if (/(^|[;, ])(documentary|science|culture|education|history|nature|travel|outdoor)([;, ]|$)/i.test(rawGroup)) {
    return { category: 'Познавательные', priority: isRuDomain ? 0 : 100 };
  }

  return null;
}

function firstUriFromM3U(text, baseUrl) {
  var lines = String(text || '').split(/\r?\n/);
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line || line[0] === '#') continue;
    try {
      return new URL(line, baseUrl).toString();
    } catch (e) {
      return null;
    }
  }
  return null;
}

function fetchHop(url, opts, redirectsLeft) {
  var left = typeof redirectsLeft === 'number' ? redirectsLeft : MAX_REDIRECTS;
  if (!url || url.indexOf('https://') !== 0) {
    return Promise.resolve({ ok: false, reason: 'non-https' });
  }
  return fetchWithTimeout(url, Object.assign({ redirect: 'manual' }, opts || {}), PROBE_TIMEOUT_MS).then(function (res) {
    if (res.status >= 300 && res.status < 400 && left > 0) {
      var loc = res.headers.get('location');
      if (!loc) return { ok: false, reason: 'redirect-no-location' };
      var nextUrl = loc;
      try { nextUrl = new URL(loc, url).toString(); } catch (e) { return { ok: false, reason: 'bad-redirect' }; }
      if (nextUrl.indexOf('https://') !== 0) return { ok: false, reason: 'redirect-http' };
      return fetchHop(nextUrl, opts, left - 1);
    }
    return { ok: true, res: res, finalUrl: url };
  }).catch(function (err) {
    return { ok: false, reason: err && err.name === 'AbortError' ? 'timeout' : 'network-error' };
  });
}

function isCorsAllowed(res) {
  var acao = (res.headers.get('access-control-allow-origin') || '').trim();
  return acao === '*' || acao.indexOf('easyscripter.github.io') >= 0;
}

function probeSegment(segUrl) {
  return fetchHop(segUrl, {
    method: 'GET',
    headers: {
      'Origin': 'https://easyscripter.github.io',
      'Range': 'bytes=0-16383'
    }
  }).then(function (hop) {
    if (!hop.ok) return hop;
    var res = hop.res;
    if (res.status !== 200 && res.status !== 206) {
      return { ok: false, reason: 'seg-http-' + res.status };
    }
    var cors = isCorsAllowed(res);
    return res.arrayBuffer().then(function (buf) {
      if (!buf || buf.byteLength < 188) {
        return { ok: false, reason: 'seg-empty' };
      }
      return { ok: true, cors: cors, bytes: buf.byteLength };
    });
  });
}

function probeStream(url) {
  var hdrs = { 'Origin': 'https://easyscripter.github.io' };
  return fetchHop(url, { method: 'GET', headers: hdrs }).then(function (hop) {
    if (!hop.ok) return hop;
    var res = hop.res;
    if (res.status !== 200 && res.status !== 206) {
      return { ok: false, reason: 'http-' + res.status };
    }
    var masterCors = isCorsAllowed(res);
    var finalMasterUrl = hop.finalUrl;
    return res.text().then(function (body) {
      var head = String(body || '').replace(/^\uFEFF/, '').trimStart();
      if (head.indexOf('#EXTM3U') !== 0) {
        return { ok: false, reason: 'not-m3u8' };
      }
      if (head.indexOf('#EXTINF') < 0 && head.indexOf('#EXT-X-STREAM-INF') < 0) {
        return { ok: false, reason: 'empty-manifest' };
      }
      var nextUri = firstUriFromM3U(head, finalMasterUrl);
      if (!nextUri || nextUri.indexOf('https://') !== 0) {
        return { ok: false, reason: 'bad-child-uri' };
      }
      var isMaster = head.indexOf('#EXT-X-STREAM-INF') >= 0;
      if (!isMaster) {
        return probeSegment(nextUri).then(function (seg) {
          if (!seg.ok) return seg;
          return { ok: true, finalUrl: finalMasterUrl, cors: masterCors && seg.cors, status: res.status };
        });
      }
      return fetchHop(nextUri, { method: 'GET', headers: hdrs }).then(function (subHop) {
        if (!subHop.ok) return subHop;
        var subRes = subHop.res;
        if (subRes.status !== 200 && subRes.status !== 206) {
          return { ok: false, reason: 'sub-http-' + subRes.status };
        }
        var subCors = isCorsAllowed(subRes);
        return subRes.text().then(function (subBody) {
          var subHead = String(subBody || '').replace(/^\uFEFF/, '').trimStart();
          if (subHead.indexOf('#EXTM3U') !== 0) {
            return { ok: false, reason: 'sub-not-m3u8' };
          }
          var segUri = firstUriFromM3U(subHead, subHop.finalUrl);
          if (!segUri || segUri.indexOf('https://') !== 0) {
            return { ok: false, reason: 'sub-no-seg' };
          }
          return probeSegment(segUri).then(function (seg) {
            if (!seg.ok) return seg;
            return { ok: true, finalUrl: finalMasterUrl, cors: masterCors && subCors && seg.cors, status: res.status };
          });
        });
      });
    });
  }).catch(function (err) {
    return { ok: false, reason: err && err.name === 'AbortError' ? 'timeout' : 'network-error' };
  });
}

function runPool(items, concurrency, worker) {
  var results = new Array(items.length);
  var idx = 0;
  function next() {
    if (idx >= items.length) return Promise.resolve();
    var cur = idx++;
    return worker(items[cur], cur).then(function (res) {
      results[cur] = res;
      return next();
    });
  }
  var workers = [];
  for (var i = 0; i < Math.min(concurrency, items.length); i++) workers.push(next());
  return Promise.all(workers).then(function () { return results; });
}

function normalizeEpgName(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\(\s*\d{3,4}[pi]\s*\)/gi, '')
    .replace(/\b(hd|fhd|sd|uhd|4k|russia|русский|russian|документальный)\b/gi, '')
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/gi, '');
}

var EPG_ALIASES = {
  'россия1': ['россия1', 'russia1'],
  'россияк': ['россияк', 'россиякультура', 'культура'],
  'россия24': ['россия24', 'russia24'],
  'нтв': ['нтв', 'ntv'],
  'твц': ['твц', 'твцентр', 'твцентрмосква'],
  'карусель': ['карусель'],
  'звезда': ['звезда'],
  'звездаплюс': ['звездаплюс'],
  'пятница': ['пятница'],
  '360': ['360', '360подмосковье', '360°'],
  '360news': ['360новости', '360news'],
  'рбктв': ['рбк', 'рбктв'],
  'известия': ['известия', 'известияhd'],
  'euronews': ['euronews', 'euronewsрусский'],
  'rtnews': ['rt', 'rtnews'],
  'ртд': ['ртд', 'rtd', 'rtdocumentary'],
  'dw': ['dw', 'deutschewelle'],
  'aljazeeraenglish': ['aljazeera', 'aljazeeraenglish'],
  'don24': ['дон24'],
  'astrahan24': ['астрахань24'],
  'crimea24': ['крым24'],
  'vestifm': ['вестиfm', 'вестифм'],
  'probusiness': ['пробизнес', 'probusiness'],
  'horosheekino': ['хорошеекино'],
  'dorama': ['дорама'],
  'kinoseriya': ['киносерия'],
  'muzhskoy': ['мужской', 'мужскойhd'],
  'ntvseries': ['нтвсериал'],
  'eurosport1': ['eurosport1', 'евроспорт1'],
  'eurosport2': ['eurosport2', 'евроспорт2'],
  'starttriumf': ['старттриумф', 'starttriumf'],
  'volleyball': ['волейбол', 'volleyball'],
  'mmatvcom': ['mmatv', 'мматв'],
  'lovenature': ['lovenature'],
  'chassepeche': ['chassepeche', 'охотаирыбалка'],
  'bollywood': ['bollywood', 'bollywoodhd'],
  'nashatema': ['нашатема'],
  'ministerstvoidey': ['министерствоидей'],
  'smotrim100fakty': ['100факты', 'факты']
};

function loadEpgIndex(epgUrl) {
  if (!epgUrl) return Promise.resolve(Object.create(null));
  console.log('[playlist] fetching EPG index:', epgUrl);
  return fetchWithTimeout(epgUrl, {}, 30000).then(function (res) {
    if (!res.ok) throw new Error('EPG HTTP ' + res.status);
    return res.arrayBuffer();
  }).then(function (buf) {
    var raw = Buffer.from(buf);
    var xml = (/\.gz(?:$|\?)/i.test(epgUrl) ? zlib.gunzipSync(raw) : raw).toString('utf8');
    var map = Object.create(null);
    var re = /<channel\s+[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/channel>/gi;
    var m;
    while ((m = re.exec(xml)) !== null) {
      var id = m[1].trim();
      var block = m[2];
      var reName = /<display-name[^>]*>([^<]+)<\/display-name>/gi;
      var nm;
      while ((nm = reName.exec(block)) !== null) {
        var text = nm[1].trim();
        var rawLow = normalizeEpgName(text);
        if (rawLow && !map[rawLow]) map[rawLow] = id;
        var tight = text.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, '');
        if (tight && !map[tight]) map[tight] = id;
      }
    }
    console.log('[playlist] EPG index entries:', Object.keys(map).length);
    return map;
  }).catch(function (err) {
    console.warn('[playlist] EPG index skipped:', err && err.message || err);
    return Object.create(null);
  });
}

function resolveEpgId(ch, epgMap) {
  if (!epgMap) return ch.tvgId || '';
  var keys = [];
  var n1 = normalizeEpgName(ch.name);
  var n2 = String(ch.name || '').toLowerCase().replace(/\(\s*\d{3,4}[pi]\s*\)/gi, '').replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, '');
  var n3 = normalizeEpgName(String(ch.tvgId || '').split('.')[0]);
  if (n2) keys.push(n2);
  if (n1 && n1 !== n2) keys.push(n1);
  if (n3) keys.push(n3);
  var base = keys.slice();
  for (var i = 0; i < base.length; i++) {
    var aliases = EPG_ALIASES[base[i]];
    if (aliases) keys = keys.concat(aliases);
  }
  for (var j = 0; j < keys.length; j++) {
    if (epgMap[keys[j]]) return epgMap[keys[j]];
  }
  return ch.tvgId || '';
}

function escapeAttr(val) {
  return String(val || '').replace(/"/g, '').replace(/\r?\n/g, ' ').trim();
}

function main() {
  var cfg = readJson(CONFIG_PATH);
  var dryRun = process.argv.indexOf('--dry-run') >= 0;
  var sourceUrls = Array.isArray(cfg.sources) ? cfg.sources : [];

  console.log('[playlist] fetching', sourceUrls.length, 'source(s)...');
  return Promise.all(sourceUrls.map(function (u) {
    return fetchWithTimeout(u, {}, FETCH_TIMEOUT_MS).then(function (res) {
      if (!res.ok) throw new Error('Failed to fetch ' + u + ': HTTP ' + res.status);
      return res.text();
    });
  })).then(function (texts) {
    var raw = [];
    for (var i = 0; i < (cfg.manualChannels || []).length; i++) {
      raw.push(cfg.manualChannels[i]);
    }
    for (var j = 0; j < texts.length; j++) {
      raw = raw.concat(parseM3U(texts[j]));
    }

    var seenUrl = Object.create(null);
    var candidates = [];
    for (var k = 0; k < raw.length; k++) {
      var ch = raw[k];
      if (!ch || !ch.url || seenUrl[ch.url]) continue;
      if (matchesAny(ch.url, cfg.excludePatterns || []) >= 0) continue;
      var cls = ch.category ? { category: ch.category, priority: -1000 + k } : classify(ch, cfg);
      if (!cls) continue;
      seenUrl[ch.url] = true;
      candidates.push({
        name: cleanDisplayName(ch.name),
        rawName: ch.name,
        tvgId: ch.tvgId || '',
        tvgLogo: ch.tvgLogo || '',
        url: ch.url,
        category: cls.category,
        priority: cls.priority,
        res: parseResolutionScore(ch.name),
        geoBlocked: /\[Geo-blocked\]/i.test(ch.name)
      });
    }

    console.log('[playlist] probing', candidates.length, 'HTTPS candidates...');
    return runPool(candidates, CONCURRENCY, function (cand) {
      return probeStream(cand.url).then(function (res) {
        return Object.assign({}, cand, { probe: res });
      });
    });
  }).then(function (probed) {
    return loadEpgIndex(cfg.epgUrl).then(function (epgMap) {
      return { probed: probed, epgMap: epgMap };
    });
  }).then(function (bundle) {
    var probed = bundle.probed;
    var epgMap = bundle.epgMap;
    var byCat = Object.create(null);
    var i;
    for (i = 0; i < CATEGORIES.length; i++) byCat[CATEGORIES[i]] = [];

    var deadCount = 0;
    for (i = 0; i < probed.length; i++) {
      var item = probed[i];
      if (!item.probe || !item.probe.ok) {
        deadCount++;
        continue;
      }
      if (!byCat[item.category]) continue;
      byCat[item.category].push(item);
    }

    var finalChannels = [];
    var counts = {};
    var corsCount = 0;
    var seenName = Object.create(null);
    var seenTvg = Object.create(null);

    for (i = 0; i < CATEGORIES.length; i++) {
      var cat = CATEGORIES[i];
      var list = byCat[cat].slice().sort(function (a, b) {
        // 1. CORS-enabled streams first (critical for WebView / browser hls.js)
        if (a.probe.cors !== b.probe.cors) return a.probe.cors ? -1 : 1;
        // 2. Priority (federal order / .ru domain)
        if (a.priority !== b.priority) return a.priority - b.priority;
        // 3. Non geo-blocked slightly preferred when tied
        if (a.geoBlocked !== b.geoBlocked) return a.geoBlocked ? 1 : -1;
        // 4. Higher resolution
        if (a.res !== b.res) return b.res - a.res;
        return a.name.localeCompare(b.name, 'ru');
      });

      var limit = (cfg.limits && cfg.limits[cat]) || 20;
      var picked = 0;
      var brandCount = Object.create(null);
      for (var m = 0; m < list.length && picked < limit; m++) {
        var c = list[m];
        var key = normalizeKey(c.name);
        var baseTvg = String(c.tvgId || '').toLowerCase().split('@')[0];
        if (!key || seenName[key]) continue;
        if (baseTvg && seenTvg[baseTvg]) continue;
        // Limit single-brand channel packs (e.g. ANTENNA *) for better variety
        if (/^antenna\s+/i.test(c.name)) {
          brandCount.antenna = (brandCount.antenna || 0) + 1;
          if (brandCount.antenna > 5) continue;
        }
        seenName[key] = true;
        if (baseTvg) seenTvg[baseTvg] = true;
        finalChannels.push(c);
        picked++;
        if (c.probe.cors) corsCount++;
      }
      counts[cat] = picked;
    }

    var epgMatched = 0;
    var m3uLines = [
      '#EXTM3U url-tvg="' + escapeAttr(cfg.epgUrl) + '" x-tvg-url="' + escapeAttr(cfg.epgUrl) + '"'
    ];
    for (i = 0; i < finalChannels.length; i++) {
      var fc = finalChannels[i];
      var resolvedId = resolveEpgId(fc, epgMap);
      if (resolvedId && resolvedId !== fc.tvgId) epgMatched++;
      else if (resolvedId && /^\d+$/.test(resolvedId)) epgMatched++;
      var attrs = '-1';
      if (resolvedId) attrs += ' tvg-id="' + escapeAttr(resolvedId) + '"';
      if (fc.tvgLogo) attrs += ' tvg-logo="' + escapeAttr(fc.tvgLogo) + '"';
      attrs += ' group-title="' + escapeAttr(fc.category) + '"';
      m3uLines.push('#EXTINF:' + attrs + ',' + fc.name);
      m3uLines.push(fc.probe.finalUrl || fc.url);
    }

    var status = {
      updatedAt: new Date().toISOString(),
      epgUrl: cfg.epgUrl,
      epgMatched: epgMatched,
      totalChannels: finalChannels.length,
      corsEnabled: corsCount,
      probedCandidates: probed.length,
      droppedCandidates: deadCount,
      categories: counts
    };

    console.log('[playlist] result:', JSON.stringify(status, null, 2));

    if (!dryRun) {
      fs.writeFileSync(OUT_M3U, m3uLines.join('\n') + '\n', 'utf8');
      fs.writeFileSync(OUT_STATUS, JSON.stringify(status, null, 2) + '\n', 'utf8');
      console.log('[playlist] wrote', OUT_M3U, 'and', OUT_STATUS);
    }
  });
}

main().catch(function (err) {
  console.error('[playlist] fatal:', err && err.stack || err);
  process.exit(1);
});
