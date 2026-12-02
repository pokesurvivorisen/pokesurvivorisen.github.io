# Plan du fork « plus de diversité »

L'état des lieux est dans `docs/ARCHITECTURE.md`. Plan validé le 27-11-2026 (nom : PokéSurvivor ISEN).

## Avancement
| Étape | État | Branche |
| --- | --- | --- |
| 0. Hygiène du fork, coupure du backend, nom, hébergement GitHub Pages | fait, publié | `main` |
| 2. Menu debug F3 | fait | `fork/2-debug` |
| 3a-3c. Biomes en données, régions sur la carte, apparitions par biome | fait | `fork/3-map` |
| 3d. Terrain interactif · 3e. Points d'intérêt · 3f. Mini-carte | à faire | |
| 4. Contenu : cartes de vie coop, moteur d'événements (11 événements), attaques de boss, grandes arènes, décor des biomes | fait | `fork/4-contenu` |
| 5. Combat · 6. Améliorations | à faire | |

(2026-12-02 : le jeu ne garde plus que le français et l'anglais, voir `docs/LOCALIZATION.md`.)

Ce qui change par rapport au tableau A : les nouveaux textes sont traduits dans les 7 langues
(le test i18n l'exige ; c'est mieux que de retomber sur l'anglais). JPTER78/pokesurvivor
n'existe plus et PTMinh96 n'a rien de plus que des traductions de commentaires : les événements
Goinfrex, Team Rocket et casino seront créés à l'étape 4.

## A. Décisions à prendre avant de commencer

| # | Sujet | Constat | Ma recommandation |
| --- | --- | --- | --- |
| 1 | **Nom du fork** | `[NOM DE MA VERSION]` n'est pas rempli ; « PokéSurvivor » apparaît environ 240 fois dans 23 fichiers, plus les 7 langues, les pages SEO et le manifest | Choisir le nom avant l'étape 0 |
| 2 | **Base de code** | `upstream` = PTMinh96 (arrêté au 23-10-2026), et non JPTER78. Goinfrex affamé, Team Rocket et le casino **n'existent pas ici** | Récupérer d'abord la dernière version de JPTER78 si ces événements y sont. Après les grosses étapes, fusionner son code deviendra très difficile |
| 3 | **Biomes dans l'espace ou dans le temps** | Aujourd'hui, toute la carte change de palette toutes les 4 min ; le terrain est le même partout | Des **biomes par région** (cellules de Voronoï déterministes, environ 4×4 chunks chacune), avec la clairière de départ en Forêt. Le **temps reste l'axe de difficulté** (paliers, boss, Arceus inchangés). L'ancien mode reste disponible : `biomes.mode: 'rotation'` |
| 4 | **Coopératif** | Sans ton Firebase, la signalisation WebRTC ne peut pas se faire | Masquer le coop et le classement tant que `online: false`. Les nouveaux systèmes sont écrits « l'hôte décide » mais testés en solo seulement, et le coop sera revalidé quand ton Firebase sera branché |
| 5 | **Éclate-Roc / Coupe** | Aujourd'hui, n'importe quelle attaque casse les rochers et coupe l'herbe. Exiger un move précis changerait le jeu actuel, et ton Pokémon n'a que les moves de ses types | Garder les rochers et l'herbe actuels. Ajouter **de nouveaux décors** (« rocher fissuré », « arbuste ») qui demandent un move avec l'étiquette `smash`/`cut` (étiquettes ajoutées dans `moves.js`) **ou** une CS trouvée sur la carte |
| 6 | **Hautes herbes qui ralentissent** | Elles ne ralentissent pas aujourd'hui | Le faire dans les nouveaux biomes (option `terrain.tallGrassSlow`), et laisser l'ancien comportement par défaut dans la Forêt de départ |
| 7 | **Ronflex qui bloque un passage** | La carte est ouverte et infinie : il n'y a pas de couloirs | Ronflex bloque **l'unique entrée d'une salle au trésor** (un anneau de murs généré autour d'un gros coffre), et la Pokéflûte est posée ailleurs dans le biome |
| 8 | **Embuscade Team Rocket** | Il n'y a que des sprites de Pokémon, pas de dresseurs humains (à vérifier dans `assets/`) | Les « sbires » sont des Pokémon de Rocket (Abo, Smogo, Miaouss) portant une marque « R ». Même chose pour le **Rival** : son Pokémon, sans sprite de dresseur |
| 9 | **Ensembles d'objets** | **Un seul objet par run** dans ce jeu | Former les ensembles avec **objet + moves + orbe** (par ex. Charbon + 2 moves Feu = bonus) au lieu de porter plusieurs objets. L'autre option est un 2ᵉ emplacement d'objet, mais cela déséquilibre le jeu |
| 10 | **Natures et talents** | **Ils existent déjà** (25 natures, un talent par Pokémon, Menthes et Capsules) | Ne pas les refaire. À l'étape 6 : donner un vrai effet aux talents qui n'ont que le « +8 % » générique. Optionnel : une **« humeur » de run** tirée au hasard (petit bonus et malus), distincte de la nature |
| 11 | **Langue** | Le code est commenté en espagnol ; la clé d'un texte est la phrase en espagnol ; le test i18n exige 7 langues | Commentaires des **nouveaux** fichiers en français, sans toucher aux anciens. Pour chaque nouveau texte : clé en espagnol + anglais + français écrits à la main (depuis le 2026-12-02, seules langues du jeu) |
| 12 | **Légendaire errant** | Les légendaires ne sortent que des failles, et ils valent 5★ au gacha | L'attraper donne des tickets et pièces, avec une **petite** chance de capture (à régler dans les données) |

## B. Étapes

Une branche par étape (`fork/0-hygiene`, `fork/2-debug`, `fork/3-map`…). Rien n'est
poussé sans ton accord. Git et le build tournent **dans WSL** : sous Windows, git refuse le
dossier `\\wsl.localhost` (« dubious ownership ») et Node n'y est pas installé.

### Étape 0 — Hygiène du fork (première chose à faire après ta validation)
1. **`js/data/fork-config.js`** (chargé juste après `util.js`) : `G.FORK = { name, online: false, debug, features: {…} }`.
   C'est le fichier unique où l'on active ou désactive chaque nouveauté.
2. Couper le backend (voir la §9 d'ARCHITECTURE) :
   - `firebase-config.js` : **retirer les clés de l'auteur**, mettre `G.FIREBASE_CONFIG = null` (à remplir avec les tiennes plus tard) ;
   - `db.js` `HOSTS` : retirer ses domaines et ne garder `localhost` que si `G.FORK.online` est vrai ;
   - `net.js` `TURN_API` à `null` ; `live-ui.js` désactivé (bouton masqué) ; `noframe.js` désactivé ou pointé vers ton URL ;
   - supprimer `.github/workflows/live.yml`, `.github/FUNDING.yml`, `CNAME` et `.firebaserc` ; masquer le Ko-fi ;
   - balises canonical/og, `sitemap.xml`, `robots.txt` et `make_seo_pages.py` : vers ton URL ou neutres ;
   - masquer le coop et le classement quand `online: false`.
3. Renommer le jeu (titre, meta, manifest, écrans, textes des 7 langues). Ajouter « Fork de
   PokéSurvivor par JPTER78 » sur l'écran titre et dans les crédits. Garder `LICENSE`,
   `LICENSE-NONCOMMERCIAL.md` (et sa ligne `Required Notice`), `CREDITS.md` et la mention
   de non-affiliation.
4. **Vérification** : onglet Réseau des DevTools, en `file://` puis sur `localhost` : aucune requête vers l'extérieur.

### Étape 2 — Menu debug (F3)
- `js/debug/debug.js`, chargé par `dev.html` **en dehors** du bloc `scripts:begin/end`.
  Il n'est donc jamais inclus dans `app.min.js`, en plus de `G.FORK.debug`.
- Panneau : téléportation vers un biome, liste des événements (lue dans les données) pour
  les déclencher, avancer le temps (+1, +5 min, aller à une minute donnée), faire apparaître
  un boss ou un élite (avec choix des affixes), gagner des niveaux, relancer la run avec une
  seed, invincibilité, shiny forcé (`debugForceShiny` existe déjà), révéler la mini-carte.
- Petits points d'accroche à ajouter dans `game.js` : `G.Game.debug = { setTime, startRun(seed) }`.

### Étape 3 — Carte (priorité 1)
- **3a. `js/data/biomes.js`** : `id`, nom, palette (celle qui est dans `tiles.js`), liquide,
  paramètres du terrain, densités de décors, poids météo, musique, table d'apparition par
  types, poids des points d'intérêt. Les 3 biomes actuels y sont **recopiés à l'identique**
  (même rendu en mode `rotation`).
- **3b. Biomes par région** : `biomeAt(tx, ty)` sur une grille de Voronoï avec la seed ;
  fondu dans une bande de 2-3 tuiles à la frontière (tramage pixel art dans `paintChunk`) ;
  liquide et pathfinding tuile par tuile ; bannière « — Volcan — » quand on change de biome.
  Huit biomes : Forêt, Grotte, Volcan, Plage/Mer (sable, eau profonde), Toundra (sol
  glissant, neige), Ville (pâtés de murs en grille), Marais, Ruines (piliers).
- **3c. Apparitions par biome** : la distribution de la run reste tirée par palier ; le biome
  **repondère** ces Pokémon selon leurs types (multiplicateur dans les données) et peut en
  ajouter quelques-uns qui lui sont propres.
- **3d. Terrain interactif** : hautes herbes (ralentissement et embuscade : petit groupe qui
  sort des herbes avec une annonce), eau (ralentit, sauf types Eau et Vol), lave, glace
  (glissade, déjà codée pour les arènes), rochers fissurés et arbustes (décision 5).
- **3e. Points d'intérêt** (`js/data/poi.js`, au plus un par cellule de biome, placement
  déterministe) : Centre Pokémon (soin, une fois par run), autel à choix risque/récompense
  (réutilise l'interface des cartes de niveau), marchand (dépense les pièces ramassées
  pendant la run), ruines Zarbi (marcher sur les lettres dans l'ordre), dojo (survivre à
  N vagues dans un cercle pour une récompense).
- **3f. Mini-carte** (HUD, touche M) : couleur des biomes déjà vus et icônes des POI découverts.
- La **musique** des nouveaux biomes : `data/music.js` n'a que 3 pistes de biome. Au début, on réutilise les pistes proches ; de nouvelles pistes viendront plus tard.

### Étape 4 — Événements (priorité 1)
- **Moteur** : `js/systems/event-engine.js` + `js/data/events.js`. Chaque événement est un objet :
  ```js
  { id, enabled, trigger: { minFrom, minTo, biomes, chance, cooldown, weight, weightGrowth, exclusive },
    announce: { text, icon, color, sfx }, phases: [...], objective, fail, reward, hooks: { start, tick, end, draw, net } }
  ```
  Au plus `maxConcurrent` événements à la fois (1 ou 2, réglable), un poids qui augmente
  avec la durée de la run, rien pendant un boss, une faille ou la Sentence (comme aujourd'hui).
- **Migration sans changement** : `horde`, `gold`, `lost` et le voleur deviennent des
  définitions de données. Un profil « legacy » reproduit l'ordonnancement actuel (toutes les
  240-300 s, jamais deux fois le même d'affilée, avec les mêmes durées et récompenses).
  À vérifier avec le menu debug.
- **Nouveaux événements** (chacun activable séparément) :
  - Nuée : une seule espèce, chance de shiny multipliée (ex. ×8, réglable) ;
  - Légendaire errant : Raikou, Entei ou Suicune fuit (comportement `thief` en plus rapide), avec un minuteur ;
  - Embuscade Rocket : les sbires ramassent les gemmes d'XP au sol et les rendent quand on les bat (décision 8) ;
  - Escorte : version générale du « Pokémon perdu », à amener jusqu'au Centre Pokémon (dépend de 3e) ;
  - Défense d'un Œuf (60 s) : un objet avec des PV, les vagues convergent dessus ;
  - Pokémon Dominant : boss avec une aura, qui appelle ses alliés (réutilise `summoner` et l'IA de boss) ;
  - Ronflex et Pokéflûte (décision 7, dépend de 3e) ;
  - Éclipse ou nuit : écran assombri, champ de vision réduit, Spectre et Ténèbres renforcés (même mécanisme que `Weather.mult`) ;
  - Tempête extrême (1 min, remplace la météo normale) : orage (éclairs annoncés au sol), blizzard (glissade partout), canicule (lave qui s'étend) ;
  - Rival : mini-boss avec des schémas d'attaque définis dans les données (`patterns` réutilisant les attaques annoncées au sol).

### Étape 5 — Combat
- **Statuts génériques** (`data/status.js` + `systems/status.js`) : brûlure, poison, poison
  grave, paralysie, gel, sommeil, confusion, avec cumuls, durée, effet visuel et interaction
  météo (la pluie éteint la brûlure, le soleil empêche le gel, la neige favorise le gel…).
  Le poison et la brûlure actuels sont migrés **avec les mêmes chiffres**, garde-fous
  d'Arceus compris. Sur le joueur, ces statuts sont atténués (sommeil et gel très courts,
  réglables).
- **Combos move × météo** : un champ `wx` dans les moves. Ce jeu n'a pas de précision :
  « Fatal-Foudre touche toujours » devient par exemple **sans annonce au sol et avec une
  zone plus grande** sous la pluie. Lance-Soleil (`kind: 'charge'`) n'a plus de temps de
  charge au soleil.
- **Élites avec affixes** (`data/affixes.js`) : rapide, bouclier, vampirique, explosion à la
  mort (zone annoncée), invocateur et réfléchissant (renvoie une petite part des dégâts,
  plafonnée). Une aura de couleur et une icône pour les reconnaître. Les élites actuels
  (bonus de stats) restent tels quels et peuvent recevoir un affixe.
- **Comportements** : `circle` (encercler en groupe), `burrow` (Tunnel : invulnérable sous
  terre, ressort avec une annonce au sol) et le vol au-dessus des obstacles pour les types
  Vol (choisi dans les données, plus seulement d'après le sprite). Foncer et garder ses
  distances existent déjà.
- **Boss à plusieurs phases** : `phases: [{ hpBelow, patterns, speedMul, color }]`. Par
  défaut, on retrouve exactement l'actuel (2 phases avec `enrage`).

### Étape 6 — Améliorations
- Talents : donner un vrai effet à ceux qui n'ont que le « +8 % » (décision 10).
- Natures : déjà là. « Humeur » de run en option.
- Ensembles (décision 9).
- Cartes **dorées** (rares, plus puissantes) et **maudites** (gros bonus contre un malus) :
  un champ `rarity` dans les cartes, pondéré dans `pickWeighted`, avec un style de carte
  dédié. Les relances et les interdictions existantes fonctionnent avec.

## C. À la fin de chaque étape
- `dev.html` en double-clic **puis** `index.html` regénéré : aucune erreur dans la console.
- `node --test tests/` passe.
- Une entrée dans `js/data/changelog.js`.
- Un résumé : ce qui a changé et comment le tester avec le menu F3.
- Toutes les valeurs d'équilibrage sont dans `js/data/`, commentées.
