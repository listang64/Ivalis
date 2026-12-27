// =========================================================================
//  LE MOTEUR PUR — RÉSOUDRE UNE CARTE SANS TOUCHER À RIEN
// =========================================================================
//
//  CE QU'IL FAIT, ET CE QU'IL NE FAIT PAS
//  --------------------------------------
//  Il prend un état de combat et une carte lancée, et il rend DEUX choses :
//  l'état d'après, et la liste de ce qui s'est passé. Rien d'autre. Il n'écrit
//  aucun document, n'anime aucun pion, n'attend aucune milliseconde et ne lit
//  aucune variable globale.
//
//      const { etat, etapes } = resoudreCarte(etatAvant, action);
//
//  POURQUOI CE FICHIER EXISTE
//  --------------------------
//  Dans l'ancien moteur, la même fonction de 828 lignes calculait les dégâts,
//  les écrivait en base, jouait les animations et faisait attendre l'écran.
//  Trois postes exécutaient ce mélange en parallèle, chacun avec sa vision du
//  plateau. Impossible d'en tester quoi que ce soit sans simuler Firestore, un
//  navigateur et trois appareils — et nos seize bancs passaient au vert pendant
//  que le jeu était injouable.
//
//  Ici, la même carte donne le même résultat, toujours, partout. Le cerveau
//  appelle cette fonction puis écrit son résultat ; les écrans ne font que
//  rejouer les étapes. Un combat entier se déroule en quelques millisecondes,
//  ce qui rend possible ce qui ne l'était pas : dix mille combats au hasard, et
//  la comparaison de deux exécutions au caractère près.
//
//  LES DÉS SONT TIRÉS UNE FOIS, ET ILS VOYAGENT
//  --------------------------------------------
//  C'est un principe que l'ancienne architecture avait déjà et qu'on garde :
//  celui qui joue tire, le résultat part avec l'action, personne ne relance.
//  Ce qui change, c'est que le hasard vient maintenant de la graine de l'état
//  (voir combat_etat.js) : le même combat rejoué depuis le même départ redonne
//  exactement les mêmes jets.
//
//  LES ÉTAPES PORTENT LE RÉSULTAT, JAMAIS L'OPÉRATION
//  --------------------------------------------------
//  On écrit « pvApres: 33 », pas « retire 9 ». C'est ce qui rend le rejeu
//  insensible aux répétitions et à l'ordre — et c'est très exactement d'où
//  venaient les dégâts comptés deux fois.
// =========================================================================

import "./images_service.js";
import "./images_cloudinary.js";
import { clonerEtat, combattant, creerDes, tomber, enSursis, encaisserBouclier, reductionInertie, MANCHES_RETOUR_PASSE,
         leaderActuel, reglerLeader, LEADER_DEFAUT, recompenserLeTueur } from './combat_etat.js';

const nombre = (v, defaut = 0) => {
    const n = parseInt(v);
    return Number.isFinite(n) ? n : defaut;
};
// UNE VALEUR DE DÉGÂTS OU DE SOIN GARDE SES DÉCIMALES. Le grimoire peut dire
// « 1,5 » par cran : lue avec `nombre`, elle perdait son demi-point avant même
// d'entrer dans la chaîne (1,5 → 1). Elle traverse désormais le calcul telle
// quelle, et n'est arrondie qu'une fois, AU PLUS PROCHE, là où le moteur
// arrondissait déjà (après les résistances) : 1,5 → 2, 4,5 → 5, critique 3.
export const decimal = (v, defaut = 0) => {
    if (v === undefined || v === null || v === "") return defaut;
    const n = parseFloat(String(v).replace(",", "."));
    return Number.isFinite(n) ? n : defaut;
};

// =========================================================================
//  1. LES DÉFENSES, ÉTAT PAR ÉTAT
// =========================================================================
//  L'état porte les défenses figées au début du combat (c.def), calculées par
//  les vraies formules du jeu. Ce qui s'y ajoute pendant la rencontre, ce sont
//  les états altérés : un enchantement qui donne +5 en parade, une malédiction
//  qui ronge l'armure. Ils vivent dans l'état, donc on les additionne ici.

export function bonusDesEtats(c, cle) {
    let total = 0;
    (c && c.etats ? c.etats : []).forEach(e => {
        if (e && e.bonusEquip && typeof e.bonusEquip[cle] === "number") total += e.bonusEquip[cle];
    });
    return total;
}

// =========================================================================
//  CE QUE CHAQUE ÉTAT FAIT, EN UN SEUL ENDROIT
// =========================================================================
//  Jusqu'ici, ce que faisait un état était éparpillé : le malus d'esquive de
//  l'Étourdi vivait dans la conversion d'une fiche Firestore (app.js), sa
//  chance de rater une technique dans deux moteurs différents, le coût doublé
//  du Glacé dans le module de mouvement. Résultat : sous le régime du cerveau,
//  qui ne traverse aucun de ces chemins, l'Étourdi ne coûtait PLUS RIEN en
//  esquive ni en parade — il ne faisait qu'exister.
//
//  Ce tableau est la réponse : une ligne par état, lue par le noyau au moment
//  de trancher. Changer l'équilibre d'un état, c'est changer un nombre ici.
//
//    esquive / parade        points de défense retirés tant que l'état dure
//    echecTechnique          % de chance de rater complètement sa technique
//    degatsSubis             % de dégâts EN PLUS encaissés, tous types
//    degatsPhysiquesSubis    % de dégâts EN PLUS, seulement en physique
//    degatsMagiquesSubis     % de dégâts EN PLUS, seulement en magique
//    pvMaxParTour            % des PV max pris à chaque fin de manche tant
//                            qu'il dure, du type `typeParTour` (réductions
//                            appliquées : défense, puis bouclier)
//    soinsRecus              % ajouté (ou retiré) à tout soin reçu
//
//  Le coût de déplacement doublé du Glacé, lui, reste dans mouvement_pur.js :
//  il ne se mesure pas en pourcentage mais en règle de chemin.
export const REGLES_ETATS = {
    "Étourdi":    { esquive: -30, parade: -30, echecTechnique: 20 },
    "Glacé":      { degatsPhysiquesSubis: 20 },
    "Électrifié": { degatsMagiquesSubis: 20 },
    // Tableau de Nico : « -50 % de soins reçus + 8 % des PV max » — des dégâts
    // MAGIQUES, que la défense magique réduit (ils étaient physiques).
    "Brûlé":      { pvMaxParTour: 8, typeParTour: "Magique", soinsRecus: -50 }
};

// L'EMPOISONNEMENT (tableau de Nico) : 10 % de l'énergie maximum et 8 % des
// PV maximum en dégâts BRUTS — aucune défense ne les réduit (ils étaient
// magiques). Le bouclier, lui, encaisse toujours en premier. Un seul tic
// (cerveau_combat.js, ticsDeFinDeManche).
export const POISON = { energiePct: 10, pvMaxPct: 8, typeRes: "Magique", brut: true };
// LE POISON DU MAÎTRE (Assassin, niveau 3 depuis la v348) : 15 % de l'énergie
// maximum (18 jusqu'à la v347) et 9 % des PV max en dégâts bruts — à CHAQUE
// fin de manche, pendant 2 manches, là où le poison ordinaire ne mord qu'une fois.
export const POISON_MAITRE = { energiePct: 15, pvMaxPct: 9, typeRes: "Magique", brut: true, manches: 2 };
export const DESC_POISON_MAITRE = "Poison de maître : 15 % de l'énergie max et 9 % des PV max en dégâts bruts à chaque fin de manche, 2 manches.";

// LE SAIGNEMENT (tableau de Nico) : 8 % des PV max en dégâts PHYSIQUES à
// chaque fin de manche tant qu'il dure (l'armure réduit, le bouclier encaisse
// d'abord), et chaque case de déplacement coûte 2 de fatigue de plus
// (coutDuPas, mouvement_pur.js). 2 manches.
export const ETAT_SAIGNEMENT = "Saignement";
export const SAIGNEMENT = { pvMaxPct: 8, typeRes: "Physique", coutDeplacement: 2 };
export const DESC_SAIGNEMENT = "8% des PV max en dégâts physiques à chaque fin de manche (armure appliquée), et chaque case de déplacement coûte 2 de fatigue de plus.";

// LA BOUSCULADE. Une poussée qui aboutit peut, en plus, faire perdre pied :
// la cible se rattrape, et ça lui coûte de l'énergie. C'est ce qui remplace la
// « mise à terre » — le jeu n'a pas d'état « couché », mais il a une jauge de
// fatigue, et la dépenser sans avoir rien choisi est une vraie punition.
export const CHANCE_BOUSCULADE_POUSSEE = 15;   // % de chance
export const FATIGUE_BOUSCULADE_POUSSEE = 20;  // % de l'énergie maximale

// Ce que les états d'un combattant lui coûtent (ou lui rapportent) sur une
// ligne donnée du tableau. Un état inconnu du tableau ne change rien.
export function regleDesEtats(c, cle) {
    let total = 0;
    (c && c.etats ? c.etats : []).forEach(e => {
        const regle = e && REGLES_ETATS[e.nom];
        if (regle && typeof regle[cle] === "number") total += regle[cle];
        // Le Vampire craint le feu : sa brûlure va plus loin que celle des
        // autres (-60 % de soins, 10 % des PV max par manche, en physique).
        if (e && e.nom === "Brûlé" && c.atouts && c.atouts.brulureAggravee
            && typeof BRULURE_AGGRAVEE[cle] === "number") total += BRULURE_AGGRAVEE[cle];
    });
    return total;
}

// Ce que la brûlure ajoute sur un Vampire (atout brulureAggravee), par-dessus
// la règle commune de REGLES_ETATS["Brûlé"]. v349 (Nico) : −60 % de soins reçus
// et 10 % des PV max en dégâts PHYSIQUES (ticsDeFinDeManche) ; au niveau 5, le
// malus s'annule (l'atout repasse à false).
export const BRULURE_AGGRAVEE = { soinsRecus: -10, pvMaxParTour: 2, typeParTour: "Physique" };
// (v349) Le Vampire de niveau 5 : +3 à chaque coup qui frappe un Vargen.
// (v356) Le Chasseur de mages : +2 à chaque coup qui frappe un monstre Mage
// ou Soutien (son archétype).
export const ARCHETYPES_MAGES_SOUTIENS = ["DPS MAGE CAC", "DPS MAGE DISTANCE", "SOUTIEN"];
// (v360) La Rage du Berserker : ×1,2 sur ses dégâts ; +15 % de résistances ;
// elle se déclenche sous 25 % de ses PV, pour 2 manches.
export const MULTIPLICATEUR_RAGE = 1.2;
// (v362) LE MAUDIT. La Magie du sang : 10 % du coût de la carte en PV. Le
// Vaudou : 2 manches, à 5 cases. refleterVaudou, appelée par fabriquerPas
// (cerveau_combat.js) sur chaque pas : ce que le Maudit lié a perdu ou repris
// en PV pendant ce pas (ses étapes, dans l'ordre), l'ennemi lié le perd ou le
// reprend aussi — ce qu'il a VRAIMENT perdu, sans les défenses de l'ennemi.
export const PART_PRIX_SANG = 10;
// (v364) LA POSSESSION (niveau 9) : un monstre à 6 cases, en vue (ni boss, ni
// leader), pendant 3 manches. finirPossessions, appelée par fabriquerPas sur
// chaque pas : la possession finie (ses 3 manches écoulées), le Maudit ou le
// monstre tombé — le monstre retrouve son camp, le Maudit sa liberté (et sa
// réserve).
export const ETAT_POSSEDE = "Possédé";
export const MANCHES_POSSESSION = 3;
export const PORTEE_POSSESSION = 6;
export function finirPossessions(suivant) {
    const etapes = [];
    Object.keys((suivant && suivant.combattants) || {}).sort().forEach(id => {
        const m = suivant.combattants[id];
        if (!m || !m.possedePar) return;
        const maudit = combattant(suivant, m.possedePar);
        const tenue = maudit && (maudit.etats || []).some(e => e && e.maintien === "CLASSE_POSSESSION");
        const marque = (m.etats || []).some(e => e && e.nom === ETAT_POSSEDE);
        if (maudit && !maudit.aTerre && tenue && marque && !m.aTerre) return;
        const champs = { possedePar: null, campAvant: null, joueurAvant: null, camp: m.campAvant || "Ennemi", joueur: m.joueurAvant || "" };
        Object.assign(m, champs);
        etapes.push({ type: "possession", cible: id, champs });
        if (marque) {
            m.etats = (m.etats || []).filter(e => !(e && e.nom === ETAT_POSSEDE));
            etapes.push({ type: "etats", cible: id, liste: m.etats });
        }
        if (maudit) {
            maudit.possede = null;
            etapes.push({ type: "possession", cible: maudit.id, champs: { possede: null } });
            if (tenue) etapes.push(...relacherMaintien(suivant, maudit.id, "CLASSE_POSSESSION"));
        }
        if (!m.aTerre) etapes.push({ type: "message", cible: id, acteur: id, texte: "Fin de la possession", couleur: "#7b1fa2" });
    });
    return etapes;
}
export const ETAT_VAUDOU = "Vaudou";
export const ETAT_LIE_VAUDOU = "Lié (Vaudou)";
export const MANCHES_VAUDOU = 2;
export const PORTEE_VAUDOU = 5;
export function refleterVaudou(etatAvant, suivant, etapes) {
    const ajout = [];
    Object.keys((suivant && suivant.combattants) || {}).sort().forEach(id => {
        const m = suivant.combattants[id];
        const lien = m && (m.etats || []).find(e => e && e.nom === ETAT_VAUDOU);
        if (!lien) return;
        const ennemi = combattant(suivant, lien.idLie);
        const avant = combattant(etatAvant, id);
        if (!ennemi || ennemi.aTerre || !avant) return;
        let courant = nombre(avant.pv), perte = 0, gain = 0;
        (etapes || []).forEach(e => {
            if (!e || e.cible !== id || e.pvApres === undefined || e.vaudou) return;
            const delta = nombre(e.pvApres) - courant;
            if (delta < 0) perte -= delta; else gain += delta;
            courant = nombre(e.pvApres);
        });
        if (perte > 0) {
            const pvAvant = nombre(ennemi.pv);
            ennemi.pv = Math.max(0, pvAvant - perte);
            ajout.push({ type: "degats", cible: ennemi.id, acteur: id, montant: pvAvant - ennemi.pv, surBouclier: 0,
                         bouclierApres: nombre(ennemi.bouclier), pvApres: ennemi.pv, nature: "brut", vaudou: true });
            ajout.push(...tomber(suivant, ennemi.id, id));
        }
        if (gain > 0 && !ennemi.aTerre && !enSursis(ennemi)) {
            const pvAvant = nombre(ennemi.pv);
            ennemi.pv = Math.min(nombre(ennemi.pvMax), pvAvant + gain);
            if (ennemi.pv > pvAvant) ajout.push({ type: "soin", cible: ennemi.id, acteur: id, montant: ennemi.pv - pvAvant, pvApres: ennemi.pv, vaudou: true });
        }
    });
    return ajout;
}
export const SEUIL_RAGE = 25;
export const MANCHES_RAGE = 2;
export const multiplicateurRage = (c) => enRage(c) ? MULTIPLICATEUR_RAGE : 1;
export function surveillerRage(etat) {
    const etapes = [];
    Object.keys((etat && etat.combattants) || {}).sort().forEach(id => {
        const c = etat.combattants[id];
        if (!c || c.aTerre || !(c.atouts && c.atouts.rage) || !(nombre(c.pvMax) > 0)) return;
        const sousLeSeuil = nombre(c.pv) * 100 < nombre(c.pvMax) * SEUIL_RAGE;
        if (enRage(c)) return;
        if (c.rageUsee && !sousLeSeuil) {
            c.rageUsee = false;
            etapes.push({ type: "rage", cible: id, usee: false });
            return;
        }
        if (c.rageUsee || !sousLeSeuil || nombre(c.pv) <= 0) return;
        c.rageUsee = true;
        c.etats = [...(c.etats || []), { nom: ETAT_RAGE, duree: MANCHES_RAGE, bonusEquip: { resPhys: 15, resMag: 15 },
                                         desc: "Parade et esquive à 0, +15 % de résistances, +20 % de dégâts." }];
        etapes.push({ type: "message", cible: id, acteur: id, texte: "😡 Rage !", couleur: "#e53935" });
        etapes.push({ type: "rage", cible: id, usee: true, liste: c.etats, pose: ETAT_RAGE });
    });
    return etapes;
}

// (v360) LA RÉGÉNÉRATION INSOLENTE (Berserker, niveau 5) : chaque ennemi que
// le dé du cerveau a pris (`pris`) est Provoqué 2 manches ; lui reprend 20 PV.
export const CHANCE_REGENERATION_INSOLENTE = 80;
export const SOIN_REGENERATION_INSOLENTE = 20;
export function regenerationInsolente(suivant, idLanceur, pris) {
    const etapes = [];
    const c = combattant(suivant, idLanceur);
    if (!c) return etapes;
    ennemisSurLaCarte(suivant, idLanceur).forEach(x => {
        if (pris[x.id] !== true) {
            etapes.push({ type: "etatRate", cible: x.id, nom: "Provocation", ...(resisteA(x, "Provocation") ? { resiste: true } : {}) });
            return;
        }
        if (gardeAnnule(x, "Provocation", etapes)) return;
        x.etats = [...(x.etats || []).filter(e => e && e.nom !== "Provocation"),
                   { nom: "Provocation", duree: 2, idProvocateur: idLanceur, desc: "Ne voit plus que celui qui l'a provoqué." }];
        etapes.push({ type: "etats", cible: x.id, pose: "Provocation", liste: x.etats });
    });
    if (!enSursis(c)) {
        const part = 100 + nombre(c.atouts && c.atouts.soinsRecus) + regleDesEtats(c, "soinsRecus");
        const soin = Math.max(0, Math.round(SOIN_REGENERATION_INSOLENTE * part / 100));
        const avant = nombre(c.pv);
        c.pv = Math.min(nombre(c.pvMax), avant + soin);
        if (c.pv > avant) etapes.push({ type: "soin", cible: idLanceur, acteur: idLanceur, montant: c.pv - avant, pvApres: c.pv });
    }
    return etapes;
}
// (v358) L'Inquisiteur : +1 dégât à chaque attaque magique de feu.
export const bonusFeu = (lanceur, attaque) => (attaque && attaque.element === "Feu" && attaque.typeRes === "Magique"
    && !attaque.isHeal && !attaque.isShield) ? nombre(lanceur && lanceur.atouts && lanceur.atouts.degatsFeu) : 0;
export const bonusContreRace = (lanceur, cible) => {
    const atouts = (lanceur && lanceur.atouts) || {};
    return ((cible && cible.race === "Vargen") ? nombre(atouts.degatsContreVargen) : 0)
         + ((cible && ARCHETYPES_MAGES_SOUTIENS.includes(cible.archetype)) ? nombre(atouts.degatsContreMages) : 0);
};

// (v360) LA RAGE du Berserker : esquive et parade à 0, tant qu'elle dure.
export const ETAT_RAGE = "Rage";
const enRage = (c) => !!(c && Array.isArray(c.etats) && c.etats.some(e => e && e.nom === ETAT_RAGE));
export const esquiveDe     = (c) => enRage(c) ? 0 : Math.max(nombre(c && c.def && c.def.esquive)  + bonusDesEtats(c, "esquive")
                                  + regleDesEtats(c, "esquive"), planchersEsquive(c));
// Un plancher d'esquive posé par un état (Nuée de chauve-souris : au moins
// 40 %). L'esquive déjà plus haute reste plus haute ; sinon elle monte au
// plancher, malus compris.
function planchersEsquive(c) {
    const planchers = ((c && c.etats) || []).filter(e => e && e.esquiveMin !== undefined).map(e => nombre(e.esquiveMin));
    // Sans plancher, rien ne retient l'esquive : un Étourdi la fait bien
    // descendre sous zéro.
    return planchers.length ? Math.max(...planchers) : -Infinity;
}
export const paradeDe      = (c) => enRage(c) ? 0 : nombre(c && c.def && c.def.parade)   + bonusDesEtats(c, "parade")
                                  + regleDesEtats(c, "parade");
export const defPhysiqueDe = (c) => nombre(c && c.def && c.def.physique) + bonusDesEtats(c, "resPhys");
export const defMagiqueDe  = (c) => nombre(c && c.def && c.def.magique)  + bonusDesEtats(c, "resMag");
export const critiqueDe    = (c) => nombre(c && c.def && c.def.critique) + bonusDesEtats(c, "critique");

export const aLEtat = (c, nom) => (c && c.etats ? c.etats : []).some(e => e && e.nom === nom);

// =========================================================================
//  LA POUSSÉE : OÙ LA CIBLE ATTERRIT
// =========================================================================

// Une plaine sans obstacle : ce que voit le noyau quand personne ne lui passe
// de plateau (un banc, un rejeu hors du jeu).
const PLAINE = { etatCase: () => ({ bloquee: false, supprimee: false, difficile: false }) };

// Une case où l'on peut atterrir : ni mur, ni trou, ni voisin debout dessus.
// Contrairement au Bond, une poussée ne survole personne — c'est la règle de
// l'ancien moteur, reprise telle quelle.
export function caseLibre(etat, plateau, q, r, idIgnore) {
    const carte = plateau || PLAINE;
    const dessus = (carte.etatCase ? carte.etatCase(q, r) : null) || {};
    if (dessus.bloquee || dessus.supprimee) return false;
    const table = (etat && etat.combattants) || {};
    return !Object.keys(table).some(id => {
        if (id === idIgnore) return false;
        const c = table[id];
        return c && !c.aTerre && c.q === q && c.r === r;
    });
}

//  On prolonge la ligne lanceur → cible, case par case, et on s'arrête au
//  premier obstacle. La géométrie est celle de l'ancien moteur, reprise au
//  caractère près (interpolation en coordonnées cubiques, puis arrondi) : une
//  poussée en diagonale doit partir dans la même direction qu'avant.
//
//  `estLibre` est fourni par l'appelant — le noyau ne connaît ni le plateau ni
//  qui se tient où, on les lui passe. Rendre `null`, c'est « bloquée » : la
//  cible ne bouge pas d'un pouce.
export function destinationPoussee(lanceur, cible, cases, estLibre, info) {
    const distance = distanceHex(lanceur, cible);
    if (!Number.isFinite(distance) || distance === 0) return null;

    const lerp = (a, b, t) => a + (b - a) * t;
    const arrondiCube = (q, r, s) => {
        let rq = Math.round(q), rr = Math.round(r), rs = Math.round(s);
        const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
        if (dq > dr && dq > ds) rq = -rr - rs;
        else if (dr > ds) rr = -rq - rs;
        return { q: rq, r: rr };
    };
    // Le millionième de case évite une ligne parfaitement à cheval entre deux
    // colonnes, qui partirait d'un côté ou de l'autre selon l'arrondi.
    const a = { q: lanceur.q + 1e-6, r: lanceur.r + 1e-6, s: -lanceur.q - lanceur.r - 2e-6 };
    const b = { q: cible.q + 1e-6, r: cible.r + 1e-6, s: -cible.q - cible.r - 2e-6 };

    let arrivee = null;
    for (let i = 1; i <= nombre(cases, 2); i++) {
        const t = (distance + i) / distance;
        const pt = arrondiCube(lerp(a.q, b.q, t), lerp(a.r, b.r, t), lerp(a.s, b.s, t));
        // La case qui l'arrête : un obstacle, un mur ou une unité (l'Impact
        // cinétique s'en sert pour la collision).
        if (!estLibre(pt.q, pt.r)) { if (info) info.bloque = pt; break; }
        arrivee = pt;
    }
    return arrivee;
}

// L'IMPACT CINÉTIQUE (talent, v237 — Nico) : la collision se paie en part du
// COÛT EN FATIGUE de la compétence, en dégâts PHYSIQUES (l'armure les réduit).
// La cible poussée qui percute une unité en prend 10 %, l'unité percutée 6 % ;
// envoyée dans un obstacle (mur, case bloquée), elle en prend 16 %. Rien de
// percuté : elle recule, sans dégâts.
export const IMPACT_CIBLE_PCT = 10;
export const IMPACT_PERCUTE_PCT = 6;
export const IMPACT_OBSTACLE_PCT = 16;

// Le sens inverse de la Poussée : on tire la cible vers le lanceur au lieu de
// la repousser. Même géométrie (interpolation cubique, arrondi au caractère
// près — un tirage en diagonale doit partir dans la même direction qu'avant),
// avec deux différences qui tiennent à ce que « tirer » veut dire :
//   - au contact (distance ≤ 1), il n'y a rien à tirer — aucune direction
//     n'existerait, et un jeu de un million de cases ne trancherait rien ;
//   - on ne va jamais jusqu'au bout : la cible ne doit jamais atterrir SUR
//     la case du lanceur, elle vient s'arrêter juste avant.
export function destinationTraction(lanceur, cible, cases, estLibre) {
    const distance = distanceHex(lanceur, cible);
    if (!Number.isFinite(distance) || distance <= 1) return null;

    const lerp = (a, b, t) => a + (b - a) * t;
    const arrondiCube = (q, r, s) => {
        let rq = Math.round(q), rr = Math.round(r), rs = Math.round(s);
        const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
        if (dq > dr && dq > ds) rq = -rr - rs;
        else if (dr > ds) rr = -rq - rs;
        return { q: rq, r: rr };
    };
    // On part de la cible et on avance vers le lanceur — le sens inverse de
    // la Poussée, tout le reste est identique.
    const a = { q: cible.q + 1e-6, r: cible.r + 1e-6, s: -cible.q - cible.r - 2e-6 };
    const b = { q: lanceur.q + 1e-6, r: lanceur.r + 1e-6, s: -lanceur.q - lanceur.r - 2e-6 };

    // Jamais jusqu'au bout (i = distance atterrirait sur le lanceur lui-même).
    const maxPas = Math.min(nombre(cases, 3), distance - 1);
    let arrivee = null;
    for (let i = 1; i <= maxPas; i++) {
        const t = i / distance;
        const pt = arrondiCube(lerp(a.q, b.q, t), lerp(a.r, b.r, t), lerp(a.s, b.s, t));
        if (!estLibre(pt.q, pt.r)) break;
        arrivee = pt;
    }
    return arrivee;
}

// La distance hexagonale, en coordonnées axiales. La même formule que partout
// ailleurs dans le jeu — elle décide du malus de tir à bout portant.
export function distanceHex(a, b) {
    if (!a || !b || a.q === null || b.q === null) return Infinity;
    return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
}

// Voir de A à B, c'est n'avoir aucun mur entre les deux. On tire la ligne
// droite, case par case, et le premier obstacle la coupe. Portage à
// l'identique de verifierLigneDeVue (moteur_effets.js) : mêmes coordonnées
// cubiques, même millionième de case pour départager une ligne à cheval, et
// seules les cases BLOQUÉES arrêtent le regard — un trou dans le sol se
// survole des yeux.
export function ligneDeVue(plateau, a, b) {
    const carte = plateau || PLAINE;
    const distance = distanceHex(a, b);
    if (!Number.isFinite(distance) || distance <= 1) return true;

    const lerp = (x, y, t) => x + (y - x) * t;
    const arrondiCube = (q, r, s) => {
        let rq = Math.round(q), rr = Math.round(r), rs = Math.round(s);
        const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
        if (dq > dr && dq > ds) rq = -rr - rs;
        else if (dr > ds) rr = -rq - rs;
        return { q: rq, r: rr };
    };
    const ca = { q: a.q + 1e-6, r: a.r + 1e-6, s: -a.q - a.r - 2e-6 };
    const cb = { q: b.q + 1e-6, r: b.r + 1e-6, s: -b.q - b.r - 2e-6 };

    for (let i = 1; i < distance; i++) {
        const t = i / distance;
        const pt = arrondiCube(lerp(ca.q, cb.q, t), lerp(ca.r, cb.r, t), lerp(ca.s, cb.s, t));
        const dessus = (carte.etatCase ? carte.etatCase(pt.q, pt.r) : null) || {};
        if (dessus.bloquee) return false;
    }
    return true;
}

