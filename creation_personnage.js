// =========================================================================
//  IVALIS - MODULE DE CRÉATION DE HÉROS (WIZARD ÉTAPE 0 & 1)
// =========================================================================

import { db } from "./firebase-config.js?v=2";
import { doc, getDoc, getDocs, collection, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

// LES PEUPLES (v319 : une table, lue par l'écran des races et par le livre —
// grimoire_creation.js). L'ordre est celui des onglets.
window.DONNEES_RACES = [
    { nom: "Humain", image: globalThis.IMAGES.url("img:Les_humains_h0ubwh.png"),
      description: "Peuple le plus répandu d'Elyria, les Humains vivent sur presque tout le continent. Héritiers de l'ancienne humanité, ils sont aujourd'hui présents dans toutes les cultures et tous les milieux.",
      gameplay: "Adaptables et endurants, les Humains disposent d'une réserve de fatigue supérieure à celle des autres peuples, et d'une compétence supplémentaire dès la création.<div class='atout-race'><span style='color: #c2a878; font-weight: bold;'>Atout :</span> Fatigue de base : 110 • +1 compétence</div>" },
    { nom: "Ondari", image: globalThis.IMAGES.url("img:Ondaris_i6uxhm.png"),
      description: "Peuple aquatique vivant principalement sur les mers, les îles et les côtes, les Ondaris sont d'excellents navigateurs et marchands. Leur intelligence et leur charisme compensent une force physique moindre, faisant d'eux de redoutables adversaires en mer.",
      gameplay: "Affinité avec les forces magiques et aquatiques, les Ondaris peuvent lancer leurs sorts à plus grande distance et craignent peu les brûlures.<div class='atout-race'><span style='color: #c2a878; font-weight: bold;'>Atout :</span> +1 portée des sorts magiques • Résiste à la brûlure (−25 % de chance d'être Brûlé, −15 % des sorts de feu)</div>" },
    { nom: "Vargen", image: globalThis.IMAGES.url("img:Vargens_npjuoa.png"),
      description: "Peuple bestial puissant vivant en clans, les Vargens sont réputés pour leur force, leur endurance et leur instinct de survie. Méfiants envers les autres peuples, ils privilégient les solutions simples et la force brute plutôt que les raisonnements complexes.",
      gameplay: "Prédateurs rapides et instinctifs, les Vargens se déplacent avec une grande efficacité et savent éviter les attaques lorsqu'ils quittent le combat.<div class='atout-race'><span style='color: #c2a878; font-weight: bold;'>Atout :</span> Coût de déplacement réduit de 50 % • 50 % de chances d'éviter les attaques d'opportunité</div>" },
    { nom: "Ankylar", image: globalThis.IMAGES.url("img:Ankylars_tbaq8b.png"),
      description: "Robustes humanoïdes reptiliens, les Ankylars sont des guerriers endurants et des maîtres de la forge. Peuple dominant de Volcanisse, ils valorisent l'honneur, la discipline et le combat martial, tout en rejetant profondément la magie.",
      gameplay: "Robustes et résistants, les Ankylars encaissent particulièrement bien les dégâts physiques grâce à leur constitution naturelle, et leur carapace laisse peu de prise à ce qui cherche à leur faire perdre leur tour.<div class='atout-race'><span style='color: #c2a878; font-weight: bold;'>Atout :</span> +12 % de résistance physique • Résiste à l'Étourdissement (−25 % de chance d'être Étourdi)</div>" },
    { nom: "Ophior", image: globalThis.IMAGES.url("img:ophiors_zdmtjn.png"),
      description: "Êtres humanoïdes vivant en symbiose avec les champignons et la nature, les Ophiors ont une apparence aussi fascinante qu'inquiétante. Pacifiques par nature et profondément liés aux forêts, ils évitent les conflits mais savent se défendre lorsque cela devient nécessaire.",
      gameplay: "Profondément liés à la nature, les Ophiors possèdent une résistance naturelle aux énergies magiques, et leur symbiose avec les champignons referme lentement leurs blessures au fil du combat.<div class='atout-race'><span style='color: #c2a878; font-weight: bold;'>Atout :</span> +12 % de résistance magique • +3 PV soignés à chaque fin de manche</div>" },
    { nom: "Gob", image: globalThis.IMAGES.url("img:Gobs_wayc5p.png"),
      description: "Petits, agiles et particulièrement ingénieux, les Gobs sont des êtres curieux qui excelent dans le bricolage, l'invention et les tâches demandant de la précision. Souvent méprisés et réduits en esclavage par les autres peuples, ils survivent grâce à leur intelligence et leur débrouillardise.",
      gameplay: "Agiles et débrouillards, les Gobs sont difficiles à toucher et disposent d'une compétence supplémentaire dès la création.<div class='atout-race'><span style='color: #c2a878; font-weight: bold;'>Atout :</span> +5 % d'esquive • +1 compétence</div>" },
    { nom: "Ethéré", image: globalThis.IMAGES.url("img:%C3%89th%C3%A9r%C3%A9s_jflyo0.png"),
      description: "Peuple nomade du désert d'Etheria, les Éthérés sont des êtres mystérieux privés de la vue, mais dotés de sens extrêmement développés. Silencieux, précis et remarquablement habiles, ils se déplacent à travers le désert en clans, loin des autres civilisations.",
      gameplay: "Résistants et mystérieux, les Éthérés récupèrent davantage de santé grâce aux soins et leur organisme les protège naturellement du poison.<div class='atout-race'><span style='color: #c2a878; font-weight: bold;'>Atout :</span> +25 % aux soins reçus • Résiste au poison (−25 % de chance d'être Empoisonné)</div>" }
];

window.RACE_SELECTIONNEE_TEMP = "Humain"; // Par défaut

// --- ÉTAPE 0 : LE NOUVEL ÉCRAN DE SÉLECTION DE LA RACE ---
window.ouvrirCreationHero = function() {
    window.COMPAGNON_TEMP = null;   // un compagnon décrit pour un héros d'avant ne suit pas
    window.VOIX_TEMP = null;        // (v655) sa voix non plus
    // On ouvre le grand écran en forçant l'affichage sur les Humains au démarrage
    window.changerRaceSelection('Humain');
    document.getElementById("ecran-selection-race").style.display = "block";
};

window.fermerSelectionRace = function() {
    document.getElementById("ecran-selection-race").style.display = "none";
};

window.changerRaceSelection = function(race) {
    window.RACE_SELECTIONNEE_TEMP = race;
    // Une classe déjà choisie que ce peuple ne peut pas prendre (le Vampire
    // pour un Vargen) est oubliée : il faudra en choisir une autre.
    const champClasse = document.getElementById("champ-classe");
    if (champClasse && typeof window.classeInterditeA === "function" && window.classeInterditeA(race, champClasse.value)) {
        champClasse.value = "";
        window.CLASSE_SELECTIONNEE_TEMP = null;
    }

    // 1. Mise à jour visuelle des onglets
    const boutons = document.querySelectorAll("#onglets-races .onglet-race");
    boutons.forEach(btn => {
        if (btn.innerText.toLowerCase().includes(race.toLowerCase())) {
            btn.classList.add("actif");
        } else {
            btn.classList.remove("actif");
        }
    });

    // 2. Ciblage des éléments à modifier
    // Le grand titre de l'écran est désormais fixe (« Choix de Race ») : c'est
    // le petit titre posé au-dessus du descriptif qui prend le nom de la race.
    const nomRace = document.getElementById("nom-race-selection");
    const description = document.getElementById("description-race-selection");
    const gameplay = document.getElementById("gameplay-race-selection");
    const bgImage = document.getElementById("bg-selection-race");
    
    let texteDesc = "";
    let texteGameplay = "";

    // 3. Mise à jour des images, du lore et du gameplay (window.DONNEES_RACES)
    const fiche = window.DONNEES_RACES.find(r => r.nom === race);
    bgImage.src = fiche ? globalThis.IMAGES.url(fiche.image) : "";
    texteDesc = fiche ? fiche.description : "";
    texteGameplay = fiche ? fiche.gameplay : "";

    bgImage.style.backgroundColor = (bgImage.src === "") ? "#0a0a0a" : "transparent";
    
    // 4. Application des textes
    if (nomRace) nomRace.innerText = "Les " + race + "s";
    if (description) description.innerText = texteDesc;
    if (gameplay) gameplay.innerHTML = texteGameplay; 
};

window.GENRE_SELECTIONNE_TEMP = null;

// Le genre choisi clôt l'écran des races : place au CHOIX DE CLASSE
// (classes.js), qui rendra la main à ouvrirEtapeIdentite une fois validé.
window.validerRaceEtGenre = function(genre) {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    window.GENRE_SELECTIONNE_TEMP = genre;
    window.fermerSelectionRace();
    if (typeof window.ouvrirChoixClasse === "function") {
        window.ouvrirChoixClasse();
    } else {
        // classes.js absent (page servie depuis un cache ancien) : on ne
        // bloque pas la création pour autant.
        window.ouvrirEtapeIdentite();
    }
};

// L'étape d'identité (apparence, nom, équipement), après race, genre et classe.
// (v510) LES SIX JAUGES DE LA PSYCHOLOGIE (les mêmes que celles des PNJ, social_pur.js : TRAITS), de 0 à 100.
window.lireJaugesPsy = function() {
    const traits = {};
    document.querySelectorAll('#modale-creation-hero input[data-trait], .page-creation input[data-trait]').forEach(el => {
        const v = Number(el.value);
        traits[el.dataset.trait] = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 50;
    });
    return traits;
};
window.remettreJaugesPsy = function() {
    document.querySelectorAll('input[data-trait]').forEach(el => {
        el.value = 50;
        if (el.nextElementSibling) el.nextElementSibling.textContent = "50";
    });
};

window.ouvrirEtapeIdentite = function() {
    const genre = window.GENRE_SELECTIONNE_TEMP;

    // 2. Nettoyage de la modale descriptive (Étape 1 classique)
    const modale = document.getElementById("modale-creation-hero");
    const inputs = modale.querySelectorAll(".input-perso");
    inputs.forEach(input => {
        if (input.tagName === "SELECT") input.selectedIndex = 0;
        else input.value = "";
    });
    window.remettreJaugesPsy();

    // --- AUTO-REMPLISSAGE DES CHAMPS SELECTIONNÉS ---
    document.getElementById("champ-race").value = window.RACE_SELECTIONNEE_TEMP;
    document.getElementById("champ-genre").value = genre;
    const champClasse = document.getElementById("champ-classe");
    if (champClasse) champClasse.value = window.CLASSE_SELECTIONNEE_TEMP || "";

    // --- NOUVEAU : PRÉPARATION DU TERRAIN (ON CACHE LES CHAMPS INUTILES) ---
    window.adapterFormulaireRace(window.RACE_SELECTIONNEE_TEMP);

    // 3. Ouverture de la modale classique d'identité
    document.getElementById("overlay-jeu-modale").style.display = "block";
    modale.style.display = "block";
};

window.adapterFormulaireRace = function(race) {
    // 1. Liste de TOUS les champs dynamiques (on cache tout par défaut)
    // L'équipement de départ (type d'arme, tenue) n'est PAS dans cette liste :
    // il vaut pour toutes les races et ne se masque jamais.
    const tousLesChamps = [
        "groupe-cheveux", "groupe-yeux", "groupe-pilosite", "groupe-peau",
        "groupe-ecailles", "groupe-aretes", "groupe-pelage",
        "groupe-champignons", "groupe-ecorce", "groupe-peau-gob", "groupe-oreilles",
        "groupe-masque", "groupe-colonne", "groupe-expression" // <-- Ajout ici
    ];

    tousLesChamps.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = "none";
    });

    // 2. Champs communs à (presque) tout le monde
    document.getElementById("groupe-yeux").style.display = "flex";
    document.getElementById("groupe-expression").style.display = "flex"; // <-- Ajout ici

    // 3. Activation chirurgicale selon la race
    if (race === "Humain") {
        document.getElementById("groupe-cheveux").style.display = "flex";
        document.getElementById("groupe-pilosite").style.display = "flex";
        document.getElementById("groupe-peau").style.display = "flex";
    
    } else if (race === "Ondari") {
        document.getElementById("groupe-ecailles").style.display = "flex";
        document.getElementById("groupe-aretes").style.display = "flex";
    
    } else if (race === "Vargen") {
        document.getElementById("groupe-pelage").style.display = "flex";
    
    } else if (race === "Ankylar") {
        document.getElementById("groupe-yeux").style.display = "none"; 
    
    } else if (race === "Ophior") {
        document.getElementById("groupe-champignons").style.display = "flex";
        document.getElementById("groupe-ecorce").style.display = "flex";
    
    } else if (race === "Gob") {
        document.getElementById("groupe-cheveux").style.display = "flex"; 
        document.getElementById("groupe-peau-gob").style.display = "flex";
        document.getElementById("groupe-oreilles").style.display = "flex";
    
    } else if (race === "Ethéré") {
        document.getElementById("groupe-masque").style.display = "flex";
        document.getElementById("groupe-colonne").style.display = "flex";
        document.getElementById("groupe-yeux").style.display = "none"; // <-- Ajout ici
        document.getElementById("groupe-expression").style.display = "none"; // <-- Ajout ici
    }
};

