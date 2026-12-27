/* The Singing Sigil — Core deterministic math, tunings, ring geometry, and WAV encoder.
   Plain global script (no ES modules) so index.html works by double-click over file:// offline. */
(function (global) {
  'use strict';

  var CONSONANTS = 'BCDFGHJKLMNPQRSTVWXYZ'; // 21 consonants, Y counts as consonant
  var VOWELS = { A: 1, E: 1, I: 1, O: 1, U: 1 };

  // 15 comb teeth: C4 to C6 (two octaves)
  var TUNINGS = {
    major: {
      label: 'Major',
      desc: 'Natural two-octave comb (C4 to C6)',
      notes: ['C4','D4','E4','F4','G4','A4','B4','C5','D5','E5','F5','G5','A5','B5','C6'],
      midi:  [60,  62,  64,  65,  67,  69,  71,  72,  74,  76,  77,  79,  81,  83,  84]
    },
    dorian: {
      label: 'Dorian',
      desc: 'Lowers E and B (Eb, Bb)',
      notes: ['C4','D4','Eb4','F4','G4','A4','Bb4','C5','D5','Eb5','F5','G5','A5','Bb5','C6'],
      midi:  [60,  62,  63,   65,  67,  69,  70,   72,  74,  75,   77,  79,  81,  82,   84]
    },
    phrygian: {
      label: 'Phrygian',
      desc: 'Lowers D, E, A and B (Db, Eb, Ab, Bb)',
      notes: ['C4','Db4','Eb4','F4','G4','Ab4','Bb4','C5','Db5','Eb5','F5','G5','Ab5','Bb5','C6'],
      midi:  [60,  61,   63,   65,  67,  68,   70,   72,  73,   75,   77,  79,  80,   82,   84]
    }
  };

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function normalizeText(raw) {
    return String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
  }

  /**
   * Reduces intention text using one common sigil method:
   * remove A E I O U, then repeated consonants (keeping first occurrence). Y counts as consonant.
   */
  function reduceIntention(raw) {
    var clean = normalizeText(raw);
    var seen = {};
    var chars = [];
    var survivors = [];

    for (var i = 0; i < clean.length; i++) {
      var ch = clean[i];
      if (!/[A-Z]/.test(ch)) {
        chars.push({ ch: ch, status: 'space' });
        continue;
      }
      if (VOWELS[ch]) {
        chars.push({ ch: ch, status: 'vowel' });
      } else if (seen[ch]) {
        chars.push({ ch: ch, status: 'repeat' });
      } else {
        seen[ch] = true;
        chars.push({ ch: ch, status: 'keep' });
        survivors.push(ch);
      }
    }

    var steps = survivors.map(function (letter, idx) {
      var num = CONSONANTS.indexOf(letter) + 1; // B=1 .. Z=21
      var pin = ((num - 1) % 15) + 1;           // 1 .. 15
      return {
        step: idx + 1,
        letter: letter,
        number: num,
        pin: pin
      };
    });

    // N = letter count rounded up to odd (even count adds one rest step so the 720-deg loop crosses cleanly)
    var count = steps.length;
    var ringSteps = count % 2 === 0 ? count + 1 : count;

    return {
      raw: raw,
      chars: chars,
      survivors: survivors,
      steps: steps,
      ringSteps: ringSteps,
      hasRest: count > 0 && count % 2 === 0,
      valid: count >= 3
    };
  }

  function noteForPin(pin, tuningKey) {
    var t = TUNINGS[tuningKey] || TUNINGS.major;
    var idx = Math.max(0, Math.min(14, pin - 1));
    return {
      name: t.notes[idx],
      midi: t.midi[idx],
      freq: midiToFreq(t.midi[idx]),
      index: idx
    };
  }

  /**
   * Computes hole coordinates on the ring (0..1 normalized space around center 0,0).
   * Hole k sits at angle k * 720 deg / N (winding twice around the ring so strokes cross).
   * Low notes sit near the centre (r=0.28), high notes near the rim (r=0.84).
   */
  function ringGeometry(steps, ringSteps) {
    var N = Math.max(3, ringSteps || steps.length);
    return steps.map(function (s, k) {
      var angleDeg = (k * 720) / N - 90;
      var rad = (angleDeg * Math.PI) / 180;
      var normPin = (s.pin - 1) / 14; // 0..1
      var r = 0.28 + normPin * 0.56;
      return {
        step: s.step,
        pin: s.pin,
        letter: s.letter,
        angle: rad,
        r: r,
        nx: Math.cos(rad) * r,
        ny: Math.sin(rad) * r
      };
    });
  }

  /**
   * Offline PCM 16-bit WAV renderer using the exact same metallic music-box tine synthesis
   * as the live player (2 loops so it feels complete and hummable).
   */
  function renderWavBlob(steps, ringSteps, tuningKey, bpm) {
    var sampleRate = 44100;
    var stepSec = 60 / Math.max(40, Math.min(220, bpm || 112));
    var loops = 2;
    var totalSteps = ringSteps * loops;
    var tailSec = 2.2;
    var totalSec = totalSteps * stepSec + tailSec;
    var numSamples = Math.ceil(totalSec * sampleRate);
    var mix = new Float32Array(numSamples);

    for (var loop = 0; loop < loops; loop++) {
      for (var k = 0; k < steps.length; k++) {
        var note = noteForPin(steps[k].pin, tuningKey);
        var f = note.freq;
        var startSample = Math.floor((loop * ringSteps + k) * stepSec * sampleRate);
        var durSamples = Math.floor(2.1 * sampleRate);
        var twoPi = Math.PI * 2;
        for (var i = 0; i < durSamples && startSample + i < numSamples; i++) {
          var t = i / sampleRate;
          var attack = t < 0.004 ? t / 0.004 : 1;
          var env1 = Math.exp(-t * 2.6);
          var env2 = Math.exp(-t * 6.5);
          var env3 = Math.exp(-t * 14.0);
          var pluck = Math.exp(-t * 55.0) * Math.sin(twoPi * f * 6.27 * t) * 0.14;
          var sample =
            Math.sin(twoPi * f * t) * env1 * 0.58 +
            Math.sin(twoPi * f * 2.0 * t) * env2 * 0.18 +
            Math.sin(twoPi * f * 2.756 * t) * env3 * 0.14 +
            pluck;
          mix[startSample + i] += sample * attack * 0.42;
        }
      }
    }

    // Soft limiter / normalize
    var peak = 0.001;
    for (var p = 0; p < numSamples; p++) {
      var a = Math.abs(mix[p]);
      if (a > peak) peak = a;
    }
    var gain = peak > 0.92 ? 0.92 / peak : 1.0;

    var buffer = new ArrayBuffer(44 + numSamples * 2);
    var view = new DataView(buffer);
    function writeStr(off, str) {
      for (var j = 0; j < str.length; j++) view.setUint8(off + j, str.charCodeAt(j));
    }
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    var offset = 44;
    for (var s = 0; s < numSamples; s++) {
      var val = Math.max(-1, Math.min(1, mix[s] * gain));
      view.setInt16(offset, val < 0 ? val * 0x8000 : val * 0x7fff, true);
      offset += 2;
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  global.SingingSigilCore = {
    CONSONANTS: CONSONANTS,
    TUNINGS: TUNINGS,
    reduceIntention: reduceIntention,
    noteForPin: noteForPin,
    ringGeometry: ringGeometry,
    renderWavBlob: renderWavBlob
  };
})(window);
