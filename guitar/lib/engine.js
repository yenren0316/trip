/*
 * 指彈筆記：所有練習頁共用的引擎
 *
 *   Guitar.workbench(掛載的元素, 設定)  畫出「指板 + 伴奏列」，回傳控制用的物件
 *
 * 設定：
 *   root   主音（0 = C、7 = G…），預設 0。音階、和弦、五個指型的格數都從這裡算出來
 *   prog   和弦進行，用級數寫，預設 [1, 6, 4, 5]（C 大調就是 C–Am–F–G）
 *
 * 回傳的物件：
 *   load({ focus, mode, bpm, grip, demo })  換一個練習時呼叫
 *            focus：'root'（只亮主音）或級數（1、6、4、5）
 *            mode ：'prog' 和弦進行、'drone' 單一和弦持續、'click' 只有節拍
 *            demo ：示範按鈕彈什麼（roots、arp、thirds、thirdsDown、fourths、g3、g4、dbl3、dbl6、triads），不給就不顯示
 *   stop()                                  停掉伴奏和示範
 *            有 demo 的練習，指板下方會把同一段示範畫成六線譜（照目前選的指型），點任何一格可以聽
 *   timers(容器, 取標籤的函式)              容器裡的 .tm 按鈕變成倒數計時
 *   chord(級數)                             { name, pcs }
 *
 *   Guitar.sound.pluck(midi, 延遲秒數, 力度) / thud(midi, 延遲) / tick(延遲, 是否重拍)   不需要指板的頁面直接發聲
 *   Guitar.midi(弦 0–5, 格)                 第 1 弦是 0
 *
 * 樣式在 notebook.css。練習頁只放內容，不要把指板或聲音的程式複製過去。
 */
