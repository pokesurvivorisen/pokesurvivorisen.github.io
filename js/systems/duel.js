/* ============ duel.js — Duel 1 contre 1 entre deux amis ============
 * FORK PokéSurvivor ISEN. Valeurs : js/data/duel.js. Se lance comme une partie de
 * groupe (salle, net.js, coop.js) avec cfg.mode = 'duel'.
 *
 * Comment l'adversaire prend les coups : chez chacun, l'adversaire existe aussi sous
 * forme d'un « ennemi » invisible (proxy, enemy.pvp) collé à son Pokémon. Toutes les
 * attaques du jeu le visent et le touchent comme un ennemi normal ; le dégât calculé
 * (avec ses types et ses défenses) est envoyé à l'adversaire, qui l'encaisse sur son
 * Pokémon (player.hurt(d, null, true) : sans compter ses défenses deux fois).
 *
 * Qui décide quoi : chacun gère sa vie et dit quand il est K.O. ; l'hôte compte les
 * manches, le temps, et fait apparaître les boosts (le premier qui touche un boost le
 * demande à l'hôte, qui l'attribue).
 *
 * Messages { k: 'duel', e: [...] } :
 *   ['h', dégâts]            tu as touché l'autre
 *   ['ko']                   je suis K.O.
 *   ['r', scores, manche]    (hôte) nouvelle manche après une pause
 *   ['o', gagnant, scores]   (hôte) fin du duel
 *   ['bs', id, type, x, y]   (hôte) un boost apparaît · ['bt', id] je le prends
 *   ['bg', id, uid]          (hôte) le boost id est pour uid
 */
