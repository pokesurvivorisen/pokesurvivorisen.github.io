/* ============ difficulty.js — niveaux de difficulté (données) ============
 * FORK PokéSurvivor ISEN. Choisis sous « Jouer » dans le menu ; chacun se débloque en
 * survivant `unlockTime` secondes dans le précédent. Logique : js/systems/difficulty.js.
 *
 *   mul      × vie et × dégâts des ennemis, boss et légendaires (tirs et zones compris)
 *   hp       (facultatif) × vie seulement, à la place de mul
 *   names    nom dans chaque langue (pas de clé de traduction : « Infierno » est aussi une attaque)
 *   reward   × pièces de fin de partie, × tickets ramassés
 *            (tickets jaunes et ×10 ; les Tickets Légendaires seulement si legendTickets)
 *   xp       × expérience des ennemis (avec base.xp). Avant : reward, soit ×10 en Enfer, et
 *            on devenait trop fort trop vite ; si absent, c'est encore reward.
 */
G.DIFFICULTY = {
  // Base de toutes les difficultés : × vie et × dégâts de TOUS les ennemis (boss, légendaires,
  // tirs et zones compris), avant le `mul` de chaque niveau. 0.25 : Normal est 4 fois plus
  // facile qu'avant le 30/11/2026, et Cauchemar (×4) correspond à l'ancien Normal.
  // 1 = comme le jeu d'origine.
  // xp : × expérience de tous les ennemis. 0.6 : avec des ennemis qui tombent bien plus vite,
  // on montait trop vite de niveau, et on faisait trop de dégâts trop tôt (surtout aux boss).
  base: { hp: 0.25, dmg: 0.25, xp: 0.6 },
  // Légendaires des failles : à la place de `base` et du `hp` du niveau (le `mul` du niveau
  // compte toujours). 1 = la vie et les dégâts d'origine : ce sont de vrais combats, en
  // plusieurs phases (js/data/boss-patterns.js : cfg.phases), même en Normal.
  // hp / dmg : × leur courbe (curve ci-dessous) ; avant la courbe, hp valait 3, 6 puis 5.
  // diff : la vie suit le `mul` du niveau à cette puissance (0.5 = racine : Difficile ×1,4,
  // Cauchemar ×2, Enfer ×3,2) ; à 1 (×2, ×4, ×10), avec le bonus du coop par-dessus, un
  // légendaire avait ~22 fois sa vie d'origine à deux en Difficile (30/11/2026 : bien trop).
  // curve (30/11/2026) : leur vie et leurs dégâts de base selon les minutes de jeu m :
  // a + b × m^c (js/systems/rift.js : spawnLegend). Avant : 3200 + 9 PV par seconde (× 5),
  // trop au début et pas assez ensuite. Vie : ~8 500 à 2 min, ~64 000 à 10 min, ~185 000 à
  // 20 min (Éthernatos : × 1,5). Dégâts au contact (dmg) et des tirs (shot) pareil.
  riftBoss: { hp: 1, dmg: 1, diff: 0.5,
    curve: { hp: [4000, 1500, 1.6], dmg: [30, 4, 1.4], shot: [15, 2, 1.4] } },
  // Boss ordinaires de la partie (et ceux des événements) : pareil, à la place de `base` et
  // du `hp` du niveau. 1 = vie et dégâts d'origine (trop peu) ; 2 : trop en coop Difficile ;
  // 1.5 avec diff 0.5 (voir riftBoss).
  boss: { hp: 1.5, dmg: 1, diff: 0.5 },
  // Apparitions des Pokémon en vagues, avec des creux pour souffler (js/systems/spawner.js ;
  // interrupteur : G.FORK.features.spawnWaves). Le jeu d'origine : un débit continu qui ne
  // fait que monter. Les rythmes sont des × ce débit d'origine (en moyenne ici : ×0,77).
  //   on / off     durée d'une vague / d'un creux (s)
  //   from / peak  rythme au début et à la fin d'une vague (il monte entre les deux)
  //   low          rythme pendant un creux (0 = plus rien) ; pas de marée pendant un creux
  //   say          annonce au début de chaque nouvelle vague ('' = aucune)
  waves: { on: 30, off: 14, from: 0.6, peak: 1.6, low: 0.1, say: '¡Llega otra oleada!' },
  unlockTime: 600,            // 10 min dans la difficulté précédente pour débloquer la suivante (15 min jusqu'au 01/12/2026)
  legendTickets: false,       // true = les Tickets Légendaires ramassés sont aussi multipliés
  // Classement : null = un classement par difficulté (onglets dans l'écran du classement ;
  // Normal garde les tables d'origine) ; un id ('normal') = seule cette difficulté compte.
  rankedOnly: null,
  // Vie des Pokémon sauvages (pas les boss ni les légendaires) : × (start + min(extra, t / ramp)),
  // t en secondes, en plus des paliers de js/data/enemies.js et de la difficulté (mul).
  // Jeu d'origine : 3.3 / 1.7 / 210 (×3,3 au départ, ×5 dès la 6e minute) : trop dur au début.
  // Ici : ×2 au départ (-40 %), ×2,7 à 2 min, ×3,3 à 4 min, ×4 à 6 min, plafond ×4,6 vers 8 min.
  enemyHp: { start: 2.0, extra: 2.6, ramp: 180 },
  levels: [
    // hp (facultatif) : × vie de ce niveau à la place de mul. Normal : 0.6 → avec la base,
    // ennemis à 15 % de la vie d'origine (encore trop durs à 25 % le 30/11/2026).
    { id: 'normal', mul: 1, hp: 0.6, reward: 1, color: '#cfe0ff',
      names: { es: 'Normal', en: 'Normal', fr: 'Normal', it: 'Normale', 'pt-BR': 'Normal', 'zh-Hans': '普通', 'zh-Hant': '普通' } },
    { id: 'hard', mul: 2, reward: 2, xp: 1.3, color: '#ffd23f',
      names: { es: 'Difícil', en: 'Hard', fr: 'Difficile', it: 'Difficile', 'pt-BR': 'Difícil', 'zh-Hans': '困难', 'zh-Hant': '困難' } },
    { id: 'nightmare', mul: 4, reward: 4, xp: 1.6, color: '#c47bff',
      names: { es: 'Pesadilla', en: 'Nightmare', fr: 'Cauchemar', it: 'Incubo', 'pt-BR': 'Pesadelo', 'zh-Hans': '噩梦', 'zh-Hant': '噩夢' } },
    { id: 'hell', mul: 10, reward: 10, xp: 2, color: '#ff5f3d',
      names: { es: 'Infierno', en: 'Hell', fr: 'Enfer', it: 'Inferno', 'pt-BR': 'Inferno', 'zh-Hans': '地狱', 'zh-Hant': '地獄' } }
  ]
};
