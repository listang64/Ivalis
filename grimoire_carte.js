// =========================================================================
//  IVALIS — LA CARTE DU MONDE DANS LE GRIMOIRE (v302)
// =========================================================================
//  Nico : « nous allons maintenant raccorder la carte du monde » — sa double
//  page (grimoire.js : pages 5-6, juste après l'index, en partie), l'index
//  et le marque-page à la terre qui y mènent.
//
//  ET LE BOUTON DEV ROUGE : « fais-moi deux boutons, Ancien et Nouveau. Dans
//  Nouveau, tous mes nouveaux outils, à commencer par l'outil qui fait des
//  boîtes pour les zones de clic. Refais-moi pareil que tu m'avais fait. Je
//  délimiterai les zones de clic, puis je te dirai quelle page ça ouvre pour
//  les régionales. »
//
//  Les deux onglets se posent dans la popup du bouton rouge : « Ancien »
//  garde tout ce qu'elle avait (la carte d'avant), « Nouveau » reçoit les
//  outils du livre. Le premier : les boîtes de la carte du livre, faites
//  comme celles de regions_carte.js (v257) —
//    · une boîte naît rectangle, avec un numéro unique (jamais réutilisé) ;
//    · glissée, elle se déplace ; un carré à chaque coin, qu'on étire ; un
//      clic sur un bord ajoute un point ; un double-clic sur un point l'ôte ;
//    · « Afficher les boîtes » (DEV) : on les voit et on les édite, le clic
//      ne fait rien d'autre ; sinon elles sont invisibles, et une boîte qui a
//      une action (ACTIONS_ZONES_LIVRE[numéro], à venir) la jouera au clic.
//  Les boîtes vivent sur la double page entière, en unités de l'image du
//  livre (les deux pages : 1514 × 984 ; la page de gauche de 0 à 757).
//  La base : Carte_Livre/Zones_Monde_581 — { Prochain_Numero, Zones: { "<n>":
//  { Numero, Points: [{ x, y }, …], Region } } }, écouté par tous les postes.
//
//  (v564) LES RÉGIONS DE LA CARTE DU MONDE. Nico : « un outil DEV pour la map
//  principale, que je puisse faire des boîtes par région, de ses limites, et
//  qu'ensuite, en mode édition, en cliquant sur la boîte, ça ouvre une popup
//  pour rentrer la description de cette région ». Chaque boîte porte sa région
//  (Region : le numéro de sa fiche, Cartes_Regionales/{n} ; 0 = aucune). En édition, un clic sur une boîte
//  (sans la glisser) ouvre la fenêtre du descriptif (descriptifs_regions.js),
//  avec le choix de la région de la boîte. La boîte borne la région : le point
//  rouge du groupe s'y pose (grimoire_regions.js).
// =========================================================================
import { JOURS_ECHELLE, LARGEUR_ECHELLE, PAS_JOUR } from "./distances_carte.js?v=2";
import { exporterRegions, ouvrirGestion } from "./regions_monde.js?v=2";
import { ZONES_MONDE } from "./zones_monde.js?v=1";
import { CITES } from "./cites_monde.js?v=5";
import { creerCitesCarte, preparerPanoramas } from "./cites_carte.js?v=6";
import { creerNomsCarte } from "./noms_carte.js?v=6";
import { db } from "./firebase-config.js?v=2";
import { doc, onSnapshot, setDoc, updateDoc, deleteField, runTransaction } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

// L’estompage v595 est commun à toutes les parties. Attendre le chargement
// du masque pour que la carte reste visible même si ce fichier manque.
const masqueCarte = new Image();
masqueCarte.onload = () => {
    document.documentElement.style.setProperty("--masque-carte", 'url("' + masqueCarte.src + '")');
};
masqueCarte.addEventListener("error", () => {
    masqueCarte.src = "images/grimoire/masque-monde-595.png";
}, { once: true });
masqueCarte.src = globalThis.IMAGES.url("img:v1797245771/Ivalis/Interface/masque-monde-595-598.png");

