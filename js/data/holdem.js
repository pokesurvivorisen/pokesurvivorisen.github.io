/* ============ holdem.js — Texas Hold'em Rocket (données) ============
 * FORK PokéSurvivor ISEN (04/12/2026). Poker Texas Hold'em « classique » (no limit) à une table :
 * deux cartes chacun, cinq sur la table, petite et grosse blinde, quatre tours d'enchères.
 * Miaouss distribue ; les places libres sont prises par des bots de la Team Rocket.
 * Moteur : js/systems/holdem.js · écran et réseau : js/ui/holdem-ui.js ·
 * interrupteur : G.FORK.features.holdem. On s'y assoit depuis la salle (« Jouer ») ou le Casino Rocket.
 *
 * Les jetons sont des Pokémonedas : on paie l'entrée en s'asseyant et on récupère son tapis
 * en se levant (en attendant, il est gardé dans save.holdem : rendu au prochain menu si
 * le jeu se ferme pendant la partie).
 */
G.HOLDEM = {
  // Tables : entrée (Pokémonedas payées en s'asseyant = tapis de départ), petite et grosse blinde.
  // Une entrée = 100 grosses blindes, comme dans les vraies parties.
  stakes: [
    { buyIn: 2000, sb: 10, bb: 20 },
    { buyIn: 10000, sb: 50, bb: 100 },
    { buyIn: 50000, sb: 250, bb: 500 }
  ],
  // Bots ajoutés selon le nombre de joueurs dans la salle (1, 2, 3, 4) : seul, trois bots ;
  // à deux, deux bots ; à trois ou quatre, un bot.
  bots: [3, 2, 1, 1],
  // Commission de Miaouss (rake) : `rake` du pot, au plus `rakeCap` grosses blindes, et
  // seulement si le flop a été servi (« pas de flop, pas de commission », comme au casino).
  rake: 0.05,
  rakeCap: 3,
  // Secondes pour jouer quand d'autres joueurs attendent (à deux ou plus) ; seul : pas de limite.
  // Le temps écoulé : parole si possible, sinon on se couche.
  turnTime: 30,
  // Rythme (secondes) : servir une carte, ramasser les mises, dévoiler, payer, main suivante.
  pace: { deal: 0.16, collect: 0.55, street: 0.55, runout: 1.1, show: 1.4, award: 3.2, next: 1.0 },
  // Les bots réfléchissent entre `think[0]` et `think[1]` secondes.
  think: [0.7, 1.7],
  // Tirages au hasard pour estimer les chances d'un bot (Monte-Carlo) : plus = bots plus justes, plus lents.
  botSims: 260,
  // Un bot ruiné est remplacé par un autre, avec une entrée neuve, à la main suivante.
  botRebuy: true,
  // Les bots de la Team Rocket : Pokémon et caractère.
  //   loose  joue plus de mains (0 = très serré, 1 = joue presque tout)
  //   aggr   relance plutôt que suivre (0 = passif, 1 = très agressif)
  //   bluff  chance de miser sans rien
  botList: [
    { dex: 24, loose: 0.35, aggr: 0.75, bluff: 0.10 },     // Arbok : agressif
    { dex: 110, loose: 0.65, aggr: 0.30, bluff: 0.06 },    // Smogogo : joue tout, suit beaucoup
    { dex: 202, loose: 0.55, aggr: 0.10, bluff: 0.02 },    // Qulbutoké : ne relance presque jamais
    { dex: 53, loose: 0.20, aggr: 0.60, bluff: 0.05 },     // Persian : serré et solide
    { dex: 336, loose: 0.75, aggr: 0.85, bluff: 0.18 },    // Séviper : imprévisible
    { dex: 71, loose: 0.40, aggr: 0.45, bluff: 0.08 },     // Empiflor : équilibré
    { dex: 109, loose: 0.50, aggr: 0.50, bluff: 0.12 },    // Smogo
    { dex: 23, loose: 0.30, aggr: 0.35, bluff: 0.04 }      // Abo
  ]
};
