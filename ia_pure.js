// =========================================================================
//  L'IA DES CRÉATURES, EN FONCTION PURE
// =========================================================================
//
//  Faire jouer un monstre, c'est répondre à deux questions : QUI viser, et OÙ
//  se mettre. Rien de plus. Le reste — se déplacer, lancer la carte, encaisser —
//  est du ressort du moteur, qui est déjà pur.
//
//  Dans l'ancien code, ces deux réponses se prenaient en lisant PERSOS_PARTIE,
//  TOKENS_VTT_DATA, ZONES_PERSISTANTES et PLATEAU_VTT — quatre variables
//  globales, chacune pouvant être en retard d'une notification. Deux postes qui
//  faisaient jouer la même créature au même instant n'avaient donc PAS le même
//  plateau sous les yeux, et prenaient deux décisions différentes : c'est
//  exactement ce qu'on a vu dans la trace, une créature partie de deux cases
//  distinctes vers deux cibles distinctes.
//
//  Ici, la décision ne dépend que de l'état qu'on lui passe et de la graine.
//  Même état, même graine, même décision — sur les trois appareils.
//
//  LE HASARD FAIT PARTIE DE LA RÈGLE. Sans lui, une même personnalité dans une
//  même situation rejouerait éternellement le même coup, et les combats
//  deviendraient mécaniques. Il vient donc des dés à graine, comme tout le
//  reste : imprévisible pour le joueur, reproductible pour le banc.
// =========================================================================

import { combattant, fuyardActif } from './combat_etat.js';
import { aLEtat, ligneDeVue, estDansLeNoir } from './moteur_pur.js';
import { distance, voisinsDe, occupantVivant, coutDuPas, cheminsDeRepli, ennemisAuContact } from './mouvement_pur.js';

const nombre = (v, defaut = 0) => {
    const n = parseInt(v);
    return Number.isFinite(n) ? n : defaut;
};

// =========================================================================
//  1. LES CARACTÈRES
// =========================================================================
//  Cinq façons d'aborder un combat, et cinq seulement. Chaque trait est un
//  poids entre 0 et 1 qui multiplie une considération : la peur des zones, le
//  goût du sang, l'envie de garder ses distances. C'est ce qui fait qu'un
//  archer prudent et une brute ne jouent pas le même tour depuis la même case.

export const PERSONNALITES = {
    // Fonce, encaisse, ignore le danger du terrain.
    brutal:       { peurZones: 0.0, eviteAO: 0.0, cibleFaible: 0.3, tientDistance: 0.0, contourne: 0.2 },
    // Cherche la mise à mort : va au plus bas en points de vie, quoi qu'il en coûte.
    sanguinaire:  { peurZones: 0.2, eviteAO: 0.1, cibleFaible: 1.0, tientDistance: 0.0, contourne: 0.3 },
    // Reste à distance, évite les zones et les attaques d'opportunité.
    prudent:      { peurZones: 1.0, eviteAO: 0.9, cibleFaible: 0.4, tientDistance: 0.9, contourne: 0.7 },
    // Contourne, se place bien, ne s'agglutine pas avec ses congénères.
    tacticien:    { peurZones: 0.8, eviteAO: 0.6, cibleFaible: 0.6, tientDistance: 0.5, contourne: 1.0 },
    // Frappe le maillon faible mais ne se met pas en danger pour autant.
    opportuniste: { peurZones: 0.6, eviteAO: 0.8, cibleFaible: 0.9, tientDistance: 0.4, contourne: 0.6 }
};

export const traitsDe = (c) => PERSONNALITES[c && c.personnalite] || PERSONNALITES.brutal;

// Le prix plancher d'une attaque d'opportunité, quel que soit le caractère.
// À zéro, une brute s'en prenait une pour gagner un point de hasard.
export const EVITE_AO_MINIMUM = 0.6;

// La part d'imprévu, tirée des dés de l'état : centrée sur zéro, d'amplitude
// choisie. C'est elle qui empêche deux tours identiques de se ressembler.
const bruit = (des, ampleur) => (des.fraction() - 0.5) * 2 * ampleur;

// =========================================================================
//  2. LIRE LE TERRAIN
// =========================================================================

// Ce qu'une case coûte en risque, à cause des zones qui y traînent. Les dégâts
// donnent la mesure ; une zone qui ne pose qu'un état reste franchement
// repoussante, même sans faire mal.
export function dangerDeLaCase(etat, q, r) {
    let pire = 0;
    Object.values(etat.zones || {}).forEach(zone => {
        if (!zone || !Array.isArray(zone.hexes)) return;
        if (!zone.hexes.some(h => h.q === q && h.r === r)) return;
        const degats = zone.degats ? (parseFloat(zone.degats.valeurBrute) || 0) : 0;
        pire = Math.max(pire, degats > 0 ? Math.min(1, degats / 8) : 0.6);
    });
    return pire;
}

// Combien d'adversaires au corps-à-corps depuis cette case : autant d'attaques
// d'opportunité en partant, autant de menaces en restant.
export function ennemisAuContactDepuis(etat, q, r, camp) {
    let n = 0;
    for (const id in etat.combattants) {
        const c = etat.combattants[id];
        if (c.camp === camp || c.aTerre) continue;
        if (c.q === null || c.q === undefined) continue;
        if (distance({ q, r }, c) <= 1) n++;
    }
    return n;
}

