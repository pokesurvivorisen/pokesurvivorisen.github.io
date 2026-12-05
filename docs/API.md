# API des modules

> Généré par `tools/codemap.js` (lancé par `tools/build.js`) : ne pas éditer à la main.
> Un titre `### G.Nom` par module, puis : `fn` fonctions exportées avec leur ligne (`nom:ligne`), `→` modules qu'il utilise, `←` fichiers qui l'utilisent. Lignes courtes (Grep masque les longues) : Grep `### G.Nom ` avec `-A 8`, pas de lecture en entier.

### G.LIFT — core/util.js
- ← entities/projectile.js entities/enemy.js entities/player.js systems/combat.js systems/hazards.js game.js

### G.U — core/util.js
- ← 58 fichiers

### G.FORK — data/fork-config.js
- → ARENA_CFG ARENA_EVENTS InvitePop Settings
- ← 49 fichiers

### G.I18n — core/i18n.js
- fn choices lang locale add:52 t:104 f:153 has:221 set:214 startDom:184 walk:175 rawCanvas:203
- ← 41 fichiers

### G.T — core/i18n.js
- ← 31 fichiers

### G.Settings — core/settings.js
- fn get:33 set:34 sample:37 DEF:22 on all fx autoLevel:29 touch
- ← data/fork-config.js core/touch.js core/gamepad.js core/camera.js world/world.js entities/fx.js entities/enemy.js entities/player.js systems/weather.js ui/shop-ui.js ui/village-ui.js ui/settings-ui.js ui/layout-ui.js game.js

### G.MUSIC — data/music.js
- ← core/audio.js

### G.BIOME_MUSIC — data/music.js
- ← game.js

### G.DEX — data/pokedex.js
- ← data/starters.js data/enemies.js data/achievements.js entities/player.js systems/gacha.js systems/rift.js systems/judgment.js systems/events.js systems/landmarks.js systems/plaza.js systems/battle.js ui/menu.js ui/gacha-ui.js ui/plaza-ui.js ui/ranking-ui.js

### G.DEX_BY — data/pokedex.js
- ← 35 fichiers

### G.getPokemon — data/pokedex.js

### G.SPRITE_META — data/sprites-meta.js
- ← 16 fichiers

### G.FIREBASE_CONFIG — core/firebase-config.js
- → FORK
- ← core/db.js net/ranking.js ui/menu.js ui/social-ui.js

### G.Guard — core/guard.js
- → DB FORK T UI
- ← core/db.js

### G.DB — core/db.js
- fn ready:935 register:949 login:964 loginWithGoogle:975 playAsGuest:991 logout:1028 commit:1003 deleteAccount:1074 flush:811 saveNow:868 owns:1110 grant:1115 ownsShiny:1120 grantShiny:1139 merge:389 setName:985 upgradesOf:1132 isFav:1123 setFav:1124 onSync onLeave fb online nameAccount:1043
- fn hasGoogle:1052 linkGoogle:1056 mode:35 localReason:36 onPulled syncState:632 user:37 guest:39 save:40 loggedIn storageOk:41 START_COINS:31
- → DEX_BY FIREBASE_CONFIG FORK Game Guard Items Moves NATURE_BY Shop UI Upgrades
- ← 39 fichiers

### G.Audio — core/audio.js
- fn music:324 sfx:456 setVolume:78 toggleMute:79 unlock:60 debugMeter:470 debugStream:495 canPlay settings:15 running track
- → MUSIC U
- ← 42 fichiers

### G.Input — core/input.js
- fn axis held tap virtual mouse mouseMovedAt mouseWorld endFrame
- → Camera Pad Touch U
- ← core/gamepad.js entities/player.js systems/plaza.js ui/hud.js ui/plaza-ui.js game.js

### G.Touch — core/touch.js
- fn init:32 vector:107 draw:139 drawStick:147 clearButtons:135 addButton:136 reset:104 safeArea:118 resetSafe:132 spot:22 stickBase:26 R:18 STICK_DEF:23 active:15 stick
- → Game Settings
- ← core/input.js entities/player.js systems/judgment.js systems/village.js systems/orbs.js ui/minimap.js ui/hud.js ui/run-ui.js ui/plaza-ui.js ui/layout-ui.js game.js

### G.Pad — core/gamepad.js
- fn poll:218 rumble:265 vector aim aimAt name
- → Game Input Settings UI
- ← core/input.js entities/player.js systems/orbs.js ui/hud.js ui/settings-ui.js game.js

### G.Sprites — core/sprites.js
- fn PX:14 meta:17 hasShiny:47 hovers:20 white:29 animMeta:63 sheet:85 preload:112 dirFromAngle:125 bodyRadius:130 bodyHeight:157 playerScale:148 playerRadius:154 drawShadow:163 Animator ANIMS:109 sheetCount
- → SPRITE_META U
- ← 28 fichiers

### G.Camera — core/camera.js
- → Settings U
- ← 28 fichiers

### G.Moves — data/moves.js
- fn ALL:240 BY_ID:1060 POOL:1029 poolFor:1072 sigFor:1079 instance:1087 levelUp:1108 nextUpText:1116 startFor:1128 EVO:1144 NEED_NAME:1140 evoInfo:1264 evolve:1272 isSig:1081 SIG:1032
- → FORK Icons Mons Stats
- ← 19 fichiers

### G.NATURES — data/natures.js
- → Mons
- ← systems/mons.js systems/battle.js ui/menu.js

