// =========================================================================
//  IVALIS — LE POST-IT DU SON (v515)
// =========================================================================
//  Nico : « enlève le bloc du son de la première page ; un petit post-it
//  dessiné à la main, avec un haut-parleur, qui sort du haut, à côté du post-it
//  du vocal ; quand on clique dessus, le post-it des réglages du son descend ».
//  Les réglages sont ceux d'index.html (#reglages-son, app.js), déplacés ici.
//  Un toucher ailleurs le fait remonter.
// =========================================================================
const HAUT_PARLEUR = `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="plein" d="M7 15 L13 15 L21 8 L21 32 L13 25 L7 25 Z"/>
  <path d="M26 14 C29 17 29 23 26 26 M30 10 C35 15 35 25 30 30"/></svg>`;

let el = null;
function construire() {
    const ecran = document.getElementById("ecran-grimoire");
    // Le livre se construit d'abord (grimoire.js réécrit son écran : ce qui y serait déjà posé disparaîtrait).
    if (!ecran || !document.getElementById("grimoire-scene")) return null;
    if (el && ecran.contains(el)) return el;
    el = document.createElement("div");
    el.className = "son-postit";
    el.id = "son-postit";
    el.innerHTML = `<button type="button" class="languette-son" data-son="basculer" aria-label="Les réglages du son" title="Le son">${HAUT_PARLEUR}</button>
        <div class="feuille-son" aria-hidden="true"></div>`;
    ecran.appendChild(el);
    const reglages = document.getElementById("reglages-son");
    if (reglages) el.querySelector(".feuille-son").appendChild(reglages);
    el.querySelector(".languette-son").addEventListener("click", (ev) => { ev.stopPropagation(); basculer(); });
    return el;
}
export const ouvert = () => !!(el && el.classList.contains("ouvert"));
export function basculer(oui) {
    const e = construire();
    if (!e) return;
    const ouvrir = oui === undefined ? !ouvert() : !!oui;
    if (ouvrir && typeof window.jouerSonClic === "function") window.jouerSonClic();
    e.classList.toggle("ouvert", ouvrir);
    e.querySelector(".feuille-son").setAttribute("aria-hidden", ouvrir ? "false" : "true");
}
document.addEventListener("pointerdown", (ev) => {
    if (!ouvert() || !ev.target || !ev.target.closest) return;
    if (ev.target.closest("#son-postit")) return;
    basculer(false);
}, true);
// Le livre est construit au démarrage (grimoire.js) : le post-it le rejoint dès qu'il existe.
(function attendre() { if (!construire()) setTimeout(attendre, 300); })();

window.SON_POSTIT = { basculer, ouvert };