// Combien de congénères déjà collés à cette case : sert à les empêcher de
// s'agglutiner tous au même endroit.
export function alliesAdjacents(etat, q, r, camp, sauf) {
    let n = 0;
    for (const id in etat.combattants) {
        const c = etat.combattants[id];
        if (id === sauf || c.camp !== camp || c.aTerre) continue;
        if (c.q === null || c.q === undefined) continue;
        if (distance({ q, r }, c) <= 1) n++;
    }
    return n;
}

// L'adversaire debout le plus proche, leurres exclus : c'est vers lui qu'une
// créature marche quand sa carte ne peut atteindre personne ce tour-ci.
export function ennemiLePlusProche(etat, id) {
    const moi = combattant(etat, id);
    if (!moi || moi.q === null) return null;
    let proche = null, meilleure = Infinity;
    for (const autre in etat.combattants) {
        const c = etat.combattants[autre];
        if (c.camp === moi.camp || c.estIllusion || c.aTerre) continue;
        if (c.q === null || c.q === undefined) continue;
        const d = distance(moi, c);
        if (d < meilleure) { meilleure = d; proche = c; }
    }
    return proche;
}

// UN ENNEMI EST-IL ENCORE JOIGNABLE À PIED ? Un parcours en largeur sur les
// cases praticables (murs de terre compris comme obstacles), borné : sert à
// savoir si un mur du Géomancien l'enferme — auquel cas elle le frappe.
export function ennemiAtteignable(etat, id, plateau, borne = 600) {
    const moi = combattant(etat, id);
    if (!moi || moi.q === null || moi.q === undefined) return false;
    const carte = plateau || PLAINE;
    const ennemis = Object.values(etat.combattants || {})
        .filter(c => c && c.camp !== moi.camp && !c.aTerre && !c.estIllusion && c.q !== null && c.q !== undefined);
    if (ennemis.length === 0) return true;
    const touche = (h) => ennemis.some(e => distance(h, e) <= 1);
    const cle = (h) => `${h.q},${h.r}`;
    const vus = new Set([cle(moi)]);
    let front = [{ q: moi.q, r: moi.r }];
    let n = 0;
    while (front.length > 0 && n < borne) {
        const suivant = [];
        for (const h of front) {
            if (touche(h)) return true;
            n++;
            for (const v of voisinsDe(h)) {
                if (vus.has(cle(v))) continue;
                vus.add(cle(v));
                const dessus = carte.etatCase(v.q, v.r) || {};
                if (dessus.bloquee || dessus.supprimee) continue;
                if (occupantVivant(etat, v.q, v.r, id)) continue;
                suivant.push(v);
            }
        }
        front = suivant;
    }
    // Borne atteinte sans conclure : on la croit libre (elle ne frappera pas
    // un mur pour rien).
    return front.length > 0;
}

// À COMBIEN DE PAS, À PIED, DU CONTACT D'UN ENNEMI ? Pour chaque case, le
// nombre de pas qui la sépare de la plus proche case libre collée à un
// adversaire debout — en contournant murs, cases supprimées et vivants. Un
// parcours en largeur parti de TOUTES ces cases à la fois, borné.
//
// C'est ce qui manquait au zombie : il visait l'ennemi le plus proche À VOL
// D'OISEAU, et si celui-là était entouré, il ne trouvait aucune case « plus
// près » et restait planté — alors qu'un autre ennemi, à la même distance,
// l'attendait à un pas (journal réel, manche 4 : « zombie : hors de portée »
// sans un seul pas).
export function pasJusquAuContact(etat, id, plateau, borne = 2500) {
    const moi = combattant(etat, id);
    const carte = plateau || PLAINE;
    const cle = (h) => `${h.q},${h.r}`;
    const dist = new Map();
    if (!moi || moi.q === null || moi.q === undefined) return dist;
    const libre = (h) => {
        const dessus = carte.etatCase(h.q, h.r) || {};
        if (dessus.bloquee || dessus.supprimee) return false;
        return !occupantVivant(etat, h.q, h.r, id);
    };
    let front = [];
    for (const autre in etat.combattants) {
        const e = etat.combattants[autre];
        if (!e || e.camp === moi.camp || e.aTerre || e.estIllusion) continue;
        if (e.q === null || e.q === undefined) continue;
        for (const v of voisinsDe(e)) {
            const k = cle(v);
            if (dist.has(k) || !libre(v)) continue;
            dist.set(k, 0);
            front.push(v);
        }
    }
    let n = 0;
    while (front.length > 0 && n < borne) {
        const suivant = [];
        for (const h of front) {
            n++;
            const d = dist.get(cle(h)) + 1;
            for (const v of voisinsDe(h)) {
                const k = cle(v);
                if (dist.has(k) || !libre(v)) continue;
                dist.set(k, d);
                suivant.push(v);
            }
        }
        front = suivant;
    }
    return dist;
}

// LE DÉTOUR QUE LES MURS DE TERRE IMPOSENT (Géomancien). Nico : « si
// contourner les murs est trop long, les ennemis préfèrent péter les murs —
// un contournement de 6 cases, c'est ok ; plus, ils pètent les murs. » Le
// détour, c'est le chemin à pied jusqu'au contact d'un ennemi MOINS ce même
// chemin si les murs n'étaient pas là. Rendu null sans mur, ou sans ennemi
// joignable même murs ôtés ; `sansMurs` est la carte des distances murs ôtés
// (elle dit vers quel mur marcher, et lequel frapper).
export const DETOUR_MAX_MURS = 6;
export function detourDesMurs(etat, id, plateau) {
    const moi = combattant(etat, id);
    if (!moi || moi.q === null || moi.q === undefined) return null;
    if (Object.keys((etat && etat.murs) || {}).length === 0) return null;
    const carte = plateau || PLAINE;
    const sansLesMurs = { etatCase: (q, r) => {
        const e = carte.etatCase(q, r) || {};
        return e.murTerre ? { ...e, bloquee: false } : e;
    } };
    const ici = `${moi.q},${moi.r}`;
    const sansMurs = pasJusquAuContact(etat, id, sansLesMurs);
    if (!sansMurs.has(ici)) return null;
    const avec = pasJusquAuContact(etat, id, carte).get(ici);
    const avecMurs = avec === undefined ? Infinity : avec;
    return { avecMurs, sansMurs: sansMurs.get(ici), detour: avecMurs - sansMurs.get(ici), carteSansMurs: sansMurs };
}

