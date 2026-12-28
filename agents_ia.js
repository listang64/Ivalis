// (v677) TOUTES LES IA DU JEU : le modèle et l'effort de chacune, réglables une par une.
// Nico : « mets-y toutes les IA, sous-agents, etc. utilisés dans le jeu, pour pouvoir
// indépendamment régler le modèle et l'effort pour chaque ; assure-toi qu'ils soient tous connectés ».
// Chaque appel du jeu donne l'identifiant de son agent (`agent`) ; le modèle et l'effort se
// lisent ici, au moment de l'appel. Les choix restent dans ce navigateur, comme les clés API.
(() => {
    const CLE = "ivalis_AGENTS_IA";
    // Le premier modèle de chaque liste est celui par défaut.
    const MODELES = {
        texte: { "mistral-5-flash": "Mistral 5 Flash", "mistral-5-nano": "Mistral 5 Nano" },
        image: { "gpt-image-2": "GPT Image 2", "gpt-image-1.5": "GPT Image 1.5", "gpt-image-1": "GPT Image 1" }
    };
    const EFFORTS = {
        texte: { low: "Bas", high: "Élevé", max: "Maximal" },
        image: { low: "Basse", medium: "Moyenne", high: "Élevée" }
    };
    // Dans l'ordre de la fenêtre : trois groupes sur la page de gauche, deux sur celle de droite.
    // [identifiant, nom, ce qu'il fait, effort par défaut si ce n'est pas le plus bas]
    const GROUPES = [
        { titre: "Le récit", type: "texte", agents: [
            ["narrateur", "Narrateur", "Écrit les pages du livre."],
            ["plume", "Dire et Faire", "Réécrit les paroles et les actions des joueurs."],
            ["arbitre", "Arbitre des dés", "Décide des jets à demander."],
            ["annonces", "Annonces", "Fait entrer les annonces du jeu dans le livre."],
            ["titres", "Titres des chapitres", "Donne son titre à un chapitre clos."],
            ["chronique", "Chronique", "Résume les événements passés."],
            ["rencontres", "Types de rencontre", "Relève les rencontres d'un chapitre."],
            ["illustrateur", "Choix des scènes", "Décide quel moment illustrer."]
        ] },
        { titre: "Le monde", type: "texte", agents: [
            ["batiments", "Bâtiments", "Suit les entrées et sorties, crée les bâtiments."],
            ["stigmates", "Traces des lieux", "Note ce qui a changé dans un lieu."],
            ["reputation", "Réputation", "Fait évoluer la réputation du groupe."],
            ["voyage-depart", "Départ possible", "Vérifie que le groupe peut partir."],
            ["voyage-destination", "Destination", "Comprend où le groupe veut aller."],
            ["lieux-cites", "Lieux cités", "Relève les lieux dont on parle."],
            ["poi", "Nouveaux lieux", "Invente un lieu sur la carte."],
            ["terrain", "Terrain", "Lit le paysage de la carte."],
            ["quetes", "Quêtes", "Écrit les quêtes."],
            ["quete-plan", "Plan de quête", "Prépare l'intrigue secrète."],
            ["quete-suivi", "Suivi de quête", "Note l'avancement de la quête."],
            ["taches", "Tâche en cours", "Repère une tâche acceptée dans le récit."]
        ] },
        { titre: "Les images", type: "image", agents: [
            ["image-heros", "Portraits des héros", "À la création d'un personnage."],
            ["image-tenue", "Tenues et blessures", "Redessine un avatar avec son équipement."],
            ["image-pion-heros", "Pions des héros", "Et ceux de leurs compagnons."],
            ["image-compagnon", "Compagnons", "L'animal du Pisteur."],
            ["image-pnj", "Portraits des PNJ", "Les PNJ nommés."],
            ["image-pion-ennemi", "Pions des ennemis", "Les jetons du combat."],
            ["image-carte", "Cartes de combat", "Le champ de bataille.", "medium"],
            ["image-decor", "Lieux et bâtiments", "Les décors du livre."],
            ["image-recit", "Scènes du récit", "Les illustrations du livre."],
            ["image-objet", "Objets", "Les objets trouvés."],
            ["image-competence", "Techniques", "Les cartes de compétence."]
        ] },
        { titre: "Les PNJ", type: "texte", agents: [
            ["casting", "Casting", "Choisit les PNJ utiles à la scène."],
            ["pnj-prepares", "PNJ préparés", "Prépare des PNJ avant le Narrateur."],
            ["pnj-detection", "Nouveaux noms", "Repère les PNJ que le Narrateur invente."],
            ["pnj-creation", "Fiches des PNJ", "Écrit la fiche des nouveaux PNJ."],
            ["pnj-deplacement", "Présence des PNJ", "Sait qui est là et qui est parti."],
            ["pnj-morts", "Morts des PNJ", "Relève les PNJ morts."],
            ["ames", "Caractères", "Donne sa personnalité à chaque PNJ."],
            ["relations", "Relations", "Fait évoluer humeurs et relations."],
            ["memoire", "Mémoire", "Résume les vieux souvenirs."],
            ["discussion", "Parler en privé", "Fait parler un PNJ en tête-à-tête."],
            ["moment", "Moment à part", "Raconte les scènes privées."],
            ["conseil", "Conseil du clan", "Fait parler les membres du conseil."],
            ["compagnie", "Recruter, renvoyer", "Comprend les demandes faites aux PNJ."],
            ["recrue", "Nouvelle recrue", "Invente une recrue du clan."]
        ] },
        { titre: "Le combat et les objets", type: "texte", agents: [
            ["combat-detection", "Départ du combat", "Décide si un combat commence."],
            ["combat-lieu", "Champ de bataille", "Décrit le lieu du combat."],
            ["combat-ennemis", "Ennemis", "Lit dans le récit qui se bat."],
            ["combat-habillage", "Noms et allures", "Nomme et décrit les ennemis."],
            ["combat-terrain", "Murs et obstacles", "Repère les obstacles sur la carte."],
            ["combat-positions", "Placement", "Place les deux camps."],
            ["combat-repliques", "Répliques", "Fait parler les ennemis."],
            ["bestiaire", "Bestiaire", "Nomme les créatures d'une apparition."],
            ["techniques", "Techniques", "Renomme les techniques des créatures."],
            ["compagnon-attaque", "Attaque du compagnon", "Nomme l'attaque du compagnon."],
            ["objets", "Objets", "Nomme et décrit les objets trouvés."],
            ["competence-scene", "Scène d'une technique", "Imagine l'illustration d'une technique."]
        ] }
    ];
    const fiches = new Map(GROUPES.flatMap(g => g.agents.map(([id, nom, role, effort]) => [id, { nom, role, type: g.type, effort: effort || "low" }])));

    // Tant qu'un agent n'a pas son propre réglage, il garde la réflexion choisie avant la v677.
    const ancienne = id => {
        const mj = localStorage.getItem("ivalis_MJ_REFLEXION_MISTRAL");
        return id === "plume" ? localStorage.getItem("ivalis_PLUME_REFLEXION_MISTRAL") ?? mj
            : ["narrateur", "annonces", "combat-terrain"].includes(id) ? mj : null;
    };
    const lireTout = () => { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } };
    function lire(id) {
        const { type, effort } = fiches.get(id);
        const choix = lireTout()[id] || {};
        const modele = Object.hasOwn(MODELES[type], choix.modele) ? choix.modele : Object.keys(MODELES[type])[0];
        return { modele, effort: [choix.effort, ancienne(id)].find(e => Object.hasOwn(EFFORTS[type], e)) || effort };
    }
    // `choix` : { modele } ou { effort } (ou les deux).
    function regler(id, choix) {
        const tout = lireTout();
        tout[id] = { ...tout[id], ...choix };
        localStorage.setItem(CLE, JSON.stringify(tout));
    }

    // LES IMAGES : le modèle choisi d'abord, les autres en repli. GPT Image 2 garde seul la ressemblance sans qu'on la demande.
    function modelesImage(id) {
        const { modele } = lire(id);
        return [modele, ...Object.keys(MODELES.image).filter(m => m !== modele)]
            .map(model => model === "gpt-image-2" ? { model } : { model, input_fidelity: "high" });
    }
    // Les modèles plus anciens n'ont pas le 16:9.
    const tailleImage = (modele, taille) => modele === "gpt-image-2" ? taille
        : { "1792x1024": "1536x1024", "1024x1792": "1024x1536" }[taille] || taille;

    // LA FENÊTRE (Paramètres > Réglages des IA) : un choix s'enregistre aussitôt.
    function rendre() {
        const liste = document.getElementById("liste-agents-ia");
        const options = (choix, actuel) => Object.entries(choix).map(([v, nom]) => `<option value="${v}"${v === actuel ? " selected" : ""}>${nom}</option>`).join("");
        liste.innerHTML = GROUPES.map(({ titre, type, agents }) => `<section class="groupe-agents-ia">
            <h3>${titre}</h3>
            <div class="agent-ia entete-agents-ia" aria-hidden="true"><span></span><span>Modèle</span><span>${type === "image" ? "Qualité" : "Effort"}</span></div>
            ${agents.map(([id, nom, role]) => {
                const { modele, effort } = lire(id);
                return `<div class="agent-ia" data-agent="${id}"><span><b>${nom}</b><small>${role}</small></span>
                    <select data-champ="modele" aria-label="${nom} : modèle">${options(MODELES[type], modele)}</select>
                    <select data-champ="effort" aria-label="${nom} : ${type === "image" ? "qualité" : "effort"}">${options(EFFORTS[type], effort)}</select></div>`;
            }).join("")}</section>`).join("");
        liste.onchange = e => regler(e.target.closest("[data-agent]").dataset.agent, { [e.target.dataset.champ]: e.target.value });
    }

    window.AGENTS_IA = { MODELES, EFFORTS, GROUPES, lire, regler, modelesImage, tailleImage, rendre };
})();
