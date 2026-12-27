// =========================================================================
//  IVALIS — LE CAMP DU CLAN NOMADE (v478)
// =========================================================================
//  Le document « Ivalis — Le clan nomade » (CLAN_NOMADE.md, étape 2) :
//    · le camp sur le document de la partie (position, caisse du groupe,
//      membres, quête en cours, numéro de la prochaine expédition, réputation par région) et la
//      bourse de chaque joueur (vide pour l'instant) — leurs règles : camp_pur.js ;
//    · « un bouton DEV provisoire, à côté de l'autre : crée Thémès et fait
//      apparaître l'icône du camp dans la carte régionale de la Forêt des Murmures » ;
//    · (v671) Nico : « supprime du code toute la gestion du camp » : ni tâches, ni entretien, ni intendant ; « à chaque
//      fois que le groupe se déplace dans une autre région, le camp se place aléatoirement dans un rayon de 2 jours de
//      marche autour du centre de la région » (placeDuCamp, écrit par voyage_groupe.js) ;
//    · « le camp est un lieu de la carte, représenté par le logo qu'on utilise sur
//      la carte globale » : ce logo, sur la carte régionale et sur la carte du monde.
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, getDoc, getDocs, setDoc, updateDoc, writeBatch, collection, deleteField, runTransaction } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import * as CP from "./camp_pur.js?v=40";
import { DISTANCE_JOUR, distanceMarche, positionLivre } from "./distances_carte.js?v=2";

const PARTIES = "Systeme_Parties";
const idPartie = () => window.ID_PARTIE_COURANTE || "";
const refPartie = (p) => doc(db, PARTIES, p);
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
// La région de départ du camp, pour le bouton DEV (le document l'impose).
export const REGION_DEPART = "Forêt des Murmures";
// La taille de l'icône du camp sur la carte régionale, en part de la hauteur de la carte.
export const TAILLE_ICONE_REGION = 0.06;

let camp = null;
export const lireCamp = () => camp;

// La partie, comme la base la relaie (app.js, l'écoute de la partie).
let areneAvant = "", recitAvant = "";
window.appliquerCampDeLaPartie = function(data) {
    const avant = JSON.stringify(camp && camp.Position);
    camp = (data && data.Camp) || null;
    if (JSON.stringify(camp && camp.Position) !== avant) redessiner();
    // (v490) La partie vient de naître : son camp se pose tout seul.
    if (!camp && data && data.Camp_A_Creer) setTimeout(() => creerCampAuto(), 0);
    // (v483) L'expédition part quand le groupe quitte la case du camp, finit quand il y revient (expedition.js).
    if (camp && data && data.Expedition) setTimeout(() => { try { if (window.EXPEDITION) window.EXPEDITION.veiller(); } catch (e) {} }, 0);
    // (v485) Le conseil : la page qui suit, le vote final (conseil.js).
    if (camp && data && data.Conseil) setTimeout(() => { try { if (window.CONSEIL) window.CONSEIL.veiller(); } catch (e) {} }, 0);
    // (v483) Le mode arène (test) : les combattants suivent le choix de chacun (monstres.js, recomposerCombattants).
    // (v489) La réputation par région : les jauges des pages de région suivent.
    setTimeout(() => { try { window.majReputationRegions(); } catch (e) {} }, 0);
    const arene = JSON.stringify((data && data.Arene_Choix) || null);
    if (arene !== areneAvant) { areneAvant = arene; if (typeof window.recomposerCombattants === "function") { try { window.recomposerCombattants(); } catch (e) {} } }
    // (v525) Un combat du récit en expédition : les PNJ des places et les suiveurs choisis entrent au combat (expedition.js).
    const crp = (data && data.Combat_RP) || {}, ex = (data && data.Expedition) || {};
    const recit = JSON.stringify([crp.Etat || "", crp.Choix_Suiveurs || null, !!ex.En_Cours, (ex.Emplacements || []).map(x => (x && x.Pnj ? x.Perso + ":" + x.Joueur : ""))]);
    if (recit !== recitAvant) { recitAvant = recit; if (typeof window.recomposerCombattants === "function") { try { window.recomposerCombattants(); } catch (e) {} } }
};
function redessiner() {
    try { if (typeof window.dessinerVillagesRegion === "function") window.dessinerVillagesRegion(); } catch (e) {}
    try { if (typeof window.placerPionsVoyage === "function") window.placerPionsVoyage(); } catch (e) {}
}

