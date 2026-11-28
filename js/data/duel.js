/* ============ duel.js — Duel 1 contre 1 (données) ============
 * FORK PokéSurvivor ISEN. Deux amis dans une salle : l'hôte choisit « Duel » au lieu
 * de « Coopératif ». Chacun prend son Pokémon et les attaques choisies dans la salle
 * (« Mes attaques de duel »), puis combat l'autre dans une arène fermée, avec des
 * boosts qui apparaissent au sol. Logique : js/systems/duel.js.
 */
G.DUEL = {
  // Arène : rayon en tuiles (1 tuile = 32 px ; 17 ≈ 1 100 px de large) et décor tiré
  // au sort parmi ces arènes de faille (palette, colonnes pour se cacher, flaques).
  arenaR: 17,
  arenaTypes: ['fighting', 'normal', 'dark', 'steel', 'psychic', 'rock'],

  // Combat
  winsNeeded: 2,          // manches à gagner (2 = au meilleur des 3)
  roundTime: 90,          // secondes par manche ; ensuite, celui qui a le plus de vie (en %) gagne
  countdown: 3,           // décompte avant chaque manche
  koPause: 3,             // pause après un K.O.
  hpMul: 4,               // vie × (sinon un duel dure quelques secondes)
  moveLevel: 3,           // niveau des attaques par défaut ; l'hôte le change avec le curseur de la salle
  maxLevel: 5,            // niveau le plus haut proposé par le curseur (5 = maximum du jeu)
  maxMoves: 4,            // attaques qu'on peut emporter
  fair: true,             // true = sans les améliorations permanentes (égalité entre joueurs)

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