// =========================================================================
//  3. OÙ PEUT-ELLE ALLER ?
// =========================================================================
//  Un parcours en largeur borné : quatre à six pas selon le palier, murs et vivants
//  exclus. Chaque case atteignable arrive avec le chemin pour y aller, parce
//  que c'est le chemin qui coûte, pas la destination.
//
//  La case de DÉPART en fait partie, avec un chemin vide : « ne pas bouger »
//  est une décision comme une autre, et souvent la bonne.

const PLAINE = { etatCase: () => ({ bloquee: false, supprimee: false, difficile: false }) };
// LE DÉPLACEMENT D'UNE CRÉATURE SELON SON PALIER (Nico : « change les
// déplacements pour les monstres : petits 6, normal 5, élite 4, boss 4 »).
// Elles marchaient toutes trois cases au plus. Un palier inconnu (une créature
// d'avant les paliers) marche comme une normale. Le même barème guide le choix
// de carte en préparation (monstres_ia.js, pasMaxMonstre).
//
// RÉGLABLE À LA VOLÉE (Nico, v252 : « mets aussi leur nombre de déplacements,
// qu'on puisse le modifier ») : le tableau des monstres (monstres.js) le règle
// ici, sur chaque poste. Zéro est permis — une créature qui ne bouge plus.
export const PAS_PAR_PALIER_DEFAUT = Object.freeze({ "Petit": 6, "Normal": 5, "Élite": 4, "Boss": 4 });
export const PAS_PAR_PALIER = { ...PAS_PAR_PALIER_DEFAUT, "Elite": PAS_PAR_PALIER_DEFAUT["Élite"] };
export const PAS_MAX_CREATURE = 5;
export const pasMaxDe = (c) => {
    const n = c ? PAS_PAR_PALIER[c.palier] : undefined;
    return n !== undefined ? n : PAS_MAX_CREATURE;
};
export function reglerPasMonstres(table) {
    Object.keys(PAS_PAR_PALIER_DEFAUT).forEach(palier => {
        const brut = table ? table[palier] : undefined;
        const v = brut === undefined || brut === null || brut === "" ? NaN : Number(brut);
        PAS_PAR_PALIER[palier] = Number.isFinite(v) && v >= 0 ? Math.round(v) : PAS_PAR_PALIER_DEFAUT[palier];
    });
    PAS_PAR_PALIER["Elite"] = PAS_PAR_PALIER["Élite"];
    return { ...PAS_PAR_PALIER };
}

// LES ATTAQUES D'OPPORTUNITÉ QU'UN CHEMIN DÉCLENCHE, comptées EXACTEMENT comme
// le moteur les déclenche (resoudreMouvement, mouvement_pur.js) : à chaque pas,
// chaque ennemi qui était au contact et ne l'est plus frappe. L'IA comparait
// seulement le nombre d'ennemis au contact au départ et à l'arrivée : elle ne
// voyait ni le héros qu'on longe en chemin puis qu'on quitte, ni l'adversaire
// qu'on lâche pour en coller un autre (un contre un, « rien ne change »). Les
// créatures déclenchaient donc des attaques d'opportunité sans raison.
export function opportunitesSurLeChemin(etat, id, chemin) {
    const moi = combattant(etat, id);
    if (!moi || moi.q === null) return 0;
    let avant = new Set(ennemisAuContact(etat, id, { q: moi.q, r: moi.r }));
    let n = 0;
    for (const pas of (chemin || [])) {
        const apres = new Set(ennemisAuContact(etat, id, pas));
        avant.forEach(e => { if (!apres.has(e)) n++; });
        avant = apres;
    }
    return n;
}

// Toutes les cases atteignables en `pasMax` pas, et pour chacune LE MEILLEUR
// CHEMIN : celui qui déclenche le moins d'attaques d'opportunité, puis le plus
// court. Le premier chemin trouvé (un parcours en largeur) frôlait volontiers
// un héros alors qu'un détour de même longueur l'évitait. Six pas au plus (un
// petit, en plaine) : quelques dizaines de millisecondes, une fois par tour.
export function casesAccessibles(etat, id, plateau, pasMaxDemande) {
    const moi = combattant(etat, id);
    if (!moi || moi.q === null) return [];
    const pasMax = pasMaxDemande !== undefined && pasMaxDemande !== null ? pasMaxDemande : pasMaxDe(moi);
    const carte = plateau || PLAINE;

    const cle = (h) => `${h.q},${h.r}`;
    const contact = new Map();
    const contactDe = (h) => {
        const k = cle(h);
        if (!contact.has(k)) contact.set(k, new Set(ennemisAuContact(etat, id, h)));
        return contact.get(k);
    };
    const depart = { q: moi.q, r: moi.r, chemin: [], ao: 0 };
    const meilleurs = new Map([[cle(depart), depart]]);
    const meilleur = (a, b) => a.ao !== b.ao ? a.ao < b.ao : a.chemin.length < b.chemin.length;

    const explorer = (courante, visites) => {
        if (courante.chemin.length >= pasMax) return;
        voisinsDe(courante).forEach(v => {
            const k = cle(v);
            if (visites.has(k)) return;
            const etatCase = carte.etatCase(v.q, v.r) || {};
            if (etatCase.bloquee || etatCase.supprimee) return;
            if (occupantVivant(etat, v.q, v.r, id)) return;
            const quittes = [...contactDe(courante)].filter(e => !contactDe(v).has(e)).length;
            const noeud = { q: v.q, r: v.r, chemin: [...courante.chemin, { q: v.q, r: v.r }],
                            ao: courante.ao + quittes };
            const connu = meilleurs.get(k);
            if (!connu || meilleur(noeud, connu)) meilleurs.set(k, noeud);
            visites.add(k);
            explorer(noeud, visites);
            visites.delete(k);
        });
    };
    explorer(depart, new Set([cle(depart)]));
    return [...meilleurs.values()];
}

