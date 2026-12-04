# Audit des entités du monde : lieux, bâtiments, PNJ

*Complément de `AUDIT_EDITEUR_MONDE.md`. Document d'analyse seul : aucun fichier du jeu n'a été modifié. Version du jeu au moment de l'audit : v538.*

## 0. Méthode et limites (à lire d'abord)

- **Ce qui a été lu** : le code du dépôt, fonction par fonction. Pour chaque collection : toutes les écritures (`setDoc`, `updateDoc`, `writeBatch`, `runTransaction`, `deleteDoc`) et les lectures qui comptent. Les numéros de ligne correspondent à la v538.
- **Firestore réel : aucun accès.** Ce conteneur n'a ni identifiants ni compte de service, et aucun export de la base n'est dans le dépôt. **Aucune donnée réelle n'a donc été observée.** Tous les exemples JSON de ce rapport sont **reconstitués à partir du code** : ce sont les formes que le code écrit, avec des valeurs d'exemple inventées et signalées comme telles. Les documents réels peuvent contenir des champs hérités de versions plus anciennes que le code actuel n'écrit plus (exemple certain : `Memoires_Groupes`, voir § 3).
- Légende utilisée partout :
  - **[CODE]** : vérifié dans le code, avec le fichier et la ligne ;
  - **[DÉDUIT]** : conséquence logique du code, sans exécution ;
  - **[NON VÉRIFIÉ]** : impossible à confirmer sans la base réelle ou sans exécution.
- Aucune clé, aucun nom de compte Cloudinary et aucun identifiant de projet Firebase ne figure ici. Les URL d'images sont écrites `https://res.cloudinary.com/<compte>/…`.

### Rappel d'architecture (utile pour tout le reste)

- Tout est écrit **côté navigateur**, avec le SDK Firebase 9.23 chargé depuis un CDN. Il n'y a ni serveur, ni Cloud Functions, ni règle de validation de schéma.
- Les règles Firestore laissent tout compte validé lire et écrire tout le jeu (voir le premier audit). **Rien ne valide un document côté serveur** : un champ mal typé passe sans erreur et casse seulement à la lecture.
- **Les lieux (`Monde_Lieux`) et les bâtiments (`Monde_Batiment`) sont globaux** : toutes les parties les partagent. **Les PNJ (`Monde_PNJ`) sont aussi dans une collection globale**, mais filtrés par `ID_Partie` (voir § 4).

---

## 1. `Monde_Lieux` : schéma exhaustif

### 1.1 Qui écrit, qui lit

| Opération | Fichier : ligne | Mode |
|---|---|---|
| Création d'un village (DEV, carte régionale) | `villages_regionaux.js:797-807` (`window.creerVillagesRegion`) | `setDoc` complet |
| Création d'un POI ou d'un lieu de mission | `poi_creation.js:157-166` (`window.creerLieuPoi`) | `setDoc` complet |
| Calque du POI (en fond) | `poi_creation.js:183` | `updateDoc { URL_Calque_Region }` |
| Illustration du POI (en fond) | `poi_creation.js:192` | `updateDoc { URL_Cloudinary }` |
| Redessin d'un village (DEV) | `villages_regionaux.js:839-840` | `setDoc(..., { merge: true })` de `URL_Calque_Region`, `Calque_Plein`, `Position_Region` |
| Stigmates (MIA_STIGMATE) | `ia_master.js:~1327` | `updateDoc { Stigmates }` |
| Réputation (MIA_REPUTATION) | `ia_master.js:~1416` | `updateDoc { Reputations: <carte entière> }` |
| Régénération des images (DEV) | `ia_master.js:~1770` | `updateDoc { URL_Cloudinary, URL_Icone_Carte }` |
| Suppression en cascade (DEV) | `villages_regionaux.js:861-880` (`supprimerLieuEnBase`) | `deleteDoc` un par un |
| Écoute de la carte | `villages_regionaux.js:~973` | `where("Carte_Regionale", "in", [1..13])` + `onSnapshot` |
| Contexte du narrateur | `ia_master.js:79-108` (`preparerEnvironnement`) | `getDoc` ; **le document entier** est passé en JSON au narrateur (`ia_master.js:2664`) |
| Nom et image du lieu à l'arrivée | `voyage_groupe.js:771`, `voyage_groupe.js:967` | `getDoc` (`Nom_Du_Lieu`, `URL_Cloudinary`) |
| Réputation pour le social | `groupe.js:443-448` | `getDoc` (`Reputations`, `Reputation_Min`) |
| Liste des noms de lieux (anti-confusion avec un PNJ) | `ia_master.js:675-690` (`nomsDeLieux`) | `getDocs` de toute la collection |

> **Conséquence importante [CODE]** : `ia_master.js:2664` fait `JSON.stringify(env.details)`. **Tout champ d'un lieu part dans le prompt du narrateur**, y compris `Graine_POI`, les URL et **les réputations de toutes les parties** (`Reputations` n'est pas filtré à cet endroit). Un champ ajouté par l'éditeur sera donc lu par l'IA, et un texte très long allonge chaque prompt.

### 1.2 Champs

Colonnes : **Type** · **Oblig.** = nécessaire pour que le lieu s'affiche et fonctionne · **Défaut** = ce que le code suppose s'il manque · **Source** = saisie (texte écrit par une IA ou un humain) ou automatique.

