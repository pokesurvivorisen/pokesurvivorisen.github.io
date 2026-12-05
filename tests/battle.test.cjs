// FORK : Combat au tour par tour (js/systems/battle.js). Charge les données du jeu sans
// navigateur, puis vérifie la formule, les règles et des centaines de combats bot contre bot.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

function boot() {
  const noop = () => {};
  const sb = { G: {}, console, location: { pathname: '/', protocol: 'file:' }, navigator: { language: 'es', languages: ['es'] },
    localStorage: { getItem: () => null, setItem: noop }, document: { documentElement: {}, addEventListener: noop, createElement: () => ({ getContext: () => null }) },
    addEventListener: noop, matchMedia: () => ({ matches: false }), performance: { now: () => 0 }, setTimeout: noop, setInterval: noop };
  sb.window = sb;
  vm.createContext(sb);
  for (const f of ['js/core/util.js', 'js/data/fork-config.js', 'js/data/pokedex.js', 'js/data/sprites-meta.js', 'js/data/moves.js',
                   'js/data/natures.js', 'js/data/abilities.js', 'js/data/types.js', 'js/data/battle-dex.js', 'js/data/battle.js', 'js/systems/battle.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sb, { filename: f });
  }
  if (!sb.G.DEX_BY) { sb.G.DEX_BY = {}; for (const p of sb.G.DEX) sb.G.DEX_BY[p.dex] = p; }
  return sb.G;
}
const G = boot();
const Bt = G.Battle;

/** Joue un combat entier, les deux camps choisis par le bot. */
function play(a, b, seed) {
  const st = Bt.create({ name: 'A', mons: a }, { name: 'B', mons: b }, seed);
  const log = Bt.begin(st);
  let guard = 0;
  while (st.phase !== 'over' && guard++ < 600) {
    const acts = [0, 1].map(c => (st.need[c] ? Bt.ai(st, c) : null));
    log.push(...Bt.step(st, acts));
    for (const s of st.sides) for (const m of s.team) {
      assert.ok(Number.isInteger(m.hp) && m.hp >= 0 && m.hp <= m.st.hp, 'PV hors limites');
      for (const mv of m.moves) assert.ok(mv.pp >= 0, 'PP négatifs');
    }
  }
  return { st, log, turns: guard };
}

test('stats au niveau 50 comme dans les jeux', () => {
  // Carchacrok (Garchomp), base 108/130/95/80/85/102, 31 IV, 0 EV, nature neutre (Hardi).
  const m = Bt.makeMon({ d: 445, m: ['dragon-claw'], n: 'hardy' });
  assert.deepEqual({ ...m.st }, { hp: 183, atk: 150, def: 115, spa: 100, spd: 105, spe: 122 });
  // Nature Rigide (Adamant) : +10 % Attaque, −10 % Attaque Spéciale.
  const n = Bt.makeMon({ d: 445, m: ['dragon-claw'], n: 'adamant' });
  assert.equal(n.st.atk, 165); assert.equal(n.st.spa, 90);
});

test('table des types des jeux (×2, ×0,5, ×0)', () => {
  assert.equal(Bt.typeMul('electric', ['ground']), 0);
  assert.equal(Bt.typeMul('ice', ['dragon', 'ground']), 4);
  assert.equal(Bt.typeMul('fire', ['water']), 0.5);
  assert.equal(Bt.typeMul('fairy', ['dragon']), 2);
});

test('dégâts moyens dans la fourchette attendue', () => {
  const st = Bt.create({ name: 'A', mons: [{ d: 445, m: ['dragon-claw'], n: 'hardy' }] }, { name: 'B', mons: [{ d: 445, m: ['dragon-claw'], n: 'hardy' }] }, 1);
  const u = st.sides[0].team[0], t = st.sides[1].team[0];
  // Griffe Dragon (80) de Carchacrok sur Carchacrok : ×1,5 (même type) ×2 (Dragon sur Dragon).
  // Formule : floor(floor(22 × 80 × 150 / 115) / 50) + 2 = 47 ; ×0,85…1 ; ×1,5 ; ×2 → 117 à 141.
  for (let i = 0; i < 200; i++) {
    const r = Bt.damage(st, u, t, Bt.move('dragon-claw'));
    const base = r.crit ? 94 : 47;
    assert.ok(r.dmg >= Math.floor(Math.floor(Math.floor(base * 85 / 100) * 1.5) * 2) && r.dmg <= base * 3, String(r.dmg));
  }
});

test('le même état et les mêmes choix donnent le même combat', () => {
  const a = [{ d: 6, m: [] }, { d: 9, m: [] }], b = [{ d: 3, m: [] }, { d: 25, m: [] }];
  const x = play(a, b, 1234), y = play(a, b, 1234);
  assert.deepEqual(x.log, y.log);
  assert.equal(x.st.winner, y.st.winner);
});

test('des centaines de combats bot contre bot finissent sans erreur', () => {
  let seed = 99;
  for (let n = 0; n < 300; n++) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const size = 1 + (seed % 6);
    const mine = [];
    for (let i = 0; mine.length < size; i++) {
      const p = G.DEX[(seed + i * 7919) % G.DEX.length];
      if (G.BATTLE_BASE[p.dex] && !mine.some(m => m.d === p.dex)) mine.push({ d: p.dex, m: [] });
    }
    const foe = Bt.botTeam(mine, seed);
    assert.equal(foe.length, mine.length);
    const { st, turns } = play(mine, foe, seed);
    assert.equal(st.phase, 'over', 'combat sans fin (' + turns + ' tours)');
    assert.ok([0, 1, -1].includes(st.winner));
  }
});