// =========================================================================
//  BARRE DE PROGRESSION + PHRASES HUMORISTIQUES DE L'ÉCRAN DE CRÉATION
// =========================================================================
//  Aucune étape ne renvoie de pourcentage réel (portrait, équipement... tout
//  passe par des appels IA à durée imprévisible) : la barre progresse donc en
//  ralentissant sans jamais atteindre 100% toute seule, comme n'importe quelle
//  barre de chargement honnête qui n'a rien de précis à annoncer, et ne saute
//  à 100% qu'une fois la fiche réellement prête. Les phrases n'ont d'autre
//  but que de faire sourire pendant l'attente : aucune ne décrit une étape
//  réelle de la création.
const PHRASES_ATTENTE_CREATION = [
    "Le Maître du Jeu vérifie discrètement s'il a le droit de faire ça...",
    "Un joueur fouille encore le meuble vide. On ne sait jamais.",
    "Quelqu'un cherche son dé fétiche, tombé sous la table.",
    "Le barde retente sa Persuasion sur le dragon. Une troisième fois.",
    "Négociation en cours : qui va chercher les chips ?",
    "Un 1 naturel vient de changer le cours de l'histoire.",
    "Le PNJ générique reçoit un nom qu'on oubliera dans cinq minutes.",
    "Quelqu'un relit sa fiche de personnage pour la douzième fois.",
    "Le Maître du Jeu improvise. Ça va sûrement bien se passer.",
    "Un joueur demande un jet d'Histoire pour la réponse évidente.",
    "La quête principale attendra : il y a un chat à caresser ici.",
    "Quelqu'un se souvient enfin qu'il avait un sort pour ça depuis le début.",
    "Le groupe débat depuis dix minutes du nom de sa taverne préférée.",
    "Un dé a roulé sous le canapé. La partie est officiellement en pause.",
    "Le rôdeur explique une fois de plus pourquoi il n'a pas de background.",
    "On tire les caractéristiques... et on négocie déjà pour les relancer."
];