// ---------------------------------------------------------------------
//  LE LOGO DU CAMP SUR LES CARTES
// ---------------------------------------------------------------------
const logo = () => window.IMAGE_GROUPE_MONDE || "";
// La carte régionale (villages_regionaux.js, dessiner) : l'élément à poser, ou null.
// `c` : le cadrage de la carte ouverte (en pixels de l'image).
window.elementCampCarte = function(numero, c) {
    if (!camp || !camp.Position || Number(camp.Position.Region) !== Number(numero) || !c || !c.largeur) return null;
    const cote = TAILLE_ICONE_REGION * c.hauteur;
    const el = document.createElement("div");
    el.className = "camp-carte";
    el.title = "Le camp";
    Object.assign(el.style, { left: (camp.Position.x * c.largeur - cote / 2) + "px", top: (camp.Position.y * c.hauteur - cote / 2) + "px", width: cote + "px", height: cote + "px" });
    el.innerHTML = `<img src="${logo()}" alt="Le camp" draggable="false">`;
    return el;
};
// La carte du monde (voyage_groupe.js, placerPions) : au centre de la boîte de la
// région du camp, à la taille du pion du groupe.
window.placerCampMonde = function(centreMonde, taille) {
    const carte = document.getElementById("carte-fond-jeu");
    let img = document.getElementById("camp-monde");
    const ici = camp && camp.Position && typeof centreMonde === "function" ? centreMonde(Number(camp.Position.Region)) : null;
    if (!ici || !carte) { if (img) img.style.display = "none"; return; }
    if (!img) {
        img = document.createElement("img");
        img.id = "camp-monde";
        img.className = "camp-monde";
        img.alt = "Le camp";
        img.title = "Le camp";
        img.draggable = false;
        img.src = logo();
        carte.appendChild(img);
    }
    Object.assign(img.style, { display: "block", left: ici.x + "px", top: ici.y + "px", width: (Number(taille) || 40) + "px" });
};

