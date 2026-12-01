/* ============ buddy.js — le petit compagnon qui te suit (en partie) ============
 * FORK PokéSurvivor ISEN. Valeurs : js/data/buddy.js (G.BUDDY). Menu : js/ui/buddy-ui.js.
 *
 * Chaque Pokémon a le sien (mejora « Compañero », réglé dans Mejoras > Compañero :
 * save.pbuddy[dex]). Un seul en partie, le tien, géré sur ton écran : il suit ton Pokémon à distance
 * (`follow.dist`), le rejoint d'un coup s'il est trop loin (faille, Sentence d'Arceus...) et
 * tire tout seul sur l'ennemi le plus proche à portée. Ses tirs sont des projectiles comme les
 * tiens (owner = ton Pokémon) : ils passent par combat.js (types, coop, ce que tu infliges).
 * Il ne prend pas de coups et ne bloque rien.
 */
G.Buddy = (() => {
  let b = null;

  /** Le compagnon du Pokémon `main` (save.pbuddy[main]) : { dex, on, upg } ou null. */
  const cfgOf = main => { const s = G.DB.save; return (s && s.pbuddy && s.pbuddy[main]) || null; };
  /** Niveau acheté d'une de ses améliorations, pour le compagnon du Pokémon `main`. */
  const lv = (id, main) => { const c = cfgOf(main); return Math.max(0, Math.floor((c && c.upg && +c.upg[id]) || 0)); };

  /**
   * Début de partie : le compagnon de ton Pokémon (`main`), s'il l'a débloqué (mejora
   * « Compañero », perks.buddy) et activé ; pas en duel.
   */
  function reset(pl, duel, main, perks) {
    b = null;
    const s = G.DB.save, B = G.BUDDY, c = cfgOf(main);
    if (!G.FORK.features.buddy || !B || duel || !pl || !perks || !perks.buddy || !c || !c.on) return;
    const mon = G.DEX_BY[c.dex];
    if (!mon || !s.owned[c.dex] || !G.SPRITE_META[c.dex]) return;
    const type = mon.types[0], move = G.Moves.BY_ID[G.Moves.startFor(mon)];
    b = {
      dex: mon.dex, mon, type, cat: (move && move.cat) || 'special',
      x: pl.x - B.follow.dist, y: pl.y + 8, cd: 1.5,
      anim: new G.Sprites.Animator(mon.dex, G.Sprites.playerScale(mon.dex) * B.scale, false),
      dmg: B.atk.dmg * (mon.atk || 1) * (1 + lv('pow', main) * 0.2),
      every: B.atk.cd * Math.max(0.3, 1 - lv('rate', main) * 0.06),
      range: B.atk.range * (1 + lv('range', main) * 0.12),
      shots: 1 + lv('multi', main)
    };
  }

  function update(dt, pl) {
    if (!b || !pl) return;
    const B = G.BUDDY;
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
      const sp = Math.max(60, (pl.spd || 120) * B.follow.speed) * (d > 120 ? 1.6 : 1);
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
    let best = null, bd = b.range * b.range;
    for (const e of G.EnemyMgr.queryCircle(b.x, b.y, b.range)) {
      if (e.dead || e.pvp || e.hidden) continue;
      const q = G.U.dist2(e.x, e.y, b.x, b.y);
      if (q < bd) { bd = q; best = e; }
    }
    if (!best) { b.cd = 0.2; return; }
    b.cd = b.every;
    const a0 = Math.atan2(best.y - b.y, best.x - b.x);
    const dmg = b.dmg * (1 + (pl.level || 1) * B.atk.perLevel);
    for (let i = 0; i < b.shots; i++) {
      const a = a0 + (i - (b.shots - 1) / 2) * 0.18;
      G.Projectiles.spawn({
        x: b.x, y: b.y, vx: Math.cos(a) * B.atk.speed, vy: Math.sin(a) * B.atk.speed,
        dmg, r: 5, life: b.range / B.atk.speed + 0.15, pierce: 0, color: G.U.TYPE_COLOR[b.type],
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

  return { reset, update, drawable, lv, cfgOf, get active() { return !!b; } };
})();