### G.NATURE_BY — data/natures.js
- ← core/db.js systems/mons.js systems/battle.js ui/menu.js

### G.ABIL — data/abilities.js
- → Mons
- ← data/battle.js systems/mons.js

### G.DEX_ABIL — data/abilities.js
- ← systems/mons.js systems/battle.js

### G.TM_MOVES — data/tms.js
- ← data/shop.js systems/village.js

### G.TM_OF — data/tms.js
- ← systems/mons.js

### G.TM_PRICE — data/tms.js
- ← data/shop.js

### G.Types — data/types.js
- fn CHART:14 mult:38 label:47
- → U
- ← entities/player.js data/ability-fx.js systems/combat.js systems/battle.js

### G.STARTERS — data/starters.js
- ← ui/test.js

### G.STARTER_BY — data/starters.js

### G.baseStartOf — data/starters.js
- ← net/coop.js ui/menu.js

### G.startChoices — data/starters.js
- ← ui/menu.js

### G.startMoveOf — data/starters.js
- ← data/upgrades.js systems/duel.js ui/menu.js game.js

### G.startMove2Of — data/starters.js
- ← data/upgrades.js ui/menu.js game.js

### G.TRAIT_TEXT — data/starters.js
- ← ui/test.js

### G.PERSONALITY_TEST — data/starters.js
- ← ui/test.js

### G.personalityResult — data/starters.js
- fn trait:145 dex
- → DB DEX DEX_BY Moves U
- ← ui/test.js

### G.Enemies — data/enemies.js
- fn TIERS:34 BOSS_SLOTS:44 rollRun:145 scale:176 bossScale:184 bagAt:203 upcomingDex:218 candidates:115 hordeTypes:191 hordeDefs:196 BOSSES cast:141
- → DEX Events SPRITE_META U
- ← entities/enemy.js systems/spawner.js systems/rift.js systems/events.js systems/event-engine.js systems/landmarks.js debug/debug.js

### G.Upgrades — data/upgrades.js
- fn LIST:5 BY:41 VIEW_STEP:48 cost:50 perks:57 viewOf:90 setView:97 fmtView:104
- → DB I18n Player startMove2Of startMoveOf
- ← core/db.js entities/buddy.js systems/plaza.js ui/menu.js ui/run-ui.js game.js

### G.Items — data/items.js
- fn LIST:15 BY:52 roll:58 icon:55
- → U
- ← 17 fichiers

### G.Shop — data/shop.js
- fn ITEMS:14 ORDER:22 count:78 take:79 tmCount:85 takeTm:86 dailyTms:107 tmPrice:118 buy:123 today:96 rng:101 TICKETS:27 TICKET_ORDER:32 PERM_PRICE:39 permOf:46 startItemsOf:41 setStart:53 clearStart:62 permOwned:72
- → DB DEX_BY Items Mons TM_MOVES TM_PRICE
- ← core/db.js systems/mons.js systems/village.js ui/menu.js ui/gacha-ui.js ui/shop-ui.js ui/village-ui.js game.js

### G.BUDDY — data/buddy.js
- → FORK
- ← entities/buddy.js systems/plaza.js ui/buddy-ui.js

### G.MissionDefs — data/missions.js
- fn daily:22 weekly:45 permanent:71 permRewards:62 BY:92
- → FORK Progress U
- ← systems/progress.js ui/goals-ui.js

### G.AchDefs — data/achievements.js
- fn CATS:16 LIST:19 BY:89
- → DEX DEX_BY Moves SPRITE_META
- ← systems/progress.js net/social.js ui/goals-ui.js

### G.Funding — data/funding.js
- → FORK
- ← ui/run-ui.js ui/support-ui.js

### G.CHANGELOG — data/changelog.js
- ← ui/news-ui.js

### G.BIOME_CFG — data/biomes.js
- → FORK Tiles
- ← world/world.js systems/landmarks.js

### G.DECOR_KINDS — data/biomes.js
- ← data/plaza.js world/world.js

### G.BIOME_DEFS — data/biomes.js
- ← world/tiles.js

### G.ARENA_CFG — data/biomes.js
- ← data/fork-config.js data/lang-en.js data/plaza.js world/world.js systems/rift.js

### G.ARENA_EVENTS — data/biomes.js
- ← data/fork-config.js data/lang-en.js data/boss-patterns.js entities/enemy.js systems/rift.js debug/debug.js data/lang-updates.js

### G.MAP_PLUS — data/landmarks.js
- → FORK
- ← world/world.js systems/landmarks.js systems/weather.js ui/minimap.js

### G.PLAZA — data/plaza.js
- → ARENA_CFG DECOR_KINDS FORK
- ← systems/plaza.js systems/village.js ui/minimap.js

### G.VILLAGE — data/village.js
- → FORK
- ← systems/village.js ui/village-ui.js

### G.ECONOMY — data/economy.js
- ← data/promo-codes.js world/world.js entities/enemy.js entities/pickup.js systems/gacha.js systems/events.js ui/gacha-ui.js ui/casino-cards.js ui/rocket-casino.js ui/code-ui.js game.js

### G.PROMO_CODES — data/promo-codes.js
- → ECONOMY
- ← ui/code-ui.js

### G.DUEL — data/duel.js
- ← systems/duel.js ui/duel-ui.js ui/social-ui.js game.js

### G.BATTLE_BASE — data/battle-dex.js
- → BATTLE
- ← systems/battle.js ui/battle-ui.js

