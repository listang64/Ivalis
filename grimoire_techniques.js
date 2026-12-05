// =========================================================================
//  IVALIS — LE GRIMOIRE DES TECHNIQUES (v541)
// =========================================================================
//  Nico : « dans les paramètres, un bouton pour accéder au grimoire. Le
//  grimoire est une fenêtre où le développeur va créer plein de techniques,
//  que les joueurs pourront utiliser pour leurs personnages s'ils n'ont pas
//  envie de les créer eux-mêmes ; elles serviront plus tard aux monstres.
//  Deux onglets : Joueurs / monstres, et Créatures (les compétences des
//  créatures ennemies, plus tard). Des filtres qu'on clique pour afficher ou
//  masquer : feu + persistance terrain n'affiche que les techniques qui
//  contiennent les deux. Dans la Forge, le bouton de génération par IA devient
//  Grimoire : il ouvre le grimoire pour choisir une compétence ; celles que le
//  personnage ne peut pas équiper à cause des caps des caracs ne s'affichent
//  pas. Classer par types d'armes, et dans Magie par types de magie. »
//
//  Deux façons de l'ouvrir :
//    · « atelier » (Paramètres › Le monde et ses règles) : les deux onglets ;
//      « Nouvelle technique » ouvre la Forge sans héros (ouvrirForgeGrimoire,
//      competences.js), qui l'inscrit ici ; chaque technique se retouche ou
//      s'efface.
//    · « forge » (le bouton Grimoire de la Forge) : l'onglet Joueurs / monstres
//      seulement, recalculé pour le héros de la Forge ; « Choisir » remplit la
//      Forge, que le joueur peut encore retoucher avant de forger.
//
//  Les techniques vivent dans Grimoire_Techniques/{id} : une carte de la Forge
//  (Nom, Arme, Element, Fatigue, Initiative, Effets_Compiles, Composants…) et
//  son onglet (Onglet : "joueurs" | "creatures").
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { collection, getDocs, doc, deleteDoc } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const COLLECTION = "Grimoire_Techniques";
const ONGLETS = [["joueurs", "Joueurs / monstres"], ["creatures", "Créatures"]];
// Les types d'armes de la Forge, dans l'ordre de son menu.
const ARMES = [
    ["Arme légère CAC", "🗡️ Arme légère"], ["Arme lourde CAC", "🪓 Arme lourde"], ["Arme polyvalente", "⚔️ Arme polyvalente"],
    ["Arme légère Distance", "🏹 Arme à distance"], ["Magie", "✨ Magie"], ["Sans arme / Arme rp", "✊ Sans arme"]
];
// Magie et Sans arme se forgent toujours, quelle que soit l'arme en main (la Forge).
const ARMES_TOUJOURS = ["Magie", "Sans arme / Arme rp"];

const etat = { mode: "atelier", onglet: "joueurs", techniques: null, erreur: "", filtres: new Set(), confirmer: null };

const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Le texte d'un effet compilé (il porte quelques balises de mise en forme) : en texte seul.
const texteSeul = (html) => {
    try { return (new DOMParser().parseFromString(String(html || ""), "text/html").body.textContent || "").trim(); }
    catch (e) { return String(html || "").replace(/<[^>]*>/g, "").trim(); }
};
const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };

// -------------------------------------------------------------------------
//  CE QUE CONTIENT UNE TECHNIQUE
// -------------------------------------------------------------------------
const nomEffet = (id) => {
    const e = (window.EFFETS_BDD_CACHE || {})[id];
    return e && e.Nom ? String(e.Nom).trim() : "";
};
const elementsMagiques = () => window.ELEMENTS_MAGIQUES || [];

