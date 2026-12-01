/* ============ landmarks.js — repères et vie de la carte (FORK) ============
 * Valeurs : js/data/landmarks.js (G.MAP_PLUS). Interrupteurs : G.FORK.features.mapPlus.
 *
 * Repères posés région par région (cellules de world.js), à la demande autour du groupe et
 * toujours aux mêmes endroits pour une même seed :
 *   dungeon   entrée de donjon secret → arène sur mesure contre un mini-boss (rift.js : startCustom)
 *   ruins     ruines Zarbi : statues à toucher dans l'ordre de la tablette
 *   nest      nid Pokémon : vagues d'un seul type, puis butin
 *   merchant  Kecleon posé là : ouvre sa boutique (event-engine.js : startAt)
 *   tunnel    descente vers un labyrinthe souterrain, coffre au bout (rift.js : startCustom + maze)
 * Et pour la carte entière : gardiens de région (rester longtemps dans une région), pièges de
 * biome (zones qui tombent autour de toi), brouillard de la minimap (cases déjà vues).
 * La météo locale est dans weather.js ; le butin des décors cassés, dans world.js (lootOf).
 *
 * Coop : l'hôte décide (nids, ruines, marchand, donjon, gardien, pièges) et prévient avec
 *   ['lm', id, clé, valeur]      état d'un repère (used, done, prog, on)
 * Un invité qui entre dans un donjon ou un tunnel le demande avec ['lme', id]. Le brouillard
 * est local (chacun a sa carte).
 */
