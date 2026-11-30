/* ============ difficulty.js — difficulté de la partie ============
 * FORK PokéSurvivor ISEN. Valeurs : js/data/difficulty.js.
 *
 * Sauvegarde : save.diff (la difficulté choisie) et save.diffs { id: date } (débloquées ;
 * « normal » l'est toujours). En coop, c'est celle de l'hôte (cfg.diff) pour tout le groupe.
 * Effets : enemy.js (EnemyMgr.add : vie, dégâts, XP), game.js (pièces, tickets, déblocage).
 */
G.Diff = (() => {
  const C = G.DIFFICULTY, L = C.levels;
  const BY = {};
  for (const d of L) BY[d.id] = d;
  let cur = L[0], unlockedNow = false;

  /** Nom dans la langue du joueur (data/difficulty.js : names). */
  const nameOf = d => d.names[G.I18n.lang] || d.names.en;
  const isUnlocked = (s, id) => id === L[0].id || !!(s && s.diffs && s.diffs[id]);
  /** Difficulté choisie dans le menu (si elle est bien débloquée). */
  function selected() {
    const s = G.DB.save, id = s && s.diff;
    return BY[id] && isUnlocked(s, id) ? id : L[0].id;
  }
  function select(id) {
    const s = G.DB.save;
    if (!s || !BY[id] || !isUnlocked(s, id)) return false;
    s.diff = id; G.DB.commit();
    return true;
  }

  /** Début de partie : `id` (coop : celle de l'hôte) ou celle du menu. */
  function begin(id) { cur = BY[id] || BY[selected()]; unlockedNow = false; }

  /** Chaque fotograma : à unlockTime, la difficulté suivante se débloque. */
  function tick(time) {
    if (unlockedNow || time < C.unlockTime) return;
    unlockedNow = true;
    const next = L[L.indexOf(cur) + 1], s = G.DB.save;
    if (!next || !s || isUnlocked(s, next.id)) return;
    s.diffs = s.diffs || {};
    s.diffs[next.id] = Date.now();
    G.DB.commit(true);
    G.Spawner.say(G.I18n.f('¡Dificultad {x} desbloqueada!', nameOf(next)), 3.4, true);
    G.Audio.sfx('legend');
  }

  // ---------------- menu ----------------

  function renderMenu(box) {
    const s = G.DB.save, sel = selected();
    box.innerHTML = '';
    L.forEach((d, i) => {
      const open = isUnlocked(s, d.id);
      const b = document.createElement('button');
      b.className = 'diff-chip' + (d.id === sel ? ' on' : '') + (open ? '' : ' locked');
      b.style.setProperty('--dc', d.color);
      b.setAttribute('translate', 'no');
      b.innerHTML = `<b>${nameOf(d)}</b>${d.mul > 1 ? `<small>×${d.mul}</small>` : ''}`;
      b.title = open ? (d.mul > 1 ? G.I18n.f('Enemigos ×{x} (vida y daño) · recompensas ×{x}', d.mul, d.reward) : '')
                     : G.I18n.f('Sobrevive 15 min en {x} para desbloquearla', nameOf(L[i - 1]));
      b.dataset.sfx = open ? 'select' : 'error';
      b.onclick = () => { if (select(d.id)) renderMenu(box); else G.UI.toast(b.title, 2600); };
      box.appendChild(b);
    });
  }

  // ---------------- HUD ----------------

  function drawHud(ctx, w) {
    if (cur === L[0] || G.Duel.active) return;
    ctx.save();
    ctx.font = '700 13px Pixelify, monospace'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)';
    const t = nameOf(cur).toUpperCase() + ' ×' + cur.mul;
    ctx.strokeText(t, w / 2, 76); ctx.fillStyle = cur.color; ctx.fillText(t, w / 2, 76);
    ctx.restore();
  }

  return { begin, tick, select, selected, renderMenu, drawHud, isUnlocked, nameOf,
           get current() { return cur; }, get mul() { return cur.mul; }, get reward() { return cur.reward; },
           /** × vie et × dégâts réels des ennemis : la base commune (data : base) × le niveau. */
           get hpMul() { return ((C.base && C.base.hp) || 1) * (cur.hp != null ? cur.hp : cur.mul); },
           get dmgMul() { return ((C.base && C.base.dmg) || 1) * cur.mul; },
           /** × XP des ennemis : la base (data : base.xp) × le `xp` du niveau (sinon son `reward`). */
           get xpMul() { return ((C.base && C.base.xp) || 1) * (cur.xp != null ? cur.xp : cur.reward); },
           /** × vie et × dégâts d'un ennemi précis : légendaires des failles (riftBoss) et boss (boss) ont leur base. */
           mulsFor(e) {
             const rb = e && !e.judge && (e.legend ? C.riftBoss : e.boss ? C.boss : null);
             if (!rb) return { hp: this.hpMul, dmg: this.dmgMul };
             // (diff : la vie suit le mul du niveau moins vite, mul ^ diff ; les dégâts, le mul entier)
             const hk = Math.pow(cur.mul, rb.diff != null ? rb.diff : 1);
             return { hp: (rb.hp != null ? rb.hp : 1) * hk, dmg: (rb.dmg != null ? rb.dmg : 1) * cur.mul };
           } };
})();
