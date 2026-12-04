/* ============ holdem-ui.js — Texas Hold'em Rocket (écran, salle, réseau) ============
 * FORK PokéSurvivor ISEN. Moteur : js/systems/holdem.js · valeurs : js/data/holdem.js.
 *
 * La table est peinte en pixel art sur la même grille que le Casino Rocket (P unités logiques
 * par pixel, scène 960 × 540) : tapis vert, bord en bois, Miaouss le croupier derrière la table
 * avec son rack de jetons, les cartes du Casino (js/ui/casino-cards.js : G.CasinoCards.art) et
 * le Pokémon de chaque joueur sur sa place. Les animations naissent des différences entre deux
 * vues de la table (applyView) : cartes servies depuis Miaouss, retournées, jetons qui volent
 * vers les mises, vers le pot, puis vers le gagnant ; bulles d'action et journal de la main.
 *
 * Qui fait tourner le moteur :
 *   solo   seul (contre les bots) : tout se passe ici
 *   host   à plusieurs, l'hôte : il reçoit les choix des invités, joue les bots et envoie à
 *          chacun sa vue (ses cartes, pas celles des autres)
 *   guest  un invité : il envoie ses choix et dessine ce que l'hôte lui renvoie
 * Messages { k: 'he', e: [...] } :
 *   ['hi']                  (invité) je suis à la table
 *   ['v', vue, secondes]    (hôte) la table vue par cet invité, et le temps qu'il reste pour jouer
 *   ['a', main, action]     (invité) mon action
 *   ['rebuy'] · ['leave']   (invité) je rachète des jetons · je quitte la table
 *   ['close']               (hôte) la table ferme
 *
 * Les jetons : l'entrée est payée en s'asseyant (save.coins) et gardée dans save.holdem, qui
 * suit le tapis ; en se levant, il revient dans save.coins (recover() s'en charge au menu si le
 * jeu s'est fermé en pleine partie).
 */
