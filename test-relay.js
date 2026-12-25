'use strict';

var assert = require('assert');
var relay = require('./relay/index.js');
var stats = require('./stats/index.js');

process.env.BUCKET = 'test-bucket';
process.env.ADMIN_KEY = 'super-secret-key';
process.env.TTL_SEC = '3600';

var ctx = { token: { access_token: 'mock-token' } };
var store = Object.create(null);
var etags = Object.create(null);
var failFirstPutFor = Object.create(null);
var failGetPrefix = '';
var verSeq = 1;

function mockHeaders(obj) {
  return {
    get: function (k) {
      var low = String(k || '').toLowerCase();
      return obj[low] || '';
    }
  };
}

global.fetch = function (url, opts) {
  var method = (opts && opts.method) || 'GET';
  var hdrs = (opts && opts.headers) || {};

  if (method === 'GET') {
    if (failGetPrefix && url.indexOf(failGetPrefix) >= 0) {
      return Promise.resolve({ ok: false, status: 500, headers: mockHeaders({}), text: function () { return Promise.resolve(''); } });
    }
    if (!Object.prototype.hasOwnProperty.call(store, url)) {
      return Promise.resolve({ ok: false, status: 404, headers: mockHeaders({}), text: function () { return Promise.resolve(''); } });
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      headers: mockHeaders({ etag: etags[url] }),
      text: function () { return Promise.resolve(store[url]); }
    });
  }

  if (method === 'PUT') {
    if (failFirstPutFor[url]) {
      delete failFirstPutFor[url];
      return Promise.resolve({ ok: false, status: 412, headers: mockHeaders({}), text: function () { return Promise.resolve(''); } });
    }
    var exists = Object.prototype.hasOwnProperty.call(store, url);
    if (hdrs['If-None-Match'] === '*' && exists) {
      return Promise.resolve({ ok: false, status: 412, headers: mockHeaders({}), text: function () { return Promise.resolve(''); } });
    }
    if (hdrs['If-Match'] && hdrs['If-Match'] !== etags[url]) {
      return Promise.resolve({ ok: false, status: 412, headers: mockHeaders({}), text: function () { return Promise.resolve(''); } });
    }
    store[url] = String(opts.body || '');
    etags[url] = '"v' + (verSeq++) + '"';
    return Promise.resolve({ ok: true, status: 200, headers: mockHeaders({ etag: etags[url] }), text: function () { return Promise.resolve(''); } });
  }

  return Promise.reject(new Error('Unexpected fetch ' + method + ' ' + url));
};

