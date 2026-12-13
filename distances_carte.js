// La règle du livre et la marche partagent les mêmes unités, indépendantes du zoom.
// Les 96 unités du livre correspondent toujours à 0,30 dans les voyages
// enregistrés. Seule la distance parcourue en une journée change.
export const LARGEUR_ECHELLE = 96;
export const JOURS_ECHELLE = 5;
const LONGUEUR_ECHELLE = 0.30;
export const PAS_JOUR = LARGEUR_ECHELLE / JOURS_ECHELLE;
export const DISTANCE_JOUR = LONGUEUR_ECHELLE / JOURS_ECHELLE;

// Même projection que le point rouge, y compris pour les régions non rectangulaires.
// Relire à chaque calcul : le DEV peut déplacer, redimensionner ou relier une boîte.
export function positionLivre(n, point) {
    return window.GRIMOIRE_REGIONS?.pointDuGroupe(n, point?.x, point?.y) ?? null;
}

export function distanceMarche(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y) / LARGEUR_ECHELLE * LONGUEUR_ECHELLE;
}

// Une région sans boîte garde sa mesure régionale. Les lacets aléatoires de
// l'animation ne changent pas le nombre de jours annoncé pour un lieu cartographié.
export function distanceRegion(n, A, B) {
    const a = positionLivre(n, A), b = positionLivre(n, B);
    return a && b ? distanceMarche(a, b) : null;
}