// Ses éléments : ceux de ses Attaques Magiques (puis l'Element enregistré).
function elementsDe(t) {
    const ids = new Set();
    ((t.Composants && t.Composants.actions) || []).forEach(a => { if (a && a.element) ids.add(a.element); });
    if (t.Element && t.Element !== "Aucun") {
        const el = elementsMagiques().find(e => e.id === t.Element || e.nom === t.Element);
        if (el) ids.add(el.id);
    }
    return elementsMagiques().filter(e => ids.has(e.id));
}
// Ses effets, par leur nom : actions et sous-effets (les effets compilés, à défaut).
function effetsDe(t) {
    const noms = new Set();
    ((t.Composants && t.Composants.actions) || []).forEach(a => {
        [a.baseEffetId, ...Object.keys(a.mods || {})].forEach(id => { const n = nomEffet(id); if (n) noms.add(n); });
    });
    if (!noms.size) (t.Effets_Compiles || []).forEach(e => { if (e && e.nom) noms.add(String(e.nom).trim()); });
    return [...noms];
}
// Les étiquettes que les filtres comparent : « arme:… », « element:… », « effet:… ».
function etiquettesDe(t) {
    return new Set([`arme:${t.Arme || ""}`, ...elementsDe(t).map(e => `element:${e.id}`), ...effetsDe(t).map(n => `effet:${n}`)]);
}
// Le type de magie d'un sort : son élément, sinon sa première action (Soin, Distorsion mentale…).
function typeDeMagie(t) {
    const el = elementsDe(t)[0];
    if (el) return `${el.icone} ${el.nom}`;
    const a = ((t.Composants && t.Composants.actions) || [])[0];
    const n = a ? nomEffet(a.baseEffetId) : "";
    return n || "Autres sorts";
}

// -------------------------------------------------------------------------
//  CE QUE L'ON VOIT
// -------------------------------------------------------------------------
// Les techniques de l'onglet ; dans la Forge, seulement celles que ce héros peut prendre,
// avec leur coût recalculé pour lui.
function visibles() {
    const liste = (etat.techniques || []).filter(t => (t.Onglet || "joueurs") === etat.onglet);
    if (etat.mode !== "forge") return liste.map(t => ({ t, cout: { fatigue: t.Fatigue, initiative: t.Initiative } }));
    const outils = window.outilsForge;
    const enMain = outils && typeof outils.typesArmesEquipeesPourForge === "function" ? outils.typesArmesEquipeesPourForge() : null;
    return liste.map(t => {
        if (!ARMES_TOUJOURS.includes(t.Arme) && enMain && !enMain.has(t.Arme)) return null;
        const cout = typeof window.techniquePourLaForge === "function" ? window.techniquePourLaForge(t) : { ok: false };
        return cout.ok ? { t, cout } : null;
    }).filter(Boolean);
}

function htmlFiltres(liste) {
    const presentes = new Set();
    liste.forEach(({ t }) => etiquettesDe(t).forEach(e => presentes.add(e)));
    // Un filtre coché reste visible, même s'il ne correspond plus à rien.
    etat.filtres.forEach(f => presentes.add(f));
    const puce = (cle, texte) => `<button type="button" class="gt-filtre${etat.filtres.has(cle) ? " actif" : ""}" data-gt="filtre" data-cle="${echapper(cle)}" aria-pressed="${etat.filtres.has(cle)}">${echapper(texte)}</button>`;
    const groupe = (titre, puces) => puces.length ? `<div class="gt-filtres-groupe"><span class="gt-filtres-titre">${titre}</span>${puces.join("")}</div>` : "";
    const armes = ARMES.filter(([v]) => presentes.has(`arme:${v}`)).map(([v, t]) => puce(`arme:${v}`, t));
    const elements = elementsMagiques().filter(e => presentes.has(`element:${e.id}`)).map(e => puce(`element:${e.id}`, `${e.icone} ${e.nom}`));
    const effets = [...presentes].filter(c => c.startsWith("effet:")).map(c => c.slice(6)).sort((a, b) => a.localeCompare(b, "fr"))
        .map(n => puce(`effet:${n}`, n));
    const tout = groupe("Armes", armes) + groupe("Éléments", elements) + groupe("Effets", effets);
    if (!tout) return "";
    return `<div class="gt-filtres">${tout}${etat.filtres.size ? `<button type="button" class="gt-lien" data-gt="effacer-filtres">Effacer les filtres</button>` : ""}</div>`;
}

