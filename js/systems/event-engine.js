/* ============ event-engine.js — moteur des petits événements (FORK) ============
 * Les événements sont décrits dans js/data/events.js ; ici, seulement le moteur :
 * tirage (poids, minutes, biome, eau, temps de recharge), apparitions (formations,
 * comportements de js/entities/enemy.js), objectif, fin (réussite ou échec),
 * récompenses, dessin (au sol, au-dessus des Pokémon, à l'écran) et coop.
 *
 * Chaque événement choisit une MÉCANIQUE (champ `mech`) dans la table MECH plus bas.
 * Une mécanique ne contient que ce qui lui est propre (le troupeau qui charge, l'œuf à
 * défendre, la boutique...) ; le reste est commun. Pour un nouvel événement : une entrée
 * dans js/data/events.js avec une mécanique existante, sinon une entrée de plus dans MECH.
 *
 * Avec les événements d'origine (systems/events.js) : jamais deux à la fois, et un écart
 * de G.EVENT_CFG.legacyGap secondes entre eux.
 *
 * Coop : l'hôte tire, fait apparaître et décide de la fin ; il prévient les invités avec
 *   ['xv', 's', id, objets, durée]   début (positions de l'œuf, de la boutique, du cercle)
 *   ['xv', 'u', t, chef, extra]      toutes les 0,25 s (temps, chef à montrer, vie de l'œuf...)
 *   ['xv', 'e', réussi, discret]     fin
 *   ['xv', 'wake'] · ['xv', 'sur']   Snorlax réveillé · Gyarados surgi
 *   ['xv', 'buy', uid, i] · ['xv', 'no', uid] · ['xv', 'g', dex]   achats, Pokémon offert
 * et un invité demande un achat avec ['xe', 'buy', i] (voir coop.js).
 */
