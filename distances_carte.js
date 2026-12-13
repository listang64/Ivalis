// La règle du livre et la marche partagent les mêmes unités, indépendantes du zoom.
// Longueur reste dans les unités historiques des voyages enregistrés (0,10 par jour).
export const PAS_JOUR = 32; // unités du viewBox 1514 × 984
export const DISTANCE_JOUR = 0.1;

// Même projection que le point rouge, y compris pour les régions non rectangulaires.
// Relire à chaque calcul : le DEV peut déplacer, redimensionner ou relier une boîte.
export function positionLivre(n, point) {
    return window.GRIMOIRE_REGIONS?.pointDuGroupe(n, point?.x, point?.y) ?? null;
}

export function distanceMarche(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y) / PAS_JOUR * DISTANCE_JOUR;
}

// Une région sans boîte garde sa mesure régionale. Les lacets aléatoires de
// l'animation ne changent pas le nombre de jours annoncé pour un lieu cartographié.
export function distanceRegion(n, A, B) {
    const a = positionLivre(n, A), b = positionLivre(n, B);
    return a && b ? distanceMarche(a, b) : null;
}
