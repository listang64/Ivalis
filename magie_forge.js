// Entrelacs en relief au-dessus du titre Ivalis sur la couverture.
// Les deux derniers traits passent par-dessus les boucles centrales.
function graverEmbleme() {
    const plaque = document.createElement("canvas");
    plaque.width = plaque.height = 380;
    const c = plaque.getContext("2d");
    if (!c) return null;
    const cuivre = c.createLinearGradient(98, 42, 250, 289);
    for (const [pos, teinte] of [[0,"#713317"],[.19,"#e39757"],[.35,"#8c4123"],
        [.51,"#ffba78"],[.64,"#a35029"],[.81,"#e3985b"],[1,"#6b2b13"]]) cuivre.addColorStop(pos, teinte);
    c.translate(0, 17);
    c.lineJoin = c.lineCap = "round";
    function graver(d) {
        const trait = new Path2D(d);
        for (const [largeur, couleur, dy] of [[17,"#35170f",3],[15,"#5a2415",0],
            [11,cuivre,0],[3,"#ffe1ab",-3],[2,"#713117",4]]) {
            c.save();
            c.translate(0, dy);
            c.lineWidth = largeur;
            c.strokeStyle = couleur;
            c.stroke(trait);
            c.restore();
        }
    }
    graver("M155 181 Q105 168 101 151 Q91 135 94 113 Q141 122 155 181 Z");
    graver("M224 180 Q236 128 283 119 Q271 165 224 180 Z");
    graver("M171 207 C118 176 98 190 44 216 C84 235 111 258 158 225 Q184 203 201 171 C233 112 209 87 187 42 C165 96 138 123 188 181");
    graver("M159 224 Q216 258 190 305 Q155 265 192 233 C246 176 277 190 338 217 Q281 251 227 215");
    graver("M126 241 Q120 261 126 279 Q155 281 173 260 M207 261 Q225 279 253 276 Q259 246 235 231");
    graver("M157 224 Q182 200 191 182");
    graver("M175 163 Q190 186 213 211");
    return plaque;
}

const lisser = x => x * x * (3 - 2 * x);
const cadre = () => new Promise(requestAnimationFrame);

// Des grains très fins, avec un halo diffus sous les plus lumineux.
// En attente, la poussière reste en suspension autour du cuivre.
function poussiere(c, largeur, hauteur) {
    const embleme = graverEmbleme();
    const taille = hauteur * .53;
    const grains = Array.from({length: 2050}, () => ({
        angle: Math.random() * Math.PI * 2, phase: Math.random() * Math.PI * 2,
        distance: Math.sqrt(Math.random()), rayon: .24 + Math.random() ** 3 * .7,
        couleur: ["#793417","#d58038","#ffc276","#fff1b1"][Math.floor(Math.random()*4)]
    }));
    const halo = c.createRadialGradient(0,0,0,0,0,taille);
    halo.addColorStop(0, "#ffe6b9");
    halo.addColorStop(.32, "#fcb363c9");
    halo.addColorStop(.72, "#dd61072a");
    halo.addColorStop(1, "#cc580000");
    return (t, force) => {
        c.clearRect(-c.canvas.width, -c.canvas.height, c.canvas.width*2, c.canvas.height*2);
        c.globalAlpha = force * (.9 + .09 * Math.cos(t * 4));
        c.fillStyle = halo;
        c.fillRect(-taille,-taille,taille*2,taille*2);
        for (const g of grains) {
            const vague = Math.sin(g.phase + t * 2);
            const angle = g.angle + force * (1.3 + .4 * vague) + t * .42;
            const bord = .14 + .66 * g.distance ** 2 + .09 * vague;
            const r = (1-force) * g.distance * 1.38;
            const x = Math.cos(angle) * (r * largeur + force * bord * taille);
            const y = Math.sin(angle) * (r * hauteur + force * bord * taille) + 10 * vague;
            const a = force * (.51 + .37 * Math.sin(g.phase + t * 4)) * (1 - .6 * g.distance ** 4);
            if (g.rayon > .68) {
                c.globalAlpha = a * .09;
                c.fillStyle = "#ffae3d";
                c.beginPath();
                c.arc(x,y,g.rayon*5,0,Math.PI*2);
                c.fill();
            }
            c.globalAlpha = a;
            c.fillStyle = g.couleur;
            c.beginPath();
            c.arc(x,y,g.rayon,0,Math.PI*2);
            c.fill();
        }
        if (embleme) {
            const cote = taille * (.82 + force * .18);
            c.globalAlpha = Math.min(1, force * 1.8);
            c.drawImage(embleme,-cote/2,-cote/2,cote,cote);
        }
    };
}

