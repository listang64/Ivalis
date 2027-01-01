// LE BOUTON DEV DU BANDEAU (v701). Nico : « pour tous les onglets du jeu (sauf Paramètres), un sous-bandeau à part des
// autres, avec en rouge le mot DEV dedans ; quand on clique dedans, tous les boutons dev qui traînent partout sur la page
// où l'on est ». Trois sortes d'outils :
//  - [data-dev="Texte"] : un bouton d'une page du livre. Caché à sa place, il est repris dans le panneau de sa page.
//  - [data-dev-place] : un petit outil posé sur un élément précis. Il se montre à sa place quand l'interrupteur
//    « Afficher les outils sur la page » est allumé.
//  - poser() et section() : un outil qui n'est sur aucune page, ou un bloc entier (la carte du monde, la fiche du héros).
(() => {
    const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
    const TITRES = { carte: "Carte du monde", regions: "Carte de la région", lieux: "Lieux", expedition: "Expédition", quetes: "Quêtes",
        personnages: "Personnages", entrainement: "Entraînement", fiche: "Fiche du personnage", liens: "Relations", prive: "Discussion", recit: "Récit" };
    const postes = new Map(), blocs = new Map();
    let barre, bouton, panneau, zoneBlocs, zoneBoutons, page = "", signature = "", minuterie;

    const HTML = `<div class="barre-dev" id="barre-dev"><div class="frise-livre">
            <button type="button" id="btn-dev" aria-expanded="false" aria-controls="panneau-dev" title="Les outils DEV de cette page">DEV</button>
          </div></div>
          <section class="panneau-dev" id="panneau-dev" aria-label="Outils DEV" hidden>
            <div class="popup-regions-tete"><span id="titre-dev"></span>
              <button type="button" class="popup-regions-fermer" title="Fermer" aria-label="Fermer">✕</button></div>
            <div id="blocs-dev"></div>
            <div id="boutons-dev"></div>
            <label class="popup-regions-case interrupteur-dev"><input type="checkbox" id="case-outils-dev"> Afficher les outils sur la page</label>
          </section>`;
    const ecran = () => window.GRIMOIRE?.ecran();
    const ouvert = () => !!panneau && !panneau.hidden;

    function installer() {
        barre = document.getElementById("barre-dev");
        bouton = document.getElementById("btn-dev");
        panneau = document.getElementById("panneau-dev");
        zoneBlocs = document.getElementById("blocs-dev");
        zoneBoutons = document.getElementById("boutons-dev");
        for (const { noeud } of blocs.values()) zoneBlocs.append(noeud);
        bouton.onclick = () => { window.jouerSonClic?.(); ouvert() ? fermer() : ouvrir(); };
        panneau.querySelector(".popup-regions-fermer").onclick = fermer;
        panneau.querySelector("#case-outils-dev").onchange = e => document.body.classList.toggle("outils-dev-visibles", e.target.checked);
        document.getElementById("ecran-grimoire").addEventListener("grimoire-page", actualiser);
        window.addEventListener("ivalis-mode-dev", actualiser);
        // La frise du milieu laisse sa place à la barre.
        new ResizeObserver(() => barre.parentNode.style.setProperty("--place-dev", barre.offsetWidth + "px")).observe(barre);
        actualiser();
    }
    const sources = () => { const voile = ecran().querySelector(".fi-voile"); return voile ? [voile] : window.GRIMOIRE.pagesOuvertes(); };
    // Ce que le panneau propose sur la page ouverte.
    function choix() {
        const voile = ecran().querySelector(".fi-voile");
        return [
            ...[...postes.values()].filter(o => !o.pages || o.pages.includes(voile ? "liens" : page))
                .map(o => ({ texte: o.texte, inactif: !!o.inactif?.(), agir: o.agir })),
            ...sources().flatMap(s => [...s.querySelectorAll("[data-dev]")]).map(b => ({ texte: b.dataset.dev, inactif: b.disabled, agir: () => b.click() }))
        ];
    }
    function actualiser() {
        if (!barre) return;
        if (!window.GRIMOIRE?.defileEnCours()) page = window.GRIMOIRE?.section() || "";
        const dev = estDev();
        bouton.hidden = !dev || page === "hors";
        if (!dev) document.body.classList.remove("outils-dev-visibles");
        if (bouton.hidden) fermer();
        if (!ouvert()) return;
        const voile = !!ecran().querySelector(".fi-voile");
        document.getElementById("titre-dev").textContent = "DEV · " + (voile ? TITRES.liens : TITRES[page] || "Le livre");
        // L'interrupteur, seulement s'il y a des outils à montrer (les boîtes du voyage sont par-dessus le livre).
        panneau.querySelector(".interrupteur-dev").hidden = !document.querySelector(".boite-voyage-dev") && !sources().some(s => s.querySelector("[data-dev-place]"));
        let vide = true;
        for (const { noeud, quand } of blocs.values()) {
            noeud.hidden = voile || !quand(page);
            vide = vide && noeud.hidden;
        }
        const liste = choix(), s = JSON.stringify([vide, liste]);
        if (s === signature) return;
        signature = s;
        zoneBoutons.replaceChildren(...liste.map(({ texte, inactif }, i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "popup-regions-bouton";
            b.textContent = texte;
            b.disabled = inactif;
            b.onclick = () => { const o = choix()[i]; if (o?.texte === texte && !o.inactif) o.agir(); actualiser(); };
            return b;
        }));
        if (vide && !liste.length) zoneBoutons.innerHTML = `<p class="popup-regions-info">Aucun outil sur cette page.</p>`;
    }
    function ouvrir() {
        panneau.hidden = false;
        bouton.setAttribute("aria-expanded", "true");
        document.getElementById("case-outils-dev").checked = document.body.classList.contains("outils-dev-visibles");
        clearInterval(minuterie);
        minuterie = setInterval(actualiser, 600);     // les pages se redessinent toutes seules : le panneau suit
        actualiser();
    }
    function fermer() {
        if (!ouvert()) return;
        panneau.hidden = true;
        bouton.setAttribute("aria-expanded", "false");
        clearInterval(minuterie);
    }
    // Un outil sans page : { texte, agir, inactif, pages } (sans `pages`, partout). Sans outil, il s'en va.
    function poser(cle, outil) {
        if (outil) postes.set(cle, outil); else postes.delete(cle);
    }
    // Un bloc entier, montré quand quand(page) le dit.
    function section(cle, noeud, quand) {
        blocs.set(cle, { noeud, quand });
        zoneBlocs?.append(noeud);
    }
    poser("passer-combat", { texte: "Passer le combat (compté gagné)", pages: ["recit", "entrainement"], inactif: () => !window.combatRPActif?.(), agir: () => window.passerCombatRP?.() });

    window.MENU_DEV = { HTML, installer, actualiser, ouvrir, fermer, ouvert, poser, section };
})();
