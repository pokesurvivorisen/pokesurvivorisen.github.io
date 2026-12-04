/* ============ battle.js — Combat au tour par tour (moteur) ============
 * FORK PokéSurvivor ISEN. Valeurs : js/data/battle.js ; stats et attaques : js/data/battle-dex.js.
 * Écran et réseau : js/ui/battle-ui.js.
 *
 * Le moteur ne dessine rien et ne parle pas au réseau : il prend un état (un objet simple,
 * qu'on peut envoyer tel quel à l'autre joueur) et les choix des deux camps, fait le tour
 * et rend la liste de ce qui s'est passé (les « évènements »), que l'écran joue ensuite.
 * Contre un ami, seul l'hôte fait tourner le moteur et envoie l'état et les évènements :
 * les deux écrans voient donc exactement le même combat. Le hasard vient de state.seed
 * (pas de Math.random) : un même état et les mêmes choix donnent le même tour.
 *
 * Camps : 0 et 1 (0 = l'hôte, ou toi contre le bot). Phases (state.phase) :
 *   choose   chaque camp choisit (attaque, changement, objet)
 *   pivot    un camp choisit qui remplace son Pokémon au milieu du tour (Demi-Tour)
 *   replace  fin du tour : un camp (ou les deux) envoie un Pokémon à la place d'un K.O.
 *   over     fini (state.winner : 0, 1, ou −1 si les deux tombent ensemble)
 * state.need[c] dit si le camp c doit choisir. Choix : { t: 'move', i } · { t: 'switch', i } ·
 * { t: 'item', id, i } (i = place dans l'équipe).
 *
 * Évènements (tableaux) : ['msg', clé, ...args] (clé = phrase espagnole avec des {x} ; un
 * argument { m: [camp, place] } est un Pokémon, { mv: id } une attaque, { it: id } un objet,
 * { tr: camp } un dresseur) · ['start'] · ['in', camp, place, infos] · ['out', camp] ·
 * ['anim', camp, attaque] · ['hit', camp, place, pv, eff, crit] · ['hp', camp, place, pv] ·
 * ['status', camp, place, statut] · ['stat', camp, stat, crans] · ['faint', camp] ·
 * ['sub', camp, 0|1] · ['charge', camp] · ['weather', id|null] · ['end', gagnant]
 */
