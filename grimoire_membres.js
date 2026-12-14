// =========================================================================
//  IVALIS — LES MEMBRES DU CLAN (v515)
// =========================================================================
//  Nico : « le marque-page des personnages : plus de bulles ; il ouvre une
//  double page "Les membres du clan" avec tous les personnages du camp, triés :
//  les personnages des joueurs, puis les PNJ jouables ; un avatar rond comme
//  dans la gestion, et "nom - classe - lvl" ; un clic ouvre sa fiche ; le
//  narrateur a sa place à lui. »
//
//  La double page vit dans le livre (grimoire.js : definirMembres), en partie,
//  quand le clan a un camp. Les membres : camp.js (infosMembres).
// =========================================================================

const G = () => window.GRIMOIRE;
const C = () => window.CAMP || null;
const R = () => (window.CAMP && window.CAMP.regles) || null;
const D = () => (window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.dessins) || {};
const lavis = (...a) => (D().lavis ? D().lavis(...a) : "");
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };
const FLEURON = `<svg class="fleuron" viewBox="0 0 200 24" aria-hidden="true"><path d="M 8 12 C 40 4 70 4 92 12 M 108 12 C 130 4 160 4 192 12 M 92 12 C 96 6 104 6 108 12 C 104 18 96 18 92 12 Z"/><circle cx="100" cy="12" r="2.2"/></svg>`;
const TEINTE = { couleurs: ["#8a5fb0", "#a37cc4", "#6d4890"], opacite: 0.3, nom: "membres-clan" };

let pages = null, infos = {}, sig = "";

function creer() {
    if (pages) return pages;
    const page = (cote) => { const el = document.createElement("div"); el.className = `page-grimoire page-papier ${cote} page-fiches page-membres`; el.id = "grimoire-membres-" + cote[0]; return el; };
    pages = { g: page("gauche"), d: page("droite") };
    return pages;
}
function poser() {
    const g = G();
    if (!g || typeof g.definirMembres !== "function" || !g.enPartie || !g.enPartie()) return;
    const camp = C() && C().lire ? C().lire() : null;
    if (!camp) { if (g.pagesMembres().length) g.definirMembres([]); return; }
    const { g: pg, d: pd } = creer();
    const avant = g.pagesMembres();
    if (avant.length === 2 && avant[0] === pg && avant[1] === pd) return;
    g.definirMembres([pg, pd]);
}
async function lireInfos() {
    if (!C() || !C().infosMembres) return;
    try { infos = await C().infosMembres(); } catch (e) { console.warn("[Membres] :", e); }
    maj(true);
}

