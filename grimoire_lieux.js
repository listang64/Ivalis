// =========================================================================
//  IVALIS — LES LIEUX CONNUS (v563)
// =========================================================================
//  Nico : « plus de marque-page pour le grimoire : tu vas rajouter dans le bandeau du menu, en haut, un bouton Lieux » ;
//  « tu vas mettre un point d'interrogation si tu dois afficher un lieu non découvert pour le moment » ; « en cliquant
//  sur une région, on garde l'animation de la loupe et ça ouvre la page listant les lieux, avec le lieu choisi ».
//  Le cahier « Exploration RP » (§ 08-09) : une double page — à gauche les régions connues (le nombre de lieux connus
//  seulement, une recherche par nom), à droite les lieux de la région ; un clic : la fiche du lieu, dans la même double
//  page — à gauche ce que le groupe en sait (région, connaissance, description observée, ce qu'on en dit), à droite son
//  image (seulement une fois visité : sinon un « ? ») et les bâtiments connus.
//  Rien que le registre de la partie (decouvertes.js) : jamais la fiche du narrateur (accroches, graines, secrets).
//  « Y aller » / « Chercher ce lieu » : la proposition de voyage habituelle (voyage_rp.js, le vote des joueurs
//  connectés) ; jamais un téléport (sauf l'outil DEV).
// =========================================================================
import { citeDe } from "./cites_monde.js?v=1";
import { db } from "./firebase-config.js?v=2";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import * as EX from "./exploration_pur.js?v=1";