// ---------------------------------------------------------------------
//  LE BOUTON DEV : THÉMÈS ET LE CAMP, EN FORÊT DES MURMURES
// ---------------------------------------------------------------------
// (v671) LA PLACE DU CAMP : au hasard, à deux jours de marche au plus du centre de la région, sur un terrain où l'on peut
// marcher ; jamais sur le groupe ni sur sa destination (`eviter` : sinon l'expédition se croirait rentrée).
export const JOURS_AUTOUR_DU_CENTRE = 2;
export function placeDuCamp(region, eviter = [], alea = Math.random) {
    const n = Number(region), rayon = JOURS_AUTOUR_DU_CENTRE * DISTANCE_JOUR, centre = positionLivre(n, {});
    const pres = p => {
        const ici = centre && positionLivre(n, p);
        return (ici ? distanceMarche(ici, centre) : Math.hypot(p.x - 0.5, p.y - 0.5)) <= rayon;
    };
    const arrondi = v => Math.round(v * 1e5) / 1e5;
    for (let essai = 0; essai < 600; essai++) {
        const p = { Region: n, x: arrondi(0.06 + alea() * 0.88), y: arrondi(0.06 + alea() * 0.88) };
        if (!pres(p) || eviter.some(q => q && !CP.horsDuCamp({ Position: p }, q.Region, q.x, q.y))) continue;
        if (typeof window.placePoiValable !== "function" || window.placePoiValable(n, p.x, p.y)) return p;
    }
    return { Region: n, x: 0.5, y: 0.5 };
}
// Les héros des joueurs de la partie : les membres du clan avec Thémès.
function herosDeLaPartie() {
    return ((window.PERSOS_JOUEURS_PARTIE && window.PERSOS_JOUEURS_PARTIE.length ? window.PERSOS_JOUEURS_PARTIE : window.PERSOS_PARTIE) || [])
        .filter(h => h && h.idPersonnage && !h.estMonstre && !h.estIllusion && h.statut !== "Mort" && !h.librePourTous)   // (v490) un PNJ incarné reste un PNJ du camp
        .map(h => ({ id: h.idPersonnage, nom: [h.prenom, h.nom].filter(Boolean).join(" ").trim(), joueur: h.idJoueur || "" }));
}
// Crée Thémès (sa fiche, son âme, ses liens) et le camp de la partie. Rend le camp,
// ou null (pas de partie, pas de Forêt des Murmures, refus de recréer).
export async function creerCampDev(options) {
    const o = options || {};
    const p = idPartie();
    if (!p) { avertir("Aucune partie chargée."); return null; }
    if (camp && !o.recreer && !(typeof window.confirm === "function" && window.confirm("Le camp existe déjà. Le recréer (Thémès compris) ?"))) return null;
    // Un renommage ne déplace pas le point de départ du camp DEV.
    const region = o.region || CP.regionNommee(window.CARTES_REGIONALES_DEFAUT || {}, REGION_DEPART)
        || CP.regionNommee(window.CARTES_REGIONALES || {}, REGION_DEPART);
    if (!region) { avertir(`La région « ${REGION_DEPART} » est introuvable : le camp n'a pas été créé.`, o.silencieux); return null; }
    const position = o.position || placeDuCamp(region);
    const heros = herosDeLaPartie();
    const maintenant = Date.now();
    const nouveau = CP.campInitial({ partie: p, position, membres: heros, maintenant });
    const idT = CP.idThemes(p);
    const lot = writeBatch(db);
    lot.set(doc(db, "Monde_PNJ", idT), {
        Nom_PNJ: CP.THEMES.nom, Race: CP.THEMES.race, Occupation: CP.THEMES.occupation, Description_Physique: CP.THEMES.physique,
        Style_De_Parole: CP.THEMES.style, Secret_Mental: "", Statut: "Vivant", URL_Cloudinary: "", ID_Lieu: "", ID_Batiment: "",
        ID_Partie: p, Narrateur: true, Ne_Combat_Pas: true, Immortel: true, Membre_Du_Clan: true,
        Version_Creation: Number(window.VERSION_IVALIS) || 0
    }, { merge: true });
    lot.set(doc(db, PARTIES, p, "Ames", idT), {
        id: idT, type: "pnj", nom: CP.THEMES.nom, ref: idT, psyche: CP.THEMES.psyche,
        disposition: { niveau: 2, base: 2, nature: "", raison: "Le premier du clan : il aime les héros dont il écrit l'histoire." },
        humeur: null, statut: "vivant", Version: 1, Cree_Le: maintenant, Narrateur: true
    });
    heros.forEach(h => lot.set(doc(db, PARTIES, p, "Liens", `${idT}~${h.id}`), CP.lienThemesVers(idT, h.id, maintenant)));
    const s = await getDoc(refPartie(p));
    const bourses = s.exists() && s.data().Bourses_Joueurs ? s.data().Bourses_Joueurs : {};
    // (v490) Le camp de la création de la partie : le groupe part de là (s'il n'est pas déjà sur la carte), et le drapeau tombe.
    const auto = o.auto ? { Camp_A_Creer: deleteField(), ...(s.exists() && s.data().Position_Groupe ? {} : { Position_Groupe: position }) } : {};
    lot.set(refPartie(p), { Camp: nouveau, Bourses_Joueurs: bourses, ...auto }, { merge: true });
    await lot.commit();
    camp = nouveau;
    redessiner();
    avertir(`Le camp est posé en ${(window.CARTES_REGIONALES || {})[region]?.nom || REGION_DEPART}, avec Thémès.`, o.silencieux);
    return nouveau;
}
function avertir(texte, silencieux) {
    console.log("⛺ [Camp] " + texte);
    if (silencieux) return;
    try { if (typeof window.alert === "function") window.alert(texte); } catch (e) {}
}

// ---------------------------------------------------------------------
//  (v480) LA PRÉSENCE DES JOUEURS : « tous les joueurs connectés et présents » (le conseil). Chaque poste
//  donne signe de vie chaque minute (Systeme_Parties/{partie}/Presence/{joueur}) ; on lit à la demande.
// ---------------------------------------------------------------------
const moi = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
async function signeDeVie() {
    const p = idPartie(), j = moi();
    if (!p || !j || document.hidden) return;
    try { await setDoc(doc(db, PARTIES, p, "Presence", j), { Le: Date.now(), Joueur: j }); } catch (e) {}
}
setInterval(signeDeVie, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) signeDeVie(); });
let connectesLu = { p: "", le: 0, ensemble: new Set() };
export async function joueursConnectes() {
    const p = idPartie();
    if (!p) return new Set();
    if (connectesLu.p === p && Date.now() - connectesLu.le < 20000) return connectesLu.ensemble;
    const maintenant = Date.now(), ensemble = new Set();
    try { (await getDocs(collection(db, PARTIES, p, "Presence"))).forEach(d => { const x = d.data() || {}; if (CP.estConnecte(x.Le, maintenant)) ensemble.add(x.Joueur || d.id); }); } catch (e) {}
    ensemble.add(moi());
    connectesLu = { p, le: maintenant, ensemble };
    return ensemble;
}