### G.BATTLE_MOVES — data/battle-dex.js
- ← data/battle.js systems/battle.js

### G.BATTLE_LEARN — data/battle-dex.js
- ← data/battle.js systems/battle.js

### G.BATTLE_TEXT — data/battle-dex.js
- ← data/battle.js ui/battle-ui.js

### G.BATTLE — data/battle.js
- → ABIL BATTLE_LEARN BATTLE_MOVES BATTLE_TEXT Icons
- ← data/battle-dex.js systems/battle.js ui/battle-ui.js

### G.HOLDEM — data/holdem.js
- → FORK
- ← systems/holdem.js ui/holdem-ui.js

### G.DIFFICULTY — data/difficulty.js
- → FORK
- ← systems/spawner.js systems/rift.js systems/difficulty.js net/ranking.js ui/ranking-ui.js ui/mod-ui.js game.js

### G.EVENT_CFG — data/events.js
- → FORK
- ← systems/events.js systems/event-engine.js

### G.EVENT_DEFS — data/events.js
- ← systems/event-engine.js debug/debug.js

### G.BOSS_PATTERNS — data/boss-patterns.js
- → ARENA_EVENTS FORK
- ← entities/enemy.js systems/judgment.js systems/hazards.js debug/debug.js

### G.Tiles — world/tiles.js
- fn T:10 BIOMES:15 NORMAL:18 ARENA:19 ROTATION:21 ARENA_THEMES:33 ARENA_TYPES:103 paintChunk:239 paintSteps propSprite:604 clearProps:1554 warmTasks:579 eggKind:1558 extend:1561 art DECOR_KINDS arenaBiome:128
- → BIOME_DEFS Sprites U
- ← data/biomes.js world/village-art.js world/world.js entities/enemy.js systems/spawner.js systems/rift.js systems/judgment.js systems/event-engine.js systems/landmarks.js systems/plaza.js systems/weather.js systems/duel.js ui/minimap.js game.js debug/debug.js

### G.VillageArt — world/village-art.js
- fn room:586 ICON:156 ROOFS:36
- → Sprites Tiles
- ← systems/village.js

### G.World — world/world.js
- fn TS:32 CW:33 reset:1377 setBiome:1397 rotationBiome:1409 biomeName:1414 liquidKind:843 liquidEffect:859 walkable:872 spatial:42 kindAt:839 isWall:840 isLiquid:841 isFree:881 collide:972 projectileBlock:1013 propsInCircle:931 propsForCircle:893 nearestBreakable:958 damageProp:1025 breakAt:1035
- fn specialsNear:938 update:1288 terrainAt:326 tileBiome:146 propsInTiles:951 breakProp setArena setRooms arena:43 drawGround:1167 drawLiquid:1182 visibleProps:1214 drawProp:1227 drawVignette:1418 biome current:1286 biomeAt findBiome seed:37 cellAt cellCenter cellBiome:91
- → ARENA_CFG Audio BIOME_CFG Camera Coop DECOR_KINDS ECONOMY FORK FX Game Interact Items MAP_PLUS Orbs Pickups Progress Settings Sprites Tiles U
- ← 21 fichiers

### G.VFX — entities/vfx.js
- fn PAL:15 SHAPES:100 draw:698 sprite:675 forMove:996 forType:1005 isDir:724 spins:725 frames:726
- → Sprites U
- ← entities/fx.js entities/projectile.js entities/enemy.js entities/buddy.js systems/combat.js systems/hazards.js net/coop.js

### G.FX — entities/fx.js
- fn clear:31 px:38 burst:45 spark:53 sp:63 twinkle:71 trail:77 dmgText:95 ring:105 slash:111 beam:137 update:147 draw:303 count
- → Camera Icons Settings Sprites U VFX
- ← 23 fichiers

### G.Projectiles — entities/projectile.js
- fn clear:15 all:16 spawn:19 spawnOrb:33 clearOrbs:40 update:49 remove:127 draw:132 nearest:113 count
- → Camera Duel EnemyMgr FX Game Judgment LIFT U VFX
- ← entities/enemy.js entities/player.js entities/buddy.js systems/combat.js systems/rift.js systems/judgment.js systems/plaza.js net/coop.js systems/duel.js game.js

### G.Enemy — entities/enemy.js
- → ARENA_EVENTS Audio BOSS_PATTERNS Camera Combat Coop DEX_BY Diff Duel ECONOMY Enemies Events FORK FX Game Hazards Icons Items Judgment LIFT Path Pickups Progress Projectiles Rift Settings Spawner Sprites Stats Tiles U VFX Weather World onShinyCaught
- ← systems/spawner.js systems/rift.js systems/judgment.js systems/events.js systems/landmarks.js systems/duel.js

### G.EnemyMgr — entities/enemy.js
- ← 21 fichiers

### G.Pickups — entities/pickup.js
- fn clear:36 all:37 dropXp:78 drop:108 update:125 draw:164 addRemote:61 removeId:68 pullAll:75 KIND:15 count
- → Camera Coop ECONOMY Icons Items Orbs U
- ← world/world.js entities/enemy.js data/ability-fx.js systems/rift.js systems/judgment.js systems/events.js systems/event-engine.js systems/landmarks.js systems/plaza.js net/coop.js game.js

### G.Player — entities/player.js
- → AbilityFX Audio Camera Coop DEX EnemyMgr FORK FX Game I18n Input Items Judgment LIFT Moves Pad Projectiles Settings Sprites Stats Touch Types U Weather World
- ← data/upgrades.js net/coop.js ui/hud.js game.js

