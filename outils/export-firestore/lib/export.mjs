// =========================================================================
//  L'EXPORT : lire, anonymiser, analyser, écrire (sur le disque seulement)
// =========================================================================
//  Indépendant de firebase-admin : `db` et `FieldPath` sont donnés par
//  exporter.mjs (ou, pour le banc d'essai, par une fausse base en mémoire).
// =========================================================================
import fs from "fs";
import path from "path";
import { convertirDocument } from "./types.mjs";
import { creerAnonymiseur, personneDepuisDocument } from "./anonymisation.mjs";
import { parcourir, lirePersonnes } from "./lecture.mjs";
import { schemaCollection, motsDuCode, anomalies, resumeAnomalies } from "./analyse.mjs";
import { schemaMarkdown } from "./rapports.mjs";

export const COLLECTIONS = ["Monde_Lieux", "Monde_Batiment", "Monde_PNJ", "Monde_Races", "Cartes_Regionales", "Carte_Monde",
    "Carte_Livre", "Systeme_Parties", "Caracteristiques", "Personnages", "Classes", "Cerveau_IA"];
export const SOUS_COLLECTIONS = { Systeme_Parties: ["Ames", "Liens", "Souvenirs", "Social", "Evenements_Sociaux"] };
// Jamais lues : les conversations privées (discussions privées, RP privés, messages du conseil).
export const SOUS_COLLECTIONS_PRIVEES = ["Discussions", "RP_Prives", "Conseil_Messages"];
// Lues seulement pour la table d'anonymisation ; jamais écrites.
const COLLECTIONS_DES_PERSONNES = ["Joueurs", "Comptes"];
const RAISONS_NON_EXPORT = {
    Joueurs: "comptes des joueurs : lue pour l'anonymisation, non exportée",
    Comptes: "comptes (e-mails) : lue pour l'anonymisation, non exportée",
    Noms_Utilisateurs: "noms d'utilisateur : non lue",
    MDP_Nouvelle_Partie: "mots de passe : non lue",
    Messages_Chat: "messages du récit : non lue"
};

