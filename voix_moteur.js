// (v654) Nico : « Crée-moi un super algorithme pour ça qui sera utilisé plus tard pour le chat en direct dans le récit »
// LE MODIFICATEUR DE VOIX. Ce fichier ne dépend de rien : il se charge dans la page (les quatre voix, la mesure
// d'un extrait), dans le fil audio du navigateur (AudioWorklet, en bas du fichier) et dans Node (les bancs).
//
// Comment il change une voix sans la rendre robotique :
//   1. il suit la HAUTEUR de la voix toutes les 5 ms, puis repère chaque battement des cordes vocales ;
//   2. pour chaque battement, il sépare ce que font les cordes vocales (le « résidu ») de ce que fait la gorge
//      (un filtre, recalculé à chaque battement) ;
//   3. il repose les battements plus serrés ou plus espacés (voix plus aiguë ou plus grave) et allonge ou raccourcit
//      la gorge À PART : c'est ce qui distingue une voix de femme d'une voix d'homme accélérée ;
//   4. il ajoute les petites irrégularités d'une vraie voix, puis le souffle et le grain rauque demandés.
// Le retard est de 60 ms, constant : assez court pour parler en direct.
//
// EN DIRECT, DANS LE VOCAL (v655, vocal.js) : le micro → le filtre → la piste envoyée aux autres joueurs.
//   const filtre = await creerFiltreVoix(ctx);  filtre.regler(filtreDe(hero.voix));  filtre.profiler(hero.voix.origine);
//   La voix gardée sur un personnage : { base, reglages, origine } — la voix de départ (une des quatre, ou "nature" : la
//   sienne), les huit tirettes, et la voix du joueur mesurée d'avance. Sans `origine`, elle est suivie en direct.

const PI = Math.PI;

/** Les tirettes : bornes, pas, unité, et ce qu'on entend à chaque bout. */
export const TIRETTES = [
    { cle: "hauteur", nom: "Hauteur", unite: "Hz", min: 65, max: 330, pas: 1, bas: "grave", haut: "aiguë" },
    { cle: "gorge", nom: "Gorge", unite: "cm", min: 12.5, max: 20.5, pas: 0.1, bas: "féminine", haut: "masculine" },
    { cle: "bouche", nom: "Bouche", unite: "", signe: true, min: -100, max: 100, pas: 1, bas: "ronde", haut: "souriante" },
    { cle: "rauque", nom: "Grain rauque", unite: "%", min: 0, max: 100, pas: 1, bas: "lisse", haut: "éraillée" },
    { cle: "souffle", nom: "Souffle", unite: "%", min: 0, max: 100, pas: 1, bas: "nette", haut: "voilée" },
    { cle: "melodie", nom: "Mélodie", unite: "%", min: 40, max: 160, pas: 1, bas: "posée", haut: "chantante" },
    { cle: "chaleur", nom: "Chaleur", unite: "dB", signe: true, min: -8, max: 10, pas: 0.5, bas: "mince", haut: "ronde" },
    { cle: "eclat", nom: "Éclat", unite: "dB", signe: true, min: -10, max: 10, pas: 0.5, bas: "sourde", haut: "brillante" }
];

/** Les quatre voix. `timbre` : la couleur propre à chacune ([fréquence, décibels, largeur]), que les tirettes ne touchent pas ; `gain` : même volume pour toutes. */
export const VOIX = [
    { cle: "callisto", nom: "Callisto", genre: "f", dit: "claire et voilée, un rien cassée",
        reglages: { hauteur: 226, gorge: 13.8, bouche: 70, rauque: 24, souffle: 30, melodie: 115, chaleur: 2, eclat: 1.5 }, timbre: [[900, -2, 0.9], [3300, 2.5, 1]], gain: 0 },
    { cle: "medee", nom: "Médée", genre: "f", dit: "basse et envoûtante, de velours",
        reglages: { hauteur: 178, gorge: 14.5, bouche: -60, rauque: 40, souffle: 24, melodie: 92, chaleur: 4, eclat: -1.5 }, timbre: [[450, 2, 0.8], [2200, -2, 0.9]], gain: -1.6 },
    { cle: "lysandre", nom: "Lysandre", genre: "m", dit: "jeune et éraillée, qui porte loin",
        reglages: { hauteur: 134, gorge: 16.9, bouche: 40, rauque: 38, souffle: 20, melodie: 112, chaleur: -1, eclat: 2 }, timbre: [[300, -2.5, 0.8], [2700, 3.5, 0.9]], gain: 1.8 },
    { cle: "charon", nom: "Charon", genre: "m", dit: "profonde et rocailleuse",
        reglages: { hauteur: 84, gorge: 18.9, bouche: -65, rauque: 42, souffle: 14, melodie: 86, chaleur: 3, eclat: -1.5 }, timbre: [[220, 2, 0.8], [1200, -2, 0.9]], gain: 0 }
];

/** (v655) Ce que `regler` attend, pour une voix gardée sur un personnage : { base, reglages }. */
export function filtreDe({ base, reglages }) {
    const v = VOIX.find((x) => x.cle === base);
    return { reglages, timbre: v ? v.timbre : [], gain: v ? v.gain : 0, nature: false };
}

/** La longueur de gorge probable d'une voix, d'après sa hauteur habituelle : 17,2 cm en dessous de 140 Hz, 14,6 cm au-dessus de 185 Hz. */
export const gorgeProbable = (hz) => 17.2 - 2.6 * Math.min(1, Math.max(0, (hz - 140) / 45));

/** Filtre passe-bas à phase nulle (2n + 1 points). */
function passeBas(coupe, fs, n) {
    const b = new Float64Array(2 * n + 1), a = 2 * coupe / fs; let s = 0;
    for (let i = -n; i <= n; i++) s += b[i + n] = (i ? Math.sin(PI * a * i) / (PI * i) : a) * (0.5 + 0.5 * Math.cos(PI * i / (n + 1)));
    return b.map((v) => v / s);
}