### G.Buddy — entities/buddy.js
- fn reset:55 update:147 drawable:203 mateDrawables:208 lv:22 cfgOf:20 dexFor:31 shinyFor:25 baseStats:40 active
- → BUDDY Coop DB DEX_BY EnemyMgr FORK FX Moves Projectiles SPRITE_META Sprites U Upgrades VFX
- ← systems/plaza.js net/social.js ui/buddy-ui.js game.js

### G.Stats — systems/stats.js
- fn NAME:18 taken sideOf fit
- → Moves U
- ← data/moves.js entities/enemy.js entities/player.js systems/combat.js systems/levelup.js ui/menu.js ui/shop-ui.js ui/run-ui.js

### G.Mons — systems/mons.js
- fn name:26 natureOf:45 setNature:49 rolledNature:43 monFor:60 abilityOf:82 abilityChoices:89 setAbility:93 abilityName:99 slots:74 taught:104 learnable:111 canLearn:112 teach:114 natural:109
- → ABIL DB DEX_ABIL DEX_BY I18n Moves NATURES NATURE_BY Shop TM_OF
- ← data/moves.js data/natures.js data/abilities.js data/shop.js systems/village.js systems/duel.js systems/battle.js ui/menu.js ui/gacha-ui.js ui/battle-ui.js ui/shop-ui.js ui/village-ui.js game.js

### G.AbilityFX — data/ability-fx.js
- fn FX:53 of:264
- → Audio Camera EnemyMgr FX Pickups Types U Weather
- ← entities/player.js ui/menu.js

### G.Combat — systems/combat.js
- fn tick:21 resolve:1278 ghostCast:1195 ghostOrbit:1209 updateFields:986 drawGroundFields:1045 drawAirFields:1137 clearFields:1156 nearestDecoy:693 fieldCount
- → Audio Camera Coop Duel EnemyMgr FX Game Judgment LIFT Moves Projectiles Sprites Stats Types U VFX Weather World
- ← entities/enemy.js systems/rift.js systems/judgment.js systems/plaza.js net/coop.js systems/duel.js game.js

### G.Spawner — systems/spawner.js
- fn reset:29 update:174 ahead:225 burst:216 tickBanner:246 banner:243 say:238 rate:53 SHINY_RATE:25 CAP:17 spawnAt:252 ref:265 debugForceShiny debugBoss debugElite
- → Audio Camera Coop DEX_BY DIFFICULTY Diff Enemies Enemy EnemyMgr Events FORK Game Judgment Rift Sprites Tiles U World
- ← entities/enemy.js systems/interact.js systems/rift.js systems/judgment.js systems/events.js systems/event-engine.js systems/landmarks.js systems/difficulty.js systems/weather.js systems/orbs.js net/coop.js systems/duel.js ui/hud.js game.js debug/debug.js

### G.LevelUp — systems/levelup.js
- fn offer:169 STATS:9
- → Audio FORK FX I18n Moves Progress Stats T U
- ← ui/run-ui.js game.js

### G.Gacha — systems/gacha.js
- fn debugForceShiny costOf:25 RATES:35 PITY_5:36 SHINY_RATE:37 SHINY_RATE_IRIS:39 SHINY_CHARM:38 irisCount:84 REFUND:40 RARITY_NAME:43 RARITY_COLOR:44 BANNERS:46 pool:61 featured:97 pull:108 dexOf:75 hasIris:81 shinyRate:86
- → DEX ECONOMY SPRITE_META Sprites U
- ← ui/icons.js ui/menu.js ui/slots.js ui/gacha-ui.js ui/shop-ui.js game.js

### G.Interact — systems/interact.js
- fn update:29 trapEffect:87 POWERS:19 CHEST_TIME:17
- → Audio Camera Coop EnemyMgr FX Game Spawner U World
- ← world/world.js systems/duel.js game.js

### G.Rift — systems/rift.js
- fn reset:42 abort:48 update:118 drawable:441 onEvent:464 leftBehind:112 enterRequest rift:35 arena:36 inArena timeLeft debugSpecial startCustom:78 legendDef:258 arenaDrawables:413 debugOpen debugArena debugNextType
- → ARENA_CFG ARENA_EVENTS Audio Camera Combat Coop DB DEX DEX_BY DIFFICULTY Enemies Enemy EnemyMgr FORK FX Game Hazards Items Judgment Orbs Pickups Progress Projectiles SPRITE_META Spawner Sprites Tiles U Weather World
- ← entities/enemy.js systems/spawner.js systems/judgment.js systems/events.js systems/event-engine.js systems/landmarks.js systems/weather.js systems/progress.js systems/hazards.js net/coop.js ui/minimap.js ui/hud.js game.js debug/debug.js

### G.Judgment — systems/judgment.js
- fn AT:34 reset:88 noteDmg:96 hitArceus:229 dress:222 dmgK:55 update:288 cineTick:255 skip:141 bossDown:486 drawable:491 drawAir:541 drawOverlay:571 onEvent:785 netState:792 netApply:797 active capSpd:49 shielded cinematic music summary debug debugStart debugNoBosses
- → Audio BOSS_PATTERNS Camera Combat Coop DB DEX DEX_BY Enemy EnemyMgr Events FX Game Hazards I18n Items Pickups Progress Projectiles Rift SPRITE_META Spawner Sprites Tiles Touch U Weather World
- ← entities/projectile.js entities/enemy.js entities/player.js systems/combat.js systems/spawner.js systems/rift.js systems/events.js systems/event-engine.js systems/landmarks.js systems/weather.js systems/progress.js systems/hazards.js net/coop.js game.js debug/debug.js