let intervalleProgressionCreation = null;
let delaiRotationPhraseCreation = null;

window.demarrerBarreProgressionCreation = function() {
    const barre = document.getElementById("barre-progression-creation");
    const remplissage = document.getElementById("barre-progression-creation-remplissage");
    const phrase = document.getElementById("phrase-humoristique-creation");
    if (!barre || !remplissage || !phrase) return;

    barre.style.display = "block";
    phrase.style.display = "block";
    remplissage.style.width = "0%";

    let pct = 0;
    clearInterval(intervalleProgressionCreation);
    intervalleProgressionCreation = setInterval(() => {
        pct += (90 - pct) * 0.08;
        remplissage.style.width = Math.min(pct, 90) + "%";
    }, 400);

    // LE TEMPS DE LECTURE SUIT LA LONGUEUR DE LA PHRASE. À un rythme fixe
    // (3200 ms pour toutes), les phrases longues n'étaient pas lisibles —
    // reprises par le fondu avant la fin de la lecture, elles donnaient
    // l'impression d'être tronquées — et les courtes traînaient sans raison.
    // ~90 ms par caractère, avec un plancher à 4 s pour ne jamais expédier
    // même la plus brève : chaque phrase programme elle-même la suivante au
    // lieu d'un intervalle fixe qui les ignore toutes.
    const DUREE_PAR_CARACTERE_MS = 90;
    const DUREE_MINIMALE_MS = 4000;

    let dernierIndex = -1;
    const tirerPhrase = () => {
        let i;
        do { i = Math.floor(Math.random() * PHRASES_ATTENTE_CREATION.length); }
        while (i === dernierIndex && PHRASES_ATTENTE_CREATION.length > 1);
        dernierIndex = i;
        const texte = PHRASES_ATTENTE_CREATION[i];
        phrase.style.opacity = "0";
        setTimeout(() => {
            phrase.innerText = texte;
            phrase.style.opacity = "1";
        }, 400);
        clearTimeout(delaiRotationPhraseCreation);
        delaiRotationPhraseCreation = setTimeout(tirerPhrase,
            Math.max(DUREE_MINIMALE_MS, texte.length * DUREE_PAR_CARACTERE_MS));
    };
    tirerPhrase();
};

window.arreterBarreProgressionCreation = function() {
    clearInterval(intervalleProgressionCreation);
    clearTimeout(delaiRotationPhraseCreation);
    intervalleProgressionCreation = null;
    delaiRotationPhraseCreation = null;

    const barre = document.getElementById("barre-progression-creation");
    const remplissage = document.getElementById("barre-progression-creation-remplissage");
    const phrase = document.getElementById("phrase-humoristique-creation");
    if (remplissage) remplissage.style.width = "100%";

    setTimeout(() => {
        if (barre) barre.style.display = "none";
        if (phrase) phrase.style.display = "none";
        if (remplissage) remplissage.style.width = "0%";
    }, 500);
};

// =========================================================================
// ÉTAPE 1 : LE FORMULAIRE CLASSIQUE
// =========================================================================

window.fermerCreationHero = function() {
    document.getElementById("modale-creation-hero").style.display = "none";
    document.getElementById("overlay-jeu-modale").style.display = "none";
};