const LARGEUR = 1514, HAUTEUR = 984;
// Nouveau tracé indépendant : les anciennes boîtes restent dans Carte_Livre/Zones.
const CHEMIN = ["Carte_Livre", "Zones_Monde_581"];
const CLE_VISIBLES = "ivalis_ZONES_LIVRE_VISIBLES";
const CLE_ONGLET = "ivalis_DEV_ONGLET";
const SVG_NS = "http://www.w3.org/2000/svg";
const TAILLE_NOUVELLE = { l: 220, h: 150 };
const SEUIL_GLISSE = 4;

window.ZONES_LIVRE = lireDocument(ZONES_MONDE);
window.ACTIONS_ZONES_LIVRE = window.ACTIONS_ZONES_LIVRE || {};
let prochainNumero = ZONES_MONDE.Prochain_Numero, selection = null, geste = null, enAttente = null, calque = null;

const G = () => window.GRIMOIRE || null;
const ref = () => doc(db, ...CHEMIN);
const lire = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* poste sans stockage */ } };
const estDev = () => lire("ivalis_DEV_MODE") === "on";
const visiblesCoche = () => lire(CLE_VISIBLES) === "on";
let gestion = false, barreRegions;
function basculerGestion(oui) {
    if (geste || !estDev() || !G()?.enPartie()) return;
    if (oui) {
        window.basculerPopupRegions(false);
        if (nomsCarte.actif()) nomsCarte.fermer();
        if (citesCarte.actif()) citesCarte.fermer();
        ecrire(CLE_VISIBLES,"off");
        if (!barreRegions) {
            barreRegions = document.createElement("div");
            barreRegions.id = "barre-regions";
            barreRegions.innerHTML = '<strong>Régions</strong><span>Choisis une boîte</span><button>＋ Nouvelle région</button><button>Terminer</button>';
            barreRegions.querySelector("button").onclick = async () => {
                const n = await gererRegions(null, 0, true);
                if (n) window.editerDescriptifRegion(n);
            };
            barreRegions.lastElementChild.onclick = () => basculerGestion(false);
        }
        G().ecran().appendChild(barreRegions);
        versLaCarte();
    }
    selection = null;
    gestion = oui;
    dessiner();
}
const modeEdition = () => estDev() && (gestion || visiblesCoche()) && !nomsCarte.actif() && !citesCarte.actif();
window.modeEditionZonesLivre = modeEdition;
const borner = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
const copie = (pts) => pts.map(p => ({ x: p.x, y: p.y }));
const el = (nom, attrs) => { const e = document.createElementNS(SVG_NS, nom); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };

const citesCarte = creerCitesCarte({ largeur: LARGEUR, hauteur: HAUTEUR, el, estDev, pointDepuisEcran, dessiner, versLaCarte });
const nomsCarte = creerNomsCarte({ largeur: LARGEUR, hauteur: HAUTEUR, el, estDev, pointDepuisEcran, dessiner, versLaCarte });

// La double page de la carte est-elle ouverte, posée ?
function surLaCarte() {
    const g = G(), pf = g && g.pageFlip();
    if (!g || !pf || !g.enPartie() || !g.ouvert()) return false;
    const ici = pf.getCurrentPageIndex();
    return (ici === g.PAGE_CARTE || ici === g.PAGE_CARTE + 1) && pf.getState() === "read";
}

// Tourner jusqu'à la carte, une seule fois (pas si on y est, ou si on y va déjà).
function versLaCarte() {
    const g = G(), pf = g && g.pageFlip();
    if (!g || !pf || !g.enPartie()) return;
    const ici = pf.getCurrentPageIndex();
    if (ici === g.PAGE_CARTE || ici === g.PAGE_CARTE + 1 || pf.getState() === "flipping") return;
    g.allerALaCarte();
}

// --- LA GÉOMÉTRIE ------------------------------------------------------------
function centre(points) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < points.length; i++) {
        const p = points[i], q = points[(i + 1) % points.length], f = p.x * q.y - q.x * p.y;
        a += f; cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
    }
    if (Math.abs(a) < 1e-6) { const n = points.length || 1; return { x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n }; }
    return { x: cx / (3 * a), y: cy / (3 * a) };
}
function projeter(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    return { x: a.x + t * dx, y: a.y + t * dy };
}
// Un point de l'écran, sur la double page (unités de l'image du livre).
function pointDepuisEcran(x, y) {
    const g = G(), livre = g && g.livre();
    // (v334) Sous la loupe, le calque quitte le livre pour la carte en grand (zoomée) :
    // c'est lui, toujours posé sur toute la double page, qui donne la mesure.
    const repere = calque && calque.isConnected && calque.closest && calque.closest("#loupe-ecran") ? calque : livre;
    if (!repere) return { x: 0, y: 0 };
    const r = repere.getBoundingClientRect();
    return { x: (x - r.left) * LARGEUR / (r.width || LARGEUR), y: (y - r.top) * HAUTEUR / (r.height || HAUTEUR) };
}
window.pointZoneLivreDepuisEcran = pointDepuisEcran;

