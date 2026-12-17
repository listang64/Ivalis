// Ivalis — encrage des techniques vues du dessus. Toutes les mesures sont
// exprimées dans le plan du plateau, avec un pion de diamètre 100.
(() => {
    "use strict";
    const { centre, axe, Z } = window.OUTILS_ANIMATION;
    const PI = Math.PI, tour = 2 * PI, noir = "#190f1d", blanc = "#fffdf1";
    const palettes = {
        acier: ["#344778", "#90c9e8", "#f0ffff"],
        or: ["#b54612", "#ffba32", "#fff4ac"],
        feu: ["#a61c25", "#ff5b12", "#ffdd42"],
        sang: ["#750d2b", "#e72140", "#ff9590"],
        glace: ["#2354a2", "#42cfff", "#cdffff"],
        foudre: ["#4145c7", "#68a0ff", "#f3fcff"],
        magie: ["#552188", "#ad65fa", "#f4ceff"],
        ombre: ["#24162e", "#683a85", "#ec9fff"],
        soin: ["#056554", "#21d896", "#ceffad"],
        venin: ["#3c5932", "#82cc34", "#eeff80"],
        bronze: ["#68391d", "#d88b48", "#ffe29a"],
        onde: ["#0b586d", "#28ccd4", "#c5ffff"]
    };
    const clamp = x => Math.max(0, Math.min(1, x));
    const sortie = x => 1 - (1 - clamp(x)) ** 3;
    const chemins = new Map();
    function forme(c, d, couleur, trait = 2, bord = noir) {
        if (typeof d === "string") {
            if (!chemins.has(d)) chemins.set(d, new Path2D(d));
            d = chemins.get(d);
        }
        if (couleur) { c.fillStyle = couleur; c.fill(d); }
        if (trait) { c.strokeStyle = bord; c.lineWidth = trait; c.stroke(d); }
    }
    function cercle(c, x, y, r, couleur, trait = 0, bord) {
        const d = new Path2D();
        d.arc(x, y, r, 0, tour);
        forme(c, d, couleur, trait, bord);
    }
    function autour(c, n, angle, dessiner) {
        for (let i = 0; i < n; i++) {
            c.save();
            c.rotate(angle + tour * i / n);
            dessiner(i);
            c.restore();
        }
    }
    // Ruban au pinceau, la pointe et le talon avancent indépendamment.
    function lame(c, r, debut, fin, ep, p) {
        if (ep <= 0 || fin <= debut) return;
        const d = new Path2D();
        d.arc(0, 0, r, debut, fin);
        for (let i = 19; i >= 0; i--) {
            const f = i / 20, a = debut + (fin - debut) * f;
            const rayon = r - ep * Math.sin(PI * f) * (0.46 + f);
            d.lineTo(rayon * Math.cos(a), rayon * Math.sin(a));
        }
        d.closePath();
        forme(c, d, p[1], Math.min(2.4, ep * 0.6));
        const l = new Path2D();
        l.arc(0, 0, r - ep * 0.22, debut + (fin - debut) * 0.37, fin - (fin - debut) * 0.1);
        forme(c, l, null, ep * 0.24, p[2]);
    }
    function eclat(c, r, couleur) {
        c.save();
        c.scale(r, r);
        forme(c, "M-1 0Q-.1 -.1 0 -1.35Q.1 -.1 1 0Q.1 .1 0 1.35Q-.1 .1 -1 0Z", couleur, 0.12);
        c.restore();
    }
    function flamme(c, p) {
        forme(c, "M0 0Q-2 -18 25 -15L18 -21Q35 -21 44 -10L39 -18Q49 -7 67 -7Q55 3 35 1Q38 6 46 7Q33 16 22 10L28 16Q6 17 0 0Z", p[0], 2.4);
        forme(c, "M0 0Q5 -15 26 -11L21 -15Q36 -14 40 -7L38 -11L57 -6Q47 -2 29 -2Q29 5 38 7Q24 10 18 5L22 12Q8 10 0 0Z", p[1], 0);
        forme(c, "M-1 0Q11 -12 23 -6L18 -4L35 -5L22 1L25 5L12 3L15 7Z", p[2], 0);
        forme(c, "M0 0L17 -4L12 0L16 2Z", blanc, 0);
    }
    function cristal(c, p) {
        forme(c, "M-5 0L5 -12L25 -10L59 0L19 10L3 8Z", p[0], 2.4);
        forme(c, "M-3 0L5 -11L25 -9L55 0L17 2Z", p[2], 0);
        forme(c, "M5 -10L18 1L7 7L18 9L55 0L19 -3Z", p[1], 0);
        forme(c, "M56 0L18 1L7 7M18 1L25 -10", null, 1.35);
        forme(c, "M6 -11L23 -9L17 -4Z M23 3L43 1L22 6Z", blanc, 0);
    }
    function feuille(c, p) {
        forme(c, "M0 0Q10 -17 37 -9Q33 -6 28 -1L31 -1Q13 13 0 0Z", p[2]);
        forme(c, "M1 0Q13 0 33 -8Q19 11 1 0Z", p[1], 0);
        forme(c, "M0 0Q14 -1 29 -6M12 -2L17 -7M19 -4L23 -2", null, 1.25, p[0]);
    }
    function maillon(c, p) {
        const d = "M-6 -5L6 -5C14 -5 14 5 6 5H-6C-14 5 -14 -5 -6 -5Z";
        forme(c, d, null, 7);
        forme(c, d, null, 3.8, p[1]);
        forme(c, "M-7 -5H4M6 5H9", null, 1.7, blanc);
    }
    function foudre(c, p, k) {
        const d = new Path2D();
        d.moveTo(0, 0);
        for (let i = 1; i < 7; i++) d.lineTo(8 * i, Math.sin(k * 12 + i * 4) * 9);
        d.moveTo(24, Math.sin(k * 12 + 12) * 9);
        d.lineTo(32, -14); d.lineTo(37, -11); d.lineTo(50, -23);
        forme(c, d, null, 7);
        forme(c, d, null, 4, p[1]);
        forme(c, d, null, 2, blanc);
    }
    // Une silhouette par motif, avec sa propre cinématique dans le repère
    // tangent/radial du pion. Aucun raccourci de perspective sur l'axe Y.
    function couronne(c, type, p, t, n, sens) {
        const arrivee = sortie(t * 3.2), fin = sortie((t - 0.65) * 2.85);
        const s = arrivee * (1 - fin * 0.8);
        const onde = Math.sin(t * PI), avance = sortie(t);
        const phase = sens * (type === "spirale" ? t * 5 : avance * 0.52);
        autour(c, n, phase, i => {
            const variation = Math.sin(i * 42.8 + 1);
            const f = sortie(t * 3.8 - (i % 3) * 0.28);
            const k = f * (1 - fin * 0.9);
            const r = 51 + 5 * onde;
            switch (type) {
            case "braise":
            case "brasier":
                c.translate(39 + avance * 13 + fin * 12, 0);
                c.rotate(variation * 0.25 + 0.16 * Math.sin(17 * t + i));
                c.scale((type === "braise" ? 0.55 : 0.9) * k * (0.87 + variation * 0.17), k * 0.86);
                flamme(c, p);
                break;
            case "cristaux":
                c.translate(44 + fin * 23, 0);
                c.rotate(0.13 * variation);
                c.scale((0.72 + variation * 0.24) * k, k);
                cristal(c, p);
                if (i % 2 === 0) { c.translate(22, -9); eclat(c, 9 * onde, blanc); }
                break;
            case "arcs":
                c.translate(45 + 11 * avance, 0);
                c.rotate(0.6 * variation);
                c.scale(s * (0.82 + variation * 0.17), s);
                foudre(c, p, i + Math.floor(t * 12));
                break;
            case "lotus":
            case "laurier":
                c.translate(45 + fin * 14, 0);
                c.rotate((type === "lotus" ? 0.1 : 0.95) * sens + (1 - f) * 1.2);
                c.scale(k * (0.9 + variation * 0.15), k);
                feuille(c, p);
                if (type === "lotus") {
                    c.rotate(0.54); c.scale(0.72, 0.8);
                    feuille(c, [p[0], p[2], blanc]);
                }
                break;
            case "lien":
                c.translate(53 + (1 - arrivee) * 38 + fin * 8, 0);
                c.rotate(PI / 2);
                c.scale(1, i % 2 ? 0.42 : 1);
                maillon(c, p);
                break;
            case "rempart":
            case "bris":
                c.translate(50 + (type === "bris" ? 52 * avance : 25 * (1 - f)), 0);
                c.rotate(type === "bris" ? t * variation * 3 : 0);
                c.scale(type === "bris" ? 1 - t : k, 1);
                forme(c, "M0 -16L10 -19L17 0L10 19L0 16L5 0Z", p[0]);
                forme(c, "M3 -14L10 -18L14 0L8 4L6 0Z", p[2], 0);
                forme(c, "M8 4L14 0L9 16L2 14Z", p[1], 0);
                if (!(i % 3)) { c.translate(11, 0); eclat(c, 8, blanc); }
                break;
            case "spirale":
                lame(c, r + 10 * variation, -3.4 * s, 0, 8 * s, p);
                c.translate(r + 10 * variation, 0);
                eclat(c, 13 * s, p[2]);
                break;
            case "sceau":
            case "astre":
                lame(c, r + 4, -PI / n * s, PI / n * s, 5 * s, p);
                c.translate(r + 6, 0);
                c.scale(k, k);
                if (type === "astre") {
                    c.scale(i % 2 ? 0.45 : 0.83, 0.47);
                    cristal(c, p);
                } else {
                    forme(c, "M-8 0L5 -7L19 0L5 7Z", p[1]);
                    forme(c, "M-5 0L5 -4L14 0L4 1Z", blanc, 0);
                    cercle(c, 24, 0, 2.5, p[2], 1.5);
                }
                break;
            case "bulles": {
                const b = (t + (i % 4) / 4) % 1;
                c.translate(44 + b * 36, 4 * Math.sin(t * 9 + i));
                const rayon = (8 + 4 * variation) * Math.sin(PI * b) * s;
                cercle(c, 0, 0, rayon, p[1], 2);
                cercle(c, -0.28 * rayon, -0.4 * rayon, rayon * 0.26, blanc);
                cercle(c, 12, 6, rayon * 0.36, p[2], 1.5);
                break;
            }
            case "gouttes":
                c.translate(41 + (38 + 18 * variation) * avance, 0);
                c.scale(s * (0.75 + variation * 0.35), s);
                forme(c, "M-16 0C-7 -1 5 -12 10 -4C18 10 3 9 -3 5Z", p[1]);
                forme(c, "M-3 -1Q7 -7 8 -2Z", p[2], 0);
                cercle(c, 19, 2, 2, p[0], 1.3);
                break;
            case "fracture":
                c.translate(42 + 10 * avance, 0);
                c.scale(k * (0.8 + variation * 0.25), k);
                forme(c, "M0 -5L22 2L19 -4L60 10L27 3L30 9L0 5Z", p[2]);
                c.translate(34 + t * 10, -11);
                c.rotate(t * 9);
                forme(c, "M-6 2L1 -6L7 0L4 6Z", p[i % 2]);
                break;
            case "flux":
                c.translate(52 + (sens < 0 ? t : 1 - avance) * 42, 0);
                c.scale(s * sens, s);
                forme(c, "M-5 -7L10 0L-5 7L0 0Z", p[2]);
                forme(c, "M5 -3L30 0L5 3Z", p[1], 1.5);
                break;
            }
        });
    }

    // Vue à la verticale : la lame balaie un secteur devant le pion,
    // le fil doré du tranchant laisse un croissant derrière sa pointe.
    function arme(c, type, p, t, sens) {
        const f = sortie(t * 4);
        c.scale(1, sens);
        if (type === "arc") {
            c.translate(63, 0);
            const corde = new Path2D();
            corde.moveTo(-9, -49);
            corde.lineTo(-8 - 21 * sortie(t), 0);
            corde.lineTo(-9, 49);
            forme(c, corde, null, 3.2);
            forme(c, corde, null, 1.4, blanc);
            for (let k = 0; k < 2; k++) {
                c.scale(1, -1);
                forme(c, "M0 4L9 4Q17 20 1 36Q-9 45 -7 53Q-17 46 -6 33Q5 21 0 4Z", p[0]);
                forme(c, "M5 5Q15 20 -4 37Q8 23 3 6Z", p[2], 0);
            }
            forme(c, "M-2 -9H10V9H-2Z", p[1]);
            c.translate(-8 - 21 * sortie(t), 0);
            forme(c, "M0 -1.6H47V-6L63 0L47 6V1.6H0Z", blanc);
            c.translate(60, 0);
            eclat(c, 9 * t, blanc);
            return;
        }
        const u = clamp((t - 0.21) * 1.56);
        const a = -1.4 + (u * u * (3 - 2 * u)) * 2.8;
        const lourd = type === "espadon", court = type === "dague";
        const r = court ? 94 : 117;
        const train = Math.sin(PI * u);
        lame(c, r, a - 1.65 * train, a, 17 * train, p);
        lame(c, r - 24, a - 1.2 * train, a, 5 * train, p);
        lame(c, r + 6, a - 1.35 * train, a - 0.14, 3 * train, p);
        c.rotate(a);
        c.translate(52, 0);
        c.scale(f * (court ? 0.64 : 1), f * (lourd ? 1.32 : 1));
        forme(c, "M-18 -3H4V3H-18Z", "#8d4023");
        cercle(c, -17, 0, 4, "#ffcb5b", 1.8);
        forme(c, "M0 -5L46 -7L65 0L46 7L0 5Z", p[1], 2.7);
        forme(c, "M1 -4L46 -6L62 0H0Z", blanc, 0);
        forme(c, "M2 0L57 0L44 4L2 4Z", p[0], 0);
        forme(c, "M-3 -14L9 -10L4 -7L4 7L9 10L-3 14L-1 6L-5 0L-1 -6Z", "#ffc651");
        cercle(c, 0, 0, 3.4, "#b62627", 1.5);
        c.translate(46, -5); eclat(c, 8 * f, blanc);
    }

    function geste(c, type, p, t, n, sens) {
        const f = sortie(t * 3), s = f * (1 - sortie((t - 0.62) * 2.6));
        switch (type) {
        case "espadon":
        case "glaive":
        case "dague":
        case "arc":
            arme(c, type, p, t, sens);
            break;
        case "taille":
        case "parade":
        case "revers":
        case "griffes": {
            const garde = type === "parade";
            const ouverture = garde ? 1.14 : type === "revers" ? 1.95 : 1.42;
            c.scale(1, sens);
            for (let i = 0; i < n; i++) {
                const u = clamp(t * 1.22 - i * 0.1);
                const r = 59 + 8 * i + u * 7;
                const a = -ouverture + (garde ? 0 : 2 * ouverture * u * u);
                const b = ouverture * (2 * sortie(u * 1.75) - 1);
                lame(c, r, a, b, (type === "griffes" ? 6 : 13) * s, p);
                lame(c, r + 5, a - 0.3, b - 0.45, 2.6 * s, p);
                if (!i) {
                    c.save(); c.rotate(b); c.translate(r - 2, 0);
                    eclat(c, 17 * s, blanc);
                    c.restore();
                }
            }
            break;
        }
        case "choc": {
            // Le point de contact est sur le bord faisant face à l'attaquant.
            c.translate(46, 0);
            const d = new Path2D();
            for (let i = 0; i < n * 2; i++) {
                const a = tour * i / (2 * n);
                const r = i % 2 ? 10 : 30 + 18 * Math.sin(i * 5.2 + 1);
                d.lineTo(r * Math.cos(a), r * Math.sin(a));
            }
            d.closePath();
            c.scale(s, s);
            forme(c, d, p[1], 3);
            c.scale(0.7, 0.7); forme(c, d, p[2], 0);
            c.scale(0.7, 0.7); forme(c, d, blanc, 0);
            break;
        }
        case "regard":
            c.rotate(-PI / 2);
            autour(c, n, 0, () => {
                c.translate(59, 0); c.rotate(PI / 2);
                c.scale(s, s * (0.25 + 0.75 * Math.abs(Math.cos(t * PI * 1.4))));
                forme(c, "M-24 0Q0 -28 24 0Q0 28 -24 0Z", p[2], 3);
                cercle(c, 0, 0, 10, p[1], 2);
                forme(c, "M0 -10Q-9 0 0 10Q9 0 0 -10Z", noir, 0);
                cercle(c, -3, -4, 2.6, blanc);
            });
            break;
        case "eclipse":
            autour(c, 2, t, () => {
                lame(c, 66, -1.6, 1.6, s * 25, [noir, p[0], p[1]]);
                lame(c, 69, -1.4, 1, s * 3, p);
            });
            break;
        case "comete":
            autour(c, n, sens * t * 1.3, () => {
                const r = 49 + 12 * f + 12 * t;
                lame(c, r, -1.15, 0, s * 7, p);
                c.translate(r, 0); eclat(c, 10 * s, p[2]);
            });
            break;
        case "triade":
            autour(c, 3, t * 1.9, i => {
                const teinte = [palettes.feu, palettes.glace, palettes.foudre][i];
                lame(c, 61, -1.96 * s, 0, 10 * s, teinte);
                c.translate(47, 0); c.scale(s * 0.85, s * 0.85);
                if (!i) flamme(c, teinte);
                else if (i === 1) cristal(c, teinte);
                else foudre(c, teinte, Math.floor(t * 14));
            });
            break;
        default:
            couronne(c, type, p, t, n, sens);
        }
    }

    // Le calque local appartient au jeton de lecture. En cas d'annulation ou
    // de changement de scène, le retrait du parent arrête aussi le dessin.
    function peindre(o, calque, pos, angle, type, teinte, duree, n, retard = 0, sens = 1) {
        if (o.annulee() || !pos?.t) return;
        const p = palettes[teinte], cote = pos.t * 2.56;
        const cadre = o.poser(calque, pos.x, pos.y, `width:${cote}px;height:${cote}px;z-index:${Z.haut}`);
        const toile = document.createElement("canvas");
        toile.className = "anim-encre";
        toile.dataset.motif = type;
        toile.width = toile.height = Math.min(544, Math.max(128, Math.ceil(cote * (window.devicePixelRatio || 1))));
        toile.style.cssText = "width:100%;height:100%;display:block";
        cadre.appendChild(toile);
        const c = toile.getContext("2d");
        if (!c) { cadre.remove(); return; }
        const unite = toile.width / 256;
        c.setTransform(unite, 0, 0, unite, toile.width / 2, toile.height / 2);
        c.lineJoin = "round";
        const armeEnMain = ["espadon", "glaive", "dague", "arc"].includes(type);
        const lumiere = c.createRadialGradient(0, 0, 32, 0, 0, 92);
        lumiere.addColorStop(0, p[1] + "00");
        lumiere.addColorStop(0.39, p[1] + "72");
        lumiere.addColorStop(1, p[1] + "00");
        const vitesse = Math.max(0.05, Number(window.VITESSE_ANIMATIONS) || 1);
        const debut = performance.now() + retard / vitesse;
        function tracer(maintenant) {
            if (!cadre.parentNode || o.annulee()) return;
            const t = (maintenant - debut) * vitesse / duree;
            if (t >= 1) { cadre.remove(); return; }
            requestAnimationFrame(tracer);
            if (t <= 0) return;
            c.clearRect(-128, -128, 256, 256);
            c.save();
            c.rotate(angle);
            c.globalAlpha = clamp(t * 13) * clamp((1 - t) * 4);
            if (!armeEnMain) {
                c.fillStyle = lumiere;
                c.fillRect(-92, -92, 184, 184);
            }
            geste(c, type, p, t, n, sens);
            // Petites pointes de plume irrégulières. Leur trajectoire est
            // continue, même lorsque la lecture est passée au ralenti.
            if (!armeEnMain) autour(c, 12, sens * t * 0.45, i => {
                const u = clamp((t - (i % 4) * 0.06) * 1.25);
                if (!u || u === 1) return;
                const k = Math.sin(PI * u);
                c.rotate(Math.cos(43 * i) * 0.27);
                c.translate(49 + (44 + 17 * Math.cos(i * 6.84)) * sortie(u), 0);
                c.scale(k, k);
                if (i % 3) forme(c, "M-9 0L3 -2L6 0L2 2Z", p[i % 3], 1.35);
                else eclat(c, 5, p[2]);
            });
            c.restore();
        }
        requestAnimationFrame(tracer);
    }

    // Les pictogrammes sont tracés à la plume, avec la même silhouette sur
    // iOS et PC. Les compteurs et les messages du moteur restent du texte.
    const signes = {
        "⚔": "M4 3L11 6L34 30L38 26L41 29L37 34L44 41L41 44L34 37L29 41L26 38L30 34L6 11ZM44 3L42 11L27 25L22 20L37 6ZM17 26L22 31L17 35L21 39L18 42L14 38L7 45L3 41L10 34L6 30L9 27L13 31Z",
        "💫": "M24 3L29 16L44 17L33 27L36 42L24 34L11 42L15 27L4 17L19 16Z",
        "💤": "M4 23H21V27L11 38H21V43H4V39L14 28H4ZM21 4H43V9L29 22H42V27H21V22L35 9H21Z",
        "🌑": "M30 4A20 20 0 1 0 44 31Q16 35 30 4Z",
        "🔥": "M24 45C-6 39 15 13 14 17L17 24Q27 12 23 3Q36 9 34 24L39 18Q47 42 24 45ZM24 43Q36 39 24 26Q14 39 24 43Z",
        "❄": "M21 3H27V19L41 11L44 17L30 24L44 32L41 37L27 29V45H21V29L7 37L4 32L18 24L4 17L7 11L21 19Z",
        "⚡": "M25 3H40L26 20H39L11 46L20 27H9Z",
        "❗": "M17 7Q24 1 31 7L27 30H21ZM24 33L30 39L24 45L18 39Z",
        "❓": "M9 15C9 -1 39 -2 39 14C39 23 27 21 27 31H20C18 20 30 20 30 14C30 8 19 8 18 17ZM24 33L30 39L24 45L18 39Z",
        "✖": "M4 11L11 4L24 17L37 4L44 11L31 24L44 37L37 44L24 31L11 44L4 37L17 24Z",
        "🛡": "M24 3L43 9Q43 34 24 45Q5 34 5 9ZM24 10L13 14Q13 30 24 36Z",
        "💀": "M16 43V36C-2 29 5 4 24 4S50 29 32 36V43ZM11 21Q11 36 21 29V24ZM37 21L27 24V29Q37 36 37 21Z",
        "👊": "M4 25L7 12L15 10L16 21L17 6H25L26 20L28 7H36L36 21L38 12L44 14L43 28L35 41H14L5 33L10 22H27L22 28H14Z",
        "⛓": "M5 30L16 19L21 24L10 35L14 39L25 28L30 33L18 45H10L3 38ZM43 18L32 29L27 24L38 13L34 9L23 20L18 15L30 3H38L45 10ZM13 30L30 13L35 18L18 35Z"
    };
    function icone(texte, couleur) {
        const d = signes[texte.replaceAll("\ufe0f", "")];
        if (!d) return texte;
        return `<svg width="1em" height="1em" viewBox="0 0 48 48" style="display:block"><path d="${d}" fill="${couleur || "#ffdf80"}" fill-rule="evenodd" stroke="${noir}" stroke-width="2.7" stroke-linejoin="round"/></svg>`;
    }

    function projectile(bille, id) {
        const feu = id === "boule-de-feu";
        const fleche = id === "attaque-distance";
        if (!feu && !fleche) {
            bille.style.outline = "2px solid " + noir;
            bille.style.outlineOffset = "-2px";
            bille.style.borderRadius = "50% 12% 50% 50%";
            return;
        }
        // Attaché au projectile réel, le panache suit le tir et sa rotation.
        const sillage = feu
            ? `<path d="M92 52C95 21 59 3 21 10L32 18Q-1 6 -29 17Q-24 23 -11 27Q-74 17 -120 39Q-54 32 -44 47Q-71 48 -96 59Q-50 56 -29 70L-56 77Q-17 74 9 88Q78 112 92 52Z" fill="#db3510"/>
               <path d="M84 55Q74 12 25 26Q-13 11 -52 28Q-7 29 0 42L-31 41Q-12 52 13 52L-49 61Q4 64 21 81Q66 97 84 55Z" fill="#ffb216" stroke="none"/>
               <path d="M71 57Q59 23 14 35L32 46L-8 48Q26 53 24 61L9 63Q44 88 71 57Z" fill="#fff5aa" stroke="none"/>
               <path d="M-104 69L-65 68L-79 75Z M-92 18L-35 9L-53 18Z" fill="#ff9a21"/>`
            : `<path d="M-88 20L54 9L82 26L18 23Z M-60 80L73 76L54 98Z" fill="#ffdf92" stroke-width="2"/>`;
        bille.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible;z-index:-1" stroke="${noir}" stroke-width="4" stroke-linejoin="round">${sillage}</svg>`);
        if (feu) {
            bille.querySelector(".bf-queue").style.opacity = "0.24";
            bille.querySelector(".anim-boule-feu").style.transform = "scale(.8)";
        }
    }

    // Bibliothèque des gestes. Un profil décrit l'intention au lancement,
    // les frappes et explosions sont déclenchées par le catalogue au contact.
    const profils = {
        "coup-epee": { frappe: "taille" },
        "attaque-legere": { frappe: "dague" },
        "attaque-lourde": { frappe: "masse" },
        "attaque-distance": { frappe: "fleche" },
        "boule-de-feu": { depart: ["comete", "feu", 440, 3] },
        "attaque-foudre": { depart: ["arcs", "foudre", 420, 4] },
        "attaque-glace": { depart: ["comete", "glace", 850, 5] },
        "attaque-multi": { depart: ["triade", "or", 800, 3] },
        "attaque-arcane": { depart: ["sceau", "magie", 800, 6] },
        "mots-de-pouvoir": { depart: ["regard", "magie", 1000, 1] },
        "lumiere-forge": { depart: ["astre", "or", 850, 8] },
        "attaque-zone": {},
        "attaque-etalee": { depart: ["spirale", "sang", 610, 3] },
        "coup-critique": { depart: ["astre", "or", 660, 12], frappe: "critique" },
        "attaque-opportunite": { frappe: "revers" },
        "attaque-zombie": { frappe: "griffes" },
        "frappe-mur": {},
        "echec-technique": { depart: ["flux", "or", 510, 6], suite: ["bris", "acier", 650, 9, 500] },
        "hors-portee": { depart: ["parade", "sang", 700, 2, 220] },
        "competence-sur-soi": { depart: ["spirale", "ombre", 1050, 3, 0, -1], frappe: "confus" },

        "coup-recu": { depart: ["choc", "sang", 430, 10] },
        "coup-recu-physique": { frappe: "croix" },
        "coup-recu-magique": { depart: ["cristaux", "magie", 620, 7] },
        "coup-recu-brut": { depart: ["fracture", "acier", 610, 9] },
        "degats-envol": { cible: true, depart: ["gouttes", "sang", 720, 5] },
        "parade": {},
        "contre": { frappe: "revers" },
        "absorption": { depart: ["spirale", "onde", 990, 4, 0, -1], suite: ["flux", "soin", 720, 6, 430] },
        "resistance-element": { depart: ["rempart", "acier", 1390, 10, 350], suite: ["triade", "or", 1150, 3, 1100] },
        "bouclier-encaisse": { depart: ["rempart", "or", 1120, 10] },
        "bouclier-brise": { depart: ["rempart", "or", 820, 10] },
        "etat-resiste": { depart: ["rempart", "venin", 1050, 10, 310], suite: ["comete", "or", 590, 4, 700] },
        "mise-a-terre": { depart: ["fracture", "bronze", 930, 11], suite: ["eclipse", "ombre", 750, 2, 270] },
        "illusion-brisee": { frappe: "illusion" },

        "soin": { depart: ["lotus", "soin", 1050, 7] },
        "soin-zone": {},
        "soin-etale": {},
        "soin-tic": { depart: ["lotus", "soin", 610, 5] },
        "soin-reduit": { depart: ["laurier", "soin", 920, 6], suite: ["braise", "feu", 710, 4, 330] },
        "bouclier": { depart: ["rempart", "or", 1100, 10], suite: ["comete", "or", 800, 3, 180] },
        "purification": { depart: ["eclipse", "ombre", 540, 2], suite: ["astre", "onde", 950, 10, 310] },
        "benediction-magique": { depart: ["sceau", "magie", 1650, 8], suite: ["comete", "glace", 1300, 3, 300, -1] },
        "benediction-physique": { depart: ["rempart", "acier", 1630, 10], suite: ["laurier", "or", 1270, 8, 320] },
        "benediction-offensive": { depart: ["astre", "feu", 1510, 10], suite: ["revers", "or", 740, 2, 750] },
        "repos-long": { depart: ["comete", "foudre", 1650, 3], suite: ["laurier", "or", 1000, 9, 1230] },
        "regen-energie": { depart: ["flux", "or", 780, 8] },
        "depense-energie": { depart: ["flux", "or", 660, 6, 0, -1] },

        "peur": { cible: true, depart: ["regard", "ombre", 690, 3, 160] },
        "provocation": { cible: true, depart: ["astre", "sang", 910, 6, 250] },
        "confusion-soi": { depart: ["spirale", "magie", 1210, 3], frappe: "confus" },
        "confusion-allie": { depart: ["regard", "magie", 960, 2], frappe: "confus" },
        "confusion-dissipee": { depart: ["spirale", "magie", 860, 3, 0, -1], suite: ["bris", "onde", 590, 8, 780] },
        "immobilisation": { depart: ["lien", "acier", 1530, 20] },
        "etourdi": { depart: ["spirale", "or", 1590, 3], frappe: "assomme" },

        "poison": { cible: true, depart: ["bulles", "venin", 1470, 13] },
        "poison-energie": { depart: ["flux", "venin", 580, 7, 0, -1] },
        "poison-tic": {},
        "brule": { cible: true, depart: ["braise", "feu", 1360, 7] },
        "brule-tic": {},
        "gel": { cible: true, depart: ["cristaux", "glace", 1360, 9] },
        "electrifie": { cible: true, depart: ["arcs", "foudre", 1300, 6] },
        "saignement": { cible: true, depart: ["taille", "sang", 510, 1], suite: ["gouttes", "sang", 720, 7, 730] },
        "aveugle": { depart: ["regard", "ombre", 930, 1], suite: ["eclipse", "ombre", 1300, 2, 410] },
        "etourdi-presence": { depart: ["comete", "or", 2090, 4] },
        "immobilisation-presence": { depart: ["lien", "bronze", 1400, 20], suite: ["choc", "or", 450, 7, 600] },
        "confusion-presence": { depart: ["spirale", "magie", 1940, 4, 0, -1] },
        "peur-presence": { depart: ["eclipse", "ombre", 1630, 2], suite: ["regard", "sang", 1010, 2, 250] },
        "provocation-presence": { depart: ["comete", "sang", 1620, 5, 0, -1] },
        "etalement-tic": { cible: true, depart: ["sceau", "sang", 1000, 6], suite: ["gouttes", "sang", 600, 4, 530] },
        "plaie-rouverte": { depart: ["gouttes", "sang", 690, 9] },
        "repli-etat": { depart: ["comete", "onde", 1530, 2, 0, -1] },

        "adrenaline": { depart: ["flux", "or", 990, 9, 1020], suite: ["arcs", "or", 620, 5, 1490] },
        "inertie-martiale": { frappe: "inertie" },
        "impact-cinetique": { frappe: "poussoir" },
        "elan-partage": { depart: ["laurier", "soin", 1220, 8] },
        "bouclier-sages": { depart: ["comete", "or", 1900, 3], suite: ["sceau", "or", 1260, 8, 1400] },
        "degats-illusoires": { frappe: "illusion" },
        "immunise": { depart: ["bulles", "venin", 1010, 8], suite: ["rempart", "soin", 1130, 10, 760] },
        "pugiliste": { frappe: "poing" },
        "diversion": { depart: ["bris", "acier", 650, 8, 300] }
    };
    const correspondances = {
        "echec-etourdi": "echec-technique", "carte-sur-soi": "confusion-soi",
        "critique": "coup-critique", "lumiere": "lumiere-forge", "bouclier-cree": "bouclier",
        "empoisonnement": "poison", "glace-pose": "gel"
    };

    window.creerEncreCombat = (nom, sc, o) => {
        const jeu = nom.startsWith("jeu-");
        const cle = jeu ? nom.slice(4) : nom;
        const id = correspondances[cle] || cle;
        const profil = profils[id];
        if (!profil) return;
        const a = centre(sc.lanceur, sc.calque), b = centre(sc.cibles?.[0]?.getBoundingClientRect ? sc.cibles[0] : sc.cible, sc.calque);
        const cible = profil.cible && !jeu;
        const angle = cible ? axe(b, a).angle : axe(a, b).angle;
        function direction(pos, rad, ...args) { peindre(o, sc.calque, pos, rad, ...args); }
        function dessin(pos, ...args) { direction(pos, angle, ...args); }
        function sur(pion, ...args) { dessin(centre(pion, sc.calque), ...args); }
        if (profil.depart) dessin(cible ? b : a, ...profil.depart);
        if (profil.suite) dessin(cible ? b : a, ...profil.suite);
        if (id === "soin-etale") {
            (sc.cibles?.length ? sc.cibles : [sc.lanceur]).forEach(el => sur(el, "laurier", "soin", 1250, 10));
        }
        if (jeu && id === "illusion-brisee") dessin(a, "bris", "magie", 710, 10);
        // L'arme et le corps anticipent le contact au même instant. Le pas
        // reste une transformation temporaire, sans écriture sur la grille.
        const pose = (v, x, y, rotation, taille = 1) =>
            `translate(${v.ux * x - v.uy * y}px,${v.uy * x + v.ux * y}px) rotate(${rotation}deg) scale(${taille})`;
        const neutre = "translate(0px,0px) rotate(0deg) scale(1)";
        const magie = {
            "boule-de-feu": [260, 0.16], "attaque-foudre": [320, 0.13],
            "attaque-glace": [790, 0.11], "attaque-multi": [700, 0.13],
            "attaque-arcane": [520, 0.12], "mots-de-pouvoir": [150, 0.075],
            "lumiere-forge": [110, 0.1], "attaque-zone": [540, 0.11]
        };
        function incanter(v, preparation, force) {
            const d = a.t * force, duree = preparation + 470;
            o.bouger(sc.lanceur, [
                { transform: neutre, easing: "ease-out" },
                { transform: pose(v, -d, -d * 0.3, -7, 1.05), offset: preparation * 0.78 / duree, easing: "ease-in" },
                { transform: pose(v, d * 1.2, 0, 5, 1.07), offset: (preparation + 48) / duree, easing: "ease-out" },
                { transform: pose(v, -d * 0.54, 0, -2, 0.98), offset: (preparation + 185) / duree, easing: "ease-in-out" },
                { transform: neutre }
            ], { duration: duree });
        }
        if (magie[id] && id !== "attaque-zone") incanter(axe(a, b), ...magie[id]);
        if (id === "attaque-distance") dessin(a, "arc", "or", 425, 1);
        if (id === "attaque-lourde") dessin(a, "espadon", "or", 510, 1, 485);
        let numeroElan = 0;
        function elan(el, de, vers, options) {
            if (!["coup-epee", "attaque-legere", "coup-critique", "attaque-opportunite", "pugiliste", "inertie-martiale", "attaque-zombie", "impact-cinetique"].includes(id)) return;
            const v = axe(de, vers), t = de.t, sens = ++numeroElan % 2 ? 1 : -1;
            const d = Math.min(v.d * 0.32, t * (options.portee || 0.64));
            const duree = options.duree || 560, frappe = options.frappe || 0.59;
            const rapide = id === "attaque-legere";
            const lame = rapide ? "dague" : id === "coup-critique" ? "espadon" : "glaive";
            if (!["pugiliste", "attaque-zombie", "impact-cinetique"].includes(id)) {
                const temps = Math.min(440, duree * 0.88, 1.88 * duree * frappe);
                direction(de, v.angle, lame, id === "coup-critique" ? "or" : "acier", temps, 1, duree * frappe - temps * 0.53, sens);
            }
            return o.bouger(el, [
                { transform: neutre, easing: "ease-out" },
                { transform: pose(v, -t * 0.14, -sens * t * 0.12, -14 * sens, 1.04), offset: frappe * 0.56, easing: "cubic-bezier(.68,0,.92,.6)" },
                { transform: pose(v, d, sens * t * 0.04, 10 * sens, 1.075), offset: frappe },
                { transform: pose(v, d, sens * t * 0.04, 10 * sens, 1.075), offset: frappe + 0.065, easing: "ease-out" },
                { transform: pose(v, -0.035 * t, 0, -2 * sens), offset: 0.9 },
                { transform: neutre }
            ], { duration: duree });
        }
        function relacherArc() {
            const v = axe(a, b);
            o.bouger(sc.lanceur, [
                { transform: pose(v, -0.1 * a.t, 0, -5, 0.97) },
                { transform: pose(v, 0.13 * a.t, 0, 4, 1.03), offset: 0.26, easing: "ease-out" },
                { transform: neutre }
            ], { duration: 340 });
        }
        let numero = 0;
        function impact(pos, direction) {
            const contact = (...args) => peindre(o, sc.calque, pos, direction + PI, ...args);
            switch (profil.frappe) {
            case "taille": contact("taille", "acier", 530, 1); contact("choc", "or", 300, 8); break;
            case "dague": contact("taille", "acier", 345, 1, 0, ++numero % 2 ? 1 : -1); break;
            case "masse": contact("fracture", "bronze", 710, 8); contact("choc", "feu", 410, 13); break;
            case "fleche": contact("choc", "or", 370, 7); break;
            case "critique": contact("astre", "sang", 750, 10); contact("revers", "or", 500, 2); break;
            case "revers": contact("revers", "or", 540, 1, 0, -1); break;
            case "griffes": contact("griffes", "venin", 550, 3); break;
            case "croix": contact("choc", "sang", 510, 12); break;
            case "confus": contact("revers", "magie", 510, 1); break;
            case "assomme": contact("choc", "or", 390, 9); break;
            case "illusion": contact("bris", "magie", 840, 10); break;
            case "inertie": contact("arcs", "or", 540, 5); contact("choc", "or", 380, 11); break;
            case "poussoir": contact("choc", "bronze", 430, 8); break;
            case "poing": contact("choc", "venin", 450, 12); contact("bulles", "venin", 860, 6, 200); break;
            }
        }
        function zone(pts, soin = false) {
            pts.forEach((pt, i) => dessin({ ...pt, t: pt.t * 0.53 },
                soin ? "lotus" : "brasier", soin ? "soin" : "feu", soin ? 840 : 650, 6, Math.min(i * 19, 170)));
        }
        return { dessin, direction, sur, impact, zone, icone, elan, relacherArc,
            chargerZone: pos => incanter(axe(a, pos), ...magie[id]),
            projectile: bille => projectile(bille, id) };
    };
})();
