// =========================================================================
//  IVALIS - MODULE DES COMPÉTENCES DE COMBAT
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { collection, getDocs, doc, setDoc, getDoc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

// Variables globales pour le Deck interactif
window.COMPETENCES_CACHE = {};

// =========================================================================
//  TITRES DE BANNIÈRE : ILS RÉTRÉCISSENT AU LIEU D'ÊTRE COUPÉS
// =========================================================================
//  Un nom de technique trop long finissait en "Souffle corrom…" : la bannière
//  a une largeur fixe et le texte était tronqué. On mesure plutôt le débordement
//  et on réduit la taille du texte jusqu'à ce qu'il tienne, comme le fait déjà
//  le nom du personnage dans le panneau de combat. L'ellipse reste en dernier
//  recours, pour un nom qui déborderait encore au plancher de lisibilité.
window.TAILLE_MIN_TITRE_BANNIERE = 9;

window.ajusterTitresBannieres = function(racine) {
    const zone = racine || document;
    const titres = zone.querySelectorAll ? zone.querySelectorAll(".titre-auto-reduit") : [];
    if (!titres || titres.length === 0) return;

    const ajuster = () => {
        titres.forEach(el => {
            const maxi = parseFloat(el.dataset.tailleMax) || 17;
            // Invisible ou pas encore disposé : rien à mesurer, on repassera.
            if (!el.clientWidth) return;
            let taille = maxi;
            el.style.fontSize = taille + "px";
            // Une demi-graduation à la fois : l'œil ne voit pas la marche, et on
            // ne descend jamais sous le plancher de lisibilité.
            while (el.scrollWidth > el.clientWidth + 1 && taille > window.TAILLE_MIN_TITRE_BANNIERE) {
                taille = Math.max(window.TAILLE_MIN_TITRE_BANNIERE, taille - 0.5);
                el.style.fontSize = taille + "px";
            }
        });
    };

    ajuster();
    // La police Cinzel arrive souvent après le premier rendu : ce qui tenait
    // avec la police de repli peut déborder une fois la vraie police posée.
    requestAnimationFrame(ajuster);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajuster).catch(() => {});
};
window.CARTES_SELECTIONNEES = [];
window.COULEUR_PERSO_COURANT = "#4a1c1c";
window.ID_PERSONNAGE_DECK = null;
window.CARTES_MAX_PERSO = 0;
window.CARTE_EN_APERCU = null;

const IMAGE_CADRE_NORMAL = globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png");
const IMAGE_CADRE_SELECTIONNE = globalThis.IMAGES.url("img:ban_cible_pdpnad.png");
// La bannière grisée du combat (combat.js) : une technique que l'arme en main
// empêche de lancer.
const IMAGE_CADRE_EPUISE = globalThis.IMAGES.url("img:ban_epuis%C3%A9_otc70l.png");

// UNE TECHNIQUE QUE L'ARME EMPÊCHE NE RESTE PAS MÉMORISÉE. Retire du deck
// équipé de ce héros toutes celles que ses armes en main bloquent, l'écrit en
// base et en mémoire, et rend ce qui a été retiré ({ id, nom, arme, raison }).
window.retirerCartesBloqueesDuDeck = async function(idPersonnage) {
    const perso = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idPersonnage);
    if (!perso || typeof window.competencesBloqueesParArme !== "function") return [];
    const bloquees = window.competencesBloqueesParArme(perso);
    const ficheOuverte = window.ID_PERSONNAGE_DECK === idPersonnage && Array.isArray(window.CARTES_SELECTIONNEES);
    const deck = ficheOuverte ? window.CARTES_SELECTIONNEES : (perso.deckEquipe || []);
    const retirees = bloquees.filter(c => deck.includes(c.id));
    if (retirees.length === 0) return [];
    const reste = deck.filter(id => !retirees.some(c => c.id === id));
    perso.deckEquipe = reste;
    if (ficheOuverte) window.CARTES_SELECTIONNEES = [...reste];
    try {
        await updateDoc(doc(db, "Personnages", idPersonnage), { Deck_Equipe: reste });
    } catch (e) {
        console.error("Deck après changement d'arme :", e);
    }
    return retirees;
};

window.chargerOngletCompetences = async function(idPersonnage, competencesMax = 6) {
    const spanMax = document.getElementById("affichage-competences-max");
    const spanRestantes = document.getElementById("affichage-competences-restantes");
    const btnCreer = document.getElementById("btn-creer-competence");
    const listeDiv = document.getElementById("liste-competences-perso");

    if (spanMax) spanMax.innerText = competencesMax;

    window.ID_PERSONNAGE_DECK = idPersonnage;
    window.CARTES_MAX_PERSO = competencesMax; 
    window.CARTES_SELECTIONNEES = [];
    window.COULEUR_PERSO_COURANT = "#4a1c1c";

    try {
        // 🔻 1. LECTURE ZÉRO LATENCE : Deck et Couleur depuis la RAM 🔻
        let persoData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idPersonnage);

        if (persoData) {
            window.COULEUR_PERSO_COURANT = persoData.couleur || "#4a1c1c";
            window.CARTES_SELECTIONNEES = persoData.deckEquipe || [];
        } else {
            // Fallback BDD si non trouvé en RAM
            const persoRef = doc(db, "Personnages", idPersonnage);
            const persoSnap = await getDoc(persoRef);
            if (persoSnap.exists()) {
                const dataPerso = persoSnap.data();
                window.COULEUR_PERSO_COURANT = dataPerso.Couleur || "#4a1c1c";
                window.CARTES_SELECTIONNEES = dataPerso.Deck_Equipe || [];
                // Son expérience, pour les compétences que son niveau permet de créer.
                persoData = { idPersonnage, XP: dataPerso.XP, Classe: dataPerso.Classe, Race: dataPerso.Race };
            }
        }

        // 🔻 2. LECTURE ZÉRO LATENCE : Compétences depuis la RAM 🔻
        let competencesObject = window.CACHE_COMPETENCES_GLOBAL[idPersonnage];

        // Fallback BDD si l'écouteur n'a pas encore eu le temps de remplir le cache
        if (!competencesObject) {
            const colRef = collection(db, "Personnages", idPersonnage, "Competences");
            const snap = await getDocs(colRef);
            competencesObject = {};
            snap.forEach(docSnap => {
                competencesObject[docSnap.id] = window.uneSeuleDuree(docSnap.data());
            });
            window.CACHE_COMPETENCES_GLOBAL[idPersonnage] = competencesObject;
        }

        window.COMPETENCES_CACHE = {}; // On vide le cache d'affichage à l'ouverture

        // On stocke tout dans un tableau pour pouvoir les trier
        let competencesArray = [];
        Object.keys(competencesObject).forEach(key => {
            const data = competencesObject[key];
            window.COMPETENCES_CACHE[key] = data; // Mise en cache HD
            competencesArray.push({ id: key, data: data });
        });

        // NOUVEAU : Tri par Initiative (de la plus grande à la plus petite)
        competencesArray.sort((a, b) => {
            const initA = a.data.Initiative || 0;
            const initB = b.data.Initiative || 0;
            return initB - initA;
        });

        // LE NIVEAU DONNE DES COMPÉTENCES À CRÉER, PAS DE LA PLACE EN MAIN.
        // Chaque « +1 compétence » de la grille d'expérience (experience.js)
        // ouvre une création de plus dans la Forge ; la limite des cartes
        // mémorisées pour le combat (competencesMax) ne bouge pas.
        const fichePerso = persoData || (window.PERSOS_JOUEURS_PARTIE || []).find(p => p.idPersonnage === idPersonnage);
        const niveauPerso = (typeof window.niveauDepuisXP === "function")
            ? window.niveauDepuisXP(window.xpDuPerso(fichePerso || {})) : 1;
        const bonusNiveau = (typeof window.competencesDeNiveau === "function")
            ? window.competencesDeNiveau(niveauPerso) : 0;
        window.CREATIONS_MAX_PERSO = competencesMax + bonusNiveau;
        const detailNiveau = document.getElementById("affichage-competences-niveau");
        if (detailNiveau) {
            detailNiveau.textContent = bonusNiveau > 0
                ? `dont ${bonusNiveau} gagnée${bonusNiveau > 1 ? "s" : ""} au niveau ${niveauPerso}` : "";
        }

        // LES TECHNIQUES QUE L'ARME EN MAIN EMPÊCHE : grisées comme en combat,
        // et retirées des compétences mémorisées si elles l'étaient.
        const persoArmes = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idPersonnage);
        const bloqueesParArme = new Map((typeof window.competencesBloqueesParArme === "function" && persoArmes
            ? window.competencesBloqueesParArme(persoArmes) : []).map(c => [c.id, c.raison]));
        // Pas attendu : le deck est corrigé en mémoire tout de suite (avant le
        // premier await de la fonction), l'écriture en base suit.
        if (window.CARTES_SELECTIONNEES.some(id => bloqueesParArme.has(id))) {
            window.retirerCartesBloqueesDuDeck(idPersonnage);
        }

        const nbCreees = competencesArray.length;
        const nbRestantes = window.CREATIONS_MAX_PERSO - nbCreees;

        // Gestion du bouton de Forge
        if (spanRestantes) {
            spanRestantes.innerText = Math.max(0, nbRestantes);
            spanRestantes.style.color = nbRestantes > 0 ? "#1b6e3a" : "#ff4c4c";
        }

        if (btnCreer) {
            if (nbRestantes > 0) {
                btnCreer.disabled = false;
                btnCreer.style.opacity = "1";
                btnCreer.style.filter = "none";
                btnCreer.style.cursor = "pointer";
            } else {
                btnCreer.disabled = true;
                btnCreer.style.opacity = "0.4";
                btnCreer.style.filter = "grayscale(100%)";
                btnCreer.style.cursor = "not-allowed";
            }
        }

        listeDiv.innerHTML = "";

        // LES TECHNIQUES DE CLASSE (Hoplite), sous une séparation : elles ne
        // se forgent ni ne se mémorisent — la classe les donne, hors limite.
        // Celles d'un palier pas encore atteint restent grisées, avec leur niveau.
        const sectionClasse = typeof htmlTechniquesDeClasse === "function" ? htmlTechniquesDeClasse(fichePerso) : "";

        // LES TECHNIQUES DE CLASSE ATTENDENT LA PREMIÈRE COMPÉTENCE (Nico) :
        // tant que le joueur n'a rien forgé, l'onglet ne montre que l'invitation
        // à forger — la classe se découvre ensuite, sous ses compétences.
        if (nbCreees === 0) {
            listeDiv.innerHTML = `<p style="text-align: center; font-style: italic; color: #5c3a21; margin-top: 20px;">Le héros n'a pas encore forgé ses techniques de combat.</p>`;
            return;
        }

        // 3. AFFICHAGE DES BANNIÈRES
        let htmlDeck = `
            <div style="position: sticky; top: -20px; z-index: 50; background: rgba(232, 213, 165, 0.95); backdrop-filter: blur(5px); border-bottom: 3px solid #5c3a21; padding: 12px 20px; margin: 10px -20px 20px -20px; display: flex; justify-content: space-between; align-items: center; box-shadow: 0 5px 15px rgba(0,0,0,0.5); font-family: 'Cinzel', serif; font-size: 18px; color: #2c1e16; font-weight: bold;">
                <span>Grimoire de Combat</span>
                <span>Mémorisées : <span id="compteur-cartes-actuel" style="color: ${window.CARTES_SELECTIONNEES.length >= window.CARTES_MAX_PERSO ? '#ff4c4c' : '#1b6e3a'}">${window.CARTES_SELECTIONNEES.length}</span> / ${window.CARTES_MAX_PERSO}</span>
            </div>
            
            <div style="display: flex; flex-direction: column; gap: 0px; width: 100%; max-width: 580px; margin: 15px 0; padding-bottom: 80px;">
        `;

        // NOUVEAU : Récupération de l'espacement personnalisé (ou valeur par défaut plus resserrée : -85px)
        window.ESPACEMENT_BANNIERES_COMBAT = parseInt(localStorage.getItem("ivalis_espacement_bannieres")) || -85;

        // La croix rouge d'effacement : outil de développement, donc réservée au
        // mode développeur des paramètres. Posée à droite de la bannière, hors du
        // calque de clic qui sert à équiper la carte, pour qu'un doigt un peu
        // large n'efface jamais une technique en croyant l'équiper.
        const modeDev = localStorage.getItem("ivalis_DEV_MODE") === "on";
        // Le nom n'est pas passé en attribut : un titre contenant un guillemet ou
        // un chevron casserait le HTML. La fonction le relit dans le cache.
        const croixSuppression = (idCarte) => modeDev ? `
                    <div onclick="event.stopPropagation(); window.supprimerCompetencePerso('${idCarte}')"
                         title="Effacer définitivement cette technique"
                         style="position: absolute; top: 34px; right: 4px; width: 30px; height: 30px; z-index: 6;
                                display: flex; align-items: center; justify-content: center; cursor: pointer;
                                pointer-events: auto; border-radius: 50%; background: rgba(20, 8, 8, 0.92);
                                border: 1px solid #ff4c4c; color: #ff4c4c; font-family: 'Cinzel', serif;
                                font-size: 17px; font-weight: bold; line-height: 1;
                                box-shadow: 0 2px 6px rgba(0,0,0,0.8); transition: transform 0.15s ease;"
                         onmouseover="this.style.transform='scale(1.2)'; this.style.color='#ffffff'; this.style.background='#7a1414';"
                         onmouseout="this.style.transform='scale(1)'; this.style.color='#ff4c4c'; this.style.background='rgba(20, 8, 8, 0.92)';">✕</div>` : "";

        // Boucle sur le tableau TRIÉ
        competencesArray.forEach((comp, indexCarte) => {
            const data = comp.data;
            const idCarte = comp.id;
            const titre = data.Nom || "Technique Inconnue";
            const initiative = data.Initiative || 0;

            const estSelectionnee = window.CARTES_SELECTIONNEES.includes(idCarte);
            const raisonArme = bloqueesParArme.get(idCarte) || null;
            let isSelStr = estSelectionnee ? "true" : "false";
            let decalageX = estSelectionnee ? "80px" : "0px";
            let urlCadre = raisonArme ? IMAGE_CADRE_EPUISE : (estSelectionnee ? IMAGE_CADRE_SELECTIONNE : IMAGE_CADRE_NORMAL);
            const classeArme = raisonArme ? " banniere-epuisee banniere-bloquee-arme" : "";
            const survolArme = raisonArme ? ` title="${raisonArme.replace(/"/g, "&quot;")}"` : "";

            const zIndexBase = 2;

            // pointer-events: none sur le conteneur : les bannières se chevauchent volontairement
            // (marge négative) et le rectangle plein d'une carte débordait sur la zone de clic de
            // la carte suivante, même dans ses zones visuellement vides — il volait alors une
            // partie de son clic quel que soit l'ordre d'empilement (z-index) choisi. En rendant
            // le conteneur transparent aux clics et en ne réactivant pointer-events que sur le
            // calque de clic réel (dimensions exactes du rectangle de couleur), seul ce calque
            // peut être touché : plus aucun risque qu'une carte en vole une autre.
            htmlDeck += `
                <div id="ui-carte-${idCarte}" class="banniere-carte${classeArme}" data-selectionnee="${isSelStr}"${raisonArme ? ` data-bloquee-arme="true"` : ""}
                     style="position: relative; width: 100%; height: 160px; display: flex; align-items: center; transition: transform 0.2s ease; margin-bottom: ${window.ESPACEMENT_BANNIERES_COMBAT}px; z-index: ${zIndexBase}; transform: translateX(${decalageX}); pointer-events: none;"
                     onmouseover="this.style.transform = this.dataset.selectionnee === 'true' ? 'translateX(95px)' : 'translateX(12px)';"
                     onmouseout="this.style.transform = this.dataset.selectionnee === 'true' ? 'translateX(80px)' : 'translateX(0px)';">

                    <div style="position: absolute; top: 47px; bottom: 55px; left: 115px; right: 57px; z-index: 1; border-radius: 0 15px 15px 0; background-color: ${window.COULEUR_PERSO_COURANT};"></div>

                    <div id="cadre-carte-${idCarte}" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; background-image: url('${urlCadre}'); background-size: contain; background-position: center; background-repeat: no-repeat; z-index: 2; filter: drop-shadow(0px 6px 4px rgba(0,0,0,0.6));"></div>

                    <div style="position: absolute; top: 44%; transform: translateY(-50%); left: 57px; width: 69px; text-align: center; color: #e0d0b0; font-family: 'Cinzel', serif; font-size: 30px; font-weight: bold; z-index: 3; text-shadow: 2px 2px 5px black; pointer-events: none;">${initiative}</div>

                    <div class="titre-auto-reduit" data-taille-max="17" style="position: absolute; top: 48%; transform: translateY(-50%); left: 120px; right: 20px; text-align: center; color: #e0d0b0; font-family: 'Cinzel', serif; font-size: 17px; text-transform: uppercase; font-weight: bold; z-index: 3; text-shadow: 1px 1px 3px black; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none;">${titre}</div>

                    <div onclick="window.gererClicCarte('${idCarte}')"${survolArme} style="position: absolute; top: 47px; bottom: 55px; left: 115px; right: 57px; z-index: 4; cursor: pointer; pointer-events: auto;"></div>
                    ${croixSuppression(idCarte)}
                </div>
            `;
        });

        htmlDeck += sectionClasse + `</div>`;
        listeDiv.innerHTML = htmlDeck;
        window.ajusterTitresBannieres(listeDiv);

    } catch (e) {
        console.error("Erreur de lecture des compétences :", e);
    }
};

// La section « Techniques de classe » de l'onglet Compétences : vide pour une
// classe qui n'en a pas. Mêmes bannières que les techniques forgées (cadre,
// couleur du héros, initiative, titre) ; celles d'un palier pas encore atteint
// prennent le cadre grisé et disent leur niveau au survol. Elles ne se
// mémorisent pas : un clic ouvre seulement la carte en grand.
function htmlTechniquesDeClasse(perso) {
    if (!perso || typeof window.toutesTechniquesDeClasse !== "function") return "";
    const toutes = window.toutesTechniquesDeClasse(perso);
    if (toutes.length === 0) return "";
    const acquises = window.techniquesDeClasse(perso);
    const echapper = (t) => String(t || "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    const espacement = window.ESPACEMENT_BANNIERES_COMBAT || -85;
    const bannieres = toutes.map(({ id, niveau }) => {
        const t = window.TECHNIQUES_CLASSE[id];
        const acquise = acquises.includes(id);
        const statut = acquise ? "Une fois par combat" : `Niveau ${niveau} requis`;
        const couleurTexte = acquise ? "#e0d0b0" : "#888888";
        return `
            <div id="ui-carte-${id}" class="banniere-carte technique-classe${acquise ? "" : " banniere-epuisee technique-classe-verrouillee"}" data-technique="${id}" data-statut="${statut}"
                 style="position: relative; width: 100%; height: 160px; display: flex; align-items: center; transition: transform 0.2s ease; margin-bottom: ${espacement}px; z-index: 2; pointer-events: none;"
                 onmouseover="this.style.transform='translateX(12px)';" onmouseout="this.style.transform='translateX(0px)';">
                <div style="position: absolute; top: 47px; bottom: 55px; left: 115px; right: 57px; z-index: 1; border-radius: 0 15px 15px 0; background-color: ${window.COULEUR_PERSO_COURANT};"></div>
                <div id="cadre-carte-${id}" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; background-image: url('${acquise ? IMAGE_CADRE_NORMAL : IMAGE_CADRE_EPUISE}'); background-size: contain; background-position: center; background-repeat: no-repeat; z-index: 2; filter: drop-shadow(0px 6px 4px rgba(0,0,0,0.6));"></div>
                <div style="position: absolute; top: 44%; transform: translateY(-50%); left: 57px; width: 69px; text-align: center; color: ${couleurTexte}; font-family: 'Cinzel', serif; font-size: 30px; font-weight: bold; z-index: 3; text-shadow: 2px 2px 5px black; pointer-events: none;">${t.Initiative}</div>
                <div class="titre-auto-reduit" data-taille-max="17" style="position: absolute; top: 48%; transform: translateY(-50%); left: 120px; right: 20px; text-align: center; color: ${couleurTexte}; font-family: 'Cinzel', serif; font-size: 17px; text-transform: uppercase; font-weight: bold; z-index: 3; text-shadow: 1px 1px 3px black; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none;">${echapper(t.Nom)}</div>
                <div onclick="window.apercuTechniqueClasse('${id}')" title="${echapper(t.Nom)} — ${statut}" style="position: absolute; top: 47px; bottom: 55px; left: 115px; right: 57px; z-index: 4; cursor: pointer; pointer-events: auto;"></div>
            </div>`;
    }).join("");
    return `
        <div class="separation-techniques-classe" id="section-techniques-classe">
            <span>Techniques de classe</span>
        </div>
        <p class="techniques-classe-aide">Données par la classe : toujours disponibles en combat, sans compter dans les compétences mémorisées.</p>
        ${bannieres}`;
}

// Un clic sur une technique de classe : la même mise en avant et la même
// carte en grand qu'une technique forgée, sans le second clic qui mémorise.
window.apercuTechniqueClasse = function(idCarte) {
    window.CARTE_EN_APERCU = idCarte;
    document.querySelectorAll('.banniere-carte').forEach(el => { el.style.filter = "none"; });
    const carteDiv = document.getElementById(`ui-carte-${idCarte}`);
    if (carteDiv) carteDiv.style.filter = "drop-shadow(0px 0px 8px rgba(0, 255, 255, 0.8)) brightness(1.1)";
    window.afficherApercuCarteHD(idCarte);
};

// =========================================================================
//  EFFACER UNE TECHNIQUE (OUTIL DE DÉVELOPPEMENT)
// =========================================================================
//  La croix rouge des bannières, visible seulement en mode développeur.
//  Une technique ne vit pas qu'à un seul endroit : son document dans la
//  sous-collection du personnage, son identifiant dans le deck équipé, les
//  deux caches en mémoire, et — si un combat tourne — l'entrée de la file
//  d'attente qui la désigne. En oublier un laisse une carte fantôme : la
//  piste d'initiative annonce un tour qui ne pourra jamais se jouer.

window.supprimerCompetencePerso = async function(idCarte, titre) {
    const idPersonnage = window.ID_PERSONNAGE_DECK;
    if (!idPersonnage || !idCarte) return;

    const nom = titre || (window.COMPETENCES_CACHE[idCarte] || {}).Nom || "cette technique";
    if (!confirm(`Effacer définitivement « ${nom} » ?\n\nLa carte disparaîtra de la base : c'est irréversible.`)) return;
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    // La bannière s'efface tout de suite : le réseau peut prendre une seconde.
    const banniere = document.getElementById("ui-carte-" + idCarte);
    if (banniere) {
        banniere.style.transition = "opacity 0.25s ease, transform 0.25s ease";
        banniere.style.opacity = "0";
        banniere.style.transform = "translateX(-40px)";
    }
    // (v387) Celle du livre aussi (Nico : « en admin, effacer la compétence d'un perso
    // qui n'est pas le mien met du temps ») : rien ne bougeait avant la fin de toute la
    // chaîne réseau (le document, le deck, la transaction de la file du combat).
    document.querySelectorAll(".rang-banniere").forEach(rang => {
        if (!rang.querySelector(`[data-id="${CSS.escape(idCarte)}"]`)) return;
        rang.style.transition = "opacity 0.25s ease, transform 0.25s ease";
        rang.style.opacity = "0";
        rang.style.transform = "translateX(-40px)";
    });

    // Son illustration (illustration_competence.js), lue AVANT d'effacer le
    // document : c'est lui qui en garde l'adresse.
    let urlImage = ((window.COMPETENCES_CACHE || {})[idCarte] || {}).URL_Image
        || (((window.CACHE_COMPETENCES_GLOBAL || {})[idPersonnage] || {})[idCarte] || {}).URL_Image || "";
    if (!urlImage) {
        try {
            const snap = await getDoc(doc(db, "Personnages", idPersonnage, "Competences", idCarte));
            if (snap.exists()) urlImage = snap.data().URL_Image || "";
        } catch (e) { /* sans réseau, l'effacement ci-dessous échouera de toute façon */ }
    }

    try {
        // 1. Le document de la technique.
        await deleteDoc(doc(db, "Personnages", idPersonnage, "Competences", idCarte));

        // 1 ter. (v387) Les caches en mémoire tout de suite, pour que rien ne la
        //        ressuscite au prochain rendu, et le livre se redessine sans attendre
        //        le deck ni la file du combat ci-dessous.
        if (window.CACHE_COMPETENCES_GLOBAL && window.CACHE_COMPETENCES_GLOBAL[idPersonnage]) {
            delete window.CACHE_COMPETENCES_GLOBAL[idPersonnage][idCarte];
        }
        if (window.COMPETENCES_CACHE) delete window.COMPETENCES_CACHE[idCarte];
        const persoRam = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idPersonnage);
        if (persoRam && Array.isArray(persoRam.deckEquipe)) {
            persoRam.deckEquipe = persoRam.deckEquipe.filter(id => id !== idCarte);
        }
        if (window.GRIMOIRE_FICHES && typeof window.GRIMOIRE_FICHES.majPlus === "function") {
            try { window.GRIMOIRE_FICHES.majPlus(); } catch (e) { console.warn("Le livre après l'effacement", e); }
        }

        // 1 bis. Son illustration quitte Cloudinary (sans faire attendre le MJ),
        //        et si elle était encore en file ou en train de se dessiner,
        //        la commande est annulée.
        if (typeof window.annulerIllustration === "function") window.annulerIllustration(idPersonnage, idCarte);
        if (urlImage && globalThis.IMAGES) globalThis.IMAGES.supprimer(urlImage);   // (v566) le service des images

        // 2. Le deck équipé, s'il la portait.
        if (Array.isArray(window.CARTES_SELECTIONNEES) && window.CARTES_SELECTIONNEES.includes(idCarte)) {
            window.CARTES_SELECTIONNEES = window.CARTES_SELECTIONNEES.filter(id => id !== idCarte);
            await updateDoc(doc(db, "Personnages", idPersonnage), {
                Deck_Equipe: window.CARTES_SELECTIONNEES
            }).catch(e => console.error("Deck après suppression :", e));
        }

        // 4. La file d'attente du combat, si la carte y était déjà posée : sans ça
        //    son tour arriverait avec une technique introuvable.
        if (window.ID_PARTIE_COURANTE && typeof window.modifierPartie === "function") {
            await window.modifierPartie((data) => {
                const file = data.File_Attente_Combat || [];
                const propre = file.filter(f => f.idCarte !== idCarte);
                if (propre.length === file.length) return null;
                return { maj: { File_Attente_Combat: propre } };
            });
        }

        console.log(`🗑️ Technique « ${nom} » effacée pour ${idPersonnage}.`);
    } catch (e) {
        console.error("Erreur de suppression d'une compétence :", e);
        alert("La technique n'a pas pu être effacée. Vérifie ta connexion.");
        if (banniere) { banniere.style.opacity = "1"; banniere.style.transform = "translateX(0)"; }
        document.querySelectorAll(".rang-banniere").forEach(rang => { rang.style.opacity = ""; rang.style.transform = ""; });
        return;
    }

    // Le compteur de cartes restantes et la liste se redessinent.
    if (typeof window.chargerOngletCompetences === "function") {
        window.chargerOngletCompetences(idPersonnage, window.CARTES_MAX_PERSO || 6);
    }
};

// =========================================================================
//  LOGIQUE DES CLICS (Aperçu vs Équiper)
// =========================================================================

window.gererClicCarte = function(idCarte) {
    // if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    if (window.CARTE_EN_APERCU !== idCarte) {
        // --- 1ER CLIC : FOCUS & APERÇU ---
        window.CARTE_EN_APERCU = idCarte;

        // Nettoyage du surlignage des autres bannières
        document.querySelectorAll('.banniere-carte').forEach(el => {
            el.style.filter = "none";
        });
        
        // Surlignage de la bannière cliquée
        const carteDiv = document.getElementById(`ui-carte-${idCarte}`);
        if (carteDiv) {
            carteDiv.style.filter = "drop-shadow(0px 0px 8px rgba(0, 255, 255, 0.8)) brightness(1.1)";
        }
        
        // Affichage de la carte HD sur le côté
        window.afficherApercuCarteHD(idCarte);
        
    } else {
        // --- 2ÈME CLIC : ÉQUIPER / DÉSÉQUIPER ---
        window.basculerSelectionCarte(idCarte);
    }
};

// OÙ SE POSE LA CARTE EN GRAND, PENDANT UN COMBAT.
//
// Elle se posait à 400 px en simple aperçu, et glissait à 20 px une fois
// retenue — c'est-à-dire pile sur les bannières. Tant que celles-ci vivaient
// dans le panneau de gauche, ça n'avait aucune importance : la carte était
// posée DANS ce panneau et passait devant. Depuis que les bannières pendent du
// volet, la carte se retrouvait dessous, illisible et à moitié cachée.
//
// Elle reste donc à droite du volet dans les deux cas. Le volet occupe les
// 380 premiers pixels, les bannières s'arrêtent à 360 : à 400, la carte ne
// touche rien. Et sa petite glissade de disparition s'arrête à 365 au lieu de
// filer jusqu'à 50, pour ne pas traverser les bannières en s'effaçant.
const APERCU_CARTE_X = "400px";
const APERCU_CARTE_X_CACHE = "365px";

