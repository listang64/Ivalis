// =========================================================================
//  IVALIS — LES EXPÉDITIONS DU CLAN (v483)
// =========================================================================
//  Le document « Ivalis — Le clan nomade » (CLAN_NOMADE.md, étape 6) :
//    · « La page Expédition montre trois emplacements de personnages actifs
//      (3 joueurs maximum). Si aucune expédition n'est montée, un bouton
//      « Monter l'expédition ». En cliquant sur un emplacement, le joueur
//      ouvre la liste des personnages qu'il peut jouer. Sous chaque personnage,
//      le nom du joueur en petit. Thémès part automatiquement, et on peut
//      emmener des suiveurs » (0 à 2 : ils quittent leur tâche, mangent, et
//      donnent leur bonus à tout le groupe).
//    · « L'expédition commence dès que le groupe quitte la case du camp ; elle
//      se termine dès qu'il y revient » : la veille ci-dessous, une seule fois
//      par une transaction. (v514) L'expédition n'emporte ni ne mange de
//      provisions ; au retour, les achats du commerce rentrent au camp, les emplacements se vident, et le récit est rangé dans le
//      livre sous la forme « Expédition N ».
//    · « Mode arène (test) : avant chaque combat, choisir le personnage de chaque
//      joueur, indépendamment du personnage actif de l'histoire » (Arene_Choix).
//  Les règles : camp_pur.js.
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, getDoc, runTransaction, updateDoc, deleteField, writeBatch } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import * as CP from "./camp_pur.js?v=38";

const PARTIES = "Systeme_Parties";
const idPartie = () => window.ID_PARTIE_COURANTE || "";
const refPartie = () => doc(db, PARTIES, idPartie());
const moi = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
const camp = () => (window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null);
const partie = () => window.PARTIE_DATA || {};
export const expedition = () => partie().Expedition || null;
const RAYON = 0.06;
const position = () => (typeof window.positionGroupeBrute === "function" ? window.positionGroupeBrute() : null) || partie().Position_Groupe || null;
const persos = () => window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || [];

// Une écriture de la partie, lue et écrite d'un coup. `fn(data)` rend { maj } ou { refus }.
async function modifier(fn) {
    if (!idPartie()) return "Pas de partie.";
    try {
        return await runTransaction(db, async (tx) => {
            const s = await tx.get(refPartie());
            const r = fn(s.exists() ? s.data() : {}) || {};
            if (r.refus) return r.refus;
            if (r.maj) tx.update(refPartie(), r.maj);
            return "";
        });
    } catch (e) { console.error("[Expédition] :", e); return "La base n'a pas répondu."; }
}
// Les personnages que ce joueur peut jouer : les siens (« d'abord ses propres personnages »).
export const jouables = (joueur = moi()) => CP.personnagesDuJoueur(joueur, persos()).map(h => h.idPersonnage);

// (v490) INCARNER UN PERSONNAGE DU CAMP : sa fiche d'aventurier (Personnages, le même identifiant que sa fiche de PNJ),
// créée la première fois depuis sa fiche de PNJ, et passée au joueur qui le prend (« pas exclusif » : le dernier qui
// le joue le commande). Ses compétences : la Forge, ouverte à tous les joueurs pour lui (grimoire_fiches.js).
export async function incarner(id) {
    const c = camp(), p = idPartie(), j = moi();
    if (!p || !c) return "Le clan n'a pas de camp.";
    const ref = doc(db, "Personnages", id);
    let caracs = null;
    try {
        const s = await getDoc(ref);
        if (s.exists()) {
            const refus = CP.peutIncarner(c, id, null) || (s.data().Statut === "Mort" ? "Ce personnage est mort." : "");
            if (refus) return refus;
            if (s.data().ID_Joueur !== j) await updateDoc(ref, { ID_Joueur: j });
        } else {
            const sf = await getDoc(doc(db, "Monde_PNJ", id));
            const f = sf.exists() ? sf.data() : null;
            if (!f) return "Ce personnage est introuvable.";
            const refus = CP.peutIncarner(c, id, f);
            if (refus) return refus;
            caracs = f.Caracs || CP.caracsDeRecrue([]);
            const lot = writeBatch(db);
            lot.set(ref, CP.ficheIncarnee(id, f, { partie: p, joueur: j, caracs, maintenant: Date.now() }));
            lot.set(doc(db, "Caracteristiques", id), caracs);
            if (!f.Caracs) lot.set(doc(db, "Monde_PNJ", id), { Caracs: caracs }, { merge: true });
            await lot.commit();
            console.log(`⛺ [Expédition] ${f.Nom_PNJ || id} reçoit sa fiche d'aventurier.`);
        }
        // La liste de la partie le sait tout de suite (le héros actif bascule sans attendre l'écoute de la base).
        const liste = window.PERSOS_JOUEURS_PARTIE || (window.PERSOS_JOUEURS_PARTIE = []);
        const h = liste.find(x => x && x.idPersonnage === id);
        if (h) h.idJoueur = j;
        else if (typeof window.persoDocVersFront === "function") { const d = (await getDoc(ref)).data(); if (d) liste.push(window.persoDocVersFront(id, d)); }
        if (caracs && window.CARACS_PARTIE) window.CARACS_PARTIE[id] = caracs;
        return "";
    } catch (e) { console.error("[Expédition] Incarner :", e); return "La base n'a pas répondu."; }
}