// Deux phases indépendantes du temps de lecture de la base. Le nouveau
// contenu reste masqué jusqu'au rendu, même si la lecture prend plusieurs secondes.
export async function transmuter(gauche, droite, changer, surPlace) {
    if (gauche.inert) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return changer();
    const rect = gauche.getBoundingClientRect();
    const centre = {x:rect.right, y:rect.top + rect.height / 2};
    const toile = document.createElement("canvas");
    toile.className = "sceau-forge";
    toile.setAttribute("aria-hidden", "true");
    toile.width = innerWidth;
    toile.height = innerHeight;
    const c = toile.getContext("2d");
    if (!c) return changer();
    c.translate(centre.x, centre.y);
    const dessiner = poussiere(c, rect.width, rect.height / 2);
    const livre = [gauche, droite];
    const actives = new Set(livre);
    function surfaces() {
        const f = document.querySelector("#modale-grimoire-techniques.depuis-forge");
        if (!f?.getClientRects().length) return livre;
        toile.style.pointerEvents = "auto";
        actives.add(f);
        f.inert = true;
        f.style.setProperty("--centre-forge", centre.x + "px " + centre.y + "px");
        return [f];
    }
    function reveler(elements, u) {
        for (const el of elements) {
            el.style.setProperty("--rayon-forge", (142 * u - 38) + "%");
            el.style.opacity = Math.min(1, u * 2);
        }
    }
    document.body.append(toile);
    gauche.inert = droite.inert = true;
    const debut = performance.now();
    const ici = () => gauche.isConnected && surPlace();
    const annuler = document.createElement("button");
    try {
        let cibles = surfaces();
        if (cibles !== livre) reveler(livre, 0);
        async function phase(entree) {
            const depart = performance.now();
            while (ici()) {
                const maintenant = await cadre();
                const t = Math.max(0, Math.min(1, (maintenant - depart) / 540));
                const u = lisser(entree ? t : 1-t);
                reveler(cibles, u);
                dessiner((maintenant - debut)/1000, 1-u);
                if (t >= 1) break;
            }
        }
        await phase(false);
        if (!ici()) return;
        const resultat = changer();
        cibles = surfaces();
        reveler(cibles, 0);
        let pret = false, erreur;
        Promise.resolve(resultat).then(() => { pret = true; }, e => { erreur = e; pret = true; });
        const attente = performance.now();
        annuler.className = "annuler-sceau-forge";
        annuler.textContent = "Annuler";
        annuler.onclick = () => {
            window.GRIMOIRE_TECHNIQUES.fermer();
            cibles = livre;
            pret = true;
        };
        do {
            const maintenant = await cadre();
            if (!ici()) {
                if (cibles !== livre) window.GRIMOIRE_TECHNIQUES.fermer();
                return;
            }
            dessiner((maintenant - debut)/1000, 1);
            if (!pret && maintenant - attente > 2000 && !annuler.isConnected) document.body.append(annuler);
        } while (!pret || performance.now() - attente < 140);
        annuler.remove();
        if (erreur) throw erreur;
        await phase(true);
    } finally {
        annuler.remove();
        toile.remove();
        for (const el of actives) {
            el.inert = false;
            for (const cle of ["opacity", "--centre-forge", "--rayon-forge"]) el.style.removeProperty(cle);
        }
    }
}
