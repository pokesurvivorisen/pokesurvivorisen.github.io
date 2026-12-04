/* ============ village-ui.js — comptoirs des boutiques du village (FORK) ============
 * FORK PokéSurvivor ISEN. Le village : js/systems/village.js ; valeurs : js/data/village.js.
 *
 * En parlant à un marchand (E, Espace, ou en le touchant), une fenêtre par-dessus la Place :
 * son portrait, une boîte de dialogue comme dans les jeux (le texte s'écrit lettre à lettre ;
 * un clic l'affiche d'un coup) et ce qu'il propose :
 *   center   Centre Pokémon : soigner ses Pokémon, le cadeau du jour
 *   mart     Boutique : tickets du gacha, Menta et Cápsulas (prix de la Tienda Kecleon)
 *   ct       Salle des CT : les MT du jour (une en promo)
 *   bazaar   Bazar : objets de départ du jour (un en promo)
 *   cafe     Café : des boissons qui font courir plus vite sur la Place
 * Tant qu'elle est ouverte, ton Pokémon ne bouge pas (plaza-ui.js : modal). Échap la ferme.
 */
G.VillageUI = (() => {
  let box = null, shop = null, npc = null, typeT = 0;

  // Icônes des boissons du café (12 × 12, comme celles de G.Icons ; k = contour).
  Object.assign(G.Icons.UI, {
    drinkwater: { pal: { b: '#7fd0ff', d: '#3a8ad0', w: '#e8f8ff' }, rows: [
      '....kkkk....', '....kwwk....', '....kbbk....', '...kbbbbk...', '..kbwbbbbk..', '..kbwbbbbk..',
      '..kwwwwwwk..', '..kbbbbbbk..', '..kbwbbbbk..', '..kbbbbbdk..', '..kddddddk..', '...kkkkkk...'] },
    drinkmilk: { pal: { w: '#ffffff', s: '#c8c8d8', b: '#3a6ad8', y: '#ffd23f' }, rows: [
      '....kkkk....', '....kbbk....', '....kwwk....', '...kwwwwk...', '..kwwwwwsk..', '..kbbbbbbk..',
      '..kbyybbbk..', '..kbbbbbbk..', '..kwwwwwsk..', '..kwwwwwsk..', '..ksssssk...', '...kkkkkk...'] },
    drinksoda: { pal: { p: '#ff8ad8', d: '#c04aa0', w: '#ffe0f4', s: '#c8c8d8' }, rows: [
      '...kkkkkk...', '..ksssssk...', '..kppppppk..', '..kpwppppk..', '..kpwwwwpk..', '..kpwppppk..',
      '..kpwppppk..', '..kpwwwwpk..', '..kppppppk..', '..kpppppdk..', '..ksssssk...', '...kkkkkk...'] },
    drinklemon: { pal: { y: '#fff06a', d: '#e0b020', w: '#ffffff', r: '#ff5f6d', g: '#5fe08a' }, rows: [
      '.......kr...', '......kr....', '..kkkkrkkk..', '..kwwwrwwk..', '..kyyyryyk..', '..kywyyyyk..',
      '..kywyyggk..', '..kyyyyggk..', '...kyyyyk...', '...kyyydk...', '....kddk....', '....kkkk....'] }
  });
  const DRINK_ICON = { water: 'drinkwater', milk: 'drinkmilk', soda: 'drinksoda', lemon: 'drinklemon' };

  const GREET = {
    center: '¡Bienvenido al Centro Pokémon! ¿Quieres que cuide de tus Pokémon?',
    mart: '¡Bienvenido! Tenemos tickets y objetos. ¿Qué te llevas?',
    ct: 'Bip, bup. Sala de MT: cada día, otras MT. La marcada sale más barata.',
    bazaar: '¡Miau! Objetos de primera para empezar tus partidas. Hoy, una ganga.',
    cafe: '¡Muu! Una bebida fresca y correrás más rápido por la Plaza.'
  };
  const coin = n => `<span class="coin"></span> ${n.toLocaleString(G.I18n.locale)}`;
  const moveName = id => G.T(G.Moves.BY_ID[id].name, 'move');

  function build() {
    if (box) return;
    box = document.createElement('div');
    box.id = 'vl-shop';
    box.className = 'vl-shop hidden';
    box.innerHTML = `<div class="vl-head"><div class="vl-face" id="vl-face"></div>
      <div class="vl-title"><b id="vl-name"></b><span id="vl-coins" class="vl-coins"></span></div>
      <button id="vl-x" class="btn small" type="button">${G.T('Cerrar')}</button></div>
      <div class="vl-say" id="vl-say"></div>
      <div class="vl-body" id="vl-body"></div>`;
    G.UI.$('plaza-ui').appendChild(box);
    G.UI.$('vl-x').onclick = () => close();
    G.UI.$('vl-say').onclick = () => { clearInterval(typeT); const el = G.UI.$('vl-say'); el.textContent = el.dataset.full || ''; };
  }

  /** La boîte de dialogue : le texte s'écrit lettre à lettre. */
  function say(text) {
    const el = G.UI.$('vl-say'), full = G.T(text);
    el.dataset.full = full;
    clearInterval(typeT);
    if (G.Settings.get('calm')) { el.textContent = full; return; }
    let i = 0;
    el.textContent = '';
    typeT = setInterval(() => { i += 2; el.textContent = full.slice(0, i); if (i >= full.length) clearInterval(typeT); }, 22);
  }

  /** Ouvre le comptoir de la boutique `id` (data/village.js : shops), tenu par `n` (systems/village.js). */
  function open(id, n) {
    build();
    shop = id; npc = n;
    const face = G.UI.$('vl-face');
    face.innerHTML = '';
    face.appendChild(G.UI.spriteCanvas(n.dex, 96, 84, { lively: true, scale: 2, hero: true }));
    G.UI.$('vl-name').textContent = G.Village.nameOf(n.b);
    box.classList.remove('hidden');
    say(GREET[id] || '¡Hola!');
    render();
  }
  function close() {
    if (!box) return;
    clearInterval(typeT);
    box.classList.add('hidden');
    shop = npc = null;
  }

  function row(icon, title, desc, right, deal) {
    return `<div class="panel upg-item${deal ? ' vl-hot' : ''}"><div class="ic">${icon}</div>
      <div><b>${title}</b>${deal ? ` <span class="vl-deal">${G.T('Oferta del día')}</span>` : ''}<div class="sub" style="font-size:13px">${desc}</div></div>
      <div class="upg-btns">${right}</div></div>`;
  }

  function render() {
    if (!shop) return;
    const s = G.DB.save, body = G.UI.$('vl-body'), mine = n => (n ? ` <small class="gold">· ${G.I18n.f('tienes {x}', n)}</small>` : '');
    G.UI.$('vl-coins').innerHTML = coin(s.coins || 0);
    const buyBtn = (key, price, old) => `<button class="btn small gold" data-vbuy="${key}" data-sfx="none" ${s.coins < price ? 'disabled' : ''}>${old ? `<s class="vl-old">${old.toLocaleString(G.I18n.locale)}</s> ` : ''}${coin(price)}</button>`;
    let h = '';
    if (shop === 'center') {
      const ready = G.Village.giftReady(), g = G.VILLAGE.shops.center.gift || {};
      const what = Object.keys(g).map(k => `${g[k]} × ${G.T(G.Shop.TICKETS[k] ? G.Shop.TICKETS[k].name : k)}`).join(', ');
      h = `<div class="vl-center">
        <button class="btn gold" id="vl-heal" type="button">${G.Icons.html('heart', 16)} ${G.T('Curar a mis Pokémon')}</button>
        <button class="btn${ready ? ' gold' : ''}" id="vl-gift" type="button" ${ready ? '' : 'disabled'}>${G.Icons.html('ticket', 16)} ${ready ? G.T('Regalo del día') : G.T('Vuelve mañana')}</button>
      </div><p class="sub center" style="margin:6px 0 0">${G.I18n.f('Cada día, la enfermera te regala {x}.', what)}</p>`;
    } else if (shop === 'cafe') {
      const cur = G.Village.drink;
      h = `<div class="upg">`;
      for (const r of G.Village.stock('cafe')) {
        const d = G.VILLAGE.drinks.find(x => 'drink:' + x.id === r.key);
        const desc = G.I18n.f('Velocidad ×{x} durante {x} s en la Plaza.', String(d.mul).replace('.', G.I18n.locale.startsWith('fr') ? ',' : '.'), d.time) +
          (cur && cur.id === d.id ? ` <span class="gold">· ${G.I18n.f('quedan {x} s', Math.ceil(cur.t))}</span>` : '');
        h += row(G.Icons.html(DRINK_ICON[d.id] || 'heart', 32), G.T(d.name), desc, buyBtn(r.key, r.price));
      }
      h += '</div>';
    } else {
      const partner = s.partner;
      h = shop === 'ct' ? `<p class="sub" style="margin:0 0 8px">${G.T('Otras MT que las de la Tienda Kecleon, distintas cada día. Una MT enseña su ataque a un Pokémon que lo aprenda en los juegos, para siempre (se gasta al usarla).')}</p>`
        : shop === 'bazaar' ? `<p class="sub" style="margin:0 0 8px">${G.T('Van a tu Mochila. Ponlos como objetos iniciales de un Pokémon en Mejoras > Objetos: los llevará al empezar cada partida. Uno por hueco: para varios, compra varios.')}</p>` : '';
      h += `<div class="upg">`;
      for (const r of G.Village.stock(shop)) {
        const k = r.key, full = r.deal ? (k.startsWith('tm:') ? G.Shop.tmPrice(k.slice(3)) : G.Shop.PERM_PRICE) : 0;
        if (k.startsWith('tk:')) {
          const T = G.Shop.TICKETS[k.slice(3)];
          h += row(G.Icons.html(T.icon, 32), G.T(T.name) + mine((s.tickets || {})[k.slice(3)] || 0), G.T(T.desc), buyBtn(k, r.price));
        } else if (k.startsWith('tm:')) {
          const id = k.slice(3), m = G.Moves.BY_ID[id];
          if (!m) continue;
          const tag = `<span class="tag-chip" style="background:${G.U.TYPE_COLOR[m.type]}">${G.U.TYPE_NAME[m.type]}</span>`;
          const note = partner && G.Mons.canLearn(partner, id) ? `<span class="gold">${G.I18n.f('{x} la puede aprender', G.DEX_BY[partner].name)}</span>`
            : partner && G.Mons.taught(partner).includes(id) ? G.I18n.f('{x} ya la sabe', G.DEX_BY[partner].name) : G.T(m.desc);
          h += row(G.Icons.html('move:' + id, 32), `${G.T('MT')} ${moveName(id)} ${tag}${mine(G.Shop.tmCount(id))}`, note, buyBtn(k, r.price, full), r.deal);
        } else if (k.startsWith('perm:')) {
          const it = G.Items.BY[k.slice(5)];
          if (!it) continue;
          h += row(G.Icons.html(G.Items.icon(it.id), 32), G.T(it.name) + mine(G.Shop.count(it.id)), G.T(it.desc), buyBtn(k, r.price, full), r.deal);
        } else {
          const it = G.Shop.ITEMS[k];
          h += row(G.Icons.html(it.icon, 32), G.T(it.name) + mine(G.Shop.count(k)), G.T(it.desc), buyBtn(k, r.price));
        }
      }
      h += '</div>';
    }
    body.innerHTML = h;
    body.querySelectorAll("[data-vbuy]").forEach(b => { b.onclick = () => buy(b.dataset.vbuy); });
    const heal = G.UI.$('vl-heal'), gift = G.UI.$('vl-gift');
    if (heal) heal.onclick = () => {
      G.Village.heal(G.Plaza.me);
      say('Tus Pokémon están en plena forma. ¡Vuelve cuando quieras!');
    };
    if (gift) gift.onclick = () => {
      const g = G.Village.claimGift();
      if (!g) { say('Ya tienes el regalo de hoy. ¡Vuelve mañana!'); render(); return; }
      const what = Object.keys(g).map(k => `${g[k]} × ${G.T(G.Shop.TICKETS[k] ? G.Shop.TICKETS[k].name : k)}`).join(', ');
      say(G.I18n.f('Toma, un regalo del Centro Pokémon: {x}.', what));
      G.UI.refreshCoins();
      render();
    };
  }

  function buy(key) {
    const r = G.Village.buy(shop, key);
    if (!r.ok) { if (r.error) G.UI.toast(G.T(r.error)); G.Audio.sfx('error'); return; }
    G.Audio.sfx('buy');
    G.UI.refreshCoins();
    if (key.startsWith('drink:')) {
      const d = G.VILLAGE.drinks.find(x => 'drink:' + x.id === key), me = G.Plaza.me;
      say(G.I18n.f('¡Glu, glu! Corres más rápido durante {x} s.', d.time));
      if (me) G.FX.burst(me.x, me.y - 24, d.trail[1], 14, 120);
    } else say(G.U.pick(['¡Muchas gracias!', '¡Gracias, vuelve pronto!']));
    if (npc) npc.anim.play('Attack');                      // (le marchand est content)
    render();
    // la ligne achetée bondit (comme dans la Tienda Kecleon)
    const again = G.UI.$('vl-body').querySelector(`[data-vbuy="${key}"]`), ic = again && again.closest('.upg-item').querySelector('.ic');
    if (ic) { ic.classList.remove('bump'); void ic.offsetWidth; ic.classList.add('bump'); }
  }

  /** Échap (plaza-ui.js : keys) : ferme le comptoir s'il est ouvert. */
  function escape() { if (!isOpen()) return false; close(); return true; }
  const isOpen = () => !!box && !box.classList.contains('hidden');

  return { open, close, escape, render, get isOpen() { return isOpen(); } };
})();