// LES HÉROS NÉS APRÈS LE CAMP rejoignent ses membres (« tout personnage de joueur qui n'est pas utilisé en
// expédition est traité comme un PNJ : il vit au camp comme les autres ») : un poste les ajoute.
// (v490) LE CAMP DE LA CRÉATION DE LA PARTIE : « automatique à la création d'une partie (camp à un endroit aléatoire,
// 100 drachmes, Thémès) ». La partie naît avec Camp_A_Creer (app.js, creerNouvellePartie) ; le premier
// poste qui l'ouvre, ses cartes chargées, prend la main (une transaction) et pose le camp dans une région au hasard.
let campEnCreation = false;
async function creerCampAuto() {
    const p = idPartie();
    if (campEnCreation || !p || camp) return null;
    const cartes = window.CARTES_REGIONALES || {};
    if (!Object.keys(cartes).length) { setTimeout(() => creerCampAuto(), 3000); return null; }   // les cartes ne sont pas encore là
    campEnCreation = true;
    try {
        const maintenant = Date.now();
        const pris = await runTransaction(db, async (tx) => {
            const s = await tx.get(refPartie(p));
            const d = s.exists() ? s.data() : {};
            const a = d.Camp_A_Creer;
            // Personne d'autre ne le pose déjà (une main prise il y a plus de deux minutes est perdue).
            if (d.Camp || !a || (typeof a === "object" && maintenant - (Number(a.Le) || 0) < 120000)) return false;
            tx.update(refPartie(p), { Camp_A_Creer: { Par: moiJoueur(), Le: maintenant } });
            return true;
        });
        if (!pris) return null;
        const jouable = (n) => typeof window.terrainsDefinisRegion !== "function" || window.terrainsDefinisRegion(n);
        const region = CP.regionAuHasard(cartes, jouable) || CP.regionAuHasard(cartes) || CP.regionNommee(cartes, REGION_DEPART);
        return await creerCampDev({ recreer: true, region, auto: true, silencieux: true });
    } catch (e) { console.error("[Camp] Le camp de la nouvelle partie :", e); return null; }
    finally { campEnCreation = false; }
}
const moiJoueur = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
// (v512) Nico : « j'ai un personnage mort, seulement il apparaît encore dans les membres du clan ». Un mort (héros ou PNJ
// du camp) quitte le clan et l'expédition (dont il ne fait plus partie ; elle continue).
function mortsDuClan() {
    const persos = window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || [];
    return Object.keys((camp && camp.Membres) || {}).filter(id => !CP.estThemes(id, camp.Membres[id])
        && (persos.some(h => h && h.idPersonnage === id && h.statut === "Mort") || (((dernieresInfos[id] || {}).fiche) || {}).Statut === "Mort"));
}
async function rattraperMembres() {
    const p = idPartie();
    if (!p || !camp || !camp.Membres || document.hidden) return;
    const manquants = herosDeLaPartie().filter(h => !camp.Membres[h.id]);
    const morts = mortsDuClan();
    if (!manquants.length && !morts.length) return;
    const maj = {}, lot = writeBatch(db), maintenant = Date.now(), idT = CP.idThemesDuCamp(camp);
    if (morts.length) {
        const exp = (window.PARTIE_DATA || {}).Expedition || {};
        morts.forEach(id => { maj["Camp.Membres." + id] = deleteField(); });
        ["Membres", "Suiveurs"].forEach(k => { if (Array.isArray(exp[k]) && exp[k].some(x => morts.includes(x))) maj["Expedition." + k] = exp[k].filter(x => !morts.includes(x)); });
        console.log(`🪦 [Camp] ${morts.length} mort(s) quitte(nt) le clan.`);
    }
    // (v488) Un personnage acheté (à son joueur) ou une recrue du clan (pour tous) arrive comme tel.
    manquants.forEach(h => {
        const a = CP.arriveeDuHeros(camp, h, maintenant);
        maj["Camp.Membres." + h.id] = a.membre;
        if (a.efface === "achat") maj["Camp.Achats_En_Attente." + h.joueur] = deleteField();
        if (a.efface === "recrutement") {
            maj["Camp.Recrutement_En_Cours"] = deleteField();
            lot.update(doc(db, "Personnages", h.id), { Libre_Pour_Tous: true });   // (v490) « tout le monde peut le jouer »
        }
        // (v490) Thémès aime aussi les héros arrivés après lui (le camp de la création de la partie naît sans eux).
        if (idT) lot.set(doc(db, PARTIES, p, "Liens", `${idT}~${h.id}`), CP.lienThemesVers(idT, h.id, maintenant));
    });
    lot.update(refPartie(p), maj);
    try { await lot.commit(); } catch (e) { console.warn("[Camp] Les nouveaux membres :", e); }
}
setInterval(rattraperMembres, 15000);

