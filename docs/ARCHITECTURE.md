# Architecture de PokéSurvivor — audit pour le fork

Audit du 27-11-2026 sur le commit `d567c6d` (remote `upstream` = PTMinh96/pokesurvivor,
code de JPTER78, dernière entrée du changelog : 23-10-2026). Les commentaires du code
sont en espagnol et très complets : chaque fichier commence par un bloc qui explique
son rôle. Ce document en donne la carte.

---

## 0. Organisation générale

- **Un seul espace de noms global `G`**. Chaque fichier est un module
  `G.Xxx = (() => { … return { api }; })();`. Pas d'import : l'**ordre de chargement**
  fait foi.
- **`dev.html` est la source.** Il charge 80 scripts un par un, entre
  `<!-- scripts:begin -->` et `<!-- scripts:end -->` (lignes ~612-701), dans cet ordre :
  `core/util` → i18n → données (`data/*`) → `world/` → `entities/` → `systems/` → `net/`
  → `ui/` → `core/updater` → `game.js` → `main.js`.
- **`index.html`, `js/app.min.js`, `version.json` et `js/lang/*.js` sont générés** par
  `tools/build.js` (concaténation + terser via `npx`, puis le tout est enfermé dans une
  fonction pour que `G` ne soit plus accessible depuis la console : c'est l'anti-triche).
- `js/main.js` contient la liste `NEED` des modules obligatoires (un module manquant
  affiche « No se pudo cargar todo el juego »).
- Les sprites sont ceux de Mystery Dungeon (`assets/pokemon/`) ; **les tuiles du décor
  sont peintes en code** (`world/tiles.js`, pixel art à 16 px par tuile, affiché ×2).

| Dossier | Contenu |
| --- | --- |
| `js/core/` | utilitaires (`util.js` : `G.U.hash`, `rand`, `pick`…), DB/sauvegardes, audio, entrées (clavier, tactile, manette), sprites, caméra, i18n, mise à jour auto |
| `js/data/` | catalogues : moves, ennemis, objets, améliorations, natures, talents, Pokédex, musique, textes traduits, changelog |
| `js/world/` | terrain par chunks (`world.js`) et rendu des tuiles et des décors (`tiles.js`) |
| `js/entities/` | joueur, ennemis + leur gestionnaire, projectiles, ramassables, effets visuels |
| `js/systems/` | combat, apparitions, cartes de niveau, événements, météo, failles, Arceus, interactifs, pathfinding, gacha, progression… |
| `js/net/` | coopératif WebRTC, social, classement (Firebase) |
| `js/ui/` | écrans DOM et HUD canvas |

---

## 1. Boucle de jeu (`js/game.js`)

- **États** : `ui` (menus, avec un monde animé en fond), `playing`, `levelup`, `paused`, `over`.
- `loop()` : le `requestAnimationFrame` suivant est demandé **avant** la frame, dans un
  `try/catch`. Au-delà de 180 frames en erreur d'affilée, la run est terminée et sauvegardée.