// (v672) Nico : « que le nom mette toujours une majuscule, et que le reste du nom soit en minuscules » : écrit ainsi dès
// qu'on quitte le champ, et à la validation.
const nomDeHeros = (t) => {
    const nom = String(t).replace(/\s+/g, " ").trim().toLocaleLowerCase("fr");
    return nom.charAt(0).toLocaleUpperCase("fr") + nom.slice(1);
};
document.getElementById("champ-nom")?.addEventListener("change", (e) => { e.target.value = nomDeHeros(e.target.value); });

window.validerEtapeDescriptif = async function() {
    // (v512) Nico : « j'ai créé un personnage, il me l'a créé deux fois » : un second toucher (ou le « click » qui suit
    // le doigt) relançait la création pendant que la première tournait. Une seule création à la fois.
    if (window.__CREATION_HEROS_EN_COURS) return;
    window.__CREATION_HEROS_EN_COURS = true;
    try { return await validerEtapeDescriptifUne(); } finally { window.__CREATION_HEROS_EN_COURS = false; }
};
async function validerEtapeDescriptifUne() {
    // 🔻 SÉCURITÉ : VÉRIFICATION DES CLÉS API (OpenAI et Cloudinary pour l'image) 🔻
    const cles = {
        openai: localStorage.getItem("ivalis_OPENAI_API_KEY")
    };
    // (v566) Le dépôt du portrait : le service des images (images_service.js), serveur d'images ou clés du navigateur.
    if (!cles.openai || !globalThis.IMAGES.pret()) {
        if (typeof window.afficherAlerteCles === "function") {
            window.afficherAlerteCles("L'incantation du portrait d'un Héros nécessite les clés API (OpenAI et Cloudinary) dans les paramètres.");
        } else {
            alert("Clés API manquantes pour créer le personnage.");
        }
        return; // On bloque avant même de fermer la fenêtre de création !
    }

    const nom = nomDeHeros(document.getElementById("champ-nom").value);
    if (nom === "") { alert("Le héros doit posséder un nom."); return; }

    // =========================================================
    // NOUVEAU : ON FERME LA MODALE IMMÉDIATEMENT AVANT LE CHARGEMENT
    // =========================================================
    window.fermerCreationHero();

    const ecranLoad = document.getElementById("ecran-chargement-ia");
    const imgLoad = document.getElementById("image-chargement-ia");
    const titreLoad = document.getElementById("titre-chargement-ia");
    
    if (ecranLoad) {
        ecranLoad.style.zIndex = "15000"; 
        ecranLoad.style.display = "flex";
    }
    if (imgLoad) imgLoad.src = globalThis.IMAGES.url("img:ecran_chergement_personnage_nwimhq.png");
    if (titreLoad) titreLoad.innerText = "Création de personnage en cours ...";
    if (typeof window.demarrerBarreProgressionCreation === "function") window.demarrerBarreProgressionCreation();

    const donnees = {
        idPartie: window.ID_PARTIE_COURANTE,
        idJoueur: localStorage.getItem("ID_JOUEUR_COURANT"),
        idPersonnage: "", 
        statut: "Vivant",
        prenom: nom, 
        nom: "",
        age: document.getElementById("champ-age").value,
        race: document.getElementById("champ-race").value,
        genre: document.getElementById("champ-genre").value,
        classe: document.getElementById("champ-classe") ? document.getElementById("champ-classe").value : "",
        // Le compagnon du Pisteur, décrit juste après le choix de la classe.
        compagnon: typeof window.compagnonPourCreation === "function"
            ? window.compagnonPourCreation(document.getElementById("champ-classe") ? document.getElementById("champ-classe").value : "")
            : null,
        cheveux: document.getElementById("champ-cheveux") ? document.getElementById("champ-cheveux").value.trim() : "",
        yeux: document.getElementById("champ-yeux") ? document.getElementById("champ-yeux").value.trim() : "",
        pilosite: document.getElementById("champ-pilosite") ? document.getElementById("champ-pilosite").value.trim() : "",
        signes: document.getElementById("champ-signes").value.trim(),
        // (v417) son secret, s'il en a un (facultatif)
        secret: document.getElementById("champ-secret") ? document.getElementById("champ-secret").value.trim() : "",
        // (v510) sa psychologie et ses six jauges : l'IA saura le jouer quand il est en PNJ
        psychologie: document.getElementById("champ-psychologie") ? document.getElementById("champ-psychologie").value.trim() : "",
        traits: window.lireJaugesPsy(),
        // (v512) le premier totem du Chaman, choisi à la création
        totemsConnus: window.TOTEM_TEMP && (document.getElementById("champ-classe") || {}).value === "Chaman" ? [window.TOTEM_TEMP] : [],
        // (v655) sa voix, choisie à la création (grimoire_creation.js) ; null : la voix d'origine du joueur
        voix: window.VOIX_TEMP || null,
        expression: document.getElementById("champ-expression").value,
        corpulence: document.getElementById("champ-corpulence").value,
        peau: document.getElementById("champ-peau") ? document.getElementById("champ-peau").value : "",
        typeArme: document.getElementById("champ-type-arme") ? document.getElementById("champ-type-arme").value : "",
        typeArmure: document.getElementById("champ-tenue") ? document.getElementById("champ-tenue").value : "",
        couleur: "#2a1a0f",
        
        ecailles: document.getElementById("champ-ecailles") ? document.getElementById("champ-ecailles").value : "",
        aretes: document.getElementById("champ-aretes") ? document.getElementById("champ-aretes").value : "",
        pelage: document.getElementById("champ-pelage") ? document.getElementById("champ-pelage").value : "",
        champignons: document.getElementById("champ-champignons") ? document.getElementById("champ-champignons").value : "",
        ecorce: document.getElementById("champ-ecorce") ? document.getElementById("champ-ecorce").value : "",
        peauGob: document.getElementById("champ-peau-gob") ? document.getElementById("champ-peau-gob").value : "",
        oreilles: document.getElementById("champ-oreilles") ? document.getElementById("champ-oreilles").value : "",
        masque: document.getElementById("champ-masque") ? document.getElementById("champ-masque").value.trim() : "",
        colonne: document.getElementById("champ-colonne") ? document.getElementById("champ-colonne").value : ""
    };

    try {
        const resultatServeur = await window.sauvegarderFichePersonnage(donnees);

        document.getElementById("champ-id-personnage").value = resultatServeur.id;
        document.getElementById("champ-id-personnage").setAttribute("data-url", resultatServeur.url);
        document.getElementById("titre-nom-personnage").innerText = nom;

        if (typeof window.arreterBarreProgressionCreation === "function") window.arreterBarreProgressionCreation();
        if (ecranLoad) ecranLoad.style.display = "none";

        window.ouvrirModaleCreationCaracs(resultatServeur.id);
    } catch (e) {
        console.error("Erreur de création :", e);
        alert("Une interférence magique a bloqué la création.");
        if (typeof window.arreterBarreProgressionCreation === "function") window.arreterBarreProgressionCreation();
        if (ecranLoad) ecranLoad.style.display = "none";
    }
};

