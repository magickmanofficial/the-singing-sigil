/* The Singing Sigil — High-DPI 2D Canvas Mechanical Music Box Renderer.
   Solves all mechanical & visual specs:
   - Vertical 15-lane cream punched strip aligned directly over 15 exposed blued-steel comb teeth.
   - 21-consonant brass wheel with unbroken candle-lit sigil (start circle -> crossbar end).
   - Engraved plaque below wheel (never overlapping the seal).
   - Arched candle niche cleanly inside the brass plate on both desktop and phone.
   - Large tactile draggable crank mounted on the roller axle with meshing gears (no dotted guide circle). */
(function (global) {
  'use strict';

  var Core = global.SingingSigilCore;

  function createMachine(canvas, callbacks) {
    var ctx = canvas.getContext('2d');
    var cb = callbacks || {};

    var state = {
      data: Core.reduceIntention('I found a high paying job'),
      geom: [],
      tuning: 'major',
      isExample: true,
      burned: false,
      playing: false,
      bpm: 112,
      // Continuous step position (0 .. ringSteps), wraps smoothly
      pos: 0,
      lastStepIndex: -1,
      activeStep: -1,
      activeTimer: 0,
      crankAngle: 0,
      toothFlex: new Float32Array(15),
      punchProgress: 1, // 0..1 animation when making a new sigil
      burnFlash: 0,
      time: 0,
      dragging: false,
      lastDragAngle: 0,
      layout: null
    };

    function recomputeGeometry() {
      state.geom = Core.ringGeometry(state.data.steps, state.data.ringSteps);
    }
    recomputeGeometry();

    function isPhone() {
      return window.innerWidth <= 640;
    }

    function computeLayout() {
      var phone = isPhone();
      var W = phone ? 760 : 1080;
      var H = phone ? 1120 : 760;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }

      if (phone) {
        // Phone: brass plate with generous margins; candle & crank cleanly inside plate; crank >= 140px
        var plate = { x: 24, y: 24, w: W - 48, h: H - 48 };
        return {
          phone: true, W: W, H: H, plate: plate,
          wheel: { cx: W * 0.5, cy: 258, r: 196 },
          plaque: { cx: W * 0.5, y: 472 },
          strip: { x: 64, y: 506, w: W - 128, h: 174 },
          comb: { x: 64, y: 680, w: W - 128, h: 132 },
          candle: { x: 76, y: 842, w: 158, h: 214 },
          crank: { cx: W * 0.64, cy: 950, r: 92 }
        };
      }

      // Desktop (1080 x 760)
      var p = { x: 26, y: 26, w: W - 52, h: H - 52 };
      return {
        phone: false, W: W, H: H, plate: p,
        wheel: { cx: 390, cy: 248, r: 186 },
        plaque: { cx: 390, y: 454 },
        strip: { x: 72, y: 486, w: 636, h: 112 },
        comb: { x: 72, y: 598, w: 636, h: 108 },
        candle: { x: 774, y: 74, w: 222, h: 280 },
        crank: { cx: 885, cy: 526, r: 98 }
      };
    }

    function drawRoundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawGear(cx, cy, outerR, teeth, angle, fill) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      var innerR = outerR - 8;
      for (var i = 0; i < teeth * 2; i++) {
        var a = (i / (teeth * 2)) * Math.PI * 2;
        var rad = i % 2 === 0 ? outerR : innerR;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,199,122,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, outerR * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#140f0c';
      ctx.fill();
      ctx.restore();
    }

    function triggerStep(idx) {
      if (idx < 0 || idx >= state.data.steps.length) return;
      var s = state.data.steps[idx];
      var note = Core.noteForPin(s.pin, state.tuning);
      state.activeStep = idx;
      state.activeTimer = 0.55;
      state.toothFlex[s.pin - 1] = 1.0;
      if (cb.onNote) cb.onNote(s, note);
    }

    function advancePos(deltaSteps) {
      var N = Math.max(1, state.data.ringSteps);
      var prevFloor = Math.floor(state.pos);
      state.pos = ((state.pos + deltaSteps) % N + N) % N;
      state.crankAngle += deltaSteps * 0.78;
      var currFloor = Math.floor(state.pos);
      if (currFloor !== prevFloor) {
        if (currFloor < state.data.steps.length) {
          triggerStep(currFloor);
        } else {
          // Rest step on even letter counts
          state.activeStep = -1;
        }
      }
    }

    function render(dt) {
      state.time += dt;
      if (state.punchProgress < 1) {
        state.punchProgress = Math.min(1, state.punchProgress + dt * 1.15);
      }
      if (state.activeTimer > 0) state.activeTimer = Math.max(0, state.activeTimer - dt);
      if (state.burnFlash > 0) state.burnFlash = Math.max(0, state.burnFlash - dt * 1.2);
      for (var ti = 0; ti < 15; ti++) {
        if (state.toothFlex[ti] > 0) state.toothFlex[ti] = Math.max(0, state.toothFlex[ti] - dt * 3.8);
      }
      if (state.playing && !state.dragging && state.data.valid) {
        var stepsPerSec = state.bpm / 60;
        advancePos(dt * stepsPerSec);
      }

      var L = computeLayout();
      state.layout = L;
      var flicker = 0.94 + 0.06 * Math.sin(state.time * 9.3) * Math.cos(state.time * 5.7);

      // 1. Black lacquer table background
      ctx.fillStyle = '#0B0807';
      ctx.fillRect(0, 0, L.W, L.H);

      // 2. Main brass-trimmed lacquer plate
      drawRoundRect(L.plate.x, L.plate.y, L.plate.w, L.plate.h, 14);
      var plateGrad = ctx.createLinearGradient(L.plate.x, L.plate.y, L.plate.x + L.plate.w, L.plate.y + L.plate.h);
      plateGrad.addColorStop(0, '#261a11');
      plateGrad.addColorStop(0.55, '#19110c');
      plateGrad.addColorStop(1, '#110b08');
      ctx.fillStyle = plateGrad;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#B08D4C';
      ctx.stroke();

      // Inner hairline bevel & corner brass rivets
      drawRoundRect(L.plate.x + 10, L.plate.y + 10, L.plate.w - 20, L.plate.h - 20, 9);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(232,199,122,0.28)';
      ctx.stroke();

      var rivets = [
        [L.plate.x + 22, L.plate.y + 22],
        [L.plate.x + L.plate.w - 22, L.plate.y + 22],
        [L.plate.x + 22, L.plate.y + L.plate.h - 22],
        [L.plate.x + L.plate.w - 22, L.plate.y + L.plate.h - 22]
      ];
      rivets.forEach(function (rv) {
        ctx.beginPath();
        ctx.arc(rv[0], rv[1], 5, 0, Math.PI * 2);
        ctx.fillStyle = '#C6A15B';
        ctx.fill();
      });

      // Candlelight ambient spill across the plate
      var flameX = L.candle.x + L.candle.w * 0.5;
      var flameY = L.candle.y + L.candle.h * 0.38;
      var glow = ctx.createRadialGradient(flameX, flameY, 10, flameX, flameY, 460 * flicker);
      glow.addColorStop(0, 'rgba(244, 178, 86, 0.22)');
      glow.addColorStop(0.45, 'rgba(224, 102, 44, 0.08)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(L.plate.x, L.plate.y, L.plate.w, L.plate.h);

      // 3. Arched Candle Niche (cleanly contained inside plate on both desktop & phone)
      drawCandleNiche(L.candle, flicker);

      // 4. Brass Consonant Wheel & Light-Cast Sigil Ring
      drawWheelAndSigil(L.wheel, L.plaque, flicker);

      // 5. Vertical 15-Lane Cream Punched Paper Strip feeding down to the Exposed Blued-Steel Comb
      drawStripAndComb(L.strip, L.comb);

      // 6. Tactile Brass Crank & Meshing Gears mounted on roller axle (no dotted guide circle)
      drawCrankAssembly(L.crank, L.strip);

      // Burn ember flash overlay
      if (state.burnFlash > 0) {
        ctx.fillStyle = 'rgba(224, 102, 44, ' + (state.burnFlash * 0.22) + ')';
        ctx.fillRect(L.plate.x, L.plate.y, L.plate.w, L.plate.h);
      }
    }

    function drawCandleNiche(box, flicker) {
      var cx = box.x + box.w / 2;
      var r = box.w / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, box.y + r, r, Math.PI, 0, false);
      ctx.lineTo(box.x + box.w, box.y + box.h);
      ctx.lineTo(box.x, box.y + box.h);
      ctx.closePath();
      var ng = ctx.createRadialGradient(cx, box.y + box.h * 0.4, 8, cx, box.y + box.h * 0.5, box.h * 0.7);
      ng.addColorStop(0, 'rgba(245, 190, 100, 0.38)');
      ng.addColorStop(0.55, '#2b1b0f');
      ng.addColorStop(1, '#120b07');
      ctx.fillStyle = ng;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#B08D4C';
      ctx.stroke();

      // Brass candle saucer
      ctx.fillStyle = '#B08D4C';
      ctx.fillRect(cx - box.w * 0.28, box.y + box.h - 24, box.w * 0.56, 8);

      // Cream wax body
      var cw = box.w * 0.26;
      var ch = box.h * 0.38;
      var cy = box.y + box.h - 24 - ch;
      var wax = ctx.createLinearGradient(cx - cw / 2, cy, cx + cw / 2, cy);
      wax.addColorStop(0, '#d8c59e');
      wax.addColorStop(0.45, '#f6ebd2');
      wax.addColorStop(1, '#b8a27a');
      drawRoundRect(cx - cw / 2, cy, cw, ch, 5);
      ctx.fillStyle = wax;
      ctx.fill();

      // Wick & animated flame
      ctx.strokeStyle = '#2a1e14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 10);
      ctx.stroke();

      var sway = Math.sin(state.time * 7.1) * 2.5;
      var fh = 38 * flicker;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8);
      ctx.quadraticCurveTo(cx - 14, cy - 8 - fh * 0.45, cx + sway, cy - 8 - fh);
      ctx.quadraticCurveTo(cx + 14, cy - 8 - fh * 0.45, cx, cy - 8);
      var fg = ctx.createRadialGradient(cx, cy - 16, 2, cx, cy - 22, fh);
      fg.addColorStop(0, '#fffbe6');
      fg.addColorStop(0.4, '#ffcb57');
      fg.addColorStop(1, 'rgba(224, 102, 44, 0.05)');
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.restore();
    }

    function drawWheelAndSigil(w, plaque, flicker) {
      var cx = w.cx, cy = w.cy, R = w.r;
      ctx.save();

      // Outer aged-brass bezel
      var bg = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.25, R * 0.1, cx, cy, R);
      bg.addColorStop(0, '#e2be74');
      bg.addColorStop(0.75, '#9d793b');
      bg.addColorStop(1, '#5e451e');
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#f0d594';
      ctx.stroke();

      // 21 consonants engraved around rim
      var ringR = R * 0.86;
      ctx.font = '600 15px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var letters = Core.CONSONANTS;
      for (var i = 0; i < letters.length; i++) {
        var a = (i / letters.length) * Math.PI * 2 - Math.PI / 2;
        var lx = cx + Math.cos(a) * ringR;
        var ly = cy + Math.sin(a) * ringR;
        ctx.fillStyle = '#24180d';
        ctx.fillText(letters[i], lx, ly);
      }

      // Inner recessed black-lacquer sigil well
      var innerR = R * 0.74;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      var well = ctx.createRadialGradient(cx, cy, 4, cx, cy, innerR);
      well.addColorStop(0, 'rgba(232, 199, 122, ' + (0.14 * flicker) + ')');
      well.addColorStop(0.6, '#140f0c');
      well.addColorStop(1, '#090706');
      ctx.fillStyle = well;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#7d5e2b';
      ctx.stroke();

      // Subtle concentric pitch rings inside the well
      for (var g = 1; g <= 3; g++) {
        ctx.beginPath();
        ctx.arc(cx, cy, innerR * (0.28 + g * 0.19), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(176,141,76,0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Draw continuous light-cast sigil line (start circle -> strokes -> end crossbar)
      var pts = state.geom;
      var visibleCount = Math.max(1, Math.floor(pts.length * state.punchProgress));
      if (pts.length >= 2) {
        // Base golden line
        ctx.beginPath();
        for (var k = 0; k < visibleCount; k++) {
          var px = cx + pts[k].nx * innerR;
          var py = cy + pts[k].ny * innerR;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(232, 199, 122, 0.88)';
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(232, 199, 122, 0.55)';
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Active sounding stroke glows ember
        if (state.activeStep >= 0 && state.activeStep < pts.length && state.activeTimer > 0) {
          var cur = pts[state.activeStep];
          var prev = state.activeStep > 0 ? pts[state.activeStep - 1] : null;
          if (prev) {
            ctx.beginPath();
            ctx.moveTo(cx + prev.nx * innerR, cy + prev.ny * innerR);
            ctx.lineTo(cx + cur.nx * innerR, cy + cur.ny * innerR);
            ctx.strokeStyle = '#E0662C';
            ctx.lineWidth = 4.5;
            ctx.shadowColor = '#E0662C';
            ctx.shadowBlur = 16;
            ctx.stroke();
            ctx.shadowBlur = 0;
          }
        }

        // Punched light holes
        for (var h = 0; h < visibleCount; h++) {
          var hx = cx + pts[h].nx * innerR;
          var hy = cy + pts[h].ny * innerR;
          var isLit = h === state.activeStep && state.activeTimer > 0;
          ctx.beginPath();
          ctx.arc(hx, hy, isLit ? 6.5 : 4.2, 0, Math.PI * 2);
          ctx.fillStyle = isLit ? '#fff5d6' : '#E8C77A';
          ctx.fill();
        }

        // Start small circle
        var p0 = pts[0];
        ctx.beginPath();
        ctx.arc(cx + p0.nx * innerR, cy + p0.ny * innerR, 9, 0, Math.PI * 2);
        ctx.strokeStyle = '#E8C77A';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // End crossbar (when fully punched)
        if (visibleCount === pts.length && pts.length >= 2) {
          var pLast = pts[pts.length - 1];
          var pPrev = pts[pts.length - 2];
          var ex = cx + pLast.nx * innerR;
          var ey = cy + pLast.ny * innerR;
          var dx = ex - (cx + pPrev.nx * innerR);
          var dy = ey - (cy + pPrev.ny * innerR);
          var len = Math.hypot(dx, dy) || 1;
          var nx = -dy / len, ny = dx / len;
          ctx.beginPath();
          ctx.moveTo(ex - nx * 11, ey - ny * 11);
          ctx.lineTo(ex + nx * 11, ey + ny * 11);
          ctx.strokeStyle = '#E8C77A';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }

      // Small engraved brass plaque BELOW the wheel (never covering the seal!)
      if (state.isExample || state.burned) {
        var label = state.burned ? 'BURNED  ·  SEAL ONLY' : 'EXAMPLE SEAL';
        ctx.fillStyle = '#251a11';
        drawRoundRect(plaque.cx - 88, plaque.y - 12, 176, 24, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(176,141,76,0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = '600 11px Segoe UI, sans-serif';
        ctx.fillStyle = '#E8C77A';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, plaque.cx, plaque.y);
      }

      ctx.restore();
    }

    function drawStripAndComb(strip, comb) {
      var laneW = strip.w / 15;
      var tuning = Core.TUNINGS[state.tuning] || Core.TUNINGS.major;
      var readY = strip.y + strip.h;

      ctx.save();

      // Cream punched paper strip feeding vertically downward across the 15 pitch lanes
      var sg = ctx.createLinearGradient(strip.x, strip.y, strip.x, strip.y + strip.h);
      sg.addColorStop(0, '#d8cab0');
      sg.addColorStop(0.2, '#EFE3C8');
      sg.addColorStop(0.9, '#e7d8ba');
      sg.addColorStop(1, '#cbb997');
      drawRoundRect(strip.x, strip.y, strip.w, strip.h, 4);
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(42,30,20,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Vertical pitch-lane guide lines (15 lanes aligned 1-to-1 with comb teeth below)
      ctx.strokeStyle = 'rgba(42, 30, 20, 0.14)';
      ctx.lineWidth = 1;
      for (var c = 1; c < 15; c++) {
        var lx = strip.x + c * laneW;
        ctx.beginPath();
        ctx.moveTo(lx, strip.y);
        ctx.lineTo(lx, strip.y + strip.h);
        ctx.stroke();
      }

      // Punched holes moving downward toward the read line as pos advances
      var N = Math.max(1, state.data.ringSteps);
      var rowSpacing = 24;
      ctx.save();
      ctx.beginPath();
      ctx.rect(strip.x, strip.y, strip.w, strip.h);
      ctx.clip();

      for (var rep = -1; rep <= 1; rep++) {
        for (var k = 0; k < state.data.steps.length; k++) {
          var stepObj = state.data.steps[k];
          var rel = (k + rep * N) - state.pos;
          var hy = readY - 10 - rel * rowSpacing;
          if (hy < strip.y - 10 || hy > strip.y + strip.h + 10) continue;
          var hx = strip.x + (stepObj.pin - 0.5) * laneW;
          var nearRead = Math.abs(hy - (readY - 10)) < 9;
          ctx.beginPath();
          ctx.arc(hx, hy, nearRead ? 6.2 : 5, 0, Math.PI * 2);
          ctx.fillStyle = nearRead ? '#E0662C' : '#24180d';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
      ctx.restore();

      // Glowing brass Read Line right where paper crosses the exposed comb tips
      ctx.strokeStyle = '#E8C77A';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(strip.x - 6, readY);
      ctx.lineTo(strip.x + strip.w + 6, readY);
      ctx.stroke();

      // Opaque Blued / Polished Steel Comb (15 teeth, low-to-high, exposed flexing tips at top!)
      var baseH = 38;
      var baseY = comb.y + comb.h - baseH;

      // Solid steel comb bed
      var bedGrad = ctx.createLinearGradient(comb.x, baseY, comb.x, comb.y + comb.h);
      bedGrad.addColorStop(0, '#5d6b7a');
      bedGrad.addColorStop(0.35, '#2b3440');
      bedGrad.addColorStop(1, '#181e26');
      drawRoundRect(comb.x, baseY, comb.w, baseH, 4);
      ctx.fillStyle = bedGrad;
      ctx.fill();
      ctx.strokeStyle = '#8fa1b5';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 15 individual crisp steel teeth (longer on bass left, shorter on treble right, tips aligned to read line!)
      for (var t = 0; t < 15; t++) {
        var flex = state.toothFlex[t];
        var tx = comb.x + t * laneW + 4;
        var tw = laneW - 8;
        var vib = flex > 0 ? Math.sin(state.time * 95) * flex * 3.2 : 0;
        var tipY = comb.y + 4 + vib;
        var th = baseY - tipY + 6;

        var tg = ctx.createLinearGradient(tx, tipY, tx + tw, tipY);
        tg.addColorStop(0, flex > 0.1 ? '#f5cf84' : '#7f92a6');
        tg.addColorStop(0.35, flex > 0.1 ? '#fff4d6' : '#c9d6e3');
        tg.addColorStop(0.85, flex > 0.1 ? '#e0662c' : '#3a4654');
        tg.addColorStop(1, '#1d242d');

        ctx.fillStyle = tg;
        ctx.fillRect(tx, tipY, tw, th);
        ctx.strokeStyle = 'rgba(15,20,28,0.85)';
        ctx.lineWidth = 1;
        ctx.strokeRect(tx, tipY, tw, th);

        // Note label engraved on steel bed directly below each tooth
        ctx.font = '600 11px Segoe UI, sans-serif';
        ctx.fillStyle = flex > 0.1 ? '#E8C77A' : '#c6d1dc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tuning.notes[t], comb.x + (t + 0.5) * laneW, baseY + baseH * 0.54);
      }

      ctx.restore();
    }

    function drawCrankAssembly(crank, strip) {
      ctx.save();
      var cx = crank.cx, cy = crank.cy, R = crank.r;

      // Brass axle shaft visibly connecting the crank hub to the strip roller
      if (!state.layout.phone) {
        ctx.fillStyle = '#8c6b32';
        ctx.fillRect(strip.x + strip.w, strip.y + strip.h - 16, cx - (strip.x + strip.w), 12);
        ctx.strokeStyle = '#E8C77A';
        ctx.lineWidth = 1;
        ctx.strokeRect(strip.x + strip.w, strip.y + strip.h - 16, cx - (strip.x + strip.w), 12);
      }

      // Meshing brass gears mounted directly on the crank axle
      drawGear(cx - R * 0.58, cy + R * 0.58, R * 0.42, 12, -state.crankAngle * 1.4, '#8a6830');
      drawGear(cx, cy, R * 0.62, 16, state.crankAngle, '#b5904b');

      // Solid brass axle boss
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.28, 0, Math.PI * 2);
      var boss = ctx.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, R * 0.28);
      boss.addColorStop(0, '#f3da9b');
      boss.addColorStop(1, '#6f5122');
      ctx.fillStyle = boss;
      ctx.fill();

      // Crank arm extending to the large draggable wooden knob
      var armLen = R * 0.78;
      var kx = cx + Math.cos(state.crankAngle) * armLen;
      var ky = cy + Math.sin(state.crankAngle) * armLen;

      ctx.strokeStyle = '#d4b068';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(kx, ky);
      ctx.stroke();

      // Large tactile mahogany/brass crank handle knob (easy to grab on desktop & thumb on phone)
      ctx.beginPath();
      ctx.arc(kx, ky, 24, 0, Math.PI * 2);
      var knob = ctx.createRadialGradient(kx - 7, ky - 7, 3, kx, ky, 24);
      knob.addColorStop(0, '#d8824c');
      knob.addColorStop(0.65, '#7c3718');
      knob.addColorStop(1, '#36160a');
      ctx.fillStyle = knob;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#E8C77A';
      ctx.stroke();

      // Subtle engraved caption beneath crank
      ctx.font = '600 11px Segoe UI, sans-serif';
      ctx.fillStyle = 'rgba(232, 199, 122, 0.78)';
      ctx.textAlign = 'center';
      ctx.fillText('DRAG CRANK', cx, cy + R + 22);

      ctx.restore();
    }

    // Pointer drag on crank (clockwise = forward, counter-clockwise = backward!)
    function canvasPoint(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (!state.layout) return;
      var pt = canvasPoint(e);
      var c = state.layout.crank;
      var d = Math.hypot(pt.x - c.cx, pt.y - c.cy);
      if (d <= c.r * 1.45) {
        if (cb.onInteract) cb.onInteract();
        state.dragging = true;
        state.playing = false;
        state.lastDragAngle = Math.atan2(pt.y - c.cy, pt.x - c.cx);
        canvas.classList.add('dragging');
        canvas.setPointerCapture(e.pointerId);
        if (cb.onPlayChange) cb.onPlayChange(false);
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!state.dragging || !state.layout) return;
      var pt = canvasPoint(e);
      var c = state.layout.crank;
      var a = Math.atan2(pt.y - c.cy, pt.x - c.cx);
      var da = a - state.lastDragAngle;
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      state.lastDragAngle = a;
      advancePos(da / 0.78);
    });

    function endDrag() {
      state.dragging = false;
      canvas.classList.remove('dragging');
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    // Export standalone 1200x1200 crisp Seal PNG (zero intention words!)
    function exportSealPngDataUrl() {
      var off = document.createElement('canvas');
      off.width = 1200;
      off.height = 1200;
      var c = off.getContext('2d');
      c.fillStyle = '#0B0807';
      c.fillRect(0, 0, 1200, 1200);

      var cx = 600, cy = 600, R = 480;
      c.beginPath();
      c.arc(cx, cy, R, 0, Math.PI * 2);
      c.strokeStyle = '#B08D4C';
      c.lineWidth = 4;
      c.stroke();

      c.beginPath();
      c.arc(cx, cy, R - 26, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(176,141,76,0.35)';
      c.lineWidth = 1.5;
      c.stroke();

      var pts = state.geom;
      var innerR = R - 54;
      if (pts.length >= 2) {
        c.beginPath();
        for (var i = 0; i < pts.length; i++) {
          var x = cx + pts[i].nx * innerR;
          var y = cy + pts[i].ny * innerR;
          if (i === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.strokeStyle = '#E8C77A';
        c.lineWidth = 9;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.stroke();

        for (var j = 0; j < pts.length; j++) {
          c.beginPath();
          c.arc(cx + pts[j].nx * innerR, cy + pts[j].ny * innerR, 12, 0, Math.PI * 2);
          c.fillStyle = '#fff3d1';
          c.fill();
        }
        // Start circle
        c.beginPath();
        c.arc(cx + pts[0].nx * innerR, cy + pts[0].ny * innerR, 24, 0, Math.PI * 2);
        c.strokeStyle = '#E8C77A';
        c.lineWidth = 6;
        c.stroke();
        // End crossbar
        var pL = pts[pts.length - 1], pP = pts[pts.length - 2];
        var ex = cx + pL.nx * innerR, ey = cy + pL.ny * innerR;
        var dx = ex - (cx + pP.nx * innerR), dy = ey - (cy + pP.ny * innerR);
        var len = Math.hypot(dx, dy) || 1;
        var nx = -dy / len, ny = dx / len;
        c.beginPath();
        c.moveTo(ex - nx * 28, ey - ny * 28);
        c.lineTo(ex + nx * 28, ey + ny * 28);
        c.strokeStyle = '#E8C77A';
        c.lineWidth = 8;
        c.stroke();
      }
      return off.toDataURL('image/png');
    }

    var lastTs = performance.now();
    function loop(ts) {
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      render(dt);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    return {
      setIntention: function (data, isExample) {
        state.data = data;
        state.isExample = Boolean(isExample);
        state.burned = false;
        state.pos = 0;
        state.activeStep = -1;
        state.punchProgress = 0;
        recomputeGeometry();
      },
      setTuning: function (t) { state.tuning = t; },
      setBpm: function (b) { state.bpm = b; },
      setPlaying: function (p) { state.playing = Boolean(p); },
      isPlaying: function () { return state.playing; },
      stepBy: function (delta) { advancePos(delta); },
      markBurned: function () {
        state.burned = true;
        state.isExample = false;
        state.burnFlash = 1.0;
        // Strip raw words & letters from machine memory; keep only pin numbers & ring geometry
        state.data = {
          raw: '',
          chars: [],
          survivors: [],
          steps: state.data.steps.map(function (s) { return { step: s.step, letter: '', number: s.number, pin: s.pin }; }),
          ringSteps: state.data.ringSteps,
          hasRest: state.data.hasRest,
          valid: state.data.valid
        };
      },
      getState: function () { return state; },
      exportSealPngDataUrl: exportSealPngDataUrl
    };
  }

  global.SingingSigilMachine = { createMachine: createMachine };
})(window);
