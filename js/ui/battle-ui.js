/* ============ battle-ui.js — Combat au tour par tour (écran, équipe, réseau) ============
 * FORK PokéSurvivor ISEN. Moteur : js/systems/battle.js · valeurs : js/data/battle.js.
 *
 * L'écran rappelle les combats des consoles portables, en pixel art du jeu : la scène
 * (256 × 144 px, agrandie sans flou) avec ton Pokémon devant à gauche et l'adversaire au fond
 * à droite, les cartes de PV, une boîte de texte et les menus Attaque / Sac / Pokémon / Fuite.
 * Les sprites sont ceux du jeu (Mystery Dungeon) : Attack, Shoot, Charge, Hurt et Faint
 * servent d'animations d'attaque, de coup reçu et de K.O. ; les effets sont des particules
 * carrées aux couleurs du type.
 *
 * Qui fait tourner le moteur :
 *   bot    seul dans la salle : tout se passe ici, le camp 1 est choisi par G.Battle.ai
 *   host   à deux, l'hôte (camp 0) : il reçoit le choix de l'invité, fait le tour et lui
 *          envoie les évènements et le nouvel état
 *   guest  l'invité (camp 1) : il envoie son choix et joue ce que l'hôte lui renvoie
 * Messages { k: 'bt', e: [...] } :
 *   ['team', équipe]              (invité -> hôte) son équipe
 *   ['init', état, évènements]    (hôte) le combat commence
 *   ['act', tour, phase, choix]   (invité -> hôte) son choix
 *   ['ev', évènements, état]      (hôte) ce qui s'est passé
 *   ['bye']                       j'abandonne (l'autre gagne)
 *
 * L'équipe (save.bteam : [{ d, m: [attaques] }]) se choisit dans la salle (renderInto)
 * et dans sa fenêtre (#scr-bteam).
 */
