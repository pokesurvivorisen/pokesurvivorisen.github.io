/* ============ social-ui.js — apodo, amigos, sala e invitaciones ============ */
(() => {
  const $ = G.UI.$;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** ¿Se puede usar lo online? Si no, explica por qué. */
  function needOnline() {
    if (G.DB.online) return true;
    G.UI.toast(G.DB.guest ? 'Crea una cuenta para jugar con amigos y salir en el ranking.'
      : 'Esto necesita la versión online del juego (con la nube).', 3200);
    return false;
  }

  // ======================= APODO =======================

  G.NickUI = (() => {
    let then = null, skipped = false;

    function init() {
      $('nick-form').onsubmit = async e => {
        e.preventDefault();
        $('nick-err').textContent = '';
        $('nick-ok').disabled = true;
        const r = await G.Social.claimNick($('nick-in').value);
        $('nick-ok').disabled = false;
        if (!r.ok) { $('nick-err').textContent = r.error; G.Audio.sfx('error'); return; }
        G.Audio.sfx('confirm');
        G.UI.toast('Tu apodo es ' + G.Social.me.name);
        const cb = then; then = null;
        if (cb) cb(); else G.MenuUI.open();
      };
      $('nick-later').onclick = () => { skipped = true; then = null; G.MenuUI.open(); };
    }

    /** @param next  qué abrir después de elegirlo */
    function open(next) {
      then = next || null;
      G.UI.show('scr-nick');
      $('nick-err').textContent = '';
      $('nick-in').value = '';
      setTimeout(() => $('nick-in').focus(), 50);
    }

    return { init, open, get skipped() { return skipped; } };
  })();

  /** Abre `fn` si tienes apodo; si no, pide el apodo primero. */
  /*
   * FORK : pastille et texte d'un ami selon sa présence (js/net/social.js, presence) :
   * vert en ligne, doré en partie, gris hors ligne (« vu il y a… »), violet demande en attente.
   */
  function presDot(f) {
    if (f.status !== 'ok') return 'pend';
    if (!G.Social.presence) return 'on';
    return f.online ? (f.play ? 'play' : 'on') : '';
  }
  function presText(f) {
    if (f.status === 'in') return G.T('Quiere ser tu amigo');
    if (f.status === 'out') return G.T('Solicitud enviada');
    if (!G.Social.presence) return '';
    if (f.online) return G.T(f.play ? 'Jugando' : 'En línea');
    if (!f.seen) return G.T('Desconectado');
    const m = Math.floor((G.Social.now() - f.seen) / 60000);
    return m < 1 ? G.T('Visto hace un momento') : m < 60 ? G.I18n.f('Visto hace {x} min', m)
      : m < 48 * 60 ? G.I18n.f('Visto hace {x} h', Math.floor(m / 60)) : G.I18n.f('Visto hace {x} días', Math.floor(m / 1440));
  }

  function withNick(fn) {
    if (!needOnline()) return;
    if (G.Social.me) { fn(); return; }
    G.Social.start().then(r => { if (r === 'ok') fn(); else G.NickUI.open(fn); });
  }

  // ======================= AMIGOS =======================

  G.FriendsUI = (() => {
    let tab = 'friends', dirPlayers = null, dirLoading = false, dirErr = false, dirQuery = '';

    function init() {
      $('fr-add').onsubmit = async e => {
        e.preventDefault();
        const name = $('fr-name').value;
        msg('');
        const r = await G.Social.request(name);
        msg(r.ok ? r.msg : r.error, !r.ok);
        if (r.ok) $('fr-name').value = '';
      };
      $('fr-room').onclick = () => G.LobbyUI.open();
      document.querySelectorAll('#fr-tabs .tab').forEach(t => {
        t.onclick = () => {
          tab = t.dataset.tab;
          if (tab === 'dir') loadDir(false);
          render();
        };
      });
      $('fr-dir-q').oninput = () => { dirQuery = $('fr-dir-q').value; if (tab === 'dir') renderDir(); };
      $('fr-dir-refresh').onclick = () => loadDir(true);
      G.Social.on(() => { if (G.UI.isOpen('scr-friends')) render(); });
    }

    function msg(t, bad) {
      $('fr-msg').textContent = t || '';
      $('fr-msg').style.color = bad ? '#ffb0b8' : '';
      if (t) G.Audio.sfx(bad ? 'error' : 'confirm');
    }

    async function loadDir(force) {
      if (dirLoading) return;
      dirLoading = true; dirErr = false;
      if (tab === 'dir' && G.UI.isOpen('scr-friends')) renderDir();
      try {
        dirPlayers = await G.Social.listPlayers(force);
      } catch (e) {
        console.warn('[Social] annuaire:', e.code || e.message);
        dirErr = true;
      } finally {
        dirLoading = false;
        if (tab === 'dir' && G.UI.isOpen('scr-friends')) renderDir();
      }
    }

    function open() {
      withNick(() => {
        tab = 'friends'; dirQuery = ''; $('fr-dir-q').value = '';
        G.UI.show('scr-friends', true); msg(''); render();
        G.Social.ensureFriends().then(() => { if (G.UI.isOpen('scr-friends')) render(); });
      });
    }

    // (Sin "en línea" desde el 20-10-2026: costaba 1/4 de las escrituras de Firestore.)
    function stateText(f) {
      return presText(f);
    }

    function renderDir() {
      const box = $('fr-dir-list'), info = $('fr-dir-msg');
      $('fr-dir-refresh').disabled = dirLoading;
      if (dirLoading && !dirPlayers) {
        info.textContent = '';
        box.innerHTML = `<p class="sub">${G.T('Cargando…')}</p>`;
        return;
      }
      if (dirErr && !dirPlayers) {
        info.textContent = '';
        box.innerHTML = `<p class="sub">${G.T('No se pudo cargar la lista de jugadores.')}</p>`;
        return;
      }
      const all = dirPlayers || [];
      const q = dirQuery.trim().toLowerCase();
      const filtered = q ? all.filter(p => p.name.toLowerCase().includes(q)) : all;
      info.textContent = filtered.length === 1 ? G.I18n.f('{x} jugador', 1) : G.I18n.f('{x} jugadores', filtered.length);
      box.innerHTML = '';
      if (!filtered.length) {
        box.innerHTML = `<p class="sub">${G.T(all.length ? 'Ningún jugador encontrado.' : 'No hay jugadores todavía.')}</p>`;
        return;
      }
      for (const p of filtered) {
        const isMe = p.uid === G.Social.uid;
        const f = !isMe ? G.Social.friends.find(x => x.uid === p.uid) : null;
        const dot = isMe ? 'on' : f ? presDot(f) : '';
        const sub = isMe ? G.T('Tú')
          : f ? esc(f.status === 'ok' ? (stateText(f) || G.T('Ya sois amigos')) : stateText(f))
          : p.title ? esc(p.title) : '';
        const el = document.createElement('div');
        el.className = 'fr-row';
        el.innerHTML = `<i class="dot ${dot}"></i><b translate="no"><a href="#" class="plink" title="${esc(G.T('Ver su perfil'))}">${esc(p.name)}</a></b>` +
          (sub ? `<span class="st"${!isMe && !f && p.title ? ' translate="no"' : ''}>${sub}</span>` : '') +
          `<span class="grow"></span>`;
        el.querySelector('.plink').onclick = e => { e.preventDefault(); G.ProfileUI.show(p.uid); };
        if (!isMe) {
          if (f && f.status === 'ok') {
            el.insertAdjacentHTML('beforeend', `<span class="st fr-tag">${G.T('Ya sois amigos')}</span>`);
          } else if (f && f.status === 'out') {
            el.insertAdjacentHTML('beforeend', `<span class="st fr-tag">${G.T('Solicitud enviada')}</span>`);
          } else {
            const b = document.createElement('button');
            b.className = 'btn small gold';
            b.textContent = G.T(f && f.status === 'in' ? 'Aceptar' : 'Añadir amigo');
            b.onclick = async () => {
              b.disabled = true;
              const cur = G.Social.friends.find(x => x.uid === p.uid);
              const r = cur && cur.status === 'in' ? await G.Social.accept(p.uid) : await G.Social.request(p.name);
              G.UI.toast(r.ok ? r.msg : r.error, 2600);
              G.Audio.sfx(r.ok ? 'confirm' : 'error');
              if (!r.ok) b.disabled = false;
              else b.textContent = G.T(cur && cur.status === 'in' ? 'Ya sois amigos' : 'Solicitud enviada');
            };
            el.appendChild(b);
          }
        }
        box.appendChild(el);
      }
    }

    function render() {
      const room = G.Social.room;
      $('fr-me').innerHTML = 'Tu apodo: <b class="gold" translate="no">' + esc(G.Social.me ? G.Social.me.name : '') + '</b> · dáselo a tus amigos para que te añadan.';
      $('fr-room').classList.toggle('hidden', !room);
      document.querySelectorAll('#fr-tabs .tab').forEach(t => t.classList.toggle('on', t.dataset.tab === tab));
      $('fr-tab-friends').classList.toggle('hidden', tab !== 'friends');
      $('fr-tab-dir').classList.toggle('hidden', tab !== 'dir');
      if (tab === 'dir') { renderDir(); return; }
      const list = G.Social.friends.sort((a, b) => {
        const rank = f => f.status === 'in' ? 0 : f.status === 'ok' ? (f.online ? (f.play ? 2 : 1) : 3) : 4;   // (FORK : en ligne d'abord)
        return rank(a) - rank(b) || a.name.localeCompare(b.name);
      });
      const box = $('fr-list');
      box.innerHTML = '';
      if (!list.length) {
        box.innerHTML = '<p class="sub">Aún no tienes amigos añadidos. Escribe arriba el apodo de un amigo.</p>';
        return;
      }
      for (const f of list) {
        const el = document.createElement('div');
        el.className = 'fr-row';
        const dot = presDot(f);
        const inRoom = room && room.members.some(m => m.uid === f.uid);
        el.innerHTML = `<i class="dot ${dot}"></i><b translate="no"><a href="#" class="plink" title="Ver su perfil">${esc(f.name)}</a></b><span class="st">${inRoom ? 'En tu sala' : stateText(f)}</span><span class="grow"></span>`;
        if (f.status === 'ok') el.querySelector('.plink').onclick = e => { e.preventDefault(); G.ProfileUI.show(f.uid); };
        else el.querySelector('.plink').onclick = e => e.preventDefault();
        const btn = (txt, cls, fn) => {
          const b = document.createElement('button');
          b.className = 'btn small ' + cls; b.textContent = txt; b.onclick = fn; el.appendChild(b); return b;
        };
        if (f.status === 'in') {
          btn('Aceptar', 'gold', async () => { const r = await G.Social.accept(f.uid); msg(r.ok ? r.msg : r.error, !r.ok); });
          btn('Rechazar', 'ghost', () => G.Social.remove(f.uid));
        } else if (f.status === 'out') {
          btn('Cancelar', 'ghost', () => G.Social.remove(f.uid));
        } else {
          if (!inRoom && (!room || room.isHost)) {
            btn('Invitar', 'gold', async () => {
              const r = await G.Social.invite(f.uid);
              msg(r.ok ? r.msg : r.error, !r.ok);
              if (r.ok) G.LobbyUI.open();
            });
          }
          btn('Quitar', 'ghost', () => { if (confirm('¿Quitar a ' + f.name + ' de tus amigos?')) G.Social.remove(f.uid); });
        }
        box.appendChild(el);
      }
    }

    return { init, open, render };
  })();

  // ======================= SALA =======================

  G.LobbyUI = (() => {
    let membersKey = '';

    /*
     * FORK : le salon s'ouvre aussi seul (bouton « Jouer » du menu) : toi, en hôte, sans salle
     * Firebase ; elle n'est créée qu'au moment d'inviter un ami. Seul, « Jouer » lance une partie solo.
     */
    function soloRoom() {
      const s = G.DB.save || {}, dex = s.partner || 25;
      return { solo: true, isHost: true, host: 'me',
               members: [{ uid: 'me', name: (G.Social.me && G.Social.me.name) || G.DB.user || G.T('Tú'), dex, shiny: !!s.partnerShiny && G.DB.ownsShiny(dex) }] };
    }
    const curRoom = () => G.Social.room || soloRoom();

    function init() {
      $('lobby-leave').onclick = async () => {
        await G.Social.leaveRoom();
        G.Net.close();
        invited.clear();
        membersKey = ''; render();                // (on reste dans le salon, seul)
      };
      $('lobby-menu').onclick = () => G.MenuUI.open();
      $('lobby-pop-close').onclick = () => { G.Audio.sfx('back'); closeInvite(); };
      $('lobby-pop').onclick = e => { if (e.target === $('lobby-pop')) closeInvite(); };
      $('lobby-pop-friends').onclick = () => { closeInvite(); G.FriendsUI.open(); };
      addEventListener('keydown', e => { if (e.key === 'Escape' && !$('lobby-pop').classList.contains('hidden')) closeInvite(); });
      $('lobby-start').onclick = start;
      $('lobby-start').dataset.sfx = 'confirm';
      // Conecta / desconecta la red al entrar o salir de una sala.
      G.Social.on(what => {
        const room = G.Social.room;
        if (room) {
          G.Net.open(room.id, room.isHost, room.host);
          // En partida la lista de la sala no echa a nadie (puede faltar alguien un
          // momento por un corte con la base de datos): manda el canal directo.
          if (!G.Coop.active && !room.lost) G.Net.syncMembers(room.members.map(m => m.uid));
        } else if (G.Net.open_) G.Net.close();
        if (what === 'room-closed') {
          G.UI.toast('La sala se ha cerrado', 2600);
          if (G.UI.isOpen('scr-lobby')) G.MenuUI.open();
        }
        if (G.UI.isOpen('scr-lobby')) render();
      });
      // FORK : réseau local (G.FORK.features.lanMic, voir G.Net.lanAccess).
      $('lobby-lan-btn').onclick = async () => {
        if (await G.Net.lanAccess()) G.UI.toast('Red local activada: conectando…', 2600);
        else G.UI.toast('Sin permiso para el micrófono: no se puede activar la red local.', 3200);
        renderLan();
      };
      G.Net.onPeer((u, state) => {
        if (state === 'failed') lanFailed();
        // FORK : un invité qui (re)se connecte reçoit le mode choisi par l'hôte.
        const room = G.Social.room;
        if (room && room.isHost) sendMode();
        if (G.UI.isOpen('scr-lobby')) render();
      });
      // FORK : l'invité apprend le mode (coop / duel) choisi par l'hôte de la salle.
      G.Net.on((from, msg) => {
        const room = G.Social.room;
        if (!msg || msg.k !== 'lmode' || !room || from !== room.host) return;
        mode = msg.mode === 'duel' || msg.mode === 'battle' || msg.mode === 'holdem' ? msg.mode : 'coop';   // (FORK : + combat au tour par tour, + poker)
        if (msg.he != null) heStake = msg.he | 0;
        duelRules = G.Duel.clampRules(msg.rules || Object.assign({}, duelRules, msg.lvl ? { lvl: msg.lvl } : {}));
        if (G.UI.isOpen('scr-lobby')) render();
      });
    }

    /** preset : un mode à choisir d'entrée (le Casino ouvre la salle en 'holdem'), seulement pour l'hôte. */
    function open(preset) {
      if (typeof preset === 'string' && curRoom().isHost && (preset !== 'holdem' || G.HoldemUI.enabled())) { mode = preset; sendMode(); }
      if (G.Social.room) G.Social.refreshMember();
      if (G.DB.online && G.FIREBASE_CONFIG) {
        const refresh = () => { if (G.UI.isOpen('scr-lobby')) { membersKey = ''; render(); } };
        (G.Social.started ? Promise.resolve() : G.Social.start()).then(() => G.Social.ensureFriends()).then(refresh).catch(() => {});
      }
      G.UI.show('scr-lobby', true);
      membersKey = '';
      $('lobby-mode').dataset.k = '';          // FORK : mode et attaques de duel redessinés à chaque ouverture
      render();
    }

    function close() { G.UI.hide('scr-lobby'); closeInvite(); }

    // ---------------- FORK : fenêtre « Inviter un ami » (le « + » d'une place libre) ----------------
    const invited = new Set();                 // (déjà invités depuis cette salle : « Invité ✓ »)
    function openInvite() {
      if (G.DB.online && G.FIREBASE_CONFIG && !G.Social.started) G.Social.start().then(() => G.Social.ensureFriends()).then(renderInvite).catch(() => {});
      $('lobby-pop').classList.remove('hidden');
      renderInvite();
    }
    function closeInvite() { $('lobby-pop').classList.add('hidden'); }
    function renderInvite() {
      const room = curRoom(), ms = room.members;
      const left = G.Social.MAX_PLAYERS - ms.length;
      $('lobby-pop-sub').textContent = G.I18n.f('Plazas libres en tu sala: {x}', left);
      const box = $('lobby-pop-list');
      box.innerHTML = '';
      // En ligne d'abord, puis en partie, puis les autres ; et par nom.
      const rank = f => (f.online && !f.play ? 0 : f.online ? 1 : 2);
      const list = G.Social.friends.filter(f => f.status === 'ok' && !ms.some(m => m.uid === f.uid))
        .sort((x, y) => rank(x) - rank(y) || x.name.localeCompare(y.name));
      if (!list.length) {
        box.innerHTML = `<div class="lobby-pop-empty">${G.Icons.html('friends', 40)}<p>${G.T('Aún no tienes amigos añadidos.')}</p></div>`;
        return;
      }
      for (const f of list) {
        const el = document.createElement('div');
        el.className = 'fr-row lobby-pop-row';
        el.innerHTML = `<i class="dot ${presDot(f)}"></i><span class="lobby-pop-n"><b translate="no">${esc(f.name)}</b><small>${esc(presText(f))}</small></span><span class="grow"></span>`;
        const b = document.createElement('button');
        const done = invited.has(f.uid);
        b.className = 'btn small ' + (done ? 'ghost' : 'gold');
        b.type = 'button';
        b.disabled = done || left <= 0;
        b.textContent = done ? G.T('Ya invitado') + ' ✓' : G.T('Invitar');
        // (Seul : la salle Firebase est créée à la première invitation.)
        b.onclick = () => withNick(async () => {
          b.disabled = true;
          if (!G.Social.room) {
            try { await G.Social.createRoom(); } catch (e) { G.UI.toast(G.T('No se ha podido crear la sala.'), 3000); b.disabled = false; return; }
            membersKey = '';
          }
          const r = await G.Social.invite(f.uid);
          if (r.ok) { invited.add(f.uid); G.Audio.sfx('confirm'); } else b.disabled = false;
          G.UI.toast(r.ok ? r.msg : r.error);
          render();
          renderInvite();
        });
        el.appendChild(b);
        box.appendChild(el);
      }
    }

    // FORK : après un premier échec de connexion, propose le « réseau local ». Si le micro est
    // déjà autorisé pour le site (une autre fois), il s'active tout seul, sans bouton.
    let lanHint = false;
    async function lanFailed() {
      const f = G.FORK && G.FORK.features;
      if (!f || !f.lanMic || G.Net.lan || lanHint) return;
      lanHint = true;
      if (await G.Net.micGranted()) await G.Net.lanAccess();
      renderLan();
    }
    function renderLan() { $('lobby-lan').classList.toggle('hidden', !lanHint || G.Net.lan || !G.Social.room); }

    function connText(m, room) {
      if (room.solo) return 'Tú';
      if (m.uid === room.host) return 'Anfitrión';
      if (!room.isHost) return m.uid === G.Social.uid ? 'Tú' : 'En la sala';
      const mode = G.Net.mode(m.uid);
      return mode === 'direct' ? (G.Net.viaTurn(m.uid) ? 'Conectado (por servidor)' : 'Conectado') : mode === 'relay' ? 'Conectado (por servidor)' : mode === 'failed' ? 'No se pudo conectar (reintentando…)' : 'Conectando…';
    }

    function render() {
      const room = curRoom();
      const ms = room.members;
      const online = !!(G.DB.online && G.FIREBASE_CONFIG);
      $('lobby-sub').textContent = room.solo
        ? (online ? G.T('Juega solo o invita a tus amigos (hasta 4) para jugar juntos.') : G.T('Juega solo. Para jugar con amigos, crea una cuenta.'))
        : room.isHost
        ? 'Eres el anfitrión. Invita a tus amigos (hasta ' + G.Social.MAX_PLAYERS + ') y empezad cuando estéis.'
        : 'Estás en la sala de ' + ((ms.find(m => m.uid === room.host) || {}).name || '…') + '. El anfitrión empezará la partida.';
      $('lobby-leave').classList.toggle('hidden', !!room.solo);

      // FORK : inviter, c'est le « + » d'une place libre (l'hôte, avec un compte en ligne).
      const canInvite = room.isHost && ms.length < G.Social.MAX_PLAYERS && online;
      // Las tarjetas sólo se rehacen si cambian los miembros (los sprites no parpadean).
      const key = ms.map(m => m.uid + ':' + m.dex + ':' + (m.shiny ? 1 : 0)).join('|') + (canInvite ? '+' : '') + (online ? 'o' : '');
      const box = $('lobby-members');
      if (key !== membersKey) {
        membersKey = key;
        box.innerHTML = '';
        for (let i = 0; i < G.Social.MAX_PLAYERS; i++) {
          const m = ms[i];
          const c = document.createElement('div');
          c.className = 'lob-card' + (m ? '' : ' empty');
          if (m) {
            c.style.setProperty('--pc', G.Coop.COLORS[i]);
            c.appendChild(G.UI.spriteCanvas(m.dex, 120, 96, { scale: 2, lively: true, shiny: !!m.shiny }));
            c.insertAdjacentHTML('beforeend', `<b translate="no">${esc(m.name)}</b><small>${esc((G.DEX_BY[m.dex] || {}).name || '')}</small><span class="conn" data-u="${m.uid}"></span>`);
          } else if (room.isHost) {
            // Place libre : un gros « + » qui ouvre la fenêtre d'invitation (sans compte : on explique).
            c.classList.add('inv');
            c.tabIndex = 0;
            c.setAttribute('role', 'button');
            c.innerHTML = `<span class="plus">+</span><span>${G.T(canInvite ? 'Invitar' : 'Libre')}</span>`;
            const go = () => {
              G.Audio.sfx('click');
              if (canInvite) openInvite();
              else G.UI.toast(G.T('Juega solo. Para jugar con amigos, crea una cuenta.'), 3200);
            };
            c.onclick = go;
            c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
          } else c.innerHTML = `<span class="plus">+</span><span>${G.T('Libre')}</span>`;
          box.appendChild(c);
        }
      }
      box.querySelectorAll('.conn').forEach(el => {
        const m = ms.find(x => x.uid === el.dataset.u);
        if (!m) return;
        const t = connText(m, room);
        el.textContent = t;
        el.className = 'conn' + (t === 'Conectando…' ? ' wait' : '');
      });

      if (!canInvite) closeInvite();
      else if (!$('lobby-pop').classList.contains('hidden')) renderInvite();
      // FORK : la difficulté (avant sous « Jouer » dans le menu), pour l'hôte, sauf en duel.
      const dbox = $('lobby-diff');
      dbox.classList.toggle('hidden', !room.isHost || mode !== 'coop');
      $('lobby-diff-title').classList.toggle('hidden', !room.isHost || mode !== 'coop');
      if (room.isHost && mode === 'coop') G.Diff.renderMenu(dbox);

      // FORK : modo de juego (lo elige el anfitrión) y ataques para el duelo (cada uno los suyos).
      renderMode(room);
      renderLan();
      const duel = mode === 'duel';
      const btn = $('lobby-start');
      btn.classList.toggle('hidden', !room.isHost);
      const connecting = ms.some(m => m.uid !== room.host && G.Net.mode(m.uid) === 'connecting');
      const failed = ms.some(m => m.uid !== room.host && G.Net.mode(m.uid) === 'failed');
      // (FORK : seul, en coopératif, « Jouer » lance une partie solo.)
      const duelBad = duel && (ms.length < 2 || ms.length > G.DUEL.maxPlayers);
      // FORK : combat au tour par tour : seul (contre un bot) ou à deux.
      const battle = mode === 'battle', battleBad = battle && ms.length > 2;
      // FORK : Texas Hold'em : il faut de quoi payer l'entrée de la table.
      const holdem = mode === 'holdem', holdemBad = holdem && room.isHost && !G.HoldemUI.canAfford(heStake);
      btn.disabled = !room.isHost || duelBad || battleBad || holdemBad || (ms.length > 1 && (connecting || failed));
      btn.textContent = holdem ? G.T('Sentarse a la mesa') : battle ? G.T('Empezar el combate') : duel ? G.T('Empezar duelo') : ms.length < 2 ? G.T('Jugar') : 'Empezar partida (' + ms.length + '/' + G.Social.MAX_PLAYERS + ')';
      $('lobby-note').textContent = !room.isHost ? 'Cuando el anfitrión empiece, entraréis todos a la vez.'
        : duelBad ? G.T('El duelo es de 2 a 4 jugadores.')
        : battleBad ? G.T('El combate por turnos es de 1 o 2 jugadores.')
        : holdemBad ? G.T('No tienes monedas suficientes para esta mesa.')
        : holdem ? G.T(ms.length < 2 ? 'Contra los bots de la Team Rocket.' : 'Con tus amigos; los bots ocupan las plazas que sobran.')
        : battle ? G.T(ms.length < 2 ? 'Contra un bot: tu equipo contra el suyo.' : 'Contra tu amigo: tu equipo contra el suyo.')
        : ms.length < 2 ? G.T('Partida en solitario.')
        : failed ? 'No se puede conectar con algún amigo: su red (o la tuya) no deja jugar en grupo. Probad con otra wifi o datos móviles; se reintenta solo.'
        : connecting ? 'Conectando con tus amigos…' : 'La partida empieza para todos a la vez.';
    }

    // FORK : « coop » (partie classique sur la même carte) ou « duel » (1 contre 1, js/systems/duel.js).
    let mode = 'coop';
    // FORK : règles du duel (data/duel.js : rules), choisies par l'hôte, les mêmes pour les deux.
    let duelRules = G.Duel.rulesDefault();
    // FORK : table du Texas Hold'em choisie par l'hôte (data/holdem.js : stakes).
    let heStake = 1;
    const sendMode = () => G.Net.broadcast({ k: 'lmode', mode, lvl: duelRules.lvl, rules: duelRules, he: heStake });
    /** Une valeur de règle comme on l'affiche : ×1,5 · 90 s · 3. */
    const fmtRule = (r, v) => r.x ? '×' + String(+v.toFixed(2)).replace('.', ',') : r.s ? v + ' s' : String(v);
    function renderMode(room) {
      const box = $('lobby-mode'), duelBox = $('lobby-duel');
      // (+ le Pokémon choisi : s'il change entre-temps, les attaques proposées changent aussi.)
      const key = mode + (room.isHost ? 'H' : 'G' + JSON.stringify(duelRules)) + ':' + ((G.DB.save && G.DB.save.partner) || 0);
      // FORK : la table de poker (le nombre de joueurs change le nombre de bots).
      const heBox = $('lobby-holdem');
      heBox.classList.toggle('hidden', mode !== 'holdem');
      if (mode === 'holdem') G.HoldemUI.renderInto(heBox, { host: room.isHost, n: room.members.length, stake: heStake, onStake: i => { heStake = i; sendMode(); render(); } });
      if (box.dataset.k === key) return;
      box.dataset.k = key;
      box.innerHTML = '';
      if (room.isHost) {
        // (FORK : deux cartes de même taille, avec une icône et ce que c'est.)
        for (const [id, label, icon, desc] of [
          ['coop', 'Aventura', 'friends', 'Sobrevivid juntos a las hordas, las grietas y los jefes.'],
          ['duel', 'Duelo de 2 a 4', 'fist', 'Cada uno para sí: el último en pie gana la ronda.'],
          ['battle', 'Combate por turnos', 'ball', 'Como en las consolas: 4 ataques, equipos de 6 y la Mochila. Solo contra un bot, o con un amigo.'],
          ['holdem', 'Póker Texas Hold\'em', 'coin', 'Dos cartas, cinco en la mesa, ciegas y all-in. Con tus amigos y bots de la Team Rocket; Miaouss reparte.']]) {
          if (id === 'battle' && !G.BattleUI.enabled()) continue;
          if (id === 'holdem' && !G.HoldemUI.enabled()) continue;
          const b = document.createElement('button');
          b.className = 'mode-card' + (mode === id ? ' on' : '');
          b.innerHTML = `${G.Icons.html(icon, 30)}<span><b>${G.T(label)}</b><small>${G.T(desc)}</small></span>`;
          b.onclick = () => {
            mode = id; sendMode(); G.Audio.sfx('click'); render();
            // FORK : en combat au tour par tour, on montre tout de suite le bouton de l'équipe.
            if (id === 'battle') { const t = $('lobby-battle'); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
          };
          box.appendChild(b);
        }
        // FORK : les règles du duel, un curseur chacune (data/duel.js : rules), seulement en duel.
        if (mode === 'duel') {
          const panel = document.createElement('div');
          panel.className = 'duel-rules';
          panel.innerHTML = `<div class="dr-head"><b>${G.T('Reglas del duelo')}</b><button class="btn small ghost" type="button">${G.T('Por defecto')}</button></div>`;
          panel.querySelector('button').onclick = () => { duelRules = G.Duel.rulesDefault(); sendMode(); G.Audio.sfx('click'); box.dataset.k = ''; render(); };
          for (const r of G.DUEL.rules) {
            const lab = document.createElement('label');
            lab.className = 'duel-lvl';
            lab.innerHTML = `<span>${G.T(r.label)}</span>
              <input type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${duelRules[r.id]}"><b>${fmtRule(r, duelRules[r.id])}</b>`;
            const input = lab.querySelector('input'), out = lab.querySelector('b');
            input.oninput = () => {
              duelRules = G.Duel.clampRules(Object.assign({}, duelRules, { [r.id]: +input.value }));
              out.textContent = fmtRule(r, duelRules[r.id]);
              G.DuelUI.renderInto($('lobby-duel'), duelRules);
            };
            input.onchange = () => { sendMode(); G.Audio.sfx('select'); };
            panel.appendChild(lab);
          }
          box.appendChild(panel);
        }
      } else {
        box.insertAdjacentHTML('beforeend', `<span class="sub">${G.T(mode === 'duel'
          ? 'El anfitrión ha elegido el duelo: elige tus ataques.' : mode === 'battle'
          ? 'El anfitrión ha elegido el combate por turnos: prepara tu equipo.' : mode === 'holdem'
          ? 'El anfitrión ha elegido el póker: prepara tus monedas para la entrada.' : 'El anfitrión elige: aventura o duelo.')}</span>`);
        // L'invité voit les règles choisies (sans pouvoir les changer).
        if (mode === 'duel') box.insertAdjacentHTML('beforeend', `<div class="duel-rules ro"><div class="dr-head"><b>${G.T('Reglas del duelo')}</b></div>
          ${G.DUEL.rules.map(r => `<div class="dr-row"><span>${G.T(r.label)}</span><b>${fmtRule(r, duelRules[r.id])}</b></div>`).join('')}</div>`);
      }
      // Los ataques del duelo, en esta misma ventana y sólo si el modo es duelo.
      duelBox.classList.toggle('hidden', mode !== 'duel');
      if (mode === 'duel') G.DuelUI.renderInto(duelBox, duelRules);
      // FORK : l'équipe du combat au tour par tour (js/ui/battle-ui.js).
      const btBox = $('lobby-battle');
      btBox.classList.toggle('hidden', mode !== 'battle');
      if (mode === 'battle') G.BattleUI.renderInto(btBox);
    }

    async function start() {
      const cur = curRoom();
      if (!cur.isHost) return;
      if (mode === 'duel' && (cur.members.length < 2 || cur.members.length > G.DUEL.maxPlayers)) return;
      // FORK : combat au tour par tour : seul contre un bot, ou à deux.
      if (mode === 'battle') {
        if (cur.members.length > 2) return;
        if (cur.members.length < 2) {
          if (G.Social.room) { await G.Social.leaveRoom(); G.Net.close(); }
          G.LobbyUI.close();
          G.BattleUI.startBot();
          return;
        }
        const r = G.Social.room;
        if (!r) return;
        const bcfg = { k: 'start', mode: 'battle', seed: Math.floor(Math.random() * 4294967296), host: r.host,
                       members: r.members.map(m => ({ uid: m.uid, name: m.name, dex: m.dex })) };
        G.Social.setOpen(false);
        G.Net.broadcast(bcfg);
        G.Flow.startCoop(bcfg);
        return;
      }
      // FORK : Texas Hold'em : seul contre les bots, ou toute la salle à la même table.
      if (mode === 'holdem') {
        if (!G.HoldemUI.canAfford(heStake)) return;
        if (cur.members.length < 2) {
          if (G.Social.room) { await G.Social.leaveRoom(); G.Net.close(); }
          G.LobbyUI.close();
          if (!G.HoldemUI.startSolo(heStake)) G.LobbyUI.open();
          return;
        }
        const hr = G.Social.room;
        if (!hr) return;
        const hcfg = { k: 'start', mode: 'holdem', host: hr.host, stake: heStake,
                       members: hr.members.map(m => ({ uid: m.uid, name: m.name, dex: m.dex, shiny: !!m.shiny })) };
        G.Social.setOpen(false);
        G.Net.broadcast(hcfg);
        G.Flow.startCoop(hcfg);
        return;
      }
      // FORK : seul : une partie solo (la salle vide, s'il y en avait une, est fermée).
      if (cur.members.length < 2) {
        if (G.Social.room) { await G.Social.leaveRoom(); G.Net.close(); }
        G.Flow.play();
        return;
      }
      const room = G.Social.room;
      if (!room) return;
      const cfg = {
        k: 'start', seed: Math.floor(Math.random() * 1e6), host: room.host,
        members: room.members.map(m => ({ uid: m.uid, name: m.name, dex: m.dex, shiny: !!m.shiny, b: m.b | 0, bs: m.bs ? 1 : 0 }))   // (FORK : + b, son compagnon ; bs, en shiny)
      };
      cfg.diff = G.Diff.selected();            // FORK : difficulté de l'hôte pour tout le groupe
      if (mode === 'duel') {
        cfg.mode = 'duel';
        cfg.moveLevel = duelRules.lvl;           // (pour un invité qui aurait encore l'ancienne version)
        cfg.rules = duelRules;
        cfg.arena = { tx: 5000 + Math.floor(Math.random() * 3000), ty: 5000 + Math.floor(Math.random() * 3000),
                      r: G.DUEL.arenaR + Math.max(0, room.members.length - 2) * (G.DUEL.arenaGrow || 0), type: G.U.pick(G.DUEL.arenaTypes) };
      }
      G.Social.setOpen(false);
      G.Net.broadcast(cfg);
      G.Flow.startCoop(cfg);
    }

    return { init, open, close, render };
  })();

  // ======================= INVITACIONES =======================

  /*
   * FORK : l'invitation s'affiche aussi en pleine partie (G.FORK.features.invitePop).
   * Dans les menus et sur la Place : tout de suite, comme avant. En partie : en haut de
   * l'écran, une seule toutes les `every` secondes, chacune une seule fois, et elle se
   * range seule après `show` secondes (elle reste valable et revient au menu).
   * « Unirme » en partie : la partie se termine (récompenses et résumé comme « Abandonner »),
   * puis on rejoint la salle en fermant le résumé (joinAfter).
   */
  G.InvitePop = (() => {
    let cur = null, until = 0, lastGame = 0, joinAfter = null;
    const seen = new Set();                    // invitations déjà montrées en partie (de qui + quand)
    const cfg = () => (G.FORK && G.FORK.features && G.FORK.features.invitePop) || null;
    const inMenus = () => G.Game.state === 'ui' || G.Game.state === 'plaza';
    const keyOf = i => i.from + '@' + i.at;

    async function join(from) {
      if (G.Game.state === 'plaza') G.Plaza.leave();
      const r = await G.Social.acceptInvite(from);
      if (!r.ok) { G.UI.toast(r.error, 3000); return; }
      G.LobbyUI.open();
    }

    function init() {
      $('inv-yes').onclick = () => {
        if (!cur) return;
        const from = cur.from, game = cur.game;
        hide();
        if (game && !inMenus()) { joinAfter = from; G.Game.quit(); refresh(); return; }
        join(from);
      };
      $('inv-no').onclick = () => { if (cur) G.Social.declineInvite(cur.from); hide(); };
      G.Social.on(what => { if (what === 'invites' || what === 'room') refresh(); });
      // En partie, rien ne prévient quand le délai est passé ou que l'écran change : on regarde chaque seconde.
      setInterval(() => { if (cur || joinAfter || G.Social.invites.length) refresh(); }, 1000);
    }

    function hide() { cur = null; until = 0; $('invite-pop').classList.add('hidden'); }

    function show(inv, game) {
      cur = Object.assign({ game }, inv);
      const pop = $('invite-pop'), c = cfg();
      $('inv-text').innerHTML = `${G.Icons.html('friends', 22)} <b class="gold" translate="no">${esc(cur.name)}</b> te invita a jugar en su sala` +
        (game ? '<small class="inv-note">Unirte termina tu partida actual.</small>' : '');
      pop.classList.toggle('ingame', game);
      pop.style.setProperty('--inv-show', (game && c ? c.show : 0) + 's');
      pop.classList.remove('hidden');
      // (la barre qui se vide : on relance son animation)
      pop.classList.remove('timed'); void pop.offsetWidth; pop.classList.toggle('timed', game);
      until = game && c ? Date.now() + c.show * 1000 : 0;
      G.Audio.sfx('shiny');
    }

    /** L'invitation la plus ancienne : tout de suite dans les menus ; en partie, avec la limite. */
    function refresh() {
      const room = G.Social.room;
      const list = G.Social.invites.filter(i => !room || i.room !== room.id).sort((a, b) => a.at - b.at);
      if (!G.DB.loggedIn || !list.length) { joinAfter = null; hide(); return; }
      if (joinAfter && G.Game.state === 'ui') {
        const from = joinAfter;
        joinAfter = null;
        hide();
        if (list.some(i => i.from === from)) join(from);
        return;
      }
      if (joinAfter) return;                     // on attend la fin du résumé de la partie
      if (inMenus()) {
        if (cur && !cur.game && cur.from === list[0].from) return;
        show(list[0], false);
        return;
      }
      const c = cfg();
      if (!c) { hide(); return; }
      if (cur && !cur.game) { seen.add(keyOf(cur)); hide(); }   // affichée au menu, puis la partie a commencé
      if (cur && list.some(i => i.from === cur.from) && Date.now() < until) return;
      if (cur) hide();
      const next = list.find(i => !seen.has(keyOf(i)));
      if (!next || Date.now() - lastGame < c.every * 1000) return;
      seen.add(keyOf(next));
      lastGame = Date.now();
      show(next, true);
    }

    return { init, refresh };
  })();

  G.SocialUI = {
    init() { G.NickUI.init(); G.FriendsUI.init(); G.LobbyUI.init(); G.InvitePop.init(); },
    withNick, needOnline
  };
})();