export const monter = () => modifier((d) => {
    if (!d.Camp) return { refus: "Le clan n'a pas de camp." };
    if (d.Expedition && (d.Expedition.Montee || d.Expedition.En_Cours)) return { refus: "Une expédition est déjà montée." };
    return { maj: { Expedition: CP.expeditionVide(d.Camp.Prochaine_Expedition) } };
});
export const annuler = () => modifier((d) => {
    if (!d.Expedition) return { refus: "Aucune expédition n'est montée." };
    if (d.Expedition.En_Cours) return { refus: "L'expédition est partie : elle se termine en revenant au camp." };
    return { maj: { Expedition: deleteField() } };
});
// (v524) Nico : « on ne peut jouer en RP que son héros principal. Quand un joueur est connecté, son héros principal se
// met automatiquement à sa place. Un joueur seul connecté doit remplir les trois places : le petit + y met un PNJ de son
// camp ; au plus 3 PNJ dans l'expédition (hors narrateur) ». Le héros d'un compagnon absent ne se prend plus (v505).
const principalDe = (j = moi()) => CP.herosPrincipal(j, persos(), partie().Heros_Principaux || {}) || "";   // (son identifiant)
// Seul connecté ? Lu toutes les 10 s (camp.js, joueursConnectes), pour que le départ (synchrone) le sache.
let seul = false, connectes = 1;
async function relireSeul() {
    try { const c = window.CAMP && window.CAMP.joueursConnectes ? await window.CAMP.joueursConnectes() : null; if (c) { connectes = Math.max(1, [...c].filter(Boolean).length); seul = connectes <= 1; } } catch (e) {}
    return seul;
}
export const estSeul = () => seul;
// (v536) Nico : « je suis connecté avec mon frère, il reste un slot de dispo dans l'expédition, pourtant je ne peux pas
// rajouter de PNJ dans le troisième ». Un PNJ du camp peut prendre une place dès qu'il manque des joueurs connectés pour
// les remplir (pas seulement un joueur seul), en laissant une place à chaque joueur connecté. (Seul connecté, les trois
// places doivent être remplies avant de partir : refusDepart.)
export function placePourUnPnj(e = expedition()) {
    const places = CP.PLACES_EXPEDITION;
    if (connectes >= places) return false;
    const pnjEnPlace = ((e && e.Emplacements) || []).filter(x => x && x.Pnj).length;
    return pnjEnPlace < places - connectes;
}
export async function relirePlacePnj() { await relireSeul(); return placePourUnPnj(); }
setInterval(() => { if (!document.hidden && idPartie()) { relireSeul(); libererLesAbsents().catch(() => {}); } }, 10000);   // (v560) un joueur parti, sa place se libère sans attendre une écriture
// Les PNJ du camp qu'un joueur seul peut mettre à une place (libres, vivants, pas déjà partis).
export function pnjsPourUnePlace() {
    const e = expedition() || {}, c = camp();
    const morts = new Set(persos().filter(h => h && h.statut === "Mort").map(h => h.idPersonnage));
    return CP.personnagesLibres(c).filter(id => !morts.has(id) && !(e.Emplacements || []).some(x => x && x.Perso === id) && !(e.Suiveurs || []).includes(id));
}
export async function prendrePlace(i, perso) {
    const j = moi(), principal = principalDe(j);
    // Un PNJ du camp : un joueur seul ; sa fiche d'aventurier passe à ce joueur (il le joue, en combat aussi).
    if (perso !== principal) {
        await relireSeul();
        const r = CP.peutPlacerPnj(expedition(), camp(), i, perso, placePourUnPnj()) || await incarner(perso);
        if (r) return r;
        return modifier((d) => {
            const r2 = CP.peutPlacerPnj(d.Expedition, d.Camp, i, perso, placePourUnPnj(d.Expedition));
            if (r2) return { refus: r2 };
            const pl = (d.Expedition.Emplacements || [null, null, null]).slice(0, CP.PLACES_EXPEDITION);
            while (pl.length < CP.PLACES_EXPEDITION) pl.push(null);
            pl[i] = { Perso: perso, Joueur: j, Pnj: true, Nom_Joueur: (window.COMPTE_JOUEUR && window.COMPTE_JOUEUR.nom) || "" };
            return { maj: { "Expedition.Emplacements": pl, ...CP.sansRolePourExpedition(d.Camp, perso) } };
        });
    }
    return modifier((d) => {
        const r = CP.peutPrendrePlace(d.Expedition, i, perso, j, [principal]);
        if (r) return { refus: r };
        const pl = (d.Expedition.Emplacements || [null, null, null]).slice(0, CP.PLACES_EXPEDITION);
        while (pl.length < CP.PLACES_EXPEDITION) pl.push(null);
        pl[i] = { Perso: perso, Joueur: j, Nom_Joueur: (window.COMPTE_JOUEUR && window.COMPTE_JOUEUR.nom) || "" };
        return { maj: { "Expedition.Emplacements": pl, ...CP.sansRolePourExpedition(d.Camp, perso) } };
    });
}
// Le héros principal du joueur connecté prend sa place tout seul (une tentative toutes les 5 s au plus).
let autoTente = 0;
export async function placerSonHeros() {
    const e = expedition(), j = moi(), principal = principalDe(j);
    const i = CP.placeAutoDuHeros(e, j, principal);
    if (i < 0 || Date.now() - autoTente < 5000) return "";
    autoTente = Date.now();
    return prendrePlace(i, principal);
}
// (v560) Nico : « dans expédition, elle n'a pas quitté le camp, j'ai les trois personnages des joueurs dans leurs slots
// pourtant je suis le seul connecté. N'étant pas partie, l'expédition n'est pas montée, les personnages ne devraient pas
// rester dans leurs slots. Par contre une fois quitté le camp avec les joueurs, même s'ils sont déco leurs personnages
// restent et on ne peut plus modifier la page d'expédition. » Avant le départ, la place d'un joueur qui n'est plus
// connecté (son héros, ou un PNJ qu'il y avait mis) se libère ; partie, l'expédition ne change plus (En_Cours).
// Rend les places sans les absents, ou null quand il n'y a rien à libérer.
export function placesSansAbsents(exp, connectes) {
    if (!exp || !exp.Montee || exp.En_Cours || !connectes) return null;
    let change = false;
    const pl = (exp.Emplacements || []).map(x => { if (x && x.Joueur && !connectes.has(x.Joueur)) { change = true; return null; } return x || null; });
    return change ? pl : null;
}
let absentsTente = 0;
export async function libererLesAbsents() {
    const e = expedition();
    if (!e || !e.Montee || e.En_Cours || !window.CAMP || typeof window.CAMP.joueursConnectes !== "function" || Date.now() - absentsTente < 10000) return "";
    const connectesIci = await window.CAMP.joueursConnectes();
    if (!placesSansAbsents(e, connectesIci)) return "";
    absentsTente = Date.now();
    return modifier((d) => {
        const pl = placesSansAbsents(d.Expedition, connectesIci);
        return pl ? { maj: { "Expedition.Emplacements": pl } } : { refus: "Personne à libérer." };
    });
}
// Laisser une place : celle d'un PNJ qu'on y a mis (son héros principal part d'office).
export const quitterPlace = (i) => modifier((d) => {
    const e = d.Expedition;
    if (!e || e.En_Cours) return { refus: e ? "L'expédition est déjà partie." : "Aucune expédition n'est montée." };
    const pl = (e.Emplacements || []).slice();
    if (!pl[i]) return { refus: "Cette place est libre." };
    if (!pl[i].Pnj) return { refus: "Le héros principal d'un joueur connecté part d'office." };
    if (pl[i].Joueur !== moi()) return { refus: "Ce n'est pas toi qui l'y as mis." };
    pl[i] = null;
    return { maj: { "Expedition.Emplacements": pl } };
});
export const emmener = (id) => modifier((d) => {
    const r = CP.peutEmmener(d.Expedition, d.Camp, id);
    return r ? { refus: r } : { maj: { "Expedition.Suiveurs": [...(d.Expedition.Suiveurs || []), id], ...CP.sansRolePourExpedition(d.Camp, id) } };
});
export const laisser = (id) => modifier((d) => {
    const e = d.Expedition;
    if (!e || e.En_Cours) return { refus: e ? "L'expédition est déjà partie." : "Aucune expédition n'est montée." };
    return { maj: { "Expedition.Suiveurs": (e.Suiveurs || []).filter(x => x !== id) } };
});
// (v538) LE CHARIOT : Nico : « sur la page expédition, à droite, la possibilité de prendre un chariot pour transporter
// les ressources (ou une partie) du camp, pour ensuite pouvoir aller les vendre ». Chargé avant le départ (jamais plus
// que le camp n'en a) ; retiré du camp au départ (camp_pur.js, departExpedition).
export const charger = (n) => modifier((d) => {
    const e = d.Expedition;
    if (!e || !e.Montee) return { refus: "Aucune expédition n'est montée." };
    if (e.En_Cours) return { refus: "L'expédition est déjà partie avec son chariot." };
    const max = Math.max(0, Math.floor(Number((d.Camp || {}).Provisions) || 0));
    return { maj: { "Expedition.Chariot": Math.max(0, Math.min(max, Math.floor(Number(n) || 0))) } };
});
// LA VENTE RACONTÉE : après chaque réponse du Narrateur (ia_master.js), si l'expédition a un chariot et que la scène
// parle de vendre, l'IA dit si une vente a été conclue ; le chariot s'allège, la caisse du camp s'emplit. Une seule
// fois par message du Narrateur.
export async function detecterVente(texteMJ, texteJoueurs, idMessage) {
    const e = expedition(), n = Math.floor(Number(e && e.Chariot) || 0);
    if (!e || !e.En_Cours || n <= 0 || !CP.PEUT_ETRE_VENTE.test(`${texteMJ || ""} ${texteJoueurs || ""}`)) return null;
    if (typeof window.fetchMistral !== "function" || !window.cleMistral || !window.cleMistral("missions")) return null;
    const corps = JSON.stringify({ contents: [{ role: "user", parts: [{ text: CP.promptVenteChariot(texteMJ, texteJoueurs, n) }] }], generationConfig: { temperature: 0.1, responseMimeType: "application/json" } });
    let v = null;
    try { const rep = await window.fetchMistral("missions", corps); const j = await rep.json(); v = CP.lireVente(JSON.parse(j.candidates[0].content.parts[0].text), n); }
    catch (err) { console.warn("[Chariot] La vente :", err); return null; }
    if (!v) return null;
    const refus = await modifier((d) => {
        const x = d.Expedition, c = d.Camp;
        if (!x || !x.En_Cours || !c || (idMessage && (x.Ventes_Vues || []).includes(idMessage))) return { refus: "déjà" };
        const q = Math.min(v.quantite, Math.floor(Number(x.Chariot) || 0));
        if (!q) return { refus: "vide" };
        const gain = q === v.quantite ? v.drachmes : Math.round(v.drachmes * q / v.quantite);
        return { maj: { "Expedition.Chariot": (Number(x.Chariot) || 0) - q, "Expedition.Chariot_Vendu": (Number(x.Chariot_Vendu) || 0) + q,
                        "Expedition.Chariot_Gain": (Number(x.Chariot_Gain) || 0) + gain, "Camp.Caisse": (Number(c.Caisse) || 0) + gain,
                        "Expedition.Ventes_Vues": [...(x.Ventes_Vues || []), idMessage || String(Date.now())].slice(-30) } };
    });
    if (refus) return null;
    console.log(`💰 [Chariot] ${v.quantite} ressource(s) vendue(s) pour ${v.drachmes} drachmes (caisse du camp).`);
    return v;
}
// (v538) LA DÉFAITE : la part du chariot perdue (combat_rp.js) : l'algorithme (les adversaires encore debout) et la
// gravité lue par l'IA. Rend { perte, reste }.
export const perdreDuChariot = (perte) => modifier((d) => {
    const x = d.Expedition;
    if (!x || !x.En_Cours) return { refus: "Pas d'expédition en route." };
    const p = Math.max(0, Math.min(Math.floor(Number(perte) || 0), Math.floor(Number(x.Chariot) || 0)));
    if (!p) return { refus: "Rien à perdre." };
    return { maj: { "Expedition.Chariot": (Number(x.Chariot) || 0) - p, "Expedition.Chariot_Perdu": (Number(x.Chariot_Perdu) || 0) + p } };
});
// Partir du camp sans expédition montée : refusé (voyage_groupe.js, proposerVoyageGroupe).
export function refusDepart() {
    const c = camp();
    if (!c) return "";
    return CP.refusDepartDuCamp({ ...partie(), Camp: c, Position_Groupe: position() }, RAYON, { seul });
}

