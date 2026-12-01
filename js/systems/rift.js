/* ============ rift.js — grietas y arena del legendario ============
 *
 * De vez en cuando (pocas veces por partida) se abre una GRIETA cerca de un
 * jugador. Dura GRIETA_TTL segundos; si entras, te lleva (con todo el grupo)
 * a una arena cerrada en el Mundo Distorsión, contra un Pokémon LEGENDARIO.
 *
 *   ganas    el legendario suelta tickets (el ×10, la mitad de las veces) y monedas, y cada uno se lleva un
 *            VÍNCULO (fusiona movimientos, ver Player.fuse); a los pocos
 *            segundos volvéis al mapa donde estabais y se elige la fusión
 *   pierdes  (caéis todos o se acaba el tiempo) volvéis sin premio, con algo
 *            de vida; la partida sigue
 *
 * Mientras dura la arena, los enemigos del mapa se guardan (EnemyMgr.stash) y
 * no aparecen nuevos; al volver todo sigue como estaba.
 *
 * Cooperativo: lo decide el anfitrión. Mensajes (ver coop.js):
 *   'rift' x y ttl · 'riftx' · 'arena' cfg · 'aw' (ganada) · 'al' (perdida)
 *   y del invitado al anfitrión 're' (he entrado en la grieta).
 */