(function () {
  'use strict';

  var OPEN = [64, 59, 55, 50, 45, 40];                 /* 第 1 弦到第 6 弦的空弦音 */
  var NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  var MAJOR = [0, 2, 4, 5, 7, 9, 11];
  var SHAPES = [                                       /* C 大調的五個指型，其他調整組平移 */
    { c: 'C 型', lo: 0, hi: 3 }, { c: 'A 型', lo: 2, hi: 6 }, { c: 'G 型', lo: 4, hi: 8 },
    { c: 'E 型', lo: 7, hi: 10 }, { c: 'D 型', lo: 9, hi: 13 }
  ];
  var UI_KEY = 'guitar:ui';

  function midi(s, f) { return OPEN[s] + f; }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function into(lo, hi, pc) { var m = lo - (lo % 12) + pc; while (m < lo) m += 12; while (m > hi) m -= 12; return m; }

  /* ---------- 聲音（所有頁面共用一個 AudioContext） ---------- */
  var ctx = null, master = null;
  function newMaster() {
    master = ctx.createGain(); master.gain.value = 0.9;
    var comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
  }
  function audio() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC(); newMaster();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  /* 撥弦：三角波加一點鋸齒波，低通濾波器往下掃 */
  function pluck(m, delay, vel) {
    if (!audio()) return;
    var t = ctx.currentTime + (delay || 0), f = hz(m), peak = 0.26 * (vel || 0.75);
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'triangle'; o1.frequency.value = f;
    o2.type = 'sawtooth'; o2.frequency.value = f; o2.detune.value = 3.5; g2.gain.value = 0.28;
    lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(Math.min(4200, f * 6.5), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(380, f * 1.4), t + 0.65);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(peak * 0.42, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(master);
    o1.start(t); o2.start(t); o1.stop(t + 1.55); o2.stop(t + 1.55);
  }
  function click(t, accent) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = accent ? 1320 : 880;
    g.gain.setValueAtTime(accent ? 0.2 : 0.11, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.06);
  }
  /* 一小節的和弦：鋪底的長音加低音 */
  function padBar(c, t, len) {
    c.pad.forEach(function (m) {
      [-5, 5].forEach(function (det) {
        var o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
        lp.type = 'lowpass'; lp.frequency.value = 1100;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.05, t + 0.07);
        g.gain.setValueAtTime(0.045, t + len - 0.12);
        g.gain.linearRampToValueAtTime(0.0001, t + len + 0.06);
        o.connect(lp); lp.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.1);
      });
    });
    [0, len / 2].forEach(function (off, i) {
      var o = ctx.createOscillator(), g = ctx.createGain(), tt = t + off;
      o.type = 'triangle'; o.frequency.value = hz(c.bass);
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.linearRampToValueAtTime(i ? 0.16 : 0.26, tt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + len / 2 - 0.02);
      o.connect(g); g.connect(master); o.start(tt); o.stop(tt + len / 2);
    });
  }

  /* 悶音：很短、很悶的一下 */
  function thud(m, delay) {
    if (!audio()) return;
    var t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = hz(m);
    lp.type = 'lowpass'; lp.frequency.value = 500;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(lp); lp.connect(g); g.connect(master); o.start(t); o.stop(t + 0.1);
  }
  function tick(delay, accent) { if (audio()) click(ctx.currentTime + (delay || 0) + 0.005, accent); }

  function workbench(mount, opt) {
    opt = opt || {};
    var root = ((opt.root || 0) % 12 + 12) % 12;
    var SCALE = MAJOR.map(function (x) { return (x + root) % 12; });
    function inScale(pc) { return SCALE.indexOf(pc) >= 0; }
    function pcOf(s, f) { return midi(s, f) % 12; }

    /* 順階三和弦：從音階裡隔一個取一個 */
    var CH = {};
    for (var d = 1; d <= 7; d++) {
      var pcs = [SCALE[d - 1], SCALE[(d + 1) % 7], SCALE[(d + 3) % 7]];
      var third = (pcs[1] - pcs[0] + 12) % 12, fifth = (pcs[2] - pcs[0] + 12) % 12;
      CH[d] = { name: NAMES[pcs[0]] + (fifth === 6 ? 'dim' : third === 3 ? 'm' : ''), pcs: pcs,
        bass: into(40, 51, pcs[0]), pad: pcs.map(function (p) { return into(55, 66, p); }) };
    }
    var PROG = opt.prog || [1, 6, 4, 5];
    var POS = SHAPES.map(function (p) {
      var lo = p.lo + root, hi = p.hi + root;
      if (lo >= 12) { lo -= 12; hi -= 12; }
      return { c: p.c, lo: lo, hi: hi, n: lo + '–' + hi };
    }).sort(function (a, b) { return a.lo - b.lo; });
    var MAXF = Math.max(13, Math.max.apply(null, POS.map(function (p) { return p.hi; })));

    /* ---------- 狀態 ---------- */
    var ui = { pos: 2, label: false, full: false, grip: false, bpm: 60, tick: true, tab: true };
    try {
      var sv = JSON.parse(localStorage.getItem(UI_KEY) || '{}');
      if (typeof sv.pos === 'number') ui.pos = Math.max(0, Math.min(4, sv.pos));
      ui.label = !!sv.label; ui.full = !!sv.full; if (sv.tick === false) ui.tick = false; if (sv.tab === false) ui.tab = false;
    } catch (e) {}
    function saveUi() { try { localStorage.setItem(UI_KEY, JSON.stringify({ pos: ui.pos, label: ui.label, full: ui.full, tick: ui.tick, tab: ui.tab })); } catch (e) {} }
    var focus = 'root', mode = 'prog', demoKind = null;
    function fdeg() { return focus === 'root' ? 1 : focus; }

    /* ---------- 畫面 ---------- */
    mount.innerHTML =
      '<section class="card board" aria-label="指板">' +
        '<div class="brow"><div><p class="lbl">指型</p><div class="chips" data-g="pos"></div></div></div>' +
        '<div class="brow"><div><p class="lbl">亮起來的音</p><div class="chips focus" data-g="focus"></div></div></div>' +
        '<div class="fb" data-g="fb"></div>' +
        '<div class="cap"><span data-g="cap"></span><button class="demo" data-g="demo" type="button" hidden>▶ 示範</button></div>' +
        '<div class="tab" data-g="tab" hidden></div>' +
        '<div class="brow"><div class="chips" data-g="view">' +
          '<button class="chip" type="button" data-view="label" aria-pressed="false">顯示第幾音</button>' +
          '<button class="chip" type="button" data-view="full" aria-pressed="false">整條指板</button>' +
          '<button class="chip" type="button" data-view="grip" aria-pressed="false">三和弦按法</button>' +
          '<button class="chip" type="button" data-view="tab" aria-pressed="false">六線譜</button>' +
        '</div></div>' +
        '<p class="hint">最上面是第 1 弦（最細）。點任何一個音可以聽。每天先用一個指型過關，有餘力再換下一個指型重做。</p>' +
      '</section>' +
      '<section class="bar" aria-label="伴奏"><div class="bar-in">' +
        '<button class="clock" data-g="clock" type="button" aria-label="停止計時"><span data-g="clock-l"></span><b data-g="clock-t"></b></button>' +
        '<button class="play" data-g="play" type="button" aria-pressed="false" aria-label="播放伴奏"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg></button>' +
        '<div class="lane" data-g="lane"></div>' +
        '<div class="ctl">' +
          '<div class="seg" data-g="mode"><button type="button" data-mode="prog">進行</button><button type="button" data-mode="drone">持續音</button><button type="button" data-mode="click">節拍</button></div>' +
          '<button class="tick" data-g="tick" type="button" aria-label="拍點聲"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 2.5h5l2 11h-9z"/><path d="M8 10.5l3.5-6"/></svg></button>' +
          '<div class="bpm"><button type="button" data-g="dn" aria-label="慢一點">−</button><output data-g="bpm">60</output><button type="button" data-g="up" aria-label="快一點">+</button></div>' +
        '</div>' +
      '</div></section>';
    var G = {};
    each(mount.querySelectorAll('[data-g]'), function (e) { G[e.getAttribute('data-g')] = e; });

    POS.forEach(function (p, i) {
      var b = el('button', 'chip', p.n + '<small>' + p.c + '</small>'); b.type = 'button'; b.dataset.pos = i;
      b.setAttribute('aria-label', '第 ' + p.n + ' 格，' + p.c);
      G.pos.appendChild(b);
    });
    var focusList = [['root', NAMES[root] + ' 音']];
    PROG.forEach(function (dg) { if (!focusList.some(function (x) { return x[0] === dg; })) focusList.push([dg, CH[dg].name]); });
    focusList.forEach(function (x) { var b = el('button', 'chip', x[1]); b.type = 'button'; b.dataset.focus = x[0]; G.focus.appendChild(b); });
    G.lane.style.gridTemplateColumns = 'repeat(' + PROG.length + ',1fr)';
    PROG.forEach(function (dg) {
      var b = el('button', 'ch', '<span>' + CH[dg].name + '</span><span class="bt"><i></i><i></i><i></i><i></i></span>');
      b.type = 'button'; b.dataset.deg = dg; G.lane.appendChild(b);
    });

    /* ---------- 指板 ---------- */
    function posNotes() {
      var p = POS[ui.pos], out = [], seen = {};
      for (var s = 5; s >= 0; s--) for (var f = p.lo; f <= p.hi; f++) {
        var m = midi(s, f);
        if (inScale(m % 12) && !seen[m]) { seen[m] = 1; out.push({ s: s, f: f, m: m }); }
      }
      return out.sort(function (a, b) { return a.m - b.m; });
    }
    /* 第 3、2、1 弦上的三和弦：三個內音各一個，手指張最小的那一組 */
    function gripFor(dg) {
      var p = POS[ui.pos], pcs = CH[dg].pcs, best = null;
      for (var ext = 0; ext <= 2 && !best; ext++) {
        var lo = Math.max(0, p.lo - ext), hi = Math.min(MAXF, p.hi + ext);
        for (var a = lo; a <= hi; a++) for (var b = lo; b <= hi; b++) for (var c = lo; c <= hi; c++) {
          var set = [pcOf(2, a), pcOf(1, b), pcOf(0, c)];
          if (pcs.every(function (x) { return set.indexOf(x) >= 0; })) {
            var fr = [a, b, c].filter(function (x) { return x > 0; });
            var span = fr.length ? Math.max.apply(null, fr) - Math.min.apply(null, fr) : 0;
            var cost = span * 10 + Math.abs((a + b + c) / 3 - (p.lo + p.hi) / 2);
            if (!best || cost < best.cost) best = { cost: cost, notes: [{ s: 2, f: a }, { s: 1, f: b }, { s: 0, f: c }] };
          }
        }
      }
      return best ? best.notes : [];
    }

    var dots = {};
    function paintBoard() {
      var p = POS[ui.pos], ch = CH[fdeg()], pcs = ch.pcs;
      var grip = ui.grip && focus !== 'root' ? gripFor(focus) : [];
      var lo = p.lo, hi = p.hi;
      grip.forEach(function (g) { lo = Math.min(lo, g.f); hi = Math.max(hi, g.f); });
      var f0 = ui.full ? 0 : lo, f1 = ui.full ? MAXF : hi;
      var first = Math.max(f0, 1), n = f1 - first + 1;
      var cw = ui.full ? 44 : Math.max(58, Math.min(76, 380 / n)), sy = ui.full ? 34 : 40, r = ui.full ? 14 : 16, fs = ui.full ? 14 : 15;
      var L = f0 === 0 ? 44 : 16, T = 22, W = L + n * cw + 14, H = T + 5 * sy + 44;
      function X(f) { return f === 0 ? L - 24 : L + (f - first + 0.5) * cw; }
      function Y(s) { return T + s * sy; }
      var h = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="指板：' + p.n + ' 格">', f, s, k;
      if (ui.full) h += '<rect x="' + (p.lo === 0 ? 2 : L + (p.lo - first) * cw) + '" y="4" width="' + ((p.hi - Math.max(p.lo, 1) + 1) * cw + (p.lo === 0 ? L - 2 : 0)) + '" height="' + (5 * sy + 36) + '" rx="10" fill="#fff" opacity=".07"/>';
      for (f = first; f <= f1; f++) {
        var cx = X(f);
        if ([3, 5, 7, 9, 15].indexOf(f) >= 0) h += '<circle cx="' + cx + '" cy="' + (T + 2.5 * sy) + '" r="6" fill="#fff" opacity=".1"/>';
        if (f === 12) h += '<circle cx="' + cx + '" cy="' + (T + 1.5 * sy) + '" r="6" fill="#fff" opacity=".1"/><circle cx="' + cx + '" cy="' + (T + 3.5 * sy) + '" r="6" fill="#fff" opacity=".1"/>';
        h += '<text x="' + cx + '" y="' + (T + 5 * sy + 32) + '" text-anchor="middle" font-size="13" font-weight="700" fill="' + (f >= p.lo && f <= p.hi ? '#E9DCC4' : '#7B6A5B') + '">' + f + '</text>';
      }
      for (k = 0; k <= n; k++) {
        var nut = k === 0 && f0 === 0;
        h += '<line x1="' + (L + k * cw) + '" y1="' + T + '" x2="' + (L + k * cw) + '" y2="' + (T + 5 * sy) + '" stroke="' + (nut ? '#E9DCC4' : '#6A5A4C') + '" stroke-width="' + (nut ? 5 : 2) + '"/>';
      }
      for (s = 0; s < 6; s++) h += '<line x1="' + (f0 === 0 ? 4 : L) + '" y1="' + Y(s) + '" x2="' + (W - 6) + '" y2="' + Y(s) + '" stroke="#B9AD9A" stroke-width="' + (1 + s * 0.35) + '" opacity=".75"/>';
      for (s = 0; s < 6; s++) for (f = f0; f <= f1; f++) {
        var pc = pcOf(s, f);
        if (!inScale(pc)) continue;
        var di = pcs.indexOf(pc), cls, txt;
        if (focus === 'root') { cls = pc === root ? 'r' : 'o'; txt = ui.label ? String(SCALE.indexOf(pc) + 1) : NAMES[pc]; }
        else { cls = di === 0 ? 'r' : di > 0 ? 'c' : 'o'; txt = ui.label ? (di < 0 ? '' : ['1', '3', '5'][di]) : NAMES[pc]; }
        var out = f < p.lo || f > p.hi;
        var g = grip.some(function (q) { return q.s === s && q.f === f; });
        h += '<g class="n ' + cls + (out && !g ? ' dim' : '') + '" data-s="' + s + '" data-f="' + f + '">' +
          (g ? '<circle class="ring" cx="' + X(f) + '" cy="' + Y(s) + '" r="' + (r + 4) + '"/>' : '') +
          '<circle cx="' + X(f) + '" cy="' + Y(s) + '" r="' + (cls === 'o' && ui.label && focus !== 'root' ? r - 7 : r) + '"/>' +
          '<text x="' + X(f) + '" y="' + Y(s) + '" font-size="' + fs + '">' + txt + '</text></g>';
      }
      G.fb.innerHTML = h + '</svg>';
      dots = {};
      each(G.fb.querySelectorAll('.n'), function (g) { dots[g.dataset.s + '-' + g.dataset.f] = g; });

      G.cap.innerHTML = focus === 'root'
        ? '<b>' + NAMES[root] + '</b>　只亮 <i>' + NAMES[root] + '</i> 這個音'
        : '<b>' + ch.name + '</b>　<i>' + NAMES[pcs[0]] + '</i> · ' + NAMES[pcs[1]] + ' · ' + NAMES[pcs[2]];
      each(G.pos.children, function (b, i) { b.setAttribute('aria-pressed', i === ui.pos ? 'true' : 'false'); });
      each(G.focus.children, function (b) { b.setAttribute('aria-pressed', b.dataset.focus === String(focus) ? 'true' : 'false'); });
      each(G.view.children, function (b) {
        var v = b.dataset.view;
        b.setAttribute('aria-pressed', (v === 'label' ? ui.label : v === 'full' ? ui.full : v === 'tab' ? ui.tab : ui.grip) ? 'true' : 'false');
      });
      paintTab();
    }
    function flash(key, ms) { var g = dots[key]; if (!g) return; g.classList.add('hit'); setTimeout(function () { g.classList.remove('hit'); }, ms); }
    function setFocus(v) { focus = v === 'root' ? 'root' : Number(v); }

    G.pos.addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (!b) return; stopDemo(); ui.pos = Number(b.dataset.pos); saveUi(); paintBoard(); });
    G.focus.addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (!b) return; stopDemo(); setFocus(b.dataset.focus); paintBoard(); paintLane(-1, -1); });
    G.view.addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      var v = b.dataset.view;
      if (v === 'label') ui.label = !ui.label; else if (v === 'full') ui.full = !ui.full; else if (v === 'tab') ui.tab = !ui.tab; else { ui.grip = !ui.grip; if (ui.grip && focus === 'root') focus = PROG[0]; }
      saveUi(); paintBoard();
    });
    G.fb.addEventListener('click', function (e) { var g = e.target.closest('.n'); if (g) { pluck(midi(Number(g.dataset.s), Number(g.dataset.f)), 0, 0.8); flash(g.dataset.s + '-' + g.dataset.f, 260); } });

    /* ---------- 伴奏 ---------- */
    var player = { on: false, id: 0, next: 0, beat: 0, bar: 0, timers: [] };
    var ICON_PLAY = 'M7 4.5v15l13-7.5z', ICON_PAUSE = 'M6.5 5h4v14h-4zM13.5 5h4v14h-4z';
    function paintLane(idx, beat) {
      var dg = fdeg();
      each(G.lane.children, function (b, i) {
        var on = mode === 'prog' ? i === idx : mode === 'drone' ? Number(b.dataset.deg) === dg : false;
        b.classList.toggle('on', on);
        b.classList.toggle('off', mode === 'click');
        each(b.querySelectorAll('i'), function (dot, k) { dot.classList.toggle('b', on && player.on && k === beat); });
      });
    }
    function setMode(m) {
      mode = m;
      each(G.mode.children, function (b) { b.setAttribute('aria-pressed', b.dataset.mode === m ? 'true' : 'false'); });
      paintLane(-1, -1);
    }
    function setBpm(v) { ui.bpm = Math.max(40, Math.min(140, v)); G.bpm.textContent = ui.bpm; }
    function schedule() {
      while (player.next < ctx.currentTime + 0.14) {
        var spb = 60 / ui.bpm, t = player.next;
        var dg = mode === 'prog' ? PROG[player.bar % PROG.length] : fdeg();
        if (player.beat === 0 && mode !== 'click') padBar(CH[dg], t, spb * 4);
        if (mode === 'click' || ui.tick) click(t, player.beat === 0);
        (function (beat, bar, dg) {
          player.timers.push(setTimeout(function () {
            if (!player.on) return;
            if (mode === 'prog' && beat === 0 && focus !== 'root' && focus !== dg) { focus = dg; paintBoard(); }
            paintLane(bar % PROG.length, beat);
          }, Math.max(0, (t - ctx.currentTime) * 1000)));
        })(player.beat, player.bar, dg);
        player.next += spb;
        if (++player.beat === 4) { player.beat = 0; player.bar++; }
      }
      if (player.timers.length > 64) player.timers.splice(0, 32);
    }
    function startPlayer() {
      if (!audio()) return;
      stopDemo();
      player.on = true; player.beat = 0; player.bar = 0; player.next = ctx.currentTime + 0.12;
      player.id = setInterval(schedule, 25); schedule();
      G.play.setAttribute('aria-pressed', 'true'); G.play.setAttribute('aria-label', '停止伴奏');
      G.play.querySelector('path').setAttribute('d', ICON_PAUSE);
      awake();
    }
    function stopPlayer() {
      if (!player.on) return;
      player.on = false; clearInterval(player.id);
      player.timers.forEach(clearTimeout); player.timers = [];
      if (master && ctx) {   /* 已經排進去的聲音很快收掉 */
        var old = master, t = ctx.currentTime;
        old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0.0001, t + 0.08);
        newMaster();
      }
      G.play.setAttribute('aria-pressed', 'false'); G.play.setAttribute('aria-label', '播放伴奏');
      G.play.querySelector('path').setAttribute('d', ICON_PLAY);
      paintLane(-1, -1); awake();
    }
    G.play.addEventListener('click', function () { if (player.on) stopPlayer(); else startPlayer(); });
    G.lane.addEventListener('click', function (e) { var b = e.target.closest('.ch'); if (!b) return; stopDemo(); focus = Number(b.dataset.deg); paintBoard(); paintLane(-1, -1); });
    G.mode.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var was = player.on; stopPlayer(); setMode(b.dataset.mode); if (was) startPlayer(); });
    G.dn.addEventListener('click', function () { setBpm(ui.bpm - 5); });
    G.up.addEventListener('click', function () { setBpm(ui.bpm + 5); });
    G.tick.addEventListener('click', function () { ui.tick = !ui.tick; G.tick.setAttribute('aria-pressed', ui.tick ? 'true' : 'false'); saveUi(); });
    G.tick.setAttribute('aria-pressed', ui.tick ? 'true' : 'false');

    /* ---------- 示範 ---------- */
    var demo = { id: 0, on: false, cur: -1 };
    function pairs(iv) {   /* 指型內的雙音：三度在相鄰兩條弦，六度隔一條弦 */
      var p = POS[ui.pos], out = [], sets = iv === 3 ? [[1, 0], [2, 1]] : [[2, 0], [3, 1]], steps = iv === 3 ? [3, 4] : [8, 9];
      sets.forEach(function (st) {
        for (var f = p.lo; f <= p.hi; f++) {
          var m = midi(st[0], f); if (!inScale(m % 12)) continue;
          steps.forEach(function (k) {
            var fb = m + k - OPEN[st[1]];
            if (inScale((m + k) % 12) && fb >= p.lo && fb <= p.hi) out.push([{ s: st[0], f: f, m: m }, { s: st[1], f: fb, m: m + k }]);
          });
        }
      });
      return out.sort(function (a, b) { return a[0].m - b[0].m; });
    }
    function buildDemo(kind) {
      var P = posNotes(), n = P.length, seq = [], i, beats = 1, pcs = CH[fdeg()].pcs;
      function one(x) { return [x]; }
      if (kind === 'roots') seq = P.filter(function (x) { return x.m % 12 === root; }).map(one);
      else if (kind === 'arp') { var a = P.filter(function (x) { return pcs.indexOf(x.m % 12) >= 0; }); seq = a.concat(a.slice(0, -1).reverse()).map(one); beats = 0.5; }
      else if (kind === 'thirds') for (i = 0; i + 2 < n; i++) seq.push([P[i]], [P[i + 2]]);
      else if (kind === 'thirdsDown') for (i = n - 1; i - 2 >= 0; i--) seq.push([P[i]], [P[i - 2]]);
      else if (kind === 'fourths') for (i = 0; i + 3 < n; i++) seq.push([P[i]], [P[i + 3]]);
      else if (kind === 'g3') { for (i = 0; i + 2 < n; i++) seq.push([P[i]], [P[i + 1]], [P[i + 2]]); beats = 0.5; }
      else if (kind === 'g4') { for (i = 0; i + 3 < n; i++) seq.push([P[i]], [P[i + 1]], [P[i + 2]], [P[i + 3]]); beats = 0.5; }
      else if (kind === 'dbl3') seq = pairs(3);
      else if (kind === 'dbl6') seq = pairs(6);
      else if (kind === 'triads') { seq = PROG.map(function (dg) { var g = gripFor(dg).map(function (q) { return { s: q.s, f: q.f, m: midi(q.s, q.f) }; }); g.deg = dg; return g; }); beats = 2; }
      return { seq: seq, beats: beats };
    }
    /* 六線譜：把示範的那一段畫出來。手機一行 8 格，電腦一行 16 格 */
    var tabSeq = [];
    var wide = window.matchMedia ? window.matchMedia('(min-width:900px)') : null;
    function paintTab() {
      if (!demoKind || !ui.tab) { G.tab.hidden = true; G.tab.innerHTML = ''; tabSeq = []; return; }
      var dm = buildDemo(demoKind), seq = dm.seq, per = wide && wide.matches ? 16 : 8;
      var bar = Math.round(4 / dm.beats), counts = dm.beats === 1 ? ['1', '2', '3', '4'] : dm.beats === 2 ? ['1', '3'] : ['1', '&', '2', '&', '3', '&', '4', '&'];
      var cw = 40, L = 22, T = 14, sy = 16, W = L + per * cw + 4, H = T + 5 * sy + 34, h = '';
      for (var r0 = 0; r0 < seq.length; r0 += per) {
        h += '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="六線譜">';
        for (var s = 0; s < 6; s++) h += '<line class="ln" x1="' + L + '" y1="' + (T + s * sy) + '" x2="' + (W - 4) + '" y2="' + (T + s * sy) + '"/>';
        h += '<text class="sn" x="9" y="' + T + '">1</text><text class="sn" x="9" y="' + (T + 5 * sy) + '">6</text>';
        for (var k = 0; k <= per; k += bar) h += '<line class="bl" x1="' + (L + k * cw) + '" y1="' + T + '" x2="' + (L + k * cw) + '" y2="' + (T + 5 * sy) + '"/>';
        for (var i = r0; i < Math.min(seq.length, r0 + per); i++) {
          var x = L + (i - r0 + 0.5) * cw;
          h += '<g class="tc" data-i="' + i + '"><rect class="hl" x="' + (x - cw / 2 + 2) + '" y="2" width="' + (cw - 4) + '" height="' + (H - 4) + '" rx="7"/>';
          seq[i].forEach(function (n) {
            var y = T + n.s * sy, w = n.f > 9 ? 22 : 14;
            h += '<rect class="bg" x="' + (x - w / 2) + '" y="' + (y - 8) + '" width="' + w + '" height="16"/><text class="fr" x="' + x + '" y="' + y + '">' + n.f + '</text>';
          });
          h += '<text class="ct" x="' + x + '" y="' + (T + 5 * sy + 22) + '">' + counts[i % counts.length] + '</text></g>';
        }
        h += '</svg>';
      }
      G.tab.innerHTML = h; G.tab.hidden = !seq.length; tabSeq = seq;
      markTab();
    }
    function markTab() { each(G.tab.querySelectorAll('.tc'), function (g) { g.classList.toggle('on', demo.on && Number(g.dataset.i) === demo.cur); }); }
    G.tab.addEventListener('click', function (e) {
      var g = e.target.closest('.tc'), notes = g && tabSeq[Number(g.dataset.i)]; if (!notes) return;
      notes.forEach(function (x, j) { pluck(x.m, j * 0.02, 0.8); flash(x.s + '-' + x.f, 300); });
    });
    if (wide) { var onWide = function () { paintTab(); }; if (wide.addEventListener) wide.addEventListener('change', onWide); else if (wide.addListener) wide.addListener(onWide); }

    function stopDemo() {
      if (!demo.on) return;
      demo.on = false; demo.cur = -1; clearTimeout(demo.id);
      G.demo.textContent = '▶ 示範'; markTab();
    }
    function startDemo() {
      if (!demoKind || !audio()) return;
      stopPlayer();
      if (demoKind === 'triads') ui.grip = true;
      var dm = buildDemo(demoKind), k = 0, ms = 60000 / Math.min(ui.bpm, 80) * dm.beats;
      demo.on = true; G.demo.textContent = '■ 停止';
      (function step() {
        if (!demo.on) return;
        if (k >= dm.seq.length) { stopDemo(); return; }
        demo.cur = k;
        var notes = dm.seq[k++];
        if (notes.deg && focus !== notes.deg) { focus = notes.deg; paintBoard(); paintLane(-1, -1); }
        notes.forEach(function (x, j) { pluck(x.m, demoKind === 'triads' ? j * 0.03 : 0, 0.8); flash(x.s + '-' + x.f, ms * 0.85); });
        markTab();
        demo.id = setTimeout(step, ms);
      })();
    }
    G.demo.addEventListener('click', function () { if (demo.on) stopDemo(); else startDemo(); });

    /* ---------- 練習計時 ---------- */
    var timer = { id: 0, end: 0, btn: null };
    function fmt(sec) { return Math.floor(sec / 60) + ':' + pad2(sec % 60); }
    function stopTimer(done) {
      clearInterval(timer.id);
      if (timer.btn) { timer.btn.classList.remove('run'); timer.btn.querySelector('.tm-n').textContent = timer.btn.dataset.timer; timer.btn.querySelector('small').textContent = '分鐘'; }
      timer.btn = null;
      G.clock.classList.remove('on'); document.body.classList.remove('timing');
      if (done && audio()) {
        [0, 0.22, 0.44].forEach(function (dl) { click(ctx.currentTime + dl + 0.02, true); });
        if (navigator.vibrate) navigator.vibrate([120, 80, 120]);
      }
      awake();
    }
    function tickTimer() {
      var left = Math.max(0, Math.round((timer.end - Date.now()) / 1000));
      timer.btn.querySelector('.tm-n').textContent = fmt(left);
      G['clock-t'].textContent = fmt(left);
      if (left <= 0) stopTimer(true);
    }
    function timers(box, labelOf) {
      box.addEventListener('click', function (e) {
        var b = e.target.closest('.tm'); if (!b) return;
        var same = timer.btn === b;
        if (timer.btn) stopTimer(false);
        if (same) return;
        audio();
        timer.btn = b; timer.end = Date.now() + Number(b.dataset.timer) * 60000;
        b.classList.add('run'); b.querySelector('small').textContent = '停止';
        G['clock-l'].textContent = labelOf ? labelOf(b) : (b.dataset.name || '');
        G.clock.classList.add('on'); document.body.classList.add('timing');
        timer.id = setInterval(tickTimer, 500); tickTimer(); awake();
      });
    }
    G.clock.addEventListener('click', function () { stopTimer(false); });

    /* 伴奏或計時進行中，螢幕不要自己關掉 */
    var lock = null;
    function awake() {
      var want = player.on || !!timer.btn;
      if (!('wakeLock' in navigator)) return;
      if (want && !lock) navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); if (!(player.on || timer.btn)) l.release(); }, function () {});
      else if (!want && lock) { lock.release(); lock = null; }
    }
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') awake(); });

    function load(o) {
      o = o || {};
      stopDemo(); stopPlayer();
      setFocus(o.focus == null ? 'root' : o.focus);
      ui.grip = !!o.grip; demoKind = o.demo || null;
      setMode(o.mode || 'prog'); setBpm(o.bpm || 60);
      G.demo.hidden = !demoKind;
      paintBoard(); paintLane(-1, -1);
    }
    load({});
    return { load: load, stop: function () { stopDemo(); stopPlayer(); }, timers: timers, chord: function (dg) { return { name: CH[dg].name, pcs: CH[dg].pcs.slice() }; } };
  }

  window.Guitar = { workbench: workbench, midi: midi, sound: { pluck: pluck, thud: thud, tick: tick } };
})();
