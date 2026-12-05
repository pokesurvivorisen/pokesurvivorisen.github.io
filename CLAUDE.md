# [NOM DE MA VERSION] — fork de PokéSurvivor (JPTER78)

Fork non commercial de PokéSurvivor (licence PolyForm Noncommercial, voir `LICENSE`).
L'objectif est d'**enrichir** le jeu (carte, événements, combat, améliorations) sans le
réécrire. Architecture : `docs/ARCHITECTURE.md`. Plan et décisions : `docs/PLAN-FORK.md`.

## Règles absolues
- **Stack inchangée** : HTML/CSS/JS vanilla, Canvas 2D, pas de bundler ni de module ES.
  Le jeu doit se lancer **en double-cliquant le fichier** (`file://`), donc les données
  restent dans des `.js` (`G.XXX = …`), jamais dans des `.json` chargés par `fetch`.
- **Aucun contact avec le backend de l'auteur** : ni Firebase `pokesurvivor-free`, ni
  `*.pokesurvivor.com`, ni son dépôt GitHub. Le jeu est en local par défaut
  (`G.FORK.online = false`). Ne jamais remettre ses clés.
- **Garder** `LICENSE`, `LICENSE-NONCOMMERCIAL.md` (et sa ligne `Required Notice`),
  `CREDITS.md`, l'avertissement de non-affiliation et l'écran de crédits, avec la mention
  « Fork de PokéSurvivor par JPTER78 ». Rien de payant : ni pub, ni don obligatoire, ni service payant.
- **Les nouveautés passent par les données** (`js/data/`) et des systèmes génériques, pas
  par des cas particuliers en dur. **Chacune s'active ou se désactive** dans
  `js/data/fork-config.js` (`G.FORK.features`).
- **Toutes les valeurs d'équilibrage** (dégâts, probabilités, durées) sont dans `js/data/`, commentées.
- **Ne jamais casser une sauvegarde** : un champ nouveau va dans `newSave()` (`core/db.js`),
  que `migrate()` complète. Un vrai changement de format demande `VERSION + 1` et une
  étape dans `migrate()`.
- Si une demande entre en conflit avec une mécanique existante : le signaler et proposer
  une alternative, sans rien casser.

## Économiser le contexte
- **Pour s'orienter, lire `docs/CODEMAP.md`** (un fichier par ligne : rôle, modules `G.X`, taille)
  au lieu de parcourir `js/`. Fonctions exportées avec leur ligne, dépendances (`→`) et
  appelants (`←`) : `docs/API.md`, **seulement avec Grep** (`### G.Combat ` avec `-A 8`). Les deux sont
  générés par `tools/codemap.js` (appelé par `tools/build.js`).
- Fichiers `⚠` dans CODEMAP (plus de 1 500 lignes) : jamais en entier. Grep d'abord, puis Read
  avec `offset`/`limit` autour de la ligne trouvée.
- **Textes traduits** : `node tools/i18n_add.js "espagnol" "français" "anglais"` (ou `--file
  lignes.json`, `--check "espagnol"`), depuis WSL. Ne pas ouvrir `lang-en.js` ni `lang-updates.js`.
- `changelog.js` : la date la plus récente est en haut ; ne lire que les ~20 premières lignes.
- **Impact d'un changement** (qui appelle quoi, à travers les `G.X.f()`) : graphe graphify local,
  sans coût. `wsl -d Ubuntu -e bash -lc "cd ~/mon-pokesurvivor && graphify <cmd>"` avec
  `explain "js/systems/combat.js::resolve()"` (liens + son `ID`), `affected <ID> --depth 2`
  (ex. `js_systems_combat_resolve`), `path "A" "B"`, `query "<mots du code>" --budget 800`.
  Reconstruire : `tools/graph.sh` (fait tout seul après chaque commit si `tools/graph.sh --hook`).
  Ne pas lancer le skill `/graphify` (extraction par LLM, coûteuse).
- Les fichiers générés (`index.html`, `js/app.min.js`, `js/lang/`, pages SEO) sont exclus des
  recherches (`.ignore`) et bloqués en lecture (`.claude/settings.json`).

