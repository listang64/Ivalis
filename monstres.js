// =========================================================================
//  IVALIS - MODULE DES MONSTRES
// =========================================================================
//  Ce module regroupe TOUT ce qui touche aux monstres, volontairement à part
//  du reste du code :
//
//   1. Les GABARITS (collection "Monstres_Modeles") : le tableau d'équilibrage
//      par archetype et par palier (Petit / Normal / Boss — plus d'Élite
//      depuis la v262). Ce sont des
//      modèles de stats, pas des monstres jouables : plus tard, un monstre nommé
//      pointera vers un gabarit pour en hériter.
//
//   2. Les MONSTRES POSÉS EN COMBAT (collection "Monstres") : ils ne vivent
//      plus dans "Personnages". Ils n'apparaissent donc plus dans la liste des
//      fiches de personnages, mais restent des combattants à part entière sur
//      le plateau (PV, fatigue, états altérés, initiative...).
//
//  Pour que le moteur de combat continue de fonctionner sans être réécrit, les
//  deux collections sont fusionnées à la volée dans window.PERSOS_PARTIE, et
//  toute écriture sur un combattant passe par window.refCombattant(), qui
//  route vers la bonne collection.
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import {
    collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, deleteField,
    onSnapshot, query, where, writeBatch
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const COLLECTION_GABARITS = "Monstres_Modeles";
const COLLECTION_MONSTRES = "Monstres";

// =========================================================================
//  1. LE TABLEAU D'ÉQUILIBRAGE DE RÉFÉRENCE
// =========================================================================
//  Valeurs de départ, reprises telles quelles du tableau Numbers de Nico. Elles
//  ne servent qu'à AMORCER la base la première fois : une fois en base, c'est
//  la base qui fait foi et c'est elle qu'on modifie depuis l'outil.
// =========================================================================

// Les colonnes du tableau, dans l'ordre d'affichage. `cap` reprend les plafonds
// écrits dans les en-têtes du tableau d'origine.
export const COLONNES_GABARIT = [
    { cle: "PV",             titre: "PVs",             pourcent: false },
    { cle: "Res_Physique",   titre: "Rés Phys",        pourcent: true,  cap: 70 },
    { cle: "Res_Magique",    titre: "Rés mag",         pourcent: true,  cap: 70 },
    { cle: "Parade_Esquive", titre: "Parade/Esquive",  pourcent: true,  cap: 50 },
    { cle: "Fatigue_Max",    titre: "Fatigue max",     pourcent: false },
    { cle: "Regeneration",   titre: "Regen",           pourcent: true },
    { cle: "Repos_Long",     titre: "Repos long",      pourcent: true },
    { cle: "Nombre_Actions", titre: "Nombre d'action", pourcent: false },
    { cle: "XP_Groupe",      titre: "XP pour le groupe", pourcent: false }
];

// [PV, RésPhys, RésMag, Parade/Esquive, FatigueMax, Regen, ReposLong, NbActions, XP]
// Plus de ligne Élite (Nico, v262 : « les types de monstres, maintenant :
// Petits, Normaux, Boss — enlève les lignes Élite du tableau »).
const VALEURS_DEFAUT = {
    "DPS CAC": {
        "Petit":  [40, 15, 10,  5,  80, 50, 100, 1,  40],
        "Normal": [70, 20, 15, 15, 120, 30,  90, 1, 100],
        "Boss":   [240, 40, 25, 15, 220, 40,  70, 2, 800]
    },
    "TANK CAC": {
        "Petit":  [50, 25,  0, 20,  60, 50, 100, 1,  40],
        "Normal": [90, 30, 20, 20,  90, 30,  90, 1, 100],
        "Boss":   [250, 50, 30, 35, 170, 40,  70, 2, 800]
    },
    // Le tableau d'origine ne prévoit pas de Boss pour le Soutien.
    "SOUTIEN": {
        "Petit":  [45, 10, 10, 10,  75, 50, 100, 1,  40],
        "Normal": [70, 20, 20, 10, 120, 30,  90, 1, 100]
    },
    "DPS MAGE CAC": {
        "Petit":  [40, 10, 15,  5,  80, 50, 100, 1,  40],
        "Normal": [70, 15, 20, 15, 120, 30,  90, 1, 100],
        "Boss":   [240, 25, 40, 15, 220, 40,  70, 2, 800]
    },
    "DPS DISTANCE": {
        "Petit":  [35, 10,  5, 10,  90, 50, 100, 1,  40],
        "Normal": [65, 15, 10, 15, 145, 30,  90, 1, 100],
        "Boss":   [225, 25, 25, 20, 240, 40,  70, 2, 800]
    },
    "DPS MAGE DISTANCE": {
        "Petit":  [35,  5, 10, 10,  90, 50, 100, 1,  40],
        "Normal": [65, 10, 15, 15, 145, 30,  90, 1, 100],
        "Boss":   [225, 25, 25, 20, 240, 40,  70, 2, 800]
    }
};

// Identifiant de document stable et lisible : "dps_cac__boss".
function cleGabarit(archetype, palier) {
    const nettoyer = (s) => (s || "")
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // enlève les accents
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
    return `${nettoyer(archetype)}__${nettoyer(palier)}`;
}

// Déplie le tableau de référence en documents prêts pour Firestore.
function construireGabaritsDefaut() {
    const gabarits = [];
    Object.keys(VALEURS_DEFAUT).forEach((archetype, ordreArchetype) => {
        const paliers = VALEURS_DEFAUT[archetype];
        Object.keys(paliers).forEach((palier, ordrePalier) => {
            const valeurs = paliers[palier];
            const gabarit = {
                Cle: cleGabarit(archetype, palier),
                Archetype: archetype,
                Palier: palier,
                Ordre_Archetype: ordreArchetype,
                Ordre_Palier: ordrePalier
            };
            COLONNES_GABARIT.forEach((colonne, i) => {
                gabarit[colonne.cle] = valeurs[i];
            });
            gabarits.push(gabarit);
        });
    });
    return gabarits;
}

// =========================================================================
//  2. ACCÈS BASE DE DONNÉES — GABARITS
// =========================================================================

window.GABARITS_MONSTRES = [];

// Lit les gabarits, et amorce la base avec le tableau de référence si elle est
// vide (ou s'il manque des lignes, par exemple après l'ajout d'un archetype
// côté code). Rien n'est jamais écrasé : on ne crée que ce qui manque.
window.chargerGabaritsMonstres = async function() {
    const parDefaut = construireGabaritsDefaut();
    let existants = {};

    const snap = await getDocs(collection(db, COLLECTION_GABARITS));
    // Les documents en « _ » ne sont pas des gabarits (les réglages de triche
    // et de marche, plus bas).
    snap.forEach(d => { if (!String(d.id).startsWith("_")) existants[d.id] = d.data(); });

    const manquants = parDefaut.filter(g => !existants[g.Cle]);
    if (manquants.length > 0) {
        const lot = writeBatch(db);
        manquants.forEach(g => lot.set(doc(db, COLLECTION_GABARITS, g.Cle), g));
        await lot.commit();
        manquants.forEach(g => { existants[g.Cle] = g; });
        console.log(`🐲 ${manquants.length} gabarit(s) de monstre amorcé(s) en base.`);
    }

    // On garde l'ordre du tableau de référence, quoi qu'il arrive en base. Les
    // anciennes lignes Élite restent en base, sans plus servir : elles ne
    // s'affichent plus et ne se tirent plus (v262).
    window.GABARITS_MONSTRES = Object.values(existants).filter(g => !estPalierElite(g.Palier)).sort((a, b) => {
        if (a.Ordre_Archetype !== b.Ordre_Archetype) return (a.Ordre_Archetype || 0) - (b.Ordre_Archetype || 0);
        return (a.Ordre_Palier || 0) - (b.Ordre_Palier || 0);
    });

    return window.GABARITS_MONSTRES;
};

function estPalierElite(palier) { return palier === "Élite" || palier === "Elite"; }

// Renvoie le gabarit correspondant à un archetype + palier (utile aux chapitres
// suivants : créer un monstre nommé qui hérite de ces stats).
window.gabaritMonstre = function(archetype, palier) {
    const cle = cleGabarit(archetype, palier);
    return (window.GABARITS_MONSTRES || []).find(g => g.Cle === cle) || null;
};

// =========================================================================
//  3. LES MONSTRES POSÉS EN COMBAT
// =========================================================================
//  Ils sont dans leur propre collection mais doivent rester invisibles pour le
//  moteur de combat, qui ne connaît que window.PERSOS_PARTIE. On tient donc un
//  registre de provenance, et on recompose la liste des combattants dès que
//  l'une des deux sources change.
// =========================================================================

window.SOURCE_COMBATTANTS = window.SOURCE_COMBATTANTS || {};
window.MONSTRES_PARTIE = [];
window.PERSOS_JOUEURS_PARTIE = [];

// ⚠️ Point de passage OBLIGATOIRE pour toute écriture visant un combattant :
// selon sa provenance, le document vit dans "Personnages" ou dans "Monstres".
window.refCombattant = function(idCombattant) {
    const source = window.SOURCE_COMBATTANTS[idCombattant] === COLLECTION_MONSTRES
        ? COLLECTION_MONSTRES
        : "Personnages";
    return doc(db, source, idCombattant);
};

window.estMonstre = function(idCombattant) {
    return window.SOURCE_COMBATTANTS[idCombattant] === COLLECTION_MONSTRES;
};

// Fusionne joueurs + monstres dans la liste unique que lit tout le combat.
window.recomposerCombattants = function() {
    // Un héros mis de côté depuis la liste (mode développeur) ne rejoint pas les
    // combattants : c'est ce seul filtre qui le retire du plateau, de la piste
    // d'initiative, du panneau, du décompte des joueurs prêts et des bulles de
    // noms — tout le moteur travaille à partir de cette liste.
    let joueurs = (window.PERSOS_JOUEURS_PARTIE || []).filter(p => p.actif !== false);
    // (v483) LE MODE ARÈNE (test, le clan nomade) : « avant chaque combat, choisir le personnage de chaque joueur,
    // indépendamment du personnage actif de l'histoire » — hors combat du récit, le choix de chacun remplace son actif.
    const arene = (window.PARTIE_DATA || {}).Arene_Choix, crp = (window.PARTIE_DATA || {}).Combat_RP;
    // (v491) Un seul joueur choisit les trois combattants, parmi tous les personnages (camp_pur.js, combattantsArene).
    if (arene && arene.Actif && !(crp && ["preparation", "en_cours", "narration"].includes(crp.Etat))) {
        const choisis = window.CAMP && window.CAMP.regles && window.CAMP.regles.combattantsArene
            ? window.CAMP.regles.combattantsArene(arene, window.PERSOS_JOUEURS_PARTIE || []) : null;
        if (choisis) joueurs = choisis.map(p => p.actif === false ? { ...p, actif: true } : p);   // un héros au repos combat quand même (le pilote le commande)
    }
    // (v525) En expédition, un combat du récit : les PNJ des places et les suiveurs choisis (expedition.js).
    if (typeof window.combattantsDuRecit === "function") joueurs = window.combattantsDuRecit(joueurs, window.PERSOS_JOUEURS_PARTIE || []);
    const monstres = window.MONSTRES_PARTIE || [];
    const fraiches = [...joueurs, ...monstres];

    // Le niveau du groupe suit : un héros qui monte, qui arrive ou qui part
    // passe tous par ici (v263).
    if (typeof window.actualiserNiveauGroupe === "function") {
        try { window.actualiserNiveauGroupe(); } catch (e) { console.error("Niveau du groupe :", e); }
    }

    // TANT QUE LE CERVEAU TIENT CE COMBAT, SES CHIFFRES FONT FOI — jamais ceux
    // que Personnages ou Monstres viennent de renvoyer. Ces documents ne
    // reçoivent plus une seule écriture de PV, fatigue, bouclier ou états
    // depuis que le combat vit dans l'état du cerveau : un geste sans rapport
    // avec le combat (une fiche corrigée, un monstre retouché) reconstruirait
    // sinon ce combattant à sa valeur d'AVANT le combat. Voir
    // fusionnerFichesCombat (pont_combat.js).
    const etatCerveauOuvert = typeof window.regimeDuJeu === "function" && window.regimeDuJeu()
        && window.regimeDuJeu().etatPublie();
    window.PERSOS_PARTIE = (etatCerveauOuvert && window.pontCombat
                            && typeof window.pontCombat.fusionnerFichesCombat === "function")
        ? window.pontCombat.fusionnerFichesCombat(fraiches, window.PERSOS_PARTIE, etatCerveauOuvert.combattants)
        : fraiches;

    // Un combattant dont le journal n'a pas encore rejoué le tour garde à
    // l'écran les valeurs déjà montrées : sinon sa vie se retire derrière la
    // fenêtre sombre, plusieurs secondes avant le coup qui la lui prend.
    //
    // Tout ce qui bouge ICI vient de la BASE, pas d'un calcul local : la trace
    // doit le dire, sans quoi une arrivée de Firebase pendant le tour d'une
    // créature se lit « [calcul IA] » et fait accuser le mauvais coupable.
    window.__TRACE_CAUSE = "[base]";
    try {
        if (typeof window.figerAffichageRetenus === "function") window.figerAffichageRetenus();
    } finally { window.__TRACE_CAUSE = null; }

    // Chaque fiche fraîche est remise sous surveillance : c'est ainsi que la
    // trace voit passer TOUS les changements de points de vie, avec leur cause.
    if (typeof window.surveillerLesCombattants === "function") window.surveillerLesCombattants();

    // Rafraîchit ce qui dépend de la liste des combattants, si le combat tourne.
    if (typeof window.appliquerTokensVTT === "function" && window.TOKENS_VTT_DATA) {
        window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
    }
    if (typeof window.afficherPisteInitiative === "function") window.afficherPisteInitiative();

    // LE REDESSIN D'UNE CRÉATURE A DISPARU AVEC LE PANNEAU LATÉRAL. Il servait
    // à rafraîchir sa fiche quand ses techniques venaient d'être forgées — le
    // panneau affichait encore « Aucune compétence mémorisée » alors que la
    // forge était terminée. Plus aucun écran ne montre le deck d'une créature.
    //
    // Pour les HÉROS, en revanche, le rafraîchissement reste indispensable :
    // sans lui, l'écran gardait les chiffres du moment où le combat s'était
    // ouvert — on voyait 48 d'énergie là où le poste d'à côté en voyait 18.
    if (typeof window.rafraichirAffichageCombat === "function") {
        window.rafraichirAffichageCombat();
    }

    // Qui est à terre ? La réponse doit être la MÊME sur les trois écrans, et
    // c'est ici qu'on voit changer les points de vie. La liste partagée est donc
    // mise à jour au passage — sans rien écrire quand elle est déjà juste, et
    // sans jamais juger un combattant que ce poste n'a pas encore chargé.
    if (typeof window.synchroniserCombattantsHorsJeu === "function") {
        Promise.resolve(window.synchroniserCombattantsHorsJeu())
            .catch(e => console.error("Suivi des combattants à terre :", e));
    }

    // Tous les ennemis sont-ils tombés ? La victoire (et son butin) se
    // détecte ici : c'est le seul endroit qui voit changer la liste des
    // monstres, qu'ils meurent au combat ou via la coupe de test.
    //
    // Sous try/catch : cette fonction reconstruit PERSOS_PARTIE, dont dépendent
    // le déploiement des pions, la génération de rencontre et tout le combat.
    // Une exception venue du butin ne doit jamais emporter ça avec elle.
    if (typeof window.verifierVictoireCombat === "function") {
        try { window.verifierVictoireCombat(); }
        catch (e) { console.error("Détection de victoire (le combat continue) :", e); }
    }
    // Et la défaite : tous les héros à terre (blessures_ui.js).
    if (typeof window.verifierDefaiteCombat === "function") {
        try { window.verifierDefaiteCombat(); }
        catch (e) { console.error("Détection de défaite (le combat continue) :", e); }
    }
};

let unsubscribeMonstres = null;

window.ecouterMonstresPartie = function(idPartie) {
    if (unsubscribeMonstres) { unsubscribeMonstres(); unsubscribeMonstres = null; }
    if (!idPartie) {
        window.MONSTRES_PARTIE = [];
        return;
    }

    const q = query(collection(db, COLLECTION_MONSTRES), where("ID_Partie", "==", idPartie));
    unsubscribeMonstres = onSnapshot(q, (snap) => {
        const monstres = [];
        snap.forEach(document => {
            window.SOURCE_COMBATTANTS[document.id] = COLLECTION_MONSTRES;
            // On réutilise la conversion des personnages : un monstre expose
            // exactement les mêmes champs à tout le moteur de combat.
            const versFront = window.persoDocVersFront;
            const brut = document.data();
            const objet = typeof versFront === "function"
                ? versFront(document.id, brut)
                : { idPersonnage: document.id, ...brut };
            objet.estMonstre = true;
            // persoDocVersFront ne recopie que les champs d'un personnage : les champs
            // propres au bestiaire (affichés dans le panneau gauche) sont repris ici.
            objet.Archetype     = brut.Archetype || "";
            objet.Palier        = brut.Palier || "";
            objet.Gabarit       = brut.Gabarit || "";
            objet.Personnalite  = brut.Personnalite || "brutal";
            // Le leader (v262) : son aura sur le plateau, son liseré rouge sur
            // la piste, ses bonus au combat ; et celle qui se relèvera en leader
            // à son premier KO (Apparition 1).
            objet.leader        = !!brut.Leader;
            objet.releveEnLeader = !!brut.Releve_En_Leader && !brut.Leader;
            // Les résistances de son rang de leader, tirées d'avance (v263).
            if (Array.isArray(brut.Resistances_En_Leader)) objet.resistancesEnLeader = [...brut.Resistances_En_Leader];
            // (v416) Son % de dégâts aléatoire, tiré à sa création (tirerAleaMonstre).
            objet.aleaDegats    = Number(brut.Alea_Degats_Pct) || 0;
            // LES APPARITIONS (v268) : un fuyard (sa fuite, son esquive des
            // attaques d'opportunité, la manche où elle cesse), l'ancre dont la
            // vie appelle des renforts, une créature surgie d'un piège.
            objet.fuyard        = brut.Comportement_Fuyard && typeof brut.Comportement_Fuyard === "object" ? { ...brut.Comportement_Fuyard } : null;
            objet.ancre         = !!brut.Ancre_Apparition;
            objet.piege         = !!brut.Piege;
            // LE TABLEAU DES MONSTRES JUSQU'AU COMBAT (Nico, v251 : « assure-toi
            // que Paramètres > Outils > Monstres soit bien relié aux stats
            // réelles des monstres en jeu »). Le nombre d'actions décide d'une
            // seconde compétence (une créature d'avant ce champ : le palier) ;
            // le repos long (en % de la jauge) n'arrivait pas jusqu'au combat,
            // qui reprenait 35 % pour tout le monde.
            objet.Nombre_Actions = parseInt(brut.Nombre_Actions) || (brut.Palier === "Boss" ? 2 : 1);
            objet.XP_Groupe     = brut.XP_Groupe || 0;
            if (brut.Repos_Long !== undefined) objet.Repos_Long = brut.Repos_Long;
            // Le compagnon du Pisteur : l'identifiant de son maître.
            objet.compagnonDe   = brut.Compagnon_De || "";
            // Un PNJ nommé du récit (v278) : son portrait vit dans urlCloudinary.
            objet.pnjNomme      = brut.PNJ_Nomme || "";
            objet.nomAttaque    = brut.Nom_Attaque || "";
            // Ses résistances (app.js) : tirées à sa création parmi tous les
            // états (Resistances_Etats, v260) ; une créature d'avant garde ses
            // résistances élémentaires (Resistances_Elementaires), une plus
            // ancienne encore les reçoit de son identifiant.
            objet.resistancesEtats = Array.isArray(brut.Resistances_Etats) ? brut.Resistances_Etats
                : Array.isArray(brut.Resistances_Elementaires) ? brut.Resistances_Elementaires
                : (brut.Compagnon_De || typeof window.resistancesParDefaut !== "function"
                    ? [] : window.resistancesParDefaut(document.id, brut.Palier));
            objet.resistancesElementaires = objet.resistancesEtats;   // le nom d'avant
            monstres.push(objet);

            // Les techniques du monstre vivent dans une sous-collection : il
            // faut son propre écouteur pour que le panneau de combat les voie,
            // exactement comme pour un personnage joueur.
            if (typeof window.ecouterCompetencesMonstre === "function") {
                window.ecouterCompetencesMonstre(document.id);
            }
        });
        window.MONSTRES_PARTIE = monstres;
        window.recomposerCombattants();
    }, (err) => console.error("onSnapshot Monstres :", err));
};

// Crée un monstre sur le plateau à partir d'un gabarit. Les chapitres suivants
// (monstres nommés, compétences, IA) viendront enrichir ce socle.
// (v416) Plus de ±5 % sur toutes ses stats (Variation_Stats, v270) : Nico,
// « retire la valeur aléatoire qui s'applique aux monstres ». À la place,
// l'aléa réglé dans Paramètres › Monstres (tirerAleaMonstre, plus bas).
window.creerMonstreDepuisGabarit = async function(idMonstre, gabarit, donneesSupplementaires = {}) {
    if (!gabarit) return null;

    // LA TRICHE SELON LE NIVEAU DU GROUPE (v263) : des PV en plus — (v406) la
    // valeur fixe saisie pour ce niveau, indépendante du % de dégâts ; (v547) et
    // leur %, sur ses PV de base (pvAvecTriche). Un leader y ajoute les siens (champsLeader).
    const pvCreature = window.pvAvecTriche(gabarit);
    // SES RÉSISTANCES, SELON LE NIVEAU DU GROUPE ET SA STATURE (v263). Celle qui
    // se relèvera en leader (Apparition 1) tire déjà celles de son futur rang :
    // les premières sont les siennes, les suivantes viennent avec la relève.
    const leader = !!donneesSupplementaires.Leader;
    const releve = !!donneesSupplementaires.Releve_En_Leader && !leader;
    const nbResistances = typeof window.nbResistancesCreature === "function"
        ? window.nbResistancesCreature(gabarit.Palier, { leader }) : undefined;
    const nbEnLeader = releve && typeof window.nbResistancesCreature === "function"
        ? window.nbResistancesCreature(gabarit.Palier, { leader: true }) : 0;
    const tirees = typeof window.tirerResistancesEtats === "function"
        ? window.tirerResistancesEtats(gabarit.Palier, undefined, Math.max(nbResistances || 0, nbEnLeader) || nbResistances) : [];

    const data = {
        ID_Partie: window.ID_PARTIE_COURANTE,
        ID_Joueur: "MJ",
        Camp: "Ennemi",
        Statut: "Vivant",
        Gabarit: gabarit.Cle,
        Archetype: gabarit.Archetype,
        Palier: gabarit.Palier,
        PV_Max: pvCreature,
        PV_Actuels: pvCreature,
        Fatigue_Max: gabarit.Fatigue_Max,
        Fatigue_Actuelle: gabarit.Fatigue_Max,
        Def_Physique: gabarit.Res_Physique,
        Def_Magique: gabarit.Res_Magique,
        Esquive: gabarit.Parade_Esquive,
        Parade: gabarit.Parade_Esquive,
        Regeneration: gabarit.Regeneration,
        Repos_Long: gabarit.Repos_Long,
        Nombre_Actions: gabarit.Nombre_Actions,
        XP_Groupe: gabarit.XP_Groupe,
        Couleur: "#ff4c4c",
        // Caractère de combat, tiré une fois pour toutes : c'est lui qui décide
        // si la créature fonce, contourne, fuit le corps-à-corps ou achève les
        // blessés (cf. monstres_ia.js). Fixe pour toute la partie, pour que les
        // joueurs puissent apprendre à la lire.
        Personnalite: (typeof window.tirerPersonnaliteMonstre === "function")
            ? window.tirerPersonnaliteMonstre(gabarit.Archetype)
            : "brutal",
        // Parmi tous les états (v260 : 25 % de chance en moins de l'attraper),
        // autant que le niveau du groupe et sa stature le disent (v263).
        Resistances_Etats: nbResistances === undefined ? tirees : tirees.slice(0, nbResistances),
        ...(releve ? { Resistances_En_Leader: tirees } : {}),
        ...donneesSupplementaires
    };
    // (v416) Son aléa, le leader compris : il porte sur ce qu'elle est vraiment.
    window.tirerAleaMonstre(data);

    window.SOURCE_COMBATTANTS[idMonstre] = COLLECTION_MONSTRES;
    await setDoc(doc(db, COLLECTION_MONSTRES, idMonstre), data);
    return data;
};

// =========================================================================
//  LA TRICHE ET LA MARCHE DES CRÉATURES, RÉGLABLES À LA VOLÉE (v252)
// =========================================================================
//  Nico : « Dis-moi combien de dégâts on a rajouté en triche aux monstres ?
//  Mets dans Paramètres > Monstres, en haut du tableau, la valeur de dégâts
//  qu'on pourra modifier à la volée, et mets aussi leur nombre de
//  déplacements. »
//
//  Trois réglages, valables pour toutes les créatures (pas par gabarit) :
//    · les dégâts (et soins) EN PLUS par stature — en % du brut depuis la
//      v255 (10 % chacune), avant les résistances (bonusMonstreDe,
//      appliquerBonusMonstre, moteur_pur.js) ;
//    · le bonus des SORTS, en % — sur les seules chances d'état de leurs
//      cartes, ni les dégâts ni les soins (multiplicateurSortsMonstre, app.js) ;
//    · les cases de MARCHE par stature (pasMaxDe, ia_pure.js ; pasMaxMonstre,
//      monstres_ia.js).
//  Ils vivent dans un document à part du bestiaire (Monstres_Modeles/_REGLAGES),
//  que CHAQUE poste écoute : un chiffre changé vaut tout de suite, combat en
//  cours compris — c'est le poste qui tient le cerveau qui calcule.
//
//  Plus de colonne Élite depuis la v262 (le noyau garde son chiffre, pour une
//  créature d'avant). Et l'encart du LEADER (v262) : ce qu'un leader gagne en
//  plus — dégâts et soins (%), défenses physique et magique (points), PV,
//  chance de poser un état (points). Les dégâts et la chance d'état valent tout
//  de suite ; les PV et les défenses, au prochain leader posé.
const DOC_REGLAGES = "_REGLAGES";
const PALIERS_REGLES = ["Petit", "Normal", "Boss"];
// Les chiffres tenus, eux, gardent l'Élite : une créature d'avant marche et
// frappe pareil dans la préparation et dans le cerveau.
const PALIERS_TENUS = ["Petit", "Normal", "Élite", "Boss"];
// Le noyau du combat (moteur_pur.js, ia_pure.js) porte les chiffres d'origine
// et se règle par window.moteurPur / window.iaPure — le même module que celui
// du cerveau, par la table d'import de la page. Sans lui (un banc qui isole ce
// fichier), les mêmes chiffres, écrits ici.
const noyauMoteur = () => (typeof window !== "undefined" && window.moteurPur) || {};
const noyauIA = () => (typeof window !== "undefined" && window.iaPure) || {};
window.REGLAGES_MONSTRES_DEFAUT = Object.freeze({
    // LA TRICHE SELON LE NIVEAU DU GROUPE (Nico, v263 : « du niveau 1 à 4 :
    // base de 7 + 1 × niveau du groupe ; du niveau 5 à 10 : base de 5 + 2 ×
    // niveau ; ça donne un % de dégâts et de soins qui se rajoute, et un nombre
    // de points de vie qui se rajoutent — au niveau 1, 8 % et 8 PV »). Elle
    // remplace la triche par stature (10 % chacune, v255).
    // (v402) Nico : « enlève les formules pour la triche selon le niveau du groupe ;
    // qu'on puisse saisir à la main les valeurs de triche par niveau ». Une valeur
    // par niveau, du 1 au 10 (la dernière vaut pour 10 et plus) ; au départ, ce que
    // donnaient les formules (8, 9, 10, 11, puis 15 à 25).
    // (v406) Nico : « Dégâts en pourcentage, Points de vie en valeur fixe et Soins
    // en valeur fixe, indépendants les uns des autres et modifiables ». Trois
    // lignes : le % de DÉGÂTS, les PV en plus, la valeur ajoutée à chaque SOIN.
    // Dégâts et PV partent des valeurs d'avant ; les soins, de 0 (l'ancien % n'a
    // pas d'équivalent fixe : Nico les saisit).
    tricheDegats: Object.freeze([8, 9, 10, 11, 15, 17, 19, 21, 23, 25]),
    trichePV: Object.freeze([8, 9, 10, 11, 15, 17, 19, 21, 23, 25]),
    // (v547) Nico : « une ligne en plus sous Points de vie en plus : pourcentage de points de vie en plus ;
    // que Soins en plus deviennent pourcentage de soins en plus ; pour les chances d'état en pourcentage en
    // plus, de la même manière une case réglable par niveau ». Les PV et les soins en % partent de 0 ;
    // les chances d'état, des 20 % d'avant (le chiffre unique des sorts, v241).
    tricheVieSupPct: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    tricheSoins: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    tricheEtats: Object.freeze([20, 20, 20, 20, 20, 20, 20, 20, 20, 20]),
    bonusSortsPct: 20,
    deplacement: { ...(noyauIA().PAS_PAR_PALIER_DEFAUT || { "Petit": 6, "Normal": 5, "Élite": 4, "Boss": 4 }) },
    leader: { ...(noyauMoteur().LEADER_DEFAUT || { degats: 15, resistances: 15, pv: 15 }) },
    // (v416) L'aléa des créatures : 0 / 0 partout au départ, aucun aléa tant
    // que Nico n'a rien réglé (voir LIGNES_ALEA).
    alea: { degats: { min: 0, max: 0 }, resMagique: { min: 0, max: 0 }, resPhysique: { min: 0, max: 0 } }
});
const BORNES_REGLAGES = { bonusDegats: [-50, 200], bonusSortsPct: [-50, 200], deplacement: [0, 15],
                          tricheValeur: [-50, 300], tricheFixe: [0, 500],
                          leaderDegats: [-50, 200], leaderResistances: [-50, 70], leaderPv: [0, 300],
                          alea: [-100, 300] };
// Les trois chiffres du leader : leur nom en base, leur borne, leur libellé.
// (La chance d'état en plus, 15 pts, est retirée en v267 — Nico : « on ne sait
// pas dans quoi, enlève-la de là et de la création des leaders ».)
const CHAMPS_LEADER = [
    { cle: "degats", champ: "Degats_Soins_Pct", borne: "leaderDegats", titre: "Dégâts et soins en plus", unite: "%",
      aide: "En pour cent du brut de chaque attaque et de chaque soin, en plus de la triche du niveau du groupe" },
    { cle: "resistances", champ: "Resistances", borne: "leaderResistances", titre: "Défenses physique et magique", unite: "pts",
      aide: "Points ajoutés à ses résistances physique et magique (20 % deviennent 35 %)" },
    { cle: "pv", champ: "PV", borne: "leaderPv", titre: "Points de vie en plus", unite: "PV",
      aide: "Ajoutés à son maximum de vie" }
];
// (v402) La triche par niveau : dix valeurs saisies à la main (niveaux 1 à 10).
const NIVEAUX_TRICHE = 10;
// (v406) Ses trois lignes, indépendantes : la clé des réglages, le champ en base
// ({ "1": …, "10": … }), la borne, le libellé.
const LIGNES_TRICHE = [
    { cle: "tricheDegats", sorte: "degats", champ: "Triche_Degats_Par_Niveau", borne: "tricheValeur", titre: "Dégâts en plus (%)",
      aide: "En pour cent du brut de chaque attaque des créatures (pas de leurs soins)" },
    { cle: "trichePV", sorte: "pv", champ: "Triche_PV_Par_Niveau", borne: "tricheFixe", titre: "Points de vie en plus",
      aide: "Ajoutés aux PV de chaque créature créée" },
    // (v547) Les PV en %, les soins en % (un champ neuf : les anciennes valeurs fixes des soins ne se lisent
    // plus comme des %), les chances d'état par niveau (au lieu du chiffre unique des sorts).
    { cle: "tricheVieSupPct", sorte: "pvPct", champ: "Triche_PV_Pct_Par_Niveau", borne: "tricheValeur", titre: "Points de vie en plus (%)",
      aide: "En pour cent des PV de base de chaque créature créée, avant les PV en plus ci-dessus" },
    { cle: "tricheSoins", sorte: "soins", champ: "Triche_Soins_Pct_Par_Niveau", borne: "tricheValeur", titre: "Soins en plus (%)",
      aide: "En pour cent du brut de chaque soin lancé par une créature" },
    { cle: "tricheEtats", sorte: "etats", champ: "Triche_Etats_Par_Niveau", borne: "bonusSortsPct", titre: "Chances d'état en plus (%)",
      aide: "En pour cent des chances d'état de leurs sorts (Glacé, Peur, Étourdi…) — ni les dégâts ni les soins" }
];
// L'ALÉA DES CRÉATURES (v416). Nico : « retire la valeur aléatoire qui s'applique
// aux monstres. Remplace-la par la possibilité, dans "Monstres", de définir la
// variable aléatoire qui s'applique aux ennemis sous la forme d'une plage qui va
// de tant à tant, par exemple dégâts −15 % à +20 % […] Fais en sorte qu'on puisse
// choisir le bonus minimum et maximum, et qu'il puisse être négatif. Le % de
// dégâts s'ajoute à celui existant en fonction du level et si c'est un leader.
// Pour les résistances, la valeur en % s'ajoute à la valeur de résistance du
// monstre. » Trois plages, en % entiers : la clé des réglages, les champs en base
// (Alea_…_Min / _Max), le champ de la fiche où le tirage reste, et pour une
// résistance la défense qu'il rehausse (en points : 10 % + 10 = 20 %).
const LIGNES_ALEA = [
    { cle: "degats", champ: "Alea_Degats", fiche: "Alea_Degats_Pct", titre: "Variable Dégâts % aléatoire",
      aide: "Ajouté au % de dégâts du niveau du groupe (et du leader), tiré à la création de chaque créature" },
    { cle: "resMagique", champ: "Alea_Res_Magique", fiche: "Alea_Res_Magique_Pct", stat: "Def_Magique", titre: "Variable Résistance magique % aléatoire",
      aide: "Points ajoutés à sa résistance magique (10 % + 10 = 20 %), tirés à sa création" },
    { cle: "resPhysique", champ: "Alea_Res_Physique", fiche: "Alea_Res_Physique_Pct", stat: "Def_Physique", titre: "Variable Résistance physique % aléatoire",
      aide: "Points ajoutés à sa résistance physique (10 % + 10 = 20 %), tirés à sa création" }
];
const niveauTriche = (niveau) => Math.min(NIVEAUX_TRICHE, Math.max(1, Math.round(Number(niveau) || 1)));
// Le % de DÉGÂTS que les créatures prennent en plus, à ce niveau du groupe
// (v406 : les dégâts seulement ; `t`, une table de dix valeurs à lire à la
// place de celle des réglages). Au-delà du niveau 10, la valeur du 10.
window.tricheDuNiveau = function(niveau, t) {
    const r = t || (window.REGLAGES_MONSTRES || window.REGLAGES_MONSTRES_DEFAUT).tricheDegats;
    return r[niveauTriche(niveau) - 1];
};
// (v406) Les triches d'un niveau : { degats (%), pv (fixe) } ; (v547) + pvPct, soins, etats (%).
window.tricheDeNiveau = function(niveau) {
    const r = window.REGLAGES_MONSTRES || window.REGLAGES_MONSTRES_DEFAUT, n = niveauTriche(niveau);
    return Object.fromEntries(LIGNES_TRICHE.map(l => [l.sorte, r[l.cle][n - 1]]));
};
// (v402) Les anciennes formules encore en base (Triche_Niveau, v263) : ce qu'elles
// donnaient devient la valeur saisie de chaque niveau, tant qu'on n'a rien saisi.
const tricheDesFormules = (f) => {
    const nombre = (v, d) => (v === undefined || v === null || !Number.isFinite(Number(v)) ? d : Number(v));
    const b14 = nombre(f.Base_1_4, 7), p14 = nombre(f.Par_Niveau_1_4, 1), b510 = nombre(f.Base_5_10, 5), p510 = nombre(f.Par_Niveau_5_10, 2);
    return Array.from({ length: NIVEAUX_TRICHE }, (_, i) => { const n = i + 1; return n <= 4 ? b14 + p14 * n : b510 + p510 * n; });
};
// La triche du moment, au niveau du groupe d'aujourd'hui : le % de DÉGÂTS
// (v406 : plus les PV ni les soins — voir tricheActuelle).
// (v443) LE NIVEAU DES CRÉATURES : celui du groupe, jamais sous 1. (v477) Plus de décalage au lieu
// d'une mission : le tableau des missions a disparu (CLAN_NOMADE.md, étape 1).
window.niveauDesCreatures = () => Math.max(1, window.NIVEAU_GROUPE || 1);
window.tricheMonstresActuelle = () => window.tricheDuNiveau(window.niveauDesCreatures());
// (v406) Les triches, au niveau du groupe d'aujourd'hui : { degats, pv, pvPct, soins, etats }.
window.tricheActuelle = () => window.tricheDeNiveau(window.niveauDesCreatures());
// (v547) Les PV d'une créature créée, triche du niveau du groupe comprise : ses PV de base, plus leur %
// (arrondi à l'unité), plus la valeur fixe. Le leader y ajoute les siens (champsLeader).
window.pvAvecTriche = function(gabarit) {
    const t = window.tricheActuelle(), base = Number(gabarit && gabarit.PV) || 0;
    return Math.max(1, Math.round(base * (1 + (Number(t.pvPct) || 0) / 100)) + (Number(t.pv) || 0));
};

const borner = (famille, v, defaut) => {
    // Une case vidée (ou un champ absent) garde la valeur d'avant.
    if (v === undefined || v === null || String(v).trim() === "") return defaut;
    const n = Math.round(Number(v));
    if (!Number.isFinite(n)) return defaut;
    const [min, max] = BORNES_REGLAGES[famille];
    return Math.max(min, Math.min(max, n));
};
// Des réglages lus en base (ou rien) → des réglages complets et bornés.
window.normaliserReglagesMonstres = function(brut) {
    const d = window.REGLAGES_MONSTRES_DEFAUT;
    const src = brut || {};
    const parPalier = (famille, champ) => {
        const t = {};
        PALIERS_TENUS.forEach(p => { t[p] = borner(famille, ((src[champ] || {})[p]), d[famille][p]); });
        return t;
    };
    const leader = {};
    CHAMPS_LEADER.forEach(c => { leader[c.cle] = borner(c.borne, (src.Leader || {})[c.champ], d.leader[c.cle]); });
    // (v406) Chaque ligne : ses valeurs saisies ({ "1": …, "10": … }) ; sinon la
    // valeur unique d'avant (Triche_Par_Niveau, v402 — dégâts et PV seulement) ;
    // sinon ce que donnaient les anciennes formules (Triche_Niveau, v263) ;
    // sinon les valeurs de départ.
    const formules = src.Triche_Niveau ? tricheDesFormules(src.Triche_Niveau) : [];
    const unique = src.Triche_Par_Niveau || {};
    const triche = {};
    LIGNES_TRICHE.forEach(l => {
        const saisies = src[l.champ] || {};
        triche[l.cle] = Array.from({ length: NIVEAUX_TRICHE }, (_, i) => {
            // (v547) Les chances d'état : le chiffre unique d'avant (Bonus_Sorts_Pct) vaut pour chaque niveau.
            const repli = l.sorte === "etats" ? borner(l.borne, src.Bonus_Sorts_Pct, d[l.cle][i])
                : (l.sorte === "degats" || l.sorte === "pv") ? borner(l.borne, unique[String(i + 1)], borner(l.borne, formules[i], d[l.cle][i]))
                : d[l.cle][i];
            return borner(l.borne, saisies[String(i + 1)], repli);
        });
    });
    // (v416) L'aléa : chaque plage bornée ; un mini au-dessus du maxi, échangés.
    const alea = {};
    LIGNES_ALEA.forEach(l => {
        const a = borner("alea", src[l.champ + "_Min"], d.alea[l.cle].min);
        const b = borner("alea", src[l.champ + "_Max"], d.alea[l.cle].max);
        alea[l.cle] = { min: Math.min(a, b), max: Math.max(a, b) };
    });
    // La triche par stature d'avant (Bonus_Degats_Pct, v255) ne se lit plus :
    // c'est le niveau du groupe qui la donne, la même pour toutes les statures.
    const pct = window.tricheDuNiveau(window.niveauDesCreatures(), triche.tricheDegats);
    const ici = niveauTriche(window.niveauDesCreatures()) - 1;
    return {
        bonusDegats: Object.fromEntries(PALIERS_TENUS.map(p => [p, pct])),
        // (v547) Le % ajouté aux soins des créatures, à ce niveau (v406 : une valeur fixe).
        soinsPct: triche.tricheSoins[ici],
        ...triche,
        // (v547) Le % des chances d'état de leurs sorts : celui du niveau du groupe.
        bonusSortsPct: triche.tricheEtats[ici],
        deplacement: parPalier("deplacement", "Deplacement"),
        leader,
        alea
    };
};
// (v416) L'aléa tel qu'on l'écrit en base.
const aleaVersBase = (alea) => Object.fromEntries(LIGNES_ALEA.flatMap(l =>
    [[l.champ + "_Min", alea[l.cle].min], [l.champ + "_Max", alea[l.cle].max]]));
// (v416) À la création d'une créature (leader compris) : pour chaque plage, un
// entier tiré au hasard entre le mini et le maxi, bornes comprises, gardé sur sa
// fiche (Alea_Degats_Pct…). Celui des dégâts vaut au combat (bonusMonstreDe,
// moteur_pur.js) ; ceux des résistances s'ajoutent tout de suite à ses défenses,
// en points, entre 0 et 100 % (le noyau ne retire jamais plus que tout le coup).
// Un tirage à 0 n'y touche pas. `alea` : un tirage entre 0 et 1 (Math.random).
window.tirerAleaMonstre = function(data, alea) {
    const tirer = alea || Math.random;
    const r = (window.REGLAGES_MONSTRES || window.normaliserReglagesMonstres(null)).alea;
    LIGNES_ALEA.forEach(l => {
        const { min, max } = r[l.cle];
        const pct = Math.min(max, min + Math.floor(tirer() * (max - min + 1)));
        data[l.fiche] = pct;
        if (l.stat && pct !== 0) data[l.stat] = Math.max(0, Math.min(100, (Number(data[l.stat]) || 0) + pct));
    });
    return data;
};
// Une ligne de triche telle qu'on l'écrit en base (une valeur par niveau).
const tricheVersBase = (t) => Object.fromEntries(t.map((v, i) => [String(i + 1), v]));
// Le leader tel qu'on l'écrit en base.
const leaderVersBase = (leader) => Object.fromEntries(CHAMPS_LEADER.map(c => [c.champ, leader[c.cle]]));
// Les poser partout où le jeu les lit.
window.appliquerReglagesMonstres = function(brut) {
    const r = window.normaliserReglagesMonstres(brut);
    window.REGLAGES_MONSTRES = r;
    window.REGLAGES_MONSTRES_BRUTS = brut || null;
    if (typeof noyauMoteur().reglerBonusMonstres === "function") noyauMoteur().reglerBonusMonstres(r.bonusDegats);
    if (typeof noyauMoteur().reglerSoinsMonstres === "function") noyauMoteur().reglerSoinsMonstres(r.soinsPct);
    if (typeof noyauIA().reglerPasMonstres === "function") noyauIA().reglerPasMonstres(r.deplacement);
    if (typeof noyauMoteur().reglerLeader === "function") noyauMoteur().reglerLeader(r.leader);
    window.MULTIPLICATEUR_SORTS_MONSTRE = 1 + r.bonusSortsPct / 100;
    // LES APPARITIONS RÉGLÉES (v268, apparitions.js) : le document entier les
    // porte ; un réglage d'une autre famille (sans elles) n'y touche pas.
    if ((!brut || Object.prototype.hasOwnProperty.call(brut, "Apparitions")) && typeof window.appliquerTableApparitions === "function") {
        window.appliquerTableApparitions(brut ? brut.Apparitions : null);
    }
    // LE TABLEAU DU BUTIN RÉGLÉ (v270, objets.js) : même règle.
    if (!brut || Object.prototype.hasOwnProperty.call(brut, "Butin_Niveaux")) {
        window.TABLE_BUTIN_REGLEE = brut ? (brut.Butin_Niveaux || null) : null;
        if (typeof window.appliquerTableButin === "function") window.appliquerTableButin(window.TABLE_BUTIN_REGLEE);
    }
    if (typeof window.dessinerReglagesMonstres === "function") window.dessinerReglagesMonstres();
    return r;
};

// Le tableau des apparitions réglé dans Paramètres > Apparitions (v268) : écrit
// avec les autres réglages des monstres, il gagne les autres postes. `null` :
// le tableau de Nico revient.
// Le tableau du butin (v270, Paramètres > Outils > Butin) ; null le rétablit.
window.enregistrerTableButin = async function(table) {
    await setDoc(doc(db, COLLECTION_GABARITS, DOC_REGLAGES), { Butin_Niveaux: table ? JSON.parse(JSON.stringify(table)) : deleteField() }, { merge: true });
};
window.enregistrerTableApparitions = async function(table) {
    await setDoc(doc(db, COLLECTION_GABARITS, DOC_REGLAGES), { Apparitions: table ? JSON.parse(JSON.stringify(table)) : deleteField() }, { merge: true });
};
window.appliquerReglagesMonstres(null);

let arretReglagesMonstres = null;
window.ecouterReglagesMonstres = function() {
    if (arretReglagesMonstres) return;
    try {
        arretReglagesMonstres = onSnapshot(doc(db, COLLECTION_GABARITS, DOC_REGLAGES),
            (snap) => window.appliquerReglagesMonstres(snap && snap.exists() ? snap.data() : null),
            (err) => console.error("Réglages des monstres :", err));
    } catch (e) { console.error("Réglages des monstres :", e); }
};
// Derrière la porte du joueur (porte_joueur.js, v259) : la base n'est lisible
// qu'à un compte validé.
const quandJoueur = (fn) => (window.PorteJoueur ? window.PorteJoueur.quand(fn) : fn());
quandJoueur(() => window.ecouterReglagesMonstres());

// =========================================================================
//  LE NIVEAU DU GROUPE (v263)
// =========================================================================
//  Nico : « le niveau du groupe, mis quelque part, qui se met à jour dès un
//  changement de niveau, un départ ou une arrivée dans le groupe, car il va
//  être lu par plusieurs choses — c'est le niveau du personnage le plus fort
//  du groupe ». Le groupe : les héros de la partie qui ne sont pas mis de
//  côté (ni illusion, ni créature). Recalculé à chaque recomposition des
//  combattants (une fiche reçue, un héros qui arrive ou qui part) ; lu dans
//  window.NIVEAU_GROUPE. Il règle la triche des créatures et leurs résistances.
window.NIVEAU_GROUPE = 1;
window.NIVEAU_GROUPE_HEROS = "";
window.niveauDuGroupe = function(persos) {
    const groupe = (persos || window.PERSOS_JOUEURS_PARTIE || [])
        .filter(p => p && !p.estMonstre && !p.estIllusion && p.actif !== false && p.camp !== "Ennemi");
    let niveau = 0, plusFort = null;
    groupe.forEach(p => {
        const n = typeof window.niveauDuPerso === "function" ? window.niveauDuPerso(p) : 1;
        if (n > niveau) { niveau = n; plusFort = p; }
    });
    return { niveau: Math.max(1, niveau), heros: plusFort ? (plusFort.prenom || plusFort.nom || plusFort.idPersonnage || "") : "" };
};
window.actualiserNiveauGroupe = function() {
    const { niveau, heros } = window.niveauDuGroupe();
    const change = niveau !== window.NIVEAU_GROUPE || heros !== window.NIVEAU_GROUPE_HEROS;
    window.NIVEAU_GROUPE = niveau;
    window.NIVEAU_GROUPE_HEROS = heros;
    if (change) {
        // La triche suit, tout de suite (le noyau du combat la lit).
        window.appliquerReglagesMonstres(window.REGLAGES_MONSTRES_BRUTS);
        if (typeof window.afficherNiveauGroupe === "function") window.afficherNiveauGroupe();
        try { window.dispatchEvent(new CustomEvent("niveau-groupe", { detail: { niveau, heros } })); } catch (e) {}
    }
    return niveau;
};
// Partout où il s'affiche : la fenêtre 💀, l'encart de la triche.
window.afficherNiveauGroupe = function() {
    const n = window.NIVEAU_GROUPE || 1, t = window.tricheActuelle();
    const texte = `Niveau du groupe : ${n}${window.NIVEAU_GROUPE_HEROS ? ` (${window.NIVEAU_GROUPE_HEROS})` : ""} — créatures +${t.degats} % de dégâts, +${t.pvPct} % et +${t.pv} PV, +${t.soins} % de soins, +${t.etats} % de chances d'état`;
    document.querySelectorAll(".niveau-groupe-texte").forEach(el => { el.textContent = texte; });
};

// Le haut du tableau : la marche par stature, la triche selon le niveau du
// groupe, le % des sorts, le leader.
window.dessinerReglagesMonstres = function() {
    const corps = document.getElementById("tbody-reglages-monstres");
    const r = window.REGLAGES_MONSTRES;
    if (!corps || !r) return;
    // Pas pendant qu'on tape : la valeur reviendrait sous les doigts.
    const actif = document.activeElement;
    if (actif && actif.closest && actif.closest("#reglages-monstres")) return;
    const ligne = (titre, famille, aide) => `<tr><td class="reglage-monstres-titre" title="${aide}">${titre}</td>`
        + PALIERS_REGLES.map(p => `<td><input type="number" inputmode="numeric" class="reglage-monstres-valeur"
              data-famille="${famille}" data-palier="${p}" value="${r[famille][p]}"
              min="${BORNES_REGLAGES[famille][0]}" max="${BORNES_REGLAGES[famille][1]}"
              onchange="window.modifierReglageMonstre('${famille}', '${p}', this)"></td>`).join("") + `</tr>`;
    corps.innerHTML = ligne("Déplacement (cases)", "deplacement", "Cases que la créature peut marcher à son tour");
    const triche = document.getElementById("corps-triche-niveau");
    if (triche) {
        // (v402) Plus de formules : une case par niveau, saisie à la main (la dernière : 10 et plus).
        // (v406) Des lignes indépendantes : dégâts (%), PV ; (v547) PV (%), soins (%), chances d'état (%).
        const niveaux = Array.from({ length: NIVEAUX_TRICHE }, (_, i) => i + 1);
        const actuel = Math.min(NIVEAUX_TRICHE, window.NIVEAU_GROUPE || 1);
        const classe = (n) => (n === actuel ? "niveau-actuel" : "");
        triche.innerHTML = `<table class="table-reglages-monstres table-triche-niveau">
              <thead><tr><th>Niveau</th>${niveaux.map(n => `<th class="${classe(n)}">${n === NIVEAUX_TRICHE ? n + "+" : n}</th>`).join("")}</tr></thead>
              <tbody>${LIGNES_TRICHE.map(l => `<tr data-ligne="${l.sorte}"><td class="reglage-monstres-titre" title="${l.aide}">${l.titre}</td>${niveaux.map(n => `<td class="${classe(n)}"><input type="number" inputmode="numeric"
                  class="reglage-monstres-valeur" data-famille="triche" data-ligne="${l.sorte}" data-niveau="${n}" value="${r[l.cle][n - 1]}"
                  min="${BORNES_REGLAGES[l.borne][0]}" max="${BORNES_REGLAGES[l.borne][1]}"
                  onchange="window.modifierReglageMonstre('triche', '${l.sorte}:${n}', this)"></td>`).join("")}</tr>`).join("")}</tbody>
            </table>`;
    }
    if (typeof window.afficherNiveauGroupe === "function") window.afficherNiveauGroupe();
    const leader = document.getElementById("corps-reglages-leader");
    if (leader) leader.innerHTML = CHAMPS_LEADER.map(c => `<label class="reglage-leader" title="${c.aide}">
          <span class="reglage-leader-titre">${c.titre}</span>
          <span class="reglage-leader-saisie"><span class="reglage-leader-plus">+</span><input type="number" inputmode="numeric" class="reglage-monstres-valeur"
              data-famille="leader" data-cle="${c.cle}" value="${r.leader[c.cle]}"
              min="${BORNES_REGLAGES[c.borne][0]}" max="${BORNES_REGLAGES[c.borne][1]}"
              onchange="window.modifierReglageMonstre('leader', '${c.cle}', this)"><span class="reglage-leader-unite">${c.unite}</span></span>
        </label>`).join("");
    // (v416) L'aléa des créatures : un mini et un maxi par ligne.
    const alea = document.getElementById("corps-reglages-alea");
    const caseAlea = (l, borne) => `<input type="number" inputmode="numeric" class="reglage-monstres-valeur"
              data-famille="alea" data-ligne="${l.cle}" data-borne="${borne}" value="${r.alea[l.cle][borne]}"
              min="${BORNES_REGLAGES.alea[0]}" max="${BORNES_REGLAGES.alea[1]}"
              onchange="window.modifierReglageMonstre('alea', '${l.cle}:${borne}', this)">`;
    if (alea) alea.innerHTML = `<table class="table-reglages-monstres table-alea-monstres">
          <thead><tr><th></th><th>Mini</th><th>Maxi</th></tr></thead>
          <tbody>${LIGNES_ALEA.map(l => `<tr data-ligne="${l.cle}"><td class="reglage-monstres-titre" title="${l.aide}">${l.titre}</td>
              <td>${caseAlea(l, "min")} %</td><td>${caseAlea(l, "max")} %</td></tr>`).join("")}</tbody>
        </table>`;
};

// `palier` : la stature réglée — ou, pour le leader, lequel de ses chiffres.
window.modifierReglageMonstre = async function(famille, palier, input) {
    const actuels = window.REGLAGES_MONSTRES || window.normaliserReglagesMonstres(null);
    const champLeader = famille === "leader" ? CHAMPS_LEADER.find(c => c.cle === palier) : null;
    // (v406) la triche : `palier` est « ligne:niveau » (degats, pv, pvPct, soins ou etats ; 1 à 10)
    const [sorteTriche, nivTexte] = famille === "triche" ? String(palier).split(":") : [];
    const ligneTriche = famille === "triche" ? LIGNES_TRICHE.find(l => l.sorte === sorteTriche) : null;
    const nivTriche = ligneTriche ? Number(nivTexte) : 0;
    const champTriche = !!ligneTriche && Number.isInteger(nivTriche) && nivTriche >= 1 && nivTriche <= NIVEAUX_TRICHE;
    // (v416) l'aléa : `palier` est « ligne:min » ou « ligne:max »
    const [cleAlea, borneAlea] = famille === "alea" ? String(palier).split(":") : [];
    const ligneAlea = famille === "alea" && (borneAlea === "min" || borneAlea === "max") ? LIGNES_ALEA.find(l => l.cle === cleAlea) : null;
    if (famille === "alea" && !ligneAlea) return;
    if ((famille === "leader" && !champLeader) || (famille === "triche" && !champTriche)) return;
    const valeur = champLeader ? borner(champLeader.borne, input && input.value, actuels.leader[palier])
        : champTriche ? borner(ligneTriche.borne, input && input.value, actuels[ligneTriche.cle][nivTriche - 1])
        : ligneAlea ? borner("alea", input && input.value, actuels.alea[cleAlea][borneAlea])
        : borner(famille, input && input.value, actuels[famille][palier]);
    if (input) input.value = valeur;
    // (v416) Un mini au-dessus du maxi : les deux s'échangent, dans les cases aussi.
    let plage = null;
    if (ligneAlea) {
        const p = { ...actuels.alea[cleAlea], [borneAlea]: valeur };
        plage = { min: Math.min(p.min, p.max), max: Math.max(p.min, p.max) };
        document.querySelectorAll(`input[data-famille="alea"][data-ligne="${cleAlea}"]`).forEach(c => { c.value = plage[c.dataset.borne]; });
    }
    const etat = document.getElementById("reglages-monstres-etat");
    const maj = champLeader ? { Leader: leaderVersBase({ ...actuels.leader, [palier]: valeur }) }
        : champTriche ? { [ligneTriche.champ]: tricheVersBase(actuels[ligneTriche.cle].map((v, i) => (i === nivTriche - 1 ? valeur : v))) }
        : ligneAlea ? { [ligneAlea.champ + "_Min"]: plage.min, [ligneAlea.champ + "_Max"]: plage.max }
        : { Deplacement: { ...actuels[famille], [palier]: valeur } };
    // Tout de suite sur ce poste ; la base le porte aux autres.
    const brut = {
        Deplacement: actuels.deplacement,
        Leader: leaderVersBase(actuels.leader),
        ...Object.fromEntries(LIGNES_TRICHE.map(l => [l.champ, tricheVersBase(actuels[l.cle])])),
        ...aleaVersBase(actuels.alea), ...maj
    };
    window.appliquerReglagesMonstres(brut);
    try {
        await setDoc(doc(db, COLLECTION_GABARITS, DOC_REGLAGES), maj, { merge: true });
        if (etat) { etat.textContent = "✔️ Enregistré — en jeu tout de suite"; setTimeout(() => { etat.textContent = ""; }, 1800); }
    } catch (e) {
        console.error("Enregistrement des réglages des monstres :", e);
        if (etat) etat.textContent = "⚠️ Non enregistré (connexion ?)";
    }
};

// =========================================================================
//  4. L'OUTIL D'ÉQUILIBRAGE (menu Paramètres > Outils > Monstres)
// =========================================================================

// Ce que l'utilisateur a modifié mais pas encore enregistré : { cle: { champ: valeur } }
let modificationsEnAttente = {};

// La hauteur de l'en-tête collé en haut de la fenêtre (v266) : l'en-tête du
// tableau se colle juste dessous en défilant (style.css, --entete-monstres).
window.calerEnteteMonstres = function() {
    const fen = document.getElementById("etape-gestion-monstres");
    const entete = fen && fen.querySelector(".entete-gestion-monstres");
    if (entete && entete.offsetHeight > 0) fen.style.setProperty("--entete-monstres", entete.offsetHeight + "px");
};
// (Gardé : les bancs du noyau chargent ce module dans Node, sans vrai window.)
if (typeof window.addEventListener === "function") window.addEventListener("resize", () => window.calerEnteteMonstres());

window.ouvrirGestionMonstres = async function() {

    window.naviguerFenetre("etape-menu-outils", "etape-gestion-monstres");
    // Elle s'affiche au bout du fondu (naviguerFenetre) : on mesure alors.
    setTimeout(() => window.calerEnteteMonstres(), 500);

    const chargement = document.getElementById("chargement-monstres");
    const conteneur = document.getElementById("conteneur-table-monstres");
    if (chargement) chargement.style.display = "block";
    if (conteneur) conteneur.style.display = "none";

    modificationsEnAttente = {};

    window.dessinerReglagesMonstres();
    try {
        await window.chargerGabaritsMonstres();
        window.dessinerTableauMonstres();
        if (chargement) chargement.style.display = "none";
        if (conteneur) conteneur.style.display = "block";
    } catch (e) {
        console.error("Erreur chargement des gabarits de monstres :", e);
        if (chargement) chargement.innerText = "Impossible de lire les gabarits. Vérifie ta connexion.";
    }
};

window.fermerGestionMonstres = function() {
    if (Object.keys(modificationsEnAttente).length > 0) {
        if (!confirm("Des modifications n'ont pas été enregistrées. Fermer quand même ?")) return;
    }
    modificationsEnAttente = {};
    window.naviguerFenetre("etape-gestion-monstres", "etape-menu-outils");
};

window.dessinerTableauMonstres = function() {
    const tbody = document.getElementById("tbody-monstres");
    if (!tbody) return;

    const gabarits = window.GABARITS_MONSTRES || [];
    let html = "";
    let archetypePrecedent = null;

    gabarits.forEach(g => {
        // Bandeau de catégorie, comme les lignes bleues du tableau d'origine.
        if (g.Archetype !== archetypePrecedent) {
            if (archetypePrecedent !== null) {
                html += `<tr class="ligne-separateur-monstres"><td colspan="${COLONNES_GABARIT.length + 1}"></td></tr>`;
            }
            html += `
                <tr class="ligne-archetype-monstres">
                    <td>${g.Archetype}</td>
                    <td colspan="${COLONNES_GABARIT.length}"></td>
                </tr>`;
            archetypePrecedent = g.Archetype;
        }

        html += `<tr><td class="cellule-palier-monstres">${g.Palier}</td>`;
        COLONNES_GABARIT.forEach(colonne => {
            const valeur = g[colonne.cle] !== undefined ? g[colonne.cle] : 0;
            html += `
                <td class="cellule-valeur-monstres">
                    <input type="number" inputmode="numeric"
                           id="monstre-${g.Cle}-${colonne.cle}"
                           value="${valeur}"
                           min="0"${colonne.cap ? ` max="${colonne.cap}"` : ""}
                           oninput="window.marquerModificationMonstre('${g.Cle}', '${colonne.cle}', this)">
                    ${colonne.pourcent ? `<span class="suffixe-pourcent">%</span>` : ""}
                </td>`;
        });
        html += `</tr>`;
    });

    tbody.innerHTML = html;
    window.actualiserBoutonSauvegardeMonstres();
};

window.marquerModificationMonstre = function(cle, champ, input) {
    const gabarit = (window.GABARITS_MONSTRES || []).find(g => g.Cle === cle);
    if (!gabarit) return;

    const colonne = COLONNES_GABARIT.find(c => c.cle === champ);
    let valeur = parseInt(input.value, 10);
    if (isNaN(valeur)) valeur = 0;
    if (valeur < 0) valeur = 0;
    // Les plafonds du tableau d'origine (Rés 70, Parade/Esquive 50) sont tenus ici :
    // mieux vaut corriger la saisie tout de suite que découvrir l'aberration en combat.
    if (colonne && colonne.cap && valeur > colonne.cap) valeur = colonne.cap;

    const valeurOrigine = gabarit[champ] !== undefined ? gabarit[champ] : 0;

    if (valeur === valeurOrigine) {
        if (modificationsEnAttente[cle]) {
            delete modificationsEnAttente[cle][champ];
            if (Object.keys(modificationsEnAttente[cle]).length === 0) delete modificationsEnAttente[cle];
        }
        input.classList.remove("valeur-modifiee");
    } else {
        if (!modificationsEnAttente[cle]) modificationsEnAttente[cle] = {};
        modificationsEnAttente[cle][champ] = valeur;
        input.classList.add("valeur-modifiee");
    }

    window.actualiserBoutonSauvegardeMonstres();
};

window.actualiserBoutonSauvegardeMonstres = function() {
    const bouton = document.getElementById("btn-sauver-monstres");
    if (!bouton) return;

    const nb = Object.values(modificationsEnAttente)
        .reduce((total, champs) => total + Object.keys(champs).length, 0);

    if (nb === 0) {
        bouton.disabled = true;
        bouton.style.opacity = "0.4";
        bouton.style.cursor = "not-allowed";
        bouton.innerText = "Enregistrer";
    } else {
        bouton.disabled = false;
        bouton.style.opacity = "1";
        bouton.style.cursor = "pointer";
        bouton.innerText = `Enregistrer (${nb} valeur${nb > 1 ? "s" : ""})`;
    }
};

window.sauvegarderGabaritsMonstres = async function() {
    const cles = Object.keys(modificationsEnAttente);
    if (cles.length === 0) return;

    if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    const bouton = document.getElementById("btn-sauver-monstres");
    if (bouton) { bouton.disabled = true; bouton.innerText = "Enregistrement..."; }

    try {
        const lot = writeBatch(db);
        cles.forEach(cle => {
            lot.update(doc(db, COLLECTION_GABARITS, cle), modificationsEnAttente[cle]);
        });
        await lot.commit();

        // On répercute en mémoire pour que l'écran reste la vérité affichée.
        cles.forEach(cle => {
            const gabarit = (window.GABARITS_MONSTRES || []).find(g => g.Cle === cle);
            if (gabarit) Object.assign(gabarit, modificationsEnAttente[cle]);
        });

        modificationsEnAttente = {};
        document.querySelectorAll("#tbody-monstres input.valeur-modifiee")
            .forEach(input => input.classList.remove("valeur-modifiee"));

        window.actualiserBoutonSauvegardeMonstres();
        if (bouton) {
            bouton.innerText = "✔️ Enregistré";
            setTimeout(() => window.actualiserBoutonSauvegardeMonstres(), 1500);
        }
    } catch (e) {
        console.error("Erreur sauvegarde des gabarits :", e);
        alert("L'enregistrement a échoué. Vérifie ta connexion et réessaie.");
        if (bouton) { bouton.disabled = false; window.actualiserBoutonSauvegardeMonstres(); }
    }
};

// =========================================================================
//  5. LES APPARITIONS (bouton 💀 des options de combat) — v262
// =========================================================================
//  Nico : « Il n'y a plus de difficulté de rencontre. À la place, demande
//  Apparition 1, 2, 3, 4 ou aléatoire parmi celles-là » — le nombre d'ennemis
//  engagés dans le combat dans le récit (Apparition 4 : quatre ou plus).
//  Chaque apparition dit ce qui entre au départ, qui mène, quels renforts
//  suivent et quand. Les créatures sont des Petits et des Normaux ; un leader
//  peut être l'un ou l'autre (jamais un Boss).
//
//  Les règles d'archetype (« règles complémentaires ») :
//    · Apparition 1 : la première créature est un tank, un combattant (DPS CAC)
//      ou un mage au contact (DPS MAGE CAC) ; ses renforts au hasard, un
//      soutien au plus — les quatre Petits du cas 1 en comptent exactement un.
//    · Apparition 2 : au départ un tank et une créature au hasard, mais pas un
//      soutien ; les renforts au hasard, un soutien au plus.
//    · Apparition 3 : au hasard, un soutien au plus au départ, un au plus dans
//      le renfort.
//    · Apparition 4 : au hasard, un soutien au plus.
//
//  Les renforts entrent au début de la manche prévue (« au bout de 1 tour » :
//  la manche 2), sur les cases d'apparition (caseApparitionEnnemi, combat.js).
//  Si plus aucune créature ne tient debout avant, ils n'attendent pas : ils
//  entrent dès la manche suivante (apparitionsDuTour, pont_combat.js). Le
//  butin tire ses raretés sur la ligne « Normale » (loot.js).
// =========================================================================

// LE TABLEAU, SON TIRAGE ET SA FENÊTRE vivent dans apparitions.js (v268) :
// le tableau de Nico, réglable dans Paramètres > Apparitions. Ici, on pose.

// Le terrain accueille autant d'ennemis qu'il y a de joueurs, plus un. Les illusions
// sont des leurres posés par les héros, pas des joueurs : les compter ferait grossir
// la rencontre à chaque sort d'illusion. Un héros mis de côté (Actif: false) n'est
// pas non plus un joueur présent au combat — même filtre que recomposerCombattants,
// sinon un groupe réduit en cours de partie continue de faire face à une rencontre
// taillée pour l'effectif d'avant. Plancher à 2 tant que la liste des personnages
// n'est pas encore chargée (sinon une rencontre se réduirait à 1 ennemi).
function limiteMonstresTerrain() {
    const joueurs = (window.PERSOS_JOUEURS_PARTIE || [])
        .filter(p => !p.estIllusion && p.camp !== "Ennemi" && p.actif !== false);
    return Math.max(2, joueurs.length + 1);
}

// Noms de repli, utilisés si la clé Gemini est absente ou si l'appel échoue :
// jamais de monstre sans nom sur le plateau.
const NOMS_SECOURS = {
    // v287 : des noms de ce monde antique (ses peuples, ses bandes), plus de
    // gobelin ni d'arbalétrier médiévaux.
    "DPS CAC":           ["Pillard vargen", "Mercenaire de la Cendre", "Brigand gob", "Hyène des dunes", "Écorcheur des collines", "Sanglier noir"],
    "TANK CAC":          ["Gob géant", "Hoplite ankylar", "Colosse vargen", "Taureau d'airain", "Gardien de bronze", "Ours des cimes"],
    "SOUTIEN":           ["Prêtresse de la Cendre", "Augure du Concordia", "Rebouteux gob", "Oracle ophior", "Chamane vargen"],
    "DPS MAGE CAC":      ["Thaumaturge ondari", "Moine des braises", "Lame du Concordia", "Danseur de foudre"],
    "DPS DISTANCE":      ["Frondeur gob", "Archer éthéré", "Lanceur de javelots", "Chasseur vargen", "Archer de la Cendre"],
    "DPS MAGE DISTANCE": ["Mage du Concordia", "Nécromancien de l'Engeance", "Invocateur ondari", "Pyromancien de la Cendre"]
};

// Ambiance donnée à l'IA pour chaque archetype : c'est ce qui oriente le nom.
const AMBIANCE_ARCHETYPES = {
    "DPS CAC":           "guerrier ou bête féroce au corps à corps, rapide et agressif",
    "TANK CAC":          "créature massive et résistante qui encaisse (ours, golem, colosse...)",
    "SOUTIEN":           "soutien DE CETTE BANDE ennemie (son guérisseur, son chaman, son prêtre, son porte-étendard, son sonneur de cor...)",
    "DPS MAGE CAC":      "combattant magique de mêlée (moine élémentaire, lame enchantée...)",
    "DPS DISTANCE":      "tireur à distance (archer, frondeur, lanceur de javelots — v312 : jamais d'arbalète, l'Antiquité n'en a pas)",
    "DPS MAGE DISTANCE": "lanceur de sorts à distance (mage noir, nécromancien, invocateur...)"
};

function hasard(tableau) {
    return tableau[Math.floor(Math.random() * tableau.length)];
}
// Les archetypes du bestiaire, pour le tirage des apparitions (apparitions.js).
window.ARCHETYPES_MONSTRES = Object.keys(AMBIANCE_ARCHETYPES);

window.ouvrirTableRencontres = function() {
    window.naviguerFenetre("etape-menu-outils", "etape-rencontres-monstres");
    window.dessinerTableRencontres();
};
window.fermerTableRencontres = function() {
    window.naviguerFenetre("etape-rencontres-monstres", "etape-menu-outils");
};
// -------------------------------------------------------------------------
//  Sous-agent IA : MIA_BESTIAIRE (nomme toute la rencontre en un seul appel)
// -------------------------------------------------------------------------
//  Un appel unique pour tout le groupe : c'est plus rapide, moins coûteux, et
//  surtout l'IA voit la rencontre entière, donc elle évite les doublons.
window.nommerMonstresIA = async function(composition) {
    // Repli immédiat : noms de secours tirés au sort, sans doublon.
    const nommerParDefaut = () => {
        const dejaPris = new Set();
        return composition.map(m => {
            const banque = NOMS_SECOURS[m.archetype] || ["Créature"];
            let nom = hasard(banque);
            let essais = 0;
            while (dejaPris.has(nom) && essais < 12) { nom = hasard(banque); essais++; }
            if (dejaPris.has(nom)) nom = `${nom} ${dejaPris.size + 1}`;
            dejaPris.add(nom);
            return nom;
        });
    };

    // Une IA du combat : la seconde clé (cles_gemini.js), à défaut la première.
    const cleGemini = typeof window.cleGemini === "function" ? window.cleGemini("combat") : localStorage.getItem("ivalis_GEMINI_API_KEY");
    if (!cleGemini || composition.length === 0) return nommerParDefaut();

    const listePourIA = composition.map((m, i) =>
        `${i + 1}. ${m.archetype} (palier ${m.palier})${m.leader || m.releveEnLeader ? " — LEADER du groupe" : ""} — ${AMBIANCE_ARCHETYPES[m.archetype] || ""}`
    ).join("\n");

    // v287 — Nico : « assure-toi qu'il génère en suivant les races et le RP, dans
    // un monde antique ; les noms des ennemis doivent être représentatifs du RP ».
    const region = Number(((window.PARTIE_DATA || {}).Position_Groupe || {}).Region) || 0;
    // v309 : les races du Grimoire (Monde_Races), lues par combat_rp.js.
    if (typeof window.chargerRacesDuMonde === "function") { try { await window.chargerRacesDuMonde(); } catch (e) {} }
    const monde = typeof window.contexteEnnemisIvalis === "function" ? window.contexteEnnemisIvalis(region) : "Univers : Antique Fantastique.";
    const crp = (window.PARTIE_DATA || {}).Combat_RP;
    const recit = crp && (crp.Raison || crp.Adversaires) ? `${crp.Raison || ""} ${crp.Adversaires ? "(adversaires : " + crp.Adversaires + ")" : ""}`.trim() : "";
    const deja = (window.MONSTRES_PARTIE || []).filter(m => m && !m.compagnonDe).map(m => m.prenom || m.nom).filter(Boolean);
    const promptSysteme = `Tu es MIA_BESTIAIRE, l'IA qui baptise les créatures d'un jeu de rôle ANTIQUE FANTASTIQUE (mythologie, Antiquité magique — jamais médiéval).
On te donne la composition d'un groupe d'ennemis. Tu dois trouver UN nom court et thématique par créature.

LE MONDE :
${monde}
${recit ? `\nLE COMBAT EN COURS, DANS LE RÉCIT : ${recit}` : ""}${deja.length ? `\nDÉJÀ SUR LE TERRAIN : ${deja.slice(0, 12).join(", ")}` : ""}

RÈGLES :
- Ce sont des gens ou des bêtes de CE monde : un peuple d'Elyria (selon la région, et le récit s'il y en a un), ou une bête de la faune locale ou de la mythologie. S'il y a déjà des ennemis sur le terrain ou un combat du récit, les nouveaux sont de LEUR bande (même peuple, même cause).
- (v327) LES RENFORTS SONT DES ALLIÉS DES ENNEMIS : ils arrivent pour aider ceux qui sont déjà sur le terrain (ou les adversaires du récit) — compagnons de leur bande, leurs gardes, leurs bêtes, leurs mercenaires. Jamais un passant, un innocent, un être neutre ou hostile à eux. Un SOUTIEN est le soutien DE CETTE BANDE (« Guérisseuse des esclavagistes », « Chamane de la meute »), jamais un soigneur neutre ou d'un autre camp ; pour une meute de bêtes, une bête de la même meute (le vieux mâle qui hurle).
- Le nom dit qui il est : son peuple, sa bande ou son métier (« Frondeur gob », « Hoplite de la Cendre », « Esclavagiste d'Arcaï »), ou un nom propre de son peuple avec un surnom. Jamais de nom médiéval ou de jeu vidéo générique (gobelin, troll, arbalétrier, chevalier, « Ombre sanglante »).
- Le nom colle au rôle indiqué (un TANK est massif ; un DPS MAGE DISTANCE est un lanceur de sorts…).
- 1 à 3 mots maximum, en français, sans numéro ni chiffre.
- Le palier donne la stature : "Petit" = créature mineure, "Normal" = combattant ordinaire, "Boss" = créature légendaire au nom marquant.
- Le LEADER du groupe porte un titre de chef de CETTE bande (chef de meute, capitaine, grand prêtre, stratège…).
- Tous les noms doivent être DIFFÉRENTS les uns des autres.
- Renvoie EXACTEMENT ${composition.length} nom(s), dans le même ordre que la liste.`;

    const outils = [{
        functionDeclarations: [{
            name: "nommerLesCreatures",
            description: "Donne la liste des noms, dans l'ordre exact des créatures fournies.",
            parameters: {
                type: "OBJECT",
                properties: {
                    noms: { type: "ARRAY", items: { type: "STRING" }, description: "Un nom par créature, dans l'ordre" }
                },
                required: ["noms"]
            }
        }]
    }];

    try {
        const corps = JSON.stringify({
            systemInstruction: { parts: [{ text: promptSysteme }] },
            contents: [{ role: "user", parts: [{ text: `Voici le groupe à nommer :\n${listePourIA}` }] }],
            tools: outils,
            toolConfig: { functionCallingConfig: { mode: "ANY" } }
        });
        const res = typeof window.fetchGemini === "function" ? await window.fetchGemini("combat", corps)
            : await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${cleGemini}`, {
                method: "POST", headers: { "Content-Type": "application/json" }, body: corps });

        const data = await res.json();
        const appel = data.candidates?.[0]?.content?.parts?.find(p => p.functionCall)?.functionCall;
        const noms = appel?.args?.noms;

        if (!Array.isArray(noms) || noms.length === 0) return nommerParDefaut();

        // L'IA peut en renvoyer trop peu : on complète avec les noms de secours.
        const secours = nommerParDefaut();
        return composition.map((m, i) => {
            const nom = (noms[i] || "").toString().trim();
            return nom.length > 0 ? nom.slice(0, 40) : secours[i];
        });

    } catch (e) {
        console.error("[MIA_BESTIAIRE] Nommage impossible, repli sur les noms de secours :", e);
        return nommerParDefaut();
    }
};

// -------------------------------------------------------------------------
//  Pose d'un monstre sur le plateau
// -------------------------------------------------------------------------
//  Crée le document, le pion, et l'inscrit dans l'ordre d'initiative. Sert à la
//  génération initiale ET à l'arrivée d'un renfort. `options.premiereArrivee` :
//  une créature du départ, qui entre autour du repère des ennemis (v263) ; un
//  renfort entre par les cases d'apparition peintes.
window.poserMonstreSurTerrain = async function(monstre, tokensData, options) {
    let gabarit = window.gabaritMonstre(monstre.archetype, monstre.palier);
    // Des PV en moins (ou en plus) que le gabarit (v268 : les cohues de
    // l'Apparition 4, les surgis d'un piège).
    const ajusterPv = (g) => (!g || !Number(monstre.pvPct)) ? g
        : { ...g, PV: Math.max(1, Math.round((Number(g.PV) || 0) * (1 + Number(monstre.pvPct) / 100))) };
    gabarit = ajusterPv(gabarit);

    // LE BESTIAIRE N'EST PAS TOUJOURS EN MÉMOIRE, et ça a coûté tous les renforts.
    //
    // Les gabarits ne sont lus qu'à deux occasions : l'ouverture de la fenêtre
    // de gestion des monstres, et la génération d'une rencontre. Autrefois
    // c'était suffisant, parce que le poste qui générait la rencontre était
    // aussi celui qui posait les renforts.
    //
    // Depuis que le cerveau décide des chutes, c'est le poste cerveau qui
    // appelle marquerMonstreMort puis entrerRenfortMonstre — et ce poste-là
    // n'est pas forcément celui qui a lancé la rencontre. Il se retrouvait avec
    // GABARITS_MONSTRES vide, un « Gabarit introuvable » en console, et pas le
    // moindre renfort sur le terrain de toute la partie.
    //
    // On relit donc le bestiaire à la demande, une seule fois, quand la clé
    // cherchée manque. C'est une lecture de plus le jour où elle sert, et rien
    // du tout les autres jours.
    if (!gabarit) {
        try {
            await window.chargerGabaritsMonstres();
            gabarit = ajusterPv(window.gabaritMonstre(monstre.archetype, monstre.palier));
        } catch (e) {
            console.error("Relecture du bestiaire impossible :", e);
        }
    }

    if (!gabarit) {
        console.error("Gabarit introuvable :", monstre);
        return null;
    }

    const idMonstre = "MONSTRE_" + Math.random().toString(36).substring(2, 9);

    await window.creerMonstreDepuisGabarit(idMonstre, gabarit, {
        // Le leader (v262) : ses PV et ses défenses en plus, sur sa fiche ; ses
        // dégâts, soins et chances d'état en plus, au combat (moteur_pur.js).
        ...(monstre.leader ? window.champsLeader(gabarit) : {}),
        ...(monstre.releveEnLeader && !monstre.leader ? { Releve_En_Leader: true } : {}),
        // Les apparitions (v268) : fuyard, ancre, surgi d'un piège.
        ...(monstre.fuyard ? { Comportement_Fuyard: { ...monstre.fuyard } } : {}),
        ...(monstre.ancre ? { Ancre_Apparition: true } : {}),
        ...(monstre.piege ? { Piege: true } : {}),
        // Le moteur de combat lit Prenom/Nom_Personnage pour l'affichage : le nom
        // trouvé par l'IA tient dans le prénom, le nom reste vide.
        Prenom_Personnage: monstre.nom,
        Nom_Personnage: "",
        Initiative: 10,
        Critique: 5,
        Competences_Max: 4,
        // LES COMBATS DU RÉCIT (v278, combat_rp.js) : son pion dessiné, et pour
        // un PNJ nommé son portrait (la fenêtre de tour le montre en pied).
        URL_Cloudinary: monstre.portrait || "",
        URL_Token: monstre.token || "",
        ...(monstre.pnj ? { PNJ_Nomme: monstre.pnj } : {}),
        ...(monstre.description ? { Description_Physique: String(monstre.description).slice(0, 600) } : {})
    });

    // Une créature du DÉPART entre autour du repère des ennemis posé à la
    // réinitialisation (v263). Un RENFORT entre sur une case d'apparition
    // peinte par le MJ (pinceau SPAWN, v261), libre, au hasard ; sans case
    // peinte, autour du repère — et à défaut de repère (ou de module de combat
    // chargé), au plus près du centre comme autrefois.
    // Surgie d'un piège (v268) : autour de la case piégée.
    const placer = options && options.autour && typeof window.trouverHexLibreAutour === "function"
        ? (t) => window.trouverHexLibreAutour(t, options.autour, 1)
        : options && options.premiereArrivee ? window.casePremiereArriveeEnnemi : window.caseApparitionEnnemi;
    const hexLibre = typeof placer === "function" ? placer(tokensData) : window.trouverHexLibreVTT(tokensData);
    tokensData[idMonstre] = { q: hexLibre.q, r: hexLibre.r, url: monstre.token || "", taille: 55 };

    const partieRef = doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE);
    const partieSnap = await getDoc(partieRef);
    if (partieSnap.exists()) {
        const ordre = partieSnap.data().Ordre_Initiative || [];
        if (!ordre.includes(idMonstre)) {
            ordre.push(idMonstre);
            await updateDoc(partieRef, { Ordre_Initiative: ordre });
        }
    }

    return idMonstre;
};

// -------------------------------------------------------------------------
//  Le compagnon du Pisteur
// -------------------------------------------------------------------------
//  Un document Monstres DE SON CAMP (COMPAGNON_<héros>), posé à côté de son
//  maître quand les héros se déploient. Tout le reste suit le chemin des
//  créatures : le cerveau le joue (jouerCompagnon, juste après son maître), la
//  réinitialisation du combat l'efface (nettoyerMonstresCombat) — il revient
//  donc avec ses 25 PV au combat suivant. Rend son identifiant, ou null.
window.ID_COMPAGNON = (idMaitre) => "COMPAGNON_" + idMaitre;
window.donneesCompagnon = function(heros) {
    const c = (heros && heros.compagnon) || {};
    // (v352) 25 PV, +5 aux niveaux 5 et 9 du Pisteur (compagnonPv) ; 17 % d'esquive.
    const atout = typeof window.atoutRace === "function" ? (window.atoutRace(heros) || {}) : {};
    const pv = 25 + (Number(atout.compagnonPv) || 0);
    return {
        ID_Partie: window.ID_PARTIE_COURANTE || heros.idPartie || "",
        ID_Joueur: "MJ",
        Camp: heros.camp || "Allié",
        Statut: "Vivant",
        Compagnon_De: heros.idPersonnage,
        Prenom_Personnage: c.nom || "Compagnon",
        Nom_Personnage: "",
        Archetype: "Compagnon",
        Palier: "",
        PV_Max: pv, PV_Actuels: pv,
        Fatigue_Max: 100, Fatigue_Actuelle: 100,
        Esquive: 17, Parade: 0, Critique: 0,
        Def_Physique: 0, Def_Magique: 0,
        Regeneration: 0, Repos_Long: 0,
        Nombre_Actions: 1, XP_Groupe: 0,
        Couleur: heros.couleur || "#7cb342",
        Personnalite: "brutal",
        Initiative: 0, Competences_Max: 0,
        URL_Cloudinary: c.image || "",
        URL_Token: c.token || c.image || "",
        // Le nom RP de son attaque (nommerAttaqueCompagnon, app.js).
        Nom_Attaque: c.attaque || ""
    };
};
window.poserCompagnonSurTerrain = async function(heros, tokensData) {
    if (!heros || !window.ID_PARTIE_COURANTE) return null;
    // (v418) Un compagnon mort (un groupe vaincu, blessures_ui.js) ne revient plus.
    if (heros.compagnon && heros.compagnon.mort) return null;
    const idCompagnon = window.ID_COMPAGNON(heros.idPersonnage);
    if (tokensData[idCompagnon]) return null;
    const data = window.donneesCompagnon(heros);
    window.SOURCE_COMBATTANTS[idCompagnon] = COLLECTION_MONSTRES;
    await setDoc(doc(db, COLLECTION_MONSTRES, idCompagnon), data);

    // Une case libre au contact de son maître (ou au plus près).
    const maitre = tokensData[heros.idPersonnage] || (typeof window.pointApparition === "function"
        ? window.pointApparition(heros.camp || "Allié") : null);
    const hexLibre = typeof window.trouverHexLibreAutour === "function"
        ? window.trouverHexLibreAutour(tokensData, maitre, 1)
        : window.trouverHexLibreVTT(tokensData);
    tokensData[idCompagnon] = { q: hexLibre.q, r: hexLibre.r, url: data.URL_Token, taille: 55 };

    // Un compagnon d'avant le nom RP de son attaque en reçoit un, sans
    // retarder le déploiement : la fiche de la bête est complétée ensuite.
    if (!data.Nom_Attaque && typeof window.assurerNomAttaqueCompagnon === "function") {
        window.assurerNomAttaqueCompagnon(heros)
            .then(nom => nom ? updateDoc(doc(db, COLLECTION_MONSTRES, idCompagnon), { Nom_Attaque: nom }) : null)
            .catch(e => console.error("🐾 [Compagnon] Nom d'attaque :", e));
    }

    const partieRef = doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE);
    const partieSnap = await getDoc(partieRef);
    if (partieSnap.exists()) {
        const ordre = partieSnap.data().Ordre_Initiative || [];
        if (!ordre.includes(idCompagnon)) {
            ordre.push(idCompagnon);
            await updateDoc(partieRef, { Ordre_Initiative: ordre });
        }
    }
    return idCompagnon;
};

// Ce qu'un leader posé reçoit sur sa fiche (v262) : ses PV et ses défenses
// rehaussés, d'après les réglages du moment (Paramètres > Monstres).
window.champsLeader = function(gabarit) {
    const l = (window.REGLAGES_MONSTRES || window.normaliserReglagesMonstres(null)).leader;
    // Sur la triche du niveau du groupe (v263 ; v406 : sa ligne de PV).
    const pv = window.pvAvecTriche(gabarit) + l.pv;
    return {
        Leader: true,
        PV_Max: pv, PV_Actuels: pv,
        Def_Physique: (Number(gabarit.Res_Physique) || 0) + l.resistances,
        Def_Magique: (Number(gabarit.Res_Magique) || 0) + l.resistances
    };
};

// -------------------------------------------------------------------------
//  Génération complète, déclenchée par le bouton "Valider" de la fenêtre
// -------------------------------------------------------------------------
//  `choix` : 1, 2, 3, 4 — ou « aleatoire ». Toutes les créatures du départ
//  entrent, autour du repère des ennemis (v263) ; les renforts attendent leur
//  heure dans la réserve, et entreront par les cases d'apparition peintes. Toute la rencontre est nommée d'un seul appel,
//  renforts compris : l'IA évite ainsi les doublons.
// `options.tirage` (v278, combat_rp.js) : la rencontre d'un combat du récit,
// déjà tirée selon les règles des apparitions et déjà habillée par MIA_ENNEMIS
// (noms, pions) — elle n'est ni retirée, ni renommée.
window.genererRencontreMonstres = async function(choix, options) {
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) {
        alert("Ouvre d'abord un combat : les monstres ont besoin d'un plateau pour apparaître.");
        return;
    }

    // Les gabarits doivent être chargés, sinon aucune stat à recopier. On les
    // relit systématiquement : le tableau d'équilibrage peut avoir été modifié
    // depuis un autre appareil, et une rencontre lancée sur des valeurs périmées
    // donnerait des monstres et des techniques qui ne correspondent plus au
    // bestiaire. Une lecture de plus ne coûte rien à côté de ça.
    try {
        await window.chargerGabaritsMonstres();
    } catch (e) {
        console.error("Relecture des gabarits impossible, on garde ceux en mémoire :", e);
    }

    const tirage = options && options.tirage ? options.tirage : window.tirerApparition(choix, options && options.cas);
    if (tirage.depart.length === 0) {
        alert("Aucun gabarit de monstre disponible : ouvre Paramètres > Outils > Monstres pour les initialiser.");
        return;
    }

    const tous = [...tirage.depart, ...tirage.renforts];
    if (!tous.every(m => m.nom)) {
        const noms = await window.nommerMonstresIA(tous);
        tous.forEach((m, i) => { m.nom = m.nom || noms[i] || "Créature"; });
    }

    const tokensData = { ...window.TOKENS_VTT_DATA };
    const poses = [];
    for (const monstre of tirage.depart) {
        const idPose = await window.poserMonstreSurTerrain(monstre, tokensData, { premiereArrivee: true });
        if (idPose) poses.push({ ...monstre, id: idPose });
    }

    // Seuls les pions posés à l'instant : renvoyer toute la carte remettrait au
    // passage les positions périmées des combattants déjà sur le plateau.
    window.TOKENS_VTT_DATA = tokensData;
    await window.enregistrerPionsVTT(...poses.map(p => p.id));
    await window.sauvegarderReserveMonstres(tirage.renforts);

    // Les techniques sont forgées EN ARRIÈRE-PLAN, sans bloquer : les pions
    // apparaissent tout de suite, et les bannières se remplissent quelques
    // secondes plus tard (les monstres ne jouent de toute façon qu'au tour de
    // l'IA de combat). Les créatures sont traitées en parallèle entre elles.
    if (typeof window.equiperCompetencesRencontre === "function") {
        window.equiperCompetencesRencontre(poses).catch(e => console.error(e));
    }

    // L'apparition et l'identifiant de la rencontre restent sur la partie.
    // L'identifiant sert au butin : il lui permet de savoir s'il appartient au
    // combat en cours ou à un combat déjà terminé (cf. demarrerButin). Plus de
    // difficulté : le butin tire ses raretés sur la ligne « Normale ».
    if (typeof window.modifierPartie === "function") {
        // Ce que le cas change (v268) : son butin et son expérience (les
        // cohues de l'Apparition 4), ses cases piégées (Apparition 2).
        const pieges = tirage.pieges ? window.tirerCasesPiegees(tirage.pieges.pct, tokensData) : [];
        await window.modifierPartie(() => ({ maj: {
            Apparition_Rencontre: tirage.apparition,
            Apparition_Cas: tirage.cas,
            Apparition_Butin: tirage.butin ? { ...tirage.butin } : deleteField(),
            Pieges_Apparition: pieges.length ? pieges : deleteField(),
            Pieges_Renfort: tirage.pieges ? { possibilites: tirage.pieges.possibilites, pvPct: tirage.pieges.pvPct } : deleteField(),
            ID_Rencontre: "renc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8)
        } }));
        if (pieges.length) console.log(`🪤 ${pieges.length} cases piégées.`);
    }

    console.log(`🐲 Apparition ${tirage.apparition}${tirage.nomCas ? ` (${tirage.nomCas})` : ""} : `
        + `${tirage.depart.length} sur le terrain, ${tirage.renforts.length} en renfort.`);
    return { surLeTerrain: tirage.depart, enReserve: tirage.renforts, apparition: tirage.apparition, cas: tirage.cas };
};

// -------------------------------------------------------------------------
//  La réserve (les renforts qui attendent leur heure)
// -------------------------------------------------------------------------
//  Depuis la v262, chaque renfort sait quand il entre : au début d'une manche
//  (`entreeManche`), ou à la relève en leader de l'Apparition 1 (`surReleve`).
//  Une réserve d'avant (ni l'un ni l'autre) entre comme autrefois, dès qu'une
//  place se libère (entrerRenfortMonstre).
//  updateDoc et non setDoc/merge : merge fusionne les tableaux au lieu de les
//  remplacer, la réserve ne se viderait donc jamais.
window.sauvegarderReserveMonstres = async function(reserve) {
    if (!window.ID_PARTIE_COURANTE) return;
    const partieRef = doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE);
    await updateDoc(partieRef, { Reserve_Monstres: reserve || [] })
        .catch(e => console.error("Sauvegarde de la réserve :", e));
};

window.lireReserveMonstres = async function() {
    if (!window.ID_PARTIE_COURANTE) return [];
    const snap = await getDoc(doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE));
    return snap.exists() ? (snap.data().Reserve_Monstres || []) : [];
};

// LE COMBAT EST PERDU, OU CLOS (v287) : plus aucun renfort n'entre. Nico :
// « quand le combat a été perdu… ne lance pas de demande de spawn, c'est ça qui
// a fait bugger le truc » — tous les héros à terre, une manche s'ouvrait encore
// et sa vague entrait sur un combat que la défaite effaçait.
window.combatPerduOuClos = function() {
    const p = window.PARTIE_DATA || {};
    if (p.ID_Rencontre && p.Fin_Combat && p.Fin_Combat.idRencontre === p.ID_Rencontre) return true;
    const heros = (window.PERSOS_PARTIE || []).filter(x => typeof window.estHerosDuButin === "function" && window.estHerosDuButin(x));
    return heros.length > 0 && typeof window.estCombattantMort === "function" && heros.every(x => window.estCombattantMort(x.idPersonnage));
};

const estRenfortPrevu = (r) => !!(r && (r.surReleve || r.quandVide || Number(r.entreeManche) > 0));

// Fait entrer une partie de la réserve, d'un coup : leurs pions sur les cases
// d'apparition, leur place dans l'ordre d'initiative, la réserve récrite sans
// eux. Une pose ratée y laisse sa créature. Rend les identifiants posés.
async function faireEntrerRenforts(reserve, entrent, pourquoi) {
    const tokensData = { ...window.TOKENS_VTT_DATA };
    const poses = [];
    const restants = reserve.filter(r => !entrent.includes(r));
    for (const renfort of entrent) {
        const idMonstre = await window.poserMonstreSurTerrain(renfort, tokensData);
        if (idMonstre) poses.push({ ...renfort, id: idMonstre });
        else { console.error("Renfort impossible à poser, il reste en réserve :", renfort); restants.push(renfort); }
    }
    if (poses.length === 0) return [];
    window.TOKENS_VTT_DATA = tokensData;
    await window.enregistrerPionsVTT(...poses.map(p => p.id));
    await window.sauvegarderReserveMonstres(restants);
    // Leurs techniques, forgées en arrière-plan comme celles du départ.
    if (typeof window.equiperCompetencesRencontre === "function") {
        window.equiperCompetencesRencontre(poses).catch(e => console.error(e));
    }
    console.log(`🐲 Renfort (${pourquoi}) : ${poses.map(p => p.nom).join(", ")} entre${poses.length > 1 ? "nt" : ""} en jeu.`);
    return poses.map(p => p.id);
}

// LES RENFORTS DE L'APPARITION, À LEUR MANCHE (v262). Appelé par le poste qui
// tient le cerveau quand une manche commence (apparitionsDuTour, pont_combat.js) :
// tous ceux dont l'heure est venue entrent. `options.terrainVide` : plus une
// créature ennemie debout dans l'état du combat — la vague suivante n'attend
// alors pas son heure (les fiches confirment : une créature posée mais pas
// encore entrée dans le combat compte comme debout).
window.entrerRenfortsPrevus = async function(manche, options) {
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) return [];
    if (window.combatPerduOuClos()) return [];
    const reserve = await window.lireReserveMonstres();
    const prevus = reserve.filter(r => r && !r.surReleve && (Number(r.entreeManche) > 0 || r.quandVide));
    if (prevus.length === 0) return [];
    const vide = !!(options && options.terrainVide)
        && !(typeof window.ennemisEncoreDebout === "function" && window.ennemisEncoreDebout());
    // CE QUI NE VIENT PLUS (v268) : une vague « annulée si tous sont vaincus »
    // quand le terrain s'est vidé avant son heure ; les renforts d'une ANCRE
    // qui ne tient plus debout (« tant qu'il est en vie »).
    const ancreDebout = typeof window.ancreApparitionDebout === "function" ? window.ancreApparitionDebout() : true;
    const caducs = reserve.filter(r => r && ((vide && (r.annuleSiVide || r.tantQueVivant)) || (r.tantQueVivant && !ancreDebout)));
    const restants = caducs.length ? reserve.filter(r => !caducs.includes(r)) : reserve;
    if (caducs.length) {
        console.log(`🐲 ${caducs.length} renfort(s) ne viendront plus (${vide ? "le terrain s'est vidé" : "l'ancre est tombée"}).`);
        await window.sauvegarderReserveMonstres(restants);
    }
    const encore = prevus.filter(r => !caducs.includes(r));
    let entrent = encore.filter(r => !r.quandVide && Number(r.entreeManche) <= Number(manche));
    if (vide) {
        // « Une fois tous morts » : leur vague entre ; sinon la suivante n'attend pas.
        const quandVide = encore.filter(r => r.quandVide);
        if (quandVide.length) entrent = [...entrent, ...quandVide];
        else if (entrent.length === 0) {
            const heures = encore.filter(r => Number(r.entreeManche) > 0).map(r => Number(r.entreeManche));
            if (heures.length) {
                const prochaine = Math.min(...heures);
                entrent = encore.filter(r => Number(r.entreeManche) === prochaine);
            }
        }
    }
    if (entrent.length === 0) {
        if (caducs.length && typeof window.verifierVictoireCombat === "function") setTimeout(() => window.verifierVictoireCombat(), 300);
        return [];
    }
    // LES FUYARDS CESSENT DE FUIR (Apparition 2) : la vague qui arrive le dit à
    // leurs fiches — le cerveau, lui, le sait déjà par leur `jusqua`.
    if (entrent.some(r => r.finFuite) && typeof window.arreterFuyards === "function") window.arreterFuyards().catch(e => console.error(e));
    return faireEntrerRenforts(restants, entrent, entrent.some(r => !r.quandVide && Number(r.entreeManche) <= Number(manche))
        ? `manche ${manche}` : "le terrain s'est vidé");
};

// L'ANCRE D'UNE APPARITION (v268, « à chaque fin de tour, tant qu'il est en
// vie, apparition d'un Petit ») tient-elle encore debout ?
window.ancreApparitionDebout = function() {
    const ancres = (window.MONSTRES_PARTIE || []).filter(m => m && m.ancre);
    if (ancres.length === 0) return false;
    const tombe = (m) => m.statut === "Mort" || m.zombie
        || (typeof window.estCombattantMort === "function" && window.estCombattantMort(m.idPersonnage));
    return ancres.some(m => !tombe(m));
};

// Les fuyards de l'Apparition 2 deviennent agressifs : leurs fiches le disent.
window.arreterFuyards = async function() {
    const fuyards = (window.MONSTRES_PARTIE || []).filter(m => m && m.fuyard);
    for (const m of fuyards) {
        await updateDoc(doc(db, COLLECTION_MONSTRES, m.idPersonnage), { Comportement_Fuyard: deleteField() })
            .catch(e => console.error("Fin de fuite :", e));
    }
};

// =========================================================================
//  LES CASES PIÉGÉES (v268, Apparition 2, « le terrain piégé »)
// =========================================================================
//  Nico : « sur la carte, 25 % de cases piégées. Si un joueur va sur une case
//  piégée : renfort de 2 Petits (avec −50 % de PV) autour de cette case, avec
//  un point d'exclamation et un nuage de fumée à la Naruto. » Les cases sont
//  tirées à la génération (Pieges_Apparition, sur la partie) — ni sous un pion,
//  ni à côté d'un héros —, et l'état du combat les reprend. Le cerveau dit qui
//  a marché dessus (mouvement_pur.js) ; le poste qui le tient fait surgir les
//  créatures (regime_cerveau.js).
window.tirerCasesPiegees = function(pct, tokensData) {
    const cases = typeof window.casesDuPlateau === "function" ? window.casesDuPlateau() : [];
    const pions = Object.values(tokensData || window.TOKENS_VTT_DATA || {}).filter(t => t && t.q !== undefined);
    const dist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
    const libres = cases.filter(c => !pions.some(t => dist(t, c) <= 1));
    const n = Math.round(libres.length * Math.max(0, Math.min(100, Number(pct) || 0)) / 100);
    for (let i = libres.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [libres[i], libres[j]] = [libres[j], libres[i]]; }
    return libres.slice(0, n).map(c => `${c.q}_${c.r}`);
};
window.declencherPiegeApparition = async function(hex) {
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT || !hex) return [];
    if (window.combatPerduOuClos()) return [];
    const regle = ((window.PARTIE_DATA || {}).Pieges_Renfort) || { possibilites: [{ Normal: 0, Petit: 2 }], pvPct: -50 };
    const creatures = (typeof window.tirerVagueApparition === "function"
        ? window.tirerVagueApparition({ possibilites: regle.possibilites, regle: "sansSoutien" }) : [])
        .map(m => ({ ...m, piege: true, ...(Number(regle.pvPct) ? { pvPct: Number(regle.pvPct) } : {}) }));
    if (creatures.length === 0) return [];
    const noms = await window.nommerMonstresIA(creatures).catch(() => []);
    creatures.forEach((m, i) => { m.nom = (noms && noms[i]) || "Embusqué"; });
    const tokensData = { ...window.TOKENS_VTT_DATA };
    const poses = [];
    for (const m of creatures) {
        const id = await window.poserMonstreSurTerrain(m, tokensData, { autour: { q: Number(hex.q), r: Number(hex.r) } });
        if (id) poses.push({ ...m, id });
    }
    if (poses.length === 0) return [];
    window.TOKENS_VTT_DATA = tokensData;
    await window.enregistrerPionsVTT(...poses.map(p => p.id));
    if (typeof window.equiperCompetencesRencontre === "function") window.equiperCompetencesRencontre(poses).catch(e => console.error(e));
    console.log(`🪤 Piège en (${hex.q},${hex.r}) : ${poses.map(p => p.nom).join(", ")} surgi${poses.length > 1 ? "ssent" : "t"}.`);
    return poses.map(p => p.id);
};

// LES RENFORTS DE LA RELÈVE (Apparition 1, cas 2) : la créature vient de se
// relever en leader, ceux qu'elle appelle entrent.
window.entrerRenfortsDeReleve = async function() {
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) return [];
    if (window.combatPerduOuClos()) return [];
    const reserve = await window.lireReserveMonstres();
    const entrent = reserve.filter(r => r && r.surReleve);
    if (entrent.length === 0) return [];
    return faireEntrerRenforts(reserve, entrent, "relève du leader");
};

// La relève inscrite dans le document de la créature : elle est leader pour de
// bon (son aura, sa fiche), sa jauge et ses défenses sont les nouvelles.
window.enregistrerReleveLeader = async function(idMonstre, c) {
    if (!idMonstre || !window.estMonstre(idMonstre)) return;
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    // Les valeurs du cerveau, telles quelles : une créature n'a pas de retouche DEV.
    const maj = {
        Leader: true, Releve_En_Leader: false,
        ...(c && n(c.pvMax) > 0 ? { PV_Max: n(c.pvMax) } : {}),
        ...(c && c.def ? { Def_Physique: n(c.def.physique), Def_Magique: n(c.def.magique) } : {}),
        ...(c && c.atouts && Array.isArray(c.atouts.resistances) ? { Resistances_Etats: [...c.atouts.resistances] } : {})
    };
    await updateDoc(doc(db, COLLECTION_MONSTRES, idMonstre), maj)
        .catch(e => console.error("Relève du leader :", e));
};

// Appelé quand un monstre vient de mourir : si une place est libre et qu'il
// reste un renfort d'avant la v262 (sans heure), il entre en jeu.
window.entrerRenfortMonstre = async function() {
    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) return null;

    const reserve = await window.lireReserveMonstres();
    if (reserve.length === 0) return null;

    // COMBIEN DE CRÉATURES TIENNENT ENCORE DEBOUT ? La question paraît simple,
    // et elle a pourtant failli rendre la réserve inutilisable.
    //
    // On comptait sur `MONSTRES_PARTIE`, qui vient tout droit des documents
    // Monstres. Or ces documents ne reçoivent plus une seule écriture de points
    // de vie depuis que le combat vit dans l'état du cerveau : tous les
    // monstres y sont éternellement au maximum, donc tous vivants, donc le
    // terrain paraissait toujours plein et aucun renfort n'entrait jamais.
    //
    // `estCombattantMort` lit PERSOS_PARTIE, où les chiffres du cerveau sont
    // reversés (fusionnerFichesCombat) : c'est la seule réponse du jeu à la
    // question « celui-là est-il à terre ? », et c'est celle qu'on prend.
    const aTerre = typeof window.estCombattantMort === "function"
        ? (m) => window.estCombattantMort(m.idPersonnage)
        : (m) => m.statut === "Mort" || (parseInt(m.PV_Actuels) || 0) <= 0;
    // Un zombie du Profanateur ne compte plus : il se bat pour les héros.
    // Le compagnon du Pisteur non plus.
    const vivants = (window.MONSTRES_PARTIE || []).filter(m => !aTerre(m) && !m.zombie && !m.compagnonDe).length;
    if (vivants >= limiteMonstresTerrain()) return null;

    // Seul un renfort d'avant la v262 attend une place libre : les autres ont
    // leur heure (entrerRenfortsPrevus, entrerRenfortsDeReleve).
    const index = reserve.findIndex(r => r && !estRenfortPrevu(r));
    if (index < 0) return null;
    const [renfort] = reserve.splice(index, 1);
    const tokensData = { ...window.TOKENS_VTT_DATA };
    const idMonstre = await window.poserMonstreSurTerrain(renfort, tokensData);

    // UNE POSE RATÉE NE DOIT PAS DÉVORER LA RÉSERVE. On retirait la créature de
    // la liste AVANT de savoir si elle arrivait vraiment à entrer : quand la
    // pose échouait, le renfort disparaissait de la réserve sans jamais toucher
    // le terrain, définitivement perdu — et la console annonçait quand même son
    // arrivée. On la remet à sa place et on laisse le prochain décès réessayer.
    if (!idMonstre) {
        console.error("Renfort impossible à poser, il reste en réserve :", renfort);
        return null;
    }

    window.TOKENS_VTT_DATA = tokensData;
    await window.enregistrerPionsVTT(idMonstre);
    await window.sauvegarderReserveMonstres(reserve);

    // Un renfort arrive en cours de combat : il lui faut ses techniques, elles
    // aussi forgées en arrière-plan pour ne pas figer l'écran en plein tour.
    if (typeof window.equiperCompetencesMonstre === "function") {
        window.equiperCompetencesMonstre(idMonstre, { ...renfort, id: idMonstre }).catch(e => console.error(e));
    }

    console.log(`🐲 Renfort : ${renfort.nom} entre en jeu.`);
    return idMonstre;
};

// -------------------------------------------------------------------------
//  Mort et nettoyage
// -------------------------------------------------------------------------
//  Le monstre est d'abord marqué Mort (le cadavre reste visible, les effets en
//  cours qui le ciblent ne pointent pas dans le vide), puis réellement effacé
//  de la base à la fin du combat.
// `options.sansRenfort` : le renfort est géré à part — il attend la fin du
// tour (regime_cerveau.js, renfortsDuTour).
window.marquerMonstreMort = async function(idMonstre, options) {
    if (!window.estMonstre(idMonstre)) return;
    await updateDoc(doc(db, COLLECTION_MONSTRES, idMonstre), { Statut: "Mort" })
        .catch(e => console.error("Marquage de la mort :", e));
    if (!(options && options.sansRenfort)) await window.entrerRenfortMonstre();
};

// Efface tous les monstres de la partie : documents, pions, initiative, réserve.
// Appelé par la réinitialisation du combat (seule vraie "fin de combat" du jeu)
// et disponible pour un nettoyage manuel.
window.nettoyerMonstresCombat = async function() {
    if (!window.ID_PARTIE_COURANTE) return;

    const monstres = [...(window.MONSTRES_PARTIE || [])];
    const vttRef = doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE);
    const partieRef = doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE);

    for (const monstre of monstres) {
        const id = monstre.idPersonnage;
        delete window.TOKENS_VTT_DATA[id];

        // ⚠️ Firestore n'efface PAS les sous-collections avec le document parent :
        // sans ce passage, les techniques forgées resteraient orphelines en base
        // à chaque combat. On les supprime donc explicitement avant le monstre.
        const idsCartes = Object.keys((window.CACHE_COMPETENCES_GLOBAL || {})[id] || {});
        for (const idCarte of idsCartes) {
            await deleteDoc(doc(db, COLLECTION_MONSTRES, id, "Competences", idCarte)).catch(e => console.error(e));
        }
        if (window.CACHE_COMPETENCES_GLOBAL) delete window.CACHE_COMPETENCES_GLOBAL[id];

        await deleteDoc(doc(db, COLLECTION_MONSTRES, id)).catch(e => console.error(e));
        await updateDoc(vttRef, { ["Tokens." + id]: deleteField() }).catch(e => console.error(e));
        delete window.SOURCE_COMBATTANTS[id];
    }

    if (typeof window.arreterEcouteCompetencesMonstres === "function") {
        window.arreterEcouteCompetencesMonstres();
    }

    const partieSnap = await getDoc(partieRef);
    if (partieSnap.exists()) {
        const idsMonstres = monstres.map(m => m.idPersonnage);
        const ordre = (partieSnap.data().Ordre_Initiative || []).filter(id => !idsMonstres.includes(id));
        const file  = (partieSnap.data().File_Attente_Combat || []).filter(item => !idsMonstres.includes(item.idPersonnage));
        await updateDoc(partieRef, {
            Ordre_Initiative: ordre,
            File_Attente_Combat: file,
            Reserve_Monstres: []
        }).catch(e => console.error(e));
    }

    window.MONSTRES_PARTIE = [];
    window.recomposerCombattants();
    if (typeof window.appliquerTokensVTT === "function") window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
    if (monstres.length > 0) console.log(`🧹 ${monstres.length} monstre(s) effacé(s) de la base.`);
};

// =========================================================================
//  6. LA FENÊTRE DE GÉNÉRATION (bouton 💀 des options de combat)
// =========================================================================

// L'apparition choisie : 1, 2, 3, 4 ou « aleatoire » (v262 — plus de difficulté).
window.APPARITION_RENCONTRE_CHOISIE = "aleatoire";

window.ouvrirGenerationRencontre = function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    if (!window.ID_PARTIE_COURANTE || !window.PLATEAU_VTT) {
        alert("Ouvre d'abord un combat : les monstres ont besoin d'un plateau pour apparaître.");
        return;
    }

    const voile = document.getElementById("etape-generation-rencontre");
    if (!voile) return;

    afficherModesApparitions();
    window.choisirApparitionRencontre("aleatoire");
    window.actualiserNiveauGroupe();
    window.afficherNiveauGroupe();

    const btn = document.getElementById("btn-valider-rencontre");
    if (btn) { btn.disabled = false; btn.innerText = "Valider"; }

    voile.style.display = "flex";
};

window.fermerGenerationRencontre = function() {
    const voile = document.getElementById("etape-generation-rencontre");
    if (voile) voile.style.display = "none";
};

// (v392) LE MODE DE CHAQUE APPARITION. Nico : « dans le choix des apparitions en mode
// arène, que l'on puisse choisir dans chaque apparition quel mode choisir ». Sous chaque
// apparition, ses modes (lus dans la table, celle de l'éditeur comprise) et « Au hasard » ;
// en toucher un choisit l'apparition et ce mode.
function afficherModesApparitions() {
    const table = window.APPARITIONS || (typeof window.normaliserTableApparitions === "function" ? window.normaliserTableApparitions(null) : null);
    if (!table) return;
    const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    document.querySelectorAll(".choix-apparition-rencontre[data-apparition]").forEach(el => {
        const n = Number(el.dataset.apparition), def = table[n];
        let modes = el.querySelector(".modes-apparition");
        if (!def || !Array.isArray(def.cas)) { if (modes) modes.remove(); return; }
        if (!modes) { modes = document.createElement("div"); modes.className = "modes-apparition"; el.appendChild(modes); }
        modes.innerHTML = `<button type="button" class="mode-apparition" data-cas="">Au hasard</button>`
            + def.cas.map((c, i) => `<button type="button" class="mode-apparition" data-cas="${i}">${echapper(c.nom || ("Mode " + (i + 1)))}</button>`).join("");
        modes.onclick = (ev) => {
            const b = ev.target.closest(".mode-apparition");
            if (!b) return;
            ev.stopPropagation();
            if (typeof window.jouerSonClic === "function") window.jouerSonClic();
            window.choisirApparitionRencontre(n, b.dataset.cas === "" ? null : Number(b.dataset.cas));
        };
    });
}

window.choisirApparitionRencontre = function(choix, cas) {
    window.APPARITION_RENCONTRE_CHOISIE = (window.NUMEROS_APPARITION || [1, 2, 3, 4]).includes(Number(choix)) ? Number(choix) : "aleatoire";
    // Toucher l'apparition elle-même : son mode au hasard.
    window.MODE_RENCONTRE_CHOISI = window.APPARITION_RENCONTRE_CHOISIE !== "aleatoire" && Number.isInteger(cas) ? cas : null;
    document.querySelectorAll(".choix-apparition-rencontre").forEach(el => {
        const ici = el.dataset.apparition === String(window.APPARITION_RENCONTRE_CHOISIE);
        el.classList.toggle("actif", ici);
        el.querySelectorAll(".mode-apparition").forEach(b => {
            const c = b.dataset.cas === "" ? null : Number(b.dataset.cas);
            b.classList.toggle("choisi", ici && c === window.MODE_RENCONTRE_CHOISI);
        });
    });
};

window.validerGenerationRencontre = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    const btn = document.getElementById("btn-valider-rencontre");
    if (btn) { btn.disabled = true; btn.innerText = "Invocation..."; }

    try {
        await window.genererRencontreMonstres(window.APPARITION_RENCONTRE_CHOISIE, { cas: window.MODE_RENCONTRE_CHOISI });
        window.fermerGenerationRencontre();
    } catch (e) {
        console.error("Erreur de génération de la rencontre :", e);
        alert("La génération a échoué. Regarde la console pour le détail.");
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = "Valider"; }
    }
};
