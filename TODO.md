# 📝 À FAIRE — Kickoff

> Note créée à la fin de la refonte du front. Le code n'a pas encore été exécuté : commence par la section 1.

---

## 1. Vérifier que ça tourne (priorité 1)

- [ ] `npm install` à la racine du projet
- [ ] `npm run dev` puis ouvrir http://localhost:5173
- [ ] Corriger les éventuelles erreurs de syntaxe / import signalées par Vite (le code n'a pas été compilé lors de la session)
- [ ] `npm run build` puis `npm start` pour valider le mode production
- [ ] Tester les pages : Accueil, Matchs, Détail match, Nouveau match, Blog, Article, Nouvel article
- [ ] Tester l'inscription d'un joueur, le paiement, le vote MVP, un commentaire (les confettis doivent se déclencher à l'inscription et quand la caisse est pleine)

## 2. Contrôle visuel du hero (priorité 2)

Le collage de cartes est positionné en pourcentages : à ajuster selon le rendu réel.

- [ ] Desktop ≥ 1280 px : vérifier que le titre ne chevauche pas les cartes et que le collage est lisible à droite
- [ ] Vérifier la position de la carte Isagi (`.ha-main`), Kaiser (`.ha-kaiser`), le stade (`.ha-stadium`), la frappe (`.ha-strike`) et le tampon (`.ha-stamp`) dans `styles.css`
- [ ] Vérifier que le voile de lisibilité (`.hero-fade`) ne masque pas trop le collage
- [ ] Vérifier le cadrage des images (`background-position` de chaque carte : visages bien visibles)
- [ ] Tablette (~900 px) : le collage passe sous le texte en grille de 4 cartes — vérifier l'absence de chevauchement avec la carte « prochain match »
- [ ] Mobile (~390 px) : vérifier le hero, le menu burger, le compte à rebours et la balle 3D

## 3. Finitions & réglages

- [ ] Vitesse des animations à ajuster si besoin : mot rotatif (2,6 s dans `Home.jsx`), bandeau défilant (`speed={26}`), rotation de la balle (`time * 0.34` dans `Pitch3D.jsx`)
- [ ] Vérifier le rendu de la balle 3D dans la section « La caisse, en direct » (taille, lisibilité des pentagones/hexagones, badges flottants non coupés)
- [ ] Vérifier le contraste des textes secondaires (`--muted`) sur les fonds sombres
- [ ] Tester avec `prefers-reduced-motion: reduce` (animations coupées, contenu visible)
- [ ] Vérifier que les cartes « prochain match » et « stats » s'affichent même si l'API est éteinte (fallback prévu dans `Home.jsx`)
- [ ] Ouvrir la console navigateur et corriger les warnings React éventuels

## 4. Améliorations possibles (plus tard)

- [ ] Remplacer le nom « Amidou » en dur dans le badge MVP de la balle 3D (`Pitch3D.jsx`) par le vrai MVP calculé depuis l'API
- [ ] Rendre le badge « 50 € / 8 sur 12 » de `Pitch3D.jsx` dynamique avec les vraies stats
- [ ] Page 404 dédiée avec la nouvelle DA (actuellement un simple bloc `.empty`)
- [ ] Animation de transition entre les pages (View Transitions API) pour aller plus loin que le `pageIn`
- [ ] Vérifier l'accessibilité complète (navigation clavier, lecteurs d'écran) et lancer Lighthouse
- [ ] Auto-héberger les polices Google Fonts (éviter la dépendance réseau)
- [ ] Ajouter un fichier `og-image.jpg` pour les partages sociaux (les meta Open Graph pointent pour l'instant vers le titre/description seulement)
- [ ] Supprimer ou archiver les images si elles ne servent plus, ou les déplacer dans `client/src/assets/`

---

## Fichiers touchés / créés lors de la refonte

**Créés**
- `client/src/assets.js`
- `client/src/components/Icon.jsx`
- `client/src/components/Magnetic.jsx`
- `client/src/components/Marquee.jsx`
- `client/src/components/Countdown.jsx`
- `client/src/components/HeroArt.jsx`
- `client/src/components/ScrollProgress.jsx`
- `client/src/components/Footer.jsx`
- `TODO.md` (ce fichier)

**Réécrits / modifiés**
- `client/src/styles.css`
- `client/src/App.jsx`
- `client/src/components/Pitch3D.jsx`
- `client/src/components/Navbar.jsx`
- `client/src/components/CursorGlow.jsx`
- `client/src/components/Reveal.jsx`
- `client/src/pages/Home.jsx`
- `client/src/pages/Matches.jsx`
- `client/src/pages/MatchDetail.jsx`
- `client/src/pages/NewMatch.jsx`
- `client/src/pages/Blog.jsx`
- `client/src/pages/PostDetail.jsx`
- `client/src/pages/NewPost.jsx`
- `client/index.html`
- `vite.config.js`
- `README.md`