// ---------------------------------------------------------------------
//  LA VEILLE : le départ, le retour
// ---------------------------------------------------------------------
async function lireDateJeu() {
    try { const s = await getDoc(doc(db, "Date_En_Jeu", "actuelle")); const d = s.exists() ? s.data() : {}; return d.Jour ? `Jour ${d.Jour} de l'an ${d.Annee || "?"}` : ""; }
    catch (e) { return ""; }
}
async function caracsDesMembres() {
    const infos = window.CAMP && window.CAMP.infosMembres ? await window.CAMP.infosMembres() : {};
    return (id) => (infos[id] || {}).caracs || (window.CARACS_PARTIE || {})[id] || {};
}
let occupe = false;
export async function veiller() {
    const c = camp(), d = partie(), e = d.Expedition;
    if (occupe || !idPartie() || !c || !e) return null;
    if (e.Montee && !e.En_Cours) { libererLesAbsents().catch(() => {}); placerSonHeros().catch(() => {}); }   // (v524) son héros principal à sa place ; (v560) les absents libèrent la leur
    // (v530) Le caractère des compagnons des places, lu d'avance pour le contexte du Narrateur (contexteExpeditionMJ).
    if (window.SOCIAL && typeof window.SOCIAL.caractereConnu === "function") (e.Emplacements || []).forEach(x => { if (x && x.Pnj) window.SOCIAL.caractereConnu(x.Perso); });
    const v = d.Voyage_Groupe, enRoute = !!(v && v.Etat && v.Etat !== "vote");
    const surLeCamp = CP.pionSurLeCamp(c, position(), RAYON);
    if (e.Montee && !e.En_Cours && (enRoute || !surLeCamp)) return partir();
    // (v512) Nico : « quand on s'est déplacé sur la map, ça nous a fait un retour au camp au lieu de nous mettre sur la page
    // du récit ». Une position sans coordonnées (le groupe en attente, un lieu sans place, un instant pendant l'arrivée)
    // comptait comme « sur le camp » (pionSurLeCamp) : l'expédition rentrait. Le retour veut une vraie place, sur le camp.
    const ici = position();
    const placeConnue = !!ici && !ici.Attente && Number.isFinite(Number(ici.x)) && Number.isFinite(Number(ici.y)) && ici.x !== null && ici.y !== null;
    // Ni pendant un combat du récit, ni juste après (un héros mort, le récit qui reprend) : l'expédition continue.
    const combat = typeof window.combatRPActif === "function" && window.combatRPActif(d);
    const finRecente = !!(d.Fin_Combat && d.ID_Rencontre && d.Fin_Combat.idRencontre === d.ID_Rencontre);
    if (e.En_Cours && !(v && v.Etat) && placeConnue && surLeCamp && !combat && !finRecente) return revenir();
    return null;
}
async function partir() {
    occupe = true;
    try {
        const caracsDe = await caracsDesMembres(), dateJeu = await lireDateJeu();
        const r = await runTransaction(db, async (tx) => {
            const s = await tx.get(refPartie());
            const m = CP.departExpedition(s.exists() ? s.data() : {}, { caracsDe, maintenant: Date.now(), dateJeu });
            if (!m) return null;
            tx.update(refPartie(), { Camp: m.Camp, Expedition: m.Expedition });
            return m.Expedition;
        });
        if (r) console.log(`🧭 [Expédition] L'expédition ${r.Numero} quitte le camp : ${r.Membres.length} membres.`);
        return r ? { depart: r } : null;
    } catch (e) { console.error("[Expédition] Le départ :", e); return null; }
    finally { occupe = false; }
}
// Le raccourci DEV saute la marche. La clôture, le rangement du récit et le
// rapport de l'intendant restent ceux du retour normal, une fois pour le groupe.
export async function forcerRetourCampDev() {
    if (!window.CAMP?.estDev?.() || !idPartie()) return { refus: "Mode DEV requis." };
    if (occupe) return { refus: "Une opération est déjà en cours." };
    const numero = expedition()?.Numero;
    if (!expedition()?.En_Cours) return { refus: "Aucune expédition en cours." };
    return revenir({ numero });
}

