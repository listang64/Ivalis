// =========================================================================
//  IVALIS — LES AVENTURIERS DANS LE LIVRE (v313)
// =========================================================================
//  Nico : « on va maintenant intégrer les fiches de personnages dans le
//  livre ». Après les cartes régionales (grimoire.js, definirFiches) :
//
//    · LES CLANS : « Aventuriers » au sommaire mène à une page titrée
//      « Clan de Benjamin » (un clan par joueur, une page par clan, le sien
//      d'abord), et dessous ses héros, dans l'ordre de leur création :
//      « Nom - Classe ». Un toucher ouvre la fiche du héros ;
//    · LA FICHE : à gauche, l'avatar en pleine page et, à ses pieds (pour
//      cacher la coupe de l'image), son nom en titre doré qui s'ajuste à la
//      largeur, une ombre dessous ; à droite, de haut en bas : le niveau et sa
//      jauge remplie au crayon de papier (sans le chiffre de l'XP) ; la race et
//      la classe (un appui long : leur description) ; les caractéristiques (un
//      appui long : ce qu'elles servent) ; points de vie, fatigue max, régén. ;
//      les talents (appui long : leur effet) ; réflexes et résistances ; les
//      blessures (appui long : leur effet) ;
//    · LES COMPÉTENCES : les bannières, refaites en code à l'encre (pas de
//      couleur de joueur) ; un toucher fait apparaître la carte sur la page de
//      droite, comme de l'encre qui monte dans le papier — plus d'image ;
//    · LA FORGE : sur sa double page, la technique à gauche et, à droite, le
//      codex de tous les effets (la Forge de competences.js, rangée dans le
//      livre) ;
//    · L'INVENTAIRE : la richesse (v475 : les drachmes, seule monnaie),
//      l'armure, les deux mains et un
//      emplacement de stockage (une arme qu'on ne tient pas) ; en bas, un petit
//      « Dev » souligné, en mode développeur, mène aux pages du panneau DEV.
//
//  Les chiffres viennent des mêmes lectures que l'ancienne fiche
//  (pvMaxCombattant, caracAvecBonus, talents, blessures…) : la fiche du livre
//  annonce ce que le combat lira. L'ancienne fenêtre reste derrière, cachée :
//  elle garde ses rôles (le deck, l'onglet DEV, la Forge) ; elle reprend sa
//  place en combat, où le livre n'est pas là.
// =========================================================================
import { transmuter } from "./magie_forge.js?v=3";
import { db } from "./firebase-config.js?v=2";
import { doc, updateDoc, getDocs, collection } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const G = () => window.GRIMOIRE;
const D = () => (G() && G().dessins) || {};
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };
const modeDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
const cadre = (graine, ampleur) => (D().cadreMain ? D().cadreMain(graine, ampleur) : "");
function hasard(graine) {
    if (D().hasard) return D().hasard(graine);
    let s = 7;
    for (const c of String(graine)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------------------------------------------------------------------
//  LES DONNÉES
// ---------------------------------------------------------------------
const tousLesHeros = () => ((window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || [])).filter(p => p && !p.estIllusion);
const herosParId = (id) => tousLesHeros().find(p => p.idPersonnage === id)
    || (window.PERSOS_PARTIE || []).find(p => p && p.idPersonnage === id) || null;
const nomHeros = (h) => [h.prenom, h.nom].filter(Boolean).join(" ").trim() || "Sans nom";
const classeDe = (h) => {
    const c = h.classe || "";
    return (typeof window.nomClasseGenre === "function" ? window.nomClasseGenre(c, h.genre) : c) || "";
};
const idJoueurCourant = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
// Les noms des joueurs (Joueurs), lus une fois. (v477) Plus de clans par joueur (leur nom, leur
// fanion) : le clan, c'est désormais tout le monde (CLAN_NOMADE.md).
let joueurs = null, joueursEnLecture = null;
function chargerJoueurs() {
    if (joueurs || joueursEnLecture) return joueursEnLecture;
    joueursEnLecture = (async () => {
        const liste = {};
        try {
            const snap = await getDocs(collection(db, "Joueurs"));
            snap.forEach(d => { const x = d.data() || {}; if (x.Nom) liste[x.ID_Joueur || d.id] = x.Nom; });
        } catch (e) { console.warn("Le livre : les joueurs", e); }
        joueurs = liste;
        joueursEnLecture = null;
        majPlus(true);
    })();
    return joueursEnLecture;
}
function nomDuJoueur(id) {
    if (!id) return "";
    if (id === "MJ") return "MJ";
    const c = window.COMPTE_JOUEUR;
    if (joueurs && joueurs[id]) return joueurs[id];
    if (c && c.nom && id === idJoueurCourant()) return c.nom;
    return "";
}
// (v369) Le nom d'un joueur, pour « Lecture terminée » (grimoire_recit.js).
window.nomDuJoueurLivre = (id) => { if (!joueurs && typeof chargerJoueurs === "function") chargerJoueurs(); return nomDuJoueur(id); };

// Les caractéristiques d'un héros (sans bonus) : partagées par la partie,
// sinon le cache de l'ancienne fiche.
function caracsDe(id) {
    const p = (window.CARACS_PARTIE || {})[id];
    if (p && Object.keys(p).length) return p;
    try { const m = localStorage.getItem("ivalis_caracs_" + id); if (m) return JSON.parse(m); } catch (e) {}
    return null;
}

// ---------------------------------------------------------------------
//  LES PAGES
// ---------------------------------------------------------------------
const pagesFiche = {};          // fiche-g, fiche-d, tal-g, tal-d, tal2-g, tal2-d, comp-g, comp-d, forge-g, forge-d, inv-g, inv-d, dev-g, dev-d
// v318 — Nico : « l'image et les caracs en premier, ensuite les compétences,
// l'inventaire, les talents, la Forge, puis le panneau DEV ».
const ORDRE_FICHE = ["fiche-g", "fiche-d", "comp-g", "comp-d", "inv-g", "inv-d", "tal-g", "tal-d", "tal2-g", "tal2-d", "forge-g", "forge-d"];
const ORDRE_DEV = ["dev-g", "dev-d"];
let heros = null;               // l'identifiant du héros affiché
let carteOuverte = null;        // la compétence montrée sur la page de droite
let signatures = {};

function page(cle, cote, classe) {
    const el = document.createElement("div");
    el.className = `page-grimoire page-papier ${cote} page-fiches ${classe || ""}`;
    el.id = "grimoire-fiches-" + cle;
    return el;
}
function creerPagesFiche() {
    if (pagesFiche["fiche-g"]) return;
    ORDRE_FICHE.concat(ORDRE_DEV).forEach((cle, i) => {
        pagesFiche[cle] = page(cle, i % 2 === 0 ? "gauche" : "droite", "page-" + cle.split("-")[0].replace(/\d+$/, ""));
    });
}
// Les pages dans le livre : la fiche, et le DEV en mode développeur. (v479) Plus de pages de clans.
function poserLesPages() {
    const g = G();
    if (!g || typeof g.definirFiches !== "function") return;
    creerPagesFiche();
    // (v319) Pendant une création, ses pages (éphémères) viennent devant la fiche.
    const creation = window.GRIMOIRE_CREATION && typeof window.GRIMOIRE_CREATION.pages === "function" ? window.GRIMOIRE_CREATION.pages() : [];
    const els = [...creation, ...ORDRE_FICHE.map(c => pagesFiche[c]), ...(modeDev() ? ORDRE_DEV.map(c => pagesFiche[c]) : [])];
    const avant = g.pagesFiches();
    if (avant.length === els.length && avant.every((el, i) => el === els[i])) return;
    g.definirFiches(els);
}
const indexDe = (el) => (G() && G().indexDe ? G().indexDe(el) : -1);
// (Des pages qui viennent d'entrer dans le livre n'y ont leur place qu'une fois
// qu'il les a relues : on attend un peu, 3 s au plus.)
function aller(el, essai) {
    const g = G(), i = indexDe(el);
    if (!g || !el) return;
    if (i < 0) { if ((essai || 0) < 30) setTimeout(() => aller(el, (essai || 0) + 1), 100); return; }
    g.allerALaPage(i);
}

// (v479) LE HÉROS PRINCIPAL DU JOUEUR (le clan nomade, CLAN_NOMADE.md) : « le premier personnage
// d'un joueur est son héros principal » ; il en change dans le menu déroulant « Mon héros principal »
// (la page du Groupe), parmi ses propres personnages. Le choix est gardé sur la partie
// (Heros_Principaux) ; le héros principal est aussi celui que le joueur joue (le héros actif, v367 :
// ses autres personnages passent au repos) jusqu'à la page Expédition.
const choixDeLaPartie = () => ((window.PARTIE_DATA || {}).Heros_Principaux) || {};
const herosPrincipalDe = (joueur) => (window.CAMP && window.CAMP.regles ? window.CAMP.regles.herosPrincipal(joueur, tousLesHeros(), choixDeLaPartie()) : null);
const personnagesDe = (joueur) => (window.CAMP && window.CAMP.regles ? window.CAMP.regles.personnagesDuJoueur(joueur, tousLesHeros()) : []);
async function definirHerosPrincipal(id) {
    let h = tousLesHeros().find(x => x.idPersonnage === id);
    // (v490) « Si le héros principal meurt, le joueur choisit son nouveau héros principal parmi les PNJ disponibles » :
    // sans personnage à lui, un personnage du camp, incarné (sa fiche d'aventurier, expedition.js).
    if ((!h || h.librePourTous) && !personnagesDe(idJoueurCourant()).length && window.EXPEDITION && typeof window.EXPEDITION.incarner === "function") {
        const refus = await window.EXPEDITION.incarner(id);
        if (refus) { noterChoixHeros(refus); return false; }
        h = tousLesHeros().find(x => x.idPersonnage === id);
    }
    const joueur = h && h.idJoueur;
    if (!h || !joueur || joueur !== idJoueurCourant()) return false;
    const p = window.ID_PARTIE_COURANTE;
    if (p) {
        try { await updateDoc(doc(db, "Systeme_Parties", p), { ["Heros_Principaux." + joueur]: id }); } catch (e) { console.error("Le livre : le héros principal", e); }
        window.PARTIE_DATA = { ...(window.PARTIE_DATA || {}), Heros_Principaux: { ...choixDeLaPartie(), [joueur]: id } };
    }
    await choisirHerosActif(id);
    return true;
}
// (v490) Les personnages du camp qu'un joueur sans personnage peut prendre pour héros principal.
const libresDuCamp = () => {
    const c = window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null;
    if (!c || !window.CAMP.regles || !window.CAMP.regles.personnagesLibres) return [];
    const morts = new Set(tousLesHeros().filter(h => h.statut === "Mort").map(h => h.idPersonnage));
    return window.CAMP.regles.personnagesLibres(c).filter(id => !morts.has(id)).map(id => ({ id, nom: (c.Membres[id] || {}).Nom || id }));
};
function noterChoixHeros(texte) {
    document.querySelectorAll(".choix-heros-principal .note-choix-heros").forEach(n => { n.textContent = texte; });
}
// Le bloc « Mon héros principal » (posé par la page du Groupe, grimoire_groupe.js).
function htmlChoixHeros() {
    const moi = idJoueurCourant();
    const siens = personnagesDe(moi), principal = herosPrincipalDe(moi);
    const options = siens.map(h => `<option value="${echapper(h.idPersonnage)}"${h.idPersonnage === principal ? " selected" : ""}>${echapper(nomHeros(h))}${classeDe(h) ? ` — ${echapper(classeDe(h))}` : ""}</option>`).join("");
    // (v490) Plus de personnage à soi (son héros principal est mort) : les personnages du camp, libres pour tous.
    const libres = siens.length ? [] : libresDuCamp();
    const optionsCamp = libres.length ? `${principal ? "" : `<option value="" selected disabled>— Choisis un personnage du camp —</option>`}<optgroup label="Les personnages du camp">${libres.map(l => `<option value="${echapper(l.id)}"${l.id === principal ? " selected" : ""}>${echapper(l.nom)}</option>`).join("")}</optgroup>` : "";
    return `<div class="choix-heros-principal">
        <label class="titre-choix-heros" for="liste-heros-principal">Mon héros principal</label>
        ${siens.length ? `<select id="liste-heros-principal" class="liste-heros-principal">${options}</select>`
            : libres.length ? `<p class="fiche-attente petite">Tu n'as pas de personnage à toi : prends un personnage du camp, ou crée un nouvel aventurier.</p><select id="liste-heros-principal" class="liste-heros-principal">${optionsCamp}</select>`
            : `<p class="fiche-attente">Tu n'as pas encore d'aventurier.</p>`}
        <p class="note-choix-heros fiche-attente petite" aria-live="polite"></p>
        <div class="boutons-choix-heros">
          ${siens.length || principal ? `<button type="button" class="lien-fiche bouton-choix-heros" data-action="fiches" data-fa="fiche-principal">Sa fiche</button>` : ""}
          <button type="button" class="lien-fiche bouton-choix-heros" data-action="fiches" data-fa="creer">+ Nouvel aventurier</button>
        </div>
      </div>`;
}
const signatureChoixHeros = () => JSON.stringify([idJoueurCourant(), herosPrincipalDe(idJoueurCourant()), personnagesDe(idJoueurCourant()).map(h => [h.idPersonnage, nomHeros(h), classeDe(h)]),
    personnagesDe(idJoueurCourant()).length ? [] : libresDuCamp().map(l => l.id)]);
// Le menu déroulant : un choix, et le héros principal change.
document.addEventListener("change", (e) => {
    const l = e.target && e.target.closest && e.target.closest(".liste-heros-principal");
    if (!l) return;
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    definirHerosPrincipal(l.value);
});
async function choisirHerosActif(id) {
    const h = tousLesHeros().find(x => x.idPersonnage === id);
    if (!h || typeof window.basculerActivationPersonnage !== "function") return;
    const joueur = h.idJoueur || idJoueurCourant();
    const siens = tousLesHeros().filter(x => (x.idJoueur || "") === joueur);
    if (h.actif === false) await window.basculerActivationPersonnage(id, true);
    for (const x of siens) if (x.idPersonnage !== id && x.actif !== false) await window.basculerActivationPersonnage(x.idPersonnage, false);
    // Les deux listes de la partie disent la même chose.
    [window.PERSOS_PARTIE, window.PERSOS_JOUEURS_PARTIE].forEach(l => (l || []).forEach(x => { if (x && siens.some(y => y.idPersonnage === x.idPersonnage)) x.actif = x.idPersonnage === id; }));
    majPlus(true);
}

// ---------------------------------------------------------------------
//  LES DESSINS : la jauge au crayon, les bannières, les pièces
// ---------------------------------------------------------------------
// LA JAUGE DE PROGRESSION (Nico : « remplie au crayon de papier, de façon un
// peu mal faite ») : un cadre tracé à la main, et des hachures de graphite qui
// débordent un peu, plus ou moins appuyées, jusqu'à la part acquise.
function jaugeCrayon(pct, graine) {
    const r = hasard("jauge-" + graine);
    const j = (a) => (r() - 0.5) * 2 * a;
    const fin = 3 + 194 * Math.max(0, Math.min(1, pct));
    let hachures = "";
    for (let x = 2; x < fin - 1; x += 2.1 + r() * 1.2) {
        const haut = 3 + j(1.4), bas = 17 + j(1.4), pente = 4 + j(1.5);
        hachures += `<path d="M ${(x + j(0.4)).toFixed(1)} ${bas.toFixed(1)} L ${Math.min(fin + 1.5, x + pente).toFixed(1)} ${haut.toFixed(1)}" style="opacity:${(0.45 + r() * 0.45).toFixed(2)}"/>`;
    }
    // Un second passage, plus léger, en travers.
    for (let x = 4; x < fin - 4; x += 6 + r() * 5) {
        hachures += `<path class="repasse" d="M ${(x).toFixed(1)} ${(14 + j(2)).toFixed(1)} Q ${(x + 6).toFixed(1)} ${(9 + j(3)).toFixed(1)} ${Math.min(fin, x + 11).toFixed(1)} ${(6 + j(2)).toFixed(1)}"/>`;
    }
    const contour = (k) => {
        const rr = hasard("contour-" + graine + k);
        const jj = (a) => (rr() - 0.5) * 2 * a;
        return `M ${(1 + jj(0.6)).toFixed(1)} ${(2 + jj(0.8)).toFixed(1)} Q 100 ${(1 + jj(1.4)).toFixed(1)} ${(199 + jj(0.6)).toFixed(1)} ${(2.4 + jj(0.8)).toFixed(1)}`
             + ` L ${(198.5 + jj(0.6)).toFixed(1)} ${(18 + jj(0.8)).toFixed(1)} Q 100 ${(19 + jj(1.2)).toFixed(1)} ${(1.5 + jj(0.6)).toFixed(1)} ${(17.6 + jj(0.8)).toFixed(1)} Z`;
    };
    return `<svg class="jauge-crayon" viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true">
        <g class="graphite">${hachures}</g>
        <path class="contour" d="${contour(1)}"/><path class="contour leger" d="${contour(2)}"/></svg>`;
}

// LA BANNIÈRE D'UNE COMPÉTENCE (Nico : « refais-les en code, dans le même
// esprit que celles d'aujourd'hui, mais dans la pâte graphique du livre ; pas
// de couleur de joueur ») : le médaillon rond de l'initiative, à gauche, et la
// longue plaque du titre, à la pointe fendue, tracés à l'encre.
// (v504) Nico : « tracées de façon irrégulière, différentes les unes des autres ». Chaque bannière tire sa forme de sa
// graine : la hauteur de la plaque, ses bords qui ondulent (plus ou moins), sa pointe (fendue, en flèche, biseautée ou
// roulée), le trait repassé décalé, le médaillon plus ou moins cabossé.
const FORMES_POINTE = ["fendue", "fleche", "biseau", "rouleau"];
function dessinBanniere(graine) {
    const r = hasard("banniere-" + graine);
    const j = (a) => (r() - 0.5) * 2 * a;
    const f = (n) => n.toFixed(1);
    const haut = 13 + j(2.5), bas = 47 + j(2.5), houle = 1 + r() * 2.6;   // la plaque, et combien ses bords ondulent
    const pointe = FORMES_POINTE[Math.floor(r() * FORMES_POINTE.length) % FORMES_POINTE.length];
    const bout = 284 + j(5), milieu = (haut + bas) / 2 + j(2);
    // Un bord tiré à main levée : quatre segments qui ondulent, de gauche à droite (ou l'inverse).
    const bord = (y, x0, x1) => {
        let d = "", px = x0, py = y + j(houle);
        const pas = (x1 - x0) / 4;
        for (let i = 1; i <= 4; i++) {
            const nx = x0 + pas * i, ny = y + j(houle);
            d += ` C ${f(px + pas * 0.35)} ${f(py + j(houle * 1.3))} ${f(nx - pas * 0.35)} ${f(ny + j(houle * 1.3))} ${f(nx)} ${f(ny)}`;
            px = nx; py = ny;
        }
        return { d, y: py };
    };
    const extremite = () => {
        if (pointe === "fendue") return ` L ${f(bout - 9 + j(2))} ${f(milieu)} L ${f(bout + 6 + j(1.5))} ${f(bas + j(1))}`;
        if (pointe === "fleche") return ` L ${f(bout + 12 + j(2))} ${f(milieu)} L ${f(bout + j(1.5))} ${f(bas + j(1))}`;
        if (pointe === "biseau") return ` L ${f(bout + 9 + j(2))} ${f(bas + j(1.2))}`;
        return ` C ${f(bout + 14 + j(2))} ${f(haut + 4)} ${f(bout + 14 + j(2))} ${f(bas - 4)} ${f(bout + j(1))} ${f(bas + j(1))}`;   // roulée
    };
    const plaque = () => {
        const h = bord(haut, 0, bout), b = bord(bas, bout, 0);
        return `M 0 ${f(haut + j(houle))}${h.d}${extremite()}${b.d}`;
    };
    const plein = plaque(), trait = plaque(), repasse = plaque();
    const rond = (rr, bosses) => {
        let d = "";
        for (let i = 0; i <= 18; i++) {
            const a = i / 18 * Math.PI * 2, k = rr + (r() - 0.5) * bosses;
            d += `${i ? "L" : "M"} ${(30 + Math.cos(a) * k).toFixed(1)} ${(30 + Math.sin(a) * k).toFixed(1)} `;
        }
        return d;
    };
    const bosses = 1 + r() * 2.4;
    const rouleau = pointe === "rouleau" ? `<path class="leger" d="M ${f(bout + 3)} ${f(haut + 6)} q ${f(6 + j(1.5))} ${f((bas - haut) / 2 - 6)} 0 ${f(bas - haut - 12)}"/>` : "";
    return `<svg class="dessin-banniere plaque-banniere" viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true" data-pointe="${pointe}">
        <path class="plaque-fond" d="${plein} Z"/>
        <path class="plaque" d="${trait}"/><path class="plaque leger" d="${repasse}" transform="translate(${f(j(1.2))} ${f(j(0.9))})"/>${rouleau}
        <path class="filet" d="M ${f(12 + j(3))} ${f(haut + 4.5 + j(0.8))} C 120 ${f(haut + 4 + j(1.2))} 210 ${f(haut + 4.5 + j(1.2))} ${f(bout - 8 + j(4))} ${f(haut + 4 + j(0.8))} M ${f(12 + j(3))} ${f(bas - 4.5 + j(0.8))} C 120 ${f(bas - 4 + j(1.2))} 210 ${f(bas - 4.5 + j(1.2))} ${f(bout - 8 + j(4))} ${f(bas - 4 + j(0.8))}"/></svg>
      <svg class="dessin-banniere medaillon-banniere" viewBox="0 0 60 60" aria-hidden="true">
        <path class="medaillon-fond" d="${rond(25, bosses)} Z"/>
        <path class="medaillon" d="${rond(25, bosses)}"/><path class="medaillon leger" d="${rond(21, bosses)}"/>
        <path class="perle" d="M 30 2.5 l 0 3 M 30 54.5 l 0 3 M 2.5 30 l 3 0"/></svg>`;
}

// LES PIÈCES ANTIQUES (Nico : « fais des images de pièces antiques ») : une
// pièce frappée, pas tout à fait ronde, son grènetis, et un motif — la
// chouette sur le laiton, l'épi de blé sur le bronze.
function piece(metal) {
    const r = hasard("piece-" + metal);
    const pts = [];
    for (let i = 0; i < 26; i++) {
        const a = i / 26 * Math.PI * 2, k = 28 + (r() - 0.5) * 2.6;
        pts.push(`${(32 + Math.cos(a) * k).toFixed(1)} ${(32 + Math.sin(a) * k).toFixed(1)}`);
    }
    const perles = Array.from({ length: 30 }, (_, i) => {
        const a = i / 30 * Math.PI * 2;
        return `<circle cx="${(32 + Math.cos(a) * 23.5).toFixed(1)}" cy="${(32 + Math.sin(a) * 23.5).toFixed(1)}" r="0.9"/>`;
    }).join("");
    const motif = metal === "laiton"
        ? `<ellipse cx="32" cy="35" rx="9" ry="12"/><circle cx="28" cy="29" r="3.6" class="creux"/><circle cx="36" cy="29" r="3.6" class="creux"/>
           <circle cx="28" cy="29" r="1.3"/><circle cx="36" cy="29" r="1.3"/><path d="M 30.5 32.5 L 32 35 L 33.5 32.5 Z"/>
           <path class="trait" d="M 25 22 L 27.5 25.5 M 39 22 L 36.5 25.5 M 27 41 Q 32 44 37 41 M 26 47 L 38 47"/>
           <path class="trait" d="M 40 18 q 4 1 5 5 M 44 17 l -1.5 2.5"/>`
        : `<path class="trait epais" d="M 32 50 C 31 40 32 26 33 15"/>
           ${[0, 1, 2, 3, 4].map(k => `<ellipse cx="${(29.2 + k * 0.25).toFixed(1)}" cy="${(42 - k * 6).toFixed(1)}" rx="2.4" ry="4" transform="rotate(-28 ${(29.2 + k * 0.25).toFixed(1)} ${(42 - k * 6).toFixed(1)})"/>`
            + `<ellipse cx="${(35.4 + k * 0.25).toFixed(1)}" cy="${(41 - k * 6).toFixed(1)}" rx="2.4" ry="4" transform="rotate(28 ${(35.4 + k * 0.25).toFixed(1)} ${(41 - k * 6).toFixed(1)})"/>`).join("")}
           <path class="trait" d="M 33 15 l 0 -4 M 32 50 l -5 4 M 32 50 l 5 4"/>`;
    return `<svg class="piece piece-${metal}" viewBox="0 0 64 64" aria-hidden="true">
        <defs><radialGradient id="metal-${metal}" cx="38%" cy="32%" r="75%">
          ${metal === "laiton"
            ? `<stop offset="0" stop-color="#fbeeb0"/><stop offset="0.45" stop-color="#d9b552"/><stop offset="0.8" stop-color="#a07a22"/><stop offset="1" stop-color="#6a4e10"/>`
            : `<stop offset="0" stop-color="#f1bf8e"/><stop offset="0.45" stop-color="#b8743c"/><stop offset="0.8" stop-color="#844a1e"/><stop offset="1" stop-color="#4f2a0e"/>`}
        </radialGradient></defs>
        <path class="tranche" d="M ${pts.join(" L ")} Z" transform="translate(1.2 1.6)"/>
        <path class="flan" d="M ${pts.join(" L ")} Z" fill="url(#metal-${metal})"/>
        <g class="grenetis">${perles}</g>
        <g class="motif">${motif}</g>
        <path class="reflet" d="M 14 22 Q 20 11 32 9"/></svg>`;
}

// LE LAVIS D'AQUARELLE (v315, Nico : « un peu d'aquarelle léger et irrégulier,
// artistique ») : deux ou trois flaques de couleur aux bords tremblés (bruit
// de Perlin qui déplace le contour), le pigment plus dense sur les bords comme
// une eau qui sèche, un grain de papier qui le marbre. Les taches de sang des
// blessures : un lavis à peine posé et des gouttes. La graine fixe le dessin :
// il ne change pas d'un affichage à l'autre.
const TEINTES_LAVIS = {
    rouge: { couleurs: ["#b3261e", "#c8402f", "#8f1d15"], opacite: 0.34 },
    jaune: { couleurs: ["#f0c21a", "#f5d23e"], opacite: 0.27 },
    vert: { couleurs: ["#6fa64f", "#8dbb6a"], opacite: 0.19 },
    beige: { couleurs: ["#c49a62", "#dcbc8c", "#a87d4c"], opacite: 0.3 },
    gris: { couleurs: ["#6f6c66", "#8d8981", "#5b5852"], opacite: 0.2 },
    bleu: { couleurs: ["#5f86b0", "#7fa2c4"], opacite: 0.2 },
    sang: { couleurs: ["#a3201a", "#7d1610", "#c0352a"], opacite: 0.42, tachete: true }
};
let numeroLavis = 0;
function lavis(teinte, graine, options) {
    // (v319) une teinte peut aussi venir toute faite : { couleurs, opacite, nom }.
    const t = (teinte && typeof teinte === "object") ? teinte : (TEINTES_LAVIS[teinte] || TEINTES_LAVIS.gris);
    if (teinte && typeof teinte === "object") teinte = teinte.nom || "perso";
    const o = options || {};
    const r = hasard("lavis-" + teinte + "-" + graine);
    const id = "filtre-lavis-" + (++numeroLavis);
    const seed = Math.floor(r() * 900) + 1;
    // Une flaque : un contour polaire bosselé autour de (cx, cy).
    const flaque = (cx, cy, rx, ry, couleur, opacite, regulier) => {
        const n = 14, pts = [];
        const phase = r() * 6.28;
        for (let i = 0; i < n; i++) {
            const a = phase + (i / n) * Math.PI * 2;
            const k = regulier ? 0.95 + r() * 0.12 : 0.82 + r() * 0.3;
            pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
        }
        // Courbes lissées (Catmull-Rom → Bézier).
        let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
        for (let i = 0; i < n; i++) {
            const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
            const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
            const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
            d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
        }
        return `<path d="${d} Z" fill="${couleur}" fill-opacity="${opacite.toFixed(2)}"/>`;
    };
    let formes = "";
    if (t.tachete) {
        formes += flaque(100, 50, 92, 40, t.couleurs[0], 0.28);
        const n = 16 + Math.floor(r() * 10);
        for (let i = 0; i < n; i++) {
            const gros = r() < 0.25;
            const rx = gros ? 5 + r() * 6 : 1.4 + r() * 3.4;
            formes += flaque(8 + r() * 184, 8 + r() * 84, rx, rx * (0.7 + r() * 0.5), t.couleurs[i % t.couleurs.length], 0.55 + r() * 0.35);
        }
    } else if (o.deborde) {
        // (v315, Nico : « qu'elle remplisse quand même en majeure partie le
        // rectangle ») : une grande flaque presque rectangulaire (un contour
        // superelliptique, bosselé) qui couvre la carte, puis des reprises plus
        // sombres par endroits.
        const pts = [], n = 28, phase = r() * 6.28;
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2, c = Math.cos(a), si = Math.sin(a);
            const k = 0.97 + r() * 0.08 + Math.sin(a * 3 + phase) * 0.02;
            // |x|^4 + |y|^4 = 1 : un rectangle aux coins arrondis.
            const sx = Math.sign(c) * Math.pow(Math.abs(c), 0.5), sy = Math.sign(si) * Math.pow(Math.abs(si), 0.5);
            pts.push([100 + sx * 97 * k, 50 + sy * 47 * k]);
        }
        let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
        for (let i = 0; i < n; i++) {
            const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
            d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
        }
        formes += `<path d="${d} Z" fill="${t.couleurs[0]}" fill-opacity="0.8"/>`;
        for (let i = 1; i < t.couleurs.length + 1; i++) {
            formes += flaque(30 + r() * 140, 20 + r() * 60, 28 + r() * 30, 14 + r() * 14, t.couleurs[i % t.couleurs.length], 0.35 + r() * 0.25);
        }
    } else {
        const n = t.couleurs.length;
        for (let i = 0; i < n; i++) {
            const cx = 100 + (r() * 2 - 1) * 26, cy = 50 + (r() * 2 - 1) * 10;
            formes += flaque(cx, cy, 70 + r() * 26 - i * 8, 32 + r() * 12 - i * 3, t.couleurs[i], i === 0 ? 0.85 : 0.5 + r() * 0.3);
        }
    }
    // Où il déborde (la carte de compétence : sur un bord, au hasard).
    let style = "";
    if (o.deborde) {
        const cote = Math.floor(r() * 4);
        const e = 5 + r() * 5, l = (99 + e).toFixed(1) + "%";
        style = ["left:-" + e.toFixed(1) + "%;width:" + l, "width:" + l, "top:-" + e.toFixed(1) + "%;height:" + l, "height:" + l][cote];
        style = ` style="${style}"`;
    }
    return `<svg class="lavis lavis-${teinte}${o.deborde ? " lavis-deborde" : ""}" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true"${style}><defs><filter id="${id}" x="-20%" y="-30%" width="140%" height="160%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.025 0.05" numOctaves="3" seed="${seed}" result="bruit"/>
        <feDisplacementMap in="SourceGraphic" in2="bruit" scale="${t.tachete ? 7 : 16}" xChannelSelector="R" yChannelSelector="G" result="forme"/>
        <feTurbulence type="fractalNoise" baseFrequency="0.11" numOctaves="2" seed="${seed + 11}" result="grain"/>
        <feColorMatrix in="grain" type="matrix" values="1.3 0 0 0 -0.15  1.3 0 0 0 -0.15  1.3 0 0 0 -0.15  1.3 0 0 0 -0.15" result="grainGris"/>
        <feComposite in="forme" in2="grainGris" operator="arithmetic" k1="0.6" k2="0.55" k3="0" k4="0" result="marbre"/>
        <feMorphology in="forme" operator="erode" radius="1.6" result="dedans"/>
        <feComposite in="forme" in2="dedans" operator="out" result="bord"/>
        <feGaussianBlur in="bord" stdDeviation="0.7" result="bordDoux"/>
        <feGaussianBlur in="marbre" stdDeviation="0.5" result="eau"/>
        <feMerge><feMergeNode in="eau"/><feMergeNode in="bordDoux"/></feMerge>
      </filter></defs><g filter="url(#${id})" opacity="${t.opacite}">${formes}</g></svg>`;
}

// Le petit d20 d'un jet que l'Arbitre attend.
const D20 = `<svg class="d20-fiche" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2 L37 11 L37 29 L20 38 L3 29 L3 11 Z M20 2 L11 25 L29 25 Z M3 11 L11 25 M37 11 L29 25 M11 25 L20 38 L29 25 M3 29 L11 25 M37 29 L29 25"/></svg>`;

// ---------------------------------------------------------------------
//  LA FICHE (double page 1)
// ---------------------------------------------------------------------
function ajusterNom(el) {
    if (!el) return;
    el.style.fontSize = "";
    const largeur = el.clientWidth, voulue = el.scrollWidth;
    if (!largeur) return;
    if (voulue > largeur) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * largeur / voulue * 0.97).toFixed(2) + "px";
}

function htmlAvatar(h) {
    const url = h.urlCloudinary || h.urlPortraitReference || "";
    return `<div class="contenu-page page-avatar-heros">
        ${url ? `<img class="avatar-heros" src="${echapper(globalThis.IMAGES.url(url))}" alt="" draggable="false">` : `<div class="avatar-absent">Pas encore de portrait</div>`}
        <div class="pied-avatar"></div>
        <div class="nom-heros-fiche" id="fiche-nom-heros">${echapper(nomHeros(h))}</div>
      </div>`;
}
// (v520) Nico : « dans la fiche de personnage, enlève Missions réussies » (v444, v448, v452).

// Le texte d'un appui long : une petite note à l'encre.
const aide = (titre, texte) => `data-aide="${echapper(JSON.stringify({ t: titre, x: texte }))}"`;

function descriptionRace(h) {
    const nom = String(h.race || "").trim();
    const r = (window.RACES_MONDE || []).find(x => String(x.Nom || "").trim().toLowerCase() === nom.toLowerCase());
    const d = typeof window.detailBonusRaceClasse === "function" ? window.detailBonusRaceClasse(h) : null;
    const morceaux = [];
    if (r && r.Descriptif_Physique) morceaux.push(r.Descriptif_Physique);
    if (r && r.Place_Monde) morceaux.push(r.Place_Monde);
    if (d && d.race && d.race.lignes && d.race.lignes.length) morceaux.push("Atouts : " + d.race.lignes.join(" · "));
    return morceaux.join("\n\n") || "Le Grimoire des Races n'en dit rien encore.";
}
function descriptionClasse(h) {
    const nom = String(h.classe || "").trim();
    const c = (window.CLASSES_CACHE || window.CLASSES_PAR_DEFAUT || []).find(x => String(x.nom || "").toLowerCase() === nom.toLowerCase());
    const d = typeof window.detailBonusRaceClasse === "function" ? window.detailBonusRaceClasse(h) : null;
    const morceaux = [];
    if (c && c.description) morceaux.push(c.description);
    if (d && d.classe && d.classe.paliers) {
        d.classe.paliers.forEach(p => { if (p.lignes && p.lignes.length) morceaux.push(`Niv. ${p.niveau}${p.atteint ? "" : " (à venir)"} : ${p.lignes.join(" · ")}`); });
    }
    return morceaux.join("\n\n") || "Pas de description pour cette classe.";
}

const NOMS_COURTS = { force: "FOR", dex: "DEX", con: "CON", int: "INT", sag: "SAG", cha: "CHA" };
function htmlCaracs(h) {
    const brutes = caracsDe(h.idPersonnage);
    if (!brutes) {
        const moi = !h.idJoueur || h.idJoueur === idJoueurCourant() || !!h.librePourTous;
        return `<div class="encart-fiche encart-caracs vide">${cadre("caracs-" + h.idPersonnage)}
            <p class="fiche-attente">Ce héros n'a pas encore éveillé son potentiel.</p>
            ${moi ? `<button type="button" class="lien-fiche" data-action="fiches" data-fa="repartir">Répartir ses caractéristiques</button>` : ""}</div>`;
    }
    const noms = window.NOMS_CARACS || [];
    const aides = window.AIDE_CARACS || {};
    const sansAcc = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
    const jets = (window.JETS_DEMANDES || []).filter(j => j.idPerso === h.idPersonnage);
    const cases = ["force", "dex", "con", "int", "sag", "cha"].map(id => {
        const c = noms.find(x => x.id === id) || { id, nom: id.toUpperCase(), desc: "" };
        const base = parseInt(brutes[id]) || 8;
        const val = typeof window.caracAvecBonus === "function" ? window.caracAvecBonus(h, id, base) : base;
        const mod = Math.floor((val - 10) / 2);
        const a = aides[id];
        const texte = [c.desc, a ? "En combat : " + a.combat.join(", ") + "." : "", a ? "En jeu : " + a.rp + "." : "",
                       val !== base ? `Dont ${val - base > 0 ? "+" : ""}${val - base} de bonus.` : ""].filter(Boolean).join("\n");
        const attendu = jets.find(j => sansAcc(j.caracteristique) === sansAcc(c.nom));
        return `<div class="case-carac${attendu ? " jet-demande" : ""}" data-carac="${id}" ${aide(c.nom.charAt(0) + c.nom.slice(1).toLowerCase() + ` (${val})`, texte)}
                 ${attendu ? `data-action="fiches" data-fa="jet" data-nom="${echapper(c.nom)}" data-val="${val}" data-mod="${mod}"` : ""}>
            <span class="nom-carac">${NOMS_COURTS[id]}</span><span class="valeur-carac">${val}</span><span class="mod-carac">${mod >= 0 ? "+" + mod : mod}</span>
            ${attendu ? D20 : ""}</div>`;
    }).join("");
    return `<div class="encart-fiche encart-caracs">${cadre("caracs-" + h.idPersonnage)}<div class="grille-caracs">${cases}</div></div>`;
}

function htmlTalents(h) {
    if (typeof window.talentsDuPerso !== "function" || !window.TALENTS) return "";
    const pris = window.talentsDuPerso(h);
    const ids = window.TALENTS.filter(t => pris[t.id]).map(t => t.id);
    const dispo = typeof window.pointsTalentsDisponibles === "function" ? window.pointsTalentsDisponibles(h) : 0;
    const lignes = ids.map(id => {
        const t = window.talentParId(id);
        const effet = typeof window.resumeTalent === "function" ? window.resumeTalent(h, id) : "";
        return `<li class="talent-fiche" ${aide(t.nom, effet || t.description || "")}>✦ ${echapper(t.nom)}${t.max > 1 ? ` <small>${pris[id]}/${t.max}</small>` : ""}</li>`;
    }).join("");
    const moi = !h.idJoueur || h.idJoueur === idJoueurCourant() || modeDev() || !!h.librePourTous;
    return `<div class="encart-fiche encart-talents">${cadre("talents-" + h.idPersonnage)}
        <div class="entete-encart-talents"><div class="titre-encart">Talents</div>
          <button type="button" class="lien-fiche vers-talents" data-action="fiches" data-fa="talents">${dispo > 0 && moi ? `✦ ${dispo} à choisir` : "Tous les talents"} ›</button></div>
        ${lignes ? `<ul class="liste-talents">${lignes}</ul>` : `<p class="fiche-attente">Aucun talent encore.</p>`}
      </div>`;
}

// LA DOUBLE PAGE DES TALENTS (v315, Nico : « intègre du mieux que tu
// puisses la fenêtre des talents dans les pages de sa fiche ») : les sept
// lignes de talents.js, Général et les six caractéristiques, chacune sous son
// médaillon, avec la valeur de la carac et le compte des talents pris. Chaque
// talent est une étiquette à l'encre : coché s'il est pris, cerclé d'or s'il
// peut l'être (un toucher : la même demande que l'ancienne fenêtre), pâli et
// cadenassé s'il manque la carac, « à venir » s'il n'est pas encore écrit. Un
// appui long : son effet (pour ce héros s'il l'a).
// (Leur effet écrit en toutes lettres, v315 : deux doubles pages, dans l'ordre
// des lignes.)
const LIGNES_PAR_PAGE = { "tal-g": [null, "force"], "tal-d": ["dex", "con"], "tal2-g": ["int", "sag"], "tal2-d": ["cha"] };
function htmlTalentsPage(h, cote) {
    if (!window.LIGNES_TALENTS || !window.TALENTS || typeof window.etatTalent !== "function") {
        return `<div class="contenu-page page-talents"><p class="fiche-attente">Les talents ne sont pas encore chargés.</p></div>`;
    }
    const pris = window.talentsDuPerso(h);
    const dispo = typeof window.pointsTalentsDisponibles === "function" ? window.pointsTalentsDisponibles(h) : 0;
    const moi = !h.idJoueur || h.idJoueur === idJoueurCourant() || modeDev() || !!h.librePourTous;
    const connues = typeof window.caracsConnuesPourTalents !== "function" || window.caracsConnuesPourTalents(h);
    const lignes = window.LIGNES_TALENTS.filter(l => LIGNES_PAR_PAGE[cote].includes(l.cle)).map(ligne => {
        const talents = window.TALENTS.filter(t => t.carac === ligne.cle);
        const prisLigne = talents.reduce((s, t) => s + (pris[t.id] || 0), 0);
        const total = talents.reduce((s, t) => s + (t.aVenir ? 0 : t.max), 0);
        const valeur = ligne.cle && connues && typeof window.caracPourTalents === "function" ? window.caracPourTalents(h, ligne.cle) : null;
        const etiquettes = talents.map(t => {
            const e = window.etatTalent(h, t.id);
            const rangs = e.rangs || 0;
            const classes = ["talent-livre"];
            if (rangs > 0) classes.push("pris");
            if (e.complet) classes.push("complet");
            if (e.ok && moi) classes.push("prenable");
            if (e.verrou) classes.push("verrou");
            if (e.aVenir) classes.push("a-venir");
            // (v315, Nico : « on doit voir sans cliquer ce que fait le talent ») :
            // l'effet est écrit à côté du nom — pour ce héros s'il l'a pris, la
            // règle sinon ; l'appui long garde le détail complet.
            let effet = t.texte;
            if (rangs > 0 && typeof window.resumeTalent === "function") { try { effet = window.resumeTalent(h, t.id) || t.texte; } catch (er) {} }
            const texte = [effet, rangs > 0 && t.texte !== effet ? t.texte : "",
                e.verrou || e.aVenir ? e.raison : (e.ok && moi ? "Touche pour le prendre." : "")].filter(Boolean).join("\n\n");
            const r = hasard("talent-" + t.id + h.idPersonnage);
            return `<button type="button" class="${classes.join(" ")}" data-action="fiches" data-fa="talent" data-id="${t.id}" style="--penche:${((r() * 2 - 1) * 1.2).toFixed(2)}deg"
                      ${aide(t.nom + (t.max > 1 ? ` (${rangs}/${t.max})` : ""), texte)}>
                <span class="coche-talent">${rangs > 0 ? "✔" : e.verrou ? "🔒" : "○"}</span>
                <span class="tete-talent-livre"><span class="nom-talent-livre">${echapper(t.nom)}</span>
                  <small class="exigence-talent">${e.aVenir ? "à venir" : echapper(window.libelleExigenceTalent(t))}${t.max > 1 ? ` · <b class="rangs-talent">${rangs}/${t.max}</b>` : ""}</small></span>
                <span class="effet-talent-livre">${e.aVenir ? "<i>Pas encore écrit.</i>" : echapper(effet)}</span>
              </button>`;
        }).join("");
        return `<section class="ligne-talents-livre" data-ligne="${ligne.icone}">
            <div class="tete-ligne-talents">${typeof window.medaillonTalent === "function" ? window.medaillonTalent(ligne.icone, 40) : ""}
              <span class="nom-ligne-talents">${echapper(ligne.nom)}</span>
              ${valeur !== null ? `<span class="valeur-ligne-talents">${ligne.court} ${valeur}</span>` : ""}
              <span class="compte-ligne-talents">${prisLigne}/${total}</span></div>
            <div class="etiquettes-talents">${etiquettes}</div>
          </section>`;
    }).join("");
    const entete = cote === "tal-g"
        ? `<div class="entete-fiche"><span class="titre-page-fiche">Talents</span>
             <span class="points-talents${dispo > 0 ? " a-placer" : ""}" ${aide("Points de talent", "Un point par niveau. Un talent pris ne se retire pas.")}>${dispo > 0 ? `✦ <b>${dispo}</b> à choisir` : "Aucun point à placer"}</span></div>`
        : "";
    const pied = cote === "tal2-d" ? `<p class="legende-talents"><span>✔</span> pris · <span class="or">○</span> cerclé d'or : à prendre (un toucher) · <span>🔒</span> la carac manque<br>Un appui long : le détail du talent.</p>
          <button type="button" class="lien-fiche retour-fiche" data-action="fiches" data-fa="retour-fiche">‹ La fiche</button>` : "";
    return `<div class="contenu-page page-talents">${entete}${lignes}${pied}</div>`;
}

function htmlBlessures(h) {
    if (typeof window.blessuresDuPerso !== "function") return "";
    const liste = window.blessuresDuPerso(h);
    const mort = typeof window.estMortDefinitivement === "function" && window.estMortDefinitivement(h);
    const lignes = liste.map(inst => {
        const b = window.blessureParId(inst.id) || { nom: inst.id, texte: "" };
        const reste = typeof window.resteBlessure === "function" ? window.resteBlessure(inst) : "";
        return `<li class="blessure-fiche" ${aide(b.nom, (b.texte || "") + (reste ? `\n\nReste : ${reste}` : ""))}>✗ ${echapper(b.nom)}${reste ? ` <small>${echapper(reste)}</small>` : ""}</li>`;
    }).join("");
    return `<div class="encart-fiche encart-blessures-fiche">${lavis("sang", "blessures-" + h.idPersonnage)}${cadre("blessures-" + h.idPersonnage)}
        <div class="titre-encart">Blessures</div>
        ${mort ? `<p class="mort-fiche">✝ ${echapper(nomHeros(h))} a succombé à ses blessures.</p>` : ""}
        ${lignes ? `<ul class="liste-blessures">${lignes}</ul>` : (mort ? "" : `<p class="fiche-attente">Aucune blessure.</p>`)}
      </div>`;
}

function htmlFicheDroite(h) {
    const xp = typeof window.xpDuPerso === "function" ? window.xpDuPerso(h) : (h.xp || 0);
    const p = typeof window.progressionXP === "function" ? window.progressionXP(xp) : { niveau: 1, pct: 0 };
    const niveau = p.niveau || 1;
    const pct = p.pct !== undefined ? p.pct / 100 : (p.suivant > p.debut ? (xp - p.debut) / (p.suivant - p.debut) : 0);
    const val = (f, d) => (typeof window[f] === "function" ? window[f](h) : d);
    const ligne = (nom, valeur, texte) => `<div class="ligne-defense" ${aide(nom, texte)}><span>${nom}</span><b>${valeur}</b></div>`;
    return `<div class="contenu-page page-fiche-droite">
        <div class="encart-fiche encart-niveau">${cadre("niveau-" + h.idPersonnage)}
          <div class="niveau-fiche">Niveau <b>${niveau}</b></div>
          <div class="jauge-niveau" data-pct="${Math.round(Math.max(0, Math.min(1, pct)) * 100)}">${jaugeCrayon(pct, h.idPersonnage + "-" + niveau)}</div>
        </div>
        <div class="encart-fiche encart-identite">${lavis("beige", "identite-" + h.idPersonnage)}${cadre("identite-" + h.idPersonnage)}
          <span class="morceau-identite" ${aide(h.race || "Race", descriptionRace(h))}><small>Race</small> ${echapper(h.race || "—")}</span>
          <span class="morceau-identite" ${aide(classeDe(h) || "Classe", descriptionClasse(h))}><small>Classe</small> ${echapper(classeDe(h) || "—")}</span>
        </div>
        ${htmlCaracs(h)}
        <div class="rangee-vitale">
          <div class="vital-fiche" ${aide("Points de vie", "Ce que le héros encaisse avant de tomber. La Constitution les fait monter.")}>${lavis("rouge", "pv-" + h.idPersonnage)}${cadre("pv-" + h.idPersonnage)}<b>${val("pvMaxCombattant", h.PV_Max || 0)}</b><span>Points de vie</span></div>
          <div class="vital-fiche" ${aide("Fatigue max", "L'énergie du héros : chaque technique en coûte.")}>${lavis("jaune", "fat-" + h.idPersonnage)}${cadre("fat-" + h.idPersonnage)}<b>${val("fatigueMaxCombattant", 100)}</b><span>Fatigue max</span></div>
          <div class="vital-fiche" ${aide("Régénération", "La part d'énergie rendue à chaque tour.")}>${lavis("vert", "reg-" + h.idPersonnage)}${cadre("reg-" + h.idPersonnage)}<b>${val("regenerationCombattant", 0)} %</b><span>Régén.</span></div>
        </div>
        ${htmlTalents(h)}
        <div class="rangee-defenses">
          <div class="encart-fiche encart-defense">${cadre("reflexes-" + h.idPersonnage)}
            <div class="titre-encart">Réflexes</div>
            ${ligne("Esquive", val("esquiveCombattant", 0) + " %", "La chance d'éviter un coup.")}
            ${ligne("Parade", val("paradeCombattant", 0) + " %", "La chance de parer une attaque.")}
            ${ligne("Critique", val("critiqueCombattant", 0) + " %", "La chance de doubler les dégâts.")}
          </div>
          <div class="encart-fiche encart-defense">${cadre("resist-" + h.idPersonnage)}
            <div class="titre-encart">Résistances</div>
            ${ligne("Physique", val("defPhysiqueCombattant", 0) + " %", "Réduit les coups physiques.")}
            ${ligne("Magique", val("defMagiqueCombattant", 0) + " %", "Réduit les sorts.")}
          </div>
        </div>
        ${htmlBlessures(h)}
        ${htmlLiensChers(h)}
      </div>`;
}
// (v522) UNE RECRUE À INSTALLER. Nico : « comme un PNJ fraîchement recruté dans le RP, cliquer sur son nom ouvre sa fiche,
// avec une feuille de parchemin par-dessus pour que le premier joueur qui l'ouvre installe ses caractéristiques et
// choisisse sa classe ». Un personnage du camp libre pour tous, sans caractéristiques ou sans classe : la feuille, ses
// deux étapes (répartir, puis la classe) ; elle s'en va quand les deux sont faites.
const recrueAInstaller = (h, caracs) => !!(h && h.librePourTous && (!caracs || !classeDe(h) || h.equipementAChoisir));
function htmlRecrueAInstaller(h) {
    const caracs = caracsDe(h.idPersonnage);
    if (!recrueAInstaller(h, caracs)) return "";
    if (caracs && classeDe(h) && h.equipementAChoisir) {
        return `<div class="parchemin-recrue equipement-recrue" id="parchemin-recrue">
            <div class="titre-parchemin-recrue">Équipement de départ</div>
            <p>${echapper(nomHeros(h))} · ${echapper(classeDe(h))}</p>
            <div class="choix-recrue">
              <label>Arme<select id="recrue-arme"><option value="">Choisir une arme</option></select><span></span></label>
              <label>Armure<select id="recrue-armure"><option value="">Choisir une armure</option></select><span></span></label>
            </div>
            <div class="message-recrue" role="status"></div>
            <button type="button" class="lien-fiche etape-recrue" disabled>Équiper la recrue</button>
        </div>`;
    }
    return `<div class="parchemin-recrue" id="parchemin-recrue">
        <div class="titre-parchemin-recrue">Une nouvelle recrue !</div>
        <p>${echapper(nomHeros(h))} vient d'arriver au camp. Le premier qui ouvre sa fiche l'installe :</p>
        <button type="button" class="lien-fiche etape-recrue${caracs ? " faite" : ""}" data-action="fiches" data-fa="repartir"${caracs ? " disabled" : ""}>1. Répartir ses caractéristiques${caracs ? " ✓" : ""}</button>
        <button type="button" class="lien-fiche etape-recrue" data-action="fiches" data-fa="classe-recrue"${caracs && !classeDe(h) ? "" : " disabled"}>2. Choisir sa classe${classeDe(h) ? " ✓" : ""}</button>
        ${h.equipementAChoisir ? '<span class="etape-recrue attente-equipement">3. Choisir son arme et son armure</span>' : ""}
      </div>`;
}
// Garder les objets prévisualisés pendant les rafraîchissements de la fiche.
// Un changement d’armure ne doit pas relancer le tirage de l’arme.
function preparerEquipement(el, id) {
    const arme = el.querySelector("#recrue-arme"), armure = el.querySelector("#recrue-armure");
    const valider = el.querySelector("button"), message = el.querySelector(".message-recrue");
    const armes = new Map(), armures = new Map();
    for (const [select, source] of [[arme, "champ-type-arme"], [armure, "champ-tenue"]]) {
        const original = document.getElementById(source);
        if (!original) { message.textContent = "Le catalogue est indisponible."; return; }
        select.append(...Array.from(original.children, e => e.cloneNode(true)));
        select.value = "";
        select.onchange = actualiser;
    }
    const decrire = o => [o.nom, o.effetTexte || "Sans bonus"].join(" · ");
    function actualiser() {
        if (arme.value && !armes.has(arme.value)) armes.set(arme.value, window.equipementDeDepart(arme.value, ""));
        if (armure.value && !armures.has(armure.value)) armures.set(armure.value, window.equipementDeDepart("", armure.value).armure);
        const armesChoisies = armes.get(arme.value), tenue = armures.get(armure.value);
        arme.nextElementSibling.textContent = [armesChoisies?.arme, armesChoisies?.bouclier].filter(Boolean).map(decrire).join(" / ");
        armure.nextElementSibling.textContent = tenue ? decrire(tenue) : "";
        valider.disabled = !armesChoisies?.arme || !tenue;
        message.textContent = (arme.value && !armesChoisies?.arme) || (armure.value && !tenue) ? "Ce modèle est indisponible." : "";
    }
    valider.onclick = async () => {
        if (valider.disabled || heros !== id) return;
        son();
        arme.disabled = armure.disabled = valider.disabled = true;
        try {
            const depart = { ...armes.get(arme.value), armure: armures.get(armure.value) };
            const refus = await window.RECRUTEMENT.equiperRecrue(id, depart);
            if (refus) message.textContent = refus;
            else if (heros === id) majPlus(true);
        } catch (e) {
            console.warn("[Recrutement] Équipement", e);
            message.textContent = "Enregistrement impossible. Réessaie.";
        } finally {
            arme.disabled = armure.disabled = valider.disabled = false;
        }
    };
}
// (v529) Nico : « le papier "Une nouvelle recrue !", déplace-le pour le mettre à cheval sur les deux pages du livre ».
// Une page coupe ce qui la dépasse : la feuille vit donc sur la scène du livre (au-dessus du pli, comme « Quitter le
// jeu »), et ne se montre que tant que la double page de la fiche est ouverte et immobile.
function poserParcheminRecrue(h) {
    const g = G(), scene = g && g.scene && g.scene();
    if (!scene) return;
    const html = htmlRecrueAInstaller(h);
    let el = document.getElementById("parchemin-recrue");
    if (!html) { if (el) el.remove(); return; }
    const tmp = document.createElement("div"); tmp.innerHTML = html;
    const neuf = tmp.firstElementChild;
    if (neuf.classList.contains("equipement-recrue")) {
        if (el?.dataset.recrue === h.idPersonnage) { majParcheminRecrue(); return; }
        neuf.dataset.recrue = h.idPersonnage;
        preparerEquipement(neuf, h.idPersonnage);
    }
    if (el) el.replaceWith(neuf); else scene.insertBefore(neuf, g.livre && g.livre() && g.livre().parentNode === scene ? g.livre().nextSibling : null);
    if (!poserParcheminRecrue.ecoute && g.ecran && g.pageFlip && g.pageFlip()) {
        poserParcheminRecrue.ecoute = true;
        g.ecran().addEventListener("grimoire-page", majParcheminRecrue);
        try { g.pageFlip().on("changeState", () => setTimeout(majParcheminRecrue, 0)); } catch (e) {}
    }
    majParcheminRecrue();
}
function majParcheminRecrue() {
    const el = document.getElementById("parchemin-recrue"), g = G();
    if (!el || !g) return;
    const pf = g.pageFlip && g.pageFlip(), ici = pf ? pf.getCurrentPageIndex() : -1, i = indexDe(pagesFiche["fiche-g"]);
    const ouverte = i >= 0 && (ici === i || ici === i + 1) && (!pf || pf.getState() === "read") && !(g.defileEnCours && g.defileEnCours());
    el.classList.toggle("visible", !!ouverte);
}
// (v497) LES LIENS CHERS : ses amitiés profondes et ses amours (liens_forts.js), réciproques ou non ; sur la fiche du
// héros d'un autre joueur, déclarer un lien depuis son héros principal ; défaire un lien qu'on a choisi.
function htmlLiensChers(h) {
    const LF = window.LIENS_FORTS;
    if (!LF || !window.ID_PARTIE_COURANTE) return "";
    const liste = LF.deLui(h.idPersonnage);
    const nom = (id) => { const x = herosParId(id); return x ? nomHeros(x) : LF.nom(id); };
    const moi = idJoueurCourant(), mien = h.idJoueur === moi;
    const lignes = liste.map(x => {
        const type = (x.sien || x.envers).fort.type, rec = x.sien && x.envers && x.sien.fort.type === x.envers.fort.type;
        const sens = rec ? (type === "amour" ? "s'aiment" : "amitié profonde") : x.sien ? (type === "amour" ? "aime" : "tient profondément à") : (type === "amour" ? "est aimé·e de" : "est chéri·e par");
        const defaire = mien && x.sien && (x.sien.fort.choisi || x.sien.declare) ? ` <button type="button" class="lien-fiche defaire-lien-fiche" data-action="fiches" data-fa="defaire-lien" data-id="${echapper(x.id)}">défaire</button>` : "";
        return `<li class="lien-cher ${type}"><span class="marque-lien-fort ${type}">${LF.ICONES[type]}</span> ${echapper(sens)} <b>${echapper(nom(x.id))}</b>${defaire}</li>`;
    }).join("");
    // (v504) Nico : « virer l'encart déclarer une amitié profonde ou un amour avec le personnage d'un autre joueur ».
    if (!lignes) return "";
    return `<div class="encart-fiche encart-liens-chers">${cadre("liens-chers-" + h.idPersonnage)}
        <div class="titre-encart">Liens chers</div>
        <ul class="liste-liens-chers">${lignes}</ul>
      </div>`;
}

// ---------------------------------------------------------------------
//  LES COMPÉTENCES (double page 2)
// ---------------------------------------------------------------------
function competencesDe(id) {
    const brut = ((window.CACHE_COMPETENCES_GLOBAL || {})[id]) || {};
    return Object.keys(brut).map(k => ({ id: k, data: brut[k] || {} }))
        .sort((a, b) => (b.data.Initiative || 0) - (a.data.Initiative || 0));
}
function deckDe(h) {
    if (window.ID_PERSONNAGE_DECK === h.idPersonnage && Array.isArray(window.CARTES_SELECTIONNEES)) return window.CARTES_SELECTIONNEES;
    return h.deckEquipe || [];
}
function etatCompetences(h) {
    const comps = competencesDe(h.idPersonnage);
    const max = typeof window.competencesMaxCombattant === "function" ? window.competencesMaxCombattant(h) : 6;
    const niveau = typeof window.niveauDepuisXP === "function" ? window.niveauDepuisXP(window.xpDuPerso(h)) : 1;
    const bonus = typeof window.competencesDeNiveau === "function" ? window.competencesDeNiveau(niveau) : 0;
    const bloquees = new Map((typeof window.competencesBloqueesParArme === "function" ? window.competencesBloqueesParArme(h) : []).map(c => [c.id, c.raison]));
    return { comps, max, restantes: Math.max(0, max + bonus - comps.length), bloquees, deck: deckDe(h) };
}
// (v504) « En leur centre, une aquarelle de couleur fonction du type de la compétence : rouge pour des dégâts physiques,
// bleu pour magiques, vert pour soin ; s'il y a deux types, les deux couleurs mélangées. » Les natures de ses effets
// (combat.js, natureEffetEncart : la même lecture que l'encart de combat ; une distorsion mentale est magique).
export const TEINTES_TYPES = {
    physique: { couleurs: ["#b3261e", "#c8402f", "#8f1d15"], opacite: 0.36, nom: "type-physique" },
    magique: { couleurs: ["#2f62a8", "#4f82c6", "#244f8c"], opacite: 0.34, nom: "type-magique" },
    soin: { couleurs: ["#3f8f35", "#5fae4f", "#2f7428"], opacite: 0.33, nom: "type-soin" }
};
// (v505) Nico : « si sur la compétence il y a un effet de combat mais juste au niveau 1 (on a mis l'effet sans monter les
// dégâts), pas de tache rouge ». Les effets de base (isMod faux) suivent, dans l'ordre, les actions de la Forge
// (Composants.actions, leur `count` : 1 = le premier cran, rien de monté).
export function typesDeCompetence(data) {
    const out = new Set(), nature = window.natureEffetEncart;
    if (!data || typeof nature !== "function") return [];
    const actions = ((data.Composants || {}).actions) || [];
    let base = 0;
    (data.Effets_Compiles || data.Effets || []).forEach(e => {
        const nom = typeof e === "string" ? e : (e && (e.nom || e.Nom)) || "", desc = typeof e === "string" ? "" : String((e && (e.desc || e.Desc)) || "").replace(/<[^>]*>/g, " ");
        const action = e && typeof e === "object" && e.isMod === false ? actions[base++] : null;
        const n = nature(nom, desc);
        if (n === "physique" || n === "brut") { if (!(action && Number(action.count) <= 1)) out.add("physique"); }
        else if (n === "magique" || n === "mental") out.add("magique"); else if (n === "soin") out.add("soin");
    });
    return ["physique", "magique", "soin"].filter(t => out.has(t));
}
function aquarelleBanniere(id, types) {
    if (!types || !types.length) return "";
    return `<span class="aquarelle-banniere types-${types.length}" data-types="${types.join(" ")}">${types.map((t, i) => `<span class="tache-banniere tache-${i + 1}">${lavis(TEINTES_TYPES[t], id + "-" + t)}</span>`).join("")}</span>`;
}
function banniere(id, titre, initiative, options) {
    const o = options || {};
    const classes = ["banniere-livre", o.memorisee ? "memorisee" : "", o.bloquee ? "bloquee" : "", o.verrouillee ? "verrouillee" : "", carteOuverte === id ? "ouverte" : ""].filter(Boolean).join(" ");
    return `<div class="rang-banniere">
        <button type="button" class="${classes}" data-action="fiches" data-fa="carte" data-id="${echapper(id)}"${o.raison ? ` title="${echapper(o.raison)}"` : ""}>
          ${aquarelleBanniere(id, o.types)}${dessinBanniere(id)}
          <span class="init-banniere">${echapper(initiative)}</span>
          <span class="titre-banniere">${echapper(titre)}</span>
        </button>
        ${o.effacer ? `<button type="button" class="effacer-banniere" data-action="fiches" data-fa="effacer" data-id="${echapper(id)}" title="Effacer définitivement (DEV)">✕</button>` : ""}
      </div>`;
}
function htmlCompetencesGauche(h) {
    const e = etatCompetences(h);
    const moi = !h.idJoueur || h.idJoueur === idJoueurCourant() || modeDev() || !!h.librePourTous;
    const bannieres = e.comps.map(c => banniere(c.id, c.data.Nom || "Technique inconnue", c.data.Initiative || 0, {
        types: typesDeCompetence(c.data),
        memorisee: e.deck.includes(c.id), bloquee: e.bloquees.has(c.id), raison: e.bloquees.get(c.id), effacer: modeDev()
    })).join("");
    let classe = "";
    if (typeof window.toutesTechniquesDeClasse === "function") {
        const toutes = window.toutesTechniquesDeClasse(h), acquises = window.techniquesDeClasse(h);
        if (toutes.length && e.comps.length) {
            classe = `<div class="separation-classe"><span>Techniques de classe</span></div>`
                + toutes.map(({ id, niveau }) => {
                    const t = (window.TECHNIQUES_CLASSE || {})[id] || {};
                    const ok = acquises.includes(id);
                    const carte = typeof window.carteTechniqueClasse === "function" ? window.carteTechniqueClasse(id) : null;
                    return banniere(id, t.Nom || id, t.Initiative || 0, { types: typesDeCompetence(carte || t), verrouillee: !ok, raison: ok ? "Une fois par combat" : `Niveau ${niveau} requis` });
                }).join("");
        }
    }
    return `<div class="contenu-page page-competences">
        <div class="entete-fiche"><span class="titre-page-fiche">Compétences</span>
          <span class="compte-memoire" ${aide("Mémorisées", "Les compétences que le héros emporte au combat. Touche une bannière pour voir sa carte ; touche-la encore (ou « Mémoriser ») pour l'emporter ou la laisser.")}>Mémorisées <b>${e.deck.length}</b> / ${e.max}</span></div>
        <div class="liste-bannieres">${bannieres || `<p class="fiche-attente">Le héros n'a pas encore forgé ses techniques de combat.</p>`}${classe}</div>
        ${moi ? `<button type="button" class="lien-fiche bouton-forger${e.restantes > 0 ? "" : " eteint"}" data-action="fiches" data-fa="forger">${lavis(e.restantes > 0 ? TEINTE_FORGE : "gris", "forger-" + h.idPersonnage)}${cadre("forger-" + h.idPersonnage, 1.4)}${MARTEAU}<span class="texte-forger">Forger une compétence <small>(${e.restantes} à créer)</small></span></button>` : ""}
      </div>`;
}
// (v372) Nico : « le bouton Forger une compétence, dans le même style et esprit que le
// reste du livre : comme dessiné à la main et coloré à l'aquarelle ». Le procédé de
// « + Un nouvel aventurier » : le cadre tracé à la plume, un lavis couleur de braise, et
// un marteau à la plume à la place de l'émoji.
const TEINTE_FORGE = { couleurs: ["#b8552a", "#d98a3a", "#8f3a1e"], opacite: 0.5, nom: "forge" };
const MARTEAU = `<svg class="marteau-forger" viewBox="0 0 40 40" aria-hidden="true"><g transform="rotate(-35 20 20)"><path class="plein" d="M11 5.5 L30 5 C31 7.5 31 11 30.5 13.5 L11.5 14 C10.5 11 10.5 8 11 5.5 Z"/><path d="M11 5.5 L30 5 C31 7.5 31 11 30.5 13.5 L11.5 14 C10.5 11 10.5 8 11 5.5 Z M14.5 6 L14.8 13.6 M19 14 C19.2 21 18.6 29 19.4 36.5 C20.4 37.6 21.8 37.6 22.6 36.4 C22.2 29 22.4 21 22 14"/></g><path class="etincelle" d="M31 22 l5 -2 M30 27 l4 2 M33 17 l3 -4"/></svg>`;
// LA CARTE DE LA COMPÉTENCE, à l'encre, moins haute qu'avant : il n'y a plus
// d'image (Nico).
function lignesEffets(data, porteur) {
    const nomActuel = (t) => typeof window.nomEffetActuel === "function" ? window.nomEffetActuel(t) : t;
    const porteeVraie = typeof window.distanceAAfficher === "function" ? window.distanceAAfficher(data, porteur) : null;
    const reecrire = (t) => (porteeVraie && typeof window.texteDistanceReelle === "function" && /Distance/.test(t || "")) ? window.texteDistanceReelle(t, porteeVraie) : t;
    let html = "";
    let aDistance = false;
    (data.Effets_Compiles || []).forEach(eff => {
        if (typeof eff === "string") {
            eff = nomActuel(eff);
            if (/Initiative \+|Zone/.test(eff)) return;
            if (/Distance/.test(eff)) aDistance = true;
            const sous = eff.startsWith("  ↳");
            html += `<li class="${sous ? "sous-effet" : "effet"}">${echapper(reecrire(eff.replace(/^\s*↳\s*/, "")))}</li>`;
        } else if (eff && !eff.isZone && eff.nom !== "Initiative +") {
            const nom = nomActuel(eff.nom);
            if (/Distance/.test(nom || "")) aDistance = true;
            html += `<li class="${eff.isMod ? "sous-effet" : "effet"}"><b>${echapper(nom)}</b>${eff.desc ? ` — <span>${echapper(reecrire(eff.desc))}</span>` : ""}</li>`;
        }
    });
    if (porteeVraie && !aDistance && typeof window.gabaritTexteDistance === "function") {
        html = `<li class="effet"><b>Distance</b> — <span>${echapper(reecrire(window.gabaritTexteDistance()))}</span></li>` + html;
    }
    return html;
}
// LE CORPS DE LA CARTE, partagé par la carte de la fiche et l'aperçu de la
// Forge (v316) : l'en-tête, l'arme, la distance, la zone et les effets — avec
// le détail des pourcentages (« pour informatif », Nico), que l'encart du
// combat, lui, ne dit pas.
function corpsDeCarte(data, h, graine) {
    const fatigue = typeof window.coutFatigueCarte === "function" ? window.coutFatigueCarte(data, h) : (data.Fatigue || 0);
    const arme = typeof window.libelleArmeCarte === "function" ? window.libelleArmeCarte(data.Arme) : "";
    const puissance = typeof window.fatigueDeSurpuissance === "function" ? window.fatigueDeSurpuissance(data, h) : (Number(data.Fatigue) || fatigue);
    const bonusEtat = window.surpuissanceDesEffets?.(puissance,h)?.bonus || 0;
    // LES SYMBOLES DU COMBAT (v315, Nico : « les mêmes symboles qu'en mode
    // combat, dans le visuel qui lance l'attaque ») : les montants de l'encart
    // (ligneEffetsCarte, combat.js : l'explosion, la baguette, la tête qui
    // ondule, la croix des soins, le chiffre vrai), la petite cible de la
    // distance et la zone en hexagones — repeints à l'encre pour le papier.
    const sym = window.SYMBOLES_ENCART || {};
    const distance = typeof window.distanceEncartCarte === "function" ? window.distanceEncartCarte(data, h) : null;
    const zone = typeof window.dessinZoneCarte === "function" ? window.dessinZoneCarte(data, "#7a5634", 12) : "";
    let effets = null;
    if (typeof window.ligneEffetsCarte === "function") {
        try { effets = window.ligneEffetsCarte(data, h, { pourcentages: true, resumeForge: graine === "forge-apercu" }); } catch (e) { console.warn("Le livre : les effets de la carte", e); }
    }
    const corps = effets !== null
        ? `<div class="carte-effets carte-effets-encart">${effets}</div>`
        : `<ul class="carte-effets">${lignesEffets(data, h)}</ul>`;
    // Ne signaler le bonus d’état que sur les compétences qui en profitent.
    const noteSurpuissance = bonusEtat && (data.Composants?.actions || []).some(a =>
        [a.baseEffetId,...Object.keys(a.mods || {})].some(id =>
            parseFloat(window.EFFETS_BDD_CACHE?.[id]?.Pourcent_Base) > 0));
    return `${lavis("gris", graine, { deborde: true })}
        ${cadre(graine, 1.2)}${cadre(graine + "-2", 2.2)}
        <div class="carte-entete">
          <span class="carte-init" ${aide("Initiative", "Plus elle est haute, plus la technique part tôt dans le tour.")}>${echapper(data.Initiative || 0)}</span>
          <span class="carte-titre">${echapper(data.Nom || "Technique")}</span>
          <span class="carte-fatigue" ${aide("Fatigue", "L'énergie que coûte la technique.")}>⚡ ${echapper(fatigue)}</span>
        </div>
        ${arme || (distance && distance.portee) ? `<div class="carte-sous-titre">
          ${arme ? `<span class="carte-arme">${arme}</span>` : "<span></span>"}
          ${distance && distance.portee ? `<span class="carte-distance" ${aide("Distance", `La technique porte à ${distance.portee} cases.`)}>${sym.cible || "◎"}<b>${echapper(distance.portee)}</b></span>` : ""}
        </div>` : ""}
        <svg class="fleuron fleuron-carte" viewBox="0 0 200 24" aria-hidden="true"><path d="M 8 12 C 40 4 70 4 92 12 M 108 12 C 130 4 160 4 192 12 M 92 12 C 96 6 104 6 108 12 C 104 18 96 18 92 12 Z"/><circle cx="100" cy="12" r="2.2"/></svg>
        <div class="carte-corps${zone ? " avec-zone" : ""}">
          ${zone ? `<div class="carte-zone" ${aide("Zone", "Les cases touchées autour du point visé (la case grise : le lanceur).")}>${zone}</div>` : ""}
          ${corps}
        </div>
        ${noteSurpuissance ? `<p class="carte-note surpuissance">Surpuissance · états +${bonusEtat} pts</p>` : ""}`;
}
function htmlCarte(h, id) {
    let data = ((window.CACHE_COMPETENCES_GLOBAL || {})[h.idPersonnage] || {})[id];
    const technique = !data && typeof window.carteTechniqueClasse === "function" ? window.carteTechniqueClasse(id) : null;
    data = data || technique;
    if (!data) return "";
    const e = etatCompetences(h);
    const memorisee = e.deck.includes(id), bloquee = e.bloquees.get(id);
    const moi = !h.idJoueur || h.idJoueur === idJoueurCourant() || modeDev() || !!h.librePourTous;
    return `<div class="carte-encre" data-carte="${echapper(id)}">
        ${corpsDeCarte(data, h, "carte-" + id)}
        ${technique ? `<p class="carte-note">Technique de classe : une fois par combat, hors mémoire.</p>`
          : (moi ? `<button type="button" class="lien-fiche bouton-memoriser" data-action="fiches" data-fa="memoriser" data-id="${echapper(id)}">${memorisee ? "Oublier pour le combat" : "Mémoriser pour le combat"}</button>` : "")}
        ${bloquee ? `<p class="carte-note bloquee">${echapper(bloquee)}</p>` : ""}
      </div>`;
}
// (v669) LES DÉTAILS DES EFFETS, sous l'enclume. Nico : « enlève le visuel de la compétence page de droite ; en
// dessous [de « Détails des Effets »], le listing, avec les codes couleurs comme à gauche, de tous les effets mis sur
// la compétence ; quand on clique sur un effet, ça ouvre le détail comme dans le guide des effets ; fais que les effets
// apparaissent et disparaissent en fondu fluide ». Chaque effet garde sa ligne d'une retouche à l'autre.
function majDetailsForge() {
    if (!forgeDansLeLivre) return;
    const ici = document.getElementById("forge-livre-apercu");
    if (!ici) return;
    if (!window.forgeState?.armePrincipale) { ici.replaceChildren(); return; }
    if (!ici.firstChild) ici.innerHTML = `<div class="titre-apercu-forge">Détails des Effets</div>
        <p class="fiche-attente">Les effets ajoutés à la compétence apparaîtront ici.</p><div class="liste-details"></div>`;
    const liste = ici.querySelector(".liste-details");
    const partis = new Map([...liste.children].map(el => [el.dataset.effet, el]));
    const poses = window.effetsPosesForge();
    ici.querySelector(".fiche-attente").hidden = poses.length > 0;
    for (const { id, nom, orbe, carac, detail } of poses) {
        let el = partis.get(id);
        partis.delete(id);
        if (!el) {
            el = document.createElement("article");
            el.className = "detail-effet absent";
            el.dataset.effet = id;
            el.innerHTML = `<div><button type="button" data-action="fiches" data-fa="detail-effet" aria-expanded="false">${orbe}<span>${echapper(nom)}</span></button>
                <div class="texte-detail"><div></div></div></div>`;
            colorerForge(el, carac);
            liste.append(el);
            void el.offsetWidth;   // partir de l'invisible
        }
        el.classList.remove("absent");
        const texte = el.querySelector(".texte-detail > div");
        if (el.detail !== detail) { el.detail = detail; texte.innerHTML = detail; }
    }
    for (const el of partis.values()) {
        el.classList.add("absent");
        setTimeout(() => { if (el.classList.contains("absent")) el.remove(); }, 450);
    }
}
// Un seul détail ouvert à la fois : les boutons de la Forge restent à portée.
function basculerDetailForge(bouton) {
    const ouvrir = bouton.getAttribute("aria-expanded") !== "true";
    bouton.closest(".liste-details").querySelectorAll("button").forEach(b => b.setAttribute("aria-expanded", String(ouvrir && b === bouton)));
}
function htmlCompetencesDroite(h) {
    const carte = carteOuverte ? htmlCarte(h, carteOuverte) : "";
    return `<div class="contenu-page page-carte-competence">${carte
        || `<p class="fiche-attente invite-carte">Touche une bannière : sa carte s'écrira ici.</p>`}</div>`;
}

// ---------------------------------------------------------------------
//  LA FORGE (double page 3) : la Forge de competences.js, rangée dans le
//  livre le temps d'une création. À gauche la technique (ses chiffres, son
//  nom, ses actions), à droite le codex des effets, toujours ouvert.
// ---------------------------------------------------------------------
let forgeDansLeLivre = false;
// (v387) LA FLÈCHE DU BAS DE PAGE. Nico : « si on peut descendre, une petite flèche qui
// ne bouge pas en bas de page ». Posée dans la page (FLECHE_DEFILE, ici et dans la
// création, grimoire_creation.js), elle se montre tant que le texte défilant de la page
// a encore de quoi lire plus bas.
const FLECHE_DEFILE = `<div class="fleche-defile" aria-hidden="true"><svg viewBox="0 0 40 24"><path d="M6 6 C13 13 17 16 20 19 C24 15 28 12 34 6"/></svg></div>`;
function majFlechesDefile() {
    document.querySelectorAll("#grimoire-livre .fleche-defile").forEach(f => {
        const page = f.parentElement, zone = page && page.querySelector(".defile-fiche");
        const reste = zone ? zone.scrollHeight - zone.clientHeight - zone.scrollTop : 0;
        f.classList.toggle("visible", reste > 6);
    });
}
document.addEventListener("scroll", (ev) => { if (ev.target && ev.target.classList && ev.target.classList.contains("defile-fiche")) majFlechesDefile(); }, true);
setInterval(majFlechesDefile, 400);
const ranges = new Map();     // élément → { parent, suivant } d'origine
function ranger(el, dans) {
    if (!el || !dans) return;
    if (!ranges.has(el)) ranges.set(el, { parent: el.parentNode, suivant: el.nextSibling });
    dans.appendChild(el);
}
function remettre(el) {
    const o = ranges.get(el);
    if (!el || !o || !o.parent) return;
    const suivant = o.suivant && o.suivant.parentNode === o.parent ? o.suivant : null;
    o.parent.insertBefore(el, suivant);
    ranges.delete(el);
}
const ARMES_FORGE = [
    ["Arme légère CAC", "Arme légère"], ["Arme lourde CAC", "Arme lourde"], ["Arme polyvalente", "Arme polyvalente"],
    ["Arme légère Distance", "Arme à distance"], ["Magie", "Magie"], ["Sans arme / Arme rp", "Sans arme"]
];
// Silhouettes en encre, dans le même ordre que les types de la Forge.
const INSIGNES_ARMES = {
    "Arme légère CAC": "M8 22l13-17 6-1-2 6-15 14M5 19l8 8m-4-4-5 5m-2-2 4 4",
    "Arme lourde CAC": "M30.5 11.5L26.2 13.9L27.6 18.6L22.9 17.2L20.5 21.5L18.1 17.2L13.4 18.6L14.8 13.9L10.5 11.5L14.8 9.1L13.4 4.4L18.1 5.8L20.5 1.5L22.9 5.8L27.6 4.4L26.2 9.1ZM3 26.5 13 16.5M5.5 29 15.5 19M2 25.5l4.5 4.5M18.5 9.5a2.5 2.5 0 0 1 2.5-2",
    "Arme polyvalente": "M7 25 26 6m-2 9 2-9-9 2M4 20l8 8m-4-4-5 5m17-9 9 9m-9-2 7-7M12 14 5 8 4 4l5 2 5 6",
    "Arme légère Distance": "M4 5q20 2 22 22L4 5Zm1 22L28 4l-7 1m7-1-1 7M4 22l1 5 5 1",
    "Magie": "m16 2 3 10 10 4-10 3-3 11-3-11-10-3 10-4ZM5 4l4 4m15 16 3 3M5 27l4-4m14-14 4-4",
    "Sans arme / Arme rp": "M8 28Q2 21 5 12q2-3 5 0V7q2-5 5 0V5q3-5 5 0v3q3-5 5 0v4q4-3 4 2v5l-4 9ZM10 12l8 2q2 4-5 4l3 6m-1-17v6m5-5v7m5-3v5"
};
const GRIMOIRE_CODEX = `<svg class="livre-codex" viewBox="0 0 160 112" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M5 26l15-3q32-6 60 8 30-16 60-8l15 3 3 72q-39-10-72 6-6 7-12 0Q40 88 2 98Z" fill="#57321d" stroke-width="2"/>
    <path d="M10 19q34-9 70 9 36-18 70-9l3 72q-37-8-73 9Q44 83 7 91Z" fill="#c1995d" stroke-width="2"/>
    <path d="M15 12Q49 6 80 25q31-19 65-13l3 74q-39-6-68 11-29-17-68-11Z" fill="#efdbab" stroke-width="2"/>
    <path d="M80 25v72M20 18Q44 14 74 28v57Q49 74 18 79Zm120 0q-24-4-54 10v57q25-11 56-6Z"/>
    <path d="m47 27 4 14 13 6-13 3-5 15-3-16-13-6 13-2ZM94 36q17-9 38-9m-38 18q18-9 37-9m-37 18q17-8 39-9M94 63q12-6 29-8" stroke-width="2"/>
    <path d="M99 77q7-3 15-3l1 33-9-7-7 9Z" fill="#92351c"/>
</svg>`;
function confirmerDissolution() {
    if (!forgeDansLeLivre || document.getElementById("confirmer-dissolution")) return;
    const dialogue = document.createElement("dialog");
    dialogue.id = "confirmer-dissolution";
    dialogue.setAttribute("aria-labelledby", "question-dissolution");
    dialogue.innerHTML = `<form method="dialog">
        <p id="question-dissolution">Êtes-vous certain d’annuler la création de cette compétence ?</p>
        <button value="oui">OUI</button><button value="non" autofocus>NON</button></form>`;
    document.body.append(dialogue);
    dialogue.onclose = () => {
        dialogue.remove();
        if (!forgeDansLeLivre || dialogue.returnValue !== "oui") return;
        majCodex.choixOuvert = false;
        window.dissoudreCreationForge();
        pagesFiche["forge-g"].querySelector(".defile-fiche").scrollTop = 0;
    };
    dialogue.showModal();
}
// Magie et Sans arme se forgent toujours, quelle que soit l'arme en main.
const ARMES_TOUJOURS_FORGE = ["Magie", "Sans arme / Arme rp"];
function htmlForgeVide() {
    return [`<div class="contenu-page page-forge"><div class="entete-fiche"><span class="titre-page-fiche">La Forge</span></div>
              <p class="fiche-attente">Depuis les compétences, « Forger une compétence » ouvre ici l'enclume.</p></div>`,
            `<div class="contenu-page page-forge page-codex"><div class="entete-fiche"><span class="titre-page-fiche">Le Codex</span></div>
              <p class="fiche-attente">Les effets s'écriront ici, avec ce qu'ils font.</p></div>`];
}
function preparerPagesForge() {
    const g = pagesFiche["forge-g"], d = pagesFiche["forge-d"];
    if (!g || !d) return;
    if (!forgeDansLeLivre) { const [a, b] = htmlForgeVide(); g.innerHTML = a; d.innerHTML = b; return; }
}
async function ouvrirForge() {
    const h = herosParId(heros);
    if (!h) return;
    const e = etatCompetences(h);
    if (e.restantes <= 0) { noter(pagesFiche["comp-g"], "Plus de compétence à créer pour l'instant : le niveau en apportera d'autres."); return; }
    if (typeof window.ouvrirCreationCompetence !== "function") return;
    const champ = document.getElementById("champ-id-personnage");
    if (champ) champ.value = h.idPersonnage;
    // (v366) Une Forge restée ouverte dans le livre (commencée, puis le sommaire) :
    // ses champs sont DANS ces pages ; on les remet d'abord dans leur fenêtre, sinon
    // la réécriture des pages les détruirait (« Erreur ouverture Forge … null »).
    if (forgeDansLeLivre) fermerForge(false);
    const g = pagesFiche["forge-g"], d = pagesFiche["forge-d"];
    const fonderie = echapper(globalThis.IMAGES.url("img:v1798294478/Ivalis/Forge/ankylar-volcanisse-657.png"));
    g.innerHTML = `<div class="contenu-page page-forge defile-fiche">
        <div class="pli-fonderie" aria-hidden="true"><img src="${fonderie}" alt="" draggable="false"></div>
        <div class="entete-fiche"><span class="titre-page-fiche">La Forge</span></div>
        <div class="forge-dans-livre" id="forge-livre-gauche"></div>
        <section class="defile-fiche guide-effets" id="guide-gauche" hidden></section></div>${FLECHE_DEFILE}`;
    d.innerHTML = `<div class="contenu-page page-forge page-codex">
        <div class="fonderie"><img src="${fonderie}" draggable="false" alt="Un forgeron ankylar dans les fonderies de Volcanisse"></div>
        <div class="entete-fiche outils-enclume"></div>
        <div class="codex-armes" id="forge-livre-armes">
          <p class="fiche-attente">D’abord, l’arme de la compétence</p>
          ${ARMES_FORGE.map(([v, t]) => `<button type="button" class="arme-forge" data-action="fiches" data-fa="arme" data-arme="${echapper(v)}">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="${INSIGNES_ARMES[v]}"/></svg>${t}</button>`).join("")}
        </div>
        <div class="codex-ou">OU</div>
        <button type="button" class="ouvrir-grimoire-codex" data-action="fiches" data-fa="grimoire">
          ${GRIMOIRE_CODEX}<span>Chercher dans le Grimoire...</span>
        </button>
        <button type="button" class="ouvrir-guide" data-action="fiches" data-fa="guide-effets" aria-controls="guide-effets" aria-expanded="false">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 5h18a3 3 0 0 1 3 3v3h-5M4 23V8a3 3 0 0 1 6 0v15a4 4 0 0 1-8 0h18a4 4 0 0 0 8 0h-4V8M14 11h6m-6 4h6m-6 4h4"/></svg>
          <span>Guide des effets</span>
        </button>
        <button type="button" class="ouvrir-guide personnaliser" data-action="fiches" data-fa="guide-personnalisation" aria-expanded="false">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 8h7m6 0h9M5 16h13m6 0h3M5 24h3m6 0h13M18 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0M24 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0M14 24a3 3 0 1 1-6 0 3 3 0 1 1 6 0"/></svg>
          <span>Guide de personnalisation</span>
        </button>
        <section id="choix-forge" class="choix-forge" hidden>
          <header><h3></h3><button type="button" data-action="fiches" data-fa="fermer-choix" aria-label="Refermer les choix">×</button></header>
          <div class="options-livre"></div>
        </section>
        <div id="forge-livre-codex">
          <div class="defile-fiche bilan-enclume">
            <div class="apercu-forge-livre" id="forge-livre-apercu"></div>
            <div class="forge-dans-livre commandes-enclume"></div>
          </div>
          <section class="defile-fiche guide-effets" id="guide-effets" tabindex="0" aria-label="Guide des effets" inert></section>
        </div></div>${FLECHE_DEFILE}`;
    const modale = document.getElementById("modale-creation-competence");
    const gauche = g.querySelector("#forge-livre-gauche");
    forgeDansLeLivre = true;
    if (modale) [...modale.children].forEach(el =>
        ranger(el, el.classList.contains("forge-pied") ? d.querySelector(".commandes-enclume") : gauche));
    const nom = document.createElement("div");
    nom.className = "nom-forge-livre";
    gauche.prepend(nom);
    ranger(gauche.querySelector(".forge-libelle"), nom);
    const saisie = gauche.querySelector("#forge-nom");
    ranger(saisie, nom);
    saisie.placeholder = "Nom de la compétence";
    nom.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20 17 7M7 17C6 8 15 3 22 2L19 9l-5 2h3Q13 17 7 17Z"/></svg>`);
    ranger(gauche.querySelector(".forge-entete"), gauche.querySelector(".forge-bandeau"));
    // Le texte de surpuissance peut occuper plusieurs lignes selon la race.
    ranger(gauche.querySelector("#forge-surpuissance"), gauche.querySelector(".forge-bandeau"));
    d.querySelector(".forge-pied").insertAdjacentHTML("beforeend",
        `<button type="button" class="btn-parametres forge-valider" id="forge-dissoudre" disabled data-action="fiches" data-fa="dissoudre">DISSOUDRE</button>`);
    const menu = document.getElementById("forge-menu-caracs");
    gauche.querySelector(".forge-bandeau").insertAdjacentHTML("afterend", '<div class="page-codex changer-arme" hidden></div>');
    gauche.insertAdjacentHTML("beforeend", `<button class="ajouter-forge" hidden type="button" data-action="fiches"
        data-fa="options-forge" data-menu="Ajouter" aria-expanded="false" aria-controls="choix-forge" aria-label="Ajouter un effet"><span>+</span></button>`);
    ranger(menu, d.querySelector(".choix-forge"));
    document.body.classList.add("forge-livre");
    // v318 — Nico : « une couleur aquarelle dans ses bulles, quelque chose de
    // léger » : un lavis sous le cap, la fatigue, et l'initiative.
    [[".forge-cap", "beige"], [".forge-medaillon-fatigue", "jaune"], [".forge-medaillon-initiative", "bleu"]].forEach(([sel, teinte]) => {
        const el = gauche.querySelector(sel);
        if (el && !el.querySelector(":scope > .lavis-bulle")) el.insertAdjacentHTML("afterbegin", lavis(teinte, "forge-" + teinte).replace('class="lavis ', 'class="lavis lavis-bulle '));
    });
    disposerForge(true);
    aller(g);
    majCodex.choixOuvert = false;
    try { await window.ouvrirCreationCompetence(); } catch (err) { console.error("Le livre : la Forge", err); }
    cacherModalesForge();
    majCodex();
    majDetailsForge();
}
function cacherModalesForge() {
    ["modale-creation-competence", "modale-menu-ajout", "overlay-jeu-modale"].forEach(id => {
        const el = document.getElementById(id);
        if (el && forgeDansLeLivre) el.style.display = "none";
    });
}
// Un seul jeu de commandes pour l'entrée et la création, y compris au retour du Grimoire.
function disposerForge(accueil) {
    const gauche = document.getElementById("forge-livre-gauche").parentElement;
    const droite = document.getElementById("forge-livre-codex").parentElement;
    if (gauche.classList.contains("accueil-forge") === accueil) return;
    gauche.classList.toggle("accueil-forge", accueil);
    gauche.classList.toggle("page-codex", accueil);
    gauche.classList.toggle("au-centre", accueil);
    droite.classList.toggle("illustration-forge", accueil);
    droite.classList.toggle("page-codex", !accueil);
    const armes = document.getElementById("forge-livre-armes");
    const corps = document.getElementById("forge-livre-gauche");
    const cible = accueil ? corps : droite.querySelector(".ouvrir-guide");
    if (accueil) cible.before(armes);
    else corps.querySelector(".changer-arme").append(armes);
    cible.before((accueil ? droite : gauche).querySelector(".codex-ou"));
    // (v671) Nico : « mets l'encart Chercher dans le Grimoire en bas de la page de gauche ».
    const grimoire = (gauche.querySelector(".ouvrir-grimoire-codex") || droite.querySelector(".ouvrir-grimoire-codex"));
    if (accueil) cible.before(grimoire);
    else gauche.append(grimoire);
    fermerChoixForge();
    afficherGuide(false);
    gauche.scrollTop = droite.scrollTop = 0;
}

