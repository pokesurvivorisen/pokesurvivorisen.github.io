/* ============ items.js — objetos equipables (uno por run) ============
 * Se encuentran en los cofres (a veces en los normales, a menudo en los de
 * candado) y los sueltan los jefes. Sólo puedes llevar UNO; si encuentras
 * otro, eliges con cuál quedarte. Duran lo que dura la run.
 * FORK : la mejora « Bolsa de objetos » (data/upgrades.js) en deja porter 2 puis 3
 * (player.items) ; un objet permanent acheté dans la boutique (data/shop.js, save.pitem)
 * est porté dès le début de chaque partie avec ce Pokémon.
 *
 *   on(pl)   se lo pones (lo que hace mientras lo llevas)
 *   off(pl)  se lo quitas (deshace lo de on)
 * Los que reaccionan a algo (golpe mortal, daño hecho...) los mira el
 * jugador con pl.hasItem(id).
 */
G.Items = (() => {
  const LIST = [
    { id: 'leftovers', name: 'Restos', desc: 'Recuperas un 1,5% de tu vida por segundo.',
      on: p => { p.regenFlat += p.maxHp * 0.015; p._itemRegen = p.maxHp * 0.015; },
      off: p => { p.regenFlat -= p._itemRegen || 0; } },
    { id: 'choiceband', name: 'Cinta Elección', desc: '+40% de daño, pero no puedes cambiar de movimiento.',
      on: p => { p.atkMul *= 1.4; }, off: p => { p.atkMul /= 1.4; } },
    { id: 'quickclaw', name: 'Garra Rápida', desc: '-20% de recarga en todos tus movimientos.',
      on: p => { p.cdMul *= 0.8; }, off: p => { p.cdMul /= 0.8; } },
    { id: 'focussash', name: 'Banda Focus', desc: 'Un golpe que te dejaría KO te deja con 1 de vida (cada 60 s).',
      on: () => {}, off: () => {} },
    { id: 'shellbell', name: 'Cascabel Concha', desc: 'Recuperas vida con el daño que haces.',
      on: () => {}, off: () => {} },
    { id: 'amuletcoin', name: 'Moneda Amuleto', desc: '+50% de Pokémonedas al acabar la run.',
      on: p => { p.coinMul *= 1.5; }, off: p => { p.coinMul /= 1.5; } },
    { id: 'luckyegg', name: 'Huevo Suerte', desc: '+30% de experiencia.',
      on: p => { p.xpMul *= 1.3; }, off: p => { p.xpMul /= 1.3; } },
    { id: 'lifeorb', name: 'Vidasfera', desc: '+30% de daño, pero cada ataque te quita un poco de vida.',
      on: p => { p.atkMul *= 1.3; }, off: p => { p.atkMul /= 1.3; } },
    { id: 'choicescarf', name: 'Pañuelo Elección', desc: '+35% de velocidad.',
      on: p => { p.spdMul *= 1.35; }, off: p => { p.spdMul /= 1.35; } },
    { id: 'rockyhelmet', name: 'Casco Dentado', desc: 'Los que te golpean cuerpo a cuerpo reciben daño.',
      on: () => {}, off: () => {} },
    { id: 'assaultvest', name: 'Chaleco Asalto', desc: '+20% de reducción de daño recibido.',
      on: p => { p.dmgReduce += 0.2; }, off: p => { p.dmgReduce -= 0.2; } },
    // FORK (30/11/2026) : objets de plus. `icon` : une icône existante (js/ui/icons.js), à
    // défaut de dessin propre ; sans `icon`, c'est l'id.
    { id: 'scopelens', icon: 'star', name: 'Periscopio', desc: '+10% de probabilidad de golpe crítico.',
      on: p => { p.critChance += 0.1; }, off: p => { p.critChance -= 0.1; } },
    { id: 'brightpowder', icon: 'shiny', name: 'Polvo Brillo', desc: 'Esquivas un 10% de los golpes.',
      on: p => { p.dodge += 0.1; }, off: p => { p.dodge -= 0.1; } },
    { id: 'bigroot', icon: 'sprout', name: 'Raíz Grande', desc: 'Recuperas 2 de vida por segundo.',
      on: p => { p.regenFlat += 2; }, off: p => { p.regenFlat -= 2; } },
    { id: 'muscleband', icon: 'fist', name: 'Cinta Fuerte', desc: '+15% de daño.',
      on: p => { p.atkMul *= 1.15; }, off: p => { p.atkMul /= 1.15; } },
    { id: 'magnetitem', icon: 'magnet', name: 'Imán', desc: 'Atraes los objetos del suelo desde un 60% más lejos.',
      on: p => { p.magnet *= 1.6; }, off: p => { p.magnet /= 1.6; } }
  ];
  const BY = {};
  for (const it of LIST) BY[it.id] = it;
  /** FORK : icône d'un objet (son `icon`, sinon son id). */
  const icon = id => (BY[id] && BY[id].icon) || id;

  /** Uno al azar, distinto del que ya llevas (FORK : `except` peut être une liste). */
  function roll(except) {
    const no = Array.isArray(except) ? except : [except];
    const pool = LIST.filter(i => !no.includes(i.id));
    return G.U.pick(pool.length ? pool : LIST).id;
  }

  return { LIST, BY, roll, icon };
})();
