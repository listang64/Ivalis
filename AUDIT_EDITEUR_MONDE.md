# Audit technique — préparation de l'éditeur de monde d'Ivalis

> **Objet.** Décrire le jeu tel qu'il est aujourd'hui pour préparer le cahier des charges d'un éditeur de monde indépendant (Windows, local). Ce document est fait pour un développeur ou une IA qui ne connaît pas le code.
>
> **État du code analysé :** branche `dev`, version **538** (`version.json`).
>
> **Méthode :** le graphe Graphify du dépôt pour situer les modules, puis la lecture des fichiers sources cités. Chaque affirmation renvoie à un chemin du dépôt. Les commentaires d'en-tête des modules sont longs et fiables ; ils ont été recoupés avec le code.
>
> **Légende :** ✅ existe · 🟡 partiel ou détourné · ❌ n'existe pas.
>
> **Confidentialité :** aucune clé, aucun mot de passe, aucun identifiant de projet ni nom de compte n'est reproduit ici. Les exemples JSON sont inventés et anonymisés.

---

## Sommaire

1. Architecture générale
2. Gestion actuelle des cartes
3. Système de coordonnées
4. Déplacement et exploration
5. Multijoueur et synchronisation
6. Brouillard de guerre et reconnaissance
7. Terrains et environnement
8. Points d'intérêt
9. PNJ, créatures et factions
10. Missions et narration IA
11. Firebase et Firestore
12. Cloudinary et images
13. Intégration de l'éditeur externe
14. Format des cartes et des tuiles
15. Sécurité et triche
16. Audit final

---

## 1. Architecture générale du jeu

### 1.1 Technologies

