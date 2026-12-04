#!/usr/bin/env node
// =========================================================================
//  IVALIS — EXPORT ANONYMISÉ DE FIRESTORE (LECTURE SEULE)
// =========================================================================
//  node exporter.mjs --projet <id-du-projet> [--limite 20] [options]
//  Voir README.md. L'outil ne fait que LIRE la base : aucune écriture,
//  aucune suppression. Il écrit seulement des fichiers sur ce disque, dans
//  exports/ (ignoré par git).
// =========================================================================
import fs from "fs";
import path from "path";
import readline from "readline";
import { fileURLToPath } from "url";
import { executerExport, lireCodeDuJeu, COLLECTIONS } from "./lib/export.mjs";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE_DU_JEU = path.resolve(ICI, "..", "..");

const AIDE = `
Export anonymisé de Firestore (lecture seule)

  node exporter.mjs --projet <id> [options]

  --projet <id>              le projet Firebase à lire (sinon : IVALIS_PROJET, sinon
                             celui de firebase-config.js, après confirmation)
  --limite <n>               au plus n documents par collection (et par sous-collection
                             de chaque partie) ; sans cette option : tout
  --collections A,B          seulement ces collections (parmi : ${COLLECTIONS.join(", ")})
  --sans-sous-collections    ne pas lire Ames, Liens, Souvenirs, Social, Evenements_Sociaux
  --sans-inventaire          ne pas lister les sous-collections de chaque document
  --noms-a-masquer "A,B"     d'autres noms de personnes à remplacer dans les textes
  --garder-urls-cloudinary   laisser le nom du compte Cloudinary dans les URL
  --sortie <dossier>         dossier des exports (défaut : exports/ à côté de l'outil)
  --oui                      ne pas demander de confirmation
  --aide                     cette aide
`;

function lireArguments(argv) {
    const o = { inventaire: true };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i], suivant = () => argv[++i];
        if (a === "--projet") o.projet = suivant();
        else if (a === "--limite") o.limite = Number(suivant());
        else if (a === "--collections") o.collections = String(suivant() || "").split(",").map(s => s.trim()).filter(Boolean);
        else if (a === "--sans-sous-collections") o.sansSousCollections = true;
        else if (a === "--sans-inventaire") o.inventaire = false;
        else if (a === "--noms-a-masquer") o.nomsEnPlus = String(suivant() || "").split(",").map(s => s.trim()).filter(Boolean);
        else if (a === "--garder-urls-cloudinary") o.garderUrlsCloudinary = true;
        else if (a === "--sortie") o.sortie = suivant();
        else if (a === "--oui") o.oui = true;
        else if (a === "--aide" || a === "-h" || a === "--help") o.aide = true;
        else throw new Error(`Option inconnue : ${a} (voir --aide)`);
    }
    if (o.limite !== undefined && !(Number.isInteger(o.limite) && o.limite > 0)) throw new Error("--limite attend un nombre entier positif.");
    const inconnues = (o.collections || []).filter(c => !COLLECTIONS.includes(c));
    if (inconnues.length) throw new Error(`Collection(s) hors de la liste : ${inconnues.join(", ")}`);
    return o;
}

// Le projet écrit dans firebase-config.js (une proposition, jamais utilisée sans confirmation).
function projetDuJeu() {
    try {
        const t = fs.readFileSync(path.join(RACINE_DU_JEU, "firebase-config.js"), "utf-8");
        const m = t.match(/projectId\s*:\s*["']([^"']+)["']/);
        return m ? m[1] : "";
    } catch (e) { return ""; }
}

const question = (texte) => new Promise(r => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(texte, (rep) => { rl.close(); r(String(rep || "").trim()); });
});
const horodatage = (d) => d.toISOString().replace(/[:T]/g, "-").replace(/\..+$/, "");

