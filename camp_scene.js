// =========================================================================
//  IVALIS — LA PAGE DU CAMP (v480)
// =========================================================================
//  Le document « Ivalis — Le clan nomade » (CLAN_NOMADE.md, étape 3) :
//    · « Le camp » du sommaire : l'écran (l'image sous le livre) fait un fondu au
//      noir, puis du noir à l'image pleine page du camp ; en même temps le livre
//      entier glisse vers le bas et disparaît. Au retour, la transition inverse.
//    · L'image est une superposition de 9 couches (1 = le premier plan). Taillée
//      pour un iPad : ailleurs, bord à bord ; si elle dépasse en hauteur, le bas
//      reste collé au bas de l'écran et c'est le haut qui est tronqué.
//    · Les encarts (posés par Nico avec l'outil DEV) : des boîtes aux proportions
//      égales (carrées), chacune dans une couche (elle passe devant ou derrière
//      les couches du décor) ; trois encarts spéciaux pour le compagnon du
//      pisteur (sol gros, sol petit, airs). « Copier le code » les donne pour
//      toutes les parties futures (ENCARTS_DEFAUT).
//    · À chaque ouverture, les personnages présents au camp (héros principaux
//      compris, membres en expédition exclus) sont placés au hasard dans les
//      encarts, une de leurs deux images en scène tirée au hasard.
//    · Cliquer sur un personnage : la discussion privée, sauf sur le sien et sur
//      celui d'un autre joueur connecté.
//    · Les cinq boutons, écrits sur une aquarelle : Former le conseil, Gestion du
//      camp, Flâner dans le camp, Expédition, Déplacer le camp. Et le menu « Mon
//      héros principal ».
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, getDoc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import * as CP from "./camp_pur.js?v=32";

// Les couches, du premier plan au plus éloigné (le document, « Le graphique du camp »).
// (v513) Nico : « les nouvelles images des couches du camp — il y a moins d'images qu'avant, c'est voulu » : cinq plans
// et le fond (1448 × 1086), compressés (q_auto,f_auto).
export const COUCHES = [
    "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1795948437/IMG_2324_ejucad.png",
    "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1795948437/IMG_2325_rq1nho.png",
    "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1795948438/IMG_2326_aqdbjf.png",
    "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1795948438/IMG_2327_kbyh8f.png",
    "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1795948438/IMG_2328_fi2lts.png",
    "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1795948438/IMG_2329_mtrtvl.png"
];
const N = COUCHES.length;
// Un encart posé sur une couche qui n'existe plus (il y en avait 9) passe sur la plus éloignée.
const coucheDe = (e) => Math.min(N, Math.max(1, Number(e && e.couche) || 1));
const zCouche = (c) => (N + 1 - c) * 10;
// L'image de référence affichée dans un encart en mode DEV.
export const IMAGE_REFERENCE_ENCART = "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1795380914/E782C57D-531F-4D37-9FD3-21BFC7B95CAF_sf6vn2.png";
export const TYPES_ENCART = { perso: "Personnage", compagnon_gros: "Compagnon au sol (gros)", compagnon_petit: "Compagnon au sol (petit)", compagnon_air: "Compagnon dans les airs" };
// « COPIER LE CODE » : les encarts posés par Nico, collés ici, valent pour toutes les parties futures
// (la base, Carte_Livre/Camp_Encarts, passe devant tant qu'elle en a).
// (v534) Les encarts posés par Nico (le code copié du camp, collé tel quel).
export const ENCARTS_DEFAUT = {
  "1": { "x": -0.1154, "y": 0.4122, "cote": 0.4118, "couche": 2, "type": "perso" },
  "2": { "x": 0.0437, "y": 0.5656, "cote": 0.2415, "couche": 4, "type": "perso" },
  "3": { "x": 0.1974, "y": 0.6014, "cote": 0.1972, "couche": 5, "type": "perso" },
  "4": { "x": 0.5339, "y": 0.7215, "cote": 0.0909, "couche": 3, "type": "perso" },
  "5": { "x": 0.4647, "y": 0.7448, "cote": 0.0701, "couche": 9, "type": "perso" },
  "6": { "x": 0.3518, "y": 0.6876, "cote": 0.1154, "couche": 9, "type": "perso" },
  "7": { "x": 0.7234, "y": 0.434, "cote": 0.4008, "couche": 2, "type": "perso" },
  "8": { "x": 0.7193, "y": 0.5583, "cote": 0.2206, "couche": 7, "type": "perso" },
  "9": { "x": 0.6109, "y": 0.6243, "cote": 0.1795, "couche": 8, "type": "perso" },
  "10": { "x": 0.5786, "y": 0.6896, "cote": 0.118, "couche": 8, "type": "perso" },
  "11": { "x": 0.2526, "y": 0.626, "cote": 0.1805, "couche": 3, "type": "perso" },
  "12": { "x": 0.4053, "y": 0.7679, "cote": 0.1539, "couche": 1, "type": "compagnon_petit" },
  "13": { "x": 0.6102, "y": 0.3313, "cote": 0.0977, "couche": 3, "type": "compagnon_air" },
  "14": { "x": 0.4818, "y": 0.7241, "cote": 0.08, "couche": 9, "type": "compagnon_gros" }
};
// La hauteur sur la largeur de l'image (lue sur la première couche chargée ; un iPad en attendant).
let aspect = 1536 / 2048;

