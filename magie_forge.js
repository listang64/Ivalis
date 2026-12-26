// La feuille reste immobile. Le contenu des deux pages se résorbe dans le
// sceau de la reliure puis se reforme autour de lui, avec les mêmes étoiles.
const tour = Math.PI * 2;
const lisser = x => x * x * (3 - 2 * x);

function tracerSceau(c, r, temps, force) {
    c.save();
    c.rotate(temps * .7);
    c.scale(r, r);
    c.globalAlpha = force;
    c.lineWidth = .012;
    c.strokeStyle = "#ffda79";
    c.shadowBlur = 6;
    c.shadowColor = "#dd5400";
    for (const rayon of [.67, .93, 1]) {
        c.beginPath();
        c.arc(0, 0, rayon, 0, tour);
        c.stroke();
    }
    c.strokeStyle = "#fff6cb";
    c.beginPath();
    for (let i = 0; i < 48; i++) {
        c.moveTo(0, -.99);
        c.lineTo(0, i % 4 ? -.95 : -.84);
        c.rotate(tour / 48);
    }
    for (let i = 0; i < 8; i++) {
        c.moveTo(0, -.85);
        c.lineTo(.18, -.4);
        c.lineTo(0, -.24);
        c.lineTo(-.18, -.4);
        c.closePath();
        c.rotate(tour / 8);
    }
    c.stroke();
    c.restore();
}

function creerLueurs(c, rayon) {
    const toile = c.canvas;
    const astres = Array.from({length: 190}, () => ({
        x: Math.random() * 2 - 1, y: Math.random() * 2 - 1,
        taille: .5 + Math.random() ** 3 * 2.5, phase: Math.random() * tour
    }));
    const halo = c.createRadialGradient(0, 0, 0, 0, 0, rayon);
    halo.addColorStop(0, "#fffde6");
    halo.addColorStop(.08, "#ffeb9d");
    halo.addColorStop(.31, "#ffb433a8");
    halo.addColorStop(.68, "#da54034a");
    halo.addColorStop(1, "#9a250000");
    return (t, centre, largeur, hauteur) => {
        c.clearRect(0, 0, toile.width, toile.height);
        c.save();
        c.translate(centre.x, centre.y);
        const force = Math.sin(Math.PI * t);
        const ouverture = Math.abs(2 * t - 1);
        c.fillStyle = halo;
        c.globalAlpha = force ** 3;
        c.fillRect(-rayon, -rayon, 2 * rayon, 2 * rayon);
        tracerSceau(c, rayon * (.25 + .22 * force), t, force ** 2);
        // Les filaments suivent les mêmes orbites à l'aller et au retour.
        c.scale(largeur, hauteur);
        c.lineWidth = 1 / largeur;
        for (let i = 0; i < 8; i++) {
            c.rotate(tour / 8);
            c.beginPath();
            c.moveTo(0, 0);
            c.bezierCurveTo(.12, -.3 * force, .48, .22 * force, .98, 0);
            c.globalAlpha = .55 * force * Math.sin(Math.PI * ouverture);
            c.strokeStyle = "#ffda75";
            c.stroke();
        }
        c.restore();
        c.save();
        c.translate(centre.x, centre.y);
        for (const a of astres) {
            const k = ouverture ** (1.2 + a.taille * .24);
            const angle = (1 - k) * (1.6 + a.phase * .25);
            const x = (a.x * Math.cos(angle) - a.y * Math.sin(angle)) * k * largeur;
            const y = (a.x * Math.sin(angle) + a.y * Math.cos(angle)) * k * hauteur;
            const s = a.taille * (.88 + .48 * Math.sin(t * 19 + a.phase));
            c.globalAlpha = Math.min(1, force * 2) * .85;
            c.fillStyle = "#e88724";
            c.fillRect(x-s, y-s, 2*s, 2*s);
            c.fillStyle = "#fffbd0";
            c.fillRect(x-s*2, y-.6, 4*s, 1.2);
            c.fillRect(x-.6, y-s*2, 1.2, 4*s);
        }
        // Éclat bref, limité au centre du sceau quand la nouvelle page se forme.
        const eclat = force ** 24;
        c.globalAlpha = eclat;
        c.fillStyle = "#fffbe1";
        c.shadowBlur = 12;
        c.shadowColor = "#ffb81d";
        c.beginPath();
        for (let i = 0; i < 8; i++) {
            const longueur = rayon * eclat * (i % 2 ? .14 : .34);
            c.moveTo(-2, 0);
            c.quadraticCurveTo(0, -longueur * .18, 0, -longueur);
            c.quadraticCurveTo(0, -longueur * .18, 2, 0);
            c.rotate(tour / 8);
        }
        c.fill();
        c.restore();
    };
}

// La fenêtre du Grimoire occupe l'écran entier. Son point de convergence
// reste celui du livre, même quand le livre est placé en bas de l'écran.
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
    const dessiner = creerLueurs(c, rect.height * .39);
    const fenetre = () => document.querySelector("#modale-grimoire-techniques.depuis-forge");
    const livre = [gauche, droite];
    const actives = new Set(livre);
    function surfaces() {
        const f = fenetre();
        if (!f?.getClientRects().length) return livre;
        // Bloquer les appuis à travers la fenêtre tant qu’elle se recompose.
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
            el.style.filter = `brightness(${1 + (1-u)*1.8}) blur(${(1-u)**2 * 5}px)`;
        }
    }
    document.body.append(toile);
    gauche.inert = droite.inert = true;
    try {
        let cibles = surfaces();
        if (cibles !== livre) reveler(livre, 0);
        let change = false;
        const debut = performance.now();
        while (true) {
            const maintenant = await new Promise(requestAnimationFrame);
            if (!gauche.isConnected || !surPlace()) break;
            const t = Math.max(0, Math.min(1, (maintenant - debut) / 1180));
            if (!change && t >= .5) {
                reveler(cibles, 0);
                changer();
                change = true;
                cibles = surfaces();
            }
            const u = lisser(Math.abs(2*t - 1));
            reveler(cibles, u);
            dessiner(t, centre, rect.width, rect.height / 2);
            if (t >= 1) break;
        }
    } finally {
        toile.remove();
        for (const el of actives) {
            el.inert = false;
            for (const cle of ["opacity", "filter", "--centre-forge", "--rayon-forge"]) el.style.removeProperty(cle);
        }
    }
}