// LE CLAN EST-IL AU CAMP (pas d'expédition en route, le pion sur l'icône du camp) ? « Un RP dans
// le camp ne déclenche jamais de combat » (combat_rp.js, annoncerDetectionCombat).
export function auCamp() {
    const d = window.PARTIE_DATA || {};
    const pos = typeof window.positionGroupeBrute === "function" ? window.positionGroupeBrute() : d.Position_Groupe;
    return CP.groupeAuCamp(camp, pos, d.Expedition, TAILLE_ICONE_REGION);
}
// (v672) Nico : « quand une expédition a été lancée sans mon personnage, l'indiquer clairement dans le RP, mais laisser la
// possibilité à ce joueur de parler avec les membres du camp qui ne sont pas partis ». Rend le héros du joueur de ce poste
// resté au camp pendant qu'une expédition est en route ; null s'il en est, ou si aucune n'est partie.
export function resteAuCamp() {
    const e = (window.PARTIE_DATA || {}).Expedition;
    if (!camp || !e || !e.En_Cours) return null;
    const partis = partisPourDeBon();
    const miens = CP.personnagesDuJoueur(localStorage.getItem("ID_JOUEUR_COURANT") || "", window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || []);
    return miens.some(h => partis.includes(h.idPersonnage)) ? null : miens.find(h => h.actif !== false) || null;
}
// Ce que le narrateur sait du camp quand le clan y est (ia_master.js).
export function contexteMJ() {
    if (!auCamp()) return "";
    // (v533) Nico : « il faut bien stipuler que les joueurs sont dans le camp et en sécurité ».
    return `--- LE CAMP DU CLAN ---\nLes héros sont DANS le camp du clan nomade, EN SÉCURITÉ : des tentes, un feu, les membres du clan qui vaquent à leurs occupations. Ils flânent, parlent, s'occupent, se reposent. La région décrite plus haut n'est que le paysage autour du camp : les héros n'y sont pas, ils ne la traversent pas, et ses dangers (bêtes, brigands, créatures, intempéries graves) restent au-dehors — n'en fais surgir aucun dans le camp de toi-même.\nRÈGLE ABSOLUE : JAMAIS DE BAGARRE ENTRE MEMBRES DU CLAN (les héros et les membres du camp ne se battent pas entre eux : une dispute, une bousculade, des mots durs, mais jamais un combat). Si un joueur provoque lui-même un affrontement avec quelqu'un qui n'est pas du clan, ne l'empêche pas et ne le règle pas toi-même : le combat se jouera aux dés.${habitantsDuCamp()}`;
}
// (v507) Les noms du clan (ses membres et les héros des joueurs) : MIA_COMBAT ne lance jamais de combat entre eux.
export function nomsDuClan() {
    if (!camp) return [];
    return Object.keys(camp.Membres || {}).map(id => {
        const h = (window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || []).find(x => x && x.idPersonnage === id);
        return h ? [h.prenom, h.nom].filter(Boolean).join(" ").trim() : nomConnu(id);
    }).filter(Boolean);
}
// (v506) LES PNJ DU CLAN DANS LE RÉCIT (les fils invisibles, ia_master.js) : au camp, ses membres présents ; en
// expédition, ses suiveurs. Rend [{ id, fiche }] (leur fiche de PNJ), sans Thémès ni les héros des joueurs.
export async function pnjsDuRecit() {
    if (!camp) return [];
    const e = (window.PARTIE_DATA || {}).Expedition;
    const ids = auCamp() ? CP.presentsAuCampSeulement(camp, partisPourDeBon()) : (e && e.En_Cours ? (e.Suiveurs || []) : []);
    if (!ids.length) return [];
    const infos = await infosMembres();
    return ids.filter(id => !CP.estThemes(id, (camp.Membres || {})[id]) && infos[id] && !infos[id].heros && infos[id].fiche && infos[id].fiche.Nom_PNJ)
        .map(id => ({ id, fiche: { ...infos[id].fiche, idDoc: id } }));
}
// (v505) Nico : « le narrateur me dit qu'on a des artisans gobelins dans mon camp alors que non : il faut lui envoyer les
// personnages présents dans le camp ». Ceux qui y sont (pas ceux partis en expédition), et personne d'autre.
export function habitantsDuCamp() {
    if (!camp) return "";
    if (!Object.keys(dernieresInfos).length) infosMembres().catch(() => {});   // la prochaine fois, avec leurs métiers
    const ici = CP.presentsAuCampSeulement(camp, partisPourDeBon());
    const lignes = ici.map(id => {
        const mb = camp.Membres[id] || {}, i = dernieresInfos[id] || {}, f = i.fiche || {};
        const nom = i.nom || nomConnu(id) || mb.Nom || "";
        if (!nom) return "";
        const quoi = CP.estThemes(id, mb) ? "le narrateur du clan" : i.heros ? `héros${i.classe ? `, ${i.classe}` : ""}` : [i.occupation || f.Occupation, f.Race].filter(Boolean).join(", ");
        return `- ${nom}${quoi ? ` (${quoi})` : ""}`;
    }).filter(Boolean);
    return lignes.length ? `\nLES MEMBRES DU CLAN AU CAMP (ce sont les SEULS habitants du camp : n'invente ni artisans, ni gardes, ni marchands, ni autres membres) :\n${lignes.join("\n")}` : "";
}

