/* ============ plaza.js — la Place : un salon pour se retrouver (FORK) ============
 * FORK PokéSurvivor ISEN. Valeurs : js/data/plaza.js (G.PLAZA). Écran : js/ui/plaza-ui.js.
 *
 * Pas une partie : game.js passe dans l'état 'plaza' et n'appelle que update() et le dessin
 * d'ici (le monde, les Pokémon des joueurs, leurs noms et bulles). Ni ennemis, ni dégâts.
 *
 * Réseau : la Realtime Database, sans connexion directe entre joueurs (à 15, la coop en
 * aurait besoin de 105, et c'est ce qui bloque sur certains réseaux) :
 *   plaza/p/{uid}  { n nom, d Pokémon, s shiny, b compagnon, x, y, r direction, m bouge,
 *                    o Pokémon possédés, k shinies, t heure }   (effacé en partant, ou si la
 *                                                               connexion coupe : onDisconnect)
 *   plaza/c/{id}   { u uid, n nom, m message, t heure }          (le chat)
 * Les règles (qui peut écrire quoi, 200 caractères au plus) : database.rules.json.
 * Ce qu'écrivent les joueurs n'est jamais traduit (G.I18n.rawCanvas, translate="no").
 */
G.Plaza = (() => {
  const C = () => G.PLAZA;
  let on = false, db = null, uid = null, name = '';
  let me = null;                       // ton Pokémon : avatar()
  const others = new Map();            // uid -> avatar() des autres
  let myRef = null, pRef = null, cQuery = null;
  let sendT = 0, beatT = 0, lastSent = null, lastMsgAt = -1e9, joinedAt = 0, admin = false;
  let signs = [];                      // panneaux secrets : { x, y, code, near }
  let boosts = [];                     // FORK : bornes de vitesse : { x, y } (data/plaza.js : decor.layout.boosts)
  let portals = [], lock = null;       // FORK : entrées et échelles des grottes : { x, y, r, to: [x, y], back } ; `lock` = celle où on vient d'arriver
  let wanderers = [];                  // FORK : Pokémon libres qui se baladent sur la Place
  let pool = null;                     // espèces disponibles pour wanderers
  let trailT = 0;
  const TS = () => firebase.database.ServerValue.TIMESTAMP;

  /** Un Pokémon de la Place (le tien ou celui d'un autre), avec son petit compagnon éventuel. */
  function avatar(dex, shiny, x, y) {
    const sc = G.Sprites.playerScale(dex);
    return { dex, shiny: !!shiny, x, y, tx: x, ty: y, r: 10, dir: 0, moving: false, walkT: 0, sc,
             anim: new G.Sprites.Animator(dex, sc, !!shiny), bodyH: G.Sprites.bodyHeight(dex, sc),
             buddy: null, bubble: null, name: '', o: 0, k: 0, t: 0 };
  }
  function setBuddy(a, dex, shiny = false) {
    if (!dex || !G.DEX_BY[dex] || !G.SPRITE_META[dex]) { a.buddy = null; return; }
    shiny = !!shiny && G.Sprites.hasShiny(dex);                  // (FORK : son compagnon en shiny)
    if (a.buddy && a.buddy.dex === dex && a.buddy.shiny === shiny) return;
    const sc = G.Sprites.playerScale(dex) * ((G.BUDDY && G.BUDDY.scale) || 0.55);
    if (shiny) G.Sprites.preload([dex], 8000, true);
    a.buddy = { dex, shiny, x: a.x - 30, y: a.y + 6, sc, walkT: 0, anim: new G.Sprites.Animator(dex, sc, shiny) };
  }
  function setMon(a, dex, shiny) {
    if (a.dex === dex && a.shiny === !!shiny) return;
    const sc = G.Sprites.playerScale(dex);
    Object.assign(a, { dex, shiny: !!shiny, sc, anim: new G.Sprites.Animator(dex, sc, !!shiny), bodyH: G.Sprites.bodyHeight(dex, sc) });
  }

  /** Ta collection, pour ta fiche : Pokémon possédés et shinies. */
  function myCounts() {
    const s = G.DB.save;
    let o = 0, k = 0;
    for (const p of G.DEX) { if (s.owned[p.dex]) o++; if (G.DB.ownsShiny(p.dex)) k++; }
    return { o, k };
  }
  function myBuddyDex() {
    const c = G.FORK.features.buddy && G.Buddy && G.Buddy.cfgOf(me.dex);
    return c && c.on && G.DB.save.owned[c.dex] && G.Upgrades.perks(G.DB.upgradesOf(me.dex)).buddy ? c.dex : 0;
  }

  // ---------------- entrer / sortir ----------------

  function spawnWanderer(ax, ay, minR, maxR) {
    if (!pool) pool = G.DEX.filter(p => G.SPRITE_META[p.dex]);
    if (!pool.length) return null;
    const W = C().wanderers || {};
    let x = ax, y = ay, ok = false;
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * 6.2832;
      const u = minR === 0 ? Math.sqrt(Math.random()) * maxR : minR + Math.random() * (maxR - minR);
      const tx = ax + Math.cos(a) * u, ty = ay + Math.sin(a) * u;
      if (G.World.isFree(tx, ty, 12)) { x = tx; y = ty; ok = true; break; }
    }
    if (!ok) return null;
    const dex = pool[Math.floor(Math.random() * pool.length)].dex;
    const shiny = Math.random() < (W.shiny || 0) && G.Sprites.hasShiny(dex);
    const sc = G.Sprites.playerScale(dex);
    return {
      dex, shiny, sc, x, y, homeX: x, homeY: y, r: 10,
      vx: 0, vy: 0, t: G.U.rand(0.2, 2.8), dir: G.U.randInt(0, 7),
      hovers: G.Sprites.hovers(dex),
      anim: new G.Sprites.Animator(dex, sc, shiny)
    };
  }

  function populateWanderers(cx, cy, ts, caves) {
    wanderers = [];
    const W = C().wanderers;
    if (!W) return;
    const inCenter = Math.min(W.count, W.center || 0);
    const perCave = caves && caves.length ? Math.min(2, Math.floor((W.count - inCenter) / (caves.length * 2))) : 0;
    const totalOutside = W.count - perCave * (caves ? caves.length : 0);
    for (let i = 0; i < totalOutside; i++) {
      const w = i < inCenter
        ? spawnWanderer(cx, cy, 3 * ts, 27 * ts)
        : spawnWanderer(cx, cy, 10 * ts, (C().r - 4) * ts);
      if (w) wanderers.push(w);
    }
    for (const c of caves || []) {
      for (let i = 0; i < perCave; i++) {
        const pt = i % 2 === 0 ? c.arriveA : c.arriveB;
        const w = spawnWanderer(pt[0], pt[1], ts, 6 * ts);
        if (w) wanderers.push(w);
      }
    }
  }

  function updateWanderers(dt) {
    const W = C().wanderers;
    if (!W || !wanderers.length) return;
    const spMin = (W.speed && W.speed[0]) || 26, spMax = (W.speed && W.speed[1]) || 56;
    const roam2 = (W.roam || 340) ** 2;
    for (let i = 0; i < wanderers.length; i++) {
      const w = wanderers[i];
      w.t -= dt;
      if (w.t <= 0) {
        if (G.U.dist2(w.x, w.y, w.homeX, w.homeY) > roam2) {
          const a = Math.atan2(w.homeY - w.y, w.homeX - w.x) + G.U.rand(-0.6, 0.6);
          const s = G.U.rand(spMin, spMax);
          w.vx = Math.cos(a) * s; w.vy = Math.sin(a) * s;
          w.t = G.U.rand(1.4, 2.8);
        } else {
          const r = Math.random();
          if (r < 0.62) {
            const a = Math.random() * 6.2832, s = G.U.rand(spMin, spMax);
            w.vx = Math.cos(a) * s; w.vy = Math.sin(a) * s;
            w.t = G.U.rand(1.4, 3.6);
          } else {
            w.vx = 0; w.vy = 0;
            w.t = G.U.rand(1.0, 3.2);
            if (r > 0.93) w.anim.play('Attack');
            else if (r > 0.87) w.dir = G.U.randInt(0, 7);
          }
        }
      }
      const moving = !!(w.vx || w.vy);
      if (moving) {
        const ox = w.x, oy = w.y;
        w.x += w.vx * dt; w.y += w.vy * dt;
        const wet = !w.hovers && G.World.isLiquid(w.x, w.y);
        if (wet) { w.x = ox; w.y = oy; }
        const blocked = wet || G.World.collide(w);
        if (blocked) { w.vx = -w.vx; w.vy = -w.vy; w.t = Math.min(w.t, 0.15); }
        w.dir = G.Sprites.dirFromAngle(Math.atan2(w.vy, w.vx));
      }
      if (G.Camera.sees(w.x, w.y, 120)) {
        w.anim.dir = w.dir;
        w.anim.loop(moving ? 'Walk' : 'Idle');
        w.anim.update(dt);
      }
    }
  }

  /** Entre dans la Place (il faut un compte en ligne et un apodo : plaza-ui.js le vérifie). */
  function enter() {
    if (on) return true;
    const fb = G.DB.fb, P = C();
    if (!fb || !fb.rtdb || !G.Social.me || !G.FORK.features.plaza) return false;
    db = fb.rtdb; uid = fb.uid; name = G.Social.me.name;
    on = true; joinedAt = Date.now();
    others.clear();

    // Le salon : une arène ronde, au même endroit pour tout le monde.
    G.Game.plaza(true);
    G.FX.clear(); G.Projectiles.clear(); G.Combat.clearFields(); G.EnemyMgr.clear(); G.Pickups.clear(); G.Hazards.clear();
    G.Weather.reset();
    G.World.reset(P.seed);
    // (FORK : avec le village au centre, systems/village.js : rues, maisons et boutiques)
    G.World.setArena({ tx: P.tx, ty: P.ty, r: P.r, type: P.theme, decor: G.Village.decor(Object.assign({}, P.decor)), spawnY: 0, bossY: 0 });
    G.World.setBiome(G.Tiles.arenaBiome(P.theme), true);
    const ts = G.Tiles.T * G.Sprites.PX, cx = P.tx * ts + ts / 2, cy = P.ty * ts + ts / 2;
    // Les panneaux secrets (data/plaza.js : decor.layout.signs) : leur place, comme les décors (world.js).
    // (FORK : la liste vient de world.js : ceux du salon, du labyrinthe et des grottes)
    const A = G.World.arena, px = ([tx, ty]) => [tx * ts + ts / 2, ty * ts + ts - 4];
    signs = [...A.layout.signs, ...(A.caves || []).flatMap(c => c.signs)].map(s => ({ x: s.tx * ts + ts / 2, y: s.ty * ts + ts - 4, code: s.code, near: false }));
    // Grottes : l'entrée `a` mène au départ, `b` au bout ; chaque échelle ramène devant son entrée.
    portals = []; lock = null;
    for (const c of A.caves || []) {
      const ma = px([P.tx + c.a[0], P.ty + c.a[1]]), mb = px([P.tx + c.b[0], P.ty + c.b[1]]);
      const la = px(c.ladderA), lb = px(c.ladderB);
      const A1 = { x: ma[0], y: ma[1], r: P.caveReach, to: c.arriveA }, B1 = { x: mb[0], y: mb[1], r: P.caveReach, to: c.arriveB };
      const A2 = { x: la[0], y: la[1], r: P.ladderReach, to: [ma[0], ma[1] + 56] }, B2 = { x: lb[0], y: lb[1], r: P.ladderReach, to: [mb[0], mb[1] + 56] };
      A1.back = A2; B1.back = B2; A2.back = A1; B2.back = B1;
      portals.push(A1, B1, A2, B2);
    }
    boosts = ((P.decor.layout || {}).boosts || []).map(([lx, ly]) => ({ x: (P.tx + lx) * ts + ts / 2, y: (P.ty + ly) * ts + ts - 4 }));
    G.Village.enter(A, ts);                                            // FORK : intérieurs, portes et habitants du village
    populateWanderers(cx, cy, ts, A.caves);
    let x = cx, y = cy;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * 6.2832, d = (2.6 + Math.random() * 2.4) * ts;   // (autour de la fontaine)
      x = cx + Math.cos(a) * d; y = cy + Math.sin(a) * d;
      if (G.World.isFree(x, y, 12)) break;
    }
    const s = G.DB.save;
    me = avatar(s.partner, !!s.partnerShiny && G.DB.ownsShiny(s.partner), x, y);
    me.name = name;
    Object.assign(me, myCounts());
    setBuddy(me, myBuddyDex(), G.Buddy.shinyFor(me.dex));
    G.Camera.baseZoom = G.Camera.zoomTo = G.Camera.zoom = 1; G.Camera.fit();
    G.Camera.x = x; G.Camera.y = y; G.Camera.shake = 0;
    G.Sprites.preload([me.dex], 8000, me.shiny);
    G.Audio.music(P.music);
    G.PlazaUI.open();

    // En ligne : ta place, les autres, le chat.
    db.goOnline();
    myRef = db.ref('plaza/p/' + uid);
    myRef.onDisconnect().remove();
    myRef.set(snapshot()).catch(fail);
    lastSent = { x: Math.round(me.x), y: Math.round(me.y), r: me.dir, m: 0 };
    pRef = db.ref('plaza/p');
    pRef.on('child_added', s => upsert(s.key, s.val()), fail);
    pRef.on('child_changed', s => upsert(s.key, s.val()));
    pRef.on('child_removed', s => gone(s.key));
    cQuery = db.ref('plaza/c').orderByKey().limitToLast(P.chat.history);
    cQuery.on('child_added', s => message(s.val(), s.key), fail);
    cQuery.on('child_removed', s => G.PlazaUI.drop(s.key));
    cleanOld();
    // Modérateur (admins/{uid} = true, mis à la main dans la console Firebase) : bouton « Vaciar el chat ».
    admin = false;
    db.ref('admins/' + uid).once('value').then(s => { admin = s.val() === true; G.PlazaUI.admin(admin && on); }).catch(() => {});
    return true;
  }

  /** Quitte la Place (bouton « Salir », Échap…) et revient au menu. */
  function leave() {
    if (!on) return;
    on = false;
    try {
      if (pRef) pRef.off();
      if (cQuery) cQuery.off();
      // On attend que l'effacement de ta place soit parti AVANT de couper la connexion : sinon
      // il restait en file d'attente et les autres voyaient ton Pokémon figé. (Le onDisconnect
      // reste en place : si l'effacement échoue, la coupure efface quand même.)
      // (La Realtime Database ne reste en ligne que pour une salle de coop.)
      const d = db, off = () => { if (d && !on && !G.Social.room) d.goOffline(); };
      if (myRef) myRef.remove().then(off, off); else off();
    } catch (e) { console.warn('[Plaza]', e); }
    myRef = pRef = cQuery = null;
    others.clear(); me = null; wanderers = [];
    G.Village.leave();
    G.PlazaUI.close();
    G.Audio.music(null);
    G.Game.toUI();
    G.MenuUI.open();
  }

  /** Erreur de Firebase : le plus souvent, les règles de plaza/ ne sont pas encore publiées. */
  function fail(e) {
    console.warn('[Plaza]', e && (e.code || e.message));
    if (!on) return;
    const denied = e && /permission/i.test(String(e.code || e.message));
    G.UI.toast(denied ? 'La Plaza todavía no está activada en Firebase (reglas de la base de datos).' : 'No se ha podido conectar con la Plaza.', 4200);
    leave();
  }

  /** Lo que escribes de ti en plaza/p/{uid}. */
  function snapshot() {
    return { n: name, d: me.dex, s: me.shiny ? 1 : 0, b: me.buddy ? me.buddy.dex : 0, bs: me.buddy && me.buddy.shiny ? 1 : 0,
             x: Math.round(me.x), y: Math.round(me.y), r: me.dir, m: me.moving ? 1 : 0, o: me.o, k: me.k, t: TS() };
  }

  // ---------------- los demás ----------------

  function upsert(id, v) {
    if (!v || id === uid || typeof v.x !== 'number' || typeof v.y !== 'number' || !G.DEX_BY[v.d]) return;
    let a = others.get(id);
    const isNew = !a;
    if (!a) {
      a = avatar(v.d, v.s, v.x, v.y);
      others.set(id, a);
      G.Sprites.preload([v.d], 8000, !!v.s);
    } else setMon(a, v.d, v.s);
    a.uid = id;                                    // (sa fiche : « Ver perfil », pour l'ajouter en ami)
    a.name = String(v.n || '?').slice(0, 24);
    a.tx = v.x; a.ty = v.y; a.dir = v.r | 0; a.netMove = !!v.m;
    a.o = v.o | 0; a.k = v.k | 0; a.t = v.t || a.t;
    setBuddy(a, v.b | 0, !!v.bs);
    if (isNew && Date.now() - joinedAt > 2500) G.PlazaUI.system(G.I18n.f('{x} ha llegado a la Plaza', a.name));
    G.PlazaUI.count(visible().length + 1);
  }
  function gone(id) {
    const a = others.get(id);
    if (!a) return;
    others.delete(id);
    G.PlazaUI.system(G.I18n.f('{x} se ha ido', a.name));
    G.PlazaUI.count(visible().length + 1);
  }
  /** Les autres qu'on affiche (pas ceux dont on n'a plus de nouvelles : onglet fermé brutalement). */
  function visible() {
    const now = G.Social.now(), lim = C().stale * 1000;
    return [...others.entries()].filter(([, a]) => !a.t || now - a.t < lim);
  }

  // ---------------- chat ----------------

  function message(v, id) {
    if (!v || typeof v.m !== 'string') return;
    const mine = v.u === uid;
    G.PlazaUI.add({ id, name: String(v.n || '?').slice(0, 24), text: v.m.slice(0, C().chat.max), mine, t: v.t });
    // Bulle au-dessus de son Pokémon, si le message est récent.
    const a = mine ? me : others.get(v.u);
    if (a && (!v.t || G.Social.now() - v.t < 15000)) a.bubble = { text: v.m.slice(0, 80) + (v.m.length > 80 ? '…' : ''), t: C().chat.bubble };
  }

  /** Envoie un message ; false si refusé (vide, trop tôt). */
  function say(text) {
    if (!on) return false;
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, C().chat.max);
    if (!text) return false;
    const now = performance.now();
    if (now - lastMsgAt < C().chat.every * 1000) { G.UI.toast('Más despacio…', 1200); return false; }
    lastMsgAt = now;
    db.ref('plaza/c').push({ u: uid, n: name, m: text, t: TS() }).catch(e => console.warn('[Plaza] chat:', e && e.code));
    return true;
  }

  /** Modérateur : vide tout le chat (database.rules.json : admins/{uid}). */
  function clearChat() {
    if (!on || !admin) return;
    db.ref('plaza/c').remove()
      .then(() => { G.PlazaUI.system(G.T('Has vaciado el chat.')); })
      .catch(e => { console.warn('[Plaza] vaciar:', e && e.code); G.UI.toast('No tienes permiso para vaciar el chat.', 3000); });
  }

  /** Efface les vieux messages (les règles n'autorisent que ceux de plus de keepDays jours). */
  function cleanOld() {
    const lim = G.Social.now() - C().chat.keepDays * 86400000;
    db.ref('plaza/c').orderByChild('t').endAt(lim).limitToFirst(100).once('value')
      .then(s => s.forEach(c => { c.ref.remove().catch(() => {}); }))
      .catch(() => {});
  }

  // ---------------- ton Pokémon ----------------

  /** Change le Pokémon que tu montres (plaza-ui.js : « Cambiar de Pokémon »). */
  function show(dex, shiny) {
    if (!on || !G.DB.save.owned[dex]) return;
    setMon(me, dex, !!shiny && G.DB.ownsShiny(dex));
    setBuddy(me, myBuddyDex(), G.Buddy.shinyFor(me.dex));
    G.Sprites.preload([dex], 8000, me.shiny);
    myRef.update({ d: me.dex, s: me.shiny ? 1 : 0, b: me.buddy ? me.buddy.dex : 0, bs: me.buddy && me.buddy.shiny ? 1 : 0 }).catch(() => {});
  }

  function update(dt) {
    if (!on || !me) return;
    const P = C();
    // On ne bouge pas en écrivant dans le chat ni avec une fenêtre ouverte.
    const el = document.activeElement, typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
    const [ax, ay] = typing || G.PlazaUI.modal() ? [0, 0] : G.Input.axis();
    me.moving = !!(ax || ay);
    // Borne de vitesse : à côté d'une, le compte repart (son et éclat seulement en l'activant).
    const Bo = P.boost;
    if (Bo) {
      me.boost = Math.max(0, (me.boost || 0) - dt);
      for (const b of boosts) {
        if (G.U.dist2(me.x, me.y, b.x, b.y) >= Bo.reach * Bo.reach) continue;
        if (me.boost < Bo.time - 1) {
          G.Audio.sfx('select');
          G.FX.burst(b.x, b.y - 50, '#9ae6ff', 16, 140);
          G.FX.dmgText(me.x, me.y - 60, G.T('¡Turbo!'), '#ffd23f', true);
        }
        me.boost = Bo.time;
      }
    }
    const speed = P.speed * (Bo && me.boost > 0 ? Bo.mul : 1) * G.Village.speedMul();   // (FORK : boisson du café du village)
    // Grottes : en touchant une entrée (ou une échelle), on passe de l'autre côté. Celle où l'on
    // arrive ne renvoie pas tout de suite : il faut d'abord s'en éloigner (`lock`).
    if (lock && G.U.dist2(me.x, me.y, lock.x, lock.y) > (lock.r + 30) ** 2) lock = null;
    for (const pt of portals) {
      if (pt === lock || G.U.dist2(me.x, me.y, pt.x, pt.y) >= pt.r * pt.r) continue;
      me.x = pt.to[0]; me.y = pt.to[1]; lock = pt.back;
      if (me.buddy) { me.buddy.x = me.x - 30; me.buddy.y = me.y + 6; }
      G.Camera.x = me.x; G.Camera.y = me.y;
      G.Audio.sfx('select');
      G.FX.burst(me.x, me.y - 20, '#c8a27a', 14, 120);
      lastSent = null;
      break;
    }
    if (me.moving) {
      me.x += ax * speed * dt; me.y += ay * speed * dt;
      // (une traînée d'étincelles tant que ça dure)
      if (me.boost > 0 && (trailT -= dt) <= 0) {
        trailT = 0.05;
        G.FX.px(me.x + G.U.rand(-8, 8), me.y - G.U.rand(0, 10), Math.random() < 0.5 ? '#9ae6ff' : '#ffd23f', { vx: -ax * 60, vy: -ay * 60 - 20, life: 0.35 });
      }
      G.World.collide(me);
      me.dir = G.Sprites.dirFromAngle(Math.atan2(ay, ax));
    }
    G.Village.update(me, dt, ay);                                     // FORK : portes, habitants, boisson du café
    animate(me, me.moving, dt);
    updateWanderers(dt);
    for (const [, a] of others) {
      const ox = a.x, oy = a.y;
      if (G.U.dist2(a.x, a.y, a.tx, a.ty) > 400 * 400) { a.x = a.tx; a.y = a.ty; }
      else { a.x = G.U.damp(a.x, a.tx, 10, dt); a.y = G.U.damp(a.y, a.ty, 10, dt); }
      animate(a, a.netMove || Math.abs(a.x - ox) + Math.abs(a.y - oy) > 0.6, dt);
    }
    // Panneau secret : en s'approchant, il montre son code (un petit son la première fois).
    for (const s of signs) {
      const near = G.U.dist2(me.x, me.y, s.x, s.y) < P.signReach * P.signReach;
      if (near && !s.seen) { s.seen = true; G.Audio.sfx('shiny'); G.FX.burst(s.x, s.y - 30, '#ffd23f', 14, 120); }
      s.near = near;
    }
    G.Camera.follow(me.x, me.y, dt);
    G.World.update(dt, G.Camera);
    G.FX.update(dt);

    // Réseau : ta position (seulement si elle a changé), et un signe de vie de temps en temps.
    if ((sendT -= dt) <= 0) {
      sendT = 1 / P.sendHz;
      const cur = { x: Math.round(me.x), y: Math.round(me.y), r: me.dir, m: me.moving ? 1 : 0 };
      if (!lastSent || cur.m !== lastSent.m || cur.r !== lastSent.r || Math.abs(cur.x - lastSent.x) + Math.abs(cur.y - lastSent.y) > 1) {
        lastSent = cur;
        myRef.update(cur).catch(() => {});
      }
    }
    if ((beatT += dt) > P.beat) { beatT = 0; myRef.update({ t: TS() }).catch(() => {}); }
  }

  /** Animation (marche / sur place, sans clignoter) et compagnon qui suit. */
  function animate(a, moving, dt) {
    if (moving) a.walkT = 0.25;
    a.walkT = Math.max(0, a.walkT - dt);
    a.anim.dir = a.dir;
    a.anim.loop(a.walkT > 0 ? 'Walk' : 'Idle');
    a.anim.update(dt);
    if (a.bubble && (a.bubble.t -= dt) <= 0) a.bubble = null;
    const b = a.buddy;
    if (!b) return;
    const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
    if (d > 600) { b.x = a.x - 30; b.y = a.y + 6; }
    else if (d > 40) {
      const step = Math.min(d - 40, C().speed * (a.boost > 0 && C().boost ? C().boost.mul : 1) * 1.15 * (d > 120 ? 1.6 : 1) * dt);   // (FORK : suit aussi au turbo)
      b.x += dx / d * step; b.y += dy / d * step;
      b.walkT = 0.3;
      if (d > 48) b.anim.dir = G.Sprites.dirFromAngle(Math.atan2(dy, dx));
    }
    b.walkT = Math.max(0, b.walkT - dt);
    b.anim.loop(b.walkT > 0 || moving ? 'Walk' : 'Idle');
    b.anim.update(dt);
  }

  // ---------------- dibujo ----------------

  const all = () => (me ? [me, ...visible().map(([, a]) => a)] : []);

  /** Les Pokémon (et compagnons), pour l'ordre d'affichage par Y avec le décor. */
  function drawables() {
    const out = [];
    for (const a of all()) {
      out.push({ y: a.y, draw(ctx) { G.Sprites.drawShadow(ctx, a.dex, a.x, a.y, a.sc); a.anim.draw(ctx, a.x, a.y, {}); } });
      const b = a.buddy;
      if (b) out.push({ y: b.y, draw(ctx) { G.Sprites.drawShadow(ctx, b.dex, b.x, b.y, b.sc); b.anim.draw(ctx, b.x, b.y, {}); } });
    }
    for (let i = 0; i < wanderers.length; i++) {
      const w = wanderers[i];
      if (!G.Camera.sees(w.x, w.y, 64)) continue;
      out.push({ y: w.y, draw(ctx) { G.Sprites.drawShadow(ctx, w.dex, w.x, w.y, w.sc); w.anim.draw(ctx, w.x, w.y, {}); } });
    }
    out.push(...G.Village.drawables());                               // FORK : marchands et habitants du village
    return out;
  }

  /** Noms et bulles de chat, par-dessus tout (jamais traduits : c'est ce qu'écrivent les joueurs). */
  function drawLabels(ctx) {
    const raw = (m, s, x, y) => G.I18n.rawCanvas(ctx, m, s, x, y);
    ctx.save();
    ctx.textAlign = 'center';
    // Panneaux secrets : un cadre pixel (bois et or) avec le code, au-dessus du panneau.
    for (const s of signs) {
      if (!s.near) continue;
      const l1 = G.T('Código secreto'), l2 = s.code.toUpperCase(), l3 = G.T('Escríbelo en «Código», en el menú');
      ctx.font = '600 9px Pixelify, monospace';
      const w3 = ctx.measureText(l3).width;
      ctx.font = '700 14px Pixelify, monospace';
      const bw = Math.round(Math.max(G.I18n.rawCanvas(ctx, 'measureText', l2).width, w3) / 2) * 2 + 20, bh = 50;
      const bx = Math.round(s.x - bw / 2), by = Math.round(s.y - 44 - bh);
      ctx.fillStyle = '#3a2412'; ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#1b1208'; ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(bx + 2, by + 2, 2, 2); ctx.fillRect(bx + bw - 4, by + 2, 2, 2);
      ctx.fillRect(bx + 2, by + bh - 4, 2, 2); ctx.fillRect(bx + bw - 4, by + bh - 4, 2, 2);
      ctx.font = '600 10px Pixelify, monospace'; ctx.fillStyle = '#d0a468'; ctx.fillText(l1, s.x, by + 14);
      ctx.font = '700 14px Pixelify, monospace'; ctx.fillStyle = '#ffe9a8'; raw('fillText', l2, s.x, by + 31);
      ctx.font = '600 9px Pixelify, monospace'; ctx.fillStyle = '#b9cbf0'; ctx.fillText(l3, s.x, by + 44);
    }
    for (const a of all()) {
      const top = a.y - a.bodyH - 6;
      ctx.font = '700 10px Pixelify, monospace';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)';
      raw('strokeText', a.name, a.x, top);
      ctx.fillStyle = a === me ? '#ffd23f' : G.Minimap.colorOf(a.name);   // (la couleur de son point sur la carte)
      raw('fillText', a.name, a.x, top);
      if (!a.bubble) continue;
      ctx.font = '600 11px Pixelify, monospace';
      const tw = G.I18n.rawCanvas(ctx, 'measureText', a.bubble.text).width, bw = Math.min(260, tw + 14), bh = 20, by = top - 12 - bh;
      ctx.globalAlpha = Math.min(1, a.bubble.t / 0.4);
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.strokeStyle = '#1b2540'; ctx.lineWidth = 2;
      G.HUD.roundRect(ctx, a.x - bw / 2, by, bw, bh, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(a.x - 5, by + bh); ctx.lineTo(a.x, by + bh + 6); ctx.lineTo(a.x + 5, by + bh); ctx.fill();
      ctx.fillStyle = '#1b2540';
      ctx.save(); ctx.beginPath(); ctx.rect(a.x - bw / 2 + 4, by, bw - 8, bh); ctx.clip();
      raw('fillText', a.bubble.text, a.x, by + 14);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    G.Village.drawLabels(ctx, me);                                    // FORK : noms des bâtiments, « Parler »
  }

  /** Le joueur sous ce point du monde (clic sur un Pokémon : sa fiche), ou null. */
  function pick(x, y) {
    let best = null, bd = 40 * 40;
    for (const a of all()) {
      const d = G.U.dist2(x, y, a.x, a.y - a.bodyH * 0.5);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  /** Pour la grande carte du salon (ui/minimap.js : drawPlaza). */
  const mapList = () => all().map(a => ({ x: a.x, y: a.y, name: a.name, me: a === me }));

  return { enter, leave, update, drawables, drawLabels, say, show, pick, clearChat, mapList,
           get active() { return on; }, get me() { return me; }, get count() { return on ? visible().length + 1 : 0; } };
})();