// =========================================================================
//  4. QUI VISER
// =========================================================================
//  On note chaque candidat et on garde le meilleur. Les poids viennent du
//  caractère : un sanguinaire achève, un prudent préfère ce qui est à portée.

export function choisirCible(etat, id, infosCarte, des) {
    const moi = combattant(etat, id);
    if (!moi || moi.q === null) return null;
    const t = traitsDe(moi);
    const infos = infosCarte || {};

    const candidats = [];
    for (const autre in etat.combattants) {
        const c = etat.combattants[autre];
        if (autre === id && !infos.estSoin) continue;
        if (c.aTerre || c.q === null || c.q === undefined) continue;
        // Un leurre ne se laisse frapper que par une attaque nue : contre tout
        // le reste, le moteur répond « cible invalide » et la créature a perdu
        // son tour. Elle peut donc encore s'y faire prendre — c'est le but d'une
        // illusion — mais seulement quand le coup partira pour de bon.
        if (c.estIllusion && !infos.estAttaqueSimple) continue;
        if (infos.estSoin ? (c.camp !== moi.camp) : (c.camp === moi.camp)) continue;
        // AVEUGLÉE, elle ne voit pas ce qui se tient dans son noir : elle ne le
        // choisit pas. Une zone, si — elle frappe ce qu'elle couvre.
        if (!infos.estZone && estDansLeNoir(moi, c)) continue;
        candidats.push(c);
    }
    if (candidats.length === 0) return null;

    // UN NÉCROMANCIEN EN SURSIS ne perd plus rien sous les coups : le frapper,
    // c'est gâcher son tour. On le laisse de côté tant qu'il y a mieux à faire.
    const utiles = candidats.filter(c => !(c.sursis && Number(c.sursis.tours) > 0));
    if (utiles.length > 0 && utiles.length < candidats.length) candidats.splice(0, candidats.length, ...utiles);

    // Provoquée, la créature ne voit plus que celui qui l'a défiée, tant que
    // l'état dure — sauf pour ses soins, qui vont toujours aux siens. Si le
    // provocateur est tombé entre-temps, la contrainte s'efface d'elle-même.
    const provocation = (moi.etats || []).find(e => e && e.nom === "Provocation");
    if (provocation && provocation.idProvocateur && !infos.estSoin) {
        const force = candidats.find(c => c.id === provocation.idProvocateur);
        if (force) return force;
    }

    let meilleure = null, meilleurScore = -Infinity;
    candidats.forEach(cible => {
        const d = distance(moi, cible);
        const ratioPV = cible.pvMax > 0
            ? Math.max(0, Math.min(1, cible.pv / cible.pvMax)) : 1;

        let score = 0;
        // Achever un blessé : c'est le trait « cibleFaible » qui décide du poids.
        score += t.cibleFaible * (1 - ratioPV) * 10;
        // Un soin va à celui qui en a le plus besoin, et à personne s'ils vont
        // tous bien — d'où le retrait de quatre points.
        if (infos.estSoin) score += (1 - ratioPV) * 14 - 4;
        // À situation égale, on préfère ce qui est proche.
        score -= d * 1.2;
        // Déjà à portée sans bouger : c'est un tour utile garanti.
        if (d <= nombre(infos.portee, 1)) score += 6;
        score += bruit(des, 2.5);

        if (score > meilleurScore) { meilleurScore = score; meilleure = cible; }
    });
    return meilleure;
}

