/* Carte du code, pour économiser le contexte (et les tokens) d'un assistant IA.
 *   node tools/codemap.js            écrit docs/CODEMAP.md et docs/API.md (appelé par tools/build.js)
 *   node tools/codemap.js --graph    complète aussi graphify-out/graph.json (tools/graph.sh)
 *
 * Pourquoi : le jeu n'a pas d'import/export, les modules se parlent par
 * `G.Combat.hit(...)`. graphify (analyse AST) ne voit donc presque aucun lien
 * entre fichiers. Ce script les retrouve avec de simples expressions régulières :
 *   - qui définit quoi : `G.Nom =` en début de ligne ;
 *   - ce que chaque module exporte : le dernier `  return { … }` de l'IIFE ;
 *   - qui utilise quoi : chaque `G.Nom.membre` hors du fichier qui définit G.Nom.
 * Sans dépendance : Node seul, comme le reste de tools/.
 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'CODEMAP.md'), API = path.join(ROOT, 'docs', 'API.md');
const GRAPH = path.join(ROOT, 'graphify-out', 'graph.json');
const BIG_LINES = 1500, BIG_BYTES = 60000;   // au-delà : ne pas lire le fichier en entier

const rel = f => path.relative(ROOT, f).split(path.sep).join('/');
const lineAt = (src, i) => src.slice(0, i).split('\n').length;

// Fichiers dans l'ordre de dev.html, puis ceux chargés à part (boot, debug...).
function listFiles() {
  const dev = fs.readFileSync(path.join(ROOT, 'dev.html'), 'utf8');
  const order = [...dev.matchAll(/<script[^>]*src="(js\/[^"]+\.js)"/g)].map(m => m[1]);
  const all = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) all.push(rel(p));
    }
  })(path.join(ROOT, 'js'));
  const skip = f => f === 'js/app.min.js' || f.startsWith('js/lang/');
  const seen = new Set(order);
  return [...new Set(order)].filter(f => all.includes(f) && !skip(f))
    .concat(all.filter(f => !seen.has(f) && !skip(f)).sort());
}

// Première idée du commentaire d'en-tête : « x.js — résumé » ou sa première phrase.
function purpose(src) {
  const m = src.match(/^\s*\/\*([\s\S]*?)\*\//);
  if (!m) return '';
  const lines = m[1].split('\n').map(l => l.replace(/^\s*\*?\s?/, '').replace(/=+/g, '').trim()).filter(Boolean);
  if (!lines.length) return '';
  let s = lines[0];
  const dash = s.match(/^[\w./-]+\.js\s*[—–-]+\s*(.*)$/);
  if (dash) s = dash[1] || lines[1] || '';
  else s = lines.slice(0, 3).join(' ').split(/(?<=[.:;])\s/)[0];
  s = s.replace(/\s+/g, ' ').replace(/[.:;,]$/, '').trim();
  return s.length > 110 ? s.slice(0, 107).trimEnd() + '…' : s;
}

// Découpe le contenu d'un `{ … }` en entrées de premier niveau (en ignorant chaînes et sous-blocs).
function splitTop(s) {
  const out = []; let depth = 0, cur = '', q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === '\\') { cur += s[++i] || ''; } else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; cur += c; continue; }
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) depth--;
    if (c === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out.map(x => x.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').trim()).filter(Boolean);
}

// API d'un module IIFE : [{ name, fn, line }] d'après son dernier `return {` au niveau 1
// (ou `  G.Nom = { … }` quand l'IIFE remplit G elle-même, comme moves.js).
function exportsOf(src) {
  let i = src.lastIndexOf('\n  return {');
  if (i < 0) { const m = [...src.matchAll(/\n {2}G\.[\w$]+\s*=\s*\{/g)].pop(); i = m ? m.index : -1; }
  if (i < 0) return { list: [], at: -1 };
  let j = src.indexOf('{', i), depth = 0, k = j;
  for (; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}' && --depth === 0) break;
  }
  const body = src.slice(j + 1, k).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
  const list = splitTop(body).map(e => {
    const m = e.match(/^(?:(?:get|set|async)\s+)?([A-Za-z_$][\w$]*)/);
    if (!m) return null;
    const alias = e.match(/^[\w$]+\s*:\s*([A-Za-z_$][\w$]*)\s*$/);
    const fn = alias ? alias[1] : m[1];
    const d = src.match(new RegExp('(?:function\\s+' + fn + '\\s*\\(|(?:const|let|var)\\s+' + fn + '\\s*=)'));
    return { name: m[1], fn, line: d ? lineAt(src, d.index) : null };
  }).filter(Boolean);
  return { list, at: i };
}

// À quel G.Nom du fichier appartient cette API : pour un `return {`, la dernière IIFE ouverte en
// colonne 0 avant lui (game.js définit aussi des G.onX à l'intérieur) ; sinon le `  G.Nom = {` lui-même.
function apiOwner(src, at) {
  const re = src.startsWith('\n  return {', at) ? /^G\.([A-Za-z_$][\w$]*)\s*=[^=]/gm : /^ {0,2}G\.([A-Za-z_$][\w$]*)\s*=[^=]/gm;
  const defs = [...src.matchAll(re)].filter(m => m.index <= at + 1);
  return defs.length ? defs[defs.length - 1][1] : null;
}

function analyse() {
  const files = listFiles().map(f => {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const defs = [...new Set([...src.matchAll(/^ {0,2}G\.([A-Za-z_$][\w$]*)\s*=[^=]/gm)].map(m => m[1]))];
    const ex = defs.length ? exportsOf(src) : { list: [], at: -1 };
    return { f, src, defs, lines: src.split('\n').length, bytes: Buffer.byteLength(src), purpose: purpose(src),
             api: ex.list, apiOf: ex.at >= 0 ? apiOwner(src, ex.at) : null };
  });
  const owner = {};                         // G.Nom -> fichier qui le définit (le premier)
  for (const x of files) for (const d of x.defs) owner[d] = owner[d] || x.f;
  for (const x of files) {
    x.uses = {};                            // G.Nom -> Map(membre -> [lignes])
    for (const m of x.src.matchAll(/\bG\.([A-Za-z_$][\w$]*)(?:\.([A-Za-z_$][\w$]*))?/g)) {
      const mod = m[1];
      if (!owner[mod] || owner[mod] === x.f) continue;
      const mem = (x.uses[mod] = x.uses[mod] || new Map());
      const k = m[2] || '';
      if (!mem.has(k)) mem.set(k, []);
      mem.get(k).push(lineAt(x.src, m.index));
    }
  }
  return { files, owner };
}

const DIRS = ['core', 'data', 'world', 'entities', 'systems', 'net', 'ui', '.', 'debug'];

// Deux fichiers : CODEMAP.md, court, à lire en entier ; API.md, détaillé, à interroger par Grep.
function writeMap({ files, owner }) {
  const short = f => f.replace(/^js\//, '');
  const dirOf = x => path.dirname(short(x.f));
  const users = {};                         // G.Nom -> [fichiers]
  for (const x of files) for (const mod of Object.keys(x.uses)) (users[mod] = users[mod] || []).push(short(x.f));
  const big = x => x.lines > BIG_LINES || x.bytes > BIG_BYTES;
  const head = (title, what) => ['# ' + title, '',
    '> Généré par `tools/codemap.js` (lancé par `tools/build.js`) : ne pas éditer à la main.', '> ' + what, ''];

  const map = head('Carte du code', 'Un fichier par ligne, rangés par dossier dans l\'ordre de chargement de `dev.html`. '
    + 'Chemins relatifs à `js/`. `⚠` = gros fichier : ne jamais le lire en entier (Grep, ou Read avec `offset`/`limit`). '
    + 'Fonctions exportées, numéros de ligne et dépendances : `docs/API.md` (à interroger par Grep, ex. `G.Combat`).');
  const dirs = [...new Set(files.map(dirOf))].sort((a, b) => (DIRS.indexOf(a) + 1 || 99) - (DIRS.indexOf(b) + 1 || 99));
  for (const d of dirs) {
    map.push('## ' + (d === '.' ? 'racine' : d));
    for (const x of files.filter(y => dirOf(y) === d)) {
      const defs = x.defs.length ? ' ' + x.defs.slice(0, 4).map(n => 'G.' + n).join(' ') + (x.defs.length > 4 ? ' …' : '') : '';
      map.push('- `' + short(x.f).replace(d + '/', '') + '` ' + x.lines + (big(x) ? '⚠' : '') + defs
        + (x.purpose ? ' — ' + x.purpose : ''));
    }
    map.push('');
  }
  fs.writeFileSync(OUT, map.join('\n'));

  const api = head('API des modules', 'Un titre `### G.Nom` par module, puis : `fn` fonctions exportées avec leur ligne '
    + '(`nom:ligne`), `→` modules qu\'il utilise, `←` fichiers qui l\'utilisent. Lignes courtes (Grep masque les longues) : '
    + 'Grep `### G.Nom ` avec `-A 8`, pas de lecture en entier.');
  // Coupe une liste en lignes d'au plus ~300 caractères, chacune préfixée.
  const wrap = (tag, words) => {
    const out = []; let cur = '';
    for (const w of words) {
      if (cur && cur.length + w.length > 300) { out.push('- ' + tag + ' ' + cur); cur = ''; }
      cur += (cur ? ' ' : '') + w;
    }
    if (cur) out.push('- ' + tag + ' ' + cur);
    return out;
  };
  for (const x of files) {
    for (const d of x.defs) {
      if (owner[d] !== x.f) continue;
      const main = d === (x.apiOf || x.defs[0]);   // l'API et les dépendances du fichier vont au module principal
      api.push('### G.' + d + ' — ' + short(x.f));
      if (main) api.push(...wrap('fn', x.api.map(a => a.name + (a.line ? ':' + a.line : ''))));
      if (main) api.push(...wrap('→', Object.keys(x.uses).sort()));
      if (users[d]) api.push(...(users[d].length > 15 ? ['- ← ' + users[d].length + ' fichiers'] : wrap('←', users[d])));
      api.push('');
    }
  }
  fs.writeFileSync(API, api.join('\n') + '\n');
  return map.join('\n').length;
}

// Ajoute à graph.json les liens entre modules : fonction appelante -> fonction appelée.
function patchGraph({ files, owner }) {
  if (!fs.existsSync(GRAPH)) { console.log('codemap: pas de ' + rel(GRAPH) + ' (lancer tools/graph.sh)'); return; }
  const g = JSON.parse(fs.readFileSync(GRAPH, 'utf8'));
  g.links = g.links.filter(e => e._origin !== 'codemap');   // on refait les nôtres à chaque fois
  const byFile = {};
  for (const n of g.nodes) (byFile[n.source_file] = byFile[n.source_file] || []).push(n);
  const fileNode = f => (byFile[f] || []).find(n => !n._callable && n.source_location === 'L1');
  const fnNode = (f, name) => (byFile[f] || []).find(n => n.label === name + '()');
  // Fonction qui contient la ligne n : la dernière déclarée avant elle (approximation, d'où INFERRED).
  const encl = (f, n) => {
    let best = null;
    for (const x of byFile[f] || []) {
      if (!x._callable) continue;
      const l = +String(x.source_location).slice(1);
      if (l <= n && (!best || l > best.l)) best = { l, x };
    }
    return best ? best.x : fileNode(f);
  };
  const apiOf = Object.fromEntries(files.map(x => [x.f, x.api]));
  let added = 0;
  const seen = new Set();
  for (const x of files) {
    for (const [mod, mems] of Object.entries(x.uses)) {
      const tf = owner[mod];
      for (const [mem, lines] of mems) {
        const ex = (apiOf[tf] || []).find(a => a.name === mem);
        const target = (mem && fnNode(tf, ex ? ex.fn : mem)) || fileNode(tf);
        if (!target) continue;
        for (const l of lines) {
          const src = encl(x.f, l);
          if (!src || src.id === target.id) continue;
          const key = src.id + '>' + target.id;
          if (seen.has(key)) continue;
          seen.add(key);
          g.links.push({ source: src.id, target: target.id, relation: 'calls', _origin: 'codemap',
            confidence: 'INFERRED', confidence_score: 0.9, context: 'G.' + mod + (mem ? '.' + mem : ''),
            source_file: x.f, source_location: 'L' + l, weight: 1.0 });
          added++;
        }
      }
    }
  }
  fs.writeFileSync(GRAPH, JSON.stringify(g));
  console.log('codemap: ' + added + ' liens entre modules ajoutés à ' + rel(GRAPH));
}

function build(opts = {}) {
  const a = analyse();
  const n = writeMap(a);
  if (opts.graph) patchGraph(a);
  return { files: a.files.length, chars: n };
}

module.exports = { build };
if (require.main === module) {
  const r = build({ graph: process.argv.includes('--graph') });
  console.log('codemap: ' + rel(OUT) + ' (' + r.files + ' fichiers, ' + Math.round(r.chars / 1024) + ' Ko)');
}
