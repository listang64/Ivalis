// Atmosphère de la frise. Les points d'émission sont repérés sur le panorama
// entier (1070 × 355), avant le recadrage et le déplacement de la caméra.
const { sin, cos, exp, PI } = Math;
const fraction = x => x - Math.floor(x);
const borne = x => Math.max(0, Math.min(1, x));
const lisse = x => x * x * (3 - 2 * x);
const melange = (a, b, f) => a + (b - a) * f;
const variation = i => fraction(sin(i * 73.41 + 8.29) * 43758.54);

// Précalcul unique d'un petit volume de poussière. Chaque tranche absorbe
// la lumière des tranches supérieures et masque une partie du fond. On ne
// refait pas cette intégration à chaque image sur les tablettes.
const N = 112;
async function volume() {
    const champ = new Float32Array(65536);
    let graine = 417;
    for (let i = 0; i < champ.length; i++) {
        graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0;
        champ[i] = graine / 4294967296 - 0.5;
    }
    function bruit(x, y) {
        const a = Math.floor(x), b = Math.floor(y);
        const u = lisse(x - a), v = lisse(y - b);
        const p = (a & 255) + (b & 255) * 256;
        return melange(melange(champ[p], champ[(p + 1) & 65535], u),
            melange(champ[(p + 256) & 65535], champ[(p + 257) & 65535], u), v);
    }
    const alpha = new Float32Array(N * N), lumiere = new Float32Array(N * N);
    let debut = performance.now();
    for (let k = 0; k < 16; k++) {
        if (performance.now() - debut >= 4) {
            await new Promise(resolve => setTimeout(resolve, 0));
            debut = performance.now();
        }
        const z = (k - 7.5) / 8;
        const ombre = new Float32Array(N + 1);
        for (let y = 0; y < N; y++) {
            const v = (y + 0.5) * 2 / N - 1;
            for (let x = N - 1; x >= 0; x--) {
                const u = (x + 0.5) * 2 / N - 1;
                const r = u * u + v * v + z * z;
                if (r >= 1) continue;
                const a = u * 3 + z * 0.64 + 37, b = v * 3 + 6 - z * 0.46;
                const f = bruit(a, b) + 0.52 * bruit(b * 2.3, a * 2.3)
                    + 0.27 * bruit(a * 5, b * 5) + 0.14 * bruit(b * 11, a * 11);
                const densite = borne(0.49 - r + f * 1.16) * (1 - r);
                const i = x + y * N;
                ombre[x] = 0.64 * ombre[x] + 0.36 * ombre[x + 1] + densite * 0.13;
                const poids = (1 - alpha[i]) * (1 - exp(-densite * 0.75));
                lumiere[i] += poids * exp(-ombre[x]);
                alpha[i] += poids;
            }
        }
    }
    return { alpha, lumiere };
}

const palettes = {
    sable: [[199, 101, 46], [255, 238, 173]],
    lune: [[36, 44, 91], [179, 212, 255]],
    soufre: [[51, 29, 45], [247, 185, 74]],
    cendre: [[24, 15, 44], [207, 114, 55]],
    vapeur: [[166, 209, 250], [248, 255, 255]],
};
const regionsAnimees = new Set([1, 2, 5, 6]);
let matiere, calcul;
export function preparerAtmosphere(id) {
    if (!regionsAnimees.has(id)) return;
    calcul ??= volume().then(resultat => { matiere = resultat; });
    return calcul;
}
const textures = new Map();
function texture(nom) {
    if (textures.has(nom)) return textures.get(nom);
    const [ombre, clair] = palettes[nom];
    const toile = document.createElement("canvas");
    toile.width = toile.height = N;
    const c = toile.getContext("2d");
    const pixels = c.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
        const a = matiere.alpha[i];
        if (!a) continue;
        const f = matiere.lumiere[i] / a;
        for (let j = 0; j < 3; j++) pixels.data[i * 4 + j] = melange(ombre[j], clair[j], f);
        pixels.data[i * 4 + 3] = 255 * a;
    }
    c.putImageData(pixels, 0, 0);
    textures.set(nom, toile);
    return toile;
}