// =========================================================================
//  LA CONFUSION — QUAND LA CARTE PART DE TRAVERS
// =========================================================================
//  Règle de Nico : À CHAQUE TECHNIQUE DU CONFUS, UN SEUL JET SUR 100, et il se
//  passe forcément UNE de ces quatre choses :
//
//    •  1–40  la carte part de travers : il s'attaque lui-même, ou attaque un
//              ALLIÉ au hasard autour de lui (moitié-moitié ; personne à portée
//              → sur lui) ;
//    • 41–60  il s'enfuit, comme sous la Peur (joué par le cerveau : voir
//              suitesDeConfusion, cerveau_combat.js) — SANS lancer sa carte ;
//    • 61–80  il n'est plus confus : la confusion se dissipe D'ABORD, et la
//              carte part comme voulue ;
//    • 81–100 il ne se passe rien : il reste confus, et sa carte ne part pas.
//
//  Nico : « l'attaque ne se fait que quand il est confus et le fait sur un
//  allié à lui ou sur soi-même ; s'il fuit, il ne la fait pas. Et s'il n'est
//  plus confus, alors il fait son attaque normale. » La carte partait jusqu'ici
//  comme voulue dans trois cas sur quatre — on la voyait frapper, PUIS le
//  confus s'enfuir. `annulee` : la carte ne part pas (fuite, rien) ; rien
//  n'est payé (resoudreCarte).
//
//  UNE CARTE SANS ATTAQUE NE PART PAS SUR UN AUTRE : un soin, un bouclier, une
//  pose d'état qui partirait de travers se retourne sur le confus — on ne
//  rate pas un soin sur un inconnu, on se le donne à soi.
//
//  Les dés sont tirés ICI, par le cerveau, avec ceux de la carte : le même
//  résultat pour tous les postes. Ils ne sont tirés QUE si le lanceur est
//  confus — une carte ordinaire consomme exactement les mêmes dés qu'avant.
export const CONFUSION_TRAVERS   = 40;   // 1–40
export const CONFUSION_FUITE     = 20;   // 41–60
export const CONFUSION_DISSIPEE  = 20;   // 61–80 (81–100 : rien)

export function appliquerConfusion(etat, action, plateau, des) {
    const lanceur = combattant(etat, action.idLanceur);
    if (!lanceur || !aLEtat(lanceur, "Confusion")) return action;

    const jet = des.d100();
    const travers = jet <= CONFUSION_TRAVERS;
    const fuite = !travers && jet <= CONFUSION_TRAVERS + CONFUSION_FUITE;
    const dissipee = !travers && !fuite && jet <= CONFUSION_TRAVERS + CONFUSION_FUITE + CONFUSION_DISSIPEE;
    const issue = travers ? "travers" : fuite ? "fuite" : dissipee ? "dissipee" : "rien";

    const attaques = action.attaques || [];
    const alterations = action.alterations || [];

    // De travers : sur lui, ou sur un ALLIÉ au hasard à portée de la carte.
    let idCible = null;
    let surSoi = false;
    if (travers) {
        const versUnAllie = des.d100() > 50;
        if (versUnAllie && attaques.length > 0) {
            const config = attaques[0] || alterations[0] || {};
            const portee = Math.max(nombre(config.rangeMax, 1), nombre(action.porteeMinTraction, 0));
            const table = etat.combattants || {};
            const possibles = Object.keys(table).filter(id => {
                if (id === action.idLanceur) return false;
                const c = table[id];
                if (!c || c.aTerre || c.estIllusion) return false;
                if ((c.camp || "Allié") !== (lanceur.camp || "Allié")) return false;
                if (distanceHex(lanceur, c) > portee) return false;
                return ligneDeVue(plateau, lanceur, c);
            }).sort();
            if (possibles.length) idCible = des.parmi(possibles);
        }
        surSoi = !idCible;   // pas d'allié à portée, ou une carte sans attaque : sur lui
    }

    const confusion = { issue, soi: surSoi, hasard: !!idCible, idCible, fuite, dissipee,
                        ...(fuite || issue === "rien" ? { annulee: true } : {}) };
    if (!surSoi && !idCible) return { ...action, confusion };

    const cibles = surSoi ? [action.idLanceur] : [idCible];
    // Les déplacements forcés n'ont aucun sens sur place : on ne se pousse pas
    // soi-même. Ils ne gardent que l'allié visé, s'il y en a un.
    const ciblesDeplacement = idCible ? [idCible] : [];
    return {
        ...action,
        attaques: attaques.map(a => ({ ...a, cibles })),
        alterations: alterations.map(alt => ({
            ...alt,
            cibles: (alt.estPoussee || alt.estTraction || alt.estPeur) ? ciblesDeplacement : cibles
        })),
        isZone: false,
        confusion
    };
}

// =========================================================================
//  LE CHARME FRATRICIDE (Sorcier, niveau 5)
// =========================================================================
//  L'ennemi charmé joue sa prochaine compétence sur l'un de SES alliés : un au
//  hasard, à portée de la carte et en vue. Aucun allié à portée : la carte se
//  perd. Le charme s'use sur cette carte (resoudreCarte retire l'état) ; il
//  dure au plus 2 manches s'il n'a pas servi. Les dés ne sont tirés que si le
//  lanceur est charmé.
export const ETAT_CHARME = "Charmé";
export const MANCHES_CHARME = 2;
export function appliquerCharme(etat, action, plateau, des) {
    const lanceur = combattant(etat, action.idLanceur);
    if (!lanceur || !aLEtat(lanceur, ETAT_CHARME)) return action;
    const attaques = action.attaques || [];
    const alterations = action.alterations || [];
    const portee = Math.max(1, ...attaques.map(a => nombre(a.rangeMax, 1)), ...alterations.map(a => nombre(a.rangeMax, 1)),
                            nombre(action.porteeMinTraction, 0));
    const table = etat.combattants || {};
    const allies = Object.keys(table).filter(id => {
        if (id === action.idLanceur) return false;
        const c = table[id];
        if (!c || c.aTerre || c.estIllusion) return false;
        if ((c.camp || "Allié") !== (lanceur.camp || "Allié")) return false;
        if (distanceHex(lanceur, c) > portee) return false;
        return ligneDeVue(plateau, lanceur, c);
    }).sort();
    const idCible = allies.length ? des.parmi(allies) : null;
    const cibles = idCible ? [idCible] : [];
    return {
        ...action,
        attaques: attaques.map(a => ({ ...a, cibles })),
        alterations: alterations.map(alt => ({ ...alt, cibles })),
        isZone: false,
        charme: { idCible }
    };
}

// LA FIN DE LA BOUCLE : le confus s'en remet (jet 61–80). Rend les étapes — le
// cerveau l'appelle APRÈS la carte et la fuite (suitesDeConfusion).
export function dissiperConfusion(etat, idLanceur) {
    const c = combattant(etat, idLanceur);
    if (!c || !aLEtat(c, "Confusion")) return [];
    c.etats = (c.etats || []).filter(e => e && e.nom !== "Confusion");
    return [
        { type: "message", cible: idLanceur, acteur: idLanceur, texte: "Confusion dissipée !", couleur: "#33cc66", confusion: "dissipee" },
        { type: "etats", cible: idLanceur, liste: c.etats }
    ];
}

// =========================================================================
//  2. LES DÉS DE LA CARTE
// =========================================================================
//  Portage fidèle de tirerLesDesDeLaCarte : un seul tirage pour toute la carte,
//  rangé par cible, embarqué dans l'action. Ce qui change ici, c'est la source
//  du hasard — la graine de l'état, et non Math.random() — et le fait qu'on
//  lise les défenses dans l'état plutôt que dans une variable globale.
//
//  L'ORDRE DES TIRAGES COMPTE. Deux exécutions ne donnent la même partie que si
//  elles consomment les dés dans le même ordre : attaques d'abord, altérations
//  ensuite, chacune dans l'ordre où la carte les porte. Ne pas réordonner.

// LE CONTRE NE SE POSE QUE SUR SOI (v255) : quelle que soit la cible qu'on lui
// a donnée — un allié choisi par une créature, la cible du reste de la carte —,
// il part sur le lanceur. Appliqué avant les dés ET avant la résolution, pour
// que les deux lisent les mêmes cibles. Pur.
export const estSurSoiSeulement = (alt) => !!alt && (!!alt.soiSeulement || alt.nom === "Contre");
// (v558) Nico : « technique dégâts + soin : le soin doit se faire automatiquement sur le lanceur et uniquement sur le
// lanceur si dans l'attaque il y a une source de soin et une de dégâts ». Un soin (ni bouclier ni purification) posé
// sur une carte qui frappe part sur le lanceur, quelle que soit la cible reçue (celle de l'attaque, un allié, la zone).
export const estSoinPur = (a) => !!a && !!a.isHeal && !a.isShield && !(nombre(a.purifChance) > 0);
export function frappeEtSoigne(action) {
    const attaques = (action && action.attaques) || [];
    return attaques.some(a => a && !a.isHeal && !a.isShield) && attaques.some(estSoinPur);
}
export function ciblesSurSoi(action, idLanceur) {
    if (!idLanceur || !action) return action;
    const alterations = action.alterations || [];
    const frappe = (action.attaques || []).some(a=>a && !a.isHeal && !a.isShield);
    const personnel = alt => estSurSoiSeulement(alt) || (frappe && alt?.nom === "Absorption");
    let resultat = action;
    if (alterations.some(personnel))
        resultat = { ...resultat, alterations: alterations.map(alt => personnel(alt) ? { ...alt, cibles: [idLanceur] } : alt) };
    if (frappe && action.attaques.some(a=>a.isHeal || a.isShield))
        resultat = { ...resultat, attaques: action.attaques.map(a => a.isHeal || a.isShield ? { ...a, cibles: [idLanceur] } : a) };
    return resultat;
}

export function tirerDesCarte(etat, plan, idLanceur, critique, des) {
    plan = ciblesSurSoi(plan, idLanceur);
    const jets = { attaqueRatee: false, parCible: {} };
    const lanceur = combattant(etat, idLanceur);

    // Étourdi : une chance de rater complètement sa technique — le chiffre
    // vient du tableau des états, il ne traîne plus en dur ici.
    const echec = regleDesEtats(lanceur, "echecTechnique");
    if (echec > 0) jets.attaqueRatee = des.d100() <= echec;

    const pourCible = (id) => {
        if (!jets.parCible[id]) jets.parCible[id] = { etats: {} };
        return jets.parCible[id];
    };
    // Esquive OU parade : c'est la meilleure des deux qui protège. On retient
    // LAQUELLE, sans tirer un dé de plus : c'est ce qui permet à l'écran
    // d'annoncer « Paré 🛡️ » plutôt que « Esquivé 💨 » quand c'est la parade qui
    // a sauvé la mise. L'ancien moteur le disait déjà ; le nouveau ne le
    // transmettait pas.
    const jetDeDefense = (id) => {
        const c = combattant(etat, id);
        const esq = esquiveDe(c);
        const par = paradeDe(c);
        const reussi = des.d100() <= Math.max(esq, par);
        if (reussi) pourCible(id).parade = par > esq;
        return reussi;
    };

    (plan.attaques || []).forEach(attaque => {
        // LA DISTORSION MENTALE ne demande aucun jet de défense (plus bas).
        if (attaque.distorsion) return;
        (attaque.cibles || []).forEach(id => {
            const c = pourCible(id);
            // Un soin ne s'esquive pas.
            if (c.esquive === undefined) c.esquive = attaque.isHeal ? false : jetDeDefense(id);
            // LE REMPART (v347, Nico : « divise l'attaque en deux attaques, chacun
            // la reçoit comme une attaque indépendante ») : le Protecteur qui
            // couvre la cible a SES jets d'esquive et de parade pour sa moitié.
            if (c.rempart === undefined && !attaque.isHeal && !attaque.isShield) {
                const p = protecteurRempart(etat, combattant(etat, id));
                if (p) {
                    const esq = esquiveDe(p), par = paradeDe(p);
                    const evite = des.d100() <= Math.max(esq, par);
                    c.rempart = { id: p.id, esquive: evite, parade: evite && par > esq };
                }
            }
            if ((attaque.purifChance || 0) > 0 && c.purifie === undefined) {
                c.purifie = critique || des.d100() <= attaque.purifChance;
                // Le tirage de l'état retiré se fait ICI, avec les autres dés :
                // tous les postes retirent ainsi le même.
                if (c.purifie) c.purifJet = des.d100();
            }
        });
    });

    // LA DISTORSION MENTALE NE S'ESQUIVE NI NE SE PARE (v260, Nico : « dégâts
    // bruts qui ne prennent pas en compte l'esquive et la parade de la
    // cible ») : sa cible n'a pas de jet de défense, et les états de la carte
    // la suivent. Seul un autre coup de la même carte (une attaque physique ou
    // magique sur la même cible) garde le sien — il a été tiré juste au-dessus,
    // et n'arrête pas la Distorsion (resoudreCarte).
    (plan.attaques || []).forEach(attaque => {
        if (!attaque.distorsion) return;
        (attaque.cibles || []).forEach(id => {
            const c = pourCible(id);
            if (c.esquive === undefined) c.esquive = false;
        });
    });

    // LUMIÈRE (Chasseur de mages) : un jet par cible, pour passer outre sa
    // défense magique — un critique l'impose, comme il impose les états. Un
    // second jet (lumiereAveugle, 8 % dès le niveau 1) aveugle la cible : ses
    // cases de noir se tirent ici, avec les autres dés. Rien n'est tiré pour
    // une carte sans Lumière.
    (plan.attaques || []).forEach(attaque => {
        if (!(nombre(attaque.chanceLumiere) > 0)) return;
        const aveugle = nombre(lanceur && lanceur.atouts && lanceur.atouts.lumiereAveugle);
        (attaque.cibles || []).forEach(id => {
            const c = pourCible(id);
            if (c.lumiere === undefined) c.lumiere = critique || des.d100() <= Math.min(100, nombre(attaque.chanceLumiere));
            if (aveugle > 0 && c.lumiereAveugle === undefined) {
                c.lumiereAveugle = des.d100() <= chanceFaceA(combattant(etat, id), ETAT_AVEUGLE, aveugle);
                if (c.lumiereAveugle) c.noirLumiere = { [id]: tirerDirectionsAveugle(des) };
            }
        });
    });

    // MAÎTRISE DE LA LUMIÈRE (Prêtre de la lumière, niveau 1 depuis la v359 ;
    // Chasseur de mages de la v237 à la v355) : un sort de FOUDRE a 33 % de
    // chance FIXE d'aveugler chaque cible qu'il vise. Elle ne s'additionne pas
    // à l'Aveuglement que porterait la carte : sur une cible que la carte veut
    // aveugler, c'est la plus forte des deux chances, en un seul jet (plus
    // bas, chanceEtatDe) ; sur les autres, un jet à elle, après les états.
    const maitrise = nombre(lanceur && lanceur.atouts && lanceur.atouts.maitriseLumiere);
    const estFoudre = (a) => !!a && !a.isHeal && !a.isShield && a.typeRes === "Magique"
                             && (a.element === "Foudre" || (a.elements || []).includes("Foudre"));
    if (maitrise > 0) (plan.attaques || []).filter(estFoudre).forEach(a => (a.cibles || []).forEach(id => {
        pourCible(id).maitriseLumiere = maitrise;
    }));

    (plan.alterations || []).forEach(alt => {
        (alt.cibles || []).forEach(id => {
            const c = pourCible(id);
            // Carte sans dégâts : c'est ici que se joue l'esquive de la cible.
            // Un soutien (Absorption, Contre) ne s'esquive pas : on ne se dérobe
            // pas au bouclier que l'on reçoit, qu'on se le pose ou qu'un allié
            // nous l'offre.
            if (c.esquive === undefined) c.esquive = alt.isHeal ? false : jetDeDefense(id);
            // Un coup critique impose les effets de la carte, sans jet — sauf
            // à une cible qui y résiste (v260) : un dé, à 75 %.
            if (c.etats[alt.nom] === undefined) {
                const cibleEtat = combattant(etat, id);
                c.etats[alt.nom] = (critique && !resisteA(cibleEtat, alt.nom) && !immuniseA(cibleEtat, alt.nom))
                    || des.d100() <= (critique ? chanceFaceA(cibleEtat, alt.nom, 100) : chanceEtatDe(lanceur, alt, cibleEtat, c));
            }
            // L'AVEUGLEMENT tire ICI les 3 cases de noir autour de sa cible —
            // avec les autres dés, pour que tous les postes voient le même noir.
            // Les dés ne sont tirés que pour cet état et seulement s'il prend :
            // les autres cartes gardent exactement la même suite de dés.
            if (alt.nom === ETAT_AVEUGLE && c.etats[alt.nom] === true && c.aveugle === undefined) {
                c.aveugle = tirerDirectionsAveugle(des);
            }
            // LA BOUSCULADE DE LA POUSSÉE. Une cible poussée peut en plus perdre
            // pied : un second jet, sur la seule Poussée, qui lui coûte une part
            // de son énergie. Le dé n'est tiré QUE pour cet état-là — ajouter un
            // tirage pour tout le monde décalerait la suite des dés de toutes
            // les autres cartes du jeu.
            if (alt.nom === "Poussée" && c.bouscule === undefined) {
                c.bouscule = des.d100() <= CHANCE_BOUSCULADE_POUSSEE;
            }
        });
    });

    // Le jet de la Maîtrise de la lumière sur les cibles que la carte ne
    // cherchait pas à aveugler : le noir se tire avec (lumiereAveugle, comme
    // l'ancienne Lumière — resoudreCarte le pose sur la cible touchée).
    if (maitrise > 0) Object.keys(jets.parCible).forEach(id => {
        const c = jets.parCible[id];
        if (!(c.maitriseLumiere > 0) || c.etats[ETAT_AVEUGLE] !== undefined || c.lumiereAveugle !== undefined) return;
        c.lumiereAveugle = des.d100() <= chanceFaceA(combattant(etat, id), ETAT_AVEUGLE, c.maitriseLumiere);
        if (c.lumiereAveugle) c.noirLumiere = { [id]: tirerDirectionsAveugle(des) };
    });

    // --- LES JETS DE L'ÉQUIPEMENT -----------------------------------------
    //  Percer une armure ou ignorer les résistances se joue une fois ici, PAR
    //  CIBLE : sans ça, un poste verrait le coup passer et l'autre non — même
    //  raison que l'esquive juste au-dessus. C'est une chance du LANCEUR
    //  (l'arme qu'il tient), appliquée à chaque cible frappée par une attaque
    //  qui porte vraiment (ni soin, ni bouclier).
    const frappantes = (plan.attaques || [])
        .filter(a => !a.isHeal && !a.isShield && (a.valeurBrute || 0) > 0);
    const equipLanceur = (lanceur && lanceur.equip) || {};
    const ignoreArmure = nombre(equipLanceur.ignoreArmure);
    const ignoreResistances = nombre(equipLanceur.ignoreResistances);
    if (ignoreArmure > 0 || ignoreResistances > 0) {
        frappantes.forEach(attaque => {
            (attaque.cibles || []).forEach(id => {
                const c = pourCible(id);
                c.equip = c.equip || {};
                if (ignoreArmure > 0 && c.equip.ignoreArmure === undefined) {
                    c.equip.ignoreArmure = des.d100() <= ignoreArmure;
                }
                if (ignoreResistances > 0 && c.equip.ignoreResistances === undefined) {
                    c.equip.ignoreResistances = des.d100() <= ignoreResistances;
                }
            });
        });
    }

    // Ce que l'équipement déclenche APRÈS la carte : élan d'initiative,
    // bénédiction de soin, pas de retraite. "frappe"/"soigne" regardent le
    // TYPE de la carte, pas si le coup a atterri — une arme de contact offre
    // son pas de retraite même sur une cible qui esquive : c'est le geste qui
    // compte, pas le résultat, exactement comme dans l'ancien moteur.
    const frappe = frappantes.length > 0;
    const soigne = (plan.attaques || []).some(a => a.isHeal && (a.valeurBrute || 0) > 0);
    jets.equipLanceur = [];
    jets.equipBenedictions = [];
    (equipLanceur.effetsSpeciaux || []).forEach(e => {
        if (e.buff && frappe && des.d100() <= (e.chance || 0)) jets.equipLanceur.push(e.buff);
        if (e.buffSoi && soigne) jets.equipLanceur.push(e.buffSoi);
        if (e.beniSoin && soigne) jets.equipBenedictions.push(e.beniSoin);
    });
    jets.equipPasOfferts = frappe ? nombre(equipLanceur.hexApresAttaque) : 0;

    return jets;
}

// UNE CARTE QUI N'ÉTALE QUE (v260, Nico : « étalement des dégâts et soins :
// pas de critique possible ») : tous ses dégâts et soins sont étalés — elle ne
// critique pas. Une carte qui frappe aussi d'un coup garde son critique, mais
// ses parts étalées, elles, ne sont jamais doublées (chaineDeDegats).
export function carteToutEtalee(action) {
    const portants = ((action && action.attaques) || [])
        .filter(a => a && !a.isShield && decimal(a.valeurBrute) > 0);
    return portants.length > 0 && portants.every(a => !!a.estEtalement);
}

// Le coup critique : un jet par carte, réservé aux héros. Les créatures
// frappent toujours normalement — c'est une règle du jeu, et elle est vérifiée
// ici ET au moment d'appliquer, parce qu'une action reçue peut mentir.
export function tirerCritique(etat, idLanceur, des) {
    const c = combattant(etat, idLanceur);
    if (!c || c.estMonstre) return false;
    return des.d100() <= critiqueDe(c);
}

// LA TRICHE DES CRÉATURES : un bonus fixe sur ce qu'elles infligent ET ce
// qu'elles soignent, selon leur stature. Un héros calcule sa carte au point
// près ; une créature, elle, tape un peu plus fort et soigne un peu plus,
// sans qu'aucune règle de fiche ne l'explique — c'est délibéré, pour que le
// combat reste dur sans multiplier les points de vie des monstres. Nico l'a
// posé comme un réglage provisoire ; s'il change, ce tableau est le seul
// endroit à toucher. (Revu par Nico : 0 / 1 / 2 / 3, au lieu de 3 / 4 / 5 / 6 ;
// puis +1 partout : 1 / 2 / 3 / 4 ; puis -1 partout : 0 / 1 / 2 / 3.)
//
// RÉGLABLE À LA VOLÉE (Nico, v252 : « mets dans Paramètres > Monstres, en
// haut du tableau, la valeur de dégâts qu'on pourra modifier à la volée ») :
// le tableau des monstres (monstres.js) la règle ici, sur chaque poste, dès
// qu'elle change. Ces chiffres sont ceux d'origine.
//
// EN POURCENTAGE (Nico, v255 : « les dégâts triche aux monstres, mets plutôt
// en % sur tous leurs dégâts et soins existants ; change le tableau et mets 10 %
// à chaque »). Le bonus n'est plus un point fixe ajouté au brut, mais une part
// de ce brut : +10 % pour chaque stature, à l'origine. bonusMonstreDe rend ce
// pourcentage ; appliquerBonusMonstre l'applique à une valeur.
export const BONUS_MONSTRE_DEFAUT = Object.freeze({ "Petit": 10, "Normal": 10, "Élite": 10, "Boss": 10 });
const TABLE_BONUS_MONSTRE = { ...BONUS_MONSTRE_DEFAUT };

export function reglerBonusMonstres(table) {
    Object.keys(BONUS_MONSTRE_DEFAUT).forEach(palier => {
        const brut = table ? table[palier] : undefined;
        const v = brut === undefined || brut === null || brut === "" ? NaN : Number(brut);
        TABLE_BONUS_MONSTRE[palier] = Number.isFinite(v) ? Math.round(v) : BONUS_MONSTRE_DEFAUT[palier];
    });
    return { ...TABLE_BONUS_MONSTRE };
}
export const bonusMonstresActuels = () => ({ ...TABLE_BONUS_MONSTRE });

// (v406) Nico : « Dégâts en pourcentage, Points de vie en valeur fixe et Soins
// en valeur fixe, indépendants les uns des autres ». Le % de triche (la table
// ci-dessus) ne vaut plus que pour les DÉGÂTS des créatures ; leurs SOINS
// reçoivent leur propre % (v547 ; une valeur fixe en v406), celui du niveau du
// groupe (Paramètres > Monstres, réglé ici par monstres.js) ; les PV en plus sont
// posés sur la fiche à la création (monstres.js). Le LEADER garde son % sur les
// dégâts ET les soins.
// (v547) Nico : « que Soins en plus deviennent pourcentage de soins en plus ». Plus de valeur fixe : le
// % du niveau du groupe sur le brut de chaque soin d'une créature (négatif permis), qui s'ajoute à celui
// du leader, comme pour les dégâts.
export const SOIN_MONSTRE_DEFAUT = 0;
let SOIN_PCT_MONSTRE = SOIN_MONSTRE_DEFAUT;
export function reglerSoinsMonstres(valeur) {
    const v = valeur === undefined || valeur === null || valeur === "" ? NaN : Number(valeur);
    SOIN_PCT_MONSTRE = Number.isFinite(v) ? v : SOIN_MONSTRE_DEFAUT;
    return SOIN_PCT_MONSTRE;
}
export const soinsMonstresActuels = () => SOIN_PCT_MONSTRE;

// Le pourcentage de triche d'un combattant SUR SES DÉGÂTS (0 pour un héros) :
// celui du niveau du groupe (v263/v402, posé par stature), plus, pour un
// LEADER (v262), le sien : +15 % à l'origine (leaderActuel, combat_etat.js).
// (v406) Il ne touche plus les soins : voir bonusSoinMonstreDe.
// (v416) Plus son % de dégâts aléatoire, tiré à sa création dans la plage de
// Paramètres › Monstres (aleaDegats, négatif permis) : Nico, « le % de dégâts
// s'ajoute à celui existant en fonction du level et si c'est un leader ».
export function bonusMonstreDe(c) {
    if (!c || !c.estMonstre) return 0;
    return (TABLE_BONUS_MONSTRE[c.palier === "Elite" ? "Élite" : c.palier] || 0)
         + (c.leader ? nombre(leaderActuel().degats) : 0)
         + nombre(c.aleaDegats);
}
// (v406) Le % sur les SOINS d'un combattant : celui du leader ; (v547) plus celui
// du niveau du groupe (reglerSoinsMonstres). 0 pour un héros.
export function bonusSoinMonstreDe(c) {
    if (!c || !c.estMonstre) return 0;
    return SOIN_PCT_MONSTRE + (c.leader ? nombre(leaderActuel().degats) : 0);
}
// (v406) Un soin d'une créature, triche comprise : (v547) un seul % sur le brut,
// celui du niveau du groupe et celui du leader. Au centième près ; l'arrondi vient
// à la fin de la chaîne ; jamais sous zéro.
export function appliquerSoinMonstre(valeur, c) {
    return appliquerBonusMonstre(valeur, bonusSoinMonstreDe(c));
}
// Une valeur de dégâts ou de soin, triche comprise (au centième près : le
// demi-point se garde jusqu'à l'arrondi de la chaîne, comme partout).
export function appliquerBonusMonstre(valeur, pct) {
    const v = decimal(valeur);
    if (!pct) return v;
    return Math.max(0, Math.round(v * (1 + nombre(pct) / 100) * 100) / 100);
}

