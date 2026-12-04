/* ============ holdem.js — Texas Hold'em (moteur, sans dessin ni réseau) ============
 * FORK PokéSurvivor ISEN. Valeurs : js/data/holdem.js · écran : js/ui/holdem-ui.js.
 *
 * Règles du no limit classique :
 *   - le bouton tourne d'une place à chaque main ; petite blinde à sa gauche, grosse blinde ensuite
 *     (à deux : le bouton paie la petite blinde et parle en premier avant le flop) ;
 *   - deux cartes chacun, puis le flop (3), le turn (1) et la river (1), une carte brûlée avant chacun ;
 *   - à chaque tour : se coucher, parole, suivre, miser / relancer (relance minimale = la dernière
 *     relance, au moins la grosse blinde ; tapis à tout moment). Un tapis trop court pour une
 *     relance complète ne rouvre pas les relances de ceux qui ont déjà parlé ;
 *   - la mise que personne n'a suivie revient à son joueur ; pots annexes pour les tapis ;
 *   - abattage : la meilleure main de 5 cartes parmi les 7, partage à égalité (jeton en trop
 *     au premier gagnant à gauche du bouton).
 *
 * L'état est un objet simple (envoyé tel quel aux invités, cartes des autres cachées : view()).
 * Le déroulé : `phase` 'bet' (on attend `turn`) ou 'auto' (une étape `step` à jouer par
 * step(), qui rend le temps à attendre avant la suivante) ; 'idle' quand personne ne peut jouer.
 * Une carte : { r: 2..14 (14 = As), s: 's' pique · 'h' cœur · 'd' carreau · 'c' trèfle }.
 */