// =========================================================================
//  5. OÙ SE METTRE
// =========================================================================
//  Chaque case atteignable est notée selon le caractère, et la meilleure gagne.
//  C'est ici que se jouent le contournement, la fuite du corps-à-corps des
//  tireurs, et l'évitement des zones.
//
export function choisirPosition(etat, id, cible, infosCarte, plateau, des) {
    const moi = combattant(etat, id);
    if (!moi || moi.q === null) return null;
    const t = traitsDe(moi);
    const infos = infosCarte || {};
    const carte = plateau || PLAINE;

    // `infos.pasMax` : ce qu'il reste de marche (la seconde compétence d'un boss).
    const cases = casesAccessibles(etat, id, carte, infos.pasMax);
    if (cases.length === 0) return null;

    // L'énergie réellement disponible pour marcher : la carte est payée d'abord.
    // Sans cette réserve, la créature arrive à portée sans pouvoir frapper.
    const budget = Math.max(0, moi.fatigue - nombre(infos.fatigue));
    const portee = nombre(infos.portee, 1);

    // CARTE DE ZONE AU CORPS-À-CORPS : l'emprise est centrée sur la créature,
    // donc c'est SA case qui décide de qui sera pris dedans. On juge alors
    // chaque case à ce que la zone y ramasserait plutôt qu'à la seule distance
    // d'une cible : sans ça, elle allait au contact du premier venu et
    // arrosait une case vide à côté du reste du groupe.
    const zoneDeMelee = infos.estZone && !infos.zoneEstADistance
                        && Array.isArray(infos.zoneHexes) && infos.zoneHexes.length > 0;
    const occupantsZone = zoneDeMelee ? occupantsSousEmprise(etat, id, infos) : null;

    let meilleure = null, meilleurScore = -Infinity;

    cases.forEach(c => {
        // Le coût réel du trajet, au barème du jeu.
        let cout = 0;
        c.chemin.forEach((step, i) => {
            const etatCase = carte.etatCase(step.q, step.r) || {};
            cout += coutDuPas(moi, i + 1, !!etatCase.difficile, false);
        });
        if (cout > budget) return;     // elle ne pourrait plus lancer sa carte

        let score = 0;

        if (occupantsZone) {
            // La bonne case n'est pas « celle qui touche la cible », c'est
            // celle dont l'emprise ramasse le plus de monde : on essaie les
            // six orientations depuis chaque case et on juge là-dessus.
            const couverture = meilleureOrientation(infos.zoneHexes, c, occupantsZone).score;
            score += couverture * 1.4;
            // Rien à ramasser d'ici : on se rapproche quand même de la cible,
            // comme pour une carte ordinaire.
            if (couverture <= 0 && cible) score -= distance(c, cible) * 2.5;
        } else if (cible) {
            const d = distance(c, cible);
            // AVEUGLÉE, elle ne voit pas ce qui se tient dans son noir (des
            // cases fixes) : une cible qui s'y tient n'est jamais « à portée ».
            // Une zone, elle, frapperait quand même.
            const cachee = !infos.estZone && estDansLeNoir(moi, cible);
            // LA LIGNE DE TIR (Nico : « un élite vient de tirer sans prendre en
            // compte les murs ; ils doivent être sujets aux lignes de tir comme
            // les joueurs ») : un mur — de la carte ou de terre — entre la case
            // et la cible, et elle n'est pas « à portée » d'ici.
            if (cachee) {
                score -= 18;
            } else if (d <= portee && ligneDeVue(carte, c, cible)) {
                score += 25;           // à portée : c'est l'objectif premier
                // Un tireur ne veut pas coller sa cible : il garde ses distances.
                if (t.tientDistance > 0 && portee > 1) {
                    const ideale = Math.max(2, portee - 1);
                    score -= t.tientDistance * Math.abs(d - ideale) * 3;
                }
            } else {
                // Hors de portée : on récompense au moins le rapprochement —
                // assez pour qu'elle marche TOUT son palier (Nico : « petits 6,
                // normal 5, élite 4, boss 4 ») : à 2,5 la case, le bruit et le
                // prix des cases 4 à 6 (4 d'énergie) l'arrêtaient une case
                // avant une fois sur trois. 3,5 garde l'arbitrage des attaques
                // d'opportunité (deux cases de gagnées n'en valent toujours pas
                // une encaissée, trois si).
                score -= d * 3.5;
            }
        }

        // Les zones : redoutées ou ignorées selon le caractère. La pénalité doit
        // pouvoir l'emporter sur le bonus de mise à portée, sinon « prudent » ne
        // voudrait rien dire — une créature méfiante préfère renoncer à frapper
        // plutôt que de finir son tour dans les flammes. Traverser une case de
        // zone reste bien moins grave que s'y arrêter.
        score -= t.peurZones * dangerDeLaCase(etat, c.q, c.r) * 45;
        c.chemin.forEach(step => { score -= t.peurZones * dangerDeLaCase(etat, step.q, step.r) * 8; });

        // Chaque attaque d'opportunité que le CHEMIN déclenche se paie — même
        // pour une brute, qui ne fait que les redouter moins : elle en encaisse
        // une pour atteindre sa proie, jamais pour rien.
        const contactArrivee = ennemisAuContactDepuis(etat, c.q, c.r, moi.camp);
        const ao = c.ao !== undefined ? c.ao : opportunitesSurLeChemin(etat, id, c.chemin);
        if (ao > 0) score -= Math.max(t.eviteAO, EVITE_AO_MINIMUM) * ao * 12;
        // Un combattant à distance cherche à se dégager ; un bagarreur veut le
        // contact. Le même trait, lu dans les deux sens.
        if (portee > 1 && contactArrivee > 0) score -= t.tientDistance * 10;
        if (portee <= 1 && contactArrivee > 0) score += (1 - t.tientDistance) * 6;

        // Ne pas s'entasser.
        score -= t.contourne * alliesAdjacents(etat, c.q, c.r, moi.camp, id) * 5;

        // Marcher coûte : à avantage égal, on préfère rester où l'on est.
        // Le bruit départage, sans jamais valoir une case de rapprochement.
        score -= cout * 0.35;
        score += bruit(des, 1);

        if (score > meilleurScore) { meilleurScore = score; meilleure = { ...c, cout, score }; }
    });

    return meilleure;
}

