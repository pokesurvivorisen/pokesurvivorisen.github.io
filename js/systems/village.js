/* ============ village.js — le village au centre de la Place (FORK) ============
 * FORK PokéSurvivor ISEN. Valeurs et plan : js/data/village.js (G.VILLAGE) ; dessins :
 * js/world/village-art.js ; écrans des boutiques : js/ui/village-ui.js.
 * Interrupteur : G.FORK.features.village.
 *
 * systems/plaza.js l'appelle à chaque étape du salon :
 *   decor(D)        le décor de la Place avec le village (rues, bâtiments, décors des rues)
 *   enter(A, ts)    les pièces des intérieurs (world.js : setRooms), les portes et les habitants
 *   update(me, dt)  portes (entrer, sortir par le paillasson), qui est à portée de parole,
 *                   boisson du café en cours, musique dedans / dehors, promenade des habitants
 *   drawables()     les habitants (triés par Y avec le décor)
 *   drawUnder()     le sol et les murs des pièces, dans le noir (avant les décors)
 *   drawLabels()    noms des bâtiments, « Parler », bulles des habitants
 *   drawScreen()    le fondu au noir en passant une porte
 *
 * Les achats ne passent que par ici (buy) : ils retirent les Pokémonedas et remplissent la
 * Mochila, les tickets ou les MT comme la Tienda Kecleon (data/shop.js), puis G.DB.commit().
 * Rien n'est envoyé aux autres joueurs : chacun voit les mêmes pièces (même plan pour tous).
 */