// (v542) Le dessin de la zone d'une action : la grille de l'éditeur de zone de la Forge
// (dessinerGrilleZone, competences.js), même géométrie que le plateau (bord plat en haut).
// Le lanceur (⚔️) au centre, rouge s'il est dans sa zone (un soin), sauf à distance
// (Distance sur l'action, ou arme à distance).
function htmlZone(t, a) {
    const cases = (a.zoneHexes || []).filter(h => h && Number.isFinite(h.q) && Number.isFinite(h.r));
    if (!cases.length) return "";
    const aDistance = t.Arme === "Arme légère Distance"
        || [a.baseEffetId, ...Object.keys(a.mods || {})].some(id => nomEffet(id) === "Distance");
    const rayon = Math.max(2, ...cases.map(h => (Math.abs(h.q) + Math.abs(h.q + h.r) + Math.abs(h.r)) / 2));
    const R = 10, w = Math.ceil(R * (3 * rayon + 2)) + 2, hgt = Math.ceil(R * Math.sqrt(3) * (2 * rayon + 1)) + 2;
    const cx = w / 2, cy = hgt / 2;
    let corps = "";
    for (let q = -rayon; q <= rayon; q++) {
        for (let r = Math.max(-rayon, -q - rayon); r <= Math.min(rayon, -q + rayon); r++) {
            const x = cx + R * 1.5 * q, y = cy + R * Math.sqrt(3) * (r + q / 2);
            const prise = cases.some(h => h.q === q && h.r === r);
            const lanceur = q === 0 && r === 0 && !aDistance;
            const fond = prise ? "rgba(255,76,76,0.8)" : lanceur ? "gray" : "rgba(59,130,246,0.1)";
            const pts = [0, 1, 2, 3, 4, 5].map(i => `${(x + R * Math.cos(Math.PI / 3 * i)).toFixed(1)},${(y + R * Math.sin(Math.PI / 3 * i)).toFixed(1)}`).join(" ");
            corps += `<polygon points="${pts}" fill="${fond}" stroke="rgba(0,0,0,0.25)" stroke-width="1"${prise ? ` data-zone="1"` : ""}/>`;
            if (lanceur) corps += `<text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="middle" font-size="8">⚔️</text>`;
        }
    }
    const nom = nomEffet(a.baseEffetId);
    return `<figure class="gt-zone"><svg viewBox="0 0 ${w} ${hgt}" width="${w}" height="${hgt}" role="img" aria-label="Zone${nom ? ` : ${echapper(nom)}` : ""}">${corps}</svg>${nom ? `<figcaption>${echapper(nom)}</figcaption>` : ""}</figure>`;
}

function htmlTechnique({ t, cout }) {
    const effets = (t.Effets_Compiles || []).map(e => `<li${e && e.isMod ? ` class="gt-sous-effet"` : ""}><b>${echapper(e && e.nom)}</b> — ${echapper(texteSeul(e && e.desc))}</li>`).join("");
    const zones = ((t.Composants && t.Composants.actions) || []).map(a => a ? htmlZone(t, a) : "").join("");
    const els = elementsDe(t).map(e => `<span class="gt-element" title="${echapper(e.nom)}">${e.icone}</span>`).join("");
    let gestes = "";
    if (etat.mode === "forge") {
        gestes = etat.confirmer === t.id
            ? `<span class="gt-alerte">La Forge contient déjà des effets.</span><button type="button" class="btn-parametres gt-choisir" data-gt="choisir" data-id="${echapper(t.id)}" data-ok="1">Remplacer</button><button type="button" class="gt-lien" data-gt="annuler">Garder</button>`
            : `<button type="button" class="btn-parametres gt-choisir" data-gt="choisir" data-id="${echapper(t.id)}">Choisir</button>`;
    } else {
        gestes = etat.confirmer === t.id
            ? `<span class="gt-alerte">Effacer « ${echapper(t.Nom)} » du Grimoire ?</span><button type="button" class="btn-parametres gt-effacer" data-gt="effacer" data-id="${echapper(t.id)}" data-ok="1">Effacer</button><button type="button" class="gt-lien" data-gt="annuler">Garder</button>`
            : `<button type="button" class="btn-parametres" data-gt="modifier" data-id="${echapper(t.id)}">Modifier</button><button type="button" class="gt-lien gt-rouge" data-gt="effacer" data-id="${echapper(t.id)}">Effacer</button>`;
    }
    return `<article class="gt-technique" data-id="${echapper(t.id)}">
        <div class="gt-technique-entete"><span class="gt-technique-nom">${echapper(t.Nom || "Sans nom")}</span>${els}
          <span class="gt-couts"><span title="Fatigue">⚡ ${echapper(cout.fatigue ?? "?")}</span><span title="Initiative">⏱ ${echapper(cout.initiative ?? "?")}</span></span></div>
        ${effets ? `<ul class="gt-effets">${effets}</ul>` : ""}
        ${zones ? `<div class="gt-zones">${zones}</div>` : ""}
        <div class="gt-gestes">${gestes}</div>
      </article>`;
}

