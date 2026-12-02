/* ============ promo-codes.js — codes promo (bouton « Code » en haut) ============
 * FORK PokéSurvivor ISEN. Chaque code ne sert qu'UNE fois par compte (gardé dans
 * save.codes, y compris entre appareils). On l'écrit sans se soucier des majuscules
 * ni des espaces autour.
 *
 * Pour ajouter un code : une ligne de plus, en minuscules.
 *   coins  Pokémonedas · t1  tickets (jaunes) · t10  tickets ×10 (violets) ·
 *   tL     Tickets Légendaires
 *   spins  tours gratuits de la machine à sous du Casino Rocket, à la mise de
 *          G.ECONOMY.casino.freeBet (js/data/economy.js)
 *   rspins giros gratuits de la roulette du Casino Rocket, à la même mise
 *   bjspins / pkspins  mains gratuites du blackjack / du poker, à la même mise
 *   until  (facultatif) dernier jour de validité, 'AAAA-MM-JJ'
 *   enabled: false  pour le désactiver sans le supprimer
 *
 * Attention : le jeu tourne entièrement dans le navigateur, donc ce fichier est
 * public (dépôt GitHub, code du site). Un code n'est pas un secret.
 */
G.PROMO_CODES = {
  saucisse: { t1: 100, t10: 10, tL: 1 },
  merguez: { coins: 50000 },
  chipo: { tL: 10, coins: 50000 },
  cotelette: { spins: 50 },
  chorizo: { rspins: 50 },
  // Les panneaux secrets aux quatre coins du salon global (data/plaza.js : decor.layout.signs).
  dracaufeu: { tL: 3, coins: 50000 },
  tortank: { tL: 3, coins: 50000 },
  florizarre: { tL: 3, coins: 50000 },
  pikachu: { tL: 3, coins: 50000 },
  // Les dix panneaux cachés du grand salon (02/12/2026, codes du barbecue ; data/plaza.js : decor.layout) :
  // 10 à 20 parties gratuites d'un jeu du casino.
  brochette: { bjspins: 20 },        // au fond d'une impasse du labyrinthe de haies
  grillade: { pkspins: 15 },         // au fond de la grotte du nord-est
  braise: { rspins: 20 },            // au fond de la grotte de l'ouest
  marinade: { spins: 18 },           // au fond de la grotte du sud-est
  entrecote: { pkspins: 20 },        // derrière le temple
  charbon: { bjspins: 12 },          // derrière l'entrée de la grotte de l'ouest
  andouillette: { spins: 10 },       // derrière un étal du marché
  brasero: { pkspins: 10 },          // derrière une tente du camp
  plancha: { rspins: 12 },           // au fond de la forêt profonde
  travers: { rspins: 15 }            // derrière la grande rangée d'arbres, contre le mur
};
