/* ============ world.js — arena abierta infinita con obstáculos ============
 *
 * Terreno por tile, determinista (ruido de valor con semilla):
 *   floor   suelo (con manchas de tierra)
 *   wall    formaciones rocosas: bloquean a quien camina y a los proyectiles
 *   liquid  agua (ralentiza) o lava en el volcán (quema)
 *
 * Objetos del escenario (props), dibujados ordenados por Y con las entidades:
 *   tree    bloquea, indestructible (cobertura)
 *   rock    bloquea, se rompe; puede soltar experiencia, monedas o bayas
 *   chest   bloquea, se rompe; suelta un buen botín
 *   grass   hierba alta, no bloquea; se corta con cualquier ataque
 *   altar   altar de poder: al tocarlo da un poder temporal (una vez)
 *   spring  manantial: cura mientras estás encima; se agota y se recarga
 *   bigchest cofre con candado: se abre quedándote al lado unos segundos
 *   trap    trampa (veneno, pegajosa, explosiva): salta al pisarla, también
 *           con los enemigos
 *   (la lógica de los interactivos está en systems/interact.js)
 *
 * Grieta: setArena() convierte una zona lejana del mapa en una arena redonda
 * cerrada por paredes, donde se lucha contra un legendario (systems/rift.js).
 *
 * Los Pokémon voladores, los fantasma y los jefes ignoran el terreno.
 *
 * Coordenadas: (x, y) de una entidad = sus PIES, en el plano del suelo.
 * Los chunks se separan en DATOS (baratos, siempre) e IMAGEN (horneada a
 * resolución de arte y sólo para los visibles).
 */
