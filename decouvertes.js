// =========================================================================
//  IVALIS — LE REGISTRE DES LIEUX CONNUS DU GROUPE (v563)
// =========================================================================
//  Le cahier « IVALIS — Exploration RP » (§ 06, le brouillard de connaissance) : séparer ce qui existe dans le monde
//  (Monde_Lieux), ce que sait le narrateur et ce que le groupe a appris. Un document par lieu connu et par partie :
//    Systeme_Parties/{p}/Decouvertes/{idLieu} = { ID_Lieu, Region, Etat "mentionne"|"localise"|"visite", Nom_Connu,
//      Alias, Indices [{ Source, Texte, Fiabilite, Le }], Description_Connue, Type_Connu, Position (dès « localisé »),
//      Batiments_Connus [{ Id, Nom }], Premiere_Decouverte, Derniere_Visite, Sources, Fusionne_Vers, Version }.
//  Une rumeur qui ne correspond à aucun lieu du monde a son propre identifiant (R_…) ; le jour où le lieu est trouvé, elle
//  est fusionnée dans la fiche du vrai lieu (Fusionne_Vers), sans rien perdre.
//  Les états ne reculent jamais (exploration_pur.js, fusionnerDecouverte). Le registre ne montre jamais Accroche_MJ,
//  Graine_POI, les secrets ni une position inconnue (grimoire_lieux.js ne lit que ce document et les champs publics).
//  · amorcé une fois par partie avec ce que le groupe a vraiment vu : le lieu actuel, les lieux nés de ses voyages
//    (Decouvert_Par), le lieu de la mission en cours (localisé) ;
//  · chaque arrivée dans un lieu le rend « visité » ; (v564) ses bâtiments s'y ajoutent quand le groupe y entre en RP ;
//  · une notification discrète à chaque nouveauté (« Nouvelle connaissance », « Lieu localisé », « Lieu visité ») ;
//  · les repères de l'éclaireur du camp deviennent de vrais lieux, « localisés » (resoudreReperes).
// =========================================================================
import { CITES, installerCites, decouverteCite } from "./cites_monde.js?v=3";
import { db } from "./firebase-config.js?v=2";
import { doc, collection, onSnapshot, runTransaction, getDocs, getDoc, updateDoc, query, where } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import * as EX from "./exploration_pur.js?v=1";

const PARTIES = "Systeme_Parties";
const idPartie = () => window.ID_PARTIE_COURANTE || "";
const refEntree = (p, id) => doc(db, PARTIES, p, "Decouvertes", id);
const colEntrees = (p) => collection(db, PARTIES, p, "Decouvertes");
const lieuxDuMonde = () => window.VILLAGES_REGIONAUX || {};
export const nomRegion = (n) => { const c = (window.CARTES_REGIONALES || {})[n]; return (c && c.nom) || (Number(n) > 0 ? `Région ${n}` : "Région inconnue"); };

// --- LE REGISTRE DE CE POSTE --------------------------------------------------
let registre = {};            // id → entrée
let partieVue = null, desabonner = null, premierChargement = true;
const vusIci = new Set();     // les notifications déjà montrées (id:etat)
function lireVus() { try { return new Set(JSON.parse(localStorage.getItem("ivalis_lieux_vus_" + idPartie()) || "[]")); } catch (e) { return new Set(); } }
function ecrireVus(s) { try { localStorage.setItem("ivalis_lieux_vus_" + idPartie(), JSON.stringify([...s].slice(-400))); } catch (e) {} }