const ordreGuide = ["FORCE","DEXTÉRITÉ","INTELLIGENCE","SAGESSE","CHARISME","CONSTITUTION","AUCUN"];
const titreCarac = c => c === "AUCUN" ? "Général" : c[0] + c.slice(1).toLowerCase();
function colorerForge(el, carac) {
    const teinte = TEINTES_CARACS[carac?.toUpperCase()] || TEINTES_CARACS.AUCUN;
    el.style.setProperty("--encre",teinte.couleurs[2]);
    el.style.setProperty("--lavis",teinte.couleurs[0]);
}
function fermerChoixForge() {
    const panneau = document.getElementById("choix-forge");
    if (!panneau || panneau.hidden) return;
    panneau.hidden = true;
    panneau.querySelector("#forge-menu-caracs").hidden = false;
    panneau.querySelector(".options-livre").replaceChildren();
    document.querySelectorAll('[data-fa="options-forge"][aria-expanded="true"]').forEach(b=>b.setAttribute("aria-expanded","false"));
}
function ouvrirChoixForge(bouton) {
    const ouvert = bouton.getAttribute("aria-expanded") === "true";
    fermerChoixForge();
    if (ouvert) return;
    const panneau = document.getElementById("choix-forge");
    const racines = document.getElementById("forge-menu-caracs");
    const choix = panneau.querySelector(".options-livre");
    const menu = bouton.dataset.menu;
    const principaux = menu === "Ajouter" || menu === "Attaque / Soin";
    bouton.setAttribute("aria-expanded","true");
    panneau.querySelector("h3").textContent = {
        Ajouter:"Ajouter à la compétence", Type:"Choisir un type", Effet:"Choisir un effet",
        "Attaque / Soin":"Ajouter une attaque ou un soin"
    }[menu];
    racines.hidden = !principaux;
    choix.hidden = principaux;
    if (!principaux) {
        const contenu = bouton.nextElementSibling.content.cloneNode(true);
        if (menu === "Type") choix.append(contenu);
        else {
            for (const carac of ordreGuide) {
                const items = [...contenu.children].filter(b => (TEINTES_CARACS[b.dataset.carac] ? b.dataset.carac : "AUCUN") === carac);
                if (!items.length) continue;
                const groupe = document.createElement("section");
                groupe.innerHTML = `<h4>${titreCarac(carac)}</h4>`;
                colorerForge(groupe, carac);
                groupe.append(...items);
                choix.append(groupe);
            }
        }
    }
    panneau.hidden = false;
    ajusterChoix(panneau, principaux ? racines : choix);
}
// (v673) « Durée + » avec plusieurs effets possibles : le même panneau demande sur lequel.
window.choisirDureeForge = function(bouton) {
    const panneau = document.getElementById("choix-forge"), choix = panneau.querySelector(".options-livre");
    son();
    panneau.querySelector("h3").textContent = "Durée + : sur quel effet ?";
    choix.replaceChildren(bouton.nextElementSibling.content.cloneNode(true));
    ajusterChoix(panneau, choix);
};
function ajusterChoix(panneau, liste) {
    // Mesurer le contenu réel, y compris les noms longs et les polices de la tablette.
    if (!liste.clientHeight) return;
    for (let taille=100; taille>=54; taille-=3) {
        panneau.style.setProperty("--densite", taille/100);
        if (liste.scrollHeight <= liste.clientHeight + 1) break;
    }
}

