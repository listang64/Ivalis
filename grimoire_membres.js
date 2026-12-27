// =========================================================================
//  IVALIS — LES MEMBRES DU CLAN (v515)
// =========================================================================
//  (v672) Toucher un encart, où que ce soit, ouvre un petit choix : la fiche du
//  personnage, ses relations, lui parler en privé (choisir).
//
//  La double page vit dans le livre (grimoire.js : definirMembres), en partie,
//  quand le clan a un camp. Les membres : camp.js (infosMembres).
// =========================================================================

import { silhouette } from "./portrait_livre.js?v=3";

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
// Les fiches et le camp arrivent sur deux écoutes indépendantes. Préparer
// les deux feuilles dès leur arrivée, même si on reste sur la carte.
let lecture = null, cleLue = "", derniereLecture = 0;
window.addEventListener("partie-courante-maj", () => {
    lecture = null;
    infos = {};
    sig = cleLue = "";
    derniereLecture = 0;
    pages?.g.replaceChildren();
    pages?.d.replaceChildren();
});

function preparer(actualiser = false) {
    const camp = C()?.lire?.(), partie = window.ID_PARTIE_COURANTE;
    if (!partie || !G()?.enPartie() || !camp) return;
    poser();
    const heros = window.PERSOS_JOUEURS_PARTIE || [];
    const cle = JSON.stringify([partie, Object.keys(camp.Membres || {}), heros.map(h => [
        h.idPersonnage, h.idJoueur, h.prenom, h.nom, h.classe, h.niveau, h.librePourTous,
        h.urlCloudinary, h.urlAvatarEquipe, h.urlPortraitReference
    ])]);
    if (lecture?.cle === cle) return lecture.promesse;
    lecture = null; // Une réponse précédente ne peut pas écraser le nouveau clan.
    if (cle === cleLue && (!actualiser || Date.now() - derniereLecture < 30000)) {
        maj();
        return;
    }
    const demande = { cle };
    lecture = demande;
    demande.promesse = lireInfos(demande, partie);
    return demande.promesse;
}

async function lireInfos(demande, partie) {
    try {
        const nouvelles = await C().infosRegistre();
        if (lecture !== demande || partie !== window.ID_PARTIE_COURANTE || !G()?.enPartie()) return;
        infos = nouvelles;
        cleLue = demande.cle;
        derniereLecture = Date.now();
        maj();
    } catch (e) { console.warn("[Membres] :", e); }
    finally { if (lecture === demande) lecture = null; }
}

