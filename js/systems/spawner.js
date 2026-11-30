/* ============ spawner.js — oleadas, jefes y shinies ============
 * Los enemigos aparecen en un anillo justo fuera de la vista, así que nunca
 * se materializan en pantalla. Cada ~45 s hay una "marea": una avalancha
 * concentrada desde un lado concreto, para romper el ritmo.
 *
 * Cada enemigo tiene 1/4096 de salir shiny (como en los juegos clásicos).
 * Una run mata 1.500–4.000, así que sale uno cada 1–3 partidas.
 *
 * Cooperativo (sólo en el anfitrión): aparecen alrededor de un jugador vivo
 * al azar, fuera de la vista de TODOS, y hay más y más fuertes según cuántos
 * jugáis (ver G.Coop.scaleRate / scaleHp).
 */
G.Spawner = (() => {
  // Tope de enemigos a la vez (antes 420: con tantos se ralentizaba). Cuando
  // se llega al tope, los que siguen saliendo son "élite" (más vida, daño y
  // experiencia), así la dificultad no baja.
  const CAP = 64, ELITE_FROM = 0.85;
  // Menos Pokémon pero más fuertes (la pantalla no se satura): salen ~24% de
  // los de antes, cada uno con más vida, daño y experiencia.
  const DENSITY = 0.24, DMG_K = 2.4, XP_K = 5.6;
  // La resistencia extra crece con la run: al principio ×3,3 y hasta ×5
  // hacia el minuto 6, cuando ya tienes ataques para tumbarlos.
  // FORK : valeurs dans js/data/difficulty.js (enemyHp), plus basses au début.
  const hpK = t => { const h = G.DIFFICULTY.enemyHp; return h.start + Math.min(h.extra, t / h.ramp); };
  const SHINY_RATE = 1 / 4096;
  let acc = 0, bossIdx = 0, surgeT = 32, announce = null, announceT = 0, preloadT = 0;
  let forceShiny = 0;           // para pruebas: los N próximos salen shiny

  function reset() {
    acc = 0; bossIdx = 0; surgeT = 32; announce = null; announceT = 0; preloadT = 0;
    waveT = 0; lull = false;
    G.Enemies.rollRun();
    G.Sprites.preload(G.Enemies.upcomingDex(0, 80));
  }

  // FORK : vagues et creux (G.DIFFICULTY.waves ; interrupteur G.FORK.features.spawnWaves).
  // Le débit d'origine ne faisait que monter, sans jamais un moment pour souffler.
  let waveT = 0, lull = false;
  /** × débit maintenant : monte pendant une vague, presque rien pendant un creux. */
  function waveK(dt) {
    const W = G.FORK.features.spawnWaves && G.DIFFICULTY.waves;
    if (!W) return 1;
    waveT += dt;
    const len = lull ? W.off : W.on;
    if (waveT >= len) {
      waveT -= len; lull = !lull;
      if (!lull && W.say) say(W.say, 2.2);
    }
    return lull ? W.low : W.from + (W.peak - W.from) * Math.min(1, waveT / W.on);
  }

  /** Enemigos por segundo según el minuto de la run. */
  function rate(t) {
    return (1.6 + t * 0.028 + Math.pow(t / 60, 1.6) * 0.5) * DENSITY;
  }

  /** Radio de "fuera de la vista": el de la cámara, o más si alguien la tiene alejada (Luminosfera). */
  function outR() {
    let z = G.Camera.zoom;
    for (const o of players) if (o.net && o.net.zm > z) z = o.net.zm;
    return G.Camera.outerRadius() * z / G.Camera.zoom;
  }

  function ringPoint(pl, angle) {
    const d = outR() + G.U.rand(10, 70);
    return [pl.x + Math.cos(angle) * d, pl.y + Math.sin(angle) * d * 0.9];
  }

  let players = [];

  /** ¿Lo vería algún jugador? (para no aparecer delante de nadie) */
  function seenByAnyone(x, y) {
    const r = outR() - 30;
    return players.some(o => G.U.dist2(o.x, o.y, x, y) < r * r);
  }

  /** Punto del anillo donde quepa: no dentro de paredes ni en el agua. */
  function freePoint(pl, angle, flying) {
    for (let i = 0; i < 8; i++) {
      const a = angle + (i === 0 ? 0 : G.U.rand(-0.9, 0.9));
      const [x, y] = ringPoint(pl, a);
      if (players.length > 1 && seenByAnyone(x, y)) continue;
      if (flying || G.World.isFree(x, y, 14)) return [x, y];
    }
    return null;
  }

  /** Jugador alrededor del que sale el siguiente enemigo (nunca uno que aún vuelve de la grieta). */
  function anchor() {
    const alive = players.filter(o => !o.dead && !G.Rift.leftBehind(o));
    return alive.length ? G.U.pick(alive) : players[0];
  }

  function scaled(sc, k) { return k === 1 ? sc : Object.assign({}, sc, { hp: sc.hp * k }); }

  function isFlyer(def) { return G.Sprites.hovers(def.dex); }

  function rollShiny(dex) {
    if (!G.Sprites.hasShiny(dex)) return false;
    if (forceShiny > 0) { forceShiny--; return true; }
    return Math.random() < SHINY_RATE;
  }

  // Como mucho 3 curanderos, 3 escuderos y 3 invocadores vivos a la vez
  // (18-10-2026: juntos dejaban a la horda, y a los jefes, casi inmortales).
  // Si ya hay 3 de uno, sale otro del elenco.
  const SUPPORT_MAX = 3, SUPPORT = new Set(['healer', 'shielder', 'summoner']);
  /** Tipos de apoyo que ya tienen 3 vivos. */
  function supportFull() {
    const n = {}, full = new Set();
    for (const e of G.EnemyMgr.all()) {
      if (!e.dead && SUPPORT.has(e.behavior) && (n[e.behavior] = (n[e.behavior] || 0) + 1) >= SUPPORT_MAX) full.add(e.behavior);
    }
    return full;
  }

  /**
   * FORK : parmi ce que la partie a tiré pour ce palier, les Pokémon des types du biome
   * sortent plus souvent (data/biomes.js : types, × par type, plafonné à [0,2 ; 4]).
   * En mode 'rotation' (jeu d'origine), tirage uniforme comme avant.
   */
  function pickDef(bag, pl) {
    const B = G.World.spatial() && G.Tiles.BIOMES[G.World.biomeAt(pl.x, pl.y)];
    const aff = B && B.def && B.def.types;
    if (!aff || bag.length < 2) return G.U.pick(bag);
    const w = bag.map(d => {
      const types = (G.DEX_BY[d.dex] && G.DEX_BY[d.dex].types) || [];
      return G.U.clamp(types.reduce((m, ty) => m * (aff[ty] != null ? aff[ty] : 1), 1), 0.2, 4);
    });
    let r = Math.random() * w.reduce((a, x) => a + x, 0), i = 0;
    while (i < bag.length - 1 && (r -= w[i]) > 0) i++;
    return bag[i];
  }

  function spawnOne(pl, t, angle) {
    const bag = G.Enemies.bagAt(t);
    let def = pickDef(bag, pl);
    if (SUPPORT.has(def.behavior)) {
      const full = supportFull();
      if (full.has(def.behavior)) {
        const rest = bag.filter(d => !full.has(d.behavior));
        if (!rest.length) return null;
        def = G.U.pick(rest);
      }
    }
    const pt = freePoint(pl, angle == null ? Math.random() * 6.2832 : angle, isFlyer(def));
    if (!pt) return null;
    const shiny = rollShiny(def.dex);
    const e = new G.Enemy(def, pt[0], pt[1], scaled(G.Enemies.scale(t), G.Coop.scaleHp(players.length) * hpK(t)));
    e.dmg *= DMG_K; e.xp = Math.round(e.xp * XP_K);
    if (G.EnemyMgr.count >= CAP * ELITE_FROM) { e.elite = true; e.maxHp = e.hp = Math.round(e.maxHp * 1.6); e.dmg *= 1.25; e.xp = Math.round(e.xp * 1.6); }
    if (shiny) e.makeShiny();
    if (G.Events.golden) e.makeGolden();
    G.EnemyMgr.add(e);
    if (shiny) {
      say('¡Un ' + e.name + ' shiny anda cerca!', 3.4);
      G.Audio.sfx('shiny');
    }
    return e;
  }

  function spawnBoss(pl, t, b) {
    const [x, y] = ringPoint(pl, Math.random() * 6.2832);
    const e = new G.Enemy(b, x, y, scaled(G.Enemies.bossScale(t), G.Coop.scaleHp(players.length) * (players.length > 1 ? 1.4 : 1)), true);
    if (rollShiny(b.dex)) e.makeShiny();
    G.EnemyMgr.add(e);
    say('¡' + e.name + (e.shiny ? ' shiny' : '') + ' salvaje apareció!', 3.2);
    G.Camera.kick(1.1);
    G.Audio.sfx('boss');
    return e;
  }

  /** @param who  el jugador o la lista de jugadores (cooperativo) */
  function update(dt, who, t) {
    players = Array.isArray(who) ? who : [who];
    if (announceT > 0) announceT -= dt;
    // En la arena de la grieta no sale nada más (y el reloj de jefes espera).
    // En la Sentencia de Arceus, sólo sus legendarios (systems/judgment.js).
    if (G.Rift.inArena || G.Judgment.active) return;

    // Precarga lo que va a salir en el próximo minuto.
    preloadT -= dt;
    if (preloadT <= 0) { preloadT = 10; G.Sprites.preload(G.Enemies.upcomingDex(t, 60)); }

    // --- jefes ---
    const b = G.Enemies.BOSSES[bossIdx];
    if (b && t >= b.at) { spawnBoss(anchor(), t, b); bossIdx++; }

    // Combate de jefe: las oleadas bajan al 25% y no hay mareas, para que el
    // jefe sea un momento propio y se le pueda apuntar entre la multitud.
    const bossFight = G.EnemyMgr.bossAlive();

    // --- goteo normal ---
    const wk = waveK(dt);                                  // FORK : vagues et creux
    if (G.EnemyMgr.count < CAP) {
      acc += rate(t) * G.Coop.scaleRate(players.length) * (bossFight ? 0.25 : 1) * wk * dt;
      let n = Math.floor(acc);
      acc -= n;
      while (n-- > 0 && G.EnemyMgr.count < CAP) spawnOne(anchor(), t);
    }

    // --- marea ---
    if (!bossFight && !lull) surgeT -= dt;                 // (FORK : pas de marée pendant un creux)
    if (surgeT <= 0) {
      surgeT = G.U.rand(38, 56);
      const base = Math.random() * 6.2832;
      const target = anchor();
      const n = Math.min(CAP - G.EnemyMgr.count, Math.round((14 + Math.floor(t / 22)) * G.Coop.scaleRate(players.length) * 0.4));
      for (let i = 0; i < n; i++) spawnOne(target, t, base + G.U.rand(-0.55, 0.55));
      say('¡Marea de Pokémon!', 2.2);
      G.Audio.sfx('surge');
    }
  }

  /** Unos cuantos de golpe desde un lado (al empezar una horda). */
  function burst(n) {
    const base = Math.random() * 6.2832, target = anchor() || G.Game.player, t = G.Game.st.time;
    for (let i = 0; i < n && G.EnemyMgr.count < CAP + 10; i++) spawnOne(target, t, base + G.U.rand(-0.6, 0.6));
  }

  /**
   * Un rezagado vuelve a salir por delante del jugador (hacia donde corre),
   * fuera de la vista. Devuelve false si no hay sitio (entonces se quita).
   */
  function ahead(e, pl) {
    if (!players.length) players = [pl];
    const sp = Math.hypot(pl._vx || 0, pl._vy || 0);
    const a0 = sp > 20 ? Math.atan2(pl._vy, pl._vx) : Math.random() * 6.2832;
    const pt = freePoint(pl, a0 + G.U.rand(-0.9, 0.9), e.flying);
    if (!pt) return false;
    e.x = pt[0]; e.y = pt[1]; e.kx = e.ky = 0;
    e.phase = 'walk'; e.pt = 0; e.jump = null; e.jumpLift = 0;
    return true;
  }

  /** Aviso grande en pantalla (también lo usan el bioma y los shinies). */
  /** @param local  sólo en este ordenador (no se manda a los compañeros) */
  function say(text, secs = 2.6, local = false) {
    announce = text; announceT = secs;
    if (G.Coop.isHost && !local) G.Coop.say(text, secs);
  }

  function banner() { return announceT > 0 ? { text: announce, t: announceT } : null; }

  /** Invitado en cooperativo: sólo corre el reloj del aviso. */
  function tickBanner(dt) { if (announceT > 0) announceT -= dt; }

  /**
   * FORK (systems/event-engine.js) : un ennemi de `def` en (x, y), avec la même échelle que
   * les vagues (vie, dégâts, XP, nombre de joueurs). opts : { scale } = taille du sprite.
   */
  function spawnAt(def, x, y, opts = {}) {
    const t = G.Game.st.time, n = G.Game.everyone().length;
    const e = new G.Enemy(def, x, y, scaled(G.Enemies.scale(t), G.Coop.scaleHp(n) * hpK(t)));
    e.dmg *= DMG_K; e.xp = Math.round(e.xp * XP_K);
    if (opts.scale && opts.scale !== 1) e.resize(opts.scale);
    if (opts.tag) e.evTag = opts.tag;
    // FORK (systems/landmarks.js : nids) : plus d'XP, et shiny avant d'être annoncé aux invités.
    if (opts.xpK) e.xp = Math.round(e.xp * opts.xpK);
    if (opts.shiny && G.Sprites.hasShiny(def.dex)) e.makeShiny();
    return G.EnemyMgr.add(e);
  }

  /** FORK : dégâts et XP d'un ennemi ordinaire maintenant (zones et cristaux des événements). */
  function ref(t = G.Game.st.time) {
    const T = G.Enemies.TIERS;
    let tr = T[0];
    for (const x of T) if (t >= x.from) tr = x;
    const sc = G.Enemies.scale(t);
    return { dmg: tr.dmg * sc.dmg * DMG_K * G.Diff.dmgMul, xp: tr.xp * XP_K * G.Diff.xpMul, tier: tr };
  }

  return { reset, update, ahead, burst, tickBanner, banner, say, rate, SHINY_RATE, CAP, spawnAt, ref,
           debugForceShiny(n = 1) { forceShiny = n; },
           // FORK (menu debug, F3) : un jefe de la franja i (o la siguiente) y un élite ya.
           debugBoss(i = bossIdx) {
             const t = G.Game.st.time, B = G.Enemies.BOSSES;
             const b = B[Math.min(B.length - 1, Math.max(0, i))];
             return b && spawnBoss(anchor(), t, b);
           },
           debugElite() {
             const e = spawnOne(anchor(), G.Game.st.time);
             if (e && !e.elite) { e.elite = true; e.maxHp = e.hp = Math.round(e.maxHp * 1.6); e.dmg *= 1.25; e.xp = Math.round(e.xp * 1.6); }
             return e;
           } };
})();
