/* ============ battle.js — Combat au tour par tour (moteur) ============
 * FORK PokéSurvivor ISEN. Valeurs : js/data/battle.js ; stats, attaques et textes : js/data/battle-dex.js.
 * Écran et réseau : js/ui/battle-ui.js.
 *
 * Le moteur ne dessine rien et ne parle pas au réseau : il prend un état (un objet simple,
 * qu'on peut envoyer tel quel à l'autre joueur) et les choix des deux camps, fait le tour
 * et rend la liste de ce qui s'est passé (les « évènements »), que l'écran joue ensuite.
 * Contre un ami, seul l'hôte fait tourner le moteur et envoie l'état et les évènements :
 * les deux écrans voient donc exactement le même combat. Le hasard vient de state.seed
 * (pas de Math.random) : un même état et les mêmes choix donnent le même tour.
 *
 * Talents (G.BATTLE.abilityFx) et objets tenus (G.BATTLE.held) sont des données : le moteur
 * lit leurs effets (imm, pinch, contact, choice, orb...) aux moments où ils comptent.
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
 * argument { m: [camp, place] } est un Pokémon, { mv: id } une attaque, { it: id } un objet du
 * Sac, { hi: id } un objet tenu, { tr: camp } un dresseur) · ['start'] · ['in', camp, place, infos] ·
 * ['out', camp] · ['anim', camp, attaque, cible] · ['hit', camp, place, pv, eff, crit] ·
 * ['hp', camp, place, pv] · ['status', camp, place, statut] · ['stat', camp, stat, crans] ·
 * ['faint', camp] · ['sub', camp, 0|1] · ['charge', camp] · ['weather', id|null] ·
 * ['abil', camp, talent] · ['item', camp, place, objet|''] · ['protect', camp] · ['end', gagnant]
 */