// ---------------------------------------------------------------------
//  LES MEMBRES DU CAMP
// ---------------------------------------------------------------------
// (v532) Nico : « si l'expédition est montée mais pas partie (donc toujours au camp), les personnages peuvent encore
// apparaître dans le camp ». Ceux qui ont VRAIMENT quitté le camp : les membres d'une expédition en route seulement.
export const partisPourDeBon = () => { const e = (window.PARTIE_DATA || {}).Expedition; return e && e.En_Cours ? (e.Membres || []).slice() : []; };
// Ce qu'il faut savoir des membres : leurs caracs (les héros : Caracteristiques ; les PNJ :
// leur fiche, Caracs, 10 partout sinon), leur niveau, leur nom, leur portrait.
const cacheInfos = new Map();
async function lireDoc(col, id) {
    const c = cacheInfos.get(col + "/" + id);
    if (c && Date.now() - c.le < 30000) return c.d;
    let d = null;
    try { const s = await getDoc(doc(db, col, id)); d = s.exists() ? s.data() : null; } catch (e) {}
    cacheInfos.set(col + "/" + id, { d, le: Date.now() });
    return d;
}
// (v502) Les derniers noms lus (le narrateur, les missions : sans attendre la base).
let derniersNoms = {}, dernieresInfos = {};
export const nomConnu = (id) => derniersNoms[id] || ((camp && camp.Membres && camp.Membres[id]) || {}).Nom || "";
export const infoConnue = (id) => dernieresInfos[id] || null;
export async function infosMembres() {
    if (!camp) return {};
    const res = await infosMembresLues();
    Object.values(res).forEach(i => { if (i && i.id && i.nom) derniersNoms[i.id] = i.nom; if (i && i.id) dernieresInfos[i.id] = i; });
    return res;
}
// Le registre a déjà les portraits et niveaux des héros dans la partie.
// Ne pas doubler les lectures de caractéristiques qui démarrent en parallèle.
const infosRegistre = () => camp ? infosMembresLues(false) : Promise.resolve({});
async function infosMembresLues(avecCaracs = true, source = camp) {
    const persos = window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || [];
    const out = {};
    await Promise.all(Object.keys(source.Membres || {}).map(async (id) => {
        const mb = source.Membres[id] || {}, h = persos.find(x => x && x.idPersonnage === id);
        if (h && !h.librePourTous) {
            const caracs = (window.CARACS_PARTIE || {})[id] || (avecCaracs && await lireDoc("Caracteristiques", id)) || {};
            out[id] = { id, heros: true, joueur: h.idJoueur || "", nom: [h.prenom, h.nom].filter(Boolean).join(" ").trim() || mb.Nom || "", caracs,
                        niveau: Number(h.niveau) || 1, portrait: h.urlCloudinary || h.urlAvatarEquipe || h.urlPortraitReference || "", classe: h.classe || "" };
            return;
        }
        const f = await lireDoc("Monde_PNJ", id) || {};
        if (h) {   // (v490) un personnage du camp qu'un joueur a incarné : un PNJ du camp, dont la fiche d'aventurier dit les caracs et le niveau
            const caracs = (window.CARACS_PARTIE || {})[id] || (avecCaracs && await lireDoc("Caracteristiques", id)) || f.Caracs || {};
            out[id] = { id, heros: false, incarne: true, nom: f.Nom_PNJ || [h.prenom, h.nom].filter(Boolean).join(" ").trim() || mb.Nom || "", caracs,
                        niveau: Number(h.niveau) || 1, portrait: f.URL_Cloudinary || h.urlCloudinary || h.urlPortraitReference || "", occupation: f.Occupation || "", classe: h.classe || f.Classe || "", fiche: f };
            return;
        }
        out[id] = { id, heros: false, nom: f.Nom_PNJ || mb.Nom || "", caracs: f.Caracs || {}, niveau: Number(f.Niveau) || 1, portrait: f.URL_Cloudinary || "",
                    occupation: f.Occupation || "", classe: f.Classe || "", fiche: f };
    }));
    return out;
}
// ---------------------------------------------------------------------
//  LES JOURS QUI PASSENT (seul le voyage fait avancer le temps) : appelé par le poste qui a fait passer
//  le jour (voyage_groupe.js) ou par le calendrier DEV (app.js), sur l'état lu par leur transaction.
//  (v671) Plus de journée du camp : les jours comptés, l'expédition qui part, la guérison des héros.
// ---------------------------------------------------------------------
async function simulerJours(d, jours, depart = "") {
    const nouveaux = d.Camp ? jours.filter(o => !o.cle || o.cle !== d.Camp.Derniere_Journee) : [];
    if (!nouveaux.length) return null;
    const infos = await infosMembresLues(true, d.Camp), n = nouveaux.length;
    let exp = d.Expedition;
    if (depart) exp = CP.departExpedition(d, { maintenant: Date.now(), dateJeu: depart,
        caracsDe: id => infos[id]?.caracs || window.CARACS_PARTIE?.[id] || {} }) || exp;
    const enRoute = !!exp?.En_Cours, partis = enRoute ? exp.Membres || [] : [];
    const ecoules = (Number(d.Camp.Jours_Ecoules) || 0) + n;
    const maj = { "Camp.Jours_Ecoules": ecoules, "Camp.Derniere_Journee": nouveaux.at(-1).cle || "jour_" + ecoules };
    if (enRoute) maj.Expedition = { ...exp, Jours: (Number(exp.Jours) || 0) + n };
    // Les soins, seulement une fois la transaction validée (le calendrier DEV fait les siens, blessures_ui.js).
    return { maj, apres: async () => { if (!jours[0].calendrier) await guerirLesHeros(CP.guerisonDuJour(d.Camp, infos, partis), n); } };
}
// La guérison des héros : leurs blessures « jours ». (v496) Au camp seulement pour les blessures « de repos au camp » ;
// loin du camp, les autres (soinsHorsCamp).
async function guerirLesHeros({ soinsHeros, soinsHorsCamp }, jours) {
    const persos = window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || [];
    const guerir = async (id, n, horsCamp) => {
        const h = persos.find(y => y && y.idPersonnage === id);
        if (!h || typeof window.blessuresApresJours !== "function" || typeof window.blessuresDuPerso !== "function") return;
        const avant = window.blessuresDuPerso(h);
        if (!avant.some(b => (Number(b.jours) || 0) > 0)) return;
        const apres = window.blessuresApresJours(avant, n, { horsCamp });
        if (JSON.stringify(apres) === JSON.stringify(avant)) return;
        try { await updateDoc(doc(db, "Personnages", id), { Blessures: apres }); } catch (e) { console.warn("[Camp] Les blessures :", e); }
    };
    for (const id of Object.keys(soinsHeros)) await guerir(id, soinsHeros[id] * jours, false);
    for (const id of Object.keys(soinsHorsCamp)) await guerir(id, soinsHorsCamp[id] * jours, true);
}