// À QUI EST CETTE CARTE ? Son propriétaire dans le cache des compétences s'il
// est connu ; sinon, sur une fiche ouverte, le personnage de la fiche ; sinon,
// en combat, le héros affiché. Un propriétaire introuvable rend null : mieux
// vaut aucune portée d'arme que celle d'un autre.
window.porteurPourApercu = function(idCarte) {
    const parId = (id) => id ? ((window.PERSOS_PARTIE || []).find(p => p && p.idPersonnage === id)
        || (window.COMBAT_PERSOS_JOUEUR || []).find(p => p && p.idPersonnage === id) || null) : null;
    const proprio = typeof window.proprietaireDeLaCarte === "function" ? window.proprietaireDeLaCarte(idCarte) : null;
    if (proprio) return parId(proprio);
    const fiche = document.getElementById("fenetre-fiche-perso");
    const champ = document.getElementById("champ-id-personnage");
    if (fiche && fiche.style.display !== "none" && champ && champ.value) return parId(champ.value);
    return (window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO] || null;
};

// =========================================================================
//  L'ÉNERGIE DU HÉROS SOUS LA CARTE (combat)
// =========================================================================
//  Quand on choisit une compétence à jouer, la jauge d'énergie du héros
//  s'affiche sous la carte : l'énergie actuelle, et en rouge clignotant ce que
//  la carte (et le trajet déjà tracé) va coûter, avec le chiffre qui restera.
//  Pour le repos long, l'encart du repos prend la place de la carte, et la même
//  jauge montre en vert clignotant l'énergie regagnée.
window.energieHerosApercu = function(perso) {
    if (!perso) return null;
    const max = typeof window.fatigueMaxCombattant === "function" ? window.fatigueMaxCombattant(perso) : 100;
    const actuelle = perso.fatigueActuelle !== undefined ? (parseInt(perso.fatigueActuelle) || 0) : max;
    return { max: Math.max(1, max), actuelle: Math.max(0, Math.min(actuelle, max)) };
};

// Ce que le repos long rend, avec la règle du cerveau (reposLongDuTour) : le
// rendement propre au combattant (Repos_Long, en %) ou 35 % de sa jauge, sans
// dépasser le plein.
window.gainReposLong = function(perso) {
    const e = window.energieHerosApercu(perso);
    if (!e) return 0;
    const pct = parseFloat((perso.stats && perso.stats.Repos_Long) || perso.Repos_Long) || 0;
    let taux = pct > 0 ? pct / 100 : 0.35;
    // Les blessures (blessures.js) : Lésion d'un organe (15 %), Côtes fêlées (−10).
    const atout = typeof window.atoutRace === "function" ? (window.atoutRace(perso) || {}) : {};
    if ((Number(atout.reposLongTaux) || 0) > 0) taux = Math.min(taux, atout.reposLongTaux / 100);
    const brut = Math.max(0, Math.floor(e.max * taux) - (Number(atout.reposLongMoins) || 0));
    return Math.max(0, Math.min(e.max - e.actuelle, brut));
};

// La jauge : `delta` négatif = une dépense (rouge), positif = un gain (vert).
window.htmlJaugeEnergieApercu = function(e, delta) {
    const pct = (v) => Math.max(0, Math.min(100, (v / e.max) * 100)).toFixed(2);
    const apres = e.actuelle + delta;
    const manque = apres < 0 ? -apres : 0;
    const resteAffiche = Math.max(0, Math.min(e.max, apres));
    const gain = delta > 0;
    const base = gain ? e.actuelle : resteAffiche;              // la partie qui reste pleine
    const largeurDelta = Math.abs((gain ? resteAffiche : e.actuelle) - base);
    return `
        <div class="jauge-energie-apercu${gain ? " gain" : " perte"}${manque ? " insuffisante" : ""}">
            <div class="jauge-energie-libelle">
                <span>⚡ Énergie <b>${e.actuelle}</b></span>
                <span class="jauge-energie-fleche">→ <b class="jauge-energie-apres">${resteAffiche}</b><small>/ ${e.max}</small>${manque ? ` <em>(il manque ${manque})</em>` : ""}</span>
            </div>
            <div class="jauge-energie-barre">
                <div class="jauge-energie-pleine" style="width: ${pct(base)}%"></div>
                <div class="jauge-energie-delta" style="left: ${pct(base)}%; width: ${pct(largeurDelta)}%"></div>
            </div>
        </div>`;
};

// L'encart du repos long, à la place de la carte.
window.afficherApercuReposLong = function(perso) {
    const conteneur = document.getElementById("apercu-carte-hd-competence");
    const fenetreCombat = document.getElementById("fenetre-combat");
    const e = window.energieHerosApercu(perso);
    if (!conteneur || !fenetreCombat || !e) return;
    if (conteneur.parentNode !== fenetreCombat) fenetreCombat.appendChild(conteneur);
    const gain = window.gainReposLong(perso);
    const atoutRepos = typeof window.atoutRace === "function" ? (window.atoutRace(perso) || {}) : {};
    const pct = Math.min(parseFloat((perso.stats && perso.stats.Repos_Long) || perso.Repos_Long) || 35,
                         (Number(atoutRepos.reposLongTaux) || 0) > 0 ? Number(atoutRepos.reposLongTaux) : Infinity);
    conteneur.dataset.cardId = "REPOS_LONG";
    conteneur.dataset.locked = "false";
    conteneur.innerHTML = `
        <div class="encart-repos-long">
            <div class="encart-repos-titre">🌙 Repos long</div>
            <div class="encart-repos-texte">${gain > 0
                ? `Tu reprends ton souffle : <b>+${gain}</b> d'énergie <small>(${pct} % de ta jauge)</small>.`
                : `Ton énergie est déjà pleine : le repos n'en rendra pas.`}</div>
        </div>
        ${window.htmlJaugeEnergieApercu(e, gain)}`;
    Object.assign(conteneur.style, { zIndex: "15", pointerEvents: "auto", top: "15vh", left: APERCU_CARTE_X,
                                     transform: "none", width: "340px", height: "150px", display: "block", opacity: "1" });
};

// CE QUE LA CARTE DEMANDE EN MAIN, en clair : le type choisi à la Forge
// (« Arme légère CAC », « Magie »…), dit comme un joueur le dirait. Rien pour
// une carte sans type (« Non spécifié », vide).
const LIBELLES_ARMES_CARTE = {
    "Arme légère CAC": "🗡️ Arme légère", "Arme lourde CAC": "🪓 Arme lourde",
    "Arme polyvalente": "⚔️ Arme polyvalente", "Arme légère Distance": "🏹 Arme à distance",
    "Magie": "✨ Magie", "Sans arme / Arme rp": "✊ Sans arme"
};
window.libelleArmeCarte = function(arme) {
    const a = String(arme || "").trim();
    if (!a || a === "Non spécifié") return "";
    return LIBELLES_ARMES_CARTE[a]
        || a.replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
};

window.afficherApercuCarteHD = function(idCarte, isLocked = false) {
    let conteneurCarte = document.getElementById("apercu-carte-hd-competence");
    
    if (!conteneurCarte) {
        conteneurCarte = document.createElement("div");
        conteneurCarte.id = "apercu-carte-hd-competence";
        // NOUVEAU : Transition super fluide sur Left
        conteneurCarte.style.cssText = "position: fixed; border-radius: 12px; box-shadow: 0px 20px 40px rgba(0,0,0,0.9); transition: left 0.4s cubic-bezier(0.25, 0.8, 0.25, 1), opacity 0.3s ease; display: none; opacity: 0; pointer-events: auto;";
        document.body.appendChild(conteneurCarte);

        const style = document.createElement("style");
        style.innerHTML = `
            #apercu-carte-hd-competence .zone-effets::-webkit-scrollbar { width: 4px; }
            #apercu-carte-hd-competence .zone-effets::-webkit-scrollbar-track { background: transparent; }
            #apercu-carte-hd-competence .zone-effets::-webkit-scrollbar-thumb { background: rgba(232, 213, 165, 0.3); border-radius: 4px; }
        `;
        document.head.appendChild(style);
    }

    const isCombatMode = document.getElementById("fenetre-combat")?.style.display === "block";
    const currentDisplayedId = conteneurCarte.dataset.cardId;
    
    // CHANGEMENT DE COUCHE.
    //
    // La carte était accrochée au panneau latéral gauche, et son z-index de 100
    // était un leurre : le panneau est lui-même à 10, il ouvre son propre
    // contexte d'empilement, et rien de ce qu'il contient ne peut monter
    // au-dessus du volet des compétences (14). La carte passait donc SOUS les
    // bannières quoi qu'on écrive dessus.
    //
    // Elle est maintenant accrochée à la fenêtre de combat elle-même, au même
    // niveau que le volet, avec 15 pour passer juste devant lui — et toujours
    // derrière l'annonce de tour et le menu de développement, qui doivent
    // continuer de la recouvrir.
    if (isCombatMode) {
        const fenetreCombat = document.getElementById("fenetre-combat");
        if (fenetreCombat && conteneurCarte.parentNode !== fenetreCombat) fenetreCombat.appendChild(conteneurCarte);

        conteneurCarte.style.zIndex = "15";
        conteneurCarte.style.pointerEvents = "auto";
        
        // Si on change de carte en mode Aperçu
        if (currentDisplayedId && currentDisplayedId !== idCarte && conteneurCarte.style.opacity === "1" && !isLocked) {
            conteneurCarte.style.left = APERCU_CARTE_X_CACHE;
            conteneurCarte.style.opacity = "0";
            setTimeout(() => { window.afficherApercuCarteHD(idCarte, isLocked); }, 300);
            return;
        }
    } else {
        if (conteneurCarte.parentNode !== document.body) document.body.appendChild(conteneurCarte);
        conteneurCarte.style.zIndex = "9999";
    }

    // Mémorise l'état actuel
    conteneurCarte.dataset.cardId = idCarte;
    conteneurCarte.dataset.locked = isLocked ? "true" : "false";

    // LE DERNIER RETOUR MUET DE LA CHAÎNE, et il est sur le chemin du bouton
    // « Appliquer » — le SEUL par lequel un joueur lance sa carte pendant son
    // tour. COMPETENCES_CACHE ne contient que le deck du héros AFFICHÉ dans le
    // panneau : dès qu'on regarde un autre personnage, ou qu'un rendu arrive
    // avant que le deck ne soit chargé, la carte du tour n'y est plus. La
    // fonction rendait alors la main sans un mot, le bouton n'apparaissait
    // jamais, et le joueur cliquait dans le vide devant un plateau figé.
    //
    // On va donc la chercher là où elle est de toute façon : le cache global,
    // rangé par personnage. Et si elle n'y est vraiment pas, on le DIT.
    let data = window.COMPETENCES_CACHE[idCarte];
    if (!data) {
        const global = window.CACHE_COMPETENCES_GLOBAL || {};
        for (const idPerso of Object.keys(global)) {
            if (global[idPerso] && global[idPerso][idCarte]) { data = global[idPerso][idCarte]; break; }
        }
        if (data) window.COMPETENCES_CACHE[idCarte] = data;
    }
    // Une technique de classe n'est dans aucun deck : elle se fabrique.
    if (!data && typeof window.carteTechniqueClasse === "function") {
        data = window.carteTechniqueClasse(idCarte);
        if (data) window.COMPETENCES_CACHE[idCarte] = data;
    }
    if (!data) {
        if (typeof window.tracerCombat === "function") {
            window.tracerCombat("💣", `technique ${idCarte} introuvable`,
                                "aucune carte à afficher — le bouton Appliquer ne peut pas exister");
        }
        return;
    }
    window.CARTE_EN_APERCU = idCarte;

    const titre = data.Nom || "Inconnue";
    const initiative = data.Initiative || 0;
    // LE TYPE D'ARME, en petit sous le titre (Nico, v237 : « arme légère,
    // magie, etc. »).
    const armeDeLaCarte = window.libelleArmeCarte(data.Arme);
    // Le coût affiché est celui que CE porteur paiera (une blessure peut
    // l'alourdir : coutFatigueCarte, moteur_effets.js).
    const porteurCout = typeof window.porteurPourApercu === "function"
        ? window.porteurPourApercu(idCarte) : ((window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO] || null);
    const fatigue = (typeof window.coutFatigueCarte === "function" && porteurCout)
        ? window.coutFatigueCarte(data, porteurCout) : (data.Fatigue || 0);
    const effets = data.Effets_Compiles || [];

    let allZoneHexes = [];
    let hasDist = false; 

    if (data.Composants && data.Composants.actions) {
        data.Composants.actions.forEach(act => {
            if (act.zoneHexes && act.zoneHexes.length > 0) {
                allZoneHexes = act.zoneHexes;
            }
        });
    }

    let htmlEffets = "";
    let htmlZoneAbsolue = "";

    // LA PORTÉE RÉELLE DE CETTE CARTE, POUR CE PORTEUR-LÀ.
    //
    // Elle est calculée une fois ici, et elle sert à DEUX choses plus bas :
    // réécrire la ligne « Distance » de la carte avec ce qu'elle vaut vraiment
    // (l'arme et l'atout de peuple compris), et, s'il n'y a pas de ligne de
    // Distance alors que la carte porte loin, en ajouter une dans le même
    // format. Une seule ligne, un seul nombre : il n'y a plus la ligne bleue
    // qui annonçait la portée vraie à côté de la ligne qui annonçait l'autre.
    // LA PORTÉE QUE L'ARME DONNE EST CELLE DU PROPRIÉTAIRE DE LA CARTE. Elle se
    // calculait toujours avec le héros de CE poste : un joueur à l'arc voyait
    // une Distance sur les cartes d'un autre personnage qui n'en ont pas.
    const lanceurDeLaCarte = typeof window.porteurPourApercu === "function"
        ? window.porteurPourApercu(idCarte)
        : ((window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO] || null);
    const porteeVraie = typeof window.distanceAAfficher === "function"
        ? window.distanceAAfficher(data, lanceurDeLaCarte) : null;
    const reecrireDistance = (texte) => (porteeVraie && typeof window.texteDistanceReelle === "function")
        ? window.texteDistanceReelle(texte, porteeVraie) : texte;

    // LE FORMAT D'UNE LIGNE D'EFFET, À UN SEUL ENDROIT. La ligne de Distance
    // ajoutée doit être indiscernable d'une vraie : elle passe donc par la même
    // fonction, et non par une copie de son HTML qui finirait par diverger.
    const ligneEffetHD = (nom, desc, estMod) => `
                    <div style="${estMod ? "margin-left: 15px; margin-top: 6px;" : "margin-top: 12px;"}">
                        <div class="titre-effet-hd" style="color: ${estMod ? "#c2a878" : "#e8d5a5"}; font-size: 15px; font-weight: bold; text-shadow: 1px 1px 2px black; transition: all 0.3s;">${estMod ? "↳ " : "• "}${nom}</div>
                        <div style="color: #a89f91; font-size: 13px; margin-top: 2px; line-height: 1.3; font-style: italic;">${desc}</div>
                    </div>
                `;

    // Les cartes forgées avant le renommage disent encore « Mots de pouvoirs » :
    // elles s'affichent sous le nom d'aujourd'hui (la surbrillance dorée cherche
    // la ligne par le nom de l'attaque, qui est le nouveau).
    const nomActuel = (t) => typeof window.nomEffetActuel === "function" ? window.nomEffetActuel(t) : t;

    // 🔻 CORRECTION : On encapsule chaque effet dans une div avec un ID précis pour pouvoir le cibler (Surbrillance Dorée)
    effets.forEach((eff, indexEffet) => {
        if (typeof eff === "string") eff = nomActuel(eff);
        else if (eff && typeof eff.nom === "string") eff = { ...eff, nom: nomActuel(eff.nom) };
        let textToCheck = typeof eff === 'string' ? eff : eff.nom;
        const estLigneDistance = (textToCheck || "").includes("Distance");
        if (estLigneDistance) hasDist = true;

        if (typeof eff === 'string' && eff.includes("Initiative +")) return;
        if (typeof eff === 'object' && eff.nom === "Initiative +") return;

        let content = "";

        if (typeof eff === 'string') {
            if (eff.includes("Zone")) {
            } else if (eff.startsWith("  ↳")) {
                content = `<div style="margin-left: 20px; color: #a89f91; font-size: 13px; padding: 2px 0;">${estLigneDistance ? reecrireDistance(eff) : eff}</div>`;
            } else {
                content = `<div style="margin-top: 8px; color: #e8d5a5; font-size: 15px; font-weight: bold;">${estLigneDistance ? reecrireDistance(eff) : eff}</div>`;
            }
        } 
        else {
            if (eff.isZone) {
            } else {
                content = ligneEffetHD(eff.nom,
                                       estLigneDistance ? reecrireDistance(eff.desc) : eff.desc,
                                       eff.isMod);
            }
        }
        
        // On englobe le contenu avec l'ID
        if (content !== "") {
            htmlEffets += `<div id="effet-hd-ligne-${indexEffet}" style="transition: all 0.3s ease;">${content}</div>`;
        }
    });

    // AUCUNE LIGNE DE DISTANCE, ET POURTANT LA CARTE PORTE LOIN.
    //
    // C'est l'arme qui le fait : une arme à distance donne une portée de base à
    // CHAQUE technique de son porteur, et une carte écrite au corps à corps
    // devient un tir — avec tout ce que ça implique, elle atteint plus loin et
    // elle perd trente pour cent au contact. La carte n'en disait pas un mot.
    //
    // On l'ajoute donc, en tête, AVEC LA MÊME FABRIQUE DE LIGNE que les vraies :
    // même puce, mêmes couleurs, même formulation prise dans la base. Elle n'a
    // pas d'identifiant `effet-hd-ligne-N`, et c'est voulu — ces identifiants
    // numérotent les effets réels de la carte, que la surbrillance dorée met en
    // valeur un par un pendant la résolution.
    if (porteeVraie && !hasDist) {
        htmlEffets = ligneEffetHD("Distance", reecrireDistance(window.gabaritTexteDistance()), false)
                   + htmlEffets;
    }

    // LA SURPUISSANCE (app.js) : une technique de 70 de fatigue ou plus frappe
    // et soigne plus fort. Dite sur la carte, dans le format des autres lignes,
    // et calculée à l'affichage : une carte forgée avant la règle la montre aussi.
    // Une carte étalée pèse sa fatigue d'avant l'étalement (fatigueDeSurpuissance, v241).
    // (La puissance se lit sur la carte, comme au combat : jamais sur ce
    // qu'une blessure ajoute au prix.)
    const fatigueCarte = Number(data.Fatigue) || fatigue;
    const puissance = typeof window.fatigueDeSurpuissance === "function"
        ? window.fatigueDeSurpuissance(data, porteurCout) : fatigueCarte;
    // (v362) LE MAUDIT : ses sorts offensifs n'ont pas la surpuissance classique ;
    // la Magie du sang leur donne ×1,2 (contre 10 % du coût en PV).
    const atoutsPorteur = (porteurCout && typeof window.atoutRace === "function") ? (window.atoutRace(porteurCout) || {}) : {};
    if (porteurCout && porteurCout.estMonstre) {
        // (v675) Nico : « les monstres n'ont pas Surpuissance ».
    } else if (atoutsPorteur.sansSurpuissanceOffensive) {
        if (atoutsPorteur.magieDuSang && typeof window.carteAMagieDuSang === "function" && window.carteAMagieDuSang(data)) {
            htmlEffets += `<div class="ligne-surpuissance">${ligneEffetHD("Magie du sang ×1,2",
                `Ses attaques offensives ×1,2 ; au lancement, ${Math.ceil(fatigueCarte * 0.1)} PV (10 % de ${fatigueCarte})`, false)}</div>`;
        }
    } else {
    const surpuissance = typeof window.texteSurpuissance === "function" ? window.texteSurpuissance(puissance) : "";
    // (v427) et ce qu'elle donne aux effets à chance (« effets +5 % (max +5 %) »).
    const surpEffetsCarte = typeof window.texteSurpuissanceEffets === "function" ? window.texteSurpuissanceEffets(puissance, porteurCout) : "";
    if (surpuissance) {
        htmlEffets += `<div class="ligne-surpuissance">${ligneEffetHD("Surpuissance " + surpuissance,
            `Dégâts et soins ${surpuissance}${surpEffetsCarte ? ", " + surpEffetsCarte : ""} (technique à ${fatigueCarte} de fatigue${puissance > fatigueCarte ? `, ${puissance} avant l'étalement` : ""})`, false)}</div>`;
    }
    }

    // NOUVEAU : Dessin avec Bounding Box Dynamique (Rognage auto)
    if (allZoneHexes.length > 0) {
        let svgPolygons = "";
        const hexRadius = 11;
        const cx = 60;
        const cy = 60;
        
        // Variables pour tracker les dimensions exactes du dessin
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        
        for (let q = -2; q <= 2; q++) {
            let r1 = Math.max(-2, -q - 2);
            let r2 = Math.min(2, -q + 2);
            for (let r = r1; r <= r2; r++) {
                const isCenter = (q === 0 && r === 0);
                const isPlayer = isCenter && !hasDist;
                const isSelected = allZoneHexes.some(h => h.q === q && h.r === r);

                if (!isSelected && !isPlayer) continue;

                // MÊME GÉOMÉTRIE QUE LA MAP DE COMBAT (Plateau.js, hexToPixel) :
                // hexagones à bord plat en haut. La zone dessinée ici a donc
                // exactement la forme qu'elle aura sur le plateau.
                const x = cx + hexRadius * 1.5 * q;
                const y = cy + hexRadius * Math.sqrt(3) * (r + q / 2.0);

                let fillColor = "rgba(255, 76, 76, 0.8)";
                if (isPlayer && !isSelected) {
                    fillColor = "rgba(150, 150, 150, 0.8)";
                }

                let points = "";
                for(let i=0; i<6; i++) {
                    let angle = Math.PI / 3 * i;          // coins à 0°, 60°… : bord plat en haut
                    let px = x + hexRadius * Math.cos(angle);
                    let py = y + hexRadius * Math.sin(angle);
                    points += `${px},${py} `;
                    
                    // On met à jour les frontières extrêmes de notre dessin
                    minX = Math.min(minX, px);
                    maxX = Math.max(maxX, px);
                    minY = Math.min(minY, py);
                    maxY = Math.max(maxY, py);
                }
                
                svgPolygons += `<polygon points="${points.trim()}" fill="${fillColor}" stroke="#ffffff" stroke-width="1.5" />`;
            }
        }
        
        // Si on a dessiné quelque chose, on génère le SVG aux dimensions exactes
        if (minX !== Infinity) {
            let padding = 3; // Marge pour ne pas couper la bordure blanche
            let viewBoxWidth = maxX - minX + (padding * 2);
            let viewBoxHeight = maxY - minY + (padding * 2);
            
            htmlZoneAbsolue = `
                <div style="position: absolute; bottom: 18px; right: 15px; z-index: 10; filter: drop-shadow(0px 5px 10px rgba(0,0,0,0.9)); pointer-events: none;">
                    <svg width="${viewBoxWidth}" height="${viewBoxHeight}" viewBox="${minX - padding} ${minY - padding} ${viewBoxWidth} ${viewBoxHeight}">
                        ${svgPolygons}
                    </svg>
                </div>
            `;
        }
    }

    // NOUVEAU : VÉRIFICATION DE LA FATIGUE POUR LA CARTE HD
    let estEpuise = false;
    if (isCombatMode && window.COMBAT_PERSOS_JOUEUR && window.COMBAT_INDEX_PERSO !== undefined) {
        const persoActuel = window.COMBAT_PERSOS_JOUEUR[window.COMBAT_INDEX_PERSO];
        if (persoActuel) {
            const fatigueMax = window.fatigueMaxCombattant(persoActuel);
            // (Retour arrière de l'Oracle : le repos à venir compte déjà.)
            const fatiguePerso = (persoActuel.fatigueActuelle !== undefined ? parseInt(persoActuel.fatigueActuelle) : fatigueMax)
                + (typeof window.bonusRetourArriere === "function" ? window.bonusRetourArriere(persoActuel) : 0)
                // (v347) La réserve d'une technique maintenue est bloquée.
                - (typeof window.reserveMaintenueBloquee === "function" ? window.reserveMaintenueBloquee(persoActuel) : 0);
            // Le trajet déjà tracé mord aussi sur le budget : une carte abordable
            // seule mais pas une fois le déplacement compté doit perdre "Choisir"
            // exactement comme gererClicCarteCombat (combat.js) le décide déjà.
            // (`fatigue` est déjà le coût de CE porteur, blessures comprises.)
            if (parseInt(fatigue) + (window.MOUVEMENT_COUT_TOTAL || 0) > fatiguePerso) {
                estEpuise = true;
            }
        }
    }

    const partieTemp = window.PARTIE_DATA || {};
    const phaseTemp = partieTemp.Phase_Combat || "Preparation";
    const persoActuelTemp = (window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO];

    // Les monstres ne se pilotent pas à la main : leurs cartes s'affichent pour
    // être consultées, mais sans « Choisir ». C'est l'IA de combat qui décidera
    // de ce qu'ils jouent.
    //
    // LA QUESTION PORTE SUR LA CARTE, PAS SUR CE QUI EST AFFICHÉ. Elle se lisait
    // dans le combattant montré par le panneau latéral — une visionneuse où
    // l'IA comme le joueur pouvaient installer une créature, auquel cas
    // COMBAT_PERSOS_JOUEUR devenait [elle]. Le deck affiché, lui, mettait un
    // instant à suivre. Le joueur voyait donc SA carte, la cliquait, et
    // « choisir compétence » restait mort sans un mot : à la table, trois
    // minutes d'attente, jusqu'à ce que l'IA renonce à attendre les joueurs et
    // engage les créatures toute seule. Le panneau n'existe plus ; la question
    // se pose toujours, et elle se pose à la carte.
    //
    // herosPourCarte (combat.js) répond sur la carte elle-même : son
    // propriétaire dans le cache global, s'il est des miens.
    const porteurDeLaCarte = typeof window.herosPourCarte === "function"
        ? window.herosPourCarte(idCarte) : persoActuelTemp;
    const estCarteDeMonstre = !!(porteurDeLaCarte && porteurDeLaCarte.estMonstre);

    // 🔻 CORRECTION 1 : On bloque le choix de la carte si les combats ont commencé !
    //
    // LES DEUX BOUTONS FLOTTANTS SONT PARTIS (refonte du bouton fin de tour) :
    // « Choisir » (retenir la carte pour la manche) et « Appliquer » (démarrer
    // le ciblage) vivent maintenant sur le bouton fin de tour, sous ses images
    // « choisir compétence » et « lancer » (combat.js, actualiserBoutonFinTour).
    // Ce qui reste ici, c'est ce que le bouton ne peut pas dire : POURQUOI la
    // carte ne peut pas être retenue.
    let boutonChoisirHtml = "";
    let choisissable = false;
    if (isCombatMode && !isLocked && !estCarteDeMonstre) {
        if (phaseTemp === "Resolution") {
            boutonChoisirHtml = `
            <div style="position: absolute; bottom: -65px; left: 50%; transform: translateX(-50%); z-index: 5; color: #a89f91; font-family: 'Cinzel', serif; font-size: 16px; font-weight: bold; text-transform: uppercase; white-space: nowrap; text-shadow: 2px 2px 4px black; letter-spacing: 1px;">
                Combat en cours
            </div>`;
        } else if (data.techniqueClasse && typeof window.techniqueClasseUtilisee === "function"
                   && window.techniqueClasseUtilisee(porteurDeLaCarte, idCarte)) {
            boutonChoisirHtml = `
            <div style="position: absolute; bottom: -65px; left: 50%; transform: translateX(-50%); z-index: 5; color: #a89f91; font-family: 'Cinzel', serif; font-size: 16px; font-weight: bold; text-transform: uppercase; white-space: nowrap; text-shadow: 2px 2px 4px black; letter-spacing: 1px;">
                ${((window.TECHNIQUES_CLASSE || {})[idCarte] || {}).reutilisable ? "Totems déjà sur le terrain" : "Déjà utilisée ce combat"}
            </div>`;
        } else if (estEpuise) {
            boutonChoisirHtml = `
            <div style="position: absolute; bottom: -65px; left: 50%; transform: translateX(-50%); z-index: 5; color: #ff4c4c; font-family: 'Cinzel', serif; font-size: 16px; font-weight: bold; text-transform: uppercase; white-space: nowrap; text-shadow: 2px 2px 4px black; letter-spacing: 1px;">
                Énergie Insuffisante
            </div>`;
        } else {
            choisissable = true;
        }
    }

    // Ce que le bouton fin de tour a besoin de savoir : quelle carte est sous
    // les yeux du joueur, et s'il peut la retenir pour la manche.
    window.CARTE_APERCU = { idCarte, choisissable };

    // L'ÉNERGIE DU HÉROS SOUS LA CARTE, pendant qu'il choisit : ce que la carte
    // et le trajet déjà tracé vont coûter clignote en rouge, et le chiffre dit
    // ce qui restera.
    let jaugeEnergieHtml = "";
    if (isCombatMode && !isLocked && !estCarteDeMonstre && phaseTemp !== "Resolution") {
        const heros = (porteurDeLaCarte && !porteurDeLaCarte.estMonstre) ? porteurDeLaCarte : persoActuelTemp;
        const energie = window.energieHerosApercu(heros);
        // Retour arrière : la jauge part de l'énergie APRÈS le repos.
        const bonusRA = (energie && typeof window.bonusRetourArriere === "function") ? window.bonusRetourArriere(heros) : 0;
        if (energie && bonusRA > 0) energie.actuelle = Math.min(energie.max, energie.actuelle + bonusRA);
        // (v347) La réserve d'une technique maintenue est bloquée : la jauge part sans elle.
        const reserveBloquee = (energie && typeof window.reserveMaintenueBloquee === "function") ? window.reserveMaintenueBloquee(heros) : 0;
        if (energie && reserveBloquee > 0) energie.actuelle = Math.max(0, energie.actuelle - reserveBloquee);
        if (energie) {
            const cout = (parseInt(fatigue) || 0) + (window.MOUVEMENT_COUT_TOTAL || 0);
            jaugeEnergieHtml = window.htmlJaugeEnergieApercu(energie, -cout);
            // Le message (« Énergie insuffisante »…) descend sous la jauge.
            boutonChoisirHtml = boutonChoisirHtml.replace("bottom: -65px", "bottom: -98px");
        }
    }

    conteneurCarte.innerHTML = `
        <!-- COUCHE 1 : FOND DE COULEUR -->
        <div style="position: absolute; top: 12px; left: 12px; right: 12px; bottom: 12px; background-color: ${window.COULEUR_PERSO_COURANT}; border-radius: 8px; z-index: 1;"></div>
        
        <!-- COUCHE 1 bis : L'ILLUSTRATION DE LA TECHNIQUE (illustration_competence.js) -->
        ${typeof window.htmlIllustrationCarte === "function" ? window.htmlIllustrationCarte(data) : ""}

        <!-- COUCHE 2 : L'IMAGE DE LA CARTE (CONSERVÉE PROPREMENT) -->
        <img src="${globalThis.IMAGES.url("img:competance_carte_vy8omh.png")}" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 2; pointer-events: none;">
        
        <!-- COUCHE 3 : LES DONNÉES -->
        <div class="titre-auto-reduit" data-taille-max="16" style="position: absolute; top: 18px; left: 50px; right: 80px; text-align: center; font-family: 'Cinzel', serif; font-size: 16px; font-weight: bold; color: #e0d0b0; text-transform: uppercase; text-shadow: 2px 2px 4px black; z-index: 3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none;">
            ${titre}
        </div>
        ${armeDeLaCarte ? `<div class="sous-titre-arme-carte" style="position: absolute; top: 39px; left: 50px; right: 80px; text-align: center; font-family: 'Almendra', serif; font-size: 11.5px; letter-spacing: 0.4px; color: #cdb98f; text-shadow: 1px 1px 2px black; z-index: 3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none;">${armeDeLaCarte}</div>` : ""}

        <div style="position: absolute; top: 7px; right: 9px; width: 75px; height: 72px; display: flex; justify-content: center; align-items: center; padding-left: 8px; box-sizing: border-box; font-family: 'Cinzel', serif; font-size: 34px; font-weight: bold; color: white; text-shadow: 2px 2px 6px black; z-index: 3; pointer-events: none;">
            ${initiative}
        </div>

        <div style="position: absolute; top: 50.7%; left: 50%; transform: translate(-50%, -50%); font-family: 'Cinzel', serif; font-size: 20px; font-weight: bold; color: #ff8b8b; text-shadow: 1px 1px 4px black; z-index: 3; pointer-events: none;">
            ${fatigue}
        </div>

        <div class="zone-effets" style="position: absolute; top: 54%; left: 16%; right: 8%; bottom: 6%; z-index: 3; overflow-y: auto; font-family: 'Almendra', serif; display: flex; flex-direction: column; justify-content: flex-start;">
            <div style="flex-grow: 1;">
                ${htmlEffets}
            </div>
        </div>

        <!-- COUCHE 4 : LA ZONE FLOTTANTE -->
        ${htmlZoneAbsolue}

        ${jaugeEnergieHtml}

        ${boutonChoisirHtml}
    `;

    conteneurCarte.style.display = "block";
    // Le titre se mesure une fois la carte affichée : avant, elle a une largeur nulle.
    window.ajusterTitresBannieres(conteneurCarte);
    
    if (isCombatMode) {
        if (conteneurCarte.style.opacity === "0" || conteneurCarte.style.top !== "15vh") {
            conteneurCarte.style.top = "15vh";
            conteneurCarte.style.left = APERCU_CARTE_X; // Apparait à droite du volet
            conteneurCarte.style.transform = "none";
            void conteneurCarte.offsetWidth; 
        }
        // Toujours la taille d'une carte : l'encart du repos long, plus petit,
        // a pu occuper le même cadre juste avant.
        conteneurCarte.style.width = "340px";
        conteneurCarte.style.height = "476px";
        // Retenue ou simplement survolée, elle ne bouge plus : autrefois la
        // carte choisie glissait à 20 px pour venir couvrir les bannières, ce
        // qui n'a plus de sens maintenant que le volet se referme tout seul dès
        // qu'une carte est retenue.
        conteneurCarte.style.left = APERCU_CARTE_X;
        conteneurCarte.style.opacity = "1";
    } else {
        // Positionnement Fiche Perso (Centré)
        conteneurCarte.style.top = "50%";
        conteneurCarte.style.left = "59vw";
        conteneurCarte.style.transform = "translateY(-50%)";
        conteneurCarte.style.width = "340px";
        conteneurCarte.style.height = "476px";
        void conteneurCarte.offsetWidth;
        conteneurCarte.style.opacity = "1";
    }

    // La carte vient de s'ouvrir : le bouton fin de tour doit passer en
    // « choisir compétence » (ou rester éteint si elle n'est pas retenable).
    if (typeof window.actualiserBoutonFinTour === "function") window.actualiserBoutonFinTour();
};

