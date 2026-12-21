// Décomposition de la frise au départ d'un détour. Une même carte d'érosion
// commande la transparence du dessin et l'instant de départ de chaque grain.
const L = 576,
    H = 340;
const palette = ["#482410", "#91542a", "#c98e48", "#efb95f", "#ffe19d", "#fff4d2"];

// Temps en secondes depuis le vote. Le vent avance à vitesse constante.
// Dans le dernier quart, il ralentit uniquement si le lieu manque encore.
const DUREE = 5.6;
const RALENTIR_APRES = DUREE * 0.75;
const RESERVE = DUREE - RALENTIR_APRES;

export function progressionSable(t, pretA = Infinity) {
    if (t <= RALENTIR_APRES) return { front: t / DUREE, souffle: 1 };
    const attente = Math.max(0, Math.min(t, pretA) - RALENTIR_APRES);
    // Tant qu'on attend, la distance restante décroît exponentiellement.
    // À la réponse, prolonger la pente exacte atteinte, sans rattrapage.
    const vitesse = Math.exp(-attente / RESERVE) / DUREE;
    const reste = Math.max(0, DUREE + attente - t);
    const souffle = Math.min(1, reste / RESERVE);
    return { front: 1 - reste * vitesse, souffle: souffle * souffle * (3 - 2 * souffle) };
}

function relief() {
    const seuil = new Float32Array(L * H);
    // Du bruit à différentes échelles donne des volutes et un bord friable.
    for (const pas of [96, 40, 16, 6, 2]) {
        const largeur = Math.ceil(L / pas) + 1;
        const g = Float32Array.from({ length: largeur * (Math.ceil(H / pas) + 1) }, () => Math.random() - 0.5);
        for (let y = 0; y < H; y++) {
            const b = (y % pas) / pas,
                ligne = Math.floor(y / pas) * largeur;
            for (let x = 0; x < L; x++) {
                const i = ligne + Math.floor(x / pas),
                    a = (x % pas) / pas;
                const haut = g[i] * (1 - a) + g[i + 1] * a;
                const bas = g[i + largeur] * (1 - a) + g[i + largeur + 1] * a;
                seuil[y * L + x] += (haut * (1 - b) + bas * b) * 0.021 * Math.sqrt(pas);
            }
        }
    }
    for (let i = 0; i < seuil.length; i++) {
        const x = (i % L) / L,
            y = Math.floor(i / L) / H;
        seuil[i] = Math.max(
            0.014,
            Math.min(0.986, 0.04 + 0.91 * (1 - x) + 0.092 * (y - 0.5) + seuil[i] + 0.037 * (Math.random() - 0.5)),
        );
    }
    return seuil;
}

export function disperser(source, vent) {
    const c = vent.getContext("2d");
    const masque = document.createElement("canvas");
    masque.width = L;
    masque.height = H;
    const m = masque.getContext("2d", { willReadFrequently: true });
    m.drawImage(source, 0, 0, L, H);
    const matiere = m.getImageData(0, 0, L, H),
        pixels = matiere.data,
        seuil = relief();
    const grains = [];
    // Échantillonnage du dessin réel, y compris les filets d'or et les lettres.
    for (let i = 0; i < seuil.length; i += 3) {
        if (pixels[4 * i + 3] < 60) continue;
        const l = pixels[4 * i] * 0.55 + pixels[4 * i + 1] * 0.45;
        grains.push({
            x: 2 * (i % L) + 2 * Math.random(),
            y: 2 * Math.floor(i / L) + Math.random() * 2,
            debut: seuil[i],
            taille: 0.6 + Math.random() ** 3 * 1.95,
            couleur: palette[Math.min(5, Math.floor(l / 75 + Math.random() * 3))],
            vitesse: 65 + Math.random() * 260,
            phase: Math.random() * Math.PI * 2,
            duree: 0.58 + Math.random() * 1.08,
            depart: null,
        });
    }
    for (let i = 0; i < pixels.length; i += 4) pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
    grains.sort((a, b) => a.debut - b.debut);
    const actifs = [];
    let suivant = 0, pretA = Infinity;
    return (t, pret) => {
        if (pret && pretA === Infinity) pretA = t;
        const { front, souffle } = progressionSable(t, pretA);
        c.clearRect(0, 0, vent.width, vent.height);
        c.save();
        c.translate(192, 108);
        if (front < 1) {
            c.drawImage(source, 0, 0);
            for (let i = 0; i < seuil.length; i++) pixels[i * 4 + 3] = 128 + (seuil[i] - front) * 9500;
            m.putImageData(matiere, 0, 0);
            c.globalCompositeOperation = "destination-in";
            c.drawImage(masque, 0, 0, L * 2, H * 2);
            c.globalCompositeOperation = "source-over";
        }
        // Un saut de temps en arrière-plan ne doit pas produire une rafale
        // de dizaines de milliers de grains au retour sur l'onglet.
        while (suivant < grains.length && grains[suivant].debut < front) {
            const g = grains[suivant++];
            if (g.debut < front - 0.07 || actifs.length >= 10500) continue;
            g.depart = t;
            actifs.push(g);
        }
        let n = 0;
        for (const g of actifs) {
            const age = t - g.depart,
                f = age / g.duree;
            if (f >= 1) continue;
            const turbulence = Math.sin(g.phase + age * 7);
            const vague = Math.sin(g.y * 0.034 + g.x * 0.007 - t * 3.1);
            const x = g.x + age * g.vitesse * (0.6 + age) + f * 20 * turbulence;
            const y = g.y + f * (46 * vague + 34 * turbulence - 125) + age * age * 26;
            if (x > 1336 || y < -104) continue;
            actifs[n++] = g;
            c.globalAlpha = (1 - f * f) * 0.91;
            c.fillStyle = g.couleur;
            c.fillRect(x, y, g.taille * (1 + 0.45 * f), g.taille);
        }
        actifs.length = n;
        // Dans une longue attente, continuer de soulever une poussière fine
        // au-dessus des derniers fragments, même quand le front ralentit.
        if (front > 0.55 && souffle > 0) {
            const densite = Math.min(1, (front - 0.55) * 4) * souffle;
            for (let i = 0; i < 650; i++) {
                const f = (t * (0.22 + (i % 13) * 0.02) + i * 0.618034) % 1;
                const y = 320 + 265 * Math.sin(i * 37) + 28 * Math.sin(i * 0.27 + t * 2) - 85 * f;
                const x = 1152 * (1 - front) + 650 * f + 64 * Math.sin(i * 4 + t);
                c.globalAlpha = 0.72 * densite * Math.sin(Math.PI * f);
                c.fillStyle = palette[2 + (i % 4)];
                c.fillRect(x, y, 1 + (i % 3) * 0.55, 1.3);
            }
        }
        c.restore();
        return { voile: 1 - front + 0.14 * front * souffle, fini: souffle === 0 && actifs.length === 0 };
    };
}