// LES GROUPES : les personnages des joueurs ; les PNJ jouables ; le narrateur. Alphabétiques.
// (v522) Nico : « séparer les personnages de chaque joueur » : les personnages des joueurs rangés par joueur.
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
export const nomJoueur = (j) => (j && typeof window.nomDuJoueurLivre === "function" && window.nomDuJoueurLivre(j)) || (j ? "Un joueur" : "Sans joueur");
export function groupes(camp, info) {
    const P = R(), membres = (camp && camp.Membres) || {};
    const nom = (id) => String((info[id] || {}).nom || (membres[id] || {}).Nom || id);
    const tri = (a, b) => nom(a).localeCompare(nom(b), "fr");
    const ids = Object.keys(membres);
    const narrateur = ids.find(id => P && P.estThemes(id, membres[id])) || null;
    const autres = ids.filter(id => id !== narrateur);
    const parJoueur = (a, b) => nomJoueur((info[a] || {}).joueur).localeCompare(nomJoueur((info[b] || {}).joueur), "fr") || tri(a, b);
    return { joueurs: autres.filter(id => (info[id] || {}).heros).sort(parJoueur), pnj: autres.filter(id => !(info[id] || {}).heros).sort(tri), narrateur };
}
const gravures = globalThis.IMAGES.url("img:v1797324991/Ivalis/Personnages/clan-607.png", { fondTransparent: true });
const laurier = `<svg class="laurier-clan" viewBox="0 0 46 70" fill="currentColor" aria-hidden="true">
    <path d="M44 68Q-3 50 16 9" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <path d="M14 15Q12 7 23 0Q23 11 14 15M11 24Q2 21 5 9Q14 15 11 24M12 25Q13 14 25 12Q21 23 12 25M11 35Q1 32 0 21Q10 26 11 35M13 36Q10 26 23 21Q21 32 13 36M17 46Q4 44 2 33Q12 35 17 46M17 45Q11 36 23 31Q23 42 17 45M24 55Q13 57 7 46Q18 47 24 55M24 54Q16 49 24 39Q30 49 24 54M34 62Q24 68 14 58Q27 56 34 62M34 61Q25 58 29 47Q38 51 34 61"/>
</svg>`;
const frise = '<span class="grecque-lieu" aria-hidden="true"></span>';
function gravure(motif) {
    return `<span class="gravure-clan ${motif}" aria-hidden="true"><img src="${gravures}" alt="" draggable="false"></span>`;
}
function titre(nom, motif) {
    return `<header>${gravure(motif)}<h2>${nom}</h2>${frise}</header>`;
}
function principal(camp) {
    const joueur = moi();
    if (!joueur) return "";
    const persos = window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || [];
    const id = R()?.herosPrincipal(joueur, persos, window.PARTIE_DATA?.Heros_Principaux);
    return id && camp.Membres?.[id] ? id : "";
}
function portrait(ref, nom) {
    // Garder les épaules et la transparence de l’avatar d’origine.
    const source = ref && globalThis.IMAGES.url(ref, 480);
    return `<span class="visage-clan" aria-hidden="true">${source
        ? `<img decoding="async" draggable="false" alt="" ${globalThis.IMAGES.id(ref) ? 'crossorigin="anonymous"' : ""} src="${echapper(source)}">`
        : echapper(nom.slice(0, 1).toUpperCase())}</span>`;
}
// Les portraits en pied peuvent
// avoir de grandes marges transparentes et une tête décalée de l'axe du corps.
function cadrageSilhouette(img) {
    const h = 128, w = Math.max(1, Math.round(h * img.naturalWidth / img.naturalHeight));
    if (w > h) return null;
    const defaut = w < h / 1.24 ? { x: .5, haut: 0, hauteur: .43 } : null;
    const profil = silhouette(img, w, h);
    if (!profil) return defaut;
    const { lignes, gauche, droite } = profil;
    if (lignes.length < 20) return defaut;
    const haut = lignes[0].y, taille = lignes.at(-1).y - haut + 1;
    if (taille < 1.15 * (droite - gauche)) return null;
    const tete = lignes.filter(l => l.y >= haut + taille * .05 && l.y <= haut + taille * .15);
    if (!tete.length || tete.every(l => l.largeur === w)) return defaut;
    const centres = tete.map(l => l.centre).sort((a, b) => a - b);
    // Conserver un peu d’air au-dessus des cheveux et couper à mi-torse.
    return { x: centres[Math.floor(centres.length / 2)] / w, haut: Math.max(0, haut - 2) / h, hauteur: taille * .42 / h };
}
function imageChargee({ target: img }) {
    if (!img.closest?.(".visage-clan")) return;
    const cadre = cadrageSilhouette(img);
    img.classList.toggle("en-pied", !!cadre);
    if (!cadre) return;
    img.style.setProperty("--hauteur", 100 / cadre.hauteur + "%");
    img.style.setProperty("--tete-x", -100 * cadre.x + "%");
    img.style.setProperty("--haut", -100 * cadre.haut + "%");
}
function imageAbsente({ target: img }) {
    if (img.closest?.(".gravure-clan")) {
        if (img.getAttribute("src") !== "images/grimoire/clan-609.webp") img.src = "images/grimoire/clan-609.webp";
    } else if (img.closest?.(".visage-clan")) {
        if (img.hasAttribute("crossorigin")) {
            img.removeAttribute("crossorigin");
            img.src = img.src;
        } else {
            img.replaceWith(img.closest(".portrait-clan").dataset.nom.slice(0, 1).toUpperCase());
        }
    }
}