function personnalisationForge() {
    const {effetsBDD, statsPerso} = window.forgeState;
    const outils = window.outilsForge;
    const chercher = t => effetsBDD.find(e => outils.typeDeForge(e) === t);
    const nombre = n => String(n).replace(".",",");
    const bloc = (titre, texte) => `<article><div class="bulle-effet-titre">${titre}</div>${texte}</article>`;
    const paliers = [...window.PALIERS_SURPUISSANCE].reverse().map(({fatigue, multiplicateur, bonusEffets},i) =>
        bloc(`Surpuissance ${i+1} · dès ${fatigue} de fatigue`,
            `Dégâts et soins ×${nombre(multiplicateur)}. Les chances d’état et leur plafond gagnent ${bonusEffets} points.`)).join("");
    const gauche = `<h3>La surpuissance</h3>${paliers}
        ${bloc("Quel palier s’applique ?", "Seul le plus élevé atteint compte. La fatigue est celle de la compétence après étalement. Les boucliers et la purification ne sont pas multipliés.")}
        ${bloc("Le Maudit", "Ses sorts offensifs et ses chances d’état ne reçoivent pas la surpuissance classique. Dès le niveau 3, Magie du sang multiplie les dégâts des sorts offensifs par 1,2 et coûte 10 % de la fatigue en PV, arrondis au supérieur.")}`;
    const init = outils.parseFrenchFloat(chercher("Initiative +")?.Valeur) || 8;
    const diviseur = window.diviseurEtalement(chercher("Étalement des dégâts"),statsPerso);
    const pers = window.reglagesPersistance(chercher("Persistance terrain"));
    const droite = "<h3>Les types</h3>" + [
        ["Distance","Chaque point ajoute un hexagone de portée. Pour une arme à distance, cette portée s’ajoute à celle de l’arme."],
        ["Zone","La première case est offerte. Ajoutez une case par cran, puis utilisez Éditer pour dessiner la zone touchée."],
        ["Initiative +",`Chaque cran ajoute ${nombre(init)} à l’initiative. Plus elle est élevée, plus tôt vous jouez dans le tour.`],
        ["Durée +","Prolonge d’un tour un seul effet de la compétence, au choix, jamais l’étalement des dégâts. Touchez sa durée pour retirer un tour. Les durées fixes restent inchangées."],
        ["Persistance terrain",`La zone reste active. Elle inflige ${nombre(pers.lancement)} % des dégâts au lancement et ${nombre(pers.zone)} % quand un adversaire y entre ou y finit son tour.`],
        ["Étalement des dégâts",`Répartit dégâts ou soins sur plusieurs tours et divise leur coût par ${nombre(diviseur)}. Incompatible avec la persistance.`]
    ].map(([nom,texte])=>bloc(nom,texte)).join("");
    return [gauche,droite];
}

