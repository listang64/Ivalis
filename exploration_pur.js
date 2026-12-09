// =========================================================================
//  IVALIS — L'EXPLORATION PAR LE RÉCIT : LES RÈGLES PURES (v563)
// =========================================================================
//  Le cahier « IVALIS — Exploration RP » (révision 2) et les réponses de Nico :
//    · le registre des lieux connus du groupe, par partie : mentionné → localisé → visité, sans retour en arrière
//      (une rumeur ultérieure ne fait pas perdre la connaissance) ;
//    · une intention de voyage repérée dans le RP des joueurs : d'abord une liste de mots « qui voit large »
//      (Nico : « fais bien une liste qui peut chopper les mots, route etc »), puis l'IA tranche ;
//    · chercher un lieu : 3 jours au plus, et l'on peut rentrer bredouille (« obliger les joueurs à chercher plus
//      d'indices ») ;
//    · l'éclaireur : 20 à 40 % par jour, une découverte au plus par jour, et plus il a trouvé de lieux autour du camp,
//      plus il va loin et plus il lui faut de jours (Nico : « juste l'éclaireur va plus loin ; il lui faut plus de
//      jours pour trouver des trucs »).
//  Aucune base, aucun écran : decouvertes.js, voyage_rp.js et camp_pur.js s'en servent ; les bancs aussi.
// =========================================================================

export const ETATS = ["mentionne", "localise", "visite"];
export const NOMS_ETATS = { mentionne: "Mentionné", localise: "Localisé", visite: "Visité" };
export const rangEtat = (e) => ETATS.indexOf(e) + 1;          // 0 : inconnu
export const MAX_INDICES = 8, MAX_ALIAS = 6, MAX_BATIMENTS_CONNUS = 12;

