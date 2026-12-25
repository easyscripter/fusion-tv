'use strict';

// Yandex Cloud Functions (Node.js 22, без npm-зависимостей).
// Анонимная статистика FusionTV + простой HTML-дашборд.
//
// Переменные окружения:
//   BUCKET    — имя бакета в Yandex Object Storage (можно тот же fusiontv-qr-relay)
//   ADMIN_KEY — секретный ключ для просмотра дашборда
//               (заголовок x-admin-key / Authorization: Bearer <key>, либо ?key=<key>)
//
// К функции должен быть привязан сервисный аккаунт с ролью storage.editor на этот бакет.

var crypto = require('crypto');

var ALLOWED_EVENTS = Object.create(null);
['open', 'install', 'playlist_add', 'play', 'epg_ok', 'epg_err', 'pl_err'].forEach(function (k) {
  ALLOWED_EVENTS[k] = 1;
});

var MAX_UIDS = 50000;
var MAX_KEYS = 50;
var MAX_RETRIES = 4;
var GET_CONCURRENCY = 10;

function reply(status, body, ct, withCors) {
  var h = { 'Cache-Control': 'no-store' };
  if (withCors) {
    h['Access-Control-Allow-Origin'] = '*';
    h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, x-admin-key';
  }
  if (ct) h['Content-Type'] = ct;
  return { statusCode: status, headers: h, body: body || '' };
}

function cleanToken(s, maxLen) {
  if (typeof s !== 'string') return '';
  return s.replace(/[^a-zA-Z0-9._:/-]/g, '').slice(0, maxLen || 32);
}

