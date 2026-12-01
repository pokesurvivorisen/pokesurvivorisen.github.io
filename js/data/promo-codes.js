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
  pikachu: { tL: 3, coins: 50000 }
};
