/* ============ biomes.js — les biomes de la carte (données) ============
 * FORK PokéSurvivor ISEN. La carte est découpée en RÉGIONS (cellules de Voronoï
 * de ~CELL tuiles, tirées avec la seed) ; chaque région a un biome. Le temps reste
 * l'axe de difficulté (paliers d'ennemis, boss, Arceus) : le biome change le décor,
 * le terrain, les Pokémon qu'on croise, la météo et la musique.
 *
 * Mode (G.FORK.features.biomes.mode) :
 *   'spatial'   régions sur la carte (nouveau)
 *   'rotation'  comme le jeu d'origine : toute la carte change de palette toutes
 *               les 4 min (seuls les biomes avec rotation: true, puis les arènes)
 *
 * Champs d'un biome :
 *   id, name        nom (clé de traduction en espagnol, voir lang-en.js / lang-updates.js)
 *   enabled         false = n'apparaît plus sur la carte
 *   weight          fréquence relative des régions de ce biome
 *   start           la région du départ (0, 0) est de ce biome
 *   rotation        fait partie de la rotation du mode 'rotation' (jeu d'origine)
 *   palette         palette complète (les 3 biomes d'origine, recopiés tels quels)
 *   theme           OU palette compacte, étendue par tiles.js comme celle des arènes :
 *                   floor, wall, liq, foam, prop ('tree'|'crystal'|'dead'), leaf, trunk,
 *                   flowers[3], grass, rock
 *   liquid          'water' (ralentit) · 'swamp' (ralentit plus) · 'lava' (brûle) ·
 *                   'poison' · 'spark' · 'ice' (glissade) — effets dans world.js (LIQ)
 *   terrain         { liquid, wall } : part de terrain en liquide / en rochers
 *                   (0,23 et 0,27 dans le jeu d'origine ; plus haut = plus) ;
 *                   style 'blocks' (pâtés de maisons) ou 'pillars' (colonnes), voir world.js ;
 *                   river (×) largeur de ses rivières, paths (×) de ses chemins (0 = aucun),
 *                   voir BIOME_CFG.river / path
 *   props           multiplicateurs de densité { tree, rock, grass } (1 = comme l'origine)
 *   weather         poids de chaque météo quand une météo arrive (weather.js)
 *   music           piste de data/music.js : forest · cave · volcano · village
 *   types           affinités : × sur la chance d'apparition des Pokémon de ce type
 *                   (seulement parmi ceux que la partie a déjà tirés pour ce palier)
 *   decor           petits décors cuits dans le sol (aucune collision, rien à dessiner en plus) :
 *                   { sorte: chance par case } ; sortes dans G.DECOR_KINDS plus bas
 *   cover           décors hauts posés comme les arbres : { sorte: chance par case libre } ;
 *                   buisson (ne bloque pas), souche, stalagmite, obsidienne, pic de glace,
 *                   épave, réverbère, caisse (se casse), statue Zarbi, colonne (bloquent)
 *                   Interrupteur des deux : G.FORK.features.decor.
 */
G.BIOME_CFG = {
  // taille moyenne d'une région, en tuiles (1 tuile = 32 px ; l'écran ≈ 40 tuiles)
  // (30/11/2026 : 56 → 96, des biomes bien plus grands)
  CELL: 96,
  BORDER: 3,         // largeur (tuiles) du fondu tramé entre deux biomes
  INSIDE: 2,         // il faut être à N tuiles dans un biome pour qu'il soit annoncé
  START_SAFE: 20,    // rayon (tuiles) autour du départ toujours dans le biome de départ
  // Eau et chemins (FORK, 30/11/2026), en mode régions (world.js : terrainRaw, pathK) :
  //   lake   échelle du bruit des lacs (le jeu d'origine : 13 ; plus grand = lacs plus grands)
  //   river  rivières qui serpentent : `scale` (longueur des méandres), `width` (× terrain.river du biome)
  //   path   chemins de terre sans arbres ni rochers : idem, × terrain.paths du biome
  lake: 22,
  river: { scale: 70, width: 0.013 },
  path: { scale: 46, width: 0.03 }
};