// --- LA BASE -----------------------------------------------------------------
function lireDocument(data) {
    const zones = {};
    Object.entries((data && data.Zones) || {}).forEach(([cle, z]) => {
        const numero = Number((z && z.Numero) || cle);
        const points = Array.isArray(z && z.Points) ? z.Points.map(p => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 })) : [];
        const region = Math.max(0, Number(z?.Region) || 0);
        if (numero > 0 && points.length >= 3) zones[numero] = { numero, points, region };
    });
    return zones;
}
// (v564) Les boîtes ont changé : leurs régions suivent (grimoire_regions.js).
const signaler = () => { try { window.dispatchEvent(new CustomEvent("zones-livre-maj")); } catch (e) { /* vieux navigateur */ } };
// En l'absence de document partagé, initialiser toutes les boîtes ensemble pour
// que la première modification DEV ne fasse pas disparaître les onze autres.
async function recevoirZones(snap) {
    if (snap.exists()) return appliquer(snap.data());
    appliquer(ZONES_MONDE);
    if (snap.metadata?.fromCache) return;
    try {
        await runTransaction(db, async tx => {
            const cible = ref();
            if (!(await tx.get(cible)).exists()) tx.set(cible, ZONES_MONDE);
        });
    } catch (e) { console.error("Initialisation des boîtes du monde :", e); }
}
function appliquer(data) {
    if (geste) { enAttente = data; return; }
    window.ZONES_LIVRE = lireDocument(data);
    const max = Math.max(0, ...Object.keys(window.ZONES_LIVRE).map(Number));
    prochainNumero = Math.max(Number(data && data.Prochain_Numero) || 1, max + 1);
    if (selection && !window.ZONES_LIVRE[selection]) selection = null;
    signaler();
    dessiner();
}
const regionDe = numero => window.ZONES_LIVRE[Number(numero)]?.region || null;
// (v564) Donner sa région à une boîte (0 : aucune).
async function lierRegion(numero, region) {
    const n = Number(numero), z = window.ZONES_LIVRE[n];
    if (!z || !estDev()) return false;
    const avant = z.region;
    z.region = Math.max(0, Number(region) || 0);
    signaler();
    dessiner();
    try { await updateDoc(ref(), { ["Zones." + n + ".Region"]: z.region }); return true; }
    catch (e) {
        if (window.ZONES_LIVRE[n] === z) {
            z.region = avant;
            signaler();
            dessiner();
        }
        console.error("Région de la boîte " + n + " :", e);
        return false;
    }
}
// (v564) En édition, un clic sur une boîte : la fenêtre de sa région (son descriptif pour le MJ).
function ouvrirRegionDeZone(numero) {
    const n = Number(numero);
    if (!window.ZONES_LIVRE[n] || typeof window.ouvrirDescriptifRegion !== "function") return false;
    return window.ouvrirDescriptifRegion(regionDe(n) || 0, { direct: true, zone: n });
}
async function enregistrer(numero) {
    const z = window.ZONES_LIVRE[numero];
    if (!z) return;
    try { await setDoc(ref(), { Zones: { [numero]: { Numero: numero, Points: copie(z.points) } } }, { merge: true }); }
    catch (e) { console.error("Zone " + numero + " de la carte du livre :", e); }
}

