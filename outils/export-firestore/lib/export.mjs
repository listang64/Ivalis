// =========================================================================
//  L'EXPORT : lire, anonymiser, analyser, écrire (sur le disque seulement)
// =========================================================================
//  Indépendant de firebase-admin : `db` et `FieldPath` sont donnés par
//  exporter.mjs (ou, pour le banc d'essai, par une fausse base en mémoire).
// =========================================================================
import fs from "fs";
import path from "path";
import { construireExport } from "./construction.mjs";
export { COLLECTIONS, SOUS_COLLECTIONS, SOUS_COLLECTIONS_PRIVEES, nomDeFichier, construireExport } from "./construction.mjs";

// `o` : comme construireExport, plus `dossier` (où écrire les fichiers).
export async function executerExport(o) {
    const journal = o.journal || (() => {});
    const { textes, stats } = await construireExport(o);
    fs.mkdirSync(o.dossier, { recursive: true });
    for (const [nom, texte] of Object.entries(textes)) fs.writeFileSync(path.join(o.dossier, nom), texte, "utf-8");
    journal(`Écrit dans ${o.dossier} : ${Object.keys(textes).length} fichier(s).`);
    return { stats, fichiers: Object.keys(textes), dossier: o.dossier };
}

// Les fichiers .js du jeu (à la racine du dépôt), pour repérer les champs hérités.
export function lireCodeDuJeu(racine) {
    try {
        return fs.readdirSync(racine).filter(f => f.endsWith(".js")).map(f => ({ nom: f, texte: fs.readFileSync(path.join(racine, f), "utf-8") }));
    } catch (e) { return []; }
}
