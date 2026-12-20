// Le décor du camp et les transitions entre le livre et les feuilles.
// Les couches, du premier plan au plus éloigné (le document, « Le graphique du camp »).
// (v513) Nico : « les nouvelles images des couches du camp — il y a moins d'images qu'avant, c'est voulu » : cinq plans
// et le fond (1448 × 1086), compressés (q_auto,f_auto).
export const COUCHES = [
    globalThis.IMAGES.url("img:IMG_2324_ejucad.png"),
    globalThis.IMAGES.url("img:IMG_2325_rq1nho.png"),
    globalThis.IMAGES.url("img:IMG_2326_aqdbjf.png"),
    globalThis.IMAGES.url("img:IMG_2327_kbyh8f.png"),
    globalThis.IMAGES.url("img:IMG_2328_fi2lts.png"),
    globalThis.IMAGES.url("img:IMG_2329_mtrtvl.png")
];
const N = COUCHES.length;
const zCouche = (c) => (N + 1 - c) * 10;
// La hauteur sur la largeur de l'image (lue sur la première couche chargée ; un iPad en attendant).
let aspect = 1536 / 2048;

const $ = (id) => document.getElementById(id);
const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
const camp = () => (window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null);
let ouvert = false, edition = false, enTransition = false;

// ---------------------------------------------------------------------
//  L'ÉCRAN
// ---------------------------------------------------------------------
const ACTIONS = [
    ["conseil", "Former le conseil"], ["gestion", "Gestion du camp"],
    ["compagnons", "Compagnons"],
    ["entrainement", "Entraînement"], ["expedition", "Expédition"], ["deplacer", "Déplacer le camp"]
].map(([id, nom]) => ({ id, nom, icone: id, agir: () => agirCamp(id) }));
function construire() {
    let e = $("ecran-camp");
    if (e) return e;
    e = document.createElement("div");
    e.id = "ecran-camp";
    e.className = "ecran-camp";
    e.style.setProperty("--paysage-camp", `url("${COUCHES[N-1]}")`);
    e.innerHTML = `
      <div class="decor-camp" id="decor-camp">
        ${COUCHES.map((u, i) => `<img class="couche-camp" data-couche="${i + 1}" src="${u}" alt="" draggable="false" style="z-index:${zCouche(i + 1)}">`).join("")}
      </div>
      <p class="note-camp" id="note-camp" aria-live="polite"></p>
      <button type="button" class="dev-encarts-camp" data-camp="dev" aria-label="Outils du camp (DEV)" title="Outils du camp (DEV)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 2h3.4l.5 2.6c.7.2 1.3.5 1.9.9l2.3-1.3 2.4 2.4-1.3 2.3c.4.6.7 1.2.9 1.9l2.6.5v3.4l-2.6.5c-.2.7-.5 1.3-.9 1.9l1.3 2.3-2.4 2.4-2.3-1.3c-.6.4-1.2.7-1.9.9l-.5 2.6h-3.4l-.5-2.6c-.7-.2-1.3-.5-1.9-.9l-2.3 1.3-2.4-2.4 1.3-2.3c-.4-.6-.7-1.2-.9-1.9L2 13.7v-3.4l2.6-.5c.2-.7.5-1.3.9-1.9L4.2 5.6l2.4-2.4 2.3 1.3c.6-.4 1.2-.7 1.9-.9zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/></svg></button>
      <div class="outils-encarts-camp" id="outils-encarts-camp"></div>`;
    // (v494) Dans le même conteneur que le livre (en partie, l'écran de jeu) : sinon le livre, pris dans l'écran de jeu,
    // ne peut pas passer devant le camp pendant qu'il glisse, et la transition ne se voit pas.
    conteneurDuLivre().appendChild(e);
    e.addEventListener("click", surClic);
    window.addEventListener("resize", () => { if (ouvert) cadrer(); });
    e.querySelector(`.couche-camp[data-couche="${N}"]`).addEventListener("load", (ev) => {
        const img = ev.target;
        if (img.naturalWidth) { aspect = img.naturalHeight / img.naturalWidth; cadrer(); }
    });
    return e;
}
function conteneurDuLivre() { const g = $("ecran-grimoire"); return (g && g.parentNode) || document.body; }
// LE CADRAGE : bord à bord ; le bas collé au bas de l'écran (le haut tronqué s'il dépasse).
function cadrer() {
    const d = $("decor-camp");
    if (!d) return;
    const l = window.innerWidth, h = l * aspect;
    Object.assign(d.style, { width: l + "px", height: h + "px", left: "0px", top: (window.innerHeight - h) + "px" });
}