// (v672) Nico : « quand on clique partout dans l'encart d'un héros ou compagnon, que ce soit son image ou l'encart, ça ouvre une
// petite pop-up avec en choix : Fiche personnage / Relations / Parler en privé » ; « le nom du joueur en bas à droite ».
function ligne(id, camp, mien, narrateur = false) {
    const i = infos[id] || {}, mb = camp.Membres[id];
    const nom = i.nom || mb.Nom || id;
    const detail = narrateur ? "Le narrateur" : i.classe || i.occupation || "sans classe";
    return `<li class="membre-clan${narrateur ? " place-narrateur-clan" : id === mien ? " mon-heros" : ""}">
        <div class="portrait-clan" data-nom="${echapper(nom)}">${portrait(i.portrait, nom)}</div>
        <div class="ligne-clan"><span class="identite-clan"><b>${echapper(nom)}</b> <i>${echapper(detail)}</i></span>
            ${narrateur ? gravure("encrier") : `<span class="niveau-clan">${laurier}Niv. ${Number(i.niveau) || 1}${laurier}</span>`}</div>
        ${!narrateur && i.heros ? `<span class="joueur-clan">${echapper(nomJoueur(i.joueur || mb.Joueur))}</span>` : ""}
        <button type="button" class="toucher-clan" data-action="membres" data-mb="choisir" data-id="${echapper(id)}" data-nom="${echapper(nom)}"
            aria-haspopup="dialog" aria-label="${echapper(nom)}"${id === mien ? ' aria-current="true"' : ""}></button>
    </li>`;
}
function htmlGauche(camp, gr, mien) {
    const joueurs = gr.joueurs.includes(mien) ? [mien, ...gr.joueurs.filter(id => id !== mien)] : gr.joueurs;
    return `<div class="contenu-page registre-clan page-membres-gauche">
        ${titre("Héros", "temple")}
        <ul class="liste-clan defile-fiche">${joueurs.map(id => ligne(id, camp, mien)).join("")}${gr.narrateur ? ligne(gr.narrateur, camp, mien, true) : ""}</ul>
        ${joueurs.length ? "" : '<p class="vide-clan">Aucun héros pour le moment.</p>'}
        ${frise}
        ${estDev() ? `<div class="outils-dev-clan"><button type="button" class="lien-fiche creer-clan bouton-dev-clan" data-action="membres" data-mb="creer" title="Créer un nouveau personnage : l'ancien est effacé une fois le nouveau créé">Remplacer son personnage (DEV)</button><button type="button" class="lien-fiche recruter-clan bouton-dev-clan" data-action="membres" data-mb="recruter-dev" title="Une recrue au peuple tiré au hasard ; sa fiche s'ouvre sur son installation">+ Recruter un PNJ (DEV)</button></div>
        <p class="note-membres" data-note-membres aria-live="polite"></p>` : ""}
      </div>`;
}
function htmlDroite(camp, gr, mien) {
    const lignes = gr.pnj.map(id => ligne(id, camp, mien));
    return `<div class="contenu-page registre-clan page-membres-droite">
        ${titre("Compagnons", "campement")}
        <ul class="liste-clan defile-fiche">
            ${lignes.join("")}
        </ul>
        ${lignes.length ? "" : '<p class="vide-clan">Aucun compagnon au camp.</p>'}
        ${frise}
      </div>`;
}
function maj(force) {
    if (!pages) return;
    const camp = C()?.lire?.();
    if (!camp) return;
    const gr = groupes(camp, infos), mien = principal(camp);
    const s = JSON.stringify([estDev(), mien, Object.entries(camp.Membres || {}).map(([id, mb]) => {
        const i = infos[id] || {};
        return [id, mb.Nom, i.nom, i.heros, i.classe, i.occupation, i.niveau, i.portrait, i.heros && nomJoueur(i.joueur || mb.Joueur)];
    }), gr.narrateur]);
    if (!force && s === sig) return;
    sig = s;
    const gauche = htmlGauche(camp, gr, mien), droite = htmlDroite(camp, gr, mien);
    for (const [feuille, contenu] of [[pages.g, gauche], [pages.d, droite]]) {
        const position = feuille.querySelector(".liste-clan")?.scrollTop || 0;
        feuille.innerHTML = contenu;
        feuille.querySelector(".liste-clan").scrollTop = position;
        feuille.querySelectorAll(".visage-clan img").forEach(img => img.decode?.().catch(() => {}));
    }
}

