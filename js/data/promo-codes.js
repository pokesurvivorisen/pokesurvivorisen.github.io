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
  // Les dix panneaux cachés du grand salon (02/12/2026, data/plaza.js : decor.layout.signs) :
  // 10 à 20 parties gratuites d'un jeu du casino.
  minotaure: { bjspins: 20 },        // au centre du labyrinthe de haies
  sylveroy: { pkspins: 15 },         // au fond de la forêt profonde
  murmure: { spins: 18 },            // derrière la rangée d'arbres, contre le mur
  meulefoin: { rspins: 12 },         // entre les bottes de foin du verger
  zarbiscuit: { pkspins: 20 },       // dans un fourré des ruines
  feudecamp: { bjspins: 12 },        // derrière une tente du camp
  caissetout: { spins: 10 },         // au milieu des caisses du marché
  rivelac: { rspins: 20 },           // dans un fourré sur l'autre rive du lac
  fontainebleau: { pkspins: 10 },    // dans un fourré du parc central
  ronce: { rspins: 15 }              // dans un roncier, en pleine campagne
};
