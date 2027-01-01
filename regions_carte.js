// =========================================================================
//  IVALIS — LES RÉGIONS DE LA CARTE DU MONDE (v257)
// =========================================================================
//  Les régions du monde : des polygones, en coordonnées de la CARTE (3840 × 2160),
//  chacun avec un numéro unique. Une boîte qui a une action
//  (ACTIONS_REGIONS[numéro]) la joue au clic ; les autres laissent passer le
//  doigt. (v701) Elles ne s'éditent plus ici : les boîtes de la carte du livre
//  (grimoire_carte.js) les remplacent.
//
//  LA BASE : un seul document, Carte_Monde/Regions — { Regions: { "<n>": {
//  Numero, Points: [{ x, y }, …] } } }, écouté par tous les postes.
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const LARGEUR = 3840, HAUTEUR = 2160;
const CHEMIN = ["Carte_Monde", "Regions"];
const SVG_NS = "http://www.w3.org/2000/svg";

window.REGIONS_CARTE = window.REGIONS_CARTE || {};
window.ACTIONS_REGIONS = window.ACTIONS_REGIONS || {};

const ref = () => doc(db, ...CHEMIN);
// LE CHOIX D'UNE DESTINATION (v275, voyage_groupe.js) : le mode voyage, ou le
// téléport du DEV, sur la carte du monde — toute boîte se touche, et le clic
// choisit la région au lieu d'ouvrir sa carte.
const modeChoix = () => typeof window.modeChoixCarte === "function" && window.modeChoixCarte() === "monde";

// --- LA GÉOMÉTRIE ----------------------------------------------------------
// Le centre de gravité du polygone (là où s'écrit le numéro).
window.centreRegion = function(points) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < points.length; i++) {
        const p = points[i], q = points[(i + 1) % points.length];
        const f = p.x * q.y - q.x * p.y;
        a += f; cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
    }
    if (Math.abs(a) < 1e-6) {
        const n = points.length || 1;
        return { x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n };
    }
    return { x: cx / (3 * a), y: cy / (3 * a) };
};
// Un point de l'écran, en coordonnées de la carte.
window.pointCarteDepuisEcran = function(clientX, clientY) {
    const carte = document.getElementById("carte-fond-jeu");
    if (!carte) return { x: 0, y: 0 };
    const r = carte.getBoundingClientRect();
    return { x: (clientX - r.left) * LARGEUR / (r.width || LARGEUR), y: (clientY - r.top) * HAUTEUR / (r.height || HAUTEUR) };
};

// --- LA BASE ---------------------------------------------------------------
function lireDocument(data) {
    const regions = {};
    Object.entries((data && data.Regions) || {}).forEach(([cle, r]) => {
        const numero = Number((r && r.Numero) || cle);
        const points = Array.isArray(r && r.Points) ? r.Points.map(p => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 })) : [];
        if (numero > 0 && points.length >= 3) regions[numero] = { numero, points };
    });
    return regions;
}
function appliquerInstantane(data) {
    window.REGIONS_CARTE = lireDocument(data);
    window.dessinerRegions();
}
// Ce qu'un autre poste a écrit, tel que l'écoute le reçoit (et les bancs).
window.appliquerRegionsDeLaBase = (data) => appliquerInstantane(data || {});
// --- LE CLIC EN JEU --------------------------------------------------------
// Ce que fera chaque région, à venir : ACTIONS_REGIONS[numéro] = (numero) => {…}.
window.surClicRegion = function(numero) {
    if (modeChoix() && typeof window.surChoixRegionCarte === "function") return window.surChoixRegionCarte(numero);
    const action = window.ACTIONS_REGIONS[numero];
    if (typeof action !== "function") return false;
    try { action(numero); } catch (e) { console.error("Action de la région " + numero + " :", e); }
    return true;
};

// --- LE DESSIN -------------------------------------------------------------
function calque() {
    let svg = document.getElementById("calque-regions");
    if (!svg) {
        const carte = document.getElementById("carte-fond-jeu");
        if (!carte) return null;
        svg = document.createElementNS(SVG_NS, "svg");
        svg.id = "calque-regions";
        svg.setAttribute("viewBox", `0 0 ${LARGEUR} ${HAUTEUR}`);
        svg.setAttribute("preserveAspectRatio", "none");
        carte.appendChild(svg);
        // Le clic en jeu : seule une boîte qui a une action le reçoit (les autres
        // sont transparentes au doigt, voir style.css).
        svg.addEventListener("click", (e) => {
            const g = e.target.closest && e.target.closest(".region");
            if (g && window.surClicRegion(Number(g.getAttribute("data-numero")))) e.stopPropagation();
        });
    }
    return svg;
}
const el = (nom, attrs) => {
    const e = document.createElementNS(SVG_NS, nom);
    Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v));
    return e;
};

window.dessinerRegions = function() {
    const svg = calque();
    if (!svg) return;
    svg.classList.toggle("choix", modeChoix());
    svg.innerHTML = "";
    Object.values(window.REGIONS_CARTE).sort((a, b) => a.numero - b.numero).forEach(r => {
        const g = el("g", { class: "region" + (typeof window.ACTIONS_REGIONS[r.numero] === "function" ? " active" : ""),
                            "data-numero": r.numero });
        const pts = r.points.map(p => `${p.x},${p.y}`).join(" ");
        g.appendChild(el("polygon", { class: "region-forme", points: pts, "data-role": "forme" }));
        svg.appendChild(g);
    });
};

// Le mode DEV change (actualiserDevMode, app.js) : les autres modules s'y accrochent.
window.actualiserRegionsDev = () => window.dessinerRegions();

// --- AU CHARGEMENT ---------------------------------------------------------
(function demarrer() {
    const lancer = () => {
        window.actualiserRegionsDev();
        // La base n'est lisible qu'à un compte validé : derrière la porte du
        // joueur (porte_joueur.js, v259).
        const ecouter = () => {
            try {
                onSnapshot(ref(), (snap) => appliquerInstantane(snap && snap.exists() ? snap.data() : {}),
                           (e) => console.error("Régions de la carte :", e));
            } catch (e) { console.error("Régions de la carte :", e); }
        };
        if (window.PorteJoueur) window.PorteJoueur.quand(ecouter); else ecouter();
        let attente = null;
        window.addEventListener("resize", () => {
            if (attente) return;
            attente = requestAnimationFrame(() => { attente = null; window.dessinerRegions(); });
        });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", lancer);
    else lancer();
})();
