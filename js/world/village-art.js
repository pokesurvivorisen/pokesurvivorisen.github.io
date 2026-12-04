/* ============ village-art.js — le village de la Place, en pixel art (FORK) ============
 * FORK PokéSurvivor ISEN. Valeurs et plan : js/data/village.js ; code : js/systems/village.js.
 *
 * Comme le reste du décor (world/tiles.js : PAINT), tout est peint en code à la résolution de
 * l'art (16 px par case), puis affiché ×G.Sprites.PX sans lissage. Ces dessins s'ajoutent à
 * PAINT (G.Tiles.extend) : ce sont des décors comme les autres (world.js : PROP), triés par Y
 * avec les Pokémon. La variante choisit la couleur (toit, boutique) ou la taille (comptoir).
 *
 *   dehors   maisons (6 toits), Centre Pokémon, Boutique, Salle des CT, Bazar, Café,
 *            clôtures, boîtes aux lettres, jardinières, poubelles, panneau du village,
 *            tables du café
 *   dedans   comptoirs, machine de soin, PC, étagères, vitrines, frigo, plantes, lits,
 *            tables, tabourets, télé, bibliothèque, canapé, vases, coffre
 *   pièces   room(def) : le sol (carrelage, parquet, moquette, dalles tech), le mur du fond
 *            (papier peint, lambris, fenêtres, affiches, horloge...) et le paillasson
 *
 * Un bâtiment fait `w` cases de large (impair : la porte est sur la case du milieu, en bas) ;
 * world.js bloque ses cases au sol (PROP : foot).
 */
