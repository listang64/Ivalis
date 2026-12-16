import { CITES, imageCite } from "./cites_monde.js?v=5";
import { exporterCarte } from "./export_carte.js?v=1";

const CLE = "ivalis_brouillon_cites_616";
const format = "Ivalis/Cites_Monde_600";
const secours = (c, nom) => "images/cites/" + c.cle + (nom ? "-nom" : "") + ".webp";

// Réutiliser le nœud décodé, y compris si le joueur ouvre la cité en cours de chargement.
const panoramas = new Map();
function vueCite(c) {
    const url = imageCite(c, window.VILLAGES_REGIONAUX?.[c.id]?.image);
    const avant = panoramas.get(c.id);
    if (avant?.url === url) return avant.image;
    const image = new Image();
    image.alt = "Vue de " + c.nom;
    image.draggable = false;
    image.addEventListener("error", () => {
        image.src = secours(c, false) + (c.id === "L-ARCAI" ? "?v=601" : "");
    }, { once: true });
    image.src = url;
    const pret = image.decode?.().catch(() => {});
    panoramas.set(c.id, { url, image, pret });
    return image;
}
// Sur tablette, utiliser le temps du sceau pour décoder les panoramas.
// À l'ouverture, vueCite réutilise les mêmes nœuds si les URL n'ont pas changé.
export function preparerPanoramas() {
    CITES.forEach(vueCite);
    return Promise.all(CITES.map(c => panoramas.get(c.id).pret));
}
function prechargerCites() {
    if (window.GRIMOIRE?.ouvert()) CITES.forEach(vueCite);
}
window.addEventListener("livre-ouvert", prechargerCites);
window.addEventListener("villages-regionaux-maj", prechargerCites);
prechargerCites();

function panorama(c) {
    const fenetre = document.createElement("dialog");
    fenetre.className = "panorama-cite";
    fenetre.setAttribute("aria-label", c.nom);
    fenetre.innerHTML = `
        <div class="cartouche-cite">${c.nom}</div>
        <button type="button" class="fermer-cite" aria-label="Fermer">
          <svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
            <path d="M5 5l6 3 5 6 5-6 6-3-3 6-6 5 6 5 3 6-6-3-5-6-5 6-6 3 3-6 6-5-6-5z"/>
            <path d="M16 1l2 3-2 3-2-3zM16 25l2 3-2 3-2-3zM1 16l3-2 3 2-3 2zM25 16l3-2 3 2-3 2z"/>
          </svg>
        </button>
        <button type="button" class="loupe-cite" title="Ouvrir la fiche de ${c.nom}" aria-label="Ouvrir la fiche de ${c.nom}">
          <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true">
            <circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="8" stroke-width="1"/>
            <path d="M10 15q1-5 6-5" stroke-width="1.7" stroke-linecap="round"/>
            <path d="m24 24 11 11" stroke-linecap="round" stroke-width="5"/>
          </svg>
        </button>`;
    fenetre.prepend(vueCite(c));
    fenetre.querySelector(".fermer-cite").onclick = () => fenetre.close();
    fenetre.onclick = e => { if (e.target === fenetre) fenetre.close(); };
    fenetre.onclose = () => fenetre.remove();
    fenetre.querySelector(".loupe-cite").onclick = () => {
        fenetre.close();
        if (window.LOUPE_CARTES?.etat() === "ouverte") window.LOUPE_CARTES.fermerVite();
        if (!window.DECOUVERTES.entree(c.id)) window.DECOUVERTES.veiller();
        window.GRIMOIRE_LIEUX.ouvrir({ fiche: c.id });
    };
    document.body.appendChild(fenetre);
    fenetre.showModal();
}

