/* ============ economy.js — tickets, gacha et casino (données) ============
 * FORK PokéSurvivor ISEN. Toutes les valeurs d'équilibrage de l'économie sont ici.
 * Entre parenthèses : la valeur du jeu d'origine.
 *
 * Trois sortes de tickets (save.tickets) :
 *   t1   ticket          1 tirage au gacha (on tire de 10 en 10)
 *   t10  ticket ×10      10 tirages d'un coup
 *   tL   Ticket Légendaire (nouveau) : 100 tirages d'un coup pour un seul ticket
 */
G.ECONOMY = {
  // Pokémonedas de fin de partie : multiplicateur pour tout le monde, quels que soient
  // la difficulté, le niveau et les améliorations (s'ajoute à Fortune et à la difficulté).
  // 2 depuis le 02/12/2026 (avant : 1).
  coinGain: 2,

  gacha: {
    // Chances par tirage : [rareté, poids]. 5★ = Légendaire (1,5 %, et 3★ 17 %) :
    // divisé par deux en échange de beaucoup plus de tickets.
    rates: [[1, 45], [2, 30], [3, 17.75], [4, 6.5], [5, 0.75]],
    pity5: 70,                       // tirages sans 5★ dans un banner avant un 5★ garanti (70)
    // Ticket Légendaire : UN ticket = `legendPulls` tirages d'un coup (100 = comme un ×100 :
    // dix ×10 avec chacun son Épique assurée). Comptent pour le pity comme des tirages normaux.
    legendPulls: 100,
    // true = chaque tirage avec les chances ci-dessous (4★ minimum, 20 % de 5★) au lieu des
    // chances normales. Avec 100 tirages, cela ferait ~20 Légendaires par ticket.
    legendBoost: false,
    legendRates: [[4, 80], [5, 20]],
    // Shiny au gacha : `shiny` de base, + `shinyCharm` par Amulette Iris (une par région dont la
    // Pokédex est complète), sur TOUS les banners et cumulable (02/12/2026 ; avant : 2 % seulement
    // sur le banner de la région). Les 9 régions : 1 % + 9 × 2 % = 19 %.
    shiny: 0.01,
    shinyCharm: 0.02
  },

  // Tickets trouvés en partie (environ deux fois plus qu'avant, plus le Ticket Légendaire).
  drops: {
    ticketRate: 1 / 200,             // ticket sur un Pokémon normal vaincu (1/400)
    bossT10: 2 / 3,                  // ticket ×10 sur un boss (1/3)
    legendT10: 1,                    // ticket ×10 sur le légendaire d'une faille (1/2)
    bossTL: 0.08,                    // Ticket Légendaire sur un boss (nouveau)
    legendTL: 0.35,                  // Ticket Légendaire sur le légendaire d'une faille (nouveau)
    riftT1: 6,                       // tickets semés par le légendaire de la faille (3)
    bigChestT1: [2, 6],              // tickets dans un coffre à cadenas, min-max ([1, 3])
    bigChestT10: 0.30,               // chance d'un ticket ×10 dans ce coffre (0,15)
    bigChestTL: 0.05,                // chance d'un Ticket Légendaire dans ce coffre (nouveau)
    lostT1: 2,                       // tickets pour avoir ramené le Pokémon perdu (1)
    thiefGold: 0.40,                 // chance que le voleur soit Gholdengo (ticket ×10) plutôt que Miaouss (0,25)
    thiefTL: 0.25                    // chance que Gholdengo porte aussi un Ticket Légendaire (nouveau)
  },

  // Casino Rocket (menu principal) : celui de l'événement Team Rocket du jeu d'origine,
  // repris du port Godot de JayElDragon (licence MIT, voir js/ui/rocket-casino.js).
  // Les valeurs sont celles de l'original ; seuls les prix qui n'existent pas ici
  // (estela Team Rocket, skin Mewtwo Obsidiana) sont remplacés par des Tickets Légendaires
  // et Pikachu shiny. Les mises sont en Pokémonedas.
  casino: {
    bets: [1000, 5000, 10000],
    // FORK : tours gratuits de la machine à sous (save.casinoFree) et de la roulette
    // (save.casinoFreeR), donnés par un code promo (js/data/promo-codes.js : `spins`, `rspins`) :
    // chacun se joue avec cette mise, sans rien payer.
    freeBet: 10000,
    // Parties par jeu et par visite. null = illimité tant qu'on a des pièces (choix du fork).
    // L'original : { slots: 3, voltorb: 3, race: 3, roulette: 3, pika: 1 }.
    limits: null,
    // Machine à sous : fréquence de chaque symbole sur un rouleau, et gain (× la mise)
    // pour 3 identiques. Une paire rend la mise. Retour moyen ≈ 85 % (Voltorb ≤ 87,5 %, course ≈ 88 %).
    slotWeights: { ball: 7, ball2: 5, ball3: 4, ballLux: 2, ball4: 2, R: 6 },
    slotPay3: { ball: 3, ball2: 5, ball3: 8, ballLux: 12, ball4: 18, R: 20 },
    jackpotTL: 1,                    // RRR : en plus, Tickets Légendaires (origine : une estela cosmétique)
    // Voltorb escondido : 9 Poké Balls, 2 Voltorb ; le gain après chaque Poké Ball sûre.
    voltorbs: 2,
    voltMult: [1.1, 1.5, 2.0, 3.0, 5.0, 10.0, 20.0],
    // Carrera Rocket : [Pokémon, gain × la mise]. Chances ∝ 1/gain (retour ≈ 88 %).
    runners: [[53, 2], [19, 3], [23, 5], [109, 10]],      // Persian, Rattata, Ekans, Koffing
    // Atrapa a Pikachu : prix d'entrée et récompense (origine : skin Mewtwo Obsidiana).
    pikaCost: 10000,
    pikaPrize: { shiny: 25, tL: 2 },  // Pikachu shiny (s'il manque) et des Tickets Légendaires
    // Plan B : sosies (sauf Mimikyu, 778, qui s'ajoute dès la 2ᵉ manche) ;
    // manches [nombre de Pokémon, secondes, vitesse].
    lookalikes: [172, 26, 311, 312, 417, 587, 702, 777, 877, 921],
    finds: [[6, 5.0, 30], [8, 4.0, 50], [10, 3.5, 70]],
    netShots: 3, netTime: 10,         // Plan C : filets, et secondes avant que Pikachu s'échappe
    // Ruleta Rocket (FORK, nouveau jeu) : roulette européenne 0-36. Gain = mise × valeur
    // (mise comprise). Retour moyen 36/37 ≈ 97 % quel que soit le pari.
    roulette: { color: 2, parity: 2, half: 2, dozen: 3, number: 36 },
    // Blackjack Rocket (FORK, nouveau jeu, js/ui/casino-cards.js) : règles classiques.
    // Gains mise comprise : gagner = ×2, égalité = ×1, blackjack = `natural` (2,5 = 3 pour 2).
    // Doubler sur deux cartes, séparer une paire une fois, pas d'assurance.
    // Retour moyen ≈ 99 % en jouant bien (moins en jouant au hasard).
    blackjack: {
      decks: 6,                       // jeux de 52 cartes dans le sabot
      reshuffle: 0.25,                // on rebat quand il reste moins de ce quart du sabot
      natural: 2.5,                   // blackjack d'entrée (2,5 = 3:2 ; 2,2 = 6:5, plus dur)
      hitSoft17: false                // true = Miaouss tire aussi sur 17 « souple » (As + 6)
    },
    // Póker Rocket (FORK, nouveau jeu) : vidéo-poker, un jeu de 52 cartes, trois tours :
    // la donne puis `draws` échanges (on garde des cartes et on change les autres à chaque fois).
    // Gain = mise × valeur (mise comprise) ; une main absente de `pays` ne gagne rien.
    // Avec deux échanges, la table « Jacks or Better » (paire de valets ×1, double paire ×2...)
    // rendrait ~165 % des mises : d'où cette table, qui commence à la double paire (rend la mise)
    // et rend ≈ 93 % en jouant bien (simulation, 02/12/2026). Avec `draws: 1`, reprendre
    // [['royal', 250], ['sflush', 50], ['quads', 25], ['full', 8], ['flush', 5], ['straight', 4],
    //  ['trips', 3], ['twopair', 2], ['jacks', 1]] (≈ 96 %).
    poker: {
      draws: 2,
      pays: [['royal', 250], ['sflush', 50], ['quads', 20], ['full', 5], ['flush', 4],
             ['straight', 3], ['trips', 2], ['twopair', 1]]
    }
  }
};
