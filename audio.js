/* The Singing Sigil — Web Audio metallic music-box tine synthesizer & mechanical punch clunk. */
(function (global) {
  'use strict';

  var ctx = null;
  var master = null;

  function ensureContext() {
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.65;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  /** Synthesizes a single steel music-box tine pluck (fundamental + bell overtones). */
  function playNote(freq, velocity) {
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    var v = Math.max(0.15, Math.min(1, velocity || 0.8));

    var out = c.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.linearRampToValueAtTime(0.42 * v, now + 0.004);
    out.gain.exponentialRampToValueAtTime(0.0008, now + 2.0);
    out.connect(master);

    // Fundamental
    var o1 = c.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, now);
    o1.connect(out);
    o1.start(now);
    o1.stop(now + 2.05);

    // Harmonic 2x (warm brass body)
    var g2 = c.createGain();
    g2.gain.setValueAtTime(0.16 * v, now);
    g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.75);
    var o2 = c.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2.0, now);
    o2.connect(g2);
    g2.connect(master);
    o2.start(now);
    o2.stop(now + 0.8);

    // Metallic tine ping (~2.756x inharmonic cantilever mode)
    var g3 = c.createGain();
    g3.gain.setValueAtTime(0.12 * v, now);
    g3.gain.exponentialRampToValueAtTime(0.0004, now + 0.24);
    var o3 = c.createOscillator();
    o3.type = 'triangle';
    o3.frequency.setValueAtTime(freq * 2.756, now);
    o3.connect(g3);
    g3.connect(master);
    o3.start(now);
    o3.stop(now + 0.26);
  }

  /** Synthesizes a tactile paper-punch clunk during the punching animation. */
  function playPunch() {
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(210, now);
    o.frequency.exponentialRampToValueAtTime(68, now + 0.055);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    o.connect(g);
    g.connect(master);
    o.start(now);
    o.stop(now + 0.065);
  }

  /** Soft ember crackle when burning the intention slip. */
  function playBurn() {
    var c = ensureContext();
    if (!c) return;
    var dur = 0.9;
    var buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < d.length; i++) {
      var env = Math.sin((i / d.length) * Math.PI);
      d[i] = (Math.random() * 2 - 1) * env * 0.22;
    }
    var src = c.createBufferSource();
    src.buffer = buf;
    var flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1400;
    flt.Q.value = 1.4;
    src.connect(flt);
    flt.connect(master);
    src.start();
  }

  global.SingingSigilAudio = {
    ensureContext: ensureContext,
    playNote: playNote,
    playPunch: playPunch,
    playBurn: playBurn
  };
})(window);
