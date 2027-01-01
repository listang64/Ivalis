// Une seule frise pour tout le livre. Une mise à jour des autres pages
// ne doit ni déplacer le défilement ni dérober le focus au joueur.
(() => {
    const groupes = new Map();
    const titres = { combat: "Actions du combat", forge: "Forge de compétences", voyage: "Détour du groupe", races: "Peuples", classes: "Classes", carte: "Emplacement du groupe", recit: "Actions du récit", expedition: "Expédition", personnages: "Personnages", fiche: "Fiche du personnage" };
    const icones = {
        plume: "M3 21 15 9M6 17Q7 6 22 2L19 9 14 11H18Q15 17 6 17ZM11 21H21",
        narrateur: "M12 6Q7 2 2 5v14q5-3 10 0 5-3 10 0V5q-5-3-10 1v13M5 9l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1",
        refermer: "M20 5H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h14V5ZM3 18a3 3 0 0 1 3-3h14M7 5v10M11 8l4 4m0-4-4 4M7 18h10",
        engrenage: "M10 1h4l.5 3 1.5.6 2.5-1.7 2.6 2.6L19.4 8l.6 1.5 3 .5v4l-3 .5-.6 1.5 1.7 2.5-2.6 2.6-2.5-1.7-1.5.6-.5 3h-4l-.5-3-1.5-.6-2.5 1.7-2.6-2.6L4.6 16 4 14.5 1 14v-4l3-.5.6-1.5-1.7-2.5 2.6-2.6L8 4.6 9.5 4ZM16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0Z",
        lecture: "M12 6Q7 2 2 5v14q5-3 10 0 5-3 10 0V5q-5-3-10 1v13M5 10l2 2 3-4m5 2h4m-4 4h3",
        lieu: "M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
        conseil: "M3 9 12 3l9 6H3ZM4 19h16M2 22h20M6 11v6m4-6v6m4-6v6m4-6v6",
        gestion: "M3 19 12 4l9 15H3ZM9 19l3-7 3 7M10 2l2 2 2-2M3 15v6m18-6v6",
        compagnons: "M8 4a3.5 3.5 0 1 1-1 7 3.5 3.5 0 0 1 1-7ZM1 20q0-7 7-7t7 7ZM14 5q6-2 6 3.5 0 4-5 3M17 14q5 1 6 6h-5",
        entrainement: "M12 2 21 5v6q0 7-9 11Q3 18 3 11V5l9-3Zm0 5 3 5-3 5-3-5Z",
        expedition: "M12 2 14 10 22 12 14 14 12 22 10 14 2 12 10 10ZM5 8a8 8 0 0 1 3-3m8 0a8 8 0 0 1 3 3m0 8a8 8 0 0 1-3 3m-8 0a8 8 0 0 1-3-3",
        etendard: "M2 21 9 11l4 5 3-3 6 8ZM9 11V2l8 3-8 3",
        quetes: "M7 3h12a2 2 0 0 1 2 2v3h-4M7 3a2 2 0 0 0-2 2v13a3 3 0 0 0 3 3h9a2 2 0 0 0 2-2V5M5 18H2a3 3 0 0 0 3 3h3M9 8h6m-6 4h6m-6 4h4",
        sac: "M8 7V5a4 4 0 0 1 8 0v2M5 9q0-2 2-2h10q2 0 2 2l1 11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2ZM5 12q7 5 14 0M10 13v4h4v-4",
        bourse: "M10 7 7.5 2.5 10 3.5 12 2 14 3.5 16.5 2.5 14 7M8.5 7H15.5M10 7C5 10 3 13.5 3 17a4 4 0 0 0 4 4H17a4 4 0 0 0 4-4C21 13.5 19 10 14 7M15 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
        de: "M12 2 21 7v10l-9 5-9-5V7ZM3 7l9-1 9 1-4 9-5 6-5-6ZM7 16h10L12 6Z",
        sablier: "M5 2h14M5 22h14M7 2v3c0 3 2 5 5 7-3 2-5 4-5 7v3m10-20v3c0 3-2 5-5 7 3 2 5 4 5 7v3",
        lancer: "M5 20 20 5m-4-1h5v5M5 7l12 12M4 4h5M4 4v5m10 11 6-6M4 14l6 6",
        valider: "M4 12l5 5L20 6",
        annuler: "M5 5l14 14m0-14L5 19",
        combat: "M5 22V2m1 2c5-5 7 4 15 0l-3 5 3 4c-8 4-10-5-15 0"
    };
    const dessin = icone => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icones[icone]}"/></svg>`;
    let nav, piste, gauche, droite, signature, choix = [];
    function ajuster() {
        const fin = piste.scrollWidth - piste.clientWidth;
        gauche.disabled = piste.scrollLeft < 2;
        droite.disabled = fin - piste.scrollLeft < 2;
        nav.classList.toggle("defilable", fin > 1);
    }
    function centrer() {
        const b = piste.querySelector('[aria-current="page"]');
        if (b) piste.scrollLeft = b.offsetLeft + (b.offsetWidth - piste.clientWidth) / 2;
        ajuster();
    }
    function installer(el) {
        nav = el;
        piste = nav.querySelector(".piste-frise");
        [gauche, droite] = nav.querySelectorAll(".fleche-frise");
        const defiler = sens => piste.scrollBy({ left: sens * piste.clientWidth * .78,
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        gauche.onclick = () => defiler(-1);
        droite.onclick = () => defiler(1);
        piste.onscroll = ajuster;
        piste.onclick = e => {
            const b = e.target.closest("[data-sous-onglet]");
            if (b && !b.disabled) choix[Number(b.dataset.sousOnglet)]?.agir(b);
        };
        new ResizeObserver(centrer).observe(piste);
        document.fonts?.ready.then(centrer);
        rendre();
    }
    let remontee;
    function rendre() {
        if (!nav) return;
        const source = ["combat", "voyage", "races", "classes", "forge", "carte", "recit", "expedition", "personnages", "fiche"].find(k => groupes.has(k));
        if (!source || nav.dataset.section !== source) {
            nav.classList.remove("sorti");
            nav.setAttribute("aria-hidden", "true");
            nav.inert = true;
            if (!source) return;

            // Conserver les anciens boutons pendant la remontée. À la fin,
            // relire la dernière demande, même si on a changé de page entre-temps.
            const glisse = nav.getAnimations().find(a => a.transitionProperty === "transform");
            if (glisse) {
                if (glisse !== remontee) {
                    remontee = glisse;
                    const reprendre = () => {
                        if (remontee !== glisse) return;
                        remontee = null;
                        rendre();
                    };
                    glisse.finished.then(reprendre, reprendre);
                }
                return;
            }
        }
        const { elements, actif } = groupes.get(source);
        choix = elements;
        const cle = JSON.stringify([source, elements]);
        // Un élément peut apporter son propre bouton (noeud) : il garde ses gestes et son état.
        const changement = cle !== signature || elements.some((c, i) => c.noeud && piste.children[i] !== c.noeud);
        if (!changement && nav.dataset.actif === (actif || "") && !nav.inert) return;
        if (changement) {
            signature = cle;
            nav.dataset.section = source;
            nav.setAttribute("aria-label", titres[source]);
            piste.replaceChildren(...choix.map(({ id, nom, icone, aide, inactif, noeud }, i) => {
                if (noeud) return noeud;
                const b = document.createElement("button");
                b.type = "button";
                b.dataset.sousOnglet = i;
                b.dataset.cle = id;
                if (aide) { b.title = aide; if (nom.length <= 1) b.setAttribute("aria-label", aide); }
                b.disabled = !!inactif;
                if (icones[icone]) b.innerHTML = dessin(icone);
                b.append(document.createTextNode(nom));
                return b;
            }));
            piste.scrollLeft = 0;
        }
        nav.dataset.actif = actif || "";
        [...piste.children].forEach((b, i) => {
            if (choix[i].id === actif) b.setAttribute("aria-current", "page");
            else b.removeAttribute("aria-current");
        });
        centrer();
        nav.inert = false;
        nav.setAttribute("aria-hidden", "false");
        nav.classList.add("sorti");
    }
    function afficher(source, elements = [], actif) {
        if (elements.length) groupes.set(source, { elements, actif });
        else if (!groupes.delete(source)) return;
        rendre();
    }
    window.SOUS_MENU = { installer, afficher, actualiser: rendre, dessin };
})();
