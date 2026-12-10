// =========================================================================
//  IVALIS — REMETTRE LE MONDE À ZÉRO (v565)
// =========================================================================
//  Nico : « Tu peux pas faire plutôt un bouton qui reset les lieux et PNJ dans la partie en cours ? Bien sûr on garde
//  Thémès et les deux PNJ de mon camp, mais le reste peut être reboot, et comme ça on répare propre sans avoir besoin
//  de migration. » Ses choix : tous les lieux partent (Eraldur compris), le récit aussi, et les images (Cloudinary).
//
//  Depuis v330 / v563 / v564, tout ce qui naît en jeu porte sa partie (ID_Partie) : seules les vieilles fiches ne la
//  portent pas. Une seule partie de test tourne : on efface au lieu de migrer.
//
//    · GARDÉS : les héros (Personnages, jamais touchés), le camp (ressources, tâches, réputation par région), Thémès
//      et les PNJ membres du camp — ceux de cette partie et ceux des autres camps —, les boîtes des régions et leurs
//      descriptions (Carte_Livre, Cartes_Regionales).
//    · EFFACÉS : tous les lieux (Monde_Lieux), tous les bâtiments (Monde_Batiment), les autres PNJ (Monde_PNJ) ; dans
//      la partie, le registre des lieux connus, les âmes et liens des PNJ effacés, les souvenirs, les discussions et
//      RP privés, le conseil, la mission et ses archives, le récit (Messages_Chat, Recits_Chapitres, Recits_Textes) ;
//      les images de tout cela sur Cloudinary (jamais une image encore portée par une fiche gardée).
//    · LA PARTIE : le groupe revient au camp (une expédition en route rentre, son chariot avec elle), plus de lieu
//      actuel, de voyage, de mission, ni de repère de l'éclaireur ; le livre repart de « Vous êtes au camp. ».
//
//  D'abord un APERÇU (lecture seule) ; puis, sur confirmation, une SAUVEGARDE téléchargée (tout ce qui va partir, en
//  JSON) avant le moindre effacement. `planRemise` est pur : le banc le nourrit directement (corrections_v565.mjs).
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import {
    doc, collection, getDoc, getDocs, query, where, writeBatch, updateDoc, addDoc, deleteField
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import * as CP from "./camp_pur.js?v=33";

const PARTIES = "Systeme_Parties";
// Les sous-collections de la partie : effacées entières (le récit et ce qui en découle)…
export const SOUS_COLLECTIONS_EFFACEES = ["Decouvertes", "Souvenirs", "Social", "Evenements_Sociaux", "Discussions", "RP_Prives",
    "Conseil_Messages", "Guilde", "Missions_Terminees", "Instances"];
// …ou triées (les âmes et les liens des gardés restent).
export const SOUS_COLLECTIONS_TRIEES = ["Ames", "Liens"];
// Les champs de la partie qui parlent d'un lieu, d'un voyage ou d'une mission.
export const CHAMPS_PARTIE_EFFACES = ["Mission_En_Cours", "Mission_Accomplie", "Voyage_Groupe", "Voyage_Termine", "Voyage_Annule",
    "Voyage_A_Reprendre", "Voyage_RP_Consomme", "Discussion_Route", "Liens_Proposes", "Analyse_Terrain"];
export const TEXTE_CAMP = "Vous êtes au camp.";
const SITUATION_NATURE = "Dans la nature";
const PAR_LOT = 400;

// --- LES IMAGES -------------------------------------------------------------
const estImage = (v) => typeof v === "string" && /^https:\/\/res\.cloudinary\.com\//.test(v);
// Toutes les images d'une fiche, à toute profondeur (un portrait, les images du camp, les illustrations d'un chapitre).
export function imagesDe(v, sortie = new Set()) {
    if (estImage(v)) sortie.add(v);
    else if (Array.isArray(v)) v.forEach(x => imagesDe(x, sortie));
    else if (v && typeof v === "object") Object.values(v).forEach(x => imagesDe(x, sortie));
    return sortie;
}
// La même image, quelle que soit sa transformation (q_auto,f_auto…) ou sa version : son identifiant public.
export function cleImage(url) {
    const parts = String(url || "").split("/upload/");
    if (parts.length < 2) return "";
    const s = parts[1].split("?")[0].split("/").filter(Boolean);
    while (s.length > 1 && (s[0].includes(",") || /^[a-z]{1,3}_[^/]*$/.test(s[0]) || /^v\d+$/.test(s[0]))) s.shift();
    return s.join("/").replace(/\.[a-z0-9]+$/i, "");
}

// --- LE PLAN (pur) ------------------------------------------------------------
// `entree` : { p, partie, parties, lieux, batiments, pnj, personnages, heros, sous, rpMessages, messages, chapitres,
// textes, maintenant, dateJeu } ; chaque collection : { id → data } ; `sous` : { NomSousCollection: { id → data } } ;
// `rpMessages` : { "RP_Prives/<id>/Messages/<mid>" → data } ; `heros` : les identifiants des héros de la partie.
export function planRemise(entree) {
    const e = entree || {}, p = String(e.p || "");
    if (!p) throw new Error("Aucune partie chargée.");
    const partie = e.partie || {}, camp = partie.Camp || null;
    const membres = (camp && camp.Membres) || {};
    // Les gardés de CETTE partie : les membres du camp (héros, Thémès, PNJ) et les héros.
    const gardesPartie = new Set([...Object.keys(membres), ...(e.heros || []), CP.idThemes(p)]);
    // Les PNJ jamais effacés : tous les Thémès, et les PNJ membres d'un camp (de toute partie).
    const pnjProteges = new Set();
    Object.entries(e.parties || {}).concat([[p, partie]]).forEach(([, d]) => {
        const m = (d && d.Camp && d.Camp.Membres) || {};
        Object.keys(m).forEach(id => { if (m[id] && (m[id].Type === "pnj" || m[id].Narrateur)) pnjProteges.add(id); });
    });
    const estProtege = (id) => String(id).startsWith("PNJ_THEMES_") || pnjProteges.has(id);

    const effacer = {};                  // chemin → data (la sauvegarde, puis l'effacement)
    const ajouter = (col, map, garder) => Object.entries(map || {}).forEach(([id, d]) => { if (!garder || !garder(id, d)) effacer[`${col}/${id}`] = d; });
    ajouter("Monde_Lieux", e.lieux);
    ajouter("Monde_Batiment", e.batiments);
    ajouter("Monde_PNJ", e.pnj, (id) => estProtege(id));
    const sous = e.sous || {};
    SOUS_COLLECTIONS_EFFACEES.forEach(nom => ajouter(`${PARTIES}/${p}/${nom}`, sous[nom]));
    ajouter(`${PARTIES}/${p}/Ames`, sous.Ames, (id) => gardesPartie.has(id));
    ajouter(`${PARTIES}/${p}/Liens`, sous.Liens, (id, d) => gardesPartie.has(d && d.de) && gardesPartie.has(d && d.vers));
    Object.entries(e.rpMessages || {}).forEach(([chemin, d]) => { effacer[`${PARTIES}/${p}/${chemin}`] = d; });
    ajouter("Messages_Chat", e.messages);
    ajouter("Recits_Chapitres", e.chapitres);
    ajouter("Recits_Textes", e.textes);

    // Les PNJ gardés de la partie : plus de lieu (il n'existe plus), plus de souvenirs du récit effacé.
    const pnjMaj = {};
    Object.entries(e.pnj || {}).forEach(([id, d]) => {
        if (!estProtege(id) || !gardesPartie.has(id) || !d) return;
        const maj = {};
        if (d.ID_Lieu) maj.ID_Lieu = "";
        if (d.ID_Batiment) maj.ID_Batiment = "";
        const champs = (d.Memoires && Object.prototype.hasOwnProperty.call(d.Memoires, p)) ? [`Memoires.${p}`] : [];
        if (Object.keys(maj).length || champs.length) pnjMaj[id] = { ecrire: maj, effacer: champs };
    });

    // La partie : le groupe au camp.
    const ecrire = { Lieu_Actuel: "", Situation: SITUATION_NATURE };
    const champs = CHAMPS_PARTIE_EFFACES.filter(c => partie[c] !== undefined);
    if (Array.isArray(partie.Suiveurs)) ecrire.Suiveurs = partie.Suiveurs.filter(s => s && gardesPartie.has(s.id));
    let rentree = null;
    if (camp) {
        let c2 = JSON.parse(JSON.stringify(camp));
        if (partie.Expedition && partie.Expedition.En_Cours) {
            const r = CP.retourExpedition(partie, { maintenant: Number(e.maintenant) || 0, dateJeu: e.dateJeu || null });
            if (r && r.Camp) { c2 = r.Camp; rentree = r.resume || true; }
            champs.push("Expedition");
        }
        delete c2.Lieux_Reperes;
        delete c2.Eclaireur_Trouvailles;
        ecrire.Camp = c2;
        if (c2.Position) ecrire.Position_Groupe = { Region: Number(c2.Position.Region), x: Number(c2.Position.x), y: Number(c2.Position.y) };
    }

    // Les images : celles des fiches effacées, sauf celles qu'une fiche gardée porte encore.
    const gardees = new Set();
    const garder = (v) => imagesDe(v).forEach(u => gardees.add(cleImage(u)));
    Object.entries(e.pnj || {}).forEach(([id, d]) => { if (estProtege(id)) garder(d); });
    Object.values(e.personnages || {}).forEach(garder);
    garder(partie);
    const images = [...imagesDe(Object.values(effacer))].filter(u => !gardees.has(cleImage(u)));
    const dejaVues = new Set();
    const imagesUniques = images.filter(u => { const k = cleImage(u); if (!k || dejaVues.has(k)) return false; dejaVues.add(k); return true; });

    const nom = (d, champ) => String((d && d[champ]) || "").trim();
    const compter = (prefixe) => Object.keys(effacer).filter(k => k.startsWith(prefixe)).length;
    return {
        p, effacer, pnjMaj, images: imagesUniques,
        partie: { ecrire, effacer: champs, rentree: !!rentree },
        gardes: {
            pnj: Object.entries(e.pnj || {}).filter(([id]) => estProtege(id) && gardesPartie.has(id)).map(([id, d]) => ({ id, nom: nom(d, "Nom_PNJ") || id })),
            autresCamps: Object.keys(e.pnj || {}).filter(id => estProtege(id) && !gardesPartie.has(id)).length
        },
        noms: {
            lieux: Object.values(e.lieux || {}).map(d => nom(d, "Nom_Du_Lieu")).filter(Boolean),
            pnj: Object.entries(e.pnj || {}).filter(([id]) => !estProtege(id)).map(([, d]) => nom(d, "Nom_PNJ")).filter(Boolean)
        },
        totaux: {
            lieux: compter("Monde_Lieux/"), batiments: compter("Monde_Batiment/"), pnj: compter("Monde_PNJ/"),
            registre: compter(`${PARTIES}/${p}/Decouvertes/`), ames: compter(`${PARTIES}/${p}/Ames/`), liens: compter(`${PARTIES}/${p}/Liens/`),
            souvenirs: compter(`${PARTIES}/${p}/Souvenirs/`), messages: compter("Messages_Chat/"), chapitres: compter("Recits_Chapitres/"),
            fiches: Object.keys(effacer).length, images: imagesUniques.length
        }
    };
}

// --- LA LECTURE (aucune écriture) ----------------------------------------------
async function lire(col, ...contraintes) {
    const out = {};
    const snap = await getDocs(contraintes.length ? query(collection(db, col), ...contraintes) : collection(db, col));
    snap.forEach(d => { out[d.id] = d.data() || {}; });
    return out;
}
export async function lireTout(p, journal = () => {}) {
    if (!p) throw new Error("Aucune partie chargée.");
    const noter = (nom, m) => { journal(`${nom} : ${Object.keys(m).length} fiche(s) lue(s).`); return m; };
    const toutesParties = await lire(PARTIES);
    const partie = toutesParties[p];
    if (!partie) throw new Error("La partie en cours est introuvable.");
    // Des autres parties, seuls les membres de leur camp comptent (jamais leurs autres champs).
    const parties = {};
    Object.entries(toutesParties).forEach(([id, d]) => { if (id !== p) parties[id] = { Camp: { Membres: ((d && d.Camp && d.Camp.Membres) || {}) } }; });
    const lieux = noter("Lieux", await lire("Monde_Lieux"));
    const batiments = noter("Bâtiments", await lire("Monde_Batiment"));
    const pnj = noter("PNJ", await lire("Monde_PNJ"));
    const personnages = {};
    Object.entries(await lire("Personnages")).forEach(([id, d]) => { personnages[id] = [...imagesDe(d)]; });   // leurs images, rien d'autre
    const sous = {};
    for (const nom of [...SOUS_COLLECTIONS_EFFACEES, ...SOUS_COLLECTIONS_TRIEES]) sous[nom] = await lire(`${PARTIES}/${p}/${nom}`);
    const rpMessages = {};
    for (const id of Object.keys(sous.RP_Prives || {})) {
        const m = await lire(`${PARTIES}/${p}/RP_Prives/${id}/Messages`);
        Object.entries(m).forEach(([mid, d]) => { rpMessages[`RP_Prives/${id}/Messages/${mid}`] = d; });
    }
    journal(`La partie : ${Object.keys(sous.Decouvertes).length} lieu(x) au registre, ${Object.keys(sous.Ames).length} âme(s), ${Object.keys(sous.Souvenirs).length} souvenir(s).`);
    const messages = noter("Messages du récit", await lire("Messages_Chat", where("ID_Partie", "==", p)));
    const chapitres = noter("Chapitres", await lire("Recits_Chapitres", where("ID_Partie", "==", p)));
    const textes = {};
    for (const id of Object.keys(chapitres)) { const t = await getDoc(doc(db, "Recits_Textes", id)); if (t.exists()) textes[id] = t.data() || {}; }
    const heros = ((window.PERSOS_PARTIE || []).concat(window.PERSOS_JOUEURS_PARTIE || [])).map(h => h && h.idPersonnage).filter(Boolean);
    return { p, partie, parties, lieux, batiments, pnj, personnages, heros, sous, rpMessages, messages, chapitres, textes };
}
export async function apercu(p, journal) {
    return planRemise({ ...(await lireTout(p, journal)), maintenant: Date.now() });
}

// --- LA SAUVEGARDE --------------------------------------------------------------
export function sauvegarde(plan, partieAvant) {
    const avant = {};
    [...Object.keys(plan.partie.ecrire), ...plan.partie.effacer].forEach(c => { if (partieAvant && partieAvant[c] !== undefined) avant[c] = partieAvant[c]; });
    return { remise_a_zero: true, version: Number(window.VERSION_IVALIS) || 0, le: new Date().toISOString(), partie: plan.p,
             fiches: plan.effacer, partie_avant: avant, images: plan.images };
}
function telecharger(objet) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(objet, null, 1)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = `ivalis_sauvegarde_avant_remise_${objet.le.slice(0, 10)}.json`; a.style.display = "none";
    document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 60000);
}

