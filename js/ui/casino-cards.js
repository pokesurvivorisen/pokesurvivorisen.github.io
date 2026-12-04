/* ============ casino-cards.js — Blackjack et Póker du Casino Rocket ============
 * FORK PokéSurvivor ISEN (02/12/2026). Deux jeux de cartes ajoutés au Casino Rocket
 * (js/ui/rocket-casino.js), qui leur prête son terrain de jeu (canvas 720 × 300 logique),
 * ses boutons, la mise et le paiement (attach()). Valeurs : G.ECONOMY.casino.blackjack
 * et .poker ; interrupteur : G.FORK.features.cardGames.
 *
 * Tout est en pixel art, comme les icônes (js/ui/icons.js) : chaque carte est un bitmap
 * 44 × 56 peint pixel par pixel (chiffres 3 × 5, couleurs 7 × 7), mis en cache puis agrandi
 * ×P sans lissage ; la table et la machine sont peintes sur la même grille de P unités.
 * Les figures sont des Pokémon de la Team Rocket, animés dans leur cadre :
 * Valet = Miaouss, Dame = Arbok, Roi = Persian.
 *
 *   Blackjack Rocket : sabot de `decks` jeux ; Miaouss, le croupier, tire jusqu'à 17.
 *                      Doubler sur deux cartes, séparer une paire une fois (As : une carte chacun).
 *   Póker Rocket     : vidéo-poker : 5 cartes, puis `draws` échanges (2 : trois tours en tout) ;
 *                      à chaque échange on touche celles qu'on garde ; gains selon `pays` (mise comprise).
 */