async function revenir(force = null) {
    occupe = true;
    try {
        const ref = refPartie(), id = idPartie();
        const dateJeu = await lireDateJeu();
        const r = await runTransaction(db, async (tx) => {
            const s = await tx.get(ref);
            const d = s.exists() ? s.data() : {};
            const maj = {};
            if (force) {
                if (!window.CAMP?.estDev?.() || id !== idPartie() || !d.Expedition?.En_Cours || d.Expedition.Numero !== force.numero)
                    return { refus: "Cette expédition n’est plus en cours." };
                if (window.combatRPActif?.(d)) return { refus: "Termine d’abord le combat." };
                if (d.IA_En_Cours) return { refus: "Le narrateur est en train d’écrire." };
                const p = d.Camp?.Position;
                if (!p || !(Number(p.Region) > 0) || !Number.isFinite(p.x) || !Number.isFinite(p.y) || d.Camp.Deplacement?.En_Cours)
                    return { refus: "Le camp n’est pas installé." };
                Object.assign(maj, {
                    Position_Groupe: { Region: Number(p.Region), x: p.x, y: p.y },
                    Lieu_Actuel: "", Situation: "Dans la nature", Voyage_Groupe: deleteField(),
                    Voyage_A_Reprendre: deleteField(), Discussion_Route: deleteField(),
                    Voyage_Termine: { Id: d.Voyage_Groupe?.Id || "retour-" + crypto.randomUUID(), Le: Date.now() },
                    Depart_Recit: deleteField(), Depart_Refuse: deleteField(), Appel_Narrateur: {}
                });
            }
            const m = CP.retourExpedition(d, { maintenant: Date.now(), dateJeu });
            if (!m) return null;
            tx.update(ref, { ...maj, Camp: m.Camp, Expedition: deleteField() });
            return m.resume;
        });
        if (r?.refus) return r;
        if (!r) return null;
        console.log(`⛺ [Expédition] L'expédition ${r.Numero} rentre au camp après ${r.Jours} jour(s).`);
        // Ce poste-ci a clos l'expédition : son récit se range dans le livre (« Expédition N »).
        const archive = typeof window.nettoyerChatVoyage === "function"
            ? Promise.resolve(window.nettoyerChatVoyage({ expedition: r.Numero, cimetiere: true })).catch(e => console.error("[Expédition] L'archive du récit :", e))
            : Promise.resolve();
        // Le retour au camp (retour_camp.js) attend que le récit soit rangé : le rapport de l'intendant ouvre la page suivante.
        try { window.dispatchEvent(new CustomEvent("ivalis-retour-expedition", { detail: { ...r, archive } })); } catch (e) {}
        return { retour: r };
    } catch (e) { console.error("[Expédition] Le retour :", e); return null; }
    finally { occupe = false; }
}