// =========================================================================
//  5 bis. OÙ POSER UNE ZONE
// =========================================================================
//  Une carte de zone ne vise pas UNE cible : elle ramasse tout ce qui se
//  trouve sous son emprise. Choisir où la poser, c'est répondre à la même
//  question qu'un joueur à la souris — quelle rotation ramasse le plus
//  d'ennemis et le moins d'alliés — mais sans souris ni ETAT_CIBLAGE : une
//  créature doit trancher seule, à partir du seul état.
//
//  Portage fidèle de l'ancien occupantsSousZone/meilleureOrientation/
//  placerZoneMonstre (monstres_ia.js, avant la grande suppression) : même
//  barème, même géométrie. Seule la source change — l'état pur remplace
//  PERSOS_PARTIE/TOKENS_VTT_DATA/ETAT_CIBLAGE.

// Rotation d'un hexagone autour de (0,0), par pas de 60° — la même formule
// que rotateHexVTT (moteur_effets.js), pour que la créature pose sa zone
// exactement comme un joueur le ferait à la souris.
function rotationHex(hex, pas) {
    let q = hex.q, r = hex.r;
    for (let i = 0; i < pas; i++) {
        const nq = -r, nr = q + r;
        q = nq; r = nr;
    }
    return { q, r };
}

// Ce que chaque combattant vaut, une fois pris sous l'emprise. Une attaque de
// zone frappe tout le monde sauf le lanceur : un congénère pris dedans coûte
// bien plus cher que l'ennemi ne rapporte, sinon la créature s'arroserait
// elle-même pour toucher un joueur.
function occupantsSousEmprise(etat, id, infosCarte) {
    const moi = combattant(etat, id);
    const soigne = !!infosCarte.estSoin;
    // (v675) Provoquée, sa zone doit toucher celui qui l'a défiée, comme pour un héros.
    const provocation = soigne ? null : (moi.etats || []).find(e => e && e.nom === "Provocation");
    const liste = [];
    for (const autre in etat.combattants) {
        if (autre === id) continue;   // le lanceur est épargné par sa propre zone
        const c = etat.combattants[autre];
        if (!c || c.aTerre || c.q === null || c.q === undefined) continue;
        if (c.estIllusion && !infosCarte.estAttaqueSimple) continue;
        const allie = c.camp === moi.camp;
        const ratioPV = c.pvMax > 0 ? Math.max(0, Math.min(1, c.pv / c.pvMax)) : 1;
        const manque = 1 - ratioPV;
        const valeur = soigne
            ? (allie ? 2 + manque * 12 : -6)
            : (allie ? -16 : 10 + manque * 5) + (provocation && provocation.idProvocateur === autre ? 1000 : 0);
        liste.push({ id: autre, q: c.q, r: c.r, valeur });
    }
    return liste;
}

// La meilleure orientation d'une emprise posée sur `centre`, et ce qu'elle vaut.
function meilleureOrientation(base, centre, occupants) {
    let meilleurScore = -Infinity, meilleureRotation = 0;
    for (let rotation = 0; rotation < 6; rotation++) {
        let score = 0;
        base.forEach(h => {
            const rot = rotationHex(h, rotation);
            const q = centre.q + rot.q, r = centre.r + rot.r;
            occupants.forEach(o => { if (o.q === q && o.r === r) score += o.valeur; });
        });
        if (score > meilleurScore) { meilleurScore = score; meilleureRotation = rotation; }
    }
    return { score: meilleurScore, rotation: meilleureRotation };
}

// (v676) SA ZONE AU CONTACT TOUCHE-T-ELLE QUELQU'UN D'ICI ? Une emprise va plus
// loin que les cases voisines : il suffit qu'elle prenne quelqu'un du camp visé,
// pas que la cible attitrée soit collée à la créature. Provoquée, il lui faut
// celui qui l'a provoquée. L'orientation est celle que prendra choisirZone.
export function zoneDeMeleeTouche(etat, id, cible, infos, depart) {
    if (!cible || !infos.estZone || infos.zoneEstADistance || !(infos.zoneHexes || []).length) return false;
    const occupants = occupantsSousEmprise(etat, id, infos);
    const { rotation } = meilleureOrientation(infos.zoneHexes, depart, occupants);
    const hexes = infos.zoneHexes.map(h => rotationHex(h, rotation));
    const provoquee = !infos.estSoin && (combattant(etat, id).etats || []).some(e => e && e.nom === "Provocation" && e.idProvocateur === cible.id);
    return occupants.some(o => hexes.some(h => depart.q + h.q === o.q && depart.r + h.r === o.r)
        && (provoquee ? o.id === cible.id : combattant(etat, o.id).camp === cible.camp));
}

