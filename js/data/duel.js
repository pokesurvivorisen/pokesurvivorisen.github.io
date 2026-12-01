/* ============ duel.js — Duel entre amis, de 2 à 4 (données) ============
 * FORK PokéSurvivor ISEN. De 2 à 4 amis dans une salle : l'hôte choisit « Duel » au lieu
 * de « Coopératif ». Chacun prend son Pokémon et les attaques choisies dans la salle
 * (« Mes attaques de duel »), puis tous s'affrontent, chacun pour soi, dans une arène
 * fermée, avec des boosts qui apparaissent au sol. Logique : js/systems/duel.js.
 */
G.DUEL = {
  // Arène : rayon en tuiles (1 tuile = 32 px ; 17 ≈ 1 100 px de large) et décor tiré
  // au sort parmi ces arènes de faille (palette, colonnes pour se cacher, flaques).
  arenaR: 17,
  arenaGrow: 2,           // FORK : tuiles de rayon en plus par joueur au-delà de 2 (à 4 : 21)
  arenaTypes: ['fighting', 'normal', 'dark', 'steel', 'psychic', 'rock'],

  // Combat
  // (Manches à gagner, durée d'une manche — après quoi celui qui a le plus de vie en % gagne —
  //  et vie × : voir `rules` plus bas, wins / time / hp.)
  countdown: 3,           // décompte avant chaque manche
  koPause: 3,             // pause après un K.O.
  moveLevel: 3,           // niveau des attaques par défaut ; l'hôte le change avec le curseur de la salle
  maxLevel: 5,            // niveau le plus haut proposé par le curseur (5 = maximum du jeu)
  maxMoves: 6,            // attaques qu'on peut choisir au plus (la règle « moves » dit combien on en emporte)
  fair: true,             // true = sans les améliorations permanentes (égalité entre joueurs)
  maxPlayers: 4,          // FORK : de 2 à 4 joueurs, chacun pour soi (le dernier debout gagne la manche)

  // FORK (01/12/2026) : règles du duel, réglées par l'hôte dans la salle (un curseur chacune,
  // les mêmes pour les deux joueurs ; js/ui/social-ui.js). `def` : valeur par défaut ;
  // `x` : affichée « ×1,5 » ; `s` : affichée en secondes. Appliquées par js/systems/duel.js.
  //   moves  attaques emportées · group  attaques liées (lancées ensemble, par groupes de N)
  //   lvl    niveau des attaques · hp  vie (× celle du Pokémon) · spd  vitesse ·
  //   dmg    dégâts · cd  temps de recharge (plus petit = plus rapide) ·
  //   wins   manches à gagner · time  durée d'une manche
  rules: [
    { id: 'moves', label: 'Ataques por jugador', min: 1, max: 6, step: 1, def: 4 },
    { id: 'group', label: 'Ataques unidos', min: 1, max: 6, step: 1, def: 1 },
    { id: 'lvl', label: 'Nivel de los ataques', min: 1, max: 5, step: 1, def: 3 },
    { id: 'hp', label: 'Vida', min: 1, max: 10, step: 0.5, def: 4, x: true },
    { id: 'spd', label: 'Velocidad', min: 0.5, max: 2, step: 0.1, def: 1, x: true },
    { id: 'dmg', label: 'Daño', min: 0.25, max: 3, step: 0.25, def: 1, x: true },
    { id: 'cd', label: 'Recarga', min: 0.4, max: 2, step: 0.1, def: 1, x: true },
    { id: 'wins', label: 'Rondas para ganar', min: 1, max: 5, step: 1, def: 2 },
    { id: 'time', label: 'Duración de la ronda', min: 30, max: 300, step: 15, def: 90, s: true }
  ],

  // Boosts au sol (décidés par l'hôte) : premier après `boostFirst` s, puis toutes les
  // `boostEvery` s, au plus `boostMax` à la fois. `power` = pouvoir d'autel (interact.js :
  // dmg dégâts ×2 · spd vitesse +45 % · cd recharge −40 %) pendant `boostTime` s.
  boostFirst: 6, boostEvery: 8, boostMax: 3, boostTime: 12,
  boosts: [
    { id: 'heal', weight: 3, heal: 0.35, icon: 'berry', color: '#5fe08a' },
    { id: 'dmg',  weight: 2, power: 'dmg', icon: 'fist', color: '#ff5f6d' },
    { id: 'spd',  weight: 2, power: 'spd', icon: 'boot', color: '#5fd4ff' },
    { id: 'cd',   weight: 2, power: 'cd',  icon: 'clock', color: '#ffd23f' }
  ],

  // Récompense en Pokémonedas à la fin du duel
  reward: { win: 1500, lose: 300 }
};
