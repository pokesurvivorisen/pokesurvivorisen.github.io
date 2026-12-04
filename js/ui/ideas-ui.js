/* ============ ideas-ui.js — Boîte à idées (accueil, en bas à gauche) ============
 * FORK PokéSurvivor ISEN. Réglages : G.FORK.features.ideas (js/data/fork-config.js).
 *
 * Joueurs : le bouton « Une idée ? » ouvre une fenêtre pour écrire une idée (patch, chose à
 * ajouter...) envoyée telle quelle, sans filtre, avec le pseudo du compte. Il faut un compte en
 * ligne (Firebase) : en invité ou hors ligne, la fenêtre explique pourquoi.
 * Admins (admins/{uid} = true dans la Realtime Database, comme le menu F3) : un second bouton,
 * « Idées reçues », qui liste les messages (les plus récents d'abord) et permet de les effacer.
 *
 * Stockage (Realtime Database, règles dans database.rules.json) :
 *   ideas/{id}       { u: uid, n: pseudo, m: message, t: heure du serveur, v: version, l: langue }
 *                    seuls les admins lisent et effacent
 *   ideasRate/{uid}  { t: dernier envoi, w: début de la fenêtre de 24 h, n: envois dans la fenêtre }
 * Les deux sont écrits d'un coup (update multi-chemins) : le serveur refuse une idée si ce
 * compteur n'est pas mis à jour avec, et refuse le compteur avant `cooldown` secondes ou au-delà
 * de `perDay` envois en 24 h. Le client fait le même calcul pour prévenir avant d'envoyer.
 */