function pagesGuideEffets() {
    const groupes = new Map(ordreGuide.map(c=>[c,[]]));
    for (const eff of window.forgeState.effetsBDD) {
        if (window.outilsForge.typeDeForge(eff)) continue;
        const carac = eff.Modificateur?.toUpperCase();
        groupes.get(groupes.has(carac) ? carac : "AUCUN").push(eff);
    }
    const fiches = [];
    for (const [carac,effets] of groupes) {
        const encre = TEINTES_CARACS[carac].couleurs[2];
        for (const eff of effets) {
            const html = `<article style="--encre:${encre}">${window.texteBulleEffet(eff.id)}</article>`;
            fiches.push({carac,html,poids: 110 + html.replace(/<[^>]*>/g,"").length});
        }
    }
    let reste = fiches.reduce((s,f)=>s+f.poids,0)/2, coupure = 0;
    while (coupure < fiches.length-1 && reste>0) reste -= fiches[coupure++].poids;
    // Éviter de couper une famille entre les pages si sa limite est proche du milieu.
    const limites = fiches.map((f,i)=>i && f.carac !== fiches[i-1].carac ? i : 0).filter(Boolean);
    const proche = limites.sort((a,b)=>Math.abs(a-coupure)-Math.abs(b-coupure))[0];
    if (proche && Math.abs(proche-coupure)<=fiches.length*.12) coupure=proche;
    const page = liste => liste.map(({carac,html},i) =>
        (liste[i-1]?.carac === carac ? "" : `<h3 style="color:${TEINTES_CARACS[carac].couleurs[2]}">${titreCarac(carac)}</h3>`) + html).join("");
    return [page(fiches.slice(0,coupure)),page(fiches.slice(coupure))];
}
function ajusterGuide(el) {
    // Réserver la lecture détaillée au toucher si les notes sont trop longues
    // pour les deux pages. Tous les noms restent alors accessibles ensemble.
    const ajuster = () => {
        for (let taille=3.35; taille>=2.68; taille-=.1) {
            el.style.fontSize = `calc(var(--u)*${taille.toFixed(2)})`;
            if (el.scrollHeight <= el.clientHeight + 1) return true;
        }
        return false;
    };
    if (ajuster() || el.classList.contains("manuel")) return;
    el.querySelectorAll("article").forEach(article => {
        const details = document.createElement("details"), titre = document.createElement("summary");
        titre.textContent = article.querySelector(".bulle-effet-titre").firstChild.textContent;
        article.querySelector(".bulle-effet-titre").remove();
        details.append(titre,...article.childNodes);
        article.append(details);
    });
    ajuster();
}
function afficherGuide(mode) {
    const gauche = document.getElementById("guide-gauche"), droite = document.getElementById("guide-effets");
    const ouvert = !!mode;
    for (const b of document.querySelectorAll(".page-forge .ouvrir-guide")) {
        const actif = b.dataset.fa === mode;
        b.setAttribute("aria-expanded", String(actif));
        b.querySelector("span").textContent = actif ? "Refermer le guide" :
            b.classList.contains("personnaliser") ? "Guide de personnalisation" : "Guide des effets";
    }
    gauche.hidden = !ouvert;
    gauche.parentElement.classList.toggle("lecture-guide",ouvert);
    droite.inert = !ouvert;
    droite.previousElementSibling.inert = ouvert;
    droite.closest(".page-forge").classList.toggle("lecture-guide",ouvert);
    if (!ouvert) return;
    const pages = mode === "guide-effets" ? pagesGuideEffets() : personnalisationForge();
    [gauche,droite].forEach((el,i) => {
        el.innerHTML = pages[i];
        el.scrollTop = 0;
        el.classList.toggle("manuel",mode !== "guide-effets");
        ajusterGuide(el);
    });
    gauche.parentElement.scrollTop = 0;
}

