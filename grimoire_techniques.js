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
const ONGLETS = [["joueurs", "Joueurs / monstres"]];
// Les types d'armes de la Forge, dans l'ordre de son menu.
const ARMES = [
    ["Arme légère CAC", "🗡️ Arme légère"], ["Arme lourde CAC", "🪓 Arme lourde"], ["Arme polyvalente", "⚔️ Arme polyvalente"],
    ["Arme légère Distance", "🏹 Arme à distance"], ["Magie", "✨ Magie"], ["Sans arme / Arme rp", "✊ Sans arme"]
];
// Magie et Sans arme se forgent toujours, quelle que soit l'arme en main (la Forge).
const ARMES_TOUJOURS = ["Magie", "Sans arme / Arme rp"];
const iconeArme = (arme) => ARMES.find(([id]) => id === arme)?.[1].split(" ")[0] || "";
// (v669) Les bulles des armes : Nico, « la bulle arme légère, mets-la après arme polyvalente ». Chacune avec la
// caractéristique de son attaque (une arme polyvalente frappe en Attaque lourde).
const FILTRES_ARMES = [["Arme lourde CAC", "FORCE"], ["Arme polyvalente", "FORCE"], ["Arme légère CAC", "DEXTÉRITÉ"], ["Arme légère Distance", "DEXTÉRITÉ"]];

const TRI_INITIAL = "arme";
const etat = { mode: "atelier", onglet: "joueurs", techniques: null, erreur: "", filtres: new Set(), bornes: {}, tri: TRI_INITIAL, confirmer: null, serie: null, regrouper: true, defilement: 0 };

const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Le texte d'un effet compilé (il porte quelques balises de mise en forme) : en texte seul.
const texteSeul = (html) => {
    if (!/[<&]/.test(html)) return String(html || "").trim();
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
    if (t.Composants?.actions?.some(a => a.zoneHexes?.length)) noms.add("Zone");
    (t.Effets_Compiles || []).forEach(e => { if (e && e.nom) noms.add(String(e.nom).trim()); });
    return [...noms];
}
const NIVEAUX = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"];
// Les suffixes IIa, II-b, II (c) désignent des variantes. Garder les mots
// ordinaires (par exemple « de vie ») intacts lors du découpage.
function serieDe(nom) {
    const texte = String(nom || "").normalize("NFKC").trim().replace(/\s+/g, " ");
    const suffixe = texte.match(/(?:^|[ (\[–—-])([IVX]+)[)\]]?(?:[ .–—-]*[(\[]?([a-zA-Z])[)\]]?)?$/)
        || texte.match(/(?:^|[ (\[–—-])([ivx]+)[)\]]?$/);
    const niveau = suffixe?.[1].toUpperCase();
    const rang = NIVEAUX.indexOf(niveau);
    const base = rang < 0 ? texte : texte.slice(0, suffixe.index).replace(/[ –—-]+$/, "");
    return { cle: (base || texte).toLocaleLowerCase("fr"), nom: base || texte,
        niveau: rang < 0 ? "sans" : niveau, rang, variante: rang >= 0 ? suffixe?.[2]?.toLowerCase() || "" : "" };
}

const TYPES = ["Distance", "Zone", "Initiative +", "Persistance terrain", "Durée étalement des dégâts"];
const simple = nom => String(nom).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const nomsFiltres = new Map([...TYPES, "Poussée", "Bond"].map(n => [simple(n), n]));
nomsFiltres.set("duree etalement degats", TYPES[4]);
nomsFiltres.set("dot", TYPES[4]);
nomsFiltres.set("initiative+", "Initiative +");
const nomFiltre = nom => nomsFiltres.get(simple(nom)) || nom;

// Quelques fiches de la Forge portent le nom de l'action, le pion celui de l'état.
const etatsCombat = new Map([
    ["aveuglement", "Aveuglé"], ["etourdit", "Étourdi"], ["etourdissement", "Étourdi"],
    ["provocations", "Provocation"], ["poison", "Empoisonnement"], ["brulure", "Brûlé"],
    ["gel", "Glacé"], ["benediction", "Béni"], ["etalement des degats", "Étalement"]
]);
// Même ordre que la fiche de caractéristiques, y compris quand le nom de
// l'action diffère de celui de l'état. Les types gardent leur propre ordre.
const cleEffet = nom => simple(etatsCombat.get(simple(nom)) || nom);
const rangsEffets = new Map();
function lireOrdreEffets() {
    rangsEffets.clear();
    const aides = window.AIDE_CARACS || {};
    const caracs = window.NOMS_CARACS?.map(c => c.id) || Object.keys(aides);
    for (const id of caracs) {
        for (const nom of aides[id]?.combat || []) rangsEffets.set(cleEffet(nom), rangsEffets.size);
    }
}
function rangEffet(nom) {
    const type = TYPES.indexOf(nomFiltre(nom));
    return type >= 0 ? type - TYPES.length : rangsEffets.get(cleEffet(nom)) ?? Infinity;
}
function comparerEffets(a, b) {
    return rangEffet(a) - rangEffet(b) || String(a).localeCompare(String(b), "fr");
}

