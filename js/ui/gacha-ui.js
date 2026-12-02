/* ============ gacha-ui.js — banners por generación y animación de tirada ============
 * La lógica (probabilidades, pity, shiny, repetidos) está en systems/gacha.js.
 *
 * FORK (02/12/2026) : « Tirada automática » enchaîne les plus grosses tirades possibles avec
 * tes tickets (Légendaire, puis ×100, puis ×10 : AUTO_ORDER), sans la machine à sous ; chaque
 * résultat reste AUTO_WAIT ms, puis la suivante. « Detener » (ou Échap) arrête après celle en cours.
 */
G.GachaUI = (() => {
  const $ = G.UI.$;
  let busy = false, skip = false;
  let gen = 1;
  // FORK : tirage automatique.
  const AUTO_WAIT = 3000;
  const AUTO_ORDER = () => [[G.ECONOMY.gacha.legendPulls, 'tL'], [100, 't10'], [100, 't1'], [10, 't10'], [10, 't1']];
  let auto = false, autoStop = false;

  function init() {
    $('pull-10').onclick = () => pull(10, 't1');
    $('pull-10b').onclick = () => pull(10, 't10');
    $('pull-100').onclick = () => pull(100, 't1');
    $('pull-100b').onclick = () => pull(100, 't10');
    $('pull-L').onclick = () => pull(G.ECONOMY.gacha.legendPulls, 'tL');   // FORK : Ticket Légendaire
    $('pull-close').onclick = close;
    $('pull-auto').onclick = autoPull;
    $('pull-auto-stop').onclick = stopAuto;
    // Saltar: se acaba la tragaperras y salen todas las cartas de golpe (también con Esc).
    $('pull-skip').onclick = skipNow;
    addEventListener('keydown', e => {
      if (e.key !== 'Escape' || $('pull-fx').classList.contains('hidden')) return;
      if (auto) stopAuto(); else if (busy) skipNow();
    });

    const tabs = $('gacha-gens');
    G.Gacha.BANNERS.forEach(b => {
      const t = document.createElement('button');
      t.className = 'gen-tab';
      t.dataset.gen = b.gen;
      t.innerHTML = `<b>${b.name}</b><small>Gen ${b.gen}</small>`;
      t.onclick = () => { gen = b.gen; refresh(); };
      tabs.appendChild(t);
    });
  }

  function open() {
    G.UI.show('scr-gacha', true);
    refresh();
  }

  function refresh() {
    const s = G.DB.save;
    const banner = G.Gacha.BANNERS[gen - 1];
    document.querySelectorAll('#gacha-gens .gen-tab').forEach(t => t.classList.toggle('on', +t.dataset.gen === gen));

    const all = G.DEX.filter(p => p.gen === gen);
    const owned = all.filter(p => s.owned[p.dex]).length;
    const shinies = all.filter(p => s.shiny && s.shiny[p.dex]).length;
    const [c1, c2, c3] = banner.color;
    $('banner').style.background =
      `radial-gradient(circle at 80% 30%, rgba(255,210,63,.3), transparent 45%),
       radial-gradient(circle at 15% 80%, rgba(196,123,255,.3), transparent 50%),
       linear-gradient(135deg, ${c1}, ${c2} 55%, ${c3})`;
    $('banner-title').textContent = banner.name + ' Misterioso';
    $('banner-desc').textContent = `Los ${all.length} Pokémon de la generación ${gen}. ¡Los legendarios esperan!`;
    $('gacha-owned').innerHTML = `Tienes ${owned} de ${all.length}` +
      (shinies ? ` · ${G.Icons.html('shiny', 12)} ${shinies} shiny` : '') +
      (G.Gacha.hasIris(s, gen) ? ` · ${G.Icons.html('iris', 12)} ${G.T('Amuleto Iris')}` : '');

    const feat = $('gacha-feat');
    feat.innerHTML = '';
    for (const dex of G.Gacha.featured(gen)) {
      feat.appendChild(G.UI.spriteCanvas(dex, 170, 190, { lively: true, scale: 2, dir: 1 }));
    }

    const pity = (s.pity && s.pity[gen]) || 0;
    $('gacha-pity').textContent = `Tiradas sin legendaria en ${banner.name}: ${pity} / ${G.Gacha.PITY_5}`;

    $('gacha-rates').innerHTML = '<h3>Probabilidades</h3>' + G.Gacha.RATES.slice().reverse().map(([r, w]) => `
      <div><span style="color:${G.Gacha.RARITY_COLOR[r]}">${G.UI.stars(r, 10)} ${G.Gacha.RARITY_NAME[r]}</span>
      <span>${w}% · ${G.Gacha.pool(r, gen).length}</span></div>`).join('') +
      `<div><span>${G.Icons.html('shiny', 12)} Shiny</span><span>${G.Gacha.irisCount(s) ? G.Icons.html('iris', 12) + ' ' : ''}${pct(G.Gacha.shinyRate(s))}%</span></div>
       <p class="note">· La tirada ×10 garantiza al menos una Épica.<br>
       · A las ${G.Gacha.PITY_5} tiradas sin Legendaria en un banner, la siguiente lo es.<br>
       · Los repetidos dan Pokémonedas. Los shiny no se repiten.<br>
       · Los tickets se consiguen jugando: algunos Pokémon los sueltan al caer, y
         los jefes y los legendarios de las grietas, a veces, tickets ×10.</p>
       <p class="note">${G.Icons.html('ticketL', 14)} <span>${G.I18n.f('Ticket Legendario: {x} tiradas de golpe con un solo ticket. Lo sueltan a veces los jefes, los legendarios de las grietas y los cofres con candado.', G.ECONOMY.gacha.legendPulls)}</span></p>`;

    const t = s.tickets;
    $('cost-10').innerHTML = `${G.Icons.html('ticket', 18)} 10`;
    $('cost-10b').innerHTML = `${G.Icons.html('ticket10', 18)} 1`;
    $('cost-100').innerHTML = `${G.Icons.html('ticket', 18)} 100`;
    $('cost-100b').innerHTML = `${G.Icons.html('ticket10', 18)} 10`;
    $('gacha-tickets').innerHTML = `Tienes ${G.Icons.html('ticket', 18)} <b>${t.t1}</b> tickets y ${G.Icons.html('ticket10', 18)} <b>${t.t10}</b> tickets ×10` +
      `<span> · ${G.Icons.html('ticketL', 18)} <b>${t.tL || 0}</b> <span>${G.T('Tickets Legendarios')}</span></span>`;
    $('cost-L').innerHTML = `${G.Icons.html('ticketL', 18)} 1`;
    $('pull-L').disabled = !G.Gacha.costOf(s, G.ECONOMY.gacha.legendPulls, 'tL');
    $('pull-L-n').textContent = '×' + G.ECONOMY.gacha.legendPulls;
    $('pull-10').disabled = !G.Gacha.costOf(s, 10, 't1');
    $('pull-10b').disabled = !G.Gacha.costOf(s, 10, 't10');
    $('pull-100').disabled = !G.Gacha.costOf(s, 100, 't1');
    $('pull-100b').disabled = !G.Gacha.costOf(s, 100, 't10');
    $('pull-auto').disabled = !nextAuto(s);
    renderBuy(s);
    G.UI.refreshCoins();
  }

  /** FORK : acheter des tickets avec des Pokémonedas, ici aussi (prix : data/shop.js, TICKETS). */
  function renderBuy(s) {
    const box = $('gacha-buy');
    if (!box || !G.Shop.TICKETS) return;
    box.innerHTML = `<span class="sub">${G.T('Comprar con Pokémonedas:')}</span>` + G.Shop.TICKET_ORDER.map(id => {
      const T = G.Shop.TICKETS[id];
      return `<button class="btn small" data-tk="${id}" data-sfx="none" ${s.coins < T.price ? 'disabled' : ''}>${G.Icons.html(T.icon, 16)} +1 · <span class="coin"></span> ${T.price.toLocaleString(G.I18n.locale)}</button>`;
    }).join('');
    box.querySelectorAll('[data-tk]').forEach(b => {
      b.onclick = () => {
        const r = G.Shop.buy('tk:' + b.dataset.tk);
        if (!r.ok) { if (r.error) G.UI.toast(r.error); G.Audio.sfx('error'); return; }
        G.Audio.sfx('buy');
        refresh();
      };
    });
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  /** FORK : 0,19 -> « 19 » (pourcentage, une décimale au plus). */
  const pct = v => (Math.round(v * 1000) / 10).toLocaleString(G.I18n.locale);


  /** FORK : la plus grosse tirade que tes tickets paient maintenant : [n, ticket] ou null. */
  function nextAuto(s) {
    for (const [n, use] of AUTO_ORDER()) if (G.Gacha.costOf(s, n, use)) return [n, use];
    return null;
  }
  const ticketsLine = s => `${G.Icons.html('ticket', 16)} ${s.tickets.t1} · ${G.Icons.html('ticket10', 16)} ${s.tickets.t10} · ${G.Icons.html('ticketL', 16)} ${s.tickets.tL || 0}`;

  /** FORK : tirage automatique, jusqu'à plus de tickets (ou « Detener »). */
  async function autoPull() {
    if (busy || auto || !nextAuto(G.DB.save)) { if (!busy && !auto) { G.Audio.sfx('error'); G.UI.toast('No tienes tickets suficientes: consíguelos jugando'); } return; }
    auto = true; autoStop = false;
    const info = $('pull-auto-info');
    info.classList.remove('hidden');
    $('pull-auto-stop').classList.remove('hidden');
    let k = 0;
    try {
      for (let nx = nextAuto(G.DB.save); nx && !autoStop; nx = nextAuto(G.DB.save)) {
        k++;
        info.innerHTML = `${G.I18n.f('Tirada automática n.º {x}', k)} · ${ticketsLine(G.DB.save)}`;
        $('pull-fx').scrollTop = 0;
        await pull(nx[0], nx[1], true);
        if (autoStop || !nextAuto(G.DB.save)) break;
        // Les résultats restent AUTO_WAIT ms, avec un compte à rebours.
        for (let left = AUTO_WAIT; left > 0 && !autoStop; left -= 100) {
          info.innerHTML = `${G.I18n.f('Tirada automática n.º {x}', k)} · ${ticketsLine(G.DB.save)} · ${G.I18n.f('Siguiente en {x} s', Math.ceil(left / 1000))}`;
          await wait(100);
        }
      }
    } finally {
      auto = false;
      info.innerHTML = `${G.I18n.f('Tirada automática: {x} tiradas', k)} · ${ticketsLine(G.DB.save)}`;
      $('pull-auto-stop').classList.add('hidden');
      $('pull-close').classList.remove('hidden');
    }
  }
  function stopAuto() {
    autoStop = true;
    $('pull-auto-stop').classList.add('hidden');
  }

  async function pull(n, use = 't1', isAuto = false) {
    if (busy) return;
    const res = G.Gacha.pull(G.DB.save, n, gen, use);
    if (!res) { G.Audio.sfx('error'); G.UI.toast('No tienes tickets suficientes: consíguelos jugando'); return; }
    G.Progress.checkAch();
    G.DB.commit(true);
    busy = true; skip = isAuto;                  // (FORK : en automatique, sans animation)

    const best = Math.max(...res.map(r => r.rarity));
    const fx = $('pull-fx'), slot = $('slot'), out = $('pull-results');
    out.innerHTML = '';
    out.classList.toggle('many', n === 100);
    $('pull-close').classList.add('hidden');
    $('pull-skip').classList.toggle('hidden', isAuto);
    if (!isAuto) $('pull-auto-info').classList.add('hidden');
    slot.style.display = isAuto ? 'none' : '';
    fx.classList.remove('hidden');

    // La tragaperras (ui/slots.js) y luego las cartas.
    // La ×100 gira 10 veces: una por cada ×10, enseñando lo mejor de cada una.
    const rank = r => (r.shiny ? 100 : 0) + r.rarity * 10 + (r.isNew ? 1 : 0);
    const spins = n === 100 ? Array.from({ length: 10 }, (_, k) => res.slice(k * 10, k * 10 + 10).reduce((a, b) => (rank(b) > rank(a) ? b : a))) : res;
    if (!isAuto) await G.Slots.play(slot, spins, n);
    G.Audio.sfx('burst', { rarity: best });
    slot.style.display = 'none';

    // En la ×100, un resumen arriba y las cartas de mejor a peor.
    let cards = res;
    if (n === 100) {
      cards = res.slice().sort((a, b) => rank(b) - rank(a));
      const news = res.filter(r => r.isNew).length, sh = res.filter(r => r.shiny).length, coins = res.reduce((a, r) => a + r.refund, 0);
      out.insertAdjacentHTML('beforeend', `<div class="pull-sum">${G.I18n.f('Nuevos: {x}', news)} · ${G.Icons.html('shiny', 14)} ${G.I18n.f('Shiny: {x}', sh)}
        · <span class="coin"></span> +${coins.toLocaleString(G.I18n.locale)}</div>`);
    }

    for (const r of cards) {
      const mon = G.DEX_BY[r.dex];
      const c = document.createElement('div');
      c.className = 'pcard r' + r.rarity + (r.shiny ? ' shiny' : '');
      c.style.setProperty('--rc', r.shiny ? '#9ae6ff' : G.Gacha.RARITY_COLOR[r.rarity]);
      c.innerHTML = `<div class="stars">${G.UI.stars(r.rarity, 24)}</div>`;
      c.appendChild(G.UI.spriteCanvas(r.dex, 132, 120, { lively: r.rarity >= 4 || r.shiny, scale: 2, shiny: r.shiny }));
      const tag = r.isNew
        ? `<span class="new">${r.shiny ? '¡SHINY NUEVO!' : '¡NUEVO!'}</span>`
        : `Repetido · <span class="coin"></span> +${r.refund}`;
      // Nuevo: con qué naturaleza y habilidad te ha tocado (la oculta, en dorado).
      const ab = r.isNew ? G.Mons.abilityOf(r.dex) : null;
      const who = ab ? `<div class="pmon" translate="no">${G.Mons.name(G.Mons.natureOf(r.dex).n)} · <span class="${ab.slot === 2 ? 'gold' : ''}">${G.Mons.abilityName(ab.id)}</span></div>` : '';
      c.insertAdjacentHTML('beforeend', `<b>${r.shiny ? G.Icons.html('shiny', 12) + ' ' : ''}${mon.name}</b>${who}<div class="tag">${tag}</div>`);
      out.appendChild(c);
      // (FORK : en automatique, les cartes apparaissent vite, une à une pour une ×10.)
      if (isAuto) { if (r.rarity >= 4 || r.shiny) G.Audio.sfx('reveal', { rarity: r.rarity }); if (n < 100) await wait(60); continue; }
      if (skip) continue;
      if (n < 100 || r.rarity >= 4 || r.shiny) G.Audio.sfx('reveal', { rarity: r.rarity });
      await wait(n === 100 ? 30 : n === 10 ? 150 : 0);
    }
    $('pull-skip').classList.add('hidden');
    // La última que faltaba de la generación: su Amuleto Iris.
    if (res.iris) {
      const name = G.T(G.Gacha.BANNERS[res.iris - 1].name);
      out.insertAdjacentHTML('beforeend', `<div class="iris-get">${G.Icons.html('iris', 36)}
        <div><b>${G.I18n.f('¡Amuleto Iris de {x}!', name)}</b>
        <div class="sub">${G.I18n.f('Has completado la Pokédex de {x}: +{x} % de shiny en todos los banners (ahora, {x} %). Lo tienes en la Mochila.', name, pct(G.Gacha.SHINY_CHARM), pct(G.Gacha.shinyRate(G.DB.save)))}</div></div></div>`);
      G.Audio.sfx('shinyGet');
    }
    if (!isAuto) $('pull-close').classList.remove('hidden');
    busy = false;
  }

  function skipNow() {
    if (skip) return;
    skip = true;
    G.Slots.skip();
    $('pull-skip').classList.add('hidden');
  }

  function close() {
    if (auto) return;
    $('pull-fx').classList.add('hidden');
    $('pull-auto-info').classList.add('hidden');
    refresh();
  }

  return { init, open, get open_() { return !$('pull-fx').classList.contains('hidden'); } };
})();