/** Levinson-Durbin : le filtre (p coefficients, dans `a`) dont l'autocorrélation est R ; rend l'énergie qui reste. */
function levinson(R, p, a) {
    a.fill(0); a[0] = 1; let E = R[0] = R[0] * 1.00001 + 1e-9;
    for (let i = 1; i <= p; i++) {
        let k = R[i]; for (let j = 1; j < i; j++) k += a[j] * R[i - j]; k = -k / E;
        for (let j = 1; j <= i >> 1; j++) { const u = a[j] + k * a[i - j], w = a[i - j] + k * a[j]; a[j] = u; a[i - j] = w; }
        a[i] = k; E *= 1 - k * k;
    }
    return E;
}

/* ===== 1. LA HAUTEUR : ressemblance de la voix avec elle-même, décalée d'une période ===== */
/** Une trame toutes les 5 ms. Chaque trame garde huit périodes possibles ; le chemin le plus régulier l'emporte (15 ms d'avance). */
class Hauteur {
    constructor(fs) {
        this.Q = Math.max(1, Math.round(fs / 12000)); this.fd = fs / this.Q;
        this.pas = Math.round(this.fd * 0.005); this.W = Math.round(this.fd * 0.018);
        this.tmin = Math.floor(this.fd / 520); this.tmax = Math.ceil(this.fd / 62);
        this.S = 1 << 14; this.x = new Float32Array(this.S); this.e = new Float64Array(this.S + 1);
        this.base = 0; this.n = 0; this.k = 0; this.niv = 1e-6;
        this.phi = new Float64Array(this.tmax - this.tmin + 3);
        this.ct = new Float64Array(72); this.cp = new Float64Array(72); this.cc = new Float64Array(72); this.cb = new Int32Array(72); this.cn = new Int32Array(8);
        this.f0 = new Float64Array(1024); this.am = new Float64Array(1024); this.nf = 0;          // f0[k & 1023], et son poids (un bruit faible compte peu) ; nf = nombre de trames décidées
    }
    pousser(v) {
        if (this.n - this.base >= this.S) {
            const d = this.S - (this.S >> 2), e0 = this.e[d];
            this.x.copyWithin(0, d); this.e.copyWithin(0, d); this.base += d;
            for (let i = 0; i <= this.S >> 2; i++) this.e[i] -= e0;
        }
        const i = this.n - this.base; this.x[i] = v; this.e[i + 1] = this.e[i] + v * v; this.n++;
        while (this.k * this.pas + Math.ceil((this.W + this.tmax) / 2) + 2 < this.n) this.trame();
    }
    trame() {
        const { x, e, W, tmin, tmax, phi, ct, cp, cc, cb, cn } = this, c = this.k * this.pas - this.base, h = W >> 1;
        const E = c >= h ? (e[c + h] - e[c - h]) / W : 0;
        this.am[this.k & 1023] = Math.min(0.02, Math.sqrt(E)); this.niv = Math.max(this.niv * 0.9985, E); const eps = (this.niv * 3e-4 + 1e-9) * W;
        let mx = 0;
        for (let t = tmin - 1; t <= tmax + 1; t++) {
            const s = c - ((W + t) >> 1); let f = 0;
            if (s >= 0) {
                let q = 0; for (let a = s, b = s + t, z = s + W; a < z; a++, b++) q += x[a] * x[b];
                f = q / Math.sqrt((e[s + W] - e[s] + eps) * (e[s + t + W] - e[s + t] + eps));
            }
            phi[t - tmin + 1] = f; if (f > mx) mx = f;
        }
        const r = (this.k & 7) * 9, av = ((this.k + 7) & 7) * 9, na = this.k ? cn[(this.k + 7) & 7] : 0, poids = 0.4 / tmax; let nc = 0;
        for (let t = tmin; t <= tmax; t++) {
            const a = phi[t - tmin], b = phi[t - tmin + 1], d = phi[t - tmin + 2];
            if (!(b > 0.32 && b >= a && b > d && b > 0.55 * mx)) continue;
            const q = a - 2 * b + d, dt = q < 0 ? 0.5 * (a - d) / q : 0, p = Math.min(1, b - 0.25 * (a - d) * dt); let j = nc;
            if (nc === 8) { j = 0; for (let i = 1; i < 8; i++) if (cp[r + i] * (1 - poids * ct[r + i]) < cp[r + j] * (1 - poids * ct[r + j])) j = i; if (p * (1 - poids * t) <= cp[r + j] * (1 - poids * ct[r + j])) continue; } else nc++;
            ct[r + j] = t + dt; cp[r + j] = p;
        }
        ct[r + nc] = 0; cp[r + nc] = mx; nc++; cn[this.k & 7] = nc;                 // dernier candidat : « pas de voix »
        let bas = Infinity, bi = 0;
        for (let j = 0; j < nc; j++) {
            const t = ct[r + j]; let m = na ? Infinity : 0, mi = 0;
            for (let i = 0; i < na; i++) {
                const p = ct[av + i]; let tr = 0;
                if (t && p) { const l = Math.abs(Math.log(t / p)); tr = 2 * Math.min(l, 0.35 + Math.abs(l - Math.LN2)); } else if (t || p) tr = 0.22;
                const s = cc[av + i] + tr; if (s < m) { m = s; mi = i; }
            }
            cc[r + j] = m + (t ? 1 - cp[r + j] * (1 - poids * t) : 0.02 + mx); cb[r + j] = mi;
            if (cc[r + j] < bas) { bas = cc[r + j]; bi = j; }
        }
        for (let j = 0; j < nc; j++) cc[r + j] -= bas;
        if (this.k >= 3) { let q = this.k, j = bi; for (let s = 0; s < 3; s++, q--) j = cb[(q & 7) * 9 + j]; const t = ct[(q & 7) * 9 + j]; this.f0[this.nf++ & 1023] = t ? this.fd / t : 0; }
        this.k++;
    }
    /** La hauteur à la position k (en trames, décimales comprises) ; 0 sans voix. */
    lire(k) {
        const i = Math.floor(k); if (i < 0 || i >= this.nf) return 0;
        const a = this.f0[i & 1023], b = i + 1 < this.nf ? this.f0[(i + 1) & 1023] : a, u = k - i;
        if (!a || !b || Math.abs(Math.log(a / b)) > 0.25) return u < 0.5 ? a : b;
        return a * Math.pow(b / a, u);
    }
}

