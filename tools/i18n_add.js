/* Ajoute des textes traduits sans ouvrir les gros dictionnaires (lang-en.js et
 * lang-updates.js font plus de 200 Ko chacun : les lire coûte cher à un assistant IA).
 *   node tools/i18n_add.js "espagnol" "français" "anglais"   une phrase
 *   node tools/i18n_add.js --file lignes.json                [[es, fr, en], ...]
 *   node tools/i18n_add.js --check "espagnol"                dit si la clé existe déjà
 *
 * La clé est la phrase en espagnol (voir docs/LOCALIZATION.md). L'anglais va à la
 * fin de js/data/lang-en.js, le français à la fin du dernier bloc de
 * js/data/lang-updates.js. Une clé déjà traduite n'est pas touchée ; les trous
 * {x} doivent être les mêmes dans les trois langues. Chaque fichier est relu
 * après écriture et remis comme avant s'il ne se charge plus.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const EN = 'js/data/lang-en.js', FR = 'js/data/lang-updates.js', FR_OLD = 'js/data/lang-fr.js';

// Exécute un dictionnaire avec un G.I18n.add qui se contente de noter : → { clé: texte }.
function load(file, defLang) {
  const dict = {};
  const sb = { G: { I18n: { add: (d, l = defLang, c = '') => { if (!c) Object.assign(dict, d); } } }, console };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sb, { filename: file });
  return dict;
}

const holes = s => [...String(s).matchAll(/\{\w+\}/g)].map(m => m[0]).sort().join(' ');

// Insère des entrées `"clé": "texte"` juste avant la dernière fermeture `marker` du fichier.
function append(file, marker, indent, pairs) {
  const p = path.join(ROOT, file), before = fs.readFileSync(p, 'utf8');
  const at = before.lastIndexOf(marker);
  if (at < 0) throw new Error(file + ' : fin de bloc « ' + marker.trim() + ' » introuvable');
  let head = before.slice(0, at).replace(/\s*$/, '');
  if (!/[,{]$/.test(head)) head += ',';
  const body = pairs.map(([k, v]) => '\n' + indent + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',');
  fs.writeFileSync(p, head + body + before.slice(at));
  try { load(file, '?'); } catch (e) { fs.writeFileSync(p, before); throw new Error(file + ' remis comme avant : ' + e.message); }
}

function main(argv) {
  const en = load(EN, 'en'), fr = Object.assign(load(FR_OLD, 'fr'), load(FR, 'fr'));
  if (argv[0] === '--check') {
    const k = argv[1];
    console.log(JSON.stringify({ es: k, fr: fr[k] ?? null, en: en[k] ?? null }, null, 1));
    return;
  }
  const rows = argv[0] === '--file' ? JSON.parse(fs.readFileSync(argv[1], 'utf8')) : [argv.slice(0, 3)];
  const addEn = [], addFr = [], errors = [];
  for (const [es, f, e] of rows) {
    if (!es || !f || !e) { errors.push('ligne incomplète : ' + JSON.stringify([es, f, e])); continue; }
    if (holes(es) !== holes(f) || holes(es) !== holes(e)) { errors.push('trous {x} différents : ' + es); continue; }
    if (!(es in en)) addEn.push([es, e]); else if (en[es] !== e) console.log('déjà en anglais (non modifié) : ' + es);
    if (!(es in fr)) addFr.push([es, f]); else if (fr[es] !== f) console.log('déjà en français (non modifié) : ' + es);
  }
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; return; }
  if (addEn.length) append(EN, '\n});', '  ', addEn);
  if (addFr.length) append(FR, "\n  }, 'fr');", '    ', addFr);
  console.log('i18n : ' + addEn.length + ' en anglais, ' + addFr.length + ' en français ajoutés');
}

main(process.argv.slice(2));
