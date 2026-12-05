# Carte du code

> Généré par `tools/codemap.js` (lancé par `tools/build.js`) : ne pas éditer à la main.
> Un fichier par ligne, rangés par dossier dans l'ordre de chargement de `dev.html`. Chemins relatifs à `js/`. `⚠` = gros fichier : ne jamais le lire en entier (Grep, ou Read avec `offset`/`limit`). Fonctions exportées, numéros de ligne et dépendances : `docs/API.md` (à interroger par Grep, ex. `G.Combat`).

## core
- `locales.js` 30 — idioma del jugador (antes que nada)
- `util.js` 74 G.LIFT G.U — helpers compartidos
- `i18n.js` 225 G.I18n G.T — traducción desde textos españoles
- `settings.js` 58 G.Settings — ajustes de este dispositivo
- `firebase-config.js` 8 G.FIREBASE_CONFIG — conexión con tu proyecto de Firebase
- `guard.js` 151 G.Guard — la partie ne se modifie pas depuis la console
- `db.js` 1172 G.DB — base de datos: Firebase (nube) o local
- `audio.js` 512 G.Audio — sintetizador, secuenciador y efectos de sonido
- `input.js` 59 G.Input — teclado y ratón (el táctil está en touch.js y el mando en gamepad.js)
- `touch.js` 166 G.Touch — controles táctiles
- `gamepad.js` 285 G.Pad — jugar con mando (Xbox, PlayStation, Switch...)
- `sprites.js` 287 G.Sprites — sprites estilo Mundo Misterioso (locales)
- `camera.js` 79 G.Camera — vista y transformación mundo<->pantalla
- `updater.js` 111 G.Updater — actualizaciones automáticas
- `debug-gate.js` 67 G.DebugGate — menu de test (F3) en ligne, pour les admins

## data
- `fork-config.js` 201 G.FORK — configuration du fork PokéSurvivor ISEN
- `lang-en.js` 2203⚠ — traducción al inglés
- `music.js` 172 G.MUSIC G.BIOME_MUSIC — partituras de los temas del juego
- `pokedex.js` 982⚠ G.DEX G.DEX_BY G.getPokemon — GENERADO, no editar a mano
- `sprites-meta.js` 985⚠ G.SPRITE_META — GENERADO, no editar a mano
- `moves.js` 1284⚠ G.Moves — catálogo de movimientos
- `natures.js` 38 G.NATURES G.NATURE_BY — GENERADO, no editar a mano
- `abilities.js` 1250 G.ABIL G.DEX_ABIL — GENERADO, no editar a mano
- `tms.js` 133 G.TM_MOVES G.TM_OF G.TM_PRICE — GENERADO, no editar a mano
- `types.js` 51 G.Types — tabla de tipos
- `starters.js` 155 G.STARTERS G.STARTER_BY G.baseStartOf G.startChoices … — compañeros iniciales y test de personalidad
- `enemies.js` 232 G.Enemies — Pokémon salvajes de todas las generaciones
- `upgrades.js` 108 G.Upgrades — mejoras permanentes entre runs
- `items.js` 66 G.Items — objetos equipables (uno por run)
- `shop.js` 161 G.Shop — Tienda Kecleon y Mochila
- `buddy.js` 36 G.BUDDY — le petit compagnon qui te suit (données)
- `missions.js` 97 G.MissionDefs — plantillas de misiones diarias y semanales
- `achievements.js` 94 G.AchDefs — logros, medallas y títulos
- `funding.js` 22 G.Funding — donaciones
- `changelog.js` 564⚠ G.CHANGELOG — novedades del juego
- `biomes.js` 216 G.BIOME_CFG G.DECOR_KINDS G.BIOME_DEFS G.ARENA_CFG … — les biomes de la carte (données)
- `landmarks.js` 88 G.MAP_PLUS — repères et vie de la carte (données)
- `plaza.js` 136 G.PLAZA — la Place (données)
- `village.js` 164 G.VILLAGE — le village au centre de la Place (données)
- `economy.js` 111 G.ECONOMY — tickets, gacha et casino (données)
- `promo-codes.js` 43 G.PROMO_CODES — codes promo (bouton « Code » en haut)
- `duel.js` 58 G.DUEL — Duel entre amis, de 2 à 4 (données)
- `battle-dex.js` 1681⚠ G.BATTLE_BASE G.BATTLE_MOVES G.BATTLE_LEARN G.BATTLE_TEXT — GÉNÉRÉ, ne pas éditer à la main
- `battle.js` 355 G.BATTLE — Combat au tour par tour (valeurs)
- `holdem.js` 53 G.HOLDEM — Texas Hold'em Rocket (données)
- `difficulty.js` 69 G.DIFFICULTY — niveaux de difficulté (données)
- `events.js` 189 G.EVENT_CFG G.EVENT_DEFS — petits événements de partie (données)
- `boss-patterns.js` 214 G.BOSS_PATTERNS — attaques variées des boss (données)
- `ability-fx.js` 277 G.AbilityFX — qué hace cada habilidad en el juego
- `lang-fr.js` 2015⚠ — lang-fr.js
- `lang-updates.js` 1937⚠ — Shared additions against upstream e4ba0e1 (19 October 2026)