test('Sac : une potion soigne et se consomme, un K.O. se relève', () => {
  const st = Bt.create({ name: 'A', mons: [{ d: 25, m: ['thunderbolt'] }, { d: 6, m: ['ember'] }] }, { name: 'B', mons: [{ d: 445, m: ['harden'] }] }, 5);
  Bt.begin(st);
  const m = st.sides[0].team[0];
  m.hp = 10;
  assert.equal(Bt.itemOk(st, 0, 'potion', 0), true);
  Bt.step(st, [{ t: 'item', id: 'potion', i: 0 }, { t: 'move', i: 0 }]);
  assert.equal(m.hp, 30);
  assert.equal(st.sides[0].bag.potion, G.BATTLE.bag.find(x => x.id === 'potion').n - 1);
  const z = st.sides[0].team[1];
  z.hp = 0;
  assert.equal(Bt.itemOk(st, 0, 'potion', 1), false);
  assert.equal(Bt.itemOk(st, 0, 'revive', 1), true);
  Bt.step(st, [{ t: 'item', id: 'revive', i: 1 }, { t: 'move', i: 0 }]);
  assert.equal(z.hp, Math.floor(z.st.hp / 2));
});

test('Sac : soins ciblés, PP, objets X et Directo', () => {
  const st = Bt.create({ name: 'A', mons: [{ d: 25, m: ['thunderbolt'] }, { d: 6, m: ['ember'] }] }, { name: 'B', mons: [{ d: 445, m: ['harden'] }] }, 7);
  Bt.begin(st);
  const m = st.sides[0].team[0], z = st.sides[0].team[1];
  // Un Antidote ne soigne pas la paralysie ; l'Antiparaliz, si.
  m.status = 'par';
  assert.equal(Bt.itemOk(st, 0, 'antidote', 0), false);
  assert.equal(Bt.itemOk(st, 0, 'paralyze-heal', 0), true);
  Bt.step(st, [{ t: 'item', id: 'paralyze-heal', i: 0 }, { t: 'move', i: 0 }]);
  assert.equal(m.status, null);
  // Élixir : rend des PP, inutile si rien ne manque.
  assert.equal(Bt.itemOk(st, 0, 'elixir', 1), false);
  z.moves[0].pp = 1;
  assert.equal(Bt.itemOk(st, 0, 'elixir', 1), true);
  Bt.step(st, [{ t: 'item', id: 'elixir', i: 1 }, { t: 'move', i: 0 }]);
  assert.equal(z.moves[0].pp, Math.min(z.moves[0].max, 11));
  // Objets X et Directo : seulement le Pokémon au combat.
  assert.equal(Bt.itemOk(st, 0, 'x-attack', 1), false);
  Bt.step(st, [{ t: 'item', id: 'x-attack', i: 0 }, { t: 'move', i: 0 }]);
  assert.equal(m.v.b.atk, 1);
  Bt.step(st, [{ t: 'item', id: 'dire-hit', i: 0 }, { t: 'move', i: 0 }]);
  assert.equal(m.v.dire, 2);
  // Rappel Max : tous les PV.
  z.hp = 0; z.fainted = true;
  Bt.step(st, [{ t: 'item', id: 'max-revive', i: 1 }, { t: 'move', i: 0 }]);
  assert.equal(z.hp, z.st.hp);
  // Chaque objet du Sac a un nom, une poche connue et une icône dessinée.
  const pockets = G.BATTLE.pockets.map(p => p[0]);
  for (const it of G.BATTLE.bag) {
    assert.ok(G.BATTLE.itemNames[it.id], it.id);
    assert.ok(pockets.includes(it.pocket), it.id);
  }
});

