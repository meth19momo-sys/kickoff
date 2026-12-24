# ⚽ KICKOFF — Le vestiaire de la team

Un site communautaire pour **organiser tes matchs entre amis** :
- créer un match (lieu, date, heure, prix par joueur, nombre de places) ;
- inscrire les joueurs avec leur prénom et leur poste ;
- suivre **qui a cotisé et qui n'a pas encore payé** (caisse en temps réel) ;
- voter pour l'**homme du match** ;
- tenir un **blog** avec articles, catégories et commentaires.

## Stack
- **Frontend** : React 18 + Vite + React Router
- **Backend** : Node.js + Express (API REST)
- **Stockage** : fichier `server/data/db.json` (aucune base à installer)
- **Animation / 3D** : 100 % natif (Canvas 2D, CSS 3D, IntersectionObserver) — aucune librairie d'animation ajoutée

## Lancer le projet

```bash
npm install
npm run dev
```

- Frontend : http://localhost:5173
- API : http://localhost:4000

Le serveur Vite redirige automatiquement `/api` vers le backend.

## Mode production

```bash
npm run build
npm start
```

Le serveur Express sert alors le site compilé sur http://localhost:4000.

## Préparer le déploiement sur Render

Le fichier `render.yaml` configure le service Node, la compilation du client et le contrôle de santé sur le plan gratuit. Le dépôt ne contient pas `server/data/db.json` : la première mise en ligne démarrera avec une base vide. Le plan gratuit n’a pas de disque persistant : la base JSON et les fichiers téléversés peuvent être effacés lors d’un redémarrage ou d’un redéploiement, et le service peut s’endormir après une période d’inactivité. Ne l’utilise pas pour conserver des données importantes.

Quand tu seras prêt à le déployer :

