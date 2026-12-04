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
    gold:     ['#5a3a00', '#a67400', '#ffd23f', '#fff08a', '#ffffff']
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
    'quick-attack':  { proj: 'streak' },
    'ember':         { proj: 'fire', trail: 'ember' },
    'heat-wave':     { proj: 'fire', trail: 'ember' },
    'fire-spin':     { proj: 'fire', trail: 'ember' },
    'flamethrower':  { proj: 'fire', trail: 'ember', beam: 'fire' },
    'water-gun':     { proj: 'drop', trail: 'drip' },
    'bubble':        { proj: 'bubble' },
    'hydro-pump':    { beam: 'drop' },
    'aqua-ring':     { buff: 'bubble' },
    'vine-whip':     { melee: 'vine' },
    'razor-leaf':    { proj: 'leaf' },
    'leaf-storm':    { proj: 'leaf' },
    'giga-drain':    { aura: 'heart', inward: true },
    'thunder-shock': { proj: 'bolt', trail: 'spark' },
    'discharge':     { aura: 'bolt' },
    'thunderbolt':   { beam: 'lightning' },
    'confusion':     { proj: 'ring', pal: 'psyeye' },
    'psybeam':       { beam: 'ring', pal: 'psyeye' },
    'psychic':       { proj: 'ring', pal: 'psyeye', trail: 'wisp' },
    'sludge':        { proj: 'blob', trail: 'bubbles' },
    'poison-sting':  { proj: 'needle' },
    'toxic':         { aura: 'bubble', rise: true },
    'mud-shot':      { proj: 'blob', trail: 'dirt' },
    'bulldoze':      { aura: 'rock', rise: true },
    'gust':          { proj: 'wind' },
    'wing-attack':   { melee: 'feather' },
    'tackle':        { melee: 'impact' },
    'body-slam':     { melee: 'impact' },
    'hyper-voice':   { proj: 'note' },
    'bug-bite':      { melee: 'jaws' },
    'string-shot':   { proj: 'web' },
    'bug-buzz':      { aura: 'note' },
    'rock-throw':    { proj: 'rock', trail: 'dirt' },
    'rock-slide':    { proj: 'rock', trail: 'dirt' },
    'ice-beam':      { beam: 'shard' },
    'powder-snow':   { aura: 'snow' },
    'karate-chop':   { melee: 'impact' },
    'aura-sphere':   { proj: 'ball', pal: 'aura', trail: 'spark' },
    'lick':          { melee: 'impact' },
    'shadow-ball':   { proj: 'shadow', trail: 'wisp' },
    'dragon-rage':   { beam: 'fire' },
    'dragon-dance':  { buff: 'arrow' },
    'fairy-wind':    { proj: 'star' },
    'dazzling-gleam': { aura: 'flower' },
    'metal-claw':    { melee: 'claw' },
    'flash-cannon':  { beam: 'shard' },
    'bite':          { melee: 'jaws' },
    'dark-pulse':    { proj: 'crescent' },
    'night-shade':   { aura: 'shadow', rise: true },
    'swords-dance':  { buff: 'arrow', pal: 'fighting' },
    'agility':       { buff: 'arrow', pal: 'flying' },
    'harden':        { buff: 'arrow', pal: 'steel' },
    'bonemerang':    { proj: 'bone' },
    'psycho-cut':    { proj: 'blade', pal: 'psyeye' },
    'spikes':        { proj: 'star' },
    'toxic-spikes':  { proj: 'star' },
    'hail':          { proj: 'shard' },
    'meteor-mash':   { proj: 'rock', trail: 'spark' },
    'will-o-wisp':   { proj: 'ball', trail: 'ember' },
    'substitute':    { proj: 'star' },
    'aerial-ace':    { proj: 'wind' },
    'flame-wheel':   { proj: 'fire', aura: 'fire' },
    'bubble-beam':   { proj: 'bubble' },
    'hex':           { beam: 'shadow', proj: 'shadow' },
    // nuevos del 19-10-2026 (mismas formas, cada uno con las suyas)
    'hyper-beam':    { beam: 'star', proj: 'star' },
    'rapid-spin':    { melee: 'impact' },
    'flame-charge':  { proj: 'fire', trail: 'ember' },
    'whirlpool':     { proj: 'drop', trail: 'drip' },
    'seed-bomb':     { proj: 'leaf' },
    'energy-ball':   { proj: 'ball', trail: 'spark' },
    'solar-beam':    { beam: 'star', proj: 'leaf' },
    'thunder-wave':  { proj: 'bolt', trail: 'spark' },
    'electro-ball':  { proj: 'bolt', trail: 'spark' },
    'extrasensory':  { proj: 'eye', pal: 'psyeye' },
    'mist-ball':     { proj: 'ball', pal: 'psyeye', trail: 'wisp' },
    'acid-spray':    { proj: 'blob', trail: 'bubbles' },
    'sand-tomb':     { proj: 'rock', trail: 'dirt' },
    'magnitude':     { proj: 'rock', trail: 'dirt' },
    'whirlwind':     { proj: 'wind' },
    'air-slash':     { proj: 'blade' },
    'signal-beam':   { proj: 'star', trail: 'spark' },
    'u-turn':        { proj: 'needle' },
    'rock-tomb':     { proj: 'rock', trail: 'dirt' },
    'ancient-power': { proj: 'rock' },
    'power-gem':     { proj: 'shard', trail: 'spark' },
    'ice-shard':     { proj: 'shard' },
    'freeze-dry':    { proj: 'snow', trail: 'spark' },
    'rolling-kick':  { melee: 'impact' },
    'vacuum-wave':   { proj: 'ring', pal: 'aura' },
    'dynamic-punch': { proj: 'fist' },
    'shadow-sneak':  { proj: 'shadow', trail: 'wisp' },
    'ominous-wind':  { proj: 'shadow', trail: 'wisp' },
    'dragon-breath': { proj: 'fire', trail: 'ember' },
    'dragon-claw':   { melee: 'claw' },
    'outrage':       { melee: 'claw' },
    'draining-kiss': { proj: 'heart' },
    'play-rough':    { melee: 'impact' },
    'disarming-voice': { proj: 'note' },
    'mirror-shot':   { proj: 'shard', trail: 'spark' },
    'gyro-ball':     { melee: 'impact' },
    'sucker-punch':  { proj: 'fist' },
    'night-slash':   { melee: 'claw' },
    // oficiales nuevos (176 movimientos)
    'psyshock':         { proj: 'ring', pal: 'psyeye', trail: 'wisp' },
    'extreme-speed':    { proj: 'streak', pal: 'gold', trail: 'spark' },
    'protect':          { buff: 'shield', pal: 'aura' },
    'double-team':      { buff: 'star' },
    'explosion':        { proj: 'fire', trail: 'ember' },
    'fire-blast':       { proj: 'fire', trail: 'ember' },
    'sunny-day':        { buff: 'fire', pal: 'gold' },
    'fire-punch':       { proj: 'fist', melee: 'impact', trail: 'ember' },
    'lava-plume':       { proj: 'fire', trail: 'ember' },
    'pyro-ball':        { proj: 'ball', trail: 'ember' },
    'surf':             { proj: 'wave', trail: 'bubbles' },
    'rain-dance':       { buff: 'drop' },
    'waterfall':        { proj: 'drop', trail: 'drip' },
    'scald':            { proj: 'drop', trail: 'ember' },
    'water-pulse':      { proj: 'ring', trail: 'bubbles' },
    'snipe-shot':       { proj: 'streak', trail: 'drip' },
    'sparkling-aria':   { proj: 'bubble', trail: 'spark' },
    'flower-trick':     { proj: 'flower', trail: 'spark' },
    'thunder':          { beam: 'lightning', proj: 'bolt' },
    'thunder-punch':    { proj: 'fist', melee: 'impact', trail: 'spark' },
    'blizzard':         { proj: 'snow', trail: 'spark' },
    'ice-punch':        { proj: 'fist', melee: 'impact' },
    'drain-punch':      { proj: 'fist', melee: 'impact' },
    'meteor-assault':   { proj: 'blade' },
    'sludge-bomb':      { proj: 'blob', trail: 'bubbles' },
    'mortal-spin':      { melee: 'claw' },
    'malignant-chain':  { beam: 'shadow', proj: 'blob' },
    'earthquake':       { proj: 'rock', trail: 'dirt' },
    'acrobatics':       { proj: 'wind' },
    'hurricane':        { proj: 'wind', trail: 'spark' },
    'rest':             { buff: 'heart' },
    'reflect':          { buff: 'shield', pal: 'gold' },
    'light-screen':     { buff: 'shield', pal: 'psyeye' },
    'x-scissor':        { proj: 'blade', melee: 'claw' },
    'megahorn':         { proj: 'streak' },
    'silver-wind':      { proj: 'star', pal: 'steel', trail: 'spark' },
    'attack-order':     { proj: 'swarm' },
    'sandstorm':        { buff: 'rock' },
    'stone-edge':       { proj: 'shard', trail: 'dirt' },
    'stone-axe':        { proj: 'blade', melee: 'claw' },
    'spirit-shackle':   { proj: 'needle', trail: 'wisp' },
    'dragon-pulse':     { proj: 'ball', trail: 'wisp' },
    'clanging-scales':  { proj: 'shard' },
    'crunch':           { melee: 'jaws' },
    'darkest-lariat':   { melee: 'impact' },
    'moonblast':        { proj: 'ball', trail: 'spark' },
    // exclusivos (y FORK)
    'psystrike':         { proj: 'eye', pal: 'psyeye', trail: 'wisp' },
    'psycho-boost':      { beam: 'eye', proj: 'eye', pal: 'psyeye' },
    'photon-geyser':     { beam: 'star', proj: 'star', pal: 'gold' },
    'luster-purge':      { beam: 'ring', pal: 'psyeye' },
    'hyperspace-hole':   { proj: 'eye', pal: 'psyeye', trail: 'wisp' },
    'aeroblast':         { beam: 'wind' },
    'oblivion-wing':     { beam: 'shadow', pal: 'dark' },
    'dragon-ascent':     { melee: 'claw' },
    'sacred-fire':       { proj: 'fire', pal: 'gold', trail: 'ember' },
    'v-create':          { melee: 'impact', aura: 'fire' },
    'blue-flare':        { beam: 'fire', pal: 'aura' },
    'blast-burn':        { proj: 'fire', trail: 'ember' },
    'origin-pulse':      { proj: 'wave', trail: 'bubbles' },
    'hydro-cannon':      { beam: 'drop', proj: 'drop' },
    'frenzy-plant':      { proj: 'leaf' },
    'precipice-blades':  { proj: 'blade', trail: 'dirt' },
    'thousand-arrows':   { proj: 'needle', trail: 'dirt' },
    'roar-of-time':      { beam: 'ring', proj: 'ring' },
    'spacial-rend':      { beam: 'crescent' },
    'dragon-darts':      { proj: 'needle', trail: 'spark' },
    'shadow-force':      { proj: 'shadow', trail: 'wisp' },
    'spectral-thief':    { melee: 'claw' },
    'dark-void':         { proj: 'shadow', trail: 'wisp' },
    'judgment':          { beam: 'star', proj: 'star', pal: 'gold' },
    'techno-blast':      { beam: 'star' },
    'doom-desire':       { proj: 'star', pal: 'gold', trail: 'spark' },
    'sunsteel-strike':   { melee: 'impact', pal: 'gold' },
    'volt-tackle':       { proj: 'bolt', melee: 'impact', trail: 'spark' },
    'bolt-strike':       { melee: 'impact' },
    'glaciate':          { proj: 'snow', trail: 'spark' },
    'secret-sword':      { proj: 'blade', pal: 'aura' },
    'genesis-supernova': { proj: 'eye', pal: 'psyeye', trail: 'spark' },
    'magma-storm':       { proj: 'fire', trail: 'ember' },
    'crush-grip':        { proj: 'impact' },
    'lunar-blessing':    { aura: 'star', inward: true },
    'seed-flare':        { proj: 'flower', trail: 'spark' },
    'sacred-sword':      { melee: 'claw', pal: 'aura' },
    'bleakwind-storm':   { proj: 'wind' },
    'wildbolt-storm':    { beam: 'lightning', proj: 'bolt' },
    'sandsear-storm':    { proj: 'rock', trail: 'dirt' },
    'relic-song':        { proj: 'note', trail: 'spark' },
    'water-shuriken':    { proj: 'shuriken', trail: 'drip' },
    'geomancy':          { buff: 'flower', pal: 'fairy' },
    'diamond-storm':     { proj: 'shuriken', trail: 'spark' },
    'steam-eruption':    { beam: 'bubble', trail: 'drip' },
    'natures-madness':   { proj: 'flower' },
    'moongeist-beam':    { beam: 'shadow', pal: 'psyeye' },
    'fleur-cannon':      { beam: 'flower', proj: 'flower' },
    'plasma-fists':      { proj: 'fist', melee: 'impact', trail: 'spark' },
    'double-iron-bash':  { melee: 'impact' },
    'behemoth-blade':    { melee: 'claw', pal: 'gold' },
    'behemoth-bash':     { melee: 'impact' },
    'dynamax-cannon':    { beam: 'fire', pal: 'fire', proj: 'star' },
    'wicked-blow':       { melee: 'impact' },
    'thunder-cage':      { proj: 'bolt', trail: 'spark' },
    'dragon-energy':     { proj: 'fire', trail: 'ember' },
    'glacial-lance':     { proj: 'blade', trail: 'spark' },
    'astral-barrage':    { proj: 'shadow', trail: 'wisp' },
    'springtide-storm':  { proj: 'flower', trail: 'spark' },
    'armor-cannon':      { beam: 'fire', proj: 'fire' },
    'bitter-blade':      { melee: 'claw' },
    'gigaton-hammer':    { proj: 'rock' },
    'make-it-rain':      { proj: 'coin', pal: 'gold', trail: 'spark' },
    'collision-course':  { melee: 'impact' },
    'ivy-cudgel':        { melee: 'vine' },
    'tera-starstorm':    { proj: 'star', pal: 'gold', trail: 'spark' }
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
