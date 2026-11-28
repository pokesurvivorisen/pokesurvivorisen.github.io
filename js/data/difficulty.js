/* ============ difficulty.js — niveaux de difficulté (données) ============
 * FORK PokéSurvivor ISEN. Choisis sous « Jouer » dans le menu ; chacun se débloque en
 * survivant `unlockTime` secondes dans le précédent. Logique : js/systems/difficulty.js.
 *
 *   mul      × vie et × dégâts des ennemis, boss et légendaires (tirs et zones compris)
 *   names    nom dans chaque langue (pas de clé de traduction : « Infierno » est aussi une attaque)
 *   reward   × pièces de fin de partie, × expérience des ennemis, × tickets ramassés
 *            (tickets jaunes et ×10 ; les Tickets Légendaires seulement si legendTickets)
 */
G.DIFFICULTY = {
  unlockTime: 900,            // 15 min dans la difficulté précédente pour débloquer la suivante
  legendTickets: false,       // true = les Tickets Légendaires ramassés sont aussi multipliés
  rankedOnly: 'normal',       // seule cette difficulté compte pour le classement (temps comparables)
  levels: [
    { id: 'normal', mul: 1, reward: 1, color: '#cfe0ff',
      names: { es: 'Normal', en: 'Normal', fr: 'Normal', it: 'Normale', 'pt-BR': 'Normal', 'zh-Hans': '普通', 'zh-Hant': '普通' } },
    { id: 'hard', mul: 2, reward: 2, color: '#ffd23f',
      names: { es: 'Difícil', en: 'Hard', fr: 'Difficile', it: 'Difficile', 'pt-BR': 'Difícil', 'zh-Hans': '困难', 'zh-Hant': '困難' } },
    { id: 'nightmare', mul: 4, reward: 4, color: '#c47bff',
      names: { es: 'Pesadilla', en: 'Nightmare', fr: 'Cauchemar', it: 'Incubo', 'pt-BR': 'Pesadelo', 'zh-Hans': '噩梦', 'zh-Hant': '噩夢' } },
    { id: 'hell', mul: 10, reward: 10, color: '#ff5f3d',
      names: { es: 'Infierno', en: 'Hell', fr: 'Enfer', it: 'Inferno', 'pt-BR': 'Inferno', 'zh-Hans': '地狱', 'zh-Hant': '地獄' } }
  ]
};
