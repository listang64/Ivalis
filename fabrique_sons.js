// =========================================================================
//  IVALIS — LA FABRIQUE (Paramètres → La Fabrique)
// =========================================================================
//  Dix sons d'interface, fabriqués sur place avec Web Audio : aucun fichier
//  à héberger, aucun réseau. Sobres, à la manière des bruits d'Apple — tic,
//  tac, bascule, pop, goutte, tinte, verre, validation, retour, envoi : très
//  courts, très propres, rien qui traîne. On les écoute ici ; celui des
//  menus du jeu est la Goutte (SON_CLIC_JEU).
//
//  Chaque son est une fonction (ctx, sortie) : elle ne fait que brancher des
//  oscillateurs et des souffles filtrés sur `sortie`. C'est ce qui permet de
//  les jouer pour de vrai (contexte audio du navigateur) ET de les rendre hors
//  ligne dans un banc (OfflineAudioContext) pour vérifier qu'ils sonnent.
//
//  Le volume suit les réglages du jeu : « Interface » × « Général ».
// =========================================================================

(function () {
    // --- LES DEUX BRIQUES ------------------------------------------------
    // Une note : un oscillateur et son enveloppe (attaque, puis chute).
    function note(ctx, sortie, o) {
        const t = ctx.currentTime + (o.debut || 0);
        const duree = o.duree || 0.2;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = o.type || "sine";
        osc.frequency.setValueAtTime(o.freq, t);
        if (o.glisse) osc.frequency.exponentialRampToValueAtTime(o.glisse, t + duree);
        if (o.desaccord) osc.detune.setValueAtTime(o.desaccord, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(o.gain || 0.2, t + (o.attaque || 0.006));
        g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
        let bout = g;
        if (o.passeBas) {
            const f = ctx.createBiquadFilter();
            f.type = "lowpass";
            f.frequency.value = o.passeBas;
            g.connect(f);
            bout = f;
        }
        osc.connect(g);
        bout.connect(sortie);
        osc.start(t);
        osc.stop(t + duree + 0.03);
    }

    // Un souffle filtré : la matière d'un clic, d'un froissement, d'un vent.
    // `balayage` fait glisser le filtre (une fenêtre qui s'ouvre, qui se ferme).
    function bruit(ctx, sortie, o) {
        const t = ctx.currentTime + (o.debut || 0);
        const duree = o.duree || 0.05;
        const n = Math.max(1, Math.floor(ctx.sampleRate * duree));
        const tampon = ctx.createBuffer(1, n, ctx.sampleRate);
        const d = tampon.getChannelData(0);
        const forme = o.forme || "chute";      // "chute" : attaque sèche ; "cloche" : monte puis retombe
        for (let i = 0; i < n; i++) {
            const x = i / n;
            const env = forme === "cloche" ? Math.sin(Math.PI * x) : Math.pow(1 - x, 3);
            d[i] = (Math.random() * 2 - 1) * env;
        }
        const src = ctx.createBufferSource();
        src.buffer = tampon;
        const filtre = ctx.createBiquadFilter();
        filtre.type = o.filtre || "bandpass";
        filtre.Q.value = o.q || 1;
        if (o.balayage) {
            filtre.frequency.setValueAtTime(o.balayage[0], t);
            filtre.frequency.exponentialRampToValueAtTime(o.balayage[1], t + duree);
        } else {
            filtre.frequency.value = o.freq || 2000;
        }
        const g = ctx.createGain();
        g.gain.value = o.gain || 0.3;
        src.connect(filtre).connect(g).connect(sortie);
        src.start(t);
    }

    // --- LE COR DE GUERRE (v401) -------------------------------------------
    //  Pour le chat vocal (vocal.js) : une note de cuivre TENUE, qui enfle au
    //  lieu de s'éteindre — deux scies désaccordées et leur octave du dessous,
    //  dans un filtre qui s'ouvre avec le souffle (le cuivre qui « crache ») ;
    //  la lèvre qui cherche la note (on part un peu en dessous), un vibrato qui
    //  vient tard, et le souffle de l'attaque.
    function cor(ctx, sortie, o) {
        const t = ctx.currentTime + (o.debut || 0);
        const d = o.duree, f = o.freq, gain = o.gain || 0.1, eclat = o.eclat || 1500;
        const filtre = ctx.createBiquadFilter();
        filtre.type = "lowpass"; filtre.Q.value = 1.3;
        filtre.frequency.setValueAtTime(200, t);
        filtre.frequency.linearRampToValueAtTime(eclat, t + 0.16);
        filtre.frequency.setValueAtTime(eclat, t + d * 0.62);
        filtre.frequency.linearRampToValueAtTime(eclat * 0.35, t + d);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(gain * 0.85, t + 0.13);
        g.gain.linearRampToValueAtTime(gain, t + d * 0.55);                  // la note enfle
        g.gain.setValueAtTime(gain, t + Math.max(0.2, d - 0.42));
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        filtre.connect(g).connect(sortie);
        const lfo = ctx.createOscillator();
        lfo.frequency.value = o.vibrato || 5.2;
        const ampleur = ctx.createGain();
        ampleur.gain.setValueAtTime(0, t);
        ampleur.gain.linearRampToValueAtTime(f * 0.007, t + d * 0.6);
        lfo.connect(ampleur);
        [[1, "sawtooth", -5, 1], [1, "sawtooth", 8, 0.7], [0.5, "triangle", 0, 0.55]].forEach(([k, type, cents, part]) => {
            const osc = ctx.createOscillator();
            osc.type = type;
            osc.frequency.setValueAtTime(f * k * 0.93, t);
            osc.frequency.exponentialRampToValueAtTime(f * k, t + 0.09);
            osc.detune.value = cents;
            ampleur.connect(osc.frequency);
            const pg = ctx.createGain();
            pg.gain.value = part;
            osc.connect(pg).connect(filtre);
            osc.start(t); osc.stop(t + d + 0.05);
        });
        lfo.start(t); lfo.stop(t + d + 0.05);
        bruit(ctx, sortie, { debut: o.debut || 0, duree: 0.2, filtre: "bandpass", freq: 1100, q: 1.4, gain: gain * 0.5, forme: "cloche" });
    }
    // L'écho du champ de bataille : ce qui entre ressort, puis revient, plus
    // sourd, de plus en plus loin (une boucle de retard filtrée).
    function echo(ctx, sortie, retard, retour, ton) {
        const entree = ctx.createGain();
        const delai = ctx.createDelay(2);
        delai.delayTime.value = retard;
        const f = ctx.createBiquadFilter();
        f.type = "lowpass"; f.frequency.value = ton;
        const boucle = ctx.createGain();
        boucle.gain.value = retour;
        entree.connect(sortie);
        entree.connect(delai); delai.connect(f); f.connect(boucle); boucle.connect(delai); f.connect(sortie);
        return entree;
    }

    // --- UN DING, ET SES DIX VARIATIONS ---------------------------------
    //  Nico : « remplace tous ces sons par des exemples de clic de menu sur un
    //  bouton — un léger ding, et des variations pour les dix boutons ». Un
    //  ding, c'est une toute petite attaque (le doigt qui touche) et une note
    //  claire qui s'éteint vite ; ses partiels (les harmoniques au-dessus)
    //  décident s'il sonne verre, cloche, bois ou métal.
    function ding(ctx, s, o) {
        const f = o.freq;
        const debut = o.debut || 0;
        const duree = o.duree || 0.25;
        const force = o.force || 1;
        // L'attaque : un souffle minuscule, pour que le ding « se touche ».
        if (o.clic !== false) {
            bruit(ctx, s, { debut, duree: 0.012, freq: Math.min(9000, f * 3), q: 2,
                            gain: 0.12 * force * (o.clic || 1) });
        }
        // La note, et ses partiels : [rapport de fréquence, part du volume, part de la durée].
        (o.partiels || [[1, 1, 1], [2, 0.18, 0.5]]).forEach(([k, part, tenue]) => {
            note(ctx, s, { freq: f * k, debut, duree: duree * tenue, gain: 0.16 * force * part,
                           type: o.type || "sine", attaque: o.attaque || 0.004,
                           desaccord: o.desaccord || 0, passeBas: o.passeBas });
        });
    }

    // --- DIX SONS SOBRES, À LA MANIÈRE DES BRUITS D'APPLE ------------------
    //  Nico : « les sons de la Fabrique, ça ne va pas ; j'aimerais quelque
    //  chose de plus sobre, un peu comme les bruits Apple ». Ce qui fait ces
    //  sons-là : très courts, très propres, une attaque nette sans jamais être
    //  agressive, une seule idée par son (un tic, un pop, un verre), et rien
    //  qui traîne — ni écho, ni nappe, ni cascade. Trois matières :
    //    • le clic : un souffle de quelques millisecondes posé sur une note
    //      très brève — c'est lui qui donne le « toucher » ;
    //    • la note qui glisse : un pop qui retombe, une goutte qui remonte ;
    //    • la cloche FM : une note dont l'éclat (la modulation) s'éteint bien
    //      avant elle — le timbre « verre poli » des interfaces.

    // Un clic : un souffle de quelques millisecondes, et un corps très bref.
    function clic(ctx, s, o) {
        bruit(ctx, s, { debut: o.debut, duree: o.dureeSouffle || 0.012, filtre: "bandpass",
                        freq: o.souffle || 3500, q: o.q || 1.2, gain: o.gainSouffle || 0.15 });
        if (o.corps) note(ctx, s, { debut: o.debut, freq: o.corps, glisse: o.glisse, duree: o.duree || 0.03,
                                    gain: o.gain || 0.08, attaque: 0.001 });
    }
    // Une cloche FM : une porteuse, et une modulante dont l'indice (l'éclat,
    // les harmoniques) retombe en `eclat` secondes, bien avant la note.
    function clocheFM(ctx, s, o) {
        const t = ctx.currentTime + (o.debut || 0);
        const duree = o.duree || 0.4;
        const porteuse = ctx.createOscillator();
        const modulante = ctx.createOscillator();
        const indice = ctx.createGain();
        const g = ctx.createGain();
        const fm = o.freq * (o.rapport || 2);
        porteuse.frequency.setValueAtTime(o.freq, t);
        modulante.frequency.setValueAtTime(fm, t);
        indice.gain.setValueAtTime(fm * (o.indice || 1), t);
        indice.gain.exponentialRampToValueAtTime(Math.max(0.5, fm * (o.indice || 1) * 0.01), t + (o.eclat || duree * 0.3));
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(o.gain || 0.1, t + (o.attaque || 0.002));
        g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
        modulante.connect(indice).connect(porteuse.frequency);
        porteuse.connect(g).connect(s);
        porteuse.start(t); modulante.start(t);
        porteuse.stop(t + duree + 0.03); modulante.stop(t + duree + 0.03);
    }

    const SONS = [
        {
            id: "tic", nom: "Tic",
            usage: "Le tic d'une touche de clavier : à peine là, pour taper ou cocher",
            fabriquer(ctx, s) {
                clic(ctx, s, { souffle: 5000, q: 1.4, dureeSouffle: 0.014, gainSouffle: 0.16,
                               corps: 2200, duree: 0.022, gain: 0.05 });
            }
        },
        {
            id: "tac", nom: "Tac",
            usage: "Un petit coup de bois, mat et rond, pour un bouton",
            fabriquer(ctx, s) {
                note(ctx, s, { freq: 560, glisse: 440, duree: 0.09, gain: 0.2, attaque: 0.0015 });
                note(ctx, s, { freq: 1680, duree: 0.035, gain: 0.035, attaque: 0.001 });
                bruit(ctx, s, { duree: 0.008, filtre: "lowpass", freq: 2500, q: 0.7, gain: 0.12 });
            }
        },
        {
            id: "bascule", nom: "Bascule",
            usage: "Un interrupteur qui s'enclenche : deux clics serrés, pour un oui / non",
            fabriquer(ctx, s) {
                clic(ctx, s, { souffle: 2600, q: 1.6, dureeSouffle: 0.01, gainSouffle: 0.13, corps: 950, duree: 0.02, gain: 0.05 });
                clic(ctx, s, { debut: 0.05, souffle: 3800, q: 1.6, dureeSouffle: 0.009, gainSouffle: 0.09,
                               corps: 1400, duree: 0.018, gain: 0.035 });
            }
        },
        {
            id: "pop", nom: "Pop",
            usage: "Une bulle qui éclate, ronde et brève, pour ouvrir une fenêtre",
            fabriquer(ctx, s) { note(ctx, s, { freq: 1100, glisse: 300, duree: 0.07, gain: 0.22, attaque: 0.0015, passeBas: 3000 }); }
        },
        {
            id: "goutte", nom: "Goutte",
            usage: "Un « plic » qui remonte, comme une goutte d'eau, pour une petite réussite",
            fabriquer(ctx, s) { note(ctx, s, { freq: 1250, glisse: 2300, duree: 0.06, gain: 0.16, attaque: 0.002 }); }
        },
        {
            id: "tinte", nom: "Tinte",
            usage: "Un tintement de métal, net et court, pour une alerte discrète",
            fabriquer(ctx, s) {
                note(ctx, s, { freq: 2349, duree: 0.16, gain: 0.09, attaque: 0.001 });
                note(ctx, s, { freq: 2349 * 2.76, duree: 0.05, gain: 0.022, attaque: 0.001 });
                note(ctx, s, { freq: 2349 * 0.5, duree: 0.06, gain: 0.03, attaque: 0.001 });
            }
        },
        {
            id: "verre", nom: "Verre",
            usage: "Un verre effleuré d'un ongle : clair, poli, il sonne un instant",
            fabriquer(ctx, s) { clocheFM(ctx, s, { freq: 1760, rapport: 2, indice: 1.1, eclat: 0.1, duree: 0.7, gain: 0.1 }); }
        },
        {
            id: "validation", nom: "Validation",
            usage: "Deux notes qui montent : c'est fait, c'est bon",
            fabriquer(ctx, s) {
                clocheFM(ctx, s, { freq: 1046.5, rapport: 2, indice: 0.8, eclat: 0.06, duree: 0.24, gain: 0.085 });
                clocheFM(ctx, s, { debut: 0.085, freq: 1568, rapport: 2, indice: 0.8, eclat: 0.08, duree: 0.48, gain: 0.095 });
            }
        },
        {
            id: "retour", nom: "Retour",
            usage: "Deux notes qui redescendent, à mi-voix : on referme, on revient",
            fabriquer(ctx, s) {
                clocheFM(ctx, s, { freq: 1318.5, rapport: 2, indice: 0.5, eclat: 0.05, duree: 0.16, gain: 0.07 });
                clocheFM(ctx, s, { debut: 0.075, freq: 987.8, rapport: 2, indice: 0.5, eclat: 0.06, duree: 0.28, gain: 0.07 });
            }
        },
        {
            id: "envoi", nom: "Envoi",
            usage: "Un souffle qui file vers l'aigu : un message qui part",
            fabriquer(ctx, s) {
                bruit(ctx, s, { duree: 0.3, filtre: "bandpass", q: 1.8, balayage: [900, 5500], gain: 0.25, forme: "cloche" });
            }
        }
    ];

    // --- LE JOUEUR ---------------------------------------------------------
    //  Safari n'ouvre le son qu'après un geste : le contexte naît (ou se
    //  réveille) au premier toucher — ici, le bouton lui-même en est un.
    let contexte = null;
    function audio() {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        if (!contexte) { try { contexte = new Ctx(); } catch (e) { return null; } }
        if (contexte.state === "suspended") contexte.resume().catch(() => {});
        return contexte;
    }

    // --- LE LIVRE (v690) ---------------------------------------------------
    // Les prises de papier et de cuir partagent un seul MP3. Chaque case
    // inclut une marge silencieuse de part et d'autre pour la découpe.
    const prisesLivre = {
        "page-prise": { depart: 0, pas: 310, titre: "Prise du coin",
            noms: ["Coin froissé", "Contact léger", "Bord soulevé", "Effleurement", "Doigt glissé", "Friction douce"] },
        "page-pli": { depart: 1860, pas: 520, titre: "Pli de la feuille",
            noms: ["Pli souple", "Papier de soie", "Arche légère", "Frémissement", "Pli discret", "Fibre tendue"] },
        "page-tourne": { depart: 4980, pas: 510, titre: "Retombée",
            noms: ["Bord flottant", "Pose feutrée", "Voile de papier", "Glissement", "Pose brève", "Dernier souffle"] },
        "pages-defilent": { depart: 8040, pas: 670, titre: "Feuilletage rapide",
            noms: ["Éventail", "Au pouce", "En cascade"] },
        "livre-ouverture": { depart: 10050, pas: 1450, titre: "Ouverture de la couverture",
            noms: ["Cuir souple", "Vieux cuir"] }
    };
    function plageLivre(id, index) {
        const { depart, pas } = prisesLivre[id];
        return { debut: (depart + index * pas + 10) / 1000, duree: (pas - 20) / 1000 };
    }
    const echantillons = {};
    window.ECHANTILLONS_FABRIQUE = echantillons;
    window.echantillonPret = id => !!echantillons[id];

    // Décoder pendant le chargement, sans démarrer le son avant le premier
    // toucher. Si le navigateur l'exige, terminer avec le contexte du jeu.
    const fichierLivre = typeof fetch === "function" && fetch("audio/livre-692.mp3")
        .then(r => {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.arrayBuffer();
        }).catch(e => { console.warn("Ivalis : bruitages du livre indisponibles", e); return null; });
    let decodageLivre;
    function preparerLivre(ctx) {
        if (!decodageLivre && fichierLivre) {
            decodageLivre = fichierLivre.then(octets => {
                if (!octets) return null;
                return new Promise((ok, echec) => ctx.decodeAudioData(octets.slice(0), ok, echec));
            }).then(b => {
                if (b) for (const id of Object.keys(prisesLivre)) echantillons[id] = b;
                return b;
            }).catch(e => {
                if (ctx !== contexte) decodageLivre = null;
                else console.warn("Ivalis : décodage du livre impossible", e);
                return null;
            });
        }
        return decodageLivre;
    }
    const HorsLigne = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (HorsLigne) {
        try { preparerLivre(new HorsLigne(1, 1, 48000)); } catch (e) { /* premier geste */ }
    }

    // Un tirage sans remise par bruit, sans répétition à la jonction de
    // deux séries. Le coin, le pli et la pose varient indépendamment.
    const tirages = {};
    function choisirPrise(id, nombre) {
        const serie = tirages[id] || (tirages[id] = { reste: [], dernier: -1 });
        if (!serie.reste.length) {
            serie.reste = Array.from({ length: nombre }, (_, i) => i);
            // On n'ouvre souvent la couverture qu'une fois par chargement.
            if (id === "livre-ouverture") {
                try { serie.dernier = Number(sessionStorage.getItem("ivalis_derniere_reliure") ?? -1); } catch (e) {}
            }
        }
        const eviter = serie.reste.length === nombre && serie.dernier >= 0 && serie.dernier < nombre;
        let i = Math.floor(Math.random() * (serie.reste.length - (eviter ? 1 : 0)));
        if (eviter && i >= serie.dernier) i++;
        serie.dernier = serie.reste.splice(i, 1)[0];
        if (id === "livre-ouverture") {
            try { sessionStorage.setItem("ivalis_derniere_reliure", String(serie.dernier)); } catch (e) {}
        }
        return serie.dernier;
    }
    let pliEnCours;
    function jouerPapier(ctx, sortie, id) {
        const t = ctx.currentTime;
        function lire(b) {
            const retard = Math.max(0, ctx.currentTime - t);
            // Une connexion lente ne doit pas rejouer des gestes déjà passés.
            if (!b || retard > (id === "livre-ouverture" ? .32 : .075) || !volume()) return;
            const index = choisirPrise(id, prisesLivre[id].noms.length);
            const src = ctx.createBufferSource(), gain = ctx.createGain();
            src.buffer = b;
            src.playbackRate.value = id === "livre-ouverture" ? 1 : .98 + Math.random() * .04;
            gain.gain.value = .92 + Math.random() * .08;
            if (retard > .01) {
                const niveau = gain.gain.value;
                gain.gain.setValueAtTime(0, ctx.currentTime);
                gain.gain.linearRampToValueAtTime(niveau, ctx.currentTime + .008);
            }
            src.connect(gain).connect(sortie);
            // Un geste très rapide peut déjà poser la feuille au milieu du pli.
            if (id === "page-tourne" && pliEnCours && pliEnCours.context === ctx) {
                pliEnCours.gain.setTargetAtTime(0, ctx.currentTime, .052);
            }
            if (id === "page-pli") {
                pliEnCours = gain;
                src.onended = () => { if (pliEnCours === gain) pliEnCours = null; };
            }
            const { debut, duree } = plageLivre(id, index);
            src.start(ctx.currentTime, debut + retard, duree - retard);
        }
        if (echantillons[id]) lire(echantillons[id]);
        else if (fichierLivre) preparerLivre(ctx).then(lire);
    }
    // Paramètres → Son. Les écoutes fixes ne changent jamais la série aléatoire du jeu.
    window.SONS_LIVRE = {
        prises: prisesLivre, plage: plageLivre,
        charger() {
            const ctx = audio();
            return ctx && preparerLivre(ctx);
        },
        ecouter(choix, fin) {
            const ctx = audio();
            if (!ctx || !volume()) return null;
            const sortie = ctx.createGain();
            sortie.gain.value = volume();
            sortie.connect(ctx.destination);
            const t = ctx.currentTime;
            const sons = choix.map(({ id, index, decalage }) => {
                const { debut, duree } = plageLivre(id, index);
                const src = ctx.createBufferSource();
                src.buffer = echantillons[id];
                src.connect(sortie);
                src.start(t + decalage, debut, duree);
                return src;
            });
            const dernier = sons[sons.length - 1];
            dernier.onended = () => { sortie.disconnect(); fin(); };
            return () => {
                dernier.onended = () => sortie.disconnect();
                sortie.gain.setTargetAtTime(0, ctx.currentTime, .003);
                sons.forEach(src => src.stop(ctx.currentTime + .016));
            };
        }
    };
    function volume() {
        const r = window.PARAMETRES_AUDIO || { interface: 1, general: 1 };
        const v = (Number(r.interface) || 0) * (Number(r.general) || 0);
        return Math.max(0, Math.min(1, isNaN(v) ? 0 : v));
    }

    window.SONS_FABRIQUE = SONS;

    // LE SON DES MENUS, choisi par Nico dans la Fabrique : la Goutte (« ok,
    // remplace tous les sons menu par la goutte »). Elle joue à chaque clic de
    // bouton (jouerSonClic) et, à mi-volume, au survol des menus et à
    // l'ouverture du chat ou du combat (jouerSonSurvolParchemin, app.js).
    // Avant elle : le ding perle, et avant encore le bruit de parchemin
    // (clik_bouton_aniy88.mp3). Changer de son pour tout le jeu, c'est changer
    // cette seule ligne.
    // (v389) Nico : « quand on clique sur les boutons, surtout au début, ça fait un bruit :
    // enlève ça ». Plus de son au clic des boutons ni au survol des menus (vide = silence) ;
    // remettre "goutte" ici les rendrait.
    window.SON_CLIC_JEU = "";

    // Safari et Chrome n'ouvrent le son qu'après un geste : le contexte se
    // réveille au premier toucher, pour que même un survol sonne ensuite.
    ["pointerdown", "touchend", "keydown"].forEach(ev =>
        window.addEventListener(ev, () => { audio(); }, { capture: true, passive: true }));

    // Jouer un son de la Fabrique, par son rang (1 à 10) ou son identifiant.
    // `facteur` règle le volume par-dessus les réglages du jeu (le survol des
    // menus joue à moitié, comme l'ancien bruit de parchemin).
    window.jouerSonFabrique = function (quel, facteur) {
        const son = typeof quel === "number" ? SONS[quel - 1]
            : SONS.find(x => x.id === quel);
        if (!son) return false;
        const v = volume() * (facteur === undefined ? 1 : Math.max(0, Number(facteur) || 0));
        if (v <= 0) return false;
        const ctx = audio();
        if (!ctx) return false;
        try {
            const sortie = ctx.createGain();
            sortie.gain.value = v;
            sortie.connect(ctx.destination);
            son.fabriquer(ctx, sortie);
            return true;
        } catch (e) {
            console.error("La Fabrique :", e);
            return false;
        }
    };

    // --- LES SONS D'ÉVÉNEMENT ----------------------------------------------
    //  À part des dix clics (ils ne s'affichent pas dans la Fabrique) : la fin
    //  d'un combat et la blessure qui tombe (blessures_ui.js).
    const SONS_EVENEMENTS = {
        // Un gong grave qui résonne longtemps : des partiels inharmoniques,
        // un battement lent, une queue de quatre secondes.
        "gong-blessure"(ctx, s) {
            bruit(ctx, s, { duree: 0.06, freq: 300, q: 1.2, gain: 0.5 });
            [[1, 1, 1], [1.48, 0.55, 0.8], [2.09, 0.4, 0.6], [2.76, 0.22, 0.45], [3.9, 0.1, 0.3]].forEach(([k, part, tenue]) => {
                note(ctx, s, { freq: 82 * k, duree: 4.2 * tenue, gain: 0.32 * part, attaque: 0.01, type: "sine" });
                note(ctx, s, { freq: 82 * k, duree: 4.2 * tenue, gain: 0.16 * part, attaque: 0.02, type: "sine", desaccord: 7 });
            });
            note(ctx, s, { freq: 41, duree: 2.5, gain: 0.25, attaque: 0.02, type: "triangle", passeBas: 200 });
        },
        // La victoire : trois notes qui montent, claires.
        "victoire"(ctx, s) {
            [[523.3, 0], [659.3, 0.16], [784, 0.32], [1046.5, 0.5]].forEach(([f, d], i) =>
                ding(ctx, s, { freq: f, debut: d, duree: i === 3 ? 1.4 : 0.5, force: 1.1, type: "triangle",
                               partiels: [[1, 1, 1], [2, 0.25, 0.6], [3, 0.1, 0.4]] }));
        },
        // La montée de niveau (v256) : une sonnerie de trompette — trois brèves
        // qui montent, puis la tenue, sur l'accord. Deux scies désaccordées
        // passées dans un filtre : le cuivre plutôt que l'orgue.
        "trompette-niveau"(ctx, s) {
            const cuivre = (freq, debut, duree, gain) => {
                note(ctx, s, { freq, debut, duree, gain, type: "sawtooth", attaque: 0.035, passeBas: 2300, desaccord: -6 });
                note(ctx, s, { freq, debut, duree, gain: gain * 0.7, type: "sawtooth", attaque: 0.04, passeBas: 2300, desaccord: 7 });
                note(ctx, s, { freq: freq / 2, debut, duree, gain: gain * 0.35, type: "triangle", attaque: 0.03 });
            };
            [[392, 0, 0.17], [523.25, 0.15, 0.17], [659.25, 0.3, 0.2]].forEach(([f, d, du]) => cuivre(f, d, du, 0.11));
            cuivre(784, 0.48, 1.35, 0.13);
            cuivre(523.25, 0.5, 1.3, 0.06);
            cuivre(659.25, 0.5, 1.3, 0.05);
        },
        // UNE PLUME QUI ENTOURE UN LIEU (v286) : le bec gratte la fibre du
        // parchemin le temps d'une boucle — des accrocs serrés, le filtre qui
        // tourne avec la main, puis la plume se lève.
        "plume-entoure"(ctx, s) {
            const t = ctx.currentTime, duree = 0.62;
            const n = Math.floor(ctx.sampleRate * duree);
            const tampon = ctx.createBuffer(1, n, ctx.sampleRate), d = tampon.getChannelData(0);
            const pas = Math.max(1, Math.round(ctx.sampleRate / 420));
            let accroc = 1;
            for (let i = 0; i < n; i++) {
                const x = i / n;
                if (i % pas === 0) accroc = 0.3 + 0.7 * Math.random();
                const env = Math.min(1, x / 0.05) * (1 - Math.pow(x, 5)) * (0.75 + 0.25 * Math.sin(x * Math.PI * 2.2));
                d[i] = (Math.random() * 2 - 1) * env * accroc;
            }
            const src = ctx.createBufferSource();
            src.buffer = tampon;
            const f = ctx.createBiquadFilter();
            f.type = "bandpass"; f.Q.value = 1.1;
            f.frequency.setValueAtTime(2600, t);
            f.frequency.linearRampToValueAtTime(4300, t + duree * 0.3);
            f.frequency.linearRampToValueAtTime(2900, t + duree * 0.65);
            f.frequency.linearRampToValueAtTime(3800, t + duree);
            const aigu = ctx.createBiquadFilter();
            aigu.type = "highpass"; aigu.frequency.value = 1200;
            const g = ctx.createGain();
            g.gain.value = 0.5;
            src.connect(f).connect(aigu).connect(g).connect(s);
            src.start(t);
            // le frottement, plus sourd, du papier sous la main
            bruit(ctx, s, { duree, filtre: "lowpass", freq: 900, q: 0.7, gain: 0.07, forme: "cloche" });
        },
        // Le cuir, la feuille et la liasse ont des timbres distincts.
        "livre-ouverture"(ctx, s) { jouerPapier(ctx, s, "livre-ouverture"); },
        "page-prise"(ctx, s) { jouerPapier(ctx, s, "page-prise"); },
        "page-pli"(ctx, s) { jouerPapier(ctx, s, "page-pli"); },
        "page-tourne"(ctx, s) { jouerPapier(ctx, s, "page-tourne"); },
        "pages-defilent"(ctx, s) { jouerPapier(ctx, s, "pages-defilent"); },
        // LE RÉCIT DU LIVRE (v300). La plume qui écrit sur le parchemin : un
        // grattement bref (le livre en enchaîne pendant que le texte s'écrit,
        // grimoire_recit.js) — un frottement aigu, granuleux, qui accroche.
        "plume-ecrit"(ctx, s) {
            const t = ctx.currentTime, duree = 0.07 + Math.random() * 0.09;
            const n = Math.floor(ctx.sampleRate * duree);
            const tampon = ctx.createBuffer(1, n, ctx.sampleRate), d = tampon.getChannelData(0);
            let accroche = 0;
            for (let i = 0; i < n; i++) {
                const x = i / n;
                if (Math.random() < 0.01) accroche = 0.5 + Math.random() * 0.5;
                accroche *= 0.985;
                const env = Math.min(1, x / 0.15) * Math.pow(1 - x, 1.2);
                d[i] = (Math.random() * 2 - 1) * env * (0.35 + accroche);
            }
            const src = ctx.createBufferSource();
            src.buffer = tampon;
            const f = ctx.createBiquadFilter();
            f.type = "bandpass"; f.Q.value = 1.6; f.frequency.value = 4200 + Math.random() * 1800;
            const g = ctx.createGain();
            g.gain.value = 0.16;
            src.connect(f).connect(g).connect(s);
            src.start(t);
        },
        // Papier qui prend feu, grondement du foyer et fibres sèches qui éclatent.
        "feuillet-en-flammes"(ctx, s) {
            bruit(ctx, s, { duree: .29, filtre: "bandpass", balayage: [2400, 390], q: .8, gain: .43, forme: "cloche" });
            bruit(ctx, s, { duree: 1.46, filtre: "lowpass", balayage: [520, 160], q: 1.4, gain: .8, forme: "cloche" });
            bruit(ctx, s, { debut: .08, duree: 1.28, filtre: "bandpass", balayage: [820, 1850], q: .8, gain: .18, forme: "cloche" });
            for (let i=0; i<49; i++) {
                const x = Math.random();
                bruit(ctx, s, { debut: .03 + x*1.48, duree: .008 + Math.random()*.045,
                    freq: 1100 + Math.random()*5600, q: .9 + Math.random()*2,
                    gain: (.09 + Math.random()*.33) * (.25 + .75*Math.sin(x*Math.PI)) });
            }
        },
        // LE VENT DES NUAGES (v286) : pendant la traversée entre la carte du
        // monde et une carte régionale. Un souffle grave qui enfle à l'entrée,
        // tient au cœur des nuages, retombe à la sortie ; des rafales le
        // traversent, et un sifflement d'air, très bas, par-dessus.
        "vent-nuages"(ctx, s) {
            const t = ctx.currentTime, duree = 3.4;
            const n = Math.floor(ctx.sampleRate * duree);
            const tampon = ctx.createBuffer(1, n, ctx.sampleRate), d = tampon.getChannelData(0);
            const enveloppe = (x) => {
                const monte = x < 0.34 ? Math.pow(x / 0.34, 1.6) : 1;
                const tombe = x > 0.52 ? Math.pow(1 - (x - 0.52) / 0.48, 1.4) : 1;
                return monte * tombe;
            };
            let brun = 0;
            for (let i = 0; i < n; i++) {
                brun = (brun + 0.02 * (Math.random() * 2 - 1)) / 1.02;       // un bruit « brun » : grave et plein
                d[i] = brun * 3.5 * enveloppe(i / n);
            }
            const src = ctx.createBufferSource();
            src.buffer = tampon;
            const f = ctx.createBiquadFilter();
            f.type = "lowpass"; f.Q.value = 0.9;
            f.frequency.setValueAtTime(380, t);
            for (let k = 1; k <= 13; k++) f.frequency.linearRampToValueAtTime(380 + 1100 * Math.random() * enveloppe(k / 13), t + duree * k / 13);
            const g = ctx.createGain();
            g.gain.value = 0.9;
            src.connect(f).connect(g).connect(s);
            src.start(t);
            // le sifflement de l'air
            const blanc = ctx.createBuffer(1, n, ctx.sampleRate), b = blanc.getChannelData(0);
            for (let i = 0; i < n; i++) b[i] = (Math.random() * 2 - 1) * enveloppe(i / n);
            const src2 = ctx.createBufferSource();
            src2.buffer = blanc;
            const f2 = ctx.createBiquadFilter();
            f2.type = "bandpass"; f2.Q.value = 5;
            f2.frequency.setValueAtTime(520, t);
            f2.frequency.linearRampToValueAtTime(1350, t + duree * 0.42);
            f2.frequency.linearRampToValueAtTime(760, t + duree);
            const g2 = ctx.createGain();
            g2.gain.value = 0.05;
            src2.connect(f2).connect(g2).connect(s);
            src2.start(t);
        },
        // (v401) LE CHAT VOCAL. Une voix arrive : le cor de guerre appelle —
        // une brève (ré), puis la longue, une quinte au-dessus (la), qui enfle
        // et résonne au loin.
        "cor-arrivee"(ctx, s) {
            const bus = echo(ctx, s, 0.3, 0.34, 1300);
            cor(ctx, bus, { freq: 146.83, duree: 0.55, gain: 0.1, eclat: 1250 });
            cor(ctx, bus, { debut: 0.48, freq: 220, duree: 2.1, gain: 0.12, eclat: 1700 });
        },
        // Une voix s'en va : le même cor, plus loin et plus sourd, qui sonne la
        // retraite — il descend (sol, puis ré) et s'éteint dans l'écho.
        "cor-depart"(ctx, s) {
            const bus = echo(ctx, s, 0.38, 0.32, 850);
            cor(ctx, bus, { freq: 196, duree: 0.6, gain: 0.065, eclat: 800 });
            cor(ctx, bus, { debut: 0.52, freq: 146.83, duree: 1.7, gain: 0.075, eclat: 620 });
        },
        // La défaite : deux notes graves qui descendent, étouffées.
        "defaite"(ctx, s) {
            ding(ctx, s, { freq: 220, duree: 1.2, force: 1.3, clic: false, passeBas: 900, type: "triangle" });
            ding(ctx, s, { freq: 164.8, debut: 0.45, duree: 2.6, force: 1.4, clic: false, passeBas: 700, type: "triangle",
                           partiels: [[1, 1, 1], [1.5, 0.3, 0.7], [2, 0.15, 0.5]] });
        }
    };
    window.SONS_EVENEMENTS = SONS_EVENEMENTS;
    // Jouer une fabrication au volume du jeu (« Interface » × « Général »).
    function jouerFabrication(fabriquer, facteur, quoi) {
        const v = volume() * (facteur === undefined ? 1 : Math.max(0, Number(facteur) || 0));
        if (v <= 0) return false;
        const ctx = audio();
        if (!ctx) return false;
        try {
            const sortie = ctx.createGain();
            sortie.gain.value = v;
            sortie.connect(ctx.destination);
            fabriquer(ctx, sortie);
            return true;
        } catch (e) {
            console.error("La Fabrique (" + quoi + ") :", e);
            return false;
        }
    }
    window.jouerSonEvenement = function (id, facteur) {
        const fabriquer = SONS_EVENEMENTS[id];
        return fabriquer ? jouerFabrication(fabriquer, facteur, "événement") : false;
    };

    // --- LES SONS DES ANIMATIONS DE COMBAT ----------------------------------
    //  Joués par animations_combat.js, au moment exact où l'animation les
    //  demande : le souffle de la lame à l'élan, l'impact au contact, le feu
    //  qui part puis qui explose. Brefs, et sous le volume des clics.
    const SONS_COMBAT = {
        // Une lame qui fend l'air : un souffle filtré qui balaie vers l'aigu.
        "lame-souffle"(ctx, s) { bruit(ctx, s, { duree: 0.24, filtre: "bandpass", q: 1.4, balayage: [500, 3200], gain: 0.45, forme: "cloche" }); },
        // L'acier qui mord : un claquement, deux harmoniques métalliques, un coup sourd.
        "lame-impact"(ctx, s) {
            bruit(ctx, s, { duree: 0.04, freq: 3200, q: 1.5, gain: 0.5 });
            note(ctx, s, { freq: 1870, duree: 0.28, gain: 0.07, type: "triangle", attaque: 0.002 });
            note(ctx, s, { freq: 2790, duree: 0.18, gain: 0.04, type: "triangle", attaque: 0.002 });
            note(ctx, s, { freq: 140, glisse: 70, duree: 0.16, gain: 0.3, attaque: 0.003 });
        },
        // Un coup encaissé : un choc grave et mat.
        "coup-sourd"(ctx, s) {
            note(ctx, s, { freq: 110, glisse: 48, duree: 0.28, gain: 0.5, attaque: 0.003 });
            bruit(ctx, s, { duree: 0.09, filtre: "lowpass", freq: 700, q: 0.7, gain: 0.5 });
        },
        // Un soin : un arpège clair qui monte, puis un scintillement.
        "soin"(ctx, s) {
            [659, 880, 1109, 1319].forEach((f, i) => note(ctx, s, { freq: f, debut: i * 0.09, duree: 0.6, gain: 0.07, attaque: 0.02 }));
            note(ctx, s, { freq: 2637, debut: 0.36, duree: 0.7, gain: 0.025, attaque: 0.04 });
        },
        // Un bouclier : un bourdon cristallin qui ondule, puis s'éteint.
        "bouclier"(ctx, s) {
            note(ctx, s, { freq: 523, duree: 1.4, gain: 0.08, attaque: 0.08 });
            note(ctx, s, { freq: 523, duree: 1.4, gain: 0.08, attaque: 0.08, desaccord: 14 });
            note(ctx, s, { freq: 1568, duree: 0.9, gain: 0.025, attaque: 0.06 });
            bruit(ctx, s, { duree: 0.5, filtre: "highpass", freq: 6000, q: 0.5, gain: 0.05, forme: "cloche" });
        },
        // Le feu qui part : un souffle grave qui enfle, et des crépitements.
        "feu-lancer"(ctx, s) {
            bruit(ctx, s, { duree: 0.55, filtre: "bandpass", q: 0.9, balayage: [250, 1300], gain: 0.4, forme: "cloche" });
            for (let i = 0; i < 6; i++) bruit(ctx, s, { debut: 0.08 + i * 0.07, duree: 0.015, freq: 2600, q: 3, gain: 0.25 });
        },
        // L'explosion : un grondement qui retombe, un souffle qui se ferme.
        // L'EXPLOSION DE FLAMME (Nico : « sans bruit de métal ») : le souffle qui
        // éclate, sourd, puis le feu qui ronfle et crépite en retombant.
        "feu-explosion"(ctx, s) {
            bruit(ctx, s, { duree: 0.18, filtre: "lowpass", freq: 260, q: 0.8, gain: 0.8 });
            bruit(ctx, s, { duree: 0.7, filtre: "lowpass", q: 0.7, balayage: [2400, 160], gain: 0.55 });
            bruit(ctx, s, { debut: 0.05, duree: 0.8, filtre: "bandpass", q: 0.8, balayage: [900, 300], gain: 0.25, forme: "cloche" });
            for (let i = 0; i < 9; i++) bruit(ctx, s, { debut: 0.08 + au(0, 0.6), duree: au(0.008, 0.02), filtre: "highpass", freq: au(1800, 3800), q: 1, gain: au(0.08, 0.2) });
        },
        // LA FLAMME QUI VOLE (« le bruit d'une flamme tout le long du chemin ») :
        // un ronflement qui souffle et crépite, un peu moins d'une seconde.
        "feu-vol"(ctx, s) {
            bruit(ctx, s, { duree: 0.95, filtre: "lowpass", freq: 600, q: 0.8, gain: 0.32, forme: "cloche" });
            bruit(ctx, s, { duree: 0.95, filtre: "bandpass", q: 0.7, balayage: [500, 1500], gain: 0.16, forme: "cloche" });
            for (let i = 0; i < 12; i++) bruit(ctx, s, { debut: au(0, 0.85), duree: au(0.006, 0.018), filtre: "highpass", freq: au(1800, 4200), q: 1, gain: au(0.06, 0.16) });
        },
        // Une esquive : un sifflement bref qui retombe.
        "esquive"(ctx, s) { bruit(ctx, s, { duree: 0.2, filtre: "bandpass", q: 2, balayage: [2800, 700], gain: 0.4, forme: "cloche" }); },
        // Le givre qui se forme : un tintement de verre et un froissement aigu.
        "gel-lancer"(ctx, s) {
            [2093, 2637, 3136].forEach((f, i) => note(ctx, s, { freq: f, debut: i * 0.05, duree: 0.3, gain: 0.035, attaque: 0.005 }));
            bruit(ctx, s, { duree: 0.35, filtre: "highpass", freq: 5000, q: 0.6, gain: 0.12, forme: "cloche" });
        },
        // La glace qui saisit : des éclats de cristal et un craquement.
        "glace-impact"(ctx, s) {
            bruit(ctx, s, { duree: 0.08, filtre: "highpass", freq: 3500, q: 0.8, gain: 0.35 });
            [3520, 2960, 3950, 2490, 4430].forEach((f, i) => note(ctx, s, { freq: f, debut: i * 0.035, duree: 0.22, gain: 0.03, attaque: 0.002, type: "triangle" }));
        },
        // La fiole qui part : un « fouit » qui monte.
        "poison-lancer"(ctx, s) {
            bruit(ctx, s, { duree: 0.18, filtre: "bandpass", q: 2.5, balayage: [600, 1800], gain: 0.3, forme: "cloche" });
            note(ctx, s, { freq: 300, glisse: 620, duree: 0.2, gain: 0.08, attaque: 0.01 });
        },
        // Les bulles toxiques : de petits éclatements qui montent.
        "poison-bulles"(ctx, s) {
            [0, 0.12, 0.2, 0.34, 0.45, 0.6, 0.72].forEach((t, i) =>
                note(ctx, s, { freq: 380 + (i % 3) * 140, glisse: 700 + (i % 3) * 200, debut: t, duree: 0.07, gain: 0.1, attaque: 0.004 }));
        },
        // Le critique qui se prépare : un son qui monte, plein d'or.
        "critique-charge"(ctx, s) {
            note(ctx, s, { freq: 392, glisse: 1175, duree: 0.38, gain: 0.08, attaque: 0.02, type: "triangle" });
            note(ctx, s, { freq: 784, glisse: 2349, duree: 0.38, gain: 0.03, attaque: 0.02 });
        },
        // Le critique qui frappe : un choc lourd et une cloche éclatante.
        "critique-impact"(ctx, s) {
            note(ctx, s, { freq: 90, glisse: 40, duree: 0.45, gain: 0.55, attaque: 0.003 });
            bruit(ctx, s, { duree: 0.06, freq: 2500, q: 1, gain: 0.5 });
            [1568, 2093, 3136].forEach((f, i) => note(ctx, s, { freq: f, debut: 0.01, duree: 0.7 - i * 0.15, gain: 0.06 - i * 0.015, attaque: 0.003 }));
        },
        // La chute : un choc mat, puis une note qui s'effondre.
        "chute"(ctx, s) {
            note(ctx, s, { freq: 70, duree: 0.3, gain: 0.45, attaque: 0.004 });
            bruit(ctx, s, { duree: 0.12, filtre: "lowpass", freq: 500, q: 0.7, gain: 0.45 });
            note(ctx, s, { freq: 330, glisse: 82, debut: 0.05, duree: 0.7, gain: 0.06, attaque: 0.02, type: "triangle" });
        }
    };
    // --- LES SONS DU CATALOGUE COMPLET (animations_catalogue.js) ------------
    //  Trois petites matières de plus : la crépitation (de minuscules
    //  claquements au hasard : feu, électricité, gravats), les bulles (de
    //  petites notes qui remontent), et les tintements (des éclats de verre ou
    //  de cristal, aigus et brefs).
    const au = (a, b) => a + Math.random() * (b - a);
    function crepiter(ctx, s, o) {
        for (let i = 0; i < (o.n || 10); i++) {
            bruit(ctx, s, { debut: (o.debut || 0) + au(0, o.duree || 0.6), duree: au(0.006, 0.02), filtre: o.filtre || "highpass",
                            freq: au(o.fmin || 1800, o.fmax || 4000), q: 1, gain: au(0.4, 1) * (o.gain || 0.25) });
        }
    }
    function bulles(ctx, s, o) {
        for (let i = 0; i < (o.n || 8); i++) {
            const f = au(o.fmin || 300, o.fmax || 700);
            note(ctx, s, { debut: (o.debut || 0) + au(0, o.duree || 0.7), freq: f, glisse: f * au(1.5, 2.2), duree: au(0.05, 0.09),
                           gain: o.gain || 0.08, attaque: 0.004 });
        }
    }
    function tintements(ctx, s, o) {
        for (let i = 0; i < (o.n || 6); i++) {
            note(ctx, s, { debut: (o.debut || 0) + i * (o.pas || 0.035) + au(0, 0.015), freq: au(o.fmin || 2500, o.fmax || 5000),
                           duree: au(0.12, o.tenue || 0.3), gain: o.gain || 0.03, attaque: 0.002, type: "triangle" });
        }
    }
    function pas(ctx, s, o) {
        const d = o.debut || 0;
        bruit(ctx, s, { debut: d, duree: o.duree || 0.07, filtre: "lowpass", freq: o.grain || 650, q: 0.7, gain: o.gain || 0.3 });
        note(ctx, s, { debut: d, freq: o.corps || 95, glisse: (o.corps || 95) * 0.7, duree: (o.duree || 0.07) * 1.2, gain: (o.gain || 0.3) * 0.6, attaque: 0.003 });
    }
    function souffle(ctx, s, o) {
        bruit(ctx, s, { debut: o.debut || 0, duree: o.duree || 0.3, filtre: "bandpass", q: o.q || 1.4, balayage: o.balayage,
                        gain: o.gain || 0.3, forme: "cloche" });
    }
    Object.assign(SONS_COMBAT, {
        // — DÉPLACEMENTS —
        "pas"(ctx, s) { pas(ctx, s, {}); },
        "pas-lourd"(ctx, s) {
            pas(ctx, s, { duree: 0.13, grain: 380, corps: 62, gain: 0.42 });
            bruit(ctx, s, { debut: 0.02, duree: 0.09, freq: 2500, q: 0.8, gain: 0.07 });
        },
        "pas-givre"(ctx, s) {
            pas(ctx, s, { duree: 0.06, gain: 0.22 });
            for (let i = 0; i < 5; i++) bruit(ctx, s, { debut: i * 0.013, duree: 0.012, filtre: "highpass", freq: 3200, q: 0.8, gain: 0.18 });
            note(ctx, s, { debut: 0.02, freq: 2637, duree: 0.09, gain: 0.02, attaque: 0.002, type: "triangle" });
        },
        "pas-leger"(ctx, s) { pas(ctx, s, { duree: 0.045, grain: 1500, corps: 160, gain: 0.18 }); },
        // UN PAS SUR UN SOL D'HERBE ET DE TERRE (Nico : « un bruit de pas sur un
        // sol herbeux, terre plutôt ») : la terre qui reçoit le pied, mate et
        // feutrée, l'herbe froissée par-dessus, et quelques brins qui craquent.
        "pas-herbe"(ctx, s) {
            bruit(ctx, s, { duree: 0.09, filtre: "lowpass", freq: 320, q: 0.6, gain: 0.34 });
            note(ctx, s, { freq: 88, glisse: 60, duree: 0.08, gain: 0.12, attaque: 0.004 });
            bruit(ctx, s, { debut: 0.005, duree: 0.14, filtre: "bandpass", freq: 2600, q: 0.9, gain: 0.1, forme: "cloche" });
            for (let i = 0; i < 4; i++) bruit(ctx, s, { debut: au(0.01, 0.1), duree: au(0.004, 0.01), filtre: "highpass", freq: au(3500, 5500), q: 1, gain: au(0.04, 0.08) });
        },
        // UN PAS SUR LA GLACE (Nico : « un craquement de glace ») : le pied qui
        // pèse, la croûte qui cède d'un coup sec, puis les fêlures qui
        // courent, et le grincement du gel.
        "pas-glace"(ctx, s) {
            bruit(ctx, s, { duree: 0.07, filtre: "lowpass", freq: 420, q: 0.6, gain: 0.22 });
            bruit(ctx, s, { debut: 0.01, duree: 0.025, filtre: "highpass", freq: 2200, q: 0.8, gain: 0.3 });
            let t = 0.02;
            for (let i = 0; i < 6; i++) {
                bruit(ctx, s, { debut: t, duree: au(0.006, 0.014), filtre: "bandpass", freq: au(1400, 4200), q: 2, gain: au(0.12, 0.22) });
                t += au(0.012, 0.026);
            }
            note(ctx, s, { debut: 0.015, freq: 1300, glisse: 760, duree: 0.12, gain: 0.025, attaque: 0.002, type: "triangle" });
        },
        "course"(ctx, s) { for (let i = 0; i < 4; i++) pas(ctx, s, { debut: i * 0.09, duree: 0.045, grain: 1300, corps: 150, gain: 0.2 }); },
        "bond-envol"(ctx, s) {
            souffle(ctx, s, { duree: 0.3, balayage: [400, 1800], gain: 0.3 });
            note(ctx, s, { freq: 180, glisse: 260, duree: 0.22, gain: 0.06, attaque: 0.02 });
        },
        "reception"(ctx, s) {
            note(ctx, s, { freq: 75, glisse: 45, duree: 0.26, gain: 0.42, attaque: 0.003 });
            bruit(ctx, s, { duree: 0.12, filtre: "lowpass", freq: 500, q: 0.7, gain: 0.42 });
        },
        "repli"(ctx, s) {
            souffle(ctx, s, { duree: 0.3, balayage: [2400, 500], gain: 0.32 });
            note(ctx, s, { freq: 520, glisse: 300, duree: 0.25, gain: 0.04, attaque: 0.02 });
        },
        "apparition"(ctx, s) {
            bruit(ctx, s, { duree: 0.4, filtre: "highpass", freq: 4000, q: 0.6, gain: 0.12, forme: "cloche" });
            clocheFM(ctx, s, { freq: 880, rapport: 1.5, indice: 1.5, eclat: 0.2, duree: 0.6, gain: 0.07 });
            note(ctx, s, { freq: 220, glisse: 440, duree: 0.3, gain: 0.06, attaque: 0.02 });
        },
        "illusion"(ctx, s) {
            [1318, 1661, 1976].forEach((f, i) => clocheFM(ctx, s, { debut: i * 0.06, freq: f, rapport: 3.5, indice: 0.7, eclat: 0.3, duree: 0.9, gain: 0.045 }));
            bruit(ctx, s, { duree: 0.7, filtre: "highpass", freq: 6000, q: 0.5, gain: 0.05, forme: "cloche" });
        },
        "deploiement"(ctx, s) {
            pas(ctx, s, { duree: 0.12, grain: 500, corps: 70, gain: 0.35 });
            pas(ctx, s, { debut: 0.18, duree: 0.12, grain: 500, corps: 80, gain: 0.3 });
            ding(ctx, s, { freq: 784, debut: 0.36, duree: 0.5, force: 0.6, clic: false });
        },
        "saignement"(ctx, s) {
            note(ctx, s, { freq: 900, glisse: 1500, duree: 0.05, gain: 0.1, attaque: 0.003 });
            note(ctx, s, { debut: 0.18, freq: 700, glisse: 1100, duree: 0.05, gain: 0.07, attaque: 0.003 });
            bruit(ctx, s, { duree: 0.06, filtre: "lowpass", freq: 800, q: 0.7, gain: 0.15 });
        },
        // — ATTAQUES —
        "dague"(ctx, s) {
            souffle(ctx, s, { duree: 0.12, balayage: [1200, 5000], gain: 0.32 });
            note(ctx, s, { debut: 0.1, freq: 4000, duree: 0.03, gain: 0.04, attaque: 0.001 });
        },
        "lourd-elan"(ctx, s) {
            souffle(ctx, s, { duree: 0.45, balayage: [200, 900], q: 1, gain: 0.42 });
            note(ctx, s, { freq: 70, glisse: 110, duree: 0.4, gain: 0.12, attaque: 0.05 });
        },
        // Le coup lourd qui s'abat : un choc sourd, sans résonance de métal.
        "lourd-impact"(ctx, s) {
            note(ctx, s, { freq: 60, glisse: 35, duree: 0.5, gain: 0.45, attaque: 0.003 });
            bruit(ctx, s, { duree: 0.4, filtre: "lowpass", q: 0.7, balayage: [1800, 150], gain: 0.42 });
        },
        // LA FLÈCHE PART (Nico : « au lancement et à l'arrivée il y a un vieux
        // dong pas joli ») : plus de note, la corde qui se détend d'un coup sec,
        // puis le sifflement de la flèche.
        "tir"(ctx, s) {
            bruit(ctx, s, { duree: 0.04, filtre: "lowpass", freq: 900, q: 0.8, gain: 0.32 });
            bruit(ctx, s, { duree: 0.02, filtre: "bandpass", freq: 2400, q: 2, gain: 0.18 });
            souffle(ctx, s, { debut: 0.03, duree: 0.25, balayage: [3000, 1200], q: 2, gain: 0.18 });
        },
        // L'ARC QUI SE TEND : le bois et la corde qui grincent en montant.
        "arc-tendu"(ctx, s) {
            bruit(ctx, s, { duree: 0.34, filtre: "bandpass", q: 9, balayage: [260, 720], gain: 0.5, forme: "cloche" });
            for (let i = 0; i < 5; i++) bruit(ctx, s, { debut: 0.04 + i * 0.06 + au(0, 0.02), duree: 0.008, filtre: "bandpass", freq: au(500, 900), q: 4, gain: au(0.08, 0.14) });
        },
        // LA FLÈCHE SE PLANTE DANS LA CHAIR : un choc mat et mouillé, sans tinter.
        "fleche-impact"(ctx, s) {
            note(ctx, s, { freq: 150, glisse: 85, duree: 0.1, gain: 0.3, attaque: 0.002 });
            bruit(ctx, s, { duree: 0.09, filtre: "lowpass", freq: 520, q: 0.8, gain: 0.4 });
            bruit(ctx, s, { debut: 0.01, duree: 0.06, filtre: "bandpass", freq: 1300, q: 1.4, gain: 0.14, forme: "cloche" });
        },
        // DES ÉCLAIRS (Nico : « change le son par des éclairs, vire le dong ») :
        // deux claquements secs qui déchirent l'air, le grésillement haché du
        // courant, les étincelles, et un grondement de bruit — aucune note tenue.
        "foudre"(ctx, s) {
            [0, 0.2].forEach(d => {
                bruit(ctx, s, { debut: d, duree: 0.04, filtre: "highpass", freq: 2500, q: 0.7, gain: 0.4 });
                bruit(ctx, s, { debut: d, duree: 0.25, filtre: "bandpass", q: 0.9, balayage: [7000, 900], gain: 0.24 });
            });
            for (let i = 0; i < 8; i++) note(ctx, s, { debut: 0.02 + i * 0.04, freq: 120, duree: 0.025, gain: 0.05, type: "sawtooth", attaque: 0.002, passeBas: 3500 });
            crepiter(ctx, s, { n: 14, duree: 0.5, fmin: 2500, fmax: 7000, gain: 0.24 });
            bruit(ctx, s, { debut: 0.05, duree: 0.7, filtre: "lowpass", freq: 180, q: 0.7, gain: 0.3, forme: "cloche" });
        },
        // LES POINTES DE GLACE (Nico : « des sons de glace ») : elles se forment
        // en craquant et en tintant, filent en sifflant, se plantent et éclatent.
        "glace-formation"(ctx, s) {
            for (let i = 0; i < 7; i++) bruit(ctx, s, { debut: i * 0.07 + au(0, 0.02), duree: au(0.01, 0.025), filtre: "bandpass", freq: au(1800, 4200), q: 2.5, gain: au(0.12, 0.22) });
            tintements(ctx, s, { n: 6, fmin: 2600, fmax: 4800, pas: 0.07, gain: 0.03 });
            bruit(ctx, s, { duree: 0.55, filtre: "highpass", freq: 5000, q: 0.6, gain: 0.08, forme: "cloche" });
        },
        "glace-tir"(ctx, s) {
            souffle(ctx, s, { duree: 0.12, balayage: [5000, 2000], q: 2.2, gain: 0.2 });
            note(ctx, s, { freq: 3300, duree: 0.06, gain: 0.02, attaque: 0.002, type: "triangle" });
        },
        "glace-plante"(ctx, s) {
            bruit(ctx, s, { duree: 0.03, filtre: "highpass", freq: 2600, q: 0.8, gain: 0.32 });
            bruit(ctx, s, { duree: 0.06, filtre: "lowpass", freq: 600, q: 0.7, gain: 0.18 });
            tintements(ctx, s, { debut: 0.01, n: 4, fmin: 3000, fmax: 5500, pas: 0.025, gain: 0.025, tenue: 0.18 });
        },
        "givre-rayon"(ctx, s) {
            bruit(ctx, s, { duree: 0.7, filtre: "highpass", freq: 3500, q: 0.6, gain: 0.16, forme: "cloche" });
            tintements(ctx, s, { n: 5, fmin: 2000, fmax: 3300, pas: 0.09, gain: 0.025 });
            note(ctx, s, { freq: 1046, duree: 0.6, gain: 0.035, attaque: 0.05 });
        },
        // Distorsion mentale : un battement sourd, deux voix qui se
        // rapprochent puis divergent. Les deux crêtes suivantes et le choc
        // sont déclenchés par la lecture (ralenti, annulation, cible manquée).
        "mots"(ctx, s) {
            note(ctx, s, { freq: 74, glisse: 139, duree: 0.96, gain: 0.135, attaque: 0.42 });
            note(ctx, s, { freq: 147, glisse: 277, duree: 0.84, type: "triangle", gain: 0.052, attaque: 0.33 });
            bruit(ctx, s, { duree: 0.76, filtre: "bandpass", balayage: [310, 2650], q: 2.4, gain: 0.14, forme: "cloche" });
            SONS_COMBAT["distorsion-onde"](ctx, s);
        },
        "distorsion-onde"(ctx, s) {
            for (const sens of [-1, 1]) {
                note(ctx, s, { freq: 337 + sens * 36, glisse: 154 - sens * 11, duree: 0.39,
                               gain: 0.089, attaque: 0.036, type: "triangle", passeBas: 1650 });
            }
            clocheFM(ctx, s, { freq: 588, rapport: 1.405, indice: 1.7, eclat: 0.14, duree: 0.46, attaque: 0.025, gain: 0.047 });
            bruit(ctx, s, { duree: 0.21, filtre: "bandpass", balayage: [2800, 680], q: 2, gain: 0.14, forme: "cloche" });
        },
        "distorsion-contact"(ctx, s) {
            note(ctx, s, { freq: 173, glisse: 48, duree: 0.55, gain: 0.23, attaque: 0.009 });
            bruit(ctx, s, { duree: 0.25, filtre: "lowpass", balayage: [1800, 130], q: 0.72, gain: 0.28 });
            for (const sens of [-1, 1]) {
                note(ctx, s, { freq: 293, glisse: 294 + sens * 44, duree: 0.79, gain: 0.081, attaque: 0.095 });
                clocheFM(ctx, s, { freq: 882 + sens * 4, rapport: 1.49, indice: 0.6,
                                   eclat: 0.22, duree: 0.86, gain: 0.035, attaque: 0.043 });
            }
        },
        // Ondes psychiques du Studio. Le combat conserve « mots » et ses deux échos.
        "psychique-souffle"(ctx, s) {
            // Inspiration proche, puis deux souffles plus étroits qui se croisent
            // comme un chuchotement sans paroles. Le grave reste au centre.
            souffle(ctx, s, { duree: 0.53, balayage: [260, 1000], q: 1.1, gain: 0.28 });
            souffle(ctx, s, { debut: 0.16, duree: 0.93, balayage: [115, 265], q: 0.75, gain: 0.57 });
            for (const sens of [-1, 1]) {
                const air = ctx.createStereoPanner();
                air.pan.setValueAtTime(sens * 0.7, ctx.currentTime);
                air.pan.linearRampToValueAtTime(-sens * 0.5, ctx.currentTime + 1.15);
                air.connect(s);
                const debut = 0.4 + sens * 0.057;
                souffle(ctx, air, { debut, duree: 0.72, balayage: [460 + sens * 65, 1070], q: 4, gain: 0.29 });
                souffle(ctx, air, { debut, duree: 0.76, balayage: [2350, 1420 + sens * 110], q: 5, gain: 0.13 });
                // Le battement des deux résonances s'accélère à l'approche du choc.
                note(ctx, air, { debut: 0.27, freq: 182 + sens, glisse: 207 + sens * 9,
                                  duree: 1.02, gain: 0.064, attaque: 0.76 });
            }
            souffle(ctx, s, { debut: 0.87, duree: 0.29, balayage: [410, 3200], q: 1.2, gain: 0.19 });
        },
        "psychique-onde"(ctx, s) {
            const hauteur = au(0.87, 1.12);
            souffle(ctx, s, { duree: au(0.16, 0.21), balayage: [1150 * hauteur, 215], q: 2, gain: 0.32 });
            note(ctx, s, { freq: 139 * hauteur, glisse: 72, duree: 0.26, gain: 0.093, attaque: 0.045 });
            souffle(ctx, s, { debut: 0.035, duree: 0.23, balayage: [340, 125], q: 0.9, gain: 0.4 });
        },
        "psychique-impact"(ctx, s) {
            // Choc mat puis retour de la pression, plus diffus et plus lointain.
            bruit(ctx, s, { duree: 0.055, filtre: "lowpass", balayage: [3400, 470], q: 0.65, gain: 0.45 });
            note(ctx, s, { freq: 111, glisse: 47, duree: 0.55, gain: 0.246, attaque: 0.006 });
            note(ctx, s, { freq: 212, glisse: 133, duree: 0.31, gain: 0.082, attaque: 0.009 });
            bruit(ctx, s, { duree: 0.49, filtre: "lowpass", balayage: [950, 135], q: 0.78, gain: 0.5 });
            for (const sens of [-1, 1]) {
                const retour = ctx.createStereoPanner();
                retour.pan.value = sens * 0.63;
                retour.connect(s);
                note(ctx, retour, { debut: 0.018, freq: 425 + sens * 5, glisse: 396 + sens * 2,
                                     duree: 0.8, attaque: 0.055, gain: 0.032 });
                souffle(ctx, retour, { debut: 0.066 + sens * 0.023, duree: 0.69, balayage: [870, 170], q: 3, gain: 0.24 });
                bruit(ctx, retour, { debut: 0.09, duree: 0.75, balayage: [2200, 680], q: 2, gain: 0.09 });
            }
        },
        // Le murmure de l'Oracle reste propre à sa compétence de classe.
        "oracle-arcane"(ctx, s) {
            let t = 0;
            for (let i = 0; i < 9; i++) {
                const d = au(0.06, 0.15);
                bruit(ctx, s, { debut: t, duree: d, filtre: "bandpass", freq: au(4800, 7600), q: au(2.5, 4), gain: au(0.28, 0.42), forme: "cloche" });
                if (i % 3 === 1) bruit(ctx, s, { debut: t + d * 0.6, duree: d * 0.8, filtre: "bandpass", freq: au(900, 1500), q: 1.2, gain: 0.08, forme: "cloche" });
                t += d + au(0.015, 0.05);
            }
        },
        // LA LUMIÈRE (Nico : « change complètement le son ») : un rayon qui
        // s'allume en montant — un souffle clair qui s'ouvre vers l'aigu, un
        // bourdon lumineux qui ondule, et des scintillements à l'arrivée.
        "lumiere"(ctx, s) {
            bruit(ctx, s, { duree: 0.6, filtre: "bandpass", q: 1.6, balayage: [700, 7000], gain: 0.22, forme: "cloche" });
            note(ctx, s, { freq: 660, glisse: 990, duree: 0.85, gain: 0.05, type: "triangle", attaque: 0.15 });
            note(ctx, s, { freq: 663, glisse: 995, duree: 0.85, gain: 0.04, type: "triangle", attaque: 0.15, desaccord: 12 });
            tintements(ctx, s, { debut: 0.45, n: 6, fmin: 3500, fmax: 6500, pas: 0.05, gain: 0.025 });
        },
        "zone-explosion"(ctx, s) {
            bruit(ctx, s, { duree: 1.0, filtre: "lowpass", q: 0.7, balayage: [3000, 120], gain: 0.55 });
            note(ctx, s, { freq: 55, glisse: 30, duree: 0.9, gain: 0.4, attaque: 0.004 });
            crepiter(ctx, s, { debut: 0.05, n: 8, duree: 0.6, gain: 0.18 });
        },
        "marque"(ctx, s) {
            note(ctx, s, { freq: 196, duree: 0.6, gain: 0.1, type: "triangle", attaque: 0.01 });
            note(ctx, s, { freq: 196, duree: 0.6, gain: 0.08, type: "triangle", attaque: 0.01, desaccord: 25 });
            clocheFM(ctx, s, { freq: 392, rapport: 1.41, indice: 1, eclat: 0.2, duree: 0.5, gain: 0.05 });
            bruit(ctx, s, { duree: 0.08, filtre: "lowpass", freq: 600, q: 0.7, gain: 0.2 });
        },
        "griffe"(ctx, s) { [0, 0.07, 0.14].forEach(d => souffle(ctx, s, { debut: d, duree: 0.08, balayage: [3000, 1200], q: 1.6, gain: 0.3 })); },
        "zombie"(ctx, s) {
            note(ctx, s, { freq: 98, glisse: 82, duree: 0.9, gain: 0.08, type: "sawtooth", passeBas: 600, attaque: 0.08 });
            note(ctx, s, { freq: 147, glisse: 130, duree: 0.8, gain: 0.05, type: "sawtooth", passeBas: 700, attaque: 0.1, desaccord: 15 });
            bruit(ctx, s, { duree: 0.9, filtre: "lowpass", freq: 400, q: 0.7, gain: 0.12, forme: "cloche" });
        },
        "pioche"(ctx, s) {
            bruit(ctx, s, { duree: 0.05, freq: 2200, q: 3, gain: 0.45 });
            note(ctx, s, { freq: 1900, duree: 0.12, gain: 0.07, type: "triangle", attaque: 0.001 });
            note(ctx, s, { freq: 240, duree: 0.08, gain: 0.2, attaque: 0.002 });
            bruit(ctx, s, { debut: 0.02, duree: 0.1, filtre: "highpass", freq: 4000, q: 0.7, gain: 0.12 });
        },
        "echec"(ctx, s) {
            souffle(ctx, s, { duree: 0.5, balayage: [3000, 300], q: 1, gain: 0.22 });
            note(ctx, s, { freq: 600, glisse: 150, duree: 0.45, gain: 0.08, attaque: 0.01 });
        },
        "refus"(ctx, s) {
            note(ctx, s, { freq: 196, duree: 0.11, gain: 0.06, type: "square", passeBas: 800, attaque: 0.004 });
            note(ctx, s, { debut: 0.15, freq: 185, duree: 0.13, gain: 0.06, type: "square", passeBas: 800, attaque: 0.004 });
        },
        "confusion"(ctx, s) {
            [[600, 900], [900, 550], [550, 820]].forEach(([a, b], i) =>
                note(ctx, s, { debut: i * 0.17, freq: a, glisse: b, duree: 0.18, gain: 0.07, type: "triangle", attaque: 0.01 }));
            note(ctx, s, { freq: 450, glisse: 700, duree: 0.5, gain: 0.03, desaccord: 20, attaque: 0.05 });
        },
        // — IMPACTS ET DÉFENSES —
        // L'ENTAILLE DE CHAIR (Nico : « pour le coup reçu, un son d'entaille de
        // chair, pas un ding ») : la lame qui tranche, mouillée, et le choc sourd
        // du corps — aucune résonance de métal.
        "entaille-chair"(ctx, s) {
            bruit(ctx, s, { duree: 0.09, filtre: "bandpass", q: 1.3, balayage: [2600, 800], gain: 0.42 });
            bruit(ctx, s, { debut: 0.015, duree: 0.13, filtre: "lowpass", freq: 420, q: 0.9, gain: 0.32 });
            note(ctx, s, { freq: 115, glisse: 70, duree: 0.12, gain: 0.18, attaque: 0.003 });
            bruit(ctx, s, { debut: 0.04, duree: 0.08, filtre: "bandpass", freq: 900, q: 3, gain: 0.08, forme: "cloche" });
        },
        "coup-physique"(ctx, s) {
            bruit(ctx, s, { duree: 0.06, freq: 1600, q: 1, gain: 0.45 });
            note(ctx, s, { freq: 140, glisse: 70, duree: 0.18, gain: 0.35, attaque: 0.002 });
        },
        "impact-magique"(ctx, s) {
            note(ctx, s, { freq: 880, glisse: 220, duree: 0.35, gain: 0.1, attaque: 0.003 });
            clocheFM(ctx, s, { freq: 659, rapport: 2.5, indice: 2, eclat: 0.15, duree: 0.5, gain: 0.06 });
            bruit(ctx, s, { duree: 0.3, filtre: "highpass", freq: 5000, q: 0.6, gain: 0.08, forme: "cloche" });
        },
        "impact-brut"(ctx, s) {
            note(ctx, s, { freq: 80, glisse: 50, duree: 0.35, gain: 0.45, attaque: 0.003 });
            bruit(ctx, s, { duree: 0.12, filtre: "lowpass", freq: 300, q: 0.7, gain: 0.45 });
        },
        "chiffre"(ctx, s) {
            note(ctx, s, { freq: 500, glisse: 1200, duree: 0.09, gain: 0.14, attaque: 0.002 });
            note(ctx, s, { debut: 0.08, freq: 1568, duree: 0.2, gain: 0.04, attaque: 0.003 });
        },
        "parade"(ctx, s) {
            bruit(ctx, s, { duree: 0.03, filtre: "highpass", freq: 2500, q: 0.7, gain: 0.42 });
            [[1180, 0.5, 0.08], [1770, 0.35, 0.05], [2650, 0.25, 0.035]].forEach(([f, d, g]) =>
                note(ctx, s, { freq: f, duree: d, gain: g, type: "triangle", attaque: 0.001 }));
            note(ctx, s, { freq: 300, duree: 0.1, gain: 0.15, attaque: 0.002 });
        },
        "absorption"(ctx, s) {
            note(ctx, s, { freq: 300, glisse: 900, duree: 0.4, gain: 0.07, attaque: 0.03 });
            souffle(ctx, s, { duree: 0.4, balayage: [600, 3000], q: 1, gain: 0.12 });
            clocheFM(ctx, s, { debut: 0.35, freq: 1318.5, rapport: 2, indice: 0.8, eclat: 0.1, duree: 0.45, gain: 0.05 });
        },
        "resiste"(ctx, s) {
            note(ctx, s, { freq: 220, duree: 0.3, gain: 0.12, type: "triangle", attaque: 0.003 });
            clocheFM(ctx, s, { freq: 440, rapport: 1, indice: 0.5, eclat: 0.1, duree: 0.5, gain: 0.06 });
            bruit(ctx, s, { duree: 0.05, filtre: "lowpass", freq: 900, q: 0.7, gain: 0.2 });
        },
        "bouclier-impact"(ctx, s) {
            note(ctx, s, { freq: 523, duree: 0.5, gain: 0.08, attaque: 0.003 });
            note(ctx, s, { freq: 523, duree: 0.5, gain: 0.08, attaque: 0.003, desaccord: 18 });
            bruit(ctx, s, { duree: 0.06, filtre: "highpass", freq: 3000, q: 0.7, gain: 0.22 });
            note(ctx, s, { freq: 180, duree: 0.12, gain: 0.18, attaque: 0.002 });
        },
        "bris-verre"(ctx, s) {
            bruit(ctx, s, { duree: 0.4, filtre: "highpass", freq: 3500, q: 0.7, gain: 0.3 });
            tintements(ctx, s, { n: 9, fmin: 2500, fmax: 5500, pas: 0.03, gain: 0.03 });
            note(ctx, s, { freq: 160, duree: 0.1, gain: 0.15, attaque: 0.002 });
        },
        // — SOINS, PROTECTIONS, ÉNERGIE —
        "soin-tic"(ctx, s) {
            ding(ctx, s, { freq: 1318.5, duree: 0.3, force: 0.55, clic: false });
            note(ctx, s, { debut: 0.05, freq: 2637, duree: 0.25, gain: 0.02, attaque: 0.01 });
        },
        "soin-zone"(ctx, s) {
            [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => note(ctx, s, { debut: i * 0.07, freq: f, duree: 0.8, gain: 0.055, attaque: 0.02 }));
            bruit(ctx, s, { debut: 0.3, duree: 0.6, filtre: "highpass", freq: 6000, q: 0.5, gain: 0.05, forme: "cloche" });
        },
        "purification"(ctx, s) {
            souffle(ctx, s, { duree: 0.6, balayage: [2000, 9000], q: 1, gain: 0.12 });
            [1568, 2093, 2637].forEach((f, i) => note(ctx, s, { debut: 0.1 + i * 0.08, freq: f, duree: 0.4, gain: 0.045, attaque: 0.01 }));
        },
        "benediction"(ctx, s) {
            [[523.3, 0.05], [659.3, 0.05], [784, 0.05], [1046.5, 0.03]].forEach(([f, g]) =>
                note(ctx, s, { freq: f, duree: 1.0, gain: g, attaque: 0.12 }));
        },
        "repos"(ctx, s) {
            note(ctx, s, { freq: 220, glisse: 330, duree: 1.2, gain: 0.08, attaque: 0.2 });
            note(ctx, s, { freq: 330, glisse: 495, duree: 1.1, gain: 0.05, attaque: 0.25 });
            bruit(ctx, s, { duree: 1.0, filtre: "lowpass", freq: 900, q: 0.6, gain: 0.05, forme: "cloche" });
        },
        "energie"(ctx, s) {
            note(ctx, s, { freq: 660, glisse: 990, duree: 0.12, gain: 0.08, attaque: 0.004 });
            note(ctx, s, { debut: 0.08, freq: 990, glisse: 1320, duree: 0.14, gain: 0.06, attaque: 0.004 });
        },
        "depense"(ctx, s) {
            note(ctx, s, { freq: 990, glisse: 495, duree: 0.18, gain: 0.08, attaque: 0.004 });
            souffle(ctx, s, { duree: 0.2, balayage: [3000, 800], q: 1.2, gain: 0.06 });
        },
        // — CONTRÔLE —
        "poussee"(ctx, s) {
            souffle(ctx, s, { duree: 0.25, balayage: [500, 2500], gain: 0.3 });
            note(ctx, s, { debut: 0.05, freq: 110, glisse: 60, duree: 0.25, gain: 0.32, attaque: 0.003 });
            bruit(ctx, s, { debut: 0.1, duree: 0.35, filtre: "lowpass", freq: 1200, q: 0.7, gain: 0.12, forme: "cloche" });
        },
        // LE COUP D'AIR QUI ATTIRE (Nico : « fais comme un coup d'air qui attire
        // la cible vers soi ; revois le son en fonction ») : une bourrasque
        // aspirée — un souffle qui s'enfle en montant, son sifflement léger par
        // dessus, un second souffle plus court qui le suit — puis le « pouf »
        // feutré de la cible qui arrive.
        "traction"(ctx, s) {
            bruit(ctx, s, { duree: 0.62, filtre: "bandpass", q: 0.8, balayage: [280, 2300], gain: 0.36, forme: "cloche" });
            bruit(ctx, s, { debut: 0.06, duree: 0.5, filtre: "bandpass", q: 4, balayage: [900, 2800], gain: 0.07, forme: "cloche" });
            note(ctx, s, { debut: 0.08, freq: 520, glisse: 1180, duree: 0.48, gain: 0.018, attaque: 0.18 });
            souffle(ctx, s, { debut: 0.22, duree: 0.34, balayage: [600, 1900], q: 1.1, gain: 0.16 });
            bruit(ctx, s, { debut: 0.6, duree: 0.14, filtre: "lowpass", freq: 520, q: 0.7, gain: 0.24 });
            note(ctx, s, { debut: 0.6, freq: 92, glisse: 62, duree: 0.14, gain: 0.12, attaque: 0.004 });
        },
        "peur"(ctx, s) {
            note(ctx, s, { freq: 110, duree: 1.0, gain: 0.06, type: "sawtooth", passeBas: 700, attaque: 0.08 });
            note(ctx, s, { freq: 116.5, duree: 1.0, gain: 0.06, type: "sawtooth", passeBas: 700, attaque: 0.08 });
            note(ctx, s, { freq: 155, glisse: 140, duree: 0.9, gain: 0.05, type: "triangle", attaque: 0.1 });
            bruit(ctx, s, { duree: 1.0, filtre: "lowpass", freq: 300, q: 0.7, gain: 0.12, forme: "cloche" });
        },
        "provocation"(ctx, s) {
            note(ctx, s, { freq: 196, duree: 0.5, gain: 0.1, type: "sawtooth", passeBas: 1200, attaque: 0.04 });
            note(ctx, s, { freq: 294, duree: 0.5, gain: 0.06, type: "sawtooth", passeBas: 1400, attaque: 0.05 });
            bruit(ctx, s, { duree: 0.4, freq: 800, q: 0.8, gain: 0.1, forme: "cloche" });
        },
        "dissipe"(ctx, s) {
            note(ctx, s, { freq: 523, glisse: 1046, duree: 0.3, gain: 0.07, attaque: 0.01 });
            clocheFM(ctx, s, { debut: 0.2, freq: 1568, rapport: 2, indice: 0.6, eclat: 0.08, duree: 0.4, gain: 0.05 });
            bruit(ctx, s, { debut: 0.15, duree: 0.4, filtre: "highpass", freq: 6000, q: 0.5, gain: 0.05, forme: "cloche" });
        },
        "chaines"(ctx, s) {
            [0, 0.08, 0.17, 0.23].forEach((d, i) => {
                bruit(ctx, s, { debut: d, duree: 0.02, filtre: "highpass", freq: 4000, q: 0.7, gain: 0.25 });
                note(ctx, s, { debut: d, freq: 1600 + i * 170, duree: 0.15, gain: 0.05, type: "triangle", attaque: 0.001 });
            });
            note(ctx, s, { debut: 0.3, freq: 140, duree: 0.2, gain: 0.2, attaque: 0.003 });
        },
        "etourdi"(ctx, s) {
            note(ctx, s, { freq: 300, glisse: 150, duree: 0.15, gain: 0.2, attaque: 0.002 });
            [2093, 2349, 2637, 2349, 2093, 2637].forEach((f, i) =>
                note(ctx, s, { debut: 0.12 + i * 0.1, freq: f, glisse: f * 1.04, duree: 0.12, gain: 0.04, attaque: 0.005 }));
        },
        // — ÉTATS —
        "brule"(ctx, s) {
            crepiter(ctx, s, { n: 12, duree: 0.6, gain: 0.25 });
            bruit(ctx, s, { duree: 0.6, filtre: "lowpass", freq: 800, q: 0.7, gain: 0.15, forme: "cloche" });
        },
        "electrique"(ctx, s) {
            note(ctx, s, { freq: 120, duree: 0.5, gain: 0.06, type: "sawtooth", passeBas: 2500 });
            note(ctx, s, { freq: 180, duree: 0.5, gain: 0.03, type: "square", passeBas: 2000 });
            crepiter(ctx, s, { n: 7, duree: 0.45, fmin: 3000, fmax: 6000, gain: 0.25 });
        },
        "aveugle"(ctx, s) {
            bruit(ctx, s, { duree: 0.8, filtre: "lowpass", q: 0.7, balayage: [2500, 200], gain: 0.25, forme: "cloche" });
            note(ctx, s, { freq: 300, glisse: 120, duree: 0.8, gain: 0.07, attaque: 0.05 });
        },
        // — ZONES —
        "zone-feu"(ctx, s) {
            bruit(ctx, s, { duree: 1.0, filtre: "lowpass", freq: 900, q: 0.7, gain: 0.32, forme: "cloche" });
            crepiter(ctx, s, { n: 10, duree: 0.9, gain: 0.2 });
        },
        "zone-glace"(ctx, s) {
            [1760, 2349, 2794, 3520].forEach((f, i) => note(ctx, s, { debut: i * 0.06, freq: f, duree: 0.4, gain: 0.04, type: "triangle", attaque: 0.003 }));
            bruit(ctx, s, { duree: 0.6, filtre: "highpass", freq: 4500, q: 0.6, gain: 0.1, forme: "cloche" });
        },
        "zone-foudre"(ctx, s) {
            bruit(ctx, s, { duree: 0.04, filtre: "highpass", freq: 2000, q: 0.7, gain: 0.4 });
            note(ctx, s, { freq: 120, duree: 0.7, gain: 0.06, type: "sawtooth", passeBas: 2200 });
            crepiter(ctx, s, { n: 10, duree: 0.7, fmin: 3000, fmax: 6500, gain: 0.22 });
        },
        // ENTRER DANS UNE NAPPE ÉLECTRIQUE (Nico : « fais un bruitage
        // électrique ») : l'arc qui claque, le bourdonnement haché du courant,
        // une note qui grésille en retombant, et les étincelles qui crépitent.
        "decharge"(ctx, s) {
            bruit(ctx, s, { duree: 0.03, filtre: "highpass", freq: 3000, q: 0.7, gain: 0.42 });
            for (let i = 0; i < 9; i++) note(ctx, s, { debut: i * 0.045, freq: 98, duree: 0.03, gain: 0.07, type: "sawtooth", attaque: 0.002, passeBas: 3000 });
            note(ctx, s, { freq: 1800, glisse: 300, duree: 0.25, gain: 0.03, type: "square", attaque: 0.002, passeBas: 4000 });
            crepiter(ctx, s, { n: 14, duree: 0.45, fmin: 2500, fmax: 7000, gain: 0.28 });
        },
        "zone-poison"(ctx, s) {
            bulles(ctx, s, { n: 9, duree: 0.8, gain: 0.08 });
            bruit(ctx, s, { duree: 0.9, filtre: "lowpass", freq: 500, q: 0.7, gain: 0.08, forme: "cloche" });
        },
        // DES CHAUSSE-TRAPPES SEMÉES (v248) : une poignée de fer qui tinte en
        // tombant, chaque pointe sa petite note sèche, et un froissement au sol.
        "zone-pieges"(ctx, s) {
            for (let i = 0; i < 9; i++) {
                const t = au(0, 0.55), f = au(2400, 4200);
                note(ctx, s, { debut: t, freq: f, duree: au(0.05, 0.12), gain: au(0.025, 0.05), type: "triangle", attaque: 0.001 });
                bruit(ctx, s, { debut: t, duree: 0.015, filtre: "highpass", freq: 5000, q: 0.7, gain: au(0.08, 0.16) });
            }
            bruit(ctx, s, { duree: 0.5, filtre: "bandpass", freq: 1800, q: 0.8, gain: 0.06, forme: "cloche" });
        },
        "gravats"(ctx, s) {
            for (let i = 0; i < 10; i++) bruit(ctx, s, { debut: au(0, 0.5), duree: au(0.02, 0.05), freq: au(700, 1500), q: 1.2, gain: au(0.15, 0.3) });
            note(ctx, s, { freq: 80, duree: 0.3, gain: 0.22, attaque: 0.003 });
        },
        // — CLASSES —
        "tenebres"(ctx, s) {
            note(ctx, s, { freq: 73, duree: 0.9, gain: 0.12, type: "sawtooth", passeBas: 400, attaque: 0.06 });
            note(ctx, s, { freq: 77.8, duree: 0.9, gain: 0.1, type: "sawtooth", passeBas: 400, attaque: 0.06 });
            souffle(ctx, s, { duree: 0.7, balayage: [200, 1200], q: 1, gain: 0.2 });
        },
        "charme"(ctx, s) {
            [1046.5, 1318.5, 1568, 2093].forEach((f, i) => note(ctx, s, { debut: i * 0.1, freq: f, duree: 0.35, gain: 0.05, attaque: 0.01, desaccord: 8 }));
            bruit(ctx, s, { debut: 0.2, duree: 0.5, filtre: "highpass", freq: 6000, q: 0.5, gain: 0.04, forme: "cloche" });
        },
        "teleport"(ctx, s) {
            note(ctx, s, { freq: 400, glisse: 1600, duree: 0.35, gain: 0.07, attaque: 0.02 });
            souffle(ctx, s, { duree: 0.35, balayage: [500, 6000], q: 1, gain: 0.18 });
            note(ctx, s, { debut: 0.4, freq: 1600, glisse: 400, duree: 0.35, gain: 0.06, attaque: 0.02 });
            souffle(ctx, s, { debut: 0.4, duree: 0.35, balayage: [6000, 500], q: 1, gain: 0.15 });
        },
        "rempart"(ctx, s) {
            note(ctx, s, { freq: 262, duree: 0.8, gain: 0.09, type: "triangle", attaque: 0.05 });
            note(ctx, s, { freq: 393, duree: 0.8, gain: 0.05, type: "triangle", attaque: 0.06 });
            bruit(ctx, s, { duree: 0.03, filtre: "highpass", freq: 2500, q: 0.7, gain: 0.25 });
            note(ctx, s, { freq: 1180, duree: 0.4, gain: 0.04, type: "triangle", attaque: 0.002 });
        },
        "rupture"(ctx, s) {
            bruit(ctx, s, { duree: 0.04, filtre: "highpass", freq: 3000, q: 0.7, gain: 0.42 });
            note(ctx, s, { freq: 1500, glisse: 600, duree: 0.2, gain: 0.07, type: "triangle", attaque: 0.002 });
            [0.15, 0.24, 0.3].forEach((d, i) => note(ctx, s, { debut: d, freq: 1900 - i * 250, duree: 0.1, gain: 0.04, type: "triangle", attaque: 0.001 }));
        },
        "onde-choc"(ctx, s) {
            note(ctx, s, { freq: 50, glisse: 30, duree: 0.8, gain: 0.45, attaque: 0.004 });
            bruit(ctx, s, { duree: 0.6, filtre: "lowpass", q: 0.7, balayage: [2000, 100], gain: 0.4 });
            note(ctx, s, { freq: 523, duree: 1.0, gain: 0.05, type: "triangle", attaque: 0.003 });
        },
        "instinct"(ctx, s) {
            note(ctx, s, { freq: 60, duree: 0.12, gain: 0.42, attaque: 0.004 });
            note(ctx, s, { debut: 0.18, freq: 60, duree: 0.12, gain: 0.36, attaque: 0.004 });
            souffle(ctx, s, { debut: 0.35, duree: 0.25, balayage: [3000, 8000], q: 1.5, gain: 0.18 });
        },
        "releve"(ctx, s) {
            note(ctx, s, { freq: 110, glisse: 220, duree: 0.8, gain: 0.1, attaque: 0.1 });
            note(ctx, s, { freq: 165, glisse: 330, duree: 0.8, gain: 0.06, attaque: 0.12 });
            bruit(ctx, s, { debut: 0.4, duree: 0.5, filtre: "highpass", freq: 6000, q: 0.5, gain: 0.05, forme: "cloche" });
        },
        "sursis"(ctx, s) {
            note(ctx, s, { freq: 55, duree: 0.12, gain: 0.45, attaque: 0.004 });
            note(ctx, s, { debut: 0.22, freq: 55, duree: 0.12, gain: 0.38, attaque: 0.004 });
            [0.6, 1.0].forEach(d => bruit(ctx, s, { debut: d, duree: 0.01, freq: 3000, q: 2, gain: 0.2 }));
        },
        "appel"(ctx, s) {
            note(ctx, s, { freq: 1400, glisse: 1900, duree: 0.25, gain: 0.08, attaque: 0.02 });
            note(ctx, s, { debut: 0.27, freq: 1900, glisse: 1500, duree: 0.2, gain: 0.07, attaque: 0.02 });
        },
        "morsure"(ctx, s) {
            bruit(ctx, s, { duree: 0.05, freq: 1000, q: 1.2, gain: 0.42 });
            note(ctx, s, { freq: 200, glisse: 90, duree: 0.15, gain: 0.3, attaque: 0.002 });
            bruit(ctx, s, { debut: 0.08, duree: 0.15, filtre: "lowpass", freq: 900, q: 0.7, gain: 0.15, forme: "cloche" });
        },
        "lien"(ctx, s) {
            note(ctx, s, { freq: 82, duree: 0.12, gain: 0.35, attaque: 0.004 });
            clocheFM(ctx, s, { debut: 0.1, freq: 523.3, rapport: 2, indice: 0.7, eclat: 0.1, duree: 0.6, gain: 0.05 });
            clocheFM(ctx, s, { debut: 0.14, freq: 659.3, rapport: 2, indice: 0.7, eclat: 0.1, duree: 0.6, gain: 0.04 });
        },
        "mur-terre"(ctx, s) {
            note(ctx, s, { freq: 45, duree: 0.9, gain: 0.4, attaque: 0.05 });
            bruit(ctx, s, { duree: 0.8, filtre: "lowpass", freq: 250, q: 0.7, gain: 0.42, forme: "cloche" });
            bruit(ctx, s, { debut: 0.4, duree: 0.08, freq: 1500, q: 1, gain: 0.32 });
        },
        "effondrement"(ctx, s) {
            bruit(ctx, s, { duree: 0.9, filtre: "lowpass", freq: 300, q: 0.7, gain: 0.35 });
            for (let i = 0; i < 12; i++) bruit(ctx, s, { debut: au(0.05, 0.7), duree: au(0.02, 0.06), freq: au(500, 1400), q: 1.2, gain: au(0.15, 0.32) });
            note(ctx, s, { freq: 60, glisse: 40, duree: 0.6, gain: 0.3, attaque: 0.004 });
        },
        "tourbillon"(ctx, s) {
            souffle(ctx, s, { duree: 0.28, balayage: [400, 2600], gain: 0.28 });
            souffle(ctx, s, { debut: 0.22, duree: 0.28, balayage: [2600, 500], gain: 0.25 });
        },
        "rembobiner"(ctx, s) {
            note(ctx, s, { freq: 1200, glisse: 300, duree: 0.5, gain: 0.05, type: "sawtooth", passeBas: 2000, attaque: 0.02 });
            souffle(ctx, s, { duree: 0.5, balayage: [4000, 500], q: 1, gain: 0.15 });
            [0.05, 0.13, 0.2, 0.26, 0.31, 0.35].forEach(d => bruit(ctx, s, { debut: d, duree: 0.01, freq: 3200, q: 2, gain: 0.18 }));
        },
        "aspiration"(ctx, s) {
            note(ctx, s, { freq: 600, glisse: 200, duree: 0.5, gain: 0.07, attaque: 0.03 });
            bruit(ctx, s, { duree: 0.5, filtre: "lowpass", q: 0.7, balayage: [3000, 300], gain: 0.22, forme: "cloche" });
        },
        "nuee"(ctx, s) {
            for (let i = 0; i < 22; i++) {
                const t = i * 0.035;
                bruit(ctx, s, { debut: t, duree: 0.025, freq: au(600, 1200), q: 1.4, gain: 0.25 * Math.sin(Math.PI * (i + 1) / 23) });
            }
            [0.1, 0.35, 0.6].forEach(d => note(ctx, s, { debut: d, freq: au(3500, 4500), duree: 0.03, gain: 0.03, attaque: 0.002 }));
        },
        "anti-magie"(ctx, s) {
            note(ctx, s, { freq: 330, duree: 1.0, gain: 0.07, attaque: 0.08 });
            note(ctx, s, { freq: 333, duree: 1.0, gain: 0.07, attaque: 0.08 });
            clocheFM(ctx, s, { freq: 1318.5, rapport: 3, indice: 1, eclat: 0.15, duree: 0.7, gain: 0.05 });
        },
        "renvoi"(ctx, s) {
            clocheFM(ctx, s, { freq: 880, rapport: 2, indice: 1, eclat: 0.06, duree: 0.2, gain: 0.07 });
            souffle(ctx, s, { debut: 0.05, duree: 0.25, balayage: [800, 4000], q: 1.2, gain: 0.15 });
            clocheFM(ctx, s, { debut: 0.25, freq: 1318.5, rapport: 2, indice: 1, eclat: 0.08, duree: 0.4, gain: 0.07 });
        },
        "appel-lumiere"(ctx, s) {
            [1046.5, 1318.5, 1568, 2093].forEach((f, i) => note(ctx, s, { debut: i * 0.05, freq: f, duree: 1.4, gain: 0.04, attaque: 0.15 }));
            bruit(ctx, s, { duree: 1.4, filtre: "highpass", freq: 5000, q: 0.5, gain: 0.12, forme: "cloche" });
            note(ctx, s, { freq: 130.8, duree: 1.4, gain: 0.1, attaque: 0.3 });
        },
        // — TALENTS —
        "charge"(ctx, s) {
            for (let i = 0; i < 4; i++) pas(ctx, s, { debut: i * 0.08, duree: 0.05, grain: 900, corps: 120, gain: 0.22 });
            souffle(ctx, s, { duree: 0.5, balayage: [300, 2000], gain: 0.28 });
        },
        "impact-mur"(ctx, s) {
            note(ctx, s, { freq: 70, duree: 0.3, gain: 0.42, attaque: 0.003 });
            bruit(ctx, s, { duree: 0.05, freq: 1800, q: 2, gain: 0.42 });
            for (let i = 0; i < 5; i++) bruit(ctx, s, { debut: 0.05 + au(0, 0.3), duree: au(0.02, 0.04), freq: au(700, 1400), q: 1.2, gain: 0.2 });
        },
        "coup-poing"(ctx, s) {
            note(ctx, s, { freq: 150, glisse: 70, duree: 0.12, gain: 0.42, attaque: 0.002 });
            bruit(ctx, s, { duree: 0.04, filtre: "lowpass", freq: 1200, q: 0.7, gain: 0.42 });
        },
        // LE CRITIQUE, SOURD ET ÉPIQUE (Nico : « coup critique : mets un son plus
        // sourd et épique ») : une frappe de timbale qui s'enfonce très bas, un
        // grondement qui monte derrière, des cuivres sombres lentement ouverts,
        // et un gong grave qui s'éteint — rien d'aigu, rien de doré.
        "critique-epique"(ctx, s) {
            note(ctx, s, { freq: 62, glisse: 38, duree: 1.1, gain: 0.6, attaque: 0.004 });
            bruit(ctx, s, { duree: 0.18, filtre: "lowpass", freq: 260, q: 0.8, gain: 0.55 });
            bruit(ctx, s, { duree: 0.9, filtre: "lowpass", balayage: [120, 420], q: 0.7, gain: 0.25, forme: "cloche" });
            [98, 147, 196].forEach((f, i) => note(ctx, s, { debut: 0.06, freq: f, duree: 1.3, gain: 0.07 - i * 0.012,
                                                            attaque: 0.09, type: "sawtooth", passeBas: 700 }));
            note(ctx, s, { debut: 0.02, freq: 73.4, duree: 2.2, gain: 0.12, attaque: 0.01, type: "triangle" });
            note(ctx, s, { debut: 0.02, freq: 74.2, duree: 2.2, gain: 0.08, attaque: 0.01, type: "triangle" });
        }
    });

    window.SONS_COMBAT = SONS_COMBAT;
    window.jouerSonCombat = function (id, facteur) {
        const fabriquer = SONS_COMBAT[id];
        return fabriquer ? jouerFabrication(fabriquer, facteur, "combat") : false;
    };

    // --- L'ÉCRAN ---------------------------------------------------------
    //  Les dix boutons sont construits ici, à partir de la liste : ajouter un
    //  son, c'est ajouter une entrée à SONS, rien d'autre.
    window.rendreFabrique = function () {
        const grille = document.getElementById("grille-fabrique");
        if (!grille) return;
        grille.innerHTML = "";
        SONS.forEach((son, i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "btn-parametres btn-fabrique";
            b.dataset.son = son.id;
            b.innerHTML = `<span class="fabrique-numero">${i + 1}</span>`
                + `<span class="fabrique-nom">${son.nom}</span>`
                + `<span class="fabrique-usage">${son.usage}</span>`;
            b.addEventListener("click", () => {
                window.jouerSonFabrique(i + 1);
                b.classList.remove("fabrique-joue");
                void b.offsetWidth;
                b.classList.add("fabrique-joue");
            });
            grille.appendChild(b);
        });
        const muet = document.getElementById("fabrique-muet");
        if (muet) muet.style.display = volume() <= 0 ? "block" : "none";
    };

    window.ouvrirFabrique = function () {
        window.rendreFabrique();
        if (typeof window.naviguerFenetre === "function") {
            window.naviguerFenetre("etape-menu-parametres", "etape-fabrique");
        }
    };
})();
