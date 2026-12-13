import { exporterCarte } from "./export_carte.js?v=1";

// Le brouillon ne modifie ni l'image d'origine, ni les parties des autres joueurs.
// Un trait mémorise son outil, son diamètre et les couples x,y dans le repère du livre.
const FORMAT = "Ivalis/Pinceau_Monde_587";
const CLE = "ivalis_pinceau_monde_587_v1";
const MODES = ["estomper", "effacer", "restaurer"];
const MIN = 6, MAX = 240;

function lireTraits(largeur, hauteur) {
    try {
        const donnees = JSON.parse(localStorage.getItem(CLE) || "{}");
        if (donnees.format !== FORMAT || donnees.version !== 1 ||
            donnees.largeur !== largeur || donnees.hauteur !== hauteur) return [];
        const { traits } = donnees;
        if (Array.isArray(traits) && traits.every(t =>
            MODES.includes(t.mode) && Number.isInteger(t.taille) && t.taille >= MIN && t.taille <= MAX &&
            Array.isArray(t.points) && t.points.length >= 2 && t.points.length % 2 === 0 &&
            t.points.every((v, i) => Number.isInteger(v) && v >= 0 && v <= (i % 2 ? hauteur : largeur)))) return traits;
    } catch { /* stockage local indisponible */ }
    return [];
}

// Masque alpha commun aux deux moitiés de la carte. Les noms, l'échelle et
// les zones cliquables sont sur un autre calque et restent intacts.
function creerMasque(largeur, hauteur) {
    const toile = document.createElement("canvas");
    toile.width = largeur;
    toile.height = hauteur;
    const ctx = toile.getContext("2d");
    let url = "", enCours = false, aPublier = false, visible = false;

    function appliquer() {
        for (const img of document.querySelectorAll(".page-carte .image-carte, .loupe-moitie .image-carte")) {
            if (url) img.style.setProperty("--masque-carte", `url("${url}")`);
            else img.style.removeProperty("--masque-carte");
        }
    }

    // Une seule conversion à la fois, sans bloquer le déplacement du pointeur.
    function rafraichir() {
        aPublier = true;
        if (enCours) return;
        enCours = true;
        requestAnimationFrame(() => {
            aPublier = false;
            toile.toBlob(async blob => {
                if (blob && visible) {
                    const image = new Image();
                    image.src = URL.createObjectURL(blob);
                    try {
                        await image.decode();
                        if (visible) {
                            const avant = url;
                            url = image.src;
                            appliquer();
                            if (avant) URL.revokeObjectURL(avant);
                        }
                    } catch (erreur) {
                        console.warn("Aperçu du pinceau indisponible", erreur);
                    } finally {
                        if (image.src !== url) URL.revokeObjectURL(image.src);
                    }
                }
                enCours = false;
                if (aPublier && visible) rafraichir();
            });
        });
    }

    function tampon(trait, x, y) {
        const r = trait.taille / 2;
        ctx.globalCompositeOperation = trait.mode === "restaurer" ? "source-over" : "destination-out";
        const couleur = ctx.createRadialGradient(x, y, 0, x, y, r);
        if (trait.mode === "estomper") {
            couleur.addColorStop(0, "rgba(255,255,255,0.28)");
        } else {
            couleur.addColorStop(0.9, "white");
        }
        couleur.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = couleur;
        ctx.fillRect(x - r, y - r, trait.taille, trait.taille);
    }

    function segment(trait, i) {
        const p = trait.points;
        if (!i) return tampon(trait, p[0], p[1]);
        const x = p[i - 2], y = p[i - 1], dx = p[i] - x, dy = p[i + 1] - y;
        const pas = Math.ceil(Math.hypot(dx, dy) / (trait.taille / 6));
        for (let j = 1; j <= pas; j++) tampon(trait, x + dx * j / pas, y + dy * j / pas);
    }

    function rejouer(traits) {
        visible = traits.length > 0;
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, largeur, hauteur);
        if (!visible) {
            if (url) URL.revokeObjectURL(url);
            url = "";
            appliquer();
            return;
        }
        for (const trait of traits) {
            for (let i = 0; i < trait.points.length; i += 2) segment(trait, i);
        }
        rafraichir();
    }
    function ajouter(trait, x, y) {
        const p = trait.points, i = p.length;
        if (i && Math.hypot(x - p[i - 2], y - p[i - 1]) < Math.max(1, trait.taille / 8)) return;
        p.push(x, y);
        segment(trait, i);
        visible = true;
        rafraichir();
    }
    return { rejouer, ajouter, appliquer };
}