window.validerEtapeDescriptifRapide = async function() {
    // (v512) Nico : « j'ai créé un personnage, il me l'a créé deux fois » : un second toucher (ou le « click » qui suit
    // le doigt) relançait la création pendant que la première tournait. Une seule création à la fois.
    if (window.__CREATION_HEROS_EN_COURS) return;
    window.__CREATION_HEROS_EN_COURS = true;
    try { return await validerEtapeDescriptifRapideUne(); } finally { window.__CREATION_HEROS_EN_COURS = false; }
};
async function validerEtapeDescriptifRapideUne() {
    const nom = nomDeHeros(document.getElementById("champ-nom").value);
    if (nom === "") { alert("Le héros doit posséder un nom."); return; }

    // =========================================================
    // NOUVEAU : ON FERME LA MODALE IMMÉDIATEMENT
    // =========================================================
    window.fermerCreationHero();

    const donnees = {
        idPartie: window.ID_PARTIE_COURANTE,
        idJoueur: localStorage.getItem("ID_JOUEUR_COURANT"),
        idPersonnage: "",
        statut: "Vivant",
        prenom: nom,
        nom: "",
        age: document.getElementById("champ-age").value,
        race: document.getElementById("champ-race").value,
        genre: document.getElementById("champ-genre").value,
        classe: document.getElementById("champ-classe") ? document.getElementById("champ-classe").value : "",
        // Le compagnon du Pisteur, décrit juste après le choix de la classe.
        compagnon: typeof window.compagnonPourCreation === "function"
            ? window.compagnonPourCreation(document.getElementById("champ-classe") ? document.getElementById("champ-classe").value : "")
            : null,
        couleur: "#2a1a0f",
        
        // Même équipement de départ que la création complète : les deux listes
        // sont dans la modale, et à défaut on retombe sur un choix par défaut.
        typeArme: document.getElementById("champ-type-arme") ? document.getElementById("champ-type-arme").value : "Arme légère CAC",
        typeArmure: document.getElementById("champ-tenue") ? document.getElementById("champ-tenue").value : "Armure légère",

        cheveux: "", yeux: "", pilosite: "", signes: "", secret: "", expression: "", corpulence: "", peau: "", style: "", couleursDom: "",
        psychologie: document.getElementById("champ-psychologie") ? document.getElementById("champ-psychologie").value.trim() : "", traits: window.lireJaugesPsy(),   // (v510)
        totemsConnus: window.TOTEM_TEMP && (document.getElementById("champ-classe") || {}).value === "Chaman" ? [window.TOTEM_TEMP] : [],   // (v512)
        voix: window.VOIX_TEMP || null,   // (v655)
        ecailles: "", aretes: "", pelage: "", cornes: "", champignons: "", ecorce: "", peauGob: "", oreilles: "", masque: "", colonne: ""
    };

    try {
        const resultatServeur = await window.sauvegarderFichePersonnage(donnees, true);

        document.getElementById("champ-id-personnage").value = resultatServeur.id;
        document.getElementById("champ-id-personnage").setAttribute("data-url", "");
        document.getElementById("titre-nom-personnage").innerText = nom;
        
        window.ouvrirModaleCreationCaracs(resultatServeur.id);
    } catch (e) {
        console.error("Erreur de création DEV :", e);
        alert("Une interférence a bloqué la création rapide.");
    }
};

// LE BLASON DE L'APERÇU (Nico : « à la place du rond jaune avec l'initiale,
// pour exactement la même taille, l'image du token du joueur »). Le même rond,
// le même cadre doré : le pion du plateau dedans. Un héros sans pion — ou un
// pion qui ne se charge pas — garde son initiale.
window.remplirBlasonApercu = function(el, urlToken, initiale) {
    const remettreInitiale = () => {
        el.classList.remove("avec-token");
        el.textContent = initiale;
    };
    if (!urlToken) { remettreInitiale(); return; }
    const source = globalThis.IMAGES.url(urlToken);
    const deja = el.querySelector("img.apercu-blason-token");
    if (deja && deja.getAttribute("src") === source) { deja.alt = initiale; return; }
    const img = document.createElement("img");
    img.className = "apercu-blason-token";
    img.alt = initiale;
    img.draggable = false;
    img.onerror = () => { if (img.parentNode === el) remettreInitiale(); };
    img.src = source;
    el.textContent = "";
    el.appendChild(img);
    el.classList.add("avec-token");
};