/** FORK : petits décors cuits dans le sol (dessin : js/world/tiles.js, DECOR).
 *   on: 'liquid' = sur l'eau ou le marais (nénuphar) ; patch: true = pousse en touffes. */
G.DECOR_KINDS = {
  flower: { patch: true }, mushroom: { patch: true }, glowshroom: { patch: true }, leaves: { patch: true },
  pebbles: {}, shell: {}, starfish: {}, bone: {}, skull: {}, vent: {}, crystalshard: { patch: true },
  reeds: { patch: true }, rubble: { patch: true }, manhole: {}, lilypad: { on: 'liquid', patch: true }
};

G.BIOME_DEFS = [
  { id: 'forest', name: 'Bosque Umbrío', enabled: true, weight: 1.2, start: true, rotation: true, liquid: 'water',
    palette: {
      floor: ['#3e7a39', '#44813d', '#397134'], dirt: ['#7d6742', '#735e3b', '#86704a'],
      speck: '#2f5f2b', light: '#5f9d50', flowers: ['#f4d65c', '#f39ac0', '#eef2ff'],
      wallTop: ['#5d6e49', '#677a50', '#566544'], wallLight: '#88a06e', wallEdge: '#26301f',
      wallFace: ['#3e4934', '#363f2d'], wallFaceDark: '#232a1d',
      liq: '#3b7fc6', liqDeep: '#2c64a6', foam: '#b3defa', shore: '#2b5b2a',
      prop: 'tree', leaf: ['#235a2b', '#2f7535', '#45943f', '#64b252'], trunk: ['#5b3b22', '#7a5130'],
      rock: ['#5e6670', '#7f8893', '#a1aab4'], grass: ['#2f6b2c', '#4c9a3f', '#7cc45a'] },
    terrain: { liquid: 0.2, wall: 0.18, river: 1, paths: 1 }, props: { tree: 4, rock: 0.8, grass: 1.2 },   // (forêt dense, rivières, chemins)
    weather: { rain: 3, fog: 2, sun: 1.5, snow: 0.5, sand: 0.5 }, music: 'forest',
    types: { grass: 2, bug: 2, normal: 1.3, flying: 1.3 },
    decor: { flower: 0.1, mushroom: 0.015, leaves: 0.03, pebbles: 0.012, lilypad: 0.08 }, cover: { bush: 0.01, stump: 0.004 } },

  { id: 'cave', name: 'Cueva Cristal', enabled: true, weight: 1, rotation: true, liquid: 'water',
    palette: {
      floor: ['#4d5778', '#535e81', '#47506f'], dirt: ['#3c4462', '#424a69', '#37405b'],
      speck: '#3b4363', light: '#6a78a4', flowers: ['#8fe3ff', '#c9a6ff', '#7ef0d0'],
      wallTop: ['#5f5089', '#695996', '#56497d'], wallLight: '#a08ddc', wallEdge: '#1f1934',
      wallFace: ['#3f3463', '#382e59'], wallFaceDark: '#221c3a',
      liq: '#2a9cab', liqDeep: '#1d7c8a', foam: '#aaf4f7', shore: '#33405e',
      prop: 'crystal', leaf: ['#5ad1e8', '#8fe7f5', '#c8f7ff', '#ffffff'], trunk: ['#3a4a78', '#4e64a0'],
      rock: ['#555d79', '#737c9c', '#959fc0'], grass: ['#3d5c8a', '#5a86c0', '#8ab8ee'] },
    terrain: { liquid: 0.23, wall: 0.27, river: 0.6, paths: 0.6 }, props: { tree: 1, rock: 1, grass: 1 },
    weather: { fog: 3, snow: 2.5, rain: 1, sand: 1 }, music: 'cave',
    types: { rock: 2, ground: 1.6, steel: 1.6, ghost: 1.4, dark: 1.4, poison: 1.3 },
    decor: { glowshroom: 0.025, crystalshard: 0.025, pebbles: 0.025 }, cover: { stalagmite: 0.008 } },

  { id: 'volcano', name: 'Volcán Ceniza', enabled: true, weight: 0.9, rotation: true, liquid: 'lava',
    palette: {
      floor: ['#5b4537', '#644c3c', '#533f32'], dirt: ['#403530', '#473b34', '#392f2b'],
      speck: '#47362b', light: '#806452', flowers: ['#ff8d3d', '#ffc45e', '#e06a4a'],
      wallTop: ['#3c3634', '#443d3a', '#35302e'], wallLight: '#625752', wallEdge: '#141110',
      wallFace: ['#2b2624', '#25201f'], wallFaceDark: '#151211',
      liq: '#e45a1f', liqDeep: '#b9401a', foam: '#ffd46a', shore: '#3a2a22',
      prop: 'dead', leaf: ['#4a3a30', '#5e4a3c', '#6f5a49', '#806a58'], trunk: ['#3a2e27', '#52423a'],
      rock: ['#4e4642', '#6a605b', '#877c76'], grass: ['#6b4a2a', '#94693a', '#c4914e'] },
    terrain: { liquid: 0.23, wall: 0.27, river: 0.6 }, props: { tree: 1, rock: 1, grass: 1 },   // (rivières de lave)
    weather: { sun: 3, sand: 3, fog: 1 }, music: 'volcano',
    types: { fire: 2.4, rock: 1.6, ground: 1.4, dragon: 1.3 },
    decor: { bone: 0.015, skull: 0.006, vent: 0.02, pebbles: 0.02 }, cover: { obsidian: 0.007 } },

  // ---- nouveaux biomes du fork ----
  { id: 'beach', name: 'Playa Coral', enabled: true, weight: 1, liquid: 'water',
    theme: { floor: '#d8c48a', wall: '#a8946a', liq: '#2f9be0', foam: '#e8fbff', prop: 'tree',
             leaf: '#3faa58', trunk: '#8a6a3a', flowers: ['#ff9ec4', '#ffffff', '#ffd23f'], grass: '#8fbf5a', rock: '#b8b0a0' },
    terrain: { liquid: 0.42, wall: 0.12, river: 0.5 }, props: { tree: 0.5, rock: 0.7, grass: 0.4 },
    weather: { sun: 3, rain: 2, fog: 0.5 }, music: 'forest',
    types: { water: 2.6, flying: 1.6, normal: 1.2, ice: 0.6, fire: 0.6 },
    decor: { shell: 0.05, starfish: 0.02, pebbles: 0.012 }, cover: { wreck: 0.0015, bush: 0.004 } },

  { id: 'tundra', name: 'Tundra Helada', enabled: true, weight: 0.9, liquid: 'ice',
    theme: { floor: '#c8dbe8', wall: '#8aa6c0', liq: '#a8dcf2', foam: '#ffffff', prop: 'crystal',
             leaf: '#d8f4ff', trunk: '#6a86a8', flowers: ['#ffffff', '#bfe8ff', '#e0d0ff'], grass: '#9fc0d0', rock: '#8a9aaa' },
    terrain: { liquid: 0.30, wall: 0.24, river: 0.7, paths: 0.5 }, props: { tree: 0.6, rock: 1.2, grass: 0.5 },
    weather: { snow: 4, fog: 1.5, sun: 0.3 }, music: 'cave',
    types: { ice: 2.6, water: 1.3, steel: 1.2, fire: 0.5, grass: 0.6 },
    decor: { crystalshard: 0.035, pebbles: 0.015 }, cover: { icespike: 0.007 } },

  { id: 'city', name: 'Ciudad Gris', enabled: true, weight: 0.8, liquid: 'water',
    theme: { floor: '#7d7f86', wall: '#5a5560', liq: '#4f8fd0', foam: '#cfe8ff', prop: 'tree',
             leaf: '#4f8a4a', trunk: '#5b4632', flowers: ['#ffd23f', '#ff8a8a', '#ffffff'], grass: '#6a8a5a', rock: '#9a9aa2' },
    terrain: { liquid: 0.06, wall: 0.08, style: 'blocks', period: [13, 11], size: [7, 5], chance: 0.55, river: 0.5 },   // (canaux)
    props: { tree: 0.35, rock: 0.6, grass: 0.3 },
    weather: { rain: 3, fog: 2, sun: 1 }, music: 'village',
    types: { electric: 2.2, steel: 1.8, poison: 1.5, normal: 1.5, psychic: 1.3, dark: 1.3 },
    decor: { manhole: 0.01, flower: 0.02, pebbles: 0.015 }, cover: { lamppost: 0.006, crate: 0.005 } },

  { id: 'marsh', name: 'Marisma Brumosa', enabled: true, weight: 0.9, liquid: 'swamp',
    theme: { floor: '#4f6a3e', wall: '#4a5038', liq: '#55703a', foam: '#a6c46a', prop: 'dead',
             leaf: '#5f7a42', trunk: '#4a3a2a', flowers: ['#c9f06a', '#e0a6ff', '#ffffff'], grass: '#5f8a3a', rock: '#6a7060' },
    terrain: { liquid: 0.36, wall: 0.10, river: 1.3, paths: 0.6 }, props: { tree: 1.2, rock: 0.6, grass: 1.8 },
    weather: { fog: 4, rain: 3 }, music: 'forest',
    types: { poison: 2.4, water: 1.6, bug: 1.6, grass: 1.4, ghost: 1.3 },
    decor: { reeds: 0.05, mushroom: 0.02, lilypad: 0.2 }, cover: { stump: 0.006, bush: 0.006 } },

  { id: 'ruins', name: 'Ruinas Antiguas', enabled: true, weight: 0.8, liquid: 'water',
    theme: { floor: '#9a8a6a', wall: '#6e6250', liq: '#4f8fd0', foam: '#d0ecff', prop: 'dead',
             leaf: '#7a8a5a', trunk: '#5e4a36', flowers: ['#ffd23f', '#e0c08a', '#ffffff'], grass: '#8a9a5a', rock: '#8a7f6a' },
    terrain: { liquid: 0.08, wall: 0.14, style: 'pillars', chance: 0.07, river: 0.4, paths: 1.2 }, props: { tree: 0.4, rock: 1.6, grass: 0.8 },   // (vieilles routes)
    weather: { sand: 3, sun: 2, fog: 1.5 }, music: 'cave',
    types: { psychic: 2.2, ghost: 2, rock: 1.6, ground: 1.4, dragon: 1.3 },
    decor: { rubble: 0.05, bone: 0.008, flower: 0.02 }, cover: { statue: 0.004, pillar: 0.005 } }
];