// LES GESTES : un membre, le choix (sa fiche — un PNJ sans fiche d'aventurier : elle est créée —, ses relations, lui
// parler) ; créer un personnage.
let recrutementEnCours = false;
const moi = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
// Pourquoi on ne peut pas lui parler maintenant (""  : on peut). Le héros d'un joueur connecté ne se joue pas à sa place (v480).
async function refusDeParler(id) {
    const refus = window.DISCUSSION ? window.DISCUSSION.peutParler(id) : "La discussion n'est pas prête.", i = infos[id] || {};
    if (refus || !i.heros) return refus;
    const connectes = await C()?.joueursConnectes?.();
    return connectes?.has(i.joueur) ? `${nomJoueur(i.joueur)} est en ligne et joue ce personnage.` : "";
}
function choisir(cible) {
    const { id, nom } = cible.dataset, i = infos[id] || {};
    document.getElementById("choix-membre")?.close();
    const choix = [
        !R()?.estThemes(id, C()?.lire?.()?.Membres?.[id]) && ["fiche", "Fiche personnage"],   // (Thémès n'a pas de fiche d'aventurier)
        ["liens", "Relations"],
        !(i.heros && i.joueur === moi()) && ["parler", "Parler en privé"]
    ].filter(Boolean);
    const d = document.createElement("dialog");
    d.id = "choix-membre";
    d.setAttribute("aria-labelledby", "nom-choix-membre");
    d.innerHTML = `<div><h3 id="nom-choix-membre">${echapper(nom)}</h3>
        ${choix.map(([mb, texte]) => `<button type="button" data-mb="${mb}" data-id="${echapper(id)}" data-nom="${echapper(nom)}">${texte}</button>`).join("")}
        <p role="status"></p></div>`;
    d.onclose = () => d.remove();
    // Le livre agit dès que le doigt se lève : le « clic » de ce même toucher tombe ici, et ne compte pas.
    let touche = false;
    d.onpointerdown = () => { touche = true; };
    d.onclick = async (e) => {
        if (e.detail && !touche) return;
        if (e.target === d) return d.close();
        const b = e.target.closest("button");
        if (!b) return;
        const refus = b.dataset.mb === "parler" ? await refusDeParler(id) : "";
        if (!d.isConnected) return;
        if (refus) { d.querySelector("p").textContent = refus; return; }
        d.close();
        agir(b);
    };
    document.body.append(d);
    d.showModal();
    // Sur l'encart touché, sans sortir de l'écran.
    const r = cible.getBoundingClientRect(), borne = (v, max) => Math.max(8, Math.min(v, max - 8));
    d.style.left = borne(r.left + (r.width - d.offsetWidth) / 2, innerWidth - d.offsetWidth) + "px";
    d.style.top = borne(r.top + (r.height - d.offsetHeight) / 2, innerHeight - d.offsetHeight) + "px";
}
export async function agir(cible) {
    const mb = cible.dataset.mb, id = cible.dataset.id;
    // (v522) DEV : une recrue de toutes pièces (recrutement.js) ; le bouton de fiche ouvre sa fiche, qui demande son installation.
    if (mb === "recruter-dev") {
        son();
        const note = (t) => { document.querySelectorAll("[data-note-membres]").forEach(n => n.textContent = t); };
        if (!window.RECRUTEMENT || !window.RECRUTEMENT.recruterPnjDev) return note("Le recrutement n'est pas prêt.");
        if (recrutementEnCours) return;
        recrutementEnCours = true;
        cible.disabled = true;
        const partie = window.ID_PARTIE_COURANTE;
        try {
            note("Une recrue arrive…");
            const r = await window.RECRUTEMENT.recruterPnjDev();
            if (partie !== window.ID_PARTIE_COURANTE) return;
            if (r?.refus) return note(r.refus);
            await preparer(true);
            note(`${r.nom} (${r.race}) rejoint le camp. ${r.avertissement || "Ouvre sa fiche pour l’installer."}`);
        } catch (e) {
            console.warn("[Recrutement]", e);
            note("Création interrompue. Vérifie la connexion et les clés d’image.");
        } finally {
            recrutementEnCours = false;
            cible.disabled = false;
        }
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
    if (mb === "choisir" && id) { son(); return choisir(cible); }
    if (mb === "parler" && id) {
        son();
        const h = (window.PERSOS_JOUEURS_PARTIE || []).find(x => x && x.idPersonnage === id) || {};
        const fiche = infos[id]?.fiche || { Nom_PNJ: cible.dataset.nom, Race: h.race || "", Genre: h.genre || "", Occupation: h.classe || "" };
        return window.DISCUSSION?.ouvrir({ id, nom: cible.dataset.nom, portrait: infos[id]?.portrait, fiche, depuis: "" });
    }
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
    window.alert("La fiche de ce personnage est indisponible pour le moment.");
}
export function ouvrir() {
    const g = G();
    if (!g || !g.enPartie || !g.enPartie()) return false;
    poser();
    if (!pages || !g.pagesMembres().length) return false;
    preparer(true);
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
    try { const g = G(); if (!g || !g.enPartie || !g.enPartie()) return; poser(); if (cleLue) maj(); } catch (e) { console.warn("Le livre : les membres du clan", e); }
}, 1500);

window.GRIMOIRE_MEMBRES = { ouvrir, agir, groupes, preparer, gravures, maj: () => maj(true), pages: () => (pages ? [pages.g, pages.d] : []) };
