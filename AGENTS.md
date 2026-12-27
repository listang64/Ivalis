# Livraison d’Ivalis

Pendant le développement, chaque version terminée est testée, commitée et poussée automatiquement sur `dev` et `main`, sans nouvelle confirmation et sans jamais forcer. La marche à suivre (version, journal, tests, envoi) est dans `CLAUDE.md`, sections « Livraison » et « Tests » : la lire avant de livrer. Cette consigne reste en vigueur jusqu’à ce que le propriétaire la change.

## Patch note dans Ivalis Atelier

À chaque version du jeu publiée sur les deux branches, à partir de la v572, publier aussi sa note directement dans [Ivalis Atelier](https://listang64.github.io/ivalis-atelier/#patch-note), sans nouvelle confirmation.

Depuis le 27 décembre 2026, l’Atelier est sur GitHub Pages (dépôt public `listang64/ivalis-atelier`) et ses données sont dans son propre projet Firebase. L’ancien site ChatGPT (« Sites ») n’est plus synchronisé : ne plus y publier, ne pas le modifier.

1. Vérifier que la révision livrée est bien sur `dev` et `main`. Lire le numéro dans `version.json` et les changements réellement livrés depuis la version précédente.
2. Écrire une seule note : `version` (nombre), `date` (AAAA-MM-JJ), `title` (titre court) et `changes` (liste de phrases simples en français, une par puce).
3. La publier par le MCP de l’Atelier (`https://ivalis-atelier-mcp.listang8864.workers.dev/api/mcp`) : lire `list_patch_notes` pour éviter un doublon, publier, puis relire pour vérifier. La clé reste dans les secrets de l’environnement, jamais dans le chat ni dans un dépôt. En cas d’échec, signaler la note manquante et reprendre la publication sans recréer de version du jeu.

**État au 27 décembre 2026** : le MCP ne sait que lire les notes (`list_patch_notes`) et les règles Firestore du dépôt de l’Atelier n’autorisent aucune écriture dans `patch_notes`. Tant que l’outil de publication n’existe pas, donner la note complète à Nico à la fin de la livraison et dire qu’elle reste à publier. Ne jamais la mettre dans le `patch-notes.json` du dépôt de l’Atelier : c’est un exemple de test, que le site n’affiche pas.

## Images du jeu

Héberger les nouvelles images d’Ivalis sur Cloudinary, dans le compte du jeu. Pour l’affichage et le préchargement, utiliser les identifiants `img:` et `globalThis.IMAGES.url` ou `IMAGES.variablesCss` afin que les liens incluent `q_auto,f_auto`. Vérifier les liens optimisés et le rendu avant publication. Garder les originaux pour l’édition et réserver les copies locales au dépannage si le chargement distant échoue.
