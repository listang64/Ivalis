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
//  · simulerMigration() : LECTURE SEULE. Classe chaque lieu, bâtiment et PNJ (rattaché à une partie, instance probable,
//    modèle probable, ambigu), vérifie les références (Lieu_Actuel et mission des parties, ID_Lieu des bâtiments et des
//    PNJ) et rend un rapport (Paramètres › L'atelier › « Simuler la migration du monde »). Rien n'est écrit ni effacé : la
//    vraie migration sera un autre outil, lancé par Nico dans son navigateur, après lecture du rapport.
//    Le rapport ne garde que des identifiants et des noms de lieux, de bâtiments et de PNJ : jamais un mot de passe,
//    un compte ni le nom d'un joueur.
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, collection, getDocs, runTransaction } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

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

// --- LA SIMULATION DE LA MIGRATION (LECTURE SEULE) ----------------------------
export const CLASSES = {
    rattache: "Rattaché à une partie",
    instance_probable: "Instance probable (sa partie se devine)",
    modele_probable: "Modèle probable (le monde commun)",
    ambigu: "Ambigu (à trancher par Nico)"
};
const ORIGINES_DE_PARTIE = ["POI", "Mission", "Eclaireur", "MIA_ILLUSTRATEUR", "RP", "Instance"];

// Le cœur, pur (un banc le nourrit directement) : { lieux, batiments, pnj, parties } = { id → data }.
export function classerMonde({ lieux = {}, batiments = {}, pnj = {}, parties = {} } = {}) {
    const existeLieu = (id) => !!(id && lieux[id]);
    const existe = (id) => !!(id && (lieux[id] || batiments[id]));
    const fiche = (id, data, type, classe, partie, raison) => ({ id, nom: String((data || {})[TYPES[type].nom] || ""), classe, partie: partie || "", raison });
    const partieConnue = (p) => !p || !!parties[p];
    const problemes = [];

    const lignesLieux = Object.entries(lieux).map(([id, d]) => {
        const origine = String(d.Origine || "");
        if (d.ID_Partie) {
            if (!partieConnue(d.ID_Partie)) problemes.push({ type: "lieu", id, probleme: "partie disparue", detail: d.ID_Partie });
            return fiche(id, d, "lieu", "rattache", d.ID_Partie, "ID_Partie");
        }
        if (d.Decouvert_Par) return fiche(id, d, "lieu", "instance_probable", d.Decouvert_Par, "Decouvert_Par");
        if (d.Mission_Guilde || ORIGINES_DE_PARTIE.includes(origine)) return fiche(id, d, "lieu", "ambigu", "", `né d'une partie (${origine || "mission"}) sans dire laquelle`);
        return fiche(id, d, "lieu", "modele_probable", "", "un lieu du monde, sans partie");
    });
    const classeLieu = Object.fromEntries(lignesLieux.map(l => [l.id, l]));

    const lignesBatiments = Object.entries(batiments).map(([id, d]) => {
        const parent = classeLieu[d.ID_Lieu];
        if (!existeLieu(d.ID_Lieu)) problemes.push({ type: "batiment", id, probleme: "lieu introuvable", detail: d.ID_Lieu || "(aucun)" });
        if (d.ID_Partie) return fiche(id, d, "batiment", "rattache", d.ID_Partie, "ID_Partie");
        if (parent && parent.partie) return fiche(id, d, "batiment", "instance_probable", parent.partie, "son lieu appartient à une partie");
        if (parent && parent.classe === "modele_probable") return fiche(id, d, "batiment", "ambigu", "", "dans un lieu commun, né avant v564 : modèle, ou entré en RP par une partie ?");
        return fiche(id, d, "batiment", "ambigu", "", "lieu ambigu ou introuvable");
    });

    const lignesPnj = Object.entries(pnj).map(([id, d]) => {
        if (d.ID_Lieu && !existe(d.ID_Lieu)) problemes.push({ type: "pnj", id, probleme: "lieu introuvable", detail: d.ID_Lieu });
        if (d.ID_Partie) return fiche(id, d, "pnj", "rattache", d.ID_Partie, "ID_Partie");
        const memoires = Object.keys(d.Memoires || {}).filter(k => parties[k]);
        if (memoires.length === 1) return fiche(id, d, "pnj", "instance_probable", memoires[0], "il ne se souvient que d'une partie");
        const parent = classeLieu[d.ID_Lieu] || classeLieu[(batiments[d.ID_Lieu] || {}).ID_Lieu];
        if (parent && parent.partie) return fiche(id, d, "pnj", "instance_probable", parent.partie, "son lieu appartient à une partie");
        if (memoires.length > 1) return fiche(id, d, "pnj", "ambigu", "", `connu de ${memoires.length} parties`);
        return fiche(id, d, "pnj", "modele_probable", "", "un PNJ du monde, sans partie");
    });

    // Les références des parties : leur lieu actuel, le lieu de leur mission.
    const classeDe = (id) => classeLieu[id] || lignesBatiments.find(b => b.id === id) || null;
    Object.entries(parties).forEach(([p, d]) => {
        [["Lieu_Actuel", d.Lieu_Actuel], ["Mission_En_Cours.Lieu_Id", d.Mission_En_Cours && d.Mission_En_Cours.Lieu_Id]].forEach(([champ, id]) => {
            if (!id) return;
            if (!existe(id)) { problemes.push({ type: "partie", id: p, probleme: `${champ} introuvable`, detail: id }); return; }
            const c = classeDe(id);
            if (c && c.partie && c.partie !== p) problemes.push({ type: "partie", id: p, probleme: `${champ} appartient à une autre partie`, detail: `${id} (${c.partie})` });
        });
    });

    const compter = (l) => Object.fromEntries(Object.keys(CLASSES).map(k => [k, l.filter(x => x.classe === k).length]));
    return {
        lecture_seule: true,
        totaux: { lieux: compter(lignesLieux), batiments: compter(lignesBatiments), pnj: compter(lignesPnj), parties: Object.keys(parties).length },
        lieux: lignesLieux, batiments: lignesBatiments, pnj: lignesPnj, problemes
    };
}

