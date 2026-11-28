// =========================================================================
//  IVALIS — LES CLASSES (création de personnage, après le choix de la race)
// =========================================================================
//  Pour l'instant : l'architecture et le lien avec la base. Les effets des
//  classes viendront après — chaque document a déjà la place de les recevoir.
//
//  LE PARCOURS
//    races → genre → GRILLE DES CLASSES (cartes de tarot 7:12, bordure dorée,
//    rangées de 4) → FICHE DE LA CLASSE (image de fond, grand titre, bouton de
//    validation) → fenêtre d'identité, comme avant.
//    Le bouton rond (flèche coudée), en haut à gauche : de la fiche, il ramène
//    à la grille ; de la grille, à l'écran des races.
//
//  LA BASE
//    Collection « Classes » : un document par classe (Nom, Image_Tarot,
//    Image_Fond, Ordre — et, plus tard, ses effets). Le héros garde la sienne
//    dans le champ « Classe » de sa fiche (Personnages).
//    Tant que la collection est vide (ou illisible), l'écran s'affiche avec la
//    liste écrite ici : il ne dépend jamais du réseau pour exister. Le bouton
//    « Installer les classes » des Paramètres recopie cette liste dans la base,
//    SANS écraser ce qu'on y aurait ajouté (écriture fusionnée).
//
//  LES IMAGES : object-fit: cover, JAMAIS fill. fill étire l'image — c'est ce
//  qui déformait les fonds de l'écran des races sur tablette.
// =========================================================================

import { db } from "./firebase-config.js?v=2";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const COLLECTION_CLASSES = "Classes";

