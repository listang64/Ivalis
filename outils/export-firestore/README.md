# Export anonymisé de Firestore (lecture seule)

Cet outil lit la base Firestore d'Ivalis et écrit, **sur votre ordinateur seulement**, un export JSON anonymisé. Il sert à préparer la refonte de la gestion du monde et un éditeur de monde externe.

- **Lecture uniquement.** Aucune écriture, aucune modification, aucune suppression dans Firestore. Le code ne fait que des lectures (`get`, `listCollections`), et un garde-fou bloque toute méthode d'écriture. La garantie la plus forte reste un compte qui **n'a que le droit de lire** (étape 3, option A).
- **Aucune clé privée.** L'authentification passe par les *Application Default Credentials* de Google (`gcloud auth application-default login`). On ne crée ni ne télécharge aucun fichier de clé de compte de service.
- **Indépendant du jeu.** L'outil n'est pas chargé par le jeu et n'en change pas le fonctionnement.
- **Les exports ne vont jamais sur GitHub** : le dossier `exports/` est ignoré par git (`.gitignore` du dépôt et de l'outil).

> **Sans rien installer (depuis v540) :** le même export se fait dans le jeu, *Paramètres › L'atelier › Exporter la base (anonymisée)*, avec un compte administrateur. Il lit la base avec la connexion du jeu (lecture seule), puis télécharge un ZIP qui contient les mêmes fichiers. Seule différence : le jeu ne sait pas lister les collections et sous-collections qui ne sont pas demandées, donc cet inventaire reste vide dans le ZIP. L'outil Windows ci-dessous reste utile pour un export à part, avec un compte limité à la lecture.

---

## 1. Ce qui est exporté

| Collection | Fichier |
|---|---|
| `Monde_Lieux`, `Monde_Batiment`, `Monde_PNJ`, `Monde_Races` | `Monde_Lieux.json`… |
| `Cartes_Regionales`, `Carte_Monde`, `Carte_Livre` | `Cartes_Regionales.json`… |
| `Systeme_Parties`, `Caracteristiques`, `Personnages`, `Classes`, `Cerveau_IA`, `Grimoire_Techniques`, `Combat_Effets`, `Monstres_Modeles` | `Systeme_Parties.json`… |
| Sous-collections de chaque partie : `Ames`, `Liens`, `Souvenirs`, `Social`, `Evenements_Sociaux` | `Systeme_Parties__Ames.json`… |

L'outil écrit aussi :

- **`SCHEMA_FIRESTORE.md`** : l'inventaire des champs, de leurs types et des structures rencontrées, avec les champs absents de certains documents, les champs absents du code actuel (champs hérités probables), les types mêlés et les anomalies.
- **`STATISTIQUES_FIRESTORE.json`** : les mêmes informations sous forme de données, plus la liste détaillée des anomalies et le bilan de l'anonymisation.

Chaque document garde les **noms exacts** de ses champs, ses **structures imbriquées** et ses **références** (identifiants de lieux, bâtiments, PNJ, personnages et parties conservés). Son type Firestore exact est noté pour chaque chemin, avec la distinction entier / nombre à virgule. Le format est décrit en tête de `SCHEMA_FIRESTORE.md`.

## 2. Ce qui n'est jamais exporté

| Donnée | Traitement |
|---|---|
| `Joueurs`, `Comptes` | **lues en mémoire** seulement, pour construire la table d'anonymisation ; jamais écrites |
| `Noms_Utilisateurs`, `MDP_Nouvelle_Partie`, `Messages_Chat` et les autres collections hors liste | jamais lues (leur nom seul figure dans le rapport) |
| Conversations privées (`Discussions`, `RP_Prives`, `Conseil_Messages` sous chaque partie) | jamais lues |
| Numéros de joueurs (`P_01`…) | remplacés par `JOUEUR_01`…, partout de la même façon (valeurs, clés de map, identifiants) : les références restent justes |
| Identifiants de comptes (`Uid`) | remplacés par `COMPTE_01`… |
| Noms des joueurs et des comptes dans les textes | remplacés par `Joueur_1`, `Compte_1` (mot entier, sans tenir compte des majuscules ni des accents) |
| Mots de passe (`Mot_De_Passe` d'une partie…), e-mails, jetons, clés d'API, Clé de Rune, téléphones | le champ garde sa place, sa valeur devient `{"__exclu": "<raison>"}` |
| E-mails, clés Google (`AIza…`), clés OpenAI (`sk-…`), jetons (JWT, `Bearer`) **dans un texte** | remplacés par `[email exclu]`, `[clé exclue]`, `[jeton exclu]` |
| Nom du compte Cloudinary dans les URL | remplacé par `compte_cloudinary` (option `--garder-urls-cloudinary` pour le garder) |
| Identifiant du projet Firebase | jamais écrit dans l'export (`projet_firebase`) |

La table de correspondance (qui est `JOUEUR_01`) n'est **jamais** écrite. Une **vérification finale** relit tout ce qui va être écrit et compte ce qui resterait (identifiants, noms, secrets). Les trois nombres sont dans `STATISTIQUES_FIRESTORE.json` (`verification_finale`) et doivent valoir 0.

---

## 3. Installation et authentification sous Windows (une seule fois)

### 3.1 Les logiciels

1. **Node.js LTS** (version 18 ou plus ; 22 conseillée) : https://nodejs.org. Pendant l'installation, laissez cochée l'option qui ajoute Node au `PATH`. Vérification dans PowerShell : `node --version`.
2. **Google Cloud CLI** (`gcloud`) : https://cloud.google.com/sdk/docs/install. Téléchargez l'installateur Windows et gardez les options par défaut. Vérification dans un **nouveau** PowerShell : `gcloud --version`.
3. **Le dépôt Ivalis à jour** sur votre ordinateur (`git pull`). L'outil est dans `outils\export-firestore`.

Les dépendances (`firebase-admin`) s'installent toutes seules au premier lancement de `lancer-export.bat`. Pour les installer à la main : `cd outils\export-firestore` puis `npm ci`.

### 3.2 L'identité Google qui lira la base

Dans les commandes ci-dessous, remplacez :
- `MON_PROJET` par l'identifiant du projet Firebase. Il est visible dans la console Firebase (Paramètres du projet), et c'est aussi le `projectId` de `firebase-config.js` ;
- `MON_EMAIL` par l'adresse de **votre** compte Google, propriétaire du projet.

Chaque commande tient sur **une seule ligne** dans PowerShell.

#### Option A — recommandée : un compte qui ne peut que lire, sans aucune clé

Un compte de service reçoit **seulement** le rôle *Cloud Datastore Viewer* (`roles/datastore.viewer`, lecture de Firestore). Vous **empruntez son identité** depuis votre propre connexion Google, ce qu'on appelle *l'impersonation*. Aucune clé n'est créée : la commande `gcloud iam service-accounts keys create` n'est jamais utilisée.

```powershell
gcloud auth login
gcloud config set project MON_PROJET
gcloud services enable iamcredentials.googleapis.com --project=MON_PROJET
gcloud iam service-accounts create ivalis-export-lecture --project=MON_PROJET --display-name="Ivalis export (lecture seule)"
gcloud projects add-iam-policy-binding MON_PROJET --member="serviceAccount:ivalis-export-lecture@MON_PROJET.iam.gserviceaccount.com" --role="roles/datastore.viewer"
gcloud iam service-accounts add-iam-policy-binding ivalis-export-lecture@MON_PROJET.iam.gserviceaccount.com --project=MON_PROJET --member="user:MON_EMAIL" --role="roles/iam.serviceAccountTokenCreator"
gcloud auth application-default login --impersonate-service-account=ivalis-export-lecture@MON_PROJET.iam.gserviceaccount.com
```

- La dernière commande ouvre le navigateur : connectez-vous avec **votre** compte Google.
- Les droits IAM peuvent mettre **quelques minutes** à s'appliquer. En cas de « Permission denied » juste après, attendez puis relancez.
- Même si l'outil contenait une erreur, ce compte **ne pourrait rien écrire** dans Firestore.

#### Option B — plus simple : votre propre compte Google

```powershell
gcloud auth application-default login
gcloud auth application-default set-quota-project MON_PROJET
```

L'outil ne fait que lire, mais votre compte a tous les droits du projet. Seul le code de l'outil empêche alors l'écriture. Variante sûre sans compte de service : dans la console Google Cloud (IAM), donnez à un **second compte Google** le seul rôle *Cloud Datastore Viewer*, puis faites `gcloud auth application-default login` avec ce compte-là.

### 3.3 Où est stockée la connexion

`gcloud` enregistre la connexion dans `%APPDATA%\gcloud\application_default_credentials.json`. Ce fichier n'est pas une clé de compte de service, mais il donne accès à votre compte : **ne le partagez pas**, ne le copiez pas dans le dépôt.

---

## 4. Lancer l'export

### Le plus simple : double-clic sur `lancer-export.bat`

1. Le script vérifie Node.js et installe les dépendances la première fois.
2. Il demande l'**identifiant du projet**. Il propose celui de `firebase-config.js` : appuyez sur Entrée pour l'accepter, ou tapez-en un autre.
3. Il affiche le projet, les collections et la limite, puis demande **« Lancer la lecture ? (O/N) »**.
4. L'export est écrit dans `outils\export-firestore\exports\AAAA-MM-JJ-HH-MM-SS\`.

### En ligne de commande (PowerShell, dans `outils\export-firestore`)

```powershell
# Un premier essai : 5 documents par collection
.\lancer-export.bat --projet MON_PROJET --limite 5

# L'export complet
.\lancer-export.bat --projet MON_PROJET

# Sans le .bat
node exporter.mjs --projet MON_PROJET --limite 20
```

| Option | Effet |
|---|---|
| `--projet <id>` | le projet Firebase à lire (sinon la variable `IVALIS_PROJET`, sinon une question). Le projet est imposé à tout le processus, quel que soit le projet par défaut de `gcloud`. |
| `--limite <n>` | **au plus n documents par collection**, et par sous-collection de chaque partie. Pratique pour un essai. Les anomalies qui croisent deux collections sont alors marquées non fiables. |
| `--collections A,B` | seulement ces collections (parmi celles de la liste) |
| `--sans-sous-collections` | ne pas lire `Ames`, `Liens`, `Souvenirs`, `Social`, `Evenements_Sociaux` |
| `--sans-inventaire` | ne pas lister les sous-collections de chaque document (moins de lectures) |
| `--noms-a-masquer "Alice,Bob"` | d'autres noms de personnes réelles à remplacer dans les textes |
| `--garder-urls-cloudinary` | garder le nom du compte Cloudinary dans les URL |
| `--sortie <dossier>` | un autre dossier de sortie (gardez-le hors du dépôt, ou dans `exports/`) |
| `--oui` | pas de confirmation (avec `--projet`) |
| `--aide` | l'aide |

**Coût.** Chaque document lu compte pour une lecture Firestore, et la liste des sous-collections d'un document compte aussi. Le quota gratuit est de 50 000 lectures par jour. Un essai avec `--limite 5` en consomme très peu.

---

## 5. Avant de transmettre l'export

1. Ouvrez `SCHEMA_FIRESTORE.md` et vérifiez que la **vérification finale** affiche 0 identifiant, 0 nom et 0 secret.
2. Parcourez quelques fichiers. Les **textes libres** (récits, souvenirs, descriptions) peuvent contenir des noms réels que l'outil ne connaît pas, par exemple un prénom tapé dans le récit qui n'est pas celui d'un compte. Dans ce cas, relancez avec `--noms-a-masquer`. Un nom de moins de 3 lettres n'est jamais remplacé automatiquement (le nombre est dans `anonymisation.noms_trop_courts_ignores`).
3. Compressez le dossier de l'export (clic droit, *Compresser*) et transmettez l'archive.
4. **Ne l'ajoutez jamais au dépôt.** `git status` ne doit pas le montrer : le dossier est ignoré.

## 6. Après

```powershell
gcloud auth application-default revoke
# Option A, si vous n'en avez plus besoin :
gcloud iam service-accounts delete ivalis-export-lecture@MON_PROJET.iam.gserviceaccount.com --project=MON_PROJET
```

## 7. Dépannage

| Message | Que faire |
|---|---|
| `Aucune authentification Google trouvée` | étape 3.2 (dernière commande de l'option A, ou option B) |
| `Accès refusé` / `PERMISSION_DENIED` | le compte n'a pas `roles/datastore.viewer` ; ou les droits viennent d'être donnés (attendre quelques minutes) ; option A : vérifier le rôle *Service Account Token Creator* et l'API `iamcredentials` |
| `Projet de quota manquant` | `gcloud auth application-default set-quota-project MON_PROJET` |
| `La connexion Google a expiré` | relancer la commande `gcloud auth application-default login …` |
| `Projet ou base Firestore introuvable` | vérifier l'identifiant passé à `--projet` |
| `Node.js est introuvable` | installer Node.js LTS, puis ouvrir une nouvelle fenêtre |
| Accents mal affichés | utiliser *Windows Terminal* ou PowerShell. Le `.bat` passe déjà la console en UTF-8. |

Pour voir l'erreur complète : `set IVALIS_DEBUG=1` (invite de commandes) ou `$env:IVALIS_DEBUG=1` (PowerShell), puis relancer.

## 8. Organisation du code

| Fichier | Rôle |
|---|---|
| `exporter.mjs` | la commande : options, projet, confirmation, firebase-admin avec les Application Default Credentials |
| `lib/lecture.mjs` | la lecture paginée, le garde-fou de lecture seule (`lectureSeule`) |
| `lib/types.mjs` | les valeurs Firestore vers JSON, et le type exact de chaque chemin |
| `lib/anonymisation.mjs` | les remplacements cohérents, les champs écartés, la vérification finale |
| `lib/analyse.mjs` | le schéma, les champs absents, les structures, les champs hérités, les anomalies |
| `lib/rapports.mjs` | `SCHEMA_FIRESTORE.md` |
| `lib/construction.mjs` | l'enchaînement complet en mémoire (lire, anonymiser, analyser), testable sans Firebase |
| `lib/export.mjs` | l'écriture des fichiers sur le disque (outil Windows) |
| `lib/navigateur.mjs`, `lib/zip.mjs` | l'export fait dans le jeu (SDK web, ZIP) — appelé par `export_firestore.js` à la racine du jeu |

Le banc `tests_monstres/corrections_v539.mjs` fait tourner l'outil sur une **fausse base en mémoire**, sans réseau. Il vérifie la lecture seule, l'anonymisation, les types, les références, les statistiques et la limite. Le banc `corrections_v540.mjs` vérifie l'export fait dans le jeu (la page des Paramètres et le ZIP téléchargé dans Chromium).