// ---------------------------------------------------------------------
//  LES TRANSITIONS
// ---------------------------------------------------------------------
const attendre = (ms) => new Promise(r => setTimeout(r, ms));
// Le livre entier (tout ce qui est posé sur la table) glisse vers le bas, ou remonte. La propriété
// `translate` ne touche pas aux `transform` déjà posés (le zoom de la scène, les marque-pages).
let glissements = [];
function glisserLivre(versLeBas) {
    const s = $("grimoire-scene");
    if (!s) return;
    if (versLeBas) {
        glissements.forEach(a => { try { a.cancel(); } catch (e) {} });
        glissements = [...s.children].filter(el => !el.classList.contains("grimoire-table") && typeof el.animate === "function")
            .map(el => el.animate([{ translate: "0 0" }, { translate: "0 120vh" }], { duration: GLISSE, easing: "cubic-bezier(0.5, 0, 0.75, 0.3)", fill: "forwards" }));
        return;
    }
    return Promise.all(glissements.map(async a => {
        try {
            a.updatePlaybackRate(1);
            a.reverse();
            await a.finished;
        } catch (e) { /* La sortie de partie annule les glissements. */ }
        finally { a.cancel(); }
    }));
}
// Attendre le décor pendant le fondu, puis glisser le livre au premier plan.
const FONDU = 600, GLISSE = 750, ATTENTE_IMAGES_MAX = 8000;
export async function ouvrir() {
    if (ouvert || enTransition) return false;
    if (!camp()) { noterLivre("Le camp n'existe pas encore."); return false; }
    enTransition = true;
    window.SOUS_MENU.actualiser();
    const e = construire();
    const g = $("ecran-grimoire");
    if (e.parentNode !== conteneurDuLivre()) conteneurDuLivre().appendChild(e);   // le livre a changé de conteneur (entrée en partie)
    son();
    const pret = precharger();
    if (g) g.classList.add("vers-le-camp");          // 1. l'écran derrière le livre devient noir
    await attendre(FONDU);
    await Promise.race([pret, attendre(ATTENTE_IMAGES_MAX)]);
    e.classList.add("affiche", "sans-fondu", "visible");   // le camp, prêt, sous le noir
    cadrer();
    if (g) g.classList.add("camp-dessous");          // 2. le noir s'efface : le camp apparaît, derrière le livre
    await attendre(FONDU);
    glisserLivre(true);                               // 3. puis le livre se baisse
    await attendre(GLISSE);
    if (g) g.classList.add("camp-ouvert");           // le livre parti ne retient plus rien
    e.classList.remove("sans-fondu");
    ouvert = true; enTransition = false;
    window.GRIMOIRE?.majMenuLivre();
    majBoutons();
    // (v502) Le conseil extraordinaire attendait que l'on vienne au camp (conseil.js, veiller).
    setTimeout(() => { try { if (window.CONSEIL && window.CONSEIL.veiller) window.CONSEIL.veiller(); } catch (err) {} }, 400);
    return true;
}
export async function fermer(puis) {
    if (!ouvert || enTransition) return false;
    enTransition = true;
    window.SOUS_MENU.afficher("camp");
    if (window.CAMP_FEUILLES?.ouvertes()) await window.CAMP_FEUILLES.fermer();
    const e = $("ecran-camp"), g = $("ecran-grimoire");
    quitterEdition();
    if (g) g.classList.remove("camp-ouvert");
    await glisserLivre(false);                        // 1. le livre remonte, devant le camp
    if (!ouvert || !enTransition) return false;
    glissements = [];
    ouvert = false;
    // 2. le camp s'efface dans le noir, le livre restant devant lui (v500 : sans camp-noir, le livre repassait sous le
    //    camp le temps du fondu : « il disparaît, réapparaît »).
    if (g) g.classList.add("camp-noir");
    // Le livre est en place. Le feuilletage et le fondu du décor se jouent ensemble.
    if (typeof puis === "function") { try { puis(); } catch (err) { console.error("[Camp] Retour au livre :", err); } }
    await attendre(FONDU);
    e.classList.add("sans-fondu");
    e.classList.remove("visible", "affiche");
    if (g) g.classList.remove("camp-dessous", "camp-noir");
    if (g) g.classList.remove("vers-le-camp");       // 3. l'écran derrière le livre revient
    await attendre(FONDU);
    enTransition = false;
    e.classList.remove("sans-fondu");
    window.SOUS_MENU.actualiser();
    return true;
}
// Seul le décor est nécessaire pour entrer au camp.
export function precharger() {
    const urls = COUCHES;
    return Promise.all(urls.map(u => new Promise(r => {
        const i = new Image();
        i.crossOrigin = "anonymous";
        i.onload = () => { (i.decode ? i.decode() : Promise.resolve()).catch(() => {}).then(r); };
        i.onerror = () => r();
        i.src = u;
    })));
}
let prechargeDe = "";
export async function prechargerEnFond() {
    const partie = window.ID_PARTIE_COURANTE || "";
    if (!partie || prechargeDe === partie || ouvert || enTransition || !camp()) return false;
    prechargeDe = partie;
    await precharger();
    return true;
}
function noterLivre(texte) {
    const n = $("grimoire-note-index");
    if (n) { n.textContent = texte; n.classList.add("visible"); setTimeout(() => n.classList.remove("visible"), 3000); }
}
function noter(texte) {
    const n = $("note-camp");
    if (!n) return;
    n.textContent = texte;
    n.classList.add("visible");
    clearTimeout(noter.t);
    noter.t = setTimeout(() => n.classList.remove("visible"), 3500);
}