const $ = (id) => document.getElementById(id);
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
const moi = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
const camp = () => (window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null);
const refEncarts = () => doc(db, "Carte_Livre", "Camp_Encarts");

let encarts = { ...ENCARTS_DEFAUT }, prochainNumero = 1, ouvert = false, edition = false, selection = null, placement = {}, enTransition = false;
let personnages = {};   // id → { id, nom, joueur, fiche, images }

// ---------------------------------------------------------------------
//  L'ÉCRAN
// ---------------------------------------------------------------------
// (v513) Nico : « les images des boutons du camp » (le texte est peint dessus) ; « enlève Flâner dans le camp » ;
// « un nouveau bouton Entraînement ». Réduites (600 px de large au plus) et compressées.
const imageBouton = (v, n) => `https://res.cloudinary.com/dlkjq4kvg/image/upload/w_600,c_limit,q_auto,f_auto/${v}/${n}.png`;
const IMAGE_BOUTON_LIVRE = new URL("./images/bouton-livre-camp-v2.webp", import.meta.url).href;
const BOUTONS = [
    ["conseil", "Former le conseil", imageBouton("v1796076108", "IMG_2330_os3ddj")],
    ["gestion", "Gestion du camp", imageBouton("v1796076108", "IMG_2331_mbr9lq")],
    ["entrainement", "Entraînement", imageBouton("v1796076107", "IMG_2332_k5baly")],
    ["expedition", "Expédition", imageBouton("v1796076107", "IMG_2333_xzb7l9")],
    ["deplacer", "Déplacer le camp", imageBouton("v1796076107", "IMG_2334_k7wk9f")]
];
function construire() {
    let e = $("ecran-camp");
    if (e) return e;
    e = document.createElement("div");
    e.id = "ecran-camp";
    e.className = "ecran-camp";
    e.innerHTML = `
      <div class="decor-camp" id="decor-camp">
        ${COUCHES.map((u, i) => `<img class="couche-camp" data-couche="${i + 1}" src="${u}" alt="" draggable="false" style="z-index:${zCouche(i + 1)}">`).join("")}
        <div class="encarts-camp" id="encarts-camp"></div>
      </div>
      <div class="barre-camp">${BOUTONS.map(([id, t, img]) => `<button type="button" class="bouton-camp image-bouton-camp" data-camp="${id}" aria-label="${t}" title="${t}"><img src="${img}" alt="${t}" draggable="false"></button>`).join("")}</div>
      <button type="button" class="retour-livre-camp" data-camp="rp" title="Le livre (le récit en cours)" aria-label="Le livre">
        <img src="${IMAGE_BOUTON_LIVRE}" alt="" width="256" height="256" draggable="false">
      </button>
      <p class="note-camp" id="note-camp" aria-live="polite"></p>
      <!-- (v533) Nico : « le bouton Encarts DEV dans le camp : juste un petit rond, avec un engrenage rouge dedans ». -->
      <button type="button" class="dev-encarts-camp" data-camp="dev" aria-label="Encarts (DEV)" title="Encarts (DEV)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 2h3.4l.5 2.6c.7.2 1.3.5 1.9.9l2.3-1.3 2.4 2.4-1.3 2.3c.4.6.7 1.2.9 1.9l2.6.5v3.4l-2.6.5c-.2.7-.5 1.3-.9 1.9l1.3 2.3-2.4 2.4-2.3-1.3c-.6.4-1.2.7-1.9.9l-.5 2.6h-3.4l-.5-2.6c-.7-.2-1.3-.5-1.9-.9l-2.3 1.3-2.4-2.4 1.3-2.3c-.4-.6-.7-1.2-.9-1.9L2 13.7v-3.4l2.6-.5c.2-.7.5-1.3.9-1.9L4.2 5.6l2.4-2.4 2.3 1.3c.6-.4 1.2-.7 1.9-.9zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/></svg></button>
      <div class="outils-encarts-camp" id="outils-encarts-camp"></div>`;
    // (v494) Dans le même conteneur que le livre (en partie, l'écran de jeu) : sinon le livre, pris dans l'écran de jeu,
    // ne peut pas passer devant le camp pendant qu'il glisse, et la transition ne se voit pas.
    conteneurDuLivre().appendChild(e);
    e.addEventListener("click", surClic);
    e.addEventListener("pointerdown", surAppui);
    e.addEventListener("pointermove", surSurvol);
    window.addEventListener("pointermove", surGlisse);
    window.addEventListener("pointerup", surLache);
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
    dessinerEncarts();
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
            .map(el => el.animate([{ translate: "0 0" }, { translate: "0 120vh" }], { duration: 750, easing: "cubic-bezier(0.5, 0, 0.75, 0.3)", fill: "forwards" }));
        // (v557) Nico : « en allant au camp, fais glisser le bandeau du haut vers le haut, qu'il disparaisse en même temps
        // que le livre glisse » ; au retour, il redescend avec lui (la même animation, à l'envers).
        const menu = $("menu-livre");
        if (menu && typeof menu.animate === "function")
            glissements.push(menu.animate([{ translate: "0 0" }, { translate: "0 calc(-100% - 24px)" }], { duration: 750, easing: "cubic-bezier(0.5, 0, 0.75, 0.3)", fill: "forwards" }));
        return;
    }
    glissements.forEach(a => { try { a.updatePlaybackRate(1); a.reverse(); a.onfinish = () => { try { a.cancel(); } catch (e) {} }; } catch (e) {} });
    glissements = [];
}
// (v491) Nico : « l'écran derrière le livre devient noir en fondu, ensuite apparaît le camp, PUIS le livre se baisse.
// Et pareil dans l'autre sens. » Le livre passe devant le camp (vers-le-camp + camp-dessous) le temps de glisser ;
// les avatars se chargent pendant le noir.
// (v521) Nico : « en ouvrant le camp la première fois, les couches et les avatars se sont chargés devant mes yeux ». Toutes
// ces images passent déjà compressées (q_auto,f_auto) ; elles se chargent maintenant en fond dès la partie chargée
// (prechargerEnFond), et le noir attend jusqu'à 8 s qu'elles soient prêtes au lieu de 3.
const FONDU = 600, GLISSE = 750, ATTENTE_IMAGES_MAX = 8000;
export async function ouvrir() {
    if (ouvert || enTransition) return false;
    if (!camp()) { noterLivre("Le camp n'existe pas encore."); return false; }
    enTransition = true;
    ecouter();                                        // les encarts de la base : écoutés une fois la page ouverte (en partie)
    const e = construire();
    const g = $("ecran-grimoire");
    if (e.parentNode !== conteneurDuLivre()) conteneurDuLivre().appendChild(e);   // le livre a changé de conteneur (entrée en partie)
    son();
    const pret = preparerPersonnages().then(() => precharger()).catch(() => {});   // les avatars se chargent pendant le noir
    if (g) g.classList.add("vers-le-camp");          // 1. l'écran derrière le livre devient noir
    await attendre(FONDU);
    await Promise.race([pret, attendre(ATTENTE_IMAGES_MAX)]);
    e.classList.add("affiche", "sans-fondu", "visible");   // le camp, prêt, sous le noir
    cadrer();
    majBoutons();
    if (g) g.classList.add("camp-dessous");          // 2. le noir s'efface : le camp apparaît, derrière le livre
    await attendre(FONDU);
    glisserLivre(true);                               // 3. puis le livre se baisse
    await attendre(GLISSE);
    if (g) g.classList.add("camp-ouvert");           // le livre parti ne retient plus rien
    e.classList.remove("sans-fondu");
    ouvert = true; enTransition = false;
    // (v502) Le conseil extraordinaire attendait que l'on vienne au camp (conseil.js, veiller).
    setTimeout(() => { try { if (window.CONSEIL && window.CONSEIL.veiller) window.CONSEIL.veiller(); } catch (err) {} }, 400);
    return true;
}
export async function fermer(puis) {
    if (!ouvert || enTransition) return false;
    if (window.CAMP_FEUILLES && window.CAMP_FEUILLES.ouvertes()) await window.CAMP_FEUILLES.fermer();   // (v512)
    enTransition = true;
    const e = $("ecran-camp"), g = $("ecran-grimoire");
    quitterEdition();
    if (g) g.classList.remove("camp-ouvert");
    glisserLivre(false);                              // 1. le livre remonte, devant le camp
    await attendre(GLISSE);
    // 2. le camp s'efface dans le noir, le livre restant devant lui (v500 : sans camp-noir, le livre repassait sous le
    //    camp le temps du fondu : « il disparaît, réapparaît »).
    if (g) g.classList.add("camp-noir");
    await attendre(FONDU);
    e.classList.add("sans-fondu");
    e.classList.remove("visible", "affiche");
    if (g) g.classList.remove("camp-dessous", "camp-noir");
    if (g) g.classList.remove("vers-le-camp");       // 3. l'écran derrière le livre revient
    ouvert = false; enTransition = false;
    await attendre(FONDU);
    e.classList.remove("sans-fondu");
    if (typeof puis === "function") { try { puis(); } catch (err) { console.error("[Camp] Retour au livre :", err); } }
    return true;
}
// Les couches et les avatars placés : chargés et décodés avant d'apparaître.
export function precharger() {
    const urls = [...COUCHES, IMAGE_BOUTON_LIVRE, ...BOUTONS.map(b => b[2]), ...Object.values(placement).map(p => p && p.image).filter(Boolean)];
    return Promise.all(urls.map(u => new Promise(r => {
        const i = new Image();
        i.crossOrigin = "anonymous";
        i.onload = () => { (i.decode ? i.decode() : Promise.resolve()).catch(() => {}).then(r); };
        i.onerror = () => r();
        i.src = u;
    })));
}
// (v521) En fond, une fois par partie, quelques secondes après son chargement : les couches, les boutons et toutes les
// images des avatars du camp entrent dans le cache du navigateur avant la première ouverture.
let prechargeDe = "";
export async function prechargerEnFond() {
    const partie = window.ID_PARTIE_COURANTE || "";
    if (!partie || prechargeDe === partie || ouvert || enTransition || !camp()) return false;
    prechargeDe = partie;
    try { await preparerPersonnages(); } catch (e) {}
    if (ouvert || enTransition) return true;
    const images = Object.values(personnages).flatMap(p => p.images || []).concat(Object.values(placement).map(p => p && p.image).filter(Boolean));
    await Promise.all([...new Set([...COUCHES, ...BOUTONS.map(b => b[2]), ...images])].map(u => new Promise(r => {
        const i = new Image(); i.crossOrigin = "anonymous"; i.onload = i.onerror = () => r(); i.src = u;
    })));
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

// ---------------------------------------------------------------------
//  LES PERSONNAGES
// ---------------------------------------------------------------------
// (v491) Toute image du camp passe compressée (q_auto,f_auto), les anciennes comprises.
export const urlCamp = (u) => (/res\.cloudinary\.com\/.+\/upload\//.test(u || "") && !/\/upload\/([^/]*,)?q_auto/.test(u)) ? u.replace("/upload/", "/upload/q_auto,f_auto/") : u;
async function lireFiche(id) {
    try { const s = await getDoc(doc(db, "Monde_PNJ", id)); return s.exists() ? s.data() : null; } catch (e) { return null; }
}
export async function preparerPersonnages() {
    const c = camp();
    personnages = {};
    if (!c) { placement = {}; dessinerEncarts(); return; }
    const persos = (window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || []).filter(h => h && h.idPersonnage && !h.estIllusion && !h.estMonstre && h.statut !== "Mort");
    const choix = (window.PARTIE_DATA || {}).Heros_Principaux || {};
    const principaux = [...new Set(persos.map(h => h.idJoueur).filter(Boolean))].map(j => CP.herosPrincipal(j, persos, choix));
    // (v532) Une expédition montée mais pas partie est encore au camp : ses membres y restent visibles.
    const exp = (window.PARTIE_DATA || {}).Expedition || {}, partis = exp.En_Cours ? (exp.Membres || []) : [];
    const ids = CP.presentsAuCamp(c, principaux, partis);
    const compagnons = [];
    for (const id of ids) {
        const h = persos.find(x => x.idPersonnage === id);
        if (h && !h.librePourTous) {   // (v490) un personnage du camp incarné reste un PNJ du camp (on lui parle)
            // Le héros principal d'un autre joueur est « le personnage d'un autre joueur » ; ses autres
            // personnages, non joués, vivent au camp « traités comme des PNJ ». Les siens : jamais de discussion.
            const joueur = h.idJoueur && (h.idJoueur === moi() || principaux.includes(id)) ? h.idJoueur : "";
            personnages[id] = { id, nom: [h.prenom, h.nom].filter(Boolean).join(" ").trim(), joueur, images: (h.imagesCamp || []).map(i => i && i.url).filter(Boolean).map(urlCamp),
                                fiche: { Nom_PNJ: h.prenom || "", Race: h.race || "", URL_Cloudinary: h.urlCloudinary || h.urlPortraitReference || "" } };
            if (h.compagnon && !h.compagnon.mort && h.compagnon.image) compagnons.push({ id: "COMPAGNON_" + id, gabarit: h.compagnon.gabarit, image: urlCamp(h.compagnon.image) });
            continue;
        }
        const f = await lireFiche(id);
        if (!f || f.Statut === "Mort") continue;
        personnages[id] = { id, nom: f.Nom_PNJ || "", joueur: "", images: (f.Images_Camp || []).map(i => i && i.url).filter(Boolean).map(urlCamp), fiche: f };
    }
    placement = CP.placerAuCamp(encarts, Object.values(personnages), compagnons);
    dessinerEncarts();
}

// LES ENCARTS : en jeu, les personnages placés ; en DEV, les boîtes colorées.
const couleurEncart = (n) => `hsla(${(Number(n) * 67) % 360}, 75%, 50%, 0.35)`;
function dessinerEncarts() {
    const zone = $("encarts-camp"), d = $("decor-camp");
    if (!zone || !d) return;
    const L = d.clientWidth, H = d.clientHeight;
    zone.innerHTML = Object.keys(encarts).map(n => {
        const e = encarts[n];
        const cote = e.cote * L, couche = coucheDe(e);
        const style = `left:${e.x * L}px;top:${e.y * H}px;width:${cote}px;height:${cote}px;z-index:${zCouche(couche) + 5}`;
        if (edition) {
            return `<div class="encart-camp edition${selection === n ? " choisi" : ""}" data-encart="${n}" style="${style};background:${couleurEncart(n)}">
                <img class="reference-encart" src="${IMAGE_REFERENCE_ENCART}" alt="" draggable="false">
                <span class="etiquette-encart">${n} · couche ${couche}${(e.type || "perso") !== "perso" ? " · " + echapper(TYPES_ENCART[e.type] || e.type) : ""}</span>
                <span class="poignee-encart" data-poignee="${n}"></span></div>`;
        }
        const p = placement[n];
        if (!p) return "";
        const qui = personnages[p.id] || {};
        // (v491) Une ombre légère au pied (un dégradé, sans filtre) ; le clic se juge au pixel (toucherPerso).
        return `<div class="encart-camp" style="${style}" data-z="${zCouche(couche) + 5}"><div class="perso-camp${p.compagnon ? " compagnon" : ""}" data-perso="${echapper(p.id)}">
                  <span class="silhouette-camp"><img src="${echapper(p.image)}" alt="${echapper(qui.nom || "")}" draggable="false" crossorigin="anonymous"></span></div></div>`;
    }).join("");
    majOutils();
}

// ---------------------------------------------------------------------
//  LES GESTES
// ---------------------------------------------------------------------
// (v491) LE CLIC AU PIXEL : le personnage touché est celui dont l'image n'est pas transparente sous le doigt (le plus
// en avant d'abord) ; un clic dans le vide d'une image passe au personnage de derrière.
const masques = new Map();   // url → { l, h, alpha } (réduit) ou null (illisible : le rectangle fait foi)
function masqueDe(img) {
    const u = img.currentSrc || img.src;
    if (masques.has(u)) return masques.get(u);
    if (!img.complete || !img.naturalWidth) return undefined;
    let m = null;
    try {
        const k = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(img, 0, 0, c.width, c.height);
        m = { l: c.width, h: c.height, alpha: x.getImageData(0, 0, c.width, c.height).data };
    } catch (e) { m = null; }
    masques.set(u, m);
    return m;
}
export function toucherPerso(x, y) {
    const imgs = [...document.querySelectorAll("#encarts-camp .silhouette-camp img")]
        .map(img => ({ img, z: Number((img.closest(".encart-camp") || {}).dataset?.z) || 0 })).sort((a, b) => b.z - a.z);
    for (const { img } of imgs) {
        const r = img.getBoundingClientRect();
        if (!r.width || !r.height || x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
        const nw = img.naturalWidth || r.width, nh = img.naturalHeight || r.height;
        const k = Math.min(r.width / nw, r.height / nh), lw = nw * k, lh = nh * k;
        const px = (x - r.left - (r.width - lw) / 2) / lw, py = (y - r.top - (r.height - lh)) / lh;   // contain, calée en bas au centre
        if (px < 0 || px > 1 || py < 0 || py > 1) continue;
        const m = masqueDe(img);
        if (m) {
            const i = (Math.min(m.h - 1, Math.floor(py * m.h)) * m.l + Math.min(m.l - 1, Math.floor(px * m.l))) * 4 + 3;
            if (m.alpha[i] < 40) continue;
        }
        return img.closest("[data-perso]").dataset.perso;
    }
    return null;
}
function surSurvol(ev) {
    if (edition || !ouvert) return;
    const e = $("ecran-camp");
    if (!e || ev.target.closest(".barre-camp, .retour-livre-camp, .outils-encarts-camp, .dev-encarts-camp, #feuilles-camp")) { if (e) e.classList.remove("sur-perso"); return; }
    e.classList.toggle("sur-perso", !!toucherPerso(ev.clientX, ev.clientY));
}
async function surClic(ev) {
    if (ev.target.closest("#feuilles-camp")) return;   // (v513) les feuilles ont leurs gestes (camp_feuilles.js)
    const b = ev.target.closest("[data-camp], [data-perso], [data-outil], [data-fa]");
    if (!b) {
        if (edition || ev.target.closest(".outils-encarts-camp")) return;
        const id = toucherPerso(ev.clientX, ev.clientY);
        if (id) return parlerA(id);
        return;
    }
    if (b.dataset.perso) return parlerA(b.dataset.perso);
    if (b.dataset.outil) return outil(b.dataset.outil);
    const quoi = b.dataset.camp;
    // (v536) Les feuilles ouvertes et un bouton qui n'en a pas (le conseil, le déplacement) : elles redescendent.
    if ((quoi === "conseil" || quoi === "deplacer") && window.CAMP_FEUILLES && window.CAMP_FEUILLES.ouvertes && window.CAMP_FEUILLES.ouvertes()) window.CAMP_FEUILLES.fermer();
    // (v513) Nico : « le bouton Livre devient RP : il ouvre le récit en cours » (ce que faisait Flâner dans le camp).
    if (quoi === "rp" || quoi === "livre") { son(); return fermer(() => { if (window.GRIMOIRE_RECIT) (window.GRIMOIRE_RECIT.allerAuRecit || window.GRIMOIRE_RECIT.marqueDuRecit)(); }); }
    if (quoi === "dev") { son(); return edition ? quitterEdition() : entrerEdition(); }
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
async function parlerA(id) {
    const p = personnages[id];
    if (!p) return;
    const connectes = window.CAMP && window.CAMP.joueursConnectes ? await window.CAMP.joueursConnectes() : new Set();
    if (!CP.peutDiscuterAuCamp(p, moi(), connectes)) return;
    son();
    if (window.DISCUSSION && window.DISCUSSION.ouvrir) window.DISCUSSION.ouvrir({ id: p.id, nom: p.nom, fiche: p.fiche || {}, depuis: "" });
}
function majBoutons() {
    const e = $("ecran-camp");
    if (!e) return;
    const dep = e.querySelector('[data-camp="deplacer"]');
    const r = window.DEPLACEMENT_CAMP && window.DEPLACEMENT_CAMP.peutDeplacer ? window.DEPLACEMENT_CAMP.peutDeplacer() : "pas encore";
    if (dep) dep.classList.toggle("eteint", !!r);
    const dev = e.querySelector(".dev-encarts-camp");
    if (dev) dev.style.display = estDev() ? "block" : "none";
}
// ---------------------------------------------------------------------
//  L'OUTIL DEV DES ENCARTS
// ---------------------------------------------------------------------
function entrerEdition() { if (!estDev()) return; edition = true; selection = null; dessinerEncarts(); }
function quitterEdition() { if (!edition) return; edition = false; selection = null; dessinerEncarts(); }
function majOutils() {
    const z = $("outils-encarts-camp");
    if (!z) return;
    if (!edition) { z.innerHTML = ""; z.style.display = "none"; return; }
    z.style.display = "flex";
    const e = selection && encarts[selection];
    z.innerHTML = `<button type="button" data-outil="nouveau">+ Encart</button>
        <button type="button" data-outil="nouveau-compagnon_gros" title="Le compagnon du pisteur, au sol (gros)">+ Compagnon (sol, gros)</button>
        <button type="button" data-outil="nouveau-compagnon_petit" title="Le compagnon du pisteur, au sol (petit)">+ Compagnon (sol, petit)</button>
        <button type="button" data-outil="nouveau-compagnon_air" title="Le compagnon du pisteur, dans les airs">+ Compagnon (airs)</button>
        ${e ? `<span>Encart ${selection}</span>
          <button type="button" data-outil="monter" title="Plus près (couche plus petite)">▲ couche</button>
          <button type="button" data-outil="descendre" title="Plus loin (couche plus grande)">▼ couche</button>
          <select data-outil-type>${Object.keys(TYPES_ENCART).map(t => `<option value="${t}"${(e.type || "perso") === t ? " selected" : ""}>${TYPES_ENCART[t]}</option>`).join("")}</select>
          <button type="button" data-outil="supprimer">Supprimer</button>` : ""}
        <button type="button" data-outil="copier">Copier le code</button>
        <button type="button" data-outil="avatars" title="(v530) Effacer les avatars de tous les personnages du camp et les refaire, l'un après l'autre">Refaire les avatars du camp</button>
        <button type="button" data-outil="fermer">Fermer</button>`;
    const sel = z.querySelector("[data-outil-type]");
    if (sel) sel.onchange = () => { if (encarts[selection]) { encarts[selection].type = sel.value; enregistrer(); dessinerEncarts(); } };
}
async function outil(quoi) {
    son();
    if (quoi === "fermer") return quitterEdition();
    if (quoi === "nouveau" || quoi.startsWith("nouveau-")) {
        const n = String(prochainNumero++), type = quoi.startsWith("nouveau-") ? quoi.slice(8) : "perso";
        encarts[n] = { x: 0.45, y: type === "compagnon_air" ? 0.35 : 0.55, cote: 0.08, couche: 3, type: TYPES_ENCART[type] ? type : "perso" };
        selection = n;
    }
    const e = selection && encarts[selection];
    if (quoi === "monter" && e) e.couche = Math.max(1, (Number(e.couche) || 1) - 1);
    if (quoi === "descendre" && e) e.couche = Math.min(N, (Number(e.couche) || 1) + 1);
    if (quoi === "supprimer" && e) { delete encarts[selection]; selection = null; }
    if (quoi === "copier") return copierLeCode();
    // (v517) Les avatars du camp refaits dans le nouveau style, l'un après l'autre (camp_avatars.js, une file d'attente) ;
    // (v521) ceux de Thémès seulement.
    if (quoi === "avatars") {
        if (!window.CAMP_AVATARS || !window.CAMP_AVATARS.refaireAvatarsCamp) return noter("Les avatars du camp ne sont pas prêts.");
        const enCours = window.CAMP_AVATARS.fileAvatars && window.CAMP_AVATARS.fileAvatars();
        if (enCours) return noter(`Avatars en cours : ${enCours.faits + enCours.echecs} sur ${enCours.total}.`);
        return window.CAMP_AVATARS.refaireAvatarsCamp({ suivre: (f) => {
            if (!f) return;
            noter(f.fini ? `Avatars du camp refaits : ${f.faits} sur ${f.total}${f.echecs ? ` (${f.echecs} à reprendre)` : ""}.` : `Les avatars du camp se dessinent… ${f.faits + f.echecs} sur ${f.total}`);
            if (f.fini) { placement = {}; preparerPersonnages(); }
        } });
    }
    await enregistrer();
    dessinerEncarts();
}
export function codeDesEncarts() {
    const propre = {};
    Object.keys(encarts).sort((a, b) => Number(a) - Number(b)).forEach(n => {
        const e = encarts[n], r = (v) => Math.round(Number(v) * 10000) / 10000;
        propre[n] = { x: r(e.x), y: r(e.y), cote: r(e.cote), couche: Number(e.couche) || 1, type: e.type || "perso" };
    });
    return `export const ENCARTS_DEFAUT = ${JSON.stringify(propre, null, 2)};`;
}
async function copierLeCode() {
    const code = codeDesEncarts();
    try { await navigator.clipboard.writeText(code); noter("Le code des encarts est copié."); }
    catch (e) { window.prompt("Le code des encarts (à copier) :", code); }
    return code;
}
async function enregistrer() {
    try { await setDoc(refEncarts(), { Encarts: encarts, Prochain_Numero: prochainNumero, Le: Date.now() }); }
    catch (e) { console.error("[Camp] Les encarts :", e); }
}
// Glisser (déplacer) et étirer (la poignée : un carré, toujours).
let geste = null;
function surAppui(ev) {
    if (!edition) return;
    const poignee = ev.target.closest("[data-poignee]"), boite = ev.target.closest("[data-encart]");
    if (!poignee && !boite) return;
    const n = poignee ? poignee.dataset.poignee : boite.dataset.encart;
    const e = encarts[n], d = $("decor-camp");
    if (!e || !d) return;
    ev.preventDefault(); ev.stopPropagation();
    selection = n;
    geste = { n, type: poignee ? "etirer" : "glisser", x0: ev.clientX, y0: ev.clientY, e0: { ...e }, L: d.clientWidth, H: d.clientHeight };
    dessinerEncarts();
}
function surGlisse(ev) {
    if (!geste) return;
    const e = encarts[geste.n];
    if (!e) return;
    const dx = ev.clientX - geste.x0, dy = ev.clientY - geste.y0;
    if (geste.type === "glisser") { e.x = geste.e0.x + dx / geste.L; e.y = geste.e0.y + dy / geste.H; }
    else e.cote = Math.max(0.01, geste.e0.cote + Math.max(dx, dy) / geste.L);
    const el = document.querySelector(`[data-encart="${geste.n}"]`);
    if (el) Object.assign(el.style, { left: e.x * geste.L + "px", top: e.y * geste.H + "px", width: e.cote * geste.L + "px", height: e.cote * geste.L + "px" });
}
function surLache() {
    if (!geste) return;
    geste = null;
    enregistrer();
    dessinerEncarts();
}

// LES ENCARTS DE LA BASE (pour toutes les parties), écoutés.
function lireEncarts(data) {
    const brut = data && data.Encarts && Object.keys(data.Encarts).length ? data.Encarts : ENCARTS_DEFAUT;
    encarts = JSON.parse(JSON.stringify(brut || {}));
    const max = Math.max(0, ...Object.keys(encarts).map(Number).filter(Number.isFinite));
    prochainNumero = Math.max(Number(data && data.Prochain_Numero) || 1, max + 1);
}
let ecoute = false;
function ecouter() {
    if (ecoute) return;
    ecoute = true;
    try { onSnapshot(refEncarts(), (s) => { if (geste) return; lireEncarts(s.exists() ? s.data() : null); if (ouvert && !edition) { placement = {}; preparerPersonnages(); } else if (ouvert) dessinerEncarts(); }, () => {}); }
    catch (e) { console.warn("[Camp] L'écoute des encarts :", e); }
}
// Le héros principal change, le mode DEV aussi : la page suit.
// La partie quittée (ou le camp disparu) : la page du camp s'efface d'un coup, le livre revient.
function toutFermer() {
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

window.CAMP_SCENE = { ouvrir, fermer, ouvert: () => ouvert, preparerPersonnages, personnages: () => personnages, codeDesEncarts, encarts: () => encarts, placement: () => placement,
                      entrerEdition, quitterEdition, COUCHES, IMAGE_REFERENCE_ENCART, TYPES_ENCART, lireEncarts, toucherPerso, precharger, prechargerEnFond, urlCamp };
