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
  r: 30,                   // rayon (cases) : 60 cases de large, fermé par un mur de roche
  theme: 'plaza',          // thème d'arène (world/tiles.js : ARENA_THEMES.plaza) : pelouse, allées de terre, eau bleue
  // Décor : ni pièges ni couverts d'arène ; l'aménagement `layout` (world/world.js : plazaLayout).
  //   plaza      rayon (cases) de la place de terre autour de la fontaine
  //   paths      largeur (cases) des quatre allées vers les bords
  //   benches, lamps, beds (massifs de fleurs), statues : `n` objets sur un cercle de rayon `r`
  //   treeRing   une rangée d'arbres le long du mur, un tous les `every` cases
  //   scatter    ailleurs, chance par case de chaque décor (arbres, buissons, rochers...)
  //   ground     petits décors cuits dans le sol (G.DECOR_KINDS : fleurs, cailloux...)
  decor: {
    traps: 0, grass: 0.1,
    layout: {
      fountain: true, plaza: 6, paths: 2,
      benches: { r: 4, n: 4 }, lamps: { r: 7, n: 8 }, beds: { r: 11, n: 8 }, statues: { r: 17, n: 4 },
      treeRing: { r: 26, every: 2.2 },
      ponds: [[-18, 5, 3.6], [17, -8, 3.6], [6, 19, 2.6]],   // étangs : [x, y, rayon] en cases depuis le centre
      // Panneaux secrets aux quatre coins, parmi les arbres : [x, y, code promo (data/promo-codes.js)].
      // En s'en approchant (`signReach` px), le code s'affiche au-dessus du panneau.
      signs: [[-17, -17, 'dracaufeu'], [17, -17, 'tortank'], [-17, 17, 'florizarre'], [17, 17, 'pikachu']],
      scatter: { tree: 0.03, bush: 0.035, rock: 0.012, stump: 0.008 },
      ground: { flower: 0.14, pebbles: 0.02, mushroom: 0.01, leaves: 0.03, lilypad: 0.12 }
    }
  },
  music: 'forest',
  mapScale: 3,             // grande carte en haut à droite (ui/minimap.js) : px par case (2 sur petit écran)

  speed: 150,              // px/s de ton Pokémon
  signReach: 70,           // px : distance à laquelle un panneau secret montre son code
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
