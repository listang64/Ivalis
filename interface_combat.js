// Le bandeau du livre change de contenu, sans recréer ses écouteurs.
// Les règles, le ciblage et les écritures restent dans combat.js.
(() => {
    "use strict";
    const el = id => document.getElementById(id);
    const fenetre = el("fenetre-combat");
    const commandes = el("commandes-combat");
    const panneau = el("volet-competences");
    const liste = el("combat-liste-competences");
    const fiche = el("detail-competence-combat");
    const jeu = () => window.PARTIE_DATA || {};
    const perso = id => window.PERSOS_PARTIE?.find(p => p.idPersonnage === id);
    const porteur = () => {
        const h = window.COMBAT_PERSOS_JOUEUR?.[window.COMBAT_INDEX_PERSO];
        return h && (perso(h.idPersonnage) || h);
    };
    // Un combattant que ce poste commande (ses héros, un monstre possédé).
    const estAMoi = id => !!id && !!window.COMBAT_PERSOS_JOUEUR?.some(h => h.idPersonnage === id);
    const nom = p => [p?.prenom, p?.nom].filter(Boolean).join(" ") || p?.idPersonnage || "";
    const echapper = t => String(t ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
    const anime = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pourcent = (n, max) => Math.min(100, Math.max(0, n * 100 / Math.max(1, max)));
    const changerTexte = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    let ouvert = false, menu, sousMenu, minuterie, retourFocus, etatMenu;
    const origine = document.createComment("menu du livre");

    function ouvrir() {
        if (ouvert) return;
        ouvert = true;
        menu = el("menu-livre");
        sousMenu = el("sous-menu-livre");
        if (menu && sousMenu) {
            menu.before(origine);
            fenetre.append(menu, sousMenu);
            etatMenu = [...menu.children].filter(enfant => !enfant.inert);
            menu.setAttribute("aria-label", "Combat");
            for (const enfant of etatMenu) enfant.inert = true;
            menu.append(commandes);
            // Les onglets se fondent avant l'entrée de la piste.
            void menu.offsetWidth;
            menu.classList.add("en-combat");
        }
        window.actualiserLectureAutoDev?.();
        window.CARTE_APERCU = null;
        actions();
    }
    function fermer() {
        if (!ouvert) return;
        ouvert = false; vies.clear();
        confirmation.close("non");
        volet(false);
        relacherOeil();
        window.SOUS_MENU?.afficher("combat");
        if (menu && sousMenu) {
            fenetre.prepend(commandes);
            menu.classList.remove("en-combat");
            menu.setAttribute("aria-label", "Le menu du livre");
            for (const enfant of etatMenu) enfant.inert = false;
            origine.replaceWith(menu, sousMenu);
            // Le bandeau est déjà à l'écran. Ne pas rejouer son entrée au retour au livre.
            for (const nav of [menu, sousMenu]) {
                for (const a of nav.getAnimations()) if (a.animationName === "descente-menu") a.finish();
            }
        }
        clearTimeout(minuterie);
        cartes = [];
        liste.replaceChildren();
        idPorteur = null;
        el("info-piste-combat").hidden = true;
        el("annonce-mode-auto").classList.remove("montre");
        retourFocus = null;
    }
    // Une sortie globale (fin de partie ou retour au livre) peut contourner la croix.
    new MutationObserver(() => {
        if (ouvert && fenetre.style.display === "none") fermer();
    }).observe(fenetre, {attributes:true, attributeFilter:["style"]});

    const oeil = el("btn-hud-reveler-terrain");
    function presserOeil() {
        if (oeil.getAttribute("aria-pressed") === "true") return;
        oeil.setAttribute("aria-pressed", "true");
        window.activerRevelationTerrain();
    }
    function relacherOeil() {
        if (oeil.getAttribute("aria-pressed") !== "true") return;
        oeil.setAttribute("aria-pressed", "false");
        window.desactiverRevelationTerrain();
    }
    oeil.onpointerdown = e => {
        if (e.button !== 0) return;
        oeil.setPointerCapture(e.pointerId);
        presserOeil();
    };
    oeil.onpointerup = oeil.onpointercancel = oeil.onlostpointercapture = oeil.onblur = relacherOeil;
    window.addEventListener("blur", relacherOeil);
    oeil.onkeydown = e => {
        if (e.key === " " || e.key === "Enter") { e.preventDefault(); presserOeil(); }
    };
    oeil.onkeyup = relacherOeil;
    el("case-lecture-auto").onchange = e => {
        window.basculerLectureAutoDev(e.target.checked);
        const info = el("annonce-mode-auto");
        info.textContent = "Mode automatique " + (window.lectureAutoDev() ? "ON" : "OFF");
        info.classList.remove("montre");
        void info.offsetWidth;
        info.classList.add("montre");
    };
    const zone = el("piste-initiative-zone");
    zone.addEventListener("wheel", e => {
        if (zone.scrollWidth <= zone.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
        e.preventDefault();
        zone.scrollLeft += e.deltaY;
    }, {passive:false});
    zone.addEventListener("click", e => {
        const etats = e.target.closest(".etats-piste");
        if (!etats) return;
        e.stopPropagation();
        const p = perso(etats.closest(".piste-tuile").dataset.id);
        const info = el("info-piste-combat");
        info.textContent = window.etatsAffiches(p?.Etats_Alteres).map(etat => {
            const n = Number(etat.duree);
            return etat.nom + (n > 0 ? " · " + n + (n === 1 ? " tour" : " tours") : "");
        }).join("   /   ");
        info.hidden = false;
        clearTimeout(minuterie);
        minuterie = setTimeout(() => info.hidden = true, 2800);
    }, true);

    function ajusterPiste(piste, positions, actifAvant) {
        if (!ouvert) return;
        piste.style.setProperty("--effectif", Math.max(1,piste.childElementCount));
        const actif = piste.querySelector(".tour-actif");
        if (anime()) {
            for (const [t, x] of positions) {
                if (!t.isConnected) continue;
                const dx = x - t.offsetLeft;
                if (dx) t.animate([{transform:"translateX(" + dx + "px)"}, {transform:"none"}],
                    {duration:420, easing:"cubic-bezier(.2,.8,.25,1)"});
            }
        }
        if (actif && actif !== actifAvant && zone.scrollWidth > zone.clientWidth) {
            zone.scrollTo({left:actif.offsetLeft + (actif.offsetWidth - zone.clientWidth)/2, behavior:anime() ? "smooth" : "instant"});
        }
    }

    function peutChoisir(h, file, phase, attente) {
        if (!h || attente || phase !== "Preparation" || h.possede || h.estIllusion ||
            h.estMonstre || window.herosATerre?.(h.idPersonnage) || window.PLACEMENT_APPARITION ||
            window.regimeDemande?.enVol?.(h.idPersonnage)) return false;
        const id = h.idPersonnage;
        return !file.some(f => f.idPersonnage === id) && !jeu().Ont_Joue_Ce_Round?.includes(id)
            && !jeu().Combattants_Hors_Jeu?.includes(id) && !window.tombesSelonLeCerveau?.(jeu())?.includes(id);
    }
    const confirmation = el("confirmation-combat");
    confirmation.addEventListener("click", e => {
        if (e.target === confirmation) confirmation.close("non");
    });
    function contexteTour() {
        const j = jeu(), tete = j.File_Attente_Combat?.[0];
        return JSON.stringify([j.Tour_Combat, j.Phase_Combat, tete?.idPersonnage, tete?.idCarte,
            window.MODE_BOUTON_FINTOUR, window.MOUVEMENT_COUT_TOTAL, window.CHEMIN_MOUVEMENT]);
    }
    function confirmer(titre, texte, non, oui, suite) {
        if (confirmation.open) return;
        const contexte = contexteTour();
        confirmation.dataset.tour = contexte;
        el("titre-confirmation-combat").textContent = titre;
        el("texte-confirmation-combat").textContent = texte;
        confirmation.querySelector('[value="non"]').textContent = non;
        confirmation.querySelector('[value="oui"]').textContent = oui;
        confirmation.returnValue = "non";
        confirmation.onclose = () => {
            if (ouvert && confirmation.returnValue === "oui" && contexte === contexteTour()) suite();
        };
        confirmation.showModal();
    }
    // La carte à préserver est celle en tête de file, même si on consulte un autre héros.
    function commander(mode, passer = false) {
        if (mode !== window.MODE_BOUTON_FINTOUR || !window.PEUT_PASSER_TOUR) return;
        const tete = jeu().File_Attente_Combat?.[0];
        if (!tete) return;
        const {idPersonnage, idCarte} = tete;
        const h = perso(idPersonnage);
        const carte = idCarte && idCarte !== repos && window.donneesCarteCombattant(idPersonnage, idCarte);
        const suite = () => window.actionBoutonFinTour(passer);
        volet(false);
        if (passer) {
            const avertissement = carte ? "Tu ne lanceras pas « " + carte.Nom + " » ce tour-ci." : "Tu passes la main au combattant suivant.";
            return confirmer("Terminer le tour ?", avertissement, "Continuer à jouer", "Terminer le tour", suite);
        }
        if (mode === "valider_deplacement" && carte && h) {
            const moteur = window.moteurPur;
            const reserve = moteur?.RESERVES_TECHNIQUES?.[idCarte];
            const cout = Math.max(Number(window.coutFatigueCarte(carte, h)) || 0,
                reserve ? moteur.coutLancementReserve(reserve) : 0);
            const manque = Number(window.MOUVEMENT_COUT_TOTAL) + cout - window.fatiguePourChoisir(h);
            if (manque > 0) {
                const quantite = manque === 1 ? "1 point" : manque + " points";
                return confirmer("Fatigue insuffisante", "Ce trajet coûte " + quantite +
                    " de fatigue de trop pour lancer « " + carte.Nom + " ».",
                    "Modifier le trajet", "Se déplacer quand même", suite);
            }
        }
        return suite();
    }
    function viseZone() {
        const cible = window.ETAT_CIBLAGE;
        return cible?.actif && cible.isZone && cible.phaseCiblage !== "soutien";
    }
    function actualiserZone() {
        const bouton = sousMenu?.querySelector('[data-cle="valider-zone"]');
        if (bouton) bouton.disabled = !viseZone() || !window.ETAT_CIBLAGE.zoneCenterHex;
    }

    function actions(file = jeu().File_Attente_Combat || [], phase = jeu().Phase_Combat || "Preparation",
                     attente = window.sequenceTourEnAttente?.()) {
        if (!ouvert) return;
        const choisir = peutChoisir(porteur(), file, phase, attente);
        // (v688) Nico : « les points de vie à côté du token, seulement quand on doit sélectionner une compétence, que
        // c'est à notre tour de jouer ou que l'on prend des dégâts » (ce dernier cas : montrerBlessure).
        fenetre.classList.toggle("vies-visibles", choisir || (phase === "Resolution" && !attente && estAMoi(file[0]?.idPersonnage)));
        const mode = window.MODE_BOUTON_FINTOUR;
        const onglets = [{
            id: choisir ? "choix-carte" : "competences",
            nom: choisir ? "Sélectionner une compétence" : "Compétences", icone:"lecture",
            agir: b => { retourFocus = b; window.toggleVoletCompetences(); }
        }];
        if (confirmation.open && confirmation.dataset.tour !== contexteTour()) confirmation.close("non");
        const agir = () => commander(mode);
        if (phase === "Resolution" && !attente) {
            if (mode === "valider_deplacement") {
                onglets.push({id:mode, nom:"Valider le déplacement", icone:"valider", agir},
                    {id:"annuler-pas", nom:"Annuler", icone:"annuler", agir:()=>window.annulerMouvement()});
            } else if (mode === "lancer") {
                onglets.push({id:mode, nom:"Lancer la compétence", icone:"lancer", agir});
            } else if (mode === "fin_de_tour" || mode === "fin_de_tour_attente") {
                if (viseZone()) onglets.push({id:"valider-zone", nom:"Valider la zone", icone:"valider", agir:()=>{
                    if (viseZone() && window.ETAT_CIBLAGE.zoneCenterHex) window.validerZoneAoE();
                }});
                if (window.ETAT_CIBLAGE?.actif) onglets.push({id:"annuler-cible", nom:"Annuler le ciblage",
                    icone:"annuler", agir:()=>window.nettoyerCiblage()});
            }
            if (["valider_deplacement","lancer","fin_de_tour","fin_de_tour_attente"].includes(mode)) {
                onglets.push({id:"fin_de_tour", nom:"Fin de tour", icone:"combat",
                    inactif:!window.PEUT_PASSER_TOUR, agir:()=>commander(mode, true)});
            }
        } else if (!choisir && phase === "Preparation" && file.length && !window.toutLeMondeAJoue?.(jeu(), file)) {
            onglets.push({id:"attente", nom:"En attente des joueurs", icone:"sablier", inactif:true});
        }
        window.SOUS_MENU?.afficher("combat", onglets, window.VOLET_COMPETENCES_OUVERT ? onglets[0].id : "");
        actualiserZone();
        portrait(file, phase);
        actualiserJeu();
    }

    function vitalite(p) {
        const max = Math.max(1, Number(window.pvMaxCombattant?.(p) || p.PV_Max || 1));
        return [Math.max(0, Number(p.PV_Actuels ?? max) || 0), max];
    }
    // Le moteur reconstruit les pions souvent. Réutiliser leur arc conserve
    // l'animation d'une blessure même quand le personnage se déplace.
    const vies = new Map();
    function arcVie(token, p) {
        if (!p || p.estIllusion || p.estTotem || !token) return;
        const pct = pourcent(...vitalite(p));
        let arc = vies.get(p.idPersonnage);
        if (!arc) {
            const boite = document.createElement("div");
            boite.className = "arc-vie-pion";
            boite.setAttribute("aria-hidden", "true");
            const d = "M 63 107 A 58 58 0 0 1 -6 35";
            boite.innerHTML = `<svg viewBox="0 0 100 100"><path d="${d}" class="arc-serti"/>
                <path d="${d}" class="arc-fond"/><path d="${d}" class="arc-sang" pathLength="100" stroke-dasharray="100"/>
                <path d="${d}" class="arc-reflet" pathLength="100" stroke-dasharray="100"/></svg>`;
            arc = {boite, traits:boite.querySelectorAll(".arc-sang,.arc-reflet")};
            vies.set(p.idPersonnage, arc);
        }
        if (arc.boite.parentNode !== token) token.appendChild(arc.boite);
        // Une animation du journal peut précéder la nouvelle fiche du joueur.
        if (arc.enAttente === pct && performance.now() < arc.jusque) return;
        arc.enAttente = null;
        mettreAJourArc(arc, pct);
    }
    function impact(id, avant, apres, max) {
        const arc = vies.get(id);
        if (!arc) return;
        arc.enAttente = pourcent(avant, max);
        arc.jusque = performance.now() + 1600;
        if (avant !== apres) montrerBlessure(arc);
        mettreAJourArc(arc, pourcent(apres, max));
    }
    // La vie d'un pion qui vient de changer se montre un moment, même quand les autres sont cachées.
    function montrerBlessure(arc) {
        arc.boite.classList.add("vie-changee");
        clearTimeout(arc.minuterie);
        arc.minuterie = setTimeout(() => arc.boite.classList.remove("vie-changee"), 2400);
    }
    function mettreAJourArc(arc, pct) {
        if (pct === arc.pct) return;
        if (arc.pct != null) montrerBlessure(arc);
        for (const trait of arc.traits) {
            trait.setAttribute("stroke-dashoffset", 100 - pct);
            if (arc.pct != null && anime()) {
                trait.animate([{strokeDashoffset:String(100-arc.pct)}, {strokeDashoffset:String(100-pct)}],
                    {duration:450,easing:"ease-out"});
            }
        }
        arc.pct = pct;
    }
    function actualiserArcs() {
        if (!ouvert) return;
        for (const p of window.PERSOS_PARTIE || []) arcVie(el("token-" + p.idPersonnage), p);
        for (const [id, arc] of vies) if (!arc.boite.isConnected) vies.delete(id);
    }
    function portrait(file = jeu().File_Attente_Combat || [], phase = jeu().Phase_Combat || "Preparation") {
        if (!ouvert) return;
        // (v688) Toujours un personnage de ce poste : au tour d'un monstre ou d'un autre joueur, le mien reste, avec ses
        // jauges. On voit ainsi remonter sa fatigue après un repos long, au lieu de celle du combattant suivant.
        const tete = phase === "Resolution" && file[0]?.idPersonnage;
        const h = estAMoi(tete) ? perso(tete) : porteur();
        const hud = el("combat-hud-bas-droite");
        hud.hidden = !h;
        if (!h) return;
        hud.classList.toggle("en-resolution", phase === "Resolution");
        const avatar = el("hud-avatar-heros");
        const url = h.urlCloudinary || h.urlToken || window.TOKENS_VTT_DATA?.[h.idPersonnage]?.url || (h.estMonstre && window.IMAGE_TOKEN_ENNEMI);
        avatar.hidden = !url;
        avatar.classList.toggle("portrait-rond", !h.urlCloudinary);
        if (url && avatar.dataset.source !== url) {
            avatar.dataset.source = url;
            avatar.src = window.IMAGES.url(url,"portrait");
        }
        hud.setAttribute("aria-label", "Jauges de " + nom(h));
        function jauge(type, n, max) {
            const barre = hud.querySelector("." + type);
            if (type === "bouclier") barre.hidden = !(n > 0);
            // Le bouclier tombé s'efface sur « 0 / son maximum » (interface_combat.css).
            if (barre.hidden) max = Number(barre.getAttribute("aria-valuemax")) || max;
            const cle = n + " / " + max;
            if (barre.dataset.valeur === cle) return;
            barre.dataset.valeur = cle;
            barre.setAttribute("aria-valuemax", max);
            barre.setAttribute("aria-valuenow", n);
            barre.querySelector("i").style.width = pourcent(n, max) + "%";
            barre.querySelector("b").textContent = cle;
        }
        const max = window.fatigueMaxCombattant(h) || 1;
        const bouclier = Number(h.Bouclier_Actuel) || 0;
        jauge("vie", ...vitalite(h));
        jauge("fatigue", Number(h.fatigueActuelle ?? max), max);
        jauge("bouclier", bouclier, Math.max(1,bouclier, Number(h.Bouclier_Max) || 0));
    }

    // Les blasons sont des gravures vectorielles. Les couleurs des états
    // et les valeurs des effets sont celles du Grimoire et du moteur de jeu.
    const gravures = {
        feu: "M32 5C35 24 55 25 49 44Q46 56 32 57C17 55 10 46 16 28L22 34Q31 22 32 5ZM32 30Q17 51 32 56Q48 50 32 30ZM40 13L48 21",
        glace: "M32 6V58M10 19L54 45M10 45L54 19M25 12L32 19 39 12M25 52L32 45 39 52M12 28L21 26 19 16M45 48L43 38 53 36M12 36L21 38 19 48M45 16L43 26 53 28M32 23L40 28V36L32 41 24 36V28Z",
        foudre: "M40 4 14 36H29L23 60 51 26H35ZM17 19 10 32M48 46 55 32",
        arcane: "M32 5 54 44H10ZM32 59 10 20H54ZM32 23 40 32 32 41 24 32ZM32 30V34",
        esprit: "M4 32Q32 2 60 32Q32 62 4 32ZM20 32a12 12 0 1 0 24 0 12 12 0 1 0-24 0M32 25 35 32 32 39 29 32ZM32 6V12M16 11 19 16M48 11 45 16M32 52V58",
        soin: "M26 10H38V26H54V38H38V54H26V38H10V26H26ZM32 16V48M16 32H48M12 12V20M8 16H16M52 44V52M48 48H56",
        arc: "M10 12Q58 6 52 54Q31 36 10 12ZM9 55 53 11M39 14 53 11 50 25M9 45V55H19M15 39V49H25",
        lame: "M13 44 43 10 55 8 53 21 21 51ZM17 47 49 15M7 39 26 57M15 50 8 57 5 54 12 47M38 40 51 52M46 57 56 47M9 9 19 11 28 22 22 28 11 19Z",
        garde: "M32 6Q43 14 53 14Q54 44 32 58Q10 44 11 14Q21 14 32 6ZM32 13Q41 19 47 19Q46 39 32 50Q18 39 17 19Q23 19 32 13ZM32 18V44M22 30H42",
        classe: "M8 32Q7 7 32 7Q56 7 56 32L49 31Q48 18 32 18Q16 18 15 31ZM13 16 20 23M23 9 27 19M32 7V18M41 9 37 19M51 16 44 23M17 56V37A15 15 0 0 1 47 37V56L36 51 39 43 44 39 35 40 32 51 29 40 20 39 25 43 28 51Z",
        repos: "M39 8A24 24 0 1 0 56 42A21 21 0 0 1 39 8ZM46 14 48 22 55 24 48 26 46 34 44 26 37 24 44 22ZM18 32V40M14 36H22"
    };
    const foudre = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 1 4 14h7L9 23 21 9h-8Z"/></svg>';
    const initiative = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2H19M5 22H19M7 2v3c0 3 2 5 5 7-3 2-5 4-5 7v3m10-20v3c0 3-2 5-5 7 3 2 5 4 5 7v3M8 6h8M8 19h8" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>';
    const repos = "REPOS_LONG";
    const oracle = "CLASSE_RETOUR_ARRIERE";
    let cartes = [], idPorteur, maintien, apercu, envoi = false, dernierDetail;
    function blason(id, data) {
        if (id === repos) return "repos";
        if (data.techniqueClasse) return "classe";
        const cle = [data.Element, data.Composants?.actions?.[0]?.element, data.Arme,
            data.Effets_Compiles?.[0]?.nom, data.Nom].join(" ");
        for (const [mot, type] of [[/feu|flamme/i,"feu"],[/glace|givre/i,"glace"],[/foudre|électri/i,"foudre"],
            [/arcane/i,"arcane"],[/distorsion|mental|pouvoir/i,"esprit"],[/soin|guérison/i,"soin"],
            [/magie|magique/i,"arcane"],[/distance|flèche/i,"arc"],[/bouclier|garde|protection/i,"garde"]]) {
            if (mot.test(cle)) return type;
        }
        return "lame";
    }
    function embleme(type) {
        return `<svg class="sceau-arsenal" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="44" stroke-dasharray="1 3.32"/>
            <circle cx="50" cy="50" r="40"/><circle cx="50" cy="50" r="37"/>
            <path d="M46 7 50 1 54 7 50 13ZM46 93 50 87 54 93 50 99ZM7 46 13 50 7 54 1 50ZM93 46 99 50 93 54 87 50Z" fill="currentColor"/>
            <path transform="translate(18 18)" stroke-width="2.4" d="${gravures[type]}"/>
        </svg>`;
    }
    // LA BANNIÈRE DU TOUR, en bas à gauche (combat.js, rafraichirVoileTour, y écrit le texte). Beaucoup d'effets
    // l'élargissent un peu, puis réduisent ses lettres : elle ne doit pas prendre trop de place à l'écran.
    const tour = el("voile-tour-encart"), toile = tour.querySelector(".etendard");
    let mesureTour;
    function banniereTour(id, data) {
        const type = blason(id, data || {});
        if (toile.dataset.type !== type) {
            toile.dataset.type = type;
            toile.querySelector(".filigrane-tour").innerHTML = embleme(type);
        }
        const cle = [tour.textContent, fenetre.clientWidth, fenetre.clientHeight].join("|");
        if (cle === mesureTour || !tour.offsetWidth) return;
        mesureTour = cle;
        const place = fenetre.clientHeight - (el("sous-menu-livre")?.getBoundingClientRect().bottom || 110) - 12;
        for (const [ampleur, lettre] of [[1,1],[1.15,1],[1.3,.94],[1.3,.84],[1.3,.72]]) {
            tour.style.setProperty("--ampleur", ampleur);
            tour.style.setProperty("--lettre", lettre);
            if (tour.offsetHeight <= Math.min(place, 2.3 * tour.offsetWidth)) break;
        }
    }
    window.addEventListener("resize", () => { if (ouvert) window.rafraichirVoileTour?.(); });
    function bilan(h, carte) {
        const {id, data} = carte;
        const pause = id === repos;
        const cout = pause ? 0 : Number(window.coutFatigueCarte(data, h)) || 0;
        const init = window.initiativeDeCombat(h, pause ? null : data);
        const reserve = window.reserveMaintenueBloquee(h);
        const bonus = window.bonusRetourArriere(h);
        const trajet = pause || (window.TOKEN_SELECTIONNE && window.TOKEN_SELECTIONNE !== h.idPersonnage)
            ? 0 : Number(window.MOUVEMENT_COUT_TOTAL || 0);
        const disponible = Math.max(0, window.fatiguePourChoisir(h));
        const {actuelle, max} = window.energieHerosApercu(h);
        const gain = pause ? window.gainReposLong(h) : 0;
        const reste = Math.max(0, Math.min(max, actuelle + bonus + gain - cout - trajet));
        let refus = "";
        if (window.retourArriereEnAttente(h) && (pause || (data.techniqueClasse && id !== oracle))) {
            refus = "Retour arrière exige une compétence ordinaire.";
        } else if (data.techniqueClasse && window.techniqueClasseUtilisee(h, id)) {
            refus = window.TECHNIQUES_CLASSE?.[id]?.reutilisable ? "Tous les totems sont en jeu." : "Déjà utilisée dans ce combat.";
        } else if (!pause) {
            refus = window.raisonBlocageCarte?.(h, data.Arme, id) || "";
            if (!refus && cout + trajet > disponible) refus = "Fatigue insuffisante";
        }
        return {init, cout, trajet, reserve, bonus, actuelle, max, gain, reste, refus};
    }
    function orbes(data) {
        const grimoire = window.GRIMOIRE_TECHNIQUES;
        if (!grimoire) return "";
        return grimoire.effetsDe(data).map(n => {
            const orbe = grimoire.orbe(n);
            if (!orbe) return "";
            const desc = data.Effets_Compiles?.find(e => e?.nom?.trim() === n)?.desc;
            const aide = desc ? n + " · " + desc : n;
            return '<span class="aide-orbe" aria-label="' + echapper(aide) + '" role="img" title="">' + orbe + '</span>';
        }).join("");
    }
    const infoOrbe = el("info-orbe-combat");
    let delaiOrbe;
    function masquerOrbe() {
        clearTimeout(delaiOrbe);
        infoOrbe.hidden = true;
    }
    function expliquerOrbe(orbe, tactile) {
        masquerOrbe();
        infoOrbe.textContent = orbe.getAttribute("aria-label");
        infoOrbe.hidden = false;
        const r = orbe.getBoundingClientRect();
        const x = r.left + (r.width - infoOrbe.offsetWidth) / 2;
        infoOrbe.style.left = Math.max(8, Math.min(x, panneau.clientWidth - infoOrbe.offsetWidth - 8)) + "px";
        infoOrbe.style.top = Math.max(4, r.top - infoOrbe.offsetHeight - 8) + "px";
        if (tactile) delaiOrbe = setTimeout(masquerOrbe, 3400);
    }
    panneau.addEventListener("pointerover", e => {
        const orbe = e.target.closest(".aide-orbe");
        if (orbe && e.pointerType === "mouse") expliquerOrbe(orbe, false);
    });
    panneau.addEventListener("pointerout", e => {
        if (e.pointerType === "mouse" && e.target.closest(".aide-orbe")) masquerOrbe();
    });
    panneau.addEventListener("scroll", masquerOrbe, true);
    function mesures(b) {
        return `<span class="mesures-carte"><span title="Initiative" aria-label="Initiative ${b.init}">${initiative}${b.init}</span>
            <span title="Fatigue" aria-label="Fatigue ${b.cout}">${foudre}${b.cout}</span></span>`;
    }
    // Une arrivée tardive du cache ou un changement d'équipement peut survenir
    // pendant la consultation. Préserver la sélection et la position de lecture.
    let composition;
    function signature(h) {
        const cache = window.CACHE_COMPETENCES_GLOBAL?.[h.idPersonnage] || {};
        const ids = h.deckEquipe || [];
        return JSON.stringify([ids.map(id => cache[id] && [id,cache[id].Nom,cache[id].Initiative,cache[id].Fatigue]),
            window.techniquesDeClasse?.(h), window.techniquesMaintenues(h), jeu().Phase_Combat]);
    }
    function synchroniserJeu() {
        if (!ouvert || !window.VOLET_COMPETENCES_OUVERT) return;
        const h = porteur();
        if (h && (composition !== signature(h) || idPorteur !== h.idPersonnage)) {
            window.chargerCompetencesCombat(h.idPersonnage,h.couleur);
        }
    }
    function chargerJeu(h, listeCartes, techniquesMaintenues) {
        if (idPorteur !== h.idPersonnage) apercu = null;
        idPorteur = h.idPersonnage;
        composition = signature(h);
        cartes = [...listeCartes, {id:repos, data:{Nom:"Repos long"}}];
        maintien = techniquesMaintenues;
        if (window.VOLET_COMPETENCES_OUVERT) dessinerJeu(h);
    }
    // Répartir les bannières en rangées équilibrées, y compris après rotation.
    function repartirJeu() {
        const largeur = liste.parentElement.clientWidth;
        if (!largeur || !cartes.length) return;
        const ecart = parseFloat(getComputedStyle(liste).columnGap);
        const limite = Math.max(1, Math.floor((largeur - 10 + ecart) / (122 + ecart)));
        const lignes = Math.ceil(cartes.length / limite);
        liste.style.setProperty("--colonnes", Math.ceil(cartes.length / lignes));
        liste.style.setProperty("--haut-banniere", lignes === 1 ? "26vh" : "18vh");
    }
    new ResizeObserver(repartirJeu).observe(liste.parentElement);
    function dessinerJeu(h) {
        dernierDetail = null;
        changerTexte(el("arsenal-porteur"), nom(h));
        liste.innerHTML = maintien + cartes.map(({id,data},i) => {
            const type = blason(id,data);
            const b = bilan(h,{id,data});
            return `<button type="button" class="etendard" data-type="${type}" data-carte="${echapper(id)}"
                style="--rang:${Math.min(i,7)}" aria-controls="detail-competence-combat">
                <span class="soie"></span>${embleme(type)}
                <span class="nom-etendard">${echapper(data.Nom || "Technique")}</span>
                <span class="orbes-etendard">${orbes(data)}</span>${mesures(b)}
                <span class="pointe-etendard" aria-hidden="true"></span>
            </button>`;
        }).join("");
        repartirJeu();
        if (!cartes.some(c=>c.id === apercu)) apercu = null;
        actualiserJeu();
    }
    function verifierChoix(h, carte) {
        if (envoi || !h || idPorteur !== h.idPersonnage) return "Choix indisponible";
        const p = jeu();
        if (!peutChoisir(h, p.File_Attente_Combat || [], p.Phase_Combat || "Preparation", window.sequenceTourEnAttente?.())) {
            return p.Phase_Combat === "Resolution" ? "Tour en cours" : "Choix indisponible";
        }
        if (carte.id !== repos && window.herosPourCarte(carte.id)?.idPersonnage !== h.idPersonnage) return "Compétence indisponible";
        return bilan(h,carte).refus;
    }
    function actualiserJeu() {
        if (!ouvert || !window.VOLET_COMPETENCES_OUVERT) return;
        const h = porteur();
        if (!h) {
            apercu = idPorteur = null;
            panneau.classList.remove("detail-ouvert");
            changerTexte(el("arsenal-porteur"), "Aucun combattant à contrôler");
            liste.replaceChildren();
            fiche.replaceChildren();
            return;
        }
        if (idPorteur !== h.idPersonnage) return synchroniserJeu();
        const boutons = liste.querySelectorAll(".etendard");
        for (const [i, carte] of cartes.entries()) {
            const bouton = boutons[i];
            if (!bouton) continue;
            const b = bilan(h, carte);
            bouton.classList.toggle("indisponible", !!b.refus);
            bouton.classList.toggle("retenue", jeu().File_Attente_Combat?.some(f => f.idPersonnage === idPorteur && f.idCarte === carte.id));
            bouton.title = b.refus || "";
            const m = bouton.querySelector(".mesures-carte");
            if (m.dataset.valeurs !== b.init + "/" + b.cout) {
                m.outerHTML = mesures(b);
                bouton.querySelector(".mesures-carte").dataset.valeurs = b.init + "/" + b.cout;
            }
        }
        const carte = cartes.find(c => c.id === apercu);
        panneau.classList.toggle("detail-ouvert", !!carte);
        if (!carte) return;
        const b = bilan(h, carte);
        const refus = verifierChoix(h,carte);
        const cle = JSON.stringify([apercu, b, refus, h.Etats_Alteres, window.retourArriereEnAttente(h)]);
        if (cle === dernierDetail) return;
        dernierDetail = cle;
        const {id, data} = carte;
        const pause = id === repos;
        const portee = !pause && window.distanceEncartCarte?.(data,h)?.portee;
        const zone = pause ? "" : window.dessinZoneCarte?.(data,"#dbad60",12) || "";
        const effets = pause ? `<p>Le héros passe son tour pour reprendre son souffle et récupère <strong>${b.gain}</strong> points de fatigue.</p>`
            : window.ligneEffetsCarte(data,h,{pourcentages:true}) || echapper(data.Description || "");
        const motif = blason(id,data);
        const action = id === oracle && window.retourArriereEnAttente(h) ? "Annuler le retour" : "Sélectionner";
        const depart = pourcent(b.actuelle,b.max), fin = pourcent(b.reste,b.max);
        const nature = pause ? "Récupération" : data.techniqueClasse ? "Technique de classe" : window.libelleArmeCarte(data.Arme);
        fiche.innerHTML = `<div class="detail-blason" data-type="${motif}">
                ${embleme(motif)}<span>${nature}</span>${mesures(b)}
                <span class="orbes-etendard">${orbes(data)}</span>
            </div>
            <div class="fiche-combat">
                <h3>${echapper(data.Nom)}</h3>
                <div class="effets-combat" tabindex="0">
                    ${zone ? '<div class="zone-combat">'+zone+'</div>' : ""}
                    ${portee ? '<div class="portee-combat">Portée · '+echapper(portee)+' hex.</div>' : ""}
                    ${effets}
                </div>
                <div class="projection-fatigue">
                    <div>Fatigue <b>${b.actuelle} → ${b.reste} / ${b.max}</b></div>
                    <div class="ruban-fatigue" style="--debut:${Math.min(depart,fin)}%;--ecart:${Math.abs(depart-fin)}%">
                        <i></i><i class="${pause ? "regain" : "cout"}"></i>
                    </div>
                    ${b.trajet ? '<small>Déplacement inclus · '+b.trajet+'</small>' : ""}
                    ${b.reserve ? '<small>Réserve bloquée · '+b.reserve+'</small>' : ""}
                    ${b.bonus ? '<small>Retour arrière · +'+b.bonus+'</small>' : ""}
                </div>
                ${refus ? '<p class="motif-refus">'+echapper(refus)+'</p>' : '<button type="button" id="retenir-carte">'+action+'</button>'}
            </div>`;
    }
    function retour() {
        const index = cartes.findIndex(c => c.id === apercu);
        apercu = dernierDetail = null;
        panneau.classList.remove("detail-ouvert");
        fiche.replaceChildren();
        liste.querySelectorAll(".etendard")[index]?.focus({preventScroll:true});
    }
    liste.addEventListener("click", e => {
        const bouton = e.target.closest("[data-carte]");
        if (!bouton) return;
        window.jouerSonClic?.();
        apercu = bouton.dataset.carte;
        actualiserJeu();
        panneau.querySelector("[data-retour]").focus({preventScroll:true});
    });
    fiche.addEventListener("click", async e => {
        if (!e.target.closest("#retenir-carte")) return;
        const carte = cartes.find(c => c.id === apercu);
        if (!carte || verifierChoix(porteur(),carte)) return actualiserJeu();
        envoi = true;
        try {
            if (carte.id === repos) await window.jouerReposLong();
            else await window.jouerCarteCombat(carte.id);
            if (carte.id === oracle) retour();
        } finally {
            envoi = false;
            actualiserJeu();
        }
    });
    function volet(afficher) {
        if (afficher === window.VOLET_COMPETENCES_OUVERT || (afficher && !ouvert)) return;
        window.VOLET_COMPETENCES_OUVERT = afficher;
        window.jouerSonClic?.();
        masquerOrbe();
        panneau.inert = !afficher;
        panneau.classList.toggle("deplie", afficher);
        apercu = dernierDetail = null;
        panneau.classList.remove("detail-ouvert");
        fiche.replaceChildren();
        if (afficher) {
            const h = porteur();
            if (h) window.chargerCompetencesCombat(h.idPersonnage, h.couleur);
            else actualiserJeu();
            liste.scrollTop = 0;
            el("arsenal-combat").focus({preventScroll:true});
        } else if (ouvert && retourFocus?.isConnected) retourFocus.focus({preventScroll:true});
        actions();
    }
    panneau.querySelector("[data-retour]").onclick = retour;
    // Intercepter le toucher d’une orbe avant que le bouton de la bannière ne s’ouvre.
    panneau.addEventListener("click", e => {
        const orbe = e.target.closest(".aide-orbe");
        if (orbe) {
            e.stopPropagation();
            expliquerOrbe(orbe, true);
            return;
        }
        masquerOrbe();
        if (!e.target.closest(".etendard, .encart-maintien, #detail-competence-combat, [data-retour], .fleche-pilote")) volet(false);
    }, true);
    document.addEventListener("keydown", e => {
        if (!ouvert || confirmation.open || e.key !== "Escape") return;
        if (el("menu-dev-combat").classList.contains("ouvert")) window.fermerMenusCoulissantsCombat();
        else if (apercu) retour();
        else if (window.VOLET_COMPETENCES_OUVERT) volet(false);
    });
    window.INTERFACE_COMBAT = {ouvrir, fermer, actions, portrait, arcVie, impact, actualiserArcs, ajusterPiste, chargerJeu, synchroniserJeu, actualiserJeu, actualiserZone, volet, banniereTour};
})();
