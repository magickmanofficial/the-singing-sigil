/* The rules of the machine: letters, pins, notes and the geometry of the seal. */
(function () {
  'use strict';
  var CONSONANTS = 'BCDFGHJKLMNPQRSTVWXYZ';
  var NATURALS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  var SCALES = {
    major:    [0, 2, 4, 5, 7, 9, 11],
    dorian:   [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10]
  };
  var MAJOR = SCALES.major;

  // Every typed character, marked kept, vowel, repeat or other.
  function reduce(text) {
    var clean = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    var seen = {}, letters = [];
    var chars = Array.from(clean).map(function (ch) {
      var kind = 'other';
      if (/^[AEIOU]$/.test(ch)) kind = 'vowel';
      else if (CONSONANTS.indexOf(ch) >= 0) {
        kind = seen[ch] ? 'repeat' : 'keep';
        if (!seen[ch]) { seen[ch] = true; letters.push(ch); }
      }
      return { ch: ch, kind: kind };
    });
    return { chars: chars, letters: letters };
  }

  function numberOf(letter) { return CONSONANTS.indexOf(letter) + 1; }
  function pinOf(letter) { return (numberOf(letter) - 1) % 15; }

  function midi(pin, mode) { return 60 + 12 * Math.floor(pin / 7) + SCALES[mode][pin % 7]; }
  function noteName(pin, mode) {
    var d = pin % 7;
    var flat = SCALES[mode][d] < MAJOR[d] ? '♭' : '';
    return NATURALS[d] + flat + (4 + Math.floor(pin / 7));
  }

  // Ring geometry in the machine's 1000 x 1000 space.
  var G = { cx: 500, cy: 385, rIn: 95, rOut: 305 };

  function stepsFor(count) { return count % 2 ? count : count + 1; }

  function sealPoints(pins) {
    var n = stepsFor(pins.length);
    return pins.map(function (p, k) {
      var a = k / n * Math.PI * 4 - Math.PI / 2;
      var r = G.rIn + p / 14 * (G.rOut - G.rIn);
      return { x: G.cx + r * Math.cos(a), y: G.cy + r * Math.sin(a) };
    });
  }

  // The start circle, the line (trimmed to the circle's edge) and the end crossbar.
  function sealParts(pts) {
    var R = 14, a = pts[0], b = pts[1];
    var d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    var first = { x: a.x + (b.x - a.x) / d * R, y: a.y + (b.y - a.y) / d * R };
    var z = pts[pts.length - 1], y = pts[pts.length - 2];
    var e = Math.hypot(z.x - y.x, z.y - y.y) || 1;
    var nx = -(z.y - y.y) / e * 22, ny = (z.x - y.x) / e * 22;
    return {
      circle: { x: a.x, y: a.y, r: R },
      line: [first].concat(pts.slice(1)),
      bar: [{ x: z.x + nx, y: z.y + ny }, { x: z.x - nx, y: z.y - ny }]
    };
  }

  window.SS = {
    CONSONANTS: CONSONANTS, G: G,
    reduce: reduce, numberOf: numberOf, pinOf: pinOf, midi: midi, noteName: noteName,
    stepsFor: stepsFor, sealPoints: sealPoints, sealParts: sealParts
  };
})();
