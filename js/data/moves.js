/* ============ moves.js — catálogo de movimientos ============
 *
 * kind (comportamiento, implementado en systems/combat.js):
 *   projectile  dispara `count` proyectiles al enemigo más cercano
 *   melee       golpe en arco alrededor del Pokémon
 *   beam        rayo recto que atraviesa todo lo que pilla
 *   orbit       orbes que giran alrededor mientras el movimiento está activo
 *   nova        ráfaga radial en todas las direcciones
 *   aura        círculo de daño continuo alrededor
 *   buff        potencia al propio Pokémon (acumulable, caduca)
 *   ---- desde 2026-10-10 (mismos gráficos, otra forma de jugar) ----
 *   boomerang   sale hacia el enemigo y vuelve a ti, golpeando a la ida y a la vuelta
 *   chain       golpea a uno y salta a los `count` siguientes más cercanos
 *   mine        minas en el suelo que estallan al pisarlas
 *   meteor      caen `count` meteoros sobre enemigos cercanos (avisa la sombra)
 *   turret      deja algo que dispara solo durante `dur` segundos
 *   dash        cruzas hacia el enemigo golpeando todo el camino (sin recibir daño)
 *   trail       vas dejando charcos que dañan a lo que los pisa
 *   cone        muchos disparos cortos en abanico (aliento, chorro...)
 *   ---- desde 2026-10-19 (más ataques por tipo; mismos gráficos) ----
 *   homing      proyectiles que persiguen al enemigo
 *   bounce      un proyectil que rebota de enemigo en enemigo `bounce` veces
 *   charge      se carga `charge` s y sale un rayo enorme
 *   spin        giras golpeando todo alrededor `count` veces seguidas
 *   quake       una onda avanza por el suelo en línea: `count` explosiones
 *   vortex      un remolino atrae a los enemigos a su centro y les va dañando
 *   shove       onda alrededor que daña y aparta a los enemigos
 *   stun        zona con aviso que daña y deja aturdidos (quietos) `stun` s
 *
 * Sólo el movimiento ACTIVO se ejecuta. Se cambia con 1-4 / Q / E.
 *
 * El icono no se guarda aquí: G.Icons lo compone (emblema del tipo +
 * insignia de la familia), ver ui/icons.js.
 *
 * Las mejoras (lvl 1 -> 5) salen de una escalera común por `kind`:
 *   mods multiplicativos -> dmg, cd, speed, radius, dur, amount, arc
 *   mods aditivos        -> count, pierce, stacks
 */