G.VillageArt = (() => {
  const { Pix, pack, disc, outline } = G.Tiles.art;
  const K = h => pack(h);
  const INK = K('#1a1420');                              // contour

  // ---------------- outils ----------------

  /** Remplit [x0, x1) × [y0, y1) ; `c` = couleur ou (x, y) -> couleur. */
  function fill(P, x0, y0, x1, y1, c) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = typeof c === 'function' ? c(x, y) : c; if (v != null) P.set(x, y, v); }
  }
  const pal = a => a.map(K);
  /** Rangées de lettres (palette) posées en (x, y) ; '.' = rien. */
  function rows(P, x, y, R, M) { R.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (M[r[i]] != null) P.set(x + i, y + j, M[r[i]]); }); }

  // Toits : [sombre, moyen, clair, reflet]
  const ROOFS = [
    ['#6a1a1c', '#a82c2e', '#d84a44', '#ff8a76'],   // 0 rouge
    ['#1a2e6a', '#2a52a8', '#4480dc', '#8ab8ff'],   // 1 bleu
    ['#174a26', '#26803a', '#40a852', '#86dc84'],   // 2 vert
    ['#6a3210', '#a8561c', '#d8843a', '#ffbe7a'],   // 3 orange
    ['#3e1a5e', '#642c96', '#8e48c8', '#c48af0'],   // 4 violet
    ['#10464e', '#1c727c', '#34a2aa', '#86dede']    // 5 bleu canard
  ].map(pal);
  const WALL = pal(['#b8a888', '#ddd0b2', '#efe6d0', '#fffaf0']);
  const STONE = pal(['#5e5a66', '#86828e', '#aaa6b2', '#cecad6']);
  const WOOD = pal(['#4a2c16', '#6e4424', '#9a6436', '#c08a50']);
  const GLASS = pal(['#24467a', '#3a6ab0', '#6aa4e0', '#c8ecff']);
  const WHITE = pal(['#9a9aac', '#c8c8d6', '#ececf4', '#ffffff']);

  /** Toit en tuiles, vu de face : un trapèze (faîte en haut, avant-toit en bas). */
  function roofTiles(P, y0, y1, top, R, W) {
    for (let y = y0; y < y1; y++) {
      const t = (y - y0) / Math.max(1, y1 - y0 - 1), half = top + (W / 2 - top) * t;
      const xl = Math.round(W / 2 - half), xr = Math.round(W / 2 + half);
      const row = Math.floor((y - y0) / 4), off = row % 2 ? 4 : 0, band = (y - y0) % 4;
      for (let x = xl; x < xr; x++) {
        let c = band === 3 ? 0 : row < 2 ? 2 : 1;
        if ((x + off) % 8 === 0 && band !== 3) c = 0;
        if (band === 0 && (x + off) % 8 > 1 && (x + off) % 8 < 5) c = Math.min(3, c + 1);
        if (x <= xl + 1) c = Math.min(3, c + 1);
        if (x >= xr - 2) c = 0;
        P.set(x, y, R[c]);
      }
    }
    // faîtage
    const xl = Math.round(W / 2 - top) - 1, xr = Math.round(W / 2 + top) + 1;
    fill(P, xl, y0 - 3, xr, y0, (x, y) => R[y === y0 - 3 ? 3 : x === xl || x === xr - 1 ? 1 : 2]);
  }
  /** Toit en tôle nervurée (Centre, Boutique, CT) : bandes verticales et rebord clair. */
  function roofRibs(P, y0, y1, top, R, W) {
    for (let y = y0; y < y1; y++) {
      const t = (y - y0) / Math.max(1, y1 - y0 - 1), half = top + (W / 2 - top) * t;
      const xl = Math.round(W / 2 - half), xr = Math.round(W / 2 + half);
      for (let x = xl; x < xr; x++) {
        const k = Math.round((x - W / 2) / half * (top / 3)) ;   // nervures qui s'écartent vers le bas
        let c = ((x - W / 2) * top / half + 400) % 6 < 1.2 ? 0 : (y - y0) < 3 ? 3 : 1 + (k & 1);
        if (x <= xl + 1) c = 3;
        if (x >= xr - 2) c = 0;
        P.set(x, y, R[Math.min(3, c)]);
      }
    }
    const xl = Math.round(W / 2 - top) - 1, xr = Math.round(W / 2 + top) + 1;
    fill(P, xl, y0 - 3, xr, y0, (x, y) => R[y === y0 - 3 ? 3 : 2]);
  }
  /** Mur de façade en planches (lignes horizontales), plus clair à gauche, ombré à droite. */
  function facade(P, x0, y0, x1, y1, Wc = WALL, step = 5) {
    fill(P, x0, y0, x1, y1, (x, y) => {
      if (y < y0 + 2) return Wc[0];                              // ombre de l'avant-toit
      if (x < x0 + 2) return Wc[3];
      if (x >= x1 - 2) return Wc[0];
      return (y - y0) % step === step - 1 ? Wc[1] : Wc[2];
    });
  }
  /** Soubassement de pierre (en bas de la façade). */
  function plinth(P, x0, y0, x1, y1) {
    fill(P, x0, y0, x1, y1, (x, y) => (y === y0 ? STONE[3] : ((x + (((y - y0) >> 1) & 1) * 3) % 6 === 0 ? STONE[0] : y === y1 - 1 ? STONE[0] : STONE[1 + ((x >> 2) + y) % 2])));
  }
  /** Fenêtre : cadre clair, vitre dégradée avec un reflet, croisillon ; `box` = jardinière fleurie. */
  function win(P, x, y, w, h, box = -1, frame = WHITE) {
    fill(P, x, y, x + w, y + h, frame[2]);
    fill(P, x + 1, y + 1, x + w - 1, y + h - 1, (i, j) => {
      const g = (j - y) / h;
      if ((i - x) + (j - y) === Math.round(w * 0.6) || (i - x) + (j - y) === Math.round(w * 0.6) + 1) return GLASS[3];
      return GLASS[g < 0.35 ? 2 : g < 0.7 ? 1 : 0];
    });
    const mx = x + (w >> 1), my = y + (h >> 1);
    fill(P, mx, y + 1, mx + 1, y + h - 1, frame[3]);
    fill(P, x + 1, my, x + w - 1, my + 1, frame[3]);
    fill(P, x - 1, y + h, x + w + 1, y + h + 1, frame[1]);      // appui
    if (box >= 0) {
      const FL = [['#ff5f8a', '#ffd23f'], ['#ff8a3d', '#ffffff'], ['#c47bff', '#ffd23f'], ['#ff4a4a', '#ffe0f0']][box % 4].map(K);
      fill(P, x - 1, y + h + 1, x + w + 1, y + h + 4, (i, j) => (j === y + h + 3 ? WOOD[0] : WOOD[(i & 1) + 1]));
      for (let i = x; i < x + w; i += 2) { P.set(i, y + h, pack('#3f8a3a')); P.set(i + 1, y + h - 1 + ((i >> 1) & 1), FL[(i >> 1) & 1]); }
    }
  }
  /** Porte en bois à deux panneaux et poignée dorée. */
  function doorWood(P, x, y, w, h, Wd = WOOD) {
    fill(P, x - 1, y - 1, x + w + 1, y + h, Wd[0]);
    fill(P, x, y, x + w, y + h, (i, j) => (i === x ? Wd[3] : i === x + w - 1 ? Wd[0] : ((i - x) % 5 === 4 ? Wd[1] : Wd[2])));
    fill(P, x + 2, y + 3, x + w - 2, y + 8, GLASS[2]);
    P.set(x + 3, y + 4, GLASS[3]);
    fill(P, x + 2, y + 11, x + w - 2, y + 12, Wd[1]);
    P.set(x + w - 3, y + (h >> 1) + 2, pack('#ffd23f')); P.set(x + w - 3, y + (h >> 1) + 3, pack('#b08a10'));
  }
  /** Porte vitrée coulissante (deux battants, cadre métal). */
  function doorGlass(P, x, y, w, h, frame = pal(['#3a3e4a', '#5a6070', '#8a92a4', '#c0c8d8'])) {
    fill(P, x - 1, y - 1, x + w + 1, y + h, frame[0]);
    const mid = x + (w >> 1);
    fill(P, x, y, x + w, y + h, (i, j) => {
      if (i === mid || i === mid - 1) return frame[2];
      const k = (i - x) - (j - y) * 0.5;
      return (k % 9 > 6.5 && k % 9 < 8) ? GLASS[3] : GLASS[(j - y) < h * 0.3 ? 2 : 1];
    });
    fill(P, x, y + h - 2, x + w, y + h, frame[1]);
  }
  /** Enseigne : plaque (couleurs), bord sombre, et une icône dessinée dedans. */
  function plate(P, x, y, w, h, bg, edge, icon) {
    fill(P, x, y, x + w, y + h, edge);
    fill(P, x + 1, y + 1, x + w - 1, y + h - 1, (i, j) => (j === y + 1 ? bg[1] : bg[0]));
    if (icon) icon(x + (w >> 1), y + (h >> 1));
  }
  /** Auvent rayé (deux couleurs) avec festons. */
  function awning(P, x0, y0, x1, h, A, B) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x1; x++) P.set(x, y, y === y0 ? pack('#ffffff') : (Math.floor((x - x0) / 4) % 2 ? B : A));
    for (let x = x0; x < x1; x++) if ((x - x0) % 4 < 3) P.set(x, y0 + h, Math.floor((x - x0) / 4) % 2 ? B : A);
  }
  /** Lanterne murale. */
  function lamp(P, x, y) {
    rows(P, x, y, ['.k.', 'kyk', 'kYk', '.k.'], { k: pack('#2a2a32'), y: pack('#fff6a0'), Y: pack('#ffd23f') });
  }

  // ---------------- icônes des enseignes ----------------

  const ballIcon = (P, cx, cy, r = 5) => disc(P, cx - 0.5, cy - 0.5, r, (x, y, d) => (d > 0.82 ? INK : Math.abs(y - cy + 0.5) < 0.9 ? INK : y < cy ? pack(d < 0.45 && x < cx ? '#ff8a8a' : '#e8333f') : pack('#f4f4f8')));
  function ballCenter(P, cx, cy) { ballIcon(P, cx, cy, 5.5); disc(P, cx - 0.5, cy - 0.5, 1.6, () => INK); P.set(cx - 1, cy - 1, pack('#ffffff')); }
  const ICON = {
    potion: (P, cx, cy) => rows(P, cx - 3, cy - 5, ['..kk..', '..ww..', '.kppk.', 'kpPppk', 'kpPppk', 'kppppk', '.kkkk.'],
      { k: INK, w: pack('#e0e0f0'), p: pack('#a04ae0'), P: pack('#e0b0ff') }),
    disc: (P, cx, cy) => disc(P, cx - 0.5, cy - 0.5, 5, (x, y, d) => (d > 0.85 ? INK : d < 0.3 ? INK : d < 0.45 ? pack('#e6ecff') : (x + y) % 5 === 0 ? pack('#c0d0ff') : pack('#5a72e8'))),
    coin: (P, cx, cy) => {
      disc(P, cx - 0.5, cy - 0.5, 5, (x, y, d) => (d > 0.85 ? pack('#7a5208') : d > 0.65 ? pack('#c08a10') : (x < cx && y < cy) ? pack('#fff3a0') : pack('#ffd23f')));
      rows(P, cx - 2, cy - 2, ['kk.', 'k.k', 'kk.', 'k..'], { k: pack('#8a5a08') });
    },
    cup: (P, cx, cy) => rows(P, cx - 4, cy - 5, ['.s.s....', '..s.s...', 'kkkkkkk.', 'kwwwwwkkk', 'kwBwwwk.k', 'kwwwwwkkk', '.kwwwk...', '..kkk....'],
      { k: INK, w: pack('#ffffff'), B: pack('#d0a070'), s: pack('#c8c8d8') }),
    bed: (P, cx, cy) => rows(P, cx - 4, cy - 3, ['k.......', 'kwwkkkkk', 'kwwrrrrk', 'kkkkkkkk', 'k......k'], { k: INK, w: pack('#ffffff'), r: pack('#e8333f') })
  };

  // ---------------- bâtiments ----------------

  /** Maison (5 cases) : toit de tuiles (variante = couleur), cheminée, deux fenêtres fleuries, porte en bois. */
  function house(B, v) {
    const W = 80, Hh = 78, P = Pix(W, Hh), R = ROOFS[v % ROOFS.length];
    facade(P, 4, 40, W - 4, 72);
    plinth(P, 3, 72, W - 3, 78);
    win(P, 10, 49, 15, 12, v);
    win(P, W - 25, 49, 15, 12, v + 1);
    doorWood(P, 32, 52, 16, 23);
    fill(P, 29, 75, 51, 78, (x, y) => STONE[y === 75 ? 3 : 2]);           // marche
    lamp(P, 51, 52);
    roofTiles(P, 8, 42, 30, R, W);
    // cheminée
    fill(P, 56, 1, 64, 16, (x, y) => (y < 3 ? STONE[3] : y < 4 ? STONE[0] : ((x + ((y >> 1) & 1) * 2) % 4 === 0 || y % 2 === 0) ? pack('#7a3a2a') : pack('#a8543a')));
    fill(P, 0, 40, W, 42, R[0]);                                           // avant-toit
    outline(P, INK);
    return P.canvas();
  }

  /** Centre Pokémon (7 cases) : toit rouge nervuré, grande Poké Ball, portes vitrées doubles. */
  function pkcenter() {
    const W = 112, Hh = 94, P = Pix(W, Hh), R = ROOFS[0];
    facade(P, 4, 46, W - 4, 88, pal(['#b8b0b8', '#dcd6dc', '#f4f0f4', '#ffffff']), 6);
    fill(P, 4, 48, W - 4, 53, (x, y) => (y === 52 ? pack('#8a1e22') : pack('#d8333f')));   // bande rouge
    plinth(P, 3, 88, W - 3, 94);
    win(P, 9, 60, 24, 16);
    win(P, W - 33, 60, 24, 16);
    doorGlass(P, 40, 62, 32, 29);
    fill(P, 36, 91, 76, 94, (x, y) => (y === 91 ? pack('#ffffff') : pack('#d8333f')));      // tapis
    roofRibs(P, 12, 48, 44, R, W);
    fill(P, 0, 46, W, 48, R[0]);
    // grande Poké Ball sur un disque blanc
    disc(P, W / 2 - 0.5, 28.5, 15, (x, y, d) => (d > 0.9 ? INK : pack(d > 0.8 ? '#c8c8d6' : '#ffffff')));
    disc(P, W / 2 - 0.5, 28.5, 11, (x, y, d) => (d > 0.88 ? INK : Math.abs(y - 28.5) < 1.2 ? INK : y < 28.5 ? pack(d < 0.55 && x < W / 2 - 2 ? '#ff7a80' : '#e8333f') : pack(d < 0.5 && x < W / 2 ? '#ffffff' : '#e4e4ee')));
    disc(P, W / 2 - 0.5, 28.5, 3.4, () => INK);
    disc(P, W / 2 - 0.5, 28.5, 2.2, () => pack('#ffffff'));
    lamp(P, 34, 64); lamp(P, 75, 64);
    outline(P, INK);
    return P.canvas();
  }

  /** Boutique (5 cases) : toit bleu nervuré, enseigne à la potion, vitrines garnies. */
  function pkmart() {
    const W = 80, Hh = 84, P = Pix(W, Hh), R = ROOFS[1];
    facade(P, 4, 44, W - 4, 78, pal(['#b0b8c8', '#d4dce8', '#eef2f8', '#ffffff']), 6);
    plinth(P, 3, 78, W - 3, 84);
    plate(P, 14, 46, 52, 11, pal(['#2a52a8', '#4480dc']), INK, (cx, cy) => ICON.potion(P, cx, cy + 1));
    win(P, 8, 60, 14, 13); win(P, W - 22, 60, 14, 13);
    for (const x0 of [9, W - 21]) for (let i = 0; i < 6; i++) { const c = pack(['#ff5f6d', '#ffd23f', '#5fe08a', '#a04ae0', '#4fb4ff', '#ff8a3d'][i]); P.set(x0 + 1 + i * 2, 70, c); P.set(x0 + 1 + i * 2, 69, c); }
    doorGlass(P, 30, 59, 20, 22);
    roofRibs(P, 12, 46, 30, R, W);
    fill(P, 0, 44, W, 46, R[0]);
    outline(P, INK);
    return P.canvas();
  }

  /** Salle des CT (5 cases) : toit violet nervuré, murs gris, enseigne au disque. */
  function ctshop() {
    const W = 80, Hh = 84, P = Pix(W, Hh), R = ROOFS[4];
    facade(P, 4, 44, W - 4, 78, pal(['#8a8aa0', '#b0b0c4', '#cfcfdc', '#ececf4']), 4);
    plinth(P, 3, 78, W - 3, 84);
    plate(P, 22, 46, 36, 13, pal(['#24203a', '#3a3460']), INK, (cx, cy) => ICON.disc(P, cx, cy));
    for (const x of [24, 54]) { P.set(x, 49, pack('#5fe0ff')); P.set(x, 55, pack('#ff5fd0')); }
    win(P, 8, 60, 14, 13, -1, pal(['#3a3e4a', '#5a6070', '#8a92a4', '#c0c8d8']));
    win(P, W - 22, 60, 14, 13, -1, pal(['#3a3e4a', '#5a6070', '#8a92a4', '#c0c8d8']));
    doorGlass(P, 30, 61, 20, 20);
    // néons sous le toit
    for (let x = 6; x < W - 6; x++) if (x % 3) P.set(x, 46 + (x > 20 && x < 60 ? 0 : 1), pack(x % 6 < 3 ? '#5fe0ff' : '#ff5fd0'));
    roofRibs(P, 12, 46, 30, R, W);
    fill(P, 0, 44, W, 46, R[0]);
    outline(P, INK);
    return P.canvas();
  }

  /** Bazar de Miaouss (5 cases) : toit de tuiles doré, murs ocre, auvent rouge, enseigne à la pièce. */
  function bazaar() {
    const W = 80, Hh = 84, P = Pix(W, Hh), R = pal(['#7a4e08', '#b07a10', '#e0a820', '#ffe070']);
    facade(P, 4, 44, W - 4, 78, pal(['#a86a3a', '#c88a52', '#e0a870', '#f4c890']), 5);
    plinth(P, 3, 78, W - 3, 84);
    awning(P, 4, 54, W - 4, 5, pack('#d8333f'), pack('#f4ecd8'));
    plate(P, 26, 44, 28, 10, pal(['#4a2c16', '#6e4424']), INK, (cx, cy) => ICON.coin(P, cx, cy));
    win(P, 8, 62, 14, 11, -1, WOOD); win(P, W - 22, 62, 14, 11, -1, WOOD);
    for (const x0 of [9, W - 21]) { P.set(x0 + 3, 70, pack('#ffd23f')); P.set(x0 + 4, 70, pack('#ffd23f')); P.set(x0 + 8, 69, pack('#5fe0ff')); P.set(x0 + 8, 70, pack('#5fe0ff')); }
    doorWood(P, 32, 61, 16, 20, pal(['#3a1c0e', '#5e3418', '#8a5028', '#b07040']));
    roofTiles(P, 12, 46, 28, R, W);
    fill(P, 0, 44, W, 46, R[0]);
    outline(P, INK);
    return P.canvas();
  }

  /** Café Écrémeuh (5 cases) : toit brun, façade en bois, auvent vert et blanc, enseigne à la tasse. */
  function cafe() {
    const W = 80, Hh = 84, P = Pix(W, Hh), R = pal(['#3a2412', '#5e3a1c', '#86542a', '#b07a48']);
    facade(P, 4, 44, W - 4, 78, pal(['#7a4a26', '#9a6436', '#b88050', '#d8a070']), 4);
    plinth(P, 3, 78, W - 3, 84);
    awning(P, 4, 55, W - 4, 5, pack('#2f8a3e'), pack('#f4f4ec'));
    plate(P, 25, 44, 30, 11, pal(['#f4ecd8', '#ffffff']), INK, (cx, cy) => ICON.cup(P, cx, cy + 1));
    win(P, 8, 63, 14, 11, 0, WOOD); win(P, W - 22, 63, 14, 11, 2, WOOD);
    doorWood(P, 32, 62, 16, 19);
    roofTiles(P, 12, 46, 28, R, W);
    fill(P, 0, 44, W, 46, R[0]);
    outline(P, INK);
    return P.canvas();
  }

  // ---------------- décors du village ----------------

  /** Clôture blanche (une case ; les cases voisines se raccordent). */
  function fence() {
    const P = Pix(16, 18), w = WHITE;
    for (const y of [8, 13]) for (let x = 0; x < 16; x++) { P.set(x, y, w[2]); P.set(x, y + 1, w[0]); }
    for (const x0 of [1, 6, 11]) {
      for (let y = 3; y < 17; y++) for (let x = x0; x < x0 + 3; x++) P.set(x, y, y === 17 - 1 ? w[0] : x === x0 ? w[3] : x === x0 + 2 ? w[1] : w[2]);
      P.set(x0 + 1, 2, w[3]);
      P.set(x0, 2, null); P.set(x0 + 1, 1, INK); P.set(x0, 2, INK); P.set(x0 + 2, 2, INK);
    }
    for (let x = 0; x < 16; x++) P.set(x, 17, w[0]);
    return P.canvas();
  }
  /** Boîte aux lettres rouge sur son poteau (variante = couleur). */
  function mailbox(B, v) {
    const P = Pix(14, 24), c = pal([['#8a1e22', '#d8333f', '#ff7a80'], ['#1a3a8a', '#3a6ad8', '#8ab0ff'], ['#1e5a2e', '#3a9a4a', '#8ad08a']][v % 3]);
    fill(P, 6, 11, 8, 23, (x) => WOOD[x === 6 ? 2 : 1]);
    fill(P, 2, 3, 12, 12, (x, y) => (y === 3 ? c[2] : x === 2 ? c[2] : x === 11 ? c[0] : y === 11 ? c[0] : c[1]));
    fill(P, 3, 2, 11, 3, c[2]);
    fill(P, 4, 6, 10, 7, INK);
    fill(P, 12, 3, 13, 8, pack('#ffd23f')); P.set(12, 3, pack('#ffd23f'));
    outline(P, INK);
    return P.canvas();
  }
  /** Jardinière en bois pleine de fleurs (variante = couleurs). */
  function planter(B, v) {
    const P = Pix(30, 16), F = pal([['#ff5f8a', '#ffd23f', '#ffffff'], ['#c47bff', '#ffffff', '#ff8ad8'], ['#ff8a3d', '#ffd23f', '#ff4a4a']][v % 3]);
    const L = pal(['#2a6a2a', '#3f8a3a', '#5fb04a']);
    fill(P, 2, 9, 28, 15, (x, y) => (y === 9 ? WOOD[3] : y === 14 ? WOOD[0] : x % 6 === 0 ? WOOD[1] : WOOD[2]));
    for (let x = 3; x < 27; x++) for (let y = 3; y < 10; y++) {
      const h = Math.sin(x * 1.7) * 1.5 + 5;
      if (y > 9 - h) P.set(x, y, L[(x + y) % 3]);
    }
    for (const [x, y, k] of [[4, 4, 0], [9, 3, 1], [14, 5, 2], [19, 3, 0], [24, 4, 1], [7, 7, 2], [17, 7, 1], [22, 7, 0], [12, 7, 0]]) {
      P.set(x, y, F[k]); P.set(x + 1, y, F[k]); P.set(x, y + 1, F[k]); P.set(x + 1, y + 1, F[(k + 1) % 3]);
    }
    outline(P, INK);
    return P.canvas();
  }
  /** Poubelle verte à couvercle. */
  function bin() {
    const P = Pix(14, 18), g = pal(['#1e4a2a', '#2e6a3a', '#4a9a5a', '#7ac08a']);
    fill(P, 2, 6, 12, 17, (x, y) => (x === 2 ? g[2] : x === 11 ? g[0] : (x - 2) % 3 === 0 ? g[0] : g[1]));
    fill(P, 1, 3, 13, 6, (x, y) => (y === 3 ? g[3] : y === 5 ? g[0] : g[2]));
    fill(P, 5, 1, 9, 3, g[2]);
    outline(P, INK);
    return P.canvas();
  }
  /** Panneau du village : planche sur deux poteaux, Poké Ball peinte et lignes de « texte ». */
  function vsign() {
    const P = Pix(36, 30);
    fill(P, 5, 16, 8, 29, (x) => WOOD[x === 5 ? 2 : 1]); fill(P, 28, 16, 31, 29, (x) => WOOD[x === 28 ? 2 : 1]);
    fill(P, 1, 2, 35, 19, (x, y) => (y === 2 ? WOOD[3] : y === 18 ? WOOD[0] : x === 1 ? WOOD[3] : x === 34 ? WOOD[0] : (y % 4 === 1 ? WOOD[1] : WOOD[2])));
    ballIcon(P, 9, 10, 5);
    for (const [y, l] of [[7, 16], [10, 12], [13, 14]]) fill(P, 16, y, 16 + l, y + 1, pack('#3a2010'));
    outline(P, INK);
    return P.canvas();
  }
  /** Table de terrasse ronde avec son parasol (variante = couleur du parasol) et deux tabourets. */
  function cafetable(B, v) {
    const P = Pix(34, 40), A = pal([['#2f8a3e', '#f4f4ec'], ['#d8333f', '#f4f4ec'], ['#2a52a8', '#f4f4ec']][v % 3]);
    for (const x0 of [2, 26]) fill(P, x0, 32, x0 + 6, 38, (x, y) => (y === 32 ? WOOD[3] : y === 33 ? WOOD[2] : x === x0 + 1 || x === x0 + 4 ? WOOD[0] : null));
    fill(P, 16, 12, 18, 36, (x) => STONE[x === 16 ? 3 : 1]);                   // mât
    fill(P, 8, 27, 26, 31, (x, y) => (y === 27 ? WHITE[3] : y === 30 ? WHITE[0] : WHITE[2]));   // plateau
    fill(P, 14, 31, 20, 37, (x) => STONE[x === 14 ? 2 : 0]);
    P.set(11, 26, pack('#ffffff')); P.set(12, 26, pack('#d0a070')); P.set(21, 26, pack('#ff8ad8')); P.set(22, 26, pack('#ff8ad8'));
    for (let y = 2; y < 12; y++) {                                              // parasol
      const hw = 3 + (y - 2) * 1.5;
      for (let x = Math.round(17 - hw); x < Math.round(17 + hw); x++) P.set(x, y, A[Math.floor((x - 17 + 40) / 4) % 2]);
    }
    for (let x = 2; x < 32; x++) if ((x - 2) % 4 < 3) P.set(x, 12, A[Math.floor((x - 17 + 40) / 4) % 2]);
    P.set(17, 1, WHITE[3]);
    outline(P, INK);
    return P.canvas();
  }

  // ---------------- meubles (intérieurs) ----------------

  // Comptoirs : variante = largeur en cases × 10 + style (0 Centre, 1 Boutique, 2 bois, 3 tech, 4 marbre).
  const CSTY = [
    { top: ['#e8e8f0', '#ffffff'], face: ['#c0303a', '#e8505a', '#8a1e22'] },
    { top: ['#e8eef8', '#ffffff'], face: ['#2a52a8', '#4480dc', '#1a2e6a'] },
    { top: ['#c08a50', '#e0b078'], face: ['#6e4424', '#9a6436', '#4a2c16'] },
    { top: ['#5a6070', '#8a92a4'], face: ['#24203a', '#3a3460', '#12101e'] },
    { top: ['#f0e8f4', '#ffffff'], face: ['#7a5a8a', '#9a7aaa', '#4a3a5a'] }
  ];
  function counter(B, v) {
    const n = Math.max(1, Math.floor(v / 10)), S = CSTY[v % 10] || CSTY[0], W = n * 16, P = Pix(W, 26);
    const top = pal(S.top), face = pal(S.face);
    fill(P, 0, 4, W, 12, (x, y) => (y === 4 ? top[1] : y === 11 ? face[2] : top[0]));
    fill(P, 0, 12, W, 25, (x, y) => (y === 24 ? face[2] : (x % 16 === 0 || x % 16 === 15) ? face[2] : y === 13 ? face[1] : face[0]));
    for (let x = 4; x < W; x += 16) fill(P, x, 16, x + 8, 21, (i, j) => (j === 16 ? face[1] : face[2]));
    if (v % 10 === 0) for (let x = 6; x < W; x += 32) ballIcon(P, x + 3, 8, 2.5);                    // petites Poké Balls
    if (v % 10 === 3) for (let x = 3; x < W; x += 9) P.set(x, 13, pack(x % 2 ? '#5fe0ff' : '#ff5fd0'));
    outline(P, INK);
    return P.canvas();
  }
  /** Machine de soin : six emplacements de Poké Balls (variante 1 = allumée). */
  function healer(B, v) {
    const P = Pix(32, 34), m = pal(['#5a6070', '#8a92a4', '#c0c8d8', '#eef2f8']);
    fill(P, 2, 10, 30, 32, (x, y) => (x === 2 ? m[3] : x === 29 ? m[0] : y === 31 ? m[0] : y === 10 ? m[3] : m[2]));
    fill(P, 4, 2, 28, 12, (x, y) => (y === 2 ? m[3] : x === 4 ? m[3] : x === 27 ? m[0] : m[1]));
    fill(P, 7, 4, 25, 10, pack(v ? '#9af0ff' : '#2a4a6a'));
    for (let i = 0; i < 6; i++) ballIcon(P, 8 + (i % 3) * 8, 16 + Math.floor(i / 3) * 7, 2.8);
    if (v) for (const [x, y] of [[9, 5], [15, 7], [21, 5], [12, 8], [23, 8]]) P.set(x, y, pack('#ffffff'));
    fill(P, 6, 27, 26, 29, pack(v ? '#5fe08a' : '#3a6a4a'));
    outline(P, INK);
    return P.canvas();
  }
  /** PC : écran bleu, unité centrale, clavier. */
  function pc() {
    const P = Pix(18, 32), m = pal(['#5a6070', '#8a92a4', '#c0c8d8', '#eef2f8']);
    fill(P, 1, 12, 17, 31, (x, y) => (x === 1 ? m[3] : x === 16 ? m[0] : y === 30 ? m[0] : m[2]));
    fill(P, 2, 1, 16, 13, (x, y) => (y === 1 || x === 2 ? m[3] : x === 15 || y === 12 ? m[0] : m[1]));
    fill(P, 4, 3, 14, 10, (x, y) => ((x + y) % 7 === 0 ? pack('#9ae6ff') : pack('#2a72d0')));
    for (let x = 4; x < 14; x += 2) P.set(x, 15, m[0]);
    fill(P, 4, 20, 14, 22, pack('#3a3e4a')); P.set(13, 24, pack('#5fe08a'));
    outline(P, INK);
    return P.canvas();
  }
  // Étagères : variante = marchandise (0 soins, 1 CT, 2 bibelots, 3 livres, 4 gâteaux).
  const GOODS = [
    ['#a04ae0', '#ff5f6d', '#ffd23f', '#5fe08a', '#4fb4ff'],
    ['#5a72e8', '#e8333f', '#3aa04a', '#ffd23f', '#a04ae0', '#ff8a3d'],
    ['#ffd23f', '#5fe0ff', '#ff8ad8', '#c08a10', '#ffffff'],
    ['#a82c2e', '#2a52a8', '#26803a', '#d8843a', '#642c96'],
    ['#ffe0f0', '#ff8ad8', '#ffffff', '#d0a070', '#ff5f6d']
  ];
  // (variante + 10 : gondole basse à deux rayons, pour le milieu d'une boutique : on voit l'allée derrière)
  function shelf(B, v) {
    const low = v >= 10, Hh = low ? 29 : 40, W = 46, P = Pix(W, Hh);
    v %= 10;
    const g = GOODS[v % GOODS.length].map(K);
    fill(P, 1, 2, W - 1, Hh - 1, (x, y) => (x <= 2 ? WOOD[3] : x >= W - 3 ? WOOD[0] : y === 2 ? WOOD[3] : y === Hh - 2 ? WOOD[0] : WOOD[1]));
    for (const y0 of low ? [4, 15] : [4, 15, 26]) {
      fill(P, 3, y0, W - 3, y0 + 9, WOOD[0]);
      fill(P, 3, y0 + 9, W - 3, y0 + 11, (x, y) => (y === y0 + 9 ? WOOD[3] : WOOD[2]));
      for (let i = 0, x = 4; x < W - 6; i++) {
        const c = g[(i * 3 + y0) % g.length];
        if (v % 5 === 1) { disc(P, x + 2.5, y0 + 4.5, 2.8, (a, b, d) => (d < 0.35 ? WHITE[3] : c)); x += 6; }          // disques
        else if (v % 5 === 3) { fill(P, x, y0 + 1 + (i % 3), x + 3, y0 + 9, (a, b) => (b === y0 + 1 + (i % 3) ? WHITE[3] : c)); x += 3; }   // livres
        else if (v % 5 === 4) { fill(P, x, y0 + 4, x + 6, y0 + 9, (a, b) => (b === y0 + 4 ? g[0] : c)); P.set(x + 2, y0 + 3, pack('#e8333f')); x += 8; }   // gâteaux
        else { fill(P, x + 1, y0 + 2, x + 4, y0 + 9, c); P.set(x + 1, y0 + 2, WHITE[3]); fill(P, x + 2, y0 + 1, x + 3, y0 + 2, WHITE[2]); x += 6; }   // flacons
      }
    }
    outline(P, INK);
    return P.canvas();
  }
  /** Vitrine en verre (bazar, café) : objets brillants ou gâteaux (variante). */
  function vitrine(B, v) {
    const W = 32, P = Pix(W, 30), g = GOODS[v ? 4 : 2].map(K);
    fill(P, 1, 20, W - 1, 29, (x, y) => (y === 20 ? WOOD[3] : y === 28 ? WOOD[0] : WOOD[1 + ((x >> 3) & 1)]));
    fill(P, 2, 4, W - 2, 20, (x, y) => (y === 4 || x === 2 || x === W - 3 ? WHITE[3] : (x - y) % 11 === 0 ? GLASS[3] : pack('#bfe4f4')));
    for (let i = 0; i < 4; i++) { const x = 5 + i * 6, c = g[i]; fill(P, x, 12, x + 4, 18, c); P.set(x, 12, WHITE[3]); }
    fill(P, 3, 18, W - 3, 19, WHITE[1]);
    outline(P, INK);
    return P.canvas();
  }
  /** Frigo à boissons (porte vitrée). */
  function fridge() {
    const P = Pix(18, 36), m = pal(['#8a92a4', '#c0c8d8', '#e0e6ee', '#ffffff']);
    fill(P, 1, 1, 17, 35, (x, y) => (x === 1 ? m[3] : x === 16 ? m[0] : y === 34 ? m[0] : m[2]));
    fill(P, 3, 3, 15, 30, pack('#bfe4f4'));
    for (const y of [9, 16, 23]) { fill(P, 3, y, 15, y + 1, m[1]); for (let x = 4; x < 14; x += 3) { const c = pack(['#ff5f6d', '#ffd23f', '#5fe08a', '#4fb4ff'][(x + y) % 4]); P.set(x, y - 1, c); P.set(x, y - 2, c); P.set(x + 1, y - 1, c); } }
    fill(P, 13, 12, 14, 20, m[0]);
    outline(P, INK);
    return P.canvas();
  }
  /** Plante en pot (variante 1 = palmier). */
  function plant(B, v) {
    const P = Pix(20, 32), L = pal(['#1e5a26', '#2f8a3e', '#4ab05a', '#86dc84']);
    fill(P, 5, 22, 15, 31, (x, y) => (y === 22 ? pack('#e08a5a') : x === 5 ? pack('#d8743a') : x === 14 ? pack('#8a3a1a') : pack('#b8541e')));
    const leaf = (x, y) => { const lit = (9.5 - x) * 0.4 + (13 - y) * 0.6; return L[lit > 3 ? 3 : lit > 0 ? 2 : lit > -3 ? 1 : 0]; };
    if (v) {                                             // grande plante : trois touffes en pointe
      disc(P, 6, 16, 5, leaf); disc(P, 13.5, 15, 5, leaf); disc(P, 9.5, 8, 6.5, leaf);
      for (const [x, y] of [[9, 2], [10, 1], [4, 12], [15, 11]]) P.set(x, y, L[3]);
    } else disc(P, 9.5, 13, 8.5, leaf);
    outline(P, INK);
    return P.canvas();
  }
  /** Lit (deux cases de long) : couverture de couleur (variante), oreiller. */
  function bed(B, v) {
    const P = Pix(24, 44), c = pal([['#a82c2e', '#d84a44', '#ff8a76'], ['#2a52a8', '#4480dc', '#8ab8ff'], ['#26803a', '#40a852', '#86dc84'], ['#a8561c', '#d8843a', '#ffbe7a']][v % 4]);
    fill(P, 1, 1, 23, 10, (x, y) => (y === 1 ? WOOD[3] : x === 1 ? WOOD[3] : x === 22 ? WOOD[0] : WOOD[2]));
    fill(P, 2, 10, 22, 42, (x, y) => (y < 18 ? (y === 10 ? WHITE[3] : WHITE[2]) : y === 18 ? c[2] : x === 2 ? c[2] : x === 21 ? c[0] : (y - 18) % 6 === 5 ? c[0] : c[1]));
    fill(P, 5, 11, 19, 17, (x, y) => (y === 16 ? WHITE[1] : WHITE[3]));
    fill(P, 1, 41, 23, 43, WOOD[0]);
    outline(P, INK);
    return P.canvas();
  }
  /** Table en bois (variante 1 = ronde, avec une nappe et une tasse). */
  function table(B, v) {
    const P = Pix(34, 26);
    if (v) {
      for (let y = 3; y < 14; y++) for (let x = 2; x < 32; x++) if (((x - 16.5) / 15) ** 2 + ((y - 8) / 5.5) ** 2 <= 1) P.set(x, y, y > 11 ? WHITE[1] : (x + y) % 2 ? WHITE[3] : WHITE[2]);
      fill(P, 15, 13, 19, 24, (x) => WOOD[x === 15 ? 2 : 0]); fill(P, 11, 23, 23, 25, WOOD[0]);
      ICON.cup(P, 12, 8);
    } else {
      fill(P, 1, 4, 33, 14, (x, y) => (y === 4 ? WOOD[3] : y === 13 ? WOOD[0] : (x % 8 === 0 ? WOOD[1] : WOOD[2])));
      for (const x of [3, 29]) fill(P, x, 14, x + 2, 24, (i) => WOOD[i === x ? 1 : 0]);
      fill(P, 12, 6, 18, 10, WHITE[3]); fill(P, 20, 7, 23, 10, pack('#ff8a3d'));
    }
    outline(P, INK);
    return P.canvas();
  }
  /** Tabouret (ou chaise basse). */
  function stool(B, v) {
    const P = Pix(14, 14), c = pal([['#a82c2e', '#d84a44'], ['#2f8a3e', '#4ab05a'], ['#9a6436', '#c08a50']][v % 3]);
    fill(P, 2, 2, 12, 6, (x, y) => (y === 2 ? c[1] : c[0]));
    for (const x of [3, 9]) fill(P, x, 6, x + 2, 13, (i) => WOOD[i === x ? 2 : 0]);
    outline(P, INK);
    return P.canvas();
  }
  /** Télé sur son meuble (une console branchée). */
  function tv() {
    const P = Pix(30, 30);
    fill(P, 1, 18, 29, 29, (x, y) => (y === 18 ? WOOD[3] : y === 28 ? WOOD[0] : x === 15 ? WOOD[0] : WOOD[2]));
    fill(P, 4, 2, 26, 18, (x, y) => (y === 2 || x === 4 ? pack('#5a5a66') : pack('#2a2a32')));
    fill(P, 6, 4, 24, 15, (x, y) => (y < 7 ? pack('#7ad0ff') : y < 11 ? pack('#5fe08a') : pack('#3a9a4a')));
    disc(P, 18, 6, 1.6, () => pack('#fff6a0'));
    fill(P, 4, 22, 12, 25, pack('#8a8aa0')); fill(P, 18, 22, 26, 25, pack('#c0c0d0'));
    outline(P, INK);
    return P.canvas();
  }
  /** Bibliothèque (deux cases) : trois rayons de livres. */
  const bookcase = B => shelf(B, 3);
  /** Canapé (deux cases) : variante = couleur. */
  function sofa(B, v) {
    const P = Pix(34, 26), c = pal([['#642c96', '#8e48c8', '#c48af0'], ['#a82c2e', '#d84a44', '#ff8a76'], ['#1c727c', '#34a2aa', '#86dede']][v % 3]);
    fill(P, 2, 2, 32, 14, (x, y) => (y === 2 ? c[2] : x === 2 ? c[2] : x === 31 ? c[0] : (x - 2) % 10 === 9 ? c[0] : c[1]));
    fill(P, 1, 12, 33, 22, (x, y) => (y === 12 ? c[2] : y === 21 ? c[0] : x < 5 || x > 28 ? c[0] : c[1]));
    for (const x of [3, 29]) fill(P, x, 22, x + 2, 25, WOOD[0]);
    outline(P, INK);
    return P.canvas();
  }
  /** Vase (bazar) : variante = forme et couleur. */
  function vase(B, v) {
    const P = Pix(14, 22), c = pal([['#2a52a8', '#4480dc', '#8ab8ff'], ['#a8561c', '#d8843a', '#ffbe7a'], ['#26803a', '#40a852', '#86dc84']][v % 3]);
    for (let y = 2; y < 21; y++) {
      const t = (y - 2) / 18, hw = y < 6 ? 2.5 : 2.5 + Math.sin((t - 0.1) * 3.2) * 3.5;
      for (let x = Math.round(7 - hw); x < Math.round(7 + hw); x++) P.set(x, y, c[x < 6 ? 2 : x > 8 ? 0 : 1]);
    }
    fill(P, 3, 2, 11, 3, c[2]);
    for (let x = 3; x < 11; x += 2) P.set(x, 13, pack('#ffd23f'));
    outline(P, INK);
    return P.canvas();
  }
  /** Coffre au trésor (bazar). */
  function treasure() {
    const P = Pix(24, 20), gold = [pack('#ffd23f'), pack('#c08a10')];
    fill(P, 2, 8, 22, 19, (x, y) => (y === 18 ? WOOD[0] : x === 2 || x === 21 ? gold[1] : (x === 7 || x === 16) ? gold[0] : WOOD[2]));
    for (let y = 2; y < 9; y++) for (let x = 2; x < 22; x++) if (((x - 11.5) / 10) ** 2 + ((y - 9) / 7) ** 2 <= 1) P.set(x, y, (x === 7 || x === 16) ? gold[0] : y < 4 ? WOOD[3] : WOOD[1]);
    fill(P, 10, 8, 14, 12, gold[0]); P.set(11, 10, INK); P.set(12, 10, INK);
    for (const [x, y] of [[5, 6], [18, 5], [13, 3]]) P.set(x, y, pack('#fff3a0'));
    outline(P, INK);
    return P.canvas();
  }
  /** Tapis d'entrée / paillasson (plat). */
  function doormat() {
    const P = Pix(16, 12), c = pal(['#8a1e22', '#c0303a', '#e8505a']);
    fill(P, 1, 2, 15, 11, (x, y) => (y === 2 || y === 10 || x === 1 || x === 14 ? c[0] : (x + y) % 3 ? c[1] : c[2]));
    return P.canvas();
  }

  G.Tiles.extend({ house, pkcenter, pkmart, ctshop, bazaar, cafe, fence, mailbox, planter, bin, vsign, cafetable,
                   counter, healer, pc, shelf, vitrine, fridge, plant, bed, table, stool, tv, bookcase, sofa, vase, treasure, doormat,
                   block: () => Pix(1, 1).canvas() });

  // ---------------- pièces ----------------

  // Sols : (x, y) en pixels de l'art -> couleur.
  const FLOORS = {
    // carrelage du Centre Pokémon : grands carreaux crème et blanc, joints gris
    tile: (x, y) => { const a = (x >> 4) + (y >> 4); return (x % 16 === 0 || y % 16 === 0) ? K('#c8c4cc') : (a & 1 ? K('#f4f0ec') : K('#e8e2dc')); },
    // parquet : lames de 16 × 4 décalées
    wood: (x, y) => { const r = y >> 2, off = (r % 3) * 6; return (y % 4 === 3 || (x + off) % 24 === 0) ? K('#8a5a30') : ((x + off) / 24 | 0) % 2 ? K('#c08a50') : K('#b07a42'); },
    // moquette prune avec un motif de losanges
    carpet: (x, y) => ((x + y) % 8 === 0 || (x - y + 800) % 8 === 0) ? K('#5e3a5e') : K('#7a4a7a'),
    // dalles tech gris-bleu avec des lignes lumineuses
    tech: (x, y) => (x % 16 === 0 || y % 16 === 0) ? ((x + y) % 32 < 3 ? K('#5fe0ff') : K('#3a3e4a')) : (((x >> 4) + (y >> 4)) & 1 ? K('#5a6070') : K('#525868')),
    // damier du café : noir et blanc
    check: (x, y) => (((x >> 3) + (y >> 3)) & 1 ? K('#2a2a32') : K('#ece6dc'))
  };
  // Murs : [haut, bas (lambris), plinthe]
  const WALLS = {
    pc:     { paper: ['#f4f0e0', '#e8e0c8'], wain: ['#e8505a', '#c0303a'], base: '#8a1e22' },
    mart:   { paper: ['#e0ecf8', '#c8dcf0'], wain: ['#4480dc', '#2a52a8'], base: '#1a2e6a' },
    ct:     { paper: ['#3a3460', '#2a2648'], wain: ['#5a6070', '#3a3e4a'], base: '#12101e' },
    bazaar: { paper: ['#e0a870', '#c88a52'], wain: ['#7a4a26', '#5e3418'], base: '#3a1c0e' },
    cafe:   { paper: ['#f4e8d0', '#e8d4b0'], wain: ['#9a6436', '#6e4424'], base: '#3a2412' },
    house:  { paper: ['#f0e4c8', '#e4d4b0'], wain: ['#b07a42', '#8a5a30'], base: '#4a2c16' }
  };
  /** Décor du mur du fond (en cases depuis la gauche) : [sorte, x] ; dessinés par-dessus le papier peint. */
  const WALLDECO = {
    window(P, x, y) { win(P, x + 2, y + 6, 28, 14, -1); },
    clock(P, x, y) { disc(P, x + 7.5, y + 10.5, 5.5, (i, j, d) => (d > 0.8 ? INK : pack('#ffffff'))); P.set(x + 7, y + 8, INK); P.set(x + 7, y + 9, INK); P.set(x + 8, y + 10, INK); P.set(x + 9, y + 10, INK); },
    poster(P, x, y) { fill(P, x + 2, y + 4, x + 14, y + 20, pack('#ffffff')); fill(P, x + 3, y + 5, x + 13, y + 14, pack('#7ad0ff')); disc(P, x + 8, y + 9.5, 3, () => pack('#ffd23f')); fill(P, x + 4, y + 16, x + 12, y + 17, INK); outline(P, INK); },
    ball(P, x, y) { ballCenter(P, x + 8, y + 12); },
    disc(P, x, y) { fill(P, x + 1, y + 3, x + 15, y + 19, pack('#24203a')); ICON.disc(P, x + 8, y + 11); },
    coin(P, x, y) { ICON.coin(P, x + 8, y + 12); },
    menu(P, x, y) { fill(P, x + 1, y + 3, x + 31, y + 21, (i, j) => (i === x + 1 || i === x + 30 || j === y + 3 || j === y + 20 ? WOOD[1] : pack('#24302a'))); for (const j of [7, 11, 15]) { fill(P, x + 4, y + j, x + 18, y + j + 1, pack('#f4f4ec')); fill(P, x + 22, y + j, x + 27, y + j + 1, pack('#ffd23f')); } },
    frame(P, x, y) { fill(P, x + 3, y + 5, x + 13, y + 17, WOOD[2]); fill(P, x + 4, y + 6, x + 12, y + 16, pack('#86dc84')); disc(P, x + 8, y + 10, 2, () => pack('#ffd23f')); fill(P, x + 4, y + 13, x + 12, y + 16, pack('#40a852')); },
    shelfwall(P, x, y) { fill(P, x + 1, y + 14, x + 31, y + 16, WOOD[2]); for (let i = 0; i < 5; i++) fill(P, x + 3 + i * 6, y + 9 + (i % 2), x + 7 + i * 6, y + 14, K(['#ffd23f', '#5fe0ff', '#ff8ad8', '#ffffff', '#a04ae0'][i])); }
  };

  /*
   * L'image d'une pièce (data/village.js : ROOMS) : `wall` rangées de mur au-dessus du sol (`w` × `h`
   * cases), puis la rangée du paillasson (noire sauf lui). Tapis (rugs) cuits dans le sol.
   */
  const roomCache = new Map();
  function room(def, key) {
    let cv = roomCache.get(key);
    if (cv) return cv;
    const T = 16, W = def.w * T, wallH = def.wall * T, Hh = wallH + def.h * T + T, P = Pix(W, Hh);
    const Wl = WALLS[def.walls] || WALLS.house, F = FLOORS[def.floor] || FLOORS.wood;
    const paper = pal(Wl.paper), wain = pal(Wl.wain), base = K(Wl.base);
    // mur du fond
    fill(P, 0, 0, W, wallH, (x, y) => {
      if (y < 3) return y === 2 ? paper[1] : K('#2a2026');
      if (y >= wallH - 3) return y === wallH - 1 ? K('#1a1420') : base;
      if (y >= wallH - 12) return y === wallH - 12 ? wain[0] : ((x % 8 === 0) ? wain[1] : wain[0]);
      return (x % 12 < 6) ? paper[0] : paper[1];
    });
    for (const [kind, tx] of def.deco || []) if (WALLDECO[kind]) WALLDECO[kind](P, tx * T, 0);
    // sol
    fill(P, 0, wallH, W, wallH + def.h * T, (x, y) => F(x, y - wallH));
    for (const [rx, ry, rw, rh, col] of def.rugs || []) {
      const c = pal(col || ['#c0303a', '#e8505a', '#ffd23f']);
      fill(P, rx * T + 2, wallH + ry * T + 2, (rx + rw) * T - 2, wallH + (ry + rh) * T - 2, (x, y) => {
        const ex = Math.min(x - rx * T - 2, (rx + rw) * T - 3 - x), ey = Math.min(y - wallH - ry * T - 2, wallH + (ry + rh) * T - 3 - y);
        return Math.min(ex, ey) < 2 ? c[0] : Math.min(ex, ey) === 3 ? c[2] : c[1];
      });
    }
    // ombre en haut du sol (sous le mur) et bords
    fill(P, 0, wallH, W, wallH + 3, (x, y) => (y === wallH ? K('#000000') : null));
    for (let y = wallH; y < wallH + def.h * T; y++) { P.set(0, y, K('#1a1420')); P.set(1, y, K('#3a2e36')); P.set(W - 1, y, K('#1a1420')); P.set(W - 2, y, K('#3a2e36')); }
    for (let x = 0; x < W; x++) { P.set(x, wallH + def.h * T - 1, K('#1a1420')); P.set(x, wallH + def.h * T - 2, K('#3a2e36')); }
    // le paillasson de la sortie, au milieu en bas
    const mx = (def.w >> 1) * T;
    fill(P, mx, wallH + def.h * T - 2, mx + T, Hh, (x, y) => F(x, y - wallH));
    fill(P, mx + 1, wallH + def.h * T + 1, mx + T - 1, Hh - 2, (x, y) => ((x + y) % 3 ? K('#c0303a') : K('#e8505a')));
    cv = P.canvas();
    roomCache.set(key, cv);
    return cv;
  }

  return { room, ICON, ROOFS };
})();
