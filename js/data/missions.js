/* ============ missions.js — plantillas de misiones diarias y semanales ============
 * Cada día salen 3 diarias y cada semana 2 semanales (hora de España), con
 * objetivos y tipos sorteados. Se completan jugando y el premio se recoge en
 * la pantalla de Misiones. La lógica está en systems/progress.js.
 *
 *   ev      evento que la hace avanzar (ver G.Progress.event)
 *   match   (datos, parámetro) -> ¿cuenta este evento?
 *   value   datos -> cuánto vale; con mode 'max' se queda el mayor, con
 *           'add' (por defecto) se suma (1 si no hay value)
 *   param   'type': sortea un tipo Pokémon para la misión
 *
 * FORK : missions permanentes (`permanent`). Toujours affichées, jamais renouvelées :
 * chacune a plusieurs paliers (`goals`) ; une fois la récompense d'un palier récupérée,
 * le suivant apparaît, plus dur et mieux payé (`permRewards` par palier, ou `rewards`
 * propre à la mission). Le progrès s'additionne (mode 'add') ou garde le meilleur
 * résultat (mode 'max'). Interrupteur : G.FORK.features.permMissions.
 */
G.MissionDefs = (() => {
  const T = t => G.U.TYPE_NAME[t];
  const min = d => Math.floor(d.time / 60);

  const daily = [
    { id: 'kill', ev: 'kill', goals: [300, 500, 800], reward: { t1: 2, coins: 150 },
      text: n => `Derrota a ${n} Pokémon` },
    { id: 'killType', ev: 'kill', param: 'type', goals: [30, 50, 80], reward: { t1: 2, coins: 200 },
      match: (d, t) => d.types.includes(t), text: (n, t) => `Derrota a ${n} Pokémon de tipo ${T(t)}` },
    { id: 'survive', ev: 'runEnd', mode: 'max', value: min, goals: [5, 7, 9], reward: { t1: 3, coins: 200 },
      text: n => `Aguanta ${n} minutos en una run` },
    { id: 'level', ev: 'runEnd', mode: 'max', value: d => d.level, goals: [8, 12, 15], reward: { t1: 2, coins: 200 },
      text: n => `Llega al nivel ${n} en una run` },
    { id: 'boss', ev: 'kill', match: d => d.boss, goals: [1, 2], reward: { t1: 3, coins: 250 },
      text: n => (n === 1 ? 'Derrota a un jefe' : `Derrota a ${n} jefes`) },
    { id: 'chest', ev: 'chest', goals: [1, 2], reward: { t1: 2, coins: 200 },
      text: n => (n === 1 ? 'Abre un cofre con candado' : `Abre ${n} cofres con candado`) },
    { id: 'coins', ev: 'runEnd', value: d => d.coins, goals: [100, 200, 300], reward: { t1: 2, coins: 150 },
      text: n => `Recoge ${n} monedas en tus runs` },
    { id: 'playType', ev: 'runEnd', param: 'type', mode: 'max', value: min, goals: [3], reward: { t1: 3, coins: 200 },
      match: (d, t) => d.types.includes(t), text: (n, t) => `Aguanta ${n} minutos con un Pokémon de tipo ${T(t)}` },
    { id: 'item', ev: 'item', goals: [1], reward: { t1: 2, coins: 150 },
      text: () => 'Encuentra un objeto equipable' },
    { id: 'evolve', ev: 'evolve', goals: [1], reward: { t1: 3, coins: 250 },
      text: () => 'Evoluciona un movimiento' }
  ];

  const weekly = [
    { id: 'wkill', ev: 'kill', goals: [4000, 6000], reward: { t10: 1, coins: 800 },
      text: n => `Derrota a ${n.toLocaleString('es')} Pokémon` },
    { id: 'wrift', ev: 'rift', goals: [1, 2], reward: { t10: 1, coins: 1000 },
      text: n => (n === 1 ? 'Gana una pelea en una grieta' : `Gana ${n} peleas en grietas`) },
    { id: 'wboss', ev: 'kill', match: d => d.boss, goals: [4, 6], reward: { t10: 1, coins: 900 },
      text: n => `Derrota a ${n} jefes` },
    { id: 'wsurvive', ev: 'runEnd', mode: 'max', value: min, goals: [12, 15], reward: { t10: 1, coins: 1000 },
      text: n => `Aguanta ${n} minutos en una run` },
    { id: 'wevolve', ev: 'evolve', goals: [3, 5], reward: { t10: 1, coins: 900 },
      text: n => `Evoluciona ${n} movimientos` },
    { id: 'wdaily', ev: 'missionDone', match: d => d.daily, goals: [8, 12], reward: { t10: 1, coins: 800 },
      text: n => `Completa ${n} misiones diarias` }
  ];

  // FORK : récompense de chaque palier des permanentes (mieux que les hebdomadaires :
  // 1 ticket ×10 et 800-1000 pièces). tL = Ticket Légendaire (100 tirages).
  const permRewards = [
    { t10: 1, coins: 2000 },
    { t10: 2, coins: 4000 },
    { t10: 3, coins: 8000 },
    { t10: 5, coins: 15000 },
    { tL: 1, t10: 5, coins: 30000 }
  ];
  const big = n => n.toLocaleString('es');

  const permanent = [
    { id: 'pkill', ev: 'kill', goals: [2000, 10000, 30000, 75000, 150000],
      text: n => `Derrota a ${big(n)} Pokémon` },
    { id: 'pboss', ev: 'kill', match: d => d.boss, goals: [5, 20, 50, 120, 300],
      text: n => `Derrota a ${big(n)} jefes` },
    { id: 'psurvive', ev: 'runEnd', mode: 'max', value: min, goals: [10, 15, 20, 25, 30],
      text: n => `Aguanta ${n} minutos en una run` },
    { id: 'plevel', ev: 'runEnd', mode: 'max', value: d => d.level, goals: [15, 20, 25, 30, 40],
      text: n => `Llega al nivel ${n} en una run` },
    { id: 'prift', ev: 'rift', goals: [3, 10, 25, 50, 100],
      text: n => `Gana ${n} peleas en grietas` },
    { id: 'pevolve', ev: 'evolve', goals: [5, 15, 40, 80, 150],
      text: n => `Evoluciona ${n} movimientos` },
    { id: 'pchest', ev: 'chest', goals: [10, 30, 75, 150, 300],
      text: n => `Abre ${n} cofres con candado` },
    { id: 'pcoins', ev: 'runEnd', value: d => d.coins, goals: [1000, 5000, 15000, 40000, 100000],
      text: n => `Recoge ${big(n)} monedas en tus runs` },
    { id: 'pmissions', ev: 'missionDone', goals: [10, 30, 75, 150, 300],
      text: n => `Completa ${n} misiones diarias o semanales` }
  ];

  const BY = {};
  for (const m of daily.concat(weekly, permanent)) BY[m.id] = m;

  return { daily, weekly, permanent, permRewards, BY };
})();
