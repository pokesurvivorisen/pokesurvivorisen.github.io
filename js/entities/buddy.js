/* ============ buddy.js — le petit compagnon qui te suit (en partie) ============
 * FORK PokéSurvivor ISEN. Valeurs : js/data/buddy.js (G.BUDDY). Menu : js/ui/buddy-ui.js.
 *
 * Chaque Pokémon a le sien (mejora « Compañero », réglé dans Mejoras > Compañero :
 * save.pbuddy[dex]). Un seul en partie, le tien, géré sur ton écran : il suit ton Pokémon à distance
 * (`follow.dist`), le rejoint d'un coup s'il est trop loin (faille, Sentence d'Arceus...) et
 * tire tout seul sur l'ennemi le plus proche à portée. Ses tirs sont des projectiles comme les
 * tiens (owner = ton Pokémon) : ils passent par combat.js (types, coop, ce que tu infliges).
 * Il ne prend pas de coups et ne bloque rien.
 *
 * Coop (FORK, 01/12/2026) : chaque joueur annonce le sien dans la salle (social.js : `b`, voir
 * dexFor), et les compagnons des autres suivent leur Pokémon sur ton écran (`mates`). Ceux-là
 * ne font que suivre : leurs tirs sont faits par leur maître, sur son écran.
 */
