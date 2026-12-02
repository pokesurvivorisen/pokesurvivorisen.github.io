/* ============ hazards.js — ataques con aviso de los enemigos ============
 * Un peligro se dibuja primero en el suelo como AVISO (se va llenando) y, al
 * cumplirse el tiempo, golpea a quien esté dentro:
 *
 *   zone  círculo (zonas de Tierra/Fuego/Veneno, explosiones, caídas de salto)
 *   beam  rayo recto desde el enemigo (Eléctrico, Psíquico, Dragón, Hielo)
 *   ring  (FORK) anillo entre r0 y r: onda de choque que se esquiva dentro o fuera
 *
 * FORK : campos opcionales (patrones de jefe, js/data/boss-patterns.js, y eventos,
 * js/data/events.js), todos mandados con 'hz' a los invitados:
 *   nohit   sólo aviso, sin daño (polvo de la estampida)
 *   stay    segundos que la zona sigue en el suelo tras caer (llamas, hielo...):
 *           cada 0,5 s quita sdmg y, con slow, frena al que la pisa
 *   spin    rad/s: el rayo gira mientras está activo `active` segundos (láser)
 *   vis     'pillar' (Arceus) · 'meteor' (meteorito que cae) · 'dust' (polvo) · 'tile' (casilla)
 *   track   (02/12/2026) px/s : la zona sigue a TU Pokémon hasta trackFor s (cada uno la suya)
 *   after   { r, delay, dmg } : al caer, una onda de choque (anillo) sale de donde cayó
 *   holes   [[x, y, r]...] : burbujas seguras dentro de la zona (Santuario)
 *
 * Cada ordenador dibuja los peligros y comprueba sólo SU Pokémon. En
 * cooperativo los crea el anfitrión y los manda con 'hz'.
 *
 * Los de Arceus (systems/judgment.js) quitan un % de la vida (pct) sin mirar
 * tipos ni defensa (pure), y la Sentencia cae como un pilar de luz (vis).
 */