function transitionForge(suite) {
    if (!forgeDansLeLivre) return suite();
    const g = G(), pf = g?.pageFlip?.();
    const index = g?.indexDe(pagesFiche["forge-g"]);
    const surPlace = () => forgeDansLeLivre && pf?.getState() === "read" &&
        [index, index + 1].includes(pf.getCurrentPageIndex()) && !g.defileEnCours();
    if (!surPlace()) return suite();
    return transmuter(pagesFiche["forge-g"].querySelector(".page-forge"),
        pagesFiche["forge-d"].querySelector(".page-forge"), suite, surPlace);
}

function majCodex() {
    if (!forgeDansLeLivre) return;
    const arme = window.forgeState && window.forgeState.armePrincipale;
    disposerForge(!arme);
    const armes = document.getElementById("forge-livre-armes");
    // (v367, Nico : « avant d'avoir les effets il faut choisir un type d'arme :
    // affiche que les types d'arme selon celui équipé, et aussi Magie et Sans arme ;
    // une fois sélectionné, les autres disparaissent pour cette technique ») :
    // l'arme choisie reste seule ; la toucher de nouveau rouvre le choix.
    if (armes) {
        document.querySelector(".changer-arme").hidden = !arme || !majCodex.choixOuvert;
        const outils = window.outilsForge;
        const enMain = outils && typeof outils.typesArmesEquipeesPourForge === "function" ? outils.typesArmesEquipeesPourForge() : null;
        const ouvert = !arme || majCodex.choixOuvert;
        armes.querySelectorAll(".arme-forge").forEach(b => {
            const v = b.dataset.arme;
            const permise = ARMES_TOUJOURS_FORGE.includes(v) || !enMain || enMain.has(v);
            b.hidden = !permise || (!ouvert && v !== arme);
            b.classList.toggle("choisie", v === arme);
        });
        const invite = armes.querySelector(".fiche-attente");
        if (invite) invite.hidden = !ouvert;
    }
    if (arme && typeof window.ouvrirMenuAjoutForge === "function") {
        majCodex.encours = true;
        try { window.ouvrirMenuAjoutForge(); } catch (e) { console.error("Le livre : le codex", e); }
        majCodex.encours = false;
    }
    const ajouts = document.querySelector(".ajouter-forge");
    const disponible = !!document.querySelector("#forge-menu-caracs .btn-rond-plus:enabled");
    ajouts.hidden = !arme || !disponible || !!window.forgeState.actions.length;
    const suite = document.querySelector('#forge-contenu-carte [data-menu="Attaque / Soin"]');
    if (suite) {
        suite.disabled = !disponible;
        suite.title = disponible ? "Ajouter une attaque ou un soin compatible" : "Aucune attaque ni aucun soin compatible avec cette composition";
    }
    if (ajouts.hidden && ajouts.getAttribute("aria-expanded") === "true") fermerChoixForge();

    cacherModalesForge();
}
// (v387) LES AQUARELLES DE LA FORGE. Nico : « une couleur d'aquarelle différente pour
// chaque effet relié à une carac : pour tous les effets de Dextérité, une grosse tache
// d'aquarelle qui réunit tous les effets liés à la Dextérité » ; « des aquarelles de
// couleur discrète sous les titres des sous-effets (+ Spatial, + Physique, + Magique,
// + Durée), et sous les + et - qui ajoutent des dégâts ou d'autres effets ».
const TEINTES_CARACS = {
    "FORCE": { couleurs: ["#b3402a", "#c9634a", "#8f2d1c"], opacite: 0.24, nom: "force" },
    "DEXTÉRITÉ": { couleurs: ["#5f9a4a", "#82b36a", "#467a35"], opacite: 0.22, nom: "dexterite" },
    "CONSTITUTION": { couleurs: ["#b8792e", "#d49a4e", "#93591c"], opacite: 0.24, nom: "constitution" },
    "INTELLIGENCE": { couleurs: ["#4f7aaa", "#7399c2", "#3a5f8a"], opacite: 0.22, nom: "intelligence" },
    "SAGESSE": { couleurs: ["#7a5aa8", "#9a7fc2", "#5f448a"], opacite: 0.2, nom: "sagesse" },
    "CHARISME": { couleurs: ["#d9a93a", "#e8c25a", "#b8862a"], opacite: 0.26, nom: "charisme" },
    "AUCUN": { couleurs: ["#7d786f", "#9a958b", "#66625a"], opacite: 0.16, nom: "aucun" }
};
const TEINTES_SOUS_EFFETS = { "Type": "#2f5f8a", "Effet": "#9b2c2c", "Attaque / Soin": "#ab6829" };
const teinteDiscrete = (hex, nom) => ({ couleurs: [hex], opacite: 0.16, nom });
function aquarellerCodex() {
    const liste = document.getElementById("forge-menu-caracs");
    if (!liste) return;
    liste.querySelectorAll(".forge-grimoire-groupe[data-carac]").forEach(gr => {
        if (gr.querySelector(":scope > .lavis-carac")) return;
        colorerForge(gr, gr.dataset.carac);
        gr.insertAdjacentHTML("afterbegin", `<h4>${titreCarac(gr.dataset.carac)}</h4>`);
        const t = TEINTES_CARACS[gr.dataset.carac] || TEINTES_CARACS.AUCUN;
        gr.insertAdjacentHTML("afterbegin", lavis(t, "carac-" + gr.dataset.carac, { deborde: true }).replace('class="lavis ', 'class="lavis lavis-carac '));
    });
}
function aquarellerForge() {
    const carte = document.getElementById("forge-contenu-carte");
    if (!carte || !forgeDansLeLivre) return;
    document.querySelectorAll("#forge-active-tags .forge-tag-carac").forEach(tag => colorerForge(tag, tag.textContent));
    const bdd = window.forgeState.effetsBDD;
    carte.querySelectorAll(".forge-nom-effet").forEach(nom => {
        const eff = bdd.find(e => e.id === nom.dataset.bulleEffet);
        const ligne = nom.closest(".forge-ligne");
        colorerForge(ligne, eff?.Modificateur);
        if (!ligne.classList.contains("forge-sous-effet")) colorerForge(ligne.closest(".forge-action"), eff?.Modificateur);
    });
    carte.querySelectorAll(".forge-menu-bouton").forEach(b => {
        if (b.querySelector(":scope > .lavis")) return;
        const nom = (b.textContent || "").replace("+", "").trim();
        b.insertAdjacentHTML("afterbegin", lavis(teinteDiscrete(TEINTES_SOUS_EFFETS[nom] || "#6f6c66", "sous-" + nom), "sous-" + nom));
    });
    carte.querySelectorAll(".forge-compteur, .forge-compteur-duree").forEach((c, i) => {
        if (c.querySelector(":scope > .lavis")) return;
        c.insertAdjacentHTML("afterbegin", lavis(c.classList.contains("forge-compteur-duree") ? "bleu" : "beige", "compteur-" + (i % 4)));
    });
}
// Le sous-bandeau ne suit que la double page de la Forge ouverte et immobile.
function majSousMenuForge() {
    const g = G(), pf = g?.pageFlip?.();
    const i = forgeDansLeLivre && pf ? g.indexDe(pagesFiche["forge-g"]) : -1;
    const ici = pf?.getCurrentPageIndex();
    const ouverte = i >= 0 && (ici === i || ici === i + 1) && pf.getState() === "read" && !g.defileEnCours();
    window.SOUS_MENU?.afficher("forge", ouverte ? [{
        id: "fermer-forge", nom: "Refermer", icone: "refermer", aide: "Refermer la Forge",
        agir: () => agir({ dataset: { fa: "fermer-forge" } })
    }] : []);
}
function fermerForge(versCompetences) {
    if (!forgeDansLeLivre) return;
    forgeDansLeLivre = false;
    majSousMenuForge();
    document.body.classList.remove("forge-livre");
    document.getElementById("confirmer-dissolution")?.close("non");
    document.getElementById("forge-dissoudre")?.remove();
    fermerChoixForge();
    document.getElementById("forge-nom").placeholder = "Saisissez un nom...";
    [...ranges.keys()].filter(el => el.closest && el.closest(".page-forge")).reverse().forEach(remettre);
    preparerPagesForge();
    majPlus(true);
    if (versCompetences) aller(pagesFiche["comp-g"]);
}
// (v367) LE RESET DES CARACTÉRISTIQUES (onglet DEV) : Nico, « le bouton qui lance le
// reset de carac n'a pas l'air de marcher ». Il lisait le héros dans le champ caché de
// l'ancienne fiche — vide ou d'un autre héros tant que celle-ci se remplit (« Ouvrez
// d'abord la fiche d'un héros existant »). Dans le livre : le héros ouvert ; puis la
// fiche se redessine (le bouton « Répartir ses caractéristiques » à la place des caracs).
function brancherResetCaracs() {
    const avant = window.reinitialiserCaracsDev;
    if (typeof avant !== "function" || avant.__livre) return;
    const g = async function (...args) {
        const h = herosParId(heros);
        if (h && livreDisponible()) {
            const champ = document.getElementById("champ-id-personnage");
            if (champ) champ.value = h.idPersonnage;
            const nom = document.getElementById("champ-nom");
            if (nom) nom.value = nomHeros(h);
        }
        const r = await avant.apply(this, args);
        signatures.fiche = "";
        majPlus(true);
        return r;
    };
    g.__livre = true;
    window.reinitialiserCaracsDev = g;
}
// Les fonctions de la Forge, tant qu'elle est dans le livre.
function brancherForge() {
    if (brancherForge.fait) return;
    const fermer = window.fermerForgeCompetence, ajout = window.ouvrirMenuAjoutForge, rafraichir = window.rafraichirForge, armeMenu = window.ouvrirMenuArme;
    if (typeof fermer !== "function" || typeof ajout !== "function") return;
    brancherForge.fait = true;
    window.fermerForgeCompetence = function () {
        const r = fermer.apply(this, arguments);
        if (forgeDansLeLivre) fermerForge(true);
        return r;
    };
    window.ouvrirMenuAjoutForge = function () {
        // Dans le livre, rafraichirForge programme déjà le dessin du Codex.
        if (forgeDansLeLivre && !majCodex.encours) return;
        const r = ajout.apply(this, arguments);
        if (forgeDansLeLivre) { aquarellerCodex(); cacherModalesForge(); const m = document.getElementById("modale-menu-arme"); if (m && !window.forgeState.armePrincipale) m.style.display = "none"; }
        return r;
    };
    if (typeof rafraichir === "function") window.rafraichirForge = function () {
        if (forgeDansLeLivre) fermerChoixForge();
        try { return rafraichir.apply(this, arguments); }
        finally { if (forgeDansLeLivre) aquarellerForge(); if (forgeDansLeLivre && !majCodex.encours) setTimeout(() => { majCodex(); majDetailsForge(); }, 0); }
    };
    if (typeof armeMenu === "function") window.ouvrirMenuArme = function () {
        if (forgeDansLeLivre) { fermerChoixForge(); majCodex.choixOuvert = !majCodex.choixOuvert; majCodex(); const a = document.getElementById("forge-livre-armes"); if (a) { a.classList.remove("appelle"); void a.offsetWidth; a.classList.add("appelle"); } return; }
        return armeMenu.apply(this, arguments);
    };
}