// Les sections : un type d'arme ; dans Magie, un type de magie.
function htmlListe(liste) {
    const parNom = (a, b) => String(a.t.Nom || "").localeCompare(String(b.t.Nom || ""), "fr");
    const autres = liste.filter(x => !ARMES.some(([v]) => v === x.t.Arme));
    const sections = ARMES.map(([v, titre]) => {
        const ici = liste.filter(x => x.t.Arme === v);
        if (!ici.length) return "";
        if (v !== "Magie") return `<section class="gt-section"><h4>${titre} <span class="gt-compte">${ici.length}</span></h4>${ici.sort(parNom).map(htmlTechnique).join("")}</section>`;
        // Les éléments d'abord (Feu, Foudre, Glace, Arcane), puis les autres sorts par nom.
        const rang = (ty) => { const i = elementsMagiques().findIndex(e => ty === `${e.icone} ${e.nom}`); return i < 0 ? 100 : i; };
        const types = [...new Set(ici.map(x => typeDeMagie(x.t)))].sort((a, b) => rang(a) - rang(b) || a.localeCompare(b, "fr"));
        return `<section class="gt-section"><h4>${titre} <span class="gt-compte">${ici.length}</span></h4>${types.map(ty => {
            const ceux = ici.filter(x => typeDeMagie(x.t) === ty).sort(parNom);
            return `<div class="gt-sous-section"><h5>${echapper(ty)} <span class="gt-compte">${ceux.length}</span></h5>${ceux.map(htmlTechnique).join("")}</div>`;
        }).join("")}</section>`;
    }).join("");
    const reste = autres.length ? `<section class="gt-section"><h4>Autres <span class="gt-compte">${autres.length}</span></h4>${autres.sort(parNom).map(htmlTechnique).join("")}</section>` : "";
    return sections + reste;
}

function html() {
    const tous = visibles();
    const filtrees = tous.filter(({ t }) => { const e = etiquettesDe(t); return [...etat.filtres].every(f => e.has(f)); });
    const onglets = etat.mode === "forge" ? "" : `<div class="gt-onglets" role="tablist">${ONGLETS.map(([id, titre]) =>
        `<button type="button" role="tab" class="gt-onglet${etat.onglet === id ? " actif" : ""}" data-gt="onglet" data-onglet="${id}" aria-selected="${etat.onglet === id}">${titre}</button>`).join("")}</div>`;
    const intro = etat.mode === "forge"
        ? `<p class="gt-intro">Les techniques du Grimoire que ce héros peut porter (son arme, le cap de ses caractéristiques). « Choisir » la pose dans la Forge : tu pourras encore la retoucher.</p>`
        : etat.onglet === "creatures"
            ? `<p class="gt-intro">Les compétences des créatures ennemies.</p>`
            : `<p class="gt-intro">Les techniques que les joueurs peuvent prendre dans la Forge, et qui serviront aux monstres.</p>`;
    const nouvelle = etat.mode === "forge" ? "" : `<button type="button" class="btn-parametres gt-nouvelle" data-gt="nouvelle">＋ Nouvelle technique</button>`;
    let corps;
    if (etat.erreur) corps = `<p class="gt-vide gt-alerte">${echapper(etat.erreur)}</p>`;
    else if (etat.techniques === null) corps = `<p class="gt-vide">Le Grimoire s'ouvre…</p>`;
    else if (!tous.length) corps = `<p class="gt-vide">${etat.mode === "forge" ? "Aucune technique du Grimoire n'est à la portée de ce héros pour l'instant." : "Aucune technique dans cet onglet."}</p>`;
    else if (!filtrees.length) corps = `<p class="gt-vide">Aucune technique ne contient tous ces filtres.</p>`;
    else corps = htmlListe(filtrees);
    return `<div class="forge-grimoire-entete"><h3>📖 Grimoire</h3><button type="button" class="btn-parametres" data-gt="fermer">Fermer</button></div>
        ${onglets}
        <div class="gt-corps">${intro}${nouvelle}
          ${etat.techniques && tous.length ? htmlFiltres(tous) : ""}
          ${etat.techniques && tous.length ? `<div class="gt-total">${filtrees.length} technique${filtrees.length > 1 ? "s" : ""}${etat.filtres.size ? ` sur ${tous.length}` : ""}</div>` : ""}
          <div class="gt-liste">${corps}</div></div>`;
}

