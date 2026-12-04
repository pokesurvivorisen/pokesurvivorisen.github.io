#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
FORK : écrit js/data/battle-dex.js, les données du Combat au tour par tour
(js/systems/battle.js), téléchargées une fois depuis PokeAPI (le jeu, lui, ne fait
aucune requête) :
  - les 6 stats de base de chaque Pokémon de la Pokédex du jeu ;
  - les vraies valeurs de chaque attaque du jeu et des attaques en plus
    (G.BATTLE.extra dans js/data/battle.js) : puissance, précision, PP, catégorie,
    priorité, effets ;
  - qui apprend quelles attaques en plus dans les vrais jeux ;
  - noms officiels (espagnol, anglais, français) et descriptions des attaques en plus,
    des objets tenus (G.BATTLE.held) et des talents qui ont un effet (G.BATTLE.abilityFx).

    python3 tools/fetch_battle.py

Ne change ni la Pokédex ni les attaques du jeu : il lit seulement leurs listes.
"""
import json
import os
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor

API = 'https://pokeapi.co/api/v2'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEX = os.path.join(ROOT, 'js', 'data', 'pokedex.js')
MOVES = os.path.join(ROOT, 'js', 'data', 'moves.js')
DATA = os.path.join(ROOT, 'js', 'data', 'battle.js')
OUT = os.path.join(ROOT, 'js', 'data', 'battle-dex.js')

STAT = {'hp': 'hp', 'attack': 'atk', 'defense': 'def', 'special-attack': 'spa',
        'special-defense': 'spd', 'speed': 'spe', 'accuracy': 'acc', 'evasion': 'eva'}
CAT = {'physical': 'p', 'special': 's', 'status': 't'}
LANGS = ['es', 'en', 'fr']
# Cible PokeAPI -> 'self' (le lanceur) ou 'foe' (l'adversaire, ou tout le terrain).
SELF_TARGETS = {'user', 'users-field', 'user-and-allies', 'user-or-ally', 'ally', 'all-allies'}


def get(url, retries=4):
    for _ in range(retries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'pokesurvivor-isen/1.0'})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except Exception:
            pass
    return None


def names(o):
    """[es, en, fr] (l'anglais à défaut)."""
    got = {n['language']['name']: n['name'] for n in o.get('names') or []}
    en = got.get('en') or o.get('name', '')
    return [got.get('es') or en, en, got.get('fr') or en]


def flavor(o):
    """Description [es, en, fr] : la plus récente de chaque langue."""
    got = {}
    for f in o.get('flavor_text_entries') or []:
        got[f['language']['name']] = re.sub(r'\s+', ' ', f.get('flavor_text') or f.get('text') or '').strip()
    en = got.get('en', '')
    return [got.get('es') or en, en, got.get('fr') or en]


def pokemon(dex):
    p = get(f'{API}/pokemon/{dex}')
    if not p:
        return dex, None
    b = {STAT[s['stat']['name']]: int(s['base_stat']) for s in p['stats']}
    learns = sorted({m['move']['name'] for m in p['moves']})
    return dex, ([b['hp'], b['atk'], b['def'], b['spa'], b['spd'], b['spe']], learns)


def move(mid):
    m = get(f'{API}/move/{mid}')
    if not m:
        return mid, None
    meta = m.get('meta') or {}
    o = {'p': m['power'] or 0, 'a': m['accuracy'] or 0, 'pp': m['pp'] or 5,
         'c': CAT[m['damage_class']['name']], 't': m['type']['name']}
    if m['priority']:
        o['pr'] = m['priority']
    if m['target']['name'] in SELF_TARGETS:
        o['self'] = 1
    cat = (meta.get('category') or {}).get('name')
    if cat:
        o['m'] = cat
    ail = (meta.get('ailment') or {}).get('name')
    if ail and ail not in ('none', 'unknown'):
        o['ail'] = ail
        if meta.get('ailment_chance'):
            o['ailc'] = meta['ailment_chance']
    for k, key in (('crit_rate', 'cr'), ('drain', 'dr'), ('flinch_chance', 'fl'), ('healing', 'hl'),
                   ('stat_chance', 'sc')):
        if meta.get(k):
            o[key] = meta[k]
    if meta.get('min_hits'):
        o['hits'] = [meta['min_hits'], meta['max_hits']]
    if meta.get('min_turns'):
        o['turns'] = [meta['min_turns'], meta['max_turns']]
    st = [[STAT[s['stat']['name']], s['change']] for s in m.get('stat_changes') or []]
    if st:
        o['st'] = st
    return mid, (o, names(m), flavor(m))


def item(iid):
    o = get(f'{API}/item/{iid}')
    return iid, (o and (names(o), flavor(o)))


def ability(aid):
    o = get(f'{API}/ability/{aid}')
    return aid, (o and flavor(o))


def block(src, key):
    """Le contenu de `key: [ ... ]` ou `key: { ... }` de battle.js."""
    i = src.index('\n  ' + key + ':')
    j = src.index('\n  ],', i) if src[src.index(':', i) + 2] == '[' else src.index('\n  },', i)
    return src[i:j]


def main():
    src = open(DEX, encoding='utf-8').read()
    dexes = [int(d) for d in re.findall(r'^  \{"dex":(\d+),', src, re.M)]
    game = list(dict.fromkeys(re.findall(r"\{ id: '([a-z0-9-]+)'", open(MOVES, encoding='utf-8').read())))
    data = open(DATA, encoding='utf-8').read()
    extra = [x for x in dict.fromkeys(re.findall(r"'([a-z0-9-]+)'", block(data, 'extra'))) if x not in game]
    held = list(dict.fromkeys(re.findall(r"id: '([a-z0-9-]+)'", block(data, 'held'))))
    abil = list(dict.fromkeys(re.findall(r"'([a-z0-9-]+)': \{", block(data, 'abilityFx'))))
    print(f'{len(dexes)} Pokémon, {len(game)} + {len(extra)} attaques, {len(held)} objets, {len(abil)} talents : PokeAPI...')
    with ThreadPoolExecutor(max_workers=8) as ex:
        mons = dict(ex.map(pokemon, dexes))
        moves = dict(ex.map(move, game + extra))
        items = dict(ex.map(item, held))
        abils = dict(ex.map(ability, abil))
    miss = [d for d in dexes if not mons.get(d)] + [m for m in extra if not moves.get(m)] + [i for i in held if not items.get(i)]
    if miss:
        raise SystemExit(f'Il manque {len(miss)} entrées (rien n\'est écrit) : {miss[:20]}')
    lost = [i for i in game if not moves.get(i)]
    if lost:
        print('Attaques du jeu absentes de PokeAPI (valeurs par défaut du moteur) :', lost)

    J = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    lines = [
        '/* ============ battle-dex.js — GÉNÉRÉ, ne pas éditer à la main ============',
        ' * FORK : produit par tools/fetch_battle.py (données de PokeAPI, téléchargées une fois).',
        ' * Combat au tour par tour (js/systems/battle.js) :',
        ' *   G.BATTLE_BASE[dex]  = [PV, Attaque, Défense, Atq. Spé., Déf. Spé., Vitesse] de base',
        ' *   G.BATTLE_MOVES[id]  = vraies valeurs de l\'attaque (attaques du jeu, même id que js/data/moves.js,',
        ' *     et attaques en plus de G.BATTLE.extra) :',
        ' *     p puissance · a précision (0 = ne rate jamais) · pp · c catégorie (p physique, s spéciale,',
        ' *     t statut) · t type · pr priorité · self : vise le lanceur · m sorte d\'effet (PokeAPI) ·',
        ' *     ail statut infligé, ailc sa chance en % · cr taux de critique en plus · dr % des dégâts',
        ' *     rendus (négatif = contrecoup) · fl % d\'apeurer · hl % des PV soignés · hits coups ·',
        ' *     turns tours · st changements de stats [[stat, crans]] et sc leur chance en %',
        ' *   G.BATTLE_LEARN      = attaques en plus que chaque Pokémon apprend dans les vrais jeux',
        ' *     (ids : la liste ; dex : n° Pokédex -> places dans ids)',
        ' *   G.BATTLE_TEXT       = noms [es, en, fr] (n) et descriptions (d) : moves (attaques en plus ;',
        ' *     d pour toutes), items (objets tenus), abil (talents qui ont un effet en combat)',
        ' * Les corrections et les effets à part sont dans js/data/battle.js (G.BATTLE.fix).',
        ' */',
        'G.BATTLE_BASE = {']
    lines.append(',\n'.join(f'  {d}:{J(mons[d][0])}' for d in dexes))
    lines.append('};')
    lines.append('G.BATTLE_MOVES = {')
    lines.append(',\n'.join(f"  '{i}':{J(moves[i][0])}" for i in game + extra if moves.get(i)))
    lines.append('};')
    ex_set = set(extra)
    idx = {m: n for n, m in enumerate(extra)}
    learn = {d: [idx[m] for m in mons[d][1] if m in ex_set] for d in dexes}
    lines.append('G.BATTLE_LEARN = {')
    lines.append(f'  ids: {J(extra)},')
    lines.append('  dex: {' + ','.join(f'{d}:{J(v)}' for d, v in learn.items() if v) + '}')
    lines.append('};')
    lines.append('G.BATTLE_TEXT = {')
    lines.append('  moves: {')
    mv = []
    for i in game + extra:
        if not moves.get(i):
            continue
        o = {'d': moves[i][2]}
        if i in ex_set:
            o = {'n': moves[i][1], 'd': moves[i][2]}
        mv.append(f"    '{i}':{J(o)}")
    lines.append(',\n'.join(mv))
    lines.append('  },')
    lines.append('  items: {')
    lines.append(',\n'.join(f"    '{i}':{J({'n': items[i][0], 'd': items[i][1]})}" for i in held))
    lines.append('  },')
    lines.append('  abil: {')
    lines.append(',\n'.join(f"    '{a}':{J(abils[a])}" for a in abil if abils.get(a)))
    lines.append('  }')
    lines.append('};')
    open(OUT, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')
    print('ok :', OUT, f'({os.path.getsize(OUT) // 1024} Ko)')


if __name__ == '__main__':
    main()