export const entree = (id) => (id && registre[id] && !registre[id].Fusionne_Vers ? { id, ...registre[id] } : null);
export const liste = () => Object.entries(registre).filter(([, e]) => e && !e.Fusionne_Vers && EX.rangEtat(e.Etat)).map(([id, e]) => ({ id, ...e }));
export const connaissance = (id) => { const e = entree(id); return e ? e.Etat : ""; };
// Ce que l'IA des voyages et le narrateur peuvent savoir : les lieux connus, sans rien de caché.
export function lieuxConnus() {
    return liste().map(e => ({ id: e.id, nom: e.Nom_Connu || (lieuxDuMonde()[e.id] || {}).nom || e.id, alias: e.Alias || [], etat: e.Etat,
        region: Number(e.Region) || 0, regionNom: nomRegion(e.Region), position: e.Position || null, indices: (e.Indices || []).map(i => i.Texte) }));
}

// Poser le registre (l'écoute, ou un banc) : [{ id, data }].
export function appliquer(listeDocs) {
    const avant = registre;
    registre = {};
    (listeDocs || []).forEach(({ id, data }) => { if (id && data) registre[id] = data; });
    if (!premierChargement) signalerNouveautes(avant, registre);
    premierChargement = false;
    try { window.dispatchEvent(new CustomEvent("decouvertes-maj")); } catch (e) {}
}
function signalerNouveautes(avant, apres) {
    const vus = lireVus();
    Object.entries(apres).forEach(([id, e]) => {
        if (!e || e.Fusionne_Vers || !EX.rangEtat(e.Etat)) return;
        const a = avant[id];
        if (a && EX.rangEtat(a.Etat) >= EX.rangEtat(e.Etat)) return;
        const cle = `${id}:${e.Etat}`;
        if (vus.has(cle) || vusIci.has(cle)) return;
        vusIci.add(cle); vus.add(cle);
        notifier(id, e);
    });
    ecrireVus(vus);
}

