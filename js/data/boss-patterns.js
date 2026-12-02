/* ============ boss-patterns.js — attaques variées des boss (données) ============
 * FORK PokéSurvivor ISEN. Interrupteur : G.FORK.features.bossPatterns.
 * Le code de chaque sorte d'attaque (`kind`) est dans js/entities/enemy.js
 * (patStart / patTick) ; les alertes au sol dans js/systems/hazards.js.
 *
 * Chaque boss (et chaque légendaire des failles) garde ses attaques d'origine au corps à
 * corps (Pisotón, Embestida ou Salto) et une de ses attaques à distance d'origine ; on y
 * ajoute `cfg.picks` patterns tirés dans la liste de ses types (toujours les mêmes pour un
 * même Pokémon). Il les enchaîne en ROTATION (mélangée), pas au hasard.
 * Sous `cfg.rageAt` de sa vie, il enrage (comme avant) : sa rotation va plus vite
 * (`cfg.rageCd`) et gagne le pattern `rage` de son type. Les légendaires des failles
 * passent à la place par les phases de `cfg.phases` (une attaque de plus à chacune).
 * Les légendaires de la Sentence d'Arceus (systems/judgment.js) n'en ont pas.
 *
 * Toutes les attaques sont annoncées (au sol, ou par un cercle de charge) : on peut
 * toujours les esquiver. Dégâts : `dmg` × le tir du boss (base: 'shot', par défaut) ou
 * × son coup au contact (base: 'hit'). Ces deux valeurs suivent déjà la difficulté
 * (js/systems/difficulty.js) et le temps de jeu.
 *
 * ---- Bibliothèque (lib) : champs communs ----
 *   kind     sorte d'attaque (voir plus bas)        wind   secondes de charge (annonce)
 *   dmg      × les dégâts de base                   base   'shot' | 'hit'
 *   zone     true = reçoit la variante de sol du type (types.*.ground)
 *   rageN, rageArms, rageShots, rageRings : valeur une fois enragé
 *
 *   ring      anneau de n projectiles
 *   spiral    spirale : `arms` bras, un tir toutes les `rate` s pendant `dur` s, qui tourne de `step` rad
 *   sweep     éventail balayé : `shots` tirs sur `arc` rad, un toutes les `every` s
 *   laser     rayon qui tourne de `spin` rad/s pendant `active` s (longueur len, largeur w)
 *   trail     charge en ligne (len px en dur s) qui laisse une traînée de zones (r, tous les `every` px)
 *   quake     onde de choc : `rings` anneaux concentriques de `width` px, espacés de `step` px et `every` s
 *   rain      pluie de `n` zones (rayon r, alerte `delay` s) autour du joueur (dans `spread` px)
 *   stalker   zone qui suit le joueur : n zones sous ses pieds, une toutes les `every` s
 *   summon    invoque n sbires (du même type si possible), annoncés au sol `warn` s avant
 *   teleport  disparaît `vanish` s et réapparaît à `dist` px du joueur (zone d'impact annoncée, rayon r)
 *   wall      mur de n projectiles espacés de `spacing` px avec un trou de `gap` places
 *   cross     rayons en étoile (n, longueur len, largeur w), en `volleys` salves décalées tous les `gapT` s
 *   waves     `count` anneaux de n tirs, un toutes les `every` s, chacun décalé et plus rapide (+accel)
 *   rush      n charges d'affilée vers le joueur : visée `aim` s (trait au sol), charge len px en dur s, pause rest s
 *   vortex    grande zone (rayon r) qui aspire le joueur (pull px/s, jusqu'à reach px) pendant dur s, puis éclate
 *   fissure   n lignes d'impacts depuis lui : `steps` zones (rayon r) tous les `step` px, une tous les `every` s
 *   rageCount : valeur une fois enragé (waves)
 *   blast     énorme zone (rayon r) centrée sur lui, longue annonce (wind)
 *   storm     n grosses zones (rayon r, alerte delay) : moitié sur toi, moitié dans `spread` px autour de lui
 *   implode   anneaux de `width` px qui se resserrent depuis `reach` px, de `step` px tous les `every` s
 *   ---- Ajoutées le 02/12/2026 ----
 *   comet     comète : n grosses zones (rayon r) qui SUIVENT le joueur (follow px/s) pendant
 *             `track` s puis se figent `lock` s avant l'impact, qui lance une onde de choc
 *             (anneau de `wave` px, `waveDmg` × les dégâts) ; une toutes les `gap` s
 *   flurry    rafale : n petites zones (rayon r, alerte `delay` s, très courte) sur toi, une
 *             toutes les `every` s ; une sur deux vise où tu vas (dans `lead` s) : change de cap
 *   shrapnel  mitraille : n grosses boules lentes (speed) qui éclatent au bout de `split` s en
 *             `frags` éclats rapides (fspeed, fdmg × les dégâts) : plein de petits dégâts
 *   checker   damier : grille de `grid`×`grid` cases de `cell` px centrée sur toi ; une case sur
 *             deux explose (alerte `warn` s), puis les autres, `phases` fois, toutes les `gap` s
 *   sanctuary sanctuaire : énorme zone (rayon R) autour de lui, sauf `holes` bulles sûres (rayon
 *             hr) ; la première à `near` px de toi ; il faut s'y mettre (ou sortir de la zone)
 *   scissors  ciseaux : deux rayons (len, w) partent à ±`open` rad de toi et se referment en
 *             tournant (spin rad/s) pendant `active` s ; en rage, une 2e paire dans ton dos
 *   ---- Ajoutées le 02/12/2026 ----
 *   comet     comète : n grosses zones (rayon r) qui SUIVENT le joueur (follow px/s) pendant
 *             `track` s puis se figent `lock` s avant l'impact, qui lance une onde de choc
 *             (anneau de `wave` px, `waveDmg` × les dégâts) ; une toutes les `gap` s
 *   flurry    rafale : n petites zones (rayon r, alerte `delay` s, très courte) sur toi, une
 *             toutes les `every` s ; une sur deux vise où tu vas (dans `lead` s) : change de cap
 *   shrapnel  mitraille : n grosses boules lentes (speed) qui éclatent au bout de `split` s en
 *             `frags` éclats rapides (fspeed, fdmg × les dégâts) : plein de petits dégâts
 *   checker   damier : grille de `grid`×`grid` cases de `cell` px centrée sur toi ; une case sur
 *             deux explose (alerte `warn` s), puis les autres, `phases` fois, toutes les `gap` s
 *   sanctuary sanctuaire : énorme zone (rayon R) autour de lui, sauf `holes` bulles sûres (rayon
 *             hr) ; la première à `near` px de toi ; il faut s'y mettre (ou sortir de la zone)
 *   scissors  ciseaux : deux rayons (len, w) partent à ±`open` rad de toi et se referment en
 *             tournant (spin rad/s) pendant `active` s ; en rage, une 2e paire dans ton dos
 *   say       annonce à l'écran quand il la lance
 *   mega      méga-attaque : jamais tirée au sort, seulement pour les boss qui l'ont (ARENA_EVENTS)
 *   los       true = un mur ou un décor solide entre le boss et toi te protège (rayons,
 *             ondes de choc, déflagration ; js/systems/hazards.js). Ses tirs, eux, s'arrêtent
 *             déjà sur les décors (js/systems/combat.js).
 */
