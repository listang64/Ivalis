// Écoute des prises du grimoire. Les choix ne vivent que dans cette fenêtre.
window.ouvrirSonsLivre = async function () {
    if (document.getElementById("sons-livre")) return;
    const banque = window.SONS_LIVRE;
    const page = ["page-prise", "page-pli", "page-tourne"];
    const numero = i => String(i + 1).padStart(2, "0");
    const dialog = document.createElement("dialog");
    dialog.id = "sons-livre";
    dialog.setAttribute("aria-labelledby", "titre-sons-livre");
    const section = id => {
        const { titre, noms } = banque.prises[id];
        const composer = page.includes(id);
        return `<section class="${composer ? 'sl-page' : 'sl-autre'}" aria-label="${titre}">
            <h3>${titre}</h3>
            <div class="sl-pistes">${noms.map((nom, i) => `
                <button type="button" disabled data-son="${id}" data-prise="${i}" aria-label="Écouter · ${titre} ${numero(i)} · ${nom}"
                    ${composer ? 'aria-pressed="' + (i === 0) + '"' : ''}>
                    <span class="sl-lecture" aria-hidden="true"></span>
                    <span class="sl-num">${numero(i)}</span>
                    <span>${nom}</span>
                    <svg class="sl-onde" viewBox="0 0 72 24" aria-hidden="true"></svg>
                </button>`).join("")}</div>
            </section>`;
    };
    dialog.innerHTML = `
        <button type="button" data-fermer-sons aria-label="Fermer" autofocus>×</button>
        <h2 id="titre-sons-livre">Sons du livre</h2>
        <p>Choisis un son pour le coin, le pli et la retombée, puis écoute la page entière.</p>
        <div class="sl-composition">${page.map(section).join("")}</div>
        <div class="sl-essai">
            <button type="button" data-page-entiere disabled><span class="sl-lecture" aria-hidden="true"></span>Écouter la page</button>
            <span role="status">Chargement des sons…</span>
        </div>
        <div class="sl-supplements">${section("pages-defilent")}${section("livre-ouverture")}</div>`;
    const etat = dialog.querySelector('[role="status"]');
    const pageEntiere = dialog.querySelector("[data-page-entiere]");
    const selection = () => [...dialog.querySelectorAll('[aria-pressed="true"]')];
    const resume = () => selection().map(({dataset}, i) =>
        ["Coin", "Pli", "Retombée"][i] + " " + numero(Number(dataset.prise))).join("  ·  ");
    let couper;
    function terminer() {
        dialog.querySelector(".sl-en-cours")?.classList.remove("sl-en-cours");
        couper = null;
    }
    function arreter() {
        couper?.();
        terminer();
    }
    dialog.addEventListener("close", () => { arreter(); dialog.remove(); });
    dialog.addEventListener("click", e => {
        const bouton = e.target.closest("button");
        if (!bouton || bouton.disabled) return;
        if (bouton.hasAttribute("data-fermer-sons")) { dialog.close(); return; }
        arreter();
        if (bouton.hasAttribute("aria-pressed")) {
            bouton.parentNode.querySelector('[aria-pressed="true"]').setAttribute("aria-pressed", "false");
            bouton.setAttribute("aria-pressed", "true");
        }
        // Tour automatique du grimoire, pli à 26 % d'un geste de 500 ms.
        const boutons = bouton === pageEntiere ? selection() : [bouton];
        const choix = boutons.map(({dataset}, i) => ({
            id: dataset.son, index: Number(dataset.prise), decalage: [0, .13, .50][i]
        }));
        couper = banque.ecouter(choix, terminer);
        if (couper) {
            bouton.classList.add("sl-en-cours");
            etat.textContent = resume();
        } else etat.textContent = "Monte les volumes Général et Interface pour écouter.";
    });
    document.body.appendChild(dialog);
    dialog.showModal();
    const buffer = await banque.charger();
    if (!dialog.open) return;
    if (!buffer) { etat.textContent = "Sons indisponibles. Recharge le jeu pour réessayer."; return; }
    // Une miniature du vrai signal de chaque extrait, normalisée pour la lecture.
    const pcm = buffer.getChannelData(0);
    for (const bouton of dialog.querySelectorAll("[data-prise]")) {
        const { debut, duree } = banque.plage(bouton.dataset.son, Number(bouton.dataset.prise));
        const pics = Array.from({length: 24}, (_, i) => {
            const fin = Math.floor((debut + duree * (i + 1) / 24) * buffer.sampleRate);
            let pic = 0;
            for (let j = Math.floor((debut + duree * i / 24) * buffer.sampleRate); j < fin; j++) {
                pic = Math.max(pic, Math.abs(pcm[j]));
            }
            return pic;
        });
        const max = Math.max(.001, ...pics);
        const d = pics.map((pic, i) => {
            const h = Math.round(10 * Math.sqrt(pic / max));
            return "M" + (2 + 3*i) + " " + (12-h) + "v" + (2*h + 1);
        }).join("");
        bouton.querySelector("svg").innerHTML = '<path d="' + d + '"/>';
        bouton.disabled = false;
    }
    pageEntiere.disabled = false;
    etat.textContent = resume();
};