window.masquerApercuCarteHD = function(force = false) {
    const conteneurCarte = document.getElementById("apercu-carte-hd-competence");
    if (conteneurCarte) {

        // Bloque la disparition si la carte est verrouillée par un choix
        if (!force && conteneurCarte.dataset.locked === "true") {
            return;
        }

        // Plus de carte sous les yeux : le bouton fin de tour n'a plus rien à
        // retenir pour la manche.
        window.CARTE_APERCU = null;
        if (typeof window.actualiserBoutonFinTour === "function") window.actualiserBoutonFinTour();

        const isCombatMode = document.getElementById("fenetre-combat")?.style.display === "block";
        
        if (isCombatMode) {
            conteneurCarte.style.left = APERCU_CARTE_X_CACHE; // Glisse en se cachant
            conteneurCarte.style.opacity = "0";

            setTimeout(() => {
                if (conteneurCarte.style.opacity === "0") {
                    conteneurCarte.style.display = "none";
                }
            }, 400); 
        } else {
            conteneurCarte.style.display = "none";
            conteneurCarte.style.opacity = "0";
            conteneurCarte.style.left = "59vw";
            conteneurCarte.style.top = "50%";
            conteneurCarte.style.transform = "translateY(-50%)";
        }
        
        conteneurCarte.dataset.cardId = ""; 
        conteneurCarte.dataset.locked = "false";
    }
    
    window.CARTE_EN_APERCU = null;
    document.querySelectorAll('.banniere-carte').forEach(el => el.style.filter = "none");
};

// (v512) LA NOUVELLE COMPÉTENCE PART AU COMBAT S'IL RESTE UNE PLACE (le deck du héros, Deck_Equipe).
window.memoriserSiPlace = async function(idPerso, idComp, arme) {
    const fiches = [window.PERSOS_PARTIE, window.PERSOS_JOUEURS_PARTIE].map(l => (l || []).find(x => x && x.idPersonnage === idPerso)).filter(Boolean);
    const h = fiches[0];
    if (!h || !idComp) return false;
    const deck = Array.isArray(h.deckEquipe) ? h.deckEquipe.slice() : (window.ID_PERSONNAGE_DECK === idPerso ? (window.CARTES_SELECTIONNEES || []).slice() : []);
    const max = typeof window.competencesMaxCombattant === "function" ? window.competencesMaxCombattant(h) : 0;
    if (deck.includes(idComp) || deck.length >= max) return false;
    if (typeof window.raisonBlocageCarte === "function" && window.raisonBlocageCarte(h, arme, idComp)) return false;
    deck.push(idComp);
    await updateDoc(doc(db, "Personnages", idPerso), { Deck_Equipe: deck });
    fiches.forEach(f => { f.deckEquipe = deck.slice(); });
    if (window.ID_PERSONNAGE_DECK === idPerso) window.CARTES_SELECTIONNEES = deck.slice();
    return true;
};
window.basculerSelectionCarte = async function(idCarte) {
    const elementBanniere = document.getElementById(`ui-carte-${idCarte}`);
    const elementCadre = document.getElementById(`cadre-carte-${idCarte}`);
    const compteurAffichage = document.getElementById("compteur-cartes-actuel");

    if (!elementBanniere || !elementCadre) return;

    let indexDansSelection = window.CARTES_SELECTIONNEES.indexOf(idCarte);

    if (indexDansSelection > -1) {
        // ACTION : RETIRER LA CARTE
        window.CARTES_SELECTIONNEES.splice(indexDansSelection, 1);
        elementBanniere.dataset.selectionnee = "false";
        elementBanniere.style.transform = "translateX(0px)";
        elementCadre.style.backgroundImage = `url('${IMAGE_CADRE_NORMAL}')`;
    } else {
        // ACTION : AJOUTER LA CARTE — pas si l'arme en main l'empêche.
        if (elementBanniere.dataset.bloqueeArme === "true") {
            let msgArme = document.getElementById("erreur-deck-arme");
            if (!msgArme) {
                msgArme = document.createElement("div");
                msgArme.id = "erreur-deck-arme";
                msgArme.style.cssText = "position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: rgba(40, 10, 10, 0.95); color: #e8d5a5; padding: 20px 34px; border: 2px solid #ff4c4c; border-radius: 12px; font-weight: bold; font-size: 20px; text-shadow: 0 0 10px red; box-shadow: 0 0 40px rgba(255, 0, 0, 0.9); z-index: 2000; text-align: center; pointer-events: none; opacity: 0; transition: opacity 0.3s ease; max-width: 80vw;";
                document.body.appendChild(msgArme);
            }
            const raison = (elementBanniere.querySelector("[title]") || {}).title || "L'arme en main ne permet pas cette technique.";
            msgArme.innerHTML = `Arme inadaptée<br><span style="font-size: 15px; color: #e8d5a5;">${raison}</span>`;
            msgArme.style.opacity = "1";
            setTimeout(() => { if (msgArme) msgArme.style.opacity = "0"; }, 2500);
            elementBanniere.style.transform = "translateX(-5px)";
            setTimeout(() => elementBanniere.style.transform = "translateX(5px)", 50);
            setTimeout(() => elementBanniere.style.transform = "translateX(0px)", 100);
            return;
        }
        if (window.CARTES_SELECTIONNEES.length >= window.CARTES_MAX_PERSO) {
            // Limite Max Atteinte (Message immersif)
            let msgErreur = document.getElementById("erreur-deck-immersif");

            if (!msgErreur) {
                msgErreur = document.createElement("div");
                msgErreur.id = "erreur-deck-immersif";
                msgErreur.style.cssText = "position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: rgba(40, 10, 10, 0.95); color: #e8d5a5; padding: 20px 40px; border: 2px solid #ff4c4c; border-radius: 12px; font-weight: bold; font-size: 22px; text-shadow: 0 0 10px red; box-shadow: 0 0 40px rgba(255, 0, 0, 0.9); z-index: 2000; text-align: center; pointer-events: none; opacity: 0; transition: opacity 0.3s ease; white-space: nowrap;";
                document.body.appendChild(msgErreur);
            }

            msgErreur.innerHTML = `L'esprit est saturé.<br><span style="font-size: 16px; color: #e8d5a5;">Vous ne pouvez retenir que ${window.CARTES_MAX_PERSO} actions.</span>`;
            msgErreur.style.opacity = "1";
            setTimeout(() => { if (msgErreur) msgErreur.style.opacity = "0"; }, 2500);

            // Tremblement de refus
            elementBanniere.style.transform = "translateX(-5px)";
            setTimeout(() => elementBanniere.style.transform = "translateX(5px)", 50);
            setTimeout(() => elementBanniere.style.transform = elementBanniere.dataset.selectionnee === "true" ? "translateX(80px)" : "translateX(0px)", 100); 

            return; 
        }

        window.CARTES_SELECTIONNEES.push(idCarte);
        elementBanniere.dataset.selectionnee = "true";
        elementBanniere.style.transform = "translateX(80px)";
        elementCadre.style.backgroundImage = `url('${IMAGE_CADRE_SELECTIONNE}')`;
    }

    // Mise à jour visuelle du compteur
    if (compteurAffichage) {
        compteurAffichage.innerText = window.CARTES_SELECTIONNEES.length;
        compteurAffichage.style.color = window.CARTES_SELECTIONNEES.length >= window.CARTES_MAX_PERSO ? '#ff4c4c' : '#1b6e3a';
    }

    // Sauvegarde silencieuse Firebase
    if (window.ID_PERSONNAGE_DECK) {
        try {
            await updateDoc(doc(db, "Personnages", window.ID_PERSONNAGE_DECK), {
                Deck_Equipe: window.CARTES_SELECTIONNEES
            });
        } catch (e) {
            console.error("Erreur de synchronisation du deck :", e);
        }
    }
};

// =========================================================================
//  MOTEUR ALGORITHMIQUE : FORGE DE COMPÉTENCES
// =========================================================================

window.forgeState = {
    idPersonnage: null,
    statsPerso: {},
    caracs: {},
    effetsBDD: [],
    actions: [],
    isCapReached: false,
    armePrincipale: null,
    zoneActionIdEnCours: null,
    selectedZoneHexes: [] 
};

const ORDRE_CARACS = ["FORCE", "DEXTÉRITÉ", "CONSTITUTION", "INTELLIGENCE", "SAGESSE", "CHARISME", "AUCUN"];
const ORDRE_MODS = ["FORCE", "DEXTÉRITÉ", "CONSTITUTION", "INTELLIGENCE", "SAGESSE", "CHARISME", "GÉNÉRAL", "AUCUN"];

const LEGACY_TYPE_MAP = {
    Degats: "Action/Global", Soin: "Action/Global", Defense: "Action/Global", Special: "Action/Global",
    Action: "Action/Global", Global: "Action/Global",
    Alteration: "Magique", Deplacement: "Spatial", Portee: "Spatial", Bonus: "Action/Global"
};

// Fonction vitale pour comprendre les virgules de la BDD (ex: 1,5 -> 1.5)
function parseFrenchFloat(val) {
    if (val === undefined || val === null || val === "") return 0;
    const str = String(val).replace(',', '.');
    const parsed = parseFloat(str);
    return isNaN(parsed) ? 0 : parsed;
}

const nombreForge = valeur => String(Math.round(valeur * 100) / 100).replace(".", ",");

// Part du grimoire plafonnée, puis bonus du héros et de l’élément.
// La ligne de création et la description lisent la même chance, même
// quand le texte de la BDD ne contient aucun nombre à remplacer.
function pourcentagesForge(effet, stacks, action) {
    const base = parseFrenchFloat(effet.Pourcent_Base);
    const max = parseFrenchFloat(effet.Pourcent_Max);
    const offert = window.chanceOfferteForge?.(effet, action) || 0;
    const grimoire = max > 0 ? Math.min(max, base * stacks) : base * stacks;
    const bonus = offert + (action && max > 0 && (stacks > 0 || offert > 0)
        ? window.augmentationsMaxForge?.(effet, action) || 0 : 0);
    return { grimoire, bonus, calcP: max > 0 ? Math.min(100, grimoire + bonus) : grimoire + bonus,
        maxAffiche: max > 0 ? Math.min(100, max + bonus) : 0, augMax: max > 0 ? bonus : 0 };
}

// (v427) Nico : « coût en fatigue de l'effet Persistance : une valeur ou un % ».
// Ce que les menus de la Forge écrivent après ⚡ : la fatigue par cran, ou
// « +30 % » (de la carte) quand la Persistance est réglée en pourcentage.
function texteCoutFatigue(eff) {
    const r = (eff && (eff.Nom || "").toLowerCase().includes("persistance") && typeof window.reglagesPersistance === "function")
        ? window.reglagesPersistance(eff) : null;
    if (r && r.coutEnPourcent) return `+${String(r.coutPourcent).replace(".", ",")} %`;
    return String(parseFrenchFloat(eff.Cout_PT) * 5);
}

