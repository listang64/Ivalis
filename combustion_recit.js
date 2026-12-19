// Le masque et les flammes partagent le même front de combustion. Le texte
// reste celui du formulaire, y compris le passage visible après défilement.
const borner = x => Math.max(0, Math.min(1, x));

function bruitPapier() {
    const grains = Float32Array.from({ length: 256 * 256 }, () => Math.random() - .5);
    return (x, y) => {
        const i = Math.floor(x), j = Math.floor(y);
        const a = i & 255, b = (i + 1) & 255, c = (j & 255) << 8, d = ((j + 1) & 255) << 8;
        const u = x - i, v = y - j;
        return (grains[c+a] * (1-u) + grains[c+b] * u) * (1-v)
             + (grains[d+a] * (1-u) + grains[d+b] * u) * v;
    };
}

function preparerFeu(feuille, toile) {
    // Une résolution de simulation bornée, indépendante de la densité Retina.
    const r = feuille.getBoundingClientRect();
    const echelle = Math.min(.74, 360 / r.width, 350 / r.height);
    const w = Math.round(r.width * echelle), h = Math.round(r.height * echelle);
    const marge = 35, haut = 94;
    const W = toile.width = w + 2 * marge, H = toile.height = h + haut + 20;
    Object.assign(toile.style, {
        left: -100 * marge/w + "%", top: -100 * haut/h + "%",
        width: 100 * W/w + "%", height: 100 * H/h + "%"
    });
    const ctx = toile.getContext("2d");
    const masque = document.createElement("canvas");
    masque.width = w;
    masque.height = h;
    const m = masque.getContext("2d"), papier = m.createImageData(w,h);
    const pixels = ctx.createImageData(W,H);
    const bruit = bruitPapier(), arrivee = new Float32Array(w*h);
    const cendres = [];
    let dernier = 0, pic = 0;

    // Le feu prend au bas de la feuille, remonte les côtés puis se rejoint
    // en haut. Plusieurs échelles de bruit déchirent les bords calcinés.
    for (let y=0, i=0; y<h; y++) for (let x=0; x<w; x++, i++) {
        const u=x/w, v=y/h;
        const delai = Math.min(
            Math.hypot((u-.83)*1.23, (v-1)*.86),
            .09 + Math.hypot((u-.06)*1.18, (v-.92)*.88),
            .26 + Math.hypot((u-1)*1.25, v-.16),
            .38 + Math.hypot(u*1.25, v-.05)
        );
        const fibre = .18*bruit(x/44,y/45) + .086*bruit(x/16,y/14) + .035*bruit(x/5,y/6) + .015*bruit(x,y);
        arrivee[i] = Math.max(.005, delai + fibre);
        pic = Math.max(pic, arrivee[i]);
        if (Math.random() < .0019) cendres.push({ x:x+marge, y:y+haut, i, souffle:Math.random(), vie: .1 + .2*Math.random() });
    }

    // La chaleur se déplace vers le haut et se dissipe. Le courant d'air
    // dévie les langues de feu à mesure qu'elles s'éloignent du papier.
    let chaleur = new Float32Array(W*H), suivante = new Float32Array(W*H);
    function dessiner(temps) {
        const dt = Math.max(.45, Math.min(3, (temps-dernier)/16.67));
        dernier = temps;
        const t = temps/1620, seuil = (t-.015)*pic/.75;
        const rgba = pixels.data;
        rgba.fill(0);
        for (let y=0; y<H-1; y++) {
            const ligne = y-haut, vent = .75 * Math.sin(y*.049+temps*.004);
            for (let x=2; x<W-2; x++) {
                const k=y*W+x, p=k*4;
                const col = x-marge, i = ligne*w+col;
                let bord = -1;
                if (ligne>=0 && ligne<h && col>=0 && col<w) {
                    bord = arrivee[i]-seuil;
                    papier.data[i*4+3] = 255*borner(bord*230+.5);
                    if (bord>0 && bord<.085) {
                        rgba[p] = 32 + 64*borner((bord-.02)*20);
                        rgba[p+1] = 11;
                        rgba[p+2] = 3;
                        rgba[p+3] = 248*borner((.085-bord)*18);
                    }
                }
                const source = Math.abs(bord)<.021;
                // Échantillonnage bilinéaire pour éviter les colonnes de pixels.
                const courant = bruit(x*.062,(y+temps*.16)*.033);
                const dx = (vent*.56 + 2.85*courant) * dt;
                const sx = Math.max(1, Math.min(W-2, x+dx));
                const sy = Math.min(H-1.01, y+(2.9+bruit(x*.062,temps*.005)*3.9)*dt);
                const j = (sy|0)*W + (sx|0), a = sx-(sx|0), b = sy-(sy|0);
                let feu = (chaleur[j]*(1-a)+chaleur[j+1]*a)*(1-b)
                    + (chaleur[j+W]*(1-a)+chaleur[j+W+1]*a)*b;
                if (feu>0) {
                    const perte = .063 + .092*bruit(x*.14,(y+temps*.17)*.046);
                    feu = Math.max(0, feu - dt*perte) * borner(Math.min(x,W-x,y)/14);
                }
                if (source) {
                    const foyer = 1.16 + courant*.57 + .45*bruit(x*.15,y*.17+temps*.012);
                    feu = Math.max(feu, foyer * borner(1.3-Math.abs(bord)*65));
                }
                suivante[k] = feu;
                if (feu<.025) continue;
                const intensite = feu*(.96 + .24*courant);
                rgba[p] = 255*borner(intensite*3.2);
                rgba[p+1] = 255*borner((intensite-.23)*1.15);
                rgba[p+2] = 255*borner((intensite-.68)*1.45);
                rgba[p+3] = 255*borner(intensite*1.66);
            }
        }
        [chaleur,suivante] = [suivante,chaleur];
        m.putImageData(papier,0,0);
        const url = 'url("' + masque.toDataURL() + '")';
        feuille.style.webkitMaskImage = feuille.style.maskImage = url;
        ctx.putImageData(pixels,0,0);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.shadowBlur = 5;
        ctx.shadowColor = "#ff6818";
        for (const grain of cendres) {
            const age = (t-.015-.75*arrivee[grain.i]/pic)/grain.vie;
            if (age<0 || age>1) continue;
            const x = grain.x+age*(grain.souffle-.5)*53 + 4*Math.sin(grain.i+age*7);
            const y = grain.y-age*(34+grain.souffle*60);
            ctx.globalAlpha = 1-age*age;
            ctx.fillStyle = age<.4 ? "#fff6ac" : "#ff882e";
            ctx.fillRect(x,y,.6+grain.souffle,1.3+grain.souffle*1.6);
        }
        ctx.restore();
        toile.style.opacity = borner((1-t)*6);
    }
    return dessiner;
}

export async function consumerFeuillet(dialogue, son) {
    if (!dialogue.open || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const feuille = dialogue.querySelector(".feuillet-recit");
    const toile = document.createElement("canvas");
    toile.className = "feu-recit";
    toile.setAttribute("aria-hidden", "true");
    dialogue.append(toile);
    let cadre, secours;
    try {
        const dessiner = preparerFeu(feuille, toile);
        dialogue.classList.add("combustion");
        son("feuillet-en-flammes");
        const debut = performance.now();
        await new Promise((fin, erreur) => {
            const animer = maintenant => {
                if (!dialogue.isConnected || !dialogue.open || maintenant-debut>=1620) return fin();
                try { dessiner(maintenant-debut); } catch (e) { erreur(e); return; }
                cadre = requestAnimationFrame(animer);
            };
            cadre = requestAnimationFrame(animer);
            secours = setTimeout(fin, 1850);
        });
    } finally {
        clearTimeout(secours);
        cancelAnimationFrame(cadre);
        toile.remove();
        feuille.style.removeProperty("mask-image");
        feuille.style.removeProperty("-webkit-mask-image");
        dialogue.classList.remove("combustion");
    }
}
