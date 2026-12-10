// =========================================================================
//  IVALIS — LES VILLAGES DES CARTES RÉGIONALES (v273) — MIA_VILLAGE
// =========================================================================
//  Nico : « générer de manière aléatoire des villages fixes sur la map
//  régionale. Quand on clique sur générer, ça met des pastilles rouges
//  semi-transparentes carrées, que l'on peut déplacer comme on veut. Quand on
//  valide : découpe de l'image en un carré (de la taille de la pastille),
//  envoyé à une nouvelle IA comme référence, qui dessine au centre, dans le
//  style de la map, un petit village antique, sans toucher aux bords — l'image
//  sera mise par-dessus la carte, au même endroit, pour donner l'illusion
//  qu'on a dessiné sur la map. Les villages sont aussi créés en lieux dans la
//  base, avec un nom, une description… qui respectent le lore. »
//
//  LES PASTILLES (DEV, popup du bouton rouge, sur une carte régionale) : un
//  nombre, « Générer les villages » ; chaque pastille tombe au hasard, loin
//  des bords et des autres villages ; on la déplace en la
//  glissant, son carré du coin haut droit règle sa taille.
//
//  LA CRÉATION (« Valider »), village après village, sous un grand
//  « Patientez » :
//    1. MIA_VILLAGE (le texte, Gemini) invente le village d'après le lore de la
//       région (lore_ivalis.js) : nom, description, sécurité, peuple, et ce
//       qu'on en voit d'en haut (en anglais, pour le dessin) ;
//    2. le carré est découpé dans l'image de la carte, agrandi à 1024 ;
//    3. MIA_VILLAGE (le dessin, OpenAI en retouche, qualité « low ») dessine le
//       village au centre, un masque lui laissant le cœur du carré ;
//    4. LES BORDS NE BOUGENT PAS : le modèle redessine toujours tout le carré.
//       On ne garde donc que son centre, en fondu vers des bords entièrement
//       transparents (la carte d'origine s'y voit telle quelle), et ses
//       couleurs sont accordées à celles de la carte autour (une couronne
//       mesurée des deux côtés) : pas de raccord visible ;
//    5. le calque part sur Cloudinary ; le lieu entre en base (Monde_Lieux),
//       rattaché à sa carte et à sa place.
//
//  EN JEU : le calque est posé sur la carte (plus de nuages régionaux pour le
//  cacher, v286) ; le survol dit son nom.
//
//  (v564) Nico : « vire tout ce qui était en rapport avec les map régionales » :
//  plus d'outils DEV (pastilles, création des villages, redessin, sélection,
//  suppression en cascade). Restent la lecture des lieux (VILLAGES_REGIONAUX),
//  leur calque et la fabrique des calques (fabriquerCalqueLieu, poi_creation.js).
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import {
    collection, onSnapshot, query, where
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const COLLECTION_LIEUX = "Monde_Lieux";
// v281 (Nico : « le dessin dans le carré doit prendre plus de place ») : le
// dessin occupe le carré presque entier (MASQUE_DESSIN) au lieu de son centre.
const MASQUE_DESSIN = 0.86;          // jusqu'où le modèle peint (distance « carrée arrondie » au centre)
const CALQUE_PLEIN = 0.8, CALQUE_FONDU = 0.97;   // le calque : plein, puis fondu vers le bord
const COTE_IA = 1024;                // le carré envoyé au dessin
const QUALITE_DESSIN = "low";        // Nico : « mets le low pour commencer »
const DOSSIER_CLOUDINARY = "Villages_Regions";
const SVG_NS = "http://www.w3.org/2000/svg";

const $ = (id) => document.getElementById(id);
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
const borne = (v, min, max) => Math.max(min, Math.min(max, v));
const lisse = (a, b, x) => { const t = borne((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const attendre = (ms) => new Promise(r => setTimeout(r, ms));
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
    el.querySelector(".apercu-lieu-image").src = v.image || "";
    el.querySelector(".apercu-lieu-nom").textContent = v.nom || "";
    el.querySelector(".apercu-lieu-type").textContent = v.type || "";
    el.classList.add("visible");
    if (typeof window.masquerTooltipLieu === "function") window.masquerTooltipLieu();
    return true;
};
// =========================================================================
//  MIA_VILLAGE
// =========================================================================
function lireCles() {
    const l = (k) => { try { return (localStorage.getItem(k) || "").trim(); } catch (e) { return ""; } };
    return { gemini: l("ivalis_GEMINI_API_KEY"), openai: l("ivalis_OPENAI_API_KEY"), cloudName: l("ivalis_CLOUDINARY_CLOUD_NAME"),
             cloudKey: l("ivalis_CLOUDINARY_API_KEY"), cloudSecret: l("ivalis_CLOUDINARY_API_SECRET") };
}
const clesManquantes = (cles) => [["gemini", "Gemini"], ["openai", "OpenAI"], ["cloudName", "Cloudinary (nom)"],
    ["cloudKey", "Cloudinary (clé)"], ["cloudSecret", "Cloudinary (secret)"]].filter(([k]) => !cles[k]).map(([, nom]) => nom);

// 2. LE CARRÉ, découpé dans l'image de la carte, agrandi au format du dessin.
async function decouper(urlImage, o) {
    const img = typeof window.chargerImageCarteRegionale === "function" ? await window.chargerImageCarteRegionale(urlImage) : null;
    if (!img) throw new Error("image de la carte introuvable");
    const H = img.naturalHeight, W = img.naturalWidth, cote = o.taille * H;
    const toile = document.createElement("canvas");
    toile.width = toile.height = COTE_IA;
    const ctx = toile.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, o.x * W - cote / 2, o.y * H - cote / 2, cote, cote, 0, 0, COTE_IA, COTE_IA);
    try { ctx.getImageData(0, 0, 1, 1); }
    catch (e) { throw new Error("l'image de la carte ne se laisse pas découper (CORS)"); }
    return { toile, cotePixels: cote };
}
// La distance « carrée arrondie » au centre : 0 au centre, 1 au milieu d'un bord.
const distanceCentre = (i, j, n) => {
    const dx = Math.abs((i + 0.5) / n * 2 - 1), dy = Math.abs((j + 0.5) / n * 2 - 1);
    return Math.pow(Math.pow(dx, 4) + Math.pow(dy, 4), 0.25);
};
// Le masque : transparent au cœur (le modèle y dessine), opaque autour.
function masqueCentre() {
    const n = COTE_IA, toile = document.createElement("canvas");
    toile.width = toile.height = n;
    const ctx = toile.getContext("2d"), img = ctx.createImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = (j * n + i) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = 0;
        img.data[k + 3] = distanceCentre(i, j, n) < MASQUE_DESSIN ? 0 : 255;
    }
    ctx.putImageData(img, 0, 0);
    return toile;
}
window.masqueCentreVillage = masqueCentre;
const enBlob = (toile) => new Promise((r) => toile.toBlob(b => r(b), "image/png"));

// 3. LE DESSIN (OpenAI, en retouche).
function promptImage(visuel, sujet) {
    return "This image is a square crop of a hand-painted fantasy region map. " +
        `Paint ${sujet || "a small ancient village"} in the CENTER of this image: ${visuel}. ` +
        "Match EXACTLY the existing art style of the map: the same painting technique, brush strokes, colors, lighting and texture, " +
        "and the same top-down, bird's-eye map perspective and scale as the surrounding terrain. " +
        "Make it fill most of the image, as large as the picture allows, leaving only a thin margin (about one tenth of the width) untouched on every side. " +
        "Do NOT modify, redraw or recolor anything near the borders: the edges must stay identical to the input image, " +
        "because this picture will be placed back over the map at the exact same position. " +
        "Blend it naturally into the terrain. No text, no labels, no border, no frame, no compass.";
}
window.promptImageVillage = promptImage;
async function dessinerVillage(cles, toileCarre, visuel, sujet) {
    const blobCarre = await enBlob(toileCarre), blobMasque = await enBlob(masqueCentre());
    const modeles = ["gpt-image-2", "gpt-image-1.5", "gpt-image-1"];
    const delais = [5000, 15000, 30000];
    let avecMasque = true, derniere = "";
    for (const modele of modeles) {
        for (let tentative = 0; tentative < 3; tentative++) {
            const form = new FormData();
            form.append("model", modele);
            form.append("prompt", promptImage(visuel, sujet));
            form.append("image[]", blobCarre, "carte.png");
            if (avecMasque) form.append("mask", blobMasque, "masque.png");
            form.append("n", "1");
            form.append("size", `${COTE_IA}x${COTE_IA}`);
            form.append("quality", QUALITE_DESSIN);
            form.append("output_format", "png");
            let statut = 0, texte = "";
            try {
                const rep = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { "Authorization": "Bearer " + cles.openai }, body: form });
                statut = rep.status; texte = await rep.text();
            } catch (e) { derniere = String(e); await attendre(delais[tentative]); continue; }
            derniere = texte.slice(0, 300);
            if (statut === 429 || texte.includes("Rate Limited")) { await attendre(delais[tentative]); continue; }
            // Un modèle qui refuse le masque : on le retire, on retente.
            if (statut === 400 && avecMasque && /mask/i.test(texte)) { avecMasque = false; tentative--; continue; }
            if (statut === 404 || texte.includes("model_not_found") || texte.includes("does not support")) break;
            let json = null;
            try { json = JSON.parse(texte); } catch (e) { /* réponse illisible */ }
            const b64 = json && json.data && json.data[0] && json.data[0].b64_json;
            if (b64) {
                const img = new Image();
                img.src = "data:image/png;base64," + b64;
                await img.decode();
                return img;
            }
            break;
        }
    }
    throw new Error("le dessin n'a pas abouti : " + derniere);
}

