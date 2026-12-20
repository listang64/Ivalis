// =========================================================================
//  IVALIS — LES LIEUX CONNUS
//  Toutes les régions du monde sont publiques. Leurs compteurs et les fiches
//  ne contiennent que ce que le groupe a appris. Les cités ont une image
//  publique, les autres illustrations se débloquent à la première visite.
//  Rien que le registre de la partie (decouvertes.js) : jamais la fiche du narrateur (accroches, graines, secrets).
//  « Y aller » / « Chercher ce lieu » : la proposition de voyage habituelle (voyage_rp.js, le vote des joueurs
//  connectés) ; jamais un téléport (sauf l'outil DEV).
// =========================================================================
import { peindre } from "./lavis_lieux.js?v=1";
import { citeDe, imageCite } from "./cites_monde.js?v=5";
import { db } from "./firebase-config.js?v=2";
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import * as EX from "./exploration_pur.js?v=1";

const G = () => window.GRIMOIRE;
const DEC = () => window.DECOUVERTES || null;
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
const lieuxDuMonde = () => window.VILLAGES_REGIONAUX || {};
const partie = () => window.PARTIE_DATA || {};
const nomRegion = (n) => { const c = window.CARTES_REGIONALES?.[n] || window.CARTES_REGIONALES_DEFAUT?.[n]; return (c && c.nom) || (Number(n) > 0 ? `Région ${n}` : "Région inconnue"); };
const reduire = (url, l) => (url && globalThis.IMAGES ? globalThis.IMAGES.url(url, l) : url);   // (v566) le service des images

let pages = null, fiche = null, sig = "";
// La vue : une région choisie (ou toutes), une fiche ouverte, un bâtiment déplié ; la note d'un geste.
let regionAutomatique = true, verification = null;
const vue = { region: null, fiche: "", batiment: "", note: "" };
const batiments = new Map();

function creer() {
    if (pages) return pages;
    function page(cote, prefixe = "") {
        const feuille = document.createElement("div");
        feuille.className = `page-grimoire page-papier ${cote} page-fiches page-lieux`;
        feuille.id = "grimoire-lieux-" + prefixe + cote[0];
        feuille.addEventListener("error", event => {
            const img = event.target;
            if (!img.dataset?.secours) return;
            img.src = "images/lieux/" + img.dataset.secours;
            delete img.dataset.secours;
        }, true);
        return feuille;
    }
    pages = { g: page("gauche"), d: page("droite") };
    fiche = { g: page("gauche", "fiche-"), d: page("droite", "fiche-") };
    G().ecran().addEventListener("grimoire-page", ({ detail }) => {
        // Une relecture de StPageFlip lors de l'insertion des feuilles ou d'un
        // redimensionnement ne constitue pas un geste de retour.
        if (detail.relecture) return;
        if (surDoublePage(pages, detail.index)) {
            if (G().pagesLieux().length > 2) {
                vue.fiche = ""; vue.batiment = ""; vue.note = "";
                fermerEcoutes();
                // Laisser StPageFlip achever son geste avant d'enlever la fiche.
                requestAnimationFrame(() => { if (!vue.fiche && surDoublePage(pages)) poser(); });
            }
            precharger(entrees());
        } else if (surDoublePage(fiche, detail.index)) precharger(entrees());
        else suspendre();
    });
    return pages;
}
function surDoublePage(paire, index = G().page()) {
    const debut = G().indexDe(paire.g);
    return debut >= 0 && (index === debut || index === debut + 1);
}
function poser() {
    const g = G();
    if (!g || typeof g.definirLieux !== "function" || !g.enPartie()) return;
    creer();
    const feuilles = [pages.g, pages.d];
    if (vue.fiche || surDoublePage(fiche)) feuilles.push(fiche.g, fiche.d);
    const avant = g.pagesLieux();
    if (avant.length !== feuilles.length || feuilles.some((f, i) => avant[i] !== f)) g.definirLieux(feuilles);
}