G.Battle = (() => {
  const B = G.BATTLE;
  const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const NAT = { pa: 'atk', sa: 'spa', df: 'def', sd: 'spd', spd: 'spe' };   // natures du jeu -> stats du combat
  const AIL = { burn: 'brn', paralysis: 'par', poison: 'psn', sleep: 'slp', freeze: 'frz' };
  const STAT_NAME = { atk: 'Ataque', def: 'Defensa', spa: 'Ataque Especial', spd: 'Defensa Especial',
                      spe: 'Velocidad', acc: 'Precisión', eva: 'Evasión' };

  // ---------------- hasard (dans l'état, pour que l'hôte et les tests le rejouent) ----------------
  function rnd(st) {
    let t = (st.seed = (st.seed + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rint = (st, a, b) => a + Math.floor(rnd(st) * (b - a + 1));

  // ---------------- données ----------------
  const MD = {};
  /** Une attaque : valeurs de PokeAPI + corrections (G.BATTLE.fix) + type du jeu. */
  function move(id) {
    if (MD[id]) return MD[id];
    const def = G.Moves && G.Moves.BY_ID[id];
    const d = (G.BATTLE_MOVES && G.BATTLE_MOVES[id]) || { p: 40, a: 100, pp: 10, c: 's' };
    return (MD[id] = Object.assign({ id, type: def ? def.type : 'normal' }, d, B.fix[id] || {}));
  }
  const STRUGGLE = { id: 'struggle', type: null, p: B.struggle, a: 0, pp: 1, c: 'p', struggle: 1 };
  const canFight = id => !!(G.Moves.BY_ID[id] && G.BATTLE_MOVES[id]);

  /** Multiplicateur de type des vrais jeux (×2, ×0,5, ×0), sans l'adoucissement du survivor. */
  function typeMul(atk, defTypes) {
    const row = atk && G.Types.CHART[atk];
    if (!row) return 1;
    let m = 1;
    for (const t of defTypes) if (row[t] != null) m *= row[t];
    return m;
  }

  /** Les attaques que ce Pokémon peut emporter (celles qu'il a dans le jeu, avec leurs données). */
  function poolOf(dex) {
    const mon = G.Mons ? G.Mons.monFor(dex) : G.DEX_BY[dex];
    return G.Moves.poolFor(mon).filter(canFight);
  }

  /** 4 bonnes attaques pour ce Pokémon : la plus forte de son type, puis de quoi toucher les autres. */
  function autoMoves(dex, st, pool) {
    const p = G.DEX_BY[dex];
    pool = (pool || poolOf(dex)).filter(canFight);
    const val = id => {
      const m = move(id);
      if (m.c === 't') return 0;
      const pw = m.fixed ? 70 : m.p || 60;
      const side = p ? (m.c === 'p' ? (G.BATTLE_BASE[dex] || [])[1] : (G.BATTLE_BASE[dex] || [])[3]) || 80 : 80;
      return pw * (m.a ? m.a / 100 : 1) * (p && p.types.includes(m.type) ? B.stab : 1) * (side / 100) * (m.recharge ? 0.6 : 1) * (m.charge ? 0.6 : 1);
    };
    const dmg = pool.filter(id => move(id).c !== 't').sort((a, b) => val(b) - val(a));
    const out = [];
    const types = new Set();
    for (const id of dmg) {
      if (out.length >= B.movesMax) break;
      const t = move(id).type;
      if (types.has(t) && dmg.some(x => !types.has(move(x).type) && !out.includes(x))) continue;
      out.push(id); types.add(t);
    }
    const stat = pool.filter(id => move(id).c === 't' && !move(id).weather);
    if (st && stat.length && rnd(st) < B.bot.statusMove) {
      const id = stat[Math.floor(rnd(st) * stat.length)];
      if (out.length >= B.movesMax) out[out.length - 1] = id; else out.push(id);
    }
    for (const id of dmg) if (out.length < B.movesMax && !out.includes(id)) out.push(id);
    return out.slice(0, B.movesMax);
  }

  // ---------------- création ----------------
  function freshVol() {
    return { b: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 }, conf: 0, trap: 0, trapMove: null,
             rech: 0, charge: -1, ramp: 0, rampMove: -1, sub: 0, ring: 0, flinch: 0, moved: false, last: null };
  }

  /** Un Pokémon de combat. spec : { d: n° Pokédex, m: [attaques], n: nature, s: shiny } */
  function makeMon(spec) {
    const p = G.DEX_BY[spec.d], base = G.BATTLE_BASE[spec.d];
    if (!p || !base) return null;
    const L = B.level, nat = B.natures && G.NATURE_BY && G.NATURE_BY[spec.n];
    const ev = Math.floor(B.ev / 4), st = {};
    st.hp = base[0] === 1 ? 1 : Math.floor((2 * base[0] + B.iv + ev) * L / 100) + L + 10;
    for (let i = 1; i < 6; i++) {
      const k = STATS[i];
      let v = Math.floor((2 * base[i] + B.iv + ev) * L / 100) + 5;
      if (nat && NAT[nat.up] === k) v = Math.floor(v * 1.1);
      if (nat && NAT[nat.down] === k) v = Math.floor(v * 0.9);
      st[k] = v;
    }
    let ids = (spec.m || []).filter(canFight).filter((id, i, a) => a.indexOf(id) === i).slice(0, B.movesMax);
    if (!ids.length) ids = autoMoves(spec.d);
    if (!ids.length) ids = ['tackle'];
    return { dex: p.dex, name: p.name, types: p.types.slice(), lvl: L, nat: nat ? nat.id : '', shiny: !!spec.s, st,
             hp: st.hp, moves: ids.map(id => ({ id, pp: move(id).pp, max: move(id).pp })),
             status: null, slp: 0, toxN: 0, v: freshVol() };
  }

  /**
   * Un nouveau combat. a, b : { name, bot, mons: [spec...] } ; seed : un entier.
   * Rend l'état, en phase « start » : begin(state) envoie les premiers Pokémon.
   */
  function create(a, b, seed) {
    const side = sp => ({
      name: String(sp.name || '?').slice(0, 16), bot: !!sp.bot,
      team: sp.mons.map(makeMon).filter(Boolean).slice(0, B.teamMax),
      act: 0, bag: Object.fromEntries(B.bag.map(it => [it.id, it.n])), spikes: 0, tspikes: 0
    });
    const st = { v: 1, turn: 0, phase: 'start', need: [false, false], seed: (seed >>> 0) || 1, weather: null,
                 winner: null, queue: [], wait: -1, sides: [side(a), side(b)] };
    for (const s of st.sides) if (!s.team.length) s.team.push(makeMon({ d: 25, m: [] }));
    return st;
  }

  const active = (st, c) => st.sides[c].team[st.sides[c].act];
  const healthy = (st, c) => st.sides[c].team.some(m => m.hp > 0);
  const bench = (st, c) => st.sides[c].team.map((m, i) => i).filter(i => i !== st.sides[c].act && st.sides[c].team[i].hp > 0);
  const M = (c, i) => ({ m: [c, i] });
  const ref = (st, c) => M(c, st.sides[c].act);

  /** Infos publiques d'un Pokémon (pour l'écran). */
  const pub = m => ({ dex: m.dex, name: m.name, shiny: m.shiny, lvl: m.lvl, hp: m.hp, max: m.st.hp, status: m.status, types: m.types });

  function begin(st) {
    const ev = [['start']];
    for (const c of [1, 0]) sendIn(st, c, 0, ev, true);
    st.phase = 'choose'; st.turn = 1; st.need = [true, true];
    return ev;
  }

  // ---------------- stats ----------------
  const stage = n => (n >= 0 ? (2 + n) / 2 : 2 / (2 - n));
  const accStage = n => (n >= 0 ? (3 + n) / 3 : 3 / (3 - n));
  function stat(m, k, crit, attacking) {
    let n = m.v.b[k] || 0;
    if (crit) n = attacking ? Math.max(0, n) : Math.min(0, n);
    let v = Math.floor(m.st[k] * stage(n));
    if (k === 'spe' && m.status === 'par') v = Math.floor(v * B.paraSpeed);
    return Math.max(1, v);
  }

  /** Puissance réelle (attaques qui dépendent des PV, des vitesses...). */
  function power(st, m, u, t, roll) {
    if (m.magnitude) {
      const r = roll ? rnd(st) * 100 : 50;
      return r < 5 ? 10 : r < 15 ? 30 : r < 35 ? 50 : r < 65 ? 70 : r < 85 ? 90 : r < 95 ? 110 : 150;
    }
    if (m.gyro) return Math.min(150, Math.floor(25 * stat(t, 'spe') / stat(u, 'spe')) + 1);
    if (m.electro) { const r = stat(u, 'spe') / stat(t, 'spe'); return r >= 4 ? 150 : r >= 3 ? 120 : r >= 2 ? 80 : r >= 1 ? 60 : 40; }
    if (m.crush) return Math.max(1, Math.floor(120 * t.hp / t.st.hp));
    if (m.hpScale) return Math.max(1, Math.floor(m.p * u.hp / u.st.hp));
    if (m.hex && t.status) return m.p * 2;
    return m.p;
  }

  /**
   * Les dégâts (formule des jeux, 4ᵉ génération). opts.avg : sans hasard (pour le bot).
   * → { dmg, eff, crit }
   */
  function damage(st, u, t, m, opts = {}) {
    const eff = m.struggle || m.self === 'conf' ? 1 : typeMul(m.type, t.types);
    if (!eff) return { dmg: 0, eff: 0, crit: false };
    if (m.fixed) return { dmg: m.fixed === 'level' ? u.lvl : m.fixed, eff: 1, crit: false };
    if (m.halfHp) return { dmg: Math.max(1, Math.floor(t.hp / 2)), eff: 1, crit: false };
    const phys = m.c === 'p';
    const cr = Math.min(B.critChance.length - 1, m.cr || 0);
    const crit = !opts.avg && !m.self && rnd(st) < B.critChance[cr];
    const A = stat(u, phys ? 'atk' : 'spa', crit, true);
    const D = stat(t, phys || m.physDef ? 'def' : 'spd', crit, false);
    const P = power(st, m, u, t, !opts.avg);
    let d = Math.floor(Math.floor(Math.floor(2 * u.lvl / 5 + 2) * P * A / D) / 50);
    if (phys && u.status === 'brn') d = Math.floor(d * B.burnAtk);
    d += 2;
    if (crit) d = Math.floor(d * B.critMul);
    const r = opts.avg ? (B.random[0] + B.random[1]) / 2 : rint(st, B.random[0], B.random[1]);
    d = Math.floor(d * r / 100);
    if (m.type && u.types.includes(m.type)) d = Math.floor(d * B.stab);
    d = Math.floor(d * eff);
    return { dmg: Math.max(1, d), eff, crit };
  }

  // ---------------- PV, statuts, stats ----------------
  function setHp(st, c, i, hp, ev) {
    const m = st.sides[c].team[i];
    m.hp = Math.max(0, Math.min(m.st.hp, Math.round(hp)));
    ev.push(['hp', c, i, m.hp]);
  }

  function faintCheck(st, c, ev) {
    const m = active(st, c);
    if (m.hp > 0 || m.fainted) return false;
    m.fainted = true;
    m.status = null;
    ev.push(['faint', c]);
    ev.push(['msg', '¡{x} se debilitó!', ref(st, c)]);
    return true;
  }

  /** Essaie d'infliger un statut (brn, par, psn, tox, slp, frz). quiet : sans message d'échec. */
  function tryStatus(st, c, s, ev, quiet, src) {
    const m = active(st, c);
    if (m.hp <= 0) return false;
    if (src !== c && m.v.sub) { if (!quiet) ev.push(['msg', '¡Pero falló!']); return false; }
    if (m.status) {
      if (!quiet) ev.push(['msg', m.status === s ? STATUS_ALREADY[s] : '¡Pero falló!', ref(st, c)]);
      return false;
    }
    if ((B.immune[s] || []).some(t => m.types.includes(t))) {
      if (!quiet) ev.push(['msg', 'No afecta a {x}…', ref(st, c)]);
      return false;
    }
    m.status = s;
    if (s === 'slp') m.slp = rint(st, B.sleep[0], B.sleep[1]) + 1;
    if (s === 'tox') m.toxN = 0;
    ev.push(['status', c, st.sides[c].act, s]);
    ev.push(['msg', STATUS_GOT[s], ref(st, c)]);
    return true;
  }
  const STATUS_GOT = {
    brn: '¡{x} se ha quemado!', par: '¡{x} está paralizado! Quizás no pueda moverse.', psn: '¡{x} ha sido envenenado!',
    tox: '¡{x} ha sido gravemente envenenado!', slp: '¡{x} se ha dormido!', frz: '¡{x} se ha congelado!'
  };
  const STATUS_ALREADY = {
    brn: '¡{x} ya está quemado!', par: '¡{x} ya está paralizado!', psn: '¡{x} ya está envenenado!',
    tox: '¡{x} ya está envenenado!', slp: '¡{x} ya está dormido!', frz: '¡{x} ya está congelado!'
  };

  function confuse(st, c, ev, quiet) {
    const m = active(st, c);
    if (m.hp <= 0) return;
    if (m.v.conf) { if (!quiet) ev.push(['msg', '¡{x} ya está confuso!', ref(st, c)]); return; }
    m.v.conf = rint(st, B.confTurns[0], B.confTurns[1]);
    ev.push(['msg', '¡{x} está confuso!', ref(st, c)]);
  }

  /** Change des crans de stats. Rend vrai si quelque chose a changé. */
  function boost(st, c, k, n, ev, quiet) {
    const m = active(st, c);
    if (m.hp <= 0) return false;
    const was = m.v.b[k];
    m.v.b[k] = Math.max(-B.stageMax, Math.min(B.stageMax, was + n));
    const d = m.v.b[k] - was;
    if (!d) {
      if (!quiet) ev.push(['msg', n > 0 ? '¡{x} no puede subir más su {x}!' : '¡{x} no puede bajar más su {x}!', ref(st, c), STAT_NAME[k]]);
      return false;
    }
    ev.push(['stat', c, k, d]);
    ev.push(['msg', d >= 2 ? '¡{x} ve subir mucho su {x}!' : d > 0 ? '¡{x} ve subir su {x}!' : d <= -2 ? '¡{x} ve bajar mucho su {x}!' : '¡{x} ve bajar su {x}!', ref(st, c), STAT_NAME[k]]);
    return true;
  }

  // ---------------- entrer / sortir ----------------
  /** Envoie la place i du camp c. first : sans retour du précédent ni pièges (début, remplacement d'un K.O.). */
  function sendIn(st, c, i, ev, first) {
    const s = st.sides[c];
    const old = s.team[s.act];
    if (!first && old) {
      old.v = freshVol();
      if (old.status === 'tox') old.toxN = 0;
      if (old.hp > 0) ev.push(['out', c]);
    }
    s.act = i;
    const m = s.team[i];
    m.v = freshVol();
    m.fainted = m.hp <= 0;
    ev.push(['in', c, i, pub(m)]);
    if (!first) entryHazards(st, c, ev);
  }

  // ---------------- choix possibles ----------------
  /** Ce que le camp c peut faire maintenant : { locked, moves[], struggle, trapped, switch[], items } */
  function legal(st, c) {
    const s = st.sides[c], u = active(st, c);
    const locked = u.hp > 0 && (u.v.rech > 0 || u.v.charge >= 0 || u.v.ramp > 0);
    const moves = u.moves.map(m => m.pp > 0);
    const trapped = st.phase === 'choose' && u.hp > 0 && u.v.trap > 0;
    const sw = s.team.map((m, i) => i !== s.act && m.hp > 0 && !trapped);
    return { locked, moves, struggle: !moves.some(Boolean), trapped, switch: sw, items: Object.assign({}, s.bag) };
  }

  /** Un objet du Sac peut-il servir sur ce Pokémon ? */
  function itemOk(st, c, id, i) {
    const it = B.bag.find(x => x.id === id), m = st.sides[c].team[i];
    if (!it || !m || !(st.sides[c].bag[id] > 0)) return false;
    if (it.revive) return m.hp <= 0;
    if (m.hp <= 0) return false;
    if (it.heal) return m.hp < m.st.hp;
    if (it.cure) return !!m.status || (i === st.sides[c].act && m.v.conf > 0);
    return false;
  }

  /** Remet un choix dans les règles (un choix impossible devient l'attaque possible la plus simple). */
  function normalize(st, c, a) {
    const L = legal(st, c), u = active(st, c);
    if (L.locked) return { t: 'move', i: u.v.charge >= 0 ? u.v.charge : u.v.ramp > 0 ? u.v.rampMove : -2 };
    if (a && a.t === 'switch' && L.switch[a.i]) return { t: 'switch', i: a.i };
    if (a && a.t === 'item' && itemOk(st, c, a.id, a.i)) return { t: 'item', id: a.id, i: a.i };
    if (L.struggle) return { t: 'move', i: -1 };
    if (a && a.t === 'move' && L.moves[a.i]) return { t: 'move', i: a.i };
    return { t: 'move', i: L.moves.indexOf(true) };
  }

  // ---------------- le tour ----------------
  /**
   * Fait avancer le combat avec les choix `acts` ([camp 0, camp 1], null pour un camp qui
   * n'a pas à choisir). Rend les évènements.
   */
  function step(st, acts) {
    const ev = [];
    if (st.phase === 'over') return ev;
    if (st.phase === 'choose') {
      for (const c of [0, 1]) { const m = active(st, c); m.v.moved = false; m.v.flinch = 0; m.v.last = null; }
      const q = [];
      for (const c of [0, 1]) {
        const a = normalize(st, c, acts[c]);
        const u = active(st, c);
        const pri = a.t === 'move' ? (a.i >= 0 ? move(u.moves[a.i].id).pr || 0 : 0) : 7;
        q.push({ c, a, pri, spe: stat(u, 'spe'), tie: rnd(st) });
        if (a.t === 'move') u.v.last = a.i >= 0 ? move(u.moves[a.i].id) : u.v.rech ? null : STRUGGLE;
      }
      q.sort((x, y) => y.pri - x.pri || y.spe - x.spe || x.tie - y.tie);
      st.queue = q.map(e => ({ c: e.c, a: e.a, who: st.sides[e.c].act }));
    } else if (st.phase === 'pivot') {
      const c = st.wait, b = bench(st, c);
      const i = acts[c] && b.includes(acts[c].i) ? acts[c].i : b[0];
      if (i != null) sendIn(st, c, i, ev);
    } else if (st.phase === 'replace') {
      const order = [0, 1].filter(c => st.need[c]);
      for (const c of order) {
        const b = bench(st, c);
        const i = acts[c] && b.includes(acts[c].i) ? acts[c].i : b[0];
        if (i != null) sendIn(st, c, i, ev, true);
      }
      // Les pièges ne touchent qu'une fois les deux arrivés.
      for (const c of order) entryHazards(st, c, ev);
      if (checkOver(st, ev)) return ev;
      newTurn(st);
      return ev;
    }
    run(st, ev);
    return ev;
  }

  function entryHazards(st, c, ev) {
    const s = st.sides[c], m = active(st, c), i = s.act;
    if (m.types.includes('flying') || m.hp <= 0) return;
    if (s.spikes) {
      setHp(st, c, i, m.hp - Math.max(1, Math.floor(m.st.hp * B.spikes[s.spikes])), ev);
      ev.push(['msg', '¡Las púas han herido a {x}!', M(c, i)]);
      faintCheck(st, c, ev);
    }
    if (s.tspikes && m.hp > 0) {
      if (m.types.includes('poison')) { s.tspikes = 0; ev.push(['msg', '¡{x} ha absorbido las púas tóxicas!', M(c, i)]); }
      else tryStatus(st, c, s.tspikes >= 2 ? 'tox' : 'psn', ev, true, c);
    }
  }

  function newTurn(st) {
    st.turn++;
    st.phase = 'choose';
    st.need = [true, true];
    st.wait = -1;
  }

  function run(st, ev) {
    while (st.queue.length) {
      const e = st.queue.shift();
      const u = active(st, e.c);
      if (e.a.t === 'switch') { sendIn(st, e.c, e.a.i, ev); continue; }
      if (e.a.t === 'item') { useItem(st, e.c, e.a, ev); continue; }
      // (Pokémon K.O., déjà passé, ou remplacé de force entre-temps : son attaque est perdue.)
      if (u.hp <= 0 || u.v.moved || e.who !== st.sides[e.c].act) continue;
      u.v.moved = true;
      const piv = doMove(st, e.c, e.a.i, ev);
      if (checkOver(st, ev)) return;
      if (piv) {
        st.phase = 'pivot'; st.wait = e.c; st.need = [e.c === 0, e.c === 1];
        return;
      }
    }
    endTurn(st, ev);
  }

  /** Si un camp n'a plus de Pokémon debout, c'est fini. */
  function checkOver(st, ev) {
    const a = healthy(st, 0), b = healthy(st, 1);
    if (a && b) return false;
    st.phase = 'over';
    st.need = [false, false];
    st.queue = [];
    st.winner = a ? 0 : b ? 1 : -1;
    ev.push(['end', st.winner]);
    return true;
  }

  function useItem(st, c, a, ev) {
    const s = st.sides[c], it = B.bag.find(x => x.id === a.id), m = s.team[a.i];
    ev.push(['msg', '¡{x} usó {x}!', { tr: c }, { it: a.id }]);
    if (!itemOk(st, c, a.id, a.i)) { ev.push(['msg', 'No tendría ningún efecto.']); return; }
    s.bag[a.id]--;
    if (it.revive) {
      m.fainted = false;
      setHp(st, c, a.i, Math.max(1, Math.floor(m.st.hp * it.revive)), ev);
      ev.push(['msg', '¡{x} ha revivido!', M(c, a.i)]);
      return;
    }
    if (it.heal) {
      const before = m.hp;
      setHp(st, c, a.i, m.hp + it.heal, ev);
      ev.push(['msg', '{x} ha recuperado {x} PS.', M(c, a.i), m.hp - before]);
    }
    if (it.cure) {
      m.status = null; m.toxN = 0;
      if (a.i === s.act) m.v.conf = 0;
      ev.push(['status', c, a.i, null]);
      ev.push(['msg', '¡{x} se ha curado!', M(c, a.i)]);
    }
  }

  /** Le Pokémon du camp c utilise l'attaque i (−1 : Lutte). Rend vrai s'il doit revenir (Demi-Tour). */
  function doMove(st, c, i, ev) {
    const u = active(st, c), uv = u.v, o = 1 - c, me = ref(st, c);
    if (uv.rech) { uv.rech = 0; ev.push(['msg', '¡{x} necesita recuperarse!', me]); return false; }
    // Statuts qui empêchent d'attaquer.
    if (u.status === 'slp') {
      u.slp--;
      if (u.slp <= 0) { u.status = null; ev.push(['status', c, st.sides[c].act, null]); ev.push(['msg', '¡{x} se ha despertado!', me]); }
      else { ev.push(['msg', '{x} está dormido como un tronco.', me]); stopLocks(u); return false; }
    }
    if (u.status === 'frz') {
      const thaws = i >= 0 && ['flame-wheel', 'sacred-fire'].includes(u.moves[i].id);
      if (thaws || rnd(st) < B.thaw) { u.status = null; ev.push(['status', c, st.sides[c].act, null]); ev.push(['msg', '¡{x} se ha descongelado!', me]); }
      else { ev.push(['msg', '¡{x} está congelado!', me]); stopLocks(u); return false; }
    }
    if (uv.flinch) { ev.push(['msg', '¡{x} se amedrentó y no se movió!', me]); stopLocks(u); return false; }
    if (uv.conf) {
      uv.conf--;
      if (!uv.conf) ev.push(['msg', '¡{x} ya no está confuso!', me]);
      else {
        ev.push(['msg', '¡{x} está confuso!', me]);
        if (rnd(st) < B.confSelf) {
          const r = damage(st, u, u, { type: null, p: B.confPower, c: 'p', self: 'conf' }, {});
          u.hp = Math.max(0, u.hp - r.dmg);
          ev.push(['hit', c, st.sides[c].act, u.hp, 1, false]);
          ev.push(['msg', '¡Está tan confuso que se ha herido a sí mismo!']);
          stopLocks(u);
          faintCheck(st, c, ev);
          return false;
        }
      }
    }
    if (u.status === 'par' && rnd(st) < B.paraSkip) { ev.push(['msg', '¡{x} está paralizado! ¡No se puede mover!', me]); stopLocks(u); return false; }

    // Quelle attaque.
    let slot = null, m;
    if (i >= 0) { slot = u.moves[i]; m = move(slot.id); } else m = STRUGGLE;
    const cont = uv.charge === i && i >= 0 || uv.ramp > 0;
    if (slot && !cont) slot.pp = Math.max(0, slot.pp - 1);
    if (i < 0) ev.push(['msg', '¡A {x} no le quedan movimientos!', me]);
    ev.push(['msg', '¡{x} usó {x}!', me, { mv: m.id }]);

    // Tour de préparation (Lance-Soleil, Géo-Contrôle, Revenant).
    if (m.charge && uv.charge !== i) {
      uv.charge = i;
      ev.push(['charge', c]);
      ev.push(['msg', m.charge === 'solar' ? '¡{x} está absorbiendo luz!' : m.charge === 'geo' ? '¡{x} está acumulando energía!' : '¡{x} se ha esfumado!', me]);
      return false;
    }
    if (m.charge) uv.charge = -1;

    const t = active(st, o), ti = st.sides[o].act, foe = ref(st, o);
    const selfMove = m.self || (m.c === 't' && (m.weather || m.hazard));

    // Attaques de statut sur soi ou le terrain.
    if (m.c === 't' && selfMove) { statusSelf(st, c, m, ev); return false; }

    if (t.hp <= 0) { ev.push(['msg', '¡Pero no hay objetivo!']); stopLocks(u); return false; }
    if (m.sucker && (t.v.moved || !t.v.last || t.v.last.c === 't')) { ev.push(['msg', '¡Pero falló!']); return false; }

    // Précision.
    if (m.a) {
      const acc = m.a * accStage(Math.max(-6, Math.min(6, uv.b.acc - t.v.b.eva)));
      if (rnd(st) * 100 >= acc) { ev.push(['msg', '¡{x} ha fallado!', me]); stopLocks(u); return false; }
    }

    if (m.c === 't') { statusFoe(st, c, m, ev); return false; }

    // Attaque qui fait des dégâts.
    const eff0 = m.struggle ? 1 : typeMul(m.type, t.types);
    if (!eff0) { ev.push(['msg', 'No afecta a {x}…', foe]); stopLocks(u); return false; }
    ev.push(['anim', c, m.id, o]);
    let hits = 1;
    if (m.hits) hits = m.hits[0] === m.hits[1] ? m.hits[0] : (r => r < 0.35 ? 2 : r < 0.7 ? 3 : r < 0.85 ? 4 : 5)(rnd(st));
    let total = 0, n = 0, eff = 1, subHit = false;
    for (let h = 0; h < hits && t.hp > 0 && u.hp > 0; h++) {
      const r = damage(st, u, t, m);
      eff = r.eff; n++;
      if (t.v.sub) {
        subHit = true;
        const d = Math.min(t.v.sub, r.dmg);
        t.v.sub -= d; total += d;
        ev.push(['msg', '¡El sustituto ha recibido el daño en lugar de {x}!', foe]);
        if (!t.v.sub) { ev.push(['sub', o, 0]); ev.push(['msg', '¡El sustituto de {x} se ha debilitado!', foe]); }
      } else {
        const d = Math.min(t.hp, r.dmg);
        t.hp -= d; total += d;
        ev.push(['hit', o, ti, t.hp, r.eff, r.crit]);
      }
      if (r.crit) ev.push(['msg', '¡Un golpe crítico!']);
    }
    if (eff > 1) ev.push(['msg', '¡Es muy eficaz!']);
    else if (eff < 1) ev.push(['msg', 'No es muy eficaz…']);
    if (hits > 1) ev.push(['msg', '¡Ha golpeado {x} veces!', n]);

    // Absorbe / contrecoup / Lutte.
    if (m.dr > 0 && total > 0 && u.hp > 0 && u.hp < u.st.hp) {
      setHp(st, c, st.sides[c].act, u.hp + Math.max(1, Math.floor(total * m.dr / 100)), ev);
      ev.push(['msg', '¡{x} ha absorbido la energía de {x}!', me, foe]);
    } else if (m.dr < 0 && total > 0) {
      setHp(st, c, st.sides[c].act, u.hp - Math.max(1, Math.floor(total * -m.dr / 100)), ev);
      ev.push(['msg', '¡{x} también se ha hecho daño!', me]);
    }
    if (m.struggle) {
      setHp(st, c, st.sides[c].act, u.hp - Math.max(1, Math.floor(u.st.hp / 4)), ev);
      ev.push(['msg', '¡{x} también se ha hecho daño!', me]);
    }

    const tDown = faintCheck(st, o, ev);
    // Effets en plus (pas à travers un clone).
    if (!tDown && !subHit && t.hp > 0) {
      const ail = m.tox ? 'tox' : AIL[m.ail];
      const ch = m.ailc || 0;
      if (ail && (ch === 0 || rnd(st) * 100 < ch)) tryStatus(st, o, ail, ev, true, c);
      if (m.ail === 'confusion' && (ch === 0 || rnd(st) * 100 < ch)) confuse(st, o, ev, true);
      if (m.ail === 'trap' && !t.v.trap) {
        t.v.trap = rint(st, B.trapTurns[0], B.trapTurns[1]); t.v.trapMove = m.id;
        ev.push(['msg', '¡{x} ha quedado atrapado!', foe]);
      }
      if (m.fl && !t.v.moved && rnd(st) * 100 < m.fl) t.v.flinch = 1;
      if (m.st && !(m.m === 'damage-raise' || m.selfSt) && (!m.sc || rnd(st) * 100 < m.sc)) for (const [k, d] of m.st) boost(st, o, k, d, ev, true);
    }
    if (m.st && (m.m === 'damage-raise' || m.selfSt) && u.hp > 0 && (!m.sc || rnd(st) * 100 < m.sc)) for (const [k, d] of m.st) boost(st, c, k, d, ev, true);
    faintCheck(st, c, ev);

    if (m.recharge && u.hp > 0) uv.rech = 1;
    if (m.spin && u.hp > 0) {
      const s = st.sides[c];
      if (uv.trap) { uv.trap = 0; ev.push(['msg', '¡{x} se ha liberado!', me]); }
      if (s.spikes || s.tspikes) { s.spikes = 0; s.tspikes = 0; ev.push(['msg', '¡{x} ha retirado las púas!', me]); }
    }
    if (m.rampage && u.hp > 0) {
      if (!uv.ramp) { uv.ramp = rint(st, 2, 3); uv.rampMove = i; }
      uv.ramp--;
      if (!uv.ramp) { uv.rampMove = -1; ev.push(['msg', '¡{x} está agotado!', me]); confuse(st, c, ev, true); }
    }
    if (m.force && t.hp > 0) forceOut(st, o, ev);
    return !!(m.pivot && u.hp > 0 && bench(st, c).length && healthy(st, o));
  }

  /** Arrête Colère et les préparations (raté, endormi...). */
  function stopLocks(u) { u.v.charge = -1; u.v.ramp = 0; u.v.rampMove = -1; }

  function forceOut(st, o, ev) {
    const b = bench(st, o);
    if (!b.length) { ev.push(['msg', '¡Pero falló!']); return; }
    const i = b[Math.floor(rnd(st) * b.length)];
    sendIn(st, o, i, ev);
    ev.push(['msg', '¡{x} ha sido arrastrado al combate!', M(o, i)]);
  }

  /** Attaque de statut sur soi (Danse Lames, Clonage...) ou sur le terrain (Picots, Grêle). */
  function statusSelf(st, c, m, ev) {
    const u = active(st, c), me = ref(st, c), o = 1 - c;
    if (m.weather) {
      if (st.weather && st.weather.id === m.weather) { ev.push(['msg', '¡Pero falló!']); return; }
      st.weather = { id: m.weather, t: B.hail.turns };
      ev.push(['weather', m.weather]);
      ev.push(['msg', '¡Ha empezado a granizar!']);
      return;
    }
    if (m.hazard) {
      const s = st.sides[o];
      if (m.hazard === 'spikes') {
        if (s.spikes >= 3) { ev.push(['msg', '¡Pero falló!']); return; }
        s.spikes++;
        ev.push(['anim', c, m.id, o]);
        ev.push(['msg', '¡El equipo de {x} está rodeado de púas!', { tr: o }]);
      } else {
        if (s.tspikes >= B.toxicSpikesMax) { ev.push(['msg', '¡Pero falló!']); return; }
        s.tspikes++;
        ev.push(['anim', c, m.id, o]);
        ev.push(['msg', '¡El equipo de {x} está rodeado de púas tóxicas!', { tr: o }]);
      }
      return;
    }
    if (m.sub) {
      if (u.v.sub) { ev.push(['msg', '¡{x} ya tiene un sustituto!', me]); return; }
      const cost = Math.floor(u.st.hp * B.sub);
      if (u.hp <= cost) { ev.push(['msg', '¡Está muy débil para crear un sustituto!']); return; }
      setHp(st, c, st.sides[c].act, u.hp - cost, ev);
      u.v.sub = cost;
      ev.push(['sub', c, 1]);
      ev.push(['msg', '¡{x} ha creado un sustituto!', me]);
      return;
    }
    if (m.ring) {
      if (u.v.ring) { ev.push(['msg', '¡Pero falló!']); return; }
      u.v.ring = 1;
      ev.push(['anim', c, m.id, c]);
      ev.push(['msg', '¡{x} se ha rodeado de un velo de agua!', me]);
      return;
    }
    if (m.heal) {
      ev.push(['anim', c, m.id, c]);
      if (u.hp < u.st.hp) { setHp(st, c, st.sides[c].act, u.hp + Math.floor(u.st.hp * m.heal / 100), ev); ev.push(['msg', '¡{x} ha recuperado salud!', me]); }
      if (m.cure && u.status) { u.status = null; ev.push(['status', c, st.sides[c].act, null]); ev.push(['msg', '¡{x} se ha curado!', me]); }
      return;
    }
    if (m.st) {
      ev.push(['anim', c, m.id, c]);
      let any = false;
      for (const [k, d] of m.st) any = boost(st, c, k, d, ev, false) || any;
      return;
    }
    ev.push(['msg', '¡Pero falló!']);
  }

  /** Attaque de statut sur l'adversaire (Cage-Éclair, Feu Follet, Toxik, Sécrétion...). */
  function statusFoe(st, c, m, ev) {
    const o = 1 - c, t = active(st, o), foe = ref(st, o);
    if (m.force) { ev.push(['anim', c, m.id, o]); forceOut(st, o, ev); return; }
    // Cage-Éclair ne touche pas les types Sol.
    if (m.ail === 'paralysis' && !typeMul(m.type, t.types)) { ev.push(['msg', 'No afecta a {x}…', foe]); return; }
    if (t.v.sub) { ev.push(['msg', '¡Pero falló!']); return; }
    ev.push(['anim', c, m.id, o]);
    const ail = m.tox ? 'tox' : AIL[m.ail];
    if (ail) { tryStatus(st, o, ail, ev, false, c); return; }
    if (m.ail === 'confusion') { confuse(st, o, ev, false); return; }
    if (m.st) { for (const [k, d] of m.st) boost(st, o, k, d, ev, false); return; }
    ev.push(['msg', '¡Pero falló!']);
  }

  /** Fin du tour : grêle, Anneau Hydro, brûlure, poison, pièges. Puis remplacements. */
  function endTurn(st, ev) {
    const order = [0, 1].sort((a, b) => stat(active(st, b), 'spe') - stat(active(st, a), 'spe'));
    if (st.weather) {
      for (const c of order) {
        const m = active(st, c);
        if (m.hp <= 0 || m.types.includes('ice')) continue;
        setHp(st, c, st.sides[c].act, m.hp - Math.max(1, Math.floor(m.st.hp * B.hail.dmg)), ev);
        ev.push(['msg', '¡El granizo golpea a {x}!', ref(st, c)]);
        faintCheck(st, c, ev);
      }
    }
    for (const c of order) {
      const m = active(st, c), i = st.sides[c].act, me = ref(st, c);
      if (m.hp <= 0) continue;
      if (m.v.ring && m.hp < m.st.hp) {
        setHp(st, c, i, m.hp + Math.max(1, Math.floor(m.st.hp * B.ring)), ev);
        ev.push(['msg', '¡Acua Aro ha restaurado los PS de {x}!', me]);
      }
      if (m.status === 'brn' || m.status === 'psn' || m.status === 'tox') {
        let d;
        if (m.status === 'tox') { m.toxN = Math.min(15, m.toxN + 1); d = Math.floor(m.st.hp * B.toxic * m.toxN); }
        else d = Math.floor(m.st.hp * (m.status === 'brn' ? B.burn : B.poison));
        setHp(st, c, i, m.hp - Math.max(1, d), ev);
        ev.push(['msg', m.status === 'brn' ? '¡{x} se resiente de la quemadura!' : '¡El veneno resta PS a {x}!', me]);
        if (faintCheck(st, c, ev)) continue;
      }
      if (m.v.trap) {
        m.v.trap--;
        if (m.v.trap) {
          setHp(st, c, i, m.hp - Math.max(1, Math.floor(m.st.hp * B.trap)), ev);
          ev.push(['msg', '¡{x} sufre el daño de {x}!', me, { mv: m.v.trapMove }]);
          faintCheck(st, c, ev);
        } else ev.push(['msg', '¡{x} se ha liberado de {x}!', me, { mv: m.v.trapMove }]);
      }
    }
    if (st.weather && --st.weather.t <= 0) { st.weather = null; ev.push(['weather', null]); ev.push(['msg', 'Ha dejado de granizar.']); }
    if (checkOver(st, ev)) return;
    const need = [0, 1].map(c => active(st, c).hp <= 0);
    if (need[0] || need[1]) { st.phase = 'replace'; st.need = need; st.wait = -1; return; }
    newTurn(st);
  }

  /** Abandon (bouton Fuite) : l'autre camp gagne. */
  function forfeit(st, c) {
    const ev = [];
    if (st.phase === 'over') return ev;
    st.phase = 'over'; st.need = [false, false]; st.winner = 1 - c; st.queue = [];
    ev.push(['msg', '¡{x} se ha rendido!', { tr: c }]);
    ev.push(['end', st.winner]);
    return ev;
  }

  // ---------------- le bot ----------------
  /** Dégâts moyens en % des PV de la cible (sans hasard). */
  function guess(st, u, t, m) {
    if (m.c === 't' || !u || !t || t.hp <= 0) return 0;
    const r = damage(st, u, t, m, { avg: true });
    const hits = m.hits ? (m.hits[0] + m.hits[1]) / 2 : 1;
    return Math.min(1.2, r.dmg * hits / t.hp) * (m.a ? m.a / 100 : 1) * (m.recharge || m.charge ? 0.6 : 1);
  }
  /** Le mieux qu'un Pokémon puisse faire à un autre en un coup (en % de ses PV). */
  const best = (st, u, t) => Math.max(0, ...u.moves.map(s => guess(st, u, t, move(s.id))));

  /** Choix du bot pour le camp c. */
  function ai(st, c) {
    const s = st.sides[c], u = active(st, c), t = active(st, 1 - c), L = legal(st, c), K = B.bot;
    if (st.phase === 'pivot' || st.phase === 'replace') {
      const b = bench(st, c);
      b.sort((x, y) => score(st, s.team[y], t) - score(st, s.team[x], t));
      return { t: 'switch', i: b[0] };
    }
    if (L.locked) return { t: 'move', i: 0 };
    // Potion quand il est bas (et qu'il ne va pas gagner tout de suite).
    if (u.hp / u.st.hp < K.healAt && rnd(st) < K.heal && best(st, u, t) < 1) {
      const it = ['hyper-potion', 'super-potion', 'potion'].find(id => s.bag[id] > 0);
      if (it) return { t: 'item', id: it, i: s.act };
    }
    // Relever un K.O. quand il ne reste plus grand monde.
    const dead = s.team.findIndex(m => m.hp <= 0);
    if (dead >= 0 && s.bag.revive > 0 && bench(st, c).length <= 1 && rnd(st) < 0.5) return { t: 'item', id: 'revive', i: dead };
    // Changer quand ça va très mal.
    const mine = best(st, u, t), theirs = best(st, t, u);
    if (!L.trapped && mine < 0.25 && theirs > 0.6 && rnd(st) < K.switchBad) {
      const b = bench(st, c).filter(i => score(st, s.team[i], t) > score(st, u, t) + 0.3);
      if (b.length) return { t: 'switch', i: b[0] };
    }
    if (L.struggle) return { t: 'move', i: -1 };
    // Attaques : la plus forte, le K.O. avant tout, un peu de statut quand c'est utile.
    const opts = u.moves.map((sl, i) => {
      if (!L.moves[i]) return null;
      const m = move(sl.id);
      let v = guess(st, u, t, m);
      if (v >= t.hp / t.st.hp - 0.02 && v > 0) v += 1;              // ça met K.O.
      if ((m.pr || 0) > 0 && v >= t.hp / t.st.hp) v += 0.5;
      if (m.c === 't') v = statusValue(st, c, m);
      return { i, v };
    }).filter(Boolean);
    opts.sort((a, b) => b.v - a.v);
    if (rnd(st) < K.smart || opts.length < 2) return { t: 'move', i: opts[0].i };
    const ok = opts.filter(o => o.v >= opts[0].v * 0.6);
    return { t: 'move', i: ok[Math.floor(rnd(st) * ok.length)].i };
  }

  /** Ce que vaut une attaque de statut pour le bot (en « % de PV » comme les autres). */
  function statusValue(st, c, m) {
    const u = active(st, c), t = active(st, 1 - c), hp = u.hp / u.st.hp;
    const ail = m.tox ? 'tox' : AIL[m.ail];
    if (ail) return t.status || t.v.sub || (B.immune[ail] || []).some(x => t.types.includes(x)) ? 0 : 0.35;
    if (m.ail === 'confusion') return t.v.conf ? 0 : 0.2;
    if (m.sub) return u.v.sub || hp < 0.5 ? 0 : 0.3;
    if (m.ring) return u.v.ring ? 0 : 0.2;
    if (m.heal) return hp < 0.5 ? 0.5 : 0;
    if (m.hazard) return bench(st, 1 - c).length > 1 ? (st.sides[1 - c][m.hazard === 'spikes' ? 'spikes' : 'tspikes'] ? 0.1 : 0.3) : 0;
    if (m.weather) return st.weather ? 0 : u.types.includes('ice') ? 0.3 : 0.05;
    if (m.force) return bench(st, 1 - c).length && Object.values(t.v.b).some(n => n > 0) ? 0.4 : 0;
    if (m.st && m.self) return hp > 0.7 && m.st.every(([k]) => u.v.b[k] < 2) ? 0.4 : 0;
    if (m.st) return m.st.every(([k]) => t.v.b[k] > -2) ? 0.15 : 0;
    return 0.05;
  }

  /** Est-ce un bon Pokémon contre t ? (ses coups sur t − les coups de t sur lui) */
  function score(st, m, t) {
    if (!m || m.hp <= 0) return -9;
    return best(st, m, t) - best(st, t, m) * 0.8 + m.hp / m.st.hp * 0.2;
  }

  /** Une équipe de bot qui ressemble à celle-ci (même nombre, totaux de stats proches). */
  function botTeam(specs, seed) {
    const st = { seed: (seed >>> 0) || 7 };
    const K = B.bot, used = new Set(specs.map(s => s.d));
    const ok = p => G.BATTLE_BASE[p.dex] && G.SPRITE_META[p.dex];
    return specs.map(sp => {
      const me = G.DEX_BY[sp.d] || { bst: 450, leg: false };
      let list = G.DEX.filter(p => ok(p) && !used.has(p.dex) && (!!p.leg === !!me.leg || (K.legends && p.leg)) && Math.abs(p.bst - me.bst) <= K.bst);
      if (list.length < 3) list = G.DEX.filter(p => ok(p) && !used.has(p.dex) && !p.leg);
      const p = list[Math.floor(rnd(st) * list.length)];
      used.add(p.dex);
      const nat = G.NATURES ? G.NATURES[Math.floor(rnd(st) * G.NATURES.length)].id : '';
      const pool = G.Moves.poolFor(p, true).filter(canFight);
      return { d: p.dex, m: autoMoves(p.dex, st, pool), n: nat, s: rnd(st) < 1 / 64 };
    });
  }

  return { create, begin, step, legal, itemOk, normalize, forfeit, ai, botTeam, autoMoves, poolOf, move, typeMul,
           damage, makeMon, canFight, pub, active, bench, STAT_NAME };
})();
