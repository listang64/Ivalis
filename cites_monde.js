// Deux lieux communs à tous les mondes, avec une découverte propre à chaque groupe.
import { db } from "./firebase-config.js?v=2";
import { doc, runTransaction } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { fusionnerDecouverte, rangEtat } from "./exploration_pur.js?v=1";

export const CITES = [
    {
        id: "L-VOLCANISSE", nom: "Volcanisse", region: 2, cle: "volcanisse",
        peuple: "Humains et Ankylars",
        description: "Au pied du volcan, les forges des Ankylars illuminent les remparts de basalte. La Confrérie de la Cendre y interdit toute magie.",
        image: "img:v1797267079/Ivalis/Cites/volcanisse-600.jpg",
        lettrage: "img:v1797267077/Ivalis/Cites/volcanisse-nom-600.png", aspect: 490 / 1536,
        position: { x: .51, y: .62 },
        carre: { x: 224, y: 205, taille: 15 }, titre: { x: 195, y: 165, taille: 166 }
    },
    {
        id: "L-ARCAI", nom: "Arcaï", region: 10, cle: "arcai",
        peuple: "Humains",
        description: "Entre les champs de la Pointe de la sentinelle et la mer, les tours d’Arcaï dominent le port. Quatre archimages y gouvernent au nom du Concordia magique.",
        image: "img:v1797268449/8F43DC1B-D99E-46ED-9DB1-FC506F1377A9_x7lcqx.png",
        ancienPanorama: "Ivalis/Cites/arcai-600",
        lettrage: "img:v1797267078/Ivalis/Cites/arcai-nom-600.png", aspect: 488 / 1290,
        position: { x: .48, y: .78 },
        carre: { x: 1061, y: 782, taille: 15 }, titre: { x: 1136, y: 782, taille: 105 }
    }
];
export const citeDe = id => CITES.find(c => c.id === id);
// Le cache Firestore peut encore fournir le panorama d’origine avant la transaction.
function ancienPanorama(c, image) {
    return c.ancienPanorama && globalThis.IMAGES.cle(globalThis.IMAGES.url(image)) === c.ancienPanorama;
}
export function imageCite(c, image) {
    return globalThis.IMAGES.url(!image || ancienPanorama(c, image) ? c.image : image);
}
export function ficheCite(c) {
    return {
        Nom_Du_Lieu: c.nom, Carte_Regionale: c.region, Type_Lieu: "Cité", Origine: "Monde",
        Position_Region: { ...c.position, taille: .065 }, Calque_Plein: true,
        Description_Global: c.description, Peuple_Dominant: c.peuple, Reputations: {},
        URL_Cloudinary: globalThis.IMAGES.url(c.image)
    };
}
export function decouverteCite(c, avant, fiche = ficheCite(c)) {
    if (rangEtat(avant?.Etat) >= 2 || avant?.Fusionne_Vers) return avant;
    const { x, y } = fiche.Position_Region;
    return fusionnerDecouverte(avant, {
        ID_Lieu: c.id, Nom_Connu: c.nom, Nom_Sur: true, Type_Connu: "Cité", Region: c.region,
        Position: { Region: c.region, x, y }, Etat: "localise", Source: "carte",
        Description_Connue: c.description
    }, Date.now());
}

// Toute la création est atomique. Deux postes peuvent aussi ouvrir une ancienne
// partie simultanément sans remplacer une fiche modifiée ou effacer une visite.
export function installerCites(partie, creation = null) {
    const monde = doc(db, "Systeme_Parties", partie);
    return runTransaction(db, async tx => {
        const partieExiste = (await tx.get(monde)).exists();
        if (creation && partieExiste) throw new Error("Cette partie existe déjà.");
        if (!creation && !partieExiste) return;
        const lignes = await Promise.all(CITES.map(async c => {
            const lieu = doc(db, "Monde_Lieux", c.id);
            const entree = doc(db, "Systeme_Parties", partie, "Decouvertes", c.id);
            const [l, d] = await Promise.all([tx.get(lieu), tx.get(entree)]);
            const fiche = l.exists() ? l.data() : ficheCite(c);
            if (fiche.ID_Partie || fiche.Decouvert_Par || fiche.Nom_Du_Lieu !== c.nom || +fiche.Carte_Regionale !== c.region)
                throw new Error("Identifiant de cité déjà utilisé pour un autre lieu : " + c.id);
            const avant = d.exists() ? d.data() : null;
            return { c, lieu, entree, nouveau: !l.exists(), fiche, avant, apres: decouverteCite(c, avant, fiche) };
        }));
        if (creation) tx.set(monde, creation);
        for (const l of lignes) {
            if (l.nouveau) tx.set(l.lieu, l.fiche);
            else if (ancienPanorama(l.c, l.fiche.URL_Cloudinary)) {
                const url = imageCite(l.c);
                if (url !== l.fiche.URL_Cloudinary) tx.update(l.lieu, { URL_Cloudinary: url });
            }
            if (l.apres !== l.avant) tx.set(l.entree, l.apres, { merge: true });
        }
    });
}