G.BattleUI = (() => {
  const $ = G.UI.$;
  const B = G.BATTLE;
  const Bt = () => G.Battle;
  const W = 256, H = 144;
  const on = () => !!(G.FORK && G.FORK.features && G.FORK.features.battle);

  // ---------------- équipe (sauvegarde) ----------------

  /** Pokémon que tu as et qui peuvent combattre. */
  function ownedList() {
    const s = G.DB.save;
    return Object.keys((s && s.owned) || {}).map(Number).filter(d => G.DEX_BY[d] && G.BATTLE_BASE[d] && G.SPRITE_META[d]).sort((a, b) => a - b);
  }

  /** L'équipe gardée, remise en ordre (Pokémon que tu as, attaques qu'il connaît, objet qui existe). */
  function team() {
    const s = G.DB.save;
    if (!s) return [];
    const own = new Set(ownedList());
    const out = [];
    for (const e of Array.isArray(s.bteam) ? s.bteam : []) {
      if (!e || !own.has(+e.d) || out.some(x => x.d === +e.d) || out.length >= B.teamMax) continue;
      const pool = Bt().poolOf(+e.d);
      const m = (Array.isArray(e.m) ? e.m : []).filter(id => pool.includes(id)).slice(0, B.movesMax);
      const canSh = G.DB.ownsShiny(+e.d) && G.Sprites.hasShiny(+e.d);
      out.push({ d: +e.d, m: m.length ? m : Bt().autoMoves(+e.d, null, pool), i: Bt().HELD[e.i] ? e.i : '', s: canSh && (e.s === undefined ? true : !!e.s) });
    }
    if (!out.length && s.partner && own.has(s.partner)) out.push({ d: s.partner, m: Bt().autoMoves(s.partner), i: '', s: !!s.partnerShiny && G.DB.ownsShiny(s.partner) && G.Sprites.hasShiny(s.partner) });
    return out;
  }
  function saveTeam(list) {
    const s = G.DB.save;
    if (!s) return;
    s.bteam = list.map(e => ({ d: e.d, m: e.m.slice(0, B.movesMax), i: e.i || '', s: !!e.s }));
    G.DB.commit();
  }

  /** L'équipe pour le moteur : avec la nature et le talent de ton compte, et le shiny si tu l'as. */
  function spec(name) {
    return { name, mons: team().map(e => ({ d: e.d, m: e.m, i: e.i, n: G.Mons ? G.Mons.natureOf(e.d).id : '',
                                            a: G.Mons ? G.Mons.abilityOf(e.d).id : '', s: !!e.s && G.DB.ownsShiny(e.d) && G.Sprites.hasShiny(e.d) })) };
  }
  const myName = () => (G.Social && G.Social.me && G.Social.me.name) || G.DB.user || G.T('Tú');

  // ---------------- petites images et noms ----------------

  /** Le premier dessin de l'animation Idle, fixe (pour les listes : beaucoup moins cher qu'animé). */
  function still(dex, size, shiny) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    cv.className = 'bt-still';
    const m = G.Sprites.animMeta(dex, 'Idle', shiny), sh = G.Sprites.sheet(dex, 'Idle', shiny);
    if (!m || !sh) return cv;
    const draw = () => {
      const x = cv.getContext('2d');
      x.imageSmoothingEnabled = false;
      const k = Math.max(1, Math.min(3, Math.floor(size * 0.9 / Math.max(m.w * 0.6, m.ay))));
      x.drawImage(sh.img, 0, 0, m.w, m.h, Math.round(size / 2 - m.ax * k), Math.round(size * 0.9 - m.ay * k), m.w * k, m.h * k);
    };
    if (sh.ready) draw(); else sh.img.addEventListener('load', draw, { once: true });
    return cv;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Noms venus de PokeAPI : [es, en, fr] (comme les talents et les natures, voir G.Mons.name).
  const L3 = n => (G.Mons ? G.Mons.name(n) : (n && n[1]) || '');
  const TX = () => G.BATTLE_TEXT || { moves: {}, items: {}, abil: {} };
  const monName = d => G.T((G.DEX_BY[d] || {}).name || '?');
  const moveName = id => G.Moves.BY_ID[id] ? G.T(G.Moves.BY_ID[id].name, 'move') : TX().moves[id] && TX().moves[id].n ? L3(TX().moves[id].n) : id;
  const moveDesc = id => (TX().moves[id] ? L3(TX().moves[id].d) : '');
  const mvIcon = id => (G.Moves.BY_ID[id] ? 'move:' + id : 'type:' + Bt().move(id).type);
  const heldName = id => (TX().items[id] ? L3(TX().items[id].n) : id);
  const heldDesc = id => (TX().items[id] ? L3(TX().items[id].d) : '');
  const heldIcon = h => (h.icon ? h.icon : 'type:' + h.type);
  const abilName = id => (G.Mons ? G.Mons.abilityName(id) : id) || '—';
  const abilDesc = id => (TX().abil[id] ? L3(TX().abil[id]) : G.T('Sin efecto en el combate por turnos.'));
  const typeTag = t => `<span class="bt-type" style="--tc:${G.U.TYPE_COLOR[t] || '#888'}">${G.T(G.U.TYPE_NAME[t] || t)}</span>`;
  const CAT = { p: 'Físico', s: 'Especial', t: 'Estado' };
  const SHORT = [['hp', 'PS'], ['atk', 'Atq.'], ['def', 'Def.'], ['spa', 'At. Esp.'], ['spd', 'Def. Esp.'], ['spe', 'Vel.']];

  // ---------------- salle : résumé de l'équipe ----------------

  /** Dans la salle (mode « Combat ») : ton équipe et le gros bouton pour la préparer. */
  function renderInto(box) {
    const list = team();
    box.innerHTML = `<h3 class="dm-title">${G.T('Mi equipo de combate')} <small>${list.length}/${B.teamMax} · ${G.I18n.f('Nivel {x}', B.level)}</small></h3>
      <div class="bt-mini"></div>
      <button class="btn gold bt-team-btn" type="button">${G.Icons.html('ball', 22)} ${G.T('Elegir mis 6 Pokémon y sus 4 ataques')}</button>`;
    const row = box.querySelector('.bt-mini');
    for (const e of list) {
      const c = document.createElement('div');
      c.className = 'bt-mini-mon';
      c.appendChild(still(e.d, 48, !!e.s));
      c.insertAdjacentHTML('beforeend', `<small translate="no">${esc(monName(e.d))}</small>${e.i ? `<span class="bt-mini-it" title="${esc(heldName(e.i))}">${G.Icons.html(heldIcon(Bt().HELD[e.i]), 14)}</span>` : ''}`);
      row.appendChild(c);
    }
    box.querySelector('button').onclick = () => openTeam();
  }

  // ---------------- fenêtre de l'équipe ----------------
  /*
   * À gauche, le « pré » : 6 Poké Balls (2 par ligne) dans les hautes herbes, en pixel art
   * (un pixel d'art = 2 px du canvas, agrandi ×1,5 : tout tombe sur des pixels entiers).
   * Toucher une balle : elle saute, s'ouvre et son Pokémon sort ; celle d'avant le rappelle
   * et se referme. À droite, comme le compagnon (js/ui/buddy-ui.js) : sa fiche, puis les
   * onglets Attaques (comme les améliorations), Objet et Pokémon.
   */
  let edit = 0, tab = 'moves', query = '';
  const YW = 192, YH = 270, CW = 96, CH = 90, PX2 = 2;
  const yard = { list: [], open: [0, 0, 0, 0, 0, 0], an: [], raf: 0, last: 0, t: 0, bg: null, sway: 0 };
  // Poké Ball 12 × 12 (# contour, r rouge, R reflet, w blanc, s ombre). Les 6 premières lignes : le couvercle.
  const BALL12 = ['....####....', '..##rrrr##..', '.#rRRrrrrr#.', '.#rRrrrrrr#.', '#rrrrrrrrrr#', '#rrrr##rrrr#',
                  '#####ww#####', '#wwww##wwww#', '#wwwwwwwwws#', '.#wwwwwwws#.', '..##wwss##..', '....####....'];
  const BALL_PAL = { '#': '#1c1c28', r: '#e03a3a', R: '#ff9a9a', w: '#f4f4f4', s: '#b8bcc8' };
  const BALL_OFF = { '#': '#3a3e4c', r: '#6a7080', R: '#9aa0b0', w: '#c8ccd6', s: '#9aa0b0' };

  /** Ouvre la fenêtre de l'équipe (depuis la salle, ou le bouton du menu principal). */
  function openTeam() {
    const n = team().length;
    edit = 0; tab = n ? 'moves' : 'pick'; query = '';
    yard.open = [0, 0, 0, 0, 0, 0];
    $('scr-bteam').classList.remove('hidden');
    renderTeam();
    yardStart();
    G.Audio.sfx('ball');
  }
  function closeTeam() {
    $('scr-bteam').classList.add('hidden');
    cancelAnimationFrame(yard.raf); yard.raf = 0;
    if (G.UI.isOpen('scr-lobby')) G.LobbyUI.render();
    const box = $('lobby-battle');
    if (box && !box.classList.contains('hidden')) renderInto(box);
  }

  /** Choisir une place de l'équipe (une Poké Ball). */
  function choose(i) {
    const list = team();
    i = Math.min(i, list.length);                  // (pas de trou : la première place libre)
    if (i === edit) return;
    edit = i;
    tab = list[i] ? (tab === 'pick' ? 'moves' : tab) : 'pick';
    G.Audio.sfx('ball');
    renderTeam();
  }

  function renderTeam() {
    const list = team();
    if (edit > list.length) edit = list.length;
    if (edit >= B.teamMax) edit = B.teamMax - 1;
    yard.list = list;
    // Les noms sous les balles.
    $('bt-yard-lbl').innerHTML = Array.from({ length: B.teamMax }, (_, i) => {
      const e = list[i];
      return `<span class="${i === edit ? 'on' : ''}${e ? '' : ' free'}" style="left:${(i % 2) * 50}%;top:${Math.floor(i / 2) * 33.33}%" translate="no">${
        e ? esc(monName(e.d)) : i === list.length ? '+ ' + esc(G.T('Añadir')) : esc(G.T('Libre'))}</span>`;
    }).join('');
    renderSide(list);
  }

  // ---------------- le pré (canvas) ----------------
  function yardStart() {
    const cv = $('bt-yard-cv');
    if (!cv) return;
    cv.onclick = ev => {
      const r = cv.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width * YW, y = (ev.clientY - r.top) / r.height * YH;
      const i = Math.floor(y / CH) * 2 + (x >= CW ? 1 : 0);
      if (i >= 0 && i < B.teamMax) choose(i);
    };
    if (!yard.bg) yard.bg = [paintYard(0), paintYard(1)];
    cancelAnimationFrame(yard.raf);
    yard.last = performance.now();
    const loop = now => {
      if ($('scr-bteam').classList.contains('hidden')) { yard.raf = 0; return; }
      yard.raf = requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.05, (now - yard.last) / 1000));
      yard.last = now; yard.t += dt;
      drawYard(cv.getContext('2d'), dt);
    };
    yard.raf = requestAnimationFrame(loop);
  }

  /** Le pré, peint une fois (deux versions : l'herbe se balance de l'une à l'autre). */
  function paintYard(phase) {
    const c = document.createElement('canvas');
    c.width = YW; c.height = YH;
    const x = c.getContext('2d');
    const P = (px, py, col) => { x.fillStyle = col; x.fillRect(px * PX2, py * PX2, PX2, PX2); };
    let seed = 13;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // sol : vert, tramé
    x.fillStyle = '#5aa850'; x.fillRect(0, 0, YW, YH);
    for (let py = 0; py < YH / PX2; py++) for (let px = 0; px < YW / PX2; px++) {
      const v = r();
      if (v < 0.12) P(px, py, '#4e9a46'); else if (v < 0.17) P(px, py, '#68b85c');
    }
    // fleurs
    for (let i = 0; i < 14; i++) { const fx = Math.floor(r() * YW / PX2), fy = Math.floor(r() * YH / PX2); P(fx, fy, r() < 0.5 ? '#ffe070' : '#ff9ad0'); }
    // une place par balle : un rond d'herbe rase plus clair, bordé
    for (let i = 0; i < 6; i++) {
      const cx = ((i % 2) * CW + CW / 2) / PX2, cy = (Math.floor(i / 2) * CH + 60) / PX2;
      for (let dy = -6; dy <= 6; dy++) {
        const w = Math.round(20 * Math.sqrt(1 - (dy * dy) / 36));
        for (let dx = -w; dx < w; dx++) P(cx + dx, cy + dy, Math.abs(dy) >= 5 || Math.abs(dx) >= w - 1 ? '#4a8f40' : '#8fcf6a');
      }
    }
    // touffes d'herbe (penchées d'un côté ou de l'autre selon la phase)
    seed = 99;
    for (let i = 0; i < 60; i++) tuft(P, Math.floor(r() * YW / PX2), Math.floor(r() * YH / PX2) + 2, phase, '#3f8a3a', '#6cc05a');
    return c;
  }
  /** Une touffe de 3 brins (2 couleurs) ; phase : penchée à gauche ou à droite. */
  function tuft(P, tx, ty, phase, dark, light) {
    const s = phase ? 1 : 0;
    P(tx, ty, dark); P(tx - 1, ty - 1, dark); P(tx + 1, ty - 1, dark);
    P(tx - 2 + s, ty - 2, light); P(tx + s, ty - 2, light); P(tx + 2 + s, ty - 2, light);
  }

  const easeOut = k => 1 - Math.pow(1 - k, 3);
  function drawYard(ctx, dt) {
    ctx.imageSmoothingEnabled = false;
    yard.sway += dt;
    const ph = Math.floor(yard.sway / 0.7) % 2;
    ctx.drawImage(yard.bg[ph], 0, 0);
    const P = (px, py, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(px) * PX2, Math.round(py) * PX2, PX2, PX2); };
    for (let i = 0; i < B.teamMax; i++) {
      const e = yard.list[i], want = i === edit ? 1 : 0;
      // ouvrir en 0,7 s, refermer en 0,45 s
      yard.open[i] = want ? Math.min(1, yard.open[i] + dt / 0.7) : Math.max(0, yard.open[i] - dt / 0.45);
      const p = yard.open[i];
      const gx = ((i % 2) * CW + CW / 2) / PX2, gy = (Math.floor(i / 2) * CH + 60) / PX2;   // au sol, en pixels d'art
      // 1) le saut (0 → 0,3), 2) le couvercle s'ouvre et la balle glisse à droite (0,3 → 0,6), 3) le Pokémon sort (0,45 → 1)
      const hop = p > 0 && p < 0.3 ? Math.sin(p / 0.3 * Math.PI) * 5 : 0;
      const k2 = easeOut(Math.max(0, Math.min(1, (p - 0.3) / 0.3)));
      const lid = Math.round(k2 * 5), slide = Math.round(k2 * 14);
      const bob = !want && e && p === 0 ? (Math.floor(yard.t * 2 + i) % 4 === 0 ? 1 : 0) : 0;   // petit sautillement d'attente
      const bx = gx - 6 + slide, by = gy - 11 - hop - bob;
      const pal = e || i === yard.list.length ? BALL_PAL : BALL_OFF;
      // le Pokémon (derrière les touffes de devant, devant la balle)
      const kp = Math.max(0, Math.min(1, (p - 0.45) / 0.4));
      for (let j = 0; j < 12; j++) for (let k = 0; k < 12; k++) {
        const ch = BALL12[j][k];
        if (ch === '.') continue;
        const top = j < 6;
        P(bx + k - (top ? Math.round(lid * 0.6) : 0), by + j - (top ? lid : 0), pal[ch]);
      }
      if (kp > 0) {
        // lumière blanche qui jaillit
        if (kp < 0.6) for (let n = 0; n < 8; n++) {
          const a = n / 8 * 6.283, rr = 2 + kp * 14;
          P(gx + Math.cos(a) * rr, gy - 10 + Math.sin(a) * rr * 0.7, '#ffffff');
        }
        if (e) {
          let an = yard.an[i];
          const sh = !!e.s;
          if (!an || an.dex !== e.d || an.shiny !== sh) {
            an = yard.an[i] = { dex: e.d, shiny: sh, a: new G.Sprites.Animator(e.d, 1, sh) };
            const m = G.Sprites.animMeta(e.d, 'Idle', sh);
            an.k = m && m.ay > 34 ? 1 : 2;
          }
          an.a.update(dt);
          an.a.dir = 0;
          an.a.scale = an.k / G.Sprites.PX * (0.15 + 0.85 * easeOut(kp));
          an.a.draw(ctx, gx * PX2, gy * PX2, { flash: kp < 0.7 });
        } else if (kp > 0.5) {
          // place libre : un « + » qui flotte
          const fy = gy - 18 + Math.round(Math.sin(yard.t * 3));
          for (const [dx, dy] of [[0, -2], [0, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [0, 1], [0, 2]]) P(gx + dx, fy + dy, '#ffe070');
        }
      }
      // les hautes herbes devant la balle
      for (const dx of [-9, -3, 4, 10]) tuft(P, gx + dx, gy + 2, (ph + i + (dx > 0 ? 1 : 0)) % 2, '#3f8a3a', '#7ad064');
    }
  }

  // ---------------- à droite : fiche et onglets (comme le compagnon) ----------------
  function renderSide(list) {
    const ed = $('bteam-edit'), e = list[edit];
    if (!e) {
      ed.innerHTML = `<div class="bd-hero bt-hero bt-hero-free"><div class="bt-free-ball">${G.Icons.html('ball', 64)}</div>
        <b class="bd-name">${G.T('Libre')}</b><p class="sub bd-state">${G.T('Elige un Pokémon para esta Poké Ball.')}</p></div>
        <div class="bd-main"><div data-body></div></div>`;
      pickTab(ed.querySelector('[data-body]'), list);
      return;
    }
    const p = G.DEX_BY[e.d];
    const abil = G.Mons ? G.Mons.abilityOf(e.d).id : '';
    const nat = G.Mons ? G.Mons.natureOf(e.d) : null;
    const mon = Bt().makeMon({ d: e.d, m: e.m, n: nat && nat.id, a: abil });
    const hasSh = G.DB.ownsShiny(e.d) && G.Sprites.hasShiny(e.d);
    const shiny = hasSh && !!e.s;
    const natTxt = nat ? L3(nat.n) + (nat.up ? ` <small>(+${esc(G.T(STAT_OF[nat.up]))} −${esc(G.T(STAT_OF[nat.down]))})</small>` : '') : '—';
    const h = e.i && Bt().HELD[e.i];
    ed.innerHTML = `<div class="bd-hero bt-hero">
        <div class="bd-stage" data-stage></div>
        <b class="bd-name" translate="no">${shiny ? G.Icons.html('shiny', 16) + ' ' : ''}${esc(monName(e.d))}</b>
        <div>${p.types.map(typeTag).join(' ')} <span class="bt-lv">${G.I18n.f('Nv. {x}', B.level)}</span></div>
        <div class="bt-hero-row"><span>${G.T('Habilidad')}</span><b translate="no">${esc(abilName(abil))}</b><small>${esc(abilDesc(abil))}</small></div>
        <div class="bt-hero-row"><span>${G.T('Naturaleza')}</span><b translate="no">${natTxt}</b></div>
        <div class="bd-stats bt-hero-stats">${SHORT.map(([k, l]) => `<div><span>${esc(G.T(l))}</span><b>${mon ? mon.st[k] : '?'}</b></div>`).join('')}</div>
        <div class="bt-hero-row"><span>${G.T('Objeto equipado')}</span><b translate="no">${h ? G.Icons.html(heldIcon(h), 16) + ' ' + esc(heldName(e.i)) : G.T('Ninguno')}</b></div>
        <div class="bd-btns">
          ${hasSh ? `<button class="btn small ${shiny ? 'gold' : ''}" type="button" data-shiny title="${G.T('Su versión shiny')}">${G.Icons.html('shiny', 14)} ${shiny ? G.T('Shiny: sí') : G.T('Shiny: no')}</button>` : ''}
          <button class="btn small ghost" type="button" data-del>${G.T('Quitar')}</button>
        </div>
      </div>
      <div class="bd-main">
        <div class="gen-tabs">
          <button class="gen-tab ${tab === 'moves' ? 'on' : ''}" data-tab="moves"><b>${G.T('Ataques')}</b><small>${e.m.length}/${B.movesMax}</small></button>
          <button class="gen-tab ${tab === 'item' ? 'on' : ''}" data-tab="item"><b>${G.T('Objeto')}</b><small translate="no">${h ? esc(heldName(e.i)) : G.T('Ninguno')}</small></button>
          <button class="gen-tab ${tab === 'pick' ? 'on' : ''}" data-tab="pick"><b>${G.T('Pokémon')}</b><small>${G.T('Cambiar')}</small></button></div>
        <div data-body></div>
      </div>`;
    ed.querySelector('[data-stage]').appendChild(G.UI.spriteCanvas(e.d, 160, 120, { lively: true, scale: 3, hero: true, shiny }));
    const sb = ed.querySelector('[data-shiny]');
    if (sb) sb.onclick = () => {
      const l = team();
      if (!l[edit]) return;
      l[edit].s = !shiny;
      saveTeam(l);
      G.Audio.sfx(l[edit].s ? 'shinyGet' : 'select');
      renderTeam();
    };
    ed.querySelector('[data-del]').onclick = () => {
      const l = team(); l.splice(edit, 1); saveTeam(l); yard.an.splice(edit, 1); yard.an.push(null);
      edit = Math.max(0, Math.min(edit, l.length)); tab = l[edit] ? 'moves' : 'pick'; G.Audio.sfx('back'); renderTeam();
    };
    ed.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; G.Audio.sfx('select'); renderSide(team()); }; });
    const body = ed.querySelector('[data-body]');
    if (tab === 'item') itemTab(body, e);
    else if (tab === 'pick') pickTab(body, list);
    else movesTab(body, e);
  }

  /** Attaques : comme les améliorations du compagnon, une ligne par attaque (les siennes d'abord). */
  function movesTab(body, e) {
    body.innerHTML = `<div class="bt-moves-head"><span>${G.I18n.f('Ataques elegidos: {x}/{x}', e.m.length, B.movesMax)}</span>
      <div class="pips">${Array.from({ length: B.movesMax }, (_, i) => `<i class="${i < e.m.length ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="upg bt-moves-list"></div>`;
    const box = body.querySelector('.bt-moves-list');
    const pool = Bt().poolOf(e.d).sort((a, b) => (e.m.includes(b) - e.m.includes(a)) || (e.m.indexOf(a) - e.m.indexOf(b)) ||
      Bt().move(a).type.localeCompare(Bt().move(b).type) || moveName(a).localeCompare(moveName(b)));
    const full = e.m.length >= B.movesMax;
    for (const id of pool) {
      const m = Bt().move(id), sel = e.m.includes(id);
      const el = document.createElement('div');
      el.className = 'panel upg-item bt-mrow' + (sel ? ' on' : '');
      el.style.setProperty('--tc', G.U.TYPE_COLOR[m.type] || '#888');
      el.innerHTML = `<div class="ic">${G.Icons.html(mvIcon(id), 32)}</div>
        <div><b>${esc(moveName(id))}</b> <span class="bt-mrow-t">${typeTag(m.type)} ${G.T(CAT[m.c])}</span>
          <div class="bt-mrow-n">${m.p && !m.fixed ? G.I18n.f('Potencia {x}', m.p) : '—'} · ${G.T('Precisión')} ${m.a ? m.a + ' %' : '∞'} · PP ${m.pp}</div>
          <small class="bt-mrow-d">${esc(moveDesc(id))}</small></div>
        <div class="upg-btns">${sel ? `<button class="btn small ghost" type="button">${G.T('Quitar')}</button>`
          : `<button class="btn small gold" type="button" ${full ? 'disabled' : ''}>${G.T('Elegir')}</button>`}</div>`;
      el.querySelector('button').onclick = () => {
        const l = team(), cur = l[edit];
        if (cur.m.includes(id)) { if (cur.m.length <= 1) { G.UI.toast(G.T('Necesita al menos un ataque.'), 2000); return; } cur.m = cur.m.filter(x => x !== id); G.Audio.sfx('back'); }
        else if (cur.m.length < B.movesMax) { cur.m.push(id); G.Audio.sfx('confirm'); }
        else return;
        saveTeam(l);
        const sc = body.querySelector('.bt-moves-list').scrollTop;
        renderSide(team());
        const nl = $('bteam-edit').querySelector('.bt-moves-list');
        if (nl) nl.scrollTop = sc;
      };
      box.appendChild(el);
    }
  }

  /** Objet tenu : une grille comme celle du compagnon (« Aucun » pour l'enlever). */
  function itemTab(body, e) {
    body.innerHTML = `<div class="grid bt-items"></div>`;
    const grid = body.firstChild;
    for (const h of [{ id: '' }].concat(B.held)) {
      const cell = document.createElement('div');
      cell.className = 'cell bt-icell' + ((e.i || '') === h.id ? ' on' : '');
      cell.title = h.id ? heldDesc(h.id) : '';
      cell.innerHTML = h.id ? `<div class="bt-icell-ic">${G.Icons.html(heldIcon(h), 32)}</div><b translate="no">${esc(heldName(h.id))}</b><small>${esc(heldDesc(h.id))}</small>`
        : `<div class="bt-icell-ic"><span class="plus">∅</span></div><b>${G.T('Ninguno')}</b><small>${G.T('Sin objeto.')}</small>`;
      cell.onclick = () => { const l = team(); l[edit].i = h.id; saveTeam(l); G.Audio.sfx('select'); renderSide(team()); };
      grid.appendChild(cell);
    }
  }

  /** Pokémon : choisir celui de cette Poké Ball, comme le choix du compagnon (recherche, grille). */
  function pickTab(body, list) {
    body.innerHTML = `<input class="field" data-q placeholder="${esc(G.T('Buscar un Pokémon'))}" spellcheck="false" style="margin:10px 0">
      <div class="grid" data-grid></div><p class="note" data-more></p>`;
    const q = body.querySelector('[data-q]');
    q.value = query;
    const fill = () => {
      const v = query.trim().toLowerCase();
      const cur = list[edit] && list[edit].d;
      const taken = new Set(list.map(e => e.d));
      const all = ownedList().filter(d => !v || monName(d).toLowerCase().includes(v) || G.DEX_BY[d].name.toLowerCase().includes(v) || String(d) === v)
        .sort((x, y) => (y === cur) - (x === cur) || taken.has(x) - taken.has(y) || x - y);
      const grid = body.querySelector('[data-grid]');
      grid.innerHTML = '';
      for (const d of all.slice(0, 60)) {
        const cell = document.createElement('div');
        const used = taken.has(d) && d !== cur;
        const hasSh = G.DB.ownsShiny(d) && G.Sprites.hasShiny(d);
        const showSh = d === cur ? !!(list[edit] && list[edit].s) : hasSh;
        cell.className = 'cell' + (d === cur ? ' on' : '') + (used ? ' locked' : '');
        cell.appendChild(G.UI.spriteCanvas(d, 96, 76, { scale: 2, shiny: showSh }));
        cell.insertAdjacentHTML('beforeend', `<span class="no">#${d}${hasSh ? ' ' + G.Icons.html('shiny', 10) : ''}</span><b translate="no">${esc(monName(d))}</b>${used ? `<small class="bt-used">${G.T('En el equipo')}</small>` : ''}`);
        if (!used) cell.onclick = () => {
          const l = team();
          const entry = { d, m: Bt().autoMoves(d), i: (l[edit] && l[edit].i) || '', s: d === cur && l[edit] ? !!l[edit].s : hasSh };
          if (l[edit]) l[edit] = entry; else l.push(entry);
          saveTeam(l);
          yard.open[edit] = 0;                       // la balle se rouvre avec le nouveau
          tab = 'moves';
          G.Audio.sfx('ball');
          renderTeam();
        };
        grid.appendChild(cell);
      }
      body.querySelector('[data-more]').textContent = all.length > 60 ? G.I18n.f('{x} más: busca por nombre.', all.length - 60) : '';
    };
    q.oninput = () => { query = q.value; fill(); };
    fill();
  }
  const STAT_OF = { pa: 'Atq.', sa: 'At. Esp.', df: 'Def.', sd: 'Def. Esp.', spd: 'Vel.' };

  // =====================================================================
  //                               COMBAT
  // =====================================================================
  let mode = null;            // 'bot' | 'host' | 'guest' | null
  let st = null;              // l'état du moteur (chez l'invité : la dernière copie de l'hôte)
  let me = 0;                 // mon camp
  let foeUid = null, pend = [null, null], busy = false, inbox = [], gone = 0, waitTeam = null;
  let V = null;               // ce que l'écran montre (mis à jour par les évènements)
  let cv = null, ctx = null, bg = null, raf = 0, last = 0, ended = false;
  const actors = [null, null];
  let parts = [], flashT = 0, weather = null, hail = [];

  const POS = { near: { x: 66, y: 124, rx: 54, ry: 11 }, far: { x: 190, y: 64, rx: 42, ry: 9 } };
  const posOf = c => (c === me ? POS.near : POS.far);

  // Décors (pixel art peint ici, une fois par combat) : ciel, collines, sol, socles.
  const BGS = {
    field:   { sky: ['#68b8f0', '#88c8f4', '#a8d8f8', '#c8e8fc'], hill: ['#5aa850', '#468c40'], ground: ['#a4d474', '#94c464', '#84b458'], plat: ['#3e7a32', '#6cb84e', '#98d870'], dot: '#c4ec98' },
    beach:   { sky: ['#58b0f0', '#80c4f4', '#a8d8f8', '#d0ecfc'], hill: ['#3a88d8', '#2a70c0'], ground: ['#f0dc98', '#e4cc84', '#d8bc70'], plat: ['#b89850', '#e0c478', '#f4e0a0'], dot: '#fff4c8' },
    cave:    { sky: ['#1e1a2c', '#28223a', '#322a48', '#3c3256'], hill: ['#4a4060', '#3a3250'], ground: ['#665a74', '#5a4e68', '#4e445c'], plat: ['#342c40', '#6e6280', '#8e82a0'], dot: '#a89cb8' },
    snow:    { sky: ['#a8c8e8', '#bcd6ee', '#d0e4f4', '#e4f0fa'], hill: ['#f4f8fc', '#d8e6f2'], ground: ['#e8f2fa', '#dce8f4', '#d0e0ee'], plat: ['#90b0cc', '#c4d8ea', '#f0f6fc'], dot: '#ffffff' },
    volcano: { sky: ['#2a1010', '#4a1a14', '#6e2a18', '#963c1c'], hill: ['#3a2018', '#2a1410'], ground: ['#5a3a2c', '#4e3226', '#422a20'], plat: ['#2a1a12', '#6a4432', '#8a5a40'], dot: '#ff8a3a' },
    night:   { sky: ['#0c1028', '#141a3a', '#1c244c', '#262e5c'], hill: ['#1a2a3a', '#142030'], ground: ['#3a4a5a', '#324252', '#2a3a48'], plat: ['#1e2a36', '#4a5c6c', '#64788a'], dot: '#8aa0b8', stars: true }
  };
  const BG_OF = { water: 'beach', ice: 'snow', fire: 'volcano', ghost: 'night', dark: 'night', poison: 'night',
                  rock: 'cave', ground: 'cave', steel: 'cave', dragon: 'cave' };

  // Effets d'attaque par type (couleurs et forme des particules ; m = mouvement).
  const FXT = {
    normal:   { m: 'burst', s: 'star', c: ['#ffffff', '#e8e0d0', '#b8b0a0'] },
    fire:     { m: 'stream', s: 'sq', c: ['#ff5a1f', '#ffb21f', '#fff070'] },
    water:    { m: 'stream', s: 'dia', c: ['#3a8cff', '#8ac4ff', '#e0f0ff'] },
    grass:    { m: 'stream', s: 'dia', c: ['#3fae3a', '#8ae05a', '#d0f8a0'] },
    electric: { m: 'bolt', s: 'plus', c: ['#ffe23a', '#ffffff', '#f0b000'] },
    ice:      { m: 'stream', s: 'plus', c: ['#a8f0ff', '#ffffff', '#58c8e8'] },
    fighting: { m: 'burst', s: 'star', c: ['#ff7040', '#ffd0a0', '#c04020'] },
    poison:   { m: 'rise', s: 'sq', c: ['#a050c8', '#d090f0', '#602880'] },
    ground:   { m: 'rain', s: 'sq', c: ['#a8783a', '#d8b070', '#6a4a20'] },
    flying:   { m: 'stream', s: 'plus', c: ['#ffffff', '#c0d8ff', '#90b0e0'] },
    psychic:  { m: 'rings', s: 'sq', c: ['#ff70b0', '#ffc0e0', '#c04080'] },
    bug:      { m: 'stream', s: 'sq', c: ['#a0c030', '#e0f070', '#607010'] },
    rock:     { m: 'rain', s: 'sq', c: ['#8a7a5a', '#c0ac80', '#5a4a30'] },
    ghost:    { m: 'orb', s: 'sq', c: ['#5a3a8a', '#9a70d0', '#2a1a40'] },
    dragon:   { m: 'stream', s: 'dia', c: ['#6a50ff', '#a090ff', '#ff6060'] },
    dark:     { m: 'orb', s: 'dia', c: ['#2a2030', '#6a5a70', '#a01a3a'] },
    steel:    { m: 'burst', s: 'dia', c: ['#c8d8e0', '#ffffff', '#7890a0'] },
    fairy:    { m: 'rise', s: 'plus', c: ['#ff9ed8', '#ffffff', '#ffd0f0'] }
  };
  const STATUS_TAG = { brn: ['QUE', '#ff7b3d'], par: ['PAR', '#e8c020'], psn: ['ENV', '#b45ec4'], tox: ['ENV', '#8a2ea0'],
                       slp: ['DOR', '#8a96a8'], frz: ['CON', '#58c8e8'] };
  const STATUS_COL = { brn: '#ff7b3d', par: '#ffe23a', psn: '#b45ec4', tox: '#8a2ea0', slp: '#c0c8d8', frz: '#a8f0ff' };

  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---------------- démarrer ----------------

  /** Seul : contre un bot. */
  function startBot() {
    const mine = spec(myName());
    if (!mine.mons.length) { G.UI.toast(G.T('Primero elige tu equipo.'), 2600); openTeam(); return; }
    const seed = (Math.random() * 4294967296) >>> 0;
    const foe = { name: G.I18n.f('Entrenador {x}', B.bot.names[seed % B.bot.names.length]), bot: true, mons: Bt().botTeam(mine.mons, seed) };
    mode = 'bot'; me = 0;
    st = Bt().create(mine, foe, seed);
    st.bg = bgFor(st);
    openScreen();
    run(foeFirst(Bt().begin(st)));
  }

  /** À deux : appelé par G.Flow.startCoop quand l'hôte lance (cfg.mode === 'battle'). */
  function startPvp(cfg) {
    const uid = G.Net.uid;
    mode = cfg.host === uid ? 'host' : 'guest';
    me = mode === 'host' ? 0 : 1;
    const other = (cfg.members || []).find(m => m.uid !== uid);
    foeUid = other ? other.uid : null;
    st = null; pend = [null, null]; inbox = []; gone = 0;
    G.Social.setPlaying(true);
    openScreen();
    say(G.I18n.f('Esperando a {x}…', other ? other.name : '?'), true);
    if (mode === 'guest') { send(['team', spec(myName())]); return; }
    waitTeam = { cfg, at: performance.now() };
  }

  function bgFor(s) {
    const lead = s.sides[1].team[0];
    const id = BG_OF[lead.types[0]] || BG_OF[lead.types[1]] || ((s.seed % 3) ? 'field' : 'beach');
    return BGS[id] ? id : 'field';
  }

  /** Au début, l'adversaire envoie son Pokémon avant toi (comme sur console). */
  const foeFirst = ev => ev.slice().sort((a, b) => (a[0] === 'in' && b[0] === 'in' ? (a[1] === me) - (b[1] === me) : 0));

  const send = e => { if (mode === 'host' && foeUid) G.Net.send(foeUid, { k: 'bt', e }); else if (mode === 'guest') G.Net.toHost({ k: 'bt', e }); };

  function onNet(from, msg) {
    if (!msg || msg.k !== 'bt' || !Array.isArray(msg.e) || !mode || mode === 'bot') return;
    if (from !== foeUid && !(mode === 'guest' && from === G.Net.hostUid)) return;
    const e = msg.e;
    if (e[0] === 'bye') { if (!ended) finish(me, true); return; }
    if (mode === 'host') {
      if (e[0] === 'team' && waitTeam) {
        const cfg = waitTeam.cfg; waitTeam = null;
        const other = (cfg.members || []).find(m => m.uid === from);
        const foe = Object.assign({}, e[1], { name: (other && other.name) || '?', bot: false });
        st = Bt().create(spec(myName()), foe, cfg.seed >>> 0);
        st.bg = bgFor(st); bg = null;
        const ev = Bt().begin(st);
        send(['init', st, ev]);
        run(foeFirst(ev));
      } else if (e[0] === 'act' && st && e[1] === st.turn && e[2] === st.phase && st.need[1]) {
        pend[1] = e[3] || null;
        if (!busy) resolve();
      }
    } else {
      if (e[0] === 'init') { st = e[1]; bg = null; run(foeFirst(e[2])); }
      else if (e[0] === 'ev') { inbox.push([e[1], e[2]]); if (!busy) drain(); }
    }
  }

  // ---------------- l'écran ----------------

  function openScreen() {
    ended = false;
    G.UI.hideAll();
    G.UI.chrome(false);
    $('scr-bteam').classList.add('hidden');
    $('scr-battle').classList.remove('hidden');
    $('bt-over').classList.add('hidden');
    $('bt-party').classList.add('hidden');
    menu(null);
    V = null; parts = []; weather = null; hail = []; actors[0] = actors[1] = null;
    weatherIcon();
    $('bt-abil-0').classList.add('hidden'); $('bt-abil-1').classList.add('hidden');
    $('bt-card-0').classList.add('hidden'); $('bt-card-1').classList.add('hidden');
    $('bt-balls-0').innerHTML = $('bt-balls-1').innerHTML = '';
    cv = $('bt-cv'); ctx = cv.getContext('2d');
    cv.width = W; cv.height = H;
    bg = null;
    G.Audio.music('boss');
    fit();
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  /** Taille de la scène : un multiple entier de 256 × 144 quand c'est possible (pixels nets). */
  function fit() {
    const stage = $('bt-stage');
    if (!stage || !cv) return;
    const aw = stage.clientWidth, ah = stage.clientHeight;
    let k = Math.min(aw / W, ah / H);
    if (k >= 2) k = Math.floor(k);
    const sc = $('bt-scene');
    sc.style.width = Math.round(W * k) + 'px';
    sc.style.height = Math.round(H * k) + 'px';
  }

  function closeScreen() {
    cancelAnimationFrame(raf); raf = 0;
    $('scr-battle').classList.add('hidden');
    const pvp = mode === 'host' || mode === 'guest';
    mode = null; st = null; V = null; waitTeam = null; typing = null;
    G.UI.chrome(true);
    G.Audio.music('village');
    if (pvp) G.Social.setPlaying(false);
    if (G.Social.room) G.Flow.afterRun();
    else G.LobbyUI.open();
  }

  // ---------------- texte ----------------
  let typing = null;
  /** Écrit un message lettre à lettre ; hold : il reste affiché (attente d'un choix). Un clic l'écrit d'un coup, puis le passe. */
  function say(text, hold) {
    const el = $('bt-text');
    const t = { skip: false };
    typing = t;
    return new Promise(res => {
      let i = 0, acc = 0, prev = performance.now(), until = 0;
      const tick = now => {
        if (typing !== t) { res(); return; }            // un autre message a pris la place
        if (!until) {
          if (t.skip) { i = text.length; t.skip = false; }
          acc += (now - prev) / 1000; prev = now;
          while (acc > B.text && i < text.length) { acc -= B.text; i++; }
          el.textContent = text.slice(0, i);
          if (i < text.length) { requestAnimationFrame(tick); return; }
          if (hold) { res(); return; }
          until = now + B.read * 1000;                   // le temps de lire
        }
        if (t.skip || now >= until) { res(); return; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
  const cap = s => s.replace(/^([^\p{L}]*)(\p{L})/u, (m, a, b) => a + b.toUpperCase());

  /** Le texte d'un argument d'évènement. */
  function arg(a) {
    if (a == null) return '';
    if (typeof a === 'number') return String(a);
    if (typeof a === 'string') return G.T(a);
    if (a.m) {
      const mon = V && V.sides[a.m[0]].team[a.m[1]];
      const n = G.T(mon ? mon.name : '?');
      if (a.m[0] === me) return n;
      const f = G.I18n.f('el {x} rival', n);
      // (français : « le Évoli ennemi » -> « l’Évoli ennemi »)
      return G.I18n.lang === 'fr' ? f.replace(/^le ([AEIOUYÂÊÎÔÉÈaeiouyâêîôéèHh])/, 'l’$1') : f;
    }
    if (a.mv) return moveName(a.mv);
    if (a.it) return G.T(B.itemNames[a.it] || a.it);
    if (a.hi) return heldName(a.hi);
    if (a.tr != null) return (st || V) ? (V ? V.names[a.tr] : st.sides[a.tr].name) : '?';
    return '';
  }
  const text = (key, args) => {
    let t = G.I18n.f(key, ...args.map(arg));
    if (G.I18n.lang === 'fr') t = t.replace(/(^|\s)de le /g, '$1du ').replace(/(^|\s)à le /g, '$1au ');
    return cap(t);
  };

  // ---------------- ce que montre l'écran ----------------
  function makeView(s) {
    return {
      names: s.sides.map(x => x.name),
      sides: s.sides.map(x => ({ act: -1, team: x.team.map(m => Bt().pub(m)) }))
    };
  }

  function card(c) {
    const el = $('bt-card-' + (c === me ? 0 : 1));
    const v = V.sides[c], m = v.team[v.act];
    if (!m) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.querySelector('.bt-nm').textContent = G.T(m.name);
    el.querySelector('.bt-lv').textContent = G.I18n.f('Nv. {x}', m.lvl);
    el.querySelector('.bt-hp span').textContent = G.T('PS');
    const tag = STATUS_TAG[m.status];
    const s = el.querySelector('.bt-st');
    s.textContent = tag ? G.T(tag[0]) : '';
    s.style.background = tag ? tag[1] : '';
    s.classList.toggle('hidden', !tag);
    bar(el, m.hp, m.max);
    balls(c);
  }
  function bar(el, hp, max) {
    const p = Math.max(0, hp / max);
    const i = el.querySelector('.bt-bar i');
    i.style.width = (p * 100).toFixed(1) + '%';
    i.style.background = p > 0.5 ? '#48d860' : p > 0.2 ? '#f8c830' : '#f05038';
    const n = el.querySelector('.bt-hpn');
    if (n) n.textContent = Math.ceil(hp) + ' / ' + max;
  }
  function balls(c) {
    const el = $('bt-balls-' + (c === me ? 0 : 1));
    el.innerHTML = V.sides[c].team.map(m => `<i class="${m.hp <= 0 ? 'ko' : m.status ? 'st' : ''}"></i>`).join('');
  }

  /** La barre de PV descend (ou monte) doucement. */
  function tweenHp(c, i, to) {
    const m = V.sides[c].team[i];
    const from = m.hp;
    m.hp = to;
    if (i !== V.sides[c].act || from === to) { balls(c); return Promise.resolve(); }
    const el = $('bt-card-' + (c === me ? 0 : 1));
    const dur = Math.max(250, Math.abs(to - from) / m.max * B.hpRate * 1000);
    const t0 = performance.now();
    return new Promise(res => {
      const step = now => {
        const k = Math.min(1, (now - t0) / dur);
        bar(el, from + (to - from) * k, m.max);
        if (k < 1) requestAnimationFrame(step); else { balls(c); res(); }
      };
      requestAnimationFrame(step);
    });
  }

  // ---------------- acteurs (sprites sur la scène) ----------------
  function actorIn(c, info) {
    const a = new G.Sprites.Animator(info.dex, 1, info.shiny);
    const m = G.Sprites.animMeta(info.dex, 'Idle', info.shiny);
    const k = m && m.ay > 26 ? 1 : 2;               // les petits doublés, les autres en taille réelle
    a.scale = k / G.Sprites.PX;
    a.dir = c === me ? 3 : 7;                       // le tien vers le haut à droite, l'autre vers toi
    G.Sprites.preload([info.dex], 3000, info.shiny);
    actors[c] = { a, k, dex: info.dex, ox: 0, oy: 0, grow: 0, alpha: 1, blink: 0, flash: 0, sink: 0, gone: false, sub: false, z: 0 };
    return actors[c];
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (waitTeam && now - waitTeam.at > 25000) { waitTeam = null; interrupted(); return; }
    // À deux : l'autre est parti ?
    if ((mode === 'host' || mode === 'guest') && !ended && foeUid) {
      const ok = G.Net.mode(mode === 'guest' ? G.Net.hostUid : foeUid) === 'direct';
      gone = ok ? 0 : gone + dt;
      if (gone > 15) { interrupted(); return; }
    }
    for (const x of actors) if (x) {
      x.a.update(dt);
      if (x.blink > 0) x.blink -= dt;
      if (x.flash > 0) x.flash -= dt;
      const c = x === actors[0] ? 0 : 1, m = V && V.sides[c].team[V.sides[c].act];
      if (m && m.status === 'slp' && !x.gone && (x.z -= dt) <= 0) { x.z = 0.9; zzz(c); }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += dt;
      if (p.t >= p.life) { parts.splice(i, 1); continue; }
      p.vy += (p.ay || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (flashT > 0) flashT -= dt;
    draw();
  }

  function draw() {
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    if (!bg) bg = paintBg(st ? st.bg : 'field');
    ctx.drawImage(bg, 0, 0);
    for (const c of [1 - me, me]) {
      const x = actors[c];
      if (!x || x.gone) continue;
      const p = posOf(c);
      if (x.grow < 1 && x.grow > 0) x.a.scale = x.k / G.Sprites.PX * Math.max(0.1, x.grow);
      else x.a.scale = x.k / G.Sprites.PX;
      // ombre
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      pixEllipse(ctx, p.x + x.ox, p.y + 1, Math.round(10 * x.k * Math.max(0.2, x.grow || 1)), Math.round(3 * x.k * Math.max(0.2, x.grow || 1)));
      if (x.blink > 0 && Math.floor(x.blink / 0.07) % 2) continue;
      ctx.save();
      if (x.sink > 0) { ctx.beginPath(); ctx.rect(0, 0, W, p.y + 2); ctx.clip(); }
      x.a.draw(ctx, Math.round(p.x + x.ox), Math.round(p.y + x.oy + x.sink), { alpha: x.alpha * (x.sub ? 0.45 : 1), flash: x.flash > 0, softFlash: x.flash > 0 && x.flash < 0.12 });
      ctx.restore();
    }
    // météo (des pixels qui tombent ou volent ; le soleil : un voile chaud tramé)
    if (weather) {
      const WX = { hail: ['#ffffff', 2, 2, 70, 0.25, 60], rain: ['#9cc8ff', 1, 4, 220, 0.15, 90], sand: ['#d8b070', 2, 1, 40, -2.6, 80] }[weather];
      if (WX) {
        ctx.fillStyle = WX[0];
        if (hail.length < WX[5]) hail.push({ x: Math.random() * W, y: Math.random() * -H, v: WX[3] * (0.8 + Math.random() * 0.5) });
        for (const h of hail) {
          h.y += h.v / 60; h.x -= h.v * WX[4] / 60;
          if (h.y > H || h.x < -10 || h.x > W + 40) { h.y = -4; h.x = Math.random() * (W + 40); }
          ctx.fillRect(Math.round(h.x), Math.round(h.y), WX[1], WX[2]);
        }
      } else if (weather === 'sun') {
        ctx.fillStyle = 'rgba(255,200,80,.10)';
        for (let y = 0; y < H; y += 2) ctx.fillRect((y / 2) % 2, y, W, 1);
      }
    }
    for (const p of parts) drawPart(p);
    if (flashT > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.8, flashT * 4).toFixed(2)})`; ctx.fillRect(0, 0, W, H); }
  }

  // ---------------- pixel art ----------------
  function pixEllipse(x, cx, cy, rx, ry) {
    if (rx < 1 || ry < 1) return;
    for (let dy = -ry; dy <= ry; dy++) {
      const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
      if (w > 0) x.fillRect(Math.round(cx - w), Math.round(cy + dy), 2 * w, 1);
    }
  }

  /** Le décor du combat, dessiné une fois (bandes de couleurs, tramage, pas de dégradé). */
  function paintBg(id) {
    const P = BGS[id] || BGS.field;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    // ciel : 4 bandes séparées par une ligne tramée
    const band = 12;
    P.sky.forEach((col, i) => { x.fillStyle = col; x.fillRect(0, i * band, W, band); });
    for (let i = 1; i < P.sky.length; i++) {
      x.fillStyle = P.sky[i];
      for (let px = 0; px < W; px += 2) x.fillRect(px, i * band - 1, 1, 1);
    }
    let seed = 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (P.stars) { x.fillStyle = '#ffffff'; for (let i = 0; i < 40; i++) x.fillRect(Math.floor(r() * W), Math.floor(r() * 44), 1, 1); }
    // collines (deux rangées, en marches de 2 px)
    const hills = (col, base, amp, f, ph) => {
      x.fillStyle = col;
      for (let px = 0; px < W; px += 2) {
        const h = Math.round((Math.sin(px * f + ph) * 0.6 + Math.sin(px * f * 2.3 + ph * 2) * 0.4) * amp / 2) * 2;
        x.fillRect(px, base - h, 2, H);
      }
    };
    hills(P.hill[0], 40, 8, 0.035, 1);
    hills(P.hill[1], 46, 6, 0.05, 3);
    // sol : bandes de plus en plus foncées vers le bas
    const g0 = 50;
    P.ground.forEach((col, i) => { x.fillStyle = col; x.fillRect(0, g0 + i * 32, W, H); });
    for (let i = 1; i < P.ground.length; i++) {
      x.fillStyle = P.ground[i];
      for (let px = (i % 2); px < W; px += 2) x.fillRect(px, g0 + i * 32 - 1, 1, 1);
    }
    x.fillStyle = P.dot;
    for (let i = 0; i < 70; i++) x.fillRect(Math.floor(r() * W), g0 + 2 + Math.floor(r() * (H - g0 - 4)), 1, 1);
    // socles
    for (const p of [POS.far, POS.near]) {
      x.fillStyle = P.plat[0]; pixEllipse(x, p.x, p.y + 2, p.rx + 1, p.ry + 1);
      x.fillStyle = P.plat[1]; pixEllipse(x, p.x, p.y + 1, p.rx, p.ry);
      x.fillStyle = P.plat[2]; pixEllipse(x, p.x, p.y, p.rx - 4, p.ry - 3);
      x.fillStyle = P.dot;
      for (let i = 0; i < 10; i++) x.fillRect(Math.round(p.x + (r() - 0.5) * p.rx * 1.4), Math.round(p.y + (r() - 0.5) * p.ry), 2, 1);
    }
    return c;
  }

  const SHAPES = {
    sq: [[0, 0]],
    plus: [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]],
    dia: [[0, -1], [-1, 0], [1, 0], [0, 1]],
    star: [[0, -2], [0, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [0, 1], [0, 2], [-1, -1], [1, 1], [1, -1], [-1, 1]]
  };
  const BALL = ['..####..', '.#rrrr#.', '#rrrrrr#', '########', '#ww##ww#', '#wwwwww#', '.#wwww#.', '..####..'];
  const BALL_COL = { '#': '#202028', r: '#f04040', w: '#f8f8f8' };

  function drawPart(p) {
    const k = p.t / p.life;
    ctx.globalAlpha = p.fade ? Math.max(0, 1 - k) : 1;
    ctx.fillStyle = p.col;
    const x = Math.round(p.x), y = Math.round(p.y), s = p.sz || 1;
    if (p.shape === 'ball') {
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
        const ch = BALL[j][i];
        if (ch === '.') continue;
        ctx.fillStyle = BALL_COL[ch];
        ctx.fillRect(x - 4 + i, y - 4 + j, 1, 1);
      }
    } else if (p.shape === 'ring') {
      const r = Math.round(p.r0 + (p.r1 - p.r0) * k);
      ringPx(x, y, r);
    } else if (p.shape === 'z') {
      for (const [i, j] of [[0, 0], [1, 0], [2, 0], [2, 1], [1, 2], [0, 3], [0, 4], [1, 4], [2, 4]]) ctx.fillRect(x + i, y + j, 1, 1);
    } else if (p.shape === 'line') {
      line(p.pts);
    } else if (p.shape === 'stripe') {
      ctx.fillRect(x, y, p.w, 1);
    } else {
      for (const [i, j] of SHAPES[p.shape] || SHAPES.sq) ctx.fillRect(x + i * s, y + j * s, s, s);
    }
    ctx.globalAlpha = 1;
  }
  function ringPx(cx, cy, r) {
    let x = r, y = 0, e = 1 - r;
    while (x >= y) {
      for (const [a, b] of [[x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y]]) ctx.fillRect(cx + a, cy + Math.round(b * 0.6), 1, 1);
      y++;
      if (e < 0) e += 2 * y + 1; else { x--; e += 2 * (y - x) + 1; }
    }
  }
  function line(pts) {
    for (let i = 1; i < pts.length; i++) {
      let [x0, y0] = pts[i - 1].map(Math.round);
      const [x1, y1] = pts[i].map(Math.round);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let e = dx + dy;
      for (let n = 0; n < 400; n++) {
        ctx.fillRect(x0, y0, 2, 2);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * e;
        if (e2 >= dy) { e += dy; x0 += sx; }
        if (e2 <= dx) { e += dx; y0 += sy; }
      }
    }
  }

  /** Centre du corps d'un Pokémon sur la scène. */
  function center(c) {
    const p = posOf(c), x = actors[c];
    const m = x && G.Sprites.animMeta(x.dex, 'Idle');
    const h = (m ? m.ay : 24) * (x ? x.k : 2);
    return { x: p.x, y: p.y - h * 0.5, h };
  }
  const part = o => parts.push(Object.assign({ t: 0, vx: 0, vy: 0, life: 0.5, sz: 1, shape: 'sq', fade: true }, o));
  const rnd = (a, b) => a + Math.random() * (b - a);

  function burst(c, fx, n = 14, spd = 70) {
    const t = center(c);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = rnd(spd * 0.4, spd);
      part({ x: t.x, y: t.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, life: rnd(0.25, 0.5), col: G.U.pick(fx.c), shape: fx.s, sz: 1 });
    }
  }
  function zzz(c) {
    const t = center(c);
    part({ x: t.x + 6, y: t.y - t.h * 0.4, vx: 8, vy: -14, life: 1, col: '#ffffff', shape: 'z' });
  }

  // ---------------- animations ----------------
  async function animMove(c, id, tc) {
    const x = actors[c];
    if (!x) return;
    if (id === 'confuse') { x.a.play('Hurt'); burst(c, FXT.normal, 10, 50); x.blink = 0.4; G.Audio.sfx('hurt'); await wait(450); return; }
    const m = Bt().move(id), fx = FXT[m.type] || FXT.normal;
    const self = tc === c;
    if (m.c === 't') {
      x.a.play('Charge');
      G.Audio.sfx('surge');
      const to = center(tc);
      if (!self) {
        const from = center(c);
        for (let i = 0; i < 10; i++) part({ x: from.x, y: from.y, vx: (to.x - from.x) / 0.35 + rnd(-20, 20), vy: (to.y - from.y) / 0.35 + rnd(-20, 20), life: 0.35, col: G.U.pick(fx.c), shape: fx.s });
        await wait(330);
      }
      for (let i = 0; i < 16; i++) part({ x: to.x + rnd(-14, 14), y: to.y + rnd(0, to.h * 0.5), vy: rnd(-40, -20), life: rnd(0.4, 0.7), col: G.U.pick(fx.c), shape: fx.s });
      await wait(550);
      return;
    }
    const from = center(c), to = center(tc), dx = to.x - from.x, dy = to.y - from.y;
    if (m.c === 'p') {
      // Il s'élance vers l'autre et revient.
      x.a.play('Attack');
      const t0 = performance.now(), dur = 380;
      await new Promise(res => {
        const s = now => {
          const k = Math.min(1, (now - t0) / dur), e = Math.sin(k * Math.PI);
          x.ox = dx * 0.22 * e; x.oy = dy * 0.22 * e;
          if (k < 1) requestAnimationFrame(s); else { x.ox = x.oy = 0; res(); }
        };
        requestAnimationFrame(s);
        setTimeout(() => { burst(tc, fx, 16, 80); G.Audio.sfx('hit'); }, dur * 0.45);
      });
      return;
    }
    // Spéciale : un tir aux couleurs du type.
    x.a.play('Shoot');
    G.Audio.sfx('surge');
    if (fx.m === 'bolt') {
      for (let f = 0; f < 2; f++) {
        const pts = []; let px = to.x + rnd(-6, 6);
        for (let y = -4; y < to.y; y += 10) { pts.push([px, y]); px += rnd(-8, 8); }
        pts.push([to.x, to.y]);
        part({ x: 0, y: 0, life: 0.16, col: f ? '#ffffff' : fx.c[0], shape: 'line', pts, fade: false });
        flashT = 0.08;
        await wait(170);
      }
    } else if (fx.m === 'rain') {
      for (let i = 0; i < 12; i++) part({ x: to.x + rnd(-16, 16), y: to.y - 50 - rnd(0, 30), vy: 160, life: 0.45, col: G.U.pick(fx.c), shape: 'sq', sz: 2 + (i % 2), fade: false });
      await wait(420);
    } else if (fx.m === 'rings') {
      for (let i = 0; i < 3; i++) { part({ x: to.x, y: to.y, life: 0.45, col: fx.c[i % 2], shape: 'ring', r0: 2, r1: 22 }); await wait(110); }
      await wait(200);
    } else if (fx.m === 'rise') {
      for (let i = 0; i < 18; i++) part({ x: to.x + rnd(-16, 16), y: to.y + to.h * 0.4, vy: rnd(-60, -30), life: rnd(0.4, 0.6), col: G.U.pick(fx.c), shape: fx.s });
      await wait(450);
    } else {
      // stream (et orb : une grosse boule)
      const n = fx.m === 'orb' ? 1 : 12, life = 0.38;
      for (let i = 0; i < n; i++) {
        const j = fx.m === 'orb' ? 0 : 8;
        part({ x: from.x, y: from.y, vx: dx / life + rnd(-j, j) * 6, vy: dy / life + rnd(-j, j) * 4, life, col: G.U.pick(fx.c), shape: fx.s, sz: fx.m === 'orb' ? 4 : 1, fade: false });
        if (fx.m !== 'orb') await wait(24);
      }
      await wait(fx.m === 'orb' ? 380 : 140);
    }
    burst(tc, fx, 14, 70);
  }

  async function animIn(c, i, info) {
    V.sides[c].act = i;
    Object.assign(V.sides[c].team[i], info);
    const x = actorIn(c, info);
    x.grow = 0.01; x.flash = 0.5;
    const p = posOf(c), from = c === me ? { x: -10, y: p.y - 30 } : { x: W + 10, y: p.y - 40 };
    // La Poké Ball vole jusqu'au socle et s'ouvre.
    G.Audio.sfx('ball');
    const t0 = performance.now(), dur = 380;
    const ball = { x: from.x, y: from.y, life: 9, col: '#fff', shape: 'ball', fade: false };
    part(ball);
    await new Promise(res => {
      const s = now => {
        const k = Math.min(1, (now - t0) / dur);
        ball.x = from.x + (p.x - from.x) * k;
        ball.y = from.y + (p.y - 10 - from.y) * k - Math.sin(k * Math.PI) * 26;
        ball.t = 0;
        if (k < 1) requestAnimationFrame(s); else res();
      };
      requestAnimationFrame(s);
    });
    ball.life = 0;
    for (let n = 0; n < 12; n++) { const a = n / 12 * 6.283; part({ x: p.x, y: p.y - 10, vx: Math.cos(a) * 60, vy: Math.sin(a) * 40, life: 0.3, col: '#ffffff', shape: 'plus' }); }
    const g0 = performance.now();
    await new Promise(res => {
      const s = now => { const k = Math.min(1, (now - g0) / 260); x.grow = k; if (k < 1) requestAnimationFrame(s); else { x.grow = 1; res(); } };
      requestAnimationFrame(s);
    });
    card(c);
  }

  async function animOut(c) {
    const x = actors[c];
    if (!x) return;
    x.flash = 0.4;
    const g0 = performance.now();
    await new Promise(res => {
      const s = now => { const k = Math.min(1, (now - g0) / 260); x.grow = 1 - k; if (k < 1) requestAnimationFrame(s); else res(); };
      requestAnimationFrame(s);
    });
    x.gone = true;
    $('bt-card-' + (c === me ? 0 : 1)).classList.add('hidden');
  }

  async function animFaint(c) {
    const x = actors[c];
    if (!x) return;
    G.Audio.sfx('faint');
    x.a.play('Faint', { hold: true });
    await wait(350);
    const t0 = performance.now();
    await new Promise(res => {
      const s = now => { const k = Math.min(1, (now - t0) / 380); x.sink = k * 60; if (k < 1) requestAnimationFrame(s); else res(); };
      requestAnimationFrame(s);
    });
    x.gone = true;
    $('bt-card-' + (c === me ? 0 : 1)).classList.add('hidden');
    balls(c);
  }

  async function animStat(c, n) {
    const x = actors[c];
    if (!x) return;
    G.Audio.sfx(n > 0 ? 'levelup' : 'break');
    const t = center(c), up = n > 0;
    for (let i = 0; i < 9; i++) {
      part({ x: t.x - 14 + rnd(-4, 4), y: up ? t.y + t.h * 0.45 : t.y - t.h * 0.45, vy: up ? -70 : 70, life: 0.5, col: up ? (i % 2 ? '#88d0ff' : '#ffffff') : (i % 2 ? '#ff7060' : '#a02020'), shape: 'stripe', w: 28 });
      await wait(45);
    }
    await wait(250);
  }

  // ---------------- jouer les évènements ----------------
  async function play(ev) {
    for (const e of ev) {
      if (ended && e[0] !== 'end') continue;
      switch (e[0]) {
        case 'start':
          await say(text(V.sides[1 - me] && st.sides[1 - me].bot ? '¡{x} quiere luchar!' : '¡{x} te desafía!', [{ tr: 1 - me }]));
          break;
        case 'in': {
          const [, c, i, info] = e;
          Object.assign(V.sides[c].team[i], info);
          const nm = { m: [c, i] };
          if (c === me) { say(text('¡Adelante, {x}!', [nm])); await animIn(c, i, info); await wait(250); }
          else { say(text('¡{x} envió a {x}!', [{ tr: c }, info.name])); await animIn(c, i, info); await wait(450); }
          break;
        }
        case 'out': {
          const c = e[1], nm = { m: [c, V.sides[c].act] };
          say(c === me ? text('¡{x}, vuelve!', [nm]) : text('¡{x} retiró a {x}!', [{ tr: c }, V.sides[c].team[V.sides[c].act].name]));
          await animOut(c);
          await wait(250);
          break;
        }
        case 'msg': await say(text(e[1], e.slice(2))); break;
        case 'anim': await animMove(e[1], e[2], e[3]); break;
        case 'hit': {
          const [, c, i, hp, eff, crit] = e, x = actors[c];
          if (x) { x.a.play('Hurt'); x.blink = 0.45; }
          G.Audio.sfx('hit');
          await tweenHp(c, i, hp);
          break;
        }
        case 'hp': {
          const [, c, i, hp] = e, up = hp > V.sides[c].team[i].hp;
          if (up) G.Audio.sfx('heal');
          if (up && i === V.sides[c].act) { const t = center(c); for (let n = 0; n < 10; n++) part({ x: t.x + rnd(-12, 12), y: t.y + t.h * 0.3, vy: -40, life: 0.6, col: n % 2 ? '#5fe08a' : '#ffffff', shape: 'plus' }); }
          await tweenHp(c, i, hp);
          break;
        }
        case 'status': {
          const [, c, i, s] = e;
          V.sides[c].team[i].status = s;
          if (i === V.sides[c].act) {
            card(c);
            if (s && actors[c]) { actors[c].flash = 0.3; const t = center(c); for (let n = 0; n < 12; n++) part({ x: t.x + rnd(-12, 12), y: t.y + rnd(-10, 10), vx: rnd(-20, 20), vy: rnd(-30, 10), life: 0.5, col: STATUS_COL[s], shape: 'plus' }); G.Audio.sfx('break'); await wait(300); }
          } else balls(c);
          break;
        }
        case 'stat': await animStat(e[1], e[3]); break;
        case 'faint': V.sides[e[1]].team[V.sides[e[1]].act].hp = 0; await animFaint(e[1]); break;
        case 'sub': if (actors[e[1]]) actors[e[1]].sub = !!e[2]; break;
        case 'charge': if (actors[e[1]]) { actors[e[1]].a.play('Charge'); actors[e[1]].flash = 0.3; } break;
        case 'weather': weather = e[1]; hail = []; weatherIcon(); break;
        case 'abil': await abilBanner(e[1], e[2]); break;
        case 'item': { const m = V.sides[e[1]].team[e[2]]; if (m) m.item = e[3]; break; }
        case 'protect': {
          const t = center(e[1]);
          G.Audio.sfx('select');
          for (let k = 0; k < 3; k++) part({ x: t.x, y: t.y, life: 0.45, col: k % 2 ? '#a8f0ff' : '#ffffff', shape: 'ring', r0: 14 + k * 3, r1: 16 + k * 3, fade: true });
          await wait(380);
          break;
        }
        case 'end': break;
      }
    }
  }

  /** Joue des évènements puis demande le choix suivant. */
  async function run(ev) {
    busy = true;
    if (!V) V = makeView(st);
    try { await play(ev); } catch (err) { console.error('[Battle]', err); }
    busy = false;
    if (mode === 'guest' && inbox.length) { drain(); return; }
    prompt();
  }

  async function drain() {
    while (inbox.length) {
      const [ev, ns] = inbox.shift();
      busy = true;
      try { await play(ev); } catch (err) { console.error('[Battle]', err); }
      st = ns;
    }
    busy = false;
    prompt();
  }

  /** Bannière « talent » du Pokémon (comme sur les consoles de la 5ᵉ génération). */
  async function abilBanner(c, id) {
    const el = $('bt-abil-' + (c === me ? 0 : 1));
    const m = V.sides[c].team[V.sides[c].act];
    if (!el || !id) return;
    el.innerHTML = `<small translate="no">${esc(G.T(m ? m.name : ''))}</small><b translate="no">${esc(abilName(id))}</b>`;
    el.classList.remove('hidden');
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    G.Audio.sfx('select');
    await wait(900);
    el.classList.add('hidden');
  }
  function weatherIcon() {
    const el = $('bt-weather');
    const w = weather && B.weather[weather];
    el.innerHTML = w ? G.Icons.html(w.icon, 22) : '';
    el.classList.toggle('hidden', !w);
  }

  // ---------------- choisir ----------------
  function prompt() {
    if (!st || ended) return;
    if (st.phase === 'over') { finish(st.winner, false); return; }
    if (mode === 'host' && resolve()) return;
    // Contre le bot, quand lui seul doit choisir (remplacer son K.O.) : il choisit tout de suite.
    if (mode === 'bot' && !st.need[me]) { const acts = [null, null]; acts[1 - me] = Bt().ai(st, 1 - me); run(Bt().step(st, acts)); return; }
    if (!st.need[me]) { menu(null); say(G.I18n.f('Esperando a {x}…', st.sides[1 - me].name), true); return; }
    if (st.phase === 'pivot' || st.phase === 'replace') { openParty(true); return; }
    if (Bt().legal(st, me).locked) { submit({ t: 'move', i: 0 }); return; }
    say(text('¿Qué debe hacer {x}?', [{ m: [me, st.sides[me].act] }]), true);
    menu('main');
  }

  function submit(act) {
    menu(null);
    $('bt-party').classList.add('hidden');
    if (mode === 'bot') {
      const acts = [null, null];
      acts[me] = act;
      if (st.need[1 - me]) acts[1 - me] = Bt().ai(st, 1 - me);
      run(Bt().step(st, acts));
    } else if (mode === 'host') {
      pend[0] = act;
      if (!resolve()) say(G.I18n.f('Esperando a {x}…', st.sides[1].name), true);
    } else {
      send(['act', st.turn, st.phase, act]);
      say(G.I18n.f('Esperando a {x}…', st.sides[0].name), true);
    }
  }

  /** (hôte) Les deux ont choisi : on fait le tour et on l'envoie. */
  function resolve() {
    if (!st || busy || st.phase === 'over') return false;
    if ((st.need[0] && !pend[0]) || (st.need[1] && !pend[1])) return false;
    const acts = pend; pend = [null, null];
    const ev = Bt().step(st, acts);
    send(['ev', ev, st]);
    run(ev);
    return true;
  }

  // Menus du bas.
  function menu(which) {
    const box = $('bt-menu');
    box.innerHTML = '';
    box.className = 'bt-menu' + (which ? ' ' + which : '');
    $('bt-panel').classList.toggle('moves', which === 'moves');
    if (!which) return;
    if (which === 'main') {
      for (const [id, label, cls] of [['fight', 'Luchar', 'red'], ['bag', 'Mochila', 'gold'], ['party', 'Pokémon', 'green'], ['run', 'Huir', 'blue']]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bt-cmd ' + cls;
        b.textContent = G.T(label);
        b.onclick = () => {
          G.Audio.sfx('click');
          if (id === 'fight') menu('moves');
          else if (id === 'bag') openBag();
          else if (id === 'party') openParty(false);
          else forfeitAsk();
        };
        box.appendChild(b);
      }
      return;
    }
    // Les attaques.
    const u = Bt().active(st, me), L = Bt().legal(st, me);
    if (L.struggle) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'bt-mvb'; b.style.setProperty('--tc', '#888');
      b.innerHTML = `<b>${G.T('Forcejeo')}</b>`;
      b.onclick = () => submit({ t: 'move', i: -1 });
      box.appendChild(b);
    }
    u.moves.forEach((s, i) => {
      const m = Bt().move(s.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bt-mvb';
      b.disabled = !L.moves[i];
      b.style.setProperty('--tc', G.U.TYPE_COLOR[m.type] || '#888');
      const eff = st.sides[1 - me] ? Bt().effOf(m.type, Bt().active(st, 1 - me), u) : 1;
      const why = { lock: 'Bloqueado por el objeto', taunt: 'Provocado', vest: 'Bloqueado por el objeto' }[L.why[i]];
      const hint = why ? ' · ' + G.T(why) : m.c === 't' ? '' : eff === 0 ? ' · ' + G.T('Sin efecto') : eff > 1 ? ' · ' + G.T('Muy eficaz') : eff < 1 ? ' · ' + G.T('Poco eficaz') : '';
      b.innerHTML = `<b>${esc(moveName(s.id))}</b><small>PP ${s.pp}/${s.max} · ${G.T(G.U.TYPE_NAME[m.type] || '')}${hint}</small>`;
      b.title = `${G.T(CAT[m.c])} · ${m.p && !m.fixed ? G.I18n.f('Potencia {x}', m.p) : '—'} · ${m.a ? m.a + ' %' : '∞'}\n${moveDesc(s.id)}`;
      b.onclick = () => { G.Audio.sfx('confirm'); submit({ t: 'move', i }); };
      box.appendChild(b);
    });
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'bt-back'; back.textContent = G.T('Atrás');
    back.onclick = () => { G.Audio.sfx('back'); menu('main'); };
    box.appendChild(back);
  }

  /** Équipe : changer de Pokémon (forced : remplacer un K.O. ou après Demi-Tour). itemId : cible d'un objet. */
  function openParty(forced, itemId) {
    const box = $('bt-party'), L = Bt().legal(st, me), s = st.sides[me];
    box.classList.remove('hidden');
    const title = itemId ? G.I18n.f('¿En quién usar {x}?', G.T(B.itemNames[itemId])) : forced ? G.T('Elige un Pokémon') : L.trapped ? G.T('¡No puedes cambiar: está atrapado!') : G.T('¿A quién envías?');
    box.innerHTML = `<div class="box bt-party-box"><div class="row between"><h3>${title}</h3>${forced ? '' : `<button class="btn small ghost" type="button">${G.T('Atrás')}</button>`}</div><div class="bt-party-grid"></div></div>`;
    if (!forced) box.querySelector('button').onclick = () => { G.Audio.sfx('back'); box.classList.add('hidden'); prompt(); };
    const grid = box.querySelector('.bt-party-grid');
    s.team.forEach((m, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      const ok = itemId ? Bt().itemOk(st, me, itemId, i) : (forced ? i !== s.act && m.hp > 0 : L.switch[i]);
      b.className = 'bt-pm' + (i === s.act ? ' act' : '') + (m.hp <= 0 ? ' ko' : '');
      b.disabled = !ok;
      b.appendChild(still(m.dex, 44, m.shiny));
      const p = Math.max(0, m.hp / m.st.hp), tag = STATUS_TAG[m.status];
      b.insertAdjacentHTML('beforeend', `<span class="bt-pm-i"><b translate="no">${esc(G.T(m.name))}</b>
        <span class="bt-bar"><i style="width:${(p * 100).toFixed(1)}%;background:${p > 0.5 ? '#48d860' : p > 0.2 ? '#f8c830' : '#f05038'}"></i></span>
        <small>${m.hp} / ${m.st.hp}${tag ? ` <em style="background:${tag[1]}">${G.T(tag[0])}</em>` : ''}</small>
        <small class="bt-pm-x" translate="no">${esc(abilName(m.abil))}${m.item ? ' · ' + G.Icons.html(heldIcon(Bt().HELD[m.item]), 12) + ' ' + esc(heldName(m.item)) : ''}</small></span>`);
      b.onclick = () => {
        G.Audio.sfx('confirm');
        box.classList.add('hidden');
        submit(itemId ? { t: 'item', id: itemId, i } : { t: 'switch', i });
      };
      grid.appendChild(b);
    });
  }

  // Poche ouverte en dernier (le Sac se rouvre dessus, comme sur DS).
  let pocket = null;

  /** Texte d'un objet du Sac : le sien (`desc`), sinon tiré de son effet. */
  function bagDesc(it) {
    if (it.desc) return G.T(it.desc);
    if (it.revive) return G.T('Reanima a un Pokémon debilitado con la mitad de sus PS.');
    if (it.heal >= 999) return G.T(it.cure ? 'Restaura todos los PS y cura el estado.' : 'Restaura todos los PS.');
    if (it.heal) return G.I18n.f('Restaura {x} PS.', it.heal);
    return G.T('Cura el estado de un Pokémon.');
  }

  function openBag() {
    const box = $('bt-party'), s = st.sides[me];
    const pockets = (B.pockets || [['', 'Mochila', 'bag']]).filter(([id]) => !id || B.bag.some(it => it.pocket === id));
    if (!pockets.some(([id]) => id === pocket)) pocket = pockets[0][0];
    box.classList.remove('hidden');
    box.innerHTML = `<div class="box bt-party-box"><div class="row between"><h3>${G.T('Mochila')}</h3><button class="btn small ghost" type="button">${G.T('Atrás')}</button></div>
      <div class="bt-pockets"></div><div class="bt-bag"></div></div>`;
    box.querySelector('button').onclick = () => { G.Audio.sfx('back'); box.classList.add('hidden'); prompt(); };
    const tabs = box.querySelector('.bt-pockets'), list = box.querySelector('.bt-bag');
    for (const [id, name, icon] of pockets) {
      const t = document.createElement('button');
      t.type = 'button';
      t.className = 'bt-pocket' + (id === pocket ? ' on' : '');
      t.innerHTML = `${G.Icons.html(icon, 32)}<small>${G.T(name)}</small>`;
      t.onclick = () => { if (id === pocket) return; G.Audio.sfx('click'); pocket = id; openBag(); };
      tabs.appendChild(t);
    }
    for (const it of B.bag) {
      if (pocket && it.pocket !== pocket) continue;
      const n = s.bag[it.id] || 0;
      const usable = s.team.some((m, i) => Bt().itemOk(st, me, it.id, i));
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bt-it';
      b.disabled = !n || !usable;
      b.innerHTML = `${G.Icons.html(it.icon, 32)}<span><b>${G.T(B.itemNames[it.id])}</b><small>${bagDesc(it)}</small></span><em>×${n}</em>`;
      // Objets de combat : toujours sur le Pokémon au combat, sans passer par l'équipe.
      b.onclick = () => {
        G.Audio.sfx('click');
        if (it.boost || it.dire) { box.classList.add('hidden'); submit({ t: 'item', id: it.id, i: s.act }); }
        else openParty(false, it.id);
      };
      list.appendChild(b);
    }
  }

  function forfeitAsk() {
    const box = $('bt-party');
    box.classList.remove('hidden');
    box.innerHTML = `<div class="box bt-party-box center"><h3>${G.T('¿Abandonar el combate?')}</h3>
      <p class="sub">${G.T(mode === 'bot' ? 'Perderás sin recompensa.' : 'Tu amigo gana el combate.')}</p>
      <div class="row" style="justify-content:center"><button class="btn danger" type="button" data-a="y">${G.T('Abandonar')}</button>
      <button class="btn ghost" type="button" data-a="n">${G.T('Seguir luchando')}</button></div></div>`;
    box.querySelector('[data-a="n"]').onclick = () => { box.classList.add('hidden'); prompt(); };
    box.querySelector('[data-a="y"]').onclick = async () => {
      box.classList.add('hidden');
      menu(null);
      if (mode !== 'bot') send(['bye']);
      ended = true;
      await say(text('¡{x} se ha rendido!', [{ tr: me }]));
      finish(1 - me, true, true);
    };
  }

  // ---------------- fin ----------------
  /** byForfeit : quelqu'un a abandonné ; mine : c'est moi. */
  function finish(winner, byForfeit, mine) {
    if (!mode) return;
    ended = true;
    menu(null);
    $('bt-party').classList.add('hidden');
    const s = G.DB.save, iWin = winner === me, R = B.reward;
    let coins = 0;
    if (mode === 'bot') coins = mine ? 0 : iWin ? R.bot.win + R.bot.perMon * ((st && st.sides[1 - me].team.length) || 1) : R.bot.lose;
    else coins = mine ? 0 : iWin ? R.friend.win : R.friend.lose;
    if (s) {
      s.coins += coins;
      s.stats.battles = (s.stats.battles || 0) + 1;
      if (iWin) s.stats.battleWins = (s.stats.battleWins || 0) + 1;
      G.DB.commit(true);
    }
    G.Audio.sfx(iWin ? 'legend' : 'gameover');
    G.Audio.music(null);
    const foe = st ? st.sides[1 - me].name : '';
    $('bt-over-title').textContent = iWin ? G.T('¡Victoria!') : winner === -1 ? G.T('Empate') : G.T('Derrota');
    $('bt-over-title').className = iWin ? 'gold' : 'bad';
    $('bt-over-sub').textContent = iWin ? (byForfeit ? G.I18n.f('{x} ha abandonado.', foe) : G.I18n.f('Has vencido a {x}.', foe))
      : winner === -1 ? G.T('Los dos últimos Pokémon han caído a la vez.') : mine ? G.T('Has abandonado.') : G.I18n.f('{x} ha ganado.', foe);
    $('bt-over-reward').innerHTML = coins ? `<span class="coin"></span> +${coins.toLocaleString(G.I18n.locale)}` : '';
    $('bt-over').classList.remove('hidden');
  }

  function interrupted() {
    if (!mode || ended) return;
    ended = true;
    G.UI.toast(G.T('El combate se ha interrumpido.'), 3500);
    closeScreen();
  }

  function init() {
    G.Net.on(onNet);
    $('bt-over-back').onclick = closeScreen;
    $('bteam-close').onclick = closeTeam;
    // Un clic sur la boîte de texte fait passer le message.
    $('bt-textbox').onclick = () => { if (typing) typing.skip = true; };
    addEventListener('resize', () => { if (mode) fit(); });
    addEventListener('keydown', e => {
      if (!mode || $('scr-battle').classList.contains('hidden')) return;
      if (e.key === 'Enter' || e.key === ' ') { if (typing) typing.skip = true; }
      const box = $('bt-menu');
      if (/^[1-4]$/.test(e.key) && box.classList.contains('moves')) { const b = box.querySelectorAll('.bt-mvb')[+e.key - 1]; if (b && !b.disabled) b.click(); }
      if (e.key === 'Escape') { const back = box.querySelector('.bt-back'); if (back) back.click(); }
    });
  }

  return { init, renderInto, openTeam, startBot, startPvp, team, get active() { return !!mode; }, enabled: on };
})();
