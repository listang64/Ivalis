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
export function groupes(camp, info) {
    const P = R(), membres = (camp && camp.Membres) || {};
    const nom = (id) => String((info[id] || {}).nom || (membres[id] || {}).Nom || id);
    const tri = (a, b) => nom(a).localeCompare(nom(b), "fr");
    const ids = Object.keys(membres);
    const narrateur = ids.find(id => P && P.estThemes(id, membres[id])) || null;
    const autres = ids.filter(id => id !== narrateur);
    return { joueurs: autres.filter(id => (info[id] || {}).heros).sort(tri), pnj: autres.filter(id => !(info[id] || {}).heros).sort(tri), narrateur };
}
function ligne(id, camp) {
    const i = infos[id] || {}, mb = ((camp || {}).Membres || {})[id] || {};
    const nom = i.nom || mb.Nom || id;
    const portrait = i.portrait ? `<img src="${echapper(i.portrait)}" alt="" draggable="false">` : `<span>${echapper(String(nom).slice(0, 1).toUpperCase())}</span>`;
    return `<li class="membre-clan">
        <button type="button" class="portrait-gestion portrait-clan" data-action="membres" data-mb="fiche" data-id="${echapper(id)}" title="Sa fiche">${portrait}</button>
        <button type="button" class="ligne-clan" data-action="membres" data-mb="fiche" data-id="${echapper(id)}"><b>${echapper(nom)}</b> — ${echapper(i.classe || "sans classe")} — niv. ${Number(i.niveau) || 1}</button></li>`;
}
function htmlGauche(camp, gr) {
    return `<div class="contenu-page page-membres-gauche defile-fiche">
        <div class="entete-groupe">${lavis(TEINTE, "membres-clan-titre")}<span class="titre-page-fiche">Les membres du clan</span></div>${FLEURON}
        <div class="sous-titre-groupe">Les personnages des joueurs</div>
        ${gr.joueurs.length ? `<ul class="liste-clan">${gr.joueurs.map(id => ligne(id, camp)).join("")}</ul>` : `<p class="fiche-attente">Aucun personnage de joueur pour l'instant.</p>`}
        <button type="button" class="lien-fiche creer-clan" data-action="membres" data-mb="creer">+ Créer un personnage</button>
      </div>`;
}
function htmlDroite(camp, gr) {
    return `<div class="contenu-page page-membres-droite defile-fiche">
        <div class="sous-titre-groupe">Les PNJ jouables</div>
        ${gr.pnj.length ? `<ul class="liste-clan">${gr.pnj.map(id => ligne(id, camp)).join("")}</ul>` : `<p class="fiche-attente">Aucun PNJ dans le clan.</p>`}
        ${gr.narrateur ? `<div class="place-narrateur-clan"><div class="sous-titre-groupe">Le narrateur</div><ul class="liste-clan">${ligne(gr.narrateur, camp)}</ul></div>` : ""}
      </div>${(window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.FLECHE_DEFILE) || ""}`;
}
function maj(force) {
    if (!pages) return;
    const camp = C() && C().lire ? C().lire() : null;
    const s = JSON.stringify([camp && camp.Membres, infos]);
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
    if (mb === "creer") {
        son();
        if (window.GRIMOIRE_CREATION && window.GRIMOIRE_CREATION.commencer && window.GRIMOIRE_CREATION.commencer()) return;
        if (typeof window.ouvrirCreationHero === "function") window.ouvrirCreationHero();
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
