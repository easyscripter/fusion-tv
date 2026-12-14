// Собственный экран плеера для эфира: плашка с телегидом, «О канале/О передаче», гид на весь экран с таймлайном и архивом,
// карусель каналов, избранное. Управление и с пульта, и касаниями (планшет).
// Видео играет штатный плеер Лампы, а его панель скрыта (класс fp-open). ES5, как и остальной плагин.
window.IptvPlayer = (function () {
    var CTRL = 'iptv_player', HIDE_MS = 6000, ZAP_MS = 450, NUM_MS = 1500, CAR_MS = 2500, RETRY_MS = 3000, RETRIES = 2, SEEK = 10, SWIPE_SEEK = 30;
    var GROWS = 8, GSPAN = 3 * 3600, DAYSEC = 86400;
    var st = null, styled = false, registered = false;

    // порядок кнопок на плашке; «Гид» стоит под рукой: при открытии плашки фокус на нём
    var BTNS = [['retry', 'Повторить'], ['pause', 'Пауза'], ['prev', '◀'], ['next', '▶'], ['guide', 'Гид'], ['tracks', 'Аудио'], ['subs', 'Субтитры'], ['size', 'Масштаб'], ['channel', 'О канале'], ['program', 'О передаче'], ['nextp', 'Далее'], ['fav', '♡'], ['live', 'Эфир'], ['close', '✕']];
    var SIZES = [['default', 'По умолчанию'], ['cover', 'Обрезать (на весь экран)'], ['fill', 'Растянуть'], ['s115', 'Увеличить 115%'], ['s130', 'Увеличить 130%'], ['v115', 'Вертикально 115%'], ['v130', 'Вертикально 130%']];

    var CSS = '.fp-open .player-panel,.fp-open .player-info,.fp-open .player-footer,.fp-open .player-video__paused{display:none!important}' +
        '.fp{position:fixed;left:0;top:0;right:0;bottom:0;z-index:52;color:#fff;line-height:1.3;pointer-events:none;-webkit-user-select:none;user-select:none}' +
        '.fp-tap{position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:auto;touch-action:none}' +
        '.fp-osd{position:absolute;top:2em;left:2.5em;padding:.6em 1em;background:rgba(26,27,28,.92);border-radius:.8em;font-size:1.3em;opacity:0;transition:opacity .15s;pointer-events:none}' +
        '.fp-osd--show{opacity:1}.fp-osd b{font-size:1.8em;margin-right:.5em}' +
        '.fp-info{position:absolute;left:2.5em;right:2.5em;bottom:2em;padding:1.2em 1.5em;background:rgba(26,27,28,.94);border-radius:1em;opacity:0;transform:translateY(1em);transition:opacity .2s,transform .2s;pointer-events:none}' +
        '.fp-info--show{opacity:1;transform:none;pointer-events:auto}' +
        '.fp-main{display:flex;align-items:center}' +
        '.fp-logo{width:7em;height:5em;margin-right:1.5em;flex-shrink:0;border-radius:.6em;background:rgba(255,255,255,.06) center/contain no-repeat}' +
        '.fp-body{flex-grow:1;min-width:0}.fp-line{display:flex;align-items:center;opacity:.85;font-size:1.1em}.fp-ch{flex-grow:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.fp-badge{margin-left:.6em;padding:.1em .5em;border-radius:.3em;background:#e53935;font-size:.8em;font-weight:600;white-space:nowrap}.fp-badge--err{background:#6d1d1d}.fp-badge--q{background:rgba(255,255,255,.2)}.fp-badge--wait{background:#8a6d00}.fp-badge--pause{background:#1976d2}' +
        '.fp-left{margin-left:1em;opacity:.8;white-space:nowrap}.fp-clock{margin-left:1em}' +
        '.fp-title{font-size:1.6em;font-weight:600;margin:.2em 0 .4em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}' +
        '.fp-prog{display:flex;align-items:center;opacity:.85}.fp-prog span{min-width:3em}.fp-barw{flex-grow:1;padding:.7em .8em;cursor:pointer}.fp-bar{height:.3em;border-radius:.15em;background:rgba(255,255,255,.18);overflow:hidden}' +
        '.fp-bar i{display:block;height:100%;width:0;background:#fff}.fp-next{margin-top:.2em;opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}' +
        '.fp-btns{margin-top:.6em}.fp-btn{display:inline-block;padding:.5em 1.1em;margin:0 .6em .3em 0;border-radius:.4em;background:rgba(255,255,255,.12);cursor:pointer}.fp-btn.focus{background:#fff;color:#000}.fp--touch .fp-btn{padding:.8em 1.3em}' +
        '.fp-more{display:none;margin-top:1em;padding-top:1em;border-top:1px solid rgba(255,255,255,.12)}.fp-info--more .fp-more{display:block}' +
        '.fp-more h3{margin:0 0 .3em;font-size:1.4em}.fp-more p{margin:.2em 0;line-height:1.45;max-height:8.7em;overflow:hidden}.fp-dim{opacity:.6}' +
        '.fp-car{position:absolute;left:0;right:0;bottom:15em;text-align:center;white-space:nowrap;opacity:0;visibility:hidden;transition:opacity .15s;pointer-events:none}.fp-car--show{opacity:1;visibility:visible}' +
        '.fp-car__card{display:inline-block;vertical-align:bottom;width:9em;margin:0 .4em;padding:.6em .5em;box-sizing:border-box;border-radius:.8em;border:.2em solid transparent;background:rgba(26,27,28,.88);opacity:.7;pointer-events:auto;cursor:pointer}' +
        '.fp-car__card--cur{opacity:1;border-color:#fff}.fp-car__logo{height:3.6em;border-radius:.4em;background:rgba(255,255,255,.06) center/contain no-repeat;line-height:3.6em;font-weight:600}' +
        '.fp-car__name,.fp-car__prog{margin-top:.3em;overflow:hidden;text-overflow:ellipsis}.fp-car__prog{opacity:.6;font-size:.85em}' +
        '.fp-guide{display:none;flex-direction:column;position:absolute;left:0;top:0;right:0;bottom:0;padding:1.5em 2em;background:rgba(12,13,14,.97);pointer-events:auto;box-sizing:border-box;touch-action:none}' +
        '.fp-g-top{position:relative;height:7em;flex-shrink:0;overflow:hidden;padding-right:3em}.fp-g-title{font-size:1.7em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fp-g-meta{margin-top:.2em;opacity:.8}.fp-g-desc{margin-top:.3em;opacity:.6;max-height:2.7em;overflow:hidden}' +
        '.fp-g-close{position:absolute;right:0;top:0;width:2em;height:2em;line-height:2em;text-align:center;font-size:1.5em;cursor:pointer}' +
        '.fp-g-head{display:flex;height:2.2em;flex-shrink:0;align-items:center}.fp-g-ruler{position:relative;flex-grow:1;height:100%}.fp-g-tick{position:absolute;top:.4em;padding-left:.4em;border-left:.1em solid rgba(255,255,255,.25);opacity:.7;white-space:nowrap}' +
        '.fp-g-body{position:relative;flex-grow:1;overflow:hidden}.fp-g-row{display:flex;height:3.2em;margin-bottom:.3em}.fp-g-ch{width:22%;flex-shrink:0;display:flex;align-items:center;box-sizing:border-box;padding:0 .8em;margin-right:.3em;border-radius:.4em;background:rgba(255,255,255,.06);cursor:pointer}' +
        '.fp-g-cat{justify-content:space-between}.fp-g-catname{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fp-g-arrow{padding:0 .5em;opacity:.6}.fp-g-cat--focus{background:#fff!important;color:#000}.fp-g-day{position:absolute;right:0;top:.4em;opacity:.5}' +
        '.fp-g-row--sel .fp-g-ch{background:rgba(255,255,255,.25)}.fp-g-row--cur .fp-g-name{font-weight:600}.fp-g-num{width:2.4em;opacity:.55}.fp-g-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.fp-g-tl{position:relative;flex-grow:1;overflow:hidden}.fp-g-p{position:absolute;top:0;bottom:0;box-sizing:border-box;padding:0 .7em;border-right:.25em solid transparent;background-clip:padding-box;background-color:rgba(255,255,255,.09);border-radius:.4em;display:flex;align-items:center;white-space:nowrap;overflow:hidden;cursor:pointer}' +
        '.fp-g-p--past{color:rgba(255,255,255,.6)}.fp-g-p--noarch{color:rgba(255,255,255,.3);background-color:rgba(255,255,255,.04)}.fp-g-p--now{background-color:rgba(255,255,255,.18)}.fp-g-p--sel{background-color:#fff!important;color:#000!important}' +
        '.fp-g-empty{padding:.9em .8em;opacity:.4}.fp-g-nowbox{position:absolute;top:0;bottom:0;left:22%;right:0;margin-left:.3em;pointer-events:none}.fp-g-now{position:absolute;top:0;bottom:0;width:.12em;background:#e53935;pointer-events:none}';

    function el(cls, html) { var d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html; return d; }
    function div(cls, text) { var d = el(cls); if (text != null) d.textContent = text; return d; }
    function txt(n, s) { n.textContent = s == null ? '' : s; }
    function pick(arr, i) { return i >= 0 && i < arr.length ? arr[i] : null; }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function logoCss(ch) { return ch.logo ? 'url("' + String(ch.logo).replace(/"/g, '%22') + '")' : ''; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
    function video() { return Lampa.PlayerVideo.video ? Lampa.PlayerVideo.video() : null; }

    function cur() { return st.list[st.idx]; }
    function progs() { return st.env.progs(cur()); }
    function at(a, t) { for (var i = 0; i < a.length; i++) if (a[i][0] <= t && t < a[i][1]) return i; return -1; }
    function curI(a) { if (st.arch) { for (var j = 0; j < a.length; j++) if (a[j][0] === st.arch[0]) return j; return -1; } return at(a, st.env.now()); }
    function canArchive(ch, p) { var t = st.env.now(), d = st.env.archiveDays(ch); return d > 0 && p[1] <= t && p[0] >= t - d * DAYSEC; }
    function leftText(sec) { if (sec <= 0) return ''; var m = Math.ceil(sec / 60); return 'ещё ' + (m >= 60 ? Math.floor(m / 60) + ' ч ' + two(m % 60) + ' мин' : m + ' мин'); }
    function qualText(w, h) { return (h >= 2160 ? '4K' : h >= 1080 ? 'FHD' : h >= 720 ? 'HD' : 'SD') + ' ' + w + '×' + h; }

    // ───── плашка ─────
    function visible(k) {
        if (k === 'retry') return st.error;
        if (k === 'live') return !!st.arch;
        if (k === 'close') return st.touch;
        if (k === 'nextp') { var a = progs(); return !!pick(a, curI(a) + 1); }
        return true;
    }
    function focusBtn(k) {
        st.focus = k;
        BTNS.forEach(function (b) { st.btnEls[b[0]].className = 'fp-btn' + (b[0] === k ? ' focus' : ''); });
    }
    function moveFocus(d) {
        var ks = BTNS.map(function (b) { return b[0]; }).filter(visible), i = ks.indexOf(st.focus);
        focusBtn(ks[Math.max(0, Math.min(ks.length - 1, (i < 0 ? 0 : i) + d))]);
    }

    function renderInfo() {
        var ch = cur(), a = progs(), i = curI(a), p = st.arch || pick(a, i), nx = pick(a, i + 1), t = st.env.now(), v = video(), sec = 0;
        st.logo.style.backgroundImage = logoCss(ch);
        txt(st.chName, (st.idx + 1) + '  ' + ch.name);
        txt(st.clock, st.env.hm(t));
        txt(st.title, p ? p[2] : 'Нет данных о передаче');
        txt(st.t0, p ? st.env.hm(p[0]) : '');
        txt(st.t1, p ? st.env.hm(p[1]) : '');
        var elapsed = st.arch ? (v && v.currentTime) || 0 : p ? t - p[0] : 0;
        st.val.style.width = p && p[1] > p[0] ? Math.max(0, Math.min(100, elapsed / (p[1] - p[0]) * 100)) + '%' : '0';
        if (p) sec = p[1] - p[0] - elapsed;
        txt(st.left, leftText(sec));
        txt(st.next, nx ? 'Далее: ' + st.env.hm(nx[0]) + '  ' + nx[2] : '');
        // метки: ошибка / переподключение / пауза / архив
        var b = st.error ? ['fp-badge fp-badge--err', 'Ошибка потока'] : st.wait ? ['fp-badge fp-badge--wait', 'Переподключение…'] : st.paused ? ['fp-badge fp-badge--pause', st.arch ? 'Пауза · Архив' : 'Пауза'] : st.arch ? ['fp-badge', 'Архив'] : null;
        st.badge.style.display = b ? '' : 'none';
        if (b) { st.badge.className = b[0]; txt(st.badge, b[1]); }
        st.qual.style.display = st.q ? '' : 'none';
        txt(st.qual, st.q);
        BTNS.forEach(function (x) { st.btnEls[x[0]].style.display = visible(x[0]) ? '' : 'none'; });
        txt(st.btnEls.pause, st.paused ? 'Плей' : 'Пауза');
        txt(st.btnEls.fav, st.env.isFav(ch) ? '♥' : '♡');
        if (!visible(st.focus)) focusBtn('guide');
        if (st.more) renderMore();
    }

    function renderMore() {
        var ch = cur(), a = progs(), i = curI(a), p = st.arch || pick(a, i), nx = pick(a, i + 1), h;
        if (st.more === 'program' || st.more === 'nextp') {
            var q = st.more === 'nextp' ? nx : p;
            h = q ? '<h3>' + esc(q[2]) + '</h3><p class="fp-dim">' + esc(st.env.dayLabel(q[0]) + ', ' + st.env.hm(q[0]) + '–' + st.env.hm(q[1])) + '</p><p>' + esc(q[3] || 'Описание отсутствует') + '</p>'
                : '<h3>Нет данных о передаче</h3><p class="fp-dim">Для этого канала нет телегида. Проверьте ссылку EPG в настройках.</p>';
        } else {
            var days = st.env.archiveDays(ch);
            h = '<h3>' + esc(ch.name) + '</h3><p class="fp-dim">Номер ' + (st.idx + 1) + ' из ' + st.list.length + ' · ' + esc(ch.group || 'без группы') + (st.q ? ' · ' + esc(st.q) : '') + '</p>' +
                '<p>Архив: ' + (days ? days + ' дн.' : 'нет') + '</p>' +
                (p ? '<p>Сейчас: ' + esc(st.env.hm(p[0]) + ' ' + p[2]) + '</p>' : '') + (nx ? '<p>Далее: ' + esc(st.env.hm(nx[0]) + ' ' + nx[2]) + '</p>' : '');
        }
        st.moreBox.innerHTML = h;
    }

    function osd(num, name) {
        st.osd.innerHTML = '<b></b><span></span>';
        txt(st.osd.firstChild, num);
        txt(st.osd.lastChild, name);
        st.osd.className = 'fp-osd fp-osd--show';
        clearTimeout(st.osdTimer);
        st.osdTimer = setTimeout(function () { st.osd.className = 'fp-osd'; }, 1500);
    }

    // карусель соседних каналов при переключении
    function showCarousel(center) {
        var box = st.car; box.innerHTML = '';
        for (var d = -2; d <= 2; d++) {
            var i = center + d, ch = st.list[i]; if (!ch) continue;
            var a = st.env.progs(ch), p = pick(a, at(a, st.env.now())), card = div('fp-car__card' + (d === 0 ? ' fp-car__card--cur' : '')), lg = div('fp-car__logo', ch.logo ? '' : ch.name.slice(0, 3));
            lg.style.backgroundImage = logoCss(ch);
            card.appendChild(lg); card.appendChild(div('fp-car__name', (i + 1) + ' ' + ch.name)); card.appendChild(div('fp-car__prog', p ? p[2] : ''));
            card.onclick = (function (n) { return function () { go(n); }; })(i);
            box.appendChild(card);
        }
        box.className = 'fp-car fp-car--show';
        clearTimeout(st.carTimer);
        st.carTimer = setTimeout(hideCarousel, CAR_MS);
    }
    function hideCarousel() { if (st) { clearTimeout(st.carTimer); st.car.className = 'fp-car'; } }

    // ───── телегид на весь экран: таймлайн, прошедшие передачи играются из архива ─────
    function status(ch, p) {
        var t = st.env.now();
        return p[0] <= t && t < p[1] ? 'В эфире' : p[1] <= t ? (canArchive(ch, p) ? 'Архив: OK — смотреть' : 'Архива нет') : 'Ещё не началась';
    }
    function pct(g, t) { return (t - g.ws) / GSPAN * 100; }

    function renderGuide() {
        var g = st.guide, box = st.guideBox, now = st.env.now(), n = g.list.length, we = g.ws + GSPAN, rows = g.zone === 'rows';
        var top = Math.max(0, Math.min(g.sel - (GROWS >> 1), n - GROWS));
        var sch = g.list[g.sel], sa = sch ? st.env.progs(sch) : [], sp = pick(sa, at(sa, g.t));
        box.innerHTML = '';
        var info = div('fp-g-top');
        if (st.touch) { var x = div('fp-g-close', '✕'); x.onclick = closeGuide; info.appendChild(x); }
        if (!sch) { info.appendChild(div('fp-g-title', 'В категории нет каналов')); box.appendChild(info); return; }
        info.appendChild(div('fp-g-title', sp ? sp[2] : sch.name));
        info.appendChild(div('fp-g-meta', sp ? sch.name + ' · ' + st.env.dayLabel(sp[0]) + ', ' + st.env.hm(sp[0]) + '–' + st.env.hm(sp[1]) + ' · ' + status(sch, sp) : sch.name + ' · нет данных телегида'));
        info.appendChild(div('fp-g-desc', sp ? sp[3] || '' : ''));
        box.appendChild(info);
        // шапка: категория и линейка времени
        var head = div('fp-g-head'), ruler = div('fp-g-ruler'), cat = div('fp-g-ch fp-g-cat' + (rows ? '' : ' fp-g-cat--focus'));
        var l = div('fp-g-arrow', '◀'), r = div('fp-g-arrow', '▶');
        l.onclick = function () { guideCat(-1); }; r.onclick = function () { guideCat(1); };
        cat.appendChild(l); cat.appendChild(div('fp-g-catname', g.groups[g.cat] ? g.groups[g.cat].name : 'Текущий список')); cat.appendChild(r);
        head.appendChild(cat); head.appendChild(ruler); ruler.appendChild(div('fp-g-day', st.env.dayLabel(g.ws)));
        for (var s = Math.ceil(g.ws / 1800) * 1800; s < we; s += 1800) { var tk = div('fp-g-tick', st.env.hm(s)); tk.style.left = pct(g, s) + '%'; ruler.appendChild(tk); }
        box.appendChild(head);
        // строки каналов
        var body = div('fp-g-body');
        for (var k = top; k < Math.min(n, top + GROWS); k++) {
            var ch = g.list[k], a = st.env.progs(ch), gi = at(a, g.t);
            var row = div('fp-g-row' + (rows && k === g.sel ? ' fp-g-row--sel' : '') + (ch === cur() ? ' fp-g-row--cur' : '')), tl = div('fp-g-tl'), name = div('fp-g-ch');
            name.appendChild(div('fp-g-num', k + 1)); name.appendChild(div('fp-g-name', ch.name));
            name.onclick = (function (kk) { return function () { guideTapChannel(kk); }; })(k);
            row.appendChild(name);
            for (var j = 0; j < a.length; j++) {
                var p = a[j]; if (p[1] <= g.ws || p[0] >= we) continue;
                var lf = Math.max(0, pct(g, p[0])), w = Math.min(100, pct(g, p[1])) - lf;
                if (w < 0.8) continue;
                var b = div('fp-g-p' + (p[1] <= now ? ' fp-g-p--past' : p[0] <= now ? ' fp-g-p--now' : '') + (p[1] <= now && !canArchive(ch, p) ? ' fp-g-p--noarch' : '') + (rows && k === g.sel && j === gi ? ' fp-g-p--sel' : ''), p[2]);
                b.style.left = lf + '%'; b.style.width = w + '%';
                b.onclick = (function (kk, jj) { return function () { guideTapProgram(kk, jj); }; })(k, j);
                tl.appendChild(b);
            }
            if (!a.length) tl.appendChild(div('fp-g-empty', 'Нет данных телегида'));
            row.appendChild(tl); body.appendChild(row);
        }
        if (now >= g.ws && now < we) { var nb = div('fp-g-nowbox'), nl = div('fp-g-now'); nl.style.left = pct(g, now) + '%'; nb.appendChild(nl); body.appendChild(nb); }
        box.appendChild(body);
    }
    function openGuide() {
        showInfo(false); hideCarousel();
        var t = st.env.now(), groups = st.env.groups ? st.env.groups() : [], cat = -1;
        groups.forEach(function (x, i) { if (cat < 0 && x.list.length === st.list.length && x.list[0] === st.list[0]) cat = i; });
        st.guide = { sel: st.idx, t: t, ws: Math.floor((t - GSPAN / 4) / 1800) * 1800, tick: 0, list: st.list, groups: groups, cat: cat, zone: 'rows' };
        st.guideBox.style.display = 'flex';
        renderGuide();
    }
    function closeGuide() { st.guide = null; st.guideBox.style.display = 'none'; }
    function toggleGuide() { if (st.guide) closeGuide(); else openGuide(); }
    function guideMove(d) {
        var g = st.guide;
        if (g.zone === 'cat') { if (d > 0) g.zone = 'rows'; }
        else if (d < 0 && g.sel === 0 && g.groups.length) g.zone = 'cat';
        else g.sel = Math.max(0, Math.min(g.list.length - 1, g.sel + d));
        renderGuide();
    }
    function guideScroll(d) { var g = st.guide; g.zone = 'rows'; g.sel = Math.max(0, Math.min(g.list.length - 1, g.sel + d)); renderGuide(); }
    function guideCat(dir) {
        var g = st.guide, n = g.groups.length; if (!n) return;
        g.cat = g.cat < 0 ? (dir > 0 ? 0 : n - 1) : (g.cat + dir + n) % n;
        g.list = g.groups[g.cat].list;
        var i = g.list.indexOf(cur()); g.sel = i < 0 ? 0 : i;
        renderGuide();
    }
    function guideFollow(g) { if (g.t < g.ws || g.t >= g.ws + GSPAN) g.ws = Math.floor((g.t - GSPAN / 4) / 1800) * 1800; }
    // соседняя передача выбранного канала; без данных курсор времени сдвигается на полчаса
    function guideStep(dir) {
        var g = st.guide; if (g.zone === 'cat') return guideCat(dir);
        var a = st.env.progs(g.list[g.sel]), i = at(a, g.t), j;
        if (i >= 0) j = i + dir;
        else if (dir > 0) { for (j = 0; j < a.length && a[j][0] <= g.t; j++); }
        else { for (j = a.length - 1; j >= 0 && a[j][1] > g.t; j--); }
        if (a.length && a[j]) g.t = a[j][0]; else if (!a.length) g.t += dir * 1800; else return;
        guideFollow(g); renderGuide();
    }
    // окно времени двигается жестом: dir > 0 — к более раннему
    function guideShift(dir) {
        var g = st.guide; g.ws += (dir > 0 ? -1 : 1) * 3600;
        if (g.t < g.ws) g.t = g.ws; else if (g.t >= g.ws + GSPAN) g.t = g.ws + GSPAN - 1;
        renderGuide();
    }
    function guideTapProgram(k, j) {
        var g = st.guide, a = st.env.progs(g.list[k]), p = a[j];
        if (g.sel === k && at(a, g.t) === j) return guideEnter();
        g.zone = 'rows'; g.sel = k; g.t = Math.max(p[0], g.ws);
        renderGuide();
    }
    function guideTapChannel(k) { var g = st.guide; g.zone = 'rows'; g.sel = k; g.t = st.env.now(); guideEnter(); }
    function guideEnter() {
        var g = st.guide; if (g.zone === 'cat') { g.zone = 'rows'; return renderGuide(); }
        var ch = g.list[g.sel], a = st.env.progs(ch), p = pick(a, at(a, g.t)), t = st.env.now();
        if (p && p[1] <= t && !canArchive(ch, p)) return Lampa.Noty.show('Для этой передачи нет архива');
        if (p && p[0] > t) return Lampa.Noty.show('Передача ещё не началась');
        closeGuide();
        st.list = g.list; st.idx = g.sel; st.arch = p && p[1] <= t ? p : null;
        start(); showInfo(true);
    }

    // ───── показ плашки ─────
    function showInfo(on) {
        clearTimeout(st.hideTimer);
        st.shown = on;
        if (on) hideCarousel();
        st.info.className = 'fp-info' + (on ? ' fp-info--show' : '') + (on && st.more ? ' fp-info--more' : '');
        if (on) { renderInfo(); focusBtn(st.focus); if (!st.more) st.hideTimer = setTimeout(function () { showInfo(false); }, HIDE_MS); }
    }
    function toggleMore(kind) {
        st.more = st.more === kind ? null : kind;
        showInfo(true);
    }

    // ───── воспроизведение и переключение ─────
    function plog(msg) { if (st && st.env && st.env.log) st.env.log('player', msg); }
    // auto — повтор после ошибки: счётчик попыток не сбрасывается
    function start(auto) {
        var ch = cur(), ar = st.arch, url = ar ? st.env.catchupUrl(ch, ar[0], ar[1]) : ch.url;
        var item = { url: url, title: ar ? ch.name + ' — ' + ar[2] : ch.name, thumbnail: ch.logo, iptv: true, tv: true };
        if (ar) item.need_check_live_stream = true;
        var mode = ar ? 'archive(' + (ch.catchup ? ch.catchup.type + ',' + ch.catchup.days + 'd' : 'none') + ' ' + ar[0] + '-' + ar[1] + ')' : 'live';
        plog((auto ? 'retry#' + st.retry + ' ' : '') + mode + ' [' + (ch.id || '-') + '] ' + ch.name + ' -> ' + url);
        clearTimeout(st.retryTimer); st.retryTimer = null;
        if (!auto) { st.retry = 0; st.wait = false; }
        st.error = false; st.paused = false; st.tracks = []; st.subs = []; st.q = ''; st.lastWarn = '';
        if (st.env.onPlay) st.env.onPlay(ch);
        if (st.started && Lampa.Player.opened()) { Lampa.PlayerVideo.destroy(); Lampa.PlayerVideo.url(url); }
        else {
            if (Lampa.Player.runas) Lampa.Player.runas(Lampa.Storage.field('player_iptv'));
            Lampa.Player.play(item);
            if (Lampa.Player.runas) Lampa.Player.runas(Lampa.Storage.field('player_iptv'));
            st.started = true;
            Lampa.Controller.toggle(CTRL);
        }
    }
    function go(idx) {
        if (idx < 0 || idx >= st.list.length) return;
        st.idx = idx; st.arch = null; st.paused = false;
        osd(idx + 1, cur().name);
        if (st.guide) return;
        showCarousel(idx);
        if (st.shown) renderInfo();
        clearTimeout(st.zapTimer);
        st.zapTimer = setTimeout(function () { start(); showInfo(true); }, ZAP_MS);
    }
    function digit(n) {
        st.num = (st.num || '') + n;
        var i = +st.num - 1, ch = st.list[i];
        osd(st.num, ch ? ch.name : 'Нет такого канала');
        if (ch) showCarousel(i);
        clearTimeout(st.numTimer);
        st.numTimer = setTimeout(function () { st.num = ''; if (ch) go(i); }, NUM_MS);
    }
    function seek(d) {
        var v = video(); if (!v || !st.arch) return;
        Lampa.PlayerVideo.to(Math.max(0, (v.currentTime || 0) + d));
        osd(d > 0 ? '+' + d : '−' + (-d), 'сек');
    }
    var pauseEv = false;
    function onPause() { pauseEv = true; if (st) { st.paused = true; if (st.shown) renderInfo(); } }
    function onPlay() { pauseEv = true; if (st) { st.paused = false; if (st.shown) renderInfo(); } }
    function togglePause(want) {
        if (!st) return;
        var pv = Lampa.PlayerVideo, v = video(), curPaused = st.paused || !!(v && v.paused);
        if (want === false && !curPaused) return;
        pauseEv = false;
        if (want === false && pv && typeof pv.play === 'function') {
            pv.play();
            if (!pauseEv) st.paused = false;
        } else if (pv && typeof pv.playpause === 'function') {
            pv.playpause();
            if (!pauseEv) st.paused = (v && typeof v.paused === 'boolean' && v.paused !== curPaused) ? v.paused : !curPaused;
        } else if (v) {
            if (curPaused) {
                if (typeof v.play !== 'function') return;
                v.play();
                if (!pauseEv) st.paused = (typeof v.paused === 'boolean') ? v.paused : false;
            } else {
                if (typeof v.pause !== 'function') return;
                v.pause();
                if (!pauseEv) st.paused = (typeof v.paused === 'boolean') ? v.paused : true;
            }
        } else return;
        osd(st.paused ? '❚❚' : '▶', st.paused ? 'Пауза' : 'Плей');
        if (st.shown) renderInfo();
    }
    function toggleFav() {
        var ch = cur(); st.env.toggleFav(ch);
        Lampa.Noty.show(st.env.isFav(ch) ? 'Канал добавлен в избранное' : 'Канал убран из избранного');
        showInfo(true);
    }

    // ───── аудиодорожки, субтитры и масштаб экрана прямо из плашки FusionTV ─────
    function onTracks(e) { if (st) st.tracks = (e && e.tracks) ? e.tracks : (Array.isArray(e) ? e : []); }
    function onSubs(e) { if (st) st.subs = (e && e.subs) ? e.subs : (Array.isArray(e) ? e : []); }
    function triggerPanelBtn(sel) {
        var btn = null;
        if (Lampa.PlayerPanel && typeof Lampa.PlayerPanel.render === 'function') {
            var r = Lampa.PlayerPanel.render();
            if (r && typeof r.find === 'function') btn = r.find(sel);
        }
        if ((!btn || !btn.length) && typeof window.$ === 'function') btn = window.$(sel);
        if (btn && btn.length && !(typeof btn.hasClass === 'function' && btn.hasClass('hide'))) {
            showInfo(false);
            btn.trigger('hover:enter');
            return true;
        }
        return false;
    }
    function trackName(t, i, def) {
        return (t && ((t.extra && (t.extra.name || t.extra.title)) || t.name || t.label || t.language)) || (def + ' ' + (i + 1));
    }
    function openTracks() {
        if (!st) return;
        if (triggerPanelBtn('.player-panel__tracks')) return;
        var v = video(), list = st.tracks && st.tracks.length ? st.tracks : (v && v.audioTracks && v.audioTracks.length ? Array.prototype.slice.call(v.audioTracks) : []);
        if (!list.length) return Lampa.Noty.show('Нет доступных аудиодорожек');
        var items = list.map(function (t, i) {
            return { title: esc(trackName(t, i, 'Дорожка')), selected: !!(t.selected || t.enabled), index: i };
        });
        showInfo(false);
        Lampa.Select.show({
            title: 'Аудиодорожка',
            items: items,
            onSelect: function (a) {
                list.forEach(function (t, i) {
                    var on = i === a.index;
                    if ('selected' in t) t.selected = on;
                    if ('enabled' in t && typeof t.enabled === 'boolean') t.enabled = on;
                });
                if (st) { Lampa.Controller.toggle(CTRL); osd('♪', trackName(list[a.index], a.index, 'Дорожка')); }
            },
            onBack: function () { if (st) Lampa.Controller.toggle(CTRL); }
        });
    }
    function openSubs() {
        if (!st) return;
        if (triggerPanelBtn('.player-panel__subs')) return;
        var v = video(), list = st.subs && st.subs.length ? st.subs : (v && v.textTracks && v.textTracks.length ? Array.prototype.slice.call(v.textTracks) : []);
        if (!list.length) return Lampa.Noty.show('Нет доступных субтитров');
        var anyOn = list.some(function (t) { return !!(t.selected || t.mode === 'showing'); });
        var items = [{ title: 'Выключить', selected: !anyOn, index: -1 }].concat(list.map(function (t, i) {
            return { title: esc(trackName(t, i, 'Субтитры')), selected: !!(t.selected || t.mode === 'showing'), index: i };
        }));
        showInfo(false);
        Lampa.Select.show({
            title: 'Субтитры',
            items: items,
            onSelect: function (a) {
                list.forEach(function (t, i) {
                    var on = i === a.index;
                    if ('selected' in t) t.selected = on;
                    if ('mode' in t) t.mode = on ? 'showing' : 'disabled';
                });
                if (st) { Lampa.Controller.toggle(CTRL); osd('CC', a.index < 0 ? 'Выкл' : trackName(list[a.index], a.index, 'Субтитры')); }
            },
            onBack: function () { if (st) Lampa.Controller.toggle(CTRL); }
        });
    }
    function openSize() {
        if (!st) return;
        if (triggerPanelBtn('.player-panel__size')) return;
        var curSize = (Lampa.Storage && typeof Lampa.Storage.field === 'function' && Lampa.Storage.field('player_size')) || st.size || 'default';
        st.size = curSize;
        var items = SIZES.map(function (x) { return { title: x[1], val: x[0], selected: curSize === x[0] }; });
        showInfo(false);
        Lampa.Select.show({
            title: 'Масштаб экрана',
            items: items,
            onSelect: function (a) {
                if (!st) return;
                st.size = a.val;
                if (Lampa.PlayerVideo && typeof Lampa.PlayerVideo.size === 'function') Lampa.PlayerVideo.size(a.val);
                else {
                    var v = video();
                    if (v && v.style) {
                        v.style.objectFit = a.val === 'cover' ? 'cover' : a.val === 'fill' ? 'fill' : 'contain';
                        v.style.transform = a.val === 's115' ? 'scale(1.15)' : a.val === 's130' ? 'scale(1.3)' : a.val === 'v115' ? 'scaleY(1.15)' : a.val === 'v130' ? 'scaleY(1.3)' : '';
                    }
                }
                if (Lampa.Storage && typeof Lampa.Storage.set === 'function') Lampa.Storage.set('player_size', a.val);
                Lampa.Controller.toggle(CTRL);
                osd('⤢', a.title);
            },
            onBack: function () { if (st) Lampa.Controller.toggle(CTRL); }
        });
    }

    // ───── управление: пульт ─────
    function activate() {
        if (!st.shown) return showInfo(true);
        var k = st.focus;
        if (k === 'retry') { start(); return showInfo(true); }
        if (k === 'pause') { togglePause(); return showInfo(true); }
        if (k === 'prev') go(st.idx - 1);
        else if (k === 'next') go(st.idx + 1);
        else if (k === 'guide') openGuide();
        else if (k === 'tracks') openTracks();
        else if (k === 'subs') openSubs();
        else if (k === 'size') openSize();
        else if (k === 'fav') toggleFav();
        else if (k === 'live') { st.arch = null; start(); showInfo(true); }
        else if (k === 'close') close();
        else toggleMore(k);
    }
    function back() {
        if (st.guide) return closeGuide();
        if (st.more) { st.more = null; return showInfo(true); }
        if (st.shown) return showInfo(false);
        close();
    }
    function onKey(e) {
        if (!st) return;
        var curCtrl = Lampa.Controller.enabled && Lampa.Controller.enabled().name;
        if (curCtrl && /^(select|modal|input)/i.test(curCtrl)) return;
        var c = e.code, n = c >= 48 && c <= 57 ? c - 48 : c >= 96 && c <= 105 ? c - 96 : -1;
        if (c === 403 || c === 458 || c === 71) { if (e.event) e.event.preventDefault(); return toggleGuide(); }   // красная, «Guide», G
        if (st.guide) { if (c === 33 || c === 427) guideMove(-GROWS); else if (c === 34 || c === 428) guideMove(GROWS); return; }
        if (c === 32 || c === 179 || c === 10252 || c === 19) { if (e.event) e.event.preventDefault(); return togglePause(); }
        if (c === 415) { if (e.event) e.event.preventDefault(); return togglePause(false); }
        if (c === 405) toggleFav();                                       // жёлтая
        else if (c === 457) showInfo(!st.shown);                          // «Info»
        else if (n >= 0) { if (e.event) e.event.preventDefault(); digit(n); }
        else if (c === 33 || c === 427) go(st.idx + 1);
        else if (c === 34 || c === 428) go(st.idx - 1);
    }
    function side(d) {
        if (st.guide) return guideStep(d);
        if (st.shown) { moveFocus(d); return showInfo(true); }
        if (st.arch) return seek(d * SEEK);                               // в архиве без плашки стрелки перематывают
        showInfo(true);
    }
    function register() {
        if (registered) return;
        registered = true;
        Lampa.Controller.add(CTRL, {
            invisible: true,
            toggle: function () { },
            up: function () { st.guide ? guideMove(-1) : go(st.idx + 1); },       // вверх, как CH+, и свайп вверх — следующий канал
            down: function () { st.guide ? guideMove(1) : go(st.idx - 1); },
            left: function () { side(-1); },
            right: function () { side(1); },
            enter: function () { st.guide ? guideEnter() : activate(); },
            back: back
        });
    }

    // ───── управление: касания (планшет) ─────
    // fn(kind, delta): 'tap' | 'up' | 'down' | 'left' | 'right'
    function swipe(node, fn) {
        var x = 0, y = 0;
        node.addEventListener('touchstart', function (e) { var t = e.changedTouches[0]; x = t.clientX; y = t.clientY; });
        node.addEventListener('touchend', function (e) {
            var t = e.changedTouches[0], dx = t.clientX - x, dy = t.clientY - y, ax = Math.abs(dx), ay = Math.abs(dy);
            if (ax < 40 && ay < 40) return fn('tap', 0, e);
            if (ay >= ax) fn(dy < 0 ? 'up' : 'down', ay, e); else fn(dx < 0 ? 'left' : 'right', ax, e);
        });
    }
    function bindTouch() {
        // по видео: касание — плашка, вверх/вниз — канал, вправо/влево — перемотка архива
        swipe(st.tap, function (kind, d, e) {
            if (kind === 'tap') { e.preventDefault(); showInfo(!st.shown); }
            else if (kind === 'up') go(st.idx + 1);
            else if (kind === 'down') go(st.idx - 1);
            else if (st.arch) seek((kind === 'right' ? 1 : -1) * SWIPE_SEEK);
        });
        st.tap.addEventListener('click', function () { showInfo(!st.shown); });   // мышь
        // по гиду: вверх/вниз — каналы, вправо/влево — время
        swipe(st.guideBox, function (kind, d) {
            if (!st.guide) return;
            if (kind === 'up' || kind === 'down') guideScroll((kind === 'up' ? 1 : -1) * Math.max(1, Math.round(d / 50)));
            else if (kind !== 'tap') guideShift(kind === 'right' ? 1 : -1);
        });
        st.guideBox.addEventListener('wheel', function (e) { if (st.guide) { e.preventDefault(); guideScroll(e.deltaY > 0 ? 1 : -1); } });
    }

    // ───── события видео ─────
    function onError(e) {
        if (!st) return;
        var detail = e ? (e.message || e.error || e.type || (e.code != null ? 'code ' + e.code : '')) : '';
        if (e && e.fatal === false) {
            if (detail !== st.lastWarn) { st.lastWarn = detail; plog('warn(non-fatal) ' + detail); }
            return;
        } // нефатальные сбои hls Лампа переживает сама
        if (st.retryTimer) return;
        plog('error retry=' + st.retry + '/' + RETRIES + (detail ? ' ' + detail : ''));
        if (st.retry < RETRIES) {
            st.retry++; st.wait = true;
            st.retryTimer = setTimeout(function () { if (st) start(true); }, RETRY_MS);
        } else { st.wait = false; st.error = true; st.focus = 'retry'; }
        showInfo(true);
    }
    function onLoaded() { if (st) { st.wait = false; st.retry = 0; } }
    function onSize(e) {
        if (st && e && e.width) {
            var q = qualText(e.width, e.height);
            if (st.q !== q) plog('video ' + q);
            st.q = q; onLoaded(); if (st.shown) renderInfo();
        }
    }
    // архивная передача закончилась: идём к следующей из архива, а если она уже в эфире — в эфир
    function onEnded() {
        if (!st || !st.arch) return;
        var a = progs(), nx = pick(a, curI(a) + 1), t = st.env.now();
        if (!nx || nx[0] > t) return;
        st.arch = nx[1] <= t ? (canArchive(cur(), nx) ? nx : null) : null;
        plog('ended -> ' + (st.arch ? 'next archive' : 'live'));
        start(); showInfo(true);
    }

    // ───── жизненный цикл ─────
    function close() {
        if (!st) return;
        var s = st; st = null;
        [s.hideTimer, s.zapTimer, s.numTimer, s.osdTimer, s.carTimer, s.retryTimer].forEach(clearTimeout);
        clearInterval(s.tick);
        Lampa.Keypad.listener.remove('keydown', onKey);
        Lampa.Player.listener.remove('destroy', onDestroy);
        Lampa.Player.listener.remove('external', onExternal);
        Lampa.Controller.listener.remove('toggle', onToggle);
        Lampa.PlayerVideo.listener.remove('error', onError);
        Lampa.PlayerVideo.listener.remove('videosize', onSize);
        Lampa.PlayerVideo.listener.remove('loadeddata', onLoaded);
        Lampa.PlayerVideo.listener.remove('ended', onEnded);
        Lampa.PlayerVideo.listener.remove('pause', onPause);
        Lampa.PlayerVideo.listener.remove('play', onPlay);
        Lampa.PlayerVideo.listener.remove('tracks', onTracks);
        Lampa.PlayerVideo.listener.remove('subs', onSubs);
        document.body.classList.remove('fp-open');
        if (s.root.parentNode) s.root.parentNode.removeChild(s.root);
        if (Lampa.Player.opened()) Lampa.Player.close();
        if (Lampa.Player.runas) Lampa.Player.runas('');
        Lampa.Controller.toggle(s.prev);
    }
    function onExternal() { if (st) close(); }                       // воспроизведение ушло во внешний плеер: наш экран не нужен
    function onDestroy() { if (st && st.started) close(); }          // штатный плеер закрыт (например, внешней кнопкой)
    function onToggle(e) {                                           // Лампа сама переключает контроллер на 'player': возвращаем наш
        if (st && st.started && e.name !== CTRL && /^player/.test(e.name)) setTimeout(function () { if (st) Lampa.Controller.toggle(CTRL); }, 0);
    }
    function isTouch() {
        if (Lampa.Platform && Lampa.Platform.tv && Lampa.Platform.tv()) return false;
        return 'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    }

    // env: { progs(ch), now(), hm(t), dayLabel(t), archiveDays(ch), catchupUrl(ch, s, e), groups(), isFav(ch), toggleFav(ch), onPlay(ch) }
    function open(ch, list, env, arch) {
        if (st) close();
        if (!styled) { var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
        list = list && list.indexOf(ch) >= 0 ? list : [ch];
        var touch = isTouch(), root = el('fp' + (touch ? ' fp--touch' : '')), info = el('fp-info'), main = el('fp-main'), body = el('fp-body'), line = el('fp-line');
        st = {
            env: env, list: list, idx: list.indexOf(ch), root: root, info: info, touch: touch, shown: false, more: null, focus: 'guide', started: false, error: false, wait: false, paused: false, tracks: [], subs: [], size: (Lampa.Storage && Lampa.Storage.field && Lampa.Storage.field('player_size')) || 'default', retry: 0, q: '',
            prev: Lampa.Controller.enabled().name, tap: el('fp-tap'), osd: el('fp-osd'), car: el('fp-car'), logo: el('fp-logo'), chName: el('fp-ch'), badge: el('fp-badge'), qual: el('fp-badge fp-badge--q'),
            left: el('fp-left'), clock: el('fp-clock'), title: el('fp-title'), t0: document.createElement('span'), t1: document.createElement('span'), val: document.createElement('i'),
            next: el('fp-next'), moreBox: el('fp-more'), guideBox: el('fp-guide'), guide: null, arch: arch || null, btnEls: {}
        };
        var bar = el('fp-bar'), barw = el('fp-barw'), prog = el('fp-prog'), btns = el('fp-btns');
        bar.appendChild(st.val); barw.appendChild(bar);
        barw.onclick = function (e) {                                   // касание полосы перематывает архивную передачу
            var p = st.arch, v = video(); if (!p || !v) return;
            var r = barw.getBoundingClientRect();
            Lampa.PlayerVideo.to(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (p[1] - p[0]));
        };
        prog.appendChild(st.t0); prog.appendChild(barw); prog.appendChild(st.t1);
        line.appendChild(st.chName); line.appendChild(st.badge); line.appendChild(st.qual); line.appendChild(st.left); line.appendChild(st.clock);
        st.title.onclick = function () { toggleMore('program'); };
        st.next.onclick = function () { toggleMore('nextp'); };
        body.appendChild(line); body.appendChild(st.title); body.appendChild(prog); body.appendChild(st.next);
        BTNS.forEach(function (b) {
            var n = el('fp-btn selector', b[1]); n.onclick = function () { focusBtn(b[0]); activate(); };
            st.btnEls[b[0]] = n; btns.appendChild(n);
        });
        body.appendChild(btns);
        main.appendChild(st.logo); main.appendChild(body);
        info.appendChild(main); info.appendChild(st.moreBox);
        [st.tap, st.osd, st.car, info, st.guideBox].forEach(function (n) { root.appendChild(n); });
        document.body.appendChild(root);
        document.body.classList.add('fp-open');
        register(); bindTouch();
        Lampa.Keypad.listener.follow('keydown', onKey);
        Lampa.Player.listener.follow('destroy', onDestroy);
        Lampa.Player.listener.follow('external', onExternal);
        Lampa.Controller.listener.follow('toggle', onToggle);
        Lampa.PlayerVideo.listener.follow('error', onError);
        Lampa.PlayerVideo.listener.follow('videosize', onSize);
        Lampa.PlayerVideo.listener.follow('loadeddata', onLoaded);
        Lampa.PlayerVideo.listener.follow('ended', onEnded);
        Lampa.PlayerVideo.listener.follow('pause', onPause);
        Lampa.PlayerVideo.listener.follow('play', onPlay);
        Lampa.PlayerVideo.listener.follow('tracks', onTracks);
        Lampa.PlayerVideo.listener.follow('subs', onSubs);
        st.tick = setInterval(function () { if (!st) return; if (st.guide) { if (++st.guide.tick % 30 === 0) renderGuide(); } else if (st.shown) renderInfo(); }, 1000);
        start();
        showInfo(true);
    }

    return { open: open, close: close };
})();