// --- LES ÉCRITURES ------------------------------------------------------------
// Une connaissance de plus sur un lieu (en transaction : deux postes n'écrasent jamais l'un l'autre).
export async function noter(id, ajout) {
    const p = idPartie();
    if (!p || !id) return null;
    const maintenant = Date.now();
    let res = null;
    try {
        res = await runTransaction(db, async (tx) => {
            const s = await tx.get(refEntree(p, id));
            const a = s.exists() ? s.data() : null;
            const n = EX.fusionnerDecouverte(a, { ...ajout, ID_Lieu: ajout.ID_Lieu || (String(id).startsWith("R_") ? "" : id) }, maintenant);
            tx.set(refEntree(p, id), n);
            return { avant: a, apres: n };
        });
    } catch (e) { console.warn("[Lieux] Le registre :", e); return null; }
    if (res) {
        const avant = registre;
        registre = { ...registre, [id]: res.apres };
        signalerNouveautes(avant, registre);
        try { window.dispatchEvent(new CustomEvent("decouvertes-maj")); } catch (e) {}
    }
    return res;
}
// Ce que le monde dit d'un lieu (les champs publics seulement).
function publicDe(id) {
    const v = lieuxDuMonde()[id];
    if (!v) return null;
    return { nom: v.nom, region: Number(v.numero) || 0, position: { Region: Number(v.numero), x: Number(v.x), y: Number(v.y) }, description: v.description || "", type: v.type || "", image: v.image || "" };
}
// Un lieu cité dans le récit (une rumeur, une lettre, un PNJ qui en parle).
export async function mentionner(lieux, source = "recit") {
    const faits = [];
    for (const l of (lieux || []).slice(0, 4)) {
        const nom = String((l && l.nom) || "").trim();
        if (!nom || nom.length < 3) continue;
        const indice = String(l.indice || "").trim();
        const monde = Object.values(lieuxDuMonde()).map(v => ({ id: v.id, nom: v.nom }));
        const connus = liste().map(e => ({ id: e.id, nom: e.Nom_Connu, alias: e.Alias }));
        const trouve = EX.trouverParNom(nom, connus) || EX.trouverParNom(nom, monde);
        const id = trouve ? trouve.id : EX.idRumeur(nom);
        const pub = trouve ? publicDe(trouve.id) : null;
        const r = await noter(id, { Etat: "mentionne", Nom_Connu: nom, Region: Number(l.region) || (pub && pub.region) || 0,
            Indices: indice ? [{ Source: source, Texte: indice, Fiabilite: "incertaine", Le: Date.now() }] : [], Source: source });
        if (r) faits.push(id);
    }
    return faits;
}
// Le groupe sait où il est (un guide, l'éclaireur, une mission).
export async function localiser(id, o = {}) {
    const pub = publicDe(id);
    const pos = o.position || (pub && pub.position) || null;
    if (!pos) return null;
    return noter(id, { Etat: "localise", Nom_Connu: o.nom || (pub && pub.nom) || "", Nom_Sur: !!(o.nom || pub), Region: Number(pos.Region) || 0, Position: pos,
        Type_Connu: o.type || (pub && pub.type) || "", Description_Connue: o.description || "",
        Indices: o.indice ? [{ Source: o.source || "", Texte: o.indice, Fiabilite: "fiable", Le: Date.now() }] : [], Source: o.source || "" });
}
// Le groupe y est : la description observée. (v564) Nico : « les bâtiments se créent quand les joueurs vont dedans en
// RP » : l'arrivée ne note plus aucun bâtiment, ils rejoignent le registre un par un, quand on y entre (entrerBatiment).
export async function visiter(id, o = {}) {
    const pub = publicDe(id);
    if (!pub && !o.nom) return null;
    const r = await noter(id, { Etat: "visite", Nom_Connu: (pub && pub.nom) || o.nom, Nom_Sur: true, Region: (pub && pub.region) || Number(o.region) || 0,
        Position: (pub && pub.position) || o.position || null, Type_Connu: (pub && pub.type) || "", Description_Connue: (pub && pub.description) || "",
        Source: o.source || "visite" });
    illustrerSiBesoin(id);
    return r;
}
// (v564) Le groupe entre dans un bâtiment (MIA_Batiment, ia_master.js) : le lieu est visité, le bâtiment devient connu.
export async function entrerBatiment(idLieu, b) {
    if (!idLieu || !b || !b.Id) return null;
    const pub = publicDe(idLieu);
    return noter(idLieu, { Etat: "visite", Nom_Connu: (pub && pub.nom) || "", Nom_Sur: !!pub, Region: (pub && pub.region) || 0,
        Position: (pub && pub.position) || null, Batiments_Connus: [{ Id: b.Id, Nom: b.Nom || "Bâtiment" }], Source: "batiment" });
}
// Une rumeur enfin trouvée : sa fiche rejoint celle du vrai lieu (les indices suivent), puis elle s'efface du registre.
export async function fusionnerRumeur(idRumeurAvant, idReel) {
    const p = idPartie(), r = registre[idRumeurAvant];
    if (!p || !idRumeurAvant || !idReel || idRumeurAvant === idReel) return null;
    if (r) await noter(idReel, { Etat: "mentionne", Alias: [r.Nom_Connu, ...(r.Alias || [])], Indices: r.Indices || [], Source: "rumeur" });
    return noter(idRumeurAvant, { Fusionne_Vers: idReel });
}

// (cahier § 09 : l'image différée) Un lieu repéré sans image (l'éclaireur) : elle se fait à la première visite, sur un
// poste qui a les clés.
const illustrationsEnCours = new Set();
async function illustrerSiBesoin(id) {
    const v = lieuxDuMonde()[id];
    if (!v || v.image || illustrationsEnCours.has(id) || typeof window.genererImageLieu !== "function" || !(window.peutCreerPoi && window.peutCreerPoi())) return;
    illustrationsEnCours.add(id);
    try {
        const s = await getDoc(doc(db, "Monde_Lieux", id));
        const f = s.exists() ? s.data() : {};
        if (f.URL_Cloudinary || f.Image_En_Cours) return;
        await updateDoc(doc(db, "Monde_Lieux", id), { Image_En_Cours: Date.now() });
        const url = await window.genererImageLieu(`${f.Nom_Du_Lieu || v.nom} — ${f.Prompt_Image || f.Description_Global || v.nom}`);
        await updateDoc(doc(db, "Monde_Lieux", id), url ? { URL_Cloudinary: url, Image_En_Cours: 0 } : { Image_En_Cours: 0 });
        if (url && typeof window.appliquerLieuLocal === "function") window.appliquerLieuLocal(id, { ...f, URL_Cloudinary: url });
    } catch (e) { console.warn("[Lieux] L'image du lieu :", e); }
}

