/* ============ duel-ui.js — choix des attaques de duel et écran de fin ============
 * FORK PokéSurvivor ISEN. Dans la salle, quand l'hôte choisit « Duel », chacun choisit
 * jusqu'à G.DUEL.maxMoves attaques parmi celles que son Pokémon peut apprendre, dans la
 * même fenêtre (renderInto). Chaque clic est gardé tout de suite (par Pokémon, dans ce
 * navigateur). Logique du duel : js/systems/duel.js.
 */
G.DuelUI = (() => {
  const $ = G.UI.$;

  function init() {
    $('duel-back').onclick = () => G.Game.duelExit();
  }

  /** Dessine le choix des attaques dans `box` (la salle) ; `R` = règles de l'hôte (systems/duel.js). */
  function renderInto(box, R = G.Duel.rulesDefault()) {
    const s = G.DB.save;
    if (!s || !s.partner) { box.innerHTML = ''; return; }
    const dex = s.partner, max = R.moves, lvl = R.lvl;
    const sel = G.Duel.loadout(dex, max);
    box.innerHTML = `<h3 class="dm-title">${G.T('Mis ataques de duelo')}
      <small>${sel.length}/${max} · ${G.I18n.f('Nivel {x}', lvl)}</small></h3>
      <div class="dm-list"></div>`;
    const list = box.querySelector('.dm-list');
    for (const id of G.Duel.poolOf(dex)) {
      const m = G.Moves.BY_ID[id], on = sel.includes(id);
      const b = document.createElement('button');
      b.className = 'dm-move' + (on ? ' on' : '');
      b.style.setProperty('--tc', G.U.TYPE_COLOR[m.type] || '#888');
      b.innerHTML = `${G.Icons.html('move:' + id, 28)}<span>${G.T(m.name, 'move')}</span>`;
      // Il faut garder au moins une attaque.
      b.disabled = (!on && sel.length >= max) || (on && sel.length <= 1);
      b.onclick = () => {
        G.Duel.setLoadout(dex, on ? sel.filter(x => x !== id) : [...sel, id]);
        G.Audio.sfx('select');
        renderInto(box, R);
      };
      list.appendChild(b);
    }
  }

  return { init, renderInto };
})();
