/* ============ minimap.js — petite carte en haut à droite (FORK) ============
 * Visible dès le début de la partie (sauf en duel), et en grand dans le salon global
 * (systems/plaza.js : drawPlaza). Tout est en pixel art, sur une grille de `scale` px :
 *   - le fond : chaque case fait `scale` × `scale` px aux couleurs de son biome (sol tramé,
 *     roche avec son arête éclairée et son ombre, eau avec ses reflets), et les décors y sont
 *     posés en petits sprites (arbres, rochers, buissons, cristaux, colonnes...) ;
 *   - les repères : de petites icônes pixel (toi, tes coéquipiers, boss, faille, donjons,
 *     tunnels, ruines, nids, marchands, coffres à cadenas, sources, autels) dessinées à ×2 ;
 *   - le cadre : bordure biseautée et rivets, en pixels.
 * Les boss, la faille et les coéquipiers hors de la carte restent collés au bord.
 *
 * Le fond n'est recalculé que lorsqu'on a parcouru `step` cases, que le biome imposé change
 * (faille, rotation) ou que le brouillard se dissipe ; le reste est redessiné à chaque image.
 * Réglages : G.FORK.features.minimap (js/data/fork-config.js) ; false = pas de minimap.
 */
G.Minimap = (() => {
  const cfg = () => G.FORK.features.minimap;
  const PX = 2;                       // taille d'un pixel d'icône à l'écran
  // FORK : coffres à cadenas vus (mémoire), repères de la carte (systems/landmarks.js), brouillard.
  const chests = new Map();
  let pois = [], poiT = 0, marks = [], fogT = 0, lastT = 0;
  const fogOn = () => !!((G.FORK.features.mapPlus || {}).fog && G.MAP_PLUS && G.MAP_PLUS.fog && G.World.spatial());

  // ---------------- couleurs ----------------

  const rgbs = new Map();
  function rgb(hex) {
    let c = rgbs.get(hex);
    if (!c) {
      const n = /^#[0-9a-f]{6}$/i.test(hex || '') ? parseInt(hex.slice(1), 16) : 0x707070;
      rgbs.set(hex, c = [n >> 16 & 255, n >> 8 & 255, n & 255]);
    }
    return c;
  }
  const shade = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
  const pick = v => (Array.isArray(v) ? v[0] : v);
  const mid = v => (Array.isArray(v) ? v[Math.floor(v.length / 2)] : v);
  /** Couleurs d'un biome pour la carte (mises en cache). */
  const pals = new Map();
  function pal(bi) {
    let P = pals.get(bi);
    if (P) return P;
    const B = G.Tiles.BIOMES[bi] || G.Tiles.BIOMES[0];
    const fl = rgb(pick(B.floor)), wt = rgb(pick(B.wallTop)), lq = rgb(B.liq);
    P = { floor: [fl, shade(fl, 0.9)], wall: [shade(wt, 0.75), shade(wt, 1.15), shade(wt, 0.45)],
          liq: [lq, shade(lq, 1.25), rgb(B.foam || '#ffffff')],
          // (Nuances du biome : listes du foncé au clair ; on prend une nuance moyenne.)
          leaf: rgb(mid(B.leaf) || '#3f8a3a'), trunk: rgb(mid(B.trunk) || '#5b3b22'), rock: rgb(mid(B.rock) || pick(B.wallTop) || '#8a8a8a') };
    pals.set(bi, P);
    return P;
  }

  // ---------------- le fond ----------------

  /*
   * Peint n × n cases à partir de (tx0, ty0), `K` px par case, dans un canvas réutilisé.
   * `fog(tx, ty)` : 1 = vue, moins = assombrie (brouillard).
   */
  function paintBg(slot, tx0, ty0, n, K, fog) {
    const W = n * K;
    if (!slot.cv || slot.cv.width !== W) {
      slot.cv = document.createElement('canvas'); slot.cv.width = slot.cv.height = W;
      slot.ctx = slot.cv.getContext('2d'); slot.img = slot.ctx.createImageData(W, W);
    }
    const d = slot.img.data, Wo = G.World, H = (x, y, s) => G.U.hash(x, y, s);
    const put = (px, py, c, f) => {
      if (px < 0 || py < 0 || px >= W || py >= W) return;
      const o = (py * W + px) * 4;
      d[o] = c[0] * f; d[o + 1] = c[1] * f; d[o + 2] = c[2] * f; d[o + 3] = 255;
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = tx0 + i, y = ty0 + j, t = Wo.terrainAt(x, y), P = pal(Wo.tileBiome(x, y)), f = fog(x, y);
      for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) {
        let c;
        if (t === 1) {
          // Roche : arête claire en haut, ombre en bas quand la case du dessous n'en est pas.
          c = b === 0 && Wo.terrainAt(x, y - 1) !== 1 ? P.wall[1] : b === K - 1 && Wo.terrainAt(x, y + 1) !== 1 ? P.wall[2] : P.wall[0];
        } else if (t === 2) {
          c = H(x * K + a, y * K + b, 5) < 0.06 ? P.liq[2] : (a + b + y) % 5 === 0 ? P.liq[1] : P.liq[0];
        } else c = P.floor[(H(x, y, 3) < 0.5) ^ ((a + b) & 1) ? 1 : 0];
        put(i * K + a, j * K + b, c, f);
      }
    }
    // Les décors, en petits sprites (ils débordent un peu de leur case, comme sur la carte).
    Wo.propsInTiles(tx0, ty0, tx0 + n - 1, ty0 + n - 1, p => {
      // FORK : bâtiments du village (data/village.js) : chaque case au sol, de la couleur du toit.
      const rf = p.type === 'block' || p.type === 'house' ? p.kind : BUILD[p.type];
      if (rf != null) {
        const c = ROOF[rf % ROOF.length], f = fog(p.tx, p.ty);
        for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) put((p.tx - tx0) * K + a, (p.ty - ty0) * K + b, b === 0 && K > 1 ? shade(c, 1.25) : c, f);
        return;
      }
      const S = DECO[p.type];
      if (!S || p.hp <= 0) return;
      // (Couleurs du biome affiché à cet endroit : celui de la faille ou du salon s'il y en a un.)
      const P = pal(Wo.tileBiome(p.tx, p.ty)), f = fog(p.tx, p.ty);
      const cols = { G: shade(P.leaf, 1.2), g: shade(P.leaf, 1.7), T: P.trunk, D: shade(P.leaf, 0.45), R: P.rock, r: shade(P.rock, 1.3), C: [140, 220, 255], c: [220, 250, 255],
                     Y: [242, 196, 67], B: [150, 100, 60], S: [180, 176, 168], s: [225, 222, 214], P: [255, 138, 216] };
      const ox = (p.tx - tx0) * K + ((K - S[0].length) >> 1), oy = (p.ty - ty0) * K + K - S.length;
      S.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (cols[row[x]]) put(ox + x, oy + y, cols[row[x]], f); });
    });
    slot.ctx.putImageData(slot.img, 0, 0);
  }
  // Décors sur la carte (une lettre = une couleur de pal() ou fixe ; '.' = transparent).
  const DECO = {
    tree:  ['.gg.', 'gGGG', 'GGGD', 'DTTD'],
    rock:  ['.rr', 'RRR'],
    bush:  ['.g.', 'GGG'],
    stump: ['TT'],
    crystal: ['.c', 'CC', 'CC'],
    pillar: ['ss', 'SS', 'SS'],
    statue: ['ss', 'SS', 'SS'],
    stalagmite: ['.r', 'RR'],
    obsidian: ['.r', 'RR'],
    icespike: ['.c', 'CC'],
    crate: ['BB', 'BB'],
    wreck: ['BBB'],
    lamppost: ['Y', 'S'],
    chest: ['YY'],
    // FORK : salon global
    fountain: ['.ssss.', 'sCCCCs', 'sCcCCs', 'sCCCCs', '.ssss.'],
    bench: ['BBB'],
    flowerbed: ['YPY', 'PYP'],
    // FORK : quartiers du grand salon (pas les panneaux secrets : ils restent cachés)
    hedge: ['DD', 'DD'], barrel: ['B'], stall: ['YYY', 'BBB'], tent: ['.Y.', 'YYY'], campfire: ['Y'], log: ['BB'],
    berrytree: ['gG', 'DT'], haystack: ['YY'], well: ['ss'], ballstatue: ['s', 'S'], speedtower: ['C', 'S'],
    cavemouth: ['.RR.', 'RRRR', 'R..R'], temple: ['sss', 'SSS'], obelisk: ['s', 'S'], arch: ['S.S'], bigmushroom: ['P'], boulder: ['RR'],
    bbq: ['Y'], picnic: ['PP'],
    // FORK : village de la Place
    fence: ['s'], mailbox: ['Y'], planter: ['P'], bin: ['D'], vsign: ['BB'], cafetable: ['s']
  };
  // FORK : couleur des toits sur la carte (world.js : PROP.roof ; une maison : sa variante).
  const ROOF = [[200, 60, 62], [62, 110, 210], [60, 150, 82], [214, 132, 58], [140, 76, 196], [52, 150, 160], [222, 170, 40], [124, 82, 48]];
  const BUILD = { pkcenter: 0, pkmart: 1, ctshop: 4, bazaar: 6, cafe: 7 };

  // ---------------- icônes pixel ----------------

  /** Une icône à partir de lignes de lettres (palette), avec un contour sombre ajouté. */
  const icons = new Map();
  function icon(key, R, P) {
    let cv = icons.get(key);
    if (cv) return cv;
    const w = R[0].length + 2, h = R.length + 2;
    cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d'), on = (x, y) => y >= 0 && y < R.length && x >= 0 && x < R[0].length && R[y][x] !== '.';
    c.fillStyle = '#0b1020';
    for (let y = -1; y <= R.length; y++) for (let x = -1; x <= R[0].length; x++) {
      if (on(x, y)) continue;
      if (on(x + 1, y) || on(x - 1, y) || on(x, y + 1) || on(x, y - 1)) c.fillRect(x + 1, y + 1, 1, 1);
    }
    R.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (P[row[x]]) { c.fillStyle = P[row[x]]; c.fillRect(x + 1, y + 1, 1, 1); } });
    icons.set(key, cv);
    return cv;
  }
  const DOT = ['.ccc.', 'ccccc', 'ccwcc', 'ccccc', '.ccc.'];
  const ICON = {
    me:     () => icon('me', DOT, { c: '#ffd23f', w: '#ffffff' }),
    mate:   () => icon('mate', DOT, { c: '#5fe08a', w: '#e8fff0' }),
    player: col => icon('pl' + col, DOT, { c: col, w: '#ffffff' }),
    boss:   () => icon('boss', ['..y..', '.yyy.', 'yyyyy', '.yyy.', '.y.y.'], { y: '#ffd23f' }),
    rift:   () => icon('rift', ['..p..', '.ppp.', 'ppwpp', '.ppp.', '..p..'], { p: '#c9a6ff', w: '#ffffff' }),
    dungeon: col => icon('dg' + col, ['.ggg.', 'ggggg', 'gkkkg', 'gkckg', 'gkkkg'], { g: '#8a8a96', k: '#06060a', c: col }),
    tunnel: () => icon('tn', ['.bbb.', 'bkykb', 'bkkkb', 'bkykb', '.bbb.'], { b: '#8a6238', k: '#06060a', y: '#c8a27a' }),
    ruins:  () => icon('ru', ['yyyyy', '.y.y.', '.y.y.', '.y.y.', 'yyyyy'], { y: '#ffd23f' }),
    nest:   col => icon('ne' + col, ['.ww.', 'wcww', 'wwcw', 'wcww', '.ww.'], { w: '#fff6e0', c: col }),
    merchant: () => icon('me2', ['..b..', '.bbb.', 'bgbgb', 'bgggb', '.bbb.'], { b: '#8a6238', g: '#7ee07a' }),
    bigchest: () => icon('ch', ['bbbbb', 'byyyb', 'bbybb', 'bbbbb'], { b: '#a8752a', y: '#ffd23f' }),
    spring: () => icon('sp', ['..c..', '.ccc.', 'ccwcc', '.ccc.'], { c: '#5fd0ff', w: '#ffffff' }),
    altar:  () => icon('al', ['..m..', '.mmm.', 'mmwmm', '.mmm.', '..m..'], { m: '#ff8ad8', w: '#ffffff' })
  };
  /** Dessine une icône centrée sur (x, y), sur la grille de PX px. */
  function put(ctx, cv, x, y, k = PX) {
    const w = cv.width * k, h = cv.height * k;
    ctx.drawImage(cv, Math.round((x - w / 2) / PX) * PX, Math.round((y - h / 2) / PX) * PX, w, h);
  }

  /** Cadre pixel biseauté (fond, bordures, rivets) autour de (x0, y0, S, S). */
  function frame(ctx, x0, y0, W, H) {
    const b = PX;
    ctx.fillStyle = '#0b1020'; ctx.fillRect(x0 - 4 * b, y0 - 4 * b, W + 8 * b, H + 8 * b);
    ctx.fillStyle = '#3d5fa8'; ctx.fillRect(x0 - 3 * b, y0 - 3 * b, W + 6 * b, H + 6 * b);
    ctx.fillStyle = '#8fb0ff'; ctx.fillRect(x0 - 3 * b, y0 - 3 * b, W + 6 * b, b); ctx.fillRect(x0 - 3 * b, y0 - 3 * b, b, H + 6 * b);
    ctx.fillStyle = '#22396e'; ctx.fillRect(x0 - 3 * b, y0 + H + 2 * b, W + 6 * b, b); ctx.fillRect(x0 + W + 2 * b, y0 - 3 * b, b, H + 6 * b);
    ctx.fillStyle = '#0b1020'; ctx.fillRect(x0 - b, y0 - b, W + 2 * b, H + 2 * b);
    ctx.fillStyle = '#050914'; ctx.fillRect(x0, y0, W, H);
    for (const [cx, cy] of [[x0 - 3 * b, y0 - 3 * b], [x0 + W + b, y0 - 3 * b], [x0 - 3 * b, y0 + H + b], [x0 + W + b, y0 + H + b]]) {
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(cx, cy, 2 * b, 2 * b);
      ctx.fillStyle = '#fff1b8'; ctx.fillRect(cx, cy, b, b);
    }
  }

  // ---------------- en partie ----------------

  const run = {};                     // fond de la partie : { cv, ctx, img, cx0, cy0, R, key }

  function draw(ctx, w, h, pl, touch, sa) {
    const C = cfg();
    if (!C || !pl || G.Duel.active) return;
    const W = G.World, TS = W.TS, K = C.scale || 2, narrow = w < 520;
    const R = narrow ? Math.min(20, touch ? (C.rangeTouch || 26) : C.range) : (touch ? (C.rangeTouch || 26) : C.range);
    const ptx = pl.x / TS, pty = pl.y / TS, tx = Math.floor(ptx), ty = Math.floor(pty), RB = R + C.step;
    const key = String(W.biome) + '|' + (W.arena ? W.arena.tx + ',' + W.arena.ty : '') + '|' + RB;
    const now = performance.now();
    // Le brouillard se dissipe en marchant : on redessine le fond de temps en temps.
    if (fogOn() && now - fogT > 1500) { fogT = now; run.key = ''; }
    if (run.key !== key || Math.abs(tx - run.cx0) >= C.step || Math.abs(ty - run.cy0) >= C.step) {
      const FG = !W.arena && fogOn() && G.MAP_PLUS.fog, fk = FG ? FG.alpha : 1;
      // (Brouillard : par cases de `block` tuiles ; une recherche par bloc, pas par case.)
      const seen = new Map(), B = FG ? FG.block : 1;
      const fog = FG ? (x, y) => {
        const k = Math.floor(x / B) * 65536 + Math.floor(y / B);
        let v = seen.get(k);
        if (v === undefined) seen.set(k, v = G.Landmarks.isSeen(x, y) ? 1 : fk);
        return v;
      } : () => 1;
      paintBg(run, tx - RB, ty - RB, 2 * RB + 1, K, fog);
      run.key = key; run.cx0 = tx; run.cy0 = ty; run.RB = RB;
    }
    // Nouvelle partie (le temps repart à zéro) : on oublie les coffres de la précédente.
    const gt = G.Game.st.time;
    if (gt < lastT) chests.clear();
    lastT = gt;
    if (now - poiT > 500) {
      poiT = now;
      const scanR = R * TS * 1.5;
      pois = W.specialsNear(pl.x, pl.y, scanR).filter(p => p.type !== 'trap' && !(p.type === 'altar' && p.used));
      // FORK : les coffres à cadenas vus restent en mémoire (au bord de la carte) jusqu'à leur ouverture.
      if (!W.arena) {
        for (const [kk, c] of chests) if (G.U.dist2(c.x, c.y, pl.x, pl.y) < scanR * scanR && !pois.some(p => p.type === 'bigchest' && p.x === c.x && p.y === c.y)) chests.delete(kk);
        for (const p of pois) if (p.type === 'bigchest') chests.set(p.x + ',' + p.y, { x: p.x, y: p.y });
      }
      marks = G.Landmarks.markers();
    }

    const S = (2 * R + 1) * K;
    const x0 = Math.round((w - S - (narrow ? 14 : 20) - sa.right - (touch && !narrow ? 56 : 0)) / PX) * PX;
    const y0 = Math.round(((narrow && touch ? 60 : 18) + sa.top + (G.Weather.current ? 34 : 0)) / PX) * PX;
    const mx = x0 + S / 2, my = y0 + S / 2;
    const at = (x, y) => [mx + (x / TS - ptx) * K, my + (y / TS - pty) * K];
    const inside = q => q[0] >= x0 && q[0] <= x0 + S && q[1] >= y0 && q[1] <= y0 + S;
    const edge = q => [G.U.clamp(q[0], x0 + 6, x0 + S - 6), G.U.clamp(q[1], y0 + 6, y0 + S - 6)];

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    frame(ctx, x0, y0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, S, S); ctx.clip();
    ctx.globalAlpha = C.alpha;
    const n = 2 * run.RB + 1;
    ctx.drawImage(run.cv, Math.round(mx + (run.cx0 - run.RB - ptx) * K), Math.round(my + (run.cy0 - run.RB - pty) * K), n * K, n * K);
    ctx.globalAlpha = 1;

    // Ce qu'on voit à l'écran : un cadre en pointillés de pixels.
    const cam = G.Camera, vw = Math.round(w / cam.scale / TS * K / PX) * PX, vh = Math.round(h / cam.scale / TS * K / PX) * PX;
    const vc = at(cam.left() + w / cam.scale / 2, cam.top() + h / cam.scale / 2);
    const vx = Math.round((vc[0] - vw / 2) / PX) * PX, vy = Math.round((vc[1] - vh / 2) / PX) * PX;
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < vw; i += 2 * PX) { ctx.fillRect(vx + i, vy, PX, 1); ctx.fillRect(vx + i, vy + vh, PX, 1); }
    for (let i = 0; i < vh; i += 2 * PX) { ctx.fillRect(vx, vy + i, 1, PX); ctx.fillRect(vx + vw, vy + i, 1, PX); }

    // Objets à utiliser, puis coffres déjà vus (au bord s'ils sont loin).
    for (const p of pois) {
      const q = at(p.x, p.y);
      if (inside(q)) put(ctx, p.type === 'bigchest' ? ICON.bigchest() : p.type === 'spring' ? ICON.spring() : ICON.altar(), q[0], q[1]);
    }
    for (const c of chests.values()) {
      const q = at(c.x, c.y);
      if (!inside(q)) put(ctx, ICON.bigchest(), ...edge(q));
    }
    // FORK : repères de la carte.
    for (const m of marks) {
      const q = at(m.x, m.y);
      if (!inside(q)) continue;
      const I = m.kind === 'dungeon' ? ICON.dungeon(m.col) : m.kind === 'tunnel' ? ICON.tunnel() : m.kind === 'ruins' ? ICON.ruins()
              : m.kind === 'nest' ? ICON.nest(m.col) : m.kind === 'merchant' ? ICON.merchant() : null;
      if (I) put(ctx, I, q[0], q[1]);
    }
    // Ennemis : un pixel rouge (cyan pour un shiny) ; les boss restent au bord s'ils sont loin.
    const bosses = [];
    for (const e of G.EnemyMgr.all()) {
      if (e.dead) continue;
      const q = at(e.x, e.y);
      if (e.boss || e.legend) { bosses.push(q); continue; }
      if (!inside(q)) continue;
      const qx = Math.round(q[0] / PX) * PX, qy = Math.round(q[1] / PX) * PX;
      ctx.fillStyle = e.shiny ? '#9ae6ff' : '#ff5f6d'; ctx.fillRect(qx - PX / 2, qy - PX / 2, PX, PX);
    }
    for (const q of bosses) put(ctx, ICON.boss(), ...edge(q));
    // La faille, qui clignote.
    // (Pas dans un donjon : la faille qui attend dehors est sur la carte, pas dans la grotte.)
    const rift = !G.Rift.inArena && G.Rift.rift;
    if (rift && Math.floor(now / 300) % 2) put(ctx, ICON.rift(), ...edge(at(rift.x, rift.y)));
    // Coéquipiers, puis toi par-dessus.
    for (const p of G.Game.everyone()) if (p && p !== pl && !p.dead) put(ctx, ICON.mate(), ...edge(at(p.x, p.y)));
    put(ctx, ICON.me(), mx, my);
    ctx.restore();
    ctx.restore();
  }

  // ---------------- salon global ----------------

  const plz = {};                     // fond du salon : tout le salon, peint une fois
  const COLS = ['#5fe08a', '#5fd0ff', '#ff8ad8', '#c9a6ff', '#ff9a4d', '#9ae6ff', '#f4f08a', '#ff5f6d'];
  const colorOf = name => { let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) | 0; return COLS[Math.abs(h) % COLS.length]; };

  /**
   * FORK : la grande carte du salon global (systems/plaza.js) : tout le salon d'un coup, et
   * chaque joueur en gros point de sa couleur (toi en doré). `list` : [{ x, y, name, me }].
   */
  function drawPlaza(ctx, w, h, list) {
    const P = G.PLAZA, W = G.World, TS = W.TS, a = W.arena;
    if (!P || !a) return;
    // (FORK, 02/12/2026 : le salon est bien plus grand : px par case réduits pour que la carte tienne)
    const sa = G.Touch.safeArea();
    const R = a.r + 1, small = w < 700, fit = Math.floor((w < 480 ? 128 : small ? 180 : 380) / (2 * R + 1));
    const K = Math.max(1, Math.min(small ? 2 : P.mapScale || 3, fit));
    const key = a.tx + ',' + a.ty + ',' + K;
    if (plz.key !== key) { paintBg(plz, a.tx - R, a.ty - R, 2 * R + 1, K, () => 1); plz.key = key; }
    const S = (2 * R + 1) * K;
    const x0 = Math.round((w - S - 14 - sa.right) / PX) * PX, y0 = Math.round(((small ? 68 : 18) + sa.top) / PX) * PX;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    frame(ctx, x0, y0, S, S);
    ctx.drawImage(plz.cv, x0, y0, S, S);
    const cx = (a.tx - R) * TS, cy = (a.ty - R) * TS;
    const at = (x, y) => [x0 + (x - cx) / TS * K, y0 + (y - cy) / TS * K];
    // Les autres d'abord, toi par-dessus : de gros points (×3) bien visibles.
    const big = small ? 2 : 3;
    // (FORK : ceux qui sont dans une grotte, loin du salon, ne sont pas sur la carte)
    const inside = p => Math.hypot(p.x / TS - a.tx, p.y / TS - a.ty) < R;
    for (const p of list) if (!p.me && inside(p)) put(ctx, ICON.player(colorOf(p.name)), ...at(p.x, p.y), big);
    for (const p of list) if (p.me && inside(p)) put(ctx, ICON.me(), ...at(p.x, p.y), big);
    ctx.restore();
  }

  return { draw, drawPlaza, colorOf };
})();
