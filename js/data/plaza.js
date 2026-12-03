/* ============ plaza.js — la Place (données) ============
 * FORK PokéSurvivor ISEN. Code : js/systems/plaza.js ; écran (chat, fiche, choix du Pokémon) :
 * js/ui/plaza-ui.js. Interrupteur : G.FORK.features.plaza.
 *
 * Un salon ouvert à tous les joueurs connectés (pas besoin d'être amis) : on s'y promène avec
 * le Pokémon de son choix pour le montrer, et on discute dans un chat texte commun. Pas
 * d'ennemis ni de combat. Tout passe par la Realtime Database de Firebase (plaza/ dans
 * database.rules.json) : chacun y écrit sa position, quelques fois par seconde et seulement
 * quand il bouge, et les messages du chat.
 *
 * Le salon est une arène ronde (world/world.js : setArena), toujours au même endroit de la
 * même carte (`seed`) : tout le monde voit le même décor. Thème : un de ARENA_THEMES
 * (world/tiles.js) ; décor : comme G.ARENA_CFG.types (data/biomes.js), sans pièges.
 */
G.PLAZA = {
  tx: -20000, ty: -20000,  // centre du salon (cases), loin de tout le reste de la carte
  seed: 2026,              // la carte (même décor pour tous)
  r: 90,                   // rayon (cases) : 180 cases de large, fermé par un mur de roche (30 jusqu'au 02/12/2026)
  theme: 'plaza',          // thème d'arène (world/tiles.js : ARENA_THEMES.plaza) : pelouse, allées de terre, eau bleue
  // Décor : ni pièges ni couverts d'arène ; l'aménagement `layout` (world/world.js : plazaLayout).
  //   plaza      rayon (cases) de la place de terre autour de la fontaine
  //   paths      largeur (cases) des quatre allées vers les bords
  //   benches, lamps, beds (massifs de fleurs), statues : `n` objets sur un cercle de rayon `r`
  //   treeRing   des rangées d'arbres en cercle de rayon `r`, un tous les `every` cases
  //   scatter    ailleurs, chance par case de chaque décor (arbres, buissons, rochers...)
  //   ground     petits décors cuits dans le sol (G.DECOR_KINDS : fleurs, cailloux...)
  //   zones      quartiers autour du parc (02/12/2026), positions en cases depuis le centre :
  //     at [x, y] et r : centre et rayon · square : rayon d'une place de terre au centre
  //     rings [décor, rayon, nombre, décalage (rad), variantes] · items [décor, x, y, variante]
  //     grid { type, step, r, kinds } : un décor tous les `step` cases (verger)
  //     maze { cells, loops, seed, sign } : labyrinthe de haies, son panneau au fond d'une impasse
  //     scatter / ground : les siens
  //   caves      grottes : deux entrées `a` / `b`, un labyrinthe de roche entre les deux (world.js : buildCaves)
  //   signs      panneaux secrets [x, y, code (data/promo-codes.js), cachette] ; cachette (facultative) :
  //              'bush' = au milieu d'un fourré, ou un décor bloquant tout autour (entrée par le bas)
  decor: {
    traps: 0, grass: 0.1,
    layout: {
      fountain: true, plaza: 6, paths: 2,
      benches: { r: 4, n: 4 }, lamps: { r: 7, n: 8 }, beds: { r: 11, n: 8 }, statues: { r: 17, n: 4 },
      treeRing: [{ r: 26, every: 2.2 }, { r: 86, every: 2.1 }],
      // étangs : [x, y, rayon] ; le grand lac du sud (l'allée le traverse comme une digue)
      ponds: [[-18, 5, 3.6], [17, -8, 3.6], [6, 19, 2.6], [0, 60, 11], [-11, 66, 6], [11, 53, 5], [-60, -66, 4], [70, 30, 4.5], [-70, 34, 3.5]],
      zones: [
        // Marché (est, sur l'allée) : étals en cercle, tonneaux et caisses, lampadaires
        { at: [56, 0], r: 16, square: 10, rings: [['stall', 7, 6, 0.52, 4], ['lamppost', 11, 8, 0.2]],
          items: [['barrel', -4, -4], ['barrel', -5, -4], ['barrel', 4, 4], ['crate', 4, -4], ['crate', -4, 4], ['well', 0, -3]],
          scatter: { barrel: 0.02, crate: 0.02, bush: 0.02 }, ground: { pebbles: 0.05, flower: 0.03 } },
        // Verger (sud-est) : arbres à baies alignés, bottes de foin, un puits
        { at: [42, 42], r: 15, grid: { type: 'berrytree', step: 4, r: 11, kinds: 2 },
          items: [['haystack', -13, 2], ['haystack', 13, -3], ['well', 0, 13]],
          scatter: { haystack: 0.012, bush: 0.01 }, ground: { flower: 0.22, leaves: 0.03 } },
        // Lac (sud) : roseaux, nénuphars, rondins et arbres sur les rives
        { at: [0, 62], r: 19, scatter: { tree: 0.025, bush: 0.035, log: 0.01, rock: 0.01 }, ground: { reeds: 0.09, lilypad: 0.22, pebbles: 0.03 } },
        // Ruines (sud-ouest) : un temple écroulé, colonnes, statues Zarbi, une arche, gravats
        { at: [-42, 42], r: 15, rings: [['pillar', 6, 8, 0, 2], ['statue', 10, 5, 0.4, 2]], items: [['temple', 0, -1, 1], ['arch', 0, 8], ['obelisk', -9, -6], ['obelisk', 9, -6]],
          scatter: { rock: 0.03, pillar: 0.012, stump: 0.01 }, ground: { rubble: 0.12, pebbles: 0.05, bone: 0.006 } },
        // Camp (ouest) : un feu au milieu, des rondins pour s'asseoir, des tentes, la forêt autour
        { at: [-56, -7], r: 14, square: 6, items: [['campfire', 0, 0]], rings: [['log', 2.6, 4, 0], ['tent', 6, 4, 0.785, 4]],
          scatter: { tree: 0.07, bush: 0.03, stump: 0.015 }, ground: { leaves: 0.08, mushroom: 0.03 } },
        // Labyrinthe de haies (nord-ouest) : couloirs de gravier, une statue au fond d'une impasse,
        // le panneau au fond d'une autre (world.js : hedgeMaze), des lampadaires autour.
        { at: [-42, -42], r: 21, maze: { cells: 8, loops: 0.06, seed: 5, sign: 'brochette' },
          rings: [['lamppost', 19, 12, 0.26]], scatter: {}, ground: { flower: 0.1 } },
        // Place du monument (nord, sur l'allée) : statues Poké Ball, massifs, bancs
        { at: [0, -58], r: 14, square: 9, rings: [['ballstatue', 5, 4, 0.785, 4], ['flowerbed', 11, 8, 0.39, 4], ['bench', 8, 4, 0.785]],
          items: [['lamppost', -3, -3], ['lamppost', 3, -3], ['lamppost', -3, 3], ['lamppost', 3, 3]], scatter: { bush: 0.02 }, ground: { flower: 0.2 } },
        // Forêt profonde (nord-est) : très dense, champignons géants et feuilles mortes
        { at: [44, -44], r: 17, scatter: { tree: 0.16, bush: 0.07, stump: 0.02, bigmushroom: 0.012, boulder: 0.006 }, ground: { mushroom: 0.07, leaves: 0.14, flower: 0.02 } },
        // Temple (ouest-nord-ouest) : le temple sur sa place de pierre, deux obélisques, une arche devant
        { at: [-66, -30], r: 12, square: 7, items: [['temple', 0, 0], ['obelisk', -6, 1], ['obelisk', 6, 1], ['arch', 0, 5], ['lamppost', -3, 4], ['lamppost', 3, 4]],
          scatter: { boulder: 0.01, bush: 0.02 }, ground: { rubble: 0.04, flower: 0.06 } },
        // Coin barbecue (sud-ouest du parc) : barbecues, tables de pique-nique, tonneaux
        { at: [-18, 40], r: 9, square: 6, items: [['bbq', -2, -2], ['bbq', 2, -2, 1], ['picnic', -3, 2], ['picnic', 3, 2], ['picnic', 0, 5], ['barrel', 5, -3], ['barrel', -5, -3]],
          rings: [['lamppost', 7.5, 6, 0]], scatter: { tree: 0.03 }, ground: { flower: 0.1 } }
      ],
      // Grottes (02/12/2026, world.js : buildCaves) : deux entrées chacune (`a`, `b`, en cases depuis
      // le centre), un labyrinthe de roche de `cells` cases entre les deux, un panneau au fond.
      caves: [
        { a: [36, -66], b: [74, -14], cells: [9, 6], loops: 0.1, seed: 11, sign: 'grillade' },
        { a: [-76, 12], b: [-34, 64], cells: [8, 7], loops: 0.08, seed: 22, sign: 'braise' },
        { a: [24, 34], b: [58, 52], cells: [10, 5], loops: 0.12, seed: 33, sign: 'marinade' }
      ],
      // Dix panneaux secrets (refaits le 02/12/2026, codes du barbecue) : 10 à 20 parties gratuites d'un
      // jeu du casino (data/promo-codes.js). Trois sont au fond des grottes et un dans le labyrinthe
      // (ci-dessus) ; les autres juste derrière un grand décor, qui les cache à l'écran.
      signs: [
        [-66, -32, 'entrecote'],              // derrière le temple
        [-76, 10, 'charbon'],                 // derrière l'entrée de la grotte de l'ouest
        [62, 2, 'andouillette'],              // derrière un étal du marché
        [-60, -12, 'brasero'],                // derrière une tente du camp
        [49, -50, 'plancha'],                 // au fond de la forêt profonde
        [80, -35, 'travers']                  // derrière la grande rangée d'arbres, contre le mur (est)
      ],
      // Bornes de vitesse (02/12/2026, +10 le 03/12/2026) : [x, y] ; en passant à côté, ton Pokémon court plus vite (`boost`).
      // Dans le parc central, le long des quatre allées, entre les quartiers et vers les bords.
      boosts: [[14, 3], [-14, -3], [3, -32], [-3, -45], [3, -72], [-3, 32], [3, 45], [-3, 80], [32, 3], [45, -3], [72, 3], [82, -3],
               [-32, -3], [-45, 3], [-72, -3], [30, 30], [-30, 30], [30, -30], [-24, -24], [65, -25], [-65, 25], [25, 65], [-20, -62],
               [20, -64], [62, -56], [-64, -52], [-74, -18], [58, 22], [54, 62], [-26, 66], [-58, 56]],
      scatter: { tree: 0.03, bush: 0.035, rock: 0.012, stump: 0.008, log: 0.003, boulder: 0.003, bigmushroom: 0.0015 },
      ground: { flower: 0.14, pebbles: 0.02, mushroom: 0.01, leaves: 0.03, lilypad: 0.12 }
    }
  },
  music: 'forest',
  mapScale: 3,             // grande carte en haut à droite (ui/minimap.js) : px par case au plus (moins si le salon ne tient pas)

  speed: 150,              // px/s de ton Pokémon
  // Pokémon libres qui se baladent partout sur la Place (systems/plaza.js)
  wanderers: {
    count: 55,             // nombre de Pokémon répartis dans le parc, les quartiers et les grottes
    center: 14,            // dont ce nombre autour du parc central et des allées
    shiny: 0.03,           // probabilité qu'un promeneur soit shiny
    speed: [26, 56],       // vitesse de promenade (px/s)
    roam: 340              // rayon d'errance autour de leur point d'apparition
  },
  // Bornes de vitesse (decor.layout.boosts) : à moins de `reach` px d'une borne, la vitesse est
  // multipliée par `mul` pendant `time` s (une autre borne relance le compte).
  boost: { mul: 1.8, time: 6, reach: 56 },
  caveReach: 58,           // px : en touchant une entrée de grotte, on y entre
  ladderReach: 24,         // px : sur l'échelle d'une grotte, on en sort
  signReach: 56,           // px : distance à laquelle un panneau secret montre son code (70 avant le 02/12/2026)
  sendHz: 5,               // positions envoyées par seconde au plus (et seulement en bougeant)
  beat: 30,                // s : « je suis toujours là », même sans bouger
  stale: 75,               // s : un joueur sans nouvelles depuis n'est plus affiché (onglet fermé
                           //     sans que Firebase l'ait vu partir : il disparaît au plus tard là)

  chat: {
    max: 200,              // caractères par message (aussi dans database.rules.json)
    history: 50,           // messages chargés en arrivant
    every: 1,              // s entre deux messages (anti-spam)
    bubble: 6,             // s que la bulle reste au-dessus du Pokémon
    keepDays: 3            // les messages plus vieux sont effacés (par le premier qui arrive) ;
                           // le même délai est dans database.rules.json (259200000 ms)
  }
};
