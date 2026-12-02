/* ============ buddy-ui.js — Mejoras > Compañero ============
 * FORK PokéSurvivor ISEN. Valeurs : js/data/buddy.js ; en partie : js/entities/buddy.js.
 *
 * Panneau de l'onglet « Compañero » de l'écran Mejoras (js/ui/menu.js), pour le Pokémon
 * choisi là-haut (`main`), une fois sa mejora « Compañero » achetée. Deux sous-onglets :
 *   Elegir   lequel de tes Pokémon le suit (grille avec recherche), et l'activer ou non ;
 *            en shiny si tu as son shiny (bouton « Shiny », 02/12/2026 : save.pbuddy[main].shiny)
 *   Mejorar  les améliorations de ce compagnon (G.BUDDY.upgrades), en Pokémonedas
 * Tout est dans save.pbuddy[main] (core/db.js).
 */
G.BuddyUI = (() => {
  let sub = 'pick', query = '';
  const B = () => G.BUDDY;
  const coin = n => `<span class="coin"></span> ${n.toLocaleString(G.I18n.locale)}`;
  /** Prix du niveau suivant d'une amélioration (comme js/data/upgrades.js). */
  const cost = (u, lvl) => Math.round(u.base * Math.pow(u.grow, lvl) / 10) * 10;

  /** Réglages du compagnon de `main` (créés au premier passage : lui-même, activé). */
  function cfg(main) {
    const s = G.DB.save;
    s.pbuddy = s.pbuddy || {};
    if (!s.pbuddy[main]) s.pbuddy[main] = { dex: main, on: true, upg: {} };
    return s.pbuddy[main];
  }

  /** → élément du panneau ; `rerender` redessine tout l'écran Mejoras. */
  function panel(main, rerender) {
    const s = G.DB.save, c = cfg(main), el = document.createElement('div');
    el.className = 'panel buddy-panel';
    const cur = c.dex && s.owned[c.dex] && G.DEX_BY[c.dex] ? c.dex : main;
    // Shiny : seulement si tu as le shiny de ce compagnon (le choix reste gardé sinon).
    const canShiny = G.DB.ownsShiny(cur) && G.Sprites.hasShiny(cur), shinyOn = canShiny && !!c.shiny;
    el.innerHTML = `<div class="row between" style="gap:8px;flex-wrap:wrap">
        <p class="sub" style="margin:0">${c.on ? G.I18n.f('{x} te sigue en cada partida.', (shinyOn ? G.I18n.f('{x} shiny', G.DEX_BY[cur].name) : G.DEX_BY[cur].name)) : G.T('Desactivado: ninguno te sigue.')}</p>
        <div class="row" style="gap:6px">
          ${canShiny ? `<button class="btn small ${shinyOn ? 'gold' : ''}" data-shiny title="${G.T('Su versión shiny')}">${G.Icons.html('shiny', 14)} ${shinyOn ? G.T('Shiny: sí') : G.T('Shiny: no')}</button>` : ''}
          <button class="btn small ${c.on ? '' : 'gold'}" data-toggle>${c.on ? G.T('Desactivar') : G.T('Activar')}</button></div></div>
      <div class="gen-tabs" style="margin-top:8px">
        <button class="gen-tab ${sub === 'pick' ? 'on' : ''}" data-sub="pick"><b>${G.T('Elegir')}</b></button>
        <button class="gen-tab ${sub === 'upg' ? 'on' : ''}" data-sub="upg"><b>${G.T('Mejorar')}</b></button></div>
      <div data-body></div>`;
    el.querySelector('[data-toggle]').onclick = () => { c.on = !c.on; G.DB.commit(); G.Audio.sfx('select'); rerender(); };
    const sb = el.querySelector('[data-shiny]');
    if (sb) sb.onclick = () => { c.shiny = !shinyOn; G.DB.commit(); G.Audio.sfx(c.shiny ? 'shinyGet' : 'select'); rerender(); };
    el.querySelectorAll('[data-sub]').forEach(b => { b.onclick = () => { sub = b.dataset.sub; G.Audio.sfx('select'); rerender(); }; });
    const body = el.querySelector('[data-body]');
    if (sub === 'pick') pick(body, main, c, rerender); else upgrades(body, main, c, rerender);
    return el;
  }

  /** Elegir : tes Pokémon (recherche par nom), le choisi en doré. */
  function pick(body, main, c, rerender) {
    const s = G.DB.save;
    body.innerHTML = `<input class="field" data-q placeholder="${G.T('Buscar un Pokémon')}" spellcheck="false" style="margin:10px 0">
      <div class="grid" data-grid></div><p class="note" data-more></p>`;
    const q = body.querySelector('[data-q]');
    q.value = query;
    q.oninput = () => { query = q.value; fill(); };
    const fill = () => {
      const v = query.trim().toLowerCase();
      const list = Object.keys(s.owned).map(Number).filter(d => G.DEX_BY[d] && G.SPRITE_META[d])
        .filter(d => !v || G.DEX_BY[d].name.toLowerCase().includes(v) || G.T(G.DEX_BY[d].name).toLowerCase().includes(v) || String(d) === v)
        .sort((x, y) => (y === c.dex) - (x === c.dex) || x - y);
      const grid = body.querySelector('[data-grid]');
      grid.innerHTML = '';
      for (const d of list.slice(0, 60)) {
        const cell = document.createElement('div');
        cell.className = 'cell' + (d === c.dex ? ' on' : '');
        // (Le choisi, en shiny s'il l'est ; ✦ sur ceux dont tu as le shiny.)
        const sh = d === c.dex && !!c.shiny && G.DB.ownsShiny(d) && G.Sprites.hasShiny(d);
        cell.appendChild(G.UI.spriteCanvas(d, 92, 80, { scale: 1, shiny: sh }));
        cell.insertAdjacentHTML('beforeend', `<span class="no">#${d}${G.DB.ownsShiny(d) ? ' ' + G.Icons.html('shiny', 10) : ''}</span><b>${G.DEX_BY[d].name}</b>`);
        cell.onclick = () => {
          c.dex = d; c.on = true; G.DB.commit(); G.Audio.sfx('select');
          G.UI.toast(G.I18n.f('{x} te seguirá en cada partida', G.DEX_BY[d].name), 2200);
          rerender();
        };
        grid.appendChild(cell);
      }
      body.querySelector('[data-more]').textContent = list.length > 60 ? G.I18n.f('{x} más: busca por nombre.', list.length - 60) : '';
    };
    fill();
  }

  /** Mejorar : les améliorations du compagnon de `main`. */
  function upgrades(body, main, c, rerender) {
    const s = G.DB.save;
    body.innerHTML = `<div class="upg" style="margin-top:10px"></div>`;
    const box = body.firstChild;
    for (const u of B().upgrades) {
      const lvl = G.Buddy.lv(u.id, main), maxed = lvl >= u.max, price = maxed ? 0 : cost(u, lvl);
      const el = document.createElement('div');
      el.className = 'panel upg-item';
      el.innerHTML = `<div class="ic">${G.Icons.html(u.icon, 32)}</div>
        <div><b>${u.name}</b> <span style="color:var(--muted);font-size:13px">${u.unit}</span>
          <div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div></div>
        <div class="upg-btns">${maxed ? `<b class="gold">${G.T('Máximo')}</b>`
          : `<button class="btn small gold" data-sfx="none" ${s.coins < price ? 'disabled' : ''}>${coin(price)}</button>`}</div>`;
      const btn = el.querySelector('button');
      if (btn) btn.onclick = () => {
        const now = G.Buddy.lv(u.id, main), p = cost(u, now);
        if (now >= u.max || s.coins < p) { G.Audio.sfx('error'); return; }
        s.coins -= p;
        c.upg = c.upg || {};
        c.upg[u.id] = now + 1;
        G.DB.commit();
        G.Audio.sfx('buy'); G.UI.refreshCoins();
        rerender();
      };
      box.appendChild(el);
    }
  }

  return { panel };
})();