// `depart` est la case sur laquelle l'ancre se calcule — l'arrivée PRÉVUE
// pendant la décision du tour, la position RÉELLE une fois le déplacement
// résolu (une attaque d'opportunité a pu le faire dévier en chemin).
export function choisirZone(etat, id, infosCarte, plateau, des, depart) {
    const moi = combattant(etat, id);
    if (!moi) return null;
    const origine = depart || { q: moi.q, r: moi.r };
    if (origine.q === null || origine.q === undefined) return null;

    const infos = infosCarte || {};
    const base = infos.zoneHexes || [];
    if (base.length === 0) return null;
    const carte = plateau || PLAINE;

    const occupants = occupantsSousEmprise(etat, id, infos);

    // Une zone de corps-à-corps est centrée sur le lanceur : seule
    // l'orientation se choisit. Une zone à distance se pose où l'on veut, dans
    // la limite de la portée et de la ligne de vue — engagé ou non, comme
    // pour les héros (la règle de l'engagement ne vaut que pour une cible
    // unique ; voir casesPosablesZone, moteur_effets.js).
    let ancres = [{ q: origine.q, r: origine.r }];
    if (infos.zoneEstADistance) {
        const limite = Math.max(1, Math.min(8, nombre(infos.zonePortee, 1)));
        ancres = [];
        for (let dq = -limite; dq <= limite; dq++) {
            for (let dr = -limite; dr <= limite; dr++) {
                const hex = { q: origine.q + dq, r: origine.r + dr };
                if (distance(origine, hex) > limite) continue;
                const etatCase = carte.etatCase(hex.q, hex.r) || {};
                if (etatCase.supprimee) continue;
                if (!ligneDeVue(carte, origine, hex)) continue;
                ancres.push(hex);
            }
        }
        if (ancres.length === 0) return null;
    }

    let meilleur = null, meilleurScore = -Infinity;
    ancres.forEach(ancre => {
        const orientation = meilleureOrientation(base, ancre, occupants);
        // À prise égale, on pose la zone au plus près : c'est plus lisible à
        // la table, et ça laisse la créature moins exposée.
        const score = orientation.score - distance(origine, ancre) * 0.4 + bruit(des, 1.2);
        if (score > meilleurScore) {
            meilleurScore = score;
            meilleur = { centre: ancre, rotation: orientation.rotation };
        }
    });
    if (!meilleur) return null;

    const hexes = base.map(h => {
        const rot = rotationHex(h, meilleur.rotation);
        return { q: meilleur.centre.q + rot.q, r: meilleur.centre.r + rot.r };
    });
    const cibles = occupants
        .filter(o => hexes.some(h => h.q === o.q && h.r === o.r))
        .map(o => o.id);

    return { centre: meilleur.centre, rotation: meilleur.rotation, hexes, cibles, score: meilleurScore };
}

// =========================================================================
//  6. LE TOUR D'UNE CRÉATURE, DÉCIDÉ
// =========================================================================
//  Ce que le cerveau appellera : l'état et la carte choisie entrent, un PLAN
//  sort — où aller, qui frapper. Aucune écriture, aucune animation : c'est le
//  moteur qui exécutera ce plan, et le journal qui le racontera.

// LE FUYARD (v268, Apparition 2 : « ils fuient puis attaquent à distance, ou
// fuient juste du maximum de cases et se reposent, pas forcément dans les mêmes
// directions »). Il s'éloigne d'abord : parmi les cases qu'il atteint, celle
// qui le met le plus loin des héros (sans finir au contact, hors des zones),
// un peu à l'écart de ses semblables. S'il peut encore tirer de là — sa carte
// porte, la cible est en vue, et il garde de l'énergie —, il tire ; sinon il
// file aussi loin qu'il peut et se repose (`repos`).
function deciderFuite(etat, id, infos, plateau, des) {
    const moi = combattant(etat, id);
    const carte = plateau || PLAINE;
    const ennemis = Object.values(etat.combattants || {})
        .filter(c => c && c.camp !== moi.camp && !c.aTerre && !c.estIllusion && c.q !== null && c.q !== undefined);
    const rien = (raison) => ({ acteur: id, cible: null, chemin: [], coutTrajet: 0, lancera: false, repos: true, raison });
    if (ennemis.length === 0) return rien("aucune cible");
    const semblables = Object.values(etat.combattants || {})
        .filter(c => c && c.id !== id && c.camp === moi.camp && !c.aTerre && c.fuyard && c.q !== null && c.q !== undefined);
    const cases = aLEtat(moi, "Immobilisation") ? [{ q: moi.q, r: moi.r, chemin: [], ao: 0 }]
        : casesAccessibles(etat, id, carte, infos.pasMax);
    const coutDe = (chemin) => chemin.reduce((t, step, i) => t + coutDuPas(moi, i + 1, !!((carte.etatCase(step.q, step.r) || {}).difficile), false), 0);
    const loinDe = (h) => Math.min(...ennemis.map(e => distance(h, e)));
    const note = (h) => loinDe(h) * 10 - ennemisAuContactDepuis(etat, h.q, h.r, moi.camp) * 15
        - dangerDeLaCase(etat, h.q, h.r) * 20 - nombre(h.ao) * 12
        - semblables.filter(s => distance(h, s) <= 2).length * 6 + bruit(des, 3);
    const portee = nombre(infos.portee, 1);
    const fatigueCarte = nombre(infos.fatigue);
    // Il tire s'il le peut sans se vider : au moins 30 % de sa jauge après le tir.
    const tirePossible = portee > 1 && nombre(moi.fatigue) - fatigueCarte >= 0.3 * nombre(moi.fatigueMax);
    const cibleDepuis = (h) => {
        const visibles = ennemis.filter(e => distance(h, e) <= portee && ligneDeVue(carte, h, e) && !estDansLeNoir({ ...moi, q: h.q, r: h.r }, e))
            .sort((a, b) => distance(h, a) - distance(h, b) || (a.id < b.id ? -1 : 1));
        return visibles[0] || null;
    };
    const notees = cases.map(h => ({ h, cout: coutDe(h.chemin), score: note(h) }));
    if (tirePossible) {
        const budget = nombre(moi.fatigue) - fatigueCarte;
        const tirs = notees.filter(x => x.cout <= budget).map(x => ({ ...x, cible: cibleDepuis(x.h) })).filter(x => x.cible)
            .sort((a, b) => b.score - a.score);
        if (tirs.length) {
            const t = tirs[0];
            return { acteur: id, cible: t.cible.id, chemin: t.h.chemin, coutTrajet: t.cout, lancera: true, raison: null, fuite: true };
        }
    }
    const fuites = notees.filter(x => x.cout <= nombre(moi.fatigue)).sort((a, b) => b.score - a.score);
    const f = fuites[0] || { h: { chemin: [] }, cout: 0 };
    return { acteur: id, cible: null, chemin: f.h.chemin, coutTrajet: f.cout, lancera: false, repos: true, fuite: true,
             raison: "fuit et se repose" };
}