// -------------------------------------------------------------------------
//  LA FENÊTRE
// -------------------------------------------------------------------------
function fenetre() {
    let f = document.getElementById("modale-grimoire-techniques");
    if (f) return f;
    f = document.createElement("div");
    f.id = "modale-grimoire-techniques";
    f.className = "modale-parchemin-jeu grimoire-techniques";
    f.setAttribute("role", "dialog");
    f.setAttribute("aria-label", "Grimoire des techniques");
    f.addEventListener("click", (ev) => {
        const c = ev.target.closest("[data-gt]");
        if (c && f.contains(c)) agir(c);
    });
    document.body.appendChild(f);
    return f;
}
function dessiner() {
    const f = document.getElementById("modale-grimoire-techniques");
    if (!f || f.style.display === "none") return;
    const defile = f.querySelector(".gt-corps");
    const haut = defile ? defile.scrollTop : 0;
    f.innerHTML = html();
    const nouveau = f.querySelector(".gt-corps");
    if (nouveau) nouveau.scrollTop = haut;
}
async function charger() {
    etat.techniques = null; etat.erreur = "";
    dessiner();
    try {
        const snap = await getDocs(collection(db, COLLECTION));
        const liste = [];
        snap.forEach(d => liste.push({ id: d.id, ...d.data() }));
        etat.techniques = liste;
    } catch (e) {
        console.error("Grimoire des techniques : la lecture", e);
        etat.techniques = [];
        etat.erreur = "Le Grimoire n'a pas pu être lu. Vérifie la connexion et rouvre-le.";
    }
    dessiner();
}

// `mode` : "atelier" (Paramètres) ou "forge" (le bouton de la Forge).
function ouvrir({ mode = "atelier" } = {}) {
    etat.mode = mode === "forge" ? "forge" : "atelier";
    if (etat.mode === "forge") etat.onglet = "joueurs";
    etat.confirmer = null;
    etat.filtres.clear();
    const f = fenetre();
    f.classList.toggle("depuis-forge", etat.mode === "forge");
    f.style.display = "flex";
    charger();
}
function fermer() {
    const f = document.getElementById("modale-grimoire-techniques");
    if (f) f.style.display = "none";
    etat.confirmer = null;
}

async function agir(c) {
    const a = c.dataset.gt, id = c.dataset.id;
    const tech = id ? (etat.techniques || []).find(t => t.id === id) : null;
    if (a === "fermer") { son(); fermer(); return; }
    if (a === "onglet") { son(); etat.onglet = c.dataset.onglet === "creatures" ? "creatures" : "joueurs"; etat.filtres.clear(); etat.confirmer = null; dessiner(); return; }
    if (a === "filtre") { son(); const k = c.dataset.cle; if (etat.filtres.has(k)) etat.filtres.delete(k); else etat.filtres.add(k); dessiner(); return; }
    if (a === "effacer-filtres") { son(); etat.filtres.clear(); dessiner(); return; }
    if (a === "annuler") { son(); etat.confirmer = null; dessiner(); return; }
    if (a === "nouvelle") { son(); if (typeof window.ouvrirForgeGrimoire === "function") window.ouvrirForgeGrimoire({ onglet: etat.onglet }); return; }
    if (a === "modifier" && tech) { son(); if (typeof window.ouvrirForgeGrimoire === "function") window.ouvrirForgeGrimoire({ onglet: tech.Onglet || "joueurs", technique: tech }); return; }
    if (a === "effacer" && tech) {
        son();
        if (!c.dataset.ok) { etat.confirmer = tech.id; dessiner(); return; }
        try {
            await deleteDoc(doc(db, COLLECTION, tech.id));
            etat.techniques = etat.techniques.filter(t => t.id !== tech.id);
        } catch (e) {
            console.error("Grimoire des techniques : l'effacement", e);
            etat.erreur = "La technique n'a pas pu être effacée.";
        }
        etat.confirmer = null;
        dessiner();
        return;
    }
    if (a === "choisir" && tech) {
        son();
        const fs = window.forgeState;
        if (fs && fs.actions && fs.actions.length && !c.dataset.ok) { etat.confirmer = tech.id; dessiner(); return; }
        if (typeof window.chargerTechniqueDansLaForge === "function" && window.chargerTechniqueDansLaForge(tech)) fermer();
        else { etat.confirmer = null; dessiner(); }
    }
}

// La Forge vient d'inscrire (ou de retoucher) une technique : elle apparaît dans son onglet.
function inscrite(tech) {
    if (!tech || !tech.id) return;
    if (Array.isArray(etat.techniques)) etat.techniques = [...etat.techniques.filter(t => t.id !== tech.id), tech];
    etat.onglet = tech.Onglet === "creatures" ? "creatures" : "joueurs";
    dessiner();
}

window.GRIMOIRE_TECHNIQUES = { ouvrir, fermer, inscrite, recharger: charger,
                               // pour les bancs
                               etiquettesDe, typeDeMagie, COLLECTION };
// Le bouton Grimoire de la Forge.
window.ouvrirGrimoireForge = () => ouvrir({ mode: "forge" });
