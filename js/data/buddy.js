/* ============ buddy.js — le petit compagnon qui te suit (données) ============
 * FORK PokéSurvivor ISEN. Interrupteur : G.FORK.features.buddy. Code : js/entities/buddy.js ;
 * menu (Mejoras > Compañero : le choisir, l'améliorer) : js/ui/buddy-ui.js.
 *
 * Débloqué pour un Pokémon par sa mejora « Compañero » (js/data/upgrades.js, 200 000), le
 * compagnon est un de tes Pokémon, en tout petit, qui suit ce Pokémon pendant la partie et
 * tire tout seul sur l'ennemi le plus proche (un projectile de son premier type). Il ne prend
 * pas de coups. Sauvegarde : save.pbuddy[dex] { dex, on, upg: { id -> niveau } } (core/db.js).
 * Pas en duel. En coop, seul toi le vois (ses tirs, eux, touchent pour tout le monde).
 *
 *   price        (plus utilisé : le prix est celui de la mejora « Compañero »)
 *   scale        × la taille d'un Pokémon joueur
 *   follow       dist : distance à laquelle il suit ; speed : × la vitesse de ton Pokémon
 *   atk          dmg : dégâts de base d'un tir, × l'Attaque de base de SON Pokémon et
 *                × (1 + perLevel × ton niveau) pour qu'il reste utile ; cd : secondes entre
 *                deux tirs ; range : portée (px) ; speed : vitesse du tir (px/s)
 *   upgrades     améliorations (comme js/data/upgrades.js : prix = base × grow^niveau)
 */
G.BUDDY = {
  price: 200000,
  scale: 0.55,
  follow: { dist: 44, speed: 1.15 },
  atk: { dmg: 9, perLevel: 0.05, cd: 1.2, range: 260, speed: 320 },
  upgrades: [
    { id: 'pow',   icon: 'fist',  name: 'Fuerza del compañero',  unit: '+20% de daño',       max: 10, base: 8000,  grow: 1.45 },
    { id: 'rate',  icon: 'clock', name: 'Ritmo del compañero',   unit: '-6% de recarga',     max: 8,  base: 10000, grow: 1.5 },
    { id: 'range', icon: 'cursor', name: 'Alcance del compañero', unit: '+12% de alcance',   max: 5,  base: 6000,  grow: 1.5 },
    { id: 'multi', icon: 'cards', name: 'Ráfaga del compañero',  unit: '+1 disparo a la vez', max: 2, base: 50000, grow: 2.5 }
  ]
};
