// =========================================================================
//  IVALIS - COMPÉTENCES DES MONSTRES (chapitre 2 du bestiaire)
// =========================================================================
//  Chaque monstre posé sur le plateau reçoit 6 techniques, fabriquées en
//  trois temps :
//
//   1. MIA_AFFINITES (IA) note, de 0 à 10, chaque effet de combat existant
//      selon la créature : un ours ne tire pas de flèches, un nécromancien
//      ne charge pas au bouclier. C'est la "liste invisible" qui pondère
//      tous les tirages suivants.
//
//   2. L'ALGORITHME fabrique les 6 cartes. Chacune vise une tranche de
//      fatigue différente (de la petite frappe à la grosse technique) et
//      suit un patron distinct (frappe, état, zone, terrain, étalement,
//      soutien, contrôle...) pour qu'un même monstre ne répète jamais deux
//      fois la même chose.
//
//   3. MIA_TECHNIQUES (IA) baptise les 6 cartes d'un coup, en lisant ce
//      qu'elles font réellement et qui les lance.
//
//  Les cartes produites sont RIGOUREUSEMENT au format de la Forge des
//  joueurs (Composants.actions[{baseEffetId, count, mods, zoneHexes...}]),
//  parce que c'est ce format que lit le moteur de combat. Les règles de la
//  Forge sont donc réimplémentées ici à l'identique — elles sont privées à
//  competences.js, qui est un point d'entrée et ne peut pas être importé
//  sans en créer une seconde instance. Toute évolution d'une règle là-bas
//  doit être répercutée ici : les endroits concernés sont signalés par
//  "⚖️ règle Forge".
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import {
    collection, doc, setDoc, updateDoc, onSnapshot, writeBatch
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

// LES IA DU COMBAT PRENNENT LA SECONDE CLÉ GEMINI (v278, cles_gemini.js) : un
// combat demande ses techniques à chaque créature, la première clé y laisserait
// son quota. Sans le module des clés (un banc partiel), l'appel d'avant.
const geminiCombat = (cle, corps) => typeof window.fetchGemini === "function"
    ? window.fetchGemini("combat", corps)
    : fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${cle}`,
            { method: "POST", headers: { "Content-Type": "application/json" }, body: corps });

const COLLECTION_MONSTRES = "Monstres";

// Les 6 tranches de fatigue, en POURCENTAGE de la fatigue max du monstre.
// En valeurs absolues, un Petit TANK (60 de fatigue) n'aurait jamais pu
// lancer ses trois dernières cartes, et un Boss (220) aurait enchaîné les
// siennes sans effort. En pourcentage, chaque monstre garde 6 cartes
// jouables, de la plus légère à la plus lourde, quel que soit son palier.
const TRANCHES_FATIGUE_PCT = [
    [15, 30], [30, 40], [40, 50], [50, 70], [70, 90], [90, 100]
];

// L'arme conditionne les attaques de base autorisées (⚖️ règle Forge :
// estIncompatibleAvecArme). On la déduit de l'archetype.
const ARME_PAR_ARCHETYPE = {
    "DPS CAC":           "Arme polyvalente",
    "TANK CAC":          "Arme lourde CAC",
    "SOUTIEN":           "Magie",
    "DPS MAGE CAC":      "Magie",
    "DPS DISTANCE":      "Arme légère Distance",
    "DPS MAGE DISTANCE": "Magie"
};

// Combien de cartes de chaque patron on cherche à obtenir, par archetype.
// L'ordre n'a pas d'importance : les patrons sont tirés puis mélangés.
// 🧟 Pas de patron « etalement » (règle de Nico) : les créatures ne font
// jamais d'étalement des dégâts. Sa place revient à une frappe ou un état.
// LE SOUTIEN (v260, Nico : « dans leur pool de compétences : 1 compétence de
// bouclier ou de contre ou d'absorption ou un mélange, 1 attaque de DPS
// faible, et ensuite de bons soins combinés, et des effets d'états ») :
//   defense     — Bouclier magique, Contre ou Absorption (parfois deux d'entre eux) ;
//   faible      — une petite attaque, posée dans la tranche la moins chère ;
//   soutien     — un vrai soin (Soin), souvent combiné à une Purification ;
//   soutienZone — un soin de zone ;
//   etat        — une attaque qui pose un état.
const PATRONS_PAR_ARCHETYPE = {
    // (v465) Nico : « que les ennemis utilisent un peu plus les persistances de terrain » : le combattant et le
    // tireur en ont une aussi (des chausse-trapes, de l'huile, une volée de flèches enflammées…), à la place
    // de leur seconde frappe.
    "DPS CAC":           ["brute", "frappe", "etat", "persistance", "zone", "controle"],
    "TANK CAC":          ["brute", "frappe", "controle", "soutien", "etat", "zone"],
    "SOUTIEN":           ["defense", "faible", "soutien", "soutienZone", "soutien", "etat"],
    "DPS MAGE CAC":      ["brute", "frappe", "etat", "zone", "persistance", "etat"],
    "DPS DISTANCE":      ["brute", "frappe", "etat", "zone", "persistance", "controle"],
    "DPS MAGE DISTANCE": ["brute", "frappe", "zone", "persistance", "etat", "frappe"]
};
// Les patrons qui soignent ou protègent (sans attaque comme socle).
const PATRONS_DE_SOUTIEN = ["soutien", "soutienZone", "defense"];

// =========================================================================
//  LA VOIE D'UNE CRÉATURE (v260)
// =========================================================================
//  Nico : « Les monstres combattant, tank et tireur font seulement des dégâts
//  physiques. » Et : « Les monstres DPS magiques à distance et au càc :
//  plusieurs types différents, avec un pourcentage de pop — 60 % un mage
//  d'intelligence et de dégâts magiques, 20 % un mage qui joue avec la
//  Distorsion mentale et le charisme, 20 % un mélange des deux. »
//    physique — ni Attaque Magique, ni Distorsion mentale, ni état magique qui
//               ronge (Brûlé, Électrifié, Glacé) ;
//    magie    — "intelligence" (l'Attaque Magique, jamais la Distorsion),
//               "charisme" (la Distorsion, jamais l'Attaque Magique ; les
//               états du charisme en tête), "mixte" (les deux, une carte sur
//               deux).
// Tirée une fois, à la fabrication des techniques ; elle est écrite sur la
// créature (Voie_Magique) pour qu'on sache, après coup, quel mage on affronte.
const ARCHETYPES_PHYSIQUES = ["DPS CAC", "TANK CAC", "DPS DISTANCE"];
const ARCHETYPES_MAGES = ["DPS MAGE CAC", "DPS MAGE DISTANCE"];
window.PART_VOIES_MAGES = window.PART_VOIES_MAGES || { intelligence: 60, charisme: 20, mixte: 20 };
const ETATS_ELEMENTAIRES_MOTS = ["brûl", "brul", "glac", "électri", "electri"];
const ETATS_CHARISME_MOTS = ["confusion", "peur", "immobilis"];
window.tirerVoieMonstre = function(archetype, alea) {
    const arch = String(archetype || "");
    if (ARCHETYPES_PHYSIQUES.includes(arch)) return { physique: true, magie: null };
    if (!ARCHETYPES_MAGES.includes(arch)) return { physique: false, magie: null };
    const parts = window.PART_VOIES_MAGES;
    const total = (parts.intelligence || 0) + (parts.charisme || 0) + (parts.mixte || 0) || 100;
    const t = (typeof alea === "function" ? alea() : Math.random()) * total;
    const magie = t < (parts.intelligence || 0) ? "intelligence"
        : t < (parts.intelligence || 0) + (parts.charisme || 0) ? "charisme" : "mixte";
    return { physique: false, magie };
};
// Cet effet est-il permis à la voie de la carte en fabrication ?
// `preference` : pour un mage mixte, l'attaque que CETTE carte prend.
function permisParLaVoie(chantier, effet) {
    const v = (chantier && chantier.voie) || {};
    const nom = (effet.Nom || "").toLowerCase();
    const magique = nom.includes("attaque magique");
    const distorsion = estDistorsionMonstre(nom);
    if (v.physique) return !magique && !distorsion && !contient(nom, ETATS_ELEMENTAIRES_MOTS);
    const voie = v.magie === "mixte" ? (chantier.preference || null) : v.magie;
    if (voie === "intelligence" && distorsion) return false;
    if (voie === "charisme" && magique) return false;
    return true;
}
// Les affinités retouchées par la voie : un mage du charisme pense Distorsion
// et Confusion, Peur, Immobilisation ; un mage de l'intelligence, l'Attaque
// Magique et les états des éléments. Une créature physique n'a plus rien de
// magique qui frappe (la règle vit dans permisParLaVoie ; ici, le goût).
function affinitesDeLaVoie(affinites, voie) {
    if (!voie || (!voie.physique && !voie.magie)) return affinites;
    const r = { ...affinites };
    Object.keys(r).forEach(nom => {
        const n = nom.toLowerCase();
        if (voie.physique) {
            if (n.includes("attaque magique") || estDistorsionMonstre(n) || contient(n, ETATS_ELEMENTAIRES_MOTS)) r[nom] = 0;
            return;
        }
        const cha = voie.magie === "charisme" || voie.magie === "mixte";
        const int = voie.magie === "intelligence" || voie.magie === "mixte";
        if (estDistorsionMonstre(n)) r[nom] = cha ? Math.max(r[nom], 9) : 0;
        else if (n.includes("attaque magique")) r[nom] = int ? Math.max(r[nom], 9) : 0;
        else if (contient(n, ETATS_CHARISME_MOTS)) r[nom] = cha ? Math.max(r[nom], 8) : Math.min(r[nom], 4);
        else if (contient(n, ETATS_ELEMENTAIRES_MOTS)) r[nom] = int ? Math.max(r[nom], 8) : Math.min(r[nom], 2);
    });
    return r;
}
window.affinitesDeLaVoieMonstre = affinitesDeLaVoie;

// Quelle PART de la tranche part dans le socle lui-même (l'attaque, ou le soin
// d'une carte de soutien) plutôt que dans les modificateurs. C'est le curseur
// dégâts / effets de chaque patron. Sans lui, le socle restait à un seul
// exemplaire et l'ultime d'un Boss à 130 de fatigue infligeait... 7 dégâts :
// tout le budget partait en états, en zones et en terrains persistants.
// Aucun coup ne doit rayer un joueur de la carte d'une seule frappe. On plafonne
// donc la puissance du socle en points de vie : une fraction des PV d'un
// personnage, selon la stature de la créature. Le repère est lu sur les vrais
// personnages de la partie quand ils sont là, pour que le plafond suive
// automatiquement des héros plus robustes.
// ⚙️ LE CURSEUR DE PUISSANCE DU JEU. Monter ces valeurs = des monstres qui
// frappent plus fort. Une frappe de "Normal" à 0.30 emporte 30 % des points de
// vie d'un personnage : trois frappes pour l'abattre.
window.PART_PV_PAR_COUP = window.PART_PV_PAR_COUP ||
    { "Petit": 0.20, "Normal": 0.30, "Élite": 0.40, "Boss": 0.55 };
const PART_PV_PAR_COUP = window.PART_PV_PAR_COUP;
const PV_JOUEUR_PAR_DEFAUT = 45;

function pvJoueurRepere() {
    const joueurs = (window.PERSOS_JOUEURS_PARTIE || [])
        .filter(p => p && p.Camp !== "Ennemi" && parseInt(p.PV_Max) > 0);
    if (joueurs.length === 0) return PV_JOUEUR_PAR_DEFAUT;
    const total = joueurs.reduce((s, p) =>
        s + (parseInt(p.PV_Max) || 0) + (parseInt(p.Dev_Mod_PV) || 0), 0);
    return Math.max(10, Math.round(total / joueurs.length));
}

// Ce que coûte, en fatigue, un coup nu porté à sa pleine puissance autorisée.
// C'est cette valeur qui décide dans QUELLE tranche le coup brut a sa place :
// celle qu'il remplit tel quel, sans avoir à s'habiller de modificateurs pour
// atteindre son prix. Une créature a ainsi une frappe nue qu'elle peut se payer
// souvent, et ses tranches chères restent aux cartes riches.
function fatigueCoupPlein(monstre, palette) {
    const arme = ARME_PAR_ARCHETYPE[monstre.archetype] || "Arme polyvalente";
    const attaques = palette.filter(e => estAttaqueDeBase(e.Nom) && coutPC(e) > 0
                                         && !incompatibleAvecArme(e.Nom, arme));
    if (attaques.length === 0) return null;
    // La plus percutante des attaques que son arme autorise : c'est elle qui
    // atteint le plafond avec le moins d'exemplaires, donc elle qui fixe la
    // tranche où un coup nu tient tout seul.
    const attaque = attaques.reduce((a, b) => nombreFr(b.Valeur) > nombreFr(a.Valeur) ? b : a);
    const valeur = nombreFr(attaque.Valeur) || 2;
    const partPV = PART_PV_PAR_COUP[monstre.palier] || 0.45;
    const exemplaires = Math.max(1, Math.floor(pvJoueurRepere() * partPV / valeur));
    return exemplaires * coutPC(attaque) * 5;
}

window.PART_SOCLE = window.PART_SOCLE || {
    brute:       1.00,   // un coup nu : tout dans la puissance
    frappe:      0.60,
    faible:      0.50,   // la petite attaque du soutien (v260)
    soutien:     0.55,   // un soin de 2 PV ne soigne personne non plus
    soutienZone: 0.45,   // la zone soigne déjà plusieurs alliés
    defense:     0.55,   // bouclier, contre, absorption
    etat:        0.40,
    controle:    0.40,
    etalement:   0.35,
    zone:        0.30,   // la zone multiplie déjà les dégâts par le nombre de cibles
    persistance: 0.30
};
const PART_SOCLE = window.PART_SOCLE;

// Mots-clés qui identifient chaque famille d'effets dans la base. On ne
// travaille jamais sur des identifiants en dur : la base est éditable par
// Nico à tout moment, donc tout est reconnu par le NOM de l'effet, comme
// le fait déjà le moteur de combat.
const MOTS_CLES = {
    // La Distorsion mentale (ex-Mots de pouvoir) : les deux noms la désignent.
    attaque:     ["attaque", "distorsion", "mot de pouvoir", "mots de pouvoir"],
    soin:        ["soin", "guérison", "guerison", "bouclier", "purification", "absorption"],
    zone:        ["zone"],
    persistance: ["persistance"],
    etalement:   ["dot", "étalement", "etalement"],
    distance:    ["distance"],
    // "peur" et "provocation" sont des altérations mentales au même titre que les
    // autres : sans elles dans cette liste, elles échappaient à la limite de deux
    // altérations par carte et se retrouvaient, étant bon marché et sans
    // contrainte, sur près d'une carte sur deux.
    controle:    ["poussée", "poussee", "traction", "immobilisation", "bond", "étourdi", "etourdi", "peur", "provocation"],
    etat:        ["brûl", "brul", "glac", "électri", "electri", "poison", "empoison", "confusion", "saignement", "malédiction", "malediction", "aveugl"],

    // LES QUATRE ÉTATS QUI RONGENT, ET IL N'EN FAUT QU'UN PAR TECHNIQUE.
    //
    // Brûlé, Glacé, Électrifié, Empoisonnement : ce sont les quatre mêmes
    // choses dites de quatre façons — un effet qui s'installe sur la cible et
    // la grignote tour après tour. Les empiler ne rend pas la technique plus
    // dangereuse, seulement plus confuse : « brûle ET gèle ET électrocute ET
    // empoisonne » ne raconte rien, et dépense tout le budget de la carte à
    // dire quatre fois la même phrase. Une vraie technique a UNE signature.
    //
    // La règle existait déjà pour les trois premiers ; l'empoisonnement y
    // manquait, et se retrouvait donc en plus de n'importe lequel des autres.
    rongeur:     ["brûl", "brul", "glac", "électri", "electri", "poison", "empoison"]
};

const contient = (nom, liste) => {
    const n = (nom || "").toLowerCase();
    return liste.some(mot => n.includes(mot));
};

// ⚖️ règle Forge : parseFrenchFloat — la base stocke "1,5" et non "1.5".
function nombreFr(val) {
    if (val === undefined || val === null || val === "") return 0;
    const n = parseFloat(String(val).replace(",", "."));
    return isNaN(n) ? 0 : n;
}

// ⚖️ règle Forge : estUneAttaqueDeBase — une seule attaque de base par carte.
function estAttaqueDeBase(nom) {
    const n = (nom || "").toLowerCase();
    return n.includes("attaque magique") || n.includes("attaque légère") || n.includes("attaque legere")
        || n.includes("attaque lourde") || estDistorsionMonstre(n);
}

// La Distorsion mentale (ex-Mots de pouvoir), sous ses deux noms (app.js).
function estDistorsionMonstre(nom) {
    if (typeof window.estDistorsionMentale === "function") return window.estDistorsionMentale(nom);
    return /distorsion|pouvoir/i.test(String(nom || ""));
}

// ⚖️ règle Forge : getMaxStacks — combien de fois un effet peut être empilé.
function maxEmpilements(effet) {
    // (v431) Contre et Absorption : 2 crans au plus (25 %, puis 40 %).
    if (["contre", "absorption"].includes(String(effet.Nom || "").toLowerCase().trim())) return 2;
    const pBase = nombreFr(effet.Pourcent_Base);
    const pMax  = nombreFr(effet.Pourcent_Max);
    const val   = nombreFr(effet.Valeur);

    if (pBase > 0 && pMax > 0) return Math.floor(pMax / pBase);
    if (val > 0 && pMax > 0)   return Math.floor(pMax / val);
    if (pMax > 0 && pBase === 0 && val === 0) return Math.floor(pMax);

    if (["Persistance terrain", "Durée +", "Durée étalement dégâts", "DOT", "Illusion", "Magie du sang"].includes(effet.Nom)) return 1;   // (v518) Magie du sang, comme la Forge
    if (effet.Nom === "Initiative +") return 6;
    if (effet.Nom === "Zone") return 15;
    return 25;
}

// ⚖️ règle Forge : estIncompatibleAvecArme.
function incompatibleAvecArme(nomEffet, arme) {
    if (!arme || !nomEffet) return false;
    const nom = nomEffet.toLowerCase();
    const legere = nom.includes("attaque légère") || nom.includes("attaque legere");

    // (v518) Ténèbres suit l'Attaque Magique, comme dans la Forge : un sort ne se lance pas « sans arme ».
    const tenebres = typeof window.estSortDeClasse === "function" && window.estSortDeClasse(nom);
    if (arme === "Sans arme / Arme rp")  return tenebres || nom.includes("attaque magique") || estDistorsionMonstre(nom) || legere;
    if (arme === "Arme légère CAC")      return nom.includes("attaque lourde");
    if (arme === "Arme lourde CAC")      return legere;
    if (arme === "Arme polyvalente")     return legere;
    if (arme === "Arme légère Distance") return nom.includes("attaque lourde");
    if (arme === "Magie")                return nom.includes("attaque lourde") || legere;
    return false;
}

// ⚖️ règle Forge : un effet est une RACINE (posable seul) s'il est marqué
// "Action/Global" ; sinon c'est un modificateur, rangé dans l'un des quatre
// tiroirs Spatial / Physique / Magique / Duree.
const SLOTS_MODS = ["Spatial", "Physique", "Magique", "Duree"];

function estRacine(effet) {
    return effet.Type_Mecanique === "Action/Global" || effet.Type_Mecanique_2 === "Action/Global";
}
function estModificateur(effet) {
    return SLOTS_MODS.some(s => effet.Type_Mecanique === s || effet.Type_Mecanique_2 === s);
}
function tagDe(effet) {
    const m = effet.Modificateur;
    return (m && m !== "AUCUN") ? m.toUpperCase() : null;
}
function coutPC(effet) {
    return nombreFr(effet.Cout_PT);
}

// Lit la base des effets telle qu'elle est en mémoire, en normalisant les
// vieux libellés exactement comme le fait la Forge.
const TYPES_HERITES = {
    Degats: "Action/Global", Soin: "Action/Global", Defense: "Action/Global", Special: "Action/Global",
    Action: "Action/Global", Global: "Action/Global",
    Alteration: "Magique", Deplacement: "Spatial", Portee: "Spatial", Bonus: "Action/Global"
};
function normaliserType(type, defaut = "Aucun") {
    if (!type) return defaut;
    return TYPES_HERITES[type] || type;
}

window.paletteEffetsMonstres = function() {
    const cache = window.EFFETS_BDD_CACHE || {};
    // Un effet de classe (Ténèbres du Nécromancien) n'est pas pour les monstres.
    return Object.keys(cache)
        .filter(id => !(typeof window.effetReserveAUneClasse === "function"
                        && window.effetReserveAUneClasse(id, cache[id])))
        .map(id => {
        const d = cache[id];
        return {
            id,
            ...d,
            Type_Mecanique:   normaliserType(d.Type_Mecanique, "Action/Global"),
            Type_Mecanique_2: d.Type_Mecanique_2 ? normaliserType(d.Type_Mecanique_2) : "Aucun"
        };
    });
};

// =========================================================================
//  1. MIA_AFFINITES — quels effets cette créature peut-elle utiliser ?
// =========================================================================
//  Renvoie une note de 0 à 10 par NOM d'effet. 0 = la créature ne fera
//  jamais ça, 10 = c'est sa signature. L'algorithme s'en sert comme poids
//  de tirage : un effet à 0 n'est jamais pioché.
// =========================================================================

// Repli sans IA : notes déduites de l'archetype par mots-clés. Volontairement
// grossier, mais il garantit des techniques cohérentes même sans clé Gemini.
function affinitesParDefaut(monstre) {
    const arch = monstre.archetype || "";
    const cac = arch.includes("CAC") || arch.includes("TANK");
    const distance = arch.includes("DISTANCE");
    const magique = arch.includes("MAGE") || arch === "SOUTIEN";
    const soutien = arch === "SOUTIEN";
    const tank = arch.includes("TANK");

    const notes = {};
    window.paletteEffetsMonstres().forEach(eff => {
        const nom = eff.Nom || "";
        let note = 5;

        if (contient(nom, MOTS_CLES.distance))    note = distance ? 9 : (cac ? 0 : 4);
        // Une bête ou un guerrier ne lance pas d'incantation : sans cette mise à
        // zéro, un ours finissait par sortir une "Distorsion mentale".
        if (nom.toLowerCase().includes("attaque magique") || estDistorsionMonstre(nom))
                                                  note = magique ? 9 : 0;
        if (nom.toLowerCase().includes("attaque lourde")) note = tank ? 9 : (cac ? 7 : 0);
        if (contient(nom, ["attaque légère", "attaque legere"])) note = distance ? 8 : (cac ? 6 : 2);
        if (contient(nom, MOTS_CLES.soin))        note = soutien ? 9 : (tank ? 5 : 2);
        if (contient(nom, MOTS_CLES.controle))    note = tank ? 8 : 5;
        if (contient(nom, MOTS_CLES.persistance)) note = magique ? 8 : 2;

        // Les altérations élémentaires (brûlé, glacé, électrifié) supposent une
        // source magique : une bête ou un guerrier n'électrocute personne. Le
        // poison et le saignement, eux, restent crédibles pour un fauve.
        if (contient(nom, ["brûl", "brul", "glac", "électri", "electri"])) note = magique ? 8 : 0;
        if (contient(nom, ["poison", "empoison", "saignement"]))           note = magique ? 7 : 6;
        if (contient(nom, ["confusion", "malédiction", "malediction"]))    note = magique ? 8 : 1;
        // L'AVEUGLEMENT : du sable, une lumière crue, un nuage d'encre — rien
        // de nécessairement magique. Un tireur ou un fourbe s'en sert volontiers.
        if (contient(nom, ["aveugl"]))                                      note = (distance || cac) ? 7 : 5;
        // Garde-fou général : tout effet qui se dit "magique" reste l'apanage des
        // lanceurs de sorts. Sans cela, un ours se mettait à faire de la
        // "Traction magique", qui est bien un effet de contrôle mais d'origine
        // arcanique.
        if (nom.toLowerCase().includes("magique") && !magique)             note = Math.min(note, 1);
        if (nom.toLowerCase().includes("illusion")) note = magique ? 6 : 0;
        // LE REPLI : frapper puis décrocher. C'est le jeu d'un tireur ou d'un
        // soutien qui garde ses distances ; un tank, lui, reste au contact.
        if (nom.trim().toLowerCase() === "repli") note = (distance || soutien) ? 8 : (tank ? 1 : 5);

        notes[nom] = note;
    });
    return notes;
}

window.determinerAffinitesMonstre = async function(monstre) {
    const parDefaut = affinitesParDefaut(monstre);
    // Une IA du combat : la seconde clé (cles_gemini.js), à défaut la première.
    const cleGemini = typeof window.cleGemini === "function" ? window.cleGemini("combat") : localStorage.getItem("ivalis_GEMINI_API_KEY");
    const palette = window.paletteEffetsMonstres();
    if (!cleGemini || palette.length === 0) return parDefaut;

    // On n'envoie que le nom et une description courte : l'IA juge la
    // plausibilité thématique, pas l'équilibrage (c'est le rôle de l'algo).
    const listeEffets = palette
        .map(e => `- ${e.Nom}${e.Effet_Base ? " : " + String(e.Effet_Base).replace(/<[^>]*>/g, "").slice(0, 90) : ""}`)
        .join("\n");

    const promptSysteme = `Tu es MIA_AFFINITES, l'IA qui décide de ce dont une créature est CAPABLE dans un jeu de rôle médiéval-fantastique.

On te donne une créature et la liste de tous les effets de combat du jeu. Pour chaque effet, tu donnes une note de 0 à 10 :
- 0 = impossible pour cette créature (un ours ne tire pas de flèches, un squelette ne soigne pas).
- 1 à 4 = possible mais rare, hors de son style.
- 5 à 7 = plausible.
- 8 à 10 = c'est typiquement ce que fait cette créature.

Juge d'abord d'après son NOM (un ours, un mage noir et un archer n'ont rien en commun), puis d'après son rôle et sa puissance.
Sois tranché : mets vraiment des 0 à ce qui serait absurde, et vraiment des 9-10 à sa signature. Note TOUS les effets de la liste.`;

    const outils = [{
        functionDeclarations: [{
            name: "noterLesEffets",
            description: "Donne la note d'affinité de chaque effet pour cette créature.",
            parameters: {
                type: "OBJECT",
                properties: {
                    notes: {
                        type: "ARRAY",
                        description: "Une entrée par effet de la liste",
                        items: {
                            type: "OBJECT",
                            properties: {
                                effet: { type: "STRING", description: "Le nom exact de l'effet" },
                                note:  { type: "INTEGER", description: "Affinité de 0 à 10" }
                            },
                            required: ["effet", "note"]
                        }
                    }
                },
                required: ["notes"]
            }
        }]
    }];

    const description = `Créature : ${monstre.nom}
Rôle : ${monstre.archetype}
Puissance : ${monstre.palier}

Effets de combat existants :
${listeEffets}`;

    try {
        const res = await geminiCombat(cleGemini, JSON.stringify({
                systemInstruction: { parts: [{ text: promptSysteme }] },
                contents: [{ role: "user", parts: [{ text: description }] }],
                tools: outils,
                toolConfig: { functionCallingConfig: { mode: "ANY" } }
            }));

        const data = await res.json();
        const appel = data.candidates?.[0]?.content?.parts?.find(p => p.functionCall)?.functionCall;
        const notes = appel?.args?.notes;
        if (!Array.isArray(notes) || notes.length === 0) return parDefaut;

        // On part du repli et on écrase ce que l'IA a effectivement noté : un
        // effet oublié garde ainsi une note plausible au lieu de tomber à 0 et
        // de disparaître des tirages.
        const resultat = { ...parDefaut };
        notes.forEach(n => {
            const nom = (n.effet || "").trim();
            if (!nom) return;
            const exact = palette.find(e => (e.Nom || "").trim().toLowerCase() === nom.toLowerCase());
            if (exact) resultat[exact.Nom] = Math.max(0, Math.min(10, parseInt(n.note) || 0));
        });
        return resultat;

    } catch (e) {
        console.error("[MIA_AFFINITES] Notation impossible, repli sur les affinités par défaut :", e);
        return parDefaut;
    }
};

// =========================================================================
//  2. L'ALGORITHME DE FABRICATION DES TECHNIQUES
// =========================================================================

const entre = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

// Les "bouchons" : des effets sans couleur, sans tag et bon marché, que
// l'algorithme finit par choisir par défaut quand il cherche à dépenser son
// budget. Laissés libres, "Durée +" atterrissait sur deux cartes sur trois, et
// "Initiative +" sur 42 % des grosses cartes — au point de les rendre PLUS
// rapides que les petites frappes, soit exactement l'inverse du principe
// (une technique lourde doit être lente). On ne les emploie qu'en dernier
// recours, et sans les empiler.
const PLAFOND_BOUCHON = 2;
function estEffetBouchon(effet) {
    const n = (effet.Nom || "").toLowerCase();
    return n.startsWith("initiative +");
}

// ⚖️ règle Forge : "Durée +" est le SEUL effet que les menus de modificateurs
// excluent (renderSelectMenu : `e.Nom !== "Durée +"`). Il ne se pose jamais
// comme un mod ordinaire : il s'applique via les compteurs ⏳ (baseDuree pour
// l'action, modsDuree pour un sous-effet), au tarif de son Cout_PT par tour.
// Le poser dans `mods` ferait payer sa fatigue à la carte pour un effet que le
// moteur de combat ne reconnaîtrait même pas — c'est ainsi que le fait une
// vraie carte de joueur : { mods: {EFF_BRULE: 6}, modsDuree: {EFF_BRULE: 1} }.
function estDureePlus(effet) {
    const n = (effet.Nom || "").toLowerCase().trim();
    return n === "durée +" || n === "duree +";
}

// Tirage pondéré : un effet noté 9 sort neuf fois plus souvent qu'un noté 1,
// et un effet noté 0 ne sort jamais.
function tirerPondere(candidats, poidsDe) {
    const pesés = candidats.map(c => ({ c, p: Math.max(0, poidsDe(c)) })).filter(x => x.p > 0);
    if (pesés.length === 0) return null;
    const total = pesés.reduce((s, x) => s + x.p, 0);
    let tirage = Math.random() * total;
    for (const x of pesés) {
        tirage -= x.p;
        if (tirage <= 0) return x.c;
    }
    return pesés[pesés.length - 1].c;
}

// Une zone cohérente : une tache d'hexagones collés les uns aux autres et
// touchant le lanceur, exactement ce que l'éditeur de zone impose au joueur
// (⚖️ règle Forge : isConnectedToCenter). Sans mod Distance, la zone doit
// partir du centre (0,0), qui est la case du lanceur et n'est jamais incluse.
const VOISINS_HEX = [
    { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
    { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }
];

function genererZoneHexes(taille) {
    const choisis = [];
    const cle = h => `${h.q},${h.r}`;
    const pris = new Set(["0,0"]); // la case du lanceur ne fait pas partie de la zone

    // On part des six cases autour du lanceur, puis on étend de proche en
    // proche : la tache reste toujours connectée au centre.
    let frontiere = VOISINS_HEX.map(v => ({ q: v.q, r: v.r }));

    while (choisis.length < taille && frontiere.length > 0) {
        const i = Math.floor(Math.random() * frontiere.length);
        const hex = frontiere.splice(i, 1)[0];
        if (pris.has(cle(hex))) continue;

        pris.add(cle(hex));
        choisis.push(hex);
        VOISINS_HEX.forEach(v => {
            const voisin = { q: hex.q + v.q, r: hex.r + v.r };
            if (!pris.has(cle(voisin))) frontiere.push(voisin);
        });
    }
    return choisis;
}

// -------------------------------------------------------------------------
//  Le chantier d'une carte : on y pose une action de base, puis des mods,
//  en refusant tout ce qui violerait une règle de la Forge.
// -------------------------------------------------------------------------
function nouveauChantier(arme, rang) {
    // `rang` = la tranche visée, de 0 (petite frappe) à 5 (technique ultime).
    // Il pilote la RICHESSE de la carte : combien de mods différents elle a le
    // droit de porter, et jusqu'où un même effet peut être empilé. Sans ce
    // garde-fou, tout le budget des grosses cartes partait en empilements
    // absurdes ("Attaque Magique ×12") au lieu de combiner des effets.
    const r = Math.max(0, Math.min(5, rang || 0));
    return {
        arme,
        actions: [],
        tags: new Set(),
        maxModsDistincts: 2 + Math.round(r * 0.6),   // 2 mods en tranche 1, 5 en tranche 6
        plafondEmpilement: 3 + Math.round(r * 0.6)   // ×3 en tranche 1, ×6 en tranche 6
    };
}

function chantierContientMotCle(chantier, motCle) {
    return chantier.actions.some(act =>
        (act.baseEffet.Nom || "").toLowerCase().includes(motCle) ||
        act.modsEffets.some(m => (m.effet.Nom || "").toLowerCase().includes(motCle))
    );
}
function chantierAUneAttaque(chantier) {
    return chantier.actions.some(act => estAttaqueDeBase(act.baseEffet.Nom));
}

// ⚖️ règles Forge réunies : le seul point qui décide si un effet a le droit
// d'être posé sur la carte en cours de fabrication.
// (v518) ⚖️ LES RÈGLES DE LA FORGE ACTUELLE (competences.js), pour les techniques des monstres.
const estSoinDeBaseMonstre = (n) => { const x = String(n || "").toLowerCase(); return (x.includes("soin") || x.includes("guérison") || x.includes("guerison")) && !x.includes("bouclier"); };
const estAttaqueMagiqueMonstre = (n) => typeof window.estAttaqueElementaire === "function" && window.estAttaqueElementaire(n);
function actionADegatsMagiquesMonstre(act) {
    const n = ((act && act.baseEffet && act.baseEffet.Nom) || "").toLowerCase();
    return n.includes("attaque magique") || estDistorsionMonstre(n) || (typeof window.estSortDeClasse === "function" && window.estSortDeClasse(n));
}
// attaqueEncorePermise (competences.js) : deux Attaques Magiques au plus, d'éléments différents, et rien d'autre.
function deuxiemeAttaqueMagiquePermise(chantier, nomEffet) {
    const attaques = chantier.actions.filter(a => estAttaqueDeBase(a.baseEffet.Nom));
    if (!attaques.length) return true;
    if (!estAttaqueMagiqueMonstre(nomEffet) || !attaques.every(a => estAttaqueMagiqueMonstre(a.baseEffet.Nom)) || attaques.length >= 2) return false;
    const pris = new Set(attaques.map(a => a.element).filter(Boolean));
    return (window.ELEMENTS_MAGIQUES || []).some(el => !pris.has(el.id));
}
function effetAutorise(chantier, effet, commeMod) {
    const nom = (effet.Nom || "").toLowerCase();

    // La voie de la créature (v260) : une créature physique ne frappe qu'en
    // physique ; un mage d'intelligence n'a pas de Distorsion, un mage du
    // charisme pas d'Attaque Magique.
    if (!permisParLaVoie(chantier, effet)) return false;

    // Deux caractéristiques différentes au maximum sur une carte.
    const tag = tagDe(effet);
    if (tag && !chantier.tags.has(tag) && chantier.tags.size >= 2) return false;

    // Une seule attaque de base par carte — (v518) ⚖️ règle Forge : sauf une deuxième Attaque Magique, dans un autre
    // élément (attaqueEncorePermise, competences.js).
    if (estAttaqueDeBase(effet.Nom) && chantierAUneAttaque(chantier) && !deuxiemeAttaqueMagiquePermise(chantier, effet.Nom)) return false;
    // (v518) ⚖️ règle Forge : un seul soin par technique (socle ou sous-effet).
    if (estSoinDeBaseMonstre(effet.Nom) && chantier.actions.some(act => estSoinDeBaseMonstre(act.baseEffet.Nom))) return false;
    // (v518) ⚖️ règle Forge : Lumière et Magie du sang veulent une action à dégâts magiques.
    if (commeMod && (nom.startsWith("lumi") || nom.trim() === "magie du sang") && !actionADegatsMagiquesMonstre(chantier.actions[chantier.actions.length - 1])) return false;
    // (v518) ⚖️ règle Forge : la Distance — une arme polyvalente, à distance, la magie, ou un soin (distancePermiseSurAction).
    if (commeMod && effet.Nom === "Distance" && typeof window.distancePermiseSurAction === "function"
        && !window.distancePermiseSurAction(chantier.actions[chantier.actions.length - 1], chantier.arme)) return false;

    // L'arme du monstre interdit certaines attaques.
    if (incompatibleAvecArme(effet.Nom, chantier.arme)) return false;

    // L'empoisonnement a besoin d'une source de dégâts pour exister.
    if (nom.includes("poison") && !chantierAUneAttaque(chantier)) return false;

    // 🧟 PAS D'ÉTALEMENT DES DÉGÂTS CHEZ LES CRÉATURES (règle de Nico) : ni en
    // patron, ni en remplissage, ni en socle. Un monstre frappe d'un coup.
    if (nom.trim() === "dot" || nom.includes("étalement") || nom.includes("etalement")) return false;

    // Provocation force la cible à attaquer le lanceur : réservée aux joueurs,
    // un monstre ne peut jamais la lancer sur lui-même ni la poser sur un allié.
    if (nom.includes("provocation")) return false;

    // Poussée est incompatible avec les zones et l'étalement — (v518) ⚖️ règle Forge : sur la même ACTION (pas sur toute
    // la carte), comme NOMS_INCOMPATIBLES_POUSSEE dans competences.js.
    const incompatiblesPoussee = ["persistance terrain", "zone", "durée étalement dégâts"];
    const actionIci = chantier.actions[chantier.actions.length - 1];
    const actionPortePoussee = (act) => !!act && (/pouss/.test((act.baseEffet.Nom || "").toLowerCase()) || act.modsEffets.some(m => /pouss/.test((m.effet.Nom || "").toLowerCase())));
    if (commeMod && actionPortePoussee(actionIci) && (incompatiblesPoussee.includes(nom.trim()) || nom.includes("pouss"))) return false;
    if (commeMod && nom.includes("pouss") && actionIci && actionIci.modsEffets.some(m => incompatiblesPoussee.includes((m.effet.Nom || "").toLowerCase().trim()))) return false;

    // (v468) ⚖️ règle Forge : pas de Zone sur une action qui porte Contre ou Absorption, ni l'un ni l'autre sur une
    // action en Zone (l'action en cours : la dernière du chantier).
    if (commeMod) {
        const act = chantier.actions[chantier.actions.length - 1];
        const estCA = (n) => { const x = String(n || "").toLowerCase().trim(); return x === "contre" || x.includes("absorption") || x.includes("bouclier"); };   // (v513) le bouclier aussi
        if (act && nom.trim() === "zone" && (estCA(act.baseEffet && act.baseEffet.Nom) || act.modsEffets.some(m => estCA(m.effet.Nom)))) return false;
        if (act && estCA(nom) && act.modsEffets.some(m => (m.effet.Nom || "") === "Zone")) return false;
    }

    // ⚖️ règle Forge : pas de Persistance terrain sur un soin (la Zone, oui).
    if (commeMod && nom.includes("persistance")) {
        const act = chantier.actions[chantier.actions.length - 1];
        const base = ((act && act.baseEffet && act.baseEffet.Nom) || "").toLowerCase();
        if ((base.includes("soin") || base.includes("guérison") || base.includes("guerison")) && !base.includes("bouclier")) return false;
    }

    // ⚖️ règle Forge : pas de Persistance terrain sur un DOT. Des dégâts
    // étalés ne se reposent pas en nappe au sol : la carte choisit l'un ou
    // l'autre, jamais les deux (dans un sens comme dans l'autre).
    const estEtalement = (n) => n.trim() === "dot" || n.includes("étalement") || n.includes("etalement");
    const carteEtalee = chantier.actions.some(act =>
        estEtalement((act.baseEffet.Nom || "").toLowerCase()) ||
        act.modsEffets.some(m => estEtalement((m.effet.Nom || "").toLowerCase())));
    if (nom.includes("persistance") && carteEtalee) return false;
    if (estEtalement(nom) && chantierContientMotCle(chantier, "persistance")) return false;

    // 🧟 règle des monstres (Nico) : PAS DE TRACTION SUR UNE CARTE QUI FRAPPE
    // AU CONTACT. Une carte « au contact » n'a pas de Distance — l'arc d'un
    // archer, lui, ne donne AUCUNE portée à une créature (la portée d'arme vient
    // de l'équipement porté, qu'une créature n'a pas : voir porteeAvecArme,
    // moteur_effets.js). Dans les deux sens : pas de Traction si la carte frappe
    // déjà au contact, pas d'attaque sur une carte au contact qui porte déjà
    // une Traction.
    const auContact = !chantierContientMotCle(chantier, "distance");
    if (auContact && nom.includes("traction") && chantierAUneAttaque(chantier)) return false;
    if (auContact && estAttaqueDeBase(effet.Nom) && chantierContientMotCle(chantier, "traction")) return false;

    // Une illusion ne peut pas porter de zone — (v518) ⚖️ règle Forge : l'action qui porte l'Illusion.
    const actionPorteIllusion = (act) => !!act && (/illusion/.test((act.baseEffet.Nom || "").toLowerCase()) || act.modsEffets.some(m => /illusion/.test((m.effet.Nom || "").toLowerCase())));
    if (commeMod && nom === "zone" && actionPorteIllusion(chantier.actions[chantier.actions.length - 1])) return false;

    // Un même effet ne peut figurer qu'UNE SEULE FOIS sur une carte, quel que
    // soit son rôle. Sans cette règle on obtenait des aberrations à deux titres :
    // le même effet posé en trois actions séparées ("Bond ×5 / Bond ×5 / Bond
    // ×4"), et — parce que plusieurs effets de la base sont à la fois racine et
    // modificateur (Poussée, Traction magique) — le même effet compté une fois
    // comme mod et une fois comme socle sur la même carte. S'il en faut
    // davantage, on approfondit l'exemplaire déjà en place.
    const dejaSurLaCarte = chantier.actions.some(act =>
        act.baseEffet.Nom === effet.Nom ||
        act.modsEffets.some(m => m.effet.Nom === effet.Nom));
    if (dejaSurLaCarte && !(estAttaqueDeBase(effet.Nom) && !commeMod && deuxiemeAttaqueMagiquePermise(chantier, effet.Nom))) {
        // Seule exception : re-piocher le mod déjà posé sur l'action courante,
        // ce qui revient simplement à l'empiler d'un cran de plus.
        const action = chantier.actions[chantier.actions.length - 1];
        const estLeMemeModIci = commeMod && action &&
            action.modsEffets.some(m => m.effet.Nom === effet.Nom);
        if (!estLeMemeModIci) return false;
    }

    // --- Cohérence thématique (propre aux monstres, pas une règle de la Forge) ---
    // Une carte de soin/protection ne doit pas porter d'altération offensive :
    // ses cibles sont les alliés, et "Soin + Électrifié + Paralysie" reviendrait
    // à soigner quelqu'un en l'électrocutant. La règle ne s'applique qu'aux
    // cartes SANS attaque : une carte de pur contrôle, elle, reste légitime.
    if (commeMod && !chantierAUneAttaque(chantier)) {
        const carteDeSoutien = chantier.actions.some(act => contient(act.baseEffet.Nom, MOTS_CLES.soin));
        const modOffensif = contient(nom, MOTS_CLES.etat) || contient(nom, MOTS_CLES.controle);
        if (carteDeSoutien && modOffensif) return false;
    }

    // Sans ces garde-fous, l'algorithme dépense son budget en empilant des
    // familles d'effets sans rapport et produit des cartes fourre-tout du genre
    // "brûle + gèle + électrocute + empoisonne + paralyse". Une vraie technique
    // a UNE signature, pas sept.

    // UN SEUL ÉTAT QUI RONGE PAR TECHNIQUE — voir MOTS_CLES.rongeur.
    //
    // La règle porte sur TOUS les rôles, pas seulement sur les mods : ces quatre
    // effets sont des altérations, mais rien ne garantit qu'aucun ne devienne un
    // socle un jour, et la question « en ai-je déjà un ? » ne dépend pas de la
    // place qu'il occupe.
    //
    // ON COMPARE LES NOMS, PAS LEURS MORCEAUX. La version d'avant écartait
    // l'exemplaire déjà posé avec un `includes` sur le nom candidat — ça marchait
    // par chance tant que les quatre noms n'avaient aucune racine commune. Une
    // égalité dit ce qu'on veut vraiment dire : « le même effet, qu'on est en
    // train d'empiler d'un cran ».
    if (contient(nom, MOTS_CLES.rongeur)) {
        const dejaUnRongeur = chantier.actions.some(act =>
            (contient(act.baseEffet.Nom, MOTS_CLES.rongeur) && act.baseEffet.Nom !== effet.Nom) ||
            act.modsEffets.some(m => contient(m.effet.Nom, MOTS_CLES.rongeur)
                                     && m.effet.Nom !== effet.Nom));
        if (dejaUnRongeur) return false;
    }

    if (commeMod) {
        // Deux altérations d'état différentes au maximum : au-delà, la carte
        // devient illisible et ne raconte plus rien.
        if (contient(nom, MOTS_CLES.etat) || contient(nom, MOTS_CLES.controle)) {
            const nbEtats = new Set();
            chantier.actions.forEach(act => act.modsEffets.forEach(m => {
                if (contient(m.effet.Nom, MOTS_CLES.etat) || contient(m.effet.Nom, MOTS_CLES.controle)) {
                    nbEtats.add((m.effet.Nom || "").toLowerCase());
                }
            }));
            if (!nbEtats.has(nom) && nbEtats.size >= 2) return false;
        }

        // Nombre de modificateurs DIFFÉRENTS autorisés sur une action. Il monte
        // avec la tranche : une petite frappe porte un ou deux mods, une grosse
        // technique en combine davantage. C'est ce qui fait qu'une carte chère
        // est réellement plus RICHE, et pas seulement plus empilée.
        const action = chantier.actions[chantier.actions.length - 1];
        const plafond = chantier.maxModsDistincts || 4;
        if (action && action.modsEffets.length >= plafond &&
            !action.modsEffets.some(m => (m.effet.Nom || "").toLowerCase() === nom)) {
            return false;
        }
    }

    return true;
}

function poserAction(chantier, effetBase, count) {
    const act = {
        idInst: "ACT_" + Math.random().toString(36).substring(2, 9),
        baseEffet: effetBase,
        count: Math.max(1, count || 1),
        modsEffets: [],     // [{ effet, count, duree }]
        zoneHexes: [],
        baseDuree: 0
    };
    // ⚖️ règle Forge : une Attaque Magique est toujours liée à un élément —
    // celui d'une créature est tiré au sort.
    if (typeof window.estAttaqueElementaire === "function" && window.estAttaqueElementaire(effetBase.Nom)) {
        // (v518) ⚖️ règle Forge : une deuxième Attaque Magique prend un AUTRE élément que la première.
        const pris = new Set(chantier.actions.map(a => a.element).filter(Boolean));
        const els = (window.ELEMENTS_MAGIQUES || []).filter(el => !pris.has(el.id));
        if (els.length > 0) act.element = els[Math.floor(Math.random() * els.length)].id;
    }
    // (⚖️ règle Forge, v260 : la Distorsion mentale n'a plus d'état du
    // charisme lié — elle frappe brut, sans esquive ni parade.)
    chantier.actions.push(act);
    const tag = tagDe(effetBase);
    if (tag) chantier.tags.add(tag);
    return act;
}

function poserMod(chantier, act, effetMod, count) {
    const existant = act.modsEffets.find(m => m.effet.id === effetMod.id);
    if (existant) {
        existant.count = Math.min(maxEmpilements(effetMod), existant.count + (count || 1));
    } else {
        act.modsEffets.push({ effet: effetMod, count: Math.max(1, count || 1), duree: 0 });
    }
    const tag = tagDe(effetMod);
    if (tag) chantier.tags.add(tag);
}

// ⚖️ règle Forge : rafraichirForge — le coût en PC d'une carte, à l'identique.
// C'est lui qui détermine la fatigue (fatigue = plancher(PC × 5)), donc il ne
// doit jamais diverger de la Forge, sinon les cartes des monstres coûteraient
// autre chose que ce qu'elles affichent.
function diviseurEtalementMonstre(effet) {
    const m = /\/\s*([\d.,]+)/.exec(String((effet && effet.Cout_PT) || ""));
    const d = m ? parseFloat(m[1].replace(",", ".")) : NaN;
    // ⚖️ règle Forge : 1,3 pour tout le monde, plus si le grimoire le dit.
    return Math.max(1.3, d > 1 ? d : 0);
}

// (v465) ⚖️ règle Forge (v427) : la Persistance terrain coûte une valeur fixe (son Cout_PT) ou un % de tout le
// reste de la carte (Persistance_Cout_Mode « pourcent », Effets de combat). En %, elle ne coûte rien sur son action ;
// sa part s'ajoute à la fin, sur la carte entière — comme dans la Forge des héros (competences.js, rafraichirForge).
function pourcentPersistance(effet) {
    if (!effet || !contient(effet.Nom || "", MOTS_CLES.persistance) || typeof window.reglagesPersistance !== "function") return 0;
    const r = window.reglagesPersistance(effet);
    return r.coutEnPourcent ? Math.max(0, Number(r.coutPourcent) || 0) : 0;
}
function coutPCChantier(chantier, palette) {
    const effetDureePlus = palette.find(e => e.Nom === "Durée +");
    const coutDureePlus = effetDureePlus ? coutPC(effetDureePlus) : 5;

    let totalPC = 0, pctPersistance = 0;
    chantier.actions.forEach(act => {
        const pctBase = pourcentPersistance(act.baseEffet);
        pctPersistance = Math.max(pctPersistance, pctBase);
        let coutBase = pctBase ? 0 : coutPC(act.baseEffet) * act.count;
        let coutDuree = (act.baseDuree || 0) * coutDureePlus;
        let coutMods = 0;
        // (v427) Les cases de zone (leur coût) et le % de la 1re case payante.
        let coutZone = 0, pctZone = 0, coutPersistance = 0;
        let aEtalement = false;
        let diviseur = 1.3;
        // ⚖️ règle Forge : la ristourne de l'Étalement ne vaut que pour les
        // dégâts et les soins — ni la Zone, ni la Distance, ni les effets associés.
        const soigne = (nom) => { const n = (nom || "").toLowerCase();
            return (n.includes("soin") || n.includes("guérison") || n.includes("guerison")) && !n.includes("bouclier"); };
        const etalable = (nom) => estAttaqueDeBase(nom) || soigne(nom);
        let coutEtalable = etalable(act.baseEffet.Nom) ? coutBase + coutDuree : 0;

        act.modsEffets.forEach(m => {
            const nom = m.effet.Nom || "";
            let coutCeMod = 0;
            if (nom === "Zone") {
                // Le premier hexagone est offert.
                const taille = act.zoneHexes.length > 0 ? act.zoneHexes.length : m.count;
                // (v427) Nico : « Zone (avec un % pour la première zone, puis
                // des fixes. 1 / 2 / 3 / 4 / 5 et +) » — ⚖️ règle Forge :
                // palier par palier (coutCasesZone, app.js) ; le % de la 2e
                // case (v429 : la 1re est offerte) se compte après, sur le reste de l'action.
                const payantes = Math.max(0, taille - 1);
                const z = typeof window.coutCasesZone === "function"
                    ? window.coutCasesZone(m.effet, payantes, coutPC(m.effet))
                    : { fixe: coutPC(m.effet) * payantes, pct: 0 };
                coutCeMod = z.fixe;
                coutZone += z.fixe;
                pctZone = z.pct;
            } else if (nom === "DOT" || nom === "Durée étalement dégâts") {
                aEtalement = true;
                // ⚖️ règle Forge : 1,3, ou plus si le grimoire le dit
                // (« Cout / 1.x »), comme dans la Forge (diviseurEtalement).
                diviseur = diviseurEtalementMonstre(m.effet);
            } else if (pourcentPersistance(m.effet)) {
                pctPersistance = Math.max(pctPersistance, pourcentPersistance(m.effet));
            } else {
                coutCeMod = coutPC(m.effet) * m.count;
            }
            coutCeMod += (m.duree || 0) * coutDureePlus;
            // (v466) ⚖️ règle Forge : le % de la 2e case de zone ne s'applique pas à la Persistance.
            if (contient(nom, MOTS_CLES.persistance)) coutPersistance += coutCeMod;
            coutMods += coutCeMod;
            if (etalable(nom)) coutEtalable += coutCeMod;
        });

        // (v427) ⚖️ règle Forge : la 1re case payante en % — ce % du reste de
        // l'action, avant la ristourne de l'étalement ; elle ne s'étale pas.
        if (pctZone > 0) {
            const coutPremiere = (coutBase + coutDuree + coutMods - coutZone - coutPersistance) * pctZone / 100;
            coutMods += coutPremiere;
            coutZone += coutPremiere;
        }

        let coutAction = coutBase + coutDuree + coutMods;
        if (aEtalement) coutAction = (coutAction - coutEtalable) + coutEtalable / diviseur;
        totalPC += coutAction;
    });
    if (pctPersistance > 0) totalPC += totalPC * pctPersistance / 100;
    return totalPC;
}
window.coutPCChantierMonstre = (chantier, palette) => coutPCChantier(chantier, palette || window.paletteEffetsMonstres());
// (v518) Pour les bancs : les règles d'une technique de monstre, celles de la Forge actuelle.
window.REGLES_TECHNIQUES_MONSTRES = { effetAutorise, nouveauChantier, poserAction, poserMod, maxEmpilements };

// ⚖️ règle Forge : initiative = ce qui reste de 100 après la fatigue, plus les
// bonus d'Initiative + et le remboursement des effets hors initiative — la
// MÊME liste que la Forge (window.MOTS_HORS_INITIATIVE, competences.js) :
// Absorption, Contre, Aveuglement, Brûlure, Empoisonnement, Glacé,
// Électrifié, Peur, Confusion.
const MOTS_HORS_INITIATIVE = ["absorption", "contre", "aveugl", "brûl", "brul", "empoison",
                              "glac", "électrifi", "electrifi", "peur", "confusion"];
const horsInitiative = (nom) => MOTS_HORS_INITIATIVE.some(mot => (nom || "").toLowerCase().includes(mot));
function initiativeChantier(chantier, palette, fatigue) {
    let bonus = 0;
    chantier.actions.forEach(act => {
        const nomBase = (act.baseEffet.Nom || "").toLowerCase();
        if (act.baseEffet.Nom === "Initiative +") {
            bonus += act.count * ((nombreFr(act.baseEffet.Valeur) || 8) + coutPC(act.baseEffet) * 5);
        }
        if (horsInitiative(nomBase)) bonus += coutPC(act.baseEffet) * act.count * 5;

        act.modsEffets.forEach(m => {
            const nomMod = (m.effet.Nom || "").toLowerCase();
            if (m.effet.Nom === "Initiative +") {
                bonus += m.count * ((nombreFr(m.effet.Valeur) || 8) + coutPC(m.effet) * 5);
            }
            if (horsInitiative(nomMod)) bonus += coutPC(m.effet) * m.count * 5;
        });
    });
    return Math.max(0, 100 - fatigue) + bonus;
}

const fatigueDe = (chantier, palette) => Math.floor(coutPCChantier(chantier, palette) * 5);

// -------------------------------------------------------------------------
//  Fabrication d'UNE carte : un patron impose le squelette, puis on remplit
//  jusqu'à tomber dans la tranche de fatigue visée.
// -------------------------------------------------------------------------
function fabriquerCarte(monstre, affinites, patron, tranche, palette, rang, preference) {
    const arme = ARME_PAR_ARCHETYPE[monstre.archetype] || "Arme polyvalente";
    const fatigueMax = parseInt(monstre.fatigueMax) || 100;
    const fatigueMin = Math.max(1, Math.round(tranche[0] / 100 * fatigueMax));
    const fatigueCible = Math.max(fatigueMin, Math.round(entre(tranche[0], tranche[1]) / 100 * fatigueMax));
    const fatiguePlafond = Math.round(tranche[1] / 100 * fatigueMax);

    const note = eff => (affinites[eff.Nom] !== undefined ? affinites[eff.Nom] : 5);
    const chantier = nouveauChantier(arme, rang);
    chantier.voie = monstre.voie || null;
    chantier.preference = preference || null;

    const racines = palette.filter(e => estRacine(e));
    const mods    = palette.filter(e => estModificateur(e) && !estDureePlus(e));
    const effetDureePlus = palette.find(e => estDureePlus(e));
    const coutDureePlus = effetDureePlus ? coutPC(effetDureePlus) : 5;
    // ⚖️ règle Forge : le compteur ⏳ est plafonné par getMaxStacks("Durée +").
    const maxDuree = effetDureePlus ? maxEmpilements(effetDureePlus) : 1;

    // --- 1. L'action de base, choisie selon le patron ---
    // (v260) Le soutien d'un soutien : un VRAI soin pour « soutien » et
    // « soutienZone » ; un bouclier, un contre ou une absorption pour
    // « defense ». Le soutien d'un tank (patron « soutien ») garde, faute de
    // soin à son goût, tout ce qui protège.
    const veutSoin = PATRONS_DE_SOUTIEN.includes(patron);
    const MOTS_DEFENSE = ["bouclier", "contre", "absorption"];
    const estVraiSoin = (n) => contient(n, ["soin", "guérison", "guerison"]) && !contient(n, MOTS_DEFENSE);
    const soutienDuSoutien = monstre.archetype === "SOUTIEN";
    const socleVoulu = (e) => patron === "defense" ? contient(e.Nom, MOTS_DEFENSE)
        : (patron === "soutien" || patron === "soutienZone") ? (soutienDuSoutien ? estVraiSoin(e.Nom) : contient(e.Nom, MOTS_CLES.soin))
        : !contient(e.Nom, MOTS_CLES.soin);
    let candidatsBase = racines.filter(e => {
        if (!effetAutorise(chantier, e, false)) return false;
        const estIllusion = (e.Nom || "").toLowerCase().includes("illusion");
        if (estIllusion) return false;             // trop particulier pour une génération automatique
        return socleVoulu(e);
    });
    // Sans le socle voulu (un grimoire sans Soin ni Contre) : ce qui soigne ou protège.
    if (veutSoin && candidatsBase.length === 0) {
        candidatsBase = racines.filter(e => effetAutorise(chantier, e, false)
            && !(e.Nom || "").toLowerCase().includes("illusion") && contient(e.Nom, [...MOTS_CLES.soin, "contre"]));
    }
    // Les patrons offensifs veulent une vraie attaque comme socle.
    if (!veutSoin) {
        const attaques = candidatsBase.filter(e => estAttaqueDeBase(e.Nom));
        if (attaques.length > 0) candidatsBase = attaques;
    }
    if (candidatsBase.length === 0) candidatsBase = racines.filter(e => effetAutorise(chantier, e, false));
    if (candidatsBase.length === 0) return null;

    // Un socle dont le coût seul dépasse déjà le plafond de la tranche condamne
    // la carte d'avance : "Bouclier magique" vaut à lui seul 50 de fatigue, ce
    // qui déborde une tranche basse. On ne garde que les socles abordables —
    // sauf si aucun ne l'est, auquel cas on laisse faire et l'ajustement final
    // s'en chargera.
    const abordables = candidatsBase.filter(e => coutPC(e) * 5 <= fatiguePlafond);
    if (abordables.length > 0) candidatsBase = abordables;

    const effetBase = tirerPondere(candidatsBase, note) || candidatsBase[0];
    const action = poserAction(chantier, effetBase, 1);

    // --- 1 ter. LES SOINS COMBINÉS ET LE MÉLANGE DE PROTECTIONS (v260) ---
    // Un soin du soutien porte souvent une Purification ; une protection, un
    // second rempart d'une autre sorte (bouclier et absorption, contre et
    // bouclier…). Seulement si la tranche peut se l'offrir.
    const secondeAction = (filtre, chance) => {
        if (Math.random() >= chance) return;
        const choix = racines.filter(e => filtre(e) && effetAutorise(chantier, e, false) && coutPC(e) > 0);
        const second = tirerPondere(choix, note) || choix[0];
        if (!second) return;
        const tagsAvant = new Set(chantier.tags);
        const act = poserAction(chantier, second, 1);
        if (fatigueDe(chantier, palette) > fatiguePlafond) {
            chantier.actions = chantier.actions.filter(a => a !== act);
            chantier.tags = tagsAvant;
        }
    };
    if (monstre.archetype === "SOUTIEN" && (patron === "soutien" || patron === "soutienZone")) {
        secondeAction(e => contient(e.Nom, ["purification"]), patron === "soutien" ? 0.65 : 0.35);
    }
    if (monstre.archetype === "SOUTIEN" && patron === "defense") {
        secondeAction(e => contient(e.Nom, MOTS_DEFENSE) && e.Nom !== effetBase.Nom, 0.45);
    }

    // --- 1 bis. Le repli après la frappe ---
    // Une créature qui garde ses distances (tireur, mage à distance, soutien)
    // pose parfois un Repli juste après son attaque : elle frappe, puis
    // décroche. Seulement si la tranche peut se l'offrir — sinon on le retire.
    const gardeSesDistances = /DISTANCE|SOUTIEN/.test(monstre.archetype || "");
    const effetRepli = racines.find(e => (e.Nom || "").trim().toLowerCase() === "repli");
    if (effetRepli && gardeSesDistances && patron !== "soutien" && patron !== "brute"
        && estAttaqueDeBase(effetBase.Nom)
        && effetAutorise(chantier, effetRepli, false) && Math.random() < 0.35) {
        const tagsAvant = new Set(chantier.tags);
        const actionRepli = poserAction(chantier, effetRepli, 1);
        if (fatigueDe(chantier, palette) > fatiguePlafond) {
            chantier.actions = chantier.actions.filter(a => a !== actionRepli);
            chantier.tags = tagsAvant;   // sa caractéristique ne doit pas rester comptée
        }
    }

    // --- 2. Les mods imposés par le patron ---
    const trouverMod = (motsCles) => {
        const trouves = mods.filter(m => contient(m.Nom, motsCles) && effetAutorise(chantier, m, true));
        return tirerPondere(trouves, note);
    };

    // Un mod de patron ne doit jamais faire sauter le plafond de la tranche :
    // une petite créature ne peut pas s'offrir une persistance de terrain sur
    // sa carte la moins chère. On pose, on vérifie, on retire si ça déborde.
    const poserSiTientDansLaTranche = (mod, count) => {
        if (!mod) return false;
        poserMod(chantier, action, mod, count);
        if (fatigueDe(chantier, palette) > fatiguePlafond) {
            action.modsEffets = action.modsEffets.filter(x => x.effet.id !== mod.id);
            return false;
        }
        return true;
    };

    // (v465) La persistance d'abord : la zone se taille ensuite dans ce qui reste de la tranche (avant, la zone
    // prenait toute la place et la persistance, posée après, sautait presque toujours).
    const modPersistance = patron === "persistance" ? trouverMod(MOTS_CLES.persistance) : null;
    if (modPersistance) poserMod(chantier, action, modPersistance, 1);
    if (patron === "zone" || patron === "persistance" || patron === "soutienZone") {
        const modZone = trouverMod(MOTS_CLES.zone);
        if (modZone) {
            // Taille TIRÉE AU SORT autour d'une valeur qui monte avec la tranche,
            // puis rabotée si la tranche ne suit pas. Une taille simplement
            // "poussée au maximum" donnait des zones toutes identiques (6 hex à
            // chaque fois) : c'est le contraire d'organique.
            const ampleur = 2 + Math.round((rang || 0) * 0.8);        // 2 → 6 selon la tranche
            let taille = Math.max(2, Math.min(12, entre(ampleur - 1, ampleur + 3)));

            while (taille >= 2) {
                action.modsEffets = action.modsEffets.filter(x => x.effet.id !== modZone.id);
                action.zoneHexes = genererZoneHexes(taille);
                poserMod(chantier, action, modZone, action.zoneHexes.length);
                if (fatigueDe(chantier, palette) <= fatiguePlafond) break;
                taille--;
            }
            if (taille < 2) {
                action.modsEffets = action.modsEffets.filter(x => x.effet.id !== modZone.id);
                action.zoneHexes = [];
            }
        }
    }
    // (v465) Sans zone, pas de terrain : la persistance s'en va ; trop chère même avec la plus petite zone, aussi.
    if (modPersistance && (!(action.zoneHexes && action.zoneHexes.length) || fatigueDe(chantier, palette) > fatiguePlafond))
        action.modsEffets = action.modsEffets.filter(x => x.effet.id !== modPersistance.id);
    if (patron === "etalement")   poserSiTientDansLaTranche(trouverMod(MOTS_CLES.etalement), 1);
    if (patron === "etat")        poserSiTientDansLaTranche(trouverMod(MOTS_CLES.etat), 1);
    if (patron === "controle")    poserSiTientDansLaTranche(trouverMod(MOTS_CLES.controle), 1);

    // Un tireur garde ses distances : ses cartes portent presque toujours Distance.
    const estTireur = (monstre.archetype || "").includes("DISTANCE");
    if (estTireur && !chantierContientMotCle(chantier, "distance")) {
        poserSiTientDansLaTranche(trouverMod(MOTS_CLES.distance), 1);
    }

    // --- 2 bis. LA PUISSANCE DU SOCLE ---
    // Les modificateurs habillent la carte ; c'est le socle qui la rend
    // dangereuse. On lui réserve donc sa part de la tranche AVANT le
    // remplissage, sinon il reste à un seul exemplaire et la carte, si belle
    // soit-elle sur le papier, inflige deux dégâts. Le curseur d'empilement de
    // richesse ne s'applique pas ici : le socle est justement le seul effet
    // qu'une créature a le droit de marteler, comme un joueur qui monte son
    // attaque à ×12 sur sa grosse carte.
    const carteBrute = (patron === "brute");
    const coutSocle = coutPC(effetBase) * 5;
    // Plafond de puissance du socle, exprimé en nombre d'exemplaires. Il vaut
    // pour toute la fabrication, y compris les rattrapages de fin : une carte
    // qui n'arrive pas à remplir sa tranche doit s'enrichir, pas frapper plus
    // fort que ne l'autorise la stature de la créature.
    let plafondPuissance = maxEmpilements(effetBase);
    {
        const valeurUnitaire = nombreFr(effetBase.Valeur);
        const compteDansLesDegats = estAttaqueDeBase(effetBase.Nom) || contient(effetBase.Nom, MOTS_CLES.soin);
        if (compteDansLesDegats && valeurUnitaire > 0) {
            const partPV = PART_PV_PAR_COUP[monstre.palier] || 0.45;
            plafondPuissance = Math.min(plafondPuissance,
                Math.max(1, Math.floor(pvJoueurRepere() * partPV / valeurUnitaire)));
        }
    }
    if (coutSocle > 0) {
        const fatigueMods = Math.max(0, fatigueDe(chantier, palette) - coutSocle);
        const partSocle = PART_SOCLE[patron] !== undefined ? PART_SOCLE[patron] : 0.4;
        // Une brute prend tout ce que la tranche autorise, les autres leur part.
        const budget = carteBrute
            ? (fatiguePlafond - fatigueMods)
            : Math.min(fatiguePlafond - fatigueMods, fatigueCible * partSocle);
        const vise = Math.floor(budget / coutSocle);
        action.count = Math.max(1, Math.min(plafondPuissance, vise));
        while (action.count > 1 && fatigueDe(chantier, palette) > fatiguePlafond) action.count--;
    }

    // --- 3. Remplissage jusqu'à la tranche visée ---
    // On ajoute des mods compatibles tant qu'on est sous la cible, en
    // s'interdisant tout ce qui ferait dépasser le plafond de la tranche.
    // Une brute n'ajoute rien tant qu'elle tient dans sa tranche : c'est un coup
    // nu. Si le plafond de puissance l'a laissée sous le plancher, elle se
    // rattrape avec le strict minimum de modificateurs pour y entrer.
    const cibleRemplissage = carteBrute ? fatigueMin : fatigueCible;
    let garde = 0;
    while (fatigueDe(chantier, palette) < cibleRemplissage && garde < 40) {
        garde++;
        const budgetRestant = (cibleRemplissage - fatigueDe(chantier, palette)) / 5;

        const candidats = mods.filter(m => {
            if (!effetAutorise(chantier, m, true)) return false;
            if (m.Nom === "Zone" || contient(m.Nom, MOTS_CLES.persistance)) return false; // déjà gérés par le patron
            const dejaPose = action.modsEffets.find(x => x.effet.id === m.id);
            // Plafond d'empilement propre à la tranche, en plus du plafond de la
            // base : c'est lui qui empêche les "Critique + ×6" systématiques.
            const plafond = estEffetBouchon(m)
                ? PLAFOND_BOUCHON
                : Math.min(maxEmpilements(m), chantier.plafondEmpilement);
            if (dejaPose && dejaPose.count >= plafond) return false;
            return coutPC(m) > 0 && coutPC(m) <= budgetRestant + 0.5;
        });

        // Avant d'ajouter encore un effet, on peut prolonger d'un tour un effet
        // déjà posé qui a une durée (Brûlé, Glacé, Empoisonnement...). C'est le
        // bouton ⏳ de la Forge, et c'est ce que fait une vraie carte de joueur
        // plutôt que d'empiler un effet de plus.
        if (coutDureePlus > 0 && coutDureePlus <= budgetRestant && Math.random() < 0.35) {
            const prolongeables = action.modsEffets.filter(m =>
                (m.duree || 0) < maxDuree && nombreFr(m.effet.Tours) > 0);
            if (prolongeables.length > 0) {
                const cible = prolongeables[Math.floor(Math.random() * prolongeables.length)];
                cible.duree = (cible.duree || 0) + 1;
                if (fatigueDe(chantier, palette) > fatiguePlafond) cible.duree -= 1;
                else continue;
            }
        }

        if (candidats.length === 0) break;

        const candidatsColores = candidats.filter(m => !estEffetBouchon(m));
        const pool = candidatsColores.length > 0 ? candidatsColores : candidats;

        // On privilégie un effet PAS ENCORE présent : la carte gagne en largeur
        // avant de gagner en profondeur.
        const inedits = pool.filter(m => !action.modsEffets.some(x => x.effet.id === m.id));
        const mod = tirerPondere(inedits.length > 0 ? inedits : pool, note);
        if (!mod) break;

        const avant = fatigueDe(chantier, palette);
        poserMod(chantier, action, mod, 1);
        // Un mod qui fait sauter le plafond est retiré : la tranche prime.
        if (fatigueDe(chantier, palette) > fatiguePlafond) {
            const entree = action.modsEffets.find(x => x.effet.id === mod.id);
            if (entree.count > 1) entree.count -= 1;
            else action.modsEffets = action.modsEffets.filter(x => x.effet.id !== mod.id);
            if (fatigueDe(chantier, palette) === avant) break; // rien ne rentre plus
        }
    }

    // Dernier ajustement : si on est encore sous le plancher, on empile
    // l'action de base elle-même, qui n'a pas de plafond de compatibilité.
    garde = 0;
    const plafondBase = carteBrute
        ? plafondPuissance
        : Math.min(plafondPuissance, chantier.plafondEmpilement);
    while (fatigueDe(chantier, palette) < fatigueMin && garde < 30) {
        garde++;
        if (action.count >= plafondBase) break;
        action.count++;
        if (fatigueDe(chantier, palette) > fatiguePlafond) { action.count--; break; }
    }

    // Toujours sous le plancher ? C'est que les mods disponibles sont épuisés :
    // la limite de 2 caractéristiques ferme la porte aux mods étrangers, et
    // l'action de base a atteint son plafond d'empilement. La Forge permet
    // justement de poser PLUSIEURS actions sur une même carte — c'est ainsi
    // qu'un joueur construit une grosse technique, et c'est ce qu'on fait ici.
    garde = 0;
    while (fatigueDe(chantier, palette) < fatigueMin && garde < 6) {
        garde++;
        // Une seconde action ouvre la porte aux effets qui ne sont jamais des
        // socles offensifs (Bond, Initiative +, Illusion) : c'est là qu'ils
        // trouvent naturellement leur place, comme sur une carte de joueur.
        const candidatsSecondaires = racines.filter(e =>
            effetAutorise(chantier, e, false) && coutPC(e) > 0
        );
        if (candidatsSecondaires.length === 0) break;

        // Même règle que pour les mods : un bouchon ne sert que si rien d'autre
        // ne peut porter la carte.
        const secondairesColores = candidatsSecondaires.filter(e => !estEffetBouchon(e));
        const secondaire = tirerPondere(
            secondairesColores.length > 0 ? secondairesColores : candidatsSecondaires, note);
        if (!secondaire) break;

        const avant = fatigueDe(chantier, palette);
        const actionSecondaire = poserAction(chantier, secondaire, 1);
        if (fatigueDe(chantier, palette) > fatiguePlafond) {
            chantier.actions = chantier.actions.filter(a => a !== actionSecondaire);
            break;
        }
        // Puis on l'empile tant que la tranche le permet.
        const plafondSecondaire = estEffetBouchon(secondaire)
            ? PLAFOND_BOUCHON
            : Math.min(maxEmpilements(secondaire), chantier.plafondEmpilement);
        while (fatigueDe(chantier, palette) < fatigueMin && actionSecondaire.count < plafondSecondaire) {
            actionSecondaire.count++;
            if (fatigueDe(chantier, palette) > fatiguePlafond) { actionSecondaire.count--; break; }
        }
        if (fatigueDe(chantier, palette) === avant) break; // plus rien ne bouge
    }

    // DERNIER RECOURS : les plafonds d'empilement ne sont qu'un confort de
    // lisibilité, alors que la tranche de fatigue est une règle du jeu. Sur les
    // très grosses cartes d'un Élite ou d'un Boss, tout se ligue pour bloquer
    // (limite de 2 caractéristiques, une seule attaque de base, plafonds de
    // richesse) et la carte reste sous son plancher. On relâche alors les
    // plafonds, effet par effet, jusqu'à atteindre la tranche : mieux vaut une
    // carte un peu plus empilée qu'une carte hors de sa tranche.
    garde = 0;
    while (fatigueDe(chantier, palette) < fatigueMin && garde < 60) {
        garde++;
        const avant = fatigueDe(chantier, palette);

        for (const act of chantier.actions) {
            if (fatigueDe(chantier, palette) >= fatigueMin) break;

            // On approfondit d'abord les mods déjà posés, puis l'action elle-même.
            for (const m of act.modsEffets) {
                if (fatigueDe(chantier, palette) >= fatigueMin) break;
                if (m.count >= maxEmpilements(m.effet)) continue;
                m.count++;
                if (fatigueDe(chantier, palette) > fatiguePlafond) { m.count--; }
            }
            // Ici, et seulement ici, le plafond de puissance cède un peu : la
            // tranche de fatigue est une règle du jeu, le plafond n'est qu'un
            // garde-fou d'équilibrage. On lui accorde 20 % de marge pour ne pas
            // laisser une carte saturée finir sous son plancher.
            // La marge de 20 % ne franchit jamais le plafond d'empilement de la
            // Forge : c'est une règle du jeu, pas un réglage d'équilibrage.
            const plafondAct = (act === action)
                ? Math.min(maxEmpilements(act.baseEffet), Math.ceil(plafondPuissance * 1.2))
                : maxEmpilements(act.baseEffet);
            if (act.count < plafondAct) {
                act.count++;
                if (fatigueDe(chantier, palette) > fatiguePlafond) act.count--;
            }
        }

        if (fatigueDe(chantier, palette) === avant) break; // vraiment plus rien à gagner
    }

    const fatigue = fatigueDe(chantier, palette);
    if (fatigue <= 0) return null;

    return {
        chantier,
        fatigue,
        initiative: initiativeChantier(chantier, palette, fatigue),
        coutPC: coutPCChantier(chantier, palette),
        patron
    };
}

// Traduit un chantier en document Firestore, au format exact de la Forge.
function chantierVersDocument(carte, nom, arme, palette) {
    const composants = {
        actions: carte.chantier.actions.map(act => {
            const mods = {};
            const modsDuree = {};
            act.modsEffets.forEach(m => {
                mods[m.effet.id] = m.count;
                if (m.duree > 0) modsDuree[m.effet.id] = m.duree;
            });
            return {
                idInst: act.idInst,
                baseEffetId: act.baseEffet.id,
                count: act.count,
                mods,
                zoneHexes: act.zoneHexes || [],
                baseDuree: act.baseDuree || 0,
                modsDuree,
                ...(act.element ? { element: act.element } : {})
            };
        })
    };

    // ⚖️ règle Forge : compilerEffetsTexte — c'est ce tableau que la carte
    // affiche dans le panneau de combat.
    // ⚖️ règle Forge : les tours ajoutés au bouton ⏳ sont écrits à la suite de la
    // description, dans le même violet que sur une carte de joueur.
    const marqueurDuree = (tours) => tours > 0
        ? ` <span style="color:#9333ea;">(+ ⏳ ${tours} Trs)</span>`
        : "";

    const effetsCompiles = [];
    carte.chantier.actions.forEach(act => {
        const el = act.element && typeof window.elementMagique === "function" ? window.elementMagique(act.element) : null;
        effetsCompiles.push({
            nom: act.baseEffet.Nom,
            desc: texteEffet(act.baseEffet, act.count) + marqueurDuree(act.baseDuree || 0)
                + (el ? ` · ${el.icone} ${el.nom}` : ""),
            isMod: false
        });
        // ⚖️ règle Forge : l'état de l'élément, 5 % offerts.
        // (L'Arcane n'a pas d'état : rien d'offert, v267.)
        if (el && el.etat) effetsCompiles.push({ nom: el.etat, desc: `${window.CHANCE_ELEMENT_OFFERTE || 5}% de chance (offert)`, isMod: true });
        act.modsEffets.forEach(m => {
            if (m.effet.Nom === "Zone") {
                const taille = act.zoneHexes.length > 0 ? act.zoneHexes.length : m.count;
                effetsCompiles.push({ nom: "Zone", desc: `${taille} hexagone(s)`, isMod: true, isZone: true });
            } else {
                effetsCompiles.push({
                    nom: m.effet.Nom,
                    desc: texteEffet(m.effet, m.count, m.duree) + marqueurDuree(m.duree || 0),
                    isMod: true
                });
            }
        });
    });

    return {
        Nom: nom,
        Arme: arme,
        Element: (() => {
            const a = carte.chantier.actions.find(x => x.element);
            const el = a && typeof window.elementMagique === "function" ? window.elementMagique(a.element) : null;
            return el ? el.nom : "Aucun";
        })(),
        Fatigue: carte.fatigue,
        Initiative: carte.initiative,
        Cout_PC: Math.round(carte.coutPC * 100) / 100,
        Effets_Compiles: effetsCompiles,
        Composants: composants,
        Genere_Par: "MIA_TECHNIQUES",
        Patron: carte.patron,
        Date_Creation: new Date().toISOString()
    };
}

// ⚖️ règle Forge : formatterTexteEffet — la description d'un effet empilé, mot
// pour mot comme la Forge l'écrit sur une carte de joueur. La copie précédente
// escamotait le cas des effets qui portent À LA FOIS un pourcentage et une
// valeur — Poussée (10 %, 2 hexagones) et Traction magique (15 %, 3 hexagones),
// les deux seuls de la base : le remplacement de la valeur retombait sur le
// premier nombre du texte, c'est-à-dire le pourcentage qu'on venait d'écrire.
// "10 % de chance de pousser de 2 hexagones" devenait "2 % de chance", et la
// traction "6 %". Le lookahead (?!\s*%) protège le pourcentage, exactement
// comme dans la Forge.
function texteEffet(effet, empilements, crans) {
    // L'Étalement dit son diviseur, comme dans la Forge : ses tours, ⏳ compris.
    const nomEtal = (effet.Nom || "").toLowerCase().trim();
    if (nomEtal === "dot" || nomEtal.includes("étalement") || nomEtal.includes("etalement")) {
        const tours = Math.max(2, Math.round(nombreFr(effet.Tours) || 2) + Math.round(nombreFr(crans)));
        return `Dégâts ou soins divisés par ${tours} : rien au lancement, une part à chaque fin de manche pendant ${tours} tours.`;
    }
    let texte = effet.Effet_Base || effet.Nom || "";
    const val = nombreFr(effet.Valeur);
    const pBase = nombreFr(effet.Pourcent_Base);
    const pMax = nombreFr(effet.Pourcent_Max);

    // 1. Le pourcentage de base et son plafond.
    if (pBase > 0) {
        const calc = pBase * empilements;
        if (/\d+(?:[.,]\d+)?\s*%/.test(texte)) texte = texte.replace(/\d+(?:[.,]\d+)?\s*%/, calc + "%");
        if (pMax > 0 && /[Mm]ax\s*\d+(?:[.,]\d+)?\s*%?/.test(texte)) {
            texte = texte.replace(/([Mm]ax\s*)\d+(?:[.,]\d+)?(\s*%?)/i, `$1${pMax}$2`);
        }
    }

    // 2. La valeur (dégâts, soins, hexagones...). Distance affiche +1 case,
    //    parce que 1 correspond déjà au corps-à-corps. Poussée et Traction
    //    font exception, comme dans la Forge : leur valeur est une distance
    //    fixe (2 et 3 cases) que les empilements ne multiplient pas.
    const nomFixe = (effet.Nom || "").toLowerCase();
    // L'Électrifié aussi : l'initiative qu'il retire est FIXE (35, la Valeur du
    // grimoire) — le moteur ne la multiplie jamais par les crans, seule la
    // chance monte. La Forge l'annonçait multipliée (Nico l'a vu).
    const valeurEstDistanceFixe = nomFixe.includes("pouss") || nomFixe.includes("traction")
        || nomFixe.includes("électrif") || nomFixe.includes("electrif");
    if (val > 0 && !valeurEstDistanceFixe) {
        let calc = val * empilements;
        if (effet.Nom === "Distance") calc += 1;
        texte = (pBase === 0)
            ? texte.replace(/\b\d+(?:[.,]\d+)?\b/, String(calc))
            : texte.replace(/\b\d+(?:[.,]\d+)?\b(?!\s*%)/, String(calc));
    }

    // 3. Ni pourcentage ni valeur : on note simplement le nombre d'exemplaires.
    if (pBase === 0 && val === 0 && !["Persistance terrain", "Durée +", "DOT"].includes(effet.Nom)) {
        if (!texte.includes(`(x${empilements})`)) texte += ` (x${empilements})`;
    }

    return texte;
}
// Exposée pour le banc d'essai, qui la compare mot pour mot à celle de la Forge.
window.texteEffetMonstre = texteEffet;

// =========================================================================
//  3. MIA_TECHNIQUES — baptise les 6 cartes d'un seul appel
// =========================================================================

function nomsTechniquesParDefaut(cartes) {
    // Sans IA, on nomme d'après le patron et la puissance : jamais élégant,
    // mais toujours lisible et sans doublon.
    const parPatron = {
        frappe:      ["Assaut", "Charge", "Frappe"],
        etat:        ["Morsure viciée", "Souffle corrompu", "Marque"],
        zone:        ["Déferlante", "Balayage", "Onde"],
        persistance: ["Terre maudite", "Champ ardent", "Sol vicié"],
        etalement:   ["Plaie ouverte", "Poison lent", "Blessure"],
        soutien:     ["Regain", "Souffle vital", "Onction"],
        soutienZone: ["Halo de vie", "Source bénie", "Ronde des soins"],
        defense:     ["Carapace", "Égide", "Rempart d'ombre"],
        faible:      ["Piqûre", "Pichenette", "Trait vif"],
        controle:    ["Étreinte", "Fracas", "Entrave"],
        brute:       ["Coup brutal", "Fracasse", "Estocade"]
    };
    const pris = new Set();
    return cartes.map((c, i) => {
        const banque = parPatron[c.patron] || ["Technique"];
        let nom = banque[i % banque.length];
        let n = 2;
        while (pris.has(nom)) { nom = `${banque[i % banque.length]} ${n++}`; }
        pris.add(nom);
        return nom;
    });
}

window.nommerTechniquesIA = async function(monstre, cartes) {
    const parDefaut = nomsTechniquesParDefaut(cartes);
    // Une IA du combat : la seconde clé (cles_gemini.js), à défaut la première.
    const cleGemini = typeof window.cleGemini === "function" ? window.cleGemini("combat") : localStorage.getItem("ivalis_GEMINI_API_KEY");
    if (!cleGemini || cartes.length === 0) return parDefaut;

    // On décrit à l'IA ce que fait réellement chaque carte, pas son patron
    // interne : elle nomme d'après les effets, comme le ferait un joueur.
    const description = cartes.map((c, i) => {
        const effets = [];
        c.chantier.actions.forEach(act => {
            effets.push(`${act.baseEffet.Nom}${act.count > 1 ? " ×" + act.count : ""}`);
            act.modsEffets.forEach(m => effets.push(`${m.effet.Nom}${m.count > 1 ? " ×" + m.count : ""}`));
        });
        return `${i + 1}. Coût ${c.fatigue} de fatigue — effets : ${effets.join(", ")}`;
    }).join("\n");

    const promptSysteme = `Tu es MIA_TECHNIQUES, l'IA qui nomme les techniques de combat des créatures d'un jeu de rôle médiéval-fantastique sombre.

RÈGLES :
- Le nom doit coller AUX EFFETS de la technique ET à la créature qui la lance (une technique de feu d'un dragon ne se nomme pas comme celle d'un sorcier).
- 1 à 4 mots, en français, sans chiffre ni numéro.
- Plus la technique coûte de fatigue, plus le nom doit sonner puissant et rare.
- Les ${cartes.length} noms doivent être tous différents.
- Renvoie EXACTEMENT ${cartes.length} noms, dans l'ordre.`;

    const outils = [{
        functionDeclarations: [{
            name: "nommerLesTechniques",
            description: "Donne la liste des noms de techniques, dans l'ordre exact.",
            parameters: {
                type: "OBJECT",
                properties: { noms: { type: "ARRAY", items: { type: "STRING" } } },
                required: ["noms"]
            }
        }]
    }];

    try {
        const res = await geminiCombat(cleGemini, JSON.stringify({
                systemInstruction: { parts: [{ text: promptSysteme }] },
                contents: [{ role: "user", parts: [{ text:
                    `Créature : ${monstre.nom} (${monstre.archetype}, palier ${monstre.palier})\n\nSes techniques :\n${description}` }] }],
                tools: outils,
                toolConfig: { functionCallingConfig: { mode: "ANY" } }
            }));

        const data = await res.json();
        const noms = data.candidates?.[0]?.content?.parts?.find(p => p.functionCall)?.functionCall?.args?.noms;
        if (!Array.isArray(noms) || noms.length === 0) return parDefaut;

        return cartes.map((c, i) => {
            const nom = (noms[i] || "").toString().trim();
            return nom.length > 0 ? nom.slice(0, 40) : parDefaut[i];
        });
    } catch (e) {
        console.error("[MIA_TECHNIQUES] Nommage impossible, repli sur les noms par défaut :", e);
        return parDefaut;
    }
};

// =========================================================================
//  4. ORCHESTRATION — un monstre, ses 6 techniques, écrites en base
// =========================================================================

window.genererCompetencesMonstre = async function(monstreBrut) {
    // Le cache des effets est chargé au démarrage du jeu, mais sans être attendu :
    // une rencontre invoquée dans les premières secondes, ou sur une connexion
    // iPad lente, trouverait un cache vide et repartirait sans aucune technique,
    // en silence. On le charge donc à la demande, comme le font déjà la Forge et
    // le moteur de combat.
    if (!window.EFFETS_BDD_CACHE || Object.keys(window.EFFETS_BDD_CACHE).length === 0) {
        if (typeof window.chargerCacheEffetsBDD === "function") {
            await window.chargerCacheEffetsBDD().catch(e => console.error(e));
        }
    }

    const palette = window.paletteEffetsMonstres();
    if (palette.length === 0) {
        console.warn("Aucun effet de combat en cache : impossible de forger les techniques.");
        return [];
    }

    // Les tranches de fatigue sont des pourcentages : sans la fatigue max de la
    // créature, elles ne veulent rien dire. Les objets de composition d'une
    // rencontre ne portent que {archetype, palier, nom}, donc on va la chercher
    // dans le gabarit du bestiaire.
    const monstre = { ...monstreBrut };
    if (!monstre.fatigueMax) {
        const gabarit = typeof window.gabaritMonstre === "function"
            ? window.gabaritMonstre(monstre.archetype, monstre.palier)
            : null;
        monstre.fatigueMax = (gabarit && gabarit.Fatigue_Max) || 100;
    }

    // LA VOIE (v260) : physique pour un combattant, un tank, un tireur ; pour
    // un mage, intelligence (60 %), charisme (20 %) ou les deux (20 %). Une
    // créature qui a déjà la sienne (Voie_Magique) la garde.
    monstre.voie = monstre.voieMagique
        ? { physique: false, magie: monstre.voieMagique }
        : window.tirerVoieMonstre(monstre.archetype);
    const affinites = affinitesDeLaVoie(await window.determinerAffinitesMonstre(monstre), monstre.voie);

    // Les patrons de l'archetype, mélangés, puis appariés aux 6 tranches :
    // c'est ce qui garantit qu'un même monstre a des techniques variées et
    // que la plus chère n'est pas systématiquement du même genre.
    const patrons = [...(PATRONS_PAR_ARCHETYPE[monstre.archetype] || PATRONS_PAR_ARCHETYPE["DPS CAC"])]
        .sort(() => Math.random() - 0.5);

    // Le coup brut n'est pas placé au hasard : il va dans la tranche que sa
    // pleine puissance remplit exactement. Ailleurs, il serait soit bridé par le
    // plafond de dégâts sous le plancher de sa tranche (et devrait s'habiller de
    // modificateurs pour y entrer, donc ne serait plus un coup nu), soit trop
    // cher pour ce qu'il apporte.
    // LA PETITE ATTAQUE DU SOUTIEN (v260) va dans la tranche la moins chère.
    const iFaible = patrons.indexOf("faible");
    if (iFaible > 0) [patrons[0], patrons[iFaible]] = [patrons[iFaible], patrons[0]];

    const iBrute = patrons.indexOf("brute");
    if (iBrute >= 0) {
        const coutPlein = fatigueCoupPlein(monstre, palette);
        if (coutPlein) {
            const fatMax = parseInt(monstre.fatigueMax) || 100;
            let cible = TRANCHES_FATIGUE_PCT.findIndex(t =>
                coutPlein >= Math.round(t[0] / 100 * fatMax) && coutPlein <= Math.round(t[1] / 100 * fatMax));
            if (cible < 0) cible = (coutPlein < 0.15 * fatMax) ? 0 : TRANCHES_FATIGUE_PCT.length - 1;
            if (cible !== iBrute) {
                patrons[iBrute] = patrons[cible];
                patrons[cible] = "brute";
            }
        }
    }
    // (v465) La persistance va dans une des trois tranches les plus chères (50 % de la fatigue et plus), après le coup brut : une
    // zone ET un terrain n'entrent pas dans une petite carte.
    const iPers = patrons.indexOf("persistance");
    if (iPers >= 0 && iPers < 3) {
        const hautes = [3, 4, 5].filter(k => patrons[k] !== "brute");
        const k = hautes[Math.floor(Math.random() * hautes.length)];
        [patrons[iPers], patrons[k]] = [patrons[k], patrons[iPers]];
    }

    // Signature d'une carte : la liste de ses effets. Deux cartes de même
    // signature dans un même jeu, c'est la même technique proposée deux fois.
    const signature = (carte) => {
        const noms = [];
        carte.chantier.actions.forEach(act => {
            noms.push(act.baseEffet.Nom);
            act.modsEffets.forEach(m => noms.push(m.effet.Nom));
        });
        return noms.sort().join("|");
    };

    const fatigueMaxMonstre = parseInt(monstre.fatigueMax) || 100;
    const tousLesPatrons = ["brute", "frappe", "etat", "zone", "persistance", "soutien", "controle"];

    // Un seul terrain persistant par créature. Le patron "persistance" n'est déjà
    // prévu qu'une fois dans le plan de chaque archetype, mais les essais de repli
    // piochent un patron au hasard et pouvaient en produire un second : deux
    // flaques posées par la même bestiole, c'est trop pour le plateau.
    const poseUnTerrain = (candidate) => candidate.chantier.actions.some(act =>
        contient(act.baseEffet.Nom, MOTS_CLES.persistance) ||
        act.modsEffets.some(m => contient(m.effet.Nom, MOTS_CLES.persistance)));
    let terrainDejaPose = false;

    const cartes = [];
    const dejaVues = new Set();
    TRANCHES_FATIGUE_PCT.forEach((tranche, i) => {
        const plancher = Math.max(1, Math.round(tranche[0] / 100 * fatigueMaxMonstre));
        const plafond  = Math.round(tranche[1] / 100 * fatigueMaxMonstre);

        // Qualité d'une carte : à tranche égale, on préfère celle qui combine
        // des effets variés plutôt que celle qui empile vingt fois le même.
        const qualite = (c) => {
            let empilementMods = 0, distincts = new Set(), puissanceSocle = 0;
            c.chantier.actions.forEach(act => {
                distincts.add(act.baseEffet.Nom);
                puissanceSocle += act.count;
                act.modsEffets.forEach(m => {
                    empilementMods = Math.max(empilementMods, m.count);
                    distincts.add(m.effet.Nom);
                });
            });
            // Une brute ne se juge pas à sa richesse — elle n'en a pas — mais à
            // la force du coup. Partout ailleurs on préfère la carte qui combine
            // des effets variés plutôt que celle qui empile vingt fois le même
            // MODIFICATEUR ; l'empilement du socle, lui, n'est plus pénalisé :
            // c'est devenu le curseur de dégâts de la carte.
            if (c.patron === "brute") return 100 + puissanceSocle;
            return distincts.size * 2 - Math.max(0, empilementMods - 6) * 3;
        };

        let carte = null;
        let meilleure = null;   // la moins mauvaise, si aucune tentative n'est parfaite

        // On retente pour deux raisons. D'abord le doublon : le hasard produit
        // forcément des collisions entre deux tranches voisines qui piochent
        // dans les mêmes effets. Ensuite l'impasse : certaines combinaisons
        // saturent (tous les effets à leur plafond, les deux caractéristiques
        // consommées) sans atteindre le plancher de la tranche. Dans les deux
        // cas, un autre patron ouvre d'autres effets et s'en sort.
        // Le patron prévu a la priorité absolue sur les trois premiers essais :
        // on ne compare la qualité qu'entre cartes du MÊME patron. Comparer tous
        // patrons confondus écartait systématiquement les cartes de soutien, plus
        // pauvres en effets distincts parce qu'on leur interdit les altérations
        // offensives — un archetype SOUTIEN finissait avec 8 % de cartes de soin
        // au lieu du tiers prévu par son plan.
        // Un mage mixte (v260) : une carte sur deux pour l'Attaque Magique, l'autre
        // pour la Distorsion mentale.
        const preference = monstre.voie && monstre.voie.magie === "mixte" ? (i % 2 === 0 ? "intelligence" : "charisme") : null;
        // Le pool du soutien (v260) tient à ses patrons : un essai raté retente
        // le même plutôt qu'un patron au hasard, qui lui ôterait sa protection
        // ou sa petite attaque.
        const patronDuSoutien = monstre.archetype === "SOUTIEN" && (PATRONS_DE_SOUTIEN.includes(patrons[i]) || patrons[i] === "faible");
        for (let essai = 0; essai < 8; essai++) {
            // Le coup brut a droit à plus d'insistance que les autres : c'est la
            // carte qui garantit qu'une créature sait taper fort. Si on lâche
            // après trois essais, une créature sur huit se retrouve sans.
            const essaisPatron = patronDuSoutien ? 8 : (patrons[i] === "brute") ? 6 : 3;
            const patronPrevu = essai < essaisPatron;
            const patron = patronPrevu
                ? (patrons[i] || "frappe")
                : tousLesPatrons[Math.floor(Math.random() * tousLesPatrons.length)];
            const candidate = fabriquerCarte(monstre, affinites, patron, tranche, palette, i, preference);
            if (!candidate) continue;
            if (terrainDejaPose && poseUnTerrain(candidate)) continue;

            if (!meilleure || Math.abs(candidate.fatigue - plancher) < Math.abs(meilleure.fatigue - plancher)) {
                meilleure = candidate;
            }
            if (candidate.fatigue < plancher || candidate.fatigue > plafond) continue;
            if (dejaVues.has(signature(candidate))) continue;

            if (!carte || qualite(candidate) > qualite(carte)) carte = candidate;
            // Dès qu'une carte du patron prévu convient, on ne va pas chercher
            // ailleurs : les essais suivants ne servent qu'en cas d'impasse.
            if (patronPrevu && essai >= 2) break;   // le patron prévu convient : inutile d'aller voir ailleurs
        }

        // Aucune tentative parfaite : on garde la plus proche plutôt que de
        // laisser un trou dans le jeu de cartes.
        if (!carte) carte = meilleure || fabriquerCarte(monstre, affinites, "frappe", tranche, palette, i, preference);
        if (carte && terrainDejaPose && poseUnTerrain(carte)) {
            // Le repli lui-même portait un terrain : on lui préfère une frappe.
            carte = fabriquerCarte(monstre, affinites, "frappe", tranche, palette, i, preference) || null;
        }
        if (carte) {
            dejaVues.add(signature(carte));
            if (poseUnTerrain(carte)) terrainDejaPose = true;
            cartes.push(carte);
        }
    });

    if (cartes.length === 0) return [];

    const noms = await window.nommerTechniquesIA(monstre, cartes);
    const arme = ARME_PAR_ARCHETYPE[monstre.archetype] || "Arme polyvalente";
    const documents = cartes.map((c, i) => chantierVersDocument(c, noms[i] || `Technique ${i + 1}`, arme, palette));
    // La voie du mage, rendue à qui écrit la créature (equiperCompetencesMonstre).
    if (monstre.voie && monstre.voie.magie) documents.voieMagique = monstre.voie.magie;
    return documents;
};

// Écrit les techniques d'un monstre en base et les lui équipe.
window.equiperCompetencesMonstre = async function(idMonstre, monstre) {
    try {
        const documents = await window.genererCompetencesMonstre(monstre);
        if (documents.length === 0) return [];

        const lot = writeBatch(db);
        const idsCartes = [];
        documents.forEach(docCompetence => {
            const idCarte = "COMP_" + Math.random().toString(36).substring(2, 9);
            idsCartes.push(idCarte);
            lot.set(doc(db, COLLECTION_MONSTRES, idMonstre, "Competences", idCarte), docCompetence);
        });
        await lot.commit();

        // Deck_Equipe : c'est ce que lit le panneau de combat pour afficher les
        // bannières, exactement comme pour un joueur.
        await updateDoc(doc(db, COLLECTION_MONSTRES, idMonstre), {
            Deck_Equipe: idsCartes,
            // Le mage d'intelligence, du charisme, ou les deux (v260).
            ...(documents.voieMagique ? { Voie_Magique: documents.voieMagique } : {})
        });

        console.log(`⚔️ ${documents.length} technique(s) forgée(s) pour ${monstre.nom}.`);
        return idsCartes;
    } catch (e) {
        console.error(`Forge des techniques de ${monstre.nom} :`, e);
        return [];
    }
};

// Toute la rencontre en parallèle : chaque monstre a ses deux appels IA, et
// les 4 à 6 monstres sont traités en même temps plutôt qu'à la queue leu leu.
// Un échec sur une créature n'empêche jamais les autres d'être équipées.
window.equiperCompetencesRencontre = async function(monstresPoses) {
    if (!Array.isArray(monstresPoses) || monstresPoses.length === 0) return;
    await Promise.all(monstresPoses.map(m =>
        window.equiperCompetencesMonstre(m.id, m).catch(e => console.error(e))
    ));
};

// =========================================================================
//  5. LECTURE DES TECHNIQUES EN COMBAT
// =========================================================================
//  Le panneau de combat lit window.CACHE_COMPETENCES_GLOBAL, alimenté pour
//  les joueurs par un écouteur sur Personnages/{id}/Competences. On fait le
//  même travail pour la sous-collection des monstres.
// =========================================================================

window.UNSUBSCRIBE_COMPETENCES_MONSTRES = window.UNSUBSCRIBE_COMPETENCES_MONSTRES || {};

window.ecouterCompetencesMonstre = function(idMonstre) {
    if (!idMonstre || window.UNSUBSCRIBE_COMPETENCES_MONSTRES[idMonstre]) return;

    const ref = collection(db, COLLECTION_MONSTRES, idMonstre, "Competences");
    window.UNSUBSCRIBE_COMPETENCES_MONSTRES[idMonstre] = onSnapshot(ref, (snap) => {
        const competences = {};
        snap.forEach(d => { competences[d.id] = d.data(); });
        if (!window.CACHE_COMPETENCES_GLOBAL) window.CACHE_COMPETENCES_GLOBAL = {};
        window.CACHE_COMPETENCES_GLOBAL[idMonstre] = competences;

        // Si ce monstre est justement affiché dans le panneau gauche, on
        // rafraîchit : c'est ce qui fait apparaître ses bannières dès que la
        // forge en arrière-plan a fini.
        const combatOuvert = document.getElementById("fenetre-combat")?.style.display === "block";
        const affiche = (window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO];
        if (combatOuvert && affiche && affiche.idPersonnage === idMonstre
            && typeof window.afficherPersoCombatActuel === "function") {
            window.afficherPersoCombatActuel();
        }
    }, (err) => console.error("onSnapshot Competences monstre :", err));
};

window.arreterEcouteCompetencesMonstres = function() {
    Object.values(window.UNSUBSCRIBE_COMPETENCES_MONSTRES).forEach(stop => {
        if (typeof stop === "function") stop();
    });
    window.UNSUBSCRIBE_COMPETENCES_MONSTRES = {};
};
