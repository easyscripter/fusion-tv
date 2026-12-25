'use strict';

// Yandex Cloud Functions (Node.js 22, без npm-зависимостей).
// ntfy-совместимый relay для QR-ввода ссылок (send.html) и логов поддержки (log.html).
//
// Переменные окружения:
//   BUCKET  — имя бакета в Yandex Object Storage (например: fusiontv-qr-relay)
//   TTL_SEC — срок жизни сообщений в секундах (по умолчанию 3600 = 1 час)
//
// К функции должен быть привязан сервисный аккаунт с ролью storage.editor на этот бакет.
// Токен берётся автоматически из context.token.access_token (ключи хранить не нужно).

var crypto = require('crypto');

var TOPIC_RE = /^lampa-(?:iptv|log)-[a-z0-9]{8,64}$/;
var MAX_BODY = 64 * 1024;
var MAX_MSGS = 20;
var MAX_RETRIES = 4;

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store'
  };
}

function reply(status, body, contentType) {
  var hdrs = corsHeaders();
  if (contentType) hdrs['Content-Type'] = contentType;
  return { statusCode: status, headers: hdrs, body: body || '' };
}

function storageUrl(bucket, topic) {
  return 'https://storage.yandexcloud.net/' + encodeURIComponent(bucket) + '/relay/' + encodeURIComponent(topic) + '.json';
}

function makeMsgId() {
  return 'm' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex');
}

function loadMessages(bucket, token, topic) {
  return fetch(storageUrl(bucket, topic), {
    method: 'GET',
    headers: { 'Authorization': 'Bearer ' + token }
  }).then(function (r) {
    if (r.status === 404) return { list: [], etag: '', exists: false };
    if (!r.ok) throw new Error('storage GET ' + r.status);
    var etag = (r.headers && r.headers.get && r.headers.get('etag')) || '';
    return r.text().then(function (txt) {
      try {
        var arr = JSON.parse(txt);
        return { list: Array.isArray(arr) ? arr : [], etag: etag, exists: true };
      } catch (e) {
        return { list: [], etag: etag, exists: true };
      }
    });
  });
}

function saveMessages(bucket, token, topic, list, etag, exists) {
  var headers = {
    'Authorization': 'Bearer ' + token,
    'Content-Type': 'application/json'
  };
  if (exists && etag) headers['If-Match'] = etag;
  else if (!exists) headers['If-None-Match'] = '*';
  return fetch(storageUrl(bucket, topic), {
    method: 'PUT',
    headers: headers,
    body: JSON.stringify(list)
  }).then(function (r) {
    if (r.status === 412) return { conflict: true };
    if (!r.ok) throw new Error('storage PUT ' + r.status);
    return { conflict: false };
  });
}

function parseRoute(event) {
  if (event.pathParams && event.pathParams.topic) {
    return { topic: String(event.pathParams.topic), isJson: /\/json(?:$|\?)/.test(event.url || event.path || '') };
  }
  if (event.queryStringParameters && event.queryStringParameters.topic) {
    return { topic: String(event.queryStringParameters.topic), isJson: true };
  }
  var rawPath = String(event.url || event.path || '').split('?')[0];
  var m = rawPath.match(/\/(lampa-(?:iptv|log)-[a-z0-9]+)(\/json)?\/?$/);
  if (!m) return null;
  return { topic: m[1], isJson: !!m[2] };
}

function decodeBody(event) {
  var body = event.body || '';
  if (event.isBase64Encoded) body = Buffer.from(body, 'base64').toString('utf8');
  return String(body);
}

module.exports.handler = async function (event, context) {
  var method = String(event.httpMethod || 'GET').toUpperCase();
  if (method === 'OPTIONS') return reply(204, '');

  var bucket = process.env.BUCKET;
  var ttl = parseInt(process.env.TTL_SEC || '3600', 10) || 3600;
  var token = context && context.token && context.token.access_token;
  if (!bucket || !token) {
    return reply(500, JSON.stringify({ error: 'Function is missing BUCKET env or attached service account' }), 'application/json');
  }

  var route = parseRoute(event);
  if (!route || !TOPIC_RE.test(route.topic)) {
    return reply(400, JSON.stringify({ error: 'Invalid topic' }), 'application/json');
  }

  var nowSec = Math.floor(Date.now() / 1000);

  try {
    if (method === 'POST') {
      var text = decodeBody(event);
      if (!text) return reply(400, JSON.stringify({ error: 'Empty body' }), 'application/json');
      if (Buffer.byteLength(text, 'utf8') > MAX_BODY) {
        return reply(413, JSON.stringify({ error: 'Body too large' }), 'application/json');
      }

      var msg = {
        id: makeMsgId(),
        time: nowSec,
        expires: nowSec + ttl,
        event: 'message',
        topic: route.topic,
        message: text
      };

      for (var attempt = 0; attempt < MAX_RETRIES; attempt++) {
        var loaded = await loadMessages(bucket, token, route.topic);
        var existing = loaded.list.filter(function (m) { return m && m.time && (nowSec - m.time) < ttl; });
        if (existing.length >= MAX_MSGS) existing = existing.slice(existing.length - (MAX_MSGS - 1));
        existing.push(msg);
        var saved = await saveMessages(bucket, token, route.topic, existing, loaded.etag, loaded.exists);
        if (!saved.conflict) return reply(200, JSON.stringify(msg), 'application/json');
      }
      return reply(409, JSON.stringify({ error: 'Concurrent write conflict, retry' }), 'application/json');
    }

    if (method === 'GET') {
      var cur = await loadMessages(bucket, token, route.topic);
      var fresh = cur.list.filter(function (m) { return m && m.time && (nowSec - m.time) < ttl; });
      // Формат NDJSON, полностью совместимый с ntfy.sh /json?poll=1&since=all
      var ndjson = fresh.map(function (m) { return JSON.stringify(m); }).join('\n');
      if (ndjson) ndjson += '\n';
      return reply(200, ndjson, 'application/x-ndjson; charset=utf-8');
    }

    return reply(405, JSON.stringify({ error: 'Method not allowed' }), 'application/json');
  } catch (err) {
    console.error('[relay] unhandled error:', err && err.stack || err);
    return reply(502, JSON.stringify({ error: String(err && err.message || err) }), 'application/json');
  }
};
