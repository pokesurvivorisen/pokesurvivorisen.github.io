/* ============ vfx.js — sprites pixel art de los ataques ============
 * Formas (llama, gota, burbuja, hoja, rayo...) generadas por código a
 * resolución de arte, igual que los tiles, y coloreadas con la paleta del tipo.
 * Así una misma burbuja sale azul de agua o morada de veneno, y todo comparte
 * píxel y contorno oscuro con los sprites de Mundo Misterioso.
 *
 *   G.VFX.draw(ctx, shape, pal, x, y, { angle, scale, frame, alpha })
 *   G.VFX.forMove(m)  -> cómo se ve ese movimiento (proyectil, rayo, golpe...)
 *   G.VFX.forType(t)  -> forma por defecto de un tipo (disparos enemigos)
 */
G.VFX = (() => {
  const PX = G.Sprites.PX;

  // Paletas por tipo: contorno, oscuro, medio, claro, brillo.
  const PAL = {
    fire:     ['#6b1200', '#b8300a', '#ff6a1f', '#ffb22e', '#fff2a0'],
    water:    ['#0f2f78', '#1f56c4', '#3d8bff', '#8ccaff', '#eaf7ff'],
    grass:    ['#14400f', '#24721e', '#45b23c', '#97e36c', '#eaffd0'],
    electric: ['#6b4300', '#c48a00', '#ffd21a', '#fff36a', '#ffffff'],
    psychic:  ['#5e0a3a', '#b0246e', '#ff4f9a', '#ff9fcf', '#ffe8f3'],
    ice:      ['#134a60', '#2f8aa8', '#62d2ea', '#bff3ff', '#ffffff'],
    fighting: ['#561208', '#9a2a16', '#e04a2e', '#ff9c6c', '#ffe2cc'],
    poison:   ['#2e0a3c', '#5e1f7e', '#a043d0', '#d995f2', '#f7e2ff'],
    ground:   ['#3a250c', '#6e4c1e', '#aa7c3c', '#dcb66c', '#f6e6b8'],
    flying:   ['#283c66', '#5672b0', '#93b2ff', '#d2e2ff', '#ffffff'],
    bug:      ['#2e3a06', '#5b7414', '#90b82a', '#cbe86c', '#f4ffd2'],
    rock:     ['#2e2418', '#5a4a34', '#8e7a5a', '#c6b08a', '#f0e4c6'],
    ghost:    ['#160e2c', '#33256a', '#5c48aa', '#9e8aea', '#e8deff'],
    dragon:   ['#160a50', '#2e1ea0', '#5a3cff', '#a490ff', '#e8e2ff'],
    dark:     ['#0e0a0c', '#2a2026', '#463840', '#7c6a74', '#d4c4cc'],
    steel:    ['#232d38', '#56667a', '#8c9caf', '#cad6e2', '#ffffff'],
    fairy:    ['#6a2050', '#b04a8a', '#ff8acb', '#ffc4e6', '#ffffff'],
    normal:   ['#3e3834', '#7a7068', '#c4bcb0', '#ece6dc', '#ffffff'],
    aura:     ['#0c2460', '#1c4cb0', '#3a7cff', '#90d2ff', '#ffffff'],
    psyeye:   ['#2c074a', '#6d1bb0', '#b44cff', '#e6a6ff', '#fff0ff'],
    gold:     ['#5a3a00', '#a67400', '#ffd23f', '#fff08a', '#ffffff'],
    crimson:  ['#4a040e', '#990d22', '#e8253f', '#ff7a8a', '#ffdbe0'],
    bluefire: ['#082458', '#1454b8', '#2c9bff', '#94dcff', '#ffffff'],
    lava:     ['#3d0c00', '#8a2204', '#d9480f', '#ffa94d', '#fff3bf'],
    solar:    ['#4d3800', '#a67c00', '#ffe033', '#fff799', '#ffffff'],
    teal:     ['#063b42', '#0e7480', '#20b2aa', '#7ce8df', '#e6fffa'],
    abyss:    ['#061438', '#0e2d78', '#1c58c4', '#63a4ff', '#d6ecff'],
    steam:    ['#2a3a4a', '#5c7a99', '#9ab8d9', '#dceeff', '#ffffff'],
    emerald:  ['#073b18', '#127834', '#28c760', '#8cf2ad', '#e6fff0'],
    blossom:  ['#5e1432', '#b03060', '#ff6996', '#ffb6cf', '#fff0f5'],
    plasma:   ['#0b2c3d', '#156280', '#29d8db', '#a6ffff', '#ffffff'],
    violet:   ['#20063b', '#4d148c', '#8833e6', '#c694ff', '#f3e6ff'],
    psyshock: ['#480854', '#9a18a8', '#f042e8', '#ffa6ff', '#ffffff'],
    psybeam:  ['#1e1252', '#4c2db8', '#ff42b3', '#5cf2ff', '#ffffff'],
    indigo:   ['#120c3c', '#2a2280', '#544ce0', '#9ea6ff', '#ebedff'],
    frost:    ['#0c3a54', '#1d749e', '#5ce1e6', '#c2f7ff', '#ffffff'],
    venom:    ['#183606', '#3d7a10', '#7ed321', '#c4f576', '#f2ffd9'],
    amber:    ['#4a2800', '#965400', '#e88b00', '#ffc44d', '#fff0c2'],
    silver:   ['#2a3342', '#64748b', '#a8b8cf', '#e2ebf5', '#ffffff'],
    obsidian: ['#0a0612', '#241838', '#4a326e', '#9274c4', '#e0d4f7'],
    rose:     ['#5a0a2e', '#a81e5c', '#ff4d94', '#ffa3c7', '#ffe6f0'],
    pearl:    ['#3d2842', '#805a8a', '#d4a6e0', '#f5d9ff', '#ffffff']
  };
  const IDX = { o: 0, d: 1, m: 2, l: 3, w: 4 };
  const H = (a, b, c) => G.U.hash(a, b, c);

  // ---------------- lienzo de píxeles ----------------
  // Las formas escriben letras (o d m l w, o L = claro semitransparente);
  // luego se colorean con la paleta.

  function grid(w, h) {
    const g = Array.from({ length: h }, () => Array(w).fill(null));
    return {
      w, h, g,
      set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c; },
      get(x, y) { return x >= 0 && y >= 0 && x < w && y < h ? g[y][x] : null; },
      fill(fn) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y); if (c) g[y][x] = c; } },
      // Contorno de 1 px alrededor de lo opaco, como en los sprites de PMD.
      outline() {
        const marks = [];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (g[y][x]) continue;
          if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const c = this.get(x + a, y + b); return c && c !== 'o'; })) marks.push([x, y]);
        }
        for (const [x, y] of marks) g[y][x] = 'o';
      },
      line(x0, y0, x1, y1, c, thick = 0, side = null) {
        const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1;
        for (let i = 0; i <= n; i++) {
          const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
          if (thick) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!this.get(Math.round(x + a), Math.round(y + b))) this.set(x + a, y + b, side || c);
          this.set(x, y, c);
        }
      },
      arc(cx, cy, r, a0, a1, c) {
        const n = Math.ceil(r * Math.abs(a1 - a0) * 2) + 2;
        for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; this.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r, c); }
      }
    };
  }

  // ---------------- formas ----------------
  // Todas miran hacia la DERECHA (se rotan al dibujar si son direccionales).

  const SHAPES = {
    fire: { w: 15, h: 11, frames: 3, dir: true, gen(P, f) {
      const cx = 10.5, cy = 5;
      for (let x = 1; x <= 9; x++) {                               // cola que parpadea
        const t = (x - 1) / 8;
        const th = 0.5 + t * 2.6 + (H(x, f, 3) - 0.5) * 1.3;
        const yc = cy + Math.sin(x * 1.4 + f * 2.1) * 0.8 * (1 - t);
        for (let y = 0; y < P.h; y++) {
          const d = Math.abs(y - yc);
          if (d > th || (t < 0.3 && H(x, y + f * 7, 5) < 0.4)) continue;
          P.set(x, y, d < th * 0.4 && t > 0.3 ? 'l' : 'm');
        }
      }
      P.fill((x, y) => {                                           // cabeza
        const d = Math.hypot(x - cx, (y - cy) * 1.1);
        return d < 1.3 ? 'w' : d < 2.4 ? 'l' : d < 3.5 ? 'm' : null;
      });
      P.outline();
    } },
    drop: { w: 13, h: 9, dir: true, gen(P) {
      for (let x = 2; x <= 7; x++) {
        const th = (x - 2) / 5 * 2.6;
        for (let y = 0; y < P.h; y++) { const d = Math.abs(y - 4); if (d <= th) P.set(x, y, d < th * 0.5 ? 'l' : 'm'); }
      }
      P.fill((x, y) => { const d = Math.hypot(x - 8.5, y - 4); return d < 1.6 ? 'l' : d < 3.3 ? 'm' : null; });
      P.set(9, 2, 'w'); P.set(10, 3, 'w');
      P.outline();
    } },
    bubble: { w: 11, h: 11, frames: 2, gen(P, f) {
      const rx = 4.3 + f * 0.3, ry = 4.3 - f * 0.3;
      P.fill((x, y) => { const e = Math.hypot((x - 5) / rx, (y - 5) / ry); return e <= 1 ? (e > 0.76 ? 'm' : 'L') : null; });
      P.set(3, 3, 'w'); P.set(4, 3, 'w'); P.set(3, 4, 'w'); P.set(7, 7, 'l');
      P.outline();
    } },
    leaf: { w: 12, h: 7, spin: true, gen(P) {
      P.fill((x, y) => { const dx = Math.abs(x - 5.5) / 5.6, dy = (y - 3) / 2.7; return dx + dy * dy <= 1 ? (y < 3 ? 'l' : 'm') : null; });
      for (let x = 2; x <= 9; x++) P.set(x, 3, 'd');
      P.set(4, 2, 'w');
      P.outline();
    } },
    bolt: { w: 15, h: 10, frames: 2, dir: true, gen(P, f) {
      const pts = f ? [[0, 3], [4, 7], [7, 2], [10, 7], [14, 4]] : [[0, 6], [4, 2], [7, 7], [10, 2], [14, 5]];
      for (let i = 0; i < pts.length - 1; i++) P.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 'w', 1, 'l');
      P.outline();
    } },
    shard: { w: 13, h: 7, dir: true, gen(P) {
      P.fill((x, y) => Math.abs(x - 6) / 6.2 + Math.abs(y - 3) / 3.4 <= 1 ? (y < 3 ? 'l' : 'm') : null);
      for (let x = 6; x <= 11; x++) P.set(x, 3, 'w');
      P.set(4, 2, 'w');
      P.outline();
    } },
    rock: { w: 12, h: 11, frames: 3, spin: true, gen(P, f) {
      const r = [0, 1, 2, 3, 4, 5, 6].map(i => 3.6 + H(i, f, 9) * 1.4);
      P.fill((x, y) => {
        const dx = x - 5.5, dy = y - 5, a = (Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI) * 6;
        const i = Math.floor(a), t = a - i;
        const R = r[i] * (1 - t) + r[(i + 1) % 6] * t;
        const d = Math.hypot(dx, dy);
        if (d > R) return null;
        const lit = (-dx * 0.6 - dy * 0.8) / R;
        return lit > 0.35 ? 'l' : lit > -0.3 ? 'm' : 'd';
      });
      P.set(6, 5, 'd'); P.set(7, 6, 'd'); P.set(4, 3, 'w');
      P.outline();
    } },
    blob: { w: 12, h: 11, frames: 2, gen(P, f) {
      P.fill((x, y) => {
        const dx = x - 5.5, dy = y - 4.8, a = Math.atan2(dy, dx);
        const R = 3.9 + Math.sin(a * 3 + f * 2) * 0.5;
        const d = Math.hypot(dx, dy);
        if (d > R) return null;
        const lit = (-dx * 0.6 - dy * 0.8) / R;
        return lit > 0.4 ? 'l' : lit > -0.35 ? 'm' : 'd';
      });
      P.set(4, 3, 'w'); P.set(3, 3, 'w');
      P.set(6, 9, 'm'); if (f) P.set(6, 10, 'm');                   // gota que cuelga
      P.outline();
    } },
    needle: { w: 13, h: 5, dir: true, gen(P) {
      for (let x = 1; x <= 9; x++) P.set(x, 2, 'm');
      for (let x = 3; x <= 8; x++) P.set(x, 1, 'l');
      P.set(10, 2, 'w'); P.set(11, 2, 'w');
      P.set(1, 1, 'd'); P.set(1, 3, 'd');
      P.outline();
    } },
    star: { w: 11, h: 11, frames: 2, spin: true, gen(P, f) {
      const L = f ? 3 : 4;
      for (let i = -L; i <= L; i++) { P.set(5 + i, 5, Math.abs(i) === L ? 'm' : 'l'); P.set(5, 5 + i, Math.abs(i) === L ? 'm' : 'l'); }
      const D = f ? 2 : 1;
      for (let i = 1; i <= D; i++) for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) P.set(5 + a * i, 5 + b * i, 'l');
      P.set(5, 5, 'w'); P.set(4, 5, 'w'); P.set(6, 5, 'w'); P.set(5, 4, 'w'); P.set(5, 6, 'w');
    } },
    streak: { w: 15, h: 5, dir: true, gen(P) {
      for (let x = 0; x < 15; x++) P.set(x, 2, x < 4 ? 'd' : x < 8 ? 'm' : x < 12 ? 'l' : 'w');
      for (let x = 7; x <= 12; x++) { P.set(x, 1, 'l'); P.set(x, 3, 'm'); }
      P.set(13, 1, 'w'); P.set(13, 3, 'w');
    } },
    wind: { w: 13, h: 11, frames: 2, spin: true, gen(P, f) {
      P.arc(6, 5, 4.6, -0.6 + f * 0.7, 2.9 + f * 0.7, 'l');
      P.arc(6, 5, 3.6, -0.3 + f * 0.7, 2.2 + f * 0.7, 'w');
      P.arc(6, 5, 2.2, 1.8 + f, 4.6 + f, 'l');
    } },
    web: { w: 11, h: 11, spin: true, gen(P) {
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; P.line(5, 5, 5 + Math.cos(a) * 5, 5 + Math.sin(a) * 5, 'l'); }
      for (const r of [2.4, 4.4]) for (let k = 0; k < 8; k++) {
        const a0 = k * Math.PI / 4, a1 = (k + 1) * Math.PI / 4;
        P.line(5 + Math.cos(a0) * r, 5 + Math.sin(a0) * r, 5 + Math.cos(a1) * r, 5 + Math.sin(a1) * r, 'w');
      }
    } },
    ring: { w: 13, h: 13, frames: 2, gen(P, f) {
      P.fill((x, y) => {
        const d = Math.hypot(x - 6, y - 6);
        if (Math.abs(d - (5 + f * 0.6)) < 0.75) return 'm';
        if (Math.abs(d - (3 + f * 0.5)) < 0.7) return 'l';
        return null;
      });
      P.set(6, 6, 'w');
    } },
    crescent: { w: 12, h: 11, dir: true, gen(P) {
      P.fill((x, y) => {
        const a = Math.hypot(x - 6.5, y - 5), b = Math.hypot(x - 3.8, y - 5);
        if (a > 4.8 || b < 4.2) return null;
        return b < 5.1 ? 'l' : 'm';
      });
      P.outline();
    } },
    note: { w: 11, h: 11, dir: true, gen(P) {
      P.arc(1, 5, 2.2, -0.7, 0.7, 'w');
      P.arc(1, 5, 4.6, -0.6, 0.6, 'l');
      P.arc(1, 5, 7.2, -0.5, 0.5, 'm');
    } },
    impact: { w: 15, h: 15, frames: 2, gen(P, f) {
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + (f ? Math.PI / 8 : 0), L = (k % 2 ? 3.5 : 6) * (f ? 1 : 0.75);
        P.line(7, 7, 7 + Math.cos(a) * L, 7 + Math.sin(a) * L, 'l');
        P.set(7 + Math.cos(a) * L, 7 + Math.sin(a) * L, 'm');
      }
      P.fill((x, y) => Math.hypot(x - 7, y - 7) < 1.8 ? 'w' : null);
    } },
    claw: { w: 13, h: 13, gen(P) {
      for (let i = 0; i < 3; i++) P.line(1 + i * 3.5, 11, 6 + i * 3.5, 1, 'w', 1, 'l');
      P.outline();
    } },
    jaws: { w: 13, h: 11, frames: 2, gen(P, f) {
      const gap = f ? 0 : 2;
      for (let x = 1; x <= 11; x++) { P.set(x, 1, 'm'); P.set(x, 9, 'm'); }
      for (let t = 0; t < 4; t++) {
        const x = 2 + t * 3;
        P.set(x, 2, 'w'); P.set(x + 1, 2, 'w'); P.set(x, 3, 'w'); P.set(x + 1, 3, 'l');
        if (!gap) { P.set(x, 4, 'w'); }
        P.set(x + 1, 8, 'w'); P.set(x + 2, 8, 'w'); P.set(x + 1, 7, 'w'); P.set(x + 2, 7, 'l');
        if (!gap) P.set(x + 1, 6, 'w');
      }
      P.outline();
    } },
    arrow: { w: 7, h: 9, gen(P) {
      for (let y = 0; y < 4; y++) for (let x = 3 - y; x <= 3 + y; x++) P.set(x, y, x === 3 - y ? 'w' : 'l');
      for (let y = 4; y < 9; y++) for (let x = 2; x <= 4; x++) P.set(x, y, x === 2 ? 'w' : 'm');
      P.outline();
    } },
    ball: { w: 11, h: 11, frames: 2, gen(P, f) {
      P.fill((x, y) => { const d = Math.hypot(x - 5, y - 5); return d < 1.5 ? 'w' : d < 2.9 ? 'l' : d < 4.2 + f * 0.3 ? 'm' : null; });
      P.set(3, 3, 'w');
      P.outline();
    } },
    shadow: { w: 13, h: 13, frames: 3, gen(P, f) {
      P.fill((x, y) => { const d = Math.hypot(x - 6, y - 6); return d < 1.6 ? 'l' : d < 3 ? 'm' : d < 4.4 ? 'd' : null; });
      for (let k = 0; k < 6; k++) {                                 // jirones de sombra
        const a = k * 1.05 + f * 0.7, r = 4.8 + H(k, f, 4) * 1.4;
        P.set(6 + Math.cos(a) * r, 6 + Math.sin(a) * r, 'm');
      }
      P.set(5, 5, 'w');
      P.outline();
    } },
    heart: { w: 9, h: 8, gen(P) {
      ['.ll...ll.', 'lwll.llll', 'lllllllll', 'lllllllll', '.lllllll.', '..lllll..', '...lll...', '....l....']
        .forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') P.set(x, y, c === 'w' ? 'w' : 'l'); }));
      P.outline();
    } },
    eye: { w: 15, h: 11, frames: 2, gen(P, f) {
      P.fill((x, y) => {
        const dx = Math.abs(x - 7) / 6.2, dy = Math.abs(y - 5) / (f ? 3.8 : 4.2);
        if (dx + Math.pow(dy, 1.35) > 1) return null;
        const iris = Math.hypot(x - 7, y - 5);
        if (iris < 1.35) return 'w';
        if (iris < 2.6) return 'd';
        return iris < 3.6 ? 'l' : 'm';
      });
      P.set(6, 4, 'w');
      P.outline();
    } },
    fist: { w: 13, h: 11, frames: 2, dir: true, gen(P, f) {
      const sh = f ? 1 : 0;
      P.fill((x, y) => {
        if (x >= 1 + sh && x <= 4 + sh && y >= 3 && y <= 7) return y < 5 ? 'm' : 'd';
        if (x >= 4 + sh && x <= 10 + sh && y >= 2 && y <= 8) return x > 8 + sh ? 'w' : y < 5 ? 'l' : 'm';
        return null;
      });
      P.set(9 + sh, 3, 'd'); P.set(9 + sh, 5, 'd'); P.set(9 + sh, 7, 'd');
      P.outline();
    } },
    wave: { w: 13, h: 15, frames: 2, dir: true, gen(P, f) {
      for (let y = 1; y <= 13; y++) {
        const arc = Math.sin((y - 1) / 12 * Math.PI);
        const x1 = 6 + arc * 4.5 + (f ? 0.5 : 0);
        const x0 = Math.max(1, x1 - 4.2 * arc - 1.5);
        for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
          P.set(x, y, x >= x1 - 1 ? 'w' : x >= x1 - 2.5 ? 'l' : 'm');
        }
      }
      P.outline();
    } },
    flower: { w: 11, h: 11, frames: 2, spin: true, gen(P, f) {
      for (let k = 0; k < 5; k++) {
        const a = k * 1.2566 + (f ? 0.25 : 0);
        const px = 5 + Math.cos(a) * 3.1, py = 5 + Math.sin(a) * 3.1;
        P.fill((x, y) => Math.hypot(x - px, y - py) < 1.65 ? 'm' : null);
        P.set(Math.round(px), Math.round(py), 'l');
      }
      P.set(5, 5, 'w'); P.set(5, 4, 'w'); P.set(4, 5, 'w');
      P.outline();
    } },
    bone: { w: 13, h: 7, spin: true, gen(P) {
      for (let x = 2; x <= 10; x++) { P.set(x, 3, 'l'); P.set(x, 4, 'm'); }
      for (const bx of [2, 10]) for (const by of [2, 4]) { P.set(bx, by, 'w'); P.set(bx + (bx < 5 ? -1 : 1), by, 'l'); }
      P.outline();
    } },
    blade: { w: 15, h: 9, dir: true, gen(P) {
      P.fill((x, y) => {
        const dy = Math.abs(y - 4);
        const half = x < 4 ? x * 0.5 : x < 11 ? 2.6 - (x - 4) * 0.12 : (14 - x) * 0.55;
        if (dy > half) return null;
        return y <= 3 ? 'w' : y === 4 ? 'l' : 'm';
      });
      P.outline();
    } },
    shuriken: { w: 11, h: 11, spin: true, gen(P) {
      for (let i = -4; i <= 4; i++) { P.set(5 + i, 5, 'l'); P.set(5, 5 + i, 'l'); }
      P.set(6, 4, 'w'); P.set(4, 6, 'w'); P.set(6, 6, 'm'); P.set(4, 4, 'm');
      P.set(5, 5, 'd');
      P.outline();
    } },
    shield: { w: 11, h: 11, frames: 2, gen(P, f) {
      P.fill((x, y) => {
        const dx = Math.abs(x - 5);
        const w = y < 2 ? 0 : y < 6 ? 3.8 : 3.8 - (y - 5) * 0.85;
        if (dx > w || y > 9) return null;
        return f && x === 4 && y <= 5 ? 'w' : dx < 2 ? 'l' : 'm';
      });
      P.outline();
    } },
    coin: { w: 9, h: 9, frames: 2, spin: true, gen(P, f) {
      const rx = f ? 2.2 : 3.4;
      P.fill((x, y) => Math.hypot((x - 4) / rx, (y - 4) / 3.4) <= 1 ? (x < 4 ? 'w' : 'l') : null);
      P.set(4, 3, 'm'); P.set(4, 4, 'm'); P.set(4, 5, 'm');
      P.outline();
    } },
    swarm: { w: 13, h: 11, frames: 2, dir: true, gen(P, f) {
      const pts = f ? [[3, 3], [8, 2], [6, 6], [10, 7]] : [[4, 2], [9, 4], [5, 7], [9, 8]];
      for (const [x, y] of pts) { P.set(x, y, 'l'); P.set(x - 1, y, 'm'); P.set(x, y - 1, 'w'); }
      P.outline();
    } },
    snow: { w: 11, h: 11, frames: 2, spin: true, gen(P, f) {
      for (let i = -4; i <= 4; i++) { P.set(5 + i, 5, Math.abs(i) > 2 ? 'w' : 'l'); P.set(5, 5 + i, Math.abs(i) > 2 ? 'w' : 'l'); }
      const d = f ? 3 : 2;
      for (let i = -d; i <= d; i++) { P.set(5 + i, 5 + i, 'l'); P.set(5 + i, 5 - i, 'l'); }
      P.set(5, 5, 'w');
    } },
    psi: { w: 13, h: 13, frames: 2, gen(P, f) {
      P.arc(6, 6, 5.1, f ? 0.3 : 0, Math.PI * 1.6 + (f ? 0.3 : 0), 'm');
      P.arc(6, 6, 3.2, f ? 1.8 : 1.2, Math.PI * 1.4 + (f ? 1.8 : 1.2), 'l');
      P.set(6, 6, 'w'); P.set(5, 6, 'l'); P.set(7, 6, 'l');
      P.outline();
    } },
    shockwave: { w: 15, h: 11, frames: 2, dir: true, gen(P, f) {
      for (let x = 2; x <= 12; x++) {
        const ySpan = (x - 2) < 6 ? (x - 2) * 0.75 : (12 - x) * 0.6;
        for (let y = 0; y < P.h; y++) {
          const dy = Math.abs(y - 5);
          if (dy <= ySpan + (f ? 0.4 : 0)) P.set(x, y, dy < 1.2 ? 'w' : x > 7 ? 'l' : 'm');
        }
      }
      P.outline();
    } },
    spiral: { w: 13, h: 13, frames: 2, spin: true, gen(P, f) {
      for (let a = 0; a < 18; a++) {
        const th = a * 0.36 + (f ? 0.5 : 0), r = a * 0.28;
        P.set(6 + Math.cos(th) * r, 6 + Math.sin(th) * r, a < 5 ? 'w' : a < 12 ? 'l' : 'm');
      }
      P.outline();
    } },
    prism: { w: 13, h: 9, dir: true, gen(P) {
      P.fill((x, y) => {
        const dx = Math.abs(x - 6) / 5.5, dy = Math.abs(y - 4) / 3.4;
        if (dx + dy > 1) return null;
        return y < 4 ? (x > 6 ? 'w' : 'l') : (x > 6 ? 'l' : 'm');
      });
      P.outline();
    } },
    portal: { w: 13, h: 13, frames: 2, spin: true, gen(P, f) {
      P.fill((x, y) => {
        const d = Math.hypot(x - 6, y - 6);
        if (d < 1.8) return 'o';
        if (d < 3.4) return 'd';
        if (d < 4.9 + (f ? 0.3 : 0)) return (Math.atan2(y - 6, x - 6) + f) > 0 ? 'l' : 'm';
        return null;
      });
      P.set(3, 4, 'w'); P.set(9, 8, 'w');
      P.outline();
    } },
    moon: { w: 11, h: 11, frames: 2, gen(P, f) {
      P.fill((x, y) => {
        const a = Math.hypot(x - 5, y - 5), b = Math.hypot(x - 7.3, y - 4.5);
        if (a > 4.3 || b < 3.0) return null;
        return a > 3.2 ? (f ? 'w' : 'l') : 'm';
      });
      P.set(3, 3, 'w'); P.set(3, 7, 'l');
      P.outline();
    } },
    crown: { w: 15, h: 15, frames: 2, spin: true, gen(P, f) {
      for (let k = 0; k < 8; k++) {
        const a = k * 0.7854 + (f ? 0.2 : 0), L = k % 2 ? 4.5 : 6.2;
        P.line(7, 7, 7 + Math.cos(a) * L, 7 + Math.sin(a) * L, k % 2 ? 'l' : 'm');
      }
      P.fill((x, y) => Math.hypot(x - 7, y - 7) < 2.2 ? 'w' : null);
      P.outline();
    } },
    plume: { w: 13, h: 11, frames: 2, gen(P, f) {
      P.fill((x, y) => {
        const d = Math.hypot((x - 6) / 5.2, (y - 5.5) / 3.8);
        return d <= 1 ? (y < 4 ? 'w' : d < 0.65 ? 'l' : 'm') : null;
      });
      if (f) { P.set(3, 2, 'l'); P.set(9, 2, 'l'); } else { P.set(6, 1, 'w'); }
      P.outline();
    } },
    soccer: { w: 11, h: 11, frames: 2, spin: true, gen(P, f) {
      P.fill((x, y) => Math.hypot(x - 5, y - 5) <= 4.3 ? (y < 4 ? 'w' : 'l') : null);
      P.set(5, 5, 'd'); P.set(4, 5, 'd'); P.set(6, 5, 'd'); P.set(5, 4, 'd');
      P.set(f ? 3 : 7, 3, 'm'); P.set(f ? 7 : 3, 7, 'm');
      P.outline();
    } },
    phoenix: { w: 15, h: 11, frames: 2, dir: true, gen(P, f) {
      for (let y = 1; y <= 9; y++) {
        const sweep = Math.abs(y - 5);
        for (let x = 2; x <= 12 - sweep; x++) P.set(x, y, x > 8 ? 'w' : sweep < 2 ? 'l' : 'm');
      }
      if (f) P.set(13, 5, 'w');
      P.outline();
    } },
    wisp: { w: 11, h: 13, frames: 2, gen(P, f) {
      for (let y = 1; y <= 11; y++) {
        const w = y < 5 ? (5 - y) * 0.55 + 1.5 : 3.4 - (y - 5) * 0.35;
        const ox = y < 4 ? (f ? 1 : -1) : 0;
        for (let x = 0; x < P.w; x++) if (Math.abs(x - 5 - ox) <= w) P.set(x, y, y > 6 && Math.abs(x - 5) < 1.5 ? 'w' : y < 5 ? 'l' : 'm');
      }
      P.outline();
    } },
    crossflare: { w: 13, h: 13, frames: 2, gen(P, f) {
      const r = f ? 5 : 4;
      for (let i = -r; i <= r; i++) {
        P.set(6 + i, 6, Math.abs(i) < 2 ? 'w' : 'l');
        P.set(6, 6 + i, Math.abs(i) < 2 ? 'w' : 'l');
        P.set(6 + i, 5, 'm'); P.set(5, 6 + i, 'm');
      }
      P.outline();
    } },
    spout: { w: 15, h: 9, frames: 2, dir: true, gen(P, f) {
      for (let x = 1; x <= 13; x++) {
        const w = 1.4 + (x / 13) * 2.1 + (f && x % 3 === 0 ? 0.5 : 0);
        for (let y = 0; y < P.h; y++) if (Math.abs(y - 4) <= w) P.set(x, y, Math.abs(y - 4) < 1 ? 'w' : x > 9 ? 'l' : 'm');
      }
      P.outline();
    } },
    snipe: { w: 15, h: 5, dir: true, gen(P) {
      for (let x = 1; x <= 13; x++) P.set(x, 2, x > 9 ? 'w' : 'l');
      P.set(10, 1, 'm'); P.set(10, 3, 'm'); P.set(11, 1, 'l'); P.set(11, 3, 'l');
      P.outline();
    } },
    sparkorb: { w: 11, h: 11, frames: 2, gen(P, f) {
      P.fill((x, y) => { const d = Math.hypot(x - 5, y - 5); return d < 1.6 ? 'w' : d < 3.4 ? 'l' : null; });
      const o = f ? 1 : 0;
      P.set(1 + o, 5, 'w'); P.set(9 - o, 5, 'w'); P.set(5, 1 + o, 'w'); P.set(5, 9 - o, 'w');
      P.outline();
    } },
    plasmabolt: { w: 15, h: 11, frames: 2, dir: true, gen(P, f) {
      const sh = f ? 1 : -1;
      P.line(1, 5, 8, 5, 'w', 1, 'l');
      P.line(8, 5, 13, 3 + sh, 'w');
      P.line(8, 5, 13, 7 - sh, 'l');
      P.outline();
    } },
    feather: { w: 13, h: 9, dir: true, gen(P) {
      P.fill((x, y) => { const dx = (x - 6) / 5.4, dy = (y - 4) / 2.6; return dx * dx + dy * dy <= 1 ? (y < 4 ? 'w' : 'l') : null; });
      for (let x = 1; x <= 11; x++) P.set(x, 4, x > 8 ? 'w' : 'm');
      P.outline();
    } },
    cyclone: { w: 13, h: 13, frames: 2, gen(P, f) {
      for (let y = 1; y <= 11; y++) {
        const w = (12 - y) * 0.42 + 0.8, ox = Math.sin(y * 0.8 + f * 3) * 1.1;
        for (let x = 0; x < P.w; x++) if (Math.abs(x - 6 - ox) <= w) P.set(x, y, y < 4 ? 'w' : y < 8 ? 'l' : 'm');
      }
      P.outline();
    } },
    petal: { w: 11, h: 9, spin: true, gen(P) {
      P.fill((x, y) => {
        const dx = (x - 5.5) / 4.4, dy = (y - 4) / 3.1;
        return dx * dx + dy * dy <= 1 && (x > 2 || Math.abs(y - 4) < 2) ? (y < 3 ? 'w' : 'l') : null;
      });
      P.set(2, 4, 'm');
      P.outline();
    } },
    seed: { w: 11, h: 9, dir: true, gen(P) {
      P.fill((x, y) => {
        const dx = (x - 5) / 4.2, dy = (y - 4) / 2.8;
        return dx * dx + dy * dy <= 1 ? (x % 2 === 0 ? 'm' : 'l') : null;
      });
      P.set(7, 3, 'w');
      P.outline();
    } },
    sword: { w: 15, h: 9, dir: true, gen(P) {
      for (let x = 4; x <= 13; x++) { P.set(x, 4, x > 10 ? 'w' : 'l'); P.set(x, 3, 'w'); P.set(x, 5, 'm'); }
      for (let y = 1; y <= 7; y++) P.set(4, y, 'd');
      for (let x = 1; x <= 3; x++) P.set(x, 4, 'm');
      P.outline();
    } },
    hammer: { w: 13, h: 11, spin: true, gen(P) {
      P.fill((x, y) => {
        if (x >= 2 && x <= 10 && y >= 1 && y <= 5) return y < 3 ? 'w' : x < 6 ? 'l' : 'm';
        if (x >= 5 && x <= 7 && y >= 6 && y <= 9) return 'd';
        return null;
      });
      P.outline();
    } },
    gear: { w: 11, h: 11, frames: 2, spin: true, gen(P, f) {
      for (let k = 0; k < 6; k++) { const a = k * 1.047 + (f ? 0.52 : 0); P.line(5, 5, 5 + Math.cos(a) * 4.6, 5 + Math.sin(a) * 4.6, 'l'); }
      P.fill((x, y) => { const d = Math.hypot(x - 5, y - 5); return d < 1.3 ? 'o' : d < 3.1 ? 'w' : null; });
      P.outline();
    } },
    leek: { w: 15, h: 7, dir: true, gen(P) {
      for (let x = 1; x <= 6; x++) { P.set(x, 3, 'w'); P.set(x, 2, 'l'); P.set(x, 4, 'l'); }
      for (let x = 7; x <= 13; x++) { P.set(x, 3, 'm'); P.set(x, 2, 'l'); }
      P.outline();
    } },
    horn: { w: 15, h: 9, dir: true, gen(P) {
      for (let x = 1; x <= 13; x++) {
        const t = (x - 1) / 12, th = (1 - t) * 2.8 + 0.3, cy = 4 - t * 1.4;
        for (let y = 0; y < P.h; y++) if (Math.abs(y - cy) <= th) P.set(x, y, x > 10 ? 'w' : y < cy ? 'l' : 'm');
      }
      P.outline();
    } },
    spike: { w: 11, h: 11, gen(P) {
      P.line(5, 1, 5, 9, 'l'); P.line(1, 5, 9, 5, 'l');
      P.set(5, 5, 'w'); P.set(5, 1, 'w'); P.set(9, 5, 'w');
      P.outline();
    } },
    phantom: { w: 13, h: 13, frames: 2, gen(P, f) {
      P.fill((x, y) => {
        const d = Math.hypot(x - 6, y - 5);
        return d < 4.2 ? 'm' : y > 7 && y < 11 && x >= 3 && x <= 9 && ((x + (f ? 1 : 0)) % 2 === 0) ? 'd' : null;
      });
      P.set(4, 5, 'w'); P.set(8, 5, 'w');
      P.outline();
    } },
    blackhole: { w: 13, h: 13, frames: 2, gen(P, f) {
      P.fill((x, y) => {
        const d = Math.hypot(x - 6, y - 6);
        if (d < 2.8) return 'o';
        if (d < 4.0) return 'd';
        if (d < 5.0 + (f ? 0.3 : 0)) return 'l';
        return null;
      });
      P.set(2, 6, 'w'); P.set(10, 6, 'w');
    } },
    chain: { w: 13, h: 7, dir: true, gen(P) {
      P.line(1, 3, 5, 3, 'l', 1, 'm');
      P.line(7, 3, 11, 3, 'w', 1, 'l');
      P.set(6, 3, 'd');
      P.outline();
    } },
    diamond: { w: 11, h: 11, frames: 2, spin: true, gen(P, f) {
      P.fill((x, y) => {
        const d = Math.abs(x - 5) / 4.3 + Math.abs(y - 5) / 4.6;
        return d <= 1 ? ((x < 5 && y < 5) || f ? 'w' : x < 5 ? 'l' : 'm') : null;
      });
      P.outline();
    } },
    quake: { w: 13, h: 13, frames: 2, gen(P, f) {
      for (let y = f ? 2 : 1; y <= 11; y++) {
        const w = (y - 1) * 0.42;
        for (let x = 0; x < P.w; x++) if (Math.abs(x - 6) <= w) P.set(x, y, x < 6 ? 'l' : 'm');
      }
      P.set(6, 2, 'w');
      P.outline();
    } },
    icicle: { w: 15, h: 7, dir: true, gen(P) {
      for (let x = 1; x <= 13; x++) {
        const th = (1 - (x - 1) / 13) * 2.5 + 0.3;
        for (let y = 0; y < P.h; y++) if (Math.abs(y - 3) <= th) P.set(x, y, x > 9 ? 'w' : y < 3 ? 'l' : 'm');
      }
      P.outline();
    } },
    music: { w: 11, h: 11, frames: 2, gen(P, f) {
      const sh = f ? 1 : 0;
      P.fill((x, y) => Math.hypot(x - 3.5, y - 7.5 + sh) < 1.8 ? 'l' : null);
      P.line(5, 2 + sh, 5, 7 + sh, 'w');
      P.line(5, 2 + sh, 8, 3 + sh, 'l');
      P.outline();
    } },
    kick: { w: 13, h: 11, dir: true, gen(P) {
      P.fill((x, y) => {
        if (x >= 2 && x <= 7 && y >= 2 && y <= 6) return 'm';
        if (x >= 6 && x <= 11 && y >= 5 && y <= 8) return x > 9 ? 'w' : 'l';
        return null;
      });
      P.outline();
    } },
    axe: { w: 13, h: 11, dir: true, gen(P) {
      P.fill((x, y) => {
        if (x >= 2 && x <= 6 && y >= 4 && y <= 6) return 'd';
        if (x >= 6 && x <= 11 && Math.abs(y - 5) <= (x - 5) * 0.85) return x > 9 ? 'w' : 'l';
        return null;
      });
      P.outline();
    } },
    sun: { w: 13, h: 13, frames: 2, spin: true, gen(P, f) {
      for (let k = 0; k < 8; k++) { const a = k * 0.7854 + (f ? 0.39 : 0); P.line(6, 6, 6 + Math.cos(a) * 5.4, 6 + Math.sin(a) * 5.4, 'l'); }
      P.fill((x, y) => Math.hypot(x - 6, y - 6) < 2.6 ? 'w' : null);
      P.outline();
    } },
    doll: { w: 11, h: 11, frames: 2, gen(P, f) {
      const y0 = f ? 1 : 0;
      P.fill((x, y) => {
        if (Math.hypot(x - 5, y - 3 - y0) < 2.4) return 'l';
        if (Math.hypot((x - 5) / 3.2, (y - 7 - y0) / 2.2) <= 1) return 'm';
        return null;
      });
      P.set(4, 3 + y0, 'o'); P.set(6, 3 + y0, 'o');
      P.outline();
    } }
  };

  // ---------------- caché y dibujo ----------------

  const cache = new Map();
  const rotCache = new Map();
  const MAX_ROT_CACHE = 900;
  const EMPTY_OPTS = {};
  const moveCache = new Map();
  const typeCache = new Map();

  function rotSprite(shape, pal, frame, q16) {
    const S = SHAPES[shape] || SHAPES.ball;
    const f = (frame | 0) % (S.frames || 1);
    const k = shape + '|' + pal + '|' + f + '|' + q16;
    let rc = rotCache.get(k);
    if (rc) return rc;
    const cv = sprite(shape, pal, f);
    const sz = Math.ceil(Math.hypot(S.w, S.h)) * PX;
    rc = document.createElement('canvas');
    rc.width = sz; rc.height = sz;
    const c = rc.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.translate(sz / 2, sz / 2);
    c.rotate(q16 * (Math.PI / 8));
    c.drawImage(cv, -S.w * PX / 2, -S.h * PX / 2, S.w * PX, S.h * PX);
    if (rotCache.size >= MAX_ROT_CACHE) rotCache.delete(rotCache.keys().next().value);
    rotCache.set(k, rc);
    return rc;
  }

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
  }

  function sprite(shape, pal, frame = 0) {
    const S = SHAPES[shape] || SHAPES.ball;
    const f = (frame | 0) % (S.frames || 1);
    const k = shape + '|' + pal + '|' + f;
    let cv = cache.get(k);
    if (cv) return cv;
    const P = grid(S.w, S.h);
    S.gen(P, f);
    cv = document.createElement('canvas');
    cv.width = S.w; cv.height = S.h;
    const c = cv.getContext('2d');
    const colors = PAL[pal] || PAL.normal;
    for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) {
      const ch = P.g[y][x];
      if (!ch) continue;
      c.fillStyle = ch === 'L' ? rgba(colors[3], 0.5) : colors[IDX[ch]];
      c.fillRect(x, y, 1, 1);
    }
    cache.set(k, cv);
    return cv;
  }

  /** Dibuja centrado en (x, y). opts: angle, scale (1 = píxel de juego), frame, alpha. */
  function draw(ctx, shape, pal, x, y, o) {
    if (!o) o = EMPTY_OPTS;
    const S = SHAPES[shape] || SHAPES.ball;
    const f = o.frame || 0;
    const s = o.scale || 1;
    const a = o.angle || 0;
    const q16 = a ? (Math.round(a * (8 / Math.PI)) & 15) : 0;
    const prevSmooth = ctx.imageSmoothingEnabled;
    if (prevSmooth) ctx.imageSmoothingEnabled = false;
    const hasAlpha = o.alpha != null && o.alpha < 1;
    const prevAlpha = hasAlpha ? ctx.globalAlpha : 1;
    if (hasAlpha) ctx.globalAlpha = prevAlpha * o.alpha;
    const rx = Math.round(x), ry = Math.round(y);
    if (q16) {
      const rc = rotSprite(shape, pal, f, q16);
      const sz = rc.width * s;
      ctx.drawImage(rc, rx - sz / 2, ry - sz / 2, sz, sz);
    } else {
      const cv = sprite(shape, pal, f);
      const w = S.w * PX * s, h = S.h * PX * s;
      ctx.drawImage(cv, rx - w / 2, ry - h / 2, w, h);
    }
    if (hasAlpha) ctx.globalAlpha = prevAlpha;
    if (prevSmooth) ctx.imageSmoothingEnabled = prevSmooth;
  }

  function isDir(shape) { return !!(SHAPES[shape] && SHAPES[shape].dir); }
  function spins(shape) { return !!(SHAPES[shape] && SHAPES[shape].spin); }
  function frames(shape) { return (SHAPES[shape] && SHAPES[shape].frames) || 1; }

  // ---------------- cómo se ve cada movimiento ----------------
  //   proj: forma del proyectil (también novas y orbes)
  //   beam: forma que viaja por el rayo ('lightning' = zigzag)
  //   melee: extra del golpe (impact, jaws, claw, vine, feather)
  //   aura / buff: partícula que acompaña
  //   pal: paleta si no es la del tipo · trail: partículas de estela

  const MOVE = {
    // ---- Normal ----
    'tackle':            { melee: 'impact', pal: 'normal' },
    'body-slam':         { melee: 'hammer', pal: 'amber' },
    'quick-attack':      { proj: 'streak', pal: 'normal', trail: 'spark' },
    'extreme-speed':     { proj: 'streak', pal: 'gold', trail: 'spark' },
    'hyper-voice':       { proj: 'note', pal: 'pearl', trail: 'spark' },
    'hyper-beam':        { beam: 'crown', proj: 'crown', pal: 'crimson' },
    'rapid-spin':        { melee: 'spiral', pal: 'silver' },
    'protect':           { buff: 'shield', pal: 'aura' },
    'double-team':       { buff: 'doll', pal: 'indigo' },
    'explosion':         { proj: 'fire', pal: 'lava', trail: 'ember' },
    'judgment':          { beam: 'crown', proj: 'crown', pal: 'gold', trail: 'spark' },
    'techno-blast':      { beam: 'gear', pal: 'plasma' },
    'crush-grip':        { proj: 'impact', pal: 'rock', trail: 'dirt' },
    'relic-song':        { proj: 'music', pal: 'blossom', trail: 'spark' },
    'tera-starstorm':    { proj: 'diamond', pal: 'psybeam', trail: 'spark' },
    'swords-dance':      { buff: 'sword', pal: 'crimson' },
    'nasty-plot':        { buff: 'spike', pal: 'dark' },
    'agility':           { buff: 'streak', pal: 'teal' },
    'harden':            { buff: 'rock', pal: 'steel' },
    'substitute':        { proj: 'doll', pal: 'emerald' },

    // ---- Fire ----
    'ember':             { proj: 'fire', pal: 'fire', trail: 'ember' },
    'flamethrower':      { proj: 'phoenix', pal: 'fire', beam: 'fire', trail: 'ember' },
    'fire-spin':         { proj: 'spiral', pal: 'fire', trail: 'ember' },
    'heat-wave':         { proj: 'wind', pal: 'fire', trail: 'ember' },
    'will-o-wisp':       { proj: 'wisp', pal: 'bluefire', trail: 'ember' },
    'flame-wheel':       { proj: 'fire', pal: 'amber', aura: 'fire' },
    'flame-charge':      { proj: 'streak', pal: 'fire', trail: 'ember' },
    'fire-blast':        { proj: 'crossflare', pal: 'fire', trail: 'ember' },
    'sunny-day':         { buff: 'sun', pal: 'gold' },
    'fire-punch':        { proj: 'fist', pal: 'fire', melee: 'impact', trail: 'ember' },
    'lava-plume':        { proj: 'plume', pal: 'lava', trail: 'ember' },
    'sacred-fire':       { proj: 'phoenix', pal: 'gold', trail: 'ember' },
    'pyro-ball':         { proj: 'soccer', pal: 'fire', trail: 'ember' },
    'v-create':          { proj: 'fire', pal: 'crimson', melee: 'phoenix', aura: 'fire' },
    'blue-flare':        { beam: 'phoenix', pal: 'bluefire' },
    'blast-burn':        { proj: 'crossflare', pal: 'lava', trail: 'ember' },
    'magma-storm':       { proj: 'spiral', pal: 'lava', trail: 'ember' },
    'armor-cannon':      { beam: 'plume', pal: 'crimson', proj: 'plume' },
    'bitter-blade':      { melee: 'sword', pal: 'obsidian' },

    // ---- Water ----
    'water-gun':         { proj: 'drop', pal: 'water', trail: 'drip' },
    'bubble':            { proj: 'bubble', pal: 'water' },
    'hydro-pump':        { beam: 'spout', pal: 'water' },
    'aqua-ring':         { buff: 'ring', pal: 'teal' },
    'bubble-beam':       { proj: 'bubble', pal: 'teal', trail: 'bubbles' },
    'whirlpool':         { proj: 'spiral', pal: 'water', trail: 'bubbles' },
    'surf':              { proj: 'wave', pal: 'teal', trail: 'bubbles' },
    'rain-dance':        { buff: 'drop', pal: 'aura' },
    'waterfall':         { proj: 'wave', pal: 'frost', trail: 'drip' },
    'scald':             { proj: 'drop', pal: 'steam', trail: 'ember' },
    'water-pulse':       { proj: 'ring', pal: 'water', trail: 'bubbles' },
    'origin-pulse':      { proj: 'wave', pal: 'abyss', trail: 'spark' },
    'hydro-cannon':      { beam: 'spout', proj: 'spout', pal: 'abyss' },
    'snipe-shot':        { proj: 'snipe', pal: 'teal', trail: 'drip' },
    'sparkling-aria':    { proj: 'music', pal: 'teal', trail: 'bubbles' },
    'water-shuriken':    { proj: 'shuriken', pal: 'water', trail: 'drip' },
    'steam-eruption':    { beam: 'bubble', pal: 'steam', trail: 'drip' },

    // ---- Grass ----
    'vine-whip':         { melee: 'vine', pal: 'grass' },
    'razor-leaf':        { proj: 'leaf', pal: 'grass' },
    'leaf-storm':        { proj: 'leaf', pal: 'emerald' },
    'giga-drain':        { aura: 'heart', pal: 'emerald', inward: true },
    'seed-bomb':         { proj: 'seed', pal: 'grass', trail: 'petal' },
    'energy-ball':       { proj: 'ball', pal: 'grass', trail: 'spark' },
    'solar-beam':        { beam: 'sun', proj: 'sun', pal: 'solar' },
    'flower-trick':      { proj: 'flower', pal: 'blossom', trail: 'petal' },
    'frenzy-plant':      { proj: 'spike', pal: 'emerald', trail: 'dirt' },
    'seed-flare':        { proj: 'crossflare', pal: 'emerald', trail: 'petal' },
    'ivy-cudgel':        { melee: 'hammer', pal: 'emerald' },

    // ---- Electric ----
    'thunder-shock':     { proj: 'bolt', pal: 'electric', trail: 'spark' },
    'discharge':         { aura: 'plasmabolt', pal: 'electric' },
    'thunderbolt':       { beam: 'lightning', pal: 'electric' },
    'thunder-wave':      { proj: 'ring', pal: 'electric', trail: 'spark' },
    'electro-ball':      { proj: 'sparkorb', pal: 'electric', trail: 'spark' },
    'thunder':           { beam: 'lightning', proj: 'bolt', pal: 'gold', trail: 'spark' },
    'thunder-punch':     { proj: 'fist', pal: 'electric', melee: 'impact', trail: 'spark' },
    'volt-tackle':       { proj: 'bolt', pal: 'amber', melee: 'impact', trail: 'spark' },
    'bolt-strike':       { proj: 'plasmabolt', pal: 'gold', melee: 'impact', trail: 'spark' },
    'wildbolt-storm':    { beam: 'lightning', pal: 'plasma' },
    'thunder-cage':      { proj: 'chain', pal: 'electric', trail: 'spark' },
    'plasma-fists':      { proj: 'fist', pal: 'plasma', melee: 'impact', trail: 'spark' },

    // ---- Ice ----
    'ice-beam':          { beam: 'icicle', pal: 'ice' },
    'powder-snow':       { aura: 'snow', pal: 'ice' },
    'hail':              { proj: 'rock', pal: 'ice', trail: 'frost' },
    'ice-shard':         { proj: 'shard', pal: 'ice', trail: 'frost' },
    'freeze-dry':        { proj: 'diamond', pal: 'frost', trail: 'frost' },
    'blizzard':          { proj: 'snow', pal: 'frost', trail: 'frost' },
    'ice-punch':         { proj: 'fist', pal: 'ice', melee: 'impact', trail: 'frost' },
    'glaciate':          { proj: 'diamond', pal: 'ice', trail: 'frost' },
    'glacial-lance':     { proj: 'icicle', pal: 'frost', trail: 'frost' },

    // ---- Fighting ----
    'karate-chop':       { melee: 'impact', pal: 'fighting' },
    'aura-sphere':       { proj: 'ball', pal: 'aura', trail: 'spark' },
    'rolling-kick':      { melee: 'kick', pal: 'fighting' },
    'vacuum-wave':       { proj: 'shockwave', pal: 'aura', trail: 'spark' },
    'dynamic-punch':     { proj: 'fist', pal: 'fighting', trail: 'ember' },
    'drain-punch':       { proj: 'fist', pal: 'rose', melee: 'impact' },
    'secret-sword':      { proj: 'sword', pal: 'teal', trail: 'spark' },
    'meteor-assault':    { proj: 'leek', pal: 'emerald', trail: 'spark' },
    'sacred-sword':      { melee: 'sword', pal: 'aura' },
    'collision-course':  { proj: 'kick', pal: 'crimson', melee: 'impact', trail: 'ember' },

    // ---- Poison ----
    'sludge':            { proj: 'blob', pal: 'poison', trail: 'bubbles' },
    'poison-sting':      { proj: 'needle', pal: 'poison' },
    'toxic':             { proj: 'wisp', pal: 'venom', rise: true },
    'acid-spray':        { proj: 'blob', pal: 'venom', trail: 'bubbles' },
    'sludge-bomb':       { proj: 'plume', pal: 'poison', trail: 'bubbles' },
    'mortal-spin':       { melee: 'spike', pal: 'venom' },
    'malignant-chain':   { beam: 'chain', pal: 'venom', proj: 'chain' },

    // ---- Ground ----
    'mud-shot':          { proj: 'blob', pal: 'ground', trail: 'dirt' },
    'bulldoze':          { aura: 'rock', pal: 'amber', rise: true },
    'bonemerang':        { proj: 'bone', pal: 'ground' },
    'spikes':            { proj: 'spike', pal: 'ground' },
    'sand-tomb':         { proj: 'spiral', pal: 'amber', trail: 'dirt' },
    'magnitude':         { proj: 'quake', pal: 'ground', trail: 'dirt' },
    'earthquake':        { proj: 'quake', pal: 'amber', trail: 'dirt' },
    'precipice-blades':  { proj: 'blade', pal: 'lava', trail: 'dirt' },
    'thousand-arrows':   { proj: 'needle', pal: 'emerald', trail: 'dirt' },
    'sandsear-storm':    { proj: 'plume', pal: 'amber', trail: 'ember' },

    // ---- Flying ----
    'gust':              { proj: 'wind', pal: 'flying' },
    'wing-attack':       { melee: 'feather', pal: 'flying' },
    'aerial-ace':        { proj: 'streak', pal: 'flying', trail: 'spark' },
    'whirlwind':         { proj: 'spiral', pal: 'flying', trail: 'spark' },
    'air-slash':         { proj: 'blade', pal: 'flying' },
    'acrobatics':        { proj: 'feather', pal: 'teal', trail: 'spark' },
    'hurricane':         { proj: 'cyclone', pal: 'flying', trail: 'spark' },
    'aeroblast':         { beam: 'cyclone', pal: 'silver' },
    'oblivion-wing':     { beam: 'feather', pal: 'crimson' },
    'dragon-ascent':     { proj: 'phoenix', pal: 'emerald', melee: 'claw', trail: 'spark' },
    'bleakwind-storm':   { proj: 'cyclone', pal: 'frost', trail: 'frost' },

    // ---- Psychic ----
    'confusion':         { proj: 'psi', pal: 'psychic', trail: 'spark' },
    'psybeam':           { beam: 'prism', pal: 'psybeam' },
    'psychic':           { proj: 'spiral', pal: 'violet', trail: 'wisp' },
    'psycho-cut':        { proj: 'blade', pal: 'psyeye', trail: 'spark' },
    'extrasensory':      { proj: 'eye', pal: 'indigo', trail: 'wisp' },
    'mist-ball':         { proj: 'moon', pal: 'pearl', trail: 'wisp' },
    'psyshock':          { proj: 'shockwave', pal: 'psyshock', trail: 'wisp' },
    'rest':              { buff: 'moon', pal: 'psychic' },
    'reflect':           { buff: 'prism', pal: 'gold' },
    'light-screen':      { buff: 'prism', pal: 'psyshock' },
    'psystrike':         { proj: 'eye', pal: 'psyeye', trail: 'wisp' },
    'psycho-boost':      { beam: 'crown', proj: 'crown', pal: 'psyeye' },
    'photon-geyser':     { beam: 'diamond', proj: 'diamond', pal: 'solar' },
    'luster-purge':      { beam: 'star', pal: 'pearl' },
    'hyperspace-hole':   { proj: 'portal', pal: 'obsidian', trail: 'void' },
    'genesis-supernova': { proj: 'crown', pal: 'psybeam', trail: 'spark' },
    'lunar-blessing':    { aura: 'moon', pal: 'indigo', inward: true },

    // ---- Bug ----
    'bug-bite':          { melee: 'jaws', pal: 'bug' },
    'string-shot':       { proj: 'web', pal: 'bug' },
    'bug-buzz':          { aura: 'music', pal: 'bug' },
    'signal-beam':       { proj: 'star', pal: 'bug', trail: 'spark' },
    'u-turn':            { proj: 'needle', pal: 'bug', trail: 'spark' },
    'x-scissor':         { proj: 'blade', pal: 'bug', melee: 'claw' },
    'megahorn':          { proj: 'horn', pal: 'bug', trail: 'spark' },
    'silver-wind':       { proj: 'petal', pal: 'silver', trail: 'spark' },
    'attack-order':      { proj: 'swarm', pal: 'bug' },

    // ---- Rock ----
    'rock-throw':        { proj: 'rock', pal: 'rock', trail: 'dirt' },
    'rock-slide':        { proj: 'quake', pal: 'rock', trail: 'dirt' },
    'rock-tomb':         { proj: 'hammer', pal: 'rock', trail: 'dirt' },
    'ancient-power':     { proj: 'prism', pal: 'rock' },
    'power-gem':         { proj: 'diamond', pal: 'amber', trail: 'spark' },
    'sandstorm':         { buff: 'spiral', pal: 'rock' },
    'stone-edge':        { proj: 'shard', pal: 'rock', trail: 'dirt' },
    'stone-axe':         { proj: 'axe', pal: 'rock', melee: 'claw' },
    'diamond-storm':     { proj: 'diamond', pal: 'blossom', trail: 'spark' },

    // ---- Ghost ----
    'lick':              { melee: 'blob', pal: 'ghost' },
    'shadow-ball':       { proj: 'shadow', pal: 'ghost', trail: 'wisp' },
    'hex':               { beam: 'wisp', pal: 'ghost', proj: 'wisp' },
    'shadow-sneak':      { proj: 'shadow', pal: 'obsidian', trail: 'void' },
    'ominous-wind':      { proj: 'phantom', pal: 'ghost', trail: 'wisp' },
    'shadow-force':      { proj: 'portal', pal: 'ghost', trail: 'void' },
    'spirit-shackle':    { proj: 'needle', pal: 'ghost', trail: 'wisp' },
    'spectral-thief':    { proj: 'phantom', pal: 'indigo', melee: 'claw', trail: 'void' },
    'moongeist-beam':    { beam: 'moon', pal: 'psyeye' },
    'astral-barrage':    { proj: 'crown', pal: 'indigo', trail: 'wisp' },

    // ---- Dragon ----
    'dragon-rage':       { beam: 'fire', pal: 'dragon' },
    'dragon-dance':      { buff: 'arrow', pal: 'dragon' },
    'dragon-breath':     { proj: 'fire', pal: 'indigo', trail: 'ember' },
    'dragon-pulse':      { proj: 'shockwave', pal: 'dragon', trail: 'wisp' },
    'dragon-claw':       { melee: 'claw', pal: 'dragon' },
    'outrage':           { melee: 'phoenix', pal: 'dragon' },
    'roar-of-time':      { beam: 'ring', proj: 'ring', pal: 'indigo' },
    'spacial-rend':      { beam: 'portal', pal: 'psyshock' },
    'dragon-darts':      { proj: 'snipe', pal: 'dragon', trail: 'spark' },
    'clanging-scales':   { proj: 'shard', pal: 'gold', trail: 'spark' },
    'dynamax-cannon':    { beam: 'star', pal: 'crimson', proj: 'star' },
    'dragon-energy':     { proj: 'ball', pal: 'dragon', trail: 'ember' },

    // ---- Dark ----
    'bite':              { melee: 'jaws', pal: 'dark' },
    'dark-pulse':        { proj: 'ring', pal: 'dark', trail: 'void' },
    'night-shade':       { aura: 'phantom', pal: 'dark', rise: true },
    'sucker-punch':      { proj: 'fist', pal: 'dark', trail: 'void' },
    'night-slash':       { melee: 'claw', pal: 'dark' },
    'crunch':            { melee: 'jaws', pal: 'crimson' },
    'darkest-lariat':    { melee: 'crescent', pal: 'crimson' },
    'dark-void':         { proj: 'blackhole', pal: 'obsidian', trail: 'void' },
    'wicked-blow':       { melee: 'fist', pal: 'crimson' },

    // ---- Steel ----
    'metal-claw':        { melee: 'claw', pal: 'steel' },
    'flash-cannon':      { beam: 'shard', pal: 'steel' },
    'meteor-mash':       { proj: 'hammer', pal: 'steel', trail: 'spark' },
    'mirror-shot':       { proj: 'prism', pal: 'silver', trail: 'spark' },
    'gyro-ball':         { melee: 'gear', pal: 'steel' },
    'doom-desire':       { proj: 'star', pal: 'gold', trail: 'spark' },
    'sunsteel-strike':   { proj: 'sun', pal: 'amber', melee: 'impact', trail: 'ember' },
    'double-iron-bash':  { melee: 'gear', pal: 'silver' },
    'behemoth-blade':    { melee: 'sword', pal: 'gold' },
    'behemoth-bash':     { proj: 'shield', pal: 'steel', melee: 'impact', trail: 'spark' },
    'gigaton-hammer':    { proj: 'hammer', pal: 'blossom', trail: 'spark' },
    'make-it-rain':      { proj: 'coin', pal: 'gold', trail: 'spark' },

    // ---- Fairy ----
    'fairy-wind':        { proj: 'star', pal: 'fairy', trail: 'petal' },
    'dazzling-gleam':    { aura: 'flower', pal: 'fairy' },
    'draining-kiss':     { proj: 'heart', pal: 'rose', trail: 'petal' },
    'play-rough':        { melee: 'impact', pal: 'fairy' },
    'disarming-voice':   { proj: 'note', pal: 'fairy', trail: 'spark' },
    'moonblast':         { proj: 'moon', pal: 'fairy', trail: 'spark' },
    'geomancy':          { buff: 'flower', pal: 'pearl' },
    'natures-madness':   { proj: 'petal', pal: 'emerald', trail: 'petal' },
    'fleur-cannon':      { beam: 'flower', proj: 'flower', pal: 'gold' },
    'springtide-storm':  { proj: 'petal', pal: 'blossom', trail: 'petal' },

    // ---- Extra / Legacy ----
    'toxic-spikes':      { proj: 'spike', pal: 'violet' }
  };

  const TYPE_SHAPE = {
    fire: 'fire', water: 'drop', grass: 'leaf', electric: 'bolt', psychic: 'ring', ice: 'shard',
    fighting: 'ball', poison: 'blob', ground: 'blob', flying: 'wind', bug: 'needle', rock: 'rock',
    ghost: 'shadow', dragon: 'fire', dark: 'crescent', steel: 'shard', fairy: 'star', normal: 'star'
  };

  function forMove(m) {
    const k = m.id + '|' + m.type;
    let res = moveCache.get(k);
    if (res) return res;
    const v = MOVE[m.id] || {};
    res = Object.assign({ pal: m.type, proj: TYPE_SHAPE[m.type] || 'ball' }, v, { pal: v.pal || m.type });
    moveCache.set(k, res);
    return res;
  }
  function forType(type) {
    const k = PAL[type] ? type : 'normal';
    let res = typeCache.get(k);
    if (res) return res;
    res = { proj: TYPE_SHAPE[type] || 'ball', pal: k };
    if (PAL[type]) typeCache.set(k, res);
    return res;
  }

  return { PAL, SHAPES, draw, sprite, forMove, forType, isDir, spins, frames };
})();
