// =========================================================================
//  L'EXPORT FAIT DANS LE JEU (Paramètres › L'atelier) — LECTURE SEULE
// =========================================================================
//  La même construction que l'outil Windows (construction.mjs), mais avec le
//  SDK web de Firestore que le jeu charge déjà et la connexion de la personne
//  qui joue : rien à installer. Le résultat est un ZIP en mémoire, que le jeu
//  propose au téléchargement.
//
//  `F` ne porte QUE des fonctions de lecture du SDK web (collection, query,
//  orderBy, limit, startAfter, getDocs, documentId) : ce module ne reçoit
//  aucune fonction d'écriture, et la base passe en plus par `lectureSeule`.
// =========================================================================
import { construireExport, COLLECTIONS } from "./construction.mjs";
import { creerZip } from "./zip.mjs";

export { COLLECTIONS };

// Une base « à la firebase-admin » (collection().orderBy().startAfter().limit().get())
// au-dessus des fonctions du SDK web. Rien d'autre que la lecture n'y existe.
export function baseEnLecture(db, F) {
    const requete = (chemin, contraintes) => ({
        orderBy: (champ) => requete(chemin, [...contraintes, F.orderBy(champ)]),
        startAfter: (snap) => requete(chemin, [...contraintes, F.startAfter(snap)]),
        limit: (n) => requete(chemin, [...contraintes, F.limit(n)]),
        get: () => F.getDocs(F.query(F.collection(db, chemin), ...contraintes))
    });
    return { collection: (chemin) => requete(chemin, []) };
}

// Le type exact envoyé par le serveur (entier ou nombre à virgule…), quand le SDK web le garde.
export const protoWeb = (snap) => {
    try {
        const f = snap && snap._document && snap._document.data && snap._document.data.value
            && snap._document.data.value.mapValue && snap._document.data.value.mapValue.fields;
        return f && typeof f === "object" ? f : null;
    } catch (e) { return null; }
};

const horodatage = (d) => d.toISOString().replace(/[:T]/g, "-").replace(/\..+$/, "");

// `o` : { db, F, projet, limite, nomsEnPlus, fichiersCode, journal, maintenant }
// Rend { zip: Uint8Array, nom, stats }.
export async function exporterDepuisLeJeu(o) {
    const maintenant = o.maintenant || new Date();
    const { textes, stats } = await construireExport({
        db: baseEnLecture(o.db, o.F), FieldPath: { documentId: o.F.documentId }, protoDe: protoWeb,
        projet: o.projet, limite: o.limite == null ? null : o.limite, inventaire: false,
        nomsEnPlus: o.nomsEnPlus, fichiersCode: o.fichiersCode || [], journal: o.journal, maintenant,
        outil: "Paramètres › L'atelier (dans le jeu)"
    });
    const nom = `export-firestore-${horodatage(maintenant)}`;
    const fichiers = Object.fromEntries(Object.entries(textes).map(([n, t]) => [`${nom}/${n}`, t]));
    return { zip: creerZip(fichiers, maintenant), nom: `${nom}.zip`, stats };
}
