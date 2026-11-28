/* ============ duel-ui.js — choix des attaques de duel et écran de fin ============
 * FORK PokéSurvivor ISEN. « Mes attaques de duel » (dans la salle) : jusqu'à
 * G.DUEL.maxMoves attaques parmi celles que ton Pokémon peut apprendre ; gardées
 * par Pokémon dans ce navigateur. Logique du duel : js/systems/duel.js.
 */
G.DuelUI = (() => {
  const $ = G.UI.$;
  let sel = [], dex = 0;

  function init() {
    $('dm-close').onclick = close;
    $('dm-save').onclick = () => { G.Duel.setLoadout(dex, sel); G.Audio.sfx('confirm'); close(); G.UI.toast(T('Ataques guardados')); };
    $('duel-back').onclick = () => G.Game.duelExit();
  }
  const T = s => G.T(s);

  function openMoves() {
    const s = G.DB.save;
    if (!s || !s.partner) return;
    dex = s.partner;
    sel = G.Duel.loadout(dex);
    render();
    $('scr-duel-moves').classList.remove('hidden');
  }
  function close() { $('scr-duel-moves').classList.add('hidden'); }

  function render() {
    const max = G.DUEL.maxMoves, box = $('dm-list');
    $('dm-count').textContent = G.I18n.f('{x} de {x}', sel.length, max) + ' · ' + G.I18n.f('Nivel {x}', G.DUEL.moveLevel);
    box.innerHTML = '';
    for (const id of G.Duel.poolOf(dex)) {
      const m = G.Moves.BY_ID[id], on = sel.includes(id);
      const b = document.createElement('button');
      b.className = 'dm-move' + (on ? ' on' : '');
      b.style.setProperty('--tc', G.U.TYPE_COLOR[m.type] || '#888');
      b.innerHTML = `${G.Icons.html('move:' + id, 28)}<span>${G.T(m.name, 'move')}</span>`;
      b.disabled = !on && sel.length >= max;
      b.onclick = () => { sel = on ? sel.filter(x => x !== id) : [...sel, id]; G.Audio.sfx('select'); render(); };
      box.appendChild(b);
    }
    $('dm-save').disabled = !sel.length;
  }

  return { init, openMoves, close };
})();
