/* ============ combat.js — ejecución de movimientos y colisiones ============
 * Sólo se ejecuta el movimiento ACTIVO del jugador. Cada `kind` tiene aquí su
 * implementación. Todos los ataques dañan también los objetos destructibles
 * del escenario (rocas, cofres, hierba alta).
 *
 * Todo ocurre en el plano del suelo: (x, y) son pies / sombra.
 *
 * Cooperativo: cada ordenador ejecuta los ataques de SU jugador. Los de los
 * compañeros llegan por la red y se repiten como "fantasma" (ghostCast): se
 * ven igual, pero no hacen daño aquí (ya lo hizo su dueño).
 *
 * Lo que se queda en el mapa un rato (minas, meteoros que caen, torretas,
 * charcos del rastro) vive en `fields` y se actualiza/dibuja aquí.
 */
G.Combat = (() => {
  let ghost = false;
  let fields = [];

  // ---------------- ejecutar el movimiento activo ----------------

  function tick(dt, pl, now) {
    if (pl.dead || pl.sleepT > 0) return;
    // Vínculos: todos los movimientos del hueco activo, cada uno con su recarga.
    for (const m of pl.activeGroup()) tickMove(dt, pl, m, now);
  }

  function tickMove(dt, pl, m, now) {
    if (m.kind === 'orbit') { orbit(pl, m, dt, now); return; }

    m.t -= dt;
    if (m.t > 0) return;
    if (m.kind === 'rest' && pl.hp >= pl.maxHp * 0.9) { m.t = 0.25; return; }
    // Los ataques que necesitan blanco esperan a tenerlo (no gastes animación al aire).
    if (needsTarget(m, pl) && !(pl.target && G.U.dist(pl.x, pl.y, pl.target.x, pl.target.y) <= reach(m))) {
      m.t = 0.05;
      return;
    }
    // (Bromista: los potenciadores se recargan antes, ver data/ability-fx.js.)
    const rawCd = m.cd * pl.cdMul * (m.kind === 'buff' && pl.abil && pl.abil.statusCd || 1);
    m.t = m.kind === 'protect' ? Math.max(5, rawCd) : Math.max(0.05, rawCd);
    pl.cast(m);
    if (G.Coop.active) G.Coop.cast(pl, m);
    // Vínculo: su icono destella en el HUD al lanzarse (uno que explota pegado al
    // enemigo, como Ascuas tras Ataque Rápido, casi no se ve).
    m.castAt = performance.now();

    run(pl, m);
  }

  function run(pl, m) {
    switch (m.kind) {
      case 'projectile': fireProjectiles(pl, m); break;
      case 'melee':      melee(pl, m); break;
      case 'beam':       beam(pl, m); break;
      case 'nova':       nova(pl, m); break;
      case 'aura':       aura(pl, m); break;
      case 'buff':       buff(pl, m); break;
      case 'boomerang':  boomerang(pl, m); break;
      case 'chain':      chain(pl, m); break;
      case 'mine':       mines(pl, m); break;
      case 'meteor':     meteors(pl, m); break;
      case 'turret':     turret(pl, m); break;
      case 'dash':       dash(pl, m); break;
      case 'trail':      trailPatch(pl, m); break;
      case 'cone':       cone(pl, m); break;
      case 'homing':     fireProjectiles(pl, m); break;      // persiguen: m.homing
      case 'bounce':     fireProjectiles(pl, m); break;      // rebotan: m.bounce (ver rebound)
      case 'charge':     chargeUp(pl, m); break;
      case 'spin':       spin(pl, m); break;
      case 'quake':      quake(pl, m); break;
      case 'vortex':     vortex(pl, m); break;
      case 'shove':      shove(pl, m); break;
      case 'stun':       stunZone(pl, m); break;
      case 'punch':      punch(pl, m); break;
      case 'cross':      cross(pl, m); break;
      case 'scissor':    scissor(pl, m); break;
      case 'leap':       leap(pl, m); break;
      case 'tremor':     tremor(pl, m); break;
      case 'storm':      storm(pl, m); break;
      case 'wave':       wave(pl, m); break;
      case 'chainjump':  chainJump(pl, m); break;
      case 'explode':    explode(pl, m); break;
      case 'protect':    protect(pl, m); break;
      case 'decoy':      decoy(pl, m); break;
      case 'rest':       rest(pl, m); break;
      case 'screen':     screen(pl, m); break;
      case 'weather':    weatherMove(pl, m); break;
    }
  }

  const TARGETED = ['melee', 'beam', 'projectile', 'boomerang', 'chain', 'meteor', 'dash', 'cone',
                    'homing', 'bounce', 'charge', 'spin', 'quake', 'vortex', 'shove', 'stun',
                    'punch', 'cross', 'scissor', 'leap', 'tremor', 'storm', 'wave', 'chainjump', 'explode'];
  // Con "Apuntar a mano" éstos se lanzan hacia donde apuntas aunque no haya
  // nadie (los decide el jugador); la cadena y los meteoros siguen esperando blanco.
  const FREE_AIM = ['melee', 'beam', 'projectile', 'boomerang', 'dash', 'cone', 'homing', 'bounce',
                    'charge', 'spin', 'quake', 'shove', 'punch', 'cross', 'scissor', 'leap', 'tremor', 'wave'];
  function needsTarget(m, pl) { return TARGETED.includes(m.kind) && !(pl && pl.manualAim && FREE_AIM.includes(m.kind)); }
  function reach(m) {
    if (m.kind === 'melee' || m.kind === 'scissor') return m.radius + 30;
    if (m.kind === 'punch') return m.radius + 25;
    if (m.kind === 'beam') return m.radius + 20;
    if (m.kind === 'boomerang') return m.radius + 40;
    if (m.kind === 'chain') return 280;
    if (m.kind === 'meteor' || m.kind === 'storm') return 360;
    if (m.kind === 'dash' || m.kind === 'chainjump') return m.radius + 60;
    if (m.kind === 'leap') return (m.range || 190) + m.radius;
    if (m.kind === 'cone') return m.speed * m.life + 30;
    if (m.kind === 'spin' || m.kind === 'shove' || m.kind === 'charge' || m.kind === 'tremor' || m.kind === 'wave') return m.radius + 25;
    if (m.kind === 'explode') return m.radius * 0.9;
    if (m.kind === 'quake') return (m.count | 0) * QSTEP + m.radius;
    if (m.kind === 'vortex' || m.kind === 'stun' || m.kind === 'cross') return 300;
    return 520;
  }

  const _resEn = [];
  const _resPr = [];

  function dropAt(arr, i) {
    const last = arr.pop();
    if (i < arr.length) arr[i] = last;
  }

  function capFields(kind, owner, max) {
    let n = 0;
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      if (!f.gone && f.kind === kind && f.owner === owner) n++;
    }
    let extra = n - max;
    for (let i = 0; i < fields.length && extra > 0; i++) {
      const f = fields[i];
      if (!f.gone && f.kind === kind && f.owner === owner) { f.gone = true; extra--; }
    }
  }

  /** Tabla de tipos × clima para un ataque de tipo `type` contra `e`. */
  function typeK(type, e) { return G.Types.mult(type, e.types) * G.Weather.mult(type); }

  function fireProjectiles(pl, m) {
    const col = G.U.TYPE_COLOR[m.type];
    const vis = G.VFX.forMove(m);
    const n = Math.max(1, m.count | 0);
    const spread = m.spread || 0;
    const dmg = m.dmg * pl.atkFor(m);
    const burn = m.burn || 0, poison = m.poison || 0, slow = m.slow || 0, knock = m.knock || 0;
    const bounce = m.bounce | 0, drain = m.drain || 0, pierce = m.pierce | 0, homing = m.homing || 0;
    const stun = m.stun || 0, critBonus = m.critBonus || 0, leavesPatch = !!m.leavesPatch, blastR = m.blastR || 0;
    for (let i = 0; i < n; i++) {
      const off = n === 1 ? 0 : (i / (n - 1) - 0.5) * spread * n;
      const a = pl.aim + off + G.U.rand(-0.03, 0.03);
      const ca = Math.cos(a), sa = Math.sin(a);
      G.Projectiles.spawn({
        x: pl.x + ca * 3, y: pl.y + sa * 3,
        vx: ca * m.speed, vy: sa * m.speed,
        dmg, r: m.size, life: m.life,
        pierce, color: col, homing,
        hits: new Set(), vis, ghost, owner: pl,
        burn, poison, slow, knock, mtype: m.type, mcat: m.cat, src: m, bounce, drain,
        stun, critBonus, leavesPatch, blastR
      });
    }
    G.FX.spark(pl.x + Math.cos(pl.aim) * pl.r, pl.y - G.LIFT + Math.sin(pl.aim) * pl.r,
               col, Math.cos(pl.aim), Math.sin(pl.aim), 3);
  }

  function nova(pl, m) {
    const col = G.U.TYPE_COLOR[m.type];
    const vis = G.VFX.forMove(m);
    const n = Math.max(3, m.count | 0);
    const dmg = m.dmg * pl.atkFor(m);
    const burn = m.burn || 0, poison = m.poison || 0, slow = m.slow || 0, knock = m.knock || 0;
    const bounce = m.bounce | 0, drain = m.drain || 0, pierce = m.pierce | 0, homing = m.homing || 0;
    const leavesPatch = !!m.leavesPatch;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832 + G.U.rand(-0.06, 0.06);
      const ca = Math.cos(a), sa = Math.sin(a);
      G.Projectiles.spawn({
        x: pl.x + ca * 3, y: pl.y + sa * 3,
        vx: ca * m.speed, vy: sa * m.speed,
        dmg, r: m.size, life: m.life,
        pierce, color: col, homing,
        hits: new Set(), vis, ghost, owner: pl,
        burn, poison, slow, knock, mtype: m.type, mcat: m.cat, src: m, bounce, drain, leavesPatch
      });
    }
    G.FX.ring(pl.x, pl.y, pl.r, pl.r * 4, col, 0.3, 3);
  }

  function inArc(px, py, x, y, aim, half) {
    const a = Math.atan2(y - py, x - px);
    return Math.abs(((a - aim + Math.PI * 3) % 6.2832) - Math.PI) <= half;
  }

  function melee(pl, m) {
    const col = G.U.TYPE_COLOR[m.type];
    const half = Math.min(m.arc, 6.2832) / 2;
    G.FX.slash(pl.x, pl.y - G.LIFT * 0.5, pl.aim, m.radius, m.arc, col, G.VFX.forMove(m));
    if (ghost) return;

    const dmg = m.dmg * pl.atkFor(m), knock = m.knock || 0;
    G.EnemyMgr.forCircle(pl.x, pl.y, m.radius, e => {
      if (inArc(pl.x, pl.y, e.x, e.y, pl.aim, half)) hit(pl, e, dmg, col, e.x - pl.x, e.y - pl.y, knock, m);
    });
    G.World.propsForCircle(pl.x, pl.y, m.radius, p => {
      if (inArc(pl.x, pl.y, p.x, p.y, pl.aim, half)) G.World.damageProp(p, dmg, col);
    });
  }

  function beam(pl, m) {
    const col = G.U.TYPE_COLOR[m.type];
    const w = m.width;
    const ca = Math.cos(pl.aim), sa = Math.sin(pl.aim);

    // El rayo se corta en la primera pared.
    let len = m.radius;
    for (let d = 8; d < m.radius; d += 8) {
      if (G.World.isWall(pl.x + ca * d, pl.y + sa * d)) { len = d; break; }
    }
    G.FX.beam(pl.x, pl.y - G.LIFT, pl.aim, len, w, col, G.VFX.forMove(m));
    if (ghost) return;
    G.Camera.kick(0.08);

    const mx = pl.x + ca * len / 2, my = pl.y + sa * len / 2;
    const halfW = w / 2;
    const onBeam = (x, y, r) => {
      const px = x - pl.x, py = y - pl.y;
      const along = px * ca + py * sa;
      if (along < -r || along > len + r) return false;
      return Math.abs(-px * sa + py * ca) <= halfW + r;
    };
    const dmg = m.dmg * pl.atkFor(m);
    G.EnemyMgr.forCircle(mx, my, len / 2 + w, e => {
      if (onBeam(e.x, e.y, e.r)) hit(pl, e, dmg, col, ca, sa, 0, m);
    });
    G.World.propsForCircle(mx, my, len / 2 + w, p => {
      if (onBeam(p.x, p.y, p.r)) G.World.damageProp(p, dmg, col);
    });
  }

  function aura(pl, m) {
    const col = G.U.TYPE_COLOR[m.type];
    G.FX.ring(pl.x, pl.y, m.radius * 0.5, m.radius, col, 0.28, 2);
    const vis = G.VFX.forMove(m);
    if (vis.aura) {
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * 6.2832, r = m.radius * G.U.rand(0.45, 1);
        const ca = Math.cos(a), sa = Math.sin(a);
        const x = pl.x + ca * r, y = pl.y + sa * r * 0.8 - G.LIFT * 0.5;
        // Hierba Lazo tira hacia ti; veneno y sombras suben; el resto gira.
        const vx = vis.inward ? -ca * r * 2.2 : vis.rise ? G.U.rand(-10, 10) : -sa * 70;
        const vy = vis.inward ? -sa * r * 1.8 : vis.rise ? -55 : ca * 55;
        G.FX.sp(vis.aura, vis.pal, x, y, { vx, vy, life: 0.42,
          spin: G.VFX.spins(vis.aura) ? G.U.rand(-6, 6) : 0 });
      }
    }
    if (ghost) return;
    let healed = 0;
    const dmg = m.dmg * pl.atkFor(m), drain = m.drain || 0;
    G.EnemyMgr.forCircle(pl.x, pl.y, m.radius, e => {
      hit(pl, e, dmg, col, e.x - pl.x, e.y - pl.y, 0, m);
      if (drain) healed += drain;
    });
    G.World.propsForCircle(pl.x, pl.y, m.radius, p => G.World.damageProp(p, dmg, col));
    if (healed > 0) pl.heal(Math.min(healed, 6));
  }

  function buff(pl, m) {
    pl.addBuff(m.stat, m.amount, m.dur, m.stacks | 0);
    const col = G.U.TYPE_COLOR[m.type];
    G.FX.ring(pl.x, pl.y, pl.r * 2.4, pl.r * 1.1, col, 0.35, 2.5);
    const vis = G.VFX.forMove(m);
    for (let i = 0; i < 3; i++) {
      G.FX.sp(vis.buff || 'arrow', vis.pal, pl.x + G.U.rand(-pl.r * 1.4, pl.r * 1.4),
              pl.y - G.U.rand(0, pl.bodyH * 0.8), { vy: -70, life: 0.6 });
    }
  }

  // ---------------- familias nuevas (2026-10-10) ----------------

  /** Bumerán: sale hacia el enemigo, se para y vuelve a ti golpeando a la ida y a la vuelta. */
  function boomerang(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const n = Math.max(1, m.count | 0), spread = m.spread || 0.5;
    const out = m.radius / m.speed;                       // segundos de ida
    const dmg = m.dmg * pl.atkFor(m);
    const burn = m.burn || 0, poison = m.poison || 0, slow = m.slow || 0, knock = m.knock || 0;
    const bounce = m.bounce | 0, drain = m.drain || 0;
    for (let i = 0; i < n; i++) {
      const a = pl.aim + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread * Math.min(n, 3));
      G.Projectiles.spawn({
        x: pl.x, y: pl.y, vx: Math.cos(a) * m.speed, vy: Math.sin(a) * m.speed,
        dmg, r: m.size, life: out * 4 + 1.5, pierce: 999, color: col,
        hits: new Set(), vis, ghost, owner: pl, boom: out, bsp: m.speed * 1.1,
        burn, poison, slow, knock, mtype: m.type, mcat: m.cat, src: m, bounce, drain
      });
    }
  }

  /** Cadena: golpea a un enemigo y salta a los siguientes más cercanos (cada salto, algo menos). */
  function chain(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    let cur = pl.target && !pl.target.dead && pl.target.hurt ? pl.target : G.EnemyMgr.nearestIn(pl.x, pl.y, reach(m));
    if (!cur) return;
    let fx = pl.x, fy = pl.y - G.LIFT, k = 1;
    const done = new Set();
    const n = Math.max(1, m.count | 0);
    const baseDmg = m.dmg * pl.atkFor(m);
    for (let i = 0; i < n && cur; i++) {
      done.add(cur.id);
      const tx = cur.x, ty = cur.y - cur.bodyH * 0.5;
      G.FX.beam(fx, fy, Math.atan2(ty - fy, tx - fx), Math.hypot(tx - fx, ty - fy), 10, col, vis);
      if (!ghost) {
        // Infortunio: más daño a quien ya sufre un estado.
        // (Una copia del anfitrión no lleva los estados: vienen en net.st.)
        const hex = m.hex && (cur.burn > 0 || cur.poison > 0 || cur.slow > 0 || (cur.net && cur.net.st & 11)) ? m.hex : 1;
        hit(pl, cur, baseDmg * k * hex, col, tx - fx, ty - fy, 0, m);
      }
      k *= 0.85;
      fx = tx; fy = ty;
      let best = null, bd = m.radius * m.radius;
      const cx = cur.x, cy = cur.y;
      G.EnemyMgr.forCircle(cx, cy, m.radius, e => {
        if (done.has(e.id)) return;
        const d = G.U.dist2(cx, cy, e.x, e.y);
        if (d < bd) { bd = d; best = e; }
      });
      cur = best;
    }
    if (!ghost) G.Camera.kick(0.05);
  }

  /** Minas: se quedan en el suelo y estallan cuando un enemigo las pisa. */
  function mines(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const n = Math.max(1, m.count | 0), dmg = m.dmg * pl.atkFor(m);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, d = n === 1 ? 0 : G.U.rand(18, 46);
      fields.push({ kind: 'mine', owner: pl, ghost, m, col, vis, x: pl.x + Math.cos(a) * d, y: pl.y + Math.sin(a) * d * 0.8,
                    t: 0, arm: 0.35, life: m.dur || 7, r: m.radius, dmg });
    }
    // Como mucho unas pocas por jugador: las más viejas se van.
    capFields('mine', pl, 4 + n * 2);
  }

  /** Meteoros: caen del cielo sobre enemigos cercanos (la sombra avisa dónde). */
  function meteors(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const n = Math.max(1, m.count | 0);
    const near = G.EnemyMgr.queryCircle(pl.x, pl.y, reach(m)).filter(e => !e.dead);
    G.U.shuffle ? G.U.shuffle(near) : near.sort(() => Math.random() - 0.5);
    for (let i = 0; i < n; i++) {
      const e = near[i];
      const x = e ? e.x + G.U.rand(-8, 8) : pl.x + G.U.rand(-140, 140);
      const y = e ? e.y + G.U.rand(-6, 6) : pl.y + G.U.rand(-110, 110);
      fields.push({ kind: 'meteor', owner: pl, ghost, m, col, vis, x, y, t: -i * 0.09, fall: 0.5, r: m.radius, dmg: m.dmg * pl.atkFor(m) });
    }
  }

  /** Torreta: deja algo en el suelo que dispara solo un rato. */
  function turret(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const a = pl.aim + Math.PI + G.U.rand(-0.6, 0.6);
    fields.push({ kind: 'turret', owner: pl, ghost, m, col, vis, x: pl.x + Math.cos(a) * 26, y: pl.y + Math.sin(a) * 20,
                  t: 0, life: m.dur || 6, shotT: 0.3, dmg: m.dmg * pl.atkFor(m) });
    const mine = fields.filter(f => f.kind === 'turret' && f.owner === pl && !f.gone);
    for (const f of mine.slice(0, Math.max(0, mine.length - Math.max(1, m.count | 0)))) f.gone = true;
    G.FX.ring(pl.x, pl.y, 4, 30, col, 0.3, 2);
  }

  /** Embestida: cruzas como un rayo hacia el enemigo y golpeas a todo lo del camino. */
  function dash(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const ca = Math.cos(pl.aim), sa = Math.sin(pl.aim);
    const sx = pl.x, sy = pl.y;
    let len = 0;
    for (let d = 8; d <= m.radius; d += 8) {
      if (!G.World.isFree(sx + ca * d, sy + sa * d, pl.r * 0.8, true)) break;
      len = d;
    }
    // Estela: varias copias del golpe a lo largo del recorrido.
    for (let d = 0; d <= len; d += 22) G.FX.sp(vis.proj || 'streak', vis.pal, sx + ca * d, sy + sa * d - G.LIFT * 0.6, { life: 0.22, angle: pl.aim });
    G.FX.slash(sx + ca * len, sy + sa * len - G.LIFT * 0.5, pl.aim, 34, 2.2, col, vis);
    if (ghost) return;
    pl.x = sx + ca * len; pl.y = sy + sa * len;
    G.World.collide(pl);
    pl.invuln = Math.max(pl.invuln || 0, 0.3);
    const w = m.width || 34;
    const mx = sx + ca * len / 2, my = sy + sa * len / 2;
    const dmg = m.dmg * pl.atkFor(m), knock = m.knock || 0, px = pl.x, py = pl.y;
    G.EnemyMgr.forCircle(mx, my, len / 2 + w, e => {
      if (segDist2(sx, sy, px, py, e.x, e.y) <= (w / 2 + e.r) ** 2) hit(pl, e, dmg, col, ca, sa, knock, m);
    });
    G.World.propsForCircle(mx, my, len / 2 + w, p => {
      if (segDist2(sx, sy, px, py, p.x, p.y) <= (w / 2 + p.r) ** 2) G.World.damageProp(p, dmg, col);
    });
    G.Camera.kick(0.12);
  }

  /** Rastro: vas dejando charcos que dañan a lo que pasa por encima. */
  function trailPatch(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    // Parado no deja uno nuevo encima del anterior (sólo de vez en cuando).
    const last = pl.lastPatch;
    if (last && G.U.dist2(last.x, last.y, pl.x, pl.y) < (m.radius * 0.9) ** 2 && last.t < 1) return;
    const f = { kind: 'patch', owner: pl, ghost, m, col, vis, x: pl.x, y: pl.y, t: 0, life: m.dur || 3, r: m.radius,
                tick: 0, dmg: m.dmg * pl.atkFor(m) };
    fields.push(f);
    pl.lastPatch = f;
    capFields('patch', pl, 18);
  }

  /** Abanico corto: muchos disparos rápidos que no llegan lejos (aliento, chorro...). */
  function cone(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const n = Math.max(2, m.count | 0), arc = m.arc || 0.9;
    const dmg = m.dmg * pl.atkFor(m);
    const burn = m.burn || 0, poison = m.poison || 0, slow = m.slow || 0, knock = m.knock || 0;
    const bounce = m.bounce | 0, drain = m.drain || 0, pierce = m.pierce | 0;
    for (let i = 0; i < n; i++) {
      const a = pl.aim + (i / (n - 1) - 0.5) * arc + G.U.rand(-0.05, 0.05);
      const ca = Math.cos(a), sa = Math.sin(a), sp = m.speed * G.U.rand(0.85, 1.1);
      G.Projectiles.spawn({
        x: pl.x + ca * 4, y: pl.y + sa * 4, vx: ca * sp, vy: sa * sp,
        dmg, r: m.size, life: m.life * G.U.rand(0.85, 1.05), pierce, color: col,
        hits: new Set(), vis, ghost, owner: pl,
        burn, poison, slow, knock, mtype: m.type, mcat: m.cat, src: m, bounce, drain
      });
    }
    G.FX.spark(pl.x + Math.cos(pl.aim) * pl.r, pl.y - G.LIFT + Math.sin(pl.aim) * pl.r, col, Math.cos(pl.aim), Math.sin(pl.aim), 5);
    if (m.omniboost && !ghost && Math.random() < m.omniboost) {
      pl.addBuff('patk', 0.12, 7, 4);
      pl.addBuff('satk', 0.12, 7, 4);
      pl.addBuff('spd', 0.08, 7, 4);
      G.FX.ring(pl.x, pl.y, pl.r * 2, pl.r, '#e8eef8', 0.35, 2.5);
      G.FX.sp('arrow', 'steel', pl.x, pl.y - pl.bodyH * 0.7, { vy: -60, life: 0.55 });
    }
  }

  // ---------------- familias nuevas (2026-10-19) ----------------

  const QSTEP = 34;             // distancia entre ondas de un terremoto

  /** El blanco de un ataque que va a un sitio (remolino, zona): el de siempre si llega; si no, el más cercano. */
  function spotFor(pl, m) {
    const t = pl.target;
    if (t && !t.dead && t.hurt && G.U.dist(pl.x, pl.y, t.x, t.y) <= reach(m)) return t;
    return G.EnemyMgr.nearestIn(pl.x, pl.y, reach(m));
  }

  /** Carga: brilla un momento y sale un rayo enorme (el de beam, con su grosor). */
  function chargeUp(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m), at = m.charge || 0.75;
    fields.push({ kind: 'charge', owner: pl, ghost, m, col, vis, x: pl.x, y: pl.y, t: 0, at });
    G.FX.ring(pl.x, pl.y - G.LIFT * 0.5, pl.r * 3.2, pl.r * 0.8, col, at, 2);
  }

  /** Giro: golpea todo alrededor `count` veces seguidas (lo hace updateFields). */
  function spin(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    fields.push({ kind: 'spin', owner: pl, ghost, m, col, vis, x: pl.x, y: pl.y, t: 0, n: Math.max(1, m.count | 0), next: 0, a: pl.aim });
  }

  /** Terremoto: una onda avanza en línea delante de ti, explosión tras explosión. */
  function quake(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    fields.push({ kind: 'quake', owner: pl, ghost, m, col, vis, x: pl.x, y: pl.y, t: 0, ca: Math.cos(pl.aim), sa: Math.sin(pl.aim),
                  i: 0, n: Math.max(1, m.count | 0), next: 0, dmg: m.dmg * pl.atkFor(m) });
    if (!ghost) G.Camera.kick(0.1);
  }

  /** Remolino: sale donde está el enemigo, los atrae al centro y les va dañando. */
  function vortex(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m), tg = spotFor(pl, m);
    const x = tg ? tg.x : pl.x + Math.cos(pl.aim) * 120, y = tg ? tg.y : pl.y + Math.sin(pl.aim) * 100;
    fields.push({ kind: 'vortex', owner: pl, ghost, m, col, vis, x, y, t: 0, life: m.dur || 2.6, r: m.radius,
                  tick: 0.15, dmg: m.dmg * pl.atkFor(m), pull: m.pull || 140 });
    G.FX.ring(x, y, m.radius, 6, col, 0.4, 3);
    // Como mucho dos a la vez por jugador.
    capFields('vortex', pl, 2);
  }

  /** Empujón: onda alrededor que daña y aparta a los enemigos (no a los jefes). */
  function shove(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    G.FX.ring(pl.x, pl.y, pl.r, m.radius, col, 0.35, 4);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2832;
      G.FX.sp(vis.proj, vis.pal, pl.x + Math.cos(a) * pl.r, pl.y + Math.sin(a) * pl.r * 0.8 - G.LIFT * 0.5,
              { vx: Math.cos(a) * m.radius * 3, vy: Math.sin(a) * m.radius * 2.4, life: 0.3, angle: a });
    }
    if (ghost) return;
    G.Camera.kick(0.1);
    const dmg = m.dmg * pl.atkFor(m), knock = m.knock || 300;
    G.EnemyMgr.forCircle(pl.x, pl.y, m.radius, e => hit(pl, e, dmg, col, e.x - pl.x, e.y - pl.y, knock, m));
    G.World.propsForCircle(pl.x, pl.y, m.radius, p => G.World.damageProp(p, dmg, col));
  }

  /** Aturdir: una zona avisa en el suelo y al momento daña y deja quietos a los que pilla. */
  function stunZone(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m), tg = spotFor(pl, m);
    if (!tg) return;
    fields.push({ kind: 'stunzone', owner: pl, ghost, m, col, vis, x: tg.x, y: tg.y, t: 0, delay: 0.45, r: m.radius, dmg: m.dmg * pl.atkFor(m) });
  }

  // ---------------- nuevas familias (176 movimientos oficiales) ----------------

  /** Puñetazo: ráfaga de golpes directos seguidos al frente (el último puede encadenar, electrocutar o congelar). */
  function punch(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    fields.push({ kind: 'punch', owner: pl, ghost, m, col, vis, x: pl.x, y: pl.y, t: 0,
                  i: 0, n: Math.max(1, m.count | 0), next: 0, dmg: m.dmg * pl.atkFor(m) });
  }

  /** Cruz: explosión en forma de + centrada en un enemigo cercano. */
  function cross(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m), tg = spotFor(pl, m);
    const x = tg ? tg.x : pl.x + Math.cos(pl.aim) * 120, y = tg ? tg.y : pl.y + Math.sin(pl.aim) * 100;
    fields.push({ kind: 'cross', owner: pl, ghost, m, col, vis, x, y, t: 0, delay: 0.25,
                  r: m.radius, w: m.width || 24, dmg: m.dmg * pl.atkFor(m) });
  }

  /** Tijera: dos tajos cruzados en X delante del Pokémon; el centro recibe ambos golpes. */
  function scissor(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const a1 = pl.aim - 0.52, a2 = pl.aim + 0.52;
    const ox = Math.cos(pl.aim) * m.radius * 0.48, oy = Math.sin(pl.aim) * m.radius * 0.48;
    const hitArm = (ang, d) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const sx = pl.x + ox - ca * m.radius * 0.5, sy = pl.y + oy - sa * m.radius * 0.5;
      const ex = pl.x + ox + ca * m.radius * 0.5, ey = pl.y + oy + sa * m.radius * 0.5;
      G.FX.slash(pl.x, pl.y - G.LIFT * 0.5, ang, m.radius, 1.05, col, vis);
      G.FX.sp(vis.proj || 'blade', vis.pal, pl.x + ox, pl.y + oy - G.LIFT * 0.5, { angle: ang, scale: 1.5, life: 0.22 });
      if (ghost) return;
      const halfW = 18;
      G.EnemyMgr.forCircle(pl.x + ox, pl.y + oy, m.radius * 0.75, e => {
        if (segDist2(sx, sy, ex, ey, e.x, e.y) <= (halfW + e.r) ** 2) hit(pl, e, d, col, ox, oy, m.knock || 40, m);
      });
      G.World.propsForCircle(pl.x + ox, pl.y + oy, m.radius * 0.75, p => {
        if (segDist2(sx, sy, ex, ey, p.x, p.y) <= (halfW + p.r) ** 2) G.World.damageProp(p, d, col);
      });
    };
    const d = m.dmg * pl.atkFor(m);
    hitArm(a1, d);
    hitArm(a2, d);
  }

  /** Salto: saltas sobre el enemigo y provocas una onda de choque al caer. */
  function leap(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m), tg = spotFor(pl, m);
    const maxR = m.range || 190;
    const ang = tg ? Math.atan2(tg.y - pl.y, tg.x - pl.x) : pl.aim;
    const dist = tg ? Math.min(maxR, G.U.dist(pl.x, pl.y, tg.x, tg.y)) : maxR * 0.75;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const sx = pl.x, sy = pl.y;
    let len = 0;
    for (let d = 8; d <= dist; d += 8) {
      if (!G.World.isFree(sx + ca * d, sy + sa * d, pl.r * 0.8, true)) break;
      len = d;
    }
    const tx = sx + ca * len, ty = sy + sa * len;
    for (let k = 0; k <= 4; k++) {
      const u = k / 4;
      G.FX.sp(vis.proj || 'wind', vis.pal, G.U.lerp(sx, tx, u), G.U.lerp(sy, ty, u) - G.LIFT * (1 + Math.sin(u * Math.PI) * 1.4), { life: 0.28, angle: ang });
    }
    G.FX.ring(tx, ty, 6, m.radius, col, 0.35, 4);
    G.FX.burst(tx, ty - 6, col, 14, 170);
    if (ghost) return;
    pl.x = tx; pl.y = ty;
    G.World.collide(pl);
    pl.invuln = Math.max(pl.invuln || 0, 0.35);
    const mul = m.noItemMul && (!pl.items || pl.items.length === 0) ? m.noItemMul : 1;
    const dmg = m.dmg * pl.atkFor(m) * mul, knock = m.knock || 70;
    G.EnemyMgr.forCircle(tx, ty, m.radius, e => hit(pl, e, dmg, col, e.x - tx, e.y - ty, knock, m));
    G.World.propsForCircle(tx, ty, m.radius, p => G.World.damageProp(p, dmg, col));
    G.Camera.kick(0.14);
  }

  /** Temblor: onda sísmica circular que se expande desde el jugador golpeando todo a su paso. */
  function tremor(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    fields.push({ kind: 'tremor', owner: pl, ghost, m, col, vis, x: pl.x, y: pl.y, t: 0, dur: 0.4,
                  r0: 14, r1: m.radius, hits: new Set(), dmg: m.dmg * pl.atkFor(m) });
    if (!ghost) G.Camera.kick(0.14);
  }

  /** Tormenta: rayos del cielo caen sobre enemigos al azar visibles en pantalla. */
  function storm(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const n = Math.max(1, m.count | 0);
    const near = G.EnemyMgr.queryCircle(pl.x, pl.y, reach(m)).filter(e => !e.dead);
    G.U.shuffle ? G.U.shuffle(near) : near.sort(() => Math.random() - 0.5);
    const dmg = m.dmg * pl.atkFor(m);
    for (let i = 0; i < n; i++) {
      const e = near[i % Math.max(1, near.length)];
      const x = e ? e.x + G.U.rand(-10, 10) : pl.x + G.U.rand(-180, 180);
      const y = e ? e.y + G.U.rand(-8, 8) : pl.y + G.U.rand(-140, 140);
      fields.push({ kind: 'storm', owner: pl, ghost, m, col, vis, x, y, t: -i * 0.08, delay: 0.26, r: m.radius, dmg });
    }
  }

  /** Onda: ola ancha que avanza barriendo y arrastrando a los enemigos. */
  function wave(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const sp = m.speed || 260, rad = m.radius || 340;
    fields.push({ kind: 'wave', owner: pl, ghost, m, col, vis, x: pl.x, y: pl.y,
                  ca: Math.cos(pl.aim), sa: Math.sin(pl.aim), sp, w: m.width || 64,
                  t: 0, life: rad / sp, hitLog: new Map(), dmg: m.dmg * pl.atkFor(m) });
  }

  /** Saltos en cadena: saltas rapidísimo de enemigo en enemigo sin que te puedan tocar. */
  function chainJump(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    fields.push({ kind: 'chainjump', owner: pl, ghost, m, col, vis, i: 0, n: Math.max(1, m.count | 0),
                  next: 0, done: new Set(), dmg: m.dmg * pl.atkFor(m) });
  }

  /** Explosión: enorme estallido alrededor; cuesta un cuarto de la vida restante (nunca deja KO). */
  function explode(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    if (!ghost && pl.hp > 1) {
      const cost = Math.floor((pl.hp - 1) * 0.25);
      if (cost > 0) {
        pl.hp -= cost;
        G.FX.dmgText(pl.x, pl.y - pl.bodyH - 6, '-' + cost, '#ff9a3d');
      }
    }
    G.FX.ring(pl.x, pl.y, 10, m.radius, col, 0.42, 6);
    G.FX.ring(pl.x, pl.y, 4, m.radius * 0.65, '#fff3a8', 0.3, 4);
    G.FX.burst(pl.x, pl.y - G.LIFT * 0.5, col, 24, 240);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.2832;
      G.FX.sp(vis.proj || 'fire', vis.pal, pl.x, pl.y - G.LIFT * 0.5,
              { vx: Math.cos(a) * m.radius * 2.4, vy: Math.sin(a) * m.radius * 2.0, life: 0.38, angle: a, scale: 1.5 });
    }
    if (ghost) return;
    G.Audio.sfx('break');
    G.Camera.kick(0.32);
    const dmg = m.dmg * pl.atkFor(m), knock = m.knock || 220;
    G.EnemyMgr.forCircle(pl.x, pl.y, m.radius, e => hit(pl, e, dmg, col, e.x - pl.x, e.y - pl.y, knock, m));
    G.World.propsForCircle(pl.x, pl.y, m.radius, p => G.World.damageProp(p, dmg, col));
  }

  /** Protección: escudo temporal que te vuelve intocable. */
  function protect(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const dur = m.dur || 1.5;
    pl.protectT = Math.max(pl.protectT || 0, dur);
    pl.invuln = Math.max(pl.invuln || 0, dur);
    G.FX.ring(pl.x, pl.y, 6, pl.r * 3.2, col, 0.35, 3);
    G.FX.sp(vis.buff || 'shield', vis.pal, pl.x, pl.y - pl.bodyH * 0.6, { vy: -24, life: 0.5, scale: 1.4 });
  }

  /** Señuelo (Doble Equipo): deja una copia que atrae a los enemigos cercanos. */
  function decoy(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    const anim = G.Sprites && G.Sprites.Animator ? new G.Sprites.Animator(pl.dex, pl.scale, pl.shiny) : null;
    if (anim) anim.dir = pl.anim ? pl.anim.dir : 0;
    fields.push({ kind: 'decoy', owner: pl, ghost, m, col, vis, x: pl.x, y: pl.y, t: 0, life: m.dur || 5, anim });
    capFields('decoy', pl, 2);
    G.FX.ring(pl.x, pl.y, 4, 28, col, 0.3, 2);
  }

  /** Descanso: te cura mucho pero te deja dormido un momento. */
  function rest(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    pl.heal(pl.maxHp * 0.45);
    pl.sleepT = Math.max(pl.sleepT || 0, m.dur || 2.0);
    G.FX.ring(pl.x, pl.y, 6, pl.r * 3, col, 0.4, 3);
    for (let i = 0; i < 3; i++) G.FX.sp(vis.buff || 'heart', vis.pal, pl.x + G.U.rand(-12, 12), pl.y - pl.bodyH * 0.7, { vy: -45, life: 0.6 });
  }

  /** Pantalla (Reflejo / Pantalla Luz): reduce un 35 % el daño físico o especial recibido. */
  function screen(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    if (pl.screens && m.screen) pl.screens[m.screen] = Math.max(pl.screens[m.screen] || 0, m.dur || 10);
    G.FX.ring(pl.x, pl.y, pl.r * 2.4, pl.r * 1.1, col, 0.35, 2.5);
    for (let i = 0; i < 2; i++) G.FX.sp(vis.buff || 'shield', vis.pal, pl.x + (i ? 10 : -10), pl.y - pl.bodyH * 0.5, { vy: -35, life: 0.55 });
  }

  /** Clima (Día Soleado / Danza Lluvia / Tormenta Arena): invoca ese clima un rato. */
  function weatherMove(pl, m) {
    const col = G.U.TYPE_COLOR[m.type], vis = G.VFX.forMove(m);
    if (!ghost && (!G.Coop.active || G.Coop.isHost) && G.Weather && G.Weather.debugStart) {
      G.Weather.debugStart(m.weather, m.dur || 22);
    }
    G.FX.ring(pl.x, pl.y, 8, 90, col, 0.45, 3);
    for (let i = 0; i < 4; i++) {
      G.FX.sp(vis.buff || 'star', vis.pal, pl.x + G.U.rand(-24, 24), pl.y - pl.bodyH * 0.6, { vy: -60, life: 0.6 });
    }
  }

  function nearestDecoy(x, y, maxDist) {
    let best = null, bd = maxDist * maxDist;
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      if (f.gone || f.kind !== 'decoy') continue;
      const d = G.U.dist2(x, y, f.x, f.y);
      if (d < bd) { bd = d; best = f; }
    }
    return best ? { x: best.x, y: best.y, dead: false, r: 12, bodyH: 20, _vx: 0, _vy: 0 } : null;
  }

  /** Rebote: el proyectil sale hacia el enemigo más cercano que aún no ha tocado. → true si rebota. */
  function rebound(p, from) {
    if (!(p.bounce > 0)) return false;
    let best = null, bd = 220 * 220;
    const fx = from.x, fy = from.y, hits = p.hits;
    G.EnemyMgr.forCircle(fx, fy, 220, e => {
      if (e.dead || hits.has(e.id)) return;
      const d = G.U.dist2(fx, fy, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    });
    if (!best) return false;
    p.bounce--;
    const sp = Math.hypot(p.vx, p.vy) || 300;
    const lx = best.x - fx, ly = best.y - fy, l = Math.hypot(lx, ly) || 1;
    const nx = lx / l, ny = ly / l;
    p.vx = nx * sp; p.vy = ny * sp; p.x = fx; p.y = fy;
    p.t = Math.max(0, p.t - 0.5);                   // un poco más de vida para llegar
    G.FX.ring(fx, fy, 4, 22, p.color, 0.18, 2);
    if (Math.random() < 0.6) G.FX.spark(fx, fy - G.LIFT, p.color, nx, ny, 3);
    return true;
  }

  /** Cada fotograma de los campos nuevos (los llama updateFields). → true si hay que quitarlo. */
  function tickNewField(f, dt) {
    const pl = f.owner, m = f.m;
    if (f.kind === 'charge') {
      f.x = pl.x; f.y = pl.y;
      // La energía se junta en ti mientras carga.
      if (Math.random() < dt * 30 && G.Camera.sees(f.x, f.y, 40)) {
        const a = Math.random() * 6.2832, r = G.U.rand(30, 60);
        G.FX.sp(f.vis.proj, f.vis.pal, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.8 - G.LIFT,
                { vx: -Math.cos(a) * r * 3, vy: -Math.sin(a) * r * 2.4, life: 0.3 });
      }
      if (f.t < f.at) return false;
      if (pl.dead) return true;
      const g = ghost; ghost = f.ghost;
      try { beam(pl, m); } finally { ghost = g; }
      if (!f.ghost) G.Camera.kick(0.25);
      return true;
    }
    if (f.kind === 'spin') {
      f.next -= dt;
      if (f.next > 0) return false;
      f.next = 0.13;
      G.FX.slash(pl.x, pl.y - G.LIFT * 0.5, f.a, m.radius, 3.6, f.col, f.vis);
      f.a += 2.2;
      if (!f.ghost && !pl.dead) {
        const d = m.dmg * pl.atkFor(m);
        G.EnemyMgr.forCircle(pl.x, pl.y, m.radius, e => hit(pl, e, d, f.col, e.x - pl.x, e.y - pl.y, 40, m));
        G.World.propsForCircle(pl.x, pl.y, m.radius, p => G.World.damageProp(p, d, f.col));
      }
      return --f.n <= 0;
    }
    if (f.kind === 'quake') {
      f.next -= dt;
      while (f.next <= 0 && f.i < f.n) {
        f.next += 0.07; f.i++;
        const x = f.x + f.ca * f.i * QSTEP, y = f.y + f.sa * f.i * QSTEP, r = m.radius;
        if (G.World.isWall(x, y)) { f.i = f.n; break; }
        if (G.Camera.sees(x, y, 40)) {
          G.FX.ring(x, y, 4, r, f.col, 0.3, 3);
          G.FX.burst(x, y - 4, f.col, 6, 120);
          for (let k = 0; k < 2; k++) G.FX.sp(f.vis.proj, f.vis.pal, x + G.U.rand(-r, r) * 0.5, y - 4, { vy: -G.U.rand(50, 90), vx: G.U.rand(-30, 30), life: 0.35 });
        }
        blast({ ghost: f.ghost, owner: pl, m, col: f.col, dmg: f.dmg, x, y }, r);
      }
      return f.i >= f.n;
    }
    if (f.kind === 'vortex') {
      // Atrae quien tiene los enemigos de verdad: el anfitrión, también con el
      // remolino (fantasma) de un invitado. En el invitado son copias y no se tocan.
      // Antes el fantasma no atraía y en grupo el remolino de un invitado no hacía nada.
      G.EnemyMgr.forCircle(f.x, f.y, f.r * 1.4, e => {
        if (e.dead || e.remote) return;
        const dx = f.x - e.x, dy = f.y - e.y, d = Math.hypot(dx, dy);
        if (d < 4) return;
        const k = Math.min(d, f.pull * dt * (e.boss || e.judge ? 0.25 : 1));
        e.x += dx / d * k; e.y += dy / d * k;
      });
      f.tick -= dt;
      if (f.tick <= 0) { f.tick = 0.4; blast(f, f.r); }
      if (Math.random() < dt * 16 && G.Camera.sees(f.x, f.y, 40)) {
        const a = Math.random() * 6.2832, rr = f.r * G.U.rand(0.5, 1);
        G.FX.sp(f.vis.proj, f.vis.pal, f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr * 0.6 - 4,
                { vx: -Math.sin(a) * 110 - Math.cos(a) * 60, vy: Math.cos(a) * 66 - Math.sin(a) * 36, life: 0.45,
                  spin: G.VFX.spins(f.vis.proj) ? 8 : 0 });
      }
      return false;
    }
    if (f.kind === 'stunzone') {
      if (f.t < f.delay) return false;
      G.FX.ring(f.x, f.y, 4, f.r, f.col, 0.35, 4);
      G.FX.burst(f.x, f.y - 6, f.col, 12, 160);
      if (G.Camera.sees(f.x, f.y, 40)) G.Audio.sfx('break');
      if (!f.ghost) {
        const stunDur = m.stun || 1;
        G.EnemyMgr.forCircle(f.x, f.y, f.r, e => {
          hit(pl, e, f.dmg, f.col, e.x - f.x, e.y - f.y, 0, m);
          if (!e.dead) e.applyStun(stunDur * (e.boss || e.judge ? 0.35 : 1));
        });
        G.World.propsForCircle(f.x, f.y, f.r, p => G.World.damageProp(p, f.dmg, f.col));
      }
      return true;
    }
    if (f.kind === 'punch') {
      f.next -= dt;
      if (f.next > 0) return false;
      if (pl.dead) return true;
      f.next = 0.11;
      const a = pl.aim + ((f.i % 2) ? 0.14 : -0.14), ca = Math.cos(a), sa = Math.sin(a);
      const px = pl.x + ca * 20, py = pl.y + sa * 20;
      G.FX.sp('fist', f.vis.pal, px, py - G.LIFT * 0.5, { angle: a, scale: 1.5, life: 0.16, frameRate: 12 });
      G.FX.slash(pl.x, pl.y - G.LIFT * 0.5, a, m.radius, m.arc || 1.5, f.col, f.vis);
      const last = f.i === f.n - 1;
      if (!f.ghost) {
        const half = Math.min(m.arc || 1.5, 6.2832) / 2, knock = m.knock || 40;
        let lastHit = null, healed = 0;
        G.EnemyMgr.forCircle(pl.x, pl.y, m.radius, e => {
          if (!inArc(pl.x, pl.y, e.x, e.y, a, half)) return;
          hit(pl, e, f.dmg, f.col, e.x - pl.x, e.y - pl.y, knock, m);
          lastHit = e;
          if (m.drain) healed += m.drain;
          if (last && m.stunLast && !e.dead) e.applyStun(m.stunLast * (e.boss || e.judge ? 0.35 : 1));
        });
        G.World.propsForCircle(pl.x, pl.y, m.radius, p => {
          if (inArc(pl.x, pl.y, p.x, p.y, a, half)) G.World.damageProp(p, f.dmg, f.col);
        });
        if (healed > 0) pl.heal(Math.min(healed, 6));
        if (last && m.chainLast && lastHit) {
          let cur = lastHit, fx = cur.x, fy = cur.y - cur.bodyH * 0.5;
          const done = new Set([cur.id]);
          for (let j = 0; j < m.chainLast && cur; j++) {
            let best = null, bd = 130 * 130;
            G.EnemyMgr.forCircle(cur.x, cur.y, 130, e => {
              if (done.has(e.id)) return;
              const d = G.U.dist2(cur.x, cur.y, e.x, e.y);
              if (d < bd) { bd = d; best = e; }
            });
            if (!best) break;
            done.add(best.id);
            const tx = best.x, ty = best.y - best.bodyH * 0.5;
            G.FX.beam(fx, fy, Math.atan2(ty - fy, tx - fx), Math.hypot(tx - fx, ty - fy), 10, f.col, { pal: f.vis.pal, beam: 'lightning' });
            hit(pl, best, f.dmg * 0.85, f.col, tx - fx, ty - fy, 0, m);
            fx = tx; fy = ty; cur = best;
          }
        }
        if (last && m.shockLast) {
          const sx = lastHit ? lastHit.x : px, sy = lastHit ? lastHit.y : py;
          G.FX.ring(sx, sy, 6, m.shockLast, f.col, 0.3, 3);
          G.FX.burst(sx, sy - 6, f.col, 10, 150);
          G.EnemyMgr.forCircle(sx, sy, m.shockLast, e => hit(pl, e, f.dmg * 0.85, f.col, e.x - sx, e.y - sy, 30, m));
        }
      }
      f.i++;
      return f.i >= f.n;
    }
    if (f.kind === 'cross') {
      if (f.t < f.delay) return false;
      const r = f.r, halfW = f.w / 2;
      for (let k = 0; k < 4; k++) {
        const a = k * (Math.PI / 2);
        G.FX.beam(f.x, f.y - G.LIFT * 0.5, a, r, f.w, f.col, f.vis);
      }
      G.FX.burst(f.x, f.y - 6, f.col, 14, 170);
      if (G.Camera.sees(f.x, f.y, 60)) { G.Audio.sfx('break'); G.Camera.kick(0.12); }
      if (!f.ghost) {
        const onArm = (x, y, er) => {
          const dx = Math.abs(x - f.x), dy = Math.abs(y - f.y);
          return (dx <= r + er && dy <= halfW + er) || (dy <= r + er && dx <= halfW + er);
        };
        G.EnemyMgr.forCircle(f.x, f.y, r + halfW, e => {
          if (onArm(e.x, e.y, e.r)) hit(pl, e, f.dmg, f.col, e.x - f.x, e.y - f.y, m.knock || 0, m);
        });
        G.World.propsForCircle(f.x, f.y, r + halfW, p => {
          if (onArm(p.x, p.y, p.r)) G.World.damageProp(p, f.dmg, f.col);
        });
      }
      return true;
    }
    if (f.kind === 'tremor') {
      const k = Math.min(1, f.t / f.dur);
      const rad = G.U.lerp(f.r0, f.r1, k);
      if (Math.random() < dt * 28 && G.Camera.sees(f.x, f.y, rad + 20)) {
        const a = Math.random() * 6.2832;
        G.FX.sp(f.vis.proj, f.vis.pal, f.x + Math.cos(a) * rad, f.y + Math.sin(a) * rad * 0.65 - 4, { vy: -45, life: 0.3 });
      }
      if (!f.ghost) {
        G.EnemyMgr.forCircle(f.x, f.y, rad, e => {
          if (f.hits.has(e.id)) return;
          f.hits.add(e.id);
          hit(pl, e, f.dmg, f.col, e.x - f.x, e.y - f.y, m.knock || 60, m);
        });
        G.World.propsForCircle(f.x, f.y, rad, p => {
          if (f.hits.has('p' + p.id)) return;
          f.hits.add('p' + p.id);
          G.World.damageProp(p, f.dmg, f.col);
        });
      }
      return f.t >= f.dur;
    }
    if (f.kind === 'storm') {
      if (f.t < f.delay) return false;
      G.FX.beam(f.x, f.y - 210, Math.PI / 2, 210, 24, f.col, f.vis);
      G.FX.ring(f.x, f.y, 4, f.r, f.col, 0.35, 4);
      G.FX.burst(f.x, f.y - 6, f.col, 12, 160);
      if (G.Camera.sees(f.x, f.y, 60)) { G.Audio.sfx('break'); G.Camera.kick(0.08); }
      blast(f, f.r);
      return true;
    }
    if (f.kind === 'wave') {
      f.x += f.ca * f.sp * dt;
      f.y += f.sa * f.sp * dt;
      if (G.World.isWall(f.x, f.y)) return true;
      if (Math.random() < dt * 24 && G.Camera.sees(f.x, f.y, f.w)) {
        const px = -f.sa, py = f.ca, off = G.U.rand(-f.w * 0.45, f.w * 0.45);
        G.FX.sp(f.vis.proj || 'wave', f.vis.pal, f.x + px * off, f.y + py * off - G.LIFT * 0.4,
                { angle: Math.atan2(f.sa, f.ca), vx: f.ca * 40, vy: f.sa * 40, life: 0.25 });
      }
      if (!f.ghost) {
        const nowS = performance.now() / 1000, halfW = f.w / 2;
        G.EnemyMgr.forCircle(f.x, f.y, halfW + 14, e => {
          const last = f.hitLog.get(e.id) || -99;
          if (nowS - last < 0.28) return;
          f.hitLog.set(e.id, nowS);
          hit(pl, e, f.dmg, f.col, f.ca, f.sa, m.knock || 180, m);
        });
        G.World.propsForCircle(f.x, f.y, halfW, p => {
          const k = 'p' + p.id;
          if (f.hitLog.has(k)) return;
          f.hitLog.set(k, 1);
          G.World.damageProp(p, f.dmg, f.col);
        });
      }
      return f.t >= f.life;
    }
    if (f.kind === 'chainjump') {
      f.next -= dt;
      if (f.next > 0) return false;
      if (pl.dead) return true;
      f.next = 0.07;
      let best = null, bd = m.radius * m.radius;
      G.EnemyMgr.forCircle(pl.x, pl.y, m.radius, e => {
        if (f.done.has(e.id)) return;
        const d = G.U.dist2(pl.x, pl.y, e.x, e.y);
        if (d < bd) { bd = d; best = e; }
      });
      if (!best) return true;
      f.done.add(best.id);
      const sx = pl.x, sy = pl.y, ang = Math.atan2(best.y - sy, best.x - sx);
      if (!f.ghost) {
        const dist = Math.hypot(best.x - sx, best.y - sy), ca = Math.cos(ang), sa = Math.sin(ang);
        let len = 0;
        for (let d = 8; d <= dist; d += 8) {
          if (!G.World.isFree(sx + ca * d, sy + sa * d, pl.r * 0.8, true)) break;
          len = d;
        }
        pl.x = sx + ca * len; pl.y = sy + sa * len;
        G.World.collide(pl);
        pl.invuln = Math.max(pl.invuln || 0, 0.25);
        hit(pl, best, f.dmg, f.col, best.x - sx, best.y - sy, 30, m);
      }
      G.FX.sp(f.vis.proj || 'streak', f.vis.pal, (sx + best.x) * 0.5, (sy + best.y) * 0.5 - G.LIFT * 0.5, { angle: ang, life: 0.2, scale: 1.3 });
      G.FX.sp('impact', f.vis.pal, best.x, best.y - best.bodyH * 0.5, { life: 0.16, scale: 1.3 });
      f.i++;
      return f.i >= f.n;
    }
    if (f.kind === 'decoy') {
      if (f.anim) f.anim.update(dt);
      return false;
    }
    return false;
  }

  /** Daño de un campo (mina, meteoro, charco) a todo lo que hay en su círculo. */
  function blast(f, r, k = 1) {
    if (f.ghost) return;
    const pl = f.owner, m = f.m, dmg = f.dmg * k, knock = m.knock || 0;
    G.EnemyMgr.forCircle(f.x, f.y, r, e => hit(pl, e, dmg, f.col, e.x - f.x, e.y - f.y, knock, m));
    G.World.propsForCircle(f.x, f.y, r, p => G.World.damageProp(p, dmg, f.col));
  }

  const NEW_FIELDS = new Set(['charge', 'spin', 'quake', 'vortex', 'stunzone', 'punch', 'cross', 'tremor', 'storm', 'wave', 'chainjump', 'decoy']);
  function updateFields(dt) {
    for (let i = fields.length - 1; i >= 0; i--) {
      const f = fields[i];
      f.t += dt;
      if (f.gone || !f.owner || (f.life && f.t >= f.life && f.kind !== 'mine')) { dropAt(fields, i); continue; }
      if (NEW_FIELDS.has(f.kind)) { if (tickNewField(f, dt)) dropAt(fields, i); continue; }
      if (f.kind === 'mine') {
        const armed = f.t >= f.arm;
        // FORK, duel : une mine fantôme de l'adversaire ignore son « double » invisible et
        // saute quand TON Pokémon marche dessus.
        const me = G.Game.player;
        const trig = armed && (G.EnemyMgr.someInCircle(f.x, f.y, 14, f.ghost ? (e => !e.pvp) : null) ||
          (f.ghost && G.Duel.active && me && !me.dead && G.U.dist2(me.x, me.y, f.x, f.y) < (14 + me.r) ** 2));
        if (trig || f.t >= f.life) {
          G.FX.ring(f.x, f.y, 4, f.r, f.col, 0.3, 4);
          G.FX.burst(f.x, f.y - 6, f.col, 10, 150);
          if (G.Camera.sees(f.x, f.y, 40)) G.Audio.sfx('break');
          blast(f, f.r, trig ? 1 : 0.5);
          dropAt(fields, i);
        }
      } else if (f.kind === 'meteor') {
        if (f.t >= f.fall) {
          G.FX.ring(f.x, f.y, 4, f.r, f.col, 0.35, 4);
          G.FX.burst(f.x, f.y - 6, f.col, 12, 170);
          if (G.Camera.sees(f.x, f.y, 40)) { G.Audio.sfx('break'); G.Camera.kick(0.12); }
          blast(f, f.r);
          dropAt(fields, i);
        }
      } else if (f.kind === 'turret') {
        f.shotT -= dt;
        if (f.shotT <= 0) {
          const m = f.m;
          const tg = G.EnemyMgr.nearestIn(f.x, f.y, m.range || 300);
          f.shotT = tg ? m.rate || 0.6 : 0.15;
          if (tg) {
            const a = Math.atan2(tg.y - f.y, tg.x - f.x);
            const sp = m.speed || 300;
            G.Projectiles.spawn({
              x: f.x, y: f.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
              dmg: f.dmg, r: m.size || 6, life: 1.4, pierce: m.pierce | 0, color: f.col,
              hits: new Set(), vis: f.vis, ghost: f.ghost, owner: f.owner,
              burn: m.burn || 0, poison: m.poison || 0, slow: m.slow || 0, knock: m.knock || 0,
              mtype: m.type, mcat: m.cat, src: m, bounce: m.bounce | 0, drain: m.drain || 0
            });
            f.kick = 0.12;
          }
        }
        if (f.kick > 0) f.kick -= dt;
      } else if (f.kind === 'patch') {
        f.tick -= dt;
        if (f.tick <= 0) { f.tick = 0.5; blast(f, f.r); }
        if (f.vis.aura && Math.random() < dt * 3 && G.Camera.sees(f.x, f.y, 20)) {
          G.FX.sp(f.vis.aura, f.vis.pal, f.x + G.U.rand(-f.r, f.r) * 0.6, f.y - 4, { vy: -40, life: 0.4 });
        }
      }
    }
  }

  /** Lo de los campos que va en el suelo (debajo de los Pokémon). */
  function drawGroundFields(ctx) {
    const now = performance.now() / 1000;
    for (const f of fields) {
      if (!G.Camera.sees(f.x, f.y, 60)) continue;
      ctx.save();
      if (f.kind === 'vortex') {
        const a = Math.min(1, (f.life - f.t) * 2, f.t * 6);
        ctx.globalAlpha = 0.22 * a;
        ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r, f.r * 0.6, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.6 * a;
        ctx.strokeStyle = f.col; ctx.lineWidth = 2;
        for (let k = 0; k < 3; k++) {
          const rr = f.r * (0.35 + k * 0.28), a0 = now * (3 - k * 0.6) + k * 2;
          ctx.beginPath(); ctx.ellipse(f.x, f.y, rr, rr * 0.6, 0, a0, a0 + 3.4); ctx.stroke();
        }
      } else if (f.kind === 'stunzone') {
        const k = G.U.clamp(f.t / f.delay, 0, 1);
        ctx.globalAlpha = 0.15 + 0.25 * k;
        ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * k, f.r * k * 0.6, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = f.col; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r, f.r * 0.6, 0, 0, 6.2832); ctx.stroke();
      } else if (f.kind === 'patch') {
        const a = Math.min(1, (f.life - f.t) * 2, f.t * 6);
        ctx.globalAlpha = 0.32 * a;
        ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r, f.r * 0.62, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.5 * a;
        ctx.strokeStyle = f.col; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * 0.8, f.r * 0.5, 0, 0, 6.2832); ctx.stroke();
      } else if (f.kind === 'mine') {
        const armed = f.t >= f.arm, blink = armed && Math.sin(now * 8 + f.x) > 0.3;
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * 0.45, f.r * 0.28, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 1;
        G.VFX.draw(ctx, f.vis.proj, f.vis.pal, f.x, f.y - 4, { scale: 1, alpha: blink ? 1 : 0.75, frame: 0 });
      } else if (f.kind === 'meteor') {
        const k = G.U.clamp(f.t / f.fall, 0, 1);
        ctx.globalAlpha = 0.2 + k * 0.3;
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * (0.3 + k * 0.7), f.r * 0.6 * (0.3 + k * 0.7), 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = f.col; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r, f.r * 0.6, 0, 0, 6.2832); ctx.stroke();
      } else if (f.kind === 'turret') {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.ellipse(f.x, f.y, 11, 4.5, 0, 0, 6.2832); ctx.fill();
      } else if (f.kind === 'cross') {
        const k = G.U.clamp(f.t / f.delay, 0, 1);
        ctx.globalAlpha = 0.2 + 0.35 * k;
        ctx.fillStyle = f.col;
        ctx.fillRect(f.x - f.r, f.y - f.w * 0.4, f.r * 2, f.w * 0.8);
        ctx.fillRect(f.x - f.w * 0.4, f.y - f.r, f.w * 0.8, f.r * 2);
      } else if (f.kind === 'tremor') {
        const k = G.U.clamp(f.t / f.dur, 0, 1);
        const rad = G.U.lerp(f.r0, f.r1, k);
        ctx.globalAlpha = (1 - k) * 0.75;
        ctx.strokeStyle = f.col; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, rad, rad * 0.65, 0, 0, 6.2832); ctx.stroke();
      } else if (f.kind === 'storm' && f.t > 0) {
        const k = G.U.clamp(f.t / f.delay, 0, 1);
        ctx.globalAlpha = 0.2 + k * 0.35;
        ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * k, f.r * k * 0.6, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = f.col; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r, f.r * 0.6, 0, 0, 6.2832); ctx.stroke();
      } else if (f.kind === 'wave') {
        const a = Math.min(1, (f.life - f.t) * 3, f.t * 8);
        ctx.translate(f.x, f.y);
        ctx.rotate(Math.atan2(f.sa, f.ca));
        ctx.globalAlpha = 0.45 * a;
        ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.ellipse(0, 0, 18, f.w * 0.55, 0, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 0.85 * a;
        ctx.strokeStyle = '#eaf7ff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(-4, 0, f.w * 0.5, -1.1, 1.1); ctx.stroke();
      } else if (f.kind === 'decoy') {
        const fade = Math.min(1, (f.life - f.t) * 2, f.t * 6);
        ctx.globalAlpha = 0.35 * fade;
        ctx.strokeStyle = f.col; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, 14, 6, 0, 0, 6.2832); ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** Lo de los campos que va por encima (meteoros cayendo, torretas, señuelos). */
  function drawAirFields(ctx) {
    const now = performance.now() / 1000;
    for (const f of fields) {
      if (!G.Camera.sees(f.x, f.y, 200)) continue;
      if (f.kind === 'meteor' && f.t > 0) {
        const k = G.U.clamp(f.t / f.fall, 0, 1);
        G.VFX.draw(ctx, f.vis.proj, f.vis.pal, f.x + (1 - k) * 40, f.y - (1 - k) * 170 - 6,
                   { scale: 1.5, angle: Math.atan2(170, -40), frame: Math.floor(now * 12) });
      } else if (f.kind === 'turret') {
        const fade = Math.min(1, (f.life - f.t) * 2, f.t * 5);
        const bob = Math.sin(now * 4 + f.x) * 2 - (f.kick > 0 ? 2 : 0);
        G.VFX.draw(ctx, f.vis.proj, f.vis.pal, f.x, f.y - 16 + bob, { scale: 1.5, alpha: fade, frame: Math.floor(now * 8) });
      } else if (f.kind === 'decoy' && f.anim) {
        const fade = Math.min(1, (f.life - f.t) * 2, f.t * 6);
        f.anim.draw(ctx, f.x, f.y, { alpha: 0.55 * fade });
      }
    }
  }

  function clearFields(owner) { fields = owner ? fields.filter(f => f.owner !== owner) : []; }

  function orbit(pl, m, dt, now, isGhost = false) {
    const col = G.U.TYPE_COLOR[m.type];
    const want = Math.max(1, m.count | 0);
    // Cada movimiento de órbita tiene sus orbes (puede haber dos en un vínculo).
    const mine = p => p.orb && p.owner === pl && p.mid === m.id;
    const orbs = G.Projectiles.all().filter(mine);
    // Si cambia el número de orbes (al mejorar el movimiento), se reparten
    // todos por igual a partir de donde va el primero, sin saltos.
    const relayout = orbs.length !== want;
    const base = orbs.length ? orbs[0].oa : now * m.speed;
    if (orbs.length > want) for (const p of orbs.slice(want)) G.Projectiles.remove(p);

    for (let i = orbs.length; i < want; i++) {
      G.Projectiles.spawnOrb({
        owner: pl, ghost: isGhost, mid: m.id,
        x: pl.x, y: pl.y, r: m.size, color: col, vis: G.VFX.forMove(m),
        dmg: m.dmg * pl.atkFor(m),
        oa: (i / want) * 6.2832, orad: m.radius, ospeed: m.speed,
        rehit: Math.max(0.12, m.cd),
        knock: m.knock || 0, burn: m.burn || 0, poison: m.poison || 0, slow: m.slow || 0, mtype: m.type, mcat: m.cat, src: m
      });
    }
    const live = G.Projectiles.all().filter(mine);
    live.forEach((p, i) => {
      p.dmg = m.dmg * pl.atkFor(m);
      p.orad = m.radius;
      p.ospeed = m.speed;
      p.r = m.size;
      if (relayout) p.oa = base + (i / live.length) * 6.2832;
    });

    // Animación de concentración de vez en cuando, para que se note vivo.
    pl.orbCastT = (pl.orbCastT || 0) - dt;
    if (pl.orbCastT <= 0) { pl.orbCastT = 1.6; pl.cast({ kind: 'orbit', cd: 1.6 }); }
  }

  /** Repite el ataque de un compañero sólo para verlo (sin daño). */
  function ghostCast(pl, id, lvl, aim, evolved) {
    const def = G.Moves.BY_ID[id];
    if (!def || def.kind === 'orbit') return;
    const m = G.Moves.instance(id, lvl);
    if (evolved) G.Moves.evolve(m);
    pl.aim = aim;
    ghost = true;
    try {
      pl.cast(m);
      run(pl, m);
    } finally { ghost = false; }
  }

  /** Orbes de un compañero que tiene activo un movimiento de órbita (sólo visual). */
  function ghostOrbit(pl, dt, now) {
    const m = pl.activeMove();
    if (m && m.kind === 'orbit' && !pl.dead) orbit(pl, m, dt, now, true);
    else if (G.Projectiles.all().some(p => p.orb && p.owner === pl)) G.Projectiles.clearOrbs(pl);
  }

  // Golpe crítico (Mejoras → Golpe Crítico): x1,5 de daño, número naranja y grande.
  const CRIT_MUL = 1.5;
  const isCrit = (pl, extra = 0) => !ghost && (pl.critChance + extra) > 0 && Math.random() < (pl.critChance + extra);

  // Habilidad de quien pega (data/ability-fx.js): × al daño, crítico, estados y
  // lo que hace al golpear. (Los compañeros no la llevan aquí: pegan en su ordenador.)
  const abilOut = (pl, m, e) => (pl.abil && pl.abil.out && m ? pl.abil.out(pl, m, e) : 1);
  const critMul = pl => (pl.abil && pl.abil.critMul) || CRIT_MUL;
  /** × a quemaduras, venenos, frenazos y empujones: Potencia Bruta los quita, Dicha los dobla. */
  const statusK = pl => (!pl.abil ? 1 : pl.abil.sheer ? 0 : pl.abil.serene ? 2 : 1);
  function afterHit(pl, e, m) {
    const a = pl.abil;
    if (!a || e.dead) return;
    if (a.hit) a.hit(pl, e, m);
    if (a.touchPoison && m && (m.kind === 'melee' || m.kind === 'dash' || m.kind === 'punch' || m.kind === 'scissor')) e.applyPoison(1);
  }

  /** Arceus (Sentencia) sólo recibe una parte (ver Judgment.dmgK). */
  const arcK = e => (e.arceus ? G.Judgment.dmgK() : 1);

  function hit(pl, e, dmg, col, dx, dy, knock, m) {
    const k = typeK(m.type, e) * G.Stats.taken(e.mon, m.cat) * abilOut(pl, m, e) * arcK(e)
            * (e.boss && pl.bossMul ? pl.bossMul : 1);    // FORK : Mejora « Cazajefes »
    const crit = isCrit(pl, m.critBonus || 0), sk = statusK(pl);
    dmg *= k * (crit ? critMul(pl) : 1);
    e.hurt(dmg, col, dx, dy, sk ? knock : 0, crit ? 'crit' : G.Types.label(G.Types.mult(m.type, e.types)));
    if (!ghost) pl.onDealt(dmg);
    pl.dmgDealt += dmg;
    m.dealt = (m.dealt || 0) + dmg;               // por ataque, para el resumen de la pausa
    if (m.burn && sk) e.applyBurn(m.burn * sk);
    if (m.poison && sk) e.applyPoison(m.poison * sk);
    if (m.slow && sk) e.applySlow(Math.min(0.8, m.slow * sk));
    if (m.stun && sk && m.kind !== 'stun' && !e.dead) e.applyStun(m.stun * (e.boss || e.judge ? 0.35 : 1));
    if (m.vuln && !e.dead && e.applyVuln) e.applyVuln(m.vuln);
    afterHit(pl, e, m);
  }

  function onProjImpact(p, x, y, pl) {
    if (p.leavesPatch && p.src) {
      const f = { kind: 'patch', owner: pl, ghost: p.ghost, m: p.src, col: p.color, vis: p.vis,
                  x, y, t: 0, life: 2.4, r: 26, tick: 0, dmg: p.dmg * 0.4 };
      fields.push(f);
      capFields('patch', pl, 16);
    }
    if (p.blastR && !p.ghost) {
      G.FX.ring(x, y, 4, p.blastR, p.color, 0.28, 3);
      G.EnemyMgr.forCircle(x, y, p.blastR, e => {
        if (!p.hits.has(e.id)) hit(pl, e, p.dmg * 0.55, p.color, e.x - x, e.y - y, 0, p.src);
      });
    }
  }

  // ---------------- colisiones ----------------

  /** Distancia² del punto (cx, cy) al segmento (ax, ay)-(bx, by). */
  function segDist2(ax, ay, bx, by, cx, cy) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((cx - ax) * dx + (cy - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t - cx, qy = ay + dy * t - cy;
    return qx * qx + qy * qy;
  }

  function resolve(dt, pl, now) {
    const projectiles = G.Projectiles.all();

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];

      // --- disparos enemigos: paredes y objetos sólidos dan cobertura ---
      if (!p.friendly) {
        if (G.World.projectileBlock(p.x, p.y, p.r)) {
          G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 70);
          dropAt(projectiles, i);
          continue;
        }
        if (G.U.dist2(p.x, p.y, pl.x, pl.y) < (p.r + pl.r) * (p.r + pl.r)) {
          pl.hurt(p.dmg, p.mtype, false, p.cat);
          G.FX.burst(p.x, p.y - G.LIFT, p.color, 7, 110);
          dropAt(projectiles, i);
        }
        continue;
      }

      // --- disparos de jugadores ---
      // Orbes de un compañero: sólo se ven.
      if (p.orb && p.ghost) continue;
      if (!p.orb) {
        const block = G.World.projectileBlock(p.x, p.y, p.r);
        if (block === 'wall' || (block && !block.destructible)) {
          G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 80);
          dropAt(projectiles, i);
          continue;
        }
      }

      // Objetos del escenario (rocas, cofres, hierba).
      let consumed = false;
      const props = G.World.propsInCircle(p.x, p.y, p.r, _resPr);
      for (let pi = 0; pi < props.length; pi++) {
        const prop = props[pi];
        if (p.orb) {
          const k = 'p' + prop.id, last = p.hitLog.get(k) || -99;
          if (now - last < p.rehit) continue;
          p.hitLog.set(k, now);
          G.World.damageProp(prop, p.dmg, p.color);
          continue;
        }
        if (p.phits.has(prop.id)) continue;
        p.phits.add(prop.id);
        if (!p.ghost) G.World.damageProp(prop, p.dmg, p.color);
        // La hierba no frena; lo sólido sí gasta perforación.
        if (prop.solid) {
          if (p.pierce > 0) p.pierce--;
          else { consumed = true; break; }
        }
      }
      if (consumed) {
        G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 80);
        dropAt(projectiles, i);
        continue;
      }

      // Enemigos. Colisión BARRIDA: se comprueba todo el tramo recorrido en este
      // fotograma, no sólo el punto final. Un Impactrueno avanza 8 unidades por
      // fotograma: sin esto atravesaba a los enemigos pegados al jugador, que
      // eran inmunes a todos los movimientos de proyectil.
      const sx = p.orb || p.px == null ? p.x : p.px, sy = p.orb || p.py == null ? p.y : p.py;
      const half = Math.hypot(p.x - sx, p.y - sy) / 2;
      // FORK, duel : un tir fantôme de l'adversaire s'écrase sur ton Pokémon (le dégât, lui,
      // arrive par le réseau, voir systems/duel.js).
      if (p.ghost && G.Duel.active && !p.orb && !pl.dead && p.owner !== pl &&
          segDist2(sx, sy, p.x, p.y, pl.x, pl.y) <= (p.r + pl.r) * (p.r + pl.r)) {
        G.FX.sp('impact', p.vis ? p.vis.pal : 'normal', pl.x, pl.y - pl.bodyH * 0.5, { life: 0.12, scale: 1 });
        G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 80);
        dropAt(projectiles, i);
        continue;
      }
      const hits = G.EnemyMgr.queryCircle((sx + p.x) / 2, (sy + p.y) / 2, half + p.r, _resEn);
      for (let ei = 0; ei < hits.length; ei++) {
        const e = hits[ei];
        // FORK, duel : le « double » invisible de l'adversaire ne bloque pas ses propres tirs fantômes.
        if (e.pvp && p.ghost) continue;
        if (segDist2(sx, sy, p.x, p.y, e.x, e.y) > (p.r + e.r) * (p.r + e.r)) continue;
        if (p.orb) {
          const last = p.hitLog.get(e.id) || -99;
          if (now - last < p.rehit) continue;
          p.hitLog.set(e.id, now);
          // Las órbitas duran toda la partida: se olvidan los golpes viejos.
          if (p.hitLog.size > 300) for (const [k, t] of p.hitLog) if (now - t > p.rehit) p.hitLog.delete(k);
        } else {
          if (p.hits.has(e.id)) continue;
          p.hits.add(e.id);
        }

        // Disparo fantasma de un compañero: choca y se ve, pero no daña.
        if (p.ghost) {
          G.FX.sp('impact', p.vis ? p.vis.pal : 'normal', e.x, e.y - e.bodyH * 0.5, { life: 0.12, scale: 1 });
          if (rebound(p, e)) break;
          if (p.pierce > 0) { p.pierce--; continue; }
          G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 80);
          dropAt(projectiles, i);
          break;
        }

        const crit = isCrit(pl, p.critBonus || 0), sk = statusK(pl);
        const k = (p.mtype ? typeK(p.mtype, e) : 1) * G.Stats.taken(e.mon, p.mcat) * (crit ? critMul(pl) : 1) * abilOut(pl, p.src, e) * arcK(e);
        e.hurt(p.dmg * k, p.color, p.vx || (e.x - pl.x), p.vy || (e.y - pl.y), sk ? p.knock : 0,
               crit ? 'crit' : p.mtype ? G.Types.label(G.Types.mult(p.mtype, e.types)) : null);
        if (Math.random() < 0.5) G.FX.sp('impact', p.vis ? p.vis.pal : 'normal', e.x, e.y - e.bodyH * 0.5, { life: 0.12, scale: 1 });
        pl.dmgDealt += p.dmg * k;
        if (p.src) p.src.dealt = (p.src.dealt || 0) + p.dmg * k;
        pl.onDealt(p.dmg * k);
        if (p.burn && sk) e.applyBurn(p.burn * sk);
        if (p.poison && sk) e.applyPoison(p.poison * sk);
        if (p.slow && sk) e.applySlow(Math.min(0.8, p.slow * sk));
        if (p.stun && sk && !e.dead) e.applyStun(p.stun * (e.boss || e.judge ? 0.35 : 1));
        if (p.drain) pl.heal(p.drain);                    // Beso Drenaje
        afterHit(pl, e, p.src);
        onProjImpact(p, e.x, e.y, pl);

        if (!p.orb && rebound(p, e)) break;
        if (!p.orb) {
          if (p.pierce > 0) { p.pierce--; }
          else {
            G.FX.burst(p.x, p.y - G.LIFT, p.color, 5, 80);
            dropAt(projectiles, i);
            break;
          }
        }
      }
    }

    // --- contacto enemigo <-> jugador ---
    if (pl.dead) return;
    const near = G.EnemyMgr.queryCircle(pl.x, pl.y, pl.r + 40, _resEn);
    for (let i = 0; i < near.length; i++) {
      const e = near[i];
      if (G.U.dist2(e.x, e.y, pl.x, pl.y) > (e.r + pl.r) * (e.r + pl.r)) continue;
      if (e.arceus || e.egg || e.touchCd > 0 || e.behavior === 'thief' || e.stunT > 0 || e.sleepT > 0 || (e.net && e.net.st & 16)) continue;
      e.touchCd = 0.55;
      e.strike(pl);
      pl.hurt(e.dmg, e.atkType, false, e.cat);
      if (pl.hasItem('rockyhelmet')) e.hurt(15 + pl.level * 4, '#9aa6b5', e.x - pl.x, e.y - pl.y, 80);
      if (pl.abil && pl.abil.contact && !pl.dead && !e.dead) pl.abil.contact(pl, e);     // Elec. Estática, Cuerpo Llama...
      const lx = e.x - pl.x, ly = e.y - pl.y, l = Math.hypot(lx, ly) || 1;
      e.kx += (lx / l) * 150; e.ky += (ly / l) * 150;
    }
  }

  return { tick, resolve, ghostCast, ghostOrbit, updateFields, drawGroundFields, drawAirFields, clearFields,
           nearestDecoy, get fieldCount() { return fields.length; } };
})();
