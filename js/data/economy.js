/* ============ economy.js — tickets, gacha et casino (données) ============
 * FORK PokéSurvivor ISEN. Toutes les valeurs d'équilibrage de l'économie sont ici.
 * Entre parenthèses : la valeur du jeu d'origine.
 *
 * Trois sortes de tickets (save.tickets) :
 *   t1   ticket          1 tirage au gacha (on tire de 10 en 10)
 *   t10  ticket ×10      10 tirages d'un coup
 *   tL   Ticket Légendaire (nouveau) : 1 tirage avec de bien meilleures chances
 */
G.ECONOMY = {
  gacha: {
    // Chances par tirage : [rareté, poids]. 5★ = Légendaire (1,5 %, et 3★ 17 %) :
    // divisé par deux en échange de beaucoup plus de tickets.
    rates: [[1, 45], [2, 30], [3, 17.75], [4, 6.5], [5, 0.75]],
    pity5: 70,                       // tirages sans 5★ dans un banner avant un 5★ garanti (70)
    // Ticket Légendaire : 4★ minimum, 20 % de 5★. Compte pour le pity comme un tirage normal.
    legendRates: [[4, 80], [5, 20]]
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

  // Casino (menu principal) : on mise des Pokémonedas.
  casino: {
    bets: [10, 50, 100, 500],        // mises possibles
    // Machine à sous : 3 rouleaux. Symboles du plus courant au plus rare ; le dernier est
    // le « légendaire du jour » (il change chaque jour, tiré dans `jackpotPool`).
    // weight : fréquence sur un rouleau · x3 : gain (× la mise) pour 3 identiques ·
    // x2 : gain pour exactement 2 identiques. Avec ces valeurs, on récupère en moyenne
    // 92 % de ce qu'on mise (le casino ne fabrique pas de pièces) ; jackpot ≈ 1 sur 4 600.
    symbols: [
      { dex: 129, weight: 30, x3: 5,   x2: 0.25 },   // Magicarpe
      { dex: 52,  weight: 24, x3: 8,   x2: 1 },      // Miaouss
      { dex: 25,  weight: 18, x3: 12,  x2: 1.5 },    // Pikachu
      { dex: 133, weight: 13, x3: 25,  x2: 2 },      // Évoli
      { dex: 143, weight: 9,  x3: 50,  x2: 2.5 },    // Ronflex
      { dex: 0,   weight: 6,  x3: 150, x2: 4 }       // légendaire du jour (dex choisi chaque jour)
    ],
    jackpotTL: 1,                    // Tickets Légendaires en plus pour 3 légendaires du jour
    jackpotPool: [144, 145, 146, 150, 151, 243, 244, 245, 249, 250, 251, 377, 378, 379, 380, 381, 382, 383, 384, 385],
    // Quitte ou double, après un gain : 2 Poké Balls, une seule cache le double.
    doubleChance: 0.5,               // chance de doubler (0,5 = équitable)
    doubleMax: 5                     // nombre de « quitte ou double » d'affilée au maximum
  }
};