### G.Events — systems/events.js
- fn reset:29 update:37 bag:102 onNet:237 drawables:256 drawHud:304 edgeArrow:327 delay golden current debugStart debugThief _dbg
- → Audio Camera Coop DEX DEX_BY ECONOMY EVENT_CFG Enemies Enemy EnemyMgr EventEngine FX Game Icons Judgment Pickups Rift SPRITE_META Spawner Sprites U World onRescue
- ← data/enemies.js entities/enemy.js systems/spawner.js systems/judgment.js systems/event-engine.js net/coop.js ui/hud.js game.js debug/debug.js

### G.EventEngine — systems/event-engine.js
- fn reset:39 update:77 onNet:576 onGuest:603 drawables:610 drawWorld:706 drawScreen:728 drawHud:743 busy startAt current debugStart debugEnd _dbg
- → Audio Camera Coop DEX_BY Duel EVENT_CFG EVENT_DEFS Enemies EnemyMgr Events FORK FX Game HUD Hazards I18n Icons Items Judgment Net Orbs Pickups Rift SPRITE_META Spawner Sprites T Tiles U UI World onRescue
- ← systems/events.js systems/landmarks.js net/coop.js ui/hud.js game.js debug/debug.js

### G.Landmarks — systems/landmarks.js
- fn reset:42 update:159 drawables:509 markers:529 isSeen:385 onNet:393 onGuest:211 debugGo:539 prepareAt debugGuardian
- → Audio BIOME_CFG Camera Coop DEX DEX_BY Duel Enemies Enemy EnemyMgr EventEngine FORK FX Game Hazards Items Judgment MAP_PLUS Orbs Pickups Rift SPRITE_META Spawner Sprites Tiles U World
- ← net/coop.js ui/minimap.js game.js debug/debug.js

### G.Plaza — systems/plaza.js
- fn enter:158 leave:230 update:349 drawables:453 drawLabels:470 say:311 show:341 pick:517 clearChat:323 mapList:527 active me:19 count
- → Audio BUDDY Buddy Camera Combat DB DEX DEX_BY EnemyMgr FORK FX Game HUD Hazards I18n Input MenuUI Minimap PLAZA Pickups PlazaUI Projectiles SPRITE_META Social Sprites T Tiles U UI Upgrades Village Weather World
- ← ui/menu.js ui/social-ui.js ui/plaza-ui.js ui/village-ui.js ui/ideas-ui.js core/debug-gate.js game.js

### G.Village — systems/village.js
- fn decor:36 enter:52 leave:101 update:123 interact:204 pick:215 stock:251 buy:268 heal:286 claimGift:294 giftReady:292 speedMul:305 nameOf:108 drawUnder:310 drawables:324 drawLabels:346 drawScreen:384 inside:31 near drink on:22
- → Audio Camera DB DEX_BY FORK FX HUD I18n Items Mons PLAZA SPRITE_META Shop Sprites T TM_MOVES Touch U VILLAGE VillageArt VillageUI World
- ← systems/plaza.js ui/plaza-ui.js ui/village-ui.js game.js

### G.Diff — systems/difficulty.js
- fn begin:30 tick:33 select:22 selected:18 renderMenu:47 drawHud:67 isUnlocked:16 nameOf:15 current mul reward hpMul dmgMul xpMul mulsFor
- → Audio DB DIFFICULTY Duel I18n Spawner UI
- ← entities/enemy.js systems/spawner.js ui/social-ui.js ui/ranking-ui.js ui/mod-ui.js game.js

### G.Weather — systems/weather.js
- fn KINDS:18 reset:44 update:112 draw:158 mult:49 speedFor:67 hurts:61 onEvent:153 current vignette force clear debugStart
- → Audio Coop EnemyMgr FORK FX Judgment MAP_PLUS Rift Settings Spawner Tiles U World
- ← entities/enemy.js entities/player.js data/ability-fx.js systems/combat.js systems/rift.js systems/judgment.js systems/plaza.js net/coop.js ui/minimap.js ui/hud.js game.js debug/debug.js

### G.Path — systems/pathing.js
- fn update:59 dirFor:71 clear:120
- → Sprites U World
- ← entities/enemy.js game.js

### G.Progress — systems/progress.js
- fn ensure:53 event:195 kill:237 claim:146 reroll:158 perm:76 claimPerm:106 checkAch:247 titles:262 pending:268 text:127 done:128 rewardText:184 grant:173
- → AchDefs Audio DB FORK Icons Judgment MissionDefs Ranking Rift U UI
- ← data/missions.js world/world.js entities/enemy.js systems/levelup.js systems/rift.js systems/judgment.js ui/menu.js ui/gacha-ui.js ui/goals-ui.js game.js

### G.Hazards — systems/hazards.js
- fn add:33 clear:51 update:92 draw:280 inside:75 all count
- → Audio BOSS_PATTERNS Camera Coop FX Game Judgment LIFT Rift U VFX World
- ← entities/enemy.js systems/rift.js systems/judgment.js systems/event-engine.js systems/landmarks.js systems/plaza.js net/coop.js game.js

