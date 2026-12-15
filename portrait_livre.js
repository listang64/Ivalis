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
        lignes.push({ y, centre, largeur });
    }
    return { lignes, gauche, droite };
}

// Cloudinary rend un carré quand le visage a été reconnu. Pour les autres
// avatars (notamment les créatures en pied), viser la tête plutôt que le
// milieu de l'image. Le repère est celui des pixels de l'image réduite.
function cadrage(img, w, h) {
    const profil = silhouette(img, w, h);
    const lignes = profil?.lignes || [];
    // Le cercle intérieur occupe 84 % du diamètre. Le portrait carré
    // affleure sous le filet d'or sans perdre une bande de front ou de menton.
    const parDefaut = h > w * 1.25
        ? { x: w / 2, y: h * .21, cote: Math.min(w, h * .46) }
        : { x: w / 2, y: h / 2, cote: Math.min(w, h) / .86 };
    if (lignes.length < 12 || lignes.every(l => l.largeur === w)) return parDefaut;
    // Un gros plan déjà cadré ne doit pas être agrandi une seconde fois.
    if (w === h && profil.droite - profil.gauche > .8 * w) return parDefaut;

    // Ignorer les petits détails isolés au-dessus des cheveux.
    const seuil = Math.max(4, Math.max(...lignes.map(l => l.largeur)) * .16);
    const corps = lignes.filter(l => l.largeur >= seuil);
    const haut = corps[0].y, taille = corps.at(-1).y + 1 - haut;
    const tete = corps.filter(l => l.y >= haut + taille * .045 && l.y <= haut + taille * .15);
    if (!tete.length) return parDefaut;
    const mediane = valeurs => valeurs.sort((a, b) => a - b)[Math.floor(valeurs.length / 2)];
    const largeur = mediane(tete.map(l => l.largeur));
    // Un portrait déjà serré conserve les cheveux et le menton. Pour un
    // personnage entier, laisser de l'air autour du crâne et des épaules.
    if (taille < 2 * largeur) {
        return { x: (profil.gauche + profil.droite) / 2, y: haut + taille / 2,
            cote: Math.max(taille, profil.droite - profil.gauche) * 1.08 };
    }
    const cote = Math.min(taille * .85, Math.max(taille * .32, largeur * 2.05));
    return { x: mediane(tete.map(l => l.centre)), y: haut + Math.min(cote * .31, largeur * .62), cote };
}

export function chargerMedaillon(cadre, ref, nom, silhouetteVide) {
    const source = globalThis.IMAGES.url(ref, { ajustement: "visage" });
    if (cadre.dataset.source === source) {
        const portrait = cadre.querySelector("img");
        if (portrait) portrait.alt = nom;
        return;
    }
    cadre.dataset.source = source;
    cadre.innerHTML = silhouetteVide;
    if (!source) return;

    const img = new Image();
    img.alt = nom;
    img.draggable = false;
    img.className = "net";
    const repli = globalThis.IMAGES.url(ref, 480);
    let secours = false;
    if (globalThis.IMAGES.id(ref)) img.crossOrigin = "anonymous";
    img.onload = () => {
        if (cadre.dataset.source !== source) return;
        const reduction = 192 / Math.max(img.naturalHeight, img.naturalWidth);
        const h = Math.max(1, Math.round(img.naturalHeight * reduction));
        const w = Math.max(1, Math.round(img.naturalWidth * reduction));
        const { x, y, cote } = cadrage(img, w, h);
        img.style.width = 100 * w / cote + "%";
        img.style.left = (50 - 100 * x / cote) + "%";
        img.style.top = (50 - 100 * y / cote) + "%";
        cadre.replaceChildren(img);
    };
    img.onerror = () => {
        if (cadre.dataset.source !== source) return;
        if (!secours && repli !== source) {
            secours = true;
            img.src = repli;
        } else if (img.hasAttribute("crossorigin")) {
            img.removeAttribute("crossorigin");
            img.src = repli;
        }
    };
    img.src = source;
}