G.Landmarks = (() => {
  const C = () => G.MAP_PLUS;
  const feat = () => G.FORK.features.mapPlus || {};
  const on = k => !!feat()[k] && !!G.MAP_PLUS && G.World.spatial();
  const auth = () => !G.Coop.active || G.Coop.isHost;
  const H = (x, y, s) => G.U.hash(x, y, s);
  const TS = () => G.World.TS;
  const TAU = 6.2832;
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  let cells = new Map();          // "gx,gy" -> [repères de la région]
  let byId = new Map();           // id -> repère
  let st = {};                    // id -> { used, done, prog, on } (état partagé en coop)
  let ensureT = 0, fogT = 0, trapT = 8;
  let nest = null;                // nid en cours (hôte) : { id, t, acc, type }
  let guard = { key: null, t: 0, done: {} };
  let touch = {};                 // ruines : dernier statue touchée par chaque joueur
  let trapSaid = {};
  const seen = new Set();         // brouillard : cases "bx,by" déjà vues
  const anims = new Map();        // id -> Animator (Kecleon des marchands)
  const pend = [];                // régions en cours de préparation (générateurs de gen)

  function reset() {
    cells.clear(); byId.clear(); st = {}; pend.length = 0;
    ensureT = 0; fogT = 0; trapT = 8; nest = null;
    guard = { key: null, t: 0, done: {} }; touch = {}; trapSaid = {};
    seen.clear(); anims.clear();
  }

  const S = id => st[id] || (st[id] = {});
  /** Change l'état d'un repère (l'hôte le dit aux invités). */
  function set(id, k, v) {
    S(id)[k] = v;
    if (G.Coop.isHost) G.Coop.broadcast(['lm', id, k, v]);
  }

  // ---------------- génération ----------------

  /** Case libre (pas d'eau, pas de mur ni de décor) la plus proche de (x, y). → [x, y] | null */
  function spot(x, y, r = 26) {
    const ts = TS(), tx0 = Math.floor(x / ts), ty0 = Math.floor(y / ts);
    for (let d = 0; d <= 10; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== d) continue;
      const px = (tx0 + i + 0.5) * ts, py = (ty0 + j + 0.5) * ts;
      if (G.World.isFree(px, py, r)) return [px, py];
    }
    return null;
  }
  const bidOf = bi => { const B = G.Tiles.BIOMES[bi]; return B && B.def ? B.def.id : ''; };
  /** Types du biome, du plus fréquent au moins fréquent (data/biomes.js : types). */
  function typesOf(bi) {
    const B = G.Tiles.BIOMES[bi], t = (B && B.def && B.def.types) || { normal: 1 };
    return Object.keys(t).sort((a, b) => t[b] - t[a]);
  }
  /** Près du départ (la région sûre autour de (0, 0)) ? */
  const nearStart = (x, y) => Math.hypot(x, y) < G.BIOME_CFG.START_SAFE * TS() * 1.6;

  function dungeonPick(bi, gx, gy, s) {
    const types = typesOf(bi);
    for (const type of types) {
      const pool = G.DEX.filter(p => !p.leg && p.bst >= C().dungeon.minBst && p.types.includes(type) && G.SPRITE_META[p.dex]);
      if (pool.length) return { dex: pool[Math.floor(H(gx, gy, s + 205) * pool.length) % pool.length].dex, type };
    }
    return null;
  }

  // (Un pas par repère posé : ensure() s'arrête entre deux quand son temps est écoulé.)
  function* gen(gx, gy) {
    const k = gx + ',' + gy;
    if (cells.has(k)) return;
    const list = [];
    cells.set(k, list);
    const s = G.World.seed, bi = G.World.cellBiome(gx, gy), bid = bidOf(bi), M = C();
    const [cx, cy] = G.World.cellCenter(gx, gy);
    const cellPx = G.BIOME_CFG.CELL * TS();
    const add = (kind, salt, extra = {}, r = 28) => {
      const a = H(gx, gy, s + salt) * TAU, d = (0.12 + 0.3 * H(gx, gy, s + salt + 1)) * cellPx;
      const x0 = cx + Math.cos(a) * d, y0 = cy + Math.sin(a) * d;
      if (nearStart(x0, y0)) return null;
      const p = spot(x0, y0, r);
      if (!p) return null;
      const lm = Object.assign({ id: kind + ':' + k, kind, x: p[0], y: p[1], gx, gy, bi, bid }, extra);
      list.push(lm); byId.set(lm.id, lm);
      return lm;
    };
    if (on('dungeons') && H(gx, gy, s + 101) < M.dungeon.chance) {
      const pk = dungeonPick(bi, gx, gy, s);
      if (pk) add('dungeon', 102, pk);
      yield;
    }
    if (on('ruins') && H(gx, gy, s + 111) < M.ruins.chance + ((M.ruins.biomes || {})[bid] || 0)) {
      // Lettres toutes différentes (alphabet mélangé), et l'ordre à suivre (indices mélangés).
      const n = M.ruins.statues, alpha = LETTERS.split(''), order = [...Array(n).keys()];
      for (let i = 25; i > 0; i--) { const j = Math.floor(H(gx * 13 + i, gy, s + 113) * (i + 1)); [alpha[i], alpha[j]] = [alpha[j], alpha[i]]; }
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(H(gx, gy * 17 + i, s + 117) * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const letters = alpha.slice(0, n);
      const lm = add('ruins', 112, { letters, order }, 40);
      if (lm) lm.statues = letters.map((_, i) => {
        const a = i / n * TAU + H(gx, gy, s + 119) * TAU;
        return [lm.x + Math.cos(a) * M.ruins.radius, lm.y + Math.sin(a) * M.ruins.radius * 0.7];
      });
      yield;
    }
    if (on('nests') && H(gx, gy, s + 121) < M.nest.chance) {
      const types = typesOf(bi);
      add('nest', 122, { type: types[Math.floor(H(gx, gy, s + 123) * Math.min(3, types.length))] || 'normal' }, 34);
      yield;
    }
    if (on('merchants') && H(gx, gy, s + 131) < M.merchant.chance) { add('merchant', 132, {}, 40); yield; }
    // Tunnel : descend dans un labyrinthe souterrain (sa seed vient de la région : même plan pour tous).
    if (on('tunnels') && H(gx, gy, s + 141) < M.tunnel.chance) add('tunnel', 142, { mseed: Math.floor(H(gx, gy, s + 143) * 1e9) + 1 }, 30);
  }

  /** Prépare les repères autour du joueur. */
  //   (Fluidité : chaque région cherche des places libres, donc lit du terrain loin du joueur :
  //   en passer une colonne entière d'un coup coûtait 10 à 20 ms. Avec `ms`, on s'arrête une fois
  //   ce temps passé, les plus proches d'abord ; renvoie true s'il en reste.)
  function ensure(pl, ms = Infinity) {
    const c = G.World.cellAt(pl.x, pl.y), R = C().near, todo = [];
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (!cells.has((c.gx + i) + ',' + (c.gy + j))) todo.push([i * i + j * j, c.gx + i, c.gy + j]);
    todo.sort((a, b) => a[0] - b[0]);
    const t0 = performance.now(), over = () => performance.now() - t0 > ms;
    // D'abord finir les régions commencées, puis les nouvelles (une fois commencée, une région est
    // dans `cells` : ses repères arrivent au fil des pas).
    for (;;) {
      while (pend.length) { if (pend[0].next().done) pend.shift(); if (over()) return true; }
      const n = todo.shift();
      if (!n) return false;
      if (!cells.has(n[1] + ',' + n[2])) pend.push(gen(n[1], n[2]));
    }
  }

  /** Tous les repères préparés (pour le dessin, la minimap, les interactions). */
  function* all() {
    for (const l of cells.values()) yield* l;
  }

  // ---------------- partie ----------------

  function update(dt, players, time) {
    if (!G.MAP_PLUS || !G.World.spatial()) return;
    const pl = G.Game.player;
    if (!pl || G.Rift.inArena || G.Judgment.active || G.Duel.active) { nest = auth() && nest ? endNest(false) : nest; return; }
    if ((ensureT -= dt) <= 0) ensureT = ensure(pl, (G.FORK.perf || {}).landmarkMs || 2) ? 0 : 0.5;   // (s'il en reste : à l'image suivante)
    if (on('fog') && (fogT -= dt) <= 0) { fogT = 0.4; markSeen(pl); }
    for (const a of anims.values()) a.update(dt);

    for (const lm of all()) {
      const d2 = G.U.dist2(pl.x, pl.y, lm.x, lm.y);
      if (d2 > 900 * 900) continue;
      // Entrée de donjon ou de tunnel : tout le groupe y part (l'hôte décide).
      const kindOn = lm.kind === 'dungeon' ? on('dungeons') && time >= C().dungeon.from
                   : lm.kind === 'tunnel' ? on('tunnels') && time >= C().tunnel.from : false;
      if (kindOn && !S(lm.id).used && !pl.dead && d2 < 30 * 30) {
        // (Un invité le demande à l'hôte ; si rien ne se passe, il redemande 3 s plus tard.)
        if (auth()) enter(lm); else if (!(time < (S(lm.id).asked || 0))) { S(lm.id).asked = time + 3; G.Coop.toHost(['lme', lm.id]); }
      }
    }
    if (!auth()) return;
    // L'hôte : ce qui change la partie.
    const ps = players.filter(p => p && !p.dead);
    for (const lm of all()) {
      if (lm.kind === 'nest' && on('nests')) nestCheck(lm, ps, time);
      else if (lm.kind === 'ruins' && on('ruins')) ruinsCheck(lm, ps, time);
      else if (lm.kind === 'merchant' && on('merchants')) merchantCheck(lm, ps, time);
    }
    if (nest) nestTick(dt);
    if (on('guardians')) guardianTick(dt, pl, time);
    if (on('traps')) trapTick(dt, pl, time);
  }

  const anyNear = (ps, lm, r) => ps.some(p => G.U.dist2(p.x, p.y, lm.x, lm.y) < r * r);

  // ---- donjon secret et tunnel (labyrinthe) : arènes sur mesure de rift.js ----
  function enter(lm) {
    if (S(lm.id).used || G.Rift.inArena || G.Judgment.active) return;
    let spec;
    if (lm.kind === 'dungeon') {
      const M = C().dungeon;
      // Le mini-boss est du type du biome ; la salle, une grotte (M.theme). On ressort par la porte (exit).
      spec = { id: 'dungeon', dex: lm.dex, type: M.theme || 'cave', mini: true, exit: true, door: M.door || 0, hp: M.hp, dmg: M.dmg, time: M.time, noBond: true,
               flash: G.U.TYPE_COLOR[lm.type] || '#8a6ad0', loot: M.loot,
               say: '¡Has encontrado una mazmorra secreta!', boss: '¡{x} guarda la mazmorra!' };
    } else {
      const M = C().tunnel;
      spec = { id: 'maze', type: M.theme || 'cave', time: M.time, foes: M.foes, noBond: true, flash: '#2a1a10', loot: M.loot,
               maze: { cw: M.cells[0], ch: M.cells[1], loops: M.loops, seed: lm.mseed },
               say: 'Bajas al laberinto subterráneo… ¡el tesoro está al fondo!' };
    }
    if (G.Rift.startCustom(spec)) set(lm.id, 'used', 1);
  }
  function onGuest(from, ev) {
    const lm = byId.get(ev[1]);
    if (ev[0] === 'lme' && lm && (lm.kind === 'dungeon' || lm.kind === 'tunnel')) enter(lm);
  }

  // ---- nid ----
  function nestCheck(lm, ps, time) {
    const s = S(lm.id);
    if (s.done || s.on || nest || time < C().nest.from || G.EnemyMgr.bossAlive()) return;
    if (!anyNear(ps, lm, C().nest.r)) return;
    nest = { id: lm.id, lm, t: C().nest.dur, acc: 0, eggs: spawnEggs(lm) };
    set(lm.id, 'on', 1);
    // (En espagnol, comme les autres annonces : chacun le lit traduit dans sa langue.)
    G.Spawner.say((nest.eggs.length ? '¡Nido de Pokémon de tipo {x}! Rompe los huevos o aguanta hasta el final' : '¡Nido de Pokémon de tipo {x}! Aguanta y llévate el premio')
      .replace('{x}', G.U.TYPE_NAME[lm.type] || lm.type), 3);
    G.Audio.sfx('surge');
  }
  /** Où sont posés les œufs d'un nid (autour de son centre, sur le lit de paille). */
  function eggSpots(lm) {
    const n = (C().nest.egg || {}).n || 0;
    return [...Array(n).keys()].map(i => n === 1 ? [lm.x, lm.y] : [lm.x + Math.cos(i / n * TAU - Math.PI / 2) * 26, lm.y + 4 + Math.sin(i / n * TAU - Math.PI / 2) * 11]);
  }
  /*
   * Les œufs du nid : des « ennemis » immobiles (entities/enemy.js : eggify) avec beaucoup de
   * vie ; chacun cassé donne beaucoup d'XP et fait éclore moins de Pokémon. Tous cassés : le nid
   * est vaincu tout de suite. Leur Pokémon est du type du nid (la couleur des taches).
   */
  function spawnEggs(lm) {
    const E = C().nest.egg || {}, t = G.Game.st.time;
    if (!E.n) return [];
    let tr = G.Enemies.TIERS[0];
    for (const x of G.Enemies.TIERS) if (t >= x.from) tr = x;
    const pool = G.DEX.filter(p => p.types[0] === lm.type && G.SPRITE_META[p.dex]);
    const dex = pool.length ? G.U.pick(pool).dex : (G.U.pick(G.Enemies.bagAt(t)) || {}).dex;
    if (!dex) return [];
    return eggSpots(lm).map(([x, y]) => {
      const def = { dex, hp: tr.hp * E.hp, spd: 0, dmg: 0, xp: tr.xp * E.xp, behavior: 'egg' };
      return G.Spawner.spawnAt(def, x, y, { tag: 'nest' }).eggify();
    });
  }
  function nestTick(dt) {
    const M = C().nest, lm = nest.lm;
    const alive = nest.eggs.filter(e => !e.dead && !e.vanish);
    if (nest.eggs.length && !alive.length) { endNest(true, true); return; }
    nest.t -= dt; nest.acc += dt;
    while (nest.acc >= M.every) {
      nest.acc -= M.every;
      const bag = G.Enemies.bagAt(G.Game.st.time);
      const same = bag.filter(d => ((G.DEX_BY[d.dex] || {}).types || []).includes(lm.type));
      const list = same.length ? same : bag;
      // Ils éclosent des œufs encore entiers : moins il en reste, moins il en sort.
      const n = nest.eggs.length ? Math.ceil(M.per * alive.length / nest.eggs.length) : M.per;
      for (let i = 0; i < n && G.EnemyMgr.count < G.Spawner.CAP + 20; i++) {
        const egg = alive.length ? G.U.pick(alive) : null, a = Math.random() * TAU;
        const p = egg ? spot(egg.x + Math.cos(a) * 34, egg.y + Math.sin(a) * 24, 14) : spot(lm.x + Math.cos(a) * (M.r + 60), lm.y + Math.sin(a) * (M.r + 60), 14);
        if (!p) continue;
        const e = G.Spawner.spawnAt(G.U.pick(list), p[0], p[1], { xpK: M.xp, shiny: Math.random() < M.shiny });
        G.FX.burst(e.x, e.y - 8, G.U.TYPE_COLOR[lm.type] || '#fff', 6, 80);
      }
    }
    if (nest.t <= 0) endNest(true);
  }
  function endNest(win, broke = false) {
    const lm = nest.lm;
    set(lm.id, 'on', 0);
    // Les œufs pas cassés s'en vont (même mis de côté par une faille : ils partiront au retour).
    for (const e of nest.eggs || []) if (!e.dead) e.vanish = true;
    if (win) {
      set(lm.id, 'done', 1); drop(lm, C().nest.loot);
      G.Spawner.say(broke ? '¡Has roto todos los huevos! Recoge el premio' : '¡Nido superado! Recoge el premio', 2.6);
      G.Audio.sfx('legend');
    }
    nest = null;
    return null;
  }

  // ---- ruines Zarbi ----
  function ruinsCheck(lm, ps, time) {
    const s = S(lm.id), M = C().ruins;
    if (s.done || time < M.from || !lm.statues) return;
    const prog = s.prog || 0;
    ps.forEach((p, k) => {
      let at = -1;
      lm.statues.forEach(([x, y], i) => { if (G.U.dist2(p.x, p.y, x, y) < 30 * 30) at = i; });
      const key = lm.id + ':' + k;
      if (at < 0 || touch[key] === at) { if (at < 0) touch[key] = -1; return; }
      touch[key] = at;
      const lit = lm.order.indexOf(at) < prog;
      if (lit) return;
      if (lm.order[prog] === at) {
        set(lm.id, 'prog', prog + 1);
        G.FX.ring(lm.statues[at][0], lm.statues[at][1], 4, 50, '#ffd23f', 0.4, 4);
        G.Audio.sfx('select');
        if (prog + 1 >= lm.order.length) {
          set(lm.id, 'done', 1);
          drop(lm, M.loot);
          G.Spawner.say('¡Las ruinas Unown se abren! Recoge el tesoro', 3);
          G.Audio.sfx('legend');
        }
      } else {
        set(lm.id, 'prog', 0);
        G.Spawner.say('¡Orden equivocado! Los Unown despiertan…', 2.6);
        G.Audio.sfx('error');
        const bag = G.Enemies.bagAt(G.Game.st.time), base = bag.find(d => d.behavior === 'chase') || bag[0];
        if (base && G.DEX_BY[201]) for (let i = 0; i < M.unown; i++) {
          const a = Math.random() * TAU, q = spot(p.x + Math.cos(a) * 140, p.y + Math.sin(a) * 140, 14);
          if (q) G.Spawner.spawnAt(Object.assign({}, base, { dex: 201, name: 'Unown', behavior: 'chase' }), q[0], q[1]);
        }
      }
    });
  }

  // ---- marchand ----
  function merchantCheck(lm, ps, time) {
    const s = S(lm.id), M = C().merchant;
    if (s.used || time < M.from || !anyNear(ps, lm, M.reach)) return;
    if (G.EventEngine.startAt(M.event, lm.x, lm.y)) set(lm.id, 'used', 1);
  }

  // ---- gardien de région ----
  function guardianTick(dt, pl, time) {
    const M = C().guardian, c = G.World.cellAt(pl.x, pl.y), key = c.gx + ',' + c.gy;
    if (key !== guard.key) { guard.key = key; guard.t = 0; return; }
    guard.t += dt;
    const bid = bidOf(c.bi), dex = M.dex[bid];
    if (guard.t < M.stay || time < M.from || !dex || guard.done[bid] || !G.DEX_BY[dex] || !G.SPRITE_META[dex]) return;
    if (G.EnemyMgr.bossAlive() || G.EventEngine.busy || nearStart(pl.x, pl.y)) return;
    guard.done[bid] = true;
    const a = Math.random() * TAU, p = spot(pl.x + Math.cos(a) * 340, pl.y + Math.sin(a) * 300, 30);
    if (!p) return;
    const e = new G.Enemy(G.Rift.legendDef(G.DEX_BY[dex], { hp: M.hp, dmg: M.dmg }), p[0], p[1], { hp: 1, spd: 1, dmg: 1 }, true);
    e.legend = true; e.flying = false;
    G.EnemyMgr.add(e);
    G.Spawner.say('¡{x}, guardián de la región, ha despertado!'.replace('{x}', e.name), 3.4);
    G.Camera.kick(1); G.Audio.sfx('boss');
  }

  // ---- pièges de biome ----
  function trapTick(dt, pl, time) {
    if (time < 60 || (trapT -= dt) > 0) return;
    const bid = bidOf(G.World.biomeAt(pl.x, pl.y)), T = C().traps[bid];
    trapT = T ? G.U.rand(T.every[0], T.every[1]) : 4;
    if (!T || nearStart(pl.x, pl.y)) return;
    if (T.say && !trapSaid[bid]) { trapSaid[bid] = true; G.Spawner.say(T.say, 2.4); }
    const ref = G.Spawner.ref(time), ps = G.Game.everyone().filter(p => p && !p.dead);
    for (let i = G.U.randInt(T.n[0], T.n[1]); i > 0; i--) {
      const who = G.U.pick(ps.length ? ps : [pl]), a = Math.random() * TAU, d = i === 1 ? G.U.rand(0, 50) : G.U.rand(60, T.spread);
      const x = who.x + Math.cos(a) * d, y = who.y + Math.sin(a) * d * 0.85;
      G.Hazards.add({ kind: 'zone', x, y, r: T.r, delay: T.delay, dmg: ref.dmg * T.dmgK, type: null, color: T.color,
                      stay: T.stay || 0, slow: !!T.slow, sdmg: T.sdmg ? ref.dmg * T.sdmg : 0 });
    }
  }

  /** Butin au centre d'un repère (comme data/landmarks.js : loot). */
  function drop(lm, L) {
    if (!L) return;
    const n = v => Math.floor(v || 0) + (Math.random() < (v || 0) % 1 ? 1 : 0);
    const at = () => [lm.x + G.U.rand(-30, 30), lm.y + G.U.rand(-20, 20)];
    for (let i = n(L.coins); i > 0; i--) G.Pickups.drop('coin', ...at(), 4);
    for (let i = n(L.items); i > 0; i--) G.Pickups.drop('item', ...at(), G.Items.roll());
    for (let i = n(L.spheres); i > 0; i--) G.Pickups.drop('sphere', ...at(), G.Orbs.roll());
    for (let i = n(L.t10); i > 0; i--) G.Pickups.drop('ticket10', ...at(), 1);
    for (let i = n(L.tL); i > 0; i--) G.Pickups.drop('ticketL', ...at(), 1);
    G.FX.ring(lm.x, lm.y, 6, 80, '#ffd23f', 0.6, 5);
  }

  // ---------------- brouillard (minimap) ----------------

  function markSeen(pl) {
    const B = C().fog.block, ts = TS(), R = Math.ceil(22 / B);
    const bx = Math.floor(pl.x / ts / B), by = Math.floor(pl.y / ts / B);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R) seen.add((bx + i) + ',' + (by + j));
  }
  /** Case (tx, ty) déjà vue ? (toujours vrai sans le brouillard) */
  function isSeen(tx, ty) {
    if (!on('fog')) return true;
    const B = C().fog.block;
    return seen.has(Math.floor(tx / B) + ',' + Math.floor(ty / B));
  }

  // ---------------- coop ----------------

  function onNet(ev) {
    if (ev[0] !== 'lm' || typeof ev[1] !== 'string') return;
    S(ev[1])[ev[2]] = ev[3];
  }

  // ---------------- dessin ----------------

  const NAME = { dungeon: 'Mazmorra secreta', ruins: 'Ruinas Unown', nest: 'Nido Pokémon', merchant: 'Kecleon', tunnel: 'Túnel' };
  const COLOR = { dungeon: '#b48aff', ruins: '#ffd23f', merchant: '#7ee07a', tunnel: '#c8a27a' };
  const colorOf = lm => (lm.kind === 'nest' ? G.U.TYPE_COLOR[lm.type] || '#fff' : COLOR[lm.kind]);
  /** Fini (on ne le montre plus, ou éteint) ? */
  const gone = lm => { const s = st[lm.id] || {}; return !!(s.done || s.used); };

  function fakeProp(type, x, y, bi) {
    return { type, x, y, bi, kind: 0, r: 12, hp: Infinity, maxHp: Infinity, flat: false, flash: 0, wiggle: 0 };
  }
  function label(ctx, lm, text, dy = 58) {
    const pl = G.Game.player;
    if (!pl || G.U.dist2(pl.x, pl.y, lm.x, lm.y) > 260 * 260) return;
    ctx.save();
    ctx.font = '700 10px Pixelify, monospace'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(text, lm.x, lm.y - dy);
    ctx.fillStyle = colorOf(lm); ctx.fillText(text, lm.x, lm.y - dy);
    ctx.restore();
  }

  /*
   * Entrée de donjon : sprite pixel (tiles.js : PAINT.cavemouth), une grosse masse de roche
   * grise avec une entrée noire cerclée au pied. Des éboulis dedans une fois visitée.
   */
  function drawDungeon(ctx, lm, t) {
    const used = !!S(lm.id).used, p = fakeProp('cavemouth', lm.x, lm.y, lm.bi);
    p.kind = used ? 1 : 0; p.r = 70;
    G.World.drawProp(ctx, p, t);
    if (!used) label(ctx, lm, NAME.dungeon, 130);
  }

  function drawRuins(ctx, lm, t) {
    const s = S(lm.id), prog = s.done ? lm.order.length : s.prog || 0;
    // Tablette au centre : l'ordre des lettres.
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(lm.x, lm.y, 30, 10, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7d7466'; ctx.fillRect(lm.x - 30, lm.y - 26, 60, 24);
    ctx.fillStyle = '#5c554a'; ctx.fillRect(lm.x - 30, lm.y - 4, 60, 4);
    ctx.font = '700 11px Pixelify, monospace'; ctx.textAlign = 'center';
    lm.order.forEach((si, i) => {
      ctx.fillStyle = i < prog ? '#ffd23f' : '#efe6d0';
      ctx.fillText(lm.letters[si], lm.x - 21 + i * 14, lm.y - 10);
    });
    ctx.restore();
    label(ctx, lm, NAME.ruins);
  }
  function drawStatue(ctx, lm, i, t) {
    const [x, y] = lm.statues[i], s = S(lm.id), prog = s.done ? lm.order.length : s.prog || 0;
    try { G.World.drawProp(ctx, fakeProp('statue', x, y, lm.bi), t); } catch (e) { ctx.fillStyle = '#8a8070'; ctx.fillRect(x - 10, y - 34, 20, 34); }
    const lit = lm.order.indexOf(i) < prog;
    ctx.save();
    ctx.font = '700 13px Pixelify, monospace'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(lm.letters[i], x, y - 46);
    ctx.fillStyle = lit ? '#ffd23f' : '#d8d2c4'; ctx.fillText(lm.letters[i], x, y - 46);
    if (lit) { ctx.globalAlpha = 0.25 + Math.sin(t * 4 + i) * 0.1; ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(x, y - 20, 16, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  /*
   * Nid : sprites pixel (tiles.js : PAINT.nestbed, PAINT.egg) : un lit de paille et ses œufs tachés
   * du type du nid ; une fois réveillé, les œufs sont des ennemis à casser (dessinés par enemy.js) ;
   * vaincu, des coquilles cassées. Le cercle discret autour : la zone qui le réveille.
   */
  function drawNest(ctx, lm, t) {
    const s = S(lm.id), col = colorOf(lm), r = C().nest.r;
    if (!s.done) {
      ctx.save();
      ctx.globalAlpha = s.on ? 0.14 + Math.sin(t * 6) * 0.05 : 0.07;
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(lm.x, lm.y, r, r * 0.7, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = s.on ? 0.55 : 0.3;
      ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.ellipse(lm.x, lm.y, r, r * 0.7, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    const bed = fakeProp('nestbed', lm.x, lm.y + 8, lm.bi);
    bed.flat = true; bed.kind = s.done ? 1 : 0;
    G.World.drawProp(ctx, bed, t);
    if (!s.on) for (const [x, y] of eggSpots(lm)) {
      const p = fakeProp('egg', x, y, lm.bi);
      p.kind = G.Tiles.eggKind(lm.type, s.done ? 3 : 0); p.r = s.done ? 0 : 12;
      G.World.drawProp(ctx, p, t);
    }
    if (!s.done) label(ctx, lm, NAME.nest + ' · ' + (G.U.TYPE_NAME[lm.type] || lm.type));
  }

  function drawMerchant(ctx, lm, t) {
    if (S(lm.id).used) return;
    ctx.save();
    ctx.fillStyle = '#a0524a'; ctx.fillRect(lm.x - 34, lm.y - 10, 68, 18);
    ctx.fillStyle = '#e8c070'; for (let i = 0; i < 4; i++) ctx.fillRect(lm.x - 30 + i * 17, lm.y - 8, 8, 14);
    ctx.restore();
    try { G.World.drawProp(ctx, fakeProp('crate', lm.x + 30, lm.y + 2, lm.bi), t); } catch (e) { /* décor absent */ }
    let a = anims.get(lm.id);
    if (!a && G.SPRITE_META[352]) { a = new G.Sprites.Animator(352, 1); a.loop('Idle'); anims.set(lm.id, a); }
    if (a) a.draw(ctx, lm.x - 6, lm.y + 4, {});
    label(ctx, lm, NAME.merchant);
  }

  /*
   * Entrée de tunnel : sprite pixel (tiles.js : PAINT.pit), un puits cerclé de pierres avec le
   * haut d'une échelle. Fermé par des planches une fois visité.
   */
  function drawTunnel(ctx, lm, t) {
    const used = !!S(lm.id).used, p = fakeProp('pit', lm.x, lm.y + 8, lm.bi);
    p.kind = used ? 1 : 0; p.r = 0;
    G.World.drawProp(ctx, p, t);
    if (!used) label(ctx, lm, NAME.tunnel);
  }

  /** Pour l'ordre d'affichage de la scène (par Y). Les repères plats (nid, tunnel) sous tout le reste. */
  function drawables(cam) {
    const out = [];
    if (!G.MAP_PLUS || !G.World.spatial() || G.Rift.inArena || G.Judgment.active) return out;
    const t = performance.now() / 1000;
    const vis = (x, y) => cam.sees(x, y, 200);
    for (const lm of all()) {
      if (!vis(lm.x, lm.y)) continue;
      if (lm.kind === 'dungeon') out.push({ y: lm.y, draw: ctx => drawDungeon(ctx, lm, t) });
      else if (lm.kind === 'nest') out.push({ y: lm.y - 4000, draw: ctx => drawNest(ctx, lm, t) });
      else if (lm.kind === 'tunnel') out.push({ y: lm.y - 4000, draw: ctx => drawTunnel(ctx, lm, t) });
      else if (lm.kind === 'merchant') out.push({ y: lm.y, draw: ctx => drawMerchant(ctx, lm, t) });
      else if (lm.kind === 'ruins') {
        out.push({ y: lm.y, draw: ctx => drawRuins(ctx, lm, t) });
        lm.statues.forEach(([x, y], i) => out.push({ y, draw: ctx => drawStatue(ctx, lm, i, t) }));
      }
    }
    return out;
  }

  /** Pour la minimap : { x, y, col, kind } des repères pas encore finis. */
  function markers() {
    const out = [];
    if (!G.MAP_PLUS || !G.World.spatial() || G.Rift.inArena || G.Judgment.active) return out;
    for (const lm of all()) if (!gone(lm)) out.push({ x: lm.x, y: lm.y, col: colorOf(lm), kind: lm.kind });
    return out;
  }

  // ---------------- menu debug ----------------

  /** Téléporte ton Pokémon à côté du repère `kind` le plus proche (préparé). */
  function debugGo(kind) {
    const pl = G.Game.player;
    if (!pl) return false;
    ensure(pl);
    let best = null, bd = Infinity;
    for (const lm of all()) {
      if (lm.kind !== kind) continue;
      const d = G.U.dist2(pl.x, pl.y, lm.x, lm.y);
      if (d < bd) { bd = d; best = lm; }
    }
    if (!best) return false;
    const p = spot(best.x, best.y + 160, pl.r) || [best.x, best.y + 160];
    pl.x = p[0]; pl.y = p[1]; G.Camera.x = pl.x; G.Camera.y = pl.y;
    return true;
  }

  return { reset, update, drawables, markers, isSeen, onNet, onGuest, debugGo,
           /** Prépare les repères autour de (x, y) (menu debug, vérifications). */
           prepareAt(x, y) { ensure({ x, y }); return [...all()]; },
           /** Menu debug : réveille tout de suite le gardien de la région où tu es. */
           debugGuardian() { guard.t = 1e9; } };
})();
