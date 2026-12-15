// Un front de peinture irrégulier commun aux deux vues. Le papier réapparaît
// entre le retrait du premier pigment et l'arrivée du second, zone par zone.
const DUREE = 520;
const hasard = Math.random;

function taches(w, h) {
    // De grandes gouttes, puis des éclaboussures. Chaque pixel retient la date
    // à laquelle la première goutte l'atteint. Le masque seul est à basse résolution.
    const temps = new Float32Array(w * h).fill(1);
    for (let i = 0; i < w * h / 135; i++) {
        const x = hasard() * w, y = hasard() * h;
        const rayon = 8 + 27 * hasard(), retard = hasard() * .55;
        const finX = Math.min(w, x + rayon), finY = Math.min(h, y + rayon);
        for (let v = Math.max(0, Math.floor(y - rayon)); v < finY; v++) {
            for (let u = Math.max(0, Math.floor(x - rayon)); u < finX; u++) {
                const k = v * w + u;
                const d = Math.sqrt((u - x) ** 2 + (v - y) ** 2) / rayon;
                temps[k] = Math.min(temps[k], retard + d);
            }
        }
    }
    // Du grain à plusieurs échelles pour éviter les contours circulaires.
    for (const pas of [9, 4, 2, 1]) {
        const cols = Math.ceil(w / pas) + 1;
        const bruit = Float32Array.from({ length: cols * (Math.ceil(h / pas) + 1) }, () => hasard() - .5);
        for (let y = 0; y < h; y++) {
            const fy = (y % pas) / pas, ligne = Math.floor(y / pas) * cols;
            for (let x = 0; x < w; x++) {
                const fx = (x % pas) / pas, k = ligne + Math.floor(x / pas);
                const a = bruit[k] * (1 - fx) + bruit[k + 1] * fx;
                const b = bruit[k + cols] * (1 - fx) + bruit[k + cols + 1] * fx;
                temps[y * w + x] += (a * (1 - fy) + b * fy) * (.055 + pas * .011);
            }
        }
    }
    return temps;
}

function toile(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c.getContext("2d");
}

// Même cadrage que object-fit: cover, sans lecture des pixels des images distantes.
function couvrir(ctx, source) {
    const { width: w, height: h } = ctx.canvas;
    const iw = source.naturalWidth || source.width, ih = source.naturalHeight || source.height;
    const echelle = Math.max(w / iw, h / ih);
    const largeur = iw * echelle, hauteur = ih * echelle;
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(source, (w - largeur) / 2, (h - hauteur) / 2, largeur, hauteur);
}

export function peindre(avant, image) {
    if (!image || avant?.src === image.src || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!image.clientWidth || !image.clientHeight) return;
    const w = Math.min(1050, Math.round(image.clientWidth * devicePixelRatio));
    const h = Math.round(w * image.clientHeight / image.clientWidth);
    const vue = toile(w, h), suite = toile(w, h);
    const masque = toile(240, Math.round(240 * h / w));
    if (!vue || !suite || !masque) return;
    const support = vue.canvas;
    support.className = "lavis-lieu";
    support.setAttribute("aria-hidden", "true");
    if (avant?.naturalWidth || avant instanceof HTMLCanvasElement) couvrir(vue, avant);
    else avant = null;
    image.before(support);

    let raf, debut;
    function terminer() {
        cancelAnimationFrame(raf);
        support.remove();
        image.removeEventListener("load", commencer);
        image.removeEventListener("error", erreur);
    }
    // Le livre peut substituer une copie locale au premier échec du CDN.
    function erreur() {
        if (image.complete && !image.naturalWidth) terminer();
    }
    function commencer() {
        if (!support.isConnected) return terminer();
        const { width, height } = masque.canvas;
        const seuils = taches(width, height);
        const pixels = masque.createImageData(width, height);
        function couche(ctx, source, t, mode) {
            couvrir(ctx, source);
            for (let i = 0; i < seuils.length; i++) {
                pixels.data[i * 4 + 3] = (t - seuils[i]) * 1900;
            }
            masque.putImageData(pixels, 0, 0);
            ctx.globalCompositeOperation = mode;
            ctx.drawImage(masque.canvas, 0, 0, w, h);
        }
        function animer(maintenant) {
            if (!support.isConnected) return terminer();
            debut ??= maintenant;
            const p = (maintenant - debut) / DUREE;
            if (p >= 1) return terminer();
            // Les nouvelles taches gagnent du terrain avant que les dernières
            // traces de l'ancien paysage aient disparu.
            const t = p * 1.62 - .2;
            if (avant) couche(vue, avant, t, "destination-out");
            couche(suite, image, avant ? t - .18 : t, "destination-in");
            vue.globalCompositeOperation = avant ? "source-over" : "copy";
            vue.drawImage(suite.canvas, 0, 0);
            raf = requestAnimationFrame(animer);
        }
        raf = requestAnimationFrame(animer);
    }
    if (image.complete && image.naturalWidth) commencer();
    else {
        image.addEventListener("load", commencer, { once: true });
        image.addEventListener("error", erreur);
    }
    return terminer;
}