// --- L'ÉCLAIREUR : ses repères deviennent de vrais lieux -------------------------------------------------------
// Nico : « réponse b, et max une découverte » ; « l'éclaireur va plus loin ». La journée du camp (camp_pur.js) note un
// repère à résoudre (sa distance du camp) ; un poste le résout : un lieu du monde que le groupe ne sait pas encore
// situer, à cette distance du camp ; sinon (un poste qui a les clés) un lieu neuf, sans images (elles viendront à la
// première visite). Le registre le note « localisé » ; le conseil en parlera par son nom (conseil.js).
// Un seul poste à la fois (le repère est « pris » en transaction ; repris s'il reste bloqué dix minutes).
const REPERE_BLOQUE_MS = 10 * 60 * 1000;
let resolution = null;
export function resoudreReperes() {
    if (!resolution) resolution = resoudreUnRepere().catch(e => { console.warn("[Lieux] Le repère de l'éclaireur :", e); return null; }).finally(() => { resolution = null; });
    return resolution;
}
function changerRepere(p, idR, avant, champs) {
    return runTransaction(db, async (tx) => {
        const s = await tx.get(doc(db, PARTIES, p));
        const c = (s.exists() ? s.data() : {}).Camp;
        const l = ((c && c.Lieux_Reperes) || []).slice();
        const i = l.findIndex(r => r && r.Id === idR);
        if (i < 0 || !avant(l[i])) return null;
        l[i] = { ...l[i], ...champs };
        tx.update(doc(db, PARTIES, p), { "Camp.Lieux_Reperes": l });
        return l[i];
    });
}
async function resoudreUnRepere() {
    const p = idPartie(), camp = window.CAMP && typeof window.CAMP.lire === "function" ? window.CAMP.lire() : null;
    if (!p || !camp || !camp.Position || !Object.keys(lieuxDuMonde()).length) return null;
    const maintenant = Date.now();
    const libre = (r) => !!r && !!r.Id && (r.Statut === "a_resoudre" || (r.Statut === "en_cours" && maintenant - (Number(r.Pris_Le) || 0) > REPERE_BLOQUE_MS));
    const r = (camp.Lieux_Reperes || []).find(libre);
    if (!r) return null;
    let choisi = EX.lieuPourRepere(Object.values(lieuxDuMonde()), camp.Position, r.Distance, (id) => EX.rangEtat((registre[id] || {}).Etat));
    const peutCreer = typeof window.creerLieuPoi === "function" && typeof window.peutCreerPoi === "function" && window.peutCreerPoi();
    if (!choisi && !peutCreer) return null;
    if (!(await changerRepere(p, r.Id, libre, { Statut: "en_cours", Pris_Le: maintenant }))) return null;
    try {
        if (!choisi) {
            const valable = typeof window.placePoiValable === "function" ? window.placePoiValable : () => true;
            const pos = EX.placeAuLoin(camp.Position, r.Distance, Math.random, valable) || EX.placeAuLoin(camp.Position, r.Distance);
            if (!pos) throw new Error("aucune place autour du camp");
            const l = await window.creerLieuPoi({ region: pos.Region, x: pos.x, y: pos.y, sansImages: true, origine: "Eclaireur" });
            choisi = lieuxDuMonde()[l.id] || { id: l.id, nom: l.nom, type: l.type || "", numero: pos.Region, x: pos.x, y: pos.y };
        }
    } catch (e) {
        console.warn("[Lieux] Le lieu de l'éclaireur :", e);
        try { await changerRepere(p, r.Id, (x) => x.Statut === "en_cours", { Statut: "a_resoudre", Pris_Le: 0 }); } catch (er) {}
        return null;
    }
    const position = { Region: Number(choisi.numero), x: Number(choisi.x), y: Number(choisi.y) };
    try { await changerRepere(p, r.Id, (x) => x.Statut !== "resolu", { Statut: "resolu", Lieu_Id: choisi.id, Nom: choisi.nom || "", Type: choisi.type || "", Position: position }); }
    catch (e) { console.warn("[Lieux] Le repère de l'éclaireur :", e); }
    const eclaireur = ((camp.Membres || {})[r.Par] || {}).Nom || "l'éclaireur";
    await localiser(choisi.id, { source: "eclaireur", position, indice: `Repéré par ${eclaireur}, l'éclaireur du camp.` });
    console.log(`🧭 [Lieux] L'éclaireur a repéré « ${choisi.nom} ».`);
    return choisi.id;
}

