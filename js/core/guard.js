/* ============ guard.js — la partie ne se modifie pas depuis la console ============
 * FORK PokéSurvivor ISEN. Interrupteur : G.FORK.features.guard (js/data/fork-config.js).
 *
 * Le jeu tourne dans le navigateur : rien n'y est inviolable. Ceci arrête la triche facile
 * (taper `G.DB.save.coins = 99999` dans la console, ou modifier la copie de l'onglet
 * Application) ; quelqu'un de motivé passera toujours, et ce qui compte pour les autres
 * (classement, partie en ligne) est vérifié par Firebase (firestore.rules).
 *
 *   view(obj)  G.DB.save rend la partie à travers un Proxy (récursif). Toute écriture dedans
 *              (affectation, suppression, push...) regarde la pile d'appels : elle doit venir
 *              UNIQUEMENT du code du jeu (fichiers sous …/js/, ou le SDK Firebase), sans aucune
 *              fonction tapée dans la console au-dessus ou en dessous. Sinon elle est refusée
 *              et la page se recharge (on retrouve la dernière sauvegarde, comme dans le jeu
 *              d'origine). db.js garde l'objet réel pour lui.
 *   legit()    le même test, pour les fonctions de db.js qui donnent quelque chose (grant...).
 *   stored / stamp / unstamp  signature de la copie gardée dans le navigateur (db.js : read,
 *              write, remove) : modifiée à la main, elle ne se lit plus.
 *
 * Tout ce qu'il faut est pris au chargement (Error, Proxy, WeakMap...) : les remplacer
 * ensuite depuis la console ne change rien ici.
 */