// 4. LE CALQUE : le centre du dessin, en fondu vers des bords transparents,
//    aux couleurs de la carte d'origine (mesurées sur une couronne).
window.composerCalqueVillage = function(dessin, toileCarre, coteFinal) {
    const n = COTE_IA;
    const lire = (source) => { const t = document.createElement("canvas"); t.width = t.height = n;
        const x = t.getContext("2d"); x.drawImage(source, 0, 0, n, n); return x.getImageData(0, 0, n, n); };
    const ia = lire(dessin), origine = toileCarre.getContext("2d").getImageData(0, 0, n, n);
    // L'accord des couleurs : la moyenne de la couronne (là où les deux images
    // doivent se rejoindre), canal par canal.
    const somme = [[0, 0, 0], [0, 0, 0]];
    let compte = 0;
    for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) {
        const d = distanceCentre(i, j, n);
        if (d < MASQUE_DESSIN + 0.02 || d > 0.99) continue;
        const k = (j * n + i) * 4;
        for (let c = 0; c < 3; c++) { somme[0][c] += ia.data[k + c]; somme[1][c] += origine.data[k + c]; }
        compte++;
    }
    const gain = [0, 1, 2].map(c => compte && somme[0][c] > 0 ? borne(somme[1][c] / somme[0][c], 0.8, 1.25) : 1);
    const sortie = new ImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = (j * n + i) * 4;
        for (let c = 0; c < 3; c++) sortie.data[k + c] = borne(Math.round(ia.data[k + c] * gain[c]), 0, 255);
        // Plein au centre, rien sur les bords : la carte d'origine y reste intacte.
        sortie.data[k + 3] = Math.round(255 * (1 - lisse(CALQUE_PLEIN, CALQUE_FONDU, distanceCentre(i, j, n))));
    }
    const grand = document.createElement("canvas");
    grand.width = grand.height = n;
    grand.getContext("2d").putImageData(sortie, 0, 0);
    const final = document.createElement("canvas");
    final.width = final.height = coteFinal;
    const ctx = final.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(grand, 0, 0, coteFinal, coteFinal);
    return { toile: final, gain };
};

