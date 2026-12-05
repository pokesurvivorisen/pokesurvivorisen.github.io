/* ============ changelog.js — novedades del juego ============
 * Lo que ve la gente en el botón "Novedades" de la barra de arriba: cambios
 * de juego y fallos arreglados (nada de servidores ni bases de datos).
 * La fecha más nueva, arriba. En cada fecha, por apartados:
 *   new  lo nuevo · chg  cambios y ajustes · fix  fallos arreglados
 * Cada línea en español y en inglés.
 */
G.CHANGELOG = [
  { d: '2026-12-05', title: ['Una Mochila más llena', 'A fuller Bag'], new: [
    ['Combate por turnos: la Mochila tiene bolsillos como en DS (Curación, Estados, Revivir y PP, Combate) y objetos nuevos en pixel art: Poción Máxima, Restaurar Todo, Agua Fresca, Refresco, Limonada, Leche Mu-mu, Antídoto, Antiparaliz, Antiquemar, Antihielo, Despertar, Revivir Máximo, Elixir, Elixir Máximo, los objetos X (Ataque, Defensa, Ataque Esp., Defensa Esp., Velocidad, Precisión) y Directo. Las pociones de siempre tienen dibujo nuevo.',
     'Turn-based battles: the Bag has pockets like on DS (Healing, Status, Revives & PP, Battle) and new pixel-art items: Max Potion, Full Restore, Fresh Water, Soda Pop, Lemonade, Moomoo Milk, Antidote, Paralyze Heal, Burn Heal, Ice Heal, Awakening, Max Revive, Elixir, Max Elixir, the X items (Attack, Defense, Sp. Atk, Sp. Def, Speed, Accuracy) and Dire Hit. The usual potions have new sprites.']
  ], chg: [
    ['Partidas más fluidas en móvil cuando hay muchos enemigos: el destello blanco de los golpes ya casi no cuesta nada, y en calidad baja (o automática en un móvil lento) los enemigos y los decorados no tienen sombra y la lluvia, la nieve y la arena se dibujan con menos partículas. El juego y la calidad alta se ven igual que antes.',
     'Smoother runs on phones when there are lots of enemies: the white hit flash now costs almost nothing, and on low quality (or automatic quality on a slow phone) enemies and scenery have no ground shadow and rain, snow and sand are drawn with fewer particles. Gameplay and high quality look the same as before.']
  ], fix: [
    ['Móvil y tablet: las pantallas empiezan siempre debajo de la barra de arriba (en vertical tapaba el título y el botón Volver de la Mochila, la Tienda y el Equipo de combate), el panel de sonido ya no tapa su botón, el Gacha ya no se sale por la derecha, la cabecera del Casino y del póker se lee bien, el botón «¿Una idea?» ya no tapa el menú y el botón Jugar de la sala ya no ocupa media pantalla en horizontal.',
     'Phones and tablets: screens now always start below the top bar (in portrait it covered the title and Back button of the Bag, the Shop and the Battle team), the sound panel no longer hides its own button, the Gacha no longer overflows to the right, the Casino and poker headers are readable, the "Got an idea?" button no longer covers the menu and the room\'s Play button no longer takes half the screen in landscape.'],
    ['Póker Texas Hold\'em: la mesa tiene su fondo y se puede desplazar (en horizontal, el botón Levantarse quedaba fuera de la pantalla); en horizontal la mesa y el historial van uno al lado del otro. En el Casino en horizontal, la barra de arriba se esconde para dejar sitio a la mesa y cada juego se abre arriba del todo.',
     'Texas Hold\'em poker: the table has its background and can scroll (in landscape the Stand up button was off screen); in landscape the table and the hand history sit side by side. In the Casino in landscape, the top bar hides to make room for the table and each game opens at the top.'],
    ['Ajustes > Controles: en móvil, la parte táctil va primero; las teclas del mando se leen una debajo de otra en pantallas estrechas. Mejoras: los botones anchos ya no aplastan el nombre de la mejora. Menú más compacto en móviles pequeños en horizontal.',
     'Settings > Controls: on phones the touch section comes first; gamepad buttons are listed one under the other on narrow screens. Upgrades: wide buttons no longer squash the upgrade name. More compact menu on small phones in landscape.']
  ] },
  { d: '2026-12-04', title: ['Combates por turnos y póker', 'Turn-based battles and poker'], new: [
    ['Nuevo: el Pueblo ISEN en el centro de la Plaza. Calles, casas, farolas, buzones y vallas, y se puede entrar en todos los edificios: el Centro Pokémon (la enfermera cura a tus Pokémon y te hace un regalo cada día), la Tienda Pokémon (tickets, Mentas y Cápsulas), la Sala de MT (otras MT cada día, una en oferta), el Bazar de Meowth (objetos para empezar las partidas, uno en oferta) y el Café Miltank (bebidas que te hacen correr más rápido por la Plaza). En cada casa vive un Pokémon con algo que contarte (pulsa E o tócalo para hablar).',
     'New: ISEN Town in the middle of the Plaza. Streets, houses, lamps, mailboxes and fences, and you can go inside every building: the Pokémon Center (the nurse heals your Pokémon and gives you a gift every day), the Poké Mart (tickets, Mints and Capsules), the TM Hall (other TMs every day, one on sale), Meowth\'s Bazaar (items to start your runs with, one on sale) and the Miltank Café (drinks that make you run faster around the Plaza). A Pokémon lives in each house with something to tell you (press E or tap it to talk).'],
    ['Buzón de ideas: botón «¿Una idea?» abajo a la izquierda del inicio para mandar a los creadores del juego un arreglo, algo que añadir o lo que quieras (con una cuenta conectada; una idea cada 2 minutos, 10 al día).',
     'Ideas box: "Got an idea?" button at the bottom left of the home screen to send the game\'s creators a fix, something to add or anything you like (with a signed-in account; one idea every 2 minutes, 10 per day).'],
    ['Nuevo: póker Texas Hold\'em, en «Jugar» y en el Casino Rocket. Dos cartas cada uno, cinco en la mesa (flop, turn y river), ciega pequeña y ciega grande, botón que gira, subidas mínimas, all-in con botes secundarios y abatimiento con la mejor mano de 5 cartas. Miaouss reparte y se lleva una pequeña comisión. Solo: contra 3 bots de la Team Rocket (Arbok, Smogogo, Qulbutoké, Persian...), cada uno con su manera de jugar; con amigos: invítalos con el «+» de una plaza libre, y los bots ocupan las que sobran (2 bots si sois dos). Tres mesas (entrada de 2 000, 10 000 o 50 000 Pokémonedas), animaciones de cartas y fichas, historial de la mano y tabla de combinaciones.',
     'New: Texas Hold\'em poker, in "Play" and in the Rocket Casino. Two cards each, five on the table (flop, turn and river), small and big blinds, a moving dealer button, minimum raises, all-ins with side pots and a showdown with the best 5-card hand. Meowth deals and takes a small cut. Alone: against 3 Team Rocket bots (Arbok, Weezing, Wobbuffet, Persian...), each with its own style; with friends: invite them with the "+" of a free seat, and bots take the rest (2 bots if you are two). Three tables (2,000, 10,000 or 50,000 PokéCoin buy-in), card and chip animations, hand history and a hand rankings chart.'],
    ['Nuevo modo en «Jugar»: el combate por turnos, como en las consolas portátiles. Tu equipo de hasta 6 Pokémon de tu colección, todos al nivel 50, con 4 ataques cada uno y sus estadísticas reales; la tabla de tipos de los juegos, golpes críticos, prioridad, estados (quemado, paralizado, envenenado, dormido, congelado, confuso), cambios de estadísticas y la Mochila (pociones, Cura Total y Revivir). Solo en la sala: contra un bot con un equipo parecido al tuyo; con un amigo: el uno contra el otro. Se gana en Pokémonedas.',
     'New mode in "Play": turn-based battles, like on handheld consoles. Your team of up to 6 Pokémon from your collection, all at level 50, with 4 moves each and their real stats; the type chart from the games, critical hits, priority, status conditions (burn, paralysis, poison, sleep, freeze, confusion), stat changes and the Bag (potions, Full Heal and Revive). Alone in the room: against a bot with a team like yours; with a friend: against each other. You earn Pokémonedas.'],
    ['Combate por turnos: cada Pokémon tiene su habilidad (unas 100 funcionan, como Intimidación, Levitación o Absorbe Elec), lleva un objeto (Restos, objetos Elección, Vidasfera, Banda Focus, bayas, objetos de tipo...), hay lluvia, sol, tormenta de arena y granizo, y casi 100 ataques nuevos que cada Pokémon aprende como en los juegos (Protección, Descanso, Recuperación, Terremoto, Trampa Rocas...). Botón «Equipo de combate» en el menú para elegir tus 6 Pokémon, sus 4 ataques y su objeto, con su habilidad, naturaleza y estadísticas.',
     'Turn-based battles: each Pokémon has its ability (about 100 work, like Intimidate, Levitate or Volt Absorb), holds an item (Leftovers, Choice items, Life Orb, Focus Sash, berries, type items...), there is rain, sun, sandstorm and hail, and almost 100 new moves that each Pokémon learns like in the games (Protect, Rest, Recover, Earthquake, Stealth Rock...). "Battle team" button in the menu to choose your 6 Pokémon, their 4 moves and their item, with their ability, nature and stats.']
  ], fix: [
    ['Blackjack Rocket: la tabla de estrategia ya no propone abandonar (aquí no se puede) y está corregida para estas reglas (dividir siempre los ases y los 8, plantarse con 9-9 contra 10). Encima, un «Consejo» con lo que de verdad puedes hacer: si ya has pedido carta o no te llegan las monedas, ya no te dice que dobles ni que dividas.',
     'Rocket Blackjack: the strategy chart no longer suggests surrendering (not possible here) and is fixed for these rules (always split aces and 8s, stand on 9-9 vs 10). On top, an "Advice" line with what you can really do: after hitting, or without enough coins, it no longer tells you to double or split.']
  ] },
  { d: '2026-12-03', title: ['Ajustes de la Plaza y vista', 'Plaza and view tweaks'], new: [
    ['Móvil y pantalla completa: menús adaptados en vertical y horizontal (barra superior, menú, colección, mejoras y casino sin desbordar), botón de pantalla completa accesible desde el inicio, la pausa y la Plaza, opción para jugar en vertical con cámara adaptada, chat de la Plaza plegable con contador y barra de ataques ajustada a pantallas estrechas.',
     'Mobile and fullscreen: menus adapted to portrait and landscape (topbar, menu, collection, upgrades and casino without overflow), fullscreen button available from login, pause and the Plaza, option to play in portrait with an adapted camera, collapsible Plaza chat with unread count and move bar fitted to narrow screens.'],
    ['Diez bornes de velocidad más repartidas por toda la Plaza (dentro del parque central, cerca de las cuevas y hacia los bordes).',
     'Ten more speed towers spread all around the Plaza (inside the central park, near the caves and toward the edges).'],
    ['Plaza: Pokémon aleatorios (algunos shiny) pasean ahora por el parque, los barrios y las cuevas.',
     'Plaza: random Pokémon (some shiny) now roam around the park, the districts and the caves.'],
    ['Movimientos exclusivos: desde el nivel 10, si tu Pokémon tiene un ataque exclusivo y aún no lo ha aprendido, siempre sale en las cartas de nivel (y se añade aunque los 4 huecos estén llenos). Más de 30 nuevos movimientos exclusivos (Lunala, Zacian, Zamazenta, Eternatus, Koraidon, Ogerpon, Terapagos, Greninja, iniciales finales de Paldea...).',
     'Signature moves: from level 10 on, if your Pokémon has a signature move and hasn\'t learned it yet, it always appears in the level-up cards (and is added even if all 4 slots are full). Over 30 new signature moves (Lunala, Zacian, Zamazenta, Eternatus, Koraidon, Ogerpon, Terapagos, Greninja, final Paldea starters...).'],
    ['Blackjack Rocket: botón «Tabla de estrategia» para abrir al lado la tabla de estrategia básica (con tu mano y la carta del crupier marcadas al momento).',
     'Rocket Blackjack: "Strategy chart" button to show the basic strategy table on the side (highlighting your active hand and the dealer\'s upcard).']
  ], chg: [
    ['Rendimiento: juego más fluido cuando se juntan muchos ataques a la vez (proyectiles, rayos, cortes, partículas, números de daño y búsqueda de objetivos).',
     'Performance: smoother gameplay when many attacks go off at once (projectiles, beams, slashes, particles, damage numbers and target lookups).'],
    ['Vista lejana: +12,5 % de vista con cada compra (×1,5 como máximo con las cuatro; antes ×2).',
     'Far sight: +12.5% view with each purchase (×1.5 at most with all four; was ×2).']
  ] },
  { d: '2026-12-02', title: ['Jefes más temibles', 'Fiercer bosses'], new: [
    ['Seis ataques nuevos para los jefes, las grietas y las mazmorras: Cometa (una gran zona que te sigue, se para y cae con una onda de choque), Ráfaga (muchas zonas pequeñas y muy rápidas que apuntan a donde vas), Metralla (bolas que estallan en muchos fragmentos), Damero (una casilla de cada dos explota, luego las otras), Santuario (casi todo explota alrededor del jefe salvo unos círculos azules) y Tijeras (dos láseres que se cierran sobre ti). Cada jefe tiene ahora un ataque más (y los legendarios también).',
     'Six new attacks for bosses, rifts and dungeons: Comet (a big zone that follows you, stops and falls with a shockwave), Flurry (lots of small, very fast zones aimed where you are going), Shrapnel (orbs that burst into many fragments), Checkerboard (every other tile explodes, then the rest), Sanctuary (almost everything around the boss explodes except a few blue circles) and Scissors (two lasers closing in on you). Every boss now has one more attack (legendaries too).'],
    ['Vista lejana: el cursor también está en la pausa (Esc) durante la partida, y la vista cambia al momento.',
     'Far sight: the slider is also in the pause menu (Esc) during the run, and the view changes right away.'],
    ['Compañero: puedes elegir su versión shiny (botón «Shiny» en Mejoras > Compañero) si la tienes. Se ve así en la partida, en grupo y en la Plaza.',
     'Buddy: you can pick its shiny version ("Shiny" button in Upgrades > Buddy) if you own it. It shows that way in runs, in groups and in the Plaza.'],
    ['Gacha: botón «Tirada automática», que hace todas las tiradas que te permiten tus tickets (las más grandes primero), sin la animación, con 3 segundos para ver cada resultado. «Detener» (o Esc) para parar.',
     'Gacha: "Auto pull" button, which does every pull your tickets allow (biggest first), without the animation, with 3 seconds to see each result. "Stop" (or Esc) to stop.'],
    ['Logo pixel del ISEN, nuestra escuela, en la esquina de arriba a la izquierda de la pantalla de inicio y del menú.',
     'Pixel ISEN logo, our school, in the top-left corner of the login screen and the main menu.'],
    ['Casino Rocket: dos juegos nuevos, Blackjack Rocket (Miaouss reparte; puedes doblar y dividir, y el blackjack paga 3 a 2) y Póker Rocket (vídeo póker en tres tiros: dos veces guardas las cartas buenas y cambias el resto; desde una doble pareja, cobras), con cartas en pixel art y Miaouss, Arbok y Persian como J, Q y K.',
     'Rocket Casino: two new games, Rocket Blackjack (Meowth deals; you can double and split, and blackjack pays 3 to 2) and Rocket Poker (video poker in three rounds: twice you keep the good cards and swap the rest; two pair or better pays), with pixel-art cards and Meowth, Arbok and Persian as J, Q and K.'],
    ['La Plaza es tres veces más ancha (nueve veces más grande): mercado, huerto de bayas, lago, ruinas, campamento, laberinto de setos, plaza del monumento y bosque profundo, con muchos decorados nuevos (puestos, tiendas de campaña, hoguera, setos, pozo, estatuas de Poké Ball...). Y diez carteles secretos bien escondidos, con códigos de 10 a 20 partidas gratis en el casino (tragaperras, ruleta, blackjack o póker).',
     'The Plaza is three times wider (nine times bigger): market, berry orchard, lake, ruins, camp, hedge maze, monument square and deep forest, with lots of new decorations (stalls, tents, campfire, hedges, well, Poké Ball statues...). And ten well-hidden secret signs, with codes for 10 to 20 free plays at the casino (slots, roulette, blackjack or poker).'],
    ['La Plaza tiene bornes de velocidad: pasa junto a una (a lo largo de las avenidas y entre los barrios) y tu Pokémon corre mucho más rápido durante 6 segundos.',
     'The Plaza has speed towers: walk past one (along the avenues and between the districts) and your Pokémon runs much faster for 6 seconds.'],
    ['Plaza: tres cuevas con dos entradas cada una (entra y sal cuantas veces quieras), un templo, ruinas con un templo derrumbado, obeliscos, arcos, champiñones gigantes, rocas y un rincón barbacoa. El laberinto de setos es más bonito (pasillos de grava, setos con flores) y los diez carteles secretos están mejor escondidos, con códigos nuevos.',
     'Plaza: three caves with two entrances each (go in and out as often as you like), a temple, ruins with a fallen temple, obelisks, arches, giant mushrooms, boulders and a barbecue corner. The hedge maze looks nicer (gravel paths, flowering hedges) and the ten secret signs are better hidden, with new codes.']
  ], chg: [
    ['Vista lejana: +25 % de vista con cada compra (×2 como máximo con las cuatro; antes ×3).',
     'Far sight: +25% view with each purchase (×2 at most with all four; was ×3).'],
    ['Las invitaciones de tus amigos también salen en plena partida, arriba de la pantalla (como mucho una cada 30 segundos). Si te unes, tu partida termina y entras en su sala.',
     'Friend invites now also show up mid-run, at the top of the screen (at most one every 30 seconds). If you join, your run ends and you enter their room.'],
    ['Pokémonedas al acabar la partida ×2, en todas las dificultades.',
     'PokéCoins at the end of a run ×2, on every difficulty.'],
    ['Sala más clara: jugadores, invitaciones, modo y dificultad en apartados, y el modo en dos tarjetas con lo que es cada uno. Mejoras > Compañero: su ficha a la izquierda (grande, animado, en shiny si lo eliges, con sus valores al empezar) y la elección o las mejoras a la derecha.',
     'Clearer room: players, invites, mode and difficulty in sections, and the mode as two cards explaining each one. Upgrades > Buddy: its card on the left (big, animated, shiny if you choose, with its starting stats) and the picker or upgrades on the right.'],
    ['Amuletos Iris: cada uno da ahora +2 % de shiny en TODOS los banners del gacha, y se suman: con las 9 regiones completas, 19 % de shiny (antes, 2 % sólo en el banner de su región).',
     'Shiny Charms: each one now gives +2% shiny on EVERY gacha banner, and they add up: with all 9 regions complete, 19% shiny (before, 2% only on its own region\'s banner).'],
    ['Gacha: los botones de tirada, ordenados por tipo de ticket y del mismo tamaño. En la tirada automática ya se ven las cartas de cada tirada.',
     'Gacha: pull buttons sorted by ticket type and all the same size. Auto pull now shows the cards of each pull.'],
    ['Protección contra trampas: las monedas, los tickets, los Pokémon y las mejoras ya no se pueden cambiar desde la consola del navegador (la partida se vuelve a cargar), ni tocando la copia guardada en el navegador.',
     'Anti-cheat: coins, tickets, Pokémon and upgrades can no longer be changed from the browser console (the game reloads), nor by editing the copy saved in the browser.'],
    ['Idiomas: el juego queda sólo en francés y en inglés (se quitan el español, el italiano, el portugués y el chino). Si tenías elegido otro, el juego sigue el idioma de tu navegador.',
     'Languages: the game is now only in French and English (Spanish, Italian, Portuguese and Chinese are gone). If you had picked another one, the game follows your browser language.']
  ], fix: [
    ['Las zonas de ataque en el suelo ya no te alcanzan por encima o por debajo de lo que se ve.',
     'Ground attack zones no longer hit you above or below what is shown.']
  ] },
  { d: '2026-12-01', title: ['Nidos con huevos', 'Nests with eggs'], new: [
    ['«Jugar» lleva siempre a la sala, aunque estés solo: invita a tus amigos (lista con barra), elige el modo y la dificultad (ya no están en el menú) y pulsa el gran botón «Jugar». Y desde el perfil de cualquier jugador (ranking, amigos, Plaza) puedes añadirlo a tus amigos.',
     '"Play" always takes you to the room, even alone: invite your friends (scrolling list), pick the mode and the difficulty (no longer in the menu) and press the big "Play" button. And from any player\'s profile (ranking, friends, Plaza) you can add them as a friend.'],
    ['Duelo de 2 a 4 jugadores, cada uno para sí: el último en pie gana la ronda (si se acaba el tiempo, quien tenga más vida). Con más jugadores, la arena es más grande.',
     'Duels for 2 to 4 players, every player for themselves: the last one standing wins the round (if time runs out, whoever has the most HP). With more players, the arena is bigger.'],
    ['Duelo: en la sala, el anfitrión elige las reglas: cuántos ataques lleva cada uno, de cuántos en cuántos van unidos (se lanzan a la vez), su nivel, la vida, la velocidad, el daño, la recarga, las rondas para ganar y la duración de cada ronda.',
     'Duel: in the room, the host picks the rules: how many moves each player brings, how many are linked together (fired at once), their level, HP, speed, damage, cooldown, rounds to win and round length.'],
    ['Nueva Plaza (en el menú): un lugar abierto a todos los jugadores conectados, seáis amigos o no. Pasea con el Pokémon que quieras enseñar (y su compañero), toca a otro jugador para ver su ficha y charla en el chat común (Intro para escribir).',
     'New Plaza (in the menu): a place open to every connected player, friends or not. Walk around with the Pokémon you want to show off (and its buddy), tap another player to see their card and talk in the shared chat (Enter to type).'],
    ['Movimientos exclusivos: Mewtwo tiene Onda Mental, Lugia Aerochorro, Ho-Oh Fuego Sagrado, Rayquaza Ascenso Draco, Arceus Sentencia, Pikachu Placaje Eléc., los iniciales finales Planta Feroz, Anillo Ígneo o Hidrocañón, y muchos legendarios más. Salen casi siempre al subir de nivel. Y Psicocarga para todos los de tipo Psíquico.',
     'Signature moves: Mewtwo has Psystrike, Lugia Aeroblast, Ho-Oh Sacred Fire, Rayquaza Dragon Ascent, Arceus Judgment, Pikachu Volt Tackle, final starters Frenzy Plant, Blast Burn or Hydro Cannon, and many more legendaries. They almost always show up when you level up. Plus Psyshock for every Psychic type.'],
    ['Nidos Pokémon: tres huevos con mucha vida en un nido de paja. Los Pokémon salen de los huevos que quedan enteros; rómpelos para que salgan menos y ganar mucha experiencia, y si los rompes todos, el nido queda superado al momento.',
     'Pokémon nests: three eggs with lots of HP on a straw nest. Pokémon hatch from the eggs still whole; break them so fewer come out and earn lots of experience, and if you break them all, the nest is cleared at once.']
  ], chg: [
    ['En grupo, cuando alguien coge un objeto, todos pueden elegir si se lo quedan. Las grietas se abren cada 2 min 30 s y siempre cerca del grupo. Nueva carta de nivel, de vez en cuando: «Olvidar» un movimiento para liberar su hueco. Los refugios ya no tienen el borde de puntos azul.',
     'In a group, when someone picks up an item, everyone can choose whether to take it. Rifts open every 2 min 30 s and always near the group. New level-up card, now and then: "Forget" a move to free its slot. Shelters no longer have the blue dotted border.'],
    ['Refugios más visibles: sombras más oscuras con un borde claro que parpadea, también en los láseres y rayos en cruz y en los anillos pequeños. Las arenas de las grietas y mazmorras son un 30 % más grandes. Vista lejana: un 20 % más lejos por nivel (antes 10 %) y un cuarto nivel.',
     'Easier-to-see shelters: darker shadows with a blinking light border, now also for lasers, cross beams and small rings. Rift and dungeon arenas are 30% bigger. Far sight: 20% farther per level (was 10%) and a fourth level.'],
    ['El compañero progresa contigo durante la partida: en cada nivel que subes pega más fuerte, dispara más a menudo y más lejos, crece un poco y gana un disparo más cada 15 niveles. En la sala, el modo «Cooperativo» se llama ahora «Aventura».',
     'Your buddy grows with you during the run: each level you gain makes it hit harder, shoot more often and farther, grow a little, and it gains an extra shot every 15 levels. In the room, the "Co-op" mode is now called "Adventure".'],
    ['Al encontrar un objeto sin hueco libre, el nuevo aparece arriba, en azul, con su descripción, y cada objeto que llevas muestra la suya junto a su icono. Entradas de mazmorras y túneles con dibujos pixelados, y en la mazmorra se entra y se sale por el lado de abajo de la cueva.',
     'When you find an item with no free slot, the new one shows at the top, in blue, with its description, and each item you hold shows its own next to its icon. Dungeon and tunnel entrances now have pixel-art sprites, and you enter and leave the dungeon through the bottom side of the cave.']
  ], fix: [
    ['En grupo, ahora ves también el compañero de cada uno de tus amigos, que sigue a su Pokémon.',
     'In a group, you now also see each friend\'s buddy following their Pokémon.'],
    ['La mejora Vista lejana no hacía nada en la partida: ahora sí ves un 50 % más lejos con cada compra.',
     'The Far sight upgrade did nothing in the run: now you really see 50% farther with each purchase.'],
    ['Vista lejana: un cursor en Mejoras para elegir hasta dónde ves en la partida, de la vista normal a todo lo comprado.',
     'Far sight: a slider in Upgrades to choose how far you see in the run, from the normal view up to everything you bought.'],
    ['Se acabaron los tirones cuando un jefe lanza un gran ataque y aparecen las sombras de los refugios. El compañero va un poco más lejos de ti, te sigue aunque corras mucho y dispara casi sin parar.',
     'No more stutters when a boss charges a big attack and shelter shadows appear. Your buddy stays a bit farther from you, keeps up even when you run fast and fires almost nonstop.'],
    ['Refugios: en las grietas, mazmorras, Eternatus y la Sentencia de Arceus, cuando se prepara un gran ataque de zona, unas sombras negras detrás de las rocas, cristales, columnas y muros muestran dónde esconderse. Arceus tiene un nuevo ataque, el Juicio, del que sólo protege una columna. Arceus ya no os manda lejos, al sitio de Eternatus, si no lo vencisteis. En la Plaza, quien se va ya no se queda quieto a la vista de los demás.',
     'Shelters: in rifts, dungeons, Eternatus and Arceus\'s Judgment, when a big area attack is charging, black shadows behind rocks, crystals, pillars and walls show where to hide. Arceus has a new attack, Judgment, that only a pillar protects you from. Arceus no longer sends you far away to Eternatus\'s spot if you didn\'t beat it. In the Plaza, someone who leaves no longer stays frozen in view of the others.']
  ] },
  { d: '2026-11-30', title: ['Cooperativo en red local', 'Co-op on local networks'], new:[
    ['Mazmorras: muchas más entradas, ahora excavadas en una gran roca, por dentro una cueva y con un jefe mucho más fuerte; se puede salir por donde se entró. Los túneles bajan a un laberinto subterráneo con un cofre al fondo y una escalera para volver a subir. Regiones mucho más grandes, con lagos más grandes, ríos, bosques espesos y caminos. El tiempo dura un minuto.',
     'Dungeons: many more entrances, now carved into a big rock, a cave inside and a much stronger boss; you can leave the way you came in. Tunnels lead down to an underground maze with a chest at the end and a ladder to climb back up. Much bigger regions, with bigger lakes, rivers, thick forests and paths. Weather lasts one minute.'],
    ['La carta cobra vida: mazmorras secretas con un jefe y su tesoro, ruinas Unown (toca las estatuas en el orden de la tablilla), nidos Pokémon de un solo tipo con más experiencia y shiny, Kecleon con su tienda en el mapa, túneles entre regiones lejanas, guardianes legendarios que despiertan si te quedas en su región, trampas de cada bioma (géiseres de lava, arenas movedizas, carámbanos, estalactitas, burbujas tóxicas), tiempo propio de cada región, arbustos, cajas y rocas con mejor botín, y un minimapa con niebla, los lugares y los cofres con candado ya vistos.',
     'The map comes alive: secret dungeons with a boss and its treasure, Unown ruins (touch the statues in the order shown on the tablet), single-type Pokémon nests with more experience and shinies, Kecleon with its shop on the map, tunnels between distant regions, legendary guardians that awaken if you stay in their region, biome traps (lava geysers, quicksand, icicles, stalactites, toxic bubbles), weather of its own in each region, bushes, crates and rocks with better loot, and a minimap with fog, the places and the locked chests you have already seen.'],
    ['Nueva mejora Vista lejana (10 000, 20 000 y 40 000): la cámara se aleja un poco más en cada nivel para ver venir a los enemigos.',
     'New Far sight upgrade (10,000, 20,000 and 40,000): the camera pulls back a little more at each level so you can see enemies coming.'],
    ['Minuto 20: Eternatus Dinamax Infinito, gigante y mucho más fuerte (vida ×2,5, daño ×1,4, 4 minutos para vencerlo) con cuatro megaataques: Cañón Dinamax, Lluvia de meteoros, Onda Infinita y Rayo Infinito (escóndete detrás de algo). Da dos tickets ×10 y dos Tickets Legendarios de más.',
     'Minute 20: Eternamax Eternatus, giant and much stronger (HP ×2.5, damage ×1.4, 4 minutes to beat it) with four mega attacks: Dynamax Cannon, Meteor shower, Infinite Wave and Eternabeam (hide behind something). It gives two extra ×10 tickets and two extra Legendary Tickets.'],
    ['Grietas: los legendarios tienen menos vida al principio y mucha más después (sube con los minutos de partida), y pegan más fuerte. Sus ataques llegan más lejos y sus zonas son más grandes, atacan más a menudo y a veces encadenan dos. Nuevo ataque, la Deflagración: escóndete detrás de una columna o una roca. Los rayos y las ondas de choque tampoco te dan si estás a cubierto.',
     'Rifts: legendaries have less HP early on and much more later (it grows with the run\'s minutes), and hit harder. Their attacks reach farther with bigger zones, they attack more often and sometimes chain two. New attack, the Blast: hide behind a pillar or a rock. Beams and shockwaves don\'t hit you either if you\'re in cover.'],
    ['Mejoras con pestañas: Mejoras, Objetos y Compañero. Compañero (200 000 Pokémonedas, para cada Pokémon): uno de tus Pokémon le sigue en pequeño en cada partida y dispara solo; se elige y se mejora en su pestaña. Objetos iniciales: se eligen entre los objetos permanentes de la Mochila; el 2.º y el 3.º, con «Más objetos iniciales» (500 000 y 1 000 000). Las mejoras cuestan 5 veces más.',
     'Upgrades now have tabs: Upgrades, Items and Buddy. Buddy (200,000 Pokécoins, for each Pokémon): a tiny version of one of your Pokémon follows it every run and shoots on its own; you choose and upgrade it in its tab. Starting items: chosen from the permanent items in your Bag; the 2nd and 3rd with "More starting items" (500,000 and 1,000,000). Upgrades cost 5 times more.'],
    ['Bolsa de objetos (en Mejoras, para cada Pokémon): lleva 2 y luego 3 objetos a la vez. Mejoras nuevas: Segunda oportunidad, Evasión, Absorción y Cazajefes. 5 objetos nuevos: Periscopio, Polvo Brillo, Raíz Grande, Cinta Fuerte e Imán. En la Tienda Kecleon: tickets del gacha y, por 100 000 Pokémonedas, un objeto permanente para tu compañero, que lleva en cada partida.',
     'Item bag (in Upgrades, for each Pokémon): hold 2 and then 3 items at once. New upgrades: Second chance, Evasion, Absorption and Boss hunter. 5 new items: Scope Lens, Bright Powder, Big Root, Muscle Band and Magnet. In the Kecleon Shop: gacha tickets and, for 100,000 Pokécoins, a permanent item for your partner that it holds in every run.'],
    ['Minuto 20: el cielo se tiñe de rojo y Eternatus arrastra a todo el grupo a su guarida. Es un legendario más fuerte que los de las grietas, con sus tres tiempos y sus recargas, y da un ticket ×10 y un Ticket Legendario de más. Arceus sigue llegando en el minuto 30.',
     'Minute 20: the sky turns red and Eternatus drags the whole group into its lair. It is a stronger legendary than the rift ones, with its three stages and recharges, and gives an extra ×10 ticket and Legendary Ticket. Arceus still arrives at minute 30.'],
    ['Sala: si no conecta con un amigo de la misma red (escuela, casa), aparece el botón «Red local: permitir el micrófono». Permitidlo en los dos ordenadores y se encuentran; el micrófono se apaga al momento y no se graba nada.',
     'Room: if you can\'t connect with a friend on the same network (school, home), a "Local network: allow the microphone" button appears. Allow it on both computers and they find each other; the microphone turns off right away and nothing is recorded.'],
    ['Ranking por dificultad: Difícil, Pesadilla e Infierno tienen ahora su propio ranking (antes sólo contaba Normal), con una pestaña para cada una. El ranking también dice que sólo cuentan las partidas de 2 minutos o más, y lo avisa al acabar una partida más corta.',
     'Ranking by difficulty: Hard, Nightmare and Hell now have their own ranking (before, only Normal counted), with a tab for each. The ranking also says that only runs of 2 minutes or more count, and tells you when a shorter run ends.']
  ], chg: [
    ['Más fluido: el mapa se prepara poco a poco alrededor de la pantalla, en los momentos libres entre dos imágenes, en vez de dibujarse de golpe al llegar a una zona nueva: se acabaron los tirones al recorrer el mapa.',
     'Smoother: the map is prepared bit by bit around the screen, in the free time between two frames, instead of being drawn all at once when you reach a new area: no more stutters while exploring.'],
    ['Los Pokémon llegan en oleadas que van a más (unos 30 s), con un respiro de unos 14 s entre una y otra, sin mareas, para recoger y recolocarse.',
     'Pokémon come in waves that build up (about 30 s), with a break of about 14 s between them and no surges, to collect items and reposition.'],
    ['Todas las dificultades son mucho más fáciles: los enemigos (también jefes y legendarios) tienen 4 veces menos vida y hacen 4 veces menos daño. Pesadilla es ahora como el Normal de antes.',
     'Every difficulty is much easier: enemies (bosses and legendaries too) have 4 times less HP and deal 4 times less damage. Nightmare is now like the old Normal.'],
    ['En Normal, los enemigos tienen todavía menos vida: un 15 % de la de antes.',
     'On Normal, enemies have even less HP: 15% of what they had before.'],
    ['Grietas: los legendarios vuelven a tener su vida y su daño de antes (también en Normal) y luchan en tres tiempos: a un 75 %, un 50 % y un 25 % de vida se recargan y durante 10 s ningún ataque les hace daño, mientras atacan en furia, más rápido y más fuerte. Luego siguen con un ataque más.',
     'Rifts: legendaries get back their old HP and damage (on Normal too) and fight in three stages: at 75%, 50% and 25% HP they recharge and for 10 s no attack hurts them while they attack in a frenzy, faster and harder. Then they carry on with one more attack.'],
    ['Jefes y legendarios: cinco ataques nuevos (rayos en estrella, ondas de disparos, cargas seguidas, vórtice que te atrae y grietas en el suelo), y los legendarios de las grietas tienen uno más. El láser que gira ya hace daño cada vez que te pasa por encima.',
     'Bosses and legendaries: five new attacks (star-shaped beams, waves of shots, chained charges, a vortex that pulls you in and cracks in the ground), and rift legendaries get one more. The rotating laser now hurts every time it sweeps over you.'],
    ['El primer objeto que encuentras ya no se equipa solo: eliges equiparlo o no.',
     'The first item you find is no longer equipped automatically: you choose whether to equip it.'],
    ['Se gana menos experiencia (sobre todo en Difícil, Pesadilla e Infierno, que la multiplicaban hasta por 10) y los jefes de la partida tienen el doble de vida.',
     'You earn less experience (especially on Hard, Nightmare and Hell, which multiplied it up to 10 times) and the bosses during a run have twice the HP.'],
    ['Jefes y legendarios de las grietas: en Difícil, Pesadilla e Infierno su vida sube menos (×1,4, ×2 y ×3,2 en vez de ×2, ×4 y ×10), sobre todo en cooperativo.',
     'Bosses and rift legendaries: on Hard, Nightmare and Hell their HP goes up less (×1.4, ×2 and ×3.2 instead of ×2, ×4 and ×10), especially in co-op.'],
    ['Jefes mucho más resistentes: los legendarios de las grietas tienen el triple de vida que antes, y los jefes de la partida vuelven a tener la suya (también en Normal).',
     'Much tougher bosses: rift legendaries have three times the HP they used to, and the bosses during a run get their full HP back (on Normal too).'],
    ['El ranking se actualiza a los pocos minutos (antes podía tardar hasta 2 horas en enseñar las marcas nuevas de tus amigos).',
     'The ranking updates within a few minutes (before, your friends\' new records could take up to 2 hours to show up).'],
    ['Los Pokémon salvajes tienen menos vida al principio de la partida (un 40 % menos al empezar); la diferencia se va reduciendo hasta el minuto 8. Los jefes y los legendarios no cambian.',
     'Wild Pokémon have less HP early in a run (40% less at the start); the gap shrinks until minute 8. Bosses and legendaries are unchanged.']
  ], fix: [
    ['Cooperativo: arreglado un fallo que podía impedir conectarse con un amigo.',
     'Co-op: fixed a bug that could stop you from connecting with a friend.'],
    ['Colección: con un filtro que deja pocos Pokémon, las casillas ya no se estiran a lo alto de la lista.',
     'Collection: with a filter that leaves only a few Pokémon, the tiles no longer stretch to the height of the list.']
  ] },
  { d: '2026-11-29', title: ['Eventos, jefes y arenas', 'Events, bosses and arenas'], new: [
    ['Cooperativo: arriba a la izquierda, una ficha por compañero con su retrato, su nombre, el nivel, la vida con los PV, el escudo, si está K.O. (y si le están levantando) y a cuántos metros está si no se ve.',
     'Co-op: at the top left, a card for each teammate with their portrait, name, level, HP bar with numbers, shield, K.O. state (and revive progress) and how far away they are when off screen.'],
    ['Once eventos nuevos a mitad de partida: pandilla de Meowth, estampida de Tauros, enjambre de Beedrill, Snorlax dormido, Kecleon ambulante (tienda con las monedas de la partida), huevo que defender (el Pokémon que nace se une a tu colección), lluvia de Minior, medianoche fantasma, baile de Clefairy, emboscada Rocket y banco de Magikarp.',
     'Eleven new mid-run events: Meowth gang, Tauros stampede, Beedrill swarm, sleeping Snorlax, wandering Kecleon (a shop using the run’s coins), an egg to defend (the Pokémon that hatches joins your collection), Minior shower, ghostly midnight, Clefairy dance, Rocket ambush and Magikarp shoal.'],
    ['Jefes y legendarios de las grietas con ataques nuevos según su tipo, que se turnan: anillos, espirales y abanicos de disparos, láser que gira, embestida que deja un rastro, ondas de choque, lluvia de zonas, invocaciones, teletransporte, muros con un hueco y zonas que te siguen. Todos se avisan en el suelo. Enfurecidos, atacan más rápido y ganan un ataque más.',
     'Bosses and rift legendaries get new type-based attacks in rotation: rings, spirals and sweeping fans of shots, a rotating laser, a charge that leaves a trail, shockwaves, rains of zones, summons, teleports, walls with a gap and zones that follow you. All of them are telegraphed on the ground. When enraged, they attack faster and gain one more attack.'],
    ['Arenas de las grietas más grandes (de 18 a 24 casillas de radio según el tipo) y decoradas: columnas, rocas, cristales o árboles para cubrirse, hierba alta y una o dos trampas, siempre con el centro y los puntos de llegada despejados.',
     'Bigger rift arenas (18 to 24 tiles in radius depending on the type) with decorations: pillars, rocks, crystals or trees to take cover behind, tall grass and one or two traps, always keeping the centre and arrival points clear.'],
    ['Más decorado en todo el mapa según el bioma: flores, setas, hojas, conchas, estrellas de mar, huesos, nenúfares, juncos, escombros y cristales en el suelo, y arbustos, tocones, estalagmitas, pinchos de obsidiana o de hielo, barcas varadas, farolas, cajas y estatuas Unown, algunos para cubrirse.',
     'More scenery across the map depending on the biome: flowers, mushrooms, leaves, shells, starfish, bones, lily pads, reeds, rubble and crystals on the ground, plus bushes, stumps, stalagmites, obsidian or ice spikes, stranded boats, street lamps, crates and Unown statues, some of which give cover.']
  ] },
  { d: '2026-11-28', title: ['Códigos promocionales', 'Promo codes'], fix: [
    ['Duelo: al cambiar de Pokémon y volver a la sala, la lista de ataques ya es la del Pokémon nuevo.',
     'Duel: after switching Pokémon and coming back to the room, the moves list now matches the new Pokémon.'],
    ['Duelo: ya se ven los ataques del rival (bolas de fuego, chorros, minas...), no sólo el daño que hacen.',
     'Duel: you can now see your opponent\'s attacks (fireballs, jets, mines...), not just the damage they deal.']
  ], new: [
    ['Minimapa arriba a la derecha desde el principio de la partida: el terreno de alrededor con los colores de cada bioma, lo que ves en pantalla, tus compañeros, los enemigos, los jefes, la grieta y los altares, manantiales y cofres con candado.',
     'Minimap at the top right from the start of every run: the surrounding terrain in each biome’s colours, what you see on screen, your teammates, enemies, bosses, the rift and the altars, springs and locked chests.'],
    ['Misiones permanentes: siempre están en la pantalla de Misiones y no se renuevan. Cada una tiene 5 niveles con premios cada vez mayores (tickets ×10, muchas monedas y un Ticket Legendario en el último).',
     'Permanent missions: always on the Missions screen and never refresh. Each has 5 tiers with bigger and bigger rewards (×10 tickets, lots of coins and a Legendary Ticket on the last one).'],
    ['Dificultades bajo «Jugar»: Difícil (enemigos ×2 de vida y daño), Pesadilla (×4) e Infierno (×10), con recompensas multiplicadas igual. Cada una se desbloquea sobreviviendo 15 minutos en la anterior.',
     'Difficulty levels under "Play": Hard (enemies ×2 HP and damage), Nightmare (×4) and Hell (×10), with rewards multiplied the same. Each one unlocks by surviving 15 minutes in the previous one.'],
    ['Duelo 1 contra 1: en la sala, el anfitrión elige «Duelo» y os enfrentáis en una arena cerrada, con los ataques que cada uno ha elegido y potenciadores que aparecen en el suelo. Gana quien se lleve 2 rondas.',
     '1 vs 1 Duel: in the room, the host picks "Duel" and you fight in a closed arena, with the moves each of you chose and boosts that appear on the ground. First to win 2 rounds wins.'],
    ['Botón «Código» arriba: escribe un código promocional para recibir su regalo (cada código sirve una vez por cuenta).',
     '"Code" button at the top: enter a promo code to get its gift (each code works once per account).']
  ], chg: [
    ['Se quita el botón Guardar: la partida se sube sola a la nube unos segundos después de cada cambio y al cerrar el juego.',
     'The Save button is gone: your game uploads to the cloud by itself a few seconds after each change and when you close the game.'],
    ['Vínculos de las grietas: ahora se pueden juntar hasta 6 movimientos en un mismo hueco (antes 4), y se lanzan todos a la vez.',
     'Rift bonds: you can now link up to 6 moves in the same slot (was 4), and they all fire at once.'],
    ['La partida se guarda sola en la nube unos segundos después de cada cambio y al salir de la pestaña: ya no hace falta pulsar Guardar.',
     'Your game now saves to the cloud by itself a few seconds after each change and when you leave the tab: no need to press Save anymore.'],
    ['Duelo: los ataques se eligen en la misma ventana de la sala, y sólo aparecen cuando el anfitrión elige el duelo.',
     'Duel: moves are chosen in the room window itself, and only appear when the host picks the duel.'],
    ['Duelo: el anfitrión elige con un control el nivel de los ataques (de 1 a 5), el mismo para los dos.',
     'Duel: the host picks the moves\' level with a slider (1 to 5), the same for both players.'],
    ['Casino Rocket: partidas ilimitadas mientras tengas monedas, pantalla más grande y un juego nuevo, la Ruleta Rocket.',
     'Rocket Casino: unlimited plays as long as you have coins, a bigger screen and a new game, Rocket Roulette.'],
    ['El Ticket Legendario ahora hace 100 tiradas de golpe (como una ×100) con un solo ticket.',
     'The Legendary Ticket now does 100 pulls at once (like a ×100) with a single ticket.']
  ] },
  { d: '2026-11-27', title: ['Nace PokéSurvivor ISEN', 'PokéSurvivor ISEN is born'], new: [
    ['PokéSurvivor ISEN: esta versión es un fork de PokéSurvivor (de JPTER78) y funciona sin servidores: tu partida se guarda en este navegador. Los amigos, el cooperativo y el ranking volverán cuando el fork tenga su propio servidor.',
     'PokéSurvivor ISEN: this version is a fork of PokéSurvivor (by JPTER78) and works without servers: your game is saved in this browser. Friends, co-op and the leaderboard will come back once the fork has its own server.'],
    ['Biomas en el mapa: el mapa ya no cambia entero cada 4 minutos, sino que está hecho de regiones. Además del bosque, la cueva y el volcán, hay playas, tundra helada (el hielo resbala), ciudades, marismas y ruinas, cada uno con su terreno, su clima, su música y sus Pokémon más frecuentes.',
     'Biomes on the map: the whole map no longer changes every 4 minutes; it is now made of regions. Besides the forest, the cave and the volcano, there are beaches, frozen tundra (the ice is slippery), cities, marshes and ruins, each with its own terrain, weather, music and most common Pokémon.'],
    ['Ticket Legendario: una tirada con Épica como mínimo y muchas más Legendarias. Lo sueltan a veces los jefes, los legendarios de las grietas, los cofres con candado y Gholdengo.',
     'Legendary Ticket: one pull with at least an Epic and many more Legendaries. Bosses, rift legendaries, locked chests and Gholdengo sometimes drop it.'],
    ['Casino Rocket en el menú principal, cuando quieras: el del evento del Team Rocket, con Tragaperras Rocket, Voltorb escondido, Carrera Rocket y ¡Atrapa a Pikachu! (premio: Pikachu shiny y Tickets Legendarios). Ya no aparece durante las partidas.',
     'Rocket Casino in the main menu, whenever you want: the one from the Team Rocket event, with Rocket Slots, Hidden Voltorb, Rocket Race and Catch Pikachu! (prize: shiny Pikachu and Legendary Tickets). It no longer appears during runs.']
  ], chg: [
    ['Muchos más tickets: los Pokémon, los jefes, las grietas, los cofres con candado y el Pokémon perdido sueltan unas dos veces más. A cambio, en el gacha las Legendarias salen la mitad (0,75 % en vez de 1,5 %).',
     'Many more tickets: Pokémon, bosses, rifts, locked chests and the lost Pokémon drop about twice as many. In exchange, Legendaries come out half as often in the gacha (0.75% instead of 1.5%).']
  ] },
  { d: '2026-10-23', title: ['Ranking de daño a Arceus y Tablas', 'Arceus damage ranking and Plates'], new: [
    ["Botón de YouTube arriba, junto a Novedades: lleva al canal del juego y, cuando hay directo, se pone rojo con «EN DIRECTO» y te lleva a verlo.",
     "YouTube button at the top, next to What's new: it takes you to the game's channel and, when there is a live stream, it turns red with \"LIVE\" and takes you to watch it."],
    ["Ranking partido en dos: a la izquierda, el daño que le has hecho a Arceus; a la derecha, el tiempo aguantado, como siempre. Las dos mitades se cargan a la vez. Todas las tablas empiezan de cero.",
     "The ranking is now split in two: on the left, the damage you dealt to Arceus; on the right, the time survived, as always. Both halves load at once. Every board starts from zero."],
    ["Sentencia de Arceus: ahora se le puede pegar. Es invencible y sólo recibe una pequeña parte del daño (cada vez menos), y los ataques le apuntan cuando no queda ningún legendario.",
     "Arceus's Judgment: you can now hit it. It is invincible and only takes a small part of the damage (less and less over time), and your attacks aim at it when no legendary is left."],
    ["Tablas: en cada partida Arceus lleva una al azar, que le da su tipo (se avisa al entrar en la arena). Ya no hay un tipo de ataque que sea siempre el mejor.",
     "Plates: in every run Arceus holds a random one, which gives it its type (you are told when you enter the arena). No move type is always the best anymore."]
  ], chg: [
    ["En el minuto 35, Arceus rompe el objeto de todos (Banda Focus incluida).",
     "At minute 35, Arceus breaks everyone's item (Focus Sash included)."],
    ["Los legendarios de la Sentencia ya no son el doble de fuertes que el anterior: cada uno tiene un 25 % más de vida y un 15 % más de daño, así que se pueden tumbar. Ya no hay límite de 45 minutos en el ranking.",
     "The Judgment legendaries are no longer twice as strong as the previous one: each one has 25% more HP and 15% more damage, so they can be taken down. There is no 45-minute limit in the ranking anymore."],
    ['Los movimientos evolucionados ya no cambian de nombre: se llaman igual con un «+» (Puño Meteoro pasa a Puño Meteoro +). Hacen lo mismo que antes y se siguen distinguiendo por el borde dorado.',
     'Evolved moves no longer change their name: they keep it with a "+" (Meteor Mash becomes Meteor Mash +). They work just like before and still stand out with their golden border.'],
    ["Puño Meteoro pega menos: 24 de daño en vez de 34 y una zona un poco más pequeña. Al máximo y evolucionado hacía casi el doble que Avalancha; ahora están a la par.",
     "Meteor Mash hits softer: 24 damage instead of 34 and a slightly smaller area. Maxed and evolved it dealt almost twice as much as Rock Slide; now they are on par."],
    ["En la Sentencia de Arceus, el veneno y las quemaduras quitan poco y siempre lo mismo a los legendarios (antes el veneno quitaba un % de su vida): envenenar y huir ya no sirve, hay que pegarles.",
     "In Arceus's Judgment, poison and burns deal a small, fixed amount to the legendaries (poison used to take a % of their HP): poisoning them and running away no longer works, you have to hit them."]
  ] },
  { d: '2026-10-22', title: ['Esferas de Mundo Misterioso, Amuletos Iris y gacha ×100', 'Mystery Dungeon orbs, Shiny Charms and ×100 gacha'], new: [
    ['Esferas de Mundo Misterioso: objetos de un solo uso que se encuentran durante la partida (cofres, jefes y, a veces, al derrotar a un Pokémon). Soporesfera, Ralentosfera y Rafagaesfera duermen, frenan o lanzan lejos a los enemigos; Focosfera, Luminosfera y Rapidosfera te dan crítico, más campo de visión o velocidad a ti y a los compañeros cercanos. Llevas hasta 4 distintas (3 de cada) y se usan con las teclas 5-8, tocando su casilla encima de los ataques o con X / Y en el mando. A los jefes y legendarios les afectan menos.',
     'Mystery Dungeon orbs: single-use items you find during the run (chests, bosses and sometimes when you defeat a Pokémon). Slumber Orb, Slow Orb and Blowback Orb put enemies to sleep, slow them down or blow them away; Focus Orb, Luminous Orb and Quick Orb give critical hits, a wider view or speed to you and nearby teammates. You carry up to 4 different ones (3 of each) and use them with keys 5-8, by tapping their slot above your moves, or with X / Y on a controller. Bosses and legendaries are less affected.'],
    ['Amuletos Iris: uno por región (Kanto, Johto, Hoenn, Sinnoh, Teselia, Kalos, Alola, Galar y Paldea). Al completar la Pokédex de una región (legendarios incluidos) te dan su Amuleto Iris y en su banner del gacha los shiny salen el doble: del 1 % al 2 %. Los tienes en la Mochila, con lo que te falta para cada uno. Si ya habías completado alguna región, el suyo ya es tuyo.',
     'Shiny Charms: one per region (Kanto, Johto, Hoenn, Sinnoh, Unova, Kalos, Alola, Galar and Paldea). Complete a region\'s Pokédex (legendaries included) to get its Shiny Charm, and shinies become twice as likely in its gacha banner: from 1% to 2%. You can find them in your Bag, along with how many you still need for each one. If you had already completed a region, its charm is already yours.'],
    ['Gacha: nueva tirada ×100, con 100 tickets normales o con 10 tickets ×10 (son diez ×10 seguidas, cada una con su Épica asegurada). La tragaperras gira 10 veces enseñando lo mejor de cada ×10 y al final ves un resumen (nuevos, shiny y Pokémonedas) con las cartas de mejor a peor. Para que quepa, ya no está la tirada ×1: se tira de 10 en 10 o de 100 en 100.',
     'Gacha: new ×100 pull, with 100 normal tickets or with 10 ×10 tickets (ten ×10 pulls in a row, each with its guaranteed Epic). The slot machine spins 10 times showing the best of each ×10, and at the end you get a summary (new, shiny and PokéCoins) with the cards sorted from best to worst. To make room, the ×1 pull is gone: you pull 10 or 100 at a time.'],
    ['Gacha: botón Saltar (o Esc) durante la animación: se acaba la tragaperras y salen todas las cartas de golpe.',
     'Gacha: Skip button (or Esc) during the animation: the slot machine ends and all the cards show up at once.']
  ], fix: [
    ['Cooperativo: a los invitados ya no les sale «La sala se ha cerrado» a mitad de partida (a veces a los pocos minutos o al entrar en una grieta) mientras los demás seguían jugando. Pasaba cuando su conexión con el servidor de las salas se cortaba un momento; ahora la partida sigue y la sala se recupera sola.',
     'Co-op: guests no longer get "The room has been closed" in the middle of a run (sometimes after a few minutes or when entering a rift) while the others kept playing. It happened when their connection to the rooms server dropped for a moment; now the run goes on and the room recovers on its own.'],
    ['Cooperativo: si se corta un momento la conexión con el anfitrión (un bache de la wifi o de los datos), el invitado ya no pierde la partida: se queda en pausa hasta 45 segundos mientras se vuelve a conectar y sigue jugando.',
     'Co-op: if the connection with the host drops for a moment (a Wi-Fi or mobile data hiccup), the guest no longer loses the run: it pauses for up to 45 seconds while reconnecting and then keeps playing.'],
    ['Cooperativo: si te quedas fuera de una partida mientras los demás siguen, ya no te sale «La sala se ha cerrado»: esperas en la sala y, cuando acaben, seguís juntos.',
     'Co-op: if you drop out of a run while the others keep playing, you no longer get "The room has been closed": you wait in the room and, when they finish, you play together again.']
  ]},
  { d: '2026-10-21', title: ['La gran actualización: Tienda Kecleon', 'The big update: Kecleon Shop'], new: [
    ['Mejora nueva: Tienda Kecleon (botón en el menú) con Mentas, Cápsulas Habilidad y 8 MT nuevas cada día. Cada Pokémon tiene ahora su naturaleza (±10 % a dos stats) y su habilidad, con efecto en la partida; se ven y se cambian en su ficha de la colección. Las MT enseñan para siempre ataques de fuera de sus tipos, pero sólo si los aprende en los juegos (Mewtwo puede aprender Bola Sombra; Psyduck no puede aprender Lanzallamas). Gracias a TheAdro7 por la idea y el trabajo de base.',
     'New: the Kecleon Shop (button in the menu) with Mints, Ability Capsules and 8 new TMs every day. Every Pokémon now has its own nature (±10% to two stats) and ability, with an effect in the run; you can see and change them on its page in the collection. TMs permanently teach moves outside its types, but only if it learns them in the games (Mewtwo can learn Shadow Ball; Psyduck cannot learn Flamethrower). Thanks to TheAdro7 for the idea and the groundwork.'],
    ['Mejora nueva, Segundo movimiento inicial: con Repertorio, se compra una vez por Pokémon y luego eliges gratis el segundo ataque con el que empiezas (o lo dejas al azar).',
     'New upgrade, Second starting move: with Repertoire, buy it once per Pokémon and then choose for free the second move you start with (or leave it random).'],
    ['Cooperativo: si vuestras redes no dejan conectaros directamente (pasa a veces con datos móviles y algunos routers), la partida ahora pasa por nuestro servidor y podéis jugar igual. Si conectáis directamente, todo sigue como antes. Hace falta haber iniciado sesión con una cuenta.',
     'Co-op: if your networks cannot connect to each other directly (it sometimes happens on mobile data and with some routers), the match now goes through our server and you can still play together. If you can connect directly, nothing changes. You need to be signed in with an account.'],
    ['Cooperativo: si caes, puedes mirar a un compañero que siga en pie mientras esperas a que te levanten. Pulsa el botón que sale debajo del aviso (o Q / E, o LB / RB en el mando) para pasar de uno a otro y volver a ti. Sólo cambia la cámara: no gasta más conexión.',
     'Co-op: if you go down, you can watch a teammate who is still standing while you wait to be revived. Press the button under the message (or Q / E, or LB / RB on a controller) to switch between them and back to yourself. Only the camera changes: it uses no extra connection.']
  ], fix: [
    ['Guardado en la nube: si jugabas en un aparato y guardabas, otro aparato con el juego abierto desde antes podía subir su copia vieja encima (al guardar o al actualizarse el juego) y en el otro no aparecían tus tickets ni tus Pokémon nuevos. Ahora, si la nube tiene algo más nuevo, se junta con lo tuyo antes de guardar y no se pierde nada.',
     'Cloud save: if you played and saved on one device, another device that still had the game open could upload its old copy over it (when saving or when the game updated), and your new tickets and Pokémon did not show up on the other one. Now, if the cloud has something newer, it is merged with yours before saving and nothing is lost.']
  ] },
  { d: '2026-10-20', title: ['Cooperativo más seguro y arreglos de ataques', 'Safer co-op and move fixes'], fix: [
    ['Cooperativo: un jugador con el juego trucado ya no puede colgar la partida de los demás mandando números imposibles (una experiencia infinita dejaba congelado al anfitrión y un efecto gigante, a los invitados).',
     'Co-op: a player with a tampered game can no longer freeze the others by sending impossible numbers (infinite experience froze the host and a giant effect froze the guests).'],
    ['Mejoras: al cambiar de compañero, la pantalla de mejoras se abre ya con el nuevo y no con el último que habías mirado.',
     'Upgrades: after changing your partner, the upgrades screen now opens on the new one instead of the last one you had looked at.'],
    ['Cooperativo: Viento Aciago, Bucle Arena y Torbellino de un invitado ya atraen a los enemigos (sólo atraían los del anfitrión).',
     'Co-op: a guest\'s Ominous Wind, Sand Tomb and Whirlpool now pull enemies in (only the host\'s did).'],
    ['Cooperativo: el Infortunio de un invitado ya hace su daño extra a los enemigos quemados, envenenados o frenados.',
     'Co-op: a guest\'s Hex now deals its extra damage to burned, poisoned or slowed enemies.'],
    ['Bomba Ácida, Bola Voltio, Bomba Germen, Rayo Señal, Joya de Luz, Bola Neblina, Energibola, Canto Helado, Sombra Vil y Beso Drenaje: al evolucionar, los disparos salían hacia los lados y no daban a nadie. Ahora salen hacia delante, y la mejora «+1 proyectil» ya añade uno (antes no añadía ninguno).',
     'Acid Spray, Electro Ball, Seed Bomb, Signal Beam, Power Gem, Mist Ball, Energy Ball, Ice Shard, Shadow Sneak and Draining Kiss: once evolved, the shots flew off to the sides and hit nothing. Now they go forward, and the "+1 projectile" upgrade really adds one (it added none before).'],
    ['Cooperativo: si a alguien se le cerraban las cartas de subida de nivel sin haber elegido (podía pasar eligiendo muy deprisa), ahora se le vuelven a abrir y los demás ya no se quedan esperándole.',
     'Co-op: if someone\'s level-up cards closed before they had picked (it could happen when picking very fast), they now open again and the others are no longer left waiting for them.']
  ], chg: [
    ['En el móvil ya no está la opción «Apuntar a mano» (no funcionaba con la pantalla táctil): los ataques siempre apuntan solos.',
     'On mobile the "Manual aim" option is gone (it did not work with the touch screen): moves always aim on their own.'],
    ['Ranking por Pokémon: ahora cuentan las partidas de 5 minutos o más (los demás rankings siguen desde 2 minutos).',
     'Per-Pokémon leaderboard: runs now count from 5 minutes on (the other leaderboards still from 2 minutes).'],
    ['Amigos: ya no se ve quién está en línea, y puedes invitar a una sala a cualquier amigo (si no entra, la invitación caduca sola a los 3 minutos).',
     'Friends: you no longer see who is online, and you can invite any friend to a room (if they do not join, the invite expires on its own after 3 minutes).'],
    ['Guardado en la nube: ahora la partida sólo se sube a la nube cuando pulsas el botón Guardar de arriba (y antes de una actualización del juego). En este navegador se sigue guardando todo al momento. Si juegas en otro aparato o vas a borrar los datos del navegador, pulsa Guardar antes.',
     'Cloud save: your game is now only uploaded to the cloud when you press the Save button at the top (and before a game update). Everything is still saved instantly in this browser. If you play on another device or are about to clear your browser data, press Save first.'],
    ['Las solicitudes de amistad nuevas se ven al abrir Amigos.',
     'New friend requests show up when you open Friends.']
  ] },
  { d: '2026-10-19', title: ['38 ataques nuevos', '38 new moves'], new: [
    ['38 ataques nuevos: ahora todos los tipos tienen 5 o más (Roca, Lucha, Dragón y Hada tenían sólo 2). Entre ellos Hiperrayo, Rayo Solar, Magnitud, Torbellino, Onda Trueno, Enfado, Carantoña, Golpe Bajo... cada uno con su evolución.',
     '38 new moves: every type now has 5 or more (Rock, Fighting, Dragon and Fairy had only 2). Among them Hyper Beam, Solar Beam, Magnitude, Whirlpool, Thunder Wave, Outrage, Play Rough, Sucker Punch... each with its evolution.'],
    ['Formas nuevas de atacar: disparos que persiguen al enemigo o rebotan entre ellos, rayos que se cargan, giros que golpean todo alrededor, ondas que avanzan por el suelo, remolinos que atraen a los enemigos, ondas que los apartan y zonas que los dejan aturdidos.',
     'New ways to attack: shots that chase enemies or bounce between them, beams you charge up, spins that hit everything around you, shockwaves that travel along the ground, vortexes that pull enemies in, waves that push them away and zones that stun them.'],
    ['Mejora nueva, Movimiento inicial: se compra una vez por Pokémon y luego eliges gratis con qué ataque empieza la partida.',
     'New upgrade, Starting move: buy it once per Pokémon and then choose for free which move it starts the run with.'],
    ['Idiomas nuevos: francés, italiano, portugués de Brasil, chino simplificado y chino tradicional, en Ajustes > Gráficos > Idioma. Gracias a quienes los tradujeron.',
     'New languages: French, Italian, Brazilian Portuguese, Simplified Chinese and Traditional Chinese, in Settings > Graphics > Language. Thanks to everyone who translated them.'],
    ['Una frase de broma en el título del menú principal, como las de Minecraft.',
     'A joke line on the main menu title, like the ones in Minecraft.']
  ], chg: [
    ['Los Pokémon de un solo tipo pegan un 20 % más con los ataques de su tipo, para compensar que tienen menos variedad.',
     'Single-type Pokémon deal 20% more damage with moves of their type, to make up for having less variety.'],
    ['Al aprender un ataque nuevo ya no se cambia solo a él: sigues con el que estabas usando y cambias cuando tú quieras.',
     'Learning a new move no longer switches to it on its own: you keep the one you were using and switch whenever you want.'],
    ['El juego sólo se puede jugar en su web oficial, pokesurvivor.com: si otra web lo mete dentro de la suya (por ejemplo, para ponerle anuncios alrededor), sale un aviso con un botón para ir a la oficial.',
     'The game can only be played on its official website, pokesurvivor.com: if another site embeds it in its own page (for example, to put ads around it), a notice appears with a button to go to the official one.']
  ], fix: [
    ['Movimiento inicial: ya se puede volver al ataque de serie aunque no sea de su tipo (por ejemplo Confusión en Psyduck).',
     'Starting move: you can now go back to the default move even if it is not of its type (for example Confusion on Psyduck).'],
    ['Cooperativo: el jefe que tocaba al volver de una grieta podía salir a miles de metros, donde nadie lo encontraba, y la partida se quedaba sin más grietas. Ahora sale cerca, y si un jefe se queda lejísimos de todos, vuelve a aparecer cerca a los pocos segundos.',
     'Co-op: the boss due when coming back from a rift could appear thousands of metres away, where nobody could find it, and the run got no more rifts. Now it appears nearby, and if a boss ends up very far from everyone, it shows up close again after a few seconds.'],
    ['Al recargar, a veces la página nueva se juntaba con los estilos viejos guardados en el navegador (por ejemplo, la frase del título salía en grande pegada a «PokéSurvivor ISEN»). Ya no pasa.',
     'When reloading, the new page sometimes got mixed with the old styles saved in the browser (for example, the title line showed up big and stuck to "PokéSurvivor ISEN"). That no longer happens.']
  ] },
  { d: '2026-10-18', title: ['Físico y especial, mando, botón Guardar y rankings desde cero', 'Physical and special, controller, Save button and fresh leaderboards'], new: [
    ['Ataques físicos y especiales, como en los juegos: cada Pokémon tiene su Ataque, Ataque Especial, Defensa y Defensa Especial. Los ataques físicos pegan con su Ataque y los especiales con su Ataque Especial: Machamp pega fuerte con Golpe Kárate y flojo con Bola Sombra. Con los de su lado bueno pega lo mismo que antes. Al subir de nivel, cada carta dice si el ataque es físico o especial y cuánto rinde con tu Pokémon, y en la colección se ven todas sus estadísticas.',
     'Physical and special moves, like in the games: every Pokémon has its Attack, Special Attack, Defense and Special Defense. Physical moves use its Attack and special moves its Special Attack: Machamp hits hard with Karate Chop and weakly with Shadow Ball. With moves on its strong side it hits as hard as before. When leveling up, each card says whether the move is physical or special and how well it works with your Pokémon, and the collection shows all its stats.'],
    ['Danza Espada y Danza Dragón suben sólo el Ataque (físico), como en los juegos, y llega Maquinación, que sube el Ataque Especial y la puede aprender cualquier Pokémon. Al subir de nivel, los ataques del lado bueno de tu Pokémon salen el doble de a menudo.',
     'Swords Dance and Dragon Dance now raise only (physical) Attack, like in the games, and Nasty Plot arrives, raising Special Attack, learnable by any Pokémon. When leveling up, moves on your Pokémon’s strong side show up twice as often.'],
    ['Resumen de la partida en la pausa: cada ataque con su categoría, el daño que lleva hecho y su daño por segundo; tus estadísticas con todo lo que has subido; y el objeto y las cartas de mejora que llevas.',
     'Run summary in the pause screen: each move with its category, the damage it has dealt and its damage per second; your stats with everything you have raised; and your item and the upgrade cards you have.'],
    ['Las defensas también cuentan (un poco): los enemigos se defienden de tus ataques físicos con su Defensa y de los especiales con su Defensa Especial, y cada enemigo te pega con su lado fuerte, que paras con tu Defensa o tu Defensa Especial.',
     'Defenses count too (a little): enemies resist your physical moves with their Defense and special moves with their Special Defense, and each enemy hits you with its strong side, which you block with your Defense or Special Defense.'],
    ['Ya se puede jugar con mando (Xbox, PlayStation, Switch y la mayoría de mandos USB o Bluetooth): moverte, cambiar de ataque, pausar, elegir cartas y manejar todos los menús, con vibración al recibir daño. Se configura en Ajustes > Controles.',
     'You can now play with a controller (Xbox, PlayStation, Switch and most USB or Bluetooth controllers): move, switch attacks, pause, pick cards and use every menu, with vibration when you take damage. Set it up in Settings > Controls.'],
    ['Colección: buscador por nombre o número, pestaña con todas las generaciones, filtros que se combinan (tengo / me faltan, varias rarezas a la vez, shiny, favoritos y tipo) y orden por número, nombre, rareza, recién conseguidos o más usados. Y favoritos: márcalos en la ficha de cada Pokémon; van con tu cuenta, en todos tus aparatos.',
     'Collection: search by name or number, a tab with every generation, filters that combine (owned / missing, several rarities at once, shiny, favorites and type) and sorting by number, name, rarity, recently caught or most played. Plus favorites: mark them on each Pokémon’s page; they go with your account, on all your devices.'],
    ['Nueva pestaña Accesibilidad en Ajustes con «Apuntar a mano»: tus ataques van hacia el ratón o hacia donde empujes el stick derecho del mando, en vez de al enemigo más cercano. Viene desactivado.',
     'New Accessibility tab in Settings with “Manual aim”: your attacks go towards the mouse or wherever you push the controller’s right stick, instead of the nearest enemy. It is off by default.'],
    ['Botón Guardar arriba a la derecha: sube tu partida a la nube al momento. Úsalo antes de cerrar el juego o de cambiar de aparato.',
     'Save button at the top right: it uploads your game to the cloud right away. Use it before closing the game or switching devices.']
  ], chg: [
    ['Las cartas de nivel, de vínculo y de objeto no se pueden elegir durante un momento al aparecer (se ven apagadas): pulsar 1-4 o tocar la pantalla para cambiar de ataque en plena pelea ya no elige una carta sin querer.',
     'Level-up, bond and item cards can’t be picked for a moment after they appear (they look dimmed): pressing 1-4 or tapping to switch attacks mid-fight no longer picks a card by accident.'],
    ['Con mando ya se pueden elegir en la colección los Pokémon que aún no tienes, y en el móvil las pestañas de Ajustes caben en una fila que se desliza.',
     'With a controller you can now select the Pokémon you don’t have yet in the collection, and on mobile the Settings tabs fit in one row that scrolls sideways.'],
    ['La partida se guarda en la nube automáticamente cada 10 minutos.',
     'Your game is saved to the cloud automatically every 10 minutes.'],
    ['Ranking histórico: si estás por debajo del puesto 1.000, sale «#1000+» en vez del número exacto.',
     'All-time leaderboard: if you are below rank 1,000, it shows “#1000+” instead of the exact number.'],
    ['Los Pokémon grandes (Onix, Gyarados, Wailord, Eternatus, los legendarios...) ya se pueden jugar bien: se ven algo más pequeños, aunque siguen siendo de los más grandes, y chocan como uno normal, así que caben por todos los pasillos y no reciben más golpes por su tamaño.',
     'Big Pokémon (Onix, Gyarados, Wailord, Eternatus, the legendaries...) are now properly playable: they look a bit smaller, while still being among the biggest, and collide like a normal one, so they fit through every corridor and don’t take extra hits because of their size.'],
    ['Como mucho hay 3 curanderos, 3 escuderos y 3 invocadores a la vez.',
     'There are at most 3 healers, 3 shielders and 3 summoners at a time.'],
    ['Los curanderos y escuderos ya no hacen inmatable a un jefe: lo que le curan y el escudo que le ponen van con el daño que le estás haciendo, y sólo recibe un escudo cada 6 segundos.',
     'Healers and shielders no longer make a boss unkillable: their healing and shields scale with the damage you are dealing to it, and it only gets one shield every 6 seconds.'],
    ['Sentencia de Arceus: la velocidad tiene un tope suave (lo que pase de cierto punto cuenta mucho menos) y los legendarios corren casi tanto como tú. Desde los 5 minutos de Sentencia Arceus acelera sin parar, y desde los 7 su toque quita cada vez más vida, hasta dejarte KO de un golpe hacia el minuto 40.',
     'Judgment of Arceus: speed has a soft cap (anything above a certain point counts much less) and legendaries run almost as fast as you. After 5 minutes of Judgment, Arceus keeps speeding up, and after 7 its touch takes more and more HP, until it knocks you out in one hit around minute 40.'],
    ['El veneno sigue quitando un porcentaje de la vida, pero contra enemigos con muchísima vida (los legendarios de la Sentencia) ese porcentaje es menor.',
     'Poison still takes a percentage of HP, but against enemies with huge HP (the Judgment legendaries) that percentage is smaller.'],
    ['Todos los rankings empiezan de cero (hoy, semana, mes, año e histórico): las marcas de huir de Arceus ya no se podrían alcanzar.',
     'All leaderboards start from scratch (daily, weekly, monthly, yearly and all-time): records from running away from Arceus could no longer be reached.']
  ], fix: [
    ['Seguridad: se ha cerrado un agujero por el que alguien podía meter código en su fila del ranking o en su perfil y hacer que se ejecutara en el navegador de quien los abría (a algunos les llevaba a un vídeo). Ahora todo lo que viene de otros jugadores se limpia, el servidor sólo deja guardar lo que debe, y el navegador no ejecuta nada que no sea del juego.',
     'Security: we closed a hole that let someone put code in their leaderboard row or profile and make it run in the browser of whoever opened them (some people were sent to a video). Now everything coming from other players is cleaned, the server only accepts what it should, and the browser runs nothing that isn’t part of the game.'],
    ['En el ranking ya salen en shiny los Pokémon de quien jugó con su shiny.',
     'The leaderboard now shows Pokémon in shiny form for players who played with their shiny.']
  ] },
  { d: '2026-10-15', title: ['Actualizaciones obligatorias', 'Required updates'], chg: [
    ['Cuando una actualización sea obligatoria (por ejemplo, para arreglar un fallo importante), la partida en curso se termina tras un aviso de 10 s y el juego se recarga. No pierdes nada: las monedas, los tickets, los récords y el ranking de esa partida se guardan como al abandonarla.',
     'When an update is required (for example, to fix an important bug), your current run ends after a 10 s notice and the game reloads. You lose nothing: that run’s coins, tickets, records and leaderboard entry are saved as if you had quit.']
  ] },
  { d: '2026-10-14', title: ['Recupera tu cuenta con Gmail', 'Recover your account with Gmail'], new: [
    ['Si juegas con nombre y contraseña, puedes vincular tu Gmail: si un día olvidas la contraseña, entras con Google y es tu misma cuenta. Te lo ofrecemos al entrar.',
     'If you play with a name and password, you can link your Gmail: if you ever forget your password, sign in with Google and it is the same account. We offer it when you sign in.'],
    ['Móvil: ya puedes colocar los botones donde quieras. En Ajustes > Controles > Colocar los botones arrastras los ataques (con el objeto), la pausa y el joystick, que ahora también puede ser fijo en vez de aparecer donde pones el dedo.',
     'Mobile: you can now place the buttons wherever you want. In Settings > Controls > Place the buttons, drag the attacks (with the item), the pause button and the joystick, which can now also be fixed instead of appearing where you put your finger.']
  ], chg: [
    ['Las tablas de la semana y del mes del ranking empiezan de cero, como el histórico: ahora sólo cuentan partidas con la Sentencia de Arceus y todas las tablas cuadran entre sí.',
     'The weekly and monthly leaderboards start from scratch, like the all-time one: now only runs with the Judgment of Arceus count, and all boards match each other.'],
    ['Aviso importante: la única web oficial de PokéSurvivor ISEN es pokesurvivor.com. El juego es y será gratis: si alguna otra web te pide pagar (por tickets, monedas o lo que sea), no somos nosotros. Lo verás también al entrar y en el Aviso legal.',
     'Important: the only official PokéSurvivor ISEN website is pokesurvivor.com. The game is and always will be free: if any other website asks you to pay (for tickets, coins or anything else), it isn’t us. You will also see this when signing in and in the Legal notice.'],
    ['El código del juego pasa a una licencia no comercial (PolyForm Noncommercial 1.0.0): se puede seguir estudiando y modificando, pero nadie puede cobrar por él.',
     'The game’s code moves to a non-commercial license (PolyForm Noncommercial 1.0.0): you can still study and modify it, but nobody may charge for it.']
  ], fix: [
    ['Cooperativo: la partida ya no se queda parada con cada uno esperando a que el otro elija. Un objeto y las cartas de nivel ya no se tapan, y si la conexión pierde un aviso se arregla solo.',
     'Co-op: the game no longer freezes with each player waiting for the other to choose. An item and the level-up cards no longer cover each other, and if the connection drops a message it fixes itself.'],
    ['Cooperativo: al volver de una grieta, quien no era el anfitrión ya ve a todos los enemigos (antes algunos eran invisibles y sólo se veían sus ataques).',
     'Co-op: after coming back from a rift, players who are not the host can see every enemy again (some used to be invisible, with only their attacks showing).'],
    ['Amigos: si tu móvil u ordenador tiene la hora (o la zona horaria) mal puesta, tus amigos ya no salen siempre desconectados y sus invitaciones te llegan.',
     'Friends: if your phone or computer has the wrong time (or time zone), your friends no longer always show as offline and their invitations reach you.'],
    ['Jugar en dos aparatos (PC y móvil) ya no hace perder monedas ni tickets: antes, si uno tenía la partida abierta con datos viejos y guardaba, borraba lo ganado en el otro. Ahora se suma lo de los dos. Y al volver al juego tras un rato fuera, se trae lo conseguido en el otro aparato (Pokémon, shinies...) sin recargar.',
     'Playing on two devices (PC and phone) no longer loses coins or tickets: before, if one had the game open with old data and saved, it erased what you earned on the other. Now both are added up. And when you come back to the game after a while away, it brings in what you got on the other device (Pokémon, shinies...) without reloading.'],
    ['Los avisos grandes de la partida (un Gholdengo cerca, una marea...) ya salen siempre centrados.',
     'Big in-game announcements (a nearby Gholdengo, a swarm...) are always centered now.']
  ] },
  { d: '2026-10-13', title: ['La Sentencia de Arceus', 'The Judgment of Arceus'], new: [
    ['La Sentencia de Arceus: al llegar al minuto 30, Arceus baja del cielo y te lleva a las Ruinas del Juicio. Es invencible, te persigue cada vez más deprisa y lanza pilares de luz, rayos y ondas; si te toca, te quita casi media vida. Cada 5 segundos acude un legendario con el doble de vida y de daño que el anterior. ¿Cuánto aguantarás?',
     'The Judgment of Arceus: at minute 30, Arceus descends from the sky and takes you to the Ruins of Judgment. It is invincible, chases you faster and faster and casts pillars of light, beams and shockwaves; if it touches you, you lose almost half your HP. Every 5 seconds a legendary joins, each with twice the HP and damage of the previous one. How long can you last?'],
    ['Tres logros nuevos: La Sentencia (llega al minuto 30), Ante el Creador (aguanta 1 minuto ante Arceus) y Desafío divino (derrota a 3 legendarios ante Arceus en una partida).',
     'Three new achievements: The Judgment (reach minute 30), Before the Creator (survive 1 minute against Arceus) and Divine challenge (defeat 3 legendaries against Arceus in a single run).'],
    ['Música nueva para la pelea contra Arceus.', 'New music for the fight against Arceus.'],
    ['Botón para reportar marcas sospechosas en el ranking (la banderita de cada fila).',
     'A button to report suspicious records on the leaderboard (the little flag on each row).']
  ], chg: [
    ['El ranking histórico empieza de cero: ahora que las partidas acaban ante Arceus, las marcas de antes ya no se podrían alcanzar. Las tablas de hoy, de la semana y del mes siguen igual.',
     'The all-time leaderboard starts from scratch: now that runs end against Arceus, older records could no longer be reached. The daily, weekly and monthly boards are unchanged.'],
    ['Se quita el tiempo extra del minuto 60 (ya no se llega hasta ahí).',
     'Overtime from minute 60 is removed (runs no longer get that far).'],
    ['Desde el minuto 28 ya no se abren grietas, para que la Sentencia no te pille dentro de una.',
     'Rifts no longer open from minute 28 on, so the Judgment does not catch you inside one.'],
    ['Ranking protegido contra trampas: el servidor comprueba que cada marca se ha jugado de verdad. Nunca se pierde nada de lo que ganas jugando.',
     'Leaderboard protected against cheating: the server checks that every record was really played. You never lose anything you earn by playing.'],
    ['Se han quitado del ranking las marcas de más de 35 minutos: con la Sentencia de Arceus ya no son posibles.',
     'Records over 35 minutes have been removed from the leaderboard: with the Judgment of Arceus they are no longer possible.']
  ], fix: [
    ['Las tiradas del gacha, los Pokémon nuevos y los premios se guardan en la nube al momento. Si abriste el juego en otro aparato o navegador y te faltaba algo, vuelve a abrirlo donde lo conseguiste: se recupera solo.',
     'Gacha pulls, new Pokémon and rewards are saved to the cloud right away. If you opened the game on another device or browser and something was missing, open it again where you got it: it comes back on its own.']
  ] },
  { d: '2026-10-12', title: ['Tiempo extra y grietas con menos azar', 'Overtime and less random rifts'], new: [
    ['Tiempo extra: desde el minuto 60 los Pokémon salvajes se vuelven cada vez más fuertes (más vida y más daño), y cada vez más deprisa. Antes, con las mejoras al máximo, algunas partidas no acababan nunca; ahora las mejores rondarán la hora y media.',
     'Overtime: from minute 60 on, wild Pokémon keep getting stronger (more HP and more damage), faster and faster. Before, with maxed upgrades, some runs never ended; now the best ones will last about an hour and a half.'],
    ['El juego se actualiza solo cuando sale una versión nueva: si estás en el menú, a los 5 segundos; si estás jugando, al acabar la partida (sin perder nada).',
     'The game now updates itself when a new version is out: within 5 seconds if you are in the menu, or after your run if you are playing (without losing anything).'],
    ['Botón de Novedades (esta ventana) con todos los cambios del juego.',
     'A "What\'s new" button (this window) with every change to the game.'],
    ['Números más fáciles de leer: el 2, el 5 y el 8 ya no se confunden.',
     'Easier to read numbers: 2, 5 and 8 no longer look alike.'],
    ['Elige la versión normal o shiny de tu compañero desde el menú principal, debajo de él.',
     'Pick the normal or shiny version of your partner right from the main menu, under it.'],
    ['Mejoras nuevas para cada Pokémon: Golpe Crítico (+3 % de críticos por nivel, que hacen x1,5 de daño), Cambio de cartas (+1 cambio de las cartas de nivel por run) y Veto (bloquea movimientos para que no te salgan en las cartas; se eligen en Mejoras).',
     'New upgrades for each Pokémon: Critical Hit (+3% critical chance per level, crits deal x1.5 damage), Card reroll (+1 level-up card reroll per run) and Ban (block moves so they never show up in your cards; pick them in Upgrades).'],
    ['Atajos de movimientos (en Mejoras, para cada Pokémon): elige qué movimiento va siempre en cada hueco, por ejemplo Confusión siempre en el 1, para la memoria muscular.',
     'Move shortcuts (in Upgrades, for each Pokémon): choose which move always goes in each slot, for example Confusion always on 1, for muscle memory.']
  ], chg: [
    ['Avalancha hace menos daño (21 en vez de 26): derrotaba casi el doble que la media de los movimientos.',
     'Rock Slide deals less damage (21 instead of 26): it defeated almost twice as many as the average move.'],
    ['Los cambios de cartas de nivel ya no se ganan venciendo jefes: tienes 1 gratis por run y el resto se compra en Mejoras.',
     'Level-up card rerolls are no longer earned by defeating bosses: you get 1 free per run and can buy more in Upgrades.'],
    ['Los legendarios de grieta ya no dan siempre tickets x10: dan uno la mitad de las veces (antes daban 2 siempre y salían demasiados).',
     'Rift legendaries no longer always drop x10 tickets: they drop one half of the time (they used to always drop 2, which was too many).'],
    ['Cooperativo: si vuestras redes no consiguen conectar entre sí, la sala lo avisa y lo reintenta sola, en vez de jugar a tirones por un servidor lento.',
     'Co-op: if your networks cannot connect to each other, the room says so and keeps retrying, instead of playing laggy through a slow server.'],
    ['Hemos cambiado de servidores para que el juego siga siendo gratis: puede que tengas que volver a iniciar sesión (con la misma cuenta y contraseña, o con Google). Tu partida y tus Pokémon siguen igual.',
     'We moved to new servers so the game can stay free: you may need to sign in again (with the same account and password, or with Google). Your save and your Pokémon are unchanged.'],
    ['Gacha: los shiny ya no salen repetidos. Si te toca uno que ya tienes, sale otro de la misma rareza que te falte.',
     'Gacha: shinies no longer come out as duplicates. If you roll one you already have, you get another of the same rarity that you are missing.'],
    ['Grietas con menos azar: cada vez que no sale una, la siguiente es más probable (como mucho 2,5 minutos sin grieta).',
     'Less random rifts: every time one does not show up, the next one is more likely (at most 2.5 minutes without a rift).'],
    ['Los legendarios que aún no has vencido salen 4 veces más en las grietas.',
     'Legendaries you have not beaten yet show up 4 times as often in rifts.'],
    ['Los curanderos curan más cuanto más fuerte pegas, pero cada vez menos y con un tope (como mucho el 2,5x).',
     'Healers heal more the harder you hit, but with diminishing returns and a cap (2.5x at most).'],
    ['Ataques cuerpo a cuerpo más fuertes: mientras llevas uno activo recibes un 25 % menos de daño, llegan un 25 % más lejos y hacen un 20 % más de daño.',
     'Stronger melee attacks: while one is active you take 25% less damage, and they reach 25% further and deal 20% more damage.'],
    ['Cooperativo: al elegir con qué objeto quedarte, la partida se para para todos (antes seguía y te pegaban mientras elegías).',
     'Co-op: choosing which held item to keep now pauses the run for everyone (it used to keep going and you got hit while choosing).'],
    ['Cooperativo: mientras alguien elige una fusión, la partida se para para todos.',
     'Co-op: while someone is choosing a fusion, the run pauses for everyone.'],
    ['Cooperativo: si el anfitrión cambia de pestaña o se le para el juego, la partida se pausa para todos hasta que vuelva.',
     'Co-op: if the host switches tabs or their game stalls, the run pauses for everyone until they are back.'],
    ['Las runs de menos de 1 minuto ya no cuentan para el ranking.',
     'Runs shorter than 1 minute no longer count for the leaderboard.']
  ], fix: [
    ['Quitadas del ranking las marcas rotas por el fallo del minuto 84 (el reloj seguía corriendo con el juego parado) y alguna imposible. Si tenías una, tu próxima partida vuelve a contar.',
     'Removed broken records from the leaderboard caused by the minute 84 bug (the clock kept running while the game was frozen) and a few impossible ones. If you had one, your next run counts again.'],
    ['iPhone (Safari y Chrome): a veces no se podía cambiar de movimiento tocando los iconos, sobre todo con el otro dedo en el joystick. Además los botones quedan por encima de la barra de inicio.',
     'iPhone (Safari and Chrome): sometimes you could not switch moves by tapping the icons, especially with your other finger on the joystick. Buttons also sit above the home bar now.'],
    ['En las partidas de más de 84 minutos la pantalla se quedaba en negro, el juego se paraba o empezabas a subir de nivel sin fin. Ya puedes jugar todo lo que aguantes.',
     'In runs longer than 84 minutes the screen went black, the game froze or you kept levelling up forever. Now you can play for as long as you survive.'],
    ['Si el juego fallara, la partida se cierra sola y se guarda (tiempo, derrotados, récords y ranking) en vez de perderse.',
     'If the game ever crashes, the run ends by itself and is saved (time, defeated, records and leaderboard) instead of being lost.'],
    ['Las partidas muy largas a veces se tomaban por trampas y no contaban para el ranking.',
     'Very long runs were sometimes flagged as cheating and did not count for the leaderboard.'],
    ['Cooperativo: si el anfitrión cambiaba de pestaña, los enemigos se quedaban quietos y los demás jugaban con ventaja.',
     'Co-op: if the host switched tabs, enemies stood still and everyone else got a free advantage.'],
    ['iPhone: mantener el dedo en el joystick sacaba "Copiar / Seleccionar todo".',
     'iPhone: holding your finger on the joystick brought up "Copy / Select all".'],
    ['iPhone: a veces no salía la pantalla completa. Ahora el botón explica cómo tenerla (Compartir y "Añadir a pantalla de inicio").',
     'iPhone: fullscreen sometimes did not show up. Now the button explains how to get it (Share and "Add to Home Screen").']
  ] },
  { d: '2026-10-11', title: ['Vínculos', 'Bonds'], new: [
    ['Vínculos: al vencer a un legendario fusionas movimientos que se lanzan a la vez desde un solo hueco (hasta 4).',
     'Bonds: defeating a legendary lets you fuse moves that fire at the same time from a single slot (up to 4).'],
    ['Botón para cambiar las cartas de subir de nivel.',
     'A button to reroll the level-up cards.']
  ], chg: [
    ['Más grietas.', 'More rifts.'],
    ['Movimientos psíquicos y curanderos más flojos.', 'Weaker psychic moves and healers.'],
    ['Las mejoras de las cartas de nivel (velocidad, recarga, experiencia, imán, coraza y potencia) tienen un tope de veces.',
     'Level-up card upgrades (speed, cooldown, experience, magnet, armor and power) can only be taken a limited number of times.'],
    ['En el móvil, la ficha del Pokémon sale al lado; entrar es más rápido y el gacha x10 se puede cerrar.',
     'On mobile, the Pokémon details show alongside; logging in is faster and the x10 gacha can be closed.']
  ], fix: [
    ['Pantalla negra en partidas de más de una hora por llenarse la memoria de imágenes.',
     'Black screen in runs longer than an hour because image memory filled up.'],
    ['Los tickets se perdían si se cerraba la pestaña antes de acabar la partida: ahora se guardan al cogerlos.',
     'Tickets were lost if the tab closed before the run ended: now they are saved as soon as you pick them up.'],
    ['Una mejora comprada justo después de guardar se cobraba y no se apuntaba.',
     'An upgrade bought right after saving was charged but not applied.'],
    ['El juego se quedaba congelado para siempre si algo fallaba a mitad de partida.',
     'The game froze forever if something went wrong mid-run.']
  ] },
  { d: '2026-10-10', title: ['Más reto', 'More challenge'], new: [
    ['Jefes y legendarios con 4 ataques avisados que se enfurecen a media vida.',
     'Bosses and legendaries with 4 telegraphed attacks that get enraged at half health.'],
    ['12 movimientos nuevos y 8 formas de atacar nuevas: bumerán, cadena, minas, meteoros, torreta, embestida, rastro y abanico.',
     '12 new moves and 8 new ways to attack: boomerang, chain, mines, meteors, turret, dash, trail and spray.'],
    ['Eventos a mitad de partida (hordas de un tipo, hora dorada, Pokémon perdidos) y Meowth y Gholdengo que huyen cargados de monedas.',
     'Mid-run events (single-type hordes, golden hour, lost Pokémon) and Meowth and Gholdengo running away loaded with coins.'],
    ['Estatuas para los Pokémon grandes.', 'Statues for big Pokémon.']
  ], chg: [
    ['Más difícil: menos enemigos pero más duros.', 'Harder: fewer but tougher enemies.'],
    ['Subir de nivel es más lento, los tickets son más raros y los jefes dan ticket x10 una de cada tres veces.',
     'Levelling up is slower, tickets are rarer and bosses drop a x10 ticket one time in three.'],
    ['Carga más rápida.', 'Faster loading.']
  ], fix: [
    ['Los enemigos rezagados desaparecían delante de ti: ahora sólo fuera de la vista.',
     'Straggling enemies vanished in front of you: now only off-screen.'],
    ['Los menús y pantallas se montaban encima de la barra de arriba.',
     'Menus and screens overlapped the top bar.']
  ] },
  { d: '2026-10-09', title: ['Móvil e inglés', 'Mobile and English'], new: [
    ['Se puede jugar en móvil y tablet con joystick táctil, e instalar como app.',
     'Play on phones and tablets with a touch joystick, and install it as an app.'],
    ['El juego, en español y en inglés.', 'The game in English and Spanish.'],
    ['Pantalla de ajustes con calidad gráfica automática.', 'Settings screen with automatic graphics quality.']
  ], chg: [
    ['Menos enemigos en pantalla pero más fuertes.', 'Fewer but stronger enemies on screen.'],
    ['Gigadrenado pasa a ser Hierba Lazo (ya no cura).', 'Giga Drain becomes Grass Knot (no more healing).']
  ] },
  { d: '2026-10-08', title: ['Misiones, grietas y cooperativo', 'Missions, rifts and co-op'], new: [
    ['Misiones diarias y semanales, logros con medallas y títulos, y perfil público.',
     'Daily and weekly missions, achievements with medals and titles, and a public profile.'],
    ['Objetos equipables, evoluciones de movimientos y enemigos que curan, protegen, invocan o explotan.',
     'Held items, move evolutions and enemies that heal, shield, summon or explode.'],
    ['Grietas que llevan a 18 arenas legendarias, una por tipo, y clima que cambia la batalla.',
     'Rifts leading to 18 legendary arenas, one per type, and weather that changes the fight.'],
    ['Cooperativo con tu lista de amigos y ranking.', 'Co-op with your friends list and leaderboards.'],
    ['Mejoras para cada Pokémon, gacha tragaperras con tickets y tabla de tipos.',
     'Upgrades for each Pokémon, a slot-machine ticket gacha and a type chart.']
  ], chg: [
    ['Cámara más lejos y enemigos que rodean los obstáculos.', 'Camera further out and enemies that walk around obstacles.']
  ] },
  { d: '2026-10-07', title: ['Primera versión', 'First version'], new: [
    ['Primera versión pública de PokéSurvivor ISEN.', 'First public version of PokéSurvivor ISEN.']
  ] }
];
