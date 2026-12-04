/* ============ battle.js — Combat au tour par tour (valeurs) ============
 * FORK PokéSurvivor ISEN. Le combat des consoles portables : 4 attaques, équipes de 1 à 6,
 * tout le monde au niveau 50, vraie formule des dégâts, vraie table des types, statuts,
 * changements de stats et un Sac d'objets. Contre un bot (seul dans la salle) ou contre
 * un ami (à deux). Se choisit dans la salle (« Jouer » du menu), comme le duel.
 *
 * Stats de base et valeurs des attaques : js/data/battle-dex.js (généré depuis PokeAPI).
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
  thaw: 0.2,              // chance de dégeler chaque tour
  confSelf: 0.5,          // chance de se blesser quand il est confus
  confPower: 40,          // puissance du coup qu'il se donne
  confTurns: [2, 5],      // tours de confusion
  trap: 1 / 16,           // PV perdus par tour, pris dans un piège (Danse Flamme, Siphon...)
  trapTurns: [4, 5],
  ring: 1 / 16,           // Anneau Hydro : PV rendus par tour
  sub: 1 / 4,             // Clonage : coûte (et protège avec) un quart des PV max
  struggle: 50,           // Lutte (plus de PP) : puissance, et 1/4 des PV max de contrecoup
  hail: { turns: 5, dmg: 1 / 16 },              // Grêle : 5 tours, 1/16 aux non-Glace
  spikes: [0, 1 / 8, 1 / 6, 1 / 4],             // Picots : PV perdus en arrivant, selon les couches (3 au plus)
  toxicSpikesMax: 2,                            // Pics Toxik : 1 couche = poison, 2 = poison grave
  // Immunités de type aux statuts.
  immune: { brn: ['fire'], par: ['electric'], psn: ['poison', 'steel'], tox: ['poison', 'steel'], frz: ['ice'] },

  // ---------------- Sac ----------------
  // Le même Sac pour chaque joueur, à chaque combat (rien n'est acheté ni perdu).
  // Utiliser un objet prend le tour, mais passe avant les attaques.
  //   heal  PV rendus (Infinity = tous) · cure  soigne le statut · revive  part des PV rendus à un K.O.
  bag: [
    { id: 'potion',       n: 2, icon: 'berry', heal: 20 },
    { id: 'super-potion', n: 2, icon: 'berry', heal: 50 },
    { id: 'hyper-potion', n: 1, icon: 'berry', heal: 200 },
    { id: 'full-heal',    n: 2, icon: 'heart', cure: true },
    { id: 'revive',       n: 1, icon: 'star',  revive: 0.5 }
  ],
  itemNames: {
    'potion': 'Poción', 'super-potion': 'Superpoción', 'hyper-potion': 'Hiperpoción',
    'full-heal': 'Cura Total', 'revive': 'Revivir'
  },

  // ---------------- bot ----------------
  bot: {
    names: ['Léo', 'Maya', 'Nino', 'Inès', 'Hugo', 'Lina', 'Sacha', 'Jade', 'Tom', 'Zoé'],
    bst: 50,              // ses Pokémon ont le total de stats des tiens, à ± 50 près
    legends: false,       // jamais de légendaires (sauf si tu en as un : il en prend un pareil)
    smart: 0.8,           // chance de prendre la meilleure attaque (sinon une autre au hasard, parmi les bonnes)
    statusMove: 0.35,     // chance qu'il emporte une attaque de statut
    switchBad: 0.5,       // chance de changer quand son Pokémon est en très mauvaise posture
    heal: 0.6,            // chance d'utiliser une potion quand son Pokémon passe sous `healAt` de ses PV
    healAt: 0.3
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
  //   charge    se prépare un tour, frappe au suivant ('solar' : texte de Lance-Soleil)
  //   rampage   frappe 2 à 3 tours de suite sans choisir, puis devient confus
  //   pivot     revient dans sa Poké Ball après avoir frappé (Demi-Tour)
  //   force     l'adversaire est renvoyé et remplacé au hasard (Cyclone)
  //   spin      Tour Rapide : enlève les pièges et les picots de son côté
  //   hazard    'spikes' / 'tspikes' : posés du côté adverse
  //   weather   météo ('hail')
  //   sub       Clonage · ring : Anneau Hydro · tox : poison grave
  //   magnitude puissance au hasard (10 à 150) · gyro / electro : selon les vitesses
  //   physDef   attaque spéciale qui vise la Défense (Choc Psy) · hex : ×2 sur un Pokémon avec un statut
  //   sucker    échoue si l'adversaire n'attaque pas · crush : selon les PV de la cible (Presse)
  //   halfHp    la moitié des PV de la cible · hpScale : plus faible quand le lanceur est blessé
  //   selfSt    les changements de stats sont pour le lanceur
  fix: {
    'dragon-rage': { fixed: 40 },
    'night-shade': { fixed: 'level' },
    'hyper-beam': { recharge: 1 }, 'blast-burn': { recharge: 1 }, 'hydro-cannon': { recharge: 1 },
    'frenzy-plant': { recharge: 1 }, 'roar-of-time': { recharge: 1 },
    'solar-beam': { charge: 'solar' }, 'geomancy': { charge: 'geo' }, 'shadow-force': { charge: 'shadow' },
    'outrage': { rampage: 1 },
    'u-turn': { pivot: 1 },
    'whirlwind': { force: 1 },
    'rapid-spin': { spin: 1 },
    'spikes': { hazard: 'spikes' }, 'toxic-spikes': { hazard: 'tspikes' },
    'hail': { weather: 'hail' },
    'substitute': { sub: 1 }, 'aqua-ring': { ring: 1 },
    'toxic': { tox: 1 },
    'magnitude': { magnitude: 1 }, 'gyro-ball': { gyro: 1 }, 'electro-ball': { electro: 1 },
    'psyshock': { physDef: 1 }, 'secret-sword': { physDef: 1 },
    'hex': { hex: 1 }, 'sucker-punch': { sucker: 1 }, 'crush-grip': { crush: 1 },
    'natures-madness': { halfHp: 1 }, 'dragon-energy': { hpScale: 1 },
    'make-it-rain': { selfSt: 1 }, 'armor-cannon': { selfSt: 1 },
    'lunar-blessing': { heal: 25, cure: 1 }
  }
};
