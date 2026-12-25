// Собственный экран плеера для эфира: плашка с телегидом, «О канале/О передаче», гид на весь экран с таймлайном и архивом,
// карусель каналов, избранное. Управление и с пульта, и касаниями (планшет).
// Видео играет штатный плеер Лампы, а его панель скрыта (класс fp-open). ES5, как и остальной плагин.
window.IptvPlayer = (function () {
    var CTRL = 'iptv_player', HIDE_MS = 6000, ZAP_MS = 450, NUM_MS = 1500, CAR_MS = 2500, RETRY_MS = 3000, RETRIES = 2, SEEK = 10, SWIPE_SEEK = 30;
    var GROWS = 8, GSPAN = 3 * 3600, DAYSEC = 86400;
    var st = null, styled = false, registered = false;

    // порядок кнопок на плашке: только основные действия; остальное — в меню «⋯ Ещё»
    // «Гид» стоит под рукой: при открытии плашки фокус на нём
    var BTNS = [['retry', 'Повторить'], ['pause', 'Пауза'], ['prev', '◀'], ['next', '▶'], ['guide', 'Гид'], ['restart', '↺ С начала'], ['live', 'Эфир'], ['fav', '♡'], ['menu', '⋯ Ещё'], ['close', '✕']];
    var SIZES = [['default', 'По умолчанию'], ['cover', 'Обрезать (на весь экран)'], ['fill', 'Растянуть'], ['s115', 'Увеличить 115%'], ['s130', 'Увеличить 130%'], ['v115', 'Вертикально 115%'], ['v130', 'Вертикально 130%']];
    var MV_TIP_KEY = 'iptv_lite_mv_tip';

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
        '.fp-btns{margin-top:.6em;display:flex;align-items:center;flex-wrap:wrap;gap:.45em}.fp-btn{display:inline-flex;align-items:center;justify-content:center;padding:.5em 1.05em;margin:0;border-radius:.45em;background:rgba(255,255,255,.12);cursor:pointer;white-space:nowrap}.fp-btn.focus{background:#fff;color:#000}.fp--touch .fp-btn{padding:.75em 1.2em}' +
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
        '.fp-g-empty{padding:.9em .8em;opacity:.4}.fp-g-nowbox{position:absolute;top:0;bottom:0;left:22%;right:0;margin-left:.3em;pointer-events:none}.fp-g-now{position:absolute;top:0;bottom:0;width:.12em;background:#e53935;pointer-events:none}' +
        '.fp--ny .fp-info{border:1px solid rgba(251,191,36,.35);box-shadow:0 0 18px rgba(251,191,36,.12)}' +
        '.fp--ny .fp-bar i{background:linear-gradient(90deg,#ef4444,#fbbf24,#22c55e)}' +
        '.fp-mv{position:absolute;left:0;top:0;right:0;bottom:0;background:#050608;pointer-events:auto;z-index:2;overflow:hidden;touch-action:none}' +
        '.fp-mv--split{display:flex;align-items:center;justify-content:center}' +
        '.fp-mv-pane{position:relative;background:#000;overflow:hidden;box-sizing:border-box;cursor:pointer}' +
        '.fp-mv--split .fp-mv-pane{flex:1;height:100%;border:3px solid transparent;transition:border-color .15s}' +
        '.fp-mv--split .fp-mv-pane--act{border-color:#fbbf24}' +
        '.fp-mv--pip .fp-mv-pane--main{position:absolute;left:0;top:0;right:0;bottom:0;border:2px solid transparent}' +
        '.fp-mv--pip .fp-mv-pane--pip{position:absolute;right:2em;bottom:4.5em;width:32%;height:32%;min-width:180px;min-height:110px;border-radius:.7em;border:3px solid rgba(255,255,255,.45);box-shadow:0 12px 32px rgba(0,0,0,.75);z-index:4}' +
        '.fp-mv--pip .fp-mv-pane--act{border-color:#fbbf24}' +
        '.fp-mv-vid{width:100%;height:100%;object-fit:contain;background:#000;display:block}' +
        '.fp-mv-hud{position:absolute;left:.7em;right:.7em;top:.6em;display:flex;align-items:center;gap:.4em;pointer-events:none;z-index:3}' +
        '.fp-mv-pill{background:rgba(16,18,22,.82);color:#fff;padding:.25em .6em;border-radius:.35em;font-size:.9em;max-width:75%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.fp-mv-sound{margin-left:auto;background:rgba(16,18,22,.82);padding:.2em .5em;border-radius:.35em;font-size:.85em}' +
        '.fp-mv-err{position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(10,12,16,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:1em;z-index:5;gap:.6em}' +
        '.fp-mv-err__t{font-size:1em;max-width:90%;opacity:.92}' +
        '.fp-mv-err__btns{display:flex;gap:.6em;flex-wrap:wrap;justify-content:center}' +
        '.fp-mv-bar{position:absolute;left:50%;bottom:1em;transform:translateX(-50%);display:flex;gap:.5em;padding:.4em .6em;background:rgba(16,18,22,.86);border-radius:.6em;z-index:6;opacity:.92;pointer-events:auto}' +
        '.fp-mv-bar .fp-btn{margin:0;padding:.4em .85em;font-size:.9em}' +
        '.fp-mv-note{position:absolute;left:50%;top:1em;transform:translateX(-50%);background:rgba(16,18,22,.88);padding:.35em .9em;border-radius:.4em;font-size:.85em;z-index:7;pointer-events:none;white-space:nowrap}' +
        '.fp-mv-pane--pip .fp-mv-hud{font-size:.82em}';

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
    function canRestart(ch, p) { var t = st.env.now(), d = st.env.archiveDays(ch); return !!(d > 0 && p && p[0] < t && t < p[1] && p[0] >= t - d * DAYSEC); }
    function curLiveProg() { var a = progs(); return pick(a, at(a, st.env.now())); }
    function restartCurrent() {
        if (!st) return;
        var ch = cur(), p = curLiveProg();
        if (!canRestart(ch, p)) return Lampa.Noty.show('Перемотка эфира недоступна для этого канала');
        st.arch = [p[0], p[1], p[2], p[3] || ''];
        st.tsOffset = 0;
        start();
        if (st) { osd('↺', 'С начала'); showInfo(true); }
    }
    function liveSeekBack(sec) {
        if (!st || st.arch) return false;
        var ch = cur(), p = curLiveProg(), t = st.env.now();
        if (!canRestart(ch, p)) return false;
        var target = Math.max(p[0], t - Math.max(10, sec));
        st.arch = [p[0], p[1], p[2], p[3] || ''];
        st.tsOffset = Math.max(0, target - p[0]);
        start();
        if (st) { osd('−' + Math.round(t - target), 'сек'); showInfo(true); }
        return true;
    }
    function leftText(sec) { if (sec <= 0) return ''; var m = Math.ceil(sec / 60); return 'ещё ' + (m >= 60 ? Math.floor(m / 60) + ' ч ' + two(m % 60) + ' мин' : m + ' мин'); }
    function qualText(w, h) { return (h >= 2160 ? '4K' : h >= 1080 ? 'FHD' : h >= 720 ? 'HD' : 'SD') + ' ' + w + '×' + h; }

    // ───── порядок кнопок на плашке ─────
    function visible(k) {
        if (k === 'retry') return st.error;
        if (k === 'restart') return !st.arch && canRestart(cur(), curLiveProg());
        if (k === 'live') return !!st.arch;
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
        start(); if (st) showInfo(true);
    }

    // ───── показ плашки ─────
    function showInfo(on) {
        if (!st) return;
        clearTimeout(st.hideTimer);
        st.shown = on;
        if (on) hideCarousel();
        st.info.className = 'fp-info' + (on ? ' fp-info--show' : '') + (on && st.more ? ' fp-info--more' : '');
        if (on) { renderInfo(); focusBtn(st.focus); if (!st.more) st.hideTimer = setTimeout(function () { if (st) showInfo(false); }, HIDE_MS); }
    }
    function toggleMore(kind) {
        st.more = st.more === kind ? null : kind;
        showInfo(true);
    }

    // ───── воспроизведение и переключение ─────
    function plog(msg) { if (st && st.env && st.env.log) st.env.log('player', msg); }
    // auto — повтор после ошибки: счётчик попыток не сбрасывается
    function start(auto) {
        if (!st) return;
        var ch = cur(), ar = st.arch, nowSec = st.env.now();
        var tsStart = ar ? Math.min(nowSec - 1, ar[0] + (st.tsOffset || 0)) : 0;
        var tsEnd = ar ? Math.min(ar[1], nowSec) : 0;
        var url = ar ? st.env.catchupUrl(ch, tsStart, tsEnd > tsStart ? tsEnd : ar[1]) : ch.url;
        if (!ar) st.tsOffset = 0;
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
            var runas = Lampa.Storage && typeof Lampa.Storage.field === 'function' ? Lampa.Storage.field('player_iptv') : '';
            if (Lampa.Player.runas) Lampa.Player.runas(runas);
            Lampa.Player.play(item);
            if (!st) return; // внешний плеер мог синхронно закрыть IptvPlayer через событие external
            if (Lampa.Player.runas) Lampa.Player.runas(runas);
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
        st.zapTimer = setTimeout(function () { if (!st) return; start(); if (st) showInfo(true); }, ZAP_MS);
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

    // ───── мультипросмотр (2 экрана: 50/50 и Основной + PiP) ─────
    function mvGetStore(k, def) {
        if (st && st.env && st.env.getStore) return st.env.getStore(k, def);
        return Lampa.Storage && typeof Lampa.Storage.get === 'function' ? Lampa.Storage.get(k, def) : def;
    }
    function mvSetStore(k, v) {
        if (st && st.env && st.env.setStore) return st.env.setStore(k, v);
        if (Lampa.Storage && typeof Lampa.Storage.set === 'function') Lampa.Storage.set(k, v);
    }
    function mvAllList() {
        var all = st && st.env && st.env.allChannels ? st.env.allChannels() : null;
        return all && all.length ? all : (st ? st.list : []);
    }
    function mvBackCtrl() {
        if (st && Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle(CTRL);
    }
    function mvSources() {
        var out = [], seen = {};
        function add(name, list) {
            if (!list || !list.length || seen[name]) return;
            seen[name] = 1;
            out.push({ title: esc(name) + ' (' + list.length + ')', name: name, list: list });
        }
        var fav = st.env.favChannels ? st.env.favChannels() : [];
        var rec = st.env.recentChannels ? st.env.recentChannels() : [];
        add('Избранное', fav);
        add('Недавние', rec);
        if (st.env.groups) {
            st.env.groups().forEach(function (g) {
                if (g.name !== 'Избранное') add(g.name, g.list);
            });
        }
        add('Все каналы', mvAllList());
        return out;
    }
    function pickMvChannel(title, onPick, onCancel) {
        if (!st) return;
        var cats = mvSources();
        if (!cats.length) {
            Lampa.Noty.show('Нет доступных каналов');
            if (onCancel) onCancel();
            return;
        }
        showInfo(false);
        function pickFrom(cat) {
            var items = cat.list.slice(0, 500).map(function (c, i) {
                var pl = c.playlistName ? ' · ' + esc(c.playlistName) : '';
                return { title: esc((i + 1) + '. ' + c.name) + pl, ch: c, list: cat.list };
            });
            Lampa.Select.show({
                title: esc(cat.name),
                items: items,
                onSelect: function (a) { mvBackCtrl(); if (st) onPick(a.ch, a.list); },
                onBack: function () { setTimeout(pickCat, 0); }
            });
        }
        function pickCat() {
            Lampa.Select.show({
                title: title,
                items: cats,
                onSelect: function (a) { setTimeout(function () { pickFrom(a); }, 0); },
                onBack: function () { mvBackCtrl(); if (onCancel) onCancel(); }
            });
        }
        pickCat();
    }
    function promptMultiview() {
        if (!st) return;
        if (!mvGetStore(MV_TIP_KEY, '')) {
            mvSetStore(MV_TIP_KEY, '1');
            Lampa.Noty.show('Открывается 2 потока одновременно: нужен тариф на 2 устройства или каналы из разных плейлистов');
        }
        pickMvChannel('2-й экран: выберите канал', function (ch, list) {
            if (st) openMultiview(ch, list);
        }, function () {
            if (st && !st.mv) showInfo(true);
        });
    }
    function mvNote(msg) {
        if (!st || !st.mv) return;
        var m = st.mv;
        txt(m.note, msg);
        m.note.style.display = '';
        clearTimeout(m.noteTimer);
        m.noteTimer = setTimeout(function () { if (st && st.mv) st.mv.note.style.display = 'none'; }, 2400);
    }
    function mvDestroyPaneStream(p) {
        p.gen = (p.gen || 0) + 1;
        if (p.hls) {
            try { p.hls.destroy(); } catch (e) { }
            p.hls = null;
        }
        if (p.vid) {
            try { if (p.vid.pause) p.vid.pause(); } catch (e) { }
            try {
                if (typeof p.vid.removeAttribute === 'function') p.vid.removeAttribute('src');
                else p.vid.src = '';
                if (p.vid.load) p.vid.load();
            } catch (e) { }
        }
    }
    function mvShowPaneError(idx, msg) {
        if (!st || !st.mv) return;
        var p = st.mv.panes[idx];
        if (!p) return;
        p.err = msg || 'Поток не поддерживается или декодер недоступен';
        txt(p.errText, p.err);
        p.errBox.style.display = 'flex';
        plog('mv pane#' + idx + ' error: ' + p.err);
    }
    function mvHidePaneError(idx) {
        if (!st || !st.mv) return;
        var p = st.mv.panes[idx];
        if (!p) return;
        p.err = '';
        p.errBox.style.display = 'none';
    }
    function mvAttachStream(idx) {
        if (!st || !st.mv) return;
        var p = st.mv.panes[idx];
        if (!p || !p.ch) return;
        mvDestroyPaneStream(p);
        var gen = p.gen = (p.gen || 0) + 1;
        function curIdx() { return st && st.mv ? st.mv.panes.indexOf(p) : -1; }
        function alive() { return st && st.mv && p.gen === gen && curIdx() >= 0; }
        mvHidePaneError(idx);
        var url = p.ch.url;
        var vid = p.vid;
        vid.muted = (idx !== st.mv.active);
        vid.autoplay = true;
        vid.playsInline = true;
        if (vid.setAttribute) {
            vid.setAttribute('playsinline', '');
            vid.setAttribute('webkit-playsinline', '');
        }
        function tryPlay() {
            if (!alive() || p.vid !== vid || typeof vid.play !== 'function') return;
            try {
                var pr = vid.play();
                if (pr && typeof pr.catch === 'function') {
                    pr.catch(function (err) {
                        if (!alive()) return;
                        if (!vid.muted) {
                            vid.muted = true;
                            try {
                                var pr2 = vid.play();
                                if (pr2 && typeof pr2.catch === 'function') pr2.catch(function () { var ci = curIdx(); if (ci >= 0) mvShowPaneError(ci, 'Не удалось запустить поток'); });
                            } catch (e2) {
                                var ci2 = curIdx(); if (ci2 >= 0) mvShowPaneError(ci2, 'Не удалось запустить поток');
                            }
                        } else if (err && err.name !== 'AbortError') {
                            var ci = curIdx(); if (ci >= 0) mvShowPaneError(ci, 'Не удалось запустить поток');
                        }
                    });
                }
            } catch (e) {
                var ci = curIdx();
                if (ci >= 0) mvShowPaneError(ci, 'Не удалось запустить поток');
            }
        }
        function fallbackNative() {
            if (!alive() || p.ch.url !== url) return;
            mvDestroyPaneStream(p);
            gen = p.gen = (p.gen || 0) + 1;
            try {
                vid.src = url;
                if (typeof vid.load === 'function') vid.load();
                tryPlay();
            } catch (e) {
                var ci = curIdx();
                if (ci >= 0) mvShowPaneError(ci, 'Ошибка декодера: ' + (e && e.message || e));
            }
        }
        try {
            var isHls = /\.m3u8(\?|$|#)/i.test(url) || !/\.(mp4|mkv|webm|ts)(\?|$|#)/i.test(url);
            if (isHls && typeof window.Hls === 'function' && window.Hls.isSupported && window.Hls.isSupported()) {
                var E = window.Hls.Events || {};
                var T = window.Hls.ErrorTypes || {};
                var hls = new window.Hls({
                    enableWorker: false,
                    lowLatencyMode: false,
                    backBufferLength: 30,
                    maxBufferLength: 20,
                    maxMaxBufferLength: 40
                });
                var mediaRetries = 0, netRetries = 0;
                p.hls = hls;
                hls.on(E.MANIFEST_PARSED || 'hlsManifestParsed', function () {
                    if (alive() && p.hls === hls) tryPlay();
                });
                hls.on(E.ERROR || 'hlsError', function (ev, data) {
                    if (!alive() || p.hls !== hls || !data || !data.fatal) return;
                    var ci = curIdx();
                    if (ci < 0) return;
                    var type = data.type;
                    if (type === (T.MEDIA_ERROR || 'mediaError')) {
                        if (mediaRetries === 0) {
                            mediaRetries++;
                            plog('mv pane#' + ci + ' hls recoverMediaError');
                            try { hls.recoverMediaError(); return; } catch (e) { }
                        } else if (mediaRetries === 1) {
                            mediaRetries++;
                            plog('mv pane#' + ci + ' hls swapAudioCodec + recoverMediaError');
                            try { hls.swapAudioCodec(); hls.recoverMediaError(); return; } catch (e) { }
                        }
                        // на части ТВ/Safari нативный <video> переваривает кодек, который отклонил MSE/Hls.js
                        if (typeof vid.canPlayType === 'function' && vid.canPlayType('application/vnd.apple.mpegurl')) {
                            plog('mv pane#' + ci + ' fallback native after mediaError');
                            return fallbackNative();
                        }
                        mvShowPaneError(ci, 'Ошибка потока (HLS: mediaError)');
                    } else if (type === (T.NETWORK_ERROR || 'networkError') && netRetries < 2) {
                        netRetries++;
                        plog('mv pane#' + ci + ' hls startLoad retry=' + netRetries);
                        try { hls.startLoad(); } catch (e) { mvShowPaneError(ci, 'Ошибка сети (HLS)'); }
                    } else {
                        mvShowPaneError(ci, 'Ошибка потока (HLS' + (type ? ': ' + type : '') + ')');
                    }
                });
                hls.loadSource(url);
                hls.attachMedia(vid);
            } else {
                vid.src = url;
                tryPlay();
            }
        } catch (e) {
            var ci = curIdx();
            if (ci >= 0) mvShowPaneError(ci, 'Ошибка декодера: ' + (e && e.message || e));
        }
    }
    function mvDiffPlaylists() {
        if (!st || !st.mv) return false;
        var a = st.mv.panes[0].ch, b = st.mv.panes[1].ch;
        return !!(a && b && a.playlistName && b.playlistName && a.playlistName !== b.playlistName);
    }
    function mvRender() {
        if (!st || !st.mv) return;
        var m = st.mv, diffPl = mvDiffPlaylists();
        m.box.className = 'fp-mv fp-mv--' + m.layout;
        m.panes.forEach(function (p, i) {
            var isAct = i === m.active;
            var role = m.layout === 'pip' ? (i === m.main ? ' fp-mv-pane--main' : ' fp-mv-pane--pip') : '';
            p.el.className = 'fp-mv-pane' + role + (isAct ? ' fp-mv-pane--act' : '');
            if (p.vid) p.vid.muted = !isAct;
            var plTag = diffPl && p.ch.playlistName ? ' [' + p.ch.playlistName + ']' : '';
            txt(p.label, p.ch.name + plTag);
            txt(p.sound, isAct ? '🔊' : '🔇');
        });
        txt(m.btnLayout, m.layout === 'split' ? 'PiP' : '50/50');
    }
    function mvFocus(i) {
        if (!st || !st.mv || i < 0 || i > 1) return;
        st.mv.active = i;
        mvRender();
        var p = st.mv.panes[i];
        mvNote('Звук: ' + p.ch.name);
    }
    function mvZap(dir) {
        if (!st || !st.mv) return;
        var p = st.mv.panes[st.mv.active];
        var list = p.list && p.list.length ? p.list : mvAllList();
        if (!list.length) return;
        var idx = list.indexOf(p.ch);
        if (idx < 0) idx = 0;
        var nextIdx = (idx + dir + list.length) % list.length;
        p.ch = list[nextIdx];
        p.list = list;
        mvRender();
        mvAttachStream(st.mv.active);
        mvNote((nextIdx + 1) + ' ' + p.ch.name);
    }
    function mvToggleLayout() {
        if (!st || !st.mv) return;
        st.mv.layout = st.mv.layout === 'split' ? 'pip' : 'split';
        mvRender();
    }
    function mvSwap() {
        if (!st || !st.mv) return;
        var m = st.mv;
        if (m.layout === 'pip') {
            m.main = m.main === 0 ? 1 : 0;
        } else {
            var tmp = m.panes[0];
            m.panes[0] = m.panes[1];
            m.panes[1] = tmp;
            m.active = m.active === 0 ? 1 : 0;
            if (m.panes[0].el.parentNode) m.panes[0].el.parentNode.insertBefore(m.panes[0].el, m.panes[1].el);
        }
        mvRender();
    }
    function mvMenu() {
        if (!st || !st.mv) return;
        var m = st.mv, act = m.panes[m.active];
        var items = [
            { title: 'Развернуть на весь экран', act: 'full' },
            { title: m.layout === 'split' ? 'Раскладка: Основной + PiP' : 'Раскладка: 50 / 50', act: 'layout' },
            { title: 'Поменять местами', act: 'swap' },
            { title: 'Выбрать канал (' + esc(act.ch.name) + ')', act: 'pick' },
            { title: 'Закрыть 2-й экран', act: 'close' }
        ];
        Lampa.Select.show({
            title: 'Мультипросмотр',
            items: items,
            onBack: mvBackCtrl,
            onSelect: function (a) {
                if (!st || !st.mv) return;
                if (a.act === 'full' || a.act === 'close') closeMultiview(false);
                else if (a.act === 'layout') { mvBackCtrl(); mvToggleLayout(); }
                else if (a.act === 'swap') { mvBackCtrl(); mvSwap(); }
                else if (a.act === 'pick') {
                    setTimeout(function () {
                        pickMvChannel('Выберите канал для окна ' + (st.mv.active + 1), function (ch, list) {
                            if (!st || !st.mv) return;
                            var p = st.mv.panes[st.mv.active];
                            p.ch = ch; p.list = list;
                            mvRender();
                            mvAttachStream(st.mv.active);
                        });
                    }, 0);
                }
            }
        });
    }
    function buildMvPane(idx, ch, list) {
        var pane = el('fp-mv-pane'), vid = document.createElement('video');
        vid.className = 'fp-mv-vid';
        vid.playsInline = true;
        if (vid.setAttribute) {
            vid.setAttribute('playsinline', '');
            vid.setAttribute('webkit-playsinline', '');
        }
        var hud = el('fp-mv-hud'), label = div('fp-mv-pill', ch.name), sound = div('fp-mv-sound', idx === 0 ? '🔊' : '🔇');
        hud.appendChild(label); hud.appendChild(sound);
        var errBox = el('fp-mv-err'), errText = div('fp-mv-err__t', ''), errBtns = el('fp-mv-err__btns');
        errBox.style.display = 'none';
        var bRetry = div('fp-btn selector', 'Повторить'), bClose = div('fp-btn selector', 'Закрыть 2-й экран');
        bRetry.onclick = function (e) {
            if (e && e.stopPropagation) e.stopPropagation();
            if (!st || !st.mv) return;
            var curIdx = st.mv.panes.indexOf(obj);
            if (curIdx >= 0) mvAttachStream(curIdx);
        };
        bClose.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); closeMultiview(false); };
        errBtns.appendChild(bRetry); errBtns.appendChild(bClose);
        errBox.appendChild(errText); errBox.appendChild(errBtns);
        vid.addEventListener('error', function () {
            if (!st || !st.mv || !obj.ch) return;
            // игнорируем ложное событие error после очистки src в mvDestroyPaneStream
            var hasSrc = !!(obj.hls || (typeof vid.getAttribute === 'function' ? vid.getAttribute('src') : vid.src));
            if (!hasSrc) return;
            var curIdx = st.mv.panes.indexOf(obj);
            if (curIdx >= 0) mvShowPaneError(curIdx, 'Ошибка воспроизведения потока');
        });
        pane.appendChild(vid); pane.appendChild(hud); pane.appendChild(errBox);
        pane.onclick = function () {
            if (!st || !st.mv) return;
            var curIdx = st.mv.panes.indexOf(obj);
            if (curIdx < 0) return;
            if (st.mv.active !== curIdx) mvFocus(curIdx);
            else mvMenu();
        };
        swipe(pane, function (kind) {
            if (!st || !st.mv || kind === 'tap') return;
            var curIdx = st.mv.panes.indexOf(obj);
            if (curIdx < 0) return;
            if (kind === 'up' || kind === 'down') {
                st.mv.active = curIdx;
                mvZap(kind === 'up' ? 1 : -1);
            }
        });
        var obj = { el: pane, vid: vid, label: label, sound: sound, errBox: errBox, errText: errText, ch: ch, list: list, hls: null, err: '' };
        return obj;
    }
    function openMultiview(ch2, list2) {
        if (!st) return;
        if (st.mv) closeMultiview(true);
        showInfo(false); hideCarousel(); closeGuide();
        // ставим фоновое видео Лампы на паузу, чтобы не занимать 3-й видеодекодер на слабых ТВ
        var bgv = video();
        if (bgv && typeof bgv.pause === 'function') { try { bgv.pause(); } catch (e) { } }
        var box = el('fp-mv fp-mv--split');
        var p0 = buildMvPane(0, cur(), st.list);
        var p1 = buildMvPane(1, ch2, list2 && list2.length ? list2 : mvAllList());
        var bar = el('fp-mv-bar');
        var bLayout = div('fp-btn selector', 'PiP'), bSwap = div('fp-btn selector', '⇄'), bPick = div('fp-btn selector', 'Канал'), bClose = div('fp-btn selector', '✕');
        bLayout.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); mvToggleLayout(); };
        bSwap.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); mvSwap(); };
        bPick.onclick = function (e) {
            if (e && e.stopPropagation) e.stopPropagation();
            pickMvChannel('Выберите канал для окна ' + (st.mv.active + 1), function (ch, list) {
                if (!st || !st.mv) return;
                var p = st.mv.panes[st.mv.active];
                p.ch = ch; p.list = list;
                mvRender();
                mvAttachStream(st.mv.active);
            });
        };
        bClose.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); closeMultiview(false); };
        [bLayout, bSwap, bPick, bClose].forEach(function (b) { bar.appendChild(b); });
        var note = div('fp-mv-note', ''); note.style.display = 'none';
        box.appendChild(p0.el); box.appendChild(p1.el); box.appendChild(bar); box.appendChild(note);
        st.root.appendChild(box);
        st.mv = { box: box, panes: [p0, p1], layout: 'split', active: 0, main: 0, btnLayout: bLayout, note: note, noteTimer: null };
        mvRender();
        mvAttachStream(0);
        mvAttachStream(1);
        var extP = Lampa.Storage && typeof Lampa.Storage.field === 'function' ? Lampa.Storage.field('player_iptv') : '';
        if (extP && extP !== 'inner' && extP !== 'html5' && extP !== 'hls') {
            mvNote('Внешний плеер выбран в Lampa — мультипросмотр открыт через HTML5/Hls.js');
        }
        Lampa.Controller.toggle(CTRL);
    }
    function closeMultiview(closingPlayer) {
        if (!st || !st.mv) return;
        var m = st.mv;
        st.mv = null;
        clearTimeout(m.noteTimer);
        var activePane = m.panes[m.active] || m.panes[0];
        m.panes.forEach(mvDestroyPaneStream);
        if (m.box.parentNode) m.box.parentNode.removeChild(m.box);
        if (!closingPlayer && activePane && activePane.ch) {
            var nextList = activePane.list && activePane.list.indexOf(activePane.ch) >= 0 ? activePane.list : [activePane.ch];
            st.list = nextList;
            st.idx = nextList.indexOf(activePane.ch);
            st.arch = null;
            start();
            if (st) showInfo(true);
        }
    }

    // ───── Picture-in-Picture (iPadOS Safari / Chrome / Edge / PC) ─────
    function canPiP() {
        var v = video();
        if (!v) return false;
        if (typeof v.requestPictureInPicture === 'function' && document.pictureInPictureEnabled !== false) return true;
        if (typeof v.webkitSetPresentationMode === 'function') {
            if (!v.webkitSupportsPresentationMode || v.webkitSupportsPresentationMode('picture-in-picture')) return true;
        }
        return false;
    }
    function togglePiP() {
        var v = video();
        if (!v) return Lampa.Noty.show('PiP недоступен');
        try {
            if (document.pictureInPictureElement && typeof document.exitPictureInPicture === 'function') {
                document.exitPictureInPicture();
                return;
            }
            if (typeof v.requestPictureInPicture === 'function') {
                var p = v.requestPictureInPicture();
                if (p && typeof p.catch === 'function') p.catch(function () { Lampa.Noty.show('Не удалось включить PiP'); });
                return;
            }
            if (typeof v.webkitSetPresentationMode === 'function') {
                var curMode = v.webkitPresentationMode;
                v.webkitSetPresentationMode(curMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
                return;
            }
            Lampa.Noty.show('PiP не поддерживается на этом устройстве');
        } catch (e) {
            Lampa.Noty.show('Не удалось включить PiP');
        }
    }
    function openPlayerMenu() {
        if (!st) return;
        var a = progs(), nx = pick(a, curI(a) + 1);
        var items = [
            { title: 'Режим просмотра', separator: true },
            { title: '2-й экран (мультипросмотр)', act: 'mv' }
        ];
        if (canPiP()) {
            var inPip = !!(document.pictureInPictureElement || (video() && video().webkitPresentationMode === 'picture-in-picture'));
            items.push({ title: inPip ? 'Выйти из PiP' : 'Картинка в картинке (PiP)', act: 'pip' });
        }
        items.push(
            { title: 'Звук и экран', separator: true },
            { title: 'Аудиодорожка', act: 'tracks' },
            { title: 'Субтитры', act: 'subs' },
            { title: 'Масштаб экрана', act: 'size' },
            { title: 'Информация', separator: true },
            { title: 'О канале', act: 'channel' },
            { title: 'О передаче', act: 'program' }
        );
        if (nx) items.push({ title: 'Далее: ' + esc(nx[2]), act: 'nextp' });
        showInfo(false);
        Lampa.Select.show({
            title: 'Меню плеера',
            items: items,
            onBack: function () { if (st) { Lampa.Controller.toggle(CTRL); showInfo(true); } },
            onSelect: function (item) {
                if (!st) return;
                if (item.act === 'mv') setTimeout(promptMultiview, 0);
                else if (item.act === 'pip') { Lampa.Controller.toggle(CTRL); togglePiP(); }
                else if (item.act === 'tracks') setTimeout(openTracks, 0);
                else if (item.act === 'subs') setTimeout(openSubs, 0);
                else if (item.act === 'size') setTimeout(openSize, 0);
                else { Lampa.Controller.toggle(CTRL); toggleMore(item.act); }
            }
        });
    }

    // ───── управление: пульт ─────
    function activate() {
        if (!st) return;
        if (!st.shown) return showInfo(true);
        var k = st.focus;
        if (k === 'retry') { start(); return showInfo(true); }
        if (k === 'pause') { togglePause(); return showInfo(true); }
        if (k === 'prev') go(st.idx - 1);
        else if (k === 'next') go(st.idx + 1);
        else if (k === 'guide') openGuide();
        else if (k === 'menu') openPlayerMenu();
        else if (k === 'fav') toggleFav();
        else if (k === 'restart') restartCurrent();
        else if (k === 'live') { st.arch = null; st.tsOffset = 0; start(); if (st) showInfo(true); }
        else if (k === 'close') close();
        else toggleMore(k);
    }
    function back() {
        if (!st) return;
        if (st.mv) return closeMultiview(false);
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
        if (st.mv) {
            if (c === 33 || c === 427) mvZap(1);
            else if (c === 34 || c === 428) mvZap(-1);
            else if (c === 403 || c === 458 || c === 71) { if (e.event) e.event.preventDefault(); mvMenu(); }
            return;
        }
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
        if (!st) return;
        if (st.mv) return mvFocus(d < 0 ? 0 : 1);
        if (st.guide) return guideStep(d);
        if (st.shown) { moveFocus(d); return showInfo(true); }
        if (st.arch) return seek(d * SEEK);                               // в архиве без плашки стрелки перематывают
        if (d < 0 && liveSeekBack(SEEK)) return;                          // в прямом эфире с catchup стрелка влево включает timeshift
        showInfo(true);
    }
    function register() {
        if (registered) return;
        registered = true;
        Lampa.Controller.add(CTRL, {
            invisible: true,
            toggle: function () { },
            up: function () { if (!st) return; if (st.mv) mvZap(1); else if (st.guide) guideMove(-1); else go(st.idx + 1); },       // вверх, как CH+, и свайп вверх — следующий канал
            down: function () { if (!st) return; if (st.mv) mvZap(-1); else if (st.guide) guideMove(1); else go(st.idx - 1); },
            left: function () { side(-1); },
            right: function () { side(1); },
            enter: function () { if (!st) return; if (st.mv) mvMenu(); else if (st.guide) guideEnter(); else activate(); },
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
            else if (kind === 'left') liveSeekBack(SWIPE_SEEK);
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
        start(); if (st) showInfo(true);
    }

    // ───── жизненный цикл ─────
    function close(keepPlayer) {
        if (!st) return;
        if (st.mv) closeMultiview(true);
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
        if (!keepPlayer && Lampa.Player.opened()) Lampa.Player.close();
        if (!keepPlayer && Lampa.Player.runas) Lampa.Player.runas('');
        Lampa.Controller.toggle(s.prev);
    }
    function onExternal() { if (st) close(true); }                   // воспроизведение ушло во внешний плеер: не закрываем сам Lampa.Player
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
        var ny = !!(env && env.newYear && env.newYear());
        var touch = isTouch(), root = el('fp' + (touch ? ' fp--touch' : '') + (ny ? ' fp--ny' : '')), info = el('fp-info'), main = el('fp-main'), body = el('fp-body'), line = el('fp-line');
        st = {
            env: env, list: list, idx: list.indexOf(ch), root: root, info: info, touch: touch, shown: false, more: null, focus: 'guide', started: false, error: false, wait: false, paused: false, tracks: [], subs: [], size: (Lampa.Storage && Lampa.Storage.field && Lampa.Storage.field('player_size')) || 'default', retry: 0, q: '',
            prev: Lampa.Controller.enabled().name, tap: el('fp-tap'), osd: el('fp-osd'), car: el('fp-car'), logo: el('fp-logo'), chName: el('fp-ch'), badge: el('fp-badge'), qual: el('fp-badge fp-badge--q'),
            left: el('fp-left'), clock: el('fp-clock'), title: el('fp-title'), t0: document.createElement('span'), t1: document.createElement('span'), val: document.createElement('i'),
            next: el('fp-next'), moreBox: el('fp-more'), guideBox: el('fp-guide'), guide: null, arch: arch || null, btnEls: {}
        };
        var bar = el('fp-bar'), barw = el('fp-barw'), prog = el('fp-prog'), btns = el('fp-btns');
        bar.appendChild(st.val); barw.appendChild(bar);
        barw.onclick = function (e) {                                   // касание полосы перематывает архивную передачу или прямой эфир (timeshift)
            var r = barw.getBoundingClientRect();
            var ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
            var p = st.arch, v = video();
            if (p && v) {
                Lampa.PlayerVideo.to(ratio * (p[1] - p[0]));
            } else if (!p) {
                var lp = curLiveProg();
                if (canRestart(cur(), lp)) {
                    var t = st.env.now();
                    var target = lp[0] + ratio * (lp[1] - lp[0]);
                    if (target < t - 5) {
                        st.arch = [lp[0], lp[1], lp[2], lp[3] || ''];
                        st.tsOffset = Math.max(0, Math.floor(target - lp[0]));
                        start();
                        if (st) showInfo(true);
                    }
                }
            }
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
        st.tick = setInterval(function () { if (!st || st.mv) return; if (st.guide) { if (++st.guide.tick % 30 === 0) renderGuide(); } else if (st.shown) renderInfo(); }, 1000);
        start();
        if (st) showInfo(true);
    }

    return { open: open, close: close };
})();
