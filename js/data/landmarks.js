/* ============ landmarks.js — repères et vie de la carte (données) ============
 * FORK PokéSurvivor ISEN. Code : js/systems/landmarks.js (+ minimap, météo, world.js).
 * Interrupteurs : G.FORK.features.mapPlus (un par idée).
 *
 * Les repères sont posés RÉGION par région (les cellules de js/data/biomes.js), toujours aux
 * mêmes endroits pour une même carte (la seed) : tout le groupe voit la même chose en coop.
 * Une région peut en avoir plusieurs. `chance` = probabilité qu'une région en ait un ;
 * `from` = secondes de partie avant qu'il serve (avant, il est là mais endormi).
 * Biomes : forest · cave · volcano · beach · tundra · city · marsh · ruins.
 *
 * Butin (`loot`) : coins (pièces), items (objets tenus), spheres, t10 (tickets ×10),
 * tL (Tickets Légendaires) ; une valeur à virgule = la partie décimale est une chance d'un de plus.
 */
G.MAP_PLUS = {
  near: 2,           // régions autour de toi où les repères sont préparés (2 = 5×5 régions)

  // 1. Donjon secret : une entrée de pierre adossée à un gros rocher ; on y entre en marchant
  //    dedans, tout le groupe part dans une grotte (thème d'arène 'cave') contre un mini-boss fort
  //    (pas légendaire) du type du biome. On peut ressortir par où on est entré (sans le butin).
  //    (30/11/2026 : chance 0,22 → 0,45 ; vie 0,45 → 1,2 ; dégâts 0,9 → 1,25 : trop rares, trop faibles.)
  //    (30/11/2026 : from 90 → 0 : ouverts dès le début de la partie ; chance 0,45 → 0,75.)
  //    `door` : on arrive (et on ressort) par un passage creusé dans le mur sud de la grotte,
  //    les joueurs à `door` cases du mur (0 = arrivée classique au milieu, sortie juste derrière).
  dungeon: { chance: 0.75, from: 0, minBst: 470, hp: 1.2, dmg: 1.25, time: 150, theme: 'cave', door: 3,
             loot: { coins: 30, items: 1, spheres: 2, t10: 0.5, tL: 0.1 } },

  // 2. Ruines Zarbi : `statues` statues avec une lettre ; la tablette au milieu donne l'ordre.
  //    Les toucher dans le bon ordre : butin. Une erreur : tout s'éteint et `unown` Zarbi attaquent.
  ruins: { chance: 0.1, biomes: { ruins: 0.65, cave: 0.25 }, statues: 4, radius: 110, from: 60, unown: 3,
           loot: { coins: 30, items: 1, tL: 0.4, spheres: 1 } },

  // 3. Nid Pokémon : en y entrant, des Pokémon d'un seul type arrivent sans arrêt pendant `dur` s
  //    (`per` toutes les `every` s), avec × `xp` d'expérience et `shiny` de chance d'être shiny.
  //    Tenir jusqu'au bout : butin au centre du nid.
  //    `egg` : `n` œufs sur le nid ; ils ont `hp` × la vie d'un Pokémon ordinaire du moment et
  //    donnent `xp` × son expérience. Les Pokémon éclosent des œufs entiers (moins il en reste,
  //    moins il en sort) ; tous cassés : le nid est vaincu tout de suite (même butin). n: 0 = sans œufs.
  //    (01/12/2026 : from 60 → 0 : les nids se réveillent dès le début de la partie.)
  nest: { chance: 0.32, r: 120, from: 0, dur: 35, every: 0.8, per: 2, xp: 2, shiny: 1 / 200,
          egg: { n: 3, hp: 50, xp: 60 },
          loot: { coins: 18, spheres: 1, items: 0.25 } },

  // 4. Marchand Kecleon : posé sur la carte ; en s'approchant, il ouvre sa boutique (l'événement
  //    `event` de js/data/events.js, achats avec les pièces de la partie). Une fois par partie.
  merchant: { chance: 0.13, from: 45, event: 'kecleonShop', reach: 220 },

  // 6. Décors utiles quand on les casse (en plus de leur butin d'origine) : chance de chaque chose.
  //    Le buisson se casse maintenant (avant : indestructible).
  loot: {
    bush:  { heal: 0.35, coin: 0.15 },
    crate: { item: 0.06, sphere: 0.12, coin: 0.3 },
    rock:  { sphere: 0.03, coin: 0.1 }
  },

  // 7. Tunnels : un trou avec une échelle ; on y descend (tout le groupe) dans un labyrinthe
  //    souterrain généré (`cells` cases de large × de haut, `loops` = murs ouverts en plus pour
  //    avoir des choix), avec `foes` Pokémon de grotte et un coffre au bout (`loot`). Une échelle
  //    au départ et une au coffre pour remonter. `time` : secondes avant d'être remonté de force.
  //    (30/11/2026 : chance 0,2 → 0,5 ; from 45 → 0 : plus nombreux et ouverts dès le début.)
  //    (01/12/2026 : time 600 → 60 : une minute au plus dans le labyrinthe.)
  tunnel: { chance: 0.5, from: 0, cells: [9, 6], loops: 0.12, foes: 10, time: 60, theme: 'cave',
            loot: { coins: 34, items: 1, spheres: 2, t10: 0.4, tL: 0.15 } },

  // 8. Gardien de région : rester `stay` s d'affilée dans une région réveille son gardien
  //    (un légendaire, × `hp` la vie d'un légendaire de faille), une fois par biome et par partie.
  guardian: { from: 300, stay: 60, hp: 0.8, dmg: 0.9,
              dex: { forest: 251, cave: 377, volcano: 244, beach: 249, tundra: 144, city: 243, marsh: 245, ruins: 379 } },

  // 5. Pièges de biome : toutes les `every` s, `n` zones autour de toi (annoncées au sol `delay` s
  //    avant), dégâts = × `dmgK` ceux d'un ennemi du moment ; `stay` s au sol, `slow` = ralentit,
  //    `sdmg` = × dégâts par demi-seconde au sol. `say` : annoncé la première fois.
  traps: {
    volcano: { every: [6, 9], n: [1, 3], r: 58, delay: 1.2, dmgK: 1.1, spread: 260, color: '#ff7b3d', say: '¡Géiseres de lava!' },
    ruins:   { every: [9, 13], n: [1, 2], r: 64, delay: 0.7, dmgK: 0, spread: 220, stay: 7, slow: true, color: '#c9a86a', say: '¡Arenas movedizas!' },
    tundra:  { every: [7, 10], n: [2, 4], r: 34, delay: 1.0, dmgK: 0.8, spread: 240, color: '#bfe8ff', say: '¡Carámbanos!' },
    cave:    { every: [8, 11], n: [2, 3], r: 36, delay: 1.0, dmgK: 0.8, spread: 240, color: '#a89bb8', say: '¡Estalactitas!' },
    marsh:   { every: [8, 12], n: [1, 3], r: 50, delay: 0.9, dmgK: 0.4, spread: 240, stay: 4, sdmg: 0.3, color: '#9b6bd1', say: '¡Burbujas tóxicas!' }
  },

  // 9. Météo locale : en entrant dans une région, `chance` que sa météo arrive, pour `dur` s (ou
  //    jusqu'à ce que tu en sortes). (30/11/2026 : `dur` 900 → 60, elle durait trop.)
  weather: { chance: 0.55, dur: 60, kinds: { forest: 'rain', cave: 'fog', volcano: 'sun', beach: 'rain', tundra: 'snow', marsh: 'fog', ruins: 'sand' } },

  // 10. Minimap : brouillard sur ce que tu n'as pas encore vu (cases de `block` tuiles), et les
  //     coffres à cadenas vus restent marqués tant qu'ils ne sont pas ouverts.
  fog: { block: 6, alpha: 0.35 }
};