// ---------------------------------------------------------------------
//  (v489) LA RÉPUTATION PAR RÉGION (étape 13) : l'écho des lieux, la jauge des pages de région, le narrateur.
// ---------------------------------------------------------------------
const nomDuGroupe = () => {
    const p = (window.LISTE_PARTIES_CACHE || []).find(x => x.id === idPartie());
    return (p && p.nom) || (window.PARTIE_DATA && window.PARTIE_DATA.Nom_Du_Groupe) || "Le clan";
};
export async function echoReputation(region, ecartLieu) {
    const p = idPartie(), n = Number(region);
    if (!p || !camp || !n || !Number(ecartLieu)) return null;
    let apres = null;
    try {
        await runTransaction(db, async (tx) => {
            const s = await tx.get(refPartie(p));
            const c = (s.exists() ? s.data() : {}).Camp;
            if (!c) return;
            apres = CP.echoReputation(CP.reputationRegion(c, n), ecartLieu);
            tx.update(refPartie(p), { ["Camp.Reputation_Regions." + n]: apres });
        });
    } catch (e) { console.warn("[Camp] La réputation de la région :", e); }
    if (apres !== null) console.log(`📣 [Camp] Réputation du clan dans la région ${n} : ${apres}.`);
    return apres;
}
export function contexteReputationMJ() {
    if (!camp) return "";
    const pos = typeof window.positionGroupeBrute === "function" ? window.positionGroupeBrute() : (window.PARTIE_DATA || {}).Position_Groupe;
    const n = Number((pos || {}).Region);
    if (!n) return "";
    return CP.contexteReputationRegion(nomDuGroupe(), ((window.CARTES_REGIONALES || {})[n] || {}).nom || "", CP.reputationRegion(camp, n));
}
// La page de gauche de chaque région : le nom du groupe, puis la jauge de sa réputation (grimoire_regions.js pose la place).
window.majReputationRegions = function () {
    document.querySelectorAll(".reputation-region[data-region]").forEach(el => {
        if (!camp) { el.innerHTML = ""; return; }
        const n = Number(el.dataset.region), v = CP.reputationRegion(camp, n);
        const sig = `${nomDuGroupe()}|${v}`;
        if (el.dataset.sig === sig) return;
        el.dataset.sig = sig;
        const gauche = v < 0 ? 50 + v / 2 : 50, largeur = Math.abs(v) / 2;
        el.innerHTML = `<span class="groupe-reputation-region">${String(nomDuGroupe()).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))}</span>
            <span class="jauge-reputation-region" title="Réputation ${v} (de −100 à +100)"><i class="${v < 0 ? "neg" : "pos"}" style="left:${gauche}%;width:${largeur}%"></i><b></b></span>
            <span class="mot-reputation-region">${CP.motReputationRegion(v)} <small>(${v > 0 ? "+" : ""}${v})</small></span>`;
    });
};

