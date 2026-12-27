/* The Singing Sigil — UI wiring, press-and-hold Burn, keyboard controls, drawer & exports. */
(function (global) {
  'use strict';

  var Core = global.SingingSigilCore;
  var Audio = global.SingingSigilAudio;
  var MachineApi = global.SingingSigilMachine;

  var inputEl = document.getElementById('intention-input');
  var makeBtn = document.getElementById('make-btn');
  var burnBtn = document.getElementById('burn-btn');
  var burnFill = document.getElementById('burn-fill');
  var slipCard = document.getElementById('slip-card');
  var statusEl = document.getElementById('status-msg');
  var playBtn = document.getElementById('play-btn');
  var stepBackBtn = document.getElementById('step-back-btn');
  var stepFwdBtn = document.getElementById('step-fwd-btn');
  var tempoEl = document.getElementById('tempo-slider');
  var tempoVal = document.getElementById('tempo-val');
  var pngBtn = document.getElementById('png-btn');
  var wavBtn = document.getElementById('wav-btn');
  var printBtn = document.getElementById('print-btn');
  var drawerBtn = document.getElementById('drawer-btn');
  var drawerClose = document.getElementById('drawer-close');
  var drawer = document.getElementById('drawer');
  var backdrop = document.getElementById('drawer-backdrop');
  var reducedBox = document.getElementById('reduced-box');
  var reducedWrap = document.getElementById('reduced-wrap');
  var noteTableBody = document.getElementById('note-table-body');
  var machineFrame = document.getElementById('machine-frame');
  var canvas = document.getElementById('machine-canvas');

  var currentTuning = 'major';
  var currentBpm = 112;
  var burned = false;

  var machine = MachineApi.createMachine(canvas, {
    onInteract: function () { Audio.ensureContext(); },
    onNote: function (step, note) {
      Audio.playNote(note.freq, 0.85);
      statusEl.textContent = 'Step ' + step.step + ' · Pin ' + step.pin + ' · ' + note.name;
    },
    onPlayChange: function (p) {
      playBtn.textContent = p ? 'Pause' : 'Play';
    }
  });

  function renderDrawer() {
    var st = machine.getState();
    var data = st.data;
    if (burned) {
      reducedWrap.style.display = 'none';
    } else {
      reducedWrap.style.display = 'block';
      reducedBox.innerHTML = '';
      data.chars.forEach(function (c) {
        var span = document.createElement('span');
        if (c.status === 'space') {
          span.className = 'glyph';
          span.innerHTML = '&nbsp;';
        } else if (c.status === 'keep') {
          span.className = 'glyph keep';
          span.textContent = c.ch;
        } else {
          span.className = 'glyph struck';
          span.textContent = c.ch;
        }
        reducedBox.appendChild(span);
      });
    }

    noteTableBody.innerHTML = '';
    data.steps.forEach(function (s) {
      var note = Core.noteForPin(s.pin, currentTuning);
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + s.step + '</td>' +
        '<td>' + (burned ? '—' : s.letter) + '</td>' +
        '<td>' + (burned ? '—' : s.number) + '</td>' +
        '<td>' + s.pin + '</td>' +
        '<td><strong>' + note.name + '</strong></td>';
      noteTableBody.appendChild(tr);
    });
  }

  function makeSigil(isExample) {
    Audio.ensureContext();
    var val = inputEl.value.trim();
    var res = Core.reduceIntention(val);
    if (!res.valid) {
      statusEl.textContent = 'Write a few more words (at least 3 surviving consonants).';
      return;
    }
    burned = false;
    slipCard.classList.remove('burned');
    inputEl.disabled = false;
    burnBtn.disabled = false;
    machine.setIntention(res, isExample);
    renderDrawer();

    // Audible punch clunks for the first few holes
    for (var i = 0; i < Math.min(res.steps.length, 6); i++) {
      setTimeout(function () { Audio.playPunch(); }, i * 85);
    }
    statusEl.textContent = res.steps.length + ' holes punched (' + res.ringSteps + '-step ring). Drag the crank or press Play.';
  }

  makeBtn.addEventListener('click', function () { makeSigil(false); });
  inputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); makeSigil(false); }
  });

  // Tuning buttons
  document.querySelectorAll('[data-tuning]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      Audio.ensureContext();
      currentTuning = btn.getAttribute('data-tuning');
      document.querySelectorAll('[data-tuning]').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      machine.setTuning(currentTuning);
      renderDrawer();
      statusEl.textContent = 'Tuning switched to ' + Core.TUNINGS[currentTuning].label + '. Holes and seal stay unchanged.';
    });
  });

  // Play / Pause / Step / Tempo
  function togglePlay() {
    Audio.ensureContext();
    var next = !machine.isPlaying();
    machine.setPlaying(next);
    playBtn.textContent = next ? 'Pause' : 'Play';
  }
  playBtn.addEventListener('click', togglePlay);
  stepBackBtn.addEventListener('click', function () { Audio.ensureContext(); machine.setPlaying(false); playBtn.textContent = 'Play'; machine.stepBy(-1); });
  stepFwdBtn.addEventListener('click', function () { Audio.ensureContext(); machine.setPlaying(false); playBtn.textContent = 'Play'; machine.stepBy(1); });

  tempoEl.addEventListener('input', function () {
    currentBpm = Number(tempoEl.value);
    tempoVal.textContent = currentBpm + ' BPM';
    machine.setBpm(currentBpm);
  });

  // Keyboard shortcuts (Space = play/pause, Left/Right = step crank)
  window.addEventListener('keydown', function (e) {
    if (document.activeElement === inputEl) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); Audio.ensureContext(); machine.stepBy(1); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); Audio.ensureContext(); machine.stepBy(-1); }
  });

  // Deliberate press-and-hold Burn (clears words from input, memory, and drawer)
  var burnTimer = null;
  var burnStart = 0;
  var BURN_MS = 900;

  function startBurn() {
    if (burned || burnBtn.disabled) return;
    Audio.ensureContext();
    burnStart = performance.now();
    burnTimer = setInterval(function () {
      var pct = Math.min(1, (performance.now() - burnStart) / BURN_MS);
      burnFill.style.width = (pct * 100) + '%';
      if (pct >= 1) {
        cancelBurn();
        executeBurn();
      }
    }, 24);
  }
  function cancelBurn() {
    if (burnTimer) { clearInterval(burnTimer); burnTimer = null; }
    burnFill.style.width = '0%';
  }
  function executeBurn() {
    burned = true;
    Audio.playBurn();
    inputEl.value = '';
    inputEl.placeholder = 'Words burned to ash. Only the seal and tune remain.';
    inputEl.disabled = true;
    burnBtn.disabled = true;
    slipCard.classList.add('burned');
    machine.markBurned();
    renderDrawer();
    statusEl.textContent = 'Intention burned and cleared from memory. The seal and tune remain.';
  }

  burnBtn.addEventListener('pointerdown', startBurn);
  burnBtn.addEventListener('pointerup', cancelBurn);
  burnBtn.addEventListener('pointerleave', cancelBurn);
  burnBtn.addEventListener('pointercancel', cancelBurn);

  // Drawer open/close
  function setDrawer(open) {
    drawer.classList.toggle('open', open);
    backdrop.classList.toggle('open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
  }
  drawerBtn.addEventListener('click', function () { setDrawer(true); });
  drawerClose.addEventListener('click', function () { setDrawer(false); });
  backdrop.addEventListener('click', function () { setDrawer(false); });

  // Keepsake Exports (PNG, WAV, 1-page Print Card) — zero intention words!
  pngBtn.addEventListener('click', function () {
    var url = machine.exportSealPngDataUrl();
    var a = document.createElement('a');
    a.href = url;
    a.download = 'singing-sigil-seal.png';
    a.click();
    statusEl.textContent = 'Saved singing-sigil-seal.png (1200x1200).';
  });

  wavBtn.addEventListener('click', function () {
    var st = machine.getState();
    var blob = Core.renderWavBlob(st.data.steps, st.data.ringSteps, currentTuning, currentBpm);
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'singing-sigil-' + currentTuning + '.wav';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    statusEl.textContent = 'Saved singing-sigil-' + currentTuning + '.wav.';
  });

  printBtn.addEventListener('click', function () {
    var st = machine.getState();
    var notes = st.data.steps.map(function (s) { return Core.noteForPin(s.pin, currentTuning).name; }).join('  ·  ');
    document.getElementById('print-img').src = machine.exportSealPngDataUrl();
    document.getElementById('print-meta').textContent = 'Tuning: ' + Core.TUNINGS[currentTuning].label + '  ·  ' + st.data.steps.length + ' notes  ·  ' + currentBpm + ' BPM';
    document.getElementById('print-notes').textContent = notes;
    window.print();
  });

  // Gentle pseudo-3D table tilt towards pointer (respects reduced-motion, holds still during crank drag)
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reducedMotion) {
    window.addEventListener('pointermove', function (e) {
      if (machine.getState().dragging || window.innerWidth <= 920) {
        machineFrame.style.transform = 'none';
        return;
      }
      var rx = ((e.clientY / window.innerHeight) - 0.5) * -4.5;
      var ry = ((e.clientX / window.innerWidth) - 0.5) * 4.5;
      machineFrame.style.transform = 'rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
    });
  }

  // Initial render of default example
  renderDrawer();
})(window);