/* ===== 2. LE MOTEUR ===== */
const M = (1 << 15) - 1;                                         // mémoires tournantes : position absolue & M
export const NEUTRE = { hauteur: 120, gorge: 17.2, bouche: 0, rauque: 0, souffle: 0, melodie: 100, chaleur: 0, eclat: 0 };

export class MoteurVoix {
    constructor(fs, { latence = 0.06, graine = 1 } = {}) {
        this.fs = fs; this.D = Math.round(latence * fs); this.H = 0.005 * fs; this.g = graine >>> 0 || 1;
        const h = this.h = new Hauteur(fs); this.Q = h.Q; this.fd = h.fd; this.pas = h.pas;
        this.b2 = passeBas(2000, fs, 48); this.b5 = passeBas(4800, fs, 48);
        this.x = new Float64Array(M + 1); this.y = new Float64Array(M + 1); this.n = 0; this.id = 0;
        this.xm = new Float64Array(M + 1); this.rm = new Float64Array(M + 1); this.em = new Float64Array(M + 1); this.sc = new Float64Array(M + 1); this.pr = new Float64Array(M + 1);
        this.km = 0; this.ie = 0; this.kp = 0;
        this.mt = new Float64Array(256); this.mT = new Float64Array(256); this.mv = new Uint8Array(256); this.nm = 1; this.im = 0; this.mt[0] = 0; this.mT[0] = this.H;
        this.ts = this.H; this.prec = 0; this.rang = 0; this.loin = 0; this.cor = new Float64Array(512);
        // l'analyse de la gorge
        this.p = Math.min(52, Math.round(fs / 1000) + 2); this.R = new Float64Array(this.p + 1); this.a = new Float64Array(this.p + 1); this.b = new Float64Array(this.p + 2);
        this.Rm = new Float64Array(15); this.am = new Float64Array(15);
        this.s = new Float64Array(this.p + 1); this.gs = 1;
        const gf = []; for (let f = 15; f < fs / 2; f += f < 5000 ? 30 : 150) gf.push(f); const P = this.p + 1, K = gf.length;   // fréquences serrées jusqu'à 5 kHz (les voyelles)
        this.gf = Float64Array.from(gf); this.gA = new Float64Array(K * P * 2); this.gR = new Float64Array(K * P); this.forme = null;
        for (let k = 0; k < K; k++) for (let j = 0; j < P; j++) this.gR[k * P + j] = Math.cos(2 * PI * gf[k] / fs * j) * (gf[k] < 5000 ? 60 : 300) / fs;
        this.lin = new Float64Array(1 << 14); this.pre = new Float64Array(1 << 14); this.G = new Float64Array(1 << 14); this.P = new Float64Array(1 << 14); this.gn = 0;
        // passe-haut d'entrée, 45 Hz
        const w = 2 * PI * 45 / fs, al = Math.sin(w) / Math.SQRT2, c = Math.cos(w), a0 = 1 + al; this.hp = [(1 + c) / 2 / a0, -(1 + c) / a0, -2 * c / a0, (1 - al) / a0]; this.hz = new Float64Array(4);
        // les bruits, tirés d'avance : souffle (au-dessus de 1,5 kHz) et aigus (au-dessus de 2,5 kHz)
        const blanc = new Float64Array(M + 1); for (let i = 0; i <= M; i++) blanc[i] = this.gauss();
        this.bs = this.passeHaut(blanc, 1500); this.ba = this.passeHaut(blanc, 2500);
        this.sinc = new Float64Array(257 * 12); this.sincA = 0;
        // les irrégularités
        this.r1 = 0; this.r2 = 0; this.lent = 0; this.gj = 0; this.alt = 1; this.env = -180;
        // la voix d'origine, suivie en direct tant qu'on ne l'impose pas
        this.histo = new Float64Array(80); this.poids = 1; this.entendu = 0; this.kh = 0; this.impose = false; this.src = { hauteur: 120, gorge: 17.2 };
        // les réglages : `but` = demandés, `r` = en cours (ils glissent en ~50 ms, sans clic)
        this.but = { ...NEUTRE }; this.r = { ...NEUTRE }; this.timbre = []; this.gain = 1; this.gainR = 1; this.pose = false;
        this.nature = false; this.fondu = 0; this.F = 120;
        this.eq = new Float64Array(25); this.ez = new Float64Array(10); this.couleur = [[1000, 0, 1], [1000, 0, 1], [1000, 0, 1]];
        this.sorti = -this.D; this.grains = 0; this.tard = 0;                     // (bancs) grains posés, et ceux arrivés sans leur battement suivant
    }
    /** Règle la voix : { reglages (clés des TIRETTES), timbre, gain, nature (true : la voix d'origine, sans filtre) }. */
    regler({ reglages, timbre, gain, nature } = {}) {
        for (const t of TIRETTES) { const v = Number(reglages?.[t.cle]); if (reglages && Number.isFinite(v)) this.but[t.cle] = Math.min(t.max, Math.max(t.min, v)); }
        if (timbre) this.timbre = timbre.slice(0, 3);
        if (gain !== undefined) this.gain = Math.pow(10, gain / 20);
        if (nature !== undefined) this.nature = !!nature;
        if (!this.pose) { Object.assign(this.r, this.but); this.gainR = this.gain; this.fondu = this.nature ? 1 : 0; this.pose = true; }
    }
    /** La voix d'origine : { hauteur, gorge } mesurées d'avance (mesurerVoix), ou null pour la suivre en direct. */
    profiler(p) { this.impose = !!(p && p.hauteur); if (this.impose) this.src = { hauteur: p.hauteur, gorge: p.gorge || gorgeProbable(p.hauteur) }; }