function nuage(c, jour, soir, nuit, x, y, w, h, angle, opacite) {
    if (!matiere || opacite < 0.004) return;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(w / N, h / N);
    const alpha = c.globalAlpha * opacite;
    if (nuit < 1) {
        c.globalAlpha = alpha * (1 - nuit);
        c.drawImage(texture(jour), -N / 2, -N / 2);
    }
    if (nuit > 0) {
        c.globalAlpha = alpha * nuit;
        c.drawImage(texture(soir), -N / 2, -N / 2);
    }
    c.restore();
}

// Une même brise porte les trois plans. On intègre ses variations dans
// le temps pour que les grains ne changent jamais brusquement de direction.
const souffle = t => t + 0.38 * sin(t * 0.76) + 0.16 * sin(t * 1.17);
const dunes = [[129, 190], [232, 222], [386, 235], [550, 196], [670, 174], [937, 241], [1066, 219]];
function dunesAuVent(c, t, nuit) {
    const vent = souffle(t);
    for (const [x, y] of dunes) {
        const loin = y < 200;
        const force = (loin ? 0.54 : 1) * (0.65 + 0.35 * cos(t * 0.76 + x * 0.008));
        for (let i = 0; i < 8; i++) {
            const s = variation(x + i);
            const u = fraction(vent * (0.15 + s * 0.08) + variation(y + i));
            const vol = sin(PI * u);
            nuage(c, "sable", "lune", nuit, x - (loin ? 74 : 106) * u, y - (3 + 10 * s) * vol * force,
                (i % 2 ? 1 : -1) * (34 + u * 147), 7 + u * (12 + 30 * s) * force,
                0.10 * cos(PI * u) + 0.04 * sin(t * 0.55 + i), 0.35 * force * vol);
        }
    }
    for (let i = 0; i < 26; i++) {
        const s = variation(i);
        const x = 1530 * fraction(variation(i + 42) - vent * (30 + 22 * s) / 1530) - 230;
        const levee = 0.5 + 0.5 * sin(x * 0.008 + t * 0.76 + i * 0.27);
        nuage(c, "sable", "lune", nuit, x, 279 - 29 * s * levee,
            (i % 2 ? 1 : -1) * (210 + 250 * s), 26 + levee * (28 + 54 * s),
            0.09 * sin(t * 0.52 + i), 0.09 + levee * 0.17);
    }
}

// Les filets de sable glissent sur le sol et les grains retombent vite.
export function sableProche(c, t, distance, nuit) {
    const alpha = c.globalAlpha;
    const vent = souffle(t);
    for (let i = 0; i < 11; i++) {
        const s = variation(i + 203);
        const x = 1680 * fraction(variation(i + 231) - (vent * (38 + 18 * s) + distance) / 1680) - 290;
        const levee = 0.5 + 0.5 * cos(t * 0.76 + x * 0.004 + i * 0.3);
        nuage(c, "sable", "lune", nuit, x, 324 - 8 * levee,
            250 + 185 * s, 24 + 44 * levee, 0.045 * cos(t * 0.53 + i), 0.09 + 0.15 * levee);
    }
    c.fillStyle = `rgb(${255 - nuit * 62}, ${228 - nuit * 8}, ${156 + nuit * 99})`;
    for (let i = 0; i < 120; i++) {
        const s = variation(i + 117);
        const x = 1120 * fraction(variation(i) - (vent * (36 + 32 * s) + distance) / 1120) - 10;
        const u = fraction(variation(i + 21) + vent * (0.38 + s * 0.28));
        const arc = 4 * u * (1 - u);
        const y = 322 - (3 + 32 * variation(i + 39) ** 2) * arc;
        c.globalAlpha = alpha * (0.16 + 0.27 * s) * arc;
        c.fillRect(x, y, 0.65 + s, 0.45 + 0.55 * s);
    }
    c.globalAlpha = alpha;
}