// Un nom comparable : sans accents, sans article, sans ponctuation.
export function normaliserNom(t) {
    return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
        .replace(/[’']/g, " ").replace(/[^a-z0-9]+/g, " ").trim()
        .replace(/^(le|la|les|l|un|une|des|du|de la|de l|d)\s+/, "").trim();
}
// L'identifiant d'une rumeur (un lieu cité qui n'existe pas encore dans le monde).
export const idRumeur = (nom) => "R_" + (normaliserNom(nom).replace(/\s+/g, "_").slice(0, 60) || "lieu");

// LA FUSION MONOTONE d'une connaissance (le document Systeme_Parties/{p}/Decouvertes/{id}) avec un ajout.
// L'état ne recule jamais ; les indices se dédupliquent par source et texte ; un nom nouveau (le vrai nom, appris à
// la visite) prend la place, l'ancien devient un alias ; la position n'est gardée qu'à partir de « localisé ».
export function fusionnerDecouverte(avant, ajout, maintenant = 0) {
    const a = avant || {}, n = ajout || {};
    const etat = rangEtat(n.Etat) > rangEtat(a.Etat) ? n.Etat : (a.Etat && rangEtat(a.Etat) ? a.Etat : (rangEtat(n.Etat) ? n.Etat : "mentionne"));
    const monte = rangEtat(etat) > rangEtat(a.Etat);
    const indices = (Array.isArray(a.Indices) ? a.Indices : []).slice();
    (Array.isArray(n.Indices) ? n.Indices : []).forEach(i => {
        if (!i || !String(i.Texte || "").trim()) return;
        if (indices.some(x => x && x.Source === i.Source && normaliserNom(x.Texte) === normaliserNom(i.Texte))) return;
        indices.push({ Source: String(i.Source || ""), Texte: String(i.Texte).trim().slice(0, 300), Fiabilite: i.Fiabilite || "incertaine", Le: Number(i.Le) || maintenant });
    });
    // Le nom : le vrai nom (visite, éclaireur, ou un nom donné quand on n'en avait pas) l'emporte.
    const nomAvant = String(a.Nom_Connu || "").trim(), nomAjout = String(n.Nom_Connu || "").trim();
    const prendNom = !!nomAjout && (!nomAvant || (n.Nom_Sur && normaliserNom(nomAjout) !== normaliserNom(nomAvant)));
    const nom = prendNom ? nomAjout : (nomAvant || nomAjout);
    const alias = [...(Array.isArray(a.Alias) ? a.Alias : []), ...(Array.isArray(n.Alias) ? n.Alias : []), ...(prendNom && nomAvant ? [nomAvant] : []), ...(!prendNom && nomAjout ? [nomAjout] : [])]
        .map(x => String(x || "").trim()).filter(x => x && normaliserNom(x) !== normaliserNom(nom))
        .filter((x, i, l) => l.findIndex(y => normaliserNom(y) === normaliserNom(x)) === i).slice(0, MAX_ALIAS);
    const batiments = (Array.isArray(a.Batiments_Connus) ? a.Batiments_Connus : []).slice();
    (Array.isArray(n.Batiments_Connus) ? n.Batiments_Connus : []).forEach(b => { if (b && b.Id && !batiments.some(x => x.Id === b.Id)) batiments.push({ Id: String(b.Id), Nom: String(b.Nom || "") }); });
    const position = rangEtat(etat) >= 2 ? (n.Position && Number(n.Position.Region) > 0 ? n.Position : (a.Position || null)) : null;
    const sources = [...new Set([...(Array.isArray(a.Sources) ? a.Sources : []), ...(n.Source ? [n.Source] : [])])].slice(-8);
    return {
        ID_Lieu: n.ID_Lieu || a.ID_Lieu || "",
        Region: Number(n.Region) > 0 ? Number(n.Region) : (Number(a.Region) || 0),
        Etat: etat,
        Nom_Connu: nom, Alias: alias,
        Indices: indices.slice(-MAX_INDICES),
        Description_Connue: (rangEtat(n.Etat) >= 3 && n.Description_Connue) ? String(n.Description_Connue) : (a.Description_Connue || (n.Description_Connue && rangEtat(etat) >= 2 ? String(n.Description_Connue) : "")),
        Type_Connu: n.Type_Connu || a.Type_Connu || "",
        Position: position,
        Batiments_Connus: batiments.slice(0, MAX_BATIMENTS_CONNUS),
        Premiere_Decouverte: Number(a.Premiere_Decouverte) || maintenant,
        Derniere_Visite: rangEtat(n.Etat) >= 3 ? maintenant : (Number(a.Derniere_Visite) || 0),
        Sources: sources,
        Fusionne_Vers: n.Fusionne_Vers || a.Fusionne_Vers || "",
        Monte: monte ? { De: a.Etat || "", A: etat, Le: maintenant } : (a.Monte || null),
        Maj_Le: maintenant,
        Version: (Number(a.Version) || 0) + 1
    };
}

// Retrouver un lieu par son nom (ou un de ses alias) parmi une liste { id, nom, alias? } : le même nom d'abord, puis un
// nom contenu dans l'autre (« le temple » ne suffit pas : au moins 4 lettres).
export function trouverParNom(nom, liste) {
    const n = normaliserNom(nom);
    if (!n) return null;
    const noms = (x) => [x.nom, ...(Array.isArray(x.alias) ? x.alias : [])].map(normaliserNom).filter(Boolean);
    const exact = (liste || []).find(x => noms(x).includes(n));
    if (exact) return exact;
    if (n.length < 4) return null;
    const proches = (liste || []).filter(x => noms(x).some(m => m.length >= 4 && (m.includes(n) || n.includes(m))));
    return proches.length === 1 ? proches[0] : null;
}

// LES MOTS DU VOYAGE (Nico : « une liste qui peut chopper les mots, route etc. ; vois large »). Un seul de ces mots dans
// le RP des joueurs et l'IA est consultée ; sinon, rien. Les formes conjuguées les plus courantes, les chemins, les
// directions, le camp.
export const MOTS_VOYAGE = [
    "aller", "allons", "allez", "allons-y", "vais", "va", "vas", "irons", "irai", "iras", "ira", "irez", "iront", "allions", "allait",
    "partir", "partons", "partez", "pars", "part", "partirons", "partira", "partons-nous", "départ", "depart",
    "rejoindre", "rejoignons", "rejoins", "rejoint", "rejoignez",
    "route", "routes", "chemin", "chemins", "sentier", "sentiers", "piste", "pistes", "voie", "itinéraire", "itineraire",
    "marcher", "marchons", "marche", "marchez", "marcherons", "voyage", "voyager", "voyageons", "voyagez", "périple", "periple", "trajet",
    "direction", "cap", "destination", "en route", "se rendre", "rendons", "rendre", "rendez-vous",
    "gagner", "gagnons", "atteindre", "atteignons", "approcher", "approchons",
    "rentrer", "rentrons", "rentre", "retour", "retourner", "retournons", "retourne", "revenir", "revenons", "reviens", "camp", "campement",
    "explorer", "explorons", "exploration", "chercher", "cherchons", "cherche", "rechercher", "recherche", "trouver", "trouvons", "fouiller",
    "traverser", "traversons", "quitter", "quittons", "quitte", "s'éloigner", "eloigner", "éloigner", "avancer", "avançons", "avancons",
    "filer", "filons", "descendre", "descendons", "monter", "montons", "grimper", "longer", "longeons", "suivre", "suivons",
    "expédition", "expedition", "lieue", "lieues", "loin", "là-bas", "la-bas",
    "nord", "sud", "l'est", "vers l'est", "ouest", "colline", "collines", "forêt", "foret", "montagne", "montagnes", "rivière", "riviere", "côte", "cote", "plaine", "marais", "désert", "desert"
];
const MOTIF_VOYAGE = new RegExp("(^|[^a-zà-ÿ-])(" + MOTS_VOYAGE.map(m => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length).join("|") + ")(?=$|[^a-zà-ÿ-])", "i");
export const parleDeVoyage = (texte) => MOTIF_VOYAGE.test(String(texte || "").toLowerCase());

// CHERCHER UN LIEU : 3 jours au plus. Une chance par jour de marche achevée : 35 %, +15 % par indice connu du lieu
// cherché, 80 % au plus. Sans rien de précis (un lieu « du genre »), 35 %.
export const JOURS_RECHERCHE_MAX = 3;
export const CHANCE_RECHERCHE = { base: 0.35, parIndice: 0.15, max: 0.8 };
export const chanceRecherche = (nbIndices) => Math.min(CHANCE_RECHERCHE.max, CHANCE_RECHERCHE.base + CHANCE_RECHERCHE.parIndice * Math.max(0, Number(nbIndices) || 0));

// L'ÉCLAIREUR QUI VA PLUS LOIN : sa chance du jour (20 à 40 %, camp_pur.js) divisée par 1 + n/2, n le nombre de lieux
// qu'il a déjà trouvés autour de cet emplacement du camp ; et il les trouve de plus en plus loin.
export const chanceEclaireurLoin = (chance, n) => (Number(chance) || 0) / (1 + 0.5 * Math.max(0, Number(n) || 0));
export const distanceEclaireur = (n) => Math.round(Math.min(0.42, 0.1 + 0.05 * Math.max(0, Number(n) || 0)) * 1000) / 1000;   // en hauteurs de carte régionale
export const cleEmplacement = (pos) => pos ? `${Number(pos.Region) || 0}:${Math.round((Number(pos.x) || 0) * 50)}:${Math.round((Number(pos.y) || 0) * 50)}` : "";
// Le repère de l'éclaireur devient un vrai lieu : parmi les lieux du monde de la région du camp, celui que le groupe ne
// sait pas encore situer (inconnu ou seulement entendu), le plus près de la distance du repère (entre la moitié et 1,6
// fois cette distance, jamais sur le camp) ; aucun : null (un lieu neuf naîtra à cette distance, placeAuLoin).
export function lieuPourRepere(lieux, campPos, distance, rangConnu = () => 0) {
    if (!campPos) return null;
    const d = Number(distance) || 0.1, R = Number(campPos.Region);
    const l = (lieux || []).filter(v => v && v.id && Number(v.numero) === R && rangConnu(v.id) < 2)
        .map(v => ({ v, e: Math.hypot(Number(v.x) - Number(campPos.x), Number(v.y) - Number(campPos.y)) }))
        .filter(x => Number.isFinite(x.e) && x.e >= Math.max(0.06, d * 0.5) && x.e <= d * 1.6)
        .sort((a, b) => (Math.abs(a.e - d) - Math.abs(b.e - d)) || String(a.v.id).localeCompare(String(b.v.id)));
    return l.length ? l[0].v : null;
}
// Une place à environ cette distance du camp, dans une direction tirée au sort, sur un terrain valable ; aucune : null.
export function placeAuLoin(campPos, distance, alea = Math.random, valable = () => true) {
    if (!campPos) return null;
    const d = Number(distance) || 0.1, R = Number(campPos.Region);
    for (let k = 0; k < 60; k++) {
        const a = alea() * Math.PI * 2, dd = d * (0.85 + alea() * 0.3);
        const x = Number(campPos.x) + Math.cos(a) * dd, y = Number(campPos.y) + Math.sin(a) * dd;
        if (x >= 0.06 && x <= 0.94 && y >= 0.06 && y <= 0.94 && valable(R, x, y)) return { Region: R, x: Math.round(x * 1e5) / 1e5, y: Math.round(y * 1e5) / 1e5 };
    }
    return null;
}

// LA DIRECTION d'un point vu d'un autre (y vers le bas sur les cartes) : « au nord », « au sud-est »…
export function direction(de, vers) {
    if (!de || !vers) return "";
    const dx = Number(vers.x) - Number(de.x), dy = Number(vers.y) - Number(de.y);
    if (Math.hypot(dx, dy) < 1e-6) return "";
    const a = (Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360;
    const noms = ["à l'est", "au nord-est", "au nord", "au nord-ouest", "à l'ouest", "au sud-ouest", "au sud", "au sud-est"];
    return noms[Math.round(a / 45) % 8];
}

// CE QUE L'IA DES VOYAGES A RENDU, NETTOYÉ : une seule action, des champs sûrs.
export const ACTIONS_VOYAGE = ["aucun", "aller", "chercher", "retour_camp"];
export function lireIntention(brut) {
    let j = brut;
    if (typeof brut === "string") { try { j = JSON.parse(brut.replace(/^```(json)?|```$/g, "").trim()); } catch (e) { j = null; } }
    if (!j || typeof j !== "object") return { action: "aucun" };
    const action = ACTIONS_VOYAGE.includes(j.action) ? j.action : "aucun";
    return {
        action, cibleId: String(j.cibleId || j.cible_id || "").trim(), nom: String(j.nom || "").trim().slice(0, 80),
        region: Number(j.region) || 0, direction: String(j.direction || "").trim().slice(0, 40),
        precisionRequise: !!(j.precisionRequise || j.precision_requise), question: String(j.question || "").trim().slice(0, 300),
        autresActions: !!(j.autresActions || j.autres_actions), raison: String(j.raison || "").trim().slice(0, 200)
    };
}
