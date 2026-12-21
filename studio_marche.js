// Le studio utilise la vraie frise avec une horloge et des choix locaux.
// Aucun vote, aucune écriture de partie et aucun appel au narrateur.
import { creerFrise, contenuFrise, boutonsEtape, regionsVoyage, regionEtape } from "./voyage_scene.js?v=4";
import { DUREE_CYCLE } from "./voyage_dessin.js?v=3";
import { REGIONS_MONDE } from "./zones_monde.js?v=1";

window.ouvrirStudioMarche = function () {
    if (document.getElementById("studio-marche")) return;
    const el = document.createElement("dialog");
    el.id = "studio-marche";
    el.className = "visible";
    el.setAttribute("aria-labelledby", "titre-marche");
    el.innerHTML = `
        <h2 id="titre-marche">Animation marche</h2>
        <button type="button" class="sm-fermer" aria-label="Fermer">×</button>
        <div class="sm-regions">
            <button type="button" data-pas="-1" aria-label="Région précédente">‹</button>
            <select aria-label="Région" autofocus></select>
            <button type="button" data-pas="1" aria-label="Région suivante">›</button>
        </div>
        <div class="vrp-frise">${contenuFrise}</div>
        <div class="vrp-attente" hidden></div>
        <div class="sm-essais" role="group" aria-label="Simulations">
            <button type="button" data-essai="poi"><b aria-hidden="true">!</b>Point d’intérêt</button>
            <button type="button" data-essai="rencontre"><b aria-hidden="true">?</b>Rencontre</button>
            <button type="button" data-essai="sable">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
                    <path d="M2 9h12a3 3 0 1 0-3-3M5 13h14a2 2 0 1 0-2-2M3 17h9a2 2 0 1 1-2 2"/>
                    <path d="M4 5h.2M7 3h.2M18 18h.2M21 16h.2M20 21h.2" stroke-width="2.2"/>
                </svg>Dispersion de sable
            </button>
        </div>`;
    const choix = el.querySelector("select");
    for (const id of regionsVoyage) {
        choix.add(new Option(window.CARTES_REGIONALES?.[id]?.nom || REGIONS_MONDE[id].Nom, id));
    }
    choix.value = regionEtape({ Depart: window.PARTIE_DATA?.Position_Groupe });
    const scene = el.querySelector(".vrp-frise");
    let minuterie, part = 0;
    const frise = creerFrise(el, {
        simulation(info, dt) {
            part = (part + dt / DUREE_CYCLE) % 1;
            info.part = part;
            info.jour = Math.floor(info.total * part) + 1;
        },
        apresSable() {
            jouer("marche");
            scene.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 650, easing: "ease-out" });
        },
    });
    function jouer(mode) {
        clearTimeout(minuterie);
        const region = Number(choix.value);
        const nom = choix.selectedOptions[0].text;
        const cite = { 2: "Volcanisse", 10: "Arcaï" }[region];
        const arrivee = cite || nom;
        const voyage = { Depart: { Region: region }, Etat: mode, Votants: [{ id: "essai" }], Poi: {}, RP: { Mode: "aller" } };
        const poi = mode === "poi", rencontre = mode === "rencontre";
        frise.suivre(voyage, {
            region, studio: true, depart: "Camp", arrivee, lieu: !!cite,
            titre: poi ? "Faire un détour ?" : rencontre ? "Une rencontre inattendue" :
                "En route vers " + arrivee.replace(/^L(?=es? |a |[’'])/, "l"),
            sousTitre: rencontre ? "Le groupe suspend sa marche." : cite ? nom : "L’expédition poursuit sa route.",
            part, jour: Math.floor(part * 5) + 1, total: 5, signe: poi ? "!" : rencontre ? "?" : "",
            boutons: boutonsEtape(voyage, "essai"), marche: mode === "marche",
            sable: mode === "sable", lieuPret: true, attente: "Dispersion de sable",
        });
        for (const b of el.querySelectorAll("[data-essai]")) b.disabled = b.dataset.essai === mode;
        if (rencontre) minuterie = setTimeout(() => jouer("marche"), 2050);
    }
    choix.onchange = () => jouer("marche");
    el.onclick = (e) => {
        const bouton = e.target.closest("button");
        if (!bouton || bouton.disabled) return;
        const { pas, essai, vrp } = bouton.dataset;
        if (pas) {
            choix.selectedIndex = (choix.selectedIndex + Number(pas) + choix.length) % choix.length;
            jouer("marche");
        } else if (essai) jouer(essai);
        else if (vrp) jouer(vrp === "explorer" ? "sable" : "marche");
        else if (bouton.matches(".sm-fermer")) el.close();
    };
    el.onclose = () => {
        clearTimeout(minuterie);
        frise.fermer();
        el.remove();
    };
    document.body.append(el);
    el.showModal();
    jouer("marche");
};
