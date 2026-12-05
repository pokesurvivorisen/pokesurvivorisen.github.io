/* ============ rocket-casino.js — Casino Rocket (menu principal) ============
 * FORK PokéSurvivor ISEN. Le casino de l'événement Team Rocket du jeu d'origine
 * (PokéSurvivor, JPTER78), qui n'existe pas dans la version dont ce fork est parti.
 * Repris du port Godot « Pokémon Survivors » de JayElDragon
 * (github.com/JayElDragon/poke-survivor, scripts/rocket_casino.gd), licence MIT :
 *   Copyright (c) 2026 JPTER78 (original PokéSurvivor)
 *   Copyright (c) 2026 JayElDragon (Android port, Godot)
 * Règles et textes identiques ; traduit de GDScript en JavaScript (dessin sur <canvas>).
 * Différences : on y entre depuis le menu principal à tout moment (plus pendant les
 * runs), et les prix qui n'existent pas ici (estela Team Rocket, skin Mewtwo Obsidiana)
 * deviennent des Tickets Légendaires et Pikachu shiny (js/data/economy.js).
 *
 * Jeux, payés en Pokémonedas : Tragaperras Rocket, Voltorb escondido, Carrera Rocket,
 * Ruleta Rocket (ajoutée par le fork) et ¡Atrapa a Pikachu! (trois plans d'affilée).
 * FORK : Blackjack Rocket et Póker Rocket (js/ui/casino-cards.js, G.FORK.features.cardGames).
 * Parties illimitées tant qu'on a des pièces (economy.js : limits).
 */
