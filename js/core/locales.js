/* ============ locales.js — idioma del jugador (antes que nada) ============
 * Lo usan la pantalla de carga (boot.js) y el juego (i18n.js). No guarda nada del jugador.
 * Idioma: el elegido en Ajustes; si no, /en/ en la dirección o el del navegador.
 *
 * Francés: aquí mismo se pide su diccionario, js/lang/fr.js (lo genera
 * tools/build.js), antes que el juego. Si no llega, el juego sale en inglés.
 * La huella ?v= de este script (la pone build.js) va también al diccionario.
 * FORK : seuls le français et l’anglais restent (2026-12-02). L’espagnol reste la
 * langue des clés de traduction, mais ne se choisit plus : un ancien choix (es, it,
 * pt-BR, zh…) est ignoré et le jeu suit la langue du navigateur (sinon l’anglais).
 */
window.PS_LOCALES = (() => {
  const choices = [['fr', 'Français', 'fr-FR'], ['en', 'English', 'en-GB']];
  function normalize(value) {
    const s = String(value || '').toLowerCase().replace(/_/g, '-');
    return choices.find(([id]) => s === id || s.startsWith(id + '-'))?.[0] || null;
  }
  let saved;
  try { saved = localStorage.getItem('ps.lang'); } catch (e) { /* storage can be blocked */ }
  const lang = normalize(saved) || (/\/en(\/|$)/.test(location.pathname) ? 'en' : null)
    || normalize((navigator.languages && navigator.languages[0]) || navigator.language) || 'en';
  document.documentElement.lang = lang;
  if (lang !== 'en') {
    const me = document.currentScript, v = me && /[?&]v=([\w-]+)/.exec(me.src);
    // Mientras se lee la página: se ejecuta antes que los scripts del juego (defer).
    document.write(`<script src="js/lang/${lang}.js${v ? '?v=' + v[1] : ''}"><\/script>`);
  }
  return { choices, normalize, lang, locale: choices.find(([id]) => id === lang)[2] };
})();
