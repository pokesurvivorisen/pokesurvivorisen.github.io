// FORK : Texas Hold'em (js/systems/holdem.js). Charge le moteur sans navigateur, vérifie la
// valeur des mains, les blindes, les pots annexes, et joue des milliers de mains bot contre bot
// en vérifiant qu'aucun jeton ne se perd ni ne se crée (hors commission de Miaouss).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

function boot() {
  const sb = { G: {}, console, Math };
  vm.createContext(sb);
  for (const f of ['js/data/holdem.js', 'js/systems/holdem.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sb, { filename: f });
  return sb.G;
}
const G = boot();
const He = G.Holdem;

const R = { A: 14, K: 13, Q: 12, J: 11, T: 10 };
const cards = str => str.split(' ').map(x => ({ r: R[x[0]] || +x[0], s: x[1] }));
const val = str => He.value(cards(str));
const plain = x => JSON.parse(JSON.stringify(x));
/** Hasard reproductible. */
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

test('ordre des mains', () => {
  const order = [
    'As Kd 9h 7c 3s 2d 4h',      // hauteur
    '2s 2d 9h 7c 3s Kd 5h',      // paire
    '2s 2d 9h 9c 3s Kd 5h',      // double paire
    '2s 2d 2h 9c 3s Kd 5h',      // brelan
    'As 2d 3h 4c 5s Kd 9h',      // suite à l'As (la plus petite)
    '6s 2d 3h 4c 5s Kd 9h',      // suite au 6
    'As Ks 9s 7s 3s 2d 4h',      // couleur
    '2s 2d 2h 9c 9s Kd 5h',      // full
    '2s 2d 2h 2c 9s Kd 5h',      // carré
    '5h 6h 7h 8h 9h 2d 2s',      // quinte flush
    'Ts Js Qs Ks As 2d 2h'       // quinte flush royale
  ].map(val);
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], 'main ' + i);
  assert.equal(He.describe(val('Ts Js Qs Ks As 2d 2h'))[0], 'Escalera real');
  assert.deepEqual(plain(He.describe(val('2s 2d 9h 9c 3s Kd 5h'))), ['Doble pareja', '9-2']);
});

test('départages', () => {
  assert.ok(val('As Ad Kh 7c 3s 2d 4h') > val('As Ad Qh 7c 3s 2d 4h'));    // kicker
  assert.equal(val('As Ad Kh Qc Js 2d 3h'), val('Ac Ah Kd Qs Jh 4d 5c'));  // même main de 5 cartes
  assert.ok(val('9s 9d 9h 4c 4s 2d 2h') > val('8s 8d 8h Ac As 2d 2h'));    // full : le brelan d'abord
  assert.ok(val('3s 3d 3h 3c As 2d 2h') > val('3s 3d 3h 3c Ks Kd Kh'));    // carré : le kicker
  // deux brelans = full avec le plus haut en brelan
  assert.deepEqual(plain(He.describe(val('7s 7d 7h 5c 5s 5d 2h'))), ['Full', '7-5']);
  // meilleures 5 cartes : la couleur
  const c = cards('As Ks 9s 7s 3s 2s 4h');
  const five = He.bestFive(c).map(i => c[i].r).sort((a, b) => b - a);
  assert.deepEqual(plain(five), [14, 13, 9, 7, 3]);
});

const players = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, dex: 25, bot: i ? i % 8 : null }));
const stake = { buyIn: 2000, sb: 10, bb: 20 };

test('blindes et premier à parler', () => {
  const st = He.create(players(4), stake);
  He.step(st, rng(1));
  assert.equal(st.btn, 0); assert.equal(st.sbI, 1); assert.equal(st.bbI, 2);
  assert.equal(st.seats[1].bet, 10); assert.equal(st.seats[2].bet, 20);
  assert.equal(st.turn, 3);                                    // à gauche de la grosse blinde
  assert.ok(st.seats.every(s => s.hole.length === 2));
  // à deux : le bouton paie la petite blinde et parle en premier
  const hu = He.create(players(2), stake);
  He.step(hu, rng(2));
  assert.equal(hu.sbI, hu.btn);
  assert.equal(hu.turn, hu.btn);
});