function surClic(ev) {
    if (ev.target.closest("#feuilles-camp")) return;   // (v513) les feuilles ont leurs gestes (camp_feuilles.js)
    const b = ev.target.closest("[data-camp], [data-outil]");
    if (!b) return;
    if (b.dataset.outil) return outil(b.dataset.outil);
    return agirCamp(b.dataset.camp);
}
function agirCamp(quoi) {
    if (!ouvert || enTransition) return;
    // (v536) Les feuilles ouvertes et un bouton qui n'en a pas (le conseil, le déplacement) : elles redescendent.
    if ((quoi === "conseil" || quoi === "deplacer") && window.CAMP_FEUILLES && window.CAMP_FEUILLES.ouvertes && window.CAMP_FEUILLES.ouvertes()) window.CAMP_FEUILLES.fermer();
    if (quoi === "dev") { son(); return edition ? quitterEdition() : entrerEdition(); }
    if (quoi === "compagnons") { son(); return window.CAMP_FEUILLES.ouvrir("compagnons"); }
    // (v512) Gestion et Expédition sortent sur deux feuilles de parchemin, devant le camp (camp_feuilles.js).
    if (quoi === "gestion") { son(); if (!window.GESTION_CAMP) return noter("La gestion du camp se prépare.");
        if (window.CAMP_FEUILLES && window.CAMP_FEUILLES.ouvrir("gestion")) return; return fermer(() => window.GESTION_CAMP.ouvrir()); }
    // (v513) Nico : « un nouveau bouton Entraînement : deux feuilles de parchemin avec les pages combat actuelles du livre ».
    if (quoi === "entrainement") { son(); if (window.CAMP_FEUILLES && window.CAMP_FEUILLES.ouvrir("entrainement")) return;
        return fermer(() => { if (window.GRIMOIRE_COMBATS) window.GRIMOIRE_COMBATS.ouvrir(); }); }
    if (quoi === "expedition") { son(); if (window.CAMP_FEUILLES && window.CAMP_FEUILLES.ouvrir("expedition")) return; return fermer(() => { if (window.EXPEDITION && window.EXPEDITION.ouvrir) window.EXPEDITION.ouvrir(); else if (window.GRIMOIRE_GROUPE) window.GRIMOIRE_GROUPE.ouvrir(); }); }
    if (quoi === "conseil") {
        son();
        if (window.CONSEIL && window.CONSEIL.ouvrir) { const r = window.CONSEIL.peutOuvrir ? window.CONSEIL.peutOuvrir() : ""; if (r) return noter(r); return window.CONSEIL.ouvrir(); }
        return noter("Le conseil se prépare.");
    }
    if (quoi === "deplacer") {
        son();
        const r = window.DEPLACEMENT_CAMP && window.DEPLACEMENT_CAMP.peutDeplacer ? window.DEPLACEMENT_CAMP.peutDeplacer() : "Le conseil doit d'abord voter le déplacement du camp.";
        if (r) return noter(r);
        return fermer(() => window.DEPLACEMENT_CAMP.commencer());
    }
}
function majBoutons() {
    const e = $("ecran-camp");
    if (!e || !ouvert || enTransition) return;
    window.SOUS_MENU.afficher("camp", ACTIONS, window.CAMP_FEUILLES?.active());
    const dep = document.querySelector('#sous-menu-livre [data-camp="deplacer"]');
    const r = window.DEPLACEMENT_CAMP && window.DEPLACEMENT_CAMP.peutDeplacer ? window.DEPLACEMENT_CAMP.peutDeplacer() : "pas encore";
    if (dep) dep.classList.toggle("eteint", !!r);
    const dev = e.querySelector(".dev-encarts-camp");
    if (dev) dev.style.display = estDev() ? "block" : "none";
    if (edition && !estDev()) quitterEdition();
    const retour = e.querySelector('[data-outil="retour-camp"]');
    if (retour) retour.disabled = retourDemande || !window.EXPEDITION?.expedition()?.En_Cours;
}
function entrerEdition() { if (!estDev()) return; edition = true; majOutils(); }
function quitterEdition() { if (!edition) return; edition = false; majOutils(); }
let retourDemande = false;
function majOutils() {
    const z = $("outils-encarts-camp");
    if (!z) return;
    if (!edition) { z.innerHTML = ""; z.style.display = "none"; return; }
    z.style.display = "flex";
    z.innerHTML = `
        <button type="button" data-outil="retour-camp" ${retourDemande || !window.EXPEDITION?.expedition()?.En_Cours ? "disabled" : ""}>Forcer le retour au camp</button>
        <button type="button" data-outil="fermer">Fermer</button>`;
}
async function outil(quoi) {
    son();
    if (quoi === "fermer") return quitterEdition();
    if (quoi === "retour-camp") {
        if (!estDev() || !edition || retourDemande || !window.EXPEDITION?.expedition()?.En_Cours) return;
        if (!confirm("Téléporter le groupe au camp et terminer l’expédition en cours ? Le récit sera archivé.")) return;
        retourDemande = true;
        majBoutons();
        try {
            const r = await window.EXPEDITION.forcerRetourCampDev();
            if (!r?.retour) return noter(r?.refus || "Impossible de terminer l’expédition.");
            await fermer(() => window.GRIMOIRE_RECIT?.allerAuRecit());
        } finally {
            retourDemande = false;
            majBoutons();
        }
        return;
    }
}
function toutFermer() {
    window.SOUS_MENU.afficher("camp");
    window.CAMP_FEUILLES?.fermer(true);
    const e = $("ecran-camp"), g = $("ecran-grimoire");
    quitterEdition();
    if (e) e.classList.remove("visible", "affiche");
    if (g) g.classList.remove("vers-le-camp", "camp-dessous", "camp-ouvert", "camp-noir");
    glissements.forEach(a => { try { a.cancel(); } catch (err) {} });
    glissements = [];
    ouvert = false; enTransition = false;
}
setInterval(() => {
    if (!ouvert) return;
    if (!window.ID_PARTIE_COURANTE || !camp()) return toutFermer();
    if (document.hidden) return;
    majBoutons();
}, 1500);

window.CAMP_SCENE = { ouvrir, fermer, majBoutons, enTransition: () => enTransition, ouvert: () => ouvert,
    entrerEdition, quitterEdition, COUCHES, precharger, prechargerEnFond };
