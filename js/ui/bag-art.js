/* ============ bag-art.js — objets du Sac en pixel art (FORK) ============
 * FORK PokéSurvivor ISEN. Les objets du Sac du combat au tour par tour (js/data/battle.js),
 * redessinés à la main dans l'esprit des sprites d'objets des jeux DS : un vaporisateur
 * coloré par Potion, un petit spray par soin de statut, une bouteille ou une canette par
 * boisson, un cristal jaune pour les Rappels, une fiole bouchée pour les Élixirs et un
 * flacon marqué d'un X pour les objets de combat.
 *
 * Chaque dessin est un gabarit 16 × 16 (k = contour) peint avec une couleur ; les teintes
 * claires et sombres en sont tirées, comme pour les emblèmes de type de G.Icons. Les
 * icônes s'ajoutent à G.Icons.UI sous le nom `it-<objet>` et s'affichent avec
 * G.Icons.html('it-potion', 32) (16 px → afficher à 16, 32 ou 48 pour rester net).
 */
G.BagArt = (() => {
  // c couleur · l clair · d sombre · w reflet · g/s bouchon (clair/sombre) · e/f étiquette · m marque
  const T = {
    // Vaporisateur des Potions : gâchette blanche, bec vers la gauche, gros flacon étiqueté.
    spray: [
      '......kkkk......', '.....kwggsk.....', '.kkkkkgggsk.....', 'kwgggggggsk.....',
      '.kkkkkgggsk.....', '.....kkkkkk.....', '......kssk......', '....kkllcckk....',
      '...klwwlcccdk...', '..klwllcccccdk..', '..klceeeeeecdk..', '..klcccccccddk..',
      '..kccccccccddk..', '...kdcccccddk...', '....kkkkkkkk....', '................'],
    // Petit spray des soins de statut : flacon blanc, bouchon et bande de couleur.
    small: [
      '................', '.......kk.......', '......kwsk......', '.....kkkkkk.....',
      '.....kcccdk.....', '....kkkkkkkk....', '....kwwwwwek....', '....kwlcccdk....',
      '....kwccmcdk....', '....kwcmmmdk....', '....kwlcmcdk....', '....kwwwwwek....',
      '....kwwwwwek....', '....kfeeeefk....', '....kkkkkkkk....', '................'],
    // Bouteille à goulot (Eau Fraîche, Soda, Lait).
    bottle: [
      '................', '......kkkk......', '......kggk......', '......kkkk......',
      '......kwlk......', '......kwlk......', '.....kwllck.....', '....kwllccdk....',
      '....kwlcccdk....', '....keeeeefk....', '....kemmmefk....', '....keeeeefk....',
      '....kwlcccdk....', '....kllcccdk....', '....kkkkkkkk....', '................'],
    // Canette (Limonade) : rebords gris, une tranche de citron.
    can: [
      '................', '................', '....kkkkkkkk....', '...kssggggssk...',
      '...kkkkkkkkkk...', '...kwlcccccdk...', '...kwlcmmmcdk...', '...kwlmmwmmdk...',
      '...kwlmwmwmdk...', '...kwlmmwmmdk...', '...kwlcmmmcdk...', '...kwlcccccdk...',
      '...kkkkkkkkkk...', '....kssssssk....', '....kkkkkkkk....', '................'],
    // Cristal du Rappel.
    crystal: [
      '................', '................', '................', '.......kk.......',
      '......kwlk......', '.....kwllck.....', '....kwllccck....', '...klllccccdk...',
      '....kcccccdk....', '.....kccddk.....', '......kddk......', '.......kk.......',
      '................', '................', '................', '................'],
    // Gros cristal du Rappel Max, avec ses éclats.
    crystalMax: [
      '................', '.......kk....w..', '......kwlk..www.', '.....kwllck..w..',
      '....kwllccck....', '...kwllccccck...', '..kllllcccccdk..', '...kcccccccdk...',
      '....kcccccdk....', '.....kcccdk.....', '......kcdk......', '.......kk.......',
      '..w.............', '.www............', '..w.............', '................'],
    // Fiole bouchée des Élixirs.
    flask: [
      '................', '......kkkk......', '......kggk......', '......kkkk......',
      '......kwlk......', '.....kkwlkk.....', '....kwllccck....', '...kwllccccdk...',
      '...kwlcccccdk...', '...klccccccdk...', '...kcccccccdk...', '...kccccccddk...',
      '....kcccdddk....', '.....kkkkkk.....', '................', '................'],
    // Flacon des objets de combat : bouchon blanc, étiquette marquée d'un X.
    vial: [
      '................', '.....kkkkkk.....', '.....kgggsk.....', '.....kkkkkk.....',
      '.....kwllck.....', '....kwllccck....', '....kwlcccdk....', '....kwlcccdk....',
      '....keeeeefk....', '....kemeemfk....', '....keemmefk....', '....kemeemfk....',
      '....keeeeefk....', '....kdcccddk....', '....kkkkkkkk....', '................']
  };

  // Mélange vers une autre couleur (t = 0 : la même ; 1 : l'autre).
  function mix(hex, to, t) {
    const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
    const ch = s => Math.round((a >> s & 255) + ((b >> s & 255) - (a >> s & 255)) * t);
    return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  }
  const BASE = { w: '#ffffff', g: '#f4f4f8', s: '#a8adc4', e: '#f4f0e6', f: '#c4c0d0' };

  // Les dessins : [gabarit, couleur, autres teintes]. Couleurs reprises des objets des jeux.
  const ART = {
    'potion':        ['spray', '#a35ce0'],
    'super-potion':  ['spray', '#f0643a'],
    'hyper-potion':  ['spray', '#f05cb4'],
    'max-potion':    ['spray', '#3a8ef0'],
    'full-restore':  ['spray', '#f8c832', { g: '#8ce07a', s: '#3f9a4c' }],
    'fresh-water':   ['bottle', '#7fcfff', { g: '#2a6fd0', e: '#ffffff', f: '#c0d8f0', m: '#3a8ad0' }],
    'soda-pop':      ['bottle', '#3cc0a0', { g: '#ff5f6d', e: '#ff5f6d', f: '#c23a4b', m: '#ffffff' }],
    'lemonade':      ['can', '#f8e048', { m: '#ffb020' }],
    'moomoo-milk':   ['bottle', '#f4f4f8', { l: '#ffffff', d: '#c8c8d8', g: '#3a6ad8', e: '#3a6ad8', f: '#24489c', m: '#ffd23f' }],
    'antidote':      ['small', '#6cc83c'],
    'paralyze-heal': ['small', '#f0d020'],
    'burn-heal':     ['small', '#f04848'],
    'ice-heal':      ['small', '#58c8f0'],
    'awakening':     ['small', '#6a6af0'],
    'full-heal':     ['small', '#ff9a30', { m: '#ffffff' }],
    'revive':        ['crystal', '#f8d030'],
    'max-revive':    ['crystalMax', '#ffc018', { w: '#fff6b0' }],
    'elixir':        ['flask', '#e070c8', { g: '#b07a4a' }],
    'max-elixir':    ['flask', '#ffa830', { g: '#b07a4a' }],
    'x-attack':      ['vial', '#f04848'],
    'x-defense':     ['vial', '#3a8ef0'],
    'x-sp-atk':      ['vial', '#a35ce0'],
    'x-sp-def':      ['vial', '#4cc060'],
    'x-speed':       ['vial', '#30c8d8'],
    'x-accuracy':    ['vial', '#f070c0'],
    'dire-hit':      ['vial', '#ff9a30', { g: '#ffd23f', s: '#c08a10' }]
  };

  const icons = {};
  for (const [id, [tpl, c, more]] of Object.entries(ART)) {
    const d = mix(c, '#1b1528', 0.38);
    const pal = Object.assign({}, BASE, { c, l: mix(c, '#ffffff', 0.5), d, m: d }, more);
    icons['it-' + id] = { pal, rows: T[tpl] };
  }
  Object.assign(G.Icons.UI, icons);

  return { ART };
})();