G.IdeasUI = (() => {
  const $ = G.UI.$;
  const T = s => G.T(s), F = (s, ...a) => G.I18n.f(s, ...a);
  const cfg = () => (G.FORK && G.FORK.features && G.FORK.features.ideas) || null;
  const DAY = 86400000;
  const TS = () => firebase.database.ServerValue.TIMESTAMP;
  let admin = null;                         // { uid, ok } : déjà vérifié pour ce compte
  let busy = false;

  const fb = () => { const f = G.DB.fb; return f && f.rtdb && f.uid && G.DB.online ? f : null; };
  const name = () => String((G.Social && G.Social.me && G.Social.me.name) || G.DB.user || '?').slice(0, 24);
  /** La Realtime Database n'est connectée que le temps qu'il faut (comme social.js et debug-gate.js). */
  function online(f) { f.rtdb.goOnline(); }
  function offline(f) { if (!G.Social.room && !(G.Plaza && G.Plaza.active)) f.rtdb.goOffline(); }

  // ---------------- boutons de l'accueil ----------------
  function init() {
    const c = cfg();
    $('idea-btn').classList.toggle('hidden', !c);
    if (!c) return;
    $('idea-btn').innerHTML = G.Icons.html('bulb', 18) + ` <span>${T('¿Una idea?')}</span>`;
    $('idea-admin').innerHTML = G.Icons.html('inbox', 18) + ` <span>${T('Ideas recibidas')}</span>`;
    $('idea-btn').onclick = () => { G.Audio.sfx('click'); openSend(); };
    $('idea-admin').onclick = () => { G.Audio.sfx('click'); openInbox(); };
    $('idea-close').onclick = () => $('scr-idea').classList.add('hidden');
    $('ideas-close').onclick = () => $('scr-ideas').classList.add('hidden');
    $('ideas-reload').onclick = () => { G.Audio.sfx('click'); loadInbox(); };
    $('idea-form').onsubmit = e => { e.preventDefault(); send(); };
    $('idea-text').oninput = count;
    for (const id of ['scr-idea', 'scr-ideas']) $(id).onclick = e => { if (e.target === $(id)) $(id).classList.add('hidden'); };
  }

  /** À chaque ouverture de l'accueil : le bouton admin seulement pour un compte admin. */
  async function onMenu() {
    const box = $('idea-admin');
    if (!cfg()) return;
    const f = fb();
    if (!f) { box.classList.add('hidden'); return; }
    if (!admin || admin.uid !== f.uid) {
      admin = { uid: f.uid, ok: false };
      admin.ok = !!(G.DebugGate && await G.DebugGate.isAdmin());
    }
    box.classList.toggle('hidden', !admin.ok || admin.uid !== (fb() || {}).uid);
  }

  // ---------------- envoyer une idée ----------------
  function msg(t, kind) {
    const el = $('idea-msg');
    el.textContent = t ? T(t) : '';
    el.className = 'note idea-msg' + (kind ? ' ' + kind : '');
  }
  function count() {
    const n = $('idea-text').value.length, max = cfg().maxLen;
    $('idea-count').textContent = n + ' / ' + max;
    $('idea-count').classList.toggle('bad', n > max);
  }

  function openSend() {
    const c = cfg(), f = fb();
    $('idea-text').maxLength = c.maxLen;
    $('idea-rules').textContent = F('Tu mensaje llega tal cual a los creadores del juego, con tu nombre. Una idea cada {x} minutos, {x} al día como mucho.',
      Math.round(c.cooldown / 60), c.perDay);
    $('idea-send').disabled = !f;
    msg(f ? '' : 'Para enviar una idea hace falta una cuenta conectada (no en modo invitado).', f ? '' : 'bad');
    count();
    $('scr-idea').classList.remove('hidden');
    if (f) setTimeout(() => $('idea-text').focus(), 50);
  }

  /** Ce que dit le compteur : null si on peut envoyer, sinon le texte qui explique. */
  function blocked(rate, now) {
    const c = cfg();
    if (!rate) return null;
    const wait = rate.t + c.cooldown * 1000 - now;
    if (wait > 0) return F('Espera {x} s antes de enviar otra idea.', Math.ceil(wait / 1000));
    if (rate.w > now - DAY && rate.n >= c.perDay) {
      const h = Math.ceil((rate.w + DAY - now) / 3600000);
      return F('Ya has enviado {x} ideas hoy. Podrás enviar más dentro de {x} h.', c.perDay, h);
    }
    return null;
  }

  async function send() {
    const c = cfg(), f = fb();
    const text = $('idea-text').value.trim();
    if (busy || !f) return;
    if (!text) { msg('Escribe tu idea primero.', 'bad'); return; }
    if (text.length > c.maxLen) { msg(F('Como mucho {x} caracteres.', c.maxLen), 'bad'); return; }
    busy = true;
    $('idea-send').disabled = true;
    msg('Enviando…');
    online(f);
    try {
      const db = f.rtdb;
      // heure du serveur (pour calculer le délai comme lui)
      const off = (await db.ref('.info/serverTimeOffset').once('value')).val() || 0;
      const now = Date.now() + off;
      const rate = (await db.ref('ideasRate/' + f.uid).once('value')).val();
      const why = blocked(rate, now);
      if (why) { msg(why, 'bad'); return; }
      const fresh = !rate || rate.w <= now - DAY;
      const id = db.ref('ideas').push().key;
      await db.ref().update({
        ['ideas/' + id]: { u: f.uid, n: name(), m: text, t: TS(), v: String((G.Updater && G.Updater.version) || '').slice(0, 24), l: String(G.I18n.lang || '').slice(0, 5) },
        ['ideasRate/' + f.uid]: { t: TS(), w: fresh ? TS() : rate.w, n: fresh ? 1 : rate.n + 1 }
      });
      $('idea-text').value = '';
      count();
      G.Audio.sfx('confirm');
      msg('¡Gracias! Tu idea ha llegado.', 'good');
    } catch (e) {
      console.warn('[Ideas]', e && e.code);
      msg(e && /PERMISSION/i.test(String(e.code || e.message)) ? 'Demasiadas ideas seguidas: espera un poco.' : 'No se ha podido enviar. Inténtalo más tarde.', 'bad');
    } finally {
      busy = false;
      $('idea-send').disabled = !fb();
      offline(f);
    }
  }

  // ---------------- boîte de réception (admins) ----------------
  function openInbox() {
    $('scr-ideas').classList.remove('hidden');
    loadInbox();
  }

  async function loadInbox() {
    const f = fb(), box = $('ideas-list');
    if (!f) return;
    box.innerHTML = `<p class="note">${T('Cargando…')}</p>`;
    online(f);
    try {
      const snap = await f.rtdb.ref('ideas').orderByChild('t').limitToLast(300).once('value');
      const list = [];
      snap.forEach(ch => { list.push(Object.assign({ id: ch.key }, ch.val())); });
      list.sort((a, b) => b.t - a.t);
      $('ideas-sub').textContent = F('{x} ideas', list.length);
      render(list);
    } catch (e) {
      box.innerHTML = `<p class="note bad">${T('No se han podido cargar las ideas.')}</p>`;
    } finally { offline(f); }
  }

  function render(list) {
    const box = $('ideas-list');
    box.innerHTML = '';
    if (!list.length) { box.innerHTML = `<div class="lobby-pop-empty">${G.Icons.html('inbox', 40)}<p>${T('Todavía no hay ideas.')}</p></div>`; return; }
    for (const it of list) {
      const el = document.createElement('div');
      el.className = 'idea-row';
      const head = document.createElement('div');
      head.className = 'idea-head';
      const who = document.createElement('b');
      who.textContent = it.n || '?';
      who.setAttribute('translate', 'no');
      const when = document.createElement('small');
      when.textContent = new Date(it.t || 0).toLocaleString(G.I18n.locale) + (it.v ? ' · v' + it.v : '') + (it.l ? ' · ' + it.l : '');
      const del = document.createElement('button');
      del.className = 'btn small ghost';
      del.type = 'button';
      del.textContent = T('Borrar');
      del.onclick = () => remove(it.id, el, del);
      head.append(who, when, del);
      const body = document.createElement('p');
      body.className = 'idea-body';
      body.setAttribute('translate', 'no');
      body.textContent = it.m || '';                          // (texte brut : jamais de HTML)
      el.append(head, body);
      box.appendChild(el);
    }
  }

  /** Effacer : un premier clic arme le bouton, le second efface. */
  async function remove(id, el, btn) {
    if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.textContent = T('¿Seguro?'); btn.classList.add('gold'); return; }
    const f = fb();
    if (!f) return;
    btn.disabled = true;
    online(f);
    try { await f.rtdb.ref('ideas/' + id).remove(); el.remove(); G.Audio.sfx('back'); }
    catch (e) { btn.disabled = false; G.UI.toast(T('No se ha podido borrar.'), 2500); }
    finally { offline(f); }
  }

  return { init, onMenu };
})();