G.Holdem = (() => {
  const D = () => G.HOLDEM;
  const SUITS = ['s', 'h', 'd', 'c'];
  const B5 = 15 ** 5;

  function deck(rng = Math.random) {
    const d = [];
    for (const s of SUITS) for (let r = 2; r <= 14; r++) d.push({ r, s });
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }

  // ---------------- valeur d'une main ----------------
  /** Plus haute carte d'une suite dans le masque de rangs (l'As compte aussi pour 1), ou 0. */
  function straightHi(mask) {
    if (mask & (1 << 14)) mask |= 2;
    for (let hi = 14; hi >= 5; hi--) { const m = 31 << (hi - 4); if ((mask & m) === m) return hi; }
    return 0;
  }
  const topOf = (mask, n, skip = 0) => { const out = []; for (let r = 14; r >= 2 && out.length < n; r--) if ((mask & (1 << r)) && !(skip & (1 << r))) out.push(r); return out; };
  /**
   * Valeur de la meilleure main de 5 cartes parmi 5 à 7 : un nombre, plus grand = meilleur.
   * catégorie × 15⁵ + départages. Catégories : 0 hauteur, 1 paire, 2 double paire, 3 brelan,
   * 4 suite, 5 couleur, 6 full, 7 carré, 8 quinte flush.
   */
  function value(cards) {
    const cnt = new Array(15).fill(0), sm = { s: 0, h: 0, d: 0, c: 0 }, sn = { s: 0, h: 0, d: 0, c: 0 };
    let mask = 0;
    for (const c of cards) { cnt[c.r]++; mask |= 1 << c.r; sm[c.s] |= 1 << c.r; sn[c.s]++; }
    const pack = (cat, k) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 15 + (k[i] || 0); return v; };
    let fs = null;
    for (const s of SUITS) if (sn[s] >= 5) fs = s;
    if (fs) { const sf = straightHi(sm[fs]); if (sf) return pack(8, [sf]); }
    const quads = [], trips = [], pairs = [];
    for (let r = 14; r >= 2; r--) { if (cnt[r] === 4) quads.push(r); else if (cnt[r] === 3) trips.push(r); else if (cnt[r] === 2) pairs.push(r); }
    if (quads.length) return pack(7, [quads[0], ...topOf(mask, 1, 1 << quads[0])]);
    if (trips.length && (trips.length > 1 || pairs.length)) return pack(6, [trips[0], trips.length > 1 ? Math.max(trips[1], pairs[0] || 0) : pairs[0]]);
    if (fs) return pack(5, topOf(sm[fs], 5));
    const st = straightHi(mask);
    if (st) return pack(4, [st]);
    if (trips.length) return pack(3, [trips[0], ...topOf(mask, 2, 1 << trips[0])]);
    if (pairs.length >= 2) return pack(2, [pairs[0], pairs[1], ...topOf(mask, 1, (1 << pairs[0]) | (1 << pairs[1]))]);
    if (pairs.length) return pack(1, [pairs[0], ...topOf(mask, 3, 1 << pairs[0])]);
    return pack(0, topOf(mask, 5));
  }
  const category = v => Math.floor(v / B5);
  /** Les rangs de départage d'une valeur (le premier = la carte qui nomme la main). */
  const kickers = v => { const k = []; for (let i = 0; i < 5; i++) { k.unshift(v % 15); v = Math.floor(v / 15); } return k; };
  /** Les 5 cartes qui font la main (index dans `cards`). */
  function bestFive(cards) {
    const n = cards.length;
    if (n <= 5) return cards.map((_, i) => i);
    const v = value(cards);
    let found = null;
    const rec = (from, pick) => {
      if (found) return;
      if (pick.length === 5) { if (value(pick.map(i => cards[i])) === v) found = pick.slice(); return; }
      for (let i = from; i < n; i++) { pick.push(i); rec(i + 1, pick); pick.pop(); }
    };
    rec(0, []);
    return found || [0, 1, 2, 3, 4];
  }
  const CAT_NAMES = ['Carta alta', 'Pareja', 'Doble pareja', 'Trío', 'Escalera', 'Color', 'Full', 'Póker', 'Escalera de color'];
  const sym = r => (r === 14 ? 'A' : r === 13 ? 'K' : r === 12 ? 'Q' : r === 11 ? 'J' : String(r));
  /** [nom de la catégorie (clé à traduire), détail en symboles] : ['Doble pareja', 'K-7']. */
  function describe(v) {
    const c = category(v), k = kickers(v);
    if (c === 8 && k[0] === 14) return ['Escalera real', ''];
    const det = c === 2 || c === 6 ? sym(k[0]) + '-' + sym(k[1]) : sym(k[0]);
    return [CAT_NAMES[c], det];
  }

  // ---------------- table ----------------
  function seat(p, stack) {
    return { id: p.id, name: p.name, dex: p.dex, shiny: !!p.shiny, bot: p.bot != null ? p.bot : null,
             stack, bet: 0, total: 0, hole: [], fold: true, allin: false, acted: false, faced: 0,
             last: null, shown: false, out: false, sit: true, win: 0, v: 0 };
  }
  /** players : [{ id, name, dex, shiny, bot (n° dans botList ou null) }], dans l'ordre des places (sens horaire). */
  function create(players, stake) {
    return { seats: players.map(p => seat(p, stake.buyIn)), sb: stake.sb, bb: stake.bb, buyIn: stake.buyIn,
             btn: -1, sbI: -1, bbI: -1, hand: 0, board: [], pot: 0, phase: 'auto', step: 'deal', street: '', turn: -1,
             cur: 0, minR: stake.bb, deck: [], pots: [], rake: 0, flop: false, seq: 0, refund: null, dl: 0 };
  }
  const inHand = s => !s.fold;
  const canAct = s => !s.fold && !s.allin;
  const plays = s => !s.out && s.sit && s.stack > 0;
  function nextOf(st, from, ok) {
    const n = st.seats.length;
    for (let k = 1; k <= n; k++) { const j = ((from + k) % n + n) % n; if (ok(st.seats[j], j)) return j; }
    return -1;
  }
  function put(s, x) {
    x = Math.max(0, Math.min(x, s.stack));
    s.stack -= x; s.bet += x; s.total += x;
    if (s.stack === 0) s.allin = true;
    return x;
  }

  /** Nouvelle main : bouton, blindes, deux cartes chacun. → false s'il n'y a pas assez de joueurs. */
  function startHand(st, rng = Math.random) {
    const live = st.seats.map((s, i) => i).filter(i => plays(st.seats[i]));
    // Il faut deux joueurs, dont au moins un humain (des bots seuls ne jouent pas).
    if (live.length < 2 || !live.some(i => st.seats[i].bot == null)) { st.phase = 'idle'; st.step = null; st.turn = -1; st.seq++; return false; }
    st.hand++; st.seq++;
    st.deck = deck(rng); st.board = []; st.pot = 0; st.pots = []; st.rake = 0; st.flop = false; st.street = 'pre'; st.refund = null;
    for (const s of st.seats) Object.assign(s, { bet: 0, total: 0, hole: [], fold: true, allin: false, acted: false, faced: 0, last: null, shown: false, win: 0, v: 0 });
    for (const i of live) st.seats[i].fold = false;
    const ok = s => !s.fold;
    st.btn = nextOf(st, st.btn, ok);
    const hu = live.length === 2;
    st.sbI = hu ? st.btn : nextOf(st, st.btn, ok);
    st.bbI = nextOf(st, st.sbI, ok);
    put(st.seats[st.sbI], st.sb); st.seats[st.sbI].last = 'sb';
    put(st.seats[st.bbI], st.bb); st.seats[st.bbI].last = 'bb';
    st.cur = st.bb; st.minR = st.bb;
    // deux tours de distribution, en commençant par la petite blinde
    for (let k = 0; k < 2; k++) {
      let i = st.sbI;
      do { st.seats[i].hole.push(st.deck.pop()); i = nextOf(st, i, ok); } while (i !== st.sbI);
    }
    st.phase = 'bet';
    st.turn = -1;
    advance(st, st.bbI);
    return true;
  }

  const pending = (st, s) => canAct(s) && (!s.acted || s.bet < st.cur);
  /** Après une action : joueur suivant, ou fin du tour d'enchères. */
  function advance(st, from) {
    if (st.seats.filter(inHand).length <= 1) { st.phase = 'auto'; st.step = 'collect'; st.turn = -1; return; }
    const j = nextOf(st, from, s => pending(st, s));
    if (j >= 0) { st.phase = 'bet'; st.turn = j; return; }
    st.phase = 'auto'; st.step = 'collect'; st.turn = -1;
  }

  /** Ce que peut faire la place i : { toCall, check, call, raise: { min, max } | null } (montants « à » sur ce tour). */
  function legal(st, i) {
    const s = st.seats[i];
    const toCall = Math.min(Math.max(0, st.cur - s.bet), s.stack);
    const others = st.seats.some((o, j) => j !== i && canAct(o));
    const maxTo = s.bet + s.stack;
    const reopen = !s.acted || st.cur - s.faced >= st.minR;
    const raise = others && maxTo > st.cur && reopen ? { min: Math.min(st.cur + st.minR, maxTo), max: maxTo } : null;
    return { toCall, check: toCall === 0, call: toCall > 0, raise };
  }

  /** a : { t: 'f' se coucher · 'k' parole · 'c' suivre · 'r' miser/relancer, a: montant « à » } → true si accepté. */
  function act(st, i, a) {
    if (st.phase !== 'bet' || st.turn !== i || !a) return false;
    const s = st.seats[i], L = legal(st, i);
    if (a.t === 'f') { s.fold = true; s.last = 'fold'; }
    else if (a.t === 'k') { if (!L.check) return false; s.last = 'check'; }
    else if (a.t === 'c') { if (!L.call) return false; put(s, L.toCall); s.last = s.allin ? 'allin' : 'call'; }
    else if (a.t === 'r') {
      if (!L.raise) return false;
      const to = Math.max(L.raise.min, Math.min(L.raise.max, Math.floor(+a.a || 0)));
      const was = st.cur;
      put(s, to - s.bet);
      if (to - was >= st.minR) st.minR = to - was;              // relance complète
      st.cur = Math.max(st.cur, s.bet);
      s.last = s.allin ? 'allin' : was === 0 ? 'bet' : 'raise';
    } else return false;
    s.acted = true; s.faced = st.cur;
    st.seq++;
    advance(st, i);
    return true;
  }

  /** Coup quand le temps est écoulé : parole si on peut, sinon on se couche. */
  const timeout = (st, i) => act(st, i, legal(st, i).check ? { t: 'k' } : { t: 'f' });

  /** La place i quitte la table (ou se déconnecte) : elle se couche et ne joue plus. */
  function leave(st, i) {
    const s = st.seats[i];
    if (!s || s.out) return;
    s.out = true; s.sit = false;
    if (!s.fold && st.phase !== 'idle') {
      s.fold = true; s.last = 'fold';
      if (st.phase === 'bet') {
        if (st.turn === i || st.seats.filter(inHand).length <= 1) advance(st, i);
      }
    }
    st.seq++;
  }

  /** Un joueur ruiné rachète des jetons (entre deux mains). */
  function rebuy(st, i) {
    const s = st.seats[i];
    if (!s || s.out || s.stack > 0 || (s.sit && !s.fold && st.phase !== 'idle')) return false;
    s.stack = st.buyIn; s.sit = true;
    st.seq++;
    if (st.phase === 'idle') { st.phase = 'auto'; st.step = 'deal'; }
    return true;
  }

  /** La mise que personne n'a pu suivre revient à son joueur. */
  function refundUncalled(st) {
    let hi = -1, top = -1, second = 0;
    st.seats.forEach((s, i) => { if (s.total > top) { second = top < 0 ? 0 : top; top = s.total; hi = i; } else if (s.total > second) second = s.total; });
    const s = st.seats[hi];
    if (!s || top <= second) return null;
    const back = Math.min(top - second, s.bet);
    if (back <= 0) return null;
    s.bet -= back; s.total -= back; s.stack += back;
    if (s.stack > 0) s.allin = false;
    return { i: hi, a: back };
  }

  /** Pots (principal puis annexes) : [{ a: montant, el: [places qui peuvent le gagner] }]. */
  function sidePots(st) {
    const levels = [...new Set(st.seats.filter(s => inHand(s) && s.total > 0).map(s => s.total))].sort((a, b) => a - b);
    const pots = [];
    let prev = 0;
    for (const L of levels) {
      let a = 0;
      for (const s of st.seats) a += Math.max(0, Math.min(s.total, L) - prev);
      const el = st.seats.map((s, i) => i).filter(i => inHand(st.seats[i]) && st.seats[i].total >= L);
      if (a > 0) pots.push({ a, el });
      prev = L;
    }
    // ce que des joueurs couchés ont mis au-delà du plus gros tapis restant
    let rest = 0;
    for (const s of st.seats) rest += Math.max(0, s.total - prev);
    if (rest && pots.length) pots[pots.length - 1].a += rest;
    // deux pots avec les mêmes joueurs n'en font qu'un
    const out = [];
    for (const p of pots) { const q = out[out.length - 1]; if (q && q.el.join() === p.el.join()) q.a += p.a; else out.push(p); }
    return out;
  }

  /** Abattage et paiement. */
  function award(st) {
    const alive = st.seats.map((s, i) => i).filter(i => inHand(st.seats[i]));
    for (const i of alive) st.seats[i].v = alive.length > 1 ? value(st.seats[i].hole.concat(st.board)) : 0;
    const pots = sidePots(st);
    // commission de Miaouss, prise sur le pot principal (puis les suivants)
    let rake = 0;
    if (st.flop && D().rake > 0) {
      const tot = pots.reduce((a, p) => a + p.a, 0);
      rake = Math.min(Math.floor(tot * D().rake), Math.round((D().rakeCap || 0) * st.bb));
      let left = rake;
      for (const p of pots) { const k = Math.min(left, p.a); p.a -= k; left -= k; }
    }
    st.rake = rake;
    // ordre de départage : à partir de la gauche du bouton
    const order = i => ((i - st.btn - 1) % st.seats.length + st.seats.length) % st.seats.length;
    for (const p of pots) {
      const best = Math.max(...p.el.map(i => st.seats[i].v));
      const w = p.el.filter(i => st.seats[i].v === best).sort((a, b) => order(a) - order(b));
      const share = Math.floor(p.a / w.length);
      let odd = p.a - share * w.length;
      for (const i of w) { const g = share + (odd > 0 ? 1 : 0); if (odd > 0) odd--; st.seats[i].stack += g; st.seats[i].win += g; }
      p.w = w;
    }
    st.pots = pots;
    st.pot = 0;
    for (const s of st.seats) { s.total = 0; s.bet = 0; if (s.stack > 0) s.allin = false; }
  }

  /** Joue l'étape automatique en attente. → secondes à attendre avant la suivante (0 : on attend un joueur). */
  function step(st, rng = Math.random) {
    const P = D().pace;
    if (st.phase !== 'auto' || !st.step) return 0;
    st.seq++;
    const s0 = st.step;
    if (s0 === 'deal') {
      if (!startHand(st, rng)) return 0;
      return 0;
    }
    if (s0 === 'collect') {
      st.refund = refundUncalled(st);
      for (const s of st.seats) { st.pot += s.bet; s.bet = 0; s.acted = false; s.faced = 0; if (s.last !== 'fold' && s.last !== 'allin') s.last = null; }
      st.cur = 0; st.minR = st.bb;
      const alive = st.seats.filter(inHand);
      if (alive.length <= 1) { st.step = 'award'; return P.collect; }
      // plus personne (ou un seul) ne peut miser : on montre les mains et on déroule le tableau
      if (alive.filter(canAct).length <= 1) for (const s of alive) s.shown = true;
      st.step = st.street === 'river' ? 'show' : st.street === 'pre' ? 'flop' : st.street === 'flop' ? 'turn' : 'river';
      return P.collect;
    }
    if (s0 === 'flop' || s0 === 'turn' || s0 === 'river') {
      st.deck.pop();                                    // carte brûlée
      for (let k = s0 === 'flop' ? 3 : 1; k > 0; k--) st.board.push(st.deck.pop());
      st.street = s0;
      if (s0 === 'flop') st.flop = true;
      for (const s of st.seats) if (s.last !== 'fold' && s.last !== 'allin') s.last = null;
      if (st.seats.filter(canAct).length >= 2) {
        st.step = null;
        st.phase = 'bet';
        st.turn = -1;
        advance(st, st.btn);
        return 0;
      }
      st.step = s0 === 'river' ? 'show' : s0 === 'flop' ? 'turn' : 'river';
      return P.runout;
    }
    if (s0 === 'show') {
      for (const s of st.seats) if (inHand(s)) s.shown = true;
      st.step = 'award';
      return P.show;
    }
    if (s0 === 'award') {
      award(st);
      st.step = 'end';
      return P.award;
    }
    if (s0 === 'end') {
      for (const s of st.seats) {
        s.last = null;
        if (s.stack > 0 || s.out) continue;
        if (s.bot != null && D().botRebuy) Object.assign(s, botSeat(st, rng), { stack: st.buyIn });
        else s.sit = false;
      }
      st.step = 'deal';
      return P.next;
    }
    return 0;
  }

  /** Un nouveau bot (Pokémon pas encore à la table). */
  function botSeat(st, rng = Math.random) {
    const L = D().botList, used = new Set(st.seats.filter(s => s.bot != null && !s.out).map(s => L[s.bot] && L[s.bot].dex));
    const free = L.map((b, i) => i).filter(i => !used.has(L[i].dex));
    const k = free.length ? free[Math.floor(rng() * free.length)] : Math.floor(rng() * L.length);
    return { id: 'bot:' + k + ':' + st.hand, name: (G.DEX_BY && G.DEX_BY[L[k].dex] && G.DEX_BY[L[k].dex].name) || 'Bot', dex: L[k].dex, shiny: false, bot: k };
  }

  /** Ce que voit la place i : les cartes des autres cachées tant qu'elles ne sont pas montrées. */
  function view(st, i) {
    const v = Object.assign({}, st);
    delete v.deck;
    v.seats = st.seats.map((s, j) => Object.assign({}, s, { hole: j === i || s.shown ? s.hole.slice() : s.hole.map(() => null) }));
    v.board = st.board.slice();
    return v;
  }

  // ---------------- bots ----------------
  /** Chances de gagner (égalité = moitié) contre `opp` mains au hasard, par tirages. */
  function equity(hole, board, opp, sims = 200, rng = Math.random) {
    const used = new Set(hole.concat(board).map(c => c.r + c.s));
    const rest = [];
    for (const s of SUITS) for (let r = 2; r <= 14; r++) if (!used.has(r + s)) rest.push({ r, s });
    let win = 0;
    const need = 5 - board.length;
    for (let n = 0; n < sims; n++) {
      // tirage partiel (Fisher-Yates sur ce qu'il faut)
      const take = need + opp * 2;
      for (let k = 0; k < take; k++) { const j = k + Math.floor(rng() * (rest.length - k)); [rest[k], rest[j]] = [rest[j], rest[k]]; }
      const b = board.concat(rest.slice(0, need));
      const mine = value(hole.concat(b));
      let best = 0, ties = 0, lost = false;
      for (let o = 0; o < opp && !lost; o++) {
        const v = value([rest[need + o * 2], rest[need + o * 2 + 1]].concat(b));
        if (v > mine) lost = true; else if (v === mine) ties++;
        best = Math.max(best, v);
      }
      if (!lost) win += 1 / (ties + 1);
    }
    return win / sims;
  }

  /** Choix d'un bot selon ses chances, la cote du pot et son caractère (data/holdem.js : botList). */
  function decide(st, i, rng = Math.random) {
    const s = st.seats[i], L = legal(st, i), P = D().botList[s.bot] || { loose: 0.4, aggr: 0.4, bluff: 0.05 };
    const opp = st.seats.filter((o, j) => j !== i && inHand(o)).length;
    const eq = equity(s.hole, st.board, Math.max(1, opp), D().botSims, rng);
    const pot = st.pot + st.seats.reduce((a, o) => a + o.bet, 0);
    const odds = L.toCall / (pot + L.toCall || 1);
    const str = eq * (opp + 1);                         // 1 = une main moyenne à cette table
    const pre = st.street === 'pre';
    const r = rng();
    const round = x => Math.max(st.sb, Math.round(x / st.sb) * st.sb);
    const raiseTo = k => {
      const to = pre ? round(Math.max(st.cur * (2.4 + rng() * 0.8), st.bb * 2.5)) : round(st.cur + Math.max(st.minR, pot * k));
      return Math.max(L.raise.min, Math.min(L.raise.max, to));
    };
    // tapis presque obligé : tout petit tapis et bonne main
    if (L.raise && L.raise.max <= st.bb * 4 && str > 1.15) return { t: 'r', a: L.raise.max };
    if (L.toCall === 0) {
      if (L.raise && ((str > 1.55 - P.aggr * 0.35 && r < 0.45 + P.aggr * 0.45) || r < P.bluff)) return { t: 'r', a: raiseTo(0.45 + rng() * 0.4) };
      return { t: 'k' };
    }
    if (L.raise && str > 2.0 - P.aggr * 0.45 && r < 0.3 + P.aggr * 0.55) return { t: 'r', a: raiseTo(0.6 + rng() * 0.5) };
    // il faut plus de chances que la cote du pot (moins avant le flop : il reste des cartes à voir)
    const big = L.toCall >= s.stack * 0.5 ? 0.06 : 0;
    const need = odds * (pre ? 0.75 : 0.95) - P.loose * 0.06 + big;
    if (eq >= need || (pre && L.toCall <= st.bb && str > 0.85 - P.loose * 0.35)) return { t: 'c' };
    if (L.raise && !pre && r < P.bluff * 0.4) return { t: 'r', a: raiseTo(0.7) };
    return { t: 'f' };
  }

  return { deck, value, category, kickers, bestFive, describe, create, startHand, legal, act, timeout, leave, rebuy, step, view,
           sidePots, equity, decide, botSeat, CAT_NAMES };
})();