1. Sur [Render](https://dashboard.render.com/), choisis **New → Blueprint** et sélectionne le dépôt GitHub `meth19momo-sys/kickoff`.
2. Vérifie que le service est bien indiqué comme gratuit, puis applique la configuration.
3. Le site et l’API seront servis par la même adresse Render. `/api/stats` sert de contrôle de santé.

Le déploiement automatique après chaque push est désactivé dans `render.yaml` ; tu pourras lancer les mises à jour manuellement depuis Render.

---

## Ce qui a été fait

### 🎨 Direction artistique — « Vestiaire éditorial »

Refonte complète du design system (`client/src/styles.css`) :

- **Palette** : encre forêt `#070d0b`, lime acide `#c8ff3e`, bleu électrique `#5b8cff`, ambre `#ffc24b`, rouge `#ff6b6b`, texte `#f1f4ea`.
- **Typographies** (Google Fonts) : **Bricolage Grotesque** pour les titres, **Instrument Serif** (italique) pour les accents éditoriaux, **Space Grotesk** pour le corps.
- **Fond global** : dégradés radiaux subtils lime + bleu, grain SVG en overlay sur le hero, grille tactique en perspective.
- **Composants** : boutons pilule (primaire / ghost / succès / vote / danger) avec effet de brillance au survol, cartes en verre dépoli, badges, pills, barres de progression animées, champs de formulaire avec focus lumineux.
- **Accessibilité** : `:focus-visible` visible partout, contrastes renforcés, `prefers-reduced-motion` respecté (toutes les animations se coupent).

### 🏠 Page d'accueil (`client/src/pages/Home.jsx`)

**Hero cinétique**
- Titre en 3 lignes chorégraphié à l'entrée (cascade `anim-1` → `anim-7`, flou + remontée).
- **Mot rotatif** en serif italique dégradé : « top but. » → « vestiaire. » → « coup d'envoi. » (rotation toutes les 2,6 s).
- **Collage de cartes manga** (`client/src/components/HeroArt.jsx`) construit avec les 5 images du dossier :
  - `images (1).jpg` (Isagi) en carte principale avec numéro 11 et tag « TOP BUT » ;
  - `images (3).jpg` (Kaiser) en carte secondaire inclinée ;
  - `images (2).jpg` (stade) en carte basse avec mention « MATCHDAY · J-03 » ;
  - `images (4).jpg` (frappe) en polaroïd « Vendredi 20:45 · Terrain 2 » ;
  - `images.jpg` (collage) en fond très grand, fondu dans l'encre ;
  - **tampon rotatif SVG** « KICKOFF • VESTIAIRE • ».
  - Parallaxe souris + scroll via variables CSS `--px`, `--py`, `--sc` mises à jour en `requestAnimationFrame`.
  - Effet de reflet (sheen) périodique sur chaque carte.
- **Carte « prochain match »** en verre dépoli : titre, date, lieu, **compte à rebours en direct** (`Countdown.jsx` : jours / heures / min / sec), places inscrites, payés, bouton « S'inscrire ». Branchée sur les vraies données de l'API, avec fallback si l'API ne répond pas.
- Boutons magnétiques (`Magnetic.jsx`), avatars empilés, preuve sociale dynamique (nombre de joueurs uniques).

**Bandeau défilant** (`Marquee.jsx`) : bandeau lime incliné en boucle infinie (pause au survol).

**Statistiques** : 4 cartes tilt 3D avec compteurs animés (`CountUp.jsx`) — matchs, joueurs uniques, cotisations encaissées (mise en avant), attente de paiement.

**Comment ça marche** : 4 étapes numérotées (01 → 04) avec icônes SVG, numéros en contour, liseré animé au survol.

**Section caisse + balle 3D** (`Pitch3D.jsx`, entièrement réécrit) :
- Vrai **icosaèdre tronqué** généré mathématiquement : 12 pentagones + 20 hexagones, 60 sommets calculés à partir de l'icosaèdre (nombre d'or φ).
- Rendu **Canvas 2D** : projection perspective, tri des faces avant/arrière, éclairage directionnel, pentagones sombres à liseré acide, hexagones ivoire teintés bleu dans les ombres, reflet spéculaire, halo, anneau orbital elliptique avec satellite lumineux.
- Rotation continue + réaction à la souris + respect de `prefers-reduced-motion`.
- 3 badges flottants animés (caisse, cotisations, MVP).

