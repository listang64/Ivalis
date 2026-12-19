// Adaptation de la seule étape « Pion de combat » pour FLUX Fast et Quality.
// La planche sert de référence à FLUX. Elle n’est jamais superposée à sa réponse.
import { cadrage } from "./portrait_livre.js?v=3";

export const consignePionFlux = [
    "Turn image 1 into a product photograph of one circular game token carved from a single piece of oiled walnut.",
    "Carve the facial likeness directly into the wood as a sculpted relief, from crown to chin only.",
    "Preserve the distinctive features, hair, headwear, ears and horns of the reference.",
    "The same natural brown wood grain and precise chisel marks continue across the entire face, eyes, hair and recessed field.",
    "All carving fits inside the inner circle, with a clear band of wood around it and an uninterrupted thin gold line along the rim.",
    "Straight overhead view, centered complete disk, warm raking daylight. The narrow margin outside the disk is flat pure magenta #FF00FF."
].join(" ");

export async function referencePionFlux(source) {
    const portrait = new Image();
    portrait.src = source;
    await portrait.decode();
    const w = portrait.naturalWidth, h = portrait.naturalHeight;
    // Le même profil de transparence que pour les têtes du ruban. Pour un
    // portrait resté opaque, cadrer le haut du plan américain du jeu.
    const cadre = cadrage(portrait);
    const champ = cadre ? w / cadre.largeur : h * .42;
    const x = cadre ? (.5 - cadre.gauche) * champ : w / 2;
    const y = cadre ? (.5 - cadre.haut) * champ : h * .15;
    const cote = Math.min(champ * .75, h * .34);

    const c = document.createElement("canvas");
    c.width = c.height = 1024;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ff00ff";
    ctx.fillRect(0, 0, 1024, 1024);
    function disque(r, couleur) {
        ctx.beginPath();
        ctx.arc(512, 512, r, 0, Math.PI * 2);
        ctx.fillStyle = couleur;
        ctx.fill();
    }
    disque(472, "#4a2918");
    disque(458, "#d7a24b");
    disque(450, "#754528");
    disque(412, "#452718");
    ctx.clip();
    const calque = document.createElement("canvas");
    calque.width = calque.height = 824;
    const visage = calque.getContext("2d", { willReadFrequently: true });
    visage.drawImage(portrait, x - cote / 2, y - cote / 2, cote, cote, 0, 0, 824, 824);

    // Fondre le cou et les bords du visage dans la matière du médaillon.
    // Les couleurs du portrait en pied ne doivent pas guider le rendu du bois.
    const face = visage.getImageData(0, 0, 824, 824);
    const p = face.data;
    for (let i = 0; i < p.length; i += 4) {
        const lumiere = .299 * p[i] + .587 * p[i + 1] + .114 * p[i + 2];
        p[i] = 28 + .84 * lumiere;
        p[i + 1] = 12 + .61 * lumiere;
        p[i + 2] = 6 + .39 * lumiere;
    }
    visage.putImageData(face, 0, 0);
    ctx.drawImage(calque, 100, 100);
    const bord = ctx.createRadialGradient(512, 485, 260, 512, 512, 410);
    bord.addColorStop(0, "rgba(69,39,24,0)");
    bord.addColorStop(1, "#452718");
    disque(412, bord);
    return new Promise((ok, non) => c.toBlob(b => b ? ok(b) : non(new Error("Visage illisible.")), "image/png"));
}