// 5. CLOUDINARY (envoi signé, comme les autres MIA).
async function sha1(texte) {
    const tampon = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(texte));
    return Array.from(new Uint8Array(tampon)).map(b => b.toString(16).padStart(2, "0")).join("");
}
async function heberger(cles, toile) {
    const horodatage = Math.floor(Date.now() / 1000).toString();
    const form = new FormData();
    form.append("file", toile.toDataURL("image/png"));
    form.append("api_key", cles.cloudKey);
    form.append("timestamp", horodatage);
    form.append("folder", DOSSIER_CLOUDINARY);
    form.append("signature", await sha1(`folder=${DOSSIER_CLOUDINARY}&timestamp=${horodatage}${cles.cloudSecret}`));
    const rep = await fetch(`https://api.cloudinary.com/v1_1/${cles.cloudName}/image/upload`, { method: "POST", body: form });
    const json = await rep.json();
    if (!json || !json.secure_url) throw new Error("Cloudinary n'a pas accepté le calque");
    return json.secure_url.replace("/upload/", "/upload/q_auto,f_auto/");
}

// Le calque d'un carré : découpé, dessiné, composé, hébergé.
async function fabriquerCalque(cles, urlImage, o, visuel, sujet) {
    const { toile, cotePixels } = await decouper(urlImage, o);
    const dessin = await dessinerVillage(cles, toile, visuel, sujet);
    // Assez fin pour le zoom ×4 de la carte, sans dépasser le dessin.
    const coteFinal = Math.round(borne(cotePixels * 2, 256, COTE_IA));
    const { toile: calque } = window.composerCalqueVillage(dessin, toile, coteFinal);
    return heberger(cles, calque);
}

// LE CALQUE D'UN LIEU QUELCONQUE (v277, les POI, poi_creation.js) : la même
// fabrique, sur la carte d'une région qui n'est pas forcément ouverte.
window.fabriquerCalqueLieu = async function(o, visuel, sujet) {
    const c = lireCles();
    const manque = clesManquantes(c).filter(k => k !== "Gemini");
    if (manque.length) throw new Error("clés manquantes : " + manque.join(", "));
    const carte = (window.CARTES_REGIONALES || {})[Number(o.region)];
    if (!carte || !carte.image) throw new Error("pas d'image pour la carte " + o.region);
    const url = typeof window.urlImageCarteRegionale === "function" ? window.urlImageCarteRegionale(carte.image) : carte.image;
    return fabriquerCalque(c, url, o, visuel, sujet);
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
