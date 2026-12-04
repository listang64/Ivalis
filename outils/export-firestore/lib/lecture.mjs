// =========================================================================
//  LA LECTURE (ET RIEN D'AUTRE)
// =========================================================================
//  Ce module ne fait que lire : get(), listCollections(), listDocuments().
//  Par sécurité, la base qu'il reçoit passe par `lectureSeule` : toute méthode
//  d'écriture (set, update, delete, create, add, batch, transaction,
//  bulkWriter, recursiveDelete) lève une erreur au lieu d'agir, sur la base   // liste-interdite
//  comme sur les collections, documents et requêtes qui en sortent.
//
//  La vraie garantie reste le rôle IAM « Cloud Datastore Viewer »
//  (roles/datastore.viewer) : voir README.md.
// =========================================================================

export const METHODES_INTERDITES = new Set([   // liste-interdite
    "set", "update", "delete", "create", "add", "batch", "runTransaction", "bulkWriter",   // liste-interdite
    "recursiveDelete", "terminate", "settings"                                             // liste-interdite
]);
// Les méthodes qui rendent une collection, un document ou une requête : leur résultat est gardé lui aussi.
const METHODES_QUI_CONSTRUISENT = new Set(["collection", "doc", "collectionGroup", "where", "orderBy", "limit", "limitToLast",
    "startAt", "startAfter", "endAt", "endBefore", "select", "offset"]);

export function lectureSeule(objet) {
    if (!objet || typeof objet !== "object") return objet;
    return new Proxy(objet, {
        get(cible, prop) {
            if (typeof prop === "string" && METHODES_INTERDITES.has(prop)) {
                return () => { throw new Error(`Écriture interdite : l'export est en lecture seule (méthode « ${prop} »).`); };
            }
            const v = Reflect.get(cible, prop, cible);
            if (typeof v !== "function") return v;
            if (typeof prop === "string" && METHODES_QUI_CONSTRUISENT.has(prop)) return (...a) => lectureSeule(v.apply(cible, a));
            return v.bind(cible);
        },
        set() { throw new Error("Écriture interdite : l'export est en lecture seule."); }
    });
}

const TAILLE_PAGE = 300;

// Tous les documents d'une collection (`chemin`), page par page, triés par
// identifiant ; `limite` : au plus ce nombre (null : tous).
export async function lireCollection(db, chemin, { limite = null, FieldPath, taillePage = TAILLE_PAGE } = {}) {
    const col = db.collection(chemin);
    const tri = () => (FieldPath && typeof FieldPath.documentId === "function") ? col.orderBy(FieldPath.documentId()) : col;
    const docs = [];
    let dernier = null;
    for (;;) {
        const reste = limite == null ? taillePage : Math.min(taillePage, limite - docs.length);
        if (reste <= 0) break;
        let q = tri();
        if (dernier) q = q.startAfter(dernier);
        const snap = await q.limit(reste).get();
        const page = snap.docs || [];
        docs.push(...page);
        if (page.length < reste) break;
        dernier = page[page.length - 1];
    }
    return docs;
}

// Les noms des sous-collections d'un document (sans rien lire dedans).
export async function nomsSousCollections(ref) {
    if (!ref || typeof ref.listCollections !== "function") return [];
    const cols = await ref.listCollections();
    return cols.map(c => c.id).sort();
}

// LE PARCOURS. `o` :
//   collections : ["Monde_Lieux", …]                 (racine)
//   sousCollections : { Systeme_Parties: ["Ames", …] }  (exportées, sous chaque document du parent)
//   exclues : { Systeme_Parties: ["RP_Prives", …] }      (jamais lues : conversations privées)
//   limite, FieldPath, inventaire (true : noter les sous-collections de chaque document)
//   surDocument(modele, snap, parentChemin) : appelé pour chaque document lu
//   surSousCollections(modele, snap, noms) : les noms des sous-collections d'un document (inventaire)
//   journal(texte)
// Rend { lus: { modele: n }, sousCollectionsVues: { "Parent/*/Nom": nbParents }, racine: [noms] }.
export async function parcourir(dbBrute, o) {
    const db = lectureSeule(dbBrute);
    const journal = o.journal || (() => {});
    const lus = {}, sousCollectionsVues = {};
    let racine = [];
    // (Le SDK web du jeu ne sait pas lister les collections : la liste reste vide.)
    if (typeof db.listCollections === "function") try { racine = (await db.listCollections()).map(c => c.id).sort(); }
    catch (e) { journal(`(liste des collections racine indisponible : ${e.message})`); }

    for (const nom of o.collections) {
        journal(`Lecture de ${nom}…`);
        const docs = await lireCollection(db, nom, o);
        lus[nom] = docs.length;
        const aExporter = (o.sousCollections || {})[nom] || [];
        for (const snap of docs) {
            await o.surDocument(nom, snap, null);
            if (o.inventaire) {
                try {
                    const noms = await nomsSousCollections(snap.ref);
                    for (const s of noms) {
                        const cle = `${nom}/*/${s}`;
                        sousCollectionsVues[cle] = (sousCollectionsVues[cle] || 0) + 1;
                    }
                    if (o.surSousCollections) o.surSousCollections(nom, snap, noms);
                } catch (e) { journal(`(sous-collections de ${nom}/${snap.id} indisponibles : ${e.message})`); }
            }
            for (const sous of aExporter) {
                const modele = `${nom}/*/${sous}`;
                const sousDocs = await lireCollection(db, `${nom}/${snap.id}/${sous}`, o);
                lus[modele] = (lus[modele] || 0) + sousDocs.length;
                for (const s of sousDocs) await o.surDocument(modele, s, `${nom}/${snap.id}`);
            }
        }
        journal(`  ${docs.length} document(s)`);
    }
    return { lus, sousCollectionsVues, racine };
}

// Joueurs et Comptes : lus seulement pour construire la table d'anonymisation.
export async function lirePersonnes(dbBrute, nomCollection, journal = () => {}) {
    const db = lectureSeule(dbBrute);
    try {
        const snap = await db.collection(nomCollection).get();
        return (snap.docs || []).map(d => ({ id: d.id, donnees: d.data() || {} }));
    } catch (e) {
        journal(`(${nomCollection} illisible : ${e.message} — l'anonymisation se fera sans cette table)`);
        return [];
    }
}
