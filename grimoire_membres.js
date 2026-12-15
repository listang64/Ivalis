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
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };

let pages = null, infos = {}, sig = "";

function creer() {
    if (pages) return pages;
    const page = (cote) => { const el = document.createElement("div"); el.className = `page-grimoire page-papier ${cote} page-fiches page-membres`; el.id = "grimoire-membres-" + cote[0]; return el; };
    pages = { g: page("gauche"), d: page("droite") };
    pages.g.addEventListener("input", e => {
        if (e.target.matches(".recherche-clan")) filtrer(e.target.value);
    });
    for (const feuille of [pages.g, pages.d]) {
        feuille.addEventListener("load", imageChargee, true);
        feuille.addEventListener("error", imageAbsente, true);
    }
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
const gravures = globalThis.IMAGES.url("img:v1797324991/Ivalis/Personnages/clan-607.png");
const laurier = `<svg class="laurier-clan" viewBox="0 0 46 70" fill="currentColor" aria-hidden="true">
    <path d="M44 68Q-3 50 16 9" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <path d="M14 15Q12 7 23 0Q23 11 14 15M11 24Q2 21 5 9Q14 15 11 24M12 25Q13 14 25 12Q21 23 12 25M11 35Q1 32 0 21Q10 26 11 35M13 36Q10 26 23 21Q21 32 13 36M17 46Q4 44 2 33Q12 35 17 46M17 45Q11 36 23 31Q23 42 17 45M24 55Q13 57 7 46Q18 47 24 55M24 54Q16 49 24 39Q30 49 24 54M34 62Q24 68 14 58Q27 56 34 62M34 61Q25 58 29 47Q38 51 34 61"/>
</svg>`;
const frise = '<span class="grecque-lieu" aria-hidden="true"></span>';
const anneaux = `<svg class="anneaux-clan" aria-hidden="true" viewBox="0 0 40 28" fill="none" stroke="currentColor" stroke-width="3">
    <circle cx="14" cy="14" r="10"/><circle cx="26" cy="14" r="10"/></svg>`;
function gravure(motif) {
    return `<span class="gravure-clan ${motif}" aria-hidden="true"><img src="${gravures}" alt="" draggable="false"></span>`;
}
function titre(nom, motif) {
    return `<header><h2>${laurier}${nom}${laurier}</h2>${gravure(motif)}${frise}</header>`;
}
function principal(camp) {
    let joueur;
    try { joueur = localStorage.getItem("ID_JOUEUR_COURANT"); } catch { return ""; }
    if (!joueur) return "";
    const persos = window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || [];
    const id = R()?.herosPrincipal(joueur, persos, window.PARTIE_DATA?.Heros_Principaux);
    return id && camp.Membres?.[id] ? id : "";
}
function portrait(ref, nom) {
    // Le portrait original reste intact. Si la détection échoue, cadrer le haut de la silhouette.
    const source = ref && globalThis.IMAGES.url(ref, { ajustement: "visage" });
    const secours = ref && globalThis.IMAGES.url(ref, 480);
    return `<span class="visage-clan" aria-hidden="true">${source
        ? `<img draggable="false" alt="" src="${echapper(source)}" data-secours="${echapper(secours)}">`
        : echapper(nom.slice(0, 1).toUpperCase())}</span>`;
}
function imageChargee({ target: img }) {
    if (!img.closest?.(".visage-clan")) return;
    img.classList.toggle("en-pied", img.naturalHeight > img.naturalWidth * 1.24);
}
function imageAbsente({ target: img }) {
    if (img.closest?.(".gravure-clan")) {
        if (img.getAttribute("src") !== "images/grimoire/clan-607.jpg") img.src = "images/grimoire/clan-607.jpg";
    } else if (img.closest?.(".visage-clan")) {
        if (img.dataset.secours && img.dataset.secours !== img.getAttribute("src")) {
            img.src = img.dataset.secours;
            delete img.dataset.secours;
        } else {
            img.replaceWith(img.closest(".portrait-clan").dataset.nom.slice(0, 1).toUpperCase());
        }
    }
}

function ligne(id, camp, mien, narrateur = false) {
    const i = infos[id] || {}, mb = camp.Membres[id];
    const nom = i.nom || mb.Nom || id;
    const classe = i.classe || i.occupation || "sans classe";
    const detail = narrateur ? "Narrateur du clan" : i.heros ? classe + " · " + nomJoueur(i.joueur || mb.Joueur) : classe;
    const niveau = `<span class="niveau-clan">${laurier}Niv. ${Number(i.niveau) || 1}${laurier}</span><span class="chevron-clan" aria-hidden="true"></span>`;
    return `<li class="membre-clan${id === mien ? " mon-heros" : ""}">
        <button type="button" class="portrait-clan" data-action="membres" data-mb="liens" data-id="${echapper(id)}" data-nom="${echapper(nom)}"
            aria-label="Fils invisibles de ${echapper(nom)}" title="Ses fils invisibles">${portrait(i.portrait, nom)}${i.heros ? anneaux : ""}</button>
        <button type="button" class="ligne-clan" data-action="membres" data-mb="${narrateur ? "liens" : "fiche"}" data-id="${echapper(id)}" data-nom="${echapper(nom)}"
            ${id === mien ? 'aria-current="true" title="Mon héros"' : ""}>
            <span class="identite-clan"><b>${echapper(nom)}</b> <i>${echapper(detail)}</i></span>
            ${narrateur ? gravure("encrier") : niveau}
        </button></li>`;
}
function htmlGauche(camp, gr, mien) {
    const joueurs = gr.joueurs.includes(mien) ? [mien, ...gr.joueurs.filter(id => id !== mien)] : gr.joueurs;
    return `<div class="contenu-page registre-clan page-membres-gauche">
        ${titre("Héros", "temple")}
        <ul class="liste-clan defile-fiche">${joueurs.map(id => ligne(id, camp, mien)).join("")}</ul>
        <p class="vide-clan">${joueurs.length ? "Aucun héros trouvé." : "Aucun héros pour le moment."}</p>
        ${estDev() ? `<button type="button" class="lien-fiche creer-clan bouton-dev-clan" data-action="membres" data-mb="creer" title="Créer un nouveau personnage : l'ancien est effacé une fois le nouveau créé">Remplacer son personnage (DEV)</button>
        <button type="button" class="lien-fiche recruter-clan bouton-dev-clan" data-action="membres" data-mb="recruter-dev" title="Une recrue au peuple tiré au hasard ; sa fiche s'ouvre sur son installation">+ Recruter un PNJ (DEV)</button>
        <p class="note-membres" id="note-membres" aria-live="polite"></p>` : ""}
        <footer>${frise}<label>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="10" cy="10" r="7"/><path d="m15 15 7 7"/></svg>
          <input type="search" class="recherche-clan" placeholder="Rechercher un membre" aria-label="Rechercher un membre du clan" autocomplete="off">
        </label>${frise}</footer>
      </div>`;
}
function htmlDroite(camp, gr, mien) {
    let avant = null;
    const lignes = gr.pnj.map(id => {
        const tache = tacheDe(id, camp);
        const nom = tache === "chasser" ? "Chasse et cueillette" : nomTache(tache);
        const sep = tache === avant ? "" : `<li class="separation-clan tache-clan"><span>${echapper(nom)}</span></li>`;
        avant = tache;
        return sep + ligne(id, camp, mien);
    });
    return `<div class="contenu-page registre-clan page-membres-droite">
        ${titre("Compagnons", "campement")}
        <ul class="liste-clan defile-fiche">${lignes.join("")}</ul>
        <p class="vide-clan">${lignes.length ? "Aucun compagnon trouvé." : "Aucun compagnon au camp."}</p>
        ${gr.narrateur ? `<ul class="place-narrateur-clan">${ligne(gr.narrateur, camp, mien, true)}</ul>` : ""}
        ${frise}
      </div>`;
}
const normaliser = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function filtrer(recherche) {
    const mots = normaliser(recherche).split(/\s+/);
    for (const feuille of [pages.g, pages.d]) {
        const liste = feuille.querySelector(".liste-clan");
        let titre, visibles = 0;
        for (const ligne of liste.children) {
            if (ligne.classList.contains("separation-clan")) {
                titre = ligne;
                titre.hidden = true;
                continue;
            }
            const texte = normaliser(ligne.textContent + " " + (titre?.textContent || ""));
            ligne.hidden = !mots.every(m => texte.includes(m));
            if (!ligne.hidden) {
                if (titre) titre.hidden = false;
                visibles++;
            }
        }
        const narrateur = feuille.querySelector(".place-narrateur-clan");
        if (narrateur) narrateur.hidden = !mots.every(m => normaliser(narrateur.textContent).includes(m));
        liste.nextElementSibling.hidden = visibles > 0 || (narrateur && !narrateur.hidden);
        liste.scrollTop = 0;
    }
}
function maj(force) {
    if (!pages) return;
    const camp = C()?.lire?.();
    if (!camp) return;
    const gr = groupes(camp, infos), mien = principal(camp);
    const s = JSON.stringify([estDev(), mien, Object.entries(camp.Membres || {}).map(([id, mb]) => {
        const i = infos[id] || {};
        return [id, mb.Nom, mb.Tache, i.nom, i.heros, i.classe, i.occupation, i.niveau, i.portrait, i.heros && nomJoueur(i.joueur || mb.Joueur)];
    }), gr.narrateur]);
    if (!force && s === sig) return;
    sig = s;
    const champ = pages.g.querySelector(".recherche-clan");
    const recherche = champ?.value || "", actif = champ && champ === document.activeElement;
    const curseur = champ?.selectionStart;
    const positions = [pages.g, pages.d].map(p => p.querySelector(".liste-clan")?.scrollTop || 0);
    pages.g.innerHTML = htmlGauche(camp, gr, mien);
    pages.d.innerHTML = htmlDroite(camp, gr, mien);
    const nouveau = pages.g.querySelector(".recherche-clan");
    nouveau.value = recherche;
    filtrer(recherche);
    [pages.g, pages.d].forEach((p, i) => { p.querySelector(".liste-clan").scrollTop = positions[i]; });
    if (actif) { nouveau.focus({ preventScroll: true }); nouveau.setSelectionRange(curseur, curseur); }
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
    const champ = pages.g.querySelector(".recherche-clan");
    if (champ) champ.value = "";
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