// ---------------------------------------------------------------------
//  L'INVENTAIRE (double page 4)
// ---------------------------------------------------------------------
// v475 : une seule monnaie, la drachme.
function richesse(h) {
    return Math.max(0, parseInt(h.drachmes) || 0);
}
function htmlObjet(h, cle, titre, objet, actions) {
    const rempli = !!(objet && objet.nom);
    let alerte = "";
    if (rempli && objet.prerequis > 0 && typeof window.peutEquiper === "function" && cle !== "stock") {
        const t = window.peutEquiper(h.idPersonnage, objet);
        if (!t.possible) alerte = `⚠ ${window.texteCaracsObjet ? window.texteCaracsObjet(objet) : ""} ${objet.prerequis} requis (tu as ${t.valeur})`;
    }
    if (rempli && !alerte && cle !== "stock" && typeof window.raisonObjetInterditParBlessure === "function") {
        const cote = { armure: "armure", droite: "droite", gauche: "gauche" }[cle];
        const raison = cote ? window.raisonObjetInterditParBlessure(h, objet, cote) : null;
        if (raison) alerte = `⚠ Inutilisable — ${raison}`;
    }
    const etiquette = rempli && typeof window.etiquetteObjetHTML === "function" ? window.etiquetteObjetHTML(objet) : "";
    const icone = rempli && typeof window.iconeParEmplacement === "function" ? window.iconeParEmplacement(objet) : ({ armure: "🛡️", droite: "⚔️", gauche: "🗡️", stock: "🎒" }[cle]);
    return `<div class="encart-fiche encart-objet objet-${cle}${rempli ? "" : " vide"}">${cadre("objet-" + cle + "-" + h.idPersonnage)}
        <div class="titre-encart">${titre}</div>
        <div class="objet-corps">
          <div class="objet-image">${rempli && objet.image ? `<img src="${echapper(globalThis.IMAGES.url(objet.image))}" alt="" draggable="false">` : `<span class="objet-icone">${icone}</span>`}</div>
          <div class="objet-texte">
            <div class="objet-nom">${rempli ? echapper(objet.nom) : (cle === "stock" ? "Rien de rangé" : "Emplacement vide")}</div>
            ${etiquette ? `<div class="objet-rarete" style="color:${(window.COULEUR_RARETE || {})[objet.rarete] || "#5c3a21"}">${etiquette}</div>` : ""}
            ${rempli && objet.effetTexte ? `<div class="objet-effet">${echapper(objet.effetTexte)}</div>` : ""}
            ${alerte ? `<div class="objet-alerte">${echapper(alerte)}</div>` : ""}
          </div>
        </div>
        ${actions ? `<div class="objet-actions">${actions}</div>` : ""}
      </div>`;
}
const bouton = (fa, texte, extra) => `<button type="button" class="lien-fiche" data-action="fiches" data-fa="${fa}"${extra || ""}>${texte}</button>`;
function htmlInventaireGauche(h) {
    const r = richesse(h);
    const moi = !h.idJoueur || h.idJoueur === idJoueurCourant() || modeDev() || !!h.librePourTous;
    const champ = v => moi
        ? `<input type="number" class="saisie-pieces" min="0" step="1" inputmode="numeric" value="${v}" aria-label="Drachmes">`
        : `<b>${v}</b>`;
    return `<div class="contenu-page page-inventaire">
        <div class="entete-fiche"><span class="titre-page-fiche">Inventaire</span></div>
        <div class="encart-fiche encart-richesse">${cadre("richesse-" + h.idPersonnage)}
          <div class="titre-encart" ${aide("Richesse", "La drachme est la seule monnaie d'Ivalis.")}>Richesse</div>
          <div class="rangee-pieces">
            <label class="tas-pieces">${piece("laiton")}${champ(r)}<span>drachmes</span></label>
          </div>
        </div>
        ${htmlObjet(h, "armure", "Armure", h.equipArmure, moi && h.equipArmure ? bouton("lacher", "Lâcher", ` data-champ="Equip_Armure"`) : "")}
      </div>`;
}
function htmlInventaireDroite(h) {
    const moi = !h.idJoueur || h.idJoueur === idJoueurCourant() || modeDev() || !!h.librePourTous;
    const stock = h.equipStock || null;
    const mains = (cle, champ, objet) => {
        if (!moi || !objet) return "";
        const deux = objet.deuxMains && cle === "gauche";
        return (stock || deux ? "" : bouton("ranger", "Ranger", ` data-champ="${champ}"`)) + bouton("lacher", "Lâcher", ` data-champ="${champ}"`);
    };
    const actionsStock = moi && stock ? bouton("prendre", "Prendre en main") + bouton("lacher-stock", "Lâcher") : "";
    return `<div class="contenu-page page-inventaire droite">
        ${htmlObjet(h, "droite", "Main droite", h.equipMainDroite, mains("droite", "Equip_Main_Droite", h.equipMainDroite))}
        ${htmlObjet(h, "gauche", "Main gauche", h.equipMainGauche && h.equipMainGauche.deuxMains && h.equipMainDroite === h.equipMainGauche ? null : h.equipMainGauche, mains("gauche", "Equip_Main_Gauche", h.equipMainGauche))}
        ${htmlObjet(h, "stock", "Stockage", stock, actionsStock)}
        ${modeDev() ? `<button type="button" class="lien-dev" data-action="fiches" data-fa="dev">Dev</button>` : ""}
      </div>`;
}
async function ecrire(h, maj) {
    const enRam = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === h.idPersonnage);
    const enRam2 = (window.PERSOS_JOUEURS_PARTIE || []).find(p => p.idPersonnage === h.idPersonnage);
    try { await updateDoc(doc(db, "Personnages", h.idPersonnage), maj); }
    catch (e) { console.error("Le livre : l'inventaire", e); return false; }
    if (typeof window.appliquerEquipementEnRam === "function") window.appliquerEquipementEnRam(h.idPersonnage, maj);
    [enRam, enRam2].forEach(p => {
        if (!p) return;
        if ("Equip_Stock" in maj) p.equipStock = maj.Equip_Stock;
        if ("Drachmes" in maj) p.drachmes = maj.Drachmes;
    });
    if (typeof window.rafraichirCompetencesSiOuvertes === "function") window.rafraichirCompetencesSiOuvertes(h.idPersonnage);
    majPlus(true);
    return true;
}
// RANGER une arme tenue (et ses deux mains, si elle les prend) ; la PRENDRE
// en main depuis le stockage : la main droite d'abord, sinon la gauche.
async function rangerArme(champ) {
    const h = herosParId(heros);
    if (!h || h.equipStock) return;
    const objet = champ === "Equip_Main_Droite" ? h.equipMainDroite : h.equipMainGauche;
    if (!objet) return;
    son();
    const maj = { Equip_Stock: objet, [champ]: null };
    if (objet.deuxMains) {
        maj.Equip_Main_Droite = null; maj.Equip_Main_Gauche = null;
        // (v360) Le Berserker range l'une de ses DEUX armes à deux mains :
        // l'autre reprend ses deux mains.
        const autre = champ === "Equip_Main_Droite" ? h.equipMainGauche : h.equipMainDroite;
        if (autre && autre !== objet && autre.deuxMains && !(autre.uid && autre.uid === objet.uid)) {
            maj.Equip_Main_Droite = autre; maj.Equip_Main_Gauche = autre;
        }
    }
    await ecrire(h, maj);
}
async function prendreArme() {
    const h = herosParId(heros);
    const objet = h && h.equipStock;
    if (!objet) return;
    son();
    let maj = null;
    // (v360) Le Berserker de niveau 9 : une seconde arme à deux mains, dans la
    // main gauche, quand il en tient déjà une (et rien d'autre).
    const d = h.equipMainDroite, g = h.equipMainGauche;
    // (v475) Jamais deux boucliers, deux lances ni deux frondes en main.
    const doublon = typeof window.memeFamilleUnique === "function" ? [d, g].find(o => window.memeFamilleUnique(objet, o)) : null;
    if (doublon) { noter(pagesFiche["inv-d"], `${window.libelleFamilleUnique(window.familleUniqueEnMain(objet))} en main : range ou lâche d'abord ${doublon.nom}.`); return; }
    // (v476) La lance et les javelots : main droite seulement, et à côté d'eux
    // rien d'autre qu'un bouclier ou une bague (loot.js).
    const lance = typeof window.armeMainDroiteSeule === "function" ? window.armeMainDroiteSeule : () => false;
    const avecLance = typeof window.vaAvecUneLance === "function" ? window.vaAvecUneLance : () => true;
    if (lance(objet)) {
        if (d) { noter(pagesFiche["inv-d"], `${objet.nom} se tient en main droite : range ou lâche d'abord ${d.nom}.`); return; }
        if (g && !avecLance(g)) { noter(pagesFiche["inv-d"], `À côté de ${objet.nom}, la main gauche ne tient qu'un bouclier ou une bague : range ou lâche d'abord ${g.nom}.`); return; }
        maj = { Equip_Main_Droite: objet };
    } else if (!objet.deuxMains && lance(d) && !avecLance(objet)) {
        noter(pagesFiche["inv-d"], `À côté de ${d.nom}, la main gauche ne tient qu'un bouclier ou une bague.`); return;
    }
    const berserker = typeof window.atoutRace === "function" && !!(window.atoutRace(h) || {}).deuxArmesDeuxMains;
    if (maj) { /* la lance, déjà placée */ }
    else if (objet.deuxMains && berserker && d && d.deuxMains && (d === g || (d.uid && g && d.uid === g.uid))) {
        maj = { Equip_Main_Droite: d, Equip_Main_Gauche: objet };
    } else if (objet.deuxMains) {
        if (h.equipMainDroite || h.equipMainGauche) { noter(pagesFiche["inv-d"], "Il faut les deux mains libres pour cette arme."); return; }
        maj = { Equip_Main_Droite: objet, Equip_Main_Gauche: objet };
    } else if (!h.equipMainDroite) maj = { Equip_Main_Droite: objet };
    else if (!h.equipMainGauche) maj = { Equip_Main_Gauche: objet };
    else { noter(pagesFiche["inv-d"], "Les deux mains sont prises : range ou lâche d'abord une arme."); return; }
    if (typeof window.peutEquiper === "function") {
        const t = window.peutEquiper(h.idPersonnage, objet);
        if (!t.possible) noter(pagesFiche["inv-d"], `Trop lourde pour l'instant : ${objet.prerequis} requis (tu as ${t.valeur}). Tenue quand même, elle ne donnera rien.`);
    }
    maj.Equip_Stock = null;
    await ecrire(h, maj);
}
async function changerPieces(valeur) {
    const h = herosParId(heros);
    if (!h) return;
    let v = parseInt(valeur);
    if (isNaN(v) || v < 0) v = 0;
    son();
    await ecrire(h, { Drachmes: v });
}

