// Registre des lieux et affichage des anciens calques déjà enregistrés.
// Les nouveaux POI conservent leurs coordonnées et l'illustration du lieu.
import { db } from "./firebase-config.js?v=2";
import {
    collection, onSnapshot, query, where
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const COLLECTION_LIEUX = "Monde_Lieux";
const SVG_NS = "http://www.w3.org/2000/svg";

const $ = (id) => document.getElementById(id);
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
const carteOuverte = () => (typeof window.carteRegionaleOuverte === "function" ? window.carteRegionaleOuverte() : null);
const cadrage = () => (typeof window.cadrageCarteRegion === "function" ? window.cadrageCarteRegion() : null);

// --- L'ÉTAT ---------------------------------------------------------------
//  Toutes les positions en parts de l'image : x, y le CENTRE (part de la
//  largeur, de la hauteur), taille le CÔTÉ (part de la hauteur).
let villages = {};         // id → { id, numero, nom, description, securite, peuple, visuel, x, y, taille, calque }
window.VILLAGES_REGIONAUX = villages;

// --- LES VILLAGES DE LA BASE ---------------------------------------------
function lireVillage(id, d) {
    const pos = d.Position_Region || {};
    return { id, numero: Number(d.Carte_Regionale), nom: d.Nom_Du_Lieu || "Village", description: d.Description_Global || "",
             securite: d.Niveau_De_Securite || "Inconnue", peuple: d.Peuple_Dominant || "", visuel: d.Visuel_Village || "",
             x: Number(pos.x), y: Number(pos.y), taille: Number(pos.taille), calque: d.URL_Calque_Region || "",
             // Un calque d'avant v281 : son dessin au milieu d'un carré deux fois plus grand.
             plein: !!d.Calque_Plein,
             type: d.Type_Lieu || "Village", image: d.URL_Cloudinary || "",
             // (v563) D'où vient le lieu : un lieu du monde d'origine (connu de tous), ou né d'une partie (un POI, une mission,
             // l'éclaireur) — le registre des lieux connus (decouvertes.js) et le voyage RP (voyage_rp.js) le distinguent.
             origine: d.Origine || "", partie: d.ID_Partie || d.Decouvert_Par || "" };
}
// Ce que l'écoute (ou un banc) reçoit : [{ id, data }].
// (v564) La refonte des collections du monde (monde_service.js) : un lieu né d'une partie (un POI, une mission,
// l'éclaireur : ID_Partie) n'existe que pour elle ; les autres parties ne le voient plus. Le monde commun (sans partie)
// reste à tous. La liste brute est gardée : on refiltre quand la partie change (app.js, « partie-courante-maj »).
let brutVillages = [], partieFiltree = null;
const visiblePourLaPartie = (v) => !v.partie || v.partie === (window.ID_PARTIE_COURANTE || "");
function poserVillages() {
    partieFiltree = window.ID_PARTIE_COURANTE || "";
    Object.keys(villages).forEach(k => delete villages[k]);
    brutVillages.forEach(({ id, data }) => {
        const v = data && lireVillage(id, data);
        if (v && v.numero > 0 && Number.isFinite(v.x) && Number.isFinite(v.y) && v.taille > 0 && visiblePourLaPartie(v)) villages[id] = v;
    });
    dessiner();
    suivreBulleDuLieu();
}
window.appliquerVillagesDeLaBase = function(liste) {
    brutVillages = (liste || []).slice();
    poserVillages();
};
window.addEventListener("partie-courante-maj", () => { if ((window.ID_PARTIE_COURANTE || "") !== partieFiltree) poserVillages(); });
// Un lieu tout juste créé sur ce poste (un POI, v277) : sur la carte sans
// attendre l'écoute.
window.appliquerLieuLocal = function(id, data) {
    const v = data && lireVillage(id, data);
    if (!v || !(v.numero > 0) || !Number.isFinite(v.x) || !(v.taille > 0)) return null;
    villages[id] = v;
    dessiner();
    suivreBulleDuLieu();
    return v;
};
function suivreBulleDuLieu() {
    // Les lieux ont changé : qui les montre (le voyage, son POI) suit.
    try { window.dispatchEvent(new CustomEvent("villages-regionaux-maj")); } catch (e) { /* vieux navigateur */ }
}
const villagesDeLaCarte = (numero) => Object.values(villages).filter(v => v.numero === Number(numero));

// --- LE CALQUE À L'ÉCRAN ----------------------------------------------------
function calques() {
    const carte = $("carte-region");
    if (!carte) return {};
    let couche = $("carte-region-villages");
    if (!couche) {
        couche = document.createElement("div");
        couche.id = "carte-region-villages";
        couche.className = "carte-region-villages";
        // Sur l'image, sous tout le reste.
        const image = $("carte-region-image");
        carte.insertBefore(couche, image ? image.nextSibling : carte.firstChild);
    }
    return { couche };
}
// La place d'un carré, en pixels de l'image. Un lieu d'avant v281 (plein
// false) ne montre que le centre de son calque, à la même échelle : son carré
// est deux fois plus petit, son dessin garde sa taille.
const coteAffiche = (o) => (o.plein === false ? o.taille / 2 : o.taille);
window.coteAfficheLieu = coteAffiche;
function boite(o, c) {
    const cote = coteAffiche(o) * c.hauteur;
    return { gauche: o.x * c.largeur - cote / 2, haut: o.y * c.hauteur - cote / 2, cote };
}
function dessiner() {
    const numero = carteOuverte();
    const { couche } = calques();
    if (!couche) return;
    const c = cadrage();
    couche.innerHTML = "";
    if (!numero || !c || !c.largeur) return;
    const dev = estDev();
    couche.classList.toggle("dev", dev);
    villagesDeLaCarte(numero).forEach(v => {
        const b = boite(v, c);
        const el = elementVillage(v, b);
        brancherVillage(el, v);
        couche.appendChild(el);
    });
    // (v443) Le lieu de la mission de guilde en cours : un point d'interrogation doré.
    const mq = marqueDeMission(numero);
    if (mq) couche.appendChild(elementMarqueMission(mq, boite(mq, c)));
    // (v478) Le camp du clan nomade, sous le logo de la carte du monde (camp.js).
    const campIci = typeof window.elementCampCarte === "function" ? window.elementCampCarte(numero, c) : null;
    if (campIci) couche.appendChild(campIci);
}
window.dessinerVillagesRegion = dessiner;
// (v443) LE « ? » DORÉ DE LA MISSION (missions_guilde.js, marqueMission) : au-dessus de son
// lieu (ou de sa place, le temps que le lieu naisse), sur sa carte régionale.
function marqueDeMission(numero) {
    const M = window.MISSIONS_GUILDE;
    const mq = M && typeof M.marqueMission === "function" ? M.marqueMission() : null;
    return mq && Number(mq.Region) === Number(numero) ? { x: Number(mq.x), y: Number(mq.y), taille: Number(mq.taille) || 0.05, plein: true, lieu: mq.lieu } : null;
}
function elementMarqueMission(mq, b) {
    const el = document.createElement("div");
    el.className = "marque-mission-carte";
    el.title = "Le lieu de la mission";
    Object.assign(el.style, { left: b.gauche + "px", top: b.haut + "px", width: b.cote + "px", height: b.cote + "px" });
    // (en SVG : il suit la taille de sa boîte, sur la carte vivante comme sur les pages du livre)
    // (v450) « Dans le même style que le point d'exclamation des POI, et qu'il ne bouge pas » : le signe
    // seul, en Cinzel, l'or en dégradé du haut vers le bas, cerné de brun, son ombre et sa lueur (style.css,
    // .poi-voyage-signe) ; ni rond derrière, ni battement.
    el.innerHTML = `<svg class="marque-mission-signe" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="or-mission" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff6c2"/><stop offset="0.34" stop-color="#f7d35a"/><stop offset="0.62" stop-color="#d9a028"/><stop offset="1" stop-color="#8f5b0b"/></linearGradient></defs>
        <text x="50" y="86" text-anchor="middle" font-size="96" font-weight="700" fill="url(#or-mission)" stroke="#5a3608" stroke-width="2.2" paint-order="stroke">?</text></svg>`;
    return el;
}
window.marqueMissionRegion = marqueDeMission;
// Un lieu sur la carte : son dessin et son nom, dans sa boîte (en pixels de l'image).
// `o.differer` : l'adresse du dessin attend dans data-src (les pages du livre la posent
// à l'avance, v344) ; `o.suffixe` : des identifiants à part pour une copie.
function elementVillage(v, b, o) {
    const opts = o || {};
    const el = document.createElement("div");
    el.className = "village-region";
    el.dataset.id = v.id;
    Object.assign(el.style, { left: b.gauche + "px", top: b.haut + "px", width: b.cote + "px", height: b.cote + "px" });
    if (v.calque) {
        const img = document.createElement("img");
        img.className = "village-calque" + (v.plein ? "" : " ancien");
        img.alt = "";
        img.draggable = false;
        if (opts.differer) img.dataset.src = v.calque; else img.src = v.calque;
        el.appendChild(img);
    }
    el.appendChild(etiquette(v, b.cote, opts.suffixe));
    return el;
}
// (v344) LES LIEUX D'UNE CARTE, FIGÉS : la même couche que la carte vivante, pour une
// image de `largeur` × `hauteur` pixels, sans geste ni sélection. Les pages des
// régions du livre la portent : les lieux tournent avec elles (grimoire_regions.js).
// Tout y est en pourcentages de l'image (largeur / hauteur = `aspect`) : la couche suit
// la taille de sa page, même cachée (une page du livre n'a pas de taille hors de vue).
window.calqueVillagesFixe = function(numero, aspect, suffixe) {
    const couche = document.createElement("div");
    couche.className = "carte-region-villages";
    const c = { largeur: 1000 * (aspect || 1), hauteur: 1000 };
    const pct = (px, total) => (parseFloat(px) / total * 100).toFixed(4) + "%";
    villagesDeLaCarte(numero).forEach(v => {
        const b = boite(v, c), el = elementVillage(v, b, { differer: true, suffixe });
        Object.assign(el.style, { left: pct(el.style.left, c.largeur), top: pct(el.style.top, c.hauteur), width: pct(el.style.width, c.largeur), height: pct(el.style.height, c.hauteur) });
        const nom = el.querySelector(".village-nom");
        if (nom) Object.assign(nom.style, { left: pct(nom.style.left, b.cote), top: pct(nom.style.top, b.cote), width: pct(nom.style.width, b.cote), height: pct(nom.style.height, b.cote) });
        couche.appendChild(el);
    });
    // (v443) Le « ? » de la mission, aussi sur les pages du livre.
    const mq = marqueDeMission(numero);
    if (mq) {
        const b = boite(mq, c), el = elementMarqueMission(mq, b);
        Object.assign(el.style, { left: pct(el.style.left, c.largeur), top: pct(el.style.top, c.hauteur), width: pct(el.style.width, c.largeur), height: pct(el.style.height, c.hauteur) });
        couche.appendChild(el);
    }
    return couche;
};
// Ce qui change la couche d'une carte (pour ne la refaire qu'alors).
window.signatureVillagesCarte = (numero) => JSON.stringify([villagesDeLaCarte(numero).map(v => [v.id, v.nom, v.x, v.y, v.taille, v.plein, v.calque]), marqueDeMission(numero)]);

// LE NOM DU LIEU, sous son dessin (v281). Nico : « en écriture marron foncé,
// style plume sur parchemin, le nom du lieu en arc de cercle inversé sur le
// bas de l'image, en petit ; pour l'arc, des variations aléatoires, qui vont
// jusqu'à écrire droit ». La courbure vient du nom du lieu (toujours la même
// pour lui) : de l'arc franc à la ligne droite.
function hacher(texte) {
    let h = 2166136261;
    for (const ch of String(texte)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
}
function courbureEtiquette(id) {
    const u = (hacher(id) % 1000) / 1000;
    return Math.max(0, u * 1.3 - 0.3);           // un sur quatre environ : droit
}
window.courbureEtiquetteLieu = courbureEtiquette;
function etiquette(v, cote, suffixe) {
    // Assez large pour tout le nom (le long d'un chemin, ce qui dépasse ne
    // s'écrit pas) ; le creux de l'arc, au milieu, reste mesuré.
    const police = cote * 0.24;
    const largeur = Math.max(cote * 2.6, police * (0.56 * Array.from(String(v.nom || "")).length + 1.4));
    // v286 — Nico : « le nom des lieux plus vers le haut, afin qu'il soit dans
    // la partie basse du carré de découpe de l'image générée » : le creux de
    // l'arc tombe à 93 % du carré, ses bouts restent dans le bas (arc plus doux).
    const fleche = Math.min(courbureEtiquette(v.id) * largeur * 0.16, cote * 0.16);
    const base = police * 1.05, hauteur = base + fleche + police * 0.45;
    const haut = cote * 0.93 - base - fleche;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "village-nom");
    svg.setAttribute("viewBox", `0 0 ${largeur} ${hauteur}`);
    svg.setAttribute("aria-hidden", "true");
    Object.assign(svg.style, { left: ((cote - largeur) / 2) + "px", top: haut + "px", width: largeur + "px", height: hauteur + "px" });
    const idChemin = "arc-nom-" + String(v.id).replace(/[^a-zA-Z0-9_-]/g, "_") + (suffixe || "");
    // Un arc « inversé » (∪) : les bouts remontent, le milieu descend.
    svg.innerHTML = `<defs><path id="${idChemin}" d="M ${largeur * 0.04} ${base} Q ${largeur / 2} ${base + 2 * fleche} ${largeur * 0.96} ${base}"/></defs>`
        + `<text class="village-nom-texte" font-size="${police}"><textPath href="#${idChemin}" xlink:href="#${idChemin}" startOffset="50%" text-anchor="middle"></textPath></text>`;
    svg.querySelector("textPath").textContent = v.nom || "";
    return svg;
}

// Le survol dit le nom (comme les lieux de la carte du monde).
function brancherVillage(el, v) {
    el.addEventListener("pointerenter", (e) => {
        if (typeof window.afficherTooltipLieu !== "function") return;
        window.afficherTooltipLieu(v.nom, v.image || "", e);
    });
    el.addEventListener("pointermove", (e) => { if (typeof window.deplacerTooltipLieu === "function") window.deplacerTooltipLieu(e); });
    el.addEventListener("pointerleave", () => { if (typeof window.masquerTooltipLieu === "function") window.masquerTooltipLieu(); });
    el.addEventListener("pointerdown", (e) => {
        // Le mode voyage (ou le téléport) choisit le village.
        if (typeof window.modeChoixCarte === "function" && window.modeChoixCarte()) return;
        // Un toucher sur un lieu qui a son image l'ouvre (v277) ; la carte glisse
        // toujours (on ne retient pas le doigt).
        if (v.image) appuiApercu = { id: v.id, x: e.clientX, y: e.clientY };
    });
}
let appuiApercu = null;
window.addEventListener("pointerup", (e) => {
    if (appuiApercu) {
        const a = appuiApercu;
        appuiApercu = null;
        if (Math.hypot(e.clientX - a.x, e.clientY - a.y) <= 6 && villages[a.id]) {
            const v = villages[a.id];
            if (v.image) window.afficherApercuLieu(v);
        }
    }
});
// L'APERÇU D'UN LIEU (v277) : son image en grand, son nom et son type ; un
// toucher le ferme.
window.afficherApercuLieu = function(v) {
    let el = $("apercu-lieu");
    if (!el) {
        el = document.createElement("div");
        el.id = "apercu-lieu";
        el.className = "apercu-lieu";
        el.innerHTML = `<figure class="apercu-lieu-cadre"><img class="apercu-lieu-image" alt=""><figcaption><span class="apercu-lieu-nom"></span><span class="apercu-lieu-type"></span></figcaption></figure>`;
        el.addEventListener("click", () => { el.classList.remove("visible"); });
        document.body.appendChild(el);
    }
    if (!v) { el.classList.remove("visible"); return false; }
    el.querySelector(".apercu-lieu-image").src = globalThis.IMAGES.url(v.image) || "";
    el.querySelector(".apercu-lieu-nom").textContent = v.nom || "";
    el.querySelector(".apercu-lieu-type").textContent = v.type || "";
    el.classList.add("visible");
    if (typeof window.masquerTooltipLieu === "function") window.masquerTooltipLieu();
    return true;
};
// --- LE GRAND « PATIENTEZ » ---------------------------------------------------
function attente(visible, texte, detail) {
    let voile = $("attente-villages");
    if (!voile) {
        voile = document.createElement("div");
        voile.id = "attente-villages";
        voile.className = "attente-villages";
        voile.innerHTML = `<div class="attente-villages-texte"></div><div class="attente-villages-detail"></div>`;
        document.body.appendChild(voile);
    }
    voile.style.display = visible ? "flex" : "none";
    if (texte !== undefined) voile.querySelector(".attente-villages-texte").textContent = texte;
    if (detail !== undefined) voile.querySelector(".attente-villages-detail").textContent = detail;
}
window.afficherAttenteVillages = attente;

// --- AU CHARGEMENT ---------------------------------------------------------------
(function demarrer() {
    // La carte s'ouvre ou se ferme : ses villages viennent avec elle.
    window.addEventListener("carte-regionale", () => {
        if (typeof window.masquerTooltipLieu === "function") window.masquerTooltipLieu();
        dessiner();
    });
    window.addEventListener("resize", () => { if (carteOuverte()) requestAnimationFrame(dessiner); });
    const ecouter = () => {
        try {
            const q = query(collection(db, COLLECTION_LIEUX), where("Carte_Regionale", "in", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]));
            onSnapshot(q, (snap) => {
                const liste = [];
                snap.forEach(d => liste.push({ id: d.id, data: d.data() }));
                window.appliquerVillagesDeLaBase(liste);
            }, (e) => console.error("Villages des cartes régionales :", e));
        } catch (e) { console.error("Villages des cartes régionales :", e); }
    };
    if (window.PorteJoueur) window.PorteJoueur.quand(ecouter); else ecouter();
})();
