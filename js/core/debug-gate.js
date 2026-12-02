/* ============ debug-gate.js — menu de test (F3) en ligne, pour les admins ============
 * FORK PokéSurvivor ISEN. Le menu de test (js/debug/debug.js) n'est pas dans la version
 * publiée (tools/build.js le retire de index.html et de app.min.js). En ligne, F3 le
 * charge à la demande, mais seulement pour un compte admin : admins/{uid} = true dans la
 * Realtime Database (mis à la main dans la console Firebase, comme pour vider le chat de
 * la Place ; database.rules.json : chacun ne peut lire que sa propre ligne).
 *
 * On ne demande rien tant que personne n'appuie sur F3 (la Realtime Database ne se
 * connecte qu'à ce moment, puis se déconnecte comme le fait social.js). Dans dev.html, le
 * menu est déjà chargé : rien à faire ici.
 */
G.DebugGate = (() => {
  const SRC = 'js/debug/debug.js';
  let checked = null, loading = false;            // checked : uid déjà vérifié -> true / false

  /** Ton compte est-il admin ? (une seule lecture par compte) */
  async function isAdmin() {
    const fb = G.DB.fb;
    if (!fb || !fb.rtdb || !fb.uid) return false;
    if (checked && checked.uid === fb.uid) return checked.ok;
    let ok = false;
    try {
      fb.rtdb.goOnline();
      ok = (await fb.rtdb.ref('admins/' + fb.uid).once('value')).val() === true;
    } catch (e) { ok = false; }
    // (Déconnectée à nouveau, sauf si une salle ou la Place s'en sert.)
    if (!G.Social.room && !(G.Plaza && G.Plaza.active)) fb.rtdb.goOffline();
    checked = { uid: fb.uid, ok };
    return ok;
  }

  function load() {
    loading = true;
    // Dans la version publiée, le jeu est enfermé dans une fonction (tools/build.js) : G n'existe
    // pas pour un fichier chargé à part comme debug.js. On le lui donne, pour l'admin seulement.
    if (!window.G) window.G = G;
    const s = document.createElement('script');
    s.src = SRC;
    s.onload = () => { loading = false; if (G.Debug) G.Debug.toggle(); };   // (ce F3-là : on l'ouvre tout de suite)
    s.onerror = () => { loading = false; };
    document.head.appendChild(s);
  }

  addEventListener('keydown', e => {
    if (e.key !== 'F3' || G.Debug || loading) return;   // (déjà chargé : debug.js gère F3 lui-même)
    // (Hors ligne, ou compte déjà vérifié non admin : F3 garde son rôle dans le navigateur.)
    const fb = G.DB.fb;
    if (!fb || !fb.rtdb || (checked && checked.uid === fb.uid && !checked.ok)) return;
    e.preventDefault();
    isAdmin().then(ok => { if (ok && !G.Debug && !loading) load(); });
  }, true);

  return { isAdmin };
})();
