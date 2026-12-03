/* ============ hud.js — interfaz dentro del canvas ============
 * Se dibuja en coordenadas de PANTALLA (sin la transformación de cámara).
 */
G.HUD = (() => {
  const F = (w, s) => `${w} ${s}px Pixelify,"Segoe UI",system-ui,sans-serif`;

  /** Cartel encima de una esfera: su nombre y, con el ratón encima, también lo que hace. */
  function orbTip(ctx, id, cx, by, full, w) {
    const o = G.Orbs.BY[id], name = G.T(o.name);
    const lines = [];
    if (full) {
      ctx.font = F(600, 11);
      let cur = '';
      for (const word of G.T(o.desc).split(' ')) {
        const t = cur ? cur + ' ' + word : word;
        if (ctx.measureText(t).width > 240 && cur) { lines.push(cur); cur = word; } else cur = t;
      }
      if (cur) lines.push(cur);
    }
    ctx.font = F(800, 12);
    let bw = ctx.measureText(name).width;
    ctx.font = F(600, 11);
    for (const l of lines) bw = Math.max(bw, ctx.measureText(l).width);
    bw += 16;
    const bh = 20 + lines.length * 14, bx = G.U.clamp(cx - bw / 2, 4, w - bw - 4), y = by - bh;
    ctx.save();
    roundRect(ctx, bx, y, bw, bh, 8);
    ctx.fillStyle = 'rgba(10,14,28,.92)'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = o.col; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = F(800, 12); ctx.fillStyle = o.col;
    ctx.fillText(name, bx + bw / 2, y + 14);
    ctx.font = F(600, 11); ctx.fillStyle = '#e6ecff';
    lines.forEach((l, k) => ctx.fillText(l, bx + bw / 2, y + 28 + k * 14));
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function bar(ctx, x, y, w, h, frac, col, bg = 'rgba(0,0,0,.55)') {
    roundRect(ctx, x, y, w, h, h / 2); ctx.fillStyle = bg; ctx.fill();
    if (frac > 0) {
      ctx.save();
      roundRect(ctx, x, y, w, h, h / 2); ctx.clip();
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w * G.U.clamp(frac, 0, 1), h);
      ctx.restore();
    }
  }

  function draw(ctx, w, h, pl, st) {
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    G.Touch.clearButtons();
    const touch = G.Touch.active;

    // ---------- barra de experiencia (borde superior) ----------
    const xpF = pl.xp / pl.xpNext;
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillRect(0, 0, w, 7);
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#4fd1ff'); g.addColorStop(1, '#a98bff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w * G.U.clamp(xpF, 0, 1), 7);

    // ---------- vida + nivel ----------
    const sa = G.Touch.safeArea(), narrow = w < 520;
    const px = (narrow ? 12 : 16) + sa.left, py = (narrow ? 14 : 20) + sa.top;     // lejos de la muesca del iPhone
    ctx.font = F(800, 13);
    ctx.fillStyle = '#eaf2ff';
    ctx.textAlign = 'left';
    ctx.fillText(pl.mon.name, px, py + 10);

    ctx.font = F(700, 11);
    ctx.fillStyle = '#ffcb3d';
    ctx.fillText('Nv. ' + pl.level, px, py + 26);

    const hpW = narrow ? Math.min(168, Math.max(92, w - px - (touch ? 68 : 16) - sa.right - 52)) : 168;
    bar(ctx, px + 48, py + 17, hpW, 11, pl.hp / pl.maxHp, '#ff5f6d');
    ctx.font = F(700, 10);
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.textAlign = 'center';
    ctx.fillText(Math.ceil(pl.hp) + ' / ' + Math.round(pl.maxHp), px + 48 + hpW / 2, py + 26);

    // ---------- reloj / bioma / kills ----------
    let buffY = py + 34;
    if (narrow) {
      ctx.textAlign = 'left';
      ctx.font = F(800, 18);
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      const clk = G.U.mmss(st.time);
      ctx.fillText(clk, px, py + 50);
      const cw = ctx.measureText(clk).width + 8;
      ctx.font = F(600, 9);
      ctx.fillStyle = '#8fa3c4';
      ctx.fillText(pl.kills + ' K.O. · ' + pl.coins + ' $', px + cw, py + 49);
      buffY = py + 58;
    } else {
      ctx.textAlign = 'center';
      ctx.font = F(800, 26);
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      ctx.fillText(G.U.mmss(st.time), w / 2, 42);
      ctx.font = F(600, 10);
      ctx.fillStyle = '#8fa3c4';
      ctx.fillText(G.World.biomeName().toUpperCase() + '  ·  ' + pl.kills + ' DERROTADOS  ·  ' + pl.coins + ' MONEDAS', w / 2, 58);
    }

    // buffs activos
    const COL = { atk: '#ff6b4d', patk: '#ff6b4d', satk: '#c47bff', spd: '#7fe0ff', def: '#b0b8c8', regen: '#5fe08a' };
    const LBL = { atk: 'ATK', patk: 'ATK', satk: 'AT.E', spd: 'VEL', def: 'DEF', regen: 'REG' };
    let bx = px;
    ctx.textAlign = 'left';
    for (const k in pl.buffs) {
      const b = pl.buffs[k];
      if (b.n <= 0) continue;
      ctx.font = F(800, 9);
      const txt = LBL[k] + ' ×' + b.n;
      const tw = ctx.measureText(txt).width + 12;
      roundRect(ctx, bx, buffY, tw, 15, 7);
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fill();
      ctx.fillStyle = COL[k];
      ctx.fillText(txt, bx + 6, buffY + 11);
      bx += tw + 5;
    }

    // ---------- clima (arriba a la derecha) ----------
    const wx = G.Weather.current;
    if (wx) {
      ctx.font = F(800, 11);
      ctx.textAlign = 'left';
      const txt = wx.name.toUpperCase() + ' · ' + Math.ceil(wx.left) + 's';
      const tw = ctx.measureText(txt).width + 40;
      const x0 = narrow ? w - tw - 14 - sa.right : w - tw - 16 - sa.right - (touch ? 56 : 0);
      const y0 = narrow ? (touch ? 58 + sa.top : 14 + sa.top) : 14 + sa.top;
      roundRect(ctx, x0, y0, tw, 26, 9);
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fill();
      G.Icons.draw(ctx, wx.icon, x0 + 6, y0 + 3, 20);
      ctx.fillStyle = wx.color;
      ctx.fillText(txt, x0 + 32, y0 + 17);
    }

    // FORK : minimap, sous la météo (ui/minimap.js).
    G.Minimap.draw(ctx, w, h, pl, touch, sa);

    // ---------- barra del jefe ----------
    const boss = G.EnemyMgr.all().find(e => e.boss && !e.dead);
    const bossY = narrow ? buffY + (bx > px ? 20 : 2) : 70;
    if (boss) {
      const bw = Math.min(420, w - 32 - sa.left - sa.right);
      bar(ctx, (w - bw) / 2, bossY, bw, 12, boss.hp / boss.maxHp, '#ffcb3d');
      ctx.font = F(800, 10);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#20160a';
      ctx.fillText(boss.name.toUpperCase(), w / 2, bossY + 10);
    }

    // ---------- aviso ----------
    // ---------- shinies fuera de pantalla: destello en el borde ----------
    const cam = G.Camera, pulse = 0.6 + Math.sin(performance.now() / 160) * 0.4;
    for (const e of G.EnemyMgr.shinies()) {
      const sx = (e.x - cam.left()) * cam.scale, sy = (e.y - cam.top()) * cam.scale;
      if (sx > 0 && sx < w && sy > 0 && sy < h) continue;
      const M = 34;
      const ex = G.U.clamp(sx, M, w - M), ey = G.U.clamp(sy, M + 60, h - M - 70);
      const a = Math.atan2(sy - ey, sx - ex);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.translate(ex, ey);
      ctx.fillStyle = '#9ae6ff';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 24, Math.sin(a) * 24);
      ctx.lineTo(Math.cos(a + 2.5) * 12, Math.sin(a + 2.5) * 12);
      ctx.lineTo(Math.cos(a - 2.5) * 12, Math.sin(a - 2.5) * 12);
      ctx.fill();
      ctx.globalAlpha = 1;
      G.Icons.draw(ctx, 'shiny', -12, -12, 24);
      ctx.restore();
    }

    // Poder de altar activo.
    if (pl.power) {
      const pw = pl.power, txt = pw.def.name.toUpperCase() + ' ' + Math.ceil(pw.t) + 's';
      ctx.font = F(800, 9);
      ctx.textAlign = 'left';
      const tw = ctx.measureText(txt).width + 12;
      roundRect(ctx, bx, buffY, tw, 15, 7);
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fill();
      ctx.fillStyle = pw.def.color;
      ctx.fillText(txt, bx + 6, buffY + 11);
      bx += tw + 5;
    }

    if (G.Coop.active) drawCoop(ctx, w, h, pl, px, Math.max(buffY + (bx > px ? 22 : 6), boss ? bossY + 18 : 0));

    // Grieta: flecha grande que late en el borde si no se ve, y si se ve, una
    // flecha que bota encima; en la arena, cuenta atrás.
    const rift = G.Rift.rift;
    if (rift) {
      const sx = (rift.x - cam.left()) * cam.scale, sy = (rift.y - 40 - cam.top()) * cam.scale;
      const now = performance.now() / 1000, beat = 0.5 + Math.sin(now * 7) * 0.5;
      const label = 'GRIETA · ' + Math.round(G.U.dist(pl.x, pl.y, rift.x, rift.y) / 32) + ' m · ' + Math.ceil(rift.ttl) + ' s';
      const off = sx < 0 || sx > w || sy < 0 || sy > h;
      ctx.save();
      if (off) {
        const M = 52, ex = G.U.clamp(sx, M, w - M), ey = G.U.clamp(sy, M + 70, h - M - 80);
        const a = Math.atan2(sy - ey, sx - ex), ca = Math.cos(a), sa = Math.sin(a);
        ctx.translate(ex, ey);
        // Halo que late.
        ctx.globalAlpha = 0.18 + beat * 0.22;
        ctx.fillStyle = '#b48aff';
        ctx.beginPath(); ctx.arc(0, 0, 30 + beat * 8, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 1;
        const tri = (k) => {
          ctx.beginPath();
          ctx.moveTo(ca * 40 * k, sa * 40 * k);
          ctx.lineTo(Math.cos(a + 2.45) * 20 * k, Math.sin(a + 2.45) * 20 * k);
          ctx.lineTo(Math.cos(a - 2.45) * 20 * k, Math.sin(a - 2.45) * 20 * k);
          ctx.closePath();
        };
        tri(1.12); ctx.fillStyle = '#1a0b33'; ctx.fill();
        tri(1); ctx.fillStyle = beat > 0.5 ? '#e2d0ff' : '#a06bff'; ctx.fill();
        ctx.font = F(800, 12);
        ctx.textAlign = ca > 0.3 ? 'right' : ca < -0.3 ? 'left' : 'center';
        const lx = -ca * 34, ly = -sa * 30 + 4;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.85)';
        ctx.strokeText(label, lx, ly);
        ctx.fillStyle = '#e2d0ff';
        ctx.fillText(label, lx, ly);
      } else {
        // Encima de la grieta: flecha hacia abajo que bota.
        const by = sy - 46 - Math.abs(Math.sin(now * 4)) * 10;
        ctx.translate(sx, by);
        ctx.beginPath(); ctx.moveTo(-15, -12); ctx.lineTo(15, -12); ctx.lineTo(0, 8); ctx.closePath();
        ctx.lineWidth = 4; ctx.strokeStyle = '#1a0b33'; ctx.stroke();
        ctx.fillStyle = beat > 0.5 ? '#e2d0ff' : '#a06bff'; ctx.fill();
        ctx.font = F(800, 11); ctx.textAlign = 'center';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.85)';
        const l2 = 'GRIETA · ' + Math.ceil(rift.ttl) + ' s';
        ctx.strokeText(l2, 0, -18); ctx.fillStyle = '#e2d0ff'; ctx.fillText(l2, 0, -18);
      }
      ctx.restore();
    }
    if (G.Rift.inArena) {
      ctx.textAlign = 'center';
      ctx.font = F(800, 12);
      ctx.fillStyle = '#d9c2ff';
      // (FORK : donjon secret et labyrinthe souterrain ont leur nom : systems/landmarks.js.)
      const sp = G.Rift.arena && G.Rift.arena.spec, nm = sp && sp.id === 'maze' ? 'LABERINTO' : sp && sp.id === 'dungeon' ? 'MAZMORRA' : 'GRIETA';
      ctx.fillText(nm + ' · ' + G.U.mmss(G.Rift.timeLeft), w / 2, boss ? bossY + 26 : (narrow ? buffY + (bx > px ? 26 : 12) : 76));
    }

    // Eventos: cuenta atrás, flecha al Pokémon perdido / a la marca y a los duendes.
    G.Events.drawHud(ctx, w, h, pl, F);
    G.EventEngine.drawHud(ctx, w, h, pl, F);   // FORK : événements du moteur (systems/event-engine.js)

    // Aviso propio al abrirse una grieta (no lo tapan los otros avisos).
    if (rift && rift.t < 4.5) {
      const a = Math.min(1, rift.t * 4, (4.5 - rift.t) * 2), pop = 1 + Math.max(0, 0.25 - rift.t) * 1.6;
      const y0 = h * 0.2;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(w / 2, y0); ctx.scale(pop, pop);
      ctx.font = F(800, 20);
      const t1 = '¡SE HA ABIERTO UNA GRIETA!', t2 = 'Sigue la flecha morada: dentro te espera un legendario';
      const bw = Math.min(w - 24, Math.max(ctx.measureText(t1).width, (ctx.font = F(700, 11), ctx.measureText(t2).width)) + 36);
      roundRect(ctx, -bw / 2, -26, bw, 52, 10);
      ctx.fillStyle = 'rgba(26,11,51,.88)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#b48aff'; ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = F(800, 20); ctx.fillStyle = '#e2d0ff'; ctx.fillText(t1, 0, -2);
      ctx.font = F(700, 11); ctx.fillStyle = '#c9b0ff'; ctx.fillText(t2, 0, 16);
      ctx.restore();
    }

    const ban = G.Spawner.banner();
    if (ban) {
      const a = Math.min(1, ban.t * 1.6);
      ctx.save();
      ctx.globalAlpha = a;
      // Siempre centrado (antes heredaba la alineación de lo último dibujado, p.
      // ej. la flecha de un duende del tesoro, y salía descolocado).
      ctx.textAlign = 'center';
      ctx.font = F(800, 22);
      ctx.fillStyle = '#ffcb3d';
      ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 4;
      ctx.strokeText(ban.text, w / 2, h * 0.3);
      ctx.fillText(ban.text, w / 2, h * 0.3);
      ctx.restore();
    }

    // ---------- ranura de movimientos ----------
    const n = Math.max(1, pl.slots.length), itemsN = pl.itemCap || 1;
    const availW = Math.max(200, w - 12 - sa.left - sa.right);
    const itemCols = availW < 380 && itemsN > 1 ? 1 : itemsN;
    let S = 54, GAP = 9, IGAP = 18;
    const rawW = (n + itemCols) * S + (n - 1) * GAP + Math.max(0, itemCols - 1) * 10 + IGAP;
    if (rawW > availW) {
      const k = Math.max(0.7, availW / rawW);
      S = Math.floor(S * k);
      GAP = Math.max(4, Math.floor(GAP * k));
      IGAP = Math.max(8, Math.floor(IGAP * k));
    }
    const totalW = n * S + (n - 1) * GAP;
    const itemsW = itemCols * S + Math.max(0, itemCols - 1) * 10 + IGAP;
    let sx = Math.max(6 + sa.left + itemsW, (w - totalW) / 2);
    if (sx + totalW > w - 6 - sa.right) sx = Math.max(6 + sa.left, w - 6 - sa.right - totalW);
    // Por encima de la barra de inicio del iPhone (allí los toques a veces no llegan).
    let sy = h - S - 18 - (touch ? Math.min(28, sa.bottom) : 0);
    // En móvil, donde la haya puesto el jugador: el bloque objeto + todos los
    // huecos (aunque aún no estén llenos), por su centro, como en el editor
    // (layout-ui.js); los ataques nuevos van saliendo hacia la derecha.
    const pb = touch && G.Touch.spot('bar');
    if (pb) {
      const nAll = Math.max(n, pl.maxMoves), bw = Math.min(availW, S + IGAP + nAll * S + (nAll - 1) * GAP);
      sx = G.U.clamp(pb[0] * w - bw / 2, 6 + sa.left, Math.max(6 + sa.left, w - bw - 6 - sa.right)) + S + IGAP;
      sy = G.U.clamp(pb[1] * h - S / 2, 24 + sa.top, h - S - 6 - sa.bottom);
    }
    const BOND = '#ff8ad8';
    const cdOf = m => m.kind === 'orbit' ? 0 : G.U.clamp(m.t / (m.cd * pl.cdMul), 0, 1);

    for (let i = 0; i < n; i++) {
      const g = pl.slots[i] || [];
      const m = g[0];
      const fused = g.length > 1;
      const on = i === pl.active;
      const x = sx + i * (S + GAP);
      const y = on ? sy - 6 : sy;
      // Tocar (o hacer clic en) un icono activa ese movimiento.
      if (m) G.Touch.addButton(x, y, S, S, () => { if (G.Game.state === 'playing' && pl.active !== i) { pl.setActive(i); G.Audio.sfx('click'); } }, GAP / 2 + 3);
      const col = m ? G.U.TYPE_COLOR[m.type] : '#4a5468';

      // fondo
      roundRect(ctx, x, y, S, S, 12);
      ctx.fillStyle = on ? 'rgba(20,30,50,.95)' : 'rgba(10,16,28,.8)';
      ctx.fill();
      ctx.lineWidth = on ? 2.5 : fused || (m && m.evolved) ? 2 : 1.2;
      // Vínculo: borde rosa. Evolucionado: dorado.
      ctx.strokeStyle = fused ? BOND : m && m.evolved ? '#ffd23f' : on ? col : 'rgba(140,170,210,.22)';
      ctx.stroke();

      if (!m) continue;

      if (fused) {
        // Vínculo: los movimientos en una cuadrícula de 2×2, cada uno con su recarga.
        // FORK : 3×2 au-delà de 4 attaques (G.FORK.features.bondMax).
        const cols = g.length > 4 ? 3 : 2, C = Math.round(S * (cols === 2 ? 22 : 15) / 54);
        const P = (S - C * cols) / (cols + 1), PY = (S - C * 2) / 3;
        g.forEach((gm, k) => {
          const cx = x + P + (k % cols) * (C + P), cy = y + PY + Math.floor(k / cols) * (C + PY);
          G.Icons.draw(ctx, 'move:' + gm.id, cx, cy, C);
          const f = cdOf(gm);
          if (f > 0) { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(cx, cy, C, C * f); }
          if (gm.evolved) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1; ctx.strokeRect(cx + 0.5, cy + 0.5, C - 1, C - 1); }
          // Destello al lanzarse.
          const fl = 1 - (performance.now() - (gm.castAt || 0)) / 180;
          if (fl > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (fl * 0.55).toFixed(2) + ')'; ctx.fillRect(cx, cy, C, C); }
        });
      } else {
        // recarga: se vacía de abajo a arriba
        const cdFrac = cdOf(m);
        if (cdFrac > 0) {
          ctx.save();
          roundRect(ctx, x, y, S, S, 12); ctx.clip();
          ctx.fillStyle = 'rgba(0,0,0,.6)';
          ctx.fillRect(x, y, S, S * cdFrac);
          ctx.restore();
        }

        // emblema del tipo + insignia de la familia
        const icoS = Math.round(S * 32 / 54);
        G.Icons.draw(ctx, 'move:' + m.id, x + (S - icoS) / 2, y + (S - icoS) / 2 - 2, icoS);

        // nivel del movimiento (puntitos)
        const dots = m.def.maxLvl;
        const dw = 4, dgap = 2;
        const tw = dots * dw + (dots - 1) * dgap;
        for (let d = 0; d < dots; d++) {
          ctx.fillStyle = d < m.lvl ? col : 'rgba(255,255,255,.18)';
          ctx.fillRect(x + (S - tw) / 2 + d * (dw + dgap), y + S - 9, dw, 3);
        }
      }

      // tecla
      ctx.font = F(800, 9);
      ctx.fillStyle = fused ? BOND : on ? col : 'rgba(180,200,230,.6)';
      ctx.textAlign = 'left';
      ctx.fillText(String(i + 1), x + 3, y + 10);

      // nombre encima del activo (con un vínculo: "Ascuas +2")
      if (on) {
        ctx.font = F(700, 10);
        ctx.textAlign = 'center';
        ctx.fillStyle = fused ? BOND : col;
        ctx.fillText(fused ? G.T(m.name, 'move') + ' +' + (g.length - 1) : G.T(m.name, 'move'), x + S / 2, y - 7);
      }
    }

    // ---------- vínculo guardado (aún no hay dos movimientos sueltos) ----------
    if (pl.bonds > 0) {
      const bx = sx + totalW + 12, by = sy + S / 2 - 12;
      G.Icons.draw(ctx, 'bond', bx, by, 24);
      if (pl.bonds > 1) {
        ctx.font = F(800, 10);
        ctx.textAlign = 'left';
        ctx.fillStyle = BOND;
        ctx.fillText('×' + pl.bonds, bx + 25, by + 20);
      }
    }

    // ---------- objetos equipados (a la izquierda de los movimientos ; FORK : uno por hueco) ----------
    for (let k = 0; k < itemsN; k++) {
      const id = pl.items ? pl.items[k] : null;
      let ix = sx - (S + IGAP) - k * (S + 10), iy = sy;
      if (ix < 4 + sa.left) { ix = Math.max(4 + sa.left, sx - S - IGAP); iy = sy - (S + 22) * k; }     // écran étroit : empilés vers le haut
      roundRect(ctx, ix, iy, S, S, 12);
      ctx.fillStyle = id ? 'rgba(40,30,10,.9)' : 'rgba(10,16,28,.55)';
      ctx.fill();
      ctx.lineWidth = id ? 2 : 1;
      // (L'objet permanent de la boutique : bord vert.)
      ctx.strokeStyle = id ? (pl.permItems && pl.permItems.has(id) ? '#5fe08a' : '#ffd23f') : 'rgba(140,170,210,.18)';
      ctx.stroke();
      if (id) {
        const itemIco = Math.round(S * 36 / 54);
        G.Icons.draw(ctx, G.Items.icon(id), ix + (S - itemIco) / 2, iy + (S - itemIco) / 2, itemIco);
        ctx.font = F(700, 9);
        ctx.textAlign = 'center';
        ctx.fillStyle = pl.permItems && pl.permItems.has(id) ? '#5fe08a' : '#ffd23f';
        ctx.fillText(G.Items.BY[id].name, ix + S / 2, iy - 6 - (iy === sy ? (k % 2) * 11 : 0));
      }
    }

    // ---------- esferas (encima de los ataques; teclas 5-8) y sus mejoras activas ----------
    const orbs = pl.orbs || [], ob = pl.orbBuff || {};
    const buffs = Object.keys(ob).filter(id => ob[id] > 0);
    if (orbs.some(Boolean) || buffs.length) {
      const OS = 40, OG = 6, ow = G.Orbs.SLOTS * OS + (G.Orbs.SLOTS - 1) * OG;
      const ox = G.U.clamp(sx + totalW / 2 - ow / 2, 6 + sa.left, Math.max(6 + sa.left, w - 6 - sa.right - ow)), oy = sy - 30 - OS;
      const cdF = G.U.clamp(G.Orbs.cd, 0, 1);
      for (let i = 0; i < G.Orbs.SLOTS; i++) {
        const o = orbs[i], x = ox + i * (OS + OG);
        roundRect(ctx, x, oy, OS, OS, 9);
        ctx.fillStyle = o ? 'rgba(20,24,44,.88)' : 'rgba(10,16,28,.45)';
        ctx.fill();
        const pick = o && !!G.Pad.name && i === G.Orbs.sel;      // con mando: la que usa X
        ctx.lineWidth = pick ? 2.5 : 1.2;
        ctx.strokeStyle = pick ? '#ffd23f' : o ? G.Orbs.BY[o.id].col : 'rgba(140,170,210,.18)';
        ctx.stroke();
        if (!o) continue;
        G.Touch.addButton(x, oy, OS, OS, () => G.Orbs.use(pl, i), OG / 2 + 2);
        G.Icons.draw(ctx, 'orb:' + o.id, x + (OS - 24) / 2, oy + (OS - 24) / 2, 24);
        if (cdF > 0) {
          ctx.save(); roundRect(ctx, x, oy, OS, OS, 9); ctx.clip();
          ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x, oy, OS, OS * cdF);
          ctx.restore();
        }
        ctx.font = F(800, 9);
        if (!touch) { ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(180,200,230,.7)'; ctx.fillText(String(i + 5), x + 3, oy + 10); }
        if (o.n > 1) { ctx.textAlign = 'right'; ctx.fillStyle = '#f4f8ff'; ctx.fillText('×' + o.n, x + OS - 3, oy + OS - 4); }
      }
      // Qué hace cada una: ratón encima (PC), la elegida con mando, o la que acabas de coger (3 s).
      const mo = G.Input.mouse(), fresh = pl.orbNew && performance.now() - pl.orbNew.at < 3000 ? pl.orbNew.i : -1;
      let tip = -1, full = false;
      if (!touch) for (let i = 0; i < G.Orbs.SLOTS; i++) {
        const x = ox + i * (OS + OG);
        if (orbs[i] && mo.x >= x && mo.x <= x + OS && mo.y >= oy && mo.y <= oy + OS) { tip = i; full = true; }
      }
      if (tip < 0 && G.Pad.name && orbs[G.Orbs.sel]) tip = G.Orbs.sel;
      if (tip < 0 && fresh >= 0 && orbs[fresh]) tip = fresh;
      if (fresh >= 0 && orbs[fresh]) {
        const x = ox + fresh * (OS + OG), a = 1 - (performance.now() - pl.orbNew.at) / 3000;
        ctx.save(); ctx.globalAlpha = a;
        roundRect(ctx, x - 2, oy - 2, OS + 4, OS + 4, 11);
        ctx.lineWidth = 3; ctx.strokeStyle = G.Orbs.BY[orbs[fresh].id].col; ctx.stroke();
        ctx.restore();
      }
      if (tip >= 0) orbTip(ctx, orbs[tip].id, ox + tip * (OS + OG) + OS / 2, oy - 8, full, w);

      // Mejoras activas: icono y segundos que quedan.
      buffs.forEach((id, k) => {
        const bx = ox + ow + 10 + k * 30, by = oy + 4;
        G.Icons.draw(ctx, 'orb:' + id, bx, by, 24);
        ctx.font = F(800, 10); ctx.textAlign = 'center';
        ctx.fillStyle = G.Orbs.BY[id].col;
        ctx.fillText(Math.ceil(ob[id]) + 's', bx + 12, by + 35);
      });
    }

    // ---------- botón de pausa (táctil) ----------
    if (touch) {
      const sa = G.Touch.safeArea();
      const pp = G.Touch.spot('pause');
      const bx = pp ? G.U.clamp(pp[0] * w - 20, 4, w - 44) : w - 52 - Math.min(44, sa.right);
      const by = pp ? G.U.clamp(pp[1] * h - 20, 10, h - 44) : 12 + Math.min(20, sa.top), bs = 40;
      roundRect(ctx, bx, by, bs, bs, 10);
      ctx.fillStyle = 'rgba(10,16,28,.7)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(244,248,255,.8)'; ctx.stroke();
      ctx.fillStyle = '#f4f8ff';
      ctx.fillRect(bx + 13, by + 11, 5, 18); ctx.fillRect(bx + 22, by + 11, 5, 18);
      G.Touch.addButton(bx, by, bs, bs, () => G.Game.togglePause(), 8);
    }

    // pista de controles
    if (st.time < 14) {
      ctx.font = F(600, 10);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(180,200,230,.55)';
      ctx.fillText(touch ? 'Arrastra el dedo para moverte  ·  toca un ataque para cambiarlo'
                         : 'WASD moverse  ·  1-4 / Q / E o clic en un ataque para cambiarlo  ·  Esc pausa', w / 2, h - 4);
    }

    ctx.restore();
  }

  // ---------------- cooperativo ----------------

  /*
   * FORK : portrait d'un Pokémon pour les cartes de vie. Premier cadre de l'animation Idle,
   * de face (ligne 0 = vers le bas), recadré sur le haut du corps. Agrandi d'un nombre
   * entier de fois quand il est petit, pour garder le pixel art net. → false si pas chargé.
   */
  function portrait(ctx, dex, shiny, x, y, S, alpha = 1) {
    const m = G.Sprites.animMeta(dex, 'Idle', shiny), s = G.Sprites.sheet(dex, 'Idle', shiny);
    if (!m || !s || !s.ready) return false;
    const full = Math.max(8, Math.min(m.w, m.ay)), side = Math.max(8, Math.round(full * 0.72));
    const sx = G.U.clamp(Math.round(m.ax - side / 2), 0, Math.max(0, m.w - side)), sy = Math.max(0, Math.round(m.ay - full));
    let k = Math.floor(S / side);
    if (k < 1 || side * k < S * 0.75) k = S / side;       // trop grand ou trop petit : à la taille du cadre
    const d = side * k;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, S, S); ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = alpha;
    ctx.drawImage(s.img, sx, sy, Math.min(side, m.w - sx), Math.min(side, m.h - sy),
                  Math.round(x + (S - d) / 2), Math.round(y + S - d), Math.round(Math.min(side, m.w - sx) * k), Math.round(Math.min(side, m.h - sy) * k));
    ctx.restore();
    return true;
  }

  /*
   * FORK : carte de vie de chaque joueur du salon, sous ton bloc (en haut à gauche) :
   * portrait, pseudo dans sa couleur, niveau (celui de l'équipe : en coop il est commun),
   * barre de vie avec les PV, bouclier (cumuls de Défense), « K.O. » qui clignote avec la
   * barre « en train d'être relevé », et la distance quand il est hors de l'écran.
   * Format compact sur mobile ou sur un écran bas.
   */
  function drawMateCards(ctx, w, h, pl, px, top, t) {
    const compact = G.Touch.active || h < 480;
    const CW = compact ? 138 : 214, CH = compact ? 30 : 46, PS = compact ? 24 : 38, GAP = compact ? 4 : 6;
    const cam = G.Camera, lvl = G.Game.player ? G.Game.player.level : 1;
    let y = top;
    for (const m of G.Coop.mates) {
      if (!m.connected) continue;
      // Pas plus bas que la moitié de l'écran (à 4 joueurs sur un petit téléphone).
      if (y + CH > h * 0.62) break;
      const o = m.pl, n = o.net || {}, dead = !!o.dead;
      const blink = Math.sin(t * 8) > 0;
      ctx.save();
      roundRect(ctx, px, y, CW, CH, 8);
      ctx.fillStyle = dead ? 'rgba(48,10,18,.78)' : 'rgba(10,16,28,.72)'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = dead ? (blink ? '#ff5f6d' : '#7a2a34') : m.color; ctx.stroke();
      // Portrait (pâle s'il est K.O.).
      const qx = px + 4, qy = y + (CH - PS) / 2;
      roundRect(ctx, qx, qy, PS, PS, 6); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill();
      if (!portrait(ctx, o.dex, o.shiny, qx, qy, PS, dead ? 0.4 : 1)) {
        ctx.fillStyle = m.color; ctx.font = F(800, compact ? 12 : 16); ctx.textAlign = 'center';
        G.I18n.rawCanvas(ctx, 'fillText', m.name.charAt(0).toUpperCase(), qx + PS / 2, qy + PS * 0.68);
      }
      // Bouclier : petit écu sur le coin du portrait, avec le nombre de cumuls.
      if (!dead && n.sh > 0) {
        const is = compact ? 11 : 14;
        G.Icons.draw(ctx, 'shield', qx + PS - is + 2, qy + PS - is + 2, is);
        if (n.sh > 1) { ctx.font = F(800, 8); ctx.textAlign = 'right'; ctx.fillStyle = '#cfe8ff'; ctx.fillText('×' + n.sh, qx + PS - is + 1, qy + PS); }
      }
      const tx = qx + PS + 6, tw = px + CW - 6 - tx;
      // Distance quand il est hors de l'écran (à la place du niveau, sur mobile).
      const sx = (o.x - cam.left()) * cam.scale, sy = (o.y - cam.top()) * cam.scale;
      const off = sx < 0 || sx > w || sy < 0 || sy > h;
      const right = off && compact ? Math.round(G.U.dist(pl.x, pl.y, o.x, o.y) / 32) + ' m' : 'Nv. ' + lvl;
      ctx.font = F(700, compact ? 8 : 10); ctx.textAlign = 'right';
      ctx.fillStyle = off && compact ? '#cfe0ff' : '#ffcb3d';
      ctx.fillText(right, px + CW - 6, y + (compact ? 10 : 13));
      const rw = ctx.measureText(right).width;
      // Pseudo dans sa couleur, coupé s'il est trop long.
      ctx.font = F(800, compact ? 9 : 11); ctx.textAlign = 'left'; ctx.fillStyle = m.color;
      let name = m.name;
      while (name.length > 1 && ctx.measureText(name).width > tw - rw - 6) name = name.slice(0, -1);
      G.I18n.rawCanvas(ctx, 'fillText', name === m.name ? name : name + '…', tx, y + (compact ? 10 : 13));
      // Barre de vie et PV en chiffres ; K.O. : barre vide et « K.O. » qui clignote.
      const by = y + (compact ? 14 : 18), bh = compact ? 8 : 11;
      bar(ctx, tx, by, tw, bh, dead ? 0 : o.hp / (o.maxHp || 1), o.hp / (o.maxHp || 1) < 0.3 ? '#ff8a3d' : '#5fe08a');
      ctx.font = F(800, compact ? 7 : 9); ctx.textAlign = 'center';
      ctx.fillStyle = dead ? (blink ? '#ff8a96' : '#ffd0d5') : 'rgba(255,255,255,.95)';
      ctx.fillText(dead ? 'K.O.' : Math.ceil(o.hp) + ' / ' + Math.round(o.maxHp), tx + tw / 2, by + bh - (compact ? 1 : 2));
      // En train d'être relevé : barre verte sous la vie.
      if (dead && o.reviveT > 0) bar(ctx, tx, by + bh + 2, tw, 3, o.reviveT / G.Player.REVIVE_TIME, '#5fe08a');
      // Distance (PC) sous la barre, avec une flèche dans sa direction.
      if (off && !compact) {
        const a = Math.atan2(o.y - pl.y, o.x - pl.x), ax = tx + 4, ay = y + CH - 6;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
        ctx.fillStyle = '#cfe0ff';
        ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-3, -3); ctx.lineTo(-3, 3); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.font = F(700, 9); ctx.textAlign = 'left'; ctx.fillStyle = '#cfe0ff';
        ctx.fillText(Math.round(G.U.dist(pl.x, pl.y, o.x, o.y) / 32) + ' m', tx + 11, y + CH - 3);
      }
      ctx.restore();
      y += CH + GAP;
    }
  }

  /**
   * - Vida de cada compañero debajo de la tuya.
   * - Flecha en el borde de la pantalla hacia los que no se ven, con su nombre
   *   y a cuántos metros están (roja y parpadeando si está caído).
   * - Si has caído tú: aviso y barra de "te están levantando".
   */
  function drawCoop(ctx, w, h, pl, px, top) {
    const cam = G.Camera;
    const t = performance.now() / 1000;
    let y = top;
    ctx.textAlign = 'left';
    // FORK : une carte de vie par coéquipier (G.FORK.features.coopCards) ; sinon la liste d'origine.
    if (G.FORK.features.coopCards) drawMateCards(ctx, w, h, pl, px, top, t);
    else for (const m of G.Coop.mates) {
      if (!m.connected) continue;
      const o = m.pl;
      ctx.font = F(800, 10);
      ctx.fillStyle = m.color;
      G.I18n.rawCanvas(ctx, 'fillText', m.name, px, y + 9);
      const lx = px + 78;
      bar(ctx, lx, y + 1, 110, 8, o.dead ? 0 : o.hp / o.maxHp, o.dead ? '#ff5f6d' : '#5fe08a');
      if (o.dead) {
        ctx.font = F(800, 9);
        ctx.fillStyle = Math.sin(t * 8) > 0 ? '#ff8a96' : '#ffd0d5';
        ctx.fillText('CAÍDO', lx + 116, y + 9);
      }
      y += 15;
    }

    // Flechas hacia los compañeros fuera de la vista.
    for (const m of G.Coop.mates) {
      if (!m.connected) continue;
      const o = m.pl;
      const sx = (o.x - cam.left()) * cam.scale, sy = (o.y - o.bodyH * 0.5 - cam.top()) * cam.scale;
      if (sx > 0 && sx < w && sy > 0 && sy < h) continue;
      const M = 42;
      const ex = G.U.clamp(sx, M, w - M), ey = G.U.clamp(sy, M + 70, h - M - 80);
      const a = Math.atan2(sy - ey, sx - ex);
      const metres = Math.round(G.U.dist(pl.x, pl.y, o.x, o.y) / 32);
      const col = o.dead ? (Math.sin(t * 8) > 0 ? '#ff5f6d' : '#ffd0d5') : m.color;
      ctx.save();
      ctx.translate(ex, ey);
      // Flecha
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, 6.2832); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
      ctx.lineTo(Math.cos(a + 2.4) * 14, Math.sin(a + 2.4) * 14);
      ctx.lineTo(Math.cos(a - 2.4) * 14, Math.sin(a - 2.4) * 14);
      ctx.closePath(); ctx.fill();
      // Inicial del compañero dentro del círculo
      ctx.font = F(800, 14);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      G.I18n.rawCanvas(ctx, 'fillText', m.name.charAt(0).toUpperCase(), 0, 5);
      // Nombre y distancia: al lado contrario de la flecha, para que no se salga
      const lx = -Math.cos(a) * 30, ly = -Math.sin(a) * 26 + 4;
      ctx.font = F(800, 12);
      const label = o.dead ? G.I18n.f('¡{x} necesita ayuda! · {x} m', m.name, metres) : m.name + ' · ' + metres + ' m';
      ctx.textAlign = Math.cos(a) > 0.3 ? 'right' : Math.cos(a) < -0.3 ? 'left' : 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)';
      G.I18n.rawCanvas(ctx, 'strokeText', label, lx, ly);
      ctx.fillStyle = col;
      G.I18n.rawCanvas(ctx, 'fillText', label, lx, ly);
      ctx.restore();
    }

    // Tú, caído.
    if (pl.dead) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = F(800, 20);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.75)';
      const msg = G.Coop.players().every(p => p.dead) ? 'Habéis caído todos…' : 'Has caído: un compañero puede levantarte';
      ctx.strokeText(msg, w / 2, h * 0.62);
      ctx.fillStyle = '#ffb0b8';
      ctx.fillText(msg, w / 2, h * 0.62);
      const f = (pl.reviveT || 0) / G.Player.REVIVE_TIME;
      if (f > 0) bar(ctx, w / 2 - 110, h * 0.62 + 12, 220, 10, f, '#5fe08a');
      // Mirar a un compañero vivo mientras tanto (botón, Q / E o LB / RB).
      const w0 = G.Game.watching;
      if (w0 || G.Coop.puppets().some(p => !p.dead)) {
        const m = w0 && G.Coop.mates.find(x => x.pl === w0);
        const label = (m ? G.I18n.f('Viendo a {x}', m.name) + ' · ' + G.I18n.t('cambiar') : G.I18n.t('Ver a un compañero'))
          + (G.Touch.active ? '' : '  (E)');
        ctx.font = F(800, 13);
        const bw = ctx.measureText(label).width + 28, bh = 28, bx = w / 2 - bw / 2, by = h * 0.62 + 32;
        roundRect(ctx, bx, by, bw, bh, 8);
        ctx.fillStyle = 'rgba(10,16,28,.75)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = m ? m.color : 'rgba(244,248,255,.8)'; ctx.stroke();
        ctx.fillStyle = '#f4f8ff';
        G.I18n.rawCanvas(ctx, 'fillText', label, w / 2, by + 19);
        G.Touch.addButton(bx, by, bw, bh, () => G.Game.cycleWatch(1), 8);
      }
      ctx.restore();
    }
  }

  return { draw, roundRect, bar };
})();