G.Buddy = (() => {
  let b = null;
  const mates = new Map();      // uid d'un coéquipier -> son compagnon { dex, x, y, px, py, back, anim, walkT }

  /** Le compagnon du Pokémon `main` (save.pbuddy[main]) : { dex, on, upg } ou null. */
  const cfgOf = main => { const s = G.DB.save; return (s && s.pbuddy && s.pbuddy[main]) || null; };
  /** Niveau acheté d'une de ses améliorations, pour le compagnon du Pokémon `main`. */
  const lv = (id, main) => { const c = cfgOf(main); return Math.max(0, Math.floor((c && c.upg && +c.upg[id]) || 0)); };

  /** FORK (02/12/2026) : le compagnon de `main` en version shiny ? (choisi, et ce shiny est à toi) */
  function shinyFor(main) {
    const c = cfgOf(main);
    return !!(c && c.shiny && G.DB.ownsShiny(c.dex) && G.Sprites.hasShiny(c.dex));
  }

  /** Le compagnon qui suivra le Pokémon `main` en partie (son dex), ou 0 : sert à la salle coop. */
  function dexFor(main) {
    const c = G.FORK.features.buddy && G.BUDDY && cfgOf(main), s = G.DB.save;
    return c && c.on && s.owned[c.dex] && G.SPRITE_META[c.dex] && G.Upgrades.perks(G.DB.upgradesOf(main)).buddy ? c.dex : 0;
  }

  /**
   * FORK : ses valeurs au début d'une partie (avant de grandir avec ton niveau) : le compagnon
   * de `main` et ses améliorations. Sert à reset() et à la fiche de Mejoras > Compañero.
   */
  function baseStats(main) {
    const B = G.BUDDY, c = cfgOf(main), mon = c && G.DEX_BY[c.dex];
    if (!mon) return null;
    return {
      mon, dmg: B.atk.dmg * (mon.atk || 1) * (1 + lv('pow', main) * 0.2),
      every: B.atk.cd * Math.max(0.3, 1 - lv('rate', main) * 0.06),
      range: B.atk.range * (1 + lv('range', main) * 0.12),
      shots: 1 + lv('multi', main)
    };
  }

  /**
   * Début de partie : le compagnon de ton Pokémon (`main`), s'il l'a débloqué (mejora
   * « Compañero », perks.buddy) et activé ; pas en duel.
   */
  function reset(pl, duel, main, perks) {
    b = null;
    mates.clear();
    const s = G.DB.save, B = G.BUDDY, c = cfgOf(main);
    if (!G.FORK.features.buddy || !B || duel || !pl || !perks || !perks.buddy || !c || !c.on) return;
    const mon = G.DEX_BY[c.dex];
    if (!mon || !s.owned[c.dex] || !G.SPRITE_META[c.dex]) return;
    const type = mon.types[0], move = G.Moves.BY_ID[G.Moves.startFor(mon)], st = baseStats(main);
    b = {
      dex: mon.dex, mon, type, cat: (move && move.cat) || 'special',
      x: pl.x - B.follow.dist, y: pl.y + 8, cd: 1.5,
      anim: new G.Sprites.Animator(mon.dex, G.Sprites.playerScale(mon.dex) * B.scale, shinyFor(main)), lvl: null,
      baseScale: G.Sprites.playerScale(mon.dex) * B.scale,          // (il grandit un peu avec ton niveau : stats().size)
      dmg: st.dmg, every: st.every, range: st.range, shots: st.shots
    };
  }

  /*
   * FORK : il progresse avec toi (data/buddy.js : grow) : ses stats du moment selon ton niveau
   * dans la partie. À chaque niveau que tu prends, il grandit un peu et brille.
   */
  function stats(pl) {
    const B = G.BUDDY, Gr = B.grow || {}, L = Math.max(0, (pl.level || 1) - 1);
    return {
      dmg: b.dmg * (1 + L * (Gr.dmg || 0)),
      every: b.every * Math.max(Gr.cdMin || 0.4, 1 - L * (Gr.cd || 0)),
      range: b.range * (1 + L * (Gr.range || 0)),
      shots: b.shots + (Gr.shotsEvery ? Math.min(Gr.shotsMax || 0, Math.floor(L / Gr.shotsEvery)) : 0),
      move: 1 + L * (Gr.move || 0),
      size: 1 + Math.min(Gr.sizeMax || 0, L * (Gr.size || 0))
    };
  }
  function levelCheck(pl) {
    if (b.lvl === pl.level) return;
    const up = b.lvl != null && pl.level > b.lvl;
    b.lvl = pl.level;
    b.anim.scale = b.baseScale * stats(pl).size;
    if (!up) return;
    const col = G.U.TYPE_COLOR[b.type] || '#ffd23f';
    G.FX.ring(b.x, b.y, 4, 42, col, 0.45, 3);
    G.FX.burst(b.x, b.y - 10, col, 8, 90);
  }

  /*
   * Coop : les compagnons des autres suivent leur Pokémon (une copie, p.x/p.y viennent du réseau),
   * comme le tien suit le tien, mais sans tirer. Créés au besoin, oubliés quand le joueur part.
   */
  function updateMates(dt, pl) {
    if (!G.Coop.active || !G.FORK.features.buddy || !G.BUDDY) { if (mates.size) mates.clear(); return; }
    const B = G.BUDDY, seen = new Set();
    const L = Math.max(0, ((pl && pl.level) || 1) - 1), Gr = B.grow || {};
    const size = 1 + Math.min(Gr.sizeMax || 0, L * (Gr.size || 0)), move = 1 + L * (Gr.move || 0);
    for (const p of G.Coop.puppets()) {
      const dex = p.buddyDex;
      if (!dex || !G.DEX_BY[dex] || !G.SPRITE_META[dex]) continue;
      seen.add(p.uid);
      let f = mates.get(p.uid);
      const sh = !!p.buddyShiny;
      if (!f || f.dex !== dex || f.sh !== sh) {
        const sc = G.Sprites.playerScale(dex) * B.scale;
        if (sh) G.Sprites.preload([dex], 8000, true);
        f = { dex, sh, x: p.x - B.follow.dist, y: p.y + 8, px: p.x, py: p.y, back: Math.PI / 2, walkT: 0, sc,
              anim: new G.Sprites.Animator(dex, sc, sh) };
        mates.set(p.uid, f);
      }
      f.anim.scale = f.sc * size;                       // (même niveau pour toute l'équipe)
      // Sa vitesse, d'après le déplacement de sa copie depuis l'image d'avant.
      const vx = dt > 0 ? (p.x - f.px) / dt : 0, vy = dt > 0 ? (p.y - f.py) / dt : 0;
      f.px = p.x; f.py = p.y;
      const real = Math.min(2000, Math.hypot(vx, vy)), moving = real > 25;
      if (moving) f.back = Math.atan2(vy, vx) + Math.PI;
      const tx = p.x + Math.cos(f.back) * B.follow.dist, ty = p.y + Math.sin(f.back) * B.follow.dist * 0.7;
      const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy);
      if (d > 500) { f.x = tx; f.y = ty; }
      else if (d > 6) {
        const sp = Math.max(60, (p.spd || 120) * B.follow.speed, real * B.follow.speed) * (d > 160 ? 2.2 : d > 100 ? 1.5 : 1) * move;
        const k = Math.min(1, sp * dt / d);
        f.x += dx * k; f.y += dy * k;
        f.walkT = 0.3;
        if (d > 14) f.anim.dir = G.Sprites.dirFromAngle(Math.atan2(dy, dx));
      }
      if (moving) {
        f.walkT = 0.3;
        if (d <= 14) f.anim.dir = G.Sprites.dirFromAngle(Math.atan2(vy, vx));
      }
      f.walkT = Math.max(0, f.walkT - dt);
      f.anim.loop(f.walkT > 0 ? 'Walk' : 'Idle', 1);
      f.anim.update(dt);
    }
    for (const u of [...mates.keys()]) if (!seen.has(u)) mates.delete(u);
  }

  function update(dt, pl) {
    updateMates(dt, pl);
    if (!b || !pl) return;
    const B = G.BUDDY;
    levelCheck(pl);
    const S = stats(pl);
    // Suivre : un peu derrière ton Pokémon (à l'opposé de là où il va).
    const back = pl.moveAngle != null ? pl.moveAngle + Math.PI : Math.PI / 2;
    const tx = pl.x + Math.cos(back) * B.follow.dist, ty = pl.y + Math.sin(back) * B.follow.dist * 0.7;
    const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
    // (Il va un peu plus vite que toi : il te rattrape, s'arrête, repart... L'animation de marche
    //  continue donc tant que tu bouges ou qu'il vient de bouger (`walkT`), sinon elle repartait
    //  du début à chaque image ; et sa direction ne suit que de vrais écarts, pas les petits.)
    const plMoving = Math.hypot(pl._vx || 0, pl._vy || 0) > 25;
    if (d > 500) { b.x = tx; b.y = ty; }                   // téléporté avec toi (faille, Arceus...)
    else if (d > 6) {
      // (FORK, 01/12/2026 : sur ta vitesse RÉELLE — objets, pouvoirs et boosts compris — et
      //  bien plus vite quand il est loin : avant, il décrochait et tirait peu.)
      const real = Math.hypot(pl._vx || 0, pl._vy || 0);
      const sp = Math.max(60, (pl.spd || 120) * B.follow.speed, real * B.follow.speed) * (d > 160 ? 2.2 : d > 100 ? 1.5 : 1) * S.move;
      const k = Math.min(1, sp * dt / d);
      b.x += dx * k; b.y += dy * k;
      b.walkT = 0.3;
      if (d > 14) b.anim.dir = G.Sprites.dirFromAngle(Math.atan2(dy, dx));
    }
    if (plMoving) {
      b.walkT = 0.3;
      if (d <= 14) b.anim.dir = G.Sprites.dirFromAngle(Math.atan2(pl._vy, pl._vx));   // collé à toi : il regarde où tu vas
    }
    b.walkT = Math.max(0, (b.walkT || 0) - dt);
    b.anim.loop(b.walkT > 0 ? 'Walk' : 'Idle', 1);
    b.anim.update(dt);

    // Tirer sur l'ennemi le plus proche à portée.
    if (pl.dead || (b.cd -= dt) > 0) return;
    let best = null, bd = S.range * S.range;
    for (const e of G.EnemyMgr.queryCircle(b.x, b.y, S.range)) {
      if (e.dead || e.pvp || e.hidden) continue;
      const q = G.U.dist2(e.x, e.y, b.x, b.y);
      if (q < bd) { bd = q; best = e; }
    }
    if (!best) { b.cd = 0.2; return; }
    b.cd = S.every;
    const a0 = Math.atan2(best.y - b.y, best.x - b.x);
    for (let i = 0; i < S.shots; i++) {
      const a = a0 + (i - (S.shots - 1) / 2) * 0.18;
      G.Projectiles.spawn({
        x: b.x, y: b.y, vx: Math.cos(a) * B.atk.speed, vy: Math.sin(a) * B.atk.speed,
        dmg: S.dmg, r: 5, life: S.range / B.atk.speed + 0.15, pierce: 0, color: G.U.TYPE_COLOR[b.type],
        hits: new Set(), vis: G.VFX.forType(b.type), owner: pl, mtype: b.type, mcat: b.cat, src: null
      });
    }
    b.anim.play('Shoot', { speed: 1.4 });
  }

  /** Pour l'ordre d'affichage de la scène (par Y, comme le reste). */
  function drawable() {
    if (!b) return null;
    return { y: b.y, draw(ctx) { b.anim.draw(ctx, b.x, b.y, {}); } };
  }
  /** Coop : ceux des coéquipiers, à dessiner comme le tien. */
  function mateDrawables() {
    const out = [];
    for (const f of mates.values()) out.push({ y: f.y, draw(ctx) { f.anim.draw(ctx, f.x, f.y, {}); } });
    return out;
  }

  return { reset, update, drawable, mateDrawables, lv, cfgOf, dexFor, shinyFor, baseStats, get active() { return !!b; } };
})();