G.Battle = (() => {
  const B = G.BATTLE;
  const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const NAT = { pa: 'atk', sa: 'spa', df: 'def', sd: 'spd', spd: 'spe' };   // natures du jeu -> stats du combat
  const AIL = { burn: 'brn', paralysis: 'par', poison: 'psn', sleep: 'slp', freeze: 'frz' };
  const STAT_NAME = { atk: 'Ataque', def: 'Defensa', spa: 'Ataque Especial', spd: 'Defensa Especial',
                      spe: 'Velocidad', acc: 'Precisión', eva: 'Evasión' };
  const W_START = { rain: '¡Ha empezado a llover!', sun: '¡El sol pega fuerte!', sand: '¡Se ha desatado una tormenta de arena!', hail: '¡Ha empezado a granizar!' };
  const W_END = { rain: 'Ha dejado de llover.', sun: 'El sol ya no pega tan fuerte.', sand: 'La tormenta de arena ha amainado.', hail: 'Ha dejado de granizar.' };
  const W_HURT = { sand: '¡La tormenta de arena zarandea a {x}!', hail: '¡El granizo golpea a {x}!' };

  // ---------------- hasard (dans l'état, pour que l'hôte et les tests le rejouent) ----------------
  function rnd(st) {
    let t = (st.seed = (st.seed + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rint = (st, a, b) => a + Math.floor(rnd(st) * (b - a + 1));

  // ---------------- données ----------------
  const EXTRA = new Set(B.extra);
  const HELD = {};
  for (const h of B.held) HELD[h.id] = h;
  const held = m => (m && m.item && HELD[m.item]) || {};
  const NOFX = {};
  /** Le talent qui compte (vide quand `vs`, qui attaque, a Brise Moule). */
  const ab = (m, vs) => {
    if (!m || B.abilities === false) return NOFX;
    if (vs && vs !== m && (B.abilityFx[vs.abil] || NOFX).mold) return NOFX;
    return B.abilityFx[m.abil] || NOFX;
  };

  const MD = {};
  /** Une attaque : valeurs de PokeAPI + corrections (G.BATTLE.fix) + type du jeu, et ce qu'on en déduit. */
  function move(id) {
    if (MD[id]) return MD[id];
    const def = G.Moves && G.Moves.BY_ID[id];
    const d = (G.BATTLE_MOVES && G.BATTLE_MOVES[id]) || { p: 40, a: 100, pp: 10, c: 's' };
    const m = Object.assign({ id, type: def ? def.type : d.t || 'normal' }, d, B.fix[id] || {});
    if (def) m.type = def.type;
    if (m.power) m.p = m.power;
    m.contact = m.c === 'p' && !B.noContact.includes(id);
    m.punch = B.punch.includes(id);
    m.bite = B.bite.includes(id);
    m.second = (m.ailc > 0 && m.ailc < 100 && m.ail !== 'trap') || m.fl > 0 || (!!m.st && m.m === 'damage-lower') ||
               (!!m.st && m.m === 'damage-raise' && m.sc > 0 && m.sc < 100);
    return (MD[id] = m);
  }
  const STRUGGLE = { id: 'struggle', type: null, p: B.struggle, a: 0, pp: 1, c: 'p', struggle: 1, contact: true };
  const canFight = id => !!(G.BATTLE_MOVES && G.BATTLE_MOVES[id]) && !!(G.Moves.BY_ID[id] || EXTRA.has(id));

  /** Multiplicateur de type des vrais jeux (×2, ×0,5, ×0), sans l'adoucissement du survivor. */
  function typeMul(atk, defTypes) {
    const row = atk && G.Types.CHART[atk];
    if (!row) return 1;
    let m = 1;
    for (const t of defTypes) if (row[t] != null) m *= row[t];
    return m;
  }
  /** Le même, avec talents et objets qui changent les immunités (Lévitation, Ballon, Querelleur, Garde Mystik...). */
  function effOf(type, t, u) {
    if (!type) return 1;
    const fu = ab(u), ft = ab(t, u), row = G.Types.CHART[type] || {};
    let e = 1;
    for (const tt of t.types) {
      let r = row[tt];
      if (r === 0 && tt === 'ghost' && fu.scrappy && (type === 'normal' || type === 'fighting')) r = 1;
      if (r != null) e *= r;
    }
    if (type === 'ground' && (ft.imm === 'ground' || held(t).balloon)) e = 0;
    if (ft.imm && ft.imm === type) e = 0;
    if (ft.wonder && e <= 1) e = 0;
    return e;
  }

  /** Attaques en plus qu'un Pokémon apprend dans les vrais jeux (G.BATTLE_LEARN). */
  function learnExtra(dex) {
    const L = G.BATTLE_LEARN, l = L && L.dex[dex];
    return l ? l.map(i => L.ids[i]).filter(id => EXTRA.has(id)) : [];
  }
  /** Les attaques que ce Pokémon peut emporter : les siennes dans le jeu (et ses MT ; natural : sans), plus les attaques en plus. */
  function poolOf(dex, natural) {
    const mon = !natural && G.Mons ? G.Mons.monFor(dex) : G.DEX_BY[dex];
    const ids = new Set(G.Moves.poolFor(mon, !!natural).concat(learnExtra(dex)));
    return [...ids].filter(canFight);
  }

  /** 4 bonnes attaques pour ce Pokémon : la plus forte de son type, puis de quoi toucher les autres. */
  function autoMoves(dex, st, pool) {
    const p = G.DEX_BY[dex], base = G.BATTLE_BASE[dex] || [];
    pool = (pool || poolOf(dex)).filter(canFight);
    const val = id => {
      const m = move(id);
      if (m.c === 't') return 0;
      const pw = m.fixed ? 70 : m.halfHp ? 60 : m.p || 60;
      const side = (m.c === 'p' ? base[1] : base[3]) || 80;
      const self = m.m === 'damage-raise' && m.st && m.st.some(([, n]) => n < 0) ? 0.85 : 1;
      return pw * (m.a ? m.a / 100 : 1) * (p && p.types.includes(m.type) ? B.stab : 1) * (side / 100) *
             (m.recharge ? 0.55 : 1) * (m.charge ? 0.55 : 1) * (m.fakeOut ? 0.4 : 1) * self * (m.hits ? (m.hits[0] + m.hits[1]) / 2 : 1);
    };
    const dmg = pool.filter(id => move(id).c !== 't').sort((a, b) => val(b) - val(a));
    const out = [];
    const types = new Set();
    for (const id of dmg) {
      if (out.length >= B.movesMax) break;
      const t = move(id).type;
      if (types.has(t) && dmg.some(x => !types.has(move(x).type) && !out.includes(x) && val(x) > val(id) * 0.6)) continue;
      out.push(id); types.add(t);
    }
    const good = ['recover', 'roost', 'slack-off', 'soft-boiled', 'synthesis', 'moonlight', 'swords-dance', 'nasty-plot', 'dragon-dance',
                  'calm-mind', 'bulk-up', 'quiver-dance', 'shell-smash', 'will-o-wisp', 'thunder-wave', 'toxic', 'stealth-rock', 'leech-seed',
                  'spore', 'protect', 'substitute', 'rock-polish', 'iron-defense'];
    let stat = pool.filter(id => move(id).c === 't' && !move(id).weather);
    if (stat.some(id => good.includes(id))) stat = stat.filter(id => good.includes(id));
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
             rech: 0, charge: -1, ramp: 0, rampMove: -1, sub: 0, ring: 0, flinch: 0, moved: false, last: null,
             lock: -1, taunt: 0, seed: 0, prot: 0, protecting: 0, flash: 0, turns: 0 };
  }

  /** Un Pokémon de combat. spec : { d: n° Pokédex, m: [attaques], n: nature, s: shiny, a: talent, i: objet tenu } */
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
    const slots = (G.DEX_ABIL && G.DEX_ABIL[spec.d]) || [];
    const abil = spec.a && slots.includes(spec.a) ? spec.a : slots[0] || '';
    return { dex: p.dex, name: p.name, types: p.types.slice(), lvl: L, nat: nat ? nat.id : '', shiny: !!spec.s, st,
             abil, item: HELD[spec.i] ? spec.i : '',
             hp: st.hp, moves: ids.map(id => ({ id, pp: move(id).pp, max: move(id).pp })),
             status: null, slp: 0, toxN: 0, v: freshVol() };
  }

  /**
   * Un nouveau combat. a, b : { name, bot, mons: [spec...] } ; seed : un entier.
   * Rend l'état, en phase « start » : begin(state) envoie les premiers Pokémon.
   */
  function create(a, b, seed) {
    const side = sp => ({
      name: String(sp.name || '?').slice(0, 24), bot: !!sp.bot,
      team: sp.mons.map(makeMon).filter(Boolean).slice(0, B.teamMax),
      act: 0, bag: Object.fromEntries(B.bag.map(it => [it.id, it.n])), spikes: 0, tspikes: 0, rocks: 0
    });
    const st = { v: 2, turn: 0, phase: 'start', need: [false, false], seed: (seed >>> 0) || 1, weather: null,
                 winner: null, queue: [], wait: -1, sides: [side(a), side(b)] };
    for (const s of st.sides) if (!s.team.length) s.team.push(makeMon({ d: 25, m: [] }));
    return st;
  }

  const active = (st, c) => st.sides[c].team[st.sides[c].act];
  const healthy = (st, c) => st.sides[c].team.some(m => m.hp > 0);
  const bench = (st, c) => st.sides[c].team.map((m, i) => i).filter(i => i !== st.sides[c].act && st.sides[c].team[i].hp > 0);
  const M = (c, i) => ({ m: [c, i] });
  const ref = (st, c) => M(c, st.sides[c].act);
  const W = st => (st.weather && B.weather[st.weather.id]) || null;
  const wIs = (st, id) => !!(st.weather && st.weather.id === id);

  /** Infos publiques d'un Pokémon (pour l'écran). */
  const pub = m => ({ dex: m.dex, name: m.name, shiny: m.shiny, lvl: m.lvl, hp: m.hp, max: m.st.hp, status: m.status,
                      types: m.types, abil: m.abil, item: m.item });

  function begin(st) {
    const ev = [['start']];
    for (const c of [1, 0]) sendIn(st, c, 0, ev, true);
    for (const c of speedOrder(st)) entry(st, c, ev);
    st.phase = 'choose'; st.turn = 1; st.need = [true, true];
    return ev;
  }

  // ---------------- stats ----------------
  const stage = n => (n >= 0 ? (2 + n) / 2 : 2 / (2 - n));
  const accStage = n => (n >= 0 ? (3 + n) / 3 : 3 / (3 - n));
  /** Une stat avec ses crans (crit : sans les crans qui gênent ; plain : sans aucun cran). */
  function stat(m, k, crit, attacking, plain, st) {
    let n = plain ? 0 : m.v.b[k] || 0;
    if (crit) n = attacking ? Math.max(0, n) : Math.min(0, n);
    let v = Math.floor(m.st[k] * stage(n));
    if (k === 'spe') {
      const f = ab(m);
      if (m.status === 'par' && !f.quickFeet) v = Math.floor(v * B.paraSpeed);
      if (f.quickFeet && m.status) v = Math.floor(v * 1.5);
      if (st && f.wspe && wIs(st, f.wspe)) v *= 2;
      if (held(m).choice === 'spe') v = Math.floor(v * 1.5);
    }
    return Math.max(1, v);
  }
  const speed = (st, m) => stat(m, 'spe', false, false, false, st);
  const speedOrder = st => [0, 1].sort((a, b) => speed(st, active(st, b)) - speed(st, active(st, a)) || a - b);

  /** Puissance réelle (attaques qui dépendent des PV, des vitesses, de l'objet...). */
  function power(st, m, u, t, roll) {
    if (m.magnitude) {
      const r = roll ? rnd(st) * 100 : 50;
      return r < 5 ? 10 : r < 15 ? 30 : r < 35 ? 50 : r < 65 ? 70 : r < 85 ? 90 : r < 95 ? 110 : 150;
    }
    if (m.gyro) return Math.min(150, Math.floor(25 * speed(st, t) / speed(st, u)) + 1);
    if (m.electro) { const r = speed(st, u) / speed(st, t); return r >= 4 ? 150 : r >= 3 ? 120 : r >= 2 ? 80 : r >= 1 ? 60 : 40; }
    if (m.crush) return Math.max(1, Math.floor(120 * t.hp / t.st.hp));
    if (m.hpScale) return Math.max(1, Math.floor(m.p * u.hp / u.st.hp));
    if (m.hex && t.status) return m.p * 2;
    if (m.facade && u.status) return m.p * 2;
    if (m.knock && t.item) return m.p * 1.5;
    if (m.acro && !u.item) return m.p * 2;
    return m.p;
  }

  /**
   * Les dégâts (formule des jeux, 4ᵉ génération, avec talents, objets et météo).
   * opts.avg : sans hasard (pour le bot). → { dmg, eff, crit, type }
   */
  function damage(st, u, t, m, opts = {}) {
    const fu = ab(u), ft = ab(t, u), hu = held(u);
    let type = m.type, pmul = 1;
    if (fu.ate && type === 'normal' && !m.struggle && m.self !== 'conf') { type = fu.ate; pmul = 1.2; }
    const eff = m.struggle || m.self === 'conf' ? 1 : effOf(type, t, u);
    if (!eff) return { dmg: 0, eff: 0, crit: false, type };
    if (m.fixed) return { dmg: m.fixed === 'level' ? u.lvl : m.fixed, eff: 1, crit: false, type };
    if (m.halfHp) return { dmg: Math.max(1, Math.floor(t.hp / 2)), eff: 1, crit: false, type };
    const phys = m.c === 'p';
    const cr = Math.min(B.critChance.length - 1, (m.cr || 0) + (fu.luck ? 1 : 0) + (hu.crit || 0) + (u.v.dire || 0));
    const crit = !opts.avg && m.self !== 'conf' && !ft.noCrit && rnd(st) < B.critChance[cr];
    const src = m.foul ? t : u;
    let A = stat(src, phys ? 'atk' : 'spa', crit, true, ft.unaware);
    let D = stat(t, phys || m.physDef ? 'def' : 'spd', crit, false, fu.unaware);
    if (phys) {
      if (fu.atk) A *= fu.atk;
      if (fu.hustle) A *= 1.5;
      if (fu.guts && u.status) A *= 1.5;
    }
    if (hu.choice && hu.choice === (phys ? 'atk' : 'spa')) A *= 1.5;
    if (ft.thick && (type === 'fire' || type === 'ice')) A *= 0.5;
    if ((phys || m.physDef) && ft.marvel && t.status) D *= 1.5;
    if (!phys && !m.physDef) {
      if (wIs(st, 'sand') && t.types.includes(B.weather.sand.spd)) D *= 1.5;
      if (held(t).vest) D *= held(t).vest;
    }
    let P = power(st, m, u, t, !opts.avg) * pmul;
    if (fu.tech && P <= 60) P *= 1.5;
    if (fu.fist && m.punch) P *= 1.2;
    if (fu.jaw && m.bite) P *= 1.5;
    if (fu.claws && m.contact) P *= 1.3;
    if (fu.reckless && m.dr < 0) P *= 1.2;
    if (fu.sheer && m.second) P *= 1.3;
    if (fu.pinch && fu.pinch === type && u.hp * 3 <= u.st.hp) P *= 1.5;
    if (u.v.flash && type === 'fire') P *= 1.5;
    if (hu.type && hu.type === type) P *= hu.mul;
    if (phys && hu.phys) P *= hu.phys;
    if (!phys && hu.spec) P *= hu.spec;
    if (ft.dry && type === 'fire') P *= 1.25;
    P = Math.max(1, Math.floor(P));
    A = Math.max(1, Math.floor(A)); D = Math.max(1, Math.floor(D));
    let d = Math.floor(Math.floor(Math.floor(2 * u.lvl / 5 + 2) * P * A / D) / 50);
    if (phys && u.status === 'brn' && !fu.guts && !m.facade) d = Math.floor(d * B.burnAtk);
    const w = W(st);
    if (w && w.mul && w.mul[type]) d = Math.floor(d * w.mul[type]);
    d += 2;
    if (crit) d = Math.floor(d * B.critMul * (fu.sniper ? 1.5 : 1));
    const r = opts.avg ? (B.random[0] + B.random[1]) / 2 : rint(st, B.random[0], B.random[1]);
    d = Math.floor(d * r / 100);
    if (type && u.types.includes(type)) d = Math.floor(d * (fu.stab || B.stab));
    d = Math.floor(d * eff);
    if (eff > 1 && ft.filter) d = Math.floor(d * ft.filter);
    if (eff < 1 && fu.tinted) d *= 2;
    if (eff > 1 && hu.superMul) d = Math.floor(d * hu.superMul);
    if (ft.multi && t.hp === t.st.hp) d = Math.floor(d / 2);
    if (hu.orb) d = Math.floor(d * hu.orb);
    return { dmg: Math.max(1, d), eff, crit, type };
  }

  // ---------------- PV, statuts, stats ----------------
  function setHp(st, c, i, hp, ev) {
    const m = st.sides[c].team[i];
    m.hp = Math.max(0, Math.min(m.st.hp, Math.round(hp)));
    ev.push(['hp', c, i, m.hp]);
  }
  /** Dégâts « indirects » (météo, contrecoup, Casque Brut...) : Garde Magik les empêche. */
  function chip(st, c, frac, ev, key, extra) {
    const m = active(st, c);
    if (m.hp <= 0 || ab(m).guard) return false;
    setHp(st, c, st.sides[c].act, m.hp - Math.max(1, Math.floor(m.st.hp * frac)), ev);
    if (key) ev.push(['msg', key, ref(st, c)].concat(extra || []));
    faintCheck(st, c, ev);
    return true;
  }
  /** Rend une part de ses PV max (rien s'il est plein). */
  function heal(st, c, frac, ev, key, extra) {
    const m = active(st, c);
    if (m.hp <= 0 || m.hp >= m.st.hp) return false;
    setHp(st, c, st.sides[c].act, m.hp + Math.max(1, Math.floor(m.st.hp * frac)), ev);
    if (key) ev.push(['msg', key, ref(st, c)].concat(extra || []));
    return true;
  }
  const showAbil = (st, c, ev) => ev.push(['abil', c, active(st, c).abil]);
  function dropItem(st, c, ev) {
    const s = st.sides[c];
    s.team[s.act].item = '';
    ev.push(['item', c, s.act, '']);
  }

  function faintCheck(st, c, ev, by) {
    const m = active(st, c);
    if (m.hp > 0 || m.fainted) return false;
    m.fainted = true;
    m.status = null;
    ev.push(['faint', c]);
    ev.push(['msg', '¡{x} se debilitó!', ref(st, c)]);
    // Impudence : +1 en Attaque pour celui qui l'a mis K.O.
    if (by != null) { const k = active(st, by); if (k.hp > 0 && ab(k).moxie) { showAbil(st, by, ev); boost(st, by, 'atk', 1, ev, true, by); } }
    return true;
  }

  /** Baie Sitrus : sous la moitié de ses PV, il la mange. */
  function berryCheck(st, c, ev) {
    const m = active(st, c), h = held(m);
    if (m.hp <= 0 || !h.berry || m.hp > m.st.hp * h.berry) return;
    const it = m.item;
    dropItem(st, c, ev);
    setHp(st, c, st.sides[c].act, m.hp + Math.floor(m.st.hp * h.heal), ev);
    ev.push(['msg', '¡{x} ha recuperado PS gracias a su {x}!', ref(st, c), { hi: it }]);
  }
  /** Baie Prine : soigne un statut ou la confusion. */
  function lumCheck(st, c, ev) {
    const m = active(st, c);
    if (m.hp <= 0 || !held(m).lum || (!m.status && !m.v.conf)) return;
    const it = m.item;
    dropItem(st, c, ev);
    m.status = null; m.v.conf = 0;
    ev.push(['status', c, st.sides[c].act, null]);
    ev.push(['msg', '¡{x} se ha curado gracias a su {x}!', ref(st, c), { hi: it }]);
  }

  /** Essaie d'infliger un statut (brn, par, psn, tox, slp, frz). quiet : sans message d'échec. */
  function tryStatus(st, c, s, ev, quiet, src) {
    const m = active(st, c), f = ab(m, src != null && src !== c ? active(st, src) : null);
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
    if (f.noSt && f.noSt.includes(s)) {
      if (!quiet) { showAbil(st, c, ev); ev.push(['msg', 'No afecta a {x}…', ref(st, c)]); }
      return false;
    }
    m.status = s;
    if (s === 'slp') m.slp = rint(st, B.sleep[0], B.sleep[1]) + 1;
    if (s === 'tox') m.toxN = 0;
    ev.push(['status', c, st.sides[c].act, s]);
    ev.push(['msg', STATUS_GOT[s], ref(st, c)]);
    // Synchro : il renvoie brûlure, paralysie et poison à celui qui les lui a donnés.
    if (src != null && src !== c && f.sync && ['brn', 'par', 'psn', 'tox'].includes(s)) { showAbil(st, c, ev); tryStatus(st, src, s, ev, true, c); }
    lumCheck(st, c, ev);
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

  function confuse(st, c, ev, quiet, src) {
    const m = active(st, c);
    if (m.hp <= 0) return;
    if (m.v.conf) { if (!quiet) ev.push(['msg', '¡{x} ya está confuso!', ref(st, c)]); return; }
    if (ab(m, src != null && src !== c ? active(st, src) : null).noConf) { if (!quiet) { showAbil(st, c, ev); ev.push(['msg', 'No afecta a {x}…', ref(st, c)]); } return; }
    if (src != null && src !== c && m.v.sub) { if (!quiet) ev.push(['msg', '¡Pero falló!']); return; }
    m.v.conf = rint(st, B.confTurns[0], B.confTurns[1]);
    ev.push(['msg', '¡{x} está confuso!', ref(st, c)]);
    lumCheck(st, c, ev);
  }

  /** Change des crans de stats (src : le camp qui le fait). Rend vrai si quelque chose a changé. */
  function boost(st, c, k, n, ev, quiet, src) {
    const m = active(st, c);
    if (m.hp <= 0) return false;
    const f = ab(m);
    if (n < 0 && src !== c && f.noDrop && (f.noDrop === 'all' || f.noDrop.includes(k))) {
      if (!quiet) { showAbil(st, c, ev); ev.push(['msg', '¡{x} no ve bajar su {x}!', ref(st, c), STAT_NAME[k]]); }
      return false;
    }
    const was = m.v.b[k];
    m.v.b[k] = Math.max(-B.stageMax, Math.min(B.stageMax, was + n));
    const d = m.v.b[k] - was;
    if (!d) {
      if (!quiet) ev.push(['msg', n > 0 ? '¡{x} no puede subir más su {x}!' : '¡{x} no puede bajar más su {x}!', ref(st, c), STAT_NAME[k]]);
      return false;
    }
    ev.push(['stat', c, k, d]);
    ev.push(['msg', d >= 2 ? '¡{x} ve subir mucho su {x}!' : d > 0 ? '¡{x} ve subir su {x}!' : d <= -2 ? '¡{x} ve bajar mucho su {x}!' : '¡{x} ve bajar su {x}!', ref(st, c), STAT_NAME[k]]);
    // Acharné / Battant : +2 quand l'adversaire lui baisse une stat.
    if (d < 0 && src != null && src !== c && f.defiant) { showAbil(st, c, ev); boost(st, c, f.defiant, 2, ev, true, c); }
    return true;
  }

  function setWeather(st, id, c, ev) {
    if (wIs(st, id)) return false;
    const w = B.weather[id];
    st.weather = { id, t: held(active(st, c)).rock === id ? w.rock : w.turns };
    ev.push(['weather', id]);
    ev.push(['msg', W_START[id]]);
    return true;
  }

  // ---------------- entrer / sortir ----------------
  /** Envoie la place i du camp c. first : sans retour du précédent ni pièges (début, remplacement d'un K.O.). */
  function sendIn(st, c, i, ev, first) {
    const s = st.sides[c];
    const old = s.team[s.act];
    if (!first && old) {
      const alive = old.hp > 0;
      leave(st, c, old, ev);
      if (alive) ev.push(['out', c]);
    }
    s.act = i;
    const m = s.team[i];
    m.v = freshVol();
    m.fainted = m.hp <= 0;
    ev.push(['in', c, i, pub(m)]);
    if (!first) { entryHazards(st, c, ev); entry(st, c, ev); }
  }
  /** En sortant : Médic Nature, Régé-Force ; les effets du terrain s'oublient. */
  function leave(st, c, old, ev) {
    const f = ab(old), i = st.sides[c].act;
    if (old.hp > 0 && f.cure && old.status) { old.status = null; ev.push(['status', c, i, null]); }
    if (old.hp > 0 && f.regen && old.hp < old.st.hp) { old.hp = Math.min(old.st.hp, old.hp + Math.floor(old.st.hp * f.regen)); ev.push(['hp', c, i, old.hp]); }
    old.v = freshVol();
    if (old.status === 'tox') old.toxN = 0;
  }
  /** En arrivant : Intimidation, météo, Ballon. */
  function entry(st, c, ev) {
    const m = active(st, c), f = ab(m), o = 1 - c;
    if (m.hp <= 0) return;
    if (f.intim && active(st, o).hp > 0) { showAbil(st, c, ev); boost(st, o, 'atk', -1, ev, false, c); }
    if (f.weather && !wIs(st, f.weather)) { showAbil(st, c, ev); setWeather(st, f.weather, c, ev); }
    if (held(m).balloon) ev.push(['msg', '¡{x} flota gracias a su {x}!', ref(st, c), { hi: m.item }]);
  }

  function entryHazards(st, c, ev) {
    const s = st.sides[c], m = active(st, c), i = s.act;
    if (m.hp <= 0 || ab(m).guard) return;
    const grounded = !m.types.includes('flying') && ab(m).imm !== 'ground' && !held(m).balloon;
    if (s.rocks) {
      const e = typeMul('rock', m.types);
      setHp(st, c, i, m.hp - Math.max(1, Math.floor(m.st.hp * B.rocks * e)), ev);
      ev.push(['msg', '¡Unas piedras puntiagudas han herido a {x}!', M(c, i)]);
      if (faintCheck(st, c, ev)) return;
    }
    if (s.spikes && grounded) {
      setHp(st, c, i, m.hp - Math.max(1, Math.floor(m.st.hp * B.spikes[s.spikes])), ev);
      ev.push(['msg', '¡Las púas han herido a {x}!', M(c, i)]);
      if (faintCheck(st, c, ev)) return;
    }
    if (s.tspikes && grounded) {
      if (m.types.includes('poison')) { s.tspikes = 0; ev.push(['msg', '¡{x} ha absorbido las púas tóxicas!', M(c, i)]); }
      else tryStatus(st, c, s.tspikes >= 2 ? 'tox' : 'psn', ev, true, c);
    }
  }

  // ---------------- choix possibles ----------------
  /** Pourquoi une attaque ne peut pas être choisie : '' (elle peut), 'pp', 'lock', 'taunt', 'vest'. */
  function blocked(u, i) {
    const s = u.moves[i];
    if (!s || s.pp <= 0) return 'pp';
    if (u.v.lock >= 0 && u.v.lock !== i && u.moves[u.v.lock] && u.moves[u.v.lock].pp > 0) return 'lock';
    const m = move(s.id);
    if (m.c === 't' && u.v.taunt > 0) return 'taunt';
    if (m.c === 't' && held(u).vest) return 'vest';
    return '';
  }
  /** Ce que le camp c peut faire maintenant : { locked, moves[], why[], struggle, trapped, switch[], items } */
  function legal(st, c) {
    const s = st.sides[c], u = active(st, c);
    const locked = u.hp > 0 && (u.v.rech > 0 || u.v.charge >= 0 || u.v.ramp > 0);
    const why = u.moves.map((m, i) => blocked(u, i));
    const moves = why.map(w => !w);
    const trapped = st.phase === 'choose' && u.hp > 0 && u.v.trap > 0;
    const sw = s.team.map((m, i) => i !== s.act && m.hp > 0 && !trapped);
    return { locked, moves, why, struggle: !moves.some(Boolean), trapped, switch: sw, items: Object.assign({}, s.bag) };
  }

  /** Un objet du Sac peut-il servir sur ce Pokémon ? */
  function itemOk(st, c, id, i) {
    const it = B.bag.find(x => x.id === id), m = st.sides[c].team[i];
    if (!it || !m || !(st.sides[c].bag[id] > 0)) return false;
    if (it.revive) return m.hp <= 0;
    if (m.hp <= 0) return false;
    const act = i === st.sides[c].act;
    // Objets de combat : seulement le Pokémon au combat, et s'il peut encore monter.
    if (it.boost) return act && Object.keys(it.boost).some(k => m.v.b[k] < B.stageMax);
    if (it.dire) return act && !m.v.dire;
    return !!(it.heal && m.hp < m.st.hp) || cures(it, m.status) || (it.cure === true && act && m.v.conf > 0)
      || !!(it.pp && m.moves.some(s => s.pp < s.max));
  }

  /** Cet objet soigne-t-il ce statut ? (cure : true = tous, sinon une liste) */
  function cures(it, status) {
    return !!(it.cure && status && (it.cure === true || it.cure.includes(status)));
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
      for (const c of [0, 1]) { const m = active(st, c); m.v.moved = false; m.v.flinch = 0; m.v.last = null; m.v.protecting = 0; }
      const q = [];
      for (const c of [0, 1]) {
        const a = normalize(st, c, acts[c]);
        const u = active(st, c);
        let pri = 7, qc = false;
        if (a.t === 'move') {
          const m = a.i >= 0 ? move(u.moves[a.i].id) : null;
          pri = m ? (m.pr || 0) + (m.c === 't' && ab(u).prankster ? 1 : 0) : 0;
          qc = !!(held(u).quick && rnd(st) < held(u).quick);
          u.v.last = m || (u.v.rech ? null : STRUGGLE);
        }
        q.push({ c, a, pri, qc, spe: speed(st, u), tie: rnd(st) });
      }
      q.sort((x, y) => y.pri - x.pri || (y.qc - x.qc) || y.spe - x.spe || x.tie - y.tie);
      st.queue = q.map(e => ({ c: e.c, a: e.a, who: st.sides[e.c].act, qc: e.qc }));
    } else if (st.phase === 'pivot') {
      const c = st.wait, b = bench(st, c);
      const i = acts[c] && b.includes(acts[c].i) ? acts[c].i : b[0];
      if (i != null) sendIn(st, c, i, ev);
      if (checkOver(st, ev)) return ev;
    } else if (st.phase === 'replace') {
      const order = [0, 1].filter(c => st.need[c]);
      for (const c of order) {
        const b = bench(st, c);
        const i = acts[c] && b.includes(acts[c].i) ? acts[c].i : b[0];
        if (i != null) sendIn(st, c, i, ev, true);
      }
      // Les pièges et les talents d'arrivée, une fois les deux sur le terrain.
      for (const c of order) entryHazards(st, c, ev);
      for (const c of speedOrder(st)) if (order.includes(c)) entry(st, c, ev);
      if (checkOver(st, ev)) return ev;
      if ([0, 1].some(c => active(st, c).hp <= 0)) { st.need = [0, 1].map(c => active(st, c).hp <= 0); return ev; }
      newTurn(st);
      return ev;
    }
    run(st, ev);
    return ev;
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
      if (e.a.t === 'switch') { sendIn(st, e.c, e.a.i, ev); if (checkOver(st, ev)) return; continue; }
      if (e.a.t === 'item') { useItem(st, e.c, e.a, ev); continue; }
      // (Pokémon K.O., déjà passé, ou remplacé de force entre-temps : son attaque est perdue.)
      if (u.hp <= 0 || u.v.moved || e.who !== st.sides[e.c].act) continue;
      u.v.moved = true;
      if (e.qc) ev.push(['msg', '¡{x} ha actuado primero gracias a su {x}!', ref(st, e.c), { hi: u.item }]);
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
    if (it.heal && m.hp < m.st.hp) {
      const before = m.hp;
      setHp(st, c, a.i, m.hp + it.heal, ev);
      ev.push(['msg', '{x} ha recuperado {x} PS.', M(c, a.i), m.hp - before]);
    }
    const conf = it.cure === true && a.i === s.act && m.v.conf > 0;
    if (cures(it, m.status) || conf) {
      if (cures(it, m.status)) { m.status = null; m.toxN = 0; }
      if (conf) m.v.conf = 0;
      ev.push(['status', c, a.i, m.status]);
      ev.push(['msg', '¡{x} se ha curado!', M(c, a.i)]);
    }
    if (it.pp) {
      for (const sl of m.moves) sl.pp = Math.min(sl.max, sl.pp + it.pp);
      ev.push(['msg', '¡{x} ha recuperado PP!', M(c, a.i)]);
    }
    if (it.boost) for (const [k, n] of Object.entries(it.boost)) boost(st, c, k, n, ev, false, c);
    if (it.dire) {
      m.v.dire = it.dire;
      ev.push(['msg', '¡{x} se está concentrando para dar golpes críticos!', M(c, a.i)]);
    }
  }

  /** Le Pokémon du camp c utilise l'attaque i (−1 : Lutte). Rend vrai s'il doit revenir (Demi-Tour). */
  function doMove(st, c, i, ev) {
    const u = active(st, c), uv = u.v, me = ref(st, c);
    if (uv.rech) { uv.rech = 0; ev.push(['msg', '¡{x} necesita recuperarse!', me]); return false; }
    const slot = i >= 0 ? u.moves[i] : null;
    const m = slot ? move(slot.id) : STRUGGLE;
    // Statuts qui empêchent d'attaquer.
    if (u.status === 'slp') {
      u.slp--;
      if (u.slp <= 0) { u.status = null; ev.push(['status', c, st.sides[c].act, null]); ev.push(['msg', '¡{x} se ha despertado!', me]); }
      else if (m.sleepTalk) {
        // Blabla Dodo : une autre de ses attaques, au hasard.
        ev.push(['msg', '¡{x} usó {x}!', me, { mv: m.id }]);
        if (slot) slot.pp = Math.max(0, slot.pp - 1);
        const ok = u.moves.map((s, k) => k).filter(k => { const x = move(u.moves[k].id); return !x.sleepTalk && !x.charge && !x.rest && !x.rampage; });
        if (!ok.length) { ev.push(['msg', '¡Pero falló!']); return false; }
        const k = ok[Math.floor(rnd(st) * ok.length)];
        return useMove(st, c, move(u.moves[k].id), k, ev, true);
      } else { ev.push(['msg', '{x} está dormido como un tronco.', me]); stopLocks(u); return false; }
    }
    if (u.status === 'frz') {
      const thaws = ['flame-wheel', 'sacred-fire', 'flare-blitz', 'scald'].includes(m.id);
      if (thaws || rnd(st) < B.thaw) { u.status = null; ev.push(['status', c, st.sides[c].act, null]); ev.push(['msg', '¡{x} se ha descongelado!', me]); }
      else { ev.push(['msg', '¡{x} está congelado!', me]); stopLocks(u); return false; }
    }
    if (uv.flinch) {
      ev.push(['msg', '¡{x} se amedrentó y no se movió!', me]);
      if (ab(u).steadfast) { showAbil(st, c, ev); boost(st, c, 'spe', 1, ev, true, c); }
      stopLocks(u); return false;
    }
    if (uv.conf) {
      uv.conf--;
      if (!uv.conf) ev.push(['msg', '¡{x} ya no está confuso!', me]);
      else {
        ev.push(['msg', '¡{x} está confuso!', me]);
        if (rnd(st) < B.confSelf) {
          const r = damage(st, u, u, { type: null, p: B.confPower, c: 'p', self: 'conf' }, {});
          u.hp = Math.max(0, u.hp - r.dmg);
          ev.push(['anim', c, 'confuse', c]);
          ev.push(['hit', c, st.sides[c].act, u.hp, 1, false]);
          ev.push(['msg', '¡Está tan confuso que se ha herido a sí mismo!']);
          stopLocks(u);
          faintCheck(st, c, ev);
          return false;
        }
      }
    }
    if (u.status === 'par' && rnd(st) < B.paraSkip) { ev.push(['msg', '¡{x} está paralizado! ¡No se puede mover!', me]); stopLocks(u); return false; }
    // (Provoc arrivé entre-temps : plus d'attaque de statut.)
    if (slot && m.c === 't' && uv.taunt > 0) { ev.push(['msg', '¡{x} no puede usar {x} por la provocación!', me, { mv: m.id }]); return false; }

    const cont = (uv.charge === i && i >= 0) || uv.ramp > 0;
    if (slot && !cont) {
      slot.pp = Math.max(0, slot.pp - 1);
      const foe = active(st, 1 - c);
      if (foe.hp > 0 && ab(foe).pressure && !m.self) slot.pp = Math.max(0, slot.pp - 1);
    }
    if (i < 0) ev.push(['msg', '¡A {x} no le quedan movimientos!', me]);
    if (held(u).choice && i >= 0 && uv.lock < 0) uv.lock = i;
    return useMove(st, c, m, i, ev, false);
  }

  /** L'attaque elle-même (aussi appelée par Blabla Dodo). */
  function useMove(st, c, m, i, ev, called) {
    const u = active(st, c), uv = u.v, o = 1 - c, me = ref(st, c), fu = ab(u);
    ev.push(['msg', '¡{x} usó {x}!', me, { mv: m.id }]);
    if (!m.protect) uv.prot = 0;

    // Tour de préparation (Lance-Soleil, sauf au soleil ; Géo-Contrôle ; Revenant).
    if (m.charge && uv.charge !== i && !(m.charge === 'solar' && wIs(st, 'sun')) && !called) {
      uv.charge = i;
      ev.push(['charge', c]);
      ev.push(['msg', m.charge === 'solar' ? '¡{x} está absorbiendo luz!' : m.charge === 'geo' ? '¡{x} está acumulando energía!' : '¡{x} se ha esfumado!', me]);
      return false;
    }
    if (m.charge) uv.charge = -1;

    const t = active(st, o), ti = st.sides[o].act, foe = ref(st, o), ft = ab(t, u);
    const selfMove = m.self || (m.c === 't' && (m.weather || m.hazard));

    // Attaques de statut sur soi ou le terrain.
    if (m.c === 't' && selfMove) { statusSelf(st, c, m, ev); return false; }

    if (t.hp <= 0) { ev.push(['msg', '¡Pero no hay objetivo!']); stopLocks(u); return false; }
    if (m.sucker && (t.v.moved || !t.v.last || t.v.last.c === 't')) { ev.push(['msg', '¡Pero falló!']); return false; }
    if (m.fakeOut && uv.turns > 0) { ev.push(['msg', '¡Pero falló!']); return false; }
    if (t.v.protecting) { ev.push(['protect', o]); ev.push(['msg', '¡{x} se ha protegido!', foe]); stopLocks(u); return false; }

    // Talents qui absorbent un type (Absorb Volt, Torche, Paratonnerre, Lévitation...).
    let type = m.type;
    if (fu.ate && type === 'normal' && m.c !== 't') type = fu.ate;
    if (ft.imm && ft.imm === type && !m.struggle) {
      showAbil(st, o, ev);
      if (ft.absorb) { if (!heal(st, o, ft.absorb, ev, '¡{x} ha recuperado PS!')) ev.push(['msg', 'No afecta a {x}…', foe]); }
      else if (ft.up) boost(st, o, ft.up[0], ft.up[1], ev, false, o);
      else if (ft.fire) { t.v.flash = 1; ev.push(['msg', '¡{x} potencia sus ataques de tipo Fuego!', foe]); }
      else ev.push(['msg', 'No afecta a {x}…', foe]);
      stopLocks(u);
      return false;
    }

    // Précision.
    if (m.a && !fu.noGuard && !ab(t).noGuard) {
      let acc = m.a;
      if (m.wAcc && st.weather) { if (st.weather.id === m.wAcc[0]) acc = 0; else if (st.weather.id === m.wAcc[1]) acc = 50; }
      if (acc) {
        acc *= accStage(Math.max(-6, Math.min(6, uv.b.acc - (fu.unaware ? 0 : t.v.b.eva))));
        if (fu.eyes) acc *= 1.3;
        if (fu.hustle && m.c === 'p') acc *= 0.8;
        if (ft.weva && wIs(st, ft.weva)) acc *= 0.8;
        if (rnd(st) * 100 >= acc) { ev.push(['msg', '¡{x} ha fallado!', me]); stopLocks(u); return false; }
      }
    }

    if (m.c === 't') { statusFoe(st, c, m, ev); return false; }

    // Attaque qui fait des dégâts.
    const eff0 = m.struggle ? 1 : effOf(type, t, u);
    if (!eff0) {
      if (ft.wonder && typeMul(type, t.types) > 0) showAbil(st, o, ev);
      ev.push(['msg', 'No afecta a {x}…', foe]); stopLocks(u); return false;
    }
    ev.push(['anim', c, m.id, o]);
    let hits = 1;
    if (m.hits) hits = m.hits[0] === m.hits[1] ? m.hits[0] : fu.skill ? m.hits[1] : (r => r < 0.35 ? 2 : r < 0.7 ? 3 : r < 0.85 ? 4 : 5)(rnd(st));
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
        let d = Math.min(t.hp, r.dmg), hung = null;
        // Fermeté / Ceinture Force : il tient à 1 PV quand il avait tous ses PV.
        if (d >= t.hp && t.hp === t.st.hp && t.hp > 1) {
          if (ab(t, u).sturdy) { d = t.hp - 1; hung = 'abil'; }
          else if (held(t).sash) { d = t.hp - 1; hung = t.item; }
        }
        t.hp -= d; total += d;
        ev.push(['hit', o, ti, t.hp, r.eff, r.crit]);
        if (hung === 'abil') { showAbil(st, o, ev); ev.push(['msg', '¡{x} ha aguantado el golpe!', foe]); }
        else if (hung) { dropItem(st, o, ev); ev.push(['msg', '¡{x} ha aguantado gracias a su {x}!', foe, { hi: hung }]); }
        if (held(t).balloon) { const it = t.item; dropItem(st, o, ev); ev.push(['msg', '¡El {x} de {x} ha explotado!', { hi: it }, foe]); }
      }
      if (r.crit) ev.push(['msg', '¡Un golpe crítico!']);
    }
    if (eff > 1) ev.push(['msg', '¡Es muy eficaz!']);
    else if (eff < 1) ev.push(['msg', 'No es muy eficaz…']);
    if (hits > 1) ev.push(['msg', '¡Ha golpeado {x} veces!', n]);

    const hu = held(u);
    // Absorbe / contrecoup / Lutte / Grelot Coque / Orbe Vie.
    if (m.dr > 0 && total > 0 && u.hp > 0 && u.hp < u.st.hp) {
      setHp(st, c, st.sides[c].act, u.hp + Math.max(1, Math.floor(total * m.dr / 100)), ev);
      ev.push(['msg', '¡{x} ha absorbido la energía de {x}!', me, foe]);
    } else if (m.dr < 0 && total > 0 && !fu.rockHead && !fu.guard) {
      setHp(st, c, st.sides[c].act, u.hp - Math.max(1, Math.floor(total * -m.dr / 100)), ev);
      ev.push(['msg', '¡{x} también se ha hecho daño!', me]);
    }
    if (m.struggle) {
      setHp(st, c, st.sides[c].act, u.hp - Math.max(1, Math.floor(u.st.hp / 4)), ev);
      ev.push(['msg', '¡{x} también se ha hecho daño!', me]);
    }
    if (hu.bell && total > 0 && u.hp > 0 && u.hp < u.st.hp) {
      setHp(st, c, st.sides[c].act, u.hp + Math.max(1, Math.floor(total * hu.bell)), ev);
      ev.push(['msg', '¡{x} ha recuperado PS gracias a su {x}!', me, { hi: u.item }]);
    }
    if (hu.orb && total > 0 && u.hp > 0 && !(fu.sheer && m.second)) chip(st, c, hu.recoil, ev, '¡{x} ha perdido PS por su {x}!', [{ hi: u.item }]);

    // Au contact : Statik, Corps Ardent, Peau Dure, Casque Brut...
    if (m.contact && total > 0 && !subHit && u.hp > 0) {
      const tc = ab(t).contact;
      if (tc) {
        if (tc[0] === 'dmg') { if (!fu.guard) { showAbil(st, o, ev); chip(st, c, tc[1], ev, '¡{x} se ha hecho daño!'); } }
        else if (rnd(st) * 100 < tc[1]) {
          const s = tc[0] === 'spore' ? ['slp', 'par', 'psn'][Math.floor(rnd(st) * 3)] : tc[0];
          if (!u.status) { showAbil(st, o, ev); tryStatus(st, c, s, ev, true, o); }
        }
      }
      if (held(t).helmet && u.hp > 0) chip(st, c, held(t).helmet, ev, '¡{x} se ha hecho daño con el {x}!', [{ hi: t.item }]);
    }

    const tDown = faintCheck(st, o, ev, c);
    if (!tDown && !subHit && t.hp > 0) {
      // Assurance Faiblesse, Cœur Noble, Baie Sitrus.
      if (eff > 1 && held(t).policy) {
        const it = t.item; dropItem(st, o, ev);
        ev.push(['msg', '¡{x} ha usado su {x}!', foe, { hi: it }]);
        boost(st, o, 'atk', 2, ev, true, o); boost(st, o, 'spa', 2, ev, true, o);
      }
      if (type === 'dark' && ab(t).justified) { showAbil(st, o, ev); boost(st, o, 'atk', 1, ev, true, o); }
      berryCheck(st, o, ev);
      // Effets en plus (pas à travers un clone, ni avec Sans Limite).
      if (!(fu.sheer && m.second)) {
        const k = fu.serene ? 2 : 1;
        const ail = m.tox ? 'tox' : AIL[m.ail];
        const ch = (m.ailc || 0) * k;
        if (ail && (!m.ailc || rnd(st) * 100 < ch)) tryStatus(st, o, ail, ev, true, c);
        if (m.ail === 'confusion' && (!m.ailc || rnd(st) * 100 < ch)) confuse(st, o, ev, true, c);
        if (m.ail === 'trap' && !t.v.trap) {
          t.v.trap = rint(st, B.trapTurns[0], B.trapTurns[1]); t.v.trapMove = m.id;
          ev.push(['msg', '¡{x} ha quedado atrapado!', foe]);
        }
        if (m.fl && !t.v.moved && !ab(t, u).noFlinch && rnd(st) * 100 < m.fl * k) t.v.flinch = 1;
        if (m.st && !(m.m === 'damage-raise' || m.selfSt) && (!m.sc || rnd(st) * 100 < m.sc * k)) for (const [s, d] of m.st) boost(st, o, s, d, ev, true, c);
      }
      if (m.knock && t.item) { const it = t.item; dropItem(st, o, ev); ev.push(['msg', '¡{x} ha hecho caer el {x} de {x}!', me, { hi: it }, foe]); }
    }
    if (m.st && (m.m === 'damage-raise' || m.selfSt) && u.hp > 0 && !(fu.sheer && m.second) && (!m.sc || rnd(st) * 100 < m.sc * (fu.serene ? 2 : 1))) {
      for (const [s, d] of m.st) boost(st, c, s, d, ev, true, c);
    }
    faintCheck(st, c, ev);
    berryCheck(st, c, ev);

    if (m.recharge && u.hp > 0) uv.rech = 1;
    if (m.spin && u.hp > 0) {
      const s = st.sides[c];
      if (uv.trap) { uv.trap = 0; ev.push(['msg', '¡{x} se ha liberado!', me]); }
      if (uv.seed) uv.seed = 0;
      if (s.spikes || s.tspikes || s.rocks) { s.spikes = 0; s.tspikes = 0; s.rocks = 0; ev.push(['msg', '¡{x} ha retirado las púas!', me]); }
    }
    if (m.rampage && u.hp > 0 && !called) {
      if (!uv.ramp) { uv.ramp = rint(st, 2, 3); uv.rampMove = i; }
      uv.ramp--;
      if (!uv.ramp) { uv.rampMove = -1; ev.push(['msg', '¡{x} está agotado!', me]); confuse(st, c, ev, true, c); }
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

  /** Attaque de statut sur soi (Danse Lames, Abri, Repos...) ou sur le terrain (Picots, météo). */
  function statusSelf(st, c, m, ev) {
    const u = active(st, c), me = ref(st, c), o = 1 - c;
    if (m.weather) {
      if (!setWeather(st, m.weather, c, ev)) ev.push(['msg', '¡Pero falló!']);
      return;
    }
    if (m.hazard) {
      const s = st.sides[o];
      const max = m.hazard === 'spikes' ? 3 : m.hazard === 'tspikes' ? B.toxicSpikesMax : 1;
      if (s[m.hazard] >= max) { ev.push(['msg', '¡Pero falló!']); return; }
      s[m.hazard]++;
      ev.push(['anim', c, m.id, o]);
      ev.push(['msg', m.hazard === 'spikes' ? '¡El equipo de {x} está rodeado de púas!' : m.hazard === 'tspikes'
        ? '¡El equipo de {x} está rodeado de púas tóxicas!' : '¡El equipo de {x} está rodeado de piedras puntiagudas!', { tr: o }]);
      return;
    }
    if (m.protect) {
      const foe = active(st, o);
      const last = foe.hp > 0 && foe.v.moved;          // (passer en dernier : ça rate)
      if (last || rnd(st) >= Math.pow(B.protect, u.v.prot)) { u.v.prot = 0; ev.push(['msg', '¡Pero falló!']); return; }
      u.v.prot++; u.v.protecting = 1;
      ev.push(['protect', c]);
      ev.push(['msg', '¡{x} se está protegiendo!', me]);
      return;
    }
    if (m.rest) {
      if (u.hp >= u.st.hp || u.status === 'slp' || (ab(u).noSt || []).includes('slp')) { ev.push(['msg', '¡Pero falló!']); return; }
      u.status = 'slp'; u.slp = B.rest + 1; u.toxN = 0;
      ev.push(['status', c, st.sides[c].act, 'slp']);
      setHp(st, c, st.sides[c].act, u.st.hp, ev);
      ev.push(['msg', '¡{x} se ha dormido y ha recuperado salud!', me]);
      return;
    }
    if (m.sleepTalk) { ev.push(['msg', '¡Pero falló!']); return; }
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
    if (m.heal || m.hl) {
      let pct = m.heal || m.hl;
      if (m.sunHeal && st.weather) pct = st.weather.id === 'sun' ? 66.7 : 25;
      ev.push(['anim', c, m.id, c]);
      let any = false;
      if (u.hp < u.st.hp) { setHp(st, c, st.sides[c].act, u.hp + Math.floor(u.st.hp * pct / 100), ev); ev.push(['msg', '¡{x} ha recuperado salud!', me]); any = true; }
      if (m.cure && u.status) { u.status = null; ev.push(['status', c, st.sides[c].act, null]); ev.push(['msg', '¡{x} se ha curado!', me]); any = true; }
      if (!any) ev.push(['msg', '¡{x} tiene la salud al máximo!', me]);
      return;
    }
    if (m.st) {
      ev.push(['anim', c, m.id, c]);
      for (const [k, d] of m.st) boost(st, c, k, d, ev, false, c);
      return;
    }
    ev.push(['msg', '¡Pero falló!']);
  }

  /** Attaque de statut sur l'adversaire (Cage-Éclair, Feu Follet, Toxik, Vampigraine, Provoc...). */
  function statusFoe(st, c, m, ev) {
    const o = 1 - c, t = active(st, o), foe = ref(st, o);
    if (m.force) { ev.push(['anim', c, m.id, o]); forceOut(st, o, ev); return; }
    if (m.defog) {
      ev.push(['anim', c, m.id, o]);
      boost(st, o, 'eva', -1, ev, true, c);
      for (const s of st.sides) { s.spikes = 0; s.tspikes = 0; s.rocks = 0; }
      ev.push(['msg', '¡{x} ha despejado el terreno!', ref(st, c)]);
      return;
    }
    // Cage-Éclair ne touche pas les types Sol.
    if (m.ail === 'paralysis' && !typeMul(m.type, t.types)) { ev.push(['msg', 'No afecta a {x}…', foe]); return; }
    if (t.v.sub && !m.taunt) { ev.push(['msg', '¡Pero falló!']); return; }
    ev.push(['anim', c, m.id, o]);
    if (m.seed) {
      if (t.types.includes('grass')) { ev.push(['msg', 'No afecta a {x}…', foe]); return; }
      if (t.v.seed) { ev.push(['msg', '¡Pero falló!']); return; }
      t.v.seed = 1;
      ev.push(['msg', '¡{x} ha sido infectado!', foe]);
      return;
    }
    if (m.taunt) {
      if (t.v.taunt) { ev.push(['msg', '¡Pero falló!']); return; }
      t.v.taunt = B.taunt + (t.v.moved ? 0 : 1);
      ev.push(['msg', '¡{x} ha caído en la provocación!', foe]);
      return;
    }
    const ail = m.tox ? 'tox' : AIL[m.ail];
    if (ail) { tryStatus(st, o, ail, ev, false, c); return; }
    if (m.ail === 'confusion') { confuse(st, o, ev, false, c); return; }
    if (m.st) { for (const [k, d] of m.st) boost(st, o, k, d, ev, false, c); return; }
    ev.push(['msg', '¡Pero falló!']);
  }

  /** Fin du tour : météo, Restes, Vampigraine, brûlure, poison, pièges, Provoc, Turbo, Mue, Orbes. */
  function endTurn(st, ev) {
    const order = speedOrder(st);
    const w = W(st);
    for (const c of order) {
      const m = active(st, c), f = ab(m);
      if (m.hp <= 0) continue;
      if (w && w.dmg && !w.safe.some(t => m.types.includes(t)) && !(f.wheal && wIs(st, f.wheal[0])) && !(f.weva && wIs(st, f.weva))) {
        chip(st, c, w.dmg, ev, W_HURT[st.weather.id]);
      }
      if (m.hp <= 0) continue;
      if (f.wheal && wIs(st, f.wheal[0]) && heal(st, c, f.wheal[1], ev)) { showAbil(st, c, ev); ev.push(['msg', '¡{x} ha recuperado PS!', ref(st, c)]); }
      if (f.dry && st.weather) {
        if (st.weather.id === 'rain' && heal(st, c, 1 / 8, ev)) { showAbil(st, c, ev); ev.push(['msg', '¡{x} ha recuperado PS!', ref(st, c)]); }
        if (st.weather.id === 'sun') { showAbil(st, c, ev); chip(st, c, 1 / 8, ev, '¡{x} se ha hecho daño!'); }
      }
    }
    for (const c of order) {
      const m = active(st, c), i = st.sides[c].act, me = ref(st, c), f = ab(m), h = held(m);
      if (m.hp <= 0) continue;
      if (m.v.ring) heal(st, c, B.ring, ev, '¡Acua Aro ha restaurado los PS de {x}!');
      if (h.heal && !h.berry) {
        if (h.poison && !m.types.includes('poison')) chip(st, c, h.hurt, ev, '¡{x} ha perdido PS por su {x}!', [{ hi: m.item }]);
        else heal(st, c, h.heal, ev, '¡{x} ha recuperado PS gracias a su {x}!', [{ hi: m.item }]);
        if (m.hp <= 0) continue;
      }
      if (m.v.seed) {
        const o = 1 - c, other = active(st, o);
        if (other.hp > 0 && !f.guard) {
          const d = Math.min(m.hp, Math.max(1, Math.floor(m.st.hp * B.seed)));
          setHp(st, c, i, m.hp - d, ev);
          ev.push(['msg', '¡Las drenadoras restan salud a {x}!', me]);
          if (other.hp < other.st.hp) setHp(st, o, st.sides[o].act, other.hp + d, ev);
          if (faintCheck(st, c, ev)) continue;
        }
      }
      if (m.status === 'brn' || m.status === 'psn' || m.status === 'tox') {
        if (m.status !== 'brn' && f.poisonHeal) {
          if (heal(st, c, 1 / 8, ev)) { showAbil(st, c, ev); ev.push(['msg', '¡{x} ha recuperado PS!', me]); }
          if (m.status === 'tox') m.toxN = Math.min(15, m.toxN + 1);
        } else if (!f.guard) {
          let d;
          if (m.status === 'tox') { m.toxN = Math.min(15, m.toxN + 1); d = Math.floor(m.st.hp * B.toxic * m.toxN); }
          else d = Math.floor(m.st.hp * (m.status === 'brn' ? B.burn : B.poison));
          setHp(st, c, i, m.hp - Math.max(1, d), ev);
          ev.push(['msg', m.status === 'brn' ? '¡{x} se resiente de la quemadura!' : '¡El veneno resta PS a {x}!', me]);
          if (faintCheck(st, c, ev)) continue;
        }
      }
      if (m.v.trap) {
        m.v.trap--;
        if (m.v.trap) {
          if (!f.guard) {
            setHp(st, c, i, m.hp - Math.max(1, Math.floor(m.st.hp * B.trap)), ev);
            ev.push(['msg', '¡{x} sufre el daño de {x}!', me, { mv: m.v.trapMove }]);
            if (faintCheck(st, c, ev)) continue;
          }
        } else ev.push(['msg', '¡{x} se ha liberado de {x}!', me, { mv: m.v.trapMove }]);
      }
      if (m.v.taunt && !--m.v.taunt) ev.push(['msg', '¡{x} ya no está provocado!', me]);
      if (f.speed && m.v.turns > 0) { showAbil(st, c, ev); boost(st, c, 'spe', 1, ev, true, c); }
      if (f.shed && m.status && rnd(st) < f.shed) { showAbil(st, c, ev); m.status = null; ev.push(['status', c, i, null]); ev.push(['msg', '¡{x} se ha curado!', me]); }
      if (h.status && !m.status) {
        const it = m.item;
        if (tryStatus(st, c, h.status, ev, true, c)) ev.push(['msg', '¡{x} ha sido afectado por su {x}!', me, { hi: it }]);
      }
      berryCheck(st, c, ev);
      m.v.turns++;
    }
    if (st.weather && --st.weather.t <= 0) { const id = st.weather.id; st.weather = null; ev.push(['weather', null]); ev.push(['msg', W_END[id]]); }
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
    if (m.fakeOut && u.v.turns > 0) return 0;
    const r = damage(st, u, t, m, { avg: true });
    if (!r.eff) return 0;
    const hits = m.hits ? (ab(u).skill ? m.hits[1] : (m.hits[0] + m.hits[1]) / 2) : 1;
    let acc = m.a ? m.a / 100 : 1;
    if (m.wAcc && st.weather && st.weather.id === m.wAcc[0]) acc = 1;
    return Math.min(1.2, r.dmg * hits / t.hp) * acc * (m.recharge || (m.charge && !(m.charge === 'solar' && wIs(st, 'sun'))) ? 0.6 : 1);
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
    const mine = best(st, u, t), theirs = best(st, t, u);
    const faster = speed(st, u) >= speed(st, t);
    const hpF = u.hp / u.st.hp;
    // Potion quand il est bas (et qu'il ne va pas gagner tout de suite).
    if (hpF < K.healAt && rnd(st) < K.heal && mine < t.hp / t.st.hp && !(faster && mine >= 0.9)) {
      // Le plus gros soin qui lui reste (Sac : js/data/battle.js).
      const it = B.bag.filter(x => x.heal && s.bag[x.id] > 0).sort((x, y) => y.heal - x.heal)[0];
      if (it) return { t: 'item', id: it.id, i: s.act };
    }
    // Relever un K.O. quand il ne reste plus grand monde.
    const dead = s.team.findIndex(m => m.hp <= 0);
    const rev = B.bag.find(x => x.revive && s.bag[x.id] > 0);
    if (dead >= 0 && rev && bench(st, c).length <= 1 && rnd(st) < 0.5) return { t: 'item', id: rev.id, i: dead };
    // Changer quand ça va très mal (il va tomber sans rien faire de bon), ou s'il est bloqué sur une attaque inutile.
    const doomed = theirs >= hpF && !faster && mine < t.hp / t.st.hp;
    const stuck = u.v.lock >= 0 && guess(st, u, t, move(u.moves[u.v.lock].id)) < 0.1;
    if (!L.trapped && ((mine < 0.25 && theirs > 0.6) || doomed || stuck) && rnd(st) < K.switchBad) {
      const b = bench(st, c).filter(i => score(st, s.team[i], t) > score(st, u, t) + 0.3);
      b.sort((x, y) => score(st, s.team[y], t) - score(st, s.team[x], t));
      if (b.length) return { t: 'switch', i: b[0] };
    }
    if (L.struggle) return { t: 'move', i: -1 };
    // Attaques : la plus forte, le K.O. avant tout, du statut quand c'est utile.
    const opts = u.moves.map((sl, i) => {
      if (!L.moves[i]) return null;
      const m = move(sl.id);
      let v = guess(st, u, t, m);
      const ko = v > 0 && v >= t.hp / t.st.hp - 0.02;
      if (ko) v += 1;
      if ((m.pr || 0) > 0 && ko && !faster) v += 0.6;                     // le finir avant qu'il frappe
      if (m.fakeOut && u.v.turns === 0) v += 0.25;
      if (m.pivot && v > 0 && score(st, u, t) < 0) v += 0.15;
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
    const u = active(st, c), t = active(st, 1 - c), hp = u.hp / u.st.hp, o = 1 - c;
    const danger = best(st, t, u);
    const ail = m.tox ? 'tox' : AIL[m.ail];
    if (m.protect) return u.v.prot ? 0 : (t.status === 'tox' || t.status === 'psn' || t.status === 'brn' || t.v.seed || held(u).heal) ? 0.35 : 0.08;
    if (m.rest) return hp < 0.35 && danger < 0.9 ? 0.6 : 0;
    if (m.heal || m.hl) return hp < 0.5 && danger < 0.6 ? 0.6 : hp < 0.7 ? 0.15 : 0;
    if (m.seed) return t.v.seed || t.types.includes('grass') || t.v.sub ? 0 : 0.3;
    if (m.taunt) return t.v.taunt ? 0 : t.moves.some(s => move(s.id).c === 't') ? 0.3 : 0.05;
    if (ail) return t.status || t.v.sub || (B.immune[ail] || []).some(x => t.types.includes(x)) || (ab(t).noSt || []).includes(ail) ? 0 : ail === 'slp' ? 0.5 : 0.35;
    if (m.ail === 'confusion') return t.v.conf ? 0 : 0.2;
    if (m.sub) return u.v.sub || hp < 0.5 ? 0 : 0.3;
    if (m.ring) return u.v.ring ? 0 : 0.2;
    if (m.hazard) {
      const have = st.sides[o][m.hazard];
      return bench(st, o).length > 1 && have < (m.hazard === 'spikes' ? 3 : m.hazard === 'tspikes' ? 2 : 1) ? (have ? 0.12 : 0.35) : 0;
    }
    if (m.weather) {
      if (wIs(st, m.weather)) return 0;
      const w = B.weather[m.weather];
      const gain = u.moves.some(s => w.mul && w.mul[move(s.id).type] > 1) || ab(u).wspe === m.weather;
      return gain ? 0.35 : 0.03;
    }
    if (m.defog) { const s = st.sides[c]; return s.spikes || s.tspikes || s.rocks ? 0.3 : 0; }
    if (m.force) return bench(st, o).length && Object.values(t.v.b).some(n => n > 0) ? 0.4 : 0;
    if (m.st && (m.self || m.st.every(([, n]) => n > 0))) {
      // Se renforcer quand il n'est pas en danger.
      return hp > 0.6 && danger < 0.45 && m.st.every(([k, n]) => n < 0 || u.v.b[k] < 2) ? 0.45 : 0;
    }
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
      const moves = autoMoves(p.dex, st, poolOf(p.dex, true));
      const slots = ((G.DEX_ABIL && G.DEX_ABIL[p.dex]) || []).filter(Boolean);
      const a = slots.length ? slots[Math.floor(rnd(st) * Math.min(2, slots.length))] : '';
      let i = '';
      if (K.items) {
        const hasStatus = moves.some(id => move(id).c === 't');
        const pick = B.botItems.filter(id => HELD[id] && !(hasStatus && (HELD[id].choice || HELD[id].vest)));
        const typed = B.held.find(h => h.type === p.types[0]);
        i = typed && rnd(st) < 0.3 ? typed.id : pick[Math.floor(rnd(st) * pick.length)] || '';
      }
      return { d: p.dex, m: moves, n: nat, s: rnd(st) < 1 / 64, a, i };
    });
  }

  return { create, begin, step, legal, itemOk, normalize, forfeit, ai, botTeam, autoMoves, poolOf, move, typeMul, effOf,
           damage, makeMon, canFight, pub, active, bench, learnExtra, STAT_NAME, HELD, isExtra: id => EXTRA.has(id) };
})();