## Où ajouter quoi
| Nouveauté | Fichier(s) |
| --- | --- |
| Interrupteurs des nouveautés | `js/data/fork-config.js` |
| Biome | `js/data/biomes.js` (palette, liquide, terrain, apparitions, météo, musique) |
| Décor d'un biome | `js/data/biomes.js` (`decor` cuit dans le sol, `cover` = décors hauts, `G.DECOR_KINDS`) ; dessin : `world/tiles.js` (`DECOR`, `PAINT`) ; collision : `PROP` dans `world/world.js` |
| Arène de faille (taille, décor) | `js/data/biomes.js` (`G.ARENA_CFG`) ; terrain et palette : `ARENA_THEMES` dans `world/tiles.js` |
| Tickets, chances du gacha, casino | `js/data/economy.js` (Casino Rocket : valeurs de l'original, chaque jeu rend < 90 % en moyenne ; code repris d'un port MIT, voir `LICENSE-THIRD-PARTY.md`) |
| Duel 1 contre 1 (valeurs) | `js/data/duel.js` (logique : `js/systems/duel.js`, choix des attaques : `js/ui/duel-ui.js`) |
| Combat au tour par tour (valeurs, Sac, talents `abilityFx`, objets tenus `held`, météo, attaques en plus `extra`, bot, récompenses) | `js/data/battle.js` ; stats de base et vraies valeurs des attaques : `js/data/battle-dex.js` (généré par `tools/fetch_battle.py`) ; moteur : `js/systems/battle.js` ; écran, équipe et réseau : `js/ui/battle-ui.js` |
| Texas Hold'em (tables, blindes, bots par nombre de joueurs, caractère des bots, commission, rythme) | `js/data/holdem.js` ; moteur (règles, pots annexes, valeur des mains, bots) : `js/systems/holdem.js` ; table, salle et réseau : `js/ui/holdem-ui.js` (cartes et jetons : `G.CasinoCards.art`) ; jetons posés sur la table : `save.holdem` |
| Point d'intérêt, décor interactif | code actuel : `systems/interact.js` (+ `PROP` dans `world/world.js`) ; données : `js/data/poi.js` / `js/data/props.js`, **à créer** (prévus dans `docs/PLAN-FORK.md`) |
| Repère de la carte (donjon, ruines, nid, marchand, tunnel), gardien de région, piège de biome, météo locale, brouillard | `js/data/landmarks.js` (`G.MAP_PLUS`) ; code : `systems/landmarks.js` ; interrupteurs : `G.FORK.features.mapPlus` |
| La Place (salon libre avec chat) | `js/data/plaza.js` (`G.PLAZA`) ; code : `systems/plaza.js`, écran : `ui/plaza-ui.js` ; règles : `plaza` dans `database.rules.json` (à republier dans la console Firebase) |
| Village au centre de la Place (bâtiments, rues, intérieurs, marchands, stocks, boissons, cadeau du Centre Pokémon) | `js/data/village.js` (`G.VILLAGE`) ; code : `systems/village.js` (portes, pièces via `G.World.setRooms`, achats) ; dessins : `world/village-art.js` (ajoutés à `PAINT` par `G.Tiles.extend`) ; comptoirs : `ui/village-ui.js` ; emprise et collisions : `PROP` (`foot`) dans `world/world.js` ; interrupteur : `G.FORK.features.village` |
| Arène programmée (Éthernatos...) | `js/data/biomes.js` (`G.ARENA_EVENTS`) ; code : `systems/rift.js` |
| Événement | `js/data/events.js` (moteur : `systems/event-engine.js`, une `mech` existante ou une entrée de plus dans `MECH`) |
| Attaque de boss | `js/data/boss-patterns.js` (code : `patStart`/`patTick` dans `entities/enemy.js` ; alerte au sol : `systems/hazards.js`, à envoyer dans `'hz'`) |
| Move | `js/data/moves.js` (un nouveau `kind` = son code dans `systems/combat.js`) |
| Statut | `js/data/status.js` (+ `systems/status.js`), **à créer** (prévus dans `docs/PLAN-FORK.md`) |
| Affixe d'élite | `js/data/affixes.js`, **à créer** (prévu dans `docs/PLAN-FORK.md`) |
| Objet | `js/data/items.js` (`on`/`off`) |
| Carte de niveau | `systems/levelup.js` (`STATS`, `candidates`) |
| Talent | `js/data/ability-fx.js` (hooks décrits en tête du fichier) |
| Amélioration permanente | `js/data/upgrades.js` |
| Texte affiché | le jeu n'existe qu'en **français et anglais** ; clé = phrase en espagnol (l'espagnol ne s'affiche plus) ; anglais dans `js/data/lang-en.js`, français dans `js/data/lang-updates.js` (`[espagnol, français]`), les deux ajoutés par `tools/i18n_add.js` ; voir `docs/LOCALIZATION.md` |
| Nouveauté pour les joueurs | `js/data/changelog.js` (date du jour, `new`/`chg`/`fix`, espagnol + anglais) |
| Boîte à idées (bouton en bas à gauche de l'accueil ; lecture pour les admins) | limites : `G.FORK.features.ideas` (`js/data/fork-config.js`) **et** `ideas` / `ideasRate` dans `database.rules.json` (à republier dans la console Firebase) ; code : `js/ui/ideas-ui.js` |
| Garde anti-triche | `js/core/guard.js` (`G.FORK.features.guard`) : `G.DB.save` est une vue gardée, toute écriture doit venir d'un fichier sous `js/` ; un essai sous Node doit charger les scripts avec leur chemin absolu et lancer le jeu depuis un `setTimeout` |

**Un nouveau fichier JS** doit être ajouté dans `dev.html`, entre `<!-- scripts:begin -->`
et `<!-- scripts:end -->`, **au bon endroit dans l'ordre** (les données avant les systèmes
qui les lisent). Si le jeu ne peut pas fonctionner sans lui, l'ajouter aussi à `NEED`
dans `js/main.js`. Le menu debug (`js/debug/`) se charge **en dehors** de ce bloc pour ne
jamais être inclus dans la version publiée ; en ligne, `js/core/debug-gate.js` le charge
sur F3 seulement pour un compte admin (`admins/{uid}` dans la Realtime Database).