// Une boîte neuve, au milieu de la page de gauche (décalée si d'autres y sont
// déjà). Son numéro est tiré dans une transaction : jamais deux fois le même.
async function creerZone() {
    versLaCarte();
    const decalage = (Object.keys(window.ZONES_LIVRE).length % 6) * 36;
    const x0 = borner(LARGEUR / 4 - TAILLE_NOUVELLE.l / 2 + decalage, LARGEUR), y0 = borner(HAUTEUR / 2 - TAILLE_NOUVELLE.h / 2 + decalage, HAUTEUR);
    const points = [{ x: x0, y: y0 }, { x: x0 + TAILLE_NOUVELLE.l, y: y0 }, { x: x0 + TAILLE_NOUVELLE.l, y: y0 + TAILLE_NOUVELLE.h }, { x: x0, y: y0 + TAILLE_NOUVELLE.h }];
    let numero = prochainNumero;
    try {
        await runTransaction(db, async (tx) => {
            const snap = await tx.get(ref());
            const data = snap.exists() ? snap.data() : {};
            const existants = Object.keys(data.Zones || {}).map(Number);
            numero = Math.max(Number(data.Prochain_Numero) || 1, Math.max(0, ...existants) + 1, prochainNumero);
            tx.set(ref(), { Prochain_Numero: numero + 1, Zones: { [numero]: { Numero: numero, Points: points, Region: 0 } } }, { merge: true });
        });
    } catch (e) { console.error("Nouvelle zone de la carte du livre :", e); }
    window.ZONES_LIVRE[numero] = { numero, points: copie(points), region: 0 };
    prochainNumero = Math.max(prochainNumero, numero + 1);
    selection = numero;
    if (!visiblesCoche()) afficher(true);
    dessiner();
    return numero;
}
async function supprimerZone(numero, options) {
    const n = Number(numero || selection);
    if (!n || !window.ZONES_LIVRE[n]) return false;
    if (!(options && options.sansConfirmer) && !confirm(`Supprimer la boîte n° ${n} ? Son numéro ne resservira pas.`)) return false;
    delete window.ZONES_LIVRE[n];
    signaler();
    if (selection === n) selection = null;
    dessiner();
    try { await updateDoc(ref(), { ["Zones." + n]: deleteField() }); }
    catch (e) { console.error("Suppression de la zone " + n + " :", e); }
    return true;
}
// Le clic en jeu (à venir) : ACTIONS_ZONES_LIVRE[numéro] = (numero) => {…}.
function surClic(numero) {
    if (modeEdition() || citesCarte.actif()) return false;
    const action = window.ACTIONS_ZONES_LIVRE[numero];
    if (typeof action !== "function") return false;
    try { action(numero); } catch (e) { console.error("Action de la zone " + numero + " :", e); }
    return true;
}

// --- LE DESSIN : un calque posé sur la double page ----------------------------
function leCalque() {
    const g = G();
    if (!g || !g.scene() || !g.livre()) return null;
    if (!calque || !calque.isConnected) {
        calque = document.createElementNS(SVG_NS, "svg");
        calque.id = "calque-zones-livre";
        calque.setAttribute("viewBox", `0 0 ${LARGEUR} ${HAUTEUR}`);
        calque.setAttribute("preserveAspectRatio", "none");
        g.scene().appendChild(calque);
        brancherGestes(calque);
    }
    const livre = g.livre();
    Object.assign(calque.style, { left: livre.style.left, top: livre.style.top, width: livre.style.width, height: livre.style.height });
    return calque;
}
// Repère gravé au bas de la mer, dans le même SVG que les zones et les noms.
function echelleMarche() {
    const largeur = LARGEUR_ECHELLE;
    const g = el("g", { class: "echelle-marche", transform: "translate(146 929)", "pointer-events": "none" });
    const legende = el("text", { "text-anchor": "middle", y: -16 });
    legende.textContent = `${JOURS_ECHELLE} jours de marche`;
    g.appendChild(legende);
    for (let i = 0; i < JOURS_ECHELLE; i++) {
        g.appendChild(el("rect", { x: i * PAS_JOUR - largeur / 2, y: -4, width: PAS_JOUR, height: 8,
            fill: i % 2 === 1 ? "#422612" : "#f8dfa3", stroke: "#341d0c", "stroke-width": 2 }));
    }
    for (const x of [-largeur / 2, largeur / 2]) {
        g.appendChild(el("path", { transform: `translate(${x} 0)`, d: "M0 -10 L5 0 0 10 -5 0Z",
            fill: "#f8dfa3", stroke: "#341d0c", "stroke-width": 2 }));
    }
    return g;
}

