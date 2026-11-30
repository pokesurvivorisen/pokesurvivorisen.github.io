/* ============ minimap.js — petite carte en haut à droite (FORK) ============
 * Visible dès le début de la partie (sauf en duel). Elle montre le terrain autour de toi
 * aux couleurs du biome (sol, roche, eau ou lave), le cadre de ce que tu vois à l'écran,
 * tes coéquipiers, les ennemis, les boss, la faille et les objets à utiliser (autels,
 * sources, coffres à cadenas). Les boss, la faille et les coéquipiers hors de la carte
 * restent collés au bord, dans leur direction.
 *
 * Le fond (1 pixel par case) n'est recalculé que lorsqu'on a parcouru `step` cases ou
 * que le biome imposé change (faille, rotation) : le reste est redessiné à chaque image.
 * Réglages : G.FORK.features.minimap (js/data/fork-config.js) ; false = pas de minimap.
 */
G.Minimap = (() => {
  const cfg = () => G.FORK.features.minimap;
  let bg = null, bctx = null, img = null, cx0 = 0, cy0 = 0, RB = 0, key = '';
  let pois = [], poiT = 0;
  // FORK : coffres à cadenas vus (mémoire), repères de la carte (systems/landmarks.js), brouillard.
  const chests = new Map();
  let marks = [], fogT = 0, lastT = 0;
  const fogOn = () => !!((G.FORK.features.mapPlus || {}).fog && G.MAP_PLUS && G.MAP_PLUS.fog && G.World.spatial());

  const rgbs = new Map();
  function rgb(hex, k = 1) {
    const id = hex + k;
    let c = rgbs.get(id);
    if (!c) {
      const n = /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0x707070;
      c = [(n >> 16 & 255) * k, (n >> 8 & 255) * k, (n & 255) * k].map(Math.round);
      rgbs.set(id, c);
    }
    return c;
  }
  /** Couleurs d'un biome dans l'ordre du terrain : sol, roche (assombrie), liquide. */
  function colors(bi) {
    const B = G.Tiles.BIOMES[bi] || G.Tiles.BIOMES[0];
    return [rgb(B.floor[0]), rgb(B.wallTop[0], 0.62), rgb(B.liq)];
  }

  /** Fond centré sur la case (tx, ty), avec `step` cases de marge pour ne jamais laisser de trou. */
  function rebuild(tx, ty, R) {
    const n = 2 * R + 1;
    if (!bg || bg.width !== n) {
      bg = document.createElement('canvas'); bg.width = bg.height = n;
      bctx = bg.getContext('2d'); img = bctx.createImageData(n, n);
    }
    const d = img.data, pal = {};
    // FORK : brouillard (systems/landmarks.js : isSeen) : ce que tu n'as pas encore vu, assombri.
    const FG = !G.World.arena && fogOn() && G.MAP_PLUS.fog, fk = FG ? FG.alpha : 1;
    let k = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const x = tx + i, y = ty + j, bi = G.World.tileBiome(x, y);
      const C = pal[bi] || (pal[bi] = colors(bi)), c = C[G.World.terrainAt(x, y)] || C[0];
      const f = FG && !G.Landmarks.isSeen(x, y) ? fk : 1;
      d[k] = c[0] * f; d[k + 1] = c[1] * f; d[k + 2] = c[2] * f; d[k + 3] = 255; k += 4;
    }
    bctx.putImageData(img, 0, 0);
    cx0 = tx; cy0 = ty; RB = R;
  }

  function draw(ctx, w, h, pl, touch, sa) {
    const C = cfg();
    if (!C || !pl || G.Duel.active) return;
    const W = G.World, TS = W.TS, R = C.range;
    const ptx = pl.x / TS, pty = pl.y / TS, tx = Math.floor(ptx), ty = Math.floor(pty);
    const k2 = String(W.biome) + '|' + (W.arena ? W.arena.tx + ',' + W.arena.ty : '');
    if (!bg || RB !== R + C.step || k2 !== key || Math.abs(tx - cx0) >= C.step || Math.abs(ty - cy0) >= C.step) {
      key = k2; rebuild(tx, ty, R + C.step);
    }
    const now = performance.now();
    // Nouvelle partie (le temps repart à zéro) : on oublie les coffres de la précédente.
    const gt = G.Game.st.time;
    if (gt < lastT) chests.clear();
    lastT = gt;
    if (now - poiT > 500) {
      poiT = now;
      const scanR = R * TS * 1.5;
      pois = W.specialsNear(pl.x, pl.y, scanR).filter(p => p.type !== 'trap' && !(p.type === 'altar' && p.used));
      // FORK : les coffres à cadenas vus restent en mémoire (au bord de la carte) jusqu'à leur ouverture.
      if (!W.arena) {
        for (const [kk, c] of chests) if (G.U.dist2(c.x, c.y, pl.x, pl.y) < scanR * scanR && !pois.some(p => p.type === 'bigchest' && p.x === c.x && p.y === c.y)) chests.delete(kk);
        for (const p of pois) if (p.type === 'bigchest') chests.set(p.x + ',' + p.y, { x: p.x, y: p.y });
      }
      marks = G.Landmarks.markers();
    }
    // Le brouillard se dissipe en marchant : on redessine le fond de temps en temps.
    if (fogOn() && now - fogT > 1500) { fogT = now; key = ''; }

    const S = touch ? C.sizeTouch : C.size, k = S / (2 * R + 1);
    const x0 = w - S - 16 - sa.right - (touch ? 56 : 0), y0 = 14 + sa.top + (G.Weather.current ? 34 : 0);
    const mx = x0 + S / 2, my = y0 + S / 2;
    const at = (x, y) => [mx + (x / TS - ptx) * k, my + (y / TS - pty) * k];
    const inside = (p, m = 0) => p[0] >= x0 - m && p[0] <= x0 + S + m && p[1] >= y0 - m && p[1] <= y0 + S + m;
    const edge = p => [G.U.clamp(p[0], x0 + 4, x0 + S - 4), G.U.clamp(p[1], y0 + 4, y0 + S - 4)];
    const dot = (p, r, col, ring) => {
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 6.2832);
      if (ring) { ctx.lineWidth = 2; ctx.strokeStyle = ring; ctx.stroke(); }
      ctx.fillStyle = col; ctx.fill();
    };

    ctx.save();
    G.HUD.roundRect(ctx, x0 - 3, y0 - 3, S + 6, S + 6, 10);
    ctx.fillStyle = 'rgba(5,10,25,.7)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(244,248,255,.35)'; ctx.stroke();
    G.HUD.roundRect(ctx, x0, y0, S, S, 8);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = C.alpha;
    const n = 2 * RB + 1;
    ctx.drawImage(bg, mx + (cx0 - RB - ptx) * k, my + (cy0 - RB - pty) * k, n * k, n * k);
    ctx.globalAlpha = 1;

    // Ce qu'on voit à l'écran.
    const cam = G.Camera, vw = w / cam.scale / TS * k, vh = h / cam.scale / TS * k;
    const vc = at(cam.left() + w / cam.scale / 2, cam.top() + h / cam.scale / 2);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.45)';
    ctx.strokeRect(vc[0] - vw / 2, vc[1] - vh / 2, vw, vh);

    // Objets à utiliser.
    for (const p of pois) {
      const q = at(p.x, p.y);
      if (!inside(q)) continue;
      const col = p.type === 'bigchest' ? '#ffd23f' : p.type === 'spring' ? '#5fd0ff' : '#ff8ad8';
      ctx.fillStyle = '#0b1020'; ctx.fillRect(q[0] - 3.5, q[1] - 3.5, 7, 7);
      ctx.fillStyle = col; ctx.fillRect(q[0] - 2.5, q[1] - 2.5, 5, 5);
    }

    // FORK : coffres à cadenas déjà vus, au bord s'ils sont loin.
    for (const c of chests.values()) {
      const q = at(c.x, c.y);
      if (inside(q)) continue;                            // (déjà dessiné avec les objets à utiliser)
      const e = edge(q);
      ctx.fillStyle = '#0b1020'; ctx.fillRect(e[0] - 3, e[1] - 3, 6, 6);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(e[0] - 2, e[1] - 2, 4, 4);
    }
    // FORK : repères de la carte : donjon, ruines, nid, marchand (losanges), tunnels (ronds).
    for (const m of marks) {
      const q = at(m.x, m.y);
      if (!inside(q)) continue;
      if (m.kind === 'tunnel') { dot(q, 3, m.col, '#1a1008'); continue; }
      ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#0b1020'; ctx.fillRect(-4.5, -4.5, 9, 9);
      ctx.fillStyle = m.col; ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
      ctx.restore();
    }

    // Ennemis (les boss restent au bord s'ils sont loin).
    ctx.fillStyle = '#ff5f6d';
    const bosses = [];
    for (const e of G.EnemyMgr.all()) {
      if (e.dead) continue;
      const q = at(e.x, e.y);
      if (e.boss || e.legend) { bosses.push(q); continue; }
      if (!inside(q)) continue;
      if (e.shiny) { dot(q, 2.5, '#9ae6ff'); ctx.fillStyle = '#ff5f6d'; continue; }
      ctx.fillRect(q[0] - 1, q[1] - 1, 2, 2);
    }
    for (const q of bosses) dot(edge(q), 4, '#ffd23f', '#3a2606');

    // La faille, qui bat.
    const rift = G.Rift.rift;
    if (rift) dot(edge(at(rift.x, rift.y)), 3.5 + Math.sin(now / 140), '#c9a6ff', '#2a0b4d');

    // Coéquipiers, puis toi par-dessus.
    for (const p of G.Game.everyone()) if (p && p !== pl && !p.dead) dot(edge(at(p.x, p.y)), 3.5, '#5fe08a', '#0b2a14');
    dot([mx, my], 4, '#ffffff', '#0b1020');
    ctx.restore();
  }

  return { draw };
})();