// ---------------------------------------------------------------------
//  CE QUE LE GROUPE SAIT
// ---------------------------------------------------------------------
// Le camp suit la partie, sans créer de découverte permanente à chaque déplacement.
const ID_CAMP = "camp-du-clan";
const GRAVURE_CAMP = "img:v1797755377/Ivalis/Lieux/camp-gravure-640.png";
function entreeCamp() {
    const camp = window.CAMP?.lire?.(), p = camp?.Position;
    if (!p || camp.Deplacement?.En_Cours || !(Number(p.Region) > 0) ||
        !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    return { id: ID_CAMP, Region: p.Region, Position: p, Etat: "visite", Nom_Connu: "Camp",
        Description_Connue: "Les tentes du clan et le foyer de vos compagnons.",
        surPlace: window.CAMP.auCamp() };
}
function entrees() {
    const liste = DEC()?.liste?.() || [];
    const camp = entreeCamp();
    return camp ? [...liste, camp] : liste;
}
const nomDe = (e) => e.Nom_Connu || (lieuxDuMonde()[e.ID_Lieu || e.id] || {}).nom || "Lieu sans nom";
const reelDe = (e) => lieuxDuMonde()[e.ID_Lieu || e.id] || null;
const ici = () => partie().Lieu_Actuel || "";
const regionDuGroupe = () => Number((partie().Position_Groupe || {}).Region) || 0;
const departBloque = () => !!(verification || partie().Depart_Refuse || partie().IA_En_Cours);
const avisDepart = () => partie().Depart_Refuse ? window.VOYAGE_RP?.REFUS_DEPART :
    verification ? "Vérification du départ…" : "";
const voyageEnCours = () => { const v = partie().Voyage_Groupe; return !!(v && v.Id && v.Etat); };
// Les deux panoramas publics font exception à la règle de la première visite.
function imageDe(e) {
    if (e.id === ID_CAMP) return GRAVURE_CAMP;
    const cite = citeDe(e.ID_Lieu || e.id);
    if (cite) return imageCite(cite, reelDe(e)?.image);
    return e.Etat === "visite" ? reelDe(e)?.image || "" : "";
}
function joursJusqua(e) {
    if (EX.rangEtat(e.Etat) < 2 || !window.VOYAGE_RP || typeof window.VOYAGE_RP.estimerJours !== "function") return 0;
    if (ici() && ici() === (e.ID_Lieu || e.id)) return 0;
    const r = reelDe(e);
    try { return r ? window.VOYAGE_RP.estimerJours({ cibleId: r.id }) : (e.Position ? window.VOYAGE_RP.estimerJours({ position: e.Position }) : 0); }
    catch (er) { return 0; }
}
// Un zéro de l’estimateur indique une distance inconnue, sauf au lieu actuel.
function trajetRegistre(e) {
    const surPlace = e.id === ID_CAMP ? e.surPlace : ici() === (e.ID_Lieu || e.id);
    const jours = joursJusqua(e);
    return { e, surPlace, jours, distance: surPlace ? 0 : jours || Infinity };
}
// Les deux anciennes fiches urbaines font partie de leur région sur la carte.
const regionDe = n => ({ 4: 2, 9: 10 }[Number(n)] || Number(n) || 0);
const OBJECTIF_REGION = 20;
// Ordre des illustrations sur les trois planches de paysages et la planche de gravures.
const PAYSAGES = [
    [1, "Sous les frondaisons du berceau des Gobs, les contrebandiers empruntent les mêmes sentiers que les géants de la forêt."],
    [2, "Au pied du volcan, les villages de la vallée vivent à l’ombre de Volcanisse et de ses forges ankylars."],
    [3, "Les pentes escarpées du mont Pletia s’élèvent au-dessus de la mer. Les nuages en dérobent souvent le sommet."],
    [5, "Entre les dunes d’Etheria, les bivouacs des Éthérés se déplacent au gré des saisons. Les nomades humains leur disputent ces terres."],
    [6, "Dans cette forêt, berceau des Ophiors, de petites tribus humaines vivent au bord des cascades et pratiquent la magie de la nature."],
    [7, "Dans les ports de cette île neutre, les Ondari tiennent marché. Les Vargens y trouvent refuge loin des chasseurs du continent."],
    [8, "Au cœur d’Ivalis, les rochers des Doigts d’Atrium se dressent au-dessus des flots. La mer se faufile entre les îlots."],
    [10, "Des champs de blé s’étendent jusqu’à Arcaï, siège du Concordia magique. Des Gobs et des Ankylars réduits en esclavage les cultivent."],
    [11, "Les villages d’Aurelya entourent le lac aux vœux, où les Ondari viennent en pèlerinage. Les Vargens se cachent dans les bois."],
    [12, "Un dédale de récifs protège les équipages pirates des galères d’Arcaï et de Volcanisse lancées à leur poursuite."],
    [13, "Au nord, la brume se referme sur les îlots maudits. Des épaves affleurent entre les récifs."],
    [14, "De hauts sommets enneigés dominent les Terres givrées. Entre les montagnes, des lacs gelés bordent les forêts de sapins."]
];
const PLANCHES = [
    "img:v1797316234/Ivalis/Lieux/atlas-1-604.png", "img:v1797316238/Ivalis/Lieux/atlas-2-604.png",
    "img:v1797316239/Ivalis/Lieux/atlas-3-604.png"
];
const GRAVURES = globalThis.IMAGES.url("img:v1797316302/Ivalis/Lieux/gravures-604.png", { fondTransparent: true });
const indexRegion = new Map(PAYSAGES.map(([n], i) => [n, i]));
const titreRegion = n => nomRegion(n).replace(/^(?:la |le |les |l['’])/i, "").replace(/^./, c => c.toUpperCase()).replace(/^Vallée de souffre$/i, "Vallée de soufre");

export function regionsConnues(liste, regionGroupe, choisie) {
    const nombres = new Map();
    const ajouter = numero => {
        const n = regionDe(numero);
        if (n > 0 && !nombres.has(n)) nombres.set(n, 0);
        return n;
    };
    PAYSAGES.forEach(([n]) => ajouter(n));
    Object.keys(window.CARTES_REGIONALES || {}).forEach(ajouter);
    ajouter(regionGroupe);
    ajouter(choisie);
    for (const e of liste || []) {
        const n = ajouter(e.Region);
        if (n && e.id !== ID_CAMP) nombres.set(n, nombres.get(n) + 1);
    }
    return [...nombres].map(([numero, nombre]) => ({ numero, nom: titreRegion(numero), nombre }));
}
function etat() {
    const liste = entrees();
    const groupe = regionDe(regionDuGroupe());
    const regions = regionsConnues(liste, groupe, vue.region);
    if (regionAutomatique) {
        vue.region = liste.some(e => regionDe(e.Region) === groupe) ? groupe :
            regions.find(r => r.nombre)?.numero || regionDe(liste[0]?.Region) || groupe || regions[0].numero;
    }
    return { liste, regions };
}

const laurier = `<svg class="laurier-atlas" viewBox="0 0 46 70" fill="currentColor" aria-hidden="true">
    <path d="M44 68Q-3 50 16 9" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <path d="M14 15Q12 7 23 0Q23 11 14 15M11 24Q2 21 5 9Q14 15 11 24M12 25Q13 14 25 12Q21 23 12 25M11 35Q1 32 0 21Q10 26 11 35M13 36Q10 26 23 21Q21 32 13 36M17 46Q4 44 2 33Q12 35 17 46M17 45Q11 36 23 31Q23 42 17 45M24 55Q13 57 7 46Q18 47 24 55M24 54Q16 49 24 39Q30 49 24 54M34 62Q24 68 14 58Q27 56 34 62M34 61Q25 58 29 47Q38 51 34 61"/>
</svg>`;
const encadre = titre => laurier + titre + laurier;
const lyre = `<svg class="lyre-atlas" aria-hidden="true" viewBox="0 0 60 60" fill="currentColor">
  <path d="M8 5Q23 2 15 20C3 48 57 48 45 20Q37 2 52 5Q41 6 51 22Q64 41 35 49L40 55H20L25 49Q-4 41 9 22Q19 6 8 5Z"/>
  <path stroke="currentColor" stroke-width="2" d="M11 12H49 M20 12V39 M25 12V42 M30 12V42 M35 12V42 M40 12V39 M19 57H41"/>
</svg>`;
// Découpage de la planche de gravures en CSS. Un seul téléchargement pour les douze icônes et les deux frises.
function gravure(i) {
    const x = i < 0 ? 0 : [0, 422, 825][i % 3];
    const y = i === -2 ? 0 : i === -1 ? 219 : [418, 638, 849, 1050][Math.floor(i / 3)];
    const w = i < 0 ? 1254 : [420, 400, 429][i % 3], h = i === -2 ? 214 : i === -1 ? 193 : 201;
    return `<span aria-hidden="true" class="gravure-atlas"><img draggable="false" alt="" src="${GRAVURES}" data-secours="gravures.webp"
        style="width:${125400 / w}%;height:${125400 / h}%;left:${-100 * x / w}%;top:${-100 * y / h}%"></span>`;
}
const panoramas = PAYSAGES.map((_, i) => globalThis.IMAGES.url(PLANCHES[Math.floor(i / 4)], {
    rognage: { x: 0, y: [6, 319, 632, 946][i % 4], largeur: 1254, hauteur: 300 }
}));
function panoramaRegion(numero) {
    const i = indexRegion.get(numero) ?? 8;
    return `<img draggable="false" alt="" src="${echapper(panoramas[i])}" data-secours="paysage-${i}.jpg">`;
}

// Charger les mêmes variantes que celles du registre, y compris les autres
// régions. Seules les images déjà accessibles au groupe sont demandées.
let file = [], enCours = 0;
const demandes = new Set(), paysagesPrets = new Map();
function chargerSuite() {
    while (enCours < 4 && file.length) {
        const url = file.shift();
        if (demandes.has(url)) continue;
        demandes.add(url);
        enCours++;
        const image = new Image();
        image.fetchPriority = "low";
        image.decoding = "async";
        image.src = url;
        // Garder les douze paysages décodés. Les centaines de fiches possibles
        // restent dans le cache du navigateur sans immobiliser leur mémoire.
        image.decode().then(() => {
            if (demandes.has(url) && panoramas.includes(url)) paysagesPrets.set(url, image);
        }).catch(() => demandes.delete(url)).finally(() => {
            enCours--;
            chargerSuite();
        });
    }
}
function precharger(liste) {
    const lieux = liste.map(imageDe).filter(Boolean);
    file = [...panoramas, ...lieux.map(i => reduire(i, 360)), ornements, emblemes,
        ...lieux.filter(i => i !== GRAVURE_CAMP).map(i => reduire(i, 900))].filter(url => !demandes.has(url));
    chargerSuite();
}
function suspendre() {
    arreterLavis();
    file = [];
    demandes.clear();
    paysagesPrets.clear();
}

function htmlRegistreGauche(s) {
    const regionCamp = regionDe(s.liste.find(e => e.id === ID_CAMP)?.Region);
    const tente = `<svg class="tente-atlas" viewBox="0 0 28 24" role="img" aria-label="Camp du groupe">
        <path d="M2 21 12 4 21 21H2ZM12 4 19 6 26 20 21 21M10 1l2 3 2-3M7 21l5-12 5 12M12 9v12M1 18v4m25-5v5"/>
        <path fill="currentColor" d="M12 10l5 11h-5Z"/>
    </svg>`;
    const ligne = r => {
        const selection = r.numero === vue.region;
        const ici = r.numero === regionDe(regionDuGroupe()) ? " · Position du groupe" : "";
        return `<li><button type="button" class="region-lieux${selection ? " choisie" : ""}" data-action="lieux" data-li="region" data-region="${r.numero}"
          aria-pressed="${selection}" title="${echapper(r.nom + ici + (r.numero === regionCamp ? " · Camp du groupe" : ""))}">
          ${gravure(indexRegion.get(r.numero) ?? 8)}
          <b>${echapper(r.nom)}</b><span class="nombre-lieux">${r.numero === regionCamp ? tente : ""}${encadre(r.nombre + " / " + OBJECTIF_REGION)}</span>
          <span class="chevron-atlas" aria-hidden="true"></span></button></li>`;
    };
    return `<div class="contenu-page atlas page-lieux-gauche">
        <h2>${encadre("Lieux découverts")}</h2>
        <div class="temple-atlas">${gravure(-2)}</div>
        <div class="filets-atlas"><span>Régions explorées</span></div>
        <ul class="liste-regions-lieux defile-fiche">${s.regions.map(ligne).join("")}</ul>
        <div class="pied-atlas">
          <button type="button" data-action="lieux" data-li="region" data-region="0" aria-pressed="${!vue.region}">${lyre} Toutes les régions</button>
        </div>
      </div>`;
}
function ligneLieu({ e, surPlace, jours: j }) {
    const img = imageDe(e);
    const connu = EX.rangEtat(e.Etat) >= 2 && (reelDe(e) || e.Position);
    const note = (e.Etat !== "mentionne" && e.Description_Connue) || e.Indices?.[0]?.Texte || e.Type_Connu || "";
    const resume = String(note).trim().match(/^.{1,108}?[.!?…](?=\s|$)/u)?.[0]
        || (note.length > 108 ? note.slice(0, 108).replace(/\s+\S*$/, "") + "…" : note);
    const vignette = img ? `<img src="${echapper(reduire(img, 360))}" alt="" draggable="false" loading="lazy">` : '<span aria-hidden="true">?</span>';
    return `<li class="ligne-atlas">
        <button type="button" class="lieu-connu etat-${echapper(e.Etat)}" data-action="lieux" data-li="${e.id === ID_CAMP ? "camp" : "fiche"}" data-id="${echapper(e.id)}">
          <span class="vignette-lieu${img ? "" : " inconnue"}">${vignette}</span>
          <span class="texte-lieu"><b>${echapper(nomDe(e))}</b>${vue.region ? "" : `<small>${echapper(nomRegion(e.Region))}</small>`}
            <i>${echapper(resume)}</i></span>
        </button>
        <div class="trajet-atlas">${surPlace ? "<em>Sur place</em>" :
            `<button type="button" class="cartel-atlas" data-action="lieux" data-li="${connu ? "aller" : "chercher"}" data-id="${echapper(e.id)}"
                aria-label="${connu ? "Y aller" : "Chercher"} · ${echapper(nomDe(e))}"${voyageEnCours() || departBloque() ? " disabled" : ""}>${connu ? "Y aller" : "Chercher"}</button>
              <em>${j ? j + " jour" + (j > 1 ? "s" : "") : EX.NOMS_ETATS[e.Etat] || ""}</em>`}
        </div>
      </li>`;
}
function htmlRegistreDroite(s) {
    const region = s.regions.find(r => r.numero === vue.region);
    const l = s.liste.filter(e => !region || regionDe(e.Region) === vue.region)
        .map(trajetRegistre)
        .sort((a, b) => a.distance - b.distance || nomDe(a.e).localeCompare(nomDe(b.e), "fr"));
    const titre = region?.nom || "Ivalis";
    const texte = region ? PAYSAGES[indexRegion.get(vue.region)]?.[1] : "Tous les lieux dont le groupe a entendu parler au fil de ses voyages.";
    const vide = "Aucun lieu découvert pour le moment.";
    return `<div class="contenu-page atlas page-lieux-droite">
        <div class="panorama-atlas">
          ${panoramaRegion(vue.region)}
          <h2 class="${titre.length > 18 ? "long" : ""}">${encadre(echapper(titre))}</h2>
          <span class="cartel-atlas">Lieux découverts : ${region ? region.nombre + " / " + OBJECTIF_REGION : s.liste.filter(e => e.id !== ID_CAMP).length}</span>
        </div>
        ${texte ? `<p class="legende-atlas">${texte}</p>` : ""}
        <div class="filets-atlas"><span class="cartel-atlas">Lieux découverts</span></div>
        ${l.length ? `<ul class="liste-lieux defile-fiche">${l.map(ligneLieu).join("")}</ul>` :
          `<div class="vide-atlas">${gravure(indexRegion.get(vue.region) ?? 8)}<i>${vide}</i></div>`}
        <p class="message-lieux" aria-live="polite">${echapper(avisDepart() || (!vue.fiche && vue.note) || (voyageEnCours() ? "Un voyage est déjà en cours." : ""))}</p>
        <div class="vallee-atlas">${gravure(-1)}</div>
      </div>`;
}

// ---------------------------------------------------------------------
//  LA FICHE D'UN LIEU
// ---------------------------------------------------------------------
function htmlActions(e) {
    const id = e.ID_Lieu || e.id, r = reelDe(e), rang = EX.rangEtat(e.Etat);
    if (ici() && ici() === id) return `<p class="note-lieux">Le groupe y est.</p>`;
    const j = joursJusqua(e), occupe = voyageEnCours();
    const bouton = rang >= 2 && (r || e.Position)
        ? `<button type="button" class="cartel-atlas bouton-lieux" data-action="lieux" data-li="aller" data-id="${echapper(e.id)}"${occupe || departBloque() ? " disabled" : ""}>Y aller${j ? ` <small>(≈ ${j} jour${j > 1 ? "s" : ""})</small>` : ""}</button>`
        : `<button type="button" class="cartel-atlas bouton-lieux" data-action="lieux" data-li="chercher" data-id="${echapper(e.id)}"${occupe || departBloque() ? " disabled" : ""} title="Le groupe sait seulement qu'il existe : trois jours de recherche au plus, une fois sur place">Chercher ce lieu</button>`;
    const dev = estDev() && (r || e.Position)
        ? `<button type="button" class="bouton-dev-clan" data-action="lieux" data-li="teleporter" data-id="${echapper(e.id)}">Téléporter ici (DEV)</button>` : "";
    return `<div class="actions-lieux">${bouton}${occupe ? `<small class="note-lieux">Un voyage est déjà en cours.</small>` : ""}${dev}</div>`;
}
// Les deux planches sont téléchargées une fois pour toutes les fiches du livre.
const ornements = globalThis.IMAGES.url("img:v1797319794/Ivalis/Lieux/ornements-605.png", { fondTransparent: true });
const emblemes = globalThis.IMAGES.url("img:v1797319796/Ivalis/Lieux/emblemes-605.png");
function motif(i) {
    const x = i === -1 ? 0 : [0, 414, 818][i];
    const y = i === -1 ? 0 : 198;
    const w = i === -1 ? 1254 : [410, 404, 436][i], h = i === -1 ? 193 : 348;
    return extrait("motif-lieu", ornements, "ornements.webp", 1254, 1254, x, y, w, h);
}
function extrait(classe, src, secours, largeur, hauteur, x, y, w, h) {
    return `<span aria-hidden="true" class="${classe}"><img alt="" draggable="false" src="${src}" data-secours="${secours}"
        style="width:${100 * largeur / w}%;height:${100 * hauteur / h}%;left:${-100 * x / w}%;top:${-100 * y / h}%"></span>`;
}
function embleme(i) {
    return extrait("embleme-batiment", emblemes, "emblemes.webp", 1402, 1122,
        [22, 299, 575, 852, 1129][i % 5], [20, 295, 569, 840][Math.floor(i / 5)], 252, [252, 250, 246, 247][Math.floor(i / 5)]);
}
const pictogrammes = {
    Description: "M3 30Q7 24 11 15Q19 3 35 4L30 12L24 15L28 15Q21 27 9 25L6 31H18V33H2ZM8 25L27 9L11 21Z",
    Population: "M18 5a5 5 0 1 1 0 10a5 5 0 1 1 0-10 M7 11a4 4 0 1 1 0 8a4 4 0 1 1 0-8 M29 11a4 4 0 1 1 0 8a4 4 0 1 1 0-8 M10 30V24a8 8 0 0 1 16 0V30ZM1 29V25Q2 19 9 20L8 24V29ZM35 29V25Q34 19 27 20L28 24V29Z",
    "Sécurité": "M18 2Q25 7 33 7Q33 28 18 35Q3 28 3 7Q11 7 18 2ZM18 5L6 9Q6 24 18 32Q30 24 30 9ZM18 8L27 11Q26 23 18 29Z",
    Rumeurs: "M3 33L6 25C-7 12 10 2 19 4C42 5 41 30 15 29L11 28ZM9 14a2 2 0 1 0 .1 0M18 14a2 2 0 1 0 .1 0M27 14a2 2 0 1 0 .1 0"
};
function rubrique(titre) {
    return `<h3><svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${pictogrammes[titre]}"/></svg>${titre}</h3>`;
}
const grecque = '<span class="grecque-lieu" aria-hidden="true"></span>';
const coin = '<svg aria-hidden="true" class="coin-lieu" viewBox="0 0 40 40"><path fill="none" stroke="currentColor" stroke-width="2.3" d="M1 39V1H39M5 38V5H38M5 20H20V5M5 35H16V24H10V30H13M35 5V16H24V10H30V13M16 16H10V10H16Z"/></svg>';
function htmlFicheGauche(e) {
    const r = e.Etat === "visite" ? reelDe(e) : null;
    const indices = (e.Indices || []).filter(i => i?.Texte);
    const population = e.Population_Connue || r?.peuple || "";
    const securite = e.Securite_Connue || r?.securite || "";
    const renseignement = valeur => /^inconnu[e]?$/i.test(String(valeur).trim()) ? "" : echapper(valeur);
    const nom = nomDe(e);
    const identite = [EX.NOMS_ETATS[e.Etat], e.Type_Connu, e.Region && nomRegion(e.Region)].filter(Boolean);
    return `<div class="contenu-page atlas fiche-lieu page-lieux-gauche">
        <header class="frontispice-lieu">
          <h2 style="font-size:calc(${Math.max(4.2, Math.min(7.5, 151 / nom.length))} * var(--u))">${encadre(echapper(nom))}</h2>
          ${motif(-1)}${grecque}
        </header>
        <div class="dossier-lieu defile-fiche">
          <section class="description-lieu">${rubrique("Description")}
            <p>${echapper(e.Description_Connue || "")}</p>
            ${e.Alias?.length ? `<p><i>Aussi appelé ${e.Alias.map(echapper).join(", ")}</i></p>` : ""}
          </section>
          <section class="donnee-lieu">${rubrique("Population")}<p>${renseignement(population)}</p>${motif(0)}</section>
          <section class="donnee-lieu">${rubrique("Sécurité")}<p>${renseignement(securite)}</p>${motif(1)}</section>
          <section class="rumeurs-lieu">${rubrique("Rumeurs")}${motif(2)}
            <ul class="indices-lieu">${indices.map(i => `<li>${echapper(i.Texte)}</li>`).join("")}</ul>
          </section>
        </div>
        <div class="identite-lieu">${identite.map(echapper).join(" · ")}
          ${EX.rangEtat(e.Etat) < 2 ? "<br>Le groupe en a seulement entendu parler." : ""}</div>
        <div class="pied-fiche-lieu">
          <button type="button" class="cartel-atlas retour-lieux" data-action="lieux" data-li="registre">‹ Lieux découverts</button>
          ${htmlActions(e)}
        </div>
        <p class="message-lieux" aria-live="polite">${echapper(avisDepart() || vue.note)}</p>
        ${grecque}
      </div>`;
}
// Le type choisit uniquement l’emblème. Seule l’image du bâtiment enregistrée
// par le RP dans Monde_Batiment peut remplir la vignette.
const typesBatiment = [
    [/forge|forgeron/, 0], [/taverne|auberge|cabaret/, 1], [/temple|sanctuaire|autel/, 2],
    [/marche|bazar|boutique|echoppe/, 3], [/port|chantier naval|quai/, 4],
    [/oliv|jardin/, 5], [/soleil|phare/, 6], [/bain|therme/, 7], [/bibliotheque|ecole/, 8],
    [/palais|acropole/, 9], [/vin|chai|vigne/, 10], [/relais|poste/, 11], [/soin|hopital|gueris|apothicaire/, 12],
    [/moulin|ferme|grenier|boulanger/, 13], [/garde|caserne/, 14], [/peche/, 15],
    [/tribunal|conseil|justice/, 16], [/ecurie|hippodrome/, 17], [/fontaine|puits/, 18], [/oracle|lune/, 19]
];
function htmlFicheDroite(e) {
    const img = imageDe(e);
    const bats = e.Etat === "visite" ? (e.Batiments_Connus || []) : [];
    const utilises = new Set();
    function ligne(x) {
        const nom = x.Nom || "Bâtiment";
        const type = EX.normaliserNom(nom);
        const [, symbole] = typesBatiment.find(([re]) => re.test(type)) || [];
        let i = symbole ?? Array.from(x.Id).reduce((n,c) => (n * 31 + c.charCodeAt(0)) % 20, 0);
        while (utilises.has(i) && utilises.size < 20) i = (i + 1) % 20;
        utilises.add(i);
        return `<li class="ligne-atlas"><button type="button" class="batiment-lieu" data-action="lieux" data-li="batiment"
                data-id="${echapper(x.Id)}" aria-expanded="${vue.batiment === x.Id}">
            ${embleme(i)}
            <span class="texte-batiment"><b>${echapper(nom)}</b><span class="detail-batiment"></span></span>
            <span class="vue-batiment"></span>
        </button></li>`;
    }
    return `<div class="contenu-page atlas fiche-lieu page-lieux-droite">
        <div class="image-lieu${img ? "" : " inconnue"}">${img ? `<img src="${echapper(reduire(img, 900))}" alt="${echapper(nomDe(e))}" draggable="false">`
            : `<span aria-hidden="true">?</span><small>${e.Etat === "visite" ? "L'image du lieu n'est pas encore faite." : "Le groupe n'y est pas encore allé."}</small>`}
            ${coin.repeat(4)}
        </div>
        <h2 class="titre-batiments">${grecque}${encadre("Bâtiments du lieu")}${grecque}</h2>
        <ul class="batiments-lieu defile-fiche">${bats.map(ligne).join("")}</ul>
        ${grecque}
      </div>`;
}

// ---------------------------------------------------------------------
//  LE RENDU
// ---------------------------------------------------------------------
let finLavis;
function arreterLavis() {
    finLavis?.();
    finLavis = null;
}
function rendreRegistre(s, transition) {
    const avant = transition && (pages.d.querySelector(".lavis-lieu") || pages.d.querySelector(".panorama-atlas > img"));
    arreterLavis();
    const defilement = pages.g.querySelector(".liste-regions-lieux")?.scrollTop || 0;
    const liste = pages.d.querySelector(".liste-lieux");
    const haut = pages.d.dataset.region === String(vue.region) ? liste?.scrollTop || 0 : 0;
    pages.d.dataset.region = vue.region;
    pages.g.innerHTML = htmlRegistreGauche(s);
    pages.d.innerHTML = htmlRegistreDroite(s);
    pages.g.querySelector(".liste-regions-lieux").scrollTop = defilement;
    if (haut) pages.d.querySelector(".liste-lieux")?.scrollTo(0, haut);
    if (!transition) return;
    const image = pages.d.querySelector(".panorama-atlas > img");
    const prete = paysagesPrets.get(image.src);
    if (prete) {
        prete.alt = image.alt;
        prete.draggable = false;
        prete.dataset.secours = image.dataset.secours;
        image.replaceWith(prete);
    }
    finLavis = peindre(avant, prete || image);
}
function effacerFiche() {
    fermerEcoutes();
    if (!fiche) return;
    fiche.g.replaceChildren();
    fiche.d.replaceChildren();
    delete fiche.d.dataset.fiche;
}
function rendreFiche(e, transition) {
    const meme = fiche.d.dataset.fiche === e.id;
    const haut = meme ? fiche.d.querySelector(".batiments-lieu").scrollTop : 0;
    const gauche = meme ? fiche.g.querySelector(".dossier-lieu").scrollTop : 0;
    const avant = transition && fiche.d.querySelector(".image-lieu > img");
    fermerEcoutes();
    fiche.d.dataset.fiche = e.id;
    fiche.g.innerHTML = htmlFicheGauche(e);
    fiche.d.innerHTML = htmlFicheDroite(e);
    fiche.d.querySelector(".batiments-lieu").scrollTop = haut;
    fiche.g.querySelector(".dossier-lieu").scrollTop = gauche;
    fiche.d.querySelectorAll(".batiment-lieu").forEach(b => observation.observe(b));
    if (transition) finLavis = peindre(avant, fiche.d.querySelector(".image-lieu > img"));
}
function maj(force, transition = false) {
    if (!pages) return;
    const s = etat();
    const e = vue.fiche && s.liste.find(x => x.id === vue.fiche);
    if (vue.fiche && !e) {
        vue.fiche = "";
        effacerFiche();
        if (surDoublePage(fiche)) G().allerALaPage(() => G().indexDe(pages.g));
    }
    const signature = JSON.stringify([vue.region, vue.fiche, vue.note, s.liste, ici(), partie().Position_Groupe, voyageEnCours(), estDev()]);
    if (!force && signature === sig) return;
    sig = signature;
    const registreVisible = surDoublePage(pages), ficheVisible = surDoublePage(fiche);
    if ((registreVisible || ficheVisible) && !transition) precharger(s.liste);
    rendreRegistre(s, transition && registreVisible && !e);
    if (e) rendreFiche(e, transition && ficheVisible);
    poser();
}
// Garder les fiches et le défilement en place pendant la vérification.
function actualiserDepart() {
    for (const page of [pages?.d, fiche?.g]) {
        if (!page) continue;
        page.querySelectorAll('[data-li="aller"],[data-li="chercher"]').forEach(b => {
            b.disabled = departBloque() || voyageEnCours();
        });
        const note = page.querySelector(".message-lieux");
        if (note) note.textContent = avisDepart() || (page === (vue.fiche ? fiche.g : pages.d) ? vue.note : "");
    }
}
function noter(t) {
    vue.note = t || "";
    const n = (vue.fiche ? fiche.g : pages.d).querySelector(".message-lieux");
    if (n) n.textContent = avisDepart() || vue.note;
}
// Les bâtiments sont créés avant leur image. Observer les lignes visibles le
// temps que la vue arrive, puis conserver le résultat pour les rendus suivants.
const ecoutes = new Map();
function detacher(bouton) {
    ecoutes.get(bouton)?.();
    ecoutes.delete(bouton);
}
function fermerEcoutes() {
    observation.disconnect();
    ecoutes.forEach(arret => arret());
    ecoutes.clear();
}
const observation = new IntersectionObserver(entrees => {
    for (const {target, isIntersecting} of entrees) {
        if (!isIntersecting || !fiche.d.contains(target)) detacher(target);
        else suivreBatiment(target);
    }
});
function suivreBatiment(bouton) {
    if (ecoutes.has(bouton)) return;
    const id = bouton.dataset.id;
    const groupe = window.ID_PARTIE_COURANTE;
    const lieu = DEC().entree(vue.fiche)?.ID_Lieu || vue.fiche;
    const cle = JSON.stringify([groupe, lieu, id]);
    if (batiments.has(cle)) return illustrerBatiment(bouton, batiments.get(cle));
    const arret = onSnapshot(doc(db, "Monde_Batiment", id), s => {
        if (!fiche.d.contains(bouton) || groupe !== window.ID_PARTIE_COURANTE) return;
        const b = s.data();
        if (!b || (b.ID_Partie && b.ID_Partie !== groupe) || (b.ID_Lieu && b.ID_Lieu !== lieu)) return;
        const infos = { description: b.Description_Details || "", image: b.URL_Cloudinary || "" };
        illustrerBatiment(bouton, infos);
        if (infos.image) {
            batiments.set(cle, infos);
            detacher(bouton);
            observation.unobserve(bouton);
        }
    }, () => detacher(bouton));
    ecoutes.set(bouton, arret);
}
function illustrerBatiment(bouton, infos) {
    bouton.querySelector(".detail-batiment").textContent = infos.description;
    if (!infos.image) return;
    const image = new Image();
    image.alt = "";
    image.draggable = false;
    image.onload = () => bouton.querySelector(".vue-batiment").replaceChildren(image);
    image.src = reduire(infos.image, 640);
}

// ---------------------------------------------------------------------
//  LES GESTES
// ---------------------------------------------------------------------
export async function agir(cible) {
    const li = cible.dataset.li, id = cible.dataset.id || "";
    if (li === "region") {
        son();
        regionAutomatique = false;
        const region = regionDe(cible.dataset.region);
        if (region === vue.region) return;
        vue.region = region;
        vue.note = "";
        maj(true, true);
        return;
    }
    if (li === "registre") {
        son();
        G().allerALaPage(() => G().indexDe(pages.g));
        return;
    }
    if (li === "camp") {
        if (entreeCamp()) return window.CAMP_SCENE?.ouvrir();
        return;
    }
    if (li === "fiche") {
        if (!DEC()?.entree(id)) return;
        son();
        ouvrir({ fiche: id, depuisRegistre: true });
        return;
    }
    if (li === "batiment") {
        const boutons = [...fiche.d.querySelectorAll(".batiment-lieu")];
        const choix = boutons.find(b => b.dataset.id === id);
        if (!choix) return;
        son();
        vue.batiment = vue.batiment === id ? "" : id;
        boutons.forEach(b => b.setAttribute("aria-expanded", String(b.dataset.id === vue.batiment)));
        if (vue.batiment) {
            suivreBatiment(choix);
            choix.scrollIntoView({ block: "nearest" });
        }
        return;
    }
    const e = id === ID_CAMP ? entreeCamp() : DEC()?.entree(id);
    if (!e || (id === ID_CAMP && e.surPlace)) return;
    if (li === "aller" || li === "chercher") {
        son();
        if (!window.VOYAGE_RP || typeof window.VOYAGE_RP.voterDepart !== "function") return noter("Le voyage n'est pas prêt.");
        if (cible.disabled || departBloque() || voyageEnCours()) return;
        const demande = verification = {};
        vue.note = "";
        actualiserDepart();
        const o = id === ID_CAMP ? { mode: "retour_camp", nom: "le camp", source: "lieux", silencieux: true }
                : li === "aller" ? { mode: "aller", cibleId: e.ID_Lieu || e.id, nom: nomDe(e), source: "lieux", silencieux: true }
                                 : { mode: "chercher", cibleId: e.id, nom: nomDe(e), region: Number(e.Region) || 0, source: "lieux", silencieux: true };
        let r = null;
        try {
            r = await window.VOYAGE_RP.voterDepart(window.GRIMOIRE_RECIT?.messagesDepart(), o);
        } catch (er) { console.warn("[Lieux] Le voyage :", er); }
        if (demande !== verification) return;
        verification = null;
        actualiserDepart();
        if (!r) return noter("Le voyage n'a pas pu être proposé.");
        if (r.refus) return noter(partie().Depart_Refuse ? "" : r.refus);
        if (r.occupe) return noter("Un voyage est déjà en cours.");
        if (r.combat) return noter("Pas pendant un combat.");
        if (r.vote) window.GRIMOIRE_RECIT?.allerAuDepart();
        noter(r.vote ? "Le vote est lancé : chacun dit s'il est d'accord." : "Le groupe se met en route.");
        return;
    }
    if (li === "teleporter" && estDev()) {
        son();
        const r = reelDe(e), pos = r ? { Region: r.numero, x: r.x, y: r.y, Lieu: r.id } : (e.Position ? { ...e.Position, Lieu: "" } : null);
        if (!pos || typeof window.teleporterGroupe !== "function") return noter("Le téléport n'est pas prêt.");
        const ok = await window.teleporterGroupe(pos);
        noter(ok ? "Le groupe y est." : "Le téléport n'a pas pu se faire.");
        maj(true);
    }
}
// o = { region, fiche } : la double page s'ouvre sur le registre (le bouton Lieux), une région (la carte du monde),
// ou la fiche d'un lieu connu (une notification).
export function ouvrir(o = {}) {
    const g = G();
    if (!g || !g.enPartie || !g.enPartie()) return false;
    poser();
    if (!pages || !g.pagesLieux().length) return false;
    vue.fiche = o.fiche && DEC() && DEC().entree(o.fiche) ? o.fiche : "";
    vue.batiment = ""; vue.note = "";
    if (o.region !== undefined || vue.fiche) regionAutomatique = false;
    if (o.region !== undefined) vue.region = regionDe(o.region);
    else if (vue.fiche && !o.depuisRegistre) vue.region = regionDe(DEC().entree(vue.fiche)?.Region);
    maj(true, true);
    precharger(entrees());
    signaler(false);
    // L'index est résolu après l'insertion de la nouvelle double page.
    const cible = vue.fiche ? fiche : pages;
    g.allerALaPage(() => g.indexDe(cible.g));
    return true;
}
// Le signal discret d'une nouvelle découverte, sur l'onglet Lieux (éteint à l'ouverture de la page).
function signaler(oui) {
    const b = document.querySelector('.onglet-livre[data-onglet="lieux"]');
    if (b) b.classList.toggle("nouveaute", !!oui);
}
window.addEventListener("partie-courante-maj", () => { verification = null; regionAutomatique = true; vue.fiche = ""; vue.batiment = ""; vue.note = ""; sig = ""; suspendre(); effacerFiche(); batiments.clear(); });
window.addEventListener("lieu-decouvert", () => signaler(true));
window.addEventListener("zones-livre-maj", () => maj(true));
window.addEventListener("villages-regionaux-maj", () => maj(true));
window.addEventListener("cartes-regionales-maj", () => maj(true));
window.addEventListener("decouvertes-maj", () => { try { maj(); } catch (e) {} });

// La veille : en partie, la double page est dans le livre et suit le registre.
setInterval(() => {
    if (document.hidden) return;
    try { const g = G(); if (!g || !g.enPartie || !g.enPartie()) return; poser(); maj(); } catch (e) { console.warn("Le livre : les lieux connus", e); }
}, 1500);

window.GRIMOIRE_LIEUX = { ouvrir, agir, actualiserDepart, regionsConnues, titreRegion, maj: () => maj(true), vue: () => ({ ...vue }), pages: () => vue.fiche ? [fiche.g, fiche.d] : pages ? [pages.g, pages.d] : [] };