function dessiner() {
    const svg = leCalque();
    if (!svg) { majPopup(); return; }
    const vue = surLaCarte();
    const edition = modeEdition() && vue;
    svg.classList.toggle("visible", vue);
    if (!estDev()) gestion = false;
    if (barreRegions) barreRegions.hidden = !gestion || !edition;
    svg.classList.toggle("gestion-fixe", gestion && edition);
    svg.classList.toggle("edition", edition);
    svg.innerHTML = "";
    const poignee = 9, police = 22;
    Object.values(window.ZONES_LIVRE).sort((a, b) => a.numero - b.numero).forEach(z => {
        const g = el("g", { class: "region zone-livre" + (selection === z.numero ? " selectionnee" : "")
                                 + (typeof window.ACTIONS_ZONES_LIVRE[z.numero] === "function" ? " active" : ""), "data-numero": z.numero });
        g.appendChild(el("polygon", { class: "region-forme", points: z.points.map(p => `${p.x},${p.y}`).join(" "), "data-role": "forme" }));
        if (edition) {
            if (!gestion) z.points.forEach((p, i) => {
                const q = z.points[(i + 1) % z.points.length];
                g.appendChild(el("line", { class: "region-bord", x1: p.x, y1: p.y, x2: q.x, y2: q.y, "data-role": "bord", "data-index": i }));
            });
            const c = centre(z.points);
            const t = el("text", { class: "region-numero", x: c.x, y: c.y, "font-size": police, "stroke-width": 4, "text-anchor": "middle", "dominant-baseline": "central" });
            t.textContent = String(z.numero);
            g.appendChild(t);
            // (v564) Le nom de sa région, sous le numéro.
            const r = regionDe(z.numero), carte = r && (window.CARTES_REGIONALES || {})[r];
            const nom = el("text", { class: "region-numero region-nom-zone", x: c.x, y: c.y + police * 1.05, "font-size": police * 0.6, "stroke-width": 3, "text-anchor": "middle", "dominant-baseline": "central" });
            nom.textContent = carte ? carte.nom : (r ? `Région ${r}` : "sans région");
            g.appendChild(nom);
            if (!gestion) z.points.forEach((p, i) => g.appendChild(el("rect", { class: "region-poignee", x: p.x - poignee / 2, y: p.y - poignee / 2, width: poignee, height: poignee, "data-role": "point", "data-index": i })));
        }
        svg.appendChild(g);
    });
    // Une seule source pour les deux feuilles. Seuls la loupe et l’éditeur
    // ont besoin d’afficher le dessin directement sur le calque interactif.
    const encre = el("g", {});
    if (vue && (nomsCarte.actif() || svg.closest("#loupe-ecran"))) {
        svg.appendChild(encre);
    } else {
        const defs = el("defs", {});
        encre.id = "legendes-monde";
        defs.appendChild(encre);
        svg.appendChild(defs);
    }
    encre.appendChild(echelleMarche());
    nomsCarte.afficher(svg, vue, encre);
    citesCarte.afficher(svg, vue, encre, edition || nomsCarte.actif());
    majPopup();
}

