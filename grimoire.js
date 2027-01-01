// =========================================================================
//  IVALIS — LE GRIMOIRE (v297) : l'accueil devient un vieux livre
// =========================================================================
//  Nico : « tout le jeu aura comme interface un vieux grimoire : on l'ouvre au
//  début et on navigue à travers ses pages ». Première partie : l'accueil.
//
//  Après l'écran noir de connexion (comptes.js, accueillir), le grimoire
//  remplace l'ancien menu (#ecran-menu) :
//    · le livre fermé, debout sur la table, déjà à sa taille de lecture ;
//    · un toucher fait pivoter le plat rigide et les feuilles de garde ;
//    · page de gauche : « Ivalis, le jeu de rôle » (v388 : sans les auteurs) ; page de droite, bordée à la plume : « Journal de » et
//      le nom du joueur surligné, puis Nouvelle partie, Charger partie et
//      Compte dans des cadres tracés à la main ;
//    · chaque entrée remplit la double page suivante et le livre y tourne
//      tout seul ; tourner la page en arrière (glisser) ramène au journal ;
//    · une partie fondée ou réveillée : le grimoire s'efface sur l'ancienne
//      interface (lancerPartieChargee, app.js).
//  « Retour au menu » depuis la partie rouvre le grimoire sur le journal.
//
//  Les pages : 0 couverture (rigide) · 1-2 titre et journal · 3-4 la double
//  page du chapitre choisi · 5 quatrième de couverture (rigide, jamais
//  atteinte : le livre revient au chapitre). Les mesures viennent des images
//  (images/grimoire) : le livre ouvert fait 2000 × 1117, ses deux pages
//  occupent x 251 → 1765 et y 62 → 1046, le dos au milieu (x 1008).
//  Script simple (pas un module), chargé après vendor/page-flip.
// =========================================================================
(function () {
    const IMAGES = {
        // v314 : la nouvelle couverture de Nico (l'ancienne : images/grimoire/couverture.webp).
        couverture: globalThis.IMAGES.url("img:IMG_2214_etfv11.png", 1300),
        // (v568) Nico : « change les images du livre ouvert et des pages […] avec q_auto,f_auto ; que tout soit à la
        // même place qu'avec les anciens, quitte à déformer » : le nouveau livre est calé sur l'ancien (grimoire.css).
        livre: globalThis.IMAGES.url("img:Livre_ancien_v4_nwd5ag.png"),
        // (v543) Les textures des pages, une par côté (grimoire.css, .page-papier) : préchargées avec le reste.
        pageGauche: globalThis.IMAGES.url("img:v1797002681/3A860DB7-C59A-466C-96F3-89BA5A8939C4_latm2f.png"),
        pageDroite: globalThis.IMAGES.url("img:v1797002685/page_droite_v2_qvgmzt.png"),
        recitGauche: globalThis.IMAGES.url("img:Ivalis-Page-Gauche_msyovs.png"),   // (v699) les nouvelles pages de Nico, le récit seulement
        recitDroite: globalThis.IMAGES.url("img:Ivalis-Page-Droite_pz94hi.png"),
        table: globalThis.IMAGES.url("img:v1797245768/Ivalis/Interface/salle_marbre-598.webp"),
        // v312 : le fond du sommaire (l'image de Nico), à 20 %, étiré sur la double page.
        // (v397) Nico : « la nouvelle image à mettre en fond de page du sommaire, un peu plus opaque ».
        sommaire: globalThis.IMAGES.url("img:27006076-F2BA-4D58-A6B1-4CE047FD11C0_bxp3xw.png", 1100)
    };
    const LIVRE = { w: 2000, h: 1117 };
    const ZONE = { x: 251, y: 62, w: 1514, h: 984 };       // les deux pages
    const PAGE = { w: ZONE.w / 2, h: ZONE.h };
    // Bords visibles du livre ouvert, autour de la charnière x = 1008.
    const RELIURE = { x: 52, y: 43, w: 1912, h: 1037 };
    // v298 : Nico, « fais un peu plus rapide l'animation de tourner la page » ;
    // v299 : « accélère encore ».
    const DUREE_TOURNE = 500;
    // v299 : Nico, « je ne peux saisir la page que par les coins ». Une page se
    // prend n'importe où dans sa moitié extérieure (le bord, le milieu, les
    // coins) : le doigt y tire le coin du même côté, à sa hauteur.
    const ZONE_PRISE = 0.5;
    // LE MARQUE-PAGE (v299), en unités de l'image du livre : glissé sous les
    // pages de gauche, il dépasse au-dessus du livre (le bord du livre est à
    // y 44, celui des pages à y 62). Assez de place est gardée en haut pour lui.
    // v300 : « le marque-page index, réduis sa taille ». À côté, le marque-page
    // du récit (une plume), un peu décalé.
    const MARQUE = { x: 360, y: -30, w: 66, h: 200, penche: -6 };
    // (v450) Les post-its qui sortent au-dessus du livre ne montent jamais plus haut que la place qui reste (--place-haut).

    let ecran = null, scene = null, livre = null, pageFlip = null, attrape = null;
    let ouvert = false, chapitre = "", initialise = false, departEnCours = false;
    let partieChoisie = null, enPartie = false, origine = null;
    // LES PAGES QUI SUIVENT L'INDEX (v300, grimoire_recit.js) : le sommaire du
    // récit et les pages du chapitre. Le livre compte alors 0 couverture,
    // 1-2 titre et journal, 3-4 index ou chapitre, les pages de la suite, et
    // la quatrième de couverture (`dos`), toujours la dernière.
    // LES PAGES VIERGES (v306) : Nico, « fais en sorte qu'on ne puisse pas
    // fermer la dernière page du livre ; que si ça devait se passer, on tourne
    // plutôt une page vierge, quitte à créer 6 pages vierges utilisées que pour
    // ça ». Avant la quatrième de couverture, toujours ; la dernière double page
    // vierge ne se tourne plus (brancherPrise).
    const NB_VIERGES = 6;
    // LES PAGES DU DÉFILEMENT (v306) : Nico, « quand les pages défilent vite,
    // tu n'utilises pas la bibliothèque des pages, ça fait défiler comme des
    // couvertures rigides… les pages ne sont pas naturelles ; fais défiler des
    // pages de texte au hasard, avec de l'écriture, pour simuler que le livre
    // est écrit ». Des pages manuscrites glissées le temps du défilement.
    const NB_FEUILLETS = 12;
    let dos = null, suite = [], nbPages = 6 + NB_VIERGES, vierges = [], feuillets = [], listeActuelle = [], suiteEnAttente = false;   // (v548) des pages demandées (definirSuite) pas encore posées
    // LES CARTES RÉGIONALES (v308, grimoire_regions.js) : une double page par
    // région, juste après la carte du monde ; le récit vient après elles.
    let pagesRegions = [];
    // LES AVENTURIERS (v313, grimoire_fiches.js) : les pages des clans puis les
    // doubles pages du héros choisi (fiche, compétences, forge, inventaire, DEV).
    // v322 : avant le récit. Nico : « que le texte en cours soit toujours à la
    // fin, et toujours 6 pages vierges après la dernière page de récit » ; le
    // livre en partie : carte, régions, aventuriers, récit, 6 vierges, le dos.
    let pagesFiches = [];
    // (v388) La double page des combats (grimoire_combats.js), après les Aventuriers.
    let pagesCombats = [];
    // (v414) La double page des fils invisibles (grimoire_liens.js), juste après les Aventuriers.
    // (v416) Nico : « vire les fils invisibles du sommaire et mets-les dans les paramètres » :
    // elle n'est dans le livre que le temps qu'on la lit (ouverte des Paramètres ou du
    // portrait d'un PNJ dans le récit), et en ressort quand on la quitte.
    let pagesLiens = [];
    // (v418) La double page du Groupe (grimoire_groupe.js), juste avant les Aventuriers (ses sous-pages).
    let pagesGroupe = [];
    let pagesMission = [];      // (v444) la double page « Mission en cours » (grimoire_mission.js), le temps qu'on la lit
    let pagesPrive = [];        // (v503) la double page d'un moment à part avec un PNJ du camp (rp_prive.js), chez ce joueur seulement
    let pagesMembres = [];      // (v515) la double page « Les membres du clan » (grimoire_membres.js), quand le clan a un camp
    let pagesLieux = [];        // (v563) la double page « Lieux découverts » (grimoire_lieux.js), en partie
    const premiereDeLaSuite = () => PAGE_CARTE + 2 + (enPartie ? pagesRegions.length + pagesLieux.length + pagesGroupe.length + pagesMembres.length + pagesFiches.length + pagesLiens.length + pagesCombats.length + pagesMission.length + pagesPrive.length : 0);
    // LA CARTE DU MONDE (v302) : sa double page vient juste après l'index (5-6),
    // en partie seulement ; la suite (le récit) commence alors à la page 7.
    const PAGE_CARTE = 5;
    // Une seule planche. Chaque feuille en emporte la moitié qui lui appartient.
    const CARTE_LOCALE = "images/grimoire/monde-587.webp";
    let carteMonde = globalThis.IMAGES.url("img:v1797183603/Ivalis/Cartes/monde-587-8e88b1fb7052.png");
    let pagesCarte = [];
    const pages = {};
    // Si le CDN est inaccessible, les deux moitiés basculent ensemble sur la copie du jeu.
    function utiliserCarteLocale() {
        if (carteMonde === CARTE_LOCALE) return;
        carteMonde = CARTE_LOCALE;
        for (const page of pagesCarte) page.querySelector(".image-carte").src = carteMonde;
    }

    // ---------------------------------------------------------------------
    //  LE TRAIT À LA MAIN : des tracés irréguliers, toujours les mêmes pour
    //  un même cadre (une graine), dans un repère 0..100 étiré sur le cadre.
    // ---------------------------------------------------------------------
    function hasard(graine) {
        let s = 0;
        for (const c of String(graine)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
        return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    }
    // Un rectangle tracé deux fois, coins qui dépassent un peu, côtés qui ondulent.
    function cadreMain(graine, ampleur = 1.6) {
        const r = hasard(graine);
        const j = (a) => (r() - 0.5) * 2 * a;
        const trace = () => {
            const coins = [[2 + j(ampleur), 4 + j(ampleur)], [98 + j(ampleur), 3 + j(ampleur)], [97 + j(ampleur), 96 + j(ampleur)], [3 + j(ampleur), 97 + j(ampleur)]];
            let d = `M ${(coins[0][0] - 1.5).toFixed(1)} ${(coins[0][1] + j(1)).toFixed(1)}`;
            for (let i = 1; i <= 4; i++) {
                const a = coins[(i - 1) % 4], b = coins[i % 4];
                const mx = (a[0] + b[0]) / 2 + j(ampleur * 0.8), my = (a[1] + b[1]) / 2 + j(ampleur * 0.8);
                d += ` Q ${mx.toFixed(1)} ${my.toFixed(1)} ${(b[0] + j(0.6)).toFixed(1)} ${(b[1] + j(0.6)).toFixed(1)}`;
            }
            return d + ` L ${(coins[0][0] + 3 + j(1)).toFixed(1)} ${(coins[0][1] + j(1)).toFixed(1)}`;
        };
        return `<svg class="cadre-main" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <path d="${trace()}" class="trait-1"/><path d="${trace()}" class="trait-2"/></svg>`;
    }
    const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const bouton = (id, texte, action, graine) =>
        `<button type="button" class="bouton-grimoire" id="${id}" data-action="${action}">${cadreMain(graine || id)}<span>${texte}</span></button>`;
    const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };
    // (v304 : muet pendant que le livre relit ses pages — StPageFlip annonce
    // alors une « page tournée » qui n'en est pas une.)
    let muet = false;
    const bruitPage = (id) => { if (muet) return; try { if (typeof window.jouerSonEvenement === "function") window.jouerSonEvenement(id); } catch (e) {} };

    // ---------------------------------------------------------------------
    //  LES PAGES
    // ---------------------------------------------------------------------
    const nomJoueur = () => {
        const c = window.COMPTE_JOUEUR;
        return (c && c.nom) || "Voyageur";
    };

    function pageTitre() {
        // (v388) Nico : « sur la page principale, enlève Imaginé par Benjamin et Nicolas Duval,
        // et centre tout ce qui reste ; enlève aussi Les Chroniques ».
        // (v515) Nico : « l'image de fond du sommaire sur la première page ; enlève les deux séparations et le bloc
        // du son (il passe sur un post-it, son_postit.js) ; Ivalis le jeu de rôle centré, plus gros ».
        return `${fondSommaire("gauche")}<div class="contenu-page page-titre">
            <h1 class="titre-ivalis">Ivalis</h1>
            <div class="titre-sous">le jeu de rôle</div>
            <small class="version-livre" aria-label="Version ${window.VERSION_IVALIS}">${window.VERSION_IVALIS}</small>
          </div>`;
    }

    // (v515) Nico : « enlève Journal d'un aventurier, le cadre dessiné et les séparations ; les boutons dans la police
    // de l'ancien sommaire, sans soulignage ni numéro, sans cadre, sur une aquarelle. Une partie chargée : plus de
    // Charger ni de Nouvelle partie ; Paramètres, Compte, Quitter recentrés, le nom de la partie au-dessus. »
    // (v520) Nico : « le nom du groupe plus haut, détaché du reste et souligné, avec un petit dessin de séparation dessous ».
    const FLEURON_ACCUEIL = `<svg class="fleuron fleuron-accueil" viewBox="0 0 200 24" aria-hidden="true"><path d="M 8 12 C 40 4 70 4 92 12 M 108 12 C 130 4 160 4 192 12 M 92 12 C 96 6 104 6 108 12 C 104 18 96 18 92 12 Z"/><circle cx="100" cy="12" r="2.2"/></svg>`;
    const TEINTE_ACCUEIL = { nouvelle: "groupe", charger: "carte", quitter: "recit" };   // (v670) Nico : « Quitter en violet »
    // (v670) Nico : « l'onglet Paramètres, enlève le bouton et mets en bas à droite de la page une toute petite roue
    // crantée grise ». Elle sert aussi hors d'une partie : en partie, le bandeau ne mène plus au sommaire.
    const ROUE_PARAMETRES = `<button type="button" class="roue-parametres" id="grimoire-btn-parametres" data-action="parametres" aria-label="Paramètres" title="Paramètres"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 2h3.4l.5 2.6c.7.2 1.3.5 1.9.9l2.3-1.3 2.4 2.4-1.3 2.3c.4.6.7 1.2.9 1.9l2.6.5v3.4l-2.6.5c-.2.7-.5 1.3-.9 1.9l1.3 2.3-2.4 2.4-2.3-1.3c-.6.4-1.2.7-1.9.9l-.5 2.6h-3.4l-.5-2.6c-.7-.2-1.3-.5-1.9-.9l-2.3 1.3-2.4-2.4 1.3-2.3c-.4-.6-.7-1.2-.9-1.9L2 13.7v-3.4l2.6-.5c.2-.7.5-1.3.9-1.9L4.2 5.6l2.4-2.4 2.3 1.3c.6-.4 1.2-.7 1.9-.9zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/></svg></button>`;
    const entreeAccueil = (action, texte) => `<button type="button" class="entree-accueil" id="grimoire-btn-${action}" data-action="${action}">${lavisIndex(TEINTE_ACCUEIL[action])}<span>${texte}</span></button>`;
    function pageJournal() {
        const nom = enPartie ? nomDeLaPartie() : "";
        return `${fondSommaire("droite")}<div class="contenu-page page-journal${enPartie ? " en-partie" : ""}">
            ${enPartie ? `<div class="entete-partie-accueil"><div class="nom-partie-accueil" id="grimoire-nom-partie">${echapper(nom)}</div>${FLEURON_ACCUEIL}</div>` : ""}
            <div class="journal-entrees">
              ${enPartie ? "" : entreeAccueil("nouvelle", "Nouvelle partie") + entreeAccueil("charger", "Charger partie")}
              ${entreeAccueil("quitter", "Quitter")}
            </div>
          </div>`;
    }
    function majAccueil() {
        if (pages[2]) pages[2].innerHTML = pageJournal();
        // (v670) Nico : « vire le bouton Compte et mets en blanc, en haut de la fenêtre, un encart avec l'adresse mail ; un
        // clic dessus ouvre les pages du compte ; il disparaît quand une partie est chargée ».
        const compte = document.getElementById("grimoire-btn-compte");
        if (compte) compte.textContent = (window.COMPTE_JOUEUR && window.COMPTE_JOUEUR.email) || "Mon compte";
    }

    // (v395) Nico : « dans le sommaire, mets des couleurs aquarelle sous les titres et sous
    // le titre de la page » : un lavis (grimoire_fiches.js) sous chaque entrée, une couleur
    // par chapitre, et l'or sous « Sommaire ».
    const TEINTES_INDEX = {
        fiches: { couleurs: ["#b3261e", "#c8402f", "#8f1d15"], opacite: 0.3, nom: "index-fiches" },
        groupe: { couleurs: ["#b3261e", "#c8402f", "#8f1d15"], opacite: 0.3, nom: "index-groupe" },
        carte: { couleurs: ["#5f86b0", "#7fa2c4", "#4a6f98"], opacite: 0.3, nom: "index-carte" },
        combats: { couleurs: ["#9b2c22", "#7a1d14", "#c0503a"], opacite: 0.32, nom: "index-combats" },
        recit: { couleurs: ["#8a5fb0", "#a37cc4", "#6d4890"], opacite: 0.26, nom: "index-recit" },
        titre: { couleurs: ["#d9a93a", "#e8c25a", "#b8862a"], opacite: 0.46, nom: "index-titre" }
    };
    const lavisIndex = (cle) => {
        const d = window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.dessins;
        return d && d.lavis ? d.lavis(TEINTES_INDEX[cle] || TEINTES_INDEX.titre, "sommaire-" + cle) : "";
    };
    // Le nom de la partie en cours (sous le titre du sommaire).
    const nomDeLaPartie = () => {
        const id = window.ID_PARTIE_COURANTE;
        const p = (window.LISTE_PARTIES_CACHE || []).find(x => x.id === id) || (partieChoisie && partieChoisie.id === id ? partieChoisie : null);
        return (p && p.nom) || "";
    };
    // Le fond du sommaire (v312) : une image sur la double page, à 20 % ; chaque
    // page en montre sa moitié, étirée jusqu'à ses bords.
    const fondSommaire = (cote) => `<div class="fond-sommaire ${cote}" style="background-image:url('${IMAGES.sommaire}')" aria-hidden="true"></div>`;
    // (v515) Nico : « enlève le sommaire » : en partie, la double page des chapitres reste vide (la note du livre y
    // garde sa place) ; le livre s'ouvre sur la carte du monde, où mène aussi le marque-page au globe.
    function indexHtml() {
        return [
            `<div class="contenu-page page-index"></div>`,
            `<div class="contenu-page page-index droite"><p class="note-index" id="grimoire-note-index" aria-live="polite"></p></div>`
        ];
    }
    // (v546 : les marque-pages en tissu — globe, menu, plume, rouleau, silhouette — cèdent la place au bandeau du menu.)
    // (v563 : le marque-page de la marche aussi — Nico : « plus de marque-page pour le grimoire » ; les voyages se décident dans le RP.)
    function pageCarte(cote) {
        const el = document.createElement("div");
        el.className = `page-grimoire page-papier ${cote} page-carte`;
        el.id = "grimoire-carte-" + cote;
        // Les légendes et la règle suivent exactement la découpe de chaque feuille,
        // y compris quand StPageFlip la plie ou la duplique pendant le geste.
        const x = cote === "gauche" ? 0 : PAGE.w;
        el.innerHTML = `<div class="contenu-carte">
            <img class="image-carte" alt="La carte du monde" draggable="false">
            <svg class="encre-carte" viewBox="${x} 0 ${PAGE.w} ${PAGE.h}" preserveAspectRatio="none" aria-hidden="true">
                <use href="#legendes-monde"></use>
            </svg></div>`;
        const img = el.querySelector("img");
        img.onerror = utiliserCarteLocale;
        img.src = carteMonde;
        return el;
    }

    // La double page d'un chapitre : [gauche, droite].
    function chapitreHtml(nom) {
        if (nom === "index") return indexHtml();
        // (v395) Les Paramètres, leurs catégories et leurs pages dédiées (grimoire_parametres.js).
        if (nom === "parametres" && window.GRIMOIRE_PARAMETRES) return window.GRIMOIRE_PARAMETRES.html();
        const revenir = `<button type="button" class="lien-grimoire revenir" data-action="revenir">← Revenir au journal</button>`;
        if (nom === "nouvelle") return [
            `<div class="contenu-page page-chapitre">
               <h2>Nouvelle partie</h2>
               <p class="texte-plume">Pour fonder un nouveau groupe d'aventuriers, inscris d'abord la Clé de Rune.</p>
               <p class="texte-plume">Puis donne un nom au groupe et un mot de passe : ceux de ta table le taperont pour vous rejoindre.</p>
               ${revenir}
             </div>`,
            `<div class="contenu-page page-chapitre page-formulaire">
               <form id="grimoire-form-cle" class="form-grimoire" novalidate>
                 <label class="champ-grimoire">Clé de Rune
                   <input type="password" id="grimoire-saisie-cle" autocomplete="off"></label>
                 ${bouton("grimoire-valider-cle", "Ouvrir", "valider-cle")}
                 <p class="message-grimoire" id="grimoire-msg-cle"></p>
               </form>
               <form id="grimoire-form-groupe" class="form-grimoire" novalidate hidden>
                 <label class="champ-grimoire">Nom du groupe
                   <input type="text" id="grimoire-nom-groupe" autocomplete="off" maxlength="40"></label>
                 <label class="champ-grimoire">Mot de passe de l'équipe
                   <input type="password" id="grimoire-mdp-groupe" autocomplete="new-password"></label>
                 ${bouton("grimoire-creer-groupe", "Fonder le groupe", "creer-groupe")}
                 <p class="message-grimoire" id="grimoire-msg-groupe"></p>
               </form>
             </div>`
        ];
        if (nom === "charger") return [
            `<div class="contenu-page page-chapitre">
               <h2>Archives d'Ivalis</h2>
               <p class="texte-plume">Choisis la session à réveiller :</p>
               <div class="liste-parties-grimoire" id="grimoire-liste-parties"></div>
               ${revenir}
             </div>`,
            `<div class="contenu-page page-chapitre page-formulaire" id="grimoire-sceau-partie">
               <p class="texte-plume attente">Choisis une session sur la page de gauche.</p>
             </div>`
        ];
        if (nom === "compte") {
            const c = window.COMPTE_JOUEUR || {};
            const auto = typeof window.connexionAutomatique === "function" ? window.connexionAutomatique() : true;
            return [
                `<div class="contenu-page page-chapitre">
                   <h2>Compte</h2>
                   <p class="ligne-compte"><span>Nom</span><b>${echapper(c.nom || nomJoueur())}</b></p>
                   <p class="ligne-compte"><span>E-mail</span><b>${echapper(c.email || "—")}</b></p>
                   <p class="ligne-compte"><span>Rôle</span><b>${c.admin ? "Valide les inscriptions" : "Joueur"}</b></p>
                   <label class="case-grimoire"><input type="checkbox" id="grimoire-connexion-auto"${auto ? " checked" : ""}> Connexion automatique</label>
                   ${c.admin ? bouton("grimoire-btn-demandes", "Demandes d'inscription", "demandes") : ""}
                   ${bouton("grimoire-btn-deconnexion", "Se déconnecter", "deconnecter")}
                   ${revenir}
                 </div>`,
                `<div class="contenu-page page-chapitre page-formulaire">
                   <h3>Changer de mot de passe</h3>
                   <form id="grimoire-form-mdp" class="form-grimoire" novalidate>
                     <label class="champ-grimoire">Mot de passe actuel
                       <input type="password" id="grimoire-mdp-actuel" autocomplete="current-password"></label>
                     <label class="champ-grimoire">Nouveau mot de passe
                       <input type="password" id="grimoire-mdp-nouveau" autocomplete="new-password"></label>
                     <label class="champ-grimoire">Confirme le nouveau
                       <input type="password" id="grimoire-mdp-confirmer" autocomplete="new-password"></label>
                     ${bouton("grimoire-changer-mdp", "Changer", "changer-mdp")}
                     <p class="message-grimoire" id="grimoire-msg-mdp"></p>
                   </form>
                 </div>`
            ];
        }
        return [
            `<div class="contenu-page page-chapitre"><p class="texte-plume attente">Ces pages attendent leur chapitre.</p>${revenir}</div>`,
            `<div class="contenu-page page-chapitre"></div>`
        ];
    }

    // ---------------------------------------------------------------------
    //  Une seule échelle pour le livre fermé et la double page (v569).
    //  Le cadrage fixe la taille. La marge au pied du livre ne change
    //  que sa position, sans agrandir la couverture ni la double page.
    // ---------------------------------------------------------------------
    function mesurer() {
        const vw = window.innerWidth, vh = window.innerHeight;
        // Réserver la place des deux bandeaux sans doubler la marge iPad.
        const menu = document.getElementById("menu-livre");
        const hauteurMenu = menu ? menu.getBoundingClientRect().height : 0;
        const margeHaute = menu ? parseFloat(getComputedStyle(menu).paddingTop) || 0 : 0;
        const bandeau = Math.max(0, hauteurMenu - margeHaute);
        const dessus = hauteurMenu + bandeau * (enPartie ? 1 : 0.35);
        const cadrage = enPartie ? vh : vh * (vw <= vh ? 0.76 : 0.90);
        const marge = Math.min(24, Math.max(10, vw * 0.0135));
        const s = Math.min(Math.max(1, vw - 2 * marge) / RELIURE.w, Math.max(1, cadrage - dessus) / RELIURE.h);
        const pied = vh - (enPartie ? 0 : Math.min(12, Math.max(5, vh * 0.012)));
        const gauche = (vw - RELIURE.w * s) / 2 - RELIURE.x * s;
        const haut = pied - (RELIURE.h + RELIURE.y) * s;
        return { s, gauche, haut };
    }
    function poser() {
        if (!scene) return;
        const m = mesurer();
        scene.style.left = m.gauche + "px";
        scene.style.top = m.haut + "px";
        ecran.style.setProperty("--haut-reliure", (m.haut + RELIURE.y * m.s) + "px");
        scene.style.width = LIVRE.w * m.s + "px";
        scene.style.height = LIVRE.h * m.s + "px";
        scene.style.setProperty("--u", (PAGE.w * m.s / 100) + "px");   // 1 % de la largeur d'une page
        scene.style.setProperty("--s", String(m.s));
        scene.style.setProperty("--marge-gauche", m.gauche + "px");   // (v306) la place à gauche du livre ouvert
        scene.style.setProperty("--place-haut", Math.max(0, m.haut) + "px");   // (v450) la place au-dessus du livre
        livre.style.left = ZONE.x * m.s + "px";
        livre.style.top = ZONE.y * m.s + "px";
        livre.style.width = ZONE.w * m.s + "px";
        livre.style.height = ZONE.h * m.s + "px";
        // (v333) remettre le livre à la taille de l'écran n'est pas tourner une page : sans bruit
        if (pageFlip) { const avant = muet; muet = true; try { pageFlip.update(); } catch (e) {} muet = avant; }
    }

    // ---------------------------------------------------------------------
    //  LA CONSTRUCTION
    // ---------------------------------------------------------------------
    // LE BANDEAU DU MENU (v546). Nico : « un bandeau menu en haut de l'écran qui s'adapte à toutes les tailles d'écran,
    // comme l'image ; les onglets : Sommaire / Carte / Récit / Camp / Tâches / Personnages / Glossaire (le glossaire
    // n'est pour l'instant rattaché à rien) ; vire les marque-pages en tissu ; à la place de la roue crantée, un
    // haut-parleur pour ouvrir les réglages du son et du chat ; vire les boutons dorés du camp et du son des coins ».
    // Chaque onglet reprend le geste du marque-page (ou du bouton) qu'il remplace (agir).
    const ONGLETS_MENU = [
        // (v670) Nico : « une fois la partie chargée, enlève le bouton Sommaire et mets à la place, dans le même style : Quitter ».
        ["quitter", "Quitter", "quitter"],
        ["carte", "Carte", "marque-page"],              // la carte du monde (l'ancien marque-page au globe)
        // (v563) Nico : « plus de marque-page pour le grimoire : tu vas rajouter dans le bandeau menu haut un bouton Lieux ».
        ["lieux", "Lieux", "marque-lieux"],             // les lieux découverts (grimoire_lieux.js)
        ["recit", "Récit", "marque-recit"],             // le récit ; une 2e fois, ses chapitres (l'ancienne plume)
        // (v671) Nico : « enlève le bouton Camp ; Tâches, on va le renommer Expédition, et ça ouvre la double page d'expédition ».
        ["expedition", "Expédition", "marque-expedition"],
        ["personnages", "Personnages", "marque-heros"], // les membres du clan (l'ancien ruban violet)
        ["glossaire", "Glossaire", "glossaire"]         // rattaché à rien pour l'instant
    ];
    // Le verre et son reflet sont déjà peints sur le médaillon. Deux ondes de
    // même période spatiale glissent en sens inverse à la surface de l'ambre.
    const GLOBE_AMBRE = `<svg class="globe-ambre" viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="ambre-profond" x1="0" x2="0" y1="0" y2="1">
            <stop stop-color="#f8ac3b"/><stop offset=".13" stop-color="#c46415"/>
            <stop offset=".43" stop-color="#913603"/><stop offset=".76" stop-color="#ec7b0e"/>
            <stop offset=".89" stop-color="#ffbf43"/><stop offset="1" stop-color="#8b3103"/>
          </linearGradient>
          <radialGradient id="ambre-verre" cx=".49" cy=".46" r=".55">
            <stop offset=".5" stop-color="#381100" stop-opacity="0"/>
            <stop offset=".83" stop-color="#481600" stop-opacity=".28"/>
            <stop offset="1" stop-color="#170901" stop-opacity=".94"/>
          </radialGradient>
          <radialGradient id="ambre-eclat">
            <stop stop-color="#fff5aa" stop-opacity=".86"/>
            <stop offset="1" stop-color="#ffc438" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <g class="niveau-ambre">
          <path class="vague-ambre arriere" fill="#ec951f" stroke="#ffd681" stroke-width="1.6"
                d="M0 -3q30 10 60 0t60 0t60 0t60 0v125H0Z"/>
          <g class="vague-ambre avant">
            <path fill="url(#ambre-profond)" stroke="#ffda79" stroke-width="2"
                  d="M0 2q30 -12 60 0t60 0t60 0t60 0v82H0Z"/>
            <g fill="#ffe5a0" opacity=".62">
              <circle cx="23" cy="21" r="2"/><circle cx="30" cy="15" r="1"/>
              <circle cx="95" cy="38" r="1.6"/><circle cx="143" cy="21" r="2"/>
              <circle cx="150" cy="15" r="1"/><circle cx="215" cy="38" r="1.6"/>
            </g>
          </g>
          <ellipse cx="46" cy="61" rx="43" ry="17" fill="url(#ambre-eclat)"/>
        </g>
        <circle cx="60" cy="60" r="60" fill="url(#ambre-verre)"/>
        <path d="M12 47Q7 67 21 86M74 111Q91 107 102 90" fill="none" stroke="#ffe8a6" stroke-width="2.5" opacity=".48"/>
        <ellipse cx="92" cy="85" rx="13" ry="8" fill="url(#ambre-eclat)" transform="rotate(-44 92 85)"/>
      </svg>`;
    const HAUT_PARLEUR_MENU = `<svg viewBox="0 0 40 40" aria-hidden="true">
        <defs><linearGradient id="or-menu-livre" x1="0" x2="0.35" y1="0" y2="1">
          <stop stop-color="#f8d180"/><stop offset=".25" stop-color="#fff5c3"/>
          <stop offset=".55" stop-color="#c78738"/><stop offset=".75" stop-color="#ffdf91"/><stop offset="1" stop-color="#a56323"/>
        </linearGradient></defs>
        <path d="M4 15h6l10-8v26l-10-8H4Z"/>
        <path class="onde" d="M25 14q5 6 0 12"/><path class="onde" d="M30 9q10 11 0 22"/></svg>`;
    // Une porte dorée, dans le ton des insignes du bandeau.
    const PORTE_MENU = `<svg viewBox="0 0 40 40"><path d="M5 37V14Q5 3 16 3T27 14V16H23V14Q23 7 16 7T9 14V33H23V28H27V37Z"/><path d="M15 19.5H28V14L38 22L28 30V24.5H15Z"/></svg>`;
    // (v671) L'Expédition : un étendard planté sur la montagne (la boussole est déjà la Carte).
    const ETENDARD_MENU = `<svg viewBox="0 0 40 40"><path d="M13 2h2.6L30 7.5 15.6 13v4.5L21 25l4.5-6L39 38H1L13 17.5Z"/></svg>`;
    function htmlMenuLivre() {
        return `<nav class="menu-livre" id="menu-livre" aria-label="Le menu du livre">
            <span class="menu-livre-coin" aria-hidden="true">${GLOBE_AMBRE}</span>
            <div class="menu-livre-onglets">
              <div class="menu-livre-rangee">
                <span class="menu-livre-curseur" id="menu-livre-curseur" aria-hidden="true"></span>
                ${ONGLETS_MENU.map(([cle, nom, action]) =>
                    `<button type="button" class="onglet-livre" data-onglet="${cle}" data-action="${action}">
                      <span class="insigne-livre" aria-hidden="true">${{ quitter: PORTE_MENU, expedition: ETENDARD_MENU }[cle] || ""}</span><span class="libelle-livre">${nom}</span>
                      <span class="reflet-livre" aria-hidden="true"></span>
                    </button>`).join("")}
              </div>
            </div>
            <button type="button" class="menu-livre-coin menu-livre-son" id="menu-livre-son" data-action="son-livre"
                    aria-label="Le son et le vocal" title="Le son et le vocal" aria-expanded="false">${HAUT_PARLEUR_MENU}</button>
          </nav>`;
    }
    // Les onglets qui ne servent qu'en partie s'éteignent dehors.
    function majMenuLivre() {
        const menu = document.getElementById("menu-livre");
        if (!menu) return;
        menu.querySelectorAll(".onglet-livre").forEach(b => {
            const cle = b.dataset.onglet;
            const eteint = cle !== "quitter" && cle !== "glossaire" && !enPartie;
            b.disabled = eteint;
            b.classList.toggle("eteint", eteint);
        });
        majOngletActif();
    }
    // L'onglet de la double page ouverte, éclairé (comme « Grimoire » sur l'image de Nico).
    // (v548) Nico : « quand on clique de Carte à Récit, l'onglet sélectionné sursaute vers Tâches, revient à Récit et
    // clignote trois fois : quand on clique sur un onglet, que la sélection reste et ne s'actualise pas en fonction
    // de là où se trouvent les pages ; si on tourne la page manuellement, l'affichage va sur le bon onglet ».
    // L'onglet touché garde la main (ongletChoisi) le temps que son geste se fasse ; le livre posé, la première
    // page tournée ensuite (à la main, ou par un autre geste) rend la main aux pages. Pendant que les feuillets
    // défilent, rien ne bouge.
    let ongletChoisi = null;
    function choisirOnglet(cle) {
        const o = ongletChoisi = { cle, depuis: Date.now(), pose: false };
        allumerOnglet(cle);
        let calme = 0;
        const guetter = () => {
            if (ongletChoisi !== o) return;
            const repos = !pageFlip || (pageFlip.getState() === "read" && !defileEnCours && pageEnAttente === null);
            calme = repos ? calme + 1 : 0;
            if (calme >= 6 && Date.now() - o.depuis > 500) { o.pose = true; return; }
            setTimeout(guetter, 80);
        };
        setTimeout(guetter, 80);
    }
    // La double page sous les yeux est-elle l'une de celles-ci ?
    function pageDans() {
        if (!pageFlip || !ouvert || defileEnCours) return () => false;
        const i = pageFlip.getCurrentPageIndex(), g = i % 2 === 1 ? i : i - 1;
        const ici = [listeActuelle[g], listeActuelle[g + 1]];
        return (l) => ici.some(el => el && l.includes(el));
    }
    // (v671) Nico : « en sous-onglet d'Expédition, mets Former le conseil et Tâches, que tu vas renommer Quêtes » ; « dans
    // Personnages, en sous-onglet, Entraînement ». (v674) Plus de sous-onglet « Expédition » : l'onglet y mène déjà.
    const SOUS_ONGLETS = {
        expedition: [
            { id: "conseil", nom: "Former le conseil", icone: "conseil", agir: () => window.GRIMOIRE_GROUPE?.formerLeConseil() },
            { id: "quetes", nom: "Quêtes", icone: "quetes", agir: () => { son(); window.GRIMOIRE_MISSION?.ouvrir(); } }
        ],
        personnages: [
            { id: "personnages", nom: "Personnages", icone: "compagnons", agir: () => { son(); window.GRIMOIRE_MEMBRES?.ouvrir(); } },
            { id: "entrainement", nom: "Entraînement", icone: "entrainement", agir: () => { son(); window.GRIMOIRE_COMBATS?.ouvrir(); } }
        ],
        // (v688) Nico : « quand on ouvre une fiche de personnage, un accès rapide à compétences / inventaire / Talents ».
        fiche: [
            { id: "competences", nom: "Compétences", icone: "lecture" },
            { id: "inventaire", nom: "Inventaire", icone: "sac" },
            { id: "talents", nom: "Talents", icone: "expedition" }
        ].map(o => ({ ...o, agir: () => { son(); const f = window.GRIMOIRE_FICHES; f?.ouvrir(f.herosAffiche(), "onglet-" + o.id); } }))
    };
    const PAGES_FICHE = { competences: ["comp-g", "comp-d"], inventaire: ["inv-g", "inv-d"], talents: ["tal-g", "tal-d", "tal2-g", "tal2-d"] };
    function majSousOnglets(dans) {
        if (defileEnCours) return;      // les pages défilent : la frise attend la page d'arrivée
        const poser = (source, actif) => window.SOUS_MENU.afficher(source, actif ? SOUS_ONGLETS[source] : [], actif);
        poser("expedition", dans(pagesGroupe) ? "expedition" : dans(pagesMission) ? "quetes" : "");   // sur sa page, aucun n'est allumé
        poser("personnages", dans(pagesMembres) ? "personnages" : dans(pagesCombats) ? "entrainement" : "");
        const fiche = dans(pagesFiches) && window.GRIMOIRE_FICHES?.herosAffiche();
        const feuilles = fiche ? window.GRIMOIRE_FICHES.pages() : {};
        poser("fiche", fiche ? Object.keys(PAGES_FICHE).find(cle => dans(PAGES_FICHE[cle].map(f => feuilles[f]))) || "fiche" : "");   // sur la première page, aucun n'est allumé
    }
    // (v701) L'onglet et la page ouverts, pour le bouton DEV (menu_dev.js) ; « hors » : le sommaire et les Paramètres.
    function section() {
        const dans = pageDans();
        return Object.entries({ carte: pagesCarte, regions: pagesRegions, lieux: pagesLieux, expedition: pagesGroupe, quetes: pagesMission,
            personnages: pagesMembres, entrainement: pagesCombats, fiche: pagesFiches, liens: pagesLiens, prive: pagesPrive, recit: suite,
            hors: [0, 1, 2, 3, 4].map(i => pages[i]) }).find(([, l]) => dans(l))?.[0] || "";
    }
    function pagesOuvertes() {
        const i = pageFlip ? pageFlip.getCurrentPageIndex() : 0, g = i % 2 === 1 ? i : i - 1;
        return [listeActuelle[g], listeActuelle[g + 1]].filter(Boolean);
    }
    function majOngletActif() {
        const dans = pageDans();
        majSousOnglets(dans);
        if (ongletChoisi) { allumerOnglet(ongletChoisi.cle); return; }
        if (defileEnCours) return;
        let actif = "";
        if (pageFlip && ouvert) {
            if (dans(pagesCarte) || dans(pagesRegions)) actif = "carte";
            else if (dans(pagesLieux)) actif = "lieux";
            else if (dans(pagesGroupe) || dans(pagesMission)) actif = "expedition";
            else if (dans(pagesMembres) || dans(pagesFiches) || dans(pagesLiens) || dans(pagesCombats)) actif = "personnages";
            else if (dans(suite)) actif = "recit";
        }
        allumerOnglet(actif);
    }
    // Une page vient de tourner : après le geste d'un onglet (livre posé), ce sont de nouveau les pages qui disent l'onglet.
    function pageTourneeOnglet() {
        if (ongletChoisi && ongletChoisi.pose && !defileEnCours) ongletChoisi = null;
        majOngletActif();
    }
    function allumerOnglet(actif) {
        const menu = document.getElementById("menu-livre");
        if (!menu) return;
        const avant = menu.querySelector(".onglet-livre.actif");
        // La mise à jour périodique ne doit ni rejouer le reflet ni contrarier le défilement au doigt.
        if ((avant?.dataset.onglet || "") === actif) return;
        menu.querySelectorAll(".onglet-livre").forEach(b => {
            b.classList.toggle("actif", b.dataset.onglet === actif);
            if (b.dataset.onglet === actif) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
        });
        placerCurseur(menu);
    }
    // Le cartouche fait partie de la rangée défilante. Ses coordonnées restent
    // celles du bouton, même pendant un balayage ou un changement de direction.
    function placerCurseur(menu, sansGlisser = false) {
        const curseur = menu.querySelector(".menu-livre-curseur");
        const b = menu.querySelector(".onglet-livre.actif");
        if (!b || !b.offsetWidth) { curseur.classList.remove("visible"); return; }
        const direct = sansGlisser || !curseur.classList.contains("visible");
        const marge = 5;
        const x = b.offsetLeft - marge, w = b.offsetWidth + 2 * marge;
        curseur.classList.toggle("sans-glisser", direct);
        curseur.style.width = w + "px";
        curseur.style.transform = `translateX(${x}px)`;
        if (direct) { void curseur.offsetWidth; curseur.classList.remove("sans-glisser"); }
        curseur.classList.add("visible");
        const piste = menu.querySelector(".menu-livre-onglets");
        if (x < piste.scrollLeft || x + w > piste.scrollLeft + piste.clientWidth) {
            piste.scrollTo({ left: x + (w - piste.clientWidth) / 2,
                behavior: sansGlisser || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
    }

    function construire() {
        if (initialise) return true;
        ecran = document.getElementById("ecran-grimoire");
        if (!ecran) return false;
        origine = { parent: ecran.parentNode, suivant: ecran.nextSibling };
        ecran.innerHTML = `
          <picture>
            <source media="(orientation: portrait)" srcset="${globalThis.IMAGES.url('img:v1797245770/Ivalis/Interface/salle_marbre_portrait-598.webp')}">
            <img class="grimoire-table" id="grimoire-table" src="${IMAGES.table}" alt="" draggable="false">
          </picture>
          <div class="grimoire-scene ferme" id="grimoire-scene">
            <div class="grimoire-ombre" aria-hidden="true"></div>
            <img class="grimoire-fond-livre" src="${IMAGES.livre}" alt="" draggable="false">
            <!-- (v515) Quitter : un grand texte blanc, en gras, au milieu du livre ; un toucher ailleurs l'efface. -->
            <!-- (v532) Les deux choix, tous deux proposés, avec un effet magique sur le texte blanc. -->
            <div class="texte-quitter" id="grimoire-papier-quitter" aria-hidden="true">
              <span class="etincelles-quitter" aria-hidden="true">${"<i></i>".repeat(14)}</span>
              <button type="button" class="choix-quitter" id="grimoire-quitter-partie" data-action="quitter-partie" tabindex="-1"><span>Quitter la partie</span></button>
              <button type="button" class="choix-quitter" id="grimoire-quitter-jeu" data-action="quitter-jeu" tabindex="-1"><span>Quitter le jeu</span></button></div>
            <div class="grimoire-livre" id="grimoire-livre">
              <div class="page-grimoire page-dos" data-density="hard" id="grimoire-page-0"></div>
              <div class="page-grimoire page-papier gauche" id="grimoire-page-1"></div>
              <div class="page-grimoire page-papier droite" id="grimoire-page-2"></div>
              <div class="page-grimoire page-papier gauche" id="grimoire-page-3"></div>
              <div class="page-grimoire page-papier droite" id="grimoire-page-4"></div>
              <div class="page-grimoire page-dos" data-density="hard" id="grimoire-page-5"></div>
            </div>
            <div class="grimoire-ouverture" aria-hidden="true">
              <div class="grimoire-plat">
                <div class="page-couverture"><img src="${IMAGES.couverture}" alt="" draggable="false"></div>
                <div class="grimoire-tranche"></div>
                <div class="grimoire-interieur"><img class="grimoire-fond-livre" src="${IMAGES.livre}" alt="" draggable="false"></div>
              </div>
              <div class="grimoire-garde"></div>
              <div class="grimoire-garde"></div>
              <div class="grimoire-garde"><div class="page-papier gauche">${pageTitre()}</div></div>
            </div>
            <button type="button" class="grimoire-attrape" id="grimoire-attrape" aria-label="Ouvrir le grimoire"></button>
          </div>
          <p class="grimoire-invite" id="grimoire-invite">Touchez le grimoire pour l'ouvrir</p>
          <button type="button" class="compte-accueil" id="grimoire-btn-compte" data-action="compte" title="Mon compte"></button>
          ${ROUE_PARAMETRES}
          ${htmlMenuLivre()}
          <nav id="sous-menu-livre" aria-hidden="true" inert>
            <div class="frise-livre">
              <button type="button" class="fleche-frise" aria-label="Défiler vers la gauche"></button>
              <div class="piste-frise"></div>
              <button type="button" class="fleche-frise" aria-label="Défiler vers la droite"></button>
            </div>
          </nav>
          ${window.MENU_DEV.HTML}`;
        window.SOUS_MENU.installer(document.getElementById("sous-menu-livre"));
        window.MENU_DEV.installer();
        // Recaler sans glissement après une rotation ou le chargement de la police.
        const menu = document.getElementById("menu-livre");
        const recaler = () => placerCurseur(menu, true);
        if (typeof ResizeObserver === "function") {
            const veilleMenu = new ResizeObserver(recaler);
            veilleMenu.observe(menu.querySelector(".menu-livre-onglets"));
            // Une police tardive peut redistribuer les largeurs sans changer celle de la rangée.
            menu.querySelectorAll(".onglet-livre").forEach(b => veilleMenu.observe(b));
        } else {
            window.addEventListener("resize", recaler);
            if (document.fonts) document.fonts.ready.then(recaler);
        }
        scene = document.getElementById("grimoire-scene");
        livre = document.getElementById("grimoire-livre");
        attrape = document.getElementById("grimoire-attrape");
        const table = ecran.querySelector("#grimoire-table");
        table.addEventListener("error", () => {
            table.parentElement.querySelector("source").srcset = "images/grimoire/salle_marbre_portrait.webp";
            table.src = "images/grimoire/salle_marbre.webp";
        }, { once: true });
        // Si le service d'images est indisponible, le livre reste visible.
        // Le double du plat utilise le même détourage que le fond.
        scene.querySelectorAll(".page-couverture img, .grimoire-fond-livre").forEach(img => {
            const fichier = img.classList.contains("grimoire-fond-livre") ? "livre_secours" : "couverture";
            img.addEventListener("error", () => { img.srcset = "images/grimoire/" + fichier + ".webp"; }, { once: true });
        });
        const derniereGarde = scene.querySelector(".grimoire-garde:last-child");
        const terminer = (ev) => {
            if (ev.animationName !== "pivoter-plat") return;
            scene.classList.remove("ouverture");
            livre.inert = false;
        };
        derniereGarde.addEventListener("animationend", terminer);
        derniereGarde.addEventListener("animationcancel", terminer);
        for (let i = 0; i <= 5; i++) pages[i] = document.getElementById("grimoire-page-" + i);
        dos = pages[5];
        vierges = Array.from({ length: NB_VIERGES }, (_, i) => {
            const el = document.createElement("div");
            el.className = `page-grimoire page-papier ${i % 2 === 0 ? "gauche" : "droite"} page-vierge`;
            el.id = "grimoire-vierge-" + i;
            livre.insertBefore(el, dos);
            return el;
        });
        feuillets = Array.from({ length: NB_FEUILLETS }, (_, i) => pageManuscrite(i));
        listeActuelle = [pages[0], pages[1], pages[2], pages[3], pages[4], ...vierges, dos];
        pagesCarte = [pageCarte("gauche"), pageCarte("droite")];
        pages[1].innerHTML = pageTitre();
        // (v395 : les réglages du son sous le titre ; v515 : sur leur post-it, son_postit.js.)
        pages[2].innerHTML = pageJournal();
        remplirChapitre("");
        // AU DOIGT, TOUT DE SUITE (v298). Nico : « sur iPad le toucher ne se
        // déclenche pas tout de suite, il y a un décalage ». Safari attend
        // avant d'envoyer un « click » ; le grimoire agit dès que le doigt se
        // lève (pointerup), sur la cible où il s'était posé, sans glisser. Le
        // « click » qui suit est ignoré ; seul (le clavier), il agit.
        let appui = null, dernier = null;
        const cibleDe = (el) => {
            if (!el || !el.closest) return null;
            if (el.closest("#grimoire-attrape")) return attrape;
            const c = el.closest("[data-action]");
            return c && ecran.contains(c) && !c.disabled ? c : null;
        };
        const declencher = (c) => { if (c === attrape) ouvrirLivre(); else agir(c); };
        ecran.addEventListener("pointerdown", (ev) => {
            const c = cibleDe(ev.target);
            appui = c ? { c, x: ev.clientX, y: ev.clientY, t: Date.now() } : null;
        }, true);
        ecran.addEventListener("pointerup", (ev) => {
            const a = appui;
            appui = null;
            if (!a || cibleDe(ev.target) !== a.c || Date.now() - a.t > 900 || Math.hypot(ev.clientX - a.x, ev.clientY - a.y) > 14) return;
            // Fermer au clic : sur écran tactile, masquer le panneau dès
            // pointerup envoyerait le clic au guide situé juste dessous.
            if (a.c.dataset.fa === "fermer-choix") { dernier = null; return; }
            dernier = { c: a.c, t: Date.now() };
            declencher(a.c);
        }, true);
        ecran.addEventListener("pointercancel", () => { appui = null; }, true);
        ecran.addEventListener("click", (ev) => {
            const c = cibleDe(ev.target);
            if (!c) return;
            if (dernier && dernier.c === c && Date.now() - dernier.t < 1000) { dernier = null; return; }
            declencher(c);
        });
        // Les champs, les cases et les boutons des pages gardent le doigt et
        // la souris : StPageFlip ne doit pas y voir un début de page tournée.
        ["mousedown", "touchstart"].forEach(type => ecran.addEventListener(type, (ev) => {
            if (ev.target && ev.target.closest && ev.target.closest("input, label, button, select, textarea, .liste-parties-grimoire, .message-grimoire")) ev.stopPropagation();
        }, true));
        ecran.addEventListener("submit", (ev) => { ev.preventDefault(); surEnvoi(ev.target); });
        ecran.addEventListener("change", (ev) => {
            if (ev.target && ev.target.id === "grimoire-connexion-auto" && typeof window.basculerConnexionAuto === "function") {
                son(); window.basculerConnexionAuto(ev.target.checked);
            }
        });
        window.addEventListener("resize", () => { clearTimeout(poser.minuteur); poser.minuteur = setTimeout(poser, 120); });
        initialise = true;
        return true;
    }

    function demarrerPageFlip(pageDepart) {
        if (pageFlip || !window.St || typeof window.St.PageFlip !== "function") return;
        poser();
        pageFlip = new window.St.PageFlip(livre, {
            width: PAGE.w, height: PAGE.h, size: "stretch",
            minWidth: 40, maxWidth: 4000, minHeight: 50, maxHeight: 5000,
            showCover: true, usePortrait: false, autoSize: false,
            drawShadow: true, maxShadowOpacity: 0.45, flippingTime: DUREE_TOURNE,
            // La souris et le doigt, c'est le grimoire qui les suit (brancherPrise).
            mobileScrollSupport: false, clickEventForward: true, useMouseEvents: false,
            disableFlipByClick: true, showPageCorners: false, swipeDistance: 30,
            startPage: pageDepart || 0
        });
        pageFlip.loadFromHTML(livre.querySelectorAll(".page-grimoire"));
        // Un pli suit le geste, même si le lecteur s'arrête sur le coin.
        // Le feuilletage rapide a déjà son propre son de liasse.
        let papier = null;
        function plierFeuille() {
            if (papier !== "coin") return;
            papier = "pli";
            bruitPage("page-pli");
        }
        // v333 : UNE PAGE TOURNE EN ENTIER. StPageFlip date le début d'un geste à
        // la dernière image dessinée : lancé juste après une tâche lourde (l'entrée
        // en partie prépare une trentaine de pages), le geste semblait déjà fini et
        // la page « se téléportait ». Le geste part désormais de sa première image.
        try {
            const rendu = pageFlip.getRender();
            if (rendu && typeof rendu.startAnimation === "function" && typeof rendu.render === "function") {
                const debuter = rendu.startAnimation.bind(rendu), dessiner = rendu.render.bind(rendu);
                rendu.startAnimation = (...a) => { debuter(...a); if (rendu.animation) rendu.animation.startedAt = null; };
                rendu.render = (t) => {
                    if (rendu.animation && rendu.animation.startedAt === null) rendu.animation.startedAt = t;
                    dessiner(t);
                    if (papier === "coin" && pageFlip.getFlipController().getCalculation()?.getFlippingProgress() >= 26) {
                        plierFeuille();
                    }
                };
            }
        } catch (e) {}
        // (v386) LE LIVRE NE SE REDESSINE PLUS QUAND IL NE BOUGE PAS. StPageFlip redessinait toutes
        // ses pages à chaque image (60 fois par seconde), même immobile : chaque page recevait de
        // nouveau son style, et la page entière se recalculait. Au repos (rien ne tourne, aucune
        // page tenue, pas d'ombre), il ne redessine plus que si quelque chose a changé : la double
        // page, la taille du livre, la liste des pages, ou le style d'une page touché d'ailleurs.
        try {
            const rendu = pageFlip.getRender();
            if (rendu && typeof rendu.drawFrame === "function" && typeof MutationObserver === "function") {
                const dessinerPages = rendu.drawFrame.bind(rendu);
                let dernier = null, touche = true, pagesVeillees = null;
                const veille = new MutationObserver(() => { touche = true; });
                const veillerPages = (pages) => {
                    veille.disconnect();
                    pages.forEach(p => { const el = p && typeof p.getElement === "function" ? p.getElement() : null; if (el) veille.observe(el, { attributes: true, attributeFilter: ["style"] }); });
                    pagesVeillees = pages;
                };
                rendu.drawFrame = () => {
                    const collection = pageFlip.getPageCollection(), pages = collection ? collection.getPages() : [];
                    const r = rendu.getRect() || {};
                    const repos = pageFlip.getState() === "read" && !rendu.animation && !rendu.flippingPage && !rendu.bottomPage && !rendu.shadow;
                    const sig = repos ? [rendu.leftPage, rendu.rightPage, pages, pages.length, rendu.orientation, r.left, r.top, r.width, r.height, r.pageWidth] : null;
                    if (sig && dernier && !touche && sig.every((v, i) => v === dernier[i])) return;
                    if (pages !== pagesVeillees) veillerPages(pages);
                    dessinerPages();
                    veille.takeRecords();   // ses propres styles ne comptent pas comme un changement
                    touche = false;
                    dernier = sig;
                };
            }
        } catch (e) {}
        pageFlip.on("flip", (e) => surTourne(Number(e.data)));
        pageFlip.on("changeState", (e) => {
            const etat = String(e.data);
            if (etat === "read") papier = null;  // coin relâché sans changer de page
            if (!papier && !muet && (etat === "user_fold" || etat === "flipping")) {
                papier = "coin";
                bruitPage("page-prise");
            }
            if (window.GRIMOIRE_PARAMETRES) window.GRIMOIRE_PARAMETRES.surEtat(etat);
        });
        pageFlip.on("flip", () => {
            if (!papier) return;    // repositionnement, ouverture ou relecture du livre
            plierFeuille();         // balayage plus rapide qu'une image
            papier = null;
            bruitPage("page-tourne");
        });
        pageFlip.on("flip", () => pageTourneeOnglet());   // (v546) l'onglet de la double page ouverte (v548 : sauf après un onglet touché)
        brancherPrise();
        window.GRIMOIRE_PAGEFLIP = pageFlip;
    }

    // LA PRISE DES PAGES (v299). Un doigt (ou la souris) posé dans la moitié
    // extérieure d'une page, puis qui glisse : StPageFlip reçoit le geste comme
    // si le doigt tenait le coin de ce côté-là (même mouvement, décalé à la
    // hauteur du coin). Un simple toucher ne tourne rien ; les champs, les
    // boutons et les listes gardent le doigt.
    function brancherPrise() {
        let prise = null;
        const pos = (ev) => { const r = livre.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top, r }; };
        livre.addEventListener("pointerdown", (ev) => {
            if (!pageFlip || !ouvert) return;
            if (ev.pointerType === "mouse" && ev.button !== 0) return;
            if (ev.target && ev.target.closest && ev.target.closest("input, label, button, select, textarea, a, [data-action], [data-aide], .liste-parties-grimoire, .nom-livre, .nom-heros")) return;
            // (v342) Nico : « pour les races comme pour les classes, on ne peut pas tourner les
            // pages de gauche pour revenir sur la page d'avant » : leur texte défile sur toute
            // la page, et le geste n'y partait jamais. Sur les pages de la création, un geste
            // surtout horizontal tourne la page ; un geste vertical laisse défiler le texte.
            const defile = ev.target && ev.target.closest ? ev.target.closest(".defile-fiche") : null;
            if (defile && !defile.closest(".page-creation, .fiche-lieu.page-lieux-gauche")) return;
            if (pageFlip.getState() !== "read" || defileEnCours) return;
            const p = pos(ev), pw = p.r.width / 2, h = p.r.height;
            const aGauche = p.x < pw, xp = aGauche ? p.x : p.x - pw;
            if (aGauche ? xp > pw * ZONE_PRISE : xp < pw * (1 - ZONE_PRISE)) return;
            // (v306) la dernière double page vierge : on ne referme pas le livre par la fin.
            if (!aGauche && pageFlip.getCurrentPageIndex() >= nbPages - 3) return;
            // (v339) Nico : « sur la dernière page des classes, on ne doit pas pouvoir
            // tourner la page à droite, ça fait bugger le jeu » : la suite (les champs)
            // ne s'ouvre qu'en choisissant une classe.
            if (!aGauche && window.GRIMOIRE_CREATION && typeof window.GRIMOIRE_CREATION.bloqueEnAvant === "function"
                && window.GRIMOIRE_CREATION.bloqueEnAvant(pageFlip.getCurrentPageIndex())) return;
            // (v312) Nico : « quand on ouvre le livre, bloque le fait qu'on puisse le
            // refermer » : la première double page ne se tourne pas vers la couverture.
            if (aGauche && pageFlip.getCurrentPageIndex() <= 2) return;
            const coinY = p.y >= h / 2 ? h - 1 : 1;
            prise = { id: ev.pointerId, x0: p.x, y0: p.y, dy: coinY - p.y, partie: false, horizontal: !!defile };
            if (!defile) { try { livre.setPointerCapture(ev.pointerId); } catch (e) {} }
        });
        livre.addEventListener("pointermove", (ev) => {
            if (!prise || ev.pointerId !== prise.id) return;
            const p = pos(ev);
            if (!prise.partie) {
                if (Math.hypot(p.x - prise.x0, p.y - prise.y0) < 8) return;
                // (v342) Dans un texte qui défile : vertical, c'est le défilement ; horizontal, la page.
                if (prise.horizontal) {
                    if (Math.abs(p.y - prise.y0) > Math.abs(p.x - prise.x0)) { prise = null; return; }
                    try { livre.setPointerCapture(ev.pointerId); } catch (e) {}
                }
                prise.partie = true;
                pageFlip.startUserTouch({ x: prise.x0, y: prise.y0 + prise.dy });
            }
            pageFlip.userMove({ x: p.x, y: p.y + prise.dy }, false);
            if (ev.cancelable) ev.preventDefault();
        });
        const lacher = (ev) => {
            if (!prise || ev.pointerId !== prise.id) return;
            const a = prise;
            prise = null;
            if (!a.partie) return;
            const p = pos(ev);
            pageFlip.userStop({ x: p.x, y: p.y + a.dy });
        };
        livre.addEventListener("pointerup", lacher);
        livre.addEventListener("pointercancel", lacher);
        brancherPrise.annuler = () => { if (prise && !prise.partie) { try { livre.releasePointerCapture(prise.id); } catch (e) {} prise = null; } };
    }

    // ---------------------------------------------------------------------
    //  OUVRIR, TOURNER, REFERMER
    // ---------------------------------------------------------------------
    function etatOuvert(o) {
        ouvert = o;
        if (o) window.dispatchEvent(new Event("livre-ouvert"));
        scene.classList.toggle("ferme", !o);
        scene.classList.toggle("ouvert", o);
        attrape.style.display = o ? "none" : "block";
        const invite = document.getElementById("grimoire-invite");
        if (invite) invite.classList.toggle("visible", !o);
    }
    function ouvrirLivre() {
        if (ouvert || !pageFlip) return;
        // L'ouverture demandée par le joueur garde le même geste sur PC et tablette,
        // même si le système réduit les animations. Le journal reste sous les gardes.
        scene.classList.add("ouverture");
        bruitPage("livre-ouverture");
        livre.inert = true;
        etatOuvert(true);
        pageFlip.turnToPage(1);
    }
    function surTourne(index) {
        if (defileEnCours) return;               // (v306) les feuillets qui passent ne comptent pas
        if (papierQuitter.sorti && index !== 1 && index !== 2) papierQuitter(false);   // (v395)
        if (window.GRIMOIRE_PARAMETRES) { try { window.GRIMOIRE_PARAMETRES.surTourne(index); } catch (e) { console.error("Grimoire : les paramètres", e); } }
        if (index >= nbPages - 1) {             // la quatrième de couverture : on revient à la dernière double page
            setTimeout(() => { try { pageFlip.flip(nbPages - 3, "top"); } catch (e) {} }, 60);
            return;
        }
        try { ecran.dispatchEvent(new CustomEvent("grimoire-page", { detail: { index, relecture: muet } })); } catch (e) {}
        // (v312) le livre ne se referme plus : arrivé malgré tout sur la couverture, il se rouvre.
        if (index === 0 && ouvert) { setTimeout(() => { try { pageFlip.flip(1, "top"); } catch (e) { try { pageFlip.turnToPage(1); } catch (e2) {} } }, 60); return; }
        else if (index > 0 && !ouvert) etatOuvert(true);
    }
    function remplirChapitre(nom) {
        if (chapitre === "parametres" && window.GRIMOIRE_PARAMETRES) window.GRIMOIRE_PARAMETRES.ranger();
        chapitre = nom;
        const [g, d] = chapitreHtml(nom);
        pages[3].innerHTML = g;
        pages[4].innerHTML = d;
        if (nom === "charger") afficherParties(window.LISTE_PARTIES_CACHE || []);
        if (nom === "parametres" && window.GRIMOIRE_PARAMETRES) window.GRIMOIRE_PARAMETRES.rempli(pages[3], pages[4]);
    }
    // Une entrée du journal : sa double page se remplit, et le livre y tourne.
    function allerAuChapitre(nom) {
        remplirChapitre(nom);
        partieChoisie = null;
        if (!pageFlip) return;
        const ici = pageFlip.getCurrentPageIndex();
        if (ici >= 3) return;                    // déjà sur la double page du chapitre
        allerALaPage(3);
        setTimeout(() => {
            const champ = pages[4].querySelector("input") || pages[3].querySelector("input");
            if (champ && window.matchMedia && !window.matchMedia("(hover: none)").matches) champ.focus();
        }, 1000);
    }

    // ---------------------------------------------------------------------
    //  LES CHAPITRES
    // ---------------------------------------------------------------------
    function message(id, texte, ok) {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = texte || "";
        el.classList.toggle("ok", !!ok);
    }
    function occupe(id, oui, texte) {
        const b = document.getElementById(id);
        if (!b) return;
        b.disabled = !!oui;
        const span = b.querySelector("span");
        if (span) {
            if (oui) { b.dataset.texte = span.textContent; span.textContent = texte || "…"; }
            else if (b.dataset.texte) span.textContent = b.dataset.texte;
        }
    }
    const valeur = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ""; };
    const portes = () => window.PORTES_GRIMOIRE || {};

    function afficherParties(parties) {
        const zone = document.getElementById("grimoire-liste-parties");
        if (!zone) return;
        if (!parties || !parties.length) {
            zone.innerHTML = `<p class="texte-plume attente">Aucune expédition en cours.</p>`;
            return;
        }
        zone.innerHTML = parties.map(p => bouton("grimoire-partie-" + p.id, echapper(p.nom || "Sans nom"), "partie", "partie-" + p.id)
            .replace('data-action="partie"', `data-action="partie" data-id="${echapper(p.id)}"`)).join("");
    }
    window.grimoirePartiesMaj = function (parties) { if (chapitre === "charger") afficherParties(parties); };

    function choisirPartie(id) {
        const p = (window.LISTE_PARTIES_CACHE || []).find(x => x.id === id) || { id, nom: "" };
        partieChoisie = p;
        document.querySelectorAll("#grimoire-liste-parties .bouton-grimoire").forEach(b => b.classList.toggle("choisi", b.dataset.id === id));
        const page = document.getElementById("grimoire-sceau-partie");
        if (!page) return;
        page.innerHTML = `<h3>Sceau de sécurité</h3>
            <p class="texte-plume">Le grimoire de <b>${echapper(p.nom || "ce groupe")}</b> est scellé. Inscris le mot de passe du groupe :</p>
            <form id="grimoire-form-partie" class="form-grimoire" novalidate>
              <label class="champ-grimoire">Mot de passe
                <input type="password" id="grimoire-mdp-partie" autocomplete="off"></label>
              ${bouton("grimoire-valider-partie", "Déverrouiller", "valider-partie")}
              <p class="message-grimoire" id="grimoire-msg-partie"></p>
            </form>`;
        const champ = document.getElementById("grimoire-mdp-partie");
        if (champ && window.matchMedia && !window.matchMedia("(hover: none)").matches) champ.focus();
    }

    async function validerCle() {
        const porte = portes().verifierCle;
        if (!porte) return;
        occupe("grimoire-valider-cle", true, "Vérification…");
        message("grimoire-msg-cle", "");
        let ok = false;
        try { ok = await porte(valeur("grimoire-saisie-cle")); } catch (e) { console.error("Grimoire : clé", e); }
        occupe("grimoire-valider-cle", false);
        if (!ok) { message("grimoire-msg-cle", "Clé incorrecte."); return; }
        document.getElementById("grimoire-form-cle").hidden = true;
        document.getElementById("grimoire-form-groupe").hidden = false;
        const champ = document.getElementById("grimoire-nom-groupe");
        if (champ) champ.focus();
    }
    async function creerGroupe() {
        const nom = valeur("grimoire-nom-groupe"), mdp = valeur("grimoire-mdp-groupe");
        if (!nom || !mdp) { message("grimoire-msg-groupe", "Le grimoire exige un nom de groupe et un mot de passe."); return; }
        const porte = portes().creerPartie;
        if (!porte) return;
        occupe("grimoire-creer-groupe", true, "Fondation…");
        message("grimoire-msg-groupe", "");
        try {
            const id = await porte(nom, mdp);
            entrerDansLaPartie(id);
        } catch (e) {
            console.error("Grimoire : fondation du groupe", e);
            message("grimoire-msg-groupe", "Une erreur est survenue lors de la fondation du groupe.");
        } finally { occupe("grimoire-creer-groupe", false); }
    }
    async function validerPartie() {
        if (!partieChoisie) return;
        const porte = portes().verifierMdpPartie;
        if (!porte) return;
        occupe("grimoire-valider-partie", true, "Vérification…");
        message("grimoire-msg-partie", "");
        let verdict = { ok: false };
        try { verdict = await porte(partieChoisie.id, valeur("grimoire-mdp-partie")); } catch (e) { console.error("Grimoire : mot de passe", e); }
        occupe("grimoire-valider-partie", false);
        if (verdict && verdict.ok) { entrerDansLaPartie(partieChoisie.id); return; }
        message("grimoire-msg-partie", verdict && verdict.raison === "injoignable"
            ? "Le grimoire ne répond pas. Vérifie la connexion, puis réessaie." : "Mot de passe incorrect.");
    }
    async function changerMdp() {
        const porte = window.changerMotDePasseCompte;
        if (typeof porte !== "function") return;
        occupe("grimoire-changer-mdp", true, "…");
        const r = await porte(valeur("grimoire-mdp-actuel"), valeur("grimoire-mdp-nouveau"), valeur("grimoire-mdp-confirmer"));
        occupe("grimoire-changer-mdp", false);
        message("grimoire-msg-mdp", r && r.texte, r && r.ok);
        if (r && r.ok) ["grimoire-mdp-actuel", "grimoire-mdp-nouveau", "grimoire-mdp-confirmer"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
    }

    // Une partie fondée ou réveillée : le livre s'ouvre à l'index.
    // v300 : Nico, « le livre, une fois la partie chargée, laisse-le à la même
    // place que dans le menu principal ; il masque l'ancienne interface, ce
    // n'est pas grave, on va tout intégrer au livre. Masque la map globale et
    // laisse le fond beige ». Le livre entre dans l'écran de jeu (z 30), son
    // fond beige reste : la carte et l'ancien menu disparaissent dessous, les
    // anciennes fenêtres (fiches, paramètres, combat…) s'ouvrent par-dessus.
    function entrerDansLaPartie(id) {
        if (departEnCours) return;
        departEnCours = true;
        const entrer = portes().entrerDansPartie;
        try { if (typeof entrer === "function") entrer(id); } catch (e) { console.error("Grimoire : entrée en partie", e); }
        passerEnPartie(id);
        setTimeout(() => { departEnCours = false; }, 900);
    }
    function passerEnPartie(id) {
        const jeu = document.getElementById("ecran-jeu");
        enPartie = true;
        if (jeu && ecran.parentNode !== jeu) jeu.appendChild(ecran);
        ecran.style.display = "block";
        ecran.classList.add("visible", "en-partie");
        ecran.classList.remove("disparait");
        // v333 : Nico, « quand on charge une partie, ça téléporte direct à la page
        // du sommaire au lieu d'avoir l'animation de page tournée ». Ouvert sur le
        // chapitre « Charger » (pages 3-4), le sommaire attend : versLaCarte le
        // fera venir en tournant la page (tournerVersLeSommaire).
        const surLeChapitre = !!pageFlip && chapitre !== "index" && [3, 4].includes(pageFlip.getCurrentPageIndex());
        if (!surLeChapitre) remplirChapitre("index");
        majAccueil();
        majMarquePage();
        placerNavigation();
        poser();
        definirSuite(suite);                     // la double page de la carte entre dans le livre (v302)
        try { if (window.GRIMOIRE_CARTE) window.GRIMOIRE_CARTE.entrer(); } catch (e) { console.error("Grimoire : la carte", e); }
        try { if (window.GRIMOIRE_RECIT) window.GRIMOIRE_RECIT.entrer(id || window.ID_PARTIE_COURANTE); }
        catch (e) { console.error("Grimoire : le récit", e); }
        // (v396) Le papier du chat vocal, en bas à gauche du livre (vocal.js).
        try { if (window.GRIMOIRE_VOCAL) window.GRIMOIRE_VOCAL.entrer(id || window.ID_PARTIE_COURANTE); }
        catch (e) { console.error("Grimoire : le vocal", e); }
        if (!pageFlip) return;
        if (!ouvert) etatOuvert(true);
        // v304 : Nico, « après avoir chargé la partie, ouvre sur la page de la map globale ».
        // v308 : « le livre suit le groupe » — sur la carte de sa région, si elle est dans le livre.
        // Un livre encore en mouvement ignorerait le geste : on attend qu'il se pose (3 s au plus).
        let essais = 0, debut = Date.now();
        const versLaCarte = () => {
            if (!pageFlip || !enPartie) return;
            if (derniereNavigation > debut) return;          // (v308) le joueur est déjà allé ailleurs
            // v313 : Nico, « quand on ouvre le livre, fais-le ouvrir sur le sommaire ».
            // (v515) Plus de sommaire : la carte du monde (le chapitre « Charger » se vide une fois la page tournée).
            const voulue = PAGE_CARTE;
            const p = pageFlip.getCurrentPageIndex();
            const pret = pageFlip.getState() === "read" && !defileEnCours;
            const quitte = chapitre;   // (v701) un autre chapitre ouvert entre-temps (la roue des Paramètres) reste
            if (chapitre !== "index") setTimeout(() => { if (chapitre === quitte && enPartie && pageFlip && ![3, 4].includes(pageFlip.getCurrentPageIndex())) remplirChapitre("index"); }, 1600);
            if (p === voulue || p === voulue + 1) return;
            if (!pret && ++essais < 25) { setTimeout(versLaCarte, 120); return; }
            if (Math.abs(planche(voulue) - planche(p)) > 1 && pageFlip.getState() === "read") { allerALaPage(voulue, true); return; }
            try { pageFlip.flip(voulue, "top"); } catch (e) { try { pageFlip.turnToPage(voulue); } catch (e2) {} }
        };
        setTimeout(versLaCarte, 60);
        passerEnPartie.versLaCarte = () => { essais = 0; debut = Date.now(); setTimeout(versLaCarte, 60); };
    }
    // De retour au journal (« Retour au menu ») : le livre ressort de l'écran
    // de jeu, perd les pages du récit, et les marque-pages s'éteignent.
    function quitterLaPartie() {
        const etait = enPartie;
        enPartie = false;
        if (etait) { try { if (window.GRIMOIRE_RECIT) window.GRIMOIRE_RECIT.sortir(); } catch (e) { console.error("Grimoire : le récit", e); } }
        if (etait) { try { if (window.GRIMOIRE_VOCAL) window.GRIMOIRE_VOCAL.sortir(); } catch (e) { console.error("Grimoire : le vocal", e); } }
        if (suite.length || nbPages !== 6 + NB_VIERGES) definirSuite([]);
        if (origine && origine.parent && ecran.parentNode !== origine.parent) {
            const suivant = origine.suivant && origine.suivant.parentNode === origine.parent ? origine.suivant : null;
            origine.parent.insertBefore(ecran, suivant);
        }
        ecran.classList.remove("en-partie");
        majAccueil();
        majMarquePage();
        placerNavigation();
    }
    // Les marque-pages ne servent qu'en partie (Nico : « désactivé tant que pas
    // rentré dans une partie »). Le livre levé cache l'ancienne interface.
    function majMarquePage() {
        // (v546) les marque-pages en tissu sont devenus les onglets du bandeau (majMenuLivre).
        const jeu = document.getElementById("ecran-jeu");
        if (jeu) jeu.classList.toggle("livre-leve", enPartie);
        majBoutonCamp();
    }
    function majBoutonCamp() {
        majMenuLivre();   // (v546) l'onglet du camp, à la place du bouton doré
        // le nom de la partie, au-dessus des entrées de la première page, dès qu'il est connu
        const n = document.getElementById("grimoire-nom-partie");
        if (enPartie && n && !n.textContent && nomDeLaPartie()) majAccueil();
    }
    setInterval(majBoutonCamp, 1500);
    // LES PETITS BOUTONS (v299, v300) : le DEV rouge, le volume, la maison, la
    // porte. Nico : « dès que l'on voit le livre » ; v300 : « finalement, mets-
    // les en haut à droite ». Ils vivent dans le grimoire, en partie aussi.
    function placerNavigation() {
        const nav = document.getElementById("menu-navigation-bas");
        if (!nav || !ecran) return;
        nav.classList.add("nav-livre");
        if (nav.parentNode !== ecran) ecran.appendChild(nav);
        // (v701) Nico : « la petite roue grise en bas à gauche, à côté du bouton DEV dans le bandeau ». Hors d'une partie,
        // il n'y a pas de bandeau : elle reste en bas à gauche.
        const roue = document.getElementById("grimoire-btn-parametres");
        if (roue) (enPartie ? document.querySelector("#barre-dev .frise-livre") : ecran).append(roue);
        window.MENU_DEV.actualiser();
    }

    // LA SUITE DU LIVRE (v300) : les pages après l'index (un nombre pair),
    // posées avant la quatrième de couverture. StPageFlip relit ses pages ;
    // pendant qu'une page tourne, on attend qu'elle se pose.
    function definirSuite(elements) {
        suite = (elements || []).slice();
        if (!pageFlip) return;
        const liste = [pages[0], pages[1], pages[2], pages[3], pages[4], ...(enPartie ? [...pagesCarte, ...pagesRegions, ...pagesLieux, ...pagesGroupe, ...pagesMembres, ...pagesFiches, ...pagesLiens, ...pagesCombats, ...pagesMission, ...pagesPrive] : []), ...suite, ...vierges, dos];
        const generation = ++definirSuite.generation;      // seule la dernière demande s'applique
        suiteEnAttente = true;
        const appliquer = () => {
            if (generation !== definirSuite.generation) return;
            if (pageFlip.getState() !== "read" || defileEnCours) { setTimeout(appliquer, 80); return; }
            let ici = pageFlip.getCurrentPageIndex();
            // (v308) les pages ouvertes gardent leur place si des cartes régionales entrent ou sortent avant elles
            const ouverteAvant = listeActuelle[ici];
            liste.forEach(el => { if (el.parentNode !== livre) livre.appendChild(el); });
            nbPages = liste.length;
            listeActuelle = liste;
            suiteEnAttente = false;
            muet = true;
            try { pageFlip.updateFromHtml(liste); } catch (e) { console.error("Grimoire : les pages", e); }
            const retrouvee = ouverteAvant ? liste.indexOf(ouverteAvant) : -1;
            if (retrouvee > 0 && retrouvee !== ici) { ici = retrouvee; try { pageFlip.turnToPage(retrouvee); } catch (e) {} }
            muet = false;
            if (ici >= nbPages - 1) { try { pageFlip.turnToPage(Math.max(0, nbPages - 3)); } catch (e) {} }
            poser();
        };
        appliquer();
    }
    definirSuite.generation = 0;
    // Aller à une page, en la tournant (le livre s'ouvre s'il est fermé).
    // ALLER À UNE PAGE PAR UN LIEN (v304) : les pages défilent. Nico : « quand
    // on clique sur un des marque-pages, une animation de plein de pages qui
    // défilent très vite, comme si la page était loin dans le livre ; pareil
    // dès qu'on clique sur un lien dans le livre ».
    // v306 : de vraies pages de StPageFlip (souples, qui se courbent), couvertes
    // d'écriture : entre la double page ouverte et celle qu'on cherche, le livre
    // reçoit quelques feuillets manuscrits et les tourne très vite ; arrivé, il
    // retrouve ses vraies pages (les mêmes sont à l'écran : rien ne saute).
    let defileEnCours = false;
    // (v308) Demandée pendant qu'une page tourne (ou que les pages défilent), la
    // page voulue attend que le livre se pose : la dernière demande l'emporte.
    let pageEnAttente = null, derniereNavigation = 0;
    // (v548) Une page voulue donnée par une fonction se compte sur les pages à venir (premiereDeLaSuite…) : elle attend
    // aussi que les pages demandées (definirSuite) soient dans le livre, sinon elle tomberait quelques pages à côté.
    const attendLesPages = (n) => typeof n === "function" && suiteEnAttente;
    function allerALaPage(n, interne) {
        if (!pageFlip) return;
        if (!interne) derniereNavigation = Date.now();
        if (defileEnCours || attendLesPages(n) || (pageFlip.getState() !== "read" && pageFlip.getCurrentPageIndex() > 0)) {
            const premiere = pageEnAttente === null;
            pageEnAttente = { n, depuis: (pageEnAttente && pageEnAttente.depuis) || Date.now() };
            if (premiere) {
                const reessayer = () => {
                    if (!pageEnAttente) return;
                    if ((defileEnCours || attendLesPages(pageEnAttente.n) || pageFlip.getState() !== "read") && Date.now() - pageEnAttente.depuis < 3000) { setTimeout(reessayer, 60); return; }
                    const voulue = pageEnAttente.n;
                    pageEnAttente = null;
                    allerALaPage(voulue, true);
                };
                setTimeout(reessayer, 60);
            }
            return;
        }
        if (!ouvert) ouvrirLivre();
        // (v548) Nico : « quand on clique de Carte à Récit, le bouton sélectionné sursaute vers Tâches ». Demandée pendant que le
        // livre bouge, la page voulue peut être une fonction : elle se calcule à l'arrivée, quand les pages entrées avant elle
        // entre-temps (combats, groupe…) comptent — un numéro gardé en attente tombait quelques pages trop tôt.
        if (typeof n === "function") n = n();
        const ici = pageFlip.getCurrentPageIndex();
        const cible = Math.max(1, Math.min(n, nbPages - 2));
        if (ici === cible || (cible % 2 === 0 ? ici === cible - 1 : ici === cible + 1)) return;
        // La double page voisine (ou la couverture) se tourne normalement ; le
        // défilement rapide, c'est pour une page « loin dans le livre ».
        if (Math.abs(planche(cible) - planche(ici)) <= 1 || ici === 0 || pageFlip.getState() !== "read") {
            try { pageFlip.flip(cible, "top"); } catch (e) { try { pageFlip.turnToPage(cible); } catch (e2) {} }
            return;
        }
        defiler(ici, cible);
    }
    const planche = (p) => Math.floor((p + 1) / 2);         // 0 la couverture, 1 les pages 1-2, 2 les pages 3-4…
    // v310 : Nico, « fais défiler un tout petit peu plus vite » — 0,12 s la page (0,15 s avant).
    // (v434) « fais tourner les pages plus rapidement » : 0,07 s la page, presque sans pause entre deux.
    const DEFILE = { tourne: 70, pause: 8, min: 2, max: NB_FEUILLETS / 2 };
    function defiler(ici, cible) {
        const vrai = listeActuelle.slice();
        const sI = planche(ici), sC = planche(cible), enAvant = sC > sI;
        const k = Math.max(DEFILE.min, Math.min(DEFILE.max, Math.abs(sC - sI) - 1));
        // Des feuillets pris au hasard (un nombre pair : k doubles pages).
        const pile = feuillets.slice().sort(() => Math.random() - 0.5).slice(0, 2 * k)
            .map((el, j) => { el.classList.toggle("gauche", j % 2 === 0); el.classList.toggle("droite", j % 2 === 1); return el; });
        let temp, depart;
        if (enAvant) {
            temp = [...vrai.slice(0, 2 * sI + 1), ...pile, vrai[2 * sC - 1], vrai[2 * sC], ...vrai.slice(2 * sC + 1)];
            depart = 2 * sI - 1;
        } else {
            temp = [...vrai.slice(0, 2 * sC + 1), ...pile, vrai[2 * sI - 1], vrai[2 * sI], ...vrai.slice(2 * sI + 1)];
            depart = 2 * sC + 1 + 2 * k;
        }
        defileEnCours = true;
        bruitPage("pages-defilent");
        muet = true;
        const reglages = pageFlip.getSettings(), duree = reglages.flippingTime;
        pile.forEach(el => { if (el.parentNode !== livre) livre.appendChild(el); });
        try {
            pageFlip.updateFromHtml(temp);
            if (pageFlip.getCurrentPageIndex() !== depart) pageFlip.turnToPage(depart);
        } catch (e) { finir(false); return; }
        reglages.flippingTime = DEFILE.tourne;
        let restant = k + 1;
        const pas = () => {
            if (!pageFlip) return;
            if (pageFlip.getState() !== "read") { setTimeout(pas, 16); return; }
            if (restant === 0) { finir(true); return; }
            restant--;
            try { enAvant ? pageFlip.flipNext("bottom") : pageFlip.flipPrev("bottom"); } catch (e) { finir(true); return; }
            setTimeout(pas, DEFILE.pause);
        };
        setTimeout(pas, 20);
        function finir(arrive) {
            reglages.flippingTime = duree;
            try {
                pageFlip.updateFromHtml(vrai);
                const bonne = 2 * sC - 1;
                if (!arrive || pageFlip.getCurrentPageIndex() !== bonne) pageFlip.turnToPage(Math.max(1, bonne));
            } catch (e) {}
            pile.forEach(el => el.remove());
            muet = false;
            defileEnCours = false;
            surTourne(pageFlip.getCurrentPageIndex());   // la page d'arrivée compte, elle
            pageTourneeOnglet();                         // (v548) les feuillets passés, l'onglet de la page d'arrivée
        }
    }
    // UN FEUILLET MANUSCRIT : des lignes d'écriture au hasard, un peu de
    // ratures, parfois un croquis ; on ne les lit pas, elles passent trop vite.
    const MOTS = ("nous marchons longtemps sous le ciel bas et la route se perd entre les collines le vent porte une odeur de pluie " +
        "Thorin grogne que la bière d'ici ne vaut rien Lyra rit doucement les feux du camp éclairent nos visages fatigués " +
        "au matin la brume couvre la vallée un corbeau nous suit depuis trois jours personne n'en parle mais tous le regardent " +
        "la cité de marbre se dresse enfin devant nous ses portes de bronze sont fermées un garde nous dévisage longuement " +
        "le marchand jure par tous les dieux que son vin vient d'Arcaï je n'en crois pas un mot la nuit tombe vite").split(" ");
    function pageManuscrite(i) {
        const el = document.createElement("div");
        el.className = "page-grimoire page-papier page-manuscrite";
        el.id = "grimoire-feuillet-" + i;
        const alea = (n) => Math.floor(Math.random() * n);
        const phrase = (n) => { const m = []; for (let j = 0; j < n; j++) m.push(MOTS[alea(MOTS.length)]); const s = m.join(" "); return s.charAt(0).toUpperCase() + s.slice(1) + "."; };
        const paras = [];
        const nb = 3 + alea(3);
        for (let p = 0; p < nb; p++) {
            const txt = Array.from({ length: 2 + alea(3) }, () => phrase(6 + alea(10))).join(" ");
            paras.push(`<p style="--penche:${(Math.random() * 1.2 - 0.6).toFixed(2)}deg">${txt}</p>`);
        }
        if (i % 4 === 2) paras.splice(1 + alea(2), 0, `<svg class="croquis" viewBox="0 0 120 70" aria-hidden="true"><path d="M6 60 Q30 ${10 + alea(20)} 54 48 T112 ${20 + alea(30)}"/><path d="M20 62 l10 -14 l10 14 M70 58 l8 -12 l8 12"/><circle cx="${80 + alea(25)}" cy="${12 + alea(10)}" r="6"/></svg>`);
        el.innerHTML = `<div class="ecriture-feuillet">${paras.join("")}</div>`;
        return el;
    }
    // (v515) Le marque-page au globe : la carte du monde (il n'y a plus de sommaire).
    function allerIndex() {
        if (!enPartie || !pageFlip) return;
        allerALaPage(PAGE_CARTE);
    }
    function allerALaCarte() { if (enPartie) allerALaPage(PAGE_CARTE); }
    // LA MAISON hors partie (v299) : Nico, « le bouton pour revenir au menu
    // principal fera revenir à la page principale du livre ». Le livre tourne
    // jusqu'au journal (ou s'ouvre dessus). En partie, c'est app.js qui
    // demande d'abord s'il faut quitter la partie.
    window.grimoireAllerAuJournal = function () {
        if (!initialise || enPartie || ecran.style.display === "none" || !pageFlip) return false;
        if (!ouvert) { ouvrirLivre(); return true; }
        const ici = pageFlip.getCurrentPageIndex();
        if (ici > 2) { try { pageFlip.flip(1, "top"); } catch (e) { try { pageFlip.turnToPage(1); } catch (e2) {} } }
        return true;
    };

    // QUITTER (v395 : un papier ; v515) : Nico, « quand on clique sur Quitter, un grand texte blanc en gras au milieu
    // du livre : Quitter la partie ou Quitter le jeu ; un clic ailleurs le fait disparaître en fondu ». Le texte
    // touché quitte (quitter-oui).
    function papierQuitter(sortir) {
        const el = document.getElementById("grimoire-papier-quitter");
        papierQuitter.sorti = !!sortir;
        if (!el) return;
        // (v532) Nico : « je veux que les deux choix soient tous les deux mis et proposés ».
        el.classList.toggle("sorti", !!sortir);
        el.setAttribute("aria-hidden", sortir ? "false" : "true");
        el.querySelectorAll(".choix-quitter").forEach(b => { b.tabIndex = sortir ? 0 : -1; });
    }
    papierQuitter.sorti = false;
    document.addEventListener("pointerdown", (ev) => {
        if (!papierQuitter.sorti || !ev.target || !ev.target.closest) return;
        if (ev.target.closest('#grimoire-papier-quitter, [data-action="quitter"]')) return;
        papierQuitter(false);
    }, true);
    function agir(cible) {
        if (!cible || cible.disabled) return;
        const action = cible.dataset.action;
        if (cible.classList.contains("onglet-livre") && action !== "quitter") choisirOnglet(cible.dataset.onglet);   // (v548) l'onglet touché reste allumé
        // (v313) Les pages des Aventuriers ont leurs propres gestes (grimoire_fiches.js).
        if (action === "fiches") { if (window.GRIMOIRE_FICHES) window.GRIMOIRE_FICHES.agir(cible); return; }
        if (action === "creation") { if (window.GRIMOIRE_CREATION) window.GRIMOIRE_CREATION.agir(cible); return; }
        if (action === "combats") { if (window.GRIMOIRE_COMBATS) window.GRIMOIRE_COMBATS.agir(cible); return; }
        if (action === "liens") { if (window.GRIMOIRE_LIENS) window.GRIMOIRE_LIENS.agir(cible); return; }
        if (action === "groupe") { if (window.GRIMOIRE_GROUPE) window.GRIMOIRE_GROUPE.agir(cible); return; }
        // (v671) L'onglet Expédition : sa double page.
        if (action === "marque-expedition") { window.GRIMOIRE_GROUPE?.ouvrir(); return; }
        // (v511) Le marque-page violet ; (v515) Nico : « plus de bulles : la double page Les membres du clan ».
        if (action === "marque-heros") { if (window.GRIMOIRE_MEMBRES) window.GRIMOIRE_MEMBRES.ouvrir(); return; }
        if (action === "membres") { if (window.GRIMOIRE_MEMBRES) window.GRIMOIRE_MEMBRES.agir(cible); return; }
        // (v563) L'onglet Lieux : la double page des lieux découverts (le registre, même depuis la fiche d'un lieu).
        if (action === "marque-lieux") { if (window.GRIMOIRE_LIEUX) window.GRIMOIRE_LIEUX.ouvrir(); return; }
        if (action === "lieux") { if (window.GRIMOIRE_LIEUX) window.GRIMOIRE_LIEUX.agir(cible); return; }
        // (v546) Le glossaire n'est rattaché à rien pour l'instant ; le haut-parleur ouvre (ou range) le bandeau du son et du vocal.
        if (action === "glossaire") return;
        if (action === "son-livre") { if (window.SON_POSTIT) window.SON_POSTIT.basculer(); return; }
        // (v312) Le menu principal : les Paramètres ; quitter la partie (en partie) ou le jeu.
        // (v395) Nico : « tout le reste des paramètres, mets-le dans des pages du livre » :
        // un chapitre du livre (grimoire_parametres.js), ses gestes `param-…`.
        if (action === "parametres") {
            son();
            papierQuitter(false);
            if (window.GRIMOIRE_PARAMETRES) { window.GRIMOIRE_PARAMETRES.ouvrir(); return; }
            const conteneur = document.getElementById("conteneur-parametres");
            if (conteneur && conteneur.parentNode !== document.body) document.body.appendChild(conteneur);
            if (typeof window.ouvrirParametres === "function") window.ouvrirParametres();
            return;
        }
        if (action && action.indexOf("param-") === 0) { if (window.GRIMOIRE_PARAMETRES) window.GRIMOIRE_PARAMETRES.agir(cible); return; }
        // (v395) Nico : « le bouton quitter la partie, enlève la popup et fais un papier qui
        // sort à droite du livre demandant si on veut quitter ». Oui : on quitte la partie
        // (en partie) ou le jeu ; Non (ou un autre geste) : le papier rentre.
        // (v670) Nico : « si on fait Quitter sur le sommaire, ça quitte le jeu, plus de choix possible ici » : le choix
        // ne se propose qu'en partie.
        if (action === "quitter" && enPartie) { son(); papierQuitter(!papierQuitter.sorti); return; }
        if (action === "quitter" || action === "quitter-partie" || action === "quitter-jeu" || action === "quitter-oui") {
            son();
            papierQuitter(false);
            const versLeMenu = action === "quitter-partie" || (action === "quitter-oui" && enPartie);
            if (versLeMenu) { if (enPartie && typeof window.confirmerRetourMenu === "function") window.confirmerRetourMenu(); }
            else if (typeof window.confirmerQuitterJeu === "function") window.confirmerQuitterJeu();
            return;
        }
        papierQuitter(false);
        if (action === "marque-page" || action === "marque-recit") {
            if (!enPartie) return;               // éteints hors partie : rien, pas même le clic
            // (v304 : « enlève le son quand on clique sur un marque-page ou un bouton de l'index » —
            // les pages qui défilent font leur propre bruit)
            if (action === "marque-page") allerIndex();
            else if (window.GRIMOIRE_RECIT) (window.GRIMOIRE_RECIT.marqueDuRecit || window.GRIMOIRE_RECIT.allerAuRecit)();   // (v307) deux fois : le sommaire
            return;
        }
        son();
        // En partie, fonder ou réveiller un autre groupe, c'est d'abord quitter celle-ci.
        // (v395) Nico : « quand j'appuie sur Charger, il m'ouvre une popup pour me demander
        // si je veux retourner au menu principal : enlève ça, que ça charge juste la liste
        // des parties ; même chose pour Nouvelle partie, ça quitte tout seul la partie ».
        if (enPartie && (action === "nouvelle" || action === "charger")) {
            if (typeof window.confirmerRetourMenu === "function") window.confirmerRetourMenu();
            allerAuChapitre(action);
        }
        else if (action === "nouvelle" || action === "charger" || action === "compte") allerAuChapitre(action);
        else if (action === "revenir") allerALaPage(1);
        else if (action === "valider-cle") validerCle();
        else if (action === "creer-groupe") creerGroupe();
        else if (action === "partie") choisirPartie(cible.dataset.id);
        else if (action === "valider-partie") validerPartie();
        else if (action === "changer-mdp") changerMdp();
        else if (action === "deconnecter" && typeof window.seDeconnecter === "function") window.seDeconnecter();
        else if (action === "demandes" && typeof window.ouvrirDemandesInscription === "function") window.ouvrirDemandesInscription();
    }
    function surEnvoi(form) {
        if (!form) return;
        if (form.id === "grimoire-form-cle") validerCle();
        else if (form.id === "grimoire-form-groupe") creerGroupe();
        else if (form.id === "grimoire-form-partie") validerPartie();
        else if (form.id === "grimoire-form-mdp") changerMdp();
        else if (form.id === "grimoire-form-param" && window.GRIMOIRE_PARAMETRES) window.GRIMOIRE_PARAMETRES.deverrouiller();
    }

    // ---------------------------------------------------------------------
    //  L'ENTRÉE EN SCÈNE
    // ---------------------------------------------------------------------
    // `options.ouvert` : le livre s'ouvre directement sur le journal (retour au
    // menu depuis une partie).
    window.afficherGrimoire = function (options) {
        if (!construire()) return false;
        const surLeJournal = !!(options && options.ouvert);
        quitterLaPartie();
        ecran.style.display = "block";
        void ecran.offsetWidth;
        ecran.classList.add("visible");
        poser();
        if (!pageFlip) {
            etatOuvert(surLeJournal);
            demarrerPageFlip(surLeJournal ? 1 : 0);
        } else if (surLeJournal) {
            remplirChapitre("");
            etatOuvert(true);
            try { pageFlip.turnToPage(1); } catch (e) {}
        }
        return true;
    };
    // Les images se chargent dès la page prête : le grimoire est l'écran
    // qui suit la connexion, il doit apparaître d'un coup.
    let textures;
    function preparerTextures() {
        if (textures) return textures;
        const sources = [...new Set([...Object.values(IMAGES), window.GRIMOIRE_MEMBRES?.gravures,
            window.GRIMOIRE_RECIT?.imageRuban].filter(Boolean))];
        textures = Promise.all(sources.map(async src => {
            const img = new Image();
            if ([IMAGES.pageGauche, IMAGES.pageDroite, IMAGES.recitGauche, IMAGES.recitDroite].includes(src)) {
                img.onerror = () => document.getElementById("ecran-grimoire")?.classList.add("papier-local");
            }
            img.decoding = "async";
            img.src = src;
            await img.decode?.().catch(() => {});
            return img;
        }));
        return textures;
    }
    window.addEventListener("load", preparerTextures);
    window.ouvrirGrimoire = ouvrirLivre;
    window.allerChapitreGrimoire = allerAuChapitre;
    window.grimoireEtat = () => ({ ouvert, chapitre, page: pageFlip ? pageFlip.getCurrentPageIndex() : -1,
                                   visible: !!ecran && ecran.style.display !== "none",
                                   enPartie, nbPages });
    window.grimoireAllerIndex = allerIndex;
    // Pour le récit (grimoire_recit.js) : la scène, les pages, la suite.
    window.GRIMOIRE = {
        preparerTextures,
        ecran: () => ecran, scene: () => scene, livre: () => livre, pageFlip: () => pageFlip,
        majMenuLivre, enPartie: () => enPartie, ouvert: () => ouvert, nbPages: () => nbPages, defileEnCours: () => defileEnCours,
        premiereDeLaSuite, PAGE_CARTE, section, pagesOuvertes,
        // (v308) les cartes régionales : leurs pages, la prise du doigt à rendre (un pincement sur la carte)
        definirRegions: (els) => { pagesRegions = (els || []).slice(); if (enPartie) definirSuite(suite); },
        // (v313) les pages des Aventuriers, et la place d'une page dans le livre
        definirFiches: (els) => { pagesFiches = (els || []).slice(); if (enPartie) definirSuite(suite); },
        pagesFiches: () => pagesFiches.slice(), indexDe: (el) => listeActuelle.indexOf(el),
        // (v388) la double page des combats
        definirCombats: (els) => { pagesCombats = (els || []).slice(); if (enPartie) definirSuite(suite); },
        pagesCombats: () => pagesCombats.slice(),
        // (v414) la double page des fils invisibles
        definirLiens: (els) => { pagesLiens = (els || []).slice(); if (enPartie) definirSuite(suite); },
        pagesLiens: () => pagesLiens.slice(),
        // (v418) la double page du Groupe
        definirGroupe: (els) => { pagesGroupe = (els || []).slice(); if (enPartie) definirSuite(suite); },
        pagesGroupe: () => pagesGroupe.slice(),
        definirMission: (els) => { pagesMission = (els || []).slice(); if (enPartie) definirSuite(suite); },
        pagesMission: () => pagesMission.slice(),
        definirPrive: (els) => { pagesPrive = (els || []).slice(); if (enPartie) definirSuite(suite); },
        pagesPrive: () => pagesPrive.slice(),
        definirMembres: (els) => { pagesMembres = (els || []).slice(); if (enPartie) definirSuite(suite); },
        pagesMembres: () => pagesMembres.slice(),
        // (v563) la double page des lieux découverts
        definirLieux: (els) => { pagesLieux = (els || []).slice(); if (enPartie) definirSuite(suite); },
        pagesLieux: () => pagesLieux.slice(),
        // (v395) les Paramètres du livre (grimoire_parametres.js) : le chapitre des pages 3-4
        chapitre: () => chapitre, remplirChapitre, pageChapitre: (i) => pages[i],
        ouvrirChapitre: (nom) => { remplirChapitre(nom); partieChoisie = null; if (pageFlip) allerALaPage(3); },
        page: () => (pageFlip ? pageFlip.getCurrentPageIndex() : -1), etat: () => (pageFlip ? pageFlip.getState() : ""),
        papierQuitter: (oui) => papierQuitter(oui),
        dessins: { cadreMain, hasard },
        pagesRegions: () => pagesRegions.slice(), annulerPrise: () => { if (brancherPrise.annuler) brancherPrise.annuler(); },
        // (v313) Le livre s'ouvre sur le sommaire, une seule fois : les cartes régionales
        // qui arrivent ensuite ne le ramènent plus nulle part.
        ouvrirSurLeGroupe: () => {},
        get carteMonde() { return carteMonde; }, pagesCarte: () => pagesCarte.slice(), allerALaCarte, definirSuite, allerALaPage, unite: () => (scene ? parseFloat(scene.style.getPropertyValue("--u")) || 0 : 0)
    };
})();