/* ---- Arènes des failles (FORK) ----
 * Interrupteur : G.FORK.features.bigArenas (false = l'arène d'origine, 11 cases de rayon, sans décor).
 * Le terrain de chaque arène (palette, liquide, flaques, colonnes 2×2, météo) reste dans
 * G.Tiles.ARENA_THEMES (js/world/tiles.js) ; ici : la taille et le décor posé dessus.
 *   r        rayon en cases (1 case = 32 px ; l'écran fait ~40 cases de large)
 *   cover    décor qui sert de couvert (bloque les déplacements et les tirs) :
 *            'pillar' colonne · 'crystal' cristaux · 'rock' rocher (se casse) · 'tree' arbre
 *   coverD   part des carrés de 3×3 cases qui reçoivent un couvert
 *   grass    densité d'herbes hautes (ne bloquent pas)
 *   traps    pièges d'arène (0 à 2) ; trap : 0 poison · 1 glu · 2 explosion (sinon au hasard)
 * Les arènes du duel (js/data/duel.js) et d'Arceus (systems/judgment.js) ne changent pas.
 */
G.ARENA_CFG = {
  r: 20,             // rayon par défaut
  rMul: 1.3,         // FORK (01/12/2026) : × le rayon de chaque arène ci-dessous (plus de place pour esquiver et se cacher)
  riftEvery: [150, 150],   // FORK (01/12/2026) : secondes entre deux failles (tiré entre les deux), depuis la fin de la précédente
  riftNear: 1600,          // FORK : la faille s'ouvre près d'un joueur à moins de ça (px) de l'hôte (coop)
  spawnK: 0.3,       // les joueurs arrivent à r × spawnK cases au sud du centre, le légendaire autant au nord
  safe: 3.5,         // rayon (cases) toujours libre au centre (et autour des points d'arrivée : 3)
  types: {
    normal:   { r: 20, cover: 'pillar',  coverD: 0.22, grass: 0.06, traps: 1 },
    fire:     { r: 20, cover: 'rock',    coverD: 0.22, traps: 2, trap: 2 },
    water:    { r: 22, cover: 'crystal', coverD: 0.18, traps: 1, trap: 1 },
    grass:    { r: 22, cover: 'tree',    coverD: 0.26, grass: 0.14, traps: 2, trap: 1 },
    electric: { r: 19, cover: 'pillar',  coverD: 0.22, traps: 2, trap: 2 },
    ice:      { r: 21, cover: 'crystal', coverD: 0.2, traps: 1, trap: 1 },
    fighting: { r: 18, cover: 'pillar',  coverD: 0.26, traps: 1 },
    poison:   { r: 21, cover: 'rock',    coverD: 0.18, grass: 0.04, traps: 2, trap: 0 },
    ground:   { r: 22, cover: 'rock',    coverD: 0.26, traps: 1, trap: 2 },
    flying:   { r: 24, cover: 'pillar',  coverD: 0.14, grass: 0.05, traps: 0 },
    psychic:  { r: 19, cover: 'crystal', coverD: 0.22, traps: 1 },
    bug:      { r: 22, cover: 'tree',    coverD: 0.22, grass: 0.14, traps: 2, trap: 1 },
    rock:     { r: 20, cover: 'rock',    coverD: 0.3, traps: 1, trap: 2 },
    ghost:    { r: 21, cover: 'pillar',  coverD: 0.2, grass: 0.04, traps: 1, trap: 0 },
    dragon:   { r: 23, cover: 'crystal', coverD: 0.18, traps: 1, trap: 2 },
    dark:     { r: 19, cover: 'pillar',  coverD: 0.24, traps: 2 },
    steel:    { r: 19, cover: 'pillar',  coverD: 0.26, traps: 1, trap: 2 },
    fairy:    { r: 21, cover: 'crystal', coverD: 0.18, grass: 0.1, traps: 1, trap: 1 },
    // FORK : donjons secrets (systems/landmarks.js) : grotte plus petite, cristaux pour se cacher.
    cave:     { r: 17, cover: 'crystal', coverD: 0.26, traps: 1, trap: 0 }
  }
};

