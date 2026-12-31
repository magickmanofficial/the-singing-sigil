/* Draws the whole machine on one transparent canvas. Two cases share the same parts:
   wide (candle niche over the crank, in a bay on the right) and tall (both under the comb, for phones).
   The page behind supplies the table and the far candlelight. */
(function () {
  'use strict';
  var G = SS.G, TAU = Math.PI * 2;
  var SERIF = '"Instrument Serif", Georgia, serif';
  var SANS = '"Plus Jakarta Sans", "Segoe UI", sans-serif';
  var RM = (G.rIn + G.rOut) / 2;
  var FLAT = 880;
  var TRACK_Y = 838, SQUASH = 0.5;          // the flat strip lies foreshortened in its track
  var PIN_R = 200, LABEL_R = 158, LETTER_R = 309;
  var WHEEL_R = 345, REST = { s: 318 / WHEEL_R, cy: G.cy }; // at rest the wheel stops well short of the strip
  var TIP_Y = 900, BASE_Y = 1108;           // comb: tine tips tuck under the strip's front rail
  var LAYOUTS = {
    wide: {
      wide: true, W: 1320, H: 1200, LIGHT: { x: 1146, y: 250 },
      niche: { x: 1036, y: 72, w: 220, h: 484 }, candle: 1.55, spill: { x: 520, y: 640 },
      CRANK: { x: 1146, y: 790, r: 92, arm: 106, knob: 36 },
      gears: [[1085, 1010, 44], [1170, 1042, 36]],
      // the drive to the strip goes round the outside of the comb
      rods: [[1146, 790, 1170, 1042], [958, TRACK_Y, 1000, TRACK_Y], [1000, TRACK_Y, 1000, 970], [1000, 970, 1085, 1010]]
    },
    tall: {
      wide: false, W: 1000, H: 1440, LIGHT: { x: 160, y: 1196 },
      niche: { x: 52, y: 1146, w: 216, h: 228 }, candle: 0.9, spill: { x: 540, y: 620 },
      CRANK: { x: 500, y: 1256, r: 70, arm: 80, knob: 32 },
      gears: [[768, 1256, 40], [840, 1300, 32]],
      rods: [[500, 1256, 768, 1256]]
    }
  };
  var lay = LAYOUTS.wide, LIGHT = lay.LIGHT, CRANK = lay.CRANK;

  function setLayout(wide) {
    lay = wide ? LAYOUTS.wide : LAYOUTS.tall;
    LIGHT = lay.LIGHT; CRANK = lay.CRANK;
    var d = SS.draw;
    d.W = lay.W; d.H = lay.H; d.LIGHT = LIGHT; d.CRANK = CRANK;
  }

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function out(t) { return 1 - Math.pow(1 - clamp(t), 3); }
  function inout(t) { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  // a size in canvas units that is never smaller than px on screen
  function legible(units, px) { return Math.max(units, px / (SS.draw.unit || 1)); }
  // where a shadow d long falls: straight away from the flame
  function away(x, y, d) {
    var dx = x - LIGHT.x, dy = y - LIGHT.y, l = Math.hypot(dx, dy) || 1;
    return { x: dx / l * d, y: dy / l * d };
  }

  function disc(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); }
  function ring(c, x, y, r, stroke, width) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  function oval(c, x, y, rx, ry, fill) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fillStyle = fill; c.fill(); }
  function path(c, pts) { c.beginPath(); pts.forEach(function (p, i) { if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }); }
  function box(c, x, y, w, h, r, fill) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
  }
  function across(c, x0, x1, stops) {
    var g = c.createLinearGradient(x0, 0, x1, 0);
    stops.forEach(function (s, i) { g.addColorStop(i / (stops.length - 1), s); });
    return g;
  }
  function down(c, y0, y1, stops) {
    var g = c.createLinearGradient(0, y0, 0, y1);
    stops.forEach(function (s, i) { g.addColorStop(i / (stops.length - 1), s); });
    return g;
  }

  // the bright side of every brass part faces the flame; a negative r makes a dished face
  function brass(c, x, y, r, f) {
    var u = away(x, y, r);
    var g = c.createLinearGradient(x - u.x, y - u.y, x + u.x, y + u.y);
    g.addColorStop(0, '#f1d593');
    g.addColorStop(clamp(0.3 + (f - 1) * 0.5), '#b08d4c');
    g.addColorStop(0.68, '#6b5128');
    g.addColorStop(1, '#a5834a');
    return g;
  }

  /* ---------- the case: lacquered bed, strip track, comb, gear train, candle niche, crank bay ---------- */
  function screw(c, x, y, f) {
    var s = away(x, y, 4);
    disc(c, x + s.x, y + s.y, 9, 'rgba(0,0,0,.6)');
    disc(c, x, y, 9, brass(c, x, y, 9, f));
    c.strokeStyle = '#3a2a14'; c.lineWidth = 2.5; path(c, [{ x: x - 5, y: y + 4 }, { x: x + 5, y: y - 4 }]); c.stroke();
  }

  function gear(c, x, y, r, angle, f) {
    var teeth = Math.round(r / 3.2), i, a, rr, s = away(x, y, 11);
    function cog(dx, dy, fill) {
      c.beginPath();
      for (i = 0; i <= teeth * 4; i++) {
        a = angle + i / (teeth * 4) * TAU; rr = (i % 4 < 2) ? r + 5 : r - 4;
        if (i) c.lineTo(x + dx + rr * Math.cos(a), y + dy + rr * Math.sin(a));
        else c.moveTo(x + dx + rr * Math.cos(a), y + dy + rr * Math.sin(a));
      }
      c.fillStyle = fill; c.fill();
    }
    cog(s.x, s.y, 'rgba(0,0,0,.55)');
    cog(0, 5, '#4a3719');
    cog(0, 0, brass(c, x, y, r, f));
    disc(c, x, y, r * 0.62, '#5d4623');
    c.strokeStyle = brass(c, x, y, r, f); c.lineWidth = r * 0.16;
    for (i = 0; i < 4; i++) {
      a = angle + i * TAU / 4;
      path(c, [{ x: x, y: y }, { x: x + r * 0.66 * Math.cos(a), y: y + r * 0.66 * Math.sin(a) }]); c.stroke();
    }
    disc(c, x, y, r * 0.24, brass(c, x, y, r * 0.24, f));
    disc(c, x, y, r * 0.08, '#22160a');
  }

  function rod(c, x0, y0, x1, y1, f) {
    var s = away(x0, y0, 9);
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 16; path(c, [{ x: x0 + s.x, y: y0 + s.y }, { x: x1 + s.x, y: y1 + s.y }]); c.stroke();
    c.strokeStyle = '#6b5128'; c.lineWidth = 15; path(c, [{ x: x0, y: y0 }, { x: x1, y: y1 }]); c.stroke();
    c.strokeStyle = '#d6b574'; c.lineWidth = 5; path(c, [{ x: x0, y: y0 - 2 }, { x: x1, y: y1 - 2 }]); c.stroke();
  }

  function roller(c, x, turn) {
    var top = TRACK_Y - 66, h = 132, s = away(x, TRACK_Y, 9);
    box(c, x - 18 + s.x, top + s.y, 36, h, 14, 'rgba(0,0,0,.5)');
    box(c, x - 18, top, 36, h, 12, across(c, x - 18, x + 18, ['#4a3719', '#ecd08e', '#8a6c36', '#3f2e15']));
    c.strokeStyle = 'rgba(40,26,10,.6)'; c.lineWidth = 3;
    var off = ((turn * 30) % 20 + 20) % 20;
    for (var y = top + 6 + off; y < top + h - 4; y += 20) { path(c, [{ x: x - 16, y: y }, { x: x + 16, y: y }]); c.stroke(); }
    oval(c, x, top, 18, 7, '#e8c77a');
    disc(c, x, top, 3.5, '#22160a');
  }

  // the waiting strip, already punched with the example song
  function sampleStrip(c, pins) {
    var i;
    box(c, 60, TRACK_Y - 53, 880, 106, 2, across(c, 60, 940, ['#d9c8a2', '#c3af86', '#a8936c']));
    c.strokeStyle = 'rgba(80,56,28,.5)'; c.lineWidth = 1.5;
    for (i = 0; i < 15; i += 2) {
      var y = TRACK_Y + (7 - i) * 12 * SQUASH;
      path(c, [{ x: 66, y: y }, { x: 934, y: y }]); c.stroke();
    }
    if (!pins) return;
    var n = SS.stepsFor(pins.length);
    pins.forEach(function (pin, k) {
      var h = flatHole(k, pin, n);
      oval(c, h.x, h.y, 11, 7, 'rgba(32,18,8,.72)');
    });
  }

  // the candle's recess: an arched niche cut into the case, lit from inside, with a brass frame and sill
  function arch(c, x, y, w, h) {
    c.beginPath();
    c.moveTo(x, y + h); c.lineTo(x, y + w / 2);
    c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, TAU);
    c.lineTo(x + w, y + h); c.closePath();
  }
  function niche(c, f) {
    var n = lay.niche, x = n.x, y = n.y, w = n.w, h = n.h, cx = x + w / 2;
    var fy = LIGHT.y + 20;
    c.save();
    arch(c, x, y, w, h); c.fillStyle = '#060302'; c.fill();
    c.clip();
    var g = c.createRadialGradient(cx, fy, 6, cx, fy + 30, Math.max(w, h * 0.62));
    g.addColorStop(0, 'rgba(255,170,76,' + 0.62 * f + ')');
    g.addColorStop(0.45, 'rgba(170,86,30,' + 0.3 * f + ')');
    g.addColorStop(1, 'rgba(60,26,10,0)');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    // floor of the niche
    var floorY = y + h - 30 * lay.candle;
    c.fillStyle = down(c, floorY - 20, y + h, ['#3b2110', '#140a05']);
    c.fillRect(x, floorY - 8, w, y + h - floorY + 8);
    oval(c, cx, floorY, w * 0.46, 24 * lay.candle, 'rgba(255,164,70,' + 0.34 * f + ')');
    // depth: the walls fall into shadow towards their front edges
    [[54, 0.34], [32, 0.45], [14, 0.6]].forEach(function (s) {
      arch(c, x, y, w, h); c.strokeStyle = 'rgba(0,0,0,' + s[1] + ')'; c.lineWidth = s[0]; c.stroke();
    });
    c.restore();
    arch(c, x - 5, y - 5, w + 10, h + 5); c.strokeStyle = brass(c, cx, y + h / 2, -h / 2, f); c.lineWidth = 11; c.stroke();
    arch(c, x - 16, y - 16, w + 32, h + 16); c.strokeStyle = 'rgba(232,199,122,.4)'; c.lineWidth = 1.5; c.stroke();
    box(c, x - 18, y + h - 2, w + 36, 16, 4, down(c, y + h - 2, y + h + 14, ['#f1d593', '#4a3719']));
  }

  // sample: pins of the strip waiting in the track, or null once there is a real one
  function bed(c, f, angle, sample, flex, mode, time) {
    var i, W = lay.W, H = lay.H, bottom = H - 58;
    // contact shadow on the table, fading out before the canvas edge
    for (i = 0; i < 7; i++) box(c, 22 - i * 2.4, 36 + i * 3, W - 44 + i * 4.8, H - 68 + i * 2, 34 + i * 3, 'rgba(0,0,0,.13)');
    // front face, then lacquered top
    box(c, 22, 52, W - 44, H - 82, 30, down(c, H - 90, H - 30, ['#3a2113', '#120905']));
    var g = c.createLinearGradient(0, 22, W * 0.7, bottom);
    g.addColorStop(0, '#24160e'); g.addColorStop(0.45, '#190f0a'); g.addColorStop(1, '#0e0806');
    box(c, 22, 22, W - 44, bottom - 22, 30, g);
    c.strokeStyle = 'rgba(241,213,147,.75)'; c.lineWidth = 2.5; box(c, 23, 23, W - 46, bottom - 24, 29); c.stroke();
    c.strokeStyle = 'rgba(176,141,76,.45)'; c.lineWidth = 1.5; box(c, 36, 36, W - 72, bottom - 50, 18); c.stroke();
    screw(c, W - 46, 48, f); screw(c, 46, bottom - 20, f); screw(c, W - 46, bottom - 20, f); screw(c, 46, 48, f);
    c.strokeStyle = 'rgba(176,141,76,.7)'; c.lineWidth = 3; path(c, [{ x: 40, y: H - 44 }, { x: W - 40, y: H - 44 }]); c.stroke();

    niche(c, f);

    // the crank's bay: an engraved circle marks the full sweep of the handle
    var reach = CRANK.arm + CRANK.knob;
    c.save(); c.setLineDash([3, 11]);
    ring(c, CRANK.x, CRANK.y, reach, 'rgba(232,199,122,.45)', 2);
    c.restore();

    // strip track, then the comb whose tips reach under it, then the rails over both
    box(c, 48, TRACK_Y - 62, 904, 124, 6, '#050302');
    if (sample) sampleStrip(c, sample);
    comb(c, f, flex, mode, time);
    [TRACK_Y - 66, TRACK_Y + 58].forEach(function (y) {
      c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(48, y + 6, 904, 8);
      box(c, 46, y, 908, 8, 3, down(c, y, y + 8, ['#f1d593', '#6b5128']));
    });

    // gear train: crank to gears and, where there is room, round to the strip rollers
    lay.rods.forEach(function (r) { rod(c, r[0], r[1], r[2], r[3], f); });
    lay.gears.forEach(function (q, j) { gear(c, q[0], q[1], q[2], angle * (j ? -2.4 : 2), f); });
    roller(c, 56, angle);
    roller(c, 940, angle);
  }

  /* ---------- candle ---------- */
  // warm light falling on whatever is already drawn, fading with distance from the flame
  function light(c, f) {
    c.save();
    box(c, 22, 22, lay.W - 44, lay.H - 52, 30);
    c.clip();
    var x = LIGHT.x, y = LIGHT.y + 30;
    var g = c.createRadialGradient(x, y, 10, x, y, 1250);
    g.addColorStop(0, 'rgba(255,190,100,' + 0.36 * f + ')');
    g.addColorStop(0.16, 'rgba(255,162,70,' + 0.22 * f + ')');
    g.addColorStop(0.36, 'rgba(235,125,48,' + 0.1 * f + ')');
    g.addColorStop(0.62, 'rgba(120,60,20,0)');
    g.addColorStop(1, 'rgba(0,0,0,.22)');
    c.fillStyle = g; c.fillRect(0, 0, lay.W, lay.H);
    // the spill: a long pool of light thrown from the niche across the wheel and the strip
    var dx = lay.spill.x - x, dy = lay.spill.y - y, len = Math.hypot(dx, dy);
    c.translate(x, y); c.rotate(Math.atan2(dy, dx)); c.scale(1, 0.4);
    var s = c.createRadialGradient(len * 0.6, 0, 20, len * 0.6, 0, len * 0.75);
    s.addColorStop(0, 'rgba(255,184,92,' + 0.24 * f + ')');
    s.addColorStop(0.55, 'rgba(255,156,62,' + 0.12 * f + ')');
    s.addColorStop(1, 'rgba(255,140,50,0)');
    c.fillStyle = s; c.fillRect(-len, -len * 2.5, len * 3, len * 5);
    c.restore();
  }

  function flame(c, x, y, w, h, sway, fill) {
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x - w, y - h * 0.08, x - w * 0.75, y - h * 0.45, x + sway, y - h);
    c.bezierCurveTo(x + w * 0.45, y - h * 0.55, x + w, y - h * 0.12, x, y);
    c.fillStyle = fill; c.fill();
  }

  function candle(c, f, time) {
    var x = LIGHT.x, base = LIGHT.y + 140, top = LIGHT.y + 46, r = 29;
    c.save();
    c.translate(x, LIGHT.y); c.scale(lay.candle, lay.candle); c.translate(-x, -LIGHT.y);
    // holder: a footed brass dish with a finger ring, lit from straight above
    oval(c, x, base + 12, 66, 24, 'rgba(0,0,0,.6)');
    ring(c, x + 52, base + 2, 13, brass(c, x, base, 60, f), 8);
    oval(c, x, base + 9, 55, 19, '#4a3719');
    oval(c, x, base + 2, 55, 19, brass(c, x, base, 55, f));
    oval(c, x, base, 43, 13, '#8a6c36');
    // wax pillar
    c.beginPath();
    c.moveTo(x - r, top); c.lineTo(x - r, base - 4);
    c.ellipse(x, base - 4, r, 10, 0, Math.PI, 0, true);
    c.lineTo(x + r, top); c.closePath();
    c.fillStyle = across(c, x - r, x + r, ['#8d744d', '#e9d6ab', '#d8c092', '#7a6442']); c.fill();
    var sheen = down(c, top, top + 70, ['rgba(255,170,80,.7)', 'rgba(255,170,80,0)']);
    c.fillStyle = sheen; c.fill();
    oval(c, x, top, r, 10, '#f6e3b8');
    oval(c, x, top + 1, r - 7, 6, '#e7b86f');
    // two runs of wax
    [[-19, 34, 5], [13, 56, 6]].forEach(function (d) {
      box(c, x + d[0] - d[2], top + 4, d[2] * 2, d[1], d[2], '#ecd6a8');
      disc(c, x + d[0] - 1.5, top + d[1], 2, '#fff6dc');
    });
    c.strokeStyle = '#24140a'; c.lineWidth = 3.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, top); c.quadraticCurveTo(x - 1, top - 9, x + 3, top - 15); c.stroke();
    // flame in layers
    var fy = top - 9, sway = Math.sin(time * 5.3) * (f - 1) * 60, h = 82 * f;
    c.save(); c.globalCompositeOperation = 'lighter';
    var halo = c.createRadialGradient(x, fy - 30, 2, x, fy - 30, 100);
    halo.addColorStop(0, 'rgba(255,184,90,' + 0.45 * f + ')'); halo.addColorStop(1, 'rgba(255,140,50,0)');
    disc(c, x, fy - 30, 100, halo);
    c.restore();
    flame(c, x, fy, 25, h, sway, down(c, fy, fy - h, ['#c9461a', '#ff9a3c', 'rgba(255,150,60,0)']));
    flame(c, x, fy - 3, 17, h * 0.72, sway * 0.7, down(c, fy, fy - h * 0.72, ['#ffb648', '#ffe08f', 'rgba(255,220,130,.35)']));
    flame(c, x, fy - 5, 9, h * 0.42, sway * 0.4, '#fff8e0');
    oval(c, x, fy - 3, 6, 4, 'rgba(96,130,230,.75)');
    c.restore();
  }

  // where the flame sits on the canvas, for the rays it throws through the holes
  function flamePoint() { return { x: LIGHT.x, y: LIGHT.y + 14 * lay.candle }; }

  /* ---------- letter wheel ---------- */
  function polar(r, a) { return { x: G.cx + r * Math.cos(a), y: G.cy + r * Math.sin(a) }; }
  function letterAngle(i) { return i / 21 * TAU - Math.PI / 2; }
  function pinAngle(p) { return p / 15 * TAU - Math.PI / 2; }
  function rimPos(i, view) {
    var v = view || REST, p = polar(LETTER_R, letterAngle(i));
    return { x: G.cx + (p.x - G.cx) * v.s, y: v.cy + (p.y - G.cy) * v.s };
  }
  function letterSize() { return Math.min(52, legible(44, 16)); }

  // a brass pointer that leaves its letter, sweeps round inside the ring and drops onto its pin
  function pointer(c, p, strength, hot) {
    var a0 = letterAngle(SS.CONSONANTS.indexOf(p.letter));
    var da = ((pinAngle(p.pin) - a0) % TAU + TAU * 1.5) % TAU - Math.PI;
    var pts = [], i, t, e;
    for (i = 0; i <= 40; i++) {
      t = i / 40 * strength; e = t * t * (3 - 2 * t);
      pts.push(polar(lerp(280, PIN_R + 17, t), a0 + da * e));
    }
    c.lineCap = 'round'; c.lineJoin = 'round';
    path(c, pts); c.strokeStyle = 'rgba(0,0,0,.8)'; c.lineWidth = hot ? 12 : 8; c.stroke();
    c.strokeStyle = hot ? '#ff9a4a' : '#e8c77a'; c.lineWidth = hot ? 6 : 3.5; c.stroke();
    var end = pts[pts.length - 1];
    disc(c, end.x, end.y, hot ? 8 : 5.5, hot ? '#ffd9a0' : '#e8c77a');
  }

  // At rest: a finished seal on its own punched ring, marked as the example.
  function exampleSeal(c, pins, f) {
    var pts = SS.sealPoints(pins), k = 256 / (G.rOut + 26), i;
    var outer = G.rOut + 24, inner = G.rIn - 22;
    c.save();
    c.translate(G.cx, G.cy); c.scale(k, k); c.translate(-G.cx, -G.cy);
    var plate = c.createRadialGradient(G.cx + 120, G.cy - 120, 40, G.cx, G.cy, outer);
    plate.addColorStop(0, '#5a421f'); plate.addColorStop(1, '#2a1c0c');
    disc(c, G.cx, G.cy, outer, plate);
    for (i = 0; i < 15; i++) ring(c, G.cx, G.cy, G.rIn + i / 14 * (G.rOut - G.rIn), 'rgba(232,199,122,.13)', 1.5);
    ring(c, G.cx, G.cy, outer - 4, brass(c, G.cx, G.cy, outer, f), 9);
    disc(c, G.cx, G.cy, inner, '#140e0a');
    ring(c, G.cx, G.cy, inner, brass(c, G.cx, G.cy, inner, f), 7);

    seal(c, pts, pins.length, 'rgba(10,5,2,.85)', 19);
    seal(c, pts, pins.length, '#f6d993', 9, '#ff9a3c');

    c.save(); c.globalCompositeOperation = 'lighter';
    pts.forEach(function (p) { holeLight(c, p, 0.42 * f); });
    c.restore();
    pts.forEach(function (p, j) {
      disc(c, p.x, p.y, 15, '#160c05');
      ring(c, p.x, p.y, 15, '#ffe6ac', 4.5);
      disc(c, p.x, p.y, 6, '#fff1c8');
      if (j === 0) ring(c, p.x, p.y, 27, '#f6d993', 5);
    });

    disc(c, G.cx, G.cy, 68, brass(c, G.cx, G.cy, 68, f));
    ring(c, G.cx, G.cy, 58, 'rgba(45,29,10,.6)', 2);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#1c1208'; c.font = '40px ' + SERIF;
    c.fillText('example', G.cx, G.cy - 2);
    c.restore();
  }

  // pins: array of { letter, pin, drop (0..1) }. active: index being punched.
  // ghost: pins of the example seal shown at rest. view: scale and centre while words are read.
  function wheel(c, f, alpha, pins, active, ghost, view) {
    if (alpha <= 0) return;
    var v = view || REST;
    c.save(); c.globalAlpha = alpha;
    c.translate(G.cx, v.cy); c.scale(v.s, v.s); c.translate(-G.cx, -G.cy);
    var s = away(G.cx, G.cy, 24);
    disc(c, G.cx + s.x, G.cy + s.y + 4, WHEEL_R, 'rgba(0,0,0,.55)');
    disc(c, G.cx, G.cy + 14, WHEEL_R, '#4a3719');
    disc(c, G.cx, G.cy, WHEEL_R, brass(c, G.cx, G.cy, WHEEL_R, f));
    disc(c, G.cx, G.cy, 272, '#140e0a');
    ring(c, G.cx, G.cy, 339, 'rgba(40,26,10,.55)', 2);
    ring(c, G.cx, G.cy, 279, 'rgba(40,26,10,.55)', 2);

    var used = {}, hotLetter = null;
    pins.forEach(function (p, j) { if (p.drop > 0) { used[p.letter] = true; if (j === active) hotLetter = p.letter; } });
    c.textAlign = 'center'; c.textBaseline = 'middle';
    var size = letterSize();
    c.font = '700 ' + size + 'px ' + SANS;
    for (var i = 0; i < 21; i++) {
      var q = polar(LETTER_R, letterAngle(i)), L = SS.CONSONANTS[i];
      if (used[L]) {
        disc(c, q.x, q.y, 33, '#1b120a');
        ring(c, q.x, q.y, 33, L === hotLetter ? '#ff9a4a' : '#f1d593', 4);
        c.fillStyle = '#ffedbd';
      } else c.fillStyle = pins.length ? 'rgba(34,22,10,.34)' : '#1c1208';
      c.fillText(L, q.x, q.y + 2);
    }

    // at rest the pins and note names give the whole face to the example seal
    if (ghost) { exampleSeal(c, ghost, f); c.restore(); return; }

    pins.forEach(function (p, j) { if (p.drop > 0 && j !== active) pointer(c, p, p.drop, false); });
    if (pins[active] && pins[active].drop > 0) pointer(c, pins[active], pins[active].drop, true);

    var all = (SS.draw.unit || 1) > 0.5, labelSize = legible(20, all ? 11 : 13);
    for (var n = 0; n < 15; n++) {
      var k = polar(PIN_R, pinAngle(n)), t = polar(LABEL_R, pinAngle(n));
      disc(c, k.x, k.y, 13, '#050302');
      ring(c, k.x, k.y, 14, '#b08d4c', 2.5);
      if (all || n % 7 === 0) {
        c.fillStyle = n % 7 === 0 ? '#f1d593' : '#b9a98b';
        c.font = '700 ' + labelSize + 'px ' + SANS;
        c.fillText(SS.noteName(n, 'major'), t.x, t.y);
      }
    }
    pins.forEach(function (p) {
      if (p.drop <= 0) return;
      var k = polar(PIN_R, pinAngle(p.pin)), lift = (1 - out(p.drop)) * 60, sh = away(k.x, k.y, 8);
      disc(c, k.x + sh.x, k.y + sh.y, 12, 'rgba(0,0,0,.5)');
      disc(c, k.x, k.y - lift, 15, brass(c, k.x, k.y - lift, 15, f));
      disc(c, k.x + 4, k.y - lift - 4, 4, '#fff0c4');
    });
    disc(c, G.cx + s.x * 0.3, G.cy + s.y * 0.3, 46, 'rgba(0,0,0,.6)');
    disc(c, G.cx, G.cy, 46, brass(c, G.cx, G.cy, 46, f));
    disc(c, G.cx, G.cy, 9, '#22160a');
    c.restore();
  }

  /* ---------- paper strip and ring ----------
     curl returns a mapping from (step, pin) to the ring's plane while the strip curls (e: 0 flat, 1 ring). */
  function curl(e, n) {
    var len = lerp(FLAT, Math.PI * 4 * RM, e), k = e * Math.PI * 4 / len;
    var dy = lerp(12, (G.rOut - G.rIn) / 14, e);
    function centre(a) {
      return k < 1e-6 ? { x: a, y: 0 } : { x: Math.sin(k * a) / k, y: (1 - Math.cos(k * a)) / k };
    }
    var half = len / n / 2, minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (var i = 0; i <= 80; i++) {
      var p = centre(-half + len * i / 80);
      minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); miny = Math.min(miny, p.y); maxy = Math.max(maxy, p.y);
    }
    // shrink a little mid-curl so the half-wound strip stays on the table
    var fit = Math.min(1, lerp(FLAT, 560, Math.sin(Math.PI * clamp(e))) / Math.max(maxx - minx, maxy - miny));
    var mx = (minx + maxx) / 2, my = (miny + maxy) / 2;
    return function (step, pin) {
      var a = step / n * len, q = centre(a), o = (pin - 7) * dy;
      var x = q.x + o * Math.sin(k * a), y = q.y - o * Math.cos(k * a);
      return { x: G.cx + (x - mx) * fit, y: G.cy + (y - my) * fit };
    };
  }

  // the strip rises out of its track as it curls
  function place(p, e) { return { x: p.x, y: lerp(TRACK_Y, G.cy, e) + (p.y - G.cy) * lerp(SQUASH, 1, e) }; }
  function flatHole(step, pin, n) { return place(curl(0, n)(step, pin), 0); }

  function paper(c, f, e, n, pins, punched, opts) {
    var map = curl(e, n), S = 240, i, s;
    var top = [], bottom = [];
    for (i = 0; i <= S; i++) {
      s = -0.5 + n * i / S;
      top.push(map(s, 15.8)); bottom.push(map(s, -1.8));
    }
    var outline = top.concat(bottom.reverse());
    c.save();
    c.globalAlpha = opts.alpha === undefined ? 1 : opts.alpha;
    c.translate((opts.dx || 0) + G.cx, (opts.dy || 0) + lerp(TRACK_Y, G.cy, e));
    c.scale(1, lerp(SQUASH, 1, e));
    c.translate(-G.cx, -G.cy);
    var sh = away(G.cx, G.cy, 24);
    c.save(); c.translate(sh.x, sh.y); path(c, outline); c.fillStyle = 'rgba(0,0,0,.5)'; c.fill(); c.restore();
    var g = c.createRadialGradient(LIGHT.x, LIGHT.y, 40, LIGHT.x, LIGHT.y, 1200);
    g.addColorStop(0, '#fff3d6'); g.addColorStop(0.55, '#ebdcbc'); g.addColorStop(1, '#bfa983');
    path(c, outline); c.fillStyle = g; c.fill();
    if (opts.dim) { c.fillStyle = 'rgba(20,11,5,' + 0.9 * opts.dim + ')'; c.fill(); }
    c.strokeStyle = 'rgba(90,64,34,.2)'; c.lineWidth = 1;
    for (var line = 0; line < 15; line++) {
      var pts = [];
      for (i = 0; i <= S; i++) pts.push(map(-0.5 + n * i / S, line));
      path(c, pts); c.stroke();
    }
    var holes = [];
    for (i = 0; i < punched; i++) {
      var h = map(i, pins[i]);
      holes.push(place(h, e));
      disc(c, h.x, h.y, 10, '#120b07');
      c.strokeStyle = 'rgba(255,248,225,.75)'; c.lineWidth = 2;
      c.beginPath(); c.arc(h.x, h.y, 10.5, 0.1, Math.PI * 0.9); c.stroke();
    }
    c.restore();
    return holes;
  }

  function punchTool(c, f, x, y, press) {
    var lift = 90 - 90 * press;
    oval(c, x + 8, y + 6, 15, 9, 'rgba(0,0,0,' + 0.4 * press + ')');
    c.fillStyle = brass(c, x, y - lift - 60, 40, f);
    c.fillRect(x - 9, y - lift - 90, 18, 82);
    disc(c, x, y - lift - 92, 22, brass(c, x, y - lift - 92, 22, f));
    c.fillStyle = '#3a2a14'; c.fillRect(x - 6, y - lift - 9, 12, 9);
  }

  /* ---------- seal ---------- */
  // progress: how many strokes are drawn, fractional while being traced.
  function seal(c, pts, progress, color, width, glow) {
    var parts = SS.sealParts(pts);
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = color; c.lineWidth = width;
    if (glow) { c.shadowColor = glow; c.shadowBlur = 12; }
    c.beginPath(); c.arc(parts.circle.x, parts.circle.y, parts.circle.r, 0, TAU); c.stroke();
    c.beginPath(); c.moveTo(parts.line[0].x, parts.line[0].y);
    for (var i = 1; i < parts.line.length; i++) {
      var t = clamp(progress - (i - 1));
      if (t <= 0) break;
      var a = parts.line[i - 1], b = parts.line[i];
      c.lineTo(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
    }
    c.stroke();
    if (progress >= parts.line.length - 1) { path(c, parts.bar); c.stroke(); }
    c.restore();
  }

  // lit: { segment index or 'start': strength 0..1 }
  function litStrokes(c, pts, lit) {
    var parts = SS.sealParts(pts);
    c.save(); c.lineCap = 'round'; c.shadowColor = '#ff8a3c';
    Object.keys(lit).forEach(function (key) {
      var v = lit[key];
      c.globalAlpha = v; c.shadowBlur = 14 * v; c.strokeStyle = '#e0662c'; c.lineWidth = 9;
      if (key === 'start') { c.beginPath(); c.arc(parts.circle.x, parts.circle.y, parts.circle.r, 0, TAU); c.stroke(); }
      else if (key === 'end') { path(c, parts.bar); c.stroke(); }
      else { var i = +key; path(c, [parts.line[i], parts.line[i + 1]]); c.stroke(); }
    });
    c.restore();
  }

  function holeLight(c, h, v) {
    var g = c.createRadialGradient(h.x, h.y, 1, h.x, h.y, 46);
    g.addColorStop(0, 'rgba(255,246,214,' + v + ')');
    g.addColorStop(0.2, 'rgba(255,190,96,' + 0.75 * v + ')');
    g.addColorStop(1, 'rgba(255,140,50,0)');
    c.fillStyle = g; c.fillRect(h.x - 46, h.y - 46, 92, 92);
  }

  // a thin shaft of candlelight from the flame to one hole
  function ray(c, h, v) {
    if (v <= 0) return;
    var p = flamePoint(), dx = h.x - p.x, dy = h.y - p.y, l = Math.hypot(dx, dy) || 1;
    var nx = -dy / l * 13, ny = dx / l * 13;
    var g = c.createLinearGradient(p.x, p.y, h.x, h.y);
    g.addColorStop(0, 'rgba(255,190,100,0)'); g.addColorStop(1, 'rgba(255,208,130,' + 0.3 * v + ')');
    c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(h.x + nx, h.y + ny); c.lineTo(h.x - nx, h.y - ny); c.closePath();
    c.fillStyle = g; c.fill();
  }

  function bead(c, pt, alpha) {
    c.save(); c.globalAlpha = alpha; c.shadowColor = '#ffb560'; c.shadowBlur = 12;
    disc(c, pt.x, pt.y, 11, '#ffe6ac');
    c.restore();
  }

  /* ---------- comb: one piece of steel, slotted into fifteen tines ---------- */
  function toothX(i) { return 80 + i * 60; }
  // where each tine leaves the base: low notes start low (long), high notes start high (short)
  function rootY(i) { return lerp(1052, 976, i / 14); }

  function comb(c, f, flex, mode, time) {
    c.save();
    var bend = [], i;
    for (i = 0; i < 15; i++) bend[i] = (flex[i] || 0) * Math.sin(time * 62 + i) * 11;
    function outline(dx, dy) {
      c.beginPath();
      c.moveTo(48 + dx, BASE_Y + dy);
      c.lineTo(48 + dx, rootY(0) + dy);
      for (var k = 0; k < 15; k++) {
        var x = toothX(k) + dx, y = rootY(k) + dy, tx = x + bend[k], tip = TIP_Y + dy;
        c.lineTo(x - 22, y);
        c.lineTo(tx - 19, tip + 12);
        c.quadraticCurveTo(tx - 19, tip, tx, tip);
        c.quadraticCurveTo(tx + 19, tip, tx + 19, tip + 12);
        c.lineTo(x + 22, y);
      }
      c.lineTo(952 + dx, rootY(14) + dy);
      c.lineTo(952 + dx, BASE_Y + dy);
      c.closePath();
    }
    outline(7, 10); c.fillStyle = 'rgba(0,0,0,.6)'; c.fill();
    outline(0, 6); c.fillStyle = '#3d403f'; c.fill();
    outline(0, 0);
    c.fillStyle = down(c, TIP_Y, BASE_Y, ['#d5d6d0', '#a3a6a2', '#777a77', '#565957']); c.fill();
    c.strokeStyle = 'rgba(255,246,224,.55)'; c.lineWidth = 1.5; c.stroke();

    // a polished ridge along each tine, hot while it sounds
    c.lineCap = 'round';
    for (i = 0; i < 15; i++) {
      var v = flex[i] || 0;
      c.strokeStyle = v > 0.05 ? 'rgba(255,214,128,' + (0.35 + 0.65 * v) + ')' : 'rgba(255,252,240,.5)';
      c.lineWidth = v > 0.05 ? 12 : 7;
      path(c, [{ x: toothX(i) - 6 + bend[i], y: TIP_Y + 16 }, { x: toothX(i) - 6, y: rootY(i) }]); c.stroke();
    }

    // note names engraved on the base
    c.textAlign = 'center'; c.textBaseline = 'middle';
    var size = Math.min(34, legible(22, 12));
    c.font = '700 ' + size + 'px ' + SANS;
    for (i = 0; i < 15; i++) {
      var name = SS.noteName(i, mode), text = i % 7 === 0 ? name : name.slice(0, -1);
      if ((flex[i] || 0) > 0.05) oval(c, toothX(i), 1081, 26, 22, 'rgba(255,205,110,' + flex[i] + ')');
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillText(text, toothX(i), 1083);
      c.fillStyle = '#14100b'; c.fillText(text, toothX(i), 1081);
    }
    c.restore();
  }

  /* ---------- crank: always solid; at rest until there is a strip to turn ---------- */
  function crank(c, f, angle, enabled) {
    var x = CRANK.x, y = CRANK.y, r = CRANK.r, i, a, sh = away(x, y, 22);
    c.save();
    disc(c, x + sh.x, y + sh.y, r + 3, 'rgba(0,0,0,.6)');
    disc(c, x, y + 13, r, '#4a3719');
    disc(c, x, y, r, brass(c, x, y, r, f));
    disc(c, x, y, r - 15, brass(c, x, y, -(r - 15), f));
    c.strokeStyle = 'rgba(45,29,10,.75)'; c.lineWidth = 4;
    for (i = 0; i < 36; i++) {
      a = i / 36 * TAU + angle;
      path(c, [{ x: x + (r - 12) * Math.cos(a), y: y + (r - 12) * Math.sin(a) }, { x: x + (r - 3) * Math.cos(a), y: y + (r - 3) * Math.sin(a) }]); c.stroke();
    }
    var kx = x + CRANK.arm * Math.cos(angle), ky = y + CRANK.arm * Math.sin(angle);
    var nx = -Math.sin(angle), ny = Math.cos(angle);
    function arm(dx, dy, fill) {
      c.beginPath();
      c.moveTo(x + nx * 23 + dx, y + ny * 23 + dy);
      c.lineTo(kx + nx * 15 + dx, ky + ny * 15 + dy);
      c.arc(kx + dx, ky + dy, 15, angle + Math.PI / 2, angle - Math.PI / 2, true);
      c.lineTo(x - nx * 23 + dx, y - ny * 23 + dy);
      c.arc(x + dx, y + dy, 23, angle - Math.PI / 2, angle + Math.PI / 2, true);
      c.closePath(); c.fillStyle = fill; c.fill();
    }
    arm(sh.x * 0.8, sh.y * 0.8, 'rgba(0,0,0,.45)');
    arm(0, 7, '#4a3719');
    arm(0, 0, brass(c, x, y, r, f));
    c.strokeStyle = 'rgba(255,240,196,.65)'; c.lineWidth = 2.5; c.lineCap = 'round';
    path(c, [{ x: x + nx * 8, y: y + ny * 8 }, { x: kx + nx * 5, y: ky + ny * 5 }]); c.stroke();
    disc(c, x, y, 17, brass(c, x, y, -17, f));
    disc(c, x, y, 6, '#22160a');
    // turned wooden knob, standing up from the arm
    var R = CRANK.knob, lift = 18;
    disc(c, kx + sh.x * 0.6, ky + sh.y * 0.6, R, 'rgba(0,0,0,.45)');
    disc(c, kx, ky, R * 0.86, '#2b1209');
    c.strokeStyle = '#4e2412'; c.lineWidth = R * 1.55; path(c, [{ x: kx, y: ky }, { x: kx, y: ky - lift }]); c.stroke();
    var lit = away(kx, ky, 13);
    var wood = c.createRadialGradient(kx - lit.x, ky - lift - lit.y, 3, kx, ky - lift, R);
    wood.addColorStop(0, '#d68a55'); wood.addColorStop(0.5, '#93491f'); wood.addColorStop(1, '#4a2010');
    disc(c, kx, ky - lift, R, wood);
    c.strokeStyle = 'rgba(52,20,6,.5)'; c.lineWidth = 2;
    [11, 21].forEach(function (g) { c.beginPath(); c.ellipse(kx + 3, ky - lift + 2, g, g * 0.82, 0.5, 0, TAU); c.stroke(); });
    disc(c, kx, ky - lift, 6, brass(c, kx, ky - lift, 6, f));
    if (enabled) {
      // a small engraved arrow says which way the song runs forwards
      var q = r - 31;
      c.strokeStyle = '#3a2a14'; c.lineWidth = 5;
      c.beginPath(); c.arc(x, y, q, 2.2, 3.9); c.stroke();
      var ex = x + q * Math.cos(3.9), ey = y + q * Math.sin(3.9);
      path(c, [{ x: ex - 12, y: ey + 1 }, { x: ex, y: ey }, { x: ex - 1, y: ey + 13 }]); c.stroke();
    }
    c.restore();
  }

  SS.draw = {
    unit: 1, SERIF: SERIF, SANS: SANS, REST: REST,
    setLayout: setLayout, letterSize: letterSize,
    clamp: clamp, lerp: lerp, out: out, inout: inout, box: box,
    bed: bed, light: light, candle: candle, wheel: wheel, rimPos: rimPos, paper: paper, curl: curl,
    flatHole: flatHole, punchTool: punchTool,
    seal: seal, litStrokes: litStrokes, holeLight: holeLight, ray: ray, bead: bead, crank: crank
  };
  setLayout(true);
})();