// --- LES GESTES DE L'ÉDITION (ceux de regions_carte.js) -----------------------
function brancherGestes(svg) {
    svg.addEventListener("pointerdown", (e) => {
        if (!modeEdition()) return;
        const cible = e.target.closest && e.target.closest("[data-role]");
        const g = e.target.closest && e.target.closest(".region");
        if (!cible || !g) return;
        e.preventDefault();
        e.stopPropagation();
        const numero = Number(g.getAttribute("data-numero"));
        const z = window.ZONES_LIVRE[numero];
        if (!z) return;
        if (gestion) {
            selection = numero;
            marquerSelection();
            geste = {type:"consulter", numero, ecranX:e.clientX, ecranY:e.clientY, bouge:false};
            return;
        }
        const role = cible.getAttribute("data-role");
        const ici = pointDepuisEcran(e.clientX, e.clientY);
        let index = Number(cible.getAttribute("data-index")), cree = false;
        if (role === "bord") {                       // un bord touché : un point neuf, aussitôt saisi
            const a = z.points[index], b = z.points[(index + 1) % z.points.length], p = projeter(ici, a, b);
            z.points.splice(index + 1, 0, { x: borner(p.x, LARGEUR), y: borner(p.y, HAUTEUR) });
            index += 1; cree = true;
        }
        selection = numero;
        geste = { type: role === "forme" ? "deplacer" : "point", numero, index, depart: ici, ecranX: e.clientX, ecranY: e.clientY, points: copie(z.points), bouge: false, cree };
        if (cree) dessiner(); else marquerSelection();
    });
    window.addEventListener("pointermove", (e) => {
        if (!geste) return;
        const z = window.ZONES_LIVRE[geste.numero];
        if (!z) { geste = null; return; }
        if (!geste.bouge && Math.hypot(e.clientX - geste.ecranX, e.clientY - geste.ecranY) < SEUIL_GLISSE) return;
        geste.bouge = true;
        if (geste.type === "consulter") return;
        e.preventDefault();
        const ici = pointDepuisEcran(e.clientX, e.clientY);
        if (geste.type === "deplacer") {
            const xs = geste.points.map(p => p.x), ys = geste.points.map(p => p.y);
            const dx = Math.max(-Math.min(...xs), Math.min(LARGEUR - Math.max(...xs), ici.x - geste.depart.x));
            const dy = Math.max(-Math.min(...ys), Math.min(HAUTEUR - Math.max(...ys), ici.y - geste.depart.y));
            z.points = geste.points.map(p => ({ x: Math.round(p.x + dx), y: Math.round(p.y + dy) }));
        } else z.points[geste.index] = { x: borner(ici.x, LARGEUR), y: borner(ici.y, HAUTEUR) };
        dessiner();
    });
    const finir = (e) => {
        if (!geste) return;
        const { numero, bouge, cree, type } = geste;
        geste = null;
        if (type !== "consulter" && (bouge || cree)) enregistrer(numero);
        if (type === "consulter" && gestion && !bouge && e.type === "pointerup") ouvrirRegionDeZone(numero);
        if (enAttente) { const d = enAttente; enAttente = null; appliquer(d); }
        else if (bouge) dessiner();
        // (v564) Un clic sur la boîte, sans la glisser : la fenêtre de sa région.
        if (!bouge && !cree && type === "deplacer") ouvrirRegionDeZone(numero);
    };
    window.addEventListener("pointerup", finir);
    window.addEventListener("pointercancel", finir);
    svg.addEventListener("dblclick", (e) => {                       // double-clic sur un point : il s'en va
        if (!modeEdition()) return;
        const cible = e.target.closest && e.target.closest('[data-role="point"]');
        const g = e.target.closest && e.target.closest(".region");
        if (!cible || !g) return;
        e.preventDefault(); e.stopPropagation();
        const numero = Number(g.getAttribute("data-numero")), z = window.ZONES_LIVRE[numero];
        if (!z || z.points.length <= 3) return;
        z.points.splice(Number(cible.getAttribute("data-index")), 1);
        dessiner();
        enregistrer(numero);
    });
    svg.addEventListener("click", (e) => {
        const g = e.target.closest && e.target.closest(".region");
        if (!g) return;
        if (modeEdition()) { e.stopPropagation(); return; }
        if (surClic(Number(g.getAttribute("data-numero")))) e.stopPropagation();
    });
}
function marquerSelection() {
    if (calque) calque.querySelectorAll(".region").forEach(g => g.classList.toggle("selectionnee", Number(g.getAttribute("data-numero")) === selection));
    majPopup();
}

