/* ============ events.js — petits événements de partie (données) ============
 * FORK PokéSurvivor ISEN. Moteur : js/systems/event-engine.js. Interrupteur :
 * G.FORK.features.events (js/data/fork-config.js).
 *
 * Les événements d'origine (horde d'un type, heure dorée, Pokémon perdu, Miaouss voleur)
 * restent dans js/systems/events.js et tournent à côté : les deux systèmes ne lancent
 * jamais un événement en même temps (voir cfg.legacyGap).
 *
 * Coop : l'hôte tire l'événement et l'annonce ('xv'), les ennemis lui appartiennent comme
 * d'habitude ; les invités voient la même chose et reçoivent les mêmes récompenses.
 *
 * ---- Réglages généraux (G.EVENT_CFG) ----
 *   first      secondes avant le premier événement de la partie
 *   every      [min, max] secondes entre la fin d'un événement et le tirage du suivant
 *   legacyGap  secondes d'écart avec un événement d'origine (avant comme après)
 *   coopMore   par joueur en plus : × sur le nombre d'ennemis des événements
 *
 * ---- Champs d'un événement (G.EVENT_DEFS) ----
 *   id, enabled         identifiant ; false = ne sort plus
 *   name                nom affiché en haut (clé de traduction en espagnol)
 *   mech                mécanique du moteur : 'gang' (chef à battre, les autres fuient),
 *                       'stampede' (troupeau en ligne droite), 'sleeper' (mini-boss endormi),
 *                       'shop' (marchand), 'egg' (objet à défendre), 'meteor' (zones qui
 *                       tombent), 'dark' (nuit et vagues), 'dance' (cercle de soin),
 *                       'waves' (vagues puis coffre), 'karp' (banc puis surprise)
 *   weight              fréquence relative au tirage
 *   minute              [de, à] : minutes de partie où il peut sortir
 *   biomes              null = partout ; sinon liste d'id de js/data/biomes.js
 *   water               true = il faut de l'eau à moins de 12 cases d'un joueur
 *   cooldown            secondes avant qu'il puisse ressortir
 *   dur                 durée maximale (secondes)
 *   announce            { text, color, sfx } : bannière et son au début
 *   goal                petite ligne sous le nom (ce qu'il faut faire)
 *   win / fail          bannière de fin (réussite / échec)
 *   spawns              groupes d'ennemis : { dex, n: [min, max], formation, dist, behavior,
 *                       role, hp, dmg, spd, xp, scale, at, wave }
 *                         formation  'ring' (autour du joueur, à l'écran) · 'side' (hors de
 *                                    l'écran, d'un côté) · 'front' (devant) · 'water' (sur l'eau)
 *                         hp/dmg/spd/xp  × les stats du palier de la partie à ce moment-là
 *                         role       'chief' = celui qu'il faut battre ; 'minion' = fuit à la fin
 *                         scale      taille du sprite (1 = normale)
 *                         at         secondes après le début (défaut 0)
 *   reward              { coins: [nombre de pièces, valeur], tickets, xp (fraction d'un niveau),
 *                         heal (fraction de vie pour toute l'équipe), berries (baies = soins au
 *                         sol), item (chance d'un objet), spheres, ticket10 (chance),
 *                         hatch (liste de Pokémon : l'un d'eux rejoint la collection) }
 *   rewardMul           × sur toute la récompense (Minuit des spectres : 2)
 *   + champs propres à la mécanique (commentés sur place)
 */
G.EVENT_CFG = {
  first: 50,          // (30/11/2026 : 75 → 50 ; plus d'événements)
  every: [45, 75],    // (30/11/2026 : [70, 110] → [45, 75])
  legacyGap: 25,
  coopMore: 0.35
};