## Conventions de code
- Un module par fichier : `G.Nom = (() => { … return { … }; })();`. Imiter le style
  voisin (noms courts, commentaires en tête de fichier qui expliquent le « pourquoi »).
- Les nouveaux fichiers sont commentés en français ; on ne traduit pas les commentaires
  espagnols existants.
- Coop : ce qui change la partie est décidé par l'hôte (`!G.Coop.active || G.Coop.isHost`)
  et envoyé aux invités, comme le font `events.js` et `weather.js`.
- `dev.html` est la source ; **`index.html`, `js/app.min.js`, `version.json` et
  `js/lang/*.js` sont générés** : ne jamais les éditer à la main.
- Ne pas retirer `js/core/updater.js` ni l'écriture de `version.json` dans `tools/build.js`.

## Tester
- **Pendant le développement** : ouvrir `dev.html` en double-clic. La console (F12) doit
  rester sans erreur. Menu debug : **F3** (étape 2).
- Ne pas servir le jeu sur `localhost` tant que l'étape 0 (coupure du backend) n'est pas
  faite : `db.js` s'y connecterait au Firebase de l'auteur.
- **Build et tests, dans WSL** (Node n'est pas installé côté Windows, et git y refuse le
  dossier `\\wsl.localhost`) :
  ```
  wsl -d Ubuntu -e bash -lc "cd ~/mon-pokesurvivor && node tools/build.js && node tools/export_data.js && python3 tools/make_seo_pages.py"
  wsl -d Ubuntu -e bash -lc "cd ~/mon-pokesurvivor && node --test tests/"
  ```
  Ensuite, ouvrir `index.html` en double-clic pour vérifier la version générée.
- **Coop et duel sans Firebase** : deux pages du jeu reliées à la main avec
  `G.Net.loopback(uid, hôte, [autres], (to, msg) => …)` et `G.Net.inject(from, msg)`, puis
  `G.Game.startRun(cfg)` dans chaque page (cfg comme le message `start` de la salle, avec
  `mode: 'duel'` et `arena` pour un duel). Hébergement et Firebase : `docs/HEBERGEMENT.md`.

## Git
- Une étape = une branche (`fork/<n>-<sujet>`) et des commits clairs. Lancer git **depuis WSL**.
- Messages de commit sans « Co-Authored-By » ni aucune signature d'IA (règle reprise du dépôt d'origine).
- `git push` seulement quand le propriétaire du fork le demande. `origin` = pokesurvivorisen/pokesurvivorisen.github.io (site https://pokesurvivorisen.github.io/) ;
  `upstream` = PTMinh96/pokesurvivor (le code d'origine est celui de JPTER78/pokesurvivor).