// (v484) THÉMÈS, LE NARRATEUR (étape 7) : ce que le narrateur reçoit dès que le clan a un camp (ia_master.js).
// (v502) Le clan reste du côté des héros (pour le narrateur, les missions et leur plan) : les noms de ses PNJ.
export const regleClanLoyal = () => {
    if (!camp) return "";
    if (!Object.keys(derniersNoms).length) infosMembres().catch(() => {});   // la prochaine fois, avec leurs noms
    return CP.REGLE_CLAN_LOYAL(Object.entries(camp.Membres || {}).filter(([id, m]) => m && m.Type !== "heros" && !CP.estThemes(id, m)).map(([id]) => nomConnu(id)).filter(Boolean));
};
export const consignesThemes = () => (camp ? `${CP.CONSIGNES_THEMES}\n- ${regleClanLoyal()}` : "");

// (v500) LES OUTILS DEV : des drachmes dans la caisse.
export async function ajouterAuCampDev(o = {}) {
    const p = idPartie();
    if (!p || !camp || !estDev()) return "Pas de camp (ou pas en mode DEV).";
    try {
        return await runTransaction(db, async (tx) => {
            const s = await tx.get(refPartie(p)), c = (s.exists() ? s.data() : {}).Camp;
            if (!c) return "Pas de camp.";
            tx.update(refPartie(p), { "Camp.Caisse": Math.max(0, (Number(c.Caisse) || 0) + (Number(o.caisse) || 0)) });
            return "";
        });
    } catch (e) { return "La base n'a pas répondu."; }
}
window.CAMP = { nomsDuClan, pnjsDuRecit, infoConnue, habitantsDuCamp, nomConnu, regleClanLoyal, ajouterAuCampDev, consignesThemes, echoReputation, contexteReputationMJ, lire: lireCamp, creerCampDev, creerCampAuto, rattraperMembres, REGION_DEPART, regles: CP, estDev, joueursConnectes, auCamp, contexteMJ,
                partisPourDeBon, resteAuCamp, placeDuCamp, infosMembres, infosRegistre, simulerJours };