function expliquerErreur(e) {
    const t = String((e && (e.message || e.details)) || e);
    if (/Could not load the default credentials|default credentials/i.test(t))
        return "Aucune authentification Google trouvée. Lancez d'abord : gcloud auth application-default login (voir README.md, étape 3).";
    if (/PERMISSION_DENIED|permission/i.test(t))
        return "Accès refusé. Le compte utilisé doit avoir le rôle « Cloud Datastore Viewer » (roles/datastore.viewer) sur ce projet (voir README.md).";
    if (/NOT_FOUND|does not exist|database .* not found/i.test(t))
        return "Projet ou base Firestore introuvable : vérifiez l'identifiant passé à --projet.";
    if (/invalid_grant|reauth|expired/i.test(t))
        return "La connexion Google a expiré. Relancez : gcloud auth application-default login (voir README.md).";
    if (/quota project|x-goog-user-project|SERVICE_DISABLED/i.test(t))
        return "Projet de quota manquant ou API désactivée. Lancez : gcloud auth application-default set-quota-project <id-du-projet>.";
    return t;
}

async function principal() {
    const o = lireArguments(process.argv.slice(2));
    if (o.aide) { console.log(AIDE); return 0; }

    // LE PROJET, EXPLICITEMENT.
    let projet = o.projet || process.env.IVALIS_PROJET || "";
    if (!projet) {
        const propose = projetDuJeu();
        if (o.oui) throw new Error("Aucun projet donné : utilisez --projet <id>.");
        const rep = await question(`Identifiant du projet Firebase à lire${propose ? ` [${propose}]` : ""} : `);
        projet = rep || propose;
    }
    if (!/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(projet)) throw new Error(`Identifiant de projet invalide : « ${projet} ».`);
    // Le projet choisi est imposé à toutes les bibliothèques Google de ce processus.
    process.env.GOOGLE_CLOUD_PROJECT = projet;
    process.env.GCLOUD_PROJECT = projet;

    const sortie = path.resolve(o.sortie || path.join(ICI, "exports"));
    const dossier = path.join(sortie, horodatage(new Date()));
    console.log("\n=== Export anonymisé de Firestore — LECTURE SEULE ===");
    console.log(`Projet       : ${projet}`);
    console.log(`Collections  : ${(o.collections || COLLECTIONS).join(", ")}`);
    console.log(`Sous-coll.   : ${o.sansSousCollections ? "aucune" : "Ames, Liens, Souvenirs, Social, Evenements_Sociaux (sous Systeme_Parties)"}`);
    console.log(`Limite       : ${o.limite ? `${o.limite} document(s) par collection` : "aucune (export complet)"}`);
    console.log(`Sortie       : ${dossier}`);
    console.log("Aucune écriture ni suppression dans Firestore.\n");
    if (!o.oui) {
        const rep = await question("Lancer la lecture ? (O/N) : ");
        if (!/^o(ui)?$/i.test(rep)) { console.log("Annulé."); return 0; }
    }

    // FIREBASE ADMIN, AVEC LES APPLICATION DEFAULT CREDENTIALS (aucune clé privée).
    const { initializeApp, applicationDefault } = await import("firebase-admin/app");
    const { getFirestore, FieldPath } = await import("firebase-admin/firestore");
    const app = initializeApp({ credential: applicationDefault(), projectId: projet }, "export-ivalis-lecture");
    const db = getFirestore(app);

    const debut = Date.now();
    const r = await executerExport({
        db, FieldPath, projet, limite: o.limite ?? null, collections: o.collections, sansSousCollections: o.sansSousCollections,
        inventaire: o.inventaire, garderUrlsCloudinary: o.garderUrlsCloudinary, nomsEnPlus: o.nomsEnPlus, dossier,
        fichiersCode: lireCodeDuJeu(RACINE_DU_JEU), journal: (t) => console.log(t)
    });
    const total = Object.values(r.stats.collections).reduce((s, c) => s + c.documents, 0);
    console.log(`\nTerminé en ${Math.round((Date.now() - debut) / 1000)} s : ${total} document(s), ${r.fichiers.length} fichier(s).`);
    console.log(`Dossier : ${r.dossier}`);
    console.log("Relisez SCHEMA_FIRESTORE.md avant de transmettre l'export. Ne le publiez pas sur GitHub.");
    return 0;
}

principal().then(code => process.exit(code)).catch(e => {
    console.error("\n❌ " + expliquerErreur(e));
    if (process.env.IVALIS_DEBUG) console.error(e);
    process.exit(1);
});