// Les deux réseaux de foudre peints dans le ciel. Les branches secondaires
// s’éclairent moins fortement que la décharge principale.
const eclairs = [
    [
        [[575,51],[564,55],[557,55],[555,58],[543,60],[540,63],[532,63],[526,71],[524,80],[529,85],[526,93],[529,102],[537,106],[540,113],[538,120],[543,127]],
        [[532,63],[522,61],[517,59],[506,66],[486,65],[475,72],[462,70],[440,76]],
        [[526,71],[516,74],[509,69],[504,67],[494,77],[483,82]],
        [[526,93],[521,98],[513,101],[509,107],[507,115],[493,126],[490,136]],
        [[572,36],[559,35],[551,41],[542,40],[536,32],[524,27],[526,19],[521,13],[514,11],[510,0]],
    ],
    [
        [[1022,0],[1014,12],[1003,15],[1000,18],[1002,21],[995,31],[982,34],[976,39],[972,39],[966,48],[960,54],[953,54],[948,61],[952,66],[948,72],[942,79],[940,86],[925,92],[911,94],[899,110]],
        [[976,39],[962,38],[957,35],[943,34],[934,39],[919,40],[915,47],[905,50],[905,56],[893,64],[888,71]],
        [[960,54],[967,58],[969,64],[977,67],[986,74],[999,73],[1010,82],[1019,85]],
        [[977,67],[973,81],[969,88]],
        [[940,86],[943,93],[942,97]],
    ],
];
// Les intervalles irréguliers sont indépendants du cycle de la lumière.
const orage = [[1.14, 0, 0.96], [4.85, 1, 0.85], [8.14, 0, 0.7], [10.58, 1, 1], [15.33, 1, 0.68], [18.5, 0, 0.88]];
function foudre(c, t, nuit) {
    for (const [debut, cote, force] of orage) {
        const age = t % 22 - debut;
        if (age < 0 || age > 1.18) continue;
        const alpha = c.globalAlpha * force * (1 - 0.24 * nuit);
        const pic = s => s < 0 ? 0 : lisse(borne(s * 36)) * exp(-10 * s);
        const flash = pic(age - 0.13) + (force > 0.82 ? 0.57 * pic(age - 0.36) : 0);
        const lueur = 0.4 * lisse(borne(age / 0.16)) * exp(-3.9 * age) + flash;
        c.save();
        c.globalCompositeOperation = "screen";
        c.globalAlpha = alpha * lueur;
        const x = cote ? 959 : 521;
        const halo = c.createRadialGradient(x, 58, 1, x, 58, 172);
        halo.addColorStop(0, "#e1ddff");
        halo.addColorStop(0.35, "#aa82ffbc");
        halo.addColorStop(1, "#8142ff00");
        c.fillStyle = halo;
        c.fillRect(x - 172, 0, 344, 230);
        if (flash > 0.008) {
            for (const [index, points] of eclairs[cote].entries()) {
                const f = flash * (index ? 0.62 : 1);
                c.beginPath();
                c.moveTo(...points[0]);
                for (let j = 1; j < points.length; j++) {
                    const [a, b] = points[j - 1], [d, e] = points[j];
                    const bruit = 2.4 * (variation(j + debut + index) - 0.5);
                    c.lineTo((a + d) * 0.5 + bruit, (b + e) * 0.5 - bruit);
                    c.lineTo(d, e);
                }
                for (const [taille, couleur, intensite] of [[11, "#9867ff", 0.21], [4, "#c8acff", 0.49], [1.4, "#ffffff", 1.5]]) {
                    c.lineWidth = taille;
                    c.strokeStyle = couleur;
                    c.globalAlpha = alpha * borne(f * intensite);
                    c.stroke();
                }
            }
        }
        c.restore();
    }
}