test('la grosse blinde a la parole si tout le monde suit', () => {
  const st = He.create(players(3), stake);
  He.step(st, rng(3));                                        // bouton 0, sb 1, bb 2 : 0 parle
  assert.ok(He.act(st, 0, { t: 'c' }));
  assert.ok(He.act(st, 1, { t: 'c' }));
  assert.equal(st.turn, 2);
  const L = He.legal(st, 2);
  assert.ok(L.check && L.raise);
  assert.ok(He.act(st, 2, { t: 'k' }));
  assert.equal(st.phase, 'auto');
});

test('relance minimale et mise non suivie rendue', () => {
  const st = He.create(players(3), stake);
  He.step(st, rng(4));
  assert.equal(He.legal(st, 0).raise.min, 40);
  assert.ok(He.act(st, 0, { t: 'r', a: 100 }));                // relance de 80
  assert.equal(He.legal(st, 1).raise.min, 180);
  assert.ok(He.act(st, 1, { t: 'f' }));
  assert.ok(He.act(st, 2, { t: 'f' }));
  He.step(st);                                                 // collect : 80 rendus
  assert.deepEqual(plain(st.refund), { i: 0, a: 80 });
  He.step(st);                                                 // award
  assert.equal(st.seats[0].stack, 2000 + 30);
  assert.equal(st.rake, 0);                                     // pas de flop, pas de commission
});

test('pots annexes', () => {
  const st = He.create(players(3), stake);
  st.seats[0].total = 100; st.seats[1].total = 300; st.seats[2].total = 300;
  st.seats.forEach(s => { s.fold = false; });
  assert.deepEqual(plain(He.sidePots(st).map(p => [p.a, p.el.join()])), [[300, '0,1,2'], [400, '1,2']]);
  st.seats[2].fold = true; st.seats[2].total = 500;          // couché après avoir mis plus
  assert.deepEqual(plain(He.sidePots(st).map(p => [p.a, p.el.join()])), [[300, '0,1'], [600, '1']]);
});

test('des milliers de mains : aucun jeton perdu', () => {
  const sims = G.HOLDEM.botSims;
  G.HOLDEM.botSims = 60;
  const r = rng(7);
  let hands = 0, showdowns = 0, raked = 0;
  for (let game = 0; game < 30; game++) {
    const n = 2 + (game % 4);
    const st = He.create(players(n), stake);
    G.HOLDEM.botRebuy = false;
    let total = n * stake.buyIn, guard = 0;
    while (st.phase !== 'idle' && guard++ < 4000 && st.hand < 80) {
      if (st.phase === 'bet') {
        const i = st.turn;
        const L = He.legal(st, i);
        const a = He.decide(st, i, r);
        assert.ok(He.act(st, i, a), 'action refusée ' + JSON.stringify(a) + ' ' + JSON.stringify(L));
      } else {
        const before = st.step;
        He.step(st, r);
        if (before === 'award') {
          hands++; raked += st.rake;
          if (st.seats.filter(s => !s.fold).length > 1) showdowns++;
          total -= st.rake;
          const sum = st.seats.reduce((a, s) => a + s.stack, 0);
          assert.equal(sum, total, 'jetons après la main ' + st.hand);
          assert.ok(st.seats.every(s => s.stack >= 0 && Number.isInteger(s.stack)));
        }
      }
      // pendant la main : tapis + mises + pot = total
      const live = st.seats.reduce((a, s) => a + s.stack + s.bet, 0) + st.pot;
      if (st.step !== 'end' && st.step !== 'deal' && st.phase !== 'idle') assert.equal(live, total, 'jetons en cours de main');
    }
    G.HOLDEM.botRebuy = true;
  }
  assert.ok(hands > 300, 'mains jouées : ' + hands);
  assert.ok(showdowns > 30, 'abattages : ' + showdowns);
  assert.ok(raked > 0);
  G.HOLDEM.botSims = sims;
});

test('chances : As-As contre une main au hasard ≈ 85 %', () => {
  const eq = He.equity(cards('As Ah'), [], 1, 4000, rng(9));
  assert.ok(eq > 0.82 && eq < 0.88, String(eq));
});

test('vue : les cartes des autres cachées', () => {
  const st = He.create(players(3), stake);
  He.step(st, rng(5));
  const v = He.view(st, 1);
  assert.ok(v.seats[1].hole.every(c => c && c.r));
  assert.ok(v.seats[0].hole.every(c => c === null));
  assert.equal(v.deck, undefined);
});
