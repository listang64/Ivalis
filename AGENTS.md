# Livraison d’Ivalis

Pendant le développement, chaque version terminée est testée, commitée et poussée automatiquement sur `dev` et `main`, sans nouvelle confirmation et sans jamais forcer. La marche à suivre (version, journal, tests, envoi) est dans `CLAUDE.md`, sections « Livraison » et « Tests » : la lire avant de livrer. Cette consigne reste en vigueur jusqu’à ce que le propriétaire la change.

## Patch note dans Ivalis Atelier

À chaque version du jeu publiée sur les deux branches, à partir de la v572, publier aussi sa note dans [Ivalis Atelier](https://ivalis-atelier.widelorikeet5.chatgpt.site/#patch-note), sans nouvelle confirmation.

1. Vérifier que la révision livrée est bien sur `dev` et `main`. Lire le numéro dans `version.json` et les changements réellement livrés depuis la version précédente.
2. Ouvrir le site existant `ivalis-atelier` avec Sites. Dans son dépôt, ajouter une seule entrée à `patch-notes.json` avec `version` (nombre), `date` (AAAA-MM-JJ), `title` (titre court) et `changes` (liste de phrases simples en français, une par puce). Préserver les notes précédentes. Si le numéro existe déjà, éviter tout doublon. Le site classe les versions de la plus récente à la plus ancienne.
3. Depuis le dépôt de l’Atelier, exécuter `node build.mjs` puis `node --test test.mjs`. Publier le site avec son audience existante et vérifier le déploiement. En cas d’échec, signaler la note manquante et reprendre la publication sans recréer de version du jeu.

## Images du jeu

Héberger les nouvelles images d’Ivalis sur Cloudinary, dans le compte du jeu. Pour l’affichage et le préchargement, utiliser les identifiants `img:` et `globalThis.IMAGES.url` ou `IMAGES.variablesCss` afin que les liens incluent `q_auto,f_auto`. Vérifier les liens optimisés et le rendu avant publication. Garder les originaux pour l’édition et réserver les copies locales au dépannage si le chargement distant échoue.