// Les gaz montent à la verticale puis s'étalent sous le vent. La face
// éclairée des volutes est tournée vers la lave, en bas du panache.
function panache(c, t, nuit) {
    c.save();
    c.translate(708, 74);
    const alpha = c.globalAlpha;
    const pulsation = 0.5 + 0.32 * sin(t * 3.2) + 0.18 * sin(t * 7.3);
    for (let i = 0; i < 53; i++) {
        const s = variation(i + 73);
        const u = fraction(variation(i + 12) + t * (0.105 + 0.052 * s));
        const altitude = 51 * (1 - exp(-6.1 * u));
        const x = -228 * u * u + (s - 0.5) * (31 + 76 * u) + 10 * sin(7 * u + i);
        const y = -altitude - 5 + (variation(i) - 0.5) * 29 * u + 6 * sin(t + i);
        const rayon = 29 + 82 * Math.sqrt(u) + s * 44;
        nuage(c, "soufre", "cendre", nuit, x, y,
            rayon * (1 + u) * (i % 2 ? 1 : -1), -rayon * 0.83,
            0.36 * sin(t * 0.8 + i) - 0.24, 0.64 * lisse(borne(u * 18)) * (1 - lisse(u)));
    }
    c.globalCompositeOperation = "lighter";
    const halo = c.createRadialGradient(0, -6, 0, 0, -6, 65);
    halo.addColorStop(0, "#ffbd4afa");
    halo.addColorStop(0.39, "#f7370677");
    halo.addColorStop(1, "#e7260000");
    c.globalAlpha = alpha * (0.56 + 0.41 * pulsation);
    c.fillStyle = halo;
    c.fillRect(-65, -71, 130, 130);
    c.fillStyle = "#ffb349";
    for (let i = 0; i < 68; i++) {
        const s = variation(i + 99);
        const u = fraction(variation(i) + t * (0.62 + 0.82 * s));
        const x = (variation(i + 40) - 0.5) * (24 + u * 156) - u * u * 28;
        const y = -4 - (21 + 54 * s) * u * (3.3 - 3.2 * u);
        c.globalAlpha = alpha * (1 - u) * (0.72 + 0.26 * sin(t * 12 + i));
        c.fillRect(x, y, 0.7 + s, 1 + 1.7 * s);
    }
    c.restore();
}

// Lèvre gauche, hauteur, largeur, dénivelé et dérive de chaque chute.
const chutesForet = [
    [718, 170, 7, 33, -8], [807, 132, 9, 73, -22],
    [817, 129, 17, 74, -18], [835, 126, 11, 72, -10],
    [851, 124, 6, 62, -8], [873, 121, 4, 60, -10],
];
const chutesEnclave = [
    [315, 211, 38, 48, 3], [411, 154, 22, 30, -7],
    [477, 177, 37, 61, -12], [546, 120, 25, 45, -9],
    [575, 109, 32, 132, -20], [642, 100, 14, 115, -12],
    [683, 95, 20, 92, -15], [752, 158, 19, 70, -12],
    [796, 230, 29, 34, -6], [934, 223, 25, 28, -7],
    [725, 275, 68, 15, -7], [841, 275, 88, 24, -6],
];
function cascades(c, t, nuit, chutes) {
    const alpha = c.globalAlpha;
    for (const [x, y, largeur, hauteur, derive] of chutes) {
        // La nappe se courbe en haut puis accélère en tombant.
        for (let i = 0; i < 2 * largeur; i++) {
            const s = variation(i + x);
            const u = fraction(variation(y + i) + t * (6 + s * 3) / Math.sqrt(hauteur));
            const v = Math.max(0, u - 0.12);
            const depart = x + s * largeur;
            c.globalAlpha = alpha * sin(PI * u) * (0.15 + 0.36 * variation(i));
            c.strokeStyle = i % 4 ? "#e4fdff" : "#508ab8";
            c.lineWidth = 0.45 + variation(i + 100);
            c.beginPath();
            c.moveTo(depart + derive * v, y + hauteur * v * v);
            c.lineTo(depart + derive * u, y + hauteur * u * u);
            c.stroke();
        }
        c.globalAlpha = alpha;
        const brume = Math.min(42, hauteur * 0.64);
        for (let i = 0; i < 5; i++) {
            const u = fraction(i / 5 + 0.64 * t);
            const base = x + derive + largeur * variation(i + y);
            nuage(c, "vapeur", "vapeur", 0, base + 9 * u, y + hauteur - u * brume * 0.47,
                largeur + u * brume, brume * (0.5 + u), 0.29 * sin(i + t), (0.33 - 0.13 * nuit) * sin(PI * u));
        }
    }
}

export function milieu(c, id, t, nuit, dx, haut) {
    if (!regionsAnimees.has(id)) return;
    c.save();
    c.translate(-dx, -haut);
    c.scale(1310 / 1070, 434 / 355);
    if (id === 2) {
        foudre(c, t, nuit);
        panache(c, t, nuit);
    }
    if (id === 5) dunesAuVent(c, t, nuit);
    if (id === 1) cascades(c, t, nuit, chutesForet);
    if (id === 6) cascades(c, t, nuit, chutesEnclave);
    c.restore();
}