G.World = (() => {
  const T = G.Tiles.T;                     // px de arte por tile
  const N = 16;                            // tiles por chunk
  const TS = T * G.Sprites.PX;             // tamaño de tile en mundo (32)
  const CW = N * TS;                       // tamaño de chunk en mundo (512)
  const FLOOR = 0, WALL = 1, LIQUID = 2;
  const KIND = ['floor', 'wall', 'liquid'];

  let seed = 1;
  // FORK : biomes par régions (js/data/biomes.js). `override` = biome imposé à toute la carte
  // (mode 'rotation' du jeu d'origine, arène de faille, Arceus, fond du menu) ; null = les
  // régions. `here` = biome de la région sous la caméra (nom, musique, météo).
  let override = 0, here = 0;
  const spatial = () => ((G.FORK.features || {}).biomes || {}).mode === 'spatial';
  let arena = null;                        // { tx, ty, r } en tiles
  const data = new Map();                  // "cx,cy" -> datos del chunk
  let images = new Map();                  // "cx,cy" -> canvas horneado
  // Cambio de bioma: durante FADE segundos se funde la paleta vieja con la nueva.
  const FADE = 2.6;
  let fade = null;                         // { from, images, t }
  const MAX_IMAGES = 48, MAX_DATA = 400;
  // FORK (fluidité) : quand un cache est plein, on jette le plus ancien morceau HORS de la zone
  // autour de la caméra (`keep`, en chunks) : jamais un morceau qu'on voit, qu'il faudrait
  // repeindre aussitôt. `imgCap` grandit si l'écran (dézoomé) en montre plus que MAX_IMAGES.
  const keep = { x0: 0, x1: 0, y0: 0, y1: 0 };
  let imgCap = MAX_IMAGES;
  function trim(map, max) {
    if (map.size <= max) return;
    for (const k of map.keys()) {
      const i = k.indexOf(','), cx = +k.slice(0, i), cy = +k.slice(i + 1);
      if (cx < keep.x0 || cx > keep.x1 || cy < keep.y0 || cy > keep.y1) { map.delete(k); return; }
    }
    map.delete(map.keys().next().value);
  }
  const broken = new Set();                // props destruidos: "tx,ty"
  let nextPropId = 1;

  // ---------------- ruido ----------------

  const H = (x, y, s) => G.U.hash(x, y, s);

  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = H(xi, yi, s), b = H(xi + 1, yi, s), c = H(xi, yi + 1, s), d = H(xi + 1, yi + 1, s);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  const fbm = (x, y, s) => vnoise(x, y, s) * 0.65 + vnoise(x * 2.13 + 17, y * 2.13 - 9, s + 1) * 0.35;

  // ---------------- régions de biomes (FORK) ----------------

  const RC = G.BIOME_CFG;
  const NB = G.Tiles.NORMAL;
  const PICK = G.Tiles.BIOMES.slice(0, NB).map((b, i) => [i, b.def.enabled === false ? 0 : (b.def.weight || 1)]).filter(x => x[1] > 0);
  const PICK_W = PICK.reduce((a, x) => a + x[1], 0);
  const START = Math.max(0, G.Tiles.BIOMES.slice(0, NB).findIndex(b => b.def.start));
  let startCell = '0,0';
  const bio = new Map();                   // "cx,cy" -> { core, paint } (biome de chaque tuile)

  /** Centre (en tuiles) de la région de la cellule (gx, gy). */
  const cellPoint = (gx, gy) => [(gx + 0.15 + 0.7 * H(gx, gy, seed + 11)) * RC.CELL, (gy + 0.15 + 0.7 * H(gx, gy, seed + 12)) * RC.CELL];
  function cellBiome(gx, gy) {
    if (gx + ',' + gy === startCell) return START;
    let r = H(gx, gy, seed + 13) * PICK_W;
    for (const [i, w] of PICK) { r -= w; if (r <= 0) return i; }
    return PICK[PICK.length - 1][0];
  }
  // FORK (fluidité) : centre et biome de chaque cellule, calculés une fois (regionAt en lit 9 par case).
  const cells = new Map();
  function cellInfo(gx, gy) {
    const k = (gx + 32768) * 65536 + (gy + 32768);
    let C = cells.get(k);
    if (!C) {
      if (cells.size > 4096) cells.clear();
      const [px, py] = cellPoint(gx, gy);
      cells.set(k, C = [px, py, cellBiome(gx, gy)]);
    }
    return C;
  }
  /** Les deux régions les plus proches : { b1, b2, edge, cell } ; edge ≈ 2 × distance (tuiles) à la frontière. */
  function regionAt(tx, ty) {
    const gx0 = Math.floor(tx / RC.CELL), gy0 = Math.floor(ty / RC.CELL);
    // Le départ est une région de plus, centrée sur (0, 0), toujours au moins START_SAFE de rayon :
    // sa « distance » ne compte qu'au-delà de ce rayon (frontière tramée comme les autres).
    let d1 = Math.max(0, Math.hypot(tx, ty) - RC.START_SAFE), d2 = Infinity, b1 = START, b2 = START, c1 = null;
    for (let gy = gy0 - 1; gy <= gy0 + 1; gy++) for (let gx = gx0 - 1; gx <= gx0 + 1; gx++) {
      const C = cellInfo(gx, gy), px = C[0], py = C[1], d = Math.hypot(px - tx, py - ty), b = C[2];
      if (d < d1) { d2 = d1; b2 = b1; d1 = d; b1 = b; c1 = [gx, gy]; } else if (d < d2) { d2 = d; b2 = b; }
    }
    if (!c1) c1 = [gx0, gy0];
    return { b1, b2, edge: b1 === b2 ? Infinity : d2 - d1, cell: c1 };
  }
  /** Biomes des tuiles d'un chunk (core : terrain et effets ; paint : couleurs, tramées à la frontière). */
  function bioChunk(cx, cy) {
    const k = cx + ',' + cy;
    let b = bio.get(k);
    if (b) return b;
    b = { core: new Uint8Array(N * N), paint: new Uint8Array(N * N) };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const tx = cx * N + i, ty = cy * N + j, r = regionAt(tx, ty);
      b.core[j * N + i] = r.b1;
      b.paint[j * N + i] = r.edge < RC.BORDER && H(tx, ty, seed + 17) < 0.5 * (1 - r.edge / RC.BORDER) ? r.b2 : r.b1;
    }
    trim(bio, MAX_DATA);
    bio.set(k, b);
    return b;
  }
  function bioAt(tx, ty, key) {
    const cx = Math.floor(tx / N), cy = Math.floor(ty / N);
    if (cx !== bCx || cy !== bCy || !bC) { bC = bioChunk(cx, cy); bCx = cx; bCy = cy; }
    return bC[key][(ty - cy * N) * N + (tx - cx * N)];
  }
  /** Biome de base d'une tuile (sans l'override) ; 0 hors du mode spatial. */
  const coreBiome = (tx, ty) => spatial() ? bioAt(tx, ty, 'core') : 0;
  const paintBiome = (tx, ty) => spatial() ? bioAt(tx, ty, 'paint') : 0;
  /** Biome visible d'une tuile (couleurs, liquide). */
  const tileBiome = (tx, ty) => override != null ? override : paintBiome(tx, ty);
  const DEF_TERRAIN = { liquid: 0.23, wall: 0.27 };
  const terrainOf = (tx, ty) => spatial() ? (G.Tiles.BIOMES[coreBiome(tx, ty)].def.terrain || DEF_TERRAIN) : DEF_TERRAIN;
  const propsOf = (tx, ty) => (spatial() && G.Tiles.BIOMES[coreBiome(tx, ty)].def.props) || {};
  // FORK : décors des biomes (data/biomes.js : decor = petits décors cuits dans le sol, cover = décors hauts).
  const decorOn = () => !!G.FORK.features.decor;
  const coverOf = (tx, ty) => (G.Tiles.BIOMES[spatial() ? coreBiome(tx, ty) : 0].def || {}).cover || null;

  /** Terreno "puro" de un tile (sin caché). */
  function arenaDist(tx, ty) { return arena ? Math.hypot(tx - arena.tx, ty - arena.ty) : Infinity; }
  /** FORK : porte du donjon (rift.js : spec.door) : un passage de 3 cases creusé dans le mur sud. */
  const doorAt = (lx, ly) => !!(arena && arena.door) && Math.abs(lx) <= 1.5 && ly > 0 && ly <= arena.r + 1.5;

  /**
   * Pasillo libre de la arena: donde aparecéis (sur) y el legendario (norte).
   * Con `clear` en el tema, además un claro donde aterriza Arceus (5 al norte).
   */
  function arenaSafe(tx, ty) {
    const lx = tx - arena.tx, ly = ty - arena.ty;
    // FORK (grande arène décorée) : le centre, les deux points d'arrivée et le couloir entre eux.
    // FORK : place et allées du salon, et autour de ses décors posés (pas de mare dessous).
    if (arena.layout) {
      if (arena.layout.paved(lx, ly)) return true;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (arena.layout.at.has((tx + i) + ',' + (ty + j))) return true;
    }
    if (arena.decor) {
      const s = arena.spawnY, b = arena.bossY != null ? arena.bossY : s, A = G.ARENA_CFG;
      // (Avec une porte au sud, on arrive contre le mur : pas de couloir à travers toute la grotte.)
      return (!arena.door && Math.abs(lx) <= 1.5 && ly >= -b - 3 && ly <= s + 2) || Math.hypot(lx, ly) < A.safe ||
             Math.hypot(lx, ly - s) < 3 || Math.hypot(lx, ly + b + 0.5) < 3.5 || doorAt(lx, ly);
    }
    return (Math.abs(lx) <= 2 && ly >= -6 && ly <= 5) || Math.hypot(lx, ly) < 2.5 ||
           (arena.th.clear > 0 && Math.hypot(lx, ly + 5) < arena.th.clear);
  }

  /*
   * FORK : labyrinthe souterrain (systems/landmarks.js : tunnels), posé comme une arène loin de
   * la carte. Cases de 3 tuiles (couloir de 2, mur de 1), creusé par un parcours en profondeur
   * (même tirage chez tout le monde : sa seed), plus quelques murs ouverts (`loops`) pour avoir
   * des choix. Départ en bas à gauche ; l'arrivée (le coffre) est la case la plus loin à pied.
   */
  function buildMaze(m, cx, cy) {
    const CW = m.cw, CH = m.ch, W = CW * 3 + 1, Hh = CH * 3 + 1;
    const tiles = new Uint8Array(W * Hh).fill(WALL);
    let s = (m.seed | 0) || 1;
    const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    const open = (x, y) => { tiles[y * W + x] = FLOOR; };
    const cellOpen = (i, j) => { for (let b = 1; b <= 2; b++) for (let a = 1; a <= 2; a++) open(i * 3 + a, j * 3 + b); };
    const link = (i, j, di, dj) => {
      if (di) for (let b = 1; b <= 2; b++) open(i * 3 + (di > 0 ? 3 : 0), j * 3 + b);
      else for (let a = 1; a <= 2; a++) open(i * 3 + a, j * 3 + (dj > 0 ? 3 : 0));
    };
    const seen = new Uint8Array(CW * CH), stack = [[0, CH - 1]];
    seen[(CH - 1) * CW] = 1; cellOpen(0, CH - 1);
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (stack.length) {
      const [i, j] = stack[stack.length - 1];
      const nb = DIRS.filter(([a, b]) => i + a >= 0 && i + a < CW && j + b >= 0 && j + b < CH && !seen[(j + b) * CW + i + a]);
      if (!nb.length) { stack.pop(); continue; }
      const [a, b] = nb[Math.floor(rnd() * nb.length)];
      link(i, j, a, b); cellOpen(i + a, j + b); seen[(j + b) * CW + i + a] = 1; stack.push([i + a, j + b]);
    }
    for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
      if (i < CW - 1 && rnd() < (m.loops || 0)) link(i, j, 1, 0);
      if (j < CH - 1 && rnd() < (m.loops || 0)) link(i, j, 0, 1);
    }
    // La case la plus loin du départ, à pied (parcours en largeur sur les cases).
    const dist = new Int16Array(CW * CH).fill(-1), q = [[0, CH - 1]];
    dist[(CH - 1) * CW] = 0;
    let far = [0, CH - 1];
    while (q.length) {
      const [i, j] = q.shift();
      for (const [a, b] of DIRS) {
        const ni = i + a, nj = j + b;
        if (ni < 0 || nj < 0 || ni >= CW || nj >= CH || dist[nj * CW + ni] >= 0) continue;
        const wx = a ? i * 3 + (a > 0 ? 3 : 0) : i * 3 + 1, wy = b ? j * 3 + (b > 0 ? 3 : 0) : j * 3 + 1;
        if (tiles[wy * W + wx] !== FLOOR) continue;
        dist[nj * CW + ni] = dist[j * CW + i] + 1;
        if (dist[nj * CW + ni] > dist[far[1] * CW + far[0]]) far = [ni, nj];
        q.push([ni, nj]);
      }
    }
    const x0 = cx - Math.floor(W / 2), y0 = cy - Math.floor(Hh / 2);
    /** Centre (px) d'une case du labyrinthe. */
    const at = (i, j) => [(x0 + i * 3 + 2) * TS, (y0 + j * 3 + 2) * TS];
    return Object.assign({}, m, { W, H: Hh, x0, y0, tiles, start: [0, CH - 1], end: far, at });
  }
  /** Tuile dans la zone du labyrinthe (avec une marge de mur) : sa valeur, sinon -1. */
  function mazeTile(tx, ty) {
    const rt = roomTile(tx, ty);                     // FORK : pièces du village de la Place
    if (rt >= 0) return rt;
    const m = arena && arena.maze;
    if (!m) {
      // FORK : grottes du salon (buildCaves) : la même chose, pour chacune.
      const c = arena && arena.caves && caveAt(tx, ty);
      if (!c) return -1;
      const lx = tx - c.x0, ly = ty - c.y0;
      return lx >= 0 && ly >= 0 && lx < c.W && ly < c.H ? c.tiles[ly * c.W + lx] : WALL;
    }
    const lx = tx - m.x0, ly = ty - m.y0;
    if (lx < -10 || ly < -10 || lx >= m.W + 10 || ly >= m.H + 10) return -1;
    return lx >= 0 && ly >= 0 && lx < m.W && ly < m.H ? m.tiles[ly * m.W + lx] : WALL;
  }

  // FORK : rivières, grands lacs et chemins (data/biomes.js : BIOME_CFG.lake / river / path et,
  // par biome, terrain.river / terrain.paths). Seulement en mode régions.
  const lakeScale = () => (spatial() && RC.lake) || 13;
  function riverAt(tx, ty, k) {
    const R = RC.river;
    return !!(k > 0 && R && spatial()) && Math.abs(fbm(tx / R.scale, ty / R.scale, seed + 311) - 0.5) < R.width * k;
  }
  /** 0 hors d'un chemin ; vers 1 au milieu du chemin. */
  function pathK(tx, ty) {
    const R = RC.path;
    if (!R || !spatial()) return 0;
    const k = terrainOf(tx, ty).paths || 0;
    if (!k || Math.hypot(tx, ty) < 9) return 0;
    const d = Math.abs(fbm(tx / R.scale, ty / R.scale, seed + 313) - 0.5), w = R.width * k;
    return d < w ? 1 - d / w : 0;
  }

  function terrainRaw(tx, ty) {
    const mt = mazeTile(tx, ty);
    if (mt >= 0) return mt;                          // FORK : labyrinthe souterrain
    const ad = arenaDist(tx, ty);
    if (ad < arena_outer()) {
      if (ad >= arena.r && !doorAt(tx - arena.tx, ty - arena.ty)) return WALL;
      if (arena.layout && arena.layout.pond(tx - arena.tx, ty - arena.ty)) return LIQUID;   // FORK : étangs du salon
      if (arenaSafe(tx, ty)) return FLOOR;
      const th = arena.th;
      // Columnas de 2×2 (cobertura) y charcos según el tipo de la arena.
      if (th.pillars && ad < arena.r - 2 && H(tx >> 1, ty >> 1, seed + 31 + arena.tx) < th.pillars) return WALL;
      if (th.pools && ad < arena.r - 1.5 && fbm(tx / 3.2, ty / 3.2, seed + 37 + arena.tx) < th.pools) return LIQUID;
      return FLOOR;
    }
    const d = Math.hypot(tx, ty);
    if (d < 9) return FLOOR;                          // claro inicial
    const ramp = G.U.clamp((d - 9) / 8, 0, 1);       // aparición suave
    // FORK : les proportions d'eau et de rochers sont celles du biome de la tuile (biomes.js).
    const P = terrainOf(tx, ty);
    if (riverAt(tx, ty, (P.river || 0) * ramp)) return LIQUID;          // FORK : rivières
    const LS = lakeScale();                                              // FORK : lacs plus grands
    if (fbm(tx / LS, ty / LS, seed + 101) < 0.04 + P.liquid * ramp) return LIQUID;
    if (pathK(tx, ty) > 0) return FLOOR;                                 // FORK : les chemins restent libres
    if (fbm(tx / 8, ty / 8, seed + 202) > 1 - P.wall * ramp) return WALL;
    if (P.style === 'blocks') {                       // pâtés de maisons, avec des rues entre eux
      const [px, py] = P.period, [sx, sy] = P.size;
      const bx = Math.floor(tx / px), by = Math.floor(ty / py), lx = tx - bx * px, ly = ty - by * py;
      if (lx >= 1 && lx <= sx && ly >= 1 && ly <= sy && H(bx, by, seed + 41) < P.chance * ramp) return WALL;
    } else if (P.style === 'pillars') {               // colonnes de 2×2
      if (H(tx >> 1, ty >> 1, seed + 43) < P.chance * ramp) return WALL;
    }
    return FLOOR;
  }

  // ---------------- datos de chunk ----------------

  function chunkData(cx, cy) {
    const k = cx + ',' + cy;
    let c = data.get(k);
    if (c) return c;

    c = { cx, cy, terr: new Uint8Array(N * N),
          props: [], solidGrid: new Array(N * N), destrGrid: new Array(N * N), liquids: [] };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const tx = cx * N + i, ty = cy * N + j;
      const t = terrainRaw(tx, ty);
      c.terr[j * N + i] = t;
      if (t === LIQUID) c.liquids.push(tx, ty);
    }
    trim(data, MAX_DATA);
    data.set(k, c);
    placeProps(c);
    return c;
  }

  // FORK (fluidité) : le dernier chunk lu est gardé sous la main (les lectures se suivent presque
  // toujours dans le même) : pas de clé texte à fabriquer ni de recherche. Oublié par forget().
  let tC = null, tCx = NaN, tCy = NaN, bC = null, bCx = NaN, bCy = NaN;
  function forget() { tC = bC = null; tCx = tCy = bCx = bCy = NaN; }
  function terrainAt(tx, ty) {
    const cx = Math.floor(tx / N), cy = Math.floor(ty / N);
    if (cx !== tCx || cy !== tCy || !tC) { tC = data.get(cx + ',' + cy) || chunkData(cx, cy); tCx = cx; tCy = cy; }
    return tC.terr[(ty - cy * N) * N + (tx - cx * N)];
  }

  // (FORK : le salon global est entouré de roche à perte de vue : on ne voit pas le monde derrière.)
  const arena_outer = () => (arena ? arena.r + (arena.decor && arena.decor.layout ? 40 : 7) : 0);

  function addProp(c, p, i, j) {
    c.props.push(p);
    const idx = j * N + i;
    if (p.solid) c.solidGrid[idx] = p;
    if (p.destructible) c.destrGrid[idx] = p;
  }

  function placeProps(c) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      // FORK : pièces du village : seulement leurs meubles (sur des cases bloquées : avant le test du sol).
      if (arena && arena.rooms && roomTile(c.cx * N + i, c.cy * N + j) >= 0) {
        const tx = c.cx * N + i, ty = c.cy * N + j, m = roomAt(tx, ty), f = m && m.props.get(tx + ',' + ty);
        if (f) { const p = makeProp(f[0], tx, ty, f[1]); p.x += f[2] || 0; addProp(c, p, i, j); }
        continue;
      }
      if (c.terr[j * N + i] !== FLOOR) continue;
      const tx = c.cx * N + i, ty = c.cy * N + j;
      if (Math.hypot(tx, ty) < 7) continue;
      if (broken.has(tx + ',' + ty)) continue;
      // FORK : grottes du salon : seulement leurs décors (échelles, panneau, stalagmites), à leurs couleurs.
      const cave = arena && arena.caves ? caveAt(tx, ty) : null;
      if (cave) {
        const f = cave.props.get(tx + ',' + ty);
        if (f) { const p = makeProp(f[0], tx, ty, f[1]); p.biForce = cave.bi; addProp(c, p, i, j); }
        continue;
      }
      if (mazeTile(tx, ty) >= 0) continue;          // FORK : rien dans le labyrinthe (ses objets sont à part)
      // FORK : rien sur les chemins (sauf dans une arène : ils n'y sont pas dessinés).
      if (pathK(tx, ty) > 0 && !(arena && arenaDist(tx, ty) < arena_outer())) continue;

      // Necesita suelo alrededor para no pegarse a paredes / agua.
      // (FORK, fluidité : les voisins du même chunk sont déjà calculés ; seul le bord demande terrainRaw.)
      let open = true;
      for (let b = -1; b <= 1 && open; b++) for (let a = -1; a <= 1; a++) {
        const ii = i + a, jj = j + b;
        const t = ii >= 0 && jj >= 0 && ii < N && jj < N ? c.terr[jj * N + ii] : terrainRaw(tx + a, ty + b);
        if (t !== FLOOR) { open = false; break; }
      }

      // Dentro de la arena: la decoración de su tipo (y nada en el pasillo).
      const ad = arenaDist(tx, ty);
      // FORK : salon global : son aménagement (la fontaine : un seul décor pour ses 3 × 3 cases).
      if (arena && arena.layout && ad < arena.r - 1.2) {
        const Lo = arena.layout, k = tx + ',' + ty;
        if (Lo.fount.has(k)) {
          if (!Lo.fountain) Lo.fountain = makeProp('fountain', arena.tx, arena.ty);
          if (k === Lo.center) c.props.push(Lo.fountain);
          c.solidGrid[j * N + i] = Lo.fountain;
          continue;
        }
        const p = plazaDecor(tx, ty, open);
        if (p) addProp(c, p, i, j);
        continue;
      }
      if (ad < arena_outer() + 2) {
        if (!arena || ad >= arena.r - 1.2 || arenaSafe(tx, ty)) continue;
        if (arena.decor) {                       // FORK : couverts, herbes et pièges (data/biomes.js : G.ARENA_CFG)
          const p = arenaDecor(tx, ty, open, ad);
          if (p) addProp(c, p, i, j);
          continue;
        }
        const pr = arena.th.props, hh = H(tx, ty, seed + 777);
        let at = null;
        if (open && hh < (pr.tree || 0)) at = 'tree';
        else if (open && hh < (pr.tree || 0) + (pr.rock || 0)) at = 'rock';
        else if (hh > 1 - (pr.grass || 0)) at = 'grass';
        if (at) addProp(c, makeProp(at, tx, ty), i, j);
        continue;
      }

      const h = H(tx, ty, seed + 404);
      const grove = fbm(tx / 10, ty / 10, seed + 505) > 0.6;
      let type = null, kind = 0;
      // Interactivos (raros), lejos del claro del principio.
      const hs = H(tx, ty, seed + 909);
      if (open && Math.hypot(tx, ty) > 12 && hs < 0.0032) {
        type = hs < 0.0004 ? 'altar' : hs < 0.0008 ? 'spring' : hs < 0.0011 ? 'bigchest' : 'trap';
        kind = Math.floor(H(tx, ty, seed + 910) * (type === 'altar' ? 4 : 3));
      }
      // FORK : densités × celles du biome (props: { tree, rock, grass }, 1 = comme l'origine).
      const m = propsOf(tx, ty), mt = m.tree != null ? m.tree : 1, mr = m.rock != null ? m.rock : 1, mg = m.grass != null ? m.grass : 1;
      let cv = null;
      if (type) { /* ya elegido */ }
      else if (open && h < (grove ? 0.07 : 0.006) * mt) type = 'tree';
      else if (open && h > 1 - 0.008 * mr) type = 'rock';
      else if (open && h > 0.985 && h <= 0.992 && H(tx, ty, seed + 606) < 0.07) type = 'chest';
      else if (open && decorOn() && Math.hypot(tx, ty) > 9 && (cv = coverAt(tx, ty))) { type = cv[0]; kind = cv[1]; }   // FORK
      else if (fbm(tx / 5, ty / 5, seed + 707) > 0.66 - 0.05 * (mg - 1) && H(tx, ty, seed + 808) < Math.min(1, 0.75 * mg)) type = 'grass';
      if (!type) continue;

      addProp(c, makeProp(type, tx, ty, kind), i, j);
    }
  }

  /*
   * FORK : décor d'une grande arène de faille. Au plus un couvert par carré de 3×3 cases
   * (jamais collé au mur ni dans les zones libres), des herbes, et 1 ou 2 pièges posés
   * d'avance (arena.trapAt). Tout dépend de la position : chaque joueur voit le même.
   */
  function arenaDecor(tx, ty, open, ad) {
    const D = arena.decor;
    const tk = arena.trapAt && arena.trapAt.get(tx + ',' + ty);
    if (tk != null) return makeProp('trap', tx, ty, tk);
    if (open && D.cover && ad < arena.r - 2.5) {
      const gx = Math.floor(tx / 3), gy = Math.floor(ty / 3);
      const ix = gx * 3 + Math.floor(H(gx, gy, seed + 61) * 3), iy = gy * 3 + Math.floor(H(gx, gy, seed + 62) * 3);
      if (tx === ix && ty === iy && H(gx, gy, seed + 63) < (D.coverD || 0)) {
        return makeProp(D.cover, tx, ty, D.cover === 'pillar' && H(tx, ty, seed + 64) < 0.3 ? 1 : 0);
      }
    }
    if (H(tx, ty, seed + 777) > 1 - (D.grass || 0)) return makeProp('grass', tx, ty);
    return null;
  }

  /*
   * FORK : l'aménagement du salon global (data/plaza.js : decor.layout). Une place de terre au
   * centre avec sa fontaine (3 × 3 cases), quatre allées vers les bords, des bancs, lampadaires,
   * massifs de fleurs et statues en cercles (entre les allées), des rangées d'arbres en cercle ;
   * ailleurs, des arbres, buissons et rochers semés, de l'herbe et des fleurs au sol.
   * FORK (02/12/2026) : des quartiers (`zones`) autour du parc, chacun avec sa place de terre,
   * ses cercles de décors, ses décors posés, son verger (grille), son labyrinthe de haies, et
   * son propre semis et ses décors au sol ; des panneaux secrets cachés dans des fourrés.
   * Tout dépend de la position : chacun voit le même salon.
   */
  // Décors qu'on peut poser sur la terre battue (places, allées, couloirs du labyrinthe).
  const ON_PAVED = new Set(['bench', 'lamppost', 'stall', 'barrel', 'crate', 'campfire', 'tent', 'well', 'ballstatue', 'log', 'haystack',
                            'sign', 'bbq', 'picnic', 'temple', 'obelisk', 'arch', 'speedtower',
                            'mailbox', 'bin', 'planter', 'vsign', 'cafetable', 'fence']);   // (FORK : village, data/village.js)
  // Grands décors : rien n'est semé à moins de ce rayon (cases), pour qu'ils ne se mélangent pas aux arbres.
  const BIG = { cavemouth: 3, temple: 3, stall: 1, tent: 1, well: 1, house: 4, pkcenter: 5, pkmart: 4, ctshop: 4, bazaar: 4, cafe: 4 };
  function plazaLayout(a) {
    const L = a.decor.layout, at = new Map(), half = (L.paths || 0) / 2, zones = L.zones || [];
    const mazes = [];                          // labyrinthes de haies : { x0, y0, W, H, tiles } (cases locales)
    const inMaze = (lx, ly) => mazes.some(m => lx >= m.x0 && ly >= m.y0 && lx < m.x0 + m.W && ly < m.y0 + m.H && m.tiles[(ly - m.y0) * m.W + lx - m.x0] === FLOOR);
    // FORK : rues en plus (data/village.js : roads) : rectangles [x0, y0, x1, y1], bornes comprises.
    const roads = L.roads || [];
    const paved = (lx, ly) => Math.hypot(lx, ly) <= (L.plaza || 0) || (half > 0 && (Math.abs(lx) <= half || Math.abs(ly) <= half)) ||
      roads.some(([x0, y0, x1, y1]) => lx >= x0 && lx <= x1 && ly >= y0 && ly <= y1) ||
      zones.some(z => z.square && Math.hypot(lx - z.at[0], ly - z.at[1]) <= z.square) || (mazes.length > 0 && inMaze(lx, ly));
    const put = (lx, ly, type, kind = 0) => {
      if (!PROP[type] || (paved(lx, ly) && !ON_PAVED.has(type))) return;
      at.set((a.tx + lx) + ',' + (a.ty + ly), [type, kind]);
      // FORK : bâtiment (PROP : foot = [largeur, profondeur]) : ses autres cases au sol bloquées par un
      // décor invisible, qui garde la couleur du toit pour la carte (ui/minimap.js).
      const f = PROP[type].foot, roof = PROP[type].roof != null ? PROP[type].roof : kind;
      if (f) for (let j = 0; j < f[1]; j++) for (let i = -(f[0] >> 1); i <= f[0] >> 1; i++) if (i || j) at.set((a.tx + lx + i) + ',' + (a.ty + ly - j), ['block', roof]);
    };
    const ring = (o, type, off, kind = () => 0, cx = 0, cy = 0) => {
      if (!o) return;
      for (let i = 0; i < o.n; i++) { const an = off + i / o.n * 6.2832; put(cx + Math.round(Math.cos(an) * o.r), cy + Math.round(Math.sin(an) * o.r), type, kind(i)); }
    };
    const signs = [];                          // tous les panneaux secrets : { tx, ty, code } (systems/plaza.js)
    const sign = (lx, ly, code) => { put(lx, ly, 'sign', signs.length); signs.push({ tx: a.tx + lx, ty: a.ty + ly, code }); };
    ring(L.benches, 'bench', Math.PI / 4);
    ring(L.lamps, 'lamppost', Math.PI / 8);
    ring(L.beds, 'flowerbed', Math.PI / 8, i => i % 4);
    ring(L.statues, 'statue', Math.PI / 4);
    for (const T of [].concat(L.treeRing || [])) {
      const R = T.r, n = Math.round(6.2832 * R / T.every);
      for (let i = 0; i < n; i++) {
        const an = i / n * 6.2832, lx = Math.round(Math.cos(an) * R), ly = Math.round(Math.sin(an) * R);
        if (!paved(lx, ly)) at.set((a.tx + lx) + ',' + (a.ty + ly), ['tree', 0]);
      }
    }
    // Quartiers : [type, rayon, nombre, décalage (rad), variantes] en cercle ; [type, x, y, variante] posés.
    for (const z of zones) {
      const [zx, zy] = z.at;
      if (z.maze) hedgeMaze(z, put, mazes, sign);
      if (z.grid) {
        const g = z.grid;
        for (let y = -g.r; y <= g.r; y += g.step) for (let x = -g.r; x <= g.r; x += g.step) {
          if (Math.hypot(x, y) <= g.r && !paved(zx + x, zy + y)) put(zx + x, zy + y, g.type, Math.floor(H(zx + x, zy + y, seed + 1950) * (g.kinds || 1)));
        }
      }
      for (const [type, r, n, off = 0, kinds = 1] of z.rings || []) ring({ r, n }, type, off, i => i % kinds, zx, zy);
      for (const [type, x, y, kind = 0] of z.items || []) put(zx + x, zy + y, type, kind);
    }
    for (const [lx, ly] of L.boosts || []) put(lx, ly, 'speedtower');      // bornes de vitesse (systems/plaza.js)
    // Entrées des grottes (deux par grotte : `a` et `b`, world.js : caves).
    for (const c of L.caves || []) { put(c.a[0], c.a[1], 'cavemouth', 0); put(c.b[0], c.b[1], 'cavemouth', 1); }
    // Panneaux secrets (systems/plaza.js) : [x, y, code, cachette] ; cachette facultative :
    //   'bush'  un fourré (buissons qu'on traverse) de 2 cases autour
    //   autre   un cercle de ce décor (bloquant) tout autour, sauf une entrée juste en dessous
    // (Les meilleures cachettes : juste derrière un grand décor, qui le recouvre à l'écran.)
    for (const [lx, ly, code, hide] of L.signs || []) {
      if (hide === 'bush') {
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
          if ((x || y) && Math.hypot(x, y) < 2.5 && !at.has((a.tx + lx + x) + ',' + (a.ty + ly + y))) put(lx + x, ly + y, 'bush', (x + y) & 1);
        }
      } else if (hide) {
        for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if ((x || y) && !(x === 0 && y === 1)) put(lx + x, ly + y, hide, (x + 2 * y) & 1);
        at.delete((a.tx + lx) + ',' + (a.ty + ly + 1));
      }
      sign(lx, ly, code);
    }
    // Autour des grands décors, rien de semé.
    const clear = new Set();
    for (const [k, [type]] of at) {
      const r = BIG[type];
      if (!r) continue;
      const [x, y] = k.split(',').map(Number);
      for (let j = -r; j <= 1; j++) for (let i = -r; i <= r; i++) clear.add((x + i) + ',' + (y + j));
    }
    const fount = new Set();
    if (L.fountain) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) fount.add((a.tx + i) + ',' + (a.ty + j));
    // Étangs : des cercles d'eau (bord un peu irrégulier), jamais sur la place ni les allées.
    const ponds = L.ponds || [];
    const pond = (lx, ly) => !paved(lx, ly) && !clear.has((a.tx + lx) + ',' + (a.ty + ly)) &&
      ponds.some(([px, py, r]) => Math.hypot(lx - px, ly - py) < r + (H(lx, ly, seed + 1700) - 0.5) * 0.9);
    const zoneAt = (lx, ly) => zones.find(z => Math.hypot(lx - z.at[0], ly - z.at[1]) < z.r) || null;
    return { at, paved, pond, fount, zoneAt, clear, signs, center: a.tx + ',' + a.ty, fountain: null };
  }

  /*
   * FORK : les cases d'un labyrinthe fait par buildMaze (cases de 3 tuiles : couloir de 2, mur de 1) :
   * ses impasses (une seule ouverture, et de quel côté) et la distance à pied depuis des cases de départ.
   */
  function mazeCells(m) {
    const CW = m.cw, CH = m.ch, open = (x, y) => m.tiles[y * m.W + x] === FLOOR;
    const doors = (i, j) => ({ l: i > 0 && open(i * 3, j * 3 + 1), r: open(i * 3 + 3, j * 3 + 1) && i < CW - 1,
                              u: j > 0 && open(i * 3 + 1, j * 3), d: open(i * 3 + 1, j * 3 + 3) && j < CH - 1 });
    const dead = [];
    for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
      const d = doors(i, j), n = d.l + d.r + d.u + d.d;
      if (n === 1) dead.push({ i, j, dir: d.l ? 'l' : d.r ? 'r' : d.u ? 'u' : 'd' });
    }
    const dist = from => {
      const D = new Int16Array(CW * CH).fill(-1), q = [];
      for (const [i, j] of from) { D[j * CW + i] = 0; q.push([i, j]); }
      while (q.length) {
        const [i, j] = q.shift(), d = doors(i, j);
        for (const [k, a, b] of [['l', -1, 0], ['r', 1, 0], ['u', 0, -1], ['d', 0, 1]]) {
          if (!d[k] || D[(j + b) * CW + i + a] >= 0) continue;
          D[(j + b) * CW + i + a] = D[j * CW + i] + 1; q.push([i + a, j + b]);
        }
      }
      return (i, j) => D[j * CW + i];
    };
    return { dead, dist };
  }
  /** FORK : la tuile d'une impasse au fond, à l'opposé de son ouverture (là où on pose un panneau). */
  function deadEndTile(m, e) {
    const x = m.x0 + e.i * 3 + (e.dir === 'l' ? 2 : 1), y = m.y0 + e.j * 3 + (e.dir === 'u' ? 2 : 1);
    return [x, y];
  }
  /** FORK : l'impasse la plus loin des entrées `from` (cases), en sautant `skip` (cases déjà prises). */
  function farDeadEnd(m, from, skip = []) {
    const info = mazeCells(m), d = info.dist(from);
    let best = null, bv = -1;
    for (const e of info.dead) {
      if (skip.some(([i, j]) => i === e.i && j === e.j) || from.some(([i, j]) => i === e.i && j === e.j)) continue;
      const v = d(e.i, e.j) + H(e.i, e.j, seed + 1960);
      if (v > bv) { bv = v; best = e; }
    }
    return best;
  }

  /*
   * FORK : labyrinthe de haies d'un quartier (zone.maze : cells, loops, sign). Le même plan que les
   * tunnels (buildMaze : couloirs de 2 cases, sol de gravier), des haies taillées pour murs, une
   * entrée en bas à gauche et une en haut à droite. Le panneau secret au fond de l'impasse la plus
   * loin des deux entrées ; une statue Poké Ball dans une autre impasse (pour faire croire).
   */
  function hedgeMaze(z, put, mazes, sign) {
    const M = z.maze, n = M.cells;
    const m = buildMaze({ cw: n, ch: n, loops: M.loops || 0, seed: (M.seed || 7) + seed }, z.at[0], z.at[1]);
    const W = m.W;
    for (const x of [1, 2]) m.tiles[(m.H - 1) * W + x] = FLOOR;                          // entrée (bas, à gauche)
    for (const x of [1, 2]) m.tiles[(n - 1) * 3 + x] = FLOOR;                            // sortie (haut, à droite)
    mazes.push(m);
    for (let j = 0; j < m.H; j++) for (let i = 0; i < W; i++) {
      if (m.tiles[j * W + i] !== FLOOR) put(m.x0 + i, m.y0 + j, 'hedge', H(i, j, seed + 1970) < 0.12 ? 1 + (H(i, j, seed + 1971) < 0.5 ? 1 : 0) : 0);
    }
    const from = [[0, n - 1], [n - 1, 0]];
    const e1 = farDeadEnd(m, from), e2 = e1 && farDeadEnd(m, from, [[e1.i, e1.j]]);
    if (e2) put(...deadEndTile(m, e2), 'ballstatue', 3);
    if (e1 && M.sign) sign(...deadEndTile(m, e1), M.sign);
  }

  /*
   * FORK : grottes du salon (data/plaza.js : decor.layout.caves). Chacune est un labyrinthe de
   * roche (buildMaze), posé loin à l'est du salon, avec une échelle à chaque bout : on entre par
   * l'entrée `a` (on arrive au départ) ou `b` (on arrive au bout), et chaque échelle ramène devant
   * son entrée. Entrées et sorties illimitées (systems/plaza.js). Un panneau secret au fond de
   * l'impasse la plus loin des deux échelles, et quelques stalagmites.
   */
  function buildCaves(a) {
    const bi = G.Tiles.arenaBiome('cave');
    return (a.decor.layout.caves || []).map((c, n) => {
      const m = buildMaze({ cw: c.cells[0], ch: c.cells[1], loops: c.loops || 0, seed: (c.seed || n + 1) * 7919 + seed },
                          a.tx + 260 + n * 110, a.ty);
      const props = new Map(), put = (x, y, type, kind = 0) => props.set(x + ',' + y, [type, kind]);
      const start = m.start, end = m.end;
      const ladder = ([i, j]) => [m.x0 + i * 3 + 1, m.y0 + j * 3 + 1];
      const arrive = ([i, j]) => [(m.x0 + i * 3 + 2) * TS + TS / 2, (m.y0 + j * 3 + 2) * TS + TS / 2];
      put(...ladder(start), 'ladder'); put(...ladder(end), 'ladder');
      const out = { x0: m.x0, y0: m.y0, W: m.W, H: m.H, tiles: m.tiles, props, bi, signs: [],
                    a: c.a, b: c.b, ladderA: ladder(start), ladderB: ladder(end), arriveA: arrive(start), arriveB: arrive(end) };
      const from = [start, end], e = farDeadEnd(m, from);
      if (e && c.sign) { const [x, y] = deadEndTile(m, e); put(x, y, 'sign'); out.signs.push({ tx: x, ty: y, code: c.sign }); }
      // Stalagmites dans quelques cases (jamais au départ, au bout ni dans l'impasse du panneau).
      for (let j = 0; j < c.cells[1]; j++) for (let i = 0; i < c.cells[0]; i++) {
        if ((i === start[0] && j === start[1]) || (i === end[0] && j === end[1]) || (e && i === e.i && j === e.j)) continue;
        if (H(i, j, seed + 1980 + n) < 0.22) put(m.x0 + i * 3 + 2, m.y0 + j * 3 + 1, 'stalagmite', H(i, j, seed + 1981) < 0.5 ? 0 : 1);
      }
      return out;
    });
  }
  /*
   * FORK : pièces (intérieurs du village de la Place, systems/village.js : setRooms) :
   *   { list: [{ x0, y0, W, H, tiles, props }], box: [tx0, ty0, tx1, ty1] }
   * tiles = FLOOR / WALL (W × H cases depuis x0, y0) ; props : 'tx,ty' -> [sorte, variante, décalage px].
   * Toute la zone `box` est du mur (dans le noir) : rien d'autre n'y pousse.
   */
  function roomTile(tx, ty) {
    const R = arena && arena.rooms;
    if (!R || tx < R.box[0] || ty < R.box[1] || tx > R.box[2] || ty > R.box[3]) return -1;
    const m = roomAt(tx, ty);
    return m ? m.tiles[(ty - m.y0) * m.W + tx - m.x0] : WALL;
  }
  function roomAt(tx, ty) {
    const R = arena && arena.rooms;
    if (R) for (const m of R.list) if (tx >= m.x0 && ty >= m.y0 && tx < m.x0 + m.W && ty < m.y0 + m.H) return m;
    return null;
  }

  /** FORK : la grotte qui contient cette tuile (avec sa marge de roche), ou null. */
  function caveAt(tx, ty) {
    const cs = arena && arena.caves;
    if (!cs) return null;
    for (const m of cs) if (tx >= m.x0 - 24 && ty >= m.y0 - 24 && tx < m.x0 + m.W + 24 && ty < m.y0 + m.H + 24) return m;
    return null;
  }

  /** FORK : le décor d'une case du salon (hors fontaine), ou null. */
  function plazaDecor(tx, ty, open) {
    const Lo = arena.layout, k = tx + ',' + ty, f = Lo.at.get(k);
    if (f) return makeProp(f[0], tx, ty, f[1]);
    const lx = tx - arena.tx, ly = ty - arena.ty;
    if (Lo.paved(lx, ly) || Lo.clear.has(k)) return null;
    // Pas collé à un décor posé (banc, lampadaire...).
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (Lo.at.has((tx + i) + ',' + (ty + j))) return null;
    const z = Lo.zoneAt(lx, ly), S = (z && z.scatter) || arena.decor.layout.scatter || {};
    let r = H(tx, ty, seed + 1600);
    if (open) for (const type in S) { if (PROP[type] && (r -= S[type]) < 0) return makeProp(type, tx, ty, H(tx, ty, seed + 1601) < 0.5 ? 0 : 1); }
    if (H(tx, ty, seed + 777) > 1 - (arena.decor.grass || 0)) return makeProp('grass', tx, ty);
    return null;
  }

  /** FORK : cases des pièges d'une grande arène (même tirage chez tout le monde). */
  function arenaTraps(a) {
    const out = new Map(), D = a.decor;
    for (let i = 0, tries = 0; out.size < (D.traps || 0) && tries < 40; tries++, i++) {
      const ang = H(i, a.tx, 91) * 6.2832, d = a.r * (0.4 + 0.3 * H(i, a.ty, 92));
      const tx = Math.round(a.tx + Math.cos(ang) * d), ty = Math.round(a.ty + Math.sin(ang) * d);
      if (arenaSafe(tx, ty) || terrainRaw(tx, ty) !== FLOOR) continue;
      out.set(tx + ',' + ty, D.trap != null ? D.trap : Math.floor(H(i, a.tx + a.ty, 93) * 3));
    }
    return out;
  }

  /** FORK : décor haut tiré pour cette case (data/biomes.js : cover) -> [sorte, variante] ou null. */
  function coverAt(tx, ty) {
    const C = coverOf(tx, ty);
    if (!C) return null;
    let r = H(tx, ty, seed + 1500);
    for (const k in C) {
      if (!PROP[k] || (r -= C[k]) >= 0) continue;
      const v = H(tx, ty, seed + 1501);
      return [k, k === 'pillar' ? (v < 0.65 ? 1 : 0) : v < 0.5 ? 0 : 1];
    }
    return null;
  }

  /*
   * FORK : petit décor cuit dans l'image du morceau de carte (data/biomes.js : decor ;
   * G.DECOR_KINDS dit lesquels vont sur l'eau et lesquels poussent en touffes). Jamais sur
   * un mur, sous un objet du décor, ni sur la lave ou le poison.
   */
  function decorAt(tx, ty, bi) {
    // FORK : dans le salon global, ses fleurs et cailloux (data/plaza.js : decor.layout.ground), pas sur la terre.
    const inPlaza = arena && arena.layout && arenaDist(tx, ty) < arena.r;
    if (inPlaza && arena.layout.paved(tx - arena.tx, ty - arena.ty)) return null;
    // (chaque quartier peut avoir les siens : zones[].ground)
    const z = inPlaza && arena.layout.zoneAt(tx - arena.tx, ty - arena.ty);
    const B = G.Tiles.BIOMES[bi], D = inPlaza ? (z && z.ground) || arena.decor.layout.ground : B && B.def && B.def.decor;
    if (!D) return null;
    const t = terrainAt(tx, ty);
    if (t === WALL || (t === FLOOR && Math.hypot(tx, ty) < 4)) return null;
    let r = H(tx, ty, seed + 1201);
    for (const k in D) {
      const spec = G.DECOR_KINDS[k] || {};
      if ((spec.on === 'liquid') !== (t === LIQUID)) continue;
      const d = D[k] * (spec.patch ? 4.4 * Math.max(0, fbm(tx / 6, ty / 6, seed + 1300) - 0.35) : 1);
      if ((r -= d) >= 0) continue;
      if (t === LIQUID) { const lk = liquidKind(tx, ty); return lk === 'water' || lk === 'swamp' ? k : null; }
      const c = chunkData(Math.floor(tx / N), Math.floor(ty / N));
      if (!c.pt) c.pt = new Set(c.props.map(p => p.tx + ',' + p.ty));
      return c.pt.has(tx + ',' + ty) ? null : k;
    }
    return null;
  }

  const PROP = {
    tree:  { solid: true,  hp: Infinity, r: 13 },
    rock:  { solid: true,  hp: 34,       r: 12 },
    chest: { solid: true,  hp: 22,       r: 12 },
    grass: { solid: false, hp: 1,        r: 14 },
    altar:    { solid: true,  hp: Infinity, r: 9 },
    spring:   { solid: false, hp: Infinity, r: 22, flat: true },
    bigchest: { solid: true,  hp: Infinity, r: 14 },
    trap:     { solid: false, hp: Infinity, r: 9, flat: true },
    // FORK : couverts des arènes de faille (data/biomes.js : G.ARENA_CFG)
    pillar:   { solid: true,  hp: Infinity, r: 12 },
    crystal:  { solid: true,  hp: Infinity, r: 13 },
    // FORK : décors hauts des biomes (data/biomes.js : cover). Le buisson ne bloque pas ; la caisse se casse.
    bush:       { solid: false, hp: 14, r: 12 },      // (FORK, 30/11/2026 : se coupe, et peut donner une baie)
    stump:      { solid: true,  hp: Infinity, r: 11 },
    stalagmite: { solid: true,  hp: Infinity, r: 10 },
    obsidian:   { solid: true,  hp: Infinity, r: 10 },
    icespike:   { solid: true,  hp: Infinity, r: 10 },
    wreck:      { solid: true,  hp: Infinity, r: 18 },
    lamppost:   { solid: true,  hp: Infinity, r: 6 },
    crate:      { solid: true,  hp: 30,       r: 12 },
    statue:     { solid: true,  hp: Infinity, r: 11 },
    // FORK : salon global (data/plaza.js : decor.layout). La fontaine occupe 3 × 3 cases.
    fountain:   { solid: true,  hp: Infinity, r: 44 },
    bench:      { solid: true,  hp: Infinity, r: 14 },
    flowerbed:  { solid: false, hp: Infinity, r: 16, flat: true },
    sign:       { solid: true,  hp: Infinity, r: 8 },
    // FORK (02/12/2026) : quartiers du grand salon (data/plaza.js : zones) ; dessins : world/tiles.js (PAINT).
    barrel:     { solid: true,  hp: Infinity, r: 9 },
    stall:      { solid: true,  hp: Infinity, r: 20 },
    tent:       { solid: true,  hp: Infinity, r: 18 },
    campfire:   { solid: true,  hp: Infinity, r: 10 },
    log:        { solid: true,  hp: Infinity, r: 13 },
    hedge:      { solid: true,  hp: Infinity, r: 15 },
    berrytree:  { solid: true,  hp: Infinity, r: 12 },
    haystack:   { solid: true,  hp: Infinity, r: 13 },
    well:       { solid: true,  hp: Infinity, r: 15 },
    ballstatue: { solid: true,  hp: Infinity, r: 12 },
    speedtower: { solid: true,  hp: Infinity, r: 10 },     // borne de vitesse (data/plaza.js : boosts)
    // FORK : grottes du salon (entrée dans le salon, échelle de sortie dans la grotte), temples et autres décors
    cavemouth:  { solid: true,  hp: Infinity, r: 30 },
    ladder:     { solid: false, hp: Infinity, r: 10 },
    temple:     { solid: true,  hp: Infinity, r: 34 },
    obelisk:    { solid: true,  hp: Infinity, r: 9 },
    arch:       { solid: false, hp: Infinity, r: 18 },     // (on passe dessous)
    bigmushroom: { solid: true, hp: Infinity, r: 12 },
    boulder:    { solid: true,  hp: Infinity, r: 16 },
    bbq:        { solid: true,  hp: Infinity, r: 11 },
    picnic:     { solid: true,  hp: Infinity, r: 18 },
    // FORK : village de la Place (data/village.js ; dessins : world/village-art.js). Un bâtiment est posé
    // par sa porte ; foot = [largeur, profondeur] de cases bloquées par des 'block' invisibles (plazaLayout),
    // roof = couleur sur la carte, tall = hauteur du dessin (px : il reste affiché quand sa base sort de l'écran).
    block:      { solid: true,  hp: Infinity, r: 18, hidden: true },
    house:      { solid: true,  hp: Infinity, r: 18, foot: [5, 3], tall: 160, noShadow: true },
    pkcenter:   { solid: true,  hp: Infinity, r: 18, foot: [7, 3], tall: 190, noShadow: true, roof: 0 },
    pkmart:     { solid: true,  hp: Infinity, r: 18, foot: [5, 3], tall: 170, noShadow: true, roof: 1 },
    ctshop:     { solid: true,  hp: Infinity, r: 18, foot: [5, 3], tall: 170, noShadow: true, roof: 4 },
    bazaar:     { solid: true,  hp: Infinity, r: 18, foot: [5, 3], tall: 170, noShadow: true, roof: 6 },
    cafe:       { solid: true,  hp: Infinity, r: 18, foot: [5, 3], tall: 170, noShadow: true, roof: 7 },
    fence:      { solid: true,  hp: Infinity, r: 14, noShadow: true },
    mailbox:    { solid: true,  hp: Infinity, r: 7 },
    planter:    { solid: true,  hp: Infinity, r: 13 },
    bin:        { solid: true,  hp: Infinity, r: 8 },
    vsign:      { solid: true,  hp: Infinity, r: 15 },
    cafetable:  { solid: true,  hp: Infinity, r: 17 },
    // Meubles des intérieurs : leurs cases sont déjà des murs (systems/village.js), eux ne bloquent pas.
    counter:    { solid: false, hp: Infinity, r: 10, noShadow: true },
    healer:     { solid: false, hp: Infinity, r: 10, noShadow: true },
    pc:         { solid: false, hp: Infinity, r: 10, noShadow: true },
    shelf:      { solid: false, hp: Infinity, r: 10, noShadow: true },
    bookcase:   { solid: false, hp: Infinity, r: 10, noShadow: true },
    vitrine:    { solid: false, hp: Infinity, r: 10, noShadow: true },
    fridge:     { solid: false, hp: Infinity, r: 10, noShadow: true },
    plant:      { solid: false, hp: Infinity, r: 9 },
    bed:        { solid: false, hp: Infinity, r: 10, noShadow: true },
    table:      { solid: false, hp: Infinity, r: 14 },
    stool:      { solid: false, hp: Infinity, r: 7 },
    tv:         { solid: false, hp: Infinity, r: 10, noShadow: true },
    sofa:       { solid: false, hp: Infinity, r: 15 },
    vase:       { solid: false, hp: Infinity, r: 7 },
    treasure:   { solid: false, hp: Infinity, r: 12 }
  };
  const SPECIAL = new Set(['altar', 'spring', 'bigchest', 'trap']);

  function makeProp(type, tx, ty, kind = 0) {
    const d = PROP[type];
    return {
      id: nextPropId++, type, tx, ty, kind,
      x: tx * TS + TS / 2, y: ty * TS + TS - 4,
      r: d.r, hp: d.hp, maxHp: d.hp, solid: d.solid, flat: !!d.flat,
      destructible: d.hp !== Infinity, flash: 0,
      wiggle: H(tx, ty, 9) * 6.28,
      used: false, charge: 1, open: 0,         // altar / manantial / cofre con candado
      bi: paintBiome(tx, ty)                   // FORK : biome de la tuile (style du sprite)
    };
  }

  // ---------------- consultas ----------------

  const tileOf = v => Math.floor(v / TS);

  function kindAt(x, y) { return KIND[terrainAt(tileOf(x), tileOf(y))]; }
  function isWall(x, y) { return terrainAt(tileOf(x), tileOf(y)) === WALL; }
  function isLiquid(x, y) { return terrainAt(tileOf(x), tileOf(y)) === LIQUID; }
  /** Liquide du biome courant ou (FORK) de la tuile (tx, ty). */
  function liquidKind(tx, ty) { return G.Tiles.BIOMES[tx == null ? current() : tileBiome(tx, ty)].liquid; }

  /**
   * Efecto del charco actual sobre un Pokémon de estos tipos:
   *   { slow, dmg, every, color, slide }  (dmg en % de vida máxima)
   * Los de su tipo no sufren el suyo (Fuego en lava, Veneno en veneno...).
   */
  const LIQ = {
    water: { slow: 0.6, immune: ['water'] },     // los de tipo agua nadan sin frenarse
    swamp: { slow: 0.45, immune: ['water'] },
    lava:   { dmg: 0.06, flat: 5, every: 0.5, color: '#ff8a3d', immune: ['fire'] },
    poison: { dmg: 0.035, flat: 3, every: 0.5, color: '#c86bdc', immune: ['poison', 'steel'] },
    spark:  { dmg: 0.045, flat: 4, every: 0.7, color: '#ffe14d', immune: ['electric', 'ground'] },
    ice:    { slide: true, immune: ['ice'] }
  };
  /** @param x, y  (FORK) position : le liquide de ce biome-là */
  function liquidEffect(types, x, y) {
    const e = LIQ[x == null ? liquidKind() : liquidKind(tileOf(x), tileOf(y))] || LIQ.water;
    if (e.immune && types && types.some(t => e.immune.includes(t))) return {};
    return e;
  }

  function propAtTile(tx, ty) {
    const cx = Math.floor(tx / N), cy = Math.floor(ty / N);
    if (cx !== tCx || cy !== tCy || !tC) { tC = data.get(cx + ',' + cy) || chunkData(cx, cy); tCx = cx; tCy = cy; }
    return tC.solidGrid[(ty - cy * N) * N + (tx - cx * N)] || null;
  }

  /** ¿Se puede pasar por esta casilla andando? (pathing.js) */
  function walkable(tx, ty) {
    const t = terrainAt(tx, ty);
    if (t === WALL) return false;
    if (t === LIQUID && (LIQ[liquidKind(tx, ty)] || {}).dmg) return false;   // lava, veneno, descarga
    const p = propAtTile(tx, ty);
    return !(p && p.solid);
  }

  /** ¿Hay sitio para que algo de radio r esté aquí? */
  function isFree(x, y, r = 12, allowLiquid = false) {
    const t0x = tileOf(x - r), t1x = tileOf(x + r), t0y = tileOf(y - r), t1y = tileOf(y + r);
    for (let ty = t0y; ty <= t1y; ty++) for (let tx = t0x; tx <= t1x; tx++) {
      const t = terrainAt(tx, ty);
      if (t === WALL || (!allowLiquid && t === LIQUID)) return false;
      const p = propAtTile(tx, ty);
      if (p && G.U.dist2(x, y, p.x, p.y) < (r + p.r) ** 2) return false;
    }
    return true;
  }

  /** Recorre objetos destructibles (incluida la hierba) que tocan un círculo sin crear arrays. */
  function propsForCircle(x, y, r, fn) {
    if (r <= 160) {
      const pad = r + 18;
      const t0x = Math.floor((x - pad) / TS), t1x = Math.floor((x + pad) / TS);
      const t0y = Math.floor((y - pad) / TS), t1y = Math.floor((y + pad) / TS);
      const c0x = Math.floor(t0x / N), c1x = Math.floor(t1x / N);
      const c0y = Math.floor(t0y / N), c1y = Math.floor(t1y / N);
      for (let cy = c0y; cy <= c1y; cy++) {
        const iy0 = Math.max(0, t0y - cy * N), iy1 = Math.min(N - 1, t1y - cy * N);
        for (let cx = c0x; cx <= c1x; cx++) {
          const dg = chunkData(cx, cy).destrGrid;
          const ix0 = Math.max(0, t0x - cx * N), ix1 = Math.min(N - 1, t1x - cx * N);
          for (let j = iy0; j <= iy1; j++) {
            const row = j * N;
            for (let i = ix0; i <= ix1; i++) {
              const p = dg[row + i];
              if (p && p.hp > 0) {
                const rr = r + p.r;
                if (G.U.dist2(x, y, p.x, p.y) <= rr * rr) fn(p);
              }
            }
          }
        }
      }
      return;
    }
    const c0x = Math.floor((x - r) / CW), c1x = Math.floor((x + r) / CW);
    const c0y = Math.floor((y - r) / CW), c1y = Math.floor((y + r) / CW);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      for (const p of chunkData(cx, cy).props) {
        if (!p.destructible || p.hp <= 0) continue;
        const rr = r + p.r;
        if (G.U.dist2(x, y, p.x, p.y) <= rr * rr) fn(p);
      }
    }
  }

  /** Objetos destructibles (incluida la hierba) que tocan un círculo. */
  function propsInCircle(x, y, r) {
    const out = [];
    propsForCircle(x, y, r, p => out.push(p));
    return out;
  }

  /** Objetos interactivos (altares, manantiales, cofres con candado, trampas) cerca. */
  function specialsNear(x, y, r) {
    const out = [];
    const c0x = Math.floor((x - r) / CW), c1x = Math.floor((x + r) / CW);
    const c0y = Math.floor((y - r) / CW), c1y = Math.floor((y + r) / CW);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      for (const p of chunkData(cx, cy).props) {
        if (SPECIAL.has(p.type) && G.U.dist2(x, y, p.x, p.y) <= (r + p.r) ** 2) out.push(p);
      }
    }
    return out;
  }

  /** FORK (minimap) : chaque décor des cases [tx0..tx1] × [ty0..ty1] (déjà préparées ou non). */
  function propsInTiles(tx0, ty0, tx1, ty1, fn) {
    for (let cy = Math.floor(ty0 / N); cy <= Math.floor(ty1 / N); cy++) for (let cx = Math.floor(tx0 / N); cx <= Math.floor(tx1 / N); cx++) {
      for (const p of chunkData(cx, cy).props) if (p.tx >= tx0 && p.tx <= tx1 && p.ty >= ty0 && p.ty <= ty1) fn(p);
    }
  }

  /** Roca o cofre más cercano (para apuntar cuando no hay enemigos). */
  function nearestBreakable(x, y, r) {
    let best = null, bd = r * r;
    propsForCircle(x, y, r, p => {
      if (!p.solid) return;
      const d = G.U.dist2(x, y, p.x, p.y);
      if (d < bd) { bd = d; best = p; }
    });
    return best;
  }

  /**
   * Empuja un círculo fuera de paredes y objetos sólidos (deslizando).
   * Devuelve true si ha chocado con algo.
   */
  function collide(e) {
    const r = e.r;
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      const t0x = tileOf(e.x - r), t1x = tileOf(e.x + r), t0y = tileOf(e.y - r), t1y = tileOf(e.y + r);
      for (let ty = t0y; ty <= t1y; ty++) for (let tx = t0x; tx <= t1x; tx++) {
        if (terrainAt(tx, ty) === WALL) {
          // Punto más cercano de la caja del tile al centro del círculo.
          const bx0 = tx * TS, by0 = ty * TS, bx1 = bx0 + TS, by1 = by0 + TS;
          const qx = G.U.clamp(e.x, bx0, bx1), qy = G.U.clamp(e.y, by0, by1);
          let dx = e.x - qx, dy = e.y - qy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= r * r) continue;
          hit = true;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            e.x += dx / d * (r - d); e.y += dy / d * (r - d);
          } else {
            // Centro dentro de la caja: sal por el lado más cercano.
            const l = e.x - bx0, rr = bx1 - e.x, u = e.y - by0, b = by1 - e.y;
            const m = Math.min(l, rr, u, b);
            if (m === l) e.x = bx0 - r; else if (m === rr) e.x = bx1 + r;
            else if (m === u) e.y = by0 - r; else e.y = by1 + r;
          }
        }
        const p = propAtTile(tx, ty);
        if (p && p.solid) {
          const dx = e.x - p.x, dy = e.y - p.y;
          const min = r + p.r, d2 = dx * dx + dy * dy;
          if (d2 < min * min) {
            hit = true;
            const d = Math.sqrt(d2) || 0.01;
            e.x = p.x + dx / d * min; e.y = p.y + dy / d * min;
          }
        }
      }
    }
    return hit;
  }

  /** ¿Choca un proyectil aquí? Devuelve 'wall', el prop sólido, o null. */
  function projectileBlock(x, y, r) {
    const tx = tileOf(x), ty = tileOf(y);
    if (terrainAt(tx, ty) === WALL) return 'wall';
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const p = propAtTile(tx + a, ty + b);
      if (p && p.solid && G.U.dist2(x, y, p.x, p.y) < (r + p.r) ** 2) return p;
    }
    return null;
  }

  // ---------------- daño a objetos ----------------

  function damageProp(p, amount, color = '#fff') {
    if (!p.destructible || p.hp <= 0) return false;
    p.hp -= amount;
    p.flash = 0.08;
    if (p.type !== 'grass') G.FX.spark(p.x, p.y - 10, color, 0, -1, 3);
    if (p.hp <= 0) { destroyProp(p); return true; }
    return false;
  }

  /** Rompe el objeto de esa casilla (llega por la red en cooperativo). */
  function breakAt(tx, ty) {
    const k = tx + ',' + ty;
    if (broken.has(k)) return;
    const c = data.get(Math.floor(tx / N) + ',' + Math.floor(ty / N));
    const p = c && c.props.find(o => o.tx === tx && o.ty === ty);
    if (p) destroyProp(p, true); else broken.add(k);
  }

  function destroyProp(p, fromNet = false) {
    broken.add(p.tx + ',' + p.ty);
    if (G.Coop.active && !fromNet) G.Coop.propBroken(p);
    const cx = Math.floor(p.tx / N), cy = Math.floor(p.ty / N);
    const c = data.get(cx + ',' + cy);
    if (c) {
      const k = c.props.indexOf(p);
      if (k >= 0) c.props.splice(k, 1);
      const idx = (p.ty - cy * N) * N + (p.tx - cx * N);
      if (c.solidGrid[idx] === p) c.solidGrid[idx] = null;
      if (c.destrGrid[idx] === p) c.destrGrid[idx] = null;
    }
    const B = G.Tiles.BIOMES[override != null ? override : p.bi || 0];
    G.Audio.sfx(p.type === 'grass' || p.type === 'bush' ? 'grass' : p.type === 'chest' ? 'chest' : 'break');
    // FORK : butin en plus des décors (data/landmarks.js : loot ; interrupteur mapPlus.loot).
    const XL = (G.FORK.features.mapPlus || {}).loot && G.MAP_PLUS && G.MAP_PLUS.loot[p.type];
    if (XL) {
      if (XL.heal && Math.random() < XL.heal) G.Pickups.drop('heal', p.x - 6, p.y);
      if (XL.coin && Math.random() < XL.coin) G.Pickups.drop('coin', p.x + 6, p.y, 2);
      if (XL.sphere && Math.random() < XL.sphere) G.Pickups.drop('sphere', p.x, p.y - 10, G.Orbs.roll());
      if (XL.item && Math.random() < XL.item) G.Pickups.drop('item', p.x, p.y - 12, G.Items.roll());
    }
    if (p.type === 'bush') { G.FX.burst(p.x, p.y - 8, B.grass ? B.grass[1] : '#5a9a40', 10, 90); return; }
    if (p.type === 'grass') {
      G.FX.burst(p.x, p.y - 6, B.grass[1], 6, 70);
      const r = Math.random();
      if (r < 0.05) G.Pickups.drop('heal', p.x, p.y);
      else if (r < 0.11) G.Pickups.drop('coin', p.x, p.y, 1);
      return;
    }
    if (p.type === 'rock' || p.type === 'crate') {             // (FORK : la caisse, comme un rocher)
      G.FX.burst(p.x, p.y - 10, p.type === 'crate' ? '#a8743e' : B.rock[1], 14, 140);
      G.FX.ring(p.x, p.y - 8, 4, 26, B.rock[2], 0.3, 3);
      const r = Math.random();
      if (r < 0.40) G.Pickups.dropXp(p.x, p.y, 6);
      if (r > 0.75) G.Pickups.drop('coin', p.x, p.y, 2);
      if (r > 0.94) G.Pickups.drop('heal', p.x + 8, p.y);
      return;
    }
    if (p.type === 'chest') {
      G.FX.burst(p.x, p.y - 10, '#f2c443', 22, 180);
      G.FX.ring(p.x, p.y - 8, 6, 46, '#f2c443', 0.45, 4);
      G.Camera.kick(0.25);
      const n = G.U.randInt(4, 7);
      for (let i = 0; i < n; i++) G.Pickups.drop('coin', p.x + G.U.rand(-14, 14), p.y + G.U.rand(-10, 10), 3);
      G.Pickups.drop(Math.random() < 0.5 ? 'heal' : 'magnet', p.x, p.y);
      G.Pickups.dropXp(p.x, p.y, 20);
      if (Math.random() < 0.08) G.Pickups.drop('item', p.x, p.y - 12, G.Items.roll());
      if (Math.random() < 0.35) G.Pickups.drop('sphere', p.x - 12, p.y - 12, G.Orbs.roll());
      return;
    }
    if (p.type === 'bigchest') {
      // Botín grande: monedas, tickets y experiencia para subir un nivel.
      G.FX.burst(p.x, p.y - 12, '#f2c443', 34, 220);
      G.FX.ring(p.x, p.y - 8, 6, 80, '#f2c443', 0.6, 5);
      G.Camera.kick(0.4);
      for (let i = 0; i < 9; i++) G.Pickups.drop('coin', p.x + G.U.rand(-22, 22), p.y + G.U.rand(-14, 14), 4);
      const tk = G.U.randInt(G.ECONOMY.drops.bigChestT1[0], G.ECONOMY.drops.bigChestT1[1]);   // FORK : economy.js
      for (let i = 0; i < tk; i++) G.Pickups.drop('ticket', p.x + G.U.rand(-16, 16), p.y + G.U.rand(-10, 10), 1);
      if (Math.random() < G.ECONOMY.drops.bigChestT10) G.Pickups.drop('ticket10', p.x, p.y - 10, 1);
      if (Math.random() < G.ECONOMY.drops.bigChestTL) G.Pickups.drop('ticketL', p.x + 16, p.y - 16, 1);
      if (Math.random() < 0.5) G.Pickups.drop('item', p.x + 14, p.y - 14, G.Items.roll());
      G.Pickups.drop('sphere', p.x - 14, p.y - 14, G.Orbs.roll());
      if (Math.random() < 0.5) G.Pickups.drop('sphere', p.x, p.y - 20, G.Orbs.roll());
      G.Pickups.dropXp(p.x, p.y, G.Game.levelXp());
      G.Progress.event('chest');
      return;
    }
    if (p.type === 'trap') G.Interact.trapEffect(p);
  }

  // ---------------- dibujo ----------------

  /** @param bi  biome imposé, ou null (FORK) : chaque tuile avec le sien */
  function chunkImage(cx, cy, bi = override, cache = images) {
    const k = cx + ',' + cy;
    let img = cache.get(k);
    if (img) return img;
    img = G.Tiles.paintChunk(...paintArgs(cx, cy, bi));
    trim(cache, imgCap);
    cache.set(k, img);
    return img;
  }
  /** Ce que tiles.js demande pour peindre un chunk (sauf l'emplacement du tampon). */
  function paintArgs(cx, cy, bi) {
    // FORK : un morceau de carte dans une grotte du salon se peint en grotte.
    const cave = arena && arena.caves && caveAt(cx * N + (N >> 1), cy * N + (N >> 1));
    if (cave) bi = cave.bi;
    const at = (tx, ty) => KIND[terrainAt(tx, ty)];
    // Campo continuo de "tierra"; tiles.js lo muestrea en rejilla y lo
    // interpola por píxel para que las manchas tengan bordes orgánicos.
    const S = 6 * G.Tiles.T;
    // FORK : les chemins (pathK) sont en terre, plus marquée au milieu.
    const dirtField = (gx, gy) => {
      // FORK : place et allées du salon global : en terre.
      if (arena && arena.layout) {
        const lx = Math.floor(gx / G.Tiles.T) - arena.tx, ly = Math.floor(gy / G.Tiles.T) - arena.ty;
        if (Math.hypot(lx, ly) < arena.r) return arena.layout.paved(lx, ly) ? 0.9 : 0;   // (ailleurs, pelouse)
      }
      const base = fbm(gx / S, gy / S, seed + 303), pk = override == null ? pathK(Math.floor(gx / G.Tiles.T), Math.floor(gy / G.Tiles.T)) : 0;
      return pk > 0 ? Math.max(base, 0.67 + 0.2 * pk) : base;
    };
    return [cx, cy, N, at, dirtField, bi != null ? bi : paintBiome, seed, decorOn() ? decorAt : null];
  }
  /** FORK (fluidité) : la même image, peinte par bandes (un pas de G.Tiles.paintSteps à la fois). */
  function* chunkImageSteps(cx, cy) {
    const bi = override, cache = images, k = cx + ',' + cy;
    const img = yield* G.Tiles.paintSteps(...paintArgs(cx, cy, bi), 'b');
    if (bi !== override || cache !== images || cache.has(k)) return;    // (entre-temps : autre biome, ou déjà peinte)
    trim(cache, imgCap);
    cache.set(k, img);
  }

  /** 0..1 del fundido de bioma (suavizado), o null si no hay. */
  function fadeK() { if (!fade) return null; const x = Math.min(1, fade.t / FADE); return x * x * (3 - 2 * x); }

  function visibleChunks(cam, pad = 0) {
    const out = [];
    const x0 = Math.floor((cam.left() - pad) / CW), x1 = Math.floor((cam.left() + cam.w + pad) / CW);
    const y0 = Math.floor((cam.top() - pad) / CW), y1 = Math.floor((cam.top() + cam.h + pad) / CW);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) out.push([cx, cy]);
    return out;
  }

  function drawGround(ctx, cam) {
    ctx.imageSmoothingEnabled = false;
    const k = fadeK();
    for (const [cx, cy] of visibleChunks(cam)) {
      // +1 de solape: con escalas no enteras evita juntas entre chunks.
      if (k == null) { ctx.drawImage(chunkImage(cx, cy), cx * CW, cy * CW, CW + 1, CW + 1); continue; }
      // Fundido: el bioma viejo debajo y el nuevo apareciendo encima.
      ctx.drawImage(chunkImage(cx, cy, fade.from, fade.images), cx * CW, cy * CW, CW + 1, CW + 1);
      ctx.globalAlpha = k;
      ctx.drawImage(chunkImage(cx, cy), cx * CW, cy * CW, CW + 1, CW + 1);
      ctx.globalAlpha = 1;
    }
  }

  /** Brillos animados sobre el agua / burbujas de la lava (y del veneno y la electricidad). */
  function drawLiquid(ctx, cam, t) {
    const P = G.Sprites.PX;
    // FORK (fluidité) : position, phase et biome de chaque reflet calculés une fois par chunk ;
    // la couleur n'est changée que lorsqu'elle change, et un reflet presque invisible est sauté.
    const x0 = cam.left() - TS, x1 = cam.left() + cam.w + TS, y0 = cam.top() - TS, y1 = cam.top() + cam.h + TS;
    let col = null;
    for (const [cx, cy] of visibleChunks(cam)) {
      const c = chunkData(cx, cy);
      if (!c.liq) {
        c.liq = [];
        for (let i = 0; i < c.liquids.length; i += 2) {
          const tx = c.liquids[i], ty = c.liquids[i + 1];
          c.liq.push({ x: tx * TS + Math.floor(H(tx, ty, 78) * 12 + 2) * P, y: ty * TS + Math.floor(H(tx, ty, 79) * 12 + 2) * P,
                       ph: H(tx, ty, 77) * 6.28, bi: paintBiome(tx, ty) });
        }
      }
      for (const L of c.liq) {
        if (L.x < x0 || L.x > x1 || L.y < y0 || L.y > y1) continue;
        const B = G.Tiles.BIOMES[override != null ? override : L.bi];      // FORK : le liquide de son biome
        const lava = B.liquid === 'lava' || B.liquid === 'poison' || B.liquid === 'spark';
        const k = (Math.sin(t * (lava ? 2.2 : 1.6) + L.ph) + 1) / 2, a = lava ? 0.35 + k * 0.5 : k * 0.7;
        if (a < 0.04) continue;
        if (B.foam !== col) ctx.fillStyle = col = B.foam;
        ctx.globalAlpha = a;
        ctx.fillRect(L.x + Math.round(k * 2) * P, L.y, P * (lava ? 2 : 3), P);
        if (lava && k > 0.8) ctx.fillRect(L.x, L.y - P * 2, P, P);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Props visibles, para mezclarlos en el orden por Y con las entidades. */
  function visibleProps(cam) {
    const out = [];
    // (FORK : les grands bâtiments du village dépassent loin au-dessus de leur base : on cherche plus loin.)
    const pad = arena && arena.layout ? 220 : 60;
    for (const [cx, cy] of visibleChunks(cam, pad)) {
      for (const p of chunkData(cx, cy).props) {
        const tl = PROP[p.type].tall;
        if (tl ? cam.sees(p.x, p.y - tl / 2, tl / 2 + 70) : cam.sees(p.x, p.y, 70)) out.push(p);
      }
    }
    return out;
  }

  function drawProp(ctx, p, t) {
    const P = G.Sprites.PX, D = PROP[p.type];
    if (D.hidden) return;                    // (FORK : cases bloquées d'un bâtiment)
    const variant = p.type === 'grass' ? (Math.sin(t * 2.4 + p.wiggle) > 0.55 ? 1 : 0)
                  : p.type === 'rock' ? (p.hp < p.maxHp * 0.5 ? 1 : 0)
                  : p.type === 'altar' ? p.kind * 2 + (p.used ? 1 : 0)
                  : p.type === 'spring' ? (p.charge < 0.15 ? 1 : 0)
                  : p.type === 'campfire' ? Math.floor(t * 7 + p.wiggle) % 3      // (FORK : les flammes bougent)
                  : p.type === 'speedtower' ? Math.floor(t * 4 + p.wiggle) % 2    // (FORK : la borne clignote)
                  : p.type === 'bbq' ? Math.floor(t * 3 + p.wiggle) % 2           // (FORK : les braises rougeoient)
                  : p.kind || 0;                     // (trampa, columna y decorados del FORK: su variante)
    const img = G.Tiles.propSprite(p.biForce != null ? p.biForce : override != null ? override : p.bi || 0, p.type, variant);   // (FORK : biForce, grottes)
    const w = img.width * P, h = img.height * P;
    if (p.flat) {
      // Planos (manantial, trampa): pegados al suelo, centrados en su casilla.
      ctx.drawImage(img, Math.round(p.x - w / 2), Math.round(p.y - 8 - h / 2), w, h);
      if (p.type === 'spring' && p.charge >= 0.15 && Math.sin(t * 3 + p.wiggle) > 0.92) {
        G.FX.twinkle(p.x + G.U.rand(-20, 20), p.y - 8 + G.U.rand(-6, 6));
      }
      return;
    }
    if (p.type === 'altar' && !p.used) {
      // Halo del orbe, latiendo.
      const col = ['#ff5f6d', '#5fd4ff', '#ff8ad8', '#ffd23f'][p.kind];
      ctx.save();
      ctx.globalAlpha = 0.22 + Math.sin(t * 3 + p.wiggle) * 0.1;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(p.x, p.y - h + 11 * P, 13, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
    if (p.type === 'bigchest' && p.open > 0) {
      ctx.save();
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y - h / 2, 26, -Math.PI / 2, -Math.PI / 2 + 6.2832 * Math.min(1, p.open / G.Interact.CHEST_TIME));
      ctx.stroke();
      ctx.restore();
    }
    // (FORK, fluidité : en qualité basse, pas d'ombre sous les décors ; G.FORK.perf.shadowFx.)
    if (p.type !== 'grass' && !D.noShadow && G.Settings.fx >= ((G.FORK.perf || {}).shadowFx || 0)) {
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.1, p.r * 0.38, 0, 0, 6.2832); ctx.fill();
    }
    ctx.save();
    const x = Math.round(p.x - w / 2), y = Math.round(p.y - h + (p.type === 'grass' ? 4 : 2));
    const k = fadeK();
    if (k != null) {
      // El objeto viejo se desvanece mientras aparece el nuevo.
      const old = G.Tiles.propSprite(fade.from != null ? fade.from : p.bi || 0, p.type, variant);
      ctx.globalAlpha = 1 - k;
      ctx.drawImage(old, Math.round(p.x - old.width * P / 2), Math.round(p.y - old.height * P + (p.type === 'grass' ? 4 : 2)), old.width * P, old.height * P);
      ctx.globalAlpha = k;
    }
    ctx.drawImage(img, x, y, w, h);
    if (p.flash > 0) { ctx.globalAlpha = 0.6; ctx.drawImage(G.Sprites.white(img), x, y, w, h); }
    ctx.restore();
  }

  /** Biome effectif ici : l'override, sinon la région sous la caméra. */
  function current() { return override != null ? override : here; }

  function update(dt, cam) {
    if (fade && (fade.t += dt) >= FADE) fade = null;
    // FORK : région sous la caméra ; elle ne change qu'une fois bien entré (pas de clignotement à la frontière).
    if (spatial() && override == null) {
      const r = regionAt(tileOf(cam.x), tileOf(cam.y));
      if (r.edge >= RC.INSIDE * 2) here = r.b1;
    }
    for (const [cx, cy] of visibleChunks(cam, 60)) {
      for (const p of chunkData(cx, cy).props) if (p.flash > 0) p.flash -= dt;
    }
    prebake(cam);
  }

  /*
   * FORK (fluidité) : peindre un morceau de carte coûte quelques ms ; en traverser la limite en
   * faisait peindre toute une rangée d'un coup (des à-coups). On les prépare donc d'avance, un
   * par un : les images à `ringImg` morceaux autour de l'écran, les données (terrain, objets ; la
   * minimap les lit) à `ringData`, en priorité du côté où l'on va ; puis les sprites des biomes.
   * Le travail se fait dans le temps libre du navigateur entre deux images (requestIdleCallback),
   * seulement s'il en reste `idleMs` ; sans lui (Safari), dans l'image, au plus `bakeMs` ms.
   * Réglages : G.FORK.perf (data/fork-config.js).
   */
  let warm = null;                         // tâches de G.Tiles.warmTasks (la dernière d'abord)
  let plan = null, bakeKey = '', bakeDone = false, todo = [], cur = null, idleId = 0;   // cur : image en cours (par bandes)
  let lastMx = 0, lastMy = 0, velX = 0, velY = 0;
  const idleOK = () => typeof requestIdleCallback === 'function' && (G.FORK.perf || {}).idle !== false;
  function prebake(cam) {
    const C = G.FORK.perf || {}, ri = C.ringImg != null ? C.ringImg : 1, rd = Math.max(ri, C.ringData != null ? C.ringData : 2);
    const x0 = Math.floor(cam.left() / CW), x1 = Math.floor((cam.left() + cam.w) / CW);
    const y0 = Math.floor(cam.top() / CW), y1 = Math.floor((cam.top() + cam.h) / CW);
    keep.x0 = x0 - rd - 1; keep.x1 = x1 + rd + 1; keep.y0 = y0 - rd - 1; keep.y1 = y1 + rd + 1;
    imgCap = Math.max(MAX_IMAGES, (x1 - x0 + 1 + 2 * ri) * (y1 - y0 + 1 + 2 * ri) + 16);
    // Vers où va la caméra (lissé), pour peindre d'abord ce qui va entrer à l'écran.
    const mx = (cam.left() + cam.w / 2) / CW, my = (cam.top() + cam.h / 2) / CW;
    velX = velX * 0.9 + (mx - lastMx) * 0.1; velY = velY * 0.9 + (my - lastMy) * 0.1;
    if (Math.abs(mx - lastMx) > 2 || Math.abs(my - lastMy) > 2) velX = velY = 0;     // (téléportation)
    lastMx = mx; lastMy = my;
    plan = { x0, y0, x1, y1, ri, rd, ax: mx + velX * 40, ay: my + velY * 40, key: x0 + ',' + y0 + ',' + x1 + ',' + y1 + ',' + override };
    if (fade) return;
    if (idleOK()) { if (!idleId) idleId = requestIdleCallback(idleBake, { timeout: 250 }); return; }
    const budget = C.bakeMs != null ? C.bakeMs : 3, t0 = performance.now();
    if (budget) bakeSteps(() => performance.now() - t0 < budget);
  }
  function idleBake(dl) {
    idleId = 0;
    if (!plan || fade) return;
    // Un pas (une bande d'image, un morceau de terrain) coûte 1 à 3 ms : on n'en commence un que s'il reste assez de temps libre
    // (ou, si le navigateur n'en a pas eu depuis 250 ms, un seul quand même).
    const need = (G.FORK.perf || {}).idleMs || 3;
    let first = dl.didTimeout;
    if (bakeSteps(() => { if (first) { first = false; return true; } return dl.timeRemaining() > need; })) idleId = requestIdleCallback(idleBake, { timeout: 250 });
  }
  /** Fait des tâches tant que can() le permet (vérifié avant chacune) ; true s'il en reste. */
  function bakeSteps(can) {
    if (!bakeDone || plan.key !== bakeKey) {
      if (plan.key !== bakeKey) { bakeKey = plan.key; todo = ringTodo(plan); cur = null; }
      while (cur || todo.length) {
        if (cur) { if (!can()) return true; if (cur.next().done) cur = null; continue; }   // une bande d'image
        const [, cx, cy, img] = todo[0];
        // Le dessin des bords lit le terrain des 8 voisins : on les prépare d'abord, un par un.
        let nb = null;
        if (img) for (let j = -1; j <= 1 && !nb; j++) for (let i = -1; i <= 1; i++) if (!data.has((cx + i) + ',' + (cy + j))) { nb = [cx + i, cy + j]; break; }
        if (!can()) return true;
        if (nb) { chunkData(nb[0], nb[1]); continue; }
        todo.shift();
        if (img) { if (!images.has(cx + ',' + cy)) cur = chunkImageSteps(cx, cy); } else if (!data.has(cx + ',' + cy)) chunkData(cx, cy);
      }
      bakeDone = true;
    }
    // Rien à peindre : les sprites des biomes (décors, objets), pour qu'entrer dans un biome
    // jamais vu ne les peigne pas tous d'un coup.
    if (!warm) { warm = []; for (const bi of [...G.Tiles.BIOMES.keys(), current()]) warm.push(...G.Tiles.warmTasks(bi)); }
    while (warm.length) { if (!can()) return true; warm.pop()(); }
    return false;
  }
  /** Ce qui manque autour de l'écran : les images d'abord, puis les données, au plus près du point visé. */
  function ringTodo({ x0, y0, x1, y1, ri, rd, ax, ay }) {
    const out = [];
    for (let cy = y0 - rd; cy <= y1 + rd; cy++) for (let cx = x0 - rd; cx <= x1 + rd; cx++) {
      const k = cx + ',' + cy, img = cx >= x0 - ri && cx <= x1 + ri && cy >= y0 - ri && cy <= y1 + ri;
      if (img ? images.has(k) : data.has(k)) continue;
      out.push([(img ? 0 : 1000) + Math.hypot(cx + 0.5 - ax, cy + 0.5 - ay), cx, cy, img]);
    }
    bakeDone = false;
    return out.sort((a, b) => a[0] - b[0]);
  }

  // ---------------- control ----------------

  function reset(s) {
    seed = (s | 0) || 1;
    data.clear(); images.clear(); broken.clear(); bio.clear(); cells.clear(); forget(); bakeKey = '';
    fade = null; arena = null;
    // FORK : la région la plus proche du départ est toujours du biome de départ.
    let best = Infinity;
    for (let gy = -1; gy <= 0; gy++) for (let gx = -1; gx <= 0; gx++) {
      const [px, py] = cellPoint(gx, gy), d = Math.hypot(px, py);
      if (d < best) { best = d; startCell = gx + ',' + gy; }
    }
    here = START;
  }

  /**
   * @param i        bioma (G.Tiles.ARENA y siguientes son las arenas de la grieta)
   * @param instant  sin fundido (al empezar una run)
   * Una run cambia de bioma cada 4 min y recorre toda la lista; al acabarse,
   * vuelve a empezar. (Antes, pasado el último, hacia el minuto 84, se pedía
   * un bioma que no existe: pantalla negra, el juego roto y niveles sin fin.)
   */
  function setBiome(i, instant = false) {
    const n = G.Tiles.BIOMES.length;
    // FORK : null = plus d'override, chaque région reprend son biome.
    const b = i == null ? null : ((i % n) + n) % n;
    if (b === override) return;
    // El terreno es el mismo: sólo cambia la paleta, fundiéndose poco a poco.
    fade = instant ? null : { from: override, images, t: 0 };
    override = b;
    images = new Map();
  }

  /** FORK, mode 'rotation' : le k-ième biome de la rotation du jeu d'origine (biomes, puis arènes). */
  function rotationBiome(k) {
    const R = G.Tiles.ROTATION.concat(G.Tiles.BIOMES.map((_, i) => i).slice(G.Tiles.ARENA));
    return R[((k % R.length) + R.length) % R.length];
  }

  function biomeName() { return G.Tiles.BIOMES[current()].name; }

  /** Viñeta en coordenadas de pantalla. */
  let vig = null, vigKey = '', vigCtx = null;               // FORK (fluidité) : le dégradé, refait seulement si la taille change
  function drawVignette(ctx, w, h) {
    if (!vig || vigKey !== w + 'x' + h || vigCtx !== ctx) {
      vigKey = w + 'x' + h; vigCtx = ctx;
      vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.78);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,.5)');
    }
    const g = vig;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  return {
    TS, CW, reset, setBiome, rotationBiome, biomeName, liquidKind, liquidEffect, walkable, spatial,
    kindAt, isWall, isLiquid, isFree, collide, projectileBlock, propsInCircle, propsForCircle, nearestBreakable,
    damageProp, breakAt, specialsNear, update,
    terrainAt, tileBiome, propsInTiles,      // FORK : minimap (ui/minimap.js)
    breakProp(p) { if (!broken.has(p.tx + ',' + p.ty)) destroyProp(p); },
    /** Arena de la grieta: { tx, ty, r } (en tiles) o null. */
    setArena(a) {
      arena = a;
      if (!a) return;
      a.th = G.Tiles.ARENA_THEMES[a.type] || G.Tiles.ARENA_THEMES.normal;
      // FORK : décor de la grande arène (ou sur mesure : un objet, comme pour la Place, data/plaza.js).
      if (a.decor) a.decor = Object.assign({}, typeof a.decor === 'object' ? a.decor : G.ARENA_CFG.types[a.type] || {});
      // FORK : labyrinthe souterrain : son plan (même tirage chez tout le monde), centré sur (tx, ty).
      if (a.maze) { a.maze = buildMaze(a.maze, a.tx, a.ty); a.r = Math.ceil(Math.hypot(a.maze.W, a.maze.H) / 2) + 2; }
      // Olvida los chunks de esa zona (si se hubieran generado antes).
      const R = a.r + (a.decor && a.decor.layout ? 42 : 9);
      for (const k of [...data.keys(), ...images.keys()]) {
        const [cx, cy] = k.split(',').map(Number);
        if (Math.abs(cx * N + N / 2 - a.tx) < R + N && Math.abs(cy * N + N / 2 - a.ty) < R + N) { data.delete(k); images.delete(k); }
      }
      forget(); bakeKey = '';
      if (a.decor) a.trapAt = arenaTraps(a);
      if (a.decor && a.decor.layout) a.layout = plazaLayout(a);   // FORK : salon global
      if (a.decor && a.decor.layout && a.decor.layout.caves) a.caves = buildCaves(a);   // FORK : ses grottes
    },
    /** FORK : pièces du village de la Place (roomTile ; systems/village.js), ou null pour les retirer. */
    setRooms(R) {
      if (!arena) return;
      arena.rooms = R;
      if (!R) return;
      for (const k of [...data.keys(), ...images.keys()]) {
        const [cx, cy] = k.split(',').map(Number);
        if ((cx + 1) * N > R.box[0] && cx * N <= R.box[2] && (cy + 1) * N > R.box[1] && cy * N <= R.box[3]) { data.delete(k); images.delete(k); }
      }
      forget(); bakeKey = '';
    },
    get arena() { return arena; }, drawGround, drawLiquid, visibleProps, drawProp, drawVignette,
    /** Biome imposé (null = régions) : ce que la faille garde pour le remettre en sortant. */
    get biome() { return override; },
    /** FORK : biome effectif là où regarde la caméra, et à une position du monde. */
    get current() { return current(); },
    biomeAt(x, y) { return override != null ? override : coreBiome(tileOf(x), tileOf(y)); },
    /** FORK (menu debug) : centre (px) de la région de ce biome la plus proche de (x, y), ou null. */
    findBiome(bi, x, y) {
      const gx0 = Math.floor(tileOf(x) / RC.CELL), gy0 = Math.floor(tileOf(y) / RC.CELL);
      for (let r = 0; r <= 16; r++) for (let gy = gy0 - r; gy <= gy0 + r; gy++) for (let gx = gx0 - r; gx <= gx0 + r; gx++) {
        if (Math.max(Math.abs(gx - gx0), Math.abs(gy - gy0)) !== r || cellBiome(gx, gy) !== bi) continue;
        const [px, py] = cellPoint(gx, gy);
        if (Math.hypot(px, py) < RC.START_SAFE && bi !== START) continue;
        return [px * TS, py * TS];
      }
      return null;
    },
    get seed() { return seed; },
    // FORK : régions, pour les repères de la carte (systems/landmarks.js).
    /** Région (cellule) d'un point du monde : { gx, gy, bi }. */
    cellAt(x, y) { const c = regionAt(tileOf(x), tileOf(y)).cell; return { gx: c[0], gy: c[1], bi: cellBiome(c[0], c[1]) }; },
    /** Centre (px) d'une région. */
    cellCenter(gx, gy) { const [px, py] = cellPoint(gx, gy); return [px * TS, py * TS]; },
    cellBiome(gx, gy) { return cellBiome(gx, gy); }
  };
})();