// Lit tout (getDocs seulement) et rend le rapport. `journal` : une ligne par étape.
export async function simulerMigration({ journal = () => {} } = {}) {
    const lire = async (nom, garder) => {
        const s = await getDocs(collection(db, nom));
        const out = {};
        s.forEach(d => { out[d.id] = garder ? garder(d.data() || {}) : (d.data() || {}); });
        journal(`${nom} : ${Object.keys(out).length} fiche(s) lue(s)`);
        return out;
    };
    // Des parties, seulement ce qui sert aux références (jamais le mot de passe ni la liste des personnages).
    const parties = await lire("Systeme_Parties", (d) => ({ Lieu_Actuel: d.Lieu_Actuel || "", Mission_En_Cours: d.Mission_En_Cours ? { Lieu_Id: d.Mission_En_Cours.Lieu_Id || "" } : null }));
    const lieux = await lire("Monde_Lieux");
    const batiments = await lire("Monde_Batiment");
    const pnj = await lire("Monde_PNJ");
    const rapport = { ...classerMonde({ lieux, batiments, pnj, parties }), le: new Date().toISOString(), version: window.VERSION_IVALIS || 0 };
    journal(`Rapport prêt : ${rapport.problemes.length} référence(s) à revoir.`);
    return rapport;
}

export function telechargerRapport(rapport) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(rapport, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = `migration_monde_simulation_${String(rapport.le || "").slice(0, 10)}.json`; a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 60000);
}

window.MONDE_SERVICE = { TYPES, CLASSES, partieDe, estDeLaPartie, champsInstance, instancier, classerMonde, simulerMigration, telechargerRapport };
