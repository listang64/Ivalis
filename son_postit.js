// =========================================================================
//  IVALIS — LE BANDEAU DU SON (v535 ; avant : le post-it du son, v515)
// =========================================================================
//  Nico : « on va faire une refonte du menu son. Remplace le tout petit post-it
//  avec l'icône du son par un bouton rond en haut à gauche, dans le coin de
//  l'écran, dans le même style que celui du camp. Quand on clique dessus, il
//  disparaît vers le haut, et j'aimerais exactement ce bandeau de son général
//  que je te montre en image. Cliquer sur les haut-parleurs à côté des noms des
//  joueurs fera aussi apparaître une réglette pour régler leurs volumes. »
//
//  Le bandeau descend du haut de l'écran : à gauche, le vocal de la table
//  (vocal.js s'y pose : casque, micro, les joueurs et leur haut-parleur, un
//  filet d'or au laurier) ; à droite, le cadre doré des trois volumes (général,
//  interface, musique : les réglages d'index.html, #reglages-son, app.js). Un
//  toucher ailleurs le fait remonter, et le bouton rond redescend.
// =========================================================================
const HAUT_PARLEUR = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 15.5 L13 15.5 L21 8.5 L21 31.5 L13 24.5 L7 24.5 Z"/>
  <path d="M25.5 15 C27.8 17.6 27.8 22.4 25.5 25 M29 11.5 C33.4 16.2 33.4 23.8 29 28.5"/></svg>`;
// Les icônes du cadre des volumes : un haut-parleur, un écran, une note.
const ICONES = {
    general: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.3h3.6l4.7-4v13.4l-4.7-4H3.5z"/><path d="M15 9.2c1.5 1.6 1.5 4.1 0 5.6M17.6 6.8c2.8 2.9 2.8 7.5 0 10.4"/></svg>`,
    interface: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="1.2"/><path d="M9 20h6M12 16.5V20"/><path d="M8.5 13.5l2.6-3 2 2 2.4-3.2"/></svg>`,
    musique: `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="plein" d="M9 17.2a2.6 2.1 0 1 1-2.6-2.1A2.6 2.1 0 0 1 9 17.2zM19 15.2a2.6 2.1 0 1 1-2.6-2.1A2.6 2.1 0 0 1 19 15.2z"/><path d="M9 17.2V6.4l10-2v10.8M9 9.4l10-2"/></svg>`
};
const LIBELLES = { general: "Volume général", interface: "Interface", musique: "Musique" };

let el = null, bouton = null;
function construire() {
    const ecran = document.getElementById("ecran-grimoire");
    // Le livre se construit d'abord (grimoire.js réécrit son écran : ce qui y serait déjà posé disparaîtrait).
    if (!ecran || !document.getElementById("grimoire-scene")) return null;
    if (el && ecran.contains(el) && bouton && ecran.contains(bouton)) return el;
    bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "bouton-son-rond";
    bouton.id = "bouton-son-rond";
    bouton.setAttribute("aria-label", "Le son");
    bouton.title = "Le son";
    bouton.innerHTML = HAUT_PARLEUR;
    el = document.createElement("div");
    el.className = "bandeau-son";
    el.id = "bandeau-son";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<div class="bandeau-son-vocal" id="bandeau-vocal"></div>
        <div class="bandeau-son-reglages" id="bandeau-reglages"></div>`;
    ecran.appendChild(el);
    ecran.appendChild(bouton);
    bouton.addEventListener("click", (ev) => { ev.stopPropagation(); basculer(true); });
    habillerReglages();
    // Le vocal, s'il était déjà là (une partie ouverte avant ce module), rejoint le bandeau.
    if (window.GRIMOIRE_VOCAL && typeof window.GRIMOIRE_VOCAL.poser === "function") window.GRIMOIRE_VOCAL.poser();
    return el;
}
// Les trois volumes d'index.html (#reglages-son) : déplacés dans le cadre doré, dans l'ordre de l'image (général,
// interface, musique), chacun avec son icône ; la barre se remplit d'or jusqu'au curseur (--pct).
function habillerReglages() {
    const cadre = el.querySelector("#bandeau-reglages"), reglages = document.getElementById("reglages-son");
    if (!cadre || !reglages) return;
    cadre.appendChild(reglages);
    const titre = reglages.querySelector(".titre-reglages-son");
    if (titre) titre.remove();
    ["general", "interface", "musique"].forEach(c => {
        const input = document.getElementById("vol-" + c), ligne = input && input.closest(".ligne-volume");
        if (!ligne) return;
        ligne.dataset.canal = c;
        const label = ligne.querySelector("label");
        if (label) { label.textContent = LIBELLES[c]; label.setAttribute("for", "vol-" + c); }
        if (!ligne.querySelector(".icone-volume")) ligne.insertAdjacentHTML("afterbegin", `<span class="icone-volume" aria-hidden="true">${ICONES[c]}</span>`);
        input.removeAttribute("style");
        input.addEventListener("input", () => remplir(input));
        reglages.appendChild(ligne);   // dans l'ordre voulu
    });
    remplirTout();
}
const remplir = (input) => { if (input) input.style.setProperty("--pct", Math.round((Number(input.value) || 0) * 100) + "%"); };
export function remplirTout() { ["general", "interface", "musique"].forEach(c => remplir(document.getElementById("vol-" + c))); }
// La zone du vocal (vocal.js y pose ses joueurs).
export function zoneVocal() { const e = construire(); return e ? e.querySelector("#bandeau-vocal") : null; }

export const ouvert = () => !!(el && el.classList.contains("ouvert"));
export function basculer(oui) {
    const e = construire();
    if (!e) return;
    const ouvrir = oui === undefined ? !ouvert() : !!oui;
    if (ouvrir === ouvert()) return;
    if (ouvrir && typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (ouvrir) remplirTout();
    e.classList.toggle("ouvert", ouvrir);
    e.setAttribute("aria-hidden", ouvrir ? "false" : "true");
    bouton.classList.toggle("parti", ouvrir);
    bouton.setAttribute("aria-expanded", String(ouvrir));
}
// Un toucher hors du bandeau le fait remonter (et le bouton rond redescend).
document.addEventListener("pointerdown", (ev) => {
    if (!ouvert() || !ev.target || !ev.target.closest) return;
    if (ev.target.closest("#bandeau-son, #bouton-son-rond")) return;
    basculer(false);
}, true);
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && ouvert()) basculer(false); });
// Le livre est construit au démarrage (grimoire.js) : le bandeau le rejoint dès qu'il existe.
(function attendre() { if (!construire()) setTimeout(attendre, 300); })();
window.SON_POSTIT = { basculer, ouvert, zoneVocal, remplirTout };
window.BANDEAU_SON = window.SON_POSTIT;