| Élément | État | Détail |
|---|---|---|
| Langage | ✅ | JavaScript « vanilla » côté navigateur. Les modules ES (`import`/`export`) cohabitent avec des scripts classiques en IIFE (par exemple `loupe_cartes.js`, `grimoire_regions.js`, `poi_catalogue.js`, `lore_ivalis.js`). |
| Page | ✅ | Une seule page, `index.html` (~206 Ko). Elle charge environ **109 balises `<script>`** et une vingtaine de feuilles CSS, chacune avec un suffixe `?v=N` pour casser le cache. |
| Rendu | ✅ | HTML/CSS (le « livre » à pages tournantes), SVG (polygones, tracés de voyage), Canvas 2D (plateau de combat hexagonal, détourage, découpe d'images), WebGL (uniquement les nuages de transition, `nuages_realistes.js`). |
| Données | ✅ | Firebase Firestore (SDK modulaire **9.23.0** chargé depuis le CDN `gstatic`). |
| Authentification | ✅ | Firebase Auth, par e-mail et mot de passe (`comptes.js`). |
| IA texte | ✅ | Google Gemini, appelé **directement depuis le navigateur** (`cles_gemini.js`, `window.fetchGemini`). |
| IA image | ✅ | API d'images d'OpenAI, appelée depuis le navigateur (`app.js`, `villages_regionaux.js`, `poi_creation.js`, `combat_rp.js`, `objets_ia.js`…). |
| Images | ✅ | Cloudinary : envoi signé depuis le navigateur, transformations à la livraison (section 12). |
| Voix | ✅ | WebRTC (`vocal.js`, `RTCPeerConnection`), la signalisation passant par Firestore (collections `Vocal`, `Vocal_Config`). |

### 1.2 Bibliothèques et dépendances

- **Aucun `package.json`, aucun bundler, aucun `node_modules` en production.** Tout est servi tel quel.
- Dépendances externes :
  - Firebase JS SDK 9.23.0 (`firebase-app`, `firebase-firestore`, `firebase-auth`) par URL `gstatic` ;
  - **StPageFlip 2.0.7**, embarqué dans `vendor/page-flip/` (livre à pages tournantes) ;
  - Google Fonts (Almendra, Cinzel, IM Fell English, Caveat, etc.) ;
  - une police locale, `images/polices/berkshire_swash.woff2`.
- **Tests :** `tests_monstres/` contient environ 494 fichiers, surtout des bancs `corrections_vNNN.mjs` lancés par Node avec Playwright. Firestore y est simulé, et les règles pures sont testées sans réseau.

### 1.3 Structure du projet

Tous les fichiers sont à plat à la racine : ~108 fichiers `.js`, leurs `.css`, `index.html`, `version.json`. Seuls `images/`, `vendor/` et `tests_monstres/` sont des sous-dossiers.

Le code suit un découpage constant :

| Rôle | Fichiers types |
|---|---|
| **Fichiers « purs »** : règles sans DOM ni base, testables | `camp_pur.js`, `moteur_pur.js`, `mouvement_pur.js`, `ia_pure.js`, `combat_etat.js`, `social_pur.js`, `groupe_pur.js`, `totems_pur.js` |
| **Fichiers d'écriture** : Firestore et DOM | `camp.js`, `expedition.js`, `voyage_groupe.js`, `depot_firestore.js`… |
| **Communication entre modules** | presque toujours par des globales `window.*` (`window.CAMP`, `window.EXPEDITION`, `window.VILLAGES_REGIONAUX`, `window.positionGroupe`…) |

Les fichiers utiles pour la carte :

| Domaine | Fichiers |
|---|---|
| Carte du monde (livre) | `grimoire.js` (images, page 5-6), `grimoire_carte.js` (zones cliquables), `loupe_cartes.js` (plein écran) |
| Carte du monde (ancienne, en fond d'écran) | `regions_carte.js` (polygones des régions), `app.js` (`bornesCarteMonde`, `poserCarteMonde`, `cadrageCarteMonde`) |
| Cartes régionales | `cartes_regionales.js`, `grimoire_regions.js`, `terrains_regionaux.js`, `descriptifs_regions.js`, `nuages_realistes.js` |
| Lieux | `villages_regionaux.js`, `poi_catalogue.js`, `poi_creation.js`, `CATALOGUE_POI.md` |
| Déplacement | `voyage_groupe.js`, `deplacement_camp.js`, `expedition.js` |
| Contexte de l'IA | `environnement_mj.js`, `lore_ivalis.js`, `ia_master.js`, `rencontres_recit.js` |
| Combat tactique | `Plateau.js`, `combat.js`, `combat_rp.js`, `mouvement_pur.js`, `apparitions.js`, `zones_procedurales.js` |

### 1.4 Hébergement

✅ **GitHub Pages**, site statique servi en HTTPS : `vocal.js:25` et `tests_monstres/LISEZ_MOI.md`, qui précise aussi que GitHub Pages ne permet pas de régler les en-têtes de cache.

La mise à jour des clients passe par `mise_a_jour.js` :
- au chargement, le client lit `version.json` sans cache ;
- s'il est périmé, il recharge `index.html?maj=N` ;
- il ne le fait jamais en cours de partie.

`firebase.json` ne déclare que les règles Firestore : **pas de Firebase Hosting, pas de Functions**.

### 1.5 Backend

❌ **Pas de serveur applicatif.** Le seul « serveur » est Firebase : Auth, Firestore et les règles de sécurité. Il n'y a ni Cloud Functions, ni Worker, ni API maison.

### 1.6 Ce qui est calculé côté client (tout)

- Les règles du combat tactique. Le poste qui ouvre le combat devient le « cerveau » : il calcule et publie dans Firestore (`regime_cerveau.js`, `cerveau_combat.js`, `depot_firestore.js`).
- Les dés, l'XP, l'économie du camp (`camp_pur.js`), les votes, les voyages, le tracé des routes, le placement des POI.
- Tous les appels aux IA, qui partent du navigateur avec les clés stockées dans `localStorage`.
- Le traitement d'images : détourage du fond magenta, découpe de carrés de carte, fondu des bords des calques de village (Canvas).

### 1.7 Ce qui est calculé côté serveur

Uniquement les **règles Firestore** (`firestore.rules`) :
- connexion obligatoire et compte « Valide » pour toucher au jeu ;
- validation des comptes par un admin ;
- unicité des noms d'utilisateur ;
- reprise d'un ancien joueur avec la « Clé de Rune ».

**Aucune règle de gameplay n'est vérifiée côté serveur.**

### 1.8 Administration et droits

| Mécanisme | État | Où | Portée réelle |
|---|---|---|---|
| Rôle `admin` dans `Comptes/{uid}.Role` | ✅ | `comptes.js`, `firestore.rules` | Valider ou refuser les inscriptions ; quelques actions sociales (`social.js:609`, `estAdminSocial`). Trois comptes historiques (P_01 à P_03) sont admin. |
| **Mode DEV** | 🟡 | `localStorage.ivalis_DEV_MODE`, basculé dans `app.js:6200` | Ouvre **tous** les outils d'édition : boîtes des régions, terrains praticables, villages, descriptifs, téléportation, réglages du voyage. **N'importe quel compte validé peut l'activer** : ce n'est qu'un drapeau local, que Firestore ne contrôle pas. |
| Règles Firestore pour le jeu | 🟡 | `firestore.rules`, dernier `match` | Tout compte validé peut **lire et écrire toutes les collections du jeu**. Admin et joueur n'y sont pas distingués. |

---

## 2. Gestion actuelle des cartes

### 2.1 La carte du monde

✅ Elle existe sous **deux formes qui cohabitent**, un point essentiel pour l'éditeur.

1. **La carte du livre (la forme actuelle, v302 et suivantes).**
   - C'est une double page du grimoire (pages 5-6), faite de **deux images Cloudinary** : une page gauche et une page droite (`grimoire.js:144`, `IMAGES_CARTE`).
   - Sur la page, l'image est réduite à 1600 px de large (`IMAGES_CARTE_PAGES`) ; la loupe charge les originaux.
   - Les zones cliquables sont des polygones exprimés dans l'espace de la double page, **1514 × 984 unités** (`grimoire_carte.js`, document `Carte_Livre/Zones`).
   - Une table fixe relie une zone à une région, `ZONE_VERS_REGION = {1:1, 2:2, 3:5, 4:6, 5:10, 6:11, 7:3, 8:7, 9:8, 10:13, 11:12}` (`grimoire_regions.js:29`).
2. **L'ancienne carte en fond d'écran (v257).**
   - Une image de **3840 × 2160** px (`#carte-fond-jeu`), avec son glissement horizontal (`app.js`, `bornesCarteMonde`, `poserCarteMonde`).
   - Les polygones des régions sont stockés dans `Carte_Monde/Regions` (`regions_carte.js`).
   - **Elle sert encore** :
     - à placer le pion du groupe pendant un voyage de type « monde » (`voyage_groupe.js:147`, `centreMonde`) ;
     - à calculer les régions voisines (`voyage_groupe.js:1673`, `contoursRegions`, avec repli sur les zones du livre).

### 2.2 Technique d'affichage

| Carte | Technique |
|---|---|
| Monde (livre) | `<img>` dans les pages StPageFlip, plus un calque **SVG** pour les zones (`grimoire_carte.js`) et un autre pour le groupe et ses routes (`grimoire_regions.js`) |
| Monde (plein écran) | Même chose déplacé dans la « planche » de la loupe, avec un zoom CSS (`loupe_cartes.js`) |
| Régionale | Un `<div>` contenant l'`<img>`, transformé en CSS par `translate(panX, panY) scale(zoom)` (`cartes_regionales.js:354`). Par-dessus : les calques des villages et POI (images PNG détourées), les tracés en **SVG**, les pions en `<img>`. |
| Transition monde ↔ région | Animations Web (`element.animate`) et nuages **WebGL** (`nuages_realistes.js`) |
| Combat tactique | **Canvas 2D**, grille hexagonale à bord plat, toile logique de 1800 × 1800, `hexSize = 60` (`Plateau.js`) |

Aucune bibliothèque cartographique n'est utilisée : ni Leaflet, ni OpenLayers, ni Pixi, ni OpenSeadragon.

### 2.3 Les images de cartes

- **Chaque carte régionale est une seule grande image PNG** hébergée sur Cloudinary.
  - Les liens sont codés en dur dans `cartes_regionales.js` (`CARTES_REGIONALES_DEFAUT`, `NOUVELLES_CARTES_REGIONALES`) et peuvent être remplacés par le champ `Image` de `Cartes_Regionales/{n}`.
  - À l'affichage, l'image est réduite par Cloudinary : `w_3072,c_limit` en plein écran (`urlImageCarteRegionale`), `w_900` sur la page (`urlPageCarteRegionale`).
  - Le commentaire de la v335 l'explique : sur iPad, une carte de 4096 px de haut pesait **près de 90 Mo une fois décodée**.
- Les villages et POI sont **dessinés par-dessus la carte** sous forme de **calques** : un carré découpé dans la carte, redessiné par l'IA, fondu sur ses bords, puis renvoyé sur Cloudinary (`URL_Calque_Region`, `villages_regionaux.js`, `poi_creation.js`).
- Il n'y a ni tuiles, ni pyramide de zoom, ni WebP produit par le jeu (Cloudinary sert de l'AVIF ou du WebP grâce à `f_auto`).

### 2.4 Zoom et caméra

| Vue | Zoom | Déplacement |
|---|---|---|
| Monde, fond d'écran | Hauteur calée sur l'écran ; seul le glissement horizontal | ✅ |
| Monde, loupe | Jusqu'à ×4, jamais en dessous de la taille de base (`loupe_cartes.js`, `ZOOM_MAX = 4`) | ✅ glisser, pincer, molette |
| Régionale | De la hauteur de l'écran jusqu'à ×4 (`cartes_regionales.js`, `ZOOM_MAX = 4`) | ✅ glisser, pincer, molette |
| Transition | Plongée ×2,4 vers la région, puis arrivée à ×1,12 | Animée |

### 2.5 Les cartes régionales

✅ 13 numéros de région existent, mais **11 seulement ont une image**. Volcanisse (4) et Arcaï (9), les deux grandes cités, n'ont ni image ni zone : c'est voulu (`grimoire_regions.js`, en-tête).

Les données de chaque région sont dans `Cartes_Regionales/{n}` (`Numero`, `Nom`, `Image`, `Description`, `Titre`, `Terrains`, `Prochain_Terrain`, `Aspect`).

Depuis la v516, une région s'ouvre **sous la loupe**, à partir de la carte du monde. Elle n'a plus de page dans le livre.

### 2.6 Comment les cartes sont reliées

- Une zone du livre mène à une région par `ZONE_VERS_REGION`.
- Les **régions voisines** sont calculées : deux contours sont voisins s'ils se touchent à 3 % près. Le mode DEV peut forcer la réponse (`Carte_Monde/Regions.Voisins`, `voyage_groupe.js:1646` et suivantes).
- Pour un **voyage entre régions**, le groupe arrive au **bord du terrain praticable**, du côté d'où il vient (`terrains_regionaux.js`, `pointArriveeRegion`). **Ce changement de région ne coûte aucun jour.**
- Rien ne relie géométriquement deux cartes régionales : leurs échelles et leurs orientations ne sont pas alignées entre elles.

### 2.7 Limites techniques du système actuel

1. **Une seule image par région, sans tuiles :** la résolution est plafonnée par la mémoire de l'iPad. Les cartes sont servies à 3072 px au plus, ce qui limite le zoom utile.
2. **Pas de repère mondial commun.** Le livre, l'ancienne carte de fond et chaque région ont leur propre espace. Une région n'est pas « à côté » d'une autre au pixel près.
3. **Toutes les positions sont en fractions de l'image d'une région.** Changer l'image, son cadrage ou ses proportions casse les positions. La v331 l'a montré : en changeant les cartes, il a fallu remettre à zéro les terrains, les villages et les titres.
4. **La liste des régions est codée en dur.**
   - `where("Carte_Regionale", "in", [1..13])` dans `villages_regionaux.js:972`.
   - Les tables `CARTES_REGIONALES_DEFAUT` et `ZONE_VERS_REGION`.
   - Le lore par numéro dans `lore_ivalis.js`.
   - Ajouter une région oblige à modifier ces endroits.
5. **Le terrain n'existe que dans l'image.** Pour savoir où est la forêt ou la rivière, il faut qu'une IA lise la carte (section 7).
6. **Deux systèmes de monde en parallèle** (le livre et l'ancienne carte de fond), source d'incohérences.

### 2.8 Ce qui peut être réutilisé

- Les **outils de polygones éditables**, presque identiques dans trois fichiers : `regions_carte.js`, `grimoire_carte.js`, `terrains_regionaux.js`. Ils créent un rectangle, déplacent les poignées, ajoutent un point sur un bord, retirent un point au double-clic, et attribuent un numéro unique jamais réutilisé dans une transaction.
- La géométrie :
  - le centre de gravité d'un polygone (`window.centreRegion`) ;
  - le test « point dans un polygone » et les distances (`dedans`, `distancePolygones`, `voyage_groupe.js`) ;
  - `pointSurTerrainRegion`, `centreTerrainRegion`, `pointArriveeRegion` (`terrains_regionaux.js`).
- Le pan et le zoom par pincement ou molette, avec ses bornes (`cartes_regionales.js`, `loupe_cartes.js`).
- La couche SVG des tracés et des pions (`voyage_groupe.js`, `dessinerTraceDans`, `placerPions`).
- Le catalogue des POI et sa graine de tirage (`poi_catalogue.js`, script pur).
- Le lore par région (`lore_ivalis.js`) et les descriptifs RP (`Cartes_Regionales/{n}.Description`).
- La transition de nuages WebGL, qui peut masquer un chargement de tuiles (prévu dès la v272).

---

## 3. Système de coordonnées

### 3.1 Les espaces de coordonnées en usage

| Espace | Unité | Origine | Utilisé pour | Fichiers |
|---|---|---|---|---|
| Monde, ancienne carte | **pixels d'une image de 3840 × 2160** | en haut à gauche | polygones des régions (`Carte_Monde/Regions`), pion monde, voisinage | `regions_carte.js`, `voyage_groupe.js` |
| Monde, livre | **unités de la double page, 1514 × 984** (page gauche de 0 à 757) | en haut à gauche | zones cliquables (`Carte_Livre/Zones`) | `grimoire_carte.js`, `loupe_cartes.js` |
| Région | **fractions de l'image** : `x` de 0 à 1 sur la largeur, `y` de 0 à 1 sur la hauteur | en haut à gauche, nord en haut | position du groupe et du camp, villages, POI, terrains praticables, titre, tracés | `cartes_regionales.js`, `terrains_regionaux.js`, `villages_regionaux.js`, `voyage_groupe.js` |
| Tailles régionales | **fraction de la hauteur** | — | côté d'un village ou d'un POI (`taille`, 0,04 par défaut), taille du pion (0,07) | `villages_regionaux.js`, `poi_creation.js` |
| Combat | **coordonnées hexagonales axiales** `"q,r"` | centre de la toile | murs, terrain difficile, pions | `Plateau.js`, `mouvement_pur.js` |

Il n'y a ni cases, ni hexagones, ni unités virtuelles sur les cartes du monde : seulement des pixels (monde) et des fractions (régions).

### 3.2 Distance et échelle

- **Une journée de marche vaut 10 % de la hauteur de la carte régionale** (`voyage_groupe.js`, `DISTANCE_JOUR = 0.10`, après plusieurs réglages en v276, v281 et v475).
- Le nombre de jours d'un trajet : `ceil(longueur / 0,10 − 0,1)`, avec au moins 1 (`joursDeMarche`).
- La distance est euclidienne, avec la largeur corrigée par l'aspect de l'image : `hypot((x2 − x1) · aspect, y2 − y1)`, où `aspect = largeur / hauteur` (`longueurs`, `lieuxProches`).
- **Conséquence : l'échelle dépend de chaque région.** Une région grande sur une image de même hauteur se traverse dans le même nombre de jours qu'une petite. Il n'y a pas d'échelle mondiale en kilomètres ni en lieues.
- Les mots donnés au narrateur (« à quelques heures de marche », « à environ une journée », direction en 8 secteurs) sont calculés à partir de cette distance (`environnement_mj.js`, `tempsDeMarche`, `direction`).
- Les rayons de jeu sont aussi des fractions :
  - le camp : 0,06 (`expedition.js:32`, `RAYON`), un rayon qui sert aussi à `estAuCamp` dans `camp_pur.js` ;
  - les lieux cités au narrateur : jusqu'à 3 jours (`PROXIMITE_JOURS`) ;
  - le carré lu par l'IA du terrain : 25 % de la hauteur (`COTE_DECOUPE`).

### 3.3 Sauvegarde des positions

Les positions sont arrondies à 4 ou 5 décimales :

| Donnée | Champ |
|---|---|
| Groupe | `Systeme_Parties/{partie}.Position_Groupe = { Region, x, y, Attente? }` |
| Camp | `Systeme_Parties/{partie}.Camp.Position = { Region, x, y }` |
| Lieux | `Monde_Lieux/{id}.Carte_Regionale` (numéro) et `.Position_Region = { x, y, taille }` |
| Voyage | `Voyage_Groupe.Trace = [{x, y}…]` (72 points), plus `Aspect` et `Longueur` |
| POI prévu | `Voyage_Groupe.Poi_Prevu = { Id, f, x, y }`, où `f` est la part de la route |

### 3.4 Dépendance à la résolution

- Les fractions **ne dépendent pas de la résolution** : 3072 ou 900 px donnent la même position.
- Elles **dépendent du cadrage et des proportions de l'image**. Recadrer, agrandir le monde ou changer l'aspect déplace tout.
- L'espace du monde est en **pixels d'une image de taille fixe**. Il dépend donc de cette image précise.

### 3.5 Agrandir le monde sans toucher aux éléments existants (recommandation)

1. Créer un **repère mondial unique**, en unités du monde. On peut prendre 1 unité = 1 pixel du niveau de détail maximal (niveau 0 des tuiles).
   - L'origine `(0, 0)` est fixée **une fois pour toutes**, par exemple au coin haut gauche de la carte actuelle.
   - L'axe Y descend vers le **sud**, comme aujourd'hui.
   - Les **coordonnées négatives sont autorisées** : le monde peut grandir vers l'ouest et le nord sans renuméroter.
2. Découper ce repère en **tuiles adressées par des indices entiers signés** (`tx = floor(x / 512)`, `ty = floor(y / 512)`). Une zone ajoutée crée de nouvelles tuiles sans toucher aux anciennes.
3. Donner à chaque région existante une **transformation affine** vers le monde : `xMonde = ox + x · L`, `yMonde = oy + y · H`, où `(ox, oy)` est la place de l'image régionale dans le monde et `(L, H)` sa taille en unités du monde. Les données en fractions restent lisibles, et peuvent être migrées progressivement par calcul, sans perte.
4. Garder le **numéro de région** comme identifiant logique : une région devient un polygone dans le repère mondial, et non plus une image.
5. Définir une **échelle de distance mondiale** (unités du monde par jour de marche). Elle remplace `DISTANCE_JOUR × hauteur de l'image régionale`.

---

## 4. Déplacement et exploration

### 4.1 Le système actuel (`voyage_groupe.js`, depuis la v275)

✅ Le déroulé d'un voyage :

1. **Mode voyage.** Un joueur touche le bouton Voyage, ou le post-it de la loupe.
   - Sur la carte du monde : croix rouge et pointillé droit vers une région voisine.
   - Sur une carte régionale : croix, ou clic sur un village (la destination exacte devient le `Lieu_Actuel` à l'arrivée).
2. **Vote** (`proposerVoyageGroupe`, `voterVoyageGroupe`).
   - Votent tous les joueurs qui ont un héros actif, plus celui qui propose.
   - Le vote doit être **unanime**. Un joueur seul part aussitôt.
   - Le mode DEV peut forcer le départ (`forcerVoyageGroupe`).
3. **Marche.** L'état `Voyage_Groupe.Etat` passe par `vote`, `marche` et `nuit`.
   - Chaque poste **anime la marche localement** à partir de `Debut_Marche` et `Duree_Marche_Ms` (2,6 s d'écran par jour).
   - Le **premier poste qui finit** fait avancer l'état, dans une transaction (`terminerEtape`).
   - Chaque jour avance la date en jeu (`Date_En_Jeu/actuelle`).
4. **Contrôles au départ :**
   - un combat en cours bloque le voyage ;
   - quitter le camp sans expédition montée ouvre la page Expédition (`EXPEDITION.refusDepart`).

### 4.2 Le calcul des itinéraires

❌ **Il n'y a pas de pathfinding sur les cartes.** Le calcul de `genererChemin` (`voyage_groupe.js:203`) :
- part de la ligne droite entre A et B ;
- la déforme avec des ondulations sinusoïdales au hasard (4 harmoniques et un lacet) ;
- fait **jusqu'à 37 essais**, de moins en moins tourmentés ;
- garde le premier tracé qui reste entièrement sur le terrain praticable, sinon le moins mauvais (`horsTerrain`).

Le hasard peut être rejoué grâce à une graine (`graineHasardVoyage`, utilisée par les bancs).

✅ Le pathfinding A* existe **seulement en combat**, sur la grille hexagonale (`mouvement_pur.js`) : terrain difficile pondéré, murs, morts qu'on traverse.

### 4.3 Vitesse, obstacles, terrain

| Question | Réponse |
|---|---|
| Vitesse | Constante : 10 % de la hauteur de la carte par jour. Ni la classe, ni le terrain, ni la charge ne la changent. |
| Obstacles infranchissables | 🟡 Seulement en creux : un « terrain praticable » est un polygone **autorisé** (`terrains_regionaux.js`). La destination doit y être (un village est toujours une destination valable). La route **essaie** d'y rester, sans garantie. Il n'y a pas de polygone **interdit**. |
| Vitesse selon le terrain | ❌ |
| Routes et ponts | ❌ (section 7) |

### 4.4 La position du groupe

- La position est **unique et partagée** pour toute la partie : `Position_Groupe { Region, x, y }`, plus `Lieu_Actuel` (identifiant `L_…` d'un lieu, ou vide quand le groupe est « dans la nature »).
- Sans x/y, la position se déduit du village de `Lieu_Actuel`, puis du **centre du terrain praticable** (`positionEffective`, `pointRegional`).
- `Position_Groupe.Attente = true` signifie que le groupe est « nulle part » et attend un téléport : sa carte a été vidée ou son lieu a disparu (v331).
- Les joueurs n'ont **pas de position individuelle**.

### 4.5 L'exploration

✅ Elle est procédurale et pilotée par l'IA :
- **POI en route** : à chaque journée de marche sur une carte régionale, il y a une chance d'en faire apparaître un (50 % par défaut, réglable dans `Carte_Monde/Groupe.Chance_POI`), au plus un par jour. Il est placé **sur le côté de la route**, sur le terrain praticable, loin des autres lieux, jamais après l'arrivée (`planifierPoi`).
- **Choix des joueurs** : quand le groupe passe à sa hauteur, on vote pour aller le voir ou l'ignorer (`voterPoiGroupe`). Un détour est alors tracé et compté dans la journée (`replanifierApresPoi`).
- **Création du lieu** : à ce moment seulement, il est créé par l'IA (section 8).
- **Halte de dialogue** (v457) : avec des suiveurs, environ 30 % des POI sont remplacés par une discussion avec un PNJ (`CHANCE_DIALOGUE`).
- **Nuit** : un message de campement (`MESSAGE_CAMPEMENT`) ; on repart quand tous sont d'accord.
- **Éclaireur du camp** : une chance par jour (20 à 40 %) de repérer un lieu intéressant près du camp (`camp_pur.js`, `chanceEclaireur`, `placePresDuCamp`).

### 4.6 Rencontres et événements

- **Combats :** ❌ aucune table de rencontre géographique. Après chaque réponse du narrateur, l'IA **MIA_COMBAT** lit le récit et décide si un combat éclate ; le bouton COMBATTRE apparaît alors (`combat_rp.js`). La composition des ennemis suit les **tables d'apparition** (`apparitions.js`), qui ignorent la géographie.
- **Événements de route du camp :** 20 % par jour, moins le bonus de l'éclaireur (`camp_pur.js`, `risqueDeLaRoute`), joués en RP.
- **Variété :** `rencontres_recit.js` range en secret les types de rencontres des derniers chapitres, pour que le narrateur évite de se répéter.

### 4.7 Expéditions (`expedition.js`, `camp_pur.js`)

- Une expédition se **monte** au camp : 3 places de joueurs, plus Thémès (le PNJ narrateur), plus 0 à 2 suiveurs.
- Elle **commence quand le groupe sort du rayon du camp** (0,06) et **finit quand il y revient**. Ce contrôle passe par une transaction.
- Elle emporte un **chariot** de ressources, qu'on peut vendre en RP ou perdre à la défaite (v538).
- Son état est dans `Systeme_Parties.Expedition`.

### 4.8 Déplacement du camp (`deplacement_camp.js`)

- Il est décidé par un **vote au conseil**, puis lancé par le bouton « Déplacer le camp ».
- Le camp suit **le même voyage que le groupe**. Chaque jour passe par `journeeDuCamp` :
  - coût de 2 ressources par membre et par jour (`coutDuDeplacement`) ;
  - risque d'événement de route ;
  - à 0 ressource : arrêt et conseil extraordinaire.
- À l'arrivée :
  - `Camp.Position` reçoit la nouvelle position ;
  - un historique est gardé dans `Camp.Deplacements_Passes` (20 au plus) ;
  - la **jauge des ressources naturelles** est réestimée d'après le terrain lu par l'IA (`BAREME_TERRAINS`).

### 4.9 Ce que l'éditeur devra produire pour ces systèmes

| Donnée | Remplace ou complète |
|---|---|
| Régions : numéro, nom, polygone en coordonnées mondiales, image ou tuiles, échelle | `Cartes_Regionales`, `Carte_Livre/Zones`, `Carte_Monde/Regions`, `ZONE_VERS_REGION` |
| Zones praticables et **zones interdites** (polygones) | `Cartes_Regionales/{n}.Terrains` |
| **Types de terrain** par zone (forêt, plaine, montagne…) avec un coût de déplacement | l'analyse IA `Analyse_Terrain` ; `BAREME_TERRAINS` |
| Routes, chemins, ponts, gués (polylignes avec bonus de vitesse) | ❌ |
| Voisinage et **points de passage** entre régions | `Carte_Monde/Regions.Voisins`, `pointArriveeRegion` |
| Lieux fixes (villages, sites) avec leurs coordonnées | `Monde_Lieux` (+ `Monde_Batiment`, `Monde_PNJ`) |
| Zones où les POI peuvent apparaître, avec leurs familles autorisées | `poi_catalogue.js` (`terrains`, `regions`) |
| Zones de danger, de rencontre, de chasse, de ressources | ❌ |
| Échelle (unités du monde par jour de marche) | `DISTANCE_JOUR` |

---

## 5. Multijoueur et synchronisation

### 5.1 Regroupement et sessions

- Une **partie** est un document `Systeme_Parties/{idPartie}`. Le client garde `window.ID_PARTIE_COURANTE`.
- Un joueur est identifié par `ID_JOUEUR_COURANT` (`P_01`, `P_02`…), lu dans `localStorage` et lié au compte Firebase par `Comptes/{uid}.ID_Joueur`.
- Les personnages d'un joueur portent son `ID_Joueur` (`Personnages`).
- Le jeu vise **3 joueurs** (3 places d'expédition).

### 5.2 Synchronisation

| Moyen | Utilisation |
|---|---|
| ✅ **Firestore `onSnapshot`** (temps réel) | Partie, chat (`Messages_Chat`), combat (`Combat_VTT`, `Combat_Cerveau`, `Combat_Journal`), lieux, régions… |
| ✅ **Transactions `runTransaction`** | Voyages, expéditions, camp, création de POI, numéros de boîtes. `voyage_groupe.js` réessaie en plus sur `failed-precondition` et `aborted`. |
| ✅ **`writeBatch`** | Combat : l'état, le journal et les intentions sont publiés en un seul lot (`depot_firestore.js`). |
| ❌ **WebSockets** | Aucun. La seule connexion directe est le WebRTC de la voix. |
| Transport | Firestore en `experimentalAutoDetectLongPolling` pour éviter une minute d'attente sur iPad (`firebase-config.js`) |

### 5.3 Chef de groupe et permissions

- ❌ **Pas de chef de groupe.** Les décisions collectives passent par des **votes unanimes** : voyage, POI, nuit, conseil, abandon de mission.
- Il existe des **rôles techniques** temporaires :
  - le **cerveau du combat**, le poste qui ouvre le combat et qui seul publie (`regime_cerveau.js`, sans élection) ;
  - le **préparateur du combat du récit**, le poste qui a lancé le narrateur ; un autre poste qui a les clés reprend s'il disparaît (`combat_rp.js`) ;
  - le **créateur d'un POI** (`Createur`, `Pris_Le`) : un autre poste reprend après un délai (`reclamerCreationPoi`).
- L'**intendant** du camp est un rôle de jeu (PNJ), pas une permission.
- Les permissions par joueur se limitent à : jouer ses propres personnages ; incarner un personnage du camp (le dernier qui le prend le commande, `expedition.js`, `incarner`).

### 5.4 Déconnexions et reconnexions

- La **présence** : chaque poste écrit `Systeme_Parties/{p}/Presence/{joueur} = { Le, Joueur }` toutes les 60 s et au retour au premier plan. Un joueur est « connecté » si son dernier signe date de moins de 150 s (`camp.js:182`, `camp_pur.js:223`, `PRESENCE_MS`).
- Toute la vérité est dans Firestore : un poste qui revient relit l'état et reprend. Le voyage est rejoué à partir de `Debut_Marche`, le combat à partir de `Combat_Cerveau`.
- La voix se reconnecte d'elle-même (`vocal.js`).

### 5.5 Déplacement synchronisé d'un groupe de trois joueurs

Une bonne partie de l'existant est réutilisable :
- `Voyage_Groupe` est déjà **un document partagé** contenant le tracé, les étapes et un horodatage de départ ; chaque poste anime à partir de la même horloge.
- Le vote unanime et les transactions évitent qu'un voyage avance deux fois.

**À ajouter :**
- des **rôles dans le voyage** (le guide qui choisit la route, l'éclaireur qui révèle, le troisième joueur) ;
- un **tracé calculé sur des données** (graphe de routes ou grille de coûts) plutôt que sinusoïdal ;
- une **découverte progressive** écrite le long du tracé (section 6) ;
- un **poste écrivain unique** pour les étapes, comme le cerveau du combat.

### 5.6 Éviter les conflits

1. **Un seul écrivain par flux** : le modèle du combat (`depot_firestore.js`), plutôt que des transactions concurrentes sur le gros document de partie.
2. **Sortir les flux chauds** du document `Systeme_Parties/{p}` vers des sous-documents. Aujourd'hui `Camp`, `Expedition`, `Voyage_Groupe`, `Mission_En_Cours`, `Position_Groupe`… sont **tous dans le même document**, ce qui multiplie les conflits de transaction (déjà constaté en v313).
3. Des **identifiants d'étape** (`Voyage_Groupe.Id`, `cleAnimation`) pour rendre chaque avancée idempotente : c'est déjà le cas.

### 5.7 Systèmes à adapter

`voyage_groupe.js` (tracé, rendu, données), `terrains_regionaux.js`, `environnement_mj.js` (position mondiale), `expedition.js` et `camp_pur.js` (rayon du camp en coordonnées mondiales), `deplacement_camp.js`, `villages_regionaux.js` et `poi_creation.js` (positions), `cartes_regionales.js` et `loupe_cartes.js` (rendu en tuiles).

---

## 6. Brouillard de guerre et reconnaissance

| Question | Réponse |
|---|---|
| Brouillard de guerre sur les cartes | ❌. Les « nuages » posés sur les cartes régionales ont été retirés en v286 (`nuages_realistes.js`) ; seule reste la traversée animée. |
| Brouillard en combat | 🟡 Pas de brouillard, mais une **ligne de vue** qui conditionne certaines compétences (`moteur_pur.js`, `ligneDeVue`, `cerveau_combat.js`). L'« œil d'or » montre les murs et le terrain difficile (`Plateau.js`). |
| Données de découverte | ❌. Seul `Monde_Lieux.Decouvert_Par` (identifiant de la partie qui a créé le POI) existe, et il **n'est pas utilisé pour filtrer**. |
| Découvertes individuelles ou collectives | Sans objet. Tous les lieux de `Monde_Lieux` (régions 1 à 13) sont **chargés et affichés pour toutes les parties et tous les joueurs** (`villages_regionaux.js:972`). Le monde est partagé entre les parties. |
| Statistiques de perception | 🟡 Les 6 caractéristiques (Force, Dextérité, Constitution, Intelligence, Sagesse, Charisme) existent. La Sagesse est citée pour la perception dans la table des blessures (`blessures.js:95`). **Aucune statistique d'exploration.** |
| Compétences de reconnaissance | 🟡 La **tâche Éclaireur** du camp (Constitution) : repérer un lieu près du camp, réduire le risque de la route (`camp_pur.js`, `TACHES.eclaireur`). Pas de compétence de héros. |

### 6.1 Intégration proposée

**Visibilité naturelle autour du groupe :**
- Prendre un rayon de vue en unités du monde, modulé par le terrain (forêt −, colline +), l'altitude, la météo et la nuit.
- À chaque pas, calculer les tuiles ou cellules vues et les ajouter à l'ensemble découvert de la partie.

**Reconnaissance par un troisième joueur :**
- Pendant le voyage, il dispose d'un budget de reconnaissance par jour, calculé d'après une caractéristique (Sagesse ou Constitution, à décider).
- Il désigne un point dans un rayon maximal autour du groupe ; une zone circulaire s'y découvre.
- L'action est un document d'intention (`Voyage_Groupe.Reconnaissances`), validé par l'écrivain unique.

**Données de terrain nécessaires :** occultation par cellule (forêt dense, relief), altitude ou « bonus de point haut », types de terrain, lieux portant un drapeau `secret` et une condition de révélation.

**Stockage :** un masque de découverte par partie, en bits par cellule de 512 px (ou plus fine), découpé en blocs. Par exemple `Systeme_Parties/{p}/Decouverte/{bloc}` = une chaîne en base64 de 64 × 64 cellules. C'est léger et synchronisable.

### 6.2 Protéger les lieux secrets

C'est **impossible avec l'architecture actuelle** : tout compte validé lit toute la base, et les images sont publiques.

Il faudrait :
1. **séparer les lieux** dans des documents dont la lecture dépend de la découverte, ce qui demande des règles Firestore par partie, ou une copie « révélée » par partie ;
2. faire **écrire les découvertes par un serveur** (Cloud Function ou Worker), jamais par le client ;
3. **ne pas publier les tuiles** des zones secrètes dans la version publique, ou les servir par des URL signées. Une tuile publique se télécharge sans le jeu ;
4. ne jamais envoyer au client une liste complète des lieux avec leurs coordonnées.

---

## 7. Terrains et environnement

**Constat général :** le jeu n'a **aucune donnée structurée de terrain**. Le terrain est **dans l'image**, et une IA le lit à la demande :
- **MIA_TERRAIN** (`environnement_mj.js`) découpe un carré de 25 % de la hauteur de la carte autour du groupe et le fait décrire par Gemini ;
- le résultat est gardé dans `Systeme_Parties.Analyse_Terrain = { Cle: "region:x:y", Descriptif, … }` et refait quand le groupe bouge.

Deux systèmes de mots-clés réinterprètent ensuite ce texte :
- `poi_catalogue.js` : foret, plaine, colline, montagne, marais, desert, cote, riviere, lac, route ;
- `camp_pur.js`, `BAREME_TERRAINS` : la jauge des ressources naturelles selon le terrain.

| Élément | Existe ? | Représentation et stockage | Influence en jeu | Ce que l'éditeur pourrait faire |
|---|---|---|---|---|
| Forêts | 🟡 | Mot lu par l'IA ; `Monde_Lieux.Terrain_Village` (texte) | Pondère le tirage des POI (×3 / ×0,25) ; jauge des ressources 80 à 100 | Peindre des polygones ou une couche raster « forêt », avec densité et occultation |
| Plaines | 🟡 | Idem | POI ; jauge 60 à 80 | Idem |
| Montagnes | 🟡 | Idem | POI ; jauge 40 à 60 | Zone + altitude ; coût élevé ou infranchissable |
| Collines | 🟡 | Idem | POI ; jauge 40 à 60 | Zone + bonus de vue |
| Rivières | 🟡 | Idem (« riviere ») | POI ; jauge 80 à 100 | Polylignes ; obstacle hors gué ou pont |
| Mers | 🟡 | « cote » ; en creux, ce qui sort du praticable | Rien de plus | Polygone d'eau infranchissable ; côte |
| Routes | 🟡 | Mot-clé « route » du catalogue POI ; **pas de tracé** | POI « passages et routes » | Polylignes avec bonus de vitesse ; à utiliser pour le calcul d'itinéraire |
| Chemins | ❌ | Les « routes compliquées » sont un dessin aléatoire, pas une donnée | — | Polylignes secondaires |
| Ponts | ❌ | Types du catalogue POI (passages) seulement | — | Points de franchissement sur les rivières |
| Marécages | 🟡 | « marais » ; jauge 30 à 50 | POI | Zone avec un coût élevé |
| Zones infranchissables | 🟡 | En creux : hors des polygones praticables (`Cartes_Regionales/{n}.Terrains`) | Destination refusée ; route moins bonne | Polygones « interdits » explicites |
| Altitude | ❌ | — | — | Raster de hauteur (tuiles 16 bits ou PNG) |
| Météo | ❌ | Une « tempête » est seulement un texte d'événement du camp | — | Zones climatiques et tables saisonnières |
| Jour / nuit | 🟡 | `Date_En_Jeu/actuelle = { Jour, Annee }`. **Un document global, partagé par toutes les parties.** La nuit n'existe que comme étape du voyage. Pas d'heure. | La date avance d'un jour par nuit de voyage | À rendre propre à chaque partie (`Systeme_Parties.Date`), puis ajouter l'heure |
| Niveau de danger | 🟡 | `Monde_Lieux.Niveau_De_Securite` ∈ {Inconnue, Faible, Moyenne, Élevée, Cauchemar} ; difficulté des tâches (normale ou difficile) | Envoyé à l'IA ; pas de calcul | Zones de danger mondiales qui pilotent rencontres et niveau des monstres |
| Territoires des factions | ❌ | Texte dans `lore_ivalis.js` et dans les descriptifs ; `Camp.Reputation_Regions` (score par région) ; `Monde_Lieux.Reputations` | Narration ; réputation par région | Polygones de factions avec leur influence |

---

## 8. Points d'intérêt

### 8.1 Un système générique, pas un système par type

✅ **Tous les lieux sont dans la même collection `Monde_Lieux`.** Leur nature est portée par des champs :
- `Type_Lieu` (« Village », ou le type tiré dans le catalogue) ;
- `Famille_POI` ;
- `Origine` (« POI », « Mission » ; absent pour un village posé en DEV).

Ils ont deux annexes :
- **`Monde_Batiment`** : les bâtiments d'un lieu (`ID_Lieu`) ;
- **`Monde_PNJ`** : les PNJ d'un lieu ou d'un bâtiment (`ID_Lieu`, `ID_Batiment`).

Les lieux sont **créés de deux façons** :
1. **les villages en DEV** (`villages_regionaux.js`) : on pose des pastilles, puis MIA_VILLAGE invente le texte et dessine le calque ;
2. **les POI en jeu** (`poi_creation.js`) : une graine est tirée du catalogue, puis MIA_POI invente le lieu, l'illustre et crée ses bâtiments.

**Structure exacte d'un lieu**, reprise de `poi_creation.js:157` (valeurs fictives) :

```json
{
  "Nom_Du_Lieu": "Thalassé",
  "Description_Global": "Un hameau de pêcheurs accroché à une crique…",
  "Niveau_De_Securite": "Moyenne",
  "Peuple_Dominant": "Humains",
  "Type_Lieu": "Village de pêcheurs",
  "Famille_POI": "Habitats",
  "Graine_POI": { "famille": "habitat", "type": "village_pecheurs", "variante": "accroché à une crique", "etat": "…", "ambiance": "…", "accroche": "…" },
  "Accroche_MJ": "Une piste unique pour le narrateur…",
  "Visuel_Village": "description en anglais pour le dessin",
  "Prompt_Image": "…",
  "Reputations": {},
  "Stigmates": "…",
  "URL_Cloudinary": "https://res.cloudinary.com/<compte>/image/upload/q_auto,f_auto/v…/Lieux/….png",
  "URL_Calque_Region": "https://res.cloudinary.com/<compte>/image/upload/…/Villages_Regions/….png",
  "Calque_Plein": true,
  "Carte_Regionale": 12,
  "Position_Region": { "x": 0.41235, "y": 0.66012, "taille": 0.04 },
  "Origine": "POI",
  "Mission_Guilde": "<id de mission, si Origine = Mission>",
  "Decouvert_Par": "<id de partie>",
  "Cree_Le": 1760000000000,
  "Terrain_Village": "forêt clairsemée (villages DEV uniquement)"
}
```

- Identifiant d'un lieu : `L_<5 chiffres>_<Nom_Nettoye>`.
- Bâtiment : `Monde_Batiment/B-<6 chiffres> = { ID_Batiment, ID_Lieu, Nom_Batiment, Description_Details, Stigmates, URL_Cloudinary }`.

Le **catalogue** (`poi_catalogue.js`, résumé dans `CATALOGUE_POI.md`) : 11 familles, 114 types, 470 variantes, 7 états, 28 ambiances, 40 accroches. Chaque type porte `poids`, `terrains`, `regions` (multiplicateurs par région) et `batiments: [min, max]`.

**Interaction avec le jeu :**
- le lieu est affiché en calque sur la carte, avec une bulle à son nom ;
- il peut être une destination de voyage ;
- `Lieu_Actuel` prend son identifiant quand le groupe y arrive ;
- sa fiche, ses bâtiments et ses PNJ sont envoyés au narrateur ;
- les lieux à moins de 3 jours de marche sont cités au narrateur, avec leur direction (`environnement_mj.js`, `lieuxProches`).

### 8.2 Par catégorie demandée

| Catégorie | État | Comment c'est représenté aujourd'hui | Fichiers |
|---|---|---|---|
| Villes | 🟡 | **Pas comme lieux.** Volcanisse (4) et Arcaï (9) sont des numéros de région sans carte, avec un lore propre. MIA_POI interdit explicitement les villes (règle 3). | `cartes_regionales.js`, `lore_ivalis.js`, `poi_creation.js` |
| Villages | ✅ | `Monde_Lieux`, `Type_Lieu: "Village"`, posés en DEV ou nés d'un POI de la famille Habitats | `villages_regionaux.js`, `poi_catalogue.js` |
| Camps | ✅ / 🟡 | Le **camp du clan** est dans `Systeme_Parties.Camp`, avec `Position` (pas dans `Monde_Lieux`). Les camps de nomades, de réfugiés, etc. sont des types de POI. | `camp_pur.js`, `camp.js`, `poi_catalogue.js` |
| Grottes | 🟡 | Types du catalogue (nature remarquable, dangers) → `Monde_Lieux` | `poi_catalogue.js` |
| Donjons | 🟡 | Pas de donjon multi-salles : des ruines et souterrains dans le catalogue ; le type de rencontre « ruines » | `poi_catalogue.js`, `rencontres_recit.js` |
| Temples, sanctuaires | 🟡 | Famille « Lieux sacrés » → `Monde_Lieux` (+ bâtiments) | `poi_catalogue.js` |
| Ruines | 🟡 | Famille « Ruines » → `Monde_Lieux` | `poi_catalogue.js` |
| Marchands | 🟡 | Pas d'entité marchand. La famille « Activités et commerce » existe. Le commerce du camp a été retiré en v538 ; on vend le chariot en RP, et l'IA détecte la vente (`EXPEDITION.detecterVente`). | `poi_catalogue.js`, `expedition.js` |
| Guildes | ❌ | Le Hall de guilde et le tableau des missions ont été retirés (CLAN_NOMADE.md, étape 1). Le nom de fichier `missions_guilde.js` est resté. | `missions_guilde.js` |
| Lieux de mission | ✅ | `Mission_En_Cours` porte `Lieu_Id`, `Lieu_Position`, `Region`. Si le lieu n'existe pas, il est créé par `poi_creation.js` avec `impose` (nom gardé, `Origine: "Mission"`). | `missions_guilde.js:265-292`, `tache_en_cours.js`, `camp_pur.js` (`placePresDuCamp`) |
| Ressources naturelles | 🟡 | Une seule **jauge 0–100 au camp** (`Camp.Ressources.Jauge`), estimée d'après le terrain lu par l'IA. Pas de gisements cartographiés. | `camp_pur.js` |
| Zones de chasse | ❌ | La tâche « Chasseur / Cueilleur » produit des ressources sans aucune géographie | `camp_pur.js` |
| Rencontres aléatoires | 🟡 | La chance de POI par jour, plus la décision du narrateur, plus les tables d'apparition des combats. Aucune zone. | `voyage_groupe.js`, `combat_rp.js`, `apparitions.js` |
| Lieux secrets | ❌ | Aucun champ « secret » ; tout est visible | — |

### 8.3 Création, modification et suppression par l'éditeur

- **Créer** : écrire un document `Monde_Lieux` avec les champs ci-dessus. Le calque (`URL_Calque_Region`) devient inutile si le dessin est **dans les tuiles** : prévoir `Calque: null`, ou un nouveau champ `Dans_Les_Tuiles: true`.
- **Modifier** : mettre à jour les champs ; une position se déplace en écrivant les coordonnées mondiales et, pendant la transition, la position régionale recalculée.
- **Supprimer** : supprimer le lieu, puis ses `Monde_Batiment` et `Monde_PNJ`. Attention aux références dans les parties (`Lieu_Actuel`, `Mission_En_Cours.Lieu_Id`, `Suiveurs`) : il faut un contrôle avant suppression. Le jeu gère déjà le cas d'un lieu disparu (`Position_Groupe.Attente`).
- Ajouter des champs **`Statut_Edition`** (brouillon / publié), **`Version`** et **`Secret`**.

---

## 9. PNJ, créatures et factions

### 9.1 PNJ (`Monde_PNJ`)

✅ Structure de création (`ia_master.js:835`) :

```json
{
  "Nom_PNJ": "Méliandre", "Race": "Humain", "Occupation": "Pêcheuse",
  "Description_Physique": "…", "Secret_Mental": "…", "Style_De_Parole": "…",
  "Statut": "Vivant",
  "ID_Lieu": "L_01234_Thalasse", "ID_Batiment": "B-123456",
  "ID_Partie": "<id de partie>", "URL_Cloudinary": "", "Tenue": { "…": "…" },
  "Version_Creation": 538
}
```

- Identifiant : `PNJ_<4 chiffres>_<Nom>`. Thémès a un identifiant par partie : `PNJ_THEMES_<partie>`.
- **Région :** seulement à travers leur lieu (`ID_Lieu` → `Monde_Lieux.Carte_Regionale`).
- **Coordonnées :** ❌ aucune en propre.
- **Déplacement :** 🟡 ils ne bougent qu'en devenant **suiveurs** (`Systeme_Parties.Suiveurs`, `groupe.js`) ou **membres du camp** (`Camp.Membres`). Ils voyagent alors avec le groupe. Il n'y a pas d'agenda dans le monde.
- **Relations et affinités** (« fils invisibles », `social.js`, `social_pur.js`, `grimoire_liens.js`), par partie :
  - `Systeme_Parties/{p}/Liens/{de~vers}` : axes confiance, respect, attachement, dette, crainte, familiarité ;
  - `Ames/{id}` : la personnalité ;
  - `Souvenirs/{id}` ;
  - `Social/etat` ;
  - `Evenements_Sociaux/{n}`.
- **Recrutement** (`recrutement.js`, `groupe.js`, `camp_pur.js`) :
  - recrues invitées en RP, mercenaires payés, personnages achetés ;
  - leur moral de départ dépend de la façon dont ils arrivent (60, 40 ou 100) ;
  - ils deviennent des membres `Camp.Membres[id] = { Type, Nom, Tache, Moral, … }`.

### 9.2 Créatures

- **`Monstres_Modeles`** : les gabarits d'équilibrage par stature, rôle et niveau (PV, actions…).
- **`Monstres`** : les instances créées pour un combat (portrait, pion, PV…). Voir `monstres.js`, `monstres_competences.js`, `monstres_ia.js`.
- Ennemis de combat :
  - créés au vol par MIA_ENNEMIS d'après le récit, **la région et les peuples d'Elyria** (texte) ;
  - la composition est tirée dans `apparitions.js` (4 apparitions, des cas pondérés, leader, renforts).
- **Région :** ❌ pas de lien de données. Seule l'IA tient compte de la région.
- **Zones d'apparition :** ❌ sur les cartes. ✅ en combat seulement (`Combat_VTT.Tuiles_Spawn_Ennemis`, posées par MIA_SPAWN).
- **Tables de rencontre :** 🟡 tables de **composition** (`apparitions.js`, réglables dans Paramètres > Apparitions), **pas** de tables par zone.

### 9.3 Factions

❌ **Aucune entité faction.** Elles existent seulement dans le lore (Confrérie de la Cendre, l'Ordre d'Ivalis, pirates, Arcaï contre Volcanisse…), dans `lore_ivalis.js` et les descriptifs de région.

Il y a de la réputation, mais **par région** (`Camp.Reputation_Regions`) et **par lieu** (`Monde_Lieux.Reputations`).

### 9.4 Ce qui pourrait s'éditer depuis la carte

- La place d'un PNJ fixe : rattachement à un lieu ou à un bâtiment, plus éventuellement une position propre.
- Des **territoires de faction** (polygones, avec influence et relations).
- Des **zones de rencontre** : région ou polygone, tables pondérées (gabarits, peuples, statures), niveau, conditions de jour, de nuit et de saison.
- Des **zones d'apparition** et des **repaires**.
- Le **peuple dominant** par zone, aujourd'hui en texte.

---

## 10. Missions et narration IA

### 10.1 Missions et tâches

- **Génération :**
  - **MIA_TACHE** détecte dans le RP qu'une tâche vient d'être acceptée (`camp_pur.js`, `promptDetectionTache`) ;
  - le **conseil du camp** peut aussi en créer une (`tacheDuSujet`, `conseil.js`) ;
  - le contenu, le plan caché et le suivi viennent de `missions_guilde.js` (`promptMissions`, `promptPlan`, `suivreApresMJ`).
- **Stockage :**
  - une seule tâche active à la fois : `Systeme_Parties.Mission_En_Cours = { Id, Titre, Difficulte, Region, Lieu_Id, Lieu_Position, Plan, Avancement: { Etapes, Journal }, … }` ;
  - les tâches finies vont dans `Systeme_Parties/{p}/Missions_Terminees/{id}`.
- **Lien à la carte :**
  - ✅ **une région** et **un lieu** (`Lieu_Id`), et une **position** (`Lieu_Position`) ;
  - les lieux hors du camp sont placés près de lui (`placePresDuCamp`, à 0,08–0,2 du camp dans sa région) ;
  - une marque est affichée sur la carte (`marqueMission`).
- **Récompenses** : tirées à la création (drachmes, ressources, XP, moral) et versées dans la caisse du camp.

### 10.2 Gemini dans la narration

- `window.fetchGemini(usage, corps, options)` (`cles_gemini.js`) prend 2 clés possibles et un modèle selon l'usage. Le modèle du narrateur est réglable (`ivalis_MJ_MODELE`).
- Le **narrateur** (`ia_master.js`) reçoit à chaque réponse (assemblage vers `ia_master.js:2660-2715`) :
  - l'historique du chat (`Messages_Chat`) et le résumé du récit précédent (`Recit_Precedent`) ;
  - la fiche du lieu actuel, ses bâtiments et ses PNJ (requêtes `Monde_PNJ` par `ID_Lieu` / `ID_Batiment`) ;
  - **`contexteEnvironnementMJ`** (`environnement_mj.js`, détail en 10.3) ;
  - `contexteMissionMJ` (la tâche en cours et son plan caché) ;
  - le contexte de l'expédition et du chariot (`EXPEDITION.contexteExpeditionMJ`) et celui du camp ;
  - les rencontres récentes, à éviter (`rencontres_recit.js`) ;
  - les instructions éditables dans la collection `Cerveau_IA` (Paramètres > Instructions IA).
- Beaucoup d'**IA spécialisées** :
  - MIA_COMBAT, MIA_CHAMP_DE_BATAILLE, MIA_ENNEMIS, MIA_TERRAIN_COMBAT, MIA_SPAWN (combat) ;
  - MIA_TERRAIN, MIA_POI, MIA_VILLAGE (monde) ;
  - MIA_TACHE, MIA_RENCONTRES, MIA_MORT, MIA_Batiment ;
  - la détection des ventes.

### 10.3 Contexte géographique transmis

Il est construit par `contexteEnvironnementMJ` :

- **Dans la nature :**
  - la région ;
  - la position en mots (« dans le nord-est de la région ») et en `x, y` de 0 à 1 ;
  - **le terrain lu par l'IA sur l'image** ;
  - les lieux connus à moins de 3 jours, avec leur direction et le temps de marche ;
  - la consigne : aucun bâtiment inventé.
- **Dans un lieu :** le nom du lieu, et la consigne de rester centré sur lui.
- **Toujours :** le descriptif RP de la région (`Cartes_Regionales/{n}.Description`), son lore (`loreDeLaRegion`), et les consignes d'époque (Antiquité) et de maîtrise du jeu.

### 10.4 Événements d'exploration et combats

- **Événements :** POI et haltes de dialogue (section 4.5), plus le narrateur. ❌ **Aucun événement prédéfini** placé sur la carte. Le catalogue POI ne fournit que des **graines** ; les accroches sont tirées au sort.
- **Déclenchement d'un combat :** le verdict de MIA_COMBAT après la réponse du narrateur ; le bouton COMBATTRE ; la préparation par un seul poste (`combat_rp.js`).
- **Cartes tactiques :** **générées par l'IA à chaque combat** :
  1. MIA_CHAMP_DE_BATAILLE décrit le lieu d'après les 15 derniers messages et le contexte ;
  2. l'image est dessinée selon le style « Style map crea » de `Cerveau_IA` et envoyée dans `Combats/Cartes` sur Cloudinary ;
  3. MIA_TERRAIN_COMBAT repère sur l'image les murs, les zones infranchissables et le terrain difficile ;
  4. MIA_SPAWN place les points d'apparition ;
  5. le tout est écrit dans `Combat_VTT/{partie}` (`URL_Map`, `Taille_Hex`, `Tuiles_Murs`, `Tuiles_Difficiles`, `Tuiles_Supprimees`, `Tuiles_Spawn_Ennemis`).
  
  S'il n'y a pas de dessin, la carte de l'arène sert de repli.

### 10.5 Ce que l'éditeur pourrait apporter au contexte de l'IA

- **Le terrain exact sous le groupe et autour de lui**, calculé à partir des données. Il remplacerait MIA_TERRAIN (un appel Gemini d'image en moins, et pas d'erreur de lecture).
- Les **éléments nommés proches** : rivière, route, col, pont, forêt nommée, avec direction et distance.
- La **faction** qui contrôle la zone, le **niveau de danger**, la **météo** et l'**heure**.
- Les **lieux découverts** seulement, filtrés par la partie.
- Pour les combats : un **gabarit de carte tactique** par type de terrain, ou la tuile de la carte du monde sous le groupe comme référence de style.

---

## 11. Firebase et Firestore

### 11.1 Collections

Cette liste est relevée dans le code par recherche des chemins `doc(db, …)` et `collection(db, …)`. Le nombre entre parenthèses compte les occurrences.

| Collection | Rôle |
|---|---|
| `Comptes/{uid}` (5) | Compte : Nom, Email, Statut, Role, ID_Joueur |
| `Noms_Utilisateurs/{nom}` (2) | Unicité des noms |
| `Joueurs/{P_xx}` (5) | Joueur et son Uid |
| `MDP_Nouvelle_Partie/config` (1) | La « Clé de Rune », lisible seulement par un compte validé |
| `Personnages/{id}` (49) | Fiche de héros (ou de PNJ incarné). Sous-collection `Competences/{id}`. |
| `Caracteristiques` (5), `Classes`, `Monde_Races` (6) | Référentiels de règles |
| `Monde_PNJ/{id}` (41) | PNJ (section 9) |
| `Monde_Lieux/{id}` (13) | Lieux (section 8). **Partagés entre toutes les parties.** |
| `Monde_Batiment/{id}` (16) | Bâtiments |
| `Monstres_Modeles`, `Monstres` | Gabarits et instances de créatures |
| `Systeme_Parties/{partie}` (~100) | **La partie** (11.2), avec ses sous-collections : `Presence`, `Liens`, `Ames`, `Souvenirs`, `Social`, `Evenements_Sociaux`, `Discussions`, `RP_Prives/{id}/Messages`, `Missions_Terminees`, `Guilde`, `Journal_Combat`, `Combat_Cerveau`, `Combat_Journal`, `Combat_Intentions` |
| `Messages_Chat` (27) | Le chat du récit |
| `Recits_Chapitres`, `Recits_Textes`, `Chroniques_Partie` | Le livre du récit |
| `Combat_VTT/{partie}` (20) | Plateau tactique (carte, grille, murs, pions) |
| `Combat_Effets` (7) | Effets de combat |
| `Date_En_Jeu/actuelle` (6) | Date en jeu, **globale** |
| `Carte_Monde/Regions`, `Carte_Monde/Groupe` | Polygones de l'ancienne carte et voisinages ; réglages du voyage (tailles des pions, chance de POI, décalages) |
| `Carte_Livre/Zones` | Zones cliquables de la carte du livre |
| `Cartes_Regionales/{n}` | Fiche de chaque région |
| `Cerveau_IA` (4) | Instructions IA éditables |
| `Depenses_MJ`, `Depenses_MJ_Compteur` | Suivi des coûts IA |
| `Vocal`, `Vocal_Config` | Signalisation de la voix |

D'autres noms reviennent une ou deux fois (`Objets`, `Talents`…) : à confirmer dans la console Firebase.

### 11.2 Le document de partie (le plus important)

`Systeme_Parties/{partie}` réunit presque tout l'état de jeu. Exemple anonymisé et réduit :

```json
{
  "Lieu_Actuel": "",
  "Position_Groupe": { "Region": 12, "x": 0.4421, "y": 0.6013 },
  "Analyse_Terrain": { "Cle": "12:0.442:0.601", "Descriptif": "Lande rase, une rivière au sud…" },
  "Voyage_Groupe": {
    "Id": "V…", "Type": "region", "Etat": "marche", "Initiateur": "P_01",
    "Votants": [{ "id": "P_01", "nom": "…" }], "Votes": { "P_01": true },
    "Depart": { "Region": 12, "x": 0.31, "y": 0.52 }, "Arrivee": { "Region": 12, "x": 0.55, "y": 0.70 },
    "Trace": [{ "x": 0.31, "y": 0.52 }, "… 72 points …"], "Aspect": 1.42, "Longueur": 0.29,
    "Jours": 3, "Etapes": [0.33, 0.66, 1], "Jour": 1, "Debut_Marche": 1760000000000, "Duree_Marche_Ms": 2600,
    "Poi_Prevu": { "Id": "P…", "f": 0.21, "x": 0.38, "y": 0.57 }
  },
  "Suiveurs": [{ "id": "PNJ_…", "etat": "avec" }],
  "Camp": {
    "Position": { "Region": 12, "x": 0.30, "y": 0.51 },
    "Caisse": 120, "Provisions": 40, "Entretien": 3,
    "Ressources": { "Jauge": 72, "Terrain": "plaine", "Estimee_Le": 1760000000000 },
    "Membres": { "PNJ_THEMES_…": { "Type": "pnj", "Nom": "Thémès", "Tache": null, "Moral": 60, "Narrateur": true } },
    "Intendant": "…", "Reputation_Regions": { "12": 5 }, "Deplacements_Passes": []
  },
  "Expedition": { "…": "…", "Chariot": 10, "Chariot_Depart": 10 },
  "Mission_En_Cours": { "Id": "T_…", "Titre": "…", "Region": 12, "Lieu_Id": "L_…", "Lieu_Position": { "x": 0.6, "y": 0.4 } },
  "Bourses_Joueurs": { "P_01": 0 },
  "Rencontres_Recentes": [{ "numero": 4, "titre": "…", "rencontres": [{ "type": "negociation", "resume": "…" }] }],
  "Recit_Precedent": "…"
}
```

Une fiche de région, `Cartes_Regionales/{n}` :

```json
{
  "Numero": 12, "Nom": "La crique du Pendu",
  "Image": "https://res.cloudinary.com/<compte>/image/upload/q_auto,f_auto/v…/….png",
  "Description": "Descriptif RP de la région…",
  "Titre": { "x": 0.5, "y": 0.09, "taille": 0.075 },
  "Aspect": 1.42,
  "Terrains": { "1": { "Numero": 1, "Points": [{ "x": 0.12, "y": 0.20 }, { "x": 0.80, "y": 0.18 }, { "x": 0.75, "y": 0.90 }] } },
  "Prochain_Terrain": 2
}
```

Les zones du livre, `Carte_Livre/Zones` (et sur le même modèle `Carte_Monde/Regions`, en pixels 3840 × 2160, avec en plus `Voisins`) :

```json
{ "Prochain_Numero": 12,
  "Zones": { "1": { "Numero": 1, "Points": [{ "x": 210, "y": 140 }, { "x": 430, "y": 150 }, { "x": 400, "y": 330 }] } } }
```

### 11.3 Relations

```
Comptes ─ID_Joueur→ Joueurs ←ID_Joueur─ Personnages
Systeme_Parties ─Position_Groupe.Region / Camp.Position.Region→ Cartes_Regionales (numéro)
Systeme_Parties ─Lieu_Actuel / Mission_En_Cours.Lieu_Id→ Monde_Lieux
Monde_Lieux ─Carte_Regionale→ Cartes_Regionales ; Monde_Batiment.ID_Lieu → Monde_Lieux
Monde_PNJ ─ID_Lieu / ID_Batiment→ Monde_Lieux / Monde_Batiment ; ─ID_Partie→ Systeme_Parties
Carte_Livre/Zones (numéro de zone) ─ZONE_VERS_REGION (dans le code)→ Cartes_Regionales
Combat_VTT/{partie} ↔ Systeme_Parties/{partie}
```

### 11.4 Sauvegarde

| Donnée | Comment |
|---|---|
| Parties | Un document par partie, plus ses sous-collections, mis à jour en continu. Il n'y a pas de « sauvegarde » explicite : c'est l'état vivant. |
| Positions | Section 3.3 |
| Découvertes | ❌ |
| Règles de sécurité | Section 1.8 |
| Cloud Functions | ❌ (`firebase.json` ne déclare que les règles) |
| Versions des données | 🟡 seulement `Monde_PNJ.Version_Creation` (la version du jeu à la création), quelques marqueurs de migration (`Calque_Plein`) et le versionnement du **code** (`version.json`, `?v=`). Aucun schéma versionné, aucune migration outillée. |
| Sauvegardes automatiques | ❌ rien dans le dépôt (pas d'export planifié, pas de script). Les sauvegardes gérées de Firestore ne sont pas vérifiables depuis le code : **à contrôler dans la console Firebase.** |

### 11.5 Publier depuis une application externe, de façon sûre

- **À éviter :** se connecter avec le SDK client et un compte joueur. Ça marcherait, puisque les règles autorisent tout compte validé, mais n'importe quel joueur pourrait faire de même.
- **Recommandé :**
  1. Un petit **service serveur de publication** : une Cloud Function (offre Blaze) ou un Cloudflare Worker utilisant un compte de service Firebase.
     - L'éditeur s'y authentifie avec un **compte Firebase admin**, en envoyant un jeton d'identité vérifié côté serveur (`Role == "admin"` dans `Comptes`, ou mieux une *custom claim* `admin`).
     - Le service écrit les documents de carte avec le **SDK Admin**, qui passe outre les règles.
  2. Ou, plus simple au début, utiliser le **SDK Admin directement dans l'éditeur** (Node/Electron), avec la clé du compte de service sur ce seul PC Windows. Elle doit être stockée hors du dépôt et chiffrée par le système (DPAPI ou le trousseau Windows).
  3. **Durcir les règles** : les collections de monde publiées (`Monde_Cartes`, `Monde_Lieux`…) en **lecture seule** pour les joueurs, écrites uniquement par le serveur.

---

## 12. Cloudinary et gestion des images

### 12.1 Intégration

✅ Cloudinary est utilisé **sans SDK**, par `fetch` direct vers l'API REST, signé **dans le navigateur** :
- la signature SHA-1 de `folder=…&timestamp=…` (ou `public_id=…`) concaténé au secret ;
- le secret est lu dans `localStorage.ivalis_CLOUDINARY_API_SECRET`.

Les **clés sont saisies par les joueurs** dans les Paramètres et vivent dans le `localStorage` de chaque appareil : `ivalis_CLOUDINARY_CLOUD_NAME`, `…_API_KEY`, `…_API_SECRET`, plus `ivalis_GEMINI_API_KEY`, `ivalis_GEMINI_API_KEY_2` et `ivalis_OPENAI_API_KEY`.

### 12.2 Fichiers qui appellent l'API Cloudinary

`app.js`, `ia_master.js`, `villages_regionaux.js`, `combat_rp.js`, `illustration_competence.js`, `objets_ia.js` ; `poi_creation.js` passe par les fonctions de `villages_regionaux.js` et `illustrations_recit.js`.

Une quarantaine de fichiers contiennent des **URL Cloudinary en dur** : images d'interface, cartes, boutons, musiques…

### 12.3 Envoi, récupération, suppression

- **Envoi :** `POST https://api.cloudinary.com/v1_1/<cloud>/image/upload` avec `file` (URL OpenAI ou data URL base64), `api_key`, `timestamp`, `signature` et `folder` ou `public_id`.
  - Pour les images détourées, **deux envois** : l'original, qui sert à obtenir un lien lisible par le canvas (CORS) ; puis l'image détourée dans le navigateur, qui **écrase** le même `public_id`.
- **Récupération :** `secure_url`, réécrite avec des transformations (12.5) et **sauvegardée telle quelle dans Firestore**.
- **Suppression :** `POST …/image/destroy` signé (`ia_master.js:1478`, `supprimerImageCloudinary`). Le `public_id` est retrouvé à partir de l'URL (`idPublicCloudinary`).

### 12.4 Organisation des dossiers

`Accueil/Heros`, `Tokens`, `PNJ`, `Objets`, `Lieux`, `Batiments`, `Competences`, `Villages_Regions` (calques des villages et POI), `Combats/Cartes`, `Icones_Cartes`.

Les cartes du monde et les cartes régionales ont été envoyées à la main, à la racine. La musique est sur un **second compte Cloudinary** (vidéos mp4, `playlist.js`).

### 12.5 Transformations utilisées

| Paramètre | Rôle | Où |
|---|---|---|
| `q_auto,f_auto` | Compression automatique, format AVIF ou WebP | ~160 URL, et la plupart des URL écrites en base |
| `w_N,c_limit` | Réduction de taille | cartes 3072 et 900, pages de la carte du monde 1600, pions 700, combat 2200, boutons du camp 600, pions de voyage 500 (`redimensionnerImageCloudinary`, `reduireCloudinary`, `grimoire.js`, `reduite`) |
| `c_crop,x,y,w,h` | Rognage des avatars du camp | `camp_pur.js`, `urlRognee` |
| `c_fill,g_center,w_1250,h_1000` + `q_auto:best` | Format unique des illustrations | `illustration_competence.js:450` |
| `f_png` | Retour en PNG pour l'API d'édition d'OpenAI | `app.js`, `urlCloudinaryEnPng` |

### 12.6 Centralisation, IA, caches

- **Service centralisé :** ❌. Il y a une dizaine de copies de la logique d'envoi (signature, formulaire, `fetch`) et **cinq ou six fonctions** qui réécrivent les URL en supposant le format `/upload/` de Cloudinary.
- **Images générées par l'IA :** OpenAI produit le PNG, envoyé brut sur Cloudinary, parfois détouré (fond magenta → transparence, Canvas) puis renvoyé. Pour les calques de carte : un carré est découpé dans la carte, redessiné par l'IA, son centre fondu vers des bords transparents, et ses couleurs accordées à la couronne autour (`villages_regionaux.js`).
- **Caches :**
  - le code est versionné par `?v=N` ;
  - les images reçoivent leur version par l'URL Cloudinary (`v1234…`) et le CDN de Cloudinary ;
  - quelques caches en mémoire (`chargerImageCarteRegionale`) ;
  - ❌ **pas de Service Worker** ni de cache hors ligne.

### 12.7 Migration vers Cloudflare R2 et Sharp

1. **Un module unique d'adresse d'image** (`urlImage(cle, { largeur, format, rognage })`). Il remplacerait `redimensionnerImageCloudinary`, `reduireCloudinary`, `urlRognee`, `urlCloudinaryEnPng`, `reduite` et `idPublicCloudinary`, et saurait lire les **anciennes** URL Cloudinary comme les nouvelles.
2. **Un module unique d'envoi et de suppression**, derrière un **Worker Cloudflare** qui signe les envois vers R2 (URL présignées). **Les clés R2 ne doivent jamais aller dans le navigateur.** Le Worker vérifie le jeton Firebase.
3. **La compression :**
   - soit les **transformations d'images Cloudflare** (`/cdn-cgi/image/width=…,format=auto,quality=…`), qui couvrent `fit=scale-down`, `cover` + `gravity`, `trim` et `format=png` ;
   - soit **Sharp** à l'envoi : dans un Worker, ce n'est pas possible tel quel (Sharp est natif) ; il faut un service Node ou générer **plusieurs tailles en WebP** au moment de l'envoi.
   - Pour les **tuiles de l'éditeur**, Sharp est idéal, mais **côté éditeur** : les tuiles sont précalculées et n'ont besoin d'aucune transformation à la livraison.
4. **Le CORS** sur le bucket, pour le détourage et la découpe sur canvas.
5. **Les URL déjà en base** : garder Cloudinary en lecture pour l'existant, ou migrer (télécharger, renvoyer, réécrire les URL dans Firestore : `Monde_Lieux`, `Monde_PNJ`, `Personnages`, `Cartes_Regionales`…).

### 12.8 Publier les tuiles

- **Sur Cloudinary aujourd'hui :** c'est possible (envoi signé par `public_id` = `cartes/<monde>/<version>/<z>/<x>_<y>`, format `webp`), mais coûteux en nombre d'objets et en transformations. Il faut **désactiver `f_auto` et `q_auto`** sur les tuiles (WebP déjà optimisé) pour éviter une recompression et des raccords.
- **Sur R2 ensuite (recommandé) :** envoi direct par l'API compatible S3 depuis l'éditeur (clés R2 propres à l'éditeur, limitées au bucket), dans des **chemins immuables par version**, servi par un domaine Cloudflare avec un cache long (`Cache-Control: public, max-age=31536000, immutable`).

---

## 13. Intégration de l'éditeur externe

### 13.1 Communication entre l'éditeur et le jeu

Il n'y a pas d'appel direct : **le jeu et l'éditeur partagent des données publiées.**

```
Éditeur (Electron/Node, local)
  ├─ projet local : sources, calques, découpes Procreate, métadonnées
  ├─ compilation : Sharp/libvips → tuiles WebP + manifeste JSON
  ├─ envoi des tuiles → Cloudinary (au début) / R2 (ensuite)  [chemins versionnés, immuables]
  └─ publication des données → service de publication (Cloud Function / Worker, SDK Admin)
                                 → Firestore : Monde_Cartes/{version}, pointeur « publié », données de gameplay
Jeu (navigateur)
  └─ lit le pointeur « publié » → charge le manifeste → affiche les tuiles → lit les données de gameplay
```

### 13.2 Modules qui pourraient être partagés

Aujourd'hui, peu de modules sont directement importables par Node : beaucoup dépendent de `window`.

| Module | Partageable ? |
|---|---|
| `camp_pur.js` (ES module pur) | ✅ |
| `poi_catalogue.js`, `lore_ivalis.js` (IIFE) | 🟡 Ils s'attachent à `window` ; à convertir en modules ES ou à charger avec un faux `window` (les bancs le font déjà). |
| Géométrie : centroïde, test « point dans un polygone », distance aux segments, longueurs de polyligne, `pointA` | 🟡 Éparpillée dans `regions_carte.js`, `grimoire_carte.js`, `terrains_regionaux.js` et `voyage_groupe.js`. **À extraire dans un module pur commun** (`monde_pur.js`). |
| Constantes de jeu : `DISTANCE_JOUR`, tailles des POI, `RAYON` du camp, `BAREME_TERRAINS` | 🟡 À extraire dans ce même module ou dans un fichier de configuration partagé (JSON). |
| Le schéma des données | ❌ Il n'existe pas. **À écrire** : JSON Schema ou TypeScript, utilisé par l'éditeur et vérifié par un banc du jeu. |

**Pour éviter les duplications :** créer dans le dépôt du jeu un dossier `monde/` de **modules ES purs** (sans `window`, sans Firebase) : coordonnées, conversions, géométrie, schéma, nommage des tuiles. Le jeu les importe ; l'éditeur les consomme par un sous-module git, un paquet local ou une copie vérifiée par un banc de comparaison.

### 13.3 API nécessaires (service de publication)

| Point d'entrée | Rôle |
|---|---|
| `POST /publication/brouillon` | Créer une version brouillon (manifeste, liste de tuiles, données de gameplay) |
| `POST /publication/{version}/tuiles` | Obtenir des URL présignées (R2) ou des signatures (Cloudinary) pour l'envoi |
| `POST /publication/{version}/valider` | Contrôles : coordonnées, références, tuiles présentes, schéma |
| `POST /publication/{version}/publier` | Basculer le pointeur « publié », atomiquement |
| `POST /publication/retour/{version}` | Revenir à une version |
| `GET /publication/versions` | Historique |

Tous ces appels exigent un **jeton Firebase d'un admin**, vérifié côté serveur.

### 13.4 Authentification administrateur

- L'éditeur se connecte avec **Firebase Auth** (e-mail et mot de passe, le même compte admin que dans le jeu) et récupère un *ID token*.
- Le service vérifie ce jeton et le rôle. Il faut **ajouter des custom claims `admin`** pour ne pas dépendre d'un champ Firestore modifiable par erreur.
- **Ne pas réutiliser le « mode DEV »** du jeu comme mécanisme de droit : c'est un drapeau local sans contrôle.

### 13.5 Publier sans interrompre les parties

- Les tuiles sont **immuables et versionnées** : une nouvelle version ne remplace aucun fichier en place.
- Le **pointeur** (`Monde_Cartes/publie = { version, publie_le }`) change en dernier. Les clients le lisent **au chargement** et, au choix, peuvent l'écouter : dans ce cas, proposer « Nouvelle carte disponible » au prochain arrêt plutôt qu'un changement en pleine marche.
- Comme `mise_a_jour.js`, **ne jamais basculer en plein voyage ni en plein combat** : appliquer au prochain écran neutre.
- Les **positions des parties** restent valides si les coordonnées mondiales ne bougent pas (section 3.5).

### 13.6 Brouillon, version publiée, retour en arrière

- `Monde_Cartes/{version}` : manifeste, statut (`brouillon`, `valide`, `publie`, `archive`), auteur, date, notes, empreinte des tuiles.
- `Monde_Cartes/publie` : le pointeur.
- **Revenir en arrière** = changer le pointeur vers une version archivée, dont les tuiles sont toujours là.
- Les données de gameplay sont, elles aussi, **versionnées par la même clé** (`Monde_Donnees/{version}/…`) ou portent un champ `Version_Monde`.

### 13.7 Compatibilité des coordonnées

- **Un repère mondial figé** (section 3.5). Toute région porte sa transformation vers le monde.
- Un **banc de non-régression** : pour chaque lieu existant, sa position mondiale ne bouge pas d'une version à l'autre, sauf déplacement voulu.
- Pendant la transition, le jeu continue de lire `Position_Region` et `Position_Groupe` en fractions et convertit avec la transformation de la région.

### 13.8 Intégration progressive des régions

- Un drapeau par région : `Rendu: "image" | "tuiles"`. Le jeu garde l'affichage actuel des régions non migrées.
- **Retirer les listes codées en dur** :
  - la requête `in [1..13]` (`villages_regionaux.js:972`) ;
  - `ZONE_VERS_REGION` ;
  - `CARTES_REGIONALES_DEFAUT` et `NOUVELLES_CARTES_REGIONALES` ;
  - le lore indexé par numéro.
  
  Elles doivent venir du manifeste publié.

### 13.9 Tester une carte avant publication

- **Dans l'éditeur** : une prévisualisation qui réutilise les modules purs du jeu (calcul du trajet, coûts, visibilité).
- **Dans le jeu** : un **paramètre d'URL réservé aux admins** (`?monde=brouillon-<version>`) qui charge un manifeste brouillon **sans toucher au pointeur**, sur une **partie de test** (`Systeme_Parties/TEST_…`).
- **Bancs automatiques** (`tests_monstres/`), sur le modèle des bancs Playwright existants : charger le manifeste, vérifier que toutes les tuiles visibles répondent, que les lieux sont sur un terrain praticable et que les voisinages sont cohérents.

---

## 14. Format des cartes et des tuiles

### 14.1 Format recommandé

- **Tuiles WebP de 512 × 512.**
  - Qualité visée : 80 à 90 en avec pertes. Prévoir un mode sans perte pour les zones de texte ou de traits fins.
  - Toutes les tuiles du niveau 0 ont la même taille ; les tuiles du bord peuvent être complétées par du transparent.
  - L'alpha n'est utile que si les bords du monde sont transparents.
- **Une pyramide de zoom** : niveau 0 = pleine résolution ; niveau `z` = réduction ×2ᶻ. Le dernier niveau tient en une tuile, ou en quelques-unes. Chaque niveau est calculé **à partir du niveau 0 assemblé**, et non à partir des tuiles du niveau précédent déjà compressées : on évite d'accumuler les artefacts.
- WebP est lu par Safari sur iPadOS 14 et plus, et par tous les navigateurs de PC. L'AVIF compresse mieux mais coûte plus cher à décoder sur iPad : WebP est le meilleur compromis ici.

### 14.2 Nommage

Des chemins immuables, sans transformation à la livraison :

```
mondes/<id_monde>/v<version>/<z>/<tx>_<ty>.webp
```

- `z` vaut 0 pour la pleine résolution ; `tx` et `ty` sont des **entiers signés** (`-3_12`), pour pouvoir étendre le monde dans toutes les directions.
- Une variante plus lisible pour les outils : `…/<z>/<tx>/<ty>.webp`. Un seul dossier par colonne évite les dossiers géants.
- On peut ajouter une **empreinte par tuile** dans le manifeste (`hash`) pour que la compilation incrémentale réutilise les tuiles inchangées d'une version à l'autre.

### 14.3 Métadonnées (manifeste JSON)

```json
{
  "monde": "elyria",
  "version": 12,
  "statut": "publie",
  "unite": "px_niveau0",
  "tuile": 512,
  "format": "webp",
  "origine": { "x": 0, "y": 0 },
  "axes": { "y": "sud" },
  "bornes": { "minX": -2048, "minY": -1024, "maxX": 30720, "maxY": 18432 },
  "niveaux": [
    { "z": 0, "echelle": 1,    "tuiles": { "minTx": -4, "minTy": -2, "maxTx": 59, "maxTy": 35 } },
    { "z": 1, "echelle": 0.5,  "tuiles": { "minTx": -2, "minTy": -1, "maxTx": 29, "maxTy": 17 } }
  ],
  "echelle_distance": { "unites_par_jour_de_marche": 2400 },
  "regions": [
    { "numero": 12, "nom": "La crique du Pendu",
      "contour": [[1200, 900], [5200, 880], [5100, 4300]],
      "transformation_legacy": { "ox": 1150, "oy": 850, "largeur": 4100, "hauteur": 2890 } }
  ],
  "tuiles_absentes": ["z0/-4_-2"],
  "empreintes": { "z0/10_7": "sha1…" },
  "base_url": "https://<domaine>/mondes/elyria/v12/"
}
```

Les **données de gameplay** (terrains, routes, lieux, zones) ne vont **pas** dans ce manifeste, mais dans leurs propres documents versionnés (13.6). Le manifeste décrit l'image.

### 14.4 Système de coordonnées recommandé

Le repère mondial de la section 3.5 :
- 1 unité = 1 pixel du niveau 0 ;
- origine fixe ;
- Y vers le sud ;
- coordonnées négatives permises ;
- conversion vers les tuiles : `tx = floor(x / 512)`, `ty = floor(y / 512)`, et au niveau `z` : `floor(x / (512 · 2ᶻ))`.

### 14.5 Modifications du moteur du jeu

1. **Une couche d'affichage en tuiles** pour la carte du monde et les régions. Elle choisit le niveau selon le zoom, charge les tuiles visibles avec une marge, et décharge celles qui sortent. Il faut : un `<canvas>` ou des `<img>` positionnées dans un conteneur transformé ; ou une bibliothèque légère chargée par CDN (Leaflet avec `CRS.Simple`, ou OpenSeadragon) ; ou un petit moteur maison, plus facile à intégrer aux calques SVG existants et au livre StPageFlip.
2. **Convertir les calques existants** (SVG des tracés, pions, calques des lieux, zones cliquables) vers le repère mondial, avec la conversion des données historiques.
3. **Remplacer les listes de régions codées en dur** par la lecture du manifeste.
4. **`voyage_groupe.js`** : le calcul d'itinéraire sur les données (graphe de routes ou grille de coûts) et la vitesse selon le terrain.
5. **`environnement_mj.js`** : un contexte de terrain calculé à partir des données (MIA_TERRAIN devient un repli).
6. **`terrains_regionaux.js`** : remplacé ou complété par les couches de terrain publiées.
7. **La loupe et la transition de nuages**, à adapter au chargement des tuiles.
8. **L'unification** des deux cartes du monde (la carte de fond de 3840 × 2160 et celle du livre).

### 14.6 Cartes très grandes

- **Éditeur :** ne jamais charger tout le monde en mémoire. Traiter **par blocs** (par exemple 4096 × 4096) avec un **recouvrement** pour les filtres. libvips (Sharp) travaille en flux et convient bien. Un projet de 50 000 × 30 000 px tient sur disque mais pas en RAM non compressée.
- **Compilation incrémentale :** suivre les **rectangles modifiés** (« dirty rects »). Les recompiler au niveau 0, puis propager vers les niveaux supérieurs seulement les tuiles parentes touchées (`floor(t / 2)`).
- **Nombre de fichiers :** environ 4/3 du nombre de tuiles du niveau 0. Un monde de 32 768 × 32 768 donne 4 096 tuiles au niveau 0 et environ 5 460 au total. C'est raisonnable, mais il faut envoyer **en parallèle, avec reprise sur erreur**.

### 14.7 Performances sur PC et iPad

- **iPad :**
  - mémoire limitée pour les images décodées (le jeu a déjà souffert de 90 Mo pour une seule carte) ;
  - une tuile 512 × 512 décodée pèse **1 Mo** (RGBA) ;
  - viser **au plus 100 à 150 tuiles vivantes**, décharger agressivement, et éviter les `<canvas>` géants (Safari limite la surface totale des canvas).
- **Limiter les requêtes simultanées** à 6 ou 8, avec une priorité au centre de l'écran.
- Afficher une **tuile du niveau supérieur étirée** pendant que la bonne arrive, pour éviter les trous.
- **PC :** plus de marge, mais même logique.
- Garder un **seul mode de rendu** : les transformations CSS sur un conteneur sont fluides sur iPad ; le WebGL serait plus rapide mais plus complexe à intégrer au livre.

### 14.8 Raccords visibles entre tuiles

- **À la compilation :**
  - découper un niveau assemblé, jamais des morceaux compressés séparément ;
  - appliquer la même qualité WebP partout ;
  - pas de sur-netteté par tuile ;
  - pour les niveaux réduits, réduire **avec un filtre** (lanczos) sur l'image assemblée.
- **À l'affichage :**
  - les arrondis des transformations CSS laissent des **lignes de 1 px** ;
  - arrondir les positions au pixel physique ;
  - ou agrandir chaque tuile de 0,5 à 1 px ;
  - ou compiler avec **1 à 2 px de bordure dupliquée** (*gutter*) et l'afficher par recouvrement.
- **Raccords artistiques (Procreate) :**
  - exporter une zone **avec une marge** (par exemple 256 px) autour du rectangle à retoucher ;
  - à la réimportation, fondre cette marge en dégradé avec l'existant ;
  - recaler aux coordonnées exactes : enregistrer `x`, `y`, la largeur, la hauteur et l'échelle dans un fichier annexe (JSON) exporté avec le PNG.

### 14.9 Cache et versions des tuiles

- Des chemins **versionnés et immuables**, avec `Cache-Control: max-age=31536000, immutable`.
- Une tuile inchangée entre deux versions peut être **référencée** plutôt que recopiée (le manifeste pointe vers la version qui la contient), ou recopiée côté serveur.
- Le **manifeste et le pointeur**, eux, ne sont **pas** mis en cache longtemps (ou sont lus dans Firestore), sur le même principe que `version.json` aujourd'hui.
- En option, un **Service Worker** qui garde les tuiles des niveaux larges pour un démarrage rapide sur iPad (aucun Service Worker aujourd'hui).

---

## 15. Sécurité et triche

### 15.1 Faiblesses actuelles

1. **Tout compte validé peut lire et écrire toutes les données du jeu** (`firestore.rules`, dernier bloc). Un joueur peut, depuis la console du navigateur : modifier sa position, ses drachmes, ses PV, ses récompenses ; supprimer des lieux ou des PNJ ; écrire dans la partie d'un autre.
2. **Toute la logique de jeu est côté client** : dés, combat, économie, découvertes. Le serveur ne vérifie rien.
3. **Le mode DEV est un simple drapeau `localStorage`**, activable par tous.
4. **Les clés des services payants sont dans le navigateur** :
   - le secret Cloudinary permet de signer n'importe quel envoi ou suppression sur tout le compte ;
   - la clé OpenAI et les clés Gemini sont lisibles par n'importe quel script de la page ;
   - un vol de clé expose le compte entier.
5. **Le monde est global et non filtré** : tous les lieux, avec leurs coordonnées, leurs accroches pour le narrateur (`Accroche_MJ`) et leur graine, sont envoyés à tous les joueurs.
6. **Les images sont publiques** : une URL Cloudinary se partage.
7. **`Date_En_Jeu/actuelle` est partagé** entre toutes les parties (risque de dérive plus que de triche).
8. **Pas de sauvegarde** visible dans le dépôt, ni de versionnement des données du monde.

### 15.2 Données sensibles accessibles côté client

- Les clés d'API (dans `localStorage`, saisies par le joueur).
- Toutes les fiches : `Secret_Mental` des PNJ, plans cachés des missions (`Mission_En_Cours.Plan`), `Accroche_MJ`, instructions de l'IA (`Cerveau_IA`).
- Les e-mails des comptes, pour un admin seulement : la lecture de `Comptes` est réservée aux admins et à soi-même, ce qui est correct.

### 15.3 Vérification des actions

❌ Il n'y a pas de vérification serveur. Il y a seulement de la **cohérence entre postes** : transactions, votes, cerveau unique. Cela protège des **bugs de concurrence**, pas d'un joueur malveillant.

### 15.4 Pistes

| Risque | Mesure |
|---|---|
| Déplacements impossibles | Le serveur (Function ou Worker) calcule et valide chaque étape de voyage contre les données publiées (terrains, coûts, vitesse). Les règles Firestore refusent les écritures directes de `Position_Groupe` par le client. |
| Lieux inconnus | Découvertes écrites par le serveur ; lieux secrets dans une collection non lisible ; tuiles secrètes non publiées ou servies par URL signée ; manifeste filtré par partie. |
| Manipulation des récompenses | Récompenses tirées et versées par le serveur (créditer la caisse, l'XP) ; règles qui interdisent l'écriture directe de ces champs. |
| Publication | Uniquement par le service de publication (SDK Admin), avec un jeton admin et une *custom claim* ; journal des publications ; collections du monde en lecture seule pour les clients. |
| Identifiants Cloudinary et R2 | **Hors du navigateur**, dans le Worker ou le service. Le client reçoit des URL présignées, limitées à un chemin et à une durée. |
| Identifiants Firebase | La config web (apiKey…) est publique par conception : la sécurité vient des règles. Les clés du **compte de service** (SDK Admin) ne vont que dans le service ou sur le poste de l'éditeur, jamais dans le dépôt. |
| Clés OpenAI / Gemini | Passer les appels par un proxy serveur (Worker) qui garde les clés ; quota par compte. |

### 15.5 À transférer côté serveur, par priorité

1. La publication du monde (dès le départ de l'éditeur).
2. La signature des envois d'images, et la suppression.
3. Les appels aux IA (proxy).
4. L'avancée des voyages et les découvertes.
5. Les récompenses et l'économie.
6. Plus tard, l'arbitrage du combat (aujourd'hui le cerveau d'un poste).

---

## 16. Audit technique final

### 16.1 Résumé de l'architecture

Ivalis est une **application web statique** (GitHub Pages), en JavaScript « vanilla » sans build. Elle est découpée en une centaine de fichiers reliés par des globales `window.*` et des modules ES, sans gestionnaire de dépendances.

- **Firestore** sert à la fois de base de données, de bus temps réel et d'arbitre de concurrence (transactions).
- **Firebase Auth** gère les comptes. **Aucun backend** n'exécute de règle de jeu.
- Les **IA** (Gemini pour le texte, OpenAI pour les images) et **Cloudinary** sont appelés **depuis le navigateur**, avec des clés saisies par les joueurs.
- Le monde est fait d'**une carte du monde en deux images**, plus une ancienne carte de fond encore utilisée pour les calculs, et de **13 régions numérotées** (11 avec une image unique).
- Les positions sont en **fractions de l'image régionale**.
- Le **terrain n'est pas une donnée** : il est lu sur l'image par une IA.
- Les lieux sont **générés par l'IA** et partagés entre toutes les parties.

### 16.2 Fonctionnalités réutilisables

- Les outils d'édition de polygones (`regions_carte.js`, `grimoire_carte.js`, `terrains_regionaux.js`).
- La géométrie : centroïde, test « point dans un polygone », distances, voisinage, points d'arrivée aux bords.
- Le pan et le zoom en CSS, avec le pincement (`cartes_regionales.js`, `loupe_cartes.js`).
- Le voyage partagé (`voyage_groupe.js`) : vote, étapes, transactions, animation synchronisée par horodatage, POI en route, détours, nuits.
- Les expéditions et le camp (`expedition.js`, `camp_pur.js`, `deplacement_camp.js`).
- Le catalogue des POI et la création de lieux par l'IA (`poi_catalogue.js`, `poi_creation.js`).
- La lecture du terrain par l'IA (`environnement_mj.js`), utile en repli.
- Le lore et les descriptifs par région.
- La transition de nuages WebGL (masquer un chargement).
- La mise à jour sans réinstallation (`mise_a_jour.js`) comme modèle de bascule de version.
- Les bancs Playwright et le Firestore simulé (`tests_monstres/`).

### 16.3 Fonctionnalités manquantes

- Un repère mondial unique, une échelle de distance mondiale.
- L'affichage en tuiles, une pyramide de zoom, un manifeste de carte.
- Des données de terrain (types, coûts, altitude, eau, routes, ponts, zones interdites).
- Le calcul d'itinéraire sur des données ; une vitesse selon le terrain.
- Le brouillard de guerre, les découvertes par partie, les lieux secrets.
- Des rôles de voyage (reconnaissance par un joueur).
- Des factions et territoires, des zones de danger, de rencontre, de chasse et de ressources.
- La météo, l'heure, une date propre à chaque partie.
- Des versions et une publication des données du monde ; un statut brouillon ou publié ; le retour en arrière.
- Un service serveur (publication, signatures, proxy IA) ; des droits admin vérifiés par le serveur.
- Un module central d'images (adresses et envois).

### 16.4 Incompatibilités potentielles

1. **Les fractions d'image** utilisées partout, face à un repère mondial.
2. **Deux cartes du monde** de dimensions différentes (3840 × 2160 et 1514 × 984), utilisées par des calculs différents.
3. **Les régions codées en dur** (1 à 13) dans plusieurs fichiers et une requête Firestore.
4. **Une distance relative à la hauteur de chaque image régionale** : passer à une échelle mondiale changera le nombre de jours des trajets existants.
5. **Des calques de lieux en PNG** posés sur l'image : ils feront double emploi si les lieux sont peints dans les tuiles.
6. **Le terrain lu par l'IA** (`Analyse_Terrain`) face à un terrain issu des données : il faut choisir une source de vérité.
7. **Des règles Firestore ouvertes** : publier des données « officielles » n'a de sens que si les clients ne peuvent plus les modifier.
8. **Le livre StPageFlip** : la carte du monde vit dans une page qui tourne, et un affichage en tuiles doit cohabiter avec cette mise en page (et la loupe).

### 16.5 Principales contraintes

- **L'iPad est la plateforme principale** (mémoire, Safari, webapp sur l'écran d'accueil, cache).
- Pas de build : toute bibliothèque se charge par CDN, avec une version fixée et un `?v=`.
- GitHub Pages ne permet pas de régler le cache : les tuiles doivent être servies ailleurs (Cloudinary, R2).
- Trois joueurs en même temps, synchronisés par Firestore.
- Coûts des IA et de Cloudinary.
- Une **règle de projet** : chaque livraison monte la version et passe les bancs (`CLAUDE.md`).

### 16.6 Dépendances entre l'éditeur et le JDR

| L'éditeur produit… | … que le jeu consomme dans |
|---|---|
| Tuiles + manifeste | La nouvelle couche d'affichage (remplace l'`<img>` de `cartes_regionales.js`, `grimoire.js`, `loupe_cartes.js`) |
| Contours des régions, voisinages, transformations | `regions_carte.js`, `grimoire_carte.js`, `grimoire_regions.js`, `voyage_groupe.js` |
| Terrains, coûts, routes, eau | `voyage_groupe.js`, `terrains_regionaux.js`, `environnement_mj.js`, `camp_pur.js` (jauge) |
| Lieux fixes, bâtiments, PNJ | `villages_regionaux.js`, `Monde_Lieux` / `Monde_Batiment` / `Monde_PNJ`, `ia_master.js` |
| Zones POI, rencontres, danger, factions | `voyage_groupe.js`, `poi_creation.js`, `combat_rp.js`, `apparitions.js`, `environnement_mj.js` |
| Données de visibilité | Le futur module de brouillard |

**Dans l'autre sens, l'éditeur doit connaître :**
- les identifiants existants : numéros de région, `L_…`, `B-…`, `PNJ_…` ;
- les champs attendus (sections 8 et 11) ;
- les constantes de jeu : distance par jour, rayon du camp, taille des POI.

### 16.7 Fichiers du jeu qui devront probablement être modifiés

- **Affichage :** `cartes_regionales.js`, `grimoire.js` (carte du monde), `grimoire_carte.js`, `grimoire_regions.js`, `loupe_cartes.js`, `app.js` (ancienne carte de fond), `regions_carte.js`, `index.html` (chargement, versions).
- **Données et règles du monde :** `terrains_regionaux.js`, `voyage_groupe.js`, `environnement_mj.js`, `villages_regionaux.js` (requête des régions, calques), `poi_creation.js`, `poi_catalogue.js`, `lore_ivalis.js`, `descriptifs_regions.js`.
- **Camp, expéditions, tâches :** `camp_pur.js` (rayons, positions), `camp.js`, `expedition.js`, `deplacement_camp.js`, `missions_guilde.js`, `tache_en_cours.js`.
- **Combat :** `combat_rp.js` (contexte du lieu, éventuellement des gabarits de carte).
- **Images :** `app.js`, `ia_master.js`, `objets_ia.js`, `illustration_competence.js`, `combat_rp.js`, `camp_pur.js` (`urlRognee`), pour un module d'images commun.
- **Sécurité :** `firestore.rules`, `firebase.json` (et des Functions si on choisit Firebase), `comptes.js` (custom claims).
- **Nouveaux fichiers :**
  - `monde/` (modules purs partagés) ;
  - un module d'affichage en tuiles ;
  - un module de découverte ou de brouillard ;
  - le service de publication (hors du site statique) ;
  - des bancs `tests_monstres/`.

### 16.8 Structures de données à conserver impérativement

- Les **numéros de région** (1 à 13) et leur sens. Ils sont référencés dans les lieux, le lore, la réputation, les parties et les missions.
- **`Position_Groupe { Region, x, y, Attente }`**, **`Camp.Position`**, **`Lieu_Actuel`** : à étendre (ajouter des coordonnées mondiales), sans les casser.
- **`Monde_Lieux`** et ses champs : `Nom_Du_Lieu`, `Type_Lieu`, `Carte_Regionale`, `Position_Region`, `Description_Global`, `Niveau_De_Securite`, `Peuple_Dominant`, `Accroche_MJ`, `URL_Cloudinary`, `Origine`, `Mission_Guilde`. Ainsi que **`Monde_Batiment.ID_Lieu`** et **`Monde_PNJ.ID_Lieu` / `ID_Batiment`**.
- Les **identifiants** `L_…`, `B-…`, `PNJ_…`, `PNJ_THEMES_<partie>`.
- **`Voyage_Groupe`** (format des étapes et du tracé), car une partie peut être en plein voyage pendant une publication.
- **`Mission_En_Cours`** (`Region`, `Lieu_Id`, `Lieu_Position`).
- Le **catalogue POI** (ses identifiants de types sont stockés dans `Graine_POI`).
- Les **URL d'images déjà en base**, tant qu'aucune migration n'est faite.

### 16.9 Risques de régression

- **Voyages** : les tracés, le nombre de jours, l'arrivée aux bords et les POI en route changent si l'échelle ou le repère change.
- **Camp et expéditions** : le rayon du camp (début et fin d'expédition), l'estimation des ressources, le déplacement du camp.
- **Narration** : le narrateur peut perdre son contexte de terrain si MIA_TERRAIN est remplacé sans équivalent.
- **Lieux existants** : décalage des calques et des positions si les fractions sont mal converties ; doublons visuels entre calques PNG et tuiles.
- **iPad** : saturation mémoire avec trop de tuiles, ou de gros canvas dans le livre.
- **Livre, loupe, transitions** : imbrication fragile (le livre tourne, la vue vivante se cache et se repose).
- **Concurrence** : une publication pendant un voyage, une écriture concurrente sur `Systeme_Parties`.
- **Règles Firestore durcies** : elles casseraient les outils DEV du jeu qui écrivent aujourd'hui directement (`Carte_Monde`, `Cartes_Regionales`, `Monde_Lieux`).

### 16.10 Recommandations techniques

1. **Commencer par le repère mondial et un module pur `monde/`**, dans le dépôt du jeu et testé par des bancs. Ce module est la source unique des conversions (fraction régionale ↔ monde ↔ tuile), de la géométrie et du schéma. L'éditeur l'importe.
2. **Écrire le manifeste et un premier lecteur de tuiles dans le jeu**, pour **une seule région**, en gardant tout le reste en fractions grâce à sa transformation. Valider sur iPad avant d'aller plus loin.
3. **Unifier la carte du monde** : remplacer l'ancienne carte de fond de 3840 × 2160 par le repère mondial, et rattacher la carte du livre à ce même repère.
4. **Mettre en place le service de publication** (Worker Cloudflare ou Cloud Function) avec le SDK Admin, des *custom claims* admin, les versions et le pointeur. **Durcir ensuite les règles** des collections du monde (lecture seule pour les clients).
5. **Introduire les données de terrain** (types, coûts, routes, eau, zones interdites). Brancher **`environnement_mj.js`** dessus, en gardant MIA_TERRAIN en repli, puis le **calcul d'itinéraire** de `voyage_groupe.js` (A* sur une grille de coûts ou un graphe de routes).
6. **Ensuite seulement**, les découvertes par partie et le brouillard, avec des écritures serveur pour que les lieux secrets restent secrets.
7. **Le pipeline de l'éditeur** :
   - un projet local (calques, opacité, ordre, positions en unités du monde) ;
   - export et import Procreate avec un fichier annexe de calage et une marge de fondu ;
   - compilation libvips/Sharp par blocs, incrémentale sur les rectangles modifiés ;
   - pyramide calculée sur l'image assemblée ;
   - WebP 512 ;
   - envoi parallèle vers des chemins versionnés.
8. **Images** : créer le module central d'adresses et d'envois avant de migrer vers R2. Publier les tuiles directement sur R2 si possible (Cloudinary facture les transformations et le stockage d'un très grand nombre d'objets). Sortir le secret Cloudinary et les clés d'IA du navigateur dès qu'un service serveur existe.
9. **Tests** : un banc par étape, sur le modèle de `tests_monstres/`. Conversions sans perte des positions existantes ; trajets sur une carte de test ; chargement des tuiles ; absence de régression des expéditions, du camp et du contexte du narrateur.
