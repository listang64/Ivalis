// =========================================================================
//  IVALIS — LE SERVICE DU MONDE : LE SOCLE DES COLLECTIONS (v564)
// =========================================================================
//  Nico : « Lance la refonte des collections du monde, lance le chantier. »
//  La phase 1 du plan (le socle des données), sans rien migrer :
//
//  · LE CONTRAT. Deux sortes de fiches dans le monde :
//      - les MODÈLES : le monde commun, le même pour toutes les parties (les villages du monde, Eraldur, leurs bâtiments,
//        les PNJ de toujours). Leur place, demain : Monde_Modeles_Lieux, Monde_Modeles_Batiments,
//        Monde_Modeles_PNJ ; aujourd'hui : les fiches SANS ID_Partie de Monde_Lieux, Monde_Batiment, Monde_PNJ.
//      - les INSTANCES : ce qu'une partie a fait naître (un POI, le lieu d'une mission, un repère de l'éclaireur, un
//        bâtiment où le groupe est entré, un PNJ rencontré). Dans Monde_Lieux (L…), Monde_Batiment (B…), Monde_PNJ
//        (PNJ_…), toujours avec ID_Partie : une partie ne voit jamais celles d'une autre (estDeLaPartie).
//  · instancier(type, idModele, p) : la copie d'un modèle pour une partie, une seule fois (une transaction, et une fiche de
//    correspondance Systeme_Parties/{p}/Instances/{type}__{idModele} posée avant tout ; jamais de recopie par-dessus une
//    instance qui existe déjà).
//  · (v566) La simulation de la migration (v564) est partie : Nico a préféré la remise à zéro (remise_monde.js).
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, runTransaction } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

export const TYPES = {
    lieu:     { modeles: "Monde_Modeles_Lieux",     instances: "Monde_Lieux",    prefixe: "L",    nom: "Nom_Du_Lieu" },
    batiment: { modeles: "Monde_Modeles_Batiments", instances: "Monde_Batiment", prefixe: "B",    nom: "Nom_Batiment" },
    pnj:      { modeles: "Monde_Modeles_PNJ",       instances: "Monde_PNJ",      prefixe: "PNJ_", nom: "Nom" }
};

// La partie d'une fiche : ID_Partie, sinon Decouvert_Par (les lieux nés d'un voyage avant v564).
export const partieDe = (data) => String((data && (data.ID_Partie || data.Decouvert_Par)) || "");
// Une fiche se montre à une partie si elle est du monde commun, ou si elle est à elle.
export function estDeLaPartie(data, p) {
    if (!data) return false;
    const proprio = partieDe(data);
    return !proprio || proprio === String(p || "");
}
// Les champs d'une instance neuve : jamais sans partie.
export function champsInstance(p) {
    const id = String(p || "").trim();
    if (!id) throw new Error("Une instance du monde appartient toujours à une partie (ID_Partie vide).");
    return { ID_Partie: id };
}

const refCorrespondance = (p, type, idModele) => doc(db, "Systeme_Parties", p, "Instances", `${type}__${idModele}`);
const nouvelId = (type) => `${TYPES[type].prefixe}${TYPES[type].prefixe.endsWith("_") ? "" : "-"}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

// La copie d'un modèle pour une partie. Rend { id, cree } (cree false : elle existait déjà).
export async function instancier(type, idModele, p, ajouts = {}) {
    const t = TYPES[type];
    if (!t) throw new Error("Type inconnu : " + type);
    const champs = champsInstance(p);
    if (!idModele) throw new Error("Modèle absent.");
    return runTransaction(db, async (tx) => {
        const lien = await tx.get(refCorrespondance(champs.ID_Partie, type, idModele));
        if (lien.exists() && lien.data().ID_Instance) return { id: lien.data().ID_Instance, cree: false };
        // Le modèle : sa future collection, sinon la fiche commune d'aujourd'hui (sans partie).
        let modele = await tx.get(doc(db, t.modeles, idModele));
        if (!modele.exists()) {
            modele = await tx.get(doc(db, t.instances, idModele));
            if (modele.exists() && partieDe(modele.data())) throw new Error("Cette fiche est déjà l'instance d'une partie : " + idModele);
        }
        if (!modele.exists()) throw new Error("Modèle introuvable : " + idModele);
        const id = nouvelId(type);
        const maintenant = Date.now();
        tx.set(refCorrespondance(champs.ID_Partie, type, idModele), { Type: type, ID_Modele: idModele, ID_Instance: id, Le: maintenant });
        tx.set(doc(db, t.instances, id), { ...modele.data(), ...ajouts, ...champs, ID_Modele: idModele, Origine: "Instance", Instancie_Le: maintenant });
        return { id, cree: true };
    });
}

window.MONDE_SERVICE = { TYPES, partieDe, estDeLaPartie, champsInstance, instancier };
