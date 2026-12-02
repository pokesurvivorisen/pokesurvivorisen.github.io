# Langues du jeu

Depuis le 2 décembre 2026, le fork n'existe plus qu'en **français** et en **anglais**.
L'espagnol, l'italien, le portugais du Brésil et les deux chinois ont été retirés
(dictionnaires, choix dans les Réglages, polices CJK, textes de l'écran de chargement).

L'espagnol reste la **langue des clés** : le code est écrit en espagnol et chaque
texte affiché est traduit à partir de sa phrase espagnole. Il ne se choisit plus.

## Provenance

| Langue / composant | Contributeur | PR d'origine | Révision |
| --- | --- | --- | --- |
| Dictionnaire et noms français | KamelAkar | [#67](https://github.com/JPTER78/pokesurvivor/pull/67) | `4ea617c89c3d00eeef13c8914cfb39a2b82764a2` |

Les traductions italienne (Matteo Ruggiero, #82), portugaise (Ayablack, #108) et
chinoises (Xiao Hou, #88 ; Zhe Xi Huang, #74), intégrées le 19 octobre 2026, ont été
retirées du fork ; elles restent dans l'historique git et dans le dépôt d'origine.

## Fonctionnement

- L'anglais est dans le jeu (`js/data/lang-en.js`, inclus dans `js/app.min.js`).
- Le français est à part : `js/lang/fr.js`, généré par `tools/build_langs.js`
  (appelé par `tools/build.js`) à partir de `js/data/lang-fr.js` et
  `js/data/lang-updates.js`. `js/core/locales.js` le charge avant le jeu.
- S'il manque un texte en français, le jeu l'affiche en **anglais** (jamais en espagnol).
- Choix de la langue : celui des Réglages (`ps.lang`), sinon `/en/` dans l'adresse,
  sinon la langue du navigateur (français → `fr`, tout le reste → `en`). Un ancien
  choix d'une langue retirée est ignoré.
- **Texte nouveau** : la clé espagnole, l'anglais dans `lang-en.js` et le français
  dans `lang-updates.js` (une ligne `[espagnol, français]`).
  `node tools/build_langs.js --faltan --todo` liste ce qui manque ;
  `node --test tests/i18n.test.cjs` échoue s'il manque un texte français.
- `G.I18n.add(dict, langue, contexte)` ne charge que la langue active. `{x}` traduit
  son contenu, `{name}` garde le pseudo du joueur. `translate="no"` et `rawCanvas`
  protègent les noms des joueurs.

## Hors du jeu

Les pages publiques (guide, Pokédex, etc., générées par `tools/make_seo_pages.py`)
et la bande-annonce (`tools/trailer/`) n'ont pas été touchées : elles restent en
espagnol et en anglais.

## Vérification

```
node --test tests/i18n.test.cjs
node tools/build.js
node tools/export_data.js
python3 tools/make_seo_pages.py
```
