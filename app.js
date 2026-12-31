/* Stages of the machine, the crank, burning and keepsakes. Nothing is stored or sent. */
(function () {
  'use strict';
  var D = SS.draw, G = SS.G;
  function $(id) { return document.getElementById(id); }
  var canvas = $('box'), ctx = canvas.getContext('2d');
  var words = $('words'), statusEl = $('status'), controls = $('controls'), crankEl = $('crank');
  var playBtn = $('play'), stepBackBtn = $('step-back'), stepFwdBtn = $('step-fwd');
  var tempo = $('tempo'), burnBtn = $('burn'), drawer = $('drawer');
  var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  // text and letters exist only until Burn. pins are all the machine needs afterwards.
  var S = { phase: 'idle', text: null, letters: null, pins: null, mode: 'major' };
  var anim = null;
  var pos = -0.5, target = null, playing = false, crankAngle = -0.9;
  var lit = {}, flex = [];
  var frozen = false;
  var last = performance.now(), now = 0;
  var narrow = window.matchMedia ? window.matchMedia('(max-width: 860px)') : { matches: false };
  var wideNow = null;
  var EXAMPLE = 'I found a high paying job', sample = null;
  var isTyping = false;
  var needsRedraw = true;
  var fitRaf = 0;

  function applyLayout() {
    if (wideNow === !narrow.matches) return;
    wideNow = !narrow.matches;
    D.setLayout(wideNow);
    var k = D.CRANK, reach = k.arm + k.knob + 6, s = crankEl.style;
    s.left = (k.x - reach) / D.W * 100 + '%'; s.width = reach * 2 / D.W * 100 + '%';
    s.top = (k.y - reach) / D.H * 100 + '%'; s.height = reach * 2 / D.H * 100 + '%';
    needsRedraw = true;
  }

  function samplePins() {
    if (!sample) sample = SS.reduce(EXAMPLE).letters.map(SS.pinOf);
    return sample;
  }

  function showMachine() {
    document.body.classList.add('made');
    if (narrow.matches) {
      try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (_) { window.scrollTo(0, 0); }
    }
    needsRedraw = true;
  }

  function say(msg) { statusEl.textContent = msg; }
  function steps() { return SS.stepsFor(S.pins.length); }
  function mod(a, n) { return ((a % n) + n) % n; }

  /* ================= making the sigil ================= */
  function submitSlip(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (S.phase === 'burning') return;
    SS.audio.ready();
    var r = SS.reduce(words.value);
    if (r.letters.length < 3) {
      say('The machine needs at least three different consonants. Add a few more words.');
      words.focus();
      return;
    }
    stopAll();
    isTyping = false;
    S.text = words.value;
    S.letters = r.letters;
    S.pins = r.letters.map(SS.pinOf);
    S.phase = 'making';
    controls.hidden = true; crankEl.hidden = true;
    canvas.setAttribute('aria-label', 'The machine is reducing your words and punching the strip');
    buildAnim(r);
    buildTrace();
    needsRedraw = true;
    if (calm.matches) { finish(); return; }
    say('Vowels and repeated letters fall away. Tap or press any key to skip ahead.');
    words.blur();
    showMachine();
  }
  $('slip').addEventListener('submit', submitSlip);

  words.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submitSlip();
    }
  });

  function fitSlipNow() {
    fitRaf = 0;
    var min = narrow.matches ? 68 : 68;
    words.style.height = min + 'px';
    var h = Math.max(min, Math.min(170, Math.ceil((words.scrollHeight - 2) / 34) * 34));
    words.style.height = h + 'px';
  }
  function fitSlip() {
    if (!fitRaf) fitRaf = requestAnimationFrame(fitSlipNow);
  }
  words.addEventListener('input', fitSlip);
  window.addEventListener('resize', function () {
    if (!isTyping) { fitSlip(); needsRedraw = true; }
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { fitSlip(); needsRedraw = true; });
  }
  words.addEventListener('focus', function () {
    isTyping = true;
    if (words.value === words.defaultValue) {
      try { words.select(); } catch (_) {}
    }
  });
  words.addEventListener('blur', function () {
    isTyping = false;
    needsRedraw = true;
  });

  var TAPE_Y = 52;
  function layoutWords(chars) {
    var size = 62, lines;
    for (;;) {
      lines = wrapWords(chars, size);
      if (lines.length * size * 1.12 <= 200 || size <= 28) break;
      size -= 2;
    }
    var lh = size * 1.12, h = lines.length * lh + 40, all = [];
    lines.forEach(function (line, row) {
      var w = line.reduce(function (s, c) { return s + c.w; }, 0), x = G.cx - w / 2;
      line.forEach(function (c) {
        c.x = x + c.w / 2; c.y = TAPE_Y + 20 + (row + 0.5) * lh; x += c.w;
        all.push(c);
      });
    });
    var top = TAPE_Y + h + 20, R = (720 - top - 14) / 2;
    return { chars: all, size: size, h: h, view: { s: R / 345, cy: top + R } };
  }
  function wrapWords(chars, size) {
    ctx.save();
    ctx.font = size + 'px ' + D.SERIF;
    var lines = [[]], width = 0, word = [], wordW = 0;
    function flush() {
      if (width + wordW > 820 && width > 0) { lines.push([]); width = 0; }
      word.forEach(function (c) {
        if (width + c.w > 820) { lines.push([]); width = 0; }
        lines[lines.length - 1].push(c); width += c.w;
      });
      word = []; wordW = 0;
    }
    chars.forEach(function (c) {
      var space = /\s/.test(c.ch);
      var item = { ch: space ? ' ' : c.ch, kind: c.kind };
      item.w = ctx.measureText(item.ch).width + 3;
      if (space) { flush(); lines[lines.length - 1].push(item); width += item.w; }
      else { word.push(item); wordW += item.w; }
    });
    flush();
    ctx.restore();
    return lines;
  }

  function buildAnim(r) {
    var L = r.letters.length;
    var tape = layoutWords(r.chars), chars = tape.chars;
    var order = { vowel: 0, repeat: 0 }, k = 0;
    chars.forEach(function (c) {
      if (c.kind === 'keep') c.k = k++;
      else if (c.kind === 'repeat') c.fall = 2.0 + Math.min(order.repeat++ * 0.07, 0.6);
      else c.fall = 0.9 + Math.min(order.vowel++ * 0.05, 0.6);
    });
    var a = { t: 0, chars: chars, tape: tape, cues: [] };
    a.fly = 3.8;
    a.arrive = function (i) { return a.fly + i * 0.24 + 0.5; };
    a.punch = a.arrive(L - 1) + 1.8;
    a.hole = function (i) { return a.punch + 0.7 + i * 0.34; };
    a.curl = a.hole(L - 1) + 0.7;
    a.light = a.curl + 2.4;
    a.end = a.light + 3.0;
    r.letters.forEach(function (_, i) {
      a.cues.push({ t: a.arrive(i), run: function () { SS.audio.clunk(0.35); } });
      a.cues.push({ t: a.hole(i), run: function () { SS.audio.clunk(1); } });
      a.cues.push({ t: a.light + 0.5 + i / (L - 1) * 1.6, run: function () { sound(i, 0); } });
    });
    a.cues.push({ t: a.punch, run: function () { say(L + ' letters remain: ' + S.letters.join(' ') + '. Each one punches a hole.'); } });
    a.cues.push({ t: a.curl, run: function () { say('The strip curls into a ring.'); } });
    anim = a;
  }

  function finish() {
    anim = null;
    S.phase = 'ready';
    pos = -0.5; target = null; playing = false; lit = {};
    controls.hidden = false; crankEl.hidden = false;
    showMachine();
    playBtn.textContent = 'Play';
    updateCrankAria(0);
    canvas.setAttribute('aria-label', 'Your sigil: a seal of ' + S.pins.length + ' holes on a paper ring, above the comb');
    say('Your sigil is ready. Turn the crank either way, or press Play.');
    needsRedraw = true;
  }

  function skippable(e) {
    return S.phase === 'making' && anim && anim.t > 0.15 && !drawer.open &&
      !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey &&
      ['Tab', 'Shift', 'Control', 'Alt', 'Meta'].indexOf(e.key) < 0;
  }
  document.addEventListener('keydown', function (e) { if (skippable(e)) { e.preventDefault(); finish(); } }, true);
  document.addEventListener('click', function (e) {
    if (skippable(e) && !e.target.closest('button, a, textarea, label')) finish();
  });

  /* ================= playing ================= */
  function sound(k, delay) {
    var pin = S.pins[k];
    SS.audio.note(SS.midi(pin, S.mode), delay);
    flex[pin] = 1;
    needsRedraw = true;
  }

  function moveTo(next) {
    var n = steps(), dir = next > pos ? 1 : -1, hits = [], i;
    if (next === pos) return;
    if (dir > 0) for (i = Math.floor(pos) + 1; i <= Math.floor(next); i++) hits.push(i);
    else for (i = Math.ceil(pos) - 1; i >= Math.ceil(next); i--) hits.push(i);
    crankAngle += (next - pos) / 4 * Math.PI * 2;
    pos = next;
    needsRedraw = true;
    hits.slice(-4).forEach(function (stepIdx, j) {
      var k = mod(stepIdx, n);
      if (k >= S.pins.length) return;
      sound(k, j * 0.035);
      var seg = dir > 0 ? k - 1 : k;
      if (seg >= 0 && seg < S.pins.length - 1) lit[seg] = 1;
      else if (seg === S.pins.length - 1) lit.end = 1;
      if (k === 0) lit.start = 1;
      updateCrankAria(k);
    });
  }

  function updateCrankAria(k) {
    crankEl.setAttribute('aria-valuemax', S.pins.length);
    crankEl.setAttribute('aria-valuenow', k + 1);
    crankEl.setAttribute('aria-valuetext', 'Hole ' + (k + 1) + ' of ' + S.pins.length + ', ' + SS.noteName(S.pins[k], S.mode));
  }

  function setPlaying(v) {
    playing = v; target = null;
    playBtn.textContent = v ? 'Stop' : 'Play';
    if (v) SS.audio.ready();
    needsRedraw = true;
  }
  function stopAll() { playing = false; target = null; playBtn.textContent = 'Play'; lit = {}; flex = []; cancelHold(); }

  function step(dir) {
    if (!S.pins) return;
    SS.audio.ready();
    setPlaying(false);
    var from = pos;
    var to = dir > 0 ? Math.floor(from + 1e-6) + 1 : Math.ceil(from - 1e-6) - 1;
    if (mod(to, steps()) >= S.pins.length) to += dir;
    target = to;
    needsRedraw = true;
  }

  playBtn.addEventListener('click', function () { setPlaying(!playing); });
  if (stepBackBtn) stepBackBtn.addEventListener('click', function () { step(-1); });
  if (stepFwdBtn) stepFwdBtn.addEventListener('click', function () { step(1); });
  tempo.addEventListener('input', function () { $('bpm').textContent = tempo.value; });
  Array.prototype.forEach.call(document.querySelectorAll('input[name=mode]'), function (r) {
    r.addEventListener('change', function () {
      S.mode = r.value;
      if (S.pins) { buildTrace(); buildCard(); }
      needsRedraw = true;
    });
  });

  crankEl.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); step(-1); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) setPlaying(!playing); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== ' ' || e.repeat || e.defaultPrevented || S.phase !== 'ready' || drawer.open) return;
    if (e.target.closest('button, a, input, textarea, [role=slider]')) return;
    e.preventDefault(); setPlaying(!playing);
  });

  var drag = null;
  function angleAt(e) {
    var r = crankEl.getBoundingClientRect();
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
  }
  crankEl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    SS.audio.ready();
    setPlaying(false);
    try { crankEl.focus({ preventScroll: true }); } catch (_) {}
    try { crankEl.setPointerCapture(e.pointerId); } catch (_) {}
    drag = { id: e.pointerId, a: angleAt(e) };
  });
  crankEl.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var a = angleAt(e), d = a - drag.a;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    drag.a = a;
    moveTo(pos + d / (Math.PI * 2) * 4);
    crankAngle = a;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) {
    crankEl.addEventListener(n, function () { drag = null; });
  });

  /* ================= burning ================= */
  var HOLD = 1200, hold = null, armed = 0;
  var fx = $('ashfx'), fxc = fx.getContext('2d'), slip = $('slip'), ash = null;

  function startHold() { if (S.phase === 'ready' && !hold) { SS.audio.ready(); hold = performance.now(); } }
  function cancelHold() { hold = null; burnBtn.firstElementChild.style.transform = 'scaleX(0)'; }
  burnBtn.addEventListener('pointerdown', function (e) { if (e.button === 0 || e.pointerType === 'touch') startHold(); });
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(function (n) { burnBtn.addEventListener(n, cancelHold); });
  burnBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  burnBtn.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) startHold(); } });
  burnBtn.addEventListener('keyup', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cancelHold(); } });
  burnBtn.addEventListener('click', function (e) {
    if (e.detail !== 0 || hold || S.phase !== 'ready') return;
    if (performance.now() - armed < 5000) burn();
    else { armed = performance.now(); say('Activate the burn button once more to burn the words.'); }
  });

  function burn() {
    cancelHold();
    S.text = null; S.letters = null; sample = null;
    words.defaultValue = ''; words.readOnly = true; words.blur();
    slip.classList.add('charring');
    buildTrace(); buildCard();
    S.phase = 'burning';
    controls.hidden = true;
    crankEl.hidden = true;
    say('Burning.');
    if (narrow.matches) {
      try { $('slipwrap').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'center' }); } catch (_) {}
    }
    ash = { t: 0, flakes: [], dur: calm.matches ? 0.01 : 2.8 };
    SS.audio.clunk(0.5);
  }

  function edge(p, x) {
    return 1 - p * 1.25 + 0.07 * Math.sin(x * 17 + p * 5) + 0.04 * Math.sin(x * 47) + 0.025 * Math.sin(x * 109 + p * 11);
  }

  function burnFrame(dt) {
    if (!ash) return;
    ash.t += dt;
    var p = D.clamp(ash.t / ash.dur), i;
    var w = slip.offsetWidth, h = slip.offsetHeight, dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var fw = Math.max(1, Math.round(fx.clientWidth * dpr));
    var fh = Math.max(1, Math.round(fx.clientHeight * dpr));
    if (fx.width !== fw || fx.height !== fh) { fx.width = fw; fx.height = fh; }
    fxc.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxc.clearRect(0, 0, fx.clientWidth, fx.clientHeight);
    var poly = ['0px 0px', w + 'px 0px'], line = [];
    for (i = 40; i >= 0; i--) {
      var y = Math.max(0, Math.min(h, edge(p, i / 40) * h));
      poly.push((w * i / 40) + 'px ' + y + 'px');
      line.push({ x: 30 + w * i / 40, y: 80 + y });
    }
    slip.style.clipPath = 'polygon(' + poly.join(',') + ')';
    if (p < 1) {
      fxc.lineJoin = 'round';
      [['rgba(30,14,6,.85)', 14], ['#e0662c', 5], ['#ffd58a', 1.5]].forEach(function (s) {
        fxc.strokeStyle = s[0]; fxc.lineWidth = s[1]; fxc.beginPath();
        line.forEach(function (q, j) { if (q.y > 81) { if (j) fxc.lineTo(q.x, q.y); else fxc.moveTo(q.x, q.y); } });
        fxc.stroke();
      });
      for (i = 0; i < 3 && !calm.matches; i++) {
        var q = line[Math.floor(Math.random() * line.length)];
        ash.flakes.push({ x: q.x, y: q.y, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 50, s: 1 + Math.random() * 4, life: 1, hot: Math.random() < 0.3 });
      }
    }
    ash.flakes.forEach(function (fl) {
      fl.life -= dt * 0.8; fl.x += (fl.vx + Math.sin(fl.y / 14) * 12) * dt; fl.y += fl.vy * dt;
      if (fl.life <= 0) return;
      fxc.globalAlpha = fl.life; fxc.fillStyle = fl.hot ? '#ff9a4a' : '#8b8178';
      fxc.fillRect(fl.x, fl.y, fl.s, fl.s * 0.7);
    });
    fxc.globalAlpha = 1;
    ash.flakes = ash.flakes.filter(function (fl) { return fl.life > 0; });
    if (p >= 1) {
      slip.style.visibility = 'hidden';
      words.value = '';
      if (!ash.done) {
        ash.done = true;
        S.phase = 'ready';
        controls.hidden = false; crankEl.hidden = false;
        burnBtn.hidden = true; $('burnhint').hidden = true;
        $('ashes').hidden = false;
        say('The words are gone. The seal and the tune remain.');
        try { playBtn.focus({ preventScroll: true }); } catch (_) {}
        showMachine();
        setPlaying(true);
      }
      if (!ash.flakes.length) ash = null;
    }
  }

  function restoreSlip() {
    ash = null;
    fxc.clearRect(0, 0, fx.width, fx.height);
    slip.style.clipPath = ''; slip.style.visibility = '';
    slip.classList.remove('charring'); words.readOnly = false; words.value = ''; fitSlip();
    $('ashes').hidden = true; burnBtn.hidden = false; $('burnhint').hidden = false;
  }

  $('again').addEventListener('click', function () {
    stopAll();
    S.phase = 'idle'; S.pins = null;
    controls.hidden = true; crankEl.hidden = true;
    restoreSlip();
    document.body.classList.remove('made');
    buildTrace(); $('card').textContent = '';
    canvas.setAttribute('aria-label', 'A brass letter wheel and a fifteen tooth comb, waiting for words');
    say('Your words stay on this page. Nothing is saved or sent.');
    needsRedraw = true;
    words.focus();
  });

  /* ================= drawer ================= */
  function el(tag, text, parent) {
    var e = document.createElement(tag);
    if (text !== undefined && text !== null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function buildTrace() {
    var box = $('trace');
    box.textContent = '';
    if (!S.pins) { el('p', 'Make a sigil and every letter will be traced here to its note.', box).className = 'hint'; return; }
    var burned = !S.letters;
    if (!burned) {
      el('h3', 'Your words, reduced', box);
      var p = el('p', null, box); p.className = 'struck';
      SS.reduce(S.text).chars.forEach(function (c) {
        if (c.kind === 'keep') el('b', c.ch, p);
        else if (c.kind === 'other') p.appendChild(document.createTextNode(c.ch));
        else el('s', c.ch, p);
      });
    }
    el('h3', burned ? 'The notes that remain' : 'Letter to note', box);
    var table = el('table', null, box), head = el('tr', null, el('thead', null, table));
    (burned ? ['Step', 'Note'] : ['Step', 'Letter', 'Number', 'Pin', 'Note']).forEach(function (h) { el('th', h, head); });
    var body = el('tbody', null, table);
    S.pins.forEach(function (pin, i) {
      var tr = el('tr', null, body);
      el('td', i + 1, tr);
      if (!burned) { el('td', S.letters[i], tr); el('td', SS.numberOf(S.letters[i]), tr); el('td', pin + 1, tr); }
      el('td', SS.noteName(pin, S.mode), tr);
    });
  }

  function openDrawer() {
    buildTrace();
    if (drawer.showModal) {
      try { drawer.showModal(); return; } catch (_) {}
    }
    drawer.setAttribute('open', '');
  }
  function closeDrawer() {
    if (drawer.close) {
      try { drawer.close(); return; } catch (_) {}
    }
    drawer.removeAttribute('open');
  }
  $('how').addEventListener('click', openDrawer);
  $('close').addEventListener('click', closeDrawer);
  drawer.addEventListener('click', function (e) {
    if (e.target !== drawer) return;
    var r = drawer.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDrawer();
  });

  /* ================= keepsakes: seal and notes only, never words ================= */
  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function pointList(pts) { return pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' '); }
  function modeName() { return S.mode.charAt(0).toUpperCase() + S.mode.slice(1); }

  function buildCard() {
    var card = $('card');
    card.textContent = '';
    if (!S.pins) return;
    el('h2', 'A sigil that sings', card);
    var ink = { fill: 'none', stroke: '#1b130c', 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    var seal = svg('svg', { viewBox: (G.cx - 360) + ' ' + (G.cy - 360) + ' 720 720', 'class': 'seal' }, card);
    var parts = SS.sealParts(SS.sealPoints(S.pins));
    svg('circle', { cx: G.cx, cy: G.cy, r: 352, fill: 'none', stroke: '#1b130c', 'stroke-width': 1.5 }, seal);
    svg('circle', Object.assign({ cx: parts.circle.x, cy: parts.circle.y, r: parts.circle.r }, ink), seal);
    svg('polyline', Object.assign({ points: pointList(parts.line) }, ink), seal);
    svg('polyline', Object.assign({ points: pointList(parts.bar) }, ink), seal);

    var n = steps(), stepW = 900 / n;
    var strip = svg('svg', { viewBox: '0 0 970 210', 'class': 'strip' }, card);
    svg('rect', { x: 46, y: 6, width: 918, height: 186, fill: 'none', stroke: '#1b130c', 'stroke-width': 1.5 }, strip);
    for (var i = 0; i < 15; i++) {
      var y = 183 - i * 12;
      svg('line', { x1: 52, x2: 958, y1: y, y2: y, stroke: '#998d7c', 'stroke-width': 0.6 }, strip);
      svg('text', { x: 40, y: y + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#1b130c' }, strip).textContent = SS.noteName(i, S.mode);
    }
    S.pins.forEach(function (pin, k) {
      var x = 55 + stepW * (k + 0.5);
      svg('circle', { cx: x, cy: 183 - pin * 12, r: 6, fill: 'none', stroke: '#1b130c', 'stroke-width': 3 }, strip);
      svg('text', { x: x, y: 207, 'text-anchor': 'middle', 'font-size': 11, fill: '#1b130c' }, strip).textContent = k + 1;
    });
    el('p', modeName() + ': ' + S.pins.map(function (p) { return SS.noteName(p, S.mode); }).join('  '), card);
    el('p', 'Keepsake strip. It may not fit a physical music box.', card);
    el('p', 'The Singing Sigil, by M4gickMan, Sovereign Magick Shop', card);
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }

  $('print').addEventListener('click', function () { setPlaying(false); buildCard(); window.print(); });
  window.addEventListener('beforeprint', function () {
    buildCard();
    if (!S.pins) el('p', 'Make a sigil first, then print its card.', $('card'));
  });

  $('png').addEventListener('click', function () {
    var c = document.createElement('canvas');
    c.width = c.height = 1600;
    var x = c.getContext('2d');
    x.fillStyle = '#EFE3C8'; x.fillRect(0, 0, 1600, 1600);
    x.scale(1600 / 760, 1600 / 760);
    x.translate(-(G.cx - 380), -(G.cy - 380));
    x.strokeStyle = '#2A1E14'; x.lineWidth = 2;
    x.beginPath(); x.arc(G.cx, G.cy, 356, 0, Math.PI * 2); x.stroke();
    D.seal(x, SS.sealPoints(S.pins), S.pins.length, '#2A1E14', 7);
    c.toBlob(function (b) {
      if (b) { download(b, 'sigil-seal.png'); say('Seal saved as sigil-seal.png.'); }
      else say('This browser could not make the image.');
    }, 'image/png');
  });

  $('wav').addEventListener('click', function () {
    var btn = this, mode = S.mode, midis = [];
    for (var i = 0; i < steps(); i++) midis.push(i < S.pins.length ? SS.midi(S.pins[i], mode) : null);
    btn.disabled = true;
    say('Winding the song onto a file.');
    SS.audio.renderWav(midis, 60 / +tempo.value).then(function (blob) {
      download(blob, 'sigil-song-' + mode + '.wav');
      say('Song saved as sigil-song-' + mode + '.wav, twice through the ring.');
    }).catch(function () {
      say('This browser could not render the sound file.');
    }).then(function () { btn.disabled = false; });
  });

  /* ================= frame ================= */
  function drawMaking(f) {
    var a = anim, t = a.t, L = S.pins.length, n = steps(), i;
    var tape = a.tape, small = tape.view, grow = D.inout((t - a.punch) / 0.7);
    var view = { s: D.lerp(small.s, D.REST.s, grow), cy: D.lerp(small.cy, D.REST.cy, grow) };
    if (t < a.curl + 0.6) {
      var wheelAlpha = D.lerp(0.6, 1, D.out((t - a.fly) / 1.2)) * (1 - D.clamp((t - a.curl) / 0.6));
      var active = -1;
      for (i = 0; i < L; i++) if (t >= a.hole(i) && t < a.curl) active = i;
      D.wheel(ctx, f, wheelAlpha, S.letters.map(function (l, j) {
        return { letter: l, pin: S.pins[j], drop: D.clamp((t - a.arrive(j)) / 0.45) };
      }), active, null, view);
    }
    if (t < a.punch) {
      var band = D.clamp(t / 0.4) * (1 - D.clamp((t - a.punch + 0.4) / 0.4));
      ctx.save(); ctx.globalAlpha = band;
      D.box(ctx, 76, TAPE_Y + 9, 860, tape.h, 3, 'rgba(0,0,0,.55)');
      D.box(ctx, 70, TAPE_Y, 860, tape.h, 3, '#efe3c8');
      ctx.restore();
      var mid = TAPE_Y + tape.h / 2;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      a.chars.forEach(function (c) {
        var alpha = D.clamp(t / 0.5), x = c.x, y = c.y, size = tape.size;
        ctx.save();
        if (c.kind === 'keep') {
          var g = D.inout((t - 2.9) / 0.8);
          x = D.lerp(c.x, G.cx + (c.k - (L - 1) / 2) * Math.min(56, 820 / L), g);
          y = D.lerp(c.y, mid, g);
          var fly = D.inout((t - a.fly - c.k * 0.24) / 0.5);
          if (fly >= 1) alpha = 0;
          var to = D.rimPos(SS.CONSONANTS.indexOf(c.ch), small);
          x = D.lerp(x, to.x, fly); y = D.lerp(y, to.y, fly);
          size = D.lerp(tape.size, D.letterSize() * small.s, fly);
          ctx.fillStyle = y < TAPE_Y + tape.h ? '#2a1e14' : '#ffe2a0';
          ctx.translate(x, y);
        } else {
          var fall = D.clamp((t - c.fall) / 0.75);
          alpha *= band * (1 - fall);
          ctx.fillStyle = c.kind !== 'other' && fall > 0 ? '#c2501f' : '#2a1e14';
          ctx.translate(x, y + fall * fall * 110);
          ctx.rotate(fall * (x > G.cx ? 0.9 : -0.9));
        }
        ctx.globalAlpha = alpha;
        ctx.font = size + 'px ' + D.SERIF;
        ctx.fillText(c.ch, 0, 0);
        if (c.kind === 'vowel' || c.kind === 'repeat') {
          if (t > c.fall - 0.25) {
            var q = D.clamp((t - c.fall + 0.25) / 0.2);
            ctx.strokeStyle = '#c2501f'; ctx.lineWidth = 2.5;
            var z = tape.size / 66;
            ctx.beginPath(); ctx.moveTo(-18 * z, 22 * z); ctx.lineTo((-18 + 36 * q) * z, (22 - 44 * q) * z); ctx.stroke();
          }
        }
        ctx.restore();
      });
    }
    if (t >= a.punch) {
      var e = D.inout((t - a.curl) / (a.light - a.curl));
      var punched = 0, jolt = 0;
      for (i = 0; i < L; i++) if (t >= a.hole(i)) { punched = i + 1; jolt = Math.max(0, 1 - (t - a.hole(i)) / 0.14); }
      var slide = (1 - D.out((t - a.punch) / 0.6)) * 1000;
      var lt = t - a.light;
      var dim = lt > 0 ? D.clamp(lt / 0.5) * (1 - D.clamp((lt - 2.3) / 0.7)) : 0;
      var holes = D.paper(ctx, f, e, n, S.pins, punched, { dx: slide, dy: jolt * 5, dim: dim, alpha: 1 - slide / 1000 });
      if (t < a.curl) {
        for (i = 0; i < L; i++) {
          var d = 1 - Math.abs(t - a.hole(i)) / 0.16;
          if (d > 0) { var h = D.flatHole(i, S.pins[i], n); D.punchTool(ctx, f, h.x, h.y, D.clamp(d * 1.6)); }
        }
      }
      if (lt > 0) {
        var pts = SS.sealPoints(S.pins);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        holes.forEach(function (h, j) {
          var v = D.clamp((lt - 0.3 - j / (L - 1) * 1.6) / 0.25) * (1 - D.clamp((lt - 2.3) / 0.7));
          D.ray(ctx, h, v);
          D.holeLight(ctx, h, v);
        });
        ctx.restore();
        var progress = D.clamp((lt - 0.5) / 1.6) * (L - 1);
        if (lt > 0.4) {
          var settle = D.clamp((lt - 2.3) / 0.7);
          ctx.globalAlpha = 1 - settle;
          D.seal(ctx, pts, progress, '#ffe6ac', 7, '#ff9a3c');
          ctx.globalAlpha = settle;
          D.seal(ctx, pts, L, '#2a1e14', 5);
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  function drawReady(f) {
    var n = steps(), L = S.pins.length, pts = SS.sealPoints(S.pins);
    var holes = D.paper(ctx, f, 1, n, S.pins, L, {});
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    holes.forEach(function (h) { D.holeLight(ctx, h, 0.2 * f); });
    ctx.restore();
    D.seal(ctx, pts, L, '#2a1e14', 5);
    D.litStrokes(ctx, pts, lit);
    var u = mod(pos, n), k = Math.floor(u), frac = u - k;
    if (pos !== -0.5) {
      if (k < L - 1) D.bead(ctx, { x: D.lerp(pts[k].x, pts[k + 1].x, frac), y: D.lerp(pts[k].y, pts[k + 1].y, frac) }, 1);
      else if (k === L - 1) D.bead(ctx, pts[k], 1 - frac);
    }
  }

  var lastDrawStamp = 0;

  function frame(stamp) {
    var dt = Math.min((stamp - last) / 1000, 0.05);
    last = stamp; now += dt;

    if (hold) {
      var h = (performance.now() - hold) / HOLD;
      burnBtn.firstElementChild.style.transform = 'scaleX(' + Math.min(1, h) + ')';
      if (h >= 1) burn();
    }
    burnFrame(dt);

    // Pause heavy canvas redraws and buffer resizes while typing in the intention field
    // (eliminates Firefox WebRender / mobile soft-keyboard GPU compositor crashes).
    if (isTyping && !anim && !playing && !ash && !needsRedraw) {
      requestAnimationFrame(frame);
      return;
    }

    // Throttle idle candle flicker to ~20 FPS when nothing is moving, full 60 FPS during play/anim/drag.
    var activeMotion = !!(anim || playing || drag || target !== null || ash || Object.keys(lit).length > 0);
    if (!activeMotion && !needsRedraw && (stamp - lastDrawStamp) < 50) {
      requestAnimationFrame(frame);
      return;
    }
    lastDrawStamp = stamp;
    needsRedraw = false;

    if (!isTyping) {
      applyLayout();
      var size = canvas.clientWidth;
      if (size > 0) {
        var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        var px = Math.min(1600, Math.round(size * dpr));
        var py = Math.round(px * D.H / D.W);
        if (px > 0 && py > 0 && (canvas.width !== px || canvas.height !== py)) {
          canvas.width = px;
          canvas.height = py;
        }
        D.unit = size / D.W || 1;
      }
    }
    if (!canvas.width || !canvas.height) {
      requestAnimationFrame(frame);
      return;
    }

    ctx.setTransform(canvas.width / D.W, 0, 0, canvas.width / D.W, 0, 0);
    ctx.clearRect(0, 0, D.W, D.H);

    if (anim && !frozen) {
      anim.t += dt;
      anim.cues.forEach(function (q) { if (!q.done && anim && anim.t >= q.t) { q.done = true; q.run(); } });
      if (anim && anim.t >= anim.end) finish();
    }
    if (S.pins && S.phase !== 'making' && !frozen) {
      if (playing) moveTo(pos + dt * tempo.value / 60);
      else if (target !== null) {
        var d = target - pos;
        if (Math.abs(d) < 0.02) { moveTo(target); target = null; }
        else moveTo(pos + d * Math.min(1, dt * 16));
      }
    }
    if (!frozen) {
      Object.keys(lit).forEach(function (k) { lit[k] -= dt / 1.3; if (lit[k] <= 0) delete lit[k]; });
      for (var i = 0; i < 15; i++) flex[i] = Math.max(0, (flex[i] || 0) - dt / 0.7);
    }

    var f = calm.matches ? 1 : 1 + 0.05 * Math.sin(now * 7.1) + 0.035 * Math.sin(now * 13.7) + 0.02 * Math.sin(now * 3.3);
    var ghost = S.pins ? null : samplePins();
    D.bed(ctx, f, crankAngle, ghost, flex, S.mode, now);
    if (anim) drawMaking(f);
    else if (S.pins) drawReady(f);
    else D.wheel(ctx, f, 1, [], -1, ghost);
    D.light(ctx, f);
    D.candle(ctx, f, now);
    D.crank(ctx, f, crankAngle, !!S.pins && !anim);

    requestAnimationFrame(frame);
  }

  words.value = words.defaultValue;
  S.mode = document.querySelector('input[name=mode]:checked').value;
  $('bpm').textContent = tempo.value;
  buildTrace();
  fitSlipNow();
  applyLayout();
  requestAnimationFrame(frame);
})();