G.Duel = (() => {
  const D = G.DUEL;
  let active = false, host = false, me = null, foe = null, pl = null, proxy = null;
  let arena = null, score = {}, round = 1, phase = 'idle', phaseT = 0, roundT = 0;
  let boosts = [], boostT = 0, nextBoost = 1, sentKo = false, outHit = 0, winner = null, gone = 0;
  const names = {};

  // ---------------- règles (data/duel.js : rules, réglées par l'hôte dans la salle) ----------------

  /** Les règles par défaut : { moves, group, lvl, hp, spd, dmg, cd, wins, time }. */
  function rulesDefault() { const o = {}; for (const r of D.rules) o[r.id] = r.def; return o; }
  /** Règles reçues (de l'hôte, du réseau) ramenées dans leurs bornes ; ce qui manque : par défaut. */
  function clampRules(src) {
    const o = rulesDefault();
    for (const r of D.rules) {
      const v = src && +src[r.id];
      if (Number.isFinite(v)) o[r.id] = Math.min(r.max, Math.max(r.min, Math.round(v / r.step) * r.step));
    }
    return o;
  }
  let R = rulesDefault();

  // ---------------- attaques choisies (dans la salle) ----------------

  const LKEY = dex => 'ps.duel.' + dex;
  /** Attaques que le Pokémon peut emporter (comme ses cartes de niveau). */
  function poolOf(dex) {
    const mon = G.Mons.monFor(dex);
    return G.Moves.poolFor(mon).filter(id => G.Moves.BY_ID[id]);
  }
  function loadout(dex, max = D.maxMoves) {
    const pool = poolOf(dex);
    let ids = [];
    try { ids = JSON.parse(localStorage.getItem(LKEY(dex)) || '[]'); } catch (e) { ids = []; }
    ids = (Array.isArray(ids) ? ids : []).filter(id => pool.includes(id)).slice(0, max);
    if (!ids.length) {
      const first = G.startMoveOf(dex);
      ids = [first, ...pool.filter(id => id !== first && G.Moves.BY_ID[id].kind !== 'buff')].slice(0, max);
    }
    return ids;
  }
  function setLoadout(dex, ids) { try { localStorage.setItem(LKEY(dex), JSON.stringify(ids.slice(0, D.maxMoves))); } catch (e) { /* sin almacenamiento */ } }

  // ---------------- arranque ----------------

  function reset() { active = false; phase = 'idle'; boosts = []; proxy = null; G.UI.hide('scr-duel-over'); }

  /** @param cfg  { seed, host, members, mode: 'duel', arena: { tx, ty, r, type } } */
  function begin(cfg, player) {
    active = true; pl = player; me = G.Net.uid; host = me === cfg.host;
    const other = cfg.members.find(m => m.uid !== me);
    foe = other.uid;
    for (const m of cfg.members) names[m.uid] = m.uid === me ? G.T('Tú') : m.name;
    score = { [me]: 0, [foe]: 0 }; round = 1; winner = null; boosts = []; boostT = D.boostFirst; outHit = 0;
    arena = cfg.arena;
    const ts = G.World.TS;
    arena.x = arena.tx * ts + ts / 2; arena.y = arena.ty * ts + ts / 2;
    G.World.setArena({ tx: arena.tx, ty: arena.ty, r: arena.r, type: arena.type });
    G.World.setBiome(G.Tiles.arenaBiome(arena.type), true);
    // FORK : les règles de l'hôte (data/duel.js : rules) ; un ancien hôte n'envoyait que moveLevel.
    R = clampRules(cfg.rules || { lvl: cfg.moveLevel });
    // Tes attaques : celles choisies (au plus R.moves), au niveau des règles ; liées par groupes
    // de R.group (lancées ensemble, comme une fusion) ; puis vie, vitesse, dégâts et recharge.
    pl.moves = []; pl.slots = []; pl.active = 0;
    pl.maxMoves = Math.max(pl.maxMoves, R.moves);
    for (const id of loadout(pl.dex, R.moves)) {
      pl.addMove(id);
      const m = pl.moves.find(x => x.id === id);
      while (m && m.lvl < R.lvl && G.Moves.levelUp(m)) { /* sube */ }
    }
    if (R.group > 1) {
      const all = pl.slots.map(s => s[0]);
      pl.slots = [];
      for (let i = 0; i < all.length; i += R.group) pl.slots.push(all.slice(i, i + R.group));
      pl.active = 0;
    }
    pl.maxHp = Math.round(pl.maxHp * R.hp);
    pl.spdMul *= R.spd; pl.atkMul *= R.dmg; pl.cdMul *= R.cd;
    // L'adversaire, côté attaques : un ennemi invisible qui suit son Pokémon.
    const foePl = foeP();
    if (foePl) foePl.revLabel = 'K.O.';          // pas de « reste à côté » : en duel, on ne relève pas l'autre
    proxy = new G.Enemy({ dex: other.dex, name: other.name, hp: 1e9, spd: 0, dmg: 0, xp: 0, behavior: 'pvp' },
                        foePl ? foePl.x : arena.x, foePl ? foePl.y : arena.y, { hp: 1, spd: 1, dmg: 1 });
    proxy.pvp = foe;
    G.EnemyMgr.add(proxy);
    startRound();
  }

  const foeP = () => G.Coop.puppets().find(p => p.uid === foe) || null;

  /** Point libre près de (dx, dy) tuiles du centre de l'arène. */
  function spot(dx, dy) {
    const ts = G.World.TS, x0 = arena.x + dx * ts, y0 = arena.y + dy * ts;
    for (let r = 0; r < 300; r += 16) for (let a = 0; a < 6.28; a += 0.6) {
      const x = x0 + Math.cos(a) * r, y = y0 + Math.sin(a) * r;
      if (G.World.isFree(x, y, 16)) return [x, y];
    }
    return [x0, y0];
  }

  function startRound() {
    phase = 'count'; phaseT = D.countdown; roundT = 0; sentKo = false;
    G.Projectiles.clear(); G.Combat.clearFields();
    if (pl.dead) pl.revive(1);
    pl.hp = pl.maxHp; pl.invuln = 0;
    if (pl.power) { pl.power.def.off(pl); pl.power = null; }
    // L'hôte au sud, l'invité au nord, face à face.
    const [x, y] = spot(0, host ? arena.r - 5 : -(arena.r - 5));
    pl.x = x; pl.y = y;
    G.Camera.x = x; G.Camera.y = y;
    if (host) { boosts = []; boostT = D.boostFirst; }
    G.Spawner.say(G.I18n.f('Ronda {x}', round), 2, true);
  }

  // ---------------- réseau ----------------

  function send(e) {
    const msg = { k: 'duel', e };
    if (host) G.Net.send(foe, msg); else G.Net.toHost(msg);
  }

  G.Net.on((from, msg) => {
    if (!active || !msg || msg.k !== 'duel' || from !== foe) return;
    const e = msg.e;
    switch (e[0]) {
      case 'h': if (phase === 'fight' && !pl.dead) pl.hurt(+e[1] || 0, null, true); break;
      case 'ko': if (host) ko(foe); break;
      case 'r': score = toScore(e[1]); round = e[2]; pause(); break;
      case 'o': finish(who(e[1]), toScore(e[2])); break;
      case 'bs': boosts.push({ id: e[1], kind: e[2], x: e[3], y: e[4], t: 0 }); break;
      case 'bt': if (host) grant(foe, e[1]); break;
      case 'bg': got(e[1], who(e[2])); break;
    }
  });
  // Les scores voyagent comme [hôte, invité], et un joueur comme 'h' (hôte) ou 'g' (invité).
  const who = c => ((c === 'h') === host ? me : foe);
  const scoreArr = () => (host ? [score[me], score[foe]] : [score[foe], score[me]]);
  const toScore = a => (host ? { [me]: a[0], [foe]: a[1] } : { [foe]: a[0], [me]: a[1] });

  /** Un de nos coups a touché le proxy (enemy.js) : on l'envoie à l'adversaire. */
  function hit(e, d) { if (phase === 'fight') outHit += d; }

  // ---------------- manches (l'hôte compte) ----------------

  function ko(loser) {
    if (phase !== 'fight') return;
    const win = loser === me ? foe : me;
    score[win]++;
    if (score[win] >= R.wins) { send(['o', win === me ? 'h' : 'g', scoreArr()]); finish(win, score); return; }
    round++;
    send(['r', scoreArr(), round]);
    pause();
  }
  function pause() { phase = 'ko'; phaseT = D.koPause; G.Audio.sfx('boss'); }

  // ---------------- boosts ----------------

  function spawnBoost() {
    const tot = D.boosts.reduce((a, b) => a + b.weight, 0);
    let r = Math.random() * tot, def = D.boosts[0];
    for (const b of D.boosts) { r -= b.weight; if (r <= 0) { def = b; break; } }
    const a = Math.random() * 6.2832, dist = Math.random() * (arena.r - 3) * G.World.TS;
    const [x, y] = [arena.x + Math.cos(a) * dist, arena.y + Math.sin(a) * dist];
    if (!G.World.isFree(x, y, 14)) return;
    const b = { id: nextBoost++, kind: def.id, x: Math.round(x), y: Math.round(y), t: 0 };
    boosts.push(b);
    send(['bs', b.id, b.kind, b.x, b.y]);
  }
  function grant(uid, id) {
    if (!boosts.some(b => b.id === id)) return;
    send(['bg', id, uid === me ? 'h' : 'g']);
    got(id, uid);
  }
  function got(id, uid) {
    const b = boosts.find(q => q.id === id);
    boosts = boosts.filter(q => q.id !== id);
    if (!b || uid !== me) return;
    const def = D.boosts.find(q => q.id === b.kind);
    if (!def) return;
    if (def.heal) pl.heal(pl.maxHp * def.heal);
    if (def.power) { const p = G.Interact.POWERS.find(q => q.id === def.power); if (p) pl.addPower(p, D.boostTime); }
    G.FX.ring(pl.x, pl.y, 8, 70, def.color, 0.5, 4);
    G.Audio.sfx('confirm');
  }

  // ---------------- cada fotograma ----------------

  function update(dt) {
    if (!active) return;
    const fp = foeP();
    // L'adversaire a quitté (ou perdu la connexion) : le duel s'arrête.
    if (!fp && phase !== 'over') {
      if ((gone += dt) > 1.5) { G.UI.toast(G.T('El duelo se ha interrumpido.'), 3500); G.Game.duelExit(); }
      return;
    }
    gone = 0;
    if (proxy && fp) { proxy.x = fp.x; proxy.y = fp.y; proxy.dead = !!fp.dead || phase !== 'fight'; proxy.hp = 1e9; }
    if (outHit > 0) { send(['h', Math.round(outHit)]); outHit = 0; }
    for (const b of boosts) b.t += dt;

    if (phase === 'count' && (phaseT -= dt) <= 0) { phase = 'fight'; G.Audio.sfx('surge'); G.Spawner.say('¡A luchar!', 1.2, true); }
    else if (phase === 'ko' && (phaseT -= dt) <= 0) startRound();
    else if (phase === 'fight') {
      roundT += dt;
      if (pl.dead && !sentKo) { sentKo = true; if (host) ko(me); else send(['ko']); }
      // Boosts : on prend celui qu'on touche (l'hôte tranche).
      for (const b of boosts) {
        if (b.asked || pl.dead || G.U.dist2(pl.x, pl.y, b.x, b.y) > 30 * 30) continue;
        b.asked = true;
        if (host) grant(me, b.id); else send(['bt', b.id]);
      }
      if (host) {
        if ((boostT -= dt) <= 0) { boostT = D.boostEvery; if (boosts.length < D.boostMax) spawnBoost(); }
        // Temps écoulé : celui qui a le plus de vie (en %) gagne la manche.
        if (roundT >= R.time && fp) ko(pl.hp / pl.maxHp >= (fp.hp || 0) / (fp.maxHp || 1) ? foe : me);
      }
    }
  }

  /** Pendant le décompte et les pauses, on ne bouge pas. */
  const frozen = () => active && phase !== 'fight';

  // ---------------- fin ----------------

  function finish(win, sc) {
    if (phase === 'over') return;
    phase = 'over'; winner = win; score = sc;
    const s = G.DB.save, iWin = win === me;
    const coins = iWin ? D.reward.win : D.reward.lose;
    if (s) {
      s.coins += coins;
      s.stats.duels = (s.stats.duels || 0) + 1;
      if (iWin) s.stats.duelWins = (s.stats.duelWins || 0) + 1;
      G.DB.commit(true);
    }
    G.Audio.sfx(iWin ? 'legend' : 'gameover');
    const $ = G.UI.$;
    $('duel-title').textContent = G.T(iWin ? '¡Victoria!' : 'Derrota');
    $('duel-title').className = iWin ? 'gold' : 'bad';
    $('duel-score').textContent = `${names[me]} ${score[me]} – ${score[foe]} ${names[foe]}`;
    $('duel-reward').innerHTML = `<span class="coin"></span> +${coins.toLocaleString(G.I18n.locale)}`;
    $('scr-duel-over').classList.remove('hidden');
  }

  function end() { active = false; phase = 'idle'; boosts = []; proxy = null; G.UI.hide('scr-duel-over'); G.World.setArena(null); }

  // ---------------- dibujo ----------------

  /** Boosts au sol, triés par Y avec le reste (game.js). */
  function drawables() {
    return boosts.map(b => ({ y: b.y, draw(ctx) {
      const def = D.boosts.find(q => q.id === b.kind) || D.boosts[0], bob = Math.sin(b.t * 4) * 4;
      ctx.save();
      ctx.globalAlpha = 0.35 + Math.sin(b.t * 5) * 0.1;
      ctx.fillStyle = def.color; ctx.beginPath(); ctx.ellipse(b.x, b.y, 18, 7, 0, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1;
      G.Icons.draw(ctx, def.icon, b.x - 14, b.y - 36 + bob, 28);
      ctx.restore();
    } }));
  }

  function drawHud(ctx, w, h) {
    if (!active) return;
    ctx.save();
    ctx.textAlign = 'center';
    // Tableau des scores
    const txt = `${names[me]}  ${score[me]} – ${score[foe]}  ${names[foe]}`;
    ctx.font = '700 22px Pixelify, monospace';
    const tw = ctx.measureText(txt).width + 40;
    ctx.fillStyle = 'rgba(10,20,48,.8)'; ctx.fillRect(w / 2 - tw / 2, 78, tw, 34);
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.strokeRect(w / 2 - tw / 2, 78, tw, 34);
    ctx.fillStyle = '#ffffff'; ctx.fillText(txt, w / 2, 102);
    if (phase === 'fight') {
      const left = Math.max(0, Math.ceil(R.time - roundT));
      ctx.font = '700 16px Pixelify, monospace'; ctx.fillStyle = left <= 10 ? '#ff6b7a' : '#cfe0ff';
      ctx.fillText(G.I18n.f('Ronda {x}', round) + ' · ' + left + ' s', w / 2, 132);
    }
    if (phase === 'count') {
      ctx.font = '700 96px Pixelify, monospace'; ctx.lineWidth = 10; ctx.strokeStyle = '#1b1528';
      const n = String(Math.max(1, Math.ceil(phaseT)));
      ctx.strokeText(n, w / 2, h / 2); ctx.fillStyle = '#ffe066'; ctx.fillText(n, w / 2, h / 2);
    } else if (phase === 'ko') {
      ctx.font = '700 80px Pixelify, monospace'; ctx.lineWidth = 10; ctx.strokeStyle = '#1b1528';
      ctx.strokeText('K.O.', w / 2, h / 2); ctx.fillStyle = '#ff5f6d'; ctx.fillText('K.O.', w / 2, h / 2);
    }
    ctx.restore();
  }

  return { reset, begin, update, hit, end, drawables, drawHud, loadout, setLoadout, poolOf, rulesDefault, clampRules,
           get active() { return active; }, get frozen() { return frozen(); }, get phase() { return phase; },
           get score() { return score; }, get boosts() { return boosts.map(b => ({ id: b.id, kind: b.kind, x: b.x, y: b.y })); } };
})();
