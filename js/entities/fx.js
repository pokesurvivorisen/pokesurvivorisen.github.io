/* ============ fx.js — partículas, números de daño y efectos (pixel art) ============
 * Todo lo puramente visual vive aquí. Nada de esto afecta al gameplay.
 *
 * Todo se dibuja en la rejilla de píxeles del juego (G.Sprites.PX): las
 * partículas son cuadrados, los anillos son puntos y los golpes y rayos se
 * construyen con bloques y con los sprites de G.VFX, para que los efectos
 * casen con los sprites de Mundo Misterioso.
 */
G.FX = (() => {
  const PX = G.Sprites.PX;
  // Topes según la calidad (Ajustes → Gráficos): bajo, medio, alto.
  const CAP_PARTS = [240, 540, 960], CAP_SPRITES = [80, 160, 240], CAP_TEXTS = [24, 42, 64], DENS = [0.35, 0.65, 1];
  const CAP_RINGS = [18, 28, 40], CAP_SLASHES = [14, 22, 32], CAP_BEAMS = [12, 20, 28];
  const EMPTY = {};
  const _beamHW = new Int16Array(256);
  const _beamLo = new Int16Array(256);
  const _beamHi = new Int16Array(256);
  const _slCos = new Float32Array(48);
  const _slSin = new Float32Array(48);
  const _slThick = new Int8Array(48);
  const _spOpts = { angle: 0, scale: 1, alpha: 1, frame: 0 };
  const _beamOpts = { angle: 0.0001, scale: 1.5, frame: 0 };
  const q = () => G.Settings.fx;
  let parts = [], sprites = [], texts = [], rings = [], slashes = [], beams = [];

  function dropAt(arr, i) {
    const last = arr.pop();
    if (i < arr.length) arr[i] = last;
  }

  function clear() { parts = []; sprites = []; texts = []; rings = []; slashes = []; beams = []; }

  const snap = v => Math.round(v / PX) * PX;

  // ---------------- partículas ----------------

  /** Partícula cuadrada. o: { vx, vy, life, size (en píxeles de arte), grav, drag } */
  function px(x, y, color, o) {
    if (parts.length >= CAP_PARTS[q()]) return;
    if (!o) o = EMPTY;
    parts.push({ x, y, vx: o.vx || 0, vy: o.vy || 0, t: 0, life: o.life || 0.4, color,
                 s: (o.size || 1) * PX, grav: o.grav || 0, drag: o.drag == null ? 0.9 : o.drag });
  }

  function burst(x, y, color, n = 8, power = 110) {
    n = Math.max(1, Math.round(n * DENS[q()]));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, s = G.U.rand(power * 0.35, power);
      px(x, y, color, { vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: G.U.rand(0.22, 0.5), size: Math.random() < 0.35 ? 2 : 1 });
    }
  }

  function spark(x, y, color, dirX, dirY, n = 4) {
    n = Math.max(1, Math.round(n * DENS[q()]));
    const base = Math.atan2(dirY, dirX);
    for (let i = 0; i < n; i++) {
      const a = base + G.U.rand(-0.9, 0.9), s = G.U.rand(60, 170);
      px(x, y, color, { vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: G.U.rand(0.14, 0.32) });
    }
  }

  /** Sprite de efecto suelto. o: { vx, vy, life, scale, angle, spin, grav, frameRate, fade } */
  function sp(shape, pal, x, y, o = {}) {
    if (sprites.length >= CAP_SPRITES[q()]) return;
    sprites.push({ shape, pal, x, y, vx: o.vx || 0, vy: o.vy || 0, t: 0, life: o.life || 0.4,
                   scale: o.scale || 1, angle: o.angle || 0, spin: o.spin || 0, grav: o.grav || 0,
                   fr: o.frameRate || 10, fade: o.fade !== false });
  }

  /** Centelleo de shiny (cruz de píxeles que nace y se apaga). */
  function twinkle(x, y) {
    if (sprites.length >= CAP_SPRITES[q()]) return;
    sprites.push({ twinkle: true, x, y, vx: 0, vy: -8, t: 0, life: G.U.rand(0.45, 0.7) });
  }

  /** Partículas de estela de los proyectiles, según el material. */
  function trail(kind, pal, x, y, vx, vy) {
    if (Math.random() > DENS[q()]) return;          // en calidad baja, menos estela
    const P = G.VFX.PAL[pal] || G.VFX.PAL.normal;
    const back = Math.atan2(-vy, -vx);
    const j = () => G.U.rand(-3, 3);
    switch (kind) {
      case 'ember':   px(x + j(), y + j(), P[Math.random() < 0.5 ? 3 : 2], { vx: Math.cos(back) * 30, vy: -40, life: 0.35 }); break;
      case 'drip':    px(x + j(), y + j(), P[3], { vx: Math.cos(back) * 20, vy: 10, grav: 260, life: 0.35 }); break;
      case 'spark':   px(x + j() * 2, y + j() * 2, Math.random() < 0.5 ? P[4] : P[3], { vx: G.U.rand(-60, 60), vy: G.U.rand(-60, 60), life: 0.16 }); break;
      case 'bubbles': px(x + j(), y + j(), P[3], { vy: -35, life: 0.45, size: Math.random() < 0.3 ? 2 : 1 }); break;
      case 'dirt':    px(x + j(), y + j(), P[Math.random() < 0.5 ? 2 : 1], { vx: Math.cos(back) * 25, vy: -20, grav: 300, life: 0.35 }); break;
      case 'wisp':    px(x + j() * 2, y + j() * 2, P[Math.random() < 0.5 ? 1 : 2], { vy: -30, life: 0.5, size: 2 }); break;
      case 'petal':   px(x + j() * 2, y + j() * 2, P[Math.random() < 0.5 ? 3 : 2], { vx: Math.cos(back) * 18 + j() * 6, vy: 12, grav: 40, life: 0.55, size: 2 }); break;
      case 'frost':   px(x + j() * 2, y + j() * 2, P[Math.random() < 0.5 ? 4 : 3], { vx: Math.cos(back) * 24, vy: G.U.rand(-15, 15), life: 0.38, size: 2 }); break;
      case 'void':    px(x + j() * 2, y + j() * 2, P[Math.random() < 0.5 ? 0 : 2], { vx: -Math.cos(back) * 20, vy: -Math.sin(back) * 20, life: 0.35, size: 2 }); break;
    }
  }

  function dmgText(x, y, value, color = '#ffffff', big = false) {
    // Con cientos de golpes por segundo no se leen igual: tope de 70 (los
    // grandes, como "¡Muy eficaz!" o los de jefe, siempre entran).
    // Ajustes → "Números de daño": los números se ocultan; los avisos de texto no.
    if ((typeof value === 'number' || /^-\d/.test(value)) && !G.Settings.get('dmgNumbers')) return;
    if (texts.length >= CAP_TEXTS[q()]) { if (!big) return; texts.shift(); }
    texts.push({ x: x + G.U.rand(-6, 6), y, vy: -46, t: 0, life: big ? 0.95 : 0.62, s: value, color, big });
  }

  /** Anillo de onda (puntos de píxel). */
  function ring(x, y, r0, r1, color, life = 0.3, width = 3) {
    if (rings.length >= CAP_RINGS[q()]) return;
    rings.push({ x, y, r0, r1, color, life, t: 0, width });
  }

  /** Golpe cuerpo a cuerpo. fx: { pal, melee } (ver G.VFX.forMove). */
  function slash(x, y, angle, radius, arc, color, fx = EMPTY) {
    const pal = fx.pal || 'normal';
    if (slashes.length >= CAP_SLASHES[q()]) return;
    slashes.push({ x, y, angle, radius, arc, pal, t: 0, life: 0.22 });
    const mx = x + Math.cos(angle) * radius * 0.7, my = y + Math.sin(angle) * radius * 0.7;
    switch (fx.melee) {
      case 'impact': sp('impact', pal, mx, my, { life: 0.2, scale: 1.5, frameRate: 12, fade: false }); break;
      case 'jaws':   sp('jaws', pal, mx, my, { life: 0.24, scale: 1.5, frameRate: 9, fade: false }); break;
      case 'claw':   sp('claw', pal, mx, my, { life: 0.2, scale: 1.5, angle: angle - Math.PI / 4 }); break;
      case 'vine':
      case 'feather':
        for (let i = 0; i < 4; i++) {
          const a = angle + G.U.rand(-arc / 2, arc / 2), r = radius * G.U.rand(0.5, 1);
          sp('feather', pal, x + Math.cos(a) * r, y + Math.sin(a) * r,
             { vx: Math.cos(a) * 40, vy: Math.sin(a) * 40 + 20, life: 0.45, spin: G.U.rand(-8, 8), grav: 60 });
        }
        break;
      default:
        if (fx.melee && G.VFX.SHAPES[fx.melee]) {
          sp(fx.melee, pal, mx, my, { life: 0.22, scale: 1.5, angle: G.VFX.isDir(fx.melee) ? angle : 0, spin: G.VFX.spins(fx.melee) ? 10 : 0 });
        }
        break;
    }
  }

  /** Rayo recto. fx: { pal, beam } — beam = forma que viaja por él o 'lightning'. */
  function beam(x, y, angle, len, width, color, fx = EMPTY) {
    if (beams.length < CAP_BEAMS[q()]) {
      beams.push({ x, y, angle, len, width, pal: fx.pal || 'normal', shape: fx.beam || null, t: 0, life: 0.2, seed: Math.random() * 100 });
    }
    sp('impact', fx.pal || 'normal', x + Math.cos(angle) * 10, y + Math.sin(angle) * 10, { life: 0.12, scale: 1 });
    sp('impact', fx.pal || 'normal', x + Math.cos(angle) * len, y + Math.sin(angle) * len, { life: 0.18, scale: 1.5 });
  }

  // ---------------- actualización ----------------

  function update(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += dt;
      if (p.t >= p.life) { dropAt(parts, i); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const k = Math.pow(p.drag, dt * 60);
      p.vx *= k; p.vy *= k;
    }
    for (let i = sprites.length - 1; i >= 0; i--) {
      const s = sprites[i];
      s.t += dt;
      if (s.t >= s.life) { dropAt(sprites, i); continue; }
      s.vy += (s.grav || 0) * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.spin) s.angle += s.spin * dt;
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.t += dt;
      if (t.t >= t.life) { dropAt(texts, i); continue; }
      t.y += t.vy * dt; t.vy *= 0.94;
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].t += dt;
      if (rings[i].t >= rings[i].life) dropAt(rings, i);
    }
    for (let i = slashes.length - 1; i >= 0; i--) {
      slashes[i].t += dt;
      if (slashes[i].t >= slashes[i].life) dropAt(slashes, i);
    }
    for (let i = beams.length - 1; i >= 0; i--) {
      beams[i].t += dt;
      if (beams[i].t >= beams[i].life) dropAt(beams, i);
    }
  }

  // ---------------- dibujo ----------------

  // La transparencia va a escalones (1 · ,66 · ,33) para que no parezca vectorial.
  const step = k => k > 0.66 ? 1 : k > 0.33 ? 0.66 : 0.33;

  function drawBeam(ctx, b) {
    const midX = b.x + Math.cos(b.angle) * (b.len * 0.5);
    const midY = b.y + Math.sin(b.angle) * (b.len * 0.5);
    if (!G.Camera.sees(midX, midY, b.len * 0.5 + b.width + 24)) return;

    const k = 1 - b.t / b.life;
    const P = G.VFX.PAL[b.pal] || G.VFX.PAL.normal;
    const a = Math.round(b.angle / (Math.PI / 16)) * (Math.PI / 16);
    ctx.save();
    ctx.translate(snap(b.x), snap(b.y));
    ctx.rotate(a);
    ctx.globalAlpha = step(k);
    const now = performance.now() / 1000;

    if (b.shape === 'lightning') {
      const seg = Math.max(PX * 4, Math.ceil(b.len / 64));
      const t30 = (now * 30) | 0, seedI = b.seed | 0;
      let py = 0, idx = 0;
      ctx.fillStyle = P[3];
      for (let d = 0; d < b.len && idx < 256; d += seg, idx++) {
        const ny = d + seg >= b.len ? 0 : snap((G.U.hash(d | 0, t30, seedI) - 0.5) * b.width);
        const lo = py < ny ? py : ny, hi = py > ny ? py : ny;
        _beamLo[idx] = lo; _beamHi[idx] = hi;
        ctx.fillRect(d - PX, lo - PX * 2, seg + PX * 2, hi - lo + PX * 4);
        py = ny;
      }
      ctx.fillStyle = P[4];
      for (let j = 0, d = 0; j < idx; j++, d += seg) {
        const lo = _beamLo[j], hi = _beamHi[j];
        ctx.fillRect(d, lo - PX, seg, hi - lo + PX * 2);
      }
    } else {
      const seg = Math.max(PX * 5, Math.ceil(b.len / 64));
      const baseW = b.width / 2 * (0.6 + 0.4 * k), phase = now * 30 + b.seed;
      let idx = 0;
      for (let d = 0; d < b.len && idx < 256; d += seg, idx++) {
        const wob = 0.7 + 0.3 * Math.sin(d * 0.18 + phase);
        const hw = Math.max(PX, snap(baseW * wob));
        _beamHW[idx] = hw;
      }
      ctx.fillStyle = P[1];
      for (let j = 0, d = 0; j < idx; j++, d += seg) { const hw = _beamHW[j]; ctx.fillRect(d, -hw - PX, seg, hw * 2 + PX * 2); }
      ctx.fillStyle = P[2];
      for (let j = 0, d = 0; j < idx; j++, d += seg) { const hw = _beamHW[j]; ctx.fillRect(d, -hw, seg, hw * 2); }
      ctx.fillStyle = P[3];
      for (let j = 0, d = 0; j < idx; j++, d += seg) { const shw = snap(_beamHW[j] * 0.55); ctx.fillRect(d, -shw, seg, shw * 2); }
      ctx.fillStyle = P[4];
      ctx.fillRect(0, -PX, b.len, PX * 2);

      // Sprites que viajan por el rayo (llamas, gotas, cristales, ondas).
      if (b.shape) {
        const gap = 38, off = (now * 420) % gap;
        for (let d = off; d < b.len - 6; d += gap) {
          const yo = Math.sin(d * 0.3 + b.seed) * b.width * 0.18;
          _beamOpts.frame = (d / gap + now * 12) | 0;
          G.VFX.draw(ctx, b.shape, b.pal, d, yo, _beamOpts);
        }
      }
    }
    ctx.restore();
  }

  function drawSlash(ctx, s) {
    if (!G.Camera.sees(s.x, s.y, s.radius + 20)) return;
    const k = 1 - s.t / s.life;
    const P = G.VFX.PAL[s.pal] || G.VFX.PAL.normal;
    const half = Math.min(s.arc, 6.2832) / 2;
    const r = s.radius * (0.72 + 0.28 * (1 - k));
    const stepPx = r > 48 ? PX * 2 : PX;
    const n = Math.min(44, Math.max(8, Math.ceil(r * half * 2 / stepPx)));
    const a0 = s.angle - half, da = (half * 2) / n;
    for (let i = 0; i <= n; i++) {
      const a = a0 + i * da;
      _slCos[i] = Math.cos(a);
      _slSin[i] = Math.sin(a);
      _slThick[i] = Math.round(Math.sin(Math.PI * (i / n)) * 3 * k);
    }
    ctx.globalAlpha = step(k);
    ctx.fillStyle = P[1];
    for (let i = 0; i <= n; i++) ctx.fillRect(snap(s.x + _slCos[i] * (r + PX)), snap(s.y + _slSin[i] * (r + PX)), stepPx, stepPx);
    ctx.fillStyle = P[2];
    for (let i = 0; i <= n; i++) {
      const t = _slThick[i], hi = Math.min(t - 1, Math.floor(t / 2));
      for (let j = 0; j <= hi; j++) { const rr = r - j * PX; ctx.fillRect(snap(s.x + _slCos[i] * rr), snap(s.y + _slSin[i] * rr), stepPx, stepPx); }
    }
    ctx.fillStyle = P[3];
    for (let i = 0; i <= n; i++) {
      const t = _slThick[i], lo = Math.floor(t / 2) + 1;
      for (let j = lo; j < t; j++) { const rr = r - j * PX; ctx.fillRect(snap(s.x + _slCos[i] * rr), snap(s.y + _slSin[i] * rr), stepPx, stepPx); }
    }
    ctx.fillStyle = P[4];
    for (let i = 0; i <= n; i++) {
      const t = _slThick[i];
      if (t >= 0) { const rr = r - t * PX; ctx.fillRect(snap(s.x + _slCos[i] * rr), snap(s.y + _slSin[i] * rr), stepPx, stepPx); }
    }
    ctx.globalAlpha = 1;
  }

  function drawRing(ctx, r) {
    const k = r.t / r.life;
    const rad = Math.min(4000, G.U.lerp(r.r0, r.r1, k)) || 0;
    if (!G.Camera.sees(r.x, r.y, rad + 16)) return;
    const n = Math.min(56, Math.max(10, Math.ceil(rad * 6.2832 / (PX * 3))));
    const size = r.width >= 4 || rad > 110 ? PX * 2 : PX;
    ctx.globalAlpha = step(1 - k);
    ctx.fillStyle = r.color;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832;
      ctx.fillRect(snap(r.x + Math.cos(a) * rad), snap(r.y + Math.sin(a) * rad * 0.9), size, size);
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx) {
    for (let i = 0; i < beams.length; i++) drawBeam(ctx, beams[i]);
    for (let i = 0; i < slashes.length; i++) drawSlash(ctx, slashes[i]);
    for (let i = 0; i < rings.length; i++) drawRing(ctx, rings[i]);

    let curAlpha = -1, curColor = '';
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!G.Camera.sees(p.x, p.y, 12)) continue;
      const a = step(1 - p.t / p.life);
      if (a !== curAlpha) { curAlpha = a; ctx.globalAlpha = a; }
      if (p.color !== curColor) { curColor = p.color; ctx.fillStyle = curColor; }
      ctx.fillRect(snap(p.x), snap(p.y), p.s, p.s);
    }
    if (curAlpha !== -1 && curAlpha !== 1) ctx.globalAlpha = 1;

    for (let i = 0; i < sprites.length; i++) {
      const s = sprites[i];
      if (!G.Camera.sees(s.x, s.y, 40)) continue;
      const k = 1 - s.t / s.life;
      if (s.twinkle) { G.Icons.twinkle(ctx, s.x, s.y, s.t / s.life, PX); continue; }
      _spOpts.angle = s.angle;
      _spOpts.scale = s.scale;
      _spOpts.alpha = s.fade ? step(k) : 1;
      _spOpts.frame = Math.floor(s.t * s.fr);
      G.VFX.draw(ctx, s.shape, s.pal, s.x, s.y, _spOpts);
    }

    // Números de daño.
    if (texts.length) {
      const fastText = q() === 0 || texts.length > 26;
      const prevAlign = ctx.textAlign, prevFont = ctx.font;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,.75)';
      let curBig = null;
      for (let i = 0; i < texts.length; i++) {
        const t = texts[i];
        if (!G.Camera.sees(t.x, t.y, 44)) continue;
        const k = 1 - t.t / t.life;
        ctx.globalAlpha = Math.min(1, k * 2.2);
        const big = !!t.big;
        if (big !== curBig) {
          curBig = big;
          ctx.font = (big ? '700 20px' : '700 13px') + ' Pixelify,"Segoe UI",sans-serif';
        }
        if (fastText && !big) {
          ctx.fillStyle = 'rgba(0,0,0,.72)';
          ctx.fillText(t.s, t.x + 1, t.y + 1);
        } else {
          ctx.strokeText(t.s, t.x, t.y);
        }
        ctx.fillStyle = t.color;
        ctx.fillText(t.s, t.x, t.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = prevAlign;
      ctx.font = prevFont;
    }
  }

  return { clear, px, burst, spark, sp, twinkle, trail, dmgText, ring, slash, beam, update, draw,
           get count() { return parts.length + sprites.length + texts.length; } };
})();