- `frame()` : `dt = min(1/30, réel) × speedK`, lecture manette et clavier, puis `update(dt)`, puis `render()`.
- **`startRun(coop)`** réinitialise tous les systèmes (`FX`, `Projectiles`, `Combat`,
  `EnemyMgr`, `Pickups`, `Spawner`, `Rift`, `Judgment`, `Events`, `Weather`, `Path`,
  `Hazards`), puis `World.reset(seed)` avec une **seed aléatoire** (ou celle de l'hôte en coop),
  crée le `Player` (nature et talent appliqués), donne les moves de départ et lance la musique.
- **`update(dt)`**, dans l'ordre : cinématique d'Arceus → mort (animation) → `time += dt` →
  **changement de biome toutes les 240 s** → joueur → orbes → caméra → monde →
  `Path` + `Spawner` (hôte seulement) → ennemis → grille spatiale → `Combat.tick` →
  projectiles → `Combat.resolve` → zones au sol → ramassables → `Hazards` → `Interact` →
  `Rift` → `Judgment` → `Events` → `Weather` → FX → musique → montée de niveau.
- **`render()`** : sol → liquides → hazards → zones au sol → ramassables → **tri par Y**
  (décors, ennemis, joueurs, faille, Arceus, entités des événements) → projectiles → effets
  → puis à l'écran : météo, vignette, brouillard, HUD, flash.
- **Fin « normale » à la minute 30** : la Sentence d'Arceus (`systems/judgment.js`), comme
  la Mort dans Vampire Survivors. Rien d'autre n'apparaît pendant ce temps.

---

## 2. Carte : génération et rendu (`world/world.js`, `world/tiles.js`)

### Terrain
- Monde infini en **chunks de 16×16 tuiles** ; 1 tuile = 32 px monde (16 px d'art ×2) ;
  1 chunk = 512 px.
- `terrainRaw(tx, ty)` : bruit de valeur (`fbm`) avec la seed → `FLOOR`, `WALL` (rochers
  infranchissables) ou `LIQUID`. Clairière de 9 tuiles autour de (0, 0), et le relief
  apparaît en douceur jusqu'à 17 tuiles.
- Deux caches : **données** (`data`, 400 chunks max, peu coûteuses) et **images**
  pré-rendues (`images`, 48 max, seulement pour les chunks visibles).
- Avec la même seed, on obtient toujours la même carte (le coop en dépend). En revanche,
  **les apparitions d'ennemis, les loots et les événements utilisent `Math.random()`** :
  la seed ne fixe que le terrain.

### Décors (props) — `placeProps()` et table `PROP`
| type | bloque | PV | rôle |
| --- | --- | --- | --- |
| `tree` | oui | ∞ | couvert, indestructible |
| `rock` | oui | 34 | se casse avec **n'importe quelle attaque** ; XP, pièces ou baies |
| `chest` | oui | 22 | butin |
| `grass` | non | 1 | hautes herbes : **ne ralentissent pas**, se coupent avec n'importe quelle attaque |
| `altar` | oui | ∞ | pouvoir temporaire de 25 s (Furie, Foudre, Aimant, Hâte), une fois |
| `spring` | non | ∞ | source : soigne tant qu'on est dessus, se recharge |
| `bigchest` | oui | ∞ | rester à côté quelques secondes pour l'ouvrir |
| `trap` | non | ∞ | poison, glu ou explosion ; touche aussi les ennemis |

Le placement se fait par seuils de `hash` et de `fbm` codés en dur dans `placeProps()`
(par ex. `hs < 0.0032` pour les interactifs). Le butin est codé dans `destroyProp()`, et la
logique des interactifs dans `systems/interact.js`.

### Biomes actuels
- **Un biome n'est qu'une palette.** `G.Tiles.BIOMES[0..2]` : Bosque Umbrío (eau), Cueva
  Cristal (eau), Volcán Ceniza (lave). Le **terrain est le même partout** : `setBiome()`
  change la palette avec un fondu de 2,6 s **toutes les 4 minutes, pour toute la carte**,
  et la liste tourne en boucle.
- Le **type de liquide est global** (`liquidKind()` lit le biome courant). La table `LIQ`
  donne son effet : `water` (ralentit, sauf type Eau), `swamp`, `lava`, `poison`, `spark`
  (dégâts, avec immunités par type) et `ice` (glissade). **`ice`, `poison`, `spark` et
  `swamp` n'existent aujourd'hui que dans les arènes des failles.**
- `G.Tiles.ARENA_THEMES` : 18 arènes de faille (une par type) plus `judgment` ; chacune
  a sa palette, son liquide, `pools`, `pillars`, ses densités de décors et sa météo.
  Elles sont ajoutées à la suite de `BIOMES`.
- La musique dépend du biome via `G.BIOME_MUSIC = ['forest', 'cave', 'volcano']`
  (`data/music.js`), et la météo via `BIOME_W` (`weather.js`, indexé 0/1/2).

### Rendu
`drawGround` dessine les images de chunks (en fondant l'ancien biome et le nouveau),
`drawLiquid` anime l'eau et la lave, `drawProp` dessine les décors triés avec les
entités, puis vient la vignette.

### Déplacements
- `collide(e)` repousse les entités hors des murs et des décors solides ; `isFree()` et `walkable()` servent aux tests de passage.
- `systems/pathing.js` : champ de distances par BFS autour de chaque joueur (rayon de 28
  tuiles, recalculé toutes les 0,35 s). La lave, le poison et l'électricité bloquent ;
  l'eau se traverse.
- Ce qui **ignore le terrain** : les Pokémon dont le sprite **flotte**
  (`G.Sprites.hovers(dex)`, ce qui n'inclut pas tous les types Vol), les Spectre et les boss.

---

## 3. Ennemis, vagues et boss

### `data/enemies.js`
- `TIERS` : 6 paliers selon le temps (`from` = 0, 70, 160, 260, 380 et 500 s), chacun
  avec une plage de BST et des stats de base (`hp`, `spd`, `dmg`, `xp`).
- **Au début de chaque run, une distribution (`rollRun`) est tirée au hasard par palier**
  parmi tout le Pokédex selon le BST. Résultat : chaque run a des Pokémon différents.
- `behaviorOf(p)` attribue un comportement selon des listes codées en dur (`HEAL`,
  `SHIELD`, `BOMB`, `SUMMON`), le type et un hash :
  `chase`, `charger` (s'arrête, vise, fonce), `ranged` (garde ses distances), `tank`,
  `healer`, `shielder`, `summoner`, `bomber`, `beamer`, `zoner`, `fan`, `jumper`,
  `runner` (intercepte), `thief` (voleur des événements).
- `defFor()` calcule les stats ; `BOSS_SLOTS` fait apparaître les boss à 180, 360, 540,
  720 et 900 s (Pokémon forts **non légendaires**, choisis par plage de BST).
- `hordeTypes(t)`, `hordeDefs(type, t)` et `bagAt(t)` donnent ce qui peut apparaître
  maintenant ; `bagAt` est surchargé par la horde de `events.js`.

### `systems/spawner.js`
- Débit `rate(t)`, apparitions sur un **anneau juste hors de l'écran** (jamais visibles),
  maximum de 64 ennemis (`CAP`). Au-delà de 85 % de ce maximum, les nouveaux sont des
  **« élites », qui ne sont que des stats renforcées** (×1,6 PV, ×1,25 dégâts, ×1,6 XP)
  sans aucun affixe.
- « Marée » toutes les ~45 s : une avalanche qui arrive d'un seul côté.
- Shiny : 1/4096 (`SHINY_RATE`, et `debugForceShiny(n)` existe déjà).
- Au plus 3 soigneurs, 3 boucliers et 3 invocateurs vivants en même temps.
- `G.Spawner.say(texte, durée)` affiche la **bannière d'annonce** utilisée partout.

### `entities/enemy.js`
- Statuts présents sur les ennemis : `slow`, `burn`, `poison` (DoT en % des PV, avec les
  garde-fous `PCT_REF` et `JUDGE_DOT` pour les légendaires d'Arceus), `shield` et
  l'étourdissement (moves de type `stun`). Ennemis `golden` et `shiny`.
- **Boss** : une IA avec des attaques au contact et à distance (`slam`, `dash`, `leap`,
  `rain`, `beam`, `volley`, `nova`), chacune annoncée au sol (`hazards.js`), et
  **`enrage()` = une 2ᵉ phase** (+15 % de vitesse, attaques plus rapides).
- `EnemyMgr` : liste, grille spatiale reconstruite à chaque frame, `bossAlive()`,
  `stash()` pour la faille.

### `systems/hazards.js`
Attaques annoncées au sol : `zone` (cercle) et `beam` (rayon). C'est la base pour toutes
les futures attaques télégraphiées.

---

## 4. Événements existants

**Important : « Goinfrex affamé », « Team Rocket » et « casino » n'existent pas dans ce
code.** Une recherche sur `rocket|casino|munchlax|goinfrex` dans `js/` ne trouve que le nom
traduit de Munchlax. Ils existent peut-être dans une version plus récente du dépôt de
JPTER78 : ce fork part de PTMinh96, arrêté au 23-10-2026.

Voici ce qui existe :

| Événement | Fichier | Déclencheur | Ce qu'il fait |
| --- | --- | --- | --- |
| **Horde de type** (`horde`) | `systems/events.js` | toutes les 240-300 s, jamais avec un boss vivant, ni en faille ou pendant Arceus, jamais deux fois de suite | 30 s où tout ce qui apparaît est d'un seul type, plus une rafale de 6 ennemis |
| **Heure dorée** (`gold`) | idem | idem | 30 s d'ennemis dorés : XP ×2, parfois des pièces |
| **Pokémon perdu** (`lost`) | idem | idem | le toucher, il te suit, l'amener jusqu'au repère (2 min max, il peut mourir) ; récompense : soin de 50 %, pièces, ticket et 1 chance sur 5 de le capturer |
| **Voleur** (Meowth, ou Gholdengo 1 fois sur 4) | idem | 1-2 par run : à 120-240 s, puis 240-360 s plus tard | fuit et disparaît au bout de 15 s ; pièces ou ticket ×10 |
| **Faille → arène légendaire** | `systems/rift.js` | quelques fois par run (pas après 28:00) | arène fermée contre un légendaire ; victoire : tickets et un « lien » (fusion de moves) |
| **Météo** | `systems/weather.js` | à partir de 120 s, test toutes les 60 s, 18 % de chance, dure environ 1 min | voir la §5 |
| **Marée** | `systems/spawner.js` | environ toutes les 45 s | vague concentrée d'un seul côté |
| **Sentence d'Arceus** | `systems/judgment.js` | minute 30 | fin de run : Arceus invincible et légendaires de plus en plus forts |
| Interactifs de la carte | `systems/interact.js` | placés par `world.js` | autel, source, coffre à cadenas, pièges |

Fonctionnement de `events.js` : **un seul événement à la fois** (`cur`), choisi au hasard
parmi `['horde', 'gold', 'lost']` sauf le dernier joué. Les durées sont des constantes en
tête du fichier (`EVERY`, `DUR`, `LOST_TIME`, `THIEF_*`). Il affiche aussi une flèche au
bord de l'écran vers les cibles (`drawHud`, `edgeArrow`) et fournit des `drawables()`
triés avec les entités.

**En coop**, l'hôte décide de tout et envoie `['ev', 's'|'e', id, type]`
(`G.Events.onNet`). La météo utilise `wx`, la faille `rift`/`arena`/`aw`/`al` et Arceus `jd`.

---

## 5. Météo (`systems/weather.js`)

| Météo | Effet |
| --- | --- |
| `sun` | Feu ×1,5, Eau ×0,5 |
| `rain` | Eau ×1,5, Électrik ×1,2, Feu ×0,5 |
| `sand` | Roche, Sol et Acier ×1,3 ; les autres perdent un peu de PV |
| `snow` | Glace ×1,5 ; les autres perdent un peu de PV et ralentissent |
| `fog` | Spectre, Fée et Psy ×1,3, plus une vignette blanche |

`mult(type)` s'applique au moment des dégâts, **pour le joueur comme pour les ennemis**,
avec un fondu d'entrée et de sortie de 3 s (`level()`). Les talents « météo »
(Sécheresse, Crachin…) déclenchent leur météo au début de la run (`ability-fx.js`, `summon`).

---

## 6. Boss
- Boss « normaux » : `BOSS_SLOTS` (§3), avec l'IA, la 2ᵉ phase d'`enrage`, les soins et
  boucliers limités sur eux (`BOSS_HEAL_S`, `BOSS_SHIELD_S`). Ils lâchent un objet.
- Légendaires : **uniquement dans les failles** (`rift.js`). C'est une règle de design du
  jeu d'origine.
- Arceus et les légendaires de la Sentence (`judgment.js`).

---

## 7. Format des données

### Moves (`data/moves.js`, 103 moves)
```js
{ id: 'ember', name: 'Ascuas', type: 'fire', kind: 'projectile', /* cat, desc… */
  cd: 0.52, dmg: 18, speed: 310, count: 1, spread: 0.12, pierce: 0, life: 1.6, size: 7, burn: 1 }
```
- `kind` (implémenté dans `systems/combat.js`) : `projectile`, `melee`, `beam`, `orbit`,
  `nova`, `aura`, `buff`, `boomerang`, `chain`, `mine`, `meteor`, `turret`, `dash`,
  `trail`, `cone`, `homing`, `bounce`, `charge`, `spin`, `quake`, `vortex`, `shove`, `stun`.
- Effets : `burn: 1`, `poison: 1`, `slow: 0.45`, `stun: s`.
- **Une seule échelle d'amélioration par `kind`** (niveaux 1→5), avec des modificateurs
  multiplicatifs (`dmg`, `cd`, `radius`…) ou additifs (`count`, `pierce`).
- Moves évolués (« + »), fusions par les liens de faille (`Player.fuse`), CT (`data/tms.js`).

### Ennemis
Ils ne sont pas listés un par un : ils sont **dérivés du Pokédex** (`data/pokedex.js`)
par les `TIERS` et `defFor()` (§3).

### Cartes de niveau (`systems/levelup.js`)
- Trois cartes au choix, de 3 sortes : `new` (nouveau move, s'il reste un des 4
  emplacements), `up` (améliorer un move) et `stat`.
- `STATS = [{ id, icon, title, desc, apply: pl => …, max }]`.
- Tirage pondéré par `pickWeighted(list, n, weight)`. Les moves du « bon côté »
  (physique ou spécial) sortent 2 fois plus souvent.
- Les **relances** viennent de l'amélioration permanente `reroll`, et les **interdictions**
  de `ban`. **Il n'y a pas de notion de rareté de carte.**

### Améliorations permanentes (`data/upgrades.js`)
`{ id, icon, name, unit, max, base, grow, needs? }` ; `perks(levels)` les transforme en
modificateurs du joueur. Elles s'achètent **par Pokémon** (`save.pupg[dex]`).

### Objets (`data/items.js`)
`{ id, name, desc, on(pl), off(pl) }`. **On ne porte qu'UN objet par run.** Les objets
« réactifs » (Banda Focus, Casco Dentado…) sont testés dans le joueur avec `pl.hasItem(id)`.

### Natures et talents (déjà là, venus de la PR #236 de TheAdro7)
- `data/natures.js` : les 25 natures (+10 % sur une stat, −10 % sur une autre). La nature
  est **fixée par compte et par Pokémon** (seed = date de création + n° de Pokédex) et se
  change avec une Menthe.
- `data/abilities.js` + `data/ability-fx.js` : un talent par Pokémon (le talent caché
  1 fois sur 20). Hooks disponibles : `start`, `out`, `hit`, `inMul`, `absorb`, `dodge`,
  `hurt`, `contact`, `tick`, `kill`, `speed`, `healMul`, `cdMul`, `critMul`, `summon`.
  **Les talents sans effet dédié donnent +8 % aux moves de leur type.**

### Orbes (`systems/orbs.js`)
Consommables de la run : 4 emplacements, `foe` ou `buff`.

### Textes et traductions
- Le jeu n'existe qu'en **français et anglais** (les autres langues sont retirées
  depuis le 2026-12-02, voir `docs/LOCALIZATION.md`).
- **La clé d'un texte est la phrase en espagnol** (l'espagnol ne s'affiche plus).
  `data/lang-en.js` donne l'anglais ; `data/lang-updates.js` donne les nouveaux textes
  en français. S'il manque une traduction française, le jeu affiche l'anglais.
- `node --test tests/i18n.test.cjs` **échoue si un texte n'est pas traduit**.
- Chaque nouveauté va aussi dans `data/changelog.js` (espagnol + anglais).

---

## 8. Sauvegardes (`core/db.js`)
- Format `VERSION = 3`. `migrate()` remplit les champs manquants à partir de `newSave()`,
  puis fait les conversions v1→v2 (pity) et v2→v3 (améliorations par Pokémon).
  **Pour ajouter un champ persistant, il suffit de l'ajouter dans `newSave()`**.
  Un vrai changement de format demande de passer en `VERSION = 4` et d'ajouter une étape
  dans `migrate()`.
- Mode **local** (`localStorage`, clés `ps.accounts`, `ps.save.<compte>`, `ps.session`)
  quand `G.FIREBASE_CONFIG` est nul, quand le jeu est ouvert en `file://` ou depuis un
  domaine absent de `HOSTS`. Mode **nuage** sinon, avec fusion des sauvegardes.
- Tout ce qui ne dure qu'une run (événements, météo, POI découverts…) **n'a pas besoin
  d'être sauvegardé**.

---

## 9. Réseau : tout ce qui contacte l'extérieur (à couper dans le fork)

| Où | Quoi | Quand |
| --- | --- | --- |
| `js/core/firebase-config.js` | clés du projet Firebase **pokesurvivor-free** (celui de l'auteur) | — |
| `js/core/db.js` (`HOSTS`, `initCloud`) | SDK Firebase (gstatic) + Auth/Firestore/RTDB | servi en http(s) depuis `pokesurvivor.com`, `jpter78.github.io`, **`localhost` ou `127.0.0.1`** : **un serveur local se connecterait à SON Firebase** |
| `js/net/ranking.js` | API REST Firestore (`firestore.googleapis.com`) | en mode nuage |
| `js/net/net.js` | `TURN_API = ice.pokesurvivor.com`, signalisation par RTDB, STUN Google | coop |
| `js/ui/live-ui.js` | `raw.githubusercontent.com/JPTER78/pokesurvivor/live/live.json` | **toutes les 5 min, même en `file://`** |
| `.github/workflows/live.yml` | action planifiée toutes les 5 min (surveille SA chaîne YouTube) | si les Actions sont activées sur ton fork |
| `CNAME` | `pokesurvivor.com` | si tu actives GitHub Pages |
| `.firebaserc`, `firebase.json` | projet `pokesurvivor-free` | `firebase deploy` |
| `js/noframe.js`, balises canonical/og de `dev.html`, `sitemap.xml`, `robots.txt`, `tools/make_seo_pages.py` | redirigent ou renvoient vers `pokesurvivor.com` | — |
| `js/data/funding.js`, `.github/FUNDING.yml` | Ko-fi de l'auteur | — |
| `js/core/updater.js`, `net/social.js` | `version.json` **du même site** | sans danger |

**Ouvert en double-clic (`file://`), le jeu passe déjà en mode local.** Seul le bouton
YouTube contacte encore GitHub.

---

## 10. Points d'extension les plus propres

### Biomes
1. Remplacer la variable globale `biome` de `world.js` par une fonction
   **`biomeAt(tx, ty)`** (déterministe, calculée à partir de la seed).
2. `terrainRaw()` lit les paramètres du biome de la tuile (seuils des murs et des liquides,
   densité de décors) au lieu des constantes `13`, `0.23`, `0.27`.
3. `liquidKind()` devient `liquidKindAt(x, y)`, et `walkable()`/`liquidEffect()` le lisent
   tuile par tuile. Ces fonctions sont appelées par `pathing.js` et `player.js`.
4. `Tiles.paintChunk(cx, cy, N, at, dirtField, bi, seed)` reçoit le biome **par tuile**
   (avec un mélange à la frontière) au lieu d'un seul `bi`.
5. Météo : `BIOME_W` indexé par l'id du biome. Musique : `G.BIOME_MUSIC`.
   Apparitions : `Enemies.bagAt(t)` repondéré selon les types du biome.
6. Les arènes de faille restent à part (`setArena`), sans changement.

### Événements
- Le point d'entrée est `G.Events.update(dt, players, time)`, appelé dans `game.update`.
  Les outils sont déjà là : bannière (`Spawner.say`), son (`Audio.sfx`), anneau visuel
  (`FX.ring`), flèche au bord de l'écran (`edgeArrow`), entités dessinées (`drawables`),
  surcharge des apparitions (`bag()`), synchro coop (`onNet`).
- Avant tout nouvel événement, il faut un moteur générique dans lequel `horde`, `gold`,
  `lost` et le voleur deviennent des définitions de données.

### Points d'intérêt et terrain interactif
Ils se branchent sur la table `PROP`, l'ensemble `SPECIAL`, les seuils de `placeProps()`,
`destroyProp()` et `interact.js`. Il vaut mieux sortir tout cela dans un fichier de
données (`data/props.js`).

### Combat
- Statuts : les champs des ennemis (`burn`, `poison`, `slow`…) et les drapeaux des moves.
  Ils sont appliqués dans `combat.js` et `projectile.js`.
- Élites : la branche « élite » de `Spawner.spawnOne()`.
- Comportements : `behaviorOf()` et le `switch` de `Enemy.update`.
- Phases de boss : `enrage()` et les listes `ai.melee`/`ai.ranged`.

### Améliorations
`levelup.candidates()` et `pickWeighted()` pour la rareté des cartes ; `items.js`
(un seul emplacement) ; les hooks de `ability-fx.js`.

---

## 11. Contraintes à garder en tête
- **Coop** : tout ce qui influence la partie doit être décidé par l'hôte et envoyé aux
  invités. Sans le Firebase de l'auteur, le coop ne peut de toute façon pas se connecter
  (la signalisation passe par la RTDB).
- **Performance** : 64 ennemis au maximum, les chunks sont mis en cache, et les images de
  chunks sont pré-rendues une fois. Un biome par tuile coûte plus cher à peindre, mais une
  seule fois par chunk.
- **Durée de run** : la partie normale s'arrête à la minute 30 (Arceus). Les poids des
  événements qui montent avec le temps ont donc une plage de 0 à 30 min.
- **Ce qui n'a pas de seed** : tout ce qui utilise `Math.random()` (apparitions, loots,
  événements). Choisir une seed ne fixe que le terrain.
