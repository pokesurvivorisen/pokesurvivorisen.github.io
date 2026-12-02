/* ============ natures.js — GENERADO, no editar a mano ============
 * Las 25 naturalezas: +10 % a un stat (up) y −10 % a otro (down); 5 son neutras.
 * Stats: pa Ataque · sa Ataque Especial · df Defensa · sd Defensa Especial · spd Velocidad.
 * Sacado del PR #236 de TheAdro7 (datos de PokeAPI) el 20-10-2026.
 * Nombres: [es, en, fr] (FORK : italien et chinois retirés le 2026-12-02).
 * Van aquí y no en el diccionario porque "Potencia", "Imán" o
 * "Rara" ya significan otra cosa allí. Ver G.Mons.name().
 */
G.NATURES = [
  {"id":"hardy","n":["Fuerte","Hardy","Hardi"],"up":"","down":""},
  {"id":"bold","n":["Osada","Bold","Assuré"],"up":"df","down":"pa"},
  {"id":"modest","n":["Modesta","Modest","Modeste"],"up":"sa","down":"pa"},
  {"id":"calm","n":["Serena","Calm","Calme"],"up":"sd","down":"pa"},
  {"id":"timid","n":["Miedosa","Timid","Timide"],"up":"spd","down":"pa"},
  {"id":"lonely","n":["Huraña","Lonely","Solo"],"up":"pa","down":"df"},
  {"id":"docile","n":["Dócil","Docile","Docile"],"up":"","down":""},
  {"id":"mild","n":["Afable","Mild","Doux"],"up":"sa","down":"df"},
  {"id":"gentle","n":["Amable","Gentle","Gentil"],"up":"sd","down":"df"},
  {"id":"hasty","n":["Activa","Hasty","Pressé"],"up":"spd","down":"df"},
  {"id":"adamant","n":["Firme","Adamant","Rigide"],"up":"pa","down":"sa"},
  {"id":"impish","n":["Agitada","Impish","Malin"],"up":"df","down":"sa"},
  {"id":"bashful","n":["Tímida","Bashful","Pudique"],"up":"","down":""},
  {"id":"careful","n":["Cauta","Careful","Prudent"],"up":"sd","down":"sa"},
  {"id":"rash","n":["Alocada","Rash","Foufou"],"up":"sa","down":"sd"},
  {"id":"jolly","n":["Alegre","Jolly","Jovial"],"up":"spd","down":"sa"},
  {"id":"naughty","n":["Pícara","Naughty","Mauvais"],"up":"pa","down":"sd"},
  {"id":"lax","n":["Floja","Lax","Lâche"],"up":"df","down":"sd"},
  {"id":"quirky","n":["Rara","Quirky","Bizarre"],"up":"","down":""},
  {"id":"naive","n":["Ingenua","Naive","Naïf"],"up":"spd","down":"sd"},
  {"id":"brave","n":["Audaz","Brave","Brave"],"up":"pa","down":"spd"},
  {"id":"relaxed","n":["Plácida","Relaxed","Relax"],"up":"df","down":"spd"},
  {"id":"quiet","n":["Mansa","Quiet","Discret"],"up":"sa","down":"spd"},
  {"id":"sassy","n":["Grosera","Sassy","Malpoli"],"up":"sd","down":"spd"},
  {"id":"serious","n":["Seria","Serious","Sérieux"],"up":"","down":""}
];
G.NATURE_BY = {};
for (const n of G.NATURES) G.NATURE_BY[n.id] = n;
