// =========================================================================
//  SCHEMA_FIRESTORE.md : l'inventaire lisible (tiré de STATISTIQUES_FIRESTORE.json)
// =========================================================================
const cellule = (t) => String(t ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const typesTexte = (types) => Object.entries(types).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} (${n})`).join(", ");

export function schemaMarkdown(stats) {
    const l = [];
    const p = (t = "") => l.push(t);
    p("# Schéma Firestore d'Ivalis (export anonymisé)");
    p();
    p(`- Généré le : ${stats.genere_le}`);
    p(`- Export : ${stats.export_complet ? "**complet**" : `**limité** à ${stats.limite} document(s) par collection (et par sous-collection de chaque partie) : les nombres et les anomalies croisées ne valent que pour l'échantillon`}`);
    p(`- Documents exportés : ${Object.values(stats.collections).reduce((s, c) => s + c.documents, 0)}`);
    p(`- Projet : désigné « projet_firebase » (son identifiant n'est pas écrit)`);
    p();
    p("## Format des fichiers");
    p();
    p("Un fichier JSON par collection (`Monde_PNJ.json`) ; une sous-collection de partie a son propre fichier (`Systeme_Parties__Ames.json`). Chaque document :");
    p();
    p("```json");
    p('{ "id": "…", "chemin": "Collection/id", "parent": null, "champs": { … }, "types": { "Position_Region.x": "double", "Tags[]": "string" }, "sous_collections": ["…"] }');
    p("```");
    p();
    p("- `champs` : les noms exacts des champs et leurs structures imbriquées. Les valeurs JSON gardent leur type ; ce qui n'existe pas en JSON est étiqueté : `{\"__type\": \"timestamp\", \"valeur\": \"<ISO 8601>\"}`, `{\"__type\": \"reference\", \"chemin\": \"…\"}`, `{\"__type\": \"geopoint\", …}`, `{\"__type\": \"bytes\", \"octets\": n}` (contenu non exporté).");
    p("- `types` : le type Firestore de chaque chemin (`integer`, `double`, `string`, `boolean`, `map`, `array`, `timestamp`, `reference`, `geopoint`, `bytes`, `null`, `exclu`). `x[]` désigne les éléments d'un tableau ; plusieurs types au même chemin : `integer|null`.");
    p(`- Origine des types : ${stats.types_depuis_le_serveur ? "le proto renvoyé par le serveur (entier et nombre à virgule distingués)" : "déduits des valeurs JavaScript (un nombre rond est noté integer)"}.`);
    p("- Dans ce schéma, une clé de map qui est un identifiant (`GAME_…`, `PNJ_…`, `JOUEUR_…`, un nombre, `a~b`) est regroupée sous `{id}`.");
    p("- Anonymisation : `JOUEUR_01` (numéro de joueur), `COMPTE_01` (compte), `Joueur_1` / `Compte_1` (nom dans un texte), `[email exclu]`, `[clé exclue]`, `[jeton exclu]`, `compte_cloudinary` (dans les URL), `projet_firebase`. Un champ écarté garde sa place : `{\"__exclu\": \"mot de passe\"}`. Les identifiants de lieux, bâtiments, PNJ, personnages et parties sont conservés (ils ne contiennent pas de donnée personnelle), sauf si un nom de joueur y figurait.");
    p("- Remarques : **absent du code** = ce nom de champ n'apparaît dans aucun fichier .js du jeu (champ hérité probable) ; **types mêlés** = plusieurs types selon les documents.");
    p();
    p("## Vue d'ensemble");
    p();
    p("| Collection | Fichier | Documents | Chemins de champs | Structures | Anomalies |");
    p("|---|---|---:|---:|---:|---:|");
    for (const [m, c] of Object.entries(stats.collections)) {
        const nbAno = Object.values((stats.anomalies.resume || {})[m] || {}).reduce((s, n) => s + n, 0);
        p(`| ${cellule(m)} | \`${c.fichier}\` | ${c.documents} | ${Object.keys(c.champs).length} | ${c.structures.length} | ${nbAno} |`);
    }
    p();
    for (const [m, c] of Object.entries(stats.collections)) {
        p(`## ${m}`);
        p();
        p(`${c.documents} document(s). Fichier : \`${c.fichier}\`.`);
        p();
        if (!c.documents) { p("_Aucun document lu._"); p(); continue; }
        p("| Champ | Présent | Absent | Types | Remarques |");
        p("|---|---:|---:|---|---|");
        for (const [chemin, f] of Object.entries(c.champs).sort((a, b) => a[0].localeCompare(b[0]))) {
            const rem = [f.absent_du_code ? "absent du code" : "", f.types_meles ? "types mêlés" : ""].filter(Boolean).join(", ");
            p(`| \`${cellule(chemin)}\` | ${f.presents}/${f.sur} | ${f.absents} | ${cellule(typesTexte(f.types))} | ${rem} |`);
        }
        p();
        p(`**Structures rencontrées** (champs de premier niveau ; ${c.structures.length} forme(s), les plus fréquentes d'abord) :`);
        p();
        c.structures.slice(0, 8).forEach((s, i) => p(`${i + 1}. ${s.documents} document(s) : ${s.champs.map(x => `\`${x}\``).join(", ") || "_(vide)_"}`));
        if (c.structures.length > 8) p(`- … et ${c.structures.length - 8} autre(s) (voir STATISTIQUES_FIRESTORE.json).`);
        p();
        const ano = (stats.anomalies.resume || {})[m];
        if (ano) {
            p("**Anomalies et anciennes structures** :");
            p();
            Object.entries(ano).forEach(([r, n]) => p(`- \`${r}\` : ${n}`));
            p();
        }
    }
    p("## Sous-collections rencontrées");
    p();
    p("| Chemin | Documents parents | Statut |");
    p("|---|---:|---|");
    for (const [chemin, s] of Object.entries(stats.sous_collections_vues || {})) p(`| \`${cellule(chemin)}\` | ${s.parents} | ${cellule(s.statut)} |`);
    p();
    p("## Collections racine");
    p();
    p(`- Exportées : ${stats.collections_racine.exportees.map(x => `\`${x}\``).join(", ") || "—"}`);
    p(`- Non exportées : ${stats.collections_racine.non_exportees.map(x => `\`${x.nom}\` (${x.raison})`).join(", ") || "—"}`);
    p();
    p("## Anonymisation (quantités)");
    p();
    const a = stats.anonymisation;
    p(`- Numéros de joueurs remplacés : ${a.identifiants_joueurs} ; identifiants de comptes : ${a.identifiants_comptes} ; noms de joueurs dans les textes : ${a.noms_remplaces}`);
    p(`- E-mails : ${a.emails} ; clés : ${a.cles} ; jetons : ${a.jetons} ; URL Cloudinary : ${a.urls_cloudinary} ; identifiant du projet : ${a.projet}`);
    p(`- Champs écartés : ${Object.entries(a.champs_exclus).map(([k, n]) => `\`${k}\` (${n})`).join(", ") || "aucun"}`);
    p(`- Vérification finale (restes dans les fichiers écrits) : identifiants ${stats.verification_finale.identifiants}, noms ${stats.verification_finale.noms}, secrets ${stats.verification_finale.secrets}`);
    p();
    return l.join("\n") + "\n";
}