window.afficherStatsCombat = function(donnees) {
    const prenom = donnees.prenom || donnees.Prenom_Personnage || "";
    const nom = donnees.nom || donnees.Nom_Personnage || "";

    const nomElement = document.getElementById("stats-nom-perso");
    if (nomElement) {
        nomElement.innerText = (prenom + " " + nom).trim();
    }

    // La race et la classe du héros, en tête des statistiques. Un héros créé
    // avant les classes n'en a pas : un tiret plutôt qu'une case vide.
    const race = donnees.race || donnees.Race || "";
    const classe = donnees.classe || donnees.Classe || "";
    const elRace = document.getElementById("stat-race");
    if (elRace) elRace.innerText = race || "—";
    const elClasse = document.getElementById("stat-classe");
    // Au féminin pour une héroïne (Sorcière, Pisteuse…) ; la fiche garde le nom de la classe.
    const classeAffichee = typeof window.nomClasseGenre === "function"
        ? window.nomClasseGenre(classe, donnees.genre || donnees.Genre) : classe;
    if (elClasse) elClasse.innerText = classeAffichee || "—";

    // Les talents (talents_ui.js) : le bouton du haut, le rappel du bas. Le
    // héros affiché garde son identifiant : ses caracs en dépendent.
    if (!donnees.idPersonnage) {
        const champ = document.getElementById("champ-id-personnage");
        if (champ && champ.value) donnees.idPersonnage = champ.value;
    }
    if (typeof window.actualiserTalentsApercu === "function") window.actualiserTalentsApercu(donnees);
    // Les blessures, tout en bas (blessures_ui.js).
    if (typeof window.actualiserBlessuresApercu === "function") window.actualiserBlessuresApercu(donnees);

    // L'encart du dessous : ce que la race et la classe lui donnent.
    const elBonus = document.getElementById("encart-bonus-race-classe");
    if (elBonus && typeof window.htmlBonusRaceClasse === "function") elBonus.innerHTML = window.htmlBonusRaceClasse(donnees);

    // Le niveau et la jauge d'expérience, en tête de fiche (experience.js),
    // et le niveau affiché entre les flèches de triche de l'onglet DEV.
    if (typeof window.afficherJaugeXP === "function") window.afficherJaugeXP(donnees);
    const elNiveauDev = document.getElementById("dev-niveau-actuel");
    if (elNiveauDev && typeof window.niveauDepuisXP === "function") {
        elNiveauDev.innerText = "Niveau " + window.niveauDepuisXP(window.xpDuPerso(donnees));
    }
    // Le champ « Nom du héros » de l'onglet DEV, prêt à être changé.
    const elNomDev = document.getElementById("dev-nom-perso");
    if (elNomDev) elNomDev.value = donnees.prenom || donnees.Prenom_Personnage || "";
    // Et le joueur à qui il appartient.
    if (typeof window.remplirProprioDev === "function") window.remplirProprioDev(donnees.idJoueur || donnees.ID_Joueur || "");

    const modPv = donnees.Dev_Mod_PV || 0;
    const modFatigue = donnees.Dev_Mod_Fatigue || 0;
    const modRegen = donnees.Dev_Mod_Regen || 0;
    const modEsquive = donnees.Dev_Mod_Esquive || 0;
    const modParade = donnees.Dev_Mod_Parade || 0;
    const modCritique = donnees.Dev_Mod_Critique || 0;
    const modDefPhys = donnees.Dev_Mod_DefPhys || 0;
    const modDefMag = donnees.Dev_Mod_DefMag || 0;

    // Les lectures mutualisées font foi : elles ajoutent la retouche de la fiche
    // ET l'atout de race, exactement comme le combat les lira. La fiche annonce
    // donc les chiffres que le personnage aura vraiment sur le plateau.
    const finalPv = window.pvMaxCombattant(donnees);
    const finalFatigue = window.fatigueMaxCombattant(donnees);
    const finalRegen = window.regenerationCombattant(donnees);
    const finalEsquive = window.esquiveCombattant(donnees);
    const finalParade = window.paradeCombattant(donnees);
    const finalCritique = window.critiqueCombattant(donnees);
    const finalDefPhys = window.defPhysiqueCombattant(donnees);
    const finalDefMag = window.defMagiqueCombattant(donnees);

    document.getElementById("stat-pv").innerText = finalPv;
    document.getElementById("stat-fatigue").innerText = finalFatigue;
    document.getElementById("stat-regen").innerText = finalRegen + "%";
    document.getElementById("stat-esquive").innerText = finalEsquive + "%";
    document.getElementById("stat-parade").innerText = finalParade + "%";
    document.getElementById("stat-critique").innerText = finalCritique + "%";
    document.getElementById("stat-defphys").innerText = finalDefPhys + "%";
    document.getElementById("stat-defmag").innerText = finalDefMag + "%";

    // L'APERÇU (ex-Statistiques) : le blason porte le pion du héros (à défaut,
    // son initiale), la puce Niveau son niveau, et chaque pourcentage une
    // jauge sur 100.
    const elBlason = document.getElementById("stats-blason");
    if (elBlason) window.remplirBlasonApercu(elBlason, donnees.urlToken || donnees.URL_Token || "",
                                             ((prenom || nom || "?").trim()[0] || "?").toUpperCase());
    const elNiveau = document.getElementById("stat-niveau");
    if (elNiveau && typeof window.niveauDepuisXP === "function" && typeof window.xpDuPerso === "function") {
        elNiveau.innerText = window.niveauDepuisXP(window.xpDuPerso(donnees));
    }
    [["stat-esquive", finalEsquive], ["stat-parade", finalParade], ["stat-critique", finalCritique],
     ["stat-defphys", finalDefPhys], ["stat-defmag", finalDefMag]].forEach(([id, valeur]) => {
        const ligne = document.querySelector(`.apercu-ligne[data-stat="${id}"]`);
        const jauge = ligne && ligne.querySelector(".apercu-jauge-remplie");
        if (jauge) jauge.style.width = Math.max(0, Math.min(100, Number(valeur) || 0)) + "%";
        if (ligne) ligne.classList.toggle("apercu-ligne-nulle", !(Number(valeur) > 0));
    });


    const setDevMod = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val || "";
    };
    setDevMod("dev-mod-pv", modPv);
    setDevMod("dev-mod-fatigue", modFatigue);
    setDevMod("dev-mod-regen", modRegen);
    setDevMod("dev-mod-esquive", modEsquive);
    setDevMod("dev-mod-parade", modParade);
    setDevMod("dev-mod-critique", modCritique);
    setDevMod("dev-mod-defphys", modDefPhys);
    setDevMod("dev-mod-defmag", modDefMag);
};