**Galerie posters** : 4 posters manga (Isagi, Kaiser, L'arène, La frappe) avec zoom + brillance au survol, numéros en contour.

**Derniers articles** : cartes tilt 3D avec flèche animée, extraits, métadonnées.

**CTA final** : grande carte avec collage manga en fond, texte contour « KICKOFF » géant.

### 🧭 Navigation & structure (`App.jsx`, `Navbar.jsx`, `Footer.jsx`, `ScrollProgress.jsx`)

- **Navbar** : sticky avec fond verre dépoli au scroll, logo SVG animé (rotation au survol), liens avec état actif, **menu burger mobile** avec bouton CTA intégré, fermeture automatique au changement de page.
- **Barre de progression de scroll** fixe en haut (dégradé lime → bleu).
- **Footer riche** : marque, liens rapides, copyright dynamique.
- **Transitions de page** : animation d'entrée `pageIn` + remontée automatique en haut de page à chaque navigation.
- **Curseur lumineux** (`CursorGlow.jsx`) désactivé sur écrans tactiles et en mouvement réduit.

### 📄 Pages intérieures

| Page | Améliorations |
|---|---|
| **Matchs** (`Matches.jsx`) | Séparation « À venir » / « Matchs passés », cartes enrichies (icônes, barres places + cotisations animées), gestion d'erreur API |
| **Détail match** (`MatchDetail.jsx`) | Hero en 2 colonnes avec carte caisse, barre de remplissage des places, icônes par poste, **confettis** à l'inscription et quand le dernier joueur paie (la caisse est pleine), libellés de boutons raccourcis, accessibilité (`aria-label`) |
| **Nouveau match** (`NewMatch.jsx`) | Aperçu dynamique « X places · Y € de caisse potentielle », lien retour, limites de longueur |
| **Blog** (`Blog.jsx`) | Cartes avec révélation échelonnée, rôle `tablist`/`tab` sur les filtres, icônes |
| **Article** (`PostDetail.jsx`) | Mise en page éditoriale, commentaires en cartes, icônes, `maxLength` |
| **Nouvel article** (`NewPost.jsx`) | Lien retour, bouton avec icône, limites de longueur |

### 🧩 Nouveaux composants (`client/src/components/`)

| Composant | Rôle |
|---|---|
| `Pitch3D.jsx` | Balle 3D icosaèdre tronqué en Canvas 2D (réécrit) |
| `HeroArt.jsx` | Collage manga en parallaxe (nouveau) |
| `Icon.jsx` | Bibliothèque de ~25 icônes SVG inline (nouveau) |
| `Magnetic.jsx` | Effet magnétique au survol (nouveau) |
| `Marquee.jsx` | Bandeau défilant réutilisable (nouveau) |
| `Countdown.jsx` | Compte à rebours en direct (nouveau) |
| `ScrollProgress.jsx` | Barre de progression de scroll (nouveau) |
| `Footer.jsx` | Pied de page (nouveau) |
| `Reveal.jsx` | Révélation au scroll avec variantes `up` / `left` / `right` / `zoom` (amélioré) |
| `Navbar.jsx` | Menu mobile + logo animé (amélioré) |
| `CursorGlow.jsx` | Désactivé sur tactile / mouvement réduit (amélioré) |
| `TiltCard.jsx`, `CountUp.jsx`, `Confetti.jsx` | Conservés, intégrés à la nouvelle DA |

### 🗂️ Images & configuration

- Les 5 images de la racine sont importées directement via `client/src/assets.js` (Vite les optimise et les sert en dev comme en build — aucune copie manuelle).
- `vite.config.js` : ajout de `server.fs.allow: ['..', '.']` pour autoriser l'import depuis la racine du projet.
- `client/index.html` : favicon SVG maison, meta description, Open Graph, preconnect Google Fonts.
- `README.md` : cette documentation.

### 🔧 Backend

Aucune modification de l'API Express : toutes les routes existantes fonctionnent à l'identique.

---

## Structure

```
server/
  index.js       API REST (matchs, participants, cotisations, votes, blog)
  store.js       lecture/écriture du fichier JSON
  data/db.json   données (matchs + articles)
client/
  index.html
  src/
    main.jsx, App.jsx, api.js, assets.js, styles.css
    components/  Pitch3D, HeroArt, Navbar, Footer, Reveal, TiltCard, Magnetic,
                 Marquee, Countdown, CountUp, Confetti, CursorGlow, ScrollProgress, Icon
    pages/       Home, Matches, MatchDetail, NewMatch, Blog, PostDetail, NewPost
images*.jpg      visuels manga utilisés dans le hero, la galerie et le CTA
TODO.md          ce qu'il reste à faire (voir ci-dessous)
```

## API principale

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/stats` | Statistiques globales |
| GET/POST | `/api/matches` | Liste / création d'un match |
| GET/PATCH/DELETE | `/api/matches/:id` | Détail / modification / suppression |
| POST | `/api/matches/:id/participants` | Inscrire un joueur |
| PATCH/DELETE | `/api/matches/:id/participants/:pid` | Marquer payé / modifier / retirer |
| POST | `/api/matches/:id/participants/:pid/vote` | Voter homme du match |
| GET/POST | `/api/posts` | Liste / création d'articles |
| GET/DELETE | `/api/posts/:id` | Détail / suppression |
| POST | `/api/posts/:id/comments` | Ajouter un commentaire |

## ⚠️ État de vérification

Le code n'a **pas encore été lancé ni compilé** (`npm install` et `npm run build` n'ont pas pu être exécutés lors de la session). La liste des vérifications et ajustements restants est dans [`TODO.md`](./TODO.md).
