/* ============ village.js — le village au centre de la Place (données) ============
 * FORK PokéSurvivor ISEN. Code : js/systems/village.js ; dessins : js/world/village-art.js ;
 * écrans (boutiques, Centre Pokémon) : js/ui/village-ui.js. Interrupteur : G.FORK.features.village.
 *
 * Le parc central de la Place (data/plaza.js) devient un village : la fontaine au milieu, les
 * quatre allées pour grandes rues, deux rues de plus (nord et sud), des maisons et des boutiques
 * dans lesquelles on entre. Chaque intérieur est une pièce posée loin du salon, dans le noir
 * (world.js : setRooms) : on y passe par la porte, on en sort par le paillasson, comme dans les
 * jeux. Les autres joueurs qui y sont se voient (même endroit du monde pour tout le monde).
 *
 * Positions du dehors en cases depuis le centre de la Place (x vers l'est, y vers le sud).
 * Un bâtiment est posé par sa porte (`at`) : la case du milieu de sa rangée du bas.
 */
G.VILLAGE = {
  name: 'Pueblo ISEN',

  // Ce qui change dans le parc central quand le village est là (data/plaza.js : decor.layout).
  park: {
    plaza: 7,                            // rayon de la place de la fontaine (6 sans le village)
    drop: ['beds', 'statues'],           // cercles de massifs et de statues retirés (les bâtiments sont là)
    dropPonds: [[-18, 5], [17, -8]],     // étangs retirés (leur centre)
    // le quartier du village : peu de semis, des fleurs au sol
    zone: { at: [0, 0], r: 25, scatter: { bush: 0.004 }, ground: { flower: 0.1, pebbles: 0.02, leaves: 0.01 } }
  },
  // Rues de plus : rectangles de terre [x0, y0, x1, y1] (cases, bornes comprises).
  roads: [[-22, -11, 22, -9], [-22, 11, 22, 13]],

  /*
   * Bâtiments. art = dessin (village-art.js), v = variante (couleur du toit d'une maison),
   * room = modèle d'intérieur (rooms), npc = qui est dedans :
   *   dex      le Pokémon
   *   at       sa case dans la pièce (x, y depuis le coin du sol)
   *   shop     sa boutique (shops) ; sinon `talk` : ce qu'il raconte (clés de textes)
   *   wander   il se promène dans la pièce · sleep : il dort (s'il a l'animation)
   */
  buildings: [
    { id: 'center', art: 'pkcenter', at: [12, -2], room: 'center', name: 'Centro Pokémon',
      npc: { dex: 242, at: [7, 0], shop: 'center' } },
    { id: 'mart', art: 'pkmart', at: [-11, -2], room: 'mart', name: 'Tienda Pokémon',
      npc: { dex: 352, at: [2, 0], shop: 'mart' } },
    { id: 'ct', art: 'ctshop', at: [9, -12], room: 'ct', name: 'Sala de MT',
      npc: { dex: 137, at: [5, 0], shop: 'ct' } },
    { id: 'bazaar', art: 'bazaar', at: [-9, -12], room: 'bazaar', name: 'Bazar de Meowth',
      npc: { dex: 52, at: [5, 0], shop: 'bazaar' } },
    { id: 'cafe', art: 'cafe', at: [9, 10], room: 'cafe', name: 'Café Miltank',
      npc: { dex: 241, at: [5, 0], shop: 'cafe' } },
    // maisons (v = toit : 0 rouge, 1 bleu, 2 vert, 3 orange, 4 violet, 5 bleu canard)
    { id: 'h1', art: 'house', v: 0, at: [20, -2], room: 'house', npc: { dex: 143, at: [2, 3], sleep: true,
      talk: ['Zzz… Zzz…', '(Snorlax duerme como un tronco. Dicen que bloquea el paso desde siempre.)'] } },
    { id: 'h2', art: 'house', v: 2, at: [-19, -2], room: 'house', npc: { dex: 133, at: [4, 3], wander: true,
      talk: ['¡Hola! En la Plaza hay paneles secretos con códigos: algunos están escondidos detrás de los decorados grandes.',
             'Las bornas de velocidad te dan un turbo. ¡Y en el Café Miltank las bebidas también!'] } },
    { id: 'h3', art: 'house', v: 1, at: [17, -12], room: 'house', npc: { dex: 25, at: [6, 2], wander: true,
      talk: ['¡Pika! Tres cuevas atraviesan la Plaza: entra por un lado y sal por el otro.',
             'En la Sala de MT cambian las MT cada día, y una de ellas sale más barata.'] } },
    { id: 'h4', art: 'house', v: 4, at: [-17, -12], room: 'house', npc: { dex: 122, at: [2, 4], wander: true,
      talk: ['(Mr. Mime hace como si hubiera una pared invisible delante de ti.)',
             'El laberinto de setos del noroeste esconde un panel al fondo de un callejón sin salida.'] } },
    { id: 'h5', art: 'house', v: 3, at: [19, 10], room: 'house', npc: { dex: 39, at: [5, 2], wander: true,
      talk: ['♪ Jiggly… jigglypuff… ♪', 'La enfermera del Centro Pokémon tiene un regalo para ti cada día. ¡No te lo pierdas!'] } },
    { id: 'h6', art: 'house', v: 5, at: [-10, 10], room: 'house', npc: { dex: 54, at: [3, 3], wander: true,
      talk: ['¿Psy? Me duele la cabeza… Creo que me he perdido en el pueblo.',
             'El Bazar de Meowth vende objetos para empezar las partidas. Cada día hay una ganga.'] } },
    { id: 'h7', art: 'house', v: 1, at: [-19, 10], room: 'house', npc: { dex: 175, at: [5, 3], wander: true,
      talk: ['¡Toge togepi! (Togepi parece muy contento de verte.)', 'Pulsa Intro para escribir en el chat de la Plaza: ¡todos los jugadores te leen!'] } }
  ],

  /*
   * Décors du dehors : [sorte, x, y, variante]. Rues : clôtures derrière les maisons du sud,
   * boîtes aux lettres, réverbères, poubelles, jardinières, tables du café, panneaux du village.
   */
  items: [
    // panneaux à l'entrée nord et sud (le nom du village en approchant)
    ['vsign', 3, 16], ['vsign', -3, -17],
    // boîtes aux lettres devant les maisons
    ['mailbox', 23, -2, 0], ['mailbox', -16, -2, 2], ['mailbox', 20, -12, 1], ['mailbox', -14, -12, 0],
    ['mailbox', 22, 10, 2], ['mailbox', -7, 10, 1], ['mailbox', -16, 10, 0],
    // réverbères le long des rues
    ['lamppost', -4, -8], ['lamppost', 4, -8], ['lamppost', -13, -8], ['lamppost', 13, -8], ['lamppost', 21, -8], ['lamppost', -21, -8],
    ['lamppost', -4, 14], ['lamppost', 4, 14], ['lamppost', -13, 14], ['lamppost', 13, 14], ['lamppost', 20, 14], ['lamppost', -20, 14],
    // poubelles et jardinières près des boutiques
    ['bin', 16, -2], ['bin', -8, -2], ['bin', 12, -12], ['bin', -12, 10],
    ['planter', 5, -3, 0], ['planter', -5, -3, 1], ['planter', -5, -13, 2], ['planter', 5, -13, 1],
    // terrasse du café
    ['cafetable', 14, 9, 0], ['cafetable', 14, 6, 1],
    // clôtures derrière les maisons du sud (avec un passage au milieu)
    ...[-22, -21, -20, -19, -18, -17, -16, -15, -14, -13, -12, -11, -10, -9, -8, -7, -6].map(x => ['fence', x, 4]),
    ...[6, 7, 8, 9, 10, 11, 12, 15, 16, 17, 18, 19, 20, 21, 22].map(x => ['fence', x, 4]),
    // quelques massifs et arbres dans les jardins
    ['flowerbed', -14, 7, 1], ['flowerbed', -15, -6, 3], ['flowerbed', 0, 18, 0],
    ['berrytree', -5, 7, 0], ['berrytree', 5, 7, 1], ['tree', -23, 6], ['tree', 23, 6], ['tree', -7, -16], ['tree', 7, -17]
  ],

  /*
   * Intérieurs : w × h cases de sol, `wall` rangées de mur au fond (dessinées au-dessus du sol),
   * sol (village-art.js : tile, wood, carpet, tech, check), murs (pc, mart, ct, bazaar, cafe, house),
   * deco = décor du mur [sorte, x], rugs = tapis [x, y, l, h, couleurs],
   * furn = meubles [sorte, x, y, variante] posés par leur case en bas au milieu (cases bloquées : FURN
   * dans systems/village.js) ; variante -1 = la couleur de la maison.
   * Le paillasson de sortie est sous le milieu de la rangée du bas.
   */
  rooms: {
    center: { w: 15, h: 9, wall: 2, floor: 'tile', walls: 'pc',
      deco: [['window', 1], ['poster', 4], ['ball', 7], ['poster', 10], ['window', 12]],
      rugs: [[6, 3, 3, 6, ['#8a1e22', '#d8333f', '#ffd23f']]],
      furn: [['counter', 7, 1, 50], ['healer', 9, 0, 0], ['pc', 2, 0], ['pc', 3, 0], ['plant', 4, 0, 1], ['plant', 0, 0, 0], ['plant', 14, 0, 0],
             ['sofa', 1, 5, 1], ['sofa', 12, 5, 1], ['plant', 0, 8, 1], ['plant', 14, 8, 1], ['table', 12, 7, 1]] },
    mart: { w: 11, h: 8, wall: 2, floor: 'tile', walls: 'mart',
      deco: [['window', 1], ['poster', 5], ['window', 8]],
      furn: [['counter', 2, 1, 31], ['plant', 0, 0, 1], ['shelf', 5, 0, 0], ['fridge', 9, 0], ['fridge', 10, 0], ['shelf', 6, 3, 10], ['shelf', 9, 3, 12],
             ['shelf', 6, 6, 12], ['shelf', 9, 6, 10], ['plant', 0, 7, 0]] },
    ct: { w: 11, h: 8, wall: 2, floor: 'tech', walls: 'ct',
      deco: [['disc', 4], ['clock', 5], ['disc', 6]],
      furn: [['counter', 5, 1, 33], ['shelf', 1, 0, 1], ['shelf', 9, 0, 1], ['pc', 3, 0], ['pc', 7, 0],
             ['shelf', 2, 4, 11], ['shelf', 8, 4, 11], ['plant', 0, 7, 1], ['plant', 10, 7, 1]] },
    bazaar: { w: 11, h: 8, wall: 2, floor: 'carpet', walls: 'bazaar',
      deco: [['frame', 2], ['coin', 5], ['frame', 8]],
      rugs: [[3, 3, 5, 4, ['#7a5208', '#c08a10', '#ffd23f']]],
      furn: [['counter', 5, 1, 32], ['vase', 1, 0, 0], ['vase', 3, 0, 2], ['vase', 7, 0, 2], ['vase', 9, 0, 1], ['plant', 10, 0, 0], ['vitrine', 1, 3, 0], ['vitrine', 8, 3, 0],
             ['treasure', 9, 6], ['vase', 0, 6, 2]] },
    cafe: { w: 11, h: 8, wall: 2, floor: 'check', walls: 'cafe',
      deco: [['window', 1], ['menu', 4], ['window', 8]],
      furn: [['counter', 5, 1, 52], ['vitrine', 1, 0, 1], ['plant', 8, 0, 1], ['fridge', 9, 0], ['plant', 10, 0, 0],
             ['table', 2, 4, 1], ['stool', 1, 4, 0], ['stool', 4, 4, 1], ['table', 8, 4, 1], ['stool', 7, 4, 1], ['stool', 10, 4, 0],
             ['table', 2, 6, 1], ['stool', 1, 6, 1], ['table', 8, 6, 1], ['stool', 10, 6, 1]] },
    house: { w: 9, h: 7, wall: 2, floor: 'wood', walls: 'house',
      deco: [['window', 1], ['window', 6]],
      rugs: [[3, 2, 4, 3, ['#4a2c16', '#a82c2e', '#ffd23f']]],
      furn: [['bed', 0, 1, -1], ['bookcase', 4, 0], ['tv', 6, 0], ['table', 4, 4, 0], ['stool', 3, 4, 2], ['stool', 6, 4, 2],
             ['plant', 8, 0, 0], ['plant', 0, 6, 1], ['plant', 8, 6, 0]] }
  },
  // Où sont rangées les pièces : loin à l'ouest du salon, dans le noir (cases depuis son centre).
  // `cols` par rangée, `gap` entre deux pièces (plus que la largeur de l'écran : on n'en voit qu'une).
  interiors: { at: [-200, -40], cols: 4, gap: [72, 52], margin: 36 },

  reach: { door: 34, mat: 22, npc: 64, sign: 90 },   // px : porte, paillasson, parler, voir le nom d'un bâtiment

  /*
   * Boutiques. Les prix des tickets, Mentas, Cápsulas et MT sont ceux de la Tienda Kecleon
   * (data/shop.js) ; ici, ce que vend chacune et ses promos.
   */
  shops: {
    // Centre Pokémon : on y soigne ses Pokémon (pour le plaisir) et on reçoit un cadeau par jour.
    center: { kind: 'center', gift: { t1: 1 } },
    // Boutique : tickets du gacha et objets de la Mochila.
    mart: { kind: 'shop', stock: ['tk:t1', 'tk:t10', 'tk:tL', 'mint', 'cap', 'caph'] },
    // Salle des CT : `tms` MT du jour (pas les mêmes que chez Kecleon), dont une à `deal` × le prix.
    ct: { kind: 'shop', tms: 10, deal: 0.75 },
    // Bazar : `items` objets de départ du jour (data/shop.js : PERM_PRICE), dont un à `deal` × le prix.
    bazaar: { kind: 'shop', items: 6, deal: 0.8 },
    // Café : des boissons à boire tout de suite, qui font courir plus vite sur la Place.
    cafe: { kind: 'cafe' }
  },
  // Boissons du café : prix (Pokémonedas), vitesse × mul pendant `time` s, couleurs de la traînée.
  drinks: [
    { id: 'water', name: 'Agua Fresca', price: 120, mul: 1.4, time: 120, trail: ['#9ae6ff', '#4fb4ff'] },
    { id: 'milk', name: 'Leche Mu-mu', price: 200, mul: 1.6, time: 60, trail: ['#ffffff', '#f4ecd8'] },
    { id: 'soda', name: 'Refresco', price: 250, mul: 1.8, time: 45, trail: ['#ff8ad8', '#c47bff'] },
    { id: 'lemon', name: 'Limonada', price: 300, mul: 2.1, time: 30, trail: ['#fff6a0', '#ffd23f'] }
  ],
  heal: 2.2,                 // s : la machine de soin clignote
  music: { inside: 'shop' }  // thème des intérieurs (data/music.js) ; dehors, celui de la Place
};