G.EVENT_DEFS = [
  { id: 'meowthGang', enabled: true, name: 'Pandilla de Meowth', mech: 'gang', weight: 1.2, minute: [2, 28], biomes: null,
    cooldown: 300, dur: 45,
    announce: { text: '¡Una pandilla de Meowth te rodea! Derrota a Persian, que lleva el botín', color: '#ffd23f', sfx: 'surge' },
    goal: 'Derrota a Persian', win: '¡Persian ha caído! La pandilla huye y suelta el botín', fail: 'La pandilla se escapa con el botín…',
    spawns: [
      { dex: 52, n: [15, 25], formation: 'ring', dist: 270, behavior: 'chase', role: 'minion', hp: 0.5, dmg: 0.6, spd: 1.05, xp: 0.6 },
      { dex: 53, n: [1, 1], formation: 'ring', dist: 330, behavior: 'runner', role: 'chief', hp: 4, dmg: 1.1, spd: 1.1, xp: 4, scale: 1.4 }
    ],
    reward: { coins: [40, 5], tickets: 2, xp: 0.25, item: 0.15 } },

  { id: 'taurosStampede', enabled: true, name: 'Estampida de Tauros', mech: 'stampede', weight: 1, minute: [3, 28], biomes: null,
    cooldown: 300, dur: 22,
    announce: { text: '¡Estampida de Tauros! Apártate de las nubes de polvo', color: '#e0bf73', sfx: 'quake' },
    goal: 'Esquiva la manada', win: '¡Has aguantado la estampida!',
    // waves : passages du troupeau ; lanes : couloirs par passage ; perLane : Tauros par couloir ;
    // warn : secondes de poussière au sol avant le passage ; speed : px/s ; gap : secondes entre passages.
    waves: 3, lanes: [2, 3], perLane: [3, 4], warn: 1.6, speed: 520, gap: 5.5,
    spawns: [{ dex: 128, behavior: 'rush', role: 'minion', hp: 1.2, dmg: 1.4, spd: 1, xp: 2.2 }],
    reward: { coins: [12, 3], xp: 0.2 } },

  { id: 'beedrillSwarm', enabled: true, name: 'Enjambre de Beedrill', mech: 'gang', weight: 1, minute: [4, 28], biomes: null,
    cooldown: 300, dur: 45,
    announce: { text: '¡Un enjambre de Beedrill te persigue! Derrota a su reina', color: '#f4d65c', sfx: 'surge' },
    goal: 'Derrota a Vespiquen', win: '¡La reina ha caído! Suelta miel que cura', fail: 'El enjambre vuelve a su colmena…',
    spawns: [
      { dex: 15, n: [12, 16], formation: 'side', behavior: 'runner', role: 'minion', hp: 0.45, dmg: 0.55, spd: 1.35, xp: 0.6 },
      { dex: 416, n: [1, 1], formation: 'side', behavior: 'summoner', role: 'chief', hp: 4, dmg: 1, spd: 0.9, xp: 4, scale: 1.4, minion: 15 }
    ],
    reward: { berries: 4, heal: 0.25, xp: 0.25, tickets: 1 } },

  { id: 'snorlax', enabled: true, name: 'Snorlax dormido', mech: 'sleeper', weight: 0.9, minute: [5, 28], biomes: null,
    cooldown: 360, dur: 60,
    announce: { text: 'Un Snorlax duerme cerca. Despiértalo a golpes: lleva muchas bayas', color: '#9fd8ff', sfx: 'confirm' },
    goal: 'Derrota a Snorlax', win: '¡Snorlax ha caído y suelta sus bayas!', fail: 'Snorlax se ha ido rodando…',
    wake: '¡Snorlax se ha despertado!',
    spawns: [{ dex: 143, n: [1, 1], formation: 'front', dist: 330, behavior: 'jumper', role: 'chief', hp: 7, dmg: 1.6, spd: 0.8, xp: 10, scale: 1.8 }],
    reward: { berries: 6, coins: [16, 5], xp: 0.6, item: 0.35, spheres: 1 } },

  { id: 'kecleonShop', enabled: true, name: 'Kecleon ambulante', mech: 'shop', weight: 0.8, minute: [3, 28], biomes: null,
    cooldown: 400, dur: 30,
    announce: { text: '¡Kecleon ha montado su tienda! Pisa un artículo para comprarlo con las monedas de la partida', color: '#7ee07a', sfx: 'buy' },
    goal: 'Compra con tus monedas', win: 'Kecleon recoge su tienda. ¡Hasta la próxima!',
    dex: 352,
    // Articles : prix en pièces de la partie (celles du compteur en haut), une fois par article.
    //   heal : soin (fraction de vie) · item : un objet tenu · sphere : une sphère · reroll : +1 changement de cartes
    stock: [
      { id: 'heal', label: 'Cura', icon: 'berry', price: 25, heal: 0.6 },
      { id: 'sphere', label: 'Esfera', icon: 'bag', price: 30 },
      { id: 'reroll', label: 'Cambio de cartas', icon: 'cards', price: 40 },
      { id: 'item', label: 'Objeto', icon: 'star', price: 90 }
    ],
    reward: {} },

  { id: 'eggDefense', enabled: true, name: 'Defiende el huevo', mech: 'egg', weight: 0.9, minute: [4, 28], biomes: null,
    cooldown: 400, dur: 45,
    announce: { text: '¡Un huevo en peligro! Protégelo hasta que eclosione', color: '#fffaf0', sfx: 'surge' },
    goal: 'Protege el huevo', win: '¡El huevo ha eclosionado!', fail: 'El huevo se ha roto…',
    // eggHit : part de la vie de l'œuf perdue par ennemi collé dessus, toutes les 0,5 s ;
    // every : secondes entre deux vagues ; perWave : ennemis par vague (tirés dans ce qui sort
    // à ce moment de la partie, seulement ceux qui attaquent au contact), qui foncent sur l'œuf.
    eggHit: 0.025, every: 4.5, perWave: [3, 5],
    eggType: 'grass',     // FORK : couleur des taches de l'œuf (sprite pixel des nids : world/tiles.js, PAINT.egg)
    spawns: [],
    reward: { hatch: [172, 173, 174, 175, 236, 238, 239, 240, 298, 360, 406, 433, 438, 439, 440, 446, 447, 458, 147, 246, 371, 443],
              coins: [10, 3], xp: 0.2 } },

  { id: 'miniorShower', enabled: true, name: 'Lluvia de Minior', mech: 'meteor', weight: 1, minute: [3, 28], biomes: null,
    cooldown: 300, dur: 20,
    announce: { text: '¡Lluvia de Minior! Esquiva las marcas: dejan cristales de experiencia', color: '#ff9a5c', sfx: 'quake' },
    goal: 'Recoge los cristales', win: 'La lluvia de Minior ha pasado',
    // every : secondes entre deux chutes ; perDrop : météores par chute ; r : rayon de la zone ;
    // delay : secondes d'alerte au sol ; dmg : × dégâts d'un ennemi du palier ; crystal : × l'XP
    // d'un ennemi du palier laissée par chaque météore.
    every: 0.9, perDrop: [2, 3], r: 46, delay: 1.4, dmg: 1.2, crystal: 3,
    spawns: [],
    reward: { xp: 0.15 } },

  { id: 'ghostMidnight', enabled: true, name: 'Medianoche fantasma', mech: 'dark', weight: 0.9, minute: [6, 28], biomes: null,
    cooldown: 360, dur: 35,
    announce: { text: '¡Medianoche fantasma! Todo se oscurece… y la experiencia vale el doble', color: '#b39bff', sfx: 'rift' },
    goal: 'Aguanta hasta el alba', win: '¡Ya amanece! Premio doble',
    // dark : opacité de la nuit autour du joueur ; light : rayon (px d'écran) qui reste éclairé.
    // Les ennemis de l'événement donnent ×2 d'XP (xp: 2) et la récompense finale est doublée.
    dark: 0.78, light: 190,
    spawns: [
      { dex: 92, n: [6, 8], formation: 'ring', dist: 300, behavior: 'chase', role: 'minion', hp: 0.6, dmg: 0.8, spd: 1, xp: 2, wave: [0, 9, 18, 27] },
      { dex: 93, n: [1, 2], formation: 'ring', dist: 320, behavior: 'ranged', role: 'minion', hp: 1.4, dmg: 1, spd: 1, xp: 3, at: 14 },
      { dex: 94, n: [1, 1], formation: 'ring', dist: 340, behavior: 'beamer', role: 'minion', hp: 2.5, dmg: 1.2, spd: 1, xp: 6, at: 24, scale: 1.3 }
    ],
    rewardMul: 2,
    reward: { coins: [10, 4], tickets: 1, xp: 0.2 } },

  { id: 'clefairyDance', enabled: true, name: 'Baile de Clefairy', mech: 'dance', weight: 0.8, minute: [2, 28], biomes: null,
    cooldown: 300, dur: 22,
    announce: { text: '¡Los Clefairy bailan bajo la luna! Entra en el círculo para curarte', color: '#ff9ec4', sfx: 'heal' },
    goal: 'Entra en el círculo', win: 'Los Clefairy se despiden', fail: 'Los Clefairy se han ido sin bailar contigo…',
    blessText: '¡Bendición lunar!',
    // dist : distance du cercle ; r : rayon de départ (rétrécit jusqu'à rMin) ; heal : fraction
    // de vie par seconde dedans ; bless : secondes dedans pour la bénédiction (récompense) ;
    // dancers : Clefairy qui dansent autour.
    dex: 35, dist: 360, r: 120, rMin: 50, heal: 0.06, bless: 3, dancers: 5,
    reward: { xp: 0.3, coins: [8, 3] } },

  { id: 'rocketAmbush', enabled: true, name: 'Emboscada Rocket', mech: 'waves', weight: 1, minute: [5, 28], biomes: null,
    cooldown: 360, dur: 55,
    announce: { text: '¡Emboscada del Team Rocket! Aguanta sus oleadas', color: '#ff5f6d', sfx: 'surge' },
    goal: 'Derrota a los Rocket', win: '¡El Team Rocket sale volando! Ha dejado un cofre', fail: 'El Team Rocket se retira…',
    // badge : marque « R » au-dessus de ses ennemis ; wave : secondes de départ de chaque vague.
    badge: 'R',
    spawns: [
      { dex: 23, n: [3, 4], formation: 'side', behavior: 'chase', role: 'minion', hp: 1, dmg: 1, spd: 1.1, xp: 1.5, wave: [0, 15, 30] },
      { dex: 109, n: [2, 3], formation: 'side', behavior: 'zoner', role: 'minion', hp: 1.2, dmg: 1, spd: 0.9, xp: 1.5, wave: [0, 15, 30] },
      { dex: 52, n: [2, 3], formation: 'side', behavior: 'fan', role: 'minion', hp: 1, dmg: 0.9, spd: 1.1, xp: 1.5, wave: [5, 20, 35] },
      { dex: 24, n: [1, 1], formation: 'side', behavior: 'charger', role: 'minion', hp: 3, dmg: 1.3, spd: 1, xp: 4, at: 30, scale: 1.3 },
      { dex: 110, n: [1, 1], formation: 'side', behavior: 'zoner', role: 'minion', hp: 3, dmg: 1.3, spd: 0.9, xp: 4, at: 30, scale: 1.3 }
    ],
    reward: { chest: true, coins: [20, 5], tickets: 2, ticket10: 0.25, item: 0.4, spheres: 1, xp: 0.3 } },

  { id: 'magikarpSplash', enabled: true, name: 'Banco de Magikarp', mech: 'karp', weight: 1.2, minute: [2, 28], biomes: null, water: true,
    cooldown: 300, dur: 45,
    announce: { text: '¡Un banco de Magikarp salta del agua!', color: '#ff8a5f', sfx: 'surge' },
    goal: 'Derrota a Gyarados', win: '¡Gyarados ha caído!', fail: 'Gyarados vuelve al fondo del agua…',
    surprise: '¡Gyarados ha salido del agua!',
    // after : Gyarados surgit quand cette part des Magikarp est battue, ou au plus tard à `latest` s.
    after: 0.6, latest: 14,
    spawns: [
      { dex: 129, n: [12, 16], formation: 'water', behavior: 'chase', role: 'minion', hp: 0.4, dmg: 0.3, spd: 0.7, xp: 1.2 },
      { dex: 130, n: [1, 1], formation: 'water', behavior: 'beamer', role: 'chief', hp: 6, dmg: 1.4, spd: 1, xp: 8, scale: 1.3, surprise: true }
    ],
    reward: { coins: [30, 5], tickets: 2, item: 0.3, xp: 0.4 } }
];
