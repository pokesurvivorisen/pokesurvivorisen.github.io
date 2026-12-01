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
  theme: 'grass',          // thème d'arène : herbe, arbres et mares
  decor: { cover: 'tree', coverD: 0.12, grass: 0.12, traps: 0 },
  music: 'forest',
  mapScale: 3,             // grande carte en haut à droite (ui/minimap.js) : px par case (2 sur petit écran)

  speed: 150,              // px/s de ton Pokémon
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