// --- L'AMORCE : ce que le groupe a déjà vu avant le registre (une fois par partie) ------------------------------
let amorceFaite = null;
export async function amorcer(d = window.PARTIE_DATA || {}) {
    const p = idPartie();
    if (!p || amorceFaite === p || d.Decouvertes_Amorcees) { amorceFaite = p; return false; }
    amorceFaite = p;
    try {
        if (d.Lieu_Actuel && lieuxDuMonde()[d.Lieu_Actuel]) await visiter(d.Lieu_Actuel, { source: "amorce" });
        const nes = await getDocs(query(collection(db, "Monde_Lieux"), where("Decouvert_Par", "==", p)));
        const ids = [];
        nes.forEach(x => ids.push(x.id));
        for (const id of ids) if (lieuxDuMonde()[id]) await visiter(id, { source: "amorce" });
        const m = d.Mission_En_Cours;
        if (m && m.Lieu_Id && lieuxDuMonde()[m.Lieu_Id]) await localiser(m.Lieu_Id, { source: "mission", indice: "Le lieu de la mission en cours." });
        await updateDoc(doc(db, PARTIES, p), { Decouvertes_Amorcees: Date.now() });
    } catch (e) { console.warn("[Lieux] L'amorce du registre :", e); amorceFaite = null; return false; }
    return true;
}

// --- LA VEILLE : la partie change, le groupe arrive quelque part, une mission a son lieu --------------------------
let dernierLieu = null, derniereMission = null;
function ecouterRegistre(p) {
    if (p !== partieVue) {
        partieVue = p; premierChargement = true; registre = Object.fromEntries(CITES.map(c => [c.id, decouverteCite(c)])); dernierLieu = null; derniereMission = null; vusIci.clear();
        if (desabonner) { try { desabonner(); } catch (e) {} desabonner = null; }
        try { desabonner = onSnapshot(colEntrees(p), (s) => {
            if (idPartie() !== p) return;
            const entrees = new Map();
            s.forEach(x => entrees.set(x.id, x.data()));
            for (const c of CITES) entrees.set(c.id, decouverteCite(c, entrees.get(c.id)));
            appliquer(Array.from(entrees, ([id, data]) => ({ id, data })));
        }, (e) => console.warn("[Lieux] L'écoute :", e)); }
        catch (e) { console.warn("[Lieux] L'écoute :", e); }
    }
}
export function veiller(d = window.PARTIE_DATA || {}) {
    const p = idPartie();
    if (!p) return;
    ecouterRegistre(p);
    if (!Object.keys(lieuxDuMonde()).length) return;
    amorcer(d);
    const ici = d.Lieu_Actuel || "";
    if (ici && ici !== dernierLieu && lieuxDuMonde()[ici]) {
        dernierLieu = ici;
        const e = registre[ici];
        if (!e || e.Etat !== "visite" || Date.now() - (Number(e.Derniere_Visite) || 0) > 3600000) visiter(ici);
    } else if (!ici) dernierLieu = "";
    const m = d.Mission_En_Cours && d.Mission_En_Cours.Lieu_Id;
    if (m && m !== derniereMission && lieuxDuMonde()[m]) {
        derniereMission = m;
        if (EX.rangEtat((registre[m] || {}).Etat) < 2) localiser(m, { source: "mission", indice: "Le lieu de la mission en cours." });
    }
    // (v563) Un repère de l'éclaireur qui attend d'être résolu (au plus une tentative toutes les 30 s).
    const camp = window.CAMP && typeof window.CAMP.lire === "function" ? window.CAMP.lire() : null;
    if (camp && (camp.Lieux_Reperes || []).some(r => r && r.Id && r.Statut && r.Statut !== "resolu") && Date.now() - derniereResolution > 30000) {
        derniereResolution = Date.now();
        resoudreReperes();
    }
}
// L'ouverture d'un monde déjà créé ne dépend pas de son ancienne amorce.
window.addEventListener("partie-courante-maj", () => {
    const p = idPartie();
    if (!p) return;
    ecouterRegistre(p);
    installerCites(p).catch(erreur => console.error("[Cités] Enregistrement impossible", erreur));
});
let derniereResolution = 0;
setInterval(() => { if (!document.hidden) { try { veiller(); } catch (e) {} } }, 3000);

