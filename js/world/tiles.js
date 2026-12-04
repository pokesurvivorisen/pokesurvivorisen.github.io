/* ============ tiles.js — pixel art del mundo, pintado en código ============
 * Todo se pinta a resolución de ARTE (16 px por tile) escribiendo en un
 * ImageData, y luego se dibuja escalado ×G.Sprites.PX sin suavizado. Así los
 * tiles comparten tamaño de píxel con los sprites de Mundo Misterioso.
 *
 * Autotiling: cada tile mira a sus 8 vecinos al pintarse (bordes de pared,
 * cara frontal, esquinas redondeadas, espuma de la orilla...).
 */
G.Tiles = (() => {
  const T = 16;                       // píxeles de arte por tile

  // FORK : les biomes de la carte viennent de js/data/biomes.js (G.BIOME_DEFS), dans l'ordre.
  // Les 3 du jeu d'origine ont leur palette complète (identique) ; les nouveaux, une palette
  // compacte (theme) complétée comme celle des arènes (expand).
  const BIOMES = G.BIOME_DEFS.map(d => Object.assign(
    d.palette ? Object.assign({}, d.palette) : expand(d.theme),
    { id: d.id, name: d.name, liquid: d.liquid, def: d }));
  const NORMAL = BIOMES.length;       // biomas del mapa
  const ARENA = NORMAL;               // a partir de aquí, las arenas de la grieta (una por tipo)
  // Mode 'rotation' (jeu d'origine) : les biomes avec rotation: true puis les arènes.
  const ROTATION = BIOMES.map((b, i) => b.def.rotation ? i : -1).filter(i => i >= 0);

  // ---------------- arenas de la grieta ----------------
  /*
   * Cada tipo tiene su arena: paleta, terreno y clima.
   *   liquid   charcos: water (frena) · swamp (frena más) · lava (quema) ·
   *            poison (envenena) · spark (descarga) · ice (resbala)
   *   pools    cuánto terreno es charco (0 = ninguno)
   *   pillars  probabilidad de una columna 2×2 (cobertura) por bloque
   *   props    densidad de árboles / rocas / hierba
   *   weather  clima que trae (ver systems/weather.js) o null
   */
  const ARENA_THEMES = {
    normal:   { name: 'Pradera Eterna', floor: '#6f8a4f', wall: '#8a7f6a', liquid: 'water', liq: '#4f8fd0', prop: 'tree',
                leaf: '#5aa04a', trunk: '#6b4a2a', flowers: ['#f4d65c', '#ffffff', '#f39ac0'], grass: '#5a9a40', rock: '#8a8a8a',
                pools: 0, pillars: 0.035, props: { tree: 0.025, grass: 0.05 }, weather: null },
    fire:     { name: 'Volcán Ígneo', floor: '#5b3a2e', wall: '#3a2826', liquid: 'lava', liq: '#e45a1f', foam: '#ffd46a', prop: 'dead',
                leaf: '#5e4a3c', trunk: '#3a2e27', flowers: ['#ff8d3d', '#ffc45e', '#e06a4a'], grass: '#94693a', rock: '#6a605b',
                pools: 0.31, pillars: 0.03, props: { tree: 0.01 }, weather: 'sun' },
    water:    { name: 'Gruta Marina', floor: '#3c6a80', wall: '#2a4660', liquid: 'water', liq: '#2f86d6', foam: '#bfeaff', prop: 'crystal',
                leaf: '#5fd0e8', trunk: '#2a4a78', flowers: ['#ff9ec4', '#7ef0d0', '#ffffff'], grass: '#3f8a9a', rock: '#5d7a90',
                pools: 0.33, pillars: 0.02, props: { tree: 0.015 }, weather: 'rain' },
    grass:    { name: 'Selva Esmeralda', floor: '#3a7a32', wall: '#4a6a36', liquid: 'swamp', liq: '#4f6b2a', foam: '#9ac25a', prop: 'tree',
                leaf: '#3f9a3a', trunk: '#5b3b22', flowers: ['#f4d65c', '#ff8ad8', '#ffffff'], grass: '#4caa3f', rock: '#6a7a5a',
                pools: 0.22, pillars: 0, props: { tree: 0.05, grass: 0.12 }, weather: null },
    electric: { name: 'Central Voltio', floor: '#4a4840', wall: '#3a3a48', liquid: 'spark', liq: '#e8c020', foam: '#fff6c0', prop: 'crystal',
                leaf: '#ffd23f', trunk: '#5a5030', flowers: ['#ffe14d', '#ffffff', '#7fd0ff'], grass: '#8a8a40', rock: '#70707a',
                pools: 0.28, pillars: 0.04, props: { tree: 0.01 }, weather: 'rain' },
    ice:      { name: 'Glaciar Eterno', floor: '#b8cfe0', wall: '#7f9fc0', liquid: 'ice', liq: '#9fd8f0', foam: '#ffffff', prop: 'crystal',
                leaf: '#bfe8ff', trunk: '#6f8fb0', flowers: ['#ffffff', '#9fe0ff', '#d8f1ff'], grass: '#9fc0d8', rock: '#8fa8c0',
                pools: 0.36, pillars: 0.02, props: { tree: 0.02 }, weather: 'snow' },
    fighting: { name: 'Dojo Ancestral', floor: '#8a6a46', wall: '#5e4232', liquid: 'water', liq: '#4f8fd0', prop: 'tree',
                leaf: '#4f8a3a', trunk: '#5b3b22', flowers: ['#ff5f6d', '#f4d65c', '#ffffff'], grass: '#6a8a40', rock: '#8a7a6a',
                pools: 0, pillars: 0.075, props: { tree: 0.008 }, weather: null },
    poison:   { name: 'Ciénaga Tóxica', floor: '#46384f', wall: '#33263f', liquid: 'poison', liq: '#9a4fc0', foam: '#e0a6ff', prop: 'dead',
                leaf: '#5a4a6a', trunk: '#3a2f45', flowers: ['#c86bdc', '#8bd94a', '#e0a6ff'], grass: '#6a5a8a', rock: '#5a4f6a',
                pools: 0.31, pillars: 0.015, props: { tree: 0.02 }, weather: null },
    ground:   { name: 'Desierto Rojo', floor: '#b08a52', wall: '#8a5e34', liquid: 'swamp', liq: '#9a7a48', foam: '#d6b98a', prop: 'dead',
                leaf: '#8a6a40', trunk: '#6a4a2a', flowers: ['#e06a4a', '#f4d65c', '#ffffff'], grass: '#b0904a', rock: '#9a7a5a',
                pools: 0.25, pillars: 0.04, props: { tree: 0.01, rock: 0.015 }, weather: 'sand' },
    flying:   { name: 'Pico Celeste', floor: '#9fb8d8', wall: '#dfe8f4', liquid: 'water', liq: '#7fb8ff', prop: 'tree',
                leaf: '#e8f2ff', trunk: '#9aa8c0', flowers: ['#ffffff', '#ffe14d', '#bfe0ff'], grass: '#b8d0e8', rock: '#c0ccdc',
                pools: 0, pillars: 0.02, props: { tree: 0.025 }, weather: null },
    psychic:  { name: 'Templo Mental', floor: '#5e4470', wall: '#3e2a55', liquid: 'water', liq: '#8a5ad0', prop: 'crystal',
                leaf: '#ff8ad8', trunk: '#5a3a7a', flowers: ['#ff8ad8', '#c9a6ff', '#ffffff'], grass: '#8a5a9a', rock: '#7a6a8a',
                pools: 0, pillars: 0.045, props: { tree: 0.02 }, weather: null },
    bug:      { name: 'Bosque Colmena', floor: '#5a6a2a', wall: '#5e4a26', liquid: 'swamp', liq: '#6a7a2a', foam: '#c4d65a', prop: 'tree',
                leaf: '#8aaa30', trunk: '#5b3b22', flowers: ['#f4d65c', '#ffffff', '#c4d65a'], grass: '#8aaa30', rock: '#7a7a5a',
                pools: 0.2, pillars: 0, props: { tree: 0.04, grass: 0.12 }, weather: null },
    rock:     { name: 'Cantera Antigua', floor: '#7a6a58', wall: '#55473a', liquid: 'water', liq: '#4f8fd0', prop: 'dead',
                leaf: '#6a5a4a', trunk: '#4a3e32', flowers: ['#c9b28a', '#ffffff', '#a89070'], grass: '#8a7a5a', rock: '#8a7a6a',
                pools: 0, pillars: 0.08, props: { rock: 0.03 }, weather: 'sand' },
    ghost:    { name: 'Cementerio Sombrío', floor: '#383447', wall: '#24202e', liquid: 'water', liq: '#3a3a6a', prop: 'dead',
                leaf: '#4a4060', trunk: '#2e2838', flowers: ['#9a8ad0', '#5fe0c0', '#c9cfdc'], grass: '#4a4a60', rock: '#5a5670',
                pools: 0, pillars: 0.03, props: { tree: 0.03 }, weather: 'fog' },
    dragon:   { name: 'Santuario Dragón', floor: '#363a5e', wall: '#24264a', liquid: 'lava', liq: '#7b5cff', foam: '#c9a6ff', prop: 'crystal',
                leaf: '#7b5cff', trunk: '#2a2a5a', flowers: ['#7b5cff', '#ffd23f', '#ffffff'], grass: '#4a4a8a', rock: '#5a5a8a',
                pools: 0.22, pillars: 0.04, props: { tree: 0.015 }, weather: null },
    dark:     { name: 'Callejón Oscuro', floor: '#2c282e', wall: '#1c181f', liquid: 'water', liq: '#2a2a3a', prop: 'dead',
                leaf: '#3a3040', trunk: '#241e28', flowers: ['#ff5f6d', '#6b5c52', '#9a8a9a'], grass: '#3a343a', rock: '#4a444a',
                pools: 0, pillars: 0.05, props: { tree: 0.02 }, weather: null },
    steel:    { name: 'Fortaleza de Acero', floor: '#6d7888', wall: '#465060', liquid: 'water', liq: '#4f8fd0', prop: 'crystal',
                leaf: '#c9d2de', trunk: '#5d6773', flowers: ['#c9d2de', '#ffd23f', '#ffffff'], grass: '#8a96a6', rock: '#9aa6b5',
                pools: 0, pillars: 0.08, props: { tree: 0.01 }, weather: null },
    fairy:    { name: 'Bosque Encantado', floor: '#4f7f5a', wall: '#7a5a8a', liquid: 'water', liq: '#8fd8ff', foam: '#ffe0f4', prop: 'tree',
                leaf: '#e08ad0', trunk: '#6b4a5a', flowers: ['#ff8ad8', '#ffffff', '#c9a6ff'], grass: '#c48ad8', rock: '#9a8aa8',
                pools: 0.16, pillars: 0, props: { tree: 0.05, grass: 0.1 }, weather: null },
    // FORK : intérieur des donjons secrets et des labyrinthes souterrains (systems/landmarks.js) :
    // roche sombre, flaques et cristaux qui luisent. N'est d'aucune faille.
    cave:     { name: 'Gruta Profunda', floor: '#3b3531', wall: '#1d1917', liquid: 'water', liq: '#2a5878', foam: '#9fd8ff', prop: 'crystal',
                leaf: '#5fd0c0', trunk: '#3a3430', flowers: ['#5fd0c0', '#9fd8ff', '#c9a6ff'], grass: '#46564a', rock: '#6a625c',
                pools: 0.07, pillars: 0.04, props: { rock: 0.025, tree: 0.015 }, weather: null },
    // FORK : le salon global (data/plaza.js) : pelouse, allées de terre claire (`dirt`), eau bleue.
    plaza:    { name: 'Plaza', floor: '#4a8f3c', wall: '#5a6a4a', liquid: 'water', liq: '#3f8fd8', foam: '#d8f2ff', prop: 'tree', dirt: '#b59a6a',
                leaf: '#45943f', trunk: '#5b3b22', flowers: ['#f4d65c', '#ff8ad8', '#ffffff'], grass: '#5cb84a', rock: '#8a8a80',
                pools: 0, pillars: 0, props: {}, weather: null },   // (étangs : data/plaza.js, decor.layout.ponds)
    // La arena de Arceus al minuto 30 (systems/judgment.js): ceniza, ruinas y
    // árboles muertos, con un claro donde aterriza (clear). No es de ninguna grieta.
    judgment: { name: 'Ruinas del Juicio', floor: '#4a4240', wall: '#2e2829', liquid: 'lava', liq: '#e8a82a', foam: '#fff1b8', prop: 'dead',
                leaf: '#3e3633', trunk: '#2a2321', flowers: ['#8a7f76', '#e8a82a', '#5a514c'], grass: '#5e544c', rock: '#6a625c',
                pools: 0, pillars: 0.03, props: { tree: 0.012, rock: 0.02 }, weather: null, clear: 4.5 }
  };
  const ARENA_TYPES = Object.keys(ARENA_THEMES);

  /** Aclara (k>0) u oscurece (k<0) un color. */
  function shade(hex, k) {
    const c = rgb(hex).map(v => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  }

  /** Paleta completa a partir de los pocos colores de una arena (o de un bioma nuevo del fork). */
  function expand(th) {
    const f = th.floor, w = th.wall, L = th.liq;
    return {
      floor: [f, shade(f, 0.05), shade(f, -0.06)],
      // (FORK : `dirt` à part, sinon un sol un peu plus sombre.)
      dirt: th.dirt ? [th.dirt, shade(th.dirt, 0.06), shade(th.dirt, -0.08)] : [shade(f, -0.16), shade(f, -0.12), shade(f, -0.2)],
      speck: shade(f, -0.25), light: shade(f, 0.22), flowers: th.flowers,
      wallTop: [w, shade(w, 0.07), shade(w, -0.07)], wallLight: shade(w, 0.32), wallEdge: shade(w, -0.7),
      wallFace: [shade(w, -0.3), shade(w, -0.38)], wallFaceDark: shade(w, -0.55),
      liq: L, liqDeep: shade(L, -0.22), foam: th.foam || shade(L, 0.55), shore: shade(f, -0.32),
      prop: th.prop, leaf: [shade(th.leaf, -0.35), shade(th.leaf, -0.15), th.leaf, shade(th.leaf, 0.3)],
      trunk: [shade(th.trunk, -0.2), th.trunk],
      rock: [shade(th.rock, -0.2), th.rock, shade(th.rock, 0.22)],
      grass: [shade(th.grass, -0.28), th.grass, shade(th.grass, 0.28)]
    };
  }
  function arenaBiome(th) { return Object.assign(expand(th), { name: 'Grieta · ' + th.name, liquid: th.liquid }); }
  for (const t of ARENA_TYPES) BIOMES.push(arenaBiome(ARENA_THEMES[t]));
  BIOMES[ARENA + ARENA_TYPES.indexOf('judgment')].name = ARENA_THEMES.judgment.name;
  BIOMES[ARENA + ARENA_TYPES.indexOf('cave')].name = ARENA_THEMES.cave.name;   // (FORK : pas une « Grieta »)
  BIOMES[ARENA + ARENA_TYPES.indexOf('plaza')].name = ARENA_THEMES.plaza.name;

  // ---------------- utilidades de color / píxel ----------------

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  // Empaquetado ABGR (little-endian) para escribir de golpe en un Uint32Array.
  function pack(hex, a = 255) {
    const [r, g, b] = rgb(hex);
    return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  /** Mezcla dos colores hex y devuelve el empaquetado. */
  function mixPack(h1, h2, t) {
    const a = rgb(h1), b = rgb(h2);
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
    return ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  }

  /** Lienzo de píxeles: set(x,y,color) y canvas() al final. */
  // FORK (fluidité) : les morceaux de carte (256×256) se peignent dans un tampon réutilisé,
  // recopié dans leur canvas par putImageData : 256 Ko de moins à allouer (et à ramasser) chacun.
  // Deux emplacements : 'a' pour peindre d'un coup, 'b' pour peindre par bandes (paintSteps),
  // qui peut être interrompu par un 'a' sans que l'un écrase l'autre.
  const slots = { a: {}, b: {} };
  function Pix(w, h, slot = null) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    let img;
    const S = slot && slots[slot];
    if (S) {
      if (!S.img || S.w !== w || S.h !== h) { S.img = c.createImageData(w, h); S.w = w; S.h = h; }
      img = S.img;
    } else img = c.createImageData(w, h);
    const buf = new Uint32Array(img.data.buffer);
    if (S) buf.fill(0);
    return {
      w, h,
      set(x, y, col) { if (x >= 0 && y >= 0 && x < w && y < h) buf[y * w + x] = col; },
      get(x, y) { return buf[y * w + x]; },
      canvas() { c.putImageData(img, 0, 0); return cv; }
    };
  }

  const H = (x, y, s) => G.U.hash(x, y, s);

  // ---------------- chunk de suelo ----------------

  /**
   * Pinta un chunk de n×n tiles. `at(tx,ty)` devuelve el tipo de terreno
   * global ('floor' | 'wall' | 'liquid'), así el autotiling ve más allá del
   * borde del chunk.
   */
  /**
   * Máscara de tierra del chunk a resolución de píxel (más una fila por
   * arriba para detectar bordes). El ruido se evalúa cada 4 px y se interpola:
   * ~30 veces menos llamadas que evaluarlo píxel a píxel.
   */
  function dirtMask(gx0, gy0, W, field, seed, slot = 'a') {
    const S = 4, gw = W / S + 3;
    // (FORK, fluidité : tampons de l'emplacement réutilisés d'un morceau à l'autre ; le masque est entièrement réécrit.)
    const B = slots[slot];
    if (!B.mask || B.mask.length !== W * (W + 1)) { B.mask = new Uint8Array(W * (W + 1)); B.grid = new Float32Array(gw * gw); }
    const grid = B.grid, mask = B.mask;
    for (let j = 0; j < gw; j++) for (let i = 0; i < gw; i++)
      grid[j * gw + i] = field(gx0 + (i - 1) * S, gy0 + (j - 1) * S);
    // FORK (fluidité) : le grain est le même pour chaque carré de 2×2 px : une rangée calculée
    // une fois pour deux lignes (4 fois moins de hachages).
    const grain = new Float32Array(W), gxh = gx0 >> 1;
    let grainRow = NaN;
    for (let y = -1; y < W; y++) {
      const fy = (y + S) / S, j = Math.floor(fy), v = fy - j;
      const gr = (gy0 + y) >> 1;
      if (gr !== grainRow) { grainRow = gr; for (let x = 0; x < W; x += 2) grain[x] = (H(gxh + (x >> 1), gr, seed + 9) - 0.5) * 0.05; }
      for (let x = 0; x < W; x++) {
        const fx = (x + S) / S, i = Math.floor(fx), u = fx - i;
        const a = grid[j * gw + i], b = grid[j * gw + i + 1];
        const c = grid[(j + 1) * gw + i], d = grid[(j + 1) * gw + i + 1];
        let val = (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
        val += grain[x & ~1];
        mask[(y + 1) * W + x] = val > 0.64 ? 1 : 0;
      }
    }
    // dirtAt(x, y) en coordenadas locales del chunk (y puede ser -1).
    return (x, y) => mask[(y + 1) * W + x] === 1;
  }

  /** Couleurs « empaquetées » d'un biome (mises en cache : FORK, un chunk peut en mêler plusieurs). */
  const packed = new Map();
  function colorsOf(bi) {
    let C = packed.get(bi);
    if (C) return C;
    const B = BIOMES[bi];
    C = {};
    for (const k of ['floor', 'dirt', 'wallTop', 'wallFace', 'flowers', 'grass'])
      C[k] = B[k].map(h => pack(h));
    for (const k of ['speck', 'light', 'wallLight', 'wallEdge', 'wallFaceDark', 'liq', 'liqDeep', 'foam', 'shore'])
      C[k] = pack(B[k]);
    C.liqLight = mixPack(B.liq, B.foam, 0.28);
    packed.set(bi, C);
    return C;
  }

  /** @param bi  índice de bioma, o (FORK) función (tx, ty) -> índice para pintar cada casilla con el suyo */
  /** @param decorAt  (FORK) (tx, ty, bi) -> petit décor à cuire dans l'image, ou null */
  function paintChunk(cx, cy, n, at, dirtField, bi, seed = 0, decorAt = null) {
    const it = paintSteps(cx, cy, n, at, dirtField, bi, seed, decorAt, 'a');
    let r;
    while (!(r = it.next()).done);
    return r.value;
  }
  /**
   * FORK (fluidité) : le même dessin, en plusieurs pas (le masque de terre, puis 4 rangées de
   * cases à la fois, puis les décors) : world.js (prebake) en fait un par moment libre.
   * Renvoie le canvas à la fin.
   */
  function* paintSteps(cx, cy, n, at, dirtField, bi, seed = 0, decorAt = null, slot = 'b') {
    const P = Pix(n * T, n * T, slot);
    const biAt = typeof bi === 'function' ? bi : null;
    const C0 = biAt ? null : colorsOf(bi);

    const tx0 = cx * n, ty0 = cy * n;
    const dirtAt = dirtMask(tx0 * T, ty0 * T, n * T, dirtField, seed, slot);
    yield;

    for (let j = 0; j < n; j++) {
      if (j && j % 4 === 0) yield;
      for (let i = 0; i < n; i++) {
        const tx = tx0 + i, ty = ty0 + j;
        const ox = i * T, oy = j * T;
        const kind = at(tx, ty);
        const C = C0 || colorsOf(biAt(tx, ty));

        // 1) Suelo bajo todo (las esquinas redondeadas de las paredes lo dejan ver).
        paintFloor(P, C, ox, oy, tx, ty, dirtAt, at);

        if (kind === 'wall') paintWall(P, C, ox, oy, tx, ty, at);
        else if (kind === 'liquid') paintLiquid(P, C, ox, oy, tx, ty, at);
      }
    }
    const cv = P.canvas();
    if (decorAt) bakeDecor(cv, cx, cy, n, bi, decorAt);       // FORK : petits décors du biome
    return cv;
  }

  function paintFloor(P, C, ox, oy, tx, ty, dirtAt, at) {
    let dirtCount = 0;
    // FORK (fluidité) : le tono de fond change par carrés de 8 px : calculé une fois par carré.
    let bandRow = NaN, b0 = 0, b1 = 0;
    for (let y = 0; y < T; y++) {
      const by = (ty * T + y) >> 3;
      if (by !== bandRow) { bandRow = by; b0 = H((tx * T) >> 3, by, 11) * 0.7; b1 = H((tx * T + 8) >> 3, by, 11) * 0.7; }
      for (let x = 0; x < T; x++) {
        const gx = tx * T + x, gy = ty * T + y;
        const lx = ox + x, ly = oy + y;           // coordenadas locales del chunk
        const dirt = dirtAt(lx, ly);
        if (dirt) dirtCount++;
        const pal = dirt ? C.dirt : C.floor;
        // Tono por ruido suave + tramado por píxel.
        const band = (x < 8 ? b0 : b1) + H(gx, gy, 12) * 0.5;
        let col = pal[Math.min(pal.length - 1, Math.floor(band * pal.length / 1.2))];
        const r = H(gx, gy, 13);
        if (r < 0.035) col = C.speck;
        else if (r > 0.985) col = C.light;
        // Borde de la tierra: labio oscuro arriba, hierba que la invade abajo.
        if (dirt && !dirtAt(lx, ly - 1)) col = C.speck;
        else if (!dirt && dirtAt(lx, ly - 1) && r < 0.5) col = C.light;
        P.set(ox + x, oy + y, col);
      }
    }
    const dirt = dirtCount > T * T / 2;
    // Sombra de contacto bajo las paredes que hay justo al norte.
    if (at(tx, ty - 1) === 'wall') {
      for (let x = 0; x < T; x++) { P.set(ox + x, oy, C.wallFaceDark); if ((x + ty) % 2) P.set(ox + x, oy + 1, C.speck); }
    }

    // Detalles: matojo, piedrecita o flor.
    const d = H(tx, ty, 14);
    const dx = ox + 3 + Math.floor(H(tx, ty, 15) * 10), dy = oy + 4 + Math.floor(H(tx, ty, 16) * 9);
    if (dirt) {
      if (d < 0.22) { P.set(dx, dy, C.light); P.set(dx + 1, dy, C.light); P.set(dx, dy + 1, C.speck); P.set(dx + 1, dy + 1, C.speck); }
      return;
    }
    if (d < 0.18) {                         // matojo
      P.set(dx, dy, C.light); P.set(dx - 1, dy - 1, C.light); P.set(dx + 1, dy - 1, C.light);
      P.set(dx, dy - 2, C.light); P.set(dx, dy + 1, C.speck);
    } else if (d < 0.26) {                  // flor
      const fc = C.flowers[Math.floor(H(tx, ty, 17) * C.flowers.length)];
      P.set(dx, dy - 1, fc); P.set(dx - 1, dy, fc); P.set(dx + 1, dy, fc); P.set(dx, dy + 1, fc);
      P.set(dx, dy, C.light);
    } else if (d < 0.32) {                  // piedrecita
      P.set(dx, dy, C.light); P.set(dx + 1, dy, C.light); P.set(dx, dy + 1, C.speck); P.set(dx + 1, dy + 1, C.speck);
    }
  }

  function paintWall(P, C, ox, oy, tx, ty, at) {
    const W = (x, y) => at(x, y) === 'wall';
    const n = W(tx, ty - 1), s = W(tx, ty + 1), w = W(tx - 1, ty), e = W(tx + 1, ty);
    const FACE = s ? 0 : 6;                 // filas de cara frontal visibles

    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        // Esquinas redondeadas exteriores: dejan ver el suelo.
        if (!n && !w && x + y < 3) continue;
        if (!n && !e && (T - 1 - x) + y < 3) continue;
        if (!s && !w && x + (T - 1 - y) < 2) continue;
        if (!s && !e && (T - 1 - x) + (T - 1 - y) < 2) continue;

        const gx = tx * T + x, gy = ty * T + y;
        let col;
        if (y >= T - FACE) {
          // Cara frontal: vetas verticales y base oscura.
          const fy = y - (T - FACE);
          col = C.wallFace[(x + (H(gx, 0, 21) < 0.5 ? 0 : 1)) % 3 === 0 ? 1 : 0];
          if (fy === 0) col = C.wallEdge;
          else if (y === T - 1) col = C.wallFaceDark;
          else if (H(gx, gy, 22) < 0.08) col = C.wallFaceDark;
        } else {
          // Cara superior con tramado.
          col = C.wallTop[Math.floor(H(gx >> 1, gy >> 1, 23) * 2.2 + H(gx, gy, 24) * 0.8) % C.wallTop.length];
          if (H(gx, gy, 25) < 0.05) col = C.wallLight;
          // Bordes: luz al norte, contorno oscuro a los lados.
          if (!n && y === 0) col = C.wallEdge;
          else if (!n && y === 1) col = C.wallLight;
          if (!w && x === 0) col = C.wallEdge;
          if (!e && x === T - 1) col = C.wallEdge;
        }
        P.set(ox + x, oy + y, col);
      }
    }
  }

  function paintLiquid(P, C, ox, oy, tx, ty, at) {
    const L = (x, y) => at(x, y) === 'liquid';
    const n = L(tx, ty - 1), s = L(tx, ty + 1), w = L(tx - 1, ty), e = L(tx + 1, ty);
    const nw = L(tx - 1, ty - 1), ne = L(tx + 1, ty - 1), sw = L(tx - 1, ty + 1), se = L(tx + 1, ty + 1);
    const BIG = 99;

    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        // Esquinas exteriores redondeadas: dejan ver el suelo de debajo.
        if (!n && !w && x + y < 3) continue;
        if (!n && !e && (T - 1 - x) + y < 3) continue;
        if (!s && !w && x + (T - 1 - y) < 3) continue;
        if (!s && !e && (T - 1 - x) + (T - 1 - y) < 3) continue;

        // Distancia a la orilla dentro del tile (incluye esquinas interiores).
        let d = Math.min(n ? BIG : y, s ? BIG : T - 1 - y, w ? BIG : x, e ? BIG : T - 1 - x);
        if (n && w && !nw) d = Math.min(d, Math.hypot(x, y) - 0.5);
        if (n && e && !ne) d = Math.min(d, Math.hypot(T - 1 - x, y) - 0.5);
        if (s && w && !sw) d = Math.min(d, Math.hypot(x, T - 1 - y) - 0.5);
        if (s && e && !se) d = Math.min(d, Math.hypot(T - 1 - x, T - 1 - y) - 0.5);

        const gx = tx * T + x, gy = ty * T + y;
        const r = H(gx, gy, 31);
        let col;
        if (d < 1) col = C.shore;                       // labio de tierra
        else if (d < 2) col = C.foam;                   // espuma
        else if (d < 4) col = C.liqLight;               // agua somera
        else if (d < 6) col = r < 0.5 ? C.liq : C.liqLight;
        else col = d < 8 && r < 0.5 ? C.liq : C.liqDeep;
        if (d >= 6 && d < BIG && r < 0.08) col = C.liq;

        // Olas sueltas: rayitas horizontales de 3 px, pocas.
        if (d >= 3 && H(gx >> 2, gy, 33) < 0.045 && (gx & 3) !== 3) col = C.liqLight;
        if (d >= 3 && H(gx, gy, 34) < 0.004) col = C.foam;
        P.set(ox + x, oy + y, col);
      }
    }
  }

  // ---------------- sprites de objetos del escenario ----------------

  // ---------------- FORK : décors des biomes (data/biomes.js : decor, cover) ----------------
  /*
   * Deux sortes :
   *   - les petits décors au ras du sol (fleurs, coquillages, os, nénuphars...) sont CUITS
   *     dans l'image du morceau de carte (paintChunk) : rien de plus à trier ni à dessiner
   *     à chaque image. Chacun tient dans sa case (16 px d'art).
   *   - les décors hauts (buisson, souche, statue Zarbi...) sont des objets du décor comme
   *     les arbres (PAINT plus bas, world.js : PROP), triés par Y avec les Pokémon.
   * Pixel art en lignes de caractères : chaque caractère est une couleur de la palette.
   */
  function rows(R, pal, edge) {
    const o = edge ? 1 : 0, P = Pix(R[0].length + 2 * o, R.length + 2 * o), pk = {};
    for (const k in pal) pk[k] = pack(pal[k]);
    R.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const c = pk[row[x]]; if (c != null) P.set(x + o, y + o, c); } });
    if (edge) outline(P, pack(edge));
    return P.canvas();
  }

  const DECOR = {
    flower: (B, v) => rows(v ? [
      '..a.......',
      '.aya...b..',
      '..a...byb.',
      '..g....b..',
      '..gl..lg..',
      '..g....g..',
      '...g..g...'] : [
      '.a....b...',
      'aya..byb..',
      '.a....b.c.',
      '.g....gcyc',
      '.gl..lg.c.',
      '.g....g.g.',
      '..g..g.lg.',
      '...gg...g.'], { g: B.grass[0], l: B.grass[1], a: B.flowers[0], b: B.flowers[1], c: B.flowers[2], y: '#ffe680' }),
    mushroom: (B, v) => rows([
      '..rrr.....',
      '.rwrrr....',
      'rrrrwrr.rr',
      '.ddddd.rwr',
      '..st...ddd',
      '..st....s.',
      '..st....s.'], v ? { r: '#b0703a', d: '#7a4a22', w: '#f4e6c8', s: '#efe4cc', t: '#c8b89a' }
                                               : { r: '#d8443a', d: '#9a2a24', w: '#fff4e6', s: '#efe4cc', t: '#c8b89a' }, '#2a1a14'),
    glowshroom: (B, v) => rows([
      '..ccc.....',
      '.cwccc..cc',
      'ccccwcc.cw',
      '.ddddd.ddd',
      '..st....s.',
      '..st....s.',
      '..st....s.'], { c: v ? '#c9a6ff' : '#7ef0ff', d: v ? '#8a5ad0' : '#3aa8c8', w: '#f0ffff', s: '#c8d8e8', t: '#8aa0b8' }, '#16304a'),
    pebbles: (B, v) => rows(v ? [
      '...ab...',
      'a.abbc..',
      '..cc..ab',
      '......cc'] : [
      '.ab.....',
      'abbc..a.',
      '.cc..abc',
      '.....cc.'], { a: B.rock[2], b: B.rock[1], c: B.rock[0] }),
    leaves: (B, v) => rows([
      '.a....c.',
      'aab..cc.',
      '.b..b...',
      '...bb.a.'], v ? { a: '#d8a040', b: '#b86a30', c: '#8a9a3a' } : { a: '#c8b050', b: '#9a7a30', c: '#d86a40' }),
    shell: (B, v) => rows(v ? [
      '..kkk.',
      '.kppk.',
      'kprrpk',
      'kprpk.',
      '.kkkk.'] : [
      '..kkk..',
      '.kprpk.',
      'kprprpk',
      'kprprpk',
      '.kkrkk.'], { p: v ? '#f4e0c0' : '#f8d8c8', r: v ? '#c8a070' : '#d89a8a', k: '#7a4a3a' }),
    starfish: (B, v) => rows([
      '...o...',
      '...o...',
      'ooyoyoo',
      '.ooooo.',
      '..odo..',
      '.od.do.',
      '.o...o.'], { o: v ? '#ff6a7a' : '#ff8a5c', d: v ? '#b83a4a' : '#c85a34', y: '#ffd0a0' }),
    bone: (B, v) => rows(v ? [
      'kk....kk',
      'kwk..kwk',
      '.kwkkwk.',
      '..kwgk..',
      '.kwkkgk.',
      'kwk..kgk',
      'kk....kk'] : [
      'kk......kk',
      'kwkkkkkkwk',
      'kwwwwwwwgk',
      'kk......kk'], { w: '#efe8d8', g: '#bfb6a2', k: '#3a3028' }),
    skull: () => rows([
      '.kkkkk.',
      'kwwwwwk',
      'kwkwkwk',
      'kwwwwgk',
      '.kwkwk.',
      '..kkk..'], { w: '#efe8d8', g: '#bfb6a2', k: '#2a201a' }),
    vent: (B, v) => rows([
      '..k.kk..',
      '.kokyok.',
      'kkooyokk',
      '..kkok..'], { k: '#1a1210', o: v ? '#ff5a2a' : '#ff7b3d', y: '#ffd46a' }),
    crystalshard: (B, v) => rows([
      '...a....',
      '..ab..a.',
      '..abc.ab',
      '.aabc.ab',
      '.abbckbc',
      'kkkkkkkk'], v ? { a: '#ffffff', b: '#c8f0ff', c: '#8ad0f0', k: '#5a8ab0' }
                     : { a: B.leaf[3], b: B.leaf[2], c: B.leaf[1], k: B.trunk[0] }),
    reeds: B => rows([
      '.b...b..',
      '.b..bb..',
      '.g..bg.b',
      '.g...g.b',
      'lg..dg.g',
      '.g.l.g.g',
      '.g.g.d.g',
      'dg.g.d.g',
      '.gdg.dgd',
      '..dd..d.'], { g: B.grass[1], d: B.grass[0], l: B.grass[2], b: '#7a5030' }),
    lilypad: (B, v) => rows(v ? [
      '..llll....',
      '.lgggppg..',
      'lgggpypgg.',
      'lgggdppggg',
      '.dgggggggd',
      '..dddddd..'] : [
      '..llll....',
      '.lgggggg..',
      'lggggd.gg.',
      'lgggd..ggg',
      '.dgggggggd',
      '..dddddd..'], { g: '#4f9a3a', d: '#2f6a24', l: '#7cc45a', p: '#ff9ec4', y: '#ffe680' }),
    rubble: (B, v) => rows(v ? [
      '...ab.....',
      '.abbc.....',
      '.ccc..abc.',
      '......ccc.'] : [
      '..ab......',
      '.abbc.ab..',
      'abbbc.bbc.',
      '.ccc..cc.a'], { a: B.rock[2], b: B.rock[1], c: B.rock[0] }),
    manhole: () => rows([
      '..kkkkkk..',
      '.kbababak.',
      'kbabababak',
      '.kbababak.',
      '..kkkkkk..'], { a: '#5a5e66', b: '#7a7e86', k: '#2a2c30' })
  };
  const decorCache = new Map();
  /** Petit décor cuit dans le sol (variante 0 ou 1). */
  function decorSprite(bi, kind, v) {
    const k = bi + '/' + kind + '/' + v;
    let cv = decorCache.get(k);
    if (!cv) { cv = DECOR[kind](BIOMES[bi], v); decorCache.set(k, cv); }
    return cv;
  }

  /**
   * FORK (fluidité) : de quoi préparer d'avance les sprites d'un biome (couleurs, petits décors,
   * objets du décor), une tâche par sprite : world.js (prebake) en fait quelques-unes par image
   * quand il n'a rien d'autre à faire. Sans ça, le premier passage dans un biome les peint tous
   * d'un coup (un à-coup de plusieurs dizaines de ms).
   */
  function warmTasks(bi) {
    const B = BIOMES[bi], D = (B && B.def) || {}, out = [() => colorsOf(bi)];
    for (const k in D.decor || {}) if (DECOR[k]) out.push(() => decorSprite(bi, k, 0), () => decorSprite(bi, k, 1));
    const props = [['tree', 0], ['rock', 0], ['rock', 1], ['grass', 0], ['grass', 1], ['chest', 0]];
    for (const k in D.cover || {}) props.push([k, 0], [k, 1]);
    for (const [t, v] of props) if (PAINT[t]) out.push(() => propSprite(bi, t, v));
    return out;
  }

  /** Cuit les petits décors d'un morceau de carte dans son image (decorAt(tx, ty, bi) -> sorte ou null). */
  function bakeDecor(cv, cx, cy, n, bi, decorAt) {
    const g = cv.getContext('2d');
    const biAt = typeof bi === 'function' ? bi : null;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const tx = cx * n + i, ty = cy * n + j, b = biAt ? biAt(tx, ty) : bi;
      const kind = decorAt(tx, ty, b);
      if (!kind || !DECOR[kind]) continue;
      const img = decorSprite(b, kind, H(tx, ty, 1207) < 0.5 ? 0 : 1);
      const fx = Math.max(0, T - img.width), fy = Math.max(0, T - img.height);
      g.drawImage(img, i * T + Math.floor(H(tx, ty, 1208) * (fx + 1)), j * T + fy - Math.floor(H(tx, ty, 1209) * Math.min(fy, 4) + 0.5));
    }
  }

  const propCache = new Map();          // "bioma/tipo/variante" -> canvas

  function propSprite(bi, type, variant = 0) {
    const k = bi + '/' + type + '/' + variant;
    let cv = propCache.get(k);
    if (!cv) { cv = PAINT[type](BIOMES[bi], variant); propCache.set(k, cv); }
    return cv;
  }

  function disc(P, cx, cy, r, colFn) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= r) { const c = colFn(x, y, d / r); if (c != null) P.set(x, y, c); }
      }
  }

  function outline(P, col) {
    // Contorno de 1 px alrededor de todo lo opaco.
    const marks = [];
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
      if (P.get(x, y) >>> 24) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => {
        const xx = x + a, yy = y + b;
        return xx >= 0 && yy >= 0 && xx < P.w && yy < P.h && (P.get(xx, yy) >>> 24);
      });
      if (near) marks.push([x, y]);
    }
    for (const [x, y] of marks) P.set(x, y, col);
  }

  const PAINT = {
    tree(B) {
      const P = Pix(30, 40);
      const L = B.leaf.map(h => pack(h)), Tr = B.trunk.map(h => pack(h));
      const edge = pack('#14200f');
      if (B.prop === 'crystal') return PAINT.crystal(B);
      if (B.prop === 'dead') return PAINT.deadtree(B);
      for (let y = 26; y < 38; y++) for (let x = 13; x < 18; x++) P.set(x, y, Tr[x === 13 || x === 17 ? 0 : 1]);
      P.set(12, 37, Tr[0]); P.set(18, 37, Tr[0]); P.set(11, 38, Tr[0]); P.set(19, 38, Tr[0]);
      const blobs = [[15, 20, 10], [9, 16, 7], [21, 16, 7], [15, 10, 8], [10, 23, 6], [20, 23, 6]];
      for (const [bx, by, br] of blobs) {
        disc(P, bx, by, br, (x, y, d) => {
          // Luz desde arriba a la izquierda.
          const lit = ((x - bx) * -0.6 + (y - by) * -0.8) / br;
          const idx = lit > 0.45 ? 3 : lit > 0.05 ? 2 : lit > -0.45 ? 1 : 0;
          return (H(x, y, 41) < 0.12 && idx > 0) ? L[idx - 1] : L[idx];
        });
      }
      outline(P, edge);
      return P.canvas();
    },

    crystal(B) {
      const P = Pix(26, 40);
      const L = B.leaf.map(h => pack(h)), D = B.trunk.map(h => pack(h));
      const spires = [[13, 2, 5, 38], [7, 14, 4, 38], [19, 12, 4, 38]];
      for (const [cx, top, half, bot] of spires) {
        for (let y = top; y <= bot; y++) {
          const t = Math.min(1, (y - top) / 8);
          const hw = Math.round(half * t);
          for (let x = cx - hw; x <= cx + hw; x++) {
            const side = x < cx ? (x === cx - hw ? 3 : 2) : x === cx ? 1 : 0;
            P.set(x, y, side >= 2 ? L[side] : y > bot - 4 ? D[1] : L[side]);
          }
        }
      }
      outline(P, D[0]);
      return P.canvas();
    },

    deadtree(B) {
      const P = Pix(28, 40);
      const Tr = B.trunk.map(h => pack(h)), L = B.leaf.map(h => pack(h));
      for (let y = 12; y < 38; y++) for (let x = 12; x < 16; x++) P.set(x, y, Tr[x < 14 ? 0 : 1]);
      const branch = (x0, y0, dx, len) => {
        for (let i = 0; i < len; i++) { P.set(x0 + dx * i, y0 - i, L[1]); P.set(x0 + dx * i, y0 - i + 1, L[0]); }
      };
      branch(12, 20, -1, 9); branch(15, 17, 1, 10); branch(13, 13, -1, 7); branch(14, 12, 1, 6);
      outline(P, pack('#0f0b09'));
      return P.canvas();
    },

    rock(B, variant) {
      const P = Pix(22, 17);
      const R = B.rock.map(h => pack(h));
      const shine = pack('#ffffff');
      // Peñasco achatado: elipse más ancha que alta, base plana.
      for (let y = 2; y <= 15; y++) for (let x = 1; x <= 20; x++) {
        const nx = (x - 10.5) / 9.5, ny = (y - 9.5) / 7;
        const d = nx * nx + ny * ny + (H(x, y, 61) - 0.5) * 0.08;
        if (d > 1) continue;
        const lit = -nx * 0.55 - ny * 0.85 + (H(x, y, 62) - 0.5) * 0.25;
        let c = R[lit > 0.4 ? 2 : lit > -0.15 ? 1 : 0];
        if (y >= 14) c = R[0];
        P.set(x, y, c);
      }
      // Brillo y textura.
      [[6, 5], [7, 5], [6, 6], [8, 4]].forEach(([x, y]) => P.set(x, y, shine));
      [[13, 8], [14, 9], [9, 11], [16, 11], [11, 7]].forEach(([x, y]) => P.set(x, y, R[0]));
      // Grietas en la variante dañada.
      if (variant === 1) {
        const dark = pack('#1b1d22');
        [[9, 4], [10, 5], [10, 6], [11, 7], [10, 8], [12, 8], [13, 9], [8, 9], [7, 10]].forEach(([x, y]) => P.set(x, y, dark));
      }
      outline(P, pack('#17191d'));
      return P.canvas();
    },

    grass(B, variant) {
      // Matojo de hojas en abanico: cada hoja es una curva que se inclina
      // hacia fuera, con la base oscura y la punta clara. La variante 1 es el
      // fotograma "mecido por el viento".
      const P = Pix(20, 17);
      const Gc = B.grass.map(h => pack(h));
      const dark = pack(B.speck);
      const sway = variant === 1 ? 1.2 : 0;
      const blades = 11;
      // Primero las de atrás (más oscuras), luego las de delante.
      for (let pass = 0; pass < 2; pass++) {
        for (let b = pass; b < blades; b += 2) {
          const t = b / (blades - 1);                     // 0 izquierda .. 1 derecha
          const x0 = 3 + t * 13 + (H(b, 7, 52) - 0.5) * 2;
          const hgt = 8 + Math.floor(H(b, 3, 51) * 6) + (Math.abs(t - 0.5) < 0.25 ? 3 : 0);
          const lean = (t - 0.5) * 7 + sway * (0.6 + H(b, 1, 53));
          for (let i = 0; i <= hgt; i++) {
            const k = i / hgt;
            const x = Math.round(x0 + lean * k * k);
            const y = 16 - i;
            let c = k > 0.78 ? Gc[2] : k > 0.25 ? Gc[1] : Gc[0];
            if (pass === 0 && k <= 0.78) c = Gc[0];
            P.set(x, y, c);
            if (i < hgt * 0.45) P.set(x + 1, y, k < 0.15 ? dark : Gc[0]);
          }
        }
      }
      outline(P, pack('#0e1d0c'));
      return P.canvas();
    },

    /** FORK : colonne de pierre (couvert des arènes). variante 1 = colonne brisée. */
    pillar(B, variant) {
      const P = Pix(18, 38);
      const R = B.rock.map(h => pack(h)), W = pack(B.wallFaceDark || '#202228');
      const top = variant === 1 ? 10 : 4;
      for (let y = 32; y <= 37; y++) for (let x = 1; x <= 16; x++) P.set(x, y, R[y === 32 ? 2 : y >= 36 ? 0 : 1]);
      for (let y = top + 3; y <= 31; y++) for (let x = 4; x <= 13; x++) {
        let c = x <= 5 ? R[2] : x >= 12 ? R[0] : R[1];
        if (x === 7 || x === 10) c = R[0];
        if (H(x, y, 71 + variant) < 0.07) c = W;
        P.set(x, y, c);
      }
      if (variant === 1) {
        // Haut cassé en dents de scie.
        for (let x = 4; x <= 13; x++) { const h = top + Math.floor(H(x, 3, 72) * 4); for (let y = h; y < top + 3; y++) P.set(x, y, R[1]); P.set(x, h, R[2]); }
        P.set(15, 31, R[1]); P.set(16, 31, R[0]); P.set(2, 31, R[1]);
      } else {
        for (let y = top; y <= top + 2; y++) for (let x = 2; x <= 15; x++) P.set(x, y, R[y === top ? 2 : 1]);
        for (let x = 3; x <= 14; x++) P.set(x, top - 1, R[2]);
      }
      outline(P, pack('#15161b'));
      return P.canvas();
    },

    // ---------- FORK : décors hauts des biomes (data/biomes.js : cover) ----------

    /** Buisson (ne bloque pas). variante 1 = avec des baies. */
    bush(B, variant) {
      const P = Pix(24, 16), L = B.leaf.map(h => pack(h));
      for (const [bx, by, br] of [[7, 10, 5.5], [16, 10, 5.5], [11.5, 6.5, 5], [4, 12, 3.2], [20, 12, 3.2]]) {
        disc(P, bx, by, br, (x, y) => { const lit = ((x - bx) * -0.6 + (y - by) * -0.8) / br; return L[lit > 0.45 ? 3 : lit > 0.05 ? 2 : lit > -0.45 ? 1 : 0]; });
      }
      if (variant === 1) for (const [x, y] of [[6, 8], [12, 4], [17, 9], [10, 11], [19, 6]]) P.set(x, y, pack(B.flowers[0]));
      outline(P, pack('#14200f'));
      return P.canvas();
    },

    /** Souche. */
    stump(B) {
      return rows([
        '...kkkkkkkk...',
        '..kaaaaaaaak..',
        '.kabbbbbbbbak.',
        '.kabaaaaaabak.',
        '.kabbbbbbbbak.',
        '..kaaaaaaaak..',
        '.ktdtttdttttk.',
        '.ktdtttdttdtk.',
        '.kttdttdttdtk.',
        'kkttdttttdttkk',
        'ktttdttttdtttk',
        'kkkkkkkkkkkkkk'], { a: '#c8a070', b: '#9a7040', t: B.trunk[1], d: B.trunk[0], k: '#2a1a10' });
    },

    /** Pointe (stalagmite, obsidienne, glace) : cône ombré. */
    spike(B, variant, C) {
      const P = Pix(16, 30), R = C.map(h => pack(h));
      const cone = (cx, top, half) => {
        for (let y = top; y <= 28; y++) {
          const hw = Math.max(0, Math.round(half * (y - top) / (28 - top)));
          for (let x = cx - hw; x <= cx + hw; x++) {
            let c = x < cx - hw / 3 ? R[2] : x > cx + hw / 3 ? R[0] : R[1];
            if (H(x, y, 81 + variant) < 0.06) c = R[0];
            P.set(x, y, c);
          }
        }
      };
      cone(8, 1, 6); if (variant !== 2) cone(4, 14, 3); cone(12, 10, 3);
      outline(P, pack('#141218'));
      return P.canvas();
    },
    stalagmite(B, variant) { return PAINT.spike(B, variant, [B.rock[0], B.rock[1], B.rock[2]]); },
    obsidian(B, variant) { return PAINT.spike(B, variant, ['#1e1626', '#3e3050', '#8a7aa8']); },
    icespike(B, variant) { return PAINT.spike(B, variant, ['#5a8ab0', '#9ad8f4', '#f0fcff']); },

    /** Épave de barque échouée. */
    wreck() {
      const P = Pix(34, 22), W = ['#4a3020', '#6b4a2a', '#8a5a32'].map(h => pack(h)), sail = pack('#e8dcc0'), sailD = pack('#b8a888');
      for (let y = 10; y <= 20; y++) {
        const a = 2 + Math.floor((y - 10) * 0.6), b = 31 - Math.floor((y - 10) * 0.6);
        for (let x = a; x <= b; x++) {
          if (y === 11 && x > 12 && x < 18) continue;                // planche cassée
          P.set(x, y, W[y === 10 ? 2 : (y + (x > 16 ? 1 : 0)) % 3 === 0 ? 0 : 1]);
        }
      }
      for (let y = 0; y <= 10; y++) { P.set(17, y, W[0]); P.set(18, y, W[1]); }
      for (let y = 2; y <= 8; y++) for (let x = 19; x <= 19 + (8 - y); x++) P.set(x, y, (x + y) % 5 ? sail : sailD);
      outline(P, pack('#1e140c'));
      return P.canvas();
    },

    /** Réverbère (ville). */
    lamppost() {
      return rows([
        '..kkkkk...',
        '.kyyyyyk..',
        '.kywwwyk..',
        '.kyyyyyk..',
        '..kkkkk...',
        '....ab....', '....ab....', '....ab....', '....ab....', '....ab....', '....ab....', '....ab....',
        '....ab....', '....ab....', '....ab....', '....ab....', '....ab....', '....ab....', '....ab....',
        '....ab....', '....ab....', '....ab....', '....ab....', '....ab....', '....ab....',
        '...aabb...',
        '..aaabbb..',
        '..bbbbbb..'], { y: '#ffe680', w: '#fffbe0', a: '#5a5e68', b: '#3a3e48', k: '#22242a' }, '#15161b');
    },

    /** Caisse en bois (ville). */
    crate() {
      return rows([
        'kkkkkkkkkkkkkk',
        'kaabaaabaaabak',
        'kbkkkkkkkkkkbk',
        'kakaaabaaabkak',
        'kakbkaaaakbkak',
        'kakaabkkbaakak',
        'kakaaakkaaakak',
        'kakaabkkbaakak',
        'kakbkaaaakbkak',
        'kakaaabaaabkak',
        'kbkkkkkkkkkkbk',
        'kaabaaabaaabak',
        'kkkkkkkkkkkkkk'], { a: '#a8743e', b: '#7a5028', k: '#3a2410' });
    },

    /**
     * FORK : entrée de donjon (systems/landmarks.js) : grosse masse de roche grise, entrée noire
     * cerclée au pied. variante 0 = ouverte · 1 = visitée (éboulis dedans).
     */
    cavemouth(B, variant) {
      const W = 88, Hh = 60, P = Pix(W, Hh);
      const Gr = ['#34343c', '#4c4c56', '#686874', '#8a8a96'].map(h => pack(h));
      // La masse : un dôme irrégulier, éclairé d'en haut à gauche.
      for (let y = 3; y < Hh; y++) for (let x = 1; x < W - 1; x++) {
        const nx = (x - (W - 1) / 2) / (W / 2 - 1), ny = (y - Hh + 1) / (Hh - 5);
        if (nx * nx + ny * ny + (H(x >> 1, y >> 1, 171) - 0.5) * 0.14 > 1) continue;
        const lit = -nx * 0.5 - ny * 0.9 + (H(x >> 2, y >> 2, 172) - 0.5) * 0.28 - 0.45;   // (bruit par blocs de 4 px : aplats nets)
        P.set(x, y, Gr[lit > 0.35 ? 3 : lit > -0.05 ? 2 : lit > -0.45 ? 1 : 0]);
      }
      // L'entrée : une arche (demi-disque sur deux montants) au pied, cerclée de sombre.
      const cx = W / 2, hw = 11, top = Hh - 30, ring = pack('#1c1c22');
      const inArch = (x, y, k) => (y >= top + hw && y < Hh && Math.abs(x + 0.5 - cx) <= hw + k) ||
                                  (y < top + hw && Math.hypot(x + 0.5 - cx, y - (top + hw)) <= hw + k);
      const black = pack('#06060a');
      for (let y = top - 3; y < Hh; y++) for (let x = cx - hw - 3; x <= cx + hw + 3; x++) {
        if (inArch(x, y, 0)) P.set(x, y, black);
        else if (inArch(x, y, 1.6)) P.set(x, y, ring);
      }
      if (variant === 1) for (const [x, y, r] of [[cx - 5, Hh - 5, 4.5], [cx + 3, Hh - 4, 4], [cx - 1, Hh - 9, 3.5]]) {
        disc(P, x, y, r, (px, py) => Gr[(px - x) + (py - y) < 0 ? 2 : 1]);
      }
      outline(P, pack('#141418'));
      return P.canvas();
    },

    /** FORK : entrée de tunnel : un puits cerclé de pierres, le haut d'une échelle ; variante 1 = planches. */
    pit(B, variant) {
      const W = 36, Hh = 28, P = Pix(W, Hh), cx = 17.5, cy = 20;
      const S = ['#4c4c56', '#6c6c78', '#8e8e9a'].map(h => pack(h)), black = pack('#06060a');
      const wood = ['#5a3a20', '#8a6238', '#a87c48'].map(h => pack(h));
      for (let y = cy - 8; y <= cy + 7; y++) for (let x = 1; x < W - 1; x++) {
        const nx = (x - cx) / 16.5, ny = (y - cy) / 7.5, d = nx * nx + ny * ny;
        if (d > 1) continue;
        if (d < 0.45) { P.set(x, y, black); continue; }
        P.set(x, y, S[ny < -0.25 ? 2 : H(x >> 2, y >> 1, 181) > 0.5 ? 1 : 0]);
      }
      if (variant === 1) {
        for (let k = 0; k < 3; k++) for (let x = 7; x <= 28; x++) for (let y = 15 + k * 4; y <= 17 + k * 4; y++) P.set(x, y, wood[y === 15 + k * 4 ? 2 : 1]);
      } else {
        for (let y = 1; y <= cy + 2; y++) { P.set(13, y, wood[1]); P.set(14, y, wood[0]); P.set(21, y, wood[1]); P.set(22, y, wood[0]); }
        for (let y = 3; y <= cy; y += 4) for (let x = 15; x <= 20; x++) P.set(x, y, wood[2]);
      }
      outline(P, pack('#141418'));
      return P.canvas();
    },

    /**
     * FORK : œuf d'un nid Pokémon (systems/landmarks.js), taché de la couleur de son type.
     * variante = eggKind(type, stade) : stade 0 intact · 1 fêlé · 2 très fêlé · 3 coquille cassée.
     */
    egg(B, variant) {
      const W = 18, Hh = 22, P = Pix(W, Hh), stage = variant % 4, type = eggTypes()[Math.floor(variant / 4)] || 'normal';
      const spot = G.U.TYPE_COLOR[type] || '#5fbf6a';
      const shell = ['#fffaf0', '#f4e8cc', '#dccaa0'].map(h => pack(h)), sp = [pack(spot), mixPack(spot, '#000000', 0.25)];
      const crack = pack('#4a3420'), inner = pack('#b8a47c');
      const cx = 8.5, cy = 12.5, inEgg = (x, y) => {
        const ny = (y + 0.5 - cy) / 9.5, rx = 7.6 * (1 - 0.2 * Math.max(0, -ny));
        return ((x + 0.5 - cx) / rx) ** 2 + ny * ny <= 1;
      };
      // Le bord dentelé de la coquille cassée (le haut est parti).
      const jag = x => 12 + ((x * 7) % 3) - (x % 2 ? 1 : 0);
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        if (!inEgg(x, y) || (stage === 3 && y < jag(x))) continue;
        const lit = (x + 0.5 - cx) * 0.5 + (y + 0.5 - cy) * 0.6;
        P.set(x, y, shell[lit < -2 ? 0 : lit < 3 ? 1 : 2]);
      }
      if (stage === 3) {
        for (let x = 3; x < 15; x++) { const y = jag(x); if (inEgg(x, y)) P.set(x, y, inner); }
        // Le chapeau de la coquille, tombé à côté.
        for (const [x, y] of [[13, 18], [14, 18], [15, 18], [14, 17], [15, 17], [16, 18], [16, 17]]) P.set(x, y, shell[1]);
        P.set(15, 17, sp[0]);
      } else {
        // Taches du type (les mêmes pour tous les œufs).
        for (const [x, y, r] of [[5.5, 8, 2.6], [11.5, 11.5, 2.1], [6.5, 16, 2.3], [12, 17.5, 1.5]]) disc(P, x, y, r, (px, py) => sp[px > x ? 1 : 0]);
        const lines = [[[4, 10], [6, 12], [5, 14]], [[13, 7], [11, 9], [12, 11], [10, 13]], [[7, 4], [8, 6], [7, 8], [9, 10], [8, 12]]];
        for (let k = 0; k < stage + (stage === 2 ? 1 : 0); k++) {
          const L = lines[k];
          for (let i = 1; i < L.length; i++) {
            const [x0, y0] = L[i - 1], [x1, y1] = L[i], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
            for (let s = 0; s <= n; s++) { const x = Math.round(x0 + (x1 - x0) * s / n), y = Math.round(y0 + (y1 - y0) * s / n); if (inEgg(x, y)) P.set(x, y, crack); }
          }
        }
      }
      outline(P, pack('#3a2a1a'));
      return P.canvas();
    },

    /** FORK : lit de paille d'un nid Pokémon (posé à plat). variante 1 = abandonné (plus pâle). */
    nestbed(B, variant) {
      const W = 60, Hh = 24, P = Pix(W, Hh), cx = 29.5, cy = 11.5;
      const straw = (variant === 1 ? ['#9a8a6a', '#7f705a', '#5e5444'] : ['#d8b468', '#b08a46', '#7c5c2c']).map(h => pack(h));
      const hollow = pack(variant === 1 ? '#4c4236' : '#5a4022');
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        const nx = (x + 0.5 - cx) / 29, ny = (y + 0.5 - cy) / 11.5, d = nx * nx + ny * ny;
        if (d > 1 + (H(x, y, 191) - 0.5) * 0.12) continue;
        const ix = (x + 0.5 - cx) / 18, iy = (y + 0.5 - cy + 1) / 6.5;
        if (ix * ix + iy * iy < 1) { P.set(x, y, hollow); continue; }
        // Brins de paille : des traits obliques, clairs en haut, foncés en bas.
        const band = ((x + y * 2 + Math.floor(H(x >> 2, y, 192) * 3)) % 4);
        P.set(x, y, straw[ny < -0.2 ? (band ? 0 : 1) : ny < 0.45 ? (band ? 1 : 0) : (band ? 2 : 1)]);
      }
      outline(P, pack('#3a2a14'));
      return P.canvas();
    },

    /**
     * FORK : fontaine du salon global (data/plaza.js) : grand bassin de pierre rempli d'eau,
     * une colonne au centre avec sa vasque et le jet d'eau qui retombe.
     */
    fountain() {
      const W = 60, Hh = 50, P = Pix(W, Hh), cx = 29.5;
      const st = ['#5e5a66', '#8a8694', '#b4b0bc', '#d8d4de'].map(h => pack(h));
      const wa = ['#2f6fb8', '#4a92dc', '#7fc0f4', '#d8f2ff'].map(h => pack(h));
      const ell = (x, y, ex, ey, rx, ry) => ((x + 0.5 - ex) / rx) ** 2 + ((y + 0.5 - ey) / ry) ** 2;
      // Le bassin : bord de pierre (avec sa face avant), l'eau dedans.
      for (let y = 26; y < Hh; y++) for (let x = 0; x < W; x++) {
        const o = ell(x, y, cx, 36, 29, 11), face = ell(x, y - 5, cx, 36, 29, 11);
        if (o <= 1) {
          const i = ell(x, y, cx, 36, 24, 8);
          if (i <= 1) P.set(x, y, wa[i < 0.25 ? 2 : (x + y) % 7 === 0 ? 3 : y < 35 ? 0 : 1]);
          else P.set(x, y, st[y < 33 ? 3 : 2]);
        } else if (face <= 1 && y > 36) P.set(x, y, st[(x % 6 === 0) ? 0 : 1]);
      }
      // La colonne, la vasque et son eau.
      for (let y = 14; y < 36; y++) for (let x = 26; x <= 33; x++) P.set(x, y, st[x === 26 ? 3 : x === 33 ? 0 : x < 30 ? 2 : 1]);
      for (let y = 9; y < 18; y++) for (let x = 16; x < 44; x++) {
        const v = ell(x, y, cx, 13, 13, 4.5);
        if (v <= 1) P.set(x, y, ell(x, y, cx, 12, 10, 2.8) <= 1 ? wa[1] : st[y < 13 ? 3 : 1]);
      }
      // Le jet : il monte au centre et retombe des deux côtés dans le bassin.
      for (let y = 1; y < 11; y++) { P.set(29, y, wa[3]); P.set(30, y, wa[2]); }
      for (const s of [-1, 1]) for (let k = 0; k < 9; k++) {
        const x = Math.round(cx + s * (3 + k * 1.6)), y = Math.round(3 + k * k * 0.32);
        P.set(x, y, wa[k % 3 === 0 ? 3 : 2]);
        if (k > 4) P.set(x, y + 1, wa[1]);
      }
      outline(P, pack('#14141c'));
      return P.canvas();
    },

    /** FORK : panneau de bois (les panneaux secrets du salon global : data/plaza.js, decor.layout.signs). */
    sign() {
      return rows([
        'oooooooooooooooooo',
        'olllllllllllllllmo',
        'olmmmmmmmmmmmmmmdo',
        'olmkkkkk.kkkkk.mdo',
        'olmmmmmmmmmmmmmmdo',
        'olmkkk.kkkkkkk.mdo',
        'olmmmmmmmmmmmmmmdo',
        'oddddddddddddddddo',
        'oooooooodooooooooo',
        '.......odo........',
        '.......odo........',
        '.......odo........',
        '.......odo........',
        '......ooooo.......'
      ], { o: '#3a2412', l: '#d0a468', m: '#b98a52', d: '#7a5530', k: '#5a3a20' });
    },

    /** FORK : banc de bois (salon global). */
    bench() {
      return rows([
        '..oooooooooooooooooooooo..',
        '..ommmmmmmmmmmmmmmmmmmmo..',
        '..obbbbbbbbbbbbbbbbbbbbo..',
        '..oooooooooooooooooooooo..',
        '..o.d................d.o..',
        'oooooooooooooooooooooooooo',
        'ommmmmmmmmmmmmmmmmmmmmmmmo',
        'obbbbbbbbbbbbbbbbbbbbbbbbo',
        'oooooooooooooooooooooooooo',
        '..odo................odo..',
        '..odo................odo..',
        '..ooo................ooo..'
      ], { o: '#3a2412', m: '#b98a52', b: '#8a6238', d: '#5a3a20' });
    },

    /** FORK : massif de fleurs (posé à plat) : terre bordée de pierres, fleurs de couleurs. */
    flowerbed(B, variant) {
      const W = 34, Hh = 16, P = Pix(W, Hh), cx = 16.5, cy = 7.5;
      const soil = pack('#5a3a22'), stone = [pack('#9a96a0'), pack('#c8c4cc')], leaf = [pack('#2f7a2c'), pack('#4caa3f')];
      const FL = [['#ff5f6d', '#ffd23f'], ['#ffd23f', '#ffffff'], ['#ff8ad8', '#ffffff'], ['#7fb6ff', '#ffffff']][variant % 4].map(h => pack(h));
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        const v = ((x + 0.5 - cx) / 16.5) ** 2 + ((y + 0.5 - cy) / 7.5) ** 2;
        if (v > 1) continue;
        P.set(x, y, v > 0.7 ? stone[(x + y) % 3 === 0 ? 1 : 0] : soil);
      }
      // Des touffes de feuilles, et une fleur (4 pétales et un cœur) sur chacune.
      for (const [x, y] of [[7, 6], [12, 4], [17, 7], [22, 4], [26, 7], [10, 9], [20, 10], [15, 11]]) {
        P.set(x, y + 1, leaf[0]); P.set(x - 1, y + 1, leaf[1]); P.set(x + 1, y + 1, leaf[1]);
        P.set(x, y - 1, FL[0]); P.set(x - 1, y, FL[0]); P.set(x + 1, y, FL[0]); P.set(x, y, FL[1]);
      }
      outline(P, pack('#2a1c10'));
      return P.canvas();
    },

    /** FORK : sortie du donjon (passage du mur sud) : une flaque de jour au sol, avec une flèche. */
    daylight() {
      const W = 40, Hh = 18, P = Pix(W, Hh);
      const L = [pack('#fff6d8', 230), pack('#f4e2a8', 170), pack('#d8c080', 110)], arrow = pack('#ffd23f');
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        const nx = (x + 0.5 - W / 2) / (W / 2), ny = (y + 0.5 - Hh / 2) / (Hh / 2), d = nx * nx + ny * ny;
        if (d <= 1) P.set(x, y, L[d < 0.3 ? 0 : d < 0.65 ? 1 : 2]);
      }
      // Flèche vers le bas (la sortie).
      for (let k = 0; k < 5; k++) for (let x = 20 - 5 + k; x < 20 + 5 - k; x++) P.set(x, 9 + k, arrow);
      for (let y = 3; y < 9; y++) for (let x = 18; x < 22; x++) P.set(x, y, arrow);
      return P.canvas();
    },

    /** FORK : échelle de sortie du labyrinthe : barreaux de bois, un rond de jour à son pied. */
    ladder() {
      const W = 22, Hh = 42, P = Pix(W, Hh), wood = ['#5a3a20', '#8a6238', '#a87c48'].map(h => pack(h));
      const light = ['#fff1c0', '#e8d090'].map(h => pack(h));
      for (let y = 34; y < Hh; y++) for (let x = 1; x < W - 1; x++) {
        const nx = (x - 10.5) / 10, ny = (y - 38) / 3.8;
        if (nx * nx + ny * ny <= 1) P.set(x, y, light[nx * nx + ny * ny < 0.4 ? 0 : 1]);
      }
      for (let y = 0; y <= 37; y++) { P.set(5, y, wood[1]); P.set(6, y, wood[0]); P.set(15, y, wood[1]); P.set(16, y, wood[0]); }
      for (let y = 3; y <= 35; y += 5) for (let x = 7; x <= 14; x++) P.set(x, y, wood[2]);
      outline(P, pack('#141418'));
      return P.canvas();
    },

    /** Statue Zarbi (ruines) : un œil sur un socle. variante 1 = mousse. */
    statue(B, variant) {
      const P = Pix(18, 32), R = B.rock.map(h => pack(h));
      const S = ['#3e3e4c', '#5a5a6a', '#7a7a8c'].map(h => pack(h)), eye = pack('#f4f4f8'), pupil = pack('#14141c');
      for (let y = 24; y <= 31; y++) for (let x = 2; x <= 15; x++) P.set(x, y, R[y === 24 ? 2 : y >= 30 ? 0 : 1]);
      disc(P, 8.5, 11, 6.5, (x, y) => { const lit = (8.5 - x) * 0.5 + (11 - y) * 0.7; return S[lit > 2 ? 2 : lit > -1.5 ? 1 : 0]; });
      disc(P, 8.5, 11, 3.2, () => eye);
      disc(P, 8.5, 11.5, 1.6, () => pupil);
      for (let y = 17; y <= 23; y++) { P.set(5, y, S[1]); P.set(12, y, S[0]); }
      for (let x = 0; x <= 3; x++) { P.set(2 + x, 3 + x, S[1]); P.set(15 - x, 3 + x, S[0]); }
      if (variant === 1) for (const [x, y] of [[3, 25], [4, 25], [12, 24], [13, 25], [6, 16], [10, 5]]) P.set(x, y, pack('#5f8a3a'));
      outline(P, pack('#121218'));
      return P.canvas();
    },

    // ---------- FORK (02/12/2026) : décors des quartiers du grand salon (data/plaza.js : zones) ----------

    /** Tonneau de bois cerclé de fer (marché). */
    barrel() {
      const P = Pix(14, 17), w = ['#5a3a20', '#8a5a30', '#b07a42', '#d6a060'].map(h => pack(h)), hp = [pack('#3e3e46'), pack('#8a8a96')];
      for (let y = 1; y <= 15; y++) {
        const b = y <= 2 || y >= 14 ? 1 : 0;              // bords arrondis
        for (let x = 1 + b; x <= 12 - b; x++) {
          if (y === 4 || y === 12) P.set(x, y, hp[x < 6 ? 1 : 0]);
          else if (y <= 2) P.set(x, y, w[x > 3 && x < 10 ? 2 : 3]);
          else P.set(x, y, w[x <= 2 + b ? 2 : x >= 11 - b ? 0 : x % 3 === 0 ? 0 : 1]);
        }
      }
      outline(P, pack('#20140a'));
      return P.canvas();
    },

    /** Étal du marché : auvent rayé (variante = couleur), comptoir et marchandises. */
    stall(B, variant) {
      const W = 44, Hh = 38, P = Pix(W, Hh);
      const AW = [['#e8333f', '#f4f0e8'], ['#3a7ae0', '#f4f0e8'], ['#3aa04a', '#f4f0e8'], ['#f0b020', '#f4f0e8']][variant % 4].map(h => pack(h));
      const wood = ['#4a3018', '#8a5a30', '#b07a42'].map(h => pack(h));
      for (let y = 12; y < 24; y++) for (let x = 5; x < W - 5; x++) P.set(x, y, (x + y) % 7 === 0 ? wood[1] : wood[0]);   // fond de l'étal
      for (let y = 8; y < 36; y++) { P.set(3, y, wood[2]); P.set(4, y, wood[1]); P.set(W - 5, y, wood[2]); P.set(W - 4, y, wood[1]); }
      for (let y = 2; y < 12; y++) for (let x = 1; x < W - 1; x++) {
        if (y < 4 && (x < 3 || x > W - 4)) continue;
        P.set(x, y, y === 2 ? pack('#ffffff') : AW[Math.floor((x - 1) / 5) % 2]);
      }
      for (let x = 1; x < W - 1; x++) if ((x - 1) % 5 < 3) P.set(x, 12, AW[Math.floor((x - 1) / 5) % 2]);   // festons
      for (let y = 24; y < 36; y++) for (let x = 2; x < W - 2; x++) P.set(x, y, y === 24 ? wood[2] : y === 25 || x % 6 === 0 ? wood[0] : wood[1]);
      const goods = ['#e8333f', '#ffd23f', '#5fd04a', '#ff8a3d', '#7f5fe0'].map(h => pack(h)), hi = pack('#ffffff');
      for (let i = 0; i < 8; i++) {
        const gx = 6 + i * 4, c = goods[(i + variant) % 5];
        P.set(gx, 22, c); P.set(gx + 1, 22, c); P.set(gx, 23, c); P.set(gx + 1, 23, c); P.set(gx, 22, hi);
        if (i % 2) { P.set(gx, 21, c); P.set(gx + 1, 21, c); }
      }
      outline(P, pack('#1a1008'));
      return P.canvas();
    },

    /** Tente du camp (variante = couleur de la toile), porte ouverte. */
    tent(B, variant) {
      const W = 36, Hh = 31, P = Pix(W, Hh), cx = 17.5;
      const C = [['#e07a2a', '#b85a18', '#ffb060'], ['#3a8ad0', '#2a68a8', '#7fc0f4'], ['#5aa04a', '#3a7a32', '#8ad07a'], ['#c04aa0', '#902a78', '#f08ad0']][variant % 4].map(h => pack(h));
      const dark = pack('#2a1a10'), wood = pack('#6e4424');
      for (let y = 3; y < 29; y++) {
        const hw = (y - 3) * 0.6;
        for (let x = Math.ceil(cx - hw); x <= Math.floor(cx + hw); x++) {
          const dx = x - cx, door = y > 15 && Math.abs(dx) < (y - 15) * 0.42;
          P.set(x, y, door ? dark : y === 28 ? C[1] : dx < -hw + 2 ? C[2] : dx > 0 ? C[1] : C[0]);
        }
      }
      for (let y = 1; y < 4; y++) P.set(17, y, wood); P.set(18, 1, pack('#ffd23f'));   // mât et fanion
      outline(P, pack('#1a1008'));
      return P.canvas();
    },

    /** Feu de camp : pierres, bûches croisées et flammes (3 images, world.js les fait défiler). */
    campfire(B, variant) {
      const P = Pix(18, 19), lg = ['#4a2e18', '#7a4e2a', '#a06a3a'].map(h => pack(h)), st = [pack('#5a5a62'), pack('#9a9aa4')];
      for (let i = 0; i < 10; i++) { P.set(4 + i, 15 - (i >> 2), lg[1]); P.set(4 + i, 16 - (i >> 2), lg[0]); P.set(13 - i, 15 - (i >> 2), lg[2]); P.set(13 - i, 16 - (i >> 2), lg[0]); }
      for (const [x, y] of [[1, 14], [3, 16], [6, 17], [10, 17], [13, 16], [15, 14], [2, 12], [14, 12]]) { P.set(x, y, st[1]); P.set(x + 1, y, st[0]); P.set(x, y + 1, st[0]); P.set(x + 1, y + 1, st[0]); }
      outline(P, pack('#141010'));
      const FR = [
        ['....a....', '...aba...', '..abba...', '..abcba..', '.abccba..', '.abcdcba.', 'abccdccba', 'abcccccba', '.abbbbba.'],
        ['.....a...', '....aba..', '...abba..', '..abcba..', '..abccba.', '.abcdcba.', 'abccdccba', 'abcccccba', '.abbbbba.'],
        ['...a.....', '..aba..a.', '..abba.a.', '.abcbaba.', '.abccbba.', '.abcdcba.', 'abccdccba', 'abcccccba', '.abbbbba.']
      ][variant % 3];
      const F = { a: pack('#ff4a1a'), b: pack('#ffa020'), c: pack('#ffe060'), d: pack('#fffbe0') };
      FR.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (F[row[x]]) P.set(4 + x, 3 + y, F[row[x]]); });
      return P.canvas();
    },

    /** Rondin couché (on s'assoit dessus au camp, il traîne au bord du lac). */
    log() {
      const P = Pix(29, 12), b = ['#4a2e18', '#6e4424', '#8e5a30', '#a8703c'].map(h => pack(h)), ring = ['#c89a5a', '#e0b878', '#8a5a30'].map(h => pack(h));
      for (let y = 2; y <= 9; y++) for (let x = 2; x <= 23; x++) P.set(x, y, b[y <= 3 ? 3 : y >= 8 ? 0 : (x * 7 + y * 3) % 11 === 0 ? 0 : y <= 5 ? 2 : 1]);
      for (let y = 2; y <= 9; y++) for (let x = 21; x <= 27; x++) {
        const v = ((x + 0.5 - 24) / 3.2) ** 2 + ((y + 0.5 - 6) / 4.2) ** 2;
        if (v <= 1) P.set(x, y, v > 0.7 ? b[1] : v > 0.4 ? ring[1] : v > 0.15 ? ring[0] : ring[2]);
      }
      outline(P, pack('#1a1008'));
      return P.canvas();
    },

    /**
     * Haie taillée (labyrinthe) : le dessus clair et bombé, la face avant plus sombre ; une case de
     * large, sans contour sur les côtés (elles se touchent en murs). Variante 1 / 2 : fleurs roses / blanches.
     */
    hedge(B, variant) {
      const P = Pix(16, 26), top = ['#4f9a3e', '#64b04a', '#7fc85c', '#a0e070'].map(h => pack(h));
      const face = ['#163a1c', '#1f4c24', '#2a6230', '#357436'].map(h => pack(h)), edge = pack('#102614');
      const FL = variant === 1 ? [pack('#ff8ad8'), pack('#ffd0f0')] : [pack('#ffffff'), pack('#ffe9a0')];
      for (let x = 0; x < 16; x++) {
        const bump = H(x >> 1, variant, 2310) < 0.5 ? 1 : 0;             // bord du dessus un peu bosselé
        for (let y = 1 + bump; y < 25; y++) {
          let c;
          if (y < 11) {
            const h = H(x, y, 2311);
            c = top[y < 3 + bump ? 3 : h < 0.2 ? 0 : h > 0.8 ? 3 : y < 6 ? 2 : 1];
            if (y === 10) c = top[0];
          } else {
            const h = H(x, y, 2312);
            c = face[y > 22 ? 0 : (x + (y >> 1)) % 4 === 0 || h < 0.15 ? 1 : h > 0.85 ? 3 : 2];
          }
          P.set(x, y, c);
        }
        P.set(x, bump, edge); P.set(x, 25, edge);
      }
      if (variant) for (const [x, y] of [[3, 5], [10, 3], [6, 8], [13, 7], [4, 14], [11, 17]]) { P.set(x, y, FL[0]); P.set(x + 1, y, FL[1]); }
      return P.canvas();
    },

    /** Temple de pierre : marches, quatre colonnes, fronton avec une Poké Ball. Variante 1 = en ruine, moussu. */
    temple(B, variant) {
      const W = 68, Hh = 60, P = Pix(W, Hh), ruin = variant === 1;
      const S = ['#6a6672', '#8e8a96', '#b4b0bc', '#d8d4de', '#f0eef4'].map(h => pack(h)), dark = pack('#1a1620');
      const moss = [pack('#4a7a32'), pack('#6a9a42')];
      // marches
      for (let k = 0; k < 3; k++) for (let y = 52 + k * 2; y < 54 + k * 2 + (k === 2 ? 1 : 0); y++) for (let x = 6 - k * 2; x < W - 6 + k * 2; x++) P.set(x, y, S[y === 52 + k * 2 ? 4 : 2]);
      // salle (fond sombre) et colonnes
      for (let y = 22; y < 52; y++) for (let x = 10; x < W - 10; x++) P.set(x, y, pack('#3a3640'));
      for (let y = 30; y < 52; y++) for (let x = 29; x < 39; x++) P.set(x, y, dark);                // porte
      for (const cx of [12, 23, 40, 51]) {
        const broken = ruin && cx === 51;
        for (let y = broken ? 36 : 22; y < 52; y++) for (let x = cx; x < cx + 6; x++) P.set(x, y, S[x === cx ? 4 : x === cx + 5 ? 1 : (x - cx) % 2 ? 3 : 2]);
        for (let x = cx - 1; x < cx + 7; x++) { P.set(x, 51, S[1]); if (!broken) P.set(x, 22, S[3]); }
      }
      // architrave et fronton
      for (let y = 17; y < 22; y++) for (let x = 7; x < W - 7; x++) P.set(x, y, S[y === 17 ? 4 : y === 21 ? 1 : 3]);
      for (let y = 3; y < 17; y++) {
        const hw = (y - 3) * 2.2 + 4;
        for (let x = Math.ceil(W / 2 - hw); x < W / 2 + hw; x++) {
          if (ruin && x > W / 2 + 8 && y < 12) continue;                                          // un coin tombé
          P.set(x, y, S[y === 16 ? 1 : Math.abs(x - W / 2) > hw - 2 ? 4 : 2]);
        }
      }
      disc(P, W / 2 - 0.5, 11, 3.6, (x, y) => (y === 11 ? dark : y < 11 ? pack('#e8333f') : S[4]));     // Poké Ball du fronton
      P.set(33, 11, S[4]); P.set(34, 11, S[4]);
      if (ruin) for (const [x, y] of [[12, 30], [13, 31], [24, 44], [41, 25], [8, 55], [20, 56], [55, 54], [30, 18], [46, 19]]) { P.set(x, y, moss[0]); P.set(x + 1, y, moss[1]); }
      if (ruin) for (const [x, y] of [[54, 55], [57, 55], [56, 54]]) P.set(x, y, S[1]);                // débris
      outline(P, pack('#121018'));
      return P.canvas();
    },

    /** Obélisque gravé de signes Zarbi, pointe dorée. */
    obelisk() {
      const P = Pix(16, 46), S = ['#4a4652', '#6e6a78', '#948f9e', '#bcb8c6'].map(h => pack(h)), gold = [pack('#ffd23f'), pack('#fff3a0')], gl = pack('#2a2632');
      for (let y = 8; y < 40; y++) { const hw = 3 + (y - 8) * 0.06; for (let x = Math.round(8 - hw); x < Math.round(8 + hw); x++) P.set(x, y, S[x < 7 ? 3 : x < 9 ? 2 : 1]); }
      for (let k = 0; k < 5; k++) { P.set(7 - (k > 2 ? 1 : 0), 3 + k, gold[k < 2 ? 1 : 0]); for (let x = 8 - k / 2 - 0.5; x < 8 + k / 2 + 0.5; x++) P.set(Math.round(x), 3 + k, gold[x < 8 ? 1 : 0]); }
      for (const y of [12, 18, 24, 30]) { P.set(7, y, gl); P.set(8, y + 1, gl); P.set(7, y + 2, gl); P.set(9, y + 2, gl); }    // signes
      for (let y = 40; y < 45; y++) for (let x = 2; x < 14; x++) P.set(x, y, S[y === 40 ? 3 : y > 43 ? 0 : 1]);
      outline(P, pack('#121018'));
      return P.canvas();
    },

    /** Arche de pierre en ruine (on passe dessous). */
    arch() {
      const W = 44, Hh = 44, P = Pix(W, Hh), S = ['#5e5a66', '#827e8c', '#a8a4b2', '#ccc8d4'].map(h => pack(h)), moss = pack('#5a8a3a');
      for (const x0 of [3, W - 11]) for (let y = 12; y < 42; y++) for (let x = x0; x < x0 + 8; x++) P.set(x, y, S[(Math.floor(y / 5) + (x > x0 + 3 ? 1 : 0)) % 2 ? 2 : x === x0 ? 3 : 1]);
      for (let y = 2; y < 16; y++) for (let x = 3; x < W - 3; x++) {
        const d = Math.hypot(x + 0.5 - W / 2, (y - 16) * 1.25);
        if (d <= 19 && d >= 12) P.set(x, y, S[d > 17.5 ? 3 : (Math.floor(Math.atan2(y - 16, x - W / 2) * 4) & 1) ? 2 : 1]);
      }
      for (const [x, y] of [[6, 20], [7, 21], [36, 30], [12, 6], [30, 5]]) P.set(x, y, moss);
      outline(P, pack('#121018'));
      return P.canvas();
    },

    /** Champignon géant (forêt) : chapeau rouge à pois blancs. */
    bigmushroom(B, variant) {
      const P = Pix(30, 34), cap = (variant ? ['#7a3ab0', '#a060d8', '#c890f0'] : ['#a81c2a', '#d8333f', '#ff6a70']).map(h => pack(h));
      const stem = ['#c8bca8', '#e8dcc8', '#fff6e8'].map(h => pack(h)), dot = pack('#ffffff');
      for (let y = 17; y < 32; y++) for (let x = 11; x < 19; x++) P.set(x, y, stem[x < 13 ? 2 : x > 16 ? 0 : 1]);
      for (let y = 2; y < 19; y++) for (let x = 1; x < 29; x++) {
        const v = ((x + 0.5 - 15) / 14) ** 2 + ((y + 0.5 - 17) / 15) ** 2;
        if (v > 1 || y > 18) continue;
        P.set(x, y, y === 18 ? cap[0] : cap[(15 - x) * 0.5 + (17 - y) * 0.6 > 6 ? 2 : (15 - x) * 0.5 + (17 - y) * 0.6 > 0 ? 1 : 0]);
      }
      for (const [x, y, r] of [[9, 8, 2], [18, 6, 1.6], [22, 12, 1.8], [13, 13, 1.3], [5, 14, 1.2]]) disc(P, x, y, r, () => dot);
      outline(P, pack('#1a0c10'));
      return P.canvas();
    },

    /** Gros rocher couvert de mousse. */
    boulder(B, variant) {
      const P = Pix(30, 24), R = ['#4e4c56', '#6c6a76', '#8e8c98', '#b0aeba'].map(h => pack(h)), moss = [pack('#4a7a32'), pack('#6a9a42')];
      for (let y = 2; y < 23; y++) for (let x = 1; x < 29; x++) {
        const nx = (x + 0.5 - 15) / 14, ny = (y + 0.5 - 15) / 13;
        if (nx * nx + ny * ny + (H(x >> 1, y >> 1, 2320 + variant) - 0.5) * 0.18 > 1 || y > 22) continue;
        const lit = -nx * 0.6 - ny * 0.9 + (H(x >> 2, y >> 2, 2321) - 0.5) * 0.3;
        P.set(x, y, lit > 0.7 && y < 9 && variant ? moss[(x + y) & 1] : R[lit > 0.55 ? 3 : lit > 0.05 ? 2 : lit > -0.45 ? 1 : 0]);
      }
      outline(P, pack('#121218'));
      return P.canvas();
    },

    /** Barbecue à charbon (coin barbecue) : cuve noire, braises qui rougeoient (variante 1), saucisses. */
    bbq(B, variant) {
      const P = Pix(24, 26), K = ['#1a1a20', '#2e2e38', '#4a4a56'].map(h => pack(h)), legs = pack('#3a3a44');
      const ember = (variant ? ['#ff4a1a', '#ffa020'] : ['#c0300c', '#ff6a1a']).map(h => pack(h)), grill = pack('#9a9aa8');
      const sau = [pack('#a0402a'), pack('#d06a40')], smoke = [pack('#c8c8d0', 180), pack('#e8e8f0', 140)];
      for (let y = 18; y < 25; y++) { P.set(Math.round(5 + (y - 18) / 2), y, legs); P.set(Math.round(18 - (y - 18) / 2), y, legs); P.set(12, y, legs); }
      for (let y = 10; y < 19; y++) for (let x = 2; x < 22; x++) {
        const v = ((x + 0.5 - 12) / 10) ** 2 + ((y + 0.5 - 10) / 8.5) ** 2;
        if (v <= 1) P.set(x, y, K[x < 7 ? 2 : x > 17 ? 0 : 1]);
      }
      for (let x = 3; x < 21; x++) { P.set(x, 10, ember[(x * 7 + variant) % 3 === 0 ? 1 : 0]); P.set(x, 9, (x & 1) ? grill : ember[1]); }
      for (const x0 of [5, 10, 15]) for (let x = x0; x < x0 + 4; x++) { P.set(x, 8, sau[1]); P.set(x, 9, sau[0]); }   // saucisses
      outline(P, pack('#0c0c10'));
      for (const [x, y] of variant ? [[8, 5], [9, 3], [14, 4], [15, 2]] : [[9, 5], [8, 3], [15, 5], [14, 3]]) P.set(x, y, smoke[(x + y) & 1]);   // fumée
      return P.canvas();
    },

    /** Table de pique-nique avec sa nappe à carreaux rouges et blancs et ses bancs. */
    picnic() {
      const W = 40, Hh = 24, P = Pix(W, Hh), wood = ['#5a3a20', '#8a5a30', '#b07a42'].map(h => pack(h));
      const cloth = [pack('#d8333f'), pack('#f4f0e8')];
      for (let y = 4; y < 13; y++) for (let x = 4; x < W - 4; x++) P.set(x, y, cloth[((x >> 2) + (y >> 1)) & 1]);
      for (let x = 4; x < W - 4; x++) P.set(x, 13, wood[1]);
      for (const x of [7, W - 9]) for (let y = 14; y < 21; y++) { P.set(x, y, wood[0]); P.set(x + 1, y, wood[1]); }
      for (const y of [1, 18]) for (let x = 2; x < W - 2; x++) { P.set(x, y, wood[2]); P.set(x, y + 1, wood[0]); }    // les bancs
      for (const [x, y, c] of [[12, 7, '#ffd23f'], [20, 6, '#ffffff'], [27, 8, '#7a4a2a'], [16, 9, '#5fd04a']]) { P.set(x, y, pack(c)); P.set(x + 1, y, pack(c)); }
      outline(P, pack('#1a1008'));
      return P.canvas();
    },

    /** Arbre à baies du verger : variante 0 = baies rouges (Ceriz), 1 = bleues (Oran). */
    berrytree(B, variant) {
      const P = Pix(26, 34), L = ['#1f5a26', '#2f7a32', '#46a040', '#6cc456'].map(h => pack(h)), Tr = ['#4a2e18', '#6e4424'].map(h => pack(h));
      const BE = (variant ? ['#2a5ad0', '#9ac4ff'] : ['#d0283c', '#ff9aa4']).map(h => pack(h));
      for (let y = 22; y < 32; y++) for (let x = 11; x <= 14; x++) P.set(x, y, Tr[x === 11 ? 1 : 0]);
      disc(P, 12.5, 13, 10.5, (x, y) => { const lit = (12.5 - x) * 0.4 + (13 - y) * 0.6; return L[lit > 4 ? 3 : lit > 0 ? 2 : lit > -4 ? 1 : 0]; });
      for (const [x, y] of [[6, 9], [15, 6], [18, 14], [8, 16], [13, 11], [4, 14], [16, 19], [11, 20], [19, 9]]) {
        P.set(x, y, BE[1]); P.set(x + 1, y, BE[0]); P.set(x, y + 1, BE[0]); P.set(x + 1, y + 1, BE[0]);
      }
      outline(P, pack('#14200f'));
      return P.canvas();
    },

    /** Botte de foin en dôme (verger). */
    haystack() {
      const W = 24, Hh = 20, P = Pix(W, Hh), Y = ['#a07a20', '#c89a30', '#e8c050', '#f8e08a'].map(h => pack(h));
      for (let y = 2; y <= 17; y++) for (let x = 1; x < W - 1; x++) {
        const nx = (x + 0.5 - 12) / 10.5, ny = (y + 0.5 - 14) / 12;
        if (nx * nx + ny * ny > 1) continue;
        const lit = -nx * 1.2 - ny;
        let c = lit > 0.9 ? 3 : lit > 0.2 ? 2 : lit > -0.5 ? 1 : 0;
        if ((x * 3 + y * 7) % 9 === 0) c = Math.max(0, c - 1);       // des brins
        P.set(x, y, Y[c]);
      }
      outline(P, pack('#3a2a08'));
      return P.canvas();
    },

    /** Puits de pierre avec son toit, sa corde et son seau. */
    well() {
      const W = 28, Hh = 32, P = Pix(W, Hh);
      const st = ['#5a5a66', '#7e7e8c', '#a4a4b2'].map(h => pack(h)), wood = ['#5a3a20', '#8a5a30'].map(h => pack(h));
      const roof = ['#8a2a20', '#c0402c', '#e06a48'].map(h => pack(h)), water = pack('#2f6fb8');
      for (let y = 17; y < 30; y++) for (let x = 3; x < 25; x++) {
        if (y < 22) {
          const v = ((x + 0.5 - 14) / 11) ** 2 + ((y + 0.5 - 20) / 3) ** 2;
          if (v <= 1) P.set(x, y, ((x + 0.5 - 14) / 8) ** 2 + ((y + 0.5 - 20) / 1.8) ** 2 <= 1 ? water : st[2]);
        } else P.set(x, y, st[(Math.floor(x / 4) + Math.floor(y / 3)) % 2 ? 1 : 0]);
      }
      for (let y = 6; y < 20; y++) { P.set(5, y, wood[1]); P.set(22, y, wood[0]); }
      for (let x = 6; x < 22; x++) P.set(x, 9, wood[0]);
      for (let y = 10; y < 14; y++) P.set(14, y, pack('#d8d0c0'));
      for (let y = 14; y < 17; y++) for (let x = 12; x <= 16; x++) P.set(x, y, wood[y === 14 ? 1 : 0]);
      for (let y = 1; y < 7; y++) { const hw = 4 + y * 2; for (let x = 14 - hw; x < 14 + hw; x++) if (x >= 1 && x < W - 1) P.set(x, y, roof[y < 3 ? 2 : (x + y) % 4 === 0 ? 0 : 1]); }
      outline(P, pack('#141418'));
      return P.canvas();
    },

    /** Statue Poké Ball sur socle (place du monument) : 0 Poké, 1 Super, 2 Hyper, 3 Master Ball. */
    ballstatue(B, variant) {
      const v = variant % 4, P = Pix(18, 30), st = ['#5a5a66', '#8a8a96', '#b4b4c0'].map(h => pack(h));
      const top = [['#e8333f', '#ff7a80'], ['#3a6ad8', '#8ab0ff'], ['#2a2a32', '#4a4a56'], ['#7a3ab0', '#b070e0']][v].map(h => pack(h));
      const white = [pack('#d8d8e4'), pack('#ffffff')], band = pack('#1b1528'), extra = v === 1 ? pack('#e8333f') : v === 2 ? pack('#f0c020') : pack('#ff8ad8');
      for (let y = 19; y < 29; y++) for (let x = 2; x < 16; x++) P.set(x, y, st[y === 19 ? 2 : y > 26 ? 0 : x < 4 ? 2 : x > 13 ? 0 : 1]);
      disc(P, 8.5, 10, 7.5, (x, y) => {
        if (y === 10) return band;
        const up = y < 10, lit = (8.5 - x) * 0.4 + (10 - y) * 0.4 > 1.8;
        if (up && v === 1 && (y === 5 || y === 6) && (x <= 4 || x >= 12)) return extra;                // Super Ball : les ailettes rouges
        if (up && v === 2 && (x === 5 || x === 6 || x === 11 || x === 12)) return extra;                // Hyper Ball : les bandes jaunes
        if (up && v === 3 && ((x === 4 || x === 12) && y === 6)) return extra;                          // Master Ball : les ronds roses
        return up ? top[lit ? 1 : 0] : white[lit ? 1 : 0];
      });
      disc(P, 8.5, 10.5, 2.2, () => band); disc(P, 8.5, 10.5, 1.2, () => white[1]);
      outline(P, pack('#121218'));
      return P.canvas();
    },

    /** Borne de vitesse : socle de métal, colonne aux chevrons lumineux, cristal à éclair (variante 1 = allumée). */
    speedtower(B, variant) {
      const P = Pix(18, 37), on = variant % 2, m = ['#3a3e4a', '#5a6070', '#8a92a4', '#c0c8d8'].map(h => pack(h));
      const gl = (on ? ['#fff6a0', '#ffd23f'] : ['#d8b840', '#a07a20']).map(h => pack(h));
      const cr = (on ? ['#e8fcff', '#9ae6ff', '#3fb4f0'] : ['#bfeaff', '#5fc0e8', '#2a7ab0']).map(h => pack(h));
      for (let y = 29; y <= 35; y++) for (let x = 2; x <= 15; x++) P.set(x, y, m[y === 29 ? 3 : y >= 34 ? 0 : x <= 3 ? 2 : x >= 14 ? 0 : 1]);
      for (let y = 11; y < 29; y++) for (let x = 6; x <= 11; x++) P.set(x, y, m[x === 6 ? 3 : x === 11 ? 0 : x < 9 ? 2 : 1]);
      [14, 19, 24].forEach((y0, k) => {
        const c = gl[(k + on) % 2 === 0 ? 0 : 1];
        P.set(8, y0, c); P.set(9, y0, c); P.set(7, y0 + 1, c); P.set(10, y0 + 1, c); P.set(6, y0 + 2, c); P.set(11, y0 + 2, c);
      });
      for (let y = 1; y <= 11; y++) for (let x = 3; x <= 14; x++) {
        const d = Math.abs(x - 8.5) + Math.abs(y - 6);
        if (d <= 5.5) P.set(x, y, cr[d < 2 ? 0 : x < 9 ? 1 : 2]);
      }
      for (const [x, y] of [[9, 2], [8, 3], [8, 4], [7, 5], [8, 5], [9, 5], [10, 5], [9, 6], [9, 7], [8, 8]]) P.set(x, y, gl[0]);
      outline(P, pack('#141420'));
      if (on) for (const [x, y] of [[1, 6], [16, 6], [8, 0], [9, 0], [2, 2], [15, 2]]) P.set(x, y, gl[0]);   // halo
      return P.canvas();
    },

    // ---------- objetos interactivos ----------

    /** Altar de poder. variante = efecto*2 + (usado ? 1 : 0). */
    altar(B, variant) {
      const P = Pix(18, 27);
      const R = B.rock.map(h => pack(h));
      const eff = variant >> 1, used = variant & 1;
      const ORB = [['#ff5f6d', '#c23a4b', '#ffd3d8'], ['#5fd4ff', '#2a8fd0', '#d8f6ff'],
                   ['#ff8ad8', '#b03d84', '#ffe0f4'], ['#ffd23f', '#c08a10', '#fff3b0']][eff];
      const O = (used ? ['#6b7380', '#4a505c', '#9aa2ae'] : ORB).map(h => pack(h));
      // Escalones, columna y losa.
      for (let y = 21; y <= 25; y++) for (let x = 1; x <= 16; x++) P.set(x, y, R[y === 21 ? 2 : y >= 24 ? 0 : 1]);
      for (let y = 12; y <= 20; y++) for (let x = 5; x <= 12; x++) P.set(x, y, R[x === 5 ? 2 : x >= 11 ? 0 : 1]);
      for (let y = 10; y <= 11; y++) for (let x = 3; x <= 14; x++) P.set(x, y, R[y === 10 ? 2 : 1]);
      // Runas de su color en la columna.
      [[7, 14], [8, 15], [10, 14], [9, 17], [7, 18], [10, 18]].forEach(([x, y]) => P.set(x, y, O[1]));
      // Orbe.
      disc(P, 8.5, 5.5, 4.2, (x, y, d) => {
        const lit = (8.5 - x) * 0.5 + (5.5 - y) * 0.7;
        return lit > 1.6 ? O[2] : d > 0.75 ? O[1] : O[0];
      });
      outline(P, pack('#120e1a'));
      return P.canvas();
    },

    /** Manantial curativo. variante 1 = agotado. */
    spring(B, variant) {
      const P = Pix(34, 16);
      const R = B.rock.map(h => pack(h));
      const W = (variant ? ['#2f5f68', '#3a6f7a', '#4f8a92'] : ['#2ba8b8', '#5fe8d8', '#b8fff4']).map(h => pack(h));
      for (let y = 0; y < 16; y++) for (let x = 0; x < 34; x++) {
        const nx = (x - 16.5) / 16.5, ny = (y - 8) / 7.5;
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        if (d > 0.62) { P.set(x, y, R[(H(x, y, 71) < 0.5 ? 1 : 0) + (ny < -0.2 ? 1 : 0)]); continue; }
        const wave = Math.sin(x * 0.7 + y * 1.3) > 0.6;
        P.set(x, y, d < 0.18 ? W[2] : wave ? W[2] : d < 0.4 ? W[1] : W[0]);
      }
      if (!variant) [[10, 6], [11, 5], [22, 9], [23, 8], [16, 11]].forEach(([x, y]) => P.set(x, y, pack('#ffffff')));
      outline(P, pack('#14161c'));
      return P.canvas();
    },

    /** Cofre grande con candado. */
    bigchest() {
      const P = Pix(24, 20);
      const wood = pack('#6b3a1e'), woodL = pack('#8e5329'), woodD = pack('#432210');
      const iron = pack('#9aa6b5'), ironD = pack('#5d6773'), gold = pack('#f2c443'), goldD = pack('#b5832a');
      for (let y = 2; y < 19; y++) for (let x = 1; x < 23; x++) {
        let c = y < 8 ? woodL : wood;
        if (y === 8 || y === 9) c = ironD;
        if (x === 1 || x === 22 || y === 18) c = woodD;
        if (x === 5 || x === 6 || x === 17 || x === 18) c = (x === 5 || x === 17) ? iron : ironD;
        if (y === 2 && x > 1 && x < 22) c = iron;
        P.set(x, y, c);
      }
      // Candado.
      for (let x = 10; x <= 13; x++) { P.set(x, 5, iron); }
      P.set(9, 6, iron); P.set(14, 6, iron); P.set(9, 7, iron); P.set(14, 7, iron);
      for (let y = 8; y <= 13; y++) for (let x = 8; x <= 15; x++) P.set(x, y, (x + y) % 4 ? gold : goldD);
      P.set(11, 10, woodD); P.set(12, 10, woodD); P.set(11, 11, woodD); P.set(11, 12, woodD);
      outline(P, pack('#1e0f06'));
      return P.canvas();
    },

    /** Trampa de Mundo Misterioso. variante: 0 veneno · 1 pegajosa · 2 explosiva. */
    trap(B, variant) {
      const P = Pix(14, 14);
      const COL = [['#b45ec4', '#e6a3f0'], ['#8bd94a', '#d2ff9a'], ['#ff7b3d', '#ffd08a']][variant];
      const c = pack(COL[0]), l = pack(COL[1]);
      const base = pack('#2a2238'), baseL = pack('#3b3150');
      for (let y = 1; y < 13; y++) for (let x = 1; x < 13; x++) {
        const edge = x === 1 || y === 1 || x === 12 || y === 12;
        P.set(x, y, edge ? c : (x + y) % 2 ? base : baseL);
      }
      const sym = [
        // veneno: calavera de puntos
        [[5, 4], [6, 4], [7, 4], [8, 4], [4, 5], [9, 5], [4, 6], [6, 6], [7, 6], [9, 6], [5, 7], [8, 7], [5, 8], [6, 8], [7, 8], [8, 8], [5, 9], [8, 9]],
        // pegajosa: gotas
        [[4, 4], [4, 5], [3, 6], [5, 6], [4, 7], [8, 5], [8, 6], [7, 7], [9, 7], [8, 8], [6, 9], [5, 10], [7, 10], [6, 11]],
        // explosiva: mina
        [[6, 3], [7, 3], [5, 4], [8, 4], [4, 5], [9, 5], [4, 6], [6, 6], [7, 6], [9, 6], [4, 7], [6, 7], [7, 7], [9, 7], [4, 8], [9, 8], [5, 9], [8, 9], [6, 10], [7, 10]]
      ][variant];
      for (const [x, y] of sym) P.set(x, y, l);
      outline(P, pack('#0c0812'));
      return P.canvas();
    },

    /** Grieta hacia la arena del legendario. variante = fotograma 0..3. */
    rift(B, variant) {
      const P = Pix(30, 46);
      const glow = pack('#7b3cff'), mid = pack('#b48aff'), core = pack('#140a26'), white = pack('#f2e6ff');
      for (let y = 2; y < 44; y++) {
        const t = (y - 2) / 42;
        const w = Math.sin(t * Math.PI) * 9 + 1;
        const off = Math.round(Math.sin(t * 9 + variant * 1.6) * 2.2 + (H(y, variant, 91) - 0.5) * 2);
        for (let x = -Math.ceil(w) - 2; x <= Math.ceil(w) + 2; x++) {
          const ax = Math.abs(x) / w;
          const px = 15 + x + off;
          if (ax <= 0.45) P.set(px, y, core);
          else if (ax <= 0.75) P.set(px, y, H(px, y, 92 + variant) < 0.15 ? white : mid);
          else if (ax <= 1.15 || H(px, y, 93 + variant) < 0.3) P.set(px, y, glow);
        }
      }
      // Chispas en el centro.
      for (let i = 0; i < 6; i++) P.set(13 + Math.floor(H(i, variant, 94) * 5), 8 + Math.floor(H(i, variant, 95) * 30), white);
      return P.canvas();
    },

    chest() {
      const P = Pix(16, 14);
      const gold = pack('#f2c443'), goldD = pack('#b5832a'), wood = pack('#8a4f2a'), woodD = pack('#5e3418');
      const lid = pack('#c4662e');
      for (let y = 2; y < 13; y++) for (let x = 1; x < 15; x++) {
        let c = y < 6 ? lid : wood;
        if (y === 6) c = goldD;
        if (x === 1 || x === 14) c = woodD;
        if ((x === 4 || x === 11) && y > 1) c = y < 6 ? gold : goldD;
        if (y === 12) c = woodD;
        P.set(x, y, c);
      }
      for (let x = 6; x < 10; x++) for (let y = 5; y < 9; y++) P.set(x, y, (x + y) % 3 ? gold : goldD);
      outline(P, pack('#2a160a'));
      return P.canvas();
    }
  };

  function clearProps() { propCache.clear(); }
  // FORK : variante du sprite d'œuf (PAINT.egg) pour un type et un stade (0 intact … 3 cassé).
  let EGG_TYPES = null;
  const eggTypes = () => EGG_TYPES || (EGG_TYPES = Object.keys(G.U.TYPE_COLOR));
  const eggKind = (type, stage) => Math.max(0, eggTypes().indexOf(type)) * 4 + stage;

  /** FORK : d'autres fichiers ajoutent leurs dessins (world/village-art.js : bâtiments et meubles du village). */
  function extend(o) { Object.assign(PAINT, o); }

  return { T, BIOMES, NORMAL, ARENA, ROTATION, ARENA_THEMES, ARENA_TYPES, paintChunk, paintSteps, propSprite, clearProps, warmTasks, eggKind,
           extend, art: { Pix, pack, disc, outline, shade, H },   // FORK : outils de dessin, pour world/village-art.js
           DECOR_KINDS: Object.keys(DECOR),   // FORK : petits décors cuits dans le sol
           /** Índice de bioma de la arena de un tipo. */
           arenaBiome: type => ARENA + Math.max(0, ARENA_TYPES.indexOf(type)) };
})();