### G.Orbs — systems/orbs.js
- fn LIST:21 BY:35 SLOTS:17 STACK roll:41 canTake:48 add:53 take:61 got:69 use:88 next:110 useSelected:114 update:162 reset:169 onMateUse:178 nearBuff:186 foe:123 cd:38 sel
- → Audio Camera Coop EnemyMgr FX Game I18n Pad Spawner T Touch U
- ← world/world.js entities/pickup.js systems/rift.js systems/event-engine.js systems/landmarks.js net/coop.js ui/hud.js ui/run-ui.js game.js

### G.Social — net/social.js
- fn start:74 stop:183 claimNick:102 request:325 accept:350 remove:361 publishProfile:650 getProfile:684 profileData:627 listPlayers:701 createRoom:385 joinRoom:394 leaveRoom:551 setOpen:566 refreshMember:571 dropMember:537 setPlaying:176 refreshPresence:247 ensureFriends:149 invite:578 acceptInvite:609
- fn declineInvite:618 on:266 off me:53 started:63 presence friends:54 invites:61 room:59 uid now:35 VALID:25 MAX_PLAYERS:26
- → AchDefs BattleUI Buddy Coop DB DEX_BY FORK Game HoldemUI I18n Ranking U
- ← systems/plaza.js net/coop.js net/ranking.js ui/menu.js ui/battle-ui.js ui/holdem-ui.js ui/run-ui.js ui/social-ui.js ui/ranking-ui.js ui/goals-ui.js ui/settings-ui.js ui/ideas-ui.js core/debug-gate.js game.js

### G.NetCodec — net/codec.js
- fn version encode:14 decode:77 size:12 MAX_BYTES:10
- ← net/net.js

### G.Net — net/net.js
- fn loopback inject open:126 close:156 syncMembers:165 send:379 toHost:404 broadcast:405 lanAccess:203 micGranted:214 lan:202 on off onPeer mode viaTurn slow peers:43 open_ isHost uid hostUid stats:49
- → DB FORK NetCodec
- ← systems/event-engine.js net/coop.js systems/duel.js ui/battle-ui.js ui/holdem-ui.js ui/social-ui.js

### G.Coop — net/coop.js
- fn ANIMS:25 COLORS:26 begin:64 end:90 leave:97 keeps:301 tick:227 players:112 puppets:117 xpFactor:124 scaleRate:54 scaleHp:55 cast:474 hit:481 status:482 hurtShown:485 enemyAdded:486 enemyGone:490 enemyShot:491 pickupAdded:492 pickupGone:493 say:494 propBroken:496 collected:502 shinyCaught:516
- fn orbUsed:519 levelStart:527 localPicked:579 over:585 holdStart:575 holdEnd:576 broadcast toHost mate mates:35 members:50 active:33 isHost local:34
- → Audio Camera Combat DEX_BY EnemyMgr EventEngine Events FORK FX Flow Hazards Judgment Landmarks Net Orbs Pickups Player Projectiles Rift Social Spawner Sprites U VFX Weather World baseStartOf
- ← 21 fichiers

### G.Duel — systems/duel.js
- fn reset:74 begin:77 update:235 hit:182 end:317 drawables:322 drawHud:334 loadout:59 setLoadout:70 poolOf:55 rulesDefault:39 clampRules:41 active:26 frozen:287 phase score boosts:30
- → Audio Camera Combat Coop DB DUEL Enemy EnemyMgr FX Game I18n Icons Interact Mons Moves Net Projectiles Spawner T Tiles U UI World startMoveOf
- ← entities/projectile.js entities/enemy.js systems/combat.js systems/event-engine.js systems/landmarks.js systems/difficulty.js ui/minimap.js ui/duel-ui.js ui/social-ui.js game.js

### G.Battle — systems/battle.js
- fn create:190 begin:214 step:575 legal:530 itemOk:541 normalize:560 forfeit:1119 ai:1144 botTeam:1234 autoMoves:120 poolOf:113 move:66 typeMul:84 effOf:92 damage:263 makeMon:162 canFight:81 pub:211 active:202 bench:204 learnExtra:108 STAT_NAME:36 HELD:53 isExtra
- → BATTLE BATTLE_BASE BATTLE_LEARN BATTLE_MOVES DEX DEX_ABIL DEX_BY Mons Moves NATURES NATURE_BY SPRITE_META Types
- ← ui/battle-ui.js

### G.Holdem — systems/holdem.js
- fn deck:25 value:45 category:65 kickers:67 bestFive:69 describe:85 create:99 startHand:120 legal:157 act:168 timeout:190 leave:193 rebuy:207 step:281 view:349 sidePots:230 equity:359 decide:383 botSeat:341 CAT_NAMES:82
- → DEX_BY HOLDEM
- ← ui/holdem-ui.js

### G.Ranking — net/ranking.js
- fn PERIODS:49 MIN_T:58 MIN_T_MON:62 periodIds:88 board:117 runStarted:225 submitSolo:361 submitGroup:376 top:312 topDmg:423 myRank:467 removeMine:528 report:564 reported:563 isAdmin:581 reports:584 entryInfo:597 removeEntry:603 purgeAbove:632 removeEverywhere:618 setMarked:664 dismiss:666
- fn markedAccounts:668
- → DB DIFFICULTY FIREBASE_CONFIG FORK Social U UI
- ← systems/progress.js net/social.js ui/ranking-ui.js ui/mod-ui.js game.js