// L'identifiant de document d'une classe : son nom sans accents ni espaces.
const identifiantClasse = (nom) => "CLASSE_" + String(nom || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");

const C = (ordre, nom, imageTarot, imageFond) =>
    ({ id: identifiantClasse(nom), ordre, nom, imageTarot, imageFond });

window.CLASSES_PAR_DEFAUT = [
    C(1,  "Pisteur",           "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440203/IMG_2165_a6htgd.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790438698/Pisteur_fond_lpv2kp.png"),
    C(2,  "Assassin",          "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440203/IMG_2162_jo6qyh.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790438697/assassin_fond_ztints.png"),
    C(3,  "Chasseur de mages", "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440203/IMG_2161_t3uyul.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790438697/Chasseur_de_mage_fond_hnp2gf.png"),
    C(4,  "Sentinelle",        "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440202/IMG_2160_vbqfus.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790438697/sentinelle_fond_k7utrw.png"),
    C(6,  "Profanateur",       "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440202/IMG_2172_m1dgfp.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790438696/Profanateur_fond_c3yyaz.png"),
    C(7,  "Géomancien",        "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440202/IMG_2168_fmgyk1.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790438698/G%C3%A9omancien_fond_b72j1c.png"),
    C(8,  "Protecteur",           "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440202/IMG_2159_iligqv.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794173198/IMG_2257_ucdhvf.png"),
    C(9,  "Oracle",            "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440202/IMG_2169_hbb5xu.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790438698/Oracle_fond_n7togf.png"),
    C(10, "Vampire",           "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440202/IMG_2173_yygc0q.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790438696/Vampire_fond_wapbww.png"),
    C(11, "Sorcier",           "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440202/IMG_2171_u2hda6.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790438696/Necromancien_fond_duglq6.png"),
    C(13, "Médicus",           "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790440201/IMG_2166_xcmkfp.jpg",
                               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1790438697/Medicus_fond_nc0sv3.png"),
    // (v343) Nico : « vire l'Élémentariste et le Mage du chaos ; ajoute Inquisiteur,
    // Chaman, Berzerker, Maudit et Prêtre de la lumière ». Une seule image chacune :
    // le fond de sa double page (elle sert aussi de carte dans l'ancienne grille).
    // (v397) Nico : « la nouvelle image de fond de la classe Inquisiteur », et celle du Berserker.
    C(14, "Inquisiteur",          "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794360161/inquisiteur_mtcrjp.png", "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794693920/8743B6D2-58F5-4E31-A322-5A8C7E6BBD80_bv3d28.png"),
    C(15, "Chaman",               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794360161/chaman_dbjpiw.png", "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794360161/chaman_dbjpiw.png"),
    // (v360) « Berzerker » devient « Berserker » (Nico) : CLASSES_DOC_RENOMMEES.
    C(16, "Berserker",            "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794360161/beserker_h9l0fy.png", "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794693921/139F7204-B75C-42AF-B084-20A541983F30_gh6wwh.png"),
    C(17, "Maudit",               "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794360161/maudit_b6xsnz.png", "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794360161/maudit_b6xsnz.png"),
    C(18, "Prêtre de la lumière", "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794360161/prete_lumi%C3%A8re_yfuwp3.png", "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794360161/prete_lumi%C3%A8re_yfuwp3.png")
];

// =========================================================================
//  LE DESCRIPTIF D'UNE CLASSE (moitié gauche de sa fiche)
// =========================================================================
//  Une brève présentation, puis ce que la classe donne palier par palier. Les
//  RÈGLES elles-mêmes vivent dans app.js (ATOUTS_CLASSES) ; ce texte les dit
//  au joueur. Une classe sans descriptif garde sa fiche d'avant : le titre
//  seul, au milieu de la moitié gauche.
window.DESCRIPTIFS_CLASSES = {
    CLASSE_SORCIER: {
        presentation: "Les ombres répondent à sa voix. Le Sorcier frappe de loin, vide l'énergie de ses "
            + "ennemis, retourne leurs propres coups contre leurs alliés et change de place avec qui il "
            + "veut ; les plus aguerris ne perdent plus rien de leurs sorts quand on les serre de près.",
        paliers: [
            { niveau: 1, titre: "Sort : Ténèbres",
              points: ["Dans la Forge · 2 pts · Intelligence · 3 dégâts magiques bruts (aucune armure)",
                       "Les dégâts frappent la fatigue de la cible ; plus de fatigue ? Le reste frappe ses PV ×1,5",
                       "+1 case de portée de base sur tous ses sorts"] },
            { niveau: 3, titre: "Technique : Charme fratricide",
              points: ["Initiative 105 · 30 de fatigue · un ennemi à 5 cases",
                       "Sa prochaine compétence frappe l'un de ses propres alliés",
                       "Une fois par combat"] },
            { niveau: 5, titre: "Technique : Transfert",
              points: ["Initiative 100 · aucune fatigue · n'importe quel combattant (allié ou ennemi), où qu'il soit, même hors de vue",
                       "Se téléporte à sa place (il prend la sienne), et se soigne de 10 PV",
                       "Une fois par combat"] },
            { niveau: 9, titre: "Sorts à bout portant",
              points: ["Ses sorts à distance ne subissent plus de réduction au corps-à-corps"] }
        ]
    },
    CLASSE_PROTECTEUR: {
        presentation: "Lance au poing et bouclier levé, le Protecteur est le mur sur lequel la troupe "
            + "s'appuie. Il ne recule pas : il défie l'ennemi, il encaisse, et il couvre de son "
            + "bouclier le camarade qui combat à ses côtés.",
        paliers: [
            { niveau: 1, titre: "Discipline de la phalange",
              points: ["+8 % de parade",
                       "+5 % max de Provocation sur ses sorts qui provoquent (au-delà de la limite)"] },
            { niveau: 3, titre: "Technique : Rempart",
              points: ["Initiative 105 · réserve de 15 bloqués (pas dépensés), 4 manches · sur un allié adjacent",
                       "Chaque attaque qu'il reçoit est divisée en deux attaques indépendantes, à moitié des dégâts : une pour lui, une pour le Protecteur",
                       "Il faut rester côte à côte · une fois par combat"] },
            { niveau: 5, titre: "Bouclier de la phalange",
              points: ["+5 % max de Provocation encore (+10 % en tout)",
                       "Les boucliers lourds ne lui donnent plus aucun malus"] },
            { niveau: 9, titre: "Technique : Résonance du bouclier",
              points: ["Initiative 50 · aucune fatigue",
                       "Tous les ennemis au contact : 80 % de chance d'être étourdis (2 manches)",
                       "… et des dégâts physiques égaux à 15 % des PV max du Protecteur · une fois par combat"] }
        ]
    },
    CLASSE_PISTEUR: {
        presentation: "Il lit les traces, tire juste et ne chasse jamais seul. Le Pisteur cloue sa proie "
            + "sur place d'une flèche bien placée, pendant que son compagnon — une bête liée à lui par "
            + "le sang — se jette dans la mêlée.",
        paliers: [
            { niveau: 1, titre: "Compagnon animal",
              points: ["Une bête de votre choix (décrite à la création, pas plus grande qu'un cheval) combat à ses côtés",
                       "25 PV · 17 % d'esquive · 7 dégâts physiques au contact · 3 cases par tour, sans fatigue",
                       "Jouée par l'IA, juste après le Pisteur ; KO, elle revient au combat suivant"] },
            { niveau: 3, titre: "Technique : Lancer de bolas",
              points: ["Initiative 100 · aucune fatigue · un ennemi à 5 cases, en vue — sans arme à distance",
                       "Immobilisé à coup sûr (aucune esquive) pendant 2 manches · une fois par combat",
                       "Compagnon : +1 dégât"] },
            { niveau: 5, titre: "Compagnon aguerri",
              points: ["Compagnon : +5 PV et +1 dégât",
                       "+2 PV à chaque soin que le Pisteur donne à son compagnon"] },
            { niveau: 9, titre: "Technique : Lien de sang",
              points: ["Initiative 100 · aucune fatigue · son compagnon, au contact",
                       "Le soigne entièrement — et le relève avec tous ses PV s'il est KO · une fois par combat",
                       "Compagnon : +5 PV et +1 dégât (35 PV, 10 dégâts en tout)"] }
        ]
    },
    CLASSE_GEOMANCIEN: {
        presentation: "La terre lui obéit. Le Géomancien façonne le champ de bataille : ses sorts "
            + "couvrent de larges étendues, la roche surgit du sol à son ordre pour barrer la route et "
            + "couper les tirs, et rien de ce qu'il sème ne se retourne contre lui.",
        paliers: [
            { niveau: 1, titre: "Maître des étendues",
              points: ["Dans la Forge, la 5e case de zone payante d'une compétence ne coûte rien",
                       "+10 d'initiative sur ses compétences à zone",
                       "+5 de fatigue maximum"] },
            { niveau: 3, titre: "Technique : Mur de terre",
              points: ["Initiative 80 · 20 de fatigue par mur · autant de murs que sa fatigue le permet",
                       "Sur les cases choisies, à 5 cases et en vue : un pilier de roche de 10 PV, "
                           + "infranchissable, qui coupe la ligne de vue",
                       "Qui s'y tient est repoussé à côté (3 dégâts bruts) ; sans place, il reste sur des gravats et en prend 6",
                       "Cassé, il laisse des gravats : un terrain difficile"] },
            { niveau: 5, titre: "Passifs",
              points: ["Ses zones ne lui infligent aucun dégât",
                       "Le terrain difficile ne le ralentit pas",
                       "Il traverse ses propres murs"] },
            { niveau: 9, titre: "Technique : Coulée de lave",
              points: ["Initiative 10 · aucune fatigue · une fois par combat",
                       "Une ligne de lave de 3 cases devant lui, qui reste toute la rencontre",
                       "Qui s'y tient ou y entre : 5 dégâts magiques, 50 % de chance d'être Brûlé"] },
            { niveau: 9, titre: "Terre tenace",
              points: ["Ses zones persistantes durent un tour de plus (4 au lieu de 3)"] }
        ]
    },
    CLASSE_PROFANATEUR: {
        presentation: "Il souille ce qu'il touche et ne laisse rien reposer en paix. Sa glace "
            + "funèbre frappe comme une lame et hérisse la terre de pics, ses ennemis tombés se "
            + "relèvent pour le servir, et la mort elle-même doit attendre son tour avant de le prendre.",
        paliers: [
            { niveau: 1, titre: "Passif : Nécromancie",
              points: ["Un ennemi qu'il tue, ou qui tombe à côté de lui, se relève en zombie à son service",
                       "15 PV · morsure de 7 dégâts physiques · 2 cases par tour · joue en dernier",
                       "Il ne reste sur le terrain que 3 tours, puis retombe en poussière",
                       "Ses zombies se relèvent jusqu'à 2 cases autour de lui",
                       "Garde ses résistances, mais plus d'esquive ni de parade"] },
            { niveau: 3, titre: "Glace funèbre",
              points: ["Ses attaques magiques de glace font des dégâts physiques au lieu de magiques",
                       "+1 compétence à créer"] },
            { niveau: 5, titre: "Technique : Pointes de glace",
              points: ["Initiative 100 · aucune fatigue · une fois par combat",
                       "Des pics de glace jaillissent en cône devant lui (2, 3 puis 4 cases) et y restent 3 manches",
                       "Qui s'y tient ou y entre : 75 % de chance d'être Glacé (2 manches), et 5 % de ses PV max en moins"] },
            { niveau: 9, titre: "Passif : Dernier sursis",
              points: ["Tombé à 0 PV, il tient encore 2 tours debout avant d'être mis KO",
                       "Les coups sont ignorés, aucun soin possible · une fois par combat",
                       "Réserve : 30 d'énergie bloqués (pas dépensés) tant qu'il dure — sans eux, il tombe KO"] }
        ]
    },
    CLASSE_SENTINELLE: {
        presentation: "Rien ne passe la Sentinelle sans payer le prix. Elle garde sa place, punit "
            + "quiconque ose s'en approcher ou s'en éloigner, et quand la mêlée l'enserre, elle la "
            + "repousse d'un seul élan.",
        paliers: [
            { niveau: 1, titre: "Vigilance",
              points: ["+6 aux dégâts de ses attaques d'opportunité"] },
            { niveau: 3, titre: "Passif : Défenseur",
              points: ["Un ennemi qui entre dans sa zone (case adjacente) : 30 % de chance d'une attaque d'opportunité",
                       "Avec une arme à allonge (lance lourde), sa zone passe à 2 cases"] },
            { niveau: 5, titre: "Technique : Assaut de la sentinelle",
              points: ["Initiative 0 · aucune fatigue · une fois par combat",
                       "Repousse d'une case tous les combattants qui lui sont adjacents, alliés compris",
                       "Puis 70 % de chance d'une attaque d'opportunité sur chaque ennemi ainsi repoussé"] },
            { niveau: 9, titre: "Défenseur aguerri",
              points: ["Le Défenseur passe à 50 % de chance d'une attaque d'opportunité"] }
        ]
    },
    CLASSE_ORACLE: {
        presentation: "Le temps n'a pas de secret pour l'Oracle. Il voit venir chaque geste avant qu'il "
            + "ne parte, il ralentit ceux que sa magie arcanique touche, et sait ramener le combat "
            + "quelques instants en arrière.",
        paliers: [
            { niveau: 1, titre: "Prescience",
              points: ["+8 d'initiative sur ses compétences",
                       "Ses attaques arcaniques retirent de l'initiative à l'ennemi touché, cette manche et la suivante",
                       "Compétence de 30 de fatigue ou plus : −5 · 60 ou plus : −10 · 90 ou plus : −15"] },
            { niveau: 3, titre: "Esprit vif",
              points: ["Forge : « Initiative + » coûte 40 % de fatigue en moins",
                       "+1 compétence"] },
            { niveau: 5, titre: "Technique : Retour dans le passé",
              points: ["Initiative 100 · aucune fatigue · une fois par combat",
                       "Tous les personnages reprennent les positions qu'ils occupaient 3 tours auparavant",
                       "Seules les positions changent ; une case prise renvoie sur la case libre la plus proche"] },
            { niveau: 9, titre: "Technique : Retour arrière",
              points: ["Aucune fatigue · se choisit avec une autre compétence",
                       "Au début de son tour : un repos long, puis la compétence, avec la fatigue remise à jour",
                       "Une fois par combat"] }
        ]
    },
    CLASSE_ASSASSIN: {
        presentation: "Silencieux, patient, mortel : l'Assassin frappe là où ça ne pardonne pas. "
            + "Chaque proie qui tombe aiguise son instinct, et ses lames enduites de poison "
            + "achèvent ce que ses coups ont commencé.",
        paliers: [
            { niveau: 1, titre: "Instinct du tueur",
              points: ["Quand il met un ennemi KO : +15 % de chance de critique pendant 2 manches",
                       "Un nouveau KO relance la durée, sans cumul"] },
            { niveau: 3, titre: "Maître des poisons",
              points: ["Ses empoisonnements mordent à chaque fin de manche, 2 manches durant",
                       "-15 % de fatigue (énergie max) et -9 % des PV max en dégâts bruts à chaque fois"] },
            { niveau: 5, titre: "Technique : Assaut mortel",
              points: ["Initiative 100 · aucune fatigue",
                       "Deux cibles adjacentes, au contact : 10 dégâts physiques à chaque ennemi",
                       "100 % d'empoisonnement, même s'il esquive · une fois par combat"] },
            { niveau: 9, titre: "Instinct du tueur aiguisé",
              points: ["Le bonus passe à +25 % de chance de critique, pendant 2 manches",
                       "Cumulable : chaque KO ajoute le sien, avec ses propres 2 manches"] }
        ]
    },
    CLASSE_MEDICUS: {
        presentation: "Trousse en bandoulière et sang-froid à toute épreuve, le Médicus garde la troupe "
            + "debout. Il panse, il recoud, et là où les autres ne voient plus qu'un corps tombé, "
            + "il voit un compagnon à relever.",
        paliers: [
            { niveau: 1, titre: "Régénération naturelle",
              points: ["+5 % de régénération de fatigue en fin de manche", "+1 compétence à créer",
                       "+1 à chacun de ses soins"] },
            { niveau: 3, titre: "Mains sûres",
              points: ["+1 à chacun de ses soins (+2 en tout)", "+5 % d'esquive"] },
            { niveau: 5, titre: "Technique : Soin d'urgence",
              points: ["Initiative 70 · aucune fatigue",
                       "Soigne de 12 PV tous les alliés debout, où qu'ils soient",
                       "Une fois par combat · et +1 à chacun de ses soins (+3 en tout)"] },
            { niveau: 9, titre: "Technique : Prise en charge par Médicus",
              points: ["Initiative 0 · réserve de 20 bloqués (pas dépensés), 2 manches, pour lui et pour le réanimé",
                       "Réanime un allié KO adjacent avec 40 % de ses PV",
                       "Repousse d'une case tous les ennemis qui l'entourent · une fois par combat",
                       "Lui seul voit, très pâles, ses alliés tombés sur le plateau"] }
        ]
    },
    CLASSE_VAMPIRE: {
        presentation: "Ni tout à fait mort, ni tout à fait vivant, le Vampire se nourrit de ce qu'il "
            + "arrache à ses proies. Sa peau encaisse les coups, le froid ne le saisit plus "
            + "— mais le feu le ronge plus que tout autre. Les Vargens ne peuvent pas l'être.",
        paliers: [
            { niveau: 1, titre: "Sang froid",
              points: ["+15 % de résistance physique",
                       "Résiste au gel : −25 % de chance d'être Glacé, −15 % des sorts de glace",
                       "Craint le feu : brûlé, −60 % de soins reçus et 10 % de ses PV max en dégâts physiques par manche"] },
            { niveau: 3, titre: "Technique : Baiser du vampire",
              points: ["Initiative 100 · aucune fatigue · sur un ennemi au contact",
                       "25 % de ses PV max en dégâts bruts, à coup sûr",
                       "Se soigne de 60 % des dégâts infligés · une fois par combat"] },
            { niveau: 5, titre: "Sang ancien",
              points: ["Le malus de brûlure s'annule : il brûle comme tout le monde",
                       "+3 dégâts contre les Vargens"] },
            { niveau: 9, titre: "Technique : Nuée de chauves-souris",
              points: ["Initiative 100 · 40 d'énergie au lancement · réserve de 33 bloqués (pas dépensés), 2 manches",
                       "Son esquive passe à 40 % (plus si elle l'était déjà)",
                       "Renvoie 33 % des dégâts qu'il subit à qui les lui inflige · une fois par combat"] }
        ]
    },
    // (v368) LE CHAMAN, la dernière classe.
    CLASSE_CHAMAN: {
        presentation: "Il plante des totems qui sèment la peur, le poison ou le soin autour d'eux, "
            + "et les relie par des faisceaux d'énergie verte que personne ne traverse sans y laisser quelque chose.",
        paliers: [
            { niveau: 1, titre: "Technique : Totem",
              points: ["Un totem sur le terrain · +1 aux soins · +5 PV",
                       "Initiative 20 · fatigue 65, puis 15 bloqués (pas dépensés) par totem · posé à 2 cases, en vue",
                       "15 PV, 5 manches ; son effet, choisi à la création parmi douze esprits (Charisme, Sagesse, Intelligence), touche tout le monde à 1 case autour de lui"] },
            { niveau: 3, titre: "Un deuxième totem",
              points: ["Deux totems sur le terrain · +1 compétence · un nouvel esprit à apprendre à sa première pose (sa caractéristique à 14)",
                       "À 4 cases au plus, sans mur entre eux, deux totems se relient : qui traverse le faisceau vert subit leurs deux effets"] },
            { niveau: 5, titre: "Un troisième totem",
              points: ["Trois totems sur le terrain (chaque paire reliée a son faisceau)",
                       "Ses totems ne coûtent plus que 60 de fatigue et 10 de réserve"] },
            { niveau: 9, titre: "Technique : Renforcement chamanique",
              points: ["Ses totems ont 20 PV",
                       "Initiative 100 · aucune fatigue · une fois par combat : tous ses totems soignés et remis à 5 manches"] }
        ]
    },
    CLASSE_MAUDIT: {
        presentation: "Il ronge ses ennemis de malédictions qui s'accumulent, paie sa puissance de son "
            + "propre sang, et lie son destin à celui de sa victime.",
        paliers: [
            { niveau: 1, titre: "Malédiction avancée",
              points: ["Ses dégâts sur la durée se cumulent sur une même cible : un rond dit combien",
                       "Ses sorts offensifs n'ont pas la surpuissance classique",
                       "+5 PV · +1 compétence"] },
            { niveau: 3, titre: "Magie du sang",
              points: ["Dans la Forge : la Magie du sang, sur un sort offensif (0 point)",
                       "Le sort frappe ×1,2 ; au lancement, il perd 10 % de son coût en fatigue, en PV"] },
            { niveau: 5, titre: "Technique : Vaudou",
              points: ["Initiative 100 · aucune fatigue · un ennemi à 5 cases · une fois par combat",
                       "2 manches : tout ce qu'il perd ou reprend en PV, l'ennemi le perd ou le reprend aussi"] },
            { niveau: 9, titre: "Technique : Possession",
              points: ["Initiative 100 · réserve de 80 bloqués (pas dépensés) · un monstre à 6 cases · une fois par combat",
                       "Ni boss ni leader : 3 manches, il se bat pour son camp et se joue comme l'un de ses héros",
                       "Lui reste inerte (ni pas, ni carte) ; elle s'arrête si l'un des deux tombe"] }
        ]
    },
    CLASSE_BERSERKER: {
        presentation: "Plus il saigne, plus il frappe. Le Berserker se soigne mieux que quiconque, "
            + "entre en rage quand la mort le frôle, nargue l'ennemi tout entier, et finit par manier "
            + "deux armes à deux mains.",
        paliers: [
            { niveau: 1, titre: "Chair de guerre",
              points: ["−20 % de PV max",
                       "+30 % de soins reçus"] },
            { niveau: 3, titre: "Passif : Rage",
              points: ["Sous 25 % de ses PV : la Rage, 2 manches",
                       "Parade et esquive à 0 · +15 % de résistances physique et magique · +20 % de dégâts",
                       "Elle revient une fois finie, s'il est d'abord remonté à 25 % de ses PV ou plus"] },
            { niveau: 5, titre: "Technique : Régénération insolente",
              points: ["Initiative 100 · aucune fatigue · une fois par combat",
                       "Chaque ennemi sur la carte : 80 % de chance d'être Provoqué (2 manches)",
                       "Il reprend 20 PV"] },
            { niveau: 9, titre: "Deux armes à deux mains",
              points: ["Il peut tenir une arme à deux mains dans chaque main : −10 % de résistances physique et magique",
                       "Sans ces deux armes : +2 dégâts à chacune de ses attaques"] }
        ]
    },
    CLASSE_PRETRE_DE_LA_LUMIERE: {
        presentation: "La lumière le guide et le protège. Le Prêtre aveugle ses ennemis d'éclairs, garde "
            + "ses alliés des maux qui les guettent, voit clair dans les ténèbres, et sa foudre réduit "
            + "en cendres l'ennemi affaibli.",
        paliers: [
            { niveau: 1, titre: "Maîtrise de la lumière",
              points: ["Ses sorts de foudre ont 33 % de chance d'aveugler leur cible (2 manches)",
                       "Une chance fixe : elle ne s'additionne pas à l'effet Aveuglement de la carte",
                       "Purification par la lumière : l'allié qu'il purifie annule le prochain état néfaste qu'il devrait subir",
                       "+1 compétence"] },
            { niveau: 3, titre: "Vision dans les ténèbres",
              points: ["Insensible à l'Aveuglement"] },
            { niveau: 5, titre: "Technique : Appel de la lumière",
              points: ["Initiative 100 · aucune fatigue · une fois par combat",
                       "Aveugle tous les combattants sur la carte, alliés compris, sauf lui (2 manches)"] },
            { niveau: 9, titre: "Technique : Désintégration par la foudre",
              points: ["Les alliés à son contact reprennent 3 PV à chaque fin de manche",
                       "Initiative 75 · 75 de fatigue, puis 60 bloqués (pas dépensés) la manche suivante · une fois par combat",
                       "Un ennemi à 2 cases, à 50 % de ses PV ou moins, tombe sur le coup : son XP, aucun butin"] }
        ]
    },
    CLASSE_INQUISITEUR: {
        presentation: "Le feu purificateur répond à sa foi. L'Inquisiteur embrase ses ennemis, ne craint "
            + "pas les flammes, et fait fuir de terreur ceux qui brûlent.",
        paliers: [
            { niveau: 1, titre: "Flamme sacrée",
              points: ["+1 compétence",
                       "Résiste au feu (−25 % de chance d'être Brûlé, −15 % des sorts de feu) ; un Ondari devient totalement immunisé au Brûlé",
                       "+1 dégât magique à ses attaques de feu"] },
            { niveau: 3, titre: "Technique : Combustion instantanée",
              points: ["Initiative 0 · aucune fatigue · une fois par combat",
                       "Chaque ennemi sur la carte a 75 % de chance d'être Brûlé (2 manches)"] },
            { niveau: 5, titre: "Aura brûlante",
              points: ["Un ennemi Brûlé qui commence son tour à son contact prend 3 dégâts de feu",
                       "Ils ignorent la résistance magique ; rien s'il résiste au feu"] },
            { niveau: 9, titre: "Technique : Terreur ardente",
              points: ["Initiative 50 · 70 de fatigue · une fois par combat",
                       "Chaque ennemi Brûlé sur la carte est pris de Peur et fuit"] }
        ]
    },
    CLASSE_CHASSEUR_DE_MAGES: {
        presentation: "Il a appris à marcher dans les tempêtes de sorts sans y laisser sa peau. Le "
            + "Chasseur de mages traque ceux qui plient la magie : leurs sorts glissent sur lui ou se "
            + "retournent contre eux, et il brise leurs défenses arcaniques.",
        paliers: [
            { niveau: 1, titre: "Traqueur de sorciers",
              points: ["+10 % de résistance magique",
                       "+2 dégâts sur chacune de ses attaques contre les monstres Mage et Soutien"] },
            { niveau: 3, titre: "Peau d'airain",
              points: ["+10 % de résistance magique",
                       "+1 compétence"] },
            { niveau: 5, titre: "Technique : Bouclier anti-magie",
              points: ["Initiative 200 · aucune fatigue · une fois par combat",
                       "Tant qu'il est maintenu (2 manches), tout coup magique qui le frappe repart en entier sur son lanceur",
                       "Réserve : 20 d'énergie bloqués (pas dépensés) tant qu'il dure ; il se relâche en préparation"] },
            { niveau: 9, titre: "Technique : Briseur d'arcane",
              points: ["Initiative 100 · aucune fatigue · une fois par combat",
                       "Un ennemi à 5 cases, en vue, prend 1,5 fois sa résistance magique en dégâts bruts"] }
        ]
    }
};

window.rendreDescriptifClasse = function(idClasse) {
    const d = window.DESCRIPTIFS_CLASSES[idClasse];
    if (!d) return "";
    const paliers = (d.paliers || []).map(p => `
        <li class="palier-classe">
            <span class="palier-classe-niveau">Niv. ${p.niveau}</span>
            <div class="palier-classe-corps">
                <strong class="palier-classe-titre">${echapper(p.titre)}</strong>
                <ul class="palier-classe-points">${(p.points || []).map(t => `<li>${echapper(t)}</li>`).join("")}</ul>
            </div>
        </li>`).join("");
    return `<p class="descriptif-classe-presentation">${echapper(d.presentation)}</p>
            <ul class="paliers-classe">${paliers}</ul>`;
};

// Cloudinary : « q_auto,f_auto » juste après « /upload/ » — qualité et format
// choisis selon l'appareil (webp/avif), des images bien plus légères. Un lien
// venu de la base sans ce réglage le reçoit ici ; un lien qui l'a déjà (ou qui
// porte d'autres transformations) ne bouge pas.
window.optimiserImageClasse = (url) => {
    const u = String(url || "");
    if (!/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(u)) return u;
    return u.replace(/\/image\/upload\/(?!q_auto|f_auto)(v\d+\/)/, "/image/upload/q_auto,f_auto/$1");
};

// Document de la base → classe du jeu. Un champ absent retombe sur la liste
// écrite ici : une classe à moitié remplie en base s'affiche quand même.
// UNE CLASSE RENOMMÉE OU RETIRÉE (demande de Nico) : la base garde ses
// documents tels qu'ils sont ; le jeu, lui, montre le Sorcier à la place du
// Nécromancien (mêmes images), et ne propose plus l'Ensorceleur.
window.CLASSES_DOC_RENOMMEES = { CLASSE_NECROMANCIEN: { id: "CLASSE_SORCIER", nom: "Sorcier" },
                                 CLASSE_HOPLITE: { id: "CLASSE_PROTECTEUR", nom: "Protecteur" },
                                 CLASSE_BERZERKER: { id: "CLASSE_BERSERKER", nom: "Berserker" } };
window.CLASSES_RETIREES = ["CLASSE_ENSORCELEUR", "CLASSE_MAGE_DU_CHAOS", "CLASSE_ELEMENTARISTE"];   // (v343) les deux classes en attente

// LES FONDS REMPLACÉS (v339, Nico : « remplace l'image de la classe Protecteur ») :
// la base qui garde encore l'ancienne image prend celle d'ici. Un fond changé depuis
// (une autre image en base) reste le sien.
// (v397) Les anciens fonds de l'Inquisiteur et du Berserker (leur carte de tarot reste la même).
window.ANCIENS_FONDS_CLASSES = ["Hoplite_fond_jzi0f3", "inquisiteur_mtcrjp", "beserker_h9l0fy"];
const fondPerime = (url) => !!url && window.ANCIENS_FONDS_CLASSES.some(a => String(url).includes(a));
window.classeDepuisDocument = function(idBase, d) {
    const renommee = window.CLASSES_DOC_RENOMMEES[idBase];
    const id = renommee ? renommee.id : idBase;
    const connue = window.CLASSES_PAR_DEFAUT.find(c => c.id === id) || {};
    const fondBase = d && d.Image_Fond && !(fondPerime(d.Image_Fond) && connue.imageFond) ? d.Image_Fond : "";
    return {
        id,
        ordre: Number(d && d.Ordre) || connue.ordre || 99,
        nom: renommee ? renommee.nom : ((d && d.Nom) || connue.nom || id),
        imageTarot: window.optimiserImageClasse((d && d.Image_Tarot) || connue.imageTarot || ""),
        imageFond: window.optimiserImageClasse(fondBase || connue.imageFond || "")
    };
};
window.documentDepuisClasse = (c) => ({ Nom: c.nom, Image_Tarot: c.imageTarot, Image_Fond: c.imageFond, Ordre: c.ordre });

// Les classes du jeu : la base si elle en a, sinon la liste d'ici.
window.CLASSES_CACHE = null;
window.chargerClasses = async function() {
    if (window.CLASSES_CACHE) return window.CLASSES_CACHE;
    let classes = [];
    try {
        const snap = await getDocs(collection(db, COLLECTION_CLASSES));
        snap.forEach(d => {
            if (window.CLASSES_RETIREES.includes(d.id)) return;
            classes.push(window.classeDepuisDocument(d.id, d.data()));
        });
    } catch (e) {
        console.error("Lecture des classes (on garde la liste du jeu) :", e);
    }
    if (classes.length === 0) classes = window.CLASSES_PAR_DEFAUT.map(c => ({ ...c }));
    // (v343) Une classe de la liste du jeu que la base n'a pas encore (les nouvelles) s'y ajoute.
    else window.CLASSES_PAR_DEFAUT.forEach(c => { if (!classes.some(x => x.id === c.id)) classes.push({ ...c }); });
    // Une seule carte par classe : le Nécromancien relu en Sorcier ne double
    // pas un vrai document Sorcier qui aurait été installé depuis.
    const vus = new Set();
    classes = classes.filter(c => !vus.has(c.id) && vus.add(c.id));
    classes.sort((a, b) => a.ordre - b.ordre);
    window.CLASSES_CACHE = classes;
    return classes;
};

// =========================================================================
//  L'ÉCRAN
// =========================================================================
window.CLASSE_SELECTIONNEE_TEMP = null;
let classeOuverte = null;

const echapper = (t) => String(t || "").replace(/[&<>"']/g, ch =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

window.ouvrirChoixClasse = async function() {
    const ecran = document.getElementById("ecran-choix-classe");
    if (!ecran) return;
    ecran.style.display = "block";
    if (typeof window.cacherClasseInterdite === "function") window.cacherClasseInterdite();
    window.afficherGrilleClasses();
    const classes = await window.chargerClasses();
    window.rendreGrilleClasses(classes);
};

window.fermerChoixClasse = function() {
    const ecran = document.getElementById("ecran-choix-classe");
    if (ecran) ecran.style.display = "none";
};

// Une classe que le peuple choisi juste avant ne peut pas prendre (le Vampire
// pour un Vargen, CLASSES_INTERDITES dans app.js).
const raceEnCours = () => window.RACE_SELECTIONNEE_TEMP || "";
window.classeInterditeIci = (c) => !!c && typeof window.classeInterditeA === "function"
    && window.classeInterditeA(raceEnCours(), c.nom);

// Le nom à afficher : au féminin si l'héroïne en création est une femme
// (validerRaceEtGenre, creation_personnage.js). Le nom retenu pour la fiche,
// lui, reste celui de la classe (validerClasse).
const nomAffiche = (c) => (typeof window.nomClasseGenre === "function")
    ? window.nomClasseGenre(c.nom, window.GENRE_SELECTIONNE_TEMP) : c.nom;

// LES CLASSES QUI ARRIVENT BIENTÔT : visibles dans la grille, l'image voilée et
// « Arrive bientôt » par-dessus ; elles ne s'ouvrent pas encore.
// (v343) Les cinq nouvelles, sans règles encore : visibles, pas encore choisissables.
// (v358) L'Inquisiteur a ses règles : il se choisit.
// (v359) Le Prêtre de la lumière aussi ; (v360) le Berserker aussi.
// (v362) Le Maudit aussi.
// (v368) Plus aucune classe en attente : le Chaman est jouable.
window.CLASSES_BIENTOT = [];
window.classeBientot = (c) => !!c && window.CLASSES_BIENTOT.includes(c.id);

window.rendreGrilleClasses = function(classes) {
    const grille = document.getElementById("grille-classes");
    if (!grille) return;
    grille.innerHTML = (classes || []).map(c => {
        const interdite = window.classeInterditeIci(c);
        const bientot = window.classeBientot(c);
        return `
        <button type="button" class="carte-classe${interdite ? " carte-classe-interdite" : ""}${bientot ? " carte-classe-bientot" : ""}" data-classe="${echapper(c.id)}"${interdite ? ` data-interdite="true"` : ""}${bientot ? ` data-bientot="true"` : ""}
                onclick="jouerSonClic(); window.ouvrirFicheClasse('${echapper(c.id)}')" title="${echapper(nomAffiche(c))}${interdite ? ` — interdite aux ${echapper(raceEnCours())}s` : ""}">
            <img class="carte-classe-image" src="${echapper(c.imageTarot)}" alt="${echapper(nomAffiche(c))}" loading="lazy">
            ${bientot ? `<span class="carte-classe-bientot-texte">Arrive bientôt</span>` : ""}
            <span class="carte-classe-nom">${echapper(nomAffiche(c))}</span>
        </button>`;
    }).join("");
};

window.cacherClasseInterdite = function() {
    const msg = document.getElementById("message-classe-interdite");
    if (msg) msg.style.display = "none";
};

// Le message d'une classe interdite, en bas de l'écran, quelques secondes.
window.direClasseInterdite = function(c) {
    const ecran = document.getElementById("ecran-choix-classe") || document.body;
    let msg = document.getElementById("message-classe-interdite");
    if (!msg) {
        msg = document.createElement("div");
        msg.id = "message-classe-interdite";
        ecran.appendChild(msg);
    }
    msg.textContent = window.classeBientot(c) ? `${nomAffiche(c)} : arrive bientôt`
        : `Les ${raceEnCours()}s ne peuvent pas être ${nomAffiche(c)}`;
    msg.style.display = "block";
    clearTimeout(window.__minuteurClasseInterdite);
    window.__minuteurClasseInterdite = setTimeout(() => { msg.style.display = "none"; }, 3500);
};

window.afficherGrilleClasses = function() {
    classeOuverte = null;
    const grille = document.getElementById("vue-grille-classes");
    const fiche = document.getElementById("vue-fiche-classe");
    if (grille) grille.style.display = "flex";
    if (fiche) fiche.style.display = "none";
};

window.ouvrirFicheClasse = function(id) {
    const c = (window.CLASSES_CACHE || window.CLASSES_PAR_DEFAUT).find(x => x.id === id);
    if (!c) return;
    if (window.classeInterditeIci(c) || window.classeBientot(c)) { window.direClasseInterdite(c); return; }
    window.cacherClasseInterdite();
    classeOuverte = c;
    const fond = document.getElementById("fond-fiche-classe");
    const titre = document.getElementById("titre-fiche-classe");
    if (fond) { fond.src = c.imageFond || c.imageTarot || ""; fond.alt = nomAffiche(c); }
    if (titre) titre.innerText = nomAffiche(c);
    const descriptif = document.getElementById("descriptif-fiche-classe");
    const html = window.rendreDescriptifClasse(c.id);
    if (descriptif) {
        descriptif.innerHTML = html;
        descriptif.style.display = html ? "block" : "none";
        descriptif.scrollTop = 0;
    }
    const vue = document.getElementById("vue-fiche-classe");
    vue.classList.toggle("avec-descriptif", !!html);
    document.getElementById("vue-grille-classes").style.display = "none";
    vue.style.display = "block";
};

// La flèche coudée : de la fiche à la grille, de la grille aux races.
window.retourChoixClasse = function() {
    if (classeOuverte) { window.afficherGrilleClasses(); return; }
    window.fermerChoixClasse();
    const races = document.getElementById("ecran-selection-race");
    if (races) races.style.display = "block";
};

window.validerClasse = function() {
    if (!classeOuverte) return;
    if (window.classeInterditeIci(classeOuverte)) { window.direClasseInterdite(classeOuverte); return; }
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    window.CLASSE_SELECTIONNEE_TEMP = classeOuverte.nom;
    const champ = document.getElementById("champ-classe");
    if (champ) champ.value = classeOuverte.nom;
    const avecCompagnon = window.classeAvecCompagnon(classeOuverte.nom);
    if (!avecCompagnon) window.COMPAGNON_TEMP = null;
    window.fermerChoixClasse();
    classeOuverte = null;
    // LE PISTEUR décrit d'abord son compagnon, dans une fenêtre à part.
    if (avecCompagnon) { window.ouvrirFenetreCompagnon(); return; }
    if (typeof window.ouvrirEtapeIdentite === "function") window.ouvrirEtapeIdentite();
};

// =========================================================================
//  LE COMPAGNON DU PISTEUR
// =========================================================================
//  Juste après le choix de la classe, une fenêtre demande son nom et à quoi il
//  ressemble (pas plus grand qu'un cheval). C'est gardé en mémoire
//  (COMPAGNON_TEMP) jusqu'à la création du héros, qui dessine aussi le
//  compagnon : son image, puis son pion (app.js).
window.COMPAGNON_TEMP = null;
window.classeAvecCompagnon = (nomClasse) => {
    const paliers = typeof window.paliersDeClasse === "function" ? window.paliersDeClasse(nomClasse) : [];
    return paliers.some(p => p.compagnon);
};
window.ouvrirFenetreCompagnon = function() {
    let fenetre = document.getElementById("fenetre-compagnon");
    if (!fenetre) {
        fenetre = document.createElement("div");
        fenetre.id = "fenetre-compagnon";
        fenetre.className = "fenetre-compagnon";
        document.body.appendChild(fenetre);
    }
    const deja = window.COMPAGNON_TEMP || {};
    fenetre.innerHTML = `
        <div class="fenetre-compagnon-boite">
            <div class="fenetre-compagnon-titre">🐾 Votre compagnon</div>
            <p class="fenetre-compagnon-texte">Le Pisteur ne chasse jamais seul. Une bête combat à ses côtés :
                donnez-lui un nom, et dites à quoi elle ressemble. <em>Taille maximale : celle d'un cheval.</em></p>
            <label class="fenetre-compagnon-champ">Son nom
                <input type="text" id="champ-compagnon-nom" maxlength="40" placeholder="Croc-Gris" value="${echapper(deja.nom)}">
            </label>
            <label class="fenetre-compagnon-champ">À quoi ressemble-t-il ?
                <textarea id="champ-compagnon-description" maxlength="600" rows="5"
                    placeholder="Un grand loup au pelage gris cendré, une oreille déchirée, des yeux ambrés...">${echapper(deja.description)}</textarea>
            </label>
            <label class="fenetre-compagnon-champ">Son caractère
                <input type="text" id="champ-compagnon-caractere" maxlength="120" placeholder="Agressif, joueur, craintif, protecteur..." value="${echapper(deja.caractere)}">
            </label>
            <div class="fenetre-compagnon-erreur" id="erreur-compagnon"></div>
            <div class="fenetre-compagnon-boutons">
                <button type="button" class="fenetre-compagnon-retour" onclick="window.retourFenetreCompagnon()">Retour</button>
                <button type="button" class="fenetre-compagnon-valider" onclick="window.validerCompagnon()">Valider</button>
            </div>
        </div>`;
    fenetre.style.display = "flex";
};
window.fermerFenetreCompagnon = function() {
    const fenetre = document.getElementById("fenetre-compagnon");
    if (fenetre) fenetre.style.display = "none";
};
window.retourFenetreCompagnon = function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    window.fermerFenetreCompagnon();
    window.ouvrirChoixClasse();
};
window.validerCompagnon = function() {
    const nom = ((document.getElementById("champ-compagnon-nom") || {}).value || "").trim();
    const description = ((document.getElementById("champ-compagnon-description") || {}).value || "").trim();
    const caractere = ((document.getElementById("champ-compagnon-caractere") || {}).value || "").trim();
    const erreur = document.getElementById("erreur-compagnon");
    if (!nom || !description) {
        if (erreur) erreur.textContent = !nom ? "Donnez-lui un nom." : "Décrivez-le en quelques mots.";
        return;
    }
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    window.COMPAGNON_TEMP = { nom, description, caractere };
    window.fermerFenetreCompagnon();
    if (typeof window.ouvrirEtapeIdentite === "function") window.ouvrirEtapeIdentite();
};
// Le compagnon à joindre au héros qu'on crée : seulement pour une classe qui
// en a un (une classe changée en route l'oublie).
window.compagnonPourCreation = function(nomClasse) {
    const c = window.COMPAGNON_TEMP;
    if (!c || !window.classeAvecCompagnon(nomClasse)) return null;
    return { nom: c.nom, description: c.description, caractere: c.caractere || "", image: "", token: "" };
};