G.CasinoCards = (() => {
  const C = G.ECONOMY.casino;
  const K = '#1b1528';
  const P = 2;                                // un pixel de carte = P unités logiques
  const CW = 44, CH = 56;                     // carte, en pixels
  const W = 720, H = 300;
  const SUITS = ['s', 'h', 'd', 'c'];          // pique, cœur, carreau, trèfle
  const RED = { h: true, d: true };
  const FACE_MON = { 11: 52, 12: 24, 13: 53 }; // Valet Miaouss, Dame Arbok, Roi Persian
  const FLIP = 0.22, SLIDE = 0.28;            // secondes : retourner, glisser du sabot

  // ---------------- dessins (mêmes conventions que icons.js) ----------------
  const SUIT7 = {
    h: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
    d: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
    s: ['...#...', '..###..', '.#####.', '#######', '#######', '...#...', '..###..'],
    c: ['..###..', '..###..', '##.#.##', '#######', '##.#.##', '...#...', '..###..']
  };
  const SUIT5 = {
    h: ['.#.#.', '#####', '#####', '.###.', '..#..'],
    d: ['..#..', '.###.', '#####', '.###.', '..#..'],
    s: ['..#..', '.###.', '#####', '..#..', '.###.'],
    c: ['.###.', '#.#.#', '#####', '..#..', '.###.']
  };
  const DIG = {
    A: ['.#.', '#.#', '###', '#.#', '#.#'], 2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '##.'],
    4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '##.', '..#', '##.'], 6: ['.##', '#..', '###', '#.#', '###'],
    7: ['###', '..#', '.#.', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'], 9: ['###', '#.#', '###', '..#', '##.'],
    1: ['.#', '##', '.#', '.#', '.#'], 0: ['###', '#.#', '#.#', '#.#', '###'],
    J: ['..#', '..#', '..#', '#.#', '.#.'], Q: ['.#.', '#.#', '#.#', '##.', '.##'], K: ['#.#', '##.', '#..', '##.', '#.#']
  };
  const R7 = ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'];
  const CHIP = ['....kkkk....', '..kkwrrwkk..', '.kwrrrrrrwk.', '.krrllllrrk.', 'krrllllllrrk', 'kwrllllllrwk',
                'kwrllllllrwk', 'krrllllllrrk', '.krrllllrrk.', '.kwrrrrrrwk.', '..kkwrrwkk..', '....kkkk....'];
  const CHIP_PAL = [{ r: '#d8283c', l: '#ff8a96' }, { r: '#2c6ad8', l: '#8ab8ff' }, { r: '#d89a18', l: '#ffe066' }];
  // Colonnes et rangées des points (pips) des cartes 2 à 10.
  const L = 11, M = 18, R = 25;
  const PIPS = {
    2: [[M, 5], [M, 44]], 3: [[M, 5], [M, 24], [M, 44]],
    4: [[L, 5], [R, 5], [L, 44], [R, 44]], 5: [[L, 5], [R, 5], [M, 24], [L, 44], [R, 44]],
    6: [[L, 5], [R, 5], [L, 24], [R, 24], [L, 44], [R, 44]],
    7: [[L, 5], [R, 5], [M, 14], [L, 24], [R, 24], [L, 44], [R, 44]],
    8: [[L, 5], [R, 5], [M, 14], [L, 24], [R, 24], [M, 34], [L, 44], [R, 44]],
    9: [[L, 5], [R, 5], [L, 18], [R, 18], [M, 24], [L, 31], [R, 31], [L, 44], [R, 44]],
    10: [[L, 5], [R, 5], [M, 11], [L, 18], [R, 18], [L, 31], [R, 31], [M, 37], [L, 44], [R, 44]]
  };
  const label = r => (r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r));

  const cache = new Map();
  function mk(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }
  const dot = (c, x, y, col) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
  /** Glyphe '#' en (x, y), retourné de 180° si flip, chaque pixel agrandi ×s. */
  function glyph(c, rows, x, y, col, flip = false, s = 1) {
    const h = rows.length, w = rows[0].length;
    c.fillStyle = col;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if ((flip ? rows[h - 1 - j][w - 1 - i] : rows[j][i]) === '#') c.fillRect(x + i * s, y + j * s, s, s);
    }
  }
  const textW = lab => [...lab].reduce((a, ch) => a + DIG[ch][0].length + 1, -1);
  /** Fond de carte : coins coupés en escalier, contour, reflet en haut à gauche, ombre en bas à droite. */
  function blank(c, fill) {
    const cut = (x, y) => Math.min(x, CW - 1 - x) + Math.min(y, CH - 1 - y) < 2;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      if (cut(x, y)) continue;
      const edge = !x || !y || x === CW - 1 || y === CH - 1 || cut(x - 1, y) || cut(x + 1, y) || cut(x, y - 1) || cut(x, y + 1);
      dot(c, x, y, edge ? K : fill(x, y));
    }
  }
  const paper = (x, y) => (x === CW - 2 || y === CH - 2 ? '#d9ccbf' : x === 1 || y === 1 ? '#ffffff' : '#fbf6ec');

  function faceCv(r, s) {
    const key = r + s;
    if (cache.has(key)) return cache.get(key);
    const cv = mk(CW, CH), c = cv.getContext('2d');
    const col = RED[s] ? '#d02a3a' : K, lab = label(r), lw = textW(lab);
    blank(c, paper);
    // index en haut à gauche, et le même retourné en bas à droite
    let x = 3;
    for (const ch of lab) { glyph(c, DIG[ch], x, 3, col); x += DIG[ch][0].length + 1; }
    glyph(c, SUIT5[s], 3, 10, col);
    x = CW - 3 - lw;
    for (const ch of [...lab].reverse()) { glyph(c, DIG[ch], x, CH - 8, col, true); x += DIG[ch][0].length + 1; }
    glyph(c, SUIT5[s], CW - 8, CH - 15, col, true);
    if (r === 1) {
      // As : une grande couleur (×2) et quatre éclats dorés
      glyph(c, SUIT7[s], 15, 21, col, false, 2);
      for (const [dx, dy] of [[21, 15], [21, 40], [10, 28], [33, 28]]) { dot(c, dx, dy, '#ffd23f'); dot(c, dx + 1, dy, '#e0a020'); }
    } else if (r <= 10) {
      for (const [px, py] of PIPS[r]) glyph(c, SUIT7[s], px, py, col, py > 24);
    } else {
      // Figure : un cadre teinté ; le Pokémon y est dessiné (animé) par drawCard()
      const tint = RED[s] ? '#ffe3e6' : '#e2e6fb', floor = RED[s] ? '#f4b8c0' : '#b8c2f0';
      for (let y = 9; y <= 46; y++) for (let xx = 10; xx <= 33; xx++) {
        const edge = y === 9 || y === 46 || xx === 10 || xx === 33;
        dot(c, xx, y, edge ? col : y >= 40 ? floor : (xx + y) % 4 === 0 ? '#ffffff' : tint);
      }
      for (let xx = 12; xx <= 31; xx += 3) dot(c, xx, 11, '#ffd23f');     // frise dorée
      glyph(c, SUIT5[s], 12, 13, col);
    }
    cache.set(key, cv);
    return cv;
  }

  function backCv() {
    if (cache.has('back')) return cache.get('back');
    const cv = mk(CW, CH), c = cv.getContext('2d');
    blank(c, (x, y) => {
      if (x <= 3 || y <= 3 || x >= CW - 4 || y >= CH - 4) return x === 1 || y === 1 ? '#ffffff' : '#f4f0e8';
      if (x === 4 || y === 4 || x === CW - 5 || y === CH - 5) return '#8a1428';
      return (x + y) % 6 === 0 || (x - y + 60) % 6 === 0 ? '#8a1428' : '#c4223a';
    });
    // médaillon : un R de la Team Rocket
    for (let y = 18; y <= 37; y++) for (let x = 14; x <= 29; x++) dot(c, x, y, y === 18 || y === 37 || x === 14 || x === 29 ? '#ffd23f' : K);
    glyph(c, R7, 17, 21, '#e8333f', false, 2);
    cache.set('back', cv);
    return cv;
  }

  function chipCv(i) {
    const key = 'chip' + i;
    if (cache.has(key)) return cache.get(key);
    const pal = Object.assign({ k: K, w: '#f4f0e8' }, CHIP_PAL[i % CHIP_PAL.length]);
    const cv = mk(12, 13), c = cv.getContext('2d');
    CHIP.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') dot(c, x, y + 1, K); }));   // épaisseur
    CHIP.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') dot(c, x, y, pal[ch]); }));
    cache.set(key, cv);
    return cv;
  }

  /** Petite image pour la carte du vestibule (canvas DOM, pixels 1:1). */
  function icon(id) {
    const list = id === 'poker' ? [[1, 's'], [1, 'h'], [1, 'd']] : id === 'holdem' ? [[1, 'h'], [13, 's']] : [null, [1, 's']];
    const cv = mk(CW + 16 * (list.length - 1), CH + 4), c = cv.getContext('2d');
    list.forEach((q, i) => c.drawImage(q ? faceCv(q[0], q[1]) : backCv(), i * 16, i % 2 ? 0 : 4));
    cv.className = 'pix rc-cards-ico';
    return cv;
  }

  // ---------------- branchement au casino ----------------
  let api = null;
  const ctx = () => api.ctx();
  const T = s => G.T(s), F = (s, ...a) => G.I18n.f(s, ...a);
  const shuffle = d => { for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; };
  function fresh(n) { const d = []; for (let k = 0; k < n; k++) for (const s of SUITS) for (let r = 1; r <= 13; r++) d.push({ r, s }); return shuffle(d); }
  const ease = u => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);

  /** File d'actions espacées (distribution, tirage du croupier). flush() : tout d'un coup. */
  function queue() {
    const q = [];
    let wait = 0;
    return {
      push(fn, delay = 0.3) { q.push([fn, delay]); },
      tick(dt) { wait -= dt; while (q.length && wait <= 0) { const [fn, d] = q.shift(); wait = d; fn(); } },
      flush() { let n = 0; while (q.length && n++ < 200) q.shift()[0](); wait = 0; },
      get busy() { return q.length > 0; }
    };
  }

  // ---------------- dessin commun ----------------
  /** Une carte { r, s, up, t, ft } en (x, y) logique ; se retourne pendant FLIP s. */
  function drawCard(c, x, y) {
    const g = ctx();
    let cv = c.up ? faceCv(c.r, c.s) : backCv(), sx = 1;
    if (c.up && c.ft < FLIP) {
      const f = c.ft / FLIP;
      if (f < 0.5) { cv = backCv(); sx = 1 - 2 * f; } else sx = 2 * f - 1;
    }
    const w = CW * P, h = CH * P, ww = Math.max(P, Math.round(w * sx / P) * P);
    x = Math.round(x / P) * P; y = Math.round(y / P) * P;
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + (w - ww) / 2 + P * 2, y + P * 2, ww, h);   // ombre
    g.drawImage(cv, x + (w - ww) / 2, y, ww, h);
    if (c.up && sx === 1 && c.r > 10) {
      g.save(); g.beginPath(); g.rect(x + 11 * P, y + 10 * P, 22 * P, 36 * P); g.clip();
      api.mon(FACE_MON[c.r], x + 22 * P, y + 44 * P, 26 * P, 0);
      g.restore();
    }
  }
  /** Panneau à coins en escalier (unités logiques, multiples de P). */
  function panel(x, y, w, h, fill, edge) {
    const g = ctx();
    g.fillStyle = edge; g.fillRect(x + P, y, w - 2 * P, h); g.fillRect(x, y + P, w, h - 2 * P);
    g.fillStyle = fill; g.fillRect(x + P, y + P, w - 2 * P, h - 2 * P);
  }
  function chips(i, x, y, n) {
    const g = ctx(), cv = chipCv(i);
    for (let k = 0; k < n; k++) g.drawImage(cv, x, y - k * 3 * P, 12 * P, 13 * P);
  }
  /** Anneau pixelisé (cercle tramé sur la grille P). */
  function ring(cx, cy, r, col) {
    const g = ctx();
    g.fillStyle = col;
    for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
      if (Math.abs(Math.hypot(dx, dy) - r) < 0.55) g.fillRect(cx + dx * P, cy + dy * P, P, P);
    }
  }
  /** Bandeau de résultat au-dessus d'une main. */
  function banner(txt, sub, cx, cy, good) {
    const w = Math.max(120, Math.ceil((txt.length * 13 + 24) / P) * P), h = sub ? 50 : 32;
    const x = Math.round((cx - w / 2) / P) * P, y = Math.round((cy - h / 2) / P) * P;
    panel(x, y, w, h, good === true ? '#1c6b3e' : good === false ? '#5a1420' : '#2b1757', good === true ? '#7dffb0' : good === false ? '#ff8a96' : '#ffd23f');
    api.text(txt, cx, y + 23, 20, '#ffffff', 'center', K, 4);
    if (sub) api.text(sub, cx, y + 43, 16, '#ffe066', 'center', K, 3);
  }
  function bulbs(x0, x1, y, on) {
    const g = ctx();
    for (let x = x0, i = 0; x <= x1; x += 16, i++) {
      const lit = (i + on) % 3 === 0;
      g.fillStyle = K; g.fillRect(x - P, y - P, 4 * P, 4 * P);
      g.fillStyle = lit ? '#fff3b0' : '#a07a20'; g.fillRect(x, y, 2 * P, 2 * P);
      if (lit) { g.fillStyle = '#ffffff'; g.fillRect(x, y, P, P); }
    }
  }

  // ---------------- fonds peints (cache, grille P) ----------------
  function paint(key, fn) {
    if (cache.has(key)) return cache.get(key);
    const cv = mk(W / P, H / P);
    fn(cv.getContext('2d'), W / P, H / P);
    cache.set(key, cv);
    return cv;
  }
  function wood(c, y0, w, rows) {
    rows.forEach((col, i) => {
      c.fillStyle = col; c.fillRect(0, y0 + i, w, 1);
      if (col !== K) for (let x = (i * 7) % 13; x < w; x += 13) dot(c, x, y0 + i, '#6e4420');
    });
  }
  const bjBg = () => paint('bjbg', (c, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = (x * 7 + y * 13) % 23;
      dot(c, x, y, n === 0 ? '#1d7046' : n === 11 ? '#135331' : '#17603a');
    }
    wood(c, 0, w, [K, '#6e4420', '#8a5a2a', '#8a5a2a', '#c48a44', K]);
    c.fillStyle = '#0f4228'; c.fillRect(0, 6, w, 1);
    wood(c, h - 6, w, [K, '#c48a44', '#8a5a2a', '#8a5a2a', '#6e4420', K]);
    // filets dorés autour de la devise
    for (let x = 82; x < w - 8; x++) if (x % 4 < 2) { dot(c, x, 66, '#c9a23a'); dot(c, x, 82, '#c9a23a'); }
    // sabot en haut à droite
    const sx = w - 36, sy = 10;
    for (let y = 0; y < 18; y++) for (let x = 0; x < 28; x++) {
      const edge = !x || !y || x === 27 || y === 17;
      dot(c, sx + x, sy + y, edge ? K : y < 3 ? '#5a4028' : y > 13 ? '#2a1a0e' : '#3a2a1a');
    }
    for (let y = 3; y < 11; y++) for (let x = 4; x < 22; x++) dot(c, sx + x, sy + y, y === 3 || x === 4 || x === 21 ? K : (x + y) % 4 === 0 ? '#8a1428' : '#c4223a');
  });
  const pkBg = () => paint('pkbg', (c, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let col = y % 2 ? '#0a1456' : '#0b1660';
      if ((x * 31 + y * 17) % 97 === 0) col = '#24348e';
      dot(c, x, y, col);
    }
    // cadre de la table des gains
    for (let y = 5; y <= 144; y++) for (let x = 4; x <= 112; x++) {
      if ((x === 4 || x === 112) && (y === 5 || y === 144)) continue;
      const edge = x === 4 || x === 112 || y === 5 || y === 144, edge2 = x === 5 || x === 111 || y === 6 || y === 143;
      dot(c, x, y, edge ? K : edge2 ? '#ffd23f' : '#070d3a');
    }
    // scène des cartes
    for (let y = 26; y <= 104; y++) for (let x = 116; x <= 356; x++) {
      const edge = y === 26 || y === 104 || x === 116 || x === 356;
      dot(c, x, y, edge ? '#3a4ab0' : (x + y) % 2 ? '#081048' : '#09124e');
    }
  });

  // ================= BLACKJACK =================
  const BJ = C.blackjack;
  let shoe = [], bj = null;
  function bjCard(up = true) {
    if (shoe.length < 52 * BJ.decks * BJ.reshuffle) shoe = fresh(BJ.decks);
    const q = shoe.pop();
    G.Audio.sfx('click');
    return { r: q.r, s: q.s, up, t: 0, ft: 0 };
  }
  function total(cards) {
    let s = 0, a = 0;
    for (const c of cards) { if (!c.up) continue; s += c.r === 1 ? 11 : Math.min(10, c.r); if (c.r === 1) a++; }
    while (s > 21 && a) { s -= 10; a--; }
    return { s, soft: a > 0 };
  }
  const isBJ = cards => cards.length === 2 && cards.every(c => c.up) && total(cards).s === 21;
  const rank10 = c => Math.min(10, c.r);
  /** « 3:2 » à partir du gain d'un blackjack (2,5 = la mise + 1,5 fois la mise). */
  function ratio(k) { const v = k - 1; for (let d = 1; d <= 10; d++) if (Math.abs(v * d - Math.round(v * d)) < 1e-6) return Math.round(v * d) + ':' + d; return '×' + k; }

  // ---------------- tableau de stratégie de base (Blackjack) ----------------
  // Stratégie de base pour CES règles : 6 jeux, Miaouss reste sur 17 souple, il regarde s'il a
  // un blackjack, doubler sur deux cartes (aussi après une séparation), une seule séparation,
  // pas d'abandon (on ne peut pas abandonner ici, donc le tableau ne le propose jamais).
  //   R rester · T tirer · P séparer · D doubler, sinon tirer · X doubler, sinon rester
  const BJ_COLS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'];
  const BJ_ROWS = [
    // Totaux durs
    ['H:21', '21',   'RRRRRRRRRR'],
    ['H:20', '20',   'RRRRRRRRRR'],
    ['H:19', '19',   'RRRRRRRRRR'],
    ['H:18', '18',   'RRRRRRRRRR'],
    ['H:17', '17',   'RRRRRRRRRR'],
    ['H:16', '16',   'RRRRRTTTTT'],
    ['H:15', '15',   'RRRRRTTTTT'],
    ['H:14', '14',   'RRRRRTTTTT'],
    ['H:13', '13',   'RRRRRTTTTT'],
    ['H:12', '12',   'TTRRRTTTTT'],
    ['H:11', '11',   'DDDDDDDDDT'],
    ['H:10', '10',   'DDDDDDDDTT'],
    ['H:9',  '9',    'TDDDDTTTTT'],
    ['H:8',  '8',    'TTTTTTTTTT'],
    ['H:7',  '7',    'TTTTTTTTTT'],
    ['H:6',  '6',    'TTTTTTTTTT'],
    ['H:5',  '5',    'TTTTTTTTTT'],
    // Paires
    ['P:A A',   'A A',   'PPPPPPPPPP'],
    ['P:10 10', '10 10', 'RRRRRRRRRR'],
    ['P:9 9',   '9 9',   'PPPPPRPPRR'],
    ['P:8 8',   '8 8',   'PPPPPPPPPP'],
    ['P:7 7',   '7 7',   'PPPPPPTTTT'],
    ['P:6 6',   '6 6',   'PPPPPTTTTT'],
    ['P:5 5',   '5 5',   'DDDDDDDDTT'],
    ['P:4 4',   '4 4',   'TTTPPTTTTT'],
    ['P:3 3',   '3 3',   'PPPPPPTTTT'],
    ['P:2 2',   '2 2',   'PPPPPPTTTT'],
    // Mains souples
    ['S:A 10', 'A 10', 'RRRRRRRRRR'],
    ['S:A 9',  'A 9',  'RRRRRRRRRR'],
    ['S:A 8',  'A 8',  'RRRRRRRRRR'],
    ['S:A 7',  'A 7',  'RXXXXRRTTT'],
    ['S:A 6',  'A 6',  'TDDDDTTTTT'],
    ['S:A 5',  'A 5',  'TTDDDTTTTT'],
    ['S:A 4',  'A 4',  'TTDDDTTTTT'],
    ['S:A 3',  'A 3',  'TTTDDTTTTT'],
    ['S:A 2',  'A 2',  'TTTDDTTTTT']
  ];
  const BJ_CLS = { R: 'bj-r', T: 'bj-t', D: 'bj-d', X: 'bj-d', P: 'bj-p' };
  const bjCodes = () => (G.I18n && G.I18n.lang === 'en')
    ? { R: 'S', T: 'H', D: 'D', X: 'Ds', P: 'P' }
    : { R: 'R', T: 'T', D: 'D', X: 'Dr', P: 'P' };
  const BJ_ACT = { R: 'Plantarse', T: 'Pedir', D: 'Doblar', P: 'Dividir' };
  let bjChartOpen = false;

  // Ce que les règles permettent à cette main (les mêmes tests que les boutons de bjCtrl).
  const bjCanDouble = h => h.cards.length === 2 && !h.split1 && api.coins() >= h.bet;
  const bjCanSplit = h => h.cards.length === 2 && bj.hands.length === 1 && rank10(h.cards[0]) === rank10(h.cards[1]) && api.coins() >= h.bet;
  const bjCell = (row, col) => { const r = BJ_ROWS.find(x => x[0] === row); return r ? r[2][BJ_COLS.indexOf(col)] : 'T'; };

  /**
   * La case de la main en cours et le coup conseillé, parmi ceux qu'on peut vraiment jouer :
   * plus de deux cartes ou pas assez de pièces → pas de doublement (D → tirer, X → rester) ;
   * déjà séparé ou pas assez de pièces → la paire se joue comme son total.
   * → { row, col, code (case du tableau), act (R/T/D/P jouable), why (texte si différent) }
   */
  function bjAdvice() {
    const b = bj, h = b && b.hands && b.hands[b.cur];
    if (!b || b.phase !== 'play' || !h || !b.dealer.length) return null;
    const up = b.dealer[0];
    const col = up.r === 1 ? 'A' : String(Math.min(10, up.r));
    const v = total(h.cards);
    const totalRow = (v.soft && v.s >= 13 && v.s <= 21) ? ('S:A ' + (v.s - 11)) : ('H:' + Math.min(21, Math.max(5, v.s)));
    const pair = h.cards.length === 2 && b.hands.length === 1 && rank10(h.cards[0]) === rank10(h.cards[1]);
    let row = totalRow, why = null;
    if (pair) {
      const rk = h.cards[0].r === 1 ? 'A' : String(rank10(h.cards[0]));
      row = 'P:' + rk + ' ' + rk;
    }
    const code = bjCell(row, col);
    let act = code;
    if (act === 'P' && !bjCanSplit(h)) {
      why = 'No te llega para dividir: juega el total.';
      // Deux As sans séparer = 12 souple : toujours tirer.
      act = h.cards[0].r === 1 ? 'T' : bjCell(totalRow, col);
      row = h.cards[0].r === 1 ? row : totalRow;
    }
    if ((act === 'D' || act === 'X') && !bjCanDouble(h)) {
      why = h.cards.length > 2 ? 'Solo se dobla con dos cartas.' : 'No te llega para doblar.';
      act = act === 'X' ? 'R' : 'T';
    } else if (act === 'X') act = 'D';
    // 16 dur contre un 10 avec trois cartes ou plus : rester (la note * du tableau).
    if (totalRow === 'H:16' && col === '10' && h.cards.length >= 3 && act === 'T') { act = 'R'; why = '16 contra 10 con 3 cartas o más: plántate.'; }
    return { row, col, code: bjCell(row, col), act, why };
  }

  function bjBuildChart() {
    const L = bjCodes();
    const rowsHtml = BJ_ROWS.map(([key, lab, cells]) => {
      const tds = [...cells].map((ch, ci) => {
        const star = key === 'H:16' && BJ_COLS[ci] === '10' ? '<span class="bj-star">*</span>' : '';
        return `<td class="${BJ_CLS[ch]}" data-c="${BJ_COLS[ci]}">${L[ch]}${star}</td>`;
      }).join('');
      return `<tr data-r="${key}"><th>${lab}</th>${tds}</tr>`;
    }).join('');
    return `
      <aside class="bj-chart" id="bj-chart">
        <div class="bj-chart-head">
          <b>${T('Estrategia básica')}</b>
          <button type="button" class="btn small ghost" id="bj-chart-x">✕</button>
        </div>
        <div class="bj-advice hidden" id="bj-advice"></div>
        <div class="bj-table-wrap">
          <table class="bj-tbl">
            <thead>
              <tr><th rowspan="2" class="bj-you">${T('Jugador')}</th><th colspan="10">${T('Carta del crupier')}</th></tr>
              <tr>${BJ_COLS.map(c => `<th data-hc="${c}">${c}</th>`).join('')}</tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <div class="bj-chart-note">${T('No cojas nunca el seguro.')}</div>
        <div class="bj-legend">
          <span><i class="bj-r">${L.R}</i> ${T('Plantarse')}</span>
          <span><i class="bj-t">${L.T}</i> ${T('Pedir')}</span>
          <span><i class="bj-p">${L.P}</i> ${T('Dividir')}</span>
          <span><i class="bj-d">${L.D}</i> ${T('Doblar si se puede, si no pedir')}</span>
          <span><i class="bj-d">${L.X}</i> ${T('Doblar si se puede, si no plantarse')}</span>
        </div>
        <div class="bj-chart-star">* ${T('Quédate con 16 contra 10 si llevas 3 o más cartas (si no, pide).')}</div>
      </aside>`;
  }

  function bjSyncChart() {
    const stage = document.getElementById('rc-stage');
    if (!stage) return;
    stage.classList.toggle('bj-open', bjChartOpen);
    let el = document.getElementById('bj-chart');
    if (!bjChartOpen) { if (el) el.remove(); return; }
    if (!el) {
      stage.insertAdjacentHTML('beforeend', bjBuildChart());
      el = document.getElementById('bj-chart');
      const x = document.getElementById('bj-chart-x');
      if (x) x.onclick = bjToggleChart;
    }
    el.querySelectorAll('.on,.on-h').forEach(n => n.classList.remove('on', 'on-h'));
    const cur = bjAdvice(), adv = document.getElementById('bj-advice');
    if (adv) {
      adv.classList.toggle('hidden', !cur);
      if (cur) adv.innerHTML = `${T('Consejo')}: <i class="${BJ_CLS[cur.act]}">${T(BJ_ACT[cur.act])}</i>${cur.why ? `<small>${T(cur.why)}</small>` : ''}`;
    }
    if (!cur) return;
    const tr = el.querySelector(`tr[data-r="${cur.row}"]`);
    const th = el.querySelector(`th[data-hc="${cur.col}"]`);
    if (th) th.classList.add('on-h');
    if (tr) {
      tr.classList.add('on-h');
      const td = tr.querySelector(`td[data-c="${cur.col}"]`);
      if (td) td.classList.add('on');
    }
  }

  function bjToggleChart() {
    bjChartOpen = !bjChartOpen;
    G.Audio.sfx('click');
    bjCtrl();
  }

  function bjStart() {
    bj = { phase: 'bet', dealer: [], hands: [], cur: 0, q: queue(), dealerMsg: null };
    bjCtrl();
  }
  function bjCtrl() {
    const b = bj, h = b.hands[b.cur];
    const statBtn = `<button type="button" id="bj-chart-btn" class="btn small ${bjChartOpen ? 'gold' : 'ghost'}">${T('Tabla de estrategia')}</button>`;
    if (b.phase === 'play' && h) {
      api.ctrl([
        [T('Pedir'), bjHit, true],
        [T('Plantarse'), bjStand, true],
        [T('Doblar') + ' · ' + api.fmt(h.bet), bjDouble, bjCanDouble(h)],
        [T('Dividir') + ' · ' + api.fmt(h.bet), bjSplit, !h.split1 && bjCanSplit(h)]
      ], statBtn);
    } else api.ctrl([dealBtn('blackjack', bjDeal, b.phase === 'bet' || b.phase === 'done')], statBtn);
    const btn = document.getElementById('bj-chart-btn');
    if (btn) btn.onclick = bjToggleChart;
    bjSyncChart();
  }
  /** Bouton « Repartir » : partie gratuite (codes promo) s'il en reste, sinon à la mise choisie. */
  function dealBtn(game, fn, idle) {
    const fr = api.freeOf(game), bet = api.bet();
    return fr > 0 ? [F('Mano gratis ({x}) · {x}', fr, api.fmt(api.freeBet)), fn, idle && api.left(game) > 0]
                  : [T('Repartir') + ' · ' + api.fmt(bet), fn, idle && api.left(game) > 0 && api.coins() >= bet];
  }
  function bjDeal() {
    const b = bj;
    if (b.q.busy || (b.phase !== 'bet' && b.phase !== 'done')) return;
    const amt = api.stake('blackjack');
    if (!amt) return;
    const h = { cards: [], bet: amt, chip: Math.max(0, C.bets.indexOf(amt)), done: false, res: null };
    Object.assign(b, { phase: 'deal', dealer: [], hands: [h], cur: 0, dealerMsg: null });
    api.say('Miaouss reparte, miau.');
    bjCtrl();
    b.q.push(() => h.cards.push(bjCard()), 0.3);
    b.q.push(() => b.dealer.push(bjCard()), 0.3);
    b.q.push(() => h.cards.push(bjCard()), 0.3);
    b.q.push(() => b.dealer.push(bjCard(false)), 0.45);
    b.q.push(bjAfterDeal, 0);
  }
  function bjAfterDeal() {
    const b = bj, h = b.hands[0];
    const hole = b.dealer[1], up = b.dealer[0];
    const dealerBJ = (up.r === 1 || up.r >= 10) && total([up, Object.assign({}, hole, { up: true })]).s === 21;
    if (dealerBJ || isBJ(h.cards)) { h.done = true; bjDealer(true); return; }
    b.phase = 'play';
    api.say(F('Tienes {x}. ¿Pides carta?', total(h.cards).s));
    bjCtrl();
  }
  function bjHit() {
    const b = bj, h = b.hands[b.cur];
    if (b.phase !== 'play' || b.q.busy || !h) return;
    h.cards.push(bjCard());
    bjCheck(h);
  }
  function bjCheck(h) {
    const v = total(h.cards).s;
    if (v > 21) { h.done = true; h.res = 'bust'; G.Audio.sfx('error'); api.say('¡Te pasas!', false); b2next(); }
    else if (v === 21 || h.split1) { h.done = true; b2next(); }
    else { api.say(F('Tienes {x}. ¿Pides carta?', v)); bjCtrl(); }
  }
  function bjStand() {
    const b = bj, h = b.hands[b.cur];
    if (b.phase !== 'play' || b.q.busy || !h) return;
    h.done = true;
    G.Audio.sfx('select');
    b2next();
  }
  function bjDouble() {
    const b = bj, h = b.hands[b.cur];
    if (b.phase !== 'play' || b.q.busy || !h || h.cards.length !== 2 || !api.spend(h.bet)) return;
    h.bet *= 2; h.doubled = true;
    h.cards.push(bjCard());
    h.done = true;
    if (total(h.cards).s > 21) { h.res = 'bust'; G.Audio.sfx('error'); api.say('¡Te pasas!', false); }
    b2next();
  }
  function bjSplit() {
    const b = bj, h = b.hands[b.cur];
    if (b.phase !== 'play' || b.q.busy || b.hands.length > 1 || h.cards.length !== 2 || !api.spend(h.bet)) return;
    const aces = h.cards[0].r === 1;
    const h2 = { cards: [h.cards.pop()], bet: h.bet, chip: h.chip, done: false, res: null, split1: aces };
    h.split1 = aces; h.splitHand = h2.splitHand = true;
    b.hands.push(h2);
    for (const c of [h.cards[0], h2.cards[0]]) c.t = 0;      // les deux cartes glissent à leur place
    G.Audio.sfx('select');
    b.phase = 'deal';
    bjCtrl();
    b.q.push(() => h.cards.push(bjCard()), 0.3);
    b.q.push(() => h2.cards.push(bjCard()), 0.35);
    b.q.push(() => {
      b.phase = 'play';
      if (aces) { h.done = h2.done = true; b2next(); return; }
      if (total(h.cards).s === 21) { h.done = true; b2next(); return; }
      api.say(F('Primera mano: {x}. ¿Pides carta?', total(h.cards).s));
      bjCtrl();
    }, 0);
  }
  /** Main suivante, ou le tour du croupier quand toutes sont finies. */
  function b2next() {
    const b = bj, i = b.hands.findIndex(h => !h.done);
    if (i >= 0) {
      b.cur = i;
      const h = b.hands[i];
      if (total(h.cards).s === 21) { h.done = true; b2next(); return; }
      api.say(F('Segunda mano: {x}. ¿Pides carta?', total(h.cards).s));
      bjCtrl();
      return;
    }
    bjDealer(false);
  }
  function bjDealer(natural) {
    const b = bj;
    b.phase = 'dealer';
    bjCtrl();
    b.q.push(() => { const c = b.dealer[1]; c.up = true; c.ft = 0; G.Audio.sfx('click'); }, 0.6);
    const allBust = b.hands.every(h => h.res === 'bust');
    const step = () => {
      const v = total(b.dealer);
      if (!natural && !allBust && (v.s < 17 || (BJ.hitSoft17 && v.s === 17 && v.soft))) {
        b.dealer.push(bjCard());
        b.q.push(step, 0.6);
      } else b.q.push(bjSettle, 0.3);
    };
    b.q.push(step, 0.1);
  }
  function bjSettle() {
    const b = bj, d = total(b.dealer).s, dBJ = isBJ(b.dealer);
    let paid = 0, staked = 0;
    for (const h of b.hands) {
      const v = total(h.cards).s, pBJ = isBJ(h.cards) && !h.splitHand;
      staked += h.bet;
      let k = 0;
      if (h.res === 'bust') k = 0;
      else if (pBJ && !dBJ) { k = BJ.natural; h.res = 'bj'; }
      else if (dBJ && !pBJ) { k = 0; h.res = 'lose'; }
      else if (d > 21 || v > d) { k = 2; h.res = 'win'; }
      else if (v === d) { k = 1; h.res = 'push'; }
      else { k = 0; h.res = 'lose'; }
      h.won = Math.floor(h.bet * k);
      paid += h.won;
    }
    b.dealerMsg = dBJ ? 'bj' : d > 21 ? 'bust' : null;
    b.phase = 'done';
    api.pay(paid);
    if (paid > staked) { api.say(F('¡Ganas! Te llevas {x}, miau.', api.fmt(paid)), true); if (b.hands.some(h => h.res === 'bj')) G.Audio.sfx('legend'); }
    else if (paid === staked && paid > 0) api.say('Empate: recuperas tu apuesta, miau.', true);
    else if (paid > 0) api.say(F('Recuperas {x}, miau.', api.fmt(paid)), true);
    else api.say(dBJ ? '¡Blackjack de Miaouss! La casa gana, miau.' : 'La casa gana, miau.', false);
    bjCtrl();
  }

  // positions (unités logiques)
  const SHOE = [W - 72, 20];
  const bjDealerPos = i => [190 + i * 50, 18];
  function bjHandPos(hi, i, n) {
    if (n === 1) return [190 + i * 50, 166];
    return [150 + hi * 270 + i * 34, 166];
  }
  function slid(c, x, y) {
    const u = ease(c.t / SLIDE);
    return [SHOE[0] + (x - SHOE[0]) * u, SHOE[1] + (y - SHOE[1]) * u];
  }
  function bjDraw() {
    const g = ctx(), b = bj, t = api.t();
    g.drawImage(bjBg(), 0, 0, W, H);
    // devise de la table
    api.text((T('Blackjack paga') + ' ' + ratio(BJ.natural) + ' · ' + F('La banca se planta en {x}', 17)).toUpperCase(), (164 + W - 16) / 2, 156, 15, '#e8c860', 'center', '#0f4228', 4);
    // Miaouss, le croupier, et son nœud papillon
    api.mon(52, 92, 132, 96, 0, 1, false);
    api.text(T('Crupier'), 92, 150, 14, '#cfe8d8', 'center', '#0f4228', 3);
    // croupier
    b.dealer.forEach((c, i) => { const [x, y] = bjDealerPos(i); const p = slid(c, x, y); drawCard(c, p[0], p[1]); });
    if (b.dealer.length) {
      const v = total(b.dealer), [x] = bjDealerPos(b.dealer.length - 1);
      badge(x + CW * P + 14, 52, b.dealer.every(c => c.up) ? String(v.s) : v.s + ' +?');
      if (b.phase === 'done' && b.dealerMsg) banner(b.dealerMsg === 'bj' ? 'BLACKJACK' : T('¡Se pasa!'), null, Math.min(W - 90, x + CW * P + 150), 66, b.dealerMsg === 'bust');
    }
    // mains du joueur
    b.hands.forEach((h, hi) => {
      const n = b.hands.length, [x0, y0] = bjHandPos(hi, 0, n);
      if (b.phase === 'play' && n > 1 && hi === b.cur) {
        const [xl] = bjHandPos(hi, h.cards.length - 1, n), on = Math.floor(t * 4) % 2;
        panel(x0 - 8, y0 - 8, xl - x0 + CW * P + 16, CH * P + 16, 'rgba(0,0,0,0)', on ? '#ffd23f' : '#c9a23a');
        g.fillStyle = '#17603a'; g.fillRect(x0 - 6, y0 - 6, xl - x0 + CW * P + 12, CH * P + 12);
      }
      ring(x0 - 32, y0 + 84, 13, '#c9a23a');
      chips(h.chip, x0 - 44, y0 + 72, h.doubled ? 2 : 1);
      h.cards.forEach((c, i) => { const [x, y] = bjHandPos(hi, i, n); const p = slid(c, x, y); drawCard(c, p[0], p[1]); });
      if (h.cards.length) {
        const v = total(h.cards), [xl] = bjHandPos(hi, h.cards.length - 1, n);
        badge(xl + CW * P + 14, y0 + 34, v.soft && v.s < 21 && !h.done ? (v.s - 10) + '/' + v.s : String(v.s));
      }
      // une seule main : le bandeau à droite du total ; deux mains : par-dessus les cartes
      const xl = bjHandPos(hi, Math.max(0, h.cards.length - 1), n)[0];
      const cx = n === 1 ? Math.min(W - 90, xl + CW * P + 150) : x0 + (xl - x0 + CW * P) / 2;
      if (h.res === 'bust') banner(T('¡Te pasas!'), null, cx, y0 + 56, false);
      else if (b.phase === 'done' && h.res) {
        const lab = { bj: 'BLACKJACK', win: T('¡Ganas!'), push: T('Empate'), lose: T('Pierdes') }[h.res];
        banner(lab, h.won ? '+' + api.fmt(h.won) : null, cx, y0 + 56, h.res === 'lose' ? false : h.res === 'push' ? null : true);
      }
    });
    if (b.phase === 'bet') {
      api.text(T('Pulsa Repartir para jugar'), (190 + W) / 2, 236, 20, '#ffffff', 'center', '#0f4228', 5);
      ring(158, 250, 13, '#c9a23a');
    }
  }
  function badge(x, y, s) {
    const w = Math.max(40, Math.ceil((s.length * 11 + 16) / P) * P);
    x = Math.round(x / P) * P; y = Math.round(y / P) * P;
    panel(x, y, w, 28, '#1b1528', '#ffd23f');
    api.text(s, x + w / 2, y + 21, 18, '#ffffff');
  }
  function bjTick(dt) {
    const b = bj;
    for (const c of b.dealer) { c.t += dt; c.ft += dt; }
    for (const h of b.hands) for (const c of h.cards) { c.t += dt; c.ft += dt; }
    b.q.tick(dt);
  }
  /** En quittant au milieu d'une main : on reste sur chaque main, la banque joue, on paie. */
  function bjFinish() {
    const b = bj;
    if (!b || b.phase === 'bet' || b.phase === 'done') return;
    for (let n = 0; n < 20 && b.phase !== 'done'; n++) {
      b.q.flush();
      if (b.phase === 'play') { b.hands.forEach(h => { h.done = true; }); b2next(); }
    }
  }

  // ================= PÓKER (vidéo-poker) =================
  const PK = C.poker;
  const PK_NAMES = { royal: 'Escalera real', sflush: 'Escalera de color', quads: 'Póker', full: 'Full', flush: 'Color',
                     straight: 'Escalera', trips: 'Trío', twopair: 'Doble pareja', jacks: 'Pareja de J o más' };
  let pk = null;
  function pkEval(cards) {
    const rs = cards.map(c => c.r).sort((a, b) => a - b), ss = cards.map(c => c.s);
    const flush = ss.every(s => s === ss[0]);
    const cnt = {};
    rs.forEach(r => { cnt[r] = (cnt[r] || 0) + 1; });
    const gr = Object.entries(cnt).map(([r, n]) => [+r, n]).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const straight = gr.length === 5 && (rs[4] - rs[0] === 4 || rs.join() === '1,10,11,12,13');
    if (straight && flush && rs[0] === 1 && rs[1] === 10) return 'royal';
    if (straight && flush) return 'sflush';
    if (gr[0][1] === 4) return 'quads';
    if (gr[0][1] === 3 && gr[1][1] === 2) return 'full';
    if (flush) return 'flush';
    if (straight) return 'straight';
    if (gr[0][1] === 3) return 'trips';
    if (gr[0][1] === 2 && gr[1][1] === 2) return 'twopair';
    if (gr[0][1] === 2 && (gr[0][0] >= 11 || gr[0][0] === 1)) return 'jacks';
    return null;
  }
  const pkMult = id => (PK.pays.find(p => p[0] === id) || [0, 0])[1];
  function pkStart() {
    pk = { phase: 'bet', hand: Array.from({ length: 5 }, () => ({ r: 1, s: 's', up: false, t: 1, ft: 1 })), held: [false, false, false, false, false], q: queue(), win: null };
    pkCtrl();
  }
  function pkCtrl() {
    const p = pk;
    if (p.phase === 'hold') api.ctrl([[F('Cambiar cartas ({x}/{x})', PK.draws - p.left + 1, PK.draws), pkDraw, true]]);
    else api.ctrl([dealBtn('poker', pkDeal, p.phase === 'bet' || p.phase === 'done')]);
  }
  function pkDeal() {
    const p = pk;
    if (p.q.busy || (p.phase !== 'bet' && p.phase !== 'done')) return;
    const amt = api.stake('poker');
    if (!amt) return;
    p.deck = fresh(1);
    p.bet = amt;
    p.win = null; p.held = [false, false, false, false, false]; p.left = Math.max(1, PK.draws || 1);
    p.hand = p.deck.splice(0, 5).map(q => ({ r: q.r, s: q.s, up: false, t: 1, ft: 0 }));
    p.phase = 'deal';
    pkCtrl();
    p.hand.forEach((c, i) => p.q.push(() => { c.up = true; c.ft = 0; G.Audio.sfx('click'); }, i ? 0.12 : 0.05));
    p.q.push(() => {
      p.phase = 'hold';
      pkHint();
      pkCtrl();
    }, 0.2);
  }
  /** Main payante (une main absente de la table ne compte pas). */
  const pkWin = cards => { const id = pkEval(cards); return id && pkMult(id) > 0 ? id : null; };
  function pkHint() {
    const p = pk, now = pkWin(p.hand), last = p.left === 1 && PK.draws > 1;
    if (last) api.say(now ? F('Tienes: {x}. Último cambio: guarda las buenas y cambia el resto.', T(PK_NAMES[now])) : 'Último cambio: guarda las buenas y cambia el resto.');
    else api.say(now ? F('Ya tienes: {x}. Toca las cartas que quieres guardar.', T(PK_NAMES[now])) : 'Toca las cartas que quieres guardar, luego cambia el resto.');
  }
  function pkToggle(i) {
    const p = pk;
    if (p.phase !== 'hold') return;
    p.held[i] = !p.held[i];
    G.Audio.sfx('select');
  }
  function pkDraw() {
    const p = pk;
    if (p.phase !== 'hold' || p.q.busy) return;
    p.phase = 'draw';
    pkCtrl();
    let first = true;
    p.hand.forEach((c, i) => {
      if (p.held[i]) return;
      const q = p.deck.pop();
      p.hand[i] = { r: q.r, s: q.s, up: false, t: 1, ft: 0 };
      p.q.push(() => { p.hand[i].up = true; p.hand[i].ft = 0; G.Audio.sfx('click'); }, first ? 0.1 : 0.14);
      first = false;
    });
    // encore un échange : on revient au choix (les cartes gardées le restent) ; sinon on paie
    p.left--;
    p.q.push(() => { if (p.left > 0) { p.phase = 'hold'; pkHint(); pkCtrl(); } else pkSettle(); }, 0.25);
  }
  function pkSettle() {
    const p = pk, id = pkWin(p.hand), k = id ? pkMult(id) : 0, prize = Math.floor(p.bet * k);
    p.win = id; p.prize = prize; p.phase = 'done';
    api.pay(prize);
    if (id) {
      api.say(F('¡{x}! Te llevas {x}.', T(PK_NAMES[id]), api.fmt(prize)), true);
      if (k >= pkMult('quads')) G.Audio.sfx('legend');
    } else api.say('Nada esta vez. La casa gana, miau.', false);
    pkCtrl();
  }
  const pkPos = i => [236 + i * 94, 66];
  function pkDraw2() {
    const g = ctx(), p = pk, t = api.t();
    g.drawImage(pkBg(), 0, 0, W, H);
    // table des gains
    api.text(T('PREMIOS'), 118, 36, 18, '#ffe066', 'center', K, 4);
    const now = p.phase === 'hold' ? pkWin(p.hand) : p.phase === 'done' ? p.win : null, blink = Math.floor(t * 5) % 2;
    PK.pays.forEach(([id, k], i) => {
      const y = 46 + (9 - PK.pays.length) * 13 + i * 26, hit = id === now;   // lignes centrées dans le cadre
      if (hit) panel(14, y, 208, 24, p.phase === 'done' ? (blink ? '#ffd23f' : '#e0a020') : '#2c3a9a', p.phase === 'done' ? '#fff3b0' : '#7f93ff');
      const fg = hit && p.phase === 'done' ? K : '#ffe066';
      api.text(T(PK_NAMES[id]), 22, y + 18, 15, fg, 'left');
      api.text('×' + k, 214, y + 18, 15, hit && p.phase === 'done' ? K : '#ffffff', 'right');
    });
    // titre et ampoules
    const cx = 236 + (4 * 94 + CW * P) / 2;
    bulbs(240, 700, 10, Math.floor(t * 6));
    api.text('PÓKER ROCKET', cx, 44, 30, '#ffe066', 'center', '#5a0a12', 7);
    p.hand.forEach((c, i) => {
      const [x, y] = pkPos(i), lift = p.held[i] ? -6 : 0;
      drawCard(c, x, y + lift);
      if (p.held[i]) {
        panel(x + 6, y + CH * P + 6, CW * P - 12, 26, '#ffd23f', K);
        api.text(T('GUARDADA'), x + CW * P / 2, y + CH * P + 25, 14, K);
      }
    });
    if (p.phase === 'done') {
      if (p.win) banner(T(PK_NAMES[p.win]).toUpperCase(), '+' + api.fmt(p.prize), cx, 122, true);
      api.text(T('Pulsa Repartir para jugar otra vez'), cx, 276, 17, '#cfd8ff', 'center', K, 4);
    } else if (p.phase === 'hold' || p.phase === 'draw') {
      // tours : la donne puis chaque échange (pastilles allumées = tours déjà joués)
      const n = PK.draws + 1, done = n - p.left - (p.phase === 'draw' ? 1 : 0);
      api.text(F('Cambio {x} de {x}', Math.min(PK.draws, PK.draws - p.left + 1), PK.draws) + ' · ' + T('Toca una carta para guardarla'), cx, 276, 17, blink ? '#ffffff' : '#cfd8ff', 'center', K, 4);
      for (let i = 0; i < n; i++) panel(cx - n * 11 + i * 22, 232, 16, 16, i < done ? '#ffd23f' : '#1b1528', i < done ? '#fff3b0' : '#7f93ff');
    }
    else if (p.phase === 'bet') api.text(T('Pulsa Repartir para jugar'), cx, 276, 17, '#ffffff', 'center', K, 4);
  }
  function pkTick(dt) { for (const c of pk.hand) { c.t += dt; c.ft += dt; } pk.q.tick(dt); }
  function pkTap(x, y) {
    if (!pk || pk.phase !== 'hold') return;
    pk.hand.forEach((c, i) => { const [cx, cy] = pkPos(i); if (x >= cx && x <= cx + CW * P && y >= cy - 8 && y <= cy + CH * P + 34) pkToggle(i); });
  }
  function pkFinish() {
    const p = pk;
    if (!p || p.phase === 'bet' || p.phase === 'done') return;
    p.q.flush();
    for (let n = 0; n < 5 && p.phase === 'hold'; n++) { pkDraw(); p.q.flush(); }
  }

  // ---------------- interface pour rocket-casino.js ----------------
  const GAMES = { blackjack: 1, poker: 1 };
  return {
    icon,
    // FORK : les cartes et les jetons, prêtés au Texas Hold'em (js/ui/holdem-ui.js) ; rangs 2..14 (14 = As).
    art: { face: (r, s) => faceCv(r === 14 ? 1 : r, s), back: backCv, chip: chipCv, CW, CH, faceMon: FACE_MON },
    attach(a) { api = a; },
    has: id => !!GAMES[id] && !!(G.FORK && G.FORK.features && G.FORK.features.cardGames),
    start(id) { if (id === 'blackjack') bjStart(); else pkStart(); },
    tick(id, dt) { if (id === 'blackjack') bjTick(dt); else pkTick(dt); },
    draw(id) { if (id === 'blackjack') bjDraw(); else pkDraw2(); },
    tap(id, x, y) { if (id === 'poker') pkTap(x, y); },
    busy(id) { const s = id === 'blackjack' ? bj : pk; return !!s && s.phase !== 'bet' && s.phase !== 'done'; },
    finish(id) { if (id === 'blackjack') bjFinish(); else pkFinish(); },
    // pour les tests
    _eval: pkEval, _total: total, _advice(b) { bj = b; return bjAdvice(); }
  };
})();
