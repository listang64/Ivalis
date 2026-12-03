// =========================================================================
//  IVALIS — LES FEUILLES DU CAMP (v512)
// =========================================================================
//  Nico : « dans le camp, Gestion du camp et Expédition n'ouvrent plus le
//  livre. À la place, deux feuilles de parchemin, légèrement penchées mais pas
//  trop pour un effet naturel, avec le contenu actuel des pages. Les feuilles
//  apparaissent du bas de l'écran et montent ; pour refermer, elles
//  redescendent. Flâner dans le camp ouvre encore le livre. »
//
//  Les deux pages (grimoire_gestion.js, grimoire_groupe.js) s'écrivent sur les
//  feuilles le temps qu'elles sont sorties (surFeuilles / auLivre) : mêmes
//  dessins, mêmes gestes. Un geste qui mène au livre (une fiche, une
//  discussion, les fils invisibles, le choix d'une classe) range les feuilles,
//  referme le camp, puis se joue dans le livre ; « Revenir au camp » range
//  seulement les feuilles.
// =========================================================================

// (v513) Entraînement : les pages des combats du livre (grimoire_combats.js). Rejoindre un combat, l'arène : par le livre.
const MODULES = { gestion: () => window.GESTION_CAMP, expedition: () => window.GRIMOIRE_GROUPE, entrainement: () => window.GRIMOIRE_COMBATS };
const VERS_LE_LIVRE = { gestion: ["choisir-classe", "parler", "ame", "fiche"], groupe: ["heros", "revenir", "ame", "parler"], combats: ["combat-en-cours", "rejoindre", "arene"] };
const DUREE_MS = 600;
let etat = null;    // { quoi, el }

export const ouvertes = () => !!etat;

// (v520) Nico : « sur un écran large 4K, les feuilles un peu plus grosses ». Plafond de 640 px jusqu'à un écran de
// 1280 px de haut ; au-delà, la moitié de la hauteur (1080 px sur un 4K à 100 %). iPad et PC 1080p : inchangés.
// (v536) Nico : « dans le camp, baisse légèrement les pages, pour qu'elles ne soient pas au-dessus des boutons ». Les
// feuilles tiennent entre le bas des boutons du camp et le bas de l'écran (calées en bas, camp_scene.css).
function largeurFeuille() {
    const barre = document.querySelector("#ecran-camp .barre-camp"), rb = barre && barre.getBoundingClientRect();
    const haut = rb && rb.height ? rb.bottom + 14 : 0;
    const dispo = window.innerHeight * 0.98 - haut;
    const l = Math.min(window.innerWidth * 0.46, window.innerHeight * 0.86 * 0.76, Math.max(640, window.innerHeight * 0.5), dispo * 0.769);
    return Math.max(280, Math.round(l));
}
export function ouvrir(quoi) {
    const m = MODULES[quoi] && MODULES[quoi]();
    if (!m || typeof m.surFeuilles !== "function") return false;
    // (v536) Nico : « quand deux pages sont ouvertes, cliquer sur un autre bouton : les pages partent et les nouvelles
    // arrivent à leur place ». Les feuilles ouvertes redescendent ; puis (un autre bouton) les nouvelles montent.
    if (etat) {
        const avant = etat.quoi;
        fermer().then(() => { if (avant !== quoi && !etat) ouvrir(quoi); });
        return true;
    }
    const camp = document.getElementById("ecran-camp") || document.body;
    const el = document.createElement("div");
    el.className = "feuilles-camp";
    el.id = "feuilles-camp";
    el.dataset.quoi = quoi;
    const l = largeurFeuille();
    el.style.setProperty("--l", l + "px");
    el.style.setProperty("--u", (l / 100) + "px");
    // (v513) Nico : « ça s'assombrit, la croix apparaît, mais les pages n'apparaissent pas. » Les pages déjà posées
    // dans le livre portent les classes du tourne-page (stf__item : display none, --left, --simple…) : jamais recopiées.
    const classes = (typeof m.classesPages === "function" ? m.classesPages() : "page-papier page-fiches").split(/\s+/)
        .filter(c => c && !/^(page-grimoire|gauche|droite)$/.test(c) && !/^stf__/.test(c) && !/^--/.test(c)).join(" ");
    el.innerHTML = `<div class="voile-feuilles-camp" data-feuilles="fermer"></div>
        <div class="feuille-camp gauche"><div class="page-feuille-camp ${classes} gauche"></div></div>
        <div class="feuille-camp droite"><div class="page-feuille-camp ${classes} droite"></div></div>
        <button type="button" class="fermer-feuilles-camp" data-feuilles="fermer" aria-label="Ranger les feuilles">✕</button>`;
    camp.appendChild(el);
    const [g, d] = el.querySelectorAll(".page-feuille-camp");
    m.surFeuilles(g, d);
    if (typeof m.lireInfos === "function") Promise.resolve(m.lireInfos(true)).catch(() => {});
    if (quoi === "expedition" && typeof m.lire === "function") Promise.resolve(m.lire(true)).catch(() => {});
    el.addEventListener("click", (ev) => surClic(ev));
    etat = { quoi, el };
    void el.offsetWidth;   // posées hors champ, puis elles montent
    el.classList.add("sorties");
    return true;
}
export function fermer(net) {
    if (!etat) return Promise.resolve();
    const { quoi, el } = etat;
    etat = null;
    const m = MODULES[quoi] && MODULES[quoi]();
    el.classList.remove("sorties");
    return new Promise(r => setTimeout(() => {
        if (m && typeof m.auLivre === "function") m.auLivre();
        el.remove();
        r();
    }, net ? 0 : DUREE_MS));
}
function surClic(ev) {
    // (v513) Nico : « quand on clique en dehors des feuilles, ça les baisse » (le voile couvre tout l'écran, boutons
    // du camp compris ; camp_scene.js ne lit pas les clics des feuilles).
    if (ev.target.closest("[data-feuilles=fermer]")) { son(); fermer(); return; }
    const c = ev.target.closest("[data-action]");
    if (!c || c.disabled) return;
    const a = c.dataset.action, geste = c.dataset.gc || c.dataset.gp || c.dataset.cb || "";
    ev.stopPropagation();
    if ((a === "gestion" || a === "groupe") && geste === "camp") { son(); fermer(); return; }
    const local = { gestion: window.GESTION_CAMP, groupe: window.GRIMOIRE_GROUPE, combats: window.GRIMOIRE_COMBATS }[a];
    if (local && !(VERS_LE_LIVRE[a] || []).includes(geste)) { local.agir(c); return; }
    // Vers le livre : les feuilles redescendent, le camp se referme, puis le geste se joue dans le livre.
    const agir = () => {
        const cible = { gestion: window.GESTION_CAMP, groupe: window.GRIMOIRE_GROUPE, combats: window.GRIMOIRE_COMBATS, fiches: window.GRIMOIRE_FICHES, liens: window.GRIMOIRE_LIENS }[a];
        if (cible && typeof cible.agir === "function") cible.agir(c);
    };
    fermer().then(() => {
        if (window.CAMP_SCENE && typeof window.CAMP_SCENE.fermer === "function" && window.CAMP_SCENE.ouvert && window.CAMP_SCENE.ouvert()) window.CAMP_SCENE.fermer(agir);
        else agir();
    });
}
const son = () => { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); };
window.addEventListener("resize", () => {
    if (!etat) return;
    const l = largeurFeuille();
    etat.el.style.setProperty("--l", l + "px");
    etat.el.style.setProperty("--u", (l / 100) + "px");
});

window.CAMP_FEUILLES = { ouvrir, fermer, ouvertes };