// Trier uniquement la présentation. Chaque action garde ses propres
// modificateurs et l'ordre d'exécution de la compétence reste intact.
function effetsPourFiche(compiles) {
    const blocs = [];
    for (const e of compiles || []) {
        if (!e) continue;
        if (!e.isMod || !blocs.length) blocs.push({ action:e, mods:[] });
        else blocs.at(-1).mods.push(e);
    }
    return blocs.sort((a,b) => comparerEffets(a.action.nom, b.action.nom))
        .flatMap(({action, mods}) => [action, ...mods.sort((a,b) => comparerEffets(a.nom, b.nom))]);
}

function orbe(nom) {
    const couleurs = window.COULEUR_ETAT || {};
    const cle = simple(nom);
    if (cle === "repli") return "";   // (v673) Nico : « retirer l'orbe avant le nom de l'Effet Repli »
    const etat = etatsCombat.get(cle) || Object.keys(couleurs).find(n => simple(n) === cle);
    const couleur = couleurs[etat];
    return couleur ? `<span aria-hidden="true" class="gt-orbe" style="--orbe:${echapper(couleur)}"></span>` : "";
}
const MAGIES = [
    ["arme:Magie", "Tous", "INTELLIGENCE"], ["element:Feu", "Feu", "INTELLIGENCE"], ["element:Glace", "Glace", "INTELLIGENCE"],
    ["element:Foudre", "Électrique", "INTELLIGENCE"], ["element:Arcane", "Arcane", "INTELLIGENCE"],
    ["magie:distorsion", "Distorsion mentale", "CHARISME"], ["magie:soin", "Soin", "SAGESSE"]
];
// (v669) Nico : « pour les filtres de type de magie, mets à leur gauche l'émoticône associé ».
function iconeMagie(cle) {
    const symboles = window.SYMBOLES_ENCART || {};
    if (cle === "magie:distorsion") return `<span class="gt-mental">${symboles.mental || "🧠"}</span>`;
    if (cle === "magie:soin") return `<span class="gt-croix">${symboles.soin || "✚"}</span>`;
    return elementsMagiques().find(e => cle === "element:" + e.id)?.icone || iconeArme("Magie");
}
// L'émoticône d'une attaque dans la Forge : celui de l'arme choisie, ou de la Distorsion mentale.
const iconeAttaque = (nom, arme) => window.estDistorsionMentale?.(nom) ? iconeMagie("magie:distorsion") : iconeArme(arme);
// La caractéristique d'un effet, au grimoire des effets de combat.
const caracEffet = nom => Object.values(window.EFFETS_BDD_CACHE || {}).find(e => e?.Nom && nomFiltre(e.Nom.trim()) === nom)?.Modificateur;
function etiquettesDe(t, serie = serieDe(t.Nom)) {
    const tags = new Set([`arme:${t.Arme || ""}`, `niveau:${serie.niveau}`]);
    for (const e of elementsDe(t)) tags.add(`element:${e.id}`);
    for (const nom of effetsDe(t)) {
        const n = nomFiltre(nom);
        if (TYPES.includes(n)) tags.add(`type:${n}`);
        else if (window.estDistorsionMentale?.(n)) tags.add("magie:distorsion");
        else if (window.outilsForge?.estUnSoinDeBase(n)) tags.add("magie:soin");
        else if (!/^attaque(?:\s|$)/i.test(n) && !window.outilsForge?.estUneAttaqueDeBase(n)) tags.add(`effet:${n}`);
    }
    return tags;
}
// Le type de magie d'un sort : son élément, sinon Soin ou Distorsion mentale, sinon sa première action.
// (v671) Nico : « dans le grimoire, le titre Soins n'a pas son en-tête comme les autres, ni son symbole de croix verte ».
const TITRES_MAGIE = { "Soin": "magie:soin", "Distorsion mentale": "magie:distorsion" };
function typeDeMagie(t) {
    const el = elementsDe(t)[0];
    if (el) return `${el.icone} ${el.nom}`;
    const noms = ((t.Composants && t.Composants.actions) || []).map(a => a ? nomEffet(a.baseEffetId) : "").filter(Boolean);
    if (noms.some(n => window.outilsForge?.estUnSoinDeBase(n))) return "Soin";
    if (noms.some(n => window.estDistorsionMentale?.(n))) return "Distorsion mentale";
    return noms[0] || "Autres sorts";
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
        // Exclure les variantes avant tout calcul, filtre et regroupement du joueur.
        if (serieDe(t.Nom).variante) return null;
        if (!ARMES_TOUJOURS.includes(t.Arme) && enMain && !enMain.has(t.Arme)) return null;
        const cout = typeof window.techniquePourLaForge === "function" ? window.techniquePourLaForge(t) : { ok: false };
        return cout.ok ? { t, cout } : null;
    }).filter(Boolean);
}