// --- LA NOTIFICATION DISCRÈTE -------------------------------------------------------------------------------
const TEXTES = { mentionne: "Nouvelle connaissance", localise: "Lieu localisé", visite: "Lieu visité" };
function notifier(id, e) {
    if (typeof document === "undefined") return;
    let zone = document.getElementById("notes-lieux");
    if (!zone) { zone = document.createElement("div"); zone.id = "notes-lieux"; zone.className = "notes-lieux"; document.body.appendChild(zone); }
    const b = document.createElement("button");
    b.type = "button"; b.className = "note-lieu etat-" + e.Etat;
    const t = document.createElement("span"); t.className = "note-lieu-titre"; t.textContent = TEXTES[e.Etat] || "Lieu";
    const n = document.createElement("span"); n.className = "note-lieu-nom"; n.textContent = e.Nom_Connu || "Un lieu";
    b.append(t, n);
    b.addEventListener("click", () => { b.remove(); if (window.GRIMOIRE_LIEUX && window.GRIMOIRE_LIEUX.ouvrir) window.GRIMOIRE_LIEUX.ouvrir({ fiche: id }); });
    zone.appendChild(b);
    requestAnimationFrame(() => b.classList.add("visible"));
    setTimeout(() => { b.classList.remove("visible"); setTimeout(() => b.remove(), 600); }, 7000);
    try { window.dispatchEvent(new CustomEvent("lieu-decouvert", { detail: { id, etat: e.Etat } })); } catch (er) {}
}

// Pour le narrateur (ia_master.js) : les lieux que le groupe connaît, en quelques lignes.
export function contexteMJ() {
    const l = lieuxConnus();
    if (!l.length) return "";
    const lignes = l.slice(0, 30).map(x => `- ${x.nom} (${EX.NOMS_ETATS[x.etat].toLowerCase()}${x.region ? `, ${x.regionNom}` : ""})`);
    return `--- LES LIEUX QUE LE GROUPE CONNAÎT ---\n${lignes.join("\n")}\n(« mentionné » : ils en ont entendu parler sans savoir où c'est ; « localisé » : ils savent à peu près où c'est ; « visité » : ils y sont allés.)`;
}

window.DECOUVERTES = { entree, liste, connaissance, lieuxConnus, appliquer, noter, mentionner, localiser, visiter, entrerBatiment, fusionnerRumeur, resoudreReperes, amorcer, veiller, contexteMJ, nomRegion, regles: EX };