### G.Icons — ui/icons.js
- fn canvas:370 url:385 html:452 draw:457 twinkle:472 rarity:491 RARITY_BALL:490 installCss:496 UI:18 TYPE_GLYPH:228
- → Gacha Moves U
- ← 33 fichiers

### G.BagArt — ui/bag-art.js
- fn ART:75
- → Icons

### G.UI — ui/ui.js
- fn $ show:16 hide:20 hideAll:21 isOpen:22 chrome:25 refreshCoins:43 toast:65 typeChips:73 stars:78 confirmDelete:147 sprite:237 spriteCanvas:339 tick:250 initChrome:191 soundControls:102 hueSwap:319
- → Audio DB FORK Flow I18n Icons Sprites T U
- ← 35 fichiers

### G.Minimap — ui/minimap.js
- fn draw:196 drawPlaza:310 colorOf:304
- → Camera Duel EnemyMgr FORK Game Landmarks MAP_PLUS PLAZA Rift Tiles Touch U Weather World
- ← systems/plaza.js ui/hud.js game.js

### G.HUD — ui/hud.js
- fn draw:59 roundRect:38 bar:48
- → Audio Camera Coop EnemyMgr EventEngine Events FORK Game I18n Icons Input Items Minimap Orbs Pad Player Rift Spawner Sprites T Touch U Weather World
- ← systems/event-engine.js systems/plaza.js systems/village.js game.js

### G.LoginUI — ui/login.js
- fn init:6 open:118 offerRecovery:58 updateNotices:74
- → DB FORK Flow I18n T UI
- ← game.js

### G.TestUI — ui/test.js
- fn init:6 start:13
- → DB DEX_BY FORK Flow Icons Moves PERSONALITY_TEST STARTERS T TRAIT_TEXT U UI personalityResult
- ← game.js

### G.MenuUI — ui/menu.js
- fn init:13 open:52 openDex:152 GEN_NAMES:4
- → AbilityFX Audio BattleUI BuddyUI CasinoUI DB DEX DEX_BY FIREBASE_CONFIG FORK Flow FriendsUI Gacha GachaUI GoalsUI I18n Icons IdeasUI InvitePop Items LobbyUI Mons Moves NATURES NATURE_BY NickUI Plaza Progress RankingUI SettingsUI Shop ShopUI Social SocialUI Stats T U UI Upgrades baseStartOf
- → startChoices startMove2Of startMoveOf
- ← systems/plaza.js ui/rocket-casino.js ui/shop-ui.js ui/social-ui.js game.js

### G.Slots — ui/slots.js
- fn play:39 skip:96 stop:93
- → Audio Gacha Icons
- ← ui/gacha-ui.js

### G.GachaUI — ui/gacha-ui.js
- fn init:17 open:44 open_
- → Audio DB DEX DEX_BY ECONOMY Gacha I18n Icons Mons Progress Shop Slots T UI
- ← ui/menu.js game.js

### G.CasinoCards — ui/casino-cards.js
- fn icon:149 art attach has start tick draw tap busy finish _eval:704 _total:292 _advice
- → Audio ECONOMY FORK I18n T
- ← ui/rocket-casino.js ui/holdem-ui.js

### G.CasinoUI — ui/rocket-casino.js
- fn init:65 open:72 screen
- → Audio CasinoCards DB DEX_BY ECONOMY FORK HoldemUI I18n Icons LobbyUI MenuUI Sprites T UI
- ← ui/menu.js game.js

### G.CodeUI — ui/code-ui.js
- fn init:9 open:18 close:24 redeem:49
- → Audio DB ECONOMY FORK I18n Icons PROMO_CODES UI
- ← game.js

### G.DuelUI — ui/duel-ui.js
- fn init:10 renderInto:15
- → Audio DB DUEL Duel Game I18n Icons Moves T U UI
- ← ui/social-ui.js game.js

### G.BattleUI — ui/battle-ui.js
- fn init:1422 renderInto:109 openTeam:143 startBot:508 startPvp:521 team:42 active enabled:31
- → Audio BATTLE BATTLE_BASE BATTLE_TEXT Battle DB DEX_BY FORK Flow I18n Icons LobbyUI Mons Moves Net SPRITE_META Social Sprites T U UI
- ← net/social.js ui/menu.js ui/social-ui.js game.js

### G.HoldemUI — ui/holdem-ui.js
- fn init:848 renderInto:829 startSolo:102 startNet:115 recover:83 canAfford:846 enabled:35 active
- → Audio CasinoCards DB DEX_BY FORK Flow HOLDEM Holdem I18n LobbyUI Net Social Sprites T UI
- ← net/social.js ui/rocket-casino.js ui/social-ui.js game.js

### G.ShopUI — ui/shop-ui.js
- fn open:448 openBag:467 render:527
- → Audio DB DEX_BY Gacha I18n Icons Items MenuUI Mons Moves Settings Shop Sprites Stats T U UI
- ← ui/menu.js

### G.BuddyUI — ui/buddy-ui.js
- fn panel:27
- → Audio BUDDY Buddy DB DEX_BY I18n Icons SPRITE_META Sprites T UI
- ← ui/menu.js

### G.RunUI — ui/run-ui.js
- fn showLevelUp:24 reroll:46 showItemChoice:168 showBond:214 pickBond:249 bondBack:265 pick:80 setWaiting:94 closeLevelUp:105 showOver:124 wirePause:363 showPause:354
- → Audio Camera DB DEX_BY Funding Game I18n Icons Items LevelUp Orbs Social Stats T Touch U UI Upgrades
- ← game.js

