#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
FORK : écrit js/data/battle-dex.js, les données du Combat au tour par tour
(js/systems/battle.js) : les 6 stats de base de chaque Pokémon de la Pokédex du
jeu et les vraies valeurs de chaque attaque du jeu (puissance, précision, PP,
catégorie, priorité, effets). Téléchargé une fois depuis PokeAPI : le jeu, lui,
ne fait aucune requête.

    python3 tools/fetch_battle.py

Ne change ni la Pokédex ni les attaques : il lit seulement leurs listes.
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
OUT = os.path.join(ROOT, 'js', 'data', 'battle-dex.js')

STAT = {'hp': 'hp', 'attack': 'atk', 'defense': 'def', 'special-attack': 'spa',
        'special-defense': 'spd', 'speed': 'spe', 'accuracy': 'acc', 'evasion': 'eva'}
CAT = {'physical': 'p', 'special': 's', 'status': 't'}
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


def base(dex):
    p = get(f'{API}/pokemon/{dex}')
    if not p:
        return dex, None
    b = {STAT[s['stat']['name']]: int(s['base_stat']) for s in p['stats']}
    return dex, [b['hp'], b['atk'], b['def'], b['spa'], b['spd'], b['spe']]


def move(mid):
    m = get(f'{API}/move/{mid}')
    if not m:
        return mid, None
    meta = m.get('meta') or {}
    o = {'p': m['power'] or 0, 'a': m['accuracy'] or 0, 'pp': m['pp'] or 5,
         'c': CAT[m['damage_class']['name']]}
    if m['priority']:
        o['pr'] = m['priority']
    tgt = m['target']['name']
    if tgt in SELF_TARGETS:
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
    return mid, o


def main():
    src = open(DEX, encoding='utf-8').read()
    dexes = [int(d) for d in re.findall(r'^  \{"dex":(\d+),', src, re.M)]
    ids = re.findall(r"\{ id: '([a-z0-9-]+)'", open(MOVES, encoding='utf-8').read())
    ids = list(dict.fromkeys(ids))
    print(f'{len(dexes)} Pokémon, {len(ids)} attaques : téléchargement depuis PokeAPI...')
    with ThreadPoolExecutor(max_workers=8) as ex:
        stats = dict(ex.map(base, dexes))
        moves = dict(ex.map(move, ids))
    miss = [d for d in dexes if not stats.get(d)]
    if miss:
        raise SystemExit(f'Il manque {len(miss)} Pokémon (rien n\'est écrit) : {miss[:20]}')
    lost = [i for i in ids if not moves.get(i)]
    if lost:
        print('Attaques absentes de PokeAPI (valeurs par défaut dans js/data/battle.js) :', lost)

    lines = [
        '/* ============ battle-dex.js — GÉNÉRÉ, ne pas éditer à la main ============',
        ' * FORK : produit par tools/fetch_battle.py (données de PokeAPI, téléchargées une fois).',
        ' * Combat au tour par tour (js/systems/battle.js) :',
        ' *   G.BATTLE_BASE[dex]  = [PV, Attaque, Défense, Atq. Spé., Déf. Spé., Vitesse] de base',
        ' *   G.BATTLE_MOVES[id]  = vraies valeurs de l\'attaque du jeu (même id que js/data/moves.js) :',
        ' *     p puissance · a précision (0 = ne rate jamais) · pp · c catégorie (p physique, s spéciale,',
        ' *     t statut) · pr priorité · self : vise le lanceur · m sorte d\'effet (PokeAPI) ·',
        ' *     ail statut infligé, ailc sa chance en % · cr taux de critique en plus · dr % des dégâts',
        ' *     rendus (négatif = contrecoup) · fl % d\'apeurer · hl % des PV soignés · hits coups ·',
        ' *     turns tours · st changements de stats [[stat, crans]] et sc leur chance en %',
        ' * Les corrections et les effets à part sont dans js/data/battle.js (G.BATTLE.fix).',
        ' */',
        'G.BATTLE_BASE = {']
    lines.append(',\n'.join(f'  {d}:{json.dumps(stats[d], separators=(",", ":"))}' for d in dexes))
    lines.append('};')
    lines.append('G.BATTLE_MOVES = {')
    lines.append(',\n'.join(f"  '{i}':{json.dumps(moves[i], separators=(',', ':'))}" for i in ids if moves.get(i)))
    lines.append('};')
    open(OUT, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')
    print('ok :', OUT)


if __name__ == '__main__':
    main()
