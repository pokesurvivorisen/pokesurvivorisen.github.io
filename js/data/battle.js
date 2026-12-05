/* ============ battle.js — Combat au tour par tour (valeurs) ============
 * FORK PokéSurvivor ISEN. Le combat des consoles portables : 4 attaques, équipes de 1 à 6,
 * tout le monde au niveau 50, vraie formule des dégâts, vraie table des types, statuts,
 * changements de stats, talents, objets tenus, météo et un Sac d'objets. Contre un bot (seul
 * dans la salle) ou contre un ami (à deux). Se choisit dans la salle (« Jouer » du menu) ;
 * l'équipe se prépare aussi depuis le bouton « Équipe de combat » du menu principal.
 *
 * Stats de base, valeurs des attaques, noms et textes : js/data/battle-dex.js (généré depuis
 * PokeAPI par tools/fetch_battle.py, qui lit ici les listes `extra` et `held`).
 * Moteur : js/systems/battle.js · écran : js/ui/battle-ui.js.
 * Les règles suivent celles de la 4ᵉ génération (Diamant / Perle / Platine) quand elles
 * ont changé depuis (critique ×2, brûlure 1/8, piège 1/16...), avec la table des types
 * moderne (le type Fée existe dans le jeu).
 */
G.BATTLE = {
  level: 50,              // niveau de tous les Pokémon (comme les combats en ligne sur console)
  teamMax: 6,             // Pokémon par équipe, au plus
  movesMax: 4,            // attaques par Pokémon
  iv: 31,                 // « gènes » (0-31) : 31 partout, pour que ce soit égal
  ev: 0,                  // points d'entraînement par stat (0-252) : aucun
  natures: true,          // la nature de chaque Pokémon de ton compte compte (+10 % / −10 %)
  abilities: true,        // le talent de chaque Pokémon de ton compte (celui de la Cápsula, sinon le sien)

  // ---------------- formule des dégâts ----------------
  stab: 1.5,              // attaque du même type que le lanceur
  random: [85, 100],      // les dégâts × un nombre au hasard entre 85 et 100 %
  critMul: 2,             // coup critique (×1,5 depuis la 6ᵉ génération)
  critChance: [1 / 16, 1 / 8, 1 / 4, 1 / 3, 1 / 2],   // par cran de critique (attaques « taux élevé » : +1)
  burnAtk: 0.5,           // un Pokémon brûlé fait moitié moins de dégâts physiques
  // Crans de stats (−6 à +6) : ×(2 + n) / 2 en positif, ×2 / (2 − n) en négatif.
  // Précision et esquive : ×(3 + n) / 3 et ×3 / (3 − n).
  stageMax: 6,

  // ---------------- statuts ----------------
  burn: 1 / 8,            // PV perdus par tour, brûlure
  poison: 1 / 8,          // poison
  toxic: 1 / 16,          // poison grave : 1/16, puis 2/16, 3/16... (remis à 1/16 en changeant)
  paraSpeed: 0.25,        // vitesse d'un Pokémon paralysé
  paraSkip: 0.25,         // chance qu'il ne puisse pas attaquer
  sleep: [1, 3],          // tours de sommeil (au hasard entre les deux)
  rest: 2,                // Repos : tours endormi
  thaw: 0.2,              // chance de dégeler chaque tour
  confSelf: 0.5,          // chance de se blesser quand il est confus
  confPower: 40,          // puissance du coup qu'il se donne
  confTurns: [2, 5],      // tours de confusion
  trap: 1 / 16,           // PV perdus par tour, pris dans un piège (Danse Flamme, Siphon...)
  trapTurns: [4, 5],
  ring: 1 / 16,           // Anneau Hydro : PV rendus par tour
  seed: 1 / 8,            // Vampigraine : PV volés par tour
  taunt: 3,               // Provoc : tours sans attaque de statut
  protect: 0.5,           // Abri / Détection : chance gardée à chaque usage de suite (1, ½, ¼...)
  sub: 1 / 4,             // Clonage : coûte (et protège avec) un quart des PV max
  struggle: 50,           // Lutte (plus de PP) : puissance, et 1/4 des PV max de contrecoup
  spikes: [0, 1 / 8, 1 / 6, 1 / 4],             // Picots : PV perdus en arrivant, selon les couches (3 au plus)
  toxicSpikesMax: 2,                            // Pics Toxik : 1 couche = poison, 2 = poison grave
  rocks: 1 / 8,                                 // Piège de Roc : 1/8 × l'efficacité du type Roche
  // Immunités de type aux statuts.
  immune: { brn: ['fire'], par: ['electric'], psn: ['poison', 'steel'], tox: ['poison', 'steel'], frz: ['ice'] },

  // ---------------- météo ----------------
  // turns : tours (rock : avec la roche qui va avec) · mul : dégâts par type · dmg : PV perdus
  // par tour, sauf les types de `safe` · spd : Déf. Spé. ×1,5 pour ce type (tempête de sable)
  weather: {
    rain: { turns: 5, rock: 8, mul: { water: 1.5, fire: 0.5 }, icon: 'wrain' },
    sun:  { turns: 5, rock: 8, mul: { fire: 1.5, water: 0.5 }, icon: 'wsun' },
    sand: { turns: 5, rock: 8, dmg: 1 / 16, safe: ['rock', 'ground', 'steel'], spd: 'rock', icon: 'wsand' },
    hail: { turns: 5, rock: 8, dmg: 1 / 16, safe: ['ice'], icon: 'wsnow' }
  },

  // ---------------- Sac ----------------
  // Le même Sac pour chaque joueur, à chaque combat (rien n'est acheté ni perdu).
  // Utiliser un objet prend le tour, mais passe avant les attaques.
  //   n       combien le Sac en contient au début du combat
  //   pocket  la poche du Sac où il se range (voir `pockets`)
  //   heal    PV rendus (999 : tous) · cure  soigne le statut (true : tous, et la confusion ;
  //           une liste : seulement ceux-là) · revive  part des PV rendus à un K.O.
  //   pp      PP rendus à chaque attaque (999 : tous)
  //   boost   crans de stats gagnés · dire  crans de critique gagnés (les deux : Pokémon au
  //           combat seulement, perdus quand il sort, comme sur DS)
  //   desc    texte du Sac (sinon tiré de l'effet)
  // Icônes : G.Icons.UI['it-<id>'], dessinées dans js/ui/bag-art.js.
  // Le Sac est le même pour le bot : chaque objet en plus rallonge un peu les combats.
  bag: [
    // Soins des PV (Potions et boissons, valeurs de la 4ᵉ génération)
    { id: 'potion',        n: 2, pocket: 'hp', icon: 'it-potion',       heal: 20 },
    { id: 'super-potion',  n: 2, pocket: 'hp', icon: 'it-super-potion', heal: 50 },
    { id: 'hyper-potion',  n: 1, pocket: 'hp', icon: 'it-hyper-potion', heal: 200 },
    { id: 'max-potion',    n: 1, pocket: 'hp', icon: 'it-max-potion',   heal: 999 },
    { id: 'full-restore',  n: 1, pocket: 'hp', icon: 'it-full-restore', heal: 999, cure: true },
    { id: 'fresh-water',   n: 1, pocket: 'hp', icon: 'it-fresh-water',  heal: 50 },
    { id: 'soda-pop',      n: 1, pocket: 'hp', icon: 'it-soda-pop',     heal: 60 },
    { id: 'lemonade',      n: 1, pocket: 'hp', icon: 'it-lemonade',     heal: 80 },
    { id: 'moomoo-milk',   n: 1, pocket: 'hp', icon: 'it-moomoo-milk',  heal: 100 },
    // Soins des statuts
    { id: 'antidote',      n: 1, pocket: 'st', icon: 'it-antidote',      cure: ['psn', 'tox'], desc: 'Cura el envenenamiento.' },
    { id: 'paralyze-heal', n: 1, pocket: 'st', icon: 'it-paralyze-heal', cure: ['par'], desc: 'Cura la parálisis.' },
    { id: 'burn-heal',     n: 1, pocket: 'st', icon: 'it-burn-heal',     cure: ['brn'], desc: 'Cura las quemaduras.' },
    { id: 'ice-heal',      n: 1, pocket: 'st', icon: 'it-ice-heal',      cure: ['frz'], desc: 'Descongela a un Pokémon.' },
    { id: 'awakening',     n: 1, pocket: 'st', icon: 'it-awakening',     cure: ['slp'], desc: 'Despierta a un Pokémon dormido.' },
    { id: 'full-heal',     n: 2, pocket: 'st', icon: 'it-full-heal',     cure: true },
    // Rappels et PP
    { id: 'revive',        n: 1, pocket: 'ko', icon: 'it-revive',     revive: 0.5 },
    { id: 'max-revive',    n: 1, pocket: 'ko', icon: 'it-max-revive', revive: 1, desc: 'Reanima a un Pokémon debilitado con todos sus PS.' },
    { id: 'elixir',        n: 1, pocket: 'ko', icon: 'it-elixir',     pp: 10,  desc: 'Restaura 10 PP de cada movimiento.' },
    { id: 'max-elixir',    n: 1, pocket: 'ko', icon: 'it-max-elixir', pp: 999, desc: 'Restaura todos los PP de cada movimiento.' },
    // Objets de combat (+1 cran, comme sur DS)
    { id: 'x-attack',      n: 1, pocket: 'x', icon: 'it-x-attack',   boost: { atk: 1 }, desc: 'Sube el Ataque del Pokémon en combate.' },
    { id: 'x-defense',     n: 1, pocket: 'x', icon: 'it-x-defense',  boost: { def: 1 }, desc: 'Sube la Defensa del Pokémon en combate.' },
    { id: 'x-sp-atk',      n: 1, pocket: 'x', icon: 'it-x-sp-atk',   boost: { spa: 1 }, desc: 'Sube el Ataque Especial del Pokémon en combate.' },
    { id: 'x-sp-def',      n: 1, pocket: 'x', icon: 'it-x-sp-def',   boost: { spd: 1 }, desc: 'Sube la Defensa Especial del Pokémon en combate.' },
    { id: 'x-speed',       n: 1, pocket: 'x', icon: 'it-x-speed',    boost: { spe: 1 }, desc: 'Sube la Velocidad del Pokémon en combate.' },
    { id: 'x-accuracy',    n: 1, pocket: 'x', icon: 'it-x-accuracy', boost: { acc: 1 }, desc: 'Sube la Precisión del Pokémon en combate.' },
    { id: 'dire-hit',      n: 1, pocket: 'x', icon: 'it-dire-hit',   dire: 2, desc: 'Aumenta mucho la probabilidad de asestar golpes críticos.' }
  ],
  // Poches du Sac, dans l'ordre des onglets : [id, nom, icône].
  pockets: [['hp', 'Curación', 'it-potion'], ['st', 'Estados', 'it-full-heal'], ['ko', 'Revivir y PP', 'it-revive'], ['x', 'Combate', 'it-x-attack']],
  itemNames: {
    'potion': 'Poción', 'super-potion': 'Superpoción', 'hyper-potion': 'Hiperpoción',
    'max-potion': 'Poción Máxima', 'full-restore': 'Restaurar Todo', 'fresh-water': 'Agua Fresca',
    'soda-pop': 'Refresco', 'lemonade': 'Limonada', 'moomoo-milk': 'Leche Mu-mu',
    'antidote': 'Antídoto', 'paralyze-heal': 'Antiparaliz', 'burn-heal': 'Antiquemar',
    'ice-heal': 'Antihielo', 'awakening': 'Despertar', 'full-heal': 'Cura Total',
    'revive': 'Revivir', 'max-revive': 'Revivir Máximo', 'elixir': 'Elixir', 'max-elixir': 'Elixir Máximo',
    'x-attack': 'Ataque X', 'x-defense': 'Defensa X', 'x-sp-atk': 'Ataque Esp. X', 'x-sp-def': 'Defensa Esp. X',
    'x-speed': 'Velocidad X', 'x-accuracy': 'Precisión X', 'dire-hit': 'Directo'
  },

  // ---------------- objets tenus (un par Pokémon, choisi dans l'équipe) ----------------
  // Noms et textes : G.BATTLE_TEXT.items (battle-dex.js). Effets :
  //   heal      PV rendus à la fin du tour (poison : seulement aux types Poison, les autres en perdent `hurt`)
  //   choice    ×1,5 à cette stat, mais il ne peut plus changer d'attaque tant qu'il reste
  //   orb       ×`orb` aux dégâts, `recoil` de ses PV max perdus à chaque attaque
  //   superMul  ×N aux coups super efficaces · phys / spec : ×N aux attaques physiques / spéciales
  //   sash      un coup qui le mettrait K.O. alors qu'il a tous ses PV lui en laisse 1 (une fois)
  //   quick     chance de passer avant les autres de la même priorité
  //   bell      rend cette part des dégâts faits · helmet : PV max retirés à qui le touche au contact
  //   vest      Déf. Spé. ×1,5, mais plus d'attaques de statut
  //   berry     se mange sous `at` de ses PV et en rend `heal` · lum : soigne un statut (une fois)
  //   status    lui donne ce statut à la fin du tour (Orbe Flamme / Toxique)
  //   policy    +2 Atq. et Atq. Spé. quand un coup super efficace le touche (une fois)
  //   balloon   immunisé au type Sol jusqu'au premier coup reçu · crit : +1 cran de critique
  //   rock      la météo qu'il lance dure plus longtemps · type : ×`mul` aux attaques de ce type
  held: [
    { id: 'leftovers',      icon: 'leftovers',   heal: 1 / 16 },
    { id: 'black-sludge',   icon: 'leftovers',   heal: 1 / 16, poison: true, hurt: 1 / 8 },
    { id: 'choice-band',    icon: 'choiceband',  choice: 'atk' },
    { id: 'choice-specs',   icon: 'choiceband',  choice: 'spa' },
    { id: 'choice-scarf',   icon: 'choicescarf', choice: 'spe' },
    { id: 'life-orb',       icon: 'lifeorb',     orb: 1.3, recoil: 1 / 10 },
    { id: 'expert-belt',    icon: 'up',          superMul: 1.2 },
    { id: 'muscle-band',    icon: 'fist',        phys: 1.1 },
    { id: 'wise-glasses',   icon: 'book',        spec: 1.1 },
    { id: 'focus-sash',     icon: 'focussash',   sash: true },
    { id: 'quick-claw',     icon: 'quickclaw',   quick: 0.2 },
    { id: 'shell-bell',     icon: 'shellbell',   bell: 1 / 8 },
    { id: 'rocky-helmet',   icon: 'rockyhelmet', helmet: 1 / 6 },
    { id: 'assault-vest',   icon: 'assaultvest', vest: 1.5 },
    { id: 'sitrus-berry',   icon: 'berry',       berry: 0.5, heal: 1 / 4 },
    { id: 'lum-berry',      icon: 'berry',       lum: true },
    { id: 'flame-orb',      icon: 'fire',        status: 'brn' },
    { id: 'toxic-orb',      icon: 'poison',      status: 'tox' },
    { id: 'weakness-policy', icon: 'shield',     policy: true },
    { id: 'air-balloon',    icon: 'ball',        balloon: true },
    { id: 'scope-lens',     icon: 'cursor',      crit: 1 },
    { id: 'damp-rock',      icon: 'wrain',       rock: 'rain' },
    { id: 'heat-rock',      icon: 'wsun',        rock: 'sun' },
    { id: 'smooth-rock',    icon: 'wsand',       rock: 'sand' },
    { id: 'icy-rock',       icon: 'wsnow',       rock: 'hail' },
    { id: 'silk-scarf',     type: 'normal', mul: 1.2 },   { id: 'charcoal',       type: 'fire', mul: 1.2 },
    { id: 'mystic-water',   type: 'water', mul: 1.2 },    { id: 'miracle-seed',   type: 'grass', mul: 1.2 },
    { id: 'magnet',         type: 'electric', mul: 1.2 }, { id: 'never-melt-ice', type: 'ice', mul: 1.2 },
    { id: 'black-belt',     type: 'fighting', mul: 1.2 }, { id: 'poison-barb',    type: 'poison', mul: 1.2 },
    { id: 'soft-sand',      type: 'ground', mul: 1.2 },   { id: 'sharp-beak',     type: 'flying', mul: 1.2 },
    { id: 'twisted-spoon',  type: 'psychic', mul: 1.2 },  { id: 'silver-powder',  type: 'bug', mul: 1.2 },
    { id: 'hard-stone',     type: 'rock', mul: 1.2 },     { id: 'spell-tag',      type: 'ghost', mul: 1.2 },
    { id: 'dragon-fang',    type: 'dragon', mul: 1.2 },   { id: 'black-glasses',  type: 'dark', mul: 1.2 },
    { id: 'metal-coat',     type: 'steel', mul: 1.2 },    { id: 'fairy-feather',  type: 'fairy', mul: 1.2 }
  ],
  // Objets que le bot donne à ses Pokémon (au hasard, plus l'objet du type principal).
  botItems: ['leftovers', 'life-orb', 'sitrus-berry', 'choice-scarf', 'focus-sash', 'expert-belt', 'assault-vest', 'lum-berry'],

  // ---------------- talents ----------------
  // Noms : G.ABIL (abilities.js) ; textes : G.BATTLE_TEXT.abil. Talents sans effet en combat ici :
  // ils s'affichent, sans rien faire. Effets :
  //   imm       immunisé à ce type ; absorb : en rend cette part de PV ; up : [stat, crans] à la place ; fire : Torche
  //   pinch     ×1,5 à ce type quand il lui reste 1/3 de ses PV ou moins
  //   atk       × son Attaque · guts : Atq. ×1,5 avec un statut (et la brûlure ne la baisse plus)
  //   hustle    Atq. ×1,5 mais précision ×0,8 en physique · stab : multiplicateur de même type
  //   tech      ×1,5 aux attaques de 60 de puissance ou moins
  //   contact   qui le touche au contact : [statut, chance %] ou ['dmg', part des PV max]
  //   intim     en arrivant : Atq. −1 à l'adversaire · weather : lance cette météo en arrivant
  //   wspe      vitesse ×2 sous cette météo · wheal : [météo, PV rendus par tour] · weva : esquive sous cette météo
  //   dry       Peau Sèche · sturdy : survit à 1 PV quand il a tous ses PV · noFlinch · noConf
  //   noSt      statuts qui ne le touchent pas · cure : guéri en sortant · regen : PV rendus en sortant
  //   sniper    critiques ×1,5 de plus · luck : +1 cran de critique · noCrit : jamais de critique reçu
  //   speed     Vitesse +1 à chaque fin de tour · moxie : Atq. +1 quand il met K.O.
  //   guard     pas de dégâts indirects (Garde Magik) · multi : dégâts ÷2 quand il a tous ses PV
  //   wonder    seuls les coups super efficaces le touchent · filter : ×0,75 aux coups super efficaces
  //   thick     Feu et Glace ×0,5 · serene : effets en plus ×2 · eyes : précision ×1,3
  //   skill     les attaques à coups multiples frappent 5 fois · fist / jaw / claws : poings, crocs, contact
  //   reckless  ×1,2 aux attaques à contrecoup · rockHead : pas de contrecoup
  //   marvel    Déf. ×1,5 avec un statut · tinted : ×2 aux coups pas très efficaces
  //   scrappy   Normal et Combat touchent les Spectre · prankster : statut en priorité +1
  //   noGuard   toutes les attaques touchent (les siennes et celles qu'il reçoit)
  //   noDrop    stats qu'on ne peut pas lui baisser ('all' : toutes) · shed : 1/3 de guérir chaque tour
  //   sheer     ×1,3 aux attaques à effet en plus, sans l'effet · poisonHeal : le poison le soigne (1/8)
  //   pressure  ses adversaires perdent 2 PP · sync : renvoie brûlure, paralysie et poison
  //   unaware   ignore les crans de l'adversaire · mold : ignore les talents qui protègent la cible
  //   quickFeet vitesse ×1,5 avec un statut · steadfast : Vitesse +1 quand il a peur
  //   justified Atq. +1 quand une attaque Ténèbres le touche · defiant : [stat, +2] quand on lui baisse une stat
  //   ate       ses attaques Normal deviennent de ce type, ×1,2
  abilityFx: {
    'levitate': { imm: 'ground' },
    'volt-absorb': { imm: 'electric', absorb: 1 / 4 }, 'water-absorb': { imm: 'water', absorb: 1 / 4 },
    'motor-drive': { imm: 'electric', up: ['spe', 1] }, 'lightning-rod': { imm: 'electric', up: ['spa', 1] },
    'storm-drain': { imm: 'water', up: ['spa', 1] }, 'sap-sipper': { imm: 'grass', up: ['atk', 1] },
    'flash-fire': { imm: 'fire', fire: true }, 'dry-skin': { imm: 'water', absorb: 1 / 4, dry: true },
    'blaze': { pinch: 'fire' }, 'torrent': { pinch: 'water' }, 'overgrow': { pinch: 'grass' }, 'swarm': { pinch: 'bug' },
    'huge-power': { atk: 2 }, 'pure-power': { atk: 2 }, 'guts': { guts: true }, 'hustle': { hustle: true },
    'adaptability': { stab: 2 }, 'technician': { tech: true },
    'static': { contact: ['par', 30] }, 'flame-body': { contact: ['brn', 30] }, 'poison-point': { contact: ['psn', 30] },
    'effect-spore': { contact: ['spore', 30] }, 'rough-skin': { contact: ['dmg', 1 / 8] }, 'iron-barbs': { contact: ['dmg', 1 / 8] },
    'intimidate': { intim: true },
    'drizzle': { weather: 'rain' }, 'drought': { weather: 'sun' }, 'sand-stream': { weather: 'sand' }, 'snow-warning': { weather: 'hail' },
    'swift-swim': { wspe: 'rain' }, 'chlorophyll': { wspe: 'sun' }, 'sand-rush': { wspe: 'sand' }, 'slush-rush': { wspe: 'hail' },
    'rain-dish': { wheal: ['rain', 1 / 16] }, 'ice-body': { wheal: ['hail', 1 / 16] },
    'sand-veil': { weva: 'sand' }, 'snow-cloak': { weva: 'hail' },
    'sturdy': { sturdy: true }, 'inner-focus': { noFlinch: true }, 'own-tempo': { noConf: true }, 'oblivious': { noConf: true },
    'limber': { noSt: ['par'] }, 'insomnia': { noSt: ['slp'] }, 'vital-spirit': { noSt: ['slp'] }, 'sweet-veil': { noSt: ['slp'] },
    'immunity': { noSt: ['psn', 'tox'] }, 'water-veil': { noSt: ['brn'] }, 'water-bubble': { noSt: ['brn'] },
    'magma-armor': { noSt: ['frz'] }, 'comatose': { noSt: ['brn', 'par', 'psn', 'tox', 'slp', 'frz'] },
    'natural-cure': { cure: true }, 'regenerator': { regen: 1 / 3 },
    'sniper': { sniper: true }, 'super-luck': { luck: true }, 'battle-armor': { noCrit: true }, 'shell-armor': { noCrit: true },
    'speed-boost': { speed: true }, 'moxie': { moxie: true }, 'magic-guard': { guard: true },
    'multiscale': { multi: true }, 'shadow-shield': { multi: true }, 'wonder-guard': { wonder: true },
    'filter': { filter: 0.75 }, 'solid-rock': { filter: 0.75 }, 'prism-armor': { filter: 0.75 },
    'thick-fat': { thick: true }, 'serene-grace': { serene: true }, 'compound-eyes': { eyes: true },
    'skill-link': { skill: true }, 'iron-fist': { fist: true }, 'strong-jaw': { jaw: true }, 'tough-claws': { claws: true },
    'reckless': { reckless: true }, 'rock-head': { rockHead: true }, 'marvel-scale': { marvel: true },
    'tinted-lens': { tinted: true }, 'scrappy': { scrappy: true }, 'prankster': { prankster: true }, 'no-guard': { noGuard: true },
    'clear-body': { noDrop: 'all' }, 'white-smoke': { noDrop: 'all' }, 'full-metal-body': { noDrop: 'all' },
    'hyper-cutter': { noDrop: ['atk'] }, 'keen-eye': { noDrop: ['acc'] }, 'big-pecks': { noDrop: ['def'] },
    'shed-skin': { shed: 1 / 3 }, 'sheer-force': { sheer: true }, 'poison-heal': { poisonHeal: true },
    'pressure': { pressure: true }, 'synchronize': { sync: true }, 'unaware': { unaware: true },
    'mold-breaker': { mold: true }, 'teravolt': { mold: true }, 'turboblaze': { mold: true },
    'quick-feet': { quickFeet: true }, 'steadfast': { steadfast: true }, 'justified': { justified: true },
    'defiant': { defiant: 'atk' }, 'competitive': { defiant: 'spa' },
    'pixilate': { ate: 'fairy' }, 'refrigerate': { ate: 'ice' }, 'aerilate': { ate: 'flying' }, 'galvanize': { ate: 'electric' }
  },

  // Attaques de contact (pour les talents et le Casque Brut) : toutes les physiques, sauf celles-ci.
  noContact: ['earthquake', 'bulldoze', 'magnitude', 'rock-slide', 'rock-throw', 'rock-tomb', 'rock-blast', 'stone-edge',
              'bonemerang', 'icicle-crash', 'seed-bomb', 'gunk-shot', 'precipice-blades', 'thousand-arrows', 'diamond-storm',
              'sand-tomb', 'ice-shard', 'poison-sting', 'dragon-darts', 'sacred-fire', 'bolt-strike', 'spikes'],
  punch: ['fire-punch', 'ice-punch', 'thunder-punch', 'drain-punch', 'mach-punch', 'bullet-punch', 'dynamic-punch',
          'meteor-mash', 'hammer-arm', 'plasma-fists', 'focus-punch', 'shadow-punch', 'sky-uppercut'],
  bite: ['bite', 'crunch', 'fire-fang', 'ice-fang', 'thunder-fang', 'psychic-fangs', 'poison-fang'],

  // ---------------- attaques en plus (seulement en combat au tour par tour) ----------------
  // En plus de celles qu'il a dans le jeu, chaque Pokémon peut prendre celles-ci s'il les apprend
  // dans les vrais jeux (G.BATTLE_LEARN, battle-dex.js). Noms et textes : G.BATTLE_TEXT.moves.
  extra: [
    'protect', 'detect', 'rest', 'sleep-talk', 'facade', 'return', 'double-edge', 'extreme-speed', 'fake-out', 'giga-impact',
    'roar', 'recover', 'slack-off', 'soft-boiled', 'super-fang', 'shell-smash', 'swift',
    'fire-blast', 'overheat', 'flare-blitz', 'fire-punch', 'fire-fang', 'sunny-day',
    'surf', 'waterfall', 'scald', 'aqua-jet', 'aqua-tail', 'liquidation', 'flip-turn', 'rain-dance',
    'leaf-blade', 'wood-hammer', 'power-whip', 'synthesis', 'sleep-powder', 'stun-spore', 'spore', 'leech-seed',
    'thunder', 'volt-switch', 'wild-charge', 'thunder-punch', 'thunder-fang',
    'ice-punch', 'ice-fang', 'blizzard', 'icicle-crash',
    'close-combat', 'brick-break', 'drain-punch', 'mach-punch', 'superpower', 'seismic-toss', 'focus-blast', 'hammer-arm', 'bulk-up',
    'sludge-bomb', 'gunk-shot', 'poison-jab', 'cross-poison',
    'earthquake', 'earth-power', 'drill-run', 'sandstorm',
    'brave-bird', 'hurricane', 'roost', 'acrobatics', 'drill-peck', 'defog',
    'zen-headbutt', 'calm-mind', 'hypnosis',
    'x-scissor', 'megahorn', 'leech-life', 'quiver-dance',
    'stone-edge', 'rock-blast', 'head-smash', 'stealth-rock', 'rock-polish',
    'shadow-claw', 'confuse-ray',
    'draco-meteor', 'dragon-pulse',
    'crunch', 'knock-off', 'foul-play', 'taunt',
    'iron-head', 'bullet-punch', 'steel-wing', 'iron-defense',
    'moonblast', 'moonlight'
  ],

  // ---------------- bot ----------------
  bot: {
    names: ['Léo', 'Maya', 'Nino', 'Inès', 'Hugo', 'Lina', 'Sacha', 'Jade', 'Tom', 'Zoé'],
    bst: 50,              // ses Pokémon ont le total de stats des tiens, à ± 50 près
    legends: false,       // jamais de légendaires (sauf si tu en as un : il en prend un pareil)
    smart: 0.85,          // chance de prendre la meilleure attaque (sinon une autre au hasard, parmi les bonnes)
    statusMove: 0.45,     // chance qu'il emporte une attaque de statut
    switchBad: 0.55,      // chance de changer quand son Pokémon est en très mauvaise posture
    heal: 0.6,            // chance d'utiliser une potion quand son Pokémon passe sous `healAt` de ses PV
    healAt: 0.3,
    items: true           // ses Pokémon tiennent un objet
  },

  // ---------------- récompense (Pokémonedas) ----------------
  // Contre le bot : `win` + `perMon` par Pokémon de son équipe ; abandon : rien.
  reward: { bot: { win: 200, perMon: 100, lose: 50 }, friend: { win: 1500, lose: 300 } },

  // ---------------- rythme de l'écran (secondes) ----------------
  text: 0.018,            // par lettre du texte
  read: 0.75,             // temps de lecture après un message (un clic passe)
  hpRate: 0.9,            // durée de la descente d'une barre de PV pleine

  // ---------------- attaques à part ----------------
  // Ce que PokeAPI ne dit pas (ou pas assez) : complète G.BATTLE_MOVES.
  //   fixed     dégâts fixes (nombre) ou 'level' (le niveau du lanceur)
  //   recharge  le lanceur doit se reposer au tour suivant
  //   charge    se prépare un tour, frappe au suivant ('solar' : pas au soleil)
  //   rampage   frappe 2 à 3 tours de suite sans choisir, puis devient confus
  //   pivot     revient dans sa Poké Ball après avoir frappé (Demi-Tour)
  //   force     l'adversaire est renvoyé et remplacé au hasard (Cyclone)
  //   spin      enlève les pièges et les picots de son côté · defog : de partout
  //   hazard    'spikes' / 'tspikes' / 'rocks' : posés du côté adverse
  //   weather   lance une météo · wAcc : [météo où elle touche toujours, météo où elle a 50 %]
  //   sub       Clonage · ring : Anneau Hydro · tox : poison grave · seed : Vampigraine · taunt : Provoc
  //   protect   Abri · rest : Repos · sleepTalk : Blabla Dodo · fakeOut : seulement au premier tour
  //   magnitude puissance au hasard (10 à 150) · gyro / electro : selon les vitesses
  //   physDef   attaque spéciale qui vise la Défense (Choc Psy) · hex : ×2 sur un Pokémon avec un statut
  //   sucker    échoue si l'adversaire n'attaque pas · crush : selon les PV de la cible (Presse)
  //   halfHp    la moitié des PV de la cible · hpScale : plus faible quand le lanceur est blessé
  //   selfSt    les changements de stats sont pour le lanceur · power : puissance fixe
  //   facade    ×2 avec un statut · knock : ×1,5 et fait tomber l'objet · acro : ×2 sans objet
  //   foul      utilise l'Attaque de la cible · sunHeal : soigne plus au soleil, moins sous une autre météo
  //   heal      soigne cette part (%) de ses PV · cure : soigne aussi son statut
  fix: {
    'dragon-rage': { fixed: 40 },
    'night-shade': { fixed: 'level' }, 'seismic-toss': { fixed: 'level' },
    'hyper-beam': { recharge: 1 }, 'blast-burn': { recharge: 1 }, 'hydro-cannon': { recharge: 1 },
    'frenzy-plant': { recharge: 1 }, 'roar-of-time': { recharge: 1 }, 'giga-impact': { recharge: 1 },
    'solar-beam': { charge: 'solar' }, 'geomancy': { charge: 'geo' }, 'shadow-force': { charge: 'shadow' },
    'outrage': { rampage: 1 },
    'u-turn': { pivot: 1 }, 'volt-switch': { pivot: 1 }, 'flip-turn': { pivot: 1 },
    'whirlwind': { force: 1 }, 'roar': { force: 1 },
    'rapid-spin': { spin: 1 }, 'defog': { defog: 1 },
    'spikes': { hazard: 'spikes' }, 'toxic-spikes': { hazard: 'tspikes' }, 'stealth-rock': { hazard: 'rocks' },
    'hail': { weather: 'hail' }, 'rain-dance': { weather: 'rain' }, 'sunny-day': { weather: 'sun' }, 'sandstorm': { weather: 'sand' },
    'thunder': { wAcc: ['rain', 'sun'] }, 'hurricane': { wAcc: ['rain', 'sun'] }, 'blizzard': { wAcc: ['hail'] },
    'substitute': { sub: 1 }, 'aqua-ring': { ring: 1 }, 'leech-seed': { seed: 1 }, 'taunt': { taunt: 1 },
    'protect': { protect: 1 }, 'detect': { protect: 1 }, 'rest': { rest: 1 }, 'sleep-talk': { sleepTalk: 1 },
    'fake-out': { fakeOut: 1 },
    'toxic': { tox: 1 },
    'magnitude': { magnitude: 1 }, 'gyro-ball': { gyro: 1 }, 'electro-ball': { electro: 1 },
    'psyshock': { physDef: 1 }, 'secret-sword': { physDef: 1 },
    'hex': { hex: 1 }, 'sucker-punch': { sucker: 1 }, 'crush-grip': { crush: 1 },
    'natures-madness': { halfHp: 1 }, 'super-fang': { halfHp: 1 }, 'dragon-energy': { hpScale: 1 },
    'make-it-rain': { selfSt: 1 }, 'armor-cannon': { selfSt: 1 },
    'return': { power: 102 }, 'facade': { facade: 1 }, 'knock-off': { knock: 1 }, 'acrobatics': { acro: 1 },
    'foul-play': { foul: 1 },
    'synthesis': { sunHeal: 1 }, 'moonlight': { sunHeal: 1 },
    'lunar-blessing': { heal: 25, cure: 1 }
  }
};