    hasard() { let t = (this.g = (this.g + 0x6D2B79F5) | 0); t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    gauss() { return Math.sqrt(-2 * Math.log(1 - this.hasard())) * Math.cos(2 * PI * this.hasard()); }
    passeHaut(src, f) {
        const w = 2 * PI * f / this.fs, al = Math.sin(w) / Math.SQRT2, c = Math.cos(w), a0 = 1 + al, b0 = (1 + c) / 2 / a0, z = new Float64Array(src.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (let i = 0; i < src.length; i++) { const v = src[i], y = b0 * (v - 2 * x1 + x2) + 2 * c / a0 * y1 - (1 - al) / a0 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; z[i] = y; }
        return z;
    }

    /** Un bloc d'entrée, un bloc de sortie de même longueur (la voix ressort `D` échantillons plus tard). */
    traiter(entree, sortie) {
        const { x, y, hp, hz, h, b2, b5, eq, ez, D } = this, nb = entree.length;
        for (let i = 0; i < nb; i++) {
            const v = entree[i] || 0; let o = hp[0] * (v + hz[1]) + hp[1] * hz[0] - hp[2] * hz[2] - hp[3] * hz[3]; if (o < 1e-20 && o > -1e-20) o = 0;
            hz[1] = hz[0]; hz[0] = v; hz[3] = hz[2]; hz[2] = o; x[this.n++ & M] = o;
        }
        while (this.id * this.Q + 48 < this.n) {
            const c = this.id * this.Q; let u = 0, w = 0;
            for (let j = -48; j <= 48; j++) { const v = x[(c + j) & M]; u += b2[j + 48] * v; w += b5[j + 48] * v; }
            this.xm[this.id++ & M] = w; h.pousser(u);
        }
        this.suivreVoix(); this.battements(); this.marquer(); this.synthetiser(); this.colorer();
        // la sortie : couleur de la voix, voix d'origine en fondu si on la demande, puis un limiteur doux
        const but = this.nature ? 1 : 0, pas = 1 / (0.015 * this.fs);
        for (let i = 0; i < nb; i++) {
            const k = (this.sorti + i) & M; let v = y[k]; y[k] = 0;
            for (let q = 0, c = 0, z = 0; q < 5; q++, c += 5, z += 2) { const s = eq[c] * v + ez[z]; ez[z] = eq[c + 1] * v - eq[c + 3] * s + ez[z + 1]; ez[z + 1] = eq[c + 2] * v - eq[c + 4] * s; v = s; }
            v *= this.gainR; this.fondu += Math.max(-pas, Math.min(pas, but - this.fondu));
            if (this.fondu > 0) v += this.fondu * (x[(this.n - D - nb + i) & M] - v);
            const m = Math.abs(v); if (m > 0.75) v = Math.sign(v) * (0.75 + 0.23 * Math.tanh((m - 0.75) / 0.23));
            sortie[i] = v;
        }
        this.sorti += nb; for (let z = 0; z < 10; z++) if (Math.abs(ez[z]) < 1e-20) ez[z] = 0;
    }

    /** La hauteur habituelle de la voix d'origine : médiane des ~30 dernières secondes parlées (par quarts de ton). */
    suivreVoix() {
        const { h, histo } = this;
        for (; this.kh < h.nf; this.kh++) {
            const f = h.f0[this.kh & 1023]; if (!f || this.impose) continue;
            const p = h.am[this.kh & 1023]; histo[quart(f)] += this.poids * p; this.poids *= 1.00017; this.entendu += p;
            if (this.poids > 1e6) { for (let i = 0; i < 80; i++) histo[i] /= this.poids; this.poids = 1; }
            // (v655) la première syllabe donne la hauteur d'un coup, puis on glisse de plus en plus doucement vers la médiane
            this.src.hauteur *= Math.pow(mediane(histo) / this.src.hauteur, Math.max(0.06, 1 / (1 + 4 * this.entendu))); this.src.gorge = gorgeProbable(this.src.hauteur);
        }
    }

    /** Autocorrélation fenêtrée de src[d .. d+m[ puis Levinson : les coefficients de la gorge, dans `a`. */
    lpc(src, d, m, p, mu, elarg, R, a) {
        const { pre } = this, dl = 2 * PI / m, k2 = 2 * Math.cos(dl); let c1 = Math.cos(-0.5 * dl), c0 = Math.cos(0.5 * dl);
        for (let i = 0; i < m; i++) { pre[i] = (src[d + i] - mu * src[d + i - 1]) * (0.5 - 0.5 * c0); const c = k2 * c0 - c1; c1 = c0; c0 = c; }
        for (let l = 0; l <= p; l++) { let s = 0; for (let i = l; i < m; i++) s += pre[i] * pre[i - l]; R[l] = s * Math.exp(-0.5 * (elarg * l) * (elarg * l)); }
        levinson(R, p, a);
    }

    /** Où battent les cordes vocales : l'énergie du résidu (à 12 kHz) a un pic à chaque fermeture ; `sc` note le meilleur enchaînement de pics. */
    battements() {
        const { xm, rm, em, sc, pr, lin, am, Rm, pas, fd, h } = this, L = Math.round(fd * 0.0125);
        for (; (this.km + 1) * pas + L + 2 < this.id; this.km++) {
            const d = this.km * pas, c = d + (pas >> 1); for (let i = -L - 1; i <= L; i++) lin[i + L + 1] = xm[(c + i) & M];
            this.lpc(lin, 1, 2 * L + 1, 14, 0.9, 0.02, Rm, am);
            for (let i = d; i < d + pas; i++) { let v = 0; for (let j = 0; j <= 14; j++) v += am[j] * (xm[(i - j) & M] - 0.9 * xm[(i - j - 1) & M]); rm[i & M] = v; }
        }
        for (const fin = this.km * pas - 5; this.ie < fin; this.ie++) {
            let s = 0; for (let j = -4; j <= 4; j++) { const v = rm[(this.ie + j) & M]; s += LISSE[j + 4] * v * v; }
            em[this.ie & M] = Math.sqrt(s); em[(this.ie + 256) & M] = 0;            // (mémoire tournante : le futur est vide)
        }
        for (const fin = Math.min(this.ie - 40, (h.nf - 1) * pas); this.kp < fin; this.kp++) {
            const i = this.kp, f = h.lire(i / pas), T = f ? fd / f : 60, W = Math.round(T / 2); let m = 0; for (let j = i - W; j <= i + W; j += 2) m += em[j & M];
            let s = Math.min(3, em[i & M] / (m / W + 1e-7)), b = -1;
            if (f) { let mieux = 0; for (let j = Math.max(0, Math.ceil(i - 1.3 * T)); j <= i - 0.75 * T; j++) { const e = Math.log((i - j) / T), v = 0.85 * sc[j & M] - 50 * e * e; if (v > mieux) { mieux = v; b = j; } } s += mieux; }
            sc[i & M] = s; pr[i & M] = b;
        }
    }

    /** Les marques : une par battement ; sans voix (s, ch, silence), une toutes les 5 ms, posée sur les attaques. */
    marquer() {
        const { mt, mT, mv, em, sc, pr, x, cor, h, Q, H, fs } = this, av = this.kp - 1, kf = Q * this.pas;
        const poser = (t, T, v) => { const z = this.nm++ & 255; mt[z] = t; mT[z] = T; mv[z] = v; };
        for (;;) {
            const z = (this.nm - 1) & 255, t0 = mt[z], v0 = mv[z], p0 = t0 + (v0 ? mT[z] * 0.75 : H * 1.1); if (p0 > av * Q) return;
            const f = h.lire(p0 / kf), T = f ? fs / f : H, tq = t0 / Q, Td = T / Q, Hd = H / Q;
            if (!f) {
                if (t0 + 1.45 * H > av * Q) return; let bi = Math.round(tq + Hd), bs = -1;
                for (let i = Math.ceil(tq + 0.6 * Hd), b = Math.floor(tq + 1.4 * Hd); i <= b; i++) { const s = em[i & M] * (1 - 0.6 * Math.abs(i - tq - Hd) / Hd); if (s > bs) { bs = s; bi = i; } }
                poser(bi * Q, bi * Q - t0, 0); this.rang = this.loin = 0; continue;
            }
            const vise = tq + Td, lo = tq + (v0 ? 0.6 * Td : 0.35 * Hd), hi = v0 ? tq + 1.45 * Td : lo + Td; if (Math.max(hi, vise + 0.5 * Td) > av) return;
            // le meilleur enchaînement qui finit dans la dernière période connue, remonté jusqu'au prochain battement
            const fin = Math.min(av, Math.round(vise + 3.5 * Td)); let c = av, bs = -1;
            for (let i = Math.max(Math.ceil(lo), Math.round(fin - Td)); i <= fin; i++) if (sc[i & M] > bs) { bs = sc[i & M]; c = i; }
            while (pr[c & M] > lo) c = pr[c & M];
            if (c < lo || c > hi) c = Math.round(Math.min(hi, Math.max(lo, vise)));
            let t = c * Q;
            if (v0) {                                                              // calage fin : la forme la plus proche du battement précédent
                const D = Math.round(T / 2), c0 = Math.round(t0), r = Math.min(255, Math.max(3, Math.round(0.08 * T))), d = Math.round(t0 + T) - r; let k = 0;
                for (let q = 0; q <= 2 * r; q++) { let s = 0, e = 1e-12; for (let j = -D; j <= D; j += 2) { const v = x[(d + q + j) & M]; s += x[(c0 + j) & M] * v; e += v * v; } cor[q] = s / Math.sqrt(e); if (cor[q] > cor[k]) k = q; }
                let g = 0; if (k > 0 && k < 2 * r) { const q = cor[k - 1] - 2 * cor[k] + cor[k + 1]; if (q < 0) g = 0.5 * (cor[k - 1] - cor[k + 1]) / q; }
                const tc = d + k + g, e = t - tc; let m = 0, nm = 0; for (let i = Math.round(c - Td / 2); i <= c + Td / 2; i++) { m += em[i & M]; nm++; }
                const sur = Math.min(1, Math.max(0, (em[c & M] / (m / nm + 1e-9) - 1.4) / 1.2)); this.rang++;
                if (Math.abs(e) > 0.22 * T) { this.loin = sur > 0.5 ? this.loin + 1 : 0; if (this.loin >= 2 || (this.rang < 4 && sur > 0.3)) this.loin = 0; else t = tc; }
                else { this.loin = 0; t = tc + 0.1 * sur * e; }
            } else this.rang = this.loin = 0;
            poser(t, T, 1);
        }
    }

    /** Pose les battements de la nouvelle voix, tant qu'ils touchent ce qui va sortir. */
    synthetiser() {
        const { fs, H, r, but, src, mt, mT, mv, h } = this, kf = this.Q * this.pas, limite = this.n - this.D;
        for (;;) {
            const ts = this.ts; while (this.im + 1 < this.nm && mt[(this.im + 1) & 255] <= ts) this.im++;
            const a = this.im & 255, b = (a + 1) & 255, c = (a + 2) & 255, suite = this.im + 1 < this.nm, apres = this.im + 2 < this.nm;
            const tA = mt[a], TA = mT[a], vA = mv[a], tB = suite ? mt[b] : tA + TA, TB = suite ? mT[b] : TA, vB = suite ? mv[b] : vA;
            const voise = (vA && vB) || (vA && ts - tA < 0.5 * TA) || (vB && tB - ts < 1), alpha = src.gorge / r.gorge; let suiv, Tin = 0;
            if (voise) Tin = fs / (h.lire(ts / kf) || fs / TA);
            if (ts - (voise ? 1.05 * Tin / alpha : ts - this.prec) - 12 >= limite) return;
            if (voise) {
                const F = Math.min(600, Math.max(50, r.hauteur * Math.pow(fs / Tin / src.hauteur, r.melodie / 100))), T = fs / F; suiv = ts + T; this.F += 0.3 * (F - this.F);
                this.grains++; if (ts > tB + 1) this.tard++;
                this.grain(ts, alpha, vA && vB ? Math.min(1, (ts - tA) / (tB - tA)) : vA ? 0 : 1, Math.round(tA), Math.round(tB), Tin, T);
                if (!vB && suiv > tA + 0.5 * TA) suiv = Math.max(tB, ts + 0.5 * T);
                else if (apres && !mv[c] && suiv > tB + 0.5 * TB) suiv = Math.max(mt[c], ts + 0.5 * T);
            } else {
                suiv = tB <= ts ? ts + H : tB; if (suiv - ts < H * 0.4) suiv = apres && !mv[c] && !vB ? mt[c] : ts + 0.4 * H;
                this.grainBruit(ts, Math.pow(alpha, 0.7), ts - this.prec, suiv - ts);
            }
            const g = 1 - Math.exp(-(suiv - ts) / (0.05 * fs)); for (const k in r) r[k] += g * (but[k] - r[k]); this.gainR += g * (this.gain - this.gainR);
            this.prec = ts; this.ts = suiv;
        }
    }

    /** Copie la voix autour de `d0 .. f0` dans `lin` et y calcule la gorge (fenêtre centrée en c, demi-largeur m). */
    analyser(d0, f0, c, m, elarg) {
        const { x, lin, a, b, p, R, n } = this; for (let i = d0; i <= f0; i++) lin[i - d0] = i < n ? x[i & M] : 0;
        this.lpc(lin, c - m - d0, 2 * m + 1, p, 0.95, 2 * PI * elarg / this.fs, R, a);
        b[0] = 1; for (let j = 1; j <= p; j++) b[j] = a[j] - 0.95 * a[j - 1]; b[p + 1] = -0.95 * a[p]; this.former();
    }
    /** La gorge de la nouvelle voix, dans `s` : celle d'origine, dont la bouche déplace les voyelles (surtout la zone du milieu : ronde ← 0 → souriante). */
    former() {
        const { a, s, p, gf, gA, gR, R, fs } = this, K = gf.length, P = p + 1, o = Math.round(this.r.bouche) / 100, e = 17.2 / this.src.gorge; this.gs = 1;
        if (!o) { s.set(a); return; }
        if (this.forme !== o * e) {                                                // d'où vient chaque fréquence, puis ses cosinus et sinus
            this.forme = o * e; const X = [0, 600 * e, 1700 * e, 2900 * e, fs / 2], Y = [0, X[1] * (1 + 0.05 * o), X[2] * (1 + 0.1 * o), X[3] * (1 + 0.06 * o), fs / 2];
            for (let k = 0; k < K; k++) {
                let q = 1; while (q < 4 && gf[k] > Y[q]) q++; const w = 2 * PI / fs * (X[q - 1] + (gf[k] - Y[q - 1]) * (X[q] - X[q - 1]) / (Y[q] - Y[q - 1])), c = Math.cos(w), d = Math.sin(w); let u = 1, v = 0;
                for (let j = 0, i = k * P * 2; j < P; j++, i += 2) { gA[i] = u; gA[i + 1] = v; const z = u * c - v * d; v = u * d + v * c; u = z; }
            }
        }
        R.fill(0); for (let k = 0; k < K; k++) { let u = 0, v = 0; for (let j = 0, i = k * P * 2; j < P; j++, i += 2) { u += a[j] * gA[i]; v += a[j] * gA[i + 1]; } const w = 1 / (u * u + v * v); for (let j = 0, i = k * P; j < P; j++, i++) R[j] += w * gR[i]; }
        this.gs = Math.sqrt(levinson(R, p, s));
    }
    /** Ajoute à G le résidu d'un battement (lin[d .. d+2L]) sous une fenêtre de Hann ; rend son énergie. */
    cycle(d, L, poids) {
        const { lin, b, G } = this, p = this.p + 1, dl = PI / (L + 1), k2 = 2 * Math.cos(dl); let c1 = -1, c0 = Math.cos(PI - dl), e = 0;
        for (let i = 0; i <= 2 * L; i++) { let v = 0; for (let j = 0, k = d + i; j <= p; j++, k--) v += b[j] * lin[k]; v *= 0.5 + 0.5 * c0; const c = k2 * c0 - c1; c1 = c0; c0 = c; G[i] += poids * v; e += v * v; }
        return e;
    }
    /** Repasse G (n points) dans la gorge, puis l'éteint en douceur sur les derniers points. */
    filtrer(n, fondu) {
        const { s, gs, p, G } = this; let q = 0;
        for (let i = 0; i < n; i++) { let v = gs * G[i]; for (let j = 1, m = i < p ? i : p; j <= m; j++) v -= s[j] * G[i - j]; G[i] = v; }
        for (let i = 0; i < n; i++) G[i] = q = G[i] + 0.95 * q;
        for (let i = 0; i < fondu; i++) G[n - 1 - i] *= 0.5 - 0.5 * Math.cos(PI * (i + 0.5) / fondu);
    }
    /** Ajoute G à la sortie, centre C posé en ts, lu `alpha` fois plus vite (gorge plus courte) ou plus lentement (plus longue). */
    poser(ts, alpha, C, n, gain) {
        const { sinc, y, G } = this;
        if (Math.abs(alpha - this.sincA) > 0.01) {                                  // sinus cardinal, 12 points, 256 positions entre deux échantillons
            this.sincA = alpha; const co = Math.min(0.96, 0.96 / alpha);
            for (let q = 0; q <= 256; q++) { let s = 0; for (let j = 0; j < 12; j++) { const u = j - 5 - q / 256; s += sinc[q * 12 + j] = (Math.abs(u) < 1e-9 ? 1 : Math.sin(PI * u * co) / (PI * u * co)) * (Math.abs(u) < 6 ? 0.5 + 0.5 * Math.cos(PI * u / 6) : 0); } for (let j = 0; j < 12; j++) sinc[q * 12 + j] /= s; }
        }
        for (let i = Math.max(this.sorti, Math.ceil(ts - (C - 6) / alpha)), f = Math.floor(ts + (n - C - 7) / alpha); i <= f; i++) {
            const u = (i - ts) * alpha + C, k = Math.floor(u), q = Math.round((u - k) * 256) * 12; let v = 0;
            for (let j = 0; j < 12; j++) v += G[k + j - 5] * sinc[q + j]; y[i & M] += gain * v;
        }
    }

    /** Un battement de la nouvelle voix, fait des deux battements d'origine qui l'entourent (u : sa place entre les deux). */
    grain(ts, alpha, u, cA, cB, Tin, Tout) {
        const { fs, p, r, G, P, pre, ba, bs } = this, L = Math.round(Tin), Tv = alpha * Tout, an = Math.round(0.024 * fs), lg = 2 * L + 1, n = 6 + L + Math.max(L, Math.ceil(Tv)) + 1 + an, c = Math.round(ts), m = Math.round(Math.max(0.022 * fs, 2.6 * Tin) / 2);
        const d0 = Math.min(c - m, cA - L, cB - L) - p - 2; this.analyser(d0, Math.max(c + m, cA + L, cB + L), c, m, Math.max(40, 0.3 * fs / Tin));
        G.fill(0, 0, n + 16); const eA = u < 1 ? this.cycle(cA - L - d0, L, 1 - u) : 0, eB = u > 0 ? this.cycle(cB - L - d0, L, u) : 0;
        // son niveau : tout le battement, puis l'entre-deux (loin de l'impulsion, fenêtre défaite)
        let e = 0, eb = 0, kb = 0; const mel = (1 - u) * (1 - u) + u * u;
        for (let i = 0; i < lg; i++) { const v = G[i] * G[i], d = Math.abs(i - L) / (L + 1); e += v; if (d > 0.35 && d < 0.65) { const q = 0.5 + 0.5 * Math.cos(PI * d); eb += v / (q * q * mel); kb++; } }
        const niv = Math.sqrt(e / (0.75 * L)), entre = Math.min(niv, Math.sqrt(eb / Math.max(1, kb)));
        // les aigus (> 2,5 kHz) : répétés à l'identique ils bourdonnent. On en garde la moitié, le reste devient un bruit de même enveloppe,
        // qui rend aussi ce que le mélange des deux battements a perdu
        const la = Math.exp(-2 * PI * 2000 / fs), le = Math.exp(-1 / (0.00025 * fs)); let q = 0, eh = 0, en = 1e-12;
        for (let i = 0; i < lg; i++) P[i] = q = G[i] * (1 - la) + la * q; q = 0; for (let i = lg - 1; i >= 0; i--) P[i] = q = P[i] * (1 - la) + la * q;
        q = 0; for (let i = 0; i < lg; i++) { const v = G[i] - P[i]; pre[i] = q = le * q + (1 - le) * v * v; eh += v * v; } q = 0; for (let i = lg - 1; i >= 0; i--) pre[i] = q = le * q + (1 - le) * pre[i];
        let k = this.hasard() * M | 0; for (let i = 0; i < lg; i++) { const v = ba[(k + i) & M]; en += v * v * pre[i]; }
        const g = Math.sqrt((0.75 * eh + Math.min(eh, Math.max(0, (1 - u) * eA + u * eB - e))) / en); for (let i = 0; i < lg; i++) G[i] = 0.5 * (G[i] + P[i]) + g * ba[(k + i) & M] * Math.sqrt(pre[i]);
        // voix plus grave : le vide entre deux battements écartés est comblé au niveau de l'entre-deux d'origine
        if (Tv > L) { k = this.hasard() * M | 0; for (let i = 0; i < Tv; i++) { const a = i / (L + 1), b = (Tv - i) / (L + 1), w1 = a < 1 ? 0.5 + 0.5 * Math.cos(PI * a) : 0, w2 = b < 1 ? 0.5 + 0.5 * Math.cos(PI * b) : 0, v = 1 - w1 * w1 - w2 * w2; if (v > 0) G[L + i] += 0.6 * entre * Math.sqrt(v) * ba[(k + i) & M]; } }
        // le souffle : de l'air au-dessus de 1,5 kHz, plus fort autour de l'impulsion
        if (r.souffle > 0.1) { k = this.hasard() * M | 0; const s = r.souffle / 100 * niv; for (let i = -Math.min(L, Math.floor(Tv)); i < Tv; i++) { const w = Math.cos(PI * Math.abs(i) / Tv / 2); G[L + i] += s * bs[(k + i) & M] * w * (0.4 + 0.6 * w); } }
        this.filtrer(n, Math.round(an * 0.45));
        // les irrégularités : un peu toujours (une vraie voix tremble), puis le grain rauque : ondulations lentes (~65 Hz), secousses
        // d'un battement à l'autre, et de brefs passages où un battement sur deux faiblit, surtout en fin de phrase
        const rq = 0.008 * r.rauque, th = 2 * PI * Math.min(0.42, 65 * Tout / fs), nv = 1.72 * Math.cos(th) * this.r1 - 0.7396 * this.r2 + 0.5 * this.gauss(); this.r2 = this.r1; this.r1 = nv;
        this.lent += 0.05 * (this.gauss() - this.lent); this.alt = -this.alt; this.gj = 0.35 * this.gj + 0.94 * this.gauss();
        const dB = 20 * Math.log10(niv + 1e-9); this.env = Math.max(this.env - 0.02, dB); const fin = Math.min(1, Math.max(0, (this.env - dB - 6) / 18)), prof = rq * Math.min(1, Math.max(0, 0.25 + 3 * this.lent + 0.5 * fin));
        const gigue = Tout * Math.max(-0.04, Math.min(0.04, (0.003 + 0.006 * rq) * this.gj + 0.004 * rq * nv + 0.008 * prof * this.alt)), amp = Math.min(1.8, Math.max(0.25, 1 + (0.02 + 0.06 * rq) * this.gauss() + 0.12 * rq * nv + 0.16 * prof * this.alt));
        this.poser(ts + gigue, alpha, L, n, amp * Math.sqrt(Math.min(4, alpha * Tout / Tin)));
    }
    /** Sans battement (s, ch, f, silence) : on ne touche qu'à la gorge, un peu moins que pour la voix. */
    grainBruit(ts, alpha, g, d) {
        const { fs, p, G } = this, L = Math.max(8, Math.round(g * alpha)), R = Math.max(8, Math.round(d * alpha)), c = Math.round(ts), m = Math.round(0.011 * fs), an = Math.round(0.005 * fs), n = L + R + 1 + an, d0 = Math.min(c - m, c - L) - p - 2;
        this.analyser(d0, Math.max(c + m, c + R), c, m, 40); G.fill(0, 0, n + 16); const { lin, b } = this, net = Math.abs(alpha - 1) < 0.02;
        for (let i = 0; i <= L + R; i++) { let v = 0; for (let j = 0, k = c - L - d0 + i; j <= p + 1; j++, k--) v += b[j] * lin[k]; const w = Math.cos(PI / 2 * (i < L ? (L - i) / (L + 1) : (i - L) / (R + 1))); G[i] = v * (net ? w * w : w); }
        this.filtrer(n, Math.round(an * 0.8)); this.poser(ts, alpha, L, n, 1);
    }

    /** Les filtres de couleur : chaleur (autour de la note chantée), éclat (au-dessus de 3,8 kHz), et le timbre propre à la voix. */
    colorer() {
        const { eq, r, fs, couleur, timbre } = this; this.cloche(0, this.F, r.chaleur, 0.8);
        const A = Math.pow(10, r.eclat / 40), w = 2 * PI * Math.min(3800, 0.4 * fs) / fs, c = Math.cos(w), al = 2 * Math.sqrt(A) * Math.sin(w) / Math.SQRT2, a0 = A + 1 - (A - 1) * c + al;
        eq[5] = A * (A + 1 + (A - 1) * c + al) / a0; eq[6] = -2 * A * (A - 1 + (A + 1) * c) / a0; eq[7] = A * (A + 1 + (A - 1) * c - al) / a0; eq[8] = 2 * (A - 1 - (A + 1) * c) / a0; eq[9] = (A + 1 - (A - 1) * c - al) / a0;
        for (let q = 0; q < 3; q++) { const e = couleur[q], b = timbre[q]; if (b) for (let i = 0; i < 3; i++) e[i] += 0.06 * (b[i] - e[i]); else e[1] *= 0.94; this.cloche(q + 2, e[0], e[1], e[2]); }
    }
    cloche(q, f, dB, larg) {
        const A = Math.pow(10, dB / 40), w = 2 * PI * f / this.fs, al = Math.sin(w) / 2 / larg, a0 = 1 + al / A, c = q * 5, eq = this.eq;
        eq[c] = (1 + al * A) / a0; eq[c + 1] = eq[c + 3] = -2 * Math.cos(w) / a0; eq[c + 2] = (1 - al * A) / a0; eq[c + 4] = (1 - al / A) / a0;
    }
}
const LISSE = [0.1, 0.35, 0.75, 1, 1, 1, 0.75, 0.35, 0.1];
/** Les hauteurs, rangées par quarts de ton au-dessus de 60 Hz, et leur médiane. */
const quart = (hz) => Math.min(79, Math.max(0, Math.floor(Math.log2(hz / 60) * 24)));
function mediane(h) { let s = 0, q = 0; for (let i = 0; i < 80; i++) s += h[i]; s /= 2; for (let i = 0; i < 80; i++) { if (q + h[i] >= s) return 60 * Math.pow(2, (i + (h[i] ? (s - q) / h[i] : 0)) / 24); q += h[i]; } return 120; }

/* ===== 3. HORS DIRECT : mesurer un extrait, convertir un extrait ===== */
/** La voix d'un extrait : { hauteur (Hz, médiane), gorge (cm, probable) }, ou null si on n'y entend pas de voix. */
export function mesurerVoix(x, fs) {
    const h = new Hauteur(fs), b = passeBas(2000, fs, 48), histo = new Float64Array(80); let vus = 0;
    for (let c = 0; c < x.length; c += h.Q) { let u = 0; for (let j = -48; j <= 48; j++) u += b[j + 48] * (x[c + j] || 0); const n = h.nf; h.pousser(u); if (h.nf > n && h.f0[n & 1023]) { vus++; histo[quart(h.f0[n & 1023])] += h.am[n & 1023]; } }
    if (vus < 30) return null; const hauteur = mediane(histo); return { hauteur, gorge: gorgeProbable(hauteur) };
}
/** Convertit un extrait entier (bancs, essais) : même longueur, retard retiré. */
export function convertirVoix(x, fs, voix, options = {}) {
    const m = new MoteurVoix(fs, options), z = new Float32Array(Math.ceil((x.length + m.D) / 128) * 128), y = new Float32Array(z.length); z.set(x); m.regler(voix); if (options.profil !== null) m.profiler(options.profil || mesurerVoix(x, fs));
    for (let i = 0; i < z.length; i += 128) m.traiter(z.subarray(i, i + 128), y.subarray(i, i + 128));
    return { y: y.slice(m.D, m.D + x.length), moteur: m };
}

/* ===== 4. DANS LE NAVIGATEUR ===== */
/** Charge ce fichier dans le fil audio de `ctx`, une seule fois. */
const prets = new WeakMap();
export function preparerSon(ctx) {
    if (!prets.has(ctx)) prets.set(ctx, ctx.audioWorklet.addModule(import.meta.url).catch((e) => { prets.delete(ctx); throw e; }));
    return prets.get(ctx);
}
/** Le filtre prêt à brancher : `noeud` (une entrée, une sortie mono), `regler(voix)`, `profiler(profil)`, `fermer()`. */
export async function creerFiltreVoix(ctx) {
    await preparerSon(ctx);
    const noeud = new AudioWorkletNode(ctx, "ivalis-voix", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }), dire = (m) => noeud.port.postMessage(m);
    return { noeud, regler: ({ reglages, timbre, gain, nature }) => dire({ regler: { reglages, timbre, gain, nature } }), profiler: (p) => dire({ profil: p || null }), fermer: () => { dire({ fin: true }); noeud.disconnect(); } };
}

// (dans le fil audio seulement)
if (typeof registerProcessor === "function") {
    registerProcessor("ivalis-voix", class extends AudioWorkletProcessor {
        constructor() {
            super(); this.m = new MoteurVoix(sampleRate); this.vide = new Float32Array(128); this.sans = 0;
            this.port.onmessage = ({ data: d }) => { if (d.regler) this.m.regler(d.regler); if ("profil" in d) this.m.profiler(d.profil); if (d.fin) this.fin = true; };
        }
        process([e], [s]) {
            this.sans = e[0] ? 0 : this.sans + s[0].length;                         // (v655) plus rien de branché : la fin de la voix sort, puis il dort (il ne coûte plus rien, et retient la voix suivie)
            if (this.sans < 3 * this.m.D) this.m.traiter(e[0] || (this.vide.length === s[0].length ? this.vide : (this.vide = new Float32Array(s[0].length))), s[0]);
            return !this.fin;
        }
    });
    // la prise de son : renvoie la voix brute par paquets
    registerProcessor("ivalis-prise", class extends AudioWorkletProcessor {
        constructor() { super(); this.t = new Float32Array(4096); this.n = 0; this.port.onmessage = () => { this.port.postMessage({ fin: true, t: this.t.slice(0, this.n) }); this.fin = true; }; }
        process([e]) { const v = e[0]; if (v && !this.fin) for (let i = 0; i < v.length; i++) { this.t[this.n++] = v[i]; if (this.n === 4096) { this.port.postMessage({ t: this.t.slice() }); this.n = 0; } } return !this.fin; }
    });
}