G.Rift = (() => {
  // FORK (01/12/2026) : une faille toutes les G.ARENA_CFG.riftEvery secondes (tiré entre les
  // deux bornes : 2 à 3 min), comptées depuis la fin de la précédente (fermée ou finie). Avant :
  // un tirage toutes les 30 s (20 %, 40 %... jusqu'à 2,5 min sans faille).
  // Desde 2 min antes de la Sentencia de Arceus (minuto 30) ya no se abren.
  const TTL = 45;
  const nextIn = () => { const E = (G.ARENA_CFG && G.ARENA_CFG.riftEvery) || [120, 180]; return G.U.rand(E[0], E[1]); };
  const ARENA_R = 11, ARENA_TIME = 120, FROM = 75;
  // FORK : grande arène décorée (data/biomes.js : G.ARENA_CFG), interrupteur features.bigArenas.
  const big = () => !!(G.FORK.features.bigArenas && G.ARENA_CFG);
  const arenaR = type => (big() ? Math.round(((G.ARENA_CFG.types[type] || {}).r || G.ARENA_CFG.r) * (G.ARENA_CFG.rMul || 1)) : ARENA_R);
  /** Cases entre le centre et les points d'arrivée (joueurs au sud, légendaire au nord). */
  const spawnY = r => (big() ? Math.round(r * G.ARENA_CFG.spawnK) : 3);
  /** FORK : là où arrivent les joueurs ; avec une porte au sud (spec.door), contre elle. */
  const arriveY = (r, S) => (S && S.door ? r - S.door : spawnY(r));
  let rift = null;          // { x, y, ttl, t }
  let arena = null;         // { tx, ty, r, dex, shiny, x, y, back, biome, t, phase, endT, bossId }
  let zone = null;          // dónde estaba la última arena { x, y, r } (ver leftBehind)
  let checkT = 150, asked = false, downT = 0;
  const authority = () => !G.Coop.active || G.Coop.isHost;
  const TS = () => G.Tiles.T * G.Sprites.PX;

  function reset() { rift = null; arena = null; zone = null; checkT = nextIn(); asked = false; downT = 0; done = {}; }
  /*
   * FORK : la Sentence d'Arceus (judgment.js) ferme la faille et l'arène en cours, SANS oublier
   * les arènes programmées déjà passées (`done`). Avant, elle appelait reset() : à la minute 30,
   * Éthernatos (minute 20) redevenait « à faire » et repartait aussitôt, loin d'Arceus.
   */
  function abort() { rift = null; arena = null; zone = null; asked = false; downT = 0; }

  // ---------------- FORK : arènes programmées (data/biomes.js : G.ARENA_EVENTS) ----------------
  let done = {};                // id -> déjà lancée dans cette partie
  const specials = () => (G.FORK.features.arenaEvents && G.ARENA_EVENTS) || [];
  // (FORK : une arène sur mesure, le donjon secret, porte son spec dans cfg.spec.)
  const specOf = cfg => (cfg && cfg.spec ? cfg.spec : cfg && cfg.sp ? specials().find(s => s.id === cfg.sp) || null : null);
  /** FORK : une arène « à côté » de la partie (donjon secret, labyrinthe), pas une vraie faille. */
  const sideCfg = cfg => !!(cfg && (cfg.maze || (specOf(cfg) || {}).mini));
  /** Celle qui doit commencer maintenant (time passé `at`, pas encore lancée). */
  const dueSpecial = time => specials().find(s => !done[s.id] && time >= s.at) || null;
  /** Une arène programmée arrive bientôt : pas de faille ordinaire (on n'y serait pas à l'heure). */
  const calmBefore = time => specials().some(s => !done[s.id] && time >= s.at - (s.calm || 0));

  function startSpecial(s) {
    done[s.id] = true;
    if (rift) { rift = null; if (G.Coop.isHost) G.Coop.broadcast(['riftx']); }
    const cfg = {
      tx: 5000 + Math.floor(Math.random() * 3000), ty: 5000 + Math.floor(Math.random() * 3000), r: arenaR(s.type),
      dex: s.dex, shiny: false, type: s.type, sp: s.id
    };
    if (G.Coop.isHost) G.Coop.broadcast(['arena', cfg]);
    begin(cfg);
    spawnLegend();
  }

  /**
   * FORK (systems/landmarks.js : donjons secrets) : arène sur mesure, tout de suite.
   * spec : { id, dex, type, mini, hp, dmg, time, flash, say, boss, loot, noBond }. → true si lancée.
   */
  function startCustom(spec) {
    if (arena || G.Judgment.active || (!spec.maze && !G.DEX_BY[spec.dex])) return false;
    // (FORK, 01/12/2026 : une faille ouverte sur la carte n'est plus effacée : elle attend la sortie.)
    // (Labyrinthe : spec.maze = { cw, ch, loops, seed } ; son rayon englobe tout le plan.)
    const mz = spec.maze, r = mz ? Math.ceil(Math.hypot(mz.cw * 3 + 1, mz.ch * 3 + 1) / 2) + 2 : arenaR(spec.type);
    const cfg = {
      tx: 5000 + Math.floor(Math.random() * 3000), ty: 5000 + Math.floor(Math.random() * 3000), r,
      dex: spec.dex || 0, shiny: false, type: spec.type, spec, maze: mz || null
    };
    if (G.Coop.isHost) G.Coop.broadcast(['arena', cfg]);
    begin(cfg);
    if (mz) mazeFoes(spec); else spawnLegend();
    return true;
  }

  /** FORK : labyrinthe : des Pokémon de grotte dans les couloirs, loin du départ. */
  function mazeFoes(spec) {
    const M = G.World.arena.maze, bag = G.Enemies.bagAt(G.Game.st.time);
    const pool = bag.filter(d => ((G.DEX_BY[d.dex] || {}).types || []).some(t => ['rock', 'ground', 'dark', 'poison', 'ghost', 'bug'].includes(t)));
    const list = pool.length ? pool : bag;
    for (let k = 0; k < (spec.foes || 0) && list.length; k++) {
      const i = Math.floor(Math.random() * M.cw), j = Math.floor(Math.random() * M.ch);
      if (i + (M.ch - 1 - j) < 3) continue;                       // pas collé au départ
      const [x, y] = M.at(i, j);
      G.Spawner.spawnAt(G.U.pick(list), x, y);
    }
  }

  /**
   * ¿Sigue este jugador en la arena aunque aquí ya se haya vuelto al mapa?
   * En grupo, el anfitrión vuelve unas décimas antes que los invitados (el aviso
   * tarda en llegar) y en ese rato los ve aún allí: el jefe que esperaba salía a su
   * lado, a miles de metros, y ya no se le encontraba (ni salían más grietas).
   */
  function leftBehind(p) {
    return !arena && !!zone && G.U.dist2(p.x, p.y, zone.x, zone.y) < zone.r * zone.r;
  }

  // ---------------- grieta en el mapa ----------------

  function update(dt, pl, time) {
    // FORK : arène programmée (Éthernatos...) : elle passe avant tout, sauf une arène en cours.
    // (Jamais pendant la Sentence d'Arceus.)
    const sp = !arena && authority() && !G.Judgment.active && dueSpecial(time);
    if (sp) startSpecial(sp);
    // FORK (01/12/2026) : un donjon ou un labyrinthe ne retarde plus les failles : la faille déjà
    // ouverte dehors attend (son temps ne coule pas), et le compte à rebours continue ; s'il
    // tombe pendant qu'on y est, la tentative se fait dès la sortie.
    const side = sideCfg(arena);
    if (rift) {
      rift.t += dt;
      if (!side) rift.ttl -= dt;
      if (rift.ttl <= 0) { rift = null; return; }
      if (!arena && !pl.dead && G.U.dist2(pl.x, pl.y, rift.x, rift.y - 10) < 30 * 30) enter();
    } else if ((!arena || side) && authority() && time < G.Judgment.AT - 120 && !calmBefore(time)) {
      checkT = Math.max(arena ? 0 : -1, checkT - dt);
      if (checkT <= 0 && !arena && time > FROM) {
        // Con un jefe vivo (o sin sitio libre para abrirla), se reintenta a los 5 s.
        if (G.EnemyMgr.bossAlive()) { checkT = 5; return; }
        open();
        checkT = rift ? nextIn() : 5;
      }
    }
    if (arena) arenaTick(dt, pl);
  }

  function open() {
    // FORK (01/12/2026) : près du groupe seulement. En coop, un coéquipier à une position fausse
    // ou pas à jour (loin de l'hôte) ne compte plus : une faille était apparue à 10 000 m.
    const me = G.Game.player, R = (G.ARENA_CFG && G.ARENA_CFG.riftNear) || 1600;
    const ok = p => p && !p.dead && Number.isFinite(p.x) && Number.isFinite(p.y) && (!me || G.U.dist2(p.x, p.y, me.x, me.y) < R * R);
    const alive = G.Game.everyone().filter(ok);
    const cands = alive.length ? alive : [me];
    for (let i = 0; i < 40; i++) {
      const near = G.U.pick(cands), a = Math.random() * 6.2832, d = G.U.rand(380, 560);
      const x = near.x + Math.cos(a) * d, y = near.y + Math.sin(a) * d * 0.85;
      if (!G.World.isFree(x, y, 22)) continue;
      show(x, y, TTL);
      if (G.Coop.isHost) G.Coop.broadcast(['rift', Math.round(x), Math.round(y), TTL]);
      return;
    }
  }

  /** Aparece la grieta (también la que manda el anfitrión). */
  function show(x, y, ttl) {
    rift = { x, y, ttl, t: 0 };
    asked = false;
    // (El aviso grande lo dibuja hud.js mientras rift.t < 4,5 s.)
    G.Audio.sfx('rift');
    G.FX.ring(x, y, 6, 80, '#b48aff', 0.7, 5);
  }

  function enter() {
    if (asked) return;
    asked = true;
    if (authority()) start();
    else G.Coop.toHost(['re']);
  }

  // ---------------- arena ----------------

  /** Quien manda: elige legendario y lugar, y avisa a todos. */
  let nextType = null;          // pruebas/vídeos: tipo de la próxima arena

  function start(forceType) {
    if (arena) return;
    forceType = forceType || nextType; nextType = null;
    let pool = G.DEX.filter(p => p.leg && G.SPRITE_META[p.dex]);
    if (forceType && pool.some(p => p.types.includes(forceType))) pool = pool.filter(p => p.types.includes(forceType));
    // Los legendarios que aún no has vencido salen 4 veces más (menos repetidos).
    const beaten = (G.DB.save && G.DB.save.legends) || {};
    const ws = pool.map(p => (beaten[p.dex] ? 1 : 4));
    let r = Math.random() * ws.reduce((a, b) => a + b, 0), mi = 0;
    while (mi < pool.length - 1 && (r -= ws[mi]) > 0) mi++;
    const mon = pool[mi];
    // La arena es la de uno de sus tipos, al azar.
    const type = forceType || G.U.pick(mon.types);
    const cfg = {
      tx: 5000 + Math.floor(Math.random() * 3000), ty: 5000 + Math.floor(Math.random() * 3000), r: arenaR(type),
      dex: mon.dex, shiny: G.Sprites.hasShiny(mon.dex) && Math.random() < 1 / 512, type
    };
    if (G.Coop.isHost) G.Coop.broadcast(['arena', cfg]);
    begin(cfg);
    spawnLegend();
  }

  /** En cada ordenador: viaje a la arena. */
  function begin(cfg) {
    const pl = G.Game.player;
    const ts = TS();
    const S = specOf(cfg);                                 // FORK : arène programmée
    if (S) done[S.id] = true;                              // (invité : il le sait aussi)
    arena = Object.assign({}, cfg, {
      x: cfg.tx * ts + ts / 2, y: cfg.ty * ts + ts / 2,
      back: { x: pl.x, y: pl.y }, biome: G.World.biome, t: 0, phase: 'fight', endT: 0, bossId: 0,
      time: (S && S.time) || ARENA_TIME
    });
    zone = { x: arena.x, y: arena.y, r: (cfg.r + 10) * ts };
    if (!sideCfg(cfg)) rift = null;              // (FORK : sauf pour un donjon ou un labyrinthe)
    asked = false; downT = 0;
    if (authority()) G.EnemyMgr.stash(); else G.EnemyMgr.clearRemote();
    G.Projectiles.clear();
    G.Combat.clearFields();
    G.Hazards.clear();
    G.World.setArena({ tx: cfg.tx, ty: cfg.ty, r: cfg.r, type: cfg.type, decor: !cfg.maze && big() && cfg.r !== ARENA_R,
                       spawnY: arriveY(cfg.r, S), bossY: spawnY(cfg.r), door: (S && S.door) || 0,
                       maze: cfg.maze ? Object.assign({}, cfg.maze) : null });
    G.World.setBiome(G.Tiles.arenaBiome(cfg.type), true);
    // Cada arena trae su clima (el volcán, sol; el glaciar, nieve...).
    const th = G.Tiles.ARENA_THEMES[cfg.type];
    if (th && th.weather) G.Weather.force(th.weather, arena.time + 15);
    const ps = G.Game.everyone();
    // FORK : sorties (on ressort par où on est entré) et coffre du labyrinthe.
    //   labyrinthe : échelle au départ (et une au coffre) ; donjon : porte derrière l'arrivée.
    arena.exits = []; arena.away = {};
    const M = G.World.arena && G.World.arena.maze;
    if (M) {
      // (Une case de couloir fait 2×2 tuiles autour de son centre : tout tient à ±20 px.)
      const [sx, sy] = M.at(...M.start), [ex, ey] = M.at(...M.end);
      arena.exits.push([sx - 16, sy - 12], [ex + 16, ey - 12]);
      arena.chest = [ex - 12, ey + 10];
      ps.forEach((p, i) => { p.x = sx + 12 + (i - (ps.length - 1) / 2) * 6; p.y = sy + 10; });
    } else {
      // Todos al sur de la arena, en fila; el legendario aparece al norte.
      // FORK : avec une porte (spec.door), on arrive devant elle et on ressort par elle, au fond du passage du mur sud.
      ps.forEach((p, i) => { p.x = arena.x + (i - (ps.length - 1) / 2) * 34; p.y = arena.y + ts * arriveY(cfg.r, S); });
      if (S && S.exit) arena.exits.push([arena.x, arena.y + ts * (S.door ? cfg.r + 0.6 : spawnY(cfg.r) + 2.6)]);
    }
    G.Camera.x = pl.x; G.Camera.y = pl.y;
    G.Game.flash((S && S.flash) || '#c9a6ff', 0.9);
    G.Audio.sfx('rift');
    if (S) { G.Spawner.say(S.say, 3.6, true); G.Camera.kick(1.2); }
    else G.Spawner.say('Has entrado en la grieta…', 2.4, true);
  }

  /**
   * Stats d'un légendaire de faille (aussi les gardiens de région : systems/landmarks.js).
   * FORK : vie et dégâts selon une courbe des minutes de jeu (data/difficulty.js : riftBoss.curve) ;
   * sans courbe, ceux d'origine (3200 + 9/s, 36 + t/20, 18 + t/40). k = { hp, dmg } en plus.
   */
  function legendDef(mon, k = {}) {
    const t = G.Game.st.time, n = G.Game.everyone().length;
    const CV = G.DIFFICULTY.riftBoss && G.DIFFICULTY.riftBoss.curve, m = t / 60;
    const cv = (key, a, b) => (CV && CV[key] ? CV[key][0] + CV[key][1] * Math.pow(m, CV[key][2]) : a + t * b);
    return {
      dex: mon.dex, name: mon.name,
      hp: Math.round(cv('hp', 3200, 9) * G.Coop.scaleHp(n) * (n > 1 ? 1.4 : 1) * (k.hp || 1)),
      spd: Math.round(G.U.clamp(48 + (mon.spd - 78) * 0.6, 48, 105)),
      dmg: Math.round(cv('dmg', 36, 1 / 20) * (k.dmg || 1)), xp: Math.round(500 + t * 1.2),
      behavior: mon.types.some(x => ['psychic', 'electric', 'ghost', 'fairy', 'fire', 'water', 'ice', 'dragon'].includes(x)) ? 'ranged' : 'charger',
      shotDmg: Math.round(cv('shot', 18, 1 / 40) * (k.dmg || 1)), shotCd: 0.9, range: 300
    };
  }

  function spawnLegend() {
    const mon = G.DEX_BY[arena.dex];
    const ts = TS();
    const S = specOf(arena);                               // FORK : arène programmée / sur mesure
    const def = legendDef(mon, { hp: S && S.hp, dmg: S && S.dmg });
    const e = new G.Enemy(def, arena.x, arena.y - ts * (spawnY(arena.r) + 0.5), { hp: 1, spd: 1, dmg: 1 }, true);
    // FORK : un mini-boss (donjon secret : S.mini) n'est pas un légendaire (pas de phases).
    e.legend = !(S && S.mini);
    // Choca con las paredes y columnas como tú: si volara por encima de las
    // rocas, tus disparos no podrían alcanzarle (bug de Celebi).
    e.flying = false;
    if (arena.shiny) e.makeShiny();
    // FORK : boss d'arène programmée : géant (Dynamax), méga-attaques, aura et nom à lui.
    if (S) {
      if (S.scale) e.resize(e.scale * S.scale);
      if (S.mega) { e.mega = true; e.megaIds = S.mega.slice(); }
      if (S.aura) e.aura = S.aura;
      if (S.name) e.name = S.name;
    }
    G.EnemyMgr.add(e);
    arena.bossId = e.id;
    if (S && S.boss) G.Spawner.say(S.boss.replace('{x}', e.name), 3.2);
    else G.Spawner.say('¡' + e.name + (e.shiny ? ' shiny' : '') + ' te esperaba en la grieta!', 3.2);
    G.Camera.kick(1.1);
    G.Audio.sfx('boss');
  }

  /** Nadie sale del círculo de la arena (por si algo empuja demasiado). */
  function keepInside() {
    const ts = TS(), max = (arena.r - 1.4) * ts;
    for (const e of G.EnemyMgr.all()) {
      if (e.remote) continue;
      const dx = e.x - arena.x, dy = e.y - arena.y, d = Math.hypot(dx, dy);
      if (d > max) { e.x = arena.x + dx / d * max; e.y = arena.y + dy / d * max; }
    }
  }

  function arenaTick(dt, pl) {
    arena.t += dt;
    if (arena.phase === 'fight') {
      if (!authority()) return;
      if (!arena.maze) keepInside();
      // FORK : sortie (par où on est entré) et coffre du labyrinthe : un joueur dessus suffit.
      const ps = G.Game.everyone().filter(p => p && !p.dead);
      const onIt = (x, y, r) => ps.some(p => G.U.dist2(p.x, p.y, x, y) < r * r);
      if (arena.t > 1.5 && arena.exits && arena.exits.some(([x, y]) => onIt(x, y, 24))) { G.Coop.isHost && G.Coop.broadcast(['ax']); left(); return; }
      if (arena.chest && !arena.chestDone && onIt(arena.chest[0], arena.chest[1], 40)) { G.Coop.isHost && G.Coop.broadcast(['mc']); chestOpen(); }
      const boss = G.EnemyMgr.get(arena.bossId);
      if (!arena.maze && (!boss || boss.dead)) { G.Coop.isHost && G.Coop.broadcast(['aw']); won(); return; }
      const allDown = G.Game.everyone().every(p => p.dead);
      downT = allDown ? downT + dt : 0;
      if (downT > 1.4 || arena.t > arena.time) { G.Coop.isHost && G.Coop.broadcast(['al']); lost(); }
      return;
    }
    arena.endT -= dt;
    if (arena.endT <= 0) finish();
  }

  function won() {
    if (!arena || arena.phase !== 'fight') return;
    arena.phase = 'won'; arena.endT = 5;
    G.Progress.event('rift', { type: arena.type });
    // FORK : arène programmée : butin en plus (le reste tombe du légendaire, comme d'habitude).
    const S = specOf(arena);
    if (S && S.loot && authority()) dropLoot(S.loot, arena.x, arena.y);
    G.Pickups.pullAll();
    G.Spawner.say('¡Has vencido a ' + G.DEX_BY[arena.dex].name + '! Recoge el premio…', 3.4, true);
    G.Audio.sfx('legend');
    const pl = G.Game.player;
    if (pl && !(S && S.noBond)) {                          // (FORK : pas de vínculo après un donjon)
      pl.bonds++;
      G.FX.dmgText(pl.x, pl.y - pl.bodyH - 10, '¡Vínculo!', '#ff8ad8', true);
      G.FX.ring(pl.x, pl.y, 8, 90, '#ff8ad8', 0.7, 5);
    }
  }

  function lost() {
    if (!arena || arena.phase !== 'fight') return;
    arena.phase = 'lost'; arena.endT = 1.2;
    G.Spawner.say('La grieta os ha expulsado…', 2.6, true);
    G.Audio.sfx('back');
  }

  /** FORK : on ressort par où on est entré (échelle du labyrinthe, porte du donjon), sans perdre. */
  function left() {
    if (!arena || arena.phase !== 'fight') return;
    arena.phase = 'left'; arena.endT = 0.5;
    G.Spawner.say(arena.maze ? 'Subes por la escalera…' : 'Sales por donde entraste…', 2.2, true);
    G.Audio.sfx('back');
  }

  /** FORK : le coffre au bout du labyrinthe (le butin tombe chez l'hôte). */
  function chestOpen() {
    if (!arena || arena.chestDone) return;
    arena.chestDone = true;
    const S = specOf(arena), [x, y] = arena.chest;
    if (S && S.loot && authority()) dropLoot(S.loot, x, y);
    G.FX.burst(x, y - 12, '#f2c443', 30, 200);
    G.FX.ring(x, y - 8, 6, 70, '#f2c443', 0.6, 5);
    G.Spawner.say('¡Tesoro encontrado! Sube por la escalera para volver', 3, true);
    G.Audio.sfx('legend');
  }

  /** Butin (data : coins, items, spheres, t10, tL ; décimale = chance d'un de plus) autour de (x, y). */
  function dropLoot(L, cx, cy) {
    const n = v => Math.floor(v || 0) + (Math.random() < (v || 0) % 1 ? 1 : 0);
    const at = () => [cx + G.U.rand(-34, 34), cy + G.U.rand(-22, 22)];
    for (let i = n(L.t10); i > 0; i--) G.Pickups.drop('ticket10', ...at(), 1);
    for (let i = n(L.tL); i > 0; i--) G.Pickups.drop('ticketL', ...at(), 1);
    for (let i = n(L.items); i > 0; i--) G.Pickups.drop('item', ...at(), G.Items.roll());
    for (let i = n(L.spheres); i > 0; i--) G.Pickups.drop('sphere', ...at(), G.Orbs.roll());
    for (let i = n(L.coins); i > 0; i--) G.Pickups.drop('coin', ...at(), 4);
  }

  /** En cada ordenador: vuelta al mapa. */
  function finish() {
    const pl = G.Game.player;
    const a = arena;
    arena = null;
    G.World.setBiome(a.biome, true);
    G.Weather.clear();
    // Invitado: no se borra nada. El anfitrión avisa de los de la arena que se
    // van y de los del mapa que vuelven; si el invitado terminaba su cuenta
    // atrás un poco más tarde (pasa casi siempre), borraba los que acababan de
    // volver y no se veían hasta que caían (sólo sus ataques).
    if (authority()) G.EnemyMgr.restore();
    G.Projectiles.clear();
    G.Combat.clearFields();
    G.Hazards.clear();
    for (const p of G.Game.everyone()) { p.x = a.back.x; p.y = a.back.y; }
    pl.x = a.back.x; pl.y = a.back.y;
    if (pl.dead) pl.revive(0.3);
    G.Camera.x = pl.x; G.Camera.y = pl.y;
    G.Game.flash('#c9a6ff', 0.8);
    if (pl.bonds > 0) G.Game.offerBond();
  }

  // ---------------- dibujo ----------------

  /** La grieta, para ordenarla por Y con el resto de la escena. */
  /** FORK : sorties (échelle, porte) et coffre du labyrinthe, pour la scène (par Y). */
  function arenaDrawables() {
    const out = [];
    if (!arena || arena.phase !== 'fight') return out;
    const t = performance.now() / 1000;
    for (const [x, y] of arena.exits || []) {
      out.push({ y: y + (arena.maze ? 0 : -4000), draw(ctx) {
        // Sprites pixel (tiles.js) : l'échelle qui remonte (labyrinthe), le jour au bout du passage (donjon).
        const p = { type: arena.maze ? 'ladder' : 'daylight', x, y: arena.maze ? y : y + 8, bi: 0, kind: 0, r: arena.maze ? 10 : 0,
                    hp: Infinity, maxHp: Infinity, flat: !arena.maze, flash: 0, wiggle: 0 };
        try { G.World.drawProp(ctx, p, t); } catch (e) { /* sprite absent */ }
        ctx.save();
        ctx.font = '700 10px Pixelify, monospace'; ctx.textAlign = 'center'; ctx.globalAlpha = 1;
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText('Salida', x, y - (arena.maze ? 92 : 24));
        ctx.fillStyle = '#ffe9a8'; ctx.fillText('Salida', x, y - (arena.maze ? 92 : 24));
        ctx.restore();
      } });
    }
    if (arena.chest && !arena.chestDone) {
      const [x, y] = arena.chest;
      out.push({ y, draw(ctx) {
        try { G.World.drawProp(ctx, { type: 'bigchest', x, y, bi: 0, kind: 0, r: 14, hp: Infinity, maxHp: Infinity, flat: false, flash: 0, wiggle: 0, open: 0 }, t); }
        catch (e) { ctx.fillStyle = '#c08a10'; ctx.fillRect(x - 14, y - 22, 28, 22); }
        if (Math.random() < 0.08) G.FX.twinkle(x + G.U.rand(-16, 16), y - G.U.rand(10, 30));
      } });
    }
    return out;
  }

  function drawable() {
    if (!rift) return null;
    return {
      y: rift.y,
      draw(ctx) {
        const P = G.Sprites.PX;
        const img = G.Tiles.propSprite(0, 'rift', Math.floor(rift.t * 8) % 4);
        const w = img.width * P, h = img.height * P;
        const fadeIn = Math.min(1, rift.t * 2), fadeOut = Math.min(1, rift.ttl / 1.5);
        ctx.save();
        ctx.globalAlpha = 0.25 * fadeIn * fadeOut;
        ctx.fillStyle = '#7b3cff';
        ctx.beginPath(); ctx.ellipse(rift.x, rift.y, 34, 12, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = fadeIn * fadeOut;
        ctx.drawImage(img, Math.round(rift.x - w / 2), Math.round(rift.y - h + 4), w, h);
        ctx.restore();
        if (Math.random() < 0.3) G.FX.px(rift.x + G.U.rand(-14, 14), rift.y - G.U.rand(10, 80), '#d9c2ff', { vy: -40, life: 0.6 });
      }
    };
  }

  // ---------------- red ----------------

  function onEvent(ev) {
    switch (ev[0]) {
      case 'rift': show(ev[1], ev[2], ev[3]); break;
      case 'riftx': rift = null; break;
      case 'arena': begin(ev[1]); break;
      case 'aw': won(); break;
      case 'al': lost(); break;
      case 'ax': left(); break;                            // FORK : sortie (labyrinthe, donjon)
      case 'mc': if (arena) chestOpen(); break;            // FORK : coffre du labyrinthe
    }
  }

  return {
    reset, abort, update, drawable, onEvent, leftBehind, enterRequest() { if (!arena) start(); },
    get rift() { return rift; }, get arena() { return arena; },
    get inArena() { return !!arena; },
    get timeLeft() { return arena ? Math.max(0, arena.time - arena.t) : 0; },
    /** FORK, pour tester : l'arène programmée `id` tout de suite (ex. G.Rift.debugSpecial('eternatus')). */
    debugSpecial(id) { const s = specials().find(x => x.id === id); if (s && !arena) startSpecial(s); },
    startCustom, legendDef, arenaDrawables,    // FORK : donjons, labyrinthes et gardiens (systems/landmarks.js)
    debugOpen() { open(); },
    /** Para pruebas: arena de un tipo ya. */
    debugArena(type) { start(type); },
    /** Para vídeos: la próxima grieta en la que entres será de este tipo. */
    debugNextType(type) { nextType = type; }
  };
})();