// =========================================================================
//  L'AVEUGLEMENT
// =========================================================================
//  « 3 hexagones autour de la cible sont dans le noir : impossible d'y cibler
//  qui que ce soit. » Les 3 cases sont tirées parmi les 6 voisines au moment
//  où l'état prend, puis FIXÉES sur le plateau : ce sont ces cases-là, autour
//  de l'endroit où il a été aveuglé, qui restent dans le noir jusqu'à la fin
//  de l'état — même s'il s'en éloigne (choix de Nico). Un sort de zone, lui,
//  touche quand même ce qui s'y cache : seul le ciblage d'une cible précise
//  est empêché.
export const ETAT_AVEUGLE = "Aveuglé";
export const DIRECTIONS_HEX = [
    { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
    { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }
];
export const CASES_AVEUGLEES = 4;
// L'aveuglement de la Lumière (Chasseur de mages, effet des cartes forgées
// avant la v237) : celui de l'effet Aveuglement, 2 manches.
export const DUREE_AVEUGLE_LUMIERE = 2;
export const DESC_AVEUGLE = "4 cases autour de lui sont dans le noir : il ne peut y cibler personne (les zones y frappent quand même).";

export function tirerDirectionsAveugle(des) {
    const reste = DIRECTIONS_HEX.map(d => ({ ...d }));
    const choisies = [];
    for (let i = 0; i < CASES_AVEUGLEES && reste.length; i++) {
        const k = (Math.max(1, nombre(des.d100(), 1)) - 1) % reste.length;
        choisies.push(reste.splice(k, 1)[0]);
    }
    return choisies;
}

// Les cases fixes du noir, tirées autour de `centre` (la case de l'aveuglé
// au moment où l'état prend).
export function casesDuNoir(centre, directions) {
    return (directions || []).map(d => ({ q: nombre(centre.q) + nombre(d.q), r: nombre(centre.r) + nombre(d.r) }));
}

// Les cases dans le noir pour ce combattant. Vide s'il n'est pas aveuglé.
// Elles sont fixes : peu importe où il se tient maintenant.
export function casesDansLeNoir(c) {
    if (!c) return [];
    const etat = (c.etats || c.Etats_Alteres || []).find(e => e && e.nom === ETAT_AVEUGLE && nombre(e.duree, 1) > 0);
    if (!etat || !Array.isArray(etat.cases)) return [];
    return etat.cases.map(h => ({ q: nombre(h.q), r: nombre(h.r) }));
}

// Cette case est-elle cachée aux yeux de ce combattant ?
export function estDansLeNoir(c, hex) {
    if (!hex) return false;
    return casesDansLeNoir(c).some(h => h.q === nombre(hex.q) && h.r === nombre(hex.r));
}

// CE QUE LA PURIFICATION PEUT ENLEVER : tout état, SAUF ceux qui protègent ou
// aident celui qui les porte — l'Absorption et le Contre qu'un allié lui a
// offerts, l'Élan et les bénédictions de l'équipement, un soin étalé qui n'a
// pas fini de tomber.
export const ETATS_BIENFAISANTS = new Set(["Absorption", "Contre", "Élan", "Soin étalé", "Nuée de chauve-souris",
                                           "Bouclier anti-magie", "Lumière protectrice", "Vaudou"]);
export function estEtatNefaste(e) {
    // L'engagement (v260) n'est pas une altération : la mêlée, rien à purifier.
    return !!e && !ETATS_BIENFAISANTS.has(e.nom) && !e.bonusEquip && e.nom !== "Engagé";
}

// (v359) LA LUMIÈRE PROTECTRICE (Prêtre de la lumière, Purification par la
// lumière) : l'allié purifié la garde jusqu'au prochain état néfaste qu'il
// devrait subir — cet état-là ne prend pas, et la garde s'en va. Pas de durée
// (Nico : « jusqu'à usage ») : 999 manches. Appelée là où un état néfaste se
// pose (cartes, zones, techniques). Mute la cible, ajoute les étapes, rend
// vrai si l'état est annulé.
export const ETAT_GARDE_LUMIERE = "Lumière protectrice";
// (v359) La Désintégration par la foudre : à 2 cases, sur un ennemi à 50 %
// de ses PV ou moins.
export const PORTEE_DESINTEGRATION = 2;
export const SEUIL_DESINTEGRATION = 50;
export const DESC_GARDE_LUMIERE = "Le prochain état néfaste qu'il devrait subir est annulé.";
export function gardeAnnule(cible, nom, etapes) {
    if (!cible || !nom || !estEtatNefaste({ nom })) return false;
    const garde = (cible.etats || []).find(e => e && e.nom === ETAT_GARDE_LUMIERE);
    if (!garde) return false;
    cible.etats = cible.etats.filter(e => e !== garde);
    etapes.push({ type: "etatRate", cible: cible.id, nom, garde: true, raison: ETAT_GARDE_LUMIERE });
    etapes.push({ type: "etats", cible: cible.id, liste: cible.etats, retires: [ETAT_GARDE_LUMIERE] });
    return true;
}

// L'AUTRE TRICHE : deux états seulement, la Peur et l'Étourdi, prennent huit
// points de chance de plus quand c'est une créature qui les lance — quelle que
// soit sa stature. Ils s'ajoutent à la chance de la carte, plafonnés à 100.
export const BONUS_CHANCE_ETAT_MONSTRE = { "Peur": 8, "Étourdi": 8 };

// =========================================================================
//  LES RÉSISTANCES AUX ÉTATS (v260)
// =========================================================================
//  Plus aucune immunité nulle part (Nico : « les classes qui ont une immunité
//  à un type d'effet, remplace-les par une résistance de 25 % à cet effet,
//  permanente — ça vient déduire aux chances de réussite de cet effet de la
//  compétence lancée contre lui » ; les peuples aussi ; et les créatures :
//  « si on fait un sort de feu avec 50 % de chance de le brûler et qu'il est
//  résistant contre ça, ça fait 50 % − 25 % = 25 % »). Un état « à coup sûr »
//  (un critique, une technique de classe) prend à 75 %.
//
//  Les résistances voyagent dans `atouts.resistances` (combat_etat.js) ; un
//  combattant d'un journal d'avant porte encore `atouts.immunites` : elles
//  valent résistances, elles aussi.
export const RESISTANCE_ETAT_PCT = 25;
// Les états auxquels une créature peut résister (tirage, app.js).
export const ETATS_RESISTIBLES = ["Brûlé", "Électrifié", "Glacé", "Empoisonnement", "Saignement", "Étourdi",
                                  "Confusion", "Peur", "Immobilisation", "Provocation", "Aveuglé"];
export function resistancesDe(c) {
    const a = (c && c.atouts) || {};
    return [...new Set([...(Array.isArray(a.resistances) ? a.resistances : []),
                        ...(Array.isArray(a.immunites) ? a.immunites : [])])];
}
export const resisteA = (c, nom) => !!nom && resistancesDe(c).includes(nom);
// Ce qu'il reste d'une chance face à la résistance de la cible (jamais sous 0).
// (v358) Un IMMUNISÉ (l'Ondari Inquisiteur au Brûlé) : jamais, quelle que soit la chance.
export const immuniseA = (c, nom) => !!nom && Array.isArray(c && c.atouts && c.atouts.immunisesA) && c.atouts.immunisesA.includes(nom);
export const chanceFaceA = (c, nom, chance) => immuniseA(c, nom) ? 0
    : Math.max(0, Math.min(100, nombre(chance)) - (resisteA(c, nom) ? RESISTANCE_ETAT_PCT : 0));
// Un état « à coup sûr » (100 %) sur cette cible : pris d'office si elle n'y
// résiste pas — sans dé ; sinon un dé, à 75 %.
export function prisMalgreResistance(c, nom, des) {
    if (!resisteA(c, nom) && !immuniseA(c, nom)) return true;
    return des.d100() <= 100 - RESISTANCE_ETAT_PCT && !immuniseA(c, nom);
}

// `cible` (facultative) : ce que la cible ajoute elle-même à la chance — le
// Vampire, +20 % d'être Brûlé par un sort (brulureFacile, v237) — et ce
// qu'elle en retire : sa résistance à cet état (−25 %, v260). `jetsCible`
// (facultatif) : ses jets de la carte — un sort de foudre d'un Prêtre de la
// lumière y a noté sa Maîtrise de la lumière (l'Aveuglement prend alors la
// plus forte des deux chances, sans les additionner).
//
// Un LEADER (v262) ajoute ses points de chance (+15, à l'origine) à tout état
// que sa carte peut poser — jamais à un état que la carte ne pose pas (0 %).
export function chanceEtatDe(lanceur, alt, cible, jetsCible) {
    const base = nombre(alt && alt.chance);
    const bonus = (lanceur && lanceur.estMonstre) ? (BONUS_CHANCE_ETAT_MONSTRE[alt && alt.nom] || 0) : 0;
    const subie = (alt && alt.nom === "Brûlé" && cible && cible.atouts) ? nombre(cible.atouts.brulureFacile) : 0;
    // (Le leader n'ajoute plus de chance d'état depuis la v267 — Nico : « la
    // dernière colonne, 15 pts, on ne sait pas dans quoi : enlève-la ».)
    let chance = base + bonus + (base > 0 ? subie : 0);
    if (alt && alt.nom === ETAT_AVEUGLE && jetsCible && jetsCible.maitriseLumiere > 0) chance = Math.max(chance, jetsCible.maitriseLumiere);
    return chanceFaceA(cible, alt && alt.nom, chance);
}

// =========================================================================
//  L'ENGAGEMENT (v260)
// =========================================================================
//  Nico : « Engagé = notre personnage est engagé quand il a reçu une attaque
//  au càc à ce tour. Une attaque à distance sur une cible éloignée, alors que
//  nous sommes engagés, fera −15 % de dégâts. Le malus de −30 % au càc pour
//  les dégâts à distance, applique-le QUE si le personnage est engagé avec
//  quelqu'un. Si l'ennemi qui engage est étourdi ou confus, ça annule le
//  statut engagé tant qu'il a un de ces effets. » Et : une attaque esquivée
//  ou parée engage quand même — être attaqué au contact suffit.
//
//  UN ÉTAT D'UNE MANCHE : posé par toute attaque AU CONTACT (une technique qui
//  n'est pas à distance, sur un ennemi à une case — la morsure d'un zombie
//  comprise), il retient QUI engage (`par`) et tombe en fin de manche
//  (vieillirLesEtats). Il se recalcule à la lecture : un agresseur à terre,
//  étourdi ou confus n'engage plus (engageursDe). Les attaques d'opportunité
//  n'engagent pas : elles frappent qui quitte justement le contact.
export const ETAT_ENGAGE = "Engagé";
export const MALUS_TIR_ENGAGE_CONTACT = 30;   // un tir au contact, engagé
export const MALUS_TIR_ENGAGE_LOIN = 15;      // un tir sur une cible éloignée, engagé
export const DESC_ENGAGE = "A reçu une attaque au corps à corps à cette manche ou à la précédente : ses attaques à distance "
    + "perdent 15 % de dégâts (30 % au contact). Un agresseur étourdi ou confus ne l'engage plus.";
// v267 (Nico : « on est engagé quand un ennemi nous a attaqué au tour d'avant
// au càc ») : l'engagement court sur la manche du coup ET la suivante — c'est
// à la suivante qu'on choisit et qu'on joue sa carte en le sachant. Chaque
// agresseur garde sa manche (`depuis`) : un second agresseur ne prolonge pas
// le premier. Et l'état n'a plus d'image nulle part (Nico : « ne mets pas de
// symbole d'état, ni sur le token ni ailleurs ») — ETATS_SANS_SYMBOLE, combat.js.
export const MANCHES_ENGAGE = 2;
// (Pas d'image : le médaillon rouge « ⚔ » de l'écran le dessine — combat.js,
// SYMBOLES_ETATS et COULEUR_ETAT —, sans alourdir chaque étape du journal.)
// Ceux qui engagent ce combattant, maintenant : debout, ni étourdis, ni confus.
export function engageursDe(etat, c) {
    const e = ((c && c.etats) || []).find(x => x && x.nom === ETAT_ENGAGE);
    if (!e) return [];
    const manche = nombre(etat && etat.manche, 1);
    return [...new Set(e.par || [])].filter(id => {
        const x = combattant(etat, id);
        // Un coup de plus d'une manche : il n'engage plus (v267).
        const depuis = e.depuis && e.depuis[id];
        if (depuis !== undefined && manche - nombre(depuis) >= MANCHES_ENGAGE) return false;
        // Plus au contact : désengagé (v267, Nico : « le désengagement se fait
        // si on quitte le càc du personnage auquel on est engagé »).
        if (x && distanceHex(c, x) > 1) return false;
        return !!x && !x.aTerre && !aLEtat(x, "Étourdi") && !aLEtat(x, "Confusion");
    });
}
export const estEngage = (etat, c) => engageursDe(etat, c).length > 0;
// LE DÉSENGAGEMENT (v267) : quitter le contact d'un agresseur le retire pour de
// bon de ceux qui nous engagent — revenir à côté de lui ne réengage pas sans
// un nouveau coup. Fait sur tout l'état (combat_etat.js le refait à chaque
// déplacement rejoué, desengagerEloignes).
export function desengagerLesEloignes(etat) {
    Object.values((etat && etat.combattants) || {}).forEach(c => {
        const e = ((c && c.etats) || []).find(x => x && x.nom === ETAT_ENGAGE);
        if (!e) return;
        const restent = [...new Set(e.par || [])].filter(id => {
            const x = combattant(etat, id);
            return !!x && distanceHex(c, x) <= 1;
        });
        if (restent.length === (e.par || []).length) return;
        if (restent.length === 0) { c.etats = c.etats.filter(x => x !== e); return; }
        e.par = restent;
        if (e.depuis) e.depuis = Object.fromEntries(Object.entries(e.depuis).filter(([id]) => restent.includes(id)));
    });
}
// Une attaque qui engage : au contact (pas un tir), un vrai coup (ni soin ni
// bouclier), d'un ennemi à une case.
export function attaqueEngage(attaque, lanceur, cible) {
    return !!attaque && !attaque.isRanged && !attaque.isHeal && !attaque.isShield
        && !!lanceur && !!cible && lanceur.id !== cible.id && !lanceur.estIllusion && !cible.estIllusion
        && (lanceur.camp || "Allié") !== (cible.camp || "Allié") && distanceHex(lanceur, cible) === 1;
}
// Pose (ou complète) l'engagement de `cible` par `idAgresseur`, frappé à la
// manche `manche`. Vrai si l'état a changé.
export function engager(cible, idAgresseur, manche) {
    if (!cible || !idAgresseur) return false;
    const etats = cible.etats || [];
    const m = nombre(manche, 1);
    const deja = etats.find(x => x && x.nom === ETAT_ENGAGE);
    if (deja) {
        const depuis = { ...(deja.depuis || {}) };
        if ((deja.par || []).includes(idAgresseur) && nombre(depuis[idAgresseur], -1) === m
            && nombre(deja.duree) >= MANCHES_ENGAGE) return false;
        deja.par = [...new Set([...(deja.par || []), idAgresseur])];
        depuis[idAgresseur] = m;
        deja.depuis = depuis;
        deja.duree = MANCHES_ENGAGE;
        deja.desc = DESC_ENGAGE;
        return true;
    }
    cible.etats = [...etats, { nom: ETAT_ENGAGE, duree: MANCHES_ENGAGE, par: [idAgresseur],
                               depuis: { [idAgresseur]: m }, desc: DESC_ENGAGE }];
    return true;
}
// Le malus d'un tir quand on est engagé (en %, 0 sinon).
export function malusTirEngage(attaque, distance, engage, sansMalusContact) {
    if (!attaque || !attaque.isRanged || !engage || sansMalusContact) return 0;
    return distance <= 1 ? MALUS_TIR_ENGAGE_CONTACT : MALUS_TIR_ENGAGE_LOIN;
}

// =========================================================================
//  3. LA CHAÎNE DE DÉGÂTS
// =========================================================================
//  L'ordre des opérations EST la règle du jeu. Il est repris tel quel de
//  l'ancien moteur, et chaque ligne compte :
//
//    1. le brut, doublé si la frappe est critique (jamais un étalement) ;
//    2. le malus de tir d'un ENGAGÉ (v260) : −30 % au contact, −15 % de loin ;
//    3. l'absorption : la cible annule une part et se soigne de 10 % du brut,
//       et ce soin compte AVANT que le reste ne frappe ;
//    4. la résistance, physique ou magique selon l'attaque, réduite à zéro si
//       l'armure est percée ;
//    5. l'étalement, qui divise par le nombre de tours APRÈS les résistances
//       pour que les parts fassent exactement le total d'une attaque normale ;
//    6. le bouclier, qui encaisse avant les points de vie.
//
//  Elle rend un compte-rendu, pas un état modifié : c'est resoudreCarte qui
//  décide quoi en faire.

// UN MONTANT DIVISÉ PAR LE NOMBRE DE TOURS, en parts entières dont la somme
// fait EXACTEMENT le montant : le reste de la division va aux premières parts
// (10 sur 3 tours → 4, 3, 3). Deux tours au moins — un « étalement » sur un
// seul tour ne serait qu'un coup retardé —, deux aussi pour une carte qui
// n'en dit rien (l'étalement d'avant le choix du nombre de tours).
export function partsEtalees(montant, tours) {
    const total = Math.max(0, Math.round(nombre(montant)));
    const n = Math.max(2, Math.round(nombre(tours, 2)) || 2);
    const base = Math.floor(total / n);
    const reste = total - base * n;
    return Array.from({ length: n }, (_, i) => base + (i < reste ? 1 : 0));
}

// L'état qui porte ce qu'un étalement a encore à rendre. Un second étalement
// sur une cible déjà touchée s'ajoute PART À PART à ce qui lui reste — il ne
// l'écrase pas, et il ne le repousse pas non plus au bout de la file.
// `idSource` retient qui l'a posé : un KO au tic de fin de manche lui revient
// (l'Instinct du tueur de l'Assassin, combat_etat.js).
// `critique` : les parts viennent d'un coup critique (déjà doublées par
// chaineDeDegats) — l'écran le redit à chaque tic, d'un « ! » (Nico, v251 :
// « quand on fait un critique, l'étalement prend le critique en compte »).
// `nature` (v260) : la nature des dégâts rangés (physique, magique, mental) —
// la couleur du chiffre de chaque tic. Deux natures sur la même file : la
// première reste.
//
// UNE MÊME COMPÉTENCE NE SE CUMULE PAS (v267, Nico : « vérifie qu'on ne puisse
// pas cumuler un même étalement de dégâts ou de soins d'une même compétence ;
// mais ça réinitialise le temps de DOT »). Chaque source (`source` : son
// lanceur et sa carte) garde ses parts à elle (`sources`) : relancée, elle
// RETIRE ce qui lui restait et repose ses parts neuves — le compte repart de
// zéro, rien ne s'ajoute. Une autre compétence, elle, s'ajoute comme avant.
// `lancer` (un Set propre à une résolution de carte) : deux coups étalés d'une
// même carte, au même lancer, s'additionnent — c'est un seul sort.
function empilerEtalement(cible, nomEtat, tics, idSource, critique, nature, source, lancer) {
    const dejaLa = cible.etats.find(e => e && e.nom === nomEtat);
    const marque = source ? `${nomEtat}|${source}` : null;
    const memeLancer = !!(marque && lancer && lancer.has(`${cible.id}|${marque}`));
    if (marque && lancer) lancer.add(`${cible.id}|${marque}`);
    if (dejaLa) {
        let file = [...(dejaLa.tics || [])];
        const sources = (dejaLa.sources || []).map(x => ({ ...x, tics: [...(x.tics || [])] }));
        const sienne = marque ? sources.find(x => x && x.cle === source) : null;
        if (sienne && !memeLancer) {
            sienne.tics.forEach((part, i) => { file[i] = Math.max(0, nombre(file[i]) - nombre(part)); });
            sienne.tics = [];
        }
        tics.forEach((part, i) => { file[i] = nombre(file[i]) + part; });
        while (file.length > 0 && nombre(file[file.length - 1]) <= 0) file.pop();
        if (marque) {
            if (sienne) tics.forEach((part, i) => { sienne.tics[i] = nombre(sienne.tics[i]) + part; });
            else sources.push({ cle: source, tics: [...tics] });
        }
        dejaLa.tics = file;
        dejaLa.sources = sources.filter(x => x && (x.tics || []).length > 0);
        dejaLa.duree = sienne && !memeLancer ? Math.max(file.length, tics.length) : Math.max(nombre(dejaLa.duree), file.length);
        if (idSource) dejaLa.idSource = idSource;
        if (critique) dejaLa.critique = true;
        if (nature && !dejaLa.nature) dejaLa.nature = nature;
    } else {
        cible.etats = [...cible.etats, { nom: nomEtat, duree: tics.length, tics: [...tics],
                                         ...(idSource ? { idSource } : {}), ...(critique ? { critique: true } : {}),
                                         ...(nature ? { nature } : {}),
                                         ...(source ? { sources: [{ cle: source, tics: [...tics] }] } : {}) }];
    }
}

// LA NATURE D'UN COUP (v260) : ce que l'écran en montre — la couleur de son
// chiffre (rouge physique, bleu ciel magique, violet clair pour la Distorsion
// mentale, v263) et le coup reçu qui va avec.
export function natureDuCoup(attaque) {
    if (!attaque) return "physique";
    if (attaque.distorsion) return "mental";
    if (attaque.brut === true) return "brut";
    return attaque.typeRes === "Magique" ? "magique" : "physique";
}

// =========================================================================
//  TÉNÈBRES (le sort du Nécromancien, niveau 5)
// =========================================================================
//  Ses dégâts — magiques, donc déjà passés par la défense magique — tombent
//  sur l'ÉNERGIE de la cible (sa jauge de fatigue) au lieu de sa vie. Ce que
//  l'énergie ne peut plus boire frappe la vie à ×1,5, arrondi à l'unité
//  inférieure. Le bouclier ne protège pas l'énergie : Ténèbres passe au
//  travers ; il n'absorbe que ce surplus qui frappe la vie (règle de Nico).
export const MULTIPLICATEUR_TENEBRES = 1.5;
// Une Ténèbres étalée range ses parts dans son propre état : ses parts suivent
// la règle de l'énergie, celles d'un Étalement ordinaire frappent la vie.
export const ETAT_TENEBRES_ETALEES = "Ténèbres étalées";
export function partageTenebres(energie, montant) {
    const e = Math.max(0, nombre(energie));
    const m = Math.max(0, nombre(montant));
    const surEnergie = Math.min(e, m);
    const reste = m - surEnergie;
    return { surEnergie, energieApres: e - surEnergie,
             surplus: reste > 0 ? Math.floor(reste * MULTIPLICATEUR_TENEBRES) : 0 };
}

// (v431) CONTRE ET ABSORPTION. Nico : « Contre : inflige 25 %, puis 40 % à la deuxième
// obtention de Contre (2 cumuls max), des dégâts physiques subis après réduction de
// l'armure. Absorption : se guérit de 25 %, puis de 40 % au 2e cumul, des dégâts magiques
// subis après réduction de la résistance magique » ; « il n'y a plus de bonus d'armure dû
// au sort : Absorption et Contre font seulement ces effets ». Les crans se prennent dans la
// Forge (2 au plus) ; en combat, un second Contre sur la même cible ne s'ajoute pas.
export const PARTS_CONTRE_ABSORPTION = [25, 40];
export const partContreAbsorption = (crans) => PARTS_CONTRE_ABSORPTION[Math.max(1, Math.min(PARTS_CONTRE_ABSORPTION.length, Math.round(nombre(crans) || 1))) - 1];

// Ce qu'un sort perd contre qui résiste à son élément (chaineDeDegats) : 20 %,
// puis 15 % depuis la v260 (Nico : « résister au Brûlé = −25 % de chance
// d'être brûlé ET −15 % de dégâts des sorts de Feu ; pareil pour les autres »).
export const REDUCTION_SORT_RESISTE = 15;
const MESSAGES_RESISTANCE = { "Brûlé": "🔥 Résiste au feu", "Électrifié": "⚡ Résiste à la foudre", "Glacé": "❄️ Résiste à la glace" };

export function chaineDeDegats(cible, attaque, options) {
    const { critique = false, distance = 1, percee = false, sansMalusContact = false, engage = false } = options || {};
    const compte = { soinAbsorption: 0, degats: 0, secondTic: 0, versBouclier: 0, versPv: 0 };

    // 1. Le brut, doublé par un critique à la source : tout ce qui suit
    //    travaille sur ce montant doublé.
    //    Le plancher à zéro n'est pas de la coquetterie : une carte mal formée
    //    ou une valeur négative venue d'ailleurs ferait autrement des dégâts
    //    NÉGATIFS — donc un soin déguisé, ou un bouclier qui grandit sous les
    //    coups. C'est le test de propriété qui l'a trouvé, au 633e essai.
    //    UN ÉTALEMENT NE CRITIQUE PAS (v260, Nico : « étalement des dégâts et
    //    soins : pas de critique possible ») : ses parts gardent leur montant.
    let degats = Math.max(0, decimal(attaque.valeurBrute)) * (critique && !attaque.estEtalement ? 2 : 1);
    // (v427) Nico : « les dégâts lorsque le sort est lancé sur la cible, en % des
    //    dégâts fixés sur le sort (exemple : 40 % des dégâts) ». La part qu'une
    //    carte de Persistance terrain garde au lancement (moteur_effets.js) ;
    //    absente, 100 %. Pas d'arrondi ici : il vient après les résistances.
    if (attaque.partLancement !== undefined && attaque.partLancement !== null) {
        degats = degats * Math.max(0, decimal(attaque.partLancement, 100)) / 100;
    }

    // 2. Une attaque À DISTANCE employée au contact perd trente pour cent.
    //
    //    « À distance » englobe bien ce que l'ARME apporte : un arc ou une
    //    fronde donne une portée de base à chaque technique de son porteur, qui
    //    devient donc un tir — et un tir se paie au contact, quelle que soit la
    //    technique qui le sert. J'ai un temps séparé les deux, croyant à un
    //    bug ; c'était la règle, et elle est juste. Ce qui manquait n'était pas
    //    ici : c'est que la CARTE ne disait pas qu'elle avait gagné cette
    //    portée (voir la ligne de portée dans competences.js).
    //    Sauf pour le Sorcier (sortsSansMalusContact) : rien de ce qu'il lance
    //    ne perd à bout portant — ses sorts, et aussi ce qu'une arme a fait
    //    tirer (Nico : « le Sorcier a eu le malus de -30 % au contact alors
    //    qu'il n'est pas censé l'avoir »).
    //
    //    v260 : SEULEMENT S'IL EST ENGAGÉ (Nico : « applique-le QUE si le
    //    personnage est engagé avec quelqu'un ») — et un tir sur une cible
    //    éloignée, engagé, perd 15 % (malusTirEngage). Le Sorcier ne perd rien,
    //    ni au contact ni de loin.
    const malusTir = malusTirEngage(attaque, distance, engage, sansMalusContact);
    if (malusTir > 0) {
        degats = Math.floor(degats * (100 - malusTir) / 100);
        compte.malusTir = malusTir;
    }

    // 2 bis. LES VULNÉRABILITÉS DE LA CIBLE. Un corps gelé casse plus
    //    facilement (+20 % de PHYSIQUE, règle de Nico : la glace casse sous
    //    les coups, pas sous les sorts), un corps électrifié conduit la magie
    //    (+20 % de magique en plus). Elles s'ajoutent l'une à l'autre, et se
    //    posent AVANT l'absorption et les résistances : c'est le coup qui
    //    arrive plus fort, pas l'armure qui protège moins.
    //
    //    DES DÉGÂTS BRUTS (`attaque.brut` : le poison, le Baiser du vampire)
    //    ne connaissent ni vulnérabilité, ni absorption, ni contre, ni
    //    résistance : ils arrivent tels quels. Seul le bouclier les encaisse.
    const brut = attaque.brut === true;
    let vulnerabilite = brut ? 0 : regleDesEtats(cible, "degatsSubis");
    if (brut) { /* rien ne s'ajoute */ }
    else if (attaque.typeRes === "Magique") vulnerabilite += regleDesEtats(cible, "degatsMagiquesSubis");
    else vulnerabilite += regleDesEtats(cible, "degatsPhysiquesSubis");
    if (vulnerabilite !== 0) degats = Math.max(0, Math.round(degats * (1 + vulnerabilite / 100)));

    // 2 ter. UN SORT D'UN ÉLÉMENT CONTRE QUI Y RÉSISTE (règle de Nico) :
    //    l'Ondari au Feu, le Vampire à la Glace, une créature qui résiste à la
    //    Foudre… encaissent 15 % de moins (20 % avant la v260) d'une Attaque
    //    Magique de cet élément. Les éléments voyagent sur l'attaque avec le nom
    //    de leur état (etatsElements, moteur_effets.js) : c'est la même liste de
    //    résistances qui décide. PLUSIEURS ÉLÉMENTS : la réduction se partage,
    //    −15 % × résistés ÷ éléments — résistant à 1 des 3, c'est −5 %.
    const etatsDuSort = brut ? [] : (Array.isArray(attaque.etatsElements) && attaque.etatsElements.length > 0
        ? attaque.etatsElements : (attaque.etatElement ? [attaque.etatElement] : []));
    if (etatsDuSort.length > 0) {
        const resistances = resistancesDe(cible);
        const resistes = etatsDuSort.filter(e => resistances.includes(e));
        if (resistes.length > 0) {
            compte.resiste = resistes[0];
            compte.resistes = resistes;
            compte.reductionElementaire = REDUCTION_SORT_RESISTE * resistes.length / etatsDuSort.length;
            degats = Math.max(0, Math.round(degats * (1 - compte.reductionElementaire / 100)));
        }
    }

    // 3. (v431) Absorption et Contre n'annulent plus rien : ils se lisent sur les dégâts
    //    subis, une fois l'armure (ou la résistance magique) passée — voir 4 bis.
    const estMagique = attaque.typeRes === "Magique";

    // 4. La résistance. « Ignorer l'armure » ne vaut que contre la résistance
    //    physique ; « ignorer les résistances » balaie les deux — le jet a été
    //    tranché au lancement, on ne fait que le lire.
    let resistance = attaque.typeRes === "Magique" ? defMagiqueDe(cible) : defPhysiqueDe(cible);
    // TÉNÈBRES FRAPPE BRUT : aucune armure ne s'applique, ni sur l'énergie
    // qu'elle boit, ni sur la vie qu'elle frappe ensuite (×1,5).
    if (percee || attaque.versEnergie || brut) resistance = 0;
    const reduction = Math.min(1, resistance / 100);
    let degatsFinaux = Math.max(0, Math.round(degats * (1 - reduction)));

    // 4 bis. (v431) LE CONTRE ET L'ABSORPTION, sur les dégâts subis après l'armure (ou la
    //    résistance magique) : l'Absorption soigne sa part (25 / 40 %) des dégâts magiques ;
    //    le Contre renvoie sa part des dégâts physiques à l'attaquant (au moins 1 — v267,
    //    Nico : « quand mon perso fait un contre, l'ennemi ne prend pas les dégâts »). Les
    //    dégâts reçus, eux, ne bougent pas.
    const abs = !brut && estMagique && (cible.etats || []).find(e => e && e.nom === "Absorption");
    if (abs && degatsFinaux > 0) compte.soinAbsorption = Math.round(degatsFinaux * nombre(abs.valeurAbs, PARTS_CONTRE_ABSORPTION[0]) / 100);
    const contre = !brut && !estMagique && (cible.etats || []).find(e => e && e.nom === "Contre");
    if (contre && degatsFinaux > 0) {
        const renvoi = degatsFinaux * nombre(contre.valeurContre, PARTS_CONTRE_ABSORPTION[0]) / 100;
        compte.renvoi = renvoi > 0 ? Math.max(1, Math.round(renvoi)) : 0;
    }

    // 5. L'ÉTALEMENT NE FRAPPE PLUS TOUT DE SUITE. Une technique étalée ne fait
    //    RIEN au moment où elle part : ses dégâts sont DIVISÉS PAR LE NOMBRE DE
    //    TOURS de l'étalement, une part à chaque fin de manche. 10 dégâts sur 2
    //    tours, c'est 5 puis 5 ; sur 3 tours, 4, 3 et 3. C'est ce qui justifie
    //    sa ristourne de fatigue — on paie moins cher, mais il faut attendre.
    if (attaque.estEtalement && degatsFinaux > 0) {
        compte.tics = partsEtalees(degatsFinaux, attaque.toursEtalement);
        compte.secondTic = compte.tics[1] || 0;   // gardé pour qui lit encore l'ancien nom
        degatsFinaux = 0;
    }
    // 5 bis. TÉNÈBRES : l'énergie boit d'abord, le reste frappe la vie à ×1,5.
    //    Une Ténèbres étalée garde ses parts telles quelles (compte.tics) : la
    //    règle se joue à chaque part, en fin de manche (cerveau_combat.js).
    if (attaque.versEnergie && degatsFinaux > 0) {
        const partage = partageTenebres(cible.fatigue, degatsFinaux);
        compte.tenebres = { brut: degatsFinaux, surEnergie: partage.surEnergie,
                            energieApres: partage.energieApres, surplus: partage.surplus };
        degatsFinaux = partage.surplus;
    }
    compte.degats = degatsFinaux;

    // 6. Le bouclier encaisse en premier ; (v395) brisé, ce qui le dépasse
    //    passe sur la vie, divisé par deux (encaisserBouclier, combat_etat.js).
    //    (v405) Nico : « quand un ennemi attaque un bouclier magique, la résistance
    //    physique et magique ne s'applique pas » : le bouclier prend le coup AVANT
    //    l'armure (`degats`) ; l'armure ne joue que sur le surplus qui passe sur la
    //    vie. Le coup se dit alors à sa taille avant l'armure. Deux coups gardent la
    //    règle d'avant : l'étalement (ses parts tombent en fin de manche) et Ténèbres
    //    (l'énergie boit d'abord ; le bouclier n'encaisse que le surplus).
    const bouclier = Math.max(0, nombre(cible.bouclier));
    const avantArmure = bouclier > 0 && !attaque.estEtalement && !compte.tenebres;
    if (avantArmure) compte.degats = degats;
    if (bouclier > 0) {
        const part = avantArmure ? encaisserBouclier(bouclier, degats, reduction) : encaisserBouclier(bouclier, degatsFinaux);
        compte.versBouclier = part.surBouclier;
        compte.bouclierApres = part.bouclierApres;
        compte.bouclierBrise = part.brise;
        compte.versPv = part.versPv;
    } else {
        compte.bouclierApres = 0;
        compte.versPv = degatsFinaux;
    }

    return compte;
}

// =========================================================================
//  3 bis. CE QUI TRAVERSE LE PLATEAU
// =========================================================================
//  Une attaque à distance ne se voyait pas partir : le lanceur s'élançait à
//  peine sur place, puis les dégâts tombaient à l'autre bout du plateau, et
//  rien ne reliait les deux. On ne savait pas qui avait tiré sur qui.
//
//  LE CHOIX EST UNE RÈGLE, PAS UN DÉTAIL D'AFFICHAGE. C'est la carte qui dit
//  ce qu'elle envoie, et elle le dit de la même façon sur les trois écrans —
//  donc ça se décide ici, dans le noyau pur, et ça voyage sur l'étape comme
//  tout le reste. Un écran ne redécide jamais : il dessine ce qu'on lui dit.
//
//      • une FLÈCHE  — un tir qui n'est pas magique (arc, dague lancée, arme
//                      devenue tir par l'équipement : typeRes « Physique ») ;
//      • une BOULE BLEUE — un sort offensif lancé de loin (typeRes
//                      « Magique » : la Distorsion mentale, les effets « magique ») ;
//      • une BOULE VERTE — un soin lancé de loin.
//
//  L'ordre compte : une carte qui frappe ET soigne montre son attaque, parce
//  que c'est elle qu'on regarde. Un bouclier posé de loin n'est pas un soin,
//  c'est un sort — il part en bleu. Et ce qui ne porte pas (portée 1, corps à
//  corps) ne lance rien : la ruée du lanceur suffit à le raconter.

// =========================================================================
//  TRAVERSER UNE ZONE PERSISTANTE
// =========================================================================
//  La nappe de feu, la flaque de poison, le remous qui soigne : ce que laisse
//  une carte de Persistance de terrain, et qui frappe quiconque met le pied
//  dessus. Portage de resoudreZonesPersistantesSurCase (moteur_effets.js).
//
//  CE QUI ÉTAIT CASSÉ. Sous le régime du cerveau, marcher dans le feu ne
//  faisait plus rien du tout. La zone se posait bien, se dessinait bien, et
//  l'IA la contournait bien — mais la seule fonction qui infligeait vraiment
//  quelque chose vivait dans l'ancien moteur, appelée depuis des chemins que
//  le nouveau régime ne traverse jamais (l'ancienne branche de validerMouvement
//  et les vieux déplacements forcés). Une zone était devenue un décor.
//
//  La chaîne est plus courte que celle d'une carte, et c'est voulu : un piège
//  au sol n'a pas de coup critique, pas de malus à bout portant, pas
//  d'absorption. Juste la résistance, puis le bouclier, puis la chair.
//
//  Cette fonction MODIFIE le combattant dans l'état qu'on lui passe, et rend
//  les étapes à jouer. Elle est appelée au milieu d'une marche déjà en cours
//  (resoudreMouvement travaille sur sa copie) : lui faire cloner l'état à
//  chaque case ferait perdre les pas déjà écrits.
// (v368) LES ZONES DES TOTEMS DU CHAMAN (totems_pur.js) se branchent ici : une
// zone qui porte des `totemEffets` est confiée à leur module, qui sait ce que
// chaque effet fait (Peur, poussée, soin d'allié…).
let effetsDeTotem = null;
export function brancherEffetsDeTotem(f) { effetsDeTotem = typeof f === "function" ? f : null; }
export function traverserZones(etat, id, hex, des, options = {}) {
    const etapes = [];
    const cible = combattant(etat, id);
    if (!cible || cible.aTerre || !hex) return etapes;

    const zones = Object.values((etat && etat.zones) || {})
        .filter(z => z && (z.hexes || []).some(h => h && h.q === hex.q && h.r === hex.r))
        // Seulement certaines nappes (la fin de manche : celles qu'on n'a pas
        // encore subies ; les Pointes de glace : la leur, pas celles d'en dessous).
        .filter(z => !options.seulement || options.seulement(z))
        // L'ordre des clés d'un objet n'est pas une garantie : on le fixe, sans
        // quoi deux postes pourraient résoudre deux zones superposées dans un
        // ordre différent — et consommer les dés dans un ordre différent.
        .sort((a, b) => String(a.id).localeCompare(String(b.id)))
        // Le Géomancien (niveau 5) : ses propres nappes ne le touchent pas.
        .filter(z => !(cible.atouts && cible.atouts.zonesInoffensives && z.idLanceur === id));

    zones.forEach(zone => {
        // UNE FOIS PAR MANCHE (v253) : qui l'a subie en y entrant ne la
        // resubit pas à la fin de la manche (zonesDeFinDeManche).
        if (!(zone.subies || []).includes(id)) zone.subies = [...(zone.subies || []), id];
        // (v368) Une zone de totem : son module la joue (le totem n'y est pour rien d'autre).
        if (zone.totemEffets) {
            if (effetsDeTotem) etapes.push(...effetsDeTotem(etat, id, hex, zone, des, options));
            return;
        }
        // Le jet de défense d'abord, comme pour une attaque d'opportunité :
        // une seule chance de passer au travers, quel que soit le contenu.
        const esquive = esquiveDe(cible), parade = paradeDe(cible);
        const evitee = des.d100() <= Math.max(esquive, parade);
        if (evitee) {
            etapes.push({ type: "esquive", cible: id, acteur: zone.idLanceur || id,
                          parade: parade > esquive, zone: zone.id });
            return;
        }

        if (zone.degats && !enSursis(cible)) {   // en sursis : les coups sont ignorés
            // Des dégâts BRUTS ne connaissent aucune défense (les Pointes de
            // glace) ; une part des PV MAX se compte sur ceux de la victime.
            const brut = zone.degats.typeRes === "Brut";
            const resistance = brut ? 0 : zone.degats.typeRes === "Magique"
                ? defMagiqueDe(cible) : defPhysiqueDe(cible);
            const part = Math.min(Math.max(resistance, 0), 100) / 100;
            const base = nombre(zone.degats.pourcentPvMax) > 0
                ? Math.max(1, Math.round(nombre(cible.pvMax) * nombre(zone.degats.pourcentPvMax) / 100))
                : decimal(zone.degats.valeurBrute);
            // (v405) Sur un bouclier, le coup entier (avant l'armure) ; l'armure ne joue que sur le surplus.
            const surLeBouclier = cible.bouclier > 0;
            const montant = surLeBouclier ? Math.max(0, Math.round(base)) : Math.max(0, Math.round(base * (1 - part)));
            if (montant > 0) {
                let surBouclier = 0;
                if (surLeBouclier) {
                    // (v395) Brisé, le surplus passe sur la vie, divisé par deux.
                    const enc = encaisserBouclier(cible.bouclier, montant, part);
                    surBouclier = enc.surBouclier;
                    cible.bouclier = enc.bouclierApres;
                    cible.pv = Math.max(0, cible.pv - enc.versPv);
                } else {
                    cible.pv = Math.max(0, cible.pv - montant);
                }
                etapes.push({ type: "degats", cible: id, acteur: zone.idLanceur || id,
                              montant, surBouclier, zone: zone.id,
                              bouclierApres: cible.bouclier, pvApres: cible.pv, ...(brut ? { brut: true } : {}) });

                const chute = tomber(etat, id, zone.idLanceur || id);
                etapes.push(...chute);
                // Tombé dans le feu : le reste de la zone ne le concerne plus.
                if (cible.aTerre) return;
            }
        }

        // Un remous bienfaisant ne distingue pas les camps — la Persistance de
        // terrain n'a jamais fait le tri, pas plus pour un soin que pour un
        // brasier.
        if (zone.soin && !enSursis(cible)) {     // en sursis : aucun soin
            const avant = cible.pv;
            cible.pv = Math.min(cible.pvMax, cible.pv + Math.max(0, Math.round(decimal(zone.soin.valeurBrute))));
            if (cible.pv !== avant) {
                etapes.push({ type: "soin", cible: id, acteur: zone.idLanceur || id,
                              montant: cible.pv - avant, pvApres: cible.pv, zone: zone.id });
            }
        }

        // L'état garde le pourcentage calculé quand le sort a été lancé.
        //  Une cible qui résiste à cet état (v260) en retire 25 points.
        if (zone.etat && zone.etat.nom) {
            const jet = des.d100();
            const pris = jet <= chanceFaceA(cible, zone.etat.nom, zone.etat.chance);
            // Sauvée par sa résistance seule (le jet aurait pris sans elle) : on le dit.
            if (!pris && resisteA(cible, zone.etat.nom) && jet <= nombre(zone.etat.chance)) {
                etapes.push({ type: "etatRate", cible: id, nom: zone.etat.nom, resiste: true });
            } else if (pris && !gardeAnnule(cible, zone.etat.nom, etapes)) {
                const existant = (cible.etats || []).find(e => e && e.nom === zone.etat.nom);
                if (existant) {
                    existant.duree = Math.max(nombre(existant.duree), nombre(zone.etat.duree));
                    if (zone.etat.estPoison) existant.tickFait = false;
                } else {
                    cible.etats = [...(cible.etats || []), { ...zone.etat }];
                }
                etapes.push({ type: "etats", cible: id, pose: zone.etat.nom,
                              liste: cible.etats, zone: zone.id });
            }
        }
    });

    return etapes;
}

// La zone laissée par une carte de Persistance de terrain. Portage de
// creerZonePersistante, moins ses écritures : ici la zone entre dans l'état, et
// c'est le cerveau qui la diffuse comme tout le reste.
//
// SON IDENTIFIANT NE PEUT PAS ÊTRE UN HORODATAGE. L'ancien la nommait
// « zp_<Date.now()>_<Math.random()> » : deux postes rejouant le même tour
// fabriquaient deux identifiants différents, donc deux zones là où il n'y en a
// qu'une. Le numéro de version de l'état, lui, est le même pour tout le monde.
export function creerZonePure(etat, action, hexes, idLanceur) {
    const cases = (hexes || []).filter(Boolean).map(h => ({ q: h.q, r: h.r }));
    const vues = new Set();
    const emprise = cases.filter(h => {
        const cle = h.q + "," + h.r;
        if (vues.has(cle)) return false;
        vues.add(cle);
        return true;
    });
    if (emprise.length === 0) return null;

    const attaques = action.attaques || [];
    // PAS DE NAPPE POUR UN DOT (règle de Nico) : des dégâts étalés tombent
    // en parts sur les tours suivants, ils ne se reposent pas en plus au sol.
    const frappe = attaques.find(a => !a.isHeal && !a.isShield && !a.estEtalement && nombre(a.valeurBrute) > 0);
    const soigne = attaques.find(a => a.isHeal && nombre(a.valeurBrute) > 0);
    const alt = (action.alterations || []).find(a => a && a.persistante);

    // (v427) Nico : « les dégâts lorsque la cible se déplace sur une case de la
    // zone du sort, ou termine son tour sur la zone, en % des dégâts fixés sur le
    // sort ». partZone (moteur_effets.js) ; absente, 100 %. Gardée décimale :
    // traverserZones n'arrondit qu'après la résistance. À 0 %, pas de dégâts au sol.
    const partZone = frappe && frappe.partZone !== undefined && frappe.partZone !== null
        ? Math.max(0, decimal(frappe.partZone, 100)) : 100;
    // Une seule nappe pour les deux éléments d'une attaque magique liée.
    // Les anciennes cartes gardent la première frappe comme auparavant.
    const montant = frappe?.typesPartages
        ? attaques.filter(a => a.typesPartages && !a.isHeal && !a.isShield && !a.estEtalement)
            .reduce((total,a) => total + decimal(a.valeurBrute), 0)
        : decimal(frappe?.valeurBrute);
    const valeurZone = montant * partZone / 100;
    const degats = valeurZone > 0 ? { valeurBrute: valeurZone, typeRes: frappe.typeRes } : null;
    // PLUS DE NAPPE QUI SOIGNE (règle de Nico) : la Persistance terrain ne se
    // pose pas sur un soin. La Forge la grise ; ici, une carte qui en porterait
    // quand même (ancienne carte, soin posé à côté d'une attaque persistante)
    // ne laisse au sol que ses dégâts et son état — jamais le soin.
    void soigne;
    const soin = null;
    const etatDeZone = alt ? {
        nom: alt.nom, icone: alt.icone, desc: alt.desc || "",
        // La chance est figée au lancement, triche des créatures comprise.
        // (v475) Le multiplicateur de persistance « dans la zone » : l'écart
        // avec celui du lancement, retiré de la chance du lancement (bonus compris).
        chance: Math.max(0, Math.min(100, chanceEtatDe(combattant(etat, idLanceur), alt) - nombre(alt.ecartZone))), duree: nombre(alt.duree),
        estPoison: !!alt.estPoison, tickFait: false
    } : null;

    // Rien à faire persister : pas de zone fantôme.
    if (!degats && !soin && !etatDeZone) return null;

    const id = `zp_${nombre(etat.version)}_${idLanceur || "x"}`;
    const type = etatDeZone ? (alt.typeZone || "neutre") : (soin ? "soin" : "neutre");

    // 3 tours, fixes (la Forge masque le bouton ⏳ sur ce mod) — un de plus
    // pour le Géomancien de niveau 10 (atout zonesProlongees).
    const lanceur = idLanceur ? combattant(etat, idLanceur) : null;
    const enPlus = nombre(lanceur && lanceur.atouts && lanceur.atouts.zonesProlongees);
    return {
        id, hexes: emprise, type, degats, soin, etat: etatDeZone,
        dureeRestante: 3 + Math.max(0, enPlus),
        idLanceur: idLanceur || null
    };
}

// Pas de superposition : la nouvelle zone REMPLACE les anciennes sur les cases
// qu'elle recouvre. Une ancienne qui garde des cases ailleurs survit, amputée ;
// celle qui se fait entièrement recouvrir disparaît.
//
// SAUF UNE ZONE DE DÉGÂTS (Nico, v253 : « fais en sorte que les zones
// persistantes de dégâts puissent se mettre avec les autres zones
// persistantes »). Les chausse-trappes (type « neutre ») et les nappes d'un
// élément (feu, glace, poison, foudre) ne s'effacent plus l'une l'autre : sur
// une même case, chacune frappe, avec son propre jet d'esquive. Deux zones de
// la même famille, elles, se remplacent toujours.
//
// CHAQUE ZONE TOUCHÉE PORTE SON ÉTAPE, y compris celles qu'on ampute et celles
// qu'on efface. N'annoncer que la nouvelle suffirait à l'affichage mais pas au
// rejeu : un poste qui rejoue le journal poserait la nouvelle zone SANS retirer
// ce qu'elle recouvre, et se retrouverait avec deux nappes superposées là où le
// cerveau n'en a qu'une. Une divergence silencieuse, celle qui coûte le plus
// cher à retrouver.
// (v368) Les zones des totems sont à part : rien ne les ampute ni ne les efface.
export const familleDeZone = (z) => (z && (z.totemEffets || z.type === "totem" || z.type === "totem-lien")) ? "totem"
    : (z && z.type === "neutre") ? "degats" : "element";
export function poserZone(etat, zone) {
    const etapes = [];
    const prises = new Set((zone.hexes || []).map(h => h.q + "," + h.r));
    const restantes = {};
    Object.values(etat.zones || {}).forEach(z => {
        if (familleDeZone(z) !== familleDeZone(zone)) { restantes[z.id] = z; return; }
        const garde = (z.hexes || []).filter(h => !prises.has(h.q + "," + h.r));
        if (garde.length > 0) {
            restantes[z.id] = { ...z, hexes: garde };
            if (garde.length !== (z.hexes || []).length) {
                etapes.push({ type: "zone", id: z.id, zone: restantes[z.id] });
            }
        } else {
            etapes.push({ type: "zone", id: z.id, retiree: true });
        }
    });
    restantes[zone.id] = zone;
    etat.zones = restantes;
    etapes.push({ type: "zone", id: zone.id, zone });
    return etapes;
}

// QUI RESTE DANS UNE ZONE LA SUBIT À LA FIN DE LA MANCHE (Nico, v253 : « les
// ennemis n'ont toujours pas reçu les dégâts des zones persistantes, en tout
// cas ceux qui sont en statique dans la zone d'un tour à l'autre »). Une zone
// ne frappait qu'au pas qu'on y posait : qui s'y tenait sans bouger n'en
// sentait plus rien. Désormais, à chaque fin de manche, chaque combattant
// debout sur une de ses cases la subit — une fois par manche et par zone :
// celui qui y est entré pendant la manche l'a déjà subie (traverserZones,
// zone.subies). Juste avant que les zones vieillissent : une nappe dans sa
// dernière manche mord encore.
export function zonesDeFinDeManche(etat, des) {
    const etapes = [];
    if (!des || Object.keys(etat.zones || {}).length === 0) return etapes;
    const ordre = (etat.ordre || []).filter(id => (etat.combattants || {})[id]);
    const ids = [...ordre, ...Object.keys(etat.combattants || {}).sort().filter(id => !ordre.includes(id))];
    ids.forEach(id => {
        const c = combattant(etat, id);
        if (!c || c.aTerre || c.q === null || c.q === undefined) return;
        const hex = { q: nombre(c.q), r: nombre(c.r) };
        // (v368) Le faisceau entre deux totems ne frappe que qui le TRAVERSE.
        etapes.push(...traverserZones(etat, id, hex, des, { seulement: z => !(z.subies || []).includes(id) && !z.entreeSeule }));
    });
    return etapes;
}

// Un tour de moins à vivre, à chaque fin de manche. Celles qui tombent à zéro
// s'effacent. Ce décompte vivait dans combat.js, sur le poste qui avait vidé la
// file — donc nulle part sous le nouveau régime, où plus personne ne « finit »
// le round de son côté.
export function vieillirZones(etat) {
    const etapes = [];
    Object.values(etat.zones || {}).forEach(z => {
        // (v350) Une zone permanente (la Coulée de lave) reste toute la rencontre :
        // seule une manche neuve s'y ouvre (chacun pourra la subir de nouveau).
        if (z.permanente) {
            if (z.subies) {
                const { subies, ...sansSubies } = z;
                void subies;
                etat.zones[z.id] = sansSubies;
                etapes.push({ type: "zone", id: z.id, zone: etat.zones[z.id] });
            }
            return;
        }
        const reste = nombre(z.dureeRestante) - 1;
        if (reste > 0) {
            // Une manche neuve : tout le monde pourra la subir de nouveau.
            const { subies, ...sansSubies } = z;
            void subies;
            etat.zones[z.id] = { ...sansSubies, dureeRestante: reste };
            etapes.push({ type: "zone", id: z.id, zone: etat.zones[z.id] });
        } else {
            delete etat.zones[z.id];
            etapes.push({ type: "zone", id: z.id, retiree: true });
        }
    });
    return etapes;
}

// =========================================================================
//  LES POINTES DE GLACE (Profanateur, niveau 5)
// =========================================================================
//  Nico : « Profanateur lvl5 : Pointes de glace : 1 fois par combat, 0
//  fatigue, crée en cône devant le lanceur une zone de terrain de pics de
//  glace (effet gelée standard : 75 % de chance de gelée, et enlève 5 % des
//  PV max de la cible). »
//
//  LE CÔNE : trois rangs devant le Profanateur — 2, 3 puis 4 cases —, entre
//  deux de ses six directions ; il le tourne autour de lui comme une zone de
//  mêlée (le premier rang est celui de l'Assaut mortel). Les cases gommées de
//  la carte n'en sont pas.
//  LA ZONE : de glace, 3 manches (une de plus pour qui prolonge ses zones).
//  Qui s'y tient quand les pics jaillissent, ou y entre ensuite : 75 % d'être
//  Glacé (2 manches, la gelée standard) et 5 % de ses PV max en moins, sans
//  défense. Comme toute zone, une esquive (ou une parade) l'en sauve, et elle
//  ne fait pas le tri entre les camps.
export const POINTES_GLACE = { profondeur: 3, chance: 75, duree: 2, pourcentPvMax: 5, manches: 3 };
const ICONE_GLACE = globalThis.IMAGES.url("img:IMG_2089_isgcrs.png");
const DESC_GLACE = "Coût en fatigue du mouvement doublé, et 20% de dégâts physiques subis en plus.";
// Un sixième de tour autour du centre (la même rotation que le ciblage, rotateHex).
const tournerHex = (h, pas) => {
    let q = h.q, r = h.r;
    for (let i = 0; i < ((nombre(pas) % 6) + 6) % 6; i++) { const nq = -r, nr = q + r; q = nq; r = nr; }
    return { q, r };
};
export function conePointesGlace(origine, pas) {
    const cases = [];
    for (let k = 1; k <= POINTES_GLACE.profondeur; k++) {
        for (let b = 0; b <= k; b++) {
            const h = tournerHex({ q: k, r: -b }, pas);
            cases.push({ q: nombre(origine && origine.q) + h.q, r: nombre(origine && origine.r) + h.r });
        }
    }
    return cases;
}
// Ces cases sont-elles le cône de ce lanceur, dans l'une des six directions ?
// Rend la direction (0 à 5), ou -1.
export function orientationCone(origine, cases) {
    if (!origine || !Array.isArray(cases)) return -1;
    const cle = (h) => nombre(h && h.q) + "," + nombre(h && h.r);
    const voulues = new Set(cases.map(cle));
    for (let pas = 0; pas < 6; pas++) {
        const cone = conePointesGlace(origine, pas);
        if (cone.length === voulues.size && cases.length === cone.length && cone.every(h => voulues.has(cle(h)))) return pas;
    }
    return -1;
}
// Les pics jaillissent : la zone se pose, puis chacun de ceux qui s'y tiennent
// (dans l'ordre des ids : les dés tombent pareil sur tous les postes) la subit.
export function pointesDeGlace(etat, idLanceur, cases, des, plateau) {
    const lanceur = combattant(etat, idLanceur);
    if (!lanceur) return [];
    const carte = plateau || PLAINE;
    const vues = new Set();
    const emprise = (cases || []).map(h => ({ q: nombre(h && h.q), r: nombre(h && h.r) })).filter(h => {
        const cle = h.q + "," + h.r;
        if (vues.has(cle)) return false;
        vues.add(cle);
        return !((carte.etatCase && carte.etatCase(h.q, h.r)) || {}).supprimee;
    });
    if (emprise.length === 0) return [];
    const enPlus = nombre(lanceur.atouts && lanceur.atouts.zonesProlongees);
    const zone = {
        id: `zp_${nombre(etat.version)}_${idLanceur}_pics`, hexes: emprise, type: "glace", pics: true,
        degats: { pourcentPvMax: POINTES_GLACE.pourcentPvMax, typeRes: "Brut" }, soin: null,
        etat: { nom: "Glacé", icone: ICONE_GLACE, desc: DESC_GLACE, chance: POINTES_GLACE.chance,
                duree: POINTES_GLACE.duree, estPoison: false, tickFait: false },
        dureeRestante: POINTES_GLACE.manches + Math.max(0, enPlus),
        idLanceur
    };
    const etapes = poserZone(etat, zone);
    Object.keys(etat.combattants || {}).sort().forEach(id => {
        const c = etat.combattants[id];
        if (!c || c.aTerre || c.q === null || c.q === undefined) return;
        const hex = emprise.find(h => h.q === nombre(c.q) && h.r === nombre(c.r));
        if (hex) etapes.push(...traverserZones(etat, id, hex, des, { seulement: z => z.id === zone.id }));
    });
    return etapes;
}

// =========================================================================
//  LA COULÉE DE LAVE (Géomancien, niveau 9 — v350)
// =========================================================================
//  Nico : « Coulée de lave : 0 fatigue, initiative 10 ; crée une zone
//  persistante de lave sur 3 hexagones consécutifs ; elle reste active pendant
//  toute la partie ; 5 dégâts magiques ; 50 % de chance d'appliquer BRÛLURE. »
//  Ses réponses : une ligne droite de 3 cases qui part de la case voisine du
//  Géomancien, dans l'une de ses six directions ; une fois par combat ; elle
//  frappe tout le monde comme toute zone (lui excepté dès le niveau 5 :
//  zonesInoffensives). La zone est de feu, PERMANENTE (vieillirZones ne la
//  retire jamais) : qui y entre, ou s'y tient en fin de manche, la subit
//  (esquive possible, comme toute zone).
export const COULEE_LAVE = { longueur: 3, valeurBrute: 5, typeRes: "Magique", chance: 50, duree: 2 };
const ICONE_BRULE = globalThis.IMAGES.url("img:IMG_2087_q6chof.png");
const DESC_BRULE = "-50% de soins reçus, et 8% des PV max en dégâts magiques à chaque fin de manche (défense magique appliquée).";
export function ligneCouleeLave(origine, pas) {
    const cases = [];
    for (let k = 1; k <= COULEE_LAVE.longueur; k++) {
        const h = tournerHex({ q: k, r: 0 }, pas);
        cases.push({ q: nombre(origine && origine.q) + h.q, r: nombre(origine && origine.r) + h.r });
    }
    return cases;
}
// Ces cases sont-elles une ligne de lave de ce lanceur ? Rend la direction (0 à 5), ou -1.
export function orientationLigne(origine, cases) {
    if (!origine || !Array.isArray(cases) || cases.length !== COULEE_LAVE.longueur) return -1;
    const cle = (h) => nombre(h && h.q) + "," + nombre(h && h.r);
    const voulues = new Set(cases.map(cle));
    if (voulues.size !== COULEE_LAVE.longueur) return -1;
    for (let pas = 0; pas < 6; pas++) {
        if (ligneCouleeLave(origine, pas).every(h => voulues.has(cle(h)))) return pas;
    }
    return -1;
}
export function couleeDeLave(etat, idLanceur, cases, des, plateau) {
    const lanceur = combattant(etat, idLanceur);
    if (!lanceur) return [];
    const carte = plateau || PLAINE;
    const emprise = (cases || []).map(h => ({ q: nombre(h && h.q), r: nombre(h && h.r) }))
        .filter(h => !((carte.etatCase && carte.etatCase(h.q, h.r)) || {}).supprimee);
    if (emprise.length === 0) return [];
    const zone = {
        id: `zp_${nombre(etat.version)}_${idLanceur}_lave`, hexes: emprise, type: "feu", lave: true, permanente: true,
        degats: { valeurBrute: COULEE_LAVE.valeurBrute, typeRes: COULEE_LAVE.typeRes }, soin: null,
        etat: { nom: "Brûlé", icone: ICONE_BRULE, desc: DESC_BRULE, chance: COULEE_LAVE.chance,
                duree: COULEE_LAVE.duree, estPoison: false, tickFait: false },
        dureeRestante: 999,
        idLanceur
    };
    const etapes = poserZone(etat, zone);
    Object.keys(etat.combattants || {}).sort().forEach(id => {
        const c = etat.combattants[id];
        if (!c || c.aTerre || c.q === null || c.q === undefined) return;
        const hex = emprise.find(h => h.q === nombre(c.q) && h.r === nombre(c.r));
        if (hex) etapes.push(...traverserZones(etat, id, hex, des, { seulement: z => z.id === zone.id }));
    });
    return etapes;
}

export function projectileDe(action) {
    const aCibles = (e) => !!e && !!e.isRanged && ((e.cibles || []).length > 0);

    const attaques = (action && action.attaques) || [];
    const offensive = attaques.find(a => aCibles(a) && !a.isHeal);
    if (offensive) return offensive.typeRes === "Magique" || offensive.glacePhysique ? "magie" : "fleche";

    const soin = attaques.find(a => aCibles(a) && a.isHeal && !a.isShield);
    if (soin) return "soin";

    // Ce qui reste et qui porte : un bouclier jeté sur un allié, une
    // immobilisation lancée à trois cases. Ça n'a pas de forme propre, mais ça
    // traverse quand même le plateau.
    if (attaques.some(aCibles)) return "magie";
    if (((action && action.alterations) || []).some(aCibles)) return "magie";

    return null;
}

// =========================================================================
//  4. RÉSOUDRE UNE CARTE
// =========================================================================
//  Le point d'entrée. On lui donne l'état et l'action (la carte, ses cibles,
//  ses dés déjà tirés) ; il rend l'état d'après et la liste des étapes.
//
//  Ce qu'il ne fait PAS, et c'est volontaire : aucune animation, aucune attente,
//  aucun message flottant. Ces choses-là se déduisent des étapes, sur chaque
//  écran, au rythme de chaque écran.

// =========================================================================
//  LES TECHNIQUES DE CLASSE (Hoplite)
// =========================================================================
//  Mur de bouclier : +60 de parade sur soi jusqu'à la fin de la manche.
//  Rempart : sur un allié adjacent, pour 3 manches ; tant que l'Hoplite est
//  debout et à côté de lui, chaque attaque reçue est partagée en deux (voir
//  resoudreCarte et l'attaque d'opportunité, mouvement_pur.js). Les deux sont
//  gratuites et ne servent qu'une fois par combat (`techniquesUtilisees`).
export const ETAT_MUR_BOUCLIER = "Mur de bouclier";
export const ETAT_REMPART = "Rempart";
export const PARADE_MUR_BOUCLIER = 60;
// (v347, la refonte du Protecteur : 4 manches, et une réserve maintenue.)
export const MANCHES_REMPART = 4;

// =========================================================================
//  LA RÉSERVE MAINTENUE (v347)
// =========================================================================
//  Nico : « une mécanique commune, à implanter partout où il y a besoin : tant
//  qu'elle est maintenue, la technique bloque et consomme tant de fatigue par
//  tour ». Une technique de RESERVES_TECHNIQUES coûte sa part au lancement
//  (la manche où elle part), puis, à chaque manche qu'elle dure encore, cette
//  part est BLOQUÉE dans la jauge (ni carte ni pas ne peut la dépenser :
//  reserveMaintenueDe) et CONSOMMÉE en fin de manche (reservesDeFinDeManche,
//  cerveau_combat.js). À court d'énergie, elle tombe ; « Relâcher », choisi en
//  préparation, l'arrête à l'ouverture de la manche (relacherMaintien).
//
//  Elle vit sur le LANCEUR, en un état « … maintenu » (`maintien` : l'id de la
//  technique, `reserve` : la part, `differee` : pas encore bloquée — la
//  Désintégration, dont la réserve ne vaut qu'à la manche suivante —, `liens` :
//  les états qu'elle tient chez les autres — le Rempart posé sur l'allié).
//  Elle vieillit comme tout état : ses manches sont celles de la technique.
//
//  v361, Nico : « les points en réserve ne sont pas vraiment dépensés, ils sont
//  juste inutilisables tant que la technique est active. Du coup leur jauge de
//  fatigue est moins haute, ils ne pourront pas faire de grosses techniques. »
//  Pour toutes les classes. Au lancement, le prix (`coutLancement`) seul est
//  payé ; la réserve est BLOQUÉE (reserveMaintenueDe) et rien ne la consomme
//  plus : la technique finie ou relâchée, elle revient. Si l'énergie tombe sous
//  la réserve (bue par un ennemi), la technique tombe en fin de manche.
export const RESERVES_TECHNIQUES = {
    // (Rempart, Prise en charge, Bouclier anti-magie : aucun prix, la réserve seule.)
    CLASSE_REMPART: { parTour: 15, tours: MANCHES_REMPART, nom: "Rempart maintenu" },
    // (v349) La Nuée : 40 au lancement, et 33 bloqués pendant ses 2 manches.
    CLASSE_NUEE_CHAUVES_SOURIS: { parTour: 33, tours: 2, coutLancement: 40, nom: "Nuée maintenue" },
    // (v351) La Prise en charge : 20 bloqués pendant 2 manches, chez le Médicus ET
    // chez le réanimé ; un prix, qui ne tient rien — elle ne se relâche pas.
    CLASSE_PRISE_EN_CHARGE: { parTour: 20, tours: 2, nom: "Prise en charge (réserve)", sansRelache: true },
    // (v356) Le Bouclier anti-magie : 20 bloqués pendant ses 2 manches.
    CLASSE_BOUCLIER_ANTIMAGIE: { parTour: 20, tours: 2, nom: "Anti-magie maintenu" },
    // (v359) La Désintégration : 75 au lancement, puis 60 bloqués la manche
    // suivante (« réserve au prochain tour ») ; elle ne se relâche pas.
    CLASSE_DESINTEGRATION: { parTour: 60, tours: 2, coutLancement: 75, auProchainTour: true, nom: "Désintégration (réserve)", sansRelache: true },
    // (v364) La Possession du Maudit : 80 bloqués pendant ses 3 manches, rien de
    // dépensé (Nico : « les 80 sont la réserve ») ; elle ne se relâche pas.
    CLASSE_POSSESSION: { parTour: 80, tours: 3, nom: "Possession (réserve)", sansRelache: true }
};
// L'énergie libre qu'il faut au lancement : le prix, et la réserve qu'on bloque
// tout de suite (pas celle « au prochain tour »).
export const coutLancementReserve = (r) => r ? nombre(r.coutLancement) + (r.auProchainTour ? 0 : nombre(r.parTour)) : 0;
export const reserveDeTechnique = (idCarte) => RESERVES_TECHNIQUES[idCarte] || null;
// Ce que ses techniques maintenues bloquent dans sa jauge en ce moment.
export function reserveMaintenueDe(c) {
    return ((c && c.etats) || []).reduce((t, e) =>
        t + (e && e.maintien && !e.differee && nombre(e.duree, 1) > 0 ? nombre(e.reserve) : 0), 0);
}
// Arrête une technique maintenue : son état chez le lanceur, et ce qu'elle
// tenait chez les autres. Mute l'état, rend les étapes.
export function relacherMaintien(etat, idLanceur, idCarte, raison) {
    const etapes = [];
    const c = combattant(etat, idLanceur);
    if (!c) return etapes;
    const tenus = (c.etats || []).filter(e => e && e.maintien === idCarte);
    if (!tenus.length) return etapes;
    c.etats = (c.etats || []).filter(e => !(e && e.maintien === idCarte));
    etapes.push({ type: "etats", cible: idLanceur, liste: c.etats, relache: idCarte });
    tenus.forEach(m => (m.liens || []).forEach(l => {
        const x = combattant(etat, l.cible);
        if (!x || !Array.isArray(x.etats)) return;
        const apres = x.etats.filter(e => !(e && e.nom === l.nom && (!e.idProtecteur || e.idProtecteur === idLanceur)));
        if (apres.length === x.etats.length) return;
        x.etats = apres;
        etapes.push({ type: "etats", cible: l.cible, liste: x.etats });
    }));
    if (raison) etapes.push({ type: "message", cible: idLanceur, acteur: idLanceur, texte: raison, couleur: "#e8c46a" });
    return etapes;
}
// La Nuée de chauve-souris (Vampire, niveau 9 depuis la v349) : l'esquive au
// moins à 40 %, pour la manche en cours et la suivante ; v349, elle RENVOIE 33 %
// des dégâts qu'il subit à qui les lui inflige (renvoiPct, resoudreCarte).
export const ETAT_NUEE = "Nuée de chauve-souris";
export const ESQUIVE_NUEE = 40;
export const MANCHES_NUEE = 2;
export const RENVOI_NUEE = 33;

// Le protecteur qui partage ce coup avec la cible, ou null : un Rempart posé
// sur elle, un Hoplite debout (ni à terre, ni en sursis), et côte à côte À CET
// INSTANT — éloignés, le Rempart dort ; rapprochés, il se réveille.
export function protecteurRempart(etat, cible) {
    if (!cible || !Array.isArray(cible.etats)) return null;
    const rempart = cible.etats.find(e => e && e.nom === ETAT_REMPART && e.idProtecteur);
    if (!rempart) return null;
    const p = combattant(etat, rempart.idProtecteur);
    if (!p || p.aTerre || enSursis(p) || p.id === cible.id) return null;
    if (p.q === null || p.q === undefined || cible.q === null || cible.q === undefined) return null;
    return distanceHex(p, cible) <= 1 ? p : null;
}

// L'ASSAUT MORTEL (Assassin, niveau 5) : une zone de deux cases au contact.
// Chaque ennemi qui s'y tient prend 10 dégâts physiques — esquive, parade,
// armure et critique comme un coup ordinaire — et l'empoisonnement à coup
// sûr, MÊME s'il a esquivé. Le cerveau fabrique l'action lui-même à partir
// des seules cibles : un poste ne choisit que qui il vise, jamais combien il
// frappe. Le poison suit les règles de l'Assassin (maître au niveau 10).
export const DEGATS_ASSAUT_MORTEL = 10;
export const ICONE_POISON = globalThis.IMAGES.url("img:IMG_2083_pebnup.png");
export function actionAssautMortel(idLanceur, cibles) {
    const liste = [...new Set(cibles || [])];
    return {
        type: "carte", idLanceur, idCarte: "CLASSE_ASSAUT_MORTEL", coutFatigue: 0,
        attaques: [{ nom: "Assaut mortel", typeRes: "Physique", valeurBrute: DEGATS_ASSAUT_MORTEL,
                     isRanged: false, rangeMax: 1, isHeal: false, isShield: false, cibles: [...liste] }],
        alterations: [{ nom: "Empoisonnement", icone: ICONE_POISON,
                        desc: "10% de l'énergie max et 8% des PV max en dégâts bruts (aucune défense), en fin de manche. Pas de cumul.",
                        chance: 100, duree: 2, estPoison: true, malgreEsquive: true, cibles: [...liste] }]
    };
}

// LE BAISER DU VAMPIRE (Vampire, niveau 5) : sur un ennemi au contact, 25 %
// de ses PV max en dégâts BRUTS (aucune défense ; le bouclier encaisse
// d'abord) — un coup sûr, ni esquive, ni parade, ni critique. Le Vampire se
// soigne de 60 % de ce qu'il a infligé (PV et bouclier entamés), avec ce que
// le feu fait de ses soins (brûlé : -60 %) — la mécanique du vampirisme.
export const PART_PV_BAISER = 25;
export const SOIN_BAISER = 60;
export function actionBaiserVampire(idLanceur, cible) {
    const pvMax = nombre(cible && cible.pvMax);
    return {
        type: "carte", idLanceur, idCarte: "CLASSE_BAISER_VAMPIRE", coutFatigue: 0, critique: false,
        jets: { parCible: {} },
        attaques: [{ nom: "Baiser du vampire", typeRes: "Magique", brut: true,
                     valeurBrute: Math.ceil(pvMax * PART_PV_BAISER / 100), vampirisme: SOIN_BAISER,
                     isRanged: false, rangeMax: 1, isHeal: false, isShield: false,
                     cibles: cible ? [cible.id] : [] }],
        alterations: []
    };
}

// LE MÉDICUS. Soin d'urgence (niveau 5) : 12 PV à chaque allié debout, où
// qu'il soit — le Médicus compris — selon les règles de tout soin (l'Éthéré en
// tire plus, une brûlure en mange la moitié, jamais au-delà des PV max, rien
// pour un Nécromancien en sursis). Prise en charge (niveau 10) : un allié KO
// adjacent se relève avec 30 % de ses PV, ses états effacés — sur sa case, ou
// la plus proche libre si quelqu'un s'y tient — et chaque ennemi qui l'entoure
// recule d'une case, comme une Poussée (un mur ou un pion l'arrête).
export const SOIN_URGENCE = 12;

// LE CHASSEUR DE MAGES. Bouclier anti-magie (niveau 5) : tant qu'il est
// maintenu (2 manches, réserve de 20 par manche depuis la v356), tout coup
// MAGIQUE qui le frappe repart en entier sur celui qui l'a lancé (avec les
// défenses de ce dernier) — lui n'en prend rien.
// (v356) Briseur d'arcane (niveau 9, à la place de l'Appel de la lumière) :
// un ennemi à 5 cases, en vue, prend 1,5 fois sa résistance magique (celle du
// moment) en dégâts bruts — à coup sûr, comme le Baiser du vampire.
export const ETAT_ANTIMAGIE = "Bouclier anti-magie";
export const MANCHES_ANTIMAGIE = 2;
export const DESC_ANTIMAGIE = "Tout coup magique qui le frappe repart en entier sur son lanceur.";
export const FACTEUR_BRISEUR = 1.5;
export const PORTEE_BRISEUR = 5;
export function actionBriseurArcane(idLanceur, cible) {
    return {
        type: "carte", idLanceur, idCarte: "CLASSE_BRISEUR_ARCANE", coutFatigue: 0, critique: false,
        jets: { parCible: {} },
        attaques: [{ nom: "Briseur d'arcane", typeRes: "Magique", brut: true,
                     valeurBrute: Math.max(0, Math.floor(FACTEUR_BRISEUR * defMagiqueDe(cible))),
                     isRanged: true, rangeMax: PORTEE_BRISEUR, isHeal: false, isShield: false,
                     cibles: cible ? [cible.id] : [] }],
        alterations: []
    };
}

// LE PROTECTEUR (ex-Hoplite). Résonance du bouclier (niveau 9 depuis la v347) :
// chaque ennemi au contact a 80 % de chance d'être Étourdi (2 manches ; sa
// résistance à l'Étourdi retire ses 25 points — le dé est tiré par le cerveau)
// et prend des dégâts physiques égaux à 15 % des PV max du PROTECTEUR (son
// armure réduit, son bouclier encaisse d'abord) — à coup sûr, sans esquive ni
// critique.
export const PART_PV_RESONANCE = 15;
export const CHANCE_ETOURDI_RESONANCE = 80;
export const MANCHES_ETOURDI_RESONANCE = 2;
export const DESC_ETOURDI = "-30% Esquive/Parade, 20% de chance d'échec d'attaque.";
export function ennemisAuContact(etat, idLanceur) {
    const c = combattant(etat, idLanceur);
    if (!c) return [];
    return Object.keys(etat.combattants || {}).sort().map(id => etat.combattants[id]).filter(x =>
        x && x.id !== idLanceur && !x.aTerre && !x.estIllusion
        && (x.camp || "Allié") !== (c.camp || "Allié") && distanceHex(c, x) === 1);
}
// `etourdis` : { id: true|false }, le dé de chacun (tiré par le cerveau).
export function actionResonanceBouclier(lanceur, ennemis, etourdis) {
    const ids = ennemis.map(e => e.id);
    const degats = Math.ceil(nombre(lanceur && lanceur.pvMax) * PART_PV_RESONANCE / 100);
    return {
        type: "carte", idLanceur: lanceur && lanceur.id, idCarte: "CLASSE_RESONANCE_BOUCLIER", coutFatigue: 0, critique: false,
        jets: { parCible: Object.fromEntries(ids.map(id => [id, { esquive: false, etats: { "Étourdi": !!(etourdis && etourdis[id]) } }])) },
        attaques: ennemis.map(e => ({ nom: "Résonance du bouclier", typeRes: "Physique", valeurBrute: degats,
                                      isRanged: false, rangeMax: 1, isHeal: false, isShield: false, cibles: [e.id] })),
        alterations: ids.length ? [{ nom: "Étourdi", chance: CHANCE_ETOURDI_RESONANCE, duree: MANCHES_ETOURDI_RESONANCE,
                                     desc: DESC_ETOURDI, isRanged: false, rangeMax: 1, cibles: ids }] : []
    };
}
// Le Transfert du Sorcier (niveau 10) : ce qu'il se soigne en changeant de place.
export const SOIN_TRANSFERT = 10;
// (v351) La Prise en charge réanime avec 40 % des PV (30 jusqu'à la v350).
export const PART_REANIMATION = 40;

function casePlusProcheLibre(etat, plateau, depart, idIgnore) {
    const vues = new Set([`${depart.q},${depart.r}`]);
    let anneau = [depart];
    for (let rayon = 1; rayon <= 6; rayon++) {
        const suivant = [];
        for (const h of anneau) {
            for (const d of DIRECTIONS_HEX) {
                const v = { q: h.q + d.q, r: h.r + d.r };
                const cle = `${v.q},${v.r}`;
                if (vues.has(cle)) continue;
                vues.add(cle);
                suivant.push(v);
            }
        }
        const libre = suivant.find(v => caseLibre(etat, plateau, v.q, v.r, idIgnore));
        if (libre) return libre;
        anneau = suivant;
    }
    return null;
}

// (v355) LE RETOUR DANS LE PASSÉ (Oracle, niveau 5). Nico : « Tous les
// personnages reprennent les positions qu'ils occupaient 3 tours
// auparavant. » Ses réponses : seules les positions changent (PV, états,
// zones restent) ; les KO et les créatures apparues depuis restent où ils
// sont ; une case prise (ou devenue mur) renvoie sur la case libre la plus
// proche ; moins de 3 manches jouées : les positions du début du combat.
// Le passé, c'est etat.positionsPassees (memoriserPositions, combat_etat.js).
export function positionsIlYA(etat, manches) {
    const passe = [...((etat && etat.positionsPassees) || [])].sort((a, b) => a.manche - b.manche);
    if (passe.length === 0) return null;
    const visee = nombre(etat.manche) - manches;
    const avant = passe.filter(p => p.manche <= visee);
    return (avant.length ? avant[avant.length - 1] : passe[0]).positions || null;
}
export function retourDansLePasse(suivant, plateau, idLanceur) {
    const passe = positionsIlYA(suivant, MANCHES_RETOUR_PASSE);
    if (!passe) return [{ type: "message", cible: idLanceur, acteur: idLanceur, texte: "Aucun passé où revenir", couleur: "#b39ddb" }];
    const ids = (suivant.ordre || Object.keys(suivant.combattants || {})).filter(cid => {
        const c = combattant(suivant, cid);
        return c && !c.aTerre && passe[cid];
    });
    // Tous quittent leur case d'abord : deux combattants qui échangent leurs
    // places ne se gênent pas.
    const departs = {};
    ids.forEach(cid => {
        const c = combattant(suivant, cid);
        departs[cid] = { q: nombre(c.q), r: nombre(c.r) };
        c.q = null; c.r = null;
    });
    const etapes = [];
    ids.forEach(cid => {
        const c = combattant(suivant, cid);
        let vers = { q: nombre(passe[cid].q), r: nombre(passe[cid].r) };
        if (!caseLibre(suivant, plateau, vers.q, vers.r, cid)) {
            vers = casePlusProcheLibre(suivant, plateau, vers, cid)
                || (caseLibre(suivant, plateau, departs[cid].q, departs[cid].r, cid) ? departs[cid] : vers);
        }
        c.q = vers.q; c.r = vers.r;
        if (vers.q === departs[cid].q && vers.r === departs[cid].r) return;
        etapes.push({ type: "bond", acteur: cid, cible: cid, de: departs[cid], vers, retourPasse: true });
    });
    etapes.unshift({ type: "message", cible: idLanceur, acteur: idLanceur, texte: "⌛ Retour dans le passé", couleur: "#b39ddb" });
    return etapes;
}

// LA RÉSERVE AU LANCEMENT (v347 ; v361 : bloquée, jamais dépensée) : le prix
// est payé, l'état « … maintenu » se pose chez le lanceur et bloque sa réserve.
// `prix` : faux pour celui qui porte la réserve sans avoir lancé (le réanimé
// de la Prise en charge).
function poserMaintien(c, idCarte, liens, prix = true) {
    const r = reserveDeTechnique(idCarte);
    if (!r) return [];
    const etapes = [];
    if (prix && nombre(r.coutLancement) > 0) {
        const avant = nombre(c.fatigue);
        c.fatigue = Math.max(0, avant - nombre(r.coutLancement));
        etapes.push({ type: "fatigue", cible: c.id, fatigueApres: c.fatigue, tic: r.nom,
                      ...(avant > c.fatigue ? { depense: avant - c.fatigue } : {}) });
    }
    c.etats = [...(c.etats || []).filter(e => !(e && e.maintien === idCarte)),
               { nom: r.nom, maintien: idCarte, reserve: r.parTour, duree: r.tours, liens,
                 ...(r.auProchainTour ? { differee: true } : {}),
                 ...(r.sansRelache ? { sansRelache: true } : {}),
                 desc: (r.auProchainTour ? `${r.parTour} d'énergie bloqués (pas dépensés) à la manche suivante`
                                         : `${r.parTour} d'énergie bloqués (pas dépensés) tant que la technique dure`)
                     + (r.sansRelache ? " ; elle ne se relâche pas." : " ; elle se relâche en préparation (à court d'énergie, elle tombe).") }];
    etapes.push({ type: "etats", cible: c.id, liste: c.etats, pose: r.nom });
    return etapes;
}

// (v357) LES TECHNIQUES QUI COÛTENT DE LA FATIGUE, payée au lancement (sans
// réserve) : le Charme fratricide du Sorcier, 30.
export const COUTS_TECHNIQUES = { CLASSE_CHARME_FRATRICIDE: 30, CLASSE_TERREUR_ARDENTE: 70 };

// (v358) L'INQUISITEUR. Combustion instantanée (niveau 5) : chaque ennemi
// debout a 75 % de chance d'être Brûlé, 2 manches (les dés : le cerveau,
// `pris`). Terreur ardente (niveau 9) : chaque ennemi Brûlé fuit (le cerveau,
// resoudrePeur).
export const CHANCE_COMBUSTION = 75;
export const MANCHES_COMBUSTION = 2;
export const ennemisSurLaCarte = (etat, idLanceur) => {
    const l = combattant(etat, idLanceur);
    return Object.keys((etat && etat.combattants) || {}).sort().map(v => etat.combattants[v])
        .filter(x => x && l && !x.aTerre && !x.estIllusion && (x.camp || "Allié") !== (l.camp || "Allié"));
};
export function combustionInstantanee(suivant, idLanceur, pris) {
    const etapes = [];
    ennemisSurLaCarte(suivant, idLanceur).forEach(x => {
        if (pris[x.id] !== true) {
            etapes.push({ type: "etatRate", cible: x.id, nom: "Brûlé", ...(resisteA(x, "Brûlé") ? { resiste: true } : {}) });
            return;
        }
        if (gardeAnnule(x, "Brûlé", etapes)) return;
        const deja = (x.etats || []).find(e => e && e.nom === "Brûlé");
        if (deja) deja.duree = Math.max(nombre(deja.duree), MANCHES_COMBUSTION);
        else x.etats = [...(x.etats || []), { nom: "Brûlé", duree: MANCHES_COMBUSTION, icone: ICONE_BRULE, desc: DESC_BRULE }];
        etapes.push({ type: "etats", cible: x.id, pose: "Brûlé", liste: x.etats });
    });
    return etapes;
}
export const coutDeTechnique = (idCarte) => nombre(COUTS_TECHNIQUES[idCarte]);
// (v357) Le Charme fratricide vise à 5 cases.
export const PORTEE_CHARME = 5;

// Ce qu'une technique de classe fait à l'état. Rend { etat, etapes } comme
// resoudreCarte ; ne clôt pas le tour (le cerveau s'en charge).
export function resoudreTechniqueClasse(etat, action, plateau) {
    const suivant = clonerEtat(etat);
    const etapes = [];
    const id = action.idLanceur;
    const c = combattant(suivant, id);
    if (!c) return { etat: suivant, etapes };

    const utilisees = [...(c.techniquesUtilisees || []), action.idCarte];
    c.techniquesUtilisees = utilisees;
    etapes.push({ type: "techniqueClasse", acteur: id, idCarte: action.idCarte,
                  cible: action.cible || id, utilisees,
                  ...(Array.isArray(action.cibles) ? { cibles: [...action.cibles] } : {}),
                  ...(Array.isArray(action.cases) ? { cases: action.cases.map(h => ({ q: nombre(h.q), r: nombre(h.r) })) } : {}) });
    const cout = coutDeTechnique(action.idCarte);
    if (cout > 0) {
        const avant = nombre(c.fatigue);
        c.fatigue = Math.max(0, avant - cout);
        etapes.push({ type: "fatigue", cible: id, fatigueApres: c.fatigue, ...(avant > c.fatigue ? { depense: avant - c.fatigue } : {}) });
    }

    if (action.idCarte === "CLASSE_MUR_BOUCLIER") {
        c.etats = [...(c.etats || []).filter(e => e && e.nom !== ETAT_MUR_BOUCLIER),
                   { nom: ETAT_MUR_BOUCLIER, duree: 1, bonusEquip: { parade: PARADE_MUR_BOUCLIER } }];
        etapes.push({ type: "etats", cible: id, liste: c.etats, pose: ETAT_MUR_BOUCLIER });
    } else if (action.idCarte === "CLASSE_NUEE_CHAUVES_SOURIS") {
        c.etats = [...(c.etats || []).filter(e => e && e.nom !== ETAT_NUEE),
                   { nom: ETAT_NUEE, duree: MANCHES_NUEE, esquiveMin: ESQUIVE_NUEE, renvoiPct: RENVOI_NUEE,
                     desc: `Esquive d'au moins ${ESQUIVE_NUEE} % (plus si elle l'était déjà) ; renvoie ${RENVOI_NUEE} % des dégâts subis.` }];
        etapes.push({ type: "etats", cible: id, liste: c.etats, pose: ETAT_NUEE });
        etapes.push(...poserMaintien(c, action.idCarte, [{ cible: id, nom: ETAT_NUEE }]));
    } else if (action.idCarte === "CLASSE_REMPART") {
        const allie = combattant(suivant, action.cible);
        if (allie) {
            allie.etats = [...(allie.etats || []).filter(e => e && e.nom !== ETAT_REMPART),
                           { nom: ETAT_REMPART, duree: MANCHES_REMPART, idProtecteur: id }];
            etapes.push({ type: "etats", cible: allie.id, liste: allie.etats, pose: ETAT_REMPART });
            etapes.push(...poserMaintien(c, action.idCarte, [{ cible: allie.id, nom: ETAT_REMPART }]));
        }
    } else if (action.idCarte === "CLASSE_SOIN_URGENCE") {
        (suivant.ordre || Object.keys(suivant.combattants || {})).forEach(idAllie => {
            const allie = combattant(suivant, idAllie);
            if (!allie || allie.aTerre || allie.estIllusion || enSursis(allie)) return;
            if ((allie.camp || "Allié") !== (c.camp || "Allié")) return;
            const partSoins = 100 + nombre(allie.atouts && allie.atouts.soinsRecus) + regleDesEtats(allie, "soinsRecus");
            const soin = Math.max(0, Math.round(SOIN_URGENCE * (partSoins / 100)));
            const avant = nombre(allie.pv);
            allie.pv = Math.min(nombre(allie.pvMax), avant + soin);
            if (allie.pv === avant) return;
            etapes.push({ type: "soin", cible: idAllie, acteur: id, montant: allie.pv - avant, pvApres: allie.pv });
        });
    } else if (action.idCarte === "CLASSE_RETOUR_PASSE") {
        etapes.push(...retourDansLePasse(suivant, plateau || PLAINE, id));
    } else if (action.idCarte === "CLASSE_BOUCLIER_ANTIMAGIE") {
        c.etats = [...(c.etats || []).filter(e => e && e.nom !== ETAT_ANTIMAGIE),
                   { nom: ETAT_ANTIMAGIE, duree: MANCHES_ANTIMAGIE, desc: DESC_ANTIMAGIE }];
        etapes.push({ type: "etats", cible: id, liste: c.etats, pose: ETAT_ANTIMAGIE });
        etapes.push(...poserMaintien(c, action.idCarte, [{ cible: id, nom: ETAT_ANTIMAGIE }]));
    } else if (action.idCarte === "CLASSE_APPEL_LUMIERE") {
        // (v359, Prêtre de la lumière ; repris du Chasseur de mages d'avant la
        // v356) Les noirs ont été tirés par le cerveau (action.noirs), un par
        // combattant, lui excepté : on ne fait que les poser. Qui résiste à
        // l'Aveuglement a eu son dé chez le cerveau (action.prisMalgreResistance).
        const noirs = action.noirs || {};
        const pris = action.prisMalgreResistance || {};
        Object.keys(noirs).sort().forEach(v => {
            const x = combattant(suivant, v);
            if (!x || x.aTerre || v === id) return;
            if ((resisteA(x, ETAT_AVEUGLE) || immuniseA(x, ETAT_AVEUGLE)) && pris[v] !== true) {
                etapes.push({ type: "etatRate", cible: v, nom: ETAT_AVEUGLE, resiste: true });
                return;
            }
            if (gardeAnnule(x, ETAT_AVEUGLE, etapes)) return;
            const cases = casesDuNoir(x, noirs[v]);
            const deja = (x.etats || []).find(e => e && e.nom === ETAT_AVEUGLE);
            if (deja) {
                deja.duree = Math.max(nombre(deja.duree), DUREE_AVEUGLE_LUMIERE);
                deja.cases = cases;
            } else {
                x.etats = [...(x.etats || []), { nom: ETAT_AVEUGLE, duree: DUREE_AVEUGLE_LUMIERE, desc: DESC_AVEUGLE, cases }];
            }
            etapes.push({ type: "etats", cible: v, pose: ETAT_AVEUGLE, liste: x.etats });
        });
    } else if (action.idCarte === "CLASSE_DESINTEGRATION") {
        // (v359) LA DÉSINTÉGRATION PAR LA FOUDRE : l'ennemi (à 50 % de ses PV
        // ou moins — le cerveau l'a vérifié) tombe sur le coup, sans sursis ni
        // zombie ; il rapporte son XP, aucun butin (sansButin, loot.js).
        const ennemi = combattant(suivant, action.cible);
        if (ennemi && !ennemi.aTerre) {
            const avant = nombre(ennemi.pv);
            ennemi.pv = 0; ennemi.aTerre = true; ennemi.sursis = null; ennemi.sansButin = true;
            etapes.push({ type: "message", cible: ennemi.id, acteur: id, texte: "⚡ Désintégré !", couleur: "#ffe082" });
            etapes.push({ type: "degats", cible: ennemi.id, acteur: id, montant: avant, surBouclier: 0,
                          bouclierApres: nombre(ennemi.bouclier), pvApres: 0, nature: "brut" });
            etapes.push({ type: "chute", cible: ennemi.id, acteur: id, sansButin: true });
            etapes.push(...recompenserLeTueur(suivant, ennemi, id, false));
        }
        etapes.push(...poserMaintien(c, action.idCarte, []));
    } else if (action.idCarte === "CLASSE_POSSESSION") {
        // (v364) LA POSSESSION : le monstre passe dans son camp, commandé par son
        // poste, 3 manches ; lui devient inerte (finirPossessions, la fin).
        const m = combattant(suivant, action.cible);
        if (m && !m.aTerre) {
            const champs = { possedePar: id, campAvant: m.camp || "Ennemi", joueurAvant: m.joueur || "",
                             camp: c.camp || "Allié", joueur: c.joueur || "" };
            Object.assign(m, champs);
            m.etats = [...(m.etats || []).filter(e => e && e.nom !== ETAT_POSSEDE),
                       { nom: ETAT_POSSEDE, duree: MANCHES_POSSESSION, idMaudit: id, desc: "Possédé par le Maudit : il se bat pour son camp." }];
            c.possede = m.id;
            etapes.push({ type: "possession", cible: m.id, acteur: id, champs });
            etapes.push({ type: "possession", cible: id, acteur: id, champs: { possede: m.id } });
            etapes.push({ type: "etats", cible: m.id, pose: ETAT_POSSEDE, liste: m.etats });
            etapes.push(...poserMaintien(c, action.idCarte, [{ cible: m.id, nom: ETAT_POSSEDE }]));
            etapes.push({ type: "message", cible: m.id, acteur: id, texte: "👁️ Possédé !", couleur: "#7b1fa2" });
        }
    } else if (action.idCarte === "CLASSE_VAUDOU") {
        // (v362) LE VAUDOU : le Maudit et l'ennemi liés, 2 manches.
        const ennemi = combattant(suivant, action.cible);
        if (ennemi && !ennemi.aTerre) {
            c.etats = [...(c.etats || []).filter(e => e && e.nom !== ETAT_VAUDOU),
                       { nom: ETAT_VAUDOU, duree: MANCHES_VAUDOU, idLie: ennemi.id, desc: `Lié à ${ennemi.nom || ennemi.id} : ce qu'il perd ou reprend en PV, l'autre aussi.` }];
            ennemi.etats = [...(ennemi.etats || []).filter(e => e && e.nom !== ETAT_LIE_VAUDOU),
                            { nom: ETAT_LIE_VAUDOU, duree: MANCHES_VAUDOU, idMaudit: id, desc: "Ce que le Maudit perd ou reprend en PV, il le perd ou le reprend aussi." }];
            etapes.push({ type: "etats", cible: id, pose: ETAT_VAUDOU, liste: c.etats });
            etapes.push({ type: "etats", cible: ennemi.id, pose: ETAT_LIE_VAUDOU, liste: ennemi.etats });
        }
    } else if (action.idCarte === "CLASSE_CHARME_FRATRICIDE") {
        const ennemi = combattant(suivant, action.cible);
        if (ennemi && !ennemi.aTerre) {
            // À coup sûr, sauf à qui y résiste (v260 : un dé du cerveau, à 75 %).
            if (resisteA(ennemi, ETAT_CHARME) && (action.prisMalgreResistance || {})[ennemi.id] !== true) {
                etapes.push({ type: "etatRate", cible: ennemi.id, acteur: id, nom: ETAT_CHARME, etat: ETAT_CHARME, resiste: true });
            } else if (!gardeAnnule(ennemi, ETAT_CHARME, etapes)) {
                ennemi.etats = [...(ennemi.etats || []).filter(e => e && e.nom !== ETAT_CHARME),
                                { nom: ETAT_CHARME, duree: MANCHES_CHARME, idSource: id,
                                  desc: "Sa prochaine compétence frappe l'un de ses propres alliés." }];
                etapes.push({ type: "etats", cible: ennemi.id, liste: ennemi.etats, pose: ETAT_CHARME });
            }
        }
    } else if (action.idCarte === "CLASSE_TRANSFERT") {
        // LE TRANSFERT : les deux combattants échangent leurs cases, à vol
        // d'oiseau (deux bonds, ni pas ni attaque d'opportunité), puis le
        // Sorcier se soigne de 10 PV selon les règles de tout soin.
        const autre = combattant(suivant, action.cible);
        if (autre && !autre.aTerre && autre.id !== id) {
            const ici = { q: nombre(c.q), r: nombre(c.r) }, la = { q: nombre(autre.q), r: nombre(autre.r) };
            c.q = la.q; c.r = la.r;
            autre.q = ici.q; autre.r = ici.r;
            etapes.push({ type: "bond", acteur: id, de: ici, vers: la, transfert: true });
            etapes.push({ type: "bond", acteur: autre.id, cible: autre.id, de: la, vers: ici, transfert: true });
            if (!enSursis(c)) {
                const partSoins = 100 + nombre(c.atouts && c.atouts.soinsRecus) + regleDesEtats(c, "soinsRecus");
                const soin = Math.max(0, Math.round(SOIN_TRANSFERT * (partSoins / 100)));
                const avant = nombre(c.pv);
                c.pv = Math.min(nombre(c.pvMax), avant + soin);
                if (c.pv > avant) etapes.push({ type: "soin", cible: id, acteur: id, montant: c.pv - avant, pvApres: c.pv });
            }
        }
    } else if (action.idCarte === "CLASSE_PRISE_EN_CHARGE") {
        const carte = plateau || PLAINE;
        const allie = combattant(suivant, action.cible);
        if (allie && allie.aTerre) {
            let place = { q: allie.q, r: allie.r };
            if (!caseLibre(suivant, carte, place.q, place.r, allie.id)) {
                place = casePlusProcheLibre(suivant, carte, place, allie.id) || place;
            }
            allie.aTerre = false;
            allie.sursis = null;
            allie.etats = [];
            allie.pv = Math.max(1, Math.ceil(nombre(allie.pvMax) * (PART_REANIMATION / 100)));
            allie.q = place.q;
            allie.r = place.r;
            etapes.push({ type: "reanimation", cible: allie.id, acteur: id, pvApres: allie.pv, q: place.q, r: place.r });
            // (v351) La réserve de la Prise en charge : le Médicus et le réanimé.
            etapes.push(...poserMaintien(c, action.idCarte, []));
            etapes.push(...poserMaintien(allie, action.idCarte, [], false));

            (suivant.ordre || Object.keys(suivant.combattants || {})).forEach(idEnnemi => {
                const ennemi = combattant(suivant, idEnnemi);
                if (!ennemi || ennemi.aTerre || (ennemi.camp || "Allié") === (allie.camp || "Allié")) return;
                if (distanceHex(allie, ennemi) !== 1) return;
                const depart = { q: nombre(ennemi.q), r: nombre(ennemi.r) };
                const arrivee = destinationPoussee(allie, ennemi, 1,
                                                   (q, r) => caseLibre(suivant, carte, q, r, idEnnemi));
                if (arrivee) {
                    ennemi.q = arrivee.q;
                    ennemi.r = arrivee.r;
                    etapes.push({ type: "poussee", cible: idEnnemi, acteur: id, de: depart, vers: arrivee });
                } else {
                    etapes.push({ type: "message", cible: idEnnemi, acteur: id, texte: "Poussée bloquée" });
                }
            });
        }
    } else if (action.idCarte === "CLASSE_TIR_PRECIS") {
        // LE TIR PRÉCIS (Pisteur) : l'ennemi visé est immobilisé à coup sûr
        // (aucun jet d'esquive) pour 2 manches — sauf s'il y résiste (v260 :
        // un dé du cerveau, à 75 %).
        const ennemi = combattant(suivant, action.cible);
        if (ennemi && !ennemi.aTerre) {
            etapes.push({ type: "message", cible: ennemi.id, acteur: id, texte: "🪢 Lancer de bolas !", couleur: "#e8c46a" });
            if (resisteA(ennemi, ETAT_IMMOBILISATION) && (action.prisMalgreResistance || {})[ennemi.id] !== true) {
                etapes.push({ type: "etatRate", cible: ennemi.id, acteur: id, nom: ETAT_IMMOBILISATION, etat: ETAT_IMMOBILISATION, resiste: true });
            } else if (!gardeAnnule(ennemi, ETAT_IMMOBILISATION, etapes)) {
                ennemi.etats = [...(ennemi.etats || []).filter(e => e && e.nom !== ETAT_IMMOBILISATION),
                                { nom: ETAT_IMMOBILISATION, duree: MANCHES_TIR_PRECIS, desc: DESC_IMMOBILISATION }];
                etapes.push({ type: "etats", cible: ennemi.id, liste: ennemi.etats, pose: ETAT_IMMOBILISATION });
            }
        }
    } else if (action.idCarte === "CLASSE_LIEN_DE_SANG") {
        // LE LIEN DE SANG (Pisteur) : son compagnon, au contact, retrouve tous
        // ses PV — KO, il se relève (sur sa case, ou la plus proche libre).
        const bete = combattant(suivant, action.cible);
        if (bete && bete.compagnon && bete.compagnon.idMaitre === id) {
            if (bete.aTerre) {
                const carte = plateau || PLAINE;
                let place = { q: bete.q, r: bete.r };
                if (!caseLibre(suivant, carte, place.q, place.r, bete.id)) {
                    place = casePlusProcheLibre(suivant, carte, place, bete.id) || place;
                }
                bete.aTerre = false;
                bete.sursis = null;
                bete.etats = [];
                bete.pv = nombre(bete.pvMax);
                bete.q = place.q;
                bete.r = place.r;
                etapes.push({ type: "reanimation", cible: bete.id, acteur: id, pvApres: bete.pv, q: place.q, r: place.r });
            } else if (nombre(bete.pv) < nombre(bete.pvMax)) {
                const avant = nombre(bete.pv);
                bete.pv = nombre(bete.pvMax);
                etapes.push({ type: "soin", cible: bete.id, acteur: id, montant: bete.pv - avant, pvApres: bete.pv });
            }
        }
    }
    return { etat: suivant, etapes };
}

// LE PISTEUR. Tir précis — le Lancer de bolas (niveau 3, v352) : Immobilisation sûre, 2 manches.
export const ETAT_IMMOBILISATION = "Immobilisation";
export const MANCHES_TIR_PRECIS = 2;
export const DESC_IMMOBILISATION = "Ne peut plus se déplacer volontairement, gagne 20 fatigue par tour immobilisé.";

// LA GLACE FUNÈBRE DU PROFANATEUR (niveau 1, Nico : « ses attaques magiques
// de glace font des dégâts physiques au lieu de magiques ») : une attaque
// magique d'un seul élément, la Glace, frappe en PHYSIQUE — l'armure la
// réduit (plus la résistance magique), le Contre la pare (plus l'Absorption).
// Le sort reste un sort de glace : son geste, sa chance de geler, la
// résistance au gel (`glacePhysique` le dit à l'écran).
export function glaceEnPhysique(action) {
    const estGlace = (a) => !!a && !a.isHeal && !a.isShield && a.typeRes === "Magique" && a.element === "Glace"
                            && !((a.elements || []).length > 1);
    if (!(action && (action.attaques || []).some(estGlace))) return action;
    return { ...action, attaques: action.attaques.map(a => estGlace(a) ? { ...a, typeRes: "Physique", glacePhysique: true } : a) };
}

// (v355) LE RALENTISSEMENT ARCANIQUE (Oracle, niveau 1). Nico : « Les attaques
// arcaniques réduisent l'initiative de l'ennemi en fonction de la fatigue
// accumulée : à partir de 30 Fatigue −5, 60 −10, 90 −15. La réduction
// s'applique au tour actuel et au tour suivant. » La fatigue qui compte est
// le coût de la compétence (sa réponse). Cette manche : l'entrée de l'ennemi
// qui n'a pas encore joué recule dans la file. La suivante : l'état
// « Ralenti » (2 manches) que lit ouvrirManche (cerveau_combat.js).
export const ETAT_RALENTI = "Ralenti";
export function malusArcanique(coutFatigue) {
    const cout = nombre(coutFatigue);
    return cout >= 90 ? 15 : cout >= 60 ? 10 : cout >= 30 ? 5 : 0;
}
export function ralentirParLArcane(suivant, lanceur, action, touchees) {
    const malus = malusArcanique(action && action.coutFatigue);
    if (malus <= 0) return [];
    const arcaniques = (action.attaques || []).filter(a => a && !a.isHeal && !a.isShield && a.element === "Arcane");
    const visees = new Set(arcaniques.flatMap(a => a.cibles || []));
    const etapes = [];
    let fileTouchee = false;
    [...touchees].forEach(idCible => {
        const cible = combattant(suivant, idCible);
        if (!visees.has(idCible) || !cible || cible.aTerre || (cible.camp || "Allié") === (lanceur.camp || "Allié")) return;
        (suivant.file || []).forEach((f, i) => {
            if (i === 0 || f.id !== idCible) return;
            f.initiative = Math.max(0, nombre(f.initiative) - malus);
            fileTouchee = true;
        });
        const existant = (cible.etats || []).find(e => e && e.nom === ETAT_RALENTI);
        const pire = Math.max(malus, nombre(existant && existant.malusInitiative));
        cible.etats = [...(cible.etats || []).filter(e => e && e.nom !== ETAT_RALENTI),
                       { nom: ETAT_RALENTI, duree: 2, malusInitiative: pire,
                         desc: `−${pire} d'initiative (arcane de l'Oracle).` }];
        etapes.push({ type: "message", cible: idCible, acteur: lanceur.id, texte: `⏳ −${malus} d'initiative`, couleur: "#b98cff" });
        etapes.push({ type: "etats", cible: idCible, pose: ETAT_RALENTI, liste: cible.etats });
    });
    if (fileTouchee) {
        suivant.file = trierSuiteDeFile(suivant, suivant.file);
        etapes.push({ type: "tour", file: suivant.file });
    }
    return etapes;
}
// La file réordonnée après la tête (qui joue) : par initiative décroissante,
// à égalité dans l'ordre d'avant ; le compagnon du Pisteur reste juste
// derrière son maître, à la même initiative.
export function trierSuiteDeFile(etat, file) {
    const [tete, ...reste] = file || [];
    if (!tete) return [];
    const table = (etat && etat.combattants) || {};
    const maitreDe = (f) => { const c = table[f.id]; return c && c.compagnon ? c.compagnon.idMaitre : null; };
    const suiveurs = reste.filter(f => maitreDe(f) && reste.some(x => x.id === maitreDe(f)));
    const tries = reste.filter(f => !suiveurs.includes(f))
        .map((f, i) => ({ f, i }))
        .sort((a, b) => (nombre(b.f.initiative) - nombre(a.f.initiative)) || (a.i - b.i))
        .map(x => x.f);
    suiveurs.forEach(f => {
        const i = tries.findIndex(x => x.id === maitreDe(f));
        tries.splice(i + 1, 0, { ...f, initiative: nombre(tries[i].initiative) });
    });
    return [tete, ...tries];
}

export function resoudreCarte(etat, action, plateau) {
    const suivant = clonerEtat(etat);
    const etapes = [];
    const idLanceur = action.idLanceur;
    action = ciblesSurSoi(action, idLanceur);
    const lanceur = combattant(suivant, idLanceur);
    if (!lanceur) return { etat: suivant, etapes };
    // Qui a quitté le contact de son agresseur n'est plus engagé par lui (v267).
    desengagerLesEloignes(suivant);
    // L'étalement d'une même compétence ne se cumule pas (empilerEtalement, v267).
    // (v362) LA MALÉDICTION AVANCÉE DU MAUDIT : ses DOT d'une même compétence
    // se CUMULENT — chaque lancer est sa propre source (le pas qui le joue),
    // rien ne se réinitialise ; l'écran compte les sources (un rond, un chiffre).
    const cumulDot = !!(lanceur.atouts && lanceur.atouts.dotCumulables);
    const sourceEtalement = action.idCarte ? `${idLanceur}|${action.idCarte}${cumulDot ? `#${nombre(etat.version)}` : ""}` : null;
    const lancerEtale = new Set();

    // LA CONFUSION DÉCIDE D'ABORD SI LA CARTE PART (voir appliquerConfusion).
    // Dissipée : il n'est plus confus, et c'est dit AVANT que la carte ne parte
    // comme voulue. Fuite, ou rien : la carte ne part pas — ni coup, ni coût ;
    // la fuite elle-même se joue ensuite, dans le cerveau (suitesDeConfusion).
    const confusionCarte = action.confusion;
    if (confusionCarte && confusionCarte.dissipee) etapes.push(...dissiperConfusion(suivant, idLanceur));
    if (confusionCarte && confusionCarte.annulee) {
        if (!confusionCarte.fuite) etapes.push({ type: "message", cible: idLanceur, acteur: idLanceur,
                                                 texte: "Confus : ne fait rien", couleur: "#cc66ff" });
        return { etat: suivant, etapes, touchees: [] };
    }
    if (lanceur.atouts && lanceur.atouts.glacePhysique) action = glaceEnPhysique(action);

    // Le terrain, pour les effets qui déplacent (la Poussée). Sans lui, on
    // travaille sur une plaine infinie : c'est ce dont un banc a besoin, et
    // jamais ce que le jeu fournit.
    const carte = plateau || PLAINE;

    // Une créature ne critique jamais, même si l'action reçue le prétend. Le
    // premier verrou est au lancement ; celui-ci tient sur tous les écrans.
    // Ni une carte qui n'étale que (carteToutEtalee, v260).
    const critique = !!action.critique && !lanceur.estMonstre && !carteToutEtalee(action);
    const jets = action.jets || { parCible: {} };
    const desDe = (id) => (jets.parCible && jets.parCible[id]) || {};

    const projectile = projectileDe(action);
    // Le lanceur étourdi rate parfois complètement sa technique : le jet a été
    // tiré au lancement, on ne fait que le lire (l'échec se joue plus bas).
    const rate = regleDesEtats(lanceur, "echecTechnique") > 0 && !!jets.attaqueRatee;
    // CE QUE L'ÉCRAN DOIT SAVOIR AVANT DE MONTRER LA CARTE PARTIR (les
    // animations du Studio en jeu, animations_jeu.js) : une technique ratée
    // (l'Étourdi) ne s'élance pas ; une carte que la Confusion retourne contre
    // son lanceur ne part pas vers l'ennemi ; une attaque de zone fait
    // flamboyer ses cases — sauf détournée (Confusion, Charme) ou ratée.
    const surSoi = !!(action.confusion && action.confusion.soi);
    const detournee = !!(action.confusion && (action.confusion.soi || action.confusion.hasard))
                   || !!(action.charme && action.charme.idCible);
    const frappe = (action.attaques || []).some(a => a && !a.isHeal && !a.isShield);
    const zone = (!rate && !detournee && frappe && Array.isArray(action.zoneVisee))
        ? action.zoneVisee.filter(h => h && h.q !== undefined && h.r !== undefined).map(h => ({ q: nombre(h.q), r: nombre(h.r) }))
        : [];
    // LE GESTE DE L'ATTAQUE (Nico : « coup d'épée, attaque légère, attaque
    // lourde, attaque à distance, attaque magique feu : tu peux implanter ») :
    // la manière de frapper d'une attaque PHYSIQUE (légère, lourde, sinon le
    // coup d'épée), l'élément d'un sort (un seul : le Feu a sa boule). Qui est
    // vraiment touché s'ajoute plus bas, une fois les coups résolus : le sang
    // ne coule que sur un coup qui porte.
    const offensive = (action.attaques || []).find(a => a && !a.isHeal && !a.isShield && (a.cibles || []).length > 0);
    const nomOffensive = String((offensive && offensive.nom) || "").toLowerCase();
    // (La glace funèbre du Profanateur frappe en physique, mais reste un sort.)
    const estSort = !!offensive && (offensive.typeRes === "Magique" || !!offensive.glacePhysique);
    const styleFrappe = !offensive || offensive.typeRes !== "Physique" || offensive.glacePhysique ? null
        : (nomOffensive.includes("attaque légère") || nomOffensive.includes("attaque legere")) ? "legere"
        : nomOffensive.includes("attaque lourde") ? "lourde" : "epee";
    const elementSort = offensive && estSort && offensive.element
                        && !((offensive.elements || []).length > 1) ? offensive.element : null;
    // LES AUTRES SORTS DU STUDIO (Nico : « attaque magique de glace,
    // multi-élémentaire, mots de pouvoir, lumière : tu peux intégrer ») : les
    // Mots de pouvoir — devenus la Distorsion mentale (v240), les deux noms
    // jouent son geste —, un sort de plusieurs éléments, un sort de Lumière
    // sans élément. L'élément seul (Feu, Foudre, Glace) voyage dans `element`.
    const sortCarte = !offensive ? null
        : (nomOffensive.includes("distorsion") || nomOffensive.includes("pouvoir")) ? "mots"
        : !estSort ? null
        : (offensive.elements || []).length > 1 ? "multi"
        : (!offensive.element && nombre(offensive.chanceLumiere) > 0) ? "lumiere" : null;
    // UNE CARTE DE SOIN : de zone, ses cases fleurissent (« soin de zone ») ;
    // étalée, un sceau se pose sous chaque soigné (« soin étalé »).
    const soinCarte = (action.attaques || []).find(a => a && a.isHeal && !a.isShield && (a.cibles || []).length > 0);
    const soinZone = (soinCarte && !frappe && !rate && Array.isArray(action.zoneVisee))
        ? action.zoneVisee.filter(h => h && h.q !== undefined && h.r !== undefined).map(h => ({ q: nombre(h.q), r: nombre(h.r) }))
        : [];
    const soinEtale = !!(soinCarte && !rate && soinCarte.estEtalement);
    const etapeCarte = {
        type: "carte", acteur: idLanceur, carte: action.idCarte,
        critique,
        // Ce que la carte envoie, s'il y a quelque chose à voir traverser. Le
        // champ n'est posé que lorsqu'il vaut quelque chose : une étape de
        // corps à corps reste exactement ce qu'elle était, et les journaux déjà
        // écrits se rejouent sans rien de neuf.
        ...(projectile ? { projectile } : {}),
        ...(rate ? { rate: true } : {}),
        ...(surSoi ? { surSoi: true } : {}),
        ...(action.confusion && action.confusion.hasard ? { surAllie: true } : {}),
        ...(zone.length ? { zone } : {}),
        ...(styleFrappe ? { frappe: styleFrappe } : {}),
        ...(elementSort ? { element: elementSort } : {}),
        ...(sortCarte ? { sort: sortCarte } : {}),
        ...(soinZone.length ? { soinZone } : {}),
        ...(soinEtale ? { soinEtale: true } : {}),
        cibles: [...new Set([].concat(
            ...(action.attaques || []).map(a => a.cibles || []),
            ...(action.alterations || []).map(a => a.cibles || [])
        ))]
    };
    etapes.push(etapeCarte);

    // LA CONFUSION SE DIT AVANT DE SE VOIR. Sans ce mot, le joueur regarde sa
    // carte partir sur son propre camp sans comprendre, et croit à un bug. Les
    // cibles ont déjà été détournées en amont (appliquerConfusion) ; la
    // dissipation s'est dite plus haut, la fuite se joue dans le cerveau.
    if (action.confusion) {
        // (`confusion` : l'écran le reconnaît — le geste de la carte l'a déjà dit.)
        const dits = [];
        if (action.confusion.soi) dits.push(["Confus : s'inflige sa propre compétence !", "soi"]);
        if (action.confusion.hasard) dits.push(["Confus : attaque un allié !", "allie"]);
        dits.forEach(([texte, sorte]) => etapes.push({ type: "message", cible: idLanceur, acteur: idLanceur,
                                                        texte, couleur: "#cc66ff", confusion: sorte }));
    }

    // LE CHARME FRATRICIDE SE DIT AUSSI, et il s'use sur cette carte : la
    // cible a déjà été détournée vers un allié (appliquerCharme).
    if (action.charme) {
        etapes.push({ type: "message", cible: idLanceur, acteur: idLanceur, couleur: "#cc66ff",
                      texte: action.charme.idCible ? "Charmé : frappe son allié !" : "Charmé : aucun allié à portée" });
        lanceur.etats = (lanceur.etats || []).filter(e => e && e.nom !== ETAT_CHARME);
        etapes.push({ type: "etats", cible: idLanceur, liste: lanceur.etats });
    }

    // Le lanceur étourdi rate parfois complètement sa technique. Le jet a été
    // tiré au lancement ; on ne fait que le lire.
    if (rate) {
        etapes.push({ type: "echec", acteur: idLanceur, raison: "Étourdi" });
        // L'ÉNERGIE EST PARTIE QUAND MÊME (v270, Nico : la zone s'était posée
        // « et en plus sans me déduire la fatigue »). La technique ratée ne
        // frappe rien, ne laisse rien au sol, mais son prix est payé — c'est
        // l'énergie qui fuse et retombe que l'écran montre.
        if (action.coutFatigue !== undefined) {
            const avantCout = nombre(lanceur.fatigue);
            lanceur.fatigue = Math.max(0, Math.min(lanceur.fatigueMax, lanceur.fatigue - nombre(action.coutFatigue)));
            etapes.push({ type: "fatigue", cible: idLanceur, fatigueApres: lanceur.fatigue,
                          ...(avantCout > lanceur.fatigue ? { depense: avantCout - lanceur.fatigue } : {}) });
        }
        return { etat: suivant, etapes, touchees: [], ratee: true };
    }

    // --- LA TRACTION : UN EFFET, PAS UN ÉTAT ------------------------------
    //  Symétrique de la Poussée : elle tire la cible vers le lanceur. Elle ne
    //  pose pas de fantôme de durée zéro. Écrite AVANT l'attaque sur la carte
    //  (drapeau avantAttaque, posé par l'extraction), elle se joue AVANT elle :
    //  on tire la cible, PUIS on la frappe. Sinon, à sa place parmi les états.
    const tirer = (alt, idCible, cible) => {
        const depart = { q: nombre(cible.q), r: nombre(cible.r) };
        const arrivee = destinationTraction(lanceur, cible, nombre(alt.cases, 3),
                                            (q, r) => caseLibre(suivant, carte, q, r, idCible));
        if (arrivee) {
            cible.q = arrivee.q;
            cible.r = arrivee.r;
            etapes.push({ type: "traction", cible: idCible, acteur: idLanceur,
                          de: depart, vers: arrivee });
        } else {
            etapes.push({ type: "message", cible: idCible, acteur: idLanceur,
                          texte: "Traction bloquée" });
        }
    };
    // UNE CIBLE SEULEMENT TIRÉE (Traction répartie) : l'attaque ne la vise
    // pas, son esquive ne se dirait donc nulle part — on la dit ici, une fois.
    const ciblesDesAttaques = new Set((action.attaques || []).flatMap(a => a.cibles || []));
    const esquivesDites = new Set();
    const direEsquiveHorsAttaque = (idCible, des) => {
        if (ciblesDesAttaques.has(idCible) || esquivesDites.has(idCible)) return;
        esquivesDites.add(idCible);
        etapes.push({ type: "esquive", cible: idCible, acteur: idLanceur, parade: !!des.parade });
    };
    const tractionEnTete = (alt) => !!alt && alt.nom === "Traction" && !!alt.avantAttaque;
    const tractionsEnTete = (action.alterations || []).filter(tractionEnTete);
    tractionsEnTete.forEach(alt => {
        (alt.cibles || []).forEach(idCible => {
            const cible = combattant(suivant, idCible);
            if (!cible || cible.aTerre) return;
            // (Plus d'immunité, v260 : une résistance retire 25 points à la
            // chance, déjà comptée dans le jet de tirerDesCarte.)
            const des = desDe(idCible);
            if (des.esquive) { direEsquiveHorsAttaque(idCible, des); return; }   // sinon dite avec l'attaque
            if (!des.etats || des.etats[alt.nom] !== true) {
                etapes.push({ type: "etatRate", cible: idCible, nom: alt.nom });
                return;
            }
            tirer(alt, idCible, cible);
        });
    });

    // --- LES ATTAQUES, DANS L'ORDRE DE LA CARTE --------------------------
    const touchees = new Set();
    const aveuglesParLaLumiere = new Set();
    const bonusMonstre = bonusMonstreDe(lanceur);
    // L'ENGAGEMENT (v260) : le lanceur engagé au moment où sa carte part perd
    // sur ses tirs (malusTirEngage) ; ceux qu'il frappe au contact deviennent
    // engagés — esquive ou pas —, dit une fois par cible, après ses coups.
    const engageLanceur = estEngage(suivant, lanceur);
    const engagesParLaCarte = [];

    // LE VAMPIRISME (Vampire, niveau 5) : une carte qui en porte un soigne son
    // lanceur d'une part (70 %) de TOUT ce qu'elle inflige aux ennemis — PV et
    // bouclier réellement entamés, cible par cible. Ce qui est esquivé, bu par
    // Ténèbres sur l'énergie ou étalé sur les manches suivantes ne compte pas.
    const partVampirisme = Math.max(0, ...(action.attaques || []).map(a => nombre(a && a.vampirisme)));
    let encaisseParVampirisme = 0;

    (action.attaques || []).forEach(attaque => {
        (attaque.cibles || []).forEach(idCible => {
            const cible = combattant(suivant, idCible);
            if (!cible || cible.aTerre) return;
            const des = desDe(idCible);

            // Attaqué au contact : engagé, qu'il esquive ou non (v260).
            if (attaqueEngage(attaque, lanceur, cible) && engager(cible, idLanceur, suivant.manche) && !engagesParLaCarte.includes(idCible)) {
                engagesParLaCarte.push(idCible);
            }

            // EN SURSIS (Nécromancien, niveau 10) : la vie est bloquée à zéro.
            // Les coups n'y changent rien, et aucun soin ne le relève.
            if (enSursis(cible)) {
                etapes.push({ type: "message", cible: idCible, acteur: idLanceur,
                              texte: attaque.isHeal ? "Sursis : aucun soin 💀" : "Sursis 💀",
                              couleur: "#b388ff", sursis: attaque.isHeal ? "soin" : "coup" });
                return;
            }

            // TIRÉE PUIS FRAPPÉE : la carte a visé à la portée de la Traction.
            // Si la cible n'a pas été ramenée à portée du coup (jet raté,
            // chemin bloqué), le coup ne l'atteint pas — une attaque de
            // contact ne frappe pas à trois cases.
            if (tractionsEnTete.some(t => t.coupAPortee) && !des.esquive
                && distanceHex(lanceur, cible) > Math.max(1, nombre(attaque.rangeMax, 1))) {
                etapes.push({ type: "message", cible: idCible, acteur: idLanceur, texte: "Hors de portée" });
                return;
            }

            // Une esquive vaut pour toute la carte : la cible n'esquive pas
            // chaque effet séparément, elle esquive le coup. Sauf la Distorsion
            // mentale (v260) : elle ne s'esquive ni ne se pare, même quand un
            // autre coup de la carte a été évité.
            // LE REMPART (v347) : deux attaques indépendantes — celle du
            // Protecteur part même si la cible esquive la sienne (plus bas).
            const protecteurCoup = (!attaque.isHeal && !attaque.isShield) ? protecteurRempart(suivant, cible) : null;
            const cibleEsquive = !!(des.esquive && !attaque.distorsion);
            if (cibleEsquive) {
                etapes.push({ type: "esquive", cible: idCible, acteur: idLanceur,
                              parade: !!des.parade });
                if (!protecteurCoup) return;
            } else {
                touchees.add(idCible);
            }

            // --- BOUCLIER -----------------------------------------------
            // AVANT le soin, et c'est capital : l'extraction (moteur_effets.js)
            // marque un « Bouclier » isHeal ET isShield à la fois, pour que la
            // Forge le range dans les mêmes menus qu'un vrai soin. Ici, c'est
            // une vraie fourche entre deux portes, et il fallait ouvrir la
            // bonne en premier — sans quoi une créature (ou un joueur) qui
            // lance un bouclier soignait des points de vie qu'on ne voit
            // jamais grandir sur la fiche, et ne posait jamais le bouclier.
            if (attaque.isShield) {
                const avant = cible.bouclier;
                // Un pourcentage des PV RESTANTS de la cible, à cet instant
                // (voir l'extraction dans moteur_effets.js). Une carte d'avant
                // ce calcul, sans pourcentage, garde son nombre de points.
                const pct = nombre(attaque.pourcentPV);
                const gain = pct > 0
                    ? Math.max(0, Math.round(nombre(cible.pv) * pct / 100))
                    : Math.max(0, Math.round(decimal(attaque.valeurBrute)));
                cible.bouclier = Math.max(0, avant + gain);
                // LE BOUCLIER RETIENT SA TAILLE, et c'est tout le correctif.
                //
                // `bouclierMax` n'était jamais renseigné — ni ici, ni ailleurs
                // dans le nouveau régime. La barre sous le pion prend alors pour
                // référence le bouclier COURANT (voir pont_combat.js) : elle
                // repartait donc pleine à chaque coup, quel qu'il en reste. À la
                // table, ça se lit « il retape dedans et le bouclier a toute sa
                // vie » — alors que l'état, lui, retenait bien la bonne valeur.
                //
                // Ce champ ne sert PAS de plafond : le `Math.min` qu'il portait
                // ne s'appliquait jamais (bouclierMax valait toujours zéro), et
                // le garder ici aurait bridé tout bouclier reposé à la taille du
                // premier. C'est une TAILLE DE RÉFÉRENCE, rien d'autre.
                cible.bouclierMax = Math.max(nombre(cible.bouclierMax), cible.bouclier);
                etapes.push({ type: "degats", cible: idCible, acteur: idLanceur,
                              bouclierApres: cible.bouclier, gainBouclier: cible.bouclier - avant });
                return;
            }

            // --- SOIN ---------------------------------------------------
            //  La triche des créatures s'ajoute ici, sur le soin lui-même —
            //  jamais sur un gain de bouclier, qui n'est ni un dégât ni un
            //  soin. (v406) Plus le % des dégâts ; (v547) le % de soins du
            //  niveau du groupe, et le % du leader (appliquerSoinMonstre).
            // (v368) UN TOTEM DU CHAMAN NE SE SOIGNE PAS (seul le Renforcement
            // chamanique le remet à neuf) ; un bouclier, lui, s'y pose.
            if (attaque.isHeal && cible.totem) {
                etapes.push({ type: "message", cible: idCible, acteur: idLanceur, texte: "Un totem ne se soigne pas", couleur: "#9be08a" });
                return;
            }
            if (attaque.isHeal) {
                const avant = cible.pv;
                // (Un soin étalé ne critique pas, v260.)
                let soin = Math.max(0, appliquerSoinMonstre(attaque.valeurBrute, lanceur)) * (critique && !attaque.estEtalement ? 2 : 1);
                // (v352) Le Pisteur de niveau 5 qui soigne SON compagnon : +2.
                if (cible.compagnon && cible.compagnon.idMaitre === idLanceur && soin > 0) {
                    soin += nombre(lanceur && lanceur.atouts && lanceur.atouts.soinCompagnon);
                }
                // CE QUE LA CIBLE FAIT DU SOIN QU'ELLE REÇOIT. L'Éthéré en tire
                // trente pour cent de plus ; une plaie qui brûle en perd la
                // moitié. Ces deux règles ne vivaient que dans l'ancien moteur :
                // sous le régime du cerveau, un Éthéré soignait comme tout le
                // monde et une brûlure ne gênait aucun soin.
                const partSoins = 100 + nombre(cible.atouts && cible.atouts.soinsRecus)
                                      + regleDesEtats(cible, "soinsRecus");
                soin = Math.max(0, Math.round(soin * (partSoins / 100)));

                // UN SOIN ÉTALÉ ne rend rien au lancement : il est divisé par
                // le nombre de tours, une part à chaque fin de manche, comme
                // les dégâts étalés.
                if (attaque.estEtalement && soin > 0) {
                    empilerEtalement(cible, "Soin étalé", partsEtalees(soin, attaque.toursEtalement), undefined, false, undefined,
                                     sourceEtalement, lancerEtale);
                    etapes.push({ type: "etats", cible: idCible, liste: cible.etats });
                    return;
                }

                cible.pv = Math.min(cible.pvMax, avant + soin);
                etapes.push({ type: "soin", cible: idCible, acteur: idLanceur,
                              montant: cible.pv - avant, pvApres: cible.pv });
                return;
            }

            // --- DÉGÂTS -------------------------------------------------
            const equip = des.equip || {};
            const percee = equip.ignoreResistances === true
                        || (equip.ignoreArmure === true && attaque.typeRes !== "Magique")
                        // Lumière : ce sort passe outre sa défense magique.
                        || (des.lumiere === true && attaque.typeRes === "Magique");

            // La triche des créatures (un % du brut, sur les seuls dégâts depuis
            // la v406) s'applique AU BRUT, avant
            // la chaîne : elle traverse donc le malus à bout portant et les
            // résistances comme un dégât normal, plutôt que de passer en douce
            // derrière l'armure.
            const attaqueMonstre = bonusMonstre
                ? { ...attaque, valeurBrute: appliquerBonusMonstre(attaque.valeurBrute, bonusMonstre) }
                : attaque;
            // (v349) Le Vampire de niveau 5 : +3 contre un Vargen, avant les défenses.
            // (v358) L'Inquisiteur : +1 à ses attaques magiques de feu.
            const contreRace = bonusContreRace(lanceur, cible) + bonusFeu(lanceur, attaque);
            const avecContre = contreRace > 0
                ? { ...attaqueMonstre, valeurBrute: decimal(attaqueMonstre.valeurBrute) + contreRace }
                : attaqueMonstre;
            // (v360) La Rage du Berserker : +20 % sur tous ses dégâts.
            const attaqueAvecBonus = (enRage(lanceur) && !attaque.isHeal && !attaque.isShield)
                ? { ...avecContre, valeurBrute: Math.round(decimal(avecContre.valeurBrute) * MULTIPLICATEUR_RAGE) }
                : avecContre;

            // UNE CIBLE FRAPPÉE : la chaîne de dégâts, puis tout ce qu'elle
            // déclenche (drain, énergie bue, bouclier, renvoi, étalement,
            // chute). Une fonction, parce que le REMPART frappe deux cibles
            // avec une seule attaque (plus bas).
            const frapper = (idCible, cible, attaqueFrappe) => {
                // LE BOUCLIER ANTI-MAGIE (Chasseur de mages) : le coup magique
                // repart en entier sur son lanceur, qui l'encaisse avec ses
                // propres défenses. Un coup renvoyé ne se renvoie plus.
                // (La Distorsion mentale n'est pas un coup magique : elle passe.)
                if (!attaqueFrappe.renvoyeAntimagie && attaqueFrappe.typeRes === "Magique" && !attaqueFrappe.isHeal && !attaqueFrappe.distorsion
                    && idCible !== idLanceur && aLEtat(cible, ETAT_ANTIMAGIE) && !lanceur.aTerre) {
                    etapes.push({ type: "message", cible: idCible, acteur: idLanceur,
                                  texte: "🔮 Renvoyé !", couleur: "#90caf9" });
                    frapper(idLanceur, lanceur, { ...attaqueFrappe, renvoyeAntimagie: true });
                    return;
                }
                const sansMalusContact = !!(lanceur.atouts && lanceur.atouts.sortsSansMalusContact);
                // Un étalement ne critique pas (v260) : ni ses parts, ni ce qu'en dit l'écran.
                const critiqueCoup = critique && !attaqueFrappe.estEtalement;
                const compte = chaineDeDegats(cible, attaqueFrappe, { critique: critiqueCoup, distance: distanceHex(lanceur, cible), percee,
                                                                      sansMalusContact, engage: engageLanceur });
                if (compte.resiste) {
                    // Un seul élément : « Résiste au feu ». Plusieurs : les icônes
                    // de ceux qui butent, et la part retirée.
                    const texte = compte.resistes.length === 1 && compte.reductionElementaire === REDUCTION_SORT_RESISTE
                        ? (MESSAGES_RESISTANCE[compte.resiste] || "🛡️ Résiste")
                        : `${compte.resistes.map(e => (MESSAGES_RESISTANCE[e] || "").split(" ")[0]).join("")} Résiste −${String(Math.round(compte.reductionElementaire * 10) / 10).replace(".", ",")} %`;
                    etapes.push({ type: "message", cible: idCible, acteur: idLanceur, texte, couleur: "#b0bec5" });
                }

                // Le drain de l'absorption soigne AVANT que le reste ne frappe.
                if (compte.soinAbsorption > 0) {
                    cible.pv = Math.min(cible.pvMax, cible.pv + compte.soinAbsorption);
                    etapes.push({ type: "soin", cible: idCible, acteur: idLanceur, drain: true, absorption: true,
                                  montant: compte.soinAbsorption, pvApres: cible.pv });
                }

                // TÉNÈBRES : l'énergie d'abord, dite à part — un « -4 🌑 » sur le
                // pion — avant le surplus qui frappe la vie.
                if (compte.tenebres && compte.tenebres.surEnergie > 0) {
                    cible.fatigue = compte.tenebres.energieApres;
                    etapes.push({ type: "fatigue", cible: idCible, acteur: idLanceur,
                                  fatigueApres: cible.fatigue, tenebres: true,
                                  montant: compte.tenebres.surEnergie });
                }

                if (compte.versBouclier > 0 || compte.bouclierApres !== cible.bouclier) {
                    cible.bouclier = compte.bouclierApres;
                    // Brisé : la taille de référence s'efface avec lui, pour que le
                    // prochain bouclier posé reparte de la sienne et non de celle
                    // d'un bouclier qui n'existe plus.
                    if (cible.bouclier === 0) cible.bouclierMax = 0;
                }
                const pvAvantCoup = nombre(cible.pv);
                if (compte.versPv > 0) {
                    cible.pv = Math.max(0, cible.pv - compte.versPv);
                }
                if (partVampirisme > 0 && cible.camp !== lanceur.camp && !attaqueFrappe.isHeal) {
                    encaisseParVampirisme += nombre(compte.versBouclier) + Math.min(pvAvantCoup, nombre(compte.versPv));
                }

                // Une Ténèbres que l'énergie a bue en entier ne touche pas la vie :
                // pas de « -0 » sur le pion, l'étape d'énergie a tout dit.
                if (!compte.tenebres || compte.degats > 0) etapes.push({
                    type: "degats", cible: idCible, acteur: idLanceur,
                    montant: compte.degats,
                    surBouclier: compte.versBouclier,
                    bouclierBrise: !!compte.bouclierBrise,
                    bouclierApres: cible.bouclier,
                    pvApres: cible.pv,
                    critique: critiqueCoup,
                    // LA NATURE DU COUP : l'écran montre le coup reçu qui va avec
                    // (physique, magique, brut — animations_jeu.js) et la couleur
                    // de son chiffre (v260 : rouge, bleu, blanc pour la Distorsion
                    // mentale — pont_combat.js).
                    nature: natureDuCoup(attaqueFrappe),
                    // UN COUP ÉTALÉ ne retire rien tout de suite : ce qu'il
                    // rangera, critique compris, se dit à la place d'un « -0 ».
                    ...((compte.tics || []).length > 0 ? { etale: compte.tics.reduce((a, b) => a + nombre(b), 0) } : {}),
                    ...(compte.tenebres ? { tenebres: true } : {})
                });

                // LA NUÉE DE CHAUVES-SOURIS (Vampire, v349) : 33 % des dégâts subis
                // (PV et bouclier entamés) repartent vers l'attaquant, comme la part
                // d'un Contre — et avec elle.
                const pctRenvoi = Math.max(0, ...(cible.etats || []).map(e => nombre(e && e.renvoiPct)));
                const subis = nombre(compte.versBouclier) + Math.min(pvAvantCoup, nombre(compte.versPv));
                if (pctRenvoi > 0 && subis > 0 && !attaqueFrappe.renvoyeAntimagie) {
                    compte.renvoi = nombre(compte.renvoi) + Math.max(1, Math.round(subis * pctRenvoi / 100));
                }

                // LE CONTRE RENVOIE SA PART À L'ATTAQUANT : bouclier d'abord, vie
                // ensuite, comme n'importe quel coup — sans résistance, c'est la
                // force du coup reçu qui repart.
                if (nombre(compte.renvoi) > 0 && lanceur && !lanceur.aTerre && !enSursis(lanceur) && idCible !== idLanceur) {
                    const renvoi = nombre(compte.renvoi);
                    const bouclierAvant = nombre(lanceur.bouclier);
                    const part = encaisserBouclier(bouclierAvant, renvoi);   // (v395) brisé : le surplus / 2
                    const surBouclier = part.surBouclier;
                    lanceur.bouclier = part.bouclierApres;
                    if (lanceur.bouclier === 0) lanceur.bouclierMax = 0;
                    lanceur.pv = Math.max(0, nombre(lanceur.pv) - part.versPv);
                    etapes.push({ type: "degats", cible: idLanceur, acteur: idCible, montant: renvoi,
                                  surBouclier, bouclierApres: lanceur.bouclier, pvApres: lanceur.pv,
                                  renvoi: true });
                    etapes.push(...tomber(suivant, idLanceur, idCible));
                }

                // L'ÉTALEMENT : LES PARTS ATTENDENT. Rien n'a été retiré au-dessus
                // (compte.degats vaut zéro) ; tout est rangé dans l'état, une part
                // par fin de manche, autant de parts que de tours.
                if ((compte.tics || []).length > 0) {
                    empilerEtalement(cible, attaque.versEnergie ? ETAT_TENEBRES_ETALEES : "Étalement", compte.tics, idLanceur, false,
                                     natureDuCoup(attaqueFrappe), sourceEtalement, lancerEtale);
                    etapes.push({ type: "etats", cible: idCible, liste: cible.etats });
                }

                etapes.push(...tomber(suivant, idCible, idLanceur));
            };

            // LE REMPART (Protecteur, niveau 3) : la cible a un protecteur
            // debout à côté d'elle. L'attaque est divisée en deux attaques
            // indépendantes — moitié des dégâts chacune (le Protecteur prend la
            // moitié arrondie au-dessus), chacun avec ses défenses. v347 : le
            // Protecteur a ses propres jets d'esquive et de parade (des.rempart,
            // tirerDesCarte) ; sa moitié part même si la cible a esquivé la
            // sienne. (Un coup sans jets — une technique à coup sûr — le touche.)
            const protecteur = protecteurCoup;
            if (protecteur) {
                const brut = decimal(attaqueAvecBonus.valeurBrute);
                const partHoplite = Math.ceil(brut / 2);
                const jetP = (des.rempart && des.rempart.id === protecteur.id) ? des.rempart : null;
                etapes.push({ type: "message", cible: protecteur.id, acteur: idLanceur,
                              texte: "🛡️ Rempart", couleur: "#e8c46a" });
                if (!cibleEsquive) frapper(idCible, cible, { ...attaqueAvecBonus, valeurBrute: brut - partHoplite });
                if (jetP && jetP.esquive) etapes.push({ type: "esquive", cible: protecteur.id, acteur: idLanceur, parade: !!jetP.parade, rempart: true });
                else frapper(protecteur.id, protecteur, { ...attaqueAvecBonus, valeurBrute: partHoplite });
            } else {
                frapper(idCible, cible, attaqueAvecBonus);
            }

            // LA LUMIÈRE QUI AVEUGLE (Chasseur de mages) : la cible touchée,
            // avec son noir. (Pas la cible qui a esquivé sa moitié du Rempart.)
            if (!cibleEsquive && des.lumiereAveugle && des.noirLumiere && !aveuglesParLaLumiere.has(idCible)) {
                aveuglesParLaLumiere.add(idCible);
                const etapesNoir = [];
                Object.keys(des.noirLumiere).forEach(v => {
                    const x = combattant(suivant, v);
                    if (!x || x.aTerre) return;
                    // (Sa résistance à l'Aveuglement, v260, est déjà dans le jet.)
                    const cases = casesDuNoir(x, des.noirLumiere[v]);
                    const deja = (x.etats || []).find(e => e && e.nom === ETAT_AVEUGLE);
                    if (deja) {
                        deja.duree = Math.max(nombre(deja.duree), DUREE_AVEUGLE_LUMIERE);
                        deja.cases = cases;
                    } else {
                        x.etats = [...(x.etats || []), { nom: ETAT_AVEUGLE, duree: DUREE_AVEUGLE_LUMIERE,
                            ...(attaque.iconeAveugle ? { icone: attaque.iconeAveugle } : {}),
                            desc: DESC_AVEUGLE, cases }];
                    }
                    etapesNoir.push({ type: "etats", cible: v, pose: ETAT_AVEUGLE, liste: x.etats });
                });
                if (etapesNoir.length) {
                    etapes.push({ type: "message", cible: idCible, acteur: idLanceur,
                                  texte: des.maitriseLumiere > 0 ? "⚡ Ébloui par l'éclair !" : "☀️ Éblouis !", couleur: "#ffe082" });
                    etapes.push(...etapesNoir);
                }
            }
        });
    });

    // L'engagement posé par la carte, dit à chaque écran (une étape par cible).
    engagesParLaCarte.forEach(id => {
        const c = combattant(suivant, id);
        if (c) etapes.push({ type: "etats", cible: id, acteur: idLanceur, pose: ETAT_ENGAGE, liste: c.etats });
    });

    // --- LE SOIN DU VAMPIRISME -------------------------------------------
    //  70 % de ce que la carte a infligé, arrondi à l'inférieur, puis ce que
    //  le Vampire fait des soins qu'il reçoit (brûlé : -60 %). En sursis, rien.
    if (partVampirisme > 0 && encaisseParVampirisme > 0 && !lanceur.aTerre && !enSursis(lanceur)) {
        const brut = Math.floor(encaisseParVampirisme * partVampirisme / 100);
        const partSoins = 100 + nombre(lanceur.atouts && lanceur.atouts.soinsRecus) + regleDesEtats(lanceur, "soinsRecus");
        const soin = Math.max(0, Math.round(brut * (partSoins / 100)));
        if (soin > 0) {
            lanceur.pv = Math.min(nombre(lanceur.pvMax), nombre(lanceur.pv) + soin);
            etapes.push({ type: "soin", cible: idLanceur, acteur: idLanceur, drain: true, vampirisme: true,
                          montant: soin, pvApres: lanceur.pv });
        }
    }

    // --- LES ÉTATS ALTÉRÉS -----------------------------------------------
    //  Ils se posent sur les cibles qui n'ont pas esquivé, et seulement si leur
    //  jet est passé — jet tiré au lancement, comme tout le reste.
    //  (La brûlure retenait le type du coup qui l'avait allumée ; elle frappe
    //  désormais toujours en magique, voir REGLES_ETATS.)
    (action.alterations || []).forEach(alt => {
        if (tractionEnTete(alt)) return;      // déjà jouée, avant l'attaque
        const typeDegatsDeLEtat = null;
        (alt.cibles || []).forEach(idCible => {
            const cible = combattant(suivant, idCible);
            if (!cible || cible.aTerre) return;

            // PLUS D'IMMUNITÉ (v260) : une cible qui résiste à cet état en a
            // retiré 25 points à sa chance, dans le jet de tirerDesCarte. Le
            // dire, quand l'état ne prend pas, c'est `resiste`.

            const des = desDe(idCible);
            // L'Assaut mortel empoisonne même la cible qui a esquivé le coup.
            if (des.esquive && !alt.malgreEsquive) {
                if (alt.estTraction) direEsquiveHorsAttaque(idCible, des);
                return;
            }
            if (!des.etats || des.etats[alt.nom] !== true) {
                etapes.push({ type: "etatRate", cible: idCible, nom: alt.nom, ...(resisteA(cible, alt.nom) ? { resiste: true } : {}) });
                return;
            }

            // --- LA POUSSÉE : UN EFFET, PAS UN ÉTAT ------------------------
            //  Elle ne dure pas : elle déplace, et c'est fini. Le cerveau ne la
            //  jouait pas du tout — il posait un état « Poussée » de durée zéro
            //  qui ne poussait personne et s'effaçait tout seul à la manche
            //  suivante. Ici, la cible part vraiment.
            if (alt.nom === "Poussée") {
                const depart = { q: nombre(cible.q), r: nombre(cible.r) };
                const choc = {};
                const arrivee = destinationPoussee(lanceur, cible, nombre(alt.cases, 2),
                                                   (q, r) => caseLibre(suivant, carte, q, r, idCible), choc);
                if (arrivee) {
                    cible.q = arrivee.q;
                    cible.r = arrivee.r;
                    etapes.push({ type: "poussee", cible: idCible, acteur: idLanceur,
                                  de: depart, vers: arrivee });
                } else {
                    etapes.push({ type: "message", cible: idCible, acteur: idLanceur,
                                  texte: "Poussée bloquée" });
                }

                // L'IMPACT CINÉTIQUE (talent) : arrêtée par une unité, la cible
                // encaisse 10 % du coût en fatigue de la compétence, l'unité
                // percutée 6 % ; arrêtée par un obstacle, la cible 16 %. Des
                // dégâts PHYSIQUES : l'armure de chacun les réduit (arrondis à
                // l'inférieur avant l'armure, comme avant).
                if (choc.bloque && lanceur.atouts && lanceur.atouts.impactCinetique) {
                    const cout = Math.max(0, decimal(action.coutFatigue));
                    const frapperPhysique = (id, c, brut) => {
                        if (!c || c.aTerre || brut <= 0) return;
                        const reduction = Math.min(1, Math.max(0, defPhysiqueDe(c)) / 100);
                        // (v405) sur un bouclier : le coup entier, l'armure sur le seul surplus
                        const surLeBouclier = nombre(c.bouclier) > 0;
                        const montant = surLeBouclier ? Math.max(0, Math.round(brut)) : Math.max(0, Math.round(brut * (1 - reduction)));
                        if (montant <= 0) return;
                        const part = surLeBouclier ? encaisserBouclier(c.bouclier, montant, reduction)
                                                   : encaisserBouclier(c.bouclier, montant);   // (v395) brisé : le surplus / 2
                        const surBouclier = part.surBouclier;
                        c.bouclier = part.bouclierApres;
                        if (c.bouclier === 0) c.bouclierMax = 0;
                        c.pv = Math.max(0, nombre(c.pv) - part.versPv);
                        etapes.push({ type: "degats", cible: id, acteur: idLanceur, montant, surBouclier,
                                      bouclierApres: c.bouclier, pvApres: c.pv, nature: "physique" });
                        etapes.push(...tomber(suivant, id, idLanceur));
                    };
                    const idPercute = Object.keys(suivant.combattants || {}).find(id => {
                        const x = suivant.combattants[id];
                        return id !== idCible && x && !x.aTerre && x.q === choc.bloque.q && x.r === choc.bloque.r;
                    });
                    const pourCible = Math.floor(cout * (idPercute ? IMPACT_CIBLE_PCT : IMPACT_OBSTACLE_PCT) / 100);
                    const pourPercute = idPercute ? Math.floor(cout * IMPACT_PERCUTE_PCT / 100) : 0;
                    if (pourCible > 0 || pourPercute > 0) etapes.push({ type: "message", cible: idCible, acteur: idLanceur,
                                                                        texte: "💥 Impact !", couleur: "#ffb74d" });
                    frapperPhysique(idCible, cible, pourCible);
                    if (idPercute) frapperPhysique(idPercute, suivant.combattants[idPercute], pourPercute);
                }

                // La bousculade : elle se joue même quand un mur a arrêté la
                // poussée — être projeté contre une paroi fatigue autant.
                if (des.bouscule) {
                    const perte = Math.ceil(nombre(cible.fatigueMax) * (FATIGUE_BOUSCULADE_POUSSEE / 100));
                    const apres = Math.max(0, nombre(cible.fatigue) - perte);
                    if (apres !== nombre(cible.fatigue)) {
                        cible.fatigue = apres;
                        etapes.push({ type: "fatigue", cible: idCible, fatigueApres: apres,
                                      tic: "Bousculade" });
                    }
                }
                return;
            }

            // --- LA TRACTION : SYMÉTRIQUE DE LA POUSSÉE --------------------
            //  Même principe, sens inverse : elle tire la cible vers le
            //  lanceur au lieu de la repousser. Un effet, pas un état — elle
            //  ne pose plus, elle non plus, de fantôme de durée zéro.
            if (alt.nom === "Traction") {
                tirer(alt, idCible, cible);
                return;
            }

            // --- LA PEUR : IL LUI FAUT DES DÉS, ELLE SE JOUE UN CRAN PLUS LOIN
            //  Fuir, c'est choisir une direction à chaque case parcourue — un
            //  jet par pas, avec autant de pas que la fuite en compte. Ce
            //  noyau n'a plus de dé en main ici : tirerDesCarte a déjà fini de
            //  tirer avant qu'on y arrive, et le sien est à sens unique. Le
            //  cerveau la résout juste après coup (resoudrePeur,
            //  mouvement_pur.js), avec ses propres dés — exactement comme il
            //  le fait déjà pour les attaques d'opportunité d'une marche
            //  normale. On ne pose rien ici : ni fantôme, ni double emploi.
            if (alt.nom === "Peur") return;

            // Les états ordinaires, eux, se posent comme prévu — mais leur
            // durée est nulle. Le noyau ne sait pas encore les jouer — ils
            // restaient jusqu'ici accrochés à la fiche comme un état de durée
            // zéro, avec une pastille de couleur sur le pion pour rien. On ne
            // pose plus ce fantôme.
            if (nombre(alt.duree !== undefined ? alt.duree : alt.tours, 1) <= 0) {
                etapes.push({ type: "message", cible: idCible, acteur: idLanceur,
                              texte: alt.nom });
                return;
            }

            // Un même état ne s'empile pas : il se renouvelle, en gardant la
            // plus longue des deux durées. Sans cette règle, deux brûlures
            // successives donnaient deux compteurs distincts sur la même fiche.
            // DEUX VOCABULAIRES DANS LE MÊME TABLEAU, ET ÇA SE VOYAIT À L'ÉCRAN.
            //
            // Tout le jeu — les fiches, la Forge, le panneau, la piste — dit
            // `duree`. Ce noyau disait `tours`, et lisait `alt.tours` sur une
            // altération qui porte `duree` : chaque état posé par le cerveau
            // durait donc UN tour au lieu de sa vraie durée. Et comme il ne
            // gardait que le nom, l'icône et la description disparaissaient :
            // la piste d'initiative affichait une image cassée
            // (GET .../undefined 404) sous le portrait du héros.
            //
            // Un seul vocabulaire, celui du jeu, et l'état emporte de quoi être
            // montré.
            // (v359) La Lumière protectrice du Prêtre annule le premier état néfaste.
            if (gardeAnnule(cible, alt.nom, etapes)) return;
            const existant = cible.etats.find(e => e && e.nom === alt.nom);
            let duree = nombre(alt.duree !== undefined ? alt.duree : alt.tours, 1);
            // QUI A POSÉ un état qui ronge en fin de manche (poison, brûlure) :
            // le KO qu'il fera au tic revient à son auteur (combat_etat.js).
            // (Le Saignement aussi : son auteur compte pour le Profanateur, dont
            // les dégâts sur la durée sont plus forts, et pour ses zombies.)
            const ronge = alt.nom === "Empoisonnement" || alt.nom === "Brûlé" || alt.nom === ETAT_SAIGNEMENT;
            // LE MAÎTRE DES POISONS (Assassin, niveau 3) : son poison mord à
            // chaque fin de manche, 2 manches durant (POISON_MAITRE).
            const maitre = alt.nom === "Empoisonnement" && !!(lanceur && lanceur.atouts && lanceur.atouts.maitrePoisons);
            if (maitre) duree = Math.max(duree, POISON_MAITRE.manches);
            // IMMUNISÉ (talent) : un état néfaste subi dure un tour de moins ;
            // un état d'un seul tour ne prend plus.
            const raccourci = nombre(cible.atouts && cible.atouts.etatsRaccourcis);
            if (raccourci > 0 && estEtatNefaste({ nom: alt.nom, bonusEquip: alt.bonusEquip })) {
                duree -= raccourci;
                if (duree <= 0) {
                    etapes.push({ type: "etatRate", cible: idCible, nom: alt.nom, immunise: true, raison: "Immunisé" });
                    return;
                }
            }
            if (existant) {
                existant.duree = Math.max(nombre(existant.duree), duree);
                // (v431) un second Contre (ou Absorption) ne s'ajoute pas : sa part remplace l'autre
                if (alt.valeurAbs !== undefined) existant.valeurAbs = alt.valeurAbs;
                if (alt.valeurContre !== undefined) existant.valeurContre = alt.valeurContre;
                if (ronge) existant.idSource = idLanceur;
                if (maitre) { existant.maitre = true; existant.desc = DESC_POISON_MAITRE; }
                // Une brûlure ravivée par une autre carte reprend le type de
                // CELLE-CI : c'est la dernière flamme posée qui brûle.
                if (typeDegatsDeLEtat) existant.typeDegats = typeDegatsDeLEtat;
                // Même principe pour la Provocation : provoqué une seconde fois,
                // c'est le dernier qui a crié qu'on doit aller frapper.
                if (alt.idProvocateur) existant.idProvocateur = alt.idProvocateur;
                // Aveuglé de nouveau : le nouveau coup choisit un nouveau noir,
                // autour de là où il se tient à présent.
                if (alt.nom === ETAT_AVEUGLE && Array.isArray(des.aveugle)) existant.cases = casesDuNoir(cible, des.aveugle);
            } else {
                cible.etats = [...cible.etats, {
                    nom: alt.nom,
                    duree,
                    ...(alt.icone ? { icone: alt.icone } : {}),
                    ...(alt.desc ? { desc: alt.desc } : {}),
                    ...(alt.valeurAbs !== undefined ? { valeurAbs: alt.valeurAbs } : {}),
                    ...(alt.valeurContre !== undefined ? { valeurContre: alt.valeurContre } : {}),
                    ...(alt.bonusEquip ? { bonusEquip: alt.bonusEquip } : {}),
                    ...(alt.nom === ETAT_AVEUGLE && Array.isArray(des.aveugle) ? { cases: casesDuNoir(cible, des.aveugle) } : {}),
                    // QUI A PROVOQUÉ. Sans ce nom, la Provocation ne provoque
                    // rien : l'IA (ia_pure.js) cherche l'état, lit
                    // `idProvocateur` pour se retourner vers celui qui l'a
                    // défiée, ne trouve rien, et choisit sa cible comme si de
                    // rien n'était. L'extraction le posait, ce tri le jetait —
                    // l'effet phare du tank était décoratif sous ce régime.
                    ...(alt.idProvocateur ? { idProvocateur: alt.idProvocateur } : {}),
                    ...(ronge ? { idSource: idLanceur } : {}),
                    ...(maitre ? { maitre: true, desc: DESC_POISON_MAITRE } : {}),
                    // (La brûlure retenait ici le type du coup qui l'avait
                    // allumée ; elle frappe désormais toujours en magique.)
                    ...(typeDegatsDeLEtat ? { typeDegats: typeDegatsDeLEtat } : {})
                }];
            }
            // Qui l'a posé (`acteur`) : l'écran en tire le sens d'un geste —
            // les chaînes tirent à l'opposé, le défi part de lui (v242).
            etapes.push({ type: "etats", cible: idCible, pose: alt.nom, liste: cible.etats, acteur: idLanceur });
        });
    });

    // --- LA PURIFICATION --------------------------------------------------
    //  Elle enlève UN état néfaste de sa cible (ou autant que la carte en
    //  annonce), tiré au hasard parmi ceux qu'elle porte. Elle vidait autrefois
    //  toute la liste — bénédictions, Absorption et Contre compris : purifier
    //  un allié lui retirait ses propres protections. Le dé est déjà tiré
    //  (tirerDesCarte) ; on ne fait que l'appliquer.
    (action.attaques || []).forEach(attaque => {
        if (!(attaque.purifChance > 0)) return;
        (attaque.cibles || []).forEach(idCible => {
            const cible = combattant(suivant, idCible);
            const jet = desDe(idCible);
            if (!cible || !jet.purifie) return;
            // (v359) PURIFICATION PAR LA LUMIÈRE (Prêtre de la lumière) : l'allié
            // purifié — pas lui-même — garde une Lumière protectrice.
            if (lanceur.atouts && lanceur.atouts.gardePurification && idCible !== idLanceur && !cible.aTerre
                && (cible.camp || "Allié") === (lanceur.camp || "Allié")
                && !(cible.etats || []).some(e => e && e.nom === ETAT_GARDE_LUMIERE)) {
                cible.etats = [...(cible.etats || []), { nom: ETAT_GARDE_LUMIERE, duree: 999, desc: DESC_GARDE_LUMIERE }];
                etapes.push({ type: "etats", cible: idCible, pose: ETAT_GARDE_LUMIERE, liste: cible.etats });
            }
            const retires = [];
            let restant = Math.max(1, Math.round(nombre(attaque.purifNombre, 1)));
            let tirage = nombre(jet.purifJet, 1);
            while (restant > 0) {
                const nefastes = cible.etats.filter(estEtatNefaste);
                if (!nefastes.length) break;
                const vise = nefastes[(Math.max(1, tirage) - 1) % nefastes.length];
                cible.etats = cible.etats.filter(e => e !== vise);
                retires.push(vise.nom);
                restant--;
                tirage += 37;   // un pas fixe : le second retrait vise un autre état
            }
            if (!retires.length) return;
            etapes.push({ type: "etats", cible: idCible, purifie: true, retires, liste: cible.etats });
        });
    });

    // --- LES SUITES DE L'ÉQUIPEMENT ---------------------------------------
    //  Ce que l'arme ou la bague laisse DERRIÈRE la carte : l'élan
    //  d'initiative gagné en frappant, la bénédiction posée sur qui vient
    //  d'être soigné, le pas de retraite offert après un coup porté. Les jets
    //  (tirerDesCarte) ont déjà tranché qui en profite ; on ne fait que poser
    //  les états qui en résultent, exactement comme n'importe quelle
    //  altération de carte — même règle de renouvellement (la plus longue des
    //  deux durées, jamais de cumul).
    const ICONE_SUITE_EQUIPEMENT =
        globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png");
    const poserSuiteEquipement = (idCible, nom, duree, bonusEquip, desc, plus) => {
        const cible = combattant(suivant, idCible);
        if (!cible || cible.aTerre) return;
        const existant = cible.etats.find(e => e && e.nom === nom);
        if (existant) {
            existant.duree = Math.max(nombre(existant.duree), duree);
            existant.bonusEquip = bonusEquip;
        } else {
            cible.etats = [...cible.etats,
                           { nom, duree, bonusEquip, icone: ICONE_SUITE_EQUIPEMENT, desc }];
        }
        etapes.push({ type: "etats", cible: idCible, pose: nom, liste: cible.etats, ...(plus || {}) });
    };

    (jets.equipLanceur || []).forEach(buff => {
        poserSuiteEquipement(idLanceur, "Élan", buff.tours || 2,
            { initiative: buff.initiative || 0 },
            `+${buff.initiative || 0} d'initiative sur les prochaines cartes.`);
    });

    if ((jets.equipBenedictions || []).length > 0) {
        // La bénédiction vise qui vient d'être soigné par CETTE carte — jamais
        // le lanceur d'office, sauf s'il se soigne lui-même.
        const soignes = [...new Set((action.attaques || [])
            .filter(a => a.isHeal).flatMap(a => a.cibles || []))];
        jets.equipBenedictions.forEach(beni => {
            const bonus = {};
            if (beni.resPhys) bonus.resPhys = beni.resPhys;
            if (beni.resMag) bonus.resMag = beni.resMag;
            if (beni.degatsPct) bonus.degatsPct = beni.degatsPct;
            if (beni.initiative) bonus.initiative = beni.initiative;   // (v492) la hâte, sur le personnage soigné
            const detail = [beni.resPhys ? `+${beni.resPhys}% résistance physique` : null,
                            beni.resMag ? `+${beni.resMag}% résistance magique` : null,
                            beni.degatsPct ? `+${beni.degatsPct}% de dégâts` : null,
                            beni.initiative ? `+${beni.initiative} d'initiative` : null]
                .filter(Boolean).join(", ");
            // Laquelle (l'écran a un geste pour chacune) : offensive, physique, magique.
            const benediction = beni.degatsPct ? "offensive" : beni.resPhys ? "physique" : beni.resMag ? "magique" : "";
            soignes.forEach(id => poserSuiteEquipement(id, beni.initiative && !benediction ? "Hâte" : "Béni", beni.tours || 1, bonus, detail, benediction ? { benediction } : undefined));
        });
    }

    if (nombre(jets.equipPasOfferts) > 0) {
        poserSuiteEquipement(idLanceur, "Repli", 1, { hexApresAttaque: nombre(jets.equipPasOfferts) },
            `${nombre(jets.equipPasOfferts)} case(s) de déplacement gratuite(s) après avoir frappé.`);
    }

    // --- L'ÉLAN PARTAGÉ (talent) --------------------------------------------
    //  Il a soigné un allié : les alliés à SON contact reprennent 8 de fatigue,
    //  une fois pour la carte.
    const elan = nombre(lanceur.atouts && lanceur.atouts.elanPartage);
    if (elan > 0 && etapes.some(e => e.type === "soin" && e.acteur === idLanceur && !e.drain && e.cible !== idLanceur
                                     && (combattant(suivant, e.cible) || {}).camp === lanceur.camp)) {
        Object.keys(suivant.combattants || {}).sort().forEach(id => {
            const a = suivant.combattants[id];
            if (id === idLanceur || !a || a.aTerre || a.estIllusion || a.camp !== lanceur.camp) return;
            if (a.q === null || a.q === undefined || distanceHex(lanceur, a) !== 1) return;
            const apres = Math.min(nombre(a.fatigueMax), nombre(a.fatigue) + elan);
            if (apres === nombre(a.fatigue)) return;
            a.fatigue = apres;
            etapes.push({ type: "fatigue", cible: id, fatigueApres: apres, tic: "Élan partagé" });
        });
    }

    // (v355) L'ORACLE : ses attaques arcaniques ralentissent l'ennemi touché.
    if (lanceur.atouts && lanceur.atouts.arcaneRalentit) etapes.push(...ralentirParLArcane(suivant, lanceur, action, touchees));

    // (v362) LA MAGIE DU SANG DU MAUDIT : la carte qui la porte lui coûte 10 %
    // de sa fatigue en PV, arrondi au-dessus — jamais sous 1 PV.
    if (lanceur.atouts && lanceur.atouts.magieDuSang && (action.attaques || []).some(a => a && a.magieDuSang) && !enSursis(lanceur)) {
        const prix = Math.ceil(nombre(action.coutFatigue) * PART_PRIX_SANG / 100);
        const avant = nombre(lanceur.pv);
        lanceur.pv = Math.max(1, avant - prix);
        if (avant > lanceur.pv) etapes.push({ type: "degats", cible: idLanceur, acteur: idLanceur, montant: avant - lanceur.pv, surBouclier: 0,
                                              bouclierApres: nombre(lanceur.bouclier), pvApres: lanceur.pv, nature: "brut", sang: true });
    }

    // --- LA FATIGUE DU LANCEUR -------------------------------------------
    if (action.coutFatigue !== undefined) {
        // L'Inertie martiale : une charge en ligne droite allège la mêlée.
        const inertie = Math.min(nombre(action.coutFatigue), reductionInertie(etat, idLanceur, action));
        if (inertie > 0) etapes.push({ type: "message", cible: idLanceur, acteur: idLanceur,
                                       texte: `⚡ Inertie martiale −${inertie}`, couleur: "#e8c46a" });
        const avantCout = nombre(lanceur.fatigue);
        lanceur.fatigue = Math.max(0, Math.min(lanceur.fatigueMax,
                                               lanceur.fatigue - (nombre(action.coutFatigue) - inertie)));
        // `depense` : ce que la carte a coûté (l'écran le montre, Nico :
        // « dépense d'énergie d'une compétence : tu peux intégrer »).
        etapes.push({ type: "fatigue", cible: idLanceur, fatigueApres: lanceur.fatigue,
                      ...(avantCout > lanceur.fatigue ? { depense: avantCout - lanceur.fatigue } : {}) });
    }

    // Qui la carte a vraiment frappé (ni esquivé, ni épargné) : l'écran y met
    // le coup reçu — le recul, le sang, la chair (animations_jeu.js).
    if (offensive) {
        etapeCarte.touches = [...touchees].filter(id => (action.attaques || []).some(a =>
            a && !a.isHeal && !a.isShield && (a.cibles || []).includes(id)));
    }

    return { etat: suivant, etapes, touchees: [...touchees] };
}

// =========================================================================
//  5. LE PAS COMPLET
// =========================================================================
//  Ce que le cerveau appellera : une action entre, un état et une entrée de
//  journal sortent, avec le numéro de version et la graine suivante. C'est
//  l'unité qui partira dans UN SEUL writeBatch — l'état et son journal, tout ou
//  rien, donc jamais l'un sans l'autre.

export function jouer(etat, action) {
    const des = creerDes(etat.graine);

    // Les dés se tirent ICI quand l'action n'en porte pas encore — c'est le cas
    // d'une intention qui arrive d'un joueur, qui dit ce qu'il veut faire et non
    // ce qui en résulte. Une action déjà tirée (rejeu, banc) garde les siens.
    let enrichie = action;
    if (action.type === "carte" && !action.jets) {
        const critique = action.critique !== undefined
            ? action.critique : tirerCritique(etat, action.idLanceur, des);
        enrichie = { ...action, critique,
                     jets: tirerDesCarte(etat, action, action.idLanceur, critique, des) };
    }

    let resultat;
    switch (enrichie.type) {
        case "carte": resultat = resoudreCarte(etat, enrichie); break;
        default:      resultat = { etat: clonerEtat(etat), etapes: [] };
    }

    const suivant = resultat.etat;
    suivant.version = nombre(etat.version) + 1;

    // LA GRAINE AVANCE À CHAQUE PAS, MÊME QUAND AUCUN DÉ N'A ÉTÉ TIRÉ. Une
    // action qui apporte déjà ses jets (un rejeu, un banc) n'en consomme aucun :
    // sans ce cran forcé, deux pas de suite repartiraient du même hasard, et le
    // pas d'après tirerait exactement les mêmes dés que celui d'avant. C'est le
    // genre de coïncidence qui ne se voit qu'au bout de trois heures de jeu.
    des.fraction();
    suivant.graine = des.graine();

    return {
        etat: suivant,
        entree: {
            v: suivant.version,
            cause: action.id || null,
            acteur: action.idLanceur || null,
            manche: suivant.manche,
            graine: suivant.graine,
            etapes: resultat.etapes
        }
    };
}

// Le pont vers le reste du jeu, comme pour le noyau d'état : le moteur ne
// dépend de rien, c'est le jeu qui vient le chercher.
if (typeof window !== "undefined") {
    window.moteurPur = {
        jouer, resoudreCarte, chaineDeDegats, tirerDesCarte, tirerCritique,
        esquiveDe, paradeDe, defPhysiqueDe, defMagiqueDe, critiqueDe, distanceHex,
        casesDansLeNoir, estDansLeNoir, ETAT_AVEUGLE,
        // La triche des créatures, réglée depuis le tableau des monstres (v252).
        bonusMonstreDe, appliquerBonusMonstre, reglerBonusMonstres, bonusMonstresActuels, BONUS_MONSTRE_DEFAUT,
        // (v406) Ses soins : une valeur fixe (et le % du leader).
        bonusSoinMonstreDe, appliquerSoinMonstre, reglerSoinsMonstres, soinsMonstresActuels,
        // Le leader (v262), réglé depuis le même tableau.
        reglerLeader, leaderActuel, LEADER_DEFAUT, chanceEtatDe,
        // La réserve maintenue (v347), lue par l'écran de préparation.
        RESERVES_TECHNIQUES, reserveMaintenueDe, coutLancementReserve,
        // (v431) Contre et Absorption : 25 %, puis 40 % au 2e cran (la Forge, l'extraction).
        PARTS_CONTRE_ABSORPTION, partContreAbsorption
    };
}
