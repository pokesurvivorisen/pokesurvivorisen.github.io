/* ============ buddy.js — le petit compagnon qui te suit (données) ============
 * FORK PokéSurvivor ISEN. Interrupteur : G.FORK.features.buddy. Code : js/entities/buddy.js ;
 * menu (Mejoras > Compañero : le choisir, l'améliorer) : js/ui/buddy-ui.js.
 *
 * Débloqué pour un Pokémon par sa mejora « Compañero » (js/data/upgrades.js, 200 000), le
 * compagnon est un de tes Pokémon, en tout petit, qui suit ce Pokémon pendant la partie et
 * tire tout seul sur l'ennemi le plus proche (un projectile de son premier type). Il ne prend
 * pas de coups. Sauvegarde : save.pbuddy[dex] { dex, on, upg: { id -> niveau } } (core/db.js).
 * Pas en duel. En coop, tes coéquipiers le voient aussi (01/12/2026) ; ses tirs touchent pour tout le monde.
 *
 *   price        (plus utilisé : le prix est celui de la mejora « Compañero »)
 *   scale        × la taille d'un Pokémon joueur
 *   follow       dist : distance à laquelle il suit ; speed : × la vitesse de ton Pokémon
 *   atk          dmg : dégâts de base d'un tir, × l'Attaque de base de SON Pokémon ; cd : secondes
 *                entre deux tirs ; range : portée (px) ; speed : vitesse du tir (px/s)
 *   grow         FORK (01/12/2026) : il progresse avec toi pendant la partie, à chaque niveau que
 *                tu prends (au niveau 1, rien) : dmg +x de dégâts · cd −x de recharge (jamais
 *                sous cdMin × la recharge) · range +x de portée · un tir de plus tous les
 *                shotsEvery niveaux (au plus shotsMax en plus) · move +x de vitesse pour te
 *                suivre · size +x de taille (au plus sizeMax en plus)
 *   upgrades     améliorations (comme js/data/upgrades.js : prix = base × grow^niveau)
 */
G.BUDDY = {
  price: 200000,
  scale: 0.55,
  follow: { dist: 72, speed: 1.3 },                        // (01/12/2026 : 44 → 72 px, 1,15 → 1,3)
  atk: { dmg: 7, cd: 0.7, range: 320, speed: 340 },        // (01/12/2026 : tire plus souvent et plus loin ; dmg 9 → 7, cd 1,2 → 0,7)
  grow: { dmg: 0.06, cd: 0.01, cdMin: 0.45, range: 0.01, shotsEvery: 15, shotsMax: 2, move: 0.005, size: 0.008, sizeMax: 0.3 },
  upgrades: [
    { id: 'pow',   icon: 'fist',  name: 'Fuerza del compañero',  unit: '+20% de daño',       max: 10, base: 8000,  grow: 1.45 },
    { id: 'rate',  icon: 'clock', name: 'Ritmo del compañero',   unit: '-6% de recarga',     max: 8,  base: 10000, grow: 1.5 },
    { id: 'range', icon: 'cursor', name: 'Alcance del compañero', unit: '+12% de alcance',   max: 5,  base: 6000,  grow: 1.5 },
    { id: 'multi', icon: 'cards', name: 'Ráfaga del compañero',  unit: '+1 disparo a la vez', max: 2, base: 50000, grow: 2.5 }
  ]
};