function dateKey(offsetDays) {
  var d = new Date(Date.now() + (offsetDays || 0) * 86400000);
  var y = d.getUTCFullYear();
  var m = String(d.getUTCMonth() + 1).padStart(2, '0');
  var day = String(d.getUTCDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function objUrl(bucket, day) {
  return 'https://storage.yandexcloud.net/' + encodeURIComponent(bucket) + '/stats/' + day + '.json';
}

function toSafeMap(src) {
  var out = Object.create(null);
  if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
  Object.keys(src).forEach(function (k) {
    var n = Number(src[k]);
    if (k && isFinite(n) && n > 0) out[k] = n;
  });
  return out;
}

function emptyDay(day) {
  return {
    day: day,
    total: 0,
    uids: [],
    events: Object.create(null),
    versions: Object.create(null),
    platforms: Object.create(null),
    meta: Object.create(null)
  };
}

function inc(obj, key, amount) {
  if (!key) return;
  var delta = typeof amount === 'number' ? amount : 1;
  var has = Object.prototype.hasOwnProperty.call(obj, key);
  if (!has && Object.keys(obj).length >= MAX_KEYS) {
    obj.other = (Object.prototype.hasOwnProperty.call(obj, 'other') ? obj.other : 0) + delta;
    return;
  }
  obj[key] = (has ? obj[key] : 0) + delta;
}

function hasKeyTimingSafe(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !expected) return false;
  var a = crypto.createHash('sha256').update(provided, 'utf8').digest();
  var b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function extractAdminKey(event) {
  var hdrs = event.headers || {};
  var lower = Object.create(null);
  Object.keys(hdrs).forEach(function (k) { lower[k.toLowerCase()] = hdrs[k]; });
  if (typeof lower['x-admin-key'] === 'string' && lower['x-admin-key']) return lower['x-admin-key'].trim();
  if (typeof lower.authorization === 'string') {
    var m = lower.authorization.match(/^Bearer\s+(.+)$/i);
    if (m) return m[1].trim();
  }
  var qs = event.queryStringParameters || {};
  return typeof qs.key === 'string' ? qs.key : '';
}

function loadDay(bucket, token, day) {
  return fetch(objUrl(bucket, day), {
    method: 'GET',
    headers: { 'Authorization': 'Bearer ' + token }
  }).then(function (r) {
    if (r.status === 404) return { data: emptyDay(day), etag: '', exists: false };
    if (!r.ok) throw new Error('storage GET ' + r.status);
    var etag = (r.headers && r.headers.get && r.headers.get('etag')) || '';
    return r.text().then(function (txt) {
      try {
        var raw = JSON.parse(txt);
        if (!raw || typeof raw !== 'object') return { data: emptyDay(day), etag: etag, exists: true };
        return {
          data: {
            day: day,
            total: isFinite(Number(raw.total)) ? Number(raw.total) : 0,
            uids: Array.isArray(raw.uids) ? raw.uids.filter(function (u) { return typeof u === 'string'; }) : [],
            events: toSafeMap(raw.events),
            versions: toSafeMap(raw.versions),
            platforms: toSafeMap(raw.platforms),
            meta: toSafeMap(raw.meta)
          },
          etag: etag,
          exists: true
        };
      } catch (e) {
        return { data: emptyDay(day), etag: etag, exists: true };
      }
    });
  });
}

function saveDay(bucket, token, day, data, etag, exists) {
  var headers = {
    'Authorization': 'Bearer ' + token,
    'Content-Type': 'application/json'
  };
  if (exists && etag) headers['If-Match'] = etag;
  else if (!exists) headers['If-None-Match'] = '*';
  return fetch(objUrl(bucket, day), {
    method: 'PUT',
    headers: headers,
    body: JSON.stringify(data)
  }).then(function (r) {
    if (r.status === 412) return { conflict: true };
    if (!r.ok) throw new Error('storage PUT ' + r.status);
    return { conflict: false };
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

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderTable(title, map) {
  var rows = Object.keys(map || {}).sort(function (a, b) { return map[b] - map[a]; });
  var body = rows.length
    ? rows.map(function (k) { return '<tr><td>' + esc(k) + '</td><td class="n">' + map[k] + '</td></tr>'; }).join('')
    : '<tr><td colspan="2" class="muted">Нет данных</td></tr>';
  return '<div class="card"><h3>' + esc(title) + '</h3><table>' + body + '</table></div>';
}

function renderHtml(summary) {
  var dayRows = summary.days.map(function (d) {
    return '<tr><td>' + esc(d.day) + (d.missing ? ' <span class="muted">(err)</span>' : '') + '</td><td class="n">' + d.dau + '</td><td class="n">' + d.total + '</td><td class="n">' + (d.installs || 0) + '</td><td class="n">' + (d.plays || 0) + '</td></tr>';
  }).join('');
  return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>FusionTV — Статистика</title><style>'
    + 'body{margin:0;padding:24px;font:14px/1.45 system-ui,-apple-system,sans-serif;background:#0f1115;color:#e8eaed}'
    + 'h1{margin:0 0 6px;font-size:22px}h3{margin:0 0 10px;font-size:15px;color:#b8c0cc}'
    + '.sub{color:#8b95a5;margin-bottom:20px}.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:18px}'
    + '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-bottom:18px}'
    + '.card{background:#181b22;border:1px solid #262b36;border-radius:12px;padding:14px}'
    + '.kpi{font-size:28px;font-weight:700;margin-top:4px}.muted{color:#8b95a5}'
    + 'table{width:100%;border-collapse:collapse}th,td{padding:6px 4px;border-bottom:1px solid #232833;text-align:left}'
    + 'th{color:#8b95a5;font-weight:500}.n{text-align:right;font-variant-numeric:tabular-nums}'
    + '</style></head><body>'
    + '<h1>FusionTV — Статистика</h1>'
    + '<div class="sub">Период: последние ' + summary.periodDays + ' дн. (обновлено ' + esc(summary.generatedAt) + ' UTC'
    + (summary.failedDays ? ', недоступно дней: ' + summary.failedDays : '') + ')</div>'
    + '<div class="kpis">'
    + '<div class="card"><div class="muted">DAU сегодня</div><div class="kpi">' + summary.dauToday + '</div></div>'
    + '<div class="card"><div class="muted">Уникальных за период</div><div class="kpi">' + summary.uniquePeriod + '</div></div>'
    + '<div class="card"><div class="muted">Установок за период</div><div class="kpi">' + summary.installs + '</div></div>'
    + '<div class="card"><div class="muted">Событий за период</div><div class="kpi">' + summary.total + '</div></div>'
    + '</div>'
    + '<div class="card" style="margin-bottom:18px"><h3>По дням</h3><table><thead><tr><th>Дата</th><th class="n">DAU</th><th class="n">Событий</th><th class="n">Установок</th><th class="n">Запусков ТВ</th></tr></thead><tbody>' + dayRows + '</tbody></table></div>'
    + '<div class="grid">'
    + renderTable('Ошибки', summary.errors)
    + renderTable('Платформы', summary.platforms)
    + renderTable('Версии плагина', summary.versions)
    + renderTable('События', summary.events)
    + renderTable('Детали (источники / режимы)', summary.meta)
    + '</div></body></html>';
}

module.exports.handler = async function (event, context) {
  var method = String(event.httpMethod || 'GET').toUpperCase();
  if (method === 'OPTIONS') return reply(204, '', null, true);

  var bucket = process.env.BUCKET;
  var adminKey = process.env.ADMIN_KEY || '';
  var token = context && context.token && context.token.access_token;
  if (!bucket || !token) {
    return reply(500, JSON.stringify({ error: 'Missing BUCKET env or service account' }), 'application/json', method === 'POST');
  }

  try {
    if (method === 'POST') {
      var raw = event.body || '';
      if (event.isBase64Encoded) raw = Buffer.from(raw, 'base64').toString('utf8');
      if (Buffer.byteLength(raw, 'utf8') > 4096) return reply(413, '', 'application/json', true);
      var p;
      try { p = JSON.parse(raw); } catch (e) { return reply(400, '', 'application/json', true); }
      if (!p || typeof p !== 'object') return reply(400, '', 'application/json', true);

      var ev = cleanToken(p.e, 24);
      if (!ALLOWED_EVENTS[ev]) return reply(400, JSON.stringify({ error: 'Unknown event' }), 'application/json', true);

      var ver = cleanToken(p.v, 16) || 'unknown';
      var plat = cleanToken(p.p, 24) || 'unknown';
      var uid = cleanToken(p.u, 40);
      var meta = cleanToken(p.m, 32);
      var day = dateKey(0);

      for (var attempt = 0; attempt < MAX_RETRIES; attempt++) {
        var loaded = await loadDay(bucket, token, day);
        var data = loaded.data;
        data.total = (data.total || 0) + 1;
        inc(data.events, ev);
        inc(data.versions, ver);
        inc(data.platforms, plat);
        if (meta) inc(data.meta, ev + ':' + meta);
        if (uid && data.uids.length < MAX_UIDS) {
          var seen = Object.create(null);
          for (var uIdx = 0; uIdx < data.uids.length; uIdx++) seen[data.uids[uIdx]] = 1;
          if (!seen[uid]) data.uids.push(uid);
        }
        var saved = await saveDay(bucket, token, day, data, loaded.etag, loaded.exists);
        if (!saved.conflict) return reply(204, '', null, true);
      }
      return reply(409, JSON.stringify({ error: 'Concurrent write conflict, retry' }), 'application/json', true);
    }

    if (method === 'GET') {
      var provided = extractAdminKey(event);
      if (!hasKeyTimingSafe(provided, adminKey)) {
        return reply(403, 'Forbidden', 'text/plain; charset=utf-8', false);
      }
      var qs = event.queryStringParameters || {};
      var n = Math.min(Math.max(parseInt(qs.days || '14', 10) || 14, 1), 90);
      var days = [];
      for (var i = 0; i < n; i++) days.push(dateKey(-i));

      var failedDays = 0;
      var loadedList = await runPool(days, GET_CONCURRENCY, function (d) {
        return loadDay(bucket, token, d).then(function (r) {
          return r.data;
        }).catch(function () {
          failedDays++;
          var fallback = emptyDay(d);
          fallback.missing = true;
          return fallback;
        });
      });

      var events = Object.create(null);
      var versions = Object.create(null);
      var platforms = Object.create(null);
      var meta = Object.create(null);
      var errors = Object.create(null);
      var uidSet = Object.create(null);
      var total = 0, installs = 0;

      var dayRows = loadedList.map(function (d) {
        total += d.total || 0;
        installs += (d.events && Object.prototype.hasOwnProperty.call(d.events, 'install')) ? d.events.install : 0;
        Object.keys(d.events || {}).forEach(function (k) { inc(events, k, d.events[k]); });
        Object.keys(d.versions || {}).forEach(function (k) { inc(versions, k, d.versions[k]); });
        Object.keys(d.platforms || {}).forEach(function (k) { inc(platforms, k, d.platforms[k]); });
        Object.keys(d.meta || {}).forEach(function (k) {
          if (k.indexOf('epg_err:') === 0 || k.indexOf('pl_err:') === 0) inc(errors, k, d.meta[k]);
          else inc(meta, k, d.meta[k]);
        });
        (d.uids || []).forEach(function (u) { uidSet[u] = 1; });
        return {
          day: d.day,
          dau: (d.uids || []).length,
          total: d.total || 0,
          installs: (d.events && Object.prototype.hasOwnProperty.call(d.events, 'install')) ? d.events.install : 0,
          plays: (d.events && Object.prototype.hasOwnProperty.call(d.events, 'play')) ? d.events.play : 0,
          missing: !!d.missing
        };
      });

      var summary = {
        generatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
        periodDays: n,
        failedDays: failedDays,
        dauToday: dayRows[0] ? dayRows[0].dau : 0,
        uniquePeriod: Object.keys(uidSet).length,
        installs: installs,
        total: total,
        days: dayRows,
        events: events,
        errors: errors,
        versions: versions,
        platforms: platforms,
        meta: meta
      };

      if (qs.format === 'json') return reply(200, JSON.stringify(summary, null, 2), 'application/json; charset=utf-8', false);
      return reply(200, renderHtml(summary), 'text/html; charset=utf-8', false);
    }

    return reply(405, 'Method not allowed', 'text/plain; charset=utf-8', false);
  } catch (err) {
    console.error('[stats] unhandled error:', err && err.stack || err);
    return reply(502, JSON.stringify({ error: String(err && err.message || err) }), 'application/json', method === 'POST');
  }
};