G.Hazards = (() => {
  let list = [];

  // FORK : un rayon actif (laser qui tourne) touche au plus une fois toutes les ACTIVE_HIT s.
  const ACTIVE_HIT = 0.5;

  /** h: { kind, x, y, r | angle, len, w, delay, dmg, type, color, pct?, pure?, vis?, r0?, stay?, slow?, sdmg?, spin?, active?, nohit?, pull?, pullR?, los?, ox?, oy? } */
  function add(h, fromNet = false) {
    const o = Object.assign({ t: 0, hit: false, end: 0.3 }, h);
    if (o.stay) o.end = Math.max(o.end, o.stay);
    if (o.active) o.end = Math.max(o.end, o.active);
    list.push(o);
    if (!fromNet && G.Coop.isHost) {
      G.Coop.broadcast(['hz', { kind: o.kind, x: Math.round(o.x), y: Math.round(o.y), r: o.r, angle: o.angle, len: o.len, w: o.w,
                                delay: o.delay, dmg: Math.round(o.dmg), type: o.type, color: o.color, pct: o.pct, pure: o.pure, vis: o.vis, cat: o.cat,
                                boom: o.boom ? 1 : 0,
                                r0: o.r0, stay: o.stay, slow: o.slow ? 1 : 0, sdmg: o.sdmg ? Math.round(o.sdmg) : 0,
                                spin: o.spin, active: o.active, nohit: o.nohit ? 1 : 0,
                                pull: o.pull, pullR: o.pullR, pullFrom: o.pullFrom,       // (FORK : vortex)
                                los: o.los ? 1 : 0, ox: o.ox, oy: o.oy,                   // (FORK : à couvert)
                                track: o.track, trackFor: o.trackFor, after: o.after, holes: o.holes }]);   // (FORK, 02/12/2026)
    }
    return o;
  }

  function clear() { list = []; }

  /*
   * FORK : à couvert. Pour une attaque marquée `los` (rayons, ondes de choc, déflagration des
   * boss), un mur ou un décor solide sur la ligne entre son origine (le boss : h.ox/h.oy, sinon
   * h.x/h.y) et le joueur le protège. Même test que les tirs (World.projectileBlock).
   */
  function covered(h, pl) {
    if (!h.los) return false;
    const ox = h.ox != null ? h.ox : h.x, oy = h.oy != null ? h.oy : h.y;
    const dx = pl.x - ox, dy = pl.y - oy, d = Math.hypot(dx, dy);
    for (let s = 30; s < d - pl.r; s += 12) {
      if (G.World.projectileBlock(ox + dx / d * s, oy + dy / d * s, 2)) {
        if (!h.coverShown) { h.coverShown = true; G.FX.dmgText(pl.x, pl.y - pl.bodyH - 4, '¡A cubierto!', '#9fd8ff'); }
        return true;
      }
    }
    return false;
  }

  // (FORK, 02/12/2026 : les zones et anneaux se dessinent en ellipse — hauteur × 0,75 — et se
  //  testent maintenant pareil : avant, en cercle, une grosse zone touchait bien au-dessus et
  //  au-dessous de ce qu'on voyait.)
  const ed = (x, y, cx, cy) => Math.hypot(x - cx, (y - cy) / 0.75);
  function inside(h, x, y, r) {
    if (h.kind === 'zone') {
      if (ed(x, y, h.x, h.y) >= h.r + r * 0.6) return false;
      if (h.holes) for (const o of h.holes) if (ed(x, y, o[0], o[1]) < o[2]) return false;   // (dans une bulle sûre)
      return true;
    }
    if (h.kind === 'ring') {
      const d = ed(x, y, h.x, h.y);
      return d > (h.r0 || 0) - r * 0.6 && d < h.r + r * 0.6;
    }
    const ca = Math.cos(h.angle), sa = Math.sin(h.angle);
    const px = x - h.x, py = y - h.y;
    const along = px * ca + py * sa;
    if (along < -r || along > h.len + r) return false;
    return Math.abs(-px * sa + py * ca) <= h.w / 2 + r * 0.6;
  }

  function update(dt) {
    const pl = G.Game.player;
    for (let i = list.length - 1; i >= 0; i--) {
      const h = list[i];
      h.t += dt;
      // FORK : aspiration (vortex) : avant d'éclater, la zone attire le joueur vers son centre.
      if (h.pull && !h.hit && h.t >= (h.pullFrom || 0) && pl && !pl.dead) {
        const dx = h.x - pl.x, dy = h.y - pl.y, d = Math.hypot(dx, dy);
        if (d > 6 && d < (h.pullR || 400)) {
          const step = Math.min(d - 6, h.pull * dt), nx = pl.x + dx / d * step, ny = pl.y + dy / d * step;
          if (G.World.isFree(nx, ny, pl.r)) { pl.x = nx; pl.y = ny; }
        }
      }
      // FORK : comète : la zone suit ton Pokémon jusqu'à trackFor, puis se fige.
      if (h.track && !h.hit && h.t < (h.trackFor || 0) && pl && !pl.dead) {
        const dx = pl.x - h.x, dy = pl.y - h.y, d = Math.hypot(dx, dy);
        if (d > 1) { const s = Math.min(d, h.track * dt); h.x += dx / d * s; h.y += dy / d * s; }
      }
      if (!h.hit && h.t >= h.delay) {
        h.hit = true;
        // FORK : onde de choc qui part de l'impact (ici seulement : chacun la sienne, comme la comète).
        if (h.after) add({ kind: 'ring', x: h.x, y: h.y, r0: h.r * 0.9, r: h.after.r, delay: h.after.delay, dmg: h.after.dmg, type: h.type, color: h.color, cat: h.cat }, true);
        h.tickT = h.active ? 0.35 : 0.5;
        detonate(h);
        // (Humedad: la explosión de un kamikaze no le daña, ver data/ability-fx.js.)
        if (!h.nohit && pl && !pl.dead && inside(h, pl.x, pl.y, pl.r) && !(h.boom && pl.abil && pl.abil.damp) && !covered(h, pl)) {
          pl.invuln = 0;
          pl.hurt(h.pct ? Math.max(h.dmg, pl.maxHp * h.pct) : h.dmg, h.type, !!h.pure, h.cat);
          if (h.active) h.hitCd = ACTIVE_HIT;              // (FORK : pas un 2e coup tout de suite)
        }
      }
      // FORK : lo que sigue activo tras caer (zona que se queda, rayo que gira).
      if (h.hit && (h.stay || h.active) && h.t < h.delay + h.end) {
        if (h.spin) h.angle += h.spin * dt;
        if (h.active) {
          // FORK : rayon actif (laser qui tourne) : contact vérifié à chaque image, coup plein,
          // au plus un toutes les ACTIVE_HIT s. Avant, un test toutes les 0,35 s à 60 % : le
          // rayon qui balaie passait sur le joueur entre deux tests et ne faisait presque rien.
          h.hitCd = (h.hitCd || 0) - dt;
          if (h.hitCd <= 0 && !h.nohit && pl && !pl.dead && inside(h, pl.x, pl.y, pl.r) && !covered(h, pl)) {
            h.hitCd = ACTIVE_HIT;
            pl.invuln = 0; pl.hurt(h.dmg, h.type, false, h.cat);
          }
        } else if ((h.tickT -= dt) <= 0) {
          h.tickT = h.active ? 0.35 : 0.5;
          if (!h.nohit && pl && !pl.dead && inside(h, pl.x, pl.y, pl.r)) {
            if (h.slow) pl.slowT = Math.max(pl.slowT || 0, 0.7);
            const d = h.active ? h.dmg * 0.6 : h.sdmg;
            if (d > 0) { pl.invuln = 0; pl.hurt(d, h.type, false, h.cat); }
          }
        }
        if (h.active && G.Camera.sees(h.x, h.y, h.len) && Math.random() < dt * 30) {
          const k = Math.random() * h.len;
          G.FX.px(h.x + Math.cos(h.angle) * k, h.y + Math.sin(h.angle) * k - G.LIFT, h.color, { vy: -30, life: 0.3 });
        }
      }
      if (h.hit && h.t >= h.delay + h.end) list.splice(i, 1);
    }
  }

  function detonate(h) {
    const near = G.Camera.sees(h.x, h.y, 120);
    if (h.vis === 'pillar') {
      // Pilar de luz que cae del cielo.
      G.FX.beam(h.x, h.y, -Math.PI / 2, 420, h.r * 1.1, h.color, G.VFX.forType('electric'));
      G.FX.ring(h.x, h.y, 4, h.r * 1.3, '#fff3c8', 0.4, 5);
      G.FX.burst(h.x, h.y - 6, h.color, 10, 180);
      if (near) { G.Audio.sfx('judge'); G.Camera.kick(0.2); }
    } else if (h.vis === 'meteor') {
      // FORK : el meteorito llega al suelo.
      G.FX.ring(h.x, h.y, 4, h.r * 1.2, '#ffd08a', 0.4, 5);
      G.FX.burst(h.x, h.y - 6, '#ff9a5c', 14, 200);
      G.FX.burst(h.x, h.y - 6, '#8a6a5a', 8, 120);
      if (near) { G.Audio.sfx('break'); G.Camera.kick(0.25); }
    } else if (h.vis === 'dust') {
      // FORK : sólo polvo (la estampida pasa después).
      if (near) for (let k = 0; k < 6; k++) G.FX.px(h.x + Math.cos(h.angle) * h.len * k / 6, h.y + Math.sin(h.angle) * h.len * k / 6, '#d8c49a', { vy: -20, life: 0.5 });
    } else if (h.vis === 'tile') {
      // FORK : une case du damier (beaucoup à la fois : peu de particules, un son sur quelques-unes).
      if (near) {
        G.FX.burst(h.x + h.len / 2, h.y - 6, h.color, 4, 120);
        if (Math.random() < 0.15) G.Audio.sfx('break');
      }
    } else if (h.kind === 'zone') {
      G.FX.ring(h.x, h.y, 4, h.r, h.color, 0.35, 5);
      G.FX.burst(h.x, h.y - 6, h.color, Math.min(40, Math.round(h.r / 3)), 160);   // (FORK : plafonné, zones énormes)
      if (h.holes) for (const o of h.holes) G.FX.ring(o[0], o[1], 4, o[2], '#7dfcff', 0.4, 3);
      if (near) { G.Audio.sfx('break'); if (h.r > 60) G.Camera.kick(0.35); }
    } else if (h.kind === 'ring') {
      G.FX.ring(h.x, h.y, h.r0 || 4, h.r, h.color, 0.35, 6);
      if (near) { G.Audio.sfx('quake'); G.Camera.kick(0.3); }
    } else if (!h.active) {
      G.FX.beam(h.x, h.y - G.LIFT, h.angle, h.len, h.w, h.color, G.VFX.forType(h.type || (h.pure ? 'electric' : 'normal')));
      if (near) G.Audio.sfx('shot', { kind: 'beam', type: h.type });
    } else if (near) G.Audio.sfx('shot', { kind: 'beam', type: h.type });
  }

  /*
   * FORK : les abris. Pendant l'alerte d'une grosse attaque de zone `los` (déflagration d'un
   * légendaire, Rayon Infini d'Éthernatos, Jugement d'Arceus), une ombre noire part de chaque
   * décor solide et de chaque mur, à l'opposé de l'attaque : s'y mettre protège (le même test
   * que covered() : un obstacle entre l'origine et toi). Seulement dans les failles, donjons,
   * arènes programmées et la Sentence d'Arceus. Réglages : data/boss-patterns.js (cfg.cover).
   */
  // (FORK, 01/12/2026 : aussi les attaques en ligne — lasers, rayons en croix, Canon Dynamax —
  //  et plus visibles : plus sombres, avec un liseré clair qui clignote.)
  const isLine = h => h.kind !== 'zone' && h.kind !== 'ring';
  function coverOn(h) {
    const C = G.BOSS_PATTERNS.cfg.cover;
    if (!C || !h.los || h.hit || !(G.Rift.inArena || G.Judgment.active)) return false;
    return isLine(h) ? (h.len || 0) >= (C.minLen || 200) : h.r >= C.minR;
  }
  /*
   * (Fluidité, 01/12/2026 : avant, chaque alerte cherchait les murs case par case à CHAQUE image,
   *  enceinte de l'arène comprise, et traçait une ombre par case : avec une croix de 12 rayons ou
   *  8 anneaux, des grosses latences. Maintenant : les murs de l'intérieur de l'arène une fois par
   *  arène, les décors une fois par image, et les ombres une fois par image et par origine,
   *  partagées par toutes les alertes qui partent du même boss.)
   */
  let wallsKey = '', walls = [], propsNow = null;
  const shadePaths = new Map();
  function arenaWalls() {
    const a = G.World.arena;
    if (!a) return [];
    const key = a.tx + ',' + a.ty + ',' + a.r;
    if (key === wallsKey) return walls;
    wallsKey = key; walls = [];
    const TS = G.World.TS;
    for (let ty = a.ty - a.r; ty <= a.ty + a.r; ty++) for (let tx = a.tx - a.r; tx <= a.tx + a.r; tx++) {
      if (Math.hypot(tx - a.tx, ty - a.ty) >= a.r - 0.5) continue;       // (l'enceinte n'abrite de rien)
      const cx = tx * TS + TS / 2, cy = ty * TS + TS / 2;
      if (G.World.isWall(cx, cy)) walls.push([cx, cy, TS * 0.6]);
    }
    return walls;
  }
  /** Les ombres vues depuis (ox, oy) jusqu'à R : un Path2D, calculé une fois par image. */
  function shadePath(ox, oy, R) {
    const key = Math.round(ox) + ',' + Math.round(oy) + ',' + Math.round(R / 16);
    let p = shadePaths.get(key);
    if (p) return p;
    if (!propsNow) { propsNow = []; for (const q of G.World.visibleProps(G.Camera)) if (q.solid) propsNow.push([q.x, q.y, q.r + 2]); }
    p = new Path2D(); p.n = 0;
    const F = R * 2;
    for (const list of [propsNow, arenaWalls()]) for (const [bx, by, br] of list) {
      const dx = bx - ox, dy = by - oy, d2 = dx * dx + dy * dy;
      if (d2 > R * R) continue;
      const d = Math.sqrt(d2);
      if (d < br + 30) continue;                          // (collé à l'origine : pas d'abri, comme covered())
      const th = Math.atan2(dy, dx), al = Math.asin(Math.min(1, br / d)), L = Math.sqrt(d2 - br * br);
      p.moveTo(ox + Math.cos(th + al) * L, oy + Math.sin(th + al) * L);
      p.lineTo(ox + Math.cos(th + al) * F, oy + Math.sin(th + al) * F);
      p.lineTo(ox + Math.cos(th - al) * F, oy + Math.sin(th - al) * F);
      p.lineTo(ox + Math.cos(th - al) * L, oy + Math.sin(th - al) * L);
      p.closePath();
      p.n++;
    }
    shadePaths.set(key, p);
    return p;
  }

  function drawCover(ctx, h, k) {
    if (typeof Path2D !== 'function') return;
    const C = G.BOSS_PATTERNS.cfg.cover;
    const ox = h.ox != null ? h.ox : h.x, oy = h.oy != null ? h.oy : h.y, R = (isLine(h) ? h.len : h.r) + 40;
    const path = shadePath(ox, oy, R);
    if (!path.n) return;
    ctx.save();
    // Dans la zone de l'attaque seulement (le cercle, ou la bande du rayon).
    if (isLine(h)) {
      ctx.translate(h.x, h.y); ctx.rotate(h.angle);
      ctx.beginPath(); ctx.rect(0, -h.w / 2, h.len, h.w); ctx.clip();
      ctx.rotate(-h.angle); ctx.translate(-h.x, -h.y);
    } else { ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, 6.2832); ctx.clip(); }
    // (Un seul remplissage : les ombres qui se chevauchent ne foncent pas plus.)
    const fade = Math.min(1, k * 3);
    ctx.globalAlpha = C.alpha * fade;
    ctx.fillStyle = C.color || '#000000';
    ctx.fill(path, 'nonzero');
    // Liseré (data : cover.edge ; aucun par défaut).
    if (C.edge) {
      ctx.globalAlpha = fade * 0.7;
      ctx.strokeStyle = C.edge; ctx.lineWidth = 2;
      ctx.stroke(path);
    }
    ctx.restore();
  }

  /** Avisos en el suelo (debajo de los Pokémon). */
  function draw(ctx) {
    const now = performance.now();
    const blink = Math.sin(now / 60) > 0;
    shadePaths.clear(); propsNow = null;               // (ombres : recalculées une fois par image)
    for (const h of list) {
      if (h.hit) { drawAfter(ctx, h, now); continue; }
      if (coverOn(h)) drawCover(ctx, h, Math.min(1, h.t / h.delay));
      const k = Math.min(1, h.t / h.delay);
      ctx.save();
      if (h.kind === 'zone' && h.holes) {
        drawHoles(ctx, h, k, blink);
      } else if (h.kind === 'zone') {
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = h.color;
        ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * 0.75, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.32;
        ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r * k, h.r * 0.75 * k, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = k > 0.75 && blink ? 0.95 : 0.6;
        ctx.strokeStyle = h.color; ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * 0.75, 0, 0, 6.2832); ctx.stroke();
        if (h.vis === 'meteor') {
          // FORK : el meteorito cae en diagonal hacia su marca.
          const f = 1 - k, mx = h.x + f * 160, my = h.y - f * 340;
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.5 * k;
          ctx.strokeStyle = '#ffd08a'; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(mx + 40, my - 80); ctx.lineTo(mx, my); ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#6a4a3a'; ctx.beginPath(); ctx.arc(mx, my, 9, 0, 6.2832); ctx.fill();
          ctx.fillStyle = '#ff9a5c'; ctx.beginPath(); ctx.arc(mx - 2, my - 2, 5, 0, 6.2832); ctx.fill();
        }
      } else if (h.kind === 'ring') {
        // FORK : corona entre r0 y r.
        const r0 = h.r0 || 0;
        const annulus = (a, b) => {
          ctx.beginPath();
          ctx.ellipse(h.x, h.y, b, b * 0.75, 0, 0, 6.2832);
          if (a > 0) ctx.ellipse(h.x, h.y, a, a * 0.75, 0, 6.2832, 0, true);
          ctx.fill();
        };
        ctx.fillStyle = h.color;
        ctx.globalAlpha = 0.14; annulus(r0, h.r);
        ctx.globalAlpha = 0.3; annulus(r0, r0 + (h.r - r0) * k);
        ctx.globalAlpha = k > 0.75 && blink ? 0.95 : 0.6;
        ctx.strokeStyle = h.color; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * 0.75, 0, 0, 6.2832); ctx.stroke();
        if (r0 > 0) { ctx.beginPath(); ctx.ellipse(h.x, h.y, r0, r0 * 0.75, 0, 0, 6.2832); ctx.stroke(); }
      } else {
        ctx.translate(h.x, h.y);
        ctx.rotate(h.angle);
        ctx.globalAlpha = h.vis === 'dust' ? 0.22 : 0.14;
        ctx.fillStyle = h.color;
        ctx.fillRect(0, -h.w / 2, h.len, h.w);
        ctx.globalAlpha = 0.34;
        ctx.fillRect(0, -h.w / 2 * k, h.len, h.w * k);
        ctx.globalAlpha = k > 0.75 && blink ? 0.95 : 0.55;
        ctx.strokeStyle = h.color; ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(0, -h.w / 2, h.len, h.w);
        if (h.spin) {
          // FORK : el láser girará: arco con flecha hacia donde barre.
          const sweep = G.U.clamp(h.spin * (h.active || 1), -3.2, 3.2), R = Math.min(h.len, 160);
          ctx.setLineDash([]); ctx.lineWidth = 3; ctx.globalAlpha = 0.8;
          ctx.beginPath(); ctx.arc(0, 0, R, Math.min(0, sweep), Math.max(0, sweep)); ctx.stroke();
          const ea = sweep, ex = Math.cos(ea) * R, ey = Math.sin(ea) * R, dir = Math.sign(sweep) || 1;
          ctx.beginPath(); ctx.moveTo(ex, ey);
          ctx.lineTo(ex - Math.cos(ea + dir * 1.2) * 10, ey - Math.sin(ea + dir * 1.2) * 10);
          ctx.lineTo(ex - Math.cos(ea - dir * 0.4) * 10, ey - Math.sin(ea - dir * 0.4) * 10);
          ctx.closePath(); ctx.fillStyle = h.color; ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  /*
   * FORK (02/12/2026) : Santuario. La zone se remplit SAUF les bulles sûres (trous dans le même
   * chemin, règle evenodd), entourées de bleu clair qui clignote à la fin.
   */
  function drawHoles(ctx, h, k, blink) {
    const zone = (r, kk) => {
      ctx.beginPath();
      ctx.ellipse(h.x, h.y, r * kk, r * 0.75 * kk, 0, 0, 6.2832);
      for (const o of h.holes) { ctx.moveTo(o[0] + o[2], o[1]); ctx.ellipse(o[0], o[1], o[2], o[2] * 0.75, 0, 0, 6.2832); }
    };
    ctx.fillStyle = h.color;
    ctx.globalAlpha = 0.18; zone(h.r, 1); ctx.fill('evenodd');
    ctx.globalAlpha = 0.3; zone(h.r, k); ctx.fill('evenodd');
    ctx.globalAlpha = k > 0.75 && blink ? 0.95 : 0.6;
    ctx.strokeStyle = h.color; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * 0.75, 0, 0, 6.2832); ctx.stroke();
    ctx.setLineDash([]);
    for (const o of h.holes) {
      ctx.globalAlpha = 0.22; ctx.fillStyle = '#7dfcff';
      ctx.beginPath(); ctx.ellipse(o[0], o[1], o[2], o[2] * 0.75, 0, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = k > 0.6 && blink ? 1 : 0.8; ctx.strokeStyle = '#7dfcff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(o[0], o[1], o[2], o[2] * 0.75, 0, 0, 6.2832); ctx.stroke();
    }
  }

  /** FORK : lo que queda tras caer: la zona que dura y el láser que gira. */
  function drawAfter(ctx, h, now) {
    const left = h.delay + h.end - h.t;
    if (h.stay && h.kind === 'zone' && left > 0) {
      const fade = Math.min(1, left / 0.5, (h.t - h.delay) / 0.2);
      ctx.save();
      ctx.globalAlpha = (0.3 + Math.sin(now / 120 + h.x) * 0.06) * fade;
      ctx.fillStyle = h.color;
      ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * 0.75, 0, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 0.6 * fade;
      ctx.strokeStyle = h.slow ? '#e6f6ff' : '#fff0c0'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r * 0.8, h.r * 0.6, 0, 0, 6.2832); ctx.stroke();
      ctx.restore();
      if (Math.random() < 0.25 && G.Camera.sees(h.x, h.y, h.r)) {
        const a = Math.random() * 6.2832, d = Math.random() * h.r;
        G.FX.px(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d * 0.75, h.slow ? '#e6f6ff' : h.color, { vy: h.slow ? -6 : -40, life: 0.5 });
      }
    } else if (h.active && h.kind === 'beam' && h.t < h.delay + h.active) {
      ctx.save();
      ctx.translate(h.x, h.y - G.LIFT);
      ctx.rotate(h.angle);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = h.color;
      ctx.fillRect(0, -h.w / 2 - 3, h.len, h.w + 6);
      ctx.globalAlpha = 0.95;
      ctx.fillRect(0, -h.w / 4, h.len, h.w / 2);
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85;
      ctx.fillRect(0, -2, h.len, 4);
      ctx.restore();
    }
  }

  return { add, clear, update, draw, inside, get all() { return list; }, get count() { return list.length; } };
})();