// --- LE BOUTON ROUGE : LES ONGLETS « ANCIEN » ET « NOUVEAU » -----------------
const gererRegions = (zone, numero, creation = false) => ouvrirGestion({ estDev, refZones: ref(), zone, numero, creation });
function poserOnglets() {
    const popup = document.getElementById("popup-regions-dev");
    if (!popup || document.getElementById("dev-onglets")) return;
    const tete = popup.querySelector(".popup-regions-tete");
    const ancien = document.createElement("div");
    ancien.id = "dev-onglet-ancien";
    [...popup.children].forEach(c => { if (c !== tete) ancien.appendChild(c); });
    const onglets = document.createElement("div");
    onglets.id = "dev-onglets";
    onglets.className = "dev-onglets";
    onglets.innerHTML = `<button type="button" class="dev-onglet" data-onglet="ancien" id="btn-dev-ancien">Ancien</button>
                         <button type="button" class="dev-onglet" data-onglet="nouveau" id="btn-dev-nouveau">Nouveau</button>`;
    const nouveau = document.createElement("div");
    nouveau.id = "dev-onglet-nouveau";
    nouveau.innerHTML = `
        <div class="popup-regions-sous-titre">🗺️ Les régions de la carte du monde</div>
        <label class="popup-regions-case"><input type="checkbox" id="case-zones-livre-visibles"> Afficher les boîtes</label>
        <button type="button" id="btn-zones-livre-nouvelle" class="popup-regions-bouton">+ Nouvelle boîte</button>
        <div id="zones-livre-selection" class="popup-regions-info">Aucune boîte sélectionnée</div>
        <button type="button" id="btn-zones-livre-supprimer" class="popup-regions-bouton secondaire" disabled>Supprimer cette boîte</button>
        <div id="zones-livre-total" class="popup-regions-total"></div>
        <button type="button" id="btn-gerer-regions" class="popup-regions-bouton">Gérer les régions</button>
        <button type="button" id="btn-exporter-zones" class="popup-regions-bouton" disabled>Exporter les boîtes</button>
        <div id="zones-livre-etat" class="popup-regions-info" role="status"></div>
        <p class="popup-regions-aide">Sur la double page de la carte du monde, une boîte par région, à ses limites : glissée, elle se déplace ; ses coins s'étirent ; un clic sur un bord ajoute un point, un double-clic sur un point l'enlève. Un clic sur la boîte ouvre sa région : son nom et son descriptif pour le MJ.</p>
        <div class="popup-regions-sous-titre">⚔️ Le combat du récit</div>
        <button type="button" id="btn-passer-combat-rp" class="popup-regions-bouton">Passer le combat (compté gagné)</button>
        <p class="popup-regions-aide">(v307) Un combat lancé se termine aussitôt, comme une victoire : le Narrateur reprend le récit.</p>`;
    tete.after(onglets);
    const noms = document.createElement("button");
    noms.type = "button";
    noms.id = "btn-noms-carte";
    noms.className = "popup-regions-bouton";
    noms.textContent = "Éditer les noms de la carte";
    nomsCarte.installer(noms);
    onglets.after(noms, ancien);
    noms.addEventListener("click", () => { gestion = false; if (citesCarte.actif()) citesCarte.fermer(); }, true);
    citesCarte.installer(noms, () => {
        gestion = false;
        if (nomsCarte.actif()) nomsCarte.fermer();
        if (visiblesCoche()) afficher(false);
    });
    ancien.after(nouveau);
    onglets.addEventListener("click", (e) => {
        const b = e.target.closest("[data-onglet]");
        if (!b) return;
        if (typeof window.jouerSonClic === "function") window.jouerSonClic();
        choisirOnglet(b.dataset.onglet);
    });
    document.getElementById("case-zones-livre-visibles").addEventListener("change", (e) => afficher(e.target.checked));
    document.getElementById("btn-zones-livre-nouvelle").addEventListener("click", () => { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); creerZone(); });
    document.getElementById("btn-zones-livre-supprimer").addEventListener("click", () => { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); supprimerZone(); });
    document.getElementById("btn-gerer-regions").onclick = () => basculerGestion(!gestion);
    document.getElementById("btn-exporter-zones").onclick = () => {
        if (estDev() && !geste) exporterRegions(LARGEUR, HAUTEUR, prochainNumero);
    };
    document.getElementById("btn-passer-combat-rp").addEventListener("click", (e) => {
        const actif = typeof window.combatRPActif === "function" && window.combatRPActif();
        if (!actif) { e.currentTarget.nextElementSibling.textContent = "Aucun combat du récit en cours."; return; }
        if (typeof window.passerCombatRP === "function") window.passerCombatRP();
    });
    choisirOnglet(lire(CLE_ONGLET) === "ancien" ? "ancien" : "nouveau");
}
function choisirOnglet(nom) {
    const voulu = nom === "ancien" ? "ancien" : "nouveau";
    ecrire(CLE_ONGLET, voulu);
    const a = document.getElementById("dev-onglet-ancien"), n = document.getElementById("dev-onglet-nouveau");
    if (a) a.hidden = voulu !== "ancien";
    if (n) n.hidden = voulu !== "nouveau";
    document.querySelectorAll("#dev-onglets .dev-onglet").forEach(b => b.classList.toggle("choisi", b.dataset.onglet === voulu));
    majPopup();
}
function afficher(oui) {
    gestion = false;
    if (oui && nomsCarte.actif()) nomsCarte.fermer();
    if (oui && citesCarte.actif()) citesCarte.fermer();
    ecrire(CLE_VISIBLES, oui ? "on" : "off");
    if (!oui) selection = null;
    if (oui) versLaCarte();
    dessiner();
}
function majPopup() {
    for (const id of ["btn-zones-livre-nouvelle","case-zones-livre-visibles"]) {
        const outil = document.getElementById(id);
        if (outil) outil.disabled = gestion;
    }
    const bouton = document.getElementById("btn-gerer-regions");
    if (bouton) bouton.textContent = gestion ? "Terminer la gestion des régions" : "Gérer les régions";
    const info = document.getElementById("zones-livre-selection");
    const suppr = document.getElementById("btn-zones-livre-supprimer");
    const total = document.getElementById("zones-livre-total");
    const noms = document.getElementById("btn-noms-carte");
    if (noms) {
        noms.disabled = !G()?.enPartie();
        noms.textContent = nomsCarte.actif() ? "Terminer l’édition des noms" : "Éditer les noms de la carte";
    }
    const exporter = document.getElementById("btn-exporter-zones");
    if (exporter) exporter.disabled = !Object.keys(window.ZONES_LIVRE).length;
    const caseV = document.getElementById("case-zones-livre-visibles");
    const z = selection && window.ZONES_LIVRE[selection];
    const r = z && regionDe(z.numero), carte = r && (window.CARTES_REGIONALES || {})[r];
    if (info) info.textContent = z ? `Boîte n° ${z.numero} · ${carte ? carte.nom : (r ? "Région " + r : "sans région")} · ${z.points.length} points` : "Aucune boîte sélectionnée";
    if (suppr) suppr.disabled = gestion || !z;
    if (total) { const n = Object.keys(window.ZONES_LIVRE).length; total.textContent = n === 0 ? "Aucune boîte pour l'instant" : `${n} boîte${n > 1 ? "s" : ""} sur la carte du monde`; }
    if (caseV) caseV.checked = visiblesCoche() && !nomsCarte.actif() && !citesCarte.actif();
}

