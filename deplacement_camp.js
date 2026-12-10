// =========================================================================
//  IVALIS — LE DÉPLACEMENT DU CAMP (v487)
// =========================================================================
//  Le document « Ivalis — Le clan nomade » (CLAN_NOMADE.md, étape 11) :
//    « Le déplacement est décidé par un vote au conseil, qui crée la tâche
//    « Déplacer le camp ». On utilise ensuite le bouton « Déplacer le camp » :
//    le clan se déplace sur la carte comme une expédition, avec son compteur de
//    jours et son décompte de provisions (2 par membre et par jour, moins la
//    réduction du forgeron). Un événement en route (20 % par jour, moins
//    l'éclaireur) se joue en RP. À 0 provision : le camp s'arrête là où il est,
//    et un conseil extraordinaire s'ouvre. À l'arrivée : nouvelle estimation de
//    la jauge des ressources. »
//  Le voyage est celui du groupe (voyage_groupe.js) : on choisit la destination
//  sur la carte ; chaque jour de route passe par camp.js (journeeDuCamp, qui prend
//  ici la journée du déplacement). Les règles : camp_pur.js.
//  (v563) Le cahier « Exploration RP » : plus de carte où piloter le groupe. Nico : « les joueurs choisissent une région
//  pour déplacer le camp, et le camp s'installe quelque part dans la région choisie, en comptant le nombre de jours
//  parcourus ; pareil, déplacement RP où les joueurs peuvent choisir d'arrêter eux-mêmes le convoi » : le choix de la
//  région, le vote et le convoi sont ceux du voyage RP (voyage_rp.js, mode « camp ») ; le clan se met en route au
//  départ du convoi (voyage_groupe.js, champsConvoi), plus au clic sur le bouton.
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, runTransaction, updateDoc, deleteField } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import * as CP from "./camp_pur.js?v=34";

const PARTIES = "Systeme_Parties";
const idPartie = () => window.ID_PARTIE_COURANTE || "";
const refPartie = () => doc(db, PARTIES, idPartie());
const camp = () => (window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null);
const position = () => (typeof window.positionGroupeBrute === "function" ? window.positionGroupeBrute() : null) || (window.PARTIE_DATA || {}).Position_Groupe || null;

export const peutDeplacer = () => CP.peutDeplacer(camp(), window.PARTIE_DATA || {});
// LE BOUTON « DÉPLACER LE CAMP » : (v563) on choisit la région où mener le clan (voyage_rp.js), puis on vote le départ.
export async function commencer() {
    const refus = peutDeplacer();
    if (refus) { try { window.alert(refus); } catch (e) {} return refus; }
    if (!(window.VOYAGE_RP && typeof window.VOYAGE_RP.choisirRegionDuCamp === "function")) return "Le voyage n'est pas prêt.";
    window.VOYAGE_RP.choisirRegionDuCamp();
    return "";
}
// L'ARRIVÉE OU L'ARRÊT : le camp se pose où est le clan ; la jauge des ressources est réestimée.
export async function terminer(o = {}) {
    const pos = position();
    const fini = await runTransaction(db, async (tx) => {
        const s = await tx.get(refPartie());
        const d = s.exists() ? s.data() : {};
        if (!(d.Camp && d.Camp.Deplacement && d.Camp.Deplacement.En_Cours)) return null;
        const c = CP.finDuDeplacement(d.Camp, pos || d.Position_Groupe, { arret: !!o.arret, maintenant: Date.now() });
        const maj = { Camp: c };
        if (o.arret) maj.Voyage_Groupe = deleteField();
        tx.update(refPartie(), maj);
        return c;
    });
    if (!fini) return null;
    console.log(`⛺ [Camp] Le camp se pose${o.arret ? " (plus de provisions)" : ""}.`);
    // (v557) Plus de nouvelle estimation des ressources naturelles alentour : la mécanique est retirée.
    return fini;
}
// LA VEILLE : le voyage du clan part (on le note) puis s'achève (le camp se pose).
let occupe = false;
export async function veiller() {
    const c = camp(), d = window.PARTIE_DATA || {};
    if (occupe || !idPartie() || !c || !(c.Deplacement && c.Deplacement.En_Cours)) return null;
    const v = d.Voyage_Groupe;
    occupe = true;
    try {
        if (v && v.Etat && v.Etat !== "vote" && v.Id && c.Deplacement.Voyage !== v.Id) { await updateDoc(refPartie(), { "Camp.Deplacement.Voyage": v.Id }); return { parti: v.Id }; }
        if (c.Deplacement.Voyage && !(v && v.Etat)) return { arrive: await terminer() };
        return null;
    } finally { occupe = false; }
}

window.DEPLACEMENT_CAMP = { peutDeplacer, commencer, terminer, veiller };