window.appliquerModificateursDev = async function() {
    const idPersonnage = document.getElementById("champ-id-personnage").value;
    if (!idPersonnage || idPersonnage === "") {
        alert("Ouvrez d'abord la fiche d'un héros existant.");
        return;
    }

    const btn = document.querySelector("#onglet-dev button[onclick*='appliquerModificateursDev']");
    const txtOriginal = btn.innerText;
    btn.innerText = "Altération en cours...";
    btn.style.pointerEvents = "none";

    try {
        const modPv = parseInt(document.getElementById("dev-mod-pv").value) || 0;
        const modFatigue = parseInt(document.getElementById("dev-mod-fatigue").value) || 0;
        const modRegen = parseInt(document.getElementById("dev-mod-regen").value) || 0;
        const modEsquive = parseInt(document.getElementById("dev-mod-esquive").value) || 0;
        const modParade = parseInt(document.getElementById("dev-mod-parade").value) || 0;
        const modCritique = parseInt(document.getElementById("dev-mod-critique").value) || 0;
        const modDefPhys = parseInt(document.getElementById("dev-mod-defphys").value) || 0;
        const modDefMag = parseInt(document.getElementById("dev-mod-defmag").value) || 0;

        const refPerso = doc(db, "Personnages", idPersonnage);
        await updateDoc(refPerso, {
            Dev_Mod_PV: modPv,
            Dev_Mod_Fatigue: modFatigue,
            Dev_Mod_Regen: modRegen,
            Dev_Mod_Esquive: modEsquive,
            Dev_Mod_Parade: modParade,
            Dev_Mod_Critique: modCritique,
            Dev_Mod_DefPhys: modDefPhys,
            Dev_Mod_DefMag: modDefMag
        });

        const snapPerso = await getDoc(refPerso);
        if (snapPerso.exists()) {
            window.afficherStatsCombat(snapPerso.data());
        }

        btn.innerText = "Altérations Appliquées ! ✔️";
        setTimeout(() => {
            btn.innerText = txtOriginal;
            btn.style.pointerEvents = "auto";
        }, 2000);

    } catch (e) {
        console.error(e);
        alert("Échec de l'altération des stats.");
        btn.innerText = txtOriginal;
        btn.style.pointerEvents = "auto";
    }
};

// MONTER OU DESCENDRE D'UN NIVEAU, EN TRICHE (onglet DEV, demande de Nico).
//
// Le niveau n'est jamais écrit : il se déduit de l'XP (experience.js). Changer
// de niveau, c'est donc poser l'XP du héros au SEUIL du niveau visé — jamais
// sous le niveau 1. La jauge, le compteur de l'onglet DEV et les compétences
// à créer suivent aussitôt, sans attendre le retour de la base.
window.changerNiveauDev = async function(delta) {
    const idPersonnage = document.getElementById("champ-id-personnage").value;
    if (!idPersonnage) {
        alert("Ouvrez d'abord la fiche d'un héros existant.");
        return;
    }
    const perso = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idPersonnage)
        || (window.PERSOS_JOUEURS_PARTIE || []).find(p => p.idPersonnage === idPersonnage);
    let xpActuelle = perso ? window.xpDuPerso(perso) : 0;
    if (!perso) {
        try {
            const snap = await getDoc(doc(db, "Personnages", idPersonnage));
            if (snap.exists()) xpActuelle = window.xpDuPerso(snap.data());
        } catch (e) { console.error("Lecture de l'XP :", e); }
    }
    const niveauActuel = window.niveauDepuisXP(xpActuelle);
    const niveauVise = Math.max(1, niveauActuel + (delta > 0 ? 1 : -1));
    if (niveauVise === niveauActuel) return;
    const xpVisee = window.xpPourNiveau(niveauVise);

    const boutons = ["btn-dev-niveau-moins", "btn-dev-niveau-plus"].map(id => document.getElementById(id)).filter(Boolean);
    boutons.forEach(b => { b.style.pointerEvents = "none"; });
    try {
        await updateDoc(doc(db, "Personnages", idPersonnage), { XP: xpVisee });
        // Tout de suite à l'écran, sans attendre l'écouteur.
        [window.PERSOS_PARTIE, window.PERSOS_JOUEURS_PARTIE].forEach(liste => {
            const p = (liste || []).find(x => x.idPersonnage === idPersonnage);
            if (p) { p.xp = xpVisee; p.XP = xpVisee; }
        });
        const fiche = perso || { idPersonnage };
        window.afficherJaugeXP({ ...fiche, xp: xpVisee });
        const elNiveauDev = document.getElementById("dev-niveau-actuel");
        if (elNiveauDev) elNiveauDev.innerText = "Niveau " + niveauVise;
        if (typeof window.chargerOngletCompetences === "function" && typeof window.competencesMaxCombattant === "function") {
            window.chargerOngletCompetences(idPersonnage, window.competencesMaxCombattant(fiche));
        }
    } catch (e) {
        console.error("Changement de niveau :", e);
        alert("Échec du changement de niveau.");
    } finally {
        boutons.forEach(b => { b.style.pointerEvents = "auto"; });
    }
};

// RENOMMER LE HÉROS (onglet DEV, demande de Nico). Le nom affiché partout est
// le prénom (Prenom_Personnage) : on le change sur la fiche, puis tout de
// suite à l'écran (titre de la fiche, listes en mémoire, pions) sans attendre
// l'écouteur.
window.renommerPersoDev = async function() {
    const idPersonnage = document.getElementById("champ-id-personnage").value;
    if (!idPersonnage) {
        alert("Ouvrez d'abord la fiche d'un héros existant.");
        return;
    }
    const champ = document.getElementById("dev-nom-perso");
    const nom = ((champ && champ.value) || "").replace(/\s+/g, " ").trim();
    if (!nom) { alert("Le héros doit posséder un nom."); return; }
    const bouton = document.getElementById("btn-dev-renommer");
    if (bouton) bouton.style.pointerEvents = "none";
    try {
        await updateDoc(doc(db, "Personnages", idPersonnage), { Prenom_Personnage: nom });
        [window.PERSOS_PARTIE, window.PERSOS_JOUEURS_PARTIE, window.COMBAT_PERSOS_JOUEUR].forEach(liste => {
            const p = (liste || []).find(x => x && x.idPersonnage === idPersonnage);
            if (p) { p.prenom = nom; p.Prenom_Personnage = nom; }
        });
        const titre = document.getElementById("titre-nom-personnage");
        if (titre) titre.innerText = nom;
        if (champ) champ.value = nom;
        if (typeof window.afficherMessageFlottant === "function") window.afficherMessageFlottant("Héros renommé : " + nom);
    } catch (e) {
        console.error("Renommer le héros :", e);
        alert("Échec du changement de nom.");
    } finally {
        if (bouton) bouton.style.pointerEvents = "auto";
    }
};

