// =========================================================================
//  IVALIS — LA DICTÉE À VOIX HAUTE DES ENCARTS PRIVÉS (v537)
// =========================================================================
//  Nico : « rajoute un bouton pour parler et dicter le RP du joueur dans son encart, quand on parle à un PNJ en
//  privé ». La même dictée que celle du récit (grimoire_recit.js) : ce qu'on dit s'ajoute à ce qui est déjà écrit,
//  une pause ne coupe rien (l'écoute reprend à la suite), un second toucher l'arrête ; le micro du vocal se ferme
//  pendant ce temps (« ivalis-dictee », vocal.js). Utilisée par la discussion privée (discussion_privee.js) et par le
//  moment à part (rp_prive.js).
// =========================================================================
const joindre = (a, b) => { a = String(a || ""); b = String(b || "").trim(); if (!b) return a; if (!a.trim()) return b; return a.replace(/\s+$/, "") + " " + b; };
let d = null;            // { champ, bouton, base, finies, reco, voulue }
let annonce = false;
function annoncer(actif) {
    if (annonce === actif) return;
    annonce = actif;
    try { window.dispatchEvent(new CustomEvent("ivalis-dictee", { detail: { active: actif } })); } catch (e) {}
}
export const enCours = () => !!(d && d.voulue);
// Toucher le bouton : la dictée commence dans ce champ (ou s'arrête si elle y était déjà).
export function basculer(champ, bouton) {
    if (d && d.voulue) { const meme = d.champ === champ; arreter(); if (meme) return false; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { if (champ) champ.placeholder = "La dictée à voix haute demande Safari, Chrome ou Edge."; return false; }
    if (!champ || champ.disabled) return false;
    d = { champ, bouton, base: champ.value, finies: "", reco: null, voulue: true };
    annoncer(true);
    if (bouton) bouton.classList.add("ecoute");
    demarrer(SR);
    return true;
}
// La page a redessiné son champ (le moment à part) : la dictée continue dans le nouveau.
export function suivre(champ, bouton) {
    if (!d || !d.voulue || !champ) return;
    d.champ = champ;
    d.bouton = bouton || null;
    if (d.bouton) d.bouton.classList.add("ecoute");
}
function demarrer(SR) {
    const reco = new SR();
    reco.lang = "fr-FR"; reco.interimResults = true; reco.continuous = true;
    reco.onresult = (ev) => {
        if (!d || !d.voulue || d.reco !== reco) return;
        let finies = "", enCoursTxt = "";
        for (let i = 0; i < ev.results.length; i++) {
            const t = ev.results[i][0].transcript;
            if (ev.results[i].isFinal) finies = joindre(finies, t); else enCoursTxt = joindre(enCoursTxt, t);
        }
        d.finies = finies;
        if (d.champ && d.champ.isConnected) { d.champ.value = joindre(joindre(d.base, finies), enCoursTxt); try { d.champ.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {} }
    };
    reco.onend = () => {
        if (!d || d.reco !== reco) return;
        d.base = joindre(d.base, d.finies);
        d.finies = "";
        if (d.voulue && d.champ && d.champ.isConnected && !d.champ.disabled) { try { demarrer(SR); return; } catch (e) {} }
        finir();
    };
    reco.onerror = (ev) => { if (ev && /not-allowed/.test(String(ev.error || ""))) { if (d) d.voulue = false; finir(); } };
    d.reco = reco;
    try { reco.start(); } catch (e) { d.voulue = false; finir(); }
}
// L'envoi (ou un second toucher) arrête la dictée : ses derniers résultats, s'ils arrivent, n'écrivent plus rien.
export function arreter() {
    if (!d) return;
    d.voulue = false;
    const reco = d.reco;
    d.reco = null;
    if (reco) { try { reco.stop(); } catch (e) { try { reco.abort(); } catch (e2) {} } }
    finir();
}
function finir() {
    if (!d) return;
    if (d.bouton) d.bouton.classList.remove("ecoute");
    d = null;
    annoncer(false);
}
// Le dessin du bouton : une tête qui parle, à l'encre (celui du récit).
export const SVG_DICTEE = `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="plein" d="M9 33 C8 27 6 24 6.5 18 C7 10 13 5.5 19.5 6 C25 6.4 28.5 10.5 28.6 15.5 C28.7 17.5 30.5 19.5 30.6 20.6 C30.7 21.6 29 21.8 28.7 22.4 C28.5 23 29 24.6 28.4 25.4 C27.8 26.2 26.6 25.8 26.6 26.8 C26.6 28 27.4 29.6 25.8 30.4 C24.2 31.2 21 30.3 20.2 31.3 C19.6 32 19.8 33 19.8 34"/><path d="M32.5 13.5 C34.4 15.2 34.6 18.6 32.6 20.6"/><path d="M35.2 10.6 C38.6 13.8 38.8 20.6 35.4 23.8"/></svg>`;
window.DICTEE_PLUME = { basculer, suivre, arreter, enCours, SVG_DICTEE };