const G = () => window.GRIMOIRE;
const DEC = () => window.DECOUVERTES || null;
const D = () => (window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.dessins) || {};
const lavis = (...a) => (D().lavis ? D().lavis(...a) : "");
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
const lieuxDuMonde = () => window.VILLAGES_REGIONAUX || {};
const partie = () => window.PARTIE_DATA || {};
const nomRegion = (n) => { const c = (window.CARTES_REGIONALES || {})[n]; return (c && c.nom) || (Number(n) > 0 ? `Région ${n}` : "Région inconnue"); };
const reduire = (url, l) => (url && globalThis.IMAGES ? globalThis.IMAGES.url(url, l) : url);   // (v566) le service des images
const court = (t, n) => { const s = String(t || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
const FLEURON = `<svg class="fleuron" viewBox="0 0 200 24" aria-hidden="true"><path d="M 8 12 C 40 4 70 4 92 12 M 108 12 C 130 4 160 4 192 12 M 92 12 C 96 6 104 6 108 12 C 104 18 96 18 92 12 Z"/><circle cx="100" cy="12" r="2.2"/></svg>`;
const TEINTE = { couleurs: ["#9a6a2a", "#b98a45", "#7a4f1c"], opacite: 0.3, nom: "lieux-connus" };

let pages = null, sig = "";
// La vue : une région choisie (ou toutes), une recherche, une fiche ouverte, un bâtiment déplié ; la note d'un geste.
const vue = { region: 0, recherche: "", fiche: "", batiment: "", note: "" };
const batiments = {};          // id → { nom, description, image } (lus à la demande)

function creer() {
    if (pages) return pages;
    const page = (cote) => { const el = document.createElement("div"); el.className = `page-grimoire page-papier ${cote} page-fiches page-lieux`; el.id = "grimoire-lieux-" + cote[0]; return el; };
    pages = { g: page("gauche"), d: page("droite") };
    // La recherche : la liste suit les lettres (la page de gauche, où est le champ, ne bouge pas).
    pages.g.addEventListener("input", (ev) => {
        if (!ev.target || !ev.target.classList || !ev.target.classList.contains("recherche-lieux")) return;
        vue.recherche = ev.target.value || "";
        pages.d.innerHTML = htmlRegistreDroite(etat());
    });
    return pages;
}
function poser() {
    const g = G();
    if (!g || typeof g.definirLieux !== "function" || !g.enPartie || !g.enPartie()) return;
    const { g: pg, d: pd } = creer();
    const avant = g.pagesLieux();
    if (avant.length === 2 && avant[0] === pg && avant[1] === pd) return;
    g.definirLieux([pg, pd]);
}

// ---------------------------------------------------------------------
//  CE QUE LE GROUPE SAIT
// ---------------------------------------------------------------------
const entrees = () => (DEC() && typeof DEC().liste === "function" ? DEC().liste() : []);
const nomDe = (e) => e.Nom_Connu || (lieuxDuMonde()[e.ID_Lieu || e.id] || {}).nom || "Lieu sans nom";
const reelDe = (e) => lieuxDuMonde()[e.ID_Lieu || e.id] || null;
const ici = () => partie().Lieu_Actuel || "";
const regionDuGroupe = () => Number((partie().Position_Groupe || {}).Region) || 0;
const voyageEnCours = () => { const v = partie().Voyage_Groupe; return !!(v && v.Id && v.Etat); };
// Les deux panoramas publics font exception à la règle de la première visite.
function imageDe(e) {
    const cite = citeDe(e.ID_Lieu || e.id);
    if (cite) return reelDe(e)?.image || globalThis.IMAGES.url(cite.image);
    return e.Etat === "visite" ? reelDe(e)?.image || "" : "";
}
function joursJusqua(e) {
    if (EX.rangEtat(e.Etat) < 2 || !window.VOYAGE_RP || typeof window.VOYAGE_RP.estimerJours !== "function") return 0;
    if (ici() && ici() === (e.ID_Lieu || e.id)) return 0;
    const r = reelDe(e);
    try { return r ? window.VOYAGE_RP.estimerJours({ cibleId: r.id }) : (e.Position ? window.VOYAGE_RP.estimerJours({ position: e.Position }) : 0); }
    catch (er) { return 0; }
}
const trier = (a, b) => (EX.rangEtat(b.Etat) - EX.rangEtat(a.Etat)) || nomDe(a).localeCompare(nomDe(b), "fr");
function correspond(e, recherche) {
    const n = EX.normaliserNom(recherche);
    if (!n) return true;
    return [nomDe(e), ...(e.Alias || [])].some(x => EX.normaliserNom(x).includes(n));
}
// Les régions à montrer : celles où le groupe connaît un lieu, celle où il est, celle qu'on a choisie.
export function regionsConnues(liste, regionGroupe, choisie) {
    const n = {};
    (liste || []).forEach(e => { const r = Number(e.Region) || 0; if (r > 0) n[r] = (n[r] || 0) + 1; });
    [regionGroupe, choisie].forEach(r => { if (Number(r) > 0 && !n[r]) n[r] = 0; });
    return Object.keys(n).map(Number).sort((a, b) => nomRegion(a).localeCompare(nomRegion(b), "fr")).map(r => ({ numero: r, nom: nomRegion(r), nombre: n[r] }));
}
function etat() {
    const liste = entrees().sort(trier);
    return { liste, regions: regionsConnues(liste, regionDuGroupe(), vue.region) };
}

// ---------------------------------------------------------------------
//  LA DOUBLE PAGE DU REGISTRE
// ---------------------------------------------------------------------
function htmlRegistreGauche(s) {
    const total = s.liste.length, rg = regionDuGroupe();
    const ligne = (numero, nom, nombre, extra) => `<li><button type="button" class="region-lieux${vue.region === numero ? " choisie" : ""}" data-action="lieux" data-li="region" data-region="${numero}">
        <b>${echapper(nom)}</b>${extra || ""}<span class="nombre-lieux">${nombre ? `${nombre} lieu${nombre > 1 ? "x" : ""} connu${nombre > 1 ? "s" : ""}` : "aucun lieu connu"}</span></button></li>`;
    return `<div class="contenu-page page-lieux-gauche defile-fiche">
        <div class="entete-groupe">${lavis(TEINTE, "lieux-connus-titre")}<span class="titre-page-fiche">Lieux découverts</span></div>${FLEURON}
        <input class="recherche-lieux" type="search" placeholder="Chercher un lieu…" value="${echapper(vue.recherche)}" aria-label="Chercher un lieu par son nom">
        <div class="sous-titre-groupe">Les régions</div>
        ${total || s.regions.length ? `<ul class="liste-regions-lieux">${ligne(0, "Toutes les régions", total)}${s.regions.map(r => ligne(r.numero, r.nom, r.nombre, r.numero === rg ? ` <small class="groupe-ici">· le groupe</small>` : "")).join("")}</ul>`
            : `<p class="fiche-attente">Le groupe ne connaît encore aucun lieu. Les lieux visités, ceux dont on entend parler dans le récit et ceux que l'éclaireur repère viendront s'inscrire ici.</p>`}
      </div>`;
}
function ligneLieu(e) {
    const img = imageDe(e), j = joursJusqua(e), y = ici() && ici() === (e.ID_Lieu || e.id);
    const note = e.Etat === "mentionne" ? ((e.Indices || [])[0] || {}).Texte : (e.Description_Connue || ((e.Indices || [])[0] || {}).Texte);
    const vignette = img ? `<img src="${echapper(reduire(img, 160))}" alt="" draggable="false" loading="lazy">` : `<span aria-hidden="true">?</span>`;
    return `<li><button type="button" class="lieu-connu etat-${echapper(e.Etat)}" data-action="lieux" data-li="fiche" data-id="${echapper(e.id)}">
        <span class="vignette-lieu${img ? "" : " inconnue"}">${vignette}</span>
        <span class="texte-lieu"><b>${echapper(nomDe(e))}</b>
          <small>${[e.Type_Connu, vue.region ? "" : nomRegion(e.Region)].filter(Boolean).map(echapper).join(" · ")}</small>
          ${note ? `<i>${echapper(court(note, 90))}</i>` : ""}</span>
        <span class="etat-lieu">${EX.NOMS_ETATS[e.Etat] || ""}${y ? "<em>le groupe y est</em>" : (j ? `<em>≈ ${j} jour${j > 1 ? "s" : ""}</em>` : "")}</span></button></li>`;
}
function htmlRegistreDroite(s) {
    const l = s.liste.filter(e => (!vue.region || Number(e.Region) === vue.region) && correspond(e, vue.recherche));
    const titre = vue.region ? nomRegion(vue.region) : "Tous les lieux";
    const vide = vue.recherche ? "Aucun lieu connu ne porte ce nom." : (vue.region ? "Aucun lieu connu dans cette région." : "Aucun lieu connu pour l'instant.");
    return `<div class="contenu-page page-lieux-droite defile-fiche">
        <div class="sous-titre-groupe">${echapper(titre)}</div>
        ${l.length ? `<ul class="liste-lieux">${l.map(ligneLieu).join("")}</ul>` : `<p class="fiche-attente">${vide}</p>`}
      </div>${(window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.FLECHE_DEFILE) || ""}`;
}

// ---------------------------------------------------------------------
//  LA FICHE D'UN LIEU
// ---------------------------------------------------------------------
function htmlActions(e) {
    const id = e.ID_Lieu || e.id, r = reelDe(e), rang = EX.rangEtat(e.Etat);
    if (ici() && ici() === id) return `<p class="note-lieux">Le groupe y est.</p>`;
    const j = joursJusqua(e), occupe = voyageEnCours();
    const bouton = rang >= 2 && (r || e.Position)
        ? `<button type="button" class="lien-fiche bouton-lieux" data-action="lieux" data-li="aller" data-id="${echapper(e.id)}"${occupe ? " disabled" : ""}>Y aller${j ? ` <small>(≈ ${j} jour${j > 1 ? "s" : ""})</small>` : ""}</button>`
        : `<button type="button" class="lien-fiche bouton-lieux" data-action="lieux" data-li="chercher" data-id="${echapper(e.id)}"${occupe ? " disabled" : ""} title="Le groupe sait seulement qu'il existe : trois jours de recherche au plus, une fois sur place">Chercher ce lieu</button>`;
    const dev = estDev() && (r || e.Position)
        ? `<button type="button" class="lien-fiche bouton-dev-clan" data-action="lieux" data-li="teleporter" data-id="${echapper(e.id)}">Téléporter le groupe ici (DEV)</button>` : "";
    return `<div class="actions-lieux">${bouton}${occupe ? `<small class="note-lieux">Un voyage est déjà en cours.</small>` : ""}${dev}</div>`;
}
function htmlFicheGauche(e) {
    const r = reelDe(e), rang = EX.rangEtat(e.Etat);
    const indices = (e.Indices || []).filter(i => i && i.Texte);
    const visite = e.Etat === "visite" && r;
    return `<div class="contenu-page page-lieux-gauche fiche-lieu defile-fiche">
        <button type="button" class="lien-fiche retour-lieux" data-action="lieux" data-li="registre">← Lieux découverts</button>
        <div class="entete-groupe">${lavis(TEINTE, "lieu-fiche-titre")}<span class="titre-page-fiche">${echapper(nomDe(e))}</span></div>${FLEURON}
        <p class="identite-lieu"><span class="etat-lieu etat-${echapper(e.Etat)}">${EX.NOMS_ETATS[e.Etat] || ""}</span>
          ${[e.Type_Connu, e.Region ? nomRegion(e.Region) : (rang < 2 ? "On ne sait pas où" : "")].filter(Boolean).map(echapper).join(" · ")}</p>
        ${(e.Alias || []).length ? `<p class="alias-lieu">Aussi appelé : ${e.Alias.map(echapper).join(", ")}</p>` : ""}
        ${rang < 2 ? `<p class="fiche-attente">Le groupe en a seulement entendu parler : il ne sait pas où le trouver.</p>` : ""}
        ${e.Description_Connue ? `<div class="sous-titre-groupe">${visite ? "Ce que le groupe en a vu" : "Ce que le groupe en sait"}</div><p class="description-lieu">${echapper(e.Description_Connue)}</p>` : ""}
        ${visite && (r.securite || r.peuple) ? `<p class="details-lieu">${[r.peuple ? `Peuple : ${r.peuple}` : "", r.securite ? `Sécurité : ${r.securite}` : ""].filter(Boolean).map(echapper).join(" · ")}</p>` : ""}
        ${indices.length ? `<div class="sous-titre-groupe">Ce qu'on en dit</div><ul class="indices-lieu">${indices.map(i => `<li class="${i.Fiabilite === "fiable" ? "fiable" : "incertain"}">${echapper(i.Texte)}</li>`).join("")}</ul>` : ""}
        ${htmlActions(e)}
        <p class="note-lieux" id="note-lieux" aria-live="polite">${echapper(vue.note)}</p>
      </div>`;
}
function htmlFicheDroite(e) {
    const img = imageDe(e);
    const bats = e.Etat === "visite" ? (e.Batiments_Connus || []) : [];
    const b = vue.batiment && batiments[vue.batiment];
    return `<div class="contenu-page page-lieux-droite fiche-lieu defile-fiche">
        <div class="image-lieu${img ? "" : " inconnue"}">${img ? `<img src="${echapper(reduire(img, 900))}" alt="${echapper(nomDe(e))}" draggable="false">`
            : `<span aria-hidden="true">?</span><small>${e.Etat === "visite" ? "L'image du lieu n'est pas encore faite." : "Le groupe n'y est pas encore allé."}</small>`}</div>
        ${bats.length ? `<div class="sous-titre-groupe">Les bâtiments connus</div><ul class="batiments-lieu">${bats.map(x => `<li><button type="button" class="ligne-clan${vue.batiment === x.Id ? " choisi" : ""}" data-action="lieux" data-li="batiment" data-id="${echapper(x.Id)}">${echapper(x.Nom || "Bâtiment")}</button>
            ${vue.batiment === x.Id ? `<div class="detail-batiment">${b ? `${b.image ? `<img src="${echapper(reduire(b.image, 500))}" alt="" draggable="false" loading="lazy">` : ""}<p>${echapper(court(b.description, 420) || "Rien de plus à en dire.")}</p>` : `<p class="fiche-attente">…</p>`}</div>` : ""}</li>`).join("")}</ul>` : ""}
      </div>${(window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.FLECHE_DEFILE) || ""}`;
}

// ---------------------------------------------------------------------
//  LE RENDU
// ---------------------------------------------------------------------
function maj(force) {
    if (!pages) return;
    const s = etat();
    const e = vue.fiche ? s.liste.find(x => x.id === vue.fiche) : null;
    if (vue.fiche && !e) vue.fiche = "";       // (aucune fiche inconnue : un id qui n'est pas au registre ne s'ouvre pas)
    const signature = JSON.stringify([vue, s.liste, ici(), partie().Position_Groupe, voyageEnCours(), estDev(), vue.batiment && batiments[vue.batiment]]);
    if (!force && signature === sig) return;
    sig = signature;
    // Le champ de recherche garde la main pendant qu'on écrit.
    const actif = document.activeElement, champ = actif && actif.classList && actif.classList.contains("recherche-lieux") && pages.g.contains(actif);
    const curseur = champ ? actif.selectionStart : null;
    pages.g.innerHTML = e ? htmlFicheGauche(e) : htmlRegistreGauche(s);
    pages.d.innerHTML = e ? htmlFicheDroite(e) : htmlRegistreDroite(s);
    if (champ) { const c = pages.g.querySelector(".recherche-lieux"); if (c) { c.focus(); try { c.setSelectionRange(curseur, curseur); } catch (er) {} } }
}
const noter = (t) => { vue.note = t || ""; const n = document.getElementById("note-lieux"); if (n) n.textContent = vue.note; };
async function lireBatiment(id) {
    if (batiments[id]) return;
    try {
        const s = await getDoc(doc(db, "Monde_Batiment", id));
        const b = s.exists() ? s.data() : {};
        batiments[id] = { nom: b.Nom_Batiment || "", description: b.Description_Details || "", image: b.URL_Cloudinary || "" };
    } catch (e) { batiments[id] = { nom: "", description: "", image: "" }; }
    maj(true);
}

// ---------------------------------------------------------------------
//  LES GESTES
// ---------------------------------------------------------------------
export async function agir(cible) {
    const li = cible.dataset.li, id = cible.dataset.id || "";
    if (li === "region") { son(); vue.region = Number(cible.dataset.region) || 0; maj(true); return; }
    if (li === "registre") { son(); vue.fiche = ""; vue.batiment = ""; vue.note = ""; maj(true); return; }
    if (li === "fiche") { son(); if (DEC() && DEC().entree(id)) { vue.fiche = id; vue.batiment = ""; vue.note = ""; } maj(true); return; }
    if (li === "batiment") { son(); vue.batiment = vue.batiment === id ? "" : id; maj(true); if (vue.batiment) lireBatiment(id); return; }
    const e = DEC() && DEC().entree(id);
    if (!e) return;
    if (li === "aller" || li === "chercher") {
        son();
        if (!window.VOYAGE_RP || typeof window.VOYAGE_RP.proposer !== "function") return noter("Le voyage n'est pas prêt.");
        noter("Le groupe en parle…");
        const o = li === "aller" ? { mode: "aller", cibleId: e.ID_Lieu || e.id, nom: nomDe(e), source: "lieux", silencieux: true }
                                 : { mode: "chercher", cibleId: e.id, nom: nomDe(e), region: Number(e.Region) || 0, source: "lieux", silencieux: true };
        let r = null;
        try { r = await window.VOYAGE_RP.proposer(o); } catch (er) { console.warn("[Lieux] Le voyage :", er); }
        if (!r) return noter("Le voyage n'a pas pu être proposé.");
        if (r.refus) return noter(r.refus);
        if (r.occupe) return noter("Un voyage est déjà en cours.");
        if (r.combat) return noter("Pas pendant un combat.");
        noter(r.vote ? "Le vote est lancé : chacun dit s'il est d'accord." : "Le groupe se met en route.");
        return;
    }
    if (li === "teleporter" && estDev()) {
        son();
        const r = reelDe(e), pos = r ? { Region: r.numero, x: r.x, y: r.y, Lieu: r.id } : (e.Position ? { ...e.Position, Lieu: "" } : null);
        if (!pos || typeof window.teleporterGroupe !== "function") return noter("Le téléport n'est pas prêt.");
        const ok = await window.teleporterGroupe(pos);
        noter(ok ? "Le groupe y est." : "Le téléport n'a pas pu se faire.");
        maj(true);
    }
}
// o = { region, fiche } : la double page s'ouvre sur le registre (le bouton Lieux), une région (la carte du monde),
// ou la fiche d'un lieu connu (une notification).
export function ouvrir(o = {}) {
    const g = G();
    if (!g || !g.enPartie || !g.enPartie()) return false;
    poser();
    if (!pages || !g.pagesLieux().length) return false;
    vue.fiche = o.fiche && DEC() && DEC().entree(o.fiche) ? o.fiche : "";
    vue.batiment = ""; vue.note = "";
    if (o.region !== undefined) vue.region = Number(o.region) || 0;
    else if (vue.fiche) vue.region = Number((DEC().entree(vue.fiche) || {}).Region) || 0;
    if (o.region !== undefined || o.fiche) vue.recherche = "";
    maj(true);
    signaler(false);
    const aller = (essai) => {
        const i = g.indexDe(pages.g);
        if (i < 0) { if (essai < 30) setTimeout(() => aller(essai + 1), 100); return; }
        g.allerALaPage(i);
    };
    aller(0);
    return true;
}
// Le signal discret d'une nouvelle découverte, sur l'onglet Lieux (éteint à l'ouverture de la page).
function signaler(oui) {
    const b = document.querySelector('.onglet-livre[data-onglet="lieux"]');
    if (b) b.classList.toggle("nouveaute", !!oui);
}
window.addEventListener("lieu-decouvert", () => signaler(true));
window.addEventListener("zones-livre-maj", () => maj(true));
window.addEventListener("cartes-regionales-maj", () => maj(true));
window.addEventListener("decouvertes-maj", () => { try { maj(); } catch (e) {} });

// La veille : en partie, la double page est dans le livre et suit le registre.
setInterval(() => {
    if (document.hidden) return;
    try { const g = G(); if (!g || !g.enPartie || !g.enPartie()) return; poser(); maj(); } catch (e) { console.warn("Le livre : les lieux connus", e); }
}, 1500);

window.GRIMOIRE_LIEUX = { ouvrir, agir, regionsConnues, maj: () => maj(true), vue: () => ({ ...vue }), pages: () => (pages ? [pages.g, pages.d] : []) };
