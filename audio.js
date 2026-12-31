/* All sound is synthesised here. The same pluck serves the live comb and the saved WAV. */
(function () {
  'use strict';
  var live = null, bus = null;
  var AC = window.AudioContext || window.webkitAudioContext;
  var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

  function noiseBuffer(ac, seconds, decay) {
    var n = Math.max(1, Math.floor(ac.sampleRate * seconds));
    var buf = ac.createBuffer(1, n, ac.sampleRate);
    var d = buf.getChannelData(0), seed = 7;
    for (var i = 0; i < n; i++) {
      seed = (seed * 16807) % 2147483647;
      d[i] = (seed / 1073741823.5 - 1) * Math.pow(1 - i / n, decay);
    }
    return buf;
  }

  // A small wooden box: dry signal plus a short synthetic reflection.
  function chain(ac) {
    var input = ac.createGain(), master = ac.createGain(), wet = ac.createGain();
    var room = ac.createConvolver(), comp = ac.createDynamicsCompressor();
    room.buffer = noiseBuffer(ac, 0.9, 3.5);
    wet.gain.value = 0.16;
    master.gain.value = 0.75;
    input.connect(master);
    input.connect(room); room.connect(wet); wet.connect(master);
    master.connect(comp); comp.connect(ac.destination);
    return input;
  }

  function partial(ac, out, type, freq, when, level, decay) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(level, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    o.connect(g); g.connect(out);
    o.start(when); o.stop(when + decay + 0.02);
  }

  function pluck(ac, out, midi, when) {
    var f = 440 * Math.pow(2, (midi - 69) / 12);
    partial(ac, out, 'sine', f, when, 0.34, 2.4);
    partial(ac, out, 'sine', f * 2.003, when, 0.05, 1.1);
    partial(ac, out, 'sine', f * 6.27, when, 0.07, 0.16);
  }

  function ready() {
    if (!AC) return false;
    try {
      if (!live) { live = new AC(); bus = chain(live); }
      if (live.state === 'suspended' && live.resume) {
        var p = live.resume();
        if (p && p.catch) p.catch(function () {});
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function note(midi, delay) {
    if (!ready()) return;
    try { pluck(live, bus, midi, live.currentTime + 0.005 + (delay || 0)); } catch (_) {}
  }

  function clunk(level) {
    if (!ready()) return;
    try {
      var t = live.currentTime + 0.005, k = level || 1;
      var src = live.createBufferSource(), lp = live.createBiquadFilter(), g = live.createGain();
      src.buffer = noiseBuffer(live, 0.07, 2);
      lp.type = 'lowpass'; lp.frequency.value = 1400;
      g.gain.value = 0.5 * k;
      src.connect(lp); lp.connect(g); g.connect(bus); src.start(t);
      partial(live, bus, 'triangle', 92, t, 0.35 * k, 0.13);
    } catch (_) {}
  }

  function encodeWav(samples, rate) {
    var view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    function str(at, s) { for (var i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    str(36, 'data'); view.setUint32(40, samples.length * 2, true);
    for (var i = 0; i < samples.length; i++) {
      var s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, s < 0 ? s * 32768 : s * 32767, true);
    }
    return new Blob([view], { type: 'audio/wav' });
  }

  // Pure-JS PCM fallback if OfflineAudioContext is unavailable or blocked.
  function renderWavFallback(midis, stepSeconds) {
    var rate = 44100, passes = 2;
    var totalSec = midis.length * passes * stepSeconds + 2.4;
    var numSamples = Math.ceil(totalSec * rate);
    var mix = new Float32Array(numSamples);
    var twoPi = Math.PI * 2;
    for (var p = 0; p < passes; p++) {
      for (var idx = 0; idx < midis.length; idx++) {
        var m = midis[idx];
        if (m === null) continue;
        var f = 440 * Math.pow(2, (m - 69) / 12);
        var start = Math.floor((0.05 + (p * midis.length + idx) * stepSeconds) * rate);
        var dur = Math.floor(2.2 * rate);
        for (var i = 0; i < dur && start + i < numSamples; i++) {
          var t = i / rate;
          var atk = t < 0.004 ? t / 0.004 : 1;
          var s = Math.sin(twoPi * f * t) * Math.exp(-t * 2.5) * 0.34 +
                  Math.sin(twoPi * f * 2.003 * t) * Math.exp(-t * 5.0) * 0.05 +
                  Math.sin(twoPi * f * 6.27 * t) * Math.exp(-t * 24.0) * 0.07;
          mix[start + i] += s * atk;
        }
      }
    }
    var peak = 0.001;
    for (var k = 0; k < numSamples; k++) { var a = Math.abs(mix[k]); if (a > peak) peak = a; }
    var gain = peak > 0.9 ? 0.9 / peak : 1;
    for (var j = 0; j < numSamples; j++) mix[j] *= gain;
    return Promise.resolve(encodeWav(mix, rate));
  }

  function renderWav(midis, stepSeconds) {
    if (!OAC) return renderWavFallback(midis, stepSeconds);
    try {
      var rate = 44100, passes = 2;
      var length = midis.length * passes * stepSeconds + 3;
      var ac = new OAC(1, Math.ceil(length * rate), rate), out = chain(ac);
      for (var p = 0; p < passes; p++) {
        midis.forEach(function (m, i) {
          if (m !== null) pluck(ac, out, m, 0.05 + (p * midis.length + i) * stepSeconds);
        });
      }
      return new Promise(function (resolve) {
        var settled = false;
        function finish(buf) {
          if (settled) return;
          settled = true;
          resolve(encodeWav(buf.getChannelData(0), rate));
        }
        ac.oncomplete = function (e) { finish(e.renderedBuffer); };
        var r = ac.startRendering();
        if (r && r.then) {
          r.then(finish, function () {
            if (!settled) { settled = true; renderWavFallback(midis, stepSeconds).then(resolve); }
          });
        }
      });
    } catch (_) {
      return renderWavFallback(midis, stepSeconds);
    }
  }

  SS.audio = { ready: ready, note: note, clunk: clunk, renderWav: renderWav };
})();
