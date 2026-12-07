// node --expose-gc test-mem.js (запускается из test.js): сохранённые строки не держат в памяти сетевые куски XMLTV.
// Отдельный процесс: флаг сборщика действует со старта, и куча не замусорена другими тестами.
const assert = require('assert');
const C = require('./core.js');

const wrap = ch => '<programme channel="' + ch + '" start="20261201000000" stop="20261201010000"><title>Длинное название передачи</title><desc>' + 'Описание. '.repeat(100) + '</desc></programme>';
const chunk = new TextEncoder().encode(wrap('a') + wrap('other').repeat(200));

(async () => {
    let left = 100;
    const body = new ReadableStream({ pull(c) { if (left--) c.enqueue(chunk.slice()); else c.close(); } });
    const kept = [];
    gc();
    const before = process.memoryUsage().heapUsed;
    await C.loadEpg('http://x/e.xml', { fetch: async () => ({ ok: true, body }), channel: id => id === 'a', accept: () => true, onBatch: x => kept.push(...x) });
    gc();
    const retained = (process.memoryUsage().heapUsed - before) / 1048576;
    assert.strictEqual(kept.length, 100);
    // с утечкой здесь десятки мегабайт, без неё доли мегабайта: порог посередине с большим запасом
    assert.ok(retained < 10, 'EPG держит в памяти ' + retained.toFixed(1) + ' МБ');
})().catch(e => { console.error(e); process.exit(1); });