// --- AU CHARGEMENT, ET EN PARTIE ---------------------------------------------
let suivi = false;
function suivreLeLivre() {
    const g = G();
    if (suivi || !g || !g.ecran() || !g.pageFlip()) return;
    suivi = true;
    g.ecran().addEventListener("grimoire-page", dessiner);
    // La bibliothèque envoie changeState juste avant de modifier getState().
    g.pageFlip().on("changeState", () => queueMicrotask(dessiner));
    window.addEventListener("resize", () => setTimeout(dessiner, 200));
}
function entrer() {
    suivreLeLivre();
    dessiner();
}
(function demarrer() {
    const lancer = () => {
        signaler();
        poserOnglets();
        window.addEventListener("cartes-regionales-maj", () => { if (!geste) dessiner(); });
        const ecouter = () => {
            nomsCarte.ecouter();
            try { onSnapshot(ref(), recevoirZones, (e) => console.error("Zones de la carte du livre :", e)); }
            catch (e) { console.error("Zones de la carte du livre :", e); }
        };
        if (window.PorteJoueur) window.PorteJoueur.quand(ecouter); else ecouter();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", lancer);
    else lancer();
})();

// Les coordonnées régionales des parties restent valables. À destination, le
// groupe et les calculs de marche utilisent le carré exact, même sur une frontière.
function pointCite(region, x, y) {
    const cite = CITES.find(c => c.region === Number(region) && c.position.x === x && c.position.y === y);
    return cite ? { x: cite.carre.x, y: cite.carre.y } : null;
}

window.GRIMOIRE_CARTE = {
    preparerPanoramas,
    pointCite,
    entrer, dessiner, creerZone, supprimerZone, afficher, choisirOnglet, surClic,
    regionDe, lierRegion, ouvrirRegionDeZone, gererRegions,            // (v564) la région de chaque boîte
    appliquer: (data) => appliquer(data || {}),
    selection: () => selection, surLaCarte, LARGEUR, HAUTEUR
};
