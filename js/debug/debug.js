/* ============ debug.js — menu de test (F3) ============
 * Chargé SEULEMENT par dev.html, entre <!-- debug:begin --> et <!-- debug:end -->.
 * tools/build.js retire ce bloc : il n'existe pas dans index.html (la version publiée).
 * En ligne, F3 le charge à la demande pour un compte admin seulement (js/core/debug-gate.js).
 *
 * F3 ouvre / ferme le panneau. Tout passe par les fonctions debug* des systèmes
 * (Game.debugTime, Spawner.debugBoss, Events.debugStart...), sans logique de jeu ici.
 * Pour ajouter un bouton : une entrée dans SECTIONS. Les listes (événements,
 * météos, biomes, arènes) sont lues dans les données du jeu.
 */
G.Debug = (() => {
  let box = null, info = null, open = false, seedIn = null, minIn = null;

  const run = () => G.Game.state !== 'ui' && G.Game.player;
  const pl = () => G.Game.player;
  const toast = s => G.UI.toast(s, 1500);

  // Chaque section : [titre, [[libellé, action, (condition d'affichage)], ...]]
  function SECTIONS() {
    const B = G.Enemies.BOSSES || [];
    return [
      ['Partie', [
        ['Run (seed)', () => G.Game.debugRun(Math.max(1, parseInt(seedIn.value, 10) || 1))],
        ['Run aléatoire', () => G.Game.debugRun(Math.floor(Math.random() * 1e6))],
        ['Pause', () => G.Game.togglePause()]
      ]],
      ['Temps', [
        ['+1 min', () => G.Game.debugTime(G.Game.st.time + 60)],
        ['+5 min', () => G.Game.debugTime(G.Game.st.time + 300)],
        ['Aller à (min)', () => G.Game.debugTime(Math.max(0, parseFloat(minIn.value) || 0) * 60)],
        ['×0,5', () => G.Game.debugSpeed(0.5)], ['×1', () => G.Game.debugSpeed(1)],
        ['×2', () => G.Game.debugSpeed(2)], ['×4', () => G.Game.debugSpeed(4)]
      ]],
      // Utilisable aussi depuis le menu (gacha, casino) : 3ᵉ élément = true.
      ['Compte', [
        ['+1 000 pièces', () => { G.DB.save.coins += 1000; G.UI.refreshCoins(); }],
        ['+10 tickets', () => { G.DB.save.tickets.t1 += 10; G.UI.refreshCoins(); }],
        ['+3 tickets ×10', () => { G.DB.save.tickets.t10 += 3; G.UI.refreshCoins(); }],
        ['+3 Tickets Légendaires', () => { G.DB.save.tickets.tL = (G.DB.save.tickets.tL || 0) + 3; G.UI.refreshCoins(); }],
        ['Ticket doré (animation)', () => G.GoldFx.play(1)]
      ], true],
      ['Joueur', [
        [() => 'Invincible : ' + (pl() && pl().god ? 'OUI' : 'non'), () => { pl().god = !pl().god; }],
        ['+1 niveau', () => G.Game.debugLevelUp()],
        ['+5 niveaux', () => { for (let i = 0; i < 5; i++) G.Game.debugLevelUp(); }],
        ['Soin complet', () => pl().heal(pl().maxHp)],
        ['Tuer les ennemis', () => { for (const e of G.EnemyMgr.all()) if (!e.dead && !e.remote) e.hurt(1e9); }]
      ]],
      ['Apparitions', [
        ['Boss suivant', () => G.Spawner.debugBoss()],
        ...B.map((b, i) => ['Boss ' + (i + 1) + ' (' + Math.round(b.at / 60) + ' min)', () => G.Spawner.debugBoss(i)]),
        ['Élite', () => G.Spawner.debugElite()],
        ['Prochain shiny', () => { G.Spawner.debugForceShiny(1); toast('Le prochain ennemi sera shiny'); }],
        ['Voleur', () => G.Events.debugThief()]
      ]],
      ['Événements', [
        ...['horde', 'gold', 'lost'].map(id => [id, () => G.Events.debugStart(id)]),
        ...Object.keys(G.Weather.KINDS).map(k => ['météo ' + k, () => G.Weather.debugStart(k, 60)]),
        ['Faille', () => G.Rift.debugOpen()],
        // Arènes programmées (js/data/biomes.js : G.ARENA_EVENTS), ex. Éthernatos Infinimax.
        ...(G.ARENA_EVENTS || []).map(s => ['Arène : ' + s.id, () => G.Rift.debugSpecial(s.id)]),
        ['Sentence d\'Arceus', () => G.Judgment.debugStart()]
      ]],
      // Moteur d'événements (js/data/events.js) : chacun se lance tout de suite, sans ses conditions.
      ['Événements du moteur', [
        ...(G.EVENT_DEFS || []).map(d => [d.id, () => G.EventEngine.debugStart(d.id)]),
        ['→ réussir', () => G.EventEngine.debugEnd(true)], ['→ rater', () => G.EventEngine.debugEnd(false)]
      ]],
      // Patterns de boss (js/data/boss-patterns.js) : le boss en vie (ou un nouveau, posé à côté) le lance tout de suite.
      ['Patterns de boss', [
        ...Object.keys((G.BOSS_PATTERNS || {}).lib || {}).map(id => [id, () => bossPattern(id)]),
        ['Boss à 45 % (rage)', () => { const b = bossNear(); b.hp = Math.min(b.hp, b.maxHp * 0.45); }]
      ]],
      ['Arène de faille', (G.Tiles.ARENA_TYPES || []).filter(t => t !== 'judgment' && t !== 'plaza' && t !== 'colosseum').map(t => [t, () => G.Rift.debugArena(t)])],
      // Mode Arène (js/systems/arena-mode.js) : sauter à une vague (seulement dans une partie du mode Arène).
      ['Mode Arène', [5, 10, 15, 20, 30].map(n => ['Vague ' + n, () => { if (!G.ArenaMode.debugWave(n)) toast('Lance d\'abord le mode Arène (menu)'); }])],
      // Estampida (js/ui/rush-ui.js) : sauter à une étape, ou ajouter des dresseurs (pas de record).
      ['Estampida', [...[2, 4, 6, 8, 10].map(n => ['Étape ' + n, () => { if (!G.RushUI.debugStage(n)) toast('Lance d\'abord l\'Estampida (menu)'); }]),
                     ['+50 dresseurs', () => G.RushUI.debugAdd(50)]]],
      // Salle d'arcade (js/ui/arcade-ui.js) : le jeu ouvert ; la partie touchée ne compte pas (record, classement, Pokédollars).
      ['Salle d\'arcade', [['Ouvrir la salle', () => G.ArcadeUI.open()],
                           ...[['2048 : presque plein', 'fill'], ['2048 : deux 1024', 'win'], ['2048 : fin de partie', 'over'], ['2048 : toutes les tuiles', 'ladder']]
                             .map(([l, w]) => [l, () => { if (G.ArcadeUI.playing !== 'g2048') G.ArcadeUI.play('g2048'); setTimeout(() => { if (!G.ArcadeUI.debug(w)) toast('Ouvre d\'abord le 2048 (Salle d\'arcade)'); }, 50); }]),
                           ...[['Blocs : gros combo', 'fill'], ['Blocs : grille vide', 'perfect'], ['Blocs : fin de partie', 'over']]
                             .map(([l, w]) => [l, () => { if (G.ArcadeUI.playing !== 'pblocs') G.ArcadeUI.play('pblocs'); setTimeout(() => { if (!G.ArcadeUI.debug(w)) toast('Ouvre d\'abord Poké Bloques (Salle d\'arcade)'); }, 50); }]),
                           ...[['Léviator : très long', 'long'], ['Léviator : fin de partie', 'over']]
                             .map(([l, w]) => [l, () => { if (G.ArcadeUI.playing !== 'snake') G.ArcadeUI.play('snake'); setTimeout(() => { if (!G.ArcadeUI.debug(w)) toast('Ouvre d\'abord La Furie de Léviator (Salle d\'arcade)'); }, 50); }]),
                           ...[['Taupiqueur : presque gagné', 'near'], ['Taupiqueur : victoire', 'win'], ['Taupiqueur : défaite', 'lose']]
                             .map(([l, w]) => [l, () => { if (G.ArcadeUI.playing !== 'mines') G.ArcadeUI.play('mines'); setTimeout(() => { if (!G.ArcadeUI.debug(w)) toast('Ouvre d\'abord Buscadiglett (Salle d\'arcade)'); }, 50); }])], true],
      // Fortuna Rocket (js/ui/casino-fortune.js) : impose la grille du prochain lancer (il se paie normalement).
      ['Fortuna Rocket', [['Bonus : 3 Scatters', 'b3'], ['Bonus : 4 Scatters', 'b4'], ['Bonus : 5 Scatters', 'b5'],
                          ...G.ECONOMY.casino.fortune.tiers.map((q, i) => ['Gros gain ×' + q[0], 't' + i]), ['Grille de jokers', 'wild']]
        .map(([l, k]) => [l, () => toast(G.CasinoFortune && G.CasinoFortune.debugNext(k) ? 'Prochain lancer imposé : ' + l : 'Fortuna Rocket indisponible')]), true],
      // Emplois du temps ISEN (js/ui/isen-ui.js) : l'écran, avec le planning d'exemple (data/isen.js).
      ['ISEN', [['Ouvrir l\'écran', () => G.IsenUI.open()],
                ['Planning d\'exemple', () => { G.Isen.demo(); G.IsenUI.open(); }],
                ['Oublier la promo choisie', () => { G.Isen.pick(null); G.IsenUI.open(); }]], true],
      // Repères de la carte (js/systems/landmarks.js) : aller au plus proche, réveiller le gardien.
      ['Carte', [
        ...['dungeon', 'ruins', 'nest', 'merchant', 'tunnel'].map(k => ['→ ' + k, () => { if (!G.Landmarks.debugGo(k)) toast('Aucun ' + k + ' près d\'ici'); }]),
        ['Réveiller le gardien de la région', () => G.Landmarks.debugGuardian()]
      ]],
      // Mode 'spatial' : téléporte dans la région la plus proche de ce biome ; 'rotation' : change la palette.
      ['Biome', G.Tiles.BIOMES.slice(0, G.Tiles.NORMAL).map((b, i) => [b.name, () => G.World.spatial() ? teleportTo(i) : G.World.setBiome(i)])]
    ];
  }

  /** Le boss en vie (hors coop invité), sinon un nouveau posé à 220 px du joueur. */
  function bossNear() {
    let b = G.EnemyMgr.all().find(e => e.boss && !e.dead && !e.remote);
    if (!b) { b = G.Spawner.debugBoss(); const p = pl(); if (b) { b.x = p.x + 220; b.y = p.y - 40; } }
    if (b && !b.ai) b.bossInit();
    return b;
  }
  function bossPattern(id) {
    const b = bossNear();
    if (!b) return;
    b.ai.cast = null; b.hidden = false;
    b.bossStart(id, pl());
  }

  /** Téléporte le joueur au centre de la région la plus proche du biome bi (sur une case libre). */
  function teleportTo(bi) {
    const p = pl(), at = G.World.findBiome(bi, p.x, p.y);
    if (!at) { toast('Aucune région de ce biome à proximité'); return; }
    for (let r = 0; r < 600; r += 24) for (let a = 0; a < 6.28; a += 0.5) {
      const x = at[0] + Math.cos(a) * r, y = at[1] + Math.sin(a) * r;
      if (!G.World.isFree(x, y, 16)) continue;
      p.x = x; p.y = y; G.Camera.x = x; G.Camera.y = y;   // les ennemis laissés derrière reviennent seuls (EnemyMgr)
      return;
    }
  }

  function el(tag, css, text) {
    const e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text != null) e.textContent = text;
    e.setAttribute('translate', 'no');           // pas de traduction automatique (i18n.js)
    return e;
  }

  const BTN = 'margin:2px;padding:3px 7px;font:12px monospace;background:#22304f;color:#fff;border:1px solid #4a5f8f;border-radius:4px;cursor:pointer';
  const IN = 'width:72px;margin:2px;padding:3px;font:12px monospace;background:#0b1428;color:#fff;border:1px solid #4a5f8f;border-radius:4px';

  function build() {
    box = el('div', 'position:fixed;left:8px;top:8px;z-index:2147483000;max-width:440px;max-height:calc(100vh - 16px);overflow:auto;' +
      'padding:8px 10px;background:rgba(8,14,30,.92);color:#e8eefc;font:12px monospace;border:1px solid #ffd84a;border-radius:8px');
    box.id = 'debug-panel';
    box.addEventListener('keydown', e => e.stopPropagation());   // taper dans un champ ne déplace pas le Pokémon
    const head = el('div', 'font-weight:bold;color:#ffd84a;margin-bottom:4px', 'DEBUG (F3) — ' + G.FORK.name);
    info = el('div', 'white-space:pre;margin-bottom:6px;color:#9fe3b0');
    seedIn = el('input', IN); seedIn.placeholder = 'seed'; seedIn.type = 'number';
    minIn = el('input', IN); minIn.placeholder = 'minute'; minIn.type = 'number';
    box.append(head, info);
    const fields = el('div'); fields.append('seed ', seedIn, ' min ', minIn); box.append(fields);
    for (const [title, buttons, anywhere] of SECTIONS()) {
      if (!buttons.length) continue;
      box.append(el('div', 'margin-top:6px;color:#ffd84a', title));
      const row = el('div');
      for (const [label, fn] of buttons) {
        const b = el('button', BTN, typeof label === 'function' ? '' : label);
        b.onclick = () => {
          if (anywhere ? !G.DB.save : !run()) { toast(anywhere ? 'Connecte-toi d\'abord' : 'Lance une partie d\'abord'); return; }
          try { fn(); } catch (e) { console.error('[Debug]', title, e); }
          refresh();
        };
        if (typeof label === 'function') { b.dataset.dyn = '1'; b._label = label; }
        row.append(b);
      }
      box.append(row);
    }
    document.body.append(box);
  }

  function refresh() {
    if (!open || !box) return;
    const p = pl(), t = G.Game.st.time;
    info.textContent = run()
      ? `t ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` +
        `  seed ${G.World.seed}  biome ${G.World.biomeName()}\n` +
        `niv ${p.level}  PV ${Math.round(p.hp)}/${Math.round(p.maxHp)}  ennemis ${G.EnemyMgr.count}` +
        `  événement ${G.Events.current || '-'}/${G.EventEngine.current || '-'}  météo ${G.Weather.current ? G.Weather.current.kind : '-'}`
      : 'Pas de partie en cours (état : ' + G.Game.state + ')';
    for (const b of box.querySelectorAll('button[data-dyn]')) { try { b.textContent = b._label(); } catch (e) { b.textContent = '?'; } }
  }

  function toggle() {
    if (!box) build();
    open = !open;
    box.style.display = open ? '' : 'none';
    refresh();
  }

  addEventListener('keydown', e => {
    if (e.key !== 'F3') return;
    e.preventDefault();                        // F3 = « rechercher » dans le navigateur
    toggle();
  }, true);
  setInterval(refresh, 250);

  return { toggle, get open() { return open; } };
})();