test('Demi-Tour demande un remplaçant au milieu du tour', () => {
  const st = Bt.create({ name: 'A', mons: [{ d: 212, m: ['u-turn'] }, { d: 6, m: ['ember'] }] }, { name: 'B', mons: [{ d: 143, m: ['harden'] }] }, 3);
  Bt.begin(st);
  Bt.step(st, [{ t: 'move', i: 0 }, { t: 'move', i: 0 }]);
  assert.equal(st.phase, 'pivot');
  assert.deepEqual([...st.need], [true, false]);
  const ev = Bt.step(st, [{ t: 'switch', i: 1 }, null]);
  assert.equal(st.sides[0].act, 1);
  assert.ok(ev.some(e => e[0] === 'in' && e[1] === 0));
  assert.equal(st.phase, 'choose');
});

test('abandon : l\'autre camp gagne', () => {
  const st = Bt.create({ name: 'A', mons: [{ d: 25, m: [] }] }, { name: 'B', mons: [{ d: 1, m: [] }] }, 8);
  Bt.begin(st);
  Bt.forfeit(st, 0);
  assert.equal(st.phase, 'over'); assert.equal(st.winner, 1);
});

// ---------------- talents, objets tenus, météo, attaques en plus ----------------
const mk = (a, b, seed = 11) => { const st = Bt.create({ name: 'A', mons: a }, { name: 'B', mons: b }, seed); const ev = Bt.begin(st); return { st, ev }; };

test('Intimidation baisse l\'Attaque adverse en arrivant', () => {
  const { st, ev } = mk([{ d: 130, m: ['bite'], a: 'intimidate' }], [{ d: 25, m: ['tackle'] }]);
  assert.ok(ev.some(e => e[0] === 'abil' && e[2] === 'intimidate'));
  assert.equal(st.sides[1].team[0].v.b.atk, -1);
});

test('Absorb Volt et Lévitation : immunisés', () => {
  const { st } = mk([{ d: 25, m: ['thunderbolt'] }], [{ d: 135, m: ['tackle'], a: 'volt-absorb' }]);
  const j = st.sides[1].team[0]; j.hp = j.st.hp - 10;
  Bt.step(st, [{ t: 'move', i: 0 }, { t: 'move', i: 0 }]);
  assert.ok(j.hp > j.st.hp - 10 || j.hp === j.st.hp, 'Absorb Volt soigne');
  const g = mk([{ d: 445, m: ['earthquake'] }], [{ d: 92, m: ['lick'], a: 'levitate' }]);
  Bt.step(g.st, [{ t: 'move', i: 0 }, { t: 'move', i: 0 }]);
  assert.equal(g.st.sides[1].team[0].hp, g.st.sides[1].team[0].st.hp);
});

test('Restes, Ceinture Force et objets Choix', () => {
  const { st } = mk([{ d: 445, m: ['earthquake', 'dragon-claw'], i: 'choice-band' }], [{ d: 143, m: ['harden'], i: 'leftovers' }]);
  const s = st.sides[1].team[0];
  Bt.step(st, [{ t: 'move', i: 0 }, { t: 'move', i: 0 }]);
  assert.deepEqual([...Bt.legal(st, 0).moves], [true, false]);
  assert.ok(s.hp > 0);
  const f = mk([{ d: 445, m: ['earthquake'], i: 'choice-band', n: 'adamant' }], [{ d: 25, m: ['tackle'], i: 'focus-sash' }]);
  Bt.step(f.st, [{ t: 'move', i: 0 }, { t: 'move', i: 0 }]);
  assert.equal(f.st.sides[1].team[0].hp, 1);
  assert.equal(f.st.sides[1].team[0].item, '');
});

test('Sable Volant lance la tempête de sable', () => {
  const { st } = mk([{ d: 248, m: ['crunch'], a: 'sand-stream' }], [{ d: 25, m: ['tackle'] }]);
  assert.equal(st.weather.id, 'sand');
  const p = st.sides[1].team[0], before = p.hp;
  Bt.step(st, [{ t: 'move', i: 0 }, { t: 'move', i: 0 }]);
  assert.ok(p.hp < before);
});

test('Abri bloque l\'attaque', () => {
  const { st } = mk([{ d: 445, m: ['protect'] }], [{ d: 25, m: ['thunderbolt'] }]);
  const g = st.sides[0].team[0];
  const ev = Bt.step(st, [{ t: 'move', i: 0 }, { t: 'move', i: 0 }]);
  assert.equal(g.hp, g.st.hp);
  assert.ok(ev.some(e => e[0] === 'protect'));
});

test('attaques en plus selon les vrais learnsets', () => {
  assert.ok(Bt.poolOf(445, true).includes('earthquake'));
  assert.ok(Bt.poolOf(6, true).includes('fire-blast'));
  assert.ok(!Bt.poolOf(25, true).includes('earthquake') || G.BATTLE_LEARN.dex[25]);
});
