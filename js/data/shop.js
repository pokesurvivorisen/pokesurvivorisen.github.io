/* ============ shop.js — Tienda Kecleon y Mochila ============
 * (20-10-2026, del PR #236 de TheAdro7, adaptado: sin niveles ni caramelos.)
 *
 * Se compra con Pokémonedas y lo comprado va a la Mochila:
 *   save.bag[id]     Menta, Cápsula Habilidad y Cápsula Habilidad Oculta
 *   save.tms[move]   MT sin usar (cada una se gasta al enseñarla: G.Mons.teach)
 * Las dos van en la libreta de las monedas (core/db.js): lo gastado en un
 * aparato no reaparece al fusionar con otro.
 *
 * MT a la venta: 8 cada día, iguales para todos (semilla: la fecha en España).
 * Si ninguna sirve a tu compañero, la última se cambia por una que sí aprenda.
 */
G.Shop = (() => {
  const ITEMS = {
    mint: { name: 'Menta', icon: 'mint', price: 1500,
            desc: 'Cambia la naturaleza de un Pokémon por la que tú elijas.' },
    cap:  { name: 'Cápsula Habilidad', icon: 'capsule', price: 1500,
            desc: 'Cambia la habilidad de un Pokémon por otra de las suyas (no la oculta).' },
    caph: { name: 'Cápsula Habilidad Oculta', icon: 'capsuleh', price: 5000, hidden: true,
            desc: 'Cambia la habilidad de un Pokémon por cualquiera de las suyas, también la oculta.' }
  };
  const ORDER = ['mint', 'cap', 'caph'];
  const DAILY = 8;

  // FORK (30/11/2026) : tickets du gacha à acheter avec des Pokémonedas (vont droit dans
  // save.tickets, comptés dans la libreta comme les autres).
  const TICKETS = {
    t1:  { name: 'Ticket', icon: 'ticket', price: 1500, desc: 'Una tirada del gacha.' },
    t10: { name: 'Ticket ×10', icon: 'ticket10', price: 13000, desc: 'Diez tiradas del gacha de golpe.' },
    tL:  { name: 'Ticket Legendario', icon: 'ticketL', price: 40000, desc: 'Muchas tiradas del gacha de golpe con un solo ticket.' }
  };
  const TICKET_ORDER = ['t1', 't10', 'tL'];
  // FORK : objets permanents : n'importe quel objet. Acheté, un exemplaire va dans la Mochila
  // (save.bag[id], dans la libreta comme le reste). Dans Mejoras > Objetos, on le met dans un
  // des OBJETS DE DÉPART d'un Pokémon (save.pitems[dex] : jusqu'à 3, selon sa mejora « Más
  // objetos iniciales ») : il le porte au début de chaque partie, dans la limite de sa Bolsa de
  // objetos. Un exemplaire = un emplacement : pour plusieurs, il en faut plusieurs.
  // Le retirer le remet dans la Mochila ('none' : emplacement vide, gardé pour la fusion).
  const PERM_PRICE = 100000;
  /** Ses objets de départ : [id | null, id | null, id | null]. */
  function startItemsOf(dex) {
    const s = save(), p = s && s.pitems && s.pitems[dex], l = p && Array.isArray(p[0]) ? p[0] : [];
    return [0, 1, 2].map(i => (G.Items.BY[l[i]] ? l[i] : null));
  }
  /** Le premier (compatibilité). */
  const permOf = dex => startItemsOf(dex).find(Boolean) || null;
  function setStarts(dex, l) {
    const s = save();
    s.pitems = s.pitems || {};
    s.pitems[dex] = [l.map(v => v || 'none'), Date.now()];
  }
  /** Met un exemplaire de la Mochila dans l'emplacement `slot` (l'ancien revient dans la Mochila). */
  function setStart(dex, slot, id) {
    const s = save(), l = startItemsOf(dex);
    if (!s || !G.Items.BY[id] || !G.DEX_BY[dex] || slot < 0 || slot > 2 || l.includes(id) || !take(id)) return false;
    if (l[slot]) s.bag[l[slot]] = Math.min(999, (s.bag[l[slot]] || 0) + 1);
    l[slot] = id;
    setStarts(dex, l);
    return true;
  }
  /** Vide l'emplacement `slot` (l'objet revient dans la Mochila). */
  function clearStart(dex, slot) {
    const s = save(), l = startItemsOf(dex), old = l[slot];
    if (!old) return false;
    s.bag = s.bag || {};
    s.bag[old] = Math.min(999, (s.bag[old] || 0) + 1);
    l[slot] = null;
    setStarts(dex, l);
    return true;
  }
  /** Objets permanents rangés dans la Mochila (pas encore donnés). */
  const permOwned = () => G.Items.LIST.filter(it => count(it.id) > 0).map(it => it.id);

  const save = () => G.DB.save;

  // ---------------- Mochila ----------------

  const count = id => { const s = save(); return (s && s.bag && s.bag[id]) || 0; };
  function take(id) {
    const s = save();
    if (!count(id)) return false;
    if (--s.bag[id] <= 0) delete s.bag[id];
    return true;
  }
  const tmCount = id => { const s = save(); return (s && s.tms && s.tms[id]) || 0; };
  function takeTm(id) {
    const s = save();
    if (!tmCount(id)) return false;
    if (--s.tms[id] <= 0) delete s.tms[id];
    return true;
  }

  // ---------------- MT del día ----------------

  /** Fecha de hoy en España (todos ven la misma tienda el mismo día). */
  function today() {
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())) p[x.type] = x.value;
    return p.year + p.month + p.day;
  }
  function rng(seed) {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  /** Las 8 MT a la venta hoy. */
  function dailyTms() {
    const all = Object.keys(G.TM_MOVES).sort(), r = rng('kecleon:' + today());
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    const list = all.slice(0, DAILY);
    const s = save(), dex = s && s.partner;
    if (dex && !list.some(id => G.Mons.canLearn(dex, id))) {
      const mine = G.Mons.learnable(dex).sort();
      if (mine.length) list[DAILY - 1] = mine[Math.floor(rng('kecleon:' + today() + ':' + dex)() * mine.length)];
    }
    return list;
  }
  const tmPrice = id => G.TM_PRICE[id] || 400;

  // ---------------- comprar ----------------

  /** Compra un objeto ('mint'...) o una MT ('tm:flamethrower'). → { ok, error? } */
  function buy(key) {
    const s = save();
    if (!s) return { ok: false };
    // FORK : tickets ('tk:t1'...) et objet permanent pour le compagnon ('perm:leftovers'...).
    if (key.startsWith('tk:')) {
      const id = key.slice(3), T = TICKETS[id];
      if (!T) return { ok: false };
      if (s.coins < T.price) return { ok: false, error: 'No tienes Pokémonedas suficientes.' };
      s.coins -= T.price;
      s.tickets[id] = (s.tickets[id] || 0) + 1;
      G.DB.commit();
      return { ok: true };
    }
    if (key.startsWith('perm:')) {
      const id = key.slice(5);
      if (!G.Items.BY[id]) return { ok: false };
      if (s.coins < PERM_PRICE) return { ok: false, error: 'No tienes Pokémonedas suficientes.' };
      s.coins -= PERM_PRICE;
      s.bag = s.bag || {};
      s.bag[id] = Math.min(999, (s.bag[id] || 0) + 1);      // dans la Mochila : à donner depuis la fiche
      G.DB.commit();
      return { ok: true };
    }
    const tm = key.startsWith('tm:') ? key.slice(3) : null;
    if (tm && !dailyTms().includes(tm)) return { ok: false, error: 'Esa MT ya no está a la venta.' };
    if (!tm && !ITEMS[key]) return { ok: false };
    const price = tm ? tmPrice(tm) : ITEMS[key].price;
    if (s.coins < price) return { ok: false, error: 'No tienes Pokémonedas suficientes.' };
    s.coins -= price;
    if (tm) { s.tms = s.tms || {}; s.tms[tm] = Math.min(999, (s.tms[tm] || 0) + 1); }
    else { s.bag = s.bag || {}; s.bag[key] = Math.min(999, (s.bag[key] || 0) + 1); }
    G.DB.commit();
    return { ok: true };
  }

  return { ITEMS, ORDER, count, take, tmCount, takeTm, dailyTms, tmPrice, buy, today, rng,   // (FORK : rng pour le village, systems/village.js)
           TICKETS, TICKET_ORDER, PERM_PRICE, permOf, startItemsOf, setStart, clearStart, permOwned };
})();