G.EventEngine = (() => {
  const TAU = 6.2832;
  const on = () => !!G.FORK.features.events;
  const auth = () => !G.Coop.active || G.Coop.isHost;
  const CFG = () => G.EVENT_CFG;
  const BY = {};
  for (const d of G.EVENT_DEFS) BY[d.id] = d;
  const myUid = () => (G.Coop.active ? G.Net.uid : 'solo');
  const rnd = (a, b) => G.U.rand(a, b);
  const rint = r => (Array.isArray(r) ? G.U.randInt(r[0], r[1]) : r || 1);
  const alive = ps => { const a = ps.filter(p => !p.dead); return a.length ? a : ps; };
  const coopK = () => 1 + CFG().coopMore * Math.max(0, G.Game.everyone().length - 1);
  const say = (text, secs = 3.2) => { if (text) G.Spawner.say(text, secs, true); };

  let nextT = 0, cur = null, last = null, cool = {}, netT = 0, legacyWas = null;

  function reset() { nextT = CFG().first; cur = null; last = null; cool = {}; netT = 0; legacyWas = null; }

  // ---------------- tirage ----------------

  function biomeId(p) { const B = G.Tiles.BIOMES[G.World.biomeAt(p.x, p.y)]; return B && B.def ? B.def.id : null; }

  /** Cases d'eau (ou de marais) à moins de R cases de p : centres en px. */
  function waterNear(p, R = 12) {
    const TS = G.World.TS, tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS), out = [];
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const x = tx + i, y = ty + j;
      if (G.World.terrainAt(x, y) !== 2) continue;
      const k = G.World.liquidKind(x, y);
      if (k === 'water' || k === 'swamp') out.push([(x + 0.5) * TS, (y + 0.5) * TS]);
    }
    return out;
  }

  function eligible(def, time, pl) {
    if (def.enabled === false || !MECH[def.mech]) return false;
    const m = time / 60;
    if (def.minute && (m < def.minute[0] || m > def.minute[1])) return false;
    if ((cool[def.id] || 0) > time || def.id === last) return false;
    if (def.biomes && !def.biomes.includes(biomeId(pl))) return false;
    if (def.water && waterNear(pl).length < 6) return false;
    return true;
  }

  function pick(time, pl) {
    const ok = G.EVENT_DEFS.filter(d => eligible(d, time, pl));
    if (!ok.length) return null;
    let r = Math.random() * ok.reduce((a, d) => a + (d.weight || 1), 0);
    for (const d of ok) if ((r -= d.weight || 1) <= 0) return d;
    return ok[ok.length - 1];
  }

  // ---------------- cycle ----------------

  function update(dt, players, time) {
    if (!on()) return;
    // Fin d'un événement d'origine : le nôtre attend au moins legacyGap.
    const lg = G.Events.current;
    if (legacyWas && !lg) nextT = Math.max(nextT, CFG().legacyGap);
    legacyWas = lg;
    if (cur) {
      if (G.Judgment.active) { if (auth()) finish(false, true); return; }
      if (G.Rift.inArena) return;                    // en pause pendant la faille
      cur.t += dt;
      tick(dt, players);
      return;
    }
    if (!auth() || G.Rift.inArena || G.Judgment.active || G.Duel.active) return;
    nextT -= dt;
    if (nextT > 0) return;
    if (G.EnemyMgr.bossAlive() || lg) { nextT = 6; return; }
    const pl = G.U.pick(alive(players));
    const def = pick(time, pl);
    if (!def || !start(def, pl)) nextT = 8;
  }

  function start(def, pl, at = null) {
    const c = { def, t: 0, dur: def.dur, ents: [], chief: null, chiefId: 0, obj: {}, sched: [], anchor: pl,
                side: Math.random() * TAU, extra: 0, bought: {}, at };
    const M = MECH[def.mech];
    cur = c;
    if (M.start && M.start(c, pl) === false) { cur = null; return false; }
    if (!M.own) for (const g of def.spawns || []) {
      if (g.surprise) continue;
      for (const at of g.wave || [g.at || 0]) c.sched.push({ at, fn: () => spawnGroup(c, g) });
    }
    c.lastAt = c.sched.reduce((a, s) => Math.max(a, s.at), 0);
    cool[def.id] = G.Game.st.time + (def.cooldown || 300);
    last = def.id;
    G.Sprites.preload(dexOf(def));
    announce(c);
    if (G.Coop.isHost) G.Coop.broadcast(['xv', 's', def.id, c.obj, c.dur]);
    G.Events.delay(def.dur + CFG().legacyGap);
    return true;
  }

  function dexOf(def) {
    const s = new Set((def.spawns || []).map(g => g.dex));
    if (def.dex) s.add(def.dex);
    return [...s].filter(d => G.SPRITE_META[d]);
  }

  function announce(c) {
    const A = c.def.announce || {};
    say(A.text, 3.6);
    if (A.sfx) G.Audio.sfx(A.sfx);
    const pl = G.Game.player;
    if (pl) G.FX.ring(pl.x, pl.y, 10, 160, A.color || '#ffffff', 0.6, 4);
  }

  function tick(dt, players) {
    const c = cur, M = MECH[c.def.mech];
    if (auth()) for (const s of c.sched) if (!s.done && c.t >= s.at) { s.done = true; s.fn(); }
    if (M.tick) M.tick(c, dt, players);
    if (cur !== c || !auth()) return;
    const res = (M.check || chiefCheck)(c);
    if (res) { finish(res === 'win'); return; }
    if (c.t >= c.dur) { finish(M.timeout ? M.timeout(c) : !!M.win); return; }
    if (G.Coop.isHost && (netT -= dt) <= 0) {
      netT = 0.25;
      G.Coop.broadcast(['xv', 'u', Math.round(c.t * 10) / 10, c.chiefId, M.net ? M.net(c) : 0]);
    }
  }

  /** Réussi quand le chef tombe ; raté s'il disparaît sans tomber (il s'est perdu). */
  function chiefCheck(c) {
    if (!c.chief) return null;
    if (c.chief.dead) { c.rewardAt = [c.chief.x, c.chief.y]; return 'win'; }
    return G.EnemyMgr.get(c.chief.id) ? null : 'fail';
  }

  /** @param quiet  sans récompense ni bannière (la Sentence d'Arceus commence, menu debug) */
  function finish(win, quiet = false) {
    const c = cur;
    if (!c) return;
    const def = c.def, M = MECH[def.mech];
    if (auth()) {
      if (win && !quiet) reward(c);
      // Les sbires s'enfuient ; sur un échec, le chef aussi.
      for (const r of c.ents) if (!r.e.dead && G.EnemyMgr.get(r.id) && (r.role !== 'chief' || !win)) flee(r.e);
      if (G.Coop.isHost) G.Coop.broadcast(['xv', 'e', win ? 1 : 0, quiet ? 1 : 0]);
    }
    if (M.end) M.end(c, win);
    if (!quiet) { say(win ? def.win : def.fail || def.win); G.Audio.sfx(win ? 'legend' : 'back'); }
    cur = null;
    nextT = rnd(CFG().every[0], CFG().every[1]);
    G.Events.delay(CFG().legacyGap);
  }

  function flee(e) {
    if (e.fleeT != null) return;
    e.fleeT = 1.6; e.target = null; e.sleepT = 0; e.dmg = 0; e.rush = null;
  }

  // ---------------- récompenses ----------------

  function reward(c) {
    const R = c.def.reward || {}, k = c.def.rewardMul || 1;
    const p = alive(G.Game.everyone())[0];
    const [x, y] = c.rewardAt || [p.x, p.y];
    const spot = s => [x + rnd(-s, s), y + rnd(-s * 0.7, s * 0.7)];
    if (R.coins) for (let i = 0; i < Math.round(R.coins[0] * k); i++) G.Pickups.drop('coin', ...spot(60), R.coins[1]);
    if (R.tickets) for (let i = 0; i < R.tickets * k; i++) G.Pickups.drop('ticket', ...spot(30), 1);
    if (R.ticket10 && Math.random() < R.ticket10 * k) G.Pickups.drop('ticket10', x, y - 14, 1);
    if (R.berries) for (let i = 0; i < R.berries; i++) G.Pickups.drop('heal', ...spot(50), 0);
    if (R.item && Math.random() < Math.min(1, R.item * k)) G.Pickups.drop('item', x + 22, y - 16, G.Items.roll());
    if (R.spheres) for (let i = 0; i < R.spheres; i++) G.Pickups.drop('sphere', ...spot(30), G.Orbs.roll());
    if (R.xp) { const v = Math.max(1, Math.ceil(G.Game.levelXp() * R.xp * k / 5)); for (let i = 0; i < 5; i++) G.Pickups.dropXp(...spot(40), v); }
    if (R.heal) { healMe(R.heal); if (G.Coop.isHost) G.Coop.broadcast(['heal', R.heal]); }
    if (R.chest) {
      G.FX.burst(x, y - 12, '#f2c443', 34, 220);
      G.FX.ring(x, y - 8, 6, 80, '#f2c443', 0.6, 5);
      G.Audio.sfx('chest');
    }
    if (R.hatch) {
      const pool = R.hatch.filter(d => G.DEX_BY[d] && G.SPRITE_META[d]);
      if (pool.length) {
        const dex = G.U.pick(pool);
        grant(dex);
        if (G.Coop.isHost) G.Coop.broadcast(['xv', 'g', dex]);
      }
    }
    G.FX.ring(x, y, 6, 90, '#ffd23f', 0.6, 4);
  }

  function healMe(frac) {
    const pl = G.Game.player;
    if (pl && !pl.dead) { pl.heal(pl.maxHp * frac); G.FX.ring(pl.x, pl.y, 6, 70, '#5fe08a', 0.5, 3); }
  }

  /** Sur chaque ordinateur : le Pokémon rejoint la collection (même chemin que le Pokémon perdu). */
  function grant(dex) {
    const mon = G.DEX_BY[dex];
    if (!mon) return;
    G.Audio.sfx('legend');
    if (G.onRescue) setTimeout(() => G.onRescue(dex, mon.name), 1600);
  }

  // ---------------- apparitions ----------------

  /** Définition d'ennemi d'un groupe : stats du palier de la partie × celles du groupe. */
  function mkDef(g) {
    const tr = G.Spawner.ref().tier, mon = G.DEX_BY[g.dex];
    const d = { dex: g.dex, name: mon ? mon.name : '', behavior: g.behavior || 'chase',
                hp: Math.round(tr.hp * (g.hp || 1)), spd: Math.round(tr.spd * (g.spd || 1)),
                dmg: Math.round(tr.dmg * (g.dmg || 1)), xp: Math.max(1, Math.round(tr.xp * (g.xp || 1))) };
    const CD = { ranged: 2, fan: 3, beamer: 4, zoner: 4.2, healer: 3.5, summoner: 6 };
    if (CD[d.behavior]) { d.shotDmg = Math.round(tr.dmg * 0.8 * (g.dmg || 1)); d.shotCd = CD[d.behavior]; d.range = 230; }
    if (d.behavior === 'summoner') d.minion = g.minion || g.dex;
    if (d.behavior === 'fan') d.fanN = 3;
    if (d.behavior === 'zoner') d.zones = 2;
    return d;
  }

  function track(c, e, role) {
    c.ents.push({ id: e.id, role: role || 'minion', e });
    if (role === 'chief') { c.chief = e; c.chiefId = e.id; }
  }

  function spawnGroup(c, g) {
    const n = Math.max(1, Math.round(rint(g.n) * (g.role === 'chief' ? 1 : coopK())));
    const def = mkDef(g), p = c.anchor && !c.anchor.dead ? c.anchor : G.U.pick(alive(G.Game.everyone()));
    for (let i = 0; i < n; i++) {
      const pt = place(c, g, i, n, p);
      if (!pt) continue;
      const e = G.Spawner.spawnAt(def, pt[0], pt[1], { scale: g.scale, tag: c.def.id });
      track(c, e, g.role);
      if (g.formation !== 'side') G.FX.burst(e.x, e.y - 10, '#e8eef8', 8, 90);
    }
  }

  /** Point d'apparition selon la formation (sur une case libre, ou en vol). */
  function place(c, g, i, n, p) {
    const flying = G.Sprites.hovers(g.dex);
    for (let k = 0; k < 10; k++) {
      const j = k ? rnd(-0.35, 0.35) : 0;
      let x, y;
      if (g.formation === 'ring') {
        const a = i / n * TAU + c.side + j, d = (g.dist || 280) * rnd(0.92, 1.08) + k * 12;
        x = p.x + Math.cos(a) * d; y = p.y + Math.sin(a) * d * 0.85;
      } else if (g.formation === 'front') {
        const sp = Math.hypot(p._vx || 0, p._vy || 0), a = (sp > 20 ? Math.atan2(p._vy, p._vx) : c.side) + j, d = (g.dist || 300) + k * 20;
        x = p.x + Math.cos(a) * d; y = p.y + Math.sin(a) * d * 0.85;
      } else if (g.formation === 'water') {
        if (!c.water || !c.water.length) return null;
        const w = G.U.pick(c.water);
        return [w[0] + rnd(-6, 6), w[1] + rnd(-6, 6)];
      } else {                                         // 'side' : hors de l'écran, d'un côté
        const a = c.side + rnd(-0.6, 0.6), d = G.Camera.outerRadius() + rnd(20, 90);
        x = p.x + Math.cos(a) * d; y = p.y + Math.sin(a) * d * 0.9;
      }
      if (flying || G.World.isFree(x, y, 14)) return [x, y];
    }
    return null;
  }

  /** Une case libre à environ `dist` de p (pour poser l'œuf, la boutique, le cercle). */
  function freeSpot(p, dist, r = 24) {
    for (let k = 0; k < 24; k++) {
      const a = Math.random() * TAU, d = dist * rnd(0.85, 1.2);
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.85;
      if (G.World.isFree(x, y, r)) return [Math.round(x), Math.round(y)];
    }
    return null;
  }

  /** Repousse le joueur hors du corps de `e` (Snorlax endormi bloque le passage). */
  function pushOut(pl, e) {
    if (!pl || pl.dead || !e) return;
    const min = pl.r + e.r * 0.9, dx = pl.x - e.x, dy = pl.y - e.y, d = Math.hypot(dx, dy) || 0.01;
    if (d < min) { pl.x = e.x + dx / d * min; pl.y = e.y + dy / d * min; }
  }

  // ---------------- mécaniques ----------------
  /*
   * Chaque mécanique : { own, win, start(c, pl), tick(c, dt, players), check(c), timeout(c),
   * end(c, win), net(c), guest(c) } (tout est facultatif).
   *   own      les groupes de `spawns` ne sont pas lancés automatiquement
   *   win      à la fin du temps : réussi (true) ou raté (false) ; timeout(c) pour décider
   *   check    'win' | 'fail' | null à chaque image (par défaut : le chef)
   *   net      le 3ᵉ champ de ['xv', 'u'] (vie de l'œuf, ennemis marqués...)
   * Ce qui touche à la partie (apparitions, fin) ne se fait que chez l'hôte (auth()).
   */
  const MECH = {
    // Un chef à battre ; les autres fuient à la fin (Miaouss, Dardargnan).
    gang: { win: false },

    // Vagues (Team Rocket) : réussi quand toutes sont sorties et battues.
    waves: {
      win: false,
      check: c => (c.t > c.lastAt + 0.5 && c.ents.length && c.ents.every(r => r.e.dead || !G.EnemyMgr.get(r.id)) ? 'win' : null),
      net: c => (c.def.badge ? c.ents.filter(r => !r.e.dead && G.EnemyMgr.get(r.id)).map(r => r.id) : 0)
    },

    // Mini-boss endormi (Snorlax) : se réveille au premier coup.
    sleeper: {
      win: false,
      tick(c) {
        if (auth() && c.chief) {
          if (!c.slept) { c.slept = true; c.chief.sleepT = 1e9; }
          if (!c.awake && !c.chief.dead && c.chief.hp < c.chief.maxHp) {
            c.chief.sleepT = 0; wake(c);
            if (G.Coop.isHost) G.Coop.broadcast(['xv', 'wake']);
          }
        }
        const e = c.chief || (c.chiefId && G.EnemyMgr.get(c.chiefId));
        if (e && !c.awake && !e.dead) pushOut(G.Game.player, e);
      }
    },

    // Troupeau en ligne droite (Tauros), annoncé par de la poussière au sol.
    stampede: {
      own: true, win: true,
      start(c) { c.wave = 0; c.nextWave = 0.4; },
      tick(c) {
        if (!auth() || c.wave >= c.def.waves || c.t < c.nextWave || c.t > c.dur - c.def.warn - 2) return;
        c.wave++; c.nextWave = c.t + c.def.gap;
        herd(c);
      }
    },

    // Zones qui tombent et laissent des cristaux d'XP (Météno).
    meteor: {
      own: true, win: true,
      start(c) { c.dropT = 0.8; },
      tick(c, dt) {
        if (!auth() || c.t > c.dur - c.def.delay - 0.3 || (c.dropT -= dt) > 0) return;
        c.dropT = c.def.every;
        const ref = G.Spawner.ref(), ps = alive(G.Game.everyone());
        for (let i = 0, n = rint(c.def.perDrop); i < n; i++) {
          const p = G.U.pick(ps), a = Math.random() * TAU, d = i === 0 && Math.random() < 0.5 ? rnd(0, 30) : rnd(50, 240);
          const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.8;
          G.Hazards.add({ kind: 'zone', x, y, r: c.def.r, delay: c.def.delay, dmg: ref.dmg * c.def.dmg, type: 'rock', color: '#ff9a5c', vis: 'meteor' });
          c.sched.push({ at: c.t + c.def.delay, fn: () => G.Pickups.dropXp(x, y, Math.max(1, Math.round(ref.xp * c.def.crystal))) });
        }
      }
    },

    // Nuit autour du joueur et vagues de spectres (dessin : drawScreen).
    dark: { win: true },

    // Cercle de soin qui rétrécit (Mélofée) ; réussi si quelqu'un y est resté `bless` s.
    dance: {
      own: true,
      start(c, pl) {
        const at = freeSpot(pl, c.def.dist, 40);
        if (!at) return false;
        c.obj = { x: at[0], y: at[1] };
        c.rewardAt = [at[0], at[1]];
      },
      tick(c, dt, players) {
        const r = danceR(c), me = G.Game.player, O = c.obj;
        if (me && !me.dead && G.U.dist2(me.x, me.y, O.x, O.y) < r * r) {
          c.healAcc = (c.healAcc || 0) + me.maxHp * c.def.heal * dt;
          if (c.healAcc >= Math.max(2, me.maxHp * 0.03)) { me.heal(c.healAcc); c.healAcc = 0; }
          c.inMe = (c.inMe || 0) + dt;
          if (c.inMe >= c.def.bless && !c.myBless) {
            c.myBless = true;
            G.FX.dmgText(me.x, me.y - me.bodyH - 10, c.def.blessText, '#ff9ec4', true);
            G.FX.ring(me.x, me.y, 6, 80, '#ff9ec4', 0.6, 4);
            G.Audio.sfx('heal');
          }
        }
        if (auth()) {
          c.stay = c.stay || new Map();
          for (const p of players) {
            if (p.dead || G.U.dist2(p.x, p.y, O.x, O.y) > r * r) continue;
            const v = (c.stay.get(p) || 0) + dt;
            c.stay.set(p, v);
            if (v >= c.def.bless) c.blessed = true;
          }
        }
      },
      timeout: c => !!c.blessed
    },

    // Marchand (Kecleon) : marcher sur un article pour l'acheter.
    shop: {
      own: true, win: true,
      start(c, pl) {
        // (FORK : un marchand fixe de la carte, systems/landmarks.js, l'ouvre là où il est : c.at.)
        const at = c.at || freeSpot(pl, 170, 60);
        if (!at) return false;
        const n = c.def.stock.length;
        c.obj = { x: at[0], y: at[1], pads: c.def.stock.map((s, i) => [Math.round(at[0] + (i - (n - 1) / 2) * 60), Math.round(at[1] + 56)]) };
      },
      tick(c, dt) {
        const me = G.Game.player;
        if (!me || me.dead || !c.obj.pads) return;
        c.cd = Math.max(0, (c.cd || 0) - dt);
        c.obj.pads.forEach(([x, y], i) => {
          const onPad = G.U.dist2(me.x, me.y, x, y) < 22 * 22;
          if (!onPad) { if (c.onPad === i) c.onPad = -1; return; }
          if (c.onPad === i || c.cd > 0) return;          // il faut ressortir de l'article pour réessayer
          c.onPad = i; c.cd = 0.6;
          if (c.bought[myUid() + ':' + i]) return;
          if (auth()) buy(c, myUid(), i); else G.Coop.toHost(['xe', 'buy', i]);
        });
      }
    },

    // Œuf à défendre : les vagues foncent dessus.
    egg: {
      own: true, win: true,
      start(c, pl) {
        const at = freeSpot(pl, 110, 24);
        if (!at) return false;
        c.obj = { x: at[0], y: at[1], hp: 100 };
        c.decoy = { x: at[0], y: at[1], r: 18, dead: false, egg: true };
        c.rewardAt = [at[0], at[1]];
        c.waveT = 1.2; c.hitCd = 0;
      },
      guest(c) { c.obj.hp = c.obj.hp == null ? 100 : c.obj.hp; },
      tick(c, dt) {
        if (c.flash > 0) c.flash -= dt;
        if (!auth()) return;
        if ((c.waveT -= dt) <= 0 && c.t < c.dur - 3) { c.waveT = c.def.every; eggWave(c); }
        if ((c.hitCd -= dt) <= 0) {
          c.hitCd = 0.5;
          const n = G.EnemyMgr.queryCircle(c.obj.x, c.obj.y, c.decoy.r).filter(e => !e.dead && e.fleeT == null).length;
          if (n) {
            c.obj.hp = Math.max(0, c.obj.hp - Math.min(25, n * c.def.eggHit * 100));
            c.flash = 0.12;
            G.FX.burst(c.obj.x, c.obj.y - 14, '#ff5f6d', 5, 70);
          }
        }
      },
      check: c => (c.obj.hp <= 0 ? 'fail' : null),
      end(c, win) {
        if (c.decoy) c.decoy.dead = true;
        G.FX.burst(c.obj.x, c.obj.y - 14, win ? '#fffaf0' : '#c9b8a0', 24, 180);
      },
      net: c => Math.round(c.obj.hp)
    },

    // Banc de Magikarp près de l'eau, puis Léviator surgit.
    karp: {
      win: false,
      start(c, pl) { c.water = waterNear(pl); if (c.water.length < 6) return false; },
      tick(c) {
        if (!auth() || c.surprised) return;
        const mins = c.ents.filter(r => r.role === 'minion');
        const down = mins.filter(r => r.e.dead).length;
        if (c.t < 0.5 || (down < mins.length * c.def.after && c.t < c.def.latest)) return;
        c.surprised = true;
        const p = G.U.pick(alive(G.Game.everyone()));
        c.water.sort((a, b) => G.U.dist2(a[0], a[1], p.x, p.y) - G.U.dist2(b[0], b[1], p.x, p.y));
        c.water = c.water.slice(0, 6);
        spawnGroup(c, c.def.spawns.find(g => g.surprise));
        surprise(c);
        if (G.Coop.isHost) G.Coop.broadcast(['xv', 'sur']);
      }
    }
  };

  function danceR(c) { return c.def.r + (c.def.rMin - c.def.r) * G.U.clamp(c.t / c.dur, 0, 1); }

  function wake(c) {
    c.awake = true;
    say(c.def.wake, 2.6);
    G.Audio.sfx('boss');
    G.Camera.kick(0.6);
    const e = c.chief || G.EnemyMgr.get(c.chiefId);
    if (e) G.FX.ring(e.x, e.y, e.r, e.r * 4, '#ff4a4a', 0.6, 5);
  }

  function surprise(c) {
    say(c.def.surprise, 2.8);
    G.Audio.sfx('boss');
    G.Camera.kick(0.9);
  }

  /** Un passage du troupeau : couloirs de poussière, puis les Tauros. */
  function herd(c) {
    const D = c.def, g = D.spawns[0], def = mkDef(g), p = G.U.pick(alive(G.Game.everyone()));
    const a = Math.random() * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const R = G.Camera.outerRadius() + 120, L = R * 2;
    const lanes = rint(D.lanes), per = Math.max(1, Math.round(rint(D.perLane) * coopK()));
    const offs = [];
    for (let i = 0; i < lanes; i++) offs.push(lanes === 1 ? 0 : (i / (lanes - 1) - 0.5) * 340 + rnd(-30, 30));
    offs[Math.floor(Math.random() * lanes)] = rnd(-20, 20);       // un couloir passe sur un joueur
    for (const o of offs) {
      const sx = p.x - ca * R - sa * o, sy = p.y - sa * R + ca * o;
      G.Hazards.add({ kind: 'beam', x: sx, y: sy, angle: a, len: L, w: 64, delay: D.warn, dmg: 0, type: 'normal', color: '#d8b46a', nohit: true, vis: 'dust' });
      c.sched.push({ at: c.t + D.warn, fn: () => {
        for (let i = 0; i < per; i++) {
          const back = i * 70 + rnd(0, 30), lat = rnd(-16, 16);
          const e = G.Spawner.spawnAt(def, sx - ca * back - sa * lat, sy - sa * back + ca * lat, { tag: c.def.id, scale: g.scale });
          e.rush = { vx: ca * D.speed, vy: sa * D.speed, t: (L + back + 120) / D.speed };
          e.flying = true;
          track(c, e, 'minion');
        }
      } });
    }
    G.Audio.sfx('quake');
  }

  /** Vague de l'œuf : des ennemis de ce moment de la partie, qui ne tapent qu'au contact. */
  function eggWave(c) {
    const MELEE = ['chase', 'charger', 'tank', 'runner'];
    const bag = G.Enemies.bagAt(G.Game.st.time);
    const pool = bag.filter(d => MELEE.includes(d.behavior));
    const list = pool.length ? pool : bag, a0 = Math.random() * TAU;
    for (let i = 0, n = Math.round(rint(c.def.perWave) * coopK()); i < n; i++) {
      const def = G.U.pick(list), a = a0 + rnd(-0.8, 0.8), d = G.Camera.outerRadius() * 0.85 + rnd(0, 60);
      const x = c.obj.x + Math.cos(a) * d, y = c.obj.y + Math.sin(a) * d * 0.9;
      if (!G.Sprites.hovers(def.dex) && !G.World.isFree(x, y, 14)) continue;
      const e = G.Spawner.spawnAt(def, x, y, { tag: c.def.id });
      e.target = c.decoy;
      track(c, e, 'minion');
    }
  }

  // ---------------- boutique ----------------

  /** Chez l'hôte : `uid` achète l'article i avec les pièces de la partie (communes en coop). */
  function buy(c, uid, i) {
    const s = c.def.stock[i], pl = G.Game.player;
    if (!s || !c.obj.pads || c.bought[uid + ':' + i]) return;
    if (pl.coins < s.price) {
      if (uid === myUid()) noMoney(); else G.Coop.broadcast(['xv', 'no', uid]);
      return;
    }
    pl.coins -= s.price;
    const [x, y] = c.obj.pads[i];
    if (s.id === 'item') G.Pickups.drop('item', x, y - 4, G.Items.roll());
    else if (s.id === 'sphere') G.Pickups.drop('sphere', x, y - 4, G.Orbs.roll());
    bought(c, uid, i);
    if (G.Coop.isHost) G.Coop.broadcast(['xv', 'buy', uid, i]);
  }

  /** Sur chaque ordinateur : l'article est vendu ; l'acheteur en profite (soin, changement de cartes). */
  function bought(c, uid, i) {
    c.bought[uid + ':' + i] = 1;
    const s = c.def.stock[i], pad = c.obj.pads && c.obj.pads[i];
    if (pad) G.FX.ring(pad[0], pad[1], 4, 40, '#7ee07a', 0.4, 3);
    if (uid !== myUid() || !s) return;
    const me = G.Game.player;
    G.Audio.sfx('buy');
    G.FX.dmgText(me.x, me.y - me.bodyH - 8, '¡Comprado!', '#7ee07a', true);
    if (s.id === 'heal') me.heal(me.maxHp * (s.heal || 0.5));
    if (s.id === 'reroll') me.rerollBonus = (me.rerollBonus || 0) + 1;
  }

  function noMoney() {
    const me = G.Game.player;
    if (me) G.FX.dmgText(me.x, me.y - me.bodyH - 8, 'Faltan monedas', '#ff8a96', true);
    G.Audio.sfx('error');
  }

  // ---------------- réseau ----------------

  /** Invité : ce que dit l'hôte. */
  function onNet(ev) {
    switch (ev[1]) {
      case 's': {
        const def = BY[ev[2]];
        if (!def) return;
        cur = { def, t: 0, dur: ev[4] || def.dur, ents: [], chief: null, chiefId: 0, obj: ev[3] || {}, sched: [], bought: {}, extra: 0 };
        const M = MECH[def.mech];
        if (M && M.guest) M.guest(cur);
        G.Sprites.preload(dexOf(def));
        announce(cur);
        break;
      }
      case 'u':
        if (!cur) return;
        cur.t = ev[2]; cur.chiefId = ev[3]; cur.extra = ev[4];
        if (cur.def.mech === 'egg' && typeof ev[4] === 'number') cur.obj.hp = ev[4];
        break;
      case 'e': if (cur) finish(!!ev[2], !!ev[3]); break;
      case 'wake': if (cur) wake(cur); break;
      case 'sur': if (cur) surprise(cur); break;
      case 'buy': if (cur) bought(cur, ev[2], ev[3]); break;
      case 'no': if (ev[2] === myUid()) noMoney(); break;
      case 'g': grant(ev[2]); break;
    }
  }

  /** Hôte : un invité demande quelque chose. */
  function onGuest(from, ev) {
    if (ev[1] === 'buy' && cur && cur.def.mech === 'shop' && typeof ev[2] === 'number') buy(cur, from, ev[2] | 0);
  }

  // ---------------- dessin ----------------

  /** Œuf, boutique, cercle et danseurs : triés par Y avec les Pokémon (game.js). */
  function drawables() {
    if (!cur || !cur.obj || cur.obj.x == null || G.Rift.inArena) return [];
    const c = cur, O = c.obj, now = performance.now() / 1000, mech = c.def.mech, out = [];
    if (mech === 'egg') out.push({ y: O.y, draw: ctx => drawEgg(ctx, c, now) });
    if (mech === 'shop') {
      out.push({ y: O.y + 56 - 4000, draw: ctx => drawPads(ctx, c) });
      out.push({ y: O.y, draw: ctx => drawMon(ctx, c, 'keeper', c.def.dex, O.x, O.y, 0, now) });
    }
    if (mech === 'dance') {
      out.push({ y: O.y - 4000, draw: ctx => drawCircle(ctx, c, now) });
      const r = danceR(c) + 16, n = c.def.dancers;
      for (let k = 0; k < n; k++) {
        const a = now * 1.1 + k * TAU / n, x = O.x + Math.cos(a) * r, y = O.y + Math.sin(a) * r * 0.75;
        out.push({ y, draw: ctx => drawMon(ctx, c, 'd' + k, c.def.dex, x, y, a + Math.PI / 2, now) });
      }
    }
    return out;
  }

  function drawMon(ctx, c, key, dex, x, y, face, now) {
    c.anims = c.anims || {};
    let A = c.anims[key];
    if (!A) A = c.anims[key] = { a: new G.Sprites.Animator(dex, 1), t: now };
    A.a.update(Math.min(0.05, now - A.t)); A.t = now;
    A.a.dir = G.Sprites.dirFromAngle(face);
    A.a.loop(key === 'keeper' ? 'Idle' : 'Walk');
    G.Sprites.drawShadow(ctx, dex, x, y, 1);
    A.a.draw(ctx, x, y);
  }

  function drawEgg(ctx, c, now) {
    const O = c.obj, k = (O.hp == null ? 100 : O.hp) / 100, wob = Math.sin(now * (k < 0.4 ? 14 : 5)) * (k < 0.4 ? 2 : 1);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(O.x, O.y, 16, 6, 0, 0, TAU); ctx.fill();
    ctx.translate(O.x + wob, O.y - 18);
    ctx.fillStyle = c.flash > 0 ? '#ffffff' : '#fff6e0';
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 13, 17, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5fbf6a';
    for (const [x, y, r] of [[-5, -6, 4], [6, -2, 3.5], [-2, 7, 4], [7, 9, 2.5]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
    if (k < 0.66) { ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-9, -4); ctx.lineTo(-4, 0); ctx.lineTo(-7, 4); ctx.stroke(); }
    if (k < 0.33) { ctx.beginPath(); ctx.moveTo(10, -8); ctx.lineTo(4, -3); ctx.lineTo(8, 2); ctx.lineTo(3, 6); ctx.stroke(); }
    ctx.restore();
    const w = 40, y = O.y - 44;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(O.x - w / 2, y, w, 4);
    ctx.fillStyle = k > 0.5 ? '#5fe08a' : k > 0.25 ? '#ffd23f' : '#ff5f6d';
    ctx.fillRect(O.x - w / 2, y, w * G.U.clamp(k, 0, 1), 4);
  }

  function drawPads(ctx, c) {
    const me = myUid();
    ctx.save();
    // Tapis sous les articles.
    const P = c.obj.pads, x0 = P[0][0] - 30, x1 = P[P.length - 1][0] + 30, y = P[0][1];
    ctx.fillStyle = 'rgba(126,224,122,.18)'; ctx.strokeStyle = 'rgba(126,224,122,.6)'; ctx.lineWidth = 2;
    G.HUD.roundRect(ctx, x0, y - 24, x1 - x0, 48, 10); ctx.fill(); ctx.stroke();
    c.def.stock.forEach((s, i) => {
      const [x, py] = P[i], sold = !!c.bought[me + ':' + i];
      ctx.globalAlpha = sold ? 0.35 : 1;
      ctx.fillStyle = 'rgba(10,16,28,.75)';
      G.HUD.roundRect(ctx, x - 22, py - 20, 44, 40, 8); ctx.fill();
      G.Icons.draw(ctx, s.icon, Math.round(x - 10), Math.round(py - 17), 20);
      ctx.font = '700 9px Pixelify, monospace'; ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23f'; ctx.fillText(String(s.price), x + 5, py + 14);
      G.Icons.draw(ctx, 'coin', Math.round(x - 14), py + 5, 10);
    });
    // Nom de l'article le plus proche (pour ne pas les superposer).
    const pl = G.Game.player;
    let best = -1, bd = 80 * 80;
    P.forEach(([x, py], i) => { const d = G.U.dist2(pl.x, pl.y, x, py); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) {
      const [x, py] = P[best];
      ctx.globalAlpha = 1; ctx.font = '700 9px Pixelify, monospace'; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(c.def.stock[best].label, x, py - 26);
      ctx.fillStyle = '#e6f6e6'; ctx.fillText(c.def.stock[best].label, x, py - 26);
    }
    ctx.restore();
  }

  function drawCircle(ctx, c, now) {
    const O = c.obj, r = danceR(c), pulse = 0.5 + Math.sin(now * 4) * 0.5;
    ctx.save();
    ctx.globalAlpha = 0.18 + pulse * 0.1;
    ctx.fillStyle = '#ff9ec4';
    ctx.beginPath(); ctx.ellipse(O.x, O.y, r, r * 0.75, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#ffe0f0'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -now * 20;
    ctx.beginPath(); ctx.ellipse(O.x, O.y, r, r * 0.75, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    if (Math.random() < 0.3) G.FX.twinkle(O.x + rnd(-r, r) * 0.7, O.y + rnd(-r, r) * 0.5);
  }

  /** Au-dessus des Pokémon : couronne du chef, marque « R » de la Team Rocket. */
  function drawWorld(ctx) {
    if (!cur || G.Rift.inArena) return;
    const now = performance.now() / 1000;
    const e = cur.chiefId && G.EnemyMgr.get(cur.chiefId);
    if (e && !e.dead) G.Icons.draw(ctx, 'crown', Math.round(e.x - 8), Math.round(e.y - e.bodyH - 30 - Math.abs(Math.sin(now * 3)) * 4), 16);
    if (cur.def.badge) {
      const ids = auth() ? cur.ents.map(r => r.id) : Array.isArray(cur.extra) ? cur.extra : [];
      ctx.save();
      ctx.font = '700 9px Pixelify, monospace'; ctx.textAlign = 'center';
      for (const id of ids) {
        const o = G.EnemyMgr.get(id);
        if (!o || o.dead) continue;
        const x = o.x, y = o.y - o.bodyH - 16;
        ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = '#ffffff'; G.I18n.rawCanvas(ctx, 'fillText', cur.def.badge, x, y + 3);
      }
      ctx.restore();
    }
  }

  /** À l'écran, avant le HUD : la nuit du Minuit des spectres. */
  function drawScreen(ctx, w, h) {
    if (!cur || cur.def.mech !== 'dark' || G.Rift.inArena) return;
    const pl = G.Game.watching || G.Game.player, cam = G.Camera;
    if (!pl) return;
    const k = G.U.clamp(Math.min(cur.t / 2, (cur.dur - cur.t) / 2), 0, 1) * cur.def.dark;
    const sx = (pl.x - cam.left()) * cam.scale, sy = (pl.y - pl.bodyH * 0.5 - cam.top()) * cam.scale;
    const L = cur.def.light * Math.min(1.4, Math.max(0.7, cam.scale / 2));
    const g = ctx.createRadialGradient(sx, sy, L * 0.45, sx, sy, L * 1.35);
    g.addColorStop(0, 'rgba(8,4,24,0)');
    g.addColorStop(1, `rgba(8,4,24,${k.toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /** Nom, temps restant, objectif et flèches vers le chef ou l'objet. */
  function drawHud(ctx, w, h, pl, F) {
    if (!cur || G.Rift.inArena) return;
    const c = cur, def = c.def, col = (def.announce && def.announce.color) || '#ffffff';
    const left = Math.max(0, Math.ceil(c.dur - c.t));
    let goal = G.T(def.goal || '');
    if (def.mech === 'egg' && c.obj.hp != null) goal += ' · ' + Math.round(c.obj.hp) + ' %';
    if (def.mech === 'shop') goal += ' · ' + pl.coins;
    const head = G.T(def.name).toUpperCase() + ' · ' + left + ' s';
    // Écran bas (téléphone couché) : plus haut, pour ne pas passer sous les bannières (30 % de la hauteur).
    const y0 = h < 480 ? (G.EnemyMgr.bossAlive() ? 96 : 76) : 112;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.8)';
    ctx.font = F(800, 12);
    G.I18n.rawCanvas(ctx, 'strokeText', head, w / 2, y0);
    ctx.fillStyle = col; G.I18n.rawCanvas(ctx, 'fillText', head, w / 2, y0);
    if (goal) {
      ctx.font = F(700, 10);
      G.I18n.rawCanvas(ctx, 'strokeText', goal, w / 2, y0 + 14);
      ctx.fillStyle = '#e6ecff'; G.I18n.rawCanvas(ctx, 'fillText', goal, w / 2, y0 + 14);
    }
    ctx.restore();
    const arrow = (x, y, label) => G.Events.edgeArrow(ctx, w, h, G.Camera, x, y, col, label, F);
    const e = c.chiefId && G.EnemyMgr.get(c.chiefId);
    if (e && !e.dead) arrow(e.x, e.y - 10, e.name);
    else if (c.obj && c.obj.x != null) arrow(c.obj.x, c.obj.y - 10, G.T(def.name));
  }

  return {
    reset, update, onNet, onGuest, drawables, drawWorld, drawScreen, drawHud,
    get busy() { return !!cur; },
    /** FORK (systems/landmarks.js : marchand fixe) : lance `id` à (x, y), s'il n'y a rien en cours. → true si lancé. */
    startAt(id, x, y) {
      if (!on() || !auth() || cur || !BY[id] || G.Events.current) return false;
      return start(BY[id], G.Game.player, [x, y]);
    },
    get current() { return cur ? cur.def.id : null; },
    /** Menu debug (F3) : lance cet événement tout de suite (sans les conditions). */
    debugStart(id) {
      if (!auth() || !BY[id]) return false;
      if (cur) finish(false, true);
      const pl = G.Game.player;
      const ok = start(BY[id], pl);
      if (!ok && G.UI) G.UI.toast('Impossible ici (eau, place…)', 1600);
      return ok;
    },
    debugEnd(win) { if (cur && auth()) finish(!!win); },
    _dbg() { return cur && { id: cur.def.id, t: cur.t, ents: cur.ents.length, chief: cur.chiefId, obj: cur.obj, blessed: !!cur.blessed }; }
  };
})();