// (v502) LE RETOUR, CHEZ CHAQUE JOUEUR. Nico : « quoi qu'il arrive, il faut montrer le rapport de l'intendant en notre
// absence dans le RP avant ; une fois qu'on va au camp, alors le conseil extraordinaire se met » ; « quand une expédition
// revient au camp, ça ouvre tout seul la fenêtre du camp ». Le récit de l'expédition est rangé, le rapport ouvre le
// chapitre suivant ; le temps de le lire, puis le camp s'ouvre (le conseil extraordinaire attend le camp, conseil.js).
export const LECTURE_RAPPORT = { parSigne: 55, min: 9000, max: 28000, sansRapport: 4000, attenteMax: 120000 };
export const delaiLecture = (texte) => Math.max(LECTURE_RAPPORT.min, Math.min(LECTURE_RAPPORT.max, LECTURE_RAPPORT.parSigne * String(texte || "").length));
let etaitEnCours = null, retour = null;
function ouvrirLeCampApresLeRetour() {
    if (!retour || retour.ouvert) return;
    retour.ouvert = true; clearTimeout(retour.minuteur);
    if (window.CAMP_SCENE && window.CAMP_SCENE.ouvert && !window.CAMP_SCENE.ouvert()) Promise.resolve(window.CAMP_SCENE.ouvrir()).catch(() => {});
}
export function suivreRetour(data) {
    const e = data && data.Expedition, c = data && data.Camp, enCours = !!(e && e.En_Cours);
    if (etaitEnCours === true && !enCours && c && c.Dernier_Retour) {
        const r = c.Dernier_Retour, partis = new Set(r.Membres || []);
        const restes = Object.keys(c.Membres || {}).filter(id => !partis.has(id) && !CP.estThemes(id, c.Membres[id]));
        retour = { numero: Number(r.Numero) || 0, le: Date.now(), ouvert: false, minuteur: null };
        // Personne au camp : pas de rapport, le camp s'ouvre une fois le récit rangé ; sinon, au plus tard après attenteMax.
        retour.minuteur = setTimeout(ouvrirLeCampApresLeRetour, restes.length ? LECTURE_RAPPORT.attenteMax : LECTURE_RAPPORT.sansRapport);
    }
    etaitEnCours = enCours;
    if (!retour || retour.ouvert || retour.lu || !c) return;
    const rap = c.Dernier_Rapport;
    if (rap && Number(rap.Expedition) === retour.numero) {
        retour.lu = true; clearTimeout(retour.minuteur);
        retour.minuteur = setTimeout(ouvrirLeCampApresLeRetour, delaiLecture(rap.Texte));
    }
}
export const retourEnCours = () => (retour && !retour.ouvert ? { ...retour } : null);
// (v502) Nico : « parti en expédition seul, le RP me comptait comme si mes deux frères et leurs personnages étaient là ».
// Pendant une expédition, le récit ne compte que ses membres : les autres héros sont restés au camp.
export function herosEnJeu(liste) {
    const e = expedition();
    if (!e || !e.En_Cours || !camp() || !Array.isArray(liste)) return liste;
    const m = new Set(e.Membres || []), l = liste.filter(h => h && m.has(h.idPersonnage));
    return l.length ? l : liste;
}
window.herosEnJeu = herosEnJeu;
// (v525) Nico : « en combat, le joueur qui a placé le ou les PNJ dans les places principales les joue tous ; et pour les PNJ
// suiveurs, au début d'un combat un joueur peut décider de jouer soit son personnage, soit un des suiveurs ». Pendant un
// combat du récit d'une expédition : les PNJ des places (leur fiche d'aventurier, commandée par qui les y a mis), et pour
// chaque joueur qui l'a choisi (Combat_RP.Choix_Suiveurs), le suiveur à la place de son héros. `tous` : les fiches de la partie.
export function combattantsDuRecit(joueurs, tous, d = partie()) {
    const e = d && d.Expedition, crp = d && d.Combat_RP;
    if (!e || !e.En_Cours || !crp || !["preparation", "en_cours", "narration"].includes(crp.Etat) || !Array.isArray(joueurs)) return joueurs;
    let liste = joueurs.slice();
    const ajouter = (id, joueur) => {
        const h = (tous || []).find(x => x && x.idPersonnage === id);
        if (!h || h.statut === "Mort") return;
        liste = liste.filter(x => x.idPersonnage !== id);
        liste.push({ ...h, actif: true, idJoueur: joueur || h.idJoueur });
    };
    (e.Emplacements || []).filter(x => x && x.Pnj).forEach(x => ajouter(x.Perso, x.Joueur));
    const choix = crp.Choix_Suiveurs || {};
    Object.keys(choix).forEach(j => {
        const id = choix[j];
        if (!id || !(e.Suiveurs || []).includes(id)) return;
        liste = liste.filter(x => !(x.idJoueur === j && !x.librePourTous));
        ajouter(id, j);
    });
    return liste;
}
window.combattantsDuRecit = combattantsDuRecit;
// (v530) Un compagnon du clan à une place de l'expédition en cours (il agit dans le récit comme un héros, même « au repos »).
export function estPnjDePlace(id, d = partie()) {
    const e = d && d.Expedition;
    return !!(id && e && e.En_Cours && (e.Emplacements || []).some(x => x && x.Pnj && x.Perso === id) && (e.Membres || []).includes(id));
}
export function contexteExpeditionMJ() {
    const e = expedition(), c = camp();
    if (!e || !e.En_Cours || !c) return "";
    const nom = (id) => { const h = persos().find(x => x && x.idPersonnage === id); return h ? [h.prenom, h.nom].filter(Boolean).join(" ").trim() : ((window.CAMP && window.CAMP.nomConnu && window.CAMP.nomConnu(id)) || ((c.Membres || {})[id] || {}).Nom || ""); };
    const membres = (e.Membres || []).map(nom).filter(Boolean);
    const restes = [...new Set([...Object.keys(c.Membres || {}), ...persos().filter(h => h && h.actif !== false && !h.estMonstre).map(h => h.idPersonnage)])]
        .filter(id => !(e.Membres || []).includes(id) && !CP.estThemes(id, (c.Membres || {})[id])).map(nom).filter(Boolean);
    // (v505) Nico : « le narrateur doit absolument s'appuyer sur les membres de l'expédition, à savoir les personnages et
    // les suiveurs, comme s'il était en groupe dans le RP ». Qui ils sont, et la consigne de les faire vivre.
    const info = (id) => (window.CAMP && window.CAMP.infoConnue && window.CAMP.infoConnue(id)) || {};
    const role = (id) => {
        const h = persos().find(x => x && x.idPersonnage === id);
        if (CP.estThemes(id, (c.Membres || {})[id])) return "le narrateur, qui écrit l'histoire";
        // (v510) son caractère et sa psychologie, donnés par son joueur : le narrateur sait le faire réagir s'il est absent.
        const psy = h && window.SOCIAL && typeof window.SOCIAL.psychologieDuHeros === "function" ? window.SOCIAL.psychologieDuHeros(h) : "";
        if (h && !h.librePourTous) return `héros${h.classe ? `, ${h.classe}` : ""}${h.genre ? `, ${typeof window.estGenreFeminin === "function" && window.estGenreFeminin(h.genre) ? "une femme" : "un homme"}` : ""}${psy ? ` — ${psy}` : ""}`;
        const i = info(id), f = i.fiche || {};
        // (v530) Nico : « un PNJ du camp qui prend l'une des trois places d'un joueur absent doit pouvoir interagir dans le
        // RP quand le narrateur et les joueurs parlent (en filant tout ce qu'il faut pour jouer correctement ses
        // compagnons) ». Le compagnon d'une place : qui le joue, son métier, son peuple, sa classe, son niveau, son allure,
        // sa façon de parler et son caractère.
        const place = (e.Emplacements || []).find(x => x && x.Pnj && x.Perso === id);
        if (place) {
            const ame = window.SOCIAL && typeof window.SOCIAL.caractereConnu === "function" ? window.SOCIAL.caractereConnu(id) : "";
            const traits = [i.occupation || f.Occupation, f.Race, (i.classe || (h && h.classe) || f.Classe) ? `${i.classe || (h && h.classe) || f.Classe} niveau ${i.niveau || (h && h.niveau) || f.Niveau || 1}` : ""].filter(Boolean).join(", ");
            const allure = String(f.Description_Physique || "").replace(/\s+/g, " ").trim().slice(0, 220);
            return `compagnon du clan à une place de l'expédition, placé par ${place.Nom_Joueur || "un joueur"} (personne ne le joue : c'est toi qui le fais vivre)${traits ? ` — ${traits}` : ""}${allure ? ` — allure : ${allure}` : ""}${f.Style_De_Parole ? ` — parle : ${f.Style_De_Parole}` : ""}${ame ? ` — caractère : ${ame}` : ""}`;
        }
        return `${(e.Suiveurs || []).includes(id) ? "suiveur" : "personnage du camp"}${[i.occupation || f.Occupation, f.Race].filter(Boolean).length ? `, ${[i.occupation || f.Occupation, f.Race].filter(Boolean).join(", ")}` : ""}`;
    };
    const groupe = (e.Membres || []).map(id => { const n = nom(id); return n ? `- ${n} (${role(id)})` : ""; }).filter(Boolean).join("\n");
    const avecPlaces = (e.Emplacements || []).some(x => x && x.Pnj && (e.Membres || []).includes(x.Perso));
    // (v532) Personne ne les joue dans le récit : ils vivent par le Narrateur, et répondent quand les joueurs leur parlent.
    const consignePlaces = avecPlaces ? `\nLES COMPAGNONS DES PLACES (les PNJ du clan qui tiennent la place d'un joueur absent) sont des membres à part entière, au même rang que les héros, mais AUCUN JOUEUR NE LES JOUE : c'est toi qui les fais vivre. À chaque réponse, fais-les parler ou agir au moins une fois, avec leur caractère et leur façon de parler, de leur propre initiative ; quand un héros s'adresse à eux, ils répondent et réagissent.` : "";
    const chariot = CP.contexteChariotMJ(e);
    return `--- L'EXPÉDITION ${Number(e.Numero) || ""} ---\n${chariot ? chariot + "\n" : ""}SEULS font partie de l'expédition : ${membres.join(", ") || "personne"}.\nLE GROUPE DE L'EXPÉDITION (ils sont TOUS là, ensemble : appuie-toi sur eux dans chaque scène, fais-les parler, agir et réagir comme un vrai groupe, les suiveurs aussi ; un héros dont le joueur est absent suit le groupe et réagit, sans rien décider d'important) :\n${groupe}${consignePlaces}${restes.length ? `\nRestés au camp (ILS NE SONT PAS LÀ : ne les fais ni parler, ni agir, ni apparaître) : ${restes.join(", ")}.` : ""}`;
}
// LE BONUS AUX TESTS DES SUIVEURS (Constitution, Intelligence, Sagesse, Charisme) : un atout de plus pour les héros
// de l'expédition en cours (app.js, atoutRace).
window.atoutExpedition = function (perso) {
    const e = expedition();
    if (!e || !e.En_Cours || !perso || !(e.Membres || []).includes(perso.idPersonnage)) return {};
    const t = ((e.Bonus || {}).tests) || {};
    return Object.keys(t).length ? { testsCarac: { ...t } } : {};
};