G.Guard = (() => {
  const on = !!(G.FORK && G.FORK.features && G.FORK.features.guard);
  const Err = Error, P = Proxy, WM = WeakMap, R = Reflect, str = String, now = Date.now;
  const toRaw = new WM(), toView = new WM();
  // Origines autorisées : le dossier js/ du jeu (déduit d'où ce fichier est chargé) et le SDK Firebase.
  // (Les mêmes que le Content-Security-Policy de dev.html : la Realtime Database charge parfois
  //  des scripts depuis *.firebaseio.com / *.firebasedatabase.app.)
  const ALLOW = ['https://www.gstatic.com/', 'https://apis.google.com/', '.firebaseio.com/', '.firebasedatabase.app/'];
  let base = '';
  try {
    const m = /((?:https?|file):\/\/[^\s)]*?\/js\/|\/[^\s)(@]*?\/js\/)/.exec(str(new Err().stack));
    if (m) base = m[1];
  } catch (e) { /* (sans pile : la protection reste éteinte) */ }
  const active = on && !!base;

  // ---------------- la pile d'appels ----------------
  // Une ligne de pile : 'at f (url:1:2)' (Chrome), 'f@url:1:2' (Firefox, Safari).
  // Natives : '(<anonymous>)' sans numéro de ligne (Chrome), '[native code]' (Safari).
  const isFrame = l => /:\d+:\d+\)?\s*$/.test(l) || /\[native code\]|\(<anonymous>\)|\(native\)/.test(l);
  // (Et 'node:internal' : les essais sous Node ; ça n'existe pas dans un navigateur.)
  const isNative = l => /\[native code\]|\(<anonymous>\)\s*$|\(native\)\s*$|\(node:internal\//.test(l);
  const ours = l => l.includes(base) || ALLOW.some(a => l.includes(a));
  function frames() {
    // (Chrome : la pile peut être mise en forme par Error.prepareStackTrace ; si quelqu'un l'a
    //  remplacée pour fabriquer une fausse pile et qu'on ne peut pas l'enlever, on ne croit rien.)
    const lim = Err.stackTraceLimit, prep = Err.prepareStackTrace;
    try { Err.stackTraceLimit = 200; } catch (e) { /* (pas sur tous les navigateurs) */ }
    try { if (prep !== undefined) Err.prepareStackTrace = undefined; } catch (e) { /* voir plus bas */ }
    if (Err.prepareStackTrace !== undefined) return [];
    const st = str(new Err().stack || '');
    try { Err.stackTraceLimit = lim; if (prep !== undefined) Err.prepareStackTrace = prep; } catch (e) { /* idem */ }
    return st.split('\n').map(l => l.trim()).filter(isFrame);
  }
  /*
   * true si l'écriture en cours ne vient que du code du jeu : TOUTES les lignes de la pile
   * (natives mises à part) sont à nous. Les lignes du garde lui-même en font partie, et une
   * pile vide (effacée, inconnue) est refusée.
   */
  function legit() {
    if (!active) return true;
    const fs = frames();
    if (!fs.length) return false;
    for (const l of fs) if (!isNative(l) && !ours(l)) return false;
    return true;
  }


  // ---------------- triche repérée ----------------
  const K_LOOP = 'ps.guard.reload';
  let fired = false;
  function caught(what) {
    if (fired) return;
    fired = true;
    try { console.warn('[guard] modification refusée :', what); } catch (e) { /* rien */ }
    try { if (G.UI && G.UI.toast) G.UI.toast(G.T('Modificación no permitida: se vuelve a cargar la partida.'), 2000); } catch (e) { /* rien */ }
    // (Jamais en boucle : au plus 3 rechargements par minute, ensuite on refuse sans recharger.)
    let n = [];
    try { n = JSON.parse(sessionStorage.getItem(K_LOOP) || '[]').filter(t => now() - t < 60000); } catch (e) { n = []; }
    if (n.length >= 3) { fired = false; return; }
    n.push(now());
    try { sessionStorage.setItem(K_LOOP, JSON.stringify(n)); } catch (e) { /* rien */ }
    setTimeout(() => location.reload(), 900);
  }

  // ---------------- la partie vue à travers le garde ----------------
  const raw = v => (v && typeof v === 'object' && toRaw.has(v) ? toRaw.get(v) : v);
  const H = {
    get(t, k) {
      const v = R.get(t, k);
      return v && typeof v === 'object' ? view(v) : v;
    },
    set(t, k, v) {
      v = raw(v);
      if (t[k] === v && R.getOwnPropertyDescriptor(t, k)) return true;   // (rien ne change)
      if (!legit()) { caught(str(k)); return true; }                    // (refusée, sans erreur)
      return R.set(t, k, v);
    },
    deleteProperty(t, k) {
      if (!(k in t)) return true;
      if (!legit()) { caught(str(k)); return true; }
      return R.deleteProperty(t, k);
    },
    defineProperty(t, k, d) {
      if (!legit()) { caught(str(k)); return true; }
      if ('value' in d) d = Object.assign({}, d, { value: raw(d.value) });
      return R.defineProperty(t, k, d);
    },
    setPrototypeOf() { return false; },
    preventExtensions() { return false; }
  };
  function view(o) {
    if (!active || !o || typeof o !== 'object') return o;
    if (toRaw.has(o)) return o;                            // (déjà une vue)
    let v = toView.get(o);
    if (!v) { v = new P(o, H); toView.set(o, v); toRaw.set(v, o); }
    return v;
  }

  // ---------------- empreinte de la copie du navigateur ----------------
  // (cyrb53 : rapide, et pas un vrai secret : le code est public. Ça arrête l'édition à la main.)
  const PEPPER = 'ps-isen-' + 'guard-2026';
  function sign(s) {
    s = PEPPER + s;
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }

  // Signature d'une copie gardée sous la clé k (localStorage k + '.sig'). K_SIGNED : la signature
  // a commencé dans ce navigateur ; avant, une copie sans signature est acceptée (une fois).
  const K_SIG = '.sig', K_SIGNED = 'ps.guard.on';
  function stored(k, v) {
    const sig = localStorage.getItem(k + K_SIG);
    if (sig == null) return !localStorage.getItem(K_SIGNED);      // (copie d'avant la signature)
    return sig === sign(v);
  }
  function stamp(k, v) {
    localStorage.setItem(k + K_SIG, sign(v));
    localStorage.setItem(K_SIGNED, '1');
  }
  function unstamp(k) { localStorage.removeItem(k + K_SIG); }

  return Object.freeze({ view, legit, sign, stored, stamp, unstamp, caught, get active() { return active; } });
})();