export function creerPinceau({ largeur, hauteur, el, estDev, pointDepuisEcran, dessiner, versLaCarte }) {
    let edition = false, barre, svg, cercle, masque, geste, brouillonVisible = false;
    const traits = lireTraits(largeur, hauteur), annules = [];
    const actif = () => edition && estDev();
    const code = () => JSON.stringify({ format: FORMAT, version: 1, largeur, hauteur, traits });
    const outil = () => barre.querySelector('[aria-pressed="true"]').dataset.mode;
    const taille = () => Number(barre.querySelector("input").value);

    function etat() {
        barre.querySelector(".pinceau-annuler").disabled = !traits.length;
        barre.querySelector(".pinceau-refaire").disabled = !annules.length;
        barre.querySelector(".pinceau-exporter").disabled = !traits.length;
        barre.querySelector(".pinceau-reset").disabled = !traits.length;
    }
    function sauver() {
        etat();
        try {
            if (traits.length) localStorage.setItem(CLE, code());
            else localStorage.removeItem(CLE);
            barre.querySelector("small").textContent = "Brouillon local";
        } catch { barre.querySelector("small").textContent = "Non enregistré · exporte le code"; }
    }
    function fermer() {
        edition = false;
        dessiner();
    }
    function installer(bouton) {
        barre = document.createElement("div");
        barre.hidden = true;
        barre.id = "pinceau-carte";
        barre.setAttribute("role", "group");
        barre.setAttribute("aria-label", "Pinceau de la carte");
        barre.innerHTML = `
            <small role="status">Brouillon local</small>
            <div class="pinceau-modes">
              <button data-mode="estomper" aria-pressed="true">Estomper</button>
              <button data-mode="effacer" aria-pressed="false">Effacer</button>
              <button data-mode="restaurer" aria-pressed="false">Restaurer</button>
            </div>
            <label>Taille <input type="range" min="${MIN}" max="${MAX}" value="80"><output>80</output></label>
            <div>
              <button class="pinceau-annuler" title="Annuler" aria-label="Annuler">↶</button>
              <button class="pinceau-refaire" title="Rétablir" aria-label="Rétablir">↷</button>
              <button class="pinceau-reset">Réinitialiser</button>
            </div>
            <div><button class="pinceau-exporter">Exporter</button>
              <button class="pinceau-fin">Terminer</button></div>`;
        const modes = barre.querySelectorAll("[data-mode]");
        for (const b of modes) b.onclick = () => {
            for (const m of modes) m.setAttribute("aria-pressed", String(m === b));
        };
        barre.querySelector("input").oninput = () => {
            barre.querySelector("output").value = taille();
            cercle?.setAttribute("r", taille() / 2);
        };
        barre.querySelector(".pinceau-annuler").onclick = () => {
            if (!geste && traits.length) { annules.push(traits.pop()); masque.rejouer(traits); sauver(); }
        };
        barre.querySelector(".pinceau-refaire").onclick = () => {
            if (!geste && annules.length) { traits.push(annules.pop()); masque.rejouer(traits); sauver(); }
        };
        barre.querySelector(".pinceau-reset").onclick = () => {
            if (geste || !confirm("Effacer toutes les retouches de ce brouillon ?")) return;
            traits.length = annules.length = 0;
            masque.rejouer(traits);
            sauver();
        };
        barre.querySelector(".pinceau-exporter").onclick = () => {
            if (actif() && !geste) exporterCarte(code(), "Exporter les retouches",
                `${traits.length} trait${traits.length > 1 ? "s" : ""} sur la carte du monde.`, "ivalis-retouches-carte.json");
        };
        barre.querySelector(".pinceau-fin").onclick = fermer;
        bouton.onclick = () => {
            const livre = window.GRIMOIRE;
            if (!estDev() || !livre?.enPartie()) return;
            window.basculerPopupRegions(false);
            if (edition) return fermer();
            livre.ecran().appendChild(barre);
            edition = true;
            etat();
            versLaCarte();
            dessiner();
        };
    }

    function pointer(e) {
        const p = pointDepuisEcran(e.clientX, e.clientY);
        const x = Math.round(p.x), y = Math.round(p.y);
        cercle.setAttribute("cx", x);
        cercle.setAttribute("cy", y);
        cercle.setAttribute("visibility", "visible");
        if (!geste) return;
        // Finir au bord : si le pointeur revient ailleurs, ne pas tracer de diagonale.
        const bordX = Math.max(0, Math.min(largeur, x)), bordY = Math.max(0, Math.min(hauteur, y));
        masque.ajouter(geste.trait, bordX, bordY);
        if (x !== bordX || y !== bordY) finir(true);
    }
    function finir(valider) {
        const { trait } = geste;
        geste = null;
        if (valider && trait.points.length) {
            traits.push(trait);
            annules.length = 0;
            sauver();
        } else masque.rejouer(traits);
        cercle.setAttribute("visibility", "hidden");
    }
    function brancher() {
        svg.addEventListener("pointerdown", e => {
            if (!actif() || geste || e.button !== 0 || !e.target.classList.contains("surface-pinceau")) return;
            e.preventDefault();
            e.stopPropagation();
            svg.setPointerCapture(e.pointerId);
            geste = { id: e.pointerId, trait: { mode: outil(), taille: taille(), points: [] } };
            pointer(e);
        });
        svg.addEventListener("pointermove", e => {
            if (!actif() || !cercle || (geste && geste.id !== e.pointerId)) return;
            pointer(e);
        });
        const relacher = e => {
            if (geste?.id !== e.pointerId) return;
            if (e.type === "pointerup") pointer(e);
            if (geste) finir(e.type === "pointerup");
        };
        for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) svg.addEventListener(type, relacher);
        svg.addEventListener("pointerleave", () => cercle?.setAttribute("visibility", "hidden"));
    }
    function afficher(cible, visible) {
        if (!barre) return;
        const dev = estDev() && window.GRIMOIRE.enPartie();
        if (!dev) edition = false;
        if (svg !== cible) { svg = cible; brancher(); }
        if (geste && (!visible || !edition)) { geste = null; masque.rejouer(traits); }
        barre.hidden = !visible || !edition;
        svg.classList.toggle("edition-pinceau", !barre.hidden);
        if (dev && !brouillonVisible && (traits.length || edition)) {
            masque ??= creerMasque(largeur, hauteur);
            masque.rejouer(traits);
            brouillonVisible = true;
        } else if (!dev && brouillonVisible) {
            masque.rejouer([]);
            brouillonVisible = false;
        } else if (brouillonVisible && visible) masque.appliquer();
        cercle = null;
        if (barre.hidden) return;
        cercle = el("circle", { r: taille() / 2, visibility: "hidden", class: "curseur-pinceau" });
        svg.append(el("rect", { width: largeur, height: hauteur, fill: "transparent", class: "surface-pinceau" }), cercle);
    }
    return { installer, actif, fermer, afficher };
}