// ---------------------------------------------------------------------
//  LE MODE ARÈNE (test) : chacun choisit son combattant de l'arène
// ---------------------------------------------------------------------
export const choixArene = () => partie().Arene_Choix || null;
export async function areneActive(actif) {
    if (!idPartie()) return "Pas de partie.";
    try { await updateDoc(refPartie(), { "Arene_Choix.Actif": !!actif }); return ""; } catch (e) { return "La base n'a pas répondu."; }
}
// (v491) Un seul joueur choisit les trois combattants, parmi tous les personnages de la partie.
export async function choisirPourArene(perso, coche = true) {
    if (!idPartie()) return "Pas de partie.";
    if (perso && !CP.persosArene(persos()).some(h => h.idPersonnage === perso)) return "Ce personnage ne peut pas combattre.";
    // Lu et écrit d'un coup : deux cases cochées vite ne s'écrasent pas.
    return modifier((d) => {
        const actuels = ((d.Arene_Choix || {}).Combattants) || [];
        if (coche && perso && !actuels.includes(perso) && actuels.length >= CP.MAX_COMBATTANTS_ARENE) return { refus: "Trois combattants au plus." };
        const l = perso ? CP.choisirCombattantArene(actuels, perso, coche) : [];
        return { maj: { "Arene_Choix.Combattants": l, "Arene_Choix.Par": moi(), "Arene_Choix.Choix": deleteField() } };
    });
}

window.EXPEDITION = { forcerRetourCampDev, placesSansAbsents, libererLesAbsents, charger, detecterVente, perdreDuChariot, estPnjDePlace, estSeul, relireSeul, placePourUnPnj, relirePlacePnj, pnjsPourUnePlace, placerSonHeros, principalDe, suivreRetour, retourEnCours, delaiLecture, herosEnJeu, contexteExpeditionMJ, expedition, jouables, incarner, monter, annuler, prendrePlace, quitterPlace, emmener, laisser, refusDepart, veiller,
                      choixArene, areneActive, choisirPourArene, regles: CP };
