// =========================================================================
//  IVALIS — LE COMPTEUR DES REQUÊTES FIREBASE (v694)
// =========================================================================
//  Nico : « dans dépense MJ, un compteur pour compter les requêtes Firebase,
//  juste un compteur global, qui se réinitialise si on appuie sur le bouton ».
//
//  La carte des imports (index.html) donne ce fichier à tous les modules qui
//  demandent Firestore ; lui seul reçoit le vrai SDK (`scopes`). Il rend les
//  mêmes fonctions, et compte au passage comme Firebase facture : une lecture
//  par fiche reçue (une par question sans réponse), une écriture ou une
//  suppression par fiche.
//
//  Le total est le même pour toute la table (Depenses_MJ_Compteur/firebase).
//  Chaque appareil y ajoute son compte toutes les cinq minutes, pour ne pas
//  dépenser une écriture par requête ; ce qui n'est pas parti attend sur place.
//  Compter ne doit jamais gêner le jeu : une erreur ici est avalée.
// =========================================================================
import * as sdk from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
export * from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const CLE_ATTENTE = "ivalis_REQUETES_FIREBASE_ATTENTE";
const DELAI_ENVOI_MS = 5 * 60 * 1000;
const SORTES = ["lectures", "ecritures", "suppressions"];
let base = null, attente = { lectures: 0, ecritures: 0, suppressions: 0 }, minuteur = null;

function compter(sorte, n = 1) {
    if (!(n > 0)) return;
    attente[sorte] += n;
    if (!minuteur) minuteur = setTimeout(envoyer, DELAI_ENVOI_MS);
}
const vider = () => { const pris = attente; attente = { lectures: 0, ecritures: 0, suppressions: 0 }; return pris; };
const remettre = (l) => SORTES.forEach(s => compter(s, Number(l && l[s]) || 0));
const fiche = () => sdk.doc(base, "Depenses_MJ_Compteur", "firebase");

// L'envoi compte sa propre écriture : une page au repos n'a donc plus rien à envoyer.
async function envoyer() {
    minuteur = null;
    const pris = vider();
    try {
        await sdk.setDoc(fiche(), { lectures: sdk.increment(pris.lectures), ecritures: sdk.increment(pris.ecritures + 1), suppressions: sdk.increment(pris.suppressions) }, { merge: true });
    } catch (e) { remettre(pris); }
}

// La page se ferme ou passe à l'arrière-plan : le compte attend sur l'appareil.
const reprendre = () => { try { remettre(JSON.parse(localStorage.getItem(CLE_ATTENTE) || "null")); localStorage.removeItem(CLE_ATTENTE); } catch (e) {} };
const garder = () => { try { reprendre(); localStorage.setItem(CLE_ATTENTE, JSON.stringify(attente)); vider(); clearTimeout(minuteur); minuteur = null; } catch (e) {} };
reprendre();
window.addEventListener("pagehide", garder);
document.addEventListener("visibilitychange", () => document.hidden ? garder() : reprendre());

window.COMPTEUR_FIREBASE = {
    // Le total de la table, avec ce que cet appareil n'a pas encore envoyé.
    async lire() {
        const ici = { ...attente };
        const d = await sdk.getDoc(fiche());
        compter("lectures");
        const total = d.exists() ? d.data() : {};
        return Object.fromEntries(SORTES.map(s => [s, (Number(total[s]) || 0) + ici[s]]));
    },
    async effacer() {
        await sdk.setDoc(fiche(), { lectures: 0, ecritures: 0, suppressions: 0 });
        vider();
    }
};

// ---------------------------------------------------------------------
//  LES FONCTIONS COMPTÉES (les autres passent telles quelles)
// ---------------------------------------------------------------------
const apres = (promesse, noter) => { promesse.then(r => { try { noter(r); } catch (e) {} }, () => {}); return promesse; };

export const initializeFirestore = (...a) => (base = sdk.initializeFirestore(...a));
export const getDoc = (...a) => apres(sdk.getDoc(...a), () => compter("lectures"));
export const getDocs = (...a) => apres(sdk.getDocs(...a), s => compter("lectures", Math.max(1, s.size)));
export const setDoc = (...a) => apres(sdk.setDoc(...a), () => compter("ecritures"));
export const updateDoc = (...a) => apres(sdk.updateDoc(...a), () => compter("ecritures"));
export const addDoc = (...a) => apres(sdk.addDoc(...a), () => compter("ecritures"));
export const deleteDoc = (...a) => apres(sdk.deleteDoc(...a), () => compter("suppressions"));

// Une écoute : tout au premier envoi, puis chaque fiche qui change.
export function onSnapshot(...a) {
    const i = a.findIndex(x => typeof x === "function");
    if (i < 0) return sdk.onSnapshot(...a);
    const recevoir = a[i], avecMetadonnees = !!(a[1] && a[1].includeMetadataChanges);
    let premiere = true;
    a[i] = (snap) => {
        try {
            if (typeof snap.docChanges === "function") compter("lectures", snap.docChanges().filter(c => c.type !== "removed").length || (premiere ? 1 : 0));
            // Avec les métadonnées, la même fiche revient une fois enregistrée : elle ne compte qu'une fois.
            else if (!avecMetadonnees || !(snap.metadata.hasPendingWrites || snap.metadata.fromCache)) compter("lectures");
        } catch (e) {}
        premiere = false;
        return recevoir(snap);
    };
    return sdk.onSnapshot(...a);
}

// Un lot ou une transaction : ses fiches comptent quand il est accepté.
function suivre(objet) {
    const faits = { ecritures: 0, suppressions: 0 };
    for (const [nom, sorte] of [["set", "ecritures"], ["update", "ecritures"], ["delete", "suppressions"]]) {
        const vraie = objet[nom];
        if (typeof vraie === "function") objet[nom] = (...a) => { const r = vraie.apply(objet, a); faits[sorte]++; return r; };
    }
    return () => { compter("ecritures", faits.ecritures); compter("suppressions", faits.suppressions); };
}
export function writeBatch(...a) {
    const lot = sdk.writeBatch(...a), noter = suivre(lot), envoi = lot.commit;
    lot.commit = () => apres(envoi.call(lot), noter);
    return lot;
}
export function runTransaction(bdd, fonction, ...reste) {
    let noter = () => {};
    return apres(sdk.runTransaction(bdd, (tx) => {
        noter = suivre(tx);   // un nouvel essai repart de zéro
        const lire = tx.get;
        tx.get = (...a) => apres(lire.apply(tx, a), () => compter("lectures"));
        return fonction(tx);
    }, ...reste), () => noter());
}