export const nomDeFichier = (modele) => modele.replace(/\/\*\//g, "__") + ".json";

// `o` : { db, FieldPath, projet, limite, collections, sansSousCollections, inventaire, garderUrlsCloudinary,
//         nomsEnPlus, dossier, fichiersCode: [{ nom, texte }], journal, maintenant }
export async function executerExport(o) {
    const journal = o.journal || (() => {});
    const limite = o.limite == null ? null : Math.max(1, Math.floor(Number(o.limite)));
    const collections = (o.collections && o.collections.length ? o.collections : COLLECTIONS).filter(c => !COLLECTIONS_DES_PERSONNES.includes(c));
    const sousCollections = o.sansSousCollections ? {} : Object.fromEntries(Object.entries(SOUS_COLLECTIONS)
        .map(([c, l]) => [c, l.filter(s => !SOUS_COLLECTIONS_PRIVEES.includes(s))]));

    // 1. La table d'anonymisation (Joueurs, Comptes : lus, jamais écrits).
    journal("Préparation de l'anonymisation (Joueurs, Comptes : lus, non exportés)…");
    const joueurs = (await lirePersonnes(o.db, "Joueurs", journal)).map(d => personneDepuisDocument(d.id, d.donnees));
    const comptes = (await lirePersonnes(o.db, "Comptes", journal)).map(d => {
        const p = personneDepuisDocument(d.id, d.donnees);
        return { uid: d.id, noms: p.noms, emails: p.emails };
    });
    const anon = creerAnonymiseur({ joueurs, comptes, projet: o.projet, nomsEnPlus: o.nomsEnPlus, garderUrlsCloudinary: o.garderUrlsCloudinary });

    // 2. La lecture.
    const donnees = Object.fromEntries(collections.map(c => [c, []]));
    Object.entries(sousCollections).forEach(([c, l]) => { if (collections.includes(c)) l.forEach(s => { donnees[`${c}/*/${s}`] = []; }); });
    let typesServeur = 0, typesDeduits = 0;
    const parChemin = new Map();
    const { sousCollectionsVues, racine } = await parcourir(o.db, {
        collections, sousCollections, limite, FieldPath: o.FieldPath, inventaire: o.inventaire !== false, journal,
        surDocument: async (modele, snap) => {
            const proto = snap && snap._fieldsProto && typeof snap._fieldsProto === "object" ? snap._fieldsProto : null;
            if (proto) typesServeur++; else typesDeduits++;
            const { champs, types } = convertirDocument(snap.data(), proto, anon);
            const brut = (snap.ref && snap.ref.path) || `${modele}/${snap.id}`;
            const morceaux = brut.split("/");
            const d = { id: anon.identifiant(snap.id), chemin: anon.chemin(brut),
                        parent: morceaux.length > 2 ? anon.chemin(morceaux.slice(0, -2).join("/")) : null, champs, types };
            (donnees[modele] || (donnees[modele] = [])).push(d);
            parChemin.set(brut, d);
        },
        // Les noms des sous-collections de chaque document (même celles qui ne sont pas exportées).
        surSousCollections: (modele, snap, noms) => {
            const d = parChemin.get((snap.ref && snap.ref.path) || `${modele}/${snap.id}`);
            if (d) d.sous_collections = noms.map(n => anon.identifiant(n));
        }
    });

    // 3. L'analyse.
    const code = motsDuCode(o.fichiersCode || []);
    const liste = anomalies(donnees, limite == null);
    const statsCollections = {};
    for (const [m, docs] of Object.entries(donnees)) {
        const s = schemaCollection(docs, code.fichiers ? code : null);
        statsCollections[m] = {
            fichier: nomDeFichier(m), documents: s.documents, champs: s.champs, structures: s.structures,
            champs_absents_du_code: Object.keys(s.champs).filter(k => s.champs[k].absent_du_code),
            champs_types_meles: Object.keys(s.champs).filter(k => s.champs[k].types_meles),
            champs_absents_de_certains_documents: Object.keys(s.champs).filter(k => s.champs[k].absents > 0)
        };
    }
    const vues = {};
    for (const [cle, n] of Object.entries(sousCollectionsVues)) {
        const [parent, , nom] = cle.split("/");
        const statut = SOUS_COLLECTIONS_PRIVEES.includes(nom) ? "exclue : conversations privées (jamais lue)"
            : ((sousCollections[parent] || []).includes(nom) ? `exportée (${nomDeFichier(cle)})` : "non exportée (hors demande)");
        vues[cle] = { parents: n, statut };
    }
    const nonExportees = racine.filter(n => !collections.includes(n))
        .map(n => ({ nom: n, raison: RAISONS_NON_EXPORT[n] || "hors de la liste demandée : non lue" }));

    // 4. L'écriture (sur le disque, dans `o.dossier`).
    fs.mkdirSync(o.dossier, { recursive: true });
    const maintenant = (o.maintenant || new Date()).toISOString();
    const textes = {};
    for (const [m, docs] of Object.entries(donnees)) {
        textes[nomDeFichier(m)] = JSON.stringify({
            collection: m, exporte_le: maintenant, limite, export_complet: limite == null, nombre_documents: docs.length, documents: docs
        }, null, 2) + "\n";
    }
    const stats = {
        outil: "outils/export-firestore", format: 1, genere_le: maintenant, projet: "projet_firebase", limite, export_complet: limite == null,
        types_depuis_le_serveur: typesServeur > 0 && typesDeduits === 0,
        types: { documents_types_serveur: typesServeur, documents_types_deduits: typesDeduits },
        code_du_jeu_lu: { fichiers: code.fichiers },
        collections: statsCollections,
        sous_collections_vues: vues,
        collections_racine: { exportees: collections, non_exportees: nonExportees },
        anomalies: { fiables: limite == null, resume: resumeAnomalies(liste), liste: liste.slice(0, 5000), tronquee: liste.length > 5000 },
        anonymisation: anon.bilan(),
        verification_finale: null
    };
    textes["SCHEMA_FIRESTORE.md"] = "";   // la place, rempli après la vérification
    // La vérification finale : rien de la table d'origine ne doit rester dans ce qui sera écrit.
    const tout = Object.values(textes).join("\n") + JSON.stringify(stats);
    stats.verification_finale = anon.restes(tout);
    textes["SCHEMA_FIRESTORE.md"] = schemaMarkdown(stats);
    textes["STATISTIQUES_FIRESTORE.json"] = JSON.stringify(stats, null, 2) + "\n";
    for (const [nom, texte] of Object.entries(textes)) fs.writeFileSync(path.join(o.dossier, nom), texte, "utf-8");
    const v = stats.verification_finale;
    if (v.identifiants || v.noms || v.secrets) journal(`⚠️  Vérification finale : il reste ${v.identifiants} identifiant(s), ${v.noms} nom(s), ${v.secrets} secret(s). Ne transmettez pas cet export avant d'avoir regardé.`);
    journal(`Écrit dans ${o.dossier} : ${Object.keys(textes).length} fichier(s).`);
    return { stats, fichiers: Object.keys(textes), dossier: o.dossier };
}

// Les fichiers .js du jeu (à la racine du dépôt), pour repérer les champs hérités.
export function lireCodeDuJeu(racine) {
    try {
        return fs.readdirSync(racine).filter(f => f.endsWith(".js")).map(f => ({ nom: f, texte: fs.readFileSync(path.join(racine, f), "utf-8") }));
    } catch (e) { return []; }
}
