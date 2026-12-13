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
//      competences.js), qui l'inscrit ici ; chaque technique se copie, se retouche ou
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

const TRI_INITIAL = "arme";
const etat = { mode: "atelier", onglet: "joueurs", techniques: null, erreur: "", filtres: new Set(), bornes: {}, tri: TRI_INITIAL, confirmer: null };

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
// Seul un nombre romain entier, isolé à la fin du nom, indique un niveau.
// NFKC accepte aussi les chiffres typographiques (Ⅳ, Ⅷ…) et les espaces insécables.
const NIVEAUX = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "XIX"];
function niveauDe(nom) {
    const suffixe = String(nom || "").normalize("NFKC").trim().match(/(?:^|[\s(\[–—-])([IVXLCDM]+)[)\]]?$/i);
    const n = suffixe?.[1].toUpperCase();
    return n && /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(n) ? n : "sans";
}
const MAGIES = [
    ["arme:Magie", "Tous"], ["element:Feu", "Feu"], ["element:Glace", "Glace"],
    ["element:Foudre", "Électrique"], ["element:Arcane", "Arcane"],
    ["magie:distorsion", "Distorsion mentale"], ["magie:soin", "Soin"]
];
function etiquettesDe(t) {
    const tags = new Set([`arme:${t.Arme || ""}`, `niveau:${niveauDe(t.Nom)}`]);
    for (const e of elementsDe(t)) tags.add(`element:${e.id}`);
    for (const n of effetsDe(t)) {
        if (window.estDistorsionMentale?.(n)) tags.add("magie:distorsion");
        else if (window.outilsForge?.estUnSoinDeBase(n)) tags.add("magie:soin");
        else if (!/^attaque(?:\s|$)/i.test(n) && !window.outilsForge?.estUneAttaqueDeBase(n)) tags.add(`effet:${n}`);
    }
    return tags;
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

const PLAGES = [["fatigue", "Fatigue"], ["degats", "Dégâts"], ["soins", "Soins"]];

const TRIS = [
    ["arme", "Par arme et éléments"],
    ["defaut", "Effets seuls en tête · fatigue ↑"],
    ["fatigue", "Fatigue ↑"],
    ["degats", "Dégâts ↑"],
    ["soins", "Soins ↑"],
    ["puissance", "Dégâts et soins cumulés ↑"]
];

function effacerFiltres() {
    etat.filtres.clear();
    etat.bornes = {};
}

// Valeurs de la carte, avant surpuissance et équipement. Deux attaques élémentaires
// s'additionnent. Un bouclier, une durée ou un pourcentage ne sont pas des PV.
function valeursDeBase(t, cout) {
    const fatigue = Number(String(cout.fatigue).replace(",", "."));
    const valeurs = { fatigue: Number.isFinite(fatigue) ? fatigue : undefined };
    const outils = window.outilsForge;
    for (const action of t.Composants?.actions || []) {
        const effet = window.EFFETS_BDD_CACHE?.[action.baseEffetId];
        if (!effet || !outils || /bouclier|purification/i.test(effet.Nom)) continue;
        let cle;
        if (outils.estUnSoinDeBase(effet.Nom)) cle = "soins";
        else if (outils.estUneAttaqueDeBase(effet.Nom) || /attaque/i.test(effet.Nom)) cle = "degats";
        else continue;
        const montant = outils.parseFrenchFloat(effet.Valeur) * (action.count || 1);
        if (montant > 0) valeurs[cle] = Math.round(((valeurs[cle] || 0) + montant) * 100) / 100;
    }
    return valeurs;
}

function htmlPlages() {
    return PLAGES.map(([cle, titre]) => {
        const champ = (borne, label) => {
            const id = cle + borne;
            return `<input type="text" inputmode="decimal" autocomplete="off" data-borne="${id}" placeholder="${borne}"
                aria-label="${titre} · ${label}" value="${echapper(etat.bornes[id])}">`;
        };
        return `<div class="gt-plage" role="group" aria-label="${titre}"><span class="gt-filtres-titre">${titre}</span>
            ${champ("Min", "minimum")}<span>à</span>${champ("Max", "maximum")}</div>`;
    }).join("");
}

function htmlFiltres(liste) {
    const presentes = new Set();
    liste.forEach(({ etiquettes }) => etiquettes.forEach(e => presentes.add(e)));
    // Un filtre coché reste visible, même s'il ne correspond plus à rien.
    etat.filtres.forEach(f => presentes.add(f));
    const puce = (cle, texte) => `<button type="button" class="gt-filtre${etat.filtres.has(cle) ? " actif" : ""}" data-gt="filtre"${cle === "niveau:sans" ? ' aria-label="Sans niveau" title="Sans niveau"' : ""} data-cle="${echapper(cle)}" aria-pressed="${etat.filtres.has(cle)}">${echapper(texte)}</button>`;
    const groupe = (titre, puces) => puces.length ? `<div class="gt-filtres-groupe"><span class="gt-filtres-titre">${titre}</span>${puces.join("")}</div>` : "";
    const armes = ARMES.filter(([v]) => !ARMES_TOUJOURS.includes(v)).map(([v, t]) => puce(`arme:${v}`, t));
    const magies = MAGIES.map(([cle, titre]) => puce(cle, titre));
    const effets = [...presentes].filter(c => c.startsWith("effet:")).sort((a, b) => a.localeCompare(b, "fr"))
        .map(c => puce(c, c.slice(6)));
    const niveaux = NIVEAUX.map(n => puce("niveau:" + n, n)).join("");
    const sans = puce("niveau:sans", "⊘");
    const tout = groupe("Arme", armes) + groupe("Magie", magies) + groupe("Effet", effets);
    return `<div class="gt-filtres"><div class="gt-plages">${htmlPlages()}
        <div class="gt-niveaux" role="group" aria-label="Niveau de compétence">
            <span class="gt-filtres-titre">Niveau de compétence :</span>${niveaux}${sans}
        </div></div>${tout}
        <button type="button" class="gt-lien" data-gt="effacer-filtres" hidden>Effacer les filtres</button></div>`;
}

// (v542) Le dessin de la zone d'une action, sous ses effets, légendé du nom de l'action.
// (v543) Nico : « le dessin des zones n'affiche que les zones effectives, comme dans l'aperçu d'une
// compétence de la forge » : le même dessin que cet aperçu (dessinZoneCarte, combat.js, à l'encre comme
// corpsDeCarte, grimoire_fiches.js) — les cases prises, et le lanceur en gris au centre, sauf à distance
// (Distance sur l'action, ou arme à distance).
function htmlZone(t, a) {
    if (!(a.zoneHexes || []).length || typeof window.dessinZoneCarte !== "function") return "";
    const aDistance = t.Arme === "Arme légère Distance"
        || [a.baseEffetId, ...Object.keys(a.mods || {})].some(id => nomEffet(id) === "Distance");
    const dessin = window.dessinZoneCarte({ Composants: { actions: [{ zoneHexes: a.zoneHexes }] },
                                            Effets_Compiles: aDistance ? [{ nom: "Distance" }] : [] }, "#7a5634", 18);
    if (!dessin) return "";
    const nom = nomEffet(a.baseEffetId);
    return `<figure class="gt-zone" title="Zone${nom ? ` : ${echapper(nom)}` : ""}">${dessin}${nom ? `<figcaption>${echapper(nom)}</figcaption>` : ""}</figure>`;
}

// (v559) Nico : « dans grimoire pour la portée d'une technique, faire comme pour les techniques qu'on crée
// normalement dans le menu personnage. Mettre simplement pour les attaques à distance entre parenthèse (portée de
// l'arme) ». Comme la carte du menu personnage (lignesEffets, grimoire_fiches.js) : une technique d'arme à distance a
// toujours sa ligne Distance (ajoutée en tête s'il n'y en a pas) ; sans héros ni arme tenue, sa portée s'écrit
// « (portée de l'arme) », plus la Distance posée à la Forge (« Portée de l'arme + 2 hexagones » → « +2 hexagones (portée de l'arme) »).
const PORTEE_ARME = "(portée de l'arme)";
const texteDistanceArme = (desc) => {
    const reste = String(desc || "").replace(/^\s*Portée de l'arme\s*\+\s*/i, "+").trim();
    return reste && reste !== "+" ? `${reste} ${PORTEE_ARME}` : PORTEE_ARME;
};
function htmlTechnique({ t, cout, valeurs }) {
    const arme = etat.tri === "arme" || !t.Arme ? "" : `<span class="gt-arme">${echapper(t.Arme)}</span>`;
    const puissance = PLAGES.slice(1).map(([cle, titre]) =>
        valeurs[cle] ? `<span title="${titre} de base">${titre} ${valeurs[cle].toLocaleString("fr-FR")}</span>` : "").join("");
    const aDistance = String(t.Arme || "").includes("Distance");
    const ligne = (e, desc) => `<li${e && e.isMod ? ` class="gt-sous-effet"` : ""}><b>${echapper(e && e.nom)}</b> — ${echapper(desc)}</li>`;
    let effets = (t.Effets_Compiles || []).map(e => ligne(e, aDistance && e && e.nom === "Distance" ? texteDistanceArme(texteSeul(e.desc)) : texteSeul(e && e.desc))).join("");
    if (aDistance && !(t.Effets_Compiles || []).some(e => e && e.nom === "Distance")) effets = ligne({ nom: "Distance" }, PORTEE_ARME) + effets;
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
            : `<button type="button" class="btn-parametres" data-gt="modifier" data-id="${echapper(t.id)}">Modifier</button>
               <button type="button" class="btn-parametres" data-gt="copier" data-id="${echapper(t.id)}" title="Créer une technique à partir de celle-ci">Copier</button>
               <button type="button" class="gt-lien gt-rouge" data-gt="effacer" data-id="${echapper(t.id)}">Effacer</button>`;
    }
    return `<article class="gt-technique" data-id="${echapper(t.id)}">
        <div class="gt-technique-entete"><span class="gt-technique-nom">${echapper(t.Nom || "Sans nom")}</span>${els}${arme}
          <span class="gt-couts">${puissance}<span title="Fatigue">⚡ ${echapper(cout.fatigue ?? "?")}</span><span title="Initiative">⏱ ${echapper(cout.initiative ?? "?")}</span></span></div>
        ${effets ? `<ul class="gt-effets">${effets}</ul>` : ""}
        ${zones ? `<div class="gt-zones">${zones}</div>` : ""}
        <div class="gt-gestes">${gestes}</div>
      </article>`;
}

const parNom = (a, b) => String(a.t.Nom || "").localeCompare(String(b.t.Nom || ""), "fr");
const parFatigue = (a, b) => (a.valeurs.fatigue ?? Infinity) - (b.valeurs.fatigue ?? Infinity) || parNom(a, b);

function htmlListe(liste) {
    if (etat.tri === "arme") return htmlParArme(liste);
    const section = (titre, cartes) => cartes.length
        ? `<section class="gt-section"><h4>${titre} <span class="gt-compte">${cartes.length}</span></h4>${cartes.map(htmlTechnique).join("")}</section>` : "";
    if (etat.tri === "defaut") {
        const effets = [], autres = [];
        for (const carte of liste) {
            if (carte.valeurs.degats || carte.valeurs.soins) autres.push(carte);
            else effets.push(carte);
        }
        return section("Effets seuls", effets.sort(parFatigue)) + section("Dégâts et soins", autres.sort(parFatigue));
    }
    // Un tri ne retire aucune carte. Celles qui n'ont pas la valeur demandée viennent en dernier.
    const montant = ({ valeurs }) => etat.tri === "puissance"
        ? ((valeurs.degats || 0) + (valeurs.soins || 0) || Infinity)
        : valeurs[etat.tri] ?? Infinity;
    liste.sort((a, b) => montant(a) - montant(b) || parFatigue(a, b));
    return section("Toutes les techniques", liste);
}

// Classement historique par arme, puis par type de magie.
function htmlParArme(liste) {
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

// Seuls le compteur et les résultats changent pendant la saisie, pour garder
// le curseur et le clavier tactile dans le champ actif.
function actualiserResultats(f, tous) {
    const filtres = [...etat.filtres];
    const plages = [];
    let erreur = "";
    for (const [cle, titre] of PLAGES) {
        const bas = etat.bornes[cle + "Min"], haut = etat.bornes[cle + "Max"];
        const invalide = [bas, haut].some(v => v && !/^\d+(?:[.,]\d*)?$/.test(v));
        const min = bas ? Number(bas.replace(",", ".")) : 0;
        const max = haut ? Number(haut.replace(",", ".")) : Infinity;
        const message = invalide ? "Saisis un nombre positif ou nul."
            : min > max ? "Le minimum dépasse le maximum." : "";
        if (message && !erreur) erreur = titre + " · " + message;
        for (const champ of f.querySelectorAll(`[data-borne^="${cle}"]`)) champ.setAttribute("aria-invalid", String(!!message));
        if (bas || haut) plages.push({ cle, min, max });
    }
    const actif = filtres.length || plages.length;
    f.querySelector('[data-gt="effacer-filtres"]').hidden = !actif;
    const liste = erreur ? [] : tous.filter(({ etiquettes, valeurs }) =>
        filtres.every(cle => etiquettes.has(cle)) &&
        plages.every(({ cle, min, max }) => valeurs[cle] >= min && valeurs[cle] <= max));
    const total = f.querySelector(".gt-total");
    total.classList.toggle("gt-alerte", !!erreur);
    total.textContent = erreur || `${liste.length} technique${liste.length > 1 ? "s" : ""}${actif ? ` sur ${tous.length}` : ""}`;
    f.querySelector(".gt-liste").innerHTML = erreur ? "" : liste.length ? htmlListe(liste)
        : `<p class="gt-vide">Aucune technique ne contient tous ces filtres.</p>`;
}

function html(tous) {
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
    else corps = "";
    // (v567) Nico : « dans le grimoire des techniques, rajoute en haut un compteur du nombre de techniques créées » (tous onglets).
    const n = (etat.techniques || []).length;
    const compteur = etat.techniques ? `<span class="gt-compteur" title="Les techniques créées dans le Grimoire (tous onglets)">${n} technique${n > 1 ? "s" : ""} créée${n > 1 ? "s" : ""}</span>` : "";
    return `<div class="forge-grimoire-entete"><h3>📖 Grimoire</h3>${compteur}<button type="button" class="btn-parametres" data-gt="fermer">Fermer</button></div>
        ${onglets}
        <div class="gt-corps">${intro}${nouvelle}
          ${etat.techniques && tous.length ? htmlFiltres(tous) : ""}
          ${tous.length ? `<div class="gt-resultats"><div class="gt-total" role="status"></div>
            <label class="gt-tri">Trier par <select>${TRIS.map(([cle, texte]) =>
                `<option value="${cle}"${cle === etat.tri ? " selected" : ""}>${texte}</option>`).join("")}</select></label></div>` : ""}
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
    const tous = visibles().map(({ t, cout }) => ({
        t, cout, etiquettes: etiquettesDe(t), valeurs: valeursDeBase(t, cout)
    }));
    f.innerHTML = html(tous);
    if (tous.length) {
        actualiserResultats(f, tous);
        f.querySelector(".gt-tri select").addEventListener("change", ({ target }) => {
            etat.tri = target.value;
            etat.confirmer = null;
            actualiserResultats(f, tous);
        });
        f.querySelector(".gt-plages").addEventListener("input", ({ target }) => {
            etat.bornes[target.dataset.borne] = target.value.trim();
            etat.confirmer = null;
            actualiserResultats(f, tous);
        });
    }
    const nouveau = f.querySelector(".gt-corps");
    if (nouveau) nouveau.scrollTop = haut;
}
async function charger() {
    etat.techniques = null; etat.erreur = "";
    dessiner();
    try {
        if (!Object.keys(window.EFFETS_BDD_CACHE || {}).length) await window.chargerCacheEffetsBDD?.();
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
    etat.tri = TRI_INITIAL;
    etat.mode = mode === "forge" ? "forge" : "atelier";
    if (etat.mode === "forge") etat.onglet = "joueurs";
    etat.confirmer = null;
    effacerFiltres();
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
    if (a === "onglet") { son(); etat.onglet = c.dataset.onglet === "creatures" ? "creatures" : "joueurs"; effacerFiltres(); etat.confirmer = null; dessiner(); return; }
    if (a === "filtre") {
        son();
        const k = c.dataset.cle;
        // Un niveau et une famille (arme ou magie) à la fois. Les effets se cumulent.
        if (!etat.filtres.delete(k)) {
            if (!k.startsWith("effet:")) {
                for (const cle of etat.filtres) {
                    if (cle.startsWith("effet:")) continue;
                    if (cle.startsWith("niveau:") === k.startsWith("niveau:")) etat.filtres.delete(cle);
                }
            }
            etat.filtres.add(k);
        }
        etat.confirmer = null;
        dessiner();
        return;
    }
    if (a === "effacer-filtres") { son(); effacerFiltres(); dessiner(); return; }
    if (a === "annuler") { son(); etat.confirmer = null; dessiner(); return; }
    if (a === "nouvelle") { son(); if (typeof window.ouvrirForgeGrimoire === "function") window.ouvrirForgeGrimoire({ onglet: etat.onglet }); return; }
    if ((a === "modifier" || a === "copier") && tech) {
        son();
        window.ouvrirForgeGrimoire?.({ onglet: tech.Onglet || "joueurs", technique: tech, copie: a === "copier" });
        return;
    }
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