async function run() {
  // ---- relay tests ----
  var bad = await relay.handler({ httpMethod: 'GET', queryStringParameters: { topic: 'bad-topic' } }, ctx);
  assert.strictEqual(bad.statusCode, 400, 'invalid topic must return 400');

  var opt = await relay.handler({ httpMethod: 'OPTIONS' }, ctx);
  assert.strictEqual(opt.statusCode, 204);
  assert.strictEqual(opt.headers['Access-Control-Allow-Origin'], '*');

  // Both lampa-iptv-* and lampa-log-* must work
  for (var t of ['lampa-iptv-abcd1234', 'lampa-log-wxyz9876']) {
    var r1 = await relay.handler({ httpMethod: 'POST', queryStringParameters: { topic: t }, body: JSON.stringify({ ok: 1 }) }, ctx);
    assert.strictEqual(r1.statusCode, 200, 'POST failed for ' + t);
    var m1 = JSON.parse(r1.body);

    // Trigger a 412 retry on second POST
    var key = 'https://storage.yandexcloud.net/test-bucket/relay/' + t + '.json';
    failFirstPutFor[key] = true;
    var r2 = await relay.handler({ httpMethod: 'POST', queryStringParameters: { topic: t }, body: JSON.stringify({ ok: 2 }) }, ctx);
    assert.strictEqual(r2.statusCode, 200, 'POST retry on 412 failed for ' + t);
    var m2 = JSON.parse(r2.body);
    assert.notStrictEqual(m1.id, m2.id, 'message IDs must be unique');

    var g = await relay.handler({ httpMethod: 'GET', queryStringParameters: { topic: t } }, ctx);
    assert.strictEqual(g.statusCode, 200);
    var lines = g.body.trim().split('\n');
    assert.strictEqual(lines.length, 2, 'both messages should be preserved after 412 retry');
  }

  // Existing object with missing/empty ETag must NOT send If-None-Match: *
  var noEtagTopic = 'lampa-iptv-noetag99';
  var noEtagUrl = 'https://storage.yandexcloud.net/test-bucket/relay/' + noEtagTopic + '.json';
  store[noEtagUrl] = JSON.stringify([]);
  etags[noEtagUrl] = '';
  var rNoEtag = await relay.handler({ httpMethod: 'POST', queryStringParameters: { topic: noEtagTopic }, body: JSON.stringify({ ok: 3 }) }, ctx);
  assert.strictEqual(rNoEtag.statusCode, 200, 'existing object without ETag must succeed instead of 409');

  // ---- stats tests ----
  var sBad = await stats.handler({ httpMethod: 'POST', body: JSON.stringify({ e: 'unknown' }) }, ctx);
  assert.strictEqual(sBad.statusCode, 400);

  // Non-string / prototype-poisoning payloads must be handled safely
  var sProto = await stats.handler({
    httpMethod: 'POST',
    body: JSON.stringify({ e: 'open', v: 'constructor', p: { nested: 1 }, u: 'u1', m: 'toString' })
  }, ctx);
  assert.strictEqual(sProto.statusCode, 204);

  var sErr = await stats.handler({
    httpMethod: 'POST',
    body: JSON.stringify({ e: 'epg_err', v: '0.10.0', p: 'tizen', u: 'u2', m: 'http_404' })
  }, ctx);
  assert.strictEqual(sErr.statusCode, 204);

  var sPlay = await stats.handler({
    httpMethod: 'POST',
    body: JSON.stringify({ e: 'play', v: '0.10.0', p: 'webos', u: 'u2', m: 'live' })
  }, ctx);
  assert.strictEqual(sPlay.statusCode, 204);

  // 412 retry on stats POST
  var today = new Date().toISOString().slice(0, 10);
  var todayUrl = 'https://storage.yandexcloud.net/test-bucket/stats/' + today + '.json';
  failFirstPutFor[todayUrl] = true;
  var sRetry = await stats.handler({
    httpMethod: 'POST',
    body: JSON.stringify({ e: 'epg_ok', v: '0.10.0', p: 'tizen', u: 'u3' })
  }, ctx);
  assert.strictEqual(sRetry.statusCode, 204, 'stats POST retry on 412 must succeed');

  // Existing stats object with empty ETag must NOT send If-None-Match: *
  etags[todayUrl] = '';
  var sNoEtag = await stats.handler({
    httpMethod: 'POST',
    body: JSON.stringify({ e: 'open', v: '0.10.0', p: 'tizen', u: 'u3' })
  }, ctx);
  assert.strictEqual(sNoEtag.statusCode, 204, 'stats POST with empty ETag must succeed instead of 409');

  // GET auth: wrong key -> 403, no CORS *
  var g403 = await stats.handler({ httpMethod: 'GET', queryStringParameters: { key: 'wrong' } }, ctx);
  assert.strictEqual(g403.statusCode, 403);
  assert.strictEqual(g403.headers['Access-Control-Allow-Origin'], undefined, 'GET must not send CORS *');

  // GET auth via x-admin-key header + graceful degradation on one failing past day
  var yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  failGetPrefix = '/stats/' + yesterday + '.json';
  var gHdr = await stats.handler({
    httpMethod: 'GET',
    headers: { 'X-Admin-Key': 'super-secret-key' },
    queryStringParameters: { days: '3', format: 'json' }
  }, ctx);
  assert.strictEqual(gHdr.statusCode, 200);
  assert.strictEqual(gHdr.headers['Access-Control-Allow-Origin'], undefined);
  var summary = JSON.parse(gHdr.body);
  assert.strictEqual(summary.failedDays, 1);
  assert.strictEqual(summary.total, 5);
  assert.strictEqual(summary.errors['epg_err:http_404'], 1);
  assert.strictEqual(summary.events.play, 1);

  // GET auth via Bearer token (HTML)
  failGetPrefix = '';
  var gHtml = await stats.handler({
    httpMethod: 'GET',
    headers: { Authorization: 'Bearer super-secret-key' },
    queryStringParameters: { days: '2' }
  }, ctx);
  assert.strictEqual(gHtml.statusCode, 200);
  assert(gHtml.body.indexOf('Ошибки') >= 0, 'HTML must include Ошибки card');
  assert(gHtml.body.indexOf('Платформы') >= 0, 'HTML must include Платформы card');

  console.log('relay & stats ok');
}

run().catch(function (err) {
  console.error(err);
  process.exit(1);
});
