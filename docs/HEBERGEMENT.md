# Héberger PokéSurvivor ISEN gratuitement — guide complet

Il faut deux choses, toutes les deux gratuites et sans carte bancaire :

| Rôle | Service | Adresse | Coût |
| --- | --- | --- | --- |
| Le site (les fichiers du jeu) | **GitHub Pages** (déjà en place) | https://pokesurvivorisen.github.io/ | gratuit |
| Comptes, amis, invitations, coop et duel | **Firebase, plan Spark** | (pas d'adresse à retenir) | gratuit, sans carte |

Sans Firebase, le jeu marche déjà en solo (sauvegarde dans le navigateur). Firebase ajoute :
les comptes qui suivent d'un ordinateur à l'autre, les amis, les invitations, le **coopératif**,
le **duel** et le classement.

---

## Partie 1 — Le site (GitHub Pages) : déjà fait

GitHub Pages est activé sur le dépôt `pokesurvivorisen/pokesurvivorisen.github.io` (organisation
`pokesurvivorisen`) : chaque `git push` sur `main` republie https://pokesurvivorisen.github.io/ en une
minute environ. Pour publier :

```
wsl -d Ubuntu -e bash -lc "cd ~/mon-pokesurvivor && node tools/build.js && node tools/export_data.js && python3 tools/make_seo_pages.py && git add -A && git commit -m 'Publication' ; git push origin main"
```

Vérifier : https://github.com/pokesurvivorisen/pokesurvivorisen.github.io/actions (le déploiement
« pages build and deployment » doit être vert), puis ouvrir le site.

**Autres hébergeurs gratuits** (si un jour GitHub Pages ne convient plus) : Cloudflare Pages
(`*.pages.dev`), Netlify (`*.netlify.app`) ou Firebase Hosting (`*.web.app`). Il suffit de leur
donner le dossier du dépôt ; penser ensuite à ajouter le nouveau domaine dans Firebase
(étape 2.3) et dans `cloudHosts` de `js/data/fork-config.js`.

---

## Partie 2 — Firebase (pour jouer à plusieurs)

### 2.1 Créer le projet
1. Va sur https://console.firebase.google.com avec ton compte Google.
2. **Ajouter un projet** → nom : `pokesurvivor-isen` → Continuer.
3. Google Analytics : **désactive-le** (inutile) → **Créer le projet**.
4. Le projet est sur le plan **Spark (gratuit)**. Ne clique jamais sur « Passer au plan Blaze »
   ni sur « Identity Platform » : ce sont les seules choses qui peuvent coûter de l'argent.

### 2.2 Déclarer l'application web
1. Page d'accueil du projet → icône **`</>`** (Web).
2. Surnom : `site` → **ne coche pas** « Firebase Hosting » → **Enregistrer l'application**.
3. Firebase affiche un bloc `const firebaseConfig = { apiKey: ..., ... }`. Garde la page ouverte :
   tu en auras besoin à l'étape 2.6.

