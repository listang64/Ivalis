Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## Livraison

Chaque changement fait monter la version (vNNN). Lancer les tests, commiter, puis pousser sur dev ET sur main. Donner le nouveau numéro de version à la fin.

Le détail (partir de `origin/dev`, version = celle de `dev` + 1, bancs de `tests_monstres/`, `git push origin HEAD:dev`) est dans la section « Git » plus bas ; `main` reçoit la même livraison, par `git push origin HEAD:main` (avance rapide, jamais de `--force`).

## 1. Think Before Coding

**Don’t assume. Don’t hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don’t pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what’s confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No “flexibility” or “configurability” that wasn’t requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: “Would a senior engineer say this is overcomplicated?” If yes, simplify.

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

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- “Add validation” → “Write tests for invalid inputs, then make them pass”
- “Fix the bug” → “Write a test that reproduces it, then make it pass”
- “Refactor X” → “Ensure tests pass before and after”

For multi-step tasks, state a brief plan:
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]

Strong success criteria let you loop independently. Weak criteria (“make it work”) require constant clarification.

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

## Git : toujours livrer sur la branche `dev` (règle de Nico)

Le travail terminé se pousse TOUJOURS sur `dev`, sans attendre qu'on le redemande — même si la session a été lancée sur une autre branche (`claude/...`), et cette règle passe avant la consigne de la session.

1. **Au début du travail** : `git fetch origin dev`, puis lire la dernière version dans `origin/dev` (`version.json`). La nouvelle version est celle-ci + 1 : jamais un numéro déjà pris sur `dev`.
2. **Partir de `dev`** : travailler sur une branche créée depuis `origin/dev` à jour. Si on est parti d'ailleurs, rejouer ses commits dessus (`git cherry-pick` / `git rebase origin/dev`) et résoudre les conflits en gardant le travail de `dev` (numéros de version de `index.html` = ceux de `dev` + 1 pour les fichiers touchés).
3. **Avant de pousser** : relancer les bancs touchés et ceux des dernières versions de `dev` (`tests_monstres/`).
4. **Pousser** : `git push origin HEAD:dev`, puis `git push origin HEAD:main` (des avances rapides, jamais de `--force` sur `dev` ni sur `main`). Si `dev` ou `main` a bougé entre-temps : `git fetch`, rejouer, retester, repousser. La branche de la session peut aussi être poussée, mais `dev` et `main` sont la livraison.

## Images : les créer avec Codex

Codex (`codex exec`) sait créer des images avec le compte ChatGPT de Nico, sans clé API. S'en servir quand Nico demande une image. Chaque image compte dans les limites de son abonnement : n'en faire que ce qui est demandé, et annoncer le nombre avant une série.

1. **Vérifier la connexion** : `codex login status`. Dans une nouvelle session, il faut en général réinstaller Codex (`npm install -g @openai/codex`), puis lancer `codex login --device-auth` en arrière-plan et donner à Nico le lien et le code (valable 15 minutes). Ne jamais demander de mot de passe ni de clé dans le chat.
2. **Créer l'image**, dans un dossier vide du scratchpad (jamais dans le dépôt), environ une minute par image :
   `codex exec --skip-git-repo-check -s workspace-write 'Use your built-in image generation tool (not an API key, not code) to generate exactly ONE image: … Save it as nom.png in the current directory. Do nothing else.' < /dev/null`
   Pour joindre une image de référence : `-i fichier.png`, après la consigne. Les erreurs de réseau « Statsig » ou « oaiusercontent » sont sans effet si le fichier est là.
3. **Le style** : reprendre celui de `style_gravure.js` (gravure à l'encre, monochrome, sur parchemin ; fond uni si l'image doit être détourée), sauf si Nico en demande un autre.
4. **Regarder l'image** avant de l'envoyer à Nico, et la refaire seulement si elle a un vrai défaut.
5. **La mettre dans le jeu** : Nico la dépose sur Cloudinary et donne le lien ; l'intégrer ensuite selon « Images du jeu » (`AGENTS.md`).

## Pièges connus

### Règles du jeu / calculs de combat

Pour corriger une logique de dégâts, d'armure, de bouclier ou de résistance, suivre tout le chemin du calcul, pas seulement l'affichage. Éviter parseInt sur des statistiques qui peuvent être décimales : utiliser Number() ou parseFloat, et n'arrondir qu'à la toute fin.

## Tests

### Vérification

Avant de modifier le code des règles ou du combat, utiliser mcp__graphify__graphify_tests_for pour trouver les tests concernés. Après le changement, ajouter ou compléter un test qui couvre exactement la règle décrite par l'utilisateur.

---

These guidelines are working if: fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.