export function creerCitesCarte({ largeur, hauteur, el, estDev, pointDepuisEcran, dessiner, versLaCarte }) {
    let edition = false, barre, bouton, svg, geste, cite = CITES[0], piece = "carre";
    const actif = () => edition && estDev();
    const limiter = (n, min, max) => Math.round(Math.max(min, Math.min(n, max)));
    const bornes = type => type === "carre" ? [5, 65] : [45, 390];
    // Les carrés et les lettrages sont calibrés sur le livre, indépendamment des tracés.
    const defauts = () => Object.fromEntries(CITES.map(c => [c.id, { carre: c.carre, titre: c.titre }]));
    function ajuster(c, type, p) {
        const taille = limiter(p.taille, ...bornes(type));
        const dx = Math.ceil(taille / 2), dy = Math.ceil(dx * (type === "titre" ? c.aspect : 1));
        return { x: limiter(p.x, dx, largeur - dx), y: limiter(p.y, dy, hauteur - dy), taille };
    }
    function lire() {
        try {
            const data = JSON.parse(localStorage.getItem(CLE));
            if (data?.format !== format) return null;
            const resultat = {};
            for (const c of CITES) {
                resultat[c.id] = {};
                for (const type of ["carre", "titre"]) {
                    const p = data.cites[c.id][type];
                    if (![p.x, p.y, p.taille].every(Number.isFinite)) return null;
                    resultat[c.id][type] = ajuster(c, type, p);
                }
            }
            return resultat;
        } catch { return null; }
    }
    let brouillon = lire();
    const placements = () => (estDev() && brouillon) || defauts();
    const code = () => JSON.stringify({ format, version: 1, largeur, hauteur, cites: placements() });
    function sauver() {
        try { localStorage.setItem(CLE, code()); }
        catch { barre.querySelector("output").textContent = "Stockage indisponible, exporte le code."; }
    }
    function exporter() {
        if (!estDev()) return;
        exporterCarte(code(), "Exporter les deux cités", "Carrés et noms d’Arcaï et de Volcanisse.", "ivalis-cites.json");
    }
    function choisir(c, type) {
        cite = c;
        piece = type;
        barre.querySelector("select").value = c.id;
        const curseur = barre.querySelector("input");
        [curseur.min, curseur.max] = bornes(type);
        curseur.value = placements()[c.id][type].taille;
        barre.querySelector("output").textContent = curseur.value;
        for (const b of barre.querySelectorAll("[data-piece]")) b.setAttribute("aria-pressed", b.dataset.piece === type);
        for (const g of svg.querySelectorAll("[data-cite]")) g.classList.toggle("choisi", g.dataset.cite === c.id && g.dataset.piece === type);
    }
    // Pendant un glissement, conserver la capture du doigt et les images chargées.
    const formes = new Map();
    function placer(c, type, p) {
        const { dessin, prise } = formes.get(c.id + type);
        const h = type === "titre" ? p.taille * c.aspect : p.taille;
        const cadrer = (e, w, h) => {
            e.setAttribute("x", p.x - w / 2);
            e.setAttribute("y", p.y - h / 2);
            e.setAttribute("width", w);
            e.setAttribute("height", h);
        };
        cadrer(dessin, p.taille, h);
        if (prise) cadrer(prise, Math.max(38, p.taille), Math.max(38, h));
    }
    function modifier(p) {
        brouillon ??= defauts();
        const cible = ajuster(cite, piece, p);
        brouillon[cite.id][piece] = cible;
        placer(cite, piece, cible);
        barre.querySelector("output").textContent = cible.taille;
    }
    function fermer() {
        edition = false;
        geste = null;
        dessiner();
    }
    function installer(voisin, fermerAutres) {
        bouton = document.createElement("button");
        bouton.type = "button";
        bouton.id = "btn-cites-carte";
        bouton.className = voisin.className;
        bouton.textContent = "Placer les cités";
        const extraire = bouton.cloneNode();
        extraire.id = "btn-export-cites";
        extraire.textContent = "Exporter les cités";
        extraire.onclick = exporter;
        voisin.after(bouton, extraire);
        barre = document.createElement("div");
        barre.id = "editeur-cites";
        barre.hidden = true;
        barre.innerHTML = `<select aria-label="Cité">${CITES.map(c => `<option value="${c.id}">${c.nom}</option>`).join("")}</select>
            <button type="button" data-piece="carre">■ Carré</button><button type="button" data-piece="titre">Nom</button>
            <label>Taille <input type="range" step="1"><output></output></label>
            <button type="button" class="export-cites">Exporter</button>
            <button type="button" class="fin-cites">Terminer</button>`;
        barre.querySelector("select").onchange = e => choisir(CITES.find(c => c.id === e.target.value), piece);
        for (const b of barre.querySelectorAll("[data-piece]")) b.onclick = () => choisir(cite, b.dataset.piece);
        barre.querySelector("input").oninput = e => {
            if (!actif()) return;
            modifier({ ...placements()[cite.id][piece], taille: Number(e.target.value) });
            sauver();
        };
        barre.querySelector(".export-cites").onclick = exporter;
        barre.querySelector(".fin-cites").onclick = fermer;
        bouton.onclick = () => {
            if (!estDev() || !window.GRIMOIRE?.enPartie()) return;
            window.basculerPopupRegions(false);
            if (edition) return fermer();
            fermerAutres();
            window.GRIMOIRE.ecran().appendChild(barre);
            edition = true;
            versLaCarte();
            dessiner();
        };
    }

    function gestes() {
        svg.addEventListener("pointerdown", e => {
            if (!actif() || geste || e.button !== 0) return;
            const cible = e.target.closest("[data-cite]");
            if (!cible && !e.target.matches(".fond-cites")) return;
            e.preventDefault();
            e.stopPropagation();
            if (cible) choisir(CITES.find(c => c.id === cible.dataset.cite), cible.dataset.piece);
            const p = pointDepuisEcran(e.clientX, e.clientY), avant = placements()[cite.id][piece];
            geste = { id: e.pointerId, dx: cible ? avant.x - p.x : 0, dy: cible ? avant.y - p.y : 0, avant };
            svg.setPointerCapture(e.pointerId);
            if (!cible) modifier({ ...avant, ...p });
        });
        svg.addEventListener("pointermove", e => {
            if (geste?.id !== e.pointerId || !actif()) return;
            const p = pointDepuisEcran(e.clientX, e.clientY);
            modifier({ ...geste.avant, x: p.x + geste.dx, y: p.y + geste.dy });
        });
        for (const fin of ["pointerup", "pointercancel", "lostpointercapture"]) {
            svg.addEventListener(fin, e => {
                if (geste?.id !== e.pointerId) return;
                geste = null;
                if (actif() && brouillon) sauver();
            });
        }
    }

    function afficher(cible, vue, encre, autreEdition) {
        if (svg !== cible) { svg = cible; gestes(); }
        if (edition && (!estDev() || !window.GRIMOIRE.enPartie())) edition = false;
        if (!vue || !actif()) geste = null;
        if (barre) barre.hidden = !vue || !actif();
        if (bouton) {
            bouton.disabled = !window.GRIMOIRE.enPartie();
            bouton.textContent = actif() ? "Terminer le placement" : "Placer les cités";
        }
        svg.classList.toggle("edition-cites", actif());
        formes.clear();
        const positions = placements();
        if (vue && actif()) svg.appendChild(el("rect", { width: largeur, height: hauteur, class: "fond-cites" }));
        for (const c of CITES) {
            for (const type of ["titre", "carre"]) {
                const nom = type === "titre";
                const dessin = el(nom ? "image" : "rect", { class: "encre-cite" });
                const prise = vue && !autreEdition ? el("rect", { rx: 4 }) : null;
                formes.set(c.id + type, { dessin, prise });
                placer(c, type, positions[c.id][type]);
                if (nom) {
                    dessin.addEventListener("error", () => dessin.setAttribute("href", secours(c, true)), { once: true });
                    dessin.setAttribute("href", globalThis.IMAGES.url(c.lettrage));
                }
                encre.appendChild(dessin);
                if (!prise) continue;
                // La prise reste sur la carte au repos. Le dessin, lui, tourne avec le papier.
                const g = el("g", { "data-cite": c.id, "data-piece": type, role: "button", tabindex: 0,
                    "aria-label": actif() ? c.nom + (nom ? " · nom" : " · carré") : c.nom });
                g.appendChild(prise);
                const action = () => actif() ? choisir(c, type) : panorama(c);
                g.onclick = e => { e.stopPropagation(); action(); };
                g.onkeydown = e => {
                    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); action(); }
                };
                svg.appendChild(g);
            }
        }
        if (vue && actif()) choisir(cite, piece);
    }
    return { actif, installer, afficher, fermer };
}
