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
const MODULES = { compagnons: () => window.GRIMOIRE_MEMBRES, gestion: () => window.GESTION_CAMP, expedition: () => window.GRIMOIRE_GROUPE, entrainement: () => window.GRIMOIRE_COMBATS };
const VERS_LE_LIVRE = { membres: ["liens", "fiche", "creer"], gestion: ["ame", "fiche"], groupe: ["heros", "revenir", "ame", "parler"], combats: ["combat-en-cours", "rejoindre", "arene"] };
const DUREE_MS = 600;
let etat = null;    // { quoi, el }

export const ouvertes = () => !!etat;

// (v520) Nico : « sur un écran large 4K, les feuilles un peu plus grosses ». Plafond de 640 px jusqu'à un écran de
// 1280 px de haut ; au-delà, la moitié de la hauteur (1080 px sur un 4K à 100 %). iPad et PC 1080p : inchangés.
// Réserver la hauteur finale de la frise même pendant son glissement.
function dimensionner(el) {
    const barre = document.getElementById("sous-menu-livre");
    const bas = barre ? barre.offsetTop + barre.offsetHeight : 0;
    el.style.setProperty("--bas-frise", bas + "px");
    const haut = bas + 14;
    const dispo = window.innerHeight * 0.98 - haut;
    const l = Math.min(window.innerWidth * 0.46, window.innerHeight * 0.86 * 0.76, Math.max(640, window.innerHeight * 0.5), dispo * 0.769);
    const largeur = Math.max(1, Math.floor(l));
    el.style.setProperty("--l", largeur + "px");
    el.style.setProperty("--u", (largeur / 100) + "px");
}
export function ouvrir(quoi) {
    const m = MODULES[quoi] && MODULES[quoi]();
    if (!m || typeof m.surFeuilles !== "function") return false;
    // (v536) Nico : « quand deux pages sont ouvertes, cliquer sur un autre bouton : les pages partent et les nouvelles
    // arrivent à leur place ». Les feuilles ouvertes redescendent ; puis (un autre bouton) les nouvelles montent.
    if (etat) {
        const avant = etat.quoi;
        fermer().then(() => { if (avant !== quoi && !etat && !window.CAMP_SCENE?.enTransition()) ouvrir(quoi); });
        return true;
    }
    const camp = document.getElementById("ecran-camp") || document.body;
    const el = document.createElement("div");
    el.className = "feuilles-camp";
    el.classList.toggle("papier-local", !!document.getElementById("ecran-grimoire")?.classList.contains("papier-local"));
    el.id = "feuilles-camp";
    el.dataset.quoi = quoi;
    dimensionner(el);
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
    window.CAMP_SCENE?.majBoutons();
    void el.offsetWidth;   // posées hors champ, puis elles montent
    el.classList.add("sorties");
    return true;
}
export function fermer(net) {
    if (!etat) return Promise.resolve();
    const { quoi, el } = etat;
    etat = null;
    window.CAMP_SCENE?.majBoutons();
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
    const a = c.dataset.action, geste = c.dataset.mb || c.dataset.gc || c.dataset.gp || c.dataset.cb || "";
    ev.stopPropagation();
    if ((a === "gestion" || a === "groupe") && geste === "camp") { son(); fermer(); return; }
    const local = { membres: window.GRIMOIRE_MEMBRES, gestion: window.GESTION_CAMP, groupe: window.GRIMOIRE_GROUPE, combats: window.GRIMOIRE_COMBATS }[a];
    if (local && !(VERS_LE_LIVRE[a] || []).includes(geste)) { local.agir(c); return; }
    // Vers le livre : les feuilles redescendent, le camp se referme, puis le geste se joue dans le livre.
    const agir = () => {
        const cible = local || { fiches: window.GRIMOIRE_FICHES, liens: window.GRIMOIRE_LIENS }[a];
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
    dimensionner(etat.el);
});

window.CAMP_FEUILLES = { ouvrir, fermer, ouvertes, active: () => etat?.quoi };