// À QUI APPARTIENT LE HÉROS (onglet DEV, demande de Nico : « un encart de
// sélection pour changer l'appartenance d'un personnage à un autre joueur »).
//
// L'appartenance, c'est le seul ID_Joueur de la fiche : la liste « mes
// héros », le droit de jouer son tour en combat, tout part de là. La liste des
// joueurs est lue une fois (collection Joueurs, comme l'écran
// d'identification) puis gardée.
let JOUEURS_DEV = null;
async function joueursDev() {
    if (JOUEURS_DEV) return JOUEURS_DEV;
    const snap = await getDocs(collection(db, "Joueurs"));
    const liste = [];
    snap.forEach(d => {
        const x = d.data() || {};
        if (x.Nom) liste.push({ id: x.ID_Joueur || d.id, nom: x.Nom });
    });
    liste.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    JOUEURS_DEV = liste;
    return liste;
}
window.remplirProprioDev = async function(idProprio) {
    const select = document.getElementById("dev-proprio-perso");
    if (!select) return;
    select.dataset.proprio = idProprio || "";
    let joueurs = [];
    try { joueurs = await joueursDev(); }
    catch (e) { console.error("Liste des joueurs :", e); }
    // La fiche a pu changer pendant la lecture : on prend le dernier proprio connu.
    const actuel = select.dataset.proprio;
    const options = joueurs.map(j => ({ valeur: j.id, libelle: j.nom }));
    // Un propriétaire absent de la liste (le MJ, un joueur supprimé) reste visible.
    if (actuel && !options.some(o => o.valeur === actuel)) options.unshift({ valeur: actuel, libelle: actuel === "MJ" ? "MJ" : `Inconnu (${actuel})` });
    if (!actuel) options.unshift({ valeur: "", libelle: "— Aucun joueur —" });
    select.innerHTML = "";
    options.forEach(o => {
        const opt = document.createElement("option");
        opt.value = o.valeur; opt.textContent = o.libelle;
        select.appendChild(opt);
    });
    select.value = actuel;
};
window.reattribuerPersoDev = async function() {
    const idPersonnage = document.getElementById("champ-id-personnage").value;
    if (!idPersonnage) {
        alert("Ouvrez d'abord la fiche d'un héros existant.");
        return;
    }
    const select = document.getElementById("dev-proprio-perso");
    const nouveau = select ? select.value : "";
    if (!nouveau) { alert("Choisissez un joueur."); return; }
    if (nouveau === (select.dataset.proprio || "")) { alert("Ce héros appartient déjà à ce joueur."); return; }
    const nomJoueur = (select.options[select.selectedIndex] || {}).textContent || nouveau;
    const nomHeros = (document.getElementById("titre-nom-personnage") || {}).innerText || "ce héros";
    if (!confirm(`Confier ${nomHeros} à ${nomJoueur} ?`)) return;
    const bouton = document.getElementById("btn-dev-proprio");
    if (bouton) bouton.style.pointerEvents = "none";
    try {
        await updateDoc(doc(db, "Personnages", idPersonnage), { ID_Joueur: nouveau });
        [window.PERSOS_PARTIE, window.PERSOS_JOUEURS_PARTIE, window.COMBAT_PERSOS_JOUEUR].forEach(liste => {
            const p = (liste || []).find(x => x && x.idPersonnage === idPersonnage);
            if (p) { p.idJoueur = nouveau; p.ID_Joueur = nouveau; }
        });
        select.dataset.proprio = nouveau;
        const champProprio = document.getElementById("champ-id-joueur-perso");
        if (champProprio) champProprio.value = nouveau;
        if (typeof window.afficherMessageFlottant === "function") window.afficherMessageFlottant(`${nomHeros} est confié à ${nomJoueur}`);
    } catch (e) {
        console.error("Changer le joueur du héros :", e);
        alert("Échec du changement de joueur.");
        select.value = select.dataset.proprio || "";
    } finally {
        if (bouton) bouton.style.pointerEvents = "auto";
    }
};

// RÉINITIALISER LES CARACTÉRISTIQUES (onglet DEV, demande de Nico).
//
// Les caractéristiques vivent dans leur propre document (Caracteristiques/<id>).
// Le retirer remet le héros exactement où il était avant sa répartition de
// points : la fiche repropose « Créer les caractéristiques », avec les points
// de départ au complet — et cette création réécrit elle-même ce qui en découle
// sur la fiche (PV max, objets portables). Les caches qui gardent les valeurs
// (celui de la fiche, celui de la partie) sont vidés avec.
window.reinitialiserCaracsDev = async function() {
    const idPersonnage = document.getElementById("champ-id-personnage").value;
    if (!idPersonnage) {
        alert("Ouvrez d'abord la fiche d'un héros existant.");
        return;
    }
    const nom = (document.getElementById("champ-nom") || {}).value || "ce héros";
    if (!confirm(`Réinitialiser les caractéristiques de ${nom} ? Il faudra les répartir à nouveau.`)) return;

    const btn = document.getElementById("btn-dev-reinit-caracs");
    const txtOriginal = btn ? btn.innerText : "";
    if (btn) { btn.innerText = "Réinitialisation..."; btn.style.pointerEvents = "none"; }
    try {
        await deleteDoc(doc(db, "Caracteristiques", idPersonnage));
        try { localStorage.removeItem("ivalis_caracs_" + idPersonnage); } catch (e) {}
        if (window.CARACS_PARTIE) delete window.CARACS_PARTIE[idPersonnage];
        if (typeof window.chargerCaracteristiques === "function") await window.chargerCaracteristiques(idPersonnage);
        if (btn) btn.innerText = "Caractéristiques réinitialisées ✔️";
    } catch (e) {
        console.error("Réinitialisation des caractéristiques :", e);
        alert("Échec de la réinitialisation des caractéristiques.");
        if (btn) btn.innerText = txtOriginal;
    } finally {
        if (btn) setTimeout(() => { btn.innerText = txtOriginal; btn.style.pointerEvents = "auto"; }, 2000);
    }
};