## world
- `tiles.js` 1569⚠ G.Tiles — pixel art del mundo, pintado en código
- `village-art.js` 624 G.VillageArt — le village de la Place, en pixel art (FORK)
- `world.js` 1493⚠ G.World — arena abierta infinita con obstáculos

## entities
- `vfx.js` 1016 G.VFX — sprites pixel art de los ataques
- `fx.js` 367 G.FX — partículas, números de daño y efectos (pixel art)
- `projectile.js` 187 G.Projectiles — proyectiles y orbes
- `enemy.js` 1834⚠ G.Enemy G.EnemyMgr — Pokémon salvajes y su gestor
- `pickup.js` 224 G.Pickups — orbes de experiencia y objetos
- `player.js` 728 G.Player — el Pokémon que controlas
- `buddy.js` 216 G.Buddy — le petit compagnon qui te suit (en partie)

## systems
- `stats.js` 45 G.Stats — ataque físico / especial y defensas
- `mons.js` 125 G.Mons — naturaleza, habilidad y MT de cada Pokémon
- `combat.js` 1428⚠ G.Combat — ejecución de movimientos y colisiones
- `spawner.js` 287 G.Spawner — oleadas, jefes y shinies
- `levelup.js` 193 G.LevelUp — las tres cartas de subida de nivel
- `gacha.js` 173 G.Gacha — un banner por generación
- `interact.js` 124 G.Interact — altares, manantiales, cofres con candado y trampas
- `rift.js` 491 G.Rift — grietas y arena del legendario
- `judgment.js` 821 G.Judgment — La Sentencia de Arceus (minuto 30)
- `events.js` 364 G.Events — eventos a mitad de partida y duendes del tesoro
- `event-engine.js` 793 G.EventEngine — moteur des petits événements (FORK)
- `landmarks.js` 561 G.Landmarks — repères et vie de la carte (FORK)
- `plaza.js` 532 G.Plaza — la Place : un salon pour se retrouver (FORK)
- `village.js` 394 G.Village — le village au centre de la Place (FORK)
- `difficulty.js` 93 G.Diff — difficulté de la partie
- `weather.js` 210 G.Weather — climas (evento raro)
- `pathing.js` 124 G.Path — los enemigos rodean rocas y lagos
- `progress.js` 302 G.Progress — misiones, logros y estadísticas de cuenta
- `hazards.js` 415 G.Hazards — ataques con aviso de los enemigos
- `orbs.js` 195 G.Orbs — esferas de Mundo Misterioso (de un solo uso, en la partida)
- `duel.js` 365 G.Duel — Duel entre amis, de 2 à 4 (chacun pour soi)
- `battle.js` 1262⚠ G.Battle — Combat au tour par tour (moteur)
- `holdem.js` 415 G.Holdem — Texas Hold'em (moteur, sans dessin ni réseau)