// FORK : arènes programmées (js/systems/rift.js ; interrupteur G.FORK.features.arenaEvents).
// À la minute `at`, tout le groupe est aspiré dans une arène contre `dex`, sans portail
// (si une faille est en cours à ce moment-là, juste après). Aucune faille ne s'ouvre dans
// les `calm` s d'avant. C'est un légendaire de faille : combat en trois temps avec recharges
// (js/data/boss-patterns.js : cfg.phases), vie et dégâts de riftBoss (js/data/difficulty.js).
//   type   thème de l'arène (ARENA_THEMES dans js/world/tiles.js)
//   hp     × sa vie de légendaire de faille ; time  secondes pour le battre
//   flash  couleur de l'écran à l'aspiration
//   say    annonce de l'aspiration ; boss  annonce à son arrivée ({x} = son nom)
//   loot   en plus du butin d'un légendaire : t10 tickets ×10, tL Tickets Légendaires
//   name   son nom pendant le combat (clé de traduction) ; scale  × sa taille de boss (Dynamax)
//   dmg    × ses dégâts (contact et tirs) ; mega  ses méga-attaques en plus des autres
//          (js/data/boss-patterns.js : lib, avec `mega: true`) ; aura  couleur de son aura
// La Sentence d'Arceus (minute 30) reste dans js/systems/judgment.js.
G.ARENA_EVENTS = [
  // Éthernatos Infinimax (30/11/2026 : « beaucoup plus puissant, avec des méga-attaques »).
  { id: 'eternatus', at: 20 * 60, dex: 890, type: 'poison', hp: 2.5, dmg: 1.4, scale: 2, time: 240, calm: 120, flash: '#ff2a55',
    name: 'Eternatus Dinamax Infinito', aura: '#ff2a55',
    mega: ['dynacannon', 'storm', 'implode', 'eternabeam'],
    say: '¡El cielo se tiñe de rojo… Eternatus os arrastra a su guarida!', boss: '¡{x} despierta!',
    loot: { t10: 2, tL: 2 } }
];
