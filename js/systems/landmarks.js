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

  function reset() {
    cells.clear(); byId.clear(); st = {};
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

  function gen(gx, gy) {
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
    }
    if (on('nests') && H(gx, gy, s + 121) < M.nest.chance) {
      const types = typesOf(bi);
      add('nest', 122, { type: types[Math.floor(H(gx, gy, s + 123) * Math.min(3, types.length))] || 'normal' }, 34);
    }
    if (on('merchants') && H(gx, gy, s + 131) < M.merchant.chance) add('merchant', 132, {}, 40);
    // Tunnel : descend dans un labyrinthe souterrain (sa seed vient de la région : même plan pour tous).
    if (on('tunnels') && H(gx, gy, s + 141) < M.tunnel.chance) add('tunnel', 142, { mseed: Math.floor(H(gx, gy, s + 143) * 1e9) + 1 }, 30);
  }

  /** Prépare les repères autour du joueur. */
  function ensure(pl) {
    const c = G.World.cellAt(pl.x, pl.y), R = C().near;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) gen(c.gx + i, c.gy + j);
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
    if ((ensureT -= dt) <= 0) { ensureT = 0.5; ensure(pl); }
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
      spec = { id: 'dungeon', dex: lm.dex, type: M.theme || 'cave', mini: true, exit: true, hp: M.hp, dmg: M.dmg, time: M.time, noBond: true,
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
    nest = { id: lm.id, lm, t: C().nest.dur, acc: 0 };
    set(lm.id, 'on', 1);
    // (En espagnol, comme les autres annonces : chacun le lit traduit dans sa langue.)
    G.Spawner.say('¡Nido de Pokémon de tipo {x}! Aguanta y llévate el premio'.replace('{x}', G.U.TYPE_NAME[lm.type] || lm.type), 3);
    G.Audio.sfx('surge');
  }
  function nestTick(dt) {
    const M = C().nest, lm = nest.lm;
    nest.t -= dt; nest.acc += dt;
    while (nest.acc >= M.every) {
      nest.acc -= M.every;
      const bag = G.Enemies.bagAt(G.Game.st.time);
      const same = bag.filter(d => ((G.DEX_BY[d.dex] || {}).types || []).includes(lm.type));
      const list = same.length ? same : bag;
      for (let i = 0; i < M.per && G.EnemyMgr.count < G.Spawner.CAP + 20; i++) {
        const a = Math.random() * TAU, p = spot(lm.x + Math.cos(a) * (M.r + 60), lm.y + Math.sin(a) * (M.r + 60), 14);
        if (!p) continue;
        const e = G.Spawner.spawnAt(G.U.pick(list), p[0], p[1], { xpK: M.xp, shiny: Math.random() < M.shiny });
        G.FX.burst(e.x, e.y - 8, G.U.TYPE_COLOR[lm.type] || '#fff', 6, 80);
      }
    }
    if (nest.t <= 0) endNest(true);
  }
  function endNest(win) {
    const lm = nest.lm;
    set(lm.id, 'on', 0);
    if (win) { set(lm.id, 'done', 1); drop(lm, C().nest.loot); G.Spawner.say('¡Nido superado! Recoge el premio', 2.6); G.Audio.sfx('legend'); }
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

  /** Couleurs de roche d'un biome (data/biomes.js : palette). */
  function rockCols(bi) {
    const B = G.Tiles.BIOMES[bi] || G.Tiles.BIOMES[0], pick = (v, d) => (Array.isArray(v) ? v[0] : v) || d;
    return { top: pick(B.wallTop, '#6b6358'), face: pick(B.wallFace, '#4a443c'), dark: pick(B.wallEdge, '#24201c'),
             light: pick(B.wallLight, '#8f877a'), moss: pick(B.leaf, null) };
  }
  /** Arche (demi-cercle sur deux montants) : chemin, sans le remplir. */
  function archPath(ctx, x, y, hw, h) {
    ctx.beginPath(); ctx.moveTo(x - hw, y); ctx.lineTo(x - hw, y - h + hw); ctx.arc(x, y - h + hw, hw, Math.PI, 0); ctx.lineTo(x + hw, y); ctx.closePath();
  }

  /*
   * Entrée de donjon : la paroi d'une colline rocheuse (aux couleurs du biome) dans laquelle
   * s'enfonce une arche de pierre maçonnée, avec des marches qui descendent dans le noir, une
   * gemme de la couleur du type et deux torches. Éteinte (porte noire) une fois visitée.
   */
  function drawDungeon(ctx, lm, t) {
    const used = !!S(lm.id).used, col = G.U.TYPE_COLOR[lm.type] || '#b48aff', R = rockCols(lm.bi);
    const x = lm.x, y = lm.y, h = (i, s) => H(lm.gx * 31 + i, lm.gy, s);
    ctx.save();
    // Ombre au sol.
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    ctx.beginPath(); ctx.ellipse(x, y + 2, 104, 22, 0, 0, TAU); ctx.fill();
    // La colline : face sombre, puis le dessus éclairé, puis des facettes.
    ctx.fillStyle = R.face;
    ctx.beginPath(); ctx.moveTo(x - 104, y + 2);
    ctx.bezierCurveTo(x - 112, y - 60, x - 70, y - 118, x - 18, y - 132);
    ctx.bezierCurveTo(x + 30, y - 144, x + 92, y - 104, x + 106, y - 46);
    ctx.lineTo(x + 104, y + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = R.top;
    ctx.beginPath(); ctx.moveTo(x - 96, y - 52);
    ctx.bezierCurveTo(x - 92, y - 96, x - 60, y - 124, x - 16, y - 132);
    ctx.bezierCurveTo(x + 28, y - 142, x + 86, y - 106, x + 100, y - 56);
    ctx.bezierCurveTo(x + 60, y - 84, x - 40, y - 92, x - 96, y - 52); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 16; i++) {                       // pierres et fissures
      const px = x + (h(i, 1) - 0.5) * 170, py = y - 14 - h(i, 2) * 105, r = 4 + h(i, 3) * 9;
      if (Math.abs(px - x) < 44 && py > y - 82) continue;            // pas sur l'arche
      ctx.fillStyle = h(i, 4) < 0.5 ? R.dark : R.light;
      ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.6, h(i, 5) * 3, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (R.moss) {                                        // un peu de mousse sur le dessus
      ctx.fillStyle = R.moss; ctx.globalAlpha = 0.55;
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.ellipse(x - 70 + i * 24 + h(i, 6) * 10, y - 112 - Math.sin(i / 6 * Math.PI) * 18, 14, 6, 0, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    // L'arche de pierre maçonnée.
    const hw = 34, ah = 84;
    ctx.fillStyle = R.light; archPath(ctx, x, y, hw + 10, ah + 10); ctx.fill();
    ctx.strokeStyle = R.dark; ctx.lineWidth = 2;
    for (let k = 0; k <= 8; k++) {                       // joints des pierres de l'arc
      const a = Math.PI + k / 8 * Math.PI, cx = x, cy = y - ah + hw;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * hw, cy + Math.sin(a) * hw); ctx.lineTo(cx + Math.cos(a) * (hw + 10), cy + Math.sin(a) * (hw + 10)); ctx.stroke();
    }
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) {   // joints des montants
      ctx.beginPath(); ctx.moveTo(x + s * hw, y - 12 - k * 13); ctx.lineTo(x + s * (hw + 10), y - 12 - k * 13); ctx.stroke();
    }
    // L'intérieur : noir au fond, lueur du type au centre ; des marches qui descendent.
    archPath(ctx, x, y, hw, ah);
    const g = ctx.createRadialGradient(x, y - 30, 4, x, y - 30, 60);
    g.addColorStop(0, used ? '#1d1a24' : col); g.addColorStop(used ? 0.2 : 0.18, used ? '#141118' : '#2a1f3a'); g.addColorStop(1, '#050308');
    ctx.globalAlpha = used ? 1 : 0.92 + Math.sin(t * 3) * 0.06;
    ctx.fillStyle = g; ctx.fill();
    ctx.globalAlpha = 1;
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = 'rgba(160,150,140,' + (0.42 - k * 0.09) + ')';
      ctx.fillRect(x - hw + 5 + k * 4, y - 6 - k * 9, (hw - 5 - k * 4) * 2, 4);
    }
    // Clé de voûte avec la gemme du type.
    ctx.fillStyle = R.light;
    ctx.beginPath(); ctx.moveTo(x - 9, y - ah - 10); ctx.lineTo(x + 9, y - ah - 10); ctx.lineTo(x + 6, y - ah + 4); ctx.lineTo(x - 6, y - ah + 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = used ? '#4a4450' : col;
    ctx.beginPath(); ctx.arc(x, y - ah - 3, 4, 0, TAU); ctx.fill();
    // Deux torches qui vacillent.
    for (const s of [-1, 1]) {
      const tx = x + s * (hw + 20), ty = y - 46;
      ctx.fillStyle = '#5a3a20'; ctx.fillRect(tx - 2, ty, 4, 16);
      if (used) continue;
      const f = 1 + Math.sin(t * 13 + s) * 0.18 + Math.sin(t * 7.3 + s * 2) * 0.1;
      ctx.globalAlpha = 0.3; ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(tx, ty - 4, 14 * f, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.ellipse(tx, ty - 4, 4 * f, 7 * f, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffe38a'; ctx.beginPath(); ctx.ellipse(tx, ty - 2, 2 * f, 3.5 * f, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (!used) label(ctx, lm, NAME.dungeon, 150);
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

  function drawNest(ctx, lm, t) {
    const s = S(lm.id), col = colorOf(lm), r = C().nest.r;
    ctx.save();
    ctx.globalAlpha = s.done ? 0.12 : s.on ? 0.22 + Math.sin(t * 6) * 0.08 : 0.14;
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(lm.x, lm.y, r, r * 0.7, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = s.done ? 0.25 : 0.7;
    ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.ellipse(lm.x, lm.y, r, r * 0.7, 0, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    if (!s.done) for (let i = 0; i < 3; i++) {
      const ex = lm.x + (i - 1) * 16, ey = lm.y - 4 + (i === 1 ? -6 : 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#f4efe0'; ctx.beginPath(); ctx.ellipse(ex, ey - 7, 7, 9, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ex - 2, ey - 9, 2, 0, TAU); ctx.arc(ex + 2, ey - 5, 1.6, 0, TAU); ctx.fill();
    }
    ctx.restore();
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
   * Entrée de tunnel : un puits cerclé de pierres, avec le haut d'une échelle qui descend dans le
   * noir. Fermé par des planches une fois visité.
   */
  function drawTunnel(ctx, lm, t) {
    const R = rockCols(lm.bi), used = !!S(lm.id).used, x = lm.x, y = lm.y - 4;
    ctx.save();
    // Cercle de pierres.
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU, px = x + Math.cos(a) * 32, py = y + Math.sin(a) * 15;
      ctx.fillStyle = i % 2 ? R.top : R.light;
      ctx.beginPath(); ctx.ellipse(px, py, 9, 6, 0, 0, TAU); ctx.fill();
    }
    // Le trou, plus sombre au fond.
    const g = ctx.createRadialGradient(x, y, 2, x, y, 26);
    g.addColorStop(0, '#000'); g.addColorStop(1, '#1b130d');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, 25, 11, 0, 0, TAU); ctx.fill();
    if (used) {
      ctx.fillStyle = '#8a6238';
      for (let k = -1; k <= 1; k++) ctx.fillRect(x - 26, y - 4 + k * 7, 52, 5);
    } else {
      // Le haut de l'échelle.
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(x - 9, y - 22, 3, 26); ctx.fillRect(x + 6, y - 22, 3, 26);
      for (let k = 0; k < 3; k++) ctx.fillRect(x - 7, y - 18 + k * 7, 14, 2);
      ctx.globalAlpha = 0.25 + Math.sin(t * 2) * 0.1;
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.ellipse(x, y, 28, 13, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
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
