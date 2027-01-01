# Livraison d’Ivalis

**Au début de chaque demande**, avant de toucher au code : plusieurs agents (Codex et Claude) travaillent en parallèle sur ce dépôt. Faire `git fetch origin dev main` et comparer le numéro de version local avec celui de `origin/dev` (`git show origin/dev:version.json`). S’il a changé, lire ce qui est arrivé (`git log HEAD..origin/dev`, entrées du journal) et partir de `origin/dev` à jour. Revérifier juste avant de pousser, pour ne jamais prendre un numéro déjà utilisé ni écraser le travail de l’autre.

Pendant le développement, chaque version terminée est testée, commitée et poussée automatiquement sur `dev` et `main`, sans nouvelle confirmation et sans jamais forcer. La marche à suivre (version, journal, tests, envoi) est dans `CLAUDE.md`, sections « Livraison » et « Tests » : la lire avant de livrer. Cette consigne reste en vigueur jusqu’à ce que le propriétaire la change.

## Patch note dans Ivalis Atelier

À chaque version du jeu publiée sur les deux branches, publier aussi sa note directement dans [Ivalis Atelier](https://listang64.github.io/ivalis-atelier/#patch-note), sans nouvelle confirmation.

L’Atelier est sur GitHub Pages (dépôt public `listang64/ivalis-atelier`) et ses données sont dans son propre projet Firebase. Ne jamais publier sur l’ancien site ChatGPT (« Sites ») ni le modifier : il n’est pas synchronisé avec l’Atelier.

1. Vérifier que la révision livrée est bien sur `dev` et `main`. Lire le numéro dans `version.json` et les changements réellement livrés depuis la version précédente.
2. Écrire la note dans un fichier JSON du scratchpad : `title` (titre court) et `changes` (liste de phrases simples en français, une par puce).
3. `node outils/note_atelier.mjs <fichier>` : le script prend la version et la date, vérifie `dev`, `main` et les doublons, publie et relit. La clé reste dans les secrets de l’environnement, jamais dans le chat ni dans un dépôt. En cas d’échec, signaler la note manquante et reprendre la publication sans recréer de version du jeu.

Le MCP de l’Atelier est `https://ivalis-atelier-mcp.listang8864.workers.dev/api/mcp`. Appel direct d’un outil du MCP (JSON-RPC, avec `curl`) : `POST` sur l’adresse du MCP, en-têtes `content-type: application/json` et `accept: application/json, text/event-stream`, corps `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"<outil>","arguments":{…}}}`.

Une note publiée ne peut plus être modifiée ni supprimée : la relire avant. La clé est un secret réseau de l’environnement : le proxy l’ajoute tout seul aux requêtes. Ne jamais mettre une note dans le `patch-notes.json` du dépôt de l’Atelier : c’est un exemple de test, que le site n’affiche pas.

## Questions à Nico

Quand une question se pose pendant le développement, la poser dans l’onglet Questions de l’Atelier, par le même MCP, et récupérer les réponses avant de poursuivre :

1. `create_question_group` : `title`, `questions` (1 à 30, chacune compréhensible seule, avec les choix possibles) et `request_id` stable, à garder tel quel en cas de réessai.
2. Dire à Nico dans le chat que des questions l’attendent dans l’Atelier.
3. `list_question_groups` (statut `pending`, `in_progress` ou `completed`), puis `get_question_group` : les réponses n’arrivent qu’une fois validées par Nico (`completed`).

Ne jamais répondre à la place de Nico. Si l’outil échoue, le dire et poser les questions dans le chat.

## Images du jeu

Héberger les nouvelles images d’Ivalis sur Cloudinary, dans le compte du jeu. Pour l’affichage et le préchargement, utiliser les identifiants `img:` et `globalThis.IMAGES.url` ou `IMAGES.variablesCss` afin que les liens incluent `q_auto,f_auto`. Vérifier les liens optimisés et le rendu avant publication. Garder les originaux pour l’édition et réserver les copies locales au dépannage si le chargement distant échoue.
