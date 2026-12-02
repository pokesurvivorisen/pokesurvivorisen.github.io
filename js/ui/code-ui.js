/* ============ code-ui.js — bouton « Code » : codes promo ============
 * FORK PokéSurvivor ISEN. Les codes et leurs cadeaux sont dans js/data/promo-codes.js.
 * Un code déjà utilisé par ce compte (save.codes) ne redonne rien.
 */
G.CodeUI = (() => {
  const $ = G.UI.$;
  const GIFTS = [['coins', 'coin'], ['t1', 'ticket'], ['t10', 'ticket10'], ['tL', 'ticketL']];

  function init() {
    const b = $('btn-code');
    if (!(G.FORK.features || {}).promoCodes) { b.classList.add('hidden'); return; }
    b.innerHTML = G.Icons.html('ticket', 18) + ' <span>Código</span>';
    b.onclick = open;
    $('code-close').onclick = close;
    $('code-form').onsubmit = e => { e.preventDefault(); redeem($('code-in').value); };
  }

  function open() {
    $('code-in').value = '';
    msg('', '');
    $('scr-code').classList.remove('hidden');
    setTimeout(() => $('code-in').focus(), 50);
  }
  function close() { $('scr-code').classList.add('hidden'); }

  function msg(html, cls) {
    const m = $('code-msg');
    m.innerHTML = html;
    m.className = 'note code-msg ' + cls;
    G.I18n.walk(m);
  }

  /** Lo que da un código, con sus iconos (para el mensaje). */
  function giftsHtml(def) {
    const h = GIFTS.filter(([k]) => def[k] > 0)
      .map(([k, ico]) => `${G.Icons.html(ico, 18)} <b>+${def[k].toLocaleString(G.I18n.locale)}</b>`);
    // FORK : tours gratuits du casino.
    if (def.spins > 0) h.push(`${G.Icons.html('ball4', 18)} <b>${G.I18n.f('+{x} tiradas gratis en la tragaperras ({x})', def.spins,
      G.ECONOMY.casino.freeBet.toLocaleString(G.I18n.locale))}</b>`);
    if (def.rspins > 0) h.push(`${G.Icons.html('coin', 18)} <b>${G.I18n.f('+{x} giros gratis en la ruleta ({x})', def.rspins,
      G.ECONOMY.casino.freeBet.toLocaleString(G.I18n.locale))}</b>`);
    if (def.bjspins > 0) h.push(`${G.Icons.html('coin', 18)} <b>${G.I18n.f('+{x} manos gratis en el blackjack ({x})', def.bjspins,
      G.ECONOMY.casino.freeBet.toLocaleString(G.I18n.locale))}</b>`);
    if (def.pkspins > 0) h.push(`${G.Icons.html('coin', 18)} <b>${G.I18n.f('+{x} manos gratis en el póker ({x})', def.pkspins,
      G.ECONOMY.casino.freeBet.toLocaleString(G.I18n.locale))}</b>`);
    return h.join(' &nbsp;');
  }

  function redeem(raw) {
    const s = G.DB.save;
    if (!s) return;
    const code = String(raw || '').trim().toLowerCase();
    if (!code) return;
    const def = Object.prototype.hasOwnProperty.call(G.PROMO_CODES, code) ? G.PROMO_CODES[code] : null;
    if (!def || def.enabled === false) { G.Audio.sfx('error'); msg('<span>Código no válido.</span>', 'bad'); return; }
    if (def.until && Date.now() > Date.parse(def.until + 'T23:59:59')) { G.Audio.sfx('error'); msg('<span>Este código ha caducado.</span>', 'bad'); return; }
    s.codes = s.codes || {};
    if (s.codes[code]) { G.Audio.sfx('error'); msg('<span>Ya has usado este código.</span>', 'bad'); return; }
    s.coins += def.coins || 0;
    s.tickets.t1 += def.t1 || 0;
    s.tickets.t10 += def.t10 || 0;
    s.tickets.tL = (s.tickets.tL || 0) + (def.tL || 0);
    s.casinoFree = (s.casinoFree || 0) + (def.spins || 0);   // FORK : tours gratuits du casino
    s.casinoFreeR = (s.casinoFreeR || 0) + (def.rspins || 0);
    s.casinoFreeB = (s.casinoFreeB || 0) + (def.bjspins || 0);
    s.casinoFreeP = (s.casinoFreeP || 0) + (def.pkspins || 0);
    s.codes[code] = Date.now();
    G.DB.commit(true);
    G.UI.refreshCoins();
    G.Audio.sfx('legend');
    msg(`<span>¡Código canjeado!</span><br>${giftsHtml(def)}`, 'good');
    $('code-in').value = '';
  }

  return { init, open, close, redeem };
})();