### 2.3 Connexion des joueurs (Authentication)
1. Menu de gauche **Créer → Authentication** → **Commencer**.
2. Onglet **Mode de connexion** :
   - **Adresse e-mail/Mot de passe** → active **le premier interrupteur seulement** → Enregistrer.
     (C'est ce qu'utilise « nom + mot de passe » dans le jeu : le nom est transformé en
     une adresse interne, aucun e-mail n'est jamais envoyé.)
   - **Google** → Activer → choisis ton e-mail d'assistance → Enregistrer.
3. Onglet **Paramètres → Domaines autorisés** → **Ajouter un domaine** :
   `pokesurvivorisen.github.io` (`localhost` y est déjà).

### 2.4 Firestore (sauvegardes, amis, classement)
1. **Créer → Firestore Database** → **Créer une base de données**.
2. Emplacement : **eur3 (Europe)** → Suivant → **Démarrer en mode production** → Créer.
3. Onglet **Règles** : efface tout, colle le contenu du fichier `firestore.rules` du dépôt,
   puis **Publier**. (Optionnel, pour être modérateur du classement : voir 2.8.)

### 2.5 Realtime Database (salles, invitations, connexion entre joueurs)
1. **Créer → Realtime Database** → **Créer une base de données**.
2. Emplacement : **Belgique (europe-west1)** → **Démarrer en mode verrouillé** → Activer.
3. Note l'adresse affichée en haut, du type
   `https://pokesurvivor-isen-default-rtdb.europe-west1.firebasedatabase.app`.
4. Onglet **Règles** : efface tout, colle le contenu de `database.rules.json`, puis **Publier**.
   **À refaire à chaque fois que `database.rules.json` change** (par exemple le 01/12/2026, pour
   la Place : la partie `plaza`). Sans ça, la Place affiche « La Place n'est pas encore activée
   dans Firebase » et renvoie au menu.

La Place (salon ouvert à tous, avec chat : `js/data/plaza.js`) passe aussi par la Realtime
Database. À 15 joueurs qui bougent sans arrêt, compter environ 300 Mo téléchargés par heure
(les joueurs immobiles n'envoient rien) : le plan gratuit (10 Go par mois) laisse une trentaine
d'heures pleines par mois, bien plus en pratique. Pour la couper : `plaza: false` dans
`G.FORK.features` (`js/data/fork-config.js`). Pour vider le chat à la main : console Firebase →
Realtime Database → Données → `plaza` → `c` → supprimer.

**Modérateur du salon global** (bouton « Vider le chat », visible seulement pour lui) :
1. Console Firebase → **Authentication** → **Utilisateurs** : copie l'**UID** de ton compte
   (la colonne « UID utilisateur », sur la ligne de ton e-mail).
2. **Realtime Database** → **Données** : survole la racine, clique sur **+**, nom `admins`,
   puis dans `admins` encore **+** : nom = ton UID, valeur = `true` (sans guillemets) → **Ajouter**.
3. Recharge le jeu : dans le salon, le bouton apparaît en haut du chat. Pour ajouter un autre
   modérateur, ajoute son UID de la même façon ; pour en retirer un, supprime sa ligne.
(Les règles de `database.rules.json` doivent être publiées : section 2.5.)

### 2.6 Brancher Firebase dans le jeu
Ouvre `js/data/fork-config.js` et remplace `firebase: null,` par ta config (étape 2.2), en
ajoutant `databaseURL` (étape 2.5) si elle n'y est pas :

```js
  firebase: {
    apiKey: 'AIza…',
    authDomain: 'pokesurvivor-isen.firebaseapp.com',
    projectId: 'pokesurvivor-isen',
    storageBucket: 'pokesurvivor-isen.firebasestorage.app',
    messagingSenderId: '…',
    appId: '1:…:web:…',
    databaseURL: 'https://pokesurvivor-isen-default-rtdb.europe-west1.firebasedatabase.app'
  },
```

Ces clés ne sont pas secrètes (elles sont faites pour être dans une page web) : ce sont les
règles des étapes 2.4 et 2.5 qui protègent les données. Puis publie (Partie 1).

### 2.7 Les index du classement
Le classement a besoin de quelques index Firestore. Le plus simple, depuis WSL (une fois) :

```
wsl -d Ubuntu -e bash -lc "cd ~/mon-pokesurvivor && npx firebase-tools login --no-localhost"
wsl -d Ubuntu -e bash -lc "cd ~/mon-pokesurvivor && npx firebase-tools deploy --only firestore:indexes,firestore:rules,database --project pokesurvivor-isen"
```

(La première commande affiche un lien : ouvre-le, connecte-toi avec le même compte Google
et recopie le code.) Cette commande publie aussi les règles : à relancer si tu les modifies.

### 2.8 (Optionnel) Être modérateur du classement
1. Crée ton compte dans le jeu, puis dans la console : **Authentication → Users** → copie ton
   **User UID**.
2. Mets-le dans `js/data/fork-config.js` → `admins: ['ton-uid']` et dans `firestore.rules`
   à la place de `REMPLACER-PAR-TON-UID`. Republie les règles (2.4 ou 2.7) et le site.

---

## Partie 3 — Jouer à plusieurs

1. Chacun ouvre le site et **crée un compte** (nom + mot de passe, ou Google).
2. Menu **Amis** : choisis un pseudo, puis ajoute tes amis par leur pseudo ; ils acceptent.
3. Dans **Amis**, clique **Inviter** à côté d'un ami : la salle se crée, et une fenêtre
   d'invitation s'ouvre chez lui (il clique « Oui »). Invite les autres depuis la salle.
4. Dans la salle, l'hôte choisit le mode :
   - **Coopératif** (2 à 4 joueurs) : la partie classique, ensemble sur la même carte ;
   - **Duel 1 contre 1** (exactement 2 joueurs) : arène fermée, chacun avec ses attaques
     (bouton **Mes attaques de duel**, jusqu'à 4, au même niveau), des boosts au sol (soin,
     dégâts ×2, vitesse, recharge), au meilleur des 3 manches. Le gagnant reçoit 1 500
     Pokémonedas, le perdant 300 (réglages : `js/data/duel.js`).

### Sur le réseau de l'école
Le coop et le duel relient les ordinateurs **directement** (WebRTC) : Firebase ne sert qu'à
se trouver. Sur un même réseau, cela marche en général. Mais certains Wi-Fi d'école isolent
les appareils entre eux, ou bloquent ces connexions. Si la salle affiche « No se pudo
conectar » / « Impossible de se connecter » :
- clique sur **« Réseau local : autoriser le micro »** (dans la salle, sur les deux
  ordinateurs). Le navigateur cache l'adresse locale de l'ordinateur sous un nom `xxx.local`,
  que beaucoup de Wi-Fi d'école empêchent de retrouver ; un site autorisé à utiliser le
  micro voit les vraies adresses. Le micro est coupé aussitôt. Testé à l'école : ça suffit.
  Dans la console (F12), chaque échec écrit `[Net] échec de connexion…` : `host/udp (.local)`
  des deux côtés = ce cas-là ; `host/udp` sans `.local` et toujours un échec = Wi-Fi qui isole
  les appareils (il faut alors un TURN ou un partage de connexion) ;
- essaie un partage de connexion 4G/5G pour l'un des joueurs ;
- ou ajoute un serveur relais **TURN**. Certains services ont une offre gratuite limitée
  (par exemple Metered, « Open Relay »). Crée un compte, récupère l'adresse, le nom
  d'utilisateur et le mot de passe TURN, et mets-les dans `js/data/fork-config.js` :
  ```js
  iceServers: [{ urls: 'turn:ADRESSE:443?transport=tcp', username: '…', credential: '…' }],
  ```
  Ces identifiants seront visibles dans le code du site : utilise un compte dédié au jeu.

Si le réseau de l'école bloque `github.io` ou Firebase, il n'y a rien à faire côté jeu :
il faudra demander à l'école d'autoriser ces sites (ou jouer en double-cliquant `index.html`
téléchargé, en solo).

---

## Ce que permet le plan gratuit (Spark)
Largement assez pour une école : connexions par e-mail/mot de passe et Google sans limite
pratique ; Firestore : 50 000 lectures et 20 000 écritures par jour ; Realtime Database :
100 connexions simultanées, 1 Go stocké, 10 Go téléchargés par mois. Si une limite est
atteinte, le service s'arrête jusqu'au lendemain (ou au mois suivant) : il ne facture rien.