// LES GROUPES : les personnages des joueurs ; les PNJ jouables ; le narrateur. Alphabétiques.
// (v522) Nico : « une toute petite séparation pour séparer les personnages selon leurs tâches au camp » et « séparer les
// personnages de chaque joueur » : les personnages des joueurs rangés par joueur, les PNJ par tâche (le repos en dernier),
// puis par nom.
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
export const tacheDe = (id, camp) => ((((camp || {}).Membres || {})[id] || {}).Tache) || "";
export function nomTache(t) { const T = (R() && R().TACHES) || {}; return t ? ((T[t] && T[t].nom) || t) : "Au repos"; }
const rangTache = (t) => { const k = Object.keys((R() && R().TACHES) || {}); return t && k.includes(t) ? k.indexOf(t) : 99; };
export const nomJoueur = (j) => (j && typeof window.nomDuJoueurLivre === "function" && window.nomDuJoueurLivre(j)) || (j ? "Un joueur" : "Sans joueur");
export function groupes(camp, info) {
    const P = R(), membres = (camp && camp.Membres) || {};
    const nom = (id) => String((info[id] || {}).nom || (membres[id] || {}).Nom || id);
    const tri = (a, b) => nom(a).localeCompare(nom(b), "fr");
    const ids = Object.keys(membres);
    const narrateur = ids.find(id => P && P.estThemes(id, membres[id])) || null;
    const autres = ids.filter(id => id !== narrateur);
    const parJoueur = (a, b) => nomJoueur((info[a] || {}).joueur).localeCompare(nomJoueur((info[b] || {}).joueur), "fr") || tri(a, b);
    const parTache = (a, b) => (rangTache(tacheDe(a, camp)) - rangTache(tacheDe(b, camp))) || tri(a, b);
    return { joueurs: autres.filter(id => (info[id] || {}).heros).sort(parJoueur), pnj: autres.filter(id => !(info[id] || {}).heros).sort(parTache), narrateur };
}
// Une liste coupée en paquets : une fine séparation, et son nom en tout petit, à chaque changement de paquet.
// (v557) Nico : « dans la page membres du camp, mets les titres de tâches en plus gros, gras et vert foncé » (`tache`).
function listeEnPaquets(ids, cle, titre, camp, tache) {
    let avant = null;
    return `<ul class="liste-clan">${ids.map(id => {
        const k = cle(id), sep = k !== avant ? `<li class="separation-clan${tache ? " tache-clan" : ""}" aria-hidden="true"><span>${echapper(titre(k))}</span></li>` : "";
        avant = k;
        return sep + ligne(id, camp);
    }).join("")}</ul>`;
}
function ligne(id, camp) {
    const i = infos[id] || {}, mb = ((camp || {}).Membres || {})[id] || {};
    const nom = i.nom || mb.Nom || id;
    const portrait = i.portrait ? `<img src="${echapper(globalThis.IMAGES.url(i.portrait))}" alt="" draggable="false">` : `<span>${echapper(String(nom).slice(0, 1).toUpperCase())}</span>`;
    return `<li class="membre-clan">
        <button type="button" class="portrait-clan" data-action="membres" data-mb="liens" data-id="${echapper(id)}" data-nom="${echapper(nom)}" title="Ses fils invisibles">${portrait}</button>
        <button type="button" class="ligne-clan" data-action="membres" data-mb="fiche" data-id="${echapper(id)}"><b>${echapper(nom)}</b> — ${echapper(i.classe || "sans classe")} — niv. ${Number(i.niveau) || 1}</button></li>`;
}
function htmlGauche(camp, gr) {
    return `<div class="contenu-page page-membres-gauche defile-fiche">
        <div class="entete-groupe">${lavis(TEINTE, "membres-clan-titre")}<span class="titre-page-fiche">Les membres du clan</span></div>${FLEURON}
        <div class="sous-titre-groupe">Les personnages des joueurs</div>
        ${gr.joueurs.length ? listeEnPaquets(gr.joueurs, id => (infos[id] || {}).joueur || "", nomJoueur, camp) : `<p class="fiche-attente">Aucun personnage de joueur pour l'instant.</p>`}
        ${estDev() ? `<button type="button" class="lien-fiche creer-clan bouton-dev-clan" data-action="membres" data-mb="creer" title="Créer un nouveau personnage : l'ancien est effacé une fois le nouveau créé">Remplacer son personnage (DEV)</button>
        <button type="button" class="lien-fiche recruter-clan bouton-dev-clan" data-action="membres" data-mb="recruter-dev" title="Une recrue au peuple tiré au hasard ; sa fiche s'ouvre sur son installation">+ Recruter un PNJ (DEV)</button>
        <p class="note-membres" id="note-membres" aria-live="polite"></p>` : ""}
      </div>`;
}
function htmlDroite(camp, gr) {
    return `<div class="contenu-page page-membres-droite defile-fiche">
        <div class="sous-titre-groupe">Les PNJ jouables</div>
        ${gr.pnj.length ? listeEnPaquets(gr.pnj, id => tacheDe(id, camp), nomTache, camp, true) : `<p class="fiche-attente">Aucun PNJ dans le clan.</p>`}
        ${gr.narrateur ? `<div class="place-narrateur-clan"><div class="sous-titre-groupe">Le narrateur</div><ul class="liste-clan">${ligne(gr.narrateur, camp)}</ul></div>` : ""}
      </div>${(window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.FLECHE_DEFILE) || ""}`;
}
function maj(force) {
    if (!pages) return;
    const camp = C() && C().lire ? C().lire() : null;
    const s = JSON.stringify([camp && camp.Membres, infos, estDev()]);
    if (!force && s === sig) return;
    sig = s;
    const gr = groupes(camp, infos);
    pages.g.innerHTML = htmlGauche(camp, gr);
    pages.d.innerHTML = htmlDroite(camp, gr);
}

// LES GESTES : un membre, sa fiche (un PNJ sans fiche d'aventurier : elle est créée, comme dans la gestion ; le
// narrateur : ses fils invisibles) ; créer un personnage.
export async function agir(cible) {
    const mb = cible.dataset.mb, id = cible.dataset.id;
    // (v522) DEV : une recrue de toutes pièces (recrutement.js) ; son nom ouvre sa fiche, qui demande son installation.
    if (mb === "recruter-dev") {
        son();
        const note = (t) => { const n = document.getElementById("note-membres"); if (n) n.textContent = t; };
        if (!window.RECRUTEMENT || !window.RECRUTEMENT.recruterPnjDev) return note("Le recrutement n'est pas prêt.");
        note("Une recrue arrive…");
        const r = await window.RECRUTEMENT.recruterPnjDev();
        if (r && r.refus) return note(r.refus);
        await lireInfos();
        note(r ? `${r.nom} (${r.race}) rejoint le camp : touche son nom pour l'installer.` : "");
        return;
    }
    // (v524) Nico : « renomme Créer un personnage en Remplacer son personnage, et que ça le remplace » : la création
    // d'un nouveau personnage efface l'ancien (app.js, sauvegarderFichePersonnage, remplacerAnciensPersonnages).
    if (mb === "creer") {
        son();
        if (typeof window.confirm === "function" && !window.confirm("Créer un nouveau personnage ? Une fois créé, ton personnage actuel sera effacé (fiche, images, place au camp).")) return;
        if (window.GRIMOIRE_CREATION && window.GRIMOIRE_CREATION.commencer && window.GRIMOIRE_CREATION.commencer()) return;
        if (typeof window.ouvrirCreationHero === "function") window.ouvrirCreationHero();
        return;
    }
    // (v536) Nico : « dans la liste des membres, cliquer sur l'avatar rond d'un PNJ ou d'un joueur ouvre ses fils invisibles ».
    if (mb === "liens" && id) {
        son();
        if (window.GRIMOIRE_LIENS && typeof window.GRIMOIRE_LIENS.ouvrir === "function") window.GRIMOIRE_LIENS.ouvrir({ id, nom: cible.dataset.nom || "", exact: true });
        return;
    }
    if (mb !== "fiche" || !id) return;
    son();
    const camp = C() && C().lire ? C().lire() : null, m = ((camp || {}).Membres || {})[id];
    let aSaFiche = (window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || []).some(h => h && h.idPersonnage === id);
    if (!aSaFiche && m && R() && !R().estThemes(id, m) && window.RECRUTEMENT && window.RECRUTEMENT.assurerFiche) aSaFiche = !(await window.RECRUTEMENT.assurerFiche(id));
    if (aSaFiche && window.GRIMOIRE_FICHES) { window.GRIMOIRE_FICHES.ouvrir(id); return; }
    if (window.GRIMOIRE_LIENS) window.GRIMOIRE_LIENS.ouvrir({ id, nom: (infos[id] || {}).nom || (m || {}).Nom || id, exact: true });
}
export function ouvrir() {
    const g = G();
    if (!g || !g.enPartie || !g.enPartie()) return false;
    poser();
    if (!pages || !g.pagesMembres().length) return false;
    maj(true);
    lireInfos();
    const aller = (essai) => {
        const i = g.indexDe(pages.g);
        if (i < 0) { if (essai < 30) setTimeout(() => aller(essai + 1), 100); return; }
        g.allerALaPage(i);
    };
    aller(0);
    return true;
}
// La veille : en partie, la double page est dans le livre et suit le clan.
setInterval(() => {
    if (document.hidden) return;
    try { const g = G(); if (!g || !g.enPartie || !g.enPartie()) return; poser(); maj(); } catch (e) { console.warn("Le livre : les membres du clan", e); }
}, 1500);

window.GRIMOIRE_MEMBRES = { ouvrir, agir, groupes, maj: () => maj(true), pages: () => (pages ? [pages.g, pages.d] : []) };
