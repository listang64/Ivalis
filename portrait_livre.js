// Profil des avatars détourés, partagé entre le registre et le ruban.
export function silhouette(img, w, h) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    let pixels;
    try { pixels = ctx.getImageData(0, 0, w, h).data; } catch { return null; }

    // Sur chaque ligne, retenir le segment opaque le plus large pour
    // ignorer les accessoires isolés. Les lignes vides sont hors silhouette.
    const lignes = [];
    let gauche = w, droite = 0;
    for (let y = 0; y < h; y++) {
        let largeur = 0, centre = 0, suite = 0;
        for (let x = 0; x < w; x++) {
            if (pixels[4 * (y * w + x) + 3] < 128) { suite = 0; continue; }
            if (++suite > largeur) { largeur = suite; centre = x + 1 - suite / 2; }
        }
        if (largeur < 4) continue;
        gauche = Math.min(gauche, centre - largeur / 2);
        droite = Math.max(droite, centre + largeur / 2);
        lignes.push({ y, centre, largeur, gauche: centre - largeur / 2, droite: centre + largeur / 2 });
    }
    return { lignes, gauche, droite };
}

// Le cadrage du ruban part du détourage entier, avant toute transformation
// visage. Une fois la tête coupée par le CDN, ses bords ne sont plus mesurables.
export function cadrage(img) {
    const reduction = 256 / Math.max(img.naturalHeight, img.naturalWidth);
    const h = Math.max(1, Math.round(img.naturalHeight * reduction));
    const w = Math.max(1, Math.round(img.naturalWidth * reduction));
    const profil = silhouette(img, w, h);
    const lignes = profil?.lignes || [];
    if (lignes.length < 12 || lignes.every(l => l.largeur === w)) return null;

    // Chercher le haut d'une masse continue plutôt qu'un pixel isolé,
    // une particule, ou une longue pointe au-dessus du crâne.
    const seuil = Math.max(4, Math.max(...lignes.map(l => l.largeur)) * .12);
    const corps = lignes.filter(l => l.largeur >= seuil);
    const debut = corps.findIndex((l, i) => corps[i + 4]?.y - l.y <= 5);
    if (debut < 0) return null;
    const haut = corps[debut].y, taille = corps.at(-1).y + 1 - haut;
    const tete = corps.filter(l => l.y >= haut + taille * .045 && l.y <= haut + taille * .15);
    if (!tete.length) return null;
    const mediane = valeurs => valeurs.sort((a, b) => a - b)[Math.floor(valeurs.length / 2)];

    // Mesurer indépendamment les deux bords opaques, sur plusieurs lignes.
    // Les épaules, les marges et la largeur du fond carré n'interviennent pas.
    const gauche = mediane(tete.map(l => l.gauche));
    const droite = mediane(tete.map(l => l.droite));
    const largeur = droite - gauche;
    if (largeur <= 0) return null;
    const x = (gauche + droite) / 2;
    const buste = taille < 2 * largeur;
    const cote = buste ? Math.max(taille, largeur) * 1.24 :
        Math.min(taille * .85, Math.max(taille * .32, largeur * 2.05));
    const y = haut + (buste ? taille / 2 : Math.min(cote * .31, largeur * .62));
    return { largeur: w / cote, gauche: .5 - x / cote, haut: .5 - y / cote };
}

function ajuster(img, cadre) {
    // Les portraits opaques déjà centrés affleurent sous le filet d'or.
    if (!cadre) {
        const ratio = img.naturalWidth / img.naturalHeight;
        const largeur = ratio < .8 ? Math.max(1, ratio / .46) : Math.max(1, ratio) * .86;
        cadre = { largeur, gauche: (1 - largeur) / 2, haut: ratio < .8 ? 0 : (1 - largeur / ratio) / 2 };
    }
    img.style.width = 100 * cadre.largeur + "%";
    img.style.left = 100 * cadre.gauche + "%";
    img.style.top = 100 * cadre.haut + "%";
}

export function chargerMedaillon(cadre, ref, nom, silhouetteVide) {
    // Même URL et même mode CORS que la page Personnages.
    const source = globalThis.IMAGES.url(ref, 480);
    if (cadre.dataset.source === source) {
        const portrait = cadre.querySelector("img");
        if (portrait) portrait.alt = nom;
        return;
    }
    cadre.dataset.source = source;
    cadre.innerHTML = silhouetteVide;
    if (!source) return;

    const distant = !!globalThis.IMAGES.id(ref);
    const charger = (url, cors, secours) => {
        const img = new Image();
        img.alt = nom;
        img.draggable = false;
        img.className = "net";
        img.decoding = "async";
        if (cors) img.crossOrigin = "anonymous";
        img.onload = () => {
            if (cadre.dataset.source !== source) return;
            const mesure = url === source && (cors || !distant) ? cadrage(img) : null;
            ajuster(img, mesure);
            // Si le fond est opaque, demander le recadrage par visage.
            // Garder le portrait de départ si le service ne répond pas.
            if (!mesure && url === source && distant) {
                const visage = globalThis.IMAGES.url(ref, { ajustement: "visage" });
                if (visage !== source) {
                    charger(visage, false, img);
                    return;
                }
            }
            cadre.replaceChildren(img);
        };
        img.onerror = () => {
            if (cadre.dataset.source !== source) return;
            if (secours) cadre.replaceChildren(secours);
            else if (cors) charger(source, false);
        };
        img.src = url;
    };
    charger(source, distant);
}
