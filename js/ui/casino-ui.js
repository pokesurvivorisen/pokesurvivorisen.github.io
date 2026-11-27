/* ============ casino-ui.js — casino du menu principal (FORK) ============
 * On mise des Pokémonedas. Toutes les valeurs (mises, symboles, gains, quitte ou
 * double) sont dans js/data/economy.js (G.ECONOMY.casino).
 *
 *   Machine à sous  3 rouleaux de Pokémon. 3 identiques ou 2 identiques rapportent
 *                   « x3 » ou « x2 » fois la mise. 3 légendaires du jour : jackpot
 *                   et un Ticket Légendaire.
 *   Quitte ou double  après un gain : 2 Poké Balls, l'une double le gain, l'autre le
 *                   fait perdre. On peut encaisser quand on veut.
 *
 * Le gain est versé TOUT DE SUITE (et sauvegardé) : quitter l'écran ou recharger ne
 * fait rien perdre. « Quitte ou double » remet ce gain en jeu.
 */
G.CasinoUI = (() => {
  const $ = G.UI.$;
  const C = G.ECONOMY.casino;
  let bet = C.bets[0], busy = false;
  let pending = 0, doubles = 0;            // gain remis en jeu par « quitte ou double »
  let reels = [];                          // par rouleau : les canvas de chaque symbole

  /** Le légendaire du jour (le même pour tout le monde ce jour-là). */
  function jackpotDex() {
    const pool = C.jackpotPool.filter(d => G.DEX_BY[d] && G.SPRITE_META[d]);
    const day = Math.floor(Date.now() / 86400000);
    return pool.length ? pool[Math.floor(G.U.hash(day, 3, 77) * pool.length)] : 150;
  }
  const symbols = () => C.symbols.map(s => Object.assign({}, s, { dex: s.dex || jackpotDex() }));

  function roll(list) {
    let r = Math.random() * list.reduce((a, s) => a + s.weight, 0);
    for (let i = 0; i < list.length; i++) { r -= list[i].weight; if (r <= 0) return i; }
    return list.length - 1;
  }

  /** Gain (× mise) d'un tirage [i, j, k] : 3 identiques, sinon 2 identiques, sinon 0. */
  function payout(list, res) {
    const n = {};
    for (const i of res) n[i] = (n[i] || 0) + 1;
    for (const i in n) if (n[i] === 3) return { mult: list[i].x3, three: +i };
    for (const i in n) if (n[i] === 2) return { mult: list[i].x2, three: -1 };
    return { mult: 0, three: -1 };
  }

  function init() {
    $('cas-spin').onclick = spin;
    $('cas-take').onclick = take;
    $('cas-double').onclick = () => { if (pending > 0 && !busy) showBalls(); };
    for (const i of [0, 1]) { $('cas-ball' + i).innerHTML = G.Icons.html('ball', 48); $('cas-ball' + i).onclick = () => pickBall(i); }
  }

  function open() {
    G.UI.show('scr-casino', true);
    pending = 0; doubles = 0;
    build();
    render();
    msg('Elige tu apuesta y gira.');
  }

  function build() {
    const list = symbols();
    G.Sprites.preload(list.map(s => s.dex));
    const box = $('cas-reels');
    box.innerHTML = '';
    reels = [0, 1, 2].map(() => {
      const r = document.createElement('div');
      r.className = 'cas-reel';
      const cv = list.map((s, i) => {
        const c = G.UI.spriteCanvas(s.dex, 96, 96, { scale: 2 });
        c.style.display = i === 0 ? '' : 'none';
        r.appendChild(c);
        return c;
      });
      box.appendChild(r);
      return { el: r, cv, at: 0 };
    });
    // Mises
    const bets = $('cas-bets');
    bets.innerHTML = '';
    for (const b of C.bets) {
      const el = document.createElement('button');
      el.className = 'btn small' + (b === bet ? ' gold' : ' ghost');
      el.innerHTML = '<span class="coin"></span> ' + b.toLocaleString(G.I18n.locale);
      el.onclick = () => { if (busy) return; bet = b; build(); render(); };
      bets.appendChild(el);
    }
    // Table des gains
    $('cas-table').innerHTML = '<h3>' + G.T('Premios') + '</h3>' + list.map((s, i) => `
      <div class="cas-row"><span>${i === list.length - 1 ? '★ ' : ''}<span>${G.DEX_BY[s.dex] ? G.DEX_BY[s.dex].name : '?'}</span></span>
      <span>3 → <b>×${s.x3}</b></span><span>2 → <b>×${s.x2}</b></span></div>`).join('') +
      `<p class="note">★ ${G.I18n.f('Legendario del día: {x}. Tres seguidos dan además {x} Ticket Legendario.', G.DEX_BY[jackpotDex()] ? G.DEX_BY[jackpotDex()].name : '?', C.jackpotTL)}</p>`;
  }

  function show(r, i) {
    const R = reels[r];
    R.cv[R.at].style.display = 'none';
    R.at = i;
    R.cv[i].style.display = '';
  }

  function render() {
    const s = G.DB.save;
    $('cas-coins').innerHTML = '<span class="coin"></span> ' + (s ? s.coins : 0).toLocaleString(G.I18n.locale);
    $('cas-spin').disabled = busy || !s || s.coins < bet;
    $('cas-dbl-row').classList.toggle('hidden', !(pending > 0) || busy);
    $('cas-double').disabled = doubles >= C.doubleMax;
    G.UI.refreshCoins();
  }

  function msg(t, cls = '') { const m = $('cas-msg'); m.textContent = G.T(t); m.className = 'cas-msg ' + cls; }

  const wait = ms => new Promise(r => setTimeout(r, ms));

  async function spin() {
    const s = G.DB.save;
    if (busy || !s) return;
    if (s.coins < bet) { G.Audio.sfx('error'); msg('No tienes Pokémonedas suficientes.', 'bad'); return; }
    pending = 0; doubles = 0;
    $('cas-balls').classList.add('hidden');
    s.coins -= bet;
    busy = true; render();
    G.Audio.sfx('click');
    const list = symbols(), res = [roll(list), roll(list), roll(list)];
    // Les rouleaux défilent puis s'arrêtent un par un.
    const t0 = performance.now();
    for (let r = 0; r < 3; r++) {
      const stopAt = t0 + 700 + r * 380;
      while (performance.now() < stopAt) { show(r, Math.floor(Math.random() * list.length)); for (let q = r + 1; q < 3; q++) show(q, Math.floor(Math.random() * list.length)); await wait(70); }
      show(r, res[r]);
      G.Audio.sfx('select');
    }
    const p = payout(list, res);
    const win = Math.floor(bet * p.mult);
    s.coins += win;
    s.stats.casinoSpins = (s.stats.casinoSpins || 0) + 1;
    if (p.three === list.length - 1) {
      s.tickets.tL = (s.tickets.tL || 0) + C.jackpotTL;
      G.Audio.sfx('legend');
      msg(G.I18n.f('¡JACKPOT! +{x} Pokémonedas y un Ticket Legendario', win), 'jackpot');
    } else if (win > bet) { G.Audio.sfx('shiny'); msg(G.I18n.f('¡Ganas {x} Pokémonedas!', win), 'good'); }
    else if (win > 0) { G.Audio.sfx('coin'); msg(G.I18n.f('Recuperas {x} Pokémonedas.', win), ''); }
    else { msg('Nada esta vez…', 'bad'); }
    pending = win > 0 ? win : 0;
    G.DB.commit();
    busy = false; render();
  }

  /** Encaisse : le gain est déjà versé, on arrête simplement le quitte ou double. */
  function take() {
    if (busy) return;
    if (pending > 0) { G.Audio.sfx('coin'); msg(G.I18n.f('Cobras {x} Pokémonedas.', pending), 'good'); }
    pending = 0; doubles = 0;
    $('cas-balls').classList.add('hidden');
    render();
  }

  function showBalls() {
    $('cas-balls').classList.remove('hidden');
    for (const i of [0, 1]) $('cas-ball' + i).className = 'cas-ball';   // (le gain est tiré au clic, pas à l'avance)
    msg(G.I18n.f('Elige una Poké Ball: una dobla tus {x} Pokémonedas, la otra te las quita.', pending), '');
  }

  async function pickBall(i) {
    const s = G.DB.save;
    if (busy || !(pending > 0) || !s) return;
    busy = true; render();
    const ok = Math.random() < C.doubleChance;
    $('cas-ball' + i).classList.add(ok ? 'win' : 'lose');
    $('cas-ball' + (1 - i)).classList.add(ok ? 'lose' : 'win');
    await wait(450);
    if (ok) {
      s.coins += pending; pending *= 2; doubles++;
      G.Audio.sfx('shiny');
      msg(G.I18n.f('¡Doble! Ahora tienes {x} en juego.', pending), 'good');
    } else {
      s.coins = Math.max(0, s.coins - pending); pending = 0; doubles = 0;
      G.Audio.sfx('error');
      msg('Perdido… Suerte la próxima vez.', 'bad');
    }
    G.DB.commit();
    await wait(500);
    $('cas-balls').classList.add('hidden');
    busy = false; render();
  }

  return { init, open, get busy() { return busy; } };
})();