// ---------------------------------------------------------------------
//  LE PANNEAU DEV (double page à part)
// ---------------------------------------------------------------------
let devDansLeLivre = false;
function rangerDev() {
    const onglet = document.getElementById("onglet-dev");
    const g = pagesFiche["dev-g"], d = pagesFiche["dev-d"];
    if (!onglet || !g || !d) return;
    if (!g.querySelector(".contenu-dev")) {
        g.innerHTML = `<div class="contenu-page page-dev defile-fiche"><div class="entete-fiche"><span class="titre-page-fiche">Dev</span>
            <button type="button" class="lien-fiche" data-action="fiches" data-fa="retour-inventaire">← Inventaire</button></div><div class="contenu-dev" id="dev-livre-gauche"></div></div>`;
        d.innerHTML = `<div class="contenu-page page-dev defile-fiche"><div class="contenu-dev" id="dev-livre-droite"></div></div>`;
    }
    if (devDansLeLivre) return;
    const blocs = [...onglet.children];
    const moitie = Math.ceil(blocs.length / 2);
    blocs.forEach((el, i) => ranger(el, (i < moitie ? g : d).querySelector(i < moitie ? "#dev-livre-gauche" : "#dev-livre-droite")));
    devDansLeLivre = true;
}
function remettreDev() {
    if (!devDansLeLivre) return;
    [...ranges.keys()].filter(el => el.closest && el.closest(".page-dev")).forEach(remettre);
    devDansLeLivre = false;
}

// ---------------------------------------------------------------------
//  OUVRIR UN HÉROS
// ---------------------------------------------------------------------
let ouvrirAncienne = null;
const fenetreAncienne = () => document.getElementById("fenetre-fiche-perso");
// La fiche d'un héros va dans le livre quand le livre est là (en partie,
// hors combat).
function livreDisponible() {
    const g = G();
    if (!g || !g.enPartie() || !g.pageFlip()) return false;
    const ecran = g.ecran();
    if (!ecran || ecran.style.display === "none") return false;
    const combat = document.getElementById("fenetre-combat");
    if (combat && combat.style.display === "block") return false;
    return true;
}
// Les fenêtres de l'ancienne fiche dont le livre se sert : hors de la fiche cachée.
function sortirLesModales() {
    ["voile-suppression-perso", "modale-creation-caracs"].forEach(id => {
        const el = document.getElementById(id);
        if (el && el.parentNode !== document.body) { ranger(el, document.body); el.classList.add("hors-fiche"); }
    });
}
function rentrerLesModales() {
    ["voile-suppression-perso", "modale-creation-caracs"].forEach(id => {
        const el = document.getElementById(id);
        if (el && el.classList.contains("hors-fiche")) { el.classList.remove("hors-fiche"); remettre(el); }
    });
}
const PAGE_ONGLET = { "onglet-talents": "tal-g", "onglet-inventaire": "inv-g", "onglet-competences": "comp-g", "onglet-dev": "dev-g", "onglet-stats": "fiche-g" };
function ouvrirHeros(id, onglet, sansAller) {
    const h = herosParId(id);
    if (!h) return false;
    creerPagesFiche();
    if (heros !== id) { carteOuverte = null; if (forgeDansLeLivre) fermerForge(false); }
    heros = id;
    // L'ancienne fiche, cachée, se remplit : le deck, les compétences, l'inventaire et l'onglet DEV en dépendent.
    const f = fenetreAncienne();
    if (f) f.classList.add("dans-le-livre");
    sortirLesModales();
    if (typeof ouvrirAncienne === "function") {
        try { const p = ouvrirAncienne(h.idPersonnage, h.prenom, h.nom, h.couleur); if (p && p.then) p.then(() => majPlus(true)).catch(() => {}); }
        catch (e) { console.error("Le livre : la fiche cachée", e); }
    }
    if (modeDev()) rangerDev();
    signatures.fiche = "";
    majPlus(true);
    if (!sansAller) {
        const cle = PAGE_ONGLET[onglet] || "fiche-g";
        aller(pagesFiche[cle === "dev-g" && !modeDev() ? "fiche-g" : cle]);
    }
    return true;
}
function brancherFicheAncienne() {
    if (ouvrirAncienne || typeof window.ouvrirFichePerso !== "function") return;
    ouvrirAncienne = window.ouvrirFichePerso;
    window.ouvrirFichePerso = function (idPersonnage, prenom, nom, couleur, onglet) {
        if (livreDisponible() && herosParId(idPersonnage)) { son(); ouvrirHeros(idPersonnage, onglet); return Promise.resolve(); }
        const f = fenetreAncienne();
        if (f) f.classList.remove("dans-le-livre");
        remettreDev();
        rentrerLesModales();
        return ouvrirAncienne.apply(this, arguments);
    };
}

