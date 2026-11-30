/* ============ buddy-ui.js — écran du petit compagnon ============
 * FORK PokéSurvivor ISEN. Valeurs : js/data/buddy.js ; en partie : js/entities/buddy.js.
 *
 * Pas encore débloqué : on l'achète (G.BUDDY.price). Ensuite deux onglets :
 *   Elegir   lequel de tes Pokémon te suit (grille avec recherche), et l'activer ou non
 *   Mejorar  ses améliorations (G.BUDDY.upgrades), payées en Pokémonedas
 * Tout est dans save.buddy (core/db.js).
 */
G.BuddyUI = (() => {
  const $ = G.UI.$;
  let tab = 'pick', query = '';
  const B = () => G.BUDDY;
  const bud = () => G.DB.save.buddy;
  const coin = n => `<span class="coin"></span> ${n.toLocaleString(G.I18n.locale)}`;
  /** Prix du niveau suivant d'une amélioration (comme js/data/upgrades.js). */
  const cost = (u, lvl) => Math.round(u.base * Math.pow(u.grow, lvl) / 10) * 10;

  function init() {
    // Interrupteur : sans le compagnon, pas d'entrée dans le menu.
    const btn = document.querySelector('#scr-menu [data-go="buddy"]');
    if (btn && !G.FORK.features.buddy) btn.classList.add('hidden');
  }

  function open() {
    G.UI.show('scr-buddy', true);
    render();
  }

  function render() {
    const s = G.DB.save, b = bud();
    // Le Pokémon en grand : le compagnon choisi, sinon ton Pokémon actuel.
    const shown = b.dex && s.owned[b.dex] && G.DEX_BY[b.dex] ? b.dex : s.partner;
    G.UI.sprite($('buddy-stage'), shown, { lively: true, scale: 2, hero: true });
    $('buddy-stage').style.setProperty('--stage-c', G.U.TYPE_COLOR[G.DEX_BY[shown].types[0]]);
    const acts = $('buddy-actions'), tabs = $('buddy-tabs'), body = $('buddy-body');

    if (!b.unlocked) {
      $('buddy-sub').textContent = G.T('Un Pokémon de tu colección, en pequeño, te sigue en cada partida y dispara solo al enemigo más cercano. No recibe golpes.');
      acts.innerHTML = `<button class="btn gold" id="buddy-buy" ${s.coins < B().price ? 'disabled' : ''}>${G.T('Desbloquear')} · ${coin(B().price)}</button>`;
      tabs.innerHTML = ''; body.innerHTML = '';
      $('buddy-buy').onclick = () => {
        if (s.coins < B().price) { G.Audio.sfx('error'); G.UI.toast('No tienes Pokémonedas suficientes.'); return; }
        s.coins -= B().price;
        b.unlocked = true; b.on = true;
        if (!b.dex) b.dex = s.partner;
        G.DB.commit(true);
        G.Audio.sfx('buy'); G.UI.refreshCoins();
        G.UI.toast(G.T('¡Compañero desbloqueado! Elige cuál te sigue.'), 3000);
        render();
      };
      return;
    }

    const name = G.DEX_BY[shown].name;
    $('buddy-sub').textContent = b.on ? G.I18n.f('{x} te sigue en cada partida.', name) : G.T('Desactivado: ninguno te sigue.');
    acts.innerHTML = `<button class="btn small ${b.on ? '' : 'gold'}" id="buddy-toggle">${b.on ? G.T('Desactivar') : G.T('Activar')}</button>`;
    $('buddy-toggle').onclick = () => { b.on = !b.on; G.DB.commit(); G.Audio.sfx('select'); render(); };

    tabs.innerHTML = '';
    for (const [k, label] of [['pick', G.T('Elegir')], ['upg', G.T('Mejorar')]]) {
      const t = document.createElement('button');
      t.className = 'gen-tab' + (k === tab ? ' on' : '');
      t.innerHTML = `<b>${label}</b>`;
      t.onclick = () => { tab = k; G.Audio.sfx('select'); render(); };
      tabs.appendChild(t);
    }
    if (tab === 'pick') renderPick(body); else renderUpg(body);
  }

  /** Onglet Elegir : tes Pokémon (recherche par nom), le choisi en doré. */
  function renderPick(body) {
    const s = G.DB.save, b = bud();
    body.innerHTML = `<input id="buddy-q" class="field" placeholder="${G.T('Buscar un Pokémon')}" spellcheck="false" value="${query.replace(/"/g, '&quot;')}" style="margin:10px 0">
      <div class="grid" id="buddy-grid"></div><p class="note" id="buddy-more"></p>`;
    const q = $('buddy-q');
    q.oninput = () => { query = q.value; fill(); };
    const fill = () => {
      const v = query.trim().toLowerCase();
      const list = Object.keys(s.owned).map(Number).filter(d => G.DEX_BY[d] && G.SPRITE_META[d])
        .filter(d => !v || G.DEX_BY[d].name.toLowerCase().includes(v) || G.T(G.DEX_BY[d].name).toLowerCase().includes(v) || String(d) === v)
        .sort((x, y) => (y === b.dex) - (x === b.dex) || x - y);
      const grid = $('buddy-grid');
      grid.innerHTML = '';
      for (const d of list.slice(0, 60)) {
        const c = document.createElement('div');
        c.className = 'cell' + (d === b.dex ? ' on' : '');
        c.appendChild(G.UI.spriteCanvas(d, 92, 80, { scale: 1 }));
        c.insertAdjacentHTML('beforeend', `<span class="no">#${d}</span><b>${G.DEX_BY[d].name}</b>`);
        c.onclick = () => {
          b.dex = d; b.on = true; G.DB.commit(); G.Audio.sfx('select');
          G.UI.toast(G.I18n.f('{x} te seguirá en cada partida', G.DEX_BY[d].name), 2200);
          render();
        };
        grid.appendChild(c);
      }
      $('buddy-more').textContent = list.length > 60 ? G.I18n.f('{x} más: busca por nombre.', list.length - 60) : '';
    };
    fill();
  }

  /** Onglet Mejorar : ses améliorations (comme l'écran Mejoras). */
  function renderUpg(body) {
    const s = G.DB.save, b = bud();
    body.innerHTML = `<p class="sub" style="margin:10px 0">${G.T('Sus mejoras valen para cualquier Pokémon que elijas de compañero.')}</p><div class="upg" id="buddy-upg"></div>`;
    const box = $('buddy-upg');
    for (const u of B().upgrades) {
      const lvl = G.Buddy.lv(u.id), maxed = lvl >= u.max, price = maxed ? 0 : cost(u, lvl);
      const el = document.createElement('div');
      el.className = 'panel upg-item';
      el.innerHTML = `<div class="ic">${G.Icons.html(u.icon, 32)}</div>
        <div><b>${u.name}</b> <span style="color:var(--muted);font-size:13px">${u.unit}</span>
          <div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div></div>
        <div class="upg-btns">${maxed ? `<b class="gold">${G.T('Máximo')}</b>`
          : `<button class="btn small gold" ${s.coins < price ? 'disabled' : ''}>${coin(price)}</button>`}</div>`;
      const btn = el.querySelector('button');
      if (btn) btn.onclick = () => {
        const now = G.Buddy.lv(u.id), p = cost(u, now);
        if (now >= u.max || s.coins < p) { G.Audio.sfx('error'); return; }
        s.coins -= p;
        b.upg[u.id] = now + 1;
        G.DB.commit();
        G.Audio.sfx('buy'); G.UI.refreshCoins();
        render();
      };
      box.appendChild(el);
    }
  }

  return { init, open };
})();