// (v669) Nico : « pour dégâts et soins, on va regrouper en : Dégâts & Soins ». Une technique y répond par
// ses dégâts ou par ses soins.
const PLAGES = [["fatigue", "Fatigue", ["fatigue"]], ["puissance", "Dégâts & Soins", ["degats", "soins"]]];
const PUISSANCES = [["degats", "Dégâts"], ["soins", "Soins"]];

const TRIS = [
    ["arme", "Par arme et éléments"],
    ["defaut", "Effets seuls en tête · fatigue ↑"],
    ["fatigue", "Fatigue ↑"],
    ["degats", "Dégâts ↑"],
    ["soins", "Soins ↑"],
    ["puissance", "Dégâts et soins cumulés ↑"]
];

function effacerFiltres() {
    etat.serie = null;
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

// Un seul champ arrondi par plage : le minimum et le maximum de part et d'autre d'un tiret, deux chiffres chacun.
function htmlPlages() {
    return PLAGES.map(([cle, titre]) => {
        const champ = (borne, label) => {
            const id = cle + borne;
            return `<input type="text" inputmode="numeric" maxlength="2" autocomplete="off" data-borne="${id}" placeholder="${borne}"
                aria-label="${titre} · ${label}" value="${echapper(etat.bornes[id])}">`;
        };
        return `<div class="gt-plage" role="group" aria-label="${titre}"><span class="gt-filtres-titre">${titre}</span>
            <span class="gt-bornes">${champ("Min", "minimum")}<span aria-hidden="true">–</span>${champ("Max", "maximum")}</span></div>`;
    }).join("");
}

const ICONE_GROUPES = `<svg class="gt-icone-groupes" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h12v13M5.5 6H17v13M3 9h11v12H3zM5.5 13h6m-6 3.5h6"/></svg>`;

function htmlFiltres(liste) {
    const presentes = new Set();
    liste.forEach(({ etiquettes }) => etiquettes.forEach(e => presentes.add(e)));
    // Un filtre coché reste visible, même s'il ne correspond plus à rien.
    etat.filtres.forEach(f => presentes.add(f));
    // (v669) Nico : « ne pas afficher les filtres si le personnage n'a aucune compétence dedans ». Sans personnage
    // (l'atelier des Paramètres), ils restent tous là.
    const utile = cle => etat.mode !== "forge" || presentes.has(cle);
    if (etat.mode !== "forge") ["effet:Poussée", "effet:Bond"].forEach(e => presentes.add(e));
    // « Les bulles de filtre, mets-leur en fond la couleur associée à leur caractéristique. »
    const teintes = window.GRIMOIRE_FICHES?.teintesCaracs || {};
    const puce = (cle, texte, carac, icone = "") => {
        const t = (teintes[String(carac).toUpperCase()] || teintes.AUCUN)?.couleurs;
        return `<button type="button" class="gt-filtre${carac && t ? " gt-carac" : ""}${etat.filtres.has(cle) ? " actif" : ""}" data-gt="filtre"${cle === "niveau:sans" ? ' aria-label="Sans niveau" title="Sans niveau"' : ""}
            data-cle="${echapper(cle)}" aria-pressed="${etat.filtres.has(cle)}"${carac && t ? ` style="--lavis:${t[0]};--encre:${t[2]}"` : ""}>${icone}${echapper(texte)}</button>`;
    };
    const groupe = (titre, puces) => puces.length ? `<div class="gt-filtres-groupe"><span class="gt-filtres-titre">${titre}</span>${puces.join("")}</div>` : "";
    const armes = FILTRES_ARMES.filter(([v]) => utile("arme:" + v)).map(([v, carac]) => puce("arme:" + v, ARMES.find(([id]) => id === v)[1], carac));
    const magies = MAGIES.filter(([cle]) => utile(cle)).map(([cle, titre, carac]) => puce(cle, titre, carac, iconeMagie(cle) + " "));
    const effets = [...presentes].filter(c => c.startsWith("effet:")).map(c => c.slice(6)).sort(comparerEffets)
        .map(nom => puce("effet:" + nom, nom, caracEffet(nom) || "AUCUN", orbe(nom)));
    const types = TYPES.filter(n => utile("type:" + n)).map(n => puce("type:" + n, n, "AUCUN"));
    const niveaux = [...NIVEAUX, "sans"].filter(n => utile("niveau:" + n));
    const selection = niveaux.find(n => etat.filtres.has("niveau:" + n));
    const libelle = n => n === "sans" ? "⊘" : n || "";
    const tout = groupe("Arme", armes) + groupe("Magie", magies) + groupe("Type", types) + groupe("Effet", effets);
    // (v669) Le classement par nom se choisit avec les niveaux : retouché, il montre toutes les fiches une à une.
    return `<div class="gt-filtres"><div class="gt-plages">${htmlPlages()}
        <details class="gt-niveaux">
            <summary><span class="gt-filtres-titre">Niveau de compétence</span>
                <span class="gt-niveau-actuel">${vueGroupee() ? ICONE_GROUPES : libelle(selection)}</span></summary>
            <div class="gt-choix-niveau"><button type="button" class="gt-filtre gt-mode${vueGroupee() ? " actif" : ""}" data-gt="mode" aria-pressed="${vueGroupee()}">${ICONE_GROUPES}Regrouper par nom</button>
                ${niveaux.map(n => puce("niveau:" + n, libelle(n))).join("")}</div>
        </details>
        <label class="gt-tri"><select aria-label="Trier les techniques">${TRIS.map(([cle, texte]) =>
            `<option value="${cle}"${cle === etat.tri ? " selected" : ""}>${texte}</option>`).join("")}</select></label>
        <button type="button" class="gt-tout-effacer" data-gt="effacer-filtres" hidden>Effacer les filtres</button></div>${tout}</div>`;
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
const PORTEE_ARME = "(+ Portée de l’arme)";
const texteDistanceArme = (desc) => {
    const reste = String(desc || "").replace(/^\s*Portée de l['’]arme\s*(\+)?\s*/i, "$1").trim();
    return reste && reste !== "+" ? `${reste} ${PORTEE_ARME}` : PORTEE_ARME;
};
// Les montants compilés sont ceux de la fiche. Ne pas appliquer les bonus
// de combat, ni reprendre les explications longues sur la vue d’ensemble.
function impactInitial(t, nom, desc, action) {
    const nature = window.natureEffetEncart?.(nom, desc);
    const symboles = window.SYMBOLES_ENCART || {};
    if (nature === "mental") {
        const valeur = desc.match(/(\d+(?:[.,]\d+)?)\s*d[ée]g[âa]ts?/i)?.[1]
            || desc.match(/\d+(?:[.,]\d+)?/)?.[0]
            || window.outilsForge?.parseFrenchFloat(window.EFFETS_BDD_CACHE?.[action?.baseEffetId]?.Valeur) * action?.count;
        const montant = valeur ? String(valeur).replace(".", ",") + " dégât brut" : "Dégât brut";
        return `<span class="gt-mental" title="Distorsion mentale">${symboles.mental || "🧠"}</span> ${montant}`;
    }
    if (nature === "soin") return `<span class="gt-croix" title="Soin">${symboles.soin || "✚"}</span> ${echapper(desc)}`;
    if (nature === "physique") {
        return `${iconeArme(t.Arme) || "⚔️"} ${echapper(desc.replace(/^inflige\s+(?=\d)/i, ""))}`;
    }
    return null;
}

function htmlTechnique({ t, cout, valeurs }, initial = false) {
    const arme = etat.tri === "arme" || !t.Arme ? "" : `<span class="gt-arme">${echapper(t.Arme)}</span>`;
    const puissance = PUISSANCES.map(([cle, titre]) =>
        valeurs[cle] ? `<span title="${titre} de base">${titre} ${valeurs[cle].toLocaleString("fr-FR")}</span>` : "").join("");
    const aDistance = /distance/i.test(t.Arme || "");
    const ligne = (e, desc) => {
        const impact = initial && !e?.isMod && impactInitial(t, e?.nom, desc);
        if (impact) return `<li><strong>${impact}</strong></li>`;
        return `<li${e && e.isMod ? ` class="gt-sous-effet"` : ""}><b>${orbe(e?.nom)}${echapper(e && e.nom)}</b> — ${echapper(desc)}</li>`;
    };
    let effets = effetsPourFiche(t.Effets_Compiles).map(e => ligne(e, aDistance && e && e.nom === "Distance" ? texteDistanceArme(texteSeul(e.desc)) : texteSeul(e && e.desc))).join("");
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

// Les descriptions compilées contiennent aussi des plafonds et des bonus.
// Un pourcentage de dégâts absorbés n'est pas une chance d'application.
function chanceCourte(texte, effet) {
    const sansMax = texte.replace(/(?:max(?:imum)?|plafond)\s*[:=]?\s*\d+(?:[.,]\d+)?\s*%/gi, "");
    const taux = sansMax.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s+)?(?:chances?|probabilit)/i)
        || sansMax.match(/(?:chance|probabilité)[^%\d]{0,20}(\d+(?:[.,]\d+)?)\s*%/i)
        || ((parseFloat(effet?.Pourcent_Base) > 0 || /^\s*\d+(?:[.,]\d+)?\s*%\s*$/.test(sansMax))
            && sansMax.match(/(\d+(?:[.,]\d+)?)\s*%/));
    return taux ? " " + taux[1].replace(".", ",") + " %" : "";
}

function libelleType(nom, desc, action, effet, crans, armeDistance) {
    const valeur = desc.split("⏳")[0].match(/\d+(?:[.,]\d+)?/)?.[0];
    if (nom === "Initiative +") {
        const gain = ((effet && window.outilsForge?.parseFrenchFloat(effet.Valeur)) || 8) * crans;
        return nom + (valeur || gain ? " " + (valeur || gain.toLocaleString("fr-FR")) : "");
    }
    if (nom === "Zone" || nom === "Distance") {
        const n = nom === "Zone" ? action?.zoneHexes?.length || valeur || crans : valeur;
        const taille = n ? " " + n + " hexagone" + (Number(n) === 1 ? "" : "s") : "";
        return nom + taille + (nom === "Distance" && armeDistance ? " " + PORTEE_ARME : "");
    }
    const tours = desc.match(/(\d+)\s*(?:tours?|trs?)\b/i)?.[1];
    return nom + (tours ? " " + tours + " tour" + (tours === "1" ? "" : "s") : "");
}

function resumeEffets(t) {
    const actions = t.Composants?.actions || [];
    const elements = elementsDe(t);
    const degats = [], soins = [], effets = [];
    const types = new Map(TYPES.map(n => [n, new Set()]));
    const armeDistance = /distance/i.test(t.Arme || "");
    let index = -1;
    for (const e of t.Effets_Compiles || []) {
        if (!e?.nom) continue;
        if (!e.isMod) index++;
        const action = actions[index];
        const nom = nomFiltre(e.nom.trim());
        const desc = texteSeul(e.desc);
        const soin = window.outilsForge?.estUnSoinDeBase(nom) || /^soin$/i.test(nom);
        const impact = !e.isMod && impactInitial(t, nom, desc, action);
        if (impact) {
            (soin ? soins : degats).push(`<strong>${impact}</strong>`);
            continue;
        }
        if (!e.isMod && (soin || /^attaque\b/i.test(nom) || window.outilsForge?.estUneAttaqueDeBase(nom))) {
            const element = elements.find(el => el.id === action?.element)
                || elements.find(el => desc.includes(el.icone))
                || (!action?.element && elements.length === 1 && /magique/i.test(nom) ? elements[0] : null);
            const detail = element ? desc.split(" · " + element.icone)[0].replaceAll(element.icone, "").trim() : desc;
            (soin ? soins : degats).push(`<strong>${element ? echapper(element.icone) + " " : ""}${echapper(detail)}</strong>`);
            continue;
        }
        const id = e.isMod ? Object.keys(action?.mods || {}).find(k => nomEffet(k) === e.nom) : action?.baseEffetId;
        const effet = window.EFFETS_BDD_CACHE?.[id];
        if (types.has(nom)) {
            const crans = e.isMod ? action?.mods?.[id] : action?.count;
            types.get(nom).add(libelleType(nom, desc, action, effet, crans, armeDistance));
        } else {
            const chance = chanceCourte(desc, effet);
            effets.push({ nom, chance });
        }
    }
    for (const a of actions) {
        if (a.zoneHexes?.length) types.get("Zone").add(libelleType("Zone", "", a));
    }
    if (armeDistance && !types.get("Distance").size) types.get("Distance").add("Distance " + PORTEE_ARME);
    effets.sort((a,b) => comparerEffets(a.nom, b.nom));
    const liste = TYPES.flatMap(n => [...types.get(n)].map(libelle => {
        const titre = n === "Initiative +" ? "Initiative" : n;
        return `<span><b>${titre}</b>${echapper(libelle.slice(titre.length))}</span>`;
    }));
    return `<span class="gt-impact">${degats.join("")}</span>
        <span class="gt-impact gt-soins">${soins.join("")}</span>
        <span class="gt-types">${liste.join("")}</span>
        <span class="gt-resume-effets">${effets.map(({nom, chance}) =>
            `<span class="gt-etat">${orbe(nom)}<b>${echapper(nom)}</b>${chance}</span>`).join("")}</span>`;
}

function extremite({t, cout}) {
    return `<span class="gt-extremite">
        <span class="gt-ligne-nom"><span class="gt-technique-nom" title="${echapper(t.Nom)}">${echapper(t.Nom || "Sans nom")}</span>
            <span class="gt-couts"><span title="Fatigue">⚡ ${echapper(cout.fatigue ?? "?")}</span><span title="Initiative">⏱ ${echapper(cout.initiative ?? "?")}</span></span>
        </span>
        ${resumeEffets(t)}
    </span>`;
}

const niveauActif = () => [...etat.filtres].some(cle => cle.startsWith("niveau:"));
const vueGroupee = () => etat.regrouper && !niveauActif();

function htmlCarte(carte) {
    const fin = carte.derniere;
    if (!fin) return htmlTechnique(carte, vueGroupee());
    return `<button type="button" class="gt-technique gt-serie" data-gt="serie" data-id="${echapper(carte.t.id)}">
        ${extremite(carte)}<span class="gt-fleche" aria-hidden="true"><svg viewBox="0 0 48 36"><path d="M2 12h24V2l20 16-20 16V24H2z"/></svg></span>${extremite(fin)}
    </button>`;
}

// Les bornes s'appliquent avant le regroupement. La fiche de coût minimal
// détermine la position du groupe dans les tris déjà disponibles.
function regrouper(liste) {
    const groupes = new Map();
    for (const carte of liste) {
        // Une fiche sans niveau reste distincte même si le nom existe aussi en I, II…
        const cle = carte.serie.rang < 0 ? carte : carte.serie.cle;
        if (!groupes.has(cle)) groupes.set(cle, []);
        groupes.get(cle).push(carte);
    }
    return [...groupes.values()].flatMap(groupe => {
        if (groupe.length === 1) return groupe;
        groupe.sort((a,b) => (a.valeurs.fatigue ?? Infinity) - (b.valeurs.fatigue ?? Infinity)
            || a.serie.rang - b.serie.rang || parNom(a,b));
        return {...groupe[0], derniere: groupe.at(-1)};
    });
}

function htmlSerie(tous) {
    // Repartir des fiches accessibles au héros, indépendamment des filtres de la liste.
    const famille = tous.filter(c => c.serie.cle === etat.serie.cle);
    const fiches = famille.filter(c => c.serie.rang >= 0)
        .sort((a,b) => a.serie.rang - b.serie.rang
            || a.serie.variante.localeCompare(b.serie.variante, "fr") || parFatigue(a,b));
    return `<div class="gt-corps"><div class="gt-retour">
        <button type="button" data-gt="retour" class="gt-filtre">‹ Retour aux résultats</button>
        <strong>${echapper(etat.serie.nom)}</strong></div>
        <div class="gt-section">${fiches.map(carte => htmlTechnique(carte)).join("")}</div>
        ${!fiches.length ? '<p class="gt-vide">Aucune compétence à afficher.</p>' : ""}
    </div>`;
}

function htmlListe(liste) {
    if (vueGroupee()) liste = regrouper(liste);
    if (etat.tri === "arme") return htmlParArme(liste);
    const section = (titre, cartes) => cartes.length
        ? `<section class="gt-section"><h4>${titre} <span class="gt-compte">${cartes.length}</span></h4>${cartes.map(htmlCarte).join("")}</section>` : "";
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
        if (v !== "Magie") return `<section class="gt-section"><h4>${titre} <span class="gt-compte">${ici.length}</span></h4>${ici.sort(parNom).map(htmlCarte).join("")}</section>`;
        // Les éléments d'abord (Feu, Foudre, Glace, Arcane), Soin et Distorsion mentale, puis les autres sorts par nom.
        const rang = (ty) => { const i = elementsMagiques().findIndex(e => ty === `${e.icone} ${e.nom}`); return i >= 0 ? i : TITRES_MAGIE[ty] ? 99 : 100; };
        const types = [...new Set(ici.map(x => typeDeMagie(x.t)))].sort((a, b) => rang(a) - rang(b) || a.localeCompare(b, "fr"));
        return `<section class="gt-section"><h4>${titre} <span class="gt-compte">${ici.length}</span></h4>${types.map(ty => {
            const ceux = ici.filter(x => typeDeMagie(x.t) === ty).sort(parNom);
            return `<div class="gt-sous-section"><h5>${TITRES_MAGIE[ty] ? iconeMagie(TITRES_MAGIE[ty]) + " " : ""}${echapper(ty)} <span class="gt-compte">${ceux.length}</span></h5>${ceux.map(htmlCarte).join("")}</div>`;
        }).join("")}</section>`;
    }).join("");
    const reste = autres.length ? `<section class="gt-section"><h4>Autres <span class="gt-compte">${autres.length}</span></h4>${autres.sort(parNom).map(htmlCarte).join("")}</section>` : "";
    return sections + reste;
}

// Seuls les résultats changent pendant la saisie, pour garder
// le curseur et le clavier tactile dans le champ actif.
function actualiserResultats(f, tous) {
    const filtres = [...etat.filtres];
    const plages = [];
    let erreur = "";
    for (const [cle, titre, valeurs] of PLAGES) {
        const bas = etat.bornes[cle + "Min"], haut = etat.bornes[cle + "Max"];
        const min = bas ? Number(bas) : 0, max = haut ? Number(haut) : Infinity;
        if (min > max && !erreur) erreur = titre + " · Le minimum dépasse le maximum.";
        for (const champ of f.querySelectorAll(`[data-borne^="${cle}"]`)) champ.setAttribute("aria-invalid", String(min > max));
        if (bas || haut) plages.push({ cles: valeurs, min, max });
    }
    f.querySelector('[data-gt="effacer-filtres"]').hidden = !(filtres.length || plages.length);
    const liste = erreur ? [] : tous.filter(({ etiquettes, valeurs }) =>
        filtres.every(cle => etiquettes.has(cle)) &&
        plages.every(({ cles, min, max }) => cles.some(cle => valeurs[cle] >= min && valeurs[cle] <= max)));
    f.querySelector(".gt-erreur").textContent = erreur;
    f.querySelector(".gt-liste").innerHTML = erreur ? "" : liste.length ? htmlListe(liste)
        : `<p class="gt-vide">Aucune technique ne contient tous ces filtres.</p>`;
}

function html(tous) {
    const onglets = etat.mode === "forge" ? "" : `<div class="gt-onglets" role="tablist">${ONGLETS.map(([id, titre]) =>
        `<button type="button" role="tab" class="gt-onglet${etat.onglet === id ? " actif" : ""}" data-gt="onglet" data-onglet="${id}" aria-selected="${etat.onglet === id}">${titre}</button>`).join("")}</div>`;
    const intro = etat.mode === "forge" ? ""
        : `<p class="gt-intro">Les variantes avec une lettre après le niveau sont réservées au Grimoire développeur.</p>`;
    const nouvelle = etat.mode === "forge" ? "" : `<button type="button" class="btn-parametres gt-nouvelle" data-gt="nouvelle">＋ Nouvelle technique</button>`;
    let corps;
    if (etat.erreur) corps = `<p class="gt-vide gt-alerte">${echapper(etat.erreur)}</p>`;
    else if (etat.techniques === null) corps = `<p class="gt-vide">Le Grimoire s'ouvre…</p>`;
    else if (!tous.length) corps = `<p class="gt-vide">${etat.mode === "forge" ? "Aucune technique du Grimoire n'est à la portée de ce héros pour l'instant." : "Aucune technique dans cet onglet."}</p>`;
    else corps = "";
    // (v567) Nico : « dans le grimoire des techniques, rajoute en haut un compteur du nombre de techniques créées ».
    const n = tous.length;
    const compteur = etat.techniques ? `<span class="gt-compteur" title="Compétences disponibles">${n} Compétence${n > 1 ? "s" : ""}</span>` : "";
    const entete = `<div class="forge-grimoire-entete"><h3>📖 Grimoire</h3>${compteur}<button type="button" class="btn-parametres" data-gt="fermer">Fermer</button></div>
        ${onglets}`;
    if (etat.serie) return entete + htmlSerie(tous);
    return entete + `<div class="gt-corps">${intro}${nouvelle}
          ${etat.techniques && tous.length ? htmlFiltres(tous) : ""}
          <div class="gt-erreur gt-alerte" role="status"></div>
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
        const niveaux = f.querySelector(".gt-niveaux[open]");
        if (niveaux && !niveaux.contains(ev.target)) niveaux.open = false;
        if (c && f.contains(c)) agir(c);
    });
    f.addEventListener("keydown", ev => {
        const niveaux = f.querySelector(".gt-niveaux[open]");
        if (ev.key === "Escape" && niveaux) {
            niveaux.open = false;
            niveaux.querySelector("summary").focus();
        }
    });
    document.body.appendChild(f);
    return f;
}
function dessiner(position) {
    const f = document.getElementById("modale-grimoire-techniques");
    if (!f || f.style.display === "none") return;
    const defile = f.querySelector(".gt-corps");
    const haut = position ?? defile?.scrollTop ?? 0;
    const tous = visibles().map(({ t, cout }) => {
        const serie = serieDe(t.Nom);
        return { t, cout, serie, etiquettes: etiquettesDe(t, serie), valeurs: valeursDeBase(t, cout) };
    });
    lireOrdreEffets();
    f.innerHTML = html(tous);
    if (!etat.serie && tous.length) {
        actualiserResultats(f, tous);
        f.querySelector(".gt-tri select").addEventListener("change", ({ target }) => {
            etat.tri = target.value;
            etat.confirmer = null;
            actualiserResultats(f, tous);
        });
        f.querySelector(".gt-plages").addEventListener("input", ({ target }) => {
            if (!target.dataset.borne) return;   // le tri
            target.value = target.value.replace(/\D/g, "").slice(0, 2);
            etat.bornes[target.dataset.borne] = target.value;
            etat.confirmer = null;
            actualiserResultats(f, tous);
        });
    }
    const nouveau = f.querySelector(".gt-corps");
    if (nouveau) nouveau.scrollTop = haut;
}
let lecture = 0;
async function charger() {
    const numero = ++lecture;
    etat.techniques = null; etat.erreur = "";
    dessiner();
    try {
        if (!Object.keys(window.EFFETS_BDD_CACHE || {}).length) await window.chargerCacheEffetsBDD?.();
        const snap = await getDocs(collection(db, COLLECTION));
        if (numero !== lecture) return;
        const liste = [];
        snap.forEach(d => liste.push(window.uneSeuleDuree({ id: d.id, ...d.data() })));
        etat.techniques = liste;
    } catch (e) {
        if (numero !== lecture) return;
        console.error("Grimoire des techniques : la lecture", e);
        etat.techniques = [];
        etat.erreur = "Le Grimoire n'a pas pu être lu. Vérifie la connexion et rouvre-le.";
    }
    dessiner();
}

// `mode` : "atelier" (Paramètres) ou "forge" (le bouton de la Forge).
function ouvrir({ mode = "atelier" } = {}) {
    etat.tri = TRI_INITIAL;
    etat.regrouper = true;
    etat.mode = mode === "forge" ? "forge" : "atelier";
    etat.onglet = "joueurs";
    etat.confirmer = null;
    effacerFiltres();
    const f = fenetre();
    f.classList.toggle("depuis-forge", etat.mode === "forge");
    f.style.display = "flex";
    return charger();
}
function fermer() {
    lecture++;
    const f = document.getElementById("modale-grimoire-techniques");
    if (f) f.style.display = "none";
    etat.confirmer = null;
}

async function agir(c) {
    const a = c.dataset.gt, id = c.dataset.id;
    const tech = id ? (etat.techniques || []).find(t => t.id === id) : null;
    if (a === "fermer") { son(); fermer(); return; }
    if (a === "onglet") { son(); etat.onglet = "joueurs"; effacerFiltres(); etat.confirmer = null; dessiner(); return; }
    if (a === "serie" && tech) {
        son();
        etat.defilement = c.closest(".gt-corps").scrollTop;
        etat.serie = serieDe(tech.Nom);
        etat.confirmer = null;
        dessiner(0);
        fenetre().querySelector('[data-gt="retour"]').focus({preventScroll:true});
        return;
    }
    if (a === "retour" || a === "mode") {
        son();
        if (a === "mode") {
            etat.regrouper = !vueGroupee();
            for (const cle of etat.filtres) if (cle.startsWith("niveau:")) etat.filtres.delete(cle);
        }
        etat.serie = null;
        etat.confirmer = null;
        dessiner(a === "retour" ? etat.defilement : 0);
        return;
    }
    if (a === "filtre") {
        son();
        const k = c.dataset.cle;
        // Un niveau et une famille (arme ou magie) à la fois. Les effets se cumulent.
        if (!etat.filtres.delete(k)) {
            if (!/^(effet|type):/.test(k)) {
                for (const cle of etat.filtres) {
                    if (/^(effet|type):/.test(cle)) continue;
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
        const appliquer = () => {
            if (window.chargerTechniqueDansLaForge?.(tech)) fermer();
            else { etat.confirmer = null; dessiner(); }
        };
        if (window.GRIMOIRE_FICHES?.transitionForge) window.GRIMOIRE_FICHES.transitionForge(appliquer);
        else appliquer();
    }
}

// La Forge vient d'inscrire (ou de retoucher) une technique : elle apparaît dans son onglet.
function inscrite(tech) {
    if (!tech || !tech.id) return;
    if (Array.isArray(etat.techniques)) etat.techniques = [...etat.techniques.filter(t => t.id !== tech.id), tech];
    etat.onglet = "joueurs";
    dessiner();
}

window.GRIMOIRE_TECHNIQUES = { ouvrir, fermer, inscrite, recharger: charger,
                               effetsDe, orbe, iconeAttaque,   // (v669) la Forge dessine ses effets comme le Grimoire
                               // (v675) les monstres y piochent leurs techniques (monstres_competences.js)
                               serieDe, elementsDe,
                               etiquettesDe, typeDeMagie, COLLECTION };
// Le bouton Grimoire de la Forge.
window.ouvrirGrimoireForge = () => ouvrir({ mode: "forge" });
