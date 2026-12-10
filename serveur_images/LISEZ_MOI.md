# Serveur d'images d'Ivalis (v566)

Ce serveur garde le secret du fournisseur d'images (Cloudinary aujourd'hui) **hors du navigateur**.
Le jeu lui demande une signature, puis envoie l'image directement au fournisseur avec cette signature.
**Rien n'est déployé pour l'instant** : tant que le serveur n'est pas branché, le jeu signe encore avec les clés
saisies dans l'écran des clés API. C'est l'ancien fonctionnement, qui reste le repli.

## Ce qu'il fait

- Il n'a qu'une route, `POST /signer`, avec l'en-tête `Authorization: Bearer <jeton Firebase du joueur>`.
  - Corps de la demande : `{ fournisseur: "cloudinary", operation: "deposer" | "supprimer", params }`.
  - `deposer` accepte `params` = `{ folder }`, `{ public_id }` (pour remplacer une image) ou `{}`.
  - `supprimer` accepte `params` = `{ public_id }`.
  - Les chemins ne peuvent contenir que des lettres, des chiffres et `_ - /`, sans `..`.
- Il vérifie le jeton avec firebase-admin et exige que la fiche `Comptes/{uid}` ait `Statut === "Valide"`.
- Il répond `{ ...params, timestamp, signature, cle_api, compte }` : ce que lit `images_service.js` (fonction `signer`).
- Les origines autorisées sont fixées par la variable `ORIGINES` (CORS).

## Le déployer (plus tard)

1. Héberger le dossier sur un service Node (Cloud Run, une Firebase Function ou n'importe quel hébergeur Node 20+),
   puis lancer `npm install` et `npm start`.
2. Définir les variables d'environnement **sur l'hébergeur, jamais dans le dépôt** :
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` ;
   - `ORIGINES` : l'adresse du jeu, par exemple `https://<ton-site>` ;
   - les identifiants Google du projet Firebase (`GOOGLE_APPLICATION_CREDENTIALS`, ou l'identité du service
     sur Cloud Run ou Functions).
3. Brancher le jeu :
   - pour essayer, sur ton navigateur seulement : `localStorage.setItem("ivalis_SERVEUR_IMAGES", "https://<serveur>")` ;
   - pour tout le monde : mettre l'adresse dans `CONFIG.serveur`, en tête de `images_service.js`.
4. Une fois le serveur en place, les joueurs n'ont plus besoin des clés Cloudinary.
   Tu pourras alors changer le secret Cloudinary : les anciennes clés copiées dans les navigateurs ne serviront plus à rien.

## Préparé pour R2 et Sharp (pas encore fait)

Le jeu n'appelle que `window.IMAGES` (`images_service.js`). Seul l'adaptateur parle au fournisseur
(`images_cloudinary.js`). Les images sont nommées par des identifiants neutres : `img:<chemin>`, `son:<chemin>`
et `musique:<chemin>`. Pour passer à R2 :

1. **Stockage.** `/signer` avec `fournisseur: "r2"` rend une adresse d'envoi présignée (PUT) vers le compartiment R2.
   La clé de l'objet est le même `<chemin>` que l'identifiant.
2. **Transformations.** Une route `GET /image/<chemin>?l=<largeur>&h=<hauteur>&a=limite|remplir&q=auto|meilleure&f=auto|png&r=x,y,l,h`
   lit l'original dans R2, le transforme avec Sharp et le met en cache (CDN). Ces paramètres correspondent un pour un
   aux règles de `IMAGES.REGLES`.
3. **Adaptateur.** `images_r2.js` enregistre le fournisseur « r2 » avec les mêmes fonctions que celui de Cloudinary :
   `lire`, `ecrire`, `urlDe`, `deposer` et `supprimer`. On passe ensuite `CONFIG.fournisseur` à `"r2"`.
4. **Anciennes données.**
   - Firestore garde des adresses Cloudinary complètes (par exemple `URL_Cloudinary`) : le service les lit toujours.
   - Pour migrer, il faudra copier chaque original (`IMAGES.original(url)`) vers R2 sous la clé `IMAGES.id(url)`.
   - On pourra ensuite réécrire les champs en identifiants, en lisant d'abord, puis en écrivant seulement
     après ton accord.