// --- L'EFFACEMENT -----------------------------------------------------------------
const modeDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
export async function remettreAZero(p, { journal = () => {}, telechargerSauvegarde = telecharger } = {}) {
    if (!modeDev()) throw new Error("Le mode DEV est nécessaire.");
    if (!p || p !== window.ID_PARTIE_COURANTE) throw new Error("Seule la partie en cours peut être remise à zéro.");
    const lu = await lireTout(p, journal);
    if (typeof window.combatRPActif === "function" && window.combatRPActif(lu.partie)) throw new Error("Un combat est en cours : finis-le d'abord.");
    const date = window.DATE_EN_JEU_ACTUELLE || {};
    const plan = planRemise({ ...lu, maintenant: Date.now(), dateJeu: date.jour ? `Jour ${date.jour} de l'an ${date.annee}` : null });
    // 1. La sauvegarde, avant tout effacement.
    telechargerSauvegarde(sauvegarde(plan, lu.partie));
    journal(`Sauvegarde téléchargée : ${plan.totaux.fiches} fiche(s), ${plan.images.length} image(s).`);
    // 2. Les fiches, par lots.
    const chemins = Object.keys(plan.effacer);
    for (let i = 0; i < chemins.length; i += PAR_LOT) {
        const lot = writeBatch(db);
        chemins.slice(i, i + PAR_LOT).forEach(c => lot.delete(doc(db, ...c.split("/"))));
        await lot.commit();
        journal(`Effacé : ${Math.min(i + PAR_LOT, chemins.length)} / ${chemins.length} fiche(s).`);
    }
    // 3. Les PNJ gardés, puis la partie.
    for (const [id, m] of Object.entries(plan.pnjMaj)) {
        const maj = { ...m.ecrire };
        m.effacer.forEach(c => { maj[c] = deleteField(); });
        try { await updateDoc(doc(db, "Monde_PNJ", id), maj); } catch (e) { console.warn("[Remise à zéro] Un PNJ gardé :", e); }
    }
    const majPartie = { ...plan.partie.ecrire };
    plan.partie.effacer.forEach(c => { majPartie[c] = deleteField(); });
    await updateDoc(doc(db, PARTIES, p), majPartie);
    journal(plan.partie.rentree ? "Le groupe est au camp (l'expédition est rentrée)." : "Le groupe est au camp.");
    // 4. Le livre repart d'une ligne.
    await addDoc(collection(db, "Messages_Chat"), {
        ID_Partie: p, Auteur_ID: "MJ", Auteur_Nom: "MJ", Auteur_Couleur: "#ffffff", Texte: TEXTE_CAMP, Est_Narration_IA: true,
        Chapitre_Remis: true, Date_Jour: date.jour || "", Date_An: date.annee || "", Timestamp: Date.now()
    });
    // 5. Les images.
    let effacees = 0;
    if (typeof window.supprimerImageCloudinary === "function") {
        for (const url of plan.images) {
            try { await window.supprimerImageCloudinary(url); effacees++; } catch (e) { console.warn("[Remise à zéro] Une image :", e); }
            if (effacees % 20 === 0 && effacees) journal(`Images : ${effacees} / ${plan.images.length}.`);
        }
    }
    journal(`Terminé : ${plan.totaux.lieux} lieu(x), ${plan.totaux.batiments} bâtiment(s), ${plan.totaux.pnj} PNJ, ${plan.totaux.chapitres} chapitre(s) et ${plan.totaux.messages} message(s) effacés ; ${effacees} image(s).`);
    console.log(`🧹 [Remise à zéro] La partie ${p} repart de zéro.`, plan.totaux);
    return plan;
}

window.REMISE_MONDE = { planRemise, imagesDe, cleImage, lireTout, apercu, sauvegarde, remettreAZero };