G.Village = (() => {
  const V = () => G.VILLAGE;
  const on = () => !!(G.FORK.features.village && G.VILLAGE);

  // Largeur en cases de chaque meuble (cases bloquées : sa rangée, `DEPTH` rangées pour le lit).
  // Un comptoir : variante = largeur × 10 + style.
  const FURN = { counter: k => Math.max(1, Math.floor(k / 10)), healer: 2, pc: 1, shelf: 3, bookcase: 3, vitrine: 2, fridge: 1,
                 plant: 1, bed: 2, table: 2, stool: 1, tv: 2, sofa: 2, vase: 1, treasure: 2 };
  const DEPTH = { bed: 2 };

  let ts = 32, rooms = [], npcs = [], doors = [], signs = [];
  let inside = null, near = null, drink = null, fade = 0, cool = 0, healT = 0, trailT = 0, act = false;

  // ---------------- le décor du dehors ----------------

  /** Le décor de la Place (data/plaza.js : decor) avec le village, s'il est activé. */
  function decor(D) {
    if (!on()) return D;
    const C = V(), pk = C.park || {}, L = Object.assign({}, D.layout);
    for (const k of pk.drop || []) delete L[k];
    if (pk.plaza != null) L.plaza = pk.plaza;
    L.ponds = (L.ponds || []).filter(([x, y]) => !(pk.dropPonds || []).some(([a, b]) => a === x && b === y));
    L.roads = [...(L.roads || []), ...(C.roads || [])];
    // (le quartier du village d'abord : c'est lui que l'on trouve au centre)
    const items = [...C.buildings.map(b => [b.art, b.at[0], b.at[1], b.v || 0]), ...C.items];
    L.zones = [Object.assign({}, pk.zone, { items }), ...(L.zones || [])];
    return Object.assign({}, D, { layout: L });
  }

  // ---------------- les pièces ----------------

  /** Prépare les intérieurs (A : l'arène du salon, world.js ; tsz : px par case). */
  function enter(A, tsz) {
    ts = tsz; rooms = []; npcs = []; doors = []; signs = [];
    inside = near = drink = null; fade = cool = healT = 0;
    if (!on()) return;
    const C = V(), I = C.interiors;
    let box = [Infinity, Infinity, -Infinity, -Infinity];
    C.buildings.forEach((b, n) => {
      const def = C.rooms[b.room];
      if (!def) return;
      const x0 = A.tx + I.at[0] - (n % I.cols) * I.gap[0], y0 = A.ty + I.at[1] + Math.floor(n / I.cols) * I.gap[1];
      const W = def.w, H = def.wall + def.h + 1, fy = def.wall, mx = W >> 1;
      const tiles = new Uint8Array(W * H).fill(1);                    // 1 = mur, 0 = sol (world.js : WALL / FLOOR)
      for (let y = 0; y < def.h; y++) for (let x = 0; x < W; x++) tiles[(fy + y) * W + x] = 0;
      tiles[(fy + def.h) * W + mx] = 0;                                // le paillasson
      const props = new Map();
      for (const [type, fx, fy2, k0 = 0] of def.furn || []) {
        const kind = k0 === -1 ? (b.v || 0) : k0;
        const w = typeof FURN[type] === 'function' ? FURN[type](kind) : FURN[type] || 1, d = DEPTH[type] || 1;
        props.set((x0 + fx) + ',' + (y0 + fy + fy2), [type, kind, w % 2 ? 0 : ts / 2]);   // (largeur paire : décalé d'une demi-case)
        const i0 = fx - ((w - 1) >> 1);
        for (let j = 0; j < d; j++) for (let i = i0; i < i0 + w; i++) if (i >= 0 && i < W && fy + fy2 - j >= fy) tiles[(fy + fy2 - j) * W + i] = 1;
      }
      const R = { b, def, x0, y0, W, H, tiles, props, fy };
      rooms.push(R);
      box = [Math.min(box[0], x0), Math.min(box[1], y0), Math.max(box[2], x0 + W), Math.max(box[3], y0 + H)];
      // La porte (devant le bâtiment) et le paillasson (dans la pièce) ; on arrive à un pas de l'autre.
      const dx = (A.tx + b.at[0]) * ts + ts / 2, dy = (A.ty + b.at[1]) * ts + ts - 4;
      const mxp = (x0 + mx) * ts + ts / 2, myp = (y0 + fy + def.h) * ts + ts / 2;
      doors.push({ x: dx, y: dy, r: C.reach.door, to: [mxp, myp - ts - 4] },
                 { x: mxp, y: myp, r: C.reach.mat, to: [dx, dy + 42], mat: true });
      signs.push({ x: dx, y: dy - ts * 3.2, name: () => nameOf(b), b });
      // Qui est dedans.
      const N = b.npc;
      if (N && G.DEX_BY[N.dex] && G.SPRITE_META[N.dex]) {
        const sc = G.Sprites.playerScale(N.dex);
        const x = (x0 + N.at[0]) * ts + ts / 2, y = (y0 + fy + N.at[1]) * ts + ts - 6;
        const a = new G.Sprites.Animator(N.dex, sc, false);
        if (N.sleep) a.loop('Sleep');
        npcs.push({ b, room: R, dex: N.dex, sc, anim: a, x, y, hx: x, hy: y, r: 10, dir: 0, vx: 0, vy: 0, t: 1 + Math.random() * 2,
                    shop: N.shop, talk: N.talk || [], wander: !!N.wander, sleep: !!N.sleep, line: 0, bubble: null });
        G.Sprites.preload([N.dex], 8000, false);
      }
    });
    // Les panneaux du village (data/village.js : items 'vsign') : le nom du village en approchant.
    for (const [type, x, y] of C.items) if (type === 'vsign') signs.push({ x: (A.tx + x) * ts + ts / 2, y: (A.ty + y) * ts - ts * 1.2, name: () => G.T(C.name), town: true });
    const m = C.interiors.margin;
    G.World.setRooms(rooms.length ? { list: rooms, box: [box[0] - m, box[1] - m, box[2] + m, box[3] + m] } : null);
  }

  function leave() {
    rooms = []; npcs = []; doors = []; signs = [];
    inside = near = drink = null;
    if (G.VillageUI) G.VillageUI.close();
  }

  /** Nom affiché d'un bâtiment (une maison : celle de son habitant). */
  function nameOf(b) {
    if (b.name) return G.T(b.name);
    const m = b.npc && G.DEX_BY[b.npc.dex];
    return G.I18n.f('Casa de {x}', m ? m.name : '?');
  }

  const roomOf = (x, y) => rooms.find(R => x >= R.x0 * ts && y >= R.y0 * ts && x < (R.x0 + R.W) * ts && y < (R.y0 + R.H) * ts) || null;

  // ---------------- chaque image ----------------

  /**
   * Portes, voisinage, boisson, musique, habitants. `me` : ton Pokémon (systems/plaza.js) ;
   * `ay` : la direction verticale demandée (on entre en montant vers la porte, on sort en
   * descendant sur le paillasson : pas en longeant la rue).
   */
  function update(me, dt, ay = 0) {
    if (!on() || !rooms.length || !me) return;
    const C = V();
    fade = Math.max(0, fade - dt * 2.6);
    cool = Math.max(0, cool - dt);
    // Passer une porte (ou le paillasson) : de l'autre côté, avec un fondu au noir.
    if (!cool) for (const d of doors) {
      if (Math.abs(me.x - d.x) > 22 || Math.abs(me.y - d.y) > d.r || (d.mat ? ay <= 0 : ay >= 0)) continue;
      me.x = d.to[0]; me.y = d.to[1];
      if (me.buddy) { me.buddy.x = me.x; me.buddy.y = me.y + 8; }
      G.Camera.x = me.x; G.Camera.y = me.y;
      fade = 1; cool = 0.45;
      G.Audio.sfx(d.mat ? 'back' : 'confirm');
      if (G.VillageUI) G.VillageUI.close();
      break;
    }
    const R = roomOf(me.x, me.y);
    if (R !== inside) {
      inside = R;
      G.Audio.music(R ? (C.music && C.music.inside) || G.PLAZA.music : G.PLAZA.music);
      if (R && R.b.npc && R.b.npc.shop && !R.greeted) { R.greeted = true; }
    }
    // Qui est à portée de parole.
    near = null;
    if (inside) {
      let bd = C.reach.npc * C.reach.npc;
      for (const n of npcs) {
        if (n.room !== inside) continue;
        // (un marchand : on lui parle devant son comptoir, deux rangées plus bas ; un habitant : à côté de lui)
        const sx = n.x, sy = n.shop ? n.hy + ts * 2 : n.y, d = G.U.dist2(me.x, me.y, sx, sy);
        if (d < bd) { bd = d; near = n; }
      }
    }
    // Boisson du café : plus vite, avec une traînée de sa couleur.
    if (drink) {
      if ((drink.t -= dt) <= 0) drink = null;
      else if (me.moving && (trailT -= dt) <= 0) {
        trailT = 0.06;
        G.FX.px(me.x + G.U.rand(-8, 8), me.y - G.U.rand(0, 10), G.U.pick(drink.trail), { vx: G.U.rand(-20, 20), vy: -30, life: 0.45 });
      }
    }
    // La machine de soin clignote.
    if (healT > 0) { healT -= dt; setHealer(healT > 0 ? Math.floor(healT * 8) % 2 : 0); }
    for (const n of npcs) step(n, dt, me);
  }

  /** Allume (1) ou éteint (0) les machines de soin des pièces. */
  function setHealer(k) {
    for (const R of rooms) G.World.propsInTiles(R.x0, R.y0, R.x0 + R.W, R.y0 + R.H, p => { if (p.type === 'healer') p.kind = k; });
  }

  /** Un habitant : il regarde vers toi quand tu es là, sinon il se promène (s'il en a l'habitude). */
  function step(n, dt, me) {
    if (!G.Camera.sees(n.x, n.y, 200)) return;
    const meIn = inside === n.room, close = meIn && G.U.dist2(me.x, me.y, n.x, n.y) < 110 * 110;
    if (n.sleep) { n.anim.loop('Sleep'); n.anim.update(dt); if (n.bubble && (n.bubble.t -= dt) <= 0) n.bubble = null; return; }
    if (n.wander && !close) {
      if ((n.t -= dt) <= 0) {
        if (Math.random() < 0.55) { const a = Math.random() * 6.2832, s = G.U.rand(24, 44); n.vx = Math.cos(a) * s; n.vy = Math.sin(a) * s; n.t = G.U.rand(0.8, 2.2); }
        else { n.vx = n.vy = 0; n.t = G.U.rand(1, 3); }
        if (G.U.dist2(n.x, n.y, n.hx, n.hy) > 120 * 120) { const a = Math.atan2(n.hy - n.y, n.hx - n.x); n.vx = Math.cos(a) * 36; n.vy = Math.sin(a) * 36; }
      }
      if (n.vx || n.vy) {
        n.x += n.vx * dt; n.y += n.vy * dt;
        if (G.World.collide(n)) { n.vx = -n.vx; n.vy = -n.vy; }
        n.dir = G.Sprites.dirFromAngle(Math.atan2(n.vy, n.vx));
      }
    } else {
      n.vx = n.vy = 0;
      if (close) n.dir = G.Sprites.dirFromAngle(Math.atan2(me.y - n.y, me.x - n.x));
      else if (n.shop) n.dir = 0;
    }
    n.anim.dir = n.dir;
    n.anim.loop(n.vx || n.vy ? 'Walk' : 'Idle');
    n.anim.update(dt);
    if (n.bubble && (n.bubble.t -= dt) <= 0) n.bubble = null;
  }

  // ---------------- parler, acheter ----------------

  /** Parler à celui qui est à portée (E, Espace, ou toucher) : sa boutique, ou ce qu'il raconte. */
  function interact(n = near) {
    if (!n) return false;
    if (n.shop && G.VillageUI) { G.VillageUI.open(n.shop, n); G.Audio.sfx('select'); return true; }
    if (!n.talk.length) return false;
    n.bubble = { text: G.T(n.talk[n.line % n.talk.length]), t: 5 };
    n.line++;
    G.Audio.sfx('click');
    return true;
  }

  /** L'habitant sous ce point du monde (clic), s'il est dans ta pièce et à portée ; null sinon. */
  function pick(x, y, me) {
    if (!inside || !me) return null;
    for (const n of npcs) {
      if (n.room !== inside) continue;
      const top = n.y - G.Sprites.bodyHeight(n.dex, n.sc);
      if (Math.abs(x - n.x) < 34 && y > top - 30 && y < n.y + 12) return G.U.dist2(me.x, me.y, n.x, n.y) < 220 * 220 ? n : null;
    }
    return null;
  }

  /** Graine du jour pour une boutique (même stock pour tout le monde, chaque jour un autre). */
  const dayRng = id => G.Shop.rng('village:' + id + ':' + G.Shop.today());

  /** MT du jour de la Salle des CT : `tms` au hasard, une en promo ; au moins une pour ton compagnon. */
  function ctStock() {
    const S = V().shops.ct, r = dayRng('ct'), all = Object.keys(G.TM_MOVES).sort();
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    const list = all.slice(0, S.tms), dex = G.DB.save && G.DB.save.partner;
    if (dex && !list.some(id => G.Mons.canLearn(dex, id))) {
      const mine = G.Mons.learnable(dex).sort();
      if (mine.length) list[list.length - 1] = mine[Math.floor(dayRng('ct:' + dex)() * mine.length)];
    }
    return { list, deal: list[Math.floor(r() * list.length)] };
  }
  /** Objets de départ du jour du Bazar : `items` au hasard, un en promo. */
  function bazaarStock() {
    const S = V().shops.bazaar, r = dayRng('bazaar'), all = G.Items.LIST.map(it => it.id);
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    const list = all.slice(0, S.items);
    return { list, deal: list[Math.floor(r() * list.length)] };
  }

  /**
   * Ce que vend une boutique : [{ key, price, deal }] (village-ui.js en fait les lignes).
   *   mart   'tk:t1', 'mint'...     ct   'tm:<move>'     bazaar   'perm:<objet>'     cafe   'drink:<id>'
   */
  function stock(id) {
    const S = V().shops[id];
    if (!S) return [];
    if (id === 'mart') return S.stock.map(key => ({ key, price: key.startsWith('tk:') ? G.Shop.TICKETS[key.slice(3)].price : G.Shop.ITEMS[key].price }));
    if (id === 'ct') {
      const { list, deal } = ctStock();
      return list.map(m => ({ key: 'tm:' + m, price: Math.round(G.Shop.tmPrice(m) * (m === deal ? S.deal : 1)), deal: m === deal }));
    }
    if (id === 'bazaar') {
      const { list, deal } = bazaarStock();
      return list.map(it => ({ key: 'perm:' + it, price: Math.round(G.Shop.PERM_PRICE * (it === deal ? S.deal : 1)), deal: it === deal }));
    }
    if (id === 'cafe') return V().drinks.map(d => ({ key: 'drink:' + d.id, price: d.price }));
    return [];
  }

  /** Achète `key` dans la boutique `id` → { ok, error? }. */
  function buy(id, key) {
    const s = G.DB.save, row = stock(id).find(r => r.key === key);
    if (!s || !row) return { ok: false, error: 'Eso ya no está a la venta.' };
    if (id === 'mart') return G.Shop.buy(key);                         // (mêmes prix et mêmes règles que chez Kecleon)
    if (s.coins < row.price) return { ok: false, error: 'No tienes Pokémonedas suficientes.' };
    if (key.startsWith('tm:')) { s.coins -= row.price; s.tms = s.tms || {}; s.tms[key.slice(3)] = Math.min(999, (s.tms[key.slice(3)] || 0) + 1); }
    else if (key.startsWith('perm:')) { s.coins -= row.price; s.bag = s.bag || {}; s.bag[key.slice(5)] = Math.min(999, (s.bag[key.slice(5)] || 0) + 1); }
    else if (key.startsWith('drink:')) {
      const d = V().drinks.find(x => x.id === key.slice(6));
      if (!d) return { ok: false };
      s.coins -= row.price;
      drink = { id: d.id, mul: d.mul, t: d.time, trail: d.trail };
    } else return { ok: false };
    G.DB.commit();
    return { ok: true };
  }

  /** Centre Pokémon : la machine de soin clignote, ton Pokémon (et son compagnon) brillent. */
  function heal(me) {
    healT = V().heal;
    G.Audio.sfx('heal');
    if (me) { G.FX.burst(me.x, me.y - 24, '#ff8ad8', 18, 120); G.FX.burst(me.x, me.y - 24, '#ffffff', 10, 90); }
  }
  /** Cadeau du jour du Centre Pokémon : déjà reçu aujourd'hui ? */
  const giftReady = () => !!G.DB.save && G.DB.save.vgift !== G.Shop.today();
  /** Le reçoit (une fois par jour) → ce qu'il contenait ({ t1: 1 }...), ou null. */
  function claimGift() {
    const s = G.DB.save, g = V().shops.center.gift;
    if (!giftReady() || !g) return null;
    s.vgift = G.Shop.today();
    for (const k in g) s.tickets[k] = (s.tickets[k] || 0) + g[k];
    G.DB.commit();
    G.Audio.sfx('shinyGet');
    return g;
  }

  /** Vitesse en plus de la boisson du café (systems/plaza.js). */
  const speedMul = () => (drink ? drink.mul : 1);

  // ---------------- dessin ----------------

  /** Le sol et les murs des pièces visibles, sur fond noir (à dessiner juste après le sol du monde). */
  function drawUnder(ctx, cam) {
    if (!rooms.length) return;
    const PX = G.Sprites.PX, m = V().interiors.margin;
    for (const R of rooms) {
      const x = R.x0 * ts, y = R.y0 * ts, w = R.W * ts, h = R.H * ts;
      if (!cam.sees(x + w / 2, y + h / 2, Math.max(w, h) + m * ts)) continue;
      ctx.fillStyle = '#05040a';
      ctx.fillRect(x - m * ts, y - m * ts, w + 2 * m * ts, h + 2 * m * ts);
      const img = G.VillageArt.room(R.def, R.b.room);
      ctx.drawImage(img, x, y, img.width * PX, img.height * PX);
    }
  }

  /** Les habitants, pour l'ordre par Y avec le décor et les joueurs. */
  function drawables() {
    const out = [];
    for (const n of npcs) {
      if (!G.Camera.sees(n.x, n.y, 80)) continue;
      out.push({ y: n.y, draw(ctx) { G.Sprites.drawShadow(ctx, n.dex, n.x, n.y, n.sc); n.anim.draw(ctx, n.x, n.y, {}); } });
    }
    return out;
  }

  /** Cadre pixel (bois et or) avec du texte, centré en (x, y bas). */
  function plate(ctx, x, y, lines) {
    ctx.font = '700 12px Pixelify, monospace';
    const tw = Math.max(...lines.map(l => { ctx.font = l.f; return ctx.measureText(l.t).width; }));
    const bw = Math.round(tw / 2) * 2 + 18, bh = 8 + lines.length * 14, bx = Math.round(x - bw / 2), by = Math.round(y - bh);
    ctx.fillStyle = '#3a2412'; ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#1b1208'; ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
    ctx.fillStyle = '#ffd23f'; for (const [a, b] of [[2, 2], [bw - 4, 2], [2, bh - 4], [bw - 4, bh - 4]]) ctx.fillRect(bx + a, by + b, 2, 2);
    lines.forEach((l, i) => { ctx.font = l.f; ctx.fillStyle = l.c; ctx.fillText(l.t, x, by + 15 + i * 14); });
  }

  /** Noms des bâtiments (en s'approchant de la porte), « Parler », bulles des habitants. */
  function drawLabels(ctx, me) {
    if (!rooms.length || !me) return;
    const C = V();
    ctx.save();
    ctx.textAlign = 'center';
    if (!inside) {
      for (const s of signs) {
        if (G.U.dist2(me.x, me.y, s.x, s.y + (s.town ? ts : ts * 3.2)) > (C.reach.sign + (s.town ? 0 : 30)) ** 2) continue;
        plate(ctx, s.x, s.y, s.town ? [{ t: G.T('Bienvenido a'), f: '600 9px Pixelify, monospace', c: '#d0a468' }, { t: s.name(), f: '700 13px Pixelify, monospace', c: '#ffe9a8' }]
                                    : [{ t: s.name(), f: '700 12px Pixelify, monospace', c: '#ffe9a8' }]);
      }
    }
    for (const n of npcs) {
      if (n.room !== inside) continue;
      const top = n.y - G.Sprites.bodyHeight(n.dex, n.sc) - 8;
      if (n.bubble) {
        ctx.font = '600 11px Pixelify, monospace';
        const words = n.bubble.text.split(' '), lines = [];
        let cur = '';
        for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > 230 && cur) { lines.push(cur); cur = w; } else cur = t; }
        if (cur) lines.push(cur);
        const bw = Math.min(250, Math.max(...lines.map(l => ctx.measureText(l).width)) + 16), bh = 8 + lines.length * 13, by = top - 10 - bh;
        ctx.globalAlpha = Math.min(1, n.bubble.t / 0.4);
        ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.strokeStyle = '#1b2540'; ctx.lineWidth = 2;
        G.HUD.roundRect(ctx, n.x - bw / 2, by, bw, bh, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(n.x - 5, by + bh); ctx.lineTo(n.x, by + bh + 6); ctx.lineTo(n.x + 5, by + bh); ctx.fill();
        ctx.fillStyle = '#1b2540';
        lines.forEach((l, i) => ctx.fillText(l, n.x, by + 14 + i * 13));
        ctx.globalAlpha = 1;
      } else if (n === near && !(G.VillageUI && G.VillageUI.isOpen)) {
        const hint = G.Touch.active ? G.T('Toca para hablar') : G.T('E · Hablar');
        plate(ctx, n.x, top - 4 + Math.round(Math.sin(performance.now() / 260) * 2), [{ t: hint, f: '700 11px Pixelify, monospace', c: '#ffe9a8' }]);
      }
    }
    ctx.restore();
  }

  /** Le fondu au noir d'une porte (par-dessus tout, en pixels de l'écran). */
  function drawScreen(ctx, w, h) {
    if (fade <= 0) return;
    ctx.fillStyle = `rgba(5,4,10,${Math.min(1, fade * 1.4).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  return { decor, enter, leave, update, interact, pick, stock, buy, heal, claimGift, giftReady, speedMul, nameOf,
           drawUnder, drawables, drawLabels, drawScreen,
           get inside() { return inside; }, get near() { return near; }, get drink() { return drink; }, get on() { return on(); } };
})();
