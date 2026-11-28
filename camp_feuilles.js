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

const MODULES = { gestion: () => window.GESTION_CAMP, expedition: () => window.GRIMOIRE_GROUPE };
const VERS_LE_LIVRE = { gestion: ["choisir-classe", "parler", "ame", "fiche"], groupe: ["heros", "revenir", "ame", "parler"] };
const DUREE_MS = 600;
let etat = null;    // { quoi, el }

export const ouvertes = () => !!etat;

function largeurFeuille() {
    const l = Math.min(window.innerWidth * 0.46, window.innerHeight * 0.86 * 0.76, 640);
    return Math.max(280, Math.round(l));
}
export function ouvrir(quoi) {
    const m = MODULES[quoi] && MODULES[quoi]();
    if (!m || typeof m.surFeuilles !== "function") return false;
    if (etat) fermer(true);
    const camp = document.getElementById("ecran-camp") || document.body;
    const el = document.createElement("div");
    el.className = "feuilles-camp";
    el.id = "feuilles-camp";
    el.dataset.quoi = quoi;
    const l = largeurFeuille();
    el.style.setProperty("--l", l + "px");
    el.style.setProperty("--u", (l / 100) + "px");
    const classes = (typeof m.classesPages === "function" ? m.classesPages() : "page-papier page-fiches").replace(/\bpage-grimoire\b/, "").replace(/\b(gauche|droite)\b/g, "").trim();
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
    if (ev.target.closest("[data-feuilles=fermer]")) { son(); fermer(); return; }
    const c = ev.target.closest("[data-action]");
    if (!c || c.disabled) return;
    const a = c.dataset.action, geste = c.dataset.gc || c.dataset.gp || "";
    ev.stopPropagation();
    if ((a === "gestion" || a === "groupe") && geste === "camp") { son(); fermer(); return; }
    const local = { gestion: window.GESTION_CAMP, groupe: window.GRIMOIRE_GROUPE }[a];
    if (local && !(VERS_LE_LIVRE[a] || []).includes(geste)) { local.agir(c); return; }
    // Vers le livre : les feuilles redescendent, le camp se referme, puis le geste se joue dans le livre.
    const agir = () => {
        const cible = { gestion: window.GESTION_CAMP, groupe: window.GRIMOIRE_GROUPE, fiches: window.GRIMOIRE_FICHES, liens: window.GRIMOIRE_LIENS }[a];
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
