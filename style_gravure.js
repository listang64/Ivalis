// =========================================================================
//  IVALIS — LE STYLE GRAVURE (v517)
// =========================================================================
//  Nico : « change le style de l'image (on donne toujours les personnages de
//  référence, mais dans ce style) » — les avatars du camp — « et dans ce même
//  style, les images générées pour les lieux ». Le style qu'il a donné (son
//  début était coupé : la lumière en est reprise d'après la suite), pour les
//  prompts d'images : window.styleGravure({ personnages, support }).
//    · personnages : true pour un personnage (les avatars du camp) ; les lieux
//      restent sans personnage ;
//    · support : false quand le fond doit rester uni pour le détourage.
//  Script simple (pas un module).
// =========================================================================
(function () {
    const STYLE = {
        technique: "Gravure ancienne à l'encre (eau-forte, plume) : contours à l'encre, hachures et contre-hachures, pointillés ; aspect fait main",
        lumiere: {
            principe: "Le volume vient du contraste entre les zones hachurées et les réserves de papier",
            hautes_lumieres: "Papier laissé vierge",
            lumieres_intermediaires: "Hachures très légères",
            contraste: "Marqué mais naturel",
            reflets: "Suggérés par des interruptions dans les traits",
            effets_lumineux_numeriques: false
        },
        palette: {
            mode: "Monochrome",
            couleurs_du_dessin: ["#1B1712", "#342A20", "#65513A"],
            couleurs_du_support: ["#E8C994", "#F2D9AE", "#F5E2BF", "#C79B65"],
            saturation_du_dessin: "Nulle",
            couleurs_locales: false,
            teinte_generale: "Noir d'encre sur parchemin chaud",
            variation_tonale: "Obtenue principalement par les hachures et la densité du trait"
        },
        support: {
            type: "Parchemin ancien", texture: "Fibreuse, granuleuse et légèrement rugueuse", aspect: "Papier vieilli naturellement",
            teinte: "Beige chaud légèrement ocre", variations: "Nuances irrégulières de beige et de brun clair", grain: "Fin et visible sur toute la surface",
            taches: "Discrètes, diffuses et irrégulières", vieillissement: "Prononcé", bords: "Assombris, usés et légèrement déchirés",
            patine: true, absorption_encre: "Légèrement irrégulière", aspect_brillant: false
        },
        rendu_des_materiaux: {
            bois: "Traits longitudinaux irréguliers et hachures directionnelles (fibres, veinures, fissures, aspérités)",
            pierre: "Hachures angulaires, croisées et pointillés (fissures, irrégularités, reliefs minéraux)",
            vegetation: "Petits traits organiques et hachures fragmentées (nervures, feuilles, ramifications) ; ombres par accumulation de petits traits noirs",
            tissu: "Hachures directionnelles suivant les plis (froissements, tensions, coutures)",
            metal: "Alternance de hachures denses et de réserves de papier (rayures, usure, reflets dessinés)",
            terre: "Traits courts, irréguliers et pointillés (granularité, petites aspérités)",
            eau: "Traits horizontaux fins et discontinus (ondulations, reflets déformés)",
            ciel: "Contours délicats et hachures espacées, nuages suggérés par de fines lignes, encre faible"
        },
        profondeur_graphique: {
            technique: "Perspective atmosphérique par variation du traitement graphique",
            premier_plan: "Contraste fort, hachures denses, traits épais, détail très élevé",
            plan_intermediaire: "Contraste modéré, hachures moyennes, traits moyens, détail élevé",
            arriere_plan: "Contraste faible, hachures rares, traits très fins, détail progressivement simplifié",
            flou_numerique: false
        },
        direction_artistique: {
            ambiance: ["Ancienne", "Authentique", "Artisanale", "Intemporelle", "Fantastique", "Narrative"],
            inspirations_visuelles: ["Gravures anciennes à l'eau-forte", "Carnets de voyage illustrés", "Illustrations de romans fantastiques anciens",
                                     "Dessins naturalistes à la plume", "Manuscrits d'explorateurs", "Illustrations historiques au crayon et à l'encre"],
            aspect_fait_main: true, coherence_graphique: "Uniforme sur l'ensemble"
        },
        restrictions_visuelles: {
            couleurs_vives: false, peinture_numerique: false, degrades_lisses: false, ombrage_airbrush: false, rendu_3d: false, photorealisme: false,
            style_cartoon: false, style_manga: false, texture_plastique: false, lignes_vectorielles: false, effets_neon: false, bloom: false,
            flou_cinematographique: false, effets_de_particules: false, personnages: false, interface_utilisateur: false, boutons: false, texte: false
        }
    };
    window.STYLE_GRAVURE = STYLE;
    window.styleGravure = function (o) {
        const opts = o || {};
        const s = JSON.parse(JSON.stringify(STYLE));
        if (opts.personnages) delete s.restrictions_visuelles.personnages;
        if (opts.support === false) {
            delete s.support;
            s.palette.couleurs_du_support = ["#E8C994", "#F2D9AE", "#F5E2BF"];
            s.palette.note = "Les tons de parchemin ne servent qu'à l'intérieur du dessin (ses réserves claires) ; le fond reste celui exigé plus bas.";
        }
        if (opts.lieu) {
            s.palette.teinte_generale = "Encre sombre sur papier blanc ivoire";
            s.palette.couleurs_du_support = ["#FFFEF9", "#FAF9F4", "#EFEDE6"];
            Object.assign(s.support, { teinte: "Blanc cassé lumineux", variations: "Gris perle très discret",
                vieillissement: "Léger", bords: "Clairs et fibreux", patine: false });
            return "Gravure ancienne monochrome à l’encre, traits fins et hachures nettes. Conserve de grandes réserves de papier blanc lumineux, sans dominante jaune, ocre ou sépia. Aucun texte. " + JSON.stringify(s);
        }
        return "STYLE DE L'IMAGE (OBLIGATOIRE) — une gravure ancienne à l'encre noire, monochrome, sur parchemin chaud : "
            + "des traits et des hachures d'encre (#1B1712, #342A20, #65513A), les réserves claires dans les tons du parchemin (#E8C994, #F2D9AE, #F5E2BF, #C79B65) ; "
            + "aucune couleur vive, aucune peinture numérique, aucun rendu 3D, aucun style cartoon ni manga, aucun texte. Le détail du style : "
            + JSON.stringify(s);
    };
})();