// ---------------------------------------------------------------------
//  LA MISE À JOUR (le livre suit les héros)
// ---------------------------------------------------------------------
function signatureFiche(h) {
    if (!h) return "";
    return JSON.stringify([h, caracsDe(h.idPersonnage), (window.CACHE_COMPETENCES_GLOBAL || {})[h.idPersonnage] || null,
        deckDe(h), carteOuverte, modeDev(), typeof window.talentsDuPerso === "function" ? window.talentsDuPerso(h) : null, (window.JETS_DEMANDES || []).length, !!joueurs, !!(window.RACES_MONDE || []).length,
        window.LIENS_FORTS ? window.LIENS_FORTS.deLui(h.idPersonnage).map(x => [x.id, x.sien && x.sien.fort, x.envers && x.envers.fort]) : null]);
}
function majPlus(force) {
    const g = G();
    if (!g || !g.enPartie || !g.enPartie()) return;
    brancherFicheAncienne();
    brancherForge();
    brancherResetCaracs();
    creerPagesFiche();
    if (!heros || !herosParId(heros)) {
        const h = herosParId(herosPrincipalDe(idJoueurCourant())) || tousLesHeros()[0];
        if (h) { heros = h.idPersonnage; signatures.fiche = ""; }
    }
    if (modeDev() && !devDansLeLivre) rangerDev();
    if (!modeDev() && devDansLeLivre) remettreDev();
    poserLesPages();
    const h = herosParId(heros);
    const sig = signatureFiche(h);
    if (!h) {
        ["fiche-g", "fiche-d", "tal-g", "tal-d", "tal2-g", "tal2-d", "comp-g", "comp-d", "inv-g", "inv-d"].forEach(c => { if (pagesFiche[c]) pagesFiche[c].innerHTML = `<div class="contenu-page"><p class="fiche-attente">Aucun aventurier.</p></div>`; });
        preparerPagesForge();
        return;
    }
    if (sig === signatures.fiche && !force) return;
    signatures.fiche = sig;
    rendre(h);
}
function rendre(h) {
    // Ce qu'on était en train de saisir n'est pas effacé sous les doigts.
    const actif = document.activeElement;
    const saisie = !!(actif && actif.classList && actif.classList.contains("saisie-pieces"));
    pagesFiche["fiche-g"].innerHTML = htmlAvatar(h);
    pagesFiche["fiche-d"].innerHTML = htmlFicheDroite(h);
    poserParcheminRecrue(h);   // (v522) la feuille de la recrue ; (v529) à cheval sur les deux pages
    Object.keys(LIGNES_PAR_PAGE).forEach(c => { pagesFiche[c].innerHTML = htmlTalentsPage(h, c); });
    pagesFiche["comp-g"].innerHTML = htmlCompetencesGauche(h);
    const avant = pagesFiche["comp-d"].querySelector(".carte-encre");
    const memeCarte = avant && avant.dataset.carte === carteOuverte;
    pagesFiche["comp-d"].innerHTML = htmlCompetencesDroite(h);
    if (memeCarte) { const c = pagesFiche["comp-d"].querySelector(".carte-encre"); if (c) c.classList.add("deja-ecrite"); }
    pagesFiche["inv-g"].innerHTML = htmlInventaireGauche(h);
    pagesFiche["inv-d"].innerHTML = htmlInventaireDroite(h);
    preparerPagesForge();
    if (saisie) { const el = pagesFiche["inv-g"].querySelector(".saisie-pieces"); if (el) el.focus(); }
    requestAnimationFrame(() => ajusterNom(document.getElementById("fiche-nom-heros")));
    const img = pagesFiche["fiche-g"].querySelector(".avatar-heros");
    if (img) img.addEventListener("error", () => img.classList.add("absente"), { once: true });
}
window.addEventListener("resize", () => setTimeout(() => ajusterNom(document.getElementById("fiche-nom-heros")), 300));

// ---------------------------------------------------------------------
//  LES GESTES
// ---------------------------------------------------------------------
function noter(pageEl, texte) {
    if (!pageEl) return;
    let n = pageEl.querySelector(".note-fiche");
    if (!n) { n = document.createElement("p"); n.className = "note-fiche"; (pageEl.querySelector(".contenu-page") || pageEl).appendChild(n); }
    n.textContent = texte;
    n.classList.remove("visible"); void n.offsetWidth; n.classList.add("visible");
    clearTimeout(n.minuteur);
    n.minuteur = setTimeout(() => n.classList.remove("visible"), 3200);
}
let dernierAppuiLong = 0;
function agir(cible) {
    if (Date.now() - dernierAppuiLong < 700) return;          // un appui long montrait une note
    const fa = cible.dataset.fa, h = herosParId(heros);
    if (fa === "heros") { son(); ouvrirHeros(cible.dataset.id); return; }
    if (fa === "actif") { definirHerosPrincipal(cible.dataset.id); return; }
    // (v479) « Sa fiche » : celle du héros choisi dans le menu « Mon héros principal ».
    if (fa === "fiche-principal") { son(); const l = document.getElementById("liste-heros-principal"); ouvrirHeros((l && l.value) || herosPrincipalDe(idJoueurCourant())); return; }
    // (v319) La création se fait dans le livre (grimoire_creation.js) ; l'ancienne fenêtre en secours.
    if (fa === "creer") { son(); if (window.GRIMOIRE_CREATION && window.GRIMOIRE_CREATION.commencer()) return; if (typeof window.ouvrirCreationHero === "function") window.ouvrirCreationHero(); return; }
    if (!h) return;
    // (v497) Les liens chers : défaire (v504 : plus de déclaration depuis la fiche).
    if (fa === "defaire-lien" && window.LIENS_FORTS) {
        son();
        if (typeof window.confirm === "function" && !window.confirm("Défaire ce lien ?")) return;
        Promise.resolve(window.LIENS_FORTS.defaire(h.idPersonnage, cible.dataset.id)).then(() => majPlus(true));
        return;
    }
    if (fa === "carte") {
        const id = cible.dataset.id;
        if (carteOuverte === id && !cible.classList.contains("verrouillee") && !(window.TECHNIQUES_CLASSE || {})[id]) { basculerMemoire(id); return; }
        son();
        carteOuverte = id;
        pagesFiche["comp-g"].querySelectorAll(".banniere-livre").forEach(b => b.classList.toggle("ouverte", b.dataset.id === id));
        pagesFiche["comp-d"].innerHTML = htmlCompetencesDroite(h);
        signatures.fiche = signatureFiche(h);
        return;
    }
    if (fa === "memoriser") { basculerMemoire(cible.dataset.id); return; }
    if (fa === "effacer") { if (typeof window.supprimerCompetencePerso === "function") { window.ID_PERSONNAGE_DECK = h.idPersonnage; window.supprimerCompetencePerso(cible.dataset.id).then(() => majPlus(true)); } return; }
    if (fa === "forger") { son(); ouvrirForge(); return; }
    if (fa === "fermer-forge") { son(); if (typeof window.fermerForgeCompetence === "function") window.fermerForgeCompetence(); else fermerForge(true); return; }
    if (fa === "options-forge") { son(); ouvrirChoixForge(cible); return; }
    if (fa === "fermer-choix") { son(); fermerChoixForge(); return; }
    if (fa === "detail-effet") { son(); basculerDetailForge(cible); return; }
    if (fa === "guide-effets" || fa === "guide-personnalisation") {
        son(); afficherGuide(cible.getAttribute("aria-expanded") === "true" ? false : fa); return;
    }
    if (fa === "grimoire") { son(); afficherGuide(false); transitionForge(() => window.ouvrirGrimoireForge()); return; }
    if (fa === "dissoudre") { son(); confirmerDissolution(); return; }
    if (fa === "arme") {
        son();
        const choisie = window.forgeState && window.forgeState.armePrincipale;
        // (v367) L'arme déjà choisie, touchée : le choix se rouvre (rien ne change encore).
        if (choisie && cible.dataset.arme === choisie && !majCodex.choixOuvert) { majCodex.choixOuvert = true; majCodex(); return; }
        majCodex.choixOuvert = false;
        const choisir = () => window.selectionnerArme(cible.dataset.arme);
        if (choisie) choisir(); else transitionForge(choisir);
        return;
    }
    // Les talents ont leur double page (v315) ; un talent qu'on peut prendre
    // ouvre la même demande que l'ancienne fenêtre (talents_ui.js).
    if (fa === "talents") { son(); aller(pagesFiche["tal-g"]); return; }
    if (fa === "talent") {
        const id = cible.dataset.id;
        if (!cible.classList.contains("prenable") || typeof window.demanderTalent !== "function") return;
        window.TALENTS_FICHE = h;
        window.demanderTalent(id);
        return;
    }
    if (fa === "retour-fiche") { son(); aller(pagesFiche["fiche-g"]); return; }
    // Le premier choix de classe fait partie de l’installation de la recrue.
    if (fa === "classe-recrue") {
        if (!h?.librePourTous || classeDe(h) || !caracsDe(h.idPersonnage)) return;
        son();
        if (window.GRIMOIRE_CREATION && window.GRIMOIRE_CREATION.commencer({ pourPnj: { id: h.idPersonnage, nom: nomHeros(h), race: h.race || "Humain", genre: h.genre || null, retour: "fiche" } })) return;
        return;
    }
    if (fa === "repartir") {
        son();
        const champ = document.getElementById("champ-id-personnage");
        if (champ) champ.value = h.idPersonnage;
        sortirLesModales();
        if (typeof window.ouvrirModaleCreationCaracs === "function") window.ouvrirModaleCreationCaracs();
        return;
    }
    if (fa === "jet") {
        if (typeof window.lancerJetDeCaracteristique === "function") {
            const carac = cible.dataset.carac;
            window.lancerJetDeCaracteristique(carac, cible.dataset.nom, +cible.dataset.val, +cible.dataset.mod);
        }
        return;
    }
    if (fa === "lacher") { if (typeof window.lacherObjet === "function") window.lacherObjet(h.idPersonnage, cible.dataset.champ).then(() => majPlus(true)); return; }
    if (fa === "ranger") { rangerArme(cible.dataset.champ); return; }
    if (fa === "prendre") { prendreArme(); return; }
    if (fa === "lacher-stock") {
        son();
        const img = h.equipStock && h.equipStock.image;
        ecrire(h, { Equip_Stock: null }).then(ok => { if (ok && img && typeof window.oublierImages === "function") window.oublierImages([img], "objet lâché"); });
        return;
    }
    if (fa === "dev") { son(); poserLesPages(); rangerDev(); aller(pagesFiche["dev-g"]); return; }
    if (fa === "retour-inventaire") { son(); aller(pagesFiche["inv-g"]); return; }
}
async function basculerMemoire(id) {
    const h = herosParId(heros);
    if (!h || typeof window.basculerSelectionCarte !== "function") return;
    son();
    // L'ancienne fiche cachée tient le deck de ce héros (ouvrirHeros) ; sa bannière doit exister.
    if (window.ID_PERSONNAGE_DECK !== h.idPersonnage || !document.getElementById("ui-carte-" + id)) {
        if (typeof window.chargerOngletCompetences === "function") {
            await window.chargerOngletCompetences(h.idPersonnage, typeof window.competencesMaxCombattant === "function" ? window.competencesMaxCombattant(h) : 6);
        }
    }
    await window.basculerSelectionCarte(id);
    const p = (window.PERSOS_PARTIE || []).find(x => x.idPersonnage === h.idPersonnage);
    const q = (window.PERSOS_JOUEURS_PARTIE || []).find(x => x.idPersonnage === h.idPersonnage);
    [p, q].forEach(x => { if (x) x.deckEquipe = (window.CARTES_SELECTIONNEES || []).slice(); });
    majPlus(true);
}

// L'APPUI LONG : une note à l'encre, posée près du doigt, le temps de la lire.
let bulle = null, minuteurAppui = null, minuteurBulle = null;
function montrerAide(el, survol) {
    let d = null;
    try { d = JSON.parse(el.dataset.aide); } catch (e) { return; }
    if (!d) return;
    const g = G(), ecran = g && g.ecran();
    if (!ecran) return;
    if (!bulle) { bulle = document.createElement("div"); bulle.className = "bulle-aide-fiche"; bulle.setAttribute("role", "tooltip"); }
    if (bulle.parentNode !== ecran) ecran.appendChild(bulle);
    bulle.innerHTML = `${d.t ? `<b>${echapper(d.t)}</b>` : ""}${String(d.x || "").split("\n").filter(Boolean).map(l => `<p>${echapper(l)}</p>`).join("")}`;
    const r = el.getBoundingClientRect(), re = ecran.getBoundingClientRect();
    bulle.classList.add("visible");
    const bw = Math.min(bulle.offsetWidth || 280, re.width - 16), bh = bulle.offsetHeight || 80;
    let x = r.left + r.width / 2 - bw / 2 - re.left, y = r.top - bh - 10 - re.top;
    if (y < 8) y = r.bottom + 10 - re.top;
    x = Math.max(8, Math.min(re.width - bw - 8, x));
    bulle.style.left = x + "px"; bulle.style.top = Math.max(8, y) + "px";
    // (Un survol de la souris n'est pas un appui long : le clic qui suit compte.)
    if (!survol) dernierAppuiLong = Date.now();
    clearTimeout(minuteurBulle);
}
function cacherAide(delai) {
    clearTimeout(minuteurBulle);
    minuteurBulle = setTimeout(() => { if (bulle) bulle.classList.remove("visible"); }, delai || 0);
}
function brancherGestes() {
    const g = G(), ecran = g && g.ecran();
    if (!ecran || brancherGestes.fait) return;
    brancherGestes.fait = true;
    ecran.addEventListener("pointerdown", (ev) => {
        const el = ev.target && ev.target.closest && ev.target.closest("[data-aide]");
        cacherAide(0);
        clearTimeout(minuteurAppui);
        if (!el || !ecran.contains(el)) return;
        const x0 = ev.clientX, y0 = ev.clientY;
        minuteurAppui = setTimeout(() => montrerAide(el), 420);
        const bouge = (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) { clearTimeout(minuteurAppui); fin(); } };
        const fin = () => { ecran.removeEventListener("pointermove", bouge); };
        ecran.addEventListener("pointermove", bouge);
    }, true);
    // (v365, Nico : « sur PC, au passage de la souris sur les éléments de la
    // feuille perso, on n'a pas de bulle qui s'ouvre avec le descriptif ») : la
    // souris qui s'attarde sur un élément ouvre sa note ; elle part avec la souris.
    let minuteurSurvol = null, survole = null;
    ecran.addEventListener("pointerover", (ev) => {
        if (ev.pointerType !== "mouse") return;
        const el = ev.target && ev.target.closest && ev.target.closest("[data-aide]");
        if (!el || el === survole || !ecran.contains(el)) return;
        survole = el;
        clearTimeout(minuteurSurvol);
        minuteurSurvol = setTimeout(() => { if (survole === el) montrerAide(el, true); }, 300);
    });
    ecran.addEventListener("pointerout", (ev) => {
        if (ev.pointerType !== "mouse" || !survole) return;
        const vers = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest("[data-aide]") : null;
        if (vers === survole) return;
        survole = null;
        clearTimeout(minuteurSurvol);
        cacherAide(0);
    });
    const lacher = () => { clearTimeout(minuteurAppui); if (bulle && bulle.classList.contains("visible")) cacherAide(2600); };
    ecran.addEventListener("pointerup", lacher, true);
    ecran.addEventListener("pointercancel", lacher, true);
    ecran.addEventListener("contextmenu", (ev) => { if (ev.target && ev.target.closest && ev.target.closest(".page-fiches")) ev.preventDefault(); });
    ecran.addEventListener("change", (ev) => {
        const t = ev.target;
        if (t && t.classList && t.classList.contains("saisie-pieces")) changerPieces(t.value);
    });
    ecran.addEventListener("keydown", (ev) => {
        const t = ev.target;
        if (t && t.classList && t.classList.contains("saisie-pieces") && ev.key === "Enter") t.blur();
    });
}

// ---------------------------------------------------------------------
//  LA VEILLE
// ---------------------------------------------------------------------
function veiller() {
    try {
        const g = G();
        if (g && g.enPartie && g.enPartie()) {
            brancherGestes();
            if (!joueurs) chargerJoueurs();
            if (!(window.RACES_MONDE || []).length && typeof window.chargerRacesDuMonde === "function" && !veiller.races) {
                veiller.races = true; window.chargerRacesDuMonde();
            }
            if (typeof window.chargerClasses === "function" && !window.CLASSES_CACHE && !veiller.classes) { veiller.classes = true; window.chargerClasses(); }
            // Pas pendant qu'une page tourne : le livre relit ses pages à la fin.
            const pf = g.pageFlip();
            if (!pf || (pf.getState() === "read" && !g.defileEnCours())) majPlus();
            majSousMenuForge();
        } else if (heros) {
            // Hors partie : on oublie les héros de la partie quittée.
            if (forgeDansLeLivre) fermerForge(false);
            majSousMenuForge();
            remettreDev();
            rentrerLesModales();
            const f = fenetreAncienne();
            if (f) f.classList.remove("dans-le-livre");
            heros = null; carteOuverte = null; signatures = {}; joueurs = null;
        }
    } catch (e) { console.error("Le livre : les aventuriers", e); }
    setTimeout(veiller, 900);
}
setTimeout(veiller, 300);

window.GRIMOIRE_FICHES = { htmlFicheDroite, typesDeCompetence, aquarelleBanniere, teintesCaracs: TEINTES_CARACS, corpsDeCarte,   // (v508) le combat dessine ses bannières et son post-it comme la fiche
    agir, transitionForge,
    ouvrir: (id, onglet) => ouvrirHeros(id, onglet),
    // (v479) Plus de pages de clans : la page du Groupe, où est le menu « Mon héros principal ».
    allerAuxAventuriers: () => {
        majPlus(true);
        if (window.GRIMOIRE_GROUPE && typeof window.GRIMOIRE_GROUPE.ouvrir === "function") window.GRIMOIRE_GROUPE.ouvrir();
    },
    htmlChoixHeros, signatureChoixHeros, herosPrincipalDe, definirHerosPrincipal,
    jouer: choisirHerosActif,   // (v490) jouer un personnage du camp sans en faire son héros principal (expedition.js)
    herosAffiche: () => heros,
    // (v541) La Forge du Grimoire des techniques s'ouvre en fenêtre : celle du livre se range d'abord.
    rangerLaForge: () => { if (forgeDansLeLivre) fermerForge(false); },
    pages: () => ({ ...pagesFiche }),
    majPlus: () => majPlus(true),
    // pour les bancs : les dessins ; (v319) pour la création : le lavis, le cadre, la pose des pages
    dessins: { jaugeCrayon, dessinBanniere, piece, lavis, cadre },
    FLECHE_DEFILE,
    poser: () => { majPlus(true); poserLesPages(); },
    aller: (el) => aller(el),
    herosParId
};
