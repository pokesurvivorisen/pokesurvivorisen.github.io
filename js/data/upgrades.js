/* ============ upgrades.js — mejoras permanentes entre runs ============
 * Se compran con Pokémonedas en el menú. `per` es lo que da cada nivel.
 */
G.Upgrades = (() => {
  const LIST = [
    { id: 'hp',     icon: 'heart', name: 'Vitalidad',      unit: '+8 vida',            max: 10, base: 60,  grow: 1.35 },
    { id: 'atk',    icon: 'fist', name: 'Fuerza',         unit: '+4% daño',           max: 10, base: 80,  grow: 1.38 },
    { id: 'spd',    icon: 'boot', name: 'Zancada',        unit: '+3% velocidad',      max: 8,  base: 70,  grow: 1.4 },
    { id: 'cd',     icon: 'clock', name: 'Reflejos',       unit: '-3% recarga',        max: 8,  base: 90,  grow: 1.42 },
    { id: 'def',    icon: 'shield', name: 'Coraza',         unit: '+2% defensa',        max: 8,  base: 80,  grow: 1.4 },
    { id: 'regen',  icon: 'sprout', name: 'Síntesis',       unit: '+0.2 vida/s',        max: 5,  base: 120, grow: 1.5 },
    { id: 'magnet', icon: 'magnet', name: 'Imán',           unit: '+12% recogida',      max: 6,  base: 50,  grow: 1.4 },
    { id: 'xp',     icon: 'book', name: 'Sabiduría',      unit: '+5% experiencia',    max: 8,  base: 100, grow: 1.42 },
    { id: 'coins',  icon: 'coin', name: 'Fortuna',        unit: '+8% Pokémonedas',    max: 8,  base: 120, grow: 1.45 },
    { id: 'moves',  icon: 'cards', name: 'Repertorio',     unit: 'Empiezas con 2 movimientos', max: 1, base: 1500, grow: 1 },
    { id: 'crit',   icon: 'star', name: 'Golpe Crítico',  unit: '+3% de críticos (x1,5 de daño)', max: 10, base: 90, grow: 1.4 },
    { id: 'reroll', icon: 'up', name: 'Cambio de cartas', unit: '+1 cambio de cartas de nivel por run', max: 5, base: 150, grow: 1.6 },
    { id: 'ban',    icon: 'ban', name: 'Veto',           unit: 'Bloquea 1 movimiento: no te sale en las cartas', max: 3, base: 300, grow: 1.9 },
    // 19-10-2026: se compra una vez y luego se elige gratis (save.pstart, ver G.startMoveOf).
    { id: 'start',  icon: 'cursor', name: 'Movimiento inicial', unit: 'Eliges con qué ataque empiezas la partida', max: 1, base: 400, grow: 1 },
    // 20-10-2026: igual, para el segundo de Repertorio (save.pstart2, ver G.startMove2Of). Sin Repertorio no se compra.
    { id: 'start2', icon: 'cursor', name: 'Segundo movimiento inicial', unit: 'Eliges el segundo ataque con el que empiezas (necesita Repertorio)', max: 1, base: 400, grow: 1, needs: 'moves' },
    // FORK (30/11/2026), comme les autres : par Pokémon (save.pupg[dex]).
    // `tab` : onglet de l'écran Mejoras ('items' Objetos, 'buddy' Compañero ; sinon le premier).
    // `prices` : prix fixes de chaque niveau (sans PRICE_K), à la place de base/grow.
    // Bolsa de objetos : 5 000 pour un 2e objet à la fois, 15 000 pour un 3e (grow 3), × PRICE_K.
    { id: 'items',  tab: 'items', icon: 'bag', name: 'Bolsa de objetos', unit: '+1 objeto a la vez (2, luego 3)', max: 2, base: 5000, grow: 3 },
    // Objets de départ : le 1er est toujours là ; le 2e (500 000) et le 3e (1 000 000) s'achètent.
    // On les choisit parmi les objets permanents de la Mochila (data/shop.js : startItemsOf).
    { id: 'startItems', tab: 'items', icon: 'bag', name: 'Más objetos iniciales', unit: 'Un objeto inicial más (el 2.º, luego el 3.º)', max: 2, prices: [500000, 1000000], needs: 'items' },
    // Petit compagnon (data/buddy.js) : 200 000 pour ce Pokémon ; on le choisit et l'améliore dans l'onglet.
    { id: 'buddy',  tab: 'buddy', icon: 'ball2', name: 'Compañero', unit: 'Un Pokémon pequeño te sigue y dispara solo', max: 1, prices: [200000] },
    { id: 'revive', icon: 'berry', name: 'Segunda oportunidad', unit: 'Una vez por partida, al caer vuelves con la mitad de la vida', max: 1, base: 8000, grow: 1 },
    { id: 'dodge',  icon: 'shiny', name: 'Evasión', unit: '+2% de esquivar un golpe', max: 5, base: 200, grow: 1.5 },
    { id: 'steal',  icon: 'heart', name: 'Absorción', unit: '+0,5% del daño que haces, en vida', max: 5, base: 250, grow: 1.5 },
    { id: 'boss',   icon: 'crown', name: 'Cazajefes', unit: '+6% de daño a jefes y legendarios', max: 5, base: 300, grow: 1.5 },
    // Vista lejana : la caméra recule à chaque niveau (perks.viewZoom : 1 + VIEW_STEP × niveau ;
    // 03/12/2026 : +12,5 % de vue à chaque achat, 4 achats : ×1,125 / ×1,25 / ×1,375 / ×1,5 (02/12 : ×2 ; 01/12 : ×3 ; avant ×1,3).
    { id: 'view',   icon: 'cursor', name: 'Vista lejana', unit: 'Ves un 12,5 % más lejos con cada compra', max: 4, prices: [10000, 20000, 40000, 80000] }
  ];
  const BY = {};
  for (const u of LIST) BY[u.id] = u;

  // FORK (30/11/2026) : toutes les améliorations coûtent PRICE_K fois plus cher qu'à l'origine
  // (on gagnait trop vite de quoi tout acheter). Les niveaux déjà achetés restent.
  const PRICE_K = 5;
  // FORK : Vista lejana : recul de la caméra par niveau (0,1 jusqu'au 01/12/2026).
  const VIEW_STEP = 0.125;         // +12,5 % de vue par amélioration achetée (03/12/2026 : ×1,5 au maximum avec 4 achats ; 0,25 et ×2 le 02/12)

  function cost(id, lvl) {
    const u = BY[id];
    if (u.prices) return u.prices[Math.min(lvl, u.prices.length - 1)];   // (FORK : prix fixes)
    return Math.round(u.base * PRICE_K * Math.pow(u.grow, lvl) / 10) * 10;
  }

  /** Niveles comprados -> modificadores para G.Player. */
  function perks(levels = {}) {
    // Nunca por encima del máximo (una partida editada a mano no da más poder).
    const L = id => Math.max(0, Math.min(BY[id].max, Math.floor(+levels[id] || 0)));
    return {
      hp: L('hp') * 8,
      atkMul: 1 + L('atk') * 0.04,
      spdMul: 1 + L('spd') * 0.03,
      cdMul: 1 - L('cd') * 0.03,
      dmgReduce: L('def') * 0.02,
      regen: L('regen') * 0.2,
      magnetMul: 1 + L('magnet') * 0.12,
      xpMul: 1 + L('xp') * 0.05,
      coinMul: 1 + L('coins') * 0.08,
      startMoves: 1 + L('moves'),
      crit: L('crit') * 0.03,
      rerolls: L('reroll'),
      bans: L('ban'),
      // FORK : voir js/entities/player.js
      itemSlots: 1 + L('items'),
      startItems: 1 + L('startItems'),
      buddy: L('buddy'),
      revives: L('revive'),
      dodge: L('dodge') * 0.02,
      lifesteal: L('steal') * 0.005,
      bossMul: 1 + L('boss') * 0.06,
      viewZoom: 1 + L('view') * VIEW_STEP
    };
  }

  /**
   * FORK : recul de caméra en partie pour le Pokémon `dex` : celui choisi au curseur de la Vista
   * lejana (save.pview[dex], menu Mejoras), jamais au-delà de ce qui est acheté (perks.viewZoom).
   */
  function viewOf(dex, perks) {
    const max = (perks && perks.viewZoom) || 1, s = G.DB && G.DB.save;
    const v = s && s.pview && +s.pview[dex];
    return v >= 1 ? Math.min(max, v) : max;
  }

  /** FORK : garde le recul choisi `v` pour `dex` (au maximum `max`, on l'efface : les achats suivants comptent). */
  function setView(dex, v, max) {
    const s = G.DB.save;
    v = Math.round(v * 1000) / 1000;
    s.pview = s.pview || {};
    if (v >= max - 1e-6) delete s.pview[dex]; else s.pview[dex] = v;
    G.DB.commit();
  }
  const fmtView = v => '×' + (+v).toLocaleString(G.I18n.locale, { minimumFractionDigits: 1, maximumFractionDigits: 2 });

  return { LIST, BY, VIEW_STEP, cost, perks, viewOf, setView, fmtView };
})();