G.CasinoUI = (() => {
  const $ = G.UI.$;
  const C = G.ECONOMY.casino;
  const T = s => G.T(s), F = (s, ...a) => G.I18n.f(s, ...a);
  const W = 720, H = 300;                    // taille logique du terrain de jeu
  const GOLD = '#ffd23f';
  const PLANS = [
    ['PLAN A: la trampa del agujero', 'Abre la trampilla justo cuando pise las hojas. Ni antes ni después.'],
    ['PLAN B: ¿cuál es Pikachu?', 'Toca al Pikachu de verdad entre los que se le parecen. ¡Ojo con Mimikyu!'],
    ['PLAN C: la red a prueba de rayos', 'Dispara por delante de él: la red tarda en llegar. Tienes 3.']
  ];
  const NO_COINS = 'Sin monedas no hay juego, miau. La salida está por ahí.';

  let betI = 0, plays = {}, screen = 'lobby', g = {}, t = 0, boomI = -1, boomT = 0;
  let raf = 0, last = 0, cv = null, ctx = null;
  const cards = G.CasinoCards;

  const save = () => G.DB.save;
  const coins = () => (save() ? save().coins : 0);
  // Parties restantes : illimité si C.limits est null (choix du fork, voir economy.js).
  const left = game => (!C.limits ? Infinity : Math.max(0, (C.limits[game] != null ? C.limits[game] : 3) - (plays[game] || 0)));
  const fmt = n => Math.floor(n).toLocaleString(G.I18n.locale);
  const bet = () => C.bets[betI];
  // FORK : tours gratuits (codes promo) de la machine à sous (save.casinoFree) et de la roulette
  // (save.casinoFreeR) : joués à C.freeBet, sans payer.
  const FREE = { slots: 'casinoFree', roulette: 'casinoFreeR', blackjack: 'casinoFreeB', poker: 'casinoFreeP' };
  const freeOf = id => (FREE[id] && save() && save()[FREE[id]]) || 0;
  const free = () => freeOf('slots');
  /** Consomme un tour gratuit du jeu `id` (comme charge, sans payer). → true s'il y en avait un. */
  function useFree(id) {
    const s = save();
    if (!FREE[id] || freeOf(id) <= 0 || left(id) <= 0) return false;
    s[FREE[id]]--;
    plays[id] = (plays[id] || 0) + 1;
    s.stats.casinoPlays = (s.stats.casinoPlays || 0) + 1;
    G.DB.commit();
    say('');
    return true;
  }
  /** Bouton de la machine à sous : gratuit s'il en reste, sinon à la mise choisie. */
  const slotBtn = () => (free() > 0 ? [F('Tirada gratis ({x}) · {x}', free(), fmt(C.freeBet)), slotSpin, left('slots') > 0]
                                    : [T('Tirar') + ' · ' + fmt(bet()), slotSpin, left('slots') > 0 && coins() >= bet()]);
  const nameOf = dex => (G.DEX_BY[dex] ? G.DEX_BY[dex].name : '?');
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------------- entrée / sortie ----------------

  function init() {
    $('rc-exit').onclick = close;
    // FORK : les jeux de cartes (js/ui/casino-cards.js) utilisent le terrain, la mise et la caisse d'ici.
    cards.attach({ ctx: () => ctx, t: () => t, mon, text, ctrl, bet, coins, left, fmt, charge, spend, pay, stake, freeOf, freeBet: C.freeBet,
                   say: (msg, good) => say(msg, good) });
  }

  function open() {
    plays = {}; betI = Math.min(betI, C.bets.length - 1);
    G.UI.show('scr-casino');
    G.Sprites.preload([25, 100, 778, 52, 24, 53, ...C.runners.map(r => r[0]), ...C.lookalikes]);
    lobby();
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  /** En sortant, ce qui était en jeu se règle (course lancée, Voltorb à encaisser). */
  /** ¿Hay algo girando o corriendo? (no se puede cambiar de juego hasta que acabe) */
  const rolling = () => (screen === 'race' && !!g.fin && !g.done) || (screen === 'roulette' && g.spin >= 0) || (screen === 'slots' && g.spin >= 0) ||
    (cards.has(screen) && cards.busy(screen));

  function close() {
    if (screen === 'slots' && g.spin >= 0) { g.spin = -1; slotDone(); }
    if (screen === 'roulette' && g.spin >= 0) rDone();
    if (screen === 'race' && g.fin && !g.done) raceDone();
    if (screen === 'voltorb' && g.live && g.safe > 0) voltCash();
    if (cards.has(screen)) cards.finish(screen);
    cancelAnimationFrame(raf); raf = 0;
    screen = 'lobby';
    G.MenuUI.open();
  }

  // ---------------- en-tête et messages ----------------

  function say(msg, good) {
    const el = $('rc-say');
    el.textContent = msg ? T(msg) : '';
    el.className = 'rc-say' + (good === true ? ' good' : good === false ? ' bad' : '');
    $('rc-coins').textContent = fmt(coins());
    G.UI.refreshCoins();
  }

  function charge(amount, game) {
    const s = save();
    if (!s || left(game) <= 0 || s.coins < amount) { say(NO_COINS); return false; }
    s.coins -= amount;
    plays[game] = (plays[game] || 0) + 1;
    s.stats.casinoPlays = (s.stats.casinoPlays || 0) + 1;
    G.DB.commit();
    say('');
    return true;
  }

  /** FORK : mise en plus pendant une partie (doubler, séparer au blackjack) : ne compte pas une partie. */
  function spend(amount) {
    const s = save();
    if (!s || s.coins < amount) { say(NO_COINS); return false; }
    s.coins -= amount;
    G.DB.commit();
    say('');
    return true;
  }

  /** FORK : mise d'une partie de cartes : une partie gratuite s'il en reste (C.freeBet), sinon la mise choisie. → 0 si impossible. */
  function stake(game) {
    if (useFree(game)) return C.freeBet;
    return charge(bet(), game) ? bet() : 0;
  }

  function pay(amount) {
    if (amount > 0) { save().coins += amount; G.DB.commit(); G.Audio.sfx('coin'); }
    say('');
  }

  const result = (text, good) => say(text, good);

  // ---------------- vestíbulo ----------------

  function lobby(msg = '') {
    screen = 'lobby'; g = {};
    say(msg || (coins() < C.bets[0] ? NO_COINS : C.limits ? '¡Bienvenido, miau! Cada juego se puede jugar 3 veces; atrapar a Pikachu, solo una.'
      : '¡Bienvenido, miau! Juega cuanto quieras mientras te queden monedas.'));
    const b = $('rc-body');
    b.innerHTML = `
      <div class="rc-bet"><span>Tu apuesta:</span>${C.bets.map((v, i) =>
        `<button class="btn small ${i === betI ? 'gold' : 'ghost'}" data-bet="${i}" ${coins() < v ? 'disabled' : ''}><span class="coin"></span> ${fmt(v)}</button>`).join('')}</div>
      ${free() > 0 ? `<p class="note center" style="margin:4px 0">${G.Icons.html('ball4', 16)} ${F('Tienes {x} tiradas gratis en la tragaperras ({x} cada una).', free(), fmt(C.freeBet))}</p>` : ''}
      ${freeOf('roulette') > 0 ? `<p class="note center" style="margin:4px 0">${G.Icons.html('coin', 16)} ${F('Tienes {x} giros gratis en la ruleta ({x} cada uno).', freeOf('roulette'), fmt(C.freeBet))}</p>` : ''}
      ${freeOf('blackjack') > 0 ? `<p class="note center" style="margin:4px 0">${G.Icons.html('coin', 16)} ${F('Tienes {x} manos gratis en el blackjack ({x} cada una).', freeOf('blackjack'), fmt(C.freeBet))}</p>` : ''}
      ${freeOf('poker') > 0 ? `<p class="note center" style="margin:4px 0">${G.Icons.html('coin', 16)} ${F('Tienes {x} manos gratis en el póker ({x} cada una).', freeOf('poker'), fmt(C.freeBet))}</p>` : ''}
      <div class="rc-games">
        ${card('slots', 'Tragaperras Rocket', 'Tres iguales ganan. Tres R: el premio gordo y un Ticket Legendario.')}
        ${card('voltorb', 'Voltorb escondido', 'Abre Poké Balls y el premio sube. Hay 2 Voltorb: plántate antes de que explote uno.')}
        ${card('race', 'Carrera Rocket', 'Elige corredor: cuanto más lento, más paga.')}
        ${card('roulette', 'Ruleta Rocket', 'Rojo o negro, par o impar, una docena o un número: el número paga ×36.')}
        ${cards.has('blackjack') ? card('blackjack', 'Blackjack Rocket', 'Acércate a 21 sin pasarte y gana a Miaouss, el crupier. El blackjack paga 3 a 2.') : ''}
        ${G.HoldemUI && G.HoldemUI.enabled() ? card('holdem', 'Texas Hold\'em Rocket', 'Póker de verdad: dos cartas, cinco en la mesa, ciegas y all-in. Contra los bots de la Team Rocket o con tus amigos.') : ''}
        ${cards.has('poker') ? card('poker', 'Póker Rocket', 'Cinco cartas y dos cambios: guarda las buenas y cambia el resto. Desde una doble pareja, cobras.') : ''}
      </div>
      <div class="rc-pika">
        <div class="rc-pika-mon" id="rc-pika-mon"></div>
        <div class="rc-pika-txt"><h3>¡Atrapa a Pikachu!</h3>
          <p>${T('Por una vez estás del lado del Team Rocket: tres planes seguidos para atraparlo. Si falla uno, sales volando. Solo tienes un intento.')}
            ${T(F('Premio: Pikachu shiny y {x} Tickets Legendarios.', C.pikaPrize.tL))}</p></div>
        <button class="btn gold" data-game="pika" ${left('pika') <= 0 || coins() < C.pikaCost ? 'disabled' : ''}>${T('Jugar')} · ${fmt(C.pikaCost)}</button>
      </div>`;
    b.querySelectorAll('[data-bet]').forEach(el => { el.onclick = () => { betI = +el.dataset.bet; G.Audio.sfx('click'); lobby(); }; });
    b.querySelectorAll('[data-game]').forEach(el => { el.onclick = () => { G.Audio.sfx('click'); start(el.dataset.game); }; });
    $('rc-pika-mon').appendChild(G.UI.spriteCanvas(25, 96, 84, { lively: true, scale: 2 }));
    const icon = { slots: 'ball4', roulette: 'coin' };
    for (const id of ['slots', 'voltorb', 'race', 'roulette', 'blackjack', 'holdem', 'poker']) {
      const slot = b.querySelector(`[data-ico="${id}"]`);
      if (!slot) continue;
      if (cards.has(id) || id === 'holdem') slot.appendChild(cards.icon(id));
      else if (icon[id]) slot.innerHTML = G.Icons.html(icon[id], 64);
      else slot.appendChild(G.UI.spriteCanvas(id === 'voltorb' ? 100 : 53, 96, 80, { scale: 3 }));
    }
  }

  function card(id, title, desc) {
    // (FORK : le Texas Hold'em a ses propres tables : il faut l'entrée de la plus petite.)
    const off = id === 'holdem' ? !G.HoldemUI.canAfford(0) : left(id) <= 0 || (coins() < bet() && !(freeOf(id) > 0));
    return `<button class="rc-card rc-${id}" data-game="${id}" ${off ? 'disabled' : ''}>
      <span class="rc-ico" data-ico="${id}"></span><b>${T(title)}</b><small>${T(desc)}</small>
      ${C.limits ? `<em>${F('{x} restantes', left(id))}</em>` : ''}</button>`;
  }

  // ---------------- un juego ----------------

  function start(id) {
    // FORK : le Texas Hold'em se joue à une table de la salle (« Jouer ») : seul ou avec des amis.
    if (id === 'holdem') { cancelAnimationFrame(raf); raf = 0; screen = 'lobby'; G.LobbyUI.open('holdem'); return; }
    if (id === 'pika' ? left('pika') <= 0 || coins() < C.pikaCost : left(id) <= 0 || (coins() < bet() && !(freeOf(id) > 0))) { lobby(NO_COINS); return; }
    screen = id; g = {}; boomI = -1;
    const msgs = { slots: 'Apuestas {x} por tirada, miau.', voltorb: 'Apuestas {x} por partida, miau. Si sale un Voltorb, lo pierdes todo.',
                   race: 'Apuestas {x} por carrera, miau. ¿Por quién?', roulette: 'Apuestas {x} por tirada, miau. ¿A qué?',
                   blackjack: 'Apuestas {x} por mano, miau. Acércate a 21 sin pasarte.', poker: 'Apuestas {x} por mano, miau. Tienes dos cambios; desde una doble pareja, cobras.', pika: 'Tres planes del Team Rocket. Si falla uno, Pikachu os manda volando.' };
    say(id === 'pika' ? msgs.pika : F(msgs[id], fmt(bet())));
    $('rc-body').innerHTML = `<div class="rc-stage" id="rc-stage"><div class="rc-main"><div class="rc-field rc-f-${id}"><canvas id="rc-cv" width="${W}" height="${H}"></canvas></div><div class="rc-ctrl" id="rc-ctrl"></div></div></div>`;
    cv = $('rc-cv'); ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    cv.onpointerdown = tap;
    if (id === 'slots') { g = { reels: ['ball', 'ball2', 'ball'], spin: -1 }; ctrl([slotBtn()]); }
    else if (id === 'voltorb') { g = { board: [], open: {}, safe: 0, live: false, boom: -1 }; ctrl([[T('Empezar') + ' · ' + fmt(bet()), voltBegin, left('voltorb') > 0]]); }
    else if (id === 'race') { g = { pick: -1, t: -1, win: -1 }; raceMenu(); }
    else if (id === 'roulette') { g = { sel: null, spin: -1, angle: 0, ball: -Math.PI / 2, hist: rHist }; rouletteCtrl(); }
    else if (cards.has(id)) cards.start(id);
    else { g = { st: 'ready', plan: -1, t: 0, fx: [] }; ctrl([[T('Empezar') + ' · ' + fmt(C.pikaCost), pikaBegin, left('pika') > 0]]); }
    $('scr-casino').scrollTop = 0;   // FORK : sur téléphone on avait descendu la liste : le jeu s'ouvre en haut
  }

  /** Botones de abajo: [texto, acción, activo]; siempre con « Otros juegos ». */
  function ctrl(btns, extra = '') {
    const box = $('rc-ctrl');
    if (!box) return;
    box.innerHTML = '';
    for (const [txt, fn, on] of btns) {
      const b = document.createElement('button');
      b.className = 'btn gold'; b.innerHTML = txt; b.disabled = !on; b.dataset.sfx = 'none';
      b.onclick = fn;
      box.appendChild(b);
    }
    if (extra) box.insertAdjacentHTML('beforeend', extra);
    const other = document.createElement('button');
    other.className = 'btn ghost'; other.textContent = T('Otros juegos');
    other.disabled = rolling();                // pendant un tirage ou une course, on attend la fin
    other.onclick = () => { if (!rolling()) lobby(); };
    box.appendChild(other);
    if (C.limits) box.insertAdjacentHTML('beforeend', `<span class="rc-left">${F('{x} restantes', left(screen))}</span>`);
  }

  // --- Tragaperras ---
  function slotPick() {
    const Wt = C.slotWeights, tot = Object.values(Wt).reduce((a, b) => a + b, 0);
    let r = Math.floor(Math.random() * tot);
    for (const k in Wt) { r -= Wt[k]; if (r < 0) return k; }
    return 'ball';
  }
  function slotSpin() {
    if (g.spin >= 0) return;
    // FORK : un tour gratuit s'il en reste (mise C.freeBet), sinon on paie la mise choisie.
    if (useFree('slots')) g.bet = C.freeBet;
    else if (!charge(bet(), 'slots')) return;
    else g.bet = bet();
    g.reels = [slotPick(), slotPick(), slotPick()];
    g.spin = 0;
    G.Audio.sfx('select');
    ctrl([[T('Tirar') + ' · ' + fmt(g.bet), slotSpin, false]]);
  }
  function slotDone() {
    const r = g.reels, b = g.bet || bet();
    let k = 0;
    if (r[0] === r[1] && r[1] === r[2]) k = C.slotPay3[r[0]];
    else if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) k = 1;
    pay(b * k);
    if (k >= 3 && r[0] === 'R') {
      const s = save();
      s.tickets.tL = (s.tickets.tL || 0) + C.jackpotTL;
      G.DB.commit();
      result(F('¡¡PREMIO GORDO!! +{x} y un Ticket Legendario', fmt(b * k)), true);
      G.Audio.sfx('legend');
    } else if (k >= 3) result(F('¡Tres iguales! +{x}', fmt(b * k)), true);
    else if (k === 1) result('Pareja: recuperas tu apuesta, miau.', true);
    else result('La casa gana, miau.', false);
    ctrl([slotBtn()]);
  }

  // --- Voltorb escondido ---
  function voltBegin() {
    if (!charge(bet(), 'voltorb')) return;
    const b = Array.from({ length: 9 }, (_, i) => i < C.voltorbs);
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    g = { board: b, open: {}, safe: 0, live: true, boom: -1 };
    boomI = -1;
    say('Elige una Poké Ball');
    ctrl([[T('Plantarse y cobrar'), voltCash, false]]);
  }
  function voltPick(i) {
    if (!g.live || g.open[i] != null) return;
    if (g.board[i]) {
      g.live = false; g.boom = i; boomI = i; boomT = 0;
      G.Audio.sfx('break');
      result('¡Voltorb! Pierdes la apuesta, miau.', false);
      ctrl([[T('Empezar') + ' · ' + fmt(bet()), voltBegin, left('voltorb') > 0 && coins() >= bet()]]);
      return;
    }
    g.safe++;
    g.open[i] = C.voltMult[g.safe - 1];
    G.Audio.sfx('coin');
    if (g.safe >= C.voltMult.length) { voltCash(); return; }
    say(F('Premio: {x}', fmt(bet() * C.voltMult[g.safe - 1])));
    ctrl([[T('Plantarse y cobrar'), voltCash, true]]);
  }
  function voltCash() {
    if (!g.live || g.safe <= 0) return;
    const prize = Math.floor(bet() * C.voltMult[g.safe - 1]);
    g.live = false; g.boom = -2;                // se enseñan los Voltorb sin explotar
    pay(prize);
    result(F('¡Cobras {x}, miau!', fmt(prize)), true);
    ctrl([[T('Empezar') + ' · ' + fmt(bet()), voltBegin, left('voltorb') > 0 && coins() >= bet()]]);
  }

  // --- Carrera Rocket ---
  function raceMenu() {
    const busy = g.t >= 0 || (g.fin && !g.done);
    const btns = C.runners.map(([dex, k], i) => [`<span class="rc-run" data-dex="${dex}"></span>${nameOf(dex)} ×${k}`, () => raceGo(i),
      left('race') > 0 && coins() >= bet() && !busy]);
    ctrl(btns);
    $('rc-ctrl').querySelectorAll('.rc-run').forEach(el => el.appendChild(G.UI.spriteCanvas(+el.dataset.dex, 30, 28, { scale: 1 })));
  }
  function raceGo(i) {
    if (!charge(bet(), 'race')) return;
    let v = 0;
    for (const r of C.runners) v += 1 / r[1];
    v = 1 / v;
    let roll = Math.random(), win = 0;
    for (let k = 0; k < C.runners.length; k++) { roll -= v / C.runners[k][1]; if (roll < 0) { win = k; break; } }
    const fin = C.runners.map((_, k) => (k === win ? 5 : rand(5.3, 6.4)));
    g = { pick: i, t: -3.4, win, fin, done: false, seed: Math.random() * 10 };
    say(F('Tu corredor: {x}', nameOf(C.runners[i][0])));
    raceMenu();
  }
  function raceDone() {
    g.done = true;
    const win = g.win, nm = nameOf(C.runners[win][0]);
    if (win === g.pick) {
      const prize = bet() * C.runners[win][1];
      pay(prize);
      result(F('¡Gana {x}! Te llevas {x}.', nm, fmt(prize)), true);
    } else result(F('¡Gana {x}! La casa gana, miau.', nm), false);
    g.t = -1;
    raceMenu();
  }

  // --- ¡Atrapa a Pikachu! (terreno lógico 480 × 220) ---
  function pikaBegin() { if (charge(C.pikaCost, 'pika')) pikaPlan(0); }
  function pikaPlan(p) {
    g = { st: 'card', plan: p, t: 0, fx: (g && g.fx) || [] };
    G.Audio.sfx('select');
    say(PLANS[p][0]);
    ctrl([[p === 0 ? T('¡Abrir!') : T('Toca la pantalla'), pikaOpen, false]]);
  }
  function trapPath() {
    const pts = [[0, -24, 'stop']], st = { t: 0, x: -24 };
    const walk = (x, sp, mode) => { st.t += Math.abs(x - st.x) / sp; st.x = x; pts.push([st.t, x, mode]); };
    const stop = d => { st.t += d; pts.push([st.t, st.x, 'stop']); };
    walk(110 + 40 * Math.random(), 80, 'walk');
    stop(0.4 + 0.5 * Math.random());
    for (let i = 0, n = 1 + Math.floor(Math.random() * 2); i < n; i++) {
      walk(230 - 25 * Math.random(), 104, 'walk');
      stop(0.3 + 0.6 * Math.random());
      walk(st.x - 25 - 50 * Math.random(), 88, 'back');
      stop(0.2 + 0.4 * Math.random());
    }
    walk(230 - 15 * Math.random(), 104, 'walk');
    stop(0.35 + Math.random());
    walk(510, 175, 'dash');
    return pts;
  }
  function trapAt(path, tt) {
    const lastP = path[path.length - 1];
    if (tt >= lastP[0]) return [lastP[1], lastP[2], true];
    let z = 1;
    while (path[z][0] < tt) z++;
    const a = path[z - 1], b = path[z];
    const u = b[0] > a[0] ? (tt - a[0]) / (b[0] - a[0]) : 1;
    return [a[1] + (b[1] - a[1]) * u, b[2], false];
  }
  function crowd(round) {
    const f = C.finds[round];
    const pool = C.lookalikes.slice().sort(() => Math.random() - 0.5);
    if (round > 0) pool.unshift(778);                       // Mimikyu disfrazado
    const list = [25, ...pool.slice(0, f[0] - 1)].sort(() => Math.random() - 0.5);
    const cols = Math.ceil(Math.sqrt(2 * list.length)), rows = Math.ceil(list.length / cols);
    const cw = (446 - 34) / cols, ch = (208 - 82) / rows;
    return list.map((dex, i) => {
      const a = Math.random() * 6.2832;
      return { dex, x: 34 + cw * (i % cols + 0.2 + 0.6 * Math.random()), y: 82 + ch * (Math.floor(i / cols) + 0.2 + 0.6 * Math.random()),
               vx: Math.cos(a) * f[2], vy: Math.sin(a) * f[2], turn: 0.4 + 1.2 * Math.random() };
    });
  }
  function pikaFail(text) {
    g.st = 'fail'; g.t = 0;
    result(text, false);
    G.Audio.sfx('error');
    ctrl([[T('Sin más intentos'), pikaOpen, false]]);
  }
  function pikaFx(x, y, col, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, s = rand(50, 170);
      g.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: rand(0.4, 0.8), col });
    }
  }
  function pikaOpen() { pikaTap(-1, -1); }
  function pikaTap(x, y) {
    if (g.st !== 'play') return;
    const p = g.plan;
    if (p === 0) {
      if (x >= 0) return;
      const at = trapAt(g.path, g.t);
      if (Math.abs(at[0] - 300) <= 16) {
        g.st = 'caught'; g.t = 0; g.x = at[0];
        result('¡Ha caído!...', true);
        G.Audio.sfx('hit');
        pikaFx(300, 170, '#c8a875', 18);
      } else pikaFail(at[0] < 300 ? '¡Demasiado pronto! Pikachu ha visto la trampa.' : '¡Demasiado tarde!');
    } else if (p === 1 && x >= 0) {
      let best = null, bd = 28;
      for (const c of g.list) { const d = Math.hypot(c.x - x, c.y - 14 - y); if (d < bd) { bd = d; best = c; } }
      if (!best) return;
      if (best.dex !== 25) {
        pikaFail(best.dex === 778 ? '¡Era Mimikyu, disfrazado! Y Pikachu lo ha visto todo.' : F('¡Era {x}! Y Pikachu lo ha visto todo.', nameOf(best.dex)));
        return;
      }
      G.Audio.sfx('coin');
      pikaFx(best.x, best.y - 14, GOLD, 16);
      g.round++;
      if (g.round >= C.finds.length) { g.st = 'found'; g.t = 0; result('¡Lo tienes! Pero echa a correr...', true); return; }
      g.t = 0;
      g.list = crowd(g.round);
      say(F('¿Cuál es Pikachu? {x} de {x}', g.round + 1, C.finds.length));
    } else if (p === 2 && x >= 0) {
      if (g.net || g.shots <= 0) return;
      g.shots--;
      g.net = { x, y, t: 0 };
      G.Audio.sfx('select');
      say(F('Redes: {x}', g.shots));
    }
  }
  function pikaWin() {
    g.st = 'won'; g.t = 0;
    const s = save(), P = C.pikaPrize;
    s.stats.pikaWins = (s.stats.pikaWins || 0) + 1;
    let shiny = false;
    if (P.shiny && G.Sprites.hasShiny(P.shiny) && !s.shiny[P.shiny]) {
      s.shiny[P.shiny] = { at: Date.now(), from: 'casino' };
      if (!s.owned[P.shiny]) s.owned[P.shiny] = { at: Date.now(), from: 'casino' };
      shiny = true;
    }
    s.tickets.tL = (s.tickets.tL || 0) + P.tL;
    G.DB.commit(true);
    G.Audio.sfx('legend');
    result(T('¡¡POR FIN!! ¡Hemos atrapado a Pikachu!') + ' ' + (shiny ? F('Premio: Pikachu shiny y {x} Tickets Legendarios.', P.tL) : F('Premio: {x} Tickets Legendarios.', P.tL)), true);
    ctrl([[T('Sin más intentos'), pikaOpen, false]]);
  }
  function pikaTick(dt) {
    g.t = (g.t || 0) + dt;
    const fx = g.fx || [];
    for (let i = fx.length - 1; i >= 0; i--) {
      const q = fx[i];
      q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 200 * dt;
      if (q.t > q.life) fx.splice(i, 1);
    }
    const st = g.st, p = g.plan;
    if (st === 'card' && g.t >= 2.4) {
      g.st = 'play'; g.t = 0;
      if (p === 0) { g.path = trapPath(); say('Espera...'); ctrl([[T('¡Abrir!'), pikaOpen, true]]); }
      else if (p === 1) { g.round = 0; g.list = crowd(0); say(F('¿Cuál es Pikachu? {x} de {x}', 1, C.finds.length)); ctrl([[T('¡Toca a Pikachu!'), pikaOpen, false]]); }
      else {
        g.run = { x: 240, y: 160, a: Math.random() * 6.2832, speed: 170, turn: rand(0.55, 1.1), pause: 0 };
        g.shots = C.netShots; g.net = null;
        say(F('Redes: {x}', C.netShots));
        ctrl([[T('Toca para disparar'), pikaOpen, false]]);
      }
    } else if (st === 'caught' && g.t >= 1.5) pikaPlan(1);
    else if (st === 'found' && g.t >= 0.9) pikaPlan(2);
    else if (st === 'netted' && g.t >= 1.0) pikaWin();
    else if (st === 'fail' && g.t >= 2.1 && !g.ended) { g.ended = true; result('¡El Team Rocket sale volando otra vez!', false); }
    else if (st === 'play') {
      if (p === 0) {
        const at = trapAt(g.path, g.t);
        g.x = at[0]; g.walk = at[1] !== 'stop'; g.back = at[1] === 'back';
        if (at[1] === 'dash' && !g.dashed) { g.dashed = true; say('¡Ahora o nunca!'); }
        if (at[2]) pikaFail('Ha pasado de largo...');
      } else if (p === 1) {
        const sp = C.finds[g.round][2];
        for (const c of g.list) {
          c.x += c.vx * dt; c.y += c.vy * dt * 0.7;
          if (c.x < 34 || c.x > 446) { c.vx = -c.vx; c.x = Math.min(446, Math.max(34, c.x)); }
          if (c.y < 82 || c.y > 208) { c.vy = -c.vy; c.y = Math.min(208, Math.max(82, c.y)); }
          if ((c.turn -= dt) <= 0) { const a = Math.random() * 6.2832; c.vx = Math.cos(a) * sp; c.vy = Math.sin(a) * sp; c.turn = 0.4 + 1.2 * Math.random(); }
        }
        if (g.t >= C.finds[g.round][1]) pikaFail('¡Se acabó el tiempo! Pikachu se ha dado cuenta.');
      } else {
        const r = g.run;
        if (r.pause > 0) { if ((r.pause -= dt) <= 0) { r.a = Math.random() * 6.2832; r.turn = rand(0.55, 1.1); } }
        else {
          r.x += Math.cos(r.a) * r.speed * dt; r.y += Math.sin(r.a) * r.speed * dt * 0.7;
          if (r.x < 40 || r.x > 440) { r.x = Math.min(440, Math.max(40, r.x)); r.a = Math.PI - r.a; }
          if (r.y < 100 || r.y > 208) { r.y = Math.min(208, Math.max(100, r.y)); r.a = -r.a; }
          if ((r.turn -= dt) <= 0) r.pause = 0.12;
        }
        const net = g.net;
        if (net) {
          net.t += dt;
          if (net.t >= 0.4) {
            if (Math.hypot(r.x - net.x, r.y - 14 - net.y) <= 22) {
              g.st = 'netted'; g.t = 0;
              G.Audio.sfx('hit');
              pikaFx(r.x, r.y - 14, '#ffffff', 16);
              result('¡Dentro de la red!', true);
              return;
            }
            pikaFx(net.x, net.y, '#dfe6f0', 10);
            g.net = null; r.speed *= 1.2;
            G.Audio.sfx('error');
            if (g.shots <= 0) { pikaFail('¡Sin redes! Y Pikachu ya está cargando...'); return; }
          }
        }
        if (g.t >= C.netTime && !g.net) pikaFail('¡Se acabó el tiempo! Pikachu se ha escapado.');
      }
    }
  }

  // --- Ruleta Rocket (FORK, nuevo) : ruleta europea 0-36, una apuesta por tirada ---
  const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  const RCOL = n => (n === 0 ? '#1c8a4a' : REDS.has(n) ? '#c4223a' : '#1b1528');
  const RBETS = [['red', 'Rojo'], ['black', 'Negro'], ['even', 'Par'], ['odd', 'Impar'], ['low', '1-18'], ['high', '19-36'],
                 ['d1', '1ª docena'], ['d2', '2ª docena'], ['d3', '3ª docena']];
  const SPIN_T = 4;                          // segundos que gira la ruleta
  let rHist = [];                            // últimos números (se guardan al cambiar de juego)
  function rWins(sel, n) {
    if (typeof sel === 'number') return n === sel;
    if (n === 0) return false;
    return { red: REDS.has(n), black: !REDS.has(n), even: n % 2 === 0, odd: n % 2 === 1, low: n <= 18, high: n >= 19,
             d1: n <= 12, d2: n > 12 && n <= 24, d3: n > 24 }[sel];
  }
  function rMult(sel) {
    const P = C.roulette;
    if (typeof sel === 'number') return P.number;
    return sel[0] === 'd' ? P.dozen : sel === 'red' || sel === 'black' ? P.color : sel === 'even' || sel === 'odd' ? P.parity : P.half;
  }
  const rName = sel => (typeof sel === 'number' ? F('Número {x}', sel) : T(RBETS.find(b => b[0] === sel)[1]));
  function rouletteCtrl() {
    const spinning = g.spin >= 0;
    // (FORK : giro gratis s'il en reste, à C.freeBet.)
    const fr = freeOf('roulette');
    ctrl([fr > 0 ? [F('Giro gratis ({x}) · {x}', fr, fmt(C.freeBet)), rSpin, g.sel != null && !spinning && left('roulette') > 0]
                 : [T('Girar') + ' · ' + fmt(bet()), rSpin, g.sel != null && !spinning && left('roulette') > 0 && coins() >= bet()]]);
    const row = document.createElement('div');
    row.className = 'rc-rbets';
    for (const [id, label] of RBETS) {
      const b = document.createElement('button');
      b.className = 'btn small ' + (g.sel === id ? 'gold' : 'ghost') + ' rc-rb-' + id;
      b.textContent = T(label); b.disabled = spinning;
      b.onclick = () => rPick(id);
      row.appendChild(b);
    }
    $('rc-ctrl').prepend(row);
  }
  function rPick(sel) {
    if (g.spin >= 0) return;
    g.sel = sel;
    G.Audio.sfx('select');
    say(F('{x} · paga ×{x}', rName(sel), rMult(sel)));
    rouletteCtrl();
  }
  function rSpin() {
    if (g.spin >= 0 || g.sel == null) return;
    // FORK : un giro gratis s'il en reste (mise C.freeBet), sinon on paie la mise choisie.
    if (useFree('roulette')) g.bet = C.freeBet;
    else if (!charge(bet(), 'roulette')) return;
    else g.bet = bet();
    g.result = Math.floor(Math.random() * 37);
    // La ruleta da varias vueltas y se para con el número arriba, bajo la flecha.
    const step = 6.2832 / 37, idx = WHEEL.indexOf(g.result);
    const base = -Math.PI / 2 - (idx + 0.5) * step;
    g.from = g.angle;
    g.to = g.from + ((base - g.from) % 6.2832 + 6.2832) % 6.2832 + 6.2832 * 4;
    g.spin = 0;
    G.Audio.sfx('select');
    say(F('{x} · paga ×{x}', rName(g.sel), rMult(g.sel)));
    rouletteCtrl();
  }
  function rTick(dt) {
    if (g.spin < 0) return;
    g.spin += dt;
    const u = Math.min(1, g.spin / SPIN_T), e = 1 - Math.pow(1 - u, 3);
    g.angle = g.from + (g.to - g.from) * e;
    g.ball = -Math.PI / 2 - (1 - e) * 6.2832 * 6;        // la bola gira al revés y cae arriba
    if (u >= 1) rDone();
  }
  function rDone() {
    g.spin = -1;
    const n = g.result;
    rHist = g.hist = [n, ...g.hist].slice(0, 12);
    if (rWins(g.sel, n)) {
      const prize = (g.bet || bet()) * rMult(g.sel);
      pay(prize);
      result(F('¡Sale el {x}! Te llevas {x}.', n, fmt(prize)), true);
      if (typeof g.sel === 'number') G.Audio.sfx('legend');
    } else result(F('¡Sale el {x}! La casa gana, miau.', n), false);
    rouletteCtrl();
  }
  /** Casillas del tapete (lógicas) : { n, x, y, w, h } ; el 0 a la izquierda. */
  function rCells() {
    const x0 = 352, y0 = 34, cw = (W - x0 - 18) / 13, ch = 52, out = [{ n: 0, x: x0, y: y0, w: cw, h: ch * 3 }];
    for (let c = 0; c < 12; c++) for (let r = 0; r < 3; r++) out.push({ n: 3 * c + (3 - r), x: x0 + cw * (c + 1), y: y0 + ch * r, w: cw, h: ch });
    return out;
  }

  // ---------------- bucle ----------------

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt; boomT += dt;
    for (const a of anims.values()) a.update(dt);
    try {
      if (screen === 'slots' && g.spin >= 0) { g.spin += dt; if (g.spin >= 1.6) { g.spin = -1; slotDone(); } }
      else if (screen === 'race' && g.fin && !g.done) { g.t += dt; if (g.t >= g.fin[g.win] + 0.3) raceDone(); }
      else if (screen === 'pika') pikaTick(dt);
      else if (screen === 'roulette') rTick(dt);
      else if (cards.has(screen)) cards.tick(screen, dt);
      if (screen !== 'lobby' && ctx) draw();
    } catch (e) { console.error('[Casino]', e); }
  }

  function tap(e) {
    const r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
    if (screen === 'voltorb') {
      voltCells().forEach((c, i) => { if (x >= c.x && x <= c.x + c.s && y >= c.y && y <= c.y + c.s) voltPick(i); });
    } else if (screen === 'roulette') {
      const c = rCells().find(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
      if (c) rPick(c.n);
    } else if (cards.has(screen)) {
      cards.tap(screen, x, y);
    } else if (screen === 'pika') {
      const k = pk(), o = po();
      pikaTap((x - o.x) / k, (y - o.y) / k);
    }
  }

  // ---------------- dibujo ----------------

  const anims = new Map();
  /** Pokémon con los pies en (x, y) y altura h. dir: 0 abajo · 2 derecha · 6 izquierda. */
  function mon(dex, x, y, h, dir = 0, alpha = 1, walk = false) {
    const key = dex + (walk ? '/w' : '');
    let a = anims.get(key);
    if (!a) { a = new G.Sprites.Animator(dex, 1); a.loop(walk ? 'Walk' : 'Idle'); anims.set(key, a); }
    a.scale = h / (G.Sprites.bodyHeight(dex, 1) || 24);
    a.dir = dir;
    a.draw(ctx, x, y, { alpha });
  }
  const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const circ = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, 6.2832); ctx.fill(); };
  const line = (x0, y0, x1, y1, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  function box(x, y, w, h, fill, border, bw, rad) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, rad);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (border && bw) { ctx.strokeStyle = border; ctx.lineWidth = bw; ctx.stroke(); }
  }
  function text(s, x, y, size, col, align = 'center', outline = null, ow = 0) {
    ctx.font = `700 ${size}px Pixelify, monospace`; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    if (outline) { ctx.lineJoin = 'round'; ctx.strokeStyle = outline; ctx.lineWidth = ow; ctx.strokeText(s, x, y); }
    ctx.fillStyle = col; ctx.fillText(s, x, y);
  }
  function sym(k, x, y, r) {
    if (k === 'R') { text('R', x, y + r * 0.72, Math.round(r * 2.2), '#e8333f', 'center', '#5a0a12', 8); return; }
    G.Icons.draw(ctx, k, Math.round(x - r), Math.round(y - r), Math.round(r * 2));
  }
  function sky(c0, c1, h) { const gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, c0); gr.addColorStop(1, c1); rect(0, 0, W, h, gr); }
  function cloud(x, y, s) {
    const c = 'rgba(255,255,255,.95)';
    circ(x, y, 14 * s, c); circ(x + 16 * s, y + 4 * s, 11 * s, c); circ(x - 15 * s, y + 5 * s, 10 * s, c); rect(x - 24 * s, y + 4 * s, 50 * s, 10 * s, c);
  }
  function grass(x, y, w, h, dark = '#3f8a3c', light = '#6cc35a') {
    const gr = ctx.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, light); gr.addColorStop(1, dark); rect(x, y, w, h, gr);
    for (let i = 0, n = Math.floor(w * h / 900); i < n; i++) {
      const gx = x + (i * 97.3) % w, gy = y + 6 + (i * 61.7) % (h - 6), sw = Math.sin(t * 2 + i) * 1.5, gc = i % 2 ? '#7fd06a' : '#2f6a2c';
      line(gx, gy, gx - 3 + sw, gy - 7, gc, 2); line(gx + 3, gy, gx + 4 + sw, gy - 9, gc, 2);
    }
    const fl = ['#ffffff', GOLD, '#ff8ad8', '#ff6b6b'];
    for (let i = 0, n = Math.floor(w / 40); i < n; i++) {
      const fx = x + (i * 173 + 30) % w, fy = y + 10 + (i * 79) % (h - 14);
      for (let q = 0; q < 4; q++) circ(fx + Math.cos(q * 1.5708) * 3, fy + Math.sin(q * 1.5708) * 3, 2.5, fl[i % 4]);
      circ(fx, fy, 2, '#ffb020');
    }
  }
  function tree(x, y, s, col = '#2f7a3a') {
    rect(x - 5 * s, y - 18 * s, 10 * s, 22 * s, '#6b4423');
    circ(x, y - 34 * s, 22 * s, shade(col, -0.2)); circ(x - 12 * s, y - 26 * s, 15 * s, col); circ(x + 12 * s, y - 28 * s, 15 * s, col);
    circ(x - 5 * s, y - 42 * s, 12 * s, shade(col, 0.15));
  }
  function pine(x, y, s, col) {
    for (let k = 0; k < 3; k++) {
      const w = (26 - k * 6) * s, yy = y - k * 16 * s;
      ctx.fillStyle = shade(col, k * 0.06); ctx.beginPath(); ctx.moveTo(x - w, yy); ctx.lineTo(x + w, yy); ctx.lineTo(x, yy - 26 * s); ctx.fill();
    }
    rect(x - 4 * s, y, 8 * s, 10 * s, '#4a3018');
  }
  function balloon(x, y, s) {                // globo con cara de Meowth y cesta
    line(x - 14 * s, y + 26 * s, x - 10 * s, y + 46 * s, '#6b4423', 2); line(x + 14 * s, y + 26 * s, x + 10 * s, y + 46 * s, '#6b4423', 2);
    rect(x - 14 * s, y + 44 * s, 28 * s, 14 * s, '#a8683a');
    circ(x, y, 30 * s, '#f4dfa8');
    for (const d of [-1, 1]) { ctx.fillStyle = '#f4dfa8'; ctx.beginPath(); ctx.moveTo(x + d * 26 * s, y - 14 * s); ctx.lineTo(x + d * 20 * s, y - 40 * s); ctx.lineTo(x + d * 8 * s, y - 24 * s); ctx.fill(); }
    circ(x, y - 20 * s, 6 * s, GOLD); circ(x - 10 * s, y - 2 * s, 5 * s, '#1b1528'); circ(x + 10 * s, y - 2 * s, 5 * s, '#1b1528');
    line(x - 6 * s, y + 12 * s, x + 6 * s, y + 12 * s, '#1b1528', 2);
    for (let k = 0; k < 3; k++) {
      line(x - 14 * s, y + (6 + k * 4) * s, x - 34 * s, y + (2 + k * 6) * s, '#1b1528', 1.5);
      line(x + 14 * s, y + (6 + k * 4) * s, x + 34 * s, y + (2 + k * 6) * s, '#1b1528', 1.5);
    }
  }
  function net(x, y, r) {
    ctx.strokeStyle = 'rgba(242,245,255,.95)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.stroke();
    for (let v = -3; v <= 3; v++) {
      const w = v / 3.4 * r, hh = Math.sqrt(Math.max(0, r * r - w * w));
      line(x + w, y - hh, x + w, y + hh, 'rgba(242,245,255,.8)', 1); line(x - hh, y + w, x + hh, y + w, 'rgba(242,245,255,.8)', 1);
    }
  }
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
    return '#' + c.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
  }

  function draw() {
    // FORK : el lienzo toma el tamaño real en pantalla (× densidad de píxeles) y se dibuja
    // en coordenadas lógicas W × H : más grande y nítido en cualquier pantalla.
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(W, Math.round(r.width * dpr));
    if (cv.width !== pw) { cv.width = pw; cv.height = Math.round(pw * H / W); }
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (screen === 'slots') drawSlots();
    else if (screen === 'voltorb') drawVolt();
    else if (screen === 'race') drawRace();
    else if (screen === 'pika') drawPika();
    else if (screen === 'roulette') drawRoulette();
    else if (cards.has(screen)) cards.draw(screen);
  }

  // Ruleta Rocket : la rueda a la izquierda, el tapete a la derecha.
  function drawRoulette() {
    rect(0, 0, W, H, '#0f4d2e');
    for (let i = 0; i < 60; i++) rect((i * 97) % W, (i * 53) % H, 2, 2, 'rgba(255,255,255,.05)');
    const cx = 170, cy = 152, R = 128, step = 6.2832 / 37;
    circ(cx, cy + 6, R + 16, 'rgba(0,0,0,.35)');
    circ(cx, cy, R + 14, '#5a3214'); circ(cx, cy, R + 6, '#8a5a2a');
    for (let i = 0; i < 37; i++) {
      const a0 = g.angle + i * step, n = WHEEL[i];
      ctx.fillStyle = RCOL(n); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a0 + step); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a0 + step / 2 + Math.PI / 2);
      ctx.font = '700 12px Pixelify, monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.fillText(String(n), 0, -R + 15);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,210,63,.55)'; ctx.lineWidth = 1;
    for (let i = 0; i < 37; i++) { const a = g.angle + i * step; line(cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 'rgba(255,210,63,.55)', 1); }
    circ(cx, cy, R * 0.62, '#7a4a24'); circ(cx, cy, R * 0.5, '#5a3214');
    for (let k = 0; k < 4; k++) { const a = g.angle * 1 + k * 1.5708; line(cx, cy, cx + Math.cos(a) * R * 0.48, cy + Math.sin(a) * R * 0.48, GOLD, 4); }
    circ(cx, cy, 12, GOLD); circ(cx - 3, cy - 3, 4, '#fff3b0');
    // flecha
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(cx - 10, cy - R - 20); ctx.lineTo(cx + 10, cy - R - 20); ctx.lineTo(cx, cy - R - 4); ctx.fill();
    // bola
    const spinning = g.spin >= 0, u = spinning ? Math.min(1, g.spin / SPIN_T) : 1;
    const br = spinning && u < 0.7 ? R + 2 : R - 9;
    if (spinning || g.result != null) circ(cx + Math.cos(g.ball) * br, cy + Math.sin(g.ball) * br, 6, '#ffffff');
    // tapete
    for (const c of rCells()) {
      const sel = g.sel === c.n || (typeof g.sel === 'string' && rWins(g.sel, c.n));
      box(c.x + 1, c.y + 1, c.w - 2, c.h - 2, RCOL(c.n), sel ? GOLD : 'rgba(255,255,255,.35)', sel ? 3 : 1, 6);
      text(String(c.n), c.x + c.w / 2, c.y + c.h / 2 + 7, 18, '#ffffff');
      if (!spinning && g.result === c.n && g.hist.length) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(c.x + 4, c.y + 4, c.w - 8, c.h - 8); }
    }
    // últimos números
    text(T('Últimos:'), 352, 238, 16, '#cfe8d8', 'left');
    g.hist.forEach((n, i) => { const x = 352 + 18 + i * 30; circ(x, 262, 12, RCOL(n)); text(String(n), x, 268, 14, '#ffffff'); });
    if (g.sel != null) text(F('{x} · paga ×{x}', rName(g.sel), rMult(g.sel)), W - 18, 290, 18, GOLD, 'right');
  }

  // Tragaperras: una máquina grande con luces, rodillos y palanca.
  function drawSlots() {
    rect(0, 0, W, H, '#1e0b2c');
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.2832 + t * 0.15; line(W / 2, H * 0.45, W / 2 + Math.cos(a) * W, H * 0.45 + Math.sin(a) * W, 'rgba(153,77,230,.06)', 30); }
    const mw = Math.min(W * 0.62, 560), mx = W / 2 - mw / 2, my = 14, mh = H - 28;
    box(mx, my, mw, mh, '#c4223a', GOLD, 5, 22);
    for (let i = 0, n = 18; i < n; i++) {
      const u = i / (n - 1), c = (i + Math.floor(t * 8)) % 2 === 0 ? '#fff3b0' : '#a07a20';
      circ(mx + 14 + u * (mw - 28), my + 10, 4, c); circ(mx + 14 + u * (mw - 28), my + mh - 10, 4, c);
    }
    text('ROCKET SLOTS', W / 2, my + 44, 28, '#ffe066', 'center', '#5a0a12', 6);
    const rw = mw * 0.24, rh = Math.min(H * 0.5, 120), ry = my + 60;
    rect(W / 2 - rw * 1.6, ry - 8, rw * 3.2, rh + 16, '#1b0d1e');
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.strokeRect(W / 2 - rw * 1.6, ry - 8, rw * 3.2, rh + 16);
    const syms = ['ball', 'ball2', 'ball3', 'ballLux', 'ball4', 'R'];
    const st = g.spin;
    for (let i = 0; i < 3; i++) {
      const rx = W / 2 - rw * 1.5 + i * rw + 4, rww = rw - 8, cx = rx + rww / 2, cy = ry + rh / 2;
      rect(rx, ry, rww, rh, '#fbf6ec');
      const stopAt = 0.7 + 0.35 * i;
      ctx.save(); ctx.beginPath(); ctx.rect(rx, ry, rww, rh); ctx.clip();
      if (st >= 0 && st < stopAt) {
        const off = (st * 900 + i * 37) % rh;
        for (let k = -1; k <= 1; k++) sym(syms[(Math.floor(st * 14) + k + i * 2 + 9) % syms.length], cx, cy + k * rh * 0.62 + off - rh * 0.31, rh * 0.24);
        rect(rx, ry, rww, 10, 'rgba(217,204,191,.8)'); rect(rx, ry + rh - 10, rww, 10, 'rgba(217,204,191,.8)');
      } else sym(g.reels[i], cx, cy, rh * 0.3);
      ctx.restore();
      ctx.strokeStyle = '#8a1428'; ctx.lineWidth = 3; ctx.strokeRect(rx, ry, rww, rh);
    }
    line(W / 2 - rw * 1.6 + 6, ry + rh / 2, W / 2 + rw * 1.6 - 6, ry + rh / 2, 'rgba(255,77,89,.5)', 2);
    // palanca
    const lx = mx + mw + 18, pull = st >= 0 ? Math.min(1, Math.max(0, 1 - Math.abs(st - 0.25) * 4)) : 0;
    rect(lx - 6, ry + 20, 14, 46, '#9aa3b5');
    const ty = ry + 20 - 50 + pull * 70;
    line(lx + 1, ry + 40, lx + 1, ty, '#c9d0dc', 7); circ(lx + 1, ty, 14, '#e8333f'); circ(lx - 3, ty - 4, 4, 'rgba(255,255,255,.7)');
    // tabla de premios
    const py = my + mh - 30, items = Object.entries(C.slotPay3).sort((a, b) => b[1] - a[1]), step = (mw - 40) / items.length;
    items.forEach(([k, v], i) => { const px = mx + 20 + step * (i + 0.5); sym(k, px - 16, py, 11); text('×' + v, px - 2, py + 7, 18, '#fff3b0', 'left'); });
  }

  // Voltorb escondido: mesa de fieltro con 9 Poké Balls.
  function voltCells() {
    const cs = Math.min((H - 30) / 3, 78), gw = cs * 3 + 16, ox = W / 2 - gw / 2, oy = (H - gw) / 2;
    return Array.from({ length: 9 }, (_, i) => ({ x: ox + (i % 3) * (cs + 8), y: oy + Math.floor(i / 3) * (cs + 8), s: cs }));
  }
  function drawVolt() {
    rect(0, 0, W, H, '#0c2246');
    const tw = Math.min(W * 0.5, 420), tx = W / 2 - tw / 2;
    box(tx, 6, tw, H - 12, '#1c6b3e', '#8a5a2a', 10, 28);
    for (let i = 0; i < 40; i++) rect(tx + 16 + (i * 97) % (tw - 32), 22 + (i * 61) % (H - 44), 2, 2, 'rgba(255,255,255,.06)');
    const cells = voltCells();
    cells.forEach((c, i) => {
      const cx = c.x + c.s / 2, cy = c.y + c.s / 2;
      const shown = g.board.length === 9 && g.board[i] && g.boom !== -1;
      if (g.open[i] != null) {
        box(c.x + 6, c.y + 6, c.s - 12, c.s - 12, GOLD, '#fff6c8', 3, 14);
        text('×' + g.open[i], cx, cy + 9, 26, '#5a3a00');
      } else if (shown) {
        const k = 1 + (i === boomI && boomT < 0.6 ? 0.25 * Math.sin(boomT * 30) : 0);
        if (i === boomI && boomT < 0.8) circ(cx, cy, c.s * 0.55 * (1 + boomT), `rgba(255,191,51,${Math.max(0, 0.7 - boomT)})`);
        mon(100, cx, cy + c.s * 0.42, c.s * 0.95 * k);
      } else {
        const hov = 0.06 * Math.sin(t * 3 + i);
        circ(cx, cy + 5, c.s * 0.36, 'rgba(0,0,0,.25)');
        sym('ball', cx, cy, c.s * (0.36 + hov * 0.1));
      }
    });
    // multiplicadores a la derecha
    const mx = tx + tw + 24, rowH = (H - 36) / C.voltMult.length;
    C.voltMult.forEach((m, i) => {
      const lit = i < g.safe, y = 18 + i * rowH;
      box(mx, y, 90, rowH - 6, lit ? GOLD : 'rgba(255,255,255,.06)', null, 0, 10);
      text('×' + m, mx + 45, y + (rowH - 6) / 2 + 7, 20, lit ? '#5a3a00' : '#9fb4dc');
    });
    mon(100, tx - 70, H - 20, 110);
    text('× ' + C.voltorbs, tx - 70, 40, 28, '#ff8a96');
  }

  // Carrera Rocket: grada, pista de tierra y meta a cuadros.
  function drawRace() {
    sky('#5ab8f0', '#bfe8ff', H * 0.3);
    rect(0, H * 0.14, W, H * 0.18, '#6a4a8a');
    const cc = [GOLD, '#ff6b7a', '#7fd0ff', '#9ef28c', '#f4f0e8'];
    for (let i = 0; i < W / 18; i++) {
      const bob = Math.abs(Math.sin(t * 6 + i)) * 3;
      circ(i * 18 + 9, H * 0.2 - bob, 6, cc[i % 5]); circ(i * 18 + 15, H * 0.28 - bob * 0.5, 6, cc[(i + 2) % 5]);
    }
    rect(0, H * 0.3, W, 6, '#ffffff');
    for (let i = 0; i < W / 24; i++) rect(i * 24, H * 0.3, 12, 6, '#e8333f');
    grass(0, H * 0.32, W, H * 0.68);
    const lanes = C.runners.length, top = H * 0.38, lh = (H * 0.95 - top) / lanes;
    rect(0, top, W, lh * lanes, '#c49a5e');
    for (let l = 0; l <= lanes; l++) rect(0, top + l * lh - 2, W, 4, '#f4f0e8');
    for (let i = 0; i < 60; i++) rect((i * 83) % W, top + (i * 37) % (lh * lanes), 4, 3, '#a8804a');
    const fx = W * 0.86;
    for (let j = 0; j < lh * lanes / 10; j++) for (let k = 0; k < 2; k++) rect(fx + k * 10, top + j * 10, 10, 10, (j + k) % 2 === 0 ? '#20242c' : '#ffffff');
    const tt = g.t, fin = g.fin || [], x0 = 40;
    for (let l = 0; l < lanes; l++) {
      let x = x0;
      if (fin.length === lanes && tt > 0) {
        let u = Math.min(1, Math.max(0, tt / fin[l]));
        u = u + Math.sin(tt * 3 + l * 1.7 + (g.seed || 0)) * 0.03 * (1 - u) * u * 4;
        x = x0 + (fx + 20 - x0) * Math.min(1, Math.max(0, u));
      }
      const y = top + (l + 1) * lh - 6;
      if (l === g.pick) rect(x - 4, y - lh + 8, 8, 8, GOLD);
      const hop = tt > 0 ? Math.abs(Math.sin(t * 14 + l)) * 4 : 0;
      mon(C.runners[l][0], x, y - hop, lh * 1.25, 2, 1, tt > 0);
    }
    if (tt < 0 && fin.length === lanes) text(String(Math.ceil(-tt)), W / 2, H * 0.62, 64, '#ffffff', 'center', '#1b1528', 10);
  }

  // ¡Atrapa a Pikachu!: tres escenarios (terreno lógico 480 × 220, escalado y centrado).
  const pk = () => Math.min(W / 480, H / 220);
  const po = () => ({ x: (W - 480 * pk()) / 2, y: (H - 220 * pk()) / 2 });
  const fp = (x, y) => { const k = pk(), o = po(); return [o.x + x * k, o.y + y * k]; };
  function drawPika() {
    const plan = Math.max(0, g.plan), k = pk(), st = g.st;
    if (plan === 0) {
      sky('#5ab8f0', '#d4f0ff', H * 0.45);
      circ(W * 0.85, H * 0.14, 30, 'rgba(255,242,153,.25)'); circ(W * 0.85, H * 0.14, 22, '#fff3b0');
      cloud((W * 0.2 + t * 8) % (W + 80) - 40, H * 0.12, 1.1); cloud((W * 0.6 + t * 5) % (W + 80) - 40, H * 0.2, 0.8);
      for (let i = 0; i < 6; i++) circ(i * W / 5, H * 0.48, W * 0.13, '#7cc06a');
      grass(0, H * 0.42, W, H * 0.58);
      for (let i = 0; i <= W / 26; i++) rect(i * 26, H * 0.4, 6, 28, '#c9a26a');
      rect(0, H * 0.43, W, 5, '#a8804a'); rect(0, H * 0.5, W, 5, '#a8804a');
      tree(W * 0.08, H * 0.62, 1.6); tree(W * 0.94, H * 0.6, 1.4);
      const road = fp(0, 150);
      rect(0, road[1], W, 46 * k, '#d6ad6e'); rect(0, road[1], W, 4, '#b88a4e'); rect(0, road[1] + 42 * k, W, 4, '#b88a4e');
      const lp = fp(300, 172), opened = st === 'caught';
      if (opened) { ctx.save(); ctx.translate(lp[0], lp[1]); ctx.scale(1, 0.45); circ(0, 0, 26 * k, '#2a1a10'); ctx.restore(); }
      else for (let i = 0; i < 22; i++) { const a = i * 2.4, rr = (i * 7) % 22 * k; circ(lp[0] + Math.cos(a) * rr, lp[1] + Math.sin(a) * rr * 0.4, 6 * k, ['#4c8a3a', '#6aa84a', '#a8803a'][i % 3]); }
      const b = fp(70, 40 + Math.sin(t * 1.5) * 4); balloon(b[0], b[1], 0.9 * k);
      if (st === 'play' || opened) {
        const pp = fp(g.x == null ? -24 : g.x, 172 + (opened ? 18 : 0));
        const hop = g.walk ? Math.abs(Math.sin(t * 12)) * 3 : 0;
        mon(25, pp[0], pp[1] - hop, 46 * k, g.back ? 6 : 2, opened ? Math.max(0, 1 - g.t) : 1, !!g.walk);
      }
    } else if (plan === 1) {
      sky('#ff8a5a', '#ffd7a0', H * 0.42);
      circ(W / 2, H * 0.36, 34, '#ffef9a');
      for (let i = 0; i < 14; i++) { const bw = 30 + (i * 13) % 30, bh = 30 + (i * 29) % 50; rect(i * W / 13 - 10, H * 0.4 - bh, bw, bh, '#8a4a6a'); }
      grass(0, H * 0.38, W, H * 0.62, '#3a7a3a', '#6aaa4a');
      for (let i = 0; i < 4; i++) { const lx = W * (0.12 + 0.25 * i); rect(lx - 2, H * 0.18, 4, H * 0.22, '#3a3a4a'); circ(lx, H * 0.18, 14, 'rgba(255,242,153,.25)'); circ(lx, H * 0.18, 7, '#fff3b0'); }
      for (let i = 0; i < 5; i++) tree(W * (0.05 + 0.23 * i), H * 0.42, 0.9, '#3a8a3a');
      for (const c of g.list || []) {
        const cp = fp(c.x, c.y);
        ctx.save(); ctx.translate(cp[0], cp[1]); ctx.scale(1, 0.35); circ(0, 0, 12 * k, 'rgba(0,0,0,.25)'); ctx.restore();
        mon(c.dex, cp[0], cp[1], 40 * k, c.vx < 0 ? 6 : 2);
      }
      if (st === 'play' && g.round != null) { const f = C.finds[g.round], lt = Math.max(0, f[1] - g.t); rect(10, 10, (W - 20) * lt / f[1], 8, GOLD); }
    } else {
      sky('#2a2a6a', '#c87ab0', H * 0.45);
      for (let i = 0; i < 18; i++) circ((i * 131) % W, (i * 47) % (H * 0.3), 1.5 + 0.8 * Math.sin(t * 3 + i), 'rgba(255,255,230,.8)');
      circ(W * 0.15, H * 0.14, 18, '#f4f0e0');
      for (let i = 0; i < 12; i++) pine(i * W / 11, H * 0.46, 1.4, '#1f4a3a');
      grass(0, H * 0.42, W, H * 0.58, '#2a5a3a', '#4a8a4a');
      for (let i = 0; i < 8; i++) circ((i * 97 + t * 20) % W, H * 0.5 + (i * 41) % (H * 0.4) + Math.sin(t * 2 + i) * 6, 2.5, `rgba(255,255,128,${0.5 + 0.4 * Math.sin(t * 4 + i)})`);
      if (g.run) {
        const r = g.run, rp = fp(r.x, r.y);
        ctx.save(); ctx.translate(rp[0], rp[1]); ctx.scale(1, 0.35); circ(0, 0, 14 * k, 'rgba(0,0,0,.3)'); ctx.restore();
        if (st !== 'netted' && st !== 'won') for (let q = 0; q < 3; q++) {
          const a = t * 9 + q * 2.1;
          line(rp[0] + Math.cos(a) * 22 * k, rp[1] + (Math.sin(a) - 1.4) * 22 * k, rp[0] + Math.cos(a + 0.3) * 30 * k, rp[1] + (Math.sin(a + 0.3) - 1.4) * 30 * k, '#fff36a', 2);
        }
        mon(25, rp[0], rp[1], 46 * k, Math.cos(r.a) < 0 ? 6 : 2, 1, st === 'play' && r.pause <= 0);
        if (st === 'netted' || st === 'won') net(rp[0], rp[1] - 14 * k, 24 * k);
      }
      if (g.net) {
        const from = fp(52, 92), to = fp(g.net.x, g.net.y), u = Math.min(1, g.net.t / 0.4);
        net(from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u - Math.sin(u * Math.PI) * 30 * k, 22 * k * (0.5 + 0.5 * u));
      }
      const b = fp(52, 60 + Math.sin(t * 1.5) * 4); balloon(b[0], b[1], 0.8 * k);
      text('◎ ' + (g.shots || 0), W - 20, 30, 22, '#ffffff', 'right');
    }
    for (const q of g.fx || []) { const p = fp(q.x, q.y); ctx.globalAlpha = Math.max(0, 1 - q.t / q.life); circ(p[0], p[1], 3 * k, q.col); ctx.globalAlpha = 1; }
    if (st === 'card' || st === 'ready') {
      rect(0, 0, W, H, 'rgba(13,5,26,.65)');
      text(st === 'card' ? T(PLANS[plan][0]) : T('Pulsa Empezar'), W / 2, H * 0.42, 34, '#ffe066', 'center', '#3a0a12', 8);
      if (st === 'card') wrap(T(PLANS[plan][1]), W / 2, H * 0.58, W - 80, 20);
    } else if (st === 'fail' && g.t < 2) {
      circ(W / 2 + g.t * 220, H * 0.6 - g.t * 260, 10 + g.t * 6, `rgba(255,243,106,${Math.max(0, 1 - g.t * 0.5)})`);
    } else if (st === 'won') {
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832 + t; line(W / 2, H / 2, W / 2 + Math.cos(a) * W, H / 2 + Math.sin(a) * W, 'rgba(255,230,102,.12)', 18); }
    }
  }
  function wrap(s, x, y, maxW, size) {
    ctx.font = `700 ${size}px Pixelify, monospace`;
    const words = s.split(' '), lines = [];
    let cur = '';
    for (const w of words) { const tst = cur ? cur + ' ' + w : w; if (ctx.measureText(tst).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tst; }
    if (cur) lines.push(cur);
    lines.forEach((l, i) => text(l, x, y + i * (size + 6), size, '#ffffff'));
  }

  return { init, open, get screen() { return screen; } };
})();
