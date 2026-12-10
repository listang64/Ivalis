// =========================================================================
//  IVALIS — LES TERRAINS PRATICABLES DES CARTES RÉGIONALES (v275)
// =========================================================================
//  Nico : « dans le bouton DEV, une nouvelle ancre pour les boîtes
//  régionales, même principe que les boîtes du monde. Elles délimitent le
//  terrain praticable de chaque carte régionale : on s'en sert pour les
//  voyages entre les régions. »
//
//  LA FORME : comme les boîtes de la carte du monde (regions_carte.js) — un
//  polygone qui naît rectangle, une poignée par point, un clic sur un bord en
//  ajoute un, un double-clic sur un point le retire. Ses points sont en
//  FRACTIONS de l'image (0 → 1) : la forme ne dépend ni de l'écran, ni de la
//  taille de l'image servie.
//
//  À QUOI ILS SERVENT (voyage_groupe.js) :
//    · une destination de marche doit être sur un terrain praticable (un
//      village connu est toujours une destination valable) ;
//    · le chemin tracé reste dessus autant qu'il peut ;
//    · en arrivant d'une autre région, le groupe apparaît au BORD du terrain,
//      du côté d'où il vient (pointArriveeRegion).
//
//  LA BASE : la fiche de la carte, Cartes_Regionales/{n} — { Terrains:
//  { "<k>": { Numero, Points: [{ x, y }, …] } }, Prochain_Terrain, Aspect }.
//  Aspect (largeur / hauteur de l'image) sert aux calculs faits carte fermée.
//
//  (v564) Nico : « vire tout ce qui était en rapport avec les map régionales » :
//  plus d'édition DEV des terrains (la carte régionale ne s'ouvre plus). Les
//  terrains déjà tracés restent lus, pour la géométrie du voyage.
// =========================================================================
const ASPECT_PAR_DEFAUT = 1.6;     // une carte jamais ouverte en DEV
const MARGE_BORD = 0.035;          // l'apparition, un peu en dedans du bord (en hauteurs de carte)

const borne = (v, min, max) => Math.max(min, Math.min(max, v));
const cadrage = () => (typeof window.cadrageCarteRegion === "function" ? window.cadrageCarteRegion() : null);
const copie = (pts) => pts.map(p => ({ x: p.x, y: p.y }));

const locaux = {};         // n → [{ numero, points }] : les terrains lus de chaque fiche

// --- LES DONNÉES -----------------------------------------------------------
function depuisLaBase(n) {
    const carte = (window.CARTES_REGIONALES || {})[n];
    return carte && Array.isArray(carte.terrains) ? carte.terrains.map(t => ({ numero: t.numero, points: copie(t.points) })) : [];
}
function terrains(n) {
    const k = Number(n);
    if (!locaux[k]) locaux[k] = depuisLaBase(k);
    return locaux[k];
}
window.terrainsRegion = (n) => terrains(n).map(t => ({ numero: t.numero, points: copie(t.points) }));
window.terrainsDefinisRegion = (n) => terrains(n).length > 0;
// Les proportions de l'image : la carte ouverte les connaît, sinon sa fiche.
function aspect(n) {
    const c = cadrage();
    if (c && c.numero === Number(n) && c.largeur && c.hauteur) return c.largeur / c.hauteur;
    const carte = (window.CARTES_REGIONALES || {})[n];
    return (carte && carte.aspect) || ASPECT_PAR_DEFAUT;
}
window.aspectCarteRegionale = aspect;

// --- LA GÉOMÉTRIE (en fractions ; un point dans un polygone ne dépend pas
//     de l'échelle) ----------------------------------------------------------
function dansPolygone(p, pts) {
    let dedans = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i], b = pts[j];
        if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / ((b.y - a.y) || 1e-12) + a.x) dedans = !dedans;
    }
    return dedans;
}
window.pointDansPolygone = dansPolygone;
window.pointSurTerrainRegion = (n, x, y) => terrains(n).some(t => dansPolygone({ x, y }, t.points));
function aire(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; }
    return Math.abs(a) / 2;
}
// Le cœur du plus grand terrain (son centre de gravité, ou le point du
// terrain le plus proche de lui si la forme est creuse). Sans terrain : le
// milieu de la carte.
window.centreTerrainRegion = function(n) {
    const liste = terrains(n);
    if (!liste.length) return { x: 0.5, y: 0.5 };
    const grand = liste.slice().sort((a, b) => aire(b.points) - aire(a.points))[0];
    const c = typeof window.centreRegion === "function" ? window.centreRegion(grand.points) : grand.points[0];
    if (dansPolygone(c, grand.points)) return { x: c.x, y: c.y };
    let meilleur = null;
    for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
        const p = { x: (i + 0.5) / 40, y: (j + 0.5) / 40 };
        if (!dansPolygone(p, grand.points)) continue;
        const d = Math.hypot(p.x - c.x, p.y - c.y);
        if (!meilleur || d < meilleur.d) meilleur = { ...p, d };
    }
    return meilleur ? { x: meilleur.x, y: meilleur.y } : { x: c.x, y: c.y };
};