(() => {
  const LADDERS = {
    projectile: [
      { t: '+1 proyectil',                  m: { count: 1, spread: 1.4 } },
      { t: '+45% daño',                     m: { dmg: 1.45 } },
      { t: '-25% recarga',                  m: { cd: 0.75 } },
      { t: '+1 proyectil y +1 perforación',   m: { count: 1, pierce: 1, spread: 1.2 } }
    ],
    melee: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+25% alcance',                  m: { radius: 1.25 } },
      { t: '-25% recarga',                  m: { cd: 0.75 } },
      { t: 'Golpea en 360° y +50% daño',    m: { arc: 9, dmg: 1.50 } }
    ],
    beam: [
      { t: '+45% daño',                     m: { dmg: 1.45 } },
      { t: '+30% alcance y grosor',         m: { radius: 1.30, width: 1.30 } },
      { t: '-25% recarga',                  m: { cd: 0.75 } },
      { t: '+50% daño',                     m: { dmg: 1.50 } }
    ],
    orbit: [
      { t: '+1 orbe',                       m: { count: 1 } },
      { t: '+55% daño',                     m: { dmg: 1.55 } },
      { t: '+25% radio y gira más rápido',  m: { radius: 1.25, speed: 1.35 } },
      { t: '+1 orbe y +55% daño',           m: { count: 1, dmg: 1.55 } }
    ],
    nova: [
      { t: '+4 proyectiles',                m: { count: 4 } },
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '-25% recarga',                  m: { cd: 0.75 } },
      { t: '+4 proyectiles y +1 perforación', m: { count: 4, pierce: 1 } }
    ],
    aura: [
      { t: '+30% radio',                    m: { radius: 1.30 } },
      { t: '+45% daño',                     m: { dmg: 1.45 } },
      { t: 'Golpea un 40% más a menudo',    m: { cd: 0.70 } },
      { t: '+30% radio y +50% daño',        m: { radius: 1.30, dmg: 1.50 } }
    ],
    boomerang: [
      { t: '+1 bumerán',                    m: { count: 1 } },
      { t: '+45% daño',                     m: { dmg: 1.45 } },
      { t: '+30% alcance',                  m: { radius: 1.30 } },
      { t: '+1 bumerán y +40% daño',        m: { count: 1, dmg: 1.40 } }
    ],
    chain: [
      { t: '+2 saltos',                     m: { count: 2 } },
      { t: '+45% daño',                     m: { dmg: 1.45 } },
      { t: '-25% recarga',                  m: { cd: 0.75 } },
      { t: '+2 saltos y +40% daño',         m: { count: 2, dmg: 1.40 } }
    ],
    mine: [
      { t: '+1 mina',                       m: { count: 1 } },
      { t: '+50% daño',                     m: { dmg: 1.50 } },
      { t: '+30% radio de explosión',       m: { radius: 1.30 } },
      { t: '+1 mina y -25% recarga',        m: { count: 1, cd: 0.75 } }
    ],
    meteor: [
      { t: '+1 meteoro',                    m: { count: 1 } },
      { t: '+45% daño',                     m: { dmg: 1.45 } },
      { t: '+30% radio',                    m: { radius: 1.30 } },
      { t: '+2 meteoros y -20% recarga',    m: { count: 2, cd: 0.80 } }
    ],
    turret: [
      { t: '+50% daño',                     m: { dmg: 1.50 } },
      { t: 'Dispara un 35% más rápido',     m: { rate: 0.74 } },
      { t: '+1 a la vez',                   m: { count: 1 } },
      { t: '+50% duración y +40% daño',     m: { dur: 1.50, dmg: 1.40 } }
    ],
    dash: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+30% distancia',                m: { radius: 1.30 } },
      { t: '-25% recarga',                  m: { cd: 0.75 } },
      { t: '+60% daño y más ancho',         m: { dmg: 1.60, width: 1.40 } }
    ],
    trail: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+40% duración',                 m: { dur: 1.40 } },
      { t: 'Charcos un 30% más grandes',    m: { radius: 1.30 } },
      { t: '+50% daño y +30% radio',        m: { dmg: 1.50, radius: 1.30 } }
    ],
    cone: [
      { t: '+3 disparos',                   m: { count: 3 } },
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+30% alcance',                  m: { life: 1.30 } },
      { t: '+3 disparos y +1 perforación',  m: { count: 3, pierce: 1 } }
    ],
    homing: [
      { t: '+1 proyectil',                  m: { count: 1, spread: 1.3 } },
      { t: '+45% daño',                     m: { dmg: 1.45 } },
      { t: '-25% recarga',                  m: { cd: 0.75 } },
      { t: '+1 proyectil y +40% daño',      m: { count: 1, dmg: 1.40 } }
    ],
    bounce: [
      { t: '+1 rebote',                     m: { bounce: 1 } },
      { t: '+45% daño',                     m: { dmg: 1.45 } },
      { t: '-25% recarga',                  m: { cd: 0.75 } },
      { t: '+1 proyectil y +1 rebote',      m: { count: 1, bounce: 1, spread: 1.3 } }
    ],
    charge: [
      { t: '+45% daño',                     m: { dmg: 1.45 } },
      { t: '+30% alcance y grosor',         m: { radius: 1.30, width: 1.30 } },
      { t: 'Carga más rápido y -20% recarga', m: { charge: 0.7, cd: 0.8 } },
      { t: '+50% daño',                     m: { dmg: 1.50 } }
    ],
    spin: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+25% radio',                    m: { radius: 1.25 } },
      { t: '+1 vuelta',                     m: { count: 1 } },
      { t: '-25% recarga y +30% daño',      m: { cd: 0.75, dmg: 1.30 } }
    ],
    quake: [
      { t: '+2 ondas',                      m: { count: 2 } },
      { t: '+45% daño',                     m: { dmg: 1.45 } },
      { t: '+25% tamaño',                   m: { radius: 1.25 } },
      { t: '-25% recarga y +2 ondas',       m: { cd: 0.75, count: 2 } }
    ],
    vortex: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+30% radio',                    m: { radius: 1.30 } },
      { t: '+50% duración',                 m: { dur: 1.50 } },
      { t: 'Atrae más fuerte y +40% daño',  m: { pull: 1.40, dmg: 1.40 } }
    ],
    shove: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+25% radio',                    m: { radius: 1.25 } },
      { t: '-25% recarga',                  m: { cd: 0.75 } },
      { t: '+50% empuje y +40% daño',       m: { knock: 1.50, dmg: 1.40 } }
    ],
    stun: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+25% radio',                    m: { radius: 1.25 } },
      { t: '+50% aturdimiento',             m: { stun: 1.50 } },
      { t: '-25% recarga y +30% daño',      m: { cd: 0.75, dmg: 1.30 } }
    ],
    buff: [
      { t: '+1 acumulación máxima',         m: { stacks: 1 } },
      { t: '+40% potencia',                 m: { amount: 1.40 } },
      { t: '+50% duración',                 m: { dur: 1.50 } },
      { t: '+1 acumulación y +40% potencia', m: { stacks: 1, amount: 1.40 } }
    ],
    punch: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+1 directo',                    m: { count: 1 } },
      { t: '-20% recarga y +25% daño',      m: { cd: 0.80, dmg: 1.25 } },
      { t: '+1 directo y +35% daño',        m: { count: 1, dmg: 1.35 } }
    ],
    cross: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+25% largo y ancho',            m: { radius: 1.25, width: 1.25 } },
      { t: '-20% recarga y +25% daño',      m: { cd: 0.80, dmg: 1.25 } },
      { t: '+30% alcance y +35% daño',      m: { radius: 1.30, dmg: 1.35 } }
    ],
    scissor: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+25% largo de tajo',            m: { radius: 1.25 } },
      { t: '-20% recarga y +25% daño',      m: { cd: 0.80, dmg: 1.25 } },
      { t: '+45% daño y +20% alcance',      m: { dmg: 1.45, radius: 1.20 } }
    ],
    leap: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+25% radio de onda',            m: { radius: 1.25 } },
      { t: '-20% recarga y +25% daño',      m: { cd: 0.80, dmg: 1.25 } },
      { t: '+40% daño y +25% onda',         m: { dmg: 1.40, radius: 1.25 } }
    ],
    tremor: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+25% radio',                    m: { radius: 1.25 } },
      { t: '-20% recarga y +25% daño',      m: { cd: 0.80, dmg: 1.25 } },
      { t: '+30% radio y +35% daño',        m: { radius: 1.30, dmg: 1.35 } }
    ],
    storm: [
      { t: '+1 rayo',                       m: { count: 1 } },
      { t: '+35% daño y +20% radio',        m: { dmg: 1.35, radius: 1.20 } },
      { t: '-20% recarga y +1 rayo',        m: { cd: 0.80, count: 1 } },
      { t: '+2 rayos y +35% daño',          m: { count: 2, dmg: 1.35 } }
    ],
    wave: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+25% ancho y empuje',           m: { width: 1.25, knock: 1.25 } },
      { t: '-20% recarga y +25% daño',      m: { cd: 0.80, dmg: 1.25 } },
      { t: '+35% daño y +25% alcance',      m: { dmg: 1.35, radius: 1.25 } }
    ],
    chainjump: [
      { t: '+2 saltos',                     m: { count: 2 } },
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '-20% recarga y +25% radio',     m: { cd: 0.80, radius: 1.25 } },
      { t: '+2 saltos y +40% daño',         m: { count: 2, dmg: 1.40 } }
    ],
    explode: [
      { t: '+40% daño',                     m: { dmg: 1.40 } },
      { t: '+25% radio',                    m: { radius: 1.25 } },
      { t: '-20% recarga y +25% daño',      m: { cd: 0.80, dmg: 1.25 } },
      { t: '+45% daño y +25% radio',        m: { dmg: 1.45, radius: 1.25 } }
    ],
    protect: [],
    decoy:   [],
    rest:    [],
    screen:  [],
    weather: []
  };

  const RAW = [
    // ---------------- NORMAL (pool común a todos) ----------------
    { id: 'tackle', name: 'Placaje', type: 'normal', kind: 'melee',
      desc: 'Embiste en arco a todo lo que tengas delante.',
      cd: 0.50, dmg: 13, radius: 48, arc: 1.7, knock: 90 },

    { id: 'quick-attack', name: 'Ataque Rápido', type: 'normal', kind: 'dash',
      desc: 'Cruzas como un rayo hacia el enemigo y golpeas todo el camino.',
      cd: 0.75, dmg: 20, radius: 110, width: 34, knock: 40 },

    { id: 'swords-dance', name: 'Danza Espada', type: 'normal', kind: 'buff',
      desc: 'No hace daño: acumula ATAQUE (físico) mientras esté activo.',
      cd: 0.85, stat: 'patk', amount: 0.13, dur: 7, stacks: 5 },
    // Como Danza Espada, para los especiales (en los juegos es Siniestro; aquí
    // va en el grupo Normal para que la pueda aprender cualquiera).
    { id: 'nasty-plot', name: 'Maquinación', type: 'normal', kind: 'buff',
      desc: 'No hace daño: acumula ATAQUE ESPECIAL mientras esté activo.',
      cd: 0.85, stat: 'satk', amount: 0.13, dur: 7, stacks: 5 },

    { id: 'agility', name: 'Agilidad', type: 'normal', kind: 'buff',
      desc: 'No hace daño: acumula VELOCIDAD mientras esté activo.',
      cd: 0.85, stat: 'spd', amount: 0.10, dur: 7, stacks: 5 },

    { id: 'harden', name: 'Fortaleza', type: 'normal', kind: 'buff',
      desc: 'No hace daño: acumula DEFENSA mientras esté activo.',
      cd: 0.85, stat: 'def', amount: 0.07, dur: 7, stacks: 5 },

    // ---------------- FUEGO ----------------
    { id: 'ember', name: 'Ascuas', type: 'fire', kind: 'projectile',
      desc: 'Bola de fuego al enemigo más cercano.',
      cd: 0.52, dmg: 18, speed: 310, count: 1, spread: 0.12, pierce: 0, life: 1.6, size: 7, burn: 1 },

    { id: 'flamethrower', name: 'Lanzallamas', type: 'fire', kind: 'cone',
      desc: 'Chorro de llamas en abanico corto que quema.',
      cd: 0.70, dmg: 7, count: 7, arc: 0.9, speed: 380, life: 0.42, size: 6, pierce: 1, burn: 1 },

    { id: 'fire-spin', name: 'Giro Fuego', type: 'fire', kind: 'orbit',
      desc: 'Llamas que giran a tu alrededor. Defensa constante.',
      cd: 0.30, dmg: 14, count: 3, radius: 62, speed: 2.4, size: 9, burn: 1 },

    { id: 'heat-wave', name: 'Onda Ígnea', type: 'fire', kind: 'nova',
      desc: 'Explota en llamas en todas las direcciones.',
      cd: 1.25, dmg: 13, speed: 250, count: 10, pierce: 1, life: 1.1, size: 7, burn: 1 },

    // ---------------- AGUA ----------------
    { id: 'water-gun', name: 'Pistola Agua', type: 'water', kind: 'projectile',
      desc: 'Chorro perforante. Fiable a cualquier distancia.',
      cd: 0.44, dmg: 14, speed: 350, count: 1, spread: 0.10, pierce: 1, life: 1.5, size: 6 },

    { id: 'bubble', name: 'Burbuja', type: 'water', kind: 'nova',
      desc: 'Burbujas en abanico que ralentizan a quien tocan.',
      cd: 1.00, dmg: 9, speed: 210, count: 8, pierce: 0, life: 1.3, size: 8, slow: 0.45 },

    { id: 'hydro-pump', name: 'Hidrobomba', type: 'water', kind: 'beam',
      desc: 'Cañonazo de agua lento pero devastador.',
      cd: 1.50, dmg: 29, radius: 250, width: 30 },

    { id: 'aqua-ring', name: 'Acua Aro', type: 'water', kind: 'buff',
      desc: 'No hace daño: acumula REGENERACIÓN de vida.',
      cd: 0.90, stat: 'regen', amount: 1.6, dur: 8, stacks: 4 },

    // ---------------- PLANTA ----------------
    { id: 'vine-whip', name: 'Látigo Cepa', type: 'grass', kind: 'melee',
      desc: 'Látigos de largo alcance en arco amplio.',
      cd: 0.62, dmg: 16, radius: 68, arc: 1.3, knock: 60 },

    { id: 'razor-leaf', name: 'Hoja Afilada', type: 'grass', kind: 'boomerang',
      desc: 'Dos hojas que van y vuelven cortando a la ida y a la vuelta.',
      cd: 0.90, dmg: 10, speed: 330, count: 2, spread: 0.5, radius: 210, size: 6 },

    { id: 'leaf-storm', name: 'Tormenta Floral', type: 'grass', kind: 'orbit',
      desc: 'Un ciclón de hojas gira amplio a tu alrededor.',
      cd: 0.26, dmg: 14, count: 4, radius: 74, speed: 2.6, size: 8 },

    // (Antes Gigadrenado: curaba con cada golpe y estaba roto. Mismo id para no romper partidas.)
    { id: 'giga-drain', name: 'Hierba Lazo', type: 'grass', kind: 'aura',
      desc: 'Raíces que atrapan y machacan todo lo que tienes cerca.',
      cd: 0.55, dmg: 9, radius: 76 },

    // ---------------- ELÉCTRICO ----------------
    { id: 'thunder-shock', name: 'Impactrueno', type: 'electric', kind: 'projectile',
      desc: 'Descarga rapidísima que atraviesa varios enemigos.',
      cd: 0.40, dmg: 13, speed: 480, count: 1, spread: 0.08, pierce: 2, life: 1.1, size: 5 },

    { id: 'discharge', name: 'Chispazo', type: 'electric', kind: 'aura',
      desc: 'Campo eléctrico permanente alrededor de ti.',
      cd: 0.45, dmg: 8, radius: 70 },

    { id: 'thunderbolt', name: 'Rayo', type: 'electric', kind: 'chain',
      desc: 'Un rayo que salta de un enemigo a otro.',
      cd: 0.95, dmg: 21, count: 4, radius: 140 },

    // ---------------- PSÍQUICO ----------------
    // (11-10-2026: -22/-30 % de daño y persiguen menos; llenaban el ranking.)
    { id: 'confusion', name: 'Confusión', type: 'psychic', kind: 'projectile',
      desc: 'Onda que persigue sola a su objetivo.',
      cd: 0.58, dmg: 13, speed: 280, count: 1, spread: 0.1, pierce: 0, life: 2.2, size: 8, homing: 2.0 },

    { id: 'psybeam', name: 'Psicorrayo', type: 'psychic', kind: 'beam',
      desc: 'Rayo psíquico ancho y contundente.',
      cd: 1.15, dmg: 17, radius: 215, width: 40 },

    { id: 'psychic', name: 'Psíquico', type: 'psychic', kind: 'nova',
      desc: 'Estallido mental radial que busca enemigos.',
      cd: 1.35, dmg: 10, speed: 230, count: 12, pierce: 1, life: 1.6, size: 7, homing: 1.0 },

    // ---------------- TIPOS SECUNDARIOS ----------------
    { id: 'sludge', name: 'Residuos', type: 'poison', kind: 'projectile',
      desc: 'Lodo tóxico que envenena al impactar.',
      cd: 0.60, dmg: 17, speed: 290, count: 1, spread: 0.12, pierce: 0, life: 1.5, size: 8, poison: 1 },

    { id: 'mud-shot', name: 'Disparo Lodo', type: 'ground', kind: 'nova',
      desc: 'Salpica lodo alrededor y ralentiza.',
      cd: 1.10, dmg: 11, speed: 200, count: 7, pierce: 0, life: 1.0, size: 9, slow: 0.4 },

    { id: 'gust', name: 'Tornado', type: 'flying', kind: 'orbit',
      desc: 'Remolinos de viento que te escoltan.',
      cd: 0.26, dmg: 13, count: 3, radius: 72, speed: 2.8, size: 8, knock: 40 },

    { id: 'wing-attack', name: 'Ataque Ala', type: 'flying', kind: 'melee',
      desc: 'Barrido de alas amplio que empuja.',
      cd: 0.55, dmg: 14, radius: 58, arc: 1.9, knock: 70 },

    // ---------------- NORMAL (extra) ----------------
    { id: 'body-slam', name: 'Golpe Cuerpo', type: 'normal', kind: 'melee',
      desc: 'Placaje con todo el peso: lento, corto y brutal.',
      cd: 0.95, dmg: 30, radius: 46, arc: 2.2, knock: 140 },

    { id: 'hyper-voice', name: 'Vozarrón', type: 'normal', kind: 'nova',
      desc: 'Onda sonora que sale en todas direcciones.',
      cd: 1.15, dmg: 12, speed: 260, count: 9, pierce: 1, life: 0.9, size: 7 },

    // ---------------- VENENO (extra) ----------------
    { id: 'poison-sting', name: 'Picotazo Veneno', type: 'poison', kind: 'projectile',
      desc: 'Aguijón rápido que envenena.',
      cd: 0.34, dmg: 8, speed: 420, count: 1, spread: 0.08, pierce: 0, life: 1.0, size: 4, poison: 1 },

    { id: 'toxic', name: 'Tóxico', type: 'poison', kind: 'trail',
      desc: 'Vas dejando charcos de veneno que intoxican a quien los pisa.',
      cd: 0.3, dmg: 6, radius: 26, dur: 3, poison: 1 },

    // ---------------- TIERRA (extra) ----------------
    { id: 'bulldoze', name: 'Terratemblor', type: 'ground', kind: 'aura',
      desc: 'Sacude el suelo: daña y frena a lo cercano.',
      cd: 0.7, dmg: 11, radius: 80, slow: 0.35 },

    // ---------------- BICHO ----------------
    { id: 'bug-bite', name: 'Picadura', type: 'bug', kind: 'melee',
      desc: 'Mordisco rápido en arco corto.',
      cd: 0.42, dmg: 11, radius: 44, arc: 1.6, knock: 40 },

    { id: 'string-shot', name: 'Disparo Demora', type: 'bug', kind: 'mine',
      desc: 'Deja telarañas en el suelo que atrapan y frenan mucho al que las pisa.',
      cd: 1.1, dmg: 14, count: 2, radius: 56, dur: 7, slow: 0.6 },

    { id: 'bug-buzz', name: 'Zumbido', type: 'bug', kind: 'aura',
      desc: 'Vibración constante que machaca lo cercano.',
      cd: 0.45, dmg: 8, radius: 66 },

    // ---------------- ROCA ----------------
    { id: 'rock-throw', name: 'Lanzarrocas', type: 'rock', kind: 'projectile',
      desc: 'Pedrusco pesado que empuja al enemigo.',
      cd: 0.7, dmg: 24, speed: 260, count: 1, spread: 0.12, pierce: 0, life: 1.4, size: 9, knock: 90 },

    { id: 'rock-slide', name: 'Avalancha', type: 'rock', kind: 'meteor',
      desc: 'Caen rocas del cielo sobre los enemigos cercanos.',
      cd: 1.3, dmg: 21, count: 3, radius: 46, knock: 50 },     // (12-10-2026: era 26; mataba el doble que la media)

    // ---------------- HIELO ----------------
    { id: 'ice-beam', name: 'Rayo Hielo', type: 'ice', kind: 'beam',
      desc: 'Rayo helado que congela casi del todo.',
      cd: 1.1, dmg: 20, radius: 220, width: 30, slow: 0.7 },

    { id: 'powder-snow', name: 'Nieve Polvo', type: 'ice', kind: 'aura',
      desc: 'Ventisca a tu alrededor que ralentiza.',
      cd: 0.55, dmg: 8, radius: 76, slow: 0.45 },

    // ---------------- LUCHA ----------------
    { id: 'karate-chop', name: 'Golpe Kárate', type: 'fighting', kind: 'melee',
      desc: 'Golpe seco y potente al frente.',
      cd: 0.5, dmg: 18, radius: 50, arc: 1.2, knock: 110 },

    { id: 'aura-sphere', name: 'Esfera Aural', type: 'fighting', kind: 'projectile',
      desc: 'Esfera de energía que nunca falla.',
      cd: 0.62, dmg: 17, speed: 300, count: 1, spread: 0.1, pierce: 0, life: 2.0, size: 8, homing: 4 },

    // ---------------- FANTASMA ----------------
    { id: 'lick', name: 'Lengüetazo', type: 'ghost', kind: 'melee',
      desc: 'Lametazo espectral que paraliza un poco.',
      cd: 0.48, dmg: 12, radius: 48, arc: 1.8, slow: 0.4 },

    { id: 'shadow-ball', name: 'Bola Sombra', type: 'ghost', kind: 'projectile',
      desc: 'Esfera oscura que atraviesa a varios.',
      cd: 0.66, dmg: 19, speed: 280, count: 1, spread: 0.1, pierce: 2, life: 1.6, size: 9 },

    // ---------------- DRAGÓN ----------------
    { id: 'dragon-rage', name: 'Furia Dragón', type: 'dragon', kind: 'beam',
      desc: 'Llamarada dracónica en línea recta.',
      cd: 1.0, dmg: 24, radius: 230, width: 34 },

    { id: 'dragon-dance', name: 'Danza Dragón', type: 'dragon', kind: 'buff',
      desc: 'No hace daño: acumula ATAQUE (físico) más rápido que Danza Espada.',
      cd: 0.7, stat: 'patk', amount: 0.11, dur: 7, stacks: 5 },

    // ---------------- HADA ----------------
    { id: 'fairy-wind', name: 'Viento Feérico', type: 'fairy', kind: 'nova',
      desc: 'Brisa mágica en todas direcciones.',
      cd: 1.0, dmg: 11, speed: 230, count: 10, pierce: 0, life: 1.2, size: 7 },

    { id: 'dazzling-gleam', name: 'Brillo Mágico', type: 'fairy', kind: 'aura',
      desc: 'Destello a tu alrededor.',
      cd: 0.5, dmg: 9, radius: 72 },

    // ---------------- ACERO ----------------
    { id: 'metal-claw', name: 'Garra Metal', type: 'steel', kind: 'melee',
      desc: 'Zarpazo de acero en arco.',
      cd: 0.5, dmg: 15, radius: 50, arc: 1.6, knock: 60 },

    { id: 'flash-cannon', name: 'Foco Resplandor', type: 'steel', kind: 'beam',
      desc: 'Rayo de luz metálica que perfora.',
      cd: 1.05, dmg: 23, radius: 220, width: 30 },

    // ---------------- SINIESTRO ----------------
    { id: 'bite', name: 'Mordisco', type: 'dark', kind: 'melee',
      desc: 'Dentellada rápida que hace retroceder.',
      cd: 0.45, dmg: 14, radius: 46, arc: 1.5, knock: 70 },

    { id: 'dark-pulse', name: 'Pulso Umbrío', type: 'dark', kind: 'nova',
      desc: 'Onda de energía oscura en todas direcciones.',
      cd: 1.15, dmg: 14, speed: 240, count: 10, pierce: 1, life: 1.1, size: 8 },

    { id: 'night-shade', name: 'Tinieblas', type: 'dark', kind: 'aura',
      desc: 'Una sombra te rodea y consume lo cercano.',
      cd: 0.5, dmg: 9, radius: 72 },

    // ---------------- NUEVOS (2026-10-10): mismas formas, otras mecánicas ----------------
    { id: 'bonemerang', name: 'Huesomerang', type: 'ground', kind: 'boomerang',
      desc: 'Un hueso que va y vuelve golpeando fuerte.',
      cd: 0.95, dmg: 16, speed: 300, count: 1, radius: 230, size: 8, knock: 40 },

    { id: 'psycho-cut', name: 'Psicocorte', type: 'psychic', kind: 'boomerang',
      desc: 'Cuchillas psíquicas que vuelven a ti.',
      cd: 0.8, dmg: 9, speed: 360, count: 2, spread: 0.6, radius: 200, size: 7 },

    { id: 'spikes', name: 'Púas', type: 'ground', kind: 'mine',
      desc: 'Siembra púas que estallan al pisarlas.',
      cd: 1.2, dmg: 18, count: 2, radius: 60, dur: 8 },

    { id: 'toxic-spikes', name: 'Púas Tóxicas', type: 'poison', kind: 'mine',
      desc: 'Púas venenosas que envenenan mucho al estallar.',
      cd: 1.1, dmg: 11, count: 2, radius: 56, dur: 8, poison: 2 },

    { id: 'hail', name: 'Granizo', type: 'ice', kind: 'meteor',
      desc: 'Bolas de hielo caen sobre los enemigos y los frenan.',
      cd: 1.2, dmg: 18, count: 4, radius: 40, slow: 0.4 },

    { id: 'meteor-mash', name: 'Puño Meteoro', type: 'steel', kind: 'meteor',
      desc: 'Dos meteoros de acero que aplastan donde caen.',
      cd: 1.4, dmg: 24, count: 2, radius: 48, knock: 70 },     // (23-10-2026: era 34 y radio 54; al máximo y evolucionado pegaba 1,8 veces lo que Avalancha)

    { id: 'will-o-wisp', name: 'Fuego Fatuo', type: 'fire', kind: 'turret',
      desc: 'Deja una llama flotante que dispara sola y quema.',
      cd: 3.5, dmg: 15, rate: 0.55, dur: 6, count: 1, range: 300, speed: 300, size: 7, burn: 1 },

    { id: 'substitute', name: 'Sustituto', type: 'normal', kind: 'turret',
      desc: 'Un muñeco que se queda disparando por ti.',
      cd: 4.0, dmg: 14, rate: 0.4, dur: 6, count: 1, range: 280, speed: 320, size: 6 },

    { id: 'aerial-ace', name: 'Golpe Aéreo', type: 'flying', kind: 'dash',
      desc: 'Te lanzas en picado y cortas todo lo que cruzas.',
      cd: 0.75, dmg: 18, radius: 120, width: 40, knock: 60 },

    { id: 'flame-wheel', name: 'Rueda Fuego', type: 'fire', kind: 'trail',
      desc: 'Corres envuelto en fuego y dejas un rastro de llamas.',
      cd: 0.28, dmg: 10, radius: 28, dur: 2.6, burn: 1 },

    { id: 'bubble-beam', name: 'Rayo Burbuja', type: 'water', kind: 'cone',
      desc: 'Chorro de burbujas en abanico corto que frena.',
      cd: 0.65, dmg: 6, count: 7, arc: 1.0, speed: 340, life: 0.45, size: 6, slow: 0.3 },

    { id: 'hex', name: 'Infortunio', type: 'ghost', kind: 'chain',
      desc: 'Maldición que salta entre enemigos. Mucho más daño si están quemados, envenenados o frenados.',
      cd: 0.9, dmg: 17, count: 4, radius: 150, hex: 1.7 },

    // ================= NUEVOS (19-10-2026): todos los tipos con 5 o más =================
    // Normal
    { id: 'hyper-beam', name: 'Hiperrayo', type: 'normal', kind: 'charge',
      desc: 'Se carga un momento y suelta un rayo enorme que lo atraviesa todo.',
      cd: 2.2, charge: 0.75, dmg: 58, radius: 300, width: 44 },
    { id: 'rapid-spin', name: 'Giro Rápido', type: 'normal', kind: 'spin',
      desc: 'Giras sobre ti mismo golpeando todo lo que te rodea varias veces.',
      cd: 1.0, dmg: 9, count: 3, radius: 62 },
    // Fuego
    { id: 'flame-charge', name: 'Nitrocarga', type: 'fire', kind: 'dash',
      desc: 'Te lanzas envuelto en llamas y quemas todo el camino.',
      cd: 0.8, dmg: 19, radius: 115, width: 36, burn: 1 },
    // Agua
    { id: 'whirlpool', name: 'Torbellino', type: 'water', kind: 'vortex',
      desc: 'Un remolino que arrastra a los enemigos a su centro y los va dañando.',
      cd: 3.0, dmg: 8, radius: 72, dur: 2.6, pull: 150 },
    // Planta
    { id: 'seed-bomb', name: 'Bomba Germen', type: 'grass', kind: 'bounce',
      desc: 'Una semilla que rebota de enemigo en enemigo.',
      cd: 0.6, dmg: 10, speed: 320, life: 1.6, size: 7, bounce: 3 },
    { id: 'energy-ball', name: 'Energibola', type: 'grass', kind: 'homing',
      desc: 'Una bola de energía que persigue al enemigo.',
      cd: 0.62, dmg: 19, speed: 280, life: 2.0, size: 8, homing: 5 },
    { id: 'solar-beam', name: 'Rayo Solar', type: 'grass', kind: 'charge',
      desc: 'Absorbe luz un momento y la suelta en un rayo enorme.',
      cd: 2.3, charge: 0.85, dmg: 62, radius: 290, width: 40 },
    // Eléctrico
    { id: 'thunder-wave', name: 'Onda Trueno', type: 'electric', kind: 'stun',
      desc: 'Una descarga que avisa en el suelo y deja paralizados a los que pilla.',
      cd: 1.6, dmg: 22, radius: 58, stun: 1.0 },
    { id: 'electro-ball', name: 'Bola Voltio', type: 'electric', kind: 'bounce',
      desc: 'Una bola eléctrica que salta de enemigo en enemigo.',
      cd: 0.62, dmg: 10, speed: 340, life: 1.6, size: 7, bounce: 3 },
    // Psíquico
    { id: 'extrasensory', name: 'Paranormal', type: 'psychic', kind: 'shove',
      desc: 'Una onda mental que daña y aparta a todos los que tienes cerca.',
      cd: 1.2, dmg: 16, radius: 92, knock: 320 },
    { id: 'mist-ball', name: 'Bola Neblina', type: 'psychic', kind: 'homing',
      desc: 'Una bola de bruma que persigue al enemigo y le frena.',
      cd: 0.55, dmg: 13, speed: 270, life: 2.0, size: 8, homing: 5, slow: 0.3 },
    // Veneno
    { id: 'acid-spray', name: 'Bomba Ácida', type: 'poison', kind: 'bounce',
      desc: 'Un chorro ácido que salta entre enemigos y los envenena.',
      cd: 0.66, dmg: 8, speed: 310, life: 1.6, size: 7, bounce: 3, poison: 1 },
    // Tierra
    { id: 'sand-tomb', name: 'Bucle Arena', type: 'ground', kind: 'vortex',
      desc: 'Un remolino de arena que atrapa y arrastra a los enemigos.',
      cd: 3.0, dmg: 9, radius: 70, dur: 2.6, pull: 140 },
    { id: 'magnitude', name: 'Magnitud', type: 'ground', kind: 'quake',
      desc: 'El suelo revienta en línea delante de ti, onda tras onda.',
      cd: 1.15, dmg: 18, count: 6, radius: 30 },
    // Volador
    { id: 'whirlwind', name: 'Remolino', type: 'flying', kind: 'shove',
      desc: 'Un golpe de viento que barre a todos los que tienes cerca.',
      cd: 1.1, dmg: 14, radius: 96, knock: 360 },
    { id: 'air-slash', name: 'Tajo Aéreo', type: 'flying', kind: 'homing',
      desc: 'Dos cuchillas de aire que buscan al enemigo.',
      cd: 0.55, dmg: 9, count: 2, spread: 0.35, speed: 330, life: 1.6, size: 7, homing: 4 },
    // Bicho
    { id: 'signal-beam', name: 'Rayo Señal', type: 'bug', kind: 'bounce',
      desc: 'Un destello que rebota entre los enemigos.',
      cd: 0.6, dmg: 10, speed: 340, life: 1.6, size: 7, bounce: 3 },
    { id: 'u-turn', name: 'Ida y Vuelta', type: 'bug', kind: 'dash',
      desc: 'Cruzas entre los enemigos golpeando a todos los del camino.',
      cd: 0.7, dmg: 17, radius: 120, width: 34 },
    // Roca
    { id: 'rock-tomb', name: 'Tumba Rocas', type: 'rock', kind: 'stun',
      desc: 'Caen rocas donde avisa el suelo y dejan atrapados a los que pilla.',
      cd: 1.7, dmg: 31, radius: 56, stun: 0.9 },
    { id: 'ancient-power', name: 'Poder Pasado', type: 'rock', kind: 'orbit',
      desc: 'Rocas antiguas que giran a tu alrededor.',
      cd: 0.28, dmg: 13, count: 3, radius: 70, speed: 2.6, size: 9 },
    { id: 'power-gem', name: 'Joya de Luz', type: 'rock', kind: 'bounce',
      desc: 'Un destello de gema que rebota de enemigo en enemigo.',
      cd: 0.66, dmg: 11, speed: 320, life: 1.6, size: 8, bounce: 3 },
    // Hielo
    { id: 'ice-shard', name: 'Canto Helado', type: 'ice', kind: 'homing',
      desc: 'Esquirlas rapidísimas que persiguen al enemigo.',
      cd: 0.32, dmg: 9, speed: 380, life: 1.5, size: 6, homing: 7 },
    { id: 'freeze-dry', name: 'Liofilización', type: 'ice', kind: 'stun',
      desc: 'Un frío repentino que avisa en el suelo y deja congelados a los que pilla.',
      cd: 1.6, dmg: 24, radius: 60, stun: 1.0 },
    // Lucha
    { id: 'rolling-kick', name: 'Patada Giro', type: 'fighting', kind: 'spin',
      desc: 'Patadas en giro que golpean todo lo que tienes alrededor.',
      cd: 0.95, dmg: 11, count: 3, radius: 60 },
    { id: 'vacuum-wave', name: 'Onda Vacío', type: 'fighting', kind: 'shove',
      desc: 'Un puñetazo al aire que lanza una onda y aparta a los enemigos.',
      cd: 1.1, dmg: 17, radius: 88, knock: 330 },
    { id: 'dynamic-punch', name: 'Puño Dinámico', type: 'fighting', kind: 'stun',
      desc: 'Un puñetazo tremendo donde avisa el suelo: deja aturdidos a los que pilla.',
      cd: 1.7, dmg: 33, radius: 54, stun: 0.9 },
    // Fantasma
    { id: 'shadow-sneak', name: 'Sombra Vil', type: 'ghost', kind: 'homing',
      desc: 'Una sombra que se escurre por el suelo hasta el enemigo.',
      cd: 0.45, dmg: 14, speed: 300, life: 1.8, size: 7, homing: 6 },
    { id: 'ominous-wind', name: 'Viento Aciago', type: 'ghost', kind: 'vortex',
      desc: 'Un viento maldito que arremolina a los enemigos y los va dañando.',
      cd: 3.0, dmg: 9, radius: 74, dur: 2.6, pull: 140 },
    // Dragón
    { id: 'dragon-breath', name: 'Dragoaliento', type: 'dragon', kind: 'cone',
      desc: 'Un aliento de dragón en abanico corto que frena.',
      cd: 0.7, dmg: 7, count: 7, arc: 0.95, speed: 330, life: 0.5, size: 7, slow: 0.25 },
    { id: 'dragon-claw', name: 'Garra Dragón', type: 'dragon', kind: 'melee',
      desc: 'Un zarpazo de dragón en arco.',
      cd: 0.52, dmg: 19, radius: 52, arc: 2.0, knock: 70 },
    { id: 'outrage', name: 'Enfado', type: 'dragon', kind: 'spin',
      desc: 'Una furia de golpes en giro que no deja a nadie en pie.',
      cd: 1.1, dmg: 12, count: 4, radius: 64 },
    // Hada
    { id: 'draining-kiss', name: 'Beso Drenaje', type: 'fairy', kind: 'homing',
      desc: 'Un beso que persigue al enemigo y te cura un poco al darle.',
      cd: 0.55, dmg: 13, speed: 280, life: 2.0, size: 7, homing: 5, drain: 1 },
    { id: 'play-rough', name: 'Carantoña', type: 'fairy', kind: 'melee',
      desc: 'Un ataque juguetón pero muy fuerte en arco.',
      cd: 0.6, dmg: 22, radius: 50, arc: 2.0, knock: 60 },
    { id: 'disarming-voice', name: 'Voz Cautivadora', type: 'fairy', kind: 'shove',
      desc: 'Un grito encantador que daña y aparta a los que tienes cerca.',
      cd: 1.15, dmg: 15, radius: 94, knock: 300 },
    // Acero
    { id: 'mirror-shot', name: 'Disparo Espejo', type: 'steel', kind: 'bounce',
      desc: 'Un destello metálico que rebota entre los enemigos.',
      cd: 0.64, dmg: 10, speed: 340, life: 1.6, size: 7, bounce: 3 },
    { id: 'gyro-ball', name: 'Giro Bola', type: 'steel', kind: 'spin',
      desc: 'Giras como una bola de acero golpeando todo alrededor.',
      cd: 1.05, dmg: 12, count: 3, radius: 60 },
    // Siniestro
    { id: 'sucker-punch', name: 'Golpe Bajo', type: 'dark', kind: 'homing',
      desc: 'Un golpe a traición que busca al enemigo.',
      cd: 0.7, dmg: 22, speed: 330, life: 1.6, size: 7, homing: 6 },
    { id: 'night-slash', name: 'Tajo Umbrío', type: 'dark', kind: 'spin',
      desc: 'Cortes en giro que alcanzan a todo lo que te rodea.',
      cd: 1.0, dmg: 11, count: 3, radius: 62 },

    // ---- FORK (01-12-2026) : Psicocarga para todos los de tipo Psíquico ----
    { id: 'psyshock', name: 'Psicocarga', type: 'psychic', kind: 'bounce',
      desc: 'Una onda psíquica que rebota entre cuatro enemigos.',
      cd: 0.58, dmg: 14, speed: 330, life: 1.65, size: 8, bounce: 3 },

    // ---- Movimientos oficiales añadidos (catálogo pokesurvivor.com) ----
    { id: 'extreme-speed', name: 'Velocidad Extrema', type: 'normal', kind: 'chainjump', phys: true,
      desc: 'Saltas de enemigo en enemigo tan rápido que no te tocan.',
      cd: 1.05, dmg: 21, count: 5, radius: 145 },
    { id: 'protect', name: 'Protección', type: 'normal', kind: 'protect',
      desc: 'No hace daño: un escudo te hace intocable 1,5 s. Se recarga en 7 s y, por mucha reducción de recarga que lleves, nunca en menos de 5 s.',
      cd: 7.0, dur: 1.5 },
    { id: 'double-team', name: 'Doble Equipo', type: 'normal', kind: 'decoy',
      desc: 'No hace daño: dejas una copia tuya que atrae a los enemigos cercanos.',
      cd: 8.0, dur: 5.5 },
    { id: 'explosion', name: 'Explosión', type: 'normal', kind: 'explode', phys: true,
      desc: 'Una explosión enorme a tu alrededor; te cuesta un cuarto de la vida que te queda (nunca te deja KO).',
      cd: 2.2, dmg: 65, radius: 135, knock: 180 },

    { id: 'fire-blast', name: 'Llamarada', type: 'fire', kind: 'cross',
      desc: 'Una explosión de fuego en cruz sobre el enemigo que quema.',
      cd: 1.35, dmg: 22, radius: 100, width: 26, burn: 1 },
    { id: 'sunny-day', name: 'Día Soleado', type: 'fire', kind: 'weather', weather: 'sun',
      desc: 'No hace daño: sale el sol (Fuego ×1,5, Agua ×0,5) un rato aunque cambies de ataque.',
      cd: 18, dur: 22 },
    { id: 'fire-punch', name: 'Puño Fuego', type: 'fire', kind: 'punch', phys: true,
      desc: 'Tres directos de fuego seguidos que queman.',
      cd: 0.72, dmg: 14, count: 3, radius: 58, burn: 1 },
    { id: 'lava-plume', name: 'Ola-Lava', type: 'fire', kind: 'nova',
      desc: 'Lava en todas direcciones que quema y deja charcos ardiendo.',
      cd: 1.35, dmg: 13, speed: 230, count: 10, pierce: 1, life: 1.05, size: 8, burn: 1, leavesPatch: true },

    { id: 'surf', name: 'Surf', type: 'water', kind: 'wave',
      desc: 'Una ola grande sale hacia donde apuntas y arrastra a los enemigos.',
      cd: 1.25, dmg: 22, speed: 250, radius: 320, width: 66, knock: 140 },
    { id: 'rain-dance', name: 'Danza Lluvia', type: 'water', kind: 'weather', weather: 'rain',
      desc: 'No hace daño: llueve (Agua ×1,5, Eléctrico ×1,2, Fuego ×0,5) un rato aunque cambies de ataque.',
      cd: 18, dur: 22 },
    { id: 'waterfall', name: 'Cascada', type: 'water', kind: 'stun', phys: true,
      desc: 'Una columna de agua cae sobre el enemigo y lo deja aturdido.',
      cd: 1.65, dmg: 25, radius: 74, stun: 1.4 },
    { id: 'scald', name: 'Escaldar', type: 'water', kind: 'projectile',
      desc: 'Agua hirviendo que atraviesa a uno y quema.',
      cd: 0.62, dmg: 16, speed: 320, count: 1, spread: 0.14, pierce: 1, life: 1.6, size: 8, burn: 1 },
    { id: 'water-pulse', name: 'Hidropulso', type: 'water', kind: 'projectile',
      desc: 'Un anillo de agua que deja aturdido un momento al que toca.',
      cd: 0.64, dmg: 15, speed: 300, count: 1, spread: 0.12, pierce: 0, life: 1.7, size: 9, stun: 0.45 },

    { id: 'thunder', name: 'Trueno', type: 'electric', kind: 'storm',
      desc: 'Caen rayos sobre enemigos al azar de la pantalla.',
      cd: 1.35, dmg: 28, count: 5, radius: 48 },
    { id: 'thunder-punch', name: 'Puño Trueno', type: 'electric', kind: 'punch', phys: true,
      desc: 'Tres directos eléctricos: el último salta a dos enemigos cercanos.',
      cd: 0.72, dmg: 14, count: 3, radius: 58, chainLast: 2 },

    { id: 'blizzard', name: 'Ventisca', type: 'ice', kind: 'cone',
      desc: 'Un abanico de nieve ancho que deja a los enemigos casi quietos.',
      cd: 0.9, dmg: 10, count: 9, arc: 1.25, speed: 350, life: 0.65, size: 8, pierce: 1, slow: 0.65 },
    { id: 'ice-punch', name: 'Puño Hielo', type: 'ice', kind: 'punch', phys: true,
      desc: 'Tres directos helados: frenan y el último deja congelado un momento.',
      cd: 0.72, dmg: 14, count: 3, radius: 58, slow: 0.4, stunLast: 0.8 },

    { id: 'drain-punch', name: 'Puño Drenaje', type: 'fighting', kind: 'punch', phys: true,
      desc: 'Tres directos que te curan con cada golpe.',
      cd: 0.75, dmg: 14, count: 3, radius: 58, drain: 1.5 },

    { id: 'sludge-bomb', name: 'Bomba Lodo', type: 'poison', kind: 'projectile',
      desc: 'Una bomba de lodo que envenena y deja un charco tóxico al estallar.',
      cd: 0.68, dmg: 16, speed: 295, count: 1, spread: 0.14, pierce: 0, life: 1.6, size: 9, poison: 1, leavesPatch: true },

    { id: 'earthquake', name: 'Terremoto', type: 'ground', kind: 'tremor', phys: true,
      desc: 'Un temblor sale de ti en anillo y golpea a todo lo que alcanza.',
      cd: 1.2, dmg: 26, radius: 118, knock: 90 },

    { id: 'acrobatics', name: 'Acróbata', type: 'flying', kind: 'leap', phys: true,
      desc: 'Un salto acrobático sobre el enemigo con onda al caer; sin objeto equipado, pega ×1,5.',
      cd: 1.15, dmg: 26, range: 185, radius: 68, knock: 70, noItemMul: 1.5 },
    { id: 'hurricane', name: 'Vendaval', type: 'flying', kind: 'projectile',
      desc: 'Un remolino de viento que atraviesa y aparta de un soplido a todos.',
      cd: 0.78, dmg: 18, speed: 290, count: 1, spread: 0.14, pierce: 3, life: 1.8, size: 11, knock: 110 },

    { id: 'rest', name: 'Descanso', type: 'psychic', kind: 'rest',
      desc: 'No hace daño: te cura mucho, pero te quedas dormido un rato sin moverte ni atacar.',
      cd: 14, dur: 2.0 },
    { id: 'reflect', name: 'Reflejo', type: 'psychic', kind: 'screen', screen: 'physical',
      desc: 'No hace daño: una pared de luz te quita un 35 % del daño físico un rato.',
      cd: 12, dur: 10 },
    { id: 'light-screen', name: 'Pantalla Luz', type: 'psychic', kind: 'screen', screen: 'special',
      desc: 'No hace daño: una pared de luz te quita un 35 % del daño especial un rato.',
      cd: 12, dur: 10 },

    { id: 'x-scissor', name: 'Tijera X', type: 'bug', kind: 'scissor', phys: true,
      desc: 'Dos tajos cruzados en X: lo que pilles en el centro recibe los dos.',
      cd: 0.65, dmg: 16, radius: 74, knock: 50 },
    { id: 'megahorn', name: 'Megacuerno', type: 'bug', kind: 'dash', phys: true,
      desc: 'Una embestida larguísima con el cuerno que atraviesa todo.',
      cd: 0.9, dmg: 32, radius: 170, width: 42, knock: 95 },
    { id: 'silver-wind', name: 'Viento Plata', type: 'bug', kind: 'cone',
      desc: 'Un abanico de escamas de plata; a veces te sube el Ataque, el Ataque Especial y la Velocidad.',
      cd: 0.85, dmg: 11, count: 7, arc: 1.0, speed: 340, life: 0.65, size: 7, pierce: 1, omniboost: 0.25 },

    { id: 'sandstorm', name: 'Tormenta Arena', type: 'rock', kind: 'weather', weather: 'sand',
      desc: 'No hace daño: tormenta de arena (Roca, Tierra y Acero ×1,3; los demás sufren, también tú) un rato.',
      cd: 18, dur: 22 },
    { id: 'stone-edge', name: 'Roca Afilada', type: 'rock', kind: 'projectile', phys: true,
      desc: 'Una roca afiladísima que atraviesa a uno y hace críticos muy a menudo.',
      cd: 0.65, dmg: 18, speed: 350, count: 1, spread: 0.1, pierce: 1, life: 1.5, size: 8, critBonus: 0.25 },

    { id: 'dragon-pulse', name: 'Pulso Dragón', type: 'dragon', kind: 'projectile',
      desc: 'Una onda de dragón enorme y lenta que atraviesa a todos los que pilla.',
      cd: 0.72, dmg: 19, speed: 230, count: 1, spread: 0.12, pierce: 4, life: 2.1, size: 11 },

    { id: 'crunch', name: 'Triturar', type: 'dark', kind: 'melee', phys: true,
      desc: 'Un mordisco brutal que deja al enemigo débil a tus golpes (+25 % durante 4 s).',
      cd: 0.65, dmg: 22, radius: 60, arc: 1.9, knock: 60, vuln: 4 },

    { id: 'moonblast', name: 'Fuerza Lunar', type: 'fairy', kind: 'homing',
      desc: 'La luz de la luna persigue al enemigo y estalla alrededor.',
      cd: 0.64, dmg: 19, speed: 280, life: 2.0, size: 8, homing: 5, blastR: 48 },

    // ---- FORK (01-12-2026) : movimientos exclusivos ----
    // `sig` : los Pokémon (n.º de Pokédex) que lo aprenden ; ningún otro (no entran en POOL).
    // Salen mucho más a menudo en las cartas de nivel (levelup.js) y pegan un poco más que los
    // de su forma. `phys` : físico. Interruptor : G.FORK.features.signatures.
    { id: 'psystrike', name: 'Onda Mental', type: 'psychic', kind: 'nova', sig: [150],
      desc: 'Una onda de poder mental sale en todas direcciones y atraviesa a varios enemigos.',
      cd: 1.25, dmg: 15, speed: 245, count: 12, pierce: 2, life: 1.45, size: 8, homing: 1.2 },
    { id: 'psycho-boost', name: 'Psicoataque', type: 'psychic', kind: 'charge', sig: [386],
      desc: 'Toda su fuerza psíquica en un rayo enorme tras cargarse.',
      cd: 2.3, charge: 0.7, dmg: 70, radius: 300, width: 50 },
    { id: 'photon-geyser', name: 'Géiser Fotónico', type: 'psychic', kind: 'charge', sig: [800],
      desc: 'Un pilar de luz enorme tras cargarse un instante.',
      cd: 2.3, charge: 0.75, dmg: 70, radius: 300, width: 54 },
    { id: 'luster-purge', name: 'Resplandor', type: 'psychic', kind: 'beam', sig: [381],
      desc: 'Destello de luz en línea recta que atraviesa todo.',
      cd: 1.15, dmg: 27, radius: 250, width: 42 },
    { id: 'hyperspace-hole', name: 'Paso Dimensional', type: 'psychic', kind: 'homing', sig: [720],
      desc: 'Abre un portal y golpea desde donde el enemigo no lo ve.',
      cd: 0.6, dmg: 22, speed: 300, life: 2.0, size: 9, homing: 6, pierce: 1 },
    { id: 'aeroblast', name: 'Aerochorro', type: 'flying', kind: 'beam', sig: [249],
      desc: 'Torbellino de aire comprimido en línea recta, muy largo.',
      cd: 1.15, dmg: 31, radius: 270, width: 44 },
    { id: 'oblivion-wing', name: 'Ala Mortífera', type: 'flying', kind: 'beam', sig: [717],
      desc: 'Rayo de sus alas que arrebata la vida en línea recta.',
      cd: 1.2, dmg: 31, radius: 265, width: 42 },
    { id: 'dragon-ascent', name: 'Ascenso Draco', type: 'flying', kind: 'dash', sig: [384], phys: true,
      desc: 'Te lanzas desde el cielo a toda velocidad y arrasas el camino.',
      cd: 0.85, dmg: 36, radius: 155, width: 50, knock: 90 },
    { id: 'sacred-fire', name: 'Fuego Sagrado', type: 'fire', kind: 'meteor', sig: [250], phys: true,
      desc: 'Llamas sagradas caen sobre los enemigos cercanos y los queman.',
      cd: 1.25, dmg: 28, count: 4, radius: 50, burn: 2, knock: 50 },
    { id: 'v-create', name: 'V de Fuego', type: 'fire', kind: 'dash', sig: [494], phys: true,
      desc: 'Una V de fuego que arrasa todo a su paso y quema.',
      cd: 0.95, dmg: 40, radius: 135, width: 48, burn: 2 },
    { id: 'blue-flare', name: 'Llama Azul', type: 'fire', kind: 'beam', sig: [643],
      desc: 'Llamarada azul en línea recta que quema mucho.',
      cd: 1.25, dmg: 33, radius: 270, width: 48, burn: 2 },
    { id: 'blast-burn', name: 'Anillo Ígneo', type: 'fire', kind: 'nova', sig: [6, 157, 257, 392, 500, 655, 911],
      desc: 'Una explosión de fuego en todas direcciones que quema.',
      cd: 1.35, dmg: 15, speed: 250, count: 12, pierce: 1, life: 1.1, size: 9, burn: 1 },
    { id: 'pyro-ball', name: 'Balón Ígneo', type: 'fire', kind: 'projectile', sig: [815], phys: true,
      desc: 'Un balón de fuego que atraviesa a varios enemigos y los quema.',
      cd: 0.56, dmg: 20, speed: 355, count: 1, spread: 0.1, pierce: 2, life: 1.5, size: 9, burn: 1 },
    { id: 'origin-pulse', name: 'Pulso Primigenio', type: 'water', kind: 'nova', sig: [382],
      desc: 'Rayos de agua salen de ti en todas direcciones y empujan a los enemigos.',
      cd: 1.3, dmg: 15, speed: 250, count: 14, pierce: 2, life: 1.3, size: 9, knock: 75 },
    { id: 'hydro-cannon', name: 'Hidrocañón', type: 'water', kind: 'charge', sig: [9, 160, 260, 395, 503, 658, 914],
      desc: 'Un cañonazo de agua enorme tras cargarse un instante.',
      cd: 2.2, charge: 0.7, dmg: 66, radius: 300, width: 48 },
    { id: 'snipe-shot', name: 'Disparo Certero', type: 'water', kind: 'projectile', sig: [818],
      desc: 'Un disparo de agua rapidísimo que atraviesa a todos y hace más golpes críticos.',
      cd: 0.52, dmg: 22, speed: 460, count: 1, spread: 0.08, pierce: 99, life: 1.4, size: 7, critBonus: 0.25 },
    { id: 'sparkling-aria', name: 'Aria Burbuja', type: 'water', kind: 'nova', sig: [730],
      desc: 'Burbujas cantarinas salen en todas direcciones y atraviesan a varios enemigos.',
      cd: 1.25, dmg: 15, speed: 245, count: 12, pierce: 2, life: 1.25, size: 8 },
    { id: 'frenzy-plant', name: 'Planta Feroz', type: 'grass', kind: 'quake', sig: [3, 154, 254, 389, 497, 652, 812],
      desc: 'Raíces gigantes brotan del suelo en línea hacia el enemigo.',
      cd: 1.2, dmg: 22, count: 7, radius: 36 },
    { id: 'flower-trick', name: 'Truco Floral', type: 'grass', kind: 'homing', sig: [908], phys: true,
      desc: 'Flores que persiguen a los enemigos y hacen muchos más golpes críticos.',
      cd: 0.48, dmg: 16, count: 2, spread: 0.3, speed: 340, life: 1.9, size: 8, homing: 6, critBonus: 0.35 },
    { id: 'precipice-blades', name: 'Filo del Abismo', type: 'ground', kind: 'quake', sig: [383], phys: true,
      desc: 'Una hilera de cuchillas de roca brota del suelo hacia el enemigo.',
      cd: 1.2, dmg: 24, count: 8, radius: 38 },
    { id: 'thousand-arrows', name: 'Mil Flechas', type: 'ground', kind: 'meteor', sig: [718], phys: true,
      desc: 'Mil flechas de tierra caen sobre los enemigos cercanos.',
      cd: 1.3, dmg: 18, count: 7, radius: 42 },
    { id: 'roar-of-time', name: 'Distorsión', type: 'dragon', kind: 'charge', sig: [483],
      desc: 'Rugido que distorsiona el tiempo: un rayo enorme tras cargarse.',
      cd: 2.4, charge: 0.8, dmg: 72, radius: 310, width: 54 },
    { id: 'spacial-rend', name: 'Corte Vacío', type: 'dragon', kind: 'beam', sig: [484],
      desc: 'Rasga el espacio en una línea recta devastadora.',
      cd: 1.2, dmg: 33, radius: 265, width: 42 },
    { id: 'dragon-darts', name: 'Dracoflechas', type: 'dragon', kind: 'homing', sig: [887], phys: true,
      desc: 'Lanza dos dracoflechas que persiguen a los enemigos.',
      cd: 0.5, dmg: 14, count: 2, spread: 0.35, speed: 360, life: 1.8, size: 7, homing: 6 },
    { id: 'shadow-force', name: 'Golpe Umbrío', type: 'ghost', kind: 'leap', sig: [487], phys: true,
      desc: 'Desapareces y caes sobre el enemigo con una onda de sombra.',
      cd: 1.1, dmg: 38, range: 200, radius: 74, knock: 80 },
    { id: 'spirit-shackle', name: 'Puntada Sombría', type: 'ghost', kind: 'projectile', sig: [724], phys: true,
      desc: 'Flechas fantasma que atraviesan a los enemigos y los frenan.',
      cd: 0.55, dmg: 19, speed: 375, count: 2, spread: 0.14, pierce: 2, life: 1.5, size: 7, slow: 0.4 },
    { id: 'clanging-scales', name: 'Fragor Escamas', type: 'dragon', kind: 'shove', sig: [784],
      desc: 'El estruendo de tus escamas daña y aparta a todos los que tienes cerca.',
      cd: 1.2, dmg: 30, radius: 105, knock: 320 },
    { id: 'darkest-lariat', name: 'Lariat Oscuro', type: 'dark', kind: 'spin', sig: [727], phys: true,
      desc: 'Giras con los brazos abiertos golpeando todo lo que tienes alrededor.',
      cd: 1.0, dmg: 17, radius: 68, count: 4 },
    { id: 'spectral-thief', name: 'Robasombra', type: 'ghost', kind: 'dash', sig: [802], phys: true,
      desc: 'Te deslizas por la sombra de los enemigos golpeando el camino.',
      cd: 0.85, dmg: 34, radius: 140, width: 44 },
    { id: 'dark-void', name: 'Brecha Negra', type: 'dark', kind: 'stun', sig: [491],
      desc: 'Un agujero negro deja a los enemigos sin poder moverse.',
      cd: 1.8, dmg: 26, radius: 92, stun: 1.5 },
    { id: 'judgment', name: 'Sentencia', type: 'normal', kind: 'storm', sig: [493],
      desc: 'Caen rayos de luz sobre muchos enemigos de la pantalla.',
      cd: 1.3, dmg: 32, count: 6, radius: 52, knock: 60 },
    { id: 'techno-blast', name: 'Tecno Shock', type: 'normal', kind: 'beam', sig: [649],
      desc: 'Rayo de energía de su cañón en línea recta.',
      cd: 1.15, dmg: 30, radius: 260, width: 42 },
    { id: 'doom-desire', name: 'Deseo Oculto', type: 'steel', kind: 'meteor', sig: [385],
      desc: 'Estrellas de acero caen y estallan donde están los enemigos.',
      cd: 1.5, dmg: 32, count: 3, radius: 58, knock: 70 },
    { id: 'sunsteel-strike', name: 'Meteoimpacto', type: 'steel', kind: 'dash', sig: [791], phys: true,
      desc: 'Embestida de acero ardiente como un meteoro.',
      cd: 0.9, dmg: 38, radius: 145, width: 48, knock: 90 },
    { id: 'volt-tackle', name: 'Placaje Eléctrico', type: 'electric', kind: 'dash', sig: [25], phys: true,
      desc: 'Te lanzas envuelto en electricidad y arrollas todo a tu paso.',
      cd: 0.8, dmg: 30, radius: 130, width: 42, knock: 70 },
    { id: 'bolt-strike', name: 'Ataque Fulgor', type: 'electric', kind: 'dash', sig: [644], phys: true,
      desc: 'Embestida envuelta en rayos que cruza a los enemigos.',
      cd: 0.9, dmg: 38, radius: 145, width: 48, knock: 80 },
    { id: 'glaciate', name: 'Mundo Gélido', type: 'ice', kind: 'tremor', sig: [646],
      desc: 'Un anillo de hielo sale de ti, golpea a todos los que alcanza y los frena.',
      cd: 1.15, dmg: 24, radius: 118, slow: 0.55 },
    { id: 'secret-sword', name: 'Sable Místico', type: 'fighting', kind: 'boomerang', sig: [647],
      desc: 'Dos tajos de energía salen hacia el enemigo y vuelven a ti.',
      cd: 0.78, dmg: 16, count: 2, spread: 0.55, speed: 350, radius: 230, size: 8 },
    { id: 'meteor-assault', name: 'Asalto Estelar', type: 'fighting', kind: 'dash', sig: [865], phys: true,
      desc: 'Cargas con el puerro por delante y arrollas todo lo que hay en tu camino.',
      cd: 0.85, dmg: 36, radius: 150, width: 46, knock: 100 },
    { id: 'mortal-spin', name: 'Giro Mortífero', type: 'poison', kind: 'spin', sig: [970], phys: true,
      desc: 'Giras golpeando todo lo que tienes alrededor y lo envenenas.',
      cd: 1.05, dmg: 15, radius: 66, count: 4, poison: 1 },
    { id: 'malignant-chain', name: 'Cadena Virulenta', type: 'poison', kind: 'chain', sig: [1025],
      desc: 'Una cadena tóxica salta de un enemigo a otro y los envenena.',
      cd: 0.82, dmg: 24, count: 6, radius: 155, poison: 2 },
    { id: 'attack-order', name: 'Al Ataque', type: 'bug', kind: 'homing', sig: [416], phys: true,
      desc: 'Un enjambre de bichos persigue a los enemigos.',
      cd: 0.46, dmg: 14, count: 3, spread: 0.4, speed: 330, life: 2.0, size: 7, homing: 6 },
    { id: 'stone-axe', name: 'Hachazo Pétreo', type: 'rock', kind: 'scissor', sig: [900], phys: true,
      desc: 'Dos hachazos de piedra cruzados: lo que pilles en el centro recibe los dos.',
      cd: 0.6, dmg: 18, radius: 78, knock: 60 },
    { id: 'genesis-supernova', name: 'Supernova Original', type: 'psychic', kind: 'nova', sig: [151],
      desc: 'Destello psíquico en todas direcciones que atraviesa.',
      cd: 1.3, dmg: 15, speed: 255, count: 12, pierce: 2, life: 1.2, size: 8 },
    { id: 'magma-storm', name: 'Lluvia Ígnea', type: 'fire', kind: 'vortex', sig: [485],
      desc: 'Torbellino de magma que atrae y quema a los enemigos.',
      cd: 3.1, dmg: 13, radius: 74, dur: 2.6, pull: 155, burn: 2 },
    { id: 'crush-grip', name: 'Agarrón', type: 'normal', kind: 'shove', sig: [486], phys: true,
      desc: 'Onda colosal que aplasta y empuja a todos alrededor.',
      cd: 1.35, dmg: 32, radius: 108, knock: 340 },
    { id: 'lunar-blessing', name: 'Plegaria Lunar', type: 'psychic', kind: 'aura', sig: [488],
      desc: 'Luz lunar alrededor que daña y recupera un poco de vida.',
      cd: 0.65, dmg: 14, radius: 80, drain: 1.5 },
    { id: 'seed-flare', name: 'Fulgor Semilla', type: 'grass', kind: 'cross', sig: [492],
      desc: 'Una explosión de semillas en cruz sobre un enemigo.',
      cd: 1.25, dmg: 24, radius: 105, width: 28 },
    { id: 'sacred-sword', name: 'Espada Santa', type: 'fighting', kind: 'melee', sig: [638, 639, 640], phys: true,
      desc: 'Tajo sagrado en arco amplio que golpea con fuerza.',
      cd: 0.55, dmg: 26, radius: 66, arc: 2.2, knock: 100 },
    { id: 'bleakwind-storm', name: 'Vendaval Gélido', type: 'flying', kind: 'vortex', sig: [641],
      desc: 'Torbellino helado que atrae y frena a los enemigos.',
      cd: 3.0, dmg: 13, radius: 76, dur: 2.6, pull: 160, slow: 0.4 },
    { id: 'wildbolt-storm', name: 'Electrotormenta', type: 'electric', kind: 'chain', sig: [642],
      desc: 'Rayo tormentoso que salta entre muchos enemigos cercanos.',
      cd: 0.85, dmg: 25, count: 6, radius: 155 },
    { id: 'sandsear-storm', name: 'Tierra Ardiente', type: 'ground', kind: 'quake', sig: [645],
      desc: 'Olas de arena ardiente que avanzan y queman.',
      cd: 1.2, dmg: 22, count: 7, radius: 38, burn: 1 },
    { id: 'relic-song', name: 'Canto Arcaico', type: 'normal', kind: 'shove', sig: [648],
      desc: 'Un canto antiguo que daña y aparta con fuerza a todos los que tienes cerca.',
      cd: 1.15, dmg: 24, radius: 105, knock: 340 },
    { id: 'water-shuriken', name: 'Shuriken de Agua', type: 'water', kind: 'projectile', sig: [658],
      desc: 'Lanza ráfagas rápidas de shuriken de agua.',
      cd: 0.38, dmg: 11, speed: 420, count: 3, spread: 0.16, life: 1.2, size: 6, pierce: 1 },
    { id: 'geomancy', name: 'Geocontrol', type: 'fairy', kind: 'buff', sig: [716],
      desc: 'No hace daño: acumula mucho ATAQUE ESPECIAL mientras esté activo.',
      cd: 0.85, stat: 'satk', amount: 0.22, dur: 8, stacks: 5 },
    { id: 'diamond-storm', name: 'Tormenta de Diamantes', type: 'rock', kind: 'meteor', sig: [719], phys: true,
      desc: 'Una lluvia de diamantes cae sobre los enemigos cercanos.',
      cd: 1.35, dmg: 24, count: 5, radius: 48, knock: 50 },
    { id: 'steam-eruption', name: 'Chorro de Vapor', type: 'water', kind: 'beam', sig: [721],
      desc: 'Torrente hirviente en línea recta que quema mucho.',
      cd: 1.2, dmg: 31, radius: 265, width: 44, burn: 2 },
    { id: 'natures-madness', name: 'Furia Natural', type: 'fairy', kind: 'shove', sig: [785, 786, 787, 788],
      desc: 'Onda de energía de la isla que daña y empuja alrededor.',
      cd: 1.3, dmg: 29, radius: 102, knock: 300 },
    { id: 'moongeist-beam', name: 'Rayo Umbrío', type: 'ghost', kind: 'beam', sig: [792],
      desc: 'Rayo espectral de luna llena en línea recta.',
      cd: 1.2, dmg: 33, radius: 275, width: 46 },
    { id: 'fleur-cannon', name: 'Cañón Floral', type: 'fairy', kind: 'charge', sig: [801],
      desc: 'Rayo floral enorme tras cargarse un instante.',
      cd: 2.3, charge: 0.7, dmg: 70, radius: 300, width: 50 },
    { id: 'plasma-fists', name: 'Puños Plasma', type: 'electric', kind: 'punch', sig: [807], phys: true,
      desc: 'Tres puñetazos de plasma; el último electrocuta a los enemigos cercanos.',
      cd: 0.68, dmg: 16, count: 3, radius: 62, shockLast: 75 },
    { id: 'double-iron-bash', name: 'Ferropuño Doble', type: 'steel', kind: 'spin', sig: [808, 809], phys: true,
      desc: 'Gira golpeando con sus tuercas de acero todo alrededor.',
      cd: 1.15, dmg: 19, radius: 66, count: 4 },
    { id: 'behemoth-blade', name: 'Tajo Supremo', type: 'steel', kind: 'melee', sig: [888], phys: true,
      desc: 'Espadazo gigante de acero que barre un amplio arco.',
      cd: 0.6, dmg: 29, radius: 74, arc: 2.4, knock: 120 },
    { id: 'behemoth-bash', name: 'Embate Supremo', type: 'steel', kind: 'dash', sig: [889], phys: true,
      desc: 'Carga con el escudo gigante arrollando todo el camino.',
      cd: 0.85, dmg: 38, radius: 145, width: 52, knock: 130 },
    { id: 'dynamax-cannon', name: 'Cañón Dinamax', type: 'dragon', kind: 'charge', sig: [890],
      desc: 'Haz de energía dracónica gigante tras cargarse un instante.',
      cd: 2.35, charge: 0.75, dmg: 74, radius: 315, width: 54 },
    { id: 'wicked-blow', name: 'Golpe Oscuro', type: 'dark', kind: 'melee', sig: [891, 892], phys: true,
      desc: 'Golpe sombrío concentrado de gran potencia en arco.',
      cd: 0.58, dmg: 28, radius: 64, arc: 2.0, knock: 110 },
    { id: 'thunder-cage', name: 'Electrojaula', type: 'electric', kind: 'vortex', sig: [894],
      desc: 'Jaula de rayos que atrae y electrocuta en el centro.',
      cd: 2.9, dmg: 14, radius: 72, dur: 2.5, pull: 150 },
    { id: 'dragon-energy', name: 'Dracoenergía', type: 'dragon', kind: 'nova', sig: [895],
      desc: 'Esferas dracónicas en todas direcciones que atraviesan.',
      cd: 1.3, dmg: 15, speed: 255, count: 14, pierce: 2, life: 1.25, size: 9 },
    { id: 'glacial-lance', name: 'Lanza Glacial', type: 'ice', kind: 'meteor', sig: [896, 898], phys: true,
      desc: 'Lanzas de hielo caen sobre los enemigos cercanos y los frenan.',
      cd: 1.25, dmg: 26, count: 4, radius: 48, slow: 0.5 },
    { id: 'astral-barrage', name: 'Orbes Espectro', type: 'ghost', kind: 'homing', sig: [897, 898],
      desc: 'Fuegos fatuos espectrales que persiguen a los enemigos.',
      cd: 0.55, dmg: 17, count: 2, spread: 0.35, speed: 340, life: 1.9, size: 8, homing: 6 },
    { id: 'springtide-storm', name: 'Ciclón Primavera', type: 'fairy', kind: 'vortex', sig: [905],
      desc: 'Remolino feérico que atrae a los enemigos hacia el centro.',
      cd: 3.0, dmg: 13, radius: 76, dur: 2.6, pull: 160 },
    { id: 'armor-cannon', name: 'Cañón Armadura', type: 'fire', kind: 'charge', sig: [936],
      desc: 'Disparo de cañón ígneo enorme tras cargarse un instante.',
      cd: 2.2, charge: 0.7, dmg: 68, radius: 300, width: 48, burn: 2 },
    { id: 'bitter-blade', name: 'Espada Lamento', type: 'fire', kind: 'melee', sig: [937], phys: true,
      desc: 'Tajos de fuego espectral que recuperan vida con cada golpe.',
      cd: 0.55, dmg: 23, radius: 64, arc: 2.2, knock: 70, drain: 1.5 },
    { id: 'gigaton-hammer', name: 'Martillo Colosal', type: 'steel', kind: 'shove', sig: [959], phys: true,
      desc: 'Martillazo gigante que aplasta y lanza lejos alrededor.',
      cd: 1.4, dmg: 34, radius: 105, knock: 340 },
    { id: 'make-it-rain', name: 'Fiebre Dorada', type: 'steel', kind: 'cone', sig: [1000],
      desc: 'Ráfaga de monedas doradas que atraviesan a los enemigos.',
      cd: 0.75, dmg: 10, count: 9, arc: 1.0, speed: 370, life: 0.6, size: 7, pierce: 1 },
    { id: 'collision-course', name: 'Nitrochoque', type: 'fighting', kind: 'dash', sig: [1007], phys: true,
      desc: 'Embestida prehistórica a toda velocidad que arrasa el paso.',
      cd: 0.85, dmg: 38, radius: 150, width: 48, knock: 100 },
    { id: 'ivy-cudgel', name: 'Garrote Liana', type: 'grass', kind: 'melee', sig: [1017], phys: true,
      desc: 'Golpe veloz con garrote de hiedra en arco amplio.',
      cd: 0.5, dmg: 24, radius: 64, arc: 2.2, knock: 95 },
    { id: 'tera-starstorm', name: 'Teraclúster', type: 'normal', kind: 'nova', sig: [1024],
      desc: 'Cristales brillantes en todas direcciones que lo atraviesan todo.',
      cd: 1.25, dmg: 15, speed: 265, count: 14, pierce: 2, life: 1.25, size: 8 }
  ];

  // Cuerpo a cuerpo (12-10-2026): +20 % de daño y +25 % de alcance y de arco
  // (y -25 % de daño recibido mientras sea tu ataque activo, en player.js).
  // Pegaban bien, pero había que arriesgar mucho más que con los de distancia.
  for (const m of RAW) {
    if (m.kind !== 'melee') continue;
    m.dmg = Math.round(m.dmg * 1.2);
    m.radius = Math.round(m.radius * 1.25);
    if (m.arc) m.arc = Math.min(3, +(m.arc * 1.25).toFixed(2));
  }

  // Pool de movimientos por tipo. El pool `normal` lo tienen todos.
  const POOL = {};
  for (const m of RAW) if (!m.sig) (POOL[m.type] = POOL[m.type] || []).push(m.id);
  // FORK : movimientos exclusivos de cada Pokémon (dex -> ids), ver `sig` más arriba.
  const SIG = {};
  for (const m of RAW) for (const d of m.sig || []) (SIG[d] = SIG[d] || []).push(m.id);
  const sigOn = () => !G.FORK || !G.FORK.features || G.FORK.features.signatures !== false;

  /*
   * Físico o especial (G.Stats), como en los juegos. Los de estado que aquí sí
   * hacen daño van por lo que hacen: trampas y golpes, físicos (Púas, Disparo
   * Demora, Sustituto); efectos y energía, especiales (Tóxico, Granizo, Fuego
   * Fatuo). Los potenciadores (buff) no tienen: no hacen daño.
   */
  const PHYSICAL = new Set(['tackle', 'quick-attack', 'vine-whip', 'razor-leaf', 'wing-attack', 'body-slam', 'poison-sting',
    'bulldoze', 'bug-bite', 'string-shot', 'rock-throw', 'rock-slide', 'karate-chop', 'lick', 'metal-claw', 'bite',
    'bonemerang', 'psycho-cut', 'spikes', 'toxic-spikes', 'meteor-mash', 'substitute', 'aerial-ace', 'flame-wheel',
    // nuevos del 19-10-2026
    'rapid-spin', 'flame-charge', 'seed-bomb', 'sand-tomb', 'magnitude', 'u-turn', 'rock-tomb', 'ice-shard',
    'rolling-kick', 'dynamic-punch', 'shadow-sneak', 'dragon-claw', 'outrage', 'play-rough', 'gyro-ball',
    'sucker-punch', 'night-slash']);

  // Los que disparan bolas necesitan count y spread de base: las mejoras los
  // multiplican y, sin ellos, "+1 proyectil" no sumaba ninguno y el abanico se
  // quedaba en 1,3 rad (Bomba Ácida evolucionada salía hacia los lados).
  for (const m of RAW) {
    if (m.kind !== 'projectile' && m.kind !== 'homing' && m.kind !== 'bounce') continue;
    if (m.count == null) m.count = 1;
    if (m.spread == null) m.spread = 0.12;
  }

  const NON_DAMAGING = new Set(['buff', 'protect', 'decoy', 'rest', 'screen', 'weather']);
  const BY_ID = {};
  for (const m of RAW) {
    m.cat = NON_DAMAGING.has(m.kind) ? null : PHYSICAL.has(m.id) || m.phys ? 'physical' : 'special';
    m.ups = LADDERS[m.kind];
    m.maxLvl = m.ups.length + 1;
    BY_ID[m.id] = m;
  }

  /**
   * Movimientos que este Pokémon puede aprender (sus tipos + normal) y, salvo
   * con `natural`, los que ha aprendido con MT (Tienda Kecleon, ver G.Mons).
   */
  function poolFor(mon, natural) {
    const ids = new Set(POOL.normal);
    for (const t of mon.types) for (const id of (POOL[t] || [])) ids.add(id);
    if (sigOn() && mon.dex) for (const id of SIG[mon.dex] || []) ids.add(id);    // FORK : los suyos
    if (!natural && G.Mons && mon.dex) for (const id of G.Mons.taught(mon.dex)) ids.add(id);
    return [...ids];
  }
  const sigFor = mon => (sigOn() && mon && mon.dex ? (SIG[mon.dex] || []) : []);
  /** FORK : ¿es un movimiento exclusivo (de un solo Pokémon o de su línea de iniciales)? */
  const isSig = id => !!(BY_ID[id] && BY_ID[id].sig);

  /**
   * Instancia de movimiento en una run: los números base de `def` con todas
   * las mejoras de la escalera hasta `lvl` ya aplicadas.
   */
  function instance(id, lvl = 1) {
    const def = BY_ID[id];
    const s = Object.assign({}, def, { id, def, lvl, t: 0 });
    delete s.ups;
    for (let i = 0; i < lvl - 1; i++) applyMods(s, def.ups[i].m);
    return s;
  }

  const MULT = ['dmg', 'cd', 'speed', 'radius', 'dur', 'amount', 'arc', 'width', 'spread', 'life', 'size', 'rate',
                'pull', 'knock', 'stun', 'charge', 'range', 'blastR'];
  const ADD = ['count', 'pierce', 'stacks', 'bounce'];

  function applyMods(s, m) {
    for (const k in m) {
      if (MULT.includes(k) && s[k] != null) s[k] *= m[k];
      else if (ADD.includes(k)) s[k] = (s[k] || 0) + m[k];
      else s[k] = m[k];
    }
  }

  /** Sube de nivel una instancia ya creada. */
  function levelUp(s) {
    if (s.lvl >= s.def.maxLvl) return false;
    applyMods(s, s.def.ups[s.lvl - 1].m);
    s.lvl++;
    return true;
  }

  /** Texto de la próxima mejora, para la carta de subida de nivel. */
  function nextUpText(s) {
    return s.lvl >= s.def.maxLvl ? null : s.def.ups[s.lvl - 1].t;
  }

  /** Movimiento inicial según el tipo principal (si el Pokémon no trae uno). */
  const START = {
    fire: 'ember', water: 'water-gun', grass: 'vine-whip', electric: 'thunder-shock',
    psychic: 'confusion', poison: 'sludge', ground: 'mud-shot', flying: 'gust',
    bug: 'bug-bite', rock: 'rock-throw', ice: 'ice-beam', fighting: 'karate-chop',
    ghost: 'shadow-ball', dragon: 'dragon-rage', fairy: 'fairy-wind', steel: 'metal-claw',
    dark: 'bite', normal: 'tackle'
  };
  function startFor(mon) {
    if (mon.start && BY_ID[mon.start]) return mon.start;
    for (const t of mon.types) if (START[t]) return START[t];
    return 'tackle';
  }

  // ---------------- evolución de movimientos ----------------
  /*
   * Un movimiento al NIVEL MÁXIMO evoluciona si en esa run has cogido alguna
   * vez la mejora de su condición (`needs`, un id de LevelUp.STATS). Sale una
   * carta dorada. Los potenciadores (buff) no evolucionan.
   */
  const NEED_NAME = { hp: 'Vigor', atk: 'Potencia', spd: 'Carrera', cd: 'Reflejos', def: 'Coraza',
                      rgn: 'Síntesis', mag: 'Imán', xp: 'Aprendizaje' };
  // Condición de cada uno. Al evolucionar se llama igual con « +» (Puño Meteoro +):
  // así ningún nombre de movimiento queda gastado en una evolución.
  const EVO = {
    'tackle': 'hp',           'quick-attack': 'spd',
    'body-slam': 'atk',       'hyper-voice': 'cd',
    'ember': 'atk',           'flamethrower': 'cd',
    'fire-spin': 'rgn',       'heat-wave': 'hp',
    'water-gun': 'atk',       'bubble': 'spd',
    'hydro-pump': 'atk',      'vine-whip': 'atk',
    'razor-leaf': 'cd',       'leaf-storm': 'rgn',
    'giga-drain': 'hp',       'thunder-shock': 'atk',
    'discharge': 'def',       'thunderbolt': 'cd',
    'confusion': 'cd',        'psybeam': 'atk',
    'psychic': 'mag',         'sludge': 'atk',
    'poison-sting': 'spd',    'toxic': 'rgn',
    'mud-shot': 'atk',        'bulldoze': 'atk',
    'gust': 'spd',            'wing-attack': 'atk',
    'bug-bite': 'atk',        'string-shot': 'cd',
    'bug-buzz': 'rgn',        'rock-throw': 'atk',
    'rock-slide': 'cd',       'ice-beam': 'atk',
    'powder-snow': 'spd',     'karate-chop': 'atk',
    'aura-sphere': 'cd',      'lick': 'atk',
    'shadow-ball': 'cd',      'dragon-rage': 'atk',
    'fairy-wind': 'atk',      'dazzling-gleam': 'rgn',
    'metal-claw': 'atk',      'flash-cannon': 'def',
    'bite': 'atk',            'dark-pulse': 'spd',
    'night-shade': 'rgn',
    'bonemerang': 'atk',      'psycho-cut': 'cd',
    'spikes': 'atk',          'toxic-spikes': 'rgn',
    'hail': 'cd',             'meteor-mash': 'atk',
    'will-o-wisp': 'cd',      'substitute': 'def',
    'aerial-ace': 'spd',      'flame-wheel': 'spd',
    'bubble-beam': 'atk',     'hex': 'mag',
    // nuevos del 19-10-2026
    'hyper-beam': 'atk',      'rapid-spin': 'spd',
    'flame-charge': 'spd',    'whirlpool': 'rgn',
    'seed-bomb': 'atk',       'energy-ball': 'rgn',
    'solar-beam': 'cd',       'thunder-wave': 'atk',
    'electro-ball': 'spd',    'extrasensory': 'def',
    'mist-ball': 'cd',        'acid-spray': 'rgn',
    'sand-tomb': 'hp',        'magnitude': 'atk',
    'whirlwind': 'spd',       'air-slash': 'cd',
    'signal-beam': 'atk',     'u-turn': 'rgn',
    'rock-tomb': 'hp',        'ancient-power': 'def',
    'power-gem': 'atk',       'ice-shard': 'cd',
    'freeze-dry': 'atk',      'rolling-kick': 'spd',
    'vacuum-wave': 'def',     'dynamic-punch': 'atk',
    'shadow-sneak': 'cd',     'ominous-wind': 'mag',
    'dragon-breath': 'atk',   'dragon-claw': 'atk',
    'outrage': 'hp',          'draining-kiss': 'rgn',
    'play-rough': 'atk',      'disarming-voice': 'def',
    'mirror-shot': 'atk',     'gyro-ball': 'def',
    'sucker-punch': 'atk',    'night-slash': 'spd',
    // catálogo completo pokesurvivor.com
    'psyshock': 'atk',        'extreme-speed': 'spd',
    'explosion': 'hp',        'fire-blast': 'atk',
    'fire-punch': 'atk',      'lava-plume': 'rgn',
    'surf': 'spd',            'waterfall': 'atk',
    'scald': 'atk',           'water-pulse': 'cd',
    'thunder': 'cd',          'thunder-punch': 'cd',
    'blizzard': 'cd',         'ice-punch': 'spd',
    'drain-punch': 'rgn',     'sludge-bomb': 'rgn',
    'earthquake': 'atk',      'acrobatics': 'spd',
    'hurricane': 'spd',       'x-scissor': 'cd',
    'megahorn': 'atk',        'silver-wind': 'def',
    'stone-edge': 'spd',      'dragon-pulse': 'atk',
    'crunch': 'atk',          'moonblast': 'cd',
    // exclusivos oficiales con condición exacta
    'psystrike': 'cd',        'sacred-fire': 'atk',
    'origin-pulse': 'hp',     'seed-flare': 'rgn',
    'plasma-fists': 'spd',    'glacial-lance': 'atk',
    'glaciate': 'hp',         'secret-sword': 'atk',
    'malignant-chain': 'rgn', 'shadow-force': 'spd',
    'diamond-storm': 'def',   'judgment': 'cd',
    'relic-song': 'cd',       'photon-geyser': 'cd',
    'roar-of-time': 'cd',     'dynamax-cannon': 'hp',
    'aeroblast': 'spd',       'blue-flare': 'atk',
    'moongeist-beam': 'cd',   'doom-desire': 'mag',
    'dark-void': 'def',       'dragon-ascent': 'spd',
    'precipice-blades': 'atk','thousand-arrows': 'def',
    'sunsteel-strike': 'atk', 'behemoth-blade': 'atk'
  };
  // Lo que gana al evolucionar, según cómo funcione.
  const EVO_MODS = {
    projectile: { t: '×1,8 daño, +2 proyectiles, +2 perforación y más grandes', m: { dmg: 1.8, count: 2, pierce: 2, size: 1.3, spread: 1.1 } },
    melee:      { t: '×1,9 daño, más alcance y golpea en 360°', m: { dmg: 1.9, radius: 1.3, arc: 9 } },
    beam:       { t: '×1,8 daño, rayo un 50% más grueso y más largo', m: { dmg: 1.8, width: 1.5, radius: 1.2, cd: 0.85 } },
    orbit:      { t: '+2 orbes, ×1,7 daño y más radio', m: { count: 2, dmg: 1.7, radius: 1.15 } },
    nova:       { t: '+6 proyectiles, ×1,6 daño y +1 perforación', m: { count: 6, dmg: 1.6, pierce: 1 } },
    aura:       { t: '×1,8 daño y un 35% más de radio', m: { dmg: 1.8, radius: 1.35 } },
    boomerang:  { t: '×1,8 daño, +1 bumerán y más alcance', m: { dmg: 1.8, count: 1, radius: 1.2, size: 1.2 } },
    chain:      { t: '×1,7 daño y +3 saltos', m: { dmg: 1.7, count: 3, radius: 1.2 } },
    mine:       { t: '×1,8 daño, +2 minas y explosión más grande', m: { dmg: 1.8, count: 2, radius: 1.25 } },
    meteor:     { t: '×1,7 daño, +2 meteoros y más radio', m: { dmg: 1.7, count: 2, radius: 1.2 } },
    turret:     { t: '×1,8 daño, +1 a la vez y dispara más rápido', m: { dmg: 1.8, count: 1, rate: 0.8 } },
    dash:       { t: '×1,9 daño, más distancia y menos recarga', m: { dmg: 1.9, radius: 1.25, cd: 0.8 } },
    trail:      { t: '×1,8 daño, charcos más grandes y duraderos', m: { dmg: 1.8, radius: 1.25, dur: 1.3 } },
    cone:       { t: '×1,7 daño, +4 disparos y +1 perforación', m: { dmg: 1.7, count: 4, pierce: 1 } },
    homing:     { t: '×1,8 daño, +2 proyectiles y más grandes', m: { dmg: 1.8, count: 2, size: 1.3, spread: 1.2 } },
    bounce:     { t: '×1,8 daño, +2 rebotes y +1 proyectil', m: { dmg: 1.8, bounce: 2, count: 1, spread: 1.3 } },
    charge:     { t: '×1,8 daño, rayo un 50% más grueso y carga más rápido', m: { dmg: 1.8, width: 1.5, charge: 0.7 } },
    spin:       { t: '×1,8 daño, +1 vuelta y más radio', m: { dmg: 1.8, count: 1, radius: 1.2 } },
    quake:      { t: '×1,8 daño, +3 ondas y ondas más grandes', m: { dmg: 1.8, count: 3, radius: 1.25 } },
    vortex:     { t: '×1,8 daño, más radio y atrae más fuerte', m: { dmg: 1.8, radius: 1.3, pull: 1.4 } },
    shove:      { t: '×1,8 daño, más radio y empuja más', m: { dmg: 1.8, radius: 1.25, knock: 1.4 } },
    stun:       { t: '×1,8 daño, más radio y aturde más rato', m: { dmg: 1.8, radius: 1.3, stun: 1.4 } },
    punch:      { t: '×1,8 daño y +2 directos', m: { dmg: 1.8, count: 2 } },
    cross:      { t: '×1,8 daño y brazos más largos y anchos', m: { dmg: 1.8, radius: 1.25, width: 1.35 } },
    scissor:    { t: '×1,8 daño y tajos más largos', m: { dmg: 1.8, radius: 1.3 } },
    leap:       { t: '×1,8 daño y onda más grande', m: { dmg: 1.8, radius: 1.3, range: 1.15 } },
    tremor:     { t: '×1,8 daño y un 30% más de radio', m: { dmg: 1.8, radius: 1.3 } },
    storm:      { t: '×1,7 daño, +3 rayos y más radio', m: { dmg: 1.7, count: 3, radius: 1.2 } },
    wave:       { t: '×1,8 daño, ola más ancha y arrastra más', m: { dmg: 1.8, width: 1.35, knock: 1.4 } },
    chainjump:  { t: '×1,7 daño y +3 saltos', m: { dmg: 1.7, count: 3, radius: 1.2 } },
    explode:    { t: '×1,8 daño y un 30% más de radio', m: { dmg: 1.8, radius: 1.3 } }
  };
  // FORK : los exclusivos de daño también evolucionan (con Potencia).
  for (const m of RAW) if (m.sig && !EVO[m.id] && EVO_MODS[m.kind]) EVO[m.id] = 'atk';

  const evoName = name => name + ' +';

  /** ¿Puede evolucionar ya? → { name, needs, needName, text, ready } o null */
  function evoInfo(m, statsTaken) {
    const needs = EVO[m.id];
    if (!needs || m.evolved || m.lvl < m.def.maxLvl || !EVO_MODS[m.kind]) return null;
    return { name: evoName(m.def.name), needs, needName: NEED_NAME[needs], text: EVO_MODS[m.kind].t,
             ready: !!(statsTaken && statsTaken[needs]) };
  }

  /** Evoluciona una instancia (cambia nombre y potencia; sigue siendo del mismo tipo). */
  function evolve(m) {
    if (!EVO[m.id] || m.evolved) return false;
    applyMods(m, EVO_MODS[m.kind].m);
    m.baseName = m.name;
    m.name = evoName(m.baseName);
    m.evolved = true;
    return true;
  }

  G.Moves = { ALL: RAW, BY_ID, POOL, poolFor, sigFor, instance, levelUp, nextUpText, startFor,
              EVO, NEED_NAME, evoInfo, evolve, isSig, SIG };
})();
