// (v677) TOUTES LES IA DU JEU : le modèle et l'effort de chacune, réglables une par une.
// Nico : « mets-y toutes les IA, sous-agents, etc. utilisés dans le jeu, pour pouvoir
// indépendamment régler le modèle et l'effort pour chaque ; assure-toi qu'ils soient tous connectés ».
// Chaque appel du jeu donne l'identifiant de son agent (`agent`) ; le modèle et l'effort se
// lisent ici, au moment de l'appel.
// (v678) Nico : « communs à tous les joueurs et persistants d'une partie à l'autre, changeables à souhait par les
// dev ». Un seul document, Reglages_IA/commun, écouté par ia_master.js : une lecture par connexion, une par changement.
//   { Agents: { [identifiant]: { modele, effort } }, Caracteres, Temperature }
(() => {
    // Le premier modèle de chaque liste est celui par défaut.
    const MODELES = {
        texte: { "mistral-5-flash": "Mistral 5 Flash", "mistral-5-nano": "Mistral 5 Nano" },
        // (v681) Flare : le plus rapide ; Sunburst : le plus fin ; même prix. OpenAI arrête GPT Image 2 le 10/02/2027.
        // (v686) 2.5 par défaut : en « low », quatre fois moins chère que 2.6. Un modèle refusé passe au suivant de la liste.
        image: { "gpt-image-2.5-flare": "GPT 2.5 Flare", "gpt-image-2.5-sunburst": "GPT 2.5 Sunburst", "gpt-image-2": "GPT Image 2 (fin 10/02)",
            "gpt-image-2.6-flare": "GPT 2.6 Flare", "gpt-image-2.6-sunburst": "GPT 2.6 Sunburst" }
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
            ["image-objet", "Objets", "Les objets trouvés."]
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
            ["objets", "Objets", "Nomme et décrit les objets trouvés."]
        ] }
    ];
    const fiches = new Map(GROUPES.flatMap(g => g.agents.map(([id, nom, role, effort]) => [id, { nom, role, type: g.type, effort: effort || "low" }])));

    // Le document commun (null : pas encore reçu, ou pas encore créé).
    let commun = null, recu = false;
    const estAdmin = () => !!(window.COMPTE_JOUEUR && window.COMPTE_JOUEUR.admin);
    function appliquer(brut) {
        commun = brut;
        recu = true;
        rendre();
    }
    function lire(id) {
        const { type, effort } = fiches.get(id);
        const choix = (commun && commun.Agents && commun.Agents[id]) || {};
        return {
            modele: Object.hasOwn(MODELES[type], choix.modele) ? choix.modele : Object.keys(MODELES[type])[0],
            effort: Object.hasOwn(EFFORTS[type], choix.effort) ? choix.effort : effort
        };
    }
    // Les deux jauges du Narrateur : { caracteres, temperature }.
    const narrateur = () => ({ caracteres: Number(commun && commun.Caracteres) || 1700, temperature: Math.min(2, Math.max(0, Number((commun && commun.Temperature) ?? 1))) });

    // La première fois qu'un admin ouvre la fenêtre : les choix de son navigateur (avant la v678) deviennent ceux de tous.
    function reprendre() {
        if (!recu || commun || !estAdmin()) return;
        const lu = cle => localStorage.getItem(cle);
        const Agents = JSON.parse(lu("ivalis_AGENTS_IA")) || {}, mj = lu("ivalis_MJ_REFLEXION_MISTRAL");
        const anciens = { narrateur: mj, annonces: mj, "combat-terrain": mj, plume: lu("ivalis_PLUME_REFLEXION_MISTRAL") ?? mj };
        Object.entries(anciens).forEach(([id, effort]) => { if (effort) Agents[id] = { effort, ...Agents[id] }; });
        const choix = { Agents };
        if (lu("ivalis_MJ_CARACTERES")) choix.Caracteres = Number(lu("ivalis_MJ_CARACTERES"));
        if (lu("ivalis_IA_TEMPERATURE")) choix.Temperature = Number(lu("ivalis_IA_TEMPERATURE"));
        window.enregistrerReglagesIA(choix);
    }

    // LES IMAGES : le modèle choisi d'abord, les autres en repli.
    function modelesImage(id) {
        const { modele } = lire(id);
        return [modele, ...Object.keys(MODELES.image).filter(m => m !== modele)]
            .map(model => ({ model }));
    }
    // (v683) Une demande d'image : si OpenAI refuse le modèle à cette clé (403, 404), le suivant prend sa place.
    async function fetchImage(url, options) {
        let rep;
        for (const { model } of modelesImage(options.ivalisAgent)) {
            let body = options.body;
            if (typeof body === "string") body = JSON.stringify({ ...JSON.parse(body), model });
            else body.set("model", model);
            rep = await fetch(url, { ...options, body });
            if (rep.status !== 403 && rep.status !== 404) break;
            console.warn(`[Images] ${model} refusé par OpenAI (HTTP ${rep.status}).`);
        }
        return rep;
    }
    // (v684) La raison d'un refus : traduite si elle est connue, sinon le message d'OpenAI sans clé, compte ni adresse.
    const raisonRefus = texte => /must be verified/i.test(texte) ? "OpenAI demande de vérifier ton organisation"
        : /not have access to model|model_not_found/i.test(texte) ? "le projet de ta clé n’a pas accès à ce modèle"
        : (texte.match(/"message":\s*"((?:[^"\\]|\\.)+)"/)?.[1] || "").slice(0, 300)
            .replace(/\b(?:sk|org|proj|user|key|req)[-_][\w*-]+|\S+@\S+/g, "…").replace(/^.+$/s, "OpenAI répond « $& »");

    // LA FENÊTRE (Paramètres > Réglages des IA) : un choix s'enregistre aussitôt, pour tous. Seuls les admins y touchent.
    const JAUGES = { Caracteres: ["mj-caracteres-range", "mj-caracteres-input"], Temperature: ["temp-range", "temp-input"] };
    const jauges = f => Object.entries(JAUGES).forEach(([cle, ids]) => ids.forEach(id => f(document.getElementById(id), cle)));
    function construire(liste) {
        const options = choix => Object.entries(choix).map(([v, nom]) => `<option value="${v}">${nom}</option>`).join("");
        liste.innerHTML = GROUPES.map(({ titre, type, agents }) => `<section class="groupe-agents-ia">
            <h3>${titre}</h3>
            <div class="agent-ia entete-agents-ia" aria-hidden="true"><span></span><span>Modèle</span><span>${type === "image" ? "Qualité" : "Effort"}</span></div>
            ${agents.map(([id, nom, role]) => `<div class="agent-ia" data-agent="${id}"><span><b>${nom}</b><small>${role}</small></span>
                <select data-champ="modele" aria-label="${nom} : modèle">${options(MODELES[type])}</select>
                <select data-champ="effort" aria-label="${nom} : ${type === "image" ? "qualité" : "effort"}">${options(EFFORTS[type])}</select></div>`).join("")}</section>`).join("");
        liste.onchange = e => window.enregistrerReglagesIA({ Agents: { [e.target.closest("[data-agent]").dataset.agent]: { [e.target.dataset.champ]: e.target.value } } });
        jauges((el, cle) => { el.onchange = () => { if (el.value) window.enregistrerReglagesIA({ [cle]: Number(el.value) }); }; });
    }
    function rendre() {
        const liste = document.getElementById("liste-agents-ia"), fige = !estAdmin();
        if (!liste) return;
        if (!liste.childElementCount) construire(liste);
        liste.querySelectorAll("select").forEach(s => {
            s.value = lire(s.closest("[data-agent]").dataset.agent)[s.dataset.champ];
            s.disabled = fige;
        });
        const { caracteres, temperature } = narrateur();
        jauges((el, cle) => { el.value = cle === "Caracteres" ? caracteres : temperature; el.disabled = fige; });
        document.getElementById("note-agents-ia").textContent = "Chaque IA du jeu a son modèle et son effort. Un effort plus élevé réfléchit mieux, mais répond moins vite et coûte plus cher. "
            + (fige ? "Ces réglages valent pour tous les joueurs ; seuls Nico, Ben et Adrien peuvent les changer." : "Un choix s'enregistre aussitôt, pour tous les joueurs et toutes les parties.");
    }

    window.AGENTS_IA = { MODELES, EFFORTS, GROUPES, fiche: id => fiches.get(id), lire, narrateur, appliquer, reprendre, modelesImage, fetchImage, raisonRefus, rendre };
})();