## net
- `social.js` 741 G.Social — apodo, amigos, en línea, invitaciones y salas
- `codec.js` 138 G.NetCodec — Mensajes de la partida en binario, sin perder nada (PR #221 de aaronariasperez)
- `net.js` 438 G.Net — conexión entre los jugadores de una sala
- `coop.js` 606 G.Coop — partida cooperativa (hasta 4 jugadores)
- `ranking.js` 677 G.Ranking — tiempo aguantado y daño a Arceus

## ui
- `icons.js` 504 G.Icons — iconos pixel art (sustituyen a los emojis)
- `bag-art.js` 114 G.BagArt — objets du Sac en pixel art (FORK)
- `ui.js` 349 G.UI — utilidades comunes de la interfaz
- `minimap.js` 338 G.Minimap — petite carte en haut à droite (FORK)
- `hud.js` 720 G.HUD — interfaz dentro del canvas
- `login.js` 143 G.LoginUI — inicio: entrar, crear cuenta o invitado
- `test.js` 100 G.TestUI — test de personalidad y elección de compañero
- `menu.js` 741 G.MenuUI — menú principal, colección y mejoras
- `slots.js` 264 G.Slots — tragaperras pixel art del gacha
- `gacha-ui.js` 255 G.GachaUI — banners por generación y animación de tirada
- `casino-cards.js` 857 G.CasinoCards — Blackjack et Póker du Casino Rocket
- `rocket-casino.js` 975 G.CasinoUI — Casino Rocket (menu principal)
- `code-ui.js` 77 G.CodeUI — bouton « Code » : codes promo
- `duel-ui.js` 43 G.DuelUI — choix des attaques de duel et écran de fin
- `battle-ui.js` 1440⚠ G.BattleUI — Combat au tour par tour (écran, équipe, réseau)
- `holdem-ui.js` 868 G.HoldemUI — Texas Hold'em Rocket (écran, salle, réseau)
- `shop-ui.js` 630 G.ShopUI — Tienda Kecleon y Mochila
- `buddy-ui.js` 132 G.BuddyUI — Mejoras > Compañero
- `run-ui.js` 370 G.RunUI — cartas de nivel, pausa y fin de run
- `social-ui.js` 728 G.NickUI G.FriendsUI G.LobbyUI G.InvitePop … — apodo, amigos, sala e invitaciones
- `plaza-ui.js` 166 G.PlazaUI — l'écran de la Place (FORK)
- `village-ui.js` 186 G.VillageUI — comptoirs des boutiques du village (FORK)
- `ranking-ui.js` 180 G.RankingUI — pantalla del ranking
- `mod-ui.js` 137 G.ModUI — moderación del ranking (pantalla oculta)
- `goals-ui.js` 361 G.GoalsUI G.ProfileUI — misiones, logros y perfil
- `settings-ui.js` 233 G.SettingsUI — pantalla de Ajustes (PC y móvil)
- `layout-ui.js` 148 G.LayoutUI — colocar los botones (móvil)
- `support-ui.js` 41 G.SupportUI — "Apoyar el proyecto"
- `news-ui.js` 49 G.NewsUI — "Novedades"
- `ideas-ui.js` 204 G.IdeasUI — Boîte à idées (accueil, en bas à gauche)

## racine
- `noframe.js` 64 — el juego sólo se juega en su web
- `boot.js` 20 — lo primero que corre (antes estaba dentro del HTML)
- `game.js` 1229 G.Game G.onRescue G.onShinyCaught G.Flow — flujo del juego y bucle principal
- `main.js` 60 — arranque

## debug
- `debug.js` 179 G.Debug — menu de test (F3)