G.BOSS_PATTERNS = {
  cfg: {
    picks: 4,          // patterns tirés pour un boss (en plus de son corps à corps et d'une attaque d'origine) (02/12/2026 : 3 → 4)
    legendPicks: 5,    // pareil pour un légendaire des failles (plus varié) (02/12/2026 : 4 → 5)
    // Légendaires des failles (30/11/2026 : trop faciles, attaques trop courtes) :
    //   range  × longueur des rayons, portée des tirs, distances (len, reach, dist, step, spread...)
    //   zone   × rayon et largeur des zones (r, width)        speed  × vitesse des tirs
    //   cd     × attente entre deux attaques                  melee  part du corps à corps de près
    //   combo  chance d'enchaîner une 2e attaque aussitôt     extra  patterns qu'ils ont tous en plus
    legend: { range: 1.6, zone: 1.4, speed: 1.15, cd: 0.75, melee: 0.4, combo: 0.3, extra: ['blast'] },
    rageAt: 0.5,       // part de vie sous laquelle il enrage (jeu d'origine : 0,5)
    rageCd: 0.7,       // × attente entre deux attaques une fois enragé (plus petit = plus rapide)
    // Légendaires des failles : combat en trois temps au lieu d'une seule rage (les boss
    // ordinaires gardent rageAt). À chaque palier, sous `at` de sa vie, il est INVULNÉRABLE
    // pendant `invuln` s (aura dorée ; un gros coup ne fait jamais sauter un palier, sa vie
    // s'arrête au seuil) :
    //   - d'abord `charge` s sur place à se recharger (animation de charge, énergie qui converge) ;
    //   - puis la phase commence : message `say` ({x} = son nom), un pattern de plus dans la
    //     rotation (celui de rage de son type, puis les autres de ses types), attente entre deux
    //     attaques × `cd` et vitesse × `spd` (pour le reste du combat), et jusqu'à la fin de
    //     l'invulnérabilité, la FURIE `fury` : vitesse × spd, attente × cd, dégâts × dmg.
    phases: [
      { at: 0.75, invuln: 10, charge: 1.2, cd: 0.8,  spd: 1.1, fury: { spd: 1.5, cd: 0.4, dmg: 1.3 }, say: '¡{x} se ha enfurecido!' },
      { at: 0.5,  invuln: 10, charge: 1.2, cd: 0.65, spd: 1.1, fury: { spd: 1.5, cd: 0.35, dmg: 1.4 }, say: '¡{x} desata todo su poder!' },
      { at: 0.25, invuln: 10, charge: 1.2, cd: 0.5,  spd: 1.1, fury: { spd: 1.6, cd: 0.3, dmg: 1.5 }, say: '¡{x} lo da todo!' }
    ],
    stay: 3,           // durée par défaut d'une zone qui reste au sol (s)
    sdmg: 0.2,         // dégâts par demi-seconde dans une zone qui reste, × ceux de l'impact
    // FORK (01/12/2026) : abris. Pendant l'alerte d'une grosse attaque de zone dont on se
    // protège derrière le décor (`los`, rayon au moins `minR` px), l'ombre noire derrière chaque
    // décor solide et chaque mur montre où se cacher (systems/hazards.js : drawCover). Seulement
    // dans les failles, donjons, arènes programmées (Éthernatos) et la Sentence d'Arceus.
    //   (01/12/2026 : aussi les attaques en ligne de `minLen` px ou plus ; plus visibles : ombre
    //    `color` à `alpha`, liseré `edge` qui clignote ; minR 150 → 70 pour les petits anneaux.)
    cover: { minR: 70, minLen: 200, alpha: 0.68, color: '#04060f', edge: null },   // (edge : liseré, retiré le 01/12/2026)
    // FORK : le Jugement d'Arceus (systems/judgment.js) : énorme zone autour de lui dont on se
    // protège derrière les colonnes. Possible après `from` s de combat, `chance` à chaque attaque
    // (jamais deux de suite) ; rayon `r` px, alerte `wind` s, enlève `pct` de la vie.
    arceusBlast: { from: 12, chance: 0.22, r: 520, wind: 2.0, pct: 0.55 }
  },

  lib: {
    ring:     { kind: 'ring', wind: 0.7, n: 14, rageN: 18, dmg: 0.7, speed: 190 },
    spiral:   { kind: 'spiral', wind: 0.6, dur: 2.0, rate: 0.12, arms: 2, rageArms: 3, step: 0.38, dmg: 0.5, speed: 170 },
    sweep:    { kind: 'sweep', wind: 0.6, shots: 9, rageShots: 13, arc: 1.7, every: 0.07, dmg: 0.6, speed: 230 },
    laser:    { kind: 'laser', wind: 1.2, active: 2.0, spin: 1.0, len: 440, w: 24, dmg: 1.2, los: true },
    trail:    { kind: 'trail', zone: true, base: 'hit', wind: 0.8, len: 360, dur: 0.4, dmg: 1.2, r: 30, every: 44, stay: 3 },
    quake:    { kind: 'quake', base: 'hit', wind: 0.7, rings: 3, rageRings: 4, step: 80, width: 44, every: 0.4, dmg: 1.0, los: true },
    rain:     { kind: 'rain', zone: true, wind: 0.5, n: 5, rageN: 8, r: 48, delay: 1.1, spread: 150, dmg: 1.1 },
    stalker:  { kind: 'stalker', zone: true, wind: 0.3, n: 5, rageN: 7, every: 0.45, r: 46, delay: 0.95, dmg: 0.9 },
    summon:   { kind: 'summon', wind: 0.3, n: 3, rageN: 4, dist: 70, warn: 0.8 },
    teleport: { kind: 'teleport', base: 'hit', wind: 0.45, vanish: 0.85, dist: [90, 150], r: 86, dmg: 1.3 },
    wall:     { kind: 'wall', wind: 0.9, n: 15, gap: 3, spacing: 30, speed: 165, dmg: 0.7 },
    // (30/11/2026) laser : dmg 1.0 → 1.2 ; il touche maintenant à chaque passage (js/systems/hazards.js).
    // Ajoutées le 30/11/2026 :
    cross:    { kind: 'cross', wind: 0.9, n: 4, rageN: 6, volleys: 2, gapT: 0.75, len: 480, w: 30, dmg: 1.1, los: true },
    waves:    { kind: 'waves', wind: 0.6, count: 3, rageCount: 4, every: 0.55, n: 12, rageN: 16, speed: 150, accel: 35, dmg: 0.6 },
    rush:     { kind: 'rush', base: 'hit', wind: 0.4, n: 3, rageN: 4, aim: 0.55, dur: 0.35, len: 300, rest: 0.25, dmg: 1.0 },
    vortex:   { kind: 'vortex', base: 'hit', wind: 0.4, dur: 1.6, r: 120, reach: 420, pull: 95, dmg: 1.4 },
    fissure:  { kind: 'fissure', zone: true, wind: 0.6, n: 4, rageN: 6, steps: 6, step: 58, every: 0.12, r: 30, dmg: 0.9 },
    // ---- Ajoutées le 02/12/2026 (vitesse d'un Pokémon joueur : 75 à 160 px/s, 105 en moyenne) ----
    // Comète : grosse zone, gros dégâts ; elle te suit plus lentement que tu ne cours, donc on
    // la sème en bougeant ; immobile, il reste `lock` s pour en sortir. Puis une onde de choc.
    comet:     { kind: 'comet', base: 'hit', wind: 0.4, n: 1, rageN: 2, gap: 0.8, r: 90, follow: 60, track: 1.3, lock: 1.2,
                 wave: 46, waveDelay: 0.3, waveDmg: 0.5, dmg: 2.0, say: '¡Cometa!' },
    // Rafale : petites zones très rapides, peu de dégâts chacune ; courir tout droit ne suffit pas.
    flurry:    { kind: 'flurry', wind: 0.35, n: 14, rageN: 20, every: 0.085, r: 26, delay: 0.45, lead: 0.4, dmg: 0.45 },
    // Mitraille : quelques grosses boules qui éclatent en une gerbe d'éclats rapides.
    shrapnel:  { kind: 'shrapnel', wind: 0.6, n: 6, rageN: 8, speed: 120, split: 1.0, frags: 8, fspeed: 215, fdmg: 0.3, dmg: 0.8 },
    // Damier : on passe d'une case à la voisine entre deux explosions.
    checker:   { kind: 'checker', wind: 0.5, grid: 7, cell: 84, warn: 1.1, gap: 1.25, phases: 2, ragePhases: 3, dmg: 1.3 },
    // Sanctuaire : presque tout explose autour de lui, sauf les bulles bleues (ou très loin de lui).
    sanctuary: { kind: 'sanctuary', base: 'hit', wind: 2.4, R: 430, holes: 3, rageHoles: 2, hr: 62, rageHr: 52, near: [90, 180],
                 dmg: 2.4, say: '¡Métete en un círculo azul!' },
    // Ciseaux : deux lasers qui se referment sur toi ; on s'éloigne, on passe entre, ou à couvert.
    scissors:  { kind: 'scissors', wind: 1.0, open: 1.2, spin: 0.8, active: 2.6, len: 460, w: 22, dmg: 1.0, los: true },
    // ---- Ajoutées le 02/12/2026 (vitesse d'un Pokémon joueur : 75 à 160 px/s, 105 en moyenne) ----
    // Comète : grosse zone, gros dégâts ; elle te suit plus lentement que tu ne cours, donc on
    // la sème en bougeant ; immobile, il reste `lock` s pour en sortir. Puis une onde de choc.
    comet:     { kind: 'comet', base: 'hit', wind: 0.4, n: 1, rageN: 2, gap: 0.8, r: 90, follow: 60, track: 1.3, lock: 1.2,
                 wave: 46, waveDelay: 0.3, waveDmg: 0.5, dmg: 2.0, say: '¡Cometa!' },
    // Rafale : petites zones très rapides, peu de dégâts chacune ; courir tout droit ne suffit pas.
    flurry:    { kind: 'flurry', wind: 0.35, n: 14, rageN: 20, every: 0.085, r: 26, delay: 0.45, lead: 0.4, dmg: 0.45 },
    // Mitraille : quelques grosses boules qui éclatent en une gerbe d'éclats rapides.
    shrapnel:  { kind: 'shrapnel', wind: 0.6, n: 6, rageN: 8, speed: 120, split: 1.0, frags: 8, fspeed: 215, fdmg: 0.3, dmg: 0.8 },
    // Damier : on passe d'une case à la voisine entre deux explosions.
    checker:   { kind: 'checker', wind: 0.5, grid: 7, cell: 84, warn: 1.1, gap: 1.25, phases: 2, ragePhases: 3, dmg: 1.3 },
    // Sanctuaire : presque tout explose autour de lui, sauf les bulles bleues (ou très loin de lui).
    sanctuary: { kind: 'sanctuary', base: 'hit', wind: 2.4, R: 430, holes: 3, rageHoles: 2, hr: 62, rageHr: 52, near: [90, 180],
                 dmg: 2.4, say: '¡Métete en un círculo azul!' },
    // Ciseaux : deux lasers qui se referment sur toi ; on s'éloigne, on passe entre, ou à couvert.
    scissors:  { kind: 'scissors', wind: 1.0, open: 1.2, spin: 0.8, active: 2.6, len: 460, w: 22, dmg: 1.0, los: true },
    // Déflagration (légendaires, cfg.legend.extra) : énorme zone autour de lui, annoncée
    // longtemps ; seul un décor solide entre lui et toi te protège (los).
    blast:    { kind: 'blast', base: 'hit', wind: 1.8, r: 380, dmg: 2.2, los: true, say: '¡Escóndete detrás de algo!' },
    // ---- Méga-attaques (mega: true) : seulement les boss qui les ont (G.ARENA_EVENTS : mega,
    // Éthernatos Infinimax). Les tailles s'ajoutent à celles de cfg.legend (×1,6 / ×1,4). ----
    // Canon Dynamax : laser énorme qui balaie un grand arc.
    dynacannon: { kind: 'laser', mega: true, wind: 1.4, active: 3.0, spin: 1.3, len: 600, w: 60, dmg: 1.8, los: true, say: '¡Cañón Dinamax!' },
    // Pluie de météores : n grosses zones sur toute l'arène, une moitié sur toi, une toutes les `every` s.
    storm:      { kind: 'storm', mega: true, wind: 0.8, n: 22, rageN: 30, every: 0.12, r: 60, spread: 520, delay: 1.0, dmg: 1.5, say: '¡Lluvia de meteoros!' },
    // Onde Infinie : anneaux qui se resserrent du bord (reach) vers lui ; se mettre dans un
    // anneau déjà passé, ou à couvert.
    implode:    { kind: 'implode', mega: true, base: 'hit', wind: 1.0, reach: 560, step: 70, width: 50, every: 0.35, dmg: 1.4, los: true, say: '¡Onda Infinita!' },
    // Rayon Infini : déflagration qui couvre presque toute l'arène ; il FAUT se cacher.
    eternabeam: { kind: 'blast', mega: true, base: 'hit', wind: 2.4, r: 520, dmg: 3.2, los: true, say: '¡Rayo Infinito! ¡Escóndete!' }
  },

  // Par type : patterns possibles, celui qu'il gagne en rage, et la variante de sol de ses
  // zones (`zone: true`) : stay = reste au sol N s ; slow = ralentit ; sdmg = × dégâts au sol ;
  // color = couleur (sinon celle du type).
  types: {
    // (30/11/2026 : deux attaques nouvelles de plus par type : cross, waves, rush, vortex, fissure.)
    // (02/12/2026 : et encore deux : comet, flurry, shrapnel, checker, sanctuary, scissors.)
    normal:   { pool: ['ring', 'sweep', 'quake', 'wall', 'waves', 'rush', 'checker', 'flurry'], rage: 'spiral' },
    fire:     { pool: ['rain', 'trail', 'ring', 'stalker', 'fissure', 'waves', 'comet', 'shrapnel'], rage: 'spiral', ground: { stay: 3.5, sdmg: 0.25, color: '#ff7b3d' } },
    water:    { pool: ['wall', 'sweep', 'ring', 'rain', 'waves', 'vortex', 'scissors', 'sanctuary'], rage: 'spiral' },
    grass:    { pool: ['summon', 'stalker', 'rain', 'sweep', 'fissure', 'vortex', 'checker', 'sanctuary'], rage: 'ring', ground: { stay: 3, slow: true, sdmg: 0.1 } },
    electric: { pool: ['laser', 'wall', 'stalker', 'sweep', 'cross', 'rush', 'scissors', 'flurry'], rage: 'ring' },
    ice:      { pool: ['rain', 'wall', 'ring', 'stalker', 'cross', 'fissure', 'shrapnel', 'checker'], rage: 'laser', ground: { stay: 3.5, slow: true, sdmg: 0.12, color: '#9fe0ff' } },
    fighting: { pool: ['quake', 'trail', 'teleport', 'stalker', 'rush', 'fissure', 'flurry', 'comet'], rage: 'ring' },
    poison:   { pool: ['rain', 'stalker', 'summon', 'spiral', 'vortex', 'waves', 'shrapnel', 'checker'], rage: 'ring', ground: { stay: 4, sdmg: 0.25 } },
    ground:   { pool: ['quake', 'rain', 'trail', 'wall', 'fissure', 'rush', 'comet', 'checker'], rage: 'stalker', ground: { stay: 2.5, slow: true, sdmg: 0 } },
    flying:   { pool: ['sweep', 'wall', 'teleport', 'ring', 'rush', 'vortex', 'flurry', 'scissors'], rage: 'spiral' },
    psychic:  { pool: ['teleport', 'spiral', 'laser', 'ring', 'vortex', 'cross', 'sanctuary', 'scissors'], rage: 'stalker' },
    bug:      { pool: ['summon', 'spiral', 'sweep', 'stalker', 'rush', 'waves', 'shrapnel', 'flurry'], rage: 'wall' },
    rock:     { pool: ['quake', 'rain', 'wall', 'trail', 'fissure', 'cross', 'comet', 'shrapnel'], rage: 'stalker' },
    ghost:    { pool: ['teleport', 'spiral', 'stalker', 'ring', 'vortex', 'waves', 'sanctuary', 'checker'], rage: 'summon' },
    dragon:   { pool: ['laser', 'quake', 'trail', 'spiral', 'rush', 'cross', 'comet', 'scissors'], rage: 'rain' },
    dark:     { pool: ['teleport', 'stalker', 'sweep', 'summon', 'vortex', 'rush', 'flurry', 'sanctuary'], rage: 'spiral' },
    steel:    { pool: ['laser', 'wall', 'quake', 'ring', 'cross', 'fissure', 'scissors', 'shrapnel'], rage: 'spiral' },
    fairy:    { pool: ['spiral', 'ring', 'teleport', 'sweep', 'waves', 'cross', 'sanctuary', 'shrapnel'], rage: 'laser' }
  }
};
