// =========================================================================
//  IVALIS — MES PERSONNAGES (v511) : le marque-page violet et ses bulles
// =========================================================================
//  Nico : « côté droit, tout au bout droit du livre, un nouveau marque-page en
//  tissu violet, penché sur le côté droit, avec une icône de silhouette. Quand
//  on clique, ça fait sortir du côté droit de l'écran, de façon fluide et en
//  alternance, des bulles avec les avatars des personnages qui nous
//  appartiennent. Et en dessous une bulle avec un + doré pour créer un
//  personnage gratuitement. »
//
//  Le marque-page vit dans le livre (grimoire.js, #grimoire-marque-heros,
//  action « marque-heros ») ; les bulles, posées sur l'écran (pas dans le
//  livre), sortent l'une après l'autre, en quinconce. Une bulle : la fiche de
//  ce personnage dans le livre (grimoire_fiches.js). Le + doré : la création
//  (grimoire_creation.js). Un toucher ailleurs, ou le marque-page de nouveau :
//  elles rentrent.
// =========================================================================

const moi = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Les personnages du joueur : ceux qui lui appartiennent (vivants, pas les personnages du camp libres pour tous).
function mesPersonnages() {
    const persos = (window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || []).filter(p => p && !p.estIllusion);
    const regles = window.CAMP && window.CAMP.regles;
    if (regles && typeof regles.personnagesDuJoueur === "function") return regles.personnagesDuJoueur(moi(), persos);
    return persos.filter(h => h.idPersonnage && h.idJoueur === moi() && !h.estMonstre && h.statut !== "Mort" && !h.librePourTous);
}
const nomDe = (h) => [h.prenom, h.nom].filter(Boolean).join(" ").trim() || "Un héros";
// Le visage : le pion (déjà un visage rond), sinon le portrait cadré sur la tête.
const visageDe = (h) => h.urlToken ? { url: h.urlToken, pion: true } : { url: h.urlCloudinary || h.urlPortraitReference || "", pion: false };

let hote = null;
function assurerHote() {
    if (hote && document.body.contains(hote)) return hote;
    hote = document.createElement("div");
    hote.id = "bulles-mes-personnages";
    hote.className = "bulles-mes-personnages";
    hote.setAttribute("aria-hidden", "true");
    hote.addEventListener("click", (e) => {
        const b = e.target.closest("[data-mp]");
        if (!b) return;
        e.stopPropagation();
        if (typeof window.jouerSonClic === "function") window.jouerSonClic();
        if (b.dataset.mp === "creer") { fermer(); creer(); return; }
        const id = b.dataset.id;
        fermer();
        if (window.GRIMOIRE_FICHES && typeof window.GRIMOIRE_FICHES.ouvrir === "function") window.GRIMOIRE_FICHES.ouvrir(id);
    });
    document.body.appendChild(hote);
    return hote;
}
function creer() {
    if (window.GRIMOIRE_CREATION && typeof window.GRIMOIRE_CREATION.commencer === "function" && window.GRIMOIRE_CREATION.commencer()) return;
    if (typeof window.ouvrirCreationHero === "function") window.ouvrirCreationHero();
}

export function html(liste) {
    const bulles = liste.map((h, i) => {
        const v = visageDe(h);
        return `<button type="button" class="bulle-mes-personnages${i % 2 ? " decalee" : ""}" data-mp="heros" data-id="${echapper(h.idPersonnage)}" style="--rang:${i}" title="${echapper(nomDe(h))}">
            <span class="visage-mes-personnages${v.pion ? " pion" : ""}">${v.url ? `<img src="${echapper(v.url)}" alt="" draggable="false">` : `<b>${echapper(nomDe(h).charAt(0))}</b>`}</span>
            <span class="nom-mes-personnages">${echapper(nomDe(h))}</span></button>`;
    }).join("");
    const n = liste.length;
    return `${bulles}<button type="button" class="bulle-mes-personnages bulle-creer-personnage${n % 2 ? " decalee" : ""}" data-mp="creer" style="--rang:${n}" title="Créer un personnage (gratuit)">
        <span class="visage-mes-personnages plus-dore" aria-hidden="true">+</span><span class="nom-mes-personnages">Nouveau personnage</span></button>`;
}

export const ouvertes = () => !!(hote && hote.classList.contains("sorties"));
export function ouvrir() {
    const h = assurerHote();
    h.classList.remove("sorties");
    h.innerHTML = html(mesPersonnages());
    h.setAttribute("aria-hidden", "false");
    void h.offsetWidth;   // le navigateur pose les bulles hors champ avant de les faire glisser
    h.classList.add("sorties");
    const m = document.getElementById("grimoire-marque-heros");
    if (m) m.classList.add("choix");
}
export function fermer() {
    if (!hote) return;
    hote.classList.remove("sorties");
    hote.setAttribute("aria-hidden", "true");
    const m = document.getElementById("grimoire-marque-heros");
    if (m) m.classList.remove("choix");
}
export function basculer() { if (ouvertes()) fermer(); else ouvrir(); }

// Un toucher ailleurs les fait rentrer.
document.addEventListener("pointerdown", (e) => {
    if (!ouvertes()) return;
    if (e.target.closest && (e.target.closest("#bulles-mes-personnages") || e.target.closest("#grimoire-marque-heros"))) return;
    fermer();
}, true);

window.MES_PERSONNAGES = { ouvrir, fermer, basculer, ouvertes, html, mesPersonnages };
