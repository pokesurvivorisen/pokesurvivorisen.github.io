/* ============ enemy.js — Pokémon salvajes y su gestor ============
 * (x, y) son los PIES. Animaciones de Mundo Misterioso:
 *   Walk al moverse · Idle parado · Charge apuntando una embestida ·
 *   Attack al embestir o al golpearte · Shoot al disparar · Hurt al recibir ·
 *   Faint al caer (se queda en el suelo y se desvanece).
 *
 * Los voladores, los fantasma y los jefes ignoran el terreno. El resto choca
 * con paredes y objetos, va más lento en el agua y se quema en la lava.
 *
 * El gestor mantiene una rejilla espacial (reconstruida cada frame) para la
 * separación entre enemigos y las colisiones de proyectiles.
 */
(() => {
  let nextId = 1;
  /** Los jefes se agrandan hasta ~110 de alto, según lo grande que ya sea su sprite. */
  function bossScale(dex) {
    const m = G.Sprites.animMeta(dex, 'Idle');
    const h = (m ? m.ay : 30) * G.Sprites.PX;
    // En múltiplos de 0,5: con la cámara a ×2 cada píxel de arte ocupa un
    // número entero de píxeles de pantalla (escalas como 1,37 lo deforman).
    return G.U.clamp(Math.round(110 / h * 2) / 2, 1, 2);
  }

  /*
   * Curas y escudos sobre un jefe (18-10-2026): van con el daño que le estás
   * haciendo, no con su vida (con 3 curanderos y escudos sobre un jefe de
   * 20.000 PV no había forma de tumbarlo). rd es el daño recibido con un
   * olvido de RD_TAU s, así que rd / RD_TAU ≈ daño por segundo de ahora.
   * Con 3 curanderos encima deshacen como mucho ~1/3 de lo que pegas, y los
   * escudos (uno cada 6 s) ~1/5: tarda más, pero siempre cae.
   */
  const RD_TAU = 6, BOSS_HEAL_S = 0.4, BOSS_SHIELD_S = 1.2;
  // FORK (fluidité) : qualité à partir de laquelle les ennemis ordinaires ont une ombre (data/fork-config.js).
  const SHADOW_FX = ((G.FORK && G.FORK.perf) || {}).shadowFx != null ? G.FORK.perf.shadowFx : 0;
  const bossDps = e => e.rd / RD_TAU;

  /*
   * Veneno (18-10-2026): quita un % de la vida, pero con muchísima vida (los
   * legendarios de la Sentencia, que doblan cada 5 s) ese % se aplica a una
   * vida "efectiva" que crece con la raíz: hasta 60.000 PV igual que antes
   * (los enemigos y jefes normales no pasan de ahí), con 240.000 como si
   * tuviera 120.000, con 6 millones como si tuviera 600.000.
   */
  const PCT_REF = 60000;
  const pctHp = e => (e.maxHp <= PCT_REF ? e.maxHp : PCT_REF * Math.sqrt(e.maxHp / PCT_REF));
  // En la Sentencia (23-10-2026), veneno y quemadura quitan poco y siempre lo
  // mismo (ni % de la vida ni según tu nivel): envenenar y huir no sirve para
  // tumbar a los legendarios; hay que pegarles. A Arceus no le afectan.
  const JUDGE_DOT = 1.5;

  class Enemy {
    constructor(def, x, y, sc, boss = false) {
      this.id = nextId++;
      this.def = def;
      this.dex = def.dex;
      this.name = (G.DEX_BY[def.dex] && G.DEX_BY[def.dex].name) || def.name;
      this.x = x; this.y = y;
      this.boss = boss;
      this.scale = boss ? bossScale(def.dex) : 1;
      this.anim = new G.Sprites.Animator(def.dex, this.scale);
      this.r = G.Sprites.bodyRadius(def.dex, this.scale);
      this.bodyH = G.Sprites.bodyHeight(def.dex, this.scale);

      this.maxHp = Math.round(def.hp * sc.hp);
      this.hp = this.maxHp;
      this.spd = def.spd * sc.spd;
      this.dmg = def.dmg * sc.dmg;
      this.xp = def.xp;
      this.behavior = def.behavior;

      const types = (G.DEX_BY[def.dex] && G.DEX_BY[def.dex].types) || [];
      this.types = types.length ? types : ['normal'];
      this.atkType = this.types[0];         // tipo de sus golpes (tabla de tipos)
      this.mon = G.DEX_BY[def.dex] || null;   // sus Defensas (G.Stats)
      this.cat = G.Stats.sideOf(this.mon);    // pega con su lado fuerte: físico o especial
      // Vuelan por encima de rocas y agua sólo los que FLOTAN en su sprite (un
      // Rowlet camina aunque sea Volador). Los jefes, por su tamaño, también.
      this.flying = boss || G.Sprites.hovers(def.dex);

      this.flash = 0;
      this.slow = 0; this.slowT = 0;
      this.burn = 0; this.burnT = 0; this.burnTick = 0;
      this.poison = 0; this.poisonT = 0; this.poisonTick = 0;
      this.lavaTick = 0;
      this.kx = 0; this.ky = 0;
      this.touchCd = 0;
      this.dead = false;
      this.fade = 0;             // tiempo de desvanecimiento tras caer

      // embestida
      this.phase = 'walk'; this.pt = 0; this.dx = 0; this.dy = 0;
      // distancia
      this.shotCd = def.shotCd ? G.U.rand(0.3, def.shotCd) : 0;
      // desatasco
      this.stuckT = 0; this.sideT = 0; this.side = 1;
      this.bob = Math.random() * 6.28;
      this.shiny = false;
      this.sparkT = 0;
      // personalidades
      this.sc = sc;                       // escala de la run (para sus invocaciones)
      this.shield = 0; this.shieldT = 0;  // escudo que absorbe daño
      this.rd = 0;                        // jefes: daño recibido hace poco (ver bossDps)
      this.skillCd = G.U.rand(1, 4);      // escudos / saltos
      this.minions = [];
      this.jump = null;                   // { sx, sy, tx, ty, t, dur }
      // Rezagados: si se quedan atrás, fuera de la vista, mientras huyes,
      // vuelven a salir por delante (ver EnemyMgr.update).
      this.lagT = 0;
    }

    cy() { return this.y; }

    /** FORK (événements) : change la taille du sprite (chef d'un gang, Snorlax...). */
    /**
     * FORK : œuf d'un nid (systems/landmarks.js) : ne bouge pas, ne frappe pas, ne se pousse pas ;
     * on le casse comme un ennemi (pour de l'XP). Son dessin : tiles.js (PAINT.egg), taché de son type.
     */
    eggify() {
      this.egg = true;
      this.flying = false;
      this.r = 15; this.bodyH = 40;
      this.spd = 0; this.dmg = 0;
      return this;
    }

    resize(k) {
      this.scale = k;
      this.anim = new G.Sprites.Animator(this.dex, k, this.shiny);
      this.r = G.Sprites.bodyRadius(this.dex, k);
      this.bodyH = G.Sprites.bodyHeight(this.dex, k);
    }

    /** Lo convierte en shiny: otro sprite, más aguante y mucha más XP. */
    makeShiny() {
      this.shiny = true;
      this.anim = new G.Sprites.Animator(this.dex, this.scale, true);
      this.maxHp *= 2; this.hp = this.maxHp;
      this.xp *= 5;
      G.Sprites.preload([this.dex], 4000, true);
    }

    /** Hora dorada (events.js): doble de experiencia y a veces monedas. */
    makeGolden() {
      if (this.golden || this.boss || this.behavior === 'thief') return;
      this.golden = true;
      this.xp *= 2;
    }

    /** @param eff  'super' | 'weak' | null (tabla de tipos, sólo para enseñarlo) */
    hurt(amount, color = '#fff', dirX = 0, dirY = 0, knock = 0, eff = null) {
      if (this.dead) return;
      if (this.vulnT > 0) amount *= 1.25;
      const d = Math.max(1, Math.round(amount));
      // Arceus en la Sentencia: no cae nunca; el golpe suma a su cuenta de daño
      // (la lleva quien manda: el invitado se lo manda al anfitrión).
      if (this.arceus) {
        if (this.remote) G.Coop.hit(this, d, color, 0, 0, 0);
        else { G.Judgment.hitArceus(d); if (G.Coop.isHost) G.Coop.hurtShown(this, d, color); }
        this.showHurt(d, color, dirX, dirY, eff);
        return;
      }
      // FORK, duelo : el rival (ennemi invisible, ver systems/duel.js) ; le coup part chez lui.
      if (this.pvp) { G.Duel.hit(this, d); this.showHurt(d, color, dirX, dirY, eff); return; }
      // Copia de un enemigo del anfitrión: el golpe se le manda a él, que es
      // quien decide si cae. Aquí sólo se ve (número, destello y animación).
      // FORK : légendaire en recharge entre deux phases (data/boss-patterns.js) : aucun dégât.
      if (this.recharge > 0 || (this.remote && this.net && this.net.st & 32)) { this.immune(); return; }
      if (this.remote) {
        G.Coop.hit(this, d, color, dirX, dirY, knock);
        this.hp = Math.max(1, this.hp - d);
        this.showHurt(d, color, dirX, dirY, eff);
        return;
      }
      if (this.boss) this.rd += d;
      // Escudo: absorbe primero.
      if (this.shield > 0) {
        const a = Math.min(this.shield, d);
        this.shield -= a;
        if (a >= d) { G.FX.dmgText(this.x, this.y - this.bodyH - 4, d, '#9fd8ff'); this.flash = 0.05; return; }
        amount = d - a;
      }
      this.hp -= Math.max(1, Math.round(amount));
      // FORK : un gros coup ne fait pas sauter une phase : la vie s'arrête juste sous le palier.
      const ph = this.ai && this.ai.phases && this.ai.phases[0];
      if (ph) this.hp = Math.max(this.hp, Math.ceil(this.maxHp * ph.at) - 1);
      G.Judgment.noteDmg(amount, this);
      this.showHurt(d, color, dirX, dirY, eff);
      if (knock > 0 && !this.boss) {
        const [nx, ny] = G.U.norm(dirX, dirY);
        this.kx += nx * knock;
        this.ky += ny * knock;
      }
      if (G.Coop.isHost) G.Coop.hurtShown(this, d, color);
      if (this.hp <= 0) this.die();
    }

    /** FORK : un coup pendant la recharge : « Inmune », au plus toutes les 0,4 s (pas de pluie de textes). */
    immune() {
      const now = performance.now();
      if (now - (this.immuneAt || 0) < 400) return;
      this.immuneAt = now;
      G.FX.dmgText(this.x, this.y - this.bodyH - 6, 'Inmune', '#ffd23f');
    }

    /** Lo que se VE al recibir un golpe. */
    showHurt(d, color, dirX = 0, dirY = 0, eff = null) {
      this.flash = 0.09;
      // Muy eficaz: número amarillo y grande. Poco eficaz: gris. Crítico: naranja y grande.
      G.FX.dmgText(this.x, this.y - this.bodyH - 4, d, eff === 'crit' ? '#ff9a3c' : eff === 'super' ? '#ffe14d' : eff === 'weak' ? '#a3abb8' : color,
                   this.boss || eff === 'super' || eff === 'crit');
      G.FX.spark(this.x, this.y - this.bodyH * 0.5, color, dirX, dirY, 3);
      if (!this.anim.busy() && this.phase !== 'dash') this.anim.play('Hurt');
      G.Audio.sfx('hit');
    }

    /** Aturdido: se queda quieto y no ataca `dur` s (Onda Trueno, Tumba Rocas...). */
    applyStun(dur) {
      if (this.arceus) return;          // (a Arceus no le afectan los estados)
      if (this.pvp) return;
      if (this.remote) { G.Coop.status(this, 't', dur); return; }
      this.stunT = Math.max(this.stunT || 0, dur);
    }

    /** Dormido (Soporesfera): quieto, sin atacar ni hacer daño al tocarte, aunque le peguen. */
    applySleep(dur) {
      if (this.remote || this.arceus || this.pvp) return;
      this.sleepT = Math.max(this.sleepT || 0, dur);
    }

    applySlow(factor, dur = 1.2) {
      if (this.arceus) return;
      if (this.pvp) return;
      if (this.remote) { G.Coop.status(this, 's', factor); return; }
      this.slow = Math.max(this.slow, factor);
      this.slowT = Math.max(this.slowT, dur);
    }
    applyBurn(stacks = 1) {
      if (this.arceus) return;
      if (this.pvp) return;
      if (this.remote) { G.Coop.status(this, 'b', stacks); return; }
      this.burn = Math.min(8, this.burn + stacks); this.burnT = 3;
    }
    applyPoison(stacks = 1) {
      if (this.arceus) return;
      if (this.pvp) return;
      if (this.remote) { G.Coop.status(this, 'p', stacks); return; }
      this.poison = Math.min(8, this.poison + stacks); this.poisonT = 4;
    }
    /** Debilidad (Triturar): +25 % de daño recibido durante `dur` s. */
    applyVuln(dur = 4) {
      if (!this.arceus && !this.pvp && !this.remote) this.vulnT = Math.max(this.vulnT || 0, dur);
    }

    die() {
      if (this.dead) return;
      this.dead = true;
      this.fade = 0.9;
      this.anim.play('Faint', { hold: true });
      const col = this.boss ? '#ffd95e' : '#ffffff';
      const cy = this.y - this.bodyH * 0.5;
      G.FX.burst(this.x, cy, col, this.boss ? 34 : 9, this.boss ? 260 : 120);
      if (this.egg) G.FX.burst(this.x, cy, G.U.TYPE_COLOR[this.types[0]] || '#fff6e0', 16, 170);   // FORK : éclats de coquille
      G.FX.ring(this.x, this.y, this.r, this.r * (this.boss ? 6 : 2.6), col, this.boss ? 0.6 : 0.3, this.boss ? 6 : 3);
      // En una copia, el botín y los shinies los reparte el anfitrión.
      if (this.remote) {
        if (this.boss) G.Camera.kick(0.9);
        G.Audio.sfx(this.boss ? 'bossDown' : 'faint');
        if (this.shiny) { G.FX.burst(this.x, cy, '#ffe9a0', 30, 220); G.FX.ring(this.x, this.y, this.r, this.r * 7, '#9ae6ff', 0.7, 5); }
        return;
      }
      // (Los legendarios de la Sentencia de Arceus sólo dan experiencia.)
      if (this.boss && !this.judge) {
        G.Camera.kick(0.9);
        for (let i = 0; i < 10; i++) G.Pickups.drop('coin', this.x + G.U.rand(-40, 40), this.y + G.U.rand(-30, 30), 5);
        // Los jefes siempre sueltan un objeto equipable.
        G.Pickups.drop('item', this.x - 26, this.y - 10, G.Items.roll());
      }
      G.Pickups.dropXp(this.x, this.y, this.xp, this.boss, !!this.legend, !!this.judge);
      if (this.golden && Math.random() < 0.35) G.Pickups.drop('coin', this.x + 6, this.y - 4, 3);
      // Duende del tesoro: Meowth suelta monedas; Gholdengo, un ticket ×10.
      if (this.behavior === 'thief') {
        const n = this.def.loot === 'ticket10' ? 6 : 20;
        for (let i = 0; i < n; i++) G.Pickups.drop('coin', this.x + G.U.rand(-36, 36), this.y + G.U.rand(-26, 26), 5);
        if (this.def.loot === 'ticket10') G.Pickups.drop('ticket10', this.x, this.y - 12, 1);
        if (this.def.lootL) G.Pickups.drop('ticketL', this.x + 18, this.y - 18, 1);   // FORK : Ticket Légendaire
        G.FX.ring(this.x, this.y, this.r, this.r * 5, '#ffd23f', 0.6, 4);
      }
      if (this.legend) {
        // El legendario de la grieta: tickets sueltos y monedas (el ×10, como
        // la mitad de las veces; antes daba 2 siempre).
        for (let i = 0; i < G.ECONOMY.drops.riftT1; i++) G.Pickups.drop('ticket', this.x + G.U.rand(-30, 30), this.y + G.U.rand(-20, 20), 1);
        for (let i = 0; i < 10; i++) G.Pickups.drop('coin', this.x + G.U.rand(-50, 50), this.y + G.U.rand(-35, 35), 8);
      }
      G.Audio.sfx(this.boss ? 'bossDown' : 'faint');
      if (this.shiny) {
        G.FX.burst(this.x, cy, '#ffe9a0', 30, 220);
        G.FX.ring(this.x, this.y, this.r, this.r * 7, '#9ae6ff', 0.7, 5);
        if (G.onShinyCaught) G.onShinyCaught(this);
      }
    }

    /**
     * Copia de un enemigo del anfitrión: va hacia la última posición recibida
     * (más la velocidad estimada, para que no avance a saltos) y anima según
     * se mueva o según la animación que tenga en el anfitrión.
     */
    netUpdate(dt) {
      this.anim.update(dt);
      if (this.flash > 0) this.flash -= dt;
      if (this.dead) { this.fade -= dt; return; }
      if (this.touchCd > 0) this.touchCd -= dt;
      this.bob += dt * 6;
      if (this.shiny) {
        this.sparkT -= dt;
        if (this.sparkT <= 0) { this.sparkT = 0.22; G.FX.twinkle(this.x + G.U.rand(-this.r, this.r) * 1.2, this.y - G.U.rand(4, this.bodyH * 1.1)); }
      }
      const n = this.net;
      if (!n) return;
      // Se adelanta hasta 0,3 s (por si llegan pocas posiciones por segundo).
      const lead = Math.min(0.3, n.age);
      n.age += dt;
      const tx = n.x + n.vx * lead, ty = n.y + n.vy * lead;
      const ox = this.x, oy = this.y;
      if (G.U.dist2(this.x, this.y, tx, ty) > 160 * 160) { this.x = tx; this.y = ty; }
      else { this.x = G.U.damp(this.x, tx, 12, dt); this.y = G.U.damp(this.y, ty, 12, dt); }
      const vx = (this.x - ox) / (dt || 1), vy = (this.y - oy) / (dt || 1);
      const moving = Math.abs(vx) + Math.abs(vy) > 8;
      this.anim.dir = n.dir;
      // Animaciones de una vez (embestida, disparo...) que ha empezado el anfitrión.
      if (n.anim !== this.lastNetAnim) {
        this.lastNetAnim = n.anim;
        const a = G.Coop.ANIMS[n.anim];
        if (a && a !== 'Idle' && a !== 'Walk' && a !== 'Faint') this.anim.play(a, { speed: 1.4 });
      }
      this.anim.loop(moving ? 'Walk' : 'Idle');
    }

    update(dt, pl) {
      // Fuera de pantalla no hace falta animar (sí moverse y pensar).
      const seen = G.Camera.sees(this.x, this.y, 120);
      if (seen || this.dead) this.anim.update(dt);
      if (this.flash > 0) this.flash -= dt;
      if (this.dead) { this.fade -= dt; return; }
      if (this.shiny && seen) {
        this.sparkT -= dt;
        if (this.sparkT <= 0) {
          this.sparkT = 0.22;
          G.FX.twinkle(this.x + G.U.rand(-this.r, this.r) * 1.2, this.y - G.U.rand(4, this.bodyH * 1.1));
        }
      }
      if (this.touchCd > 0) this.touchCd -= dt;
      if (this.rd > 0) this.rd *= Math.exp(-dt / RD_TAU);
      this.bob += dt * 6;

      // --- estados ---
      if (this.vulnT > 0) this.vulnT -= dt;
      if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
      if (this.burn > 0) {
        this.burnT -= dt; this.burnTick -= dt;
        if (this.burnTick <= 0) { this.burnTick = 0.5; this.hurt(this.judge ? JUDGE_DOT * this.burn : 1.6 * this.burn * (1 + pl.level * 0.06), '#ff9a4d'); }
        if (this.burnT <= 0) this.burn = 0;
      }
      if (this.poison > 0) {
        this.poisonT -= dt; this.poisonTick -= dt;
        if (this.poisonTick <= 0) { this.poisonTick = 0.6; this.hurt(this.judge ? JUDGE_DOT * this.poison : pctHp(this) * 0.012 * this.poison + 1, '#d47cf0'); }
        if (this.poisonT <= 0) this.poison = 0;
      }
      if (this.dead) return;
      if (this.egg) { this.kx = this.ky = 0; return; }   // FORK : un œuf de nid reste où il est

      // --- terreno ---
      let terrainMul = 1;
      // (El legendario está en su casa: su arena no le afecta. Los de Arceus, tampoco.)
      if (!this.flying && !this.legend && !this.judge && G.World.isLiquid(this.x, this.y)) {
        const le = G.World.liquidEffect(this.types, this.x, this.y);
        if (le.dmg) {
          this.lavaTick -= dt;
          if (this.lavaTick <= 0) { this.lavaTick = le.every; this.hurt(6 + this.maxHp * 0.04, le.color); }
          if (this.dead) return;
        } else if (le.slow) terrainMul = le.slow < 0.5 ? 0.45 : 0.55;
      }

      if (this.sleepT > 0) {
        // Dormido no anda, pero un empujón (Rafagaesfera) sí lo mueve.
        this.sleepT -= dt; this.anim.loop('Idle');
        this.x += this.kx * dt; this.y += this.ky * dt;
        this.kx *= Math.pow(0.0015, dt); this.ky *= Math.pow(0.0015, dt);
        return;
      }
      if (this.stunT > 0) { this.stunT -= dt; this.anim.loop('Idle'); return; }

      // FORK (event-engine.js) : troupeau en ligne droite (Tauros) ; ignore le terrain et
      // disparaît au bout de sa course.
      if (this.rush) {
        const r = this.rush;
        this.x += r.vx * dt; this.y += r.vy * dt;
        this.anim.dir = G.Sprites.dirFromAngle(Math.atan2(r.vy, r.vx));
        this.anim.loop('Walk', 1.8);
        if (G.Camera.sees(this.x, this.y, 0) && Math.random() < dt * 14) G.FX.px(this.x - r.vx * 0.03 + G.U.rand(-8, 8), this.y, '#d8c49a', { vy: -18, life: 0.45 });
        if ((r.t -= dt) <= 0) this.vanish = true;
        return;
      }
      const spd = this.spd * (1 - this.slow) * terrainMul * G.Weather.speedFor(this.types);
      let [dx, dy] = G.U.norm(pl.x - this.x, pl.y - this.y);
      const dist = G.U.dist(this.x, this.y, pl.x, pl.y);
      // Duende del tesoro: huye de ti (en zigzag) en cuanto te acercas.
      // (FORK : y los que huyen al final de un evento, fleeT.)
      if (this.behavior === 'thief' || this.fleeT != null) {
        this.zig = (this.zig || 0) + dt;
        const near = dist < 300, a = Math.atan2(-dy, -dx) + Math.sin(this.zig * 2.2) * 0.7;
        const k = this.fleeT != null ? 1.4 : near ? 1 : 0.35;
        const vx0 = Math.cos(a) * spd * k, vy0 = Math.sin(a) * spd * k;
        const ox = this.x, oy = this.y;
        this.x += (vx0 + this.kx) * dt; this.y += (vy0 + this.ky) * dt;
        this.kx *= Math.pow(0.0015, dt); this.ky *= Math.pow(0.0015, dt);
        if (G.World.collide(this) && Math.hypot(this.x - ox, this.y - oy) < spd * k * dt * 0.3) this.zig += 1.4;
        if (this.behavior === 'thief' && Math.random() < dt * 6 && G.Camera.sees(this.x, this.y, 0)) G.FX.twinkle(this.x + G.U.rand(-this.r, this.r), this.y - G.U.rand(4, this.bodyH));
        this.anim.dir = G.Sprites.dirFromAngle(a);
        this.anim.loop('Walk', 1.4);
        return;
      }
      // Corredor: va a donde VAS a estar (te corta el paso si sólo huyes).
      if (this.behavior === 'runner' && pl._vx != null) {
        const lead = G.U.clamp(dist / Math.max(60, spd), 0, 1.4);
        [dx, dy] = G.U.norm(pl.x + pl._vx * lead - this.x, pl.y + pl._vy * lead - this.y);
        if (G.Camera.sees(this.x, this.y, 0) && Math.random() < dt * 10) G.FX.px(this.x - dx * 8 + G.U.rand(-4, 4), this.y, '#e8dcc0', { vy: -12, life: 0.35 });
      }

      // --- personalidad (escudos, saltos, explosión) ---
      if (this.shieldT > 0 && (this.shieldT -= dt) <= 0) this.shield = 0;
      if (this.jump) { this.updateJump(dt); return; }
      if (this.behavior === 'bomber' && this.phase === 'fuse') {
        this.pt -= dt;
        this.flash = Math.floor(this.pt * 10) % 2 ? 0.05 : 0;
        if (this.pt <= 0) { this.hp = 0; this.die(); }
        this.anim.loop('Idle');
        return;
      }
      if (this.behavior === 'bomber' && dist < this.r + pl.r + 26) { this.startFuse(); return; }
      if (this.behavior === 'shielder' || this.behavior === 'jumper') {
        this.skillCd -= dt;
        if (this.skillCd <= 0) {
          if (this.behavior === 'shielder') { this.skillCd = 6; this.castShields(); }
          else if (dist < 250) { this.skillCd = G.U.rand(5, 7); this.startJump(pl); return; }
          else this.skillCd = 0.5;
        }
      }

      // Si lleva rato atascado contra algo, rodea por un lado.
      if (this.sideT > 0) {
        this.sideT -= dt;
        const a = Math.atan2(dy, dx) + this.side * 1.25;
        dx = Math.cos(a); dy = Math.sin(a);
      }

      // Camino alrededor de los obstáculos (los que no vuelan).
      if (!this.flying && this.phase !== 'dash' && this.sideT <= 0) {
        const pd = G.Path.dirFor(this, pl);
        if (pd && !(this.keepsDistance() && dist < (this.def.range || 200) * 0.82)) { dx = pd[0]; dy = pd[1]; }
      }

      let vx = dx * spd, vy = dy * spd;
      let animBase = 'Walk';

      if (this.boss) {
        [vx, vy, animBase] = this.bossMove(dt, pl, dist, dx, dy, spd);
      } else if (this.behavior === 'charger') {
        this.pt -= dt;
        if (this.phase === 'walk') {
          if (dist < 200 && this.pt <= 0) {
            this.phase = 'aim'; this.pt = 0.55;
            this.anim.play('Charge', { speed: 1.6 });
          }
        } else if (this.phase === 'aim') {
          vx = vy = 0; animBase = 'Idle';
          if (this.pt <= 0) {
            this.phase = 'dash'; this.pt = 0.42;
            this.dx = dx; this.dy = dy;
            this.anim.play('Attack', { speed: 1.4 });
            G.FX.ring(this.x, this.y, this.r, this.r * 2.4, '#ff6b6b', 0.25, 2);
          }
        } else if (this.phase === 'dash') {
          vx = this.dx * spd * 3.4; vy = this.dy * spd * 3.4;
          if (this.pt <= 0) { this.phase = 'walk'; this.pt = 1.1; }
        }
      } else if (this.keepsDistance()) {
        const range = this.def.range || 200;
        const keep = range * 0.82;
        // Recta hacia ti (no el camino) para alejarse.
        const [ddx, ddy] = G.U.norm(pl.x - this.x, pl.y - this.y);
        if (dist < keep * 0.75) { vx = -ddx * spd * 0.8; vy = -ddy * spd * 0.8; }
        else if (dist < keep) { vx *= 0.1; vy *= 0.1; animBase = 'Idle'; }
        this.shotCd -= dt;
        if (this.shotCd <= 0 && dist < range) {
          this.shotCd = this.def.shotCd || 2;
          this.special(pl, ddx, ddy);
        }
      }

      // --- integración ---
      const ox = this.x, oy = this.y;
      this.x += this.kx * dt; this.y += this.ky * dt;
      this.kx *= Math.pow(0.0015, dt); this.ky *= Math.pow(0.0015, dt);
      this.x += vx * dt; this.y += vy * dt;

      if (!this.flying && G.World.collide(this)) {
        // ¿Ha avanzado bastante menos de lo que quería?
        const want = Math.hypot(vx, vy) * dt;
        const got = Math.hypot(this.x - ox, this.y - oy);
        if (want > 0.5 && got < want * 0.35) {
          this.stuckT += dt;
          if (this.stuckT > 0.35 && this.sideT <= 0) {
            this.sideT = 0.7; this.stuckT = 0;
            this.side = Math.random() < 0.5 ? -1 : 1;
          }
        } else this.stuckT = 0;
      }

      // --- animación ---
      const moving = Math.abs(vx) + Math.abs(vy) > 2;
      const faceA = this.phase === 'dash' ? Math.atan2(this.dy, this.dx)
                  : moving ? Math.atan2(vy, vx) : Math.atan2(pl.y - this.y, pl.x - this.x);
      this.anim.dir = G.Sprites.dirFromAngle(faceA);
      // (FORK : la recharge d'un légendaire joue sa charge en boucle, sur place.)
      const still = animBase === 'Charge';
      this.anim.loop(moving || still ? animBase : 'Idle', moving ? Math.max(0.6, spd / 70) : 1);
    }

    // ---------------- jefes ----------------
    // Cada jefe (y cada legendario de las grietas) tiene 4 ataques: 2 de
    // cerca (Pisotón siempre + Embestida o Salto) y 2 de lejos según su tipo.
    // Va alternando entre ir a por ti y pelear a distancia, así que el que
    // dispara también se te echa encima y el de cuerpo a cuerpo también
    // dispara. Todo avisa en el suelo. Por debajo de la mitad de vida se
    // enfurece: más rápido, menos espera y a veces encadena dos ataques.

    bossInit() {
      const T = this.types, has = (...xs) => xs.some(x => T.includes(x));
      const melee = ['slam', G.U.hash(this.dex, 3, 7) < 0.5 ? 'dash' : 'leap'];
      const pref = has('fire', 'ground', 'poison', 'rock', 'grass') ? 'rain'
                 : has('electric', 'psychic', 'dragon', 'ice', 'steel') ? 'beam'
                 : has('fairy', 'ghost', 'water', 'flying') ? 'nova' : 'volley';
      const others = ['rain', 'beam', 'nova', 'volley'].filter(x => x !== pref);
      const ranged = [pref, others[Math.floor(G.U.hash(this.dex, 5, 9) * 3) % 3]];
      const far = this.behavior === 'ranged';
      this.ai = { melee, ranged, farLike: far ? 0.65 : 0.35, mode: far ? 'far' : 'close', modeT: G.U.rand(6, 8),
                  cd: 1.6, cast: null, fury: false, side: Math.random() < 0.5 ? -1 : 1 };
      // FORK (data/boss-patterns.js) : une attaque d'origine + des patterns de ses types, en rotation.
      // (Pas pour les légendaires de la Sentence d'Arceus.)
      const BP = G.FORK.features.bossPatterns && !this.judge && G.BOSS_PATTERNS;
      if (BP) {
        const pool = [];
        for (const t of T) for (const id of ((BP.types[t] || {}).pool || [])) if (BP.lib[id] && id !== pref && !pool.includes(id)) pool.push(id);
        const picks = [];
        // (FORK : les légendaires des failles en tirent plus : cfg.legendPicks.)
        const want = this.legend && BP.cfg.legendPicks ? BP.cfg.legendPicks : BP.cfg.picks;
        for (let i = 0; pool.length && picks.length < want; i++) {
          picks.push(pool.splice(Math.floor(G.U.hash(this.dex, 41 + i, 7) * pool.length) % pool.length, 1)[0]);
        }
        this.ai.ranged = [pref].concat(picks);
        const rg = (BP.types[this.atkType] || {}).rage;
        this.ai.rage = rg && BP.lib[rg] && !this.ai.ranged.includes(rg) ? rg : pool[0] || null;
        // FORK : les légendaires ont tous en plus les patterns de cfg.legend.extra (Déflagration...).
        if (this.legend && BP.cfg.legend) for (const x of BP.cfg.legend.extra || []) if (BP.lib[x] && !this.ai.ranged.includes(x)) this.ai.ranged.push(x);
        // FORK : méga-attaques d'un boss d'arène programmée (G.ARENA_EVENTS : mega), dès le début.
        for (const x of this.megaIds || []) if (BP.lib[x] && !this.ai.ranged.includes(x)) this.ai.ranged.push(x);
        this.ai.rot = G.U.shuffle ? G.U.shuffle(this.ai.ranged.slice()) : this.ai.ranged.slice().sort(() => Math.random() - 0.5);
        this.ai.ri = 0;
        // FORK : légendaires des failles, plusieurs phases (cfg.phases) ; patterns gagnés en route :
        // celui de rage, puis le reste de ses types.
        if (this.legend && BP.cfg.phases && BP.cfg.phases.length) {
          this.ai.phases = BP.cfg.phases.slice().sort((a, b) => b.at - a.at);
          this.ai.gain = [this.ai.rage].concat(pool.filter(id => id !== this.ai.rage)).filter(Boolean);
          this.ai.rage = null;
        }
      }
    }

    /** FORK : passe les phases dont le seuil de vie est franchi (légendaires des failles). */
    phaseCheck() {
      const ai = this.ai;
      if (ai.next || !ai.phases.length || this.hp >= this.maxHp * ai.phases[0].at) return;
      // Palier franchi : invulnérable pendant `invuln` s (this.recharge) : d'abord `charge` s
      // sur place à se recharger, puis la phase commence en furie jusqu'à la fin du compte.
      ai.next = ai.phases.shift();
      ai.cast = null;                                      // il lâche l'attaque en cours
      this.recharge = ai.next.invuln || 0;
      this.chargeT = ai.next.charge || 0;
      this.rechargeFx = 0;
      G.Spawner.say('¡' + this.name + ' se está recargando!', 2.2);
      G.FX.ring(this.x, this.y, this.r, this.r * 4, '#ffd23f', 0.5, 5);
      G.Audio.sfx('boss');
      if (!this.chargeT) this.phaseGo();
    }

    /** FORK : fin de la charge, la phase commence (une attaque de plus), en furie s'il reste de l'invulnérabilité. */
    phaseGo() {
      const ai = this.ai, ph = ai.next;
      ai.next = null; this.chargeT = 0;
      ai.fury = true;
      ai.cdK = ph.cd || 1;
      const id = ai.gain.shift();
      if (id) { ai.rot.push(id); ai.ri = ai.rot.length; }
      this.spd *= ph.spd || 1;
      // Furie : plus rapide, attaques plus serrées et plus fortes (voir rampTick, bossEnd, shotDmg).
      if (this.recharge > 0 && ph.fury) { ai.ramp = ph.fury; this.spd *= ph.fury.spd || 1; }
      // (En espagnol, comme les autres annonces : chaque joueur le lit traduit dans sa langue.)
      if (ph.say) G.Spawner.say(ph.say.replace('{x}', this.name), 2.6);
      G.FX.ring(this.x, this.y, this.r, this.r * 7, '#ff4a4a', 0.7, 7);
      G.Camera.kick(1.0);
      G.Audio.sfx('boss');
      ai.cd = Math.min(ai.cd, 0.25);                       // il attaque aussitôt
    }

    /** FORK : la charge, immobile, l'énergie converge vers lui. → [vx, vy, anim] */
    phaseRecharge(dt) {
      this.recharge -= dt; this.chargeT -= dt;
      if ((this.rechargeFx -= dt) <= 0) {
        this.rechargeFx = 0.2;
        G.FX.ring(this.x, this.y - this.bodyH * 0.4, this.r * 5, this.r * 0.8, '#ffd23f', 0.35, 3);
      }
      if (this.chargeT <= 0) this.phaseGo();
      return [0, 0, 'Charge'];
    }

    /** FORK : la furie invulnérable s'écoule ; à la fin il redevient normal (et touchable). */
    rampTick(dt) {
      if ((this.recharge -= dt) > 0) return;
      this.recharge = 0;
      const ai = this.ai;
      if (ai.ramp) { this.spd /= ai.ramp.spd || 1; ai.ramp = null; }
      G.FX.ring(this.x, this.y, this.r * 4, this.r, '#ffffff', 0.4, 4);
    }

    /** FORK : la prochaine attaque à distance (rotation si patterns, sinon au hasard comme avant). */
    nextRanged() {
      const ai = this.ai;
      if (!ai.rot) return G.U.pick(ai.ranged);
      if (ai.ri >= ai.rot.length) { ai.ri = 0; ai.rot.sort(() => Math.random() - 0.5); }
      return ai.rot[ai.ri++];
    }

    bossMove(dt, pl, dist, dx, dy, spd) {
      if (!this.ai) this.bossInit();
      const ai = this.ai;
      if (ai.phases) {                                     // FORK : légendaires des failles
        this.phaseCheck();
        if (ai.next) return this.phaseRecharge(dt);
        if (this.recharge > 0) this.rampTick(dt);
      } else if (!ai.fury && this.hp < this.maxHp * (ai.rot ? G.BOSS_PATTERNS.cfg.rageAt : 0.5)) this.enrage();
      const k = ai.fury ? 1.25 : 1;
      if (ai.cast) return this.bossCast(dt, pl);
      ai.modeT -= dt; ai.cd -= dt * k;
      // Alterna siempre: en su distancia favorita está más rato (7-9 s) que en la otra (4-5 s).
      if (ai.modeT <= 0) {
        ai.mode = ai.mode === 'far' ? 'close' : 'far';
        ai.modeT = (ai.mode === 'far') === (ai.farLike > 0.5) ? G.U.rand(7, 9) : G.U.rand(4, 5);
        ai.side = -ai.side;
      }
      let vx = dx * spd * k * 1.1, vy = dy * spd * k * 1.1;
      const [ddx, ddy] = G.U.norm(pl.x - this.x, pl.y - this.y);
      if (ai.mode === 'far') {
        if (dist < 170) { vx = -ddx * spd; vy = -ddy * spd; }
        else if (dist < 300) { vx = -ddy * spd * 0.55 * ai.side; vy = ddx * spd * 0.55 * ai.side; }   // te rodea
      }
      if (ai.cd <= 0) {
        let id = null;
        const LG = this.legend && G.BOSS_PATTERNS && G.BOSS_PATTERNS.cfg.legend, R = LG ? LG.range : 1;
        if (ai.mode === 'close') {
          const ok = ai.melee.filter(m => m === 'slam' ? dist < 125 : dist < 320);
          // De vez en cuando, aunque esté cerca, también dispara.
          // (FORK : un légendaire utilise moins son corps à corps et attaque de plus loin : cfg.legend.)
          id = ok.length && Math.random() < (LG ? LG.melee : 0.8) ? G.U.pick(ok) : dist < 480 * R ? this.nextRanged() : null;
        } else {
          id = dist < 115 ? 'slam' : dist < 430 * R ? this.nextRanged() : null;
        }
        if (id) this.bossStart(id, pl);
      }
      return [vx, vy, 'Walk'];
    }

    enrage() {
      this.ai.fury = true;
      // FORK : un pattern de plus dans la rotation (celui de son type), mélangée à nouveau.
      if (this.ai.rot && this.ai.rage) { this.ai.rot.push(this.ai.rage); this.ai.rage = null; this.ai.ri = this.ai.rot.length; }
      this.spd *= 1.15;
      if (!this.judge) G.Spawner.say('¡' + this.name + ' se ha enfurecido!', 2.4);
      G.FX.ring(this.x, this.y, this.r, this.r * 5, '#ff4a4a', 0.6, 5);
      G.Camera.kick(0.5);
      G.Audio.sfx('boss');
    }

    bossStart(id, pl) {
      if (G.BOSS_PATTERNS && G.BOSS_PATTERNS.lib[id]) { this.patStart(id, pl); return; }   // FORK
      const ai = this.ai, f = ai.fury ? 0.8 : 1, type = this.atkType;
      const col = G.U.TYPE_COLOR[type] || '#ff7a9e';
      const ang = Math.atan2(pl.y - this.y, pl.x - this.x);
      const c = ai.cast = { id, t: 0, wind: 0.6 * f, after: 0.35, ang };
      switch (id) {
        case 'slam':       // pisotón: onda alrededor
          c.wind = 0.85 * f;
          this.hazard({ kind: 'zone', x: this.x, y: this.y, r: 96 + this.r, delay: c.wind, dmg: this.dmg * 1.3, type, color: col });
          this.anim.play('Charge', { speed: 1.2 });
          break;
        case 'dash':       // embestida en línea recta
          c.wind = 0.75 * f; c.len = 330; c.dur = 0.32;
          this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: ang, len: c.len + this.r, w: this.r * 2 + 16,
                          delay: c.wind + c.dur, dmg: this.dmg * 1.2, type, color: col });
          this.anim.play('Charge', { speed: 1.3 });
          break;
        case 'leap':       // salto y caída sobre ti
          this.jump = { sx: this.x, sy: this.y, tx: pl.x, ty: pl.y, t: -0.5 * f, dur: 0.65 };
          this.hazard({ kind: 'zone', x: pl.x, y: pl.y, r: 82, delay: 0.5 * f + 0.65, dmg: this.dmg * 1.25, type, color: col });
          this.anim.play('Charge', { speed: 1.4 });
          ai.cast = null; ai.cd = G.U.rand(1.4, 2) + 0.6;
          break;
        case 'rain': {     // zonas que caen alrededor de ti
          const n = ai.fury ? 6 : 4;
          for (let i = 0; i < n; i++) {
            const a = i ? Math.random() * 6.2832 : 0, d = i ? G.U.rand(40, 120) : 0;
            this.hazard({ kind: 'zone', x: pl.x + Math.cos(a) * d, y: pl.y + Math.sin(a) * d * 0.8, r: 50,
                            delay: 1.05 + i * 0.12, dmg: this.shotDmg() * 1.15, type, color: col });
          }
          c.wind = 0.5; this.anim.play('Shoot');
          break;
        }
        case 'beam': {     // rayos en abanico
          const n = ai.fury ? 5 : 3, sp = ai.fury ? 0.42 : 0.5;
          for (let i = 0; i < n; i++) {
            this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: ang + (i - (n - 1) / 2) * sp, len: 400, w: 26,
                            delay: 1.0, dmg: this.shotDmg() * 1.2, type, color: col });
          }
          c.wind = 1.0; c.after = 0.25; this.anim.play('Charge', { speed: 1.1 });
          break;
        }
        case 'volley':     // abanico de disparos
        case 'nova':       // anillo de disparos
          c.wind = (id === 'nova' ? 0.7 : 0.5) * f;
          this.anim.play('Charge', { speed: 1.4 });
          G.FX.ring(this.x, this.y, this.r, this.r * 2.4, col, c.wind, 2);
          break;
      }
    }

    bossCast(dt, pl) {
      const ai = this.ai, c = ai.cast;
      if (c.pat) return this.patTick(dt, pl);              // FORK : patterns (data/boss-patterns.js)
      c.t += dt;
      if (c.id === 'dash' && c.t >= c.wind) {
        if (!c.go) { c.go = true; this.anim.play('Attack', { speed: 1.6 }); }
        if (c.t >= c.wind + c.dur) return this.bossEnd();
        const sp = c.len / c.dur;
        return [Math.cos(c.ang) * sp, Math.sin(c.ang) * sp, 'Walk'];
      }
      if (c.t >= c.wind && !c.fired) {
        c.fired = true;
        const [ax, ay] = G.U.norm(pl.x - this.x, pl.y - this.y);
        if (c.id === 'volley') this.shoot(ax, ay, 1.1, ai.fury ? 9 : 7, 0.8);
        else if (c.id === 'nova') { const n = ai.fury ? 18 : 14; this.shoot(ax, ay, 6.2832 * (n - 1) / n, n, 0.7); }
        else if (c.id === 'slam') this.anim.play('Attack', { speed: 1.4 });
      }
      if (c.t >= c.wind + c.after) return this.bossEnd();
      return [0, 0, 'Idle'];
    }

    bossEnd() {
      const ai = this.ai;
      ai.cast = null;
      // (FORK : más rápido enfurecido ; légendaires des failles : l'attente de leur phase, cdK)
      ai.cd = G.U.rand(1.3, 2.0) * (ai.cdK != null ? ai.cdK : ai.fury && ai.rot ? G.BOSS_PATTERNS.cfg.rageCd : 1)
            * (ai.ramp ? ai.ramp.cd || 1 : 1);           // (FORK : furie entre deux phases)
      // FORK : un légendaire attaque plus souvent et enchaîne parfois deux attaques (cfg.legend).
      const LG = this.legend && G.BOSS_PATTERNS && G.BOSS_PATTERNS.cfg.legend;
      if (LG) { ai.cd *= LG.cd; if (Math.random() < LG.combo) ai.cd = 0.25; }
      if (ai.fury && Math.random() < 0.35) ai.cd = 0.3;    // encadena otro
      return [0, 0, 'Idle'];
    }

    // ---------------- FORK : patterns de boss (data/boss-patterns.js) ----------------
    // Tout se décide ici, chez l'hôte : les alertes partent par G.Hazards ('hz') et les
    // projectiles par enemyShot ('es') ; les invités voient la même chose.

    patStart(id, pl) {
      const B = G.BOSS_PATTERNS, ai = this.ai, f = ai.fury ? 0.8 : 1, type = this.atkType;
      const gr = ((B.types[type] || {}).ground) || {};
      const P = Object.assign({}, B.lib[id], B.lib[id].zone ? gr : {});
      // FORK : légendaires des failles : attaques plus longues, zones plus larges, tirs plus vifs
      // (cfg.legend). P est une copie : la bibliothèque ne change pas.
      const LG = this.legend && B.cfg.legend;
      if (LG) {
        for (const k of ['len', 'reach', 'spread', 'step', 'spacing']) if (P[k] != null) P[k] *= LG.range;
        if (Array.isArray(P.dist)) P.dist = P.dist.map(v => v * LG.range); else if (P.dist != null) P.dist *= LG.range;
        for (const k of ['r', 'width', 'w']) if (P[k] != null) P[k] *= LG.zone;
        if (P.speed != null) P.speed *= LG.speed;
      }
      const los = !!P.los;                                  // un décor entre lui et toi te protège
      if (P.say) G.Spawner.say(P.say, 1.8);                 // (FORK : annonce : déflagration, méga-attaques)
      const col = (B.lib[id].zone && gr.color) || G.U.TYPE_COLOR[type] || '#ff7a9e';
      const ang = Math.atan2(pl.y - this.y, pl.x - this.x);
      const dmg = (P.base === 'hit' ? this.dmg * this.rampDmg() : this.shotDmg()) * (P.dmg || 1);
      const c = ai.cast = { id, pat: P, t: 0, wind: (P.wind || 0.5) * f, end: 0, ang, col, type, dmg, k: 0, acc: 0 };
      const rage = (k, v) => (ai.fury && P[k] != null ? P[k] : v);
      const charge = () => { this.anim.play('Charge', { speed: 1.3 }); G.FX.ring(this.x, this.y, this.r, this.r * 2.6, col, c.wind, 2); };
      switch (P.kind) {
        case 'ring': charge(); c.end = c.wind + 0.3; break;
        case 'spiral': charge(); c.arms = rage('rageArms', P.arms); c.end = c.wind + P.dur + 0.2; break;
        case 'sweep': {
          charge();
          c.shots = rage('rageShots', P.shots);
          // Les deux bords de l'éventail, au sol, pendant la charge.
          for (const s of [-1, 1]) this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: ang + s * P.arc / 2, len: 300, w: 10, delay: c.wind, dmg: 0, type, color: col, nohit: true });
          c.end = c.wind + c.shots * P.every + 0.3;
          break;
        }
        case 'laser': {
          const dir = Math.random() < 0.5 ? -1 : 1;
          // Il commence un peu à côté du joueur et balaie vers lui (et au-delà).
          this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: ang - dir * 0.6, len: P.len, w: P.w, delay: c.wind, dmg, type, color: col,
                        spin: dir * P.spin * (ai.fury ? 1.25 : 1), active: P.active, los });
          this.anim.play('Charge', { speed: 1.1 });
          c.end = c.wind + P.active + 0.2;
          break;
        }
        case 'trail':
          this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: ang, len: P.len + this.r, w: this.r * 2 + 16, delay: c.wind + P.dur, dmg, type, color: col });
          this.anim.play('Charge', { speed: 1.3 });
          c.end = c.wind + P.dur + 0.3;
          break;
        case 'quake': {
          const n = rage('rageRings', P.rings);
          this.hazard({ kind: 'zone', x: this.x, y: this.y, r: P.step * 0.6, delay: c.wind, dmg, type, color: col });
          for (let i = 1; i <= n; i++) {
            const r0 = i * P.step;
            this.hazard({ kind: 'ring', x: this.x, y: this.y, r0, r: r0 + P.width, delay: c.wind + i * P.every, dmg, type, color: col, los });
          }
          this.anim.play('Charge', { speed: 1.2 });
          c.end = c.wind + n * P.every + 0.3;
          break;
        }
        case 'rain': {
          const n = rage('rageN', P.n);
          for (let i = 0; i < n; i++) {
            const a = i ? Math.random() * 6.2832 : 0, d = i ? G.U.rand(40, P.spread) : 0;
            this.patZone(c, pl.x + Math.cos(a) * d, pl.y + Math.sin(a) * d * 0.8, P.r, P.delay + i * 0.1);
          }
          this.anim.play('Shoot');
          c.end = c.wind + 0.2;
          break;
        }
        case 'stalker': c.left = rage('rageN', P.n); c.next = c.wind; c.end = c.wind + c.left * P.every + 0.3; this.anim.play('Charge'); break;
        case 'summon': {
          c.spots = [];
          for (let i = 0, n = rage('rageN', P.n); i < n; i++) {
            const a = i / n * 6.2832 + Math.random() * 0.5, x = this.x + Math.cos(a) * P.dist, y = this.y + Math.sin(a) * P.dist * 0.8;
            c.spots.push([x, y]);
            this.hazard({ kind: 'zone', x, y, r: 22, delay: P.warn, dmg: 0, type, color: '#c47bff', nohit: true });
          }
          this.anim.play('Charge'); G.FX.ring(this.x, this.y, 8, 60, '#c47bff', P.warn, 3);
          c.end = P.warn + 0.3;
          break;
        }
        case 'teleport': {
          // Réapparition annoncée près du joueur, sur une case libre (dans l'arène si on y est).
          let dest = null;
          for (let i = 0; i < 12 && !dest; i++) {
            const a = Math.random() * 6.2832, d = G.U.rand(P.dist[0], P.dist[1]);
            const x = pl.x + Math.cos(a) * d, y = pl.y + Math.sin(a) * d * 0.85;
            if (this.flying || G.World.isFree(x, y, this.r)) dest = [x, y];
          }
          if (!dest) { ai.cast = null; this.bossStart('slam', pl); return; }
          c.dest = dest;
          this.hazard({ kind: 'zone', x: dest[0], y: dest[1], r: P.r, delay: c.wind + P.vanish, dmg, type, color: col });
          this.anim.play('Charge', { speed: 1.4 });
          c.end = c.wind + P.vanish + 0.35;
          break;
        }
        case 'wall': {
          // Ligne perpendiculaire à la direction du joueur, avec un trou : on la voit au sol pendant la charge.
          const n = P.n, g0 = 2 + Math.floor(Math.random() * (n - P.gap - 3));
          const px = -Math.sin(ang), py = Math.cos(ang), d0 = this.r + 20;
          c.wall = { g0, n, px, py, ox: this.x + Math.cos(ang) * d0, oy: this.y + Math.sin(ang) * d0 };
          const seg = (a, b) => {
            const off = ((a + b) / 2 - (n - 1) / 2) * P.spacing, len = (b - a + 1) * P.spacing;
            const cx = c.wall.ox + px * off, cy = c.wall.oy + py * off;
            this.hazard({ kind: 'beam', x: cx - px * len / 2, y: cy - py * len / 2, angle: Math.atan2(py, px), len, w: 14, delay: c.wind, dmg: 0, type, color: col, nohit: true });
          };
          seg(0, g0 - 1); seg(g0 + P.gap, n - 1);
          charge();
          c.end = c.wind + 0.3;
          break;
        }
        // ---- FORK : attaques ajoutées le 30/11/2026 (data/boss-patterns.js) ----
        case 'cross': {
          // Rayons en étoile, en `volleys` salves décalées d'un demi-écart.
          const n = rage('rageN', P.n), off = Math.random() * 6.2832;
          for (let v = 0; v < P.volleys; v++) {
            for (let i = 0; i < n; i++) {
              this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: off + (i + v * 0.5) / n * 6.2832, len: P.len, w: P.w,
                            delay: c.wind + v * P.gapT, dmg, type, color: col, los });
            }
          }
          charge();
          c.end = c.wind + (P.volleys - 1) * P.gapT + 0.3;
          break;
        }
        case 'waves': charge(); c.count = rage('rageCount', P.count); c.end = c.wind + (c.count - 1) * P.every + 0.3; break;
        case 'rush': c.left = rage('rageN', P.n); c.next = c.wind; c.seg = null; c.end = Infinity; this.anim.play('Charge', { speed: 1.4 }); break;
        case 'vortex': {
          // Grande zone autour de lui qui aspire pendant `dur` s, puis éclate.
          this.hazard({ kind: 'zone', x: this.x, y: this.y, r: P.r, delay: c.wind + P.dur, dmg, type, color: col,
                        pull: P.pull, pullR: P.reach, pullFrom: c.wind });
          G.FX.ring(this.x, this.y, P.reach, this.r, col, c.wind + P.dur, 3);
          this.anim.play('Charge', { speed: 1.0 });
          c.end = c.wind + P.dur + 0.3;
          break;
        }
        case 'fissure': {
          // Lignes d'impacts qui partent de lui, case après case.
          const n = rage('rageN', P.n), off = ang + (Math.random() < 0.5 ? 0 : Math.PI / n);
          for (let i = 0; i < n; i++) {
            const a = off + i / n * 6.2832;
            for (let k = 1; k <= P.steps; k++) {
              this.patZone(c, this.x + Math.cos(a) * k * P.step, this.y + Math.sin(a) * k * P.step * 0.85, P.r, c.wind + k * P.every);
            }
          }
          this.anim.play('Charge', { speed: 1.2 });
          c.end = c.wind + P.steps * P.every + 0.3;
          break;
        }
        case 'blast': {
          // Déflagration : énorme zone autour de lui ; un décor entre lui et toi te protège (los).
          this.hazard({ kind: 'zone', x: this.x, y: this.y, r: P.r, delay: c.wind, dmg, type, color: col, los });
          G.FX.ring(this.x, this.y, this.r, P.r, col, c.wind, 4);
          this.anim.play('Charge', { speed: 0.9 });
          c.end = c.wind + 0.4;
          break;
        }
        case 'storm': {
          // Pluie de météores : la moitié sur toi (un peu à côté), le reste n'importe où autour de lui.
          const n = rage('rageN', P.n);
          for (let i = 0; i < n; i++) {
            const onYou = i % 2 === 0, a = Math.random() * 6.2832;
            const d = onYou ? G.U.rand(0, 90) : G.U.rand(60, P.spread);
            const ox = onYou ? pl.x : this.x, oy = onYou ? pl.y : this.y;
            this.hazard({ kind: 'zone', x: ox + Math.cos(a) * d, y: oy + Math.sin(a) * d * 0.85, r: P.r,
                          delay: c.wind + i * P.every + P.delay, dmg, type, color: col, vis: 'meteor' });
          }
          this.anim.play('Charge', { speed: 1.2 });
          c.end = c.wind + n * P.every + 0.5;
          break;
        }
        // ---- FORK : attaques ajoutées le 02/12/2026 (data/boss-patterns.js) ----
        case 'comet': {
          // Grosses zones qui suivent le joueur (sur chaque écran, le sien : hazards.js `track`),
          // se figent, tombent, puis une onde de choc part de l'impact (`after`).
          const n = rage('rageN', P.n);
          for (let i = 0; i < n; i++) {
            const t0 = c.wind + i * P.gap;
            this.hazard({ kind: 'zone', x: pl.x, y: pl.y, r: P.r, delay: t0 + P.track + P.lock, dmg, type, color: col, vis: 'meteor',
                          track: P.follow, trackFor: t0 + P.track,
                          after: { r: P.r + P.wave, delay: P.waveDelay, dmg: Math.round(dmg * P.waveDmg) } });
          }
          charge();
          c.end = c.wind + (n - 1) * P.gap + P.track + P.lock + 0.4;
          break;
        }
        case 'flurry':
          c.left = rage('rageN', P.n); c.next = c.wind; c.lx = pl.x; c.ly = pl.y; c.vx = 0; c.vy = 0;
          c.end = c.wind + c.left * P.every + P.delay + 0.2;
          this.anim.play('Charge', { speed: 1.6 });
          break;
        case 'shrapnel': charge(); c.n = rage('rageN', P.n); c.end = c.wind + P.split + 0.4; break;
        case 'checker':
          // Grille centrée sur le joueur (il est au milieu d'une case) ; les phases partent dans patTick.
          c.phases = rage('ragePhases', P.phases); c.k = 0; c.cx = pl.x; c.cy = pl.y; c.par = Math.random() < 0.5 ? 0 : 1;
          charge();
          c.end = c.wind + (c.phases - 1) * P.gap + P.warn + 0.4;
          break;
        case 'sanctuary': {
          // Énorme zone autour de lui, avec des bulles sûres : la 1re près du joueur, les autres au hasard.
          const nh = rage('rageHoles', P.holes), hr = rage('rageHr', P.hr), holes = [];
          const ok = (x, y) => {
            const d = Math.hypot(x - this.x, y - this.y);
            return d < P.R - hr - 10 && d > this.r + hr + 30 && G.World.isFree(x, y, 18)
                && holes.every(h => Math.hypot(h[0] - x, h[1] - y) > hr * 2.6);
          };
          for (let tries = 0; holes.length < nh && tries < 60; tries++) {
            const near = holes.length === 0 && tries < 30;
            const a = Math.random() * 6.2832, d = near ? G.U.rand(P.near[0], P.near[1]) : G.U.rand(0.3, 0.85) * P.R;
            const ox = near ? pl.x : this.x, oy = near ? pl.y : this.y;
            const x = ox + Math.cos(a) * d, y = oy + Math.sin(a) * d * 0.75;
            if (ok(x, y)) holes.push([Math.round(x), Math.round(y), hr]);
          }
          this.hazard({ kind: 'zone', x: this.x, y: this.y, r: P.R, delay: c.wind, dmg, type, color: col, holes });
          G.FX.ring(this.x, this.y, this.r, P.R, col, c.wind, 4);
          this.anim.play('Charge', { speed: 0.9 });
          c.end = c.wind + 0.4;
          break;
        }
        case 'scissors': {
          // Deux lasers de part et d'autre du joueur, qui se referment sur lui (et une paire dans son dos en rage).
          const sp = P.spin * (ai.fury ? 1.25 : 1), backs = ai.fury ? [0, Math.PI] : [0];
          for (const b of backs) for (const s of [-1, 1]) {
            this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: ang + b + s * P.open, len: P.len, w: P.w, delay: c.wind, dmg, type, color: col,
                          spin: -s * sp, active: P.active, los });
          }
          this.anim.play('Charge', { speed: 1.1 });
          c.end = c.wind + P.active + 0.2;
          break;
        }
        case 'implode': {
          // Anneaux qui se resserrent du bord vers lui (le plus large d'abord).
          for (let i = 0, r = P.reach; r > 40; i++, r -= P.step) {
            this.hazard({ kind: 'ring', x: this.x, y: this.y, r0: Math.max(0, r - P.width), r, delay: c.wind + i * P.every, dmg, type, color: col, los });
          }
          this.anim.play('Charge', { speed: 1.0 });
          c.end = c.wind + Math.ceil(P.reach / P.step) * P.every + 0.3;
          break;
        }
      }
    }

    /** Zone d'un pattern, avec la variante de sol de son type (reste, ralentit). */
    patZone(c, x, y, r, delay) {
      const P = c.pat, stay = P.stay;
      this.hazard({ kind: 'zone', x, y, r, delay, dmg: c.dmg, type: c.type, color: c.col,
                    stay, slow: !!P.slow, sdmg: stay ? c.dmg * (P.sdmg != null ? P.sdmg : G.BOSS_PATTERNS.cfg.sdmg) : 0 });
    }

    /** Un projectile de boss dans la direction a (k = × dégâts du tir, sp = vitesse ; o : { life, r } imposés). */
    shot1(a, k = 1, sp = 190, x = this.x, y = this.y, o = null) {
      const type = this.atkType;
      // (FORK : un légendaire tire plus loin : durée de vie × range / speed de cfg.legend.)
      const LG = this.legend && G.BOSS_PATTERNS && G.BOSS_PATTERNS.cfg.legend;
      const s = G.Projectiles.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: this.shotDmg() * k,
                                      r: (o && o.r) || 7, life: (o && o.life) || 2.8 * (LG ? LG.range / LG.speed : 1),
                                      friendly: false, color: '#ff7a9e', mtype: type, cat: this.cat, vis: G.VFX.forType(type) });
      if (G.Coop.isHost) G.Coop.enemyShot(s, type);
    }

    patTick(dt, pl) {
      const ai = this.ai, c = ai.cast, P = c.pat;
      c.t += dt;
      const on = c.t >= c.wind;
      switch (P.kind) {
        case 'ring':
          if (on && !c.fired) {
            c.fired = true;
            const n = ai.fury ? P.rageN : P.n;
            for (let i = 0; i < n; i++) this.shot1(c.ang + i / n * 6.2832, P.dmg, P.speed);
            this.anim.play('Shoot');
          }
          break;
        case 'spiral':
          if (on && c.t < c.wind + P.dur) {
            c.acc += dt;
            while (c.acc >= P.rate) {
              c.acc -= P.rate; c.k++;
              for (let a = 0; a < c.arms; a++) this.shot1(c.ang + c.k * P.step + a * 6.2832 / c.arms, P.dmg, P.speed);
            }
            if (!c.go) { c.go = true; this.anim.play('Shoot'); }
          }
          break;
        case 'sweep':
          while (on && c.k < c.shots && c.t >= c.wind + c.k * P.every) {
            this.shot1(c.ang - P.arc / 2 + P.arc * c.k / Math.max(1, c.shots - 1), P.dmg, P.speed);
            c.k++;
          }
          if (on && !c.go) { c.go = true; this.anim.play('Shoot'); }
          break;
        case 'trail':
          if (on && c.t < c.wind + P.dur) {
            if (!c.go) { c.go = true; this.anim.play('Attack', { speed: 1.6 }); }
            const sp = P.len / P.dur;
            c.dist = (c.dist || 0) + sp * dt;
            while (c.dist >= c.k * P.every) { this.patZone(c, this.x, this.y, P.r, 0.35); c.k++; }
            return [Math.cos(c.ang) * sp, Math.sin(c.ang) * sp, 'Walk'];
          }
          break;
        case 'quake':
          if (on && !c.go) { c.go = true; this.anim.play('Attack', { speed: 1.4 }); if (G.Camera.sees(this.x, this.y, 200)) G.Camera.kick(0.5); }
          break;
        case 'stalker':
          if (c.left > 0 && c.t >= c.next) {
            c.left--; c.next = c.t + P.every;
            this.patZone(c, pl.x, pl.y, P.r, P.delay);
          }
          break;
        case 'summon':
          if (c.t >= P.warn && !c.fired) {
            c.fired = true;
            if (G.EnemyMgr.count < G.Spawner.CAP + 15) {
              const bag = G.Enemies.bagAt(G.Game.st.time);
              const same = bag.filter(d => ((G.DEX_BY[d.dex] || {}).types || []).some(t => this.types.includes(t)));
              const list = same.length ? same : bag;
              for (const [x, y] of c.spots) {
                const e = G.Spawner.spawnAt(G.U.pick(list), x, y);
                G.FX.burst(e.x, e.y - 8, '#c47bff', 8, 90);
              }
            }
            this.anim.play('Attack');
          }
          break;
        case 'teleport':
          if (on && !c.gone) {
            c.gone = true; this.hidden = true;
            G.FX.burst(this.x, this.y - this.bodyH * 0.5, c.col, 18, 160);
            G.FX.ring(this.x, this.y, this.r, this.r * 3, c.col, 0.4, 4);
            if (G.Coop.isHost) G.Coop.broadcast(['fxr', Math.round(this.x), Math.round(this.y), Math.round(this.r * 3), c.col]);
          }
          if (c.gone && !c.back && c.t >= c.wind + P.vanish) {
            c.back = true; this.hidden = false;
            this.x = c.dest[0]; this.y = c.dest[1];
            G.FX.burst(this.x, this.y - this.bodyH * 0.5, c.col, 18, 160);
            this.anim.play('Attack', { speed: 1.4 });
          }
          break;
        case 'wall':
          if (on && !c.fired) {
            c.fired = true;
            const W = c.wall;
            for (let i = 0; i < W.n; i++) {
              if (i >= W.g0 && i < W.g0 + P.gap) continue;
              const off = (i - (W.n - 1) / 2) * P.spacing;
              this.shot1(c.ang, P.dmg, P.speed, W.ox + W.px * off, W.oy + W.py * off);
            }
            this.anim.play('Shoot');
          }
          break;
        // ---- FORK : attaques ajoutées le 02/12/2026 ----
        case 'flurry': {
          // Vitesse du joueur (lissée), pour viser où il va une fois sur deux.
          if (dt > 0) {
            const q = Math.min(1, dt * 8);
            c.vx += ((pl.x - c.lx) / dt - c.vx) * q; c.vy += ((pl.y - c.ly) / dt - c.vy) * q;
            c.lx = pl.x; c.ly = pl.y;
          }
          while (c.left > 0 && c.t >= c.next) {
            const lead = c.left % 2 ? P.lead : 0, j = 14;
            const x = pl.x + c.vx * lead + G.U.rand(-j, j), y = pl.y + c.vy * lead + G.U.rand(-j, j);
            this.hazard({ kind: 'zone', x, y, r: P.r, delay: P.delay, dmg: c.dmg, type: c.type, color: c.col });
            c.left--; c.next += P.every;
            this.anim.play('Attack', { speed: 2 });
          }
          break;
        }
        case 'shrapnel':
          if (on && !c.fired) {
            // Les boules partent en anneau (la 1re vers le joueur) et meurent pile à `split` s.
            c.fired = true; c.orbs = [];
            for (let i = 0; i < c.n; i++) {
              const a = c.ang + i / c.n * 6.2832;
              this.shot1(a, P.dmg, P.speed, this.x, this.y, { life: P.split, r: 11 });
              c.orbs.push([this.x, this.y, a]);
            }
            this.anim.play('Shoot');
          }
          if (c.fired && !c.split && c.t >= c.wind + P.split) {
            c.split = true;
            const d = P.speed * P.split;
            for (const [x0, y0, a] of c.orbs) {
              // (Une boule arrêtée par un décor n'éclate pas : on refait son trajet.)
              let blocked = false;
              for (let s = 24; s <= d && !blocked; s += 24) blocked = G.World.projectileBlock(x0 + Math.cos(a) * s, y0 + Math.sin(a) * s, 2);
              if (blocked) continue;
              const x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d, off = Math.random() * 6.2832;
              for (let k = 0; k < P.frags; k++) this.shot1(off + k / P.frags * 6.2832, P.fdmg, P.fspeed, x, y, { life: 1.4 });
              G.FX.burst(x, y - 6, c.col, 8, 140);
              if (G.Coop.isHost) G.Coop.broadcast(['fxr', Math.round(x), Math.round(y), 40, c.col]);
            }
          }
          break;
        case 'checker':
          // Une phase toutes les `gap` s : les cases d'une couleur, puis de l'autre.
          while (c.k < c.phases && c.t >= c.wind + c.k * P.gap) {
            const par = (c.par + c.k) % 2, h = (P.grid - 1) / 2;
            for (let i = 0; i < P.grid; i++) for (let j = 0; j < P.grid; j++) {
              if ((i + j) % 2 !== par) continue;
              const x = c.cx + (i - h) * P.cell, y = c.cy + (j - h) * P.cell;
              this.hazard({ kind: 'beam', x: x - P.cell / 2, y, angle: 0, len: P.cell, w: P.cell, delay: P.warn, dmg: c.dmg, type: c.type, color: c.col, vis: 'tile' });
            }
            c.k++;
            this.anim.play('Attack', { speed: 1.3 });
          }
          break;
        // ---- FORK : attaques ajoutées le 30/11/2026 ----
        case 'waves': {
          const n = ai.fury ? P.rageN : P.n;
          while (on && c.k < c.count && c.t >= c.wind + c.k * P.every) {
            const off = c.k * Math.PI / n;                 // chaque anneau décalé : on passe entre
            for (let i = 0; i < n; i++) this.shot1(c.ang + off + i / n * 6.2832, P.dmg, P.speed + c.k * P.accel);
            c.k++;
            this.anim.play('Shoot');
          }
          break;
        }
        case 'rush': {
          // Visée annoncée (trait au sol), puis charge en ligne droite ; `n` fois de suite.
          if (!c.seg && c.left > 0 && c.t >= c.next) {
            const a = Math.atan2(pl.y - this.y, pl.x - this.x);
            c.seg = { a, go: c.t + P.aim };
            this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: a, len: P.len + this.r, w: this.r * 2 + 16,
                          delay: P.aim + P.dur, dmg: c.dmg, type: c.type, color: c.col });
            this.anim.play('Charge', { speed: 1.6 });
          }
          if (c.seg && c.t >= c.seg.go) {
            if (c.t < c.seg.go + P.dur) {
              if (!c.seg.on) { c.seg.on = true; this.anim.play('Attack', { speed: 1.6 }); }
              const sp = P.len / P.dur;
              return [Math.cos(c.seg.a) * sp, Math.sin(c.seg.a) * sp, 'Walk'];
            }
            c.seg = null; c.left--; c.next = c.t + P.rest;
            if (c.left <= 0) c.end = c.t + 0.25;
          }
          break;
        }
      }
      if (c.t >= c.end) { this.hidden = false; return this.bossEnd(); }
      return [0, 0, 'Idle'];
    }

    keepsDistance() { return ['ranged', 'fan', 'beamer', 'zoner', 'healer', 'summoner'].includes(this.behavior); }

    shotDmg() { return (this.def.shotDmg || 10) * (this.dmg / this.def.dmg) * this.rampDmg(); }
    /** FORK : × dégâts pendant la furie d'un légendaire (data/boss-patterns.js : phases[].fury.dmg). */
    rampDmg() { return this.ai && this.ai.ramp ? this.ai.ramp.dmg || 1 : 1; }

    /** Disparo normal de enemigo (uno, o varios en abanico). */
    shoot(ax, ay, spread = 0, n = 1, k = 1) {
      const sp = 190, type = this.atkType;
      const base = Math.atan2(ay, ax);
      for (let i = 0; i < n; i++) {
        const a = base + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread);
        const shot = G.Projectiles.spawn({
          x: this.x, y: this.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          dmg: this.shotDmg() * k, r: 7, life: 2.4, friendly: false, color: '#ff7a9e', mtype: type, cat: this.cat,
          vis: G.VFX.forType(type)
        });
        if (G.Coop.isHost) G.Coop.enemyShot(shot, type);
      }
      this.anim.play('Shoot');
      G.FX.ring(this.x, this.y - G.LIFT, 4, 14, '#ff7a9e', 0.2, 2);
    }

    /** Zona o rayo con aviso, con la categoría de sus golpes (tu defensa que la para). */
    hazard(o) { G.Hazards.add(Object.assign({ cat: this.cat }, o)); }

    /** Lo que hace cada personalidad cuando le toca (anfitrión / solitario). */
    special(pl, dx, dy) {
      const col = G.U.TYPE_COLOR[this.atkType] || '#ff7a9e';
      switch (this.behavior) {
        case 'fan': { const n = this.def.fanN || 5; this.shoot(dx, dy, n === 3 ? 0.6 : 0.9, n, 0.65); break; }
        case 'beamer':
          // Rayo con aviso: primero se ve la franja en el suelo.
          this.hazard({ kind: 'beam', x: this.x, y: this.y, angle: Math.atan2(dy, dx), len: 360, w: 22,
                          delay: 1.0, dmg: this.shotDmg() * 1.05, type: this.atkType, color: col });
          this.anim.play('Charge', { speed: 1.2 });
          break;
        case 'zoner': {
          const n = G.U.randInt(1, this.def.zones || 3);
          for (let i = 0; i < n; i++) {
            this.hazard({ kind: 'zone', x: pl.x + (i ? G.U.rand(-70, 70) : 0), y: pl.y + (i ? G.U.rand(-55, 55) : 0), r: 44,
                            delay: 1.2, dmg: this.shotDmg() * 0.95, type: this.atkType, color: col });
          }
          this.anim.play('Shoot');
          break;
        }
        case 'healer': this.healAround(); break;
        case 'summoner': this.summon(); break;
        default: this.shoot(dx, dy);
      }
    }

    healAround() {
      // 7 % de la vida (era 15 %: con varios curanderos curaban más de lo que
      // pegabas), y más cuanto más fuerte pegas, pero cada vez menos: con el
      // doble de ataque cura un 27 % más, con 10 veces más un 124 %, y como
      // mucho ×2,5. (Como los enemigos que tienen más vida si haces más daño.)
      const pow = Math.max(1, ...G.Game.everyone().map(p => (p.atk > 0 && p.baseAtk > 0 ? p.atk / p.baseAtk : 1)));
      const k = 0.07 * Math.min(2.5, Math.pow(pow, 0.35));
      let n = 0;
      for (const e of G.EnemyMgr.queryCircle(this.x, this.y, 150)) {
        if (e.dead || e.hp >= e.maxHp) continue;
        // A un jefe, como mucho lo que le quitas en 0,4 s: así nunca se vuelve inmatable.
        const heal = e.maxHp * k;
        e.hp = Math.min(e.maxHp, e.hp + (e.boss ? Math.min(heal, bossDps(e) * BOSS_HEAL_S) : heal));
        G.FX.burst(e.x, e.y - e.bodyH * 0.6, '#7dffb0', 5, 60);
        n++;
      }
      this.anim.play('Charge');
      G.FX.ring(this.x, this.y, 8, 150, '#5fe08a', 0.5, 3);
      if (G.Coop.isHost) G.Coop.broadcast(['fxr', Math.round(this.x), Math.round(this.y), 150, '#5fe08a']);
      if (n && G.Camera.sees(this.x, this.y, 0)) G.Audio.sfx('heal');
    }

    castShields() {
      const near = G.EnemyMgr.queryCircle(this.x, this.y, 160).filter(e => !e.dead)
        .sort((a, b) => G.U.dist2(a.x, a.y, this.x, this.y) - G.U.dist2(b.x, b.y, this.x, this.y)).slice(0, 6);
      // A un jefe, el escudo es lo que le quitas en 1,2 s (no un 35 % de su vida
      // enorme), y uno cada 6 s aunque haya varios escuderos (shieldT empieza en 8).
      for (const e of near) {
        if (e.boss && e.shieldT > 2) continue;
        const s = e.boss ? Math.min(e.maxHp * 0.35, bossDps(e) * BOSS_SHIELD_S) : e.maxHp * 0.35;
        e.shield = Math.max(e.shield, s); e.shieldT = 8;
      }
      this.anim.play('Charge');
      G.FX.ring(this.x, this.y, 8, 160, '#7fc8ff', 0.5, 3);
      if (G.Coop.isHost) G.Coop.broadcast(['fxr', Math.round(this.x), Math.round(this.y), 160, '#7fc8ff']);
    }

    summon() {
      this.minions = this.minions.filter(m => !m.dead && G.EnemyMgr.get(m.id));
      // Con el tope general de enemigos (menos Pokémon en pantalla), con un pequeño margen.
      if (this.minions.length >= 4 || G.EnemyMgr.count > G.Spawner.CAP + 15) return;
      const dex = this.def.minion || this.dex;
      const mon = G.DEX_BY[dex];
      const def = { dex, name: mon ? mon.name : '', hp: Math.round(this.def.hp * 0.35), spd: Math.round(this.def.spd * 1.1),
                    dmg: Math.round(this.def.dmg * 0.6), xp: Math.max(1, Math.round(this.def.xp * 0.25)), behavior: 'chase' };
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * 6.2832;
        const m = new Enemy(def, this.x + Math.cos(a) * 30, this.y + Math.sin(a) * 22, this.sc || { hp: 1, spd: 1, dmg: 1 });
        G.EnemyMgr.add(m);
        this.minions.push(m);
        G.FX.burst(m.x, m.y - 8, '#c47bff', 8, 90);
      }
      this.anim.play('Charge');
      G.FX.ring(this.x, this.y, 8, 50, '#c47bff', 0.4, 3);
    }

    startFuse() {
      this.phase = 'fuse'; this.pt = 1.0;
      this.hazard({ kind: 'zone', x: this.x, y: this.y, r: 62, delay: 1.0, dmg: this.dmg * 1.4, type: this.atkType, color: '#ff7b3d', boom: true });
    }

    startJump(pl) {
      const tx = pl.x, ty = pl.y;
      this.jump = { sx: this.x, sy: this.y, tx, ty, t: -0.45, dur: 0.6 };
      this.anim.play('Charge', { speed: 1.4 });
      this.hazard({ kind: 'zone', x: tx, y: ty, r: 50, delay: 1.05, dmg: this.dmg * 1.2, type: this.atkType,
                      color: G.U.TYPE_COLOR[this.atkType] || '#ff7a9e' });
    }

    /** Salto: se agacha, vuela en arco y cae donde estabas. */
    updateJump(dt) {
      const j = this.jump;
      j.t += dt;
      if (j.t < 0) { this.anim.loop('Idle'); return; }
      const k = Math.min(1, j.t / j.dur);
      this.x = j.sx + (j.tx - j.sx) * k;
      this.y = j.sy + (j.ty - j.sy) * k;
      this.jumpLift = Math.sin(k * Math.PI) * 46;
      this.anim.dir = G.Sprites.dirFromAngle(Math.atan2(j.ty - j.sy, j.tx - j.sx));
      if (k >= 1) {
        this.jump = null; this.jumpLift = 0;
        if (!this.flying) G.World.collide(this);
        this.anim.play('Attack', { speed: 1.4 });
      }
    }

    /** Lo llama combat.js cuando te toca: anima el golpe. */
    strike(pl) {
      if (!this.anim.busy()) {
        this.anim.dir = G.Sprites.dirFromAngle(Math.atan2(pl.y - this.y, pl.x - this.x));
        this.anim.play('Attack', { speed: 1.5 });
      }
    }

    draw(ctx) {
      if (this.hidden && !this.dead) return;             // FORK : téléportation d'un boss
      const alpha = this.dead ? G.U.clamp(this.fade / 0.5, 0, 1) : 1;
      if (alpha <= 0) return;
      if (this.egg) { this.drawEgg(ctx, alpha); return; }

      const gold = this.golden || this.behavior === 'thief' || (this.remote && !this.boss && G.Events.golden);
      if ((this.boss || this.shiny || gold) && !this.dead) {
        ctx.save();
        ctx.globalAlpha = (gold && !this.boss ? 0.32 : 0.22) + Math.sin(this.bob * 0.5) * 0.06;
        ctx.fillStyle = this.ai && this.ai.fury ? '#ff4a4a' : this.shiny ? '#9ae6ff' : gold ? '#ffd23f' : '#ffd95e';
        ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * 1.6, this.r * 0.6, 0, 0, 6.2832); ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      // FORK (fluidité) : en qualité basse, pas d'ombre sous les ennemis ordinaires (G.FORK.perf.shadowFx).
      if (this.boss || G.Settings.fx >= SHADOW_FX) G.Sprites.drawShadow(ctx, this.dex, this.x, this.y, this.scale);
      // Los que flotan ya van en el aire en su sprite: sólo se mecen un poco.
      // (Y los que saltan, en arco.)
      const lift = (this.flying && !this.boss ? 1 + Math.sin(this.bob) * 1.5 : 0) + (this.jumpLift || 0);
      this.anim.draw(ctx, this.x, this.y - lift, { flash: this.flash > 0, alpha });
      ctx.restore();

      if (this.dead) return;
      // Aturdido: estrellitas girando sobre la cabeza.
      if (this.stunT > 0) {
        const now = performance.now() / 1000;
        for (let i = 0; i < 3; i++) {
          const a = now * 5 + i * 2.094;
          G.VFX.draw(ctx, 'star', 'electric', this.x + Math.cos(a) * 9, this.y - lift - this.bodyH - 6 + Math.sin(a) * 3, { scale: 0.6 });
        }
      }

      // Dormido: zetas que suben (en cooperativo, del anfitrión: bit 16).
      if (this.sleepT > 0 || (this.net && this.net.st & 16)) {
        const now = performance.now() / 1000;
        ctx.save();
        ctx.textAlign = 'center';
        for (let i = 0; i < 2; i++) {
          const k = (now * 0.7 + i * 0.5) % 1;
          ctx.globalAlpha = 1 - k;
          ctx.font = '700 ' + (7 + k * 5).toFixed(1) + 'px Pixelify,"Segoe UI",sans-serif';
          ctx.fillStyle = '#c9b8ff'; ctx.strokeStyle = '#1b1528'; ctx.lineWidth = 2;
          const zx = this.x + 6 + k * 8, zy = this.y - lift - this.bodyH - 4 - k * 14;
          ctx.strokeText('Z', zx, zy); ctx.fillText('Z', zx, zy);
        }
        ctx.restore();
      }

      // FORK : boss d'arène programmée (Éthernatos Infinimax) : aura de sa couleur, en permanence.
      if (this.aura) {
        ctx.save();
        const q = 0.5 + Math.sin(performance.now() / 160) * 0.5;
        ctx.globalAlpha = 0.18 + q * 0.14;
        ctx.fillStyle = this.aura;
        ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * (2.2 + q * 0.3), this.r * (0.9 + q * 0.12), 0, 0, 6.2832); ctx.fill();
        ctx.restore();
      }
      // FORK : légendaire en recharge entre deux phases : aura dorée qui pulse (invulnérable).
      if (this.recharge > 0 || (this.net && this.net.st & 32)) {
        ctx.save();
        const p = 0.5 + Math.sin(performance.now() / 90) * 0.5;
        ctx.globalAlpha = 0.25 + p * 0.3;
        ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3 + p * 2;
        ctx.fillStyle = 'rgba(255,210,63,.16)';
        ctx.beginPath(); ctx.ellipse(this.x, this.y - this.bodyH * 0.45, this.r * (1.7 + p * 0.25), this.bodyH * (0.75 + p * 0.1), 0, 0, 6.2832);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      // Escudo: burbuja azul.
      if (this.shield > 0 || (this.net && this.net.st & 4)) {
        ctx.save();
        ctx.globalAlpha = 0.35 + Math.sin(this.bob) * 0.08;
        ctx.strokeStyle = '#9fd8ff'; ctx.lineWidth = 2;
        ctx.fillStyle = 'rgba(127,200,255,.14)';
        ctx.beginPath(); ctx.ellipse(this.x, this.y - this.bodyH * 0.45, this.r * 1.5, this.bodyH * 0.65, 0, 0, 6.2832);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      if (this.burn > 0 || this.poison > 0 || (this.net && this.net.st & 3)) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = this.burn > 0 || (this.net && this.net.st & 1) ? '#ff8a3d' : '#c86bdc';
        ctx.beginPath(); ctx.ellipse(this.x, this.y, this.r * 1.2, this.r * 0.5, 0, 0, 6.2832); ctx.fill();
        ctx.restore();
      }

      // Apoyos: icono encima, para saber a quién ir primero.
      const SUP = { healer: 'heart', shielder: 'shield', summoner: 'friends' };
      if (SUP[this.behavior]) G.Icons.draw(ctx, SUP[this.behavior], Math.round(this.x - 6), Math.round(this.y - this.bodyH - (this.hp < this.maxHp ? 26 : 18)), 12);

      this.drawHpBar(ctx);
    }

    drawHpBar(ctx) {
      if (this.boss || this.egg || this.hp < this.maxHp) {
        const w = this.boss ? 90 : this.egg ? 44 : Math.max(22, this.r * 2);
        const y = this.y - this.bodyH - 10;
        ctx.fillStyle = 'rgba(0,0,0,.6)';
        ctx.fillRect(this.x - w / 2, y, w, 3.4);
        ctx.fillStyle = this.boss ? '#ffcb3d' : '#ff5f6d';
        ctx.fillRect(this.x - w / 2, y, w * Math.max(0, this.hp / this.maxHp), 3.4);
      }
    }

    /** FORK : œuf de nid : se fêle avec ses PV, tremble quand il va céder ; coquille cassée en tombant. */
    drawEgg(ctx, alpha) {
      const k = this.hp / this.maxHp, stage = this.dead ? 3 : k > 0.66 ? 0 : k > 0.33 ? 1 : 2;
      const img = G.Tiles.propSprite(0, 'egg', G.Tiles.eggKind(this.types[0], stage));
      const P = G.Sprites.PX, w = img.width * P, h = img.height * P;
      const wob = this.dead ? 0 : Math.sin(this.bob * (stage === 2 ? 3 : 0.7)) * (stage === 2 ? 1.6 : 0.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath(); ctx.ellipse(this.x, this.y, 15, 5, 0, 0, 6.2832); ctx.fill();
      const x = Math.round(this.x - w / 2 + wob), y = Math.round(this.y - h + 2);
      ctx.drawImage(img, x, y, w, h);
      if (this.flash > 0) { ctx.globalAlpha = 0.6 * alpha; ctx.drawImage(G.Sprites.white(img), x, y, w, h); }
      ctx.restore();
      if (!this.dead) this.drawHpBar(ctx);
    }
  }

  // ---------------- gestor ----------------

  G.Enemy = Enemy;

  G.EnemyMgr = (() => {
    let list = [];            // vivos
    let corpses = [];         // cayendo / desvaneciéndose
    const CELL = 52;
    const grid = new Map();

    const byId = new Map();
    function clear() { list = []; corpses = []; grid.clear(); byId.clear(); }
    function all() { return list; }
    function add(e) {
      // FORK : difficulté (data/difficulty.js) — vie, dégâts (tirs et zones en découlent) et XP,
      // une seule fois par ennemi (au retour d'une faille, les ennemis mis de côté reviennent ici).
      if (!e.remote && !e.pvp && !e.arceus && !e.diffDone) {
        e.diffDone = true;
        const { hp: kh, dmg: kd } = G.Diff.mulsFor(e);
        if (kh !== 1) { e.maxHp = Math.max(1, Math.round(e.maxHp * kh)); e.hp = Math.max(1, Math.round(e.hp * kh)); }
        if (kd !== 1) e.dmg *= kd;
        e.xp = Math.max(1, Math.round(e.xp * G.Diff.xpMul));   // (FORK : xpMul, plus reward)
      }
      list.push(e);
      byId.set(e.id, e);
      if (G.Coop.isHost && !e.pvp) G.Coop.enemyAdded(e);
      return e;
    }
    function get(id) { return byId.get(id); }

    /** Copia local de un enemigo del anfitrión (cooperativo). */
    function addRemote(o) {
      if (byId.has(o.id)) return byId.get(o.id);
      const def = { dex: o.dex, hp: o.hp, spd: 0, dmg: o.dmg, xp: 0, behavior: o.beh || 'remote' };
      const e = new Enemy(def, o.x, o.y, { hp: 1, spd: 1, dmg: 1 }, o.boss);
      e.id = o.id;
      e.remote = true;
      if (o.shiny) e.makeShiny();
      e.maxHp = o.hp; e.hp = o.hp;
      if (o.beh === 'arceus') G.Judgment.dress(e);
      if (o.beh === 'egg') e.eggify();               // FORK : œuf d'un nid (systems/landmarks.js)
      if (o.sc) e.resize(o.sc);                      // FORK : taille donnée par un événement (ou boss géant)
      e.net = { x: o.x, y: o.y, vx: 0, vy: 0, age: 0, dir: 0, anim: 0, st: 0 };
      list.push(e);
      byId.set(e.id, e);
      return e;
    }

    // --- arena de la grieta ---
    let stashed = null;

    /** Guarda los enemigos del mapa mientras dura la arena. */
    function stash() {
      stashed = list.filter(e => !e.dead);
      for (const e of stashed) byId.delete(e.id);
      list = []; corpses = [];
    }

    /** Al volver: quita los de la arena y devuelve los del mapa (avisando a los demás). */
    function restore() {
      for (const e of list) { byId.delete(e.id); if (G.Coop.isHost) G.Coop.enemyGone(e, false); }
      list = []; corpses = [];
      for (const e of stashed || []) add(e);
      stashed = null;
    }

    /** Invitado: borra las copias (llegarán otra vez del anfitrión). */
    function clearRemote() {
      for (const e of list) if (e.remote) byId.delete(e.id);
      list = list.filter(e => !e.remote);
      corpses = corpses.filter(e => !e.remote);
    }

    /** Quita una copia (el anfitrión dice que ha caído o que se ha alejado). */
    function removeRemote(id, died) {
      const e = byId.get(id);
      if (!e) return;
      byId.delete(id);
      if (died) { e.die(); G.Progress.kill(e); }
      const i = list.indexOf(e);
      if (i >= 0) list.splice(i, 1);
      if (died) corpses.push(e);
    }

    function key(cx, cy) { return cx * 73856093 ^ cy * 19349663; }

    function rebuildGrid() {
      grid.clear();
      for (const e of list) {
        if (e.dead) continue;
        const k = key(Math.floor(e.x / CELL), Math.floor(e.y / CELL));
        let b = grid.get(k);
        if (!b) grid.set(k, b = []);
        b.push(e);
      }
    }

    /** Enemigos vivos cuyo círculo toca este círculo (reutiliza `out` si se pasa). */
    function queryCircle(x, y, r, out) {
      if (out) out.length = 0; else out = [];
      const c0x = Math.floor((x - r) / CELL) - 1, c1x = Math.floor((x + r) / CELL) + 1;
      const c0y = Math.floor((y - r) / CELL) - 1, c1y = Math.floor((y + r) / CELL) + 1;
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const b = grid.get(key(cx, cy));
          if (!b) continue;
          for (let i = 0; i < b.length; i++) {
            const e = b[i];
            if (e.dead) continue;
            const rr = r + e.r;
            if (G.U.dist2(x, y, e.x, e.y) <= rr * rr) out.push(e);
          }
        }
      }
      return out;
    }

    function forCircle(x, y, r, fn) {
      const c0x = Math.floor((x - r) / CELL) - 1, c1x = Math.floor((x + r) / CELL) + 1;
      const c0y = Math.floor((y - r) / CELL) - 1, c1y = Math.floor((y + r) / CELL) + 1;
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const b = grid.get(key(cx, cy));
          if (!b) continue;
          for (let i = 0; i < b.length; i++) {
            const e = b[i];
            if (e.dead) continue;
            const rr = r + e.r;
            if (G.U.dist2(x, y, e.x, e.y) <= rr * rr) fn(e);
          }
        }
      }
    }

    function someInCircle(x, y, r, pred) {
      const c0x = Math.floor((x - r) / CELL) - 1, c1x = Math.floor((x + r) / CELL) + 1;
      const c0y = Math.floor((y - r) / CELL) - 1, c1y = Math.floor((y + r) / CELL) + 1;
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const b = grid.get(key(cx, cy));
          if (!b) continue;
          for (let i = 0; i < b.length; i++) {
            const e = b[i];
            if (e.dead) continue;
            const rr = r + e.r;
            if (G.U.dist2(x, y, e.x, e.y) <= rr * rr && (!pred || pred(e))) return true;
          }
        }
      }
      return false;
    }

    /** Enemigo más cercano a (x, y) dentro de maxDist, usando la rejilla espacial. */
    function nearestIn(x, y, maxDist, ghost = false, pred = null) {
      let best = null, bd = maxDist * maxDist;
      const shield = G.Judgment && G.Judgment.shielded;
      if (list.length <= 48) {
        for (let i = 0; i < list.length; i++) {
          const e = list[i];
          if (e.dead || (e.arceus && shield) || (ghost && e.pvp) || (pred && !pred(e))) continue;
          const d = G.U.dist2(x, y, e.x, e.cy());
          if (d < bd) { bd = d; best = e; }
        }
        return best;
      }
      const cx0 = Math.floor(x / CELL), cy0 = Math.floor(y / CELL);
      const maxRad = Math.ceil(maxDist / CELL) + 1;
      const check = b => {
        if (!b) return;
        for (let i = 0; i < b.length; i++) {
          const e = b[i];
          if (e.dead || (e.arceus && shield) || (ghost && e.pvp) || (pred && !pred(e))) continue;
          const d = G.U.dist2(x, y, e.x, e.cy());
          if (d < bd) { bd = d; best = e; }
        }
      };
      check(grid.get(key(cx0, cy0)));
      for (let rad = 1; rad <= maxRad; rad++) {
        if (best && (rad - 1) * CELL - 60 > Math.sqrt(bd)) break;
        for (let cx = cx0 - rad; cx <= cx0 + rad; cx++) {
          check(grid.get(key(cx, cy0 - rad)));
          check(grid.get(key(cx, cy0 + rad)));
        }
        for (let cy = cy0 - rad + 1; cy <= cy0 + rad - 1; cy++) {
          check(grid.get(key(cx0 - rad, cy)));
          check(grid.get(key(cx0 + rad, cy)));
        }
      }
      return best;
    }

    function separate(dt) {
      for (const e of list) {
        if (e.dead || e.pvp || e.egg) continue;          // (FORK : un œuf de nid ne se fait pas pousser)
        const cx = Math.floor(e.x / CELL), cy = Math.floor(e.y / CELL);
        let px = 0, py = 0, n = 0;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            const b = grid.get(key(cx + i, cy + j));
            if (!b) continue;
            for (const o of b) {
              if (o === e || o.dead) continue;
              const min = (e.r + o.r) * 0.82;
              const dx = e.x - o.x, dy = e.y - o.y;
              const d2 = dx * dx + dy * dy;
              if (d2 > min * min || d2 < 1e-4) continue;
              const d = Math.sqrt(d2);
              const f = (min - d) / min;
              px += (dx / d) * f; py += (dy / d) * f;
              if (++n > 6) break;
            }
          }
        }
        if (n) {
          e.x += px * 42 * dt;
          e.y += py * 42 * dt;
          if (!e.flying) G.World.collide(e);
        }
      }
    }

    /** El jugador vivo más cercano (los caídos no atraen a nadie). */
    function nearestPlayer(players, x, y) {
      let best = null, bd = Infinity;
      for (const p of players) {
        if (p.dead) continue;
        const d = G.U.dist2(x, y, p.x, p.y);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    }

    /**
     * @param players  [jugador local, ...compañeros]. Las estadísticas de la
     *                 run (derrotados, jefes) se apuntan en el primero.
     */
    // Segundos que un rezagado tiene que llevar fuera de la vista antes de volver por delante.
    const LAG_T = 2.5;
    const BOSS_FAR = 2500;    // jefe más lejos que esto de todos: se ha perdido (ver update)

    function update(dt, players) {
      if (!Array.isArray(players)) players = [players];
      const pl = players[0];
      // Velocidad suavizada de cada jugador (vale también para los compañeros).
      for (const p of players) {
        if (p._px != null && dt > 0) {
          const k = Math.min(1, dt * 5);
          p._vx += ((p.x - p._px) / dt - p._vx) * k; p._vy += ((p.y - p._py) / dt - p._vy) * k;
          if (Math.abs(p.x - p._px) > 200 || Math.abs(p.y - p._py) > 200) p._vx = p._vy = 0;    // teletransporte
        } else { p._vx = 0; p._vy = 0; }
        p._px = p.x; p._py = p.y;
      }
      rebuildGrid();
      for (const e of list) {
        if (e.pvp) continue;                     // FORK : le rival du duel suit son Pokémon (duel.js)
        if (e.remote) e.netUpdate(dt);
        // FORK (event-engine.js) : `target` = un leurre (l'œuf à défendre) qu'il attaque à la place.
        else {
          const dec = !e.boss && !e.arceus && G.Combat && G.Combat.nearestDecoy ? G.Combat.nearestDecoy(e.x, e.y, 240) : null;
          e.update(dt, e.target && !e.target.dead ? e.target : dec || nearestPlayer(players, e.x, e.y) || pl);
        }
      }
      if (!G.Coop.active || G.Coop.isHost) separate(dt);
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        if (e.remote || e.pvp) continue;
        if (e.dead) {
          pl.kills++;
          if (pl.abil && pl.abil.kill) pl.abil.kill(pl, e);     // Autoestima y parecidas
          if (e.boss && !e.judge) pl.bosses++;
          if (!e.egg) G.Progress.kill(e);                 // (FORK : un œuf n'est pas un Pokémon vaincu)
          corpses.push(e);
          list.splice(i, 1);
          byId.delete(e.id);
          if (G.Coop.isHost) G.Coop.enemyGone(e, true);
          continue;
        }
        const near = nearestPlayer(players, e.x, e.y) || pl;
        // FORK (event-engine.js) : fin de course ou de fuite : s'en va sans rien lâcher.
        if (e.fleeT != null && (e.fleeT -= dt) <= 0) e.vanish = true;
        if (e.vanish) {
          if (G.Camera.sees(e.x, e.y, 40)) G.FX.burst(e.x, e.y - e.bodyH * 0.5, '#e8eef8', 8, 90);
          list.splice(i, 1); byId.delete(e.id);
          if (G.Coop.isHost) G.Coop.enemyGone(e, false);
          continue;
        }
        // El duende del tesoro se escapa si no lo atrapas a tiempo.
        if (e.behavior === 'thief' && (e.life -= dt) <= 0) {
          G.FX.burst(e.x, e.y - 10, '#ffd23f', 16, 140);
          G.Spawner.say('¡' + e.name + ' se ha escapado!', 2.4);
          list.splice(i, 1); byId.delete(e.id);
          if (G.Coop.isHost) G.Coop.enemyGone(e, false);
          continue;
        }
        // Jefe lejísimos de todos (salió junto a un compañero que aún volvía de la
        // grieta, o se quedó atrás): a los 4 s vuelve a salir cerca, fuera de la vista.
        // Si no, no se le encontraba y, con un jefe vivo, no salen grietas.
        if (e.boss && !e.judge && !G.Rift.inArena) {
          e.lagT = G.U.dist2(e.x, e.y, near.x, near.y) > BOSS_FAR * BOSS_FAR ? e.lagT + dt : 0;
          if (e.lagT > 4) { e.lagT = 0; G.Spawner.ahead(e, near); }
        }
        if (e.boss || e.shiny || e.arceus || e.evTag || G.Rift.inArena) continue;   // (FORK : ni ceux d'un événement)
        // Rezagados: los que se quedan atrás mientras corres y llevan un rato
        // FUERA DE LA VISTA (de todos) vuelven a salir por delante de ti. Así
        // no se puede huir sin más, y nunca desaparece uno que estés viendo.
        const d2 = G.U.dist2(e.x, e.y, near.x, near.y);
        const R = G.Camera.outerRadius() + 40;
        const unseen = d2 > R * R && !G.Camera.sees(e.x, e.y, 60);
        const sp = Math.hypot(near._vx || 0, near._vy || 0);
        const behind = sp > 40 && ((e.x - near.x) * near._vx + (e.y - near.y) * near._vy) < -0.2 * Math.sqrt(d2) * sp;
        if (unseen && behind) e.lagT += dt;
        else if (!unseen) e.lagT = 0;
        if ((unseen && e.lagT > LAG_T) || d2 > 1400 * 1400) {
          e.lagT = 0;
          if (!G.Spawner.ahead(e, near)) { list.splice(i, 1); byId.delete(e.id); if (G.Coop.isHost) G.Coop.enemyGone(e, false); }
        }
      }
      for (let i = corpses.length - 1; i >= 0; i--) {
        if (corpses[i].remote) corpses[i].netUpdate(dt); else corpses[i].update(dt, pl);
        if (corpses[i].fade <= 0) corpses.splice(i, 1);
      }
      if (corpses.length > 120) corpses.splice(0, corpses.length - 120);
    }

    /** Lo que hay que dibujar ordenado por Y junto al resto de la escena. */
    function drawables(cam) {
      const out = [];
      for (const e of corpses) if (cam.sees(e.x, e.y, 80)) out.push(e);
      for (const e of list) if (!e.arceus && !e.pvp && cam.sees(e.x, e.y, 80)) out.push(e);   // (Arceus lo dibuja judgment.js)
      return out;
    }

    function bossAlive() { return list.some(e => e.boss && !e.dead); }
    function shinies() { return list.filter(e => e.shiny && !e.dead); }

    return { clear, all, add, get, addRemote, removeRemote, stash, restore, clearRemote, update, drawables, queryCircle, forCircle, someInCircle, nearestIn, rebuildGrid, bossAlive, shinies, nearestPlayer,
             get count() { return list.length; } };
  })();
})();
