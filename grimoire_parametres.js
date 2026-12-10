// =========================================================================
//  IVALIS — LES PARAMÈTRES DANS LE LIVRE (v395)
// =========================================================================
//  Nico : « tout le reste des paramètres, mets-le dans des pages du livre, avec
//  le design actuel des boutons et des encarts ; regroupe les options en
//  catégories. Et pareil pour les sous-menus : une page dédiée à chacun, que
//  l'on ne puisse atteindre qu'avec le mot de passe, pas en tournant les pages
//  du livre. »
//
//    · Le chapitre « Paramètres » prend la double page des chapitres (3-4,
//      grimoire.js). Fermé : le mot de passe. Ouvert : les catégories, en
//      encarts (le Maître du Jeu ; le monde et ses règles ; l'atelier).
//    · Chaque sous-menu (les fenêtres d'index.html : Instructions IA, Clés API,
//      Réglages du narrateur, Dépenses, Effets, Races, Monstres, Apparitions,
//      Butin) vient sur sa page dédiée, à la place des catégories : la fenêtre
//      est déplacée dans le livre (ses boutons et leurs fonctions restent les
//      mêmes) ; les grands tableaux prennent toute la double page. Leurs
//      « Retour » (naviguerFenetre, app.js) ramènent aux catégories.
//    · Ces pages ne sont jamais dans le fil du livre : quitter la double page
//      (tourner, un marque-page) referme tout et remet le cadenas.
// =========================================================================
(function () {
    const G = () => window.GRIMOIRE;
    const D = () => (window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.dessins) || {};
    const lavis = (...a) => (D().lavis ? D().lavis(...a) : "");
    const cadre = (g, amp) => (D().cadre ? D().cadre(g, amp) : (G() && G().dessins ? G().dessins.cadreMain(g, amp) : ""));
    const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };
    const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const modeDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
    const pilote = () => { try { return localStorage.getItem("ivalis_PILOTE_COMBAT") === "on"; } catch (e) { return false; } };
    const FLEURON = `<svg class="fleuron fleuron-parametres" viewBox="0 0 200 24" aria-hidden="true"><path d="M 8 12 C 40 4 70 4 92 12 M 108 12 C 130 4 160 4 192 12 M 92 12 C 96 6 104 6 108 12 C 104 18 96 18 92 12 Z"/><circle cx="100" cy="12" r="2.2"/></svg>`;
    // Un cadenas, à la plume.
    const CADENAS = `<svg class="cadenas-parametres" viewBox="0 0 40 48" aria-hidden="true"><path d="M11 21 L11 14 C11 6 29 6 29 14 L29 21"/><path class="plein" d="M6 21.5 Q20 20 34 21 L33.5 44 Q20 45.5 6.5 44 Z"/><path d="M20 30 L20 37 M17.5 31 a2.6 2.6 0 1 1 5 0"/></svg>`;

    // LES CATÉGORIES. `ouvre` : la fonction d'app.js (ou le saut de fenêtre) qu'un clic lance.
    const CATEGORIES = [
        { id: "mj", titre: "Le Maître du Jeu", teinte: "bleu", cote: "gauche",
          texte: "Ce que l'IA sait, comment elle raconte, ce qu'elle coûte.",
          entrees: [
              ["instructions", "Instructions de l'IA", () => window.ouvrirListeInstructions && window.ouvrirListeInstructions("etape-menu-parametres")],
              ["narrateur", "Réglages du narrateur", () => window.naviguerFenetre && window.naviguerFenetre("etape-menu-outils", "etape-ia-parametre")],
              ["depenses", "Dépenses du MJ", () => window.ouvrirDepensesMJ && window.ouvrirDepensesMJ()],
              ["cles", "Clés API", () => window.ouvrirClesApi && window.ouvrirClesApi("etape-menu-parametres")],
              // (v416) Nico : « vire les fils invisibles du sommaire et mets-les dans les paramètres » :
              // l'outil de Nico et Ben pour lire et corriger les relations des PNJ (grimoire_liens.js).
              ["liens", "Les fils invisibles", () => ouvrirLesLiens()],
              // (v421) Nico : « mets un truc dans paramètres » : les types de rencontre des derniers chapitres.
              ["rencontres", "Rencontres récentes", () => ouvrirRencontres()]
          ] },
        { id: "monde", titre: "Le monde et ses règles", teinte: "vert", cote: "droite",
          texte: "Les effets, les peuples, les créatures et ce qu'elles laissent.",
          entrees: [
              ["effets", "Effets de combat", () => window.ouvrirGestionEffets && window.ouvrirGestionEffets()],
              // (v541) Nico : « dans les paramètres, un bouton pour accéder au grimoire » : les
              // techniques toutes faites, pour les joueurs et les créatures (grimoire_techniques.js).
              ["grimoire", "Grimoire des techniques", () => window.GRIMOIRE_TECHNIQUES && window.GRIMOIRE_TECHNIQUES.ouvrir({ mode: "atelier" })],
              ["races", "Races de l'univers", () => window.ouvrirGestionRaces && window.ouvrirGestionRaces()],
              ["monstres", "Monstres", () => window.ouvrirGestionMonstres && window.ouvrirGestionMonstres()],
              ["apparitions", "Apparitions", () => window.ouvrirTableRencontres && window.ouvrirTableRencontres()],
              ["butin", "Butin", () => window.ouvrirTableButin && window.ouvrirTableButin()]
          ] },
        { id: "atelier", titre: "L'atelier", teinte: "beige", cote: "droite",
          texte: "Les outils de ceux qui construisent Ivalis.",
          entrees: [
              // (v477) « Les clans » (la réinitialisation d'un clan) a disparu avec les clans (CLAN_NOMADE.md).
              ["studio", "Studio d'animation", () => window.ouvrirStudioAnimation && window.ouvrirStudioAnimation()],
              // (v540) Nico : « fais-moi cet export directement dans mon jeu, dans paramètres,
              // que je n'aie rien à installer » (export_firestore.js).
              ["export", "Exporter la base (anonymisée)", () => montrer("export")],
              // (v564) Nico : « Lance la refonte des collections du monde, lance le chantier » (monde_service.js).
              ["migration", "Simuler la migration du monde", () => montrer("migration")],
              // (v565) Nico : « un bouton qui reset les lieux et PNJ dans la partie en cours ; on garde Thémès et les PNJ de
              // mon camp, le reste peut être reboot » (remise_monde.js). En DEV seulement, dans une partie.
              ["remise", "Remettre le monde à zéro", () => montrer("remise"), { dev: true }]
          ] }
    ];
    // LES PAGES DÉDIÉES : chaque fenêtre de sous-menu (index.html), son titre, sa
    // catégorie ; `large` : un grand tableau, posé sur toute la double page.
    const SOUS_PAGES = {
        "etape-liste-instructions": { titre: "Instructions de l'IA", cat: "mj", texte: "Les règles et la mémoire que le Maître du Jeu garde toujours en tête. Double-clique une instruction pour la modifier ; « + » en écrit une nouvelle." },
        "etape-editeur-instruction": { titre: "Une instruction", cat: "mj", texte: "Son titre et ce que l'IA doit en retenir." },
        "etape-confirmation-suppression": { titre: "Détruire une instruction", cat: "mj", texte: "Une instruction détruite ne revient pas." },
        "etape-ia-parametre": { titre: "Réglages du narrateur", cat: "mj", texte: "Le modèle du Maître du Jeu, sa réflexion avant de répondre, la longueur de ses réponses et sa créativité." },
        "etape-depenses-mj": { titre: "Dépenses du MJ", cat: "mj", large: true },
        "etape-cles-api": { titre: "Clés API", cat: "mj", texte: "Gardées dans ce navigateur seulement : chaque poste a les siennes." },
        "etape-gestion-effets": { titre: "Effets de combat", cat: "monde", large: true },
        "etape-gestion-races": { titre: "Races de l'univers", cat: "monde", large: true },
        "etape-gestion-monstres": { titre: "Monstres", cat: "monde", large: true },
        "etape-rencontres-monstres": { titre: "Apparitions", cat: "monde", large: true },
        "etape-table-butin": { titre: "Butin", cat: "monde", large: true }
    };
    // Les fenêtres qui étaient des menus : y revenir, c'est revenir aux catégories.
    const MENUS = new Set(["etape-menu-parametres", "etape-menu-outils", "etape-mdp-parametres"]);

    // vue : "verrou" (le mot de passe), "menu" (les catégories) ou l'id d'une fenêtre.
    let vue = "verrou";
    let deplace = null;                 // { el, parent, suivant } : la fenêtre posée dans le livre
    let calqueLarge = null;             // la double page des grands tableaux (dans la scène)
    let attente = false;
    let retourDesLiens = false;         // (v416) les fils invisibles ouverts d'ici : « ← Revenir aux paramètres »

    const actif = () => !!G() && G().chapitre() === "parametres";

    // ---------------------------------------------------------------------
    //  LES PAGES
    // ---------------------------------------------------------------------
    function htmlVerrou() {
        return [
            `<div class="contenu-page page-parametres-g">
               <div class="titre-page-fiche titre-parametres">Paramètres</div>
               ${FLEURON}
               <p class="texte-parametres">Les rouages d'Ivalis : le Maître du Jeu, les règles du monde, l'atelier.</p>
               <p class="texte-parametres discret">Le son se règle sur la première page du livre.</p>
               <button type="button" class="lien-fiche revenir-parametres" data-action="revenir">← Revenir au journal</button>
             </div>`,
            `<div class="contenu-page page-parametres-d page-verrou-parametres">
               ${CADENAS}
               <div class="titre-encart-parametres">Accès réservé</div>
               <p class="texte-parametres">Le savoir d'Ivalis est protégé.</p>
               <form id="grimoire-form-param" class="form-grimoire form-parametres" novalidate>
                 <label class="champ-grimoire">Mot de passe
                   <input type="password" id="grimoire-mdp-param" autocomplete="off"></label>
                 ${bouton("grimoire-param-deverrouiller", "Déverrouiller", "param-deverrouiller")}
                 <p class="message-grimoire" id="grimoire-msg-param"></p>
               </form>
             </div>`
        ];
    }
    function bouton(id, texte, action) {
        const cadreMain = G() && G().dessins ? G().dessins.cadreMain(id) : "";
        return `<button type="button" class="bouton-grimoire" id="${id}" data-action="${action}">${cadreMain}<span>${texte}</span></button>`;
    }
    function encart(cat) {
        const entrees = cat.entrees.filter(e => !(e[3] && e[3].dev) || modeDev()).map(([id, texte]) =>
            `<button type="button" class="entree-parametre" id="grimoire-param-${id}" data-action="param-ouvrir" data-cle="${id}">${cadre("param-" + id, 1.1)}<span>${texte}</span></button>`).join("");
        const dev = cat.id === "atelier"
            ? `<button type="button" class="case-parametre${modeDev() ? " coche" : ""}" id="grimoire-param-dev" data-action="param-dev" aria-pressed="${modeDev()}">
                 <svg class="case-belligerant" viewBox="0 0 24 24" aria-hidden="true"><path class="boite" d="M 4 5 Q 12 3.6 20 4.6 L 19.4 19.6 Q 12 20.6 4.6 19.4 Z"/>${modeDev() ? `<path class="coche" d="M 7 12.5 L 10.6 16 L 18 7"/>` : ""}</svg>
                 <span>Mode développeur (DEV)</span></button>`
              // (v423) Le pilote des combats de test : ce poste commande tous les héros joueurs.
              + (modeDev() ? `<button type="button" class="case-parametre${pilote() ? " coche" : ""}" id="grimoire-param-pilote" data-action="param-pilote" aria-pressed="${pilote()}">
                 <svg class="case-belligerant" viewBox="0 0 24 24" aria-hidden="true"><path class="boite" d="M 4 5 Q 12 3.6 20 4.6 L 19.4 19.6 Q 12 20.6 4.6 19.4 Z"/>${pilote() ? `<path class="coche" d="M 7 12.5 L 10.6 16 L 18 7"/>` : ""}</svg>
                 <span>Piloter tous les héros en combat</span></button>` : "") : "";
        return `<section class="encart-fiche encart-parametres" data-cat="${cat.id}">
            ${lavis(cat.teinte, "param-cat-" + cat.id)}${cadre("param-cat-" + cat.id, 1.3)}
            <div class="titre-encart-parametres">${cat.titre}</div>
            <p class="texte-parametres">${cat.texte}</p>
            <div class="entrees-parametres">${entrees}${dev}</div>
          </section>`;
    }
    function htmlMenu() {
        return [
            `<div class="contenu-page page-parametres-g">
               <div class="titre-page-fiche titre-parametres">Paramètres</div>
               ${FLEURON}
               ${CATEGORIES.filter(c => c.cote === "gauche").map(encart).join("")}
               <button type="button" class="lien-fiche revenir-parametres" data-action="param-verrouiller">Refermer les paramètres</button>
             </div>`,
            `<div class="contenu-page page-parametres-d defile-fiche">
               ${CATEGORIES.filter(c => c.cote === "droite").map(encart).join("")}
             </div>`
        ];
    }
    function htmlSousPage(id) {
        const sp = SOUS_PAGES[id], cat = CATEGORIES.find(c => c.id === sp.cat);
        const retour = `<button type="button" class="lien-fiche revenir-parametres" data-action="param-menu">← Retour aux paramètres</button>`;
        if (sp.large) return [
            `<div class="contenu-page page-parametres-g page-sous-large"></div>`,
            `<div class="contenu-page page-parametres-d page-sous-large"></div>`
        ];
        return [
            `<div class="contenu-page page-parametres-g">
               <div class="sur-titre-parametres">${cat ? cat.titre : "Paramètres"}</div>
               <div class="titre-page-fiche titre-parametres">${sp.titre}</div>
               ${FLEURON}
               ${sp.texte ? `<p class="texte-parametres">${sp.texte}</p>` : ""}
               ${retour}
             </div>`,
            `<div class="contenu-page page-parametres-d defile-fiche place-fenetre"></div>`
        ];
    }
    // (v421) LES RENCONTRES RÉCENTES (rencontres_recit.js) : ce que MIA_RENCONTRES a relevé
    // à la clôture des chapitres, et ce que le Narrateur en lit.
    let rencontres = null;
    function htmlRencontres() {
        const R = window.RENCONTRES;
        const liste = (rencontres || []).slice().sort((a, b) => (Number(b.numero) || 0) - (Number(a.numero) || 0));
        const lignes = !R || rencontres === null ? `<p class="texte-parametres discret">Le livre cherche les chapitres…</p>`
            : liste.length ? `<ul class="liste-rencontres">${liste.map(ch => `<li><b>Chapitre ${echapper(ch.numero)}${ch.titre ? ` — ${echapper(ch.titre)}` : ""}</b>
                <ul>${(ch.rencontres || []).map(r => `<li>${echapper(R.TYPES[r.type] || r.type)}${r.resume ? ` <em>(${echapper(r.resume)})</em>` : ""}</li>`).join("")}</ul></li>`).join("")}</ul>`
            : `<p class="texte-parametres discret">Aucun chapitre clos depuis la v421 : la liste se remplira à la prochaine clôture.</p>`;
        const lu = R && rencontres && rencontres.length ? R.contexteNarrateur(rencontres).trim() : "";
        return [
            `<div class="contenu-page page-parametres-g">
               <div class="sur-titre-parametres">Le Maître du Jeu</div>
               <div class="titre-page-fiche titre-parametres">Rencontres récentes</div>
               ${FLEURON}
               <p class="texte-parametres">À la clôture d'un chapitre, une IA relève ses types de rencontre. Les joueurs ne les voient pas ; le Narrateur évite de reproposer ceux des ${R ? R.FENETRE : 5} derniers chapitres.</p>
               ${lu ? `<div class="sous-titre-rencontres">Ce que lit le Narrateur</div><p class="texte-parametres lu-rencontres">${echapper(lu.replace(/^--- RENCONTRES RÉCENTES \(varie\) ---\s*/, ""))}</p>` : ""}
               <button type="button" class="lien-fiche revenir-parametres" data-action="param-menu">← Retour aux paramètres</button>
             </div>`,
            `<div class="contenu-page page-parametres-d defile-fiche">${lignes}</div>`
        ];
    }
    async function ouvrirRencontres() {
        if (!window.RENCONTRES || !G().enPartie()) {
            const t = document.querySelector('.encart-parametres[data-cat="mj"] .texte-parametres');
            if (t) t.textContent = "Les rencontres récentes se lisent en partie : ouvre d'abord une partie.";
            return;
        }
        rencontres = null;
        montrer("rencontres");
        try { rencontres = await window.RENCONTRES.lire(window.ID_PARTIE_COURANTE); } catch (e) { console.warn("Paramètres : les rencontres", e); rencontres = []; }
        if (vue === "rencontres" && actif()) montrer("rencontres");
    }
    // (v540) L'EXPORT ANONYMISÉ DE LA BASE (export_firestore.js, chargé seulement ici).
    // Lecture seule ; un ZIP téléchargé : un JSON par collection, le schéma, les statistiques.
    const exportation = { enCours: false, lignes: [], resultat: null, erreur: "" };
    const estAdmin = () => !!(window.COMPTE_JOUEUR && window.COMPTE_JOUEUR.admin);
    function htmlExport() {
        const e = exportation, r = e.resultat;
        const v = r && r.stats.verification_finale;
        const total = r ? Object.values(r.stats.collections).reduce((n, c) => n + c.documents, 0) : 0;
        const bilan = r ? `<div class="sous-titre-rencontres">Export prêt</div>
               <p class="texte-parametres">${echapper(r.nom)} — ${total} document(s), ${Math.ceil(r.octets / 1024)} Ko${r.stats.export_complet ? "" : ` (au plus ${echapper(r.stats.limite)} par collection)`}.</p>
               <p class="texte-parametres${v && (v.identifiants || v.noms || v.secrets) ? " alerte-export" : " discret"}">${v && (v.identifiants || v.noms || v.secrets)
                   ? `Vérification finale : il reste ${v.identifiants} identifiant(s), ${v.noms} nom(s), ${v.secrets} secret(s). Regarde SCHEMA_FIRESTORE.md avant de transmettre.`
                   : "Vérification finale : aucun identifiant, nom ni secret restant."}</p>
               ${bouton("grimoire-export-telecharger", "Télécharger le ZIP", "param-export-telecharger")}` : "";
        const formulaire = !estAdmin()
            ? `<p class="texte-parametres alerte-export">Réservé à un compte administrateur : il faut pouvoir lire les comptes pour bien anonymiser.</p>`
            : `<form id="grimoire-form-export" class="form-grimoire form-parametres" novalidate>
                 <label class="champ-grimoire">Documents par collection (vide : tout)
                   <input type="number" id="grimoire-export-limite" min="1" step="1" inputmode="numeric" placeholder="tout" ${e.enCours ? "disabled" : ""}></label>
                 ${e.enCours ? `<p class="texte-parametres discret">Lecture en cours…</p>` : bouton("grimoire-export-lancer", "Lancer l'export", "param-export-lancer")}
               </form>`;
        return [
            `<div class="contenu-page page-parametres-g">
               <div class="sur-titre-parametres">L'atelier</div>
               <div class="titre-page-fiche titre-parametres">Exporter la base</div>
               ${FLEURON}
               <p class="texte-parametres">Lit les collections du monde (lieux, bâtiments, PNJ, races, cartes, parties et leurs âmes, liens, souvenirs, vie sociale, personnages, classes, caractéristiques, cerveau de l'IA) et télécharge un ZIP : un fichier par collection, SCHEMA_FIRESTORE.md et STATISTIQUES_FIRESTORE.json.</p>
               <p class="texte-parametres discret">Lecture seule : rien n'est écrit ni effacé. Les joueurs, comptes, e-mails, clés et jetons sont masqués ; les discussions et RP privés ne sont jamais lus. Les fichiers restent sur cet appareil.</p>
               <button type="button" class="lien-fiche revenir-parametres" data-action="param-menu">← Retour aux paramètres</button>
             </div>`,
            `<div class="contenu-page page-parametres-d defile-fiche">
               ${formulaire}
               ${e.erreur ? `<p class="texte-parametres alerte-export">${echapper(e.erreur)}</p>` : ""}
               ${bilan}
               <ul class="journal-export" id="grimoire-export-journal">${e.lignes.map(l => `<li>${echapper(l)}</li>`).join("")}</ul>
             </div>`
        ];
    }
    function noterExport(texte) {
        exportation.lignes.push(String(texte));
        if (exportation.lignes.length > 200) exportation.lignes.shift();
        const ul = document.getElementById("grimoire-export-journal");
        if (ul) { const li = document.createElement("li"); li.textContent = String(texte); ul.appendChild(li); li.scrollIntoView({ block: "nearest" }); }
    }
    async function lancerExport() {
        if (exportation.enCours || !estAdmin()) return;
        const champ = document.getElementById("grimoire-export-limite");
        const brut = champ ? String(champ.value || "").trim() : "";
        const limite = brut === "" ? null : Number(brut);
        if (limite !== null && !(Number.isInteger(limite) && limite > 0)) { exportation.erreur = "Le nombre de documents doit être un entier positif (ou vide pour tout)."; montrer("export"); return; }
        Object.assign(exportation, { enCours: true, lignes: [], resultat: null, erreur: "" });
        montrer("export");
        try {
            const m = await import("./export_firestore.js?v=1");
            exportation.resultat = await m.lancer({ limite, journal: noterExport });
        } catch (e) {
            console.error("Paramètres : l'export", e);
            exportation.erreur = "L'export a échoué : " + ((e && e.message) || e);
        }
        exportation.enCours = false;
        if (vue === "export" && actif()) montrer("export");
    }
    // (v564) LA SIMULATION DE LA MIGRATION DU MONDE (monde_service.js, chargé seulement ici). Lecture seule : un rapport
    // (lieux, bâtiments, PNJ classés ; références à revoir), téléchargeable en JSON. Rien n'est écrit ni effacé.
    const migration = { enCours: false, lignes: [], rapport: null, erreur: "", module: null };
    function htmlMigration() {
        const m = migration, r = m.rapport;
        const ligne = (nom, t) => `<li>${nom} : ${t.rattache} rattaché(s), ${t.instance_probable} instance(s) probable(s), ${t.modele_probable} modèle(s) probable(s), ${t.ambigu} ambigu(s)</li>`;
        const bilan = r ? `<div class="sous-titre-rencontres">Rapport de simulation</div>
               <ul class="journal-export" id="grimoire-migration-bilan">${ligne("Lieux", r.totaux.lieux)}${ligne("Bâtiments", r.totaux.batiments)}${ligne("PNJ", r.totaux.pnj)}<li>${r.totaux.parties} partie(s) ; ${r.problemes.length} référence(s) à revoir</li></ul>
               ${bouton("grimoire-migration-telecharger", "Télécharger le rapport", "param-migration-telecharger")}` : "";
        return [
            `<div class="contenu-page page-parametres-g">
               <div class="sur-titre-parametres">L'atelier</div>
               <div class="titre-page-fiche titre-parametres">Migration du monde</div>
               ${FLEURON}
               <p class="texte-parametres">La refonte des collections du monde : le monde commun (les modèles) d'un côté, ce que chaque partie a fait naître (ses instances) de l'autre. Cette simulation lit les lieux, les bâtiments et les PNJ, devine à qui ils appartiennent et liste les références à revoir.</p>
               <p class="texte-parametres discret">Lecture seule : rien n'est écrit, déplacé ni effacé. Le rapport reste sur cet appareil ; il ne contient ni mot de passe, ni compte, ni nom de joueur.</p>
               <button type="button" class="lien-fiche revenir-parametres" data-action="param-menu">← Retour aux paramètres</button>
             </div>`,
            `<div class="contenu-page page-parametres-d defile-fiche">
               ${m.enCours ? `<p class="texte-parametres discret">Lecture en cours…</p>` : bouton("grimoire-migration-lancer", "Simuler (lecture seule)", "param-migration-lancer")}
               ${m.erreur ? `<p class="texte-parametres alerte-export">${echapper(m.erreur)}</p>` : ""}
               ${bilan}
               <ul class="journal-export" id="grimoire-migration-journal">${m.lignes.map(l => `<li>${echapper(l)}</li>`).join("")}</ul>
             </div>`
        ];
    }
    async function lancerMigration() {
        if (migration.enCours) return;
        Object.assign(migration, { enCours: true, lignes: [], rapport: null, erreur: "" });
        montrer("migration");
        const noter = (t) => { migration.lignes.push(String(t)); const ul = document.getElementById("grimoire-migration-journal"); if (ul) { const li = document.createElement("li"); li.textContent = String(t); ul.appendChild(li); } };
        try {
            migration.module = migration.module || await import("./monde_service.js?v=1");
            migration.rapport = await migration.module.simulerMigration({ journal: noter });
        } catch (e) {
            console.error("Paramètres : la simulation de migration", e);
            migration.erreur = "La simulation a échoué : " + ((e && e.message) || e);
        }
        migration.enCours = false;
        if (vue === "migration" && actif()) montrer("migration");
    }
    // (v565) REMETTRE LE MONDE À ZÉRO : l'aperçu (lecture seule), puis l'effacement confirmé, après la sauvegarde.
    const remise = { enCours: false, lignes: [], plan: null, erreur: "", fini: false, module: null };
    const chargerRemise = async () => (remise.module = remise.module || await import("./remise_monde.js?v=1"));
    function htmlRemise() {
        const r = remise, pl = r.plan, t = pl && pl.totaux, p = window.ID_PARTIE_COURANTE || "";
        const liste = (noms, max = 12) => noms.length ? echapper(noms.slice(0, max).join(", ") + (noms.length > max ? ` … (+${noms.length - max})` : "")) : "aucun";
        const bilan = pl ? `<div class="sous-titre-rencontres">${r.fini ? "Ce qui a été effacé" : "Ce qui partira"}</div>
               <ul class="journal-export" id="grimoire-remise-bilan">
                 <li>${t.lieux} lieu(x) : ${liste(pl.noms.lieux)}</li>
                 <li>${t.batiments} bâtiment(s)</li>
                 <li>${t.pnj} PNJ : ${liste(pl.noms.pnj)}</li>
                 <li>Le récit : ${t.chapitres} chapitre(s), ${t.messages} message(s)</li>
                 <li>Le registre des lieux connus (${t.registre}), ${t.ames} âme(s), ${t.liens} lien(s), ${t.souvenirs} souvenir(s)</li>
                 <li>${t.images} image(s) sur Cloudinary</li>
               </ul>
               <div class="sous-titre-rencontres">Ce qui reste</div>
               <ul class="journal-export" id="grimoire-remise-gardes">
                 <li>Vos héros et le camp (ressources, tâches, réputation par région)</li>
                 <li>${pl.gardes.pnj.length} PNJ du camp : ${liste(pl.gardes.pnj.map(x => x.nom))}${pl.gardes.autresCamps ? ` (et ${pl.gardes.autresCamps} des camps d'autres parties)` : ""}</li>
                 <li>Les boîtes des régions et leurs descriptions</li>
               </ul>` : "";
        const actions = r.enCours ? `<p class="texte-parametres discret">${r.plan ? "Effacement en cours… ne ferme pas la page." : "Lecture en cours…"}</p>`
            : r.fini ? `<p class="texte-parametres">C'est fait. Recharge la page (et demande aux autres joueurs de recharger la leur).</p>${bouton("grimoire-remise-recharger", "Recharger la page", "param-remise-recharger")}`
            : !p ? `<p class="texte-parametres alerte-export">Charge d'abord la partie à remettre à zéro.</p>`
            : (bouton("grimoire-remise-apercu", pl ? "Revoir l'aperçu" : "Voir ce qui partira (lecture seule)", "param-remise-apercu")
               + (pl ? bouton("grimoire-remise-effacer", "Tout effacer", "param-remise-effacer") : ""));
        return [
            `<div class="contenu-page page-parametres-g">
               <div class="sur-titre-parametres">L'atelier</div>
               <div class="titre-page-fiche titre-parametres">Remettre le monde à zéro</div>
               ${FLEURON}
               <p class="texte-parametres">Pour la partie en cours : tous les lieux, les bâtiments et les PNJ du monde partent, avec le récit, le registre des lieux connus et leurs images. Restent vos héros, le camp, Thémès et les PNJ membres du camp. Le groupe se retrouve au camp et le livre repart de « Vous êtes au camp. ».</p>
               <p class="texte-parametres discret">Avant d'effacer quoi que ce soit, une sauvegarde de tout ce qui part est téléchargée sur cet appareil. L'effacement ne se défait pas autrement.</p>
               <button type="button" class="lien-fiche revenir-parametres" data-action="param-menu">← Retour aux paramètres</button>
             </div>`,
            `<div class="contenu-page page-parametres-d defile-fiche">
               ${actions}
               ${r.erreur ? `<p class="texte-parametres alerte-export">${echapper(r.erreur)}</p>` : ""}
               ${bilan}
               <ul class="journal-export" id="grimoire-remise-journal">${r.lignes.map(l => `<li>${echapper(l)}</li>`).join("")}</ul>
             </div>`
        ];
    }
    const noterRemise = (t) => { remise.lignes.push(String(t)); const ul = document.getElementById("grimoire-remise-journal"); if (ul) { const li = document.createElement("li"); li.textContent = String(t); ul.appendChild(li); } };
    async function apercuRemise() {
        if (remise.enCours) return;
        Object.assign(remise, { enCours: true, lignes: [], plan: null, erreur: "", fini: false });
        montrer("remise");
        try { remise.plan = await (await chargerRemise()).apercu(window.ID_PARTIE_COURANTE, noterRemise); }
        catch (e) { console.error("Paramètres : l'aperçu de la remise à zéro", e); remise.erreur = "L'aperçu a échoué : " + ((e && e.message) || e); }
        remise.enCours = false;
        if (vue === "remise" && actif()) montrer("remise");
    }
    async function lancerRemise() {
        if (remise.enCours || !remise.plan) return;
        const t = remise.plan.totaux;
        const mot = window.prompt(`Effacer ${t.lieux} lieu(x), ${t.batiments} bâtiment(s), ${t.pnj} PNJ, le récit et ${t.images} image(s) ? Une sauvegarde sera téléchargée d'abord.\n\nPour confirmer, écris EFFACER :`);
        if (String(mot || "").trim().toUpperCase() !== "EFFACER") { noterRemise("Rien n'a été effacé (pas de confirmation)."); return; }
        Object.assign(remise, { enCours: true, lignes: [], erreur: "" });
        montrer("remise");
        try { remise.plan = await (await chargerRemise()).remettreAZero(window.ID_PARTIE_COURANTE, { journal: noterRemise }); remise.fini = true; }
        catch (e) { console.error("Paramètres : la remise à zéro", e); remise.erreur = "La remise à zéro s'est arrêtée : " + ((e && e.message) || e); }
        remise.enCours = false;
        if (vue === "remise" && actif()) montrer("remise");
    }
    function html() {
        if (vue === "verrou") return htmlVerrou();
        if (vue === "remise") return htmlRemise();
        if (vue === "export") return htmlExport();
        if (vue === "migration") return htmlMigration();
        if (vue === "menu") return htmlMenu();
        if (vue === "rencontres") return htmlRencontres();
        return SOUS_PAGES[vue] ? htmlSousPage(vue) : htmlMenu();
    }
    // La double page vient d'être écrite (grimoire.js, remplirChapitre).
    function rempli(g, d) {
        [g, d].forEach(p => p.classList.add("page-fiches", "page-parametres"));
        // (v424) Nico : « dans les paramètres, dans les sous-pages, partout où il y a des tableaux
        // et autres trucs en double page, retire l'ombre du milieu du livre comme pour le village ».
        [g, d].forEach(p => p.classList.toggle("sans-pliure", vue !== "verrou" && vue !== "menu"));
        if (vue === "verrou") {
            setTimeout(() => {
                const champ = document.getElementById("grimoire-mdp-param");
                if (champ && actif() && window.matchMedia && !window.matchMedia("(hover: none)").matches) champ.focus();
            }, 900);
            return;
        }
        const sp = SOUS_PAGES[vue];
        if (!sp) return;
        const el = document.getElementById(vue);
        if (!el) return;
        deplace = { el, parent: el.parentNode, suivant: el.nextSibling };
        el.classList.add("fenetre-dans-le-livre");
        if (sp.large) {
            const c = calque();
            c.querySelector(".titre-large-parametres").textContent = sp.titre;
            c.querySelector(".place-large").appendChild(el);
            c.classList.add("visible");
        } else {
            const place = d.querySelector(".place-fenetre");
            if (place) place.appendChild(el);
        }
        el.style.display = "block";
        el.style.opacity = "1";
    }
    // Avant que la double page ne soit réécrite : la fenêtre retourne à sa place.
    function ranger() {
        if (deplace) {
            const { el, parent, suivant } = deplace;
            deplace = null;
            el.classList.remove("fenetre-dans-le-livre");
            el.style.display = "none";
            el.style.opacity = "0";
            try { parent.insertBefore(el, suivant && suivant.parentNode === parent ? suivant : null); } catch (e) { parent.appendChild(el); }
        }
        if (calqueLarge) calqueLarge.classList.remove("visible");
        const g = G();
        if (g) [3, 4].forEach(i => { const p = g.pageChapitre(i); if (p) p.classList.remove("page-fiches", "page-parametres", "sans-pliure"); });
    }
    // La double page des grands tableaux : posée sur les deux pages, dans la scène.
    function calque() {
        if (calqueLarge && calqueLarge.isConnected) return calqueLarge;
        const scene = G().scene(), livre = G().livre();
        calqueLarge = document.createElement("div");
        calqueLarge.className = "calque-parametres-large";
        calqueLarge.id = "grimoire-param-large";
        calqueLarge.innerHTML = `<div class="entete-large-parametres">
              <button type="button" class="lien-fiche revenir-parametres" data-action="param-menu">← Retour aux paramètres</button>
              <div class="titre-page-fiche titre-large-parametres"></div><span></span></div>
            <div class="place-large defile-fiche"></div>`;
        scene.insertBefore(calqueLarge, livre.nextSibling);
        return calqueLarge;
    }
    function montrer(nouvelleVue) {
        vue = nouvelleVue;
        if (actif()) G().remplirChapitre("parametres");
        else G().ouvrirChapitre("parametres");
    }

    // ---------------------------------------------------------------------
    //  LES GESTES
    // ---------------------------------------------------------------------
    // Le menu principal : le chapitre s'ouvre, toujours sous cadenas.
    function ouvrir() {
        const g = G();
        if (!g || typeof g.ouvrirChapitre !== "function") return false;
        if (typeof window.fermerParametres === "function") { try { window.fermerParametres(true); } catch (e) {} }
        if (!actif()) vue = "verrou";
        retourDesLiens = false;
        g.ouvrirChapitre("parametres");
        return true;
    }
    // (v416) Les fils invisibles : leur double page entre dans le livre le temps qu'on la lit.
    // Hors d'une partie, il n'y a personne à lire.
    function ouvrirLesLiens() {
        if (!window.GRIMOIRE_LIENS || !G().enPartie()) {
            const t = document.querySelector('.encart-parametres[data-cat="mj"] .texte-parametres');
            if (t) t.textContent = "Les fils invisibles se lisent en partie : ouvre d'abord une partie.";
            return;
        }
        retourDesLiens = true;
        window.GRIMOIRE_LIENS.ouvrir({ depuisParametres: true });
    }
    // « ← Revenir aux paramètres » (grimoire_liens.js) : les catégories reviennent sans
    // le mot de passe, une seule fois, et seulement si l'on est parti d'ici.
    function revenirDesLiens() {
        if (!retourDesLiens) return false;
        retourDesLiens = false;
        montrer("menu");
        return true;
    }
    async function deverrouiller() {
        if (attente) return;
        const champ = document.getElementById("grimoire-mdp-param");
        const msg = document.getElementById("grimoire-msg-param");
        const mdp = champ ? champ.value : "";
        if (!mdp) { if (msg) msg.textContent = "Inscris le mot de passe."; return; }
        attente = true;
        if (msg) { msg.textContent = "Vérification…"; msg.classList.remove("ok"); }
        let ok = false;
        try { ok = typeof window.verifierMdpParametres === "function" && await window.verifierMdpParametres(mdp); }
        catch (e) { console.error("Paramètres : le mot de passe", e); }
        attente = false;
        if (!actif() || vue !== "verrou") return;
        if (ok) { montrer("menu"); return; }
        if (msg) msg.textContent = "Mot de passe incorrect.";
        if (champ) champ.value = "";
    }
    function agir(cible) {
        const a = cible.dataset.action;
        if (a === "param-deverrouiller") { son(); deverrouiller(); return; }
        if (vue === "verrou") return;                     // rien ne s'ouvre sans le mot de passe
        if (a === "param-menu") { son(); montrer("menu"); return; }
        if (a === "param-verrouiller") { son(); montrer("verrou"); return; }
        if (a === "param-dev") {
            son();
            const oui = !modeDev();
            const caseDev = document.getElementById("toggle-dev-mode");
            if (caseDev) caseDev.checked = oui;
            if (typeof window.basculerDevMode === "function") window.basculerDevMode(oui);
            montrer("menu");
            return;
        }
        if (a === "param-pilote") {
            son();
            const oui = !pilote();
            if (typeof window.basculerPiloteCombat === "function") window.basculerPiloteCombat(oui);
            else { try { localStorage.setItem("ivalis_PILOTE_COMBAT", oui ? "on" : "off"); } catch (e) {} }
            montrer("menu");
            return;
        }
        if (a === "param-export-lancer") { son(); lancerExport(); return; }
        if (a === "param-export-telecharger") { son(); if (exportation.resultat) exportation.resultat.telecharger(); return; }
        if (a === "param-migration-lancer") { son(); lancerMigration(); return; }
        if (a === "param-remise-apercu") { son(); apercuRemise(); return; }
        if (a === "param-remise-effacer") { son(); lancerRemise(); return; }
        if (a === "param-remise-recharger") { son(); location.reload(); return; }
        if (a === "param-migration-telecharger") { son(); if (migration.rapport && migration.module) migration.module.telechargerRapport(migration.rapport); return; }
        if (a === "param-ouvrir") {
            son();
            const entree = CATEGORIES.flatMap(c => c.entrees).find(e => e[0] === cible.dataset.cle);
            if (entree) { try { entree[2](); } catch (e) { console.error("Paramètres : « " + entree[1] + " »", e); } }
        }
    }
    // naviguerFenetre (app.js) : dans le livre, une fenêtre de sous-menu prend sa
    // page dédiée ; un menu, ce sont les catégories. Hors du livre : rien (false).
    function naviguer(sortante, entrante) {
        if (!actif() || vue === "verrou") return false;
        if (MENUS.has(entrante)) { montrer("menu"); return true; }
        if (SOUS_PAGES[entrante]) { montrer(entrante); return true; }
        return false;
    }
    // Quitter la double page des chapitres : tout se range, le cadenas revient ;
    // en partie, le sommaire reprend sa place.
    function surTourne(index) {
        if (!actif() || index === 3 || index === 4) { if (actif() && calqueLarge && deplace && SOUS_PAGES[vue] && SOUS_PAGES[vue].large) calqueLarge.classList.add("visible"); return; }
        vue = "verrou";
        if (G().enPartie()) G().remplirChapitre("index");
        else G().remplirChapitre("parametres");
    }
    // Une page qui se soulève : le grand tableau s'efface le temps qu'elle tourne.
    function surEtat(etat) {
        if (!calqueLarge) return;
        if (etat !== "read") calqueLarge.classList.remove("visible");
        else if (actif() && deplace && SOUS_PAGES[vue] && SOUS_PAGES[vue].large && [3, 4].includes(G().page())) calqueLarge.classList.add("visible");
    }

    window.GRIMOIRE_PARAMETRES = { html, rempli, ranger, ouvrir, agir, deverrouiller, naviguer, surTourne, surEtat, revenirDesLiens,
                                   vue: () => vue, CATEGORIES, SOUS_PAGES };
})();
