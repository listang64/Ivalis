// Effets de combat vus du dessus. L'unité du dessin est le centième du
// diamètre d'un pion. Aucun déplacement de la grille, même pendant un choc.
(() => {
    "use strict";
    const { centre, axe, Z } = window.OUTILS_ANIMATION;
    const PI = Math.PI, tour = 2 * PI, { sin, cos } = Math;
    const clamp = x => Math.max(0, Math.min(1, x));
    const sortie = x => 1 - (1 - clamp(x)) ** 3;
    const lisse = x => x * x * (3 - 2 * x);
    const melange = (a, b, f) => a + f * (b - a);
    // Chaque particule conserve son caractère entre deux images.
    const hasard = i => {
        let n = Math.imul(i ^ 13077, 0x45d9f3b);
        n = Math.imul(n ^ n >>> 16, 0x45d9f3b);
        return ((n ^ n >>> 16) >>> 0) / 4294967296;
    };
    const couleurs = {
        feu: ["#dc2605", "#ff7809", "#ffed92"], or: ["#ff780c", "#ffc24a", "#fff4ba"],
        acier: ["#307bbe", "#9edeff", "#f7ffff"], bronze: ["#a0491f", "#fa9546", "#ffe4a0"],
        venin: ["#497604", "#97e630", "#edffa4"], soin: ["#00a77b", "#32ffb5", "#d9ffdb"],
        sang: ["#940019", "#ff3225", "#ffab6e"], glace: ["#147ddf", "#4fe5ff", "#e7ffff"],
        magie: ["#6515da", "#cb56ff", "#ffdcff"], ombre: ["#250c55", "#834dcc", "#e5bdff"],
        foudre: ["#294aff", "#48adff", "#cdfcff"], onde: ["#1677aa", "#38dcec", "#d6ffff"]
    };
    // Petites cartes de turbulence partagées. Cinq fréquences et une
    // déformation du domaine dessinent des volutes de tailles différentes.
    const textures = new Map(), champs = [];
    function bruit(x, y) {
        const a = Math.floor(x), b = Math.floor(y), k = a + 571 * b;
        const u = lisse(x - a), v = lisse(y - b);
        return melange(melange(hasard(k), hasard(k + 1), u),
            melange(hasard(k + 571), hasard(k + 572), u), v);
    }
    function turbulence(x, y) {
        let somme = 0, poids = 0.49;
        for (let i = 0; i < 5; i++) {
            somme += poids * bruit(x, y);
            [x, y] = [1.71 * x - 1.16 * y, 1.16 * x + 1.71 * y];
            poids *= 0.52;
        }
        return somme;
    }
    function champ(n) {
        const carte = new Float32Array(96 * 96);
        for (let i = 0; i < carte.length; i++) {
            const x = (i % 96 - 47.5) / 48, y = (Math.floor(i / 96) - 47.5) / 48;
            const bord = 1 - Math.hypot(x, y);
            if (bord <= 0) continue;
            const u = 3.3 * x + n * 17, v = 3.3 * y + 31;
            const f = turbulence(u + 1.62 * bruit(v, u), v + 1.66 * bruit(u, v));
            carte[i] = clamp((f - 0.56 + bord * 0.43) * 2.45) * clamp(bord * 3.4);
        }
        return carte;
    }
    function texture(mode, couleur, n = 0) {
        const cle = mode + couleur + n;
        if (textures.has(cle)) return textures.get(cle);
        const toile = document.createElement("canvas");
        toile.width = toile.height = 96;
        const c = toile.getContext("2d");
        if (mode === "halo") {
            const g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
            for (const [k, op] of [[0,"ff"],[0.13,"cc"],[0.34,"67"],[0.6,"21"],[1,"00"]]) g.addColorStop(k, couleur + op);
            c.fillStyle = g;
            c.fillRect(0, 0, 96, 96);
        } else {
            const carte = champs[n] ||= champ(n);
            const pixels = c.createImageData(96, 96), data = pixels.data;
            const rgb = parseInt(couleur.slice(1), 16);
            for (let i = 0; i < carte.length; i++) {
                const f = carte[i], lumiere = 0.46 + f * 0.8;
                if (mode === "flamme") {
                    data[4*i] = 90 + 390 * f;
                    data[4*i+1] = 345 * f ** 2;
                    data[4*i+2] = 192 * f ** 5;
                } else {
                    data[4*i] = (rgb >> 16) * lumiere;
                    data[4*i+1] = (rgb >> 8 & 255) * lumiere;
                    data[4*i+2] = (rgb & 255) * lumiere;
                }
                data[4*i+3] = 255 * clamp(f * 1.7);
            }
            c.putImageData(pixels, 0, 0);
        }
        textures.set(cle, toile);
        return toile;
    }
    function rayon(c, x, y, rx, ry, couleur, force, angle = 0, mode = "halo", n = 0) {
        if (force <= 0 || rx < 0.1 || ry < 0.1) return;
        c.save();
        c.translate(x, y);
        c.rotate(angle);
        c.globalAlpha *= clamp(force);
        c.drawImage(texture(mode, couleur, n), -rx, -ry, 2 * rx, 2 * ry);
        c.restore();
    }
    function flash(c, x, y, r, p, a = 0) {
        rayon(c, x, y, r * 2.2, r * 1.6, p[0], 0.72, a);
        rayon(c, x, y, r, r, p[1], 0.9);
        rayon(c, x, y, r * 2.8, r * 0.092, p[2], 0.85, a);
        rayon(c, x, y, r * 0.07, r * 0.94, "#ffffff", 0.7, a);
        rayon(c, x, y, r * 0.52, r * 0.46, "#ffffff", 1);
    }
    function poussiere(c, t, p, nb, distance, depart, graine, angle = tour) {
        for (let i = 0; i < nb; i++) {
            const k = graine + i * 7;
            const u = (t - hasard(k + 1) * 0.21) * (1.09 + 0.52 * hasard(k + 2));
            if (u <= 0 || u >= 1) continue;
            const a = (hasard(k) - 0.5) * angle + 0.13 * u * sin(k);
            const d = distance * (0.25 + 0.75 * hasard(k + 3));
            const r = depart + d * (u * (2 - u)), taille = 0.5 + hasard(k + 4);
            const x = r * cos(a), y = r * sin(a);
            const intensite = clamp(u * 18) * clamp((1 - u) * 3);
            const longueur = (1 + d * 0.112 * (1 - u) ** 2) * taille;
            rayon(c, x, y, longueur * 2 + 3, 3.3 * taille, p[1], 0.64 * intensite, a);
            rayon(c, x, y, longueur * 1.3, taille * 1.3, i % 4 ? p[2] : "#ffffff", intensite, a);
            if (i % 11 === 0) flash(c, x, y, 3.6 * sin(PI * u), p, -a);
        }
    }
    // Une ligne à cœur incandescent avec diffusion, irrégularités et
    // effilement obtenus par la superposition de filaments.
    function filament(c, chemin, p, e, alpha) {
        c.save();
        c.globalAlpha *= clamp(alpha);
        for (const [largeur, couleur] of [[10, p[0]+"27"], [4, p[1]+"65"], [1, p[2]]]) {
            c.lineWidth = e * largeur;
            c.strokeStyle = couleur;
            c.stroke(chemin);
        }
        c.restore();
    }
    function souffle(c, t, p, rayonMax, graine) {
        const r = 28 + (rayonMax - 28) * sortie(t);
        const q = new Path2D();
        for (let i = 0; i <= 108; i++) {
            const a = tour * i / 108;
            const d = r + 4 * sin(6*a + 3*t) + 2 * sin(17*a + graine + 6*t) + 1.6 * sin(31*a);
            q.lineTo(cos(a)*d, sin(a)*d);
        }
        filament(c, q, p, 1.9 - t, (1 - t) ** 2 * 0.88);
    }
    function eruption(c, t, p, n, k, faible) {
        const ampleur = faible ? 0.52 : 1;
        if (!faible) souffle(c, t, p, 164, k);
        c.save();
        c.globalCompositeOperation = "source-over";
        for (let i = 0; i < n * 2; i++) {
            const a = k + i * 2.4 + t * 0.22, r = 41 + ampleur * sortie(t * 0.86) * (24 + 39 * hasard(k+i));
            const s = 11 + (16 + t * 39) * ampleur;
            rayon(c, r*cos(a), r*sin(a), s, s * 0.88, "#463834", 0.63 * sin(PI*t), a + t * sin(i), "brume", i % 3);
        }
        c.restore();
        for (let i = 0; i < n * 4; i++) {
            const j = k + i * 6;
            // Une deuxième gerbe plus courte nourrit l'intérieur du panache.
            const u = (t - hasard(j) * (faible ? 0.41 : 0.19)) * (1.1 + 0.58 * hasard(j+1));
            if (u <= 0 || u >= 1) continue;
            const a = i * 2.4 + k + sin(9*u + i)*0.043;
            const r = 39 + ampleur * (21 + hasard(j+2)*46) * sortie(u * 0.87);
            const s = ampleur * (26 + 32*hasard(j+3)) * (0.42 + sin(PI * u)*0.65);
            const x = r*cos(a), y = r*sin(a), force = clamp(u*9) * (1-u*u);
            rayon(c, x, y, s, s * (0.38 + 0.33*u), "#ff4310", force, a + u * sin(i*31), "flamme", i%3);
            rayon(c, x, y, s*1.35, s*0.8, p[0], 0.48 * force, a);
        }
        poussiere(c, t, p, n * 7, ampleur * 133, 47, k);
        flash(c, 44, 0, (faible ? 16 : 54) * (1 - clamp(t * 2.9)), p);
    }
    // Traînées d'air et de lumière. L'anticipation accompagne le pas du
    // lanceur, la traversée de la cible ne démarre qu'au contact confirmé.
    function balayage(c, t, p, type, n, sens, k) {
        const depart = ["elan", "vif", "puissant"].includes(type);
        const large = type === "puissant", rapide = type === "vif";
        const u = lisse(clamp((t - (depart ? 0.19 : 0)) / (depart ? 0.68 : 0.64)));
        const fin = (0.5 - u) * 2.85 * sens, r = depart ? (large ? 106 : rapide ? 82 : 94) : 53;
        for (let j = 0; j < n; j++) {
            c.save();
            if (type === "revers") c.rotate(-0.74 + j * 1.48);
            const d = r - j * 9;
            const x0 = depart ? 0 : -14;
            const force = sin(PI * t);
            const longueur = Math.min(1.75, u * 3.2) * clamp((1-t)*3.1);
            for (let i = 0; i < 13; i++) {
                const f = i / 13, a = fin + sens * (0.23*f + hasard(k+i)*0.08);
                const dr = d + (hasard(i+k+31) - 0.5) * (large ? 21 : 12);
                c.beginPath();
                c.arc(x0, 0, dr, a, a + longueur * sens * (0.46 + 0.65 * hasard(i+k+47)), sens < 0);
                c.strokeStyle = i % 3 ? p[1]+"79" : p[2];
                c.lineWidth = i === 0 ? 2.7 : 0.32 + hasard(i+8) * 0.91;
                c.stroke();
            }
            for (let i = 0; i < 10; i++) {
                const f = i / 10, a = fin + f * longueur * sens;
                rayon(c, x0 + d*cos(a), d*sin(a), r*0.39, large ? 17 : 10, p[1], force*(1-f)*0.56, a+PI/2);
            }
            flash(c, x0 + d*cos(fin), d*sin(fin), (large ? 22 : 13)*force, p, fin + PI/2);
            c.restore();
        }
        if (!depart) poussiere(c, t, p, 25, 77, 42, k, 3.8);
    }
    function fracture(c, t, p, n, k) {
        souffle(c, t, p, 146, k);
        c.save();
        c.globalCompositeOperation = "source-over";
        for (let i = 0; i < n; i++) {
            c.save();
            c.rotate(i*2.4 + k);
            const d = (46 + hasard(k+i)*48) * sortie(2.4*t);
            const q = new Path2D();
            q.moveTo(40,0);
            for (let j = 1; j <= 7; j++) {
                const x = 40 + d*j/7, y = 16*(hasard(k+7*i+j)-0.5);
                q.lineTo(x, y);
                if (j === 3) { q.lineTo(x+10,y-12); q.lineTo(x+22,y-15); q.moveTo(x,y); }
            }
            c.lineWidth = 3.1*(1-t);
            c.strokeStyle = "#180f0bcb";
            c.stroke(q);
            c.translate(0, -1.05);
            c.lineWidth = 0.85;
            c.strokeStyle = p[2]+"a6";
            c.stroke(q);
            rayon(c, 44 + 57 * sortie(t), 0, 27 + t*31, 16+t*26, "#a38968", sin(PI*t)*0.9, t*sin(i), "brume", i%3);
            c.restore();
        }
        c.restore();
        fragments(c, t, p, n, k, true);
    }
    // Facettes à reflets mobiles. La rotation change la largeur projetée
    // des éclats et l'éclairage de chacune des faces.
    function fragments(c, t, p, n, k, pierre = false) {
        c.save();
        c.globalCompositeOperation = "source-over";
        for (let i = 0; i < n * 3; i++) {
            const j = k+i*9, u = clamp((t-hasard(j)*0.18)*1.32);
            if (!u || u === 1) continue;
            const a = i*2.4 + k + sin(i) * 0.1;
            const d = 42 + (17 + hasard(j+1)*82) * sortie(u*0.78);
            const taille = sin(PI*u)**0.48 * (0.34 + 0.82 * hasard(j+2));
            const l = (pierre ? 8 : 21) * taille, h = 5*taille;
            const rotation = (hasard(j+3) - 0.5) * u * 7;
            c.save();
            c.translate(d*cos(a), d*sin(a));
            c.rotate(a+rotation);
            c.scale(1, 0.23 + Math.abs(cos(rotation*2 + j)));
            c.fillStyle = pierre ? "#473628" : p[0]+"cd";
            c.beginPath();
            c.moveTo(-l,0); c.lineTo(-l*0.34,-h); c.lineTo(l,0); c.lineTo(l*0.16,h); c.fill();
            c.beginPath();
            c.moveTo(-l,0); c.lineTo(-l*0.34,-h); c.lineTo(l,0); c.lineTo(-l*0.16, h*0.28);
            c.fillStyle = pierre ? "#926b49" : p[1];
            c.fill();
            c.beginPath(); c.moveTo(-l*0.34,-h); c.lineTo(l,0); c.lineTo(-l*0.12,-h*0.37);
            c.fillStyle = pierre ? "#baa183" : "#ffffff"; c.fill();
            if (!pierre && cos(rotation*2+j) > 0.86) flash(c, l, 0, taille*8, p);
            c.restore();
        }
        c.restore();
        poussiere(c, t, p, n*4, 117, 41, k);
    }
    function foudre(c, t, p, n, k) {
        const cycle = Math.floor(t * 19);
        for (let i = 0; i < n; i++) {
            const j = k + i*40 + cycle*377;
            const a = i*tour/n + t*2.8 + k;
            const q = new Path2D(), branche = new Path2D();
            const r = 51 + hasard(j)*16;
            let x = cos(a)*r, y = sin(a)*r;
            q.moveTo(x,y);
            for (let h = 1; h <= 24; h++) {
                const b = a + h * tour/(n*23);
                const d = r + (hasard(j+h)-0.5) * 16 + sin(h*0.67+cycle)*6;
                x = cos(b)*d; y = sin(b)*d;
                q.lineTo(x,y);
                if (h === 10) {
                    branche.moveTo(x,y);
                    for (let m = 1; m < 10; m++) {
                        const f = b + m*0.023 + (hasard(j+25+m)-0.5)*0.18;
                        branche.lineTo((d + m*5)*cos(f), (d+m*5)*sin(f));
                    }
                }
            }
            filament(c, q, p, 1.13, 0.54 + 0.46*hasard(j+35));
            filament(c, branche, p, 0.6, hasard(j+36));
            flash(c, x, y, 5 + hasard(j+37)*12, p, a);
        }
        poussiere(c, t, p, n*5, 85, 44, k);
    }
    // Tourbillons, vapeurs, effluves de soin et aspiration psychique.
    function courant(c, t, p, type, n, sens, k) {
        const guerison = type === "lotus" || type === "laurier";
        const mental = ["eclipse","regard","spirale"].includes(type);
        const aspiration = type === "flux" || type === "regard";
        const triade = type === "triade", gaz = type === "bulles";
        const nb = triade ? 3 : type === "comete" ? n : mental ? 4 : 6;
        const phase = sens * (t * (mental ? 5.2 : 3.9) + k);
        if (type === "eclipse" || type === "regard") {
            c.save();
            c.globalCompositeOperation = "source-over";
            const nuit = c.createRadialGradient(0,0,45,0,0,135);
            nuit.addColorStop(0, "#0b031dca"); nuit.addColorStop(1, "#120e2300");
            c.fillStyle = nuit;
            c.fillRect(-135,-135,270,270);
            c.restore();
            // Front d'aspiration de la lumière.
            for (let i = 0; i < 32; i++) {
                const f = (hasard(k+i)+t*1.6)%1, a = phase + 2.4*i;
                const d = 48 + 94*(1-f)**2;
                rayon(c,d*cos(a),d*sin(a),17,1.4,p[1],sin(PI*f)*0.82,a-0.44);
            }
        }
        if (type === "astre" || type === "flux") {
            for (let i = 0; i < n*3; i++) {
                const a = i*2.4 + k, f = (t + hasard(k+51+i))%1;
                const u = type === "flux" && sens > 0 ? 1-f : f;
                const d = 47 + u*(35 + 46*hasard(k+i));
                rayon(c,d*cos(a),d*sin(a),24,1.7,p[2],sin(PI*u)*0.87,a);
                rayon(c,d*cos(a),d*sin(a),40,7,p[1],sin(PI*u)*0.45,a);
            }
        }
        if (type === "astre" || type === "sceau") souffle(c, t, p, 137, k);
        for (let i = 0; i < 12; i++) {
            const a = tour*i/12 + phase*0.35;
            const r = 54 + 12*sin(5*t+i) + (aspiration ? 42*(1-t) : 0);
            const x = r*cos(a), y = r*sin(a);
            if (mental || gaz) {
                c.save();
                c.globalCompositeOperation = "source-over";
                rayon(c, x,y, 52,39, gaz ? "#37561c" : "#160831", 0.78, a+t, "brume", i%3);
                c.restore();
            }
            const col = triade ? [couleurs.feu,couleurs.glace,couleurs.foudre][Math.floor(i/4)] : p;
            rayon(c, x,y, 48, 28, col[0], gaz ? 0.76 : 0.54, a+PI/2+t*0.8, "brume", i%3);
            rayon(c, x,y, 48, 29, col[0], 0.38, a+PI/2);
        }
        for (let i = 0; i < nb && !gaz; i++) {
            const col = triade ? [couleurs.feu,couleurs.glace,couleurs.foudre][i] : p;
            const a = phase + tour*i/nb + 0.18*sin(i+6*t), u = sens > 0 ? t : 1-t;
            const b = aspiration ? 48 + 78*(1-sortie(u*0.85)) : 54 + sin(a*2 + 3*t)*6;
            for (let m = 0; m < 4; m++) {
                const q = new Path2D();
                const fin = 0.78 + 0.22 * sin(4*t + i + m);
                for (let j = 0; j <= 32; j++) {
                    const f = fin*j/32;
                    const theta = a - sens*f * (mental ? 2.87 : 1.39);
                    const r = b + f * (mental ? 55 : guerison ? 26 : 9) + f * (m-2)*6*sin(5*f+6*t+i) + m*1.35;
                    const tremblement = mental ? 2.1*sin(17*f+9*t+i)+0.8*sin(41*f+7*t) : 0;
                    q.lineTo((r+tremblement)*cos(theta), (r+tremblement)*sin(theta));
                }
                filament(c, q, col, m === 1 ? 0.91 : 0.38, (m === 1 ? 0.76 : 0.32) * (0.77+0.23*sin(i+t*9)));
            }
            flash(c, b*cos(a), b*sin(a), (triade ? 18 : 10)+4*cos(11*t+i), col, a+PI/2);
            if (guerison) {
                for (let j = 0; j < 5; j++) {
                    const v = (0.2*j + t) % 1;
                    const d = 86 - 44*v, a1 = a+0.68*v;
                    rayon(c, d*cos(a1), d*sin(a1), 18, 8, "#63ffac", sin(PI*v)*0.73, a1-0.86, "brume", j%3);
                    if (j === 0) flash(c, d*cos(a1), d*sin(a1), 7*sin(PI*v), couleurs.or, a1);
                }
            }
        }
        for (let i = 0; i < 26+n*3; i++) {
            const j = k+i*5, u = (hasard(j)+t)%1, s = sin(u*PI);
            const a = hasard(j+1)*tour + phase*0.62;
            const r = 49 + (aspiration && sens > 0 ? 1-u : u) * (22+hasard(j+2)*69);
            const x = r*cos(a), y = r*sin(a);
            const col = guerison && i%4 === 1 ? couleurs.or : p;
            if (gaz && i%4 === 0) {
                const taille = s*(2+hasard(j+3)*5);
                c.beginPath(); c.arc(x,y,taille,0,tour); c.lineWidth = 0.8; c.strokeStyle = col[1]+"c2"; c.stroke();
                rayon(c, x-taille/2,y-taille/2,taille*0.6,taille*0.5,col[2],0.95);
            } else if (i%6 === 0) flash(c,x,y, s*(3 + 4*hasard(j+4)), col, t*0.6);
            else {
                rayon(c,x,y,6,6,col[1],s*0.68);
                rayon(c,x,y,s*2.4,s*1.58,col[2],s,a);
            }
        }
    }
    function protection(c, t, p, lien, k) {
        const r = 51 + 14*(1-sortie(2*t)) + 3*sin(7*t);
        c.save();
        c.rotate(t*(lien ? 1.15 : -0.5));
        const couronne = c.createRadialGradient(0,0,r-21,0,0,r+16);
        couronne.addColorStop(0, p[0]+"00");
        couronne.addColorStop(0.47, p[1]+"64");
        couronne.addColorStop(0.56, p[2]+"ea");
        couronne.addColorStop(0.62, p[1]+"66");
        couronne.addColorStop(1, p[0]+"00");
        c.fillStyle = couronne;
        c.fillRect(-90,-90,180,180);
        if (lien) {
            for (let i = 0; i < 32; i++) {
                c.rotate(tour/32);
                c.beginPath(); c.ellipse(r,0,i%2 ? 3.9 : 1.3,7,0,0,tour);
                c.strokeStyle = "#392b26"; c.lineWidth = 3.6; c.stroke();
                c.strokeStyle = p[2]; c.lineWidth = 1.65; c.stroke();
            }
        } else {
            for (let i = 0; i < 24; i++) {
                c.rotate(tour/24);
                c.beginPath();
                for (let j = 0; j < 6; j++) c.lineTo(r-5+6*cos(j*PI/3), 7.6*sin(j*PI/3));
                c.closePath(); c.strokeStyle = p[1]+"a6"; c.lineWidth = 0.6; c.stroke();
                if (sin(i*0.52-t*8)>0.72) { c.fillStyle = p[1]+"54"; c.fill(); }
            }
        }
        c.restore();
        for (let i = 0; i < 3; i++) {
            const a = i*tour/3 + 4*t;
            flash(c,r*cos(a),r*sin(a),14,p,a+PI/2);
        }
        poussiere(c,t,p,24,51,48,k);
    }
    function dessiner(c, t, p, type, n, sens, k) {
        switch (type) {
        case "brasier": case "braise": return eruption(c,t,p,n,k,type === "braise");
        case "elan": case "puissant": case "vif": case "taille": case "revers": case "griffes": case "parade":
            return balayage(c,t,p,type,n,sens,k);
        case "tir":
            for (let i = 0; i < 21; i++) {
                const f = (t + hasard(i+k))%1;
                rayon(c,45+62*(1-f), (hasard(i+k+44)-0.5)*60*(1-f),12,1.3,p[1],sin(PI*f), (hasard(i+k+44)-0.5)*0.82);
            }
            return flash(c,44,0,22*t,p);
        case "choc":
            c.translate(46,0);
            flash(c,0,0,48*(1-t)**3,p,PI/2-0.18);
            rayon(c,0,0,62,41,p[0],1-t,0,"brume",1);
            return poussiere(c,t,p,n*4,120,0,k,4.6);
        case "gouttes":
            c.save();
            c.globalCompositeOperation = "source-over";
            for (let i = 0; i < n*4; i++) {
                const a = (hasard(i+k)-0.5)*4.6;
                const d = 43+sortie(t)*(13+hasard(i+k+51)*61);
                rayon(c,d*cos(a),d*sin(a),3+12*(1-t),2.8,"#a20b14",1,a);
            }
            c.restore();
            return;
        case "fracture": return fracture(c,t,p,n,k);
        case "arcs": return foudre(c,t,p,n,k);
        case "cristaux": case "bris":
            for (let i = 0; i < 10; i++) {
                const a = i*2.4+k, d = 45 + sortie(t)*32;
                rayon(c,d*cos(a),d*sin(a),40,31,p[1],0.54*(1-t),a+t,"brume",i%3);
            }
            souffle(c,t,p,137,k);
            return fragments(c,t,p,n,k);
        case "lien": case "rempart": return protection(c,t,p,type === "lien",k);
        default: return courant(c,t,p,type,n,sens,k);
        }
    }
    function peindre(o, calque, pos, angle, type, teinte, duree, n, retard = 0, sens = 1) {
        if (o.annulee() || !pos?.t) return;
        const p = couleurs[teinte], cote = pos.t * 3.9;
        const cadre = o.poser(calque, pos.x, pos.y, "width:"+cote+"px;height:"+cote+"px;z-index:"+Z.haut);
        const toile = document.createElement("canvas");
        toile.className = "anim-vfx";
        toile.dataset.motif = type;
        toile.width = toile.height = Math.min(600, Math.max(100, Math.ceil(cote * Math.min(2, window.devicePixelRatio || 1))));
        toile.style.cssText = "width:100%;height:100%;display:block";
        cadre.appendChild(toile);
        const c = toile.getContext("2d");
        if (!c) { cadre.remove(); return; }
        const unite = toile.width / 390, graine = Math.floor(Math.random()*32768);
        c.setTransform(unite, 0, 0, unite, toile.width/2, toile.height/2);
        c.lineJoin = c.lineCap = "round";
        const masque = c.createRadialGradient(0,0,20,0,0,51);
        masque.addColorStop(0, "#000");
        masque.addColorStop(0.5, "#000b");
        masque.addColorStop(1, "#0000");
        const vitesse = Math.max(0.05, Number(window.VITESSE_ANIMATIONS) || 1);
        const debut = performance.now() + retard / vitesse;
        // Réduire les particules des effets par case en zone.
        const quantite = pos.t < 45 && ["brasier","lotus"].includes(type) ? 3 : n;
        function tracer(maintenant) {
            if (!cadre.parentNode || o.annulee()) return;
            const t = (maintenant - debut) * vitesse / duree;
            if (t >= 1) { cadre.remove(); return; }
            requestAnimationFrame(tracer);
            if (t <= 0) return;
            c.clearRect(-195,-195,390,390);
            c.save();
            c.rotate(angle);
            c.globalCompositeOperation = "lighter";
            c.globalAlpha = clamp(t*16)*clamp((1-t)*4);
            dessiner(c,t,p,type,quantite,sens,graine);
            c.restore();
            c.globalCompositeOperation = "destination-out";
            c.fillStyle = masque;
            c.fillRect(-52,-52,104,104);
        }
        requestAnimationFrame(tracer);
    }
    // Le sillage suit le projectile du moteur, y compris au ralenti.
    function projectile(bille, id, sillage) {
        if (!sillage && id !== "boule-de-feu" && id !== "attaque-distance") return;
        const feu = id === "boule-de-feu" || sillage === "feu";
        const tir = id === "attaque-distance";
        const p = couleurs[sillage] || (feu ? couleurs.feu : couleurs.or);
        const toile = document.createElement("canvas");
        toile.width = 360; toile.height = 192;
        toile.style.cssText = "position:absolute;left:-400%;top:-190%;width:600%;height:480%;pointer-events:none";
        toile.className = tir ? "vol-lumiere" : "vol-" + (sillage || "feu");
        bille.appendChild(toile);
        const c = toile.getContext("2d");
        if (!c) return;
        c.translate(270,96);
        c.globalCompositeOperation = "lighter";
        const debut = performance.now();
        const vitesse = Math.max(0.05,Number(window.VITESSE_ANIMATIONS)||1);
        function vol(now) {
            if (!bille.parentNode) return;
            const t = (now-debut)*vitesse*0.003;
            c.clearRect(-270,-96,360,192);
            for (let i = 0; i < (feu ? 44 : 20); i++) {
                const u = (hasard(i) + t*(0.62 + 0.45*hasard(i+53)))%1;
                const x = -u*(tir ? 112 : 192), y = sin(6*u+i*5)*(tir ? u*12 : 8 + u*25);
                if (feu && i < 22) {
                    const d = 35-18*u;
                    rayon(c,x,y,d*1.68,d,"#ff4310",1-u,t+i,"flamme",i%3);
                } else if (sillage && i < 9) {
                    rayon(c,x,y,40,23,p[0],1-u,t+i,"brume",i%3);
                } else rayon(c,x,y,10,1.4,p[i%2+1],1-u);
            }
            if (sillage && !feu) {
                for (let i = 0; i < 3; i++) {
                    const q = new Path2D();
                    for (let j = 0; j < 20; j++) {
                        const y = sillage === "foudre" ? 22 * (hasard(Math.floor(9*t)*71+i*21+j)-0.5)
                            : 12 * sin(j*0.49+i*2.1-t*6);
                        q.lineTo(-j*8,y*(1-j/20));
                    }
                    filament(c,q,p,1.8,0.87);
                }
            }
            rayon(c,-38,0,100,tir ? 4 : 33,p[1],0.97);
            flash(c,0,0,tir ? 10 : 41,p);
            requestAnimationFrame(vol);
        }
        vol(debut);
    }
    // Distorsion mentale : les insignes et les fronts irisés sont mis en
    // cache. Seules les volutes et les décharges sont recalculées en vol.
    const psyche = ["#7324ff", "#cf68ff", "#ffedff"];
    function insigne(nom, l, h, peindre) {
        if (textures.has(nom)) return textures.get(nom);
        const toile = document.createElement("canvas");
        toile.width = l * 2; toile.height = h * 2;
        const c = toile.getContext("2d");
        c.setTransform(2,0,0,2,l,h);
        c.lineCap = c.lineJoin = "round";
        peindre(c);
        textures.set(nom,toile);
        return toile;
    }
    function cercle(c, r, couleur, epaisseur = 1) {
        c.beginPath(); c.arc(0,0,r,0,tour);
        c.strokeStyle = couleur; c.lineWidth = epaisseur; c.stroke();
    }
    function oeil(c, x, y, largeur, ouverture, angle = 0) {
        const image = insigne("iris", 112, 62, d => {
            const bord = new Path2D("M-43 0 Q0 -36 43 0 Q0 36 -43 0Z");
            d.fillStyle = "#220c4999"; d.fill(bord);
            d.shadowBlur = 13; d.shadowColor = "#b644ff";
            d.strokeStyle = "#d895ff"; d.lineWidth = 2.2; d.stroke(bord);
            d.strokeStyle = "#ffefff"; d.lineWidth = 0.86; d.stroke(bord);
            const g = d.createRadialGradient(0,0,0,0,0,16);
            for (const [f, col] of [[0,"#090721"],[0.34,"#18063a"],[0.45,"#8256fa"],[0.68,"#87edff"],[0.89,"#ffffff"],[1,"#e4a0ff"]]) g.addColorStop(f,col);
            d.beginPath(); d.arc(0,0,16,0,tour); d.fillStyle = g; d.fill();
            d.shadowBlur = 0;
            for (let i=0;i<36;i++) {
                d.rotate(tour/36);
                d.fillStyle = "#ffffff99"; d.fillRect(7,0,3+hasard(i)*5,0.65);
            }
            rayon(d,-4,-5,4,4,"#ffffff",1);
        });
        c.save(); c.translate(x,y); c.rotate(angle);
        const haut = largeur*0.56*clamp(ouverture);
        c.drawImage(image,-largeur/2,-haut/2,largeur,haut);
        c.restore();
    }
    function grimoireMental() {
        return insigne("sceau-mental", 222, 222, c => {
            c.shadowBlur = 6; c.shadowColor = "#dd74ff";
            for (const r of [51,54,64,68,80,83,98]) cercle(c,r, r===54 ? "#fff6ff" : "#e5a5ffbe", r===54 ? 1.25 : 0.56);
            c.setLineDash([0.6,2.4]); cercle(c,91,"#f2d5ffb3",1.3); c.setLineDash([]);
            c.strokeStyle = "#ffe6ff"; c.lineWidth = 0.72;
            for (let i=0;i<56;i++) {
                c.rotate(tour/56);
                const signe = new Path2D();
                signe.moveTo(-2.2,-71); signe.lineTo(-2.2,-77);
                signe.lineTo(i%3 ? 2 : 0,-75);
                signe.lineTo(-1,-72);
                if (i%2) { signe.moveTo(2,-77); signe.lineTo(2,-71); }
                if (i%5) { signe.moveTo(-3,-74); signe.lineTo(3,-74); }
                c.stroke(signe);
                c.fillStyle = "#ffdbff";
                c.fillRect(-0.4,-87,0.8, i%2 ? 1.1 : 2);
            }
            for (let i=0;i<8;i++) {
                c.rotate(PI/4);
                c.stroke(new Path2D("M-7 -84 L0 -104 7 -84 M-4 -89 L0 -95 4 -89 0 -84Z"));
                flash(c,0,-94,4,psyche);
            }
        });
    }
    function frontIrise() {
        return insigne("refraction", 470, 470, c => {
            c.globalCompositeOperation = "lighter";
            for (let i=0;i<96;i++) {
                const a = i*tour/96;
                c.save(); c.rotate(a);
                const force = 0.27 + 0.39*hasard(i) + 0.2*cos(a*7);
                rayon(c,200,0,14,30,"#a34eff",0.26*force,0,"brume",i%3);
                for (const [ecart,col,largeur] of [[6,"#ff6935",1.8],[1,"#8fffbb",1.5],[-3,"#497bff",2.4],[-6,"#af5aff",0.9]]) {
                    c.beginPath();
                    for (let j=0;j<=7;j++) {
                        const t=j/7*tour/96, u=a+t;
                        const r = 200 + ecart*(0.6+0.48*sin(u*9)) + 1.8*sin(u*13)+0.87*sin(u*31)+0.37*sin(87*u);
                        c.lineTo(r*cos(t),r*sin(t));
                    }
                    c.strokeStyle=col+"37"; c.lineWidth=largeur*3.3; c.globalAlpha=clamp(force); c.stroke();
                    c.strokeStyle=col+"c9"; c.lineWidth=largeur; c.stroke();
                }
                c.restore();
            }
        });
    }
    // Les extrémités restent solidaires des pions, quelle que soit la portée.
    function filaments(c, longueur, amplitude, temps, charge) {
        const nb = 20, alpha = c.globalAlpha;
        c.save();
        c.globalCompositeOperation = "lighter";
        for (let i=0;i<nb;i++) {
            const q = new Path2D(), f = i/nb;
            const phase = i*7.7 + temps*6, volute = (f-0.44)*2;
            const coeur = i < 3;
            for (let j=0;j<=60;j++) {
                const u = charge*j/60;
                const hauteur = sin(PI*u)**0.78;
                const pli = sin(6.7*u-temps*4.2) + 0.29*sin(15*u+temps*6.4);
                const bruit = sin(26*u+phase)*0.24 + cos(51*u-phase)*0.12 + sin(119*u+phase)*0.055;
                const deplacement = coeur ? 0.08*sin(17*u+phase) + bruit*0.11
                    : volute*(0.6*cos(10*u+temps*4)+0.91*bruit)+0.32*sin(9*u+phase)+bruit*0.31;
                q.lineTo(u*longueur,hauteur*(pli*0.57+deplacement)*amplitude);
            }
            const g=c.createLinearGradient(0,0,longueur,0);
            g.addColorStop(0,"#ffe7ff");
            g.addColorStop(0.35,coeur ? "#83e3ff" : "#a940f8");
            g.addColorStop(0.68,coeur ? "#69acff" : "#c248ff");
            g.addColorStop(1,"#f2aeff");
            c.globalAlpha = alpha*(coeur ? 0.69 : 0.41);
            c.strokeStyle = g; c.lineWidth = coeur ? 1.65 : 0.96; c.stroke(q);
            if (i%4===0) {
                c.lineWidth = 7; c.globalAlpha = alpha*0.093; c.stroke(q);
            }
        }
        c.restore();
    }
    // Le cache reste indépendant du niveau de zoom. Les coordonnées logiques
    // des dessins sont converties seulement à la création du calque.
    function planMental(o, calque, motif, x, y, l, h, unite, z, duree, dessin, angle = 0) {
        if (o.annulee() || !unite) return;
        const cadre = o.poser(calque,x,y,"width:"+l*unite+"px;height:"+h*unite+"px;z-index:"+z+";transform:translate(-50%,-50%) rotate("+angle+"rad)");
        const toile = document.createElement("canvas");
        toile.className = "anim-vfx";
        toile.dataset.motif = motif;
        const resolution = Math.min(1.75, (window.devicePixelRatio || 1)*unite, 1440/l, 920/h);
        toile.width = Math.max(1,Math.round(l*resolution));
        toile.height = Math.max(1,Math.round(h*resolution));
        toile.style.cssText = "width:100%;height:100%;display:block";
        cadre.appendChild(toile);
        const c = toile.getContext("2d");
        if (!c) { cadre.remove(); return; }
        c.setTransform(toile.width/l,0,0,toile.height/h,toile.width/2,toile.height/2);
        c.lineJoin=c.lineCap="round";
        const debut = performance.now(), vitesse = Math.max(0.05, Number(window.VITESSE_ANIMATIONS)||1);
        function tracer(maintenant) {
            if (!cadre.parentNode || o.annulee()) return;
            const ms = (maintenant-debut)*vitesse;
            if (ms>=duree) { cadre.remove(); return; }
            requestAnimationFrame(tracer);
            if (ms<=0) return;
            c.clearRect(-l/2,-h/2,l,h);
            c.save();
            c.globalAlpha = clamp(ms/100)*clamp((duree-ms)/240);
            dessin(c,ms,ms/duree);
            c.restore();
        }
        requestAnimationFrame(tracer);
    }
    function incantationMentale(o, sc, a) {
        const unite = a.t/100;
        // La pénombre se limite au plateau et ne capte aucun clic.
        const ombre = o.poser(sc.calque,0,0,"width:100%;height:100%;transform:none;z-index:"+Z.bas+";background:radial-gradient(ellipse,#260b43a8,#0b011ef0);opacity:0");
        o.jouerPuisRetirer(ombre, [{opacity:0},{opacity:0.36,offset:0.22},{opacity:0.4,offset:0.7},{opacity:0}], {duration:1430});
        planMental(o,sc.calque,"invocation",a.x,a.y,500,500,unite,Z.haut,1430,(c,ms,t)=>{
            const s = sortie(ms/370), r = 0.68+0.32*s;
            c.globalCompositeOperation="lighter";
            for (let i=0;i<16;i++) {
                const f = i*2.4+1.6*t, d = (69+19*sin(i+6*t))*r;
                rayon(c,d*cos(f),d*sin(f),45,26,"#9524ff",0.58,f+t*2,"brume",i%3);
                rayon(c,d*cos(f),d*sin(f),45,24,"#a335ff",0.27,f);
            }
            c.save(); c.rotate(-0.74*t); c.scale(r,r);
            c.drawImage(grimoireMental(),-111,-111,222,222);
            c.restore();
            // Les extrémités des axes brillent à chaque pulsation de la voix.
            const pulsation = 0.5+0.5*cos(0.037*ms);
            for (let i=0;i<4;i++) {
                const a = i*PI/2-0.74*t;
                rayon(c,86*r*cos(a),86*r*sin(a),76,1.7,"#da69ff",0.88,a);
                flash(c,94*r*cos(a),94*r*sin(a),9+5*pulsation,psyche,a);
            }
            c.save();
            c.globalAlpha *= 0.39;
            const cote = 180+280*t;
            c.drawImage(frontIrise(),-cote/2,-cote/2,cote,cote);
            c.restore();
            poussiere(c,t,psyche,45,145,54,183);
            c.globalCompositeOperation="source-over";
            oeil(c,0,76*r,57,sortie((ms-100)/230));
            c.globalAlpha *= 0.52;
            for (const [i,x,y,taille] of [[0,-197,77,64],[1,117,166,43],[2,202,-35,31]]) {
                oeil(c,x,y+7*sin(4*t+i),taille,clamp((ms-200-i*80)/180),0.18*sin(i+3*t));
            }
        });
    }
    function lienMental(o, sc, a, b, arrivee, touchee) {
        const v=axe(a,b), unite=a.t/100;
        if (!unite || v.d < a.t*0.64) return;
        // Le lien s'élève du bord du sceau et touche le bord intérieur du
        // portrait. En cas d'esquive il se défait avant la cible.
        const depart=0.36*a.t, fin=touchee ? 0.22*b.t : 0.64*b.t;
        const distance=Math.max(0,v.d-depart-fin);
        if (!distance) return;
        const x=a.x+(depart+distance/2)*v.ux, y=a.y+(depart+distance/2)*v.uy;
        const l=distance/unite, amplitude=Math.min(51,l*0.32);
        planMental(o,sc.calque,"lien-mental",x,y,l+144,208,unite,Z.haut+1,arrivee+(touchee ? 575 : 70),(c,ms)=>{
            const u=clamp((ms-170)/(arrivee-170)), charge=lisse(u);
            const impulsion=clamp((ms-arrivee)/160);
            c.translate(-l/2,0);
            c.globalAlpha *= clamp((ms-80)/130);
            c.globalCompositeOperation="lighter";
            flash(c,0,0,15+4*sin(ms*0.034),psyche);
            if (!charge) return;
            const temps=ms/1000;
            for (let i=0;i<17;i++) {
                const f=(i/17+temps*1.72)%1;
                if (f>charge) continue;
                const d=sin(PI*f)*amplitude;
                const dy=d*(sin(6.7*f-temps*4.2)*0.57+0.16*sin(15*f+temps*6.4));
                rayon(c,l*f,dy,27+d*0.31,15+d*0.4,"#9226ff",0.43,f*4+temps,"brume",i%3);
                rayon(c,l*f,dy,l/14+7,15+d*0.5,"#612cfe",0.43);
            }
            filaments(c,l,amplitude,temps,charge);
            const avance=amplitude*sin(PI*charge)**0.78*0.57*(sin(6.7*charge-temps*4.2)+0.29*sin(15*charge+temps*6.4));
            flash(c,charge*l,avance,(touchee ? 15 : 9)+impulsion*7,psyche,0.2);
        },v.angle);
    }
    function impactMental(o, sc, b) {
        const unite=b.t/100;
        // Les anneaux s'étendent sous les autres pions. Leurs couleurs
        // décalées suivent les crêtes comme les reflets d'une lentille.
        planMental(o,sc.calque,"refraction",b.x,b.y,680,680,unite,Z.bas+1,745,(c,ms,t)=>{
            c.globalCompositeOperation="lighter";
            for (let i=0;i<5;i++) {
                const u=clamp((ms-i*63)/530);
                if (!u || u===1) continue;
                const d=46+234*(1-(1-u)**1.43);
                c.save(); c.scale(1,0.94);
                c.globalAlpha *= clamp(u*9)*clamp((1-u)*2.1)*(i%2 ? 0.53 : 0.94);
                c.rotate(i*2.4+u*0.36);
                c.drawImage(frontIrise(),-1.17*d,-1.17*d,2.34*d,2.34*d);
                c.restore();
            }
            for (let i=0;i<22;i++) {
                const a=i*2.4+t*0.43, d=61+sortie(t)*(43+72*hasard(i));
                rayon(c,d*cos(a),d*sin(a),61,38,"#7e25ff",0.54*(1-t),a+1.3,"brume",i%3);
            }
            // De courtes décharges courent dans la frange de la première onde.
            const cycle=Math.floor(ms/90);
            for (let i=0;i<8;i++) {
                const k=cycle*151+i*17, a=i*2.4+t*0.2;
                const trait=new Path2D();
                const portee=(51+hasard(k)*118)*sortie(ms/230);
                for (let j=0;j<=15;j++) {
                    const d=57+portee*j/15, f=a+0.12*sin(j*0.37+i)+0.13*(hasard(k+j)-0.5);
                    trait.lineTo(d*cos(f),d*sin(f));
                }
                filament(c,trait,psyche,0.65, (0.25+hasard(k+3)*0.66)*(1-t));
            }
            poussiere(c,t,psyche,64,204,53,753);
            c.globalCompositeOperation="source-over";
            c.globalAlpha *= 0.58;
            for (const [x,y,taille] of [[57,-157,76],[-89,129,42],[156,56,48]]) {
                oeil(c,x,y+9*sin(t*4),taille,clamp(ms/170),0.12*cos(t*5));
            }
        });
        planMental(o,sc.calque,"rupture-mentale",b.x,b.y,304,304,unite,Z.haut,730,(c,ms,t)=>{
            c.globalCompositeOperation="lighter";
            const d=53+2.7*sin(t*23);
            for (let i=0;i<21;i++) {
                const a=i*tour/21+t*0.44;
                const r=d+12+7*sin(i*7+6*t);
                rayon(c,r*cos(a),r*sin(a),39,24,"#b446ff",0.71,a+sin(t*3+i),"brume",i%3);
                rayon(c,d*cos(a),d*sin(a),24,24,"#a84bff",0.46);
            }
            for (let i=0;i<9;i++) {
                const q=new Path2D();
                for (let j=0;j<=96;j++) {
                    const angle=j*tour/96;
                    const r=d+2*i+sin(angle*12+ms*0.017+i)*i*0.92+hasard(i*99+j)*i;
                    q.lineTo(r*cos(angle),r*sin(angle));
                }
                c.strokeStyle=i===0?"#fae7ff":"#e596ff68";
                c.lineWidth=i===0 ? 1.65 : 0.72; c.stroke(q);
            }
            for (let i=0;i<18;i++) {
                const a=2.4*i+t*0.4;
                const r=d+sin(i+5*t)*6;
                flash(c,r*cos(a),r*sin(a),4+hasard(i)*9,psyche,a);
            }
            rayon(c,0,0,62,62,"#a722ff",0.44*(1-t));
            poussiere(c,t,psyche,27,73,53,821);
        });
    }

    const signes = {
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
        const symbole = texte.replaceAll("\ufe0f", "");
        const d = signes[symbole];
        if (!d) return texte;
        return '<svg width=".78em" height=".78em" viewBox="0 0 48 48" style="display:block;filter:drop-shadow(0 0 4px '+(couleur || "#ffdf80")+')"><path d="'+d+'" fill="#fff6d8" fill-rule="evenodd"/></svg>';
    }
    // Le profil lance la préparation. Le catalogue déclenche les frappes
    // et les explosions au contact, en fonction des résultats du combat.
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
        "mots-de-pouvoir": {},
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

    window.creerVfxCombat = (nom, sc, o) => {
        // Onde de choc remplace le souffle du Studio. Le jeu garde « puissant ».
        if (nom === "attaque-lourde") return;
        // Ondes psychiques dessine les deux cercles du Studio. Le jeu garde son incantation.
        if (nom === "mots-de-pouvoir") return;
        // La chaîne ramifiée du Studio dessine déjà le départ et le contact.
        if (nom === "attaque-foudre") return;
        // La Flamme dansante du Studio dessine son propre départ, sans déplacer le pion.
        const flammeDansante = nom === "boule-de-feu";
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
        if (id === "mots-de-pouvoir") incantationMentale(o, sc, a);
        if (profil.depart && !flammeDansante) dessin(cible ? b : a, ...profil.depart);
        if (profil.suite) dessin(cible ? b : a, ...profil.suite);
        if (id === "soin-etale") {
            (sc.cibles?.length ? sc.cibles : [sc.lanceur]).forEach(el => sur(el, "laurier", "soin", 1250, 10));
        }
        if (jeu && id === "illusion-brisee") dessin(a, "bris", "magie", 710, 10);
        // Les particules et le pion anticipent le contact au même instant. Le pas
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
        if (magie[id] && !flammeDansante && id !== "attaque-zone") incanter(axe(a, b), ...magie[id]);
        if (id === "attaque-distance") dessin(a, "tir", "or", 425, 1);
        if (id === "attaque-lourde") dessin(a, "puissant", "or", 510, 1, 485);
        let numeroElan = 0;
        function elan(el, de, vers, options) {
            if (!["coup-epee", "attaque-legere", "coup-critique", "attaque-opportunite", "pugiliste", "inertie-martiale", "attaque-zombie", "impact-cinetique"].includes(id)) return;
            const v = axe(de, vers), t = de.t, sens = ++numeroElan % 2 ? 1 : -1;
            const d = Math.min(v.d * 0.32, t * (options.portee || 0.64));
            const duree = options.duree || 560, frappe = options.frappe || 0.59;
            const rapide = id === "attaque-legere";
            const souffle = rapide ? "vif" : id === "coup-critique" ? "puissant" : "elan";
            if (!["pugiliste", "attaque-zombie", "impact-cinetique"].includes(id)) {
                const temps = Math.min(440, duree * 0.88, 1.88 * duree * frappe);
                direction(de, v.angle, souffle, id === "coup-critique" ? "or" : "acier", temps, 1, duree * frappe - temps * 0.53, sens);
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
            relierEsprits: (de, vers, ms, touchee) => lienMental(o, sc, de, vers, ms, touchee),
            rompreEsprit: pos => impactMental(o, sc, pos),
            chargerZone: pos => incanter(axe(a, pos), ...magie[id]),
            projectile: (bille, sillage) => projectile(bille, id, sillage) };
    };
})();