export function deciderTourCreature(etat, id, infosCarte, plateau, des) {
    const moi = combattant(etat, id);
    if (!moi || moi.aTerre) return null;
    if (fuyardActif(etat, moi)) return deciderFuite(etat, id, infosCarte || {}, plateau, des);

    const infos = infosCarte || {};
    const cible = choisirCible(etat, id, infos, des);
    let place = choisirPosition(etat, id, cible, infos, plateau, des);

    // Sa carte ne partira pas ce tour-ci — une créature de mêlée dont la proie
    // reste hors d'atteinte après ses trois pas, par exemple. Elle ne doit pas
    // rester plantée : elle marche vers l'adversaire le plus proche et passera
    // son tour. Et comme elle ne lancera rien, inutile de garder l'énergie de
    // la carte en réserve : elle peut aller aussi loin que ses jambes le
    // permettent.
    // À portée ET en vue (une zone a sa propre règle de pose, choisirZone).
    const enVue = (de) => !!infos.estZone || ligneDeVue(plateau, de, cible);
    const atteint = (de) => (distance(de, cible) <= nombre(infos.portee, 1) && enVue(de)) || zoneDeMeleeTouche(etat, id, cible, infos, de);
    const atteindra = place && cible && atteint({ q: place.q, r: place.r });

    if (!atteindra) {
        const proche = ennemiLePlusProche(etat, id);
        if (proche) {
            const repli = choisirPosition(etat, id, proche,
                { ...infos, portee: 1, fatigue: 0 }, plateau, des);
            if (repli) place = repli;
        }
    }

    // Immobilisée, elle reste où elle est — mais peut encore frapper.
    if (aLEtat(moi, "Immobilisation")) {
        place = { q: moi.q, r: moi.r, chemin: [], cout: 0 };
    }

    const arrivee = place ? { q: place.q, r: place.r } : { q: moi.q, r: moi.r };
    const aPortee = cible && atteint(arrivee);

    // UNE CARTE DE ZONE ne vise pas la cible choisie plus haut : elle sert
    // juste à décider si ça vaut le coup de marcher (le contournement, la fuite
    // du corps-à-corps). Ce qui compte à l'arrivée, c'est ce que l'emprise
    // ramasse — recalculé ici pour que le plan porte la même information que
    // ce que le cerveau appliquera (voir jouerCreature, qui la recalcule une
    // seconde fois après un déplacement réellement joué, opportunités comprises).
    const zone = infos.estZone ? choisirZone(etat, id, infos, plateau, des, arrivee) : null;

    return {
        acteur: id,
        cible: cible ? cible.id : null,
        chemin: place ? place.chemin : [],
        coutTrajet: place ? nombre(place.cout) : 0,
        lancera: !!aPortee,
        zoneHexes: zone ? zone.hexes : null,
        zoneCibles: zone ? zone.cibles : null,
        // Pourquoi elle ne lance rien : utile dans la trace, et honnête.
        raison: aPortee ? null : (cible ? "hors de portée" : "aucune cible")
    };
}

if (typeof window !== "undefined") {
    window.iaPure = {
        PERSONNALITES, traitsDe, dangerDeLaCase, ennemisAuContactDepuis, alliesAdjacents,
        ennemiLePlusProche, ennemiAtteignable, casesAccessibles, choisirCible, choisirPosition, choisirZone,
        deciderTourCreature,
        // La marche des créatures, réglée depuis le tableau des monstres (v252).
        pasMaxDe, reglerPasMonstres, PAS_PAR_PALIER_DEFAUT
    };
}

// =========================================================================
//  LE REPLI D'UNE CRÉATURE
// =========================================================================
//  Après avoir frappé, une créature dont la carte porte un Repli décroche : elle
//  choisit, parmi les cases qu'elle atteint à pied, celle qui la met le plus
//  loin de l'adversaire le plus proche, en évitant de finir collée à un ennemi
//  ou dans une zone qui brûle. Rester sur place n'est retenu que si aucune
//  case ne fait mieux. Déterministe : même état, même choix (pas de dé ici —
//  les dés du repli, ce sont ceux des attaques d'opportunité).
export function choisirRepli(etat, id, portee, plateau) {
    const moi = combattant(etat, id);
    if (!moi || moi.aTerre || moi.q === null || moi.q === undefined) return null;
    const ennemis = Object.values(etat.combattants || {})
        .filter(c => c && c.camp !== moi.camp && !c.aTerre && !c.estIllusion && c.q !== null && c.q !== undefined);
    if (ennemis.length === 0) return null;
    const note = (q, r) => {
        const plusProche = Math.min(...ennemis.map(e => distance({ q, r }, e)));
        return plusProche * 10 - ennemisAuContactDepuis(etat, q, r, moi.camp) * 15
               - dangerDeLaCase(etat, q, r) * 20;
    };
    let meilleure = null;
    let meilleurScore = note(moi.q, moi.r);
    const chemins = cheminsDeRepli(etat, id, portee, plateau);
    [...chemins.entries()]
        .sort((a, b) => a[1].length - b[1].length || (a[0] < b[0] ? -1 : 1))
        .forEach(([cle, chemin]) => {
            const arrivee = chemin[chemin.length - 1];
            const score = note(arrivee.q, arrivee.r);
            if (score > meilleurScore) { meilleurScore = score; meilleure = { q: arrivee.q, r: arrivee.r }; }
        });
    return meilleure;
}