// Simple garde-fou d'affichage : neutralise les espaces parasites (y compris "&nbsp;" littéral
// et les espaces insécables ou de largeur nulle) qu'un nom saisi en base pourrait traîner.
// ⚠️ Ne pas confondre avec le décalage des titres du Grimoire, longtemps mis sur le dos de ces
// caractères : il venait en réalité du text-align:center de .modale-parchemin-jeu, hérité par
// la liste (voir #forge-menu-caracs dans index.html). Les noms n'y étaient pour rien.
const REGEX_ESPACES_INVISIBLES = new RegExp(
    "[\\u0000-\\u001F\\u007F\\u00A0\\u1680\\u2000-\\u200F\\u2028\\u2029\\u202F\\u205F\\u2060\\u3000\\uFEFF]",
    "g"
);
function nettoyerNomEffet(nom) {
    return (nom || "")
        .replace(/&nbsp;/gi, " ")
        .replace(REGEX_ESPACES_INVISIBLES, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function normalizeForgeType(type, fallback = "Aucun") {
    if (!type) return fallback;
    return LEGACY_TYPE_MAP[type] || type;
}

// La Distorsion mentale (ex-Mots de pouvoir) : les deux noms la désignent
// (app.js, estDistorsionMentale), un grimoire pas encore mis à jour comme une
// carte forgée avant le renommage.
function estDistorsion(nom) {
    if (typeof window.estDistorsionMentale === "function") return window.estDistorsionMentale(nom);
    return /distorsion|pouvoir/i.test(String(nom || ""));
}

// 🔻 FONCTION : Identifie les attaques de base 🔻
function estUneAttaqueDeBase(nom) {
    if (!nom) return false;
    const n = nom.toLowerCase();
    return n.includes("attaque magique") || 
           n.includes("ténèbres") || n.includes("tenebres") ||   // Nécromancien
           n.includes("vampirisme") ||                           // Vampire
           n.includes("attaque légère") || 
           n.includes("attaque legere") || 
           n.includes("attaque lourde") || 
           (typeof window.estDistorsionMentale === "function" ? window.estDistorsionMentale(n) : /distorsion|pouvoir/i.test(n));   // la Distorsion mentale, ex-Mots de pouvoir
}

// UNE SEULE ATTAQUE DE BASE PAR CARTE, l'Attaque Magique comprise. (v668) Nico :
// « ne pas pouvoir rajouter une attaque magique lorsqu'il y en a déjà une ». Une
// carte forgée avant avec deux éléments reste lisible et jouable.
function estAttaqueMagiqueForge(nom) {
    return typeof window.estAttaqueElementaire === "function" && window.estAttaqueElementaire(nom);
}
// Les éléments déjà pris par les Attaques Magiques de la carte (sauf `sauf`,
// celle dont on change justement l'élément).
function elementsPrisSurLaCarte(sauf) {
    return ((window.forgeState && window.forgeState.actions) || [])
        .filter(a => a !== sauf && a.element && estAttaqueMagiqueForge(a.baseEffet && a.baseEffet.Nom))
        .map(a => a.element);
}
// La carte porte-t-elle déjà son attaque de base ?
const attaqueDejaPosee = () => ((window.forgeState && window.forgeState.actions) || [])
    .some(a => estUneAttaqueDeBase(a.baseEffet && a.baseEffet.Nom));

// LA RISTOURNE DE L'ÉTALEMENT : la part étalée du coût est divisée par 1,3
// pour tout le monde (Nico, v237 : « monte à 1,4 pour le Profanateur et 1,3
// pour tout le monde »). Le grimoire peut dire plus (« Cout / 1.5 ») : le plus
// avantageux l'emporte ; il disait 1,2, qui ne vaut plus.
//
// LE PROFANATEUR divise par 1,4 (atout diviseurEtalement, app.js) : le plus
// avantageux des trois l'emporte, pour lui seul.
const DIVISEUR_ETALEMENT = 1.3;
function diviseurEtalement(effet, perso) {
    const m = /\/\s*([\d.,]+)/.exec(String((effet && effet.Cout_PT) || ""));
    const d = m ? parseFloat(m[1].replace(",", ".")) : NaN;
    const base = Math.max(DIVISEUR_ETALEMENT, d > 1 ? d : 0);
    const atout = (perso && typeof window.atoutRace === "function") ? (window.atoutRace(perso) || {}) : {};
    const classe = Number(atout.diviseurEtalement) || 0;
    return Math.max(base, classe);
}
window.diviseurEtalement = diviseurEtalement;

function getMaxStacks(effet) {
    // (v431) Contre et Absorption : 2 crans au plus (25 %, puis 40 %).
    if (["contre", "absorption"].includes(String(effet.Nom || "").toLowerCase().trim())) return 2;
    const pBase = parseFrenchFloat(effet.Pourcent_Base);
    const pMax = parseFrenchFloat(effet.Pourcent_Max);
    const valBase = parseFrenchFloat(effet.Valeur);

    if (pBase > 0 && pMax > 0) return Math.floor(pMax / pBase);
    if (valBase > 0 && pMax > 0) return Math.floor(pMax / valBase);
    if (pMax > 0 && pBase === 0 && valBase === 0) return Math.floor(pMax);

    if (["Persistance terrain", "Durée +", "Durée étalement dégâts", "DOT", "Illusion", "Magie du sang"].includes(effet.Nom)) return 1;
    if (effet.Nom === "Initiative +") return 6;
    if (effet.Nom === "Zone") return 15;
    return 25;
}

// Remplacement intelligent dans le texte selon les valeurs BDD en temps réel
// L'atout de portée du personnage pour qui la carte est forgée, s'il s'applique
// à CETTE action : la règle du magique est celle du moteur (window.actionEstMagique),
// pour que la carte n'annonce jamais une portée que le sort n'aura pas.
function bonusPorteeDeRace(action) {
    if (!action || typeof window.bonusPorteeMagique !== "function") return 0;
    const nomBase = action.baseEffet ? action.baseEffet.Nom : "";
    return window.bonusPorteeMagique(
        window.forgeState.statsPerso,
        window.actionEstMagique(nomBase),
        true /* on est justement en train d'afficher l'effet Distance */);
}

// "action" est facultatif : quand il est fourni (une carte en construction ou
// affichée), la portée tient compte de l'atout de race du personnage — l'Ondari
// voit donc dans la Forge la portée que son sort aura vraiment en combat.
function formatterTexteEffet(effet, stacks, action) {
    // L'Étalement dit son vrai nombre de tours, ⏳ compris : c'est le diviseur.
    const nomEtal = (effet.Nom || "").toLowerCase().trim();
    if (nomEtal === "dot" || nomEtal.includes("étalement") || nomEtal.includes("etalement")) {
        const crans = parseFrenchFloat(((action && action.modsDuree) || {})[effet.id]);
        const tours = Math.max(2, Math.round(parseFrenchFloat(effet.Tours) || 2) + Math.round(crans));
        return `Dégâts ou soins divisés par ${tours} : rien au lancement, une part à chaque fin de manche pendant ${tours} tours.`;
    }
    // (v431) Contre et Absorption : 25 % au 1er cran, 40 % au 2e, sur les dégâts subis
    // après l'armure (ou la résistance magique) ; plus rien d'annulé.
    const nomCA = nomEtal;
    if (nomCA === "contre" || nomCA === "absorption") {
        const part = [25, 40][Math.min(2, Math.max(1, Math.round(stacks) || 1)) - 1];
        return nomCA === "contre"
            ? `Renvoie ${part}% des dégâts physiques subis (après l'armure) à l'attaquant. Dure 2 tours.`
            : `Soigne de ${part}% des dégâts magiques subis (après la résistance magique). Dure 2 tours.`;
    }
    let texte = effet.Effet_Base || "";
    const val = parseFrenchFloat(effet.Valeur);
    const pBase = parseFrenchFloat(effet.Pourcent_Base);
    const pMax = parseFrenchFloat(effet.Pourcent_Max);

    // 1. Remplacement du % de base et du Max
    if (pBase > 0) {
        const { calcP, maxAffiche, augMax } = pourcentagesForge(effet, stacks, action);
        const ecrireP = (v) => String(Math.round(v * 100) / 100).replace(".", ",");
        if (/\d+(?:[.,]\d+)?\s*%/.test(texte)) {
            texte = texte.replace(/\d+(?:[.,]\d+)?\s*%/, (augMax > 0 ? ecrireP(calcP) : calcP) + "%");
        }
        if (pMax > 0 && /[Mm]ax\s*\d+(?:[.,]\d+)?\s*%?/.test(texte)) {
            texte = texte.replace(/([Mm]ax\s*)\d+(?:[.,]\d+)?(\s*%?)/i, `$1${augMax > 0 ? ecrireP(maxAffiche) : pMax}$2`);
        } else if (augMax > 0) texte += ` (max ${ecrireP(maxAffiche)}%)`;
    }
    
    // 2. Remplacement de la Valeur (Dégâts, Initiative, etc.)
    // Poussée et Traction font exception : leur Valeur est une DISTANCE fixe
    // (2 cases pour la Poussée, 3 pour la Traction), que le moteur applique telle
    // quelle quel que soit le nombre de points. Les points n'augmentent que la
    // chance ; la Forge ne doit donc jamais annoncer 4 ou 6 hexagones.
    const nomFixe = (effet.Nom || "").toLowerCase();
    // L'Électrifié aussi : l'initiative qu'il retire est FIXE (35, la Valeur du
    // grimoire) — le moteur ne la multiplie jamais par les crans, seule la
    // chance monte. La Forge l'annonçait multipliée (Nico l'a vu).
    const valeurEstDistanceFixe = nomFixe.includes("pouss") || nomFixe.includes("traction")
        || nomFixe.includes("électrif") || nomFixe.includes("electrif");
    if (val > 0 && !valeurEstDistanceFixe) {
        let calcV = val * stacks;
        
        // 🔻 NOUVEAU : Si c'est l'effet Distance, on affiche +1 case (car 1 = CAC)
        // — sauf sur une arme à distance (v476) : « Portée de l'arme + N ».
        const porteeDeLArme = effet.Nom === "Distance" && forgeArmeADistance();
        if (effet.Nom === "Distance" && !porteeDeLArme) {
            calcV += 1;
            calcV += bonusPorteeDeRace(action);
        }

        // Une valeur à virgule (« 1,5 » par cran) s'écrit à la française et
        // sans décimales parasites (1,1 × 3 donne 3,3, pas 3.3000000000000003).
        const calcTexte = String(Math.round(calcV * 100) / 100).replace(".", ",");
        if (pBase === 0) {
            // Remplace le 1er chiffre s'il n'y a pas de pourcentage dans l'effet
            texte = texte.replace(/\b\d+(?:[.,]\d+)?\b/, calcTexte);
        } else {
            // S'il y a un %, on remplace le 1er chiffre qui n'est PAS collé à un %
            texte = texte.replace(/\b\d+(?:[.,]\d+)?\b(?!\s*%)/, calcTexte);
        }
        if (porteeDeLArme) texte = "Portée de l'arme + " + texte;
    }

    // 3. Fallback générique
    if (pBase === 0 && val === 0 && !["Persistance terrain", "Durée +", "DOT"].includes(effet.Nom)) {
        if (!texte.includes(`(x${stacks})`)) texte += ` (x${stacks})`;
    }
    
    return texte;
}

function estIncompatibleAvecArme(nomEffet, arme) {
    if (!arme || !nomEffet) return false;
    const nom = nomEffet.toLowerCase();
    
    // Ténèbres suit la règle de l'Attaque Magique : un sort, qui ne se lance
    // pas « sans arme ».
    const tenebres = typeof window.estSortDeClasse === "function" && window.estSortDeClasse(nom);
    if (arme === "Sans arme / Arme rp") {
        if (tenebres || nom.includes("attaque magique") || (typeof window.estDistorsionMentale === "function" ? window.estDistorsionMentale(nom) : /distorsion|pouvoir/i.test(nom)) || nom.includes("attaque légère") || nom.includes("attaque legere")) return true;
    } else if (arme === "Arme légère CAC") {
        if (nom.includes("attaque lourde")) return true;
    } else if (arme === "Arme lourde CAC") {
        if (nom.includes("attaque légère") || nom.includes("attaque legere")) return true;
    } else if (arme === "Arme polyvalente") {
        if (nom.includes("attaque légère") || nom.includes("attaque legere")) return true;
    } else if (arme === "Arme légère Distance") {
        if (nom.includes("attaque lourde")) return true;
    } else if (arme === "Magie") {
        if (nom.includes("attaque lourde") || nom.includes("attaque légère") || nom.includes("attaque legere")) return true;
    }
    return false;
}

// LA VALEUR QU'AURA VRAIMENT L'ACTION EN COMBAT, surpuissance comprise
// (app.js) : « → 26 avec la surpuissance ». Dégâts et soins seulement — ni
// bouclier ni purification, comme au moment de l'extraction (moteur_effets.js).
function texteValeurSurpuissante(act, fatigue) {
    if (typeof window.multiplicateurSurpuissance !== "function") return "";
    const m = window.multiplicateurSurpuissance(fatigue);
    const nom = ((act && act.baseEffet && act.baseEffet.Nom) || "").toLowerCase();
    const soigne = nom.includes("soin") || nom.includes("guérison");
    if (m <= 1 || !(estUneAttaqueDeBase(nom) || soigne) || nom.includes("bouclier") || nom.includes("purification")) return "";
    const valeur = (parseFrenchFloat(act.baseEffet.Valeur) || 0) * (act.count || 1);
    if (valeur <= 0) return "";
    // (v466) Nico : « avec une persistance et une surpuissance, applique la surpuissance aux 2 valeurs de dégâts et
    // affiche-les en dessous de la surpuissance » : la valeur surpuissante (arrondie, comme au combat), puis ses parts.
    const surpuissante = Math.round(valeur * m);
    const parts = soigne ? null : partsPersistance(act, surpuissante);
    // (v469) Nico : « s'il y a une surpuissance avec persistance, n'affiche pas les valeurs avant surpuissance de
    // lancement et de zone, ni le total de dégâts autre que la persistance : une ligne avec les dégâts de création
    // de la technique et la surpuissance avec son multiplicateur, puis sur une même ligne les dégâts au lancement et
    // dans la zone (calculés avec la surpuissance) ». Les parenthèses d'avant se taisent (texteDegatsPersistance).
    // (v471) Nico : « retire la ligne "tant de dégâts à la création" quand il a surpuissance et persistance » : seuls
    // restent ses deux dégâts surpuissants (la surpuissance de la carte se lit dans son bandeau).
    if (parts) {
        return `<span class="forge-persistance-surpuissante"><span class="forge-persistance-lancement">${parts.lancement} au lancement</span>`
            + (parts.zone !== null ? ` · <span class="forge-persistance-zone">${parts.zone} dans la zone</span>` : "")
            // (v475) Nico : « précise en dessous des dégâts : "avec la surpuissance" ».
            + `<span class="forge-persistance-mention">avec la surpuissance</span></span>`;
    }
    return `<span class="forge-valeur-surpuissante">→ ${surpuissante} ${soigne ? "de soin" : "de dégâts"} avec la surpuissance</span>`;
}

// (v427) Nico : « Affiche ces différents dégâts lors de la création du sort (la
// Forge), entre parenthèses à côté, avec 2 couleurs différentes. » Sur une carte
// qui porte une Persistance terrain, à côté des dégâts d'une attaque : ce qu'elle
// fait au lancement, et ce que fait la zone (case franchie ou fin de tour dessus).
// La zone ne reprend que la PREMIÈRE attaque de la carte (creerZonePure) : sa
// part ne s'affiche que là. Calculé sur les dégâts posés dans la Forge.
// Les deux parts d'une persistance sur la carte en construction, calculées sur `valeur` (les dégâts de l'action, ou
// leur valeur surpuissante) : { lancement, zone (null hors de la 1re attaque) }, ARRONDIES À L'ENTIER (v466 : Nico,
// « afficher les dégâts réels arrondis à l'entier le plus proche ») ; null sans persistance ou hors d'une attaque.
function partsPersistance(act, valeur) {
    const actions = (window.forgeState && window.forgeState.actions) || [];
    const bdd = (window.forgeState && window.forgeState.effetsBDD) || [];
    let effetPersistance = null;
    actions.forEach(a => {
        [a.baseEffet, ...Object.keys(a.mods || {}).map(id => bdd.find(e => e.id === id))].forEach(e => {
            if (!effetPersistance && e && (e.Nom || "").toLowerCase().includes("persistance")) effetPersistance = e;
        });
    });
    if (!effetPersistance || typeof window.reglagesPersistance !== "function") return null;
    const nom = ((act && act.baseEffet && act.baseEffet.Nom) || "").toLowerCase();
    const valeurDe = (a) => (parseFrenchFloat(a.baseEffet.Valeur) || 0) * (a.count || 1);
    if (!estUneAttaqueDeBase(nom) || valeurDe(act) <= 0) return null;
    const r = window.reglagesPersistance(effetPersistance);
    const v = valeur === undefined ? valeurDe(act) : Number(valeur) || 0;
    const premiere = actions.find(a => a.baseEffet && estUneAttaqueDeBase(a.baseEffet.Nom) && valeurDe(a) > 0);
    return { lancement: Math.round(v * r.lancement / 100), zone: premiere === act ? Math.round(v * r.zone / 100) : null };
}
window.partsPersistanceForge = partsPersistance;

// (v475) Nico : « affiche ces nouvelles valeurs en gras à la fin de l'effet : "80 % avec persistance
// au lancement" et "X % dans la zone" ». Sur une carte à persistance, pour un effet d'état dont le
// grimoire porte un multiplicateur : la part du grimoire (crans plafonnés au max) multipliée, puis ce
// qui s'y ajoute (élément offert, surpuissance, classe, talents) — comme au combat
// (chancesEtatAvecPersistance, moteur_effets.js). La zone ne se dit que pour un état qui y reste.
function chancePersistanteForge(effet, stacks, action) {
    if (!effet || !action || typeof window.multiplicateursPersistanceEtat !== "function" || typeof window.chancesEtatAvecPersistance !== "function") return null;
    const pBase = parseFrenchFloat(effet.Pourcent_Base);
    if (!(pBase > 0) || (effet.Nom || "").toLowerCase().includes("persistance")) return null;
    const actions = (window.forgeState && window.forgeState.actions) || [];
    const bdd = (window.forgeState && window.forgeState.effetsBDD) || [];
    const aPersistance = actions.some(a => [a.baseEffet, ...Object.keys(a.mods || {}).map(id => bdd.find(e => e.id === id))]
        .some(e => e && (e.Nom || "").toLowerCase().includes("persistance")));
    if (!aPersistance) return null;
    const mult = window.multiplicateursPersistanceEtat(effet);
    if (mult.lancement === 1 && mult.zone === 1) return null;
    const { grimoire, bonus } = pourcentagesForge(effet, stacks, action);
    const c = window.chancesEtatAvecPersistance(grimoire, bonus, mult);
    const resteEnZone = Object.keys(window.TYPES_ZONES_PERSISTANTES || {}).includes(effet.Nom);
    return { ...c, resteEnZone };
}
function texteChancePersistance(effet, stacks, action) {
    const c = chancePersistanteForge(effet, stacks, action);
    if (!c) return "";
    const {resteEnZone} = c;
    return ` <b class="forge-chance-persistance">${c.lancement} % avec persistance au lancement</b>`
        + (resteEnZone ? ` · <b class="forge-chance-persistance">${c.zone} % dans la zone</b>` : "");
}
window.texteChancePersistanceForge = texteChancePersistance;
function texteDegatsPersistance(act, fatigue) {
    const parts = partsPersistance(act);
    if (!parts) return "";
    // (v469) Avec une surpuissance, seules ses valeurs s'affichent (texteValeurSurpuissante).
    if (fatigue !== undefined && typeof window.multiplicateurSurpuissance === "function" && window.multiplicateurSurpuissance(fatigue) > 1) return "";
    return ` <span class="forge-persistance-lancement">(${parts.lancement} au lancement)</span>`
        + (parts.zone !== null ? ` <span class="forge-persistance-zone">(${parts.zone} dans la zone)</span>` : "");
}

// (v431) LES AUGMENTATIONS MAX d'un effet sur la carte en construction (app.js,
// augmentationsMax) : la surpuissance de la carte, les talents et la classe du
// personnage — jamais les armes (elles jouent en combat, sans s'afficher ici). Le
// Pugiliste lit si la carte frappe physiquement (une de ses attaques n'est pas magique).
function augmentationsMaxForge(effet, act) {
    const fs = window.forgeState || {};
    if (!effet || typeof window.augmentationsMax !== "function") return 0;
    const attaques = (fs.actions || []).filter(a => a && a.baseEffet && estUneAttaqueDeBase(a.baseEffet.Nom));
    const physique = attaques.some(a => !(typeof window.actionEstMagique === "function" && window.actionEstMagique(a.baseEffet.Nom)));
    const fatigue = fs.bilan ? fs.bilan.fatigueSurpuissance : 0;
    return window.augmentationsMax(fs.statsPerso, effet.Nom, { fatigue, physique }).total;
}
window.augmentationsMaxForge = augmentationsMaxForge;

// (v476) UNE TECHNIQUE D'ARME À DISTANCE porte toujours la portée de l'arme
// (au moins 1, moteur_effets.js porteeAvecArme) : la Forge l'écrit « Portée de
// l'arme + N », N étant la Distance posée ici — le nombre exact se calcule en
// combat, avec l'arme tenue. Ses zones se posent donc à distance, jamais
// collées au lanceur.
function forgeArmeADistance() {
    return String((window.forgeState || {}).armePrincipale || "").includes("Distance");
}
function texteSansDistanceArme(act) {
    if (!forgeArmeADistance() || !act || !act.baseEffet || actionHasDistance(act, true)) return "";
    return ` <span class="forge-portee-arme">🏹 Portée de l'arme</span>`;
}

// === OUTILS POUR LA ZONE ===
// `seulementLaForge` : la Distance posée sur l'action, sans celle de l'arme.
function actionHasDistance(act, seulementLaForge) {
    if (!seulementLaForge && forgeArmeADistance()) return true;
    if (act.baseEffet.Nom === "Distance") return true;
    let hasDist = false;
    Object.keys(act.mods).forEach(modId => {
        const modEff = window.forgeState.effetsBDD.find(e => e.id === modId);
        if (modEff && modEff.Nom === "Distance") hasDist = true;
    });
    return hasDist;
}

function hexDistance(h1, h2) {
    return (Math.abs(h1.q - h2.q) + Math.abs(h1.q + h1.r - h2.q - h2.r) + Math.abs(h1.r - h2.r)) / 2;
}

function isConnectedToCenter(hexes, targetHex, hasDistance) {
    if (hasDistance) return true; 
    if (targetHex.q === 0 && targetHex.r === 0) return true;

    const neighbors = [
        {q: targetHex.q + 1, r: targetHex.r}, {q: targetHex.q + 1, r: targetHex.r - 1},
        {q: targetHex.q, r: targetHex.r - 1}, {q: targetHex.q - 1, r: targetHex.r},
        {q: targetHex.q - 1, r: targetHex.r + 1}, {q: targetHex.q, r: targetHex.r + 1}
    ];

    return neighbors.some(n => 
        (n.q === 0 && n.r === 0) || hexes.some(h => h.q === n.q && h.r === n.r)
    );
}

function purgeDisconnectedZoneHexes(hexes, hasDistance) {
    if (hasDistance) return hexes;
    
    let connected = [];
    let queue = [{q: 0, r: 0}];
    let visited = new Set(["0,0"]);

    while (queue.length > 0) {
        let current = queue.shift();
        const neighbors = [
            {q: current.q + 1, r: current.r}, {q: current.q + 1, r: current.r - 1},
            {q: current.q, r: current.r - 1}, {q: current.q - 1, r: current.r},
            {q: current.q - 1, r: current.r + 1}, {q: current.q, r: current.r + 1}
        ];

        neighbors.forEach(n => {
            const key = `${n.q},${n.r}`;
            if (hexes.some(h => h.q === n.q && h.r === n.r) && !visited.has(key)) {
                visited.add(key);
                connected.push(n);
                queue.push(n);
            }
        });
    }
    // (v392) La case du lanceur, cochée (un soin), reste cochée : elle est le centre.
    if (hexes.some(h => h.q === 0 && h.r === 0)) connected.unshift({ q: 0, r: 0 });
    return connected;
}

// Les effets du grimoire que la Forge propose (`garder(id)` : ceux-là seulement).
function effetsDeLaForge(garder) {
    return Object.keys(window.EFFETS_BDD_CACHE || {}).filter(garder).map(id => {
        const data = window.EFFETS_BDD_CACHE[id];
        return {
            id: id,
            ...data,
            Type_Mecanique: normalizeForgeType(data.Type_Mecanique, "Action/Global"),
            Type_Mecanique_2: data.Type_Mecanique_2 ? normalizeForgeType(data.Type_Mecanique_2) : "Aucun",
            Type_Mecanique_3: data.Type_Mecanique_3 ? normalizeForgeType(data.Type_Mecanique_3) : "Aucun"
        };
    });
}
// (v668) Les menus où un effet se range : jusqu'à trois (Paramètres, « Type Méc. » 1, 2 et 3).
const typesMecaniques = (e) => [e.Type_Mecanique, e.Type_Mecanique_2, e.Type_Mecanique_3];

// =========================================================================

// Une dissolution conserve le héros, ses caractéristiques et les effets
// accessibles. Rien n'est écrit dans sa collection de compétences.
function reinitialiserCreationForge() {
    Object.assign(window.forgeState, {
        actions: [], isCapReached: false, armePrincipale: null, zoneActionIdEnCours: null,
        selectedZoneHexes: [], surChoixElement: null, elementsInterdits: [], listeChoixLien: null
    });
    document.getElementById("forge-nom").value = "";
}
window.dissoudreCreationForge = function() {
    if (window.forgeState.modeGrimoire || window.OUVERTURE_FORGE_EN_COURS || window.forgeState.sauvegarde) return;
    reinitialiserCreationForge();
    window.rafraichirForge();
};

window.ouvrirCreationCompetence = async function() {
    // Garde-fou anti double-appui : le bouton était réputé "buggé" (il fallait cliquer plusieurs
    // fois, ou fermer/rouvrir la fiche). La vraie cause : la fonction relançait 3 lectures
    // Firestore SÉQUENTIELLES à chaque clic — dont un getDocs() qui retéléphonait TOUTE la
    // collection Combat_Effets alors qu'elle est déjà mise en cache une fois pour toutes au
    // démarrage (chargerCacheEffetsBDD, voir app.js). Sur une connexion iPad instable, la modale
    // mettait donc plusieurs secondes à apparaître sans le moindre retour visuel entre-temps :
    // l'utilisateur cliquait à nouveau en pensant que rien ne s'était passé, ce qui relançait
    // tout depuis zéro en parallèle. On court-circuite maintenant les clics pendant le chargement,
    // et on réutilise le cache global au lieu de le reconstruire.
    if (window.OUVERTURE_FORGE_EN_COURS) return;
    window.OUVERTURE_FORGE_EN_COURS = true;

    // Le bouton lui-même fait patienter : son "+" devient un sablier le temps que
    // la Forge lise la fiche et les caractéristiques. Sur une connexion iPad
    // capricieuse, ces lectures prennent parfois une seconde ou deux, et rien à
    // l'écran ne disait que quelque chose se passait.
    const btnCreer = document.getElementById("btn-creer-competence");
    const etatBouton = btnCreer
        ? { texte: btnCreer.innerHTML, taille: btnCreer.style.fontSize, curseur: btnCreer.style.cursor }
        : null;
    if (btnCreer) {
        btnCreer.innerHTML = "⏳";
        btnCreer.style.fontSize = "22px";   // l'émoji est plus large qu'un "+"
        btnCreer.style.cursor = "wait";
    }

    try {
        // NOUVEAU : On nettoie la carte et on désélectionne la bannière
        if (typeof window.masquerApercuCarteHD === "function") {
            window.masquerApercuCarteHD();
        }

        window.forgeState.modeGrimoire = null;
        reinitialiserCreationForge();
        document.getElementById("btn-valider-forge").innerText = LIBELLE_VALIDER_FORGE;

        const idPerso = document.getElementById("champ-id-personnage").value;
        window.forgeState.idPersonnage = idPerso;

        // Le cache des effets n'est chargé qu'une fois, au tout premier chargement de la page.
        // S'il a raté (réseau lent/instable) ou est resté vide, on le recharge ici avant de
        // continuer, mais sans jamais retéléphoner la collection quand il est déjà disponible.
        if (!window.EFFETS_BDD_CACHE || Object.keys(window.EFFETS_BDD_CACHE).length === 0) {
            if (typeof window.chargerCacheEffetsBDD === "function") {
                await window.chargerCacheEffetsBDD();
            }
        }

        const [snapPerso, snapCaracs] = await Promise.all([
            getDoc(doc(db, "Personnages", idPerso)),
            getDoc(doc(db, "Caracteristiques", idPerso))
        ]);

        if (snapPerso.exists()) window.forgeState.statsPerso = snapPerso.data();
        window.forgeState.caracs = snapCaracs.exists() ? snapCaracs.data() : {};

        // Un effet de classe (Ténèbres) n'apparaît qu'au héros qui y a droit.
        window.forgeState.effetsBDD = effetsDeLaForge(id => typeof window.effetAccessible !== "function"
                || window.effetAccessible(id, window.EFFETS_BDD_CACHE[id], window.forgeState.statsPerso));

        document.getElementById("overlay-jeu-modale").style.display = "block";
        document.getElementById("modale-creation-competence").style.display = "block";
        window.rafraichirForge();
    } catch (e) {
        console.error("Erreur ouverture Forge :", e);
        alert("Impossible d'ouvrir la Forge. Vérifie ta connexion et réessaie.");
    } finally {
        window.OUVERTURE_FORGE_EN_COURS = false;
        if (btnCreer && etatBouton) {
            btnCreer.innerHTML = etatBouton.texte;
            btnCreer.style.fontSize = etatBouton.taille;
            btnCreer.style.cursor = etatBouton.curseur;
        }
    }
};

window.fermerForgeCompetence = function() {
    document.getElementById("modale-creation-competence").style.display = "none";
    document.getElementById("modale-menu-ajout").style.display = "none";
    document.getElementById("modale-menu-arme").style.display = "none";
    document.getElementById("modale-editeur-zone").style.display = "none";
    document.getElementById("overlay-jeu-modale").style.display = "none";
};

// LES QUATRE ARMES PHYSIQUES DU MENU, chacune reliée au bouton qui la propose.
// Magie et Sans arme / Arme rp n'y figurent pas : elles restent toujours
// proposées, quelle que soit l'arme réellement en main (voir plus bas).
const BOUTONS_TYPE_ARME = {
    "Arme légère CAC": "btn-arme-legere-cac",
    "Arme lourde CAC": "btn-arme-lourde-cac",
    "Arme polyvalente": "btn-arme-polyvalente",
    "Arme légère Distance": "btn-arme-legere-distance"
};

// Les types d'armes physiques que le héros porte VRAIMENT, d'après la fiche
// chargée à l'ouverture de la Forge (forgeState.statsPerso, un document brut
// "Personnages" — d'où le passage par persoDocVersFront avant armesEnMain, qui
// attend le format front-end). `null` dit "on ne sait pas" : sur une fiche
// absente ou une lecture ratée, mieux vaut proposer les quatre plutôt que de
// bloquer tout net la création d'une technique de corps à corps ou de tir —
// même principe que window.peutEquiper (objets.js).
function typesArmesEquipeesPourForge() {
    // (v541) Le Grimoire des techniques n'a pas de héros : toutes les armes.
    if (window.forgeState.modeGrimoire) return null;
    const brut = window.forgeState.statsPerso;
    if (!brut || typeof window.persoDocVersFront !== "function" || typeof window.armesEnMain !== "function") {
        return null;
    }
    try {
        const perso = window.persoDocVersFront(window.forgeState.idPersonnage, brut);
        return new Set(window.armesEnMain(perso).map(o => o.type));
    } catch (e) {
        return null;
    }
}

// Nico : « n'afficher que le type d'arme qui correspond avec l'arme que l'on
// a équipé ». Une arme légère CAC en main ne propose donc plus de forger une
// technique d'arme lourde ou de tir — Magie et Sans arme, elles, restent
// toujours là, l'une ne dépendant d'aucune arme et l'autre étant justement
// faite pour s'en passer.
window.ouvrirMenuArme = function() {
    const typesEquipes = typesArmesEquipeesPourForge();
    Object.keys(BOUTONS_TYPE_ARME).forEach(type => {
        const bouton = document.getElementById(BOUTONS_TYPE_ARME[type]);
        if (!bouton) return;
        bouton.style.display = (!typesEquipes || typesEquipes.has(type)) ? "block" : "none";
    });
    document.getElementById("modale-menu-arme").style.display = "block";
};

window.ouvrirMenuAjoutForge = function() {
    if (!window.forgeState.armePrincipale) {
        window.ouvrirMenuArme();
        return;
    }

    const conteneurMenu = document.getElementById("forge-menu-caracs");
    const dansLivre = !!conteneurMenu.closest(".choix-forge");
    conteneurMenu.innerHTML = "";

    const activeTags = getActiveTags();
    document.getElementById("forge-tags-count").innerText = `${activeTags.size}/2 Tags`;
    document.getElementById("forge-tags-count").style.color = activeTags.size >= 2 ? "#9b2c2c" : "#1b6e3a";

    const capAtteint = window.forgeState.isCapReached;

    // 🔻 On vérifie si une attaque a déjà été posée sur le parchemin
    const aDejaUneAttaque = attaqueDejaPosee();
    // (v391) Nico : « quand dans la Forge on met un soin, qu'on ne puisse plus mettre un
    // autre effet de soin » : un seul soin par technique, comme une seule attaque.
    const aDejaUnSoin = window.forgeState.actions.some(act => estUnSoinDeBase(act.baseEffet.Nom));

    ORDRE_CARACS.forEach(carac => {
        const effets = window.forgeState.effetsBDD.filter(e => {
            const mod = e.Modificateur ? e.Modificateur.toUpperCase() : "AUCUN";
            // Dans le livre, après le premier choix, ce menu sert au bouton Attaque / Soin.
            if (typeDeForge(e) === "Initiative +") return false;
            if (dansLivre && window.forgeState.actions.length && !sourceForge(e)) return false;
            const estRacine = mouvementForge(e) || typesMecaniques(e).includes("Action/Global");
            return mod === carac && estRacine;
        });

        if (effets.length > 0) {
            let htmlLignes = "";
            effets.forEach(eff => {
                const isLocked = (activeTags.size >= 2 && eff.Modificateur !== "AUCUN" && !activeTags.has(eff.Modificateur.toUpperCase()));
                const isArmeIncompatible = estIncompatibleAvecArme(eff.Nom, window.forgeState.armePrincipale);
                
                // 🔻 On verrouille si c'est une attaque et qu'il y en a déjà une sur la carte
                const isAttackLocked = aDejaUneAttaque && estUneAttaqueDeBase(eff.Nom);

                // Empoisonnement doit toujours être lié à une source de dégât (une attaque
                // quelque part sur la carte détermine son type de dégât) : verrouillé tant
                // qu'aucune attaque n'a été posée.
                const isPoisonLocked = !aDejaUneAttaque && (eff.Nom || "").toLowerCase().includes("poison");

                const isSoinLocked = aDejaUnSoin && estUnSoinDeBase(eff.Nom);

                const isDisabled = isLocked || capAtteint || isArmeIncompatible || isAttackLocked || isPoisonLocked || isSoinLocked;
                
                if ((isDisabled && dansLivre) || !ajoutPossible(eff)) return;

                // Calcul de la fatigue
                const coutFatigue = texteCoutFatigue(eff);   // (v427) « +30 % » pour une Persistance en %

                if (dansLivre) {
                    htmlLignes += `<button type="button" class="forge-grimoire-ligne btn-rond-plus" data-bulle-effet="${eff.id}"
                        onclick="window.ajouterComposantPrincipal('${eff.id}')"><span>${nettoyerNomEffet(eff.Nom)}</span><small>⚡ ${coutFatigue}</small></button>`;
                    return;
                }
                htmlLignes += `
                    <div class="forge-grimoire-ligne${isDisabled ? " desactive" : ""}" data-bulle-effet="${eff.id}">
                        <div>
                            <span class="forge-grimoire-nom">${nettoyerNomEffet(eff.Nom)}</span>${eff.Modificateur !== "AUCUN" ? `<span class="forge-tag-mini">${eff.Modificateur}</span>` : ""}<span class="forge-grimoire-cout">⚡ ${coutFatigue}</span>
                            <span class="forge-grimoire-desc">${formatterTexteEffet(eff, 1)}</span>
                        </div>
                        <button class="btn-rond-plus" onclick="window.ajouterComposantPrincipal('${eff.id}')" ${isDisabled ? "disabled" : ""}>+</button>
                    </div>
                `;
            });

            if (htmlLignes !== "") {
                conteneurMenu.innerHTML += `<div class="forge-grimoire-groupe" data-carac="${carac}">${htmlLignes}</div>`;
            }
        }
    });

    document.getElementById("modale-menu-ajout").style.display = "block";
};

window.fermerMenuAjoutForge = function() {
    document.getElementById("modale-menu-ajout").style.display = "none";
};

function isEffetPhysique(effet) {
    return effet && typesMecaniques(effet).includes("Physique");
}
// Un sous-effet SEULEMENT physique : la Magie n'a pas de menu Physique, mais
// un effet rangé aussi au menu Magique (Lumière, Confusion, Peur,
// Empoisonnement…) s'y pose très bien — il ne doit pas tomber au changement
// d'arme.
function estSeulementPhysique(effet) {
    if (!isEffetPhysique(effet)) return false;
    return !typesMecaniques(effet).some(t => ["Magique", "Spatial", "Duree"].includes(t));
}

// LE SOUS-EFFET DISTANCE N'EST PAS POUR TOUTES LES ARMES (règle de Nico) :
// Les soins et la Provocation autonome ont leurs propres exceptions.
window.armePermetDistance = function(arme) {
    const a = String(arme || "");
    return a === "Arme polyvalente" || a === "Magie" || a.includes("Distance");
};
// La Provocation autonome se lance à distance en achetant des cases.
// Avec une attaque lourde sur la carte, elle garde la portée de mêlée.
const degatsLourds = effet => /attaque lourde|dégâts physiques?/i.test(effet?.Nom);
function frappeLourde(arme, actions) {
    return arme === "Arme lourde CAC" && actions.some(a => degatsLourds(a.baseEffet)
        || Object.keys(a.mods || {}).some(id => degatsLourds(window.forgeState.effetsBDD.find(e => e.id === id))));
}
window.distancePermiseSurAction = function distancePermiseSurAction(act, arme) {
    if (window.armePermetDistance(arme)) return true;
    const nom = ((act && act.baseEffet && act.baseEffet.Nom) || "").toLowerCase();
    if (/^provocations?$/.test(nom.trim())) return !frappeLourde(arme, window.forgeState.actions);
    return (nom.includes("soin") || nom.includes("guérison") || nom.includes("guerison")) && !nom.includes("bouclier");
};
const distancePermiseSurAction = window.distancePermiseSurAction;

function purgerIncompatibilitesArme() {
    if (!window.forgeState.armePrincipale) return;

    window.forgeState.actions = window.forgeState.actions.filter(
        act => !estIncompatibleAvecArme(act.baseEffet.Nom, window.forgeState.armePrincipale)
    );

    if (window.forgeState.armePrincipale === "Magie") {
        window.forgeState.actions.forEach(act => {
            Object.keys(act.mods).forEach(modId => {
                const modEff = window.forgeState.effetsBDD.find(e => e.id === modId);
                if (estSeulementPhysique(modEff)) delete act.mods[modId];
            });
        });
    }

    purgerDistancesInterdites();
}

function purgerDistancesInterdites() {
    window.forgeState.actions.forEach(act => {
        if (distancePermiseSurAction(act, window.forgeState.armePrincipale)) return;
        Object.keys(act.mods).forEach(modId => {
            const modEff = window.forgeState.effetsBDD.find(e => e.id === modId);
            if (modEff && modEff.Nom === "Distance") {
                delete act.mods[modId];
                if (act.modsDuree) delete act.modsDuree[modId];
            }
        });
    });
}

window.selectionnerArme = function(arme) {
    window.forgeState.armePrincipale = arme;
    document.getElementById("modale-menu-arme").style.display = "none";
    purgerIncompatibilitesArme();
    window.rafraichirForge();

    if (window.forgeState.actions.length === 0) {
        window.ouvrirMenuAjoutForge();
    }
};

window.ajouterComposantPrincipal = function(effetId) {
    const eff = window.forgeState.effetsBDD.find(e => e.id === effetId);
    if (!eff || typeDeForge(eff)==="Initiative +" || !ajoutPossible(eff)) return;
    if (estUneAttaqueDeBase(eff.Nom) && attaqueDejaPosee()) return;
    const poser = lien => {
        const suite = insererAction(window.forgeState.actions,eff,lien);
        if (erreurComposition(suite)) return;
        window.forgeState.actions = suite;
        window.rafraichirForge();
    };

    window.fermerMenuAjoutForge();
    // UNE ATTAQUE MAGIQUE EST TOUJOURS LIÉE À UN ÉLÉMENT (Nico) : on le
    // choisit avant qu'elle ne se pose. Annuler, c'est ne rien poser.
    if (typeof window.estAttaqueElementaire === "function" && window.estAttaqueElementaire(eff && eff.Nom)) {
        window.ouvrirChoixElement((element) => poser({ element }), null, elementsInterdits());
        return;
    }
    poser(null);
};

// =========================================================================
//  LE CHOIX DE L'ÉLÉMENT (Attaque Magique)
// =========================================================================
//  Une fenêtre, trois boutons ronds : Feu, Foudre, Glace (ELEMENTS_MAGIQUES,
//  app.js). L'élément choisi offre 5 % de chance de poser son état, que la
//  carte montre comme un sous-effet « offert » qu'on peut monter.
//  `pris` : les éléments d'une autre Attaque Magique de la même carte, grisés
//  (deux attaques sur une carte, deux éléments différents).
//  (Elle servait aussi à l'état du charisme de la Distorsion mentale, retiré
//  en v260 : Nico, « enlève le choix lié à confusion/peur/immobilisation ».)
const TEXTES_CHOIX_LIEN = {
    element: { titre: "Élément du sort",
               texte: `Une Attaque Magique est toujours liée à un élément.
         Il lui offre <b>5 %</b> de chance de poser son état, que tu peux monter comme un sous-effet.
         L'<b>Arcane</b> n'offre rien, mais <b>personne n'y résiste</b>.` }
};
// L'icône d'un lien : le dessin d'un état du charisme (des dégradés aux
// identifiants rendus uniques, la même icône pouvant se montrer deux fois à
// l'écran), sinon son emoji.
let compteurIconesLien = 0;
function iconeDuLien(lien) {
    if (!lien) return "";
    if (!lien.dessin) return lien.icone || "";
    const n = ++compteurIconesLien;
    return lien.dessin.replace(/\bdm-([a-z]+)\b/g, `dm-$1-${n}`);
}
window.iconeDuLienForge = iconeDuLien;
window.ouvrirChoixElement = function(surChoix, actuel, pris, options) {
    const opts = options || {};
    const liste = opts.liste || window.ELEMENTS_MAGIQUES || [];
    const textes = TEXTES_CHOIX_LIEN.element;
    const modale = document.getElementById("modale-choix-element");
    const boutons = document.getElementById("forge-choix-element-boutons");
    const interdits = new Set(pris || []);
    if (!modale || !boutons) {
        const libre = liste.find(el => !interdits.has(el.id));
        if (libre) surChoix(libre.id);
        return;
    }
    window.forgeState.surChoixElement = surChoix;
    window.forgeState.elementsInterdits = [...interdits];
    window.forgeState.listeChoixLien = liste;
    modale.dataset.genre = "element";
    const titre = modale.querySelector(".forge-grimoire-entete h3");
    if (titre) titre.textContent = textes.titre;
    const texte = modale.querySelector(".forge-choix-element-texte");
    if (texte) texte.innerHTML = textes.texte;
    const offertDe = (el) => typeof window.chanceElementOfferte === "function"
        ? window.chanceElementOfferte(window.forgeState && window.forgeState.statsPerso, el.etat) : (window.CHANCE_ELEMENT_OFFERTE || 5);
    boutons.innerHTML = liste.map(el => {
        const prisAilleurs = interdits.has(el.id);
        return `
        <button type="button" class="forge-element-rond${el.id === actuel ? " choisi" : ""}${prisAilleurs ? " pris" : ""}" data-element="${el.id}"
                style="--el-couleur: ${el.couleur}; --el-fond: ${el.fond};" ${prisAilleurs ? "disabled" : ""}
                onclick="if (typeof jouerSonClic === 'function') jouerSonClic(); window.choisirElementForge('${el.id}')">
            <span class="forge-element-disque"><span class="forge-element-icone${el.dessin ? " dessin" : ""}">${iconeDuLien(el)}</span></span>
            <span class="forge-element-nom">${el.nom}</span>
            <span class="forge-element-etat">${prisAilleurs ? "déjà sur la carte" : el.etat ? `${el.etat} · ${offertDe(el)} %` : "aucune résistance"}</span>
        </button>`;
    }).join("");
    modale.style.display = "block";
};
window.choisirElementForge = function(id) {
    if ((window.forgeState.elementsInterdits || []).includes(id)) return;
    const suite = window.forgeState.surChoixElement;
    const liste = window.forgeState.listeChoixLien || window.ELEMENTS_MAGIQUES || [];
    window.forgeState.surChoixElement = null;
    window.forgeState.elementsInterdits = [];
    window.forgeState.listeChoixLien = null;
    document.getElementById("modale-choix-element").style.display = "none";
    if (typeof suite === "function" && liste.some(el => el.id === id)) suite(id);
};
window.fermerChoixElement = function() {
    window.forgeState.surChoixElement = null;
    window.forgeState.elementsInterdits = [];
    window.forgeState.listeChoixLien = null;
    const modale = document.getElementById("modale-choix-element");
    if (modale) modale.style.display = "none";
};
// Le rond de l'élément, sur la carte : un toucher pour en changer.
window.changerElementForge = function(idInst) {
    const act = window.forgeState.actions.find(a => a.idInst === idInst);
    if (!act) return;
    window.ouvrirChoixElement((id) => { act.element = id; window.rafraichirForge(); }, act.element, elementsInterdits(act));
};

// L'élément d'une action de la Forge, et l'effet du grimoire qui porte son état.
function elementDeLAction(act) {
    if (!act || !act.element || typeof window.estAttaqueElementaire !== "function") return null;
    if (!window.estAttaqueElementaire(act.baseEffet && act.baseEffet.Nom)) return null;
    return window.elementMagique(act.element);
}
// Ce qui lie une action à son état offert : l'élément d'une Attaque Magique
// (id, nom, icone, etat, effetId, couleur, fond). La Distorsion mentale n'en a
// plus (v260) : un `etatMental` resté sur une carte d'avant est ignoré.
function lienDeLAction(act) {
    return elementDeLAction(act);
}
// Une action qui DOIT avoir un lien : « element » (l'Attaque Magique).
function genreDuLien(act) {
    const nom = act && act.baseEffet && act.baseEffet.Nom;
    if (typeof window.estAttaqueElementaire === "function" && window.estAttaqueElementaire(nom)) return "element";
    return null;
}
function effetDeLElement(el) {
    if (!el) return null;
    const bdd = (window.forgeState && window.forgeState.effetsBDD) || [];
    return bdd.find(e => e.id === el.effetId) || bdd.find(e => e.Nom === el.etat) || null;
}
// Les éléments du sort que forge la carte : celui de ses Attaques Magiques,
// puis ceux des états élémentaires qu'elle pose aussi (même règle que
// moteur_effets.js). Aucun sans Attaque Magique à élément.
function elementsDeLaCarte() {
    const actions = (window.forgeState && window.forgeState.actions) || [];
    const choisis = actions.map(elementDeLAction).filter(Boolean);
    if (choisis.length === 0) return [];
    const bdd = window.forgeState.effetsBDD || [];
    const etats = new Set();
    actions.forEach(a => {
        etats.add((a.baseEffet && a.baseEffet.Nom) || "");
        Object.keys(a.mods || {}).forEach(id => etats.add((bdd.find(e => e.id === id) || {}).Nom || ""));
    });
    const poses = (window.ELEMENTS_MAGIQUES || []).filter(el => etats.has(el.etat));
    return [...new Set([...choisis, ...poses])];
}

// La chance offerte qu'un effet reçoit sur cette action : 5 % sur l'état de
// son élément (ou de sa Distorsion), rien ailleurs.
function chanceOfferteSur(effet, action) {
    const el = lienDeLAction(action);
    if (!(el && effet && (effet.id === el.effetId || effet.Nom === el.etat))) return 0;
    // (v358) 10 % de Brûlé pour l'Inquisiteur.
    return typeof window.chanceElementOfferte === "function"
        ? window.chanceElementOfferte(window.forgeState && window.forgeState.statsPerso, el.etat) : (window.CHANCE_ELEMENT_OFFERTE || 5);
}
window.chanceOfferteForge = chanceOfferteSur;

// (v475) Nico : « dans la forge, à côté des effets mis sur la compétence, une
// flèche haut et bas pour monter ou baisser l'effet dans l'ordre où les effets
// se font ». La carte s'enregistre dans l'ordre de la liste (actions), et le
// combat la joue dans cet ordre : déplacer un effet, c'est changer quand il se fait.
window.deplacerActionForge = function(idInst, delta) {
    const actions = window.forgeState.actions;
    const i = actions.findIndex(a => a.idInst === idInst);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= actions.length) return;
    const suite = [...actions];
    if (mouvementForge(actions[i].baseEffet) !== mouvementForge(actions[j].baseEffet)) {
        // Les mouvements franchissent le bloc entier, jamais la moitié d'un sort.
        const m = mouvementForge(actions[i].baseEffet) ? i : j;
        const [pas] = suite.splice(m,1);
        const bloc = suite.filter(a=>!mouvementForge(a.baseEffet));
        const avancer = (m === i ? delta : -delta) > 0;
        suite.splice(avancer ? suite.indexOf(bloc.at(-1))+1 : suite.indexOf(bloc[0]),0,pas);
    } else [suite[i],suite[j]] = [suite[j],suite[i]];
    if (erreurComposition(suite)) return;
    window.forgeState.actions = suite;
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    window.rafraichirForge();
};

window.modifierActionCount = function(idInst, delta) {
    const act = window.forgeState.actions.find(a => a.idInst === idInst);
    act.count += delta;
    if (act.count <= 0) {
        const [porteur,suivant] = blocForge(window.forgeState.actions);
        if (porteur === act && suivant) transmettreTypes(act, suivant);
        window.forgeState.actions = window.forgeState.actions.filter(a => a.idInst !== idInst);
    } else if (act.count > getMaxStacks(act.baseEffet)) {
        act.count = getMaxStacks(act.baseEffet);
    }
    window.rafraichirForge();
};

window.modifierModCount = function(idInst, modId, delta) {
    const act = window.forgeState.actions.find(a => a.idInst === idInst);
    const modEffet = window.forgeState.effetsBDD.find(e => e.id === modId);
    if (!act || !modEffet) return;
    if (delta > 0 && !act.mods[modId]) {
        if (etatSousEffet(modEffet,act) !== "ok") return;
        if (mouvementForge(modEffet) || soutienForge(modEffet)) {
            window.ajouterComposantPrincipal(modId);
            return;
        }
    }
    if (delta > 0 && modEffet.Nom === "Distance"
        && !distancePermiseSurAction(act, window.forgeState.armePrincipale)) return;
    act.mods[modId] = (act.mods[modId] || 0) + delta;
    if (act.mods[modId] <= 0) {
        delete act.mods[modId];
        if (act.modsDuree) delete act.modsDuree[modId];
        if (modEffet.Nom === "Zone") act.zoneHexes = [];
    } else {
        act.mods[modId] = Math.min(act.mods[modId], getMaxStacks(modEffet));
        if (degatsLourds(modEffet) && window.forgeState.armePrincipale === "Arme lourde CAC") purgerDistancesInterdites();
    }

    if (modEffet && modEffet.Nom === "Zone") {
        if (act.zoneHexes.length === 0 && act.mods[modId] > 0) act.zoneHexes = [];
    }

    window.rafraichirForge();
};

window.modifierDuree = function(idInst, modId, delta) {
    const act = window.forgeState.actions.find(a => a.idInst === idInst);
    if (!act) return;
    
    const effetDureePlus = window.forgeState.effetsBDD.find(e => e.Nom === "Durée +");
    const max = effetDureePlus ? getMaxStacks(effetDureePlus) : 1;

    // (v673) Nico : « Durée + s'applique sur un seul effet au choix ». Choisir un autre effet y porte les tours déjà pris.
    const ici = (modId === null ? act.baseDuree : act.modsDuree?.[modId]) || 0;
    const ailleurs = ici ? 0 : Math.max(0, ...window.forgeState.actions.flatMap(a => [a.baseDuree || 0, ...Object.values(a.modsDuree || {})]));
    const tours = Math.min(max, Math.max(0, ici + (delta > 0 && ailleurs ? ailleurs : delta)));
    if (delta > 0) for (const a of window.forgeState.actions) { a.baseDuree = 0; a.modsDuree = {}; }
    if (modId === null) act.baseDuree = tours;
    else (act.modsDuree ||= {})[modId] = tours;
    
    window.rafraichirForge();
};

window.attacherModificateur = function(selectElement, idInst) {
    const modId = selectElement.value;
    if (!modId) return;
    if (window.forgeState.isCapReached) { selectElement.value = ""; return; }
    // La Distance refusée par l'arme ne passe pas, même par un menu d'avant.
    const modEff = window.forgeState.effetsBDD.find(e => e.id === modId);
    const act = window.forgeState.actions.find(a => a.idInst === idInst);
    if (modEff && modEff.Nom === "Distance" && !distancePermiseSurAction(act, window.forgeState.armePrincipale)) {
        selectElement.value = ""; return;
    }
    window.modifierModCount(idInst, modId, 1);
    selectElement.value = "";
    // (v668) Nico : « quand on ajoute une zone, ça ouvre l'éditeur de zone automatiquement ».
    // Le dessin de la carte a pu ranger la Zone sur l'attaque : on ouvre là où elle est.
    const porteur = modEff && modEff.Nom === "Zone" && window.forgeState.actions.find(a => a.mods[modId]);
    if (porteur) window.ouvrirEditeurZone(porteur.idInst);
};

// =========================================================================
//  LES BULLES D'EXPLICATION DES EFFETS (Forge)
// =========================================================================
//  Nico : « pour tous les sous-effets listés : sur PC, au survol de la souris,
//  une petite bulle s'affiche à côté pour expliquer le détail de cet effet ;
//  sur iPad, si on reste le doigt dessus 2 secondes la bulle apparaît, et
//  disparaît si on appuie ailleurs. » Tout élément qui porte
//  data-bulle-effet="<id>" en a une : les sous-effets des menus, les effets
//  posés sur la carte, ceux du grimoire d'ajout. Le détail vient du grimoire
//  lui-même — son texte, et ses Notes (ce que fait l'état).
window.DELAI_APPUI_LONG_BULLE = 2000;
// `crans` : le nombre de crans à décrire (v669, la page « Détails des Effets ») ; sinon ceux de l'action.
window.texteBulleEffet = function(idEffet, idAction, crans) {
    const eff = ((window.forgeState || {}).effetsBDD || []).find(e => e.id === idEffet)
        || (window.EFFETS_BDD_CACHE || {})[idEffet];
    if (!eff) return "";
    const echapper = (t) => String(t || "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    const act = idAction ? ((window.forgeState || {}).actions || []).find(a => a.idInst === idAction) : null;
    let base = "";
    try { base = formatterTexteEffet(eff, crans ?? ((act && act.mods && act.mods[idEffet]) || 1), act || undefined); } catch (e) { base = eff.Effet_Base || ""; }
    const carac = eff.Modificateur && eff.Modificateur !== "AUCUN" ? eff.Modificateur : "";
    const cout = texteCoutFatigue(eff);
    const notes = String(eff.Notes || "").replace(/^\s*EFFET\s+[ÉE]TAT\s+[^=]*=\s*/i, "").trim();
    return `<div class="bulle-effet-titre">${echapper(nettoyerNomEffet(eff.Nom))}${carac ? `<span class="bulle-effet-carac">${echapper(carac)}</span>` : ""}</div>`
        + (base ? `<div class="bulle-effet-base">${base}</div>` : echapper(eff.Description))
        + (notes ? `<div class="bulle-effet-notes">${echapper(notes)}</div>` : "")
        // (v427) Une Persistance réglée en % : sa part du coût de la carte.
        + `<div class="bulle-effet-cout">⚡ ${cout.endsWith("%") ? `${cout} du coût de la carte` : `${cout} de fatigue par cran`}</div>`;
};
function bulleEffet() {
    let b = document.getElementById("bulle-effet-forge");
    if (!b) {
        b = document.createElement("div");
        b.id = "bulle-effet-forge";
        b.className = "bulle-effet-forge";
        document.body.appendChild(b);
    }
    return b;
}
window.montrerBulleEffet = function(cible) {
    const html = cible && window.texteBulleEffet(cible.dataset.bulleEffet, cible.dataset.action);
    if (!html) return;
    const b = bulleEffet();
    b.innerHTML = html;
    b.style.display = "block";
    b.dataset.pour = cible.dataset.bulleEffet;
    // À côté de l'effet : à droite s'il y a la place, sinon à gauche ; jamais
    // hors de l'écran.
    const r = cible.getBoundingClientRect();
    const l = b.offsetWidth, h = b.offsetHeight, marge = 8;
    let x = r.right + marge;
    if (x + l > window.innerWidth - marge) x = Math.max(marge, r.left - l - marge);
    const y = Math.min(Math.max(marge, r.top + r.height / 2 - h / 2), window.innerHeight - h - marge);
    b.style.left = Math.round(x) + "px";
    b.style.top = Math.round(y) + "px";
};
window.cacherBulleEffet = function() {
    const b = document.getElementById("bulle-effet-forge");
    if (b) { b.style.display = "none"; b.dataset.pour = ""; }
};
window.fermerMenusSousEffets = function() {
    document.querySelectorAll(".forge-menu.ouvert").forEach(m => m.classList.remove("ouvert"));
    const ouverte = document.getElementById("forge-menu-liste-ouverte");
    if (ouverte) ouverte.remove();
};
window.basculerMenuSousEffets = function(bouton) {
    const menu = bouton && bouton.closest(".forge-menu");
    if (!menu) return;
    const ouvrir = !menu.classList.contains("ouvert");
    window.fermerMenusSousEffets();
    window.cacherBulleEffet();
    if (!ouvrir) return;
    menu.classList.add("ouvert");
    // LA LISTE SORT DU PARCHEMIN. Dans la carte, elle était coupée par son
    // bas (la carte défile) ; et la fenêtre de la Forge, centrée par un
    // `transform`, retient aussi ce qui s'y pose en fixe. Une copie de la liste
    // s'ouvre donc sur la page elle-même, sous le bouton s'il y a la place,
    // au-dessus sinon, jamais plus haute que l'écran.
    const modele = menu.querySelector(".forge-menu-liste");
    if (!modele) return;
    const liste = modele.cloneNode(true);
    liste.id = "forge-menu-liste-ouverte";
    liste.style.setProperty("--couleur", menu.style.getPropertyValue("--couleur"));
    document.body.appendChild(liste);
    const r = bouton.getBoundingClientRect(), marge = 10;
    const dessous = window.innerHeight - r.bottom - marge, dessus = r.top - marge;
    const enHaut = dessous < 220 && dessus > dessous;
    liste.style.left = Math.round(Math.min(r.left, window.innerWidth - 230)) + "px";
    liste.style.maxHeight = Math.round(Math.max(120, (enHaut ? dessus : dessous) - 4)) + "px";
    liste.style.top = enHaut ? "auto" : Math.round(r.bottom + 4) + "px";
    liste.style.bottom = enHaut ? Math.round(window.innerHeight - r.top + 4) + "px" : "auto";
};
(function installerBullesEffets() {
    if (typeof document === "undefined" || window.__bullesEffetsInstallees) return;
    window.__bullesEffetsInstallees = true;
    let minuteur = null, depart = null, appuiLong = false;
    const annuler = () => { clearTimeout(minuteur); minuteur = null; depart = null; };
    // L'APPUI LONG, COMPTÉ À PART DES ÉVÉNEMENTS « POINTER » (Nico, sur iPad :
    // « quand je laisse le doigt sur un sous-effet, ça ne me met pas de
    // bulle »). Safari, lui, abandonne le pointeur au bout d'une demi-seconde
    // de doigt immobile — il y voit le début d'une sélection de texte, d'un
    // glisser-déposer ou d'un défilement — et envoie `pointercancel`, qui
    // arrêtait notre minuteur bien avant les 2 secondes. Le doigt, lui, est
    // toujours là, et les événements « touch » continuent : ce sont eux qui
    // disent s'il a bougé (touchmove) ou s'il s'est levé (touchend).
    const demarrer = (cible, x, y) => {
        annuler();
        appuiLong = false;
        depart = { x, y };
        minuteur = setTimeout(() => {
            minuteur = null;
            // La liste a pu se refermer entre-temps : pas de bulle orpheline.
            if (!cible.isConnected) return;
            appuiLong = true;
            window.montrerBulleEffet(cible);
        }, window.DELAI_APPUI_LONG_BULLE);
    };
    const aBouge = (x, y) => !!depart && Math.hypot(x - depart.x, y - depart.y) > 10;
    const tactile = typeof window !== "undefined" && "ontouchstart" in window;
    // LA SOURIS : la bulle suit le survol.
    document.addEventListener("pointerover", (e) => {
        if (e.pointerType !== "mouse") return;
        const cible = e.target.closest && e.target.closest("[data-bulle-effet]");
        if (cible) window.montrerBulleEffet(cible);
    });
    document.addEventListener("pointerout", (e) => {
        if (e.pointerType !== "mouse") return;
        const cible = e.target.closest && e.target.closest("[data-bulle-effet]");
        if (cible && !cible.contains(e.relatedTarget)) window.cacherBulleEffet();
    });
    // LE DOIGT : deux secondes sans bouger, et la bulle s'ouvre ; elle reste
    // jusqu'au prochain appui ailleurs.
    document.addEventListener("pointerdown", (e) => {
        const b = document.getElementById("bulle-effet-forge");
        if (b && b.style.display === "block" && !b.contains(e.target)) window.cacherBulleEffet();
        if (!e.target.closest || (!e.target.closest(".forge-menu") && !e.target.closest("#forge-menu-liste-ouverte"))) {
            window.fermerMenusSousEffets();
        }
        if (e.pointerType === "mouse") return;
        const cible = e.target.closest && e.target.closest("[data-bulle-effet]");
        if (!cible) return;
        demarrer(cible, e.clientX, e.clientY);
    }, true);
    document.addEventListener("pointermove", (e) => {
        if (aBouge(e.clientX, e.clientY)) annuler();
    }, true);
    document.addEventListener("pointerup", annuler, true);
    // Sur un écran tactile, `pointercancel` ne veut pas dire que le doigt est
    // parti (voir plus haut) : on laisse les événements « touch » trancher.
    document.addEventListener("pointercancel", () => { if (!tactile) annuler(); }, true);
    // Le même appui, vu par les événements « touch » : il démarre le compte
    // si le pointeur ne l'a pas fait, et il est seul juge de la suite.
    document.addEventListener("touchstart", (e) => {
        const t = e.touches && e.touches[0];
        if (!t || e.touches.length > 1) { annuler(); return; }
        if (minuteur) return;
        const cible = e.target.closest && e.target.closest("[data-bulle-effet]");
        if (cible) demarrer(cible, t.clientX, t.clientY);
    }, { capture: true, passive: true });
    document.addEventListener("touchmove", (e) => {
        const t = e.touches && e.touches[0];
        if (t && aBouge(t.clientX, t.clientY)) annuler();
    }, { capture: true, passive: true });
    document.addEventListener("touchend", annuler, true);
    document.addEventListener("touchcancel", annuler, true);
    // La carte défile : la liste, posée en fixe, ne la suivrait pas — on la
    // referme (sauf quand c'est la liste elle-même qui défile).
    document.addEventListener("scroll", (e) => {
        if (e.target && e.target.closest && e.target.closest("#forge-menu-liste-ouverte")) return;
        window.fermerMenusSousEffets();
    }, true);
    // Pas de menu de copie d'iOS sur un appui long.
    document.addEventListener("contextmenu", (e) => {
        if (e.target.closest && e.target.closest("[data-bulle-effet]")) e.preventDefault();
    });
    // LE CHOIX D'UN SOUS-EFFET. Un appui long a ouvert la bulle : il ne
    // choisit pas l'effet en plus.
    document.addEventListener("click", (e) => {
        const option = e.target.closest && e.target.closest(".forge-menu-option");
        if (!option) return;
        if (appuiLong) { appuiLong = false; e.preventDefault(); e.stopPropagation(); return; }
        if (option.classList.contains("incompatible") || !option.dataset.mod) return;
        window.cacherBulleEffet();
        window.fermerMenusSousEffets();
        window.attacherModificateur({ value: option.dataset.mod }, option.dataset.action);
    });
})();

function getActiveTags(actions = window.forgeState.actions) {
    let tags = new Set();
    actions.forEach(a => {
        if (a.baseEffet.Modificateur && a.baseEffet.Modificateur !== "AUCUN") tags.add(a.baseEffet.Modificateur.toUpperCase());
        Object.keys(a.mods).forEach(modId => {
            const eff = window.forgeState.effetsBDD.find(e => e.id === modId);
            if (eff && eff.Modificateur && eff.Modificateur !== "AUCUN") tags.add(eff.Modificateur.toUpperCase());
        });
    });
    return tags;
}

function chanceVisibleForge(eff, n, act) {
    if (typeDeForge(eff) || sourceForge(eff) || /^(contre|absorption)$/i.test(eff.Nom)) return "";
    if (!parseFrenchFloat(eff.Pourcent_Base) && !chanceOfferteSur(eff,act)) return "";
    const p = chancePersistanteForge(eff, n, act);
    const taux = p ? p.lancement : Math.min(100, pourcentagesForge(eff,n,act).calcP);
    const zone = p?.resteEnZone && p.zone !== taux ? " / " + nombreForge(p.zone) + "%" : "";
    return nombreForge(taux) + "%" + zone;
}

function compilerEffetsTexte(apercu = false) {
    // Une description sans pourcentage peut se terminer par « max 55% ».
    // Ne jamais lire ce plafond comme la chance du résumé de la Forge.
    const description = (eff, n, act) => {
        if (apercu) {
            if (sourceForge(eff) && parseFrenchFloat(eff.Valeur) > 0) {
                return nombreForge(parseFrenchFloat(eff.Valeur) * n) + (estUnSoinDeBase(eff.Nom) ? " PV" : " dégâts");
            }
            const chance = chanceVisibleForge(eff, n, act);
            if (chance) return chance;
        }
        return formatterTexteEffet(eff, n, act);
    };
    let descriptions = [];
    window.forgeState.actions.forEach(act => {
        let descBase = description(act.baseEffet, act.count, act);
        if (act.baseDuree > 0) descBase += ` <span style="color:#9333ea;">(+ ⏳ ${act.baseDuree} Trs)</span>`;
        
        // On sauvegarde un objet propre au lieu d'une simple phrase
        const elementAct = lienDeLAction(act);
        if (elementAct) descBase += ` · ${elementAct.icone} ${elementAct.nom}`;
        descriptions.push({
            nom: act.baseEffet.Nom,
            desc: descBase,
            isMod: false
        });
        // Son état offert, quand on n'y a mis aucun cran.
        const effElement = effetDeLElement(elementAct);
        if (effElement && !act.mods[effElement.id]) {
            descriptions.push({ nom: effElement.Nom, desc: description(effElement, 0, act) + " (offert)", isMod: true });
        }

        Object.keys(act.mods).forEach(modId => {
            const modEff = window.forgeState.effetsBDD.find(e => e.id === modId);
            if (modEff) {
                if (modEff.Nom === "Zone") {
                    let zoneLen = (act.zoneHexes && act.zoneHexes.length > 0) ? act.zoneHexes.length : act.mods[modId];
                    descriptions.push({
                        nom: "Zone",
                        desc: `${zoneLen} hexagone(s)`,
                        isMod: true,
                        isZone: true
                    });
                } else {
                    let descMod = description(modEff, act.mods[modId], act);
                    if (act.modsDuree && act.modsDuree[modId] > 0) descMod += ` <span style="color:#9333ea;">(+ ⏳ ${act.modsDuree[modId]} Trs)</span>`;
                    descriptions.push({
                        nom: modEff.Nom,
                        desc: descMod,
                        isMod: true
                    });
                }
            }
        });
    });
    return descriptions;
}

// === ÉDITEUR DE ZONE ===
window.ouvrirEditeurZone = function(idInst) {
    window.forgeState.zoneActionIdEnCours = idInst;
    const act = window.forgeState.actions.find(a => a.idInst === idInst);
    window.forgeState.selectedZoneHexes = [...(act.zoneHexes || [])];
    
    document.getElementById("modale-editeur-zone").style.display = "block";
    window.dessinerGrilleZone();
};

window.fermerEditeurZone = function(valider) {
    if (valider && window.forgeState.zoneActionIdEnCours) {
        const act = window.forgeState.actions.find(a => a.idInst === window.forgeState.zoneActionIdEnCours);
        act.zoneHexes = [...window.forgeState.selectedZoneHexes];
        
        const modZone = window.forgeState.effetsBDD.find(e => e.Nom === "Zone");
        if (modZone) {
            act.mods[modZone.id] = act.zoneHexes.length > 0 ? act.zoneHexes.length : 1;
        }
    }
    document.getElementById("modale-editeur-zone").style.display = "none";
    window.forgeState.zoneActionIdEnCours = null;
    window.rafraichirForge();
};

// (v392) Nico : « pour un sort de soin, quand on met une zone, que l'on puisse aussi
// sélectionner l'emplacement du personnage lanceur » : sa case se coche comme les autres.
const zoneSoinAvecLanceur = (act) => !!(act && act.baseEffet && estUnSoinDeBase(act.baseEffet.Nom));

window.clicHexagoneZone = function(q, r) {
    const act = window.forgeState.actions.find(a => a.idInst === window.forgeState.zoneActionIdEnCours);
    const hasDist = actionHasDistance(act);
    const isPlayer = (q === 0 && r === 0 && !hasDist && !zoneSoinAvecLanceur(act));

    if (isPlayer) return; 

    const isSelected = window.forgeState.selectedZoneHexes.some(h => h.q === q && h.r === r);

    if (isSelected) {
        window.forgeState.selectedZoneHexes = window.forgeState.selectedZoneHexes.filter(h => h.q !== q || h.r !== r);
        window.forgeState.selectedZoneHexes = purgeDisconnectedZoneHexes(window.forgeState.selectedZoneHexes, hasDist);
    } else {
        const target = {q, r};
        if (isConnectedToCenter(window.forgeState.selectedZoneHexes, target, hasDist)) {
            if (window.forgeState.selectedZoneHexes.length < 15) {
                window.forgeState.selectedZoneHexes.push(target);
            }
        }
    }

    window.dessinerGrilleZone();
};

// Les cases de zone qui se paient, pour le héros qui forge.
function casesZoneAPayer(nbCases) {
    return typeof window.casesZonePayantes === "function"
        ? window.casesZonePayantes(nbCases, window.forgeState && window.forgeState.statsPerso)
        : Math.max(0, nbCases - 1);
}

window.dessinerGrilleZone = function() {
    const svg = document.getElementById("zone-hex-grid");
    svg.innerHTML = "";

    const act = window.forgeState.actions.find(a => a.idInst === window.forgeState.zoneActionIdEnCours);
    const hasDist = actionHasDistance(act);

    const soinLanceur = zoneSoinAvecLanceur(act);
    document.getElementById("zone-description-texte").innerText = hasDist ? 
        "Cible à distance. N'importe quel hexagone est cliquable." : 
        soinLanceur ? "Soin au corps-à-corps. Les hexagones doivent toucher le lanceur (centre) ; sa propre case peut aussi être soignée."
        : "Sort au corps-à-corps. Les hexagones doivent toucher le lanceur (centre).";

    const modZone = window.forgeState.effetsBDD.find(e => e.Nom === "Zone");
    const costPC = modZone ? parseFrenchFloat(modZone.Cout_PT) : 1.5;

    const currentZoneCount = window.forgeState.selectedZoneHexes.length;
    // On remet la gratuité pour le 1er hexagone — et pour le Géomancien, la
    // 5e case payante est offerte aussi (casesZonePayantes, app.js).
    let finalCost = Math.max(0, casesZoneAPayer(currentZoneCount) * costPC);
    // (v427) Nico : « Zone (avec un % pour la première zone, puis des fixes.
    // 1 / 2 / 3 / 4 / 5 et +) » : le prix des cases cochées, palier par palier,
    // tel que la Forge le compte (coutDUneAction) — le % dépend de l'action.
    if (modZone && act) {
        const dureePlus = window.forgeState.effetsBDD.find(e => e.Nom === "Durée +");
        const essai = { ...act, zoneHexes: window.forgeState.selectedZoneHexes,
                        mods: { ...act.mods, [modZone.id]: Math.max(1, currentZoneCount) } };
        finalCost = Math.max(0, coutDUneAction(essai, window.forgeState.effetsBDD, window.forgeState.statsPerso,
                                               dureePlus ? parseFrenchFloat(dureePlus.Cout_PT) : 5).coutZone);
    }

    const affichage = document.getElementById("zone-cout-affichage");
    // Arrondi pour l'affichage seulement (un % peut tomber sur 2,6666…).
    affichage.innerText = finalCost === 0 ? "Gratuit" : `${Math.round(finalCost * 100) / 100} PC`;
    affichage.style.color = finalCost === 0 ? "#1b6e3a" : "#ff4c4c";

    const hexRadius = 25;
    const cx = 150;
    const cy = 150;

    for (let q = -2; q <= 2; q++) {
        let r1 = Math.max(-2, -q - 2);
        let r2 = Math.min(2, -q + 2);

        for (let r = r1; r <= r2; r++) {
            const isCenter = (q === 0 && r === 0);
            const isSelected = window.forgeState.selectedZoneHexes.some(h => h.q === q && h.r === r);
            // Le lanceur : une case grise et figée — sauf pour un soin, où elle se coche.
            const lanceurIci = isCenter && !hasDist;
            const isPlayer = lanceurIci && !soinLanceur;

            // MÊME GÉOMÉTRIE QUE LA MAP DE COMBAT (Plateau.js, hexToPixel) :
            // hexagones à bord plat en haut. On choisit la zone sur la forme
            // exacte qu'elle aura sur le plateau.
            const x = cx + hexRadius * 1.5 * q;
            const y = cy + hexRadius * Math.sqrt(3) * (r + q / 2.0);

            let fillColor = "transparent";
            if (isPlayer) fillColor = "gray";
            else if (isSelected) fillColor = "rgba(255, 76, 76, 0.8)";
            else fillColor = "rgba(59, 130, 246, 0.1)";

            const polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
            
            let points = "";
            for(let i=0; i<6; i++) {
                let angle = Math.PI / 3 * i;          // coins à 0°, 60°… : bord plat en haut
                points += `${x + hexRadius * Math.cos(angle)},${y + hexRadius * Math.sin(angle)} `;
            }
            
            polygon.setAttribute("points", points.trim());
            polygon.setAttribute("fill", fillColor);
            polygon.setAttribute("stroke", "rgba(0,0,0,0.2)");
            polygon.setAttribute("stroke-width", "1");
            polygon.style.cursor = isPlayer ? "default" : "pointer";
            if (lanceurIci) polygon.setAttribute("data-lanceur", soinLanceur ? "soin" : "fige");
            
            polygon.onclick = () => window.clicHexagoneZone(q, r);

            svg.appendChild(polygon);

            if (lanceurIci) {
                const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
                text.setAttribute("x", x);
                text.setAttribute("y", y + 4);
                text.setAttribute("text-anchor", "middle");
                text.setAttribute("fill", "white");
                text.setAttribute("font-size", "12");
                text.textContent = "⚔️";
                text.style.pointerEvents = "none";
                svg.appendChild(text);
            }
        }
    }
};

// =========================================================================
//  LE CAP DE FATIGUE D'UNE COMPÉTENCE
// =========================================================================
//  Combien une technique peut coûter, selon la caractéristique qu'elle
//  mobilise. Ce n'était qu'une droite ((carac-5)*10) : chaque point valait
//  toujours dix de plus. La vraie table n'est pas une droite — un 15 vaut
//  bien plus qu'un 14 (75 → 90, +15 au lieu de +10), pendant qu'un 16 ne
//  reprend que dix (90 → 100). On la fige donc telle quelle plutôt que de
//  chercher une formule qui la retomberait par hasard.
//
//  Elle ne connaît aucune race elle-même : l'écart humain (110 au lieu de 100
//  à carac 16) n'est pas un cas à part ici, il vient tout seul de l'atout de
//  peuple déjà existant (voir bonusRaceFatigue, app.js) qu'on rajoute
//  par-dessus, exactement comme sur le reste de la réserve d'énergie d'un
//  personnage. Un Humain a plus de coffre partout ; ses techniques n'y
//  échappent pas.
window.TABLE_CAP_FATIGUE = { 8: 15, 9: 25, 10: 35, 11: 45, 12: 55, 13: 65, 14: 75, 15: 90, 16: 100 };

window.capFatigueDeCarac = function(caracMoyenne, perso) {
    const table = window.TABLE_CAP_FATIGUE;
    const c = Math.floor(caracMoyenne);
    let base;
    if (c <= 8) base = table[8];
    else if (c >= 16) base = table[16] + (c - 16) * 10;   // au-delà de 16 : personne n'y va, mais on ne casse rien
    else base = table[c];

    const bonusRace = window.bonusRaceFatigue ? window.bonusRaceFatigue(perso || {}) : 0;
    return base + bonusRace;
};

// CE QUI NE COMPTE PAS DANS L'INITIATIVE. L'initiative d'une carte, c'est ce
// qui reste de 100 une fois la fatigue payée : plus une carte coûte, plus elle
// part tard. Certains effets en sont exemptés — leur coût est « remboursé » à
// l'initiative : l'Absorption depuis toujours, et (règle de Nico) le Contre,
// l'Aveuglement, la Brûlure, l'Empoisonnement, le Glacé, l'Électrifié, la Peur
// et la Confusion. Ils coûtent toujours leur fatigue, mais ne retardent pas
// la carte.
window.MOTS_HORS_INITIATIVE = ["absorption", "contre", "aveugl", "brûl", "brul", "empoison",
                               "glac", "électrifi", "electrifi", "peur", "confusion"];
window.horsInitiative = function(nom) {
    const n = (nom || "").toLowerCase();
    return window.MOTS_HORS_INITIATIVE.some(mot => n.includes(mot));
};

// =========================================================================
//  LES RÈGLES DES SOUS-EFFETS, EN UN SEUL ENDROIT
// =========================================================================
//  Sorties de rafraichirForge pour servir à DEUX lecteurs : les menus de la
//  Forge, et LIA (l'aide à la création), qui doit respecter exactement les
//  mêmes règles que le joueur. `etatSousEffet` rend :
//    "masque"       il n'apparaît pas (une 3e caractéristique, une 2e attaque) ;
//    "incompatible" il apparaît grisé (« non compatible ») ;
//    "ok"           il se pose.
// Poussée est un déplacement forcé instantané : la Persistance de terrain, la Zone et la
// Durée étalement dégâts n'ont pas de sens dessus (pas de terrain modifié, pas de zone, pas
// d'étalement dans le temps). On grise ces mods (visibles, mais non sélectionnables) plutôt
// que de les cacher, pour que ce soit clair que le choix n'est pas ouvert.
const NOMS_INCOMPATIBLES_POUSSEE = ["persistance terrain", "zone", "durée étalement dégâts"];
const actionContientPoussee = (act) => {
    if ((act.baseEffet.Nom || "").toLowerCase().includes("pouss")) return true;
    return Object.keys(act.mods).some(modId => {
        const m = window.forgeState.effetsBDD.find(e => e.id === modId);
        return m && (m.Nom || "").toLowerCase().includes("pouss");
    });
};

// L'Illusion est un leurre statique, fixe : le mod "Zone" n'a pas de sens dessus.
const actionContientIllusion = (act) => {
    if ((act.baseEffet.Nom || "").toLowerCase().includes("illusion")) return true;
    return Object.keys(act.mods).some(modId => {
        const m = window.forgeState.effetsBDD.find(e => e.id === modId);
        return m && (m.Nom || "").toLowerCase().includes("illusion");
    });
};

// L'ÉTALEMENT NE S'ACCROCHE QU'À UN MONTANT. Il divise des DÉGÂTS ou des
// SOINS par un nombre de tours : le poser sur un état altéré (un
// étourdissement, une provocation) n'a aucun sens — il n'y a rien à
// diviser. Il ne peut donc se greffer que sur une attaque, un soin, une
// Zone ou une Distance : les actions par lesquelles un coup ou un soin
// arrive. Un bouclier n'est pas un soin, et ne s'étale pas.
const estUnModEtalement = (nomLower) => {
    const n = (nomLower || "").trim();
    return n === "dot" || n.includes("étalement") || n.includes("etalement");
};
const estUnSoinDeBase = (nom) => {
    const n = (nom || "").toLowerCase();
    return (n.includes("soin") || n.includes("guérison") || n.includes("guerison")) && !n.includes("bouclier");
};
// Une action qui fait des dégâts MAGIQUES : l'Attaque Magique, la Distorsion
// mentale, Ténèbres (celles qui sont des sorts, pas des soins).
const actionADegatsMagiques = (act) => {
    const n = ((act && act.baseEffet && act.baseEffet.Nom) || "").toLowerCase();
    return n.includes("attaque magique") || (typeof window.estDistorsionMentale === "function" ? window.estDistorsionMentale(n) : /distorsion|pouvoir/i.test(n))
        || (typeof window.estSortDeClasse === "function" && window.estSortDeClasse(n));
};
const actionAccepteEtalement = (act) => {
    if (!act || !act.baseEffet) return false;
    if (estUneAttaqueDeBase(act.baseEffet.Nom) || estUnSoinDeBase(act.baseEffet.Nom)) return true;
    const nom = (act.baseEffet.Nom || "").toLowerCase();
    return nom.includes("zone") || nom.includes("distance");
};


function etatSousEffet(mod, actionCourante, activeTags) {
    if (!mod) return "masque";
    const tags = activeTags || getActiveTags();
    const liste = window.forgeState.actions;
    if (mouvementForge(actionCourante?.baseEffet)) return "masque";
    if (mouvementForge(mod)) return ajoutPossible(mod) ? "ok" : "masque";
    if (actionCourante && !actionCourante.mods[mod.id]) {
        if (soutienForge(mod) && !ajoutPossible(mod)) return "masque";
        if (!soutienForge(mod) && erreurComposition(liste.map(a=>a===actionCourante ?
            {...a,mods:{...a.mods,[mod.id]:1}} : a))) return "incompatible";
    }
    // 🔻 Sécurité pour bloquer les attaques dans les menus déroulants
    const aDejaUneAttaque = window.forgeState.actions.some(act => estUneAttaqueDeBase(act.baseEffet.Nom));
    // Un soin sur la carte, c'est aussi un montant qu'on peut étaler.
    const aDejaUnSoin = window.forgeState.actions.some(act => estUnSoinDeBase(act.baseEffet.Nom));
    // Ce que la carte porte déjà, toutes actions confondues (socle ou sous-effet).
    const nomsSurLaCarte = [];
    window.forgeState.actions.forEach(act => {
        nomsSurLaCarte.push(((act.baseEffet && act.baseEffet.Nom) || "").toLowerCase());
        Object.keys(act.mods || {}).forEach(id => {
            const eff = window.forgeState.effetsBDD.find(e => e.id === id);
            if (eff) nomsSurLaCarte.push((eff.Nom || "").toLowerCase());
        });
    });
    const carteADejaUnEtalement = nomsSurLaCarte.some(n => estUnModEtalement(n));
    const carteADejaUnePersistance = nomsSurLaCarte.some(n => n.includes("persistance"));

    const isLocked = tags.size >= 2 && mod.Modificateur !== "AUCUN" && !tags.has(String(mod.Modificateur).toUpperCase());
    const isAttackLocked = aDejaUneAttaque && estUneAttaqueDeBase(mod.Nom);
    // (v391) Un seul soin par technique : un sous-effet de soin non plus, s'il y en a déjà un.
    const isSoinLocked = aDejaUnSoin && estUnSoinDeBase(mod.Nom);
    if (isLocked || isAttackLocked || isSoinLocked) return "masque";

    const estActionPoussee = !!actionCourante && actionContientPoussee(actionCourante);
    const estActionIllusion = !!actionCourante && actionContientIllusion(actionCourante);
    const nomModLower = (mod.Nom || "").toLowerCase();
    // Une carte qui a déjà Poussée (socle ou mod) ne peut pas en reposer une deuxième
    // couche par-dessus : le sous-effet Poussée redeviendrait redondant avec lui-même.
    const estIncompatiblePoussee = estActionPoussee &&
        (NOMS_INCOMPATIBLES_POUSSEE.includes(nomModLower) || nomModLower.includes("pouss"));
    const estIncompatibleIllusion = estActionIllusion && mod.Nom === "Zone";
    // Empoisonnement doit toujours être lié à une source de dégât (une attaque
    // quelque part sur la carte), sinon aucun type de dégât n'est déterminable.
    const estIncompatiblePoison = !aDejaUneAttaque && nomModLower.includes("poison");
    // L'étalement divise les DÉGÂTS ou les SOINS de la carte par un nombre de
    // tours : sur une carte qui ne frappe ni ne soigne (un pur contrôle) il n'y a
    // rien à étaler, et sur une action qui ne porte ni coup ni soin (un état
    // altéré) il n'y a rien à quoi l'accrocher.
    const estIncompatibleEtalement = estUnModEtalement(nomModLower)
        && (!(aDejaUneAttaque || aDejaUnSoin) || !actionAccepteEtalement(actionCourante));
    // PAS DE PERSISTANCE SUR UN SOIN (règle de Nico) : un soin peut
    // porter une Zone, jamais une Persistance terrain — il n'y a plus
    // de nappe qui soigne au sol.
    const estIncompatiblePersistanceSoin = nomModLower.includes("persistance")
        && !!actionCourante && estUnSoinDeBase(actionCourante.baseEffet.Nom);
    // PAS DE PERSISTANCE SUR UN DOT (règle de Nico) : des dégâts
    // étalés ne se reposent pas en nappe au sol. La carte choisit
    // l'un ou l'autre : l'Étalement grise la Persistance, et
    // réciproquement, où qu'ils soient posés sur la carte.
    const estIncompatiblePersistanceDot = (nomModLower.includes("persistance") && carteADejaUnEtalement)
        || (estUnModEtalement(nomModLower) && carteADejaUnePersistance);
    // (v468) Nico : « sur Contre et Absorption, retirer le fait de pouvoir les mettre sur une zone » : une action
    // qui porte l'un des deux (socle ou sous-effet) n'a pas de Zone, et une action en Zone ne prend ni l'un ni l'autre.
    // (v513) Nico : « fais en sorte de ne pas pouvoir mettre de zone sur un bouclier » : le bouclier rejoint la règle.
    const estContreOuAbsorption = (n) => { const x = String(n || "").toLowerCase().trim(); return x === "contre" || x.includes("absorption") || x.includes("bouclier"); };
    const nomDuMod = (id) => ((window.forgeState.effetsBDD.find(e => e.id === id) || {}).Nom || "");
    const actionPorteCA = !!actionCourante && (estContreOuAbsorption(actionCourante.baseEffet && actionCourante.baseEffet.Nom)
        || Object.keys(actionCourante.mods || {}).some(id => estContreOuAbsorption(nomDuMod(id))));
    const actionPorteZone = !!actionCourante && Object.keys(actionCourante.mods || {}).some(id => nomDuMod(id) === "Zone");
    const estIncompatibleZoneCA = !aDejaUneAttaque && ((mod.Nom === "Zone" && actionPorteCA) || (estContreOuAbsorption(mod.Nom) && actionPorteZone));
    // LUMIÈRE (Chasseur de mages) : elle fait passer un sort outre la
    // défense magique — il lui faut donc une action à dégâts magiques.
    const estIncompatibleLumiere = (nomModLower.startsWith("lumi") || nomModLower === "magie du sang")
        && !actionADegatsMagiques(actionCourante);
    // Même règle pour le menu, les boutons + et un changement d’arme.
    const estIncompatibleDistance = mod.Nom === "Distance"
        && typeof window.distancePermiseSurAction === "function"
        && !window.distancePermiseSurAction(actionCourante, window.forgeState.armePrincipale);
    return (estIncompatiblePoussee || estIncompatibleIllusion || estIncompatiblePoison || estIncompatibleEtalement
            || estIncompatiblePersistanceSoin || estIncompatiblePersistanceDot || estIncompatibleDistance
            || estIncompatibleLumiere || estIncompatibleZoneCA) ? "incompatible" : "ok";
}
window.etatSousEffetForge = etatSousEffet;


// LE COÛT D'UNE ACTION DE LA FORGE (en PC) et ce qu'elle rend à l'initiative.
// `plein` : le même coût SANS la ristourne de l'étalement — la PUISSANCE de
// l'action, celle qui décide de la surpuissance (v241 : « une compétence avec
// surpuissance, il ne l'a pas prise en compte car c'est mis en DOT »). Sortie
// de rafraichirForge pour servir aussi au combat (fatigueDeSurpuissance).
function coutDUneAction(act, bdd, statsPerso, coutDureePlus, partage) {
    let initBonus = 0;
    // (v355) L'ORACLE, niveau 3 : « Initiative + » lui coûte 40 % de moins.
    // L'initiative qu'il rend reste la même (+8 par cran) : le remboursement
    // suit le prix payé.
    const atoutForge = (statsPerso && typeof window.atoutRace === "function") ? (window.atoutRace(statsPerso) || {}) : {};
    const partInitPlus = 1 - Math.min(100, Math.max(0, Number(atoutForge.reductionInitiativePlus) || 0)) / 100;
    // (v427) Nico : « possibilité de mettre une valeur ou un %, fixe ou % au choix »
    // pour le coût de la Persistance. En %, elle ne coûte rien ICI : sa part se
    // calcule sur le coût de toute la carte (pourcentPersistance, rafraichirForge).
    let pourcentPersistance = 0;
    const persistanceEnPourcent = (eff) => {
        if (!eff || !(eff.Nom || "").toLowerCase().includes("persistance") || typeof window.reglagesPersistance !== "function") return false;
        const r = window.reglagesPersistance(eff);
        if (r.coutEnPourcent) pourcentPersistance = Math.max(pourcentPersistance, r.coutPourcent);
        return r.coutEnPourcent;
    };
    const coutPT = (eff) => persistanceEnPourcent(eff) ? 0
        : parseFrenchFloat(eff.Cout_PT) * (eff.Nom === "Initiative +" ? partInitPlus : 1);
    let baseActionCost = coutPT(act.baseEffet) * act.count;
    let coutDureeBase = (act.baseDuree || 0) * coutDureePlus;
    
    let coutMods = 0;
    // (v427) Les cases de zone (leur coût) et le % de la 1re case payante.
    let coutZone = 0, pctZone = partage?.pctZone || 0, coutPersistanceAction = 0;
    let aDOT = !!partage?.aDOT;
    let diviseurDOT = partage?.diviseurDOT || DIVISEUR_ETALEMENT;
    // LA RISTOURNE DE L'ÉTALEMENT NE VAUT QUE POUR LES DÉGÂTS ET LES SOINS
    // (Nico, v237 : « être sûr qu'il se fasse uniquement sur les dégâts et
    // les soins ») — ni la Zone, ni la Distance (qui y avaient droit
    // jusqu'ici), ni les effets associés (états, Durée +, etc.). On met donc
    // de côté la part « étalable » du coût : le socle s'il frappe ou soigne.
    // Un bouclier n'est pas un soin : il ne s'étale pas.
    const soigne = (nom) => {
        const n = (nom || "").toLowerCase();
        return (n.includes("soin") || n.includes("guérison") || n.includes("guerison")) && !n.includes("bouclier");
    };
    const estPartEtalable = (nom) => estUneAttaqueDeBase(nom) || soigne(nom);
    let coutEtalable = estPartEtalable(act.baseEffet.Nom) ? baseActionCost + coutDureeBase : 0;

    if (act.baseEffet.Nom === "Initiative +") {
        const baseVal = parseFrenchFloat(act.baseEffet.Valeur) || 8;
        initBonus += act.count * (baseVal + coutPT(act.baseEffet) * 5);
    }
    // Le coût d'un effet hors initiative (Absorption, Contre, états…) est
    // rendu à l'initiative : il ne retarde pas la carte.
    if (window.horsInitiative(act.baseEffet.Nom)) {
        initBonus += baseActionCost * 5;
    }

    Object.keys(act.mods).forEach(modId => {
        const modCount = act.mods[modId];
        const modEff = (bdd || []).find(e => e.id === modId);

        if (modEff) {
            if (modEff.Nom === "Initiative +") {
                const baseVal = parseFrenchFloat(modEff.Valeur) || 8;
                initBonus += modCount * (baseVal + coutPT(modEff) * 5);
            }
            // Même remboursement pour un sous-effet hors initiative.
            if (window.horsInitiative(modEff.Nom)) {
                initBonus += (parseFrenchFloat(modEff.Cout_PT) * modCount) * 5;
            }

            let coutCeMod = 0;
            if (modEff.Nom === "Zone") {
                let zoneLen = (act.zoneHexes && act.zoneHexes.length > 0) ? act.zoneHexes.length : modCount;
                // On remet le premier hexagone gratuit ici aussi ! (Et la
                // 5e case payante du Géomancien.)
                const payantes = typeof window.casesZonePayantes === "function"
                    ? window.casesZonePayantes(zoneLen, statsPerso)
                    : Math.max(0, zoneLen - 1);
                // (v427) Nico : « Zone (avec un % pour la première zone, puis
                // des fixes. 1 / 2 / 3 / 4 / 5 et +) » : palier par palier
                // (coutCasesZone, app.js) ; le % de la 2e case (v429 : la 1re
                // est offerte) se compte après la boucle, sur le reste de l'action.
                const z = typeof window.coutCasesZone === "function"
                    ? window.coutCasesZone(modEff, payantes, parseFrenchFloat(modEff.Cout_PT))
                    : { fixe: parseFrenchFloat(modEff.Cout_PT) * payantes, pct: 0 };
                coutCeMod = z.fixe;
                coutZone += z.fixe;
                pctZone = z.pct;
            } else if (modEff.Nom === "DOT" || modEff.Nom === "Durée étalement dégâts") {
                aDOT = true;
                diviseurDOT = diviseurEtalement(modEff, statsPerso);
            } else {
                coutCeMod = coutPT(modEff) * modCount;
            }

            // Surcoût lié au bouton ⏳ de CE sous-effet
            let currentModDuree = (act.modsDuree && act.modsDuree[modId]) || 0;
            coutCeMod += currentModDuree * coutDureePlus;
            // (v466) Nico : « pour la 2e case de la zone, le % de coût du sort ne s'applique pas à la Persistance ».
            if ((modEff.Nom || "").toLowerCase().includes("persistance")) coutPersistanceAction += coutCeMod;
            coutMods += coutCeMod;
            if (estPartEtalable(modEff.Nom)) coutEtalable += coutCeMod;
        }
    });

    // (v427) Nico : « Zone (avec un % pour la première zone, … ) » : la 1re
    // case payante réglée en % coûte ce % du coût de la technique — tout le
    // reste de l'action (socle, durées, autres sous-effets), avant la ristourne
    // de l'étalement. Comme le reste de la Zone, elle ne s'étale pas.
    if (pctZone > 0) {
        const coutPremiere = (baseActionCost + coutDureeBase + coutMods - coutZone - coutPersistanceAction) * pctZone / 100;
        coutMods += coutPremiere;
        coutZone += coutPremiere;
    }

    let coutActionTotale = baseActionCost + coutDureeBase + coutMods;
    // Seule la part étalable est divisée ; le reste se paie plein pot.
    if (aDOT) coutActionTotale = (coutActionTotale - coutEtalable) + coutEtalable / diviseurDOT;
    return { cout: coutActionTotale, plein: baseActionCost + coutDureeBase + coutMods, initBonus, coutZone, pourcentPersistance, pctZone, aDOT, diviseurDOT };
}
window.coutDUneActionForge = coutDUneAction;

// LA PUISSANCE D'UNE CARTE FORGÉE (v241) : la fatigue qui décide de sa
// surpuissance, celle d'AVANT la ristourne de l'étalement — un sort de 80 mis
// en DOT ne coûte plus que 62 de fatigue, mais il frappe toujours comme un
// sort de 80. Les cartes forgées depuis la portent (Fatigue_Surpuissance) ;
// pour celles d'avant, on refait le compte de la Forge sur leurs composants
// (coutDUneAction) : sans étalement, c'est leur fatigue, telle quelle.
// v267 (Nico : « pour la surpuissance sur les DOT, le cap de fatigue de 70 et
// de 100 doit être atteint APRÈS la réduction due à l'étalement ») : la
// puissance d'une carte est sa fatigue telle qu'elle se paie, ristourne de
// l'étalement comprise. Le compte d'avant l'étalement ne sert plus.
window.SURPUISSANCE_APRES_ETALEMENT = true;
window.fatigueDeSurpuissance = function(carte, perso) {
    if (!carte) return 0;
    const fatigue = Number(carte.Fatigue) || 0;
    if (window.SURPUISSANCE_APRES_ETALEMENT) return fatigue;
    const ecrite = Number(carte.Fatigue_Surpuissance) || 0;
    if (ecrite > 0) return Math.max(fatigue, ecrite);
    const actions = (carte.Composants && Array.isArray(carte.Composants.actions)) ? carte.Composants.actions : [];
    if (actions.length === 0) return fatigue;
    const cache = window.EFFETS_BDD_CACHE || {};
    const bdd = Object.keys(cache).map(id => ({ ...cache[id], id }));
    const dureePlus = bdd.find(e => e.Nom === "Durée +");
    const coutDureePlus = dureePlus ? parseFrenchFloat(dureePlus.Cout_PT) : 5;
    let cout = 0, plein = 0;
    try {
        actions.forEach(a => {
            const baseEffet = bdd.find(e => e.id === a.baseEffetId);
            if (!baseEffet) return;
            const c = coutDUneAction({ baseEffet, count: a.count || 1, mods: a.mods || {}, zoneHexes: a.zoneHexes || [],
                                       baseDuree: a.baseDuree || 0, modsDuree: a.modsDuree || {} }, bdd, perso || null, coutDureePlus);
            cout += c.cout;
            plein += c.plein;
        });
    } catch (e) { return fatigue; }
    if (!(cout > 0) || plein <= cout + 1e-9) return fatigue;
    // Le grimoire n'a pas bougé depuis la forge : le compte exact. Sinon, la
    // même part de ristourne, appliquée à la fatigue enregistrée.
    if (Math.floor(cout * 5) === fatigue) return Math.max(fatigue, Math.floor(plein * 5));
    return Math.max(fatigue, Math.floor(fatigue * plein / cout));
};

// (v541) LE BILAN CHIFFRÉ D'UNE CARTE (coût, fatigue, cap, initiative), sans
// rien dessiner : la Forge le lit à chaque retouche, et le Grimoire des
// techniques (grimoire_techniques.js) le lit pour chaque technique, avec le
// héros ouvert dans la Forge, pour cacher celles qui dépassent son cap.
function bilanDesActions(actions) {
    let totalPC = 0;
    let initBonusNet = 0;
    const activeTags = getActiveTags(actions);

    // Récupération dynamique de la BDD pour Durée+
    const effetDureePlus = window.forgeState.effetsBDD.find(e => e.Nom === "Durée +");
    const coutDureePlus = effetDureePlus ? parseFrenchFloat(effetDureePlus.Cout_PT) : 5;
    const maxDureeStacks = effetDureePlus ? getMaxStacks(effetDureePlus) : 1;

    // La puissance de la carte : son coût sans la ristourne de l'étalement.
    let totalPCPlein = 0;
    let pourcentPersistance = 0;
    // Une seule dépense fixe de type. Le pourcentage de zone et la
    // réduction de l'étalement portent sur les deux montants.
    const [premiere, ...autres] = blocForge(actions);
    let partage;
    const ordre = premiere ? [premiere,...actions.filter(a=>a!==premiere)] : actions;
    ordre.forEach(act => {
        const c = coutDUneAction(act, window.forgeState.effetsBDD, window.forgeState.statsPerso, coutDureePlus,
            autres.includes(act) ? partage : null);
        if (act === premiere) partage = c;
        totalPC += c.cout;
        totalPCPlein += c.plein;
        initBonusNet += c.initBonus;
        pourcentPersistance = Math.max(pourcentPersistance, c.pourcentPersistance || 0);
    });
    // (v427) Nico : « coût en fatigue de l'effet Persistance : une valeur ou un % ».
    // En %, la Persistance coûte cette part de tout le reste de la carte.
    if (pourcentPersistance > 0) {
        totalPC += totalPC * pourcentPersistance / 100;
        totalPCPlein += totalPCPlein * pourcentPersistance / 100;
    }

    const caracs = window.forgeState.caracs || {};
    let statsTable = {
        "FORCE": caracs.force ?? 8, "DEXTÉRITÉ": caracs.dex ?? 8,
        "CONSTITUTION": caracs.con ?? 8, "INTELLIGENCE": caracs.int ?? 8,
        "SAGESSE": caracs.sag ?? 8, "CHARISME": caracs.cha ?? 8
    };

    let capFatigue = window.capFatigueDeCarac(8, window.forgeState.statsPerso);
    if (activeTags.size > 0) {
        let somme = 0;
        activeTags.forEach(c => { somme += statsTable[c] || 8; });
        capFatigue = window.capFatigueDeCarac(somme / activeTags.size, window.forgeState.statsPerso);
    }

    const fatigueConsommee = Math.floor(totalPC * 5);
    const initiative = Math.max(0, 100 - fatigueConsommee) + initBonusNet;

    // LA PUISSANCE DE LA CARTE (v241) : sa fatigue sans la ristourne de
    // l'étalement. C'est elle qui donne la surpuissance (fatigueDeSurpuissance).
    // v267 : la surpuissance se juge sur la fatigue payée, après l'étalement.
    const fatigueSurpuissance = window.SURPUISSANCE_APRES_ETALEMENT ? fatigueConsommee : Math.max(fatigueConsommee, Math.floor(totalPCPlein * 5));
    return { totalPC, activeTags, coutDureePlus, maxDureeStacks, fatigueConsommee, capFatigue, initiative, fatigueSurpuissance,
             capDepasse: fatigueConsommee >= capFatigue, capErreur: fatigueConsommee > capFatigue };
}

// Le livre réunit les familles compatibles, sans changer les identifiants
// des effets ni le calcul des coûts partagé avec la Forge développeur.
function typeDeForge(eff) {
    const nom = nettoyerNomEffet(eff.Nom).toLowerCase();
    if (estUnModEtalement(nom)) return "Étalement des dégâts";
    if (/^durée\s*\+$/.test(nom)) return "Durée +";
    if (/^initiative/.test(nom)) return "Initiative +";
    if (/^persistance/.test(nom)) return "Persistance terrain";
    if (/^(zone|distance)$/.test(nom)) return nettoyerNomEffet(eff.Nom);
    return "";
}
const sourceForge = eff => estUneAttaqueDeBase(eff.Nom) || estUnSoinDeBase(eff.Nom);
const mouvementForge = e => /^(bond|repli)$/i.test(e?.Nom?.trim());
const soutienForge = e => /^(purification|absorption|contre|bouclier(?: magique)?)$/i.test(e.Nom.trim());
const attaqueForge = a => estUneAttaqueDeBase(a.baseEffet.Nom);
const elementsDuBloc = actions => {
    const bdd = window.forgeState.effetsBDD;
    return actions.flatMap(a => [a.baseEffet, ...Object.keys(a.mods).map(id => bdd.find(e=>e.id===id)).filter(Boolean)]);
};
function blocForge(actions) {
    const bloc = actions.filter(a=>!mouvementForge(a.baseEffet));
    // Le porteur des types est prioritairement l'attaque, quel que soit l'ordre d'exécution.
    const porteur = bloc.find(attaqueForge) || bloc.find(a=>sourceForge(a.baseEffet)) || bloc[0];
    return porteur ? [porteur,...bloc.filter(a=>a!==porteur)] : [];
}
function partagerTypes(actions) {
    const [porteur,...autres] = blocForge(actions);
    for (const a of autres) transmettreTypes(a,porteur);
    // Si l'élément du deuxième sort était déjà un état acheté, conserver
    // les crans sur la ligne qui porte aussi le bonus élémentaire.
    for (const a of [porteur,...autres]) {
        if (!a?.element) continue;
        const id = effetDeLElement(elementDeLAction(a))?.id;
        if (!id || a.mods[id]) continue;
        const ancien = actions.find(b=>b.mods[id]);
        if (!ancien) continue;
        a.mods[id] = ancien.mods[id];
        delete ancien.mods[id];
        if (ancien.modsDuree?.[id]) {
            (a.modsDuree ||= {})[id] = ancien.modsDuree[id];
            delete ancien.modsDuree[id];
        }
    }
}
function elementsPresents(actions, sauf) {
    const noms = elementsDuBloc(actions).map(e=>window.etatDeLEffet?.(e.Nom) || e.Nom);
    return new Set([...actions.filter(a=>a!==sauf).map(a=>a.element).filter(Boolean),
        ...(window.ELEMENTS_MAGIQUES||[]).filter(el=>el.etat && noms.includes(el.etat)).map(el=>el.id)]);
}
function elementsInterdits(sauf) {
    const pris = new Set(elementsPrisSurLaCarte(sauf));
    const presents = elementsPresents(window.forgeState.actions,sauf);
    if (presents.size >= 2) for (const el of window.ELEMENTS_MAGIQUES || []) {
        if (!presents.has(el.id)) pris.add(el.id);
    }
    return [...pris];
}
function erreurComposition(actions, arme = window.forgeState.armePrincipale) {
    const bloc = actions.filter(a=>!mouvementForge(a.baseEffet));
    const effets = elementsDuBloc(bloc);
    const attaque = bloc.some(attaqueForge);
    if (effets.some(e=>e.Nom==="Distance") && !window.armePermetDistance(arme)
        && effets.some(e=>/attaque (l[ée]g[èe]re|lourde)|mains? nues?|dégâts physiques/i.test(e.Nom)))
        return "Retire la distance pour utiliser une attaque de corps à corps.";
    if (elementsPresents(bloc).size > 2) return "Deux éléments magiques au maximum.";
    if (!attaque && effets.some(soutienForge) && effets.some(e=>!soutienForge(e) && !typeDeForge(e)
        && !estUnSoinDeBase(e.Nom) && !mouvementForge(e) && !/bénédiction|inspiration|esquive|protection|rempart/i.test(e.Nom)))
        return "Ajoute une attaque pour combiner cet effet offensif avec une protection.";
    if (!attaque && effets.some(e=>/bouclier|absorption|^contre$/i.test(e.Nom)) && effets.some(e=>e.Nom==="Zone"))
        return "La protection seule ne peut pas cibler une zone.";
    const bonds = actions.filter(a=>/^bond$/i.test(a.baseEffet.Nom));
    if (actions.filter(a=>/^repli$/i.test(a.baseEffet.Nom)).length > 1) return "Un seul Repli par compétence.";
    if (bonds.length > 2 || (bonds.length === 2 && (!bloc.length || actions.indexOf(bonds[0]) > actions.indexOf(bloc[0])
        || actions.indexOf(bonds[1]) < actions.indexOf(bloc.at(-1)))))
        return "Place un Bond avant et un Bond après la compétence.";
    return "";
}
const nouvelleAction = (eff, lien) => ({
    idInst:"ACT_" + Math.random().toString(36).substring(2,9), baseEffet:eff,
    count:1, mods:{}, zoneHexes:[], baseDuree:0, modsDuree:{}, ...lien
});
function insererAction(actions, eff, lien) {
    const ajout = nouvelleAction(eff,lien);
    let pos = actions.length;
    const bloc = actions.filter(a=>!mouvementForge(a.baseEffet));
    if (!mouvementForge(eff) && bloc.length) {
        const dernier = bloc.filter(a=>sourceForge(a.baseEffet)).at(-1);
        pos = actions.indexOf(dernier || bloc.at(-1)) + 1;
        if (estUneAttaqueDeBase(eff.Nom)) {
            const autre = bloc.find(attaqueForge);
            pos = autre ? actions.indexOf(autre)+1 : actions.indexOf(bloc[0]);
        }
    }
    const suite = [...actions];
    suite.splice(pos,0,ajout);
    return suite;
}
function ajoutPossible(eff) {
    const {actions} = window.forgeState;
    if (estAttaqueMagiqueForge(eff.Nom) && !(window.ELEMENTS_MAGIQUES||[]).some(el=>!elementsInterdits().includes(el.id))) return false;
    const suite = insererAction(actions,eff);
    if (erreurComposition(suite) || getActiveTags(suite).size > 2) return false;
    // Le calcul d'essai ne doit pas déplacer les modificateurs du brouillon.
    const copie = suite.map(a=>({...a,mods:{...a.mods},modsDuree:{...a.modsDuree}}));
    partagerTypes(copie);
    return !bilanDesActions(copie).capErreur;
}
// Une seule copie éditable. Le changement d'ordre et le retrait d'une
// attaque ne doivent pas emporter le tracé ni les tours déjà achetés.
function transmettreTypes(de, vers) {
    const bdd = window.forgeState.effetsBDD;
    for (const id of Object.keys(de.mods)) {
        const e = bdd.find(e => e.id === id);
        if (!e || !typeDeForge(e)) continue;
        if (!vers.mods[id]) {
            vers.mods[id] = de.mods[id];
            if (e.Nom === "Zone") vers.zoneHexes = de.zoneHexes || [];
            if (de.modsDuree?.[id]) (vers.modsDuree ||= {})[id] = de.modsDuree[id];
        }
        delete de.mods[id];
        if (de.modsDuree) delete de.modsDuree[id];
        if (e.Nom === "Zone") de.zoneHexes = [];
    }
}

function menusDuLivre(act, bilan) {
    const {effetsBDD, armePrincipale, actions} = window.forgeState;
    const groupe = blocForge(actions);
    if (act !== (groupe[0] || actions[0])) return "";
    const types = [], effets = [];
    const vus = new Set(elementsDuBloc(actions.filter(a=>!mouvementForge(a.baseEffet))).map(e=>nettoyerNomEffet(e.Nom).toLocaleLowerCase("fr")));
    const duree = effetsBDD.find(e => typeDeForge(e) === "Durée +");
    const possible = (variante,origine=act) => !bilanDesActions(actions.map(a => a === origine ? variante : a)).capErreur;
    // (v673) Un seul « Durée + » par compétence : plusieurs effets possibles, le panneau demande lequel (choisirDureeForge).
    const cibles = [];
    const proposerDuree = (act,eff,id) => {
        if (!duree || !(parseFrenchFloat(eff.Tours) > 0) || !window.accepteDureePlus(eff.Nom)) return;
        cibles.push({act, id, nom: typeDeForge(eff) || nettoyerNomEffet(eff.Nom), n: (id ? act.modsDuree?.[id] : act.baseDuree) || 0});
    };
    for (const a of groupe) {
        proposerDuree(a,a.baseEffet,null);
        for (const e of effetsBDD) if (a.mods[e.id]) proposerDuree(a,e,e.id);
    }
    const pris = cibles.find(c=>c.n), {act: porteur, id: idPorte, n: tours} = pris || cibles[0] || {};
    const encore = porteur && tours < bilan.maxDureeStacks && possible(idPorte
        ? {...porteur, modsDuree:{...porteur.modsDuree,[idPorte]:tours+1}} : {...porteur, baseDuree:tours+1},porteur);
    const libres = cibles.filter(c=>pris && c !== pris || encore);
    if (libres.length) {
        const cout = `<small>⚡ ${texteCoutFatigue(duree)}</small>`;
        const poser = c => `onclick="window.modifierDuree('${c.act.idInst}',${c.id ? "'"+c.id+"'" : "null"},1)"`;
        types.push(cibles.length === 1
            ? `<button type="button" class="option-livre" data-bulle-effet="${duree.id}" ${poser(cibles[0])}>
                <span>Durée +<small>${cibles[0].nom}</small></span>${cout}</button>`
            : `<button type="button" class="option-livre" data-bulle-effet="${duree.id}" onclick="window.choisirDureeForge(this)">
                <span>Durée +<small>${pris ? "sur " + pris.nom : "un effet au choix"}</small></span>${cout}</button><template>${cibles.map(c=>
                `<button type="button" class="option-livre" ${libres.includes(c) ? poser(c) : "disabled"}>
                <span>${c.nom}${c.n ? `<small>+${c.n} tr.</small>` : ""}</span>${pris && c !== pris ? "<small>déplacer ici</small>" : cout}</button>`).join("")}</template>`);
    }
    for (const mod of groupe.length ? effetsBDD : []) {
        if (groupe.some(a=>a.mods[mod.id])) continue;
        const type = typeDeForge(mod);
        const familles = typesMecaniques(mod);
        if (sourceForge(mod) || type === "Durée +" || !type && !mouvementForge(mod) && !soutienForge(mod) && !familles.some(f => ["Spatial","Duree","Durée","Magique"].includes(f)
            || (f === "Physique" && armePrincipale !== "Magie"))) continue;
        const nom = type || nettoyerNomEffet(mod.Nom), cle = nom.toLocaleLowerCase("fr");
        if (vus.has(cle) || etatSousEffet(mod, act, bilan.activeTags) !== "ok"
            || (!mouvementForge(mod) && !soutienForge(mod) && !possible({...act,mods:{...act.mods,[mod.id]:1}}))) continue;
        vus.add(cle);
        const carac = (mod.Modificateur || "AUCUN").toUpperCase();
        const cout = type === "Zone" ? "1ʳᵉ case offerte" : type === "Étalement des dégâts"
            ? "÷ " + String(diviseurEtalement(mod, window.forgeState.statsPerso)).replace(".",",") : "⚡ " + texteCoutFatigue(mod);
        (type ? types : effets).push(`<button type="button" class="option-livre forge-menu-option" data-carac="${carac}"
            data-bulle-effet="${mod.id}" data-mod="${mod.id}" data-action="${act.idInst}"><span>${nom}</span><small>${cout}</small></button>`);
    }
    const menu = (nom, items) => `<div class="forge-menu">
        <button type="button" class="forge-menu-bouton" aria-expanded="false" aria-controls="choix-forge"
            data-action="fiches" data-fa="options-forge" data-menu="${nom}" ${!items.length || bilan.capDepasse ? "disabled" : ""}>+ ${nom}</button>
        <template>${items.join("")}</template></div>`;
    return (mouvementForge(act.baseEffet) ? "" : menu("Type", types) + menu("Effet", effets)) + menu("Attaque / Soin", []);

}

// Les montants sont voisins au-dessus des états et du menu commun.
// Les compteurs, éléments et effets locaux gardent leur action d'origine.
function regrouperSources(conteneur, actions) {
    const blocs = [...conteneur.querySelectorAll(".forge-action")];
    const premierEffet = actions.findIndex(a=>!mouvementForge(a.baseEffet));
    actions.forEach((a,i)=>{
        if (!mouvementForge(a.baseEffet) || premierEffet < 0) return;
        blocs[i].classList.add("forge-pas");
        const place = i < premierEffet ? "Avant" : "Après";
        blocs[i].querySelector(".forge-nom-effet").insertAdjacentHTML("afterend",`<small class="ordre-pas">${place}</small>`);
    });
    const sources = actions.flatMap((a,i) => !mouvementForge(a.baseEffet) ? [i] : []);
    const principale = sources.find(i => attaqueForge(actions[i]));
    const premier = sources.length ? actions.indexOf(blocForge(actions)[0]) : 0;
    const groupe = blocs[premier];
    if (!groupe) return;
    const menus = groupe.querySelector(".forge-menus");
    if (sources.length > 1) {
        // Les flèches changent l’ordre d’exécution, y compris pour un soin.
        const lignes = sources.map(i => blocs[i].firstElementChild);
        for (const i of sources) {
            if (i === premier) continue;
            const bloc = blocs[i], ligne = bloc.firstElementChild;
            if (principale !== undefined && (estUnSoinDeBase(actions[i].baseEffet.Nom) || soutienForge(actions[i].baseEffet))) {
                ligne.querySelector(".forge-nom-effet").insertAdjacentHTML("afterend",'<small class="soin-sur-soi">sur soi</small>');
            }
            for (const mod of bloc.querySelectorAll(".forge-sous-effet")) menus.before(mod);
            bloc.remove();
        }
        groupe.prepend(...lignes);
    }
    for (const bloc of blocs) {
        if (bloc !== groupe) bloc.querySelector(".forge-menus")?.remove();
    }
}

// (v669) Nico : « plutôt que mettre un émoticône devant les effets, mets plutôt l'orbe de couleur associé, comme
// dans le Grimoire ». (v671) « Fais disparaître toutes les sphères qui n'apparaissent pas dans le Grimoire. »
const orbeForge = nom => window.GRIMOIRE_TECHNIQUES?.orbe(nom) || "";

// (v669) LES EFFETS POSÉS SUR LA COMPÉTENCE, pour la page « Détails des Effets » du livre : ni attaques, ni soins,
// ni types — l'étalement des dégâts excepté. L'état offert par l'élément en est, même sans cran (0).
window.effetsPosesForge = function() {
    const {actions, effetsBDD} = window.forgeState;
    const poses = new Map();
    for (const act of actions) {
        const offert = effetDeLElement(lienDeLAction(act));
        for (const [eff, crans] of [[act.baseEffet, act.count], ...(offert && !act.mods[offert.id] ? [[offert, 0]] : []),
            ...Object.entries(act.mods).map(([id, n]) => [effetsBDD.find(e => e.id === id), n])]) {
            if (!eff || poses.has(eff.id) || sourceForge(eff)) continue;
            const type = typeDeForge(eff), nom = type || nettoyerNomEffet(eff.Nom);
            if (type && type !== "Étalement des dégâts") continue;
            poses.set(eff.id, { id: eff.id, nom, orbe: orbeForge(nom), carac: eff.Modificateur, detail: window.texteBulleEffet(eff.id, act.idInst, crans) });
        }
    }
    return [...poses.values()];
};

function libelleLigneForge(eff, n, act, puissance) {
    const nom = nettoyerNomEffet(eff.Nom);
    const type = typeDeForge(eff);
    if (type) return type;
    const pictogramme = icone => icone ? `<span aria-hidden="true" class="signe-forge">${icone}</span>` : "";
    const valeur = (texte, genre, titre) => `<b class="valeur-forge ${genre}" title="${titre}">${texte}</b>`;
    if (sourceForge(eff)) {
        const soin = estUnSoinDeBase(nom);
        const brut = parseFrenchFloat(eff.Valeur) * n;
        const m = soin ? puissance.soin : puissance.attaque;
        const total = m > 1 ? Math.round(brut * m) : brut;
        const element = soin ? null : elementDeLAction(act);
        // (v669) Nico : « pour l'attaque lourde, légère et distorsion mentale, rajoute l'émoticône de l'arme qui
        // apparaît dans les filtres du Grimoire ».
        const signe = !element ? pictogramme(soin ? "✚" : window.GRIMOIRE_TECHNIQUES?.iconeAttaque(nom, window.forgeState.armePrincipale))
            : `<button type="button" class="signe-forge element" title="Changer l’élément de l’attaque (${element.nom})" onclick="window.changerElementForge('${act.idInst}')">${element.icone}</button>`;
        const texte = nombreForge(total) + (soin ? " PV" : total > 1 ? " dégâts" : " dégât");
        return signe + nom + (total > 0 ? valeur(texte,
            (soin ? "soin" : "degats") + (m > 1 ? " renforce" : ""),
            (soin ? "Soin" : "Dégâts avant réduction") + (m > 1 ? " · Surpuissance ×" + nombreForge(m) : "")) : "");
    }
    let mesure = "";
    if (/^(contre|absorption)$/i.test(nom)) {
        mesure = valeur(n > 1 ? "40%" : "25%", "part", "Part des dégâts subis");
    } else {
        const chance = chanceVisibleForge(eff, n, act);
        // (v669) Nico : « les effets associés [en doré], car ils bénéficient aussi d'un bonus lié à la surpuissance ».
        const bonus = parseFrenchFloat(eff.Pourcent_Max) > 0
            ? window.surpuissanceDesEffets?.(window.forgeState.bilan.fatigueSurpuissance, window.forgeState.statsPerso).bonus : 0;
        if (chance) mesure = valeur(chance, "chance" + (bonus ? " renforce" : ""),
            (chance.includes("/") ? "Au lancement / dans la zone" : "Chance d’application avant résistances") + (bonus ? ` · Surpuissance +${bonus} %` : ""));
    }
    return pictogramme(orbeForge(nom)) + nom + mesure;
}

window.rafraichirForge = function() {
    // La carte se redessine : la liste ouverte d'un menu d'avant n'a plus de sens.
    if (typeof window.fermerMenusSousEffets === "function") window.fermerMenusSousEffets();
    partagerTypes(window.forgeState.actions);
    const bilan = bilanDesActions(window.forgeState.actions);
    const { totalPC, activeTags, coutDureePlus, maxDureeStacks, fatigueConsommee, capFatigue, initiative, fatigueSurpuissance,
            capDepasse, capErreur } = bilan;
    window.forgeState.isCapReached = capDepasse;
    // Le bilan chiffré de la carte, pour qui doit le relire sans passer par
    // l'affichage.
    window.forgeState.bilan = { totalPC, fatigue: fatigueConsommee, cap: capFatigue, initiative, fatigueSurpuissance };

    const armeContainer = document.getElementById("forge-weapon-tag-container");
    const arme = window.forgeState.armePrincipale;
    const elements = elementsDeLaCarte();
    const livre = document.getElementById("forge-contenu-carte").closest?.("#forge-livre-gauche");
    if (armeContainer) {
        armeContainer.replaceChildren();
        if (arme) {
            const bulle = document.createElement("button");
            bulle.type = "button";
            bulle.className = "forge-arme";
            bulle.onclick = () => { jouerSonClic(); window.ouvrirMenuArme(); };
            const choix = Array.from(document.querySelectorAll("#forge-livre-armes [data-arme]")).find(b => b.dataset.arme === arme);
            const symboles = arme === "Magie" && livre ? elements.map(el => el.icone) : [];
            bulle.textContent = [choix?.textContent.trim() || arme, ...symboles].join(" ");
            const dessin = choix?.querySelector("svg");
            if (dessin && livre) bulle.prepend(dessin.cloneNode(true));
            bulle.title = ["Changer l’arme de la compétence", ...elements.map(el => el.nom)].join(" · ");
            armeContainer.append(bulle);
        }
    }

    const tagsDiv = document.getElementById("forge-active-tags");
    if (tagsDiv) {
        if (activeTags.size === 0) {
            tagsDiv.innerHTML = `<span class="forge-aucun-tag">Aucune caractéristique cible</span>`;
        } else {
            tagsDiv.innerHTML = Array.from(activeTags).map(t => `<span class="forge-tag-carac">${t}</span>`).join("");
        }
    }

    // L'élément de la technique, sous son nom : celui de ses Attaques Magiques.
    // Un sort à plusieurs éléments (un état élémentaire posé en plus) les
    // montre tous : c'est sur eux que se partage la résistance d'une cible.
    const affichageElement = document.getElementById("forge-element-affichage");
    if (affichageElement) {
        // (v668) Nico : « retire la bulle du bonus dû à l'élément, à côté de la bulle Magie ». Dans le
        // livre, l'élément se change en touchant son symbole, devant l'attaque (libelleLigneForge).
        affichageElement.innerText = livre ? "" : elements.map(el => `${el.icone} ${el.nom.toUpperCase()}`).join("  ");
    }

    document.getElementById("forge-cout-pc").innerText = totalPC.toFixed(1) + " PC";
    document.getElementById("forge-fatigue-val").innerText = fatigueConsommee;

    // Au-delà du cap, le chiffre passe au rouge ; sinon il garde la couleur du médaillon.
    document.getElementById("forge-fatigue-val").style.color = capErreur ? "#c62828" : "";

    // La surpuissance que la fatigue de la carte lui donne (app.js), et le
    // prochain palier tant qu'il en reste un.
    const surpuissance = document.getElementById("forge-surpuissance");
    // (v362) LE MAUDIT : pas de surpuissance classique sur ses sorts offensifs ;
    // la Magie du sang, si la carte la porte (×1,2, 10 % du coût en PV).
    const atoutsForgeMaudit = (typeof window.atoutRace === "function" && window.forgeState && window.forgeState.statsPerso)
        ? (window.atoutRace(window.forgeState.statsPerso) || {}) : {};
    const sangDansLaForge = (window.forgeState.actions || []).some(a => a && a.mods && Object.keys(a.mods).includes("EFF_MAGIE_DU_SANG"));
    if (surpuissance && atoutsForgeMaudit.sansSurpuissanceOffensive) {
        surpuissance.classList.toggle("active", sangDansLaForge);
        surpuissance.textContent = sangDansLaForge
            ? `🩸 Magie du sang ×1,2 sur les sorts offensifs — ${Math.ceil(fatigueConsommee * 0.1)} PV au lancement`
            : "Pas de surpuissance classique sur les sorts offensifs (Maudit)";
    } else if (surpuissance && typeof window.multiplicateurSurpuissance === "function") {
        const texte = window.texteSurpuissance(fatigueSurpuissance);
        const prochain = [...window.PALIERS_SURPUISSANCE].reverse().find(p => fatigueSurpuissance < p.fatigue);
        // Étalée, la carte coûte moins qu'elle ne pèse : on le dit.
        const avantEtalement = fatigueSurpuissance > fatigueConsommee ? ` — ${fatigueSurpuissance} avant l'étalement` : "";
        // (v427) et ce qu'elle donne aux effets à chance : « effets +5 % (max +5 %) ».
        const texteEffets = typeof window.texteSurpuissanceEffets === "function"
            ? window.texteSurpuissanceEffets(fatigueSurpuissance, window.forgeState.statsPerso) : "";
        surpuissance.classList.toggle("active", !!texte);
        surpuissance.textContent = texte
            ? `💥 Surpuissance ${texte} : dégâts et soins` + (texteEffets ? ` ; ${texteEffets}` : "")
              + (prochain ? ` (×${String(prochain.multiplicateur).replace(".", ",")} dès ${prochain.fatigue})` : "") + avantEtalement
            : `Surpuissance ×${String(prochain.multiplicateur).replace(".", ",")} dès ${prochain.fatigue} de fatigue` + avantEtalement;
    }
    document.getElementById("forge-cap-fatigue").innerText = capFatigue;
    document.getElementById("forge-initiative-val").innerText = initiative;

    const conteneurCarte = document.getElementById("forge-contenu-carte");
    conteneurCarte.innerHTML = "";

    const renderSelectMenu = (type, label, color, actionId, estActionPoussee, estActionIllusion) => {
        if (type === "Physique" && window.forgeState.armePrincipale === "Magie") return "";

        let modsDispos = window.forgeState.effetsBDD.filter(e =>
            typesMecaniques(e).includes(type) && e.Nom !== "Durée +"
        );
        let options = "";

        let groupesMods = {};

        // L'action sur laquelle ce menu greffe ses sous-effets.
        const actionCourante = window.forgeState.actions.find(a => a.idInst === actionId);

        modsDispos.forEach(mod => {
            const etat = etatSousEffet(mod, actionCourante, activeTags);
            if (etat === "masque") return;
            const carac = (mod.Modificateur && mod.Modificateur !== "AUCUN") ? mod.Modificateur.toUpperCase() : "GÉNÉRAL";
            if (!groupesMods[carac]) groupesMods[carac] = [];
            // Calcul de la fatigue pour l'affichage
            const coutFatigue = texteCoutFatigue(mod);   // (v427) « +30 % » pour une Persistance en %
            groupesMods[carac].push(etat === "incompatible"
                ? `<div class="forge-menu-option incompatible" data-bulle-effet="${mod.id}" data-action="${actionId}">${nettoyerNomEffet(mod.Nom)} <span class="forge-menu-cout">non compatible</span></div>`
                : `<div class="forge-menu-option" data-bulle-effet="${mod.id}" data-mod="${mod.id}" data-action="${actionId}">${nettoyerNomEffet(mod.Nom)} <span class="forge-menu-cout">⚡ ${coutFatigue}</span></div>`);
        });

        const groupe = (carac) => `<div class="forge-menu-groupe">${carac}</div>` + groupesMods[carac].join("");
        ORDRE_MODS.forEach(carac => {
            if (groupesMods[carac] && groupesMods[carac].length > 0) options += groupe(carac);
        });
        Object.keys(groupesMods).forEach(carac => {
            if (!ORDRE_MODS.includes(carac)) options += groupe(carac);
        });


        // UN MENU À NOUS, PLUS UN <select> : une option native ne sait pas
        // montrer de bulle au survol, et sur iPad elle ouvre la roue d'iOS.
        // Chaque sous-effet y porte sa bulle d'explication (data-bulle-effet,
        // voir installerBullesEffets) ; un toucher simple le choisit.
        return `<div class="forge-menu" style="--couleur: ${color};">
                    <button type="button" class="forge-menu-bouton" ${capDepasse || !options ? "disabled" : ""}
                            onclick="window.basculerMenuSousEffets(this)">+ ${label}</button>
                    <div class="forge-menu-liste">${options}</div>
                </div>`;
    };

    const multiplicateur = window.multiplicateurSurpuissance?.(fatigueSurpuissance) || 1;
    const puissance = { soin: multiplicateur, attaque: atoutsForgeMaudit.sansSurpuissanceOffensive
        ? (sangDansLaForge && atoutsForgeMaudit.magieDuSang ? window.MULTIPLICATEUR_MAGIE_DU_SANG : 1)
        : multiplicateur };

    // (v669) Nico : « une bulle à droite de l'arme sélectionnée quand il y a surpuissance ». Le Maudit : sa Magie du sang.
    const soigne = window.forgeState.actions.some(a => estUnSoinDeBase(a.baseEffet.Nom));
    if (livre && armeContainer && (puissance.attaque > 1 || (soigne && puissance.soin > 1))) {
        const bulle = document.createElement("span");
        bulle.className = "forge-bulle-surpuissance";
        bulle.textContent = atoutsForgeMaudit.sansSurpuissanceOffensive && puissance.attaque > 1
            ? "🩸 Magie du sang ×" + nombreForge(puissance.attaque) : "💥 Surpuissance ×" + nombreForge(multiplicateur);
        bulle.title = surpuissance?.textContent || "";
        armeContainer.append(bulle);
    }

    if (window.forgeState.actions.length > 0) {
        window.forgeState.actions.forEach((act, rangAction) => {

            const isActMaxed = act.count >= getMaxStacks(act.baseEffet);
            const btnPlusActDisabled = (isActMaxed || capDepasse) ? `class="forge-btn-plus" disabled` : `class="forge-btn-plus"`;

            // Immobilisation et Empoisonnement ont une durée fixe (2 tours chacun) :
            // le bouton ⏳ (Durée +) ne doit jamais apparaître dessus, quoi que dise Tours en base.
            const baseHasDuree = parseFrenchFloat(act.baseEffet.Tours) > 0
                && window.accepteDureePlus(act.baseEffet.Nom);
            const currentBaseDuree = act.baseDuree || 0;
            const btnPlusBaseDureeDisabled = (currentBaseDuree >= maxDureeStacks || capDepasse) ? `class="forge-btn-plus" disabled` : `class="forge-btn-plus"`;

            let htmlMods = "";
            // L'ÉTAT DE L'ÉLÉMENT, OFFERT : tant qu'on n'y a mis aucun cran, il
            // se montre quand même — 5 % gratuits, et le « + » le monte comme
            // n'importe quel sous-effet (la ligne normale prend alors le relais).
            const elementAct = lienDeLAction(act);
            const effElement = effetDeLElement(elementAct);
            const retirerDuree = (id, n) => livre && n ? `<button type="button" class="duree-active" aria-label="Retirer un tour"
                onclick="window.modifierDuree('${act.idInst}',${id ? "'"+id+"'" : "null"},-1)">+${n} tr. ×</button>` : "";
            if (effElement && !act.mods[effElement.id]) {
                const montable = !capDepasse && etatSousEffet(effElement, act, activeTags) === "ok";
                htmlMods += `
                    <div class="forge-ligne forge-sous-effet forge-sous-effet-offert" style="--el-couleur: ${elementAct.couleur};">
                        <div class="forge-ligne-texte">
                            <span class="forge-nom-effet" data-bulle-effet="${effElement.id}" data-action="${act.idInst}">${livre ? libelleLigneForge(effElement, 0, act, puissance) : elementAct.icone + " " + nettoyerNomEffet(effElement.Nom)}</span>${livre ? "" : '<span class="forge-tag-offert">OFFERT</span>'}
                            ${livre ? "" : `<div class="forge-desc">${formatterTexteEffet(effElement, 0, act)}${texteChancePersistance(effElement, 0, act)}</div>`}
                        </div>
                        <div class="forge-controles">
                            <div class="forge-compteur">
                                <button class="forge-btn-moins" disabled>-</button>
                                <b>0</b>
                                <button class="forge-btn-plus" onclick="window.modifierModCount('${act.idInst}', '${effElement.id}', 1)" ${montable ? "" : "disabled"}>+</button>
                            </div>
                        </div>
                    </div>
                `;
            }
            Object.keys(act.mods).forEach(modId => {
                const modCount = act.mods[modId];
                const modEff = window.forgeState.effetsBDD.find(e => e.id === modId);
                const offertIci = chanceOfferteSur(modEff, act);

                const isModMaxed = modCount >= getMaxStacks(modEff);
                const btnPlusModDisabled = (isModMaxed || capDepasse) ? `class="forge-btn-plus" disabled` : `class="forge-btn-plus"`;

                let boutonEditerZone = "";
                if (modEff.Nom === "Zone") {
                    boutonEditerZone = `<button class="btn-parametres forge-btn-zone" onclick="window.ouvrirEditeurZone('${act.idInst}')">Éditer</button>`;
                }

                // Même règle que pour la base : pas de bouton Durée + sur Immobilisation,
                // Empoisonnement ni Persistance de terrain (durées figées par leur propre
                // mécanique), ni sur l'Étalement (v673).
                const modHasDuree = parseFrenchFloat(modEff.Tours) > 0 && window.accepteDureePlus(modEff.Nom);
                const currentModDuree = (act.modsDuree && act.modsDuree[modId]) || 0;
                const btnPlusModDureeDisabled = (currentModDuree >= maxDureeStacks || capDepasse) ? `class="forge-btn-plus" disabled` : `class="forge-btn-plus"`;

                htmlMods += `
                    <div class="forge-ligne forge-sous-effet">
                        <div class="forge-ligne-texte">
                            <span class="forge-nom-effet" data-bulle-effet="${modEff.id}" data-action="${act.idInst}">${livre ? libelleLigneForge(modEff, modCount, act, puissance) : (offertIci > 0 ? elementAct.icone + " " : "") + nettoyerNomEffet(modEff.Nom)}</span>${!livre && modEff.Modificateur !== "AUCUN" ? `<span class="forge-tag-mini">${modEff.Modificateur}</span>` : ""}${retirerDuree(modId,currentModDuree)}${!livre && offertIci > 0 ? `<span class="forge-tag-offert">+${offertIci} % OFFERTS</span>` : ""}
                            ${livre ? "" : `<div class="forge-desc">${formatterTexteEffet(modEff, modCount, act)}${texteChancePersistance(modEff, modCount, act)}${currentModDuree > 0 ? `<span class="forge-duree-ajoutee">⏳ +${currentModDuree} tour(s) (+${(currentModDuree * coutDureePlus).toFixed(1).replace(/\.0$/, '')} PC)</span>` : ""}</div>`}
                        </div>
                        <div class="forge-controles">
                            ${!livre && modHasDuree ? `
                                <div class="forge-compteur-duree" title="Augmenter la durée">
                                    <button class="forge-btn-moins" onclick="window.modifierDuree('${act.idInst}', '${modId}', -1)">-</button>
                                    <span>⏳ ${currentModDuree}</span>
                                    <button onclick="window.modifierDuree('${act.idInst}', '${modId}', 1)" ${btnPlusModDureeDisabled}>+</button>
                                </div>
                            ` : ""}
                            ${boutonEditerZone}
                            <div class="forge-compteur">
                                <button class="forge-btn-moins" onclick="window.modifierModCount('${act.idInst}', '${modId}', -1)">-</button>
                                <b>${modCount}</b>
                                <button onclick="window.modifierModCount('${act.idInst}', '${modId}', 1)" ${btnPlusModDisabled}>+</button>
                            </div>
                        </div>
                    </div>
                `;
            });

            conteneurCarte.innerHTML += `
                <div class="forge-action">
                    <div class="forge-ligne">
                        <div class="forge-ligne-texte">
                            <span class="forge-nom-effet" data-bulle-effet="${act.baseEffet.id}" data-action="${act.idInst}">${livre ? libelleLigneForge(act.baseEffet, act.count, act, puissance) : nettoyerNomEffet(act.baseEffet.Nom)}</span>${retirerDuree(null,currentBaseDuree)}${!livre && act.baseEffet.Modificateur !== "AUCUN" ? `<span class="forge-tag-mini">${act.baseEffet.Modificateur}</span>` : ""}${genreDuLien(act) && (!livre || !elementAct) ? `<button type="button" class="forge-element-pastille${elementAct ? "" : " manquant"}" data-genre="${genreDuLien(act)}" title="Changer d'élément" ${elementAct ? `style="--el-couleur: ${elementAct.couleur}; --el-fond: ${elementAct.fond};"` : ""} onclick="window.changerElementForge('${act.idInst}')">${elementAct ? `${elementAct.dessin ? `<span class="forge-pastille-dessin">${iconeDuLien(elementAct)}</span>` : elementAct.icone} ${elementAct.nom}` : "Choisir un élément"}</button>` : ""}
                            ${livre ? "" : `<div class="forge-desc">${formatterTexteEffet(act.baseEffet, act.count, act)}${texteSansDistanceArme(act)}${texteChancePersistance(act.baseEffet, act.count, act)}${texteDegatsPersistance(act, fatigueSurpuissance)}${texteValeurSurpuissante(act, fatigueSurpuissance)}${currentBaseDuree > 0 ? `<span class="forge-duree-ajoutee">⏳ +${currentBaseDuree} tour(s) (+${(currentBaseDuree * coutDureePlus).toFixed(1).replace(/\.0$/, '')} PC)</span>` : ""}</div>`}
                        </div>
                        <div class="forge-controles">
                            ${window.forgeState.actions.length > 1 ? `
                                <div class="forge-ordre" title="Ordre dans lequel les effets se font">
                                    <button type="button" class="forge-btn-ordre" aria-label="Monter l'effet" onclick="window.deplacerActionForge('${act.idInst}', -1)" ${rangAction === 0 ? "disabled" : ""}>▲</button>
                                    <button type="button" class="forge-btn-ordre" aria-label="Descendre l'effet" onclick="window.deplacerActionForge('${act.idInst}', 1)" ${rangAction === window.forgeState.actions.length - 1 ? "disabled" : ""}>▼</button>
                                </div>
                            ` : ""}
                            ${!livre && baseHasDuree ? `
                                <div class="forge-compteur-duree" title="Augmenter la durée">
                                    <button class="forge-btn-moins" onclick="window.modifierDuree('${act.idInst}', null, -1)">-</button>
                                    <span>⏳ ${currentBaseDuree}</span>
                                    <button onclick="window.modifierDuree('${act.idInst}', null, 1)" ${btnPlusBaseDureeDisabled}>+</button>
                                </div>
                            ` : ""}
                            <div class="forge-compteur">
                                <button class="forge-btn-moins" onclick="window.modifierActionCount('${act.idInst}', -1)">-</button>
                                <b>${act.count}</b>
                                <button onclick="window.modifierActionCount('${act.idInst}', 1)" ${btnPlusActDisabled}>+</button>
                            </div>
                        </div>
                    </div>
                    ${htmlMods}

                    <div class="forge-menus">
                        ${livre ? menusDuLivre(act,bilan) : `${renderSelectMenu("Spatial", "Spatial", "#2f5f8a", act.idInst, actionContientPoussee(act), actionContientIllusion(act))}
                        ${renderSelectMenu("Physique", "Physique", "#9b2c2c", act.idInst, actionContientPoussee(act), actionContientIllusion(act))}
                        ${renderSelectMenu("Magique", "Magique", "#6b3fa0", act.idInst, actionContientPoussee(act), actionContientIllusion(act))}
                        ${renderSelectMenu("Duree", "Durée", "#5b2f86", act.idInst, actionContientPoussee(act), actionContientIllusion(act))}`}
                    </div>
                </div>
            `;
        });
    }

    if (livre) regrouperSources(conteneurCarte, window.forgeState.actions);
    const btnValider = document.getElementById("btn-valider-forge");
    const nomSaisi = document.getElementById("forge-nom").value.trim();
    actualiserDissolutionForge();

    // Une Attaque Magique sans élément ne se forge pas (une technique d'avant,
    // ou LIA qui n'en a pas trouvé) : son rond le demande.
    // Une Attaque Magique sans élément, une Distorsion mentale sans état : la
    // carte n'est pas finie.
    const sansElement = window.forgeState.actions.some(a => genreDuLien(a) && !lienDeLAction(a));
    const erreur = erreurComposition(window.forgeState.actions);
    btnValider.title = erreur;
    if (livre && erreur) {
        const avis = document.createElement("small");
        avis.className = "forge-erreur-bloc";
        avis.textContent = erreur;
        conteneurCarte.append(avis);
    }
    btnValider.disabled = !!erreur || capErreur || fatigueConsommee === 0 || nomSaisi === "" || !window.forgeState.armePrincipale || sansElement;
};

// LES OUTILS DE LA FORGE, pour ceux qui la lisent sans la dessiner (le livre,
// grimoire_fiches.js) : exactement les mêmes règles, jamais une copie.
window.outilsForge = {
    typeDeForge, texteCoutFatigue, getMaxStacks, etatSousEffet, estIncompatibleAvecArme, estUneAttaqueDeBase, estUnSoinDeBase,
    typesArmesEquipeesPourForge, purgerIncompatibilitesArme, getActiveTags, actionHasDistance,
    parseFrenchFloat, nettoyerNomEffet, formatterTexteEffet, normalizeForgeType, estDistorsion
};

// =========================================================================
//  (v541) LE GRIMOIRE DES TECHNIQUES ET LA FORGE (grimoire_techniques.js)
// =========================================================================
//  Nico : « Grimoire va être une fenêtre où le développeur va créer plein de
//  techniques, que les joueurs pourront utiliser pour leurs personnages s'ils
//  n'ont pas envie de les créer eux-mêmes » ; « dans la forge, remplace la
//  génération de techniques par IA par Grimoire : ça ouvre le grimoire pour
//  choisir une compétence. Les compétences que le personnage ne peut pas
//  équiper à cause des caps des caracs ne sont pas affichées. »
//
//  Une technique du Grimoire est une carte de la Forge (Composants.actions) :
//  choisie, elle remplit la Forge, recalculée pour CE héros (sa race, ses
//  caracs), et le joueur la forge comme les siennes.

// Le développeur forge sans héros : chaque carac à 16, le haut de la table du
// cap (TABLE_CAP_FATIGUE), et aucun atout de peuple.
const CARACS_GRIMOIRE = { force: 16, dex: 16, con: 16, int: 16, sag: 16, cha: 16 };

// Les actions de la Forge d'une technique enregistrée, avec les effets que la
// Forge ouverte propose ; null s'il en manque un (retiré, ou réservé à une
// classe que ce héros n'a pas).
function actionsDeLaTechnique(tech) {
    const bdd = (window.forgeState && window.forgeState.effetsBDD) || [];
    window.uneSeuleDuree(tech);
    const brutes = (tech && tech.Composants && Array.isArray(tech.Composants.actions)) ? tech.Composants.actions : [];
    if (!brutes.length) return null;
    const actions = [];
    for (const a of brutes) {
        const baseEffet = bdd.find(e => e.id === a.baseEffetId);
        const mods = { ...(a.mods || {}) };
        if (!baseEffet || Object.keys(mods).some(id => !bdd.some(e => e.id === id))) return null;
        actions.push({
            idInst: a.idInst || ("ACT_" + Math.random().toString(36).substring(2, 9)),
            baseEffet, count: a.count || 1, mods,
            zoneHexes: (a.zoneHexes || []).map(h => ({ ...h })),
            baseDuree: a.baseDuree || 0, modsDuree: { ...(a.modsDuree || {}) },
            ...(a.element ? { element: a.element } : {})
        });
    }
    partagerTypes(actions);
    return actions;
}

// Ce que coûterait cette technique au héros de la Forge ouverte :
// { ok, raison ("effet" | "cap"), fatigue, cap, initiative }.
window.techniquePourLaForge = function(tech) {
    const actions = actionsDeLaTechnique(tech);
    if (!actions) return { ok: false, raison: "effet" };
    if (erreurComposition(actions,tech.Arme)) return {ok:false,raison:"effet"};
    const b = bilanDesActions(actions);
    return { ok: !b.capErreur, raison: b.capErreur ? "cap" : "", fatigue: b.fatigueConsommee, cap: b.capFatigue, initiative: b.initiative };
};

// Remplit la Forge ouverte avec cette technique (son nom, son arme, ses
// effets) : le joueur peut encore tout retoucher avant de la forger.
window.chargerTechniqueDansLaForge = function(tech) {
    const actions = actionsDeLaTechnique(tech);
    if (!actions) return false;
    window.forgeState.actions = actions;
    window.forgeState.armePrincipale = tech.Arme || null;
    if (frappeLourde(tech.Arme, actions)) purgerDistancesInterdites();
    const nom = document.getElementById("forge-nom");
    if (nom) nom.value = tech.Nom || "";
    window.rafraichirForge();
    return true;
};

// La Forge du développeur, ouverte depuis le Grimoire : sans héros, pour
// l'onglet donné. Seule une modification reprend l'identité de la technique.
// Une copie reprend les mêmes réglages dans une nouvelle fiche.
window.ouvrirForgeGrimoire = async function({ onglet = "joueurs", technique = null, copie = false } = {}) {
    const originale = copie ? null : technique;
    // Une Forge restée ouverte dans le livre : ses champs retournent à leur fenêtre.
    if (window.GRIMOIRE_FICHES && typeof window.GRIMOIRE_FICHES.rangerLaForge === "function") window.GRIMOIRE_FICHES.rangerLaForge();
    if (!window.EFFETS_BDD_CACHE || Object.keys(window.EFFETS_BDD_CACHE).length === 0) {
        if (typeof window.chargerCacheEffetsBDD === "function") await window.chargerCacheEffetsBDD();
    }
    const fs = window.forgeState;
    Object.assign(fs, {
        idPersonnage: null, statsPerso: {}, caracs: { ...CARACS_GRIMOIRE }, actions: [], isCapReached: false, armePrincipale: null,
        modeGrimoire: { onglet, id: originale?.id ?? null, dateCreation: originale?.Date_Creation ?? null },
        // Tous les effets, ceux des classes compris : le Grimoire les montre au héros qui y a droit.
        effetsBDD: effetsDeLaForge(id => !(typeof window.effetRetire === "function" && window.effetRetire(id, window.EFFETS_BDD_CACHE[id])))
    });
    document.getElementById("forge-nom").value = "";
    const btn = document.getElementById("btn-valider-forge");
    if (btn) btn.innerText = copie ? "📖 Inscrire la copie au Grimoire" : LIBELLE_GRIMOIRE_FORGE;
    document.getElementById("overlay-jeu-modale").style.display = "block";
    document.getElementById("modale-creation-competence").style.display = "block";
    if (!technique) window.rafraichirForge();
    else if (!window.chargerTechniqueDansLaForge(technique)) {
        fs.modeGrimoire = null;
        window.fermerForgeCompetence();
        alert("Impossible de charger cette technique. Une action ou un effet est indisponible.");
    }
};

// Le libellé du bouton de la Forge, au repos. Il restait sur « Forge en
// cours... » après une forge réussie : à la réouverture, le bouton parlait
// encore de la technique d'avant.
const LIBELLE_VALIDER_FORGE = "FORGER";
const LIBELLE_GRIMOIRE_FORGE = "📖 Inscrire au Grimoire";

// LA TECHNIQUE EN COURS, telle qu'elle serait forgée (v316) : l'aperçu de
// l'encart dans la Forge du livre la lit à chaque retouche. Rien n'est écrit.
function composantsDeLaForge() {
    const actions = window.forgeState.actions;
    const duo = actions.filter(attaqueForge);
    return {
        bloc: blocForge(actions).map(a=>actions.indexOf(a)),
        ...(duo.length === 2 ? { typesPartages: duo.map(a=>actions.indexOf(a)) } : {}),
        actions: actions.map(a => ({
            idInst: a.idInst,
            baseEffetId: a.baseEffet.id,
            count: a.count,
            mods: { ...a.mods },
            zoneHexes: a.zoneHexes || [],
            baseDuree: a.baseDuree || 0,
            modsDuree: { ...(a.modsDuree || {}) },
            ...(elementDeLAction(a) ? { element: a.element } : {})
        }))
    };
}

window.carteEnCoursDeForge = function() {
    const fs = window.forgeState;
    if (!fs || !Array.isArray(fs.actions) || !fs.actions.length) return null;
    const lire = (id) => { const el = document.getElementById(id); return el ? el.innerText : ""; };
    const nom = (document.getElementById("forge-nom") || {}).value || "";
    return {
        Nom: nom.trim() || "Technique sans nom",
        Arme: fs.armePrincipale || "",
        Fatigue: parseInt(lire("forge-fatigue-val")) || 0,
        ...(fs.bilan && fs.bilan.fatigueSurpuissance ? { Fatigue_Surpuissance: fs.bilan.fatigueSurpuissance } : {}),
        Initiative: parseInt(lire("forge-initiative-val")) || 0,
        Effets_Compiles: compilerEffetsTexte(true),
        Composants: composantsDeLaForge()
    };
};

function actualiserDissolutionForge() {
    const bouton = document.getElementById("forge-dissoudre");
    if (!bouton) return;
    const fs = window.forgeState;
    const commence = document.getElementById("forge-nom").value.trim() || fs.armePrincipale || fs.actions.length;
    bouton.disabled = !!fs.sauvegarde || !commence;
}

window.sauvegarderCompetence = async function() {
    const fs = window.forgeState;
    if (fs.sauvegarde) return;
    fs.sauvegarde = true;
    const annuler = document.getElementById("forge-dissoudre");
    if (annuler) annuler.disabled = true;
    try { await enregistrerCompetence(); }
    finally {
        fs.sauvegarde = false;
        actualiserDissolutionForge();
    }
};

async function enregistrerCompetence() {
    if (erreurComposition(window.forgeState.actions)) return;
    const nomCompetence = document.getElementById("forge-nom").value.trim();
    const arme = window.forgeState.armePrincipale || "Non spécifié";

    const elementsCarte = window.forgeState.actions.map(elementDeLAction).filter(Boolean);
    const element = elementsCarte.length > 0 ? elementsCarte[0].nom : "Aucun";

    const fatigue = parseInt(document.getElementById("forge-fatigue-val").innerText);
    const initiative = parseInt(document.getElementById("forge-initiative-val").innerText);
    const coutPc = Number(window.forgeState.bilan.totalPC.toFixed(1));

    const btn = document.getElementById("btn-valider-forge");
    const libelleInitial = btn.innerText;
    btn.innerText = "⏳ Forge en cours…";
    btn.disabled = true;

    const composantsSerialises = composantsDeLaForge();

    const dataCompetence = {
        Nom: nomCompetence,
        Arme: arme,
        Element: element,
        Fatigue: fatigue,
        // La puissance de la carte, quand l'étalement l'a rendue moins chère
        // (v241) : c'est elle qui décide de la surpuissance.
        ...(window.forgeState.bilan && window.forgeState.bilan.fatigueSurpuissance > fatigue
            ? { Fatigue_Surpuissance: window.forgeState.bilan.fatigueSurpuissance } : {}),
        Initiative: initiative,
        Cout_PC: coutPc,
        Effets_Compiles: compilerEffetsTexte(),
        Composants: composantsSerialises,
        Date_Creation: new Date().toISOString()
    };

    // (v541) LE GRIMOIRE DES TECHNIQUES : la technique s'inscrit au Grimoire
    // (Grimoire_Techniques), dans son onglet, au lieu d'aller à un héros.
    const grimoire = window.forgeState.modeGrimoire;
    if (grimoire) {
        try {
            const idTech = grimoire.id || ("TECH_" + Math.random().toString(36).substring(2, 9));
            const data = { ...dataCompetence, Onglet: grimoire.onglet === "creatures" ? "creatures" : "joueurs" };
            if (grimoire.id) { data.Date_Creation = grimoire.dateCreation || data.Date_Creation; data.Date_Modification = new Date().toISOString(); }
            await setDoc(doc(db, "Grimoire_Techniques", idTech), data);
            window.forgeState.modeGrimoire = null;
            window.fermerForgeCompetence();
            btn.innerText = LIBELLE_VALIDER_FORGE;
            if (window.GRIMOIRE_TECHNIQUES) window.GRIMOIRE_TECHNIQUES.inscrite({ id: idTech, ...data });
        } catch (e) {
            console.error("Grimoire des techniques : l'inscription", e);
            alert("Échec de l'inscription au Grimoire.");
            btn.innerText = libelleInitial;
            btn.disabled = false;
        }
        return;
    }

    try {
        const idPerso = window.forgeState.idPersonnage;
        const idComp = "COMP_" + Math.random().toString(36).substring(2, 9);
        await setDoc(doc(db, "Personnages", idPerso, "Competences", idComp), dataCompetence);
        // (v512) Nico : « une compétence qui vient d'être créée est automatiquement sélectionnée s'il y a encore de la place »
        // (et si l'arme en main la permet).
        try { await window.memoriserSiPlace(idPerso, idComp, arme); } catch (e) { console.error("Mémoriser la nouvelle compétence :", e); }
        // Son illustration se dessine en tâche de fond (illustration_competence.js).
        // v313 : Nico, « on ne va plus générer d'image pour la compétence » (la
        // carte du livre s'en passe). window.ILLUSTRER_COMPETENCES = true la rallume.
        if (window.ILLUSTRER_COMPETENCES === true && typeof window.illustrerCompetence === "function") window.illustrerCompetence(idPerso, idComp, nomCompetence);

        window.fermerForgeCompetence();
        btn.innerText = LIBELLE_VALIDER_FORGE;

        if (typeof window.chargerOngletCompetences === "function") {
            window.chargerOngletCompetences(idPerso, window.competencesMaxCombattant(window.forgeState.statsPerso));
        }
    } catch (e) {
        console.error("Erreur de sauvegarde :", e);
        alert("Échec de la forge.");
        btn.innerText = LIBELLE_VALIDER_FORGE;
        btn.disabled = false;
    }
};

// =========================================================================
//  NETTOYAGE AUTOMATIQUE DE L'APERÇU HD (MÉTHODE NINJA)
// =========================================================================

// LA SECONDE DÉFINITION DE masquerApercuCarteHD A ÉTÉ SUPPRIMÉE D'ICI.
//
// Il y en avait deux, mot pour mot identiques à un détail près : celle-ci,
// écrite plus bas dans le fichier, écrasait la vraie au chargement — et elle
// avait perdu en route les deux lignes qui remettent CARTE_APERCU à null et
// rafraîchissent le bouton de fin de tour. Fermer une carte laissait donc le
// bouton croire qu'une compétence était toujours sous les yeux du joueur.
//
// Les interceptions qui suivent (croix de la fiche, clic hors carte) appellent
// maintenant la seule et unique version, celle du chapitre de l'aperçu.

// 1. Interception de la Croix Rouge de la fiche perso
const originalFermerFiche = window.fermerFichePerso;
window.fermerFichePerso = function() {
    window.masquerApercuCarteHD();
    if (originalFermerFiche) originalFermerFiche();
};

// 2. Interception quand tu changes d'onglet (ex: passage à Statistiques)
const originalChangerOnglet = window.changerOngletPerso;
window.changerOngletPerso = function(evt, nomOnglet) {
    window.masquerApercuCarteHD();
    if (originalChangerOnglet) originalChangerOnglet(evt, nomOnglet);
};

// 3. Interception quand on ouvre un autre menu (ex: le chat ou la map)
const originalFermerToutesFenetres = window.fermerToutesLesFenetres;
window.fermerToutesLesFenetres = function() {
    window.masquerApercuCarteHD();
    if (originalFermerToutesFenetres) originalFermerToutesFenetres();
};
