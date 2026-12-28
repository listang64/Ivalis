// Disposition de la plaque de lecture des tours. Le portrait actif et
// ses jauges sont indépendants de cette plaque (interface_combat.css).
(function () {
    window.REGLAGES_HUD = {
        //  L'ENCART DE TOUR
        // ─────────────────────────────────────────────────────────────────
        //  SEULE SA BOÎTE EST EN PIXELS D'ÉCRAN. Tout ce qui se pose DESSUS est
        //  en pourcentages de l'image : `x` en pourcentage de sa largeur, `y` en
        //  pourcentage de sa hauteur, `taille` en pourcentage de sa largeur.
        //
        //  C'est la seule façon de n'avoir aucune surprise d'un écran à l'autre.
        //  La largeur de la plaque est bornée par la fenêtre (64vw) : sur un
        //  iPad, elle se réduit. Tout ce qui est écrit en pourcentages se réduit
        //  avec elle, dans les mêmes proportions, y compris les polices. Une
        //  taille en pixels aurait tenu bon pendant que la plaque rétrécissait
        //  autour d'elle, et le texte serait sorti du cadre.
        //
        //  NOMBRES FIGÉS par Nico avec l'outil « ⚙ HUD » (depuis retiré), sur
        //  une plaque de 740 px de large, écran 1366×1024.
        encart:        { gauche: 52, bas: -8, largeur: 740 },
        // L'IMAGE DE FOND SEULE, sans ce qui est posé dessus : un décalage en %
        // de la plaque et une échelle en %. Elle bouge par `transform`, donc
        // sans toucher à la boîte : la plaque garde sa taille, et tout ce qui
        // se mesure en % d'elle ne bouge pas quand on déplace le fond.
        encartFond:    { x: -1.5, y: 16, echelle: 68 },
        encartPion:    { x: -2.5, y: 34, taille: 41 },
        // L'AVATAR EN PIED A SES PROPRES MESURES, et il lui en fallait.
        // Le médaillon se place par son HAUT ; l'avatar monte du bas de l'écran,
        // donc il se place par son BAS. Ce ne sont pas les mêmes nombres, et les
        // faire cohabiter dans un seul groupe aurait obligé à régler l'un en
        // cassant l'autre. `hauteur` est en pourcentage de la LARGEUR de la
        // plaque, comme toutes les tailles ici : c'est ce qui la fait suivre.
        encartAvatar:  { x: -8.5, bas: 0, hauteur: 62 },
        encartEtats:   { x: -3.5, y: 78, largeur: 22, taille: 5, ecart: 1.4 },
        // v265 : un peu plus à droite (il empiétait sur les états) ; s'il en
        // touche encore un, il s'écarte de lui-même (eviterEtatsNomEncart).
        encartNom:     { x: 2, y: 85, taille: 8 },
        encartCarte:   { x: 33, y: 46, taille: 3.6 },
        // LA DISTANCE (v263, Nico : « en haut à droite, juste une petite cible
        // et à côté le chiffre en blanc ») : sur la ligne du nom de la
        // technique, calée par son bord DROIT (`droite`, en % de la largeur).
        // Le nom de la technique s'arrête avant elle (`ecart`, en %) : trop
        // long, il rétrécit au lieu de passer dessous.
        // v266 : 1,5× plus grande (Nico) — le nom de la technique s'arrête d'autant plus tôt.
        encartDistance: { droite: 21, y: 45.5, taille: 4.8, ecart: 12 },
        encartDetail:  { x: 40, y: 53, taille: 2.1, largeur: 74 },
        encartAttente: { x: 39.5, y: 90, taille: 2.5 }
    };

    // =====================================================================
    window.appliquerReglagesEncart = function () {
        const r = window.REGLAGES_HUD;
        const encart = document.getElementById("voile-tour-encart");
        if (!encart) return false;

        encart.style.left = r.encart.gauche + "px";
        encart.style.bottom = r.encart.bas + "px";
        encart.style.width = `min(${r.encart.largeur}px, 64vw)`;

        // La largeur rendue de la plaque : c'est l'unité de mesure de tout ce
        // qui suit. Nulle tant que rien n'est à l'écran — on repassera.
        const L = encart.getBoundingClientRect().width;
        // Rien n'est à l'écran : on ne peut rien mesurer, donc rien poser. On le
        // DIT au veilleur, qui repassera — sans quoi la demande se perdrait.
        if (L <= 0) { window.ENCART_A_REPOSER = true; return false; }
        window.ENCART_A_REPOSER = false;
        const pc = (v) => Math.max(1, (v / 100) * L);   // % de la plaque → pixels

        // LA PLAQUE PORTE SA PROPRE POLICE, et c'est un filet plus qu'un
        // réglage. Tout ce qui se pose dessus a sa taille écrite noir sur blanc
        // — mais tout ce qu'on AJOUTERA un jour sans y penser héritera de
        // celle-ci, qui suit la plaque. Sans elle, l'héritage venait du corps du
        // document : une taille fixe, qui serait restée plantée là pendant que
        // la plaque rétrécissait autour d'elle. C'est exactement le genre de
        // détail qui ne se voit que sur l'iPad du joueur.
        encart.style.fontSize = pc(r.encartDetail.taille) + "px";

        const fond = document.getElementById("voile-tour-fond");
        if (fond && r.encartFond) {
            const f = r.encartFond;
            fond.style.transformOrigin = "center center";
            fond.style.transform = (f.x || f.y || (f.echelle && f.echelle !== 100))
                ? `translate(${f.x || 0}%, ${f.y || 0}%) scale(${(f.echelle || 100) / 100})`
                : "";
        }

        const poser = (id, groupe, extra) => {
            const el = document.getElementById(id);
            if (!el || !groupe) return;
            if (groupe.x !== undefined) el.style.left = groupe.x + "%";
            if (groupe.y !== undefined) el.style.top = groupe.y + "%";
            if (groupe.largeur !== undefined) el.style.width = groupe.largeur + "%";
            if (groupe.taille !== undefined && extra !== "largeur") {
                el.style.fontSize = pc(groupe.taille) + "px";
                // La taille de départ est notée sur l'élément : le nom et le nom
                // de technique se rétrécissent tout seuls quand ils sont trop
                // longs, et ils doivent repartir de CELLE-CI, pas d'un chiffre
                // écrit en dur dans combat.js.
                el.dataset.base = pc(groupe.taille);
            }
        };

        // LE PORTRAIT, DANS L'UNE OU L'AUTRE DE SES DEUX FORMES.
        //
        // C'est combat.js qui choisit la forme, en posant (ou non) la classe
        // `pion-avatar-entier` : un héros qui a un portrait l'a en pied, tout le
        // reste a son médaillon. On lit donc cette classe plutôt que de refaire
        // le choix ici — deux endroits qui décident de la même chose finissent
        // toujours par ne plus être d'accord.
        //
        // Les deux formes ne s'ancrent pas pareil : le médaillon par son HAUT,
        // l'avatar par son BAS (il monte du bas de l'écran). On efface donc
        // toujours l'ancrage de l'autre, sinon un `top` oublié d'un côté
        // écraserait le `bottom` de l'autre.
        const pion = document.getElementById("voile-tour-pion-boite");
        const image = document.getElementById("voile-tour-pion");
        if (pion) {
            if (pion.classList.contains("pion-avatar-entier")) {
                pion.style.left = r.encartAvatar.x + "%";
                pion.style.top = "auto";
                pion.style.bottom = r.encartAvatar.bas + "%";
                pion.style.width = "auto";
                pion.style.height = "auto";
                // Le compagnon du Pisteur : une bête en paysage (3:2). À la
                // hauteur d'un héros en pied, elle passerait sous le nom de
                // son attaque : sa largeur s'arrête là où le texte commence.
                const hauteur = pc(r.encartAvatar.hauteur);
                const largeurLibre = pc(r.encartCarte.x - r.encartAvatar.x - 2);
                const h = pion.dataset.compagnon === "1" ? Math.min(hauteur, largeurLibre / 1.5) : hauteur;
                if (image) image.style.height = h + "px";
            } else {
                pion.style.left = r.encartPion.x + "%";
                pion.style.top = r.encartPion.y + "%";
                pion.style.bottom = "auto";
                pion.style.width = r.encartPion.taille + "%";
                pion.style.height = "auto";
                if (image) image.style.height = "";
            }
        }

        // Les états, à leur propre place. Leur taille est lue par combat.js au
        // moment de les dessiner : une image se dimensionne à la construction.
        const etats = document.getElementById("voile-tour-etats");
        if (etats) {
            etats.style.left = r.encartEtats.x + "%";
            etats.style.top = r.encartEtats.y + "%";
            etats.style.width = r.encartEtats.largeur + "%";
            etats.dataset.taille = Math.round(pc(r.encartEtats.taille));
            etats.style.gap = pc(r.encartEtats.ecart) + "px";
            etats.style.setProperty("--ligne-etats", Math.round(pc(r.encartEtats.taille)) + "px");
            // Redessiner à la prochaine occasion : la signature change de forme.
            etats.dataset.signature = "";
        }

        poser("voile-tour-nom", r.encartNom);
        poser("voile-tour-carte", r.encartCarte);
        poser("voile-tour-attente", r.encartAttente);

        const distance = document.getElementById("voile-tour-distance");
        const carte = document.getElementById("voile-tour-carte");
        if (distance && r.encartDistance) {
            distance.style.right = r.encartDistance.droite + "%";
            distance.style.top = r.encartDistance.y + "%";
            distance.style.fontSize = pc(r.encartDistance.taille) + "px";
            if (carte) carte.style.maxWidth = Math.max(10, 100 - r.encartCarte.x - r.encartDistance.droite - r.encartDistance.ecart) + "%";
        }

        const bas = document.getElementById("voile-tour-bas");
        if (bas) {
            bas.style.left = r.encartDetail.x + "%";
            bas.style.top = r.encartDetail.y + "%";
            bas.style.width = r.encartDetail.largeur + "%";
        }
        const effets = document.getElementById("voile-tour-effets");
        if (effets) effets.style.fontSize = pc(r.encartDetail.taille) + "px";

        if (typeof window.rafraichirVoileTour === "function") {
            try { window.rafraichirVoileTour(); } catch (e) {}
        }
        return true;
    };

    // =====================================================================
    // LA POSE DE L'ENCART N'EST PAS ACQUISE UNE FOIS POUR TOUTES.
    //
    // Ce drapeau ne valait d'abord que pour le chargement : l'encart est masqué
    // au démarrage, sa plaque n'a aucune largeur, et il fallait repasser dès
    // qu'elle en avait une. Une fois posé, on n'y revenait plus jamais.
    //
    // Sauf que combat.js redemande une pose à chaque changement de forme du
    // portrait (médaillon ↔ avatar en pied), et que cette demande peut elle
    // aussi tomber sur une plaque non mesurable. Elle échouait alors en silence
    // et plus rien ne réessayait : le portrait gardait les mesures de la forme
    // précédente pour le reste du combat. On retient donc l'échec, d'où qu'il
    // vienne, et le veilleur repasse tant qu'il n'a pas réussi.
    let encartPose = false;

    // (v385) Hors combat, la fenêtre de combat est cachée : le bandeau et la plaque n'ont
    // aucune largeur, il n'y a rien à mesurer ni à poser (la plaque, posée puis mesurée à
    // vide, forçait un calcul de la page toutes les 600 ms). Le veilleur ne travaille
    // qu'en combat, et dort quand l'onglet est caché.
    function surveiller() {
        const fenetre = document.getElementById("fenetre-combat");
        if (document.hidden || !fenetre || fenetre.style.display !== "block") return;
        if (!encartPose || window.ENCART_A_REPOSER) encartPose = window.appliquerReglagesEncart();
    }

    function demarrer() {
        window.appliquerReglagesEncart();
        setInterval(surveiller, 600);
        window.addEventListener("resize", () => window.appliquerReglagesEncart());
        window.addEventListener("orientationchange", () => setTimeout(() => window.appliquerReglagesEncart(), 200));
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", demarrer);
    } else {
        demarrer();
    }
})();