// L'APPARITION EN ARRIVANT D'UNE AUTRE RÉGION (Nico) : « dans la direction
// d'où vient le pion du monde par rapport à la région d'arrivée, ET au bord
// du terrain praticable ». Un rayon part du cœur du terrain vers la région
// quittée (les cartes régionales sont orientées comme le monde) ; le groupe
// apparaît là où il sort du terrain, un peu en dedans. Sans terrain tracé :
// le bord de la carte, un peu en dedans.
window.pointArriveeRegion = function(n, direction) {
    const asp = aspect(n);
    const centre = window.centreTerrainRegion(n);
    const dx = Number(direction && direction.dx) || 0, dy = Number(direction && direction.dy) || 0;
    const longueur = Math.hypot(dx, dy);
    if (!(longueur > 1e-9)) return centre;
    const d = { x: dx / longueur, y: dy / longueur };
    const C = { x: centre.x * asp, y: centre.y };   // en hauteurs de carte
    const point = (t) => ({ x: borne((C.x + d.x * t) / asp, 0, 1), y: borne(C.y + d.y * t, 0, 1) });
    // Jusqu'où va le rayon : le plus lointain croisement avec un bord de
    // terrain, et au plus le cadre de la carte rentré de 6 %.
    let tTerrain = 0, tCadre = 0;
    const croiser = (A, B, garder) => {
        const ex = B.x - A.x, ey = B.y - A.y;
        const den = d.x * ey - d.y * ex;
        if (Math.abs(den) < 1e-12) return;
        const t = ((A.x - C.x) * ey - (A.y - C.y) * ex) / den;
        const u = ((A.x - C.x) * d.y - (A.y - C.y) * d.x) / den;
        if (t > 0 && u >= 0 && u <= 1) garder(t);
    };
    const m = 0.06, cadre = [{ x: m * asp, y: m }, { x: (1 - m) * asp, y: m }, { x: (1 - m) * asp, y: 1 - m }, { x: m * asp, y: 1 - m }];
    cadre.forEach((A, i) => croiser(A, cadre[(i + 1) % 4], (t) => { tCadre = Math.max(tCadre, t); }));
    const liste = terrains(n);
    if (!liste.length) return point(tCadre);
    liste.forEach(ter => ter.points.forEach((p, i) => {
        const q = ter.points[(i + 1) % ter.points.length];
        croiser({ x: p.x * asp, y: p.y }, { x: q.x * asp, y: q.y }, (t) => { tTerrain = Math.max(tTerrain, t); });
    }));
    // On remonte le rayon depuis le plus loin : le premier point sur le
    // terrain est son bord ; le groupe apparaît un peu en dedans (ou au
    // milieu de la bande de terrain, si elle est plus étroite que la marge).
    const PAS = 0.004;
    const sur = (t) => { const P = point(t); return window.pointSurTerrainRegion(n, P.x, P.y); };
    let t = Math.max(tTerrain, 0) + PAS;
    while (t > 0 && !sur(t)) t -= PAS;
    if (!(t > 0)) return centre;
    const bord = t;
    let fond = bord;
    while (fond - PAS > 0 && sur(fond - PAS) && bord - fond < MARGE_BORD) fond -= PAS;
    const voulu = bord - fond >= MARGE_BORD ? bord - MARGE_BORD : (bord + fond) / 2;
    return point(voulu);
};

// --- LA BASE ---------------------------------------------------------------
// Une lecture des fiches (cartes_regionales.js) : les terrains suivent.
window.addEventListener("cartes-regionales-maj", () => {
    Object.keys(locaux).forEach(k => { locaux[k] = depuisLaBase(Number(k)); });
});
