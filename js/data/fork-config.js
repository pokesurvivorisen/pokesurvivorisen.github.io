/* ============ fork-config.js — configuration du fork PokéSurvivor ISEN ============
 * Fichier unique où l'on règle le fork : nom, adresses, services en ligne, et
 * les interrupteurs de chaque nouveauté (G.FORK.features, rempli au fil des étapes).
 * Chargé juste après core/util.js : tout le reste du jeu peut le lire.
 *
 * Services en ligne : TOUT est coupé par défaut. Le jeu fonctionne alors en mode
 * local (comptes et sauvegardes dans le navigateur, comme en double-clic). Pour
 * brancher TON Firebase plus tard : voir docs/HEBERGEMENT.md.
 */
G.FORK = {
  name: 'PokéSurvivor ISEN',
  repo: 'https://github.com/pokesurvivorisen/pokesurvivorisen.github.io',
  site: 'https://pokesurvivorisen.github.io/',
  // Le jeu d'origine (crédits, licence PolyForm Noncommercial : voir LICENSE).
  original: { name: 'PokéSurvivor', author: 'JPTER78', repo: 'https://github.com/JPTER78/pokesurvivor' },

  // ---- services en ligne ----
  // Config web de TON projet Firebase ({ apiKey, authDomain, projectId, ... }), ou null.
  // null = mode local : pas de comptes en ligne, ni amis, ni coopératif, ni classement.
  firebase: {
    apiKey: 'AIzaSyCFv1lUuY_oqr_ouQPQXUQi6wqFrGHftE0',
    authDomain: 'pokesurvivor-isen.firebaseapp.com',
    projectId: 'pokesurvivor-isen',
    storageBucket: 'pokesurvivor-isen.firebasestorage.app',
    messagingSenderId: '548155807522',
    appId: '1:548155807522:web:c45be6a27c73d5b0c4377b',
    // Realtime Database (salles, invitations, connexion entre joueurs) : adresse affichée en
    // haut de la page Realtime Database de la console (ici : base créée en Belgique).
    databaseURL: 'https://pokesurvivor-isen-default-rtdb.europe-west1.firebasedatabase.app'
  },
  // Sauvegarde cloud automatique : secondes après un changement (au plus une fois par minute),
  // et en quittant l'onglet. 0 = seulement avec le bouton « Sauvegarder » (comme l'original).
  autoSave: 10,
  // Plusieurs appareils sur le même compte (js/core/db.js) : la partie de la nube est relue
  // toutes les `pull` secondes au menu et en revenant sur l'onglet (ce qui a été fait sur un
  // autre appareil apparaît sans recharger la page), et deux envois sont espacés d'au moins
  // `gap` secondes (20 au minimum : règle de firestore.rules). null = comme le jeu d'origine
  // (relue seulement en ouvrant le jeu, envois espacés de 65 s).
  cloudSync: { pull: 45, gap: 25 },
  // Connexion avec Google : true seulement si le fournisseur « Google » est activé dans
  // Firebase (Authentication > Mode de connexion). Sinon : nom + mot de passe uniquement.
  googleLogin: false,
  // Domaines depuis lesquels le jeu a le droit d'utiliser ce Firebase.
  cloudHosts: ['pokesurvivorisen.github.io', 'tominouspizza.github.io', 'localhost', '127.0.0.1'],
  // Serveur de relais TURN pour le coopératif (payant en général) : null = sans.
  turnApi: null,
  // Serveurs STUN/TURN en plus de ceux de Google, si le réseau (école...) bloque la connexion
  // directe entre joueurs. Ex. : [{ urls: 'turn:…:443', username: '…', credential: '…' }]
  iceServers: [],
  // Classement : minutes pendant lesquelles le navigateur garde ce qu'il a lu avant de relire
  // Firestore. Le jeu d'origine : 120 (fait pour des milliers de joueurs), mais alors une
  // marque toute neuve d'un ami restait invisible jusqu'à 2 h. Ici, peu de joueurs : une
  // lecture par onglet du classement ouvert, largement dans le plan gratuit.
  rankingCacheMin: 2,
  // Fluidité (world/world.js : prebake) : la carte est peinte d'avance autour de l'écran, images
  // à `ringImg` morceaux (512 px) du bord de l'écran, terrain et objets à `ringData`. Le travail
  // se fait entre deux images quand il reste au moins `idleMs` ms de libre (`idle: false` = dans
  // l'image, comme sans requestIdleCallback) ; dans l'image, au plus `bakeMs` ms (0 = comme
  // l'origine, tout au dernier moment). `landmarkMs` : ms par image pour préparer les repères
  // des régions voisines (systems/landmarks.js).
  // Qualité des effets (G.Settings.fx : 0 basse, 1 moyenne, 2 haute ; le mode Auto y descend tout
  // seul quand l'appareil rame) : `shadowFx` = niveau à partir duquel les ennemis ordinaires et les
  // décors ont leur ombre au sol (les boss la gardent toujours) ; `weatherDens` = part des gouttes,
  // flocons et grains de la météo dessinés à chaque niveau (elles bougent toutes quand même).
  // Téléphone simulé (CPU ×6), minute 19 : ces ombres coûtaient ~1,7 ms par image.
  perf: { idle: true, idleMs: 3, bakeMs: 3, ringImg: 1, ringData: 2, landmarkMs: 2, shadowFx: 1, weatherDens: [0.35, 0.65, 1] },
  // UID Firebase des modérateurs du classement (le tien), à mettre aussi dans firestore.rules.
  admins: [],
  // Bouton YouTube : retiré (comme les liens Discord et forum du site d'origine).
  // Bouton « Soutenir » et demandes de dons : jamais dans ce fork (non commercial).
  funding: false,
  // Adresse de contact affichée dans les mentions légales (null = lien vers le dépôt).
  contact: null,

  // ---- nouveautés du fork : chacune s'active ou se désactive ici ----
  features: {
    // Garde anti-triche (js/core/guard.js) : la partie ne se modifie pas depuis la console
    // (la page se recharge) et la copie du navigateur est signée. false = sans garde.
    guard: true,
    // Premier lancement : false = on choisit son Pokémon de départ dans la liste ;
    // true = le questionnaire de personnalité du jeu d'origine choisit pour toi.
    starterQuiz: false,
    // Bouton « Code » en haut : codes promo (js/data/promo-codes.js).
    promoCodes: true,
    // Bouton « Nouveautés » en haut (liste des changements, js/data/changelog.js).
    news: false,
    // Bouton « Enregistrer » en haut. Inutile avec la sauvegarde automatique (autoSave) :
    // il revient de lui-même si autoSave vaut 0.
    saveButton: false,
    // Missions permanentes à paliers dans l'écran Missions (js/data/missions.js : permanent).
    permMissions: true,
    // Liens gagnés dans les failles : nombre max d'attaques réunies dans un même
    // emplacement, qui partent ensemble (le jeu d'origine : 4).
    bondMax: 6,
    // Minimap en haut à droite pendant la partie (js/ui/minimap.js) ; false = aucune.
    //   range      cases visibles de chaque côté du joueur (1 case = 32 px ; l'écran en fait ~24 de large)
    //              (rangeTouch : sur mobile) ; la carte fait (2 × range + 1) × scale px de côté
    //   scale      px par case (pixel art : 2 = une case, un carré de 2 × 2 px)
    //   step       cases parcourues avant de recalculer le fond
    //   alpha      opacité du terrain
    minimap: { range: 40, rangeTouch: 26, scale: 2, step: 3, alpha: 0.9 },
    // Biomes (js/data/biomes.js) : 'spatial' = régions sur la carte ;
    // 'rotation' = comme le jeu d'origine (toute la carte change toutes les 4 min).
    biomes: { mode: 'spatial' },
    // Coop : une carte de vie par coéquipier en haut à gauche (portrait, pseudo, niveau, PV,
    // bouclier, K.O. et relève, distance) ; false = la petite liste du jeu d'origine.
    coopCards: true,
    // Petits événements de partie (gang de Miaouss, ruée de Tauros, œuf à défendre...) :
    // données dans js/data/events.js, moteur dans js/systems/event-engine.js. Les événements
    // d'origine (horde, heure dorée, Pokémon perdu, voleur) tournent toujours à côté.
    events: true,
    // Boss et légendaires des failles : attaques variées en rotation selon leur type, et un
    // pattern de plus en rage (js/data/boss-patterns.js) ; false = les attaques d'origine.
    bossPatterns: true,
    // Arènes des failles plus grandes (18 à 24 cases de rayon) avec couverts, herbes et pièges
    // selon leur type (js/data/biomes.js : G.ARENA_CFG) ; false = l'arène d'origine (11 cases).
    bigArenas: true,
    // Décors propres à chaque biome sur toute la carte : petits décors cuits dans le sol
    // (fleurs, coquillages, os, nénuphars...) et quelques décors hauts (souches, statues Zarbi,
    // pics de glace...) ; densités dans js/data/biomes.js (decor, cover).
    decor: true,
    // Salle coop/duel : si la connexion échoue, bouton « Réseau local : autoriser le micro ».
    // Sur un Wi-Fi d'école qui bloque le multicast, c'est ce qui permet aux ordinateurs de se
    // trouver sans serveur TURN (le micro est coupé aussitôt ; détails dans js/net/net.js :
    // lanAccess). Si le micro est déjà autorisé pour le site, c'est fait tout seul.
    lanMic: true,
    // Pokémon qui arrivent en vagues avec des creux pour souffler (réglages : waves dans
    // js/data/difficulty.js) ; false = le débit continu du jeu d'origine.
    spawnWaves: true,
    // Arènes programmées : à 20 min, Éthernatos aspire tout le groupe dans son arène
    // (données : G.ARENA_EVENTS dans js/data/biomes.js ; Arceus reste à 30 min).
    arenaEvents: true,
    // Premier objet ramassé : on choisit de l'équiper ou pas (false = équipé d'office, comme
    // le jeu d'origine). Ensuite, comme avant : garder l'actuel ou changer.
    firstItemChoice: true,
    // Petit compagnon qui te suit et tire (à débloquer dans le menu « Compañero ») :
    // valeurs dans js/data/buddy.js ; false = pas de compagnon ni d'entrée dans le menu.
    buddy: true,
    // Attaques exclusives (Frappe Psy de Mewtwo, Aéroblast de Lugia, Végé-Attaque / Rafale Feu /
    // Hydroblast des starters finaux...) : js/data/moves.js (`sig`) ; false = seulement celles par type.
    signatures: true,
    // En groupe, un objet ramassé par n'importe qui est proposé à chacun (le prendre ou non).
    sharedItems: true,
    // Carte de niveau « Oublier une attaque » (systems/levelup.js) : de temps en temps, pour
    // libérer un emplacement en effaçant une attaque qu'on a.
    // (poids de la carte : `full` quand tous les emplacements sont pris, sinon `free`)
    forgetMove: { full: 6, free: 2 },
    // La Place : salon ouvert à tous les joueurs connectés, pour se promener avec ses Pokémon et
    // discuter (valeurs : js/data/plaza.js ; règles Firebase : plaza/ dans database.rules.json).
    plaza: true,
    // Le village au centre de la Place : maisons, boutiques où l'on entre (Centre Pokémon, Boutique, Salle
    // des CT, Bazar, Café), habitants (valeurs : js/data/village.js). false = le parc d'avant.
    village: true,
    // Pastilles « en ligne » des amis (vert en ligne, doré en partie, gris hors ligne) :
    // chacun écrit sa présence toutes les `beat` secondes tant que sa page est visible ; un
    // ami est en ligne si son dernier signe a moins de `online` secondes (js/net/social.js).
    // Règle Firestore : pres/{uid} (firestore.rules). false = comme le jeu d'origine (pas de suivi).
    presence: { beat: 60, online: 150 },
    // Invitation d'un ami aussi en pleine partie (js/ui/social-ui.js : G.InvitePop), en haut de
    // l'écran : au plus une toutes les `every` secondes, rangée seule après `show` secondes
    // (elle revient au menu). « Rejoindre » termine la partie puis entre dans la salle.
    // false = comme le jeu d'origine (seulement dans les menus).
    invitePop: { every: 30, show: 12 },
    // Casino Rocket : Blackjack et Póker (vidéo-poker) en plus des jeux d'origine
    // (valeurs : casino.blackjack / casino.poker dans js/data/economy.js ; code : js/ui/casino-cards.js).
    cardGames: true,
    // Combat au tour par tour, comme sur les consoles portables (4 attaques, équipes de 1 à 6 au
    // niveau 50, Sac) : un mode de plus dans la salle (« Jouer »), contre un bot seul ou contre
    // un ami à deux. Valeurs : js/data/battle.js ; moteur : js/systems/battle.js ; écran : js/ui/battle-ui.js.
    battle: true,
    // Texas Hold'em Rocket (no limit, à une table) : un mode de plus dans la salle (« Jouer ») et une
    // carte du Casino Rocket. Seul : contre 3 bots de la Team Rocket ; avec des amis : les places
    // libres prises par des bots. Miaouss distribue. Valeurs : js/data/holdem.js ;
    // moteur : js/systems/holdem.js ; écran : js/ui/holdem-ui.js.
    holdem: true,
    // Boîte à idées : bouton en bas à gauche de l'accueil pour envoyer une idée (patch, chose à
    // ajouter...) aux admins, qui la lisent avec leur propre bouton (admins/{uid} = true dans la
    // Realtime Database). Sans filtre ; il faut un compte en ligne. Limites (les mêmes dans
    // database.rules.json : ideas / ideasRate, c'est le serveur qui les fait respecter) :
    //   cooldown  secondes entre deux idées d'un même compte
    //   perDay    idées au plus par compte sur 24 h glissantes
    //   maxLen    caractères au plus par idée
    // Code : js/ui/ideas-ui.js. false = bouton caché.
    ideas: { cooldown: 120, perDay: 10, maxLen: 1000 },
    // Vie de la carte (valeurs : js/data/landmarks.js, code : js/systems/landmarks.js), en mode
    // biomes 'spatial' seulement. Chaque idée s'active à part :
    //   dungeons   entrées de donjon secret (mini-boss dans une petite arène, butin)
    //   ruins      ruines Zarbi (statues à toucher dans l'ordre)
    //   nests      nids Pokémon (vagues d'un seul type, plus d'XP et de shiny, butin)
    //   merchants  Kecleon posés sur la carte (sa boutique de partie)
    //   loot       décors utiles quand on les casse (buissons, caisses, rochers)
    //   tunnels    tunnels entre régions éloignées
    //   guardians  gardiens de région (rester longtemps dans une région réveille son légendaire)
    //   traps      pièges de biome (géysers de lave, sables mouvants, stalactites...)
    //   weather    météo locale (chaque région a sa météo, qui part quand on en sort)
    //   fog        minimap : brouillard sur ce que tu n'as pas vu, coffres à cadenas gardés
    mapPlus: { dungeons: true, ruins: true, nests: true, merchants: true, loot: true, tunnels: true,
               guardians: true, traps: true, weather: true, fog: true }
  }
};