### G.NickUI — ui/social-ui.js
- ← ui/menu.js

### G.FriendsUI — ui/social-ui.js
- ← ui/menu.js

### G.LobbyUI — ui/social-ui.js
- ← ui/menu.js ui/rocket-casino.js ui/battle-ui.js ui/holdem-ui.js game.js

### G.InvitePop — ui/social-ui.js
- ← data/fork-config.js ui/menu.js

### G.SocialUI — ui/social-ui.js
- fn init:19 withNick:68 needOnline:7
- → Audio BattleUI Coop DB DEX_BY DUEL Diff Duel DuelUI FIREBASE_CONFIG FORK Flow Game HoldemUI I18n Icons MenuUI Net Plaza ProfileUI Social T U UI
- ← ui/menu.js ui/ranking-ui.js ui/goals-ui.js game.js

### G.PlazaUI — ui/plaza-ui.js
- fn open:53 close:66 add:86 drop:91 admin:96 system:99 count:74 keys:102 modal:72
- → Camera DB DEX DEX_BY I18n Icons Input Plaza ProfileUI SPRITE_META T Touch UI Village VillageUI
- ← systems/plaza.js game.js

### G.VillageUI — ui/village-ui.js
- fn open:71 close:82 escape:181 render:95 isOpen:182
- → Audio DB DEX_BY FX I18n Icons Items Mons Moves Plaza Settings Shop T U UI VILLAGE Village
- ← systems/village.js ui/plaza-ui.js

### G.RankingUI — ui/ranking-ui.js
- fn init:16 open:38
- → DEX DEX_BY DIFFICULTY Diff I18n Icons ModUI ProfileUI Ranking Social SocialUI T U UI
- ← ui/menu.js ui/mod-ui.js game.js

### G.ModUI — ui/mod-ui.js
- fn init:17 open:33
- → DEX_BY DIFFICULTY Diff I18n Ranking RankingUI U UI
- ← ui/ranking-ui.js game.js

### G.GoalsUI — ui/goals-ui.js
- → AchDefs Audio DB DEX_BY I18n Icons MissionDefs Progress Social SocialUI T U UI
- ← ui/menu.js game.js

### G.ProfileUI — ui/goals-ui.js
- ← ui/social-ui.js ui/plaza-ui.js ui/ranking-ui.js game.js

### G.SettingsUI — ui/settings-ui.js
- fn init:13 open:56 close:61 toggleFull:73 canFull:65 isFull:66 iosTip:71 isOpen:62
- → Audio DB FORK Flow Game I18n Icons LayoutUI Pad Settings Social T UI
- ← ui/menu.js game.js

### G.LayoutUI — ui/layout-ui.js
- fn open:136 close:143 isOpen:144
- → Settings T Touch U UI
- ← ui/settings-ui.js

### G.SupportUI — ui/support-ui.js
- fn init:13 open:22 close:37
- → Funding I18n Icons UI
- ← game.js

### G.NewsUI — ui/news-ui.js
- fn init:12 open:28 close:45
- → CHANGELOG FORK I18n Icons T UI
- ← game.js

### G.IdeasUI — ui/ideas-ui.js
- fn init:34 onMenu:51
- → Audio DB DebugGate FORK I18n Icons Plaza Social T UI Updater
- ← ui/menu.js game.js

### G.Updater — core/updater.js
- fn init:101 check:31 pending:29 version
- → DB Game UI
- ← ui/ideas-ui.js game.js

### G.DebugGate — core/debug-gate.js
- fn isAdmin:22
- → DB Debug Plaza Social
- ← ui/ideas-ui.js

### G.Game — game.js
- fn init:29 startRun:122 everyone:207 levelXp:210 flash:218 offerBond:496 debugTime debugSpeed togglePause:106 cycleWatch:713 watching quit debugLevelUp debugRun duelExit:359 toUI plaza state:19 player st:25
- → Audio BIOME_MUSIC BattleUI Buddy Camera CasinoUI CodeUI Combat Coop DB DEX_BY DIFFICULTY DUEL Diff Duel DuelUI ECONOMY EnemyMgr EventEngine Events FORK FX Gacha GachaUI GoalsUI HUD Hazards HoldemUI I18n Icons IdeasUI Input Interact Items Judgment LIFT Landmarks LevelUp LobbyUI LoginUI MenuUI Minimap
- → ModUI Mons Moves NewsUI Orbs Pad Path Pickups Player Plaza PlazaUI ProfileUI Progress Projectiles Ranking RankingUI Rift RunUI Settings SettingsUI Shop Social SocialUI Spawner Sprites SupportUI T TestUI Tiles Touch U UI Updater Upgrades Village Weather World startMove2Of startMoveOf
- ← 28 fichiers

### G.onRescue — game.js
- ← systems/events.js systems/event-engine.js

### G.onShinyCaught — game.js
- ← entities/enemy.js

### G.Flow — game.js
- ← net/coop.js ui/ui.js ui/login.js ui/test.js ui/menu.js ui/battle-ui.js ui/holdem-ui.js ui/social-ui.js ui/settings-ui.js main.js

### G.Debug — debug/debug.js
- fn toggle:163 open
- → ARENA_EVENTS BOSS_PATTERNS Camera DB EVENT_DEFS Enemies EnemyMgr EventEngine Events FORK Game Judgment Landmarks Rift Spawner Tiles UI Weather World
- ← core/debug-gate.js

