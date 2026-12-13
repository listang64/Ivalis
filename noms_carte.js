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

    function exporter() {
        if (!actif() || !noms.size) return;
        // Trois points, en unités du livre, suffisent à restituer chaque courbe.
        // Garder les identifiants même si deux régions portent le même nom.
        const code = JSON.stringify({
            format: "Ivalis/Noms_Monde_581", version: 1, largeur, hauteur,
            noms: Object.fromEntries([...noms].map(([id, { texte, points }]) =>
                [id, { texte, points: points.map(({ x, y }) => ({ x, y })) }]))
        });
        const boite = document.createElement("dialog");
        boite.className = "export-noms-carte";
        boite.setAttribute("aria-label", "Exporter les noms de la carte");
        boite.innerHTML = `
            <strong>Exporter les noms de la carte</strong>
            <p>${noms.size} nom${noms.size > 1 ? "s" : ""} avec position et courbure. Copie ce code pour le partager.</p>
            <textarea aria-label="Code des noms de la carte" readonly spellcheck="false"></textarea>
            <p role="status"></p>
            <div><button type="button" class="nom-copier">Copier le code</button>
                <a download="ivalis-noms-carte.json">Télécharger le JSON</a>
                <button type="button" class="nom-fermer">Fermer</button></div>`;
        const zone = boite.querySelector("textarea"), statut = boite.querySelector('[role="status"]');
        zone.value = code;
        const url = URL.createObjectURL(new Blob([code], { type: "application/json" }));
        boite.querySelector("a").href = url;
        boite.querySelector(".nom-copier").onclick = async () => {
            try {
                await navigator.clipboard.writeText(code);
                statut.textContent = "Code copié !";
            } catch {
                zone.focus();
                zone.select();
                statut.textContent = "Code sélectionné. Utilise la commande Copier de ton appareil.";
            }
        };
        boite.querySelector(".nom-fermer").onclick = () => boite.close();
        boite.onclose = () => { URL.revokeObjectURL(url); boite.remove(); };
        document.body.appendChild(boite);
        boite.showModal();
    }

    function installer(bouton) {
        barre = document.createElement("form");
        barre.hidden = true;
        barre.id = "editeur-noms-carte";
        barre.setAttribute("aria-label", "Noms de la carte");
        barre.innerHTML = `
            <span class="nom-titre">Noms de la carte</span>
            <input aria-label="Nom à inscrire" placeholder="Nom de la région" autocomplete="off" required>
            <button type="submit">Ajouter</button>
            <button type="button" class="nom-nouveau">＋ Nouveau</button>
            <button type="button" class="nom-supprimer">Supprimer</button>
            <button type="button" class="nom-exporter">Exporter les noms</button>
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
        barre.querySelector(".nom-exporter").onclick = exporter;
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

    // Deux arcs se rejoignent sur la poignée centrale, avec la même tangente
    // parallèle à AB. À faible courbure, on retrouve la parabole d’origine
    // coupée en deux. Pour un grand arc, élargir le sommet plutôt que le pincer.
    function courbe([a, m, b]) {
        const dx = b.x - a.x, dy = b.y - a.y;
        const longueur2 = dx * dx + dy * dy || 1;
        const hauteurRelative = Math.abs(dx * (m.y - a.y) - dy * (m.x - a.x)) / longueur2;
        const position = ((m.x - a.x) * dx + (m.y - a.y) * dy) / longueur2;
        const arrondi = Math.max(0, Math.min(1, 4 * hauteurRelative - 1));
        // Même si le sommet dépasse un bout, conserver une tangente des deux
        // côtés de la poignée pour ne pas former un angle entre les lettres.
        const part = Math.max(0.18, Math.min(0.82, position));
        const portee = fraction => 0.25 * (1 - arrondi) + 0.9 * fraction * arrondi;
        const gauche = portee(part), droite = portee(1 - part);
        return `M${a.x} ${a.y} Q${m.x - gauche * dx} ${m.y - gauche * dy} ${m.x} ${m.y}`
            + ` Q${m.x + droite * dx} ${m.y + droite * dy} ${b.x} ${b.y}`;
    }

    function tracerNom(g, id, { texte, points }) {
        const chemin = el("path", { id: "courbe-" + id, class: "nom-courbe",
            d: courbe(points), fill: "none" });
        g.appendChild(chemin);
        const longueur = chemin.getTotalLength();
        const taille = Math.min(46, Math.max(15, longueur / (texte.length * 0.64)));
        // Ajuster le nom entier sur <text> : certains navigateurs ignorent
        // textLength sur <textPath>. Garder de la place aux deux extrémités.
        const marge = Math.min(longueur * 0.04, Math.max(4, taille * 0.22));
        const t = el("text", { class: "nom-texte", "font-size": taille, dy: -6,
            textLength: Math.max(1, longueur - 2 * marge), lengthAdjust: "spacingAndGlyphs" });
        const ligne = el("textPath", { href: "#" + chemin.id, startOffset: "50%", "text-anchor": "middle" });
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
        if (barre) barre.querySelector(".nom-exporter").disabled = !noms.size;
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
            const xs = points.map(p => p.x), ys = points.map(p => p.y);
            dx = limiter(dx, -Math.min(...xs), largeur - Math.max(...xs));
            dy = limiter(dy, -Math.min(...ys), hauteur - Math.max(...ys));
            points.forEach(q => { q.x += dx; q.y += dy; });
        } else {
            // Les trois poignées sont indépendantes sur toute la double page.
            const q = points[index];
            q.x = limiter(q.x + dx, 0, largeur);
            q.y = limiter(q.y + dy, 0, hauteur);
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
