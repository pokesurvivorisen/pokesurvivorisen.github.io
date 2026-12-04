/* ============ plaza-ui.js — l'écran de la Place (FORK) ============
 * FORK PokéSurvivor ISEN. Le salon lui-même : js/systems/plaza.js ; valeurs : js/data/plaza.js.
 *
 * Par-dessus le jeu (#plaza-ui, dev.html) : en haut, le nombre de joueurs, « Cambiar de Pokémon »
 * et « Salir » ; en bas à gauche, le chat (Entrée pour écrire, Échap pour en sortir) ; la fiche
 * d'un joueur en cliquant sur son Pokémon ; le choix du Pokémon à montrer (ta collection).
 * Ce qu'écrivent les joueurs (noms, messages) est marqué translate="no" : jamais traduit.
 */
G.PlazaUI = (() => {
  const $ = G.UI.$;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let wired = false, unread = 0, downPos = null;

  function updateChatHead() {
    const min = $('pz-chat').classList.contains('min');
    $('pz-hide').textContent = min ? (unread ? `+ (${unread})` : '+') : '–';
  }

  function wire() {
    if (wired) return;
    wired = true;
    $('pz-leave').onclick = () => G.Plaza.leave();
    $('pz-mon').onclick = () => openPick();
    $('pz-pick-x').onclick = () => closePick();
    $('pz-q').oninput = () => renderPick();
    $('pz-shiny').onchange = () => renderPick();
    $('pz-hide').onclick = () => {
      const min = $('pz-chat').classList.toggle('min');
      if (!min) unread = 0;
      updateChatHead();
    };
    // Modérateur seulement (systems/plaza.js : admins/{uid} dans la Realtime Database).
    $('pz-clear').onclick = () => { if (confirm('¿Vaciar el chat para todos?')) G.Plaza.clearChat(); };
    $('pz-form').onsubmit = e => {
      e.preventDefault();
      if (G.Plaza.say($('pz-in').value)) $('pz-in').value = '';
    };
    // Clic (ou toucher) sur un Pokémon : sa fiche (on ignore un glisser du joystick).
    $('game').addEventListener('pointerdown', e => { downPos = [e.clientX, e.clientY]; });
    $('game').addEventListener('pointerup', e => {
      if (!G.Plaza.active || modal()) return;
      if (downPos && Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 12) { downPos = null; return; }
      downPos = null;
      const x = G.Camera.left() + e.clientX / G.Camera.scale, y = G.Camera.top() + e.clientY / G.Camera.scale;
      // FORK : un marchand ou un habitant du village : lui parler.
      const n = G.Village.pick(x, y, G.Plaza.me);
      if (n) { G.Village.interact(n); return; }
      const a = G.Plaza.pick(x, y);
      if (a) card(a); else $('pz-card').classList.add('hidden');
    });
  }

  function open() {
    wire();
    unread = 0;
    $('pz-msgs').innerHTML = '';
    $('pz-card').classList.add('hidden');
    $('pz-pick').classList.add('hidden');
    $('pz-chat').classList.toggle('min', G.Touch.active && innerHeight > innerWidth);
    updateChatHead();
    $('pz-clear').classList.add('hidden');
    $('plaza-ui').classList.remove('hidden');
    count(1);
    system(G.T('Bienvenido a la Plaza: pulsa Intro para escribir.'));
  }
  function close() {
    $('plaza-ui').classList.add('hidden');
    if (document.activeElement) document.activeElement.blur();
  }

  /** Une fenêtre (choix du Pokémon, FORK : comptoir du village) est ouverte : on ne bouge pas. */
  function modal() { return !$('pz-pick').classList.contains('hidden') || G.VillageUI.isOpen; }

  function count(n) { $('pz-count').textContent = G.I18n.f(n === 1 ? '{x} jugador' : '{x} jugadores', n); }

  // ---------------- chat ----------------

  const hhmm = t => { const d = new Date(t || Date.now()); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  function push(html) {
    const box = $('pz-msgs'), stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 30;
    box.insertAdjacentHTML('beforeend', html);
    while (box.children.length > 120) box.firstChild.remove();
    if (stick) box.scrollTop = box.scrollHeight;
  }
  /** Un message du chat. */
  function add(m) {
    push(`<div class="pz-msg${m.mine ? ' mine' : ''}" data-id="${esc(m.id || '')}"><span class="pz-time">${hhmm(m.t)}</span> <b translate="no">${esc(m.name)}</b> <span translate="no">${esc(m.text)}</span></div>`);
    if ($('pz-chat').classList.contains('min') && !m.mine) { unread++; updateChatHead(); }
  }
  /** Un message effacé (chat vidé, ou trop vieux) : il disparaît aussi de l'écran. */
  function drop(id) {
    if (!id) return;
    for (const el of $('pz-msgs').querySelectorAll('.pz-msg[data-id]')) if (el.dataset.id === id) el.remove();
  }
  /** Montre (ou cache) le bouton « Vaciar el chat ». */
  function admin(on) { $('pz-clear').classList.toggle('hidden', !on); }

  /** Une ligne du jeu (arrivées, départs) : déjà traduite. */
  function system(text) { push(`<div class="pz-msg sys">${esc(text)}</div>`); }

  /** Entrée : écrire ; Échap : sortir du chat, fermer la fenêtre ouverte. (game.js : handleKeys) */
  function keys() {
    const el = document.activeElement, typing = el && el.id === 'pz-in';
    if (G.Input.tap('escape')) {
      if (typing) el.blur();
      else if (G.VillageUI.escape()) { /* (FORK : le comptoir du village se ferme) */ }
      else if (modal()) closePick();
      else $('pz-card').classList.add('hidden');
      return;
    }
    // FORK : E ou Espace : parler au marchand ou à l'habitant du village à côté de toi.
    if (!typing && !modal() && (G.Input.tap('keye') || G.Input.tap('space'))) { G.Village.interact(); return; }
    if (!typing && !modal() && (G.Input.tap('enter') || G.Input.tap('numpadenter'))) {
      $('pz-chat').classList.remove('min');
      setTimeout(() => $('pz-in').focus(), 0);
    }
  }

  // ---------------- fiche d'un joueur ----------------

  function card(a) {
    const mon = G.DEX_BY[a.dex], box = $('pz-card');
    box.innerHTML = `<div class="pz-card-in"><div class="stage" id="pz-card-stage"></div>
      <div><div class="nm" translate="no">${esc(a.name)}</div>
      <div class="mon">${esc(mon ? mon.name : '?')}${a.shiny ? ' ' + G.Icons.html('shiny', 14) : ''}</div>
      <div class="sub">${G.I18n.f('Pokémon: {x}', a.o)} · ${G.I18n.f('Shinies: {x}', a.k)}</div>
      ${a.buddy && G.DEX_BY[a.buddy.dex] ? `<div class="sub">${G.I18n.f('Compañero: {x}', G.DEX_BY[a.buddy.dex].name)}</div>` : ''}
      ${a.uid ? `<button class="btn small" id="pz-prof" type="button" style="margin-top:6px">${G.Icons.html('user', 14)} ${G.T('Ver perfil')}</button>` : ''}</div></div>`;
    $('pz-card-stage').appendChild(G.UI.spriteCanvas(a.dex, 96, 84, { shiny: a.shiny, lively: true, scale: 2, hero: true }));
    // FORK : son profil (et de quoi l'ajouter en ami : ui/goals-ui.js, ProfileUI).
    if (a.uid) $('pz-prof').onclick = () => G.ProfileUI.show(a.uid);
    box.classList.remove('hidden');
  }

  // ---------------- choix du Pokémon ----------------

  function openPick() {
    $('pz-card').classList.add('hidden');
    $('pz-q').value = '';
    $('pz-shiny').checked = !!(G.Plaza.me && G.Plaza.me.shiny);
    $('pz-pick').classList.remove('hidden');
    renderPick();
  }
  function closePick() { $('pz-pick').classList.add('hidden'); }

  function renderPick() {
    const s = G.DB.save, q = $('pz-q').value.trim().toLowerCase(), wantShiny = $('pz-shiny').checked;
    const list = G.DEX.filter(p => s.owned[p.dex] && G.SPRITE_META[p.dex] && (!q || p.name.toLowerCase().includes(q) || String(p.dex) === q)
                                    && (!wantShiny || G.DB.ownsShiny(p.dex)));
    const grid = $('pz-grid');
    grid.innerHTML = list.length ? '' : `<p class="sub">${G.T('Ningún Pokémon.')}</p>`;
    // (Au plus 240 à la fois : la recherche sert à trouver les autres.)
    for (const p of list.slice(0, 240)) {
      const cell = document.createElement('button');
      cell.className = 'pz-cell' + (G.Plaza.me && G.Plaza.me.dex === p.dex ? ' on' : '');
      cell.type = 'button';
      cell.appendChild(G.UI.spriteCanvas(p.dex, 72, 62, { scale: 1, shiny: wantShiny }));
      cell.insertAdjacentHTML('beforeend', `<small>${esc(p.name)}</small>`);
      cell.onclick = () => { G.Plaza.show(p.dex, wantShiny); closePick(); };
      grid.appendChild(cell);
    }
  }

  return { open, close, add, drop, admin, system, count, keys, modal };
})();
