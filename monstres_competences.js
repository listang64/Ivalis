// =========================================================================
//  IVALIS - COMPÉTENCES DES MONSTRES (chapitre 2 du bestiaire)
// =========================================================================
//  (v675) Chaque monstre posé sur le plateau reçoit 6 techniques, PIOCHÉES
//  DANS LE GRIMOIRE DES TECHNIQUES (grimoire_techniques.js). Nico : « créer un
//  algo qui pioche dans les compétences du grimoire en suivant les règles que
//  je vais te donner. Le tableau définit le coût en fatigue des différentes
//  compétences des monstres. Chaque type de monstre aura des conditions de
//  création de compétences. »
//
//   1. LE TIRAGE : une technique par colonne du tableau des fatigues, selon
//      les chances et les techniques imposées du type du monstre (RECETTES).
//   2. MIA_TECHNIQUES (IA), une fois les techniques données, en renomme les
//      noms — un seul appel pour toute la rencontre : « que le nom de la
//      technique colle à son effet mais aussi au RP du personnage à qui elle
//      est ». Sans réponse, elles gardent leur nom du grimoire.
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import {
    collection, doc, getDocs, onSnapshot, writeBatch
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const COLLECTION_MONSTRES = "Monstres";

// =========================================================================
//  1. LES RÈGLES DE NICO
// =========================================================================
// LE TABLEAU DES FATIGUES : [plancher, plafond] de chaque technique, selon la
// fatigue max du gabarit (Paramètres › Monstres), « la valeur de base, sans
// modification et sans bonus / malus ». Une autre fatigue prend la ligne la
// plus proche ; un boss aussi, en attendant ses propres règles (Nico : « on
// les définira plus tard »).
const COUTS_PAR_FATIGUE = {
    60:  [[20, 23], [20, 25], [25, 35], [35, 40], [40, 45], [45, 50]],
    80:  [[20, 25], [25, 30], [30, 40], [40, 50], [50, 60], [60, 70]],
    85:  [[20, 30], [30, 40], [40, 50], [50, 60], [60, 70], [70, 75]],
    90:  [[20, 30], [30, 40], [40, 50], [50, 60], [60, 70], [70, 75]],
    110: [[30, 35], [35, 45], [45, 55], [50, 65], [65, 80], [80, 95]],
    120: [[30, 35], [35, 45], [45, 55], [50, 65], [65, 90], [90, 105]]
};
const coutsPour = (fatigueMax) => COUTS_PAR_FATIGUE[Object.keys(COUTS_PAR_FATIGUE).map(Number)
    .reduce((a, b) => Math.abs(b - fatigueMax) < Math.abs(a - fatigueMax) ? b : a)];

// Les familles de techniques où pioche un monstre.
const FAMILLES = {
    polyvalente: c => c.arme === "Arme polyvalente",
    lourde:      c => c.arme === "Arme lourde CAC",
    legere:      c => c.arme === "Arme légère CAC",
    distance:    c => c.arme === "Arme légère Distance",
    elementaire: c => c.elements.length > 0,
    distorsion:  c => c.distorsion
};
// Ce qu'une technique imposée doit être. « Sans effet » : ni état, ni autre
// effet ajouté (la Distance et l'Initiative + n'en sont pas). Les mages ont
// droit à un seul effet, à 5 % au plus : celui qu'offre leur élément compris.
const EXIGENCES = {
    libre:             () => true,
    attaque:           c => c.attaque,
    zone:              c => c.zone,
    sansEffet:         c => c.attaque && c.effets.length === 0,
    sansEffetNiZone:   c => c.attaque && !c.zone && c.effets.length === 0,
    presqueSans:       c => c.attaque && unPetitEffetAuPlus(c),
    presqueSansNiZone: c => c.attaque && !c.zone && unPetitEffetAuPlus(c),
    provocation:       c => c.effets.some(e => simple(e.nom).startsWith("provocation")),
    soin:              c => c.soin && !c.attaque,
    protection:        c => PROTECTIONS.includes(c.serie)
};
const PROTECTIONS = ["absorption", "bouclier", "purification", "grande absorption"];
const simple = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const unPetitEffetAuPlus = (c) => {
    const chances = [...c.effets.map(e => e.chance), ...c.elements.filter(e => e.etat).map(() => window.CHANCE_ELEMENT_OFFERTE || 5)];
    return chances.length <= 1 && chances.every(x => x > 0 && x <= 5);
};
// Par type de monstre : la chance (%) de chaque famille, celle qu'un sort de
// mage soit du type Distance, et ses techniques imposées (les autres sont
// libres, dans ses familles). Elles tombent au hasard dans les 6 colonnes.
// Une technique imposée peut avoir sa propre famille (null : n'importe laquelle).
const RECETTES = {
    "DPS CAC":  { familles: { polyvalente: 70, legere: 30 }, imposees: ["sansEffetNiZone", "zone", "zone"] },
    "TANK CAC": { familles: { lourde: 70, legere: 15, elementaire: 15 }, imposees: [["provocation", "lourde"]] },
    "DPS DISTANCE": { familles: { distance: 85, legere: 15 }, imposees: ["sansEffet", "sansEffet"] },
    "DPS MAGE CAC": { familles: { elementaire: 65, distorsion: 35 }, aDistance: 20, imposees: ["presqueSansNiZone", "zone", "zone"] },
    "DPS MAGE DISTANCE": { familles: { elementaire: 65, distorsion: 35 }, aDistance: 85, imposees: ["presqueSans", "presqueSans"] },
    "SOUTIEN": { familles: { distorsion: 70, elementaire: 20, legere: 10 },
                 imposees: [["soin", null], ["soin", null], ["soin", null], ["protection", null], "attaque", "attaque"] }
};

// =========================================================================
//  2. LE TIRAGE
// =========================================================================
// Ce qu'il faut savoir d'une technique du grimoire pour la piocher — ou null si
// un monstre ne doit pas la jouer : effet disparu ou réservé à une classe, Traction au contact.
function lireTechnique(t) {
    const effetsBDD = window.EFFETS_BDD_CACHE || {}, outils = window.outilsForge, grimoire = window.GRIMOIRE_TECHNIQUES;
    const actions = (t.Composants && t.Composants.actions) || [];
    const ids = actions.flatMap(a => [a.baseEffetId, ...Object.keys(a.mods || {})]);
    if (!ids.length || (t.Onglet || "joueurs") !== "joueurs"
        || ids.some(id => !effetsBDD[id] || window.effetReserveAUneClasse(id, effetsBDD[id]))) return null;
    const tags = grimoire.etiquettesDe(t);
    const effets = [];
    let attaque = false;
    actions.forEach(a => [[a.baseEffetId, a.count || 1], ...Object.entries(a.mods || {})].forEach(([id, crans]) => {
        const nom = String(effetsBDD[id].Nom || "").trim();
        if (outils.estUneAttaqueDeBase(nom)) attaque = true;
        else if (!["zone", "distance", "initiative +", "initiative+"].includes(simple(nom)))
            effets.push({ nom, chance: outils.parseFrenchFloat(effetsBDD[id].Pourcent_Base) * crans });
    }));
    // Nico : « pour les monstres, ne pas leur mettre Traction sur des compétences qui attaquent au CàC ».
    const deLoin = tags.has("type:Distance") || t.Arme === "Arme légère Distance";
    if (attaque && !deLoin && effets.some(e => simple(e.nom).startsWith("traction"))) return null;
    return {
        t, id: t.id, arme: t.Arme, fatigue: Number(t.Fatigue) || 0, serie: simple(grimoire.serieDe(t.Nom).nom),
        elements: grimoire.elementsDe(t), distorsion: tags.has("magie:distorsion"), soin: tags.has("magie:soin"),
        zone: tags.has("type:Zone"), distance: tags.has("type:Distance"), attaque, effets
    };
}

// `techniques` : celles du grimoire, telles qu'en base (avec leur id). Lues une fois pour toute la rencontre.
window.vivierDesMonstres = (techniques) => techniques.map(lireTechnique).filter(Boolean);

const auHasard = (liste) => liste[Math.floor(Math.random() * liste.length)];
function tirerFamille(familles) {
    let reste = Math.random() * 100;
    return Object.keys(familles).find(f => (reste -= familles[f]) < 0);
}
function melanger(liste) {
    for (let i = liste.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [liste[i], liste[j]] = [liste[j], liste[i]];
    }
    return liste;
}

// Dans la fourchette, au hasard ; s'il n'y en a pas, au coût le plus proche
// (Nico : garder le type demandé). De préférence une série qu'il n'a pas déjà.
function choisirParCout(candidates, [plancher, plafond], series) {
    const ecart = (c) => Math.max(plancher - c.fatigue, c.fatigue - plafond, 0);
    const mini = Math.min(...candidates.map(ecart));
    const proches = candidates.filter(c => ecart(c) === mini);
    const neuves = proches.filter(c => !series.has(c.serie));
    return auHasard(neuves.length ? neuves : proches);
}

// Les 6 techniques d'un monstre, dans l'ordre des colonnes du tableau.
window.tirerTechniquesMonstre = function(monstre, vivier) {
    const recette = RECETTES[monstre.archetype] || RECETTES["DPS CAC"];
    const gabarit = window.gabaritMonstre(monstre.archetype, monstre.palier);
    const fatigueMax = (gabarit && Number(gabarit.Fatigue_Max)) || 100;
    const couts = coutsPour(fatigueMax);
    const jouables = vivier.filter(c => c.fatigue <= fatigueMax);

    const main = [], pris = new Set(), series = new Set();
    melanger([0, 1, 2, 3, 4, 5]).forEach((colonne, i) => {
        const imposee = recette.imposees[i] || "libre";
        const [exigence, sienne] = Array.isArray(imposee) ? imposee : [imposee, tirerFamille(recette.familles)];
        const loin = recette.aDistance === undefined ? null : Math.random() * 100 < recette.aDistance;
        const chercher = (ex, famille, distance) => jouables.filter(c => !pris.has(c.id) && EXIGENCES[ex](c)
            && (!famille || FAMILLES[famille](c)) && (distance === null || c.distance === distance));
        // Le grimoire n'a rien de ce type : on lâche la Distance, puis la famille, puis la technique imposée.
        const autres = Object.keys(recette.familles).filter(f => f !== sienne);
        const essais = [[exigence, sienne, loin], [exigence, sienne, null], ...autres.map(f => [exigence, f, null]),
                        ["libre", tirerFamille(recette.familles), null], ...Object.keys(recette.familles).map(f => ["libre", f, null])];
        let candidates = [];
        const reussi = essais.findIndex(e => (candidates = chercher(...e)).length > 0);
        if (reussi !== 0) console.warn(`Grimoire : rien pour « ${exigence} / ${sienne || "toutes"} » (${monstre.archetype}).`);
        if (reussi < 0) return;
        const c = choisirParCout(candidates, couts[colonne], series);
        pris.add(c.id);
        series.add(c.serie);
        main[colonne] = c.t;
    });
    return main.filter(Boolean);
};

// =========================================================================
//  3. MIA_TECHNIQUES — un seul appel pour toute la rencontre
// =========================================================================
// `mains` : [{ monstre, cartes }]. Rend les noms, dans le même ordre ; celui du
// grimoire quand l'IA n'en donne pas un bon.
window.nommerTechniquesIA = async function(mains) {
    const duGrimoire = mains.map(m => m.cartes.map(c => c.Nom));
    if (!window.cleMistral || !window.cleMistral("combat") || mains.length === 0) return duGrimoire;

    const texteSeul = (html) => String(html || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
    const description = mains.map(({ monstre, cartes }, i) => {
        const role = `${monstre.archetype}, palier ${monstre.palier}${monstre.leader ? ", chef du groupe" : ""}`;
        const portrait = monstre.description ? `\nPortrait : ${texteSeul(monstre.description).slice(0, 250)}` : "";
        return `CRÉATURE ${i + 1} : ${monstre.nom} (${role})${portrait}\n` + cartes.map((c, k) =>
            `  ${k + 1}. [${c.Arme}${c.Element && c.Element !== "Aucun" ? ", " + c.Element : ""}, ${c.Fatigue} de fatigue] `
            + (c.Effets_Compiles || []).map(e => `${e.nom} : ${texteSeul(e.desc)}`).join(" ; ")).join("\n");
    }).join("\n\n");
    const crp = (window.PARTIE_DATA || {}).Combat_RP;
    const recit = crp && crp.Raison ? `\n\nLE COMBAT, DANS LE RÉCIT : ${crp.Raison}` : "";

    const promptSysteme = `Tu es MIA_TECHNIQUES, l'IA qui nomme les techniques de combat des ennemis d'un jeu de rôle ANTIQUE FANTASTIQUE (mythologie, Antiquité magique, jamais médiéval).

RÈGLES :
- Le nom doit coller à CE QUE FAIT la technique (ses effets, son arme, son élément) ET à la créature à qui elle est : son peuple, son métier, son caractère, son allure. Un ours ne nomme pas ses coups comme un hoplite.
- 1 à 4 mots, en français, sans chiffre ni numéro.
- Plus la technique coûte de fatigue, plus le nom sonne puissant et rare.
- Les noms d'une même créature sont tous différents.
- Donne TOUTES les créatures, chacune avec son numéro et EXACTEMENT un nom par technique, dans l'ordre.`;
    const outils = [{ functionDeclarations: [{
        name: "nommerLesTechniques",
        description: "Donne les noms des techniques de chaque créature.",
        parameters: { type: "OBJECT", required: ["creatures"], properties: { creatures: { type: "ARRAY", items: {
            type: "OBJECT", required: ["numero", "noms"], properties: {
                numero: { type: "INTEGER", description: "Le numéro de la créature" },
                noms: { type: "ARRAY", items: { type: "STRING" }, description: "Un nom par technique, dans l'ordre" }
            } } } } }
    }] }];

    try {
        const res = await window.fetchMistral("combat", JSON.stringify({
            systemInstruction: { parts: [{ text: promptSysteme }] },
            contents: [{ role: "user", parts: [{ text: description + recit }] }],
            tools: outils,
            toolConfig: { functionCallingConfig: { mode: "ANY" } }
        }), { agent: "techniques" });
        const data = await res.json();
        const creatures = data.candidates?.[0]?.content?.parts?.find(p => p.functionCall)?.functionCall?.args?.creatures;
        if (!Array.isArray(creatures)) throw new Error(data.error?.message || "réponse sans noms");
        return mains.map(({ cartes }, i) => {
            const noms = creatures.find(c => Number(c.numero) === i + 1)?.noms || [];
            const donnes = new Set();
            return cartes.map((c, k) => {
                const nom = String(noms[k] || "").trim().slice(0, 40);
                if (!nom || donnes.has(simple(nom))) return c.Nom;
                donnes.add(simple(nom));
                return nom;
            });
        });
    } catch (e) {
        console.error("[MIA_TECHNIQUES] Les techniques gardent leur nom du grimoire :", e);
        return duGrimoire;
    }
};

// =========================================================================
//  4. ORCHESTRATION — les monstres d'une rencontre et leurs techniques en base
// =========================================================================
// La carte d'un monstre : celle du grimoire, au format de la Forge que lit le
// moteur de combat. Jamais de Surpuissance pour lui.
const documentTechnique = (t) => ({
    Nom: t.Nom, Arme: t.Arme, Element: t.Element || "Aucun",
    Fatigue: t.Fatigue, Initiative: t.Initiative || 0, Cout_PC: t.Cout_PC || 0,
    Effets_Compiles: t.Effets_Compiles || [], Composants: t.Composants,
    ID_Grimoire: t.id, Date_Creation: new Date().toISOString()
});

// Les techniques sont écrites d'abord, avec leur nom du grimoire : les monstres
// peuvent jouer tout de suite. Leurs vrais noms suivent, d'un seul appel à l'IA.
window.equiperCompetencesRencontre = async function(monstresPoses) {
    if (!Array.isArray(monstresPoses) || monstresPoses.length === 0) return [];
    // Le cache des effets est chargé au démarrage du jeu, mais sans être attendu :
    // une rencontre lancée dans les premières secondes le trouverait vide.
    if (Object.keys(window.EFFETS_BDD_CACHE || {}).length === 0) await window.chargerCacheEffetsBDD();
    const grimoire = await getDocs(collection(db, window.GRIMOIRE_TECHNIQUES.COLLECTION));
    const vivier = window.vivierDesMonstres(grimoire.docs.map(d => ({ id: d.id, ...d.data() })));

    const mains = [];
    await Promise.all(monstresPoses.map(async (monstre) => {
        try {
            const cartes = window.tirerTechniquesMonstre(monstre, vivier).map(documentTechnique);
            if (cartes.length === 0) return;
            const ids = cartes.map(() => "COMP_" + Math.random().toString(36).substring(2, 9));
            const lot = writeBatch(db);
            cartes.forEach((c, i) => lot.set(doc(db, COLLECTION_MONSTRES, monstre.id, "Competences", ids[i]), c));
            // Deck_Equipe : ce que lit le panneau de combat, comme pour un joueur.
            lot.update(doc(db, COLLECTION_MONSTRES, monstre.id), { Deck_Equipe: ids });
            await lot.commit();
            mains.push({ monstre, cartes, ids });
            console.log(`⚔️ ${monstre.nom} (${monstre.archetype}) : ${cartes.map(c => `${c.Nom} ${c.Fatigue}`).join(", ")}.`);
        } catch (e) {
            console.error(`Techniques de ${monstre.nom} :`, e);
        }
    }));

    const noms = await window.nommerTechniquesIA(mains);
    await Promise.all(mains.map(({ monstre, cartes, ids }, i) => {
        const lot = writeBatch(db);
        ids.forEach((id, k) => {
            if (noms[i][k] !== cartes[k].Nom) lot.update(doc(db, COLLECTION_MONSTRES, monstre.id, "Competences", id), { Nom: noms[i][k] });
        });
        return lot.commit().catch(e => console.error(`Noms des techniques de ${monstre.nom} :`, e));
    }));
    return mains;
};
window.equiperCompetencesMonstre = (idMonstre, monstre) => window.equiperCompetencesRencontre([{ ...monstre, id: idMonstre }]);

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
