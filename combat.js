import { db } from "./firebase-config.js?v=2";
import { doc, getDoc, setDoc, onSnapshot, updateDoc, runTransaction, deleteField, FieldPath } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

// =========================================================================
//  TOUTE MODIFICATION PARTAGÉE DU DOCUMENT DE PARTIE PASSE PAR ICI
// =========================================================================
//  La file d'attente du combat est lue puis réécrite par cinq endroits
//  différents (une carte choisie, un repos long, une fin de tour, les cartes
//  des créatures, un déplacement validé). Tant qu'un seul navigateur jouait,
//  ces lectures-écritures ne se croisaient jamais. À trois postes, si :
//
//    - trois joueurs choisissent leur carte au même instant, les trois lisent
//      la même file vide et réécrivent chacun la leur par-dessus : deux
//      entrées sur trois disparaissent, et la piste d'initiative n'affiche
//      qu'un seul personnage ;
//    - deux postes terminent le même tour, la file avance de deux crans et le
//      combattant suivant ne joue jamais ;
//    - deux postes franchissent la fin d'un round, la régénération et le
//      décompte des états tombent deux fois.
//
//  Une transaction Firestore sérialise lecture et écriture : le second poste
//  relit ce que le premier vient d'écrire au lieu de l'écraser.
//
//  "modifier" reçoit les données à jour et renvoie soit null (rien à faire),
//  soit { maj, resultat } — les champs à écrire, et ce que l'appelant veut
//  récupérer. Les écritures qui ne concernent PAS le document de partie
//  (fatigue d'un combattant, états) restent en dehors : une transaction
//  Firestore exige que toutes ses lectures précèdent ses écritures, et se
//  rejoue parfois plusieurs fois — on ne veut pas d'effet de bord là-dedans.
// =========================================================================
//  ÉCRIRE UN PION SANS TOUCHER AUX AUTRES
// =========================================================================
//  Le plateau garde tous les pions dans une seule carte, "Tokens". Sept
//  endroits l'envoyaient ENTIÈRE à chaque déplacement — la copie locale du
//  poste qui bouge, avec sa vision possiblement périmée des autres pions. À
//  trois postes, celui qui déplace son héros renvoyait donc au passage la
//  vieille position d'une créature qu'un autre venait de faire avancer : le
//  pion revenait en arrière, puis repartait d'un bond à la notification
//  suivante. On n'écrit plus que la case du pion concerné.
//  ⚠️ setDoc NE COMPREND PAS LES CHEMINS POINTÉS. Écrire {"Tokens.abc": pion}
//  ne range PAS le pion sous "Tokens" : cela crée un champ de premier niveau qui
//  s'appelle littéralement "Tokens.abc". Seul updateDoc (et tx.update) découpe la
//  clé sur les points. Le pion partait donc en base... à côté de la carte des
//  pions, que personne ne relisait jamais : les jetons ne s'affichaient plus.
//  On envoie donc un objet réellement imbriqué, que {merge:true} fusionne case
//  par case sans toucher aux autres pions.
//  Le dernier argument peut être une ANNONCE de trajet ({idToken, timestamp}) :
//  elle part alors dans la même écriture que la case d'arrivée. C'est ce qui
//  permet aux autres postes de reconnaître un pion qui va marcher, et de ne pas
//  le téléporter en attendant l'ordre d'animer — qui, lui, voyage par un autre
//  document et peut très bien arriver après.
window.enregistrerPionsVTT = async function(...idsTokens) {
    if (!window.ID_PARTIE_COURANTE || idsTokens.length === 0) return;

    let annonce = null;
    if (idsTokens.length > 0 && idsTokens[idsTokens.length - 1]
        && typeof idsTokens[idsTokens.length - 1] === "object") {
        annonce = idsTokens.pop();
    }
    if (idsTokens.length === 0) return;

    const pions = {};
    idsTokens.forEach(id => {
        const pion = (window.TOKENS_VTT_DATA || {})[id];
        if (pion) pions[id] = pion;
    });
    if (Object.keys(pions).length === 0) return;

    const maj = { Tokens: pions };
    if (annonce) maj.Mouvement_En_Cours = annonce;

    try {
        await setDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), maj, { merge: true });
    } catch (e) {
        console.error("Enregistrement du pion :", e);
    }
};

// Réparation des parties déjà abîmées : les pions écrits à plat ("Tokens.abc"
// en champ de premier niveau) sont remis à leur place dans la carte "Tokens",
// puis le champ bancal est effacé. Le nom du champ contient un point : il faut
// passer par un FieldPath d'un seul segment, sinon updateDoc le relit comme un
// chemin et supprime le vrai pion.
window.MIGRATION_PIONS_EN_COURS = false;
window.reparerPionsAPlat = async function(data) {
    if (window.MIGRATION_PIONS_EN_COURS || !window.ID_PARTIE_COURANTE) return false;
    const champsAPlat = Object.keys(data || {}).filter(cle => cle.startsWith("Tokens."));
    if (champsAPlat.length === 0) return false;

    window.MIGRATION_PIONS_EN_COURS = true;
    const recuperes = {};
    champsAPlat.forEach(cle => {
        const pion = data[cle];
        const id = cle.slice("Tokens.".length);
        if (id && pion && pion.q !== undefined && pion.r !== undefined) recuperes[id] = pion;
    });

    try {
        const ref = doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE);
        if (Object.keys(recuperes).length > 0) {
            await setDoc(ref, { Tokens: recuperes }, { merge: true });
        }
        const paires = [];
        champsAPlat.forEach(cle => paires.push(new FieldPath(cle), deleteField()));
        await updateDoc(ref, ...paires);
        console.log(`🧰 ${champsAPlat.length} pion(s) mal rangé(s) remis dans la carte des pions.`);
    } catch (e) {
        console.error("Réparation des pions à plat :", e);
    } finally {
        window.MIGRATION_PIONS_EN_COURS = false;
    }
    return true;
};

// =========================================================================
//  QUI DOIT ENCORE JOUER ? — LA SEULE QUESTION QUI COMPTE À TROIS POSTES
// =========================================================================
//  Cinq endroits décidaient du passage en Résolution, et TOUS lisaient
//  window.PERSOS_PARTIE : la liste LOCALE du poste qui écrit. Trois appareils,
//  trois réponses. Pire, deux règles cohabitaient pour la même question — ici
//  « statut !== Mort », là « estCombattantMort() » — et un héros à zéro point
//  de vie n'est jamais marqué "Mort" en base : il comptait donc comme vivant
//  d'un côté, à terre de l'autre. Et un combattant pas encore chargé sur un
//  poste (p introuvable) comptait comme mort, ce qui faisait basculer la phase
//  trop tôt : le joueur qui n'avait pas encore choisi voyait son deck grisé et
//  ne pouvait plus rien cliquer de tout le combat.
//
//  Désormais la réponse ne sort QUE du document de partie, relu dans la
//  transaction. Deux listes, et le même verdict sur les trois écrans :
//    Combattants_Hors_Jeu  — ceux qui ne joueront plus (à terre)
//    Ont_Joue_Ce_Round     — ceux qui ont déjà posé leur carte
window.combattantsAttendus = function(data) {
    const horsJeu = new Set((data && data.Combattants_Hors_Jeu) || []);
    // Avec sa garde : plusieurs bancs extraient cette fonction seule, par son nom.
    if (typeof window.tombesSelonLeCerveau === "function") window.tombesSelonLeCerveau(data).forEach(id => horsJeu.add(id));
    // (v364) Le Maudit qui possède un monstre est inerte : on n'attend pas sa carte.
    (window.PERSOS_PARTIE || []).forEach(p => { if (p && p.possede) horsJeu.add(p.idPersonnage); });
    return ((data && data.Ordre_Initiative) || []).filter(id => !horsJeu.has(id));
};

// CEUX QUE L'ÉTAT DU CERVEAU DIT À TERRE, POUR CETTE MANCHE-CI (Nico, v251 :
// « j'ai plus qu'un seul perso debout, j'ai choisi ma compétence, et pourtant
// il me met en attente des joueurs ; le perso mort a disparu de la piste
// d'init. Au tour d'après, c'était réglé »).
//
// Combattants_Hors_Jeu n'est tenue à jour que par le poste du cerveau, quand
// SON écran rejoue la chute (rafraichir, regime_cerveau.js). Un écran retenu
// derrière la fenêtre sombre — le OK pas encore donné — ne la rejoue qu'après :
// la manche suivante attendait donc la carte d'un mort, jusqu'au OK.
//
// L'état publié, lui, le sait dès la fin de la manche, et c'est le même sur
// tous les postes. On ne le croit que pour la manche qu'il prépare (même
// rencontre, même numéro, en préparation) : un état d'une manche passée
// pourrait dire à terre un héros que le Médicus a relevé depuis.
window.tombesSelonLeCerveau = function(data) {
    const regime = typeof window.regimeDuJeu === "function" ? window.regimeDuJeu() : null;
    const etat = regime && typeof regime.etatPublie === "function" ? regime.etatPublie() : null;
    if (!etat || !etat.combattants || !data) return [];
    if ((etat.phase || "") !== "Preparation") return [];
    if ((parseInt(etat.manche) || 1) !== (parseInt(data.Tour_Combat) || 1)) return [];
    if (etat.combat && data.ID_Rencontre && etat.combat !== data.ID_Rencontre) return [];
    return Object.keys(etat.combattants).filter(id => etat.combattants[id] && etat.combattants[id].aTerre);
};

// La file passée en argument est celle de la transaction en cours, qui contient
// déjà la carte qu'on est en train d'inscrire.
window.toutLeMondeAJoue = function(data, fileEnCours) {
    const attendus = window.combattantsAttendus(data);
    if (attendus.length === 0) return false;
    const aJoue = new Set((data && data.Ont_Joue_Ce_Round) || []);
    (fileEnCours || (data && data.File_Attente_Combat) || []).forEach(f => aJoue.add(f.idPersonnage));
    return attendus.every(id => aJoue.has(id));
};

// Un combattant vient de poser sa carte : on le note, pour que la file puisse
// se vider pendant la résolution sans qu'on oublie qu'il a joué.
window.avecCarteJouee = function(data, idPersonnage) {
    const aJoue = new Set((data && data.Ont_Joue_Ce_Round) || []);
    aJoue.add(idPersonnage);
    return [...aJoue];
};

// LA MISE À JOUR DE « QUI EST À TERRE », convergente par construction.
//  Deux règles, et elles comptent autant l'une que l'autre :
//
//  1. Chaque poste ne juge QUE les combattants qu'il connaît. Un combattant pas
//     encore chargé n'est jamais déclaré à terre, si bien qu'un poste en retard
//     ne peut plus faire basculer la phase à la place des autres.
//  2. LA LISTE NE FAIT QUE GRANDIR pendant un combat. Sans cela, un poste dont
//     la fiche est en retard voit le tombé encore debout et le retire ; le
//     poste d'à côté le remet ; et ainsi de suite — un va-et-vient d'écritures
//     à chaque notification, précisément le genre de bavardage qui saccade les
//     déplacements. Un combattant à terre le reste donc jusqu'à la
//     réinitialisation du combat, qui vide la liste.
//
//     J'AI ESSAYÉ L'INVERSE, ET C'ÉTAIT PIRE. Faire sortir de la liste celui
//     qu'on voit debout paraît symétrique, mais « je le vois debout » peut
//     vouloir dire « ma fiche est périmée » : le va-et-vient revient aussitôt.
//     Le vrai problème était ailleurs — voir la règle 3.
//
//  3. ON NE JUGE PAS PENDANT UNE RÉINITIALISATION. C'est là qu'était le bug qui
//     a coûté à Nico une rencontre entière : en remettant le combat à zéro, les
//     fiches passent une fraction de seconde à zéro point de vie avant de
//     recevoir leurs valeurs neuves. Les deux héros entraient alors dans la
//     liste, n'en sortaient plus, et finDeTourCombat les RAYAIT DE LA FILE
//     D'INITIATIVE : la rencontre suivante se jouait sans eux, la file se vidait
//     après le dernier monstre, et personne ne pouvait jouer son tour.
//     Pendant une réinitialisation, cette fonction ne juge donc personne.
//
//  4. LE CERVEAU A LE DERNIER MOT, quand il parle. `idsATerre` porte les
//     combattants que l'ÉTAT DU COMBAT déclare tombés, et ceux-là entrent sans
//     autre examen : c'est la vérité partagée, la même sur les trois écrans.
//
//     Ce n'est pas un raffinement, c'est ce qui manquait. Cette fonction ne
//     s'appelait plus que depuis `recomposerCombattants`, réveillée par une
//     notification des documents Personnages/Monstres — documents qui ne
//     reçoivent plus une écriture de points de vie depuis que le combat vit
//     dans l'état du cerveau. Personne ne constatait donc plus une chute, la
//     liste restait vide, et `toutLeMondeAJoue` attendait éternellement la
//     carte d'un mort : le combat se figeait en préparation dès la première
//     créature tuée. Le cerveau appelle maintenant ici (voir `rafraichir`,
//     regime_cerveau.js) avec ce qu'il voit, et ce qu'il voit fait foi.
//
//  Trois postes qui constatent la même chute écrivent la même liste : la
//  deuxième écriture ne voit plus de différence et n'a pas lieu.
window.synchroniserCombattantsHorsJeu = async function(idsATerre, idsDebout) {
    if (!window.ID_PARTIE_COURANTE) return false;
    // Le combat est en train d'être remis à zéro : les fiches traversent un
    // instant où elles valent zéro point de vie sans que personne ne soit tombé.
    // On ne juge rien tant que la poussière n'est pas retombée.
    if (window.REINITIALISATION_COMBAT_EN_COURS) return false;
    const data = window.PARTIE_DATA || {};
    const ordre = data.Ordre_Initiative || [];
    if (ordre.length === 0) return false;
    if (typeof window.estCombattantMort !== "function") return false;

    const connus = new Set((window.PERSOS_PARTIE || []).map(p => p.idPersonnage));
    const voulue = new Set(data.Combattants_Hors_Jeu || []);
    let change = false;

    // CEUX QUE LE CERVEAU DÉCLARE DEBOUT, d'abord : un allié relevé par le
    // Médicus (Prise en charge) revient dans le jeu, même si la fiche locale,
    // en retard d'une projection, le dit encore à zéro point de vie.
    const debout = new Set(idsDebout || []);
    debout.forEach(id => { if (voulue.has(id)) { voulue.delete(id); change = true; } });

    ordre.forEach(id => {
        if (!connus.has(id)) return;              // pas encore chargé : on ne juge pas
        if (debout.has(id)) return;
        if (window.estCombattantMort(id) && !voulue.has(id)) { voulue.add(id); change = true; }
    });

    // Ceux que le cerveau déclare à terre : pas de filtre « est-il chargé
    // ici ? », la question ne se pose pas. L'état du combat est la même chose
    // pour tout le monde.
    (idsATerre || []).forEach(id => {
        if (!id || voulue.has(id) || !ordre.includes(id)) return;
        voulue.add(id); change = true;
    });

    // Autre retrait : un combattant qui n'est plus dans l'ordre
    // d'initiative. Il a été effacé du combat, il n'y a plus rien à attendre
    // de lui — et cette information-là, elle, vient de la partie partagée.
    voulue.forEach(id => {
        if (!ordre.includes(id)) { voulue.delete(id); change = true; }
    });

    if (!change) return false;
    await window.modifierPartie(() => ({ maj: { Combattants_Hors_Jeu: [...voulue] } }));
    return true;
};

// MODIFIER LA PARTIE, ET SAVOIR SI ÇA A MARCHÉ.
//
// Cette fonction rendait `null` dans DEUX cas qui n'ont rien à voir : « il n'y
// avait rien à faire » et « l'écriture a échoué ». Ses appelants ne pouvaient
// pas les distinguer, et finDeTourCombat prenait donc un échec pour un « un
// autre poste s'en est chargé » : il rendait la main, la file d'initiative
// n'avançait pas, et le combat restait planté sur une créature qui avait déjà
// joué. C'est le « le tour d'un ennemi vient d'être complètement passé ».
//
// Le document de la partie est le plus disputé du jeu. Une transaction qui se
// fait doubler rend « failed-precondition » : ce n'est pas une panne, c'est une
// invitation à recommencer. On recommence donc, avec une attente qui s'allonge
// et un grain de hasard pour que deux postes ne repartent pas ensemble.
//
// LE COUPE-CIRCUIT DU DOCUMENT DE PARTIE.
//
// Une trace de combat a montré ceci : le document Systeme_Parties/<id> reçoit
// des écritures venues de DEUX endroits à la fois — une carte choisie ou un
// repos long ici, un verrou d'IA repris dans monstres_ia.js — et les deux
// retentent chacun de leur côté sur un « failed-precondition ». Tant que
// Firestore refuse juste une transaction doublée, ce n'est pas grave : la
// suivante passe. Mais quand le document devient si chaud qu'il rend
// « resource-exhausted » (HTTP 429 — le quota d'écritures est dépassé, pas
// juste une course perdue), retenter dans la seconde ne fait qu'ajouter une
// écriture de plus à une pile qui déborde déjà : les deux boucles s'entretenaient
// l'une l'autre sans jamais laisser le quota respirer, et le combat restait
// planté plus d'une minute.
// On pose donc un coupe-circuit PARTAGÉ entre les deux fichiers (via window,
// comme modifierPartie l'est déjà pour monstres_ia.js) : quand ce document
// rend resource-exhausted, tout le monde — nous y compris, la prochaine fois
// qu'on repasse par ici — attend la fin de la pause avant de retenter quoi
// que ce soit dessus.
window.PAUSE_ECRITURE_PARTIE = window.PAUSE_ECRITURE_PARTIE || 0;

window.attendreCoupeCircuitPartie = async function() {
    const reste = window.PAUSE_ECRITURE_PARTIE - Date.now();
    if (reste > 0) await new Promise(r => setTimeout(r, reste));
};

// Une seconde de base, doublée à chaque essai, avec du hasard pour que deux
// postes ne relèvent pas le coupe-circuit à la même milliseconde.
function leverCoupeCircuitPartie(essai) {
    const pause = 1000 * Math.pow(2, essai - 1) + Math.floor(Math.random() * 400);
    window.PAUSE_ECRITURE_PARTIE = Date.now() + pause;
    return pause;
}

// LE QUOTA FIREBASE ÉPUISÉ, DIT À LA TABLE — PAS SEULEMENT À LA CONSOLE.
//
// Signalé en partie : « les joueurs ont choisi leurs compétences et le combat
// ne se lance pas ». La base répondait « Quota exceeded » : le quota gratuit du
// jour était parti, et Firestore refusait TOUTES les écritures. Les cartes
// semblaient retenues à l'écran (le volet se refermait, le deck se grisait),
// mais aucune n'arrivait dans la file — et rien ne le disait, sauf une ligne
// ⛔ dans une trace que personne ne lit sur iPad.
//
// Ce n'est pas une panne qu'on attend en retentant : le quota ne se recharge
// qu'une fois par jour, à minuit heure du Pacifique, soit 9 h à Paris. On le
// dit donc une fois, en clair, sur chaque écran, avec l'heure du retour.
window.estQuotaFirestore = function(e) {
    if (!e) return false;
    return e.code === "resource-exhausted"
        || /quota exceeded|resource[_ -]exhausted/i.test(String(e.message || e));
};
window.QUOTA_FIRESTORE_SIGNALE = false;
window.signalerQuotaFirestore = function(e) {
    if (!window.estQuotaFirestore(e)) return false;
    if (window.QUOTA_FIRESTORE_SIGNALE) return true;
    window.QUOTA_FIRESTORE_SIGNALE = true;
    if (typeof window.tracerCombat === "function") {
        window.tracerCombat("⛔", "QUOTA FIREBASE ÉPUISÉ", "plus aucune écriture ne passe avant la remise à zéro");
    }
    if (typeof document === "undefined" || document.getElementById("bandeau-quota-firestore")) return true;
    const bandeau = document.createElement("div");
    bandeau.id = "bandeau-quota-firestore";
    bandeau.style.cssText = "position:fixed; top:calc(12px + var(--marge-haute)); left:50%; transform:translateX(-50%);"
        + "z-index:2147483646; max-width:min(92vw, 720px); box-sizing:border-box;"
        + "padding:14px 48px 14px 18px; border-radius:10px;"
        + "background:rgba(60,8,8,0.96); border:2px solid #ff6b6b; color:#ffe9e9;"
        + "font-family:'Cinzel', serif; font-size:15px; line-height:1.45;"
        + "box-shadow:0 6px 24px rgba(0,0,0,0.7); pointer-events:auto;";
    bandeau.innerHTML = "<strong>⛔ La base du jeu a épuisé son quota gratuit du jour.</strong><br>"
        + "Plus rien ne peut être enregistré — cartes, déplacements, tours : le combat ne peut pas avancer. "
        + "Le quota se recharge chaque jour vers 9 h (heure de Paris).";
    const croix = document.createElement("button");
    croix.textContent = "✕";
    croix.setAttribute("aria-label", "Fermer");
    croix.style.cssText = "position:absolute; top:8px; right:8px; width:32px; height:32px;"
        + "background:transparent; border:1px solid #ffb4b4; color:#ffe9e9; border-radius:6px;"
        + "font-size:14px; cursor:pointer;";
    croix.onclick = () => bandeau.remove();
    bandeau.appendChild(croix);
    (document.body || document.documentElement).appendChild(bandeau);
    return true;
};

// modifierPartieOuEchec rend { ok, resultat, erreur } : `ok` faux veut dire que
// RIEN n'a été écrit, et que l'appelant doit s'en occuper — `erreur` dit pourquoi.
window.modifierPartieOuEchec = async function(modifier) {
    if (!window.ID_PARTIE_COURANTE) return { ok: false, resultat: null };
    const ESSAIS = 4;
    const partieRef = doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE);
    let derniere = null;
    for (let essai = 1; essai <= ESSAIS; essai++) {
        await window.attendreCoupeCircuitPartie();
        try {
            const resultat = await runTransaction(db, async (tx) => {
                const snap = await tx.get(partieRef);
                if (!snap.exists()) return null;
                const sortie = modifier(snap.data());
                if (!sortie) return null;
                if (sortie.maj) tx.update(partieRef, sortie.maj);
                return sortie.resultat !== undefined ? sortie.resultat : true;
            });
            return { ok: true, resultat };
        } catch (e) {
            derniere = e;
            if (e && e.code === "resource-exhausted") {
                // Gardé : des bancs extraient cette fonction seule, sans le reste.
                if (typeof window.signalerQuotaFirestore === "function") window.signalerQuotaFirestore(e);
                const pause = leverCoupeCircuitPartie(essai);
                if (typeof window.tracerCombat === "function") {
                    window.tracerCombat("⛔", `quota Firestore dépassé sur la partie (essai ${essai})`,
                                        `coupe-circuit levé ${pause} ms`);
                }
            } else if (essai < ESSAIS && typeof window.tracerCombat === "function") {
                const attente = 150 * Math.pow(2, essai - 1) + Math.floor(Math.random() * 120);
                window.tracerCombat("♻️", `écriture de la partie bousculée (essai ${essai})`,
                                    `on retente dans ${attente} ms`);
                await new Promise(r => setTimeout(r, attente));
            }
        }
    }
    console.error("Modification de la partie :", derniere);
    if (typeof window.tracerCombat === "function") {
        window.tracerCombat("❌", "écriture de la partie IMPOSSIBLE",
                            (derniere && derniere.code) || String(derniere));
    }
    return { ok: false, resultat: null, erreur: derniere };
};

window.modifierPartie = async function(modifier) {
    return (await window.modifierPartieOuEchec(modifier)).resultat;
};

// =========================================================================
//  IVALIS - MODULE DE COMBAT (INTERFACE DE BASE)
// =========================================================================

window.COMBAT_PERSOS_JOUEUR = [];

// =========================================================================
//  GESTION DU POPUP DE PRÉ-RENCONTRE
// =========================================================================

// DEUX ENCARTS (v278) : « Combat en cours », celui du récit de CETTE partie
// (combat_rp.js), et « Arène de combat », la fenêtre de combat telle qu'on la
// connaît. L'arène est fermée tant que le combat du récit n'est pas terminé :
// ils partagent le même plateau.
window.ouvrirPopupRencontre = function() {
    // (v388) En partie, dans le livre : les combats ont leur double page (grimoire_combats.js).
    if (window.GRIMOIRE_COMBATS && window.GRIMOIRE_COMBATS.ouvrir()) return;
    const modale = document.getElementById("modale-pre-combat");
    if (modale) {
        modale.style.display = "flex"; // Utilise flexbox pour centrer le contenu
    }
    if (typeof window.actualiserEncartsCombatRP === "function") window.actualiserEncartsCombatRP();
};

window.fermerPopupRencontre = function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const modale = document.getElementById("modale-pre-combat");
    if (modale) {
        modale.style.display = "none";
    }
};

window.validerPopupRencontre = async function() {
    if (typeof window.combatRPActif === "function" && window.combatRPActif()) return;
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    // 1. On ferme le popup
    window.fermerPopupRencontre();
    // 2. On lance l'interface de combat
    window.ouvrirCombat();

    // Reprendre une préparation interrompue entre les repères et les pions.
    // À l'ouverture le cache du plateau peut être encore vide. Vérifier la
    // sauvegarde avant de placer quoi que ce soit, uniquement sur ce poste.
    const id = window.ID_PARTIE_COURANTE;
    if (!id || !areneVideAPreparer()) return;
    try {
        const snap = await getDoc(doc(db, "Combat_VTT", id));
        if (snap.metadata?.fromCache || Object.keys(snap.data()?.Tokens || {}).length) return;
        if (id === window.ID_PARTIE_COURANTE && areneVideAPreparer()) {
            await window.deployerCombatApresReperes();
        }
    } catch (e) {
        console.error("Reprise du déploiement de l’arène :", e);
    }
};

function areneVideAPreparer() {
    const p = window.PARTIE_DATA;
    return document.getElementById("fenetre-combat")?.style.display === "block"
        && p && (p.Phase_Combat || "Preparation") === "Preparation"
        && !p.ID_Rencontre && !p.Nettoyage_Fin_Combat && !p.Reinitialisation_En_Cours
        && !window.combatRPActif?.() && !window.regimeDuJeu?.()?.etatPublie?.()
        && window.pointApparition("Allié") && window.pointApparition("Ennemi")
        && !Object.keys(window.TOKENS_VTT_DATA || {}).length;
}

window.COMBAT_INDEX_PERSO = 0;

window.ouvrirCombat = function() {
    // (v335) Le plateau (la carte, la grille, les pions) se prépare maintenant, pas avant.
    if (typeof window.assurerPlateauCombat === "function") window.assurerPlateauCombat();
    if (typeof window.fermerToutesLesFenetres === "function") {
        window.fermerToutesLesFenetres();
    }

    const menuNav = document.getElementById('menu-navigation-bas');
    if (menuNav) menuNav.style.display = 'none';

    const btnFermer = document.getElementById('btn-fermer-combat');
    if (btnFermer) btnFermer.style.display = 'block';

    const fenetreCombat = document.getElementById('fenetre-combat');
    if (fenetreCombat) fenetreCombat.style.display = 'block';

    // Aucune des scenes surveillees par cette veille n'est visible en combat : on la coupe
    if (typeof window.suspendreSynchroCanvas === "function") window.suspendreSynchroCanvas();

    // Annonce le tour actuel dès l'ouverture (Tour 1 au lancement)
    if (typeof window.verifierChangementTour === "function") {
        window.verifierChangementTour((window.PARTIE_DATA && window.PARTIE_DATA.Tour_Combat) || 1);
    }

    // On charge juste l'UI de gauche
    window.initialiserPersosCombat();
    // Le filet : toutes les deux secondes, l'écran se remet d'accord avec ce
    // que le poste a déjà reçu. Aucune requête réseau, aucun quota consommé.
    if (typeof window.demarrerTicAffichageCombat === "function") window.demarrerTicAffichageCombat();
    
    // Le plateau a déjà été chargé en arrière-plan, on s'assure juste qu'il est bien centré
    if (typeof window.centrerPlateau === "function") {
        window.centrerPlateau();
    }

    // Nouveau combat : les deux repères d'apparition manquent, on les demande.
    window.APPARITION_REPORTEE = false;
    if (typeof window.verifierPointsApparition === "function") window.verifierPointsApparition();

    // Le combat du récit en préparation : son voile d'attente et, en mode DEV,
    // la boîte de la grille (combat_rp.js).
    if (typeof window.actualiserCombatRPAffichage === "function") window.actualiserCombatRPAffichage();
};

window.fermerCombat = function() {
    if (typeof window.jouerSonSurvolParchemin === "function") {
        window.jouerSonSurvolParchemin();
    }
    if (typeof window.fermerMenusCoulissantsCombat === "function") {
        window.fermerMenusCoulissantsCombat();
    }
    // Désactive la gomme sans sauvegarder (le MJ doit valider via le losange)
    //
    // SANS SAUVEGARDER, MAIS SANS GARDER NON PLUS. Le pinceau reposé, les
    // cases peintes restaient dans la mémoire de CET appareil : invisibles
    // (un mur ne se dessine qu'outil en main ou œil d'or pressé), jamais
    // envoyées aux autres, mais bien réelles pour le calcul des chemins d'ici
    // — et pour le cerveau, s'il tourne sur ce poste. Des murs que seul le MJ
    // avait, que l'œil d'or des joueurs ne pouvait pas montrer, et qui
    // bloquaient pourtant leurs déplacements. On revient donc au terrain
    // enregistré : ce qui n'a pas été validé n'existe nulle part.
    const enregistre = window.TERRAIN_VTT_ENREGISTRE || { supprimees: [], murs: [], difficiles: [], spawns: [] };
    if (window.VTT_MODE_EFFACEMENT) {
        window.VTT_MODE_EFFACEMENT = false;
        isPaintingVTT = false;
        const btnGomme = document.getElementById("btn-gomme-vtt");
        if (btnGomme) btnGomme.classList.remove("actif");
        if (window.PLATEAU_VTT) window.appliquerTuilesSupprimees(enregistre.supprimees);
    }
    if (window.VTT_MODE_MURS) {
        window.VTT_MODE_MURS = false;
        isPaintingVTT = false;
        const btnMurs = document.getElementById("btn-murs-vtt");
        if (btnMurs) btnMurs.classList.remove("actif");
        if (window.PLATEAU_VTT) window.appliquerMurs(enregistre.murs);
    }
    if (window.VTT_MODE_DIFFICILE) {
        window.VTT_MODE_DIFFICILE = false;
        isPaintingVTT = false;
        const btnDifficile = document.getElementById("btn-difficile-vtt");
        if (btnDifficile) btnDifficile.classList.remove("actif");
        if (window.PLATEAU_VTT) window.appliquerTerrainDifficile(enregistre.difficiles);
    }
    if (window.VTT_MODE_SPAWN) {
        window.VTT_MODE_SPAWN = false;
        isPaintingVTT = false;
        const btnSpawn = document.getElementById("btn-spawn-vtt");
        if (btnSpawn) btnSpawn.classList.remove("actif");
        if (window.PLATEAU_VTT) window.appliquerSpawnEnnemis(enregistre.spawns || []);
    }
    if (typeof window.fermerToutesLesFenetres === "function") {
        window.fermerToutesLesFenetres();
    }

    if (typeof window.arreterPlacementApparition === "function") window.arreterPlacementApparition();

    // On quitte le combat : la veille redevient utile pour les autres scenes
    if (typeof window.arreterTicAffichageCombat === "function") window.arreterTicAffichageCombat();
    if (typeof window.reprendreSynchroCanvas === "function") window.reprendreSynchroCanvas();
};

// LES HÉROS D'UN POSTE, ET RIEN D'AUTRE.
//
// UNE ILLUSION N'EST PAS UN HÉROS, même si elle porte l'ID_Joueur de celui qui
// l'a lancée — et elle le porte à dessein : c'est ce qui permet d'effacer ses
// leurres avec lui. Mais le simple filtre « même joueur » la faisait entrer dans
// la liste des héros de ce poste, et comme elle n'est pas une créature non plus
// (estMonstre est faux sur un leurre), plus rien ne l'arrêtait : le bloc du
// héros basculait sur le leurre — son avatar, son nom, et ses jauges à 1 point
// de vie sur 1, sans énergie. Signalé en partie : « quand j'ai créé une
// illusion, l'avatar, le nom et les jauges ont changé au-dessus de mon bouton
// fin de tour ».
//
// Une illusion est un leurre posé sur le plateau : le moteur doit la voir dans
// PERSOS_PARTIE pour qu'on puisse la viser et la faire tomber, mais elle n'a de
// fiche à montrer nulle part. Une seule lecture répond donc à « qui sont mes
// héros ? », et tout ce qui se pose la question passe par elle.
// (v423) LE PILOTE DES COMBATS DE TEST (mode DEV). Nico : « en mode dev, dans les
// combats, deux flèches au niveau de l'avatar de notre perso, pour contrôler tous
// les tours des personnages joueurs : une seule personne peut lancer des combats
// de test. » Avec le mode développeur ET la case « Piloter tous les héros »
// (Paramètres > L'atelier), ce poste commande tous les héros joueurs de la partie :
// les trois questions « ce héros est-il à moi ? » (herosDuJoueur, commandeParMoi,
// estMonHerosCombat) répondent oui pour chacun — jamais pour une créature. Les
// demandes partent au nom du joueur du héros (posteDeLIntention), le cerveau les
// accepte donc comme s'il les avait envoyées lui-même.
// (v525) Un joueur qui commande plusieurs combattants (les PNJ qu'il a mis aux places de l'expédition) a les flèches
// du pilote : il choisit pour chacun, l'un après l'autre, et l'avatar suit celui dont c'est le tour.
window.commandePlusieurs = function() {
    return window.piloteCombat() || (window.COMBAT_PERSOS_JOUEUR || []).filter(h => h && !h.estMonstre && !h.estIllusion).length > 1;
};
window.piloteCombat = function() {
    try { return localStorage.getItem("ivalis_DEV_MODE") === "on" && localStorage.getItem("ivalis_PILOTE_COMBAT") === "on"; }
    catch (e) { return false; }
};
// Le joueur qui commande ce combattant : celui du héros ; pour un monstre possédé, celui du Maudit.
window.joueurQuiCommande = function(perso) {
    if (!perso) return "";
    if (perso.estMonstre) {
        const maudit = perso.possedePar ? (window.PERSOS_PARTIE || []).find(p => p && p.idPersonnage === perso.possedePar) : null;
        return (maudit && maudit.idJoueur) || "";
    }
    return perso.idJoueur || "";
};
// Le poste au nom duquel une demande part (regime_cerveau.js, demander).
window.posteDeLIntention = function(idActeur, poste) {
    if (!window.piloteCombat()) return poste;
    const perso = (window.PERSOS_PARTIE || []).find(p => p && p.idPersonnage === idActeur);
    return window.joueurQuiCommande(perso) || poste;
};
// Ce héros est-il commandé d'ici (pour les fenêtres d'après combat : blessures, butin) ?
window.estHerosDuPoste = function(perso, monId) {
    if (!perso || perso.estMonstre || perso.estIllusion) return false;
    if (window.piloteCombat() && perso.idJoueur) return true;
    const moi = monId || (() => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } })();
    return !!moi && perso.idJoueur === moi;
};

window.herosDuJoueur = function(idJoueur) {
    if (!idJoueur) return [];
    const persos = window.PERSOS_PARTIE || [];
    // (v423) Le pilote : tous les héros joueurs de la partie, les siens d'abord.
    const miens = (typeof window.piloteCombat === "function" && window.piloteCombat())
        ? persos.filter(p => p && p.idJoueur && p.actif !== false && !p.estMonstre && !p.estIllusion)
                .sort((a, b) => (a.idJoueur === idJoueur ? 0 : 1) - (b.idJoueur === idJoueur ? 0 : 1))
        : persos.filter(p => p && p.idJoueur === idJoueur && !p.estMonstre && !p.estIllusion);
    // (v364) LA POSSESSION DU MAUDIT : le monstre qu'un de mes héros possède se
    // joue d'ici, à sa place — le Maudit, inerte, sort de la liste.
    const idsMiens = new Set(miens.map(p => p.idPersonnage));
    const possedes = persos.filter(p => p && p.estMonstre && p.possedePar && idsMiens.has(p.possedePar));
    return [...miens.filter(p => !p.possede), ...possedes];
};

// (v364) Ce combattant est-il commandé depuis ce poste ? Le sien, ou le
// monstre que l'un de ses héros possède (la Possession du Maudit).
window.commandeParMoi = function(perso, monId) {
    if (!perso || !monId) return false;
    if (perso.idJoueur === monId) return true;
    // (v423) Le pilote commande tous les héros joueurs (et les monstres qu'ils possèdent).
    if ((typeof window.piloteCombat === "function" && window.piloteCombat()) && !!window.joueurQuiCommande(perso)) return true;
    if (!perso.possedePar) return false;
    const maudit = (window.PERSOS_PARTIE || []).find(p => p && p.idPersonnage === perso.possedePar);
    return !!maudit && maudit.idJoueur === monId;
};

window.initialiserPersosCombat = function() {
    const currentUserId = localStorage.getItem("ID_JOUEUR_COURANT");

    window.COMBAT_PERSOS_JOUEUR = window.herosDuJoueur(currentUserId);

    window.COMBAT_INDEX_PERSO = 0;
    window.afficherPersoCombatActuel();
};

// LES FLÈCHES ◄ ► ONT DISPARU AVEC LE PANNEAU, et changerPersoCombat avec
// elles : c'étaient ses deux seuls appelants. Un joueur n'aura bientôt plus
// qu'un personnage, et d'ici là c'est le premier de sa liste qui joue.

// (v423) ELLES REVIENNENT POUR LE PILOTE, ET POUR LUI SEUL : de part et d'autre de
// l'avatar du héros, elles font défiler les héros de la partie (le deck, les
// jauges, le nom et l'avatar suivent). En préparation, une compétence retenue
// passe d'elle-même au héros suivant qui n'a pas encore choisi ; en résolution,
// l'avatar suit le héros dont c'est le tour (et son pion est sélectionné).
function montrerHerosPilote(i) {
    const liste = window.COMBAT_PERSOS_JOUEUR || [];
    if (!liste[i]) return null;
    window.COMBAT_INDEX_PERSO = i;
    window.afficherPersoCombatActuel();
    if (typeof window.actualiserHudHeros === "function") window.actualiserHudHeros();
    return liste[i];
}
window.changerPersoCombat = function(sens) {
    const liste = window.COMBAT_PERSOS_JOUEUR || [];
    if (!window.commandePlusieurs() || liste.length < 2) return null;
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const h = montrerHerosPilote(((window.COMBAT_INDEX_PERSO || 0) + (sens < 0 ? -1 : 1) + liste.length) % liste.length);
    // En préparation, le deck du héros montré se rallume (s'il n'a pas encore choisi).
    const phase = (window.PARTIE_DATA || {}).Phase_Combat || "Preparation";
    if (h && phase === "Preparation" && !(window.PARTIE_DATA.File_Attente_Combat || []).some(x => x.idPersonnage === h.idPersonnage)
        && typeof window.rouvrirDeckApresEchec === "function") window.rouvrirDeckApresEchec();
    return h;
};
// La compétence d'un héros est retenue : au suivant qui n'a pas encore choisi.
window.piloteHerosSuivant = function(file) {
    const liste = window.COMBAT_PERSOS_JOUEUR || [];
    if (!window.commandePlusieurs() || liste.length < 2) return null;
    const choisis = new Set((file || (window.PARTIE_DATA || {}).File_Attente_Combat || []).map(x => x && x.idPersonnage));
    const depuis = window.COMBAT_INDEX_PERSO || 0;
    for (let k = 1; k < liste.length; k++) {
        const j = (depuis + k) % liste.length, h = liste[j];
        if (!h || choisis.has(h.idPersonnage) || h.possede) continue;
        if (typeof window.herosATerre === "function" && window.herosATerre(h.idPersonnage)) continue;
        montrerHerosPilote(j);
        if (typeof window.rouvrirDeckApresEchec === "function") window.rouvrirDeckApresEchec();
        if (typeof window.tracerCombat === "function") window.tracerCombat("🎮", `pilote : au tour de ${h.prenom || h.idPersonnage} de choisir`);
        return h;
    }
    return null;
};
// En résolution, l'avatar suit le héros dont c'est le tour — une fois par tour :
// les flèches restent libres de regarder ailleurs ensuite.
let tourSuiviParLePilote = "";
window.suivreLeHerosDuTour = function() {
    if (!window.commandePlusieurs()) { tourSuiviParLePilote = ""; return null; }
    const partie = window.PARTIE_DATA || {};
    if ((partie.Phase_Combat || "Preparation") !== "Resolution") { tourSuiviParLePilote = ""; return null; }
    const tete = (partie.File_Attente_Combat || [])[0];
    const liste = window.COMBAT_PERSOS_JOUEUR || [];
    const i = tete ? liste.findIndex(h => h && h.idPersonnage === tete.idPersonnage) : -1;
    if (i < 0) return null;
    const cle = `${partie.Tour_Combat || 0}|${tete.idPersonnage}|${(partie.File_Attente_Combat || []).length}`;
    if (cle === tourSuiviParLePilote) return null;
    tourSuiviParLePilote = cle;
    const h = i !== window.COMBAT_INDEX_PERSO ? montrerHerosPilote(i) : liste[i];
    // Son pion est sélectionné : il n'y a plus qu'à tracer son chemin.
    if (window.TOKEN_SELECTIONNE !== tete.idPersonnage && (window.TOKENS_VTT_DATA || {})[tete.idPersonnage]) {
        window.TOKEN_SELECTIONNE = tete.idPersonnage;
        if (typeof window.appliquerTokensVTT === "function") window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
    }
    return h;
};
// Les deux flèches, de part et d'autre de l'avatar (bandeau du bas à droite).
window.actualiserFlechesPilote = function() {
    const hote = document.getElementById("combat-hud-bas-droite");
    let bloc = document.getElementById("pilote-fleches");
    const liste = window.COMBAT_PERSOS_JOUEUR || [];
    const voulu = !!hote && window.commandePlusieurs() && liste.length > 1;
    if (!voulu) { if (bloc) bloc.style.display = "none"; return false; }
    if (!bloc) {
        bloc = document.createElement("div");
        bloc.id = "pilote-fleches";
        bloc.innerHTML = `<button type="button" class="fleche-pilote gauche" aria-label="Héros précédent" onclick="event.stopPropagation(); window.changerPersoCombat(-1)">◄</button>`
            + `<button type="button" class="fleche-pilote droite" aria-label="Héros suivant" onclick="event.stopPropagation(); window.changerPersoCombat(1)">►</button>`
            + `<span class="rang-pilote"></span>`;
        hote.appendChild(bloc);
    }
    bloc.style.display = "block";
    const rang = bloc.querySelector(".rang-pilote");
    const texte = `${window.piloteCombat() ? "Pilote" : "Personnage"} ${Math.min(liste.length, (window.COMBAT_INDEX_PERSO || 0) + 1)}/${liste.length}`;
    if (rang.textContent !== texte) rang.textContent = texte;
    // Calées sur le nom du héros, posé sur son avatar : l'anneau touche le bord
    // droit de l'écran, il n'y a pas la place d'une flèche à sa droite.
    const nom = document.getElementById("hud-nom-heros-texte") || document.getElementById("hud-nom-heros");
    const anneau = document.getElementById("hud-anneau-boite");
    const ref = (nom && nom.getBoundingClientRect().width > 0) ? nom : anneau;
    const r = ref ? ref.getBoundingClientRect() : null, h = hote.getBoundingClientRect();
    if (r && r.width > 0) {
        const milieu = Math.round(r.top + r.height / 2 - h.top);
        const g = bloc.querySelector(".gauche"), d = bloc.querySelector(".droite");
        g.style.left = Math.round(Math.max(4 - h.left, r.left - h.left - 46)) + "px"; g.style.top = milieu + "px";
        d.style.left = Math.round(Math.min(window.innerWidth - h.left - 44, r.right - h.left + 6)) + "px"; d.style.top = milieu + "px";
        rang.style.left = Math.round(r.left - h.left + r.width / 2) + "px"; rang.style.top = Math.round(r.top - h.top - 28) + "px";
    }
    return true;
};
// La case des Paramètres (et un combat déjà ouvert se recompose aussitôt).
window.basculerPiloteCombat = function(oui) {
    try { localStorage.setItem("ivalis_PILOTE_COMBAT", oui ? "on" : "off"); } catch (e) {}
    if (document.getElementById("fenetre-combat")?.style.display === "block" && typeof window.initialiserPersosCombat === "function") {
        window.initialiserPersosCombat();
        if (typeof window.actualiserHudHeros === "function") window.actualiserHudHeros();
    }
    window.actualiserFlechesPilote();
};

window.afficherPersoCombatActuel = function() {
    const liste = document.getElementById("combat-liste-competences");

    if (window.COMBAT_PERSOS_JOUEUR.length === 0) {
        if (liste) liste.innerHTML = "";
        return;
    }

    const persoActuel = window.COMBAT_PERSOS_JOUEUR[window.COMBAT_INDEX_PERSO];
    if (!persoActuel) return;

    window.chargerCompetencesCombat(persoActuel.idPersonnage, persoActuel.couleur);

    if (typeof window.actualiserBoutonFinTour === "function") window.actualiserBoutonFinTour();
    window.actualiserEtatCarteCombat();
};

// =========================================================================
//  CHARGEMENT ET AFFICHAGE DU DECK (ZÉRO LATENCE)
// =========================================================================

// =========================================================================
//  LE VOLET DES COMPÉTENCES
// =========================================================================
//  Les bannières pendaient en permanence dans le panneau latéral gauche. Elles
//  pendent maintenant d'une lanière de cuir qui descend du haut de l'écran
//  quand on la demande, et remonte hors champ le reste du temps : le plateau
//  reste dégagé pour viser et se déplacer.
//
//  LES BANNIÈRES NE BOUGENT PAS D'UN PIXEL, et c'est volontaire : on DÉMÉNAGE
//  l'élément `combat-liste-competences` au lieu d'en fabriquer un second. Tout
//  ce qui le peuple (chargerCompetencesCombat), le lit (les boîtes de clic, les
//  aperçus de carte) ou l'écoute continue de marcher sans rien savoir du volet.
//  Deux listes concurrentes, elles, auraient divergé au premier tour.
window.VOLET_COMPETENCES_OUVERT = false;

// LA CARTE EST RETENUE : LE VOLET S'EN VA EN ENTIER.
//
// Quand un joueur retenait sa carte, on faisait simplement passer le deck à
// l'opacité zéro. Du temps du panneau latéral, c'était tout ce qu'il y avait à
// faire. Avec le volet, ça donnait une scène bancale : les bannières
// s'évaporaient et la lanière de cuir restait pendue là, toute seule, sans rien
// au bout.
//
// Le volet remonte donc entièrement, avec son animation. Et les bannières
// dessous passent en « verrouillé » (grisées, éteintes) plutôt qu'invisibles :
// si le joueur rouvre le volet, il voit son deck, et il voit qu'il est fermé.
window.rangerDeckApresChoix = function() {
    const deck = document.getElementById("combat-liste-competences");
    if (deck) {
        deck.style.transition = "opacity 0.3s ease, filter 0.3s ease";
        deck.style.opacity = "0.4";
        deck.style.filter = "grayscale(100%)";
        deck.style.pointerEvents = "none";
    }
    if (typeof window.fermerVoletCompetences === "function") window.fermerVoletCompetences();
};

// Le pendant exact, pour les chemins qui rendent la main au joueur (une erreur
// réseau, un tour qui recommence) : le deck se rallume et le volet redescend.
window.rouvrirDeckApresEchec = function() {
    const deck = document.getElementById("combat-liste-competences");
    if (deck) {
        deck.style.opacity = "1";
        deck.style.filter = "none";
        deck.style.pointerEvents = "auto";
    }
    if (typeof window.toggleVoletCompetences === "function") window.toggleVoletCompetences(true);
};

// Le déménagement n'a lieu qu'une fois, et seulement si les deux éléments sont
// là : une page à moitié chargée ne doit pas perdre la liste en route.
//
// Posée sur `window` À DESSEIN. C'est chargerCompetencesCombat qui l'appelle, et
// plusieurs bancs extraient cette fonction-là de combat.js PAR SON NOM pour la
// faire tourner seule. Une fonction locale les aurait fait mourir sur un
// ReferenceError — c'est arrivé trois fois déjà, avec trois voisines
// différentes. Sur `window` et appelée avec sa garde, elle se contente de ne
// rien faire là où le volet n'existe pas.
window.installerVoletCompetences = function() {
    window.calerVoletReplie();
    const hote = document.getElementById("volet-bannieres");
    const liste = document.getElementById("combat-liste-competences");
    if (!hote || !liste || liste.parentNode === hote) return !!hote;
    hote.appendChild(liste);
    // Dans le panneau, la liste était posée par le flux ; ici elle occupe toute
    // la largeur de son hôte, qui est calé sur son ancienne place.
    liste.style.marginTop = "0px";
    liste.style.paddingLeft = "0px";
    return true;
};

// LA POINTE DE LA LANIÈRE DÉPASSE, ET C'EST ELLE QU'ON TIRE.
//
// Le volet remontait ENTIÈREMENT hors champ : rien ne disait plus qu'il
// existait, et le seul moyen de le rappeler était le petit bouton rond du
// bandeau. On laisse donc pendre le bout de la lanière en haut de l'écran —
// c'est un objet qu'on tire, pas un menu qu'on ouvre.
//
// COMBIEN FAUT-IL REMONTER ? Ça ne peut pas s'écrire en dur. La lanière est une
// image dont on ne fixe que la LARGEUR : sa hauteur dépend de ses proportions,
// et un chiffre écrit ici serait faux le jour où l'image change. On la mesure
// donc, et on en déduit le décalage : remonter tout sauf la pointe.
//
// Le résultat est posé en variable CSS parce que c'est une ANIMATION qui s'en
// sert, avec ses rebonds — et une animation ne se calcule pas en JavaScript
// sans perdre justement ces rebonds. La valeur de repli d'origine (-115%) reste
// écrite comme secours dans la feuille de style : un moteur qui ne saurait pas
// lire une variable dans une image-clé retrouverait l'ancien comportement au
// lieu d'un volet coincé à mi-hauteur.
// 26 px, c'était la longueur d'un ongle : sur l'iPad de Nico, on ne voyait
// presque rien pendre, et personne n'avait l'idée de tirer dessus. On en a
// laissé pendre presque trois fois plus, puis encore un peu plus — de quoi
// reconnaître un bout de cuir à l'autre bout de la table, sans pour autant
// montrer les bannières.
// (v508) LA PAGE DE PARCHEMIN. Nico : « à la place de la lanière de cuir, faire dépasser un peu une page de parchemin ;
// quand on clique dessus, elle glisse vers la droite, juste ce qu'il faut pour faire apparaître les bannières ».
// (v509) Nico : « fais plutôt dépasser un coin de la feuille quand elle est repliée, vers le tiers bas du bord gauche de
// l'écran. La feuille s'ouvre en glissant un peu en biais, et s'arrête en hauteur quand la dernière bannière est visible :
// s'il n'y a pas beaucoup de bannières, elle ne va pas jusqu'en haut. Dépliée, un tout petit peu pas droite. »
// Repliée, la feuille est penchée (ANGLE_VOLET_REPLIE) : son coin haut droit est le seul point qui dépasse de l'écran,
// ses deux bords s'en éloignent. On calcule où poser la feuille pour que ce coin tombe là où on le veut.
window.POINTE_LANIERE_VISIBLE = 44;          // ce qui dépasse du coin, en pixels d'écran
window.HAUTEUR_COIN_VOLET = 0.5;             // (v512) le coin, au milieu du bord gauche (0,66 en v509)
window.ANGLE_VOLET_REPLIE = 16;              // en degrés
window.ANGLE_VOLET_OUVERT = -1.2;            // « un tout petit peu pas droite, mais léger »
window.calerVoletReplie = function() {
    const contenu = document.getElementById("volet-contenu");
    const page = document.getElementById("volet-laniere");
    const hote = document.getElementById("volet-bannieres");
    if (!contenu || !page) return false;
    const L = contenu.offsetWidth, P = contenu.offsetHeight;
    if (L <= 0 || P <= 0) return false;
    const H = window.innerHeight || document.documentElement.clientHeight || P;
    const marge = 14;

    // REPLIÉE : le coin haut droit, tourné autour du centre de la feuille, posé au bord gauche aux deux tiers.
    const t = window.ANGLE_VOLET_REPLIE * Math.PI / 180;
    const coinX = (L / 2) * Math.cos(t) + (P / 2) * Math.sin(t);
    const coinY = (L / 2) * Math.sin(t) - (P / 2) * Math.cos(t);
    const xReplie = window.POINTE_LANIERE_VISIBLE - L / 2 - coinX;
    const yReplie = H * window.HAUTEUR_COIN_VOLET - P / 2 - coinY;

    // OUVERTE : assez haut pour que la dernière bannière se voie, pas plus. Trop de bannières pour l'écran : elle monte
    // jusqu'en haut et la liste défile.
    let yOuvert = marge;
    if (hote) {
        const liste = document.getElementById("combat-liste-competences");
        const haut = hote.offsetTop;
        const place = Math.max(80, Math.min(P - haut - 24, H - 2 * marge - haut - 16));
        hote.style.maxHeight = Math.round(place) + "px";
        const hauteurListe = liste ? liste.scrollHeight : hote.scrollHeight;
        // Elles tiennent : juste assez haut. Elles ne tiennent pas (la liste défile) : tout en haut.
        yOuvert = hauteurListe > place ? marge : Math.max(marge, H - marge - 16 - (haut + hauteurListe));
        // Jamais plus bas que là où dépassait son coin.
        yOuvert = Math.min(yOuvert, Math.max(marge, H * window.HAUTEUR_COIN_VOLET - 40));
    }

    contenu.style.setProperty("--volet-x-replie", Math.round(xReplie) + "px");
    contenu.style.setProperty("--volet-y-replie", Math.round(yReplie) + "px");
    contenu.style.setProperty("--volet-rot-replie", window.ANGLE_VOLET_REPLIE + "deg");
    contenu.style.setProperty("--volet-y-ouvert", Math.round(yOuvert) + "px");
    contenu.style.setProperty("--volet-rot-ouvert", window.ANGLE_VOLET_OUVERT + "deg");
    window.VOLET_Y_OUVERT = yOuvert;
    return true;
};
if (typeof window !== "undefined" && !window.__VOLET_REDIMENSION) {
    window.__VOLET_REDIMENSION = true;
    window.addEventListener("resize", () => { if (typeof window.calerVoletReplie === "function") window.calerVoletReplie(); });
}

// LE REPOS LONG SE CHOISIT COMME UNE CARTE. Pas de carte en grand — il n'a
// aucun effet à détailler : un petit encart dit ce qu'il rend, avec la jauge
// d'énergie (afficherApercuReposLong, competences.js) — et le même geste : on le retient, le bouton fin
// de tour passe sur « choisir compétence », et c'est lui qui l'envoie.
window.choisirReposLongDansVolet = function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (typeof window.masquerApercuCarteHD === "function") window.masquerApercuCarteHD();

    document.querySelectorAll(".banniere-carte-combat").forEach(el => { el.dataset.actif = "false"; });
    const banniere = document.getElementById("combat-carte-REPOS_LONG");
    if (banniere) banniere.dataset.actif = "true";

    // Le repos ne coûte rien : la jauge d'énergie ne montre aucune réserve.
    window.COUT_COMPETENCE_SELECTIONNEE = 0;
    if (typeof window.mettreAJourJaugeFatigue === "function") window.mettreAJourJaugeFatigue(0);

    // À la place de la carte : l'encart du repos, et l'énergie qu'il rendra.
    if (typeof window.afficherApercuReposLong === "function") {
        window.afficherApercuReposLong((window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO]);
    }

    window.CARTE_APERCU = { idCarte: "REPOS_LONG", choisissable: true };
    if (typeof window.actualiserBoutonFinTour === "function") window.actualiserBoutonFinTour();
};

window.toggleVoletCompetences = function(forcer) {
    const contenu = document.getElementById("volet-contenu");
    if (!contenu || !window.installerVoletCompetences()) return;

    const ouvrir = (forcer === undefined) ? !window.VOLET_COMPETENCES_OUVERT : !!forcer;
    if (ouvrir === window.VOLET_COMPETENCES_OUVERT) return;
    window.VOLET_COMPETENCES_OUVERT = ouvrir;

    // LE SON APRÈS LES GARDES, ET PAS AVANT. Le volet est désormais refermé par
    // du code autant que par un doigt — un choix de carte, un ciblage, un
    // déplacement, et chaque rafraîchissement qui repasse par là. En tête de
    // fonction, le clic retentissait à chaque appel, même quand le volet était
    // déjà replié et qu'il n'y avait rien à animer.
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    contenu.classList.remove("volet-ouvre", "volet-ferme");
    // Une animation relancée sur le même élément ne rejoue pas toute seule : il
    // faut que le navigateur reprenne son souffle entre les deux classes.
    void contenu.offsetWidth;
    contenu.classList.add(ouvrir ? "volet-ouvre" : "volet-ferme");

    // Replié, le volet ne doit rien intercepter : il couvre tout le flanc
    // gauche de l'écran, y compris le plateau qu'on veut cliquer.
    const bannieres = document.getElementById("volet-bannieres");
    if (bannieres) bannieres.style.pointerEvents = ouvrir ? "auto" : "none";

    // (v508) LA PAGE se touche ouverte comme repliée (elle glisse et revient) ; les bannières, posées dessus,
    // prennent leurs clics avant elle.
    const laniere = document.getElementById("volet-laniere");
    if (laniere) laniere.style.pointerEvents = "auto";
    if (!ouvrir && typeof window.rentrerPostitsCompetence === "function") window.rentrerPostitsCompetence();

    // En se refermant, il emporte l'aperçu de carte ouvert : sinon la carte
    // reste seule au milieu de l'écran, sans la bannière qui l'a appelée.
    if (!ouvrir && window.CARTE_EN_APERCU && typeof window.masquerApercuCarteHD === "function") {
        window.masquerApercuCarteHD();
    }
};

// =========================================================================
//  (v508) LE POST-IT DE LA COMPÉTENCE
// =========================================================================
//  Nico : « au survol de la souris, ou quand on clique dessus sur iPad, ça fait sortir un post-it, légèrement pas
//  trop droit, avec dessiné dessus la compétence (comme dans la fiche personnage). Quand un autre est pointé ou
//  sélectionné, il sort direct, décalé en hauteur, et l'autre en dessous rentre vers la gauche. »
//  Le post-it sort de sous la page, à la hauteur de sa bannière ; la carte est celle de la fiche (corpsDeCarte).
//  Au doigt, le premier toucher montre le post-it, le second choisit la compétence ; à la souris, le survol montre
//  et le clic choisit, comme avant.
window.POSTIT_COMPETENCE = null;   // l'id de la compétence dont le post-it est sorti

window.rentrerPostitsCompetence = function(sauf) {
    document.querySelectorAll(".postit-competence:not(.rentre)").forEach(el => {
        if (sauf && el === sauf) return;
        el.classList.add("rentre");
        setTimeout(() => el.remove(), 450);
    });
    if (!sauf) window.POSTIT_COMPETENCE = null;
};

function corpsPostitCompetence(idCarte) {
    if (idCarte === "REPOS_LONG") {
        return `<div class="carte-encre deja-ecrite postit-repos"><div class="carte-entete"><span class="carte-init">⏳</span><span class="carte-titre">Repos long</span></div>
            <p class="carte-note">Pas de technique ce tour-ci : le héros reprend son souffle et récupère de l'énergie.</p></div>`;
    }
    const data = (window.COMPETENCES_CACHE || {})[idCarte];
    const F = window.GRIMOIRE_FICHES || {};
    if (!data || typeof F.corpsDeCarte !== "function") return "";
    return `<div class="carte-encre deja-ecrite">${F.corpsDeCarte(data, combattantCourant(), "postit-" + idCarte)}</div>`;
}

window.montrerPostitCompetence = function(idCarte) {
    if (!window.VOLET_COMPETENCES_OUVERT) return null;
    if (window.POSTIT_COMPETENCE === idCarte && document.querySelector(".postit-competence:not(.rentre)")) {
        return document.querySelector(".postit-competence:not(.rentre)");
    }
    const contenu = document.getElementById("volet-contenu");
    const page = document.getElementById("volet-laniere");
    const banniere = document.getElementById("combat-carte-" + idCarte);
    const corps = corpsPostitCompetence(idCarte);
    if (!contenu || !page || !banniere || !corps) return null;

    const postit = document.createElement("div");
    postit.className = "postit-competence page-fiches";
    postit.dataset.carte = idCarte;
    // Légèrement pas droit : jamais deux fois le même penché.
    const penche = (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 2.3);
    postit.style.setProperty("--penche", penche.toFixed(2) + "deg");
    postit.innerHTML = corps;
    contenu.appendChild(postit);

    // À la hauteur de sa bannière, sur la feuille (il la suit : il vit dedans, penché avec elle), sans sortir de
    // l'écran : (v509) la feuille ouverte n'est pas toujours en haut, on la sait décalée de VOLET_Y_OUVERT.
    let hautBanniere = 0;
    for (let el = banniere; el && el !== contenu; el = el.offsetParent) hautBanniere += el.offsetTop - (el.offsetParent && el.offsetParent !== contenu ? el.offsetParent.scrollTop : 0);
    const hauteur = postit.offsetHeight || 0;
    const decalage = Number(window.VOLET_Y_OUVERT) || 0;
    const ecran = window.innerHeight || contenu.offsetHeight;
    let haut = hautBanniere - 18;
    haut = Math.max(8 - decalage, Math.min(haut, ecran - 12 - decalage - hauteur));
    postit.style.top = Math.round(haut) + "px";
    postit.style.left = Math.round(page.offsetWidth - 26) + "px";

    window.rentrerPostitsCompetence(postit);
    window.POSTIT_COMPETENCE = idCarte;
    void postit.offsetWidth;
    postit.classList.add("sorti");
    return postit;
};

window.survolBanniereCombat = function(idCarte, dedans) {
    const banniere = document.getElementById("combat-carte-" + idCarte);
    if (banniere) banniere.classList.toggle("survolee", !!dedans);
    // Au doigt, le survol simulé ne compte pas : c'est le toucher qui décide (clicBanniereCombat).
    if (window.DERNIER_POINTEUR_TACTILE) return;
    if (dedans) { window.montrerPostitCompetence(idCarte); return; }
    // La souris quitte les bannières : le post-it rentre (sauf si elle est déjà sur une autre).
    setTimeout(() => {
        if (window.POSTIT_COMPETENCE === idCarte && !document.querySelector(".banniere-carte-combat.survolee")) window.rentrerPostitsCompetence();
    }, 350);
};

window.clicBanniereCombat = function(event, idCarte) {
    const tactile = !!window.DERNIER_POINTEUR_TACTILE;
    // Premier toucher : le post-it. Le second (post-it déjà sorti) : le choix.
    if (tactile && window.POSTIT_COMPETENCE !== idCarte) {
        window.montrerPostitCompetence(idCarte);
        return;
    }
    if (idCarte === "REPOS_LONG") window.choisirReposLongDansVolet();
    else window.gererClicCarteCombat(idCarte);
};

// Le doigt ou la souris : le dernier pointeur posé sur l'écran le dit (un iPad avec souris est une souris).
if (typeof document !== "undefined" && !window.__POINTEUR_COMBAT_SUIVI) {
    window.__POINTEUR_COMBAT_SUIVI = true;
    document.addEventListener("pointerdown", (e) => { window.DERNIER_POINTEUR_TACTILE = e.pointerType === "touch" || e.pointerType === "pen"; }, true);
}

// LE VOLET S'EFFACE DEVANT LE JEU. Dès qu'on vise une cible ou qu'on trace un
// chemin, le plateau doit être libre : la lanière remonte d'elle-même, et le
// clic suivant sur la carte est un clic de ciblage, pas une fermeture.
window.fermerVoletCompetences = function() {
    if (!window.VOLET_COMPETENCES_OUVERT) return;
    window.toggleVoletCompetences(false);
};

// =========================================================================
//  LE RETOUR ARRIÈRE DE L'ORACLE, EN PRÉPARATION
// =========================================================================
//  Choisir « Retour arrière » ne remplit pas la file : l'Oracle doit ensuite
//  choisir la compétence qui suivra son repos. Entre les deux, le repos à venir
//  compte déjà dans ce qu'il peut se payer (une compétence trop chère avant le
//  repos redevient abordable). La file reçoit la compétence, marquée
//  `retourArriere` ; le cerveau fera le repos au début de son tour.
window.RETOUR_ARRIERE_EN_ATTENTE = null;   // l'id du héros qui l'a choisi
window.retourArriereEnAttente = function(perso) {
    if (!perso || !perso.idPersonnage || window.RETOUR_ARRIERE_EN_ATTENTE !== perso.idPersonnage) return false;
    return ((window.PARTIE_DATA || {}).Phase_Combat || "Preparation") === "Preparation";
};
window.bonusRetourArriere = function(perso) {
    if (!window.retourArriereEnAttente(perso) || typeof window.gainReposLong !== "function") return 0;
    return window.gainReposLong(perso);
};
// =========================================================================
//  LA RÉSERVE MAINTENUE, EN PRÉPARATION (v347)
// =========================================================================
//  Une technique maintenue (le Rempart du Protecteur : RESERVES_TECHNIQUES,
//  moteur_pur.js) bloque sa part d'énergie pour la manche : ni carte ni pas ne
//  peut la dépenser, et elle est consommée en fin de manche. Le bouton
//  « Relâcher » du volet l'arrête : choisi en préparation, il part avec la
//  carte du héros dans la file (`relacher`), et le cerveau l'applique à
//  l'ouverture de la manche — d'ici là, la part n'est déjà plus bloquée.
window.RELACHES_EN_ATTENTE = window.RELACHES_EN_ATTENTE || {};   // id du héros → [ids des techniques]
const enPreparation = () => ((window.PARTIE_DATA || {}).Phase_Combat || "Preparation") === "Preparation";
window.techniquesMaintenues = function(perso) {
    return ((perso && perso.Etats_Alteres) || []).filter(e => e && e.maintien && (parseInt(e.duree) || 0) > 0);
};
window.relacheEnAttente = function(perso, idCarte) {
    if (!perso || !enPreparation()) return false;
    if (window.techniquesMaintenues(perso).some(e => e.maintien === idCarte && e.sansRelache)) return false;
    return (window.RELACHES_EN_ATTENTE[perso.idPersonnage] || []).includes(idCarte);
};
// La part bloquée dans sa jauge pour cette manche.
window.reserveMaintenueBloquee = function(perso) {
    return window.techniquesMaintenues(perso)
        .filter(e => !e.differee && !window.relacheEnAttente(perso, e.maintien))
        .reduce((t, e) => t + (parseInt(e.reserve) || 0), 0);
};
window.basculerRelacher = function(idPersonnage, idCarte) {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!enPreparation()) return;
    const liste = window.RELACHES_EN_ATTENTE[idPersonnage] || [];
    window.RELACHES_EN_ATTENTE[idPersonnage] = liste.includes(idCarte) ? liste.filter(x => x !== idCarte) : [...liste, idCarte];
    window.chargerCompetencesCombat(idPersonnage, window.COULEUR_PERSO_COURANT);
    window.mettreAJourJaugeFatigue(0);
    // Sa carte est déjà dans la file : l'entrée suit le choix.
    const perso = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idPersonnage);
    if (perso && ((window.PARTIE_DATA || {}).File_Attente_Combat || []).some(i => i.idPersonnage === idPersonnage)
        && typeof window.modifierPartieOuEchec === "function") {
        window.modifierPartieOuEchec((data) => {
            const file = (data.File_Attente_Combat || []).map(i => {
                if (i.idPersonnage !== idPersonnage) return i;
                const { relacher, ...reste } = i;
                return { ...reste, ...relachesDe(perso) };
            });
            return { maj: { File_Attente_Combat: file } };
        }).catch(e => console.warn("Relâcher :", e));
    }
};
// Ce que l'entrée de file emporte : les techniques à relâcher.
const relachesDe = (perso) => {
    const liste = (window.RELACHES_EN_ATTENTE[perso && perso.idPersonnage] || [])
        .filter(id => window.techniquesMaintenues(perso).some(e => e.maintien === id && !e.sansRelache));
    return liste.length ? { relacher: liste } : {};
};

// L'énergie avec laquelle ce héros choisit sa compétence.
window.fatiguePourChoisir = function(perso) {
    if (!perso) return window.COMBAT_FATIGUE_ACTUELLE || 0;
    const max = typeof window.fatigueMaxCombattant === "function" ? window.fatigueMaxCombattant(perso) : 100;
    const actuelle = perso.fatigueActuelle !== undefined ? (parseInt(perso.fatigueActuelle) || 0) : max;
    return actuelle + window.bonusRetourArriere(perso) - window.reserveMaintenueBloquee(perso);
};

window.chargerCompetencesCombat = function(idPersonnage, couleur) {
    // LE DÉMÉNAGEMENT SE FAIT AVANT LE REMPLISSAGE, jamais après. Sans cette
    // ligne, les bannières restaient dans le panneau latéral jusqu'au premier
    // clic sur le bouton du volet — visibles là où elles ne doivent plus être,
    // et absentes du volet qu'on vient d'ouvrir.
    if (typeof window.installerVoletCompetences === "function") window.installerVoletCompetences();
    const listeDiv = document.getElementById("combat-liste-competences");
    
    try {
        const persoActuel = window.PERSOS_PARTIE.find(p => p.idPersonnage === idPersonnage);
        if (!persoActuel) return;
        
        window.COMBAT_FATIGUE_MAX = window.fatigueMaxCombattant(persoActuel);
        window.COMBAT_FATIGUE_ACTUELLE = persoActuel.fatigueActuelle !== undefined ? parseInt(persoActuel.fatigueActuelle) : window.COMBAT_FATIGUE_MAX;
        
        window.COMBAT_PV_MAX = ((window.pvMaxCombattant ? window.pvMaxCombattant(persoActuel) : (parseInt(persoActuel.PV_Max) || 0) + (parseInt(persoActuel.Dev_Mod_PV) || 0)) || 1);
        window.COMBAT_PV_ACTUELS = persoActuel.PV_Actuels !== undefined ? parseInt(persoActuel.PV_Actuels) : window.COMBAT_PV_MAX;

        window.mettreAJourJaugeFatigue(0);
        window.mettreAJourJaugePV();

        // (v364) Un monstre possédé : ses propres compétences forment son deck.
        const deck = persoActuel.deckEquipe
            || (persoActuel.possedePar ? Object.keys((window.CACHE_COMPETENCES_GLOBAL || {})[idPersonnage] || {}) : []);
        // Les techniques de classe (Hoplite) s'ajoutent au deck, hors limite.
        const techniquesClasse = typeof window.techniquesDeClasse === "function"
            ? window.techniquesDeClasse(persoActuel) : [];

        if (deck.length === 0 && techniquesClasse.length === 0) {
            listeDiv.innerHTML = "<div style='color:#a89f91; font-family: Almendra, serif; font-size:16px; margin-top: 10px; font-style: italic;'>Aucune compétence mémorisée.</div>";
            return;
        }

        const competencesDuPerso = window.CACHE_COMPETENCES_GLOBAL[idPersonnage] || {};
        let competencesToRender = [];
        
        if (!window.COMPETENCES_CACHE) window.COMPETENCES_CACHE = {};

        deck.forEach(idCarte => {
            if (competencesDuPerso[idCarte]) {
                const data = competencesDuPerso[idCarte];
                window.COMPETENCES_CACHE[idCarte] = data; 
                competencesToRender.push({ id: idCarte, data: data });
            }
        });

        competencesToRender.sort((a, b) => (b.data.Initiative || 0) - (a.data.Initiative || 0));
        window.COULEUR_PERSO_COURANT = couleur || "#4a1c1c";

        let htmlDeck = "";
        // (v347) LES TECHNIQUES MAINTENUES : leur réserve, et « Relâcher ».
        window.techniquesMaintenues(persoActuel).forEach(e => {
            const relache = window.relacheEnAttente(persoActuel, e.maintien);
            const bloque = !e.differee && !relache;
            const nom = String(e.nom || "").replace(/[<>&"]/g, "");
            const idC = String(e.maintien).replace(/[^A-Z0-9_]/gi, "");
            htmlDeck += `<div class="encart-maintien${relache ? " relache" : ""}" data-maintien="${idC}" title="${String(e.desc || "").replace(/"/g, "&quot;")}">
                <span class="maintien-nom">${/Nuée/.test(nom) ? "🦇" : /Prise en charge/.test(nom) ? "✚" : /sursis/i.test(nom) ? "💀" : /Anti-magie/.test(nom) ? "💠" : /Désintégration/.test(nom) ? "⚡" : /Possession/.test(nom) ? "👁️" : "🏰"} ${nom}</span>
                <span class="maintien-reserve">${relache ? "relâché à la prochaine manche" : bloque ? `⚡ ${parseInt(e.reserve) || 0} bloqués (pas dépensés)` : `⚡ ${parseInt(e.reserve) || 0} bloqués à la prochaine manche`} · ${parseInt(e.duree) || 0} manche${(parseInt(e.duree) || 0) > 1 ? "s" : ""}</span>
                ${enPreparation() && !e.sansRelache ? `<button type="button" class="maintien-relacher" onclick="event.stopPropagation(); window.basculerRelacher('${persoActuel.idPersonnage}', '${idC}')">${relache ? "Le garder" : "Relâcher"}</button>` : ""}
            </div>`;
        });
        const IMAGE_CADRE_NORMAL = globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png");
        const IMAGE_CADRE_EPUISE = globalThis.IMAGES.url("img:ban_epuis%C3%A9_otc70l.png");

        // (v508) Nico : « pour ces bannières, le même visuel qu'elles ont dans la fiche personnage » : tracées à l'encre,
        // chacune la sienne, l'aquarelle de leur type au centre (grimoire_fiches.js). Les identifiants, la boîte de clic,
        // `data-actif` et le cadre d'état (`cadre-combat-…`, désormais caché) restent : tout ce qui les lit marche encore.
        const F = window.GRIMOIRE_FICHES || {}, D = F.dessins || {};
        const echapperB = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
        const banniereEncre = (o) => `
            <div class="rang-banniere-combat" data-card-id="${o.id}">
                <div class="boite-banniere-combat" onclick="event.stopPropagation(); window.clicBanniereCombat(event, '${o.id}')"${o.titreSurvol || ""}
                     onmouseenter="window.survolBanniereCombat('${o.id}', true)" onmouseleave="window.survolBanniereCombat('${o.id}', false)"></div>
                <div id="combat-carte-${o.id}" class="banniere-carte-combat banniere-encre-combat ${o.classes || ""}" data-actif="false" data-card-id="${o.id}"${o.attrs || ""}>
                    <div id="cadre-combat-${o.id}" class="cadre-combat-cache" style="background-image: url('${o.urlCadre}');"></div>
                    ${F.aquarelleBanniere ? F.aquarelleBanniere(o.id, o.types || []) : ""}${D.dessinBanniere ? D.dessinBanniere(o.id) : ""}
                    <span class="init-banniere texte-init-banniere">${echapperB(o.init)}</span>
                    <span class="titre-banniere texte-nom-banniere titre-auto-reduit" data-taille-max="17">${echapperB(o.titre)}</span>
                </div>
            </div>`;
        const typesDe = (data) => (typeof F.typesDeCompetence === "function" ? F.typesDeCompetence(data) : []);

        competencesToRender.forEach(comp => {
            const data = comp.data;
            const idCarte = comp.id;
            const titre = data.Nom || "Technique";
            const initiative = data.Initiative || 0;
            const coutFatigue = (typeof window.coutFatigueCarte === "function" ? window.coutFatigueCarte(data, persoActuel) : (parseInt(data && data.Fatigue) || 0));
            const estEpuise = coutFatigue > (typeof window.fatiguePourChoisir === "function"
                ? window.fatiguePourChoisir(persoActuel) : window.COMBAT_FATIGUE_ACTUELLE);

            // L'arme en main peut interdire la technique. Une carte inadaptée
            // reste visible — le joueur doit comprendre POURQUOI elle ne part
            // pas — mais elle s'assombrit et annonce sa raison au survol.
            const persoCarte = (window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO];
            const blocageArme = typeof window.raisonBlocageCarte === "function"
                ? window.raisonBlocageCarte(persoCarte, data.Arme, idCarte) : null;

            const urlCadre = (estEpuise || blocageArme) ? IMAGE_CADRE_EPUISE : IMAGE_CADRE_NORMAL;
            const classeEpuise = (estEpuise || blocageArme) ? "banniere-epuisee" : "";
            // LE GRIS DU TEXTE EST CELUI DE LA CLASSE, jamais écrit en dur
            // (v241) : `.banniere-epuisee` grise la bannière tant que la classe est là.
            const titreSurvol = blocageArme ? ` title="${blocageArme.replace(/"/g, "&quot;")}"` : "";

            htmlDeck += banniereEncre({ id: idCarte, titre, init: initiative, classes: classeEpuise, titreSurvol, urlCadre, types: typesDe(data) });
        });

        // LES TECHNIQUES DE CLASSE, après les cartes mémorisées : même bannière,
        // même geste (aperçu, choix, lancement). Une fois jouée dans ce combat,
        // la bannière reste grisée (`techniquesUtilisees`, posé par le cerveau).
        techniquesClasse.forEach(idCarte => {
            const data = window.carteTechniqueClasse(idCarte);
            window.COMPETENCES_CACHE[idCarte] = data;
            // Même lecture que partout ailleurs : l'état de CE combat d'abord.
            const dejaJouee = typeof window.techniqueClasseUtilisee === "function"
                ? window.techniqueClasseUtilisee(persoActuel, idCarte)
                : (persoActuel.techniquesUtilisees || []).includes(idCarte);
            // Le Retour arrière choisi, en attente de sa compétence : surligné.
            const enAttente = idCarte === "CLASSE_RETOUR_ARRIERE" && typeof window.retourArriereEnAttente === "function"
                && window.retourArriereEnAttente(persoActuel);
            const urlCadreClasse = dejaJouee ? IMAGE_CADRE_EPUISE
                : enAttente ? globalThis.IMAGES.url("img:ban_cible_pdpnad.png")
                : IMAGE_CADRE_NORMAL;
            const reutilisable = !!(window.TECHNIQUES_CLASSE && (window.TECHNIQUES_CLASSE[idCarte] || {}).reutilisable);   // (v511) le Totem
            const survol = reutilisable ? (dejaJouee ? ` title="Tous ses totems sont déjà sur le terrain"` : ` title="Technique de classe — à relancer quand un totem tombe"`)
                : dejaJouee ? ` title="Déjà utilisée dans ce combat"` : ` title="Technique de classe — une fois par combat"`;
            htmlDeck += banniereEncre({ id: idCarte, titre: data.Nom, init: data.Initiative, classes: `banniere-technique-classe ${dejaJouee ? "banniere-epuisee" : enAttente ? "banniere-en-attente" : ""}`,
                attrs: ` data-technique-utilisee="${dejaJouee}"`, titreSurvol: survol, urlCadre: urlCadreClasse, types: typesDe(data) });
        });

        // LE REPOS LONG EST UNE TECHNIQUE COMME LES AUTRES, désormais.
        //
        // Il vivait sur son propre bouton du HUD — celui-là même qui ouvre et
        // referme maintenant le volet. Le laisser sans place, c'était supprimer
        // une action de jeu ; le cacher derrière le bouton fin de tour, c'était
        // en charger un sixième sens. Il prend donc la dernière bannière : on le
        // choisit d'un clic comme une carte, le bouton fin de tour le lance, et
        // la file d'initiative le connaît déjà (idCarte « REPOS_LONG »,
        // initiative 0, affiché ⏳ sur la piste).
        //
        // Il ne coûte rien et ne s'épuise jamais : aucune bannière grisée.
        htmlDeck += banniereEncre({ id: "REPOS_LONG", titre: "Repos long", init: "⏳", urlCadre: IMAGE_CADRE_NORMAL,
            titreSurvol: ` title="Repos long — récupère de l'énergie au lieu de lancer une technique"`, types: [] });

        listeDiv.innerHTML = htmlDeck;
        // Les noms de technique trop longs rétrécissent au lieu d'être coupés.
        if (typeof window.ajusterTitresBannieres === "function") window.ajusterTitresBannieres(listeDiv);
        // (v509) La feuille ouverte s'arrête sous la dernière bannière : leur nombre vient de changer.
        if (typeof window.calerVoletReplie === "function") window.calerVoletReplie();

    } catch (e) {
        console.error("Erreur cache :", e);
    }
};

// =========================================================================
//  LES GLOBALES DE VITALITÉ ET D'ÉNERGIE
// =========================================================================
// Le combattant dont ce poste suit les compteurs, tel qu'il est DANS
// PERSOS_PARTIE. Elle s'appelait combattantDuPanneau tant qu'un panneau latéral
// existait pour l'afficher ; le panneau est parti, la question reste la même :
// COMBAT_PERSOS_JOUEUR n'en garde qu'une copie, qui peut avoir vieilli (un
// objet reconstruit par un snapshot), alors que PERSOS_PARTIE porte la fiche
// vivante. On rend donc celle-ci dès qu'on la retrouve.
function combattantCourant() {
    const affiche = (window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO];
    if (!affiche) return null;
    return (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === affiche.idPersonnage) || affiche;
}

// =========================================================================
//  LE REDESSIN DE CE QUI EST DÉJÀ À L'ÉCRAN
// =========================================================================
//  Firestore pousse les données sans qu'on ait rien à demander : quand un héros
//  dépense son énergie, les trois postes reçoivent sa fiche dans la seconde.
//  Ce qui manquait, c'est le REDESSIN. Les jauges du panneau gauche n'étaient
//  refaites que par le poste qui agissait ; sur les autres écrans elles
//  restaient sur la valeur d'avant — 48 d'énergie ici, 18 là — jusqu'à ce qu'on
//  change de héros et qu'on revienne, ce qui forçait un redessin.
//
//  Aucune lecture réseau ici : on ne fait que remettre à l'écran ce que le
//  poste sait déjà.
// Les pions dont une animation de marche est en cours sur CE poste, avec la
// date à laquelle chacun s'y est mis (Date.now(), plus jamais "true"). Tant
// qu'un pion y figure ET que cette date est récente, sa case à l'écran est
// celle de l'animation, pas celle qui arrive du réseau.
//
// Pourquoi une date et pas un simple drapeau : sur iPad/Safari, un onglet mis
// en arrière-plan (écran verrouillé, appli changée pendant le tour d'un
// autre joueur) peut geler l'animation en plein trajet — le setTimeout qui
// devait la faire avancer, et donc le "delete" qui la sort de cette liste à
// la fin, ne se rejoue jamais tant que l'onglet dort. Un simple drapeau sans
// date restait alors bloqué à "true" pour de bon : la vraie position du
// pion, elle, continuait d'avancer en base (d'autres tours se jouaient
// pendant ce temps), et au réveil de l'onglet, la PROCHAINE animation de ce
// même pion à se terminer normalement levait enfin le drapeau — laissant
// passer d'un coup une position vieille de plusieurs tours : le
// "téléporte-à-retardement" vu sur iPad, absent sur PC (dont l'onglet actif
// n'est jamais mis en veille de cette façon). La date fait expirer la
// protection toute seule, bien avant que ça arrive.
window.PIONS_EN_MOUVEMENT = window.PIONS_EN_MOUVEMENT || {};

// Le mouvement le plus récemment ANIMÉ sur ce poste. Il sert à reconnaître un
// trajet dont la case d'arrivée est arrivée avant l'ordre d'animer.
window.DERNIER_MOUVEMENT_ANIME = 0;

// LE SEUL REDESSIN AUTORISÉ PENDANT UN COMBAT. appliquerTokensVTT dessine ce
// qu'on lui donne, sans se poser de question : l'appeler avec les cases brutes
// de la base pose chaque pion là où la BASE le croit — donc à l'arrivée d'un
// trajet que cet écran n'a pas encore rejoué. C'était ça, le pion qui « se
// téléporte n'importe où » : pas une animation ratée, un redessin de trop.
// Ici, les cases passent d'abord par positionsProtegees.
window.redessinerPions = function(source) {
    if (typeof window.appliquerTokensVTT !== "function") return;
    const brut = source || window.TOKENS_VTT_DATA || {};
    const mouvement = (window.PARTIE_DATA || {}).Mouvement_En_Cours;
    window.appliquerTokensVTT(window.positionsProtegees(brut, mouvement));
};

window.positionsProtegees = function(tokensRecus, mouvementEnCours) {
    const recus = tokensRecus ? JSON.parse(JSON.stringify(tokensRecus)) : {};
    const locaux = window.TOKENS_VTT_DATA || {};

    // OÙ EST LE PION, VRAIMENT ? Sur l'ÉCRAN — c'est-à-dire dans le data-q /
    // data-r de son élément, que l'animation déplace case par case. On lisait
    // autrefois TOKENS_VTT_DATA, mais celui-ci porte désormais la vérité de la
    // BASE : protéger un pion en le recopiant depuis la base revenait à ne pas
    // le protéger du tout. Pire, l'ancienne version rangeait la position
    // protégée DANS TOKENS_VTT_DATA : la case d'arrivée n'était plus notée
    // nulle part, et le pion revenait à son point de départ dès que le trajet
    // était rejoué. C'était ça, le pion qui « se déplace n'importe où ».
    const garder = (id) => {
        if (!recus[id]) return;
        const div = typeof document !== "undefined" ? document.getElementById("token-" + id) : null;
        if (div && div.dataset && div.dataset.q !== undefined && div.dataset.q !== "") {
            recus[id] = { ...recus[id], q: parseFloat(div.dataset.q), r: parseFloat(div.dataset.r) };
        } else if (locaux[id]) {
            recus[id] = { ...recus[id], q: locaux[id].q, r: locaux[id].r };
        }
    };

    // Aucune animation légitime ne dépasse ce délai (déjà la limite retenue par
    // filerAnimation, app.js) : passé ce temps réel, une protection encore
    // active n'est plus le signe d'une marche en cours, mais d'un poste qui
    // vient de se réveiller après avoir dormi pendant qu'elle tournait.
    const delaiMax = window.DELAI_MAX_ANIMATION_MS || 20000;

    // 1. Les pions dont l'animation tourne en ce moment sur cet écran — sauf si
    //    elle dure depuis trop longtemps pour être encore vraie (voir plus haut).
    Object.entries(window.PIONS_EN_MOUVEMENT || {}).forEach(([id, depuis]) => {
        if (typeof depuis === "number" && (Date.now() - depuis) > delaiMax) return;
        garder(id);
    });

    // 2. Et celui dont le trajet est annoncé mais pas encore joué ICI. La case
    //    d'arrivée voyage dans le plateau, l'ordre d'animer dans la partie :
    //    deux documents, donc aucune garantie d'ordre. L'annonce est écrite
    //    dans la MÊME opération que la case — impossible de recevoir l'une
    //    sans l'autre — ce qui ferme la course pour de bon.
    if (mouvementEnCours && mouvementEnCours.idToken
        && (mouvementEnCours.timestamp || 0) > (window.DERNIER_MOUVEMENT_ANIME || 0)
        && (Date.now() - (mouvementEnCours.timestamp || 0)) < delaiMax) {
        garder(mouvementEnCours.idToken);
    }

    // 3. Et ceux qu'un événement du journal n'a pas encore fait bouger ICI.
    //    Cette liste n'est pas tenue à la main : elle se DÉDUIT des événements
    //    reçus et pas encore rejoués (voir pionsRetenusParLeJournal, dans
    //    sequence_tour.js). Une liste tenue à la main finissait toujours par
    //    mentir — on oubliait d'y inscrire un pion, ou de l'en retirer.
    //    Aucune expiration ici : ce n'est pas une animation qui traîne, c'est
    //    une attente VOULUE, qui dure le temps qu'il faut (un joueur parti
    //    chercher un café). Elle se vide d'elle-même quand le journal est à
    //    jour, donc elle ne peut pas rester coincée.
    Object.keys(window.PIONS_EN_ATTENTE_SEQUENCE || {}).forEach(garder);

    return recus;
};

window.rafraichirAffichageCombat = function() {
    if (document.getElementById("fenetre-combat")?.style.display !== "block") return;

    // Les objets de PERSOS_PARTIE sont REMPLACÉS à chaque notification (une
    // nouvelle conversion par snapshot) : la liste du panneau, elle, garde les
    // anciens. On la fait pointer sur les objets frais.
    const frais = (p) => (window.PERSOS_PARTIE || []).find(x => x.idPersonnage === p.idPersonnage) || p;
    if (Array.isArray(window.COMBAT_PERSOS_JOUEUR)) {
        window.COMBAT_PERSOS_JOUEUR = window.COMBAT_PERSOS_JOUEUR.map(frais);
    }

    // Un héros arrivé (ou reparti) après l'ouverture du combat doit entrer dans
    // la liste de ce poste : sans cela, il n'y apparaît jamais. La réserve
    // « sauf si le panneau montre une créature » est partie avec la visionneuse :
    // cette liste ne contient plus que mes héros, en toute circonstance.
    const idJoueur = localStorage.getItem("ID_JOUEUR_COURANT");
    if (idJoueur) {
        // Même lecture qu'à l'ouverture du combat : les héros de ce poste, sans
        // les leurres qu'ils auraient pu poser (voir herosDuJoueur).
        const miens = window.herosDuJoueur(idJoueur);
        const affiche = (window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO];
        const memesHeros = miens.length === (window.COMBAT_PERSOS_JOUEUR || []).length
            && miens.every((p, i) => p.idPersonnage === window.COMBAT_PERSOS_JOUEUR[i].idPersonnage);
        if (!memesHeros) {
            window.COMBAT_PERSOS_JOUEUR = miens;
            const i = miens.findIndex(p => affiche && p.idPersonnage === affiche.idPersonnage);
            window.COMBAT_INDEX_PERSO = i >= 0 ? i : 0;
        }
        // LE HÉROS MONTRÉ EST TOMBÉ, UN AUTRE DES MIENS TIENT DEBOUT : c'est
        // lui qui choisit sa carte désormais.
        const montre = (window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO];
        if (montre && typeof window.herosATerre === "function" && window.herosATerre(montre.idPersonnage)) {
            const debout = (window.COMBAT_PERSOS_JOUEUR || []).findIndex(p => !window.herosATerre(p.idPersonnage));
            if (debout >= 0 && debout !== window.COMBAT_INDEX_PERSO) {
                window.COMBAT_INDEX_PERSO = debout;
                if (typeof window.afficherPersoCombatActuel === "function") window.afficherPersoCombatActuel();
            }
        }
    }

    // (v423) Le pilote : l'avatar suit le héros dont c'est le tour.
    try { if (typeof window.suivreLeHerosDuTour === "function") window.suivreLeHerosDuTour(); } catch (e) { console.error("Pilote :", e); }

    // Chaque redessin est isolé : une bulle d'initiative qui casse ne doit pas
    // emporter les jauges avec elle.
    const sansCasser = (nom, fn) => { try { fn(); } catch (e) { console.error("Redessin " + nom + " :", e); } };
    if (typeof window.mettreAJourJaugePV === "function")
        sansCasser("vitalité", () => window.mettreAJourJaugePV());
    if (typeof window.mettreAJourJaugeFatigue === "function")
        sansCasser("énergie", () => window.mettreAJourJaugeFatigue(0));
    // Appelé pour lui-même, et pas seulement par les jauges du panneau : si
    // l'une d'elles casse, son propre redessin est perdu, pas celui du héros.
    if (typeof window.actualiserHudHeros === "function")
        sansCasser("bloc du héros", () => window.actualiserHudHeros());
    if (typeof window.afficherPisteInitiative === "function")
        sansCasser("piste", () => window.afficherPisteInitiative());
    if (typeof window.actualiserEtatsEncart === "function")
        sansCasser("états de l'encart", () => window.actualiserEtatsEncart());
    if (typeof window.actualiserCoupeButin === "function")
        sansCasser("coupe du butin", () => window.actualiserCoupeButin());
    if (typeof window.actualiserBoutonFinTour === "function")
        sansCasser("bouton de fin de tour", () => window.actualiserBoutonFinTour());
    if (typeof window.actualiserEtatCarteCombat === "function")
        sansCasser("carte du panneau", () => window.actualiserEtatCarteCombat());
};

// LE TIC DE SÉCURITÉ.
//  Toutes les deux secondes, l'écran se remet d'accord avec ce que le poste a
//  déjà reçu. Il ne demande RIEN au réseau : c'est un simple redessin, dont le
//  coût est nul et qui ne consomme aucun quota. Il rattrape ce qu'un
//  rafraîchissement manquant aurait laissé passer — un cas oublié, une
//  exception avalée — sans qu'on ait à tous les avoir prévus.
window.TIC_AFFICHAGE_COMBAT = null;
window.demarrerTicAffichageCombat = function() {
    if (window.TIC_AFFICHAGE_COMBAT) return;
    window.TIC_AFFICHAGE_COMBAT = setInterval(() => {
        try { window.rafraichirAffichageCombat(); }
        catch (e) { console.error("Tic d'affichage :", e); }
    }, 2000);
};
window.arreterTicAffichageCombat = function() {
    if (!window.TIC_AFFICHAGE_COMBAT) return;
    clearInterval(window.TIC_AFFICHAGE_COMBAT);
    window.TIC_AFFICHAGE_COMBAT = null;
};

window.mettreAJourJaugePV = function() {
    // Les globales COMBAT_PV_* sont recopiées à la main depuis une douzaine
    // d'endroits du moteur, et il suffit qu'un seul oublie pour que la barre
    // mente : le tic de poison, par exemple, baissait les points de vie puis ne
    // redessinait que la jauge de fatigue. On repart donc de la donnée du
    // combattant, et on remet les globales d'accord avec elle.
    const perso = combattantCourant();
    let max = window.COMBAT_PV_MAX || 1;
    let actuelle = window.COMBAT_PV_ACTUELS || 0;
    if (perso) {
        const maxReel = (window.pvMaxCombattant ? window.pvMaxCombattant(perso) : (parseInt(perso.PV_Max) || 0) + (parseInt(perso.Dev_Mod_PV) || 0));
        if (maxReel > 0) max = maxReel;
        if (perso.PV_Actuels !== undefined) actuelle = parseInt(perso.PV_Actuels) || 0;
        window.COMBAT_PV_MAX = max;
        window.COMBAT_PV_ACTUELS = actuelle;
    }
    
    // ELLE NE DESSINE PLUS RIEN, ET ELLE SERT TOUJOURS.
    //
    // Les deux barres qu'elle peignait vivaient dans le panneau latéral, qui a
    // été supprimé. Mais ce sont ces lignes-ci qui remettent COMBAT_PV_MAX et
    // COMBAT_PV_ACTUELS d'accord avec la fiche du combattant, et une douzaine
    // d'endroits du moteur lisent ces globales. On garde donc le calcul, et le
    // bloc du héros se peint juste après.

    // Le bloc du héros se greffe sur les deux jauges plutôt que sur
    // leurs appelants : elles sont rafraîchies de partout, du tic de poison au
    // clic sur une carte, et aucun de ces endroits n'a à savoir qu'un second
    // affichage existe maintenant en bas à droite.
    if (typeof window.actualiserHudHeros === "function") window.actualiserHudHeros();
};

// =========================================================================
//  LOGIQUE DE LA JAUGE DE FATIGUE
// =========================================================================
window.mettreAJourJaugeFatigue = function(coutFatigueBrut) {
    // Même règle que pour la vitalité : la donnée du combattant fait foi.
    const perso = combattantCourant();
    let max = window.COMBAT_FATIGUE_MAX || 1;
    let actuelle = window.COMBAT_FATIGUE_ACTUELLE || 0;
    if (perso) {
        const maxReel = window.fatigueMaxCombattant(perso, 0);
        if (maxReel > 0) max = maxReel;
        if (perso.fatigueActuelle !== undefined) actuelle = parseInt(perso.fatigueActuelle) || 0;
        window.COMBAT_FATIGUE_MAX = max;
        window.COMBAT_FATIGUE_ACTUELLE = actuelle;
    }
    
    const coutFatigue = parseInt(coutFatigueBrut) || 0; 
    const coutReel = Math.min(coutFatigue, actuelle); 
    const reste = actuelle - coutReel;

    // ELLE NON PLUS NE DESSINE PLUS RIEN. La barre d'énergie, son aperçu du coût
    // en rouge et ses deux étiquettes vivaient dans le panneau latéral. Ce qui
    // reste — la remise d'accord de COMBAT_FATIGUE_MAX et COMBAT_FATIGUE_ACTUELLE
    // avec la fiche — est lu de partout, et le coût passé en argument sert
    // toujours à ses appelants.

    // Le bloc du héros montre l'énergie RÉELLE, jamais l'aperçu du coût d'une
    // carte : c'est un état, pas une simulation.
    if (typeof window.actualiserHudHeros === "function") window.actualiserHudHeros();
};

// =========================================================================
//  LE BLOC DU HÉROS SUR LE BOUTON DE FIN DE TOUR
// =========================================================================
//  Son avatar derrière le bouton, son nom au-dessus, et ses deux jauges en
//  demi-anneaux : la vitalité à gauche, l'énergie à droite, chacune avec son
//  ancre chiffrée au bout.
//
//  CE BLOC MONTRE LE HÉROS DE CE POSTE, ET LUI SEUL.
//
//  Il fut un temps où cette phrase demandait un effort. Le panneau latéral était
//  une VISIONNEUSE : cliquer sur un portrait y installait ce combattant-là,
//  créature comprise, en remplaçant COMBAT_PERSOS_JOUEUR par [lui]. Demander à
//  cette liste « qui est mon héros ? » pouvait donc répondre « le gnoll que tu
//  regardes », et ça a désarmé le bouton de fin de tour, puis le lancement des
//  cartes, puis l'aperçu des compétences.
//
//  Le panneau a été supprimé, et l'échange avec lui : cette liste ne contient
//  plus que mes héros, en toute circonstance. herosDuPoste() reste néanmoins la
//  bonne porte d'entrée — elle relit la fiche dans PERSOS_PARTIE, où les
//  chiffres du cerveau sont reversés, plutôt qu'une copie qui peut avoir vieilli.

// Le héros de ce poste, tel qu'il est DANS PERSOS_PARTIE (la copie du panneau
// peut avoir vieilli). On prend le premier : un joueur n'aura bientôt plus
// qu'un seul personnage, et d'ici là le premier de la liste est le sien.
window.herosDuPoste = function() {
    const miens = window.COMBAT_PERSOS_JOUEUR || [];
    // PAS DE REPLI SUR LE PREMIER VENU. Il y en avait un — `|| miens[0]` — du
    // temps où le panneau latéral pouvait remplacer cette liste par [une
    // créature] : il fallait bien afficher quelque chose. Le panneau a disparu,
    // la liste ne contient plus que mes héros, et rendre une créature ici
    // reviendrait à montrer au joueur la vie d'un gnoll comme si c'était la
    // sienne. Aucun héros, aucune réponse.
    //
    // NI UNE ILLUSION. Elle est filtrée en amont, à la construction de la liste
    // (herosDuJoueur) ; ce second filet est là parce que ce bloc-ci est le seul
    // endroit où l'erreur se VOIT, et qu'elle s'y est déjà vue une fois.
    // (v423) Le pilote : le héros que les flèches montrent.
    const montre = (typeof window.commandePlusieurs === "function" && window.commandePlusieurs()) ? miens[window.COMBAT_INDEX_PERSO || 0] : null;
    const mien = (montre && !montre.estMonstre && !montre.estIllusion) ? montre : miens.find(h => h && !h.estMonstre && !h.estIllusion);
    if (!mien) return null;
    return (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === mien.idPersonnage) || mien;
};

// DU ROUGE ET DU JAUNE FRANCS, SANS UN GRAMME D'OMBRAGE.
//
// Les trois jauges étaient peintes avec un dégradé vertical, du sombre en bas
// vers le clair en haut. Sur un arc de quinze pixels vu à travers une fenêtre
// creusée dans le bouton, ce dégradé ne se lisait pas comme du relief : il se
// lisait comme de la saleté, et il tirait la couleur vers le brun dès qu'on
// s'éloignait du milieu. Une teinte pleine par jauge, et on voit du premier
// coup d'œil où on en est.
//
// Les chiffres et leurs écussons portent la même teinte que leur jauge : c'est
// la règle posée dès le départ, et elle vaut aussi pour ces couleurs-ci.
const HUD_TEINTES = {
    vie:      { trait: "#ff2b2b", chiffre: "#ff5a5a", ecusson: "#ff2b2b" },
    bouclier: { trait: "#22d3ff", chiffre: "#63e2ff", ecusson: "#22d3ff" },
    energie:  { trait: "#ffd400", chiffre: "#ffdf3d", ecusson: "#ffd400" }
};

// La taille de départ du nom est un réglage comme un autre : elle vient de la
// boîte de réglage quand celle-ci est chargée, sinon de cette valeur.
//
// ELLE SUIT L'ÉCHELLE DU BANDEAU, comme tout le reste du bloc. Sur tablette,
// style.css réduit le bandeau de 450 à 380 px et le bouton avec lui ; un nom qui
// garderait ses 38 pixels y paraîtrait deux fois trop gros et déborderait de sa
// boîte, elle aussi rétrécie.
function hudEchelle() {
    return typeof window.echelleHud === "function" ? window.echelleHud() : 1;
}
function hudNomTailleMax() {
    const r = window.REGLAGES_HUD;
    return ((r && r.nom && r.nom.taille) || 38) * hudEchelle();
}
function hudNomTailleMin() {
    return 14 * hudEchelle();
}

// LE NOM RÉTRÉCIT JUSQU'À TENIR. On descend par paliers de deux pixels tant que
// le texte déborde de sa boîte, sans jamais passer sous une taille lisible.
// L'espacement des lettres se resserre en chemin : à 38 px trois pixels d'écart
// font respirer le mot, à 22 px ils le font déborder pour rien.
function ajusterNomHudHeros(div, texte) {
    const k = hudEchelle();
    const depart = hudNomTailleMax();
    const plancher = hudNomTailleMin();
    let taille = depart;

    // L'ESPACEMENT SE RESSERRE EN CHEMIN, ET FINIT PAR DISPARAÎTRE : sur un nom
    // de trente lettres, un pixel entre chacune, c'est trente pixels de plus à
    // caser — de quoi faire déborder un mot qui tenait tout juste. Les paliers
    // suivent l'échelle du bandeau comme la taille elle-même : à 380 px de
    // large, une lettre de 30 px n'existe pas, le premier palier ne serait
    // jamais franchi et l'espacement resterait à trois pixels jusqu'au bout.
    const espacement = (t) => {
        if (t >= 30 * k) return (3 * k) + "px";
        if (t >= 24 * k) return (2 * k) + "px";
        if (t >= 20 * k) return (1 * k) + "px";
        return "0px";
    };

    texte.style.fontSize = taille + "px";
    texte.style.letterSpacing = espacement(taille);
    while (taille > plancher && div.scrollWidth > div.clientWidth) {
        taille -= 2 * k;
        texte.style.fontSize = taille + "px";
        texte.style.letterSpacing = espacement(taille);
    }
}

// =========================================================================
//  LA PISTE DES ÉTATS DU HÉROS
// =========================================================================
//  À gauche du bouton de fin de tour : ce que le héros du poste subit en ce
//  moment. Même source que ses jauges — herosDuPoste(), jamais la visionneuse
//  du panneau latéral.
//
//  UN TAPIS ROULANT, ET C'EST TOUT LE MÉCANISME. Chaque icône est ancrée au
//  bord droit de la piste et poussée vers la gauche par son RANG. Le rang 0 est
//  collé au bouton ; un état qui arrive prend le rang le plus élevé et entre
//  donc par la gauche. Quand l'un s'en va, les rangs de ceux qui restent
//  baissent d'un cran : ils glissent vers la droite d'eux-mêmes, par la seule
//  transition CSS, sans une ligne d'animation.
//
//  L'ORDRE D'ARRIVÉE EST MÉMORISÉ ICI, et il le faut : les fiches ne disent que
//  quels états sont là, jamais depuis quand. Sans cette mémoire, le tapis se
//  réordonnerait au premier rafraîchissement venu et les icônes sauteraient de
//  place sans raison.
let PISTE_ETATS_ORDRE = [];

// La géométrie vient des réglages, à l'échelle du bandeau — comme le reste du
// bloc du héros, qui rétrécit avec lui sur tablette.
function reglagesPisteEtats() {
    const r = (window.REGLAGES_HUD || {}).etats || {};
    const k = typeof window.echelleHud === "function" ? window.echelleHud() : 1;
    const taille = (r.taille || 46) * k;
    const ecart = (r.ecart === undefined ? 12 : r.ecart) * k;
    return { taille, ecart, pas: taille + ecart, echelle: k };
}

// LE MÊME ÉTAT NE COMPTE QU'UNE FOIS. Il ne s'empile jamais sur la fiche non
// plus — poser deux fois une brûlure allonge sa durée, elle n'en crée pas une
// seconde — donc deux icônes identiques ne diraient rien de plus qu'une.
// LES ÉTATS QUI N'ONT PAS DE SYMBOLE (v267, Nico : « Engagé : ne mets pas de
// symbole d'état, ni sur le token ni ailleurs ») : ils agissent, ils ne se
// dessinent pas — ni goutte sur le pion, ni icône sur la piste, l'encart ou la
// piste des états du héros. Les flèches d'engagement, elles, restent.
window.ETATS_SANS_SYMBOLE = new Set(["Engagé"]);
window.etatsAffiches = function(liste) {
    return (liste || []).filter(e => e && e.nom && !window.ETATS_SANS_SYMBOLE.has(e.nom));
};

function etatsDuHeros() {
    const heros = window.herosDuPoste ? window.herosDuPoste() : null;
    const vus = new Set();
    return (window.etatsAffiches || ((l) => l || []))((heros && heros.Etats_Alteres) || []).filter(e => {
        if (!e || !e.nom || vus.has(e.nom)) return false;
        vus.add(e.nom);
        return true;
    });
}

// LE CLIC MONTRE LE NOM DE L'ÉTAT ET LES TOURS QUI RESTENT, DEUX SECONDES
// (le nom depuis la v265 — Nico : « quand on clique dessus, en plus du nombre
// de tours restants, indique aussi le nom de l'état »).
window.montrerDureeEtat = function(nom) {
    const piste = document.getElementById("piste-etats");
    if (!piste) return;
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    // Une seule réponse à la fois : toucher un second état efface la première.
    piste.querySelectorAll(".etat-piste-duree").forEach(d => {
        d.classList.remove("visible");
        if (d.dataset.minuterie) { clearTimeout(parseInt(d.dataset.minuterie)); d.dataset.minuterie = ""; }
    });

    const tuile = piste.querySelector(`.etat-piste[data-nom="${CSS.escape(nom)}"]`);
    const etat = etatsDuHeros().find(e => e.nom === nom);
    if (!tuile || !etat) return;

    const tours = Math.max(0, parseInt(etat.duree) || 0);
    const bulle = tuile.querySelector(".etat-piste-duree");
    if (!bulle) return;
    const nomAffiche = typeof window.nomEffetActuel === "function" ? window.nomEffetActuel(etat.nom) : etat.nom;
    bulle.innerHTML = "";
    const ligneNom = document.createElement("div");
    ligneNom.className = "etat-piste-nom";
    ligneNom.textContent = nomAffiche;
    const ligneTours = document.createElement("div");
    ligneTours.className = "etat-piste-tours";
    ligneTours.textContent = tours + (tours > 1 ? " Tours" : " Tour");
    bulle.append(ligneNom, ligneTours);
    bulle.classList.add("visible");
    bulle.dataset.minuterie = String(setTimeout(() => {
        bulle.classList.remove("visible");
        bulle.dataset.minuterie = "";
    }, 2000));
};

window.actualiserPisteEtats = function() {
    const piste = document.getElementById("piste-etats");
    if (!piste) return;                           // pas en combat : rien à peindre
    const voile = document.getElementById("piste-etats-voile");
    const { taille, ecart, pas, echelle } = reglagesPisteEtats();

    const etats = etatsDuHeros();
    const presents = new Set(etats.map(e => e.nom));

    // ─── CEUX QUI VIENNENT DE DISPARAÎTRE ───────────────────────────────
    // Ils quittent tout de suite l'ordre (pour que les autres se resserrent
    // sans attendre), mais restent à l'écran le temps de filer vers la droite.
    PISTE_ETATS_ORDRE.filter(nom => !presents.has(nom)).forEach(nom => {
        PISTE_ETATS_ORDRE = PISTE_ETATS_ORDRE.filter(n => n !== nom);
        const tuile = piste.querySelector(`.etat-piste[data-nom="${CSS.escape(nom)}"]`);
        if (!tuile) return;
        tuile.removeAttribute("data-nom");        // il ne compte plus comme présent
        tuile.classList.add("etat-sort");
        // L'OPACITÉ EST REMISE À LA MAIN, ET IL LE FAUT. La classe `etat-sort`
        // la met à zéro, mais chaque icône porte un `style.opacity = "1"` en
        // ligne, posé à sa naissance pour la faire apparaître en fondu — et un
        // style en ligne l'emporte toujours sur une classe. L'icône filait donc
        // vers la droite à pleine opacité, puis disparaissait d'un coup.
        tuile.style.opacity = "0";
        tuile.style.pointerEvents = "none";
        // Assez loin vers la droite pour passer franchement sous le bouton.
        tuile.style.transform = `translateX(${Math.round(160 * echelle)}px)`;
        setTimeout(() => tuile.remove(), 600);
    });

    // ─── CEUX QUI ARRIVENT ──────────────────────────────────────────────
    // Ajoutés en fin d'ordre, donc au rang le plus élevé, donc à gauche.
    etats.forEach(e => {
        if (PISTE_ETATS_ORDRE.includes(e.nom)) return;
        PISTE_ETATS_ORDRE.push(e.nom);
        const tuile = document.createElement("div");
        tuile.className = "etat-piste";
        tuile.dataset.nom = e.nom;
        tuile.title = e.nom;
        tuile.onclick = (ev) => { ev.stopPropagation(); window.montrerDureeEtat(e.nom); };
        // Il naît à sa place puis y glisse : sans ce départ décalé, il
        // apparaîtrait brutalement au milieu des autres.
        tuile.style.transform = `translateX(${-Math.round((PISTE_ETATS_ORDRE.length) * pas)}px)`;
        tuile.style.opacity = "0";
        piste.appendChild(tuile);
    });

    // ─── CHACUN À SON RANG ──────────────────────────────────────────────
    PISTE_ETATS_ORDRE.forEach((nom, rang) => {
        const tuile = piste.querySelector(`.etat-piste[data-nom="${CSS.escape(nom)}"]`);
        const etat = etats.find(e => e.nom === nom);
        if (!tuile || !etat) return;
        tuile.style.width = taille + "px";
        tuile.style.height = taille + "px";
        // L'icône est refaite seulement si elle a changé : la réécrire à chaque
        // battement du combat relancerait le chargement de l'image.
        if (tuile.dataset.icone !== (etat.icone || "")) {
            tuile.dataset.icone = etat.icone || "";
            tuile.innerHTML = window.imageEtat(etat, Math.round(taille))
                            + `<div class="etat-piste-duree" style="font-size: ${Math.round(13 * echelle)}px;"></div>`;
        }
        const bulle = tuile.querySelector(".etat-piste-duree");
        if (bulle) bulle.style.fontSize = Math.round(13 * echelle) + "px";
        requestAnimationFrame(() => {
            tuile.style.opacity = "1";
            tuile.style.transform = `translateX(${-Math.round(rang * pas)}px)`;
        });
    });

    // ─── LE VOILE SUIT, ET S'EFFACE QUAND IL N'Y A PLUS RIEN ────────────
    if (voile) {
        const n = PISTE_ETATS_ORDRE.length;
        voile.style.width = n === 0 ? "0px"
            : Math.round((n - 1) * pas + taille + 60 * echelle) + "px";
        voile.style.opacity = n === 0 ? "0" : "1";
    }
    piste.style.height = taille + "px";
};

// Le combat repart de zéro : la mémoire de l'ordre doit repartir avec lui,
// sinon la première manche hériterait du tapis de la partie précédente.
window.oublierPisteEtats = function() {
    PISTE_ETATS_ORDRE = [];
    const piste = document.getElementById("piste-etats");
    if (piste) piste.querySelectorAll(".etat-piste").forEach(t => t.remove());
    const voile = document.getElementById("piste-etats-voile");
    if (voile) { voile.style.width = "0px"; voile.style.opacity = "0"; }
};

window.actualiserHudHeros = function() {
    const arcGauche = document.getElementById("hud-arc-gauche");
    if (!arcGauche) return;                       // pas en combat : rien à peindre
    const arcDroit = document.getElementById("hud-arc-droit");

    // Pose une jauge : son arc, son écusson, son chiffre.
    const poser = (arc, idAncre, idValeur, teinte, valeur, part) => {
        const pct = Math.min(100, Math.max(0, part * 100));
        if (arc) {
            arc.style.stroke = teinte.trait;
            arc.style.strokeDasharray = pct + " 100";
            // À zéro, un bout arrondi dessinerait quand même un point de couleur.
            arc.style.strokeOpacity = pct <= 0 ? "0" : "1";
        }
        const ancre = document.getElementById(idAncre);
        if (ancre) ancre.style.background = teinte.ecusson;
        const valeurEl = document.getElementById(idValeur);
        if (valeurEl) {
            valeurEl.innerText = valeur;
            valeurEl.style.color = teinte.chiffre;
        }
    };

    const heros = window.herosDuPoste();
    const avatar = document.getElementById("hud-avatar-heros");
    const divNom = document.getElementById("hud-nom-heros");

    if (!heros) {
        poser(arcGauche, "hud-ancre-gauche", "hud-valeur-gauche", HUD_TEINTES.vie, "–", 0);
        poser(arcDroit, "hud-ancre-droite", "hud-valeur-droite", HUD_TEINTES.energie, "–", 0);
        if (avatar) avatar.style.opacity = "0";
        if (divNom) {
            const t = document.getElementById("hud-nom-heros-texte");
            if (t) t.innerText = "";
            divNom.dataset.nom = "";
        }
        return;
    }

    const pvMax = ((window.pvMaxCombattant ? window.pvMaxCombattant(heros) : (parseInt(heros.PV_Max) || 0) + (parseInt(heros.Dev_Mod_PV) || 0)) || 1);
    const pv = heros.PV_Actuels !== undefined ? parseInt(heros.PV_Actuels) || 0 : pvMax;

    const bouclier = parseInt(heros.Bouclier_Actuel) || 0;
    // Le maximum du bouclier n'a pas toujours été écrit sur la fiche (c'est
    // récent) : à défaut, le bouclier en cours fait office de plein.
    const bouclierMax = Math.max(parseInt(heros.Bouclier_Max) || 0, bouclier);

    const energieMax = window.fatigueMaxCombattant(heros) || 1;
    const energie = heros.fatigueActuelle !== undefined ? parseInt(heros.fatigueActuelle) || 0 : energieMax;

    // À GAUCHE : LA VITALITÉ — SAUF TANT QU'UN BOUCLIER TIENT. Le bouclier
    // encaisse à la place des points de vie, c'est donc lui qu'il faut lire
    // pendant qu'il existe. Quand il tombe, la vitalité reprend sa place, avec
    // le chiffre qu'elle avait pendant tout ce temps.
    if (bouclier > 0) {
        poser(arcGauche, "hud-ancre-gauche", "hud-valeur-gauche",
              HUD_TEINTES.bouclier, bouclier, bouclier / bouclierMax);
    } else {
        poser(arcGauche, "hud-ancre-gauche", "hud-valeur-gauche",
              HUD_TEINTES.vie, pv, pv / pvMax);
    }
    poser(arcDroit, "hud-ancre-droite", "hud-valeur-droite",
          HUD_TEINTES.energie, energie, energie / energieMax);

    // L'AVATAR. On ne réécrit `src` que si l'adresse a changé : sans cette
    // garde, chaque rafraîchissement relancerait un chargement d'image, et le
    // portrait clignoterait à chaque battement du combat.
    if (avatar) {
        const url = heros.urlCloudinary || "";
        if (!url) {
            avatar.style.opacity = "0";
        } else {
            const voulue = globalThis.IMAGES.url(url, "portrait");
            if (avatar.dataset.url !== voulue) {
                avatar.dataset.url = voulue;
                avatar.src = voulue;
            }
            avatar.style.opacity = "1";
        }
    }

    // LE NOM. Il n'est réajusté que lorsqu'il change, et seulement quand la
    // boîte a une largeur : mesuré pendant que le combat est encore masqué, il
    // déborderait d'une boîte large de zéro et tomberait à la taille minimale.
    if (typeof window.actualiserPisteEtats === "function") window.actualiserPisteEtats();
    // L'encart du tour montre les mêmes états : il suit la piste au même instant.
    if (typeof window.actualiserEtatsEncart === "function") window.actualiserEtatsEncart();

    const texteNom = document.getElementById("hud-nom-heros-texte");
    if (divNom && texteNom) {
        const nom = ((heros.prenom || "") + " " + (heros.nom || "")).trim() || heros.idPersonnage;
        if (divNom.dataset.nom !== nom) {
            divNom.dataset.nom = nom;
            texteNom.innerText = nom;
            divNom.dataset.ajuste = "0";
        }
        if (divNom.dataset.ajuste !== "1" && divNom.clientWidth > 0) {
            ajusterNomHudHeros(divNom, texteNom);
            divNom.dataset.ajuste = "1";
        }
    }
    // (v423) Les flèches du pilote, calées sur l'avatar.
    if (typeof window.actualiserFlechesPilote === "function") window.actualiserFlechesPilote();
};

// =========================================================================
//  INTERACTIONS AVEC LES CARTES (IMAGE ET JAUGE)
// =========================================================================
window.gererClicCarteCombat = function(idCarte) {
    const IMAGE_CADRE_NORMAL = globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png");
    const IMAGE_CADRE_SELECTIONNE = globalThis.IMAGES.url("img:ban_cible_pdpnad.png");
    const IMAGE_CADRE_EPUISE = globalThis.IMAGES.url("img:ban_epuis%C3%A9_otc70l.png");

    const persoActuel = window.COMBAT_PERSOS_JOUEUR[window.COMBAT_INDEX_PERSO];
    const fatigueMax = window.fatigueMaxCombattant(persoActuel);
    const fatiguePerso = ((persoActuel && persoActuel.fatigueActuelle !== undefined) ? parseInt(persoActuel.fatigueActuelle) : fatigueMax)
        + (typeof window.bonusRetourArriere === "function" ? window.bonusRetourArriere(persoActuel) : 0)
        - (typeof window.reserveMaintenueBloquee === "function" ? window.reserveMaintenueBloquee(persoActuel) : 0);

    const dataCarte = window.COMPETENCES_CACHE[idCarte];
    const cout = (typeof window.coutFatigueCarte === "function" ? window.coutFatigueCarte(dataCarte, persoActuel) : (parseInt(dataCarte && dataCarte.Fatigue) || 0));

    // Une carte trop chère (seule, ou combinée au trajet déjà tracé) reste
    // consultable comme n'importe quelle autre : plus de message d'erreur ni de
    // clic bloqué, elle s'ouvre et s'affiche normalement — c'est uniquement à
    // l'affichage (competences.js, boutonChoisirHtml) que le bouton "Choisir"
    // cède la place à "Énergie Insuffisante". On ne réserve simplement pas son
    // coût auprès du déplacement, puisqu'elle ne pourra de toute façon pas partir.
    const abordable = cout + (window.MOUVEMENT_COUT_TOTAL || 0)
        <= (window.COMBAT_FATIGUE_ACTUELLE || 0)
           + (typeof window.bonusRetourArriere === "function" ? window.bonusRetourArriere(persoActuel) : 0)
           - (typeof window.reserveMaintenueBloquee === "function" ? window.reserveMaintenueBloquee(persoActuel) : 0);

    if (window.CARTE_EN_APERCU !== idCarte) {
        window.COUT_COMPETENCE_SELECTIONNEE = abordable ? cout : 0;
    } else {
        window.COUT_COMPETENCE_SELECTIONNEE = 0;
    }

    // Réinitialise tout en gardant l'état épuisé si nécessaire
    document.querySelectorAll('.banniere-carte-combat').forEach(el => {
        el.dataset.actif = "false";
        const cId = el.id.replace("combat-carte-", "");
        const cData = window.COMPETENCES_CACHE[cId];
        const estEp = (cData && (typeof window.coutFatigueCarte === "function" ? window.coutFatigueCarte(cData, persoActuel) : (parseInt(cData && cData.Fatigue) || 0)) > fatiguePerso) || el.dataset.techniqueUtilisee === "true";
        const cadre = document.getElementById(`cadre-combat-${cId}`);
        if (cadre) cadre.style.backgroundImage = `url('${estEp ? IMAGE_CADRE_EPUISE : IMAGE_CADRE_NORMAL}')`;
    });

    if (window.CARTE_EN_APERCU !== idCarte) {
        window.CARTE_EN_APERCU = idCarte;

        const estEpuise = !abordable;

        const carteDiv = document.getElementById(`combat-carte-${idCarte}`);
        const cadreDiv = document.getElementById(`cadre-combat-${idCarte}`);
        if (carteDiv && cadreDiv) {
            carteDiv.dataset.actif = "true";
            // Si la carte est épuisée, on affiche pas la cible rouge, on garde la bannière usée
            cadreDiv.style.backgroundImage = `url('${estEpuise ? IMAGE_CADRE_EPUISE : IMAGE_CADRE_SELECTIONNE}')`;
        }
        
        window.mettreAJourJaugeFatigue(cout);
        
        if (typeof window.afficherApercuCarteHD === "function") {
            window.afficherApercuCarteHD(idCarte);
        }
    } else {
        window.mettreAJourJaugeFatigue(0);
        if (typeof window.masquerApercuCarteHD === "function") {
            window.masquerApercuCarteHD();
        }
    }
    
    // Force la réactualisation visuelle des couleurs grises
    if (typeof window.actualiserBannieresEpuisees === "function") window.actualiserBannieresEpuisees();
};

// Clic global (Fermeture dans le vide)
document.addEventListener("click", function(event) {
    const btnFermer = document.getElementById('btn-fermer-combat');
    if (!btnFermer || btnFermer.style.display === 'none') return;

    const clicSurBanniere = event.target.closest('.banniere-carte-combat');
    const clicSurCarteHD = event.target.closest('#apercu-carte-hd-competence');
    // Ce garde-fou visait les flèches ◄ ► du panneau latéral, qui changeaient de
    // héros sans devoir annuler l'aperçu au passage. Le panneau n'est plus là,
    // mais la classe habille toujours les petits boutons du jeu (menu de
    // développement, réglages du plateau) : un clic dessus n'est pas « le vide »
    // non plus. On le garde, sous un nom qui dit ce qu'il couvre vraiment.
    const clicSurPetitBouton = event.target.closest('.btn-combat-switch');
    // La fenêtre de tour n'est pas "le vide" : le clic qui y lance les animations
    // ne doit pas annuler au passage le ciblage qu'on est en train de préparer.
    const clicSurVoile = event.target.closest('#voile-tour-combat');
    // LE BOUTON FIN DE TOUR NON PLUS. C'est lui qui OUVRE le ciblage depuis son
    // image « lancer » : son clic partait ici en remontant et appelait
    // nettoyerCiblage dans la foulée — la carte s'ouvrait et se refermait dans
    // le même geste, sans que rien à l'écran ne le dise. Du temps où le ciblage
    // démarrait par « Appliquer », posé SUR la carte, le cas ne pouvait pas se
    // produire (clicSurCarteHD couvrait le bouton).
    const clicSurBoutonFinTour = event.target.closest('#btn-hud-fintour');

    if (!clicSurBanniere && !clicSurCarteHD && !clicSurPetitBouton && !clicSurVoile
        && !clicSurBoutonFinTour && window.CARTE_EN_APERCU) {
        
        // 🔻 NOUVEAU : Annule le ciblage en cours si on clique dans le vide
        if (typeof window.nettoyerCiblage === "function") window.nettoyerCiblage();

        window.COUT_COMPETENCE_SELECTIONNEE = 0;
        window.mettreAJourJaugeFatigue(0); 
        
        if (typeof window.masquerApercuCarteHD === "function") {
            window.masquerApercuCarteHD();
        }
        
        document.querySelectorAll('.banniere-carte-combat').forEach(el => {
            el.dataset.actif = "false";
        });
        if (typeof window.actualiserBannieresEpuisees === "function") window.actualiserBannieresEpuisees();
    }
});

// =========================================================================
//  GESTION DE LA CAMÉRA (TABLE VIRTUELLE - VTT)
// =========================================================================

window.PLATEAU_VTT = null;
window.VTT_SCALE = 1;
window.VTT_POS_X = 0;
window.VTT_POS_Y = 0;
let isDraggingVTT = false;
let startDragX = 0;
let startDragY = 0;

window.initialiserPlateau = function() {
    if (!window.PLATEAU_VTT) {
        window.PLATEAU_VTT = new Plateau('plateau-canvas');
        window.PLATEAU_VTT.grilleMasquee = true;
        
        // 🔻 AJOUT ICI : Coupe définitivement le glissement natif de l'écran sur cette zone
        const conteneur = document.getElementById("conteneur-plateau-vtt");
        if (conteneur) {
            conteneur.style.touchAction = "none";
        }

        window.PLATEAU_VTT.renderMap();
        window.centrerPlateau();
        window.activerPanZoom();
    }
};

window.VTT_SCALE_MIN = 0.1;
window.VTT_SCALE_MAX = 5;

window.centrerPlateau = function() {
    const conteneur = document.getElementById("transform-plateau");
    if (!conteneur) return;
    
    // On s'adapte à la taille physique du conteneur (qui va changer selon l'image)
    const w = conteneur.offsetWidth || 1800;
    const h = conteneur.offsetHeight || 1800;
    
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    
    window.VTT_SCALE = Math.min(winW / w, winH / h) * 0.9; 
    
    // Les bornes de zoom sont relatives au cadrage d'origine (une petite map ne se bloquait plus au bon moment)
    window.VTT_SCALE_MIN = window.VTT_SCALE * 0.5;
    window.VTT_SCALE_MAX = window.VTT_SCALE * 8;
    
    window.VTT_POS_X = winW - (w * window.VTT_SCALE); // Bord droit de la carte collé au bord droit de l'écran à l'entrée
    window.VTT_POS_Y = (winH - (h * window.VTT_SCALE)) / 2;
    
    window.appliquerTransformPlateau();
};

// Zoom autour d'un point d'ancrage. Le facteur est recalculé APRÈS bridage :
// sinon, une fois la limite atteinte, la carte continuait de glisser sans zoomer.
window.appliquerZoomVTT = function(facteurDemande, ancreX, ancreY) {
    const echelleVoulue = window.VTT_SCALE * facteurDemande;
    const nouvelleEchelle = Math.min(Math.max(echelleVoulue, window.VTT_SCALE_MIN), window.VTT_SCALE_MAX);
    const facteurReel = nouvelleEchelle / window.VTT_SCALE;

    window.VTT_POS_X = ancreX - (ancreX - window.VTT_POS_X) * facteurReel;
    window.VTT_POS_Y = ancreY - (ancreY - window.VTT_POS_Y) * facteurReel;
    window.VTT_SCALE = nouvelleEchelle;

    window.appliquerTransformPlateau();
};

let frameTransformVTT = null;

// LES TRAITS DE L'IPAD AIR (Nico, v251 : « quand je déplace la caméra, j'ai
// des sortes de traits, que je n'ai pas sur iPad Pro et PC »). Sur la photo,
// ils restent DANS des cases : ce sont les voiles des zones procédurales
// (brume, fumée, flammes, poussière des gravats) — une texture qui dérive au
// vent, découpée par un masque, sous un plateau zoomé. Pendant que la caméra
// bouge, le compositeur d'un iPad moins puissant doit refaire ce masque à
// chaque image, et laisse des lignes. Les voiles s'effacent donc le temps du
// mouvement et reviennent en fondu dès qu'il s'arrête : le sol de la zone,
// ses éclats et ses lueurs, eux, restent.
let minuteurCameraVTT = null;
function cameraEnMouvement() {
    const plateau = document.getElementById("conteneur-plateau-vtt");
    if (!plateau) return;
    plateau.classList.add("camera-en-mouvement");
    clearTimeout(minuteurCameraVTT);
    minuteurCameraVTT = setTimeout(() => {
        plateau.classList.remove("camera-en-mouvement");
        plateau.querySelectorAll(".zone-proc-voiles").forEach(v => {
            if (typeof v.animate === "function") v.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: "ease-out" });
        });
    }, 450);
}

window.appliquerTransformPlateau = function() {
    cameraEnMouvement();
    const conteneur = document.getElementById("transform-plateau");
    const transformation = `translate(${window.VTT_POS_X}px, ${window.VTT_POS_Y}px) scale(${window.VTT_SCALE})`;
    if (conteneur) conteneur.style.transform = transformation;
    // Le brouillard de l'aveuglé vit dans son propre calque, au-dessus des
    // pions : il suit le plateau à l'identique.
    const brouillard = document.getElementById("transform-brouillard");
    if (brouillard) brouillard.style.transform = transformation;
    // Les murs de terre aussi (au-dessus des pions, murs_terre.js).
    const murs = document.getElementById("transform-murs");
    if (murs) murs.style.transform = transformation;

    // Les pions ne subissent pas ce scale : on les repositionne à la main, une fois par frame
    if (frameTransformVTT) return;
    frameTransformVTT = requestAnimationFrame(() => {
        frameTransformVTT = null;
        window.repositionnerTokensVTT();
    });
};

window.VTT_MODE_EFFACEMENT = false;
window.VTT_MODE_MURS = false;
window.VTT_MODE_DIFFICILE = false;
// Le pinceau des cases d'apparition des ennemis (v261) : là où les créatures
// d'une rencontre, et leurs renforts, entrent sur le plateau.
window.VTT_MODE_SPAWN = false;
let isPaintingVTT = false;
let currentPaintAction = null; // 'delete', 'restore', 'block', 'unblock', 'difficult', 'undifficult', 'spawn', 'unspawn'

// Un pinceau en main (gomme, murs, difficile ou apparition des ennemis) ?
const pinceauVTTEnMain = () => !!(window.VTT_MODE_EFFACEMENT || window.VTT_MODE_MURS
                                  || window.VTT_MODE_DIFFICILE || window.VTT_MODE_SPAWN);

// Ce que fera tout le geste qui commence sur cette case : poser la couche si
// elle n'y est pas, l'enlever si elle y est.
function actionDuPinceauVTT(state) {
    if (window.VTT_MODE_EFFACEMENT) return state.isDeleted ? 'restore' : 'delete';
    if (window.VTT_MODE_MURS) return state.isBlocked ? 'unblock' : 'block';
    if (window.VTT_MODE_DIFFICILE) return state.isDifficult ? 'undifficult' : 'difficult';
    if (window.VTT_MODE_SPAWN) return state.isSpawnEnnemi ? 'unspawn' : 'spawn';
    return null;
}
let dernierHexPeint = null;
let framePeintureVTT = null;

// Regroupe tous les renderMap() d'un même geste en un seul par frame (au lieu d'un par
// evenement pointer/touch, qui peut arriver a 60+ fois/seconde pendant qu'on peint).
function demanderRenderPeintureVTT() {
    if (framePeintureVTT) return;
    framePeintureVTT = requestAnimationFrame(() => {
        framePeintureVTT = null;
        if (window.PLATEAU_VTT) window.PLATEAU_VTT.renderMap();
    });
}

// Applique l'outil actif (gomme/murs/difficile) sur une case, en ignorant les evenements
// repetes sur la MEME case (le doigt qui bouge de quelques pixels sans changer d'hexagone).
function peindreHexVTT(hex, forcer) {
    if (!hex) return;
    const cle = hex.q + "," + hex.r;
    if (!forcer && cle === dernierHexPeint) return;
    dernierHexPeint = cle;

    if (window.VTT_MODE_EFFACEMENT) {
        window.PLATEAU_VTT.setCaseState(hex.q, hex.r, { isDeleted: currentPaintAction === 'delete' });
    } else if (window.VTT_MODE_MURS) {
        window.PLATEAU_VTT.setCaseState(hex.q, hex.r, { isBlocked: currentPaintAction === 'block' });
    } else if (window.VTT_MODE_DIFFICILE) {
        window.PLATEAU_VTT.setCaseState(hex.q, hex.r, { isDifficult: currentPaintAction === 'difficult' });
    } else if (window.VTT_MODE_SPAWN) {
        window.PLATEAU_VTT.setCaseState(hex.q, hex.r, { isSpawnEnnemi: currentPaintAction === 'spawn' });
    }
    demanderRenderPeintureVTT();
}

window.activerPanZoom = function() {
    const conteneur = document.getElementById("conteneur-plateau-vtt");
    if (!conteneur) return;

    function getHexFromMouse(clientX, clientY) {
        if (!window.PLATEAU_VTT) return null;
        const canvasX = (clientX - window.VTT_POS_X) / window.VTT_SCALE;
        const canvasY = (clientY - window.VTT_POS_Y) / window.VTT_SCALE;
        return window.PLATEAU_VTT.pixelToHex(canvasX, canvasY);
    }

    // --- ZOOM SOURIS (Molette PC) ---
    conteneur.addEventListener("wheel", (e) => {
        e.preventDefault();
        const zoomIntensity = 0.08;
        const wheel = e.deltaY < 0 ? 1 : -1;
        const zoomFactor = Math.exp(wheel * zoomIntensity);
        
        window.appliquerZoomVTT(zoomFactor, e.clientX, e.clientY);
    }, { passive: false });

    // --- SOURIS (Pan & Peinture PC) ---
    conteneur.addEventListener("mousedown", (e) => {
        if (conteneur.contains(e.target)) {
            if (pinceauVTTEnMain()) {
                isPaintingVTT = true;
                dernierHexPeint = null;
                const hex = getHexFromMouse(e.clientX, e.clientY);
                if (hex) {
                    currentPaintAction = actionDuPinceauVTT(window.PLATEAU_VTT.getCaseState(hex.q, hex.r));
                    peindreHexVTT(hex, true);
                }
            } else {
                isDraggingVTT = true;
                startDragX = e.clientX - window.VTT_POS_X;
                startDragY = e.clientY - window.VTT_POS_Y;
                conteneur.style.cursor = "grabbing";
            }
        }
    });

    window.addEventListener("mousemove", (e) => {
        if (isPaintingVTT && pinceauVTTEnMain()) {
            peindreHexVTT(getHexFromMouse(e.clientX, e.clientY), false);
            return;
        }

        if (!isDraggingVTT) return;
        window.VTT_POS_X = e.clientX - startDragX;
        window.VTT_POS_Y = e.clientY - startDragY;
        window.appliquerTransformPlateau();
    });

    window.addEventListener("mouseup", () => {
        isDraggingVTT = false;
        isPaintingVTT = false;
        if (conteneur) conteneur.style.cursor = "grab";
    });

    // --- TACTILE AVANCÉ IPAD (Pinch & Pan & Paint) ---
    let lastPinchDist = 0;
    let lastPinchCenter = { x: 0, y: 0 };

    conteneur.addEventListener("touchstart", (e) => {
        if (conteneur.contains(e.target)) {
            if (e.touches.length === 1) {
                if (pinceauVTTEnMain()) {
                    isPaintingVTT = true;
                    dernierHexPeint = null;

                    // NOUVEAU : Délai de 100ms pour laisser le temps au 2ème doigt de se poser (Pinch to zoom)
                    window.vttPaintTimeout = setTimeout(() => {
                        if (isPaintingVTT && window.PLATEAU_VTT) {
                            const hex = getHexFromMouse(e.touches[0].clientX, e.touches[0].clientY);
                            if (hex) {
                                currentPaintAction = actionDuPinceauVTT(window.PLATEAU_VTT.getCaseState(hex.q, hex.r));
                                peindreHexVTT(hex, true);
                            }
                        }
                    }, 100);

                } else {
                    isDraggingVTT = true;
                    startDragX = e.touches[0].clientX - window.VTT_POS_X;
                    startDragY = e.touches[0].clientY - window.VTT_POS_Y;
                }
            } else if (e.touches.length === 2) {
                // C'est un zoom ! On annule immédiatement le pinceau du 1er doigt
                if (e.cancelable) e.preventDefault();
                clearTimeout(window.vttPaintTimeout);
                isDraggingVTT = false;
                isPaintingVTT = false;
                lastPinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
                lastPinchCenter = { x: (e.touches[0].clientX + e.touches[1].clientX) / 2, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 };
            }
        }
    }, { passive: false });

    conteneur.addEventListener("touchmove", (e) => {
        if (isDraggingVTT || isPaintingVTT || e.touches.length === 2) {
            if (e.cancelable) e.preventDefault(); 
        }

        if (e.touches.length === 1) {
            if (isPaintingVTT && pinceauVTTEnMain()) {
                peindreHexVTT(getHexFromMouse(e.touches[0].clientX, e.touches[0].clientY), false);
                return;
            }

            if (isDraggingVTT) {
                window.VTT_POS_X = e.touches[0].clientX - startDragX;
                window.VTT_POS_Y = e.touches[0].clientY - startDragY;
                window.appliquerTransformPlateau();
            }
        } else if (e.touches.length === 2) {
            const currentDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            const currentCenter = { x: (e.touches[0].clientX + e.touches[1].clientX) / 2, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 };

            if (lastPinchDist > 0) {
                // 1. On suit le déplacement des deux doigts
                window.VTT_POS_X += currentCenter.x - lastPinchCenter.x;
                window.VTT_POS_Y += currentCenter.y - lastPinchCenter.y;
                // 2. Puis on zoome autour de leur centre (bridage géré dans appliquerZoomVTT)
                window.appliquerZoomVTT(currentDist / lastPinchDist, currentCenter.x, currentCenter.y);
            }

            lastPinchDist = currentDist;
            lastPinchCenter = currentCenter;
        }
    }, { passive: false });

    conteneur.addEventListener("touchend", (e) => {
        clearTimeout(window.vttPaintTimeout);
        isPaintingVTT = false;
        
        if (e.touches.length === 1) {
            lastPinchDist = 0;
            if (!pinceauVTTEnMain()) {
                isDraggingVTT = true;
                startDragX = e.touches[0].clientX - window.VTT_POS_X;
                startDragY = e.touches[0].clientY - window.VTT_POS_Y;
            }
        } else if (e.touches.length === 0) {
            isDraggingVTT = false;
            lastPinchDist = 0;
        }
    });

    // iOS coupe parfois le geste (appel, geste système…) : sans ça l'état restait bloqué et la carte partait en glissade
    conteneur.addEventListener("touchcancel", () => {
        clearTimeout(window.vttPaintTimeout);
        isPaintingVTT = false;
        isDraggingVTT = false;
        lastPinchDist = 0;
    });
};

// =========================================================================
//  GESTION DU MENU DÉVELOPPEUR (COMBAT)
// =========================================================================

window.toggleMenuCombat = function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    
    const menuDev = document.getElementById("menu-dev-combat");
    if (!menuDev) return;
    
    if (menuDev.classList.contains("ouvert")) {
        window.fermerMenusCoulissantsCombat();
    } else {
        menuDev.classList.add("ouvert");
        menuDev.style.top = "var(--marge-haute)"; // Glisse depuis le haut (v519 : sous la bande noire de l'iPad)
    }
    if (typeof window.positionnerBandeauApparition === "function") window.positionnerBandeauApparition();
};

window.fermerMenusCoulissantsCombat = function(e) {
    const evt = e || (typeof window.event !== 'undefined' ? window.event : null);
    if (evt && evt.target && evt.target.tagName === 'BUTTON' && typeof window.jouerSonClic === "function") {
        window.jouerSonClic();
    }
    const menuDev = document.getElementById("menu-dev-combat");
    if (menuDev) {
        menuDev.classList.remove("ouvert");
        menuDev.style.top = "-150px"; // Repart se cacher en haut
    }
    if (typeof window.positionnerBandeauApparition === "function") window.positionnerBandeauApparition();
};

// =========================================================================
//  GESTION DEV : MAPS ET ÉCHELLES (SYNCHRONISÉES EN BDD)
// =========================================================================

window.UNSUBSCRIBE_VTT = null;

function urlsVTTIdentiques(currentSrc, targetUrl) {
    if (!targetUrl) return !currentSrc;
    try {
        return new URL(currentSrc, window.location.href).href === new URL(targetUrl, window.location.href).href;
    } catch {
        return currentSrc === targetUrl;
    }
}

// L'écouteur qui tourne en arrière-plan chez tous les joueurs
// (v335) Le plateau de combat au premier besoin (plus à l'entrée en partie, app.js) :
// la toile, puis l'écoute du terrain (Combat_VTT) qui y pose la carte et les pions.
window.assurerPlateauCombat = function() {
    if (!window.ID_PARTIE_COURANTE) return false;
    if (window.UNSUBSCRIBE_VTT && window.PLATEAU_VTT) return true;
    window.ecouterTerrainVTT();
    return true;
};
window.ecouterTerrainVTT = function() {
    if (!window.ID_PARTIE_COURANTE) return;
    if (window.UNSUBSCRIBE_VTT) window.UNSUBSCRIBE_VTT(); 
    
    if (typeof window.initialiserPlateau === "function") {
        window.initialiserPlateau();
    }

    window.UNSUBSCRIBE_VTT = onSnapshot(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), (snap) => {
        if (snap.exists()) {
            const data = snap.data();

            // LE TERRAIN TEL QU'IL EST ENREGISTRÉ, gardé de côté : c'est lui
            // qu'on remet quand un pinceau est reposé sans être validé (voir
            // fermerCombat).
            window.TERRAIN_VTT_ENREGISTRE = {
                supprimees: data.Tuiles_Supprimees || [],
                murs: data.Tuiles_Murs || [],
                difficiles: data.Tuiles_Difficiles || [],
                spawns: data.Tuiles_Spawn_Ennemis || []
            };

            // UNE COUCHE EN COURS DE PEINTURE N'EST PAS ÉCRASÉE. Chaque
            // instantané de ce document — un pion qui bouge, une Illusion,
            // l'échelle de la grille — rapporte AUSSI les listes enregistrées,
            // et les réappliquer remettait toute la couche à zéro : les murs
            // que le MJ venait de peindre, pas encore validés, s'effaçaient
            // sous ses yeux, et l'œil d'or ne pouvait plus les montrer à
            // personne. Tant que son pinceau est en main, c'est ce poste-ci
            // qui a raison sur cette couche ; il l'enregistre en le reposant.

            // NOUVEAU : On applique les trous d'abord...
            if (data.Tuiles_Supprimees !== undefined && !window.VTT_MODE_EFFACEMENT) {
                window.appliquerTuilesSupprimees(data.Tuiles_Supprimees);
            }

            // NOUVEAU : ...puis les murs
            if (data.Tuiles_Murs !== undefined && !window.VTT_MODE_MURS) {
                window.appliquerMurs(data.Tuiles_Murs);
            }

            // NOUVEAU : Application du terrain difficile
            if (data.Tuiles_Difficiles !== undefined && !window.VTT_MODE_DIFFICILE) {
                window.appliquerTerrainDifficile(data.Tuiles_Difficiles);
            }

            // Les cases d'apparition des ennemis (v261) : sur tous les postes,
            // puisque le cerveau — qui fait entrer les renforts — peut être
            // un autre appareil que celui du MJ.
            if (data.Tuiles_Spawn_Ennemis !== undefined && !window.VTT_MODE_SPAWN) {
                window.appliquerSpawnEnnemis(data.Tuiles_Spawn_Ennemis);
            }

            // ...puis on gère la grille en elle-même !
            if (data.URL_Map !== undefined && data.Taille_Hex !== undefined) {
                const opacite = data.Opacite_Grille !== undefined ? data.Opacite_Grille : 0.8;
                window.appliquerTerrain(data.URL_Map, data.Taille_Hex, opacite);
            }

            // Une partie sauvée avant la correction peut encore contenir des pions
            // rangés à plat : on les remet en place, le snapshot suivant les dessine.
            if (typeof window.reparerPionsAPlat === "function") window.reparerPionsAPlat(data);

            // LE CERVEAU, QUAND IL TIENT DÉJÀ CE COMBAT, EST LA SEULE AUTORITÉ
            // SUR LA POSITION. Ce document (Combat_VTT) reste la vérité du
            // TERRAIN — murs, trous, apparence d'un pion — mais sa carte
            // `Tokens` ne reçoit plus une seule écriture de position depuis
            // que les déplacements vivent dans l'état du cerveau : elle se
            // fige au moment où le combat s'ouvre, sauf pour les rares
            // écritures encore couturées (une Illusion qui range son image).
            //
            // Avant ce filet, CHAQUE instantané de ce document — un mur posé,
            // une Illusion qui naît — reposait cette photo figée par-dessus
            // les positions à jour de tout le monde : les pions sautaient en
            // arrière d'un coup, le temps que la prochaine action du cerveau
            // les remette en place. Voir fusionnerPionsVTT (pont_combat.js) :
            // on reprend de Firestore ce que le cerveau ignore (l'apparence),
            // jamais ce qu'il sait mieux (la position).
            const etatCerveauOuvert = typeof window.regimeDuJeu === "function" && window.regimeDuJeu()
                && window.regimeDuJeu().etatPublie();
            const combattantsDuCerveau = etatCerveauOuvert ? etatCerveauOuvert.combattants : null;

            // 🔻 NOUVEAU : Lecture des Pions (Tokens) depuis Firebase 🔻
            if (data.Tokens !== undefined) {
                // UN PION EN PLEINE MARCHE GARDE SA POSITION. La case d'arrivée
                // et l'ordre d'animer voyagent dans deux documents différents,
                // et rien ne garantit l'ordre d'arrivée : quand la case gagnait
                // la course, le pion se téléportait à destination, puis
                // l'animation le ramenait au départ pour rejouer son trajet —
                // avec, au passage, la mise en scène des attaques
                // d'opportunité qu'il venait pourtant de subir.
                // DEUX CHOSES DIFFÉRENTES, ET C'EST TOUT LE POINT :
                //  — TOKENS_VTT_DATA porte la VÉRITÉ DE LA BASE. C'est elle que
                //    lisent les portées, les cases occupées, le calcul de
                //    chemin : ce qui doit raisonner juste, même quand l'écran
                //    est en retard.
                //  — l'ÉCRAN, lui, garde le pion là où il est tant que le
                //    journal ne l'a pas fait marcher ici (redessinerPions).
                // Ranger la position protégée dans TOKENS_VTT_DATA, comme
                // avant, effaçait la case d'arrivée : le pion revenait à son
                // point de départ sitôt le trajet rejoué.
                window.TOKENS_VTT_DATA = (combattantsDuCerveau && window.pontCombat
                                          && typeof window.pontCombat.fusionnerPionsVTT === "function")
                    ? window.pontCombat.fusionnerPionsVTT(data.Tokens, window.TOKENS_VTT_DATA, combattantsDuCerveau)
                    : (data.Tokens || {});
                if (typeof window.redessinerPions === "function") window.redessinerPions();
            } else if (!combattantsDuCerveau) {
                window.TOKENS_VTT_DATA = {};
                if (typeof window.appliquerTokensVTT === "function") window.appliquerTokensVTT({});
            }

            // 🔻 NOUVEAU : Zones persistantes (Persistance de terrain) 🔻
            //
            // Une fois le combat ouvert sous le cerveau, ce champ ne reçoit
            // plus une seule écriture (les nappes vivent dans l'état, voir
            // moteur_pur.js/creerZonePure) : il reste figé sur ce qu'il
            // valait à l'ouverture, le plus souvent rien. Le relire ici
            // effacerait, à chaque instantané de ce document, une zone que
            // le cerveau vient pourtant de poser — jusqu'à ce que sa propre
            // projection (poserZones, regime_cerveau.js) la redessine.
            if (!combattantsDuCerveau) {
                window.ZONES_PERSISTANTES = data.Zones_Persistantes || {};
                if (typeof window.appliquerZonesPersistantes === "function") {
                    window.appliquerZonesPersistantes();
                }
            }
        }
    });
};

// La fonction qui peint l'image, l'échelle ET L'OPACITÉ
window.appliquerTerrain = function(url, scale, opacity) {
    if (!window.PLATEAU_VTT) return;
    const imgEl = document.getElementById("image-map-vtt");
    const conteneurTransform = document.getElementById("transform-plateau");
    if (!imgEl || !conteneurTransform) return;

    // Fond de carte de combat : souvent une image generee en tres haute resolution, inutile
    // de la faire decoder a taille reelle par l'iPad. On compare/assigne toujours CETTE
    // version (jamais l'URL brute) pour que le test anti-rechargement reste cohérent.
    const url2 = url && globalThis.IMAGES.url(url, "plateau");

    // Anti-scintillement global (URL, Taille, Opacité)
    if (urlsVTTIdentiques(imgEl.src, url2) && window.PLATEAU_VTT.hexSize === scale && Math.abs(window.PLATEAU_VTT.gridOpacity - opacity) < 0.001) return;

    window.PLATEAU_VTT.hexSize = scale;
    window.PLATEAU_VTT.hexWidth = 2 * scale;
    window.PLATEAU_VTT.hexHeight = Math.sqrt(3) * scale;
    
    // Application de l'opacité
    window.PLATEAU_VTT.gridOpacity = opacity;
    
    const labelTaille = document.getElementById("label-taille-hexa");
    if (labelTaille) labelTaille.innerText = scale;
    
    const labelOpa = document.getElementById("label-opacite-hexa");
    if (labelOpa) labelOpa.innerText = opacity.toFixed(1);

    const appliquerMapChargee = function() {
        imgEl.style.display = "block";
        const w = imgEl.naturalWidth;
        const h = imgEl.naturalHeight;
        conteneurTransform.style.width = w + "px";
        conteneurTransform.style.height = h + "px";
        window.PLATEAU_VTT.resize(w, h);
        window.PLATEAU_VTT.renderMap();
        window.centrerPlateau();
        
        // 🔻 CORRECTION : On place les pions UNE FOIS que l'image a donné ses dimensions !
        if (typeof window.appliquerTokensVTT === "function") {
            window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
        }
    };

    if (!urlsVTTIdentiques(imgEl.src, url2) && url !== "") {
        imgEl.onload = appliquerMapChargee;
        imgEl.src = url2;
        if (imgEl.complete && imgEl.naturalWidth > 0) appliquerMapChargee();
    } else {
        // Changement d'échelle/opacité seul, ou repeinture sans nouvelle image
        window.PLATEAU_VTT.renderMap();
        
        // 🔻 CORRECTION : On replace les pions si le MJ change la taille de la grille en direct !
        if (typeof window.appliquerTokensVTT === "function") {
            window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
        }
    }
};

window.chargerMapTest = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.ID_PARTIE_COURANTE) return;

    const imgUrl = globalThis.IMAGES.url("img:arene_s5qs3e.png", 1280);
    const scale = window.PLATEAU_VTT ? window.PLATEAU_VTT.hexSize : 60;
    const opacity = window.PLATEAU_VTT ? window.PLATEAU_VTT.gridOpacity : 0.8;
    
    console.log("[VTT] Envoi de la map en base de données...");

    try {
        await setDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), {
            URL_Map: imgUrl,
            Taille_Hex: scale,
            Opacite_Grille: opacity
        }, { merge: true });
    } catch(e) {
        console.error("Erreur synchro map :", e);
    }
};

window.sauvegarderEchelleVTT = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) return;
    
    const imgEl = document.getElementById("image-map-vtt");
    const url = imgEl ? imgEl.src || "" : "";
    const btn = document.getElementById("btn-ok-echelle");
    if (btn) btn.innerText = "⏳";

    try {
        await setDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), {
            URL_Map: url,
            Taille_Hex: window.PLATEAU_VTT.hexSize
        }, { merge: true });
        
        if (btn) {
            btn.innerText = "✔️";
            setTimeout(() => btn.innerText = "OK", 1500);
        }
    } catch(e) {
        console.error("Erreur synchro échelle :", e);
        if (btn) btn.innerText = "❌";
    }
};

// =========================================================================
//  GESTION DEV : PIONS (TOKENS) SUR LA TABLE VIRTUELLE
// =========================================================================
window.TOKENS_VTT_DATA = window.TOKENS_VTT_DATA || {};
window.TOKEN_SELECTIONNE = window.TOKEN_SELECTIONNE ?? null;
window.VTT_MODE_DEPLACEMENT = false;

let vttClicStartX = 0;
let vttClicStartY = 0;

document.addEventListener("mousedown", e => { vttClicStartX = e.clientX; vttClicStartY = e.clientY; });
document.addEventListener("touchstart", e => { if (e.touches.length > 0) { vttClicStartX = e.touches[0].clientX; vttClicStartY = e.touches[0].clientY; } });

window.toggleModeDeplacementToken = function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    window.VTT_MODE_DEPLACEMENT = !window.VTT_MODE_DEPLACEMENT;
    
    const btn = document.getElementById("btn-move-token");
    if (btn) {
        if (window.VTT_MODE_DEPLACEMENT) {
            btn.classList.add("actif");
            btn.style.filter = "drop-shadow(0 0 15px rgba(255, 215, 0, 0.9))";
        } else {
            btn.classList.remove("actif");
            btn.style.filter = "drop-shadow(0 0 8px rgba(255,255,255,0.3))";
            window.TOKEN_SELECTIONNE = null;
            const label = document.getElementById("label-taille-token");
            if (label) label.innerText = "--";
            window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
        }
    }
};

// Clic global (Sélection, Déplacement ou Désélection)
document.addEventListener("click", async function(event) {
    if (Math.abs(event.clientX - vttClicStartX) > 10 || Math.abs(event.clientY - vttClicStartY) > 10) return;

    // 🔻 NOUVEAU : On ignore le clic s'il est sur la piste d'initiative
    // LE HUD N'EST PAS LE PLATEAU. Ce qu'on y clique (fin de tour, engrenage,
    // repos long) ne doit ni tracer un pas de déplacement, ni tomber dans la
    // désélection « clic dans le vide » du bas de cette fonction : celle-ci
    // remet TOKEN_SELECTIONNE à null et redessine les pions, ce qui EFFACE au
    // passage les anneaux du ciblage que le bouton fin de tour vient tout juste
    // d'ouvrir. Du temps où le ciblage partait du bouton « Appliquer », posé
    // sur l'aperçu de la carte, le cas ne pouvait pas se produire.
    if (event.target.closest(".token-vtt") || event.target.closest("#menu-dev-combat")
        || event.target.closest("#piste-initiative") || event.target.closest("#combat-hud-bas-droite")
        || event.target.closest("#volet-competences")
        || event.target.closest("#apercu-carte-hd-competence")) return;

    // UN MUR DE TERRE VISÉ : pendant un ciblage (hors zone), toucher la case
    // d'un mur le désigne comme cible (moteur_effets.js, ajouterMurCiblage).
    if (window.ETAT_CIBLAGE && window.ETAT_CIBLAGE.actif && !window.ETAT_CIBLAGE.isZone
        && typeof window.murEnCase === "function" && window.PLATEAU_VTT) {
        const conteneurMur = document.getElementById("conteneur-plateau-vtt");
        if (conteneurMur && conteneurMur.contains(event.target)) {
            const hexMur = window.PLATEAU_VTT.pixelToHex((event.clientX - window.VTT_POS_X) / window.VTT_SCALE,
                                                         (event.clientY - window.VTT_POS_Y) / window.VTT_SCALE);
            const mur = hexMur && window.murEnCase(hexMur.q, hexMur.r);
            if (mur) { window.ajouterCibleCiblage(mur.id); return; }
        }
    }

    // UN CLIC SUR LA CARTE REFERME LE VOLET. C'est la seconde façon de le
    // ranger, avec son bouton — et la plus naturelle : on a vu ses techniques,
    // on revient au plateau. Les exclusions ci-dessus comptent autant que la
    // ligne elle-même : cliquer DANS le volet, sur une bannière ou sur la carte
    // ouverte en grand, ce n'est pas cliquer sur la carte du monde.
    if (window.VOLET_COMPETENCES_OUVERT && typeof window.fermerVoletCompetences === "function") {
        window.fermerVoletCompetences();
    }

    if (window.TOKEN_SELECTIONNE) {
        
        // 🔻 NOUVEAU : VERIFIER SI C'EST MON TOUR POUR TRACER UN CHEMIN 🔻
        const partie = window.PARTIE_DATA || {};
        const queue = partie.File_Attente_Combat || [];
        const phase = partie.Phase_Combat || "Preparation";
        const monId = localStorage.getItem("ID_JOUEUR_COURANT");
        const persoSelectionne = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === window.TOKEN_SELECTIONNE);
        
        const estMonTour = (
            phase === "Resolution" &&
            queue.length > 0 &&
            queue[0].idPersonnage === window.TOKEN_SELECTIONNE &&
            persoSelectionne && window.commandeParMoi(persoSelectionne, monId)
        );
        // Le déplacement ne se referme plus après une première validation : tant
        // que la carte n'est pas lancée (et son lancement met fin au tour), le
        // personnage peut repartir d'où il s'est arrêté. Le barème du coût, lui,
        // continue de grimper — cf. window.pasDejaParcourus.

        // L'Immobilisation bloque tout déplacement volontaire (mais pas les
        // déplacements subis comme Poussée/Traction/Peur, qui ne passent pas par ce clic de
        // tracé de chemin).
        const estImmobilise = persoSelectionne && persoSelectionne.Etats_Alteres
            && persoSelectionne.Etats_Alteres.some(e => e.nom === "Immobilisation");

        // LA COMPÉTENCE EST PARTIE, LE TOUR EST FINI (Nico, v255 : « une fois la
        // compétence jouée, on ne peut plus sélectionner de déplacement avec son
        // perso pour le tour en cours »). La carte clôt le tour, mais l'écran ne
        // le sait qu'une fois le pas du cerveau rejoué : entre les deux — l'aller-
        // retour, puis l'animation de la carte —, ce clic traçait encore un
        // chemin. La demande en vol (regime_cerveau.js) le dit dès l'envoi.
        if (estMonTour && !window.VTT_MODE_DEPLACEMENT && window.competenceDejaJouee(window.TOKEN_SELECTIONNE)) {
            const tk = window.TOKENS_VTT_DATA[window.TOKEN_SELECTIONNE];
            if (tk && typeof window.afficherMessageFlottantHex === "function") {
                window.afficherMessageFlottantHex(tk.q, tk.r, "Compétence jouée : plus de déplacement", "#aaaaaa");
            }
            return;
        }

        if (estMonTour && estImmobilise && !window.VTT_MODE_DEPLACEMENT) {
            const tk = window.TOKENS_VTT_DATA[window.TOKEN_SELECTIONNE];

            if (tk && typeof window.afficherMessageFlottantHex === "function") {
                window.afficherMessageFlottantHex(tk.q, tk.r, "Immobilisé !", "#aaaaaa");
            }
            return;
        }

        if (estMonTour && !window.VTT_MODE_DEPLACEMENT) {
            const conteneur = document.getElementById("conteneur-plateau-vtt");
            if (conteneur && conteneur.contains(event.target) && window.PLATEAU_VTT) {
                const canvasX = (event.clientX - window.VTT_POS_X) / window.VTT_SCALE;
                const canvasY = (event.clientY - window.VTT_POS_Y) / window.VTT_SCALE;
                const hex = window.PLATEAU_VTT.pixelToHex(canvasX, canvasY);
                
                // Initialise le point de départ du chemin
                if (window.CHEMIN_MOUVEMENT.length === 0) {
                    window.CHEMIN_START_NODE = {
                        q: window.TOKENS_VTT_DATA[window.TOKEN_SELECTIONNE].q,
                        r: window.TOKENS_VTT_DATA[window.TOKEN_SELECTIONNE].r
                    };
                }
                
                window.ajouterEtapeMouvement(hex.q, hex.r);
                return;
            }
        }

        if (window.VTT_MODE_DEPLACEMENT) {
            const conteneur = document.getElementById("conteneur-plateau-vtt");
            if (conteneur && conteneur.contains(event.target) && window.PLATEAU_VTT) {
                
                const canvasX = (event.clientX - window.VTT_POS_X) / window.VTT_SCALE;
                const canvasY = (event.clientY - window.VTT_POS_Y) / window.VTT_SCALE;
                const hex = window.PLATEAU_VTT.pixelToHex(canvasX, canvasY);
                
                const state = window.PLATEAU_VTT.getCaseState(hex.q, hex.r);
                // Même règle que pour un déplacement de combat : seuls les pions
                // réellement présents et debout occupent une case. L'ancien
                // décompte prenait aussi les morts (dont le pion a disparu) et les
                // fantômes, et refusait des cases visiblement libres.
                const isOccupied = window.caseOccupeeParVivant(hex.q, hex.r);

                if (!state.isDeleted && !state.isBlocked && !isOccupied) {
                    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
                    
                    window.TOKENS_VTT_DATA[window.TOKEN_SELECTIONNE].q = hex.q;
                    window.TOKENS_VTT_DATA[window.TOKEN_SELECTIONNE].r = hex.r;
                    
                    window.TOKEN_SELECTIONNE = null;
                    const label = document.getElementById("label-taille-token");
                    if (label) label.innerText = "--";
                    window.appliquerTokensVTT(window.TOKENS_VTT_DATA);

                    // L'écriture était silencieuse : si elle échouait, le pion
                    // semblait déplacé à l'écran puis revenait à sa case au premier
                    // rafraîchissement, sans que rien ne l'explique.
                    if (!window.ID_PARTIE_COURANTE) {
                        console.warn("Déplacement libre non enregistré : aucune partie ouverte.");
                    } else {
                        try {
                            await window.enregistrerPionsVTT(window.TOKEN_SELECTIONNE);
                        } catch (e) {
                            console.error("Déplacement libre : enregistrement du pion impossible.", e);
                        }
                    }
                    
                    return; 
                }
            }
        }

        window.TOKEN_SELECTIONNE = null;
        const label = document.getElementById("label-taille-token");
        if (label) label.innerText = "--";
        window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
    }
});

window.changerTailleToken = function(delta) {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    
    if (!window.TOKEN_SELECTIONNE) {
        alert("Sélectionnez d'abord un pion sur la carte en cliquant dessus.");
        return;
    }
    
    let tokenData = window.TOKENS_VTT_DATA[window.TOKEN_SELECTIONNE];
    if (!tokenData) return;
    
    let taille = tokenData.taille || 55;
    taille += delta;
    if (taille < 20) taille = 20; 
    if (taille > 400) taille = 400; 
    
    tokenData.taille = taille;
    const label = document.getElementById("label-taille-token");
    if (label) label.innerText = taille;
    
    // Redessine localement et instantanément
    window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
};

window.sauvegarderTailleToken = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.ID_PARTIE_COURANTE || !window.TOKEN_SELECTIONNE) return;
    
    const btn = document.getElementById("btn-ok-taille-token");
    if (btn) btn.innerText = "⏳";

    try {
        await window.enregistrerPionsVTT(window.TOKEN_SELECTIONNE);
        
        if (btn) {
            btn.innerText = "✔️";
            setTimeout(() => btn.innerText = "OK", 1500);
        }
    } catch(e) {
        console.error("Erreur synchro taille token :", e);
        if (btn) btn.innerText = "❌";
    }
};

// =========================================================================
//  GESTION DU FOCUS ET DE LA CAMÉRA (PANNEAU ET CARTE)
// =========================================================================

// LA VISIONNEUSE A ÉTÉ SUPPRIMÉE, ET C'ÉTAIT LE PLUS URGENT DE CE MÉNAGE.
//
// Trois fonctions vivaient ici : afficherDansPanneauGauche, qui installait dans
// le panneau le combattant qu'on venait de cliquer — créature comprise — en
// REMPLAÇANT window.COMBAT_PERSOS_JOUEUR par [lui] et en mettant la vraie liste
// de côté dans COMBAT_PERSOS_JOUEUR_BACKUP ; restaurerPanneauGauche, qui
// défaisait l'échange ; et panneauVerrouilleParIA, qui empêchait une créature
// de s'y installer au milieu du sort d'une autre.
//
// C'ÉTAIT UNE VISIONNEUSE QUI SE FAISAIT PASSER POUR UNE AUTORITÉ, et elle a
// coûté trois défauts distincts, signalés trois fois par le joueur : le bouton
// de fin de tour éteint, la carte qui refusait de se lancer, et le combat qu'on
// ne pouvait plus démarrer. À chaque fois, du code demandait « qui joue ? » ou
// « à qui est cette carte ? » à COMBAT_PERSOS_JOUEUR, et recevait la réponse
// « au gnoll qu'on regarde ».
//
// Sans le panneau, l'échange n'a plus d'objet : COMBAT_PERSOS_JOUEUR est la
// liste des héros de ce poste, elle ne bouge plus, et le piège ne peut pas
// revenir. Les gardes qu'il avait fallu poser (mesHerosDeCombat, herosDuPoste,
// lanceurDuCiblage) restent justes, mais elles n'ont plus rien à contourner.
//
// Cliquer sur un pion le SÉLECTIONNE, et c'est tout ce que ça fait.

window.centrerMapSurToken = function(idPersonnage) {
    if (!window.PLATEAU_VTT || !window.TOKENS_VTT_DATA || !window.TOKENS_VTT_DATA[idPersonnage]) return;
    
    const data = window.TOKENS_VTT_DATA[idPersonnage];
    const px = window.PLATEAU_VTT.hexToPixel(data.q, data.r);
    
    const conteneur = document.getElementById("conteneur-plateau-vtt");
    if (!conteneur) return;
    
    const winW = conteneur.offsetWidth || window.innerWidth;
    const winH = conteneur.offsetHeight || window.innerHeight;
    
    // Ajout d'une transition CSS temporaire pour un mouvement de caméra fluide
    const conteneurTransform = document.getElementById("transform-plateau");
    if (conteneurTransform) {
        conteneurTransform.style.transition = "transform 0.4s cubic-bezier(0.25, 0.8, 0.25, 1)";
        setTimeout(() => { if (conteneurTransform) conteneurTransform.style.transition = "none"; }, 400);
        const murs = document.getElementById("transform-murs");
        if (murs) {
            murs.style.transition = "transform 0.4s cubic-bezier(0.25, 0.8, 0.25, 1)";
            setTimeout(() => { murs.style.transition = "none"; }, 400);
        }
    }

    // Les pions vivent hors du calque zoomé : ils doivent glisser au même rythme que la caméra
    if (!window.ANIMATION_VTT_EN_COURS) {
        const calqueTokens = document.getElementById("conteneur-tokens-vtt");
        if (calqueTokens) {
            calqueTokens.querySelectorAll(".token-vtt").forEach(div => {
                div.style.transition = "left 0.4s cubic-bezier(0.25, 0.8, 0.25, 1), top 0.4s cubic-bezier(0.25, 0.8, 0.25, 1)";
                setTimeout(() => { div.style.transition = "none"; }, 400);
            });
        }
    }

    // Calcul pour centrer le point exact au milieu de l'écran
    window.VTT_POS_X = (winW / 2) - (px.x * window.VTT_SCALE);
    window.VTT_POS_Y = (winH / 2) - (px.y * window.VTT_SCALE);
    
    window.appliquerTransformPlateau();
};

// =========================================================================
//  LES JAUGES DU PION SÉLECTIONNÉ
// =========================================================================
//  Un pion sélectionné montre, juste sous lui, sa vie (rouge) et sa fatigue
//  (jaune) — les mêmes teintes que les jauges du bandeau. Elles vivent DANS le
//  pion, en pourcentages : elles suivent le zoom et le pion sans calcul.
//
//  LE PION DE CE POSTE LES REPLIE EN FONDU QUAND IL MARCHE : on regarde où il
//  va, pas ses chiffres. Elles restent repliées jusqu'à ce qu'on le
//  sélectionne de nouveau. Le pion d'un autre (une créature qu'on surveille)
//  les garde, et les emmène avec lui.
window.JAUGES_REPLIEES = window.JAUGES_REPLIEES || {};

window.estPionDuPoste = function(idPerso) {
    return (window.COMBAT_PERSOS_JOUEUR || []).some(h => h && h.idPersonnage === idPerso);
};

window.mesuresJaugesSelection = function(perso) {
    if (!perso) return null;
    const pvMax = (window.pvMaxCombattant ? window.pvMaxCombattant(perso)
                   : (parseInt(perso.PV_Max) || 0) + (parseInt(perso.Dev_Mod_PV) || 0)) || 1;
    const fatigueMax = (window.fatigueMaxCombattant ? window.fatigueMaxCombattant(perso)
                        : parseInt(perso.Fatigue_Max) || 100) || 1;
    // Deux noms pour la même énergie : `fatigueActuelle` en mémoire (app.js le
    // renomme au chargement), `Fatigue_Actuelle` dans le document de base.
    const energie = perso.fatigueActuelle !== undefined ? parseInt(perso.fatigueActuelle) || 0
                  : perso.Fatigue_Actuelle !== undefined ? parseInt(perso.Fatigue_Actuelle) || 0 : fatigueMax;
    const pct = (v, max) => Math.max(0, Math.min(100, ((parseInt(v) || 0) / max) * 100));
    return { vie: pct(perso.PV_Actuels, pvMax), fatigue: pct(energie, fatigueMax),
             pv: parseInt(perso.PV_Actuels) || 0, pvMax, energie, energieMax: fatigueMax };
};

// Pose (ou met à jour) les jauges sous le pion. `existantes` est l'élément du
// dessin précédent, s'il y en avait un : on le garde, pour que la barre glisse
// vers sa nouvelle valeur et que le fondu ne reparte pas de zéro.
window.poserJaugesSelection = function(divToken, perso, existantes) {
    const m = window.mesuresJaugesSelection(perso);
    if (!divToken || !m) return null;
    let bloc = existantes;
    if (!bloc) {
        bloc = document.createElement("div");
        bloc.className = "jauges-selection-token";
        bloc.innerHTML = `<div class="jauge-selection jauge-selection-vie"><div class="jauge-selection-remplie"></div></div>`
                       + `<div class="jauge-selection jauge-selection-fatigue"><div class="jauge-selection-remplie"></div></div>`
                       + `<div class="jauges-selection-nom"></div>`;
    }
    // (v367, Nico : « enlève les nombres sur les barres de vie et fatigue des
    // tokens quand on clique ») : plus de chiffres dans les jauges (v267-v270) ;
    // ils restent dans la bulle du survol (bloc.title).
    bloc.querySelectorAll(".jauge-selection-chiffre").forEach(c => c.remove());
    // LE NOM, EN TOUT PETIT, SOUS LES JAUGES (Nico, v255), une ombre portée
    // dessous pour le relief. Sa taille suit celle du pion.
    let nom = bloc.querySelector(".jauges-selection-nom");
    if (!nom) { nom = document.createElement("div"); nom.className = "jauges-selection-nom"; bloc.appendChild(nom); }
    nom.textContent = perso.prenom || perso.nom || "";
    const largeurPion = divToken.offsetWidth || parseFloat(divToken.style.width) || 55;
    nom.style.fontSize = Math.max(7, Math.round(largeurPion * 0.16)) + "px";

    const barres = [[".jauge-selection-vie .jauge-selection-remplie", m.vie],
                    [".jauge-selection-fatigue .jauge-selection-remplie", m.fatigue]]
        .map(([sel, cible]) => ({ barre: bloc.querySelector(sel), cible }));
    barres.forEach(({ barre, cible }) => { barre.style.width = cible + "%"; });
    bloc.title = `Vie ${m.pv}/${m.pvMax} · Fatigue ${m.energie}/${m.energieMax}`;
    bloc.classList.toggle("repliee", !!window.JAUGES_REPLIEES[perso.idPersonnage]);
    // Au-dessus des murs, à la place du pion (voir porteurAuDessus).
    (window.porteurAuDessus ? window.porteurAuDessus(divToken) : divToken).appendChild(bloc);
    // LA BARRE GLISSE, ELLE NE SAUTE PAS (Nico, v255 : « je viens de me faire
    // un soin et la jauge en dessous a monté direct, sans animation »). Le bloc
    // revient d'un redessin, détaché : sa transition CSS ne part pas. On rejoue
    // le glissement depuis ce qu'elle montrait (dataset.affiche, relevé avant
    // le redessin) jusqu'à la nouvelle valeur — un soin monte, un coup descend.
    if (existantes) barres.forEach(({ barre, cible }) => {
        const depuis = parseFloat(barre.dataset.affiche);
        delete barre.dataset.affiche;
        if (!Number.isFinite(depuis) || Math.abs(depuis - cible) < 0.5 || typeof barre.animate !== "function") return;
        barre.getAnimations().forEach(a => a.cancel());
        barre.animate([{ width: depuis + "%" }, { width: cible + "%" }], { duration: 600, easing: "ease-out" });
    });
    return bloc;
};

// Appelé au premier pas d'une marche (mouvement.js) : le fondu, sur place.
window.replierJaugesSelection = function(idPerso) {
    if (!window.estPionDuPoste(idPerso)) return;
    window.JAUGES_REPLIEES[idPerso] = true;
    const bloc = document.querySelector(`#porteur-${idPerso} .jauges-selection-token, #token-${idPerso} .jauges-selection-token`);
    if (bloc) bloc.classList.add("repliee");
};

window.selectionnerEtCentrerPerso = function(idPersonnage) {
    window.TOKEN_SELECTIONNE = idPersonnage;
    if (window.JAUGES_REPLIEES) delete window.JAUGES_REPLIEES[idPersonnage];
    
    if (window.TOKENS_VTT_DATA && window.TOKENS_VTT_DATA[idPersonnage]) {
        const dataToken = window.TOKENS_VTT_DATA[idPersonnage];
        const label = document.getElementById("label-taille-token");
        if (label) label.innerText = dataToken.taille || 55;
        
        window.centrerMapSurToken(idPersonnage);
    }
    
    window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
};

// =========================================================================
//  SUPPRESSION D'UN PION (TOKEN) ET AUTO-DESTRUCTION DES ENNEMIS
// =========================================================================
window.supprimerTokenVTT = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    
    if (!window.TOKEN_SELECTIONNE) {
        alert("Sélectionnez d'abord un pion sur la carte en cliquant dessus.");
        return;
    }
    if (!confirm("Voulez-vous vraiment retirer ce pion de la carte tactique ?")) return;

    const idSupprime = window.TOKEN_SELECTIONNE;
    const persoCible = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idSupprime);
    const estEnnemi = persoCible && persoCible.camp === "Ennemi";

    // 1. Suppression dans la mémoire locale
    delete window.TOKENS_VTT_DATA[idSupprime];
    window.TOKEN_SELECTIONNE = null;
    
    const label = document.getElementById("label-taille-token");
    if (label) label.innerText = "--";
    window.appliquerTokensVTT(window.TOKENS_VTT_DATA);

    if (!window.ID_PARTIE_COURANTE) return;
    try {
        const { doc, getDoc, updateDoc, deleteDoc, deleteField } = await import("https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js");
        
        // 2. On le retire du plateau partagé
        await updateDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), {
            ["Tokens." + idSupprime]: deleteField()
        });

        // 3. Si c'est un Ennemi, on purge l'initiative et la Base de données !
        if (estEnnemi) {
            // Sous transaction, comme toute modification de la file : retirer une
            // créature ne doit pas effacer la carte qu'un joueur vient de poser.
            await window.modifierPartie((data) => {
                let ordre = data.Ordre_Initiative || [];
                let file = data.File_Attente_Combat || [];
                let phase = data.Phase_Combat || "Preparation";

                ordre = ordre.filter(id => id !== idSupprime);
                file = file.filter(item => item.idPersonnage !== idSupprime);

                // Le combattant retiré ne doit plus être attendu : on le sort
                // aussi des deux listes de suivi du round.
                const horsJeu = (data.Combattants_Hors_Jeu || []).filter(id => id !== idSupprime);
                const ontJoue = (data.Ont_Joue_Ce_Round || []).filter(id => id !== idSupprime);

                if (phase === "Preparation"
                    && window.toutLeMondeAJoue({ ...data, Ordre_Initiative: ordre,
                                                 Combattants_Hors_Jeu: horsJeu,
                                                 Ont_Joue_Ce_Round: ontJoue }, file)) {
                    phase = "Resolution";
                }

                return { maj: {
                    Ordre_Initiative: ordre,
                    File_Attente_Combat: file,
                    Phase_Combat: phase,
                    Combattants_Hors_Jeu: horsJeu,
                    Ont_Joue_Ce_Round: ontJoue
                } };
            });
            
            // refCombattant : l'ennemi vit désormais dans la collection Monstres, mais un
            // pion retiré peut aussi être une illusion restée dans Personnages.
            await deleteDoc(window.refCombattant(idSupprime));
            if (window.SOURCE_COMBATTANTS) delete window.SOURCE_COMBATTANTS[idSupprime];
            console.log(`💀 L'ennemi ${idSupprime} a été incinéré pour garder la BDD propre.`);
        }
        
    } catch (e) {
        console.error("Erreur lors de la suppression du token :", e);
    }
};

window.genererTokensCombat = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT || !window.PERSOS_PARTIE) return;

    let tokensData = { ...window.TOKENS_VTT_DATA };
    const nouveaux = [];

    window.PERSOS_PARTIE.forEach(perso => {
        if (perso.statut === "Mort") return;

        const imgToUse = perso.urlToken || perso.urlCloudinary;
        if (!imgToUse) return;

        if (!tokensData[perso.idPersonnage]) {
            // Le déploiement est une PREMIÈRE ARRIVÉE : l'ennemi entre autour de
            // son repère, comme la rencontre (v263) ; les cases peintes sont
            // celles des renforts.
            const hexLibre = perso.camp === "Ennemi" && typeof window.casePremiereArriveeEnnemi === "function"
                ? window.casePremiereArriveeEnnemi(tokensData)
                : window.trouverHexLibreAutour(tokensData, window.pointApparition(perso.camp), 2);
            tokensData[perso.idPersonnage] = {
                q: hexLibre.q,
                r: hexLibre.r,
                url: imgToUse,
                taille: 55
            };
            nouveaux.push(perso.idPersonnage);
        }
    });

    // LE COMPAGNON DU PISTEUR apparaît avec les héros, au contact de son
    // maître (poserCompagnonSurTerrain, monstres.js). Un seul par Pisteur.
    if (typeof window.poserCompagnonSurTerrain === "function") {
        const pisteurs = window.PERSOS_PARTIE.filter(p => p && !p.estMonstre && !p.estIllusion
            && p.statut !== "Mort" && p.actif !== false
            && typeof window.atoutRace === "function" && (window.atoutRace(p) || {}).compagnon);
        for (const heros of pisteurs) {
            const idCompagnon = window.ID_COMPAGNON(heros.idPersonnage);
            if (tokensData[idCompagnon]) continue;
            try {
                const pose = await window.poserCompagnonSurTerrain(heros, tokensData);
                if (pose) nouveaux.push(pose);
            } catch (e) {
                console.error("Compagnon du Pisteur :", e);
            }
        }
    }

    // Seuls les pions qu'on vient de créer sont écrits : renvoyer toute la carte
    // remettrait au passage les positions périmées des autres.
    if (nouveaux.length > 0) {
        window.TOKENS_VTT_DATA = tokensData;
        // Dessinés tout de suite : le déploiement se voit sans attendre
        // l'aller-retour réseau, comme partout ailleurs sur le plateau.
        if (typeof window.appliquerTokensVTT === "function") {
            window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
        }
        await window.enregistrerPionsVTT(...nouveaux);
    }
};

// =========================================================================
//  L'AFFICHAGE DES TOKENS, DE L'OMBRE AU SOL ET DE L'ANNEAU MAGIQUE
// =========================================================================

// Le pion vit hors du calque zoomé : sa position ET sa taille sont recalculées
// en pixels écran. C'est ce qui garde l'image nette au zoom sur iPad.
window.positionnerTokenVTT = function(divToken, majEchelle) {
    if (!divToken || !window.PLATEAU_VTT) return;

    const echelle = window.VTT_SCALE;
    const px = window.PLATEAU_VTT.hexToPixel(parseFloat(divToken.dataset.q), parseFloat(divToken.dataset.r));

    divToken.style.left = (window.VTT_POS_X + px.x * echelle) + "px";
    divToken.style.top = (window.VTT_POS_Y + px.y * echelle) + "px";

    if (majEchelle) {
        const taille = parseFloat(divToken.dataset.taille) || 55;

        divToken.style.width = (taille * echelle) + "px";
        divToken.style.height = (taille * echelle) + "px";
    }

    // L'ombre au sol et le halo de sélection sont en %/scale : ils se redimensionnent seuls
    // avec le pion, sans aucun recalcul JS ici. Son porteur au-dessus des murs, s'il en a un,
    // le suit (voir porteurAuDessus).
    const porteur = divToken.id ? document.getElementById("porteur-" + divToken.id.replace("token-", "")) : null;
    if (porteur) calerPorteur(porteur, divToken);
};

let echelleTokensAppliquee = null;

window.repositionnerTokensVTT = function() {
    const conteneur = document.getElementById("conteneur-tokens-vtt");
    if (!conteneur) return;

    // Le simple déplacement ne touche qu'à left/top : on évite de recalculer les flous à chaque frame
    const echelleModifiee = echelleTokensAppliquee !== window.VTT_SCALE;
    conteneur.querySelectorAll(".token-vtt").forEach(div => window.positionnerTokenVTT(div, echelleModifiee));
    echelleTokensAppliquee = window.VTT_SCALE;
};

// =========================================================================
//  CE QUI SE CLIQUE OU SE LIT SOUS UN PION PASSE AU-DESSUS DES MURS
// =========================================================================
//  Signalé en partie : « au moment de cibler un ennemi qui est partiellement
//  derrière un mur, les boutons d'annulation et de validation de cible et les
//  points de vie/fatigue doivent apparaître au-dessus des murs ». Les murs du
//  Géomancien ont leur calque AU-DESSUS des pions (#calque-murs-vtt) : la
//  roche cache bien qui se tient derrière… mais aussi tout ce qui vivait DANS
//  le pion — la bulle ✔, la croix ✖, la jauge de vie de la cible, les jauges
//  du pion sélectionné. Aucun z-index n'y pouvait rien : un enfant ne sort
//  jamais du calque de son pion.
//
//  Ces éléments-là vivent donc dans un PORTEUR : un cadre vide, de la taille
//  et à la place du pion, dans un calque posé au-dessus des murs — et du
//  brouillard de l'aveuglé (Nico : « la validation de la cible ou la croix pour
//  annuler se met en dessous de l'effet aveugle de l'hexagone d'à côté »)
//  (#calque-ciblage-haut, index.html, z-index 5). Ils gardent leurs positions en
//  pourcentages du pion : seul leur parent change. Le pion, lui, reste
//  derrière la roche.
function calerPorteur(porteur, divToken) {
    porteur.style.left = divToken.style.left;
    porteur.style.top = divToken.style.top;
    porteur.style.width = divToken.style.width;
    porteur.style.height = divToken.style.height;
    // Une marche glisse en left/top (mouvement.js) : le porteur glisse avec son pion.
    porteur.style.transition = divToken.style.transition;
}

// Le porteur d'un pion (créé au besoin). Sans calque — une page sans plateau
// —, le pion lui-même : rien ne change pour qui l'appelle.
window.porteurAuDessus = function(divToken) {
    const calque = document.getElementById("calque-ciblage-haut");
    if (!divToken || !divToken.id || !calque) return divToken;
    const id = divToken.id.replace("token-", "");
    let porteur = document.getElementById("porteur-" + id);
    if (!porteur) {
        porteur = document.createElement("div");
        porteur.id = "porteur-" + id;
        porteur.className = "porteur-pion";
        porteur.dataset.pion = id;
        porteur.style.cssText = "position: absolute; transform: translate(-50%, -50%); pointer-events: none;";
        calque.appendChild(porteur);
    }
    calerPorteur(porteur, divToken);
    return porteur;
};

// Les porteurs se recalent sur leurs pions ; celui d'un pion disparu, ou qui
// ne porte plus rien, s'en va.
window.synchroniserPorteurs = function() {
    const calque = document.getElementById("calque-ciblage-haut");
    if (!calque) return;
    calque.querySelectorAll(".porteur-pion").forEach(porteur => {
        const pion = document.getElementById("token-" + porteur.dataset.pion);
        if (!pion || !porteur.firstElementChild) { porteur.remove(); return; }
        calerPorteur(porteur, pion);
    });
};

// =========================================================================
//  HALO VECTORIEL GÉNÉRIQUE (sélection, bouclier magique...) : nappe diffuse
//  + filaments qui tournent en pointillés décalés + étincelles. Purement en
//  SVG (viewBox) : suit le zoom nativement, le flou vient du SVG en unités
//  de viewBox (jamais un filtre CSS en pixels) donc aucun artefact iPad.
// =========================================================================
function construireHaloVTT(options) {
    const idFiltre = options.idFiltre;
    const vitesse = options.vitesse || 1; // >1 = plus lent

    if (!document.getElementById("anim-halo-vtt")) {
        const styleHalo = document.createElement("style");
        styleHalo.id = "anim-halo-vtt";
        styleHalo.innerHTML = `
            @keyframes haloTourne     { from { transform: rotate(0deg); }   to { transform: rotate(360deg); } }
            @keyframes haloTourneInv  { from { transform: rotate(360deg); } to { transform: rotate(0deg); } }
            @keyframes haloRespire    { 0%, 100% { opacity: 0.55; } 50% { opacity: 0.95; } }
            @keyframes haloScintille  { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }
            /* L'origine des rotations est le centre du viewBox, pas la boite de l'element */
            .halo-couche { transform-box: view-box; transform-origin: 50px 50px; }
        `;
        document.head.appendChild(styleHalo);
    }

    const halo = document.createElement("div");
    halo.style.position = "absolute";
    halo.style.top = "0";
    halo.style.left = "0";
    halo.style.width = "100%";
    halo.style.height = "100%";
    halo.style.pointerEvents = "none";

    let etincellesSvg = "";
    for (let e = 0; e < options.nbEtincelles; e++) {
        const rad = (Math.random() * 360) * Math.PI / 180;
        const dist = 50 + Math.random() * 4;
        const cx = (50 + dist * Math.cos(rad)).toFixed(1);
        const cy = (50 + dist * Math.sin(rad)).toFixed(1);
        const rayon = (0.5 + Math.random() * 0.9).toFixed(2);
        const duree = ((1.1 + Math.random() * 1.9) * vitesse).toFixed(2);
        const delai = (-Math.random() * 3).toFixed(2);
        etincellesSvg += `<circle cx="${cx}" cy="${cy}" r="${rayon}" fill="${options.couleurEtincelle}"
            filter="url(#halo-flou-${idFiltre})" style="animation: haloScintille ${duree}s ease-in-out ${delai}s infinite;"/>`;
    }

    halo.innerHTML = `
        <svg viewBox="0 0 100 100" width="100%" height="100%" style="overflow: visible;">
            <defs>
                <filter id="halo-flou-${idFiltre}" x="-60%" y="-60%" width="220%" height="220%">
                    <feGaussianBlur stdDeviation="1.1"/>
                </filter>
                <filter id="halo-flou-large-${idFiltre}" x="-70%" y="-70%" width="240%" height="240%">
                    <feGaussianBlur stdDeviation="4.5"/>
                </filter>
            </defs>

            <!-- Nappe de lumière diffuse qui déborde du bord du médaillon -->
            <circle cx="50" cy="50" r="49" fill="none" stroke="${options.couleurNappe}" stroke-width="7"
                    filter="url(#halo-flou-large-${idFiltre})"
                    style="animation: haloRespire ${(3.4 * vitesse).toFixed(1)}s ease-in-out infinite;"/>

            <!-- Filaments : pointillés décalés, vitesses/sens différents = tressage lumineux -->
            <g class="halo-couche" style="animation: haloTourne ${(7 * vitesse).toFixed(1)}s linear infinite;">
                <circle cx="50" cy="50" r="50.5" fill="none" stroke="${options.couleursFilaments[0]}" stroke-width="1.2"
                        stroke-linecap="round" stroke-dasharray="16 11 5 21 9 26"
                        filter="url(#halo-flou-${idFiltre})"/>
            </g>
            <g class="halo-couche" style="animation: haloTourneInv ${(11 * vitesse).toFixed(1)}s linear infinite;">
                <circle cx="50" cy="50" r="48.5" fill="none" stroke="${options.couleursFilaments[1]}" stroke-width="0.9"
                        stroke-linecap="round" stroke-dasharray="9 17 22 8 13 19"
                        filter="url(#halo-flou-${idFiltre})"/>
            </g>
            <g class="halo-couche" style="animation: haloTourne ${(16 * vitesse).toFixed(1)}s linear infinite;">
                <circle cx="50" cy="50" r="52" fill="none" stroke="${options.couleursFilaments[2]}" stroke-width="0.6"
                        stroke-linecap="round" stroke-dasharray="5 27 11 33 7 24"
                        filter="url(#halo-flou-${idFiltre})" opacity="0.95"/>
            </g>
            <g class="halo-couche" style="animation: haloTourneInv ${(5.5 * vitesse).toFixed(1)}s linear infinite;">
                <circle cx="50" cy="50" r="47" fill="none" stroke="${options.couleursFilaments[3]}" stroke-width="0.7"
                        stroke-linecap="round" stroke-dasharray="7 23 14 29"
                        filter="url(#halo-flou-${idFiltre})" opacity="0.88"/>
            </g>

            <!-- Étincelles -->
            <g class="halo-couche" style="animation: haloTourne ${(26 * vitesse).toFixed(1)}s linear infinite;">
                ${etincellesSvg}
            </g>
        </svg>
    `;

    return halo;
}

// =========================================================================
//  LES COMBATTANTS À TERRE
// =========================================================================
//  Un combattant mort disparaît complètement du plateau : plus de pion, donc
//  rien à cliquer, et sa case redevient libre. Ces deux fonctions sont le seul
//  endroit qui décide "qui est mort", pour que l'affichage, les clics et les
//  déplacements ne puissent jamais se contredire.
// =========================================================================
// L'ICÔNE D'UN ÉTAT, OU RIEN DU TOUT.
//
// Trois endroits dessinaient <img src="${etat.icone}"> sans se demander si
// l'icône existait. Un état sans icône — l'Étalement en est un, et tout état
// posé par le cerveau l'était avant qu'il ne transmette la sienne — donnait
// donc `src="undefined"`, une requête 404 en boucle dans la console et un
// rectangle d'image cassée sous le portrait du héros, dans la piste
// d'initiative. Un état sans visage ne se dessine pas : il ne casse rien.
// UN ÉTAT SANS IMAGE A QUAND MÊME SON ICÔNE (v241). Nico : « il y a des états
// qui sont affichés en bulle sur le token mais pas en image sous l'image du
// token de la piste d'initiative pour nous expliquer à quoi ça correspond. »
// Tout état a sa bulle sur le pion (construireIndicateursEtatsToken) ; sous le
// portrait de la piste, seuls ceux qui portaient une image se montraient —
// le Charme, le Rempart, le Mur de bouclier, la Nuée, l'Étalement… n'y
// étaient pas, et la Peur, l'Élan, le Repli ou la Provocation n'avaient que
// l'image d'un bandeau de carte. Ceux-là prennent un médaillon de LA COULEUR
// DE LEUR BULLE (COULEUR_ETAT), avec un symbole, et leur nom au survol.
window.SYMBOLES_ETATS = {
    "Charmé": "💘", "Ténèbres étalées": "🌑", "Mur de bouclier": "🛡️", "Rempart": "🏰", "Rempart maintenu": "🏰", "Nuée maintenue": "🦇", "Prise en charge (réserve)": "✚", "Dernier sursis (réserve)": "💀", "Anti-magie maintenu": "💠", "Désintégration (réserve)": "⚡", "Lumière protectrice": "🕯️", "Rage": "😡", "Vaudou": "🪆", "Lié (Vaudou)": "🪡", "Possédé": "👁️", "Possession (réserve)": "👁️",
    "Nuée de chauve-souris": "🦇", "Bouclier anti-magie": "💠", "Plaie rouverte": "🩸",
    "Instinct du tueur": "🗡️", "Bouclier des Sages": "📜", "Étalement": "💢", "Soin étalé": "💚",
    "Élan": "💨", "Ralenti": "⏳", "Repli": "↩️", "Provocation": "😤", "Peur": "😱", "Béni": "✨",
    "Absorption": "🌀", "Contre": "⚔️", "Saignement": "🩸", "Aveuglé": "🌫️",
    "Étourdi": "💫", "Immobilisation": "⛓️", "Confusion": "❓", "Empoisonnement": "☠️",
    "Brûlé": "🔥", "Glacé": "❄️", "Électrifié": "⚡", "Engagé": "⚔"
};
window.medaillonEtat = function(etat, taille) {
    const nom = (etat && etat.nom) || "";
    const couleur = (window.COULEUR_ETAT || {})[nom] || window.COULEUR_ETAT_DEFAUT || "#9e9e9e";
    const symbole = (window.SYMBOLES_ETATS || {})[nom] || (nom.trim()[0] || "?").toUpperCase();
    const t = Math.max(12, Math.round(taille || 18));
    // EN LOSANGE, COMME LES IMAGES DES ÉTATS (v267, Nico : « refais les
    // symboles d'état qui sont ronds : il faut qu'ils soient tous en losange
    // comme les images que j'ai implantées moi-même ») : un cadre doré en
    // losange, la couleur de l'état dedans, le symbole droit au centre.
    const losange = "clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); -webkit-clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);";
    return `<span class="medaillon-etat" data-etat="${nom.replace(/"/g, "&quot;")}" title="${nom.replace(/"/g, "&quot;")}"`
         + ` style="position: relative; display: inline-flex; align-items: center; justify-content: center; width: ${t}px; height: ${t}px;`
         + ` font-size: ${Math.round(t * 0.46)}px; line-height: 1; vertical-align: middle;`
         + ` filter: drop-shadow(0 ${t > 30 ? 3 : 1}px ${t > 30 ? 4 : 2}px rgba(0,0,0,0.85));">`
         + `<span class="medaillon-etat-cadre" style="position: absolute; inset: 0; ${losange}`
         + ` background: linear-gradient(135deg, #fff1c2 0%, #d9b45a 35%, #8a6424 70%, #4a3212 100%);"></span>`
         + `<span class="medaillon-etat-fond" style="position: absolute; inset: 11%; ${losange}`
         + ` background: radial-gradient(circle at 50% 32%, rgba(255,255,255,0.55) 0%, ${couleur} 42%, ${couleur} 68%, rgba(0,0,0,0.55) 100%);"></span>`
         + `<span style="position: relative;">${symbole}</span>${typeof window.ronDeCumul === "function" ? window.ronDeCumul(etat, t) : ""}</span>`;
};
// (v362) LA MALÉDICTION AVANCÉE DU MAUDIT : un rond, et le nombre de dégâts sur
// la durée actifs, sur l'état qui les porte (dès 2).
window.ronDeCumul = function(etat, taille) {
    const n = Array.isArray(etat && etat.sources) ? etat.sources.length : 0;
    if (n < 2) return "";
    const t = Math.max(10, Math.round((taille || 18) * 0.55));
    return `<span class="rond-cumul-dot" title="${n} dégâts sur la durée actifs" style="position: absolute; right: -${Math.round(t * 0.35)}px; bottom: -${Math.round(t * 0.25)}px;`
         + ` width: ${t}px; height: ${t}px; border-radius: 50%; background: #4a148c; color: #fff; border: 1px solid #e1bee7;`
         + ` font: bold ${Math.round(t * 0.7)}px/1 sans-serif; display: inline-flex; align-items: center; justify-content: center;">${n}</span>`;
};
window.imageEtat = function(etat, taille) {
    if (!etat || !etat.nom && !etat.icone) return "";
    // L'image d'un bandeau de carte, posée faute de mieux sur quelques états,
    // n'est pas une icône.
    if (!etat.icone || /bandeau_carte_normal/.test(String(etat.icone))) {
        return typeof window.medaillonEtat === "function" ? window.medaillonEtat(etat, taille) : "";
    }
    const img = `<img src="${globalThis.IMAGES.url(etat.icone)}" style="width: ${taille}px; height: auto; border: none;`
         + ` background: transparent; box-shadow: none;`
         + ` filter: drop-shadow(0 ${taille > 30 ? 4 : 2}px ${taille > 30 ? 6 : 4}px rgba(0,0,0,0.85));">`;
    const rond = typeof window.ronDeCumul === "function" ? window.ronDeCumul(etat, taille) : "";
    return rond ? `<span style="position: relative; display: inline-block;">${img}${rond}</span>` : img;
};

// L'ESQUIVE SE VOIT : LE PION RECULE.
//
// Elle avait DEUX moitiés dans l'ancien moteur — le mot qui monte (« Esquivé 💨 »
// ou « Paré 🛡️ ») et le pion qui se dérobe, un pas en arrière puis retour. Le
// nouveau régime ne reprenait que la première : à l'écran, une attaque esquivée
// par une créature ne se voyait pas bouger, et on croyait que rien ne s'était
// passé.
//
// La voici pour de bon, et à un seul endroit cette fois : elle prend la case de
// l'attaquant pour savoir DE QUEL CÔTÉ se dérober.
window.animerEsquive = function({ idCible, depuis, texte, couleur }) {
    const tkCible = (window.TOKENS_VTT_DATA || {})[idCible];
    if (!tkCible) return;

    if (typeof window.afficherMessageFlottantHex === "function") {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r,
                                          texte || "Esquivé 💨", couleur || "#cccccc");
    }

    const pion = document.getElementById("token-" + idCible);
    if (!pion || !depuis || !window.PLATEAU_VTT
        || typeof window.PLATEAU_VTT.hexToPixel !== "function") return;

    const pxAttaquant = window.PLATEAU_VTT.hexToPixel(depuis.q, depuis.r);
    const pxCible = window.PLATEAU_VTT.hexToPixel(tkCible.q, tkCible.r);
    const dx = pxCible.x - pxAttaquant.x;
    const dy = pxCible.y - pxAttaquant.y;
    const distance = Math.sqrt(dx * dx + dy * dy) || 1;
    const echelle = window.VTT_SCALE || 1;
    const reculX = (dx / distance) * 25 * echelle;
    const reculY = (dy / distance) * 25 * echelle;

    // Un léger temps avant de se dérober : le mot a le temps de se lire.
    setTimeout(() => {
        pion.style.transition = "transform 0.15s cubic-bezier(0.25, 0.8, 0.25, 1)";
        pion.style.transform = `translate(calc(-50% + ${reculX}px), calc(-50% + ${reculY}px))`;
        setTimeout(() => {
            pion.style.transition = "transform 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275)";
            pion.style.transform = `translate(-50%, -50%)`;
            setTimeout(() => { pion.style.transition = "none"; }, 250);
        }, 150);
    }, 150);
};

window.estCombattantMort = function(idCombattant) {
    const p = (window.PERSOS_PARTIE || []).find(x => x.idPersonnage === idCombattant);
    if (!p) return false;
    // PV_Max est vérifié avant de conclure : un combattant dont les PV ne sont pas
    // encore chargés vaut 0 et passerait à tort pour un cadavre.
    const pvMax = window.pvMaxCombattant(p);
    const pv = parseInt(p.PV_Actuels) || 0;
    // En sursis (Nécromancien, niveau 10), zéro PV ne veut pas dire à terre.
    if (p.statut !== "Mort" && p.sursis && (parseInt(p.sursis.tours) || 0) > 0) return false;
    return p.statut === "Mort" || (pvMax > 0 && pv <= 0);
};

// Vrai seulement si un combattant ENCORE DEBOUT occupe la case.
window.caseOccupeeParVivant = function(q, r, tokensData) {
    const tokens = tokensData || window.TOKENS_VTT_DATA || {};
    for (let id in tokens) {
        if (tokens[id].q !== q || tokens[id].r !== r) continue;

        // Un pion fantôme — son combattant n'existe plus, fiche supprimée ou
        // monstre effacé — n'est plus dessiné sur le plateau : il ne doit pas
        // barrer la route non plus. Sinon on lit "Case occupée" sur une case
        // visiblement vide, et personne ne comprend pourquoi.
        if (!(window.PERSOS_PARTIE || []).some(p => p.idPersonnage === id)) continue;

        if (window.estCombattantMort(id)) continue;
        return true;
    }
    return false;
};

// =========================================================================
//  LES GOUTTES D'ÉTAT — VOIR D'UN COUP D'ŒIL QUI SUBIT QUOI
// =========================================================================
//  Nico l'a demandé en une phrase : « que d'un coup d'œil sur la map on
//  puisse voir les altérations d'état sur les belligérants ». Pas un texte à
//  lire, une couleur à reconnaître — un petit point discret en bas du pion,
//  un par état actif, avec juste assez de dégradé et d'ombre pour ressembler
//  à une goutte posée sur le médaillon plutôt qu'à un aplat plat.
//
//  Chaque état a SA couleur, choisie pour être reconnaissable sans hésiter :
//  le feu est orange, le poison est vert, le gel est bleu clair, etc. Un état
//  qui n'a pas encore la sienne (une nouveauté de la Forge) prend un gris
//  neutre plutôt que de disparaître — mieux vaut un point terne que rien.
window.COULEUR_ETAT = {
    "Étourdi":        "#f9a825",   // ambre — les étoiles qui tournent
    "Immobilisation": "#795548",   // brun — les racines qui retiennent
    "Confusion":      "#ab47bc",   // violet — les idées mélangées
    "Empoisonnement": "#66bb6a",   // vert — le poison classique
    "Brûlé":          "#e64a19",   // orange-rouge — la flamme
    "Glacé":          "#4fc3f7",   // bleu clair — la glace
    "Électrifié":     "#fdd835",   // jaune vif — l'éclair
    "Provocation":    "#f58220",   // orange carotte
    "Saignement":     "#c62828",   // rouge sang
    "Absorption":     "#1e88e5",   // bleu profond — le bouclier qui draine
    "Contre":         "#8d6e63",   // bronze — la garde qui rend le coup
    "Aveuglé":        "#000000",   // noir — il ne voit plus autour de lui
    "Étalement":      "#ad1457",   // bordeaux — la blessure qui continue de saigner
    "Soin étalé":     "#43a047",   // vert franc — la vie qui revient peu à peu
    "Élan":           "#26a69a",   // turquoise — la vitesse gagnée
    "Ralenti":        "#b98cff",   // (v355) violet arcane — l'Oracle l'a ralenti
    "Béni":           "#ffe082",   // or pâle — la bénédiction
    "Repli":          "#78909c",   // gris bleuté — le pas de recul défensif
    "Ténèbres étalées": "#7e57c2", // violet — l'énergie bue peu à peu
    "Mur de bouclier": "#c9a24a",  // bronze — l'Hoplite derrière son bouclier
    "Instinct du tueur": "#c62828",
    "Rempart":        "#e8c46a",   // or — protégé par un Hoplite à ses côtés
    "Rempart maintenu": "#e8c46a", // or — le Protecteur qui le tient (v347)
    "Nuée maintenue": "#7e57c2",   // violet — la Nuée du Vampire (v349)
    "Anti-magie maintenu": "#90caf9", // bleu pâle — le Bouclier anti-magie (v356)
    "Désintégration (réserve)": "#ffe082", // jaune éclair — le Prêtre de la lumière (v359)
    "Lumière protectrice": "#fff3c4",  // blanc doré — la garde de sa Purification (v359)
    "Rage":            "#e53935",  // rouge sang — la Rage du Berserker (v360)
    "Vaudou":          "#6a1b9a",  // violet sombre — le lien du Maudit (v362)
    "Lié (Vaudou)":    "#6a1b9a",
    "Possédé":         "#7b1fa2",  // violet — possédé par le Maudit (v364)
    "Possession (réserve)": "#7b1fa2",
    "Nuée de chauve-souris": "#6a1b9a",  // pourpre — le Vampire dispersé en nuée
    "Charmé":         "#ec407a",   // rose — retourné contre les siens par le Sorcier
    "Engagé":         "#e53935",   // rouge — pris dans la mêlée (v260)
    "Bouclier anti-magie": "#90caf9"  // bleu pâle — les sorts rebondissent sur le Chasseur de mages
};
window.COULEUR_ETAT_DEFAUT = "#9e9e9e";

//  PLUSIEURS ÉTATS, UN ARC DE CERCLE. Les empiler en colonne aurait vite
//  débordé sous un petit pion ; les aligner le long du bord bas, si, tient
//  toujours dans le même espace discret. L'arc s'élargit avec le nombre
//  d'états, mais reste borné à 130° : au-delà, les points glisseraient sur
//  les côtés du pion plutôt que de rester "en bas".
window.construireIndicateursEtatsToken = function(etats, taille) {
    // Un même état ne compte qu'une fois (il ne s'empile jamais sur la fiche
    // non plus) : deux points identiques ne diraient rien de plus qu'un seul.
    const noms = [...new Set((window.etatsAffiches || ((l) => l || []))(etats).map(e => e && e.nom).filter(Boolean))];
    if (noms.length === 0) return [];

    const n = noms.length;
    const t = taille || 55;
    const diametre = Math.max(5, Math.round(t * 0.115));
    const rayonPct = 37;                          // bien DANS le médaillon, pas sur son bord
    const etalement = Math.min(130, (n - 1) * 34); // écart total de l'arc, borné

    return noms.map((nom, i) => {
        // 90° = plein sud (le bas du pion, en coordonnées écran) ; l'arc se
        // déploie symétriquement de part et d'autre.
        const decalage = n === 1 ? 0 : -etalement / 2 + (etalement * i) / (n - 1);
        const rad = ((90 + decalage) * Math.PI) / 180;
        const x = 50 + rayonPct * Math.cos(rad);
        const y = 50 + rayonPct * Math.sin(rad);

        const couleur = window.COULEUR_ETAT[nom] || window.COULEUR_ETAT_DEFAUT;
        const point = document.createElement("div");
        point.className = "point-etat-token";
        point.dataset.etat = nom;
        point.title = nom;
        point.style.position = "absolute";
        point.style.left = x + "%";
        point.style.top = y + "%";
        point.style.width = diametre + "px";
        point.style.height = diametre + "px";
        // En losange, comme les icônes des états (v267) : un carré tourné.
        point.style.borderRadius = "1px";
        point.style.transform = "translate(-50%, -50%) rotate(45deg)";
        point.style.zIndex = "4";
        point.style.pointerEvents = "none";
        // Le dégradé façon goutte : un reflet clair en haut-gauche (la lumière
        // qui accroche), la teinte de l'état au centre, assombrie sur le
        // pourtour — plus une ombre portée qui la détache du pion sans
        // l'alourdir. C'est ce mélange, pas la couleur seule, qui donne
        // l'impression d'une petite goutte posée là plutôt qu'un autocollant.
        point.style.background =
            "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.85) 0%, "
            + couleur + " 42%, " + couleur + " 75%, rgba(0,0,0,0.35) 100%)";
        point.style.boxShadow = "0 1px 2px rgba(0,0,0,0.6)";
        point.style.border = "0.5px solid rgba(0,0,0,0.35)";
        return point;
    });
};

// LE VISAGE DES CRÉATURES, EN UN SEUL ENDROIT.
//
// Une créature n'a pas de portrait généré : son pion était jusqu'ici un disque
// rouge avec son nom écrit dedans, et ça se voyait — tous les ennemis d'une
// rencontre se ressemblaient, et un nom long finissait coupé en deux.
//
// Elle porte maintenant une image, la même pour tous, au format et à la taille
// de référence d'un pion de joueur (55). La constante vit ici parce que DEUX
// endroits en ont besoin : le plateau (ci-dessous) et la piste d'initiative.
// Les documents Monstres de l'arène ne portent aucune URL : ce n'est pas une
// donnée de la créature, c'est une décision d'affichage. Ceux des combats du
// récit (v278) portent leur pion (URL_Token), qui passe avant.
window.IMAGE_TOKEN_ENNEMI = globalThis.IMAGES.url("img:IMG_2137_mxyexl.png");

// L'IMAGE DU PION D'UNE CRÉATURE, TELLE QUE LE PLATEAU LA MONTRE. La piste
// d'initiative et la fenêtre de tour la reprennent : un zombie du Profanateur
// doit y être un zombie (pion grignoté, zombie_token.js), un compagnon du
// Pisteur son propre animal — pas l'image commune des ennemis.
//
// Rend { url, provisoire } : `provisoire` dit que le pion zombie n'est pas
// encore dessiné (on montre l'original sous un filtre cadavérique) ; `rappel`
// est appelé une fois, quand il l'est.
window.imagePionCreature = function(perso, rappel) {
    perso = perso || {};
    // Une créature des combats du récit a son propre pion (v278).
    const brute = (perso.compagnonDe && (perso.urlToken || perso.urlCloudinary)) || perso.urlToken || window.IMAGE_TOKEN_ENNEMI;
    // La même URL que le plateau (taille 700) : c'est la clé du cache zombie.
    const source = globalThis.IMAGES.url(brute, "pion");
    if (!perso.zombie) return { url: source, provisoire: false };
    const id = perso.idPersonnage;
    const pret = typeof window.imageZombieEnCache === "function" ? window.imageZombieEnCache(source, id) : null;
    if (pret) return { url: pret, provisoire: false };
    if (typeof window.imageZombie === "function") {
        window.imageZombie(source, id).then(url => { if (url && typeof rappel === "function") rappel(); });
    }
    return { url: source, provisoire: true };
};
// Le filtre du pion zombie en attendant son dessin (le même que le plateau).
window.FILTRE_ZOMBIE_PROVISOIRE = "grayscale(0.6) sepia(0.4) hue-rotate(50deg) brightness(0.85)";

// LES FANTÔMES DES ALLIÉS KO, pour le seul Médicus. Le poste qui commande un
// Médicus voit, à très faible opacité, les alliés tombés de son camp ; les
// autres postes ne voient rien (leur pion disparaît, comme toujours).
window.OPACITE_FANTOME_KO = 0.2;
window.voitLeFantome = function(pMort) {
    if (!pMort || pMort.estMonstre || pMort.estIllusion) return false;
    return (window.COMBAT_PERSOS_JOUEUR || []).some(p => p && p.idPersonnage !== pMort.idPersonnage
        && typeof window.estDeLaClasse === "function" && window.estDeLaClasse(p, "Médicus")
        && (p.camp || "Allié") === (pMort.camp || "Allié"));
};
// LA PRISE EN CHARGE EST-ELLE À PORTÉE DE MAIN ? Un Médicus de ce poste,
// debout, du camp du tombé, qui a la technique (niveau 10) et ne l'a pas
// encore jouée dans ce combat.
window.priseEnChargeDisponible = function(pMort) {
    if (!pMort) return false;
    return (window.COMBAT_PERSOS_JOUEUR || []).some(p => p && p.idPersonnage !== pMort.idPersonnage
        && typeof window.estDeLaClasse === "function" && window.estDeLaClasse(p, "Médicus")
        && (p.camp || "Allié") === (pMort.camp || "Allié")
        && !(typeof window.estCombattantMort === "function" && window.estCombattantMort(p.idPersonnage))
        && typeof window.techniquesDeClasse === "function"
        && window.techniquesDeClasse(p).includes("CLASSE_PRISE_EN_CHARGE")
        && !(typeof window.techniqueClasseUtilisee === "function" && window.techniqueClasseUtilisee(p, "CLASSE_PRISE_EN_CHARGE")));
};

// La tête de mort posée sur la case d'un allié tombé, pour le seul Médicus et
// tant que sa Prise en charge est disponible : il sait où aller. Dessinée en
// SVG (pas d'emoji : sa taille suit le pion, en %, à tous les zooms).
const SVG_TETE_DE_MORT = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M50 12 C29 12 17 27 17 45 C17 56 22 63 30 67 L30 78 C30 82 33 85 37 85 L63 85 C67 85 70 82 70 78 L70 67 C78 63 83 56 83 45 C83 27 71 12 50 12 Z" fill="#f2ede0"/>
    <circle cx="37" cy="46" r="9" fill="#1d1712"/><circle cx="63" cy="46" r="9" fill="#1d1712"/>
    <path d="M50 56 L44 66 L56 66 Z" fill="#1d1712"/>
    <path d="M40 76 L40 85 M50 76 L50 85 M60 76 L60 85" stroke="#1d1712" stroke-width="3"/>
</svg>`;

window.fantomeAllieKO = function(idPerso, data, taille) {
    const div = document.createElement("div");
    div.className = "token-vtt token-fantome-ko";
    div.id = "fantome-" + idPerso;
    div.dataset.q = data.q;
    div.dataset.r = data.r;
    div.dataset.taille = taille;
    // La pâleur est sur le PORTRAIT seulement : la tête de mort, elle, doit se
    // voir.
    div.style.cssText = `position: absolute; transform: translate(-50%, -50%); pointer-events: none; z-index: 5;
                         border-radius: 50%;`;
    const img = document.createElement("img");
    img.className = "fantome-ko-portrait";
    img.src = globalThis.IMAGES.url(data.url, "pion");
    img.style.cssText = `position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: contain;
                         opacity: ${window.OPACITE_FANTOME_KO}; filter: grayscale(70%);`;
    img.onerror = () => { img.style.display = "none"; };
    div.appendChild(img);
    const pMort = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idPerso);
    if (window.priseEnChargeDisponible(pMort)) {
        const crane = document.createElement("div");
        crane.className = "fantome-ko-crane";
        crane.title = "Allié à terre : Prise en charge possible";
        crane.style.cssText = "position: absolute; left: 22%; top: 20%; width: 56%; height: 56%; opacity: 0.6; "
            + "filter: drop-shadow(0 0 4px rgba(0,0,0,0.9));";
        crane.innerHTML = SVG_TETE_DE_MORT;
        const svg = crane.querySelector("svg");
        if (svg) svg.style.cssText = "width: 100%; height: 100%; display: block;";
        div.appendChild(crane);
    }
    window.positionnerTokenVTT(div, true);
    return div;
};

// =========================================================================
//  L'AURA DU LEADER (v265 ; v271 : le feu rouge de Nico)
// =========================================================================
//  v265, Nico : « quand je zoome ou dézoome, ça déplace ce cercle ». LE
//  DÉCALAGE venait d'un translate(-50 %, -50 %) dans une animation CSS de
//  transform, que Safari calcule sur l'ancienne taille du pion. Ici, toujours
//  aucune animation CSS de transform : la boîte se cale par ses bords
//  (style.css), et tout ce qui bouge le fait DANS le SVG, en unités de son
//  propre repère — l'aura suit le pion à toutes les échelles.
//
//  v271, Nico, une image à l'appui : « pour les monstres leader, exactement
//  cet effet sous le token, en mouvement ». Ce qu'elle montre, couche par
//  couche, de l'extérieur vers le pion :
//    · des langues de fumée rouge, translucides, qui partent du bord du pion
//      et s'enroulent toutes dans le même sens, jusqu'à une fois et demie son
//      rayon ; plusieurs nappes superposées, plus claires vers le bout ;
//    · un halo rouge qui baigne le tout ;
//    · un anneau rouge vif, au cœur presque blanc, collé au bord du médaillon,
//      avec deux éclats de lumière (en haut, en bas) ;
//    · des gouttelettes rouges éparpillées autour.
//  EN MOUVEMENT : chaque nappe tourne à sa vitesse (deux dans un sens, une
//  dans l'autre) À TRAVERS un champ de turbulence fixe — les langues se
//  tordent et se reforment en passant, comme une fumée, sans qu'aucune ne
//  tourne d'un bloc. L'anneau respire, les éclats palpitent, les gouttelettes
//  s'échappent et s'éteignent.
//
//  Le repère : le pion fait 100 unités (rayon 50), la boîte de l'aura 200
//  (200 % du pion, style.css). Tout est tiré d'une graine fixe : chaque
//  leader porte la même aura, et le dessin ne change pas d'un rendu à l'autre.
// (v403) Nico : « l'effet autour du token du leader, mets-le en orange plutôt que rouge » :
// les mêmes teintes, passées du rouge à l'orange (même clarté, même transparence).
const RAYON_PION_AURA = 50;
// v287 — Nico : « réduis en taille l'effet sous les tokens leaders ». L'anneau
// reste collé au bord du médaillon ; tout ce qui déborde au-delà (langues de
// fumée, halo, gouttelettes) va un peu plus qu'à moitié moins loin.
const ETENDUE_AURA = 0.55;
const auDelaAura = (d) => RAYON_PION_AURA + d * ETENDUE_AURA;
function hasardAura(graine) {
    let n = graine;
    return () => { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; };
}
const fAura = (v) => v.toFixed(2);
const polaireAura = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
// Une langue de fumée : sa base posée sur le bord du pion (largeur en
// radians), sa pointe à `longueur` plus loin, décalée de `torsion` radians —
// toutes dans le même sens, d'où l'enroulement.
function langueAura(angle, largeur, longueur, torsion, r0) {
    const P = (r, a) => polaireAura(r, a).map(fAura).join(" ");
    const g = angle - largeur / 2, d = angle + largeur / 2, bout = r0 + longueur, pointe = angle + torsion;
    return `M${P(r0, g)}`
        + ` C${P(r0 + longueur * 0.35, g + torsion * 0.15)} ${P(r0 + longueur * 0.8, pointe - largeur * 0.25)} ${P(bout, pointe)}`
        + ` C${P(r0 + longueur * 0.7, pointe + largeur * 0.45)} ${P(r0 + longueur * 0.3, d + torsion * 0.45)} ${P(r0, d)}`
        + ` A${r0} ${r0} 0 0 0 ${P(r0, g)}Z`;
}
// Une nappe : `n` langues réparties tout autour, chacune un peu différente.
function nappeAura(graine, n, longueur, largeur, torsion) {
    const h = hasardAura(graine);
    return Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + (h() - 0.5) * 0.35;
        return langueAura(a, largeur * (0.75 + h() * 0.5), longueur * (0.7 + h() * 0.45),
                          torsion * (0.75 + h() * 0.5), RAYON_PION_AURA - 2);
    }).join(" ");
}
// Les filets : les traits plus sombres et nets qui strient la fumée de
// l'image, chacun finissant en crochet (la pointe qui s'enroule).
function filetsAura(graine, n, longueur, torsion) {
    const h = hasardAura(graine);
    const P = (r, a) => polaireAura(r, a).map(fAura).join(" ");
    return Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + (h() - 0.5) * 0.5;
        const L = longueur * (0.75 + h() * 0.45), t = torsion * (0.8 + h() * 0.45), r0 = RAYON_PION_AURA + 1;
        const bout = r0 + L, pointe = a + t;
        return `M${P(r0, a)} C${P(r0 + L * 0.4, a + t * 0.2)} ${P(r0 + L * 0.85, pointe - 0.12)} ${P(bout, pointe)}`
             + ` C${P(bout + 5, pointe + 0.1)} ${P(bout + 2, pointe + 0.24)} ${P(bout - 4, pointe + 0.22)}`;
    }).join(" ");
}
const filetsTournants = (d, couleur, largeur, opacite, duree, sens) =>
    `<g><animateTransform attributeName="transform" type="rotate" from="0" to="${360 * sens}" dur="${duree}s" repeatCount="indefinite"/>
       <path d="${d}" fill="none" stroke="${couleur}" stroke-width="${largeur}" stroke-opacity="${opacite}" stroke-linecap="round"/></g>`;
// La nappe qui tourne : `sens` 1 ou −1, `duree` le tour complet.
const nappeTournante = (d, remplissage, opacite, duree, sens) =>
    `<g><animateTransform attributeName="transform" type="rotate" from="0" to="${360 * sens}" dur="${duree}s" repeatCount="indefinite"/>
       <path d="${d}" fill="${remplissage}" fill-opacity="${opacite}"/></g>`;
// Les gouttelettes : certaines s'échappent du bord et s'éteignent, d'autres
// flottent en place (les points épars de l'image).
function gouttesAura() {
    const h = hasardAura(4242);
    const fuyantes = Array.from({ length: 12 }, () => {
        const angle = h() * 360, dur = 2.6 + h() * 2.4, debut = -h() * dur, r = 0.9 + h() * 1.1;
        const depart = -auDelaAura(6 + h() * 8), arrivee = -auDelaAura(34 + h() * 14);
        return `<g transform="rotate(${fAura(angle)})"><circle cx="0" cy="${fAura(depart)}" r="${fAura(r)}" fill="#ff7a1a" opacity="0">
            <animate attributeName="cy" values="${fAura(depart)};${fAura(arrivee)}" dur="${fAura(dur)}s" begin="${fAura(debut)}s" repeatCount="indefinite"/>
            <animate attributeName="opacity" values="0;0.95;0.8;0" keyTimes="0;0.15;0.65;1" dur="${fAura(dur)}s" begin="${fAura(debut)}s" repeatCount="indefinite"/></circle></g>`;
    }).join("");
    const eparses = Array.from({ length: 10 }, () => {
        const [x, y] = polaireAura(auDelaAura(26 + h() * 22), h() * Math.PI * 2);
        const dur = 2 + h() * 3;
        return `<circle cx="${fAura(x)}" cy="${fAura(y)}" r="${fAura(0.7 + h() * 1.2)}" fill="#e06010">
            <animate attributeName="opacity" values="0.25;0.9;0.25" dur="${fAura(dur)}s" begin="${fAura(-h() * dur)}s" repeatCount="indefinite"/></circle>`;
    }).join("");
    return eparses + fuyantes;
}
const SVG_AURA = `<svg viewBox="-100 -100 200 200" aria-hidden="true">
    <defs>
      <radialGradient id="aura-feu" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${auDelaAura(46)}">
        <stop offset="${fAura((RAYON_PION_AURA - 2) / auDelaAura(46))}" stop-color="#ff7414" stop-opacity="0.95"/>
        <stop offset="${fAura(auDelaAura(14) / auDelaAura(46))}" stop-color="#ff8420" stop-opacity="0.6"/>
        <stop offset="${fAura(auDelaAura(30) / auDelaAura(46))}" stop-color="#ffa04a" stop-opacity="0.25"/>
        <stop offset="1" stop-color="#ffb36b" stop-opacity="0"/></radialGradient>
      <radialGradient id="aura-halo-feu" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${auDelaAura(30)}">
        <stop offset="${fAura((RAYON_PION_AURA - 4) / auDelaAura(30))}" stop-color="#ff6a00" stop-opacity="0.75"/>
        <stop offset="${fAura(auDelaAura(8) / auDelaAura(30))}" stop-color="#ff7d1a" stop-opacity="0.3"/>
        <stop offset="1" stop-color="#ff7d1a" stop-opacity="0"/></radialGradient>
      <radialGradient id="aura-eclat" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset="0.35" stop-color="#ffc080" stop-opacity="0.8"/>
        <stop offset="1" stop-color="#ff6a00" stop-opacity="0"/></radialGradient>
      <filter id="aura-fumee" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7" result="bruit"/>
        <feDisplacementMap in="SourceGraphic" in2="bruit" scale="11" xChannelSelector="R" yChannelSelector="G" result="tordu"/>
        <feGaussianBlur in="tordu" stdDeviation="0.45"/></filter>
      <filter id="aura-flou" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>
    </defs>
    <circle r="${auDelaAura(30)}" fill="url(#aura-halo-feu)">
      <animate attributeName="opacity" values="0.75;1;0.75" dur="3.2s" repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1"/></circle>
    <g filter="url(#aura-fumee)">
      ${nappeTournante(nappeAura(11, 9, 50 * ETENDUE_AURA, 0.62, 0.95), "url(#aura-feu)", 0.45, 26, 1)}
      ${nappeTournante(nappeAura(23, 12, 34 * ETENDUE_AURA, 0.42, 0.75), "url(#aura-feu)", 0.65, 19, 1)}
      ${nappeTournante(nappeAura(37, 8, 28 * ETENDUE_AURA, 0.5, -0.6), "url(#aura-feu)", 0.4, 33, -1)}
      ${filetsTournants(filetsAura(53, 12, 27 * ETENDUE_AURA, 0.8), "#c85000", 2.4, 0.32, 19, 1)}
    </g>
    <g>
      <animate attributeName="opacity" values="0.85;1;0.85" dur="2.4s" repeatCount="indefinite"/>
      <circle r="${RAYON_PION_AURA + 1}" fill="none" stroke="#ff6a00" stroke-width="6" stroke-opacity="0.7" filter="url(#aura-flou)"/>
      <circle r="${RAYON_PION_AURA + 1}" fill="none" stroke="#ff7e1e" stroke-width="2.4"/>
      <circle r="${RAYON_PION_AURA + 1}" fill="none" stroke="#ffe2c2" stroke-width="0.7" stroke-opacity="0.9"/>
    </g>
    ${[[0, -(RAYON_PION_AURA + 1)], [0, RAYON_PION_AURA + 1]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="3.2" ry="9" fill="url(#aura-eclat)">
      <animate attributeName="opacity" values="0.55;1;0.55" dur="${2.2 + i * 0.7}s" repeatCount="indefinite"/></ellipse>`).join("")}
    ${gouttesAura()}
  </svg>`;
window.auraLeader = function() {
    const aura = document.createElement("div");
    aura.className = "aura-leader";
    aura.innerHTML = SVG_AURA;
    // Un pion se redessine souvent (chaque nouvelle du combat) : l'aura reprend
    // là où le temps en est, au lieu de repartir de zéro à chaque fois.
    const svg = aura.firstElementChild;
    if (svg && typeof svg.setCurrentTime === "function") {
        try { svg.setCurrentTime((performance.now() / 1000) % 1716); } catch (e) {}
    }
    return aura;
};

// La grille est une aide locale : son affichage ne modifie ni les cases ni l’opacité choisie par le MJ.
function actualiserGrilleCombat(tokens, file, phase, attente) {
    const plateau = window.PLATEAU_VTT;
    if (!plateau || typeof plateau.renderMap !== "function") return;
    const id = window.TOKEN_SELECTIONNE;
    const partie = window.PARTIE_DATA || {};
    const queue = file ?? partie.File_Attente_Combat ?? [];
    const etape = phase ?? partie.Phase_Combat ?? "Preparation";
    let visible = false;
    const pion = id && tokens?.[id] && window.PERSOS_PARTIE?.some(p => p.idPersonnage === id);
    if (pion && !window.estCombattantMort(id) && !(attente ?? window.sequenceTourEnAttente?.())) {
        const disponible = h => h && !h.possede && !(partie.Combattants_Hors_Jeu || []).includes(h.idPersonnage)
            && !window.herosATerre(h.idPersonnage);
        const miens = window.COMBAT_PERSOS_JOUEUR || [];
        if (etape === "Preparation") {
            const prets = new Set(partie.Ont_Joue_Ce_Round || []);
            queue.forEach(f => prets.add(f.idPersonnage));
            visible = miens.some(h => disponible(h) && !prets.has(h.idPersonnage));
        } else if (etape === "Resolution") {
            const actif = queue[0]?.idPersonnage;
            visible = !!actif && miens.some(h => h?.idPersonnage === actif && disponible(h))
                && !window.competenceDejaJouee(actif);
        }
    }
    if (plateau.grilleMasquee === !visible) return;
    plateau.grilleMasquee = !visible;
    plateau.renderMap();
}

window.appliquerTokensVTT = function(tokensMap) {
    if (!window.PLATEAU_VTT) return;
    actualiserGrilleCombat(tokensMap);
    
    // VERROU ANTI-TÉLÉPORTATION : pendant qu'un pion marche, on ne redessine
    // pas la carte sous ses pieds. Mais un verrou levé depuis plus longtemps
    // qu'aucune animation ne dure n'est pas une marche en cours, c'est un verrou
    // oublié — et il empêchait alors TOUT redessin pour le reste du combat.
    if (typeof window.animationEnCours === "function"
        ? window.animationEnCours("ANIMATION_VTT_EN_COURS") : window.ANIMATION_VTT_EN_COURS) return;
    
    const conteneur = document.getElementById("conteneur-tokens-vtt");
    if (!conteneur) return;

    // Filet de sécurité : si le plateau a été (re)construit après la dernière synchro, le calque
    // des zones persistantes a disparu avec lui — on le redessine sans attendre un nouveau
    // snapshot Firestore (et sans rien refaire s'il est déjà là).
    if (Object.keys(window.ZONES_PERSISTANTES || {}).length > 0
        && !document.getElementById("svg-zones-persistantes")
        && typeof window.appliquerZonesPersistantes === "function") {
        window.appliquerZonesPersistantes();
    }

    // Les petites jauges qui apparaissent sous un pion pendant une animation de
    // dégâts vivent DANS le pion. Or le moindre changement en base redessine tous
    // les pions : la jauge était balayée en pleine descente, et on ne voyait donc
    // jamais la barre d'un ennemi bouger. On les met de côté et on les remet en
    // place : leurs animations, elles, continuent de tourner sur les mêmes
    // éléments.
    const jaugesEnCours = {};
    conteneur.querySelectorAll(".jauge-flash-token").forEach(jauge => {
        const pion = jauge.closest(".token-vtt");
        if (!pion || !pion.id) return;
        const id = pion.id.replace("token-", "");
        (jaugesEnCours[id] = jaugesEnCours[id] || []).push(jauge);
    });

    // Même chose pour les jauges du pion sélectionné : gardées d'un dessin à
    // l'autre, leurs barres glissent et leur fondu va jusqu'au bout.
    // Elles vivent au-dessus des murs, dans le porteur du pion (voir
    // porteurAuDessus) : on les en détache, comme le redessin les détachait du
    // pion. Celles qu'on ne repose pas disparaissent ; les croix sont refaites.
    const jaugesSelection = {};
    document.querySelectorAll("#conteneur-tokens-vtt .jauges-selection-token, #calque-ciblage-haut .jauges-selection-token").forEach(bloc => {
        const parent = bloc.parentElement;
        const id = parent ? (parent.dataset.pion || parent.id.replace("token-", "")) : "";
        if (id) jaugesSelection[id] = bloc;
        // CE QUE LA BARRE MONTRE À CET INSTANT, glissement en cours compris
        // (v255) : détachée, elle perd son animation — poserJaugesSelection la
        // relance d'ici, au lieu de sauter d'un coup à la nouvelle valeur.
        // (En pixels de mise en page, bordure du cadre exclue : ni le zoom du
        // plateau ni le liseré ne faussent le pourcentage.)
        bloc.querySelectorAll(".jauge-selection-remplie").forEach(barre => {
            const cadre = barre.parentElement ? barre.parentElement.clientWidth : 0;
            if (cadre > 0) barre.dataset.affiche = String(barre.offsetWidth / cadre * 100);
        });
        bloc.remove();
    });
    document.querySelectorAll("#calque-ciblage-haut .croix-annuler-ciblage, #calque-ciblage-haut .croix-annuler-deplacement")
            .forEach(croix => croix.remove());

    // LES EFFETS D'UNE ANIMATION EN COURS restent (animations_jeu.js : la
    // poussière, les silhouettes, la copie d'un pion qui entre en scène) : un
    // redessin ne coupe pas une entrée.
    conteneur.querySelectorAll(":scope > :not(.anim-effet):not(.anim-message)").forEach(e => e.remove());
    // Les pions dessinés, pour qui sait animer ceux qui viennent de paraître.
    const dessines = [];

    for (let idPerso in tokensMap) {
        const data = tokensMap[idPerso];
        const taille = data.taille || 55;
        const pData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idPerso);

        // Un combattant à terre disparaît purement et simplement du plateau : pas de pion,
        // donc rien à cliquer et rien qui barre le passage. Son entrée reste dans les Tokens
        // (sa case est mémorisée) mais elle n'est plus dessinée. Toutes les animations qui
        // cherchent un pion par son id gèrent déjà son absence.
        // SEUL LE MÉDICUS VOIT SES ALLIÉS TOMBÉS : leur fantôme, très pâle, sur
        // la case où ils gisent — c'est là qu'il doit aller pour les relever.
        // SAUF LE PION QU'UN COUP VIENT D'ABATTRE : il reste le temps de sa mise à
        // terre (animations_jeu.js, pionRetenu), puis s'en va.
        if (window.estCombattantMort(idPerso) && !(typeof window.pionRetenu === "function" && window.pionRetenu(idPerso))) {
            if (pData && window.voitLeFantome(pData)) conteneur.appendChild(window.fantomeAllieKO(idPerso, data, taille));
            continue;
        }

        // Pion fantôme : son combattant n'existe plus (fiche supprimée, monstre
        // effacé). On ne le dessine pas — il resterait un jeton vide et cliquable
        // au milieu du plateau. Le nettoyage de fin de combat le retire pour de bon.
        if (!pData) continue;

        const divToken = document.createElement("div");
        divToken.className = "token-vtt";
        divToken.style.position = "absolute";

        // La case et la taille de référence sont mémorisées : la position écran en découle à chaque zoom.
        // Les pions ne pivotent plus jamais : aucun angle n'est stocké ni appliqué.
        divToken.dataset.q = data.q;
        divToken.dataset.r = data.r;
        divToken.dataset.taille = taille;

        // Le conteneur reste fixe
        divToken.style.transform = `translate(-50%, -50%)`; 
        
        // Seuls des combattants debout arrivent ici : les morts ont été écartés plus haut.
        divToken.style.pointerEvents = "auto";
        divToken.style.cursor = "pointer";
        divToken.style.zIndex = "10";
        divToken.style.borderRadius = "50%";
        divToken.id = "token-" + idPerso;
        // Un pion en pleine entrée en scène reste caché : c'est sa copie qu'on voit.
        // Un renfort posé mais pas encore entré dans le combat aussi (v267) :
        // il paraît à son arrivée, après la fin de manche, pas avant.
        if ((window.PIONS_EN_ENTREE && window.PIONS_EN_ENTREE[idPerso])
            || (typeof window.pionAttendSonEntree === "function" && window.pionAttendSonEntree(idPerso, pData))) divToken.classList.add("pion-en-entree");
        (jaugesEnCours[idPerso] || []).forEach(jauge => divToken.appendChild(jauge));

        // LA CROIX ROUGE SOUS LE PION : ON RENONCE À CE QU'ON ÉTAIT EN TRAIN DE
        // FAIRE, SANS PERDRE SON TOUR.
        //
        // Elle remplace l'ancienne bulle-validation-mouvement (fixe, en haut de
        // l'écran) : recréée ici à chaque passage, elle survit donc au redessin
        // des pions (une notification Firestore pendant qu'on réfléchit à son
        // chemin) — le même principe que jaugesEnCours juste au-dessus.
        //
        // Elle sert DEUX renoncements, et jamais les deux à la fois : le chemin
        // qu'on est en train de tracer, ou le ciblage qu'on vient d'ouvrir. Un
        // seul dessin pour les deux : deux croix côte à côte qui ne se
        // ressembleraient pas tout à fait, c'est un détail qui finit par se voir.
        const poserCroix = (classe, titre, action) => {
            const croix = document.createElement("div");
            croix.className = classe;
            croix.title = titre;
            croix.style.cssText = "position: absolute; bottom: -14px; right: -6px; width: 26px; height: 26px; background: #d32f2f; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 14px; border: 2px solid white; box-shadow: 0 0 8px #d32f2f; cursor: pointer; pointer-events: auto; z-index: 6;";
            croix.innerText = "✖";
            croix.onclick = (e) => { e.stopPropagation(); action(); };
            // Au-dessus des murs, à la place du pion (voir porteurAuDessus) ; le
            // porteur laisse passer les clics, la croix les prend.
            (window.porteurAuDessus ? window.porteurAuDessus(divToken) : divToken).appendChild(croix);
        };

        // LE CIBLAGE PASSE DEVANT LE DÉPLACEMENT. Signalé en partie : « quand on
        // lance une compétence et que ça se met en mode ciblage, on ne peut plus
        // faire de déplacement ». C'était vrai : le seul renoncement offert était
        // le bouton « ANNULER » à côté de « RÉSOUDRE », et celui-là n'apparaît
        // qu'une fois une cible choisie. Tant qu'on n'avait visé personne, il n'y
        // avait aucune sortie — sauf finir son tour.
        //
        // La croix est sur le pion du LANCEUR, pas sur celui qui est sélectionné :
        // pendant un ciblage, la sélection suit ce qu'on vise.
        const lanceur = (window.ETAT_CIBLAGE && window.ETAT_CIBLAGE.actif
                         && typeof window.lanceurDuCiblage === "function")
            ? window.lanceurDuCiblage() : null;
        if (lanceur && idPerso === lanceur) {
            poserCroix("croix-annuler-ciblage", "Annuler le ciblage",
                       () => { if (typeof window.nettoyerCiblage === "function") window.nettoyerCiblage(); });
        } else if (!lanceur && idPerso === window.TOKEN_SELECTIONNE
                   && (window.CHEMIN_MOUVEMENT || []).length > 0) {
            poserCroix("croix-annuler-deplacement", "Annuler le déplacement",
                       () => window.annulerMouvement());
        }

        // 1️⃣ L'OMBRE PORTÉE : jeton posé à plat sur la table, lumière venant du haut.
        // C'est un disque de la taille du jeton, simplement décalé vers le bas : le médaillon
        // opaque en recouvre la majeure partie, et il n'en dépasse qu'un croissant au sud.
        // Dégradé radial plutôt qu'un filtre "blur" : ce dernier doit être recalculé en pixels à
        // chaque étape du zoom, ce qui laissait des résidus visuels sur iPad (Safari) pendant un
        // pincement rapide. Un dégradé se redimensionne nativement avec l'élément, sans recalcul JS.
        // Une Illusion n'en projette pas : ce n'est qu'un leurre immatériel, pas un vrai jeton posé.
        if (!pData || !pData.estIllusion) {
            const ombreSol = document.createElement("div");
            ombreSol.className = "token-ombre-sol";
            ombreSol.style.position = "absolute";
            ombreSol.style.top = "56%";  // Décalage vers le sud : c'est lui qui fait apparaître le croissant
            ombreSol.style.left = "50%";
            ombreSol.style.transform = "translate(-50%, -50%)";
            ombreSol.style.width = "97%";
            ombreSol.style.height = "97%";
            ombreSol.style.borderRadius = "50%";
            // Coeur dense et opaque, puis long fondu vers les bords : donne le flou du contact sans filtre CSS.
            // "closest-side" est indispensable ici : sans lui, un dégradé radial va par défaut jusqu'au
            // coin le plus éloigné (bien au-delà du cercle visible découpé par border-radius), donc le
            // fondu n'atteint jamais 0 avant d'être tronqué net par le border-radius. Avec closest-side,
            // le dégradé est calé sur le bord du cercle réellement visible : le fondu se termine pile là.
            // Coeur franchement opaque jusqu'à 75% du rayon, puis fondu concentré sur le dernier quart :
            // la zone visible (le croissant qui dépasse du médaillon) reste bien sombre, et seule
            // l'extrémité du dégradé s'estompe en douceur au lieu d'être coupée net.
            ombreSol.style.background = "radial-gradient(circle closest-side at 50% 50%, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.9) 75%, rgba(0,0,0,0.65) 90%, rgba(0,0,0,0) 100%)";
            ombreSol.style.zIndex = "-2";
            ombreSol.style.pointerEvents = "none";
            divToken.appendChild(ombreSol);
        }

        // 2️⃣ LE HALO DE SÉLECTION : couronne d'énergie dorée qui épouse le bord du médaillon.
        if (window.TOKEN_SELECTIONNE === idPerso) {
            const haloSelection = construireHaloVTT({
                idFiltre: "select-" + idPerso,
                vitesse: 1,
                nbEtincelles: 9,
                couleurNappe: "#ffdb94",
                couleursFilaments: ["#fff6dc", "#ffe9b4", "#ffffff", "#ffd589"],
                couleurEtincelle: "#fffaf0"
            });
            haloSelection.className = "token-halo-selection";
            haloSelection.style.zIndex = "-1"; // Derrière le médaillon : ne dépasse qu'au-delà de son bord
            divToken.appendChild(haloSelection);
        }

        // 3️⃣ LE HALO DU BOUCLIER MAGIQUE : même effet, en cyan et deux fois plus lent.
        // Placé devant le médaillon (contrairement au halo de sélection) : les deux se
        // superposent proprement quand un personnage protégé est sélectionné.
        if (pData && (parseInt(pData.Bouclier_Actuel) || 0) > 0) {
            const haloBouclier = construireHaloVTT({
                idFiltre: "bouclier-" + idPerso,
                vitesse: 2,
                nbEtincelles: 7,
                couleurNappe: "#5be8ff",
                couleursFilaments: ["#e0ffff", "#99f6ff", "#ffffff", "#5be8ff"],
                couleurEtincelle: "#eafeff"
            });
            haloBouclier.className = "token-halo-bouclier";
            haloBouclier.style.zIndex = "3"; // Devant le médaillon
            haloBouclier.style.opacity = "0.8"; // Un tout petit peu plus transparent que le rendu de base
            divToken.appendChild(haloBouclier);
        }

        // Les jauges de vie et de fatigue, sous le pion sélectionné.
        if (window.TOKEN_SELECTIONNE === idPerso && typeof window.poserJaugesSelection === "function") {
            window.poserJaugesSelection(divToken, pData, jaugesSelection[idPerso]);
        }

        // Gestion du Clic
        divToken.onclick = function(e) {
            e.stopPropagation();

            // 🔻 NOUVEAU : INTERCEPTION POUR LE CIBLAGE 🔻
            if (window.ETAT_CIBLAGE && window.ETAT_CIBLAGE.actif) {
                if (typeof window.ajouterCibleCiblage === "function") window.ajouterCibleCiblage(idPerso);
                return;
            }

            window.TOKEN_SELECTIONNE = idPerso;
            if (window.JAUGES_REPLIEES) delete window.JAUGES_REPLIEES[idPerso];   // sélectionné de nouveau : ses jauges reviennent
            const label = document.getElementById("label-taille-token");
            if (label) label.innerText = taille;
            window.appliquerTokensVTT(window.TOKENS_VTT_DATA); 
        };


        // 4️⃣ LE PION LUI-MÊME
        // Une créature n'a pas de portrait généré : elle porte l'image commune
        // des ennemis (IMAGE_TOKEN_ENNEMI), au même format et à la même taille
        // qu'un pion de joueur. On la construit À LA PLACE de l'image du
        // portrait plutôt qu'en plus : `data.url` est vide pour un monstre, et
        // un <img> vide afficherait l'icône de fichier cassé du navigateur.
        //
        // Son NOM ne s'écrit plus dessus. Il se lisait mal (un « Nécromancien »
        // ne tient pas dans 55 pixels), il encombrait le plateau dès que deux
        // créatures se touchaient, et il est de toute façon affiché en clair
        // dans le panneau latéral et dans la fenêtre sombre de tour.
        if (pData && pData.estMonstre) {
            const imgEnnemi = document.createElement("img");
            imgEnnemi.className = "token-img-main";
            // LE COMPAGNON DU PISTEUR porte son propre pion (généré à la
            // création du héros) ; à défaut, l'image commune.
            // UNE CRÉATURE DES COMBATS DU RÉCIT (v278) porte son pion, dessiné
            // d'après son apparence.
            const imageDuPion = (pData.compagnonDe && (pData.urlToken || pData.urlCloudinary)) || pData.urlToken || window.IMAGE_TOKEN_ENNEMI;
            if (pData.compagnonDe) divToken.classList.add("token-compagnon");
            // LE LEADER (v262) : une aura rouge autour du pion, sous son image —
            // un anneau organique qui ondule doucement (v265, auraLeader).
            if (pData.leader && !pData.zombie) {
                divToken.classList.add("token-leader");
                divToken.appendChild(window.auraLeader());
            }
            imgEnnemi.src = globalThis.IMAGES.url(imageDuPion, "pion");
            imgEnnemi.style.position = "absolute";
            imgEnnemi.style.top = "0";
            imgEnnemi.style.left = "0";
            imgEnnemi.style.width = "100%";
            imgEnnemi.style.height = "100%";
            imgEnnemi.style.objectFit = "contain";
            imgEnnemi.style.zIndex = "2";
            imgEnnemi.style.pointerEvents = "none";
            imgEnnemi.onerror = () => { imgEnnemi.style.display = "none"; };
            // UN ZOMBIE DU PROFANATEUR : son pion grignoté et ensanglanté,
            // dessiné ici (zombie_token.js) — teinte cadavérique en attendant.
            if (pData.zombie) {
                const source = imgEnnemi.src;
                divToken.classList.add("token-zombie");
                const pret = typeof window.imageZombieEnCache === "function" ? window.imageZombieEnCache(source, idPerso) : null;
                if (pret) imgEnnemi.src = pret;
                else if (typeof window.imageZombie === "function") {
                    imgEnnemi.classList.add("token-zombie-provisoire");
                    window.imageZombie(source, idPerso).then(url => {
                        if (!url) return;
                        imgEnnemi.src = url;
                        imgEnnemi.classList.remove("token-zombie-provisoire");
                    });
                }
            }
            divToken.appendChild(imgEnnemi);

            // 5️⃣ LES GOUTTES D'ÉTAT : un point par altération active, discret,
            // en bas du médaillon.
            if (pData.Etats_Alteres && pData.Etats_Alteres.length > 0) {
                window.construireIndicateursEtatsToken(pData.Etats_Alteres, taille)
                    .forEach(point => divToken.appendChild(point));
            }

            window.positionnerTokenVTT(divToken, true);
            conteneur.appendChild(divToken);
            dessines.push(idPerso);
            continue;
        }

        const img = document.createElement("img");
        img.className = "token-img-main";
        img.src = globalThis.IMAGES.url(data.url, "pion");
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "contain";
        // 🔻 CORRECTION DU BUG D'AFFICHAGE : On force la position absolue comme les ombres 🔻
        img.style.position = "absolute";
        img.style.top = "0";
        img.style.left = "0";
        img.style.zIndex = "2";
        img.onerror = () => { img.style.display = "none"; };
        // L'Illusion reprend le token du lanceur mais à 50% d'opacité, pour rester reconnaissable
        // comme un leurre plutôt qu'un vrai personnage.
        // (v368) Un totem du Chaman est un « leurre » sans tour, mais bien réel : opaque.
        if (pData && pData.estIllusion && !pData.estTotem) img.style.opacity = "0.4";

        divToken.appendChild(img);

        // 5️⃣ LES GOUTTES D'ÉTAT : même repère, pour un héros comme pour un
        // monstre — un problème se voit pareil des deux côtés du plateau.
        if (pData && pData.Etats_Alteres && pData.Etats_Alteres.length > 0) {
            window.construireIndicateursEtatsToken(pData.Etats_Alteres, taille)
                .forEach(point => divToken.appendChild(point));
        }

        window.positionnerTokenVTT(divToken, true);
        conteneur.appendChild(divToken);
        dessines.push(idPerso);
    }

    echelleTokensAppliquee = window.VTT_SCALE;
    // Le redessin a balayé les anneaux d'un ciblage en cours : on les remet,
    // avec la bulle et la jauge de la cible (au-dessus des murs). Puis les
    // porteurs se recalent, et ceux qui ne portent plus rien s'en vont.
    if (window.ETAT_CIBLAGE && window.ETAT_CIBLAGE.actif && typeof window.actualiserVisuelCiblage === "function") {
        try { window.actualiserVisuelCiblage(); } catch (e) { console.error("Ciblage redessiné :", e); }
    }
    // (v675) La cible rouge autour de l'ennemi qui a provoqué un de mes héros.
    if (typeof window.dessinerProvocation === "function") window.dessinerProvocation();
    if (typeof window.synchroniserPorteurs === "function") window.synchroniserPorteurs();
    // Un renfort, une illusion, un déploiement : leur entrée en scène.
    if (typeof window.animerNouveauxPions === "function") {
        try { window.animerNouveauxPions(dessines); } catch (e) { console.error("Entrée en scène des pions :", e); }
    }
    // L'ENGAGEMENT DU PION SÉLECTIONNÉ (v260) : ses flèches vers qui l'engage.
    try { window.dessinerEngagements(); } catch (e) { console.error("Flèches d'engagement :", e); }
};

// =========================================================================
//  L'ENGAGEMENT, À L'ÉCRAN (v260)
// =========================================================================
//  Nico : « Quand on clique sur un token on peut voir ses zones d'engagement
//  actuelles. Tu vas me faire de belles pointes de flèches courbées rouges
//  semi-transparentes vers le ou les tokens qui nous engagent. »
//
//  La règle vit dans le noyau (engageursDe, moteur_pur.js) ; l'écran la relit
//  sur ce qu'il affiche : l'état « Engagé » du pion (`par` : qui l'a frappé au
//  contact cette manche), moins ceux qui sont à terre, étourdis ou confus.
// La manche que montre l'écran : celle de l'état du combat qu'il affiche, sinon
// celle de la partie.
window.mancheAffichee = function() {
    try {
        const regime = typeof window.regimeDuJeu === "function" ? window.regimeDuJeu() : null;
        const etat = regime && typeof regime.etatAffiche === "function" ? regime.etatAffiche() : null;
        if (etat && Number(etat.manche) > 0) return Number(etat.manche);
    } catch (e) { /* pas de régime : la partie */ }
    return Number((window.PARTIE_DATA || {}).Tour_Combat) || 1;
};
window.engageursActifs = function(idPerso) {
    const persos = window.PERSOS_PARTIE || [];
    const perso = persos.find(p => p.idPersonnage === idPerso);
    const etat = ((perso && perso.Etats_Alteres) || []).find(e => e && e.nom === "Engagé");
    if (!etat) return [];
    // v267 : un coup porte sur sa manche et la suivante (`depuis`, MANCHES_ENGAGE).
    const manche = typeof window.mancheAffichee === "function" ? window.mancheAffichee() : (Number((window.PARTIE_DATA || {}).Tour_Combat) || 1);
    return [...new Set(etat.par || [])].filter(id => {
        const x = persos.find(p => p.idPersonnage === id);
        if (!x) return false;
        const depuis = etat.depuis && etat.depuis[id];
        if (depuis !== undefined && manche - Number(depuis) >= 2) return false;
        // Plus au contact : désengagé (v267).
        const a = (window.TOKENS_VTT_DATA || {})[idPerso], b = (window.TOKENS_VTT_DATA || {})[id];
        if (a && b && (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2 > 1) return false;
        const tombe = typeof window.estCombattantMort === "function" ? window.estCombattantMort(id) : x.statut === "Mort";
        if (tombe) return false;
        return !(x.Etats_Alteres || []).some(e => e && (e.nom === "Étourdi" || e.nom === "Confusion"));
    });
};
window.estEngageCombat = (idPerso) => window.engageursActifs(idPerso).length > 0;

// LES FLÈCHES : un trait courbe qui part du pion sélectionné, contourne son
// bord et vient piquer chaque pion qui l'engage, terminé par une pointe aux
// flancs creusés. Rouges, à demi transparentes, un léger flux qui court vers
// l'agresseur. Posées dans le calque des murs (#transform-murs : au-dessus
// des pions, zoomé comme le plateau), elles suivent le pan et le zoom sans
// recalcul ; elles s'effacent dès que la sélection change ou que plus
// personne n'engage le pion.
window.dessinerEngagements = function() {
    const ancien = document.getElementById("svg-engagements");
    if (ancien) ancien.remove();
    const id = window.TOKEN_SELECTIONNE;
    if (!id || !window.PLATEAU_VTT || typeof window.PLATEAU_VTT.hexToPixel !== "function") return;
    // Pendant un ciblage, la sélection suit ce qu'on vise : pas de flèches.
    if (window.ETAT_CIBLAGE && window.ETAT_CIBLAGE.actif) return;
    const tokens = window.TOKENS_VTT_DATA || {};
    const moi = tokens[id];
    if (!moi) return;
    const engageurs = window.engageursActifs(id).filter(e => tokens[e]);
    if (engageurs.length === 0) return;
    const conteneur = document.getElementById("transform-murs") || document.getElementById("transform-plateau");
    if (!conteneur) return;

    const a = window.PLATEAU_VTT.hexToPixel(moi.q, moi.r);
    const rA = (parseFloat(moi.taille) || 55) / 2;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.id = "svg-engagements";
    svg.setAttribute("class", "fleches-engagement");
    svg.style.cssText = "position:absolute; top:0; left:0; width:1px; height:1px; overflow:visible; z-index:9; pointer-events:none;";
    const f = (x) => Math.round(x * 10) / 10;
    let contenu = `<defs><filter id="lueur-engagement" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="3.2"/></filter></defs>`;
    engageurs.forEach((idE, i) => {
        const tk = tokens[idE];
        const b = window.PLATEAU_VTT.hexToPixel(tk.q, tk.r);
        const rB = (parseFloat(tk.taille) || 55) / 2;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < 1) return;
        const ux = dx / d, uy = dy / d;
        // Le côté du renflement : à gauche du trajet (le même pour tous, la
        // direction de chaque agresseur suffit à les séparer).
        const nx = -uy, ny = ux;
        const tourner = (x, y, deg) => {
            const t = deg * Math.PI / 180;
            return { x: x * Math.cos(t) - y * Math.sin(t), y: x * Math.sin(t) + y * Math.cos(t) };
        };
        // Départ sur le flanc du pion, arrivée sur le flanc de l'agresseur.
        const sortie = tourner(ux, uy, -58);
        const entree = tourner(-ux, -uy, 52);
        const p0 = { x: a.x + sortie.x * rA * 0.98, y: a.y + sortie.y * rA * 0.98 };
        const p2 = { x: b.x + entree.x * rB * 1.02, y: b.y + entree.y * rB * 1.02 };
        const milieu = { x: (p0.x + p2.x) / 2, y: (p0.y + p2.y) / 2 };
        const bombe = d * 0.42 + 12;
        const c = { x: milieu.x - nx * bombe, y: milieu.y - ny * bombe };
        // La pointe suit la tangente d'arrivée (de la poignée vers l'arrivée).
        const tx = p2.x - c.x, ty = p2.y - c.y, tl = Math.hypot(tx, ty) || 1;
        const angle = Math.atan2(ty / tl, tx / tl) * 180 / Math.PI;
        const L = 15, W = 9.5;
        const pointe = `M 0 0 L ${-L} ${-W} Q ${f(-L * 0.52)} 0 ${-L} ${W} Z`;
        // Le trait s'arrête au creux de la pointe.
        const fin = { x: p2.x - (tx / tl) * L * 0.6, y: p2.y - (ty / tl) * L * 0.6 };
        const trace = `M ${f(p0.x)} ${f(p0.y)} Q ${f(c.x)} ${f(c.y)} ${f(fin.x)} ${f(fin.y)}`;
        contenu += `<g class="fleche-engagement" data-engageur="${idE}" style="animation-delay:${i * 0.25}s">
            <path d="${trace}" fill="none" stroke="rgba(229,57,53,0.35)" stroke-width="10" stroke-linecap="round" filter="url(#lueur-engagement)"/>
            <path d="${trace}" fill="none" stroke="rgba(229,57,53,0.62)" stroke-width="4.2" stroke-linecap="round"/>
            <path class="flux-engagement" d="${trace}" fill="none" stroke="rgba(255,205,210,0.75)" stroke-width="1.6"
                  stroke-linecap="round" stroke-dasharray="5 9"/>
            <g transform="translate(${f(p2.x)} ${f(p2.y)}) rotate(${f(angle)})">
                <path d="${pointe}" fill="rgba(229,57,53,0.42)" filter="url(#lueur-engagement)" transform="scale(1.25)"/>
                <path d="${pointe}" fill="rgba(229,57,53,0.68)" stroke="rgba(255,205,210,0.7)" stroke-width="1.1" stroke-linejoin="round"/>
            </g>
        </g>`;
    });
    svg.innerHTML = contenu;
    conteneur.appendChild(svg);
};

// =========================================================================
//  NOUVEAU : CONTRÔLE ET SAUVEGARDE DE L'OPACITÉ
// =========================================================================

window.changerOpaciteGrille = function(delta) {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.PLATEAU_VTT) return;
    
    let nouvelleOpa = window.PLATEAU_VTT.gridOpacity + delta;
    
    // On bloque entre 0.0 (Invisible) et 1.0 (Noir pur)
    if (nouvelleOpa < 0) nouvelleOpa = 0;
    if (nouvelleOpa > 1) nouvelleOpa = 1;
    
    window.PLATEAU_VTT.gridOpacity = nouvelleOpa;
    
    const label = document.getElementById("label-opacite-hexa");
    if (label) label.innerText = nouvelleOpa.toFixed(1);
    
    window.PLATEAU_VTT.renderMap();
};

window.sauvegarderOpaciteVTT = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) return;
    
    const btn = document.getElementById("btn-ok-opacite");
    if (btn) btn.innerText = "⏳";

    try {
        await setDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), {
            Opacite_Grille: window.PLATEAU_VTT.gridOpacity
        }, { merge: true });
        
        if (btn) {
            btn.innerText = "✔️";
            setTimeout(() => btn.innerText = "OK", 1500);
        }
    } catch(e) {
        console.error("Erreur synchro opacité :", e);
        if (btn) btn.innerText = "❌";
    }
};

window.changerTailleHexa = function(delta) {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.PLATEAU_VTT) return;
    
    let nouvelleTaille = window.PLATEAU_VTT.hexSize + delta;
    
    if (nouvelleTaille < 20) nouvelleTaille = 20; 
    if (nouvelleTaille > 250) nouvelleTaille = 250; 
    
    window.PLATEAU_VTT.hexSize = nouvelleTaille;
    window.PLATEAU_VTT.hexWidth = 2 * nouvelleTaille;
    window.PLATEAU_VTT.hexHeight = Math.sqrt(3) * nouvelleTaille;
    
    const label = document.getElementById("label-taille-hexa");
    if (label) label.innerText = nouvelleTaille;
    window.PLATEAU_VTT.renderMap();
};

// LA MÉCANIQUE D'OUVERTURE DU PANNEAU LATÉRAL A ÉTÉ SUPPRIMÉE.
//
// PANNEAU_GAUCHE_OUVERT et togglePanneauGauche faisaient coulisser le panneau
// hors champ et le rappelaient, et plusieurs coins du jeu s'en accommodaient :
// la fenêtre de tour s'arrêtait à son bord, le menu de développement le
// refermait avant de descendre. Tout cela n'a plus d'objet.

// =========================================================================
//  GESTION DES PINCEAUX VTT (MURS, GOMME, DIFFICILE) ET EXCLUSIVITÉ
// =========================================================================

// Un seul pinceau en main à la fois : prendre l'un repose les autres, chacun
// enregistrant sa couche ; reposer celui qu'on tient enregistre la sienne.
const PINCEAUX_VTT = [
    { mode: "VTT_MODE_EFFACEMENT", bouton: "btn-gomme-vtt",     sauver: () => window.sauvegarderTuilesSupprimees() },
    { mode: "VTT_MODE_MURS",       bouton: "btn-murs-vtt",      sauver: () => window.sauvegarderMurs() },
    { mode: "VTT_MODE_DIFFICILE",  bouton: "btn-difficile-vtt", sauver: () => window.sauvegarderTerrainDifficile() },
    { mode: "VTT_MODE_SPAWN",      bouton: "btn-spawn-vtt",     sauver: () => window.sauvegarderSpawnEnnemis() }
];

function basculerPinceauVTT(mode) {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    PINCEAUX_VTT.forEach(autre => {
        if (autre.mode === mode || !window[autre.mode]) return;
        window[autre.mode] = false;
        document.getElementById(autre.bouton)?.classList.remove("actif");
        autre.sauver();
    });

    const pinceau = PINCEAUX_VTT.find(x => x.mode === mode);
    window[mode] = !window[mode];
    const btn = document.getElementById(pinceau.bouton);
    if (btn) {
        if (window[mode]) btn.classList.add("actif");
        else { btn.classList.remove("actif"); pinceau.sauver(); }
    }
    if (window.PLATEAU_VTT) window.PLATEAU_VTT.renderMap();
}

window.toggleModeEffacementHex = () => basculerPinceauVTT("VTT_MODE_EFFACEMENT");
window.toggleModeMursHex = () => basculerPinceauVTT("VTT_MODE_MURS");
window.toggleModeTerrainDifficileHex = () => basculerPinceauVTT("VTT_MODE_DIFFICILE");
// Le pinceau SPAWN (v261, Nico : « à côté des dessins de murs, un bouton pour
// générer des hexagones de spawn ennemis ») : on peint les cases où entrent
// les créatures — la rencontre comme les renforts (caseApparitionEnnemi).
window.toggleModeSpawnEnnemisHex = () => basculerPinceauVTT("VTT_MODE_SPAWN");

// Ce combattant a-t-il déjà lancé sa compétence (ou fini son tour) ? La
// demande reste « en vol » jusqu'à ce que l'écran ait rejoué la fin de son
// tour (regimeOublierDemande) : c'est exactement la fenêtre à fermer.
window.competenceDejaJouee = function(idPersonnage) {
    const demande = window.regimeDemande;
    return !!(idPersonnage && demande && typeof demande.actif === "function" && demande.actif()
              && typeof demande.enVol === "function" && demande.enVol(idPersonnage));
};

// =========================================================================
//  L'ŒIL D'OR : RÉVÉLER MURS ET TERRAIN DIFFICILE LE TEMPS D'UN APPUI
// =========================================================================
// Un drapeau qui ne sert QU'À L'AFFICHAGE, séparé de VTT_MODE_MURS et
// VTT_MODE_DIFFICILE : ces deux-là arment aussi le pinceau (un tap sur
// l'hexagone peint un mur ou du terrain difficile, voir plus haut). Le
// bouton-œil ne doit faire QUE montrer ce qui existe déjà, jamais permettre
// d'y toucher — réutiliser l'un des deux drapeaux de pinceau l'aurait armé
// pendant tout l'appui, avec le risque d'une case modifiée par erreur.
// drawHex (Plateau.js) l'ajoute en OR à ses deux conditions d'affichage,
// sans jamais le lire pour décider quoi que ce soit d'autre.
window.VTT_REVELER_TERRAIN = false;

// LES PIONS S'EFFACENT À MOITIÉ PENDANT L'APPUI. Le plateau est peint sous
// eux : une case de terrain difficile où se tient une créature restait
// cachée derrière son jeton, et l'œil semblait l'avoir oubliée. On les laisse
// visibles — on doit savoir qui est où — mais assez transparents pour voir
// le sol à travers.
const OPACITE_PIONS_REVELATION = "0.35";

window.activerRevelationTerrain = function() {
    if (window.VTT_REVELER_TERRAIN) return;
    window.VTT_REVELER_TERRAIN = true;
    const pions = document.getElementById("conteneur-tokens-vtt");
    if (pions) pions.style.opacity = OPACITE_PIONS_REVELATION;
    if (window.PLATEAU_VTT) window.PLATEAU_VTT.renderMap();
};

window.desactiverRevelationTerrain = function() {
    if (!window.VTT_REVELER_TERRAIN) return;
    window.VTT_REVELER_TERRAIN = false;
    const pions = document.getElementById("conteneur-tokens-vtt");
    if (pions) pions.style.opacity = "";
    if (window.PLATEAU_VTT) window.PLATEAU_VTT.renderMap();
};

// --- SYNC FIREBASE ---
window.sauvegarderTuilesSupprimees = async function() {
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) return;
    const deletedHexes = Object.keys(window.PLATEAU_VTT.gridState).filter(key => window.PLATEAU_VTT.gridState[key].isDeleted);
    try { await setDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), { Tuiles_Supprimees: deletedHexes }, { merge: true }); } catch(e) {}
};

window.sauvegarderMurs = async function() {
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) return;
    const blockedHexes = Object.keys(window.PLATEAU_VTT.gridState).filter(key => window.PLATEAU_VTT.gridState[key].isBlocked);
    try { await setDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), { Tuiles_Murs: blockedHexes }, { merge: true }); } catch(e) {}
};

window.sauvegarderTerrainDifficile = async function() {
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) return;
    const diffHexes = Object.keys(window.PLATEAU_VTT.gridState).filter(key => window.PLATEAU_VTT.gridState[key].isDifficult);
    try { await setDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), { Tuiles_Difficiles: diffHexes }, { merge: true }); } catch(e) {}
};

window.sauvegarderSpawnEnnemis = async function() {
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) return;
    const spawnHexes = Object.keys(window.PLATEAU_VTT.gridState).filter(key => window.PLATEAU_VTT.gridState[key].isSpawnEnnemi);
    try { await setDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), { Tuiles_Spawn_Ennemis: spawnHexes }, { merge: true }); } catch(e) {}
};

window.appliquerTuilesSupprimees = function(tuilesList) {
    if (!window.PLATEAU_VTT) return;
    for (const key in window.PLATEAU_VTT.gridState) window.PLATEAU_VTT.gridState[key].isDeleted = false;
    if (Array.isArray(tuilesList)) tuilesList.forEach(key => { if (!window.PLATEAU_VTT.gridState[key]) window.PLATEAU_VTT.gridState[key] = {}; window.PLATEAU_VTT.gridState[key].isDeleted = true; });
    window.PLATEAU_VTT.renderMap();
};

window.appliquerMurs = function(tuilesList) {
    if (!window.PLATEAU_VTT) return;
    for (const key in window.PLATEAU_VTT.gridState) window.PLATEAU_VTT.gridState[key].isBlocked = false;
    if (Array.isArray(tuilesList)) tuilesList.forEach(key => { if (!window.PLATEAU_VTT.gridState[key]) window.PLATEAU_VTT.gridState[key] = {}; window.PLATEAU_VTT.gridState[key].isBlocked = true; });
    window.PLATEAU_VTT.renderMap();
};

window.appliquerTerrainDifficile = function(tuilesList) {
    if (!window.PLATEAU_VTT) return;
    for (const key in window.PLATEAU_VTT.gridState) window.PLATEAU_VTT.gridState[key].isDifficult = false;
    if (Array.isArray(tuilesList)) tuilesList.forEach(key => { if (!window.PLATEAU_VTT.gridState[key]) window.PLATEAU_VTT.gridState[key] = {}; window.PLATEAU_VTT.gridState[key].isDifficult = true; });
    window.PLATEAU_VTT.renderMap();
};

window.appliquerSpawnEnnemis = function(tuilesList) {
    if (!window.PLATEAU_VTT) return;
    for (const key in window.PLATEAU_VTT.gridState) window.PLATEAU_VTT.gridState[key].isSpawnEnnemi = false;
    if (Array.isArray(tuilesList)) tuilesList.forEach(key => { if (!window.PLATEAU_VTT.gridState[key]) window.PLATEAU_VTT.gridState[key] = {}; window.PLATEAU_VTT.gridState[key].isSpawnEnnemi = true; });
    window.PLATEAU_VTT.renderMap();
};

// =========================================================================
//  RENDU DES ZONES PERSISTANTES (Persistance de terrain)
//  Un calque SVG dédié, glissé DANS #transform-plateau (donc il suit le zoom et le pan comme
//  le reste du plateau) et posé sous les pions (z-index 3 contre 10). Tout est vu du dessus :
//  pas de flammes "de profil", mais un lit de braises, du givre qui s'étale, des arcs qui
//  claquent au sol et une nappe de gaz qui dérive.
// =========================================================================
function injecterStyleZonesPersistantes() {
    if (document.getElementById("style-zones-persistantes")) return;
    const style = document.createElement("style");
    style.id = "style-zones-persistantes";
    style.textContent = `
        #svg-zones-persistantes .zp-anim { transform-box: fill-box; transform-origin: center; }
        @keyframes zpBraise {
            0%, 100% { transform: scale(0.88); opacity: 0.55; }
            50%      { transform: scale(1.18); opacity: 0.95; }
        }
        @keyframes zpLangue {
            0%, 100% { transform: scaleY(0.75) scaleX(1.05); opacity: 0.65; }
            35%      { transform: scaleY(1.35) scaleX(0.85); opacity: 1; }
            70%      { transform: scaleY(0.95) scaleX(1.1);  opacity: 0.8; }
        }
        @keyframes zpEtincelle {
            0%   { transform: translateX(0) scale(1);   opacity: 0; }
            20%  { opacity: 0.95; }
            100% { transform: translateX(14px) scale(0.2); opacity: 0; }
        }
        @keyframes zpGivre {
            0%, 100% { transform: scale(0.94); opacity: 0.5; }
            50%      { transform: scale(1.06); opacity: 0.95; }
        }
        @keyframes zpGivreTour { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes zpArc {
            0%, 34%, 46%, 80%, 100% { opacity: 0; }
            36%  { opacity: 1; }
            38%  { opacity: 0.2; }
            40%  { opacity: 0.95; }
            44%  { opacity: 0; }
            84%  { opacity: 1; }
            86%  { opacity: 0.15; }
            88%  { opacity: 1; }
            94%  { opacity: 0; }
        }
        @keyframes zpNappe {
            0%, 100% { transform: translate(0px, 0px) scale(1);      opacity: 0.30; }
            50%      { transform: translate(7px, -6px) scale(1.18);  opacity: 0.55; }
        }
        @keyframes zpBulle {
            0%   { transform: scale(0.3); opacity: 0; }
            30%  { opacity: 0.8; }
            100% { transform: scale(1.4); opacity: 0; }
        }
        @keyframes zpSocle { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.72; } }
    `;
    document.head.appendChild(style);
}

// Aléatoire déterministe : le décor d'une case reste identique d'un rendu à l'autre (sinon il
// "sauterait" à chaque zoom, chaque déplacement de pion ou chaque snapshot Firestore).
function graineZone(q, r, k) {
    const x = Math.sin(q * 127.1 + r * 311.7 + k * 74.7) * 43758.5453;
    return x - Math.floor(x);
}

function pointsHexZone(cx, cy, rayon) {
    let s = "";
    for (let i = 0; i < 6; i++) {
        const a = Math.PI / 180 * (60 * i);
        s += `${(cx + rayon * Math.cos(a)).toFixed(1)},${(cy + rayon * Math.sin(a)).toFixed(1)} `;
    }
    return s.trim();
}

// Tout est dessiné en coordonnées LOCALES (case centrée sur 0,0) dans un groupe translaté puis
// découpé à l'hexagone : rien ne bave sur les cases voisines, et le contour reste lisible pour
// que les joueurs voient exactement où le terrain est piégé.
// `leger` : mode allégé automatique sur les très grandes emprises (moins d'éléments, pas de
// flou) — un iPad ne doit pas ramer parce qu'un joueur a posé une AoE de 19 cases en feu.
// `px` : le centre de la case (par défaut, celui du plateau de combat) ; `sfx` :
// le suffixe des identifiants de <defs> (le Studio d'animation dessine les
// mêmes cases dans son propre SVG, avec ses propres défs).
function dessinerHexZonePersistante(type, hex, R, leger, px, sfx = "") {
    px = px || window.PLATEAU_VTT.hexToPixel(hex.q, hex.r);
    const rnd = (k) => graineZone(hex.q, hex.r, k);
    const flouDoux = leger ? "" : ` filter="url(#zp-flou-doux${sfx})"`;
    const flouFort = leger ? "" : ` filter="url(#zp-flou-fort${sfx})"`;
    const halo = leger ? "" : ` filter="url(#zp-glow${sfx})"`;

    let deco = "";
    let contour = "#ff4c4c";

    if (type === "feu") {
        contour = "#ff8a2e";
        deco += `<polygon points="${pointsHexZone(0, 0, R)}" fill="url(#zp-grad-feu${sfx})" class="zp-anim" style="animation: zpSocle 2.4s ease-in-out infinite; animation-delay:-${(rnd(1) * 2).toFixed(2)}s"/>`;
        // Cœur incandescent : c'est lui qui donne la chaleur, les langues ne font que danser autour.
        deco += `<ellipse rx="${(R * 0.42).toFixed(1)}" ry="${(R * 0.34).toFixed(1)}" fill="url(#zp-grad-coeur${sfx})"${flouDoux} class="zp-anim"
            style="animation: zpBraise 2.1s ease-in-out infinite"/>`;

        // Lit de braises : de larges taches chaudes qui respirent, vues du dessus.
        const nbBraises = leger ? 2 : 3;
        for (let k = 0; k < nbBraises; k++) {
            const ang = (k * (360 / nbBraises) + rnd(k + 2) * 40) * Math.PI / 180;
            const d = R * (0.08 + rnd(k + 8) * 0.30);
            const rx = R * (0.30 + rnd(k + 14) * 0.14);
            deco += `<g transform="translate(${(Math.cos(ang) * d).toFixed(1)},${(Math.sin(ang) * d).toFixed(1)})">
                <ellipse rx="${rx.toFixed(1)}" ry="${(rx * 0.80).toFixed(1)}" fill="url(#zp-grad-braise${sfx})"${flouDoux} class="zp-anim"
                    style="animation: zpBraise ${(1.3 + rnd(k + 20) * 1.1).toFixed(2)}s ease-in-out infinite; animation-delay:-${(rnd(k + 26) * 2).toFixed(2)}s"/></g>`;
        }

        // Langues de feu : de petites pointes claires qui lèchent vers l'extérieur.
        const nbLangues = leger ? 2 : 4;
        for (let k = 0; k < nbLangues; k++) {
            // Angles franchement dispersés : réparties trop régulièrement, les langues dessinent
            // une fleur au lieu d'un feu.
            const ang = k * (360 / nbLangues) + rnd(k + 32) * 90 - 25;
            const d = R * (0.10 + rnd(k + 38) * 0.34);
            const t = R * (0.075 + rnd(k + 44) * 0.055);
            const rad = ang * Math.PI / 180;
            deco += `<g transform="translate(${(Math.cos(rad) * d).toFixed(1)},${(Math.sin(rad) * d).toFixed(1)}) rotate(${(ang + 90).toFixed(0)})">
                <path d="M 0,${t.toFixed(1)} C ${(-t * 0.80).toFixed(1)},${(t * 0.15).toFixed(1)} ${(-t * 0.40).toFixed(1)},${(-t * 1.50).toFixed(1)} 0,${(-t * 2.60).toFixed(1)} C ${(t * 0.40).toFixed(1)},${(-t * 1.50).toFixed(1)} ${(t * 0.80).toFixed(1)},${(t * 0.15).toFixed(1)} 0,${t.toFixed(1)} Z"
                    fill="url(#zp-grad-langue${sfx})"${halo} class="zp-anim"
                    style="animation: zpLangue ${(0.7 + rnd(k + 50) * 0.5).toFixed(2)}s ease-in-out infinite; animation-delay:-${(rnd(k + 56) * 1.4).toFixed(2)}s"/></g>`;
        }

        // Escarbilles qui filent vers l'extérieur.
        if (!leger) {
            for (let k = 0; k < 3; k++) {
                const ang = rnd(k + 62) * 360;
                deco += `<g transform="rotate(${ang.toFixed(0)})">
                    <circle r="${(R * 0.05).toFixed(1)}" fill="#ffe6ac"${halo} class="zp-anim"
                        style="animation: zpEtincelle ${(1.6 + rnd(k + 68) * 1.2).toFixed(2)}s linear infinite; animation-delay:-${(rnd(k + 74) * 2.4).toFixed(2)}s"/></g>`;
            }
        }

    } else if (type === "glace") {
        contour = "#d6f4ff";
        deco += `<polygon points="${pointsHexZone(0, 0, R)}" fill="url(#zp-grad-glace${sfx})"/>`;
        deco += `<polygon points="${pointsHexZone(0, 0, R * 0.68)}" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="1.6" stroke-dasharray="5 9" class="zp-anim"
            style="animation: zpGivreTour 26s linear infinite"/>`;

        const nbCristaux = leger ? 3 : 5;
        for (let k = 0; k < nbCristaux; k++) {
            const ang = k * (360 / nbCristaux) + rnd(k + 3) * 35;
            const d = R * (0.12 + rnd(k + 9) * 0.40);
            const L = R * (0.17 + rnd(k + 15) * 0.13);
            const rad = ang * Math.PI / 180;
            deco += `<g transform="translate(${(Math.cos(rad) * d).toFixed(1)},${(Math.sin(rad) * d).toFixed(1)}) rotate(${(rnd(k + 21) * 360).toFixed(0)})">
                <polygon points="0,${(-L).toFixed(1)} ${(L * 0.30).toFixed(1)},0 0,${L.toFixed(1)} ${(-L * 0.30).toFixed(1)},0"
                    fill="url(#zp-grad-cristal${sfx})" stroke="rgba(255,255,255,0.9)" stroke-width="0.8" class="zp-anim"
                    style="animation: zpGivre ${(2.6 + rnd(k + 27) * 2).toFixed(2)}s ease-in-out infinite; animation-delay:-${(rnd(k + 33) * 3).toFixed(2)}s"/></g>`;
        }

    } else if (type === "electrique") {
        contour = "#9fdcff";
        deco += `<polygon points="${pointsHexZone(0, 0, R)}" fill="url(#zp-grad-elec${sfx})" class="zp-anim" style="animation: zpSocle 3s ease-in-out infinite"/>`;

        // Un arc se construit d'un bord à l'autre, en zigzag.
        const arc = (k, largeur) => {
            const angDep = rnd(k + 4) * 360;
            const angArr = angDep + 120 + rnd(k + 10) * 120;
            const radD = angDep * Math.PI / 180, radA = angArr * Math.PI / 180;
            const x1 = Math.cos(radD) * R * 0.85, y1 = Math.sin(radD) * R * 0.85;
            const x2 = Math.cos(radA) * R * 0.85, y2 = Math.sin(radA) * R * 0.85;
            let d = `M ${x1.toFixed(1)},${y1.toFixed(1)}`;
            const seg = 4;
            for (let s = 1; s <= seg; s++) {
                const t = s / seg;
                const bx = x1 + (x2 - x1) * t;
                const by = y1 + (y2 - y1) * t;
                const ecart = s === seg ? 0 : (rnd(k * 10 + s + 16) - 0.5) * R * 0.5;
                const nx = -(y2 - y1), ny = (x2 - x1);
                const norme = Math.hypot(nx, ny) || 1;
                d += ` L ${(bx + nx / norme * ecart).toFixed(1)},${(by + ny / norme * ecart).toFixed(1)}`;
            }
            return { d: d, largeur: largeur };
        };

        // Deux arcs de fond toujours visibles : la case reste "sous tension" même entre deux
        // décharges, sinon elle a l'air éteinte les trois quarts du temps.
        for (let k = 0; k < 2; k++) {
            const a = arc(k + 90, R * 0.035);
            deco += `<path d="${a.d}" fill="none" stroke="#7fc9ff" stroke-width="${a.largeur.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.30"/>`;
        }
        // Puis les décharges franches qui claquent chacune sur son tempo.
        const nbArcs = leger ? 2 : 3;
        for (let k = 0; k < nbArcs; k++) {
            const a = arc(k, R * 0.055);
            deco += `<path d="${a.d}" fill="none" stroke="#eaf7ff" stroke-width="${a.largeur.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${halo}
                style="animation: zpArc ${(1.8 + rnd(k + 40) * 1.6).toFixed(2)}s linear infinite; animation-delay:-${(rnd(k + 46) * 3).toFixed(2)}s"/>`;
        }
        // Étincelles au sol entre deux décharges.
        const nbEclats = leger ? 2 : 4;
        for (let k = 0; k < nbEclats; k++) {
            const ang = rnd(k + 52) * 360 * Math.PI / 180;
            const d = R * (0.15 + rnd(k + 58) * 0.55);
            deco += `<circle cx="${(Math.cos(ang) * d).toFixed(1)}" cy="${(Math.sin(ang) * d).toFixed(1)}" r="${(R * 0.05).toFixed(1)}"
                fill="#ffffff"${halo}
                style="animation: zpArc ${(1.4 + rnd(k + 64) * 1.6).toFixed(2)}s linear infinite; animation-delay:-${(rnd(k + 70) * 2).toFixed(2)}s"/>`;
        }

    } else if (type === "poison") {
        contour = "#8fdc4c";
        deco += `<polygon points="${pointsHexZone(0, 0, R)}" fill="url(#zp-grad-poison${sfx})" class="zp-anim" style="animation: zpSocle 4s ease-in-out infinite"/>`;

        const nbBouillons = leger ? 2 : 4;
        for (let k = 0; k < nbBouillons; k++) {
            const ang = (k * (360 / nbBouillons) + rnd(k + 5) * 45) * Math.PI / 180;
            const d = R * (0.06 + rnd(k + 11) * 0.34);
            const rr = R * (0.28 + rnd(k + 17) * 0.16);
            deco += `<g transform="translate(${(Math.cos(ang) * d).toFixed(1)},${(Math.sin(ang) * d).toFixed(1)})">
                <circle r="${rr.toFixed(1)}" fill="url(#zp-grad-vapeur${sfx})"${flouFort} class="zp-anim"
                    style="animation: zpNappe ${(4.5 + rnd(k + 23) * 3).toFixed(2)}s ease-in-out infinite; animation-delay:-${(rnd(k + 29) * 5).toFixed(2)}s"/></g>`;
        }
        const nbBulles = leger ? 1 : 3;
        for (let k = 0; k < nbBulles; k++) {
            const ang = rnd(k + 35) * 360 * Math.PI / 180;
            const d = R * (0.12 + rnd(k + 41) * 0.48);
            deco += `<g transform="translate(${(Math.cos(ang) * d).toFixed(1)},${(Math.sin(ang) * d).toFixed(1)})">
                <circle r="${(R * 0.11).toFixed(1)}" fill="none" stroke="#c9f79e" stroke-width="1.5" class="zp-anim"
                    style="animation: zpBulle ${(2.4 + rnd(k + 47) * 1.8).toFixed(2)}s ease-out infinite; animation-delay:-${(rnd(k + 53) * 3).toFixed(2)}s"/></g>`;
        }

    } else if (type === "soin") {
        // Une zone bienfaisante : verte, jamais rouge — un remous de vie qui pulse doucement,
        // avec quelques étincelles qui montent et s'effacent, comme une bénédiction posée au sol.
        contour = "#4caf50";
        deco += `<polygon points="${pointsHexZone(0, 0, R)}" fill="url(#zp-grad-soin${sfx})" class="zp-anim" style="animation: zpSocle 3.4s ease-in-out infinite"/>`;
        deco += `<ellipse rx="${(R * 0.40).toFixed(1)}" ry="${(R * 0.32).toFixed(1)}" fill="url(#zp-grad-soin-coeur${sfx})"${flouDoux} class="zp-anim"
            style="animation: zpBraise 2.6s ease-in-out infinite"/>`;

        const nbEtincelles = leger ? 2 : 4;
        for (let k = 0; k < nbEtincelles; k++) {
            const ang = (k * (360 / nbEtincelles) + rnd(k + 5) * 45) * Math.PI / 180;
            const d = R * (0.10 + rnd(k + 11) * 0.42);
            deco += `<g transform="translate(${(Math.cos(ang) * d).toFixed(1)},${(Math.sin(ang) * d).toFixed(1)})">
                <circle r="${(R * 0.09).toFixed(1)}" fill="url(#zp-grad-etincelle-soin${sfx})"${halo} class="zp-anim"
                    style="animation: zpBulle ${(2.2 + rnd(k + 17) * 1.8).toFixed(2)}s ease-out infinite; animation-delay:-${(rnd(k + 23) * 3).toFixed(2)}s"/></g>`;
        }
    } else if (type === "totem" || type === "totem-lien") {
        // (v368) LES TOTEMS DU CHAMAN : leur zone, teintée de leur caractéristique ;
        // le faisceau qui relie deux totems, d'un vert chamanique qui pulse.
        const teinte = type === "totem-lien" ? "#5dff8a" : ({ cha: "#b07ae8", sag: "#5fd36f", int: "#5f9df0" }[hex.carac] || "#5fd36f");
        contour = teinte;
        deco += `<polygon points="${pointsHexZone(0, 0, R)}" fill="${teinte}" opacity="${type === "totem-lien" ? 0.28 : 0.18}" class="zp-anim" style="animation: zpSocle 2.2s ease-in-out infinite"/>`;
    } else {
        deco += `<polygon points="${pointsHexZone(0, 0, R)}" fill="rgba(255,76,76,0.22)" class="zp-anim" style="animation: zpSocle 2.6s ease-in-out infinite"/>`;
    }

    // LE FEU N'A PLUS DE CADRE (Nico : « enlève juste le cadre orange autour
    // du bord de l'hexagone, pour voir ») : ses flammes suffisent à dire où
    // brûle le sol. Les autres nappes gardent leur liseré.
    const lisere = contour && type !== "feu"
        ? `<polygon points="${pointsHexZone(0, 0, R * 0.985)}" fill="none" stroke="${contour}" stroke-width="2.2" opacity="0.8"/>` : "";
    return `<g transform="translate(${px.x.toFixed(1)},${px.y.toFixed(1)})">
        <g clip-path="url(#zp-clip-hex${sfx})">${deco}</g>
        ${lisere}
    </g>`;
}

// Les <defs> des nappes (découpe hexagonale, flous, dégradés), pour des cases
// de rayon R ; `sfx` suffixe les identifiants (voir dessinerHexZonePersistante).
function defsZonesPersistantes(R, sfx = "") {
    return `<defs>
        <clipPath id="zp-clip-hex${sfx}"><polygon points="${pointsHexZone(0, 0, R)}"/></clipPath>
        <filter id="zp-glow${sfx}" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="${(R * 0.11).toFixed(2)}" result="flou"/>
            <feMerge><feMergeNode in="flou"/><feMergeNode in="flou"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <filter id="zp-flou-doux${sfx}" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="${(R * 0.10).toFixed(2)}"/>
        </filter>
        <filter id="zp-flou-fort${sfx}" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="${(R * 0.20).toFixed(2)}"/>
        </filter>
        <radialGradient id="zp-grad-feu${sfx}">
            <stop offset="0%"   stop-color="#ffa53c" stop-opacity="0.62"/>
            <stop offset="55%"  stop-color="#d63a08" stop-opacity="0.50"/>
            <stop offset="100%" stop-color="#4d1000" stop-opacity="0.40"/>
        </radialGradient>
        <radialGradient id="zp-grad-coeur${sfx}">
            <stop offset="0%"   stop-color="#fff6d2" stop-opacity="0.90"/>
            <stop offset="45%"  stop-color="#ffab3a" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#ff6a12" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="zp-grad-braise${sfx}">
            <stop offset="0%"   stop-color="#fff2b0" stop-opacity="0.95"/>
            <stop offset="45%"  stop-color="#ff9d2e" stop-opacity="0.75"/>
            <stop offset="100%" stop-color="#e03a05" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="zp-grad-langue${sfx}" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%"   stop-color="#ff7a1e" stop-opacity="0.90"/>
            <stop offset="50%"  stop-color="#ffcf5c" stop-opacity="0.98"/>
            <stop offset="100%" stop-color="#fffbe6" stop-opacity="1"/>
        </linearGradient>
        <radialGradient id="zp-grad-glace${sfx}">
            <stop offset="0%"   stop-color="#eafaff" stop-opacity="0.45"/>
            <stop offset="70%"  stop-color="#8fd8f7" stop-opacity="0.38"/>
            <stop offset="100%" stop-color="#4aa6cf" stop-opacity="0.32"/>
        </radialGradient>
        <linearGradient id="zp-grad-cristal${sfx}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%"   stop-color="#ffffff" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="#8fd8f7" stop-opacity="0.55"/>
        </linearGradient>
        <radialGradient id="zp-grad-elec${sfx}">
            <stop offset="0%"   stop-color="#9fd8ff" stop-opacity="0.30"/>
            <stop offset="100%" stop-color="#1b4c7a" stop-opacity="0.22"/>
        </radialGradient>
        <radialGradient id="zp-grad-poison${sfx}">
            <stop offset="0%"   stop-color="#a8ef6c" stop-opacity="0.38"/>
            <stop offset="100%" stop-color="#2f6b1f" stop-opacity="0.34"/>
        </radialGradient>
        <radialGradient id="zp-grad-vapeur${sfx}">
            <stop offset="0%"   stop-color="#e2ffb8" stop-opacity="0.92"/>
            <stop offset="55%"  stop-color="#9ae04f" stop-opacity="0.50"/>
            <stop offset="100%" stop-color="#4d9b32" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="zp-grad-soin${sfx}">
            <stop offset="0%"   stop-color="#c8f7a8" stop-opacity="0.55"/>
            <stop offset="55%"  stop-color="#6fce4c" stop-opacity="0.42"/>
            <stop offset="100%" stop-color="#2e7d32" stop-opacity="0.32"/>
        </radialGradient>
        <radialGradient id="zp-grad-soin-coeur${sfx}">
            <stop offset="0%"   stop-color="#ffffe6" stop-opacity="0.92"/>
            <stop offset="45%"  stop-color="#baf78c" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#6fce4c" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="zp-grad-etincelle-soin${sfx}">
            <stop offset="0%"   stop-color="#ffffff" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="#9df57a" stop-opacity="0"/>
        </radialGradient>
    </defs>`;
}

// LES ZONES PROCÉDURALES, EN JEU (v246). Nico, devant le Studio : « Parfait,
// tu peux intégrer les zones de glace / feu / poison et électrique, j'adore. »
// Toutes les cases d'un élément forment UNE plaque (zones_procedurales.js), sans
// contour, sous les pions : du givre et sa brume, un brasier et sa fumée, des
// flaques et leur miasme, un sol ionisé et ses arcs, soufflés par le vent. Une
// zone qui se pose gagne le terrain depuis son centre ; une case qui s'en va
// quitte la plaque ; un élément qui disparaît du plateau s'efface en fondu.
// Une page ouverte en plein combat, ou un plateau reconstruit, les pose d'un coup.
// Puis (v249) : « Vas-y, intègre-les » — les chausse-trappes des zones qui ne
// font que des dégâts (« neutre »), validées au Studio, sont une plaque aussi.
const ETAT_ZONES_PROCEDURALES = { couches: {}, cle: null, vu: false };
// Pour les bancs : les plaques du plateau, par élément.
window.couchesZonesDuCombat = () => ({ ...ETAT_ZONES_PROCEDURALES.couches });
function typesZonesProcedurales() {
    return (typeof window.creerCoucheProcedurale === "function" && Array.isArray(window.TYPES_ZONES_PROCEDURALES))
        ? window.TYPES_ZONES_PROCEDURALES : [];
}
function appliquerZonesProcedurales(conteneur, svg, zones) {
    const plateau = window.PLATEAU_VTT;
    const etat = ETAT_ZONES_PROCEDURALES;
    const cle = [plateau.hexSize, plateau.largeurLogique, plateau.hauteurLogique].join("|");
    let calque = document.getElementById("zones-procedurales");
    if (!calque) {
        calque = document.createElement("div");
        calque.id = "zones-procedurales";
        calque.style.cssText = "position:absolute; top:0; left:0; width:0; height:0; overflow:visible; z-index:3; pointer-events:none;";
        conteneur.insertBefore(calque, svg);
    }
    // Un plateau reconstruit (les plaques sont parties avec lui) ou redimensionné : on repart de zéro.
    const perimees = Object.values(etat.couches).some(c => c.el.parentNode !== calque);
    if (etat.cle !== cle || perimees) {
        Object.values(etat.couches).forEach(c => c.detruire());
        etat.couches = {};
        etat.vu = false;
        etat.cle = cle;
    }
    const dAbord = !etat.vu;
    etat.vu = true;
    const cleCase = (h) => h.q + "," + h.r;
    typesZonesProcedurales().forEach(type => {
        const siennes = zones.filter(z => z.type === type);
        const voulues = new Map();
        siennes.forEach(z => (z.hexes || []).forEach(h => voulues.set(cleCase(h), { q: h.q, r: h.r })));
        let couche = etat.couches[type];
        if (!voulues.size) {
            if (couche) {
                delete etat.couches[type];
                couche.vider(600).then(() => couche.detruire());
            }
            return;
        }
        if (!couche) {
            couche = window.creerCoucheProcedurale(calque, { type, R: plateau.hexSize, pixel: (q, r) => plateau.hexToPixel(q, r), graine: 7 });
            if (!couche) return;
            etat.couches[type] = couche;
            if (dAbord) { couche.poser([...voulues.values()]); return; }
        }
        const deja = new Set(couche.cases().map(cleCase));
        const parties = couche.cases().filter(h => !voulues.has(cleCase(h)));
        if (parties.length) couche.retirer(parties);
        // Chaque zone neuve avance depuis sa case la plus centrale.
        siennes.forEach(z => {
            const neuves = (z.hexes || []).filter(h => !deja.has(cleCase(h)));
            if (!neuves.length) return;
            neuves.forEach(h => deja.add(cleCase(h)));
            const px = neuves.map(h => plateau.hexToPixel(h.q, h.r));
            const mx = px.reduce((a, p) => a + p.x, 0) / px.length, my = px.reduce((a, p) => a + p.y, 0) / px.length;
            let centre = 0;
            px.forEach((p, i) => { if (Math.hypot(p.x - mx, p.y - my) < Math.hypot(px[centre].x - mx, px[centre].y - my)) centre = i; });
            couche.ajouter(neuves.map(h => ({ q: h.q, r: h.r })), { depuis: neuves[centre], duree: 1400 });
        });
    });
}

window.appliquerZonesPersistantes = function() {
    const conteneur = document.getElementById("transform-plateau");
    if (!conteneur || !window.PLATEAU_VTT) return;

    // UNE ZONE N'APPARAÎT PAS AVANT LE TOUR QUI LA POSE. Elle est écrite en base
    // dès que la carte se résout chez son auteur ; les autres écrans, eux, n'ont
    // pas encore rejoué ce tour-là. Sans cette retenue, la nappe de feu se
    // dessinait sur le plateau plusieurs secondes avant l'animation qui la crée.
    // La relecture rappelle cette fonction quand elle a fini (sequence_tour.js).
    if ((typeof window.evenementsEnAttente === "function" && window.evenementsEnAttente() > 0)
        || window.EVENEMENT_ATTENDU) return;

    let svg = document.getElementById("svg-zones-persistantes");
    if (!svg) {
        svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.id = "svg-zones-persistantes";
        svg.style.position = "absolute";
        svg.style.top = "0";
        svg.style.left = "0";
        svg.style.width = "100%";
        svg.style.height = "100%";
        svg.style.zIndex = "3"; // Sous les pions (10), au-dessus du fond de carte
        svg.style.pointerEvents = "none";
        svg.style.overflow = "visible";
        conteneur.appendChild(svg);
    }

    injecterStyleZonesPersistantes();

    // La glace, le feu, le poison et la foudre : des plaques procédurales (v246).
    const toutes = Object.values(window.ZONES_PERSISTANTES || {});
    const procedurales = typesZonesProcedurales();
    appliquerZonesProcedurales(conteneur, svg, toutes.filter(z => procedurales.includes(z.type)));

    // Le reste (le soin…) garde sa nappe SVG.
    const zones = toutes.filter(z => !procedurales.includes(z.type));
    if (zones.length === 0) {
        svg.innerHTML = "";
        return;
    }

    const R = window.PLATEAU_VTT.hexSize;

    const defs = defsZonesPersistantes(R);

    let totalHexes = 0;
    zones.forEach(z => { totalHexes += (z.hexes || []).length; });
    const leger = totalHexes > 12;

    let corps = "";
    zones.forEach(zone => {
        (zone.hexes || []).forEach(hex => {
            corps += dessinerHexZonePersistante(zone.type || "neutre", zone.carac ? { ...hex, carac: zone.carac } : hex, R, leger);
        });
    });
    // (v368) LE FAISCEAU VERT entre deux totems reliés : un trait lumineux de l'un à l'autre.
    zones.filter(z => z.type === "totem-lien" && z.lien).forEach(z => {
        const a = window.PLATEAU_VTT.hexToPixel(z.lien.a.q, z.lien.a.r), b = window.PLATEAU_VTT.hexToPixel(z.lien.b.q, z.lien.b.r);
        corps += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#7dffa0" stroke-width="${(R * 0.22).toFixed(1)}" stroke-linecap="round" opacity="0.35"/>`
               + `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#e8ffe8" stroke-width="${(R * 0.06).toFixed(1)}" stroke-linecap="round" class="faisceau-totem"/>`;
    });

    // On passe par DOMParser plutôt que par innerHTML : l'affectation de balisage SVG via
    // innerHTML est capricieuse selon les moteurs, et le jeu tourne sur iPad (WebKit).
    svg.innerHTML = "";
    try {
        const docSvg = new DOMParser().parseFromString(
            `<svg xmlns="http://www.w3.org/2000/svg">${defs}${corps}</svg>`, "image/svg+xml"
        );
        if (docSvg.querySelector("parsererror")) throw new Error("SVG des zones illisible");
        Array.from(docSvg.documentElement.childNodes).forEach(n => svg.appendChild(document.importNode(n, true)));
    } catch (e) {
        console.error("Erreur rendu zones persistantes :", e);
    }
};

// LE MÊME DESSIN, POUR LE STUDIO D'ANIMATION (studio_animation.js) : il pose
// les nappes du jeu sur sa propre carte, sans toucher au plateau de combat.
window.RENDU_ZONES_PERSISTANTES = {
    defs: defsZonesPersistantes,
    hexagone: dessinerHexZonePersistante,
    style: injecterStyleZonesPersistantes
};


// =========================================================================
//  GESTION DU TOUR PAR TOUR ET PISTE D'INITIATIVE
// =========================================================================

// 1. Le Joueur choisit sa carte
// =========================================================================
//  À QUI EST CETTE CARTE ?
// =========================================================================
//  ENCORE LE PANNEAU GAUCHE PRIS POUR L'AUTORITÉ. Deux endroits décidaient du
//  sort d'une carte d'après le combattant AFFICHÉ : competences.js refusait de
//  la retenir si le panneau montrait une créature, et jouerCarteCombat
//  l'inscrivait au nom de ce combattant-là.
//
//  Or le panneau était une visionneuse, et l'IA comme le joueur pouvaient y
//  installer une créature — COMBAT_PERSOS_JOUEUR devenait alors [elle]. Le deck
//  affiché, lui, mettait un instant à suivre : le joueur voyait donc SA carte,
//  la cliquait, et « Choisir » restait mort, sans un mot. À la table, ça s'est
//  traduit par trois minutes d'attente, jusqu'à ce que l'IA renonce à attendre
//  les joueurs et engage les créatures toute seule.
//
//  Le panneau a disparu depuis, et l'échange avec lui. Cette fonction n'a donc
//  plus de piège à déjouer — mais elle reste la bonne réponse à la question,
//  qui ne dépend d'aucun affichage.
//
//  La carte, elle, sait à qui elle appartient : le cache global range les
//  techniques par combattant. On le lui demande.
window.proprietaireDeLaCarte = function(idCarte) {
    if (!idCarte) return null;
    const cache = window.CACHE_COMPETENCES_GLOBAL || {};
    return Object.keys(cache).find(id => cache[id] && cache[id][idCarte]) || null;
};

// Les héros de CE poste — ceux que je commande. Une seule liste désormais : la
// mise de côté qu'imposait le panneau latéral n'a plus lieu d'être.
// À TERRE, selon la fiche projetée OU selon l'état qui ouvre la manche (voir
// tombesSelonLeCerveau) : l'un ou l'autre suffit.
window.herosATerre = function(id) {
    if (!id) return false;
    if (typeof window.estCombattantMort === "function" && window.estCombattantMort(id)) return true;
    return typeof window.tombesSelonLeCerveau === "function" && window.tombesSelonLeCerveau(window.PARTIE_DATA || {}).includes(id);
};

window.mesHerosDeCombat = function() {
    return window.COMBAT_PERSOS_JOUEUR || [];
};

// LE HÉROS POUR QUI CETTE CARTE SE JOUE.
//
// Elle avait un repli qui n'a survécu que parce que le panneau existait : faute
// de propriétaire des miens, elle rendait LE COMBATTANT AFFICHÉ. Quand la
// visionneuse montrait la créature dont on venait d'ouvrir la technique, ce
// repli tombait juste par accident — il rendait la créature, et « Choisir »
// restait éteint comme il le devait. Le panneau parti, le repli rendait mon
// propre héros pour la carte d'un gnoll : sa technique devenait choisissable.
//
// L'ordre des réponses est donc explicite :
//   · le propriétaire de la carte s'il est des miens — c'est le cas courant ;
//   · sinon, le propriétaire quand même, fût-il une créature : c'est LUI que le
//     reste du moteur doit voir pour refuser le choix ;
//   · et seulement si la carte n'a aucun propriétaire connu — un cache pas
//     encore rempli — mon héros courant, pour ne jamais bloquer le joueur.
window.herosPourCarte = function(idCarte) {
    const proprietaire = window.proprietaireDeLaCarte(idCarte);
    if (proprietaire) {
        const mien = window.mesHerosDeCombat().find(h => h && h.idPersonnage === proprietaire);
        if (mien) return mien;
        const autre = (window.PERSOS_PARTIE || []).find(p => p && p.idPersonnage === proprietaire);
        if (autre) return autre;
    }
    return (window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO] || null;
};

window.jouerCarteCombat = async function(idCarte) {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    // UN CLIC QUI NE FAIT RIEN, ET RIEN QUI LE DISE. Cette fonction avait quatre
    // sorties muettes : le joueur choisissait sa carte, l'écran ne bougeait pas,
    // et aucune trace ne disait pourquoi. « Sur l'iPad ça ne voulait pas prendre
    // la carte sélectionnée » a coûté une soirée à cause de ça. Chaque refus se
    // nomme maintenant.
    const refuser = (raison, detail) => {
        if (typeof window.tracerCombat === "function") {
            window.tracerCombat("🚫", `carte ${idCarte} refusée : ${raison}`, detail || "");
        }
    };

    if (!window.ID_PARTIE_COURANTE) return refuser("aucune partie en cours");

    const phase = (window.PARTIE_DATA || {}).Phase_Combat || "Preparation";
    if (phase !== "Preparation") return refuser("on n'est pas en préparation", `(phase ${phase})`);

    // LE HÉROS À QUI CETTE CARTE APPARTIENT, demandé à la carte elle-même et
    // non à ce qui est affiché (voir herosPourCarte).
    // Le `typeof` n'est pas de la superstition : cette fonction a une longue
    // histoire de sorties muettes, et une exception y serait pire encore —
    // elle laisserait le deck grisé et le joueur devant un plateau figé.
    const persoActuel = typeof window.herosPourCarte === "function"
        ? window.herosPourCarte(idCarte)
        : (window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO];
    if (!persoActuel) return refuser("aucun héros à qui attribuer cette carte",
                                     `(index ${window.COMBAT_INDEX_PERSO})`);
    if (persoActuel.estMonstre) return refuser("cette carte est celle d'une créature",
                                               persoActuel.idPersonnage);
    // Un héros à terre n'a plus de carte à jouer (Nico, v251 : « il a disparu
    // de la piste d'init mais je peux encore lui sélectionner les compétences »).
    if (typeof window.herosATerre === "function" && window.herosATerre(persoActuel.idPersonnage)) {
        return refuser("ce héros est à terre", persoActuel.idPersonnage);
    }

    const dataCarte = window.COMPETENCES_CACHE[idCarte]
        || (typeof window.carteTechniqueClasse === "function" ? window.carteTechniqueClasse(idCarte) : null);
    if (!dataCarte) return refuser("technique absente du cache", `(${persoActuel.idPersonnage})`);

    // Une technique de classe ne sert qu'une fois par combat.
    if (dataCarte.techniqueClasse && window.techniqueClasseUtilisee(persoActuel, idCarte)) {
        const totemsAuMax = !!((window.TECHNIQUES_CLASSE || {})[idCarte] || {}).reutilisable;   // (v511)
        refuser(totemsAuMax ? "tous ses totems sont déjà sur le terrain" : "technique de classe déjà utilisée dans ce combat");
        alert(totemsAuMax ? `${dataCarte.Nom} : tous ses totems sont déjà sur le terrain. Il pourra en renvoyer un quand l'un d'eux sera détruit.` : `${dataCarte.Nom} a déjà servi dans ce combat.`);
        return;
    }

    // LE RETOUR ARRIÈRE (Oracle) ne s'inscrit pas seul : il attend la
    // compétence qui suivra le repos. Le rechoisir l'annule.
    const avecRetourArriere = typeof window.retourArriereEnAttente === "function"
        && window.retourArriereEnAttente(persoActuel);
    if (idCarte === "CLASSE_RETOUR_ARRIERE") {
        window.RETOUR_ARRIERE_EN_ATTENTE = avecRetourArriere ? null : persoActuel.idPersonnage;
        refuser(avecRetourArriere ? "Retour arrière annulé" : "Retour arrière : en attente de sa compétence");
        if (typeof window.masquerApercuCarteHD === "function") window.masquerApercuCarteHD(true);
        const tk = (window.TOKENS_VTT_DATA || {})[persoActuel.idPersonnage];
        if (tk && typeof window.afficherMessageFlottantHex === "function") {
            window.afficherMessageFlottantHex(tk.q, tk.r, avecRetourArriere ? "Retour arrière annulé"
                : "⏪ Retour arrière : choisis la compétence qui suivra le repos", "#b39ddb");
        }
        window.chargerCompetencesCombat(persoActuel.idPersonnage, window.COULEUR_PERSO_COURANT);
        return;
    }
    // Avec un Retour arrière : une compétence forgée, rien d'autre.
    if (avecRetourArriere && dataCarte.techniqueClasse) {
        refuser("Retour arrière : une technique de classe ne peut pas suivre");
        alert("Retour arrière : choisis une de tes compétences (pas une autre technique de classe).");
        return;
    }

    // Ce qu'on tient en main peut interdire la technique : pas d'attaque légère
    // avec une hache, pas de sort les deux mains prises. Contrôlé ici, au
    // moment de jouer, plutôt qu'à la Forge : une carte reste forgeable, elle
    // attend seulement la bonne arme.
    if (typeof window.raisonBlocageCarte === "function") {
        const blocage = window.raisonBlocageCarte(persoActuel, dataCarte.Arme, idCarte);
        if (blocage) {
            if (typeof window.afficherMessageFlottantHex === "function") {
                const tk = (window.TOKENS_VTT_DATA || {})[persoActuel.idPersonnage];
                if (tk) window.afficherMessageFlottantHex(tk.q, tk.r, /^Choc/.test(blocage) ? "Compétence oubliée" : "Arme inadaptée", "#ff4c4c");
            }
            alert(blocage);
            return;
        }
    }

    // 🔻 EFFET VISUEL IMMÉDIAT (N'attend pas le réseau)
    //
    // LA CARTE RETENUE S'EN VA, ELLE AUSSI. Elle restait posée en grand au
    // milieu de l'écran jusqu'à la résolution, verrouillée pour qu'on ne puisse
    // pas la refermer. C'était la mémoire du choix du temps où rien d'autre ne
    // le montrait ; le bouton de fin de tour et la piste le disent maintenant,
    // et la carte ne faisait plus qu'occuper le plateau.
    //
    // `true` force le masquage : sans lui, un aperçu verrouillé refuse de se
    // fermer, c'est tout son rôle.
    if (typeof window.masquerApercuCarteHD === "function") window.masquerApercuCarteHD(true);
    if (typeof window.rangerDeckApresChoix === "function") window.rangerDeckApresChoix();
    window.mettreAJourJaugeFatigue(0); // Cache la jauge rouge

    let fileEcrite = null;
    try {
        // Sous transaction : trois joueurs qui choisissent au même instant ne
        // doivent pas s'effacer mutuellement de la file (cf. modifierPartie).
        const ecriture = await window.modifierPartieOuEchec((data) => {
            let file = data.File_Attente_Combat || [];
            file = file.filter(item => item.idPersonnage !== persoActuel.idPersonnage);

            // L'équipement (épée courte, effet A/B "+3 initiative") avance le
            // héros dans la piste ; l'élan temporaire gagné en frappant s'y
            // ajoute tant qu'il dure.
            // L'Oracle (+8 depuis la v355) avance ses compétences forgées — pas ses techniques
            // de classe, qui gardent leur initiative.
            // Le Géomancien (+10) avance ses compétences à zone.
            let initiativeCarte = (dataCarte.Initiative || 0)
                + (typeof window.bonusEquip === "function" ? window.bonusEquip(persoActuel, "initiative") : 0)
                + (typeof window.bonusInitiativeClasse === "function"
                    ? window.bonusInitiativeClasse(persoActuel, dataCarte) : 0);
            // (L'Électrifié ne retire plus d'initiative depuis la v267 — Nico :
            // « on retire la baisse d'initiative » : il dure ses tours, et la
            // cible subit 20 % de dégâts magiques en plus.)

            file.push({
                idPersonnage: persoActuel.idPersonnage,
                idCarte: idCarte, // NOUVEAU : Sauvegarde la carte choisie !
                initiative: initiativeCarte,
                timestamp: new Date().getTime(),
                ...(avecRetourArriere ? { retourArriere: true } : {}),
                ...relachesDe(persoActuel)
            });

            file.sort((a, b) => {
                if (b.initiative !== a.initiative) return b.initiative - a.initiative;
                return a.timestamp - b.timestamp;
            });

            let phase = data.Phase_Combat || "Preparation";

            // La bascule se décide sur le document de partie, jamais sur la
            // liste locale du poste : c'est la seule façon que les trois écrans
            // passent en résolution au même moment.
            const ontJoue = window.avecCarteJouee(data, persoActuel.idPersonnage);
            if (window.toutLeMondeAJoue({ ...data, Ont_Joue_Ce_Round: ontJoue }, file)) phase = "Resolution";

            fileEcrite = file;
            return { maj: { File_Attente_Combat: file, Phase_Combat: phase, Ont_Joue_Ce_Round: ontJoue } };
        });

        // UNE CARTE QUI N'A PAS PU S'ÉCRIRE N'EST PAS UNE CARTE CHOISIE.
        //
        // modifierPartie rendait `null` sans rien lever, et l'échec passait
        // inaperçu : le volet s'était déjà refermé, le deck grisé, le joueur
        // croyait sa carte partie — elle n'était jamais arrivée dans la file,
        // et la manche attendait pour toujours. C'est exactement ce que la
        // table a vu le soir où le quota Firebase s'est épuisé. On passe donc
        // par la version qui DIT si l'écriture a eu lieu, et un échec rejoint
        // le chemin d'erreur : le deck se rouvre, et le joueur le sait.
        if (!ecriture.ok) throw (ecriture.erreur || new Error("la carte n'a pas pu être inscrite"));
        if (avecRetourArriere) window.RETOUR_ARRIERE_EN_ATTENTE = null;
        // (v423) Le pilote : au héros suivant qui n'a pas encore choisi.
        if ((typeof window.commandePlusieurs === "function" && window.commandePlusieurs())) window.piloteHerosSuivant(fileEcrite);

    } catch (e) {
        console.error("Erreur jouerCarteCombat:", e);
        if (typeof window.masquerApercuCarteHD === "function") window.masquerApercuCarteHD(true);
        if (typeof window.rouvrirDeckApresEchec === "function") window.rouvrirDeckApresEchec();
        window.mettreAJourJaugeFatigue(0);
        // Le quota épuisé a son propre bandeau, qui dit quand ça reviendra ;
        // toute autre panne, on la dit ici — le joueur doit rechoisir.
        const quota = typeof window.signalerQuotaFirestore === "function" && window.signalerQuotaFirestore(e);
        if (!quota && typeof alert === "function") {
            alert("Ta carte n'a pas pu être enregistrée (la connexion a peut-être sauté). Choisis-la à nouveau.");
        }
    }
};

// =========================================================================
//  MÉCANIQUE DE REPOS LONG
// =========================================================================
window.jouerReposLong = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.ID_PARTIE_COURANTE) return;

    const partie = window.PARTIE_DATA || {};
    const phase = partie.Phase_Combat || "Preparation";
    
    if (phase !== "Preparation") return;

    const persoActuel = window.COMBAT_PERSOS_JOUEUR[window.COMBAT_INDEX_PERSO];
    if (!persoActuel) return;

    // Le Retour arrière EST un repos : il ne se double pas d'un repos long.
    if (typeof window.retourArriereEnAttente === "function" && window.retourArriereEnAttente(persoActuel)) {
        alert("Retour arrière : choisis une de tes compétences — le repos est déjà compris.");
        return;
    }

    if (typeof window.rangerDeckApresChoix === "function") window.rangerDeckApresChoix();
    window.mettreAJourJaugeFatigue(0);
    window.actualiserEtatCarteCombat("REPOS_LONG");

    let fileRepos = null;
    try {
        // Même règle que pour une carte ordinaire : sous transaction, sinon un
        // repos long effacerait la carte qu'un autre joueur vient de poser.
        // Et même exigence : un repos qui n'a pas pu s'écrire doit le dire.
        const ecriture = await window.modifierPartieOuEchec((data) => {
            let file = data.File_Attente_Combat || [];
            
            file = file.filter(item => item.idPersonnage !== persoActuel.idPersonnage);

            file.push({
                idPersonnage: persoActuel.idPersonnage,
                idCarte: "REPOS_LONG", 
                // Le Bouclier des Sages (talent) : son repos long passe en tête.
                initiative: (typeof window.atoutRace === "function"
                             && Number((window.atoutRace(persoActuel) || {}).bouclierDesSages) > 0) ? 100 : 0,
                timestamp: new Date().getTime(),
                ...relachesDe(persoActuel)
            });

            file.sort((a, b) => {
                if (b.initiative !== a.initiative) return b.initiative - a.initiative;
                return a.timestamp - b.timestamp;
            });

            let newPhase = data.Phase_Combat || "Preparation";

            const ontJoueRepos = window.avecCarteJouee(data, persoActuel.idPersonnage);
            if (window.toutLeMondeAJoue({ ...data, Ont_Joue_Ce_Round: ontJoueRepos }, file)) newPhase = "Resolution";

            fileRepos = file;
            return { maj: { File_Attente_Combat: file, Phase_Combat: newPhase,
                            Ont_Joue_Ce_Round: ontJoueRepos } };
        });
        if (!ecriture.ok) throw (ecriture.erreur || new Error("le repos long n'a pas pu être inscrit"));
        // (v423) Le pilote : au héros suivant qui n'a pas encore choisi.
        if ((typeof window.commandePlusieurs === "function" && window.commandePlusieurs())) window.piloteHerosSuivant(fileRepos);
    } catch (e) {
        console.error("Erreur jouerReposLong:", e);
        if (typeof window.rouvrirDeckApresEchec === "function") window.rouvrirDeckApresEchec();
        window.actualiserEtatCarteCombat();
        const quota = typeof window.signalerQuotaFirestore === "function" && window.signalerQuotaFirestore(e);
        if (!quota && typeof alert === "function") {
            alert("Ton repos long n'a pas pu être enregistré (la connexion a peut-être sauté). Choisis-le à nouveau.");
        }
    }
};

// =========================================================================
//  GESTION VISUELLE DU BOUTON "FIN DU TOUR"
// =========================================================================

window.PEUT_PASSER_TOUR = false;

// LES CINQ VISAGES DU BOUTON.
//
// Il tenait jusqu'ici deux états (éteint / allumé) et ne servait qu'à finir le
// tour. Il porte maintenant, TOUJOURS AU MÊME ENDROIT, l'action principale du
// moment — et son image dit laquelle :
//
//   • éteint (IMG_2134) ....... ce n'est pas à nous de jouer, entre les tours ;
//   • choisir compétence ...... en PRÉPARATION, une carte est affichée en grand
//     (IMG_2131)               et attend d'être retenue pour cette manche ;
//   • valider déplacement ..... à notre tour, un chemin est tracé et attend
//     (IMG_2130)               d'être confirmé (l'annuler passe par la petite
//                              croix sous le pion, voir appliquerTokensVTT) ;
//   • lancer (IMG_2132) ....... à notre tour, on ne veut plus se déplacer : on
//                              part sur le ciblage de sa carte, qui se déroule
//                              ensuite comme avant (RÉSOUDRE / ANNULER) ;
//   • fin de tour (IMG_2124) .. pendant le ciblage, ou quand il n'y a rien à
//                              lancer : finir son tour sans dépenser sa carte.
//
// window.MODE_BOUTON_FINTOUR mémorise CE QUE le prochain clic déclenchera :
// c'est lui que lit window.actionBoutonFinTour (plus bas), pour ne jamais avoir
// à redeviner l'état au moment du clic.
window.MODE_BOUTON_FINTOUR = "eteint";
window.DELAI_FIN_DE_TOUR_MS = 1500;   // (v512)

const IMG_FINTOUR = {
    eteint:              globalThis.IMAGES.url("img:IMG_2134_nh3lfn.png"),
    choisir_competence:  globalThis.IMAGES.url("img:IMG_2131_pgtsas.png"),
    valider_deplacement: globalThis.IMAGES.url("img:IMG_2130_hosju1.png"),
    lancer:              globalThis.IMAGES.url("img:IMG_2132_ldpmqq.png"),
    fin_de_tour:         globalThis.IMAGES.url("img:IMG_2124_afpicw.png")
};

// LA CARTE AFFICHÉE EN GRAND, ET SI ELLE PEUT ÊTRE RETENUE. Posée par
// afficherApercuCarteHD (competences.js), effacée par masquerApercuCarteHD :
// c'est elle que « choisir compétence » verrouille pour la manche.
window.CARTE_APERCU = null;

window.actualiserBoutonFinTour = function(queueParam, phaseParam) {
    const imgBtn = document.getElementById("img-hud-fintour");
    if (!imgBtn) return;

    const poser = (mode, actionnable) => {
        // (v512) Nico : « un délai de 1,5 s entre le moment où on appuie sur valider compétence et le bouton fin de
        // tour » : le même bouton passe de « lancer » à « fin de tour » ; un toucher de trop finissait le tour. Il reste
        // éteint 1,5 s, puis s'allume.
        if (mode === "fin_de_tour" && window.MODE_BOUTON_FINTOUR !== "fin_de_tour" && window.MODE_BOUTON_FINTOUR !== "fin_de_tour_attente") {
            window.FINTOUR_BLOQUE_JUSQUA = Date.now() + window.DELAI_FIN_DE_TOUR_MS;
            setTimeout(() => window.actualiserBoutonFinTour(), window.DELAI_FIN_DE_TOUR_MS + 50);
        }
        if (mode === "fin_de_tour" && Date.now() < (window.FINTOUR_BLOQUE_JUSQUA || 0)) {
            imgBtn.src = IMG_FINTOUR.eteint;
            window.MODE_BOUTON_FINTOUR = "fin_de_tour_attente";
            window.PEUT_PASSER_TOUR = false;
            return;
        }
        imgBtn.src = IMG_FINTOUR[mode];
        window.MODE_BOUTON_FINTOUR = mode;
        window.PEUT_PASSER_TOUR = actionnable;
    };

    // Récupération des données (Paramètres en priorité, fallback sur PARTIE_DATA si on change juste de perso)
    const partie = window.PARTIE_DATA || {};
    const queue = queueParam !== undefined ? queueParam : (partie.File_Attente_Combat || []);
    const phase = phaseParam !== undefined ? phaseParam : (partie.Phase_Combat || "Preparation");
    const persoActuel = window.COMBAT_PERSOS_JOUEUR[window.COMBAT_INDEX_PERSO];

    // La fenêtre de tour dépend des mêmes données que ce bouton (qui joue, avec
    // quelle carte, sur quel poste) : on la rafraîchit ici, et elle suit dès lors
    // tous les appels existants — changement de héros affiché compris.
    if (typeof window.rafraichirVoileTour === "function") window.rafraichirVoileTour(queue, phase);

    // Un tour déjà calculé qui attend les autres postes n'est plus à passer :
    // le bouton s'éteint, c'est la barrière de synchronisation qui prendra le
    // relais dès que tout le monde aura fini de rejouer (voir sequence_tour.js).
    const attente = typeof window.sequenceTourEnAttente === "function" && window.sequenceTourEnAttente();
    actualiserGrilleCombat(window.TOKENS_VTT_DATA, queue, phase, attente);
    if (attente) return poser("eteint", false);

    // === LA PRÉPARATION : RETENIR SA CARTE POUR LA MANCHE ===================
    // Le bouton ne s'allume que si une carte est ouverte en grand ET qu'elle
    // peut être retenue (assez d'énergie, arme compatible : c'est
    // afficherApercuCarteHD qui en juge, et qui le dit dans CARTE_APERCU).
    if (phase !== "Resolution") {
        const apercu = window.CARTE_APERCU;
        if (apercu && apercu.choisissable) return poser("choisir_competence", true);
        return poser("eteint", false);
    }

    // === LA RÉSOLUTION : NOTRE TOUR, OU PAS ================================
    //
    // LA FILE DIT QUI JOUE. Ce test comparait autrefois la tête de file au
    // combattant AFFICHÉ DANS LE PANNEAU LATÉRAL — une visionneuse où un clic
    // sur un portrait installait n'importe quel combattant, créature comprise.
    // Regarder la fiche d'un ennemi suffisait donc à répondre « ce n'est pas ton
    // tour » : le bouton s'éteignait, et le clic ne lançait plus rien.
    //
    // La bonne question est « la tête de file est-elle un de MES héros ? », et
    // elle se pose à la liste des héros de ce poste. Le panneau n'existe plus,
    // cette liste ne se fait plus détourner, mais la question reste la même.
    //
    // On ne passe volontairement PAS par estMonHerosCombat, qui compare
    // l'idJoueur de la fiche au poste courant : une fiche dont ce champ manque
    // ou ne correspond pas éteindrait le bouton pour tout le combat, et on
    // remplacerait un défaut par un autre. La liste des héros du poste, elle,
    // est vraie par construction.
    const idQuiJoue = queue.length > 0 ? queue[0].idPersonnage : null;
    const mesHeros = window.COMBAT_PERSOS_JOUEUR || [];
    const estMonTour = !!idQuiJoue && mesHeros.some(h => h && h.idPersonnage === idQuiJoue);

    // Le tour d'un monstre appartient à l'IA, et à elle seule : le bouton reste
    // éteint. Il se rallume quand même si l'IA n'a plus donné signe de vie
    // depuis vingt secondes — mieux vaut une fin de tour à la main qu'une table
    // bloquée devant une créature qui ne joue pas.
    const teteEstMonstre = queue.length > 0 && typeof window.estMonstre === "function"
                           && window.estMonstre(queue[0].idPersonnage);
    const iaDonneSigneDeVie = (Date.now() - (window.IA_DERNIER_SIGNE || 0)) < 20000;
    if (teteEstMonstre && iaDonneSigneDeVie) return poser("eteint", false);

    if (!estMonTour) return poser("eteint", false);

    // (v393) Nico : « au moment où on valide la compétence, il y a bien Fin de tour, mais
    // quand l'animation se passe ça se remet sur Valider compétence : affiche plutôt
    // direct la version grisée ». La carte (ou la fin du tour) est partie : la demande
    // reste en vol jusqu'à ce que l'écran ait rejoué la fin de son tour — le bouton
    // reste éteint pendant ce temps, animation comprise.
    if (typeof window.competenceDejaJouee === "function" && window.competenceDejaJouee(idQuiJoue)) return poser("eteint", false);

    // 1. LE CIBLAGE EST OUVERT : la carte se joue par ses propres boutons
    // (RÉSOUDRE / ANNULER, ou la bulle des zones). Ce bouton-ci n'offre plus
    // qu'une sortie : finir son tour sans lancer, donc sans rien dépenser.
    const ciblage = window.ETAT_CIBLAGE;
    if (ciblage && ciblage.actif) return poser("fin_de_tour", true);

    // 2. UN DÉPLACEMENT SE TRACE : le bouton le valide.
    if ((window.CHEMIN_MOUVEMENT || []).length > 0) return poser("valider_deplacement", true);

    // 3. UNE CARTE ATTEND D'ÊTRE LANCÉE : on ne se déplace plus, on vise.
    //    La créature en tête est déjà écartée plus haut (teteEstMonstre) : on
    //    ne regarde donc plus si le PANNEAU montre une créature, ce qui
    //    éteignait le bouton dès qu'on consultait la fiche d'un ennemi.
    const idCarteEnAttente = queue[0] && queue[0].idCarte;
    if (idCarteEnAttente && idCarteEnAttente !== "REPOS_LONG") {
        return poser("lancer", true);
    }

    // 4. RIEN À LANCER (repos long, aucune carte retenue) : il ne reste que la
    // fin du tour.
    return poser("fin_de_tour", true);
};

// LE CLIC SUR LE BOUTON : ce qu'il déclenche dépend entièrement de l'image
// qu'il montre, posée par actualiserBoutonFinTour ci-dessus.
window.actionBoutonFinTour = function() {
    if (!window.PEUT_PASSER_TOUR) return;

    // Une demande déjà partie attend la réponse du cerveau : le temps de
    // l'aller-retour réseau, le bouton montre encore l'action d'avant. Sans
    // cette garde, un second clic la referait une seconde fois — exactement le
    // doublon que demandeDejaEnVol empêchait pour l'ancien bouton Appliquer
    // (voir regime_cerveau.js).
    // QUI JOUE : la tête de file, toujours — jamais le combattant que le
    // panneau gauche montre. Voir actualiserBoutonFinTour pour l'histoire de
    // cette confusion. Le repli sur le panneau ne sert qu'à la préparation, où
    // la file peut être vide.
    const teteDeFile = ((window.PARTIE_DATA || {}).File_Attente_Combat || [])[0];
    const idQuiJoue = (teteDeFile && teteDeFile.idPersonnage)
        || ((window.COMBAT_PERSOS_JOUEUR[window.COMBAT_INDEX_PERSO] || {}).idPersonnage || null);

    if (window.regimeDemande && typeof window.regimeDemande.enVol === "function"
        && idQuiJoue && window.regimeDemande.enVol(idQuiJoue)) {
        return;
    }

    if (window.MODE_BOUTON_FINTOUR === "choisir_competence") {
        const apercu = window.CARTE_APERCU;
        if (!apercu || !apercu.idCarte) return;
        // Le repos long a sa propre écriture : il n'a pas de fiche de carte, et
        // jouerCarteCombat en chercherait une dans le cache.
        if (apercu.idCarte === "REPOS_LONG") {
            return typeof window.jouerReposLong === "function" ? window.jouerReposLong() : undefined;
        }
        if (typeof window.jouerCarteCombat === "function") {
            return window.jouerCarteCombat(apercu.idCarte);
        }
        return;
    }

    if (window.MODE_BOUTON_FINTOUR === "valider_deplacement") {
        return window.validerMouvement();
    }

    if (window.MODE_BOUTON_FINTOUR === "lancer") {
        const queue = (window.PARTIE_DATA || {}).File_Attente_Combat || [];
        const idCarte = queue[0] && queue[0].idCarte;
        // Une technique de classe ne se vise pas comme une carte forgée.
        if (idCarte && typeof window.estTechniqueClasse === "function" && window.estTechniqueClasse(idCarte)) {
            return window.lancerTechniqueClasse(idCarte, idQuiJoue);
        }
        if (!idCarte || typeof window.demarrerCiblage !== "function") return;

        // LA CARTE NE S'OUVRE PLUS ICI. Elle s'affichait en grand pour porter
        // RÉSOUDRE et ANNULER, puis disparaissait à la résolution — Nico : « ne
        // la fais pas apparaître ». (v367 : plus de RÉSOUDRE ni d'ANNULER, la
        // cible se valide sur le plateau.) Une carte restée ouverte se referme.
        if (typeof window.masquerApercuCarteHD === "function") window.masquerApercuCarteHD(true);
        // ON NOMME LE LANCEUR. Sans ça, demarrerCiblage le déduit du panneau
        // gauche — c'est-à-dire du combattant qu'on regarde, pas de celui qui
        // joue — et allait chercher la carte dans le mauvais deck.
        return window.demarrerCiblage(idCarte, { idLanceur: idQuiJoue });
    }

    // FIN DE TOUR. Si un ciblage était ouvert, il se referme sans rien lancer :
    // la carte n'a jamais été envoyée au cerveau, donc son énergie n'a jamais
    // été dépensée.
    if (window.ETAT_CIBLAGE && window.ETAT_CIBLAGE.actif
        && typeof window.nettoyerCiblage === "function") {
        window.nettoyerCiblage();
    }
    window.COUT_COMPETENCE_SELECTIONNEE = 0;
    return window.finDeTourCombat();
};

window.ANIMATION_TOUR_EN_COURS = false;

window.finDeTourCombat = async function(forcer = false, idQuiTermine = null) {
    if (!window.PEUT_PASSER_TOUR && !forcer) return;

    // ON NE FAIT PAS AVANCER LA FILE, ON LE DEMANDE. Le cerveau tranche —
    // est-ce bien son tour, ce poste commande-t-il ce combattant — puis
    // publie la file d'après avec son entrée de journal.
    if (window.regimeDemande && window.regimeDemande.actif()) {
        const teteNouvelle = ((window.PARTIE_DATA || {}).File_Attente_Combat || [])[0];
        const qui = idQuiTermine || (teteNouvelle ? teteNouvelle.idPersonnage : null);
        if (!qui) return;
        if (typeof window.jouerSonClic === "function") window.jouerSonClic();
        window.COUT_COMPETENCE_SELECTIONNEE = 0;
        return await window.regimeDemande.finDeTour(qui);
    }
};

// =========================================================================
//  LA PISTE D'INITIATIVE
// =========================================================================
//  ELLE NE DISPARAÎT PLUS. C'était son défaut de fond : elle s'effaçait dès la
//  fin de la manche, c'est-à-dire précisément au moment où on choisit sa carte
//  — et où l'ordre de passage est l'information la plus utile de l'écran. Il
//  fallait la deviner de mémoire, ou attendre la manche suivante pour la
//  revoir.
//
//  Elle reste donc affichée pendant toute la rencontre, en haut et au centre,
//  et raconte trois choses à la fois :
//    · qui a DÉJÀ JOUÉ ce tour-ci   → son portrait passe en retrait (0,7)
//    · à qui c'est le TOUR          → une lueur dorée respire derrière lui
//    · dans quel ORDRE on passera   → la place de chacun sur la bande
//
//  CE QUE LA FILE NE DIT PAS, ET POURQUOI IL A FALLU UNE MÉMOIRE
//  ------------------------------------------------------------
//  `File_Attente_Combat` ne contient que ceux qui n'ont PAS ENCORE joué : le
//  cerveau en retire la tête à chaque tour clos. Une piste dessinée à partir
//  d'elle verrait donc les combattants s'évaporer un par un — l'inverse de ce
//  qu'on veut. On retient donc l'ordre COMPLET au moment où la manche s'ouvre
//  (PISTE_MANCHE), et la file courante ne sert plus qu'à répondre à « celui-là
//  a-t-il déjà joué ? ».
//
//  Cette mémoire sert une seconde fois : pendant la PRÉPARATION, la file est
//  vide (personne n'a encore choisi). La piste montre alors l'ordre de la
//  manche qui vient de finir, tout le monde à opacité pleine — et quand la
//  nouvelle manche s'ouvre, les portraits GLISSENT à leur nouvelle place au
//  lieu de réapparaître ailleurs. C'est pour ce glissement que les tuiles sont
//  positionnées une par une en absolu et réutilisées d'un dessin à l'autre :
//  un `innerHTML` reconstruit à chaque fois n'anime rien.
// =========================================================================

// La géométrie, en un seul endroit. La piste est « un peu plus grosse » que
// l'ancienne (55 × 63) ; tout le reste — l'encart d'initiative, les jauges, les
// états — se déduit de ces trois nombres.
const PISTE_LARGEUR_TUILE = 68;
const PISTE_HAUTEUR_TUILE = 78;
// L'écart reprend la proportion du croquis : les portraits y sont serrés, et
// les deux jauges penchées de deux voisins se frôlent sans se toucher. Elles
// débordent de six pixels de chaque côté, d'où les seize qui restent.
const PISTE_ECART = 16;
const PISTE_PAS = PISTE_LARGEUR_TUILE + PISTE_ECART;
// De la place sous les portraits pour les pastilles d'état, qui débordent.
const PISTE_MARGE_ETATS = 26;
// LA PISTE EN GRAND (v270, Nico : « double la taille de la piste d'initiative
// par rapport à celle actuelle ») : tout son dessin (portraits, jauges,
// chiffres, pastilles) grandit d'un bloc, ancré en haut au centre. Les
// mesures ci-dessus restent celles du dessin ; la largeur disponible, elle,
// se lit à cette échelle (voir largeurMax).
// v287 — Nico : « réduis un peu la taille des tokens sur la piste d'initiative » : 1,7.
// v312 — Nico : « réduis un peu la taille de la piste d'initiative de 33 % » : 1,14.
window.ECHELLE_PISTE_INITIATIVE = 1.14;

// L'ordre COMPLET de la manche en cours : { manche, ordre: [{id, initiative, idCarte}] }.
window.PISTE_MANCHE = { manche: 0, ordre: [] };

// Le combattant a-t-il fini son tour ? Il est dans l'ordre de la manche, mais
// plus dans la file de ceux qui restent à jouer.
function pisteAJoue(id, resteAJouer) {
    return !resteAJouer.has(id);
}

// =========================================================================
//  LE TITRE DE PRÉPARATION, AU-DESSUS DE LA PISTE
// =========================================================================
// Nico voulait qu'on sache d'un coup d'œil où en est la manche pendant qu'on
// choisit sa carte : un gros titre, posé devant la piste sur un fond flouté
// qui la masque en partie — pas un élément DEDANS elle (voir plus haut le
// long combat contre `backdrop-filter` + z-index négatif sur .piste-fond :
// mieux vaut rester à l'écart de ce piège que le retenter).
//
// Deux titres, et le second ne parle QUE de ce poste-ci : « il me reste une
// carte à choisir » (mes héros ne sont pas tous dans Ont_Joue_Ce_Round / la
// file), ou, une fois que c'est fait, « on attend les autres » tant que
// toutLeMondeAJoue ne dit pas oui. Dès que la phase bascule en résolution, le
// titre s'efface : la piste redevient entièrement lisible.
window.actualiserTitrePreparation = function(queueParam, phaseParam) {
    const zone = document.getElementById("titre-preparation-zone");
    const texte = document.getElementById("titre-preparation-texte");
    if (!zone || !texte) return;

    const partie = window.PARTIE_DATA || {};
    const queue = queueParam !== undefined ? queueParam : (partie.File_Attente_Combat || []);
    const phase = phaseParam !== undefined ? phaseParam : (partie.Phase_Combat || "Preparation");

    if (phase !== "Preparation") {
        zone.style.opacity = "0";
        return;
    }

    // Mes héros encore en jeu : un combattant à terre n'a plus de carte à
    // choisir, il ne doit jamais retenir ce titre affiché.
    const horsJeu = new Set([...(partie.Combattants_Hors_Jeu || []),
                             ...(typeof window.tombesSelonLeCerveau === "function" ? window.tombesSelonLeCerveau(partie) : [])]);
    const mesHeros = (window.COMBAT_PERSOS_JOUEUR || []).filter(p => !horsJeu.has(p.idPersonnage));

    const aJoue = new Set(partie.Ont_Joue_Ce_Round || []);
    queue.forEach(f => aJoue.add(f.idPersonnage));
    const moiPret = mesHeros.every(p => aJoue.has(p.idPersonnage));

    let texteAAfficher;
    if (!moiPret) {
        texteAAfficher = "Sélectionner une compétence";
    } else if (typeof window.toutLeMondeAJoue === "function" && window.toutLeMondeAJoue(partie, queue)) {
        // Tout le monde a joué : la résolution s'ouvre d'un instant à l'autre,
        // inutile d'afficher quoi que ce soit entre-temps.
        texteAAfficher = null;
    } else {
        texteAAfficher = "En attente des joueurs";
    }

    if (!texteAAfficher) {
        zone.style.opacity = "0";
        return;
    }
    if (texte.textContent !== texteAAfficher) texte.textContent = texteAAfficher;
    zone.style.opacity = "1";
};

window.afficherPisteInitiative = function(queue, phase) {
    if (queue === undefined && window.PARTIE_DATA) {
        queue = window.PARTIE_DATA.File_Attente_Combat || [];
        phase = window.PARTIE_DATA.Phase_Combat || "Preparation";
    }
    queue = queue || [];

    // Pendant l'animation de fin de tour, on ne redessine pas la piste. Mais la
    // notification qui apporte l'état suivant ne reviendra pas toute seule : si
    // la bascule en résolution tombe pendant cette fenêtre (et elle y tombe
    // souvent, puisque les créatures choisissent en dernier), la piste ne se
    // remettrait plus jamais à jour et le combat aurait l'air figé. On se
    // rappelle donc, comme le fait déjà l'IA.
    if (window.ANIMATION_TOUR_EN_COURS) {
        clearTimeout(window.RAPPEL_PISTE_INITIATIVE);
        window.RAPPEL_PISTE_INITIATIVE = setTimeout(() => window.afficherPisteInitiative(queue, phase), 300);
        return;
    }
    clearTimeout(window.RAPPEL_PISTE_INITIATIVE);

    const piste = document.getElementById("piste-initiative");
    if (!piste) return;

    const partie = window.PARTIE_DATA || {};
    const manche = parseInt(partie.Tour_Combat) || 1;
    const enResolution = phase === "Resolution" && queue.length > 0;

    // LA MÉMOIRE EST UNE GLOBALE, DONC ON NE LA SUPPOSE PAS. Elle est posée en
    // haut de ce fichier, mais un fichier n'est pas toujours chargé en entier —
    // un banc qui n'extrait que cette fonction, un script coupé en plein vol,
    // une remise à zéro qui passe au mauvais moment. Une piste qui lève une
    // exception emporte avec elle le bouton de fin de tour et la fenêtre de
    // tour, qu'elle rafraîchit juste en dessous : ça vaut bien deux lignes.
    if (!window.PISTE_MANCHE || !Array.isArray(window.PISTE_MANCHE.ordre)) {
        window.PISTE_MANCHE = { manche: 0, ordre: [] };
    }

    // MÉMORISER L'ORDRE DE LA MANCHE, une fois, à son ouverture. On repère une
    // manche neuve à son numéro ; le test sur la longueur n'est qu'un filet, au
    // cas où une file arriverait plus complète que celle qu'on a retenue (un
    // poste qui rattrape son retard, par exemple).
    if (enResolution && (window.PISTE_MANCHE.manche !== manche
                         || queue.length > window.PISTE_MANCHE.ordre.length)) {
        window.PISTE_MANCHE = {
            manche,
            ordre: queue.map(f => ({ id: f.idPersonnage, initiative: f.initiative, idCarte: f.idCarte }))
        };
    }

    // CE QU'ON DESSINE. En résolution : l'ordre retenu de la manche. Sinon
    // (préparation, ou file vide) : le même ordre, celui de la manche qui vient
    // de finir — et si le combat vient de commencer et qu'on n'a encore rien
    // retenu, l'ordre d'initiative de la partie, sans chiffres.
    let ordre = window.PISTE_MANCHE.ordre;
    if (ordre.length === 0) {
        ordre = (partie.Ordre_Initiative || []).map(id => ({ id, initiative: null, idCarte: null }));
    }

    // Un combattant à terre quitte la piste : son pion a déjà disparu du
    // plateau, sa place dans l'ordre de passage n'a plus de sens.
    ordre = ordre.filter(e => !(typeof window.estCombattantMort === "function"
                                && window.estCombattantMort(e.id)));

    const resteAJouer = new Set(enResolution ? queue.map(f => f.idPersonnage) : ordre.map(e => e.id));
    const idQuiJoue = enResolution ? queue[0].idPersonnage : null;

    // QUI A CHOISI SA COMPÉTENCE (Nico) : pendant la préparation, un sablier
    // sur le portrait d'un héros qui n'a pas encore choisi, une coche verte
    // sur celui qui l'a fait. Même règle que le titre « En attente des
    // joueurs » : on a choisi dès qu'on est dans la file (ou qu'on a déjà joué).
    const enPreparation = phase === "Preparation";
    const ontChoisi = new Set([...(partie.Ont_Joue_Ce_Round || []), ...queue.map(f => f.idPersonnage)]);
    const horsJeuPiste = new Set(partie.Combattants_Hors_Jeu || []);

    // On ne garde que ceux dont on a vraiment la fiche : sans elle il n'y a ni
    // portrait, ni jauges, ni rien à montrer.
    const visibles = ordre
        .map(e => ({ ...e, perso: (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === e.id) }))
        .filter(e => !!e.perso);

    // LA PISTE NE DOIT JAMAIS SORTIR DE L'ÉCRAN. Ancrée en bas à droite, elle
    // se contentait d'un `max-width` et débordait sous le panneau : centrée en
    // haut, un débordement la ferait sortir des DEUX côtés à la fois. Trois
    // joueurs contre quatre créatures font déjà sept portraits, et une illusion
    // ou un renfort en ajoutent.
    //
    // Plutôt que de couper, on resserre : les portraits se chevauchent comme un
    // jeu de cartes en éventail, et tout le monde reste visible.
    const echellePiste = Math.max(0.5, Number(window.ECHELLE_PISTE_INITIATIVE) || 1);
    const largeurMax = Math.max(320 / echellePiste, (window.innerWidth || 1024) * 0.92 / echellePiste);
    let pas = PISTE_PAS;
    if (visibles.length > 1) {
        const besoin = (visibles.length - 1) * pas + PISTE_LARGEUR_TUILE;
        if (besoin > largeurMax) {
            pas = Math.max(28, (largeurMax - PISTE_LARGEUR_TUILE) / (visibles.length - 1));
        }
    }

    piste.style.width = visibles.length === 0
        ? "0px"
        : ((visibles.length - 1) * pas + PISTE_LARGEUR_TUILE) + "px";
    piste.style.height = (PISTE_HAUTEUR_TUILE + PISTE_MARGE_ETATS) + "px";
    piste.style.opacity = visibles.length === 0 ? "0" : "1";
    piste.style.transformOrigin = "top center";
    piste.style.transform = echellePiste === 1 ? "" : `scale(${echellePiste})`;

    // LE BANDEAU : un élément posé une fois pour toutes, jamais reconstruit. Il
    // suit la largeur de la piste sans qu'on ait à la lui dire, puisqu'il est
    // ancré à ses deux bords. Il descend du bord haut de l'écran : il pend
    // plutôt que de flotter, et ses deux coins du bas sont les seuls arrondis.
    //
    // SON OMBRE A RETROUVÉ SON PROPRE ÉLÉMENT, et cette fois elle s'y voit.
    //
    // Elle en avait déjà un, autrefois, et il était invisible : le
    // `backdrop-filter` que portait alors le bandeau le promouvait en couche de
    // composition, et les éléments à z-index négatif étaient peints DANS le fond
    // que cette couche recouvrait ensuite. Ce `backdrop-filter` a disparu, le
    // terrain est donc redevenu sain — et il le fallait, car une ombre portée
    // par le bandeau lui-même ne peut qu'épouser sa forme, alors qu'on veut une
    // tache sans contour (voir style.css).
    //
    // ELLE EST INSÉRÉE EN PREMIER, PAS AJOUTÉE À LA FIN. Le bandeau et elle sont
    // tous deux à z-index -1 : c'est l'ordre dans la page qui décide lequel
    // passe devant. Ajoutée après coup sur une piste déjà construite, elle se
    // serait retrouvée PAR-DESSUS le bandeau, à le noircir.
    let ombre = piste.querySelector(".piste-ombre-sol");
    if (!ombre) {
        ombre = document.createElement("div");
        ombre.className = "piste-ombre-sol";
        piste.insertBefore(ombre, piste.firstChild);
    }
    // La moitié d'un portrait, prise à la constante : le jour où les portraits
    // changeront de taille, l'ombre suivra sans qu'on ait à y penser.
    ombre.style.height = (PISTE_HAUTEUR_TUILE / 2) + "px";

    let fond = piste.querySelector(".piste-fond");
    if (!fond) {
        fond = document.createElement("div");
        fond.className = "piste-fond";
        piste.appendChild(fond);
    }

    // LES TUILES SONT RÉUTILISÉES, jamais reconstruites : c'est ce qui leur
    // permet de glisser. On les retrouve par l'identifiant du combattant.
    const vues = new Set();
    visibles.forEach((e, index) => {
        vues.add(e.id);
        let tuile = piste.querySelector(`.piste-tuile[data-id="${e.id}"]`);
        if (!tuile) {
            tuile = document.createElement("div");
            tuile.className = "piste-tuile";
            tuile.dataset.id = e.id;
            tuile.style.width = PISTE_LARGEUR_TUILE + "px";
            tuile.style.height = PISTE_HAUTEUR_TUILE + "px";
            // Une tuile qui naît se pose directement à sa place, sans glisser
            // depuis la gauche de l'écran : la transition ne doit courir que
            // sur les DÉPLACEMENTS.
            tuile.style.left = (index * pas) + "px";
            tuile.onclick = () => window.selectionnerEtCentrerPerso(e.id);
            piste.appendChild(tuile);
        }
        tuile.style.left = (index * pas) + "px";
        // Resserrés, les portraits se recouvrent : le premier de la file passe
        // devant ses voisins, comme dans un éventail.
        tuile.style.zIndex = String(visibles.length - index);
        tuile.classList.toggle("a-joue", enResolution && pisteAJoue(e.id, resteAJouer));
        // La coche ne « pop » qu'au moment où elle apparaît : la piste se
        // redessine à chaque notification, et une coche qui rebondit à chaque
        // choix d'un autre joueur attirerait l'œil pour rien.
        const choix = enPreparation && window.estJoueurDeLaPiste(e.perso) && !horsJeuPiste.has(e.id)
            ? (ontChoisi.has(e.id) ? "pret" : "attente") : null;
        const cocheNeuve = choix === "pret" && tuile.dataset.choix !== "pret";
        tuile.dataset.choix = choix || "";
        // (v403) Nico : « celui à qui c'est de jouer, son token clignote en doré : fais que
        // l'animation soit fluide, en fondu, comme si ça respirait ». La piste se redessine à
        // chaque nouvelle : réécrire la tuile recréait sa lueur, qui repartait de zéro — d'où le
        // clignotement. La tuile ne se réécrit plus que si elle change ; et une lueur recréée
        // reprend là où en est la respiration (sa phase suit l'horloge).
        const html = contenuTuilePiste(e, e.id === idQuiJoue, choix, cocheNeuve);
        if (tuile.__html !== html) { tuile.innerHTML = html; tuile.__html = html; }
        const lueur = tuile.querySelector(".piste-scintillement");
        if (lueur && !lueur.style.animationDelay) lueur.style.animationDelay = "-" + ((performance.now() % RESPIRATION_PISTE_MS) / 1000).toFixed(3) + "s";
    });

    // Un combattant qui n'est plus sur la piste (tombé, retiré du combat)
    // emporte sa tuile.
    piste.querySelectorAll(".piste-tuile").forEach(t => {
        if (!vues.has(t.dataset.id)) t.remove();
    });

    if (typeof window.actualiserBoutonFinTour === "function") window.actualiserBoutonFinTour(queue, phase);
    if (typeof window.rafraichirVoileTour === "function") window.rafraichirVoileTour(queue, phase);
    if (typeof window.actualiserTitrePreparation === "function") window.actualiserTitrePreparation(queue, phase);
};

// Un JOUEUR sur la piste : un héros, ni créature (le compagnon et les zombies
// sont des créatures de son camp), ni illusion. Lui seul choisit sa compétence.
window.estJoueurDeLaPiste = (perso) => !!perso && !perso.estMonstre && !perso.estIllusion
    && !perso.compagnonDe && !perso.zombie;

// Le badge du choix, en haut à droite du portrait : un sablier qui attend, ou
// une coche verte.
function badgeChoixPiste(choix, neuf) {
    if (choix === "pret") return `<div class="piste-choix pret${neuf ? " neuf" : ""}" title="Compétence choisie">✓</div>`;
    if (choix === "attente") return `<div class="piste-choix attente" title="Choisit sa compétence…"><span>⏳</span></div>`;
    return "";
}

// Le contenu d'une tuile : le portrait (hexagone pour un héros, médaillon rond
// pour une créature), l'encart d'initiative, les deux jauges penchées, et les
// pastilles d'état sous le tout. `choix` (préparation) : "attente", "pret" ou rien.
// (v403) La respiration de la lueur dorée (style.css, scintillementPiste) : sa durée.
const RESPIRATION_PISTE_MS = 3200;
function contenuTuilePiste(entree, cestSonTour, choix, choixNeuf) {
    const perso = entree.perso;
    const L = PISTE_LARGEUR_TUILE, H = PISTE_HAUTEUR_TUILE;

    // (v312 — Nico : « sur la piste d'initiative, retire les jauges de PV et de
    // fatigue » : elles restent sous les pions du plateau.)

    // UNE CRÉATURE PORTE SON MÉDAILLON ROND, celui-là même qu'elle a sur le
    // plateau, et à la taille des portraits voisins : on reconnaît d'un coup
    // d'œil qui est qui sans avoir à lire un nom.
    //
    // LE HÉROS PORTE DÉSORMAIS LE MÊME MÉDAILLON ROND QUE LA CRÉATURE — celui
    // de son PION sur le plateau (TOKENS_VTT_DATA[id].url), pas le portrait de
    // sa fiche : c'est ce token-là qu'on reconnaît en un coup d'œil sur la
    // carte, et la piste doit montrer la même chose. L'hexagone doré n'a plus
    // de raison de traiter les deux camps différemment.
    //
    // UN ZOMBIE Y EST UN ZOMBIE, un compagnon son animal : la créature reprend
    // l'image de son pion (imagePionCreature). Tant que le pion zombie se
    // dessine, l'original passe sous le filtre cadavérique, puis la piste se
    // redessine d'elle-même.
    const estEnnemi = !!perso.estMonstre && !perso.estIllusion;
    const pion = estEnnemi && typeof window.imagePionCreature === "function"
        ? window.imagePionCreature(perso, () => window.afficherPisteInitiative())
        : null;
    const imgUrl = estEnnemi
        ? (pion ? pion.url : window.IMAGE_TOKEN_ENNEMI)
        : (((window.TOKENS_VTT_DATA || {})[perso.idPersonnage] || {}).url
           || perso.urlCloudinary
           || globalThis.IMAGES.url("img:Les_humains_h0ubwh.png"));
    const filtrePion = pion && pion.provisoire ? ` filter: ${window.FILTRE_ZOMBIE_PROVISOIRE};` : "";

    const portrait = `<div style="position: absolute; top: ${Math.round((H - L) / 2)}px; left: 0; width: ${L}px; height: ${L}px;
                       border-radius: 50%; overflow: hidden; z-index: 1;">
               <img src="${globalThis.IMAGES.url(imgUrl)}"${perso.zombie ? ' class="piste-zombie"' : ""} style="width: 100%; height: 100%; object-fit: contain;${filtrePion}">
           </div>`;

    // (v395) Nico : « sur la piste d'initiative, enlève la bulle avec le chiffre
    // d'initiative passé et actuel ; on garde les flèches vertes, le sablier… ».
    let etatsHtml = "";
    const etatsPiste = (window.etatsAffiches || ((l) => l || []))(perso.Etats_Alteres);
    if (etatsPiste.length > 0) {
        etatsHtml = `<div style="position: absolute; bottom: -${PISTE_MARGE_ETATS - 4}px; left: 50%; transform: translateX(-50%); display: flex; gap: 2px; justify-content: center; z-index: 5;">`;
        etatsPiste.forEach(etat => { etatsHtml += window.imageEtat(etat, 18); });
        etatsHtml += `</div>`;
    }

    return `
        ${cestSonTour ? '<div class="piste-scintillement"></div>' : ''}
        ${portrait}
        ${etatsHtml}
        ${badgeChoixPiste(choix, choixNeuf)}`;
}

// =========================================================================
//  BANDEAU D'ACTION (BAS GAUCHE) : LA CARTE DU COMBATTANT QUI JOUE
// =========================================================================

// LE RELAIS PISTE → PANNEAU LATÉRAL A DISPARU AVEC SON DÉCLENCHEUR.
//
// Il rouvrait le panneau de gauche au moment où la piste d'initiative
// s'effaçait, pour que le joueur retrouve sa fiche avant de choisir sa carte.
// La piste ne s'efface plus jamais : cette bascule n'avait tout simplement plus
// d'instant où se produire. Le rafraîchissement de la fenêtre sombre, qui
// voyageait avec elle, est passé dans afficherPisteInitiative — il n'a rien à
// voir avec le panneau et devait vivre sa propre vie.

// La fiche d'une carte, qu'elle appartienne à un héros (cache du panneau) ou à
// une créature (cache global alimenté à la génération du monstre).
window.donneesCarteCombattant = function(idPersonnage, idCarte) {
    // LES SERVITEURS N'ONT PAS DE CARTE : le compagnon du Pisteur et le zombie
    // du Profanateur jouent un geste fixe (cerveau_combat.js, jouerServiteur).
    // La fenêtre de tour affichait donc « Technique » et « Technique inconnue
    // de ce poste » (Nico) : on leur donne une carte de lecture, au nom RP de
    // l'attaque du compagnon (nommerAttaqueCompagnon, app.js).
    const serviteur = window.carteServiteur ? window.carteServiteur(idPersonnage, idCarte) : null;
    if (serviteur) return serviteur;
    return (window.COMPETENCES_CACHE || {})[idCarte]
        || ((window.CACHE_COMPETENCES_GLOBAL || {})[idPersonnage] || {})[idCarte]
        || (typeof window.carteTechniqueClasse === "function" ? window.carteTechniqueClasse(idCarte) : null)
        || null;
};

window.carteServiteur = function(idPersonnage, idCarte) {
    if (idCarte !== "COMPAGNON_ATTAQUE" && idCarte !== "ZOMBIE_MORSURE") return null;
    const fiche = (window.PERSOS_PARTIE || []).find(p => p && p.idPersonnage === idPersonnage)
        || (window.MONSTRES_PARTIE || []).find(p => p && p.idPersonnage === idPersonnage) || {};
    if (idCarte === "COMPAGNON_ATTAQUE") {
        const nomBete = (fiche.prenom || fiche.Prenom_Personnage || "").trim();
        return {
            Nom: fiche.nomAttaque || (nomBete ? `Attaque de ${nomBete}` : "Attaque du compagnon"),
            Effets_Compiles: [{ nom: "Attaque au contact", desc: "6 dégâts bruts (ni armure ni résistance)" },
                              { nom: "Course", desc: "jusqu'à 3 cases vers l'ennemi, sans fatigue", isMod: true }]
        };
    }
    return {
        Nom: "Morsure",
        Effets_Compiles: [{ nom: "Morsure au contact", desc: "7 dégâts physiques" },
                          { nom: "Traîne", desc: "jusqu'à 2 cases vers l'ennemi, sans fatigue", isMod: true }]
    };
};

// UNE DEMANDE DE CE POSTE REFUSÉE PAR LE CERVEAU (regime_cerveau.js, surRefus).
// Le tour n'a pas avancé : le joueur doit le voir, savoir pourquoi, et pouvoir
// jouer autre chose. La raison flotte au-dessus de son pion, les boutons et les
// bannières sont redessinés.
window.surRefusIntention = function(intention, raison) {
    const acteur = intention && intention.acteur;
    if (typeof window.tracerCombat === "function") {
        window.tracerCombat("↩️", `demande refusée rendue au joueur : ${intention && intention.type}`, String(raison || ""));
    }
    const tk = acteur && window.TOKENS_VTT_DATA ? window.TOKENS_VTT_DATA[acteur] : null;
    if (tk && typeof window.afficherMessageFlottantHex === "function") {
        const court = String(raison || "Refusé").replace(/^[^:]*:\s*/, "");
        window.afficherMessageFlottantHex(tk.q, tk.r, "Refusé : " + court.slice(0, 60), "#ffb74d");
    }
    if (typeof window.actualiserBoutonFinTour === "function") window.actualiserBoutonFinTour();
    if (typeof window.actualiserBannieresEpuisees === "function") window.actualiserBannieresEpuisees();
};

// Cette technique de classe a-t-elle déjà servi dans ce combat, pour ce héros ?
// (v511) Nico : « les totems du Chaman, ce n'est pas une fois par combat : il peut envoyer son totem, et le renvoyer quand
// il est détruit. » Une technique RÉUTILISABLE (`reutilisable`, app.js : le Totem) ne se grise que lorsqu'elle ne peut
// plus servir : tous les totems qu'il peut tenir sont déjà sur le terrain (totemsMax ; le cerveau le vérifie aussi,
// totems_pur.js, raisonRefusTotem). Son totem détruit, la bannière se rallume.
window.totemsDuChamanAuMax = function(etat, idChaman) {
    const c = etat && etat.combattants && etat.combattants[idChaman];
    if (!c) return false;
    const max = Math.max(0, Number(c.atouts && c.atouts.totemsMax) || 0);
    const debout = Object.values(etat.combattants).filter(x => x && x.totem && x.totem.idMaitre === idChaman && !x.aTerre).length;
    return debout >= Math.max(1, max);
};
window.techniqueClasseUtilisee = function(perso, idCarte) {
    if (!perso || !idCarte) return false;
    if (((window.TECHNIQUES_CLASSE || {})[idCarte] || {}).reutilisable) {
        const etatR = window.regimeDemande && typeof window.regimeDemande.etat === "function" ? window.regimeDemande.etat() : null;
        return idCarte === "CLASSE_TOTEM" ? window.totemsDuChamanAuMax(etatR, perso.idPersonnage) : false;
    }
    // L'ÉTAT DU COMBAT FAIT FOI. La fiche en mémoire peut porter les
    // techniques de la rencontre d'avant (on enchaîne les combats sans
    // recharger) ; l'état, lui, est celui de CETTE rencontre. Un état qui parle
    // d'une autre rencontre n'a rien joué de celle-ci.
    const etat = window.regimeDemande && typeof window.regimeDemande.etat === "function"
        ? window.regimeDemande.etat() : null;
    if (etat && etat.combattants) {
        const rencontre = (window.PARTIE_DATA || {}).ID_Rencontre;
        if (rencontre && etat.combat && etat.combat !== rencontre) return false;
        const c = etat.combattants[perso.idPersonnage];
        if (c) return (c.techniquesUtilisees || []).includes(idCarte);
    }
    const enRam = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === perso.idPersonnage) || perso;
    return (enRam.techniquesUtilisees || perso.techniquesUtilisees || []).includes(idCarte);
};

// =========================================================================
//  LANCER UNE TECHNIQUE DE CLASSE (son tour venu)
// =========================================================================
//  Le Mur de bouclier part tel quel, sur soi. Le Rempart demande un allié
//  ADJACENT : une petite fenêtre propose ceux qui sont à côté ; s'il n'y en a
//  aucun, rien ne part — le héros peut finir son tour autrement.
window.lancerTechniqueClasse = function(idCarte, idLanceur) {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const demande = window.regimeDemande;
    if (!demande || typeof demande.techniqueClasse !== "function") return;
    const t = (window.TECHNIQUES_CLASSE || {})[idCarte];
    if (!t) return;
    if (typeof window.masquerApercuCarteHD === "function") window.masquerApercuCarteHD(true);

    // L'Assaut mortel se vise sur le plateau : une zone de deux cases au
    // contact, qu'on tourne autour de soi (demarrerCiblage, moteur_effets.js).
    // Le Tir précis aussi, comme un tir ordinaire : un ennemi à 5 cases, en vue.
    // Le Charme fratricide, le Baiser du vampire et le Transfert aussi (Nico :
    // « enlève les noms et fais un ciblage visuel comme n'importe quel autre
    // sort »).
    // Les Pointes de glace (Profanateur) aussi : leur cône tourne autour de lui.
    // La Coulée de lave (Géomancien, v350) aussi : sa ligne tourne autour de lui.
    if (t.cible === "zoneDeux" || t.cible === "cone" || t.cible === "ligne" || idCarte === "CLASSE_TIR_PRECIS" || (window.TECHNIQUES_VISEES || {})[idCarte]) {
        if (typeof window.demarrerCiblage === "function") window.demarrerCiblage(idCarte, { idLanceur });
        return;
    }
    // Le Mur de terre (Géomancien) : les cases se touchent sur le plateau.
    if (t.cible === "murs") return window.ouvrirPoseMursTerre(idLanceur);
    // (v368) Le Totem du Chaman : l'effet, puis la case (totems.js).
    if (t.cible === "totem" && typeof window.ouvrirPoseTotem === "function") return window.ouvrirPoseTotem(idLanceur);
    if (!["allieAdjacent", "allieKO", "ennemiAdjacent", "ennemi", "combattant"].includes(t.cible)) {
        return demande.techniqueClasse(idLanceur, idCarte);
    }

    // Rempart : un allié DEBOUT à côté. Prise en charge (Médicus) : un allié
    // KO à côté — son pion n'est plus dessiné, mais sa case est retenue.
    // Baiser du vampire : un ENNEMI debout au contact.
    // Charme fratricide (Sorcier) : un ennemi debout à `portee` cases ou moins.
    // Transfert (Sorcier) : n'importe quel autre combattant debout à `portee`,
    // allié ou ennemi, même hors de vue.
    const relever = t.cible === "allieKO";
    const mordre = t.cible === "ennemiAdjacent";
    const echanger = idCarte === "CLASSE_TRANSFERT";
    const charmer = t.cible === "ennemi";
    // Tir précis (Pisteur) : un ennemi à `portee` cases, EN VUE.
    const tirer = idCarte === "CLASSE_TIR_PRECIS";
    const enVue = (id) => !t.ligneDeVue || typeof window.verifierLigneDeVueVTT !== "function"
        || window.verifierLigneDeVueVTT(ici, pos(id));
    const portee = Math.max(1, parseInt(t.portee) || 1);
    const lanceur = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idLanceur);
    const pos = (id) => (window.TOKENS_VTT_DATA || {})[id];
    const ici = pos(idLanceur);
    const dist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
    const estKO = (id) => typeof window.estCombattantMort === "function" && window.estCombattantMort(id);
    const monCamp = (lanceur || {}).camp || "Allié";
    const allies = (window.PERSOS_PARTIE || []).filter(p => p && p.idPersonnage !== idLanceur && !p.estIllusion
        && (echanger ? !estKO(p.idPersonnage)
            : (mordre || charmer) ? (p.camp || "Allié") !== monCamp && !estKO(p.idPersonnage)
            : !p.estMonstre && (p.camp || "Allié") === monCamp && estKO(p.idPersonnage) === relever)
        && ici && pos(p.idPersonnage)
        && ((charmer || echanger) ? dist(ici, pos(p.idPersonnage)) <= portee
                                  : dist(ici, pos(p.idPersonnage)) === 1)
        && enVue(p.idPersonnage));

    let fenetre = document.getElementById("fenetre-choix-rempart");
    if (!fenetre) {
        fenetre = document.createElement("div");
        fenetre.id = "fenetre-choix-rempart";
        fenetre.className = "fenetre-choix-rempart";
        document.body.appendChild(fenetre);
    }
    const fermer = () => { fenetre.style.display = "none"; };
    window.fermerChoixRempart = fermer;
    window.choisirAllieRempart = (idAllie) => {
        fermer();
        if (typeof window.jouerSonClic === "function") window.jouerSonClic();
        demande.techniqueClasse(idLanceur, idCarte, idAllie);
    };
    const echapper = (v) => String(v || "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    // Personne à relever : la Prise en charge ne part pas, elle n'est pas
    // consommée — elle resservira une autre manche.
    const titre = tirer ? "🪢 Lancer de bolas" : charmer ? "🌀 Charme fratricide" : echanger ? "🔄 Transfert"
        : mordre ? "🩸 Baiser du vampire" : relever ? "✚ Prise en charge" : "🛡️ Rempart";
    const question = tirer ? "Quel ennemi immobiliser pendant 2 manches ?"
        : charmer ? "Quel ennemi charmer ? Sa prochaine technique frappera un de ses alliés."
        : echanger ? "Avec qui échanger votre place ? (allié ou ennemi)"
        : mordre ? "Quel ennemi mordre ?" : relever ? "Quel allié relever ?" : "Quel allié protéger pendant 3 manches ?";
    const personne = (charmer || echanger)
        ? `Personne à ${portee} case${portee > 1 ? "s" : ""} ou moins${t.ligneDeVue ? ", en vue" : ""}. La technique n'est pas utilisée : finissez votre tour, elle resservira.`
        : mordre
        ? "Aucun ennemi n'est au contact. La technique n'est pas utilisée : finissez votre tour, elle resservira."
        : relever
        ? "Aucun allié KO n'est à côté de vous. La technique n'est pas utilisée : finissez votre tour, elle resservira."
        : "Aucun allié n'est à côté de vous. Rapprochez-vous, ou finissez votre tour.";
    fenetre.innerHTML = `
        <div class="choix-rempart-titre">${titre}</div>
        <div class="choix-rempart-texte">${allies.length ? question : personne}</div>
        <div class="choix-rempart-liste">${allies.map(a => `
            <button type="button" class="choix-rempart-allie" onclick="window.choisirAllieRempart('${echapper(a.idPersonnage)}')">
                ${(a.urlToken || a.urlCloudinary) && (mordre || charmer || echanger) ? `<img src="${echapper(globalThis.IMAGES.url(a.urlToken || a.urlCloudinary))}" alt="">` : a.urlCloudinary ? `<img src="${echapper(globalThis.IMAGES.url(a.urlCloudinary))}" alt="">` : ""}<span>${echapper(a.prenom || a.nom || a.idPersonnage)}</span>
            </button>`).join("")}</div>
        <button type="button" class="choix-rempart-annuler" onclick="window.fermerChoixRempart()">Annuler</button>`;
    fenetre.style.display = "flex";
};

// LES COULEURS DES DÉGÂTS ET DES SOINS (v263) : celles des chiffres qui
// s'envolent au-dessus des pions (COULEURS_CHIFFRE, pont_combat.js) — Nico :
// « assure-toi de remettre ces mêmes couleurs aux dégâts qui s'envolent ».
// Le pont est un module chargé à côté ; ce repli, identique, ne sert qu'avant
// lui (un banc qui isole ce fichier).
const COULEURS_CHIFFRE_REPLI = { physique: "#ff4c4c", magique: "#7fd0ff", mental: "#c9a2ff", brut: "#ff4c4c", soin: "#8cf08c" };
window.couleursChiffres = () => (window.pontCombat && window.pontCombat.COULEURS_CHIFFRE) || COULEURS_CHIFFRE_REPLI;
// L'or de la surpuissance.
const OR_SURPUISSANCE = "#f5c542";

// LES SYMBOLES DE L'ENCART (v263), dessinés ici et peints de la couleur du
// texte (currentColor) : l'explosion des dégâts physiques, la baguette des
// dégâts magiques, la tête qui ondule de la Distorsion mentale, la croix des
// soins, la cible de la distance.
const pointsEtoile = (branches, grand, petit, cx, cy) => Array.from({ length: branches * 2 }, (_, i) => {
    const a = Math.PI * i / branches - Math.PI / 2;
    const r = i % 2 ? petit : (Array.isArray(grand) ? grand[(i / 2) % grand.length] : grand);
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
}).join(" ");
const svgSymbole = (largeur, contenu) =>
    `<svg class="encart-symbole" viewBox="0 0 ${largeur} 24" width="${(largeur / 24 * 1.35).toFixed(2)}em" height="1.35em" aria-hidden="true">${contenu}</svg>`;
const SYMBOLES_ENCART = {
    physique: svgSymbole(24, `<polygon points="${pointsEtoile(10, [11.5, 9.5, 11, 9], 5, 12, 12)}" fill="currentColor"/>`
        + `<polygon points="${pointsEtoile(7, 5.2, 2.6, 12, 12.4)}" fill="#000" fill-opacity="0.28"/>`),
    magique: svgSymbole(24, `<line x1="3.5" y1="20.5" x2="13.5" y2="10.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>`
        + `<polygon points="${pointsEtoile(5, 5.4, 2.3, 16.5, 7.5)}" fill="currentColor"/>`
        + `<polygon points="${pointsEtoile(4, 2.2, 0.7, 21.5, 14)}" fill="currentColor"/>`
        + `<polygon points="${pointsEtoile(4, 1.8, 0.6, 9, 3)}" fill="currentColor"/>`),
    mental: svgSymbole(32, `<path d="M8.6 22v-3.4C5.9 17.5 4 14.9 4 11.8 4 7.5 7.5 4 11.9 4c3.8 0 6.9 2.7 7.6 6.2l1.8 3c.3.5 0 1-.6 1h-1.3v2.6c0 1.1-.9 2-2 2h-2.3V22z" fill="currentColor"/>`
        + [4, 7, 10].map((r, i) => `<path d="M${(21 + r * Math.cos(-0.85)).toFixed(1)} ${(10 + r * Math.sin(-0.85)).toFixed(1)} A${r} ${r} 0 0 1 ${(21 + r * Math.cos(0.85)).toFixed(1)} ${(10 + r * Math.sin(0.85)).toFixed(1)}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-opacity="${(1 - i * 0.25).toFixed(2)}"/>`).join("")),
    soin: svgSymbole(24, `<path d="M9.2 2.5h5.6a.8.8 0 0 1 .8.8v5.9h5.9a.8.8 0 0 1 .8.8v5.6a.8.8 0 0 1-.8.8h-5.9v5.9a.8.8 0 0 1-.8.8H9.2a.8.8 0 0 1-.8-.8v-5.9H2.5a.8.8 0 0 1-.8-.8V10a.8.8 0 0 1 .8-.8h5.9V3.3a.8.8 0 0 1 .8-.8z" fill="currentColor"/>`),
    cible: svgSymbole(24, `<circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="2"/>`
        + `<circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2"/>`
        + `<circle cx="12" cy="12" r="1.5" fill="currentColor"/>`
        + `<path d="M12 1v4M12 19v4M1 12h4M19 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`)
};
window.SYMBOLES_ENCART = SYMBOLES_ENCART;

// La nature d'un effet de carte qui frappe ou soigne : la même lecture du nom
// que celle du moteur (moteur_effets.js) — ni bouclier ni purification, qui ne
// sont pas des montants. Rien : ce n'est ni un dégât ni un soin.
window.natureEffetEncart = function(nom, desc) {
    const n = String(nom || "").toLowerCase();
    if (!n || n.includes("bouclier") || n.includes("purification")) return null;
    if (n.includes("soin") || n.includes("guérison")) return "soin";
    const distorsion = typeof window.estDistorsionMentale === "function"
        ? window.estDistorsionMentale(nom) : /distorsion|pouvoir/i.test(n);
    if (distorsion) return "mental";
    const sombre = (typeof window.estEffetTenebres === "function" && window.estEffetTenebres(nom))
        || (typeof window.estEffetVampirisme === "function" && window.estEffetVampirisme(nom));
    if (sombre) return "magique";
    // Une attaque, ou un effet dont la description COMMENCE par ses dégâts
    // (« 7 dégâts physiques » d'une morsure de créature) — pas « Annule 20 %
    // des dégâts » d'un Contre ou d'une Absorption.
    const texte = String(desc || "").toLowerCase();
    if (n.includes("attaque") || /^\s*\d+(?:[.,]\d+)?\s+d[ée]g[âa]ts?/.test(texte)) {
        return (n.includes("magique") || /d[ée]g[âa]ts?\s+magique/.test(texte)) ? "magique" : "physique";
    }
    return null;
};

// LA DISTANCE DE L'ENCART (v263) : le nombre seul, à côté d'une petite cible,
// en haut à droite de l'encart. La même portée que la carte en grand
// (distanceAAfficher, moteur_effets.js) ; sinon celle qu'écrit la carte ; rien
// pour une technique de contact.
window.distanceEncartCarte = function(dataCarte, lanceur) {
    const vraie = (lanceur && typeof window.distanceAAfficher === "function")
        ? window.distanceAAfficher(dataCarte, lanceur) : null;
    if (vraie) return { portee: vraie.portee, apportArme: vraie.apportArme || 0 };
    const effets = (dataCarte && dataCarte.Effets_Compiles) || [];
    for (const eff of effets) {
        const nom = typeof eff === "string" ? eff : (eff && eff.nom) || "";
        if (!/^Distance\b/.test(nom.trim()) || /\+/.test(nom)) continue;
        const texte = typeof eff === "string" ? eff : String(eff.desc || "");
        const m = texte.replace(/<[^>]*>/g, " ").match(/(\d+)/);
        const portee = m ? Number(m[1]) : 0;
        if (portee > 1) return { portee, apportArme: 0 };
    }
    return null;
};

// Les effets d'une carte, tels que l'encart de tour les annonce. "Initiative +"
// n'en fait pas partie : ce n'est pas un effet de jeu, et la carte ne
// l'affiche pas non plus.
//
// LES DÉGÂTS ET LES SOINS SE LISENT EN SYMBOLES (v263, Nico). Plus de texte :
// une explosion rouge et son montant pour des dégâts physiques, une baguette
// bleu ciel pour des dégâts magiques, une tête violet clair qui ondule pour la
// Distorsion mentale, une croix verte pour un soin — chacun dans la couleur de
// son chiffre qui s'envole. Un étalement s'écrit à côté du montant qu'il
// étale (« (Sur 2 Tours) ») au lieu d'avoir sa ligne. Le montant est celui
// qui tombera : surpuissance ou triche des créatures déjà comptées ; la
// surpuissance le dit d'un mot, en or, juste à côté. La distance est partie en
// haut à droite de l'encart (distanceEncartCarte) ; la zone est dessinée à côté.
//
// LES ÉTATS GARDENT LEUR LIGNE, ET LA RÈGLE SE LIT DANS LE TEXTE : pas de
// pourcentage dans l'encart. Toute description qui contient un « % » se réduit
// à son titre (« Peur », « Brûlé », « Bouclier magique ») ; les autres restent
// (« 2 hexagones » d'une Poussée). Une nouvelle chance qu'on ajoutera un jour
// au bestiaire suivra la règle sans qu'on y pense.
// `options.pourcentages` (v316, Nico : « le détail de pourcentage des effets,
// pour informatif ») : la carte du livre et l'aperçu de la Forge écrivent aussi
// les descriptions chiffrées en % (« 10 % de chance d'enflammer ») ; l'encart
// du combat, lui, reste court.
window.ligneEffetsCarte = function(dataCarte, lanceur, options) {
    const avecPourcentages = !!(options && options.pourcentages);
    const effets = (dataCarte && dataCarte.Effets_Compiles) || [];
    const lignes = [];
    const couleurs = window.couleursChiffres();
    // Une carte d'avant le renommage dit encore « Mots de pouvoirs ».
    const nomActuel = (t) => typeof window.nomEffetActuel === "function" ? window.nomEffetActuel(t) : t;
    const sansBalises = (t) => String(t || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const echapperAttr = (t) => String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

    // Le format d'une ligne d'état ou d'un autre effet, à un seul endroit.
    const ligneEffet = (nom, desc, estMod) => {
        const retrait = estMod ? "margin-left: 18px; margin-top: 4px;" : "margin-top: 8px;";
        const couleur = estMod ? "#ddd4c4" : "#f4efe4";
        const prefixe = estMod ? "↳ " : "• ";
        const detail = desc
            ? `<div style="color: #cfc6b6; font-size: 15px; font-style: italic; line-height: 1.3; margin-left: 14px;">${desc}</div>`
            : "";
        return `<div style="${retrait}">
                <div style="color: ${couleur}; font-weight: bold;">${prefixe}${nom}</div>
                ${detail}
            </div>`;
    };

    // LE MONTANT QUI TOMBERA VRAIMENT (Nico : « la triche et la surpuissance
    // doivent être prises en compte directement »), par les mêmes règles que le
    // moteur : la SURPUISSANCE d'une technique de héros forgée à 70 de fatigue
    // ou plus (app.js ; arrondie à l'unité, moteur_effets.js), la TRICHE d'une
    // créature selon le niveau du groupe, leader compris (bonusMonstreDe,
    // moteur_pur.js). Les cartes des créatures ne sont pas forgées : jamais de
    // surpuissance pour elles. La surpuissance se dit d'un mot, en or.
    // (v406) Le % de triche ne vaut que pour les DÉGÂTS ; un SOIN reçoit (v547) le %
    // de soins du niveau du groupe et celui du leader (appliquerSoinMonstre).
    const estCreature = !!(lanceur && (lanceur.estMonstre
        || (typeof window.estMonstre === "function" && window.estMonstre(lanceur.idPersonnage))));
    const multiplicateurSurpuissance = (lanceur && !estCreature && typeof window.multiplicateurSurpuissance === "function")
        ? window.multiplicateurSurpuissance(typeof window.fatigueDeSurpuissance === "function"
            ? window.fatigueDeSurpuissance(dataCarte, lanceur) : dataCarte.Fatigue)
        : 1;
    const atouts = lanceur && window.atoutRace?.(lanceur);
    const puissanceDe = nature => nature !== "soin" && atouts?.sansSurpuissanceOffensive
        ? (atouts.magieDuSang && window.carteAMagieDuSang?.(dataCarte) ? window.MULTIPLICATEUR_MAGIE_DU_SANG : 1)
        : multiplicateurSurpuissance;
    const mention = nature => puissanceDe(nature) > 1
        ? `<span class="encart-surpuissance" style="color: ${OR_SURPUISSANCE};">Surpuissance${options?.resumeForge ? " ×" + String(puissanceDe(nature)).replace(".",",") : ""}</span>`
        : "";
    const noyau = window.moteurPur || {};
    // (v416) Son % de dégâts aléatoire compris (aleaDegats, monstres.js).
    const commeLeNoyau = { estMonstre: true, palier: lanceur && (lanceur.Palier || lanceur.palier) || "", leader: !!(lanceur && lanceur.leader),
                           aleaDegats: Number(lanceur && lanceur.aleaDegats) || 0 };
    const triche = (estCreature && typeof noyau.bonusMonstreDe === "function")
        ? Number(noyau.bonusMonstreDe(commeLeNoyau)) || 0
        : 0;
    const soinCreature = estCreature && typeof noyau.appliquerSoinMonstre === "function"
        && !!Number(noyau.bonusSoinMonstreDe(commeLeNoyau));
    const montantReel = (texte, nature) => {
        const estSoin = nature === "soin";
        const puissance = puissanceDe(nature);
        if (puissance <= 1 && !(estSoin ? soinCreature : triche)) return texte;
        let v = parseFloat(String(texte).replace(",", ".")) || 0;
        if (puissance > 1) v = Math.round(v * puissance);
        if (estSoin) { if (soinCreature) v = Number(noyau.appliquerSoinMonstre(v, commeLeNoyau)) || 0; }
        // (v416) jamais sous zéro, comme le noyau (appliquerBonusMonstre) : l'aléa peut être négatif
        else if (triche) v = Math.max(0, v * (1 + triche / 100));
        return String(Math.round(v));
    };

    // L'ÉTALEMENT, par action : un effet de base et les sous-effets qui le
    // suivent. Posé sur une Distance ou une Zone, il vaut pour toute la carte,
    // comme dans le moteur (toursEtalementDeLaCarte, moteur_effets.js).
    const estEtalement = (nom) => {
        const n = String(nom || "").toLowerCase().trim();
        return n === "dot" || n.includes("étalement") || n.includes("etalement");
    };
    const toursDe = (desc) => {
        const t = sansBalises(desc);
        const m = t.match(/pendant\s+(\d+)\s+tours?/i) || t.match(/divis[ée]s?\s+par\s+(\d+)/i);
        return Math.max(2, m ? Number(m[1]) : 2);
    };
    const groupes = [];
    effets.forEach((eff, i) => {
        if (!eff || typeof eff === "string" || !eff.isMod || groupes.length === 0) groupes.push({ debut: i, base: eff, tours: 0, zone: false });
        const g = groupes[groupes.length - 1];
        g.fin = i;
        if (eff && typeof eff === "object") {
            if (estEtalement(eff.nom)) g.tours = Math.max(g.tours, toursDe(eff.desc));
            if (eff.isZone || eff.nom === "Zone") g.zone = true;
        }
    });
    const [premiere, seconde] = dataCarte?.Composants?.typesPartages || [];
    if (groupes[premiere] && groupes[seconde]) groupes[seconde].tours = groupes[premiere].tours;
    const bloc = dataCarte?.Composants?.bloc;
    if (bloc?.length && groupes[bloc[0]]?.tours) {
        for (const i of bloc) if (groupes[i]) groupes[i].tours = groupes[bloc[0]].tours;
    }
    const soinSurSoi = effets.some(e => e?.nom && ["physique","magique","mental"].includes(window.natureEffetEncart(e.nom, sansBalises(e.desc))));
    let toursDeLaCarte = 0;
    groupes.forEach(g => {
        const nomBase = g.base && typeof g.base === "object" ? g.base.nom : "";
        if (g.tours > 0 && (nomBase === "Distance" || g.zone)) toursDeLaCarte = Math.max(toursDeLaCarte, g.tours);
    });
    const toursPour = (i) => {
        const g = groupes.find(x => i >= x.debut && i <= x.fin);
        return Math.max(toursDeLaCarte, g ? g.tours : 0);
    };

    // Un montant de dégâts ou de soin : le symbole, le chiffre, l'or, l'étalement.
    const ligneMontant = (nature, nom, montant, tours, estMod) => {
        const couleur = couleurs[nature] || couleurs.physique;
        const retrait = estMod ? "margin-left: 18px; margin-top: 4px;" : "margin-top: 8px;";
        return `<div class="encart-montant" data-nature="${nature}" title="${echapperAttr(nom)}" style="${retrait} color: ${couleur};">`
            + SYMBOLES_ENCART[nature === "brut" ? "physique" : nature]
            + `<span class="encart-chiffre">${montant}</span>`
            + mention(nature)
            + (nature === "soin" && soinSurSoi ? '<small class="soin-sur-soi">sur soi</small>' : "")
            + (tours > 0 ? `<span class="encart-etalement">(Sur ${tours} Tours)</span>` : "")
            + `</div>`;
    };

    // (v472) Nico : « dans l'encart, mets les dégâts au lancement et dans la zone, pas la surpuissance classique » :
    // sur une carte à Persistance terrain, une attaque dit ses deux dégâts (surpuissance et triche déjà comptées),
    // arrondis ; la zone ne reprend que la PREMIÈRE attaque de la carte (creerZonePure), comme dans la Forge.
    const effetPersistance = (() => {
        const cache = window.EFFETS_BDD_CACHE || {};
        let e = null;
        (((dataCarte && dataCarte.Composants) || {}).actions || []).forEach(a => [a.baseEffetId, ...Object.keys(a.mods || {})].forEach(id => {
            const x = cache[id]; if (!e && x && /persistance/i.test(x.Nom || "")) e = x;
        }));
        if (!e && effets.some(f => f && typeof f === "object" && /persistance/i.test(f.nom || "")))
            e = Object.values(cache).find(x => x && /persistance/i.test(x.Nom || "")) || {};
        return e;
    })();
    const partsPersistance = effetPersistance && typeof window.reglagesPersistance === "function" ? window.reglagesPersistance(effetPersistance) : null;
    let attaqueZoneVue = false;
    const ligneMontantPersistance = (nature, nom, montant, estMod) => {
        const couleur = couleurs[nature] || couleurs.physique;
        const v = parseFloat(String(montant).replace(",", ".")) || 0;
        const lancement = Math.round(v * partsPersistance.lancement / 100);
        const zone = attaqueZoneVue && seconde === undefined ? null : Math.round(v * partsPersistance.zone / 100);
        attaqueZoneVue = true;
        const retrait = estMod ? "margin-left: 18px; margin-top: 4px;" : "margin-top: 8px;";
        return `<div class="encart-montant encart-montant-persistance" data-nature="${nature}" title="${echapperAttr(nom)}" style="${retrait} color: ${couleur};">`
            + SYMBOLES_ENCART[nature === "brut" ? "physique" : nature]
            + `<span class="encart-chiffre">${lancement}</span><span class="encart-persistance-lancement" style="color: #f0a35e; font-size: 0.8em; margin-left: 4px;">au lancement</span>`
            + (options?.resumeForge ? mention(nature) : "")
            + (zone !== null ? `<span style="color: #cfc6b6; margin: 0 6px;">·</span><span class="encart-chiffre">${zone}</span><span class="encart-persistance-zone" style="color: #5fd0bd; font-size: 0.8em; margin-left: 4px;">dans la zone</span>` : "")
            + `</div>`;
    };

    effets.forEach((eff, i) => {
        // Les vieilles cartes gardent des effets en simple texte : on les
        // affiche tels quels, sans description.
        if (typeof eff === "string") {
            const brut = nomActuel(eff.replace(/\s+/g, " ").trim());
            if (!brut || brut.indexOf("Initiative +") >= 0 || brut.indexOf("Distance") >= 0) return;
            lignes.push(`<div style="margin-top: 6px; color: #f4efe4;">• ${brut}</div>`);
            return;
        }
        if (!eff || !eff.nom) return;
        if (eff.nom.indexOf("Initiative +") === 0) return;
        // La zone est dessinée à côté, la distance est en haut à droite.
        if (eff.isZone || eff.nom.indexOf("Distance") >= 0) return;
        // L'étalement s'écrit sur le montant qu'il étale.
        if (estEtalement(eff.nom)) return;

        const nom = nomActuel(eff.nom);
        const nature = window.natureEffetEncart(eff.nom, sansBalises(eff.desc));
        const chiffre = nature ? sansBalises(eff.desc).match(/(\d+(?:[.,]\d+)?)/) : null;
        // (v474) Nico : « dans l'encart avec le résumé de la technique, pour une technique avec persistance, affiche
        // juste les dégâts finaux au lancement et dans la zone » : la ligne de la Persistance elle-même s'efface (ses
        // deux dégâts la disent), et sous l'attaque, pas de détail en %.
        if (partsPersistance && /persistance/i.test(eff.nom)) return;
        if (nature && chiffre) {
            if (partsPersistance && nature !== "soin") { lignes.push(ligneMontantPersistance(nature, nom, montantReel(chiffre[1], nature), !!eff.isMod)); return; }
            else lignes.push(ligneMontant(nature, nom, montantReel(chiffre[1], nature).replace(".", ","), toursPour(i), !!eff.isMod));
            // (v316) Ce que le montant porte en % (une chance, une part), écrit dessous.
            if (avecPourcentages && !options?.resumeForge) {
                const pc = sansBalises(eff.desc).split(/(?<=[.;])\s+/).filter(x => /%/.test(x)).join(" ");
                if (pc) lignes.push(`<div class="encart-detail-pourcent" style="margin-left: ${eff.isMod ? 32 : 14}px; color: #cfc6b6; font-style: italic; font-size: 15px;">${pc}</div>`);
            }
            return;
        }
        if (options?.resumeForge) {
            const chance = sansBalises(eff.desc).match(/\d+(?:[.,]\d+)?\s*%/)?.[0];
            lignes.push(ligneEffet(nom + (chance ? " " + chance : ""), "", !!eff.isMod));
            return;
        }
        const montreDesc = eff.desc && (avecPourcentages || !/%/.test(eff.desc));
        lignes.push(ligneEffet(nom, montreDesc ? eff.desc : "", !!eff.isMod));
    });

    if (lignes.length === 0) return `<span style="color: #a89f91; font-style: italic;">Aucun effet</span>`;
    return lignes.join("");
};

// La couleur d'un combattant : la sienne s'il en a une, le rouge de sang des
// créatures sinon. Elle habille le nom de sa technique dans la fenêtre de tour.
window.couleurCombattant = function(perso) {
    const estCreature = !!(perso && perso.estMonstre)
        || (typeof window.estMonstre === "function" && perso && window.estMonstre(perso.idPersonnage));
    if (estCreature) return "#e63946";
    const c = perso && perso.couleur;
    return (typeof c === "string" && /^#[0-9a-fA-F]{3,8}$/.test(c)) ? c : "#e8d5a5";
};

// Le dessin de la zone d'une technique, en hexagones — le même que sur la carte
// en grand format, mais aux couleurs du combattant et en plus lisible de loin.
window.dessinZoneCarte = function(dataCarte, couleur, rayonHex) {
    const actions = (dataCarte && dataCarte.Composants && dataCarte.Composants.actions) || [];
    let hexesZone = [];
    let aDistance = false;
    actions.forEach(act => {
        if (act.zoneHexes && act.zoneHexes.length > 0) hexesZone = act.zoneHexes;
        if (act.mods && Object.keys(act.mods).some(id => /DISTANCE/i.test(id))) aDistance = true;
    });
    (dataCarte && dataCarte.Effets_Compiles || []).forEach(eff => {
        if (eff && typeof eff === "object" && typeof eff.nom === "string" && eff.nom.indexOf("Distance") === 0) aDistance = true;
    });
    if (hexesZone.length === 0) return "";

    const rayon = rayonHex || 15;
    let polygones = "";
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    for (let q = -3; q <= 3; q++) {
        for (let r = Math.max(-3, -q - 3); r <= Math.min(3, -q + 3); r++) {
            const estCentre = (q === 0 && r === 0);
            const estLanceur = estCentre && !aDistance;
            const estPrise = hexesZone.some(h => h.q === q && h.r === r);
            if (!estPrise && !estLanceur) continue;

            // MÊME GÉOMÉTRIE QUE LA MAP DE COMBAT (Plateau.js, hexToPixel) :
            // hexagones à bord plat en haut, pour que la zone annoncée ait la
            // forme de celle qui tombera sur le plateau.
            const x = rayon * 1.5 * q;
            const y = rayon * Math.sqrt(3) * (r + q / 2.0);
            const remplissage = (estLanceur && !estPrise) ? "rgba(160, 160, 160, 0.75)" : couleur;

            let points = "";
            for (let i = 0; i < 6; i++) {
                const angle = Math.PI / 3 * i;   // coins à 0°, 60°… : bord plat en haut
                const px = x + rayon * Math.cos(angle);
                const py = y + rayon * Math.sin(angle);
                points += `${px.toFixed(1)},${py.toFixed(1)} `;
                minX = Math.min(minX, px); maxX = Math.max(maxX, px);
                minY = Math.min(minY, py); maxY = Math.max(maxY, py);
            }
            polygones += `<polygon points="${points.trim()}" fill="${remplissage}" fill-opacity="0.8" stroke="#ffffff" stroke-width="1.5" />`;
        }
    }
    if (minX === Infinity) return "";

    const marge = 4;
    const largeur = maxX - minX + marge * 2;
    const hauteur = maxY - minY + marge * 2;
    return `<svg width="${largeur.toFixed(0)}" height="${hauteur.toFixed(0)}"
                 viewBox="${(minX - marge).toFixed(1)} ${(minY - marge).toFixed(1)} ${largeur.toFixed(1)} ${hauteur.toFixed(1)}"
                 style="filter: drop-shadow(0 5px 10px rgba(0,0,0,0.9));">${polygones}</svg>`;
};

// Une seule ligne, donc : plutôt que de couper le texte, on rétrécit la police
// jusqu'à ce qu'il tienne — même parti pris que les titres des bannières.
function ajusterSurUneLigne(element, tailleMax, tailleMin) {
    if (!element) return;
    let taille = tailleMax;
    element.style.fontSize = taille + "px";
    while (taille > tailleMin && element.scrollWidth > element.clientWidth) {
        taille -= 1;
        element.style.fontSize = taille + "px";
    }
}

// =========================================================================
//  LA FENÊTRE DE TOUR (« le voile ») — L'AFFICHAGE
// =========================================================================
//  Le protocole (qui a fini de calculer, qui a fini de rejouer, quand la file
//  avance) vit dans sequence_tour.js. Ici on ne fait que peindre ce que ce
//  protocole raconte : qui joue, dans quel état, avec quelle technique, et pour
//  quel effet. Le tout est ici plutôt que là-bas parce que la mise à la bonne
//  taille (ajusterSurUneLigne) et la lecture des cartes appartiennent à ce
//  fichier depuis toujours.
// LES ÉTATS SOUS LE PORTRAIT DE L'ENCART, TOUJOURS À JOUR. Ils n'étaient
// redessinés qu'à l'ouverture du tour : un état qui tombait ensuite (brûlure
// arrivée à son terme, purification) restait sous le portrait — Nico voyait
// son héros « en feu » alors qu'il n'avait plus rien. Ils se relisent donc à
// chaque redessin de l'écran de combat (rafraichirAffichageCombat), sur la
// même fiche que la piste des états du héros, et un même état ne compte
// qu'une fois, comme là-bas.
// LE NOM NE PASSE JAMAIS SOUS LES ÉTATS (v265, Nico : « déplace un peu vers la
// droite le nom du personnage pour qu'il n'empiète pas sur les états »). Il
// part de sa place réglée (REGLAGES_HUD.encartNom, déjà un peu plus à droite) ;
// si une icône d'état le touche encore — l'image de la plaque décide des
// hauteurs —, il glisse juste à droite de la dernière.
window.eviterEtatsNomEncart = function() {
    const nom = document.getElementById("voile-tour-nom");
    const elEtats = document.getElementById("voile-tour-etats");
    const encart = document.getElementById("voile-tour-encart");
    const base = window.REGLAGES_HUD && window.REGLAGES_HUD.encartNom;
    if (!nom || !elEtats || !encart || !base) return;
    nom.style.left = base.x + "%";
    const L = encart.getBoundingClientRect().width;
    if (L <= 0 || elEtats.children.length === 0) return;
    const n = nom.getBoundingClientRect();
    let droite = -Infinity;
    [...elEtats.children].forEach(icone => {
        const r = icone.getBoundingClientRect();
        if (r.width > 0 && n.top < r.bottom - 1 && n.bottom > r.top + 1 && n.left < r.right) droite = Math.max(droite, r.right);
    });
    if (droite === -Infinity) return;
    const ecart = 0.012 * L;
    nom.style.left = (((droite + ecart) - encart.getBoundingClientRect().left) / L * 100) + "%";
};

window.actualiserEtatsEncart = function() {
    const elEtats = document.getElementById("voile-tour-etats");
    if (!elEtats || !elEtats.dataset.acteur) return;
    try { actualiserIconesEtatsEncart(elEtats); } finally { window.eviterEtatsNomEncart(); }
};
function actualiserIconesEtatsEncart(elEtats) {
    const perso = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === elEtats.dataset.acteur) || {};
    const vus = new Set();
    const etats = (window.etatsAffiches || ((l) => l || []))(perso.Etats_Alteres).filter(e => {
        if (!e || !e.nom || vus.has(e.nom)) return false;
        vus.add(e.nom);
        return true;
    });
    // LES RÉSISTANCES D'UNE CRÉATURE (app.js) : un petit rond par état, à la
    // suite de ses états — on voit à quoi elle résiste quand elle joue. Depuis
    // la v260, tout état peut y figurer (−25 % de chance de l'attraper).
    const resistances = typeof window.atoutCreature === "function"
        ? (window.atoutCreature(perso).resistances || []) : [];
    const signature = elEtats.dataset.acteur + "#" + etats.map(e => e.nom + ":" + e.duree).join("|")
        + "#" + resistances.join(",");
    if (elEtats.dataset.signature === signature) return;
    elEtats.dataset.signature = signature;
    // Les icônes seules, sous le pion : leur nom tiendrait mal dans une
    // colonne aussi étroite, et il est déjà dans l'infobulle.
    // La taille des icônes est posée par hud_disposition.js, en pourcentage
    // de la plaque : une image se dimensionne à la construction, elle ne
    // peut pas se contenter d'un pourcentage CSS ici.
    const tailleEtat = parseInt(elEtats.dataset.taille) || 32;
    const attr = (t) => String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    const tours = (n) => `${n} tour${Number(n) > 1 ? "s" : ""}`;
    elEtats.innerHTML = etats.map(etat =>
        `<div class="icone-etat-encart" title="${attr(etat.nom)} (${etat.duree})" data-nom-encart="${attr(`${etat.nom} — ${tours(etat.duree)}`)}" style="line-height: 0;">${window.imageEtat(etat, tailleEtat)}</div>`
    ).join("") + resistances.map(nomEtat => {
        const el = (window.ELEMENTS_MAGIQUES || []).find(e => e.etat === nomEtat);
        const pct = window.RESISTANCE_ETAT_PCT || 25;
        const titre = el ? `Résiste : ${el.etat} (−${pct} % de chance, −${window.REDUCTION_SORT_RESISTE || 15} % des sorts de ${el.nom})`
                         : `Résiste : ${nomEtat} (−${pct} % de chance)`;
        const couleur = el ? el.couleur : ((window.COULEUR_ETAT || {})[nomEtat] || "#9e9e9e");
        const fond = el ? el.fond : "#2a1a0f";
        const symbole = el ? el.icone : ((window.SYMBOLES_ETATS || {})[nomEtat] || nomEtat.trim()[0] || "?");
        return `<div class="pastille-resistance" title="${titre}" data-nom-encart="${attr(`Résiste : ${nomEtat}`)}"
                     style="--el-couleur: ${couleur}; --el-fond: ${fond}; width: ${tailleEtat}px; height: ${tailleEtat}px; font-size: ${Math.round(tailleEtat * 0.55)}px;">${symbole}</div>`;
    }).join("");
    brancherBullesEncart(elEtats);
}

// TOUCHER UNE RÉSISTANCE (OU UN ÉTAT) DE L'ENCART DIT SON NOM (v267, Nico :
// « cliquer sur les bulles de résistance des ennemis ne fait pas passer le
// tour, mais affiche le nom de la résistance ») : le toucher s'arrête à
// l'icône — la fenêtre, dessous, lançait le tour au moindre toucher — et une
// bulle dit le nom, deux secondes.
function brancherBullesEncart(elEtats) {
    if (!elEtats || elEtats.dataset.bulles === "1") return;
    elEtats.dataset.bulles = "1";
    const arreter = (ev) => {
        const icone = ev.target && ev.target.closest ? ev.target.closest("[data-nom-encart]") : null;
        if (!icone || !elEtats.contains(icone)) return null;
        ev.stopPropagation();
        return icone;
    };
    elEtats.addEventListener("pointerdown", arreter);
    elEtats.addEventListener("click", (ev) => {
        const icone = arreter(ev);
        if (!icone) return;
        ev.preventDefault();
        if (typeof window.jouerSonClic === "function") window.jouerSonClic();
        window.montrerBulleEncart(icone, icone.dataset.nomEncart || "");
    });
}
window.montrerBulleEncart = function(icone, texte) {
    const encart = document.getElementById("voile-tour-encart");
    if (!encart || !icone || !texte) return null;
    encart.querySelectorAll(".bulle-nom-encart").forEach(b => b.remove());
    const bulle = document.createElement("div");
    bulle.className = "bulle-nom-encart";
    bulle.textContent = texte;
    const e = encart.getBoundingClientRect(), r = icone.getBoundingClientRect();
    bulle.style.left = ((r.left + r.width / 2 - e.left) / (e.width || 1) * 100) + "%";
    bulle.style.top = ((r.top - e.top) / (e.height || 1) * 100) + "%";
    encart.appendChild(bulle);
    clearTimeout(window.montrerBulleEncart._minuteur);
    window.montrerBulleEncart._minuteur = setTimeout(() => bulle.remove(), 2200);
    return bulle;
};

window.rafraichirVoileTour = function(queueParam, phaseParam) {
    const voile = document.getElementById("voile-tour-combat");
    if (!voile) return;

    const masquer = () => {
        voile.style.opacity = "0";
        voile.style.pointerEvents = "none";
        // Le retrait effectif attend la fin du fondu : sans ça la fenêtre
        // disparaît d'un coup et le plateau saute à l'œil.
        clearTimeout(voile._minuteurRetrait);
        voile._minuteurRetrait = setTimeout(() => {
            if (voile.style.opacity === "0") voile.style.display = "none";
        }, 460);
        const ok = document.getElementById("voile-tour-ok");
        if (ok) ok.style.display = "none";
        const consigne = document.getElementById("voile-tour-consigne");
        if (consigne) consigne.style.display = "none";
        const forcer = document.getElementById("voile-tour-forcer");
        if (forcer) forcer.style.display = "none";
    };

    if (document.getElementById("fenetre-combat")?.style.display !== "block") return masquer();

    const seq = window.SEQUENCE_TOUR;
    if (!seq || !seq.voile) return masquer();

    // LA CROIX ROUGE l'a écartée à la main pour qu'on puisse regarder le plateau.
    // Elle reste écartée tant que le tour retenu est le MÊME : dès qu'un
    // nouveau tour se présente, la fenêtre reprend sa place toute seule — sinon
    // on oublierait qu'on l'a fermée et on jouerait à l'aveugle. `revoirVoileTour()`
    // la rappelle tout de suite.
    if (window.VOILE_TOUR_MASQUE_DEBUG) {
        const marque = `${seq.acteur}|${seq.idCarte || ""}`;
        if (voile._tourMasqueDebug === undefined) voile._tourMasqueDebug = marque;
        if (voile._tourMasqueDebug === marque) return masquer();
        voile._tourMasqueDebug = undefined;
        window.VOILE_TOUR_MASQUE_DEBUG = false;
    } else {
        voile._tourMasqueDebug = undefined;
    }

    const partie = window.PARTIE_DATA || {};
    const queue = queueParam !== undefined ? queueParam : (partie.File_Attente_Combat || []);
    const phase = phaseParam !== undefined ? phaseParam : (partie.Phase_Combat || "Preparation");

    // Deux sources possibles pour « qui agit ». Quand la fenêtre parle d'un
    // ÉVÉNEMENT — un tour retenu par le OK, ou un tour en cours de relecture —
    // c'est l'événement qui fait foi : ce poste peut être en retard, la file
    // avoir déjà tourné, et le combattant du tour être mort depuis. On raconte
    // ce qu'on montre, pas ce que la base dit de l'instant présent.
    let tete;
    if (seq.evenement) {
        tete = { idPersonnage: seq.acteur, idCarte: seq.idCarte };
    } else {
        tete = (phase === "Resolution" && queue.length > 0) ? queue[0] : null;
        if (!tete || tete.idPersonnage !== seq.acteur) return masquer();
        if (typeof window.estCombattantMort === "function" && window.estCombattantMort(tete.idPersonnage)) return masquer();
    }

    const perso = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === tete.idPersonnage) || {};

    // LA PLAQUE DOIT ÊTRE MESURABLE AVANT QU'ON POSE QUOI QUE CE SOIT DESSUS.
    //
    // Tout ce qui se pose sur l'encart — la taille du portrait, celle du nom,
    // celle des icônes d'état — est un POURCENTAGE de la largeur réellement
    // rendue de la plaque. Or cette fonction ne rendait la fenêtre visible qu'à
    // sa toute fin : entre deux tours, la fenêtre se retire complètement
    // (display:none au bout de 460 ms), et le tour suivant trouvait donc une
    // plaque de largeur nulle. appliquerReglagesEncart renonce dans ce cas — et
    // le portrait gardait les mesures de la forme PRÉCÉDENTE.
    //
    // Deux défauts signalés en partie, une seule cause : le médaillon d'une
    // créature qui héritait de la hauteur d'un avatar en pied et sortait deux
    // fois trop gros, et l'avatar d'un héros qui, privé de sa hauteur, se
    // dessinait à la taille brute de son image et n'était plus lisible.
    //
    // On rend donc la fenêtre présente MAINTENANT. Elle reste transparente :
    // l'opacité ne monte qu'à la fin, après le reflow, et le fondu d'entrée est
    // intact. Le retrait en attente est annulé, sinon il la reprendrait au
    // milieu du tour.
    if (voile.style.display !== "block") {
        clearTimeout(voile._minuteurRetrait);
        voile.style.display = "block";
    }

    // LE GROS PION DU COMBATTANT. Une créature porte l'image commune des
    // ennemis, celle-là même qu'elle a sur le plateau et dans la piste : on
    // reconnaît qui frappe sans avoir à lire.
    const elPion = document.getElementById("voile-tour-pion");
    if (elPion) {
        const estCreature = !!perso.estMonstre
            || (typeof window.estMonstre === "function" && window.estMonstre(tete.idPersonnage));

        // DEUX FORMES, ET C'EST LE PORTRAIT QUI DÉCIDE.
        //
        // Le médaillon taille l'image au carré : parfait pour un pion de
        // plateau, désastreux pour un portrait en pied — il lui coupait la tête.
        // Un héros qui a un vrai portrait l'a donc ENTIER, plus grand, monté du
        // bas de l'écran ; une créature, ou un héros qui n'en a pas, garde son
        // médaillon. La bascule tient dans cette seule classe, et hud_disposition.js
        // la lit pour savoir laquelle des deux géométries poser.
        //
        // LE COMPAGNON DU PISTEUR montre son image de personnage, en entier,
        // comme un héros — pas son pion rond (Nico). Elle est en paysage : la
        // disposition la pose un peu plus bas (hud_disposition.js).
        const estCompagnon = !!perso.compagnonDe && !!perso.urlCloudinary;
        // UN PNJ NOMMÉ DU RÉCIT qu'on affronte (v278) montre son avatar, comme
        // un héros (Nico : « il faudra utiliser cet avatar dans le récap de la
        // compétence qui va être jouée dans le bandeau »).
        const pnjEnPied = estCreature && !estCompagnon && !!perso.pnjNomme && !!perso.urlCloudinary;
        const enPied = ((!estCreature || estCompagnon) && !!perso.urlCloudinary) || pnjEnPied;
        const boitePion = document.getElementById("voile-tour-pion-boite");
        if (boitePion && (boitePion.dataset.compagnon === "1") !== estCompagnon) {
            boitePion.dataset.compagnon = estCompagnon ? "1" : "";
            if (typeof window.appliquerReglagesEncart === "function") window.appliquerReglagesEncart();
        }
        if (boitePion && boitePion.classList.contains("pion-avatar-entier") !== enPied) {
            boitePion.classList.toggle("pion-avatar-entier", enPied);
            // La forme vient de changer : ses mesures ne sont plus les bonnes.
            if (typeof window.appliquerReglagesEncart === "function") window.appliquerReglagesEncart();
        }
        // LES DEUX REPLIS NE SONT PAS DÉCORATIFS. Une fiche sans portrait, ça
        // arrive ; et IMAGE_TOKEN_ENNEMI vit plus haut dans ce même fichier,
        // donc à portée en vraie page — mais pas forcément dans un banc qui
        // n'en charge qu'un morceau. Sans repli, `url` valait `undefined`, la
        // garde « a-t-elle changé ? » comparait undefined à undefined, l'image
        // n'était jamais posée, et le pion restait vide sans un mot.
        // Une créature : l'image de SON pion — un zombie y est un zombie.
        const pionCreature = estCreature && !estCompagnon && !pnjEnPied && typeof window.imagePionCreature === "function"
            ? window.imagePionCreature(perso, () => window.rafraichirVoileTour(queueParam, phaseParam))
            : null;
        const url = (estCreature && !estCompagnon && !pnjEnPied
            ? (pionCreature ? pionCreature.url : window.IMAGE_TOKEN_ENNEMI)
            : perso.urlCloudinary)
            || globalThis.IMAGES.url("img:Les_humains_h0ubwh.png");
        // Réécrire `src` à chaque battement relancerait le chargement de
        // l'image, et le pion clignoterait pendant tout le tour.
        if (elPion.dataset.url !== url) { elPion.dataset.url = url; elPion.src = globalThis.IMAGES.url(url); }
        const filtre = pionCreature && pionCreature.provisoire ? window.FILTRE_ZOMBIE_PROVISOIRE : "";
        if (elPion.style.filter !== filtre) elPion.style.filter = filtre;
    }

    const elNom = document.getElementById("voile-tour-nom");
    const nom = ((perso.prenom || "") + " " + (perso.nom || "")).trim() || "Combattant";
    if (elNom && elNom.dataset.nom !== nom) {
        elNom.dataset.nom = nom;
        elNom.textContent = nom;
        // LA TAILLE DE DÉPART VIENT DE L'ÉLÉMENT, pas d'un chiffre écrit ici.
        // Elle est posée en pourcentage de la plaque (hud_disposition.js) pour que
        // le texte rétrécisse avec elle sur un écran étroit. Un 42 en dur aurait
        // écrasé ce réglage à chaque rafraîchissement.
        const baseNom = parseFloat(elNom.dataset.base) || 42;
        ajusterSurUneLigne(elNom, baseNom, baseNom * 0.5);
    }

    // Les états qu'il porte, dans les mêmes icônes que le panneau latéral.
    const elEtats = document.getElementById("voile-tour-etats");
    if (elEtats) elEtats.dataset.acteur = tete.idPersonnage;
    window.actualiserEtatsEncart();

    let titre = "";
    let ligne = "";
    let dessinZone = "";
    let distance = null;
    // La couleur du combattant ne sert plus qu'au dessin de sa zone : le nom de
    // la technique est rouge pour tout le monde (voir plus bas).
    const couleur = window.couleurCombattant(perso);
    if (tete.idCarte === "REPOS_LONG") {
        titre = "Repos Long";
        ligne = `<div style="color: #e8d5a5;">• Concentration et souffle</div>`;
    } else {
        const dataCarte = window.donneesCarteCombattant(tete.idPersonnage, tete.idCarte);
        titre = dataCarte ? (dataCarte.Nom || "Technique") : "Technique";
        ligne = dataCarte ? window.ligneEffetsCarte(dataCarte, perso)
                          : `<span style="color: #a89f91; font-style: italic;">Technique inconnue de ce poste</span>`;
        if (dataCarte) dessinZone = window.dessinZoneCarte(dataCarte, couleur, 16);
        if (dataCarte) distance = window.distanceEncartCarte(dataCarte, perso);
    }

    const elCarte = document.getElementById("voile-tour-carte");
    const elEffets = document.getElementById("voile-tour-effets");
    const elZone = document.getElementById("voile-tour-zone");
    // Réajusté quand le titre change, MAIS AUSSI quand la place qu'on lui
    // laisse change (v266 : la distance, plus grosse, borne sa largeur ; la
    // mise en page de l'encart peut se poser après le premier titre).
    // Et tant qu'il déborde encore (un premier ajustement fait pendant que
    // l'encart n'avait pas de taille ne mesurait rien).
    const cleCarte = `${titre}|${elCarte ? elCarte.style.maxWidth : ""}|${elCarte ? elCarte.dataset.base : ""}`;
    if (elCarte && (elCarte.dataset.cle !== cleCarte || elCarte.scrollWidth > elCarte.clientWidth + 1)) {
        if (elCarte.textContent !== titre) elCarte.textContent = titre;
        const baseCarte = parseFloat(elCarte.dataset.base) || 26;
        ajusterSurUneLigne(elCarte, baseCarte, baseCarte * 0.5);
        elCarte.dataset.cle = elCarte.clientWidth > 0 ? cleCarte : "";
    }
    // Comparé à ce qu'on a écrit, pas à ce que le navigateur relit : un SVG ne
    // se relit pas mot pour mot, et l'encart se réécrirait à chaque battement.
    if (elEffets && elEffets.dataset.ecrit !== ligne) { elEffets.dataset.ecrit = ligne; elEffets.innerHTML = ligne; }
    if (elZone && elZone.innerHTML !== dessinZone) elZone.innerHTML = dessinZone;
    // LA DISTANCE, EN HAUT À DROITE (v263) : une petite cible et le nombre, en
    // blanc. Rien pour une technique de contact.
    const elDistance = document.getElementById("voile-tour-distance");
    const cleDistance = distance ? `${distance.portee}|${distance.apportArme}` : "";
    if (elDistance && elDistance.dataset.cle !== cleDistance) {
        elDistance.dataset.cle = cleDistance;
        elDistance.innerHTML = distance ? `${window.SYMBOLES_ENCART.cible}<span class="encart-distance-chiffre">${distance.portee}</span>` : "";
        elDistance.title = distance ? `Distance : ${distance.portee} case${distance.portee > 1 ? "s" : ""}`
            + (distance.apportArme > 0 ? ` (dont ${distance.apportArme} de l'arme)` : "") : "";
        elDistance.style.display = distance ? "" : "none";
    }

    // L'état de la barrière : ce que ce poste attend, et de qui.
    const elAttente = document.getElementById("voile-tour-attente");
    const elOk = document.getElementById("voile-tour-ok");
    const elForcer = document.getElementById("voile-tour-forcer");
    const etape = typeof window.etatSequenceTour === "function" ? window.etatSequenceTour() : null;

    // LE TOUR DU JOUEUR GARDE SON ENCART DU DÉBUT À LA FIN.
    //
    // C'est l'exception voulue : celui qui joue doit avoir sous les yeux ce que
    // fait la compétence qu'il vient de retenir, pendant qu'il vise et qu'il se
    // déplace. L'encart ne se lève donc pas au milieu de son tour, et surtout il
    // ne prend AUCUN clic — sans quoi il avalerait les clics de ciblage destinés
    // au plateau. Il s'en va tout seul quand la tête de file change.
    if (seq.monTour) {
        // Ni message d'attente ni bouton : il n'attend personne, c'est son tour.
        const att = document.getElementById("voile-tour-attente");
        if (att) att.textContent = "";
        const ok0 = document.getElementById("voile-tour-ok");
        if (ok0) ok0.style.display = "none";
        const co0 = document.getElementById("voile-tour-consigne");
        if (co0) co0.style.display = "none";
        const fo0 = document.getElementById("voile-tour-forcer");
        if (fo0) fo0.style.display = "none";
        voile.style.display = "block";
        voile.style.pointerEvents = "none";
        void voile.offsetWidth;
        voile.style.opacity = "1";
        return;
    }

    // Le joueur a appuyé sur OK : la fenêtre se lève pour laisser voir les
    // animations. Elle ne revient que si la barrière suivante fait attendre.
    if (etape && etape.masquee) return masquer();

    // LA CONSIGNE DU OK MONTE AU-DESSUS DE LUI (v267) : quand le OK attend un
    // toucher, son message (« Touchez l'écran pour voir ce tour ») se lit en
    // haut, juste sous la piste, et le bas de la plaque se tait ; les autres
    // messages (le tour qui se prépare, l'attente des joueurs) y restent.
    const okAttendu = !!(etape && etape.okVisible);
    const elConsigne = document.getElementById("voile-tour-consigne");
    if (elAttente && etape) {
        const texte = okAttendu && elConsigne ? "" : (etape.message || "");
        if (elAttente.textContent !== texte) elAttente.textContent = texte;
    }
    if (elConsigne) {
        const texte = okAttendu ? (etape.message || "") : "";
        if (elConsigne.textContent !== texte) elConsigne.textContent = texte;
        elConsigne.style.display = texte ? "block" : "none";
    }
    if (elOk) {
        elOk.style.display = okAttendu ? "inline-flex" : "none";
        // Juste sous la piste d'initiative, quelle que soit sa hauteur sur cet
        // écran : on lit son bas réel, relatif au voile qui porte le bouton.
        // La consigne d'abord, le OK dessous.
        if (elOk.style.display !== "none") {
            const piste = document.getElementById("piste-initiative");
            const basPiste = piste ? piste.getBoundingClientRect().bottom : 0;
            const hautVoile = voile.getBoundingClientRect().top;
            let haut = basPiste > 0 ? Math.round(basPiste - hautVoile + 10) : 130;
            if (elConsigne && elConsigne.style.display !== "none") {
                elConsigne.style.top = haut + "px";
                haut += Math.round(elConsigne.getBoundingClientRect().height || 22) + 8;
            }
            elOk.style.top = haut + "px";
        }
    }
    if (elForcer) elForcer.style.display = (etape && etape.forcerVisible) ? "block" : "none";

    voile.style.display = "block";
    // Le clic ne compte que lorsqu'il y a quelque chose à déclencher : sinon un
    // doigt posé au hasard pendant le calcul consommerait le OK à venir.
    voile.style.pointerEvents = (etape && (etape.okVisible || etape.forcerVisible)) ? "auto" : "none";
    // Un reflow avant de monter l'opacité, sinon le fondu d'entrée est sauté.
    void voile.offsetWidth;
    voile.style.opacity = "1";
};

// =========================================================================
//  GESTION VISUELLE DE LA CARTE DANS LE PANNEAU GAUCHE
// =========================================================================
window.actualiserEtatCarteCombat = function(simulationAction = null) {
    if (document.getElementById("fenetre-combat")?.style.display !== "block") return;

    const persoActuel = window.COMBAT_PERSOS_JOUEUR[window.COMBAT_INDEX_PERSO];
    if (!persoActuel) return;

    const partie = window.PARTIE_DATA || {};
    const queue = partie.File_Attente_Combat || [];
    const phase = partie.Phase_Combat || "Preparation";
    
    const persoInQueue = simulationAction ? { idCarte: simulationAction } : queue.find(q => q.idPersonnage === persoActuel.idPersonnage);

    // Dé-sélection visuelle si la carte en aperçu n'est plus finançable
    if (window.CARTE_EN_APERCU && !(persoInQueue && persoInQueue.idCarte)) {
        const dataSel = window.COMPETENCES_CACHE[window.CARTE_EN_APERCU];
        const coutSel = (typeof window.coutFatigueCarte === "function" ? window.coutFatigueCarte(dataSel, persoActuel) : (parseInt(dataSel && dataSel.Fatigue) || 0));
        // Le repos d'un Retour arrière en attente compte déjà (Oracle) : sans
        // lui, la compétence choisie après le Retour arrière était
        // désélectionnée au rafraîchissement suivant, quelques secondes après.
        const fatigueRestante = (persoActuel.fatigueActuelle !== undefined
            ? parseInt(persoActuel.fatigueActuelle)
            : (window.COMBAT_FATIGUE_ACTUELLE || 0))
            + (typeof window.bonusRetourArriere === "function" ? window.bonusRetourArriere(persoActuel) : 0)
            - (typeof window.reserveMaintenueBloquee === "function" ? window.reserveMaintenueBloquee(persoActuel) : 0);
        if (coutSel > fatigueRestante) {
            window.COUT_COMPETENCE_SELECTIONNEE = 0;
            document.querySelectorAll('.banniere-carte-combat').forEach(el => {
                el.dataset.actif = "false";
            });
            if (typeof window.masquerApercuCarteHD === "function") window.masquerApercuCarteHD();
        }
    }
    
    const deckEl = document.getElementById("combat-liste-competences");
    if (deckEl) deckEl.style.transition = "opacity 0.3s ease, filter 0.3s ease";

    // PLUS DE GRAND SABLIER À GAUCHE (demande de Nico) : le repos long
    // s'annonçait par un sablier géant, un titre et un texte posés sur le
    // côté gauche de l'écran. Il n'y a plus rien : la piste d'initiative
    // affiche déjà ⏳ pour ce tour-là.

    if (persoInQueue && persoInQueue.idCarte) {
        window.mettreAJourJaugeFatigue(0);

        // La carte retenue quitte l'écran, quelle qu'elle soit — c'était déjà
        // le cas du repos long, ça l'est maintenant de toutes les techniques.
        if (typeof window.masquerApercuCarteHD === "function") window.masquerApercuCarteHD(true);

        // Le portrait rapetisse APRÈS le rangement de la carte : masquer
        // l'aperçu rend au portrait sa taille pleine, et l'ordre inverse
        // annulait le rétrécissement dans la foulée — le repos long en
        // souffrait déjà.
        // Et seulement maintenant : le volet remonte. Ce rafraîchissement-là
        // est le filet du geste immédiat — il rattrape les postes qui
        // apprennent le choix par le réseau plutôt qu'au clic.
        if (typeof window.rangerDeckApresChoix === "function") window.rangerDeckApresChoix();
    } else {
        // 🔻 Si la phase est "Resolution", c'est qu'il a déjà joué et n'est plus dans la file : on grise son deck.
        //
        // MAIS PAS S'IL N'A JAMAIS JOUÉ. C'est le filet qui manquait : un poste
        // qui basculait la phase trop tôt condamnait le joueur en retard à
        // regarder son deck éteint pendant tout le combat, sans rien pouvoir
        // cliquer. Tant qu'il n'est pas noté comme ayant posé sa carte, ses
        // techniques restent vivantes — il rentre alors dans la file, et le
        // round se déroule normalement.
        const aDejaJoue = !persoActuel
            || ((window.PARTIE_DATA || {}).Ont_Joue_Ce_Round || []).includes(persoActuel.idPersonnage);
        // À terre : son deck s'éteint, comme celui d'un héros qui a joué.
        const aTerre = typeof window.herosATerre === "function" && window.herosATerre(persoActuel.idPersonnage);
        if (deckEl) {
            if ((phase === "Resolution" && aDejaJoue) || aTerre) {
                deckEl.style.opacity = "0.4";
                deckEl.style.pointerEvents = "none";
                deckEl.style.filter = "grayscale(100%)";
            } else {
                deckEl.style.opacity = "1";
                deckEl.style.pointerEvents = "auto";
                deckEl.style.filter = "none";
            }
        }
        const conteneurCarte = document.getElementById("apercu-carte-hd-competence");
        if (conteneurCarte && conteneurCarte.dataset.locked === "true") {
            conteneurCarte.dataset.locked = "false";
            if (typeof window.masquerApercuCarteHD === "function") window.masquerApercuCarteHD(true); 
        }
    }

    if (typeof window.actualiserBannieresEpuisees === "function") {
        window.actualiserBannieresEpuisees();
    }
};

window.actualiserBannieresEpuisees = function() {
    // LA FICHE FRAÎCHE (v241), comme les jauges (combattantCourant) : la
    // liste du volet peut garder l'objet d'avant la dernière nouvelle — celui
    // d'avant le gain d'énergie de fin de manche.
    const persoActuel = combattantCourant();
    if (!persoActuel) return;
    
    const fatigueMax = window.fatigueMaxCombattant(persoActuel);
    // LE RETOUR ARRIÈRE EN ATTENTE COMPTE ICI AUSSI. Le volet était dessiné avec
    // l'énergie d'après le repos (fatiguePourChoisir), puis ce rafraîchissement
    // — à chaque nouvelle de la partie — regrisait tout avec l'énergie d'avant :
    // l'Oracle voyait ses compétences s'éteindre quelques secondes après avoir
    // choisi son Retour arrière, sans avoir le temps d'en prendre une.
    // La même énergie que celle qui a dessiné le volet (fatiguePourChoisir).
    const fatiguePerso = typeof window.fatiguePourChoisir === "function"
        ? Number(window.fatiguePourChoisir(persoActuel)) || 0
        : (persoActuel.fatigueActuelle !== undefined ? parseInt(persoActuel.fatigueActuelle) : fatigueMax)
          + (typeof window.bonusRetourArriere === "function" ? window.bonusRetourArriere(persoActuel) : 0);

    const liste = document.getElementById("combat-liste-competences");
    if (!liste) return;

    const IMAGE_CADRE_NORMAL = globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png");
    const IMAGE_CADRE_EPUISE = globalThis.IMAGES.url("img:ban_epuis%C3%A9_otc70l.png");

    Array.from(liste.querySelectorAll('.banniere-carte-combat')).forEach(ban => {
        const idCarte = ban.id.replace("combat-carte-", "");
        const dataCarte = window.COMPETENCES_CACHE[idCarte];
        
        if (dataCarte) {
            const coutFatigue = (typeof window.coutFatigueCarte === "function" ? window.coutFatigueCarte(dataCarte, persoActuel) : (parseInt(dataCarte && dataCarte.Fatigue) || 0));
            const cadre = document.getElementById(`cadre-combat-${idCarte}`);

            // UNE TECHNIQUE DE CLASSE SE RELIT À CHAQUE FOIS, d'après la fiche
            // du héros (techniquesUtilisees, posée par le cerveau) : jouée
            // pendant que le volet était déjà dessiné, elle restait colorée.
            if (ban.classList.contains("banniere-technique-classe") && typeof window.techniqueClasseUtilisee === "function") {
                ban.dataset.techniqueUtilisee = String(window.techniqueClasseUtilisee(persoActuel, idCarte));
            }

            // Une technique de classe déjà jouée reste grisée, quel que soit le coût.
            // Une carte que l'arme en main interdit aussi : le volet la grise à
            // l'ouverture, ce rafraîchissement la rallumait.
            const blocageArme = typeof window.raisonBlocageCarte === "function"
                ? window.raisonBlocageCarte(persoActuel, dataCarte.Arme, idCarte) : null;
            if (coutFatigue > fatiguePerso || ban.dataset.techniqueUtilisee === "true" || blocageArme) {
                ban.classList.add("banniere-epuisee");
                if (cadre) cadre.style.backgroundImage = `url('${IMAGE_CADRE_EPUISE}')`;
            } else {
                ban.classList.remove("banniere-epuisee");
                if (cadre && ban.dataset.actif !== "true") cadre.style.backgroundImage = `url('${IMAGE_CADRE_NORMAL}')`;
            }
        }
    });
};

window.validerCarteCombat = async function(idCarte, idLanceur, options) {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    const persoActuel = window.COMBAT_PERSOS_JOUEUR[window.COMBAT_INDEX_PERSO];
    if (!persoActuel) return;

    const dataCarte = window.COMPETENCES_CACHE[idCarte];
    if (!dataCarte) return;

    // MÊME UNE CARTE QUI NE FRAPPE RIEN PASSE PAR LE CERVEAU. C'est par ici
    // que sortent les cartes qui n'ont personne à toucher : un lanceur
    // paralysé, une Illusion seule, un Bond seul. On demande une carte, sans
    // attaque ni altération : le cerveau paie l'énergie, ferme le tour, et
    // les trois écrans voient la même chose.
    if (window.regimeDemande && window.regimeDemande.actif()) {
        const qui = idLanceur || persoActuel.idPersonnage;
        if (typeof window.tracerCombat === "function") {
            window.tracerCombat("🎴", `carte sans cible pour ${qui}`,
                                `${idCarte} — ${(typeof window.coutFatigueCarte === "function" ? window.coutFatigueCarte(dataCarte, persoActuel) : (parseInt(dataCarte && dataCarte.Fatigue) || 0))} d'énergie`);
        }
        return await window.regimeDemande.carte(qui, {
            idCarte,
            attaques: [],
            alterations: [],
            coutFatigue: (typeof window.coutFatigueCarte === "function" ? window.coutFatigueCarte(dataCarte, persoActuel) : (parseInt(dataCarte && dataCarte.Fatigue) || 0)),
            // Une carte qui ne fait que se replier emporte sa case.
            trajet: options?.trajet || [],
            repli: (options && options.repli) || null
        });
    }
};

// =========================================================================
//  GESTION DES TOURS ET DE LA RÉINITIALISATION
// =========================================================================

window.DERNIER_TOUR_AFFICHE = 0; // Mémoire locale pour ne pas rejouer l'animation en boucle

// 1. Détecte le changement de tour et lance l'animation
window.verifierChangementTour = function(nouveauTour) {
    const fenetreCombat = document.getElementById("fenetre-combat");
    if (!fenetreCombat || fenetreCombat.style.display !== "block") return;
    // Le combat du récit se prépare encore (v278) : le « Tour 1 » attendra que
    // tout soit en place (combat_rp.js le rejoue alors).
    if (typeof window.combatRPEnPreparation === "function" && window.combatRPEnPreparation()) return;
    
    // Au lancement du combat (Tour 1) ou si le tour change
    if (window.DERNIER_TOUR_AFFICHE !== nouveauTour) {
        window.DERNIER_TOUR_AFFICHE = nouveauTour;
        window.animerTexteTour(nouveauTour);
    }
};

// 2. Joue l'animation CSS centrale
window.animerTexteTour = function(tour) {
    const divAnnonce = document.getElementById("annonce-tour-combat");
    if (!divAnnonce) return;
    
    divAnnonce.innerHTML = `<span>Tour</span> <span style="font-size: 2em; line-height: 0.8; margin-top: -15px;">${tour}</span>`;
    
    divAnnonce.classList.remove("anim-tour-pop");
    void divAnnonce.offsetWidth; 
    divAnnonce.classList.add("anim-tour-pop");
};

// 3. Le super bouton RESET
// `options.finDeCombat` (v267) : la carte se vide d'elle-même, le combat fini
// (verifierNettoyageFinCombat) — sans question, sans clic, et le butin déjà
// réparti reste en base : la fenêtre « Butin réparti » ne se ferme pas sous
// les yeux de ceux qui la lisent encore.
// UN RENFORT QUI N'EST PAS ENCORE ENTRÉ (v267, Nico : « les renforts ennemis
// se font en fin de tour, après les animations de régénération »). Son pion est
// posé dès que la manche change, mais il n'entre dans le combat qu'à son étape
// « arrivée », que le journal rejoue APRÈS la fin de manche : d'ici là, il reste
// caché. Seulement en plein combat (une manche passée, ou en résolution) : au
// début, les créatures paraissent avant que le combat ne s'ouvre. Un filet le
// montre au bout de 10 s quoi qu'il arrive.
const PREMIERE_VUE_EN_ATTENTE = {};
window.pionAttendSonEntree = function(id, pData) {
    if (!id || !pData || !pData.estMonstre || pData.compagnonDe || pData.zombie) return false;
    let etat = null;
    try {
        const regime = typeof window.regimeDuJeu === "function" ? window.regimeDuJeu() : null;
        etat = regime && typeof regime.etatAffiche === "function" ? regime.etatAffiche() : null;
    } catch (e) { etat = null; }
    if (!etat || !etat.combattants || etat.combattants[id]) { delete PREMIERE_VUE_EN_ATTENTE[id]; return false; }
    // Son arrivée est annoncée (animations_jeu.js) : c'est elle qui le montre.
    if (window.ARRIVEES_ANNONCEES && window.ARRIVEES_ANNONCEES[id]) return false;
    if (!(Number(etat.manche) >= 2 || etat.phase === "Resolution")) return false;
    if (!PREMIERE_VUE_EN_ATTENTE[id]) {
        PREMIERE_VUE_EN_ATTENTE[id] = Date.now();
        setTimeout(() => { if (typeof window.appliquerTokensVTT === "function") window.appliquerTokensVTT(window.TOKENS_VTT_DATA || {}); }, 10100);
    }
    return Date.now() - PREMIERE_VUE_EN_ATTENTE[id] <= 10000;
};

// =========================================================================
//  LE COMBAT FINI VIDE LA CARTE (v267)
// =========================================================================
//  Nico : « fais en sorte que quand le combat est terminé, ça fasse comme
//  Réinitialiser, pour vider la map combat ». Le combat est terminé quand sa
//  fin est écrite (Fin_Combat) ET qu'il n'y a plus rien à y lire : une défaite,
//  quelques secondes après le grand « Défaite » ; une victoire, quand le butin
//  est entièrement réparti (« Butin réparti »). Chaque poste le constate à
//  chaque notification de la partie ; un seul, celui qui réclame le premier le
//  nettoyage (Nettoyage_Fin_Combat, dans une transaction), réinitialise.
window.DELAIS_NETTOYAGE_FIN_MS = { defaite: 9000, victoire: 5000 };
let nettoyageFinProgramme = "";
window.combatTerminePourDeBon = function(partie) {
    const p = partie || window.PARTIE_DATA || {};
    const idRencontre = p.ID_Rencontre || "";
    const fin = p.Fin_Combat;
    if (!idRencontre || !fin || fin.idRencontre !== idRencontre) return null;
    if (p.Nettoyage_Fin_Combat === idRencontre) return null;
    if (fin.issue === "defaite") return "defaite";
    const butin = p.Butin;
    if (butin && butin.idRencontre === idRencontre && (butin.etape === "termine" || butin.resolu)) return "victoire";
    return null;
};
window.verifierNettoyageFinCombat = function(partie) {
    const issue = window.combatTerminePourDeBon(partie);
    if (!issue) return false;
    window.FIN_COMBAT_VUE_LE = Date.now();   // (v512) la fin vue : plus de repères d'apparition demandés un moment
    const idRencontre = (partie || window.PARTIE_DATA || {}).ID_Rencontre;
    if (nettoyageFinProgramme === idRencontre) return true;
    nettoyageFinProgramme = idRencontre;
    setTimeout(async () => {
        try {
            if (typeof window.modifierPartie !== "function") return;
            const pris = await window.modifierPartie((data) => {
                if ((data.ID_Rencontre || "") !== idRencontre || data.Nettoyage_Fin_Combat === idRencontre) return null;
                if (!window.combatTerminePourDeBon(data)) return null;
                return { resultat: true, maj: { Nettoyage_Fin_Combat: idRencontre } };
            });
            if (!pris) return;
            if (typeof window.tracerCombat === "function") window.tracerCombat("🧹", "combat terminé", "la carte du combat se vide");
            await window.reinitialiserCombat({ finDeCombat: true });
        } catch (e) {
            console.error("Nettoyage de fin de combat :", e);
            nettoyageFinProgramme = "";
        }
    }, (window.DELAIS_NETTOYAGE_FIN_MS || {})[issue] || 6000);
    return true;
};

// `options.rp` (v278) : un combat du récit prend le plateau (combat_rp.js) —
// sans question, et sans demander les repères : MIA_SPAWN les posera.
window.reinitialiserCombat = async function(options) {
    const finDeCombat = !!(options && options.finDeCombat);
    const pourLeRecit = !!(options && options.rp);
    if (!finDeCombat && !pourLeRecit && !confirm("Voulez-vous vraiment réinitialiser ce combat ? Tous les PV et la Fatigue seront restaurés, et le combat repassera au Tour 1.")) return;
    if (!finDeCombat && !pourLeRecit && typeof window.jouerSonClic === "function") window.jouerSonClic();

    // PENDANT TOUT CE QUI SUIT, ON NE JUGE PERSONNE À TERRE. Les fiches vont
    // traverser un instant à zéro point de vie avant de recevoir leurs valeurs
    // neuves : sans ce drapeau, les héros bien vivants entrent dans
    // Combattants_Hors_Jeu, n'en sortent plus, et la rencontre suivante se joue
    // sans eux (voir synchroniserCombattantsHorsJeu).
    window.REINITIALISATION_COMBAT_EN_COURS = true;

    // UN COMBAT QUE RIEN N'A CLOS COMPTE COMME FINI (Nico) : les blessures
    // « combats » des héros qui y étaient se décomptent, plus bas. Un combat
    // déjà clos (Fin_Combat de cette rencontre) les a déjà décomptées.
    const partieAvant = window.PARTIE_DATA || {};
    const rencontreReinit = partieAvant.ID_Rencontre || "";
    const combatNonClos = !!rencontreReinit
        && !(partieAvant.Fin_Combat && partieAvant.Fin_Combat.idRencontre === rencontreReinit);
    const herosDuCombat = new Set((window.PERSOS_PARTIE || [])
        .filter(p => typeof window.estHerosDuButin === "function" && window.estHerosDuButin(p))
        .map(p => p.idPersonnage));

    // La piste oublie l'ordre de la manche : celui de la rencontre d'avant n'a
    // plus rien à montrer, et il ferait apparaître des combattants effacés le
    // temps que la nouvelle file arrive.
    window.PISTE_MANCHE = { manche: 0, ordre: [] };

    // Et la piste des états oublie son tapis, pour la même raison : elle garde
    // l'ordre d'arrivée en mémoire, et cet ordre-là n'a plus d'objet.
    if (typeof window.oublierPisteEtats === "function") window.oublierPisteEtats();

    // LES MURS DE TERRE DU GÉOMANCIEN (et leurs gravats) partent TOUT DE SUITE
    // (Nico : « réinitialiser un combat n'enlève pas de suite les murs mis par
    // le Géomancien ») : avant la moindre écriture en base, qui peut prendre
    // son temps. Les autres écrans les effacent en voyant l'état du combat
    // disparaître (regime_cerveau.js).
    if (typeof window.effacerMursTerre === "function") window.effacerMursTerre();

    // LE COMBAT DU NOUVEAU RÉGIME SE FERME AUSSI, ET AVANT LE RESTE. Un état
    // publié qui survivrait à une réinitialisation serait pire qu'inutile : les
    // postes le liraient encore, avec ses positions et ses points de vie de la
    // rencontre d'avant, par-dessus le plateau qu'on vient de nettoyer. C'est
    // le bug du curseur resté sur le journal purgé, dans sa version la plus
    // visible.
    if (typeof window.regimeFermerLeCombat === "function") {
        try { await window.regimeFermerLeCombat(); } catch (e) { console.error("Fermeture du régime :", e); }
    }

    try {
        const { doc, getDoc, deleteDoc, updateDoc, deleteField } = await import("https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js");

        // A. Reset de la Partie (Tour 1, file vide)
        if (window.ID_PARTIE_COURANTE) {
            const partieRef = doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE);
            await updateDoc(partieRef, {
                File_Attente_Combat: [],
                Phase_Combat: "Preparation",
                Tour_Combat: 1,
                // Les repères d'apparition ne survivent pas à une réinitialisation :
                // le combat suivant se placera peut-être ailleurs sur la carte.
                Spawn_Allies: deleteField(),
                Spawn_Ennemis: deleteField(),
                // Le butin du combat précédent non plus. Il est déjà réparti :
                // ce qui a été pris est équipé, le reste est perdu. Le laisser
                // en base ferait traîner un butin réputé "de cette rencontre"
                // par-dessus le combat suivant. (Sauf la fin de combat
                // automatique : le butin réparti se lit encore — sans
                // rencontre, il ne se rejoue jamais, butinPerime.)
                ...(finDeCombat ? {} : { Butin: deleteField() }),
                Nettoyage_Fin_Combat: deleteField(),
                // Le suivi du round repart de zéro : personne n'est à terre,
                // personne n'a encore joué.
                Combattants_Hors_Jeu: [],
                Ont_Joue_Ce_Round: [],
                // La rencontre passée est close : sans cela, le prochain butin
                // s'attribuerait l'identifiant de l'ancienne.
                Difficulte_Rencontre: deleteField(),
                Apparition_Rencontre: deleteField(),
                // Ce que le cas de l'apparition changeait (v268).
                Apparition_Cas: deleteField(),
                Apparition_Butin: deleteField(),
                Pieges_Apparition: deleteField(),
                Pieges_Renfort: deleteField(),
                ID_Rencontre: deleteField(),
                // Le ménage qui suit prend plusieurs écritures (créatures,
                // pions, soins). Tant qu'il dure, aucun poste ne doit prendre
                // les cadavres du combat précédent pour une victoire fraîche et
                // ouvrir un butin fantôme. Le drapeau part dans la MÊME écriture
                // que l'effacement du butin : impossible de voir l'un sans
                // l'autre.
                Reinitialisation_En_Cours: Date.now()
            });

            // LE JOURNAL DU COMBAT PRÉCÉDENT N'A PLUS RIEN À RACONTER. On
            // l'efface et on remet son compteur à zéro dans la foulée : sans
            // ça, le combat suivant démarrerait avec des centaines de numéros
            // derrière lui, et un poste qui rejoint rejouerait une bataille qui
            // n'existe plus.
            if (typeof window.viderJournalCombat === "function") {
                await window.viderJournalCombat(window.ID_PARTIE_COURANTE);
            }
            if (window.PARTIE_DATA) {
                delete window.PARTIE_DATA.Spawn_Allies;
                delete window.PARTIE_DATA.Spawn_Ennemis;
                if (!finDeCombat) delete window.PARTIE_DATA.Butin;
                delete window.PARTIE_DATA.Difficulte_Rencontre;
                delete window.PARTIE_DATA.Apparition_Rencontre;
                delete window.PARTIE_DATA.ID_Rencontre;
            }
        }

        // A bis. Les Illusions ne survivent pas au combat : c'est le seul vrai "fin de combat"
        // disponible dans le jeu (pas de bouton dédié pour ça), donc leur nettoyage est accroché ici.
        // Les zones persistantes ne survivent pas à une réinitialisation de combat. Là encore,
        // updateDoc et pas setDoc/merge : sinon la map vide ne supprimerait rien du tout.
        if (window.ID_PARTIE_COURANTE) {
            window.ZONES_PERSISTANTES = {};
            if (typeof window.sauvegarderZonesPersistantes === "function") {
                await window.sauvegarderZonesPersistantes({}).catch(e => console.error(e));
            }
            if (typeof window.appliquerZonesPersistantes === "function") window.appliquerZonesPersistantes();
        }

        // A ter. Les monstres non plus ne survivent pas au combat : documents, pions,
        // initiative et réserve de renforts sont effacés d'un bloc (cf. monstres.js).
        if (typeof window.nettoyerMonstresCombat === "function") {
            await window.nettoyerMonstresCombat().catch(e => console.error(e));
        }

        // A quater. Les fantômes : pions et entrées d'initiative dont le combattant
        // n'existe plus (une fiche supprimée depuis un autre écran, un monstre
        // effacé à la main). Ils encombrent le plateau et l'ordre de passage.
        if (window.ID_PARTIE_COURANTE) {
            try {
                const existe = (id) => (window.PERSOS_PARTIE || []).some(p => p.idPersonnage === id);
                const partieRefF = doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE);
                const snapF = await getDoc(partieRefF);
                if (snapF.exists()) {
                    const ordreF = snapF.data().Ordre_Initiative || [];
                    const ordrePropre = ordreF.filter(existe);
                    if (ordrePropre.length !== ordreF.length) {
                        await updateDoc(partieRefF, { Ordre_Initiative: ordrePropre });
                        console.log(`🧹 ${ordreF.length - ordrePropre.length} combattant(s) disparu(s) retiré(s) de l'ordre d'initiative.`);
                    }
                }

                const fantomes = Object.keys(window.TOKENS_VTT_DATA || {}).filter(id => !existe(id));
                if (fantomes.length > 0) {
                    const vttRefF = doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE);
                    const majF = {};
                    fantomes.forEach(id => { delete window.TOKENS_VTT_DATA[id]; majF["Tokens." + id] = deleteField(); });
                    await updateDoc(vttRefF, majF).catch(e => console.error(e));
                    console.log(`🧹 ${fantomes.length} pion(s) fantôme(s) retiré(s) du plateau.`);
                }
            } catch (e) {
                console.error("Nettoyage des fantômes :", e);
            }
        }

        // A quinquies. Le plateau est vidé de TOUS ses pions, héros compris : la
        // rencontre suivante repose ses repères d'apparition, et le bouton
        // "Déployer les pions" redistribue tout le monde autour. Un pion de héros
        // laissé là où il était rendait ces repères inopérants pour son camp.
        // updateDoc sur le seul champ Tokens : les murs, le terrain difficile et
        // les tuiles effacées de la carte ne doivent pas partir avec.
        if (window.ID_PARTIE_COURANTE) {
            window.TOKENS_VTT_DATA = {};
            try {
                await updateDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), { Tokens: {} });
            } catch (e) {
                console.error("Vidage des pions du plateau :", e);
            }
            if (typeof window.appliquerTokensVTT === "function") window.appliquerTokensVTT({});
            window.TOKEN_SELECTIONNE = null;
        }

        const illusions = (window.PERSOS_PARTIE || []).filter(p => p.estIllusion);
        if (illusions.length > 0 && window.ID_PARTIE_COURANTE) {
            const vttRef = doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE);
            for (const illusion of illusions) {
                delete window.TOKENS_VTT_DATA[illusion.idPersonnage];
                await deleteDoc(doc(db, "Personnages", illusion.idPersonnage)).catch(e => console.error(e));
                await updateDoc(vttRef, { ["Tokens." + illusion.idPersonnage]: deleteField() }).catch(e => console.error(e));
            }
            if (typeof window.appliquerTokensVTT === "function") window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
        }

        // B. Reset des Personnages (Soin total de la Vie et de l'Énergie)
        if (window.PERSOS_PARTIE && window.PERSOS_PARTIE.length > 0) {
            for (let perso of window.PERSOS_PARTIE) {
                // Les illusions viennent d'être supprimées juste au-dessus, mais PERSOS_PARTIE
                // les contient encore (le snapshot Firestore n'est pas revenu). Les soigner
                // reviendrait à écrire dans un document effacé : updateDoc lève alors une
                // erreur qui interrompait TOUTE la boucle, laissant les personnages suivants
                // sans soin. On les saute donc explicitement.
                if (perso.estIllusion) continue;

                const pvMax = ((window.pvMaxCombattant ? window.pvMaxCombattant(perso) : (parseInt(perso.PV_Max) || 0) + (parseInt(perso.Dev_Mod_PV) || 0)) || 1);
                const fatigueMax = window.fatigueMaxCombattant(perso);

                // Mise à jour locale immédiate (évite d'attendre le snapshot)
                perso.PV_Actuels = pvMax;
                perso.fatigueActuelle = fatigueMax;
                perso.Bouclier_Max = 0;
                perso.Bouclier_Actuel = 0;
                // Brûlures, poisons, peurs : rien de tout cela ne survit à une
                // réinitialisation. Sans ce nettoyage, un personnage repartait au
                // tour 1 avec la pleine santé mais toujours empoisonné.
                perso.Etats_Alteres = [];

                // La copie du panneau gauche est un autre objet : sans elle, les
                // icônes d'état restaient affichées jusqu'au prochain redessin.
                const copiePanneau = (window.COMBAT_PERSOS_JOUEUR || []).find(p => p.idPersonnage === perso.idPersonnage);
                if (copiePanneau) {
                    copiePanneau.Etats_Alteres = [];
                    copiePanneau.PV_Actuels = pvMax;
                    copiePanneau.fatigueActuelle = fatigueMax;
                    copiePanneau.Bouclier_Max = 0;
                    copiePanneau.Bouclier_Actuel = 0;
                }

                const persoActuel = window.COMBAT_PERSOS_JOUEUR && window.COMBAT_PERSOS_JOUEUR[window.COMBAT_INDEX_PERSO];
                if (persoActuel && persoActuel.idPersonnage === perso.idPersonnage) {
                    window.COMBAT_PV_MAX = pvMax;
                    window.COMBAT_PV_ACTUELS = pvMax;
                    window.COMBAT_FATIGUE_MAX = fatigueMax;
                    window.COMBAT_FATIGUE_ACTUELLE = fatigueMax;
                }

                // Un échec sur un combattant (document supprimé entre-temps, coupure réseau)
                // ne doit jamais empêcher les suivants d'être soignés.
                const persoRef = window.refCombattant(perso.idPersonnage);
                const blessuresReinit = (herosDuCombat.has(perso.idPersonnage)
                    && typeof window.majBlessuresReinitialisation === "function")
                    ? window.majBlessuresReinitialisation(perso, combatNonClos) : null;
                if (blessuresReinit) perso.blessures = blessuresReinit.Blessures;
                await updateDoc(persoRef, {
                    PV_Actuels: pvMax,
                    Fatigue_Actuelle: fatigueMax,
                    Bouclier_Max: 0,
                    Bouclier_Actuel: 0,
                    Etats_Alteres: [],
                    ...(blessuresReinit || {})
                }).catch(e => console.error(`Reset de ${perso.idPersonnage} :`, e));
            }
        }

        if (typeof window.mettreAJourJaugePV === "function") window.mettreAJourJaugePV();
        if (typeof window.mettreAJourJaugeFatigue === "function") window.mettreAJourJaugeFatigue(0);
        if (typeof window.appliquerTokensVTT === "function") window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
        
        // Forcer la remise à zéro de la mémoire locale pour rejouer l'animation "Tour 1"
        window.DERNIER_TOUR_AFFICHE = 0;
        if (typeof window.verifierChangementTour === "function") {
            window.verifierChangementTour(1);
        }
        window.APPARITION_REPORTEE = false;
        // Réinitialiser, c'est repartir pour un combat : une fois les deux
        // repères posés, on enchaîne tout seul sur le déploiement des héros
        // puis sur la rencontre. Le MJ n'a plus qu'à choisir la difficulté.
        window.DEPLOIEMENT_APRES_REPERES = !pourLeRecit;
        if (typeof window.verifierPointsApparition === "function") window.verifierPointsApparition();

        // Le ménage est fini : les butins redeviennent possibles.
        if (window.ID_PARTIE_COURANTE) {
            await updateDoc(doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE), {
                Reinitialisation_En_Cours: deleteField()
            }).catch(e => console.error("Levée du verrou de réinitialisation :", e));
            if (window.PARTIE_DATA) delete window.PARTIE_DATA.Reinitialisation_En_Cours;
        }

        console.log("Le combat a été entièrement réinitialisé !");
        
    } catch (e) {
        console.error("Erreur lors de la réinitialisation du combat :", e);
    } finally {
        // On rend son jugement à la synchronisation, mais pas tout de suite :
        // les fiches neuves mettent encore un aller-retour à revenir de la base,
        // et juger avant leur retour ferait exactement le dégât qu'on évite.
        setTimeout(() => { window.REINITIALISATION_COMBAT_EN_COURS = false; }, 4000);
    }
};

// =========================================================================
//  GESTION DES ENNEMIS (SPAWN & RESET)
// =========================================================================

// Outil mutualisé : Cherche la case vide la plus proche du centre
// LES CASES DU PLATEAU (v268, les cases piégées) : celles que la carte dessine
// (renderMap, Plateau.js), sans les cases gommées ni les murs.
window.casesDuPlateau = function() {
    const P = window.PLATEAU_VTT;
    if (!P || typeof P.hexToPixel !== "function") return [];
    const L = Number(P.largeurLogique) || 1800, H = Number(P.hauteurLogique) || 1800, t = Number(P.hexSize) || 60;
    const rayon = Math.ceil(Math.sqrt((L / 2) ** 2 + (H / 2) ** 2) / t);
    const cases = [];
    for (let q = -rayon; q <= rayon; q++) {
        for (let r = Math.max(-rayon, -q - rayon); r <= Math.min(rayon, -q + rayon); r++) {
            const { x, y } = P.hexToPixel(q, r);
            if (x < t / 2 || x > L - t / 2 || y < t / 2 || y > H - t / 2) continue;
            const e = (typeof P.getCaseState === "function" && P.getCaseState(q, r)) || {};
            if (e.isDeleted || e.isBlocked) continue;
            cases.push({ q, r });
        }
    }
    return cases;
};

window.trouverHexLibreVTT = function(tokensData) {
    function estHexLibre(q, r) {
        if (!window.PLATEAU_VTT) return false;
        const state = window.PLATEAU_VTT.getCaseState(q, r);
        if (state.isDeleted || state.isBlocked) return false;
        for (let id in tokensData) {
            if (tokensData[id].q === q && tokensData[id].r === r) return false;
        }
        return true;
    }

    let radius = 0;
    while (radius < 20) {
        if (radius === 0) {
            if (estHexLibre(0, 0)) return { q: 0, r: 0 };
        } else {
            let q = -radius, r = radius;
            const directions = [ {dq: 1, dr: 0}, {dq: 0, dr: -1}, {dq: -1, dr: -1}, {dq: -1, dr: 0}, {dq: 0, dr: 1}, {dq: 1, dr: 1} ];
            for (let i = 0; i < 6; i++) {
                for (let j = 0; j < radius; j++) {
                    if (estHexLibre(q, r)) return { q, r };
                    q += directions[i].dq; r += directions[i].dr;
                }
            }
        }
        radius++;
    }
    return { q: 0, r: 0 }; 
};

// =========================================================================
//  POINTS D'APPARITION (ALLIÉS / ENNEMIS)
// =========================================================================
//  Deux repères invisibles posés sur le plateau au début du combat : les pions
//  des héros apparaissent autour du premier, ceux des créatures autour du
//  second, au hasard des cases libres. Sans eux, tout le monde s'entassait au
//  centre exact de la carte, joueurs et monstres mélangés.

window.PLACEMENT_APPARITION = null; // { etape: "Allié" | "Ennemi", nettoyer: fn }

// Distance en cases entre deux hexagones (coordonnées axiales).
function distanceHexVTT(a, b) {
    if (typeof window.hexDistanceVTT === "function") return window.hexDistanceVTT(a, b);
    return Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r),
                    Math.abs((-a.q - a.r) - (-b.q - b.r)));
}

// Une case libre tirée au sort autour d'un point, en élargissant le cercle tant
// qu'il n'y a pas de place. Sans point de repère, on retombe sur l'ancien
// comportement : la case libre la plus proche du centre.
window.trouverHexLibreAutour = function(tokensData, centre, rayon) {
    if (!centre || centre.q === undefined || centre.r === undefined) {
        return window.trouverHexLibreVTT(tokensData);
    }

    const estLibre = (q, r) => {
        if (!window.PLATEAU_VTT) return false;
        const state = window.PLATEAU_VTT.getCaseState(q, r);
        if (state.isDeleted || state.isBlocked) return false;
        for (let id in tokensData) {
            if (tokensData[id].q === q && tokensData[id].r === r) return false;
        }
        return true;
    };

    const rayonDepart = rayon || 2;
    for (let portee = rayonDepart; portee <= 20; portee++) {
        const candidates = [];
        for (let dq = -portee; dq <= portee; dq++) {
            for (let dr = -portee; dr <= portee; dr++) {
                const q = centre.q + dq, r = centre.r + dr;
                if (distanceHexVTT(centre, { q, r }) > portee) continue;
                if (estLibre(q, r)) candidates.push({ q, r });
            }
        }
        if (candidates.length > 0) {
            return candidates[Math.floor(Math.random() * candidates.length)];
        }
    }
    return window.trouverHexLibreVTT(tokensData);
};

// Le point d'apparition d'un camp, tel qu'il est enregistré pour cette partie.
// Les DEUX se reposent à chaque réinitialisation, cases peintes ou non (Nico,
// v263 : « quand on réinitialise un combat, on choisit encore les spawn joueur
// et ennemi, qui arrivent en premier sur la map ; ensuite les renforts
// viendront par les hexagones spawn »).
window.pointApparition = function(camp) {
    const partie = window.PARTIE_DATA || {};
    const point = camp === "Ennemi" ? partie.Spawn_Ennemis : partie.Spawn_Allies;
    if (!point || point.q === undefined || point.r === undefined) return null;
    return { q: point.q, r: point.r };
};

// =========================================================================
//  LES CASES D'APPARITION DES ENNEMIS (le pinceau SPAWN, v261)
// =========================================================================
//  Le MJ les peint sur la carte comme des murs : les RENFORTS entrent sur
//  l'une d'elles, libre, au hasard. Toutes prises, ils débordent sur une case
//  libre au contact de l'une d'elles. Sans case peinte, autour du repère.
//  Une case gommée ou murée par-dessus ne compte plus. Les créatures du départ,
//  elles, entrent autour du repère des ennemis (v263, casePremiereArriveeEnnemi).
window.casesSpawnEnnemis = function() {
    const grille = (window.PLATEAU_VTT && window.PLATEAU_VTT.gridState) || {};
    return Object.keys(grille)
        .filter(cle => grille[cle].isSpawnEnnemi && !grille[cle].isDeleted && !grille[cle].isBlocked)
        .map(cle => { const [q, r] = cle.split(",").map(Number); return { q, r }; });
};

// Une case d'apparition libre, tirée au sort — ou null s'il n'y en a aucune
// de peinte. Toutes prises (v262 : « ou adjacent au spawn si plus aucun spawn
// de libre et qu'ils soient tous encombrés »), une case libre AU CONTACT de
// l'une d'elles, au hasard ; puis à deux cases, et ainsi de suite.
window.trouverHexSpawnEnnemi = function(tokensData) {
    const cases = window.casesSpawnEnnemis();
    if (cases.length === 0) return null;
    const pions = Object.values(tokensData || {});
    const occupee = (q, r) => pions.some(t => t && t.q === q && t.r === r);
    const libres = cases.filter(c => !occupee(c.q, c.r));
    if (libres.length > 0) return libres[Math.floor(Math.random() * libres.length)];
    const peinte = new Set(cases.map(c => `${c.q},${c.r}`));
    for (let portee = 1; portee <= 20; portee++) {
        const vues = new Set(), autour = [];
        cases.forEach(c => {
            for (let dq = -portee; dq <= portee; dq++) for (let dr = -portee; dr <= portee; dr++) {
                const h = { q: c.q + dq, r: c.r + dr }, cle = `${h.q},${h.r}`;
                if (vues.has(cle) || peinte.has(cle) || distanceHexVTT(c, h) !== portee) continue;
                vues.add(cle);
                // À cette distance de la plus proche des cases peintes, pas plus loin.
                if (cases.some(x => distanceHexVTT(x, h) < portee)) continue;
                const etat = window.PLATEAU_VTT ? window.PLATEAU_VTT.getCaseState(h.q, h.r) : {};
                if (etat.isDeleted || etat.isBlocked || occupee(h.q, h.r)) continue;
                autour.push(h);
            }
        });
        if (autour.length > 0) return autour[Math.floor(Math.random() * autour.length)];
    }
    return window.trouverHexLibreAutour(tokensData, cases[Math.floor(Math.random() * cases.length)], 1);
};

// Où entre un RENFORT : sur une case peinte, sinon autour du repère des
// ennemis (et sans repère, au plus près du centre).
window.caseApparitionEnnemi = function(tokensData) {
    return window.trouverHexSpawnEnnemi(tokensData)
        || window.trouverHexLibreAutour(tokensData, window.pointApparition("Ennemi"), 2);
};

// Où entre une créature du DÉPART (la rencontre, le bouton PIONS) : autour du
// repère des ennemis posé à la réinitialisation (v263) ; sans repère, sur les
// cases peintes ; sans rien, au plus près du centre.
window.casePremiereArriveeEnnemi = function(tokensData) {
    const repere = window.pointApparition("Ennemi");
    if (repere) return window.trouverHexLibreAutour(tokensData, repere, 2);
    return window.trouverHexSpawnEnnemi(tokensData) || window.trouverHexLibreVTT(tokensData);
};

// Un clic franc : ni un glissement de carte, ni un appui prolongé, ni un
// pincement à deux doigts. Sur iPad, poser le doigt pour faire glisser le
// plateau ne doit surtout pas planter un point d'apparition au passage.
window.armerClicFrancPlateau = (surCase) => armerClicFrancPlateau(surCase);
function armerClicFrancPlateau(surCase) {
    const conteneur = document.getElementById("conteneur-plateau-vtt");
    if (!conteneur) return () => {};

    let departX = 0, departY = 0, departT = 0, franc = false, dernierToucher = 0;

    const debut = (x, y, nbDoigts) => {
        franc = nbDoigts <= 1;
        departX = x; departY = y; departT = Date.now();
    };
    const bouge = (x, y) => {
        if (Math.abs(x - departX) > 10 || Math.abs(y - departY) > 10) franc = false;
    };
    const fin = (x, y) => {
        if (!franc) return;
        franc = false;
        if (Date.now() - departT > 800) return;
        if (Math.abs(x - departX) > 10 || Math.abs(y - departY) > 10) return;

        surCase(x, y);
        return true;
    };

    // Un appui du doigt sur iPad déclenche le tactile, PUIS des événements de
    // souris que Safari synthétise juste derrière : le même geste posait alors les
    // deux repères d'un coup, au même endroit. On ignore donc toute souris qui
    // suit de près un contact tactile. Deux vrais appuis restent tous deux
    // tactiles, et ne se gênent pas — un simple délai de garde entre deux dépôts,
    // lui, aurait avalé le second appui du MJ s'il était un peu rapide.
    const fantomeDeDoigt = () => Date.now() - dernierToucher < 700;

    const surSouris = e => { if (fantomeDeDoigt()) return; debut(e.clientX, e.clientY, 1); };
    const surSourisBouge = e => { if (fantomeDeDoigt()) return; bouge(e.clientX, e.clientY); };
    const surSourisFin = e => { if (fantomeDeDoigt()) return; fin(e.clientX, e.clientY); };
    const surDoigt = e => { dernierToucher = Date.now(); if (e.touches.length > 0) debut(e.touches[0].clientX, e.touches[0].clientY, e.touches.length); };
    const surDoigtBouge = e => { dernierToucher = Date.now(); if (e.touches.length > 0) bouge(e.touches[0].clientX, e.touches[0].clientY); };
    const surDoigtFin = e => {
        dernierToucher = Date.now();
        if (e.changedTouches.length === 0) return;
        // Couper la source des événements de souris fantômes plutôt que de les
        // subir : le délai de garde ci-dessus reste là en second rideau.
        if (fin(e.changedTouches[0].clientX, e.changedTouches[0].clientY)) e.preventDefault();
    };

    // Le clic qui suit ne doit atteindre aucun autre gestionnaire : sans ce
    // barrage, le même geste sélectionnerait un pion ou tracerait un chemin.
    // Le bandeau de la demande fait exception, sinon son lien « Plus tard »
    // serait lui aussi bloqué et la demande deviendrait impossible à écarter.
    // LE BANDEAU DU MUR DE TERRE AUSSI (Nico : « j'ai posé des murs au sol mais
    // rien ne se passe quand je veux valider avec le bouton Lever les murs ») :
    // ses deux boutons ne recevaient jamais leur clic, le barrage l'arrêtait
    // en chemin.
    const barrage = e => {
        if (e.target && e.target.closest && e.target.closest("#placement-apparition, #bandeau-pose-murs")) return;
        e.stopPropagation();
    };

    conteneur.addEventListener("mousedown", surSouris, true);
    conteneur.addEventListener("mousemove", surSourisBouge, true);
    conteneur.addEventListener("mouseup", surSourisFin, true);
    conteneur.addEventListener("touchstart", surDoigt, true);
    conteneur.addEventListener("touchmove", surDoigtBouge, true);
    conteneur.addEventListener("touchend", surDoigtFin, { capture: true, passive: false });
    document.addEventListener("click", barrage, true);

    return () => {
        conteneur.removeEventListener("mousedown", surSouris, true);
        conteneur.removeEventListener("mousemove", surSourisBouge, true);
        conteneur.removeEventListener("mouseup", surSourisFin, true);
        conteneur.removeEventListener("touchstart", surDoigt, true);
        conteneur.removeEventListener("touchmove", surDoigtBouge, true);
        conteneur.removeEventListener("touchend", surDoigtFin, { capture: true });
        document.removeEventListener("click", barrage, true);
    };
}

// La case du plateau sous un point de l'écran, si elle est praticable.
window.caseSousLEcran = function(clientX, clientY) {
    const conteneur = document.getElementById("conteneur-plateau-vtt");
    if (!conteneur || !window.PLATEAU_VTT) return null;
    const canvasX = (clientX - window.VTT_POS_X) / window.VTT_SCALE;
    const canvasY = (clientY - window.VTT_POS_Y) / window.VTT_SCALE;
    const hex = window.PLATEAU_VTT.pixelToHex(canvasX, canvasY);
    if (!hex) return null;
    const state = window.PLATEAU_VTT.getCaseState(hex.q, hex.r);
    if (state.isDeleted || state.isBlocked) return null;
    return hex;
};

// La barre d'outils de combat descend du haut de l'écran par-dessus tout le
// reste : le bandeau se décale sous elle tant qu'elle est déployée, au lieu de
// disparaître derrière.
window.positionnerBandeauApparition = function() {
    const boite = document.getElementById("placement-apparition-boite");
    if (!boite) return;
    const menuDev = document.getElementById("menu-dev-combat");
    const deploye = menuDev && menuDev.classList.contains("ouvert");
    boite.style.marginTop = deploye
        ? (menuDev.getBoundingClientRect().height + 14) + "px"
        : "4vh";
};

window.arreterPlacementApparition = function() {
    if (window.PLACEMENT_APPARITION && window.PLACEMENT_APPARITION.nettoyer) {
        window.PLACEMENT_APPARITION.nettoyer();
    }
    window.PLACEMENT_APPARITION = null;
    const calque = document.getElementById("placement-apparition");
    if (calque) calque.style.display = "none";
};

// Le MJ (ou le premier poste à ouvrir le combat) pose les deux repères. Si un
// autre poste les a posés entre-temps, la demande se referme d'elle-même.
window.demarrerPlacementApparition = function() {
    if (window.PLACEMENT_APPARITION) return;
    const calque = document.getElementById("placement-apparition");
    const titre = document.getElementById("placement-apparition-titre");
    if (!calque || !titre) return;

    // On ne demande que ce qui manque — les deux, après une réinitialisation,
    // cases d'apparition peintes ou non (v263).
    const points = {};
    const etapeSuivante = (apres) => {
        if (!apres && !window.pointApparition("Allié")) return "Allié";
        if (!window.pointApparition("Ennemi")) return "Ennemi";
        return null;
    };

    const annoncer = (camp) => {
        titre.innerText = camp === "Ennemi"
            ? "Où apparaissent les ennemis ?"
            : "Où apparaissent les héros ?";
        titre.style.color = camp === "Ennemi" ? "#ff8b8b" : "#e8d5a5";
    };

    const poser = (clientX, clientY) => {
        const hex = window.caseSousLEcran(clientX, clientY);
        if (!hex) {
            if (typeof window.afficherMessageFlottantHex === "function") {
                const raté = window.PLATEAU_VTT ? window.PLATEAU_VTT.pixelToHex(
                    (clientX - window.VTT_POS_X) / window.VTT_SCALE,
                    (clientY - window.VTT_POS_Y) / window.VTT_SCALE) : null;
                if (raté) window.afficherMessageFlottantHex(raté.q, raté.r, "Case impraticable", "#ff4c4c");
            }
            return;
        }
        if (typeof window.jouerSonClic === "function") window.jouerSonClic();

        const etape = window.PLACEMENT_APPARITION.etape;
        if (etape === "Allié") points.allies = hex;
        else points.ennemis = hex;

        const suivante = etape === "Allié" ? etapeSuivante(true) : null;
        if (suivante) {
            window.PLACEMENT_APPARITION.etape = suivante;
            annoncer(suivante);
            return;
        }
        window.arreterPlacementApparition();
        window.enregistrerPointsApparition(points.allies, points.ennemis, true);
    };

    const premiere = etapeSuivante(false);
    if (!premiere) return;
    window.PLACEMENT_APPARITION = { etape: premiere, nettoyer: armerClicFrancPlateau(poser) };
    annoncer(premiere);
    window.positionnerBandeauApparition();
    calque.style.display = "flex";
};

window.enregistrerPointsApparition = async function(allies, ennemis, placementManuel = false) {
    const partie = window.ID_PARTIE_COURANTE;
    if (!window.ID_PARTIE_COURANTE) return;
    // Écriture immédiate en mémoire : la génération des pions qui suit ne doit
    // pas attendre l'aller-retour réseau pour connaître les deux repères.
    // Seuls les repères posés s'écrivent (un repère déjà posé n'est pas redemandé).
    const reperes = {};
    if (allies) reperes.Spawn_Allies = allies;
    if (ennemis) reperes.Spawn_Ennemis = ennemis;
    if (window.PARTIE_DATA) Object.assign(window.PARTIE_DATA, reperes);
    try {
        if (Object.keys(reperes).length > 0) {
            await updateDoc(doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE), reperes);
        }
        console.log("Points d'apparition enregistrés :", allies, ennemis);
    } catch (e) {
        console.error("Erreur d'enregistrement des points d'apparition :", e);
    }

    // Le premier placement et le rechargement du jeu n'ont pas le
    // drapeau local de réinitialisation. Seul le poste qui vient de
    // poser le dernier repère démarre la rencontre.
    if (partie !== window.ID_PARTIE_COURANTE || window.combatRPActif?.()) return;
    if (window.DEPLOIEMENT_APRES_REPERES || (placementManuel && areneVideAPreparer())) {
        window.DEPLOIEMENT_APRES_REPERES = false;
        await window.deployerCombatApresReperes();
    }
};

// Le déploiement d'un combat neuf : les pions des héros autour de leur repère,
// puis la fenêtre de rencontre pour choisir l'apparition des ennemis.
window.deployerCombatApresReperes = async function() {
    try {
        if (typeof window.genererTokensCombat === "function") await window.genererTokensCombat();
    } catch (e) {
        console.error("Déploiement des héros :", e);
    }
    // La fenêtre de rencontre s'ouvre après les héros : le MJ voit déjà son
    // groupe posé quand il choisit à quoi il va les confronter.
    if (typeof window.ouvrirGenerationRencontre === "function") window.ouvrirGenerationRencontre();
};

// Reporté à la main : on ne redemandera plus tant que la fenêtre reste ouverte.
window.APPARITION_REPORTEE = false;
window.reporterPointsApparition = function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    window.APPARITION_REPORTEE = true;
    window.arreterPlacementApparition();
};

// Appelée à l'ouverture du combat, puis à chaque mise à jour de la partie : elle
// lance la demande quand les repères manquent, et la referme dès qu'ils
// arrivent — y compris quand c'est un autre poste qui les a posés.
window.verifierPointsApparition = function() {
    const enCombat = document.getElementById("fenetre-combat")?.style.display === "block";
    // Un combat du récit en préparation : MIA_SPAWN pose les repères.
    const recitPrepare = typeof window.combatRPEnPreparation === "function" && window.combatRPEnPreparation();
    // (v512) Nico : « on vient de perdre un combat, la fenêtre Défaite, mais ça bug figé car en dessous on doit choisir une
    // zone d'apparition pour les ennemis au lieu de clôturer le combat du récit ». Le nettoyage de fin de combat efface
    // les repères : on ne les redemande ni pendant un combat du récit (MIA_SPAWN les pose), ni une fois le combat fini.
    const p = window.PARTIE_DATA || {};
    const recit = typeof window.combatRPActif === "function" && window.combatRPActif();
    const fini = (!!p.Fin_Combat && !!p.ID_Rencontre && p.Fin_Combat.idRencontre === p.ID_Rencontre) || !!p.Nettoyage_Fin_Combat
        || (Number(p.Reinitialisation_En_Cours) > 0 && Date.now() - Number(p.Reinitialisation_En_Cours) < 20000)
        || (Number(window.FIN_COMBAT_VUE_LE) > 0 && Date.now() - Number(window.FIN_COMBAT_VUE_LE) < 30000);
    const voileFin = document.getElementById("fin-combat-voile");
    const finAffichee = !!voileFin && voileFin.style.display !== "none" && voileFin.innerHTML.trim() !== "";
    if (!enCombat || recitPrepare || recit || fini || finAffichee) {
        window.arreterPlacementApparition();
        return;
    }

    const complets = !!window.pointApparition("Allié") && !!window.pointApparition("Ennemi");
    if (complets) {
        window.arreterPlacementApparition();
        return;
    }

    if (window.APPARITION_REPORTEE) return;

    // La partie n'est pas encore chargée : on repasse dans un instant plutôt que
    // de renoncer — l'ouverture du combat précède souvent la première lecture.
    if (!window.PARTIE_DATA || !window.PLATEAU_VTT) {
        clearTimeout(window.RAPPEL_APPARITION);
        window.RAPPEL_APPARITION = setTimeout(window.verifierPointsApparition, 400);
        return;
    }

    window.demarrerPlacementApparition();
};

// Le bouton 💀 des options de combat ouvre désormais la fenêtre de génération de
// rencontre (window.ouvrirGenerationRencontre, cf. monstres.js) : composition tirée
// au sort d'après le tableau des rencontres, noms trouvés par l'IA, stats héritées
// des gabarits. L'ancien ennemi de test générique (Sbire 50 PV) n'existe plus.

// 2. Bouton "Reset" : Soigne tous les ennemis à 100%
window.resetEnnemisTest = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.ID_PARTIE_COURANTE || !window.PERSOS_PARTIE) return;

    // Ne cible que les ennemis vivants
    const ennemis = window.PERSOS_PARTIE.filter(p => p.camp === "Ennemi" && p.statut !== "Mort");
    if (ennemis.length === 0) return;

    try {
        const { doc, writeBatch } = await import("https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js");
        const batch = writeBatch(db);

        ennemis.forEach(ennemi => {
            const ref = window.refCombattant(ennemi.idPersonnage);
            batch.update(ref, {
                PV_Actuels: (parseInt(ennemi.PV_Max) || 50) + (parseInt(ennemi.Dev_Mod_PV) || 0),
                Fatigue_Actuelle: window.fatigueMaxCombattant(ennemi)
            });
        });

        await batch.commit();
        console.log("🔄 Les ennemis ont récupéré toute leur santé et énergie !");
        
    } catch(e) {
        console.error("Erreur reset ennemis :", e);
    }
};

// Bouton coupe des paramètres de combat : termine le combat en un clic pour
// tester le butin, sans avoir à vraiment vaincre les ennemis un par un.
window.declencherVictoireTest = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.ID_PARTIE_COURANTE || !window.PERSOS_PARTIE) return;

    // Une illusion n'est pas un vrai ennemi : elle ne doit pas compter.
    const ennemis = window.PERSOS_PARTIE.filter(p => p.camp === "Ennemi" && !p.estIllusion && p.statut !== "Mort");
    if (ennemis.length === 0) return;

    try {
        const { writeBatch } = await import("https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js");
        const batch = writeBatch(db);

        // Volontairement SANS passer par window.marquerMonstreMort : elle ferait
        // entrer un renfort depuis la réserve à la place de chaque tombé, ce qui
        // empêcherait justement la victoire qu'on veut simuler ici.
        ennemis.forEach(ennemi => {
            const ref = window.refCombattant(ennemi.idPersonnage);
            batch.update(ref, { Statut: "Mort", PV_Actuels: 0 });
        });

        await batch.commit();
        // Les renforts qui attendent leur heure ne viendront plus : la victoire
        // ne les attend pas (combatGagne, loot.js).
        if (typeof window.sauvegarderReserveMonstres === "function") await window.sauvegarderReserveMonstres([]);
        console.log("🏆 Victoire de test : tous les ennemis sont terrassés.");
    } catch (e) {
        console.error("Erreur victoire de test :", e);
    }
};