G.HoldemUI = (() => {
  const $ = G.UI.$;
  const HD = G.HOLDEM, He = () => G.Holdem;
  const T = s => G.T(s), F = (s, ...a) => G.I18n.f(s, ...a);
  const W = 960, H = 540, P = 2, K = '#1b1528', GOLD = '#ffd23f';
  const CX = 480, CY = 262, RX = 410, RY = 172;          // tapis (unités logiques)
  const DEALER = [480, 104];                                // les cartes partent des pattes de Miaouss
  const SLIDE = 0.3, FLIP = 0.22;
  const on = () => !!(G.FORK && G.FORK.features && G.FORK.features.holdem);
  const art = () => G.CasinoCards.art;

  let mode = null, st = null, V = null, me = -1, stakeI = 1;
  let wait = 0, think = 0, deadline = 0, dealHold = 0, turnKey = '';
  let raf = 0, last = 0, t = 0, frameDt = 0, cv = null, ctx = null;
  let guests = new Map(), lost = new Map(), hostLost = 0, sentSeq = -1, sentAct = -1;
  let raiseTo = 0, pendingRebuy = 0, leaveArm = 0, ended = false;
  let anim = new Map(), flights = [], bubbles = [], sfxQ = [], logLines = [];

  const save = () => G.DB.save;
  const fmt = n => Math.floor(n).toLocaleString(G.I18n.locale);
  const rand = (a, b) => a + Math.random() * (b - a);
  const ease = u => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
  const myName = () => (G.Social && G.Social.me && G.Social.me.name) || (G.DB.guest ? T('Invitado') : G.DB.user) || T('Tú');
  const nm = s => (s.bot != null ? T(s.name) : s.name);
  const clampStake = i => Math.max(0, Math.min(HD.stakes.length - 1, i | 0));
  const SUIT_TXT = { s: '♠', h: '♥', d: '♦', c: '♣' };
  const sym = c => (c.r === 14 ? 'A' : c.r === 13 ? 'K' : c.r === 12 ? 'Q' : c.r === 11 ? 'J' : String(c.r)) + SUIT_TXT[c.s];

  // ---------------- jetons <-> Pokémonedas ----------------
  function buyIn(amount) {
    const s = save();
    if (!s || s.coins < amount) return false;
    s.coins -= amount;
    s.holdem = (s.holdem || 0) + amount;
    s.stats.casinoPlays = (s.stats.casinoPlays || 0) + 1;
    G.DB.commit(true);
    return true;
  }
  /** save.holdem suit le tapis (ce qui est déjà misé dans la main en cours n'y est plus). */
  function syncEscrow() {
    const s = save();
    if (!s || !V || me < 0 || !V.seats[me]) return;
    if (V.seats[me].stack > 0) pendingRebuy = 0;
    const v = Math.max(0, V.seats[me].stack + pendingRebuy);
    if (s.holdem !== v) { s.holdem = v; G.DB.commit(); }
  }
  function cashOut() {
    const s = save();
    if (!s) return 0;
    const back = Math.max(0, s.holdem || 0);
    s.coins += back; s.holdem = 0;
    G.DB.commit(true);
    G.UI.refreshCoins();
    return back;
  }
  /** Au menu : des jetons restés sur une table fermée sans se lever reviennent. */
  function recover() {
    if (mode) return;
    const s = save();
    if (s && s.holdem > 0) { const b = cashOut(); G.UI.toast(F('Te devolvemos tus fichas del póker: {x}', fmt(b)), 3500); }
  }

  // ---------------- places ----------------
  /** Joueurs de la salle + bots, en alternance autour de la table. */
  function seatList(members) {
    const nb = HD.bots[Math.min(HD.bots.length, members.length) - 1] || 0;
    const humans = members.map(m => ({ id: m.uid, name: m.name, dex: m.dex || 25, shiny: !!m.shiny, bot: null }));
    const pool = HD.botList.map((b, i) => i).sort(() => Math.random() - 0.5).slice(0, nb);
    const bots = pool.map(k => ({ id: 'bot:' + k, name: (G.DEX_BY[HD.botList[k].dex] || {}).name || 'Bot', dex: HD.botList[k].dex, bot: k }));
    const out = [];
    for (let h = 0, b = 0; h < humans.length || b < bots.length;) { if (h < humans.length) out.push(humans[h++]); if (b < bots.length) out.push(bots[b++]); }
    return out;
  }

  /** Seul, contre les bots. from : d'où l'on vient ('lobby' ou 'casino'). */
  function startSolo(si) {
    stakeI = clampStake(si);
    const S = HD.stakes[stakeI], s = save();
    if (!buyIn(S.buyIn)) { G.UI.toast(T('No tienes monedas suficientes para esta mesa.'), 3000); return false; }
    const dex = (s && s.partner) || 25;
    mode = 'solo';
    st = He().create(seatList([{ uid: 'me', name: myName(), dex, shiny: !!(s && s.partnerShiny) && G.DB.ownsShiny(dex) }]), S);
    me = 0;
    openScreen();
    return true;
  }

  /** À plusieurs : appelé par G.Flow.startCoop quand l'hôte lance (cfg.mode === 'holdem'). */
  function startNet(cfg) {
    const uid = G.Net.uid;
    stakeI = clampStake(cfg.stake);
    const S = HD.stakes[stakeI];
    const host = cfg.host === uid;
    if (!buyIn(S.buyIn)) {
      G.UI.toast(T('No tienes monedas suficientes para esta mesa.'), 3500);
      if (host) G.Net.broadcast({ k: 'he', e: ['close'] }); else G.Net.toHost({ k: 'he', e: ['leave'] });
      G.Flow.afterRun();
      return;
    }
    mode = host ? 'host' : 'guest';
    G.Social.setPlaying(true);
    if (host) {
      st = He().create(seatList(cfg.members || []), S);
      me = st.seats.findIndex(x => x.id === uid);
      guests = new Map();
      for (const m of cfg.members || []) if (m.uid !== uid) guests.set(m.uid, st.seats.findIndex(x => x.id === m.uid));
    } else { st = null; me = -1; G.Net.toHost({ k: 'he', e: ['hi'] }); }
    openScreen();
  }

  // ---------------- réseau ----------------
  function onNet(from, msg) {
    if (!msg || msg.k !== 'he' || !Array.isArray(msg.e) || !mode) return;
    const e = msg.e;
    if (mode === 'host') {
      const i = guests.get(from);
      if (i == null || i < 0) return;
      if (e[0] === 'hi') sentSeq = -1;
      else if (e[0] === 'a' && st.hand === e[1] && st.turn === i) He().act(st, i, e[2]);
      else if (e[0] === 'rebuy') He().rebuy(st, i);
      else if (e[0] === 'leave') { He().leave(st, i); guests.delete(from); addLog(F('{x} se levanta de la mesa.', st.seats[i].name)); }
    } else if (mode === 'guest' && from === G.Net.hostUid) {
      if (e[0] === 'v' && e[1]) { applyView(e[1]); deadline = e[2] > 0 ? t + e[2] : 0; }
      else if (e[0] === 'close') interrupted('El anfitrión ha cerrado la mesa.');
    }
  }
  function sendViews() {
    sentSeq = st.seq;
    const left = deadline ? Math.max(0, deadline - t) : 0;
    for (const [uid, i] of guests) G.Net.send(uid, { k: 'he', e: ['v', He().view(st, i), left] });
  }

  // ---------------- l'écran ----------------
  function openScreen() {
    ended = false;
    V = null; anim = new Map(); flights = []; bubbles = []; sfxQ = []; logLines = [];
    wait = 0; think = 0; deadline = 0; dealHold = 0; turnKey = ''; sentSeq = -1; sentAct = -1;
    pendingRebuy = 0; leaveArm = 0; hostLost = 0; lost = new Map();
    G.UI.hideAll();
    G.UI.chrome(false);
    $('scr-holdem').classList.remove('hidden');
    $('he-pop').classList.add('hidden');
    $('he-log').innerHTML = '';
    cv = $('he-cv'); ctx = cv.getContext('2d');
    G.Sprites.preload([52, 24, 53, 110, 202, 336, 71, 109, 23, ...(st ? st.seats.map(s => s.dex) : [])]);
    const S = HD.stakes[stakeI];
    $('he-info').textContent = F('Ciegas {x}/{x} · Entrada {x}', fmt(S.sb), fmt(S.bb), fmt(S.buyIn));
    addLog(T('Miaouss baraja las cartas. ¡Buena suerte, miau!'));
    renderCtrl();
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function closeScreen() {
    cancelAnimationFrame(raf); raf = 0;
    $('scr-holdem').classList.add('hidden');
    const net = mode === 'host' || mode === 'guest';
    mode = null; st = null; V = null; me = -1; guests = new Map();
    G.UI.chrome(true);
    if (net) G.Social.setPlaying(false);
    if (G.Social.room) G.Flow.afterRun();
    else G.LobbyUI.open();
  }

  /** Se lever : on se couche si on est dans la main, puis le tapis revient en Pokémonedas. */
  function leaveTable() {
    if (!mode || ended) return;
    const inHand = V && me >= 0 && V.seats[me] && !V.seats[me].fold && V.phase !== 'idle' && V.hand > 0 && V.step !== 'end' && V.step !== 'deal';
    if (inHand && performance.now() > leaveArm) {
      leaveArm = performance.now() + 3000;
      renderHead();
      G.UI.toast(T('Si te levantas ahora, te retiras de esta mano. Pulsa otra vez para salir.'), 3000);
      return;
    }
    ended = true;
    if (mode === 'guest') G.Net.toHost({ k: 'he', e: ['leave'] });
    if (mode === 'host') G.Net.broadcast({ k: 'he', e: ['close'] });
    if (st && me >= 0) { He().leave(st, me); V = He().view(st, me); }
    syncEscrow();
    const b = cashOut();
    G.Audio.sfx('coin');
    G.UI.toast(F('Te levantas de la mesa con {x} Pokémonedas.', fmt(b)), 3200);
    closeScreen();
  }

  function interrupted(why) {
    if (!mode || ended) return;
    ended = true;
    // la main n'est pas finie : elle ne compte pas, on récupère aussi ce qu'on y avait mis
    if (V && me >= 0 && V.seats[me] && V.step !== 'end' && V.step !== 'deal') { const s = save(); if (s) s.holdem = V.seats[me].stack + V.seats[me].total + pendingRebuy; }
    const b = cashOut();
    G.UI.toast(T(why) + ' ' + F('Recuperas {x} Pokémonedas.', fmt(b)), 4200);
    closeScreen();
  }

  function rebuy() {
    if (!V || me < 0) return;
    const s = V.seats[me];
    if (s.stack > 0 || s.out || pendingRebuy) return;
    if (!buyIn(st ? st.buyIn : HD.stakes[stakeI].buyIn)) { G.UI.toast(T('No tienes monedas suficientes para esta mesa.'), 3000); return; }
    G.Audio.sfx('coin');
    if (mode === 'guest') { pendingRebuy = HD.stakes[stakeI].buyIn; G.Net.toHost({ k: 'he', e: ['rebuy'] }); }
    else He().rebuy(st, me);
    addLog(F('{x} vuelve a comprar fichas.', myName()));
    renderCtrl();
  }

  // ---------------- boucle ----------------
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now; t += dt; frameDt = dt;
    try {
      if (mode === 'solo' || mode === 'host') hostTick(dt);
      netWatch(dt);
      for (let i = sfxQ.length - 1; i >= 0; i--) if (t >= sfxQ[i][0]) { G.Audio.sfx(sfxQ[i][1]); sfxQ.splice(i, 1); }
      draw();
      if (V && V.phase === 'bet' && V.turn === me && deadline) renderTimer();
    } catch (e) { console.error('[Holdem]', e); }
  }

  const timed = () => mode === 'host' && guests.size > 0;
  function hostTick(dt) {
    if (!st || ended) return;
    if (st.phase === 'auto') {
      if ((wait -= dt) <= 0) {
        wait = He().step(st);
        if (st.phase === 'auto' && wait <= 0) wait = 0.25;
      }
    } else if (st.phase === 'bet') {
      const s = st.seats[st.turn];
      if (s.bot != null) { if ((think -= dt) <= 0) He().act(st, st.turn, He().decide(st, st.turn)); }
      else if (deadline && t >= deadline) He().timeout(st, st.turn);
    }
    if (!V || st.seq !== V.seq) {
      applyView(He().view(st, me));
      // nouveau tour de parole : le temps de réfléchir (bots) ou la limite (humains, à plusieurs)
      const key = st.phase === 'bet' ? st.hand + ':' + st.turn + ':' + st.seq : '';
      if (key !== turnKey) {
        turnKey = key;
        const hold = Math.max(0, dealHold - t);
        think = rand(HD.think[0], HD.think[1]) + hold;
        deadline = key && timed() && st.seats[st.turn].bot == null ? t + HD.turnTime + hold : 0;
      }
    }
    if (mode === 'host' && st.seq !== sentSeq) sendViews();
  }

  /** À plusieurs : un joueur parti (plus de connexion directe pendant 15 s) quitte la table. */
  function netWatch(dt) {
    if (ended) return;
    if (mode === 'host') {
      for (const [uid, i] of guests) {
        const ok = G.Net.mode(uid) === 'direct';
        const g = ok ? 0 : (lost.get(uid) || 0) + dt;
        lost.set(uid, g);
        if (g > 15) { He().leave(st, i); guests.delete(uid); addLog(F('{x} se ha desconectado.', st.seats[i].name)); }
      }
    } else if (mode === 'guest') {
      hostLost = G.Net.mode(G.Net.hostUid) === 'direct' ? 0 : hostLost + dt;
      if (hostLost > 15) interrupted('Se ha perdido la conexión con la mesa.');
    }
  }

  // ---------------- vues et animations ----------------
  const seatsN = () => (V ? V.seats.length : 1);
  function slotAngle(j, n) {
    if (j === 0) return 90;
    const u = (j - 0.5) * 190 / (n - 1);                      // l'arc libre : 150° → 245° puis 295° → 390°
    return (u < 95 ? 150 + u : 295 + (u - 95)) * Math.PI / 180;
  }
  /** Centre de la place i à l'écran (toi en bas). */
  function seatXY(i) {
    const n = seatsN(), j = ((i - Math.max(0, me)) % n + n) % n;
    if (j === 0) return [CX, 490];
    const a = slotAngle(j, n);
    return [Math.max(76, Math.min(W - 76, CX + (RX + 10) * Math.cos(a))), Math.max(36, CY + (RY + 14) * Math.sin(a))];
  }
  const isMe = i => i === me;
  function toward(i, d) {
    const [x, y] = seatXY(i), dx = CX - x, dy = CY - y, l = Math.hypot(dx, dy) || 1;
    return [x + dx / l * d, y + dy / l * d];
  }
  /** Cartes : les tiennes en grand devant toi ; celles des autres sous leur plaque (en haut de la table) ou au-dessus. */
  function holePos(i, k) {
    if (isMe(i)) return [386 + k * 96, 338];
    const [x, y] = seatXY(i);
    return y < 170 ? [x - 30 + k * 18, y + 31] : [x - 30 + k * 18, y - 88];
  }
  function betPos(i) {
    if (isMe(i)) return [318, 412];
    const [x, y] = toward(i, 146);
    return [x, Math.min(y, seatXY(i)[1] < CY ? 176 : 999)];
  }
  function btnPos(i) {
    if (isMe(i)) return [600, 470];
    const [x, y] = toward(i, 40), [sx] = seatXY(i);
    return [x + (sx < CX ? 46 : -46), y + 22];
  }
  const boardPos = k => [252 + k * 92, 196];
  const POT = [CX, 166];

  function fly(from, to, amount, delay = 0, dur = 0.42) {
    if (!amount) return;
    flights.push({ x0: from[0], y0: from[1], x1: to[0], y1: to[1], t0: t + delay, dur, col: chipCol(amount), n: Math.min(4, 1 + Math.floor(Math.log2(amount / (V ? V.bb : 20) + 1))) });
  }
  const chipCol = a => (V && a >= V.bb * 10 ? 2 : V && a >= V.bb * 3 ? 1 : 0);
  function bubble(i, txt, col) { bubbles = bubbles.filter(b => b.i !== i); bubbles.push({ i, txt, col, t0: t }); }

  const ACT_TXT = { fold: 'Me retiro', check: 'Paso', call: 'Igualo', bet: 'Apuesto', raise: 'Subo', allin: '¡All-in!', sb: 'Ciega pequeña', bb: 'Ciega grande' };
  function actionText(s) {
    const a = s.last;
    if (a === 'bet' || a === 'raise') return T(ACT_TXT[a]) + ' ' + fmt(s.bet);
    if (a === 'call') return T(ACT_TXT[a]) + ' ' + fmt(s.bet);
    return T(ACT_TXT[a] || '');
  }
  function logAction(s, v) {
    const n = nm(s), a = s.last;
    if (a === 'fold') return F('{x} se retira.', n);
    if (a === 'check') return F('{x} pasa.', n);
    if (a === 'call') return F('{x} iguala {x}.', n, fmt(s.bet));
    if (a === 'bet') return F('{x} apuesta {x}.', n, fmt(s.bet));
    if (a === 'raise') return F('{x} sube a {x}.', n, fmt(s.bet));
    if (a === 'allin') return F('{x} va all-in ({x}).', n, fmt(s.bet));
    if (a === 'sb') return F('{x} pone la ciega pequeña ({x}).', n, fmt(v.sb));
    if (a === 'bb') return F('{x} pone la ciega grande ({x}).', n, fmt(v.bb));
    return '';
  }
  const handName = v => { const [c, d] = He().describe(v); return T(c) + (d ? ' (' + d + ')' : ''); };

  /** Nouvelle vue : on anime ce qui a changé depuis la précédente. */
  function applyView(nv) {
    const ov = V;
    V = nv;
    if (me < 0 && mode === 'guest') me = nv.seats.findIndex(s => s.id === G.Net.uid);
    const newHand = nv.hand > 0 && (!ov || ov.hand !== nv.hand);
    if (newHand) {
      anim = new Map(); flights = []; bubbles = [];
      addLog(F('Mano n.º {x}', nv.hand) + ' · ' + F('{x} reparte', nm(nv.seats[nv.btn])), 'hand');
      // deux tours de distribution, en partant de la petite blinde
      const order = [];
      for (let k = 0, i = nv.sbI; k < nv.seats.length; k++, i = (i + 1) % nv.seats.length) if (nv.seats[i].hole.length) order.push(i);
      let n = 0;
      for (let k = 0; k < 2; k++) for (const i of order) { anim.set('c' + i + ':' + k, t + n * HD.pace.deal); sfxQ.push([t + n * HD.pace.deal, 'click']); n++; }
      dealHold = t + n * HD.pace.deal + SLIDE;
      actor(52).play('Attack');
      for (const i of [nv.sbI, nv.bbI]) { const s = nv.seats[i]; if (s.last) { bubble(i, actionText(s), '#cfd8ff'); fly(seatXY(i), betPos(i), s.bet); addLog(logAction(s, nv)); } }
    }
    const same = ov && !newHand;
    // tableau
    const ob = same ? ov.board.length : 0;
    for (let b = ob; b < nv.board.length; b++) { anim.set('b' + b, t + (b - ob) * 0.14); sfxQ.push([t + (b - ob) * 0.14, 'click']); }
    if (nv.board.length > ob && ob < nv.board.length) {
      const name = { 3: 'Flop', 4: 'Turn', 5: 'River' }[nv.board.length];
      if (name) addLog(`<b>${name}</b> ` + nv.board.map(c => cardHtml(c)).join(' '), 'html');
      if (ob === 0 && nv.board.length >= 3) actor(52).play('Attack');
    }
    nv.seats.forEach((s, i) => {
      const o = same ? ov.seats[i] : null;
      if (!o) return;
      if (s.bet > o.bet) { fly(seatXY(i), betPos(i), s.bet - o.bet); G.Audio.sfx('coin'); }
      if (s.last && s.last !== o.last && s.last !== 'sb' && s.last !== 'bb') {
        bubble(i, actionText(s), s.last === 'fold' ? '#8a93b0' : s.last === 'allin' ? '#ff8a96' : '#ffffff');
        addLog(logAction(s, nv));
        if (s.last === 'allin') G.Audio.sfx('surge');
        else if (s.last === 'fold') G.Audio.sfx('back');
        else if (s.last === 'check') G.Audio.sfx('click');
      }
      if (s.fold && !o.fold) anim.set('f' + i, t);
      if (s.shown && !o.shown) anim.set('s' + i, t + i * 0.05);
      if (s.out && !o.out && i !== me) addLog(F('{x} se levanta de la mesa.', nm(s)));
    });
    // ramassage des mises vers le pot
    if (same && nv.pot > ov.pot) ov.seats.forEach((s, i) => { if (s.bet > 0 && nv.seats[i].bet === 0) fly(betPos(i), POT, s.bet, 0, 0.36); });
    if (same && nv.refund && !ov.refund) { const r = nv.refund; fly(betPos(r.i), seatXY(r.i), r.a); addLog(F('{x} recupera {x} que nadie ha igualado.', nm(nv.seats[r.i]), fmt(r.a))); }
    // paiement
    if (same && nv.step === 'end' && ov.step !== 'end') onAward(nv);
    // à toi de jouer
    if (nv.phase === 'bet' && nv.turn === me && (!ov || ov.turn !== me || ov.phase !== 'bet' || newHand)) {
      const L = legalMe();
      raiseTo = L && L.raise ? L.raise.min : 0;
      sfxQ.push([Math.max(t, dealHold - 0.2), 'confirm']);
    }
    if (nv.phase === 'idle' && (!ov || ov.phase !== 'idle')) addLog(T('Esperando jugadores con fichas…'));
    syncEscrow();
    renderHead();
    renderCtrl();
  }

  function onAward(v) {
    const alive = v.seats.filter(s => !s.fold).length;
    let iWon = false;
    for (const [k, p] of (v.pots || []).entries()) {
      const share = p.w && p.w.length ? Math.floor(p.a / p.w.length) : 0;
      for (const i of p.w || []) {
        fly(POT, seatXY(i), share, 0.1 + k * 0.25, 0.6);
        const s = v.seats[i];
        if (i === me) iWon = true;
        addLog(alive > 1 ? F('{x} gana {x} con {x}.', nm(s), fmt(share), handName(s.v)) : F('{x} gana {x}.', nm(s), fmt(share)));
        actor(s.dex, s.shiny).play('Attack');
      }
    }
    for (const [i, s] of v.seats.entries()) if (s.win) bubble(i, '+' + fmt(s.win), GOLD);
    if (v.rake) addLog(F('Comisión de Miaouss: {x}.', fmt(v.rake)));
    G.Audio.sfx(iWon ? (v.seats[me].win >= v.bb * 40 ? 'legend' : 'coin') : 'click');
  }

  // ---------------- dessin ----------------
  const anims = new Map();
  function actor(dex, shiny) {
    const key = dex + (shiny ? 's' : '');
    let a = anims.get(key);
    if (!a) { a = new G.Sprites.Animator(dex, 1, !!shiny); a.loop('Idle'); anims.set(key, a); }
    return a;
  }
  /** Pokémon avec les pieds en (x, y), haut de h. */
  function mon(dex, x, y, h, opts = {}) {
    const a = actor(dex, opts.shiny);
    a.scale = h / (G.Sprites.bodyHeight(dex, 1) || 24);
    a.dir = opts.dir || 0;
    a.draw(ctx, x, y, { alpha: opts.alpha == null ? 1 : opts.alpha });
  }
  function text(s, x, y, size, col, align = 'center', outline = K, ow = 4) {
    ctx.font = `700 ${size}px Pixelify, monospace`; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    if (outline) { ctx.lineJoin = 'round'; ctx.strokeStyle = outline; ctx.lineWidth = ow; ctx.strokeText(s, x, y); }
    ctx.fillStyle = col; ctx.fillText(s, x, y);
  }
  const tw = (s, size) => { ctx.font = `700 ${size}px Pixelify, monospace`; return ctx.measureText(s).width; };
  /** Panneau à coins en escalier (grille P). */
  function panel(x, y, w, h, fill, edge) {
    x = Math.round(x / P) * P; y = Math.round(y / P) * P; w = Math.round(w / P) * P; h = Math.round(h / P) * P;
    ctx.fillStyle = edge; ctx.fillRect(x + P, y, w - 2 * P, h); ctx.fillRect(x, y + P, w, h - 2 * P);
    ctx.fillStyle = fill; ctx.fillRect(x + P, y + P, w - 2 * P, h - 2 * P);
  }
  function chips(col, x, y, n) {
    const cv0 = art().chip(col);
    for (let k = 0; k < n; k++) ctx.drawImage(cv0, Math.round(x - 12), Math.round(y - 13 - k * 4), 24, 26);
  }

  // fonds peints une fois (pixels de P unités)
  const cache = new Map();
  function paint(key, fn) {
    if (cache.has(key)) return cache.get(key);
    const c = document.createElement('canvas');
    c.width = W / P; c.height = H / P;
    fn(c.getContext('2d'), W / P, H / P);
    cache.set(key, c);
    return c;
  }
  const dot = (c, x, y, col) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
  const floor = () => paint('floor', (c, w, h) => {
    // moquette du Casino Rocket : losanges pourpres et étoiles dorées
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = (Math.abs((x % 16) - 8) + Math.abs((y % 16) - 8));
      let col = d === 7 ? '#3a1450' : (x + y) % 2 ? '#24092f' : '#280b35';
      if (d === 0) col = '#c9a23a';
      dot(c, x, y, col);
    }
  });
  const table = () => paint('table', (c, w, h) => {
    const cx = CX / P, cy = CY / P, rx = RX / P, ry = RY / P;
    const e = (x, y, a, b) => ((x - cx) / a) ** 2 + ((y - cy) / b) ** 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const outer = e(x, y, rx + 8, ry + 8), rim = e(x, y, rx + 1, ry + 1), felt = e(x, y, rx, ry);
      if (outer > 1) {
        if (e(x, y - 3, rx + 8, ry + 8) <= 1) dot(c, x, y, 'rgba(0,0,0,.45)');      // ombre sous la table
        continue;
      }
      if (rim > 1) {
        // bord en bois : clair en haut, sombre en bas, veinures
        const top = y < cy, edge = outer > 0.955;
        let col = edge ? K : top ? '#8a5a2a' : '#6e4420';
        if (!edge && outer > 0.93 && top) col = '#c48a44';
        if (!edge && (x * 7 + y * 3) % 23 === 0) col = '#5a3418';
        dot(c, x, y, col);
        continue;
      }
      if (felt > 0.985) { dot(c, x, y, K); continue; }
      // tapis : plus clair au centre, tramé
      const n = (x * 7 + y * 13) % 23, light = felt < 0.45;
      let col = light ? (n === 0 ? '#25875a' : '#1e7a4c') : n === 0 ? '#1d7046' : n === 11 ? '#135331' : '#17603a';
      // filet doré
      const g = e(x, y, rx - 14, ry - 12);
      if (g > 0.975 && g < 1.02 && (x + y) % 4 < 2) col = '#c9a23a';
      dot(c, x, y, col);
    }
    // emplacements des cinq cartes du tableau
    for (let k = 0; k < 5; k++) {
      const bx = (252 + k * 92) / P, by = 196 / P;
      for (let y = 0; y < 56; y++) for (let x = 0; x < 44; x++) if ((x === 0 || y === 0 || x === 43 || y === 55) && (x + y) % 3) dot(c, bx + x, by + y, '#2f9a64');
    }
    // R de la Team Rocket sous le tableau
    const R7 = ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'];
    R7.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') for (let q = 0; q < 4; q++) dot(c, cx - 10 + i * 4 + (q % 2), cy + 34 + j * 2 + (q >> 1), '#1a6a42'); }));
    // rack de jetons de Miaouss
    const rx0 = cx + 26, ry0 = 47;
    for (let y = 0; y < 9; y++) for (let x = 0; x < 68; x++) dot(c, rx0 + x, ry0 + y, !x || !y || x === 67 || y === 8 ? K : y < 2 ? '#8a5a2a' : '#4a2c14');
    const cols = ['#d8283c', '#2c6ad8', '#d89a18', '#f4f0e8', '#1b1528', '#2aa060'];
    for (let k = 0; k < 11; k++) for (let y = 2; y < 7; y++) for (let x = 0; x < 5; x++) dot(c, rx0 + 2 + k * 6 + x, ry0 + y, y === 2 ? '#ffffff' : (x === 0 ? K : cols[k % cols.length]));
  });

  function drawCard(c, x, y, p, o = {}) {
    const A = art();
    const w = A.CW * p, h = A.CH * p;
    let img = c ? A.face(c.r, c.s) : A.back(), sx = 1;
    if (c && o.flip != null && o.flip < 1) {
      const f = Math.max(0, o.flip);
      if (f < 0.5) { img = A.back(); sx = 1 - 2 * f; } else sx = 2 * f - 1;
    }
    const ww = Math.max(p, Math.round(w * sx / p) * p);
    x = Math.round(x / P) * P; y = Math.round(y / P) * P;
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(x + (w - ww) / 2 + p * 2, y + p * 2, ww, h);
    ctx.drawImage(img, x + (w - ww) / 2, y, ww, h);
    if (c && sx === 1 && c.r > 10 && c.r < 14) {
      ctx.save(); ctx.beginPath(); ctx.rect(x + 11 * p, y + 10 * p, 22 * p, 36 * p); ctx.clip();
      mon(A.faceMon[c.r], x + 22 * p, y + 44 * p, 26 * p);
      ctx.restore();
    }
    if (o.gold) {
      ctx.fillStyle = GOLD;
      ctx.fillRect(x - P, y - P, w + 2 * P, P); ctx.fillRect(x - P, y + h, w + 2 * P, P);
      ctx.fillRect(x - P, y, P, h); ctx.fillRect(x + w, y, P, h);
    }
    if (o.dim) { ctx.fillStyle = 'rgba(10,8,20,.45)'; ctx.fillRect(x, y, w, h); }
    ctx.globalAlpha = 1;
  }

  /** Cartes gagnantes à montrer (les 5 meilleures de chaque gagnant à l'abattage). */
  function winCards() {
    const out = { board: new Set(), hole: new Set() };
    if (!V || V.step !== 'end' || V.seats.filter(s => !s.fold).length < 2) return null;
    V.seats.forEach((s, i) => {
      if (!s.win || !s.shown || !s.hole[0]) return;
      const all = s.hole.concat(V.board);
      for (const k of He().bestFive(all)) { if (k < 2) out.hole.add(i + ':' + k); else out.board.add(k - 2); }
    });
    return out;
  }

  function draw() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(W, Math.round(r.width * dpr));
    if (cv.width !== pw) { cv.width = pw; cv.height = Math.round(pw * H / W); }
    ctx.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
    ctx.imageSmoothingEnabled = false;
    for (const a of anims.values()) a.update(frameDt);
    ctx.drawImage(floor(), 0, 0, W, H);
    // Miaouss, derrière la table
    ctx.drawImage(table(), 0, 0, W, H);
    // Miaouss, le croupier, debout au bord de la table (son rack de jetons à sa droite)
    mon(52, CX, 118, 92);
    text(T('Crupier'), CX, 134, 13, '#cfe8d8', 'center', '#0f4228', 3);
    if (!V) { text(T('Esperando la mesa…'), CX, 330, 22, '#ffffff'); return; }
    const win = winCards();

    // pot
    const bets = V.seats.reduce((a, s) => a + s.bet, 0);
    if (V.pot > 0) { chips(chipCol(V.pot), POT[0] - 70, POT[1] + 6, Math.min(5, 1 + Math.floor(Math.log2(V.pot / V.bb + 1)))); }
    if (V.pot + bets > 0 && V.step !== 'end') text(F('Bote: {x}', fmt(V.pot + bets)), POT[0] + 6, POT[1] + 2, 20, '#ffffff', 'center', '#0f4228', 5);
    else if (V.hand === 0) text("TEXAS HOLD'EM ROCKET", CX, 172, 22, '#e8c860', 'center', '#0f4228', 5);

    // tableau
    V.board.forEach((c, k) => {
      const t0 = anim.has('b' + k) ? anim.get('b' + k) : -9;
      if (t < t0) return;
      const u = ease((t - t0) / SLIDE), [bx, by] = boardPos(k);
      const lift = win && win.board.has(k) ? -8 : 0;
      drawCard(c, DEALER[0] + (bx - DEALER[0]) * u, DEALER[1] + (by + lift - DEALER[1]) * u, P,
               { flip: (t - t0 - SLIDE) / FLIP, gold: win && win.board.has(k), dim: win && !win.board.has(k) });
    });

    // places
    V.seats.forEach((s, i) => drawSeat(s, i, win));
    // mises posées devant chacun
    V.seats.forEach((s, i) => {
      if (!s.bet) return;
      const [x, y] = betPos(i);
      chips(chipCol(s.bet), x, y, Math.min(4, 1 + Math.floor(Math.log2(s.bet / V.bb + 1))));
      text(fmt(s.bet), x, y + 24, 15, '#ffffff', 'center', K, 4);
    });
    // jetons en vol
    for (let k = flights.length - 1; k >= 0; k--) {
      const f = flights[k];
      if (t < f.t0) continue;
      const u = (t - f.t0) / f.dur;
      if (u >= 1) { flights.splice(k, 1); continue; }
      const e = ease(u), x = f.x0 + (f.x1 - f.x0) * e, y = f.y0 + (f.y1 - f.y0) * e - Math.sin(u * Math.PI) * 26;
      chips(f.col, x, y, f.n);
    }
    // bulles
    for (let k = bubbles.length - 1; k >= 0; k--) {
      const b = bubbles[k], age = t - b.t0;
      if (age > 2.2) { bubbles.splice(k, 1); continue; }
      const [x0, y] = seatXY(b.i), x = isMe(b.i) ? x0 - 200 : x0, w = Math.max(56, tw(b.txt, 15) + 18), by = (isMe(b.i) ? y + 10 : y - 34) - Math.min(4, age * 30);
      ctx.globalAlpha = age > 1.8 ? (2.2 - age) / 0.4 : 1;
      panel(x - w / 2, by - 20, w, 26, K, b.col === GOLD ? GOLD : '#9b7cff');
      text(b.txt, x, by - 2, 15, b.col, 'center', null);
      ctx.globalAlpha = 1;
    }
    // résultat
    if (V.step === 'end') drawResult();
    if (V.phase === 'idle') {
      panel(CX - 210, 250, 420, 44, K, '#9b7cff');
      text(me >= 0 && V.seats[me].stack <= 0 ? T('Sin fichas: vuelve a comprar o levántate.') : T('Esperando jugadores con fichas…'), CX, 279, 17, '#ffffff', 'center', null);
    }
  }

  function drawSeat(s, i, win) {
    const [x, y] = seatXY(i), mine = isMe(i), turn = V.phase === 'bet' && V.turn === i;
    const pw = mine ? 196 : 140, ph = mine ? 56 : 54;
    // cartes
    const p = mine ? P : 1;
    if (s.hole.length && !s.out) {
      const ft = anim.get('f' + i);
      s.hole.forEach((c, k) => {
        const t0 = anim.has('c' + i + ':' + k) ? anim.get('c' + i + ':' + k) : -9;
        if (t < t0) return;
        let [hx, hy] = holePos(i, k);
        const u = ease((t - t0) / SLIDE);
        let x0 = DEALER[0] + (hx - DEALER[0]) * u, y0 = DEALER[1] + (hy - DEALER[1]) * u, alpha = 1;
        if (s.fold && ft != null) {
          const f = (t - ft) / 0.45;
          if (f >= 1 && !mine) return;
          if (!mine) { x0 += (DEALER[0] - x0) * ease(f); y0 += (DEALER[1] - y0) * ease(f); alpha = 1 - f; } else alpha = 0.4;
        } else if (s.fold && !mine) return;
        const showT = anim.get('s' + i);
        const flip = mine ? (t - t0 - SLIDE) / FLIP : showT != null ? (t - showT) / FLIP : 1;
        const lift = win && win.hole.has(i + ':' + k) ? -8 : 0;
        drawCard(c, x0, y0 + lift, p, { flip, alpha, gold: win && win.hole.has(i + ':' + k), dim: win && s.win && !win.hole.has(i + ':' + k) });
      });
    }
    // plaque
    const blink = turn && Math.floor(t * 3) % 2;
    ctx.globalAlpha = s.out ? 0.45 : s.fold && V.hand ? 0.7 : 1;
    panel(x - pw / 2, y - ph / 2, pw, ph, turn ? '#2b1757' : K, turn ? (blink ? GOLD : '#c9a23a') : s.win && V.step === 'end' ? GOLD : mine ? '#7dffb0' : '#7b5fc0');
    mon(s.dex, x - pw / 2 + 26, y + ph / 2 - 6, 44, { shiny: s.shiny, alpha: s.out ? 0.5 : 1, dir: mine ? 0 : 0 });
    const tx = x - pw / 2 + 54;
    text(nm(s).slice(0, 14), tx, y - 4, 15, mine ? '#7dffb0' : '#ffffff', 'left', null);
    const sub = s.out ? T('Se ha ido') : !s.sit && s.stack <= 0 ? T('Sin fichas') : fmt(s.stack);
    ctx.drawImage(art().chip(2), tx, y + 4, 12, 13);
    text(sub, tx + 16, y + 16, 15, s.out ? '#8a93b0' : GOLD, 'left', null);
    // temps restant
    if (turn && deadline) {
      const left = Math.max(0, Math.min(1, (deadline - t) / HD.turnTime));
      ctx.fillStyle = '#1b1528'; ctx.fillRect(x - pw / 2 + 6, y + ph / 2 - 8, pw - 12, 4);
      ctx.fillStyle = left > 0.3 ? '#7dffb0' : '#ff8a96'; ctx.fillRect(x - pw / 2 + 6, y + ph / 2 - 8, (pw - 12) * left, 4);
    }
    ctx.globalAlpha = 1;
    // bouton et blindes
    if (V.hand > 0) {
      const [bx, by] = btnPos(i);
      if (i === V.btn) puck(bx, by, 'D', '#f4f0e8', K);
      else if (i === V.sbI && V.street === 'pre') puck(bx, by, 'SB', '#2c6ad8', '#ffffff');
      else if (i === V.bbI && V.street === 'pre') puck(bx, by, 'BB', '#d8283c', '#ffffff');
    }
    // ma main du moment
    if (mine && s.hole[0] && !s.fold && V.board.length) {
      const v = He().value(s.hole.concat(V.board));
      const lab = handName(v), w = tw(lab, 15) + 18;
      panel(584, 400, w, 28, K, '#7dffb0');
      text(lab, 584 + w / 2, 419, 15, '#7dffb0', 'center', null);
    }
  }
  /** Jeton rond (bouton du donneur, blindes) : disque pixelisé de 6 pixels de rayon. */
  function puck(x, y, lab, fill, ink) {
    x = Math.round(x / P) * P; y = Math.round(y / P) * P;
    for (let dy = -6; dy < 6; dy++) for (let dx = -6; dx < 6; dx++) {
      const d = Math.hypot(dx + 0.5, dy + 0.5);
      if (d > 6) continue;
      ctx.fillStyle = d > 5 ? K : dy < -3 && d > 4 ? '#ffffff' : fill;
      ctx.fillRect(x + dx * P, y + dy * P, P, P);
    }
    text(lab, x, y + 5, lab.length > 1 ? 10 : 13, ink, 'center', null);
  }
  function drawResult() {
    const ws = V.seats.map((s, i) => [s, i]).filter(([s]) => s.win > 0);
    if (!ws.length) return;
    const alive = V.seats.filter(s => !s.fold).length;
    const [s] = ws[0];
    const title = ws.length > 1 ? T('Bote repartido') : F('¡{x} gana!', nm(s));
    const sub = alive > 1 && s.v ? handName(s.v) + ' · +' + fmt(ws.reduce((a, [q]) => a + q.win, 0)) : '+' + fmt(s.win);
    // (au plus 290 de large : les cartes des places du haut commencent à côté)
    const ts = tw(title, 20) > 260 ? 16 : 20, ss = tw(sub, 15) > 260 ? 13 : 15;
    const w = Math.min(290, Math.max(220, tw(title, ts) + 30, tw(sub, ss) + 30));
    const mineWin = ws.some(([, i]) => i === me);
    panel(CX - w / 2, 136, w, 54, mineWin ? '#1c6b3e' : '#2b1757', mineWin ? '#7dffb0' : GOLD);
    text(title, CX, 160, ts, '#ffffff', 'center', K, 4);
    text(sub, CX, 182, ss, '#ffe066', 'center', K, 3);
  }

  // ---------------- commandes ----------------
  function legalMe() {
    if (!V || me < 0 || V.phase !== 'bet' || V.turn !== me) return null;
    // la vue contient tout ce qu'il faut pour connaître ses choix
    return He().legal(V, me);
  }
  const myTurn = () => !!legalMe() && sentAct !== V.seq && t >= dealHold - 0.15;

  function doAct(a) {
    if (!myTurn()) return;
    if (mode === 'guest') { sentAct = V.seq; G.Net.toHost({ k: 'he', e: ['a', V.hand, a] }); renderCtrl(); return; }
    He().act(st, me, a);
  }
  function potNow() { return V.pot + V.seats.reduce((a, s) => a + s.bet, 0); }

  function renderHead() {
    const s = save();
    $('he-coins').textContent = fmt(s ? s.coins : 0);
    const ex = $('he-exit');
    ex.textContent = performance.now() < leaveArm ? T('¿Seguro? Te retiras') : T('Levantarse');
    ex.classList.toggle('gold', performance.now() < leaveArm);
    if (V && V.hand) $('he-hand').textContent = F('Mano n.º {x}', V.hand);
  }

  let ctrlKey = '';
  function renderCtrl() {
    const box = $('he-ctrl');
    if (!box) return;
    const L = myTurn() ? legalMe() : null;
    const s = V && me >= 0 ? V.seats[me] : null;
    const key = [V && V.seq, !!L, sentAct, pendingRebuy, s && s.stack, s && s.sit, t >= dealHold, G.I18n.lang].join('|');
    if (key === ctrlKey) return;
    ctrlKey = key;
    box.innerHTML = '';
    const btn = (txt, cls, fn, dis) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.innerHTML = txt; b.disabled = !!dis; b.onclick = fn; b.dataset.sfx = 'none'; box.appendChild(b); return b; };
    if (!V || !s) { box.insertAdjacentHTML('beforeend', `<span class="he-wait">${T('Miaouss prepara la mesa…')}</span>`); return; }
    if (s.stack <= 0 && (!s.sit || V.phase === 'idle') && !s.out) {
      const S = HD.stakes[stakeI];
      btn(T('Volver a comprar') + ' · ' + fmt(S.buyIn), 'gold', rebuy, pendingRebuy || (save() && save().coins < S.buyIn));
      box.insertAdjacentHTML('beforeend', `<span class="he-wait">${T(pendingRebuy ? 'Entrarás en la próxima mano.' : 'Te has quedado sin fichas.')}</span>`);
      return;
    }
    if (!L) {
      const who = V.phase === 'bet' && V.seats[V.turn] ? F('Turno de {x}…', nm(V.seats[V.turn])) : V.step === 'end' ? T('Miaouss paga el bote…') : V.phase === 'idle' ? T('Esperando jugadores con fichas…') : T('Miaouss reparte…');
      box.insertAdjacentHTML('beforeend', `<span class="he-wait">${s.fold && V.hand && V.phase !== 'idle' ? T('Te has retirado de esta mano.') + ' ' : ''}${who}</span>`);
      return;
    }
    btn(T('Retirarse') + ' <kbd>F</kbd>', 'ghost he-fold', () => doAct({ t: 'f' }));
    if (L.check) btn(T('Pasar') + ' <kbd>C</kbd>', 'he-call', () => doAct({ t: 'k' }));
    else btn((L.toCall >= s.stack ? T('All-in') : T('Igualar')) + ' · ' + fmt(L.toCall) + ' <kbd>C</kbd>', 'he-call', () => doAct({ t: 'c' }));
    if (L.raise) {
      raiseTo = Math.max(L.raise.min, Math.min(L.raise.max, raiseTo || L.raise.min));
      const rb = btn('', 'gold he-raise', () => doAct({ t: 'r', a: raiseTo }));
      const row = document.createElement('div');
      row.className = 'he-raise-row';
      const pot = potNow(), sb = V.sb;
      const presets = [['Mín.', L.raise.min], ['½ bote', V.cur + Math.round((pot + (V.cur - s.bet)) / 2)], ['Bote', V.cur + pot + (V.cur - s.bet)], ['All-in', L.raise.max]];
      row.innerHTML = `<input type="range" min="${L.raise.min}" max="${L.raise.max}" step="${sb}" value="${raiseTo}">` +
        presets.map(([lab, v], k) => `<button class="btn small ghost" type="button" data-k="${k}">${T(lab)}</button>`).join('');
      const input = row.querySelector('input');
      const label = () => { rb.innerHTML = (raiseTo >= L.raise.max ? T('All-in') : V.cur === 0 ? T('Apostar') : T('Subir a')) + ' · ' + fmt(raiseTo) + ' <kbd>R</kbd>'; };
      input.oninput = () => { raiseTo = Math.max(L.raise.min, Math.min(L.raise.max, +input.value)); if (raiseTo > L.raise.max - sb) raiseTo = L.raise.max; label(); };
      row.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { raiseTo = Math.max(L.raise.min, Math.min(L.raise.max, Math.round(presets[+b.dataset.k][1] / sb) * sb)); if (+b.dataset.k === 3) raiseTo = L.raise.max; input.value = raiseTo; label(); G.Audio.sfx('click'); }; });
      label();
      box.appendChild(row);
    }
  }
  function renderTimer() {
    const b = $('he-ctrl').querySelector('.he-call');
    if (b) b.style.setProperty('--left', Math.max(0, Math.min(1, (deadline - t) / HD.turnTime)));
  }

  // ---------------- journal ----------------
  const cardHtml = c => `<span class="he-c ${c.s === 'h' || c.s === 'd' ? 'red' : ''}">${sym(c)}</span>`;
  /** Une ligne du journal ; kind : 'hand' (titre de main), 'html' (cartes, notre propre HTML), sinon du texte. */
  function addLog(txt, kind) {
    if (!txt) return;
    const box = $('he-log');
    if (!box) return;
    const div = document.createElement('div');
    div.className = 'he-l' + (kind === 'hand' ? ' he-l-hand' : '');
    // (les noms viennent des joueurs : jamais en HTML)
    if (kind === 'html') div.innerHTML = txt; else div.textContent = txt;
    box.appendChild(div);
    while (box.children.length > 80) box.firstChild.remove();
    box.scrollTop = box.scrollHeight;
  }

  // ---------------- aide : les combinaisons ----------------
  const HELP = [
    ['Escalera real', 'A K Q J 10 del mismo palo.', 'As Ks Qs Js Ts'],
    ['Escalera de color', 'Cinco seguidas del mismo palo.', '9h 8h 7h 6h 5h'],
    ['Póker', 'Cuatro cartas iguales.', 'Qs Qh Qd Qc 7s'],
    ['Full', 'Un trío y una pareja.', 'Ks Kh Kd 4c 4s'],
    ['Color', 'Cinco del mismo palo.', 'Ad Jd 8d 5d 2d'],
    ['Escalera', 'Cinco seguidas (el As vale arriba o abajo).', '8c 7d 6h 5s 4c'],
    ['Trío', 'Tres cartas iguales.', '7s 7h 7d Kc 2s'],
    ['Doble pareja', 'Dos parejas.', 'Js Jd 3c 3h As'],
    ['Pareja', 'Dos cartas iguales.', 'Th Tc 9s 5d 2h'],
    ['Carta alta', 'Nada: manda la carta más alta.', 'Ah Jc 8s 6d 3h']
  ];
  function helpOpen() {
    const R = { A: 14, K: 13, Q: 12, J: 11, T: 10 };
    $('he-pop-list').innerHTML = HELP.map(([n, d, ex]) => `<div class="he-h-row"><b>${T(n)}</b><span class="he-h-ex">${ex.split(' ').map(x => cardHtml({ r: R[x[0]] || +x[0], s: x[1] })).join(' ')}</span><small>${T(d)}</small></div>`).join('') +
      `<p class="note">${T('Cada uno juega la mejor combinación de 5 cartas entre sus 2 cartas y las 5 de la mesa. Ciega pequeña y ciega grande antes de repartir; el botón D gira una plaza en cada mano. Rondas: antes del flop, flop (3 cartas), turn (1) y river (1).')}</p>`;
    $('he-pop').classList.remove('hidden');
  }

  // ---------------- dans la salle (« Jouer ») ----------------
  /** Le panneau du mode poker dans la salle. o : { host, n (joueurs), stake, onStake(i) } */
  function renderInto(box, o) {
    const key = [o.host, o.n, o.stake, G.I18n.lang].join('|');
    if (box.dataset.k === key) return;
    box.dataset.k = key;
    const nb = HD.bots[Math.min(HD.bots.length, Math.max(1, o.n)) - 1] || 0;
    const coins = (save() && save().coins) || 0;
    box.innerHTML = `<div class="he-lob">
      <div class="he-lob-meow"></div>
      <div class="he-lob-txt"><b>${T('Mesa de Texas Hold\'em')}</b>
        <small>${o.n < 2 ? F('Tú contra {x} bots de la Team Rocket. Miaouss reparte.', nb) : F('{x} jugadores y {x} bots de la Team Rocket. Miaouss reparte.', o.n, nb)}</small></div>
      <div class="he-stakes">${HD.stakes.map((S, i) => `<button type="button" class="btn small ${i === o.stake ? 'gold' : 'ghost'}" data-st="${i}" ${o.host ? '' : 'disabled'}>
        <b>${F('Ciegas {x}/{x}', fmt(S.sb), fmt(S.bb))}</b><small><span class="coin"></span> ${F('Entrada {x}', fmt(S.buyIn))}</small></button>`).join('')}</div>
      ${coins < HD.stakes[o.stake].buyIn ? `<p class="note bad">${T('No tienes monedas suficientes para esta mesa.')}</p>` : ''}
    </div>`;
    box.querySelector('.he-lob-meow').appendChild(G.UI.spriteCanvas(52, 64, 64, { scale: 2, lively: true }));
    box.querySelectorAll('[data-st]').forEach(b => { b.onclick = () => { if (o.host) { o.onStake(+b.dataset.st); G.Audio.sfx('click'); } }; });
  }
  const canAfford = i => ((save() && save().coins) || 0) >= HD.stakes[clampStake(i)].buyIn;

  function init() {
    G.Net.on(onNet);
    $('he-exit').onclick = leaveTable;
    $('he-help').onclick = () => { G.Audio.sfx('click'); helpOpen(); };
    $('he-pop-close').onclick = () => $('he-pop').classList.add('hidden');
    $('he-pop').onclick = e => { if (e.target === $('he-pop')) $('he-pop').classList.add('hidden'); };
    addEventListener('keydown', e => {
      if (!mode || $('scr-holdem').classList.contains('hidden') || /INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
      const k = e.key.toLowerCase(), L = myTurn() ? legalMe() : null;
      if (e.key === 'Escape') { $('he-pop').classList.add('hidden'); return; }
      if (!L) return;
      if (k === 'f') doAct({ t: 'f' });
      else if (k === 'c') doAct(L.check ? { t: 'k' } : { t: 'c' });
      else if (k === 'r' && L.raise) doAct({ t: 'r', a: raiseTo });
    });
    setInterval(() => { if (mode) { renderHead(); renderCtrl(); } }, 500);
  }

  return { init, renderInto, startSolo, startNet, recover, canAfford, enabled: on, get active() { return !!mode; } };
})();
