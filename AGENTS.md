# Livraison d’Ivalis

Pendant le développement, chaque version terminée est testée, commitée et poussée automatiquement sur `dev` et `main`, sans nouvelle confirmation et sans jamais forcer. La marche à suivre (version, journal, tests, envoi) est dans `CLAUDE.md`, sections « Livraison » et « Tests » : la lire avant de livrer. Cette consigne reste en vigueur jusqu’à ce que le propriétaire la change.

## Patch note dans Ivalis Atelier

À chaque version du jeu publiée sur les deux branches, à partir de la v572, publier aussi sa note dans [Ivalis Atelier](https://ivalis-atelier.widelorikeet5.chatgpt.site/#patch-note), sans nouvelle confirmation.

1. Vérifier que la révision livrée est bien sur `dev` et `main`. Lire le numéro dans `version.json` et les changements réellement livrés depuis la version précédente.
2. Ouvrir le site existant `ivalis-atelier` avec Sites. Dans son dépôt, ajouter une seule entrée à `patch-notes.json` avec `version` (nombre), `date` (AAAA-MM-JJ), `title` (titre court) et `changes` (liste de phrases simples en français, une par puce). Préserver les notes précédentes. Si le numéro existe déjà, éviter tout doublon. Le site classe les versions de la plus récente à la plus ancienne.
3. Depuis le dépôt de l’Atelier, exécuter `node build.mjs` puis `node --test test.mjs`. Publier le site avec son audience existante et vérifier le déploiement. En cas d’échec, signaler la note manquante et reprendre la publication sans recréer de version du jeu.

### Depuis une session Claude (sans outil « Sites »)

Codex voit « Sites » avec le compte ChatGPT de Nico (connexion : `CLAUDE.md`, « Images : les créer avec Codex », point 1). Lui confier les étapes qui passent par « Sites », avec une consigne précise et le même public (audience) :

1. `codex exec --skip-git-repo-check -s workspace-write -c sandbox_workspace_write.network_access=true '…' < /dev/null`, depuis un dossier du scratchpad. Il trouve le site `ivalis-atelier` (`sites_list_sites`), demande un accès au dépôt (`sites_create_source_repository_write_credential`, valable environ dix minutes) et le clone. Le jeton ne s'écrit dans aucun fichier et ne s'affiche jamais.
2. Dans ce clone à jour, vérifier que le numéro n'a pas déjà sa note (une autre session a pu la publier), ajouter l'entrée, puis lancer `node build.mjs` et `node --test test.mjs`.
3. Codex commite et pousse, enregistre la version avec l'archive construite (`sites_save_site_version`), la publie (`sites_deploy_site_version`) et vérifie le déploiement (`sites_get_deployment_status`).

L'environnement doit autoriser `auth.openai.com`, `chatgpt.com`, `api.openai.com`, `git.chatgpt-team.site` et `sdmntpreastus3.oaiusercontent.com` (l'envoi de l'archive ; si l'erreur nomme une autre adresse `oaiusercontent.com`, demander à Nico de l'autoriser). Toujours joindre l'archive, avec le dossier `dist/` à sa racine (`tar czf ../atelier.tar.gz dist`) : une version enregistrée sans elle ne se publie pas. `codex plugin list` reste bloqué ici : ne pas s'en servir.

La mise en ligne (`sites_deploy_site_version`) demande une confirmation que `codex exec` ne peut pas afficher (« interactive approval is unavailable »). Ne pas désactiver cette confirmation sans l'accord de Nico : lui dire quelle version de l'Atelier attend, il peut aussi la publier depuis ChatGPT.

OpenAI ne documente aucun accès à « Sites » pour un autre assistant (vérifié le 2026-12-27) : ne pas réutiliser le jeton de connexion de Codex pour s'en passer.

## Images du jeu

Héberger les nouvelles images d’Ivalis sur Cloudinary, dans le compte du jeu. Pour l’affichage et le préchargement, utiliser les identifiants `img:` et `globalThis.IMAGES.url` ou `IMAGES.variablesCss` afin que les liens incluent `q_auto,f_auto`. Vérifier les liens optimisés et le rendu avant publication. Garder les originaux pour l’édition et réserver les copies locales au dépannage si le chargement distant échoue.
