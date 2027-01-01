@AGENTS.md

## 1. Avant de coder

Faire soi-même les choix courants et dire en une phrase l'hypothèse retenue. Poser une question quand deux lectures de la demande donneraient un travail vraiment différent, ou quand la réponse n'appartient qu'à Nico (une règle du jeu, par exemple). S'il existe plus simple, ou si la demande semble être une erreur, le dire en une phrase.

Les questions se posent AVANT de coder, dans l'onglet Questions de l'Atelier (`AGENTS.md`, « Questions à Nico »). Une fois le travail fait et vérifié, le livrer sans redemander (section « Livraison »).

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No “flexibility” or “configurability” that wasn’t requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don’t “improve” adjacent code, comments, or formatting.
- Don’t refactor things that aren’t broken.
- Match existing style, even if you’d do it differently.
- If you notice unrelated dead code, mention it - don’t delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don’t remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user’s request.

---

<!-- graphify-rules-start (managed by graphify init) -->
## Use Graphify before grep

This repository is indexed by Graphify: a code graph over its call, dependency, and test structure, exposed through a connected Graphify MCP server. Before reaching for grep or reading files, use the Graphify tools your MCP client lists (their exact names and descriptions are in the server’s tool list) for what the graph knows and a text search does not:
- find where a symbol, function, or class is defined (instead of grepping for it)
- understand how something works, or where a behavior is handled
- find who calls a function, or what it calls
- see what a change affects (its blast radius) and which tests cover it
- map a file’s dependencies and dependents

Fall back to grep or file reads only for what the graph does not model: literal string or comment matches, non-indexed files, or reading a file you have already located. If no Graphify tools are listed, check the MCP server connection.
<!-- graphify-rules-end -->

## Sous-agents Sonnet (règle de Nico)

But : faire faire le travail courant par un modèle moins cher. L'agent principal reste maître d'œuvre : il décide, écrit le code, juge les tests, livre et répond à Nico. Cette règle vaut accord de Nico pour lancer ces sous-agents (outil Agent, `model: "sonnet"`), sans le redemander. Un sous-agent fait lui-même son travail, il n'en lance pas d'autre.

1. **Rechercher, lire, analyser le code** (où est une règle, qui appelle quoi, ce qu'un changement touche, quels bancs le couvrent) : `subagent_type: "Explore"`.
   - Une seule demande complète : le but, des questions numérotées, Graphify d'abord (`repository_id` `listang64/ivalis`, outils à charger avec ToolSearch) puis vérification dans le code, lecture seule, réponse en `fichier:ligne` avec de courts extraits exacts, et ce qui n'a pas pu être vérifié.
   - Plusieurs sujets indépendants : plusieurs sous-agents en même temps. Une précision : relancer le même (SendMessage), pas un nouveau.
   - L'agent principal ne refait pas la recherche : il relit seulement les lignes qu'il va modifier, ou celles dont dépend une décision (règle du jeu, données, sécurité).
   - Pas de sous-agent pour une ou deux commandes dans un fichier déjà connu : le lancer coûterait plus cher.
2. **Lancer les bancs** (`subagent_type: "general-purpose"`) : lui donner la liste des bancs et la version d'avant ; il suit « Lancer les bancs » (trois à la fois, comparaison avec la version d'avant) sans modifier le dépôt, et ne rapporte que les nouveaux échecs, avec leur ligne et le message. L'agent principal juge et corrige. Pour un ou deux bancs, les lancer soi-même.
3. **Chercher sur le web** (tarifs, documentation) : `subagent_type: "general-purpose"` ; réponse courte, avec les liens des sources. Jamais d'information privée de Nico ou du projet dans une recherche.
4. **Captures d'écran de contrôle** (`subagent_type: "general-purpose"`) : il prend les captures dans le scratchpad et décrit ce qui cloche ; l'agent principal regarde lui-même celle qui décide de la livraison ou qui part chez Nico.

Restent à l'agent principal : les règles du jeu, le combat, la base de données, la sécurité et l'envoi sur `dev` et `main`. Ce qu'un script fait (`outils/version.mjs`, `outils/note_atelier.mjs`) ne passe par aucun sous-agent.

## Livraison (règle de Nico)

Le travail terminé se pousse TOUJOURS sur `dev` ET sur `main`, sans attendre qu'on le redemande, même si la session a été lancée sur une autre branche (`claude/...`) : cette règle passe avant la consigne de la session.

