# Héberger PokéSurvivor ISEN gratuitement

## 1. Le site (GitHub Pages, gratuit)

Le jeu est un site statique : GitHub Pages le sert gratuitement depuis le dépôt.

- Adresse : **https://tominouspizza.github.io/mon-pokesurvivor/**
- Source : branche `main`, dossier racine (`/`). Chaque `git push` sur `main` republie le
  site en une minute environ.
- Les joueurs passent tout seuls à la nouvelle version (`js/core/updater.js`, qui lit
  `version.json` toutes les 5 min). Il faut donc **toujours lancer le build avant de pousser** :
  ```
  wsl -d Ubuntu -e bash -lc "cd ~/mon-pokesurvivor && node tools/build.js && node tools/export_data.js && python3 tools/make_seo_pages.py"
  ```
- Sans Internet (ou si le réseau de l'école bloque github.io) : télécharger le dépôt en ZIP
  (bouton « Code → Download ZIP » sur GitHub) et double-cliquer `index.html`.

Domaine : `github.io` suffit. Pour un nom de domaine à toi plus tard, ajoute un fichier
`CNAME` et règle `site` dans `js/data/fork-config.js` et `SITE` dans `tools/make_seo_pages.py`.

## 2. Ce qui marche sans serveur
Tout le jeu en solo. Les comptes et les sauvegardes sont **stockés dans le navigateur**, donc
liés à un ordinateur et à un navigateur précis.

Les amis, le coopératif et le classement ont besoin d'un Firebase : ils sont masqués tant
que `G.FORK.firebase` vaut `null`.

## 3. Brancher TON Firebase (gratuit, plan Spark) — pour jouer en coop à l'école
1. https://console.firebase.google.com → « Ajouter un projet » (Google Analytics n'est pas nécessaire).
   **Reste sur le plan Spark (gratuit).** N'active jamais « Identity Platform » : il est payant.
2. **Authentication** → Méthode de connexion : active « E-mail/Mot de passe » (et Google si tu veux).
   Dans *Paramètres → Domaines autorisés*, ajoute `tominouspizza.github.io`.
3. **Firestore Database** → Créer (mode production, région `europe-west1`).
4. **Realtime Database** → Créer (même région). Elle sert aux salons du coop et aux invitations.
5. *Paramètres du projet → Vos applications → Web (</>)* : copie l'objet `firebaseConfig`
   (avec `databaseURL`) dans `js/data/fork-config.js` → `firebase: { ... }`.
6. Publie les règles de sécurité du dépôt (une seule fois, puis à chaque modification) :
   ```
   npm i -g firebase-tools && firebase login
   firebase deploy --only firestore:rules,firestore:indexes,database --project TON-ID-DE-PROJET
   ```
7. Lance le build et pousse. Les menus « Amis » et « Classement » réapparaissent.

### Coop sur le réseau de l'école
Le coop relie les navigateurs **directement** (WebRTC). La base de données ne sert qu'à se
trouver au début. Sur un même réseau, cela marche en général. Mais certains Wi-Fi isolent
les appareils entre eux (isolement des clients) : dans ce cas, la connexion directe est
impossible et il faudrait un relais TURN. Ce n'est pas configuré, car c'est presque toujours
payant (`G.FORK.turnApi`).