| Champ | Type, structure | Oblig. | Défaut à la lecture | Valeurs, contraintes | Écrit par | Lu par | S'il manque | Source |
|---|---|---|---|---|---|---|---|---|
| *(id du document)* | string `L_<5 chiffres>_<NomNettoyé>` | **oui** | — | **doit commencer par `L`** (le code teste `startsWith("L")` : `ia_master.js:79, 297, 1739`) | `nouvelId` (`villages_regionaux.js:768`), `nouvelIdLieu` (`poi_creation.js:37`) | partout | — | auto |
| `Nom_Du_Lieu` | string | **oui** | `"Village"` (`lireVillage`) | libre | villages, POI | carte, voyage, narrateur, `nomsDeLieux` | carte : « Village » ; récit : nom vide | saisie (IA) |
| `Description_Global` | string | conseillé | `""` | libre (une à quelques phrases) | villages, POI | carte (fiche du village), narrateur, régénération d'images | le narrateur n'a pas de description | saisie (IA) |
| `Niveau_De_Securite` | string | non | `"Inconnue"` | **`"Inconnue"`, `"Faible"`, `"Moyenne"`, `"Élevée"`, `"Cauchemar"`** (`SECURITES` dans `villages_regionaux.js:58` et `poi_creation.js:33`, avec l'accent sur `Élevée`) ; une autre valeur de l'IA devient `"Inconnue"` | villages, POI | carte, narrateur (JSON) | « Inconnue » | saisie (IA, validée) |
| `Peuple_Dominant` | string | non | `""` | texte libre ; **pas** validé contre `Monde_Races` | villages, POI | carte, narrateur | rien | saisie (IA) |
| `Type_Lieu` | string | non | `"Village"` | villages : toujours `"Village"` ; POI : le `type_lieu` de l'IA, sinon le `nom` du type du catalogue (par ex. `"Hameau"`) | villages, POI | carte (`lireVillage.type`) | traité comme un village | auto (village) / IA (POI) |
| `Visuel_Village` | string (anglais) | non | `""` | phrase visuelle pour le calque | villages, POI | redessin du calque (`v.visuel \|\| "a small ancient village"`) | redessin avec le texte par défaut | saisie (IA) |
| `Reputations` | **map** `{ <idPartie>: { Score: number, Tags: string[] } }` | non | `{}` | `Score` : entier de **-10 à 10**, plancher `Reputation_Min` ; `Tags` : textes courts | création (`{}`), MIA_REPUTATION | narrateur, social (`groupe.js:448`), camp (`echoReputation`) | 0 et aucun tag | auto (IA de jeu) — **état par partie** |
| `Reputation_Min` | number | non | `-10` | plancher de la réputation (cas d'Eraldur) | **aucun écrivain dans le code actuel** [CODE] | `ia_master.js:87, 123, 1355`, `groupe.js:448` | -10 | manuel (dans la base) [NON VÉRIFIÉ : quels lieux l'ont] |
| `Stigmates` | string | non | `""` | atmosphère courte, réécrite par MIA_STIGMATE | création, MIA_STIGMATE | narrateur, `combat_rp.js` | rien | IA de jeu — **global, partagé par toutes les parties** |
| `URL_Cloudinary` | string (URL) | non | `""` | URL `https://res.cloudinary.com/<compte>/image/upload/q_auto,f_auto/…` | création (`""`) puis image en fond ; régénération | arrivée dans le lieu (double page du livre), carte (`lireVillage.image`) | pas d'image du lieu | auto |
| `URL_Calque_Region` | string (URL PNG transparent) | **oui pour être vu** | `""` | calque de la carte régionale (`Villages_Regions`) | villages (à la création), POI (en fond), redessin | carte régionale | lieu présent mais **invisible** sur la carte (seule la pastille/le cadre DEV) [DÉDUIT] | auto |
| `Calque_Plein` | boolean | non | `false` | `true` pour tout calque fait depuis v281 ; `false` = ancien calque centré dans un carré deux fois plus grand | villages, POI, redessin | carte (`plein`) | ancien cadrage (dessin deux fois plus petit) | auto |
| `Carte_Regionale` | number | **oui** | — | entier **1 à 13** (l'écoute filtre `in [1..13]`) | villages, POI | écoute de la carte, réputation du camp | **le lieu n'est jamais chargé sur la carte** | auto (carte ouverte) |
| `Position_Region` | map `{ x: number, y: number, taille: number }` | **oui** | — | `x`, `y` : **fractions** de l'image régionale (0 à 1), arrondies à 1e-5 ; `taille` : côté en part de la **hauteur** de la carte, défaut 0,04, bornes 0,02 à 0,3 | villages, POI, redessin | carte | **lieu ignoré** si `x`, `y` non finis ou `taille ≤ 0` (`villages_regionaux.js:96`) | auto (clic) |
| `Terrain_Village` | string | non | absent | le terrain lu par MIA_TERRAIN | villages seulement | **personne d'autre que le narrateur (JSON)** | rien | auto |
| `Famille_POI` | string | non | absent | nom de famille du catalogue : `Habitats`, `Lieux sacrés`, … (11 familles, `poi_catalogue.js`) | POI | narrateur (JSON) seulement | rien | auto |
| `Graine_POI` | map `{ famille, familleNom, type, typeNom, variante, ambiance, accroche, etat, batiments: number, terrains: string[] }` | non | absent | sortie de `window.tirerGrainePoi` (`poi_catalogue.js:341-352`) | POI | narrateur (JSON) seulement | rien | auto |
| `Accroche_MJ` | string | non | absent | une accroche pour le narrateur | POI | narrateur (JSON) | rien | saisie (IA) |
| `Prompt_Image` | string (anglais) | non | absent | prompt de l'illustration | POI | **personne** (gardé pour mémoire) | rien | saisie (IA) |
| `Origine` | string | non | absent | `"POI"` ou `"Mission"` | POI | narrateur (JSON) | rien | auto |
| `Mission_Guilde` | string | non | absent | id de mission (lieu de mission seulement) | POI (si `o.impose.missionId`) | narrateur (JSON) | rien | auto |
| `Decouvert_Par` | string | non | absent | id de la partie qui a créé le POI | POI | **personne** | rien | auto |
| `Cree_Le` | number (ms epoch) | non | absent | `Date.now()` | POI (les villages n'en ont pas) | personne | rien | auto |
| `URL_Icone_Carte` | string (URL PNG transparent) | non | absent | icône 1024×1024 (`Icones_Cartes`) | régénération DEV seulement (`ia_master.js:~1768`) | **personne dans le code actuel** [CODE] | rien | auto |

Champs mentionnés pour mémoire : `Memoires_Groupes` n'existe que sur les PNJ (§ 3) ; aucun autre champ de lieu n'est écrit par le code actuel.

### 1.3 JSON complet d'un lieu (forme écrite par `creerLieuPoi`, valeurs d'exemple inventées)

```json
{
  "Nom_Du_Lieu": "Sanctuaire des Trois Bornes",
  "Description_Global": "Un petit sanctuaire de pierre sèche au croisement de deux chemins, couvert d'offrandes.",
  "Niveau_De_Securite": "Faible",
  "Peuple_Dominant": "Humain",
  "Type_Lieu": "Sanctuaire de bord de route",
  "Famille_POI": "Lieux sacrés",
  "Graine_POI": {
    "famille": "sacre", "familleNom": "Lieux sacrés",
    "type": "sanctuaire_route", "typeNom": "Sanctuaire de bord de route",
    "variante": "couvert d'offrandes", "ambiance": "<texte du catalogue>",
    "accroche": "<texte du catalogue>", "etat": "<texte du catalogue>",
    "batiments": 1, "terrains": ["plaine", "route"]
  },
  "Accroche_MJ": "Une vieille prêtresse attend quelqu'un qui ne vient pas.",
  "Visuel_Village": "a tiny roadside stone shrine with offerings",
  "Prompt_Image": "a roadside stone shrine at dusk, ancient greek style",
  "Reputations": {},
  "Stigmates": "Odeur d'encens froid, rubans délavés.",
  "URL_Cloudinary": "",
  "URL_Calque_Region": "",
  "Carte_Regionale": 4,
  "Position_Region": { "x": 0.41237, "y": 0.66012, "taille": 0.04 },
  "Origine": "POI",
  "Decouvert_Par": "<id de partie>",
  "Cree_Le": 1764800000000,
  "Calque_Plein": true
}
```

Après les tâches de fond : `URL_Calque_Region` et `URL_Cloudinary` sont remplis. En cours de partie : `Reputations["<idPartie>"] = { "Score": 2, "Tags": ["a aidé la prêtresse"] }`, et `Stigmates` réécrit.

### 1.4 JSON minimal, sans IA, qui s'affiche et fonctionne

Vérifié contre `lireVillage` et le filtre d'affichage (`villages_regionaux.js:82-97`) et contre `preparerEnvironnement` :

```json
{
  "Nom_Du_Lieu": "Pont de Kallias",
  "Description_Global": "Un pont de pierre gardé par un péage.",
  "Niveau_De_Securite": "Moyenne",
  "Type_Lieu": "Village",
  "Reputations": {},
  "Stigmates": "",
  "URL_Cloudinary": "",
  "Carte_Regionale": 3,
  "Position_Region": { "x": 0.5, "y": 0.5, "taille": 0.04 },
  "URL_Calque_Region": "https://res.cloudinary.com/<compte>/image/upload/q_auto,f_auto/…/calque.png",
  "Calque_Plein": true
}
```

- Strictement indispensables pour être **chargé** : `Carte_Regionale` (1 à 13) et `Position_Region` (x, y finis, taille > 0). Pour être **vu** : `URL_Calque_Region`. Pour un récit correct : `Nom_Du_Lieu` et `Description_Global`.
- `Reputations` peut manquer : le code lit `|| {}` partout [CODE]. Le mettre à `{}` évite tout doute.

### 1.5 Identifiants

- Forme : `L_` + 5 chiffres aléatoires (`Math.random() * 100000`, complétés de zéros) + `_` + nom sans accents, chaque caractère non alphanumérique remplacé par `_`.
  Exemple : « Pont de Kallias » → `L_04821_Pont_de_Kallias`.
- **Deux générateurs identiques** : `villages_regionaux.js:768` (`nouvelId`) et `poi_creation.js:37` (`nouvelIdLieu`). Aucun n'est exporté sur `window` ; un éditeur doit **recopier la règle**.
- **Aucun compteur, aucun contrôle de collision** [CODE] : `setDoc` écraserait un document existant si le même identifiant sortait deux fois (même nom et même tirage sur 100 000).
- **Doublons de nom** : seul MIA_VILLAGE reçoit la liste des noms déjà sur la carte (`villagesDeLaCarte(numero)`) pour ne pas les répéter ; MIA_POI reçoit les lieux de la carte et les lieux proches. **Aucun contrôle bloquant** : deux lieux du même nom peuvent coexister [CODE].
- La contrainte réelle est le **préfixe `L`** : un id qui ne commence pas par `L` n'est pas traité comme un lieu par le narrateur, MIA_Batiment, MIA_DEPLACEMENT ni la régénération d'images.

### 1.6 Familles et types

- **Villages** : `Type_Lieu: "Village"`, sans famille.
- **POI** : 11 familles du catalogue `poi_catalogue.js` (`window.CATALOGUE_POI.familles`) : `habitat` (14 types), `sacre` (12), `ruines` (11), `funeraire` (7), `nature` (13), `passage` (9), `activite` (12), `militaire` (8), `danger` (9), `mystere` (11), `rencontre` (8). Chaque type a `id`, `nom`, `poids`, `terrains`, `regions` facultatif, `batiments: [min, max]` et `variantes`. `CATALOGUE_POI.md` en est la liste lisible.
- **Rien dans le jeu ne lit `Type_Lieu` ou `Famille_POI` pour décider d'un comportement**, à part `lireVillage` qui garde le type pour l'affichage [CODE]. Un éditeur peut donc y mettre une valeur du catalogue ou une valeur libre ; le narrateur la lira comme texte.

### 1.7 Lieu sans calque, lieu déjà dessiné dans les tuiles

- **Sans calque** (`URL_Calque_Region` vide) : le lieu est chargé (il a une position) mais aucun dessin n'est posé ; il reste cliquable et sélectionnable là où la carte le montre (pastille DEV et bulle) [DÉDUIT de `dessiner()`, non exécuté] [NON VÉRIFIÉ visuellement]. Le POI connaît cet état pendant quelques secondes, entre la création et l'arrivée du calque en fond.
- **Lieu déjà peint dans l'image de la carte** : il n'existe **aucun drapeau** « sans calque voulu » [CODE]. Il suffit de laisser `URL_Calque_Region` vide. Le redessin DEV le recouvrirait si quelqu'un le lançait. **Adaptation suggérée** (non faite) : un champ booléen, par exemple `Calque_Aucun: true`, que le redessin respecterait.

### 1.8 Modifier un lieu

- Le jeu ne modifie un lieu que **champ par champ** (`updateDoc`, ou `setDoc` avec `merge`). Un éditeur doit faire de même pour **ne jamais effacer `Reputations`** (état des parties) ni `Stigmates` (mémoire du monde).
- **Risque** : MIA_REPUTATION relit puis **réécrit toute la carte `Reputations`** avec un simple `updateDoc`, sans transaction (`ia_master.js:~1395-1418`). Si l'éditeur réécrit `Reputations` pendant qu'une partie joue, l'une des deux écritures se perd. **Un éditeur ne devrait jamais écrire ce champ**, sauf `{}` à la création.
- Déplacer un lieu : changer `Position_Region.x/y` sans refaire le calque laisse le dessin (qui reproduit un carré de la carte) à un mauvais endroit. Il faut refaire le calque (`window.fabriquerCalqueLieu`) ou n'en mettre aucun.

---

## 2. `Monde_Batiment` : schéma exhaustif

### 2.1 Qui écrit, qui lit

| Opération | Fichier : ligne | Mode |
|---|---|---|
| Bâtiments d'un POI (0 à 4) | `poi_creation.js:168-172` | `setDoc` un par un (pas de batch) |
| Image d'un bâtiment de POI | `poi_creation.js:201` | `updateDoc { URL_Cloudinary }` |
| Nouveau bâtiment pendant le récit (MIA_Batiment) | `ia_master.js:367-381` | `updateDoc` de la partie (`Lieu_Actuel`) **puis** `setDoc` du bâtiment, **puis** `updateDoc` de l'image en fond |
| Stigmates | MIA_STIGMATE | `updateDoc { Stigmates }` |
| Suppression | cascade d'un lieu (`villages_regionaux.js:876`) | `deleteDoc` un par un |
| Lectures | `ia_master.js:111-139` (contexte), `ia_master.js:297-308` (MIA_Batiment), `ia_master.js:743-751` (`placeDuLieuPNJ`), `ia_master.js:827-831` (lieu parent d'un PNJ), `ia_master.js:1209`, `ia_master.js:1731`, `nomsDeLieux`, `combat_rp.js` | `getDoc`, `where("ID_Lieu", "==", …)` |

**Les villages n'ont aucun bâtiment à leur création** [CODE] : seuls les POI en reçoivent ; les bâtiments d'un village naissent pendant le récit, par MIA_Batiment.

### 2.2 Champs

| Champ | Type | Oblig. | Défaut | Contraintes | Écrit par | Lu par | S'il manque | Source |
|---|---|---|---|---|---|---|---|---|
| *(id du document)* | string `B-<0..999999>` | **oui** | — | **doit commencer par `B`** (`startsWith("B")` : `ia_master.js:111, 297, 745, 827, 1206, 1731`) ; nombre **non complété de zéros** (`"B-" + Math.floor(Math.random() * 1000000)`) | `poi_creation.js:38`, `ia_master.js:370` | partout | — | auto |
| `ID_Batiment` | string | conseillé | — | **copie de l'id du document** | les deux créateurs | **personne ne le lit** (l'id du document sert) [CODE] | rien | auto |
| `ID_Lieu` | string `L_…` | **oui** | — | id d'un document `Monde_Lieux` existant | les deux créateurs | contexte, MIA_Batiment, placement des PNJ, cascade | **bâtiment orphelin** : jamais listé dans un lieu ; un groupe à l'intérieur ne peut plus en sortir proprement (le parent est introuvable) | auto |
| `Nom_Batiment` | string | **oui** | — | libre | idem | contexte (seul champ listé dans `listeBatiments`), MIA_Batiment (liste « Bâtiments connus ici »), `nomsDeLieux` | MIA_Batiment voit `nom: undefined` | saisie (IA) |
| `Description_Details` | string | conseillé | `""` | intérieur du bâtiment | idem | narrateur (document entier en JSON quand on est dedans), `combat_rp.js` | narrateur sans description | saisie (IA) |
| `Stigmates` | string | non | `""` | atmosphère courte | création, MIA_STIGMATE | narrateur, `combat_rp.js` | rien | IA — **global** |
| `URL_Cloudinary` | string (URL webp) | non | `""` | dossier `Batiments`, `q_auto,f_auto` | création `""`, puis image en fond | à l'entrée dans le bâtiment [NON VÉRIFIÉ : endroit exact de l'affichage non relu] | pas d'image | auto |

Aucun autre champ n'est écrit. Pas de `Cree_Le`, de `Type_Batiment`, de position ni de `ID_Partie` [CODE].

### 2.3 JSON complet (= minimal)

```json
{
  "ID_Batiment": "B-482913",
  "ID_Lieu": "L_04821_Pont_de_Kallias",
  "Nom_Batiment": "Le Péage du Pont",
  "Description_Details": "Une loge de pierre, un coffre clouté, un registre ouvert.",
  "Stigmates": "Pièces qui tintent, voix lasses.",
  "URL_Cloudinary": ""
}
```

Un bâtiment **sans IA** n'a besoin que de cela : `ID_Lieu` et `Nom_Batiment` suffisent pour qu'il soit listé et qu'on puisse y entrer. `MIA_Batiment` n'est **pas** nécessaire.

### 2.4 Comment le narrateur choisit un bâtiment (MIA_Batiment, `ia_master.js:292-384`)

1. Après chaque réponse du narrateur, `analyserDeplacementBatiment(idPartie, Lieu_Actuel, texteMJ)` est appelé avec la clé Gemini du joueur (`gemini-flash-lite-latest`, function calling `gererDecor`, mode `ANY`).
2. On lui donne la liste `[{ id, nom }]` des bâtiments `where ID_Lieu == lieu parent` et l'état (dehors ou dedans).
3. L'IA rend `action` :
   - `"existant"` + `id_existant` → `Systeme_Parties/{p}.Lieu_Actuel = id_existant` ;
   - `"sortie"` (si on est dedans) → `Lieu_Actuel = ID_Lieu` du bâtiment ;
   - `"nouveau"` + `nouveau_nom`, `nouvelle_description`, `nouveaux_stigmates`, `prompt_image` → création ;
   - `"aucun"` → rien.
4. **Aucune vérification** que `id_existant` fait partie de la liste [CODE] : l'id rendu par l'IA est écrit tel quel dans `Lieu_Actuel`.

Un bâtiment créé par un éditeur est donc **sélectionnable aussitôt** : il apparaît dans la liste dès qu'il porte le bon `ID_Lieu`.

### 2.5 Plusieurs bâtiments du même type dans un lieu

- **Aucun champ « type »** : un bâtiment n'est qu'un nom [CODE]. Deux « Taverne » dans un même lieu sont possibles ; seule l'IA les distingue par leur nom. **Conseil** : des noms distincts (« Taverne du Bouc », « Taverne du Port »).
- Limite : `MAX_BATIMENTS = 4` ne vaut que pour la création d'un POI (`poi_creation.js:34`). MIA_Batiment n'a **aucune limite**.

### 2.6 Nouveau bâtiment pendant le récit : ordre exact des écritures

`updateDoc(partie, { Lieu_Actuel: nouvelID })` → `setDoc(Monde_Batiment/nouvelID, …)` → image en fond → `updateDoc(URL_Cloudinary)`. **Pas de transaction** : si le `setDoc` échoue, la partie pointe vers un bâtiment inexistant [DÉDUIT].

---

## 3. `Monde_PNJ` : schéma exhaustif

### 3.1 Les sept créateurs de PNJ (tous à reproduire ou respecter)

| # | Créateur | Fichier : ligne | Champs écrits |
|---|---|---|---|
| 1 | **MIA_PNJ** (nom repéré dans la réponse du narrateur) et **MIA_CASTING** (fiche préparée avant le narrateur, écrite quand il cite le nom) | `ia_master.js:825-852` (`enregistrerFichePNJ`) | `Description_Physique, ID_Batiment, ID_Lieu, Nom_PNJ, Occupation, Race, Secret_Mental, Statut:"Vivant", Style_De_Parole, URL_Cloudinary:"", Tenue?, ID_Partie, Version_Creation` puis l'âme (`SOCIAL.naissancePnj`) puis `URL_Cloudinary` (portrait) |
| 2 | **MIA_ILLUSTRATEUR** (portrait d'un nom cité sans fiche) | `illustrations_recit.js:452-467` | `Nom_PNJ, Race, Description_Physique, URL_Cloudinary, Tenue?, Statut, Occupation:"", Secret_Mental:"", Style_De_Parole:"", ID_Lieu, ID_Batiment, Origine:"MIA_ILLUSTRATEUR", ID_Partie, Cree_Le, Version_Creation` — **sans âme** (MIA_AME la donnera à la première scène) |
| 3 | **Thémès** (narrateur du camp, un par partie) | `camp.js:147-158` | `Nom_PNJ, Race, Occupation, Description_Physique, Style_De_Parole, Secret_Mental:"", Statut, URL_Cloudinary:"", ID_Lieu:"", ID_Batiment:"", ID_Partie, Narrateur:true, Ne_Combat_Pas:true, Immortel:true, Membre_Du_Clan:true, Version_Creation` + âme + liens vers les héros, dans le même `writeBatch` |
| 4 | **Recrue DEV** | `recrutement.js:171-184` | `Nom_PNJ, Race, Genre, Occupation, Description_Physique, Style_De_Parole, Secret_Mental:"", Statut, URL_Cloudinary:"", ID_Lieu:"", ID_Batiment:"", ID_Partie, Membre_Du_Clan:true, Niveau:1, XP:0, Classe:"", Version_Creation` |
| 5 | Recrutement (PNJ déjà existant) | `recrutement.js:58-61`, `recrutement.js:112` | ajoute `Membre_Du_Clan:true, Niveau:1, XP:0` (merge), puis `Classe` |
| 6 | Incarner un PNJ du camp | `expedition.js:76` | ajoute `Caracs` (merge) |
| 7 | Combat, camp, avatars | `groupe.js:386`, `camp.js:488`, `camp_avatars.js:224-229, 257, 267, 293` | `Blessures`, `Statut:"Mort"`, `XP` (increment), `Images_Camp`, `Images_Camp_Armure`, `Images_Camp_En_Cours`, `URL_Cloudinary` |

Autres modifications : `ID_Lieu`/`ID_Batiment` (MIA_DEPLACEMENT `ia_master.js:1223, 1239` ; `ramenerDansLaScene` `ia_master.js:763` ; compagnie `groupe.js:86`) ; `Statut:"Mort"` (MIA_MORT `ia_master.js:1571`, combat `groupe.js:386`) ; `URL_Cloudinary` (`ia_master.js:1131, 2834`, `illustrations_recit.js:452`).

Suppression : `social.js:280-307` (`supprimerPnj`, depuis les fils invisibles) et la cascade d'un lieu (`villages_regionaux.js:875`).

### 3.2 Champs

| Champ | Type | Oblig. | Défaut à la lecture | Contraintes et valeurs | Rôle, lecteurs | S'il manque |
|---|---|---|---|---|---|---|
| *(id)* | string `PNJ_<4 chiffres>_<Nom>` | oui | — | 4 chiffres aléatoires complétés de zéros ; nom avec chaque caractère non `[a-zA-Z0-9]` → `_` (**les accents deviennent aussi `_`** : « Maël » → `Ma_l`). Thémès : `PNJ_THEMES_<idPartie>` (`CP.idThemes`). **Aucun contrôle de collision** | clé partout (Ames, Liens, Camp.Membres, Suiveurs, Personnages) | — |
| `Nom_PNJ` | string | **oui** | — | nom propre court ; comparé **sans accents, sans casse et sans titres** (`memeNomPNJ`, `TITRES_PNJ`) | recherche `where("Nom_PNJ", "in"/"==", …)`, narrateur, social, livre | le PNJ ne peut plus être retrouvé par son nom ; il serait recréé |
| `Race` | string | oui | `"Humain"` | **doit être le `Nom` exact d'un document `Monde_Races`** (sinon `validerRacePNJ` met `"Humain"` à la création ; à la lecture, `raceDuGrimoire` compare sans accents ni casse et accepte un pluriel en « s ») | portrait (`Descriptif_Physique` de la race + `traitsImposesRace`), camp, combat | traité comme Humain |
| `Occupation` | string | conseillé | `""` | métier libre | narrateur, social (MIA_AME), avatars du camp | rien |
| `Description_Physique` | string | conseillé | `""` | **haut du corps** : sexe, âge, visage, coiffure, expression, objets ; fidèle à la race (un Gob a toujours la peau verdâtre) | **prompt du portrait**, narrateur, MIA_AME (300 premiers caractères) | portrait sans description |
| `Secret_Mental` | string | conseillé | `""` | secret qui guide son comportement, jamais révélé tel quel | narrateur, discussion privée, livre des liens, social | rien |
| `Style_De_Parole` | string | conseillé | `""` | façon de parler ; copiée dans `psyche.style` de l'âme (200 caractères max) | narrateur, combat RP, discussion privée, récit | parole neutre |
| `Statut` | string | **oui** | — | **`"Vivant"` ou `"Mort"`** (aucune autre valeur écrite) | filtré `!== "Mort"` partout | un statut absent n'est pas « Mort » : le PNJ reste actif [DÉDUIT] |
| `Tenue` | **map** `{ titre, description, type, palette }` (voir 3.3) | non | absent | sortie de `window.choisirTenuePNJ` | prompt du portrait, `grimoire_fiches.js`, `camp_pur.js` | portrait avec une tenue tirée au hasard (illustrateur) ou décrite dans le physique |
| `URL_Cloudinary` | string (URL) | non | `""` | portrait **PNG détouré, 1024×1792**, dossier `PNJ`, avec `q_auto,f_auto` | récit (avatar en pleine page), fiche, camp (`reference`) | pas de portrait ; l'illustrateur peut en créer un |
| `ID_Lieu` | string `L_…` ou `""` | oui (`""` permis) | `""` | un lieu existant ; **dans un bâtiment, c'est le lieu parent** | `where("ID_Lieu", "==", …)` : contexte du narrateur, social (`pnjDuLieu`), cascade | PNJ hors de toute scène (cas normal des membres du camp et de Thémès) |
| `ID_Batiment` | string `B-…` ou `""` | oui (`""` permis) | `""` | un bâtiment **du même `ID_Lieu`** | `where("ID_Batiment", "==", …)` | hors des bâtiments |
| `ID_Partie` | string | **oui** pour un PNJ propre à une partie | `""` | id d'un document `Systeme_Parties` ; **vide = visible dans toutes les parties** (voir § 4) | `estDeLaPartiePNJ`, `where("ID_Partie", "==", …)` (`ia_master.js:715`, `recrutement.js:221`, `social.js:596`) | PNJ « global » |
| `Version_Creation` | number | non | `0` | version du jeu à la création (`window.VERSION_IVALIS`) | `camp.js` (Thémès), filtres d'anciens PNJ [NON VÉRIFIÉ en détail] | traité comme un très ancien PNJ |
| `Origine` | string | non | absent | `"MIA_ILLUSTRATEUR"` seulement | personne | rien |
| `Cree_Le` | number (ms) | non | absent | illustrateur seulement | personne | rien |
| `Genre` | string | non | absent | `"Homme"` ou `"Femme"` (recrue DEV) | fiche d'aventurier, portrait de héros | rien |
| `Membre_Du_Clan` | boolean | non | absent | `true` si au camp | `camp.js`, `recrutement.js` | — (la vérité est `Systeme_Parties.Camp.Membres`) |
| `Niveau`, `XP` | number | non | absent | niveau 1, XP ≥ 0 ; XP en `increment` | camp, expérience | niveau 1 / 0 |
| `Classe` | string | non | absent | le **`nom`** d'une classe (`window.CLASSES_PAR_DEFAUT`, collection `Classes`) ou `""` | fiche d'aventurier | à choisir |
| `Caracs` | map `{ force, dex, con, int, sag, cha }` (nombres, 8 à 16 à la création ; achat de 22 points, `camp_pur.js:1322-1324`) | non | absent | copiée dans `Caracteristiques/{id}` | incarnation, camp | répartie par les joueurs |
| `Blessures` | array `[{ uid, id, combats?, jours?, soins?, definitif?, prochainJet?, … }]` | non | `[]` | entrées de `window.entreeBlessure` (`blessures.js:222`) | combat, soins | aucune |
| `Narrateur`, `Ne_Combat_Pas`, `Immortel` | boolean | non | absent | Thémès seulement | social (`estNarrateur`), camp, combat | — |
| `Images_Camp` | array `[{ url, pose }, { url, pose }]` | non | absent | deux images du camp | `camp_avatars.js` | refaites par la veille du camp |
| `Images_Camp_Armure` | string | non | `""` | uid de l'armure montrée | idem | — |
| `Images_Camp_En_Cours` | number (ms) ou 0 | non | 0 | verrou entre postes | idem | — |
| `Memoires_Groupes` | map `{ <idPartie>: string }` | non | absent | **lu mais jamais écrit par le code actuel** (`ia_master.js:102, 135, 163`, `groupe.js:80`) : champ hérité, devient `Memoires` (défaut « Aucun souvenir de ce groupe. ») | narrateur | « Aucun souvenir de ce groupe. » |
| `Memoires` | string | non | — | ne sert que dans la copie envoyée au narrateur | — | — |

**Champs ajoutés en mémoire seulement, jamais en base** : `Suiveur: true` (`groupe.js:83`), `Place_Expedition: true` (`ia_master.js:161`), `idDoc`, `__id`.

### 3.3 La tenue, structure complète

Produite par `window.choisirTenuePNJ(titre, proposees, hasard)` (`variations_tenues.js:356-366`) :

```json
{
  "titre": "Philosophe d'Athènes",
  "description": "Himation de laine écrue drapé en diagonale sur un chiton long, bordure tissée de méandres grecs, ceinture de cordelette nouée, sandales lacées.",
  "type": "Armure légère",
  "palette": "blanc cassé et bleu égéen"
}
```

- `titre` et `description` : une entrée de `window.VARIATIONS_TENUES[type]` (`variations_tenues.js:23`) ; `type` ∈ `"Armure légère"`, `"Armure intermédiaire"`, `"Armure lourde"`. La `description` ci-dessus est **raccourcie à l'exemple** : la vraie est le texte complet de l'entrée.
- `palette` : une entrée de `window.PALETTES_TENUES` (`variations_tenues.js:243`), par exemple `"bronze chaud et rouge écarlate"`.
- Le portrait la lit par `window.texteVariationTenue(v)` : `"<titre> — <description> Couleurs dominantes : <palette>."`
- Un éditeur peut écrire une tenue **libre** avec les mêmes quatre clés : rien ne vérifie qu'elle vient de la liste.

### 3.4 Références vers les référentiels

| Référence | Champ | Comment elle est résolue |
|---|---|---|
| Race | `Race` (le `Nom`) | `Monde_Races` lue en entier ; correspondance sans accents ni casse (`raceDuGrimoire`, `ia_master.js:810-814`) |
| Classe | `Classe` (le nom) | `window.CLASSES_PAR_DEFAUT` / collection `Classes` ; id `CLASSE_<NOM>` (`classes.js:33-36`) |
| Caractéristiques | `Caracs` puis `Caracteristiques/{idPNJ}` | même id que le PNJ |
| Compétences | **aucune sur `Monde_PNJ`** | elles vivent dans `Personnages/{id}/Competences`, une fois le PNJ incarné |
| Équipement | **aucun sur `Monde_PNJ`** | `Personnages/{id}` (`Deck_Equipe`, etc.) après incarnation ; la tenue n'est qu'une description visuelle |

### 3.5 JSON d'un PNJ complet (forme `enregistrerFichePNJ`, valeurs inventées)

```json
{
  "Description_Physique": "Femme d'une quarantaine d'années, visage hâlé, cheveux noirs tressés, regard méfiant, un trousseau de clés de bronze à la ceinture.",
  "ID_Batiment": "B-482913",
  "ID_Lieu": "L_04821_Pont_de_Kallias",
  "Nom_PNJ": "Myrto",
  "Occupation": "Percepteuse du péage",
  "Race": "Humain",
  "Secret_Mental": "Elle détourne une part du péage pour racheter la liberté de son frère.",
  "Statut": "Vivant",
  "Style_De_Parole": "Phrases courtes, chiffres précis, jamais de tutoiement.",
  "URL_Cloudinary": "https://res.cloudinary.com/<compte>/image/upload/q_auto,f_auto/…/PNJ/….png",
  "Tenue": { "titre": "<titre>", "description": "<description complète>", "type": "Armure légère", "palette": "ocre et terre de Sienne" },
  "ID_Partie": "<id de partie>",
  "Version_Creation": 538
}
```

### 3.6 JSON minimal d'un PNJ sans IA

```json
{
  "Nom_PNJ": "Myrto",
  "Race": "Humain",
  "Occupation": "Percepteuse du péage",
  "Description_Physique": "…",
  "Secret_Mental": "",
  "Style_De_Parole": "",
  "Statut": "Vivant",
  "URL_Cloudinary": "",
  "ID_Lieu": "L_04821_Pont_de_Kallias",
  "ID_Batiment": "",
  "ID_Partie": "",
  "Version_Creation": 0
}
```

C'est exactement le jeu de champs que l'illustrateur écrit sans IA de texte. **L'âme n'est pas obligatoire** : `assurerAmes` la crée (MIA_AME) à la première scène où le PNJ est présent (`social.js:209-233`). Sans clé Gemini, elle reçoit une psyché moyenne (`Psyche_Par_Defaut: true`).

### 3.7 Identifiants et compteurs

- Aucun compteur. Les ids `PNJ_####_Nom` laissent 10 000 tirages par nom : le risque de collision est faible mais réel pour des noms courants, et `setDoc` **écraserait** l'autre fiche [CODE].
- **Doublons de nom** : `pnjExistant` (`ia_master.js:727-741`) cherche d'abord dans les PNJ de la partie, puis `where("Nom_PNJ", "in", variantes)` **restreint à la partie** (`estDeLaPartiePNJ`). Un PNJ global (sans `ID_Partie`) est donc trouvé par toutes les parties, ce qui empêche de le recréer [CODE].

---

## 4. PNJ globaux et PNJ propres aux parties

### 4.1 Ce que fait `ID_Partie` aujourd'hui

```js
// ia_master.js:699-702
function estDeLaPartiePNJ(fiche) {
  const p = window.ID_PARTIE_COURANTE || "";
  return !!fiche && (!fiche.ID_Partie || !p || fiche.ID_Partie === p);
}
```

| Cas | Visible dans la partie P ? |
|---|---|
| `ID_Partie === P` | oui |
| `ID_Partie` d'une autre partie | non |
| **`ID_Partie` vide ou absent** | **oui, dans toutes les parties** |

### 4.2 Requêtes

| Requête | Filtrée par partie ? |
|---|---|
| Contexte du narrateur `where("ID_Lieu"/"ID_Batiment", "==", …)` (`ia_master.js:95, 128`) | oui, après coup (`estDeLaPartiePNJ`) |
| `lirePnjDeLaPartie` `where("ID_Partie", "==", p)` | **ne voit pas les PNJ globaux** (mais `pnjExistant` les trouve ensuite par leur nom) |
| `pnjDuLieu` du social (`social.js:131-138`) : `x.ID_Partie === p` | **exclut les PNJ globaux** : un PNJ global ne reçoit jamais de « lien d'avant » à la naissance d'un voisin |
| Recrutement `where("ID_Partie", "==", …)` (`recrutement.js:221`) | exclut les globaux |
| Livre du social `where("ID_Partie", "==", p)` (`social.js:596`) | exclut les globaux de la liste lue d'un coup ; leurs âmes et liens existent quand même |
| Cascade d'un lieu (`villages_regionaux.js:868-872`) | **non : supprime les PNJ de toutes les parties** |
| `supprimerPnj` (`social.js:288`) | refuse un PNJ d'une autre partie ; **accepte un global** |

### 4.3 Ce qui se passe pour un PNJ global (sans `ID_Partie`) — [CODE] puis [DÉDUIT]

| Événement dans une partie | Champ touché | Effet sur les autres parties |
|---|---|---|
| Mort (MIA_MORT, combat) | `Monde_PNJ.Statut = "Mort"` | **il est mort partout** |
| Il suit le groupe (MIA_DEPLACEMENT, compagnie, `ramenerDansLaScene`) | `ID_Lieu`, `ID_Batiment` | **il quitte son lieu dans toutes les parties** |
| Recrutement | `Membre_Du_Clan`, `Niveau`, `XP`, `Classe`, `Caracs` ; `Personnages/{id}` (une seule fiche par id) | la fiche d'aventurier et `Caracteristiques/{id}` sont **uniques** : deux parties qui le recrutent partagent la même fiche (avec `ID_Partie` de la première) |
| Blessures | `Blessures` | partagées |
| Portrait refait | `URL_Cloudinary` | partagé (souhaitable) |
| Images du camp | `Images_Camp…` | partagées |
| Suppression depuis les fils invisibles | document supprimé | **il disparaît partout** ; les âmes des autres parties restent orphelines |
| Âme, liens, souvenirs | `Systeme_Parties/{P}/Ames/{id}` … | **par partie** : correct |

### 4.4 Données permanentes et état par partie

| Permanent (création éditeur) | État de partie (aujourd'hui dans `Monde_PNJ`, donc partagé) | Déjà par partie |
|---|---|---|
| `Nom_PNJ`, `Race`, `Occupation`, `Description_Physique`, `Secret_Mental`, `Style_De_Parole`, `Tenue`, `URL_Cloudinary`, `Genre`, lieu **d'origine** (`ID_Lieu`, `ID_Batiment`) | `Statut`, `ID_Lieu`/`ID_Batiment` **courants**, `Membre_Du_Clan`, `Niveau`, `XP`, `Classe`, `Caracs`, `Blessures`, `Images_Camp*` | `Ames`, `Liens`, `Souvenirs`, `Evenements_Sociaux`, `Social/etat`, `Suiveurs`, `Camp.Membres`, (`Memoires_Groupes` hérité) |

### 4.5 Adaptations nécessaires (à faire dans le jeu, **pas faites**)

Option la plus simple et la plus sûre : **l'éditeur ne crée pas de PNJ global vivant.** Il crée des **gabarits**, et le jeu en fait une copie par partie.

1. L'éditeur écrit le PNJ avec un marqueur, par exemple `Gabarit: true`, et `ID_Partie: ""`.
2. Le jeu, quand une partie entre dans le lieu (`preparerEnvironnement`), copie chaque gabarit du lieu en `PNJ_####_Nom` avec `ID_Partie = P` et `Gabarit_Source = <id du gabarit>`, s'il n'en a pas déjà une copie.
3. `estDeLaPartiePNJ` et les requêtes du contexte **excluent** les gabarits (`!fiche.Gabarit`).

Avantages : tout le code d'état (mort, déplacement, recrutement, blessures, âme) reste valable sans changement. Points à modifier : `estDeLaPartiePNJ` (`ia_master.js:699`), `preparerEnvironnement` (`ia_master.js:95-139`), `pnjExistant` (pour ne pas confondre un gabarit et sa copie), la cascade (`villages_regionaux.js:861`) et `supprimerPnj`.

Autre option (plus lourde) : garder un PNJ global et déplacer son état dans `Systeme_Parties/{P}/Etat_PNJ/{id}`. Cela touche au moins `ia_master.js` (contexte, MIA_MORT, MIA_DEPLACEMENT, `ramenerDansLaScene`), `groupe.js`, `recrutement.js`, `expedition.js`, `camp.js`, `camp_avatars.js`, `social.js`. **Déconseillé.**

En attendant ces changements, **ne pas écrire de PNJ avec `ID_Partie` vide** depuis l'éditeur, sauf à accepter les effets du § 4.3.

---

## 5. Âmes, liens, souvenirs, social, événements

Tout vit sous `Systeme_Parties/{idPartie}/` : **c'est entièrement propre à une partie** [CODE, `social.js:1-24`]. Moteur pur : `social_pur.js` ; écritures : `social.js`.

### 5.1 `Ames/{id}` (id = id du PNJ ou `idPersonnage` du héros)

```json
{
  "id": "PNJ_0412_Myrto", "type": "pnj", "nom": "Myrto", "ref": "PNJ_0412_Myrto",
  "psyche": {
    "traits": { "prudence": 70, "impulsivite": 25, "loyaute": 55, "empathie": 40, "orgueil": 60, "sociabilite": 35 },
    "valeurs": ["famille", "ordre"],
    "objectifs": ["Racheter la liberté de son frère"],
    "faille": "Elle ne supporte pas qu'on la prenne en défaut.",
    "masque": "Fonctionnaire impassible.",
    "style": "Phrases courtes, chiffres précis."
  },
  "disposition": { "niveau": -1, "base": -1, "nature": "", "raison": "Les voyageurs armés fraudent le péage." },
  "humeur": null, "statut": "vivant", "Version": 1, "Cree_Le": 1764800000000
}
```

- **Traits** (`P.TRAITS`) : `prudence`, `impulsivite`, `loyaute`, `empathie`, `orgueil`, `sociabilite` ; **0 à 100**, défaut **50** (`psycheValide`, `social_pur.js:159-172`).
- **Valeurs** (`P.VALEURS`) : `honneur`, `famille`, `liberte`, `ordre`, `foi`, `savoir`, `richesse`, `pouvoir`, `justice`, `compassion` ; 0 à 3, sans accents.
- `objectifs` : 0 à 3 textes de 200 caractères ; `faille`, `masque`, `style` : 200 caractères.
- **Disposition** (`P.DISPOSITIONS`) : `mefiant` -2, `reserve` -1, `neutre` 0, `bienveillant` 1, `chaleureux` 2. Tirage à la naissance : 18 % « sympathique de nature » (au moins +1), 7 % « mauvais a priori » (-1) (`tirerDisposition`, `social_pur.js:420-427`).
- `humeur` : `null` ou un objet tiré des `EMOTIONS` (`calme`, `joie`, `colere`, `peur`, `tristesse`, `honte`, `gratitude`, `mefiance`), valable `DUREE_HUMEUR = 3` réponses.
- `statut` : `"vivant"` ou `"mort"` (`marquerMort`).
- Champs facultatifs : `Psyche_Par_Defaut`, `Traits_Du_Joueur`, `Narrateur` (Thémès), `memoire` et `memoireMaj` (mémoire consolidée, `social.js:562`).
- **Création** : `naissancePnj` (dans le `writeBatch` de la naissance, si l'IA a donné une psyché) ; sinon `assurerAmes` à la première scène (MIA_AME, `fetchGemini("social")`, 10 âmes au plus par appel).

### 5.2 `Liens/{de~vers}` (clé `P.cleLien(de, vers)` = `"<de>~<vers>"`)

```json
{
  "de": "PNJ_0412_Myrto", "vers": "<idPersonnage>",
  "axes": { "confiance": -8, "respect": 2, "attachement": -3, "dette": 0, "crainte": 0, "familiarite": 5, "attirance": 0 },
  "origine": "rencontre", "etiquette": "", "histoire": "", "majLe": 1764800000000, "derniers": []
}
```

- **Axes et bornes** (`social_pur.js:38-42`) : `confiance`, `respect`, `attachement`, `dette` : **-100 à 100** ; `crainte`, `familiarite`, `attirance` : **0 à 100**. Défaut : 0 partout (`axesVides`).
- `origine` : `"preexistant"` (lien d'avant la rencontre), `"rencontre"`, `"groupe"` (entre héros, `familiarite: 40`).
- **Liens d'avant** : types IA `famille`, `ami`, `amour`, `voisin`, `rival`, `ennemi`, `patron_de`, `employe_de`, `mentor_de`, `eleve_de`, `creancier_de`, `debiteur_de` (`LIENS_IA`, `social.js:89-93`) ; valeurs de départ dans `LIENS_PREEXISTANTS` (`social_pur.js:122-132`), nuancées de ±10 %. **Seulement avec un PNJ du même lieu et de la même partie.**
- **Première rencontre** : `premiereImpression(psyche, reputation, disposition)` pour le PNJ vers le héros ; `familiarite: 5` pour le héros vers le PNJ.
- `derniers` : les 5 derniers événements entre les deux. `fort` : lien fort (amitié, amour) (`liens_forts.js`).
- Thémès : `CP.lienThemesVers` (`camp_pur.js`).

### 5.3 `Souvenirs/{id}`

```json
{ "ame": "PNJ_0412_Myrto", "texte": "Ils ont payé le péage sans discuter.", "sujets": ["<idPersonnage>"],
  "importance": 1, "tour": 12, "dateJeu": "Jour 4 de l'an …", "message": "<id du message>", "Le": 1764800000000 }
```

Ids : `<idMessage>_<k>` ou `t<tour>_<k>` (scène), `<cle>_<ame>_<ms>` (`noterSouvenir`), `fort_…`, `rupture_…`. `importance` : 1 à 3. `evenement` facultatif. Consolidation et oubli : `social.js:540-565, 790-800`.

### 5.4 `Evenements_Sociaux/{n}` (n sur 6 chiffres) et `Social/etat`

- Événement : `{ numero, tour, message, dateJeu, type, acteur, cible, gravite, discret, resume, temoins[], rapporte?, changements[{ de, vers, axe, avant, apres }], annule, Le }`, plus `par` pour les ajustements (`social.js:454-461, 659, 692`).
- `Social/etat` : `tour`, `compteur`, `historique` (30 derniers), mémoire courte, `dernieresInitiatives`, `momentsLiens` (8 derniers) (`social.js:405-498, 777, 897`).

### 5.5 Ce qu'un éditeur peut écrire, et ce qui reste à la partie

| Donnée | Éditable par un éditeur de monde ? |
|---|---|
| Psyché « de naissance » d'un PNJ (traits, valeurs, objectifs, faille, masque) | **Pas de place pour elle aujourd'hui dans `Monde_PNJ`.** Adaptation proposée : un champ `Psyche_Initiale` (même forme que `psyche`) sur la fiche, que `assurerAmes` et la copie de gabarit utiliseraient à la place de MIA_AME. |
| Disposition de départ | idem : `Disposition_Initiale` (un mot de `DISPOSITIONS` + raison) |
| Liens d'avant entre PNJ d'un même lieu | idem : `Liens_Initiaux: [{ vers: <id PNJ>, type: <type LIENS_IA>, histoire }]`, recopiés en `Liens` à la naissance dans chaque partie |
| Âmes, liens, souvenirs, événements, état | **Propres à la partie : l'éditeur ne doit pas y écrire.** |

---

## 6. Images des lieux, bâtiments et PNJ

Toutes les images passent par **OpenAI** (génération) puis **Cloudinary** (dépôt signé SHA-1 dans le navigateur, avec les clés de `localStorage`). Les URL en base ont presque toujours `/upload/q_auto,f_auto/`. Aucun redimensionnement n'est demandé à Cloudinary [CODE].

| Image | Fonction | Modèle, taille, format | Prompt | Dossier Cloudinary | Champ |
|---|---|---|---|---|---|
| Calque d'un village ou d'un POI | `fabriquerCalque` (`villages_regionaux.js:731`) ; exposée : `window.fabriquerCalqueLieu(o, visuel, sujet)` (`:742`) | **édition** (`/v1/images/edits`) du carré de carte découpé, **masque** central ; `gpt-image-2`, puis `gpt-image-1.5`, puis `gpt-image-1` ; **1024×1024**, `quality: "low"`, PNG ; recomposé : couleurs accordées à la couronne, **fondu vers des bords transparents** (`composerCalqueVillage`), réduit à `cotePixels × 2` (256 à 1024 px) | `promptImage(visuel, sujet)` (anglais, `:619-628`) | `Villages_Regions` | `URL_Calque_Region` |
| Illustration d'un lieu | `genererEtStockerImageLieu` ; exposée : `window.genererImageLieu` | `gpt-image-2`, **1792×1024**, **webp**, `quality: "low"` ; trois essais (5 s, 15 s, 30 s) | « Ne dessine aucun texte » + description + `window.styleGravure({ personnages: false })` | `Lieux` | `URL_Cloudinary` |
| Icône de carte | `genererEtStockerIconeCarte` | `gpt-image-1.5`, 1024×1024, **fond transparent**, PNG | nom + description | `Icones_Cartes` | `URL_Icone_Carte` (non affichée) |
| Illustration d'un bâtiment | `genererEtStockerImageBatiment` (`ia_master.js:236`) ; exposée : `window.genererImageBatiment` | `gpt-image-2`, **1792×1024**, **webp**, `quality: "low"` | même style gravure | `Batiments` | `URL_Cloudinary` |
| Portrait d'un PNJ | `genererEtStockerImagePNJ` (`ia_master.js:494`) ; exposée : `window.portraitPnjFaconAvatar(description, race, tenue)` (`:493`) | `gpt-image-2`, **1024×1792**, PNG, `quality: "medium"` ; **fond magenta #FF00FF**, **détouré** dans un canvas (`detourerFondMagentaPNJ`, `:388-475`) puis **renvoyé sur le même `public_id`** | race (`Descriptif_Physique` + `traitsImposesRace`), tenue, description, style (`recupererInstructionStyleBackend`), « trois quarts vers la gauche, plan américain » | `PNJ` | `URL_Cloudinary` |
| Images du camp d'un membre | `camp_avatars.js` | (voir ce fichier) | — | — | `Images_Camp` |
| Avatar de Thémès | `window.genererPortraitHeros` | portrait de héros | — | — | `URL_Cloudinary` |

Notes :
- `window.PORTRAITS_PNJ_EN_PAUSE = false` (`ia_master.js:489`) : les portraits ne sont **pas** en pause.
- **Supprimer** : `window.supprimerImageCloudinary(url)` et `idPublicCloudinary` (`ia_master.js:~1460-1515`) ; `window.oublierImages(urls, raison)` (liste « à oublier ») [NON VÉRIFIÉ : ce que fait exactement `oublierImages`].
- **Régénérer** : `window.redessinerVillageRegion(id)` (calque) ; régénération des images du lieu actuel (`ia_master.js:~1725-1780`) ; rien pour un bâtiment seul.
- **Importer une image faite à la main** : **aucune fonction d'import** n'existe [CODE]. Un éditeur devra déposer sur Cloudinary (même signature : `folder=<dossier>&timestamp=<ts><secret>` en SHA-1) et écrire l'URL avec `/upload/q_auto,f_auto/`. Pour un portrait importé, **un fond transparent est nécessaire** (le livre et le camp posent le portrait sur la page).
- **Prévisualiser, publier** : pas de brouillon. Une URL écrite est aussitôt visible dans toutes les parties (lieux et bâtiments globaux).
- Rappel : ces fonctions vivent dans le navigateur du jeu (modules ES et `window.*`). Un éditeur **séparé** ne peut pas les appeler ; il doit les **recopier** (prompts, tailles, détourage, composition du calque).

---

## 7. Référentiels

| Référentiel | Source | Structure | Codé en dur / Firestore | Récupération par l'éditeur |
|---|---|---|---|---|
| **Races** | `Monde_Races` (édition dans les paramètres, `app.js:6984-7061`) | `{ Nom, Descriptif_Physique, Place_Monde }` ; id du document libre | **Firestore** ; `"Humain"` toujours ajouté en tête (`lireRacesDuGrimoire`) ; règles d'espèce en dur dans `lore_ivalis.js` (`traitsImposesRace`) | `getDocs(Monde_Races)` |
| Types de lieu | `poi_catalogue.js` (`CATALOGUE_POI`) + `"Village"` | voir § 1.6 | en dur | recopier ou charger le script (aucun `import`) |
| Familles de lieu | idem | 11 familles | en dur | idem |
| Niveaux de sécurité | `SECURITES` (`villages_regionaux.js:58`, `poi_creation.js:33`) | 5 chaînes | en dur (deux copies) | recopier |
| Types de bâtiment | **aucun** | — | — | — |
| Occupations | **aucune liste** | texte libre | — | — |
| Factions | **aucune** dans le code des PNJ et des lieux [CODE] | — | — | — |
| Statuts de PNJ | `"Vivant"`, `"Mort"` | 2 chaînes | en dur | recopier |
| Traits, valeurs, émotions, dispositions, axes | `social_pur.js` | § 5 | en dur (module ES pur, importable) | `import` du module |
| Tenues | `variations_tenues.js` (`VARIATIONS_TENUES`, `PALETTES_TENUES`) | § 3.3 | en dur | charger le script |
| Équipements | `objets.js` et collection(s) d'objets du joueur [NON VÉRIFIÉ en détail : hors du périmètre des PNJ, qui n'en ont pas] | — | — | — |
| Classes | `classes.js` : `window.CLASSES_PAR_DEFAUT` + collection `Classes` | `{ id: "CLASSE_<NOM>", ordre, nom, imageTarot, imageFond }` | en dur + Firestore | `getDocs(Classes)` ou recopier |
| Caractéristiques | `force`, `dex`, `con`, `int`, `sag`, `cha` (`camp_pur.js:705-706`) | nombres | en dur ; valeurs dans `Caracteristiques/{id}` | recopier |
| Compétences | `competences.js`, `Personnages/{id}/Competences` | — | Firestore par personnage | hors périmètre des PNJ |
| Régions et cartes | `Carte_Monde/Regions` (voir le premier audit) | numéros 1 à 13 | Firestore | `getDoc` |

---

## 8. Opérations A à I : écritures exactes

Aucune de ces opérations n'existe aujourd'hui comme fonction d'éditeur. Pour chacune : ce que le jeu fait déjà (s'il le fait) et ce qu'un éditeur devrait écrire pour rester compatible.

**A. Créer un lieu**
- Jeu : un `setDoc(Monde_Lieux/L_…)` seul, puis des `updateDoc` d'images en fond. Aucun batch.
- Éditeur : `setDoc` du JSON du § 1.4, **avec le calque déjà prêt** (sinon le lieu est invisible un moment). Aucune autre collection n'est touchée.

**B. Créer un bâtiment**
- Jeu : `setDoc(Monde_Batiment/B-…)`. MIA_Batiment change aussi `Lieu_Actuel`, mais c'est un déplacement du groupe, pas la création elle-même.
- Éditeur : `setDoc` du § 2.3. Vérifier que `ID_Lieu` existe.

**C. Créer un PNJ dans un lieu**
- Jeu : `setDoc(Monde_PNJ)` avec `ID_Lieu = L…` et `ID_Batiment = ""`, puis le `writeBatch` de l'âme (`Ames` + `Liens` d'avant), puis `updateDoc(URL_Cloudinary)`.
- Éditeur : `setDoc` du § 3.6, avec `ID_Partie` = la partie visée (voir § 4). L'âme peut attendre `assurerAmes`.

**D. Créer un PNJ dans un bâtiment**
- Comme C, avec `ID_Batiment = B…` **et `ID_Lieu` = le lieu parent du bâtiment** (`enregistrerFichePNJ`, `ia_master.js:829-831`). Un `ID_Lieu` vide ou faux le cache de `pnjDuLieu` et de la cascade.

**E. Déplacer un PNJ d'un bâtiment à un autre (même lieu)**
- Jeu : un `updateDoc { ID_Lieu, ID_Batiment }` (MIA_DEPLACEMENT, `ramenerDansLaScene`, compagnie).
- Éditeur : la même écriture. Aucune autre référence.

**F. Déplacer un PNJ dans un autre lieu**
- Même `updateDoc`. Mais aussi :
  - les liens d'avant restent (normal) ;
  - s'il est **suiveur** d'une partie (`Systeme_Parties.Suiveurs`), le jeu le ramènera au lieu du groupe au prochain passage (`groupe.js:84-86`) ;
  - s'il est **membre du camp**, son lieu ne compte pas au camp.

**G. Modifier un lieu**
- `updateDoc` champ par champ. **Ne jamais toucher `Reputations`.** Pour changer `Stigmates`, accepter que MIA_STIGMATE le réécrive. Après un déplacement, refaire le calque.

**H. Supprimer un bâtiment qui contient des PNJ**
- **Aucune fonction du jeu** ne supprime un bâtiment seul [CODE]. À écrire :
  1. lister `Monde_PNJ where ID_Batiment == B` ;
  2. pour chacun, soit `updateDoc { ID_Batiment: "" }` (il reste dans le lieu), soit le supprimer comme `supprimerPnj` ;
  3. pour chaque partie dont `Lieu_Actuel == B`, remettre `Lieu_Actuel = ID_Lieu` du bâtiment (sinon le narrateur lit un bâtiment absent) ;
  4. `deleteDoc(Monde_Batiment/B)` ;
  5. facultatif : supprimer l'image Cloudinary.
- Un `writeBatch` (500 écritures au plus) rend les étapes 2 à 4 atomiques. Le jeu, lui, n'en utilise pas pour ce genre d'opération.

**I. Supprimer un lieu avec ses bâtiments et ses PNJ**
- Jeu : `supprimerLieuEnBase(id)` (`villages_regionaux.js:861-880`, exposée `window.supprimerLieuEnBaseIvalis`) :
  1. bâtiments `where ID_Lieu == id` ;
  2. PNJ `where ID_Lieu == id`, puis `where ID_Batiment in [10 par 10]` ;
  3. `deleteDoc` un par un, **sans batch**, les erreurs sont seulement journalisées ;
  4. côté interface : `groupeEnAttenteSiBesoin` met **le groupe de la partie chargée sur ce poste** en attente.
- **Ce que la cascade ne fait pas** [CODE] :
  - elle supprime les PNJ de **toutes les parties** ;
  - elle **n'efface pas** leurs `Ames`, `Liens` ni `Souvenirs` (`oublierAme` n'est pas appelé) : **orphelins** dans chaque partie ;
  - elle ne retire les PNJ ni des `Suiveurs` ni de `Camp.Membres` ;
  - elle ne touche pas aux `Personnages/{id}` des PNJ incarnés ;
  - elle ne supprime **aucune image** sur Cloudinary ;
  - elle ne corrige `Lieu_Actuel` / `Position_Groupe.Lieu` que pour la partie ouverte sur ce poste.
- Un éditeur devrait faire tout cela, avec `social.oublierAme(p, id)` pour chaque partie concernée.

---

## 9. Exemples Firestore réels

**Aucun.** Ce conteneur n'a **aucun accès** à la base Firestore du jeu (pas de compte de service, pas d'export dans le dépôt, et l'audit n'a pas cherché à en obtenir). Tous les JSON de ce document viennent **du code** (marqués « valeurs inventées »). Pour les compléter, il faudrait un export anonymisé, par exemple depuis la console Firebase ou avec `gcloud firestore export`. Il permettrait de vérifier :
- quels champs hérités existent vraiment (`Memoires_Groupes`, anciens `Calque_Plein` absents, `Reputation_Min`, lieux sans `Carte_Regionale`) ;
- s'il y a des PNJ sans `ID_Partie` (créés avant v330) ;
- s'il y a des doublons d'id ou de nom.

---

## 10. Contrat de compatibilité pour l'éditeur

### 10.1 Lieu (`Monde_Lieux`)
- **Id** : `L_<5 chiffres>_<NomNettoyé>` ; commence **obligatoirement** par `L`.
- **Obligatoires** : `Nom_Du_Lieu` (string), `Carte_Regionale` (entier 1 à 13), `Position_Region { x, y ∈ [0, 1], taille ∈ [0,02 ; 0,3] }`.
- **Fortement conseillés** : `Description_Global`, `URL_Calque_Region` (+ `Calque_Plein: true`), `Reputations: {}`, `Stigmates: ""`, `URL_Cloudinary: ""`, `Niveau_De_Securite` ∈ `SECURITES`, `Type_Lieu`.
- **Facultatifs** : `Peuple_Dominant`, `Visuel_Village`, `Famille_POI`, `Graine_POI`, `Accroche_MJ`, `Prompt_Image`, `Terrain_Village`, `Origine`, `Cree_Le`, `Reputation_Min`.
- **Interdits à l'éditeur** (état des parties) : écrire `Reputations` d'un lieu existant.
- Tous les champs partent dans le prompt du narrateur : textes courts.

### 10.2 Bâtiment (`Monde_Batiment`)
- **Id** : `B-<entier>` ; commence par `B`.
- **Obligatoires** : `ID_Lieu` (lieu existant), `Nom_Batiment`.
- **Conseillés** : `ID_Batiment` (= id), `Description_Details`, `Stigmates`, `URL_Cloudinary`.

### 10.3 PNJ (`Monde_PNJ`)
- **Id** : `PNJ_<4 chiffres>_<Nom>`.
- **Obligatoires** : `Nom_PNJ`, `Race` (nom exact de `Monde_Races`), `Statut: "Vivant"`, `ID_Lieu` (lieu parent, même dans un bâtiment), `ID_Batiment` (`""` ou un bâtiment de ce lieu), **`ID_Partie` non vide** (§ 4).
- **Conseillés** : `Occupation`, `Description_Physique`, `Secret_Mental`, `Style_De_Parole`, `URL_Cloudinary` (PNG transparent, 1024×1792), `Tenue { titre, description, type, palette }`, `Version_Creation`.
- **Interdits à l'éditeur** (gérés par le jeu) : `Membre_Du_Clan`, `Niveau`, `XP`, `Classe`, `Caracs`, `Blessures`, `Images_Camp*`, `Narrateur`, `Immortel`, `Ne_Combat_Pas`.

### 10.4 Opérations annexes obligatoires
- Supprimer un PNJ : `Ames`, `Liens` (dans les deux sens), `Souvenirs` dans **chaque** partie concernée, `Suiveurs`, `Camp.Membres` (à vérifier), images. Modèle : `supprimerPnj` (`social.js:280`).
- Supprimer un bâtiment ou un lieu : § 8 H et I, plus `Lieu_Actuel` des parties.

### 10.5 Validations à faire dans l'éditeur (le jeu ne les fait pas)
- préfixes `L` et `B` ; pas de collision d'id (`getDoc` avant `setDoc`) ;
- `Carte_Regionale` 1 à 13 ; `x`, `y` dans [0, 1] ; `taille` dans [0,02 ; 0,3] ;
- `Race` dans `Monde_Races` ; `Niveau_De_Securite` dans `SECURITES` ;
- `ID_Batiment` appartenant à `ID_Lieu` ;
- nom de PNJ différent d'un nom de lieu ou de bâtiment (le jeu écarte un PNJ qui porte un nom de lieu : `estNomDeLieu`) ;
- nom de PNJ unique dans la partie (comparaison sans accents ni titres).

### 10.6 Incompatibilités connues
1. Un PNJ sans `ID_Partie` est partagé : mort, déplacement et recrutement touchent toutes les parties.
2. La cascade de suppression laisse des âmes, des liens et des souvenirs orphelins, et des images sur Cloudinary.
3. `Reputations` est réécrit sans transaction.
4. Les identifiants aléatoires peuvent entrer en collision (`setDoc` écrase).
5. Aucun import d'image ; les fonctions d'image sont attachées au navigateur du jeu.
6. Aucun champ « lieu sans calque voulu ».
7. Aucun champ pour une psyché, une disposition ou des liens initiaux.

### 10.7 Fonctions à réutiliser (à recopier : elles vivent dans le jeu)
`nouvelIdLieu`/`nouvelId`, `nouvelIdBatiment`, l'id de PNJ de `enregistrerFichePNJ`, `lireVillage` (lecture), `tirerGrainePoi`, `fabriquerCalque` + `composerCalqueVillage` + `masqueCentreVillage` + `promptImageVillage`, `genererEtStockerImageLieu`, `genererEtStockerImageBatiment`, `genererEtStockerImagePNJ` + `detourerFondMagentaPNJ`, `choisirTenuePNJ` + `texteVariationTenue`, `validerRacePNJ`/`raceDuGrimoire`, `psycheValide`, `liensPreexistants`, `supprimerLieuEnBase`, `supprimerPnj`, `oublierAme`.

### 10.8 Modifications du jeu à prévoir (aucune n'est faite)
1. PNJ gabarits et copie par partie (`Gabarit`, `Gabarit_Source`) : `estDeLaPartiePNJ`, `preparerEnvironnement`, `pnjExistant`, cascade.
2. Champs initiaux du social (`Psyche_Initiale`, `Disposition_Initiale`, `Liens_Initiaux`) lus par `naissancePnj`/`assurerAmes`.
3. Cascade complète (âmes, liens, souvenirs, suiveurs, camp, images, `Lieu_Actuel` de toutes les parties), dans un `writeBatch`.
4. `Reputations` en écriture de champ (`"Reputations.<idPartie>"`) ou en transaction.
5. Ne pas envoyer `Reputations` des autres parties ni `Graine_POI` dans le prompt du narrateur (`ia_master.js:2664`).
6. Drapeau « sans calque » respecté par le redessin.
7. Fonctions d'image sorties dans un module importable (ou un petit serveur), pour qu'un éditeur ne les recopie pas.

### 10.9 Non vérifié (récapitulatif)
- Contenu réel de Firestore (aucun accès) : champs hérités, PNJ sans partie, doublons, lieux ayant `Reputation_Min`.
- Rendu exact d'un lieu sans calque sur la carte (déduit, non affiché).
- Endroit précis où s'affiche l'image d'un bâtiment.
- Comportement de `window.oublierImages`.
- Usage complet de `Version_Creation` en lecture.
- Forme exacte des PNJ dans le prompt du narrateur au-delà de `preparerEnvironnement` (le document entier y est mis, moins `Memoires_Groupes` ; le texte final n'a pas été relu ligne à ligne).
- `v.hub` n'est jamais rempli par `lireVillage` : le sujet de dessin propre à Eraldur ne semble jamais servir (constat de lecture, non exécuté).
