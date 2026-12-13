// Les légendes du monde sont communes à toutes les parties, indépendantes des
// boîtes de navigation. Un champ par nom pour ne pas écraser les autres tracés.
import { db } from "./firebase-config.js?v=2";
import { doc, onSnapshot, setDoc, deleteField } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

export function creerNomsCarte({ largeur, hauteur, el, estDev, pointDepuisEcran, dessiner, versLaCarte }) {
    const ref = () => doc(db, "Carte_Livre", "Noms_Monde_581");
    const noms = new Map();
    const limiter = (v, min, max) => Math.round(Math.max(min, Math.min(max, v)));
    let edition = false, selection = null, geste = null, barre, champ, svg, calque;
    const actif = () => edition && estDev();

    function ecouter() {
        onSnapshot(ref(), snap => {
            noms.clear();
            for (const [id, nom] of Object.entries(snap.data() || {})) {
                if (/^[\w-]+$/.test(id) && typeof nom?.texte === "string" &&
                    Array.isArray(nom.points) && nom.points.length === 3 &&
                    nom.points.every(p => Number.isFinite(p?.x) && Number.isFinite(p?.y))) noms.set(id, nom);
            }
            if (selection && !noms.has(selection)) choisir(null);
            if (svg) tracer();
        }, erreur => console.error("Lecture des noms de la carte", erreur));
    }

    async function sauver(id, nom) {
        if (!actif()) return;
        const avant = noms.get(id);
        if (nom) noms.set(id, nom);
        else noms.delete(id);
        choisir(nom ? id : null);
        tracer();
        try {
            await setDoc(ref(), { [id]: nom || deleteField() }, { merge: true });
        } catch (erreur) {
            if (avant) noms.set(id, avant);
            else noms.delete(id);
            if (selection === id || !selection) choisir(avant ? id : null);
            tracer();
            console.error("Écriture du nom sur la carte", erreur);
            window.alert("Ce changement n’a pas pu être enregistré sur la carte.");
        }
    }

    function choisir(id) {
        geste = null;
        selection = id;
        champ.value = noms.get(id)?.texte || "";
        barre.querySelector('[type="submit"]').textContent = id ? "Renommer" : "Ajouter";
        barre.querySelector(".nom-supprimer").disabled = !id;
        barre.querySelector(".nom-nouveau").disabled = !id;
    }

    function fermer() {
        edition = false;
        choisir(null);
        dessiner();
    }

    function installer(bouton) {
        barre = document.createElement("form");
        barre.hidden = true;
        barre.id = "editeur-noms-carte";
        barre.setAttribute("aria-label", "Noms de la carte");
        barre.innerHTML = `
            <span class="nom-titre">Noms de la carte</span>
            <input aria-label="Nom à inscrire" placeholder="Nom de la région" autocomplete="off" maxlength="60" required>
            <button type="submit">Ajouter</button>
            <button type="button" class="nom-nouveau">＋ Nouveau</button>
            <button type="button" class="nom-supprimer">Supprimer</button>
            <button type="button" class="nom-fin">Terminer</button>`;
        champ = barre.querySelector("input");
        barre.addEventListener("submit", e => {
            e.preventDefault();
            e.stopPropagation();
            const texte = champ.value.trim();
            if (!actif() || !texte) return;
            champ.blur();
            const actuel = noms.get(selection);
            if (actuel) return sauver(selection, { ...actuel, texte });
            const x = largeur / 2, y = hauteur / 2 + (noms.size % 5 - 2) * 55;
            const rayon = Math.min(largeur * 0.43, Math.max(75, texte.length * 11));
            sauver(crypto.randomUUID(), { texte, points: [{ x: x - rayon, y }, { x, y }, { x: x + rayon, y }] });
        });
        barre.querySelector(".nom-nouveau").onclick = () => { choisir(null); tracer(); champ.focus(); };
        barre.querySelector(".nom-supprimer").onclick = () => {
            if (selection && confirm(`Supprimer « ${noms.get(selection).texte} » de la carte ?`)) sauver(selection, null);
        };
        barre.querySelector(".nom-fin").onclick = fermer;
        bouton.onclick = () => {
            const livre = window.GRIMOIRE;
            if (!estDev() || !livre?.enPartie()) return;
            window.basculerPopupRegions(false);
            if (edition) return fermer();
            livre.ecran().appendChild(barre);
            edition = true;
            choisir(null);
            versLaCarte();
            dessiner();
        };
    }

    // La poignée centrale est SUR la courbe : on déduit le point de contrôle
    // de la Bézier quadratique en imposant B(1/2) = milieu.
    function tracerNom(g, id, { texte, points }) {
        const [a, m, b] = points;
        const cx = 2 * m.x - (a.x + b.x) / 2;
        const cy = 2 * m.y - (a.y + b.y) / 2;
        const chemin = el("path", { id: "courbe-" + id, class: "nom-courbe",
            d: `M${a.x} ${a.y} Q${cx} ${cy} ${b.x} ${b.y}`, fill: "none" });
        g.appendChild(chemin);
        const longueur = chemin.getTotalLength();
        const taille = Math.min(46, Math.max(15, longueur / (texte.length * 0.64)));
        const t = el("text", { class: "nom-texte", "font-size": taille, dy: -6 });
        const ligne = el("textPath", { href: "#" + chemin.id, startOffset: "50%", "text-anchor": "middle",
            textLength: Math.max(1, longueur - 8), lengthAdjust: "spacingAndGlyphs" });
        ligne.textContent = texte;
        t.appendChild(ligne);
        g.appendChild(t);
        if (!actif()) return;
        // La prise transparente élargit la cible du doigt sans grossir les trois points.
        const prise = el("path", { class: "nom-prise", d: chemin.getAttribute("d"), fill: "none" });
        g.appendChild(prise);
        if (selection !== id) return;
        g.classList.add("choisi");
        points.forEach(({ x, y }, i) => {
            const poignee = el("g", { "data-poignee": i, transform: `translate(${x} ${y})` });
            poignee.append(el("rect", { x: -22, y: -11, width: 44, height: 36, fill: "transparent" }), el("circle", { r: 9, class: "nom-point" }));
            g.appendChild(poignee);
        });
    }

    function tracer() {
        calque?.remove();
        calque = el("g", { class: "noms-carte" });
        svg.appendChild(calque);
        if (actif()) calque.appendChild(el("rect", { width: largeur, height: hauteur, fill: "transparent", class: "nom-fond" }));
        function ajouter(nom, id) {
            const g = el("g", { "data-nom": id });
            calque.appendChild(g);
            tracerNom(g, id, nom);
        }
        for (const [id, nom] of noms) if (id !== selection) ajouter(nom, id);
        if (noms.has(selection)) ajouter(geste?.apercu || noms.get(selection), selection);
    }

    function commencer(e) {
        if (!actif() || geste || e.button !== 0 || !e.target.closest(".noms-carte")) return;
        e.preventDefault();
        e.stopPropagation();
        champ.blur();
        const id = e.target.closest("[data-nom]")?.dataset.nom;
        const index = e.target.closest("[data-poignee]")?.dataset.poignee;
        choisir(id || null);
        if (id) {
            svg.setPointerCapture(e.pointerId);
            geste = { doigt: e.pointerId, index: Number(index), depart: pointDepuisEcran(e.clientX, e.clientY), nom: noms.get(id) };
        }
        tracer();
    }
    function deplacer(e) {
        if (geste?.doigt !== e.pointerId || !actif()) return;
        const { index, depart, nom } = geste;
        const p = pointDepuisEcran(e.clientX, e.clientY);
        let dx = p.x - depart.x, dy = p.y - depart.y;
        const points = nom.points.map(p => ({ ...p }));
        if (Number.isNaN(index)) {
            // Le déplacement du libellé conserve intégralement sa courbure.
            dx = limiter(dx, 15 - points[0].x, largeur - 15 - points[2].x);
            dy = limiter(dy, 55 - Math.min(...points.map(p => p.y)), hauteur - 22 - Math.max(...points.map(p => p.y)));
            points.forEach(q => { q.x += dx; q.y += dy; });
        } else {
            const q = points[index];
            q.y = limiter(q.y + dy, 55, hauteur - 22);
            if (index === 0) q.x = limiter(q.x + dx, 15, points[2].x - 90);
            if (index === 2) q.x = limiter(q.x + dx, points[0].x + 90, largeur - 15);
            // Garder le texte dans le sens de lecture, sans boucle.
            const quart = (points[2].x - points[0].x) / 4;
            points[1].x = limiter(points[1].x + (index === 1 ? dx : 0), points[0].x + quart, points[2].x - quart);
        }
        geste.apercu = { ...nom, points };
        const g = calque.querySelector(".choisi");
        g.replaceChildren();
        tracerNom(g, selection, geste.apercu);
    }
    function finir(e) {
        if (geste?.doigt !== e.pointerId) return;
        const { apercu } = geste;
        geste = null;
        if (e.type === "pointerup" && apercu && actif()) sauver(selection, apercu);
        else tracer();
    }
    function afficher(cible, visible) {
        if (svg !== cible) {
            svg = cible;
            svg.addEventListener("pointerdown", commencer);
            svg.addEventListener("pointermove", deplacer);
            for (const fin of ["pointerup", "pointercancel", "lostpointercapture"]) svg.addEventListener(fin, finir);
        }
        if (edition && (!estDev() || !window.GRIMOIRE.enPartie())) { edition = false; choisir(null); }
        if (!visible) geste = null;
        if (barre) barre.hidden = !visible || !actif();
        svg.classList.toggle("edition-noms", actif());
        tracer();
    }
    return { installer, afficher, actif, fermer, ecouter };
}