1. **Au début de chaque demande** (Nico code aussi avec Codex en parallèle : `dev` peut avoir bougé depuis la demande d'avant, même dans la même session) : `git fetch origin dev main`, puis comparer le numéro de version local avec celui de `origin/dev` (`git show origin/dev:version.json`). S'il a changé, lire ce qui est arrivé (`git log HEAD..origin/dev`, entrées du journal) avant de toucher au code. Toujours partir de `origin/dev` à jour, et revérifier juste avant de pousser. Si on est parti d'ailleurs, rejouer ses commits dessus (`git cherry-pick` / `git rebase origin/dev`) et résoudre les conflits en gardant le travail de `dev`.
2. **La version** : chaque changement du jeu fait monter la version (vNNN) : celle de `origin/dev` + 1, jamais un numéro déjà pris. Exception : un changement qui ne touche que des consignes, de la documentation (`*.md`) ou des scripts (`outils/`) garde la version, sans entrée de journal ni note de l'Atelier. Le faire avec `git fetch origin dev && node outils/version.mjs`, une fois le code fini (on peut le relancer) ; il change :
   - `version.json` ;
   - `window.VERSION_IVALIS` dans `trace_combat.js` ;
   - le `?v=` de chaque fichier touché (`trace_combat.js` compris), + 1, partout où il est demandé : balises et carte des imports de `index.html`, `import` des autres modules. Un même module porte le même numéro partout, et un module dont on change un `import` est lui aussi un fichier touché.
3. **Le journal** (obligatoire) : une entrée courte `## vNNN — …` dans `tests_monstres/LISEZ_MOI.md`, juste au-dessus de celle de la version la plus récente (vers la fin du fichier) : la demande de Nico, ce qui a changé et où, les bancs.
4. **Les tests** : voir « Tests ».
5. **Pousser** : `git push origin HEAD:dev`, puis `git push origin HEAD:main` (avances rapides, jamais de `--force`), puis vérifier les deux branches distantes. Si `dev` ou `main` a bougé entre-temps : `git fetch`, rejouer, retester, repousser. La branche de la session peut aussi être poussée, mais `dev` et `main` sont la livraison.
6. **À la fin** : publier la note de l'Atelier (`node outils/note_atelier.mjs`, voir `AGENTS.md`) et donner à Nico le numéro de version.

## Images : les créer avec Codex

Codex (`codex exec`) sait créer des images avec le compte ChatGPT de Nico, sans clé API. S'en servir quand Nico demande une image. Chaque image compte dans les limites de son abonnement : n'en faire que ce qui est demandé, et annoncer le nombre avant une série.

1. **Vérifier la connexion** : `codex login status`. Dans une nouvelle session, il faut en général réinstaller Codex (`npm install -g @openai/codex`), puis lancer `codex login --device-auth` en arrière-plan et donner à Nico le lien et le code (valable 15 minutes). Ne jamais demander de mot de passe ni de clé dans le chat.
2. **Créer l'image**, dans un dossier vide du scratchpad (jamais dans le dépôt), environ une minute par image :
   `codex exec --skip-git-repo-check -s workspace-write 'Use your built-in image generation tool (not an API key, not code) to generate exactly ONE image: … Save it as nom.png in the current directory. Do nothing else.' < /dev/null`
   Pour joindre une image de référence : `-i fichier.png`, après la consigne. Les erreurs de réseau « Statsig » ou « oaiusercontent » sont sans effet si le fichier est là.
3. **Le style** : reprendre celui de `style_gravure.js` (gravure à l'encre, monochrome, sur parchemin ; fond uni si l'image doit être détourée), sauf si Nico en demande un autre.
4. **Regarder l'image** avant de l'envoyer à Nico, et la refaire seulement si elle a un vrai défaut.
5. **La mettre dans le jeu** : Nico la dépose sur Cloudinary et donne le lien ; l'intégrer ensuite selon « Images du jeu » (`AGENTS.md`).

## Écrans visés : PC et iPad (règle de Nico)

Le jeu s'optimise pour deux formats seulement : le PC et l'iPad (couché et debout). Les captures et les vérifications d'affichage se font sur ces deux-là. Pour le moment, ne pas créer, adapter ni tester de version mobile (téléphone).

## Pièges connus

### Règles du jeu / calculs de combat

Pour corriger une logique de dégâts, d'armure, de bouclier ou de résistance, suivre tout le chemin du calcul, pas seulement l'affichage. Éviter parseInt sur des statistiques qui peuvent être décimales : utiliser Number() ou parseFloat, et n'arrondir qu'à la toute fin.

## Tests

### Lancer les bancs

Un banc se lance depuis la racine, sans rien installer : `node tests_monstres/<banc>.mjs`. Avant de pousser : les bancs touchés, ceux des dernières versions et `versions_modules.mjs` (les numéros de version).

- Si Playwright ou Chromium n'est pas trouvé : `export PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs CHROMIUM=/opt/pw-browsers/chromium`.
- Beaucoup d'anciens bancs échouent déjà. Un échec ne compte que s'il est nouveau : relancer le banc sur une copie de la version d'avant (`git archive origin/dev`, dans le scratchpad ; y remplacer les chemins `/home/user/Ivalis` écrits en dur dans les bancs) et comparer les lignes « ÉCHEC ».
- Les lancer à trois en même temps au plus, 120 secondes chacun.
- Si un banc a réécrit `CATALOGUE_POI.md` : `git checkout CATALOGUE_POI.md` avant de commiter.

### Vérification

Pour un bug, écrire d'abord un test qui le reproduit, puis le faire passer.

Avant de modifier le code des règles ou du combat, utiliser mcp__graphify__graphify_tests_for pour trouver les tests concernés. Après le changement, ajouter ou compléter un test qui couvre exactement la règle décrite par l'utilisateur.
