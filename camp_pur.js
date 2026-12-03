// =========================================================================
//  IVALIS — LE CAMP DU CLAN NOMADE : SES RÈGLES (v478)
// =========================================================================
//  Le document « Ivalis — Le clan nomade » (CLAN_NOMADE.md) fait foi. Ce module
//  ne touche ni à la page ni à la base : il dit ce que vaut le camp, et les
//  bancs (tests_monstres/) le vérifient tel quel. camp.js l'écrit dans la partie.
//
//  LA BASE (Systeme_Parties/{partie}) :
//    · Camp — { Position: { Region, x, y }, Caisse (les drachmes de la caisse du
//      groupe), Provisions, Ressources: { Jauge (0 à 100), Terrain, Estimee_Le },
//      Membres: { [id]: { Type: "pnj" | "heros", Nom, Joueur?, Tache, Moral, Narrateur? } },
//      Intendant, Prochaine_Expedition, Reputation_Regions: { [région]: score }, Cree_Le } ;
//    · Bourses_Joueurs — { [idJoueur]: drachmes } : la bourse de chaque joueur (vide
//      pour l'instant) ;
//    · la tâche en cours reste Mission_En_Cours (missions_guilde.js), celle des missions.
// =========================================================================

// « Au début d'une partie, le camp apparaît à un endroit aléatoire de la carte,
// avec 100 drachmes dans la caisse du groupe et 28 provisions. »
export const CAMP_DEPART = { caisse: 100, provisions: 28 };

// « Le moral en chiffres » : PNJ de départ, invité en RP ou héros principal 60 ;
// recruté avec des drachmes 40 ; personnage acheté 100.
export const MORAL_DEPART = { pnj: 60, invite: 60, heros: 60, mercenaire: 40, achete: 100 };
export const MORAL_MAX = 100;

// THÉMÈS : « un vieil homme humain, sage et bienveillant, premier PNJ du clan ; il
// apparaît avec une affection au maximum pour les personnages des joueurs ; il part
// automatiquement en expédition ; ne se bat jamais ; ne peut être ni blessé ni tué ;
// il reste à vie ; il ne peut jamais être l'intendant. »
export const THEMES = {
    nom: "Thémès",
    race: "Humain",
    occupation: "Le narrateur du clan, qui écrit l'histoire de l'ordre d'Ivalis dans son manuscrit",
    physique: "Un vieil homme humain, sage et bienveillant.",
    style: "La voix posée d'un vieux conteur, sage et bienveillant.",
    // Une psyché qui dit « sage et bienveillant », rien de plus.
    psyche: {
        traits: { prudence: 80, impulsivite: 10, loyaute: 90, empathie: 90, orgueil: 10, sociabilite: 70 },
        valeurs: ["savoir", "compassion"],
        objectifs: ["Écrire l'histoire de l'ordre d'Ivalis dans son manuscrit", "Veiller sur le clan"],
        faille: "", masque: "", style: "La voix posée d'un vieux conteur, sage et bienveillant."
    },
    narrateur: true, combat: false, immortel: true, intendantPossible: false, partEnExpedition: true, resteAVie: true
};
// L'identifiant de Thémès dans une partie (Monde_PNJ, ses fils invisibles).
export const idThemes = (partie) => `PNJ_THEMES_${String(partie || "").replace(/[^A-Za-z0-9_]/g, "_")}`;

// « Une affection au maximum pour les personnages des joueurs » : l'affinité des fils
// invisibles (social_pur.js, affinite) vaut 0,40 × confiance + 0,25 × respect +
// 0,35 × attachement — les trois à 100, elle vaut 100.
export const AXES_AFFECTION_MAX = { confiance: 100, respect: 100, attachement: 100, dette: 0, crainte: 0, familiarite: 100 };
export function lienThemesVers(idThemesPartie, idHeros, maintenant = 0) {
    return { de: idThemesPartie, vers: idHeros, axes: { ...AXES_AFFECTION_MAX }, origine: "preexistant",
             etiquette: "affection", histoire: "Thémès écrit leur histoire : il les aime comme ses propres enfants.",
             majLe: maintenant, derniers: [] };
}

// LA JAUGE DES RESSOURCES NATURELLES (0 à 100), selon le terrain lu sur la carte :
// « Forêt ou rivière 80 à 100 ; Plaine 60 à 80 ; Colline ou montagne 40 à 60 ;
// Marais 30 à 50 ; Désert ou neige 10 à 30. »
export const BAREME_TERRAINS = [
    { cle: "foret_riviere", nom: "Forêt ou rivière", min: 80, max: 100, mots: ["foret", "bois", "riviere", "fleuve", "ruisseau", "lac", "jungle", "sylve"] },
    { cle: "plaine", nom: "Plaine", min: 60, max: 80, mots: ["plaine", "prairie", "champ", "pre", "steppe", "lande", "vallee", "cote", "plage", "route"] },
    { cle: "colline_montagne", nom: "Colline ou montagne", min: 40, max: 60, mots: ["colline", "montagne", "mont", "rocher", "falaise", "escarpe", "plateau", "pic"] },
    { cle: "marais", nom: "Marais", min: 30, max: 50, mots: ["marais", "marecage", "tourbiere", "fange", "bourbier"] },
    { cle: "desert_neige", nom: "Désert ou neige", min: 10, max: 30, mots: ["desert", "dune", "neige", "glace", "toundra", "sable", "aride"] }
];
const sansAccent = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
// La catégorie d'un terrain : la première du barème dont un mot apparaît (une clé
// rendue telle quelle par l'IA, « foret_riviere », compte aussi). Inconnu : null.
export function categorieTerrain(terrain) {
    const t = sansAccent(terrain);
    if (!t) return null;
    return BAREME_TERRAINS.find(c => t === c.cle || c.mots.some(m => t.includes(m))) || null;
}
// La jauge d'un terrain : la valeur de l'IA, ramenée dans la fourchette de sa
// catégorie (le milieu si l'IA n'a pas donné de nombre) ; sans catégorie, la valeur
// bornée entre 0 et 100 (50 sans valeur).
export function jaugeDuTerrain(terrain, valeur) {
    const v = Number(valeur);
    const c = categorieTerrain(terrain);
    if (!c) return Number.isFinite(v) ? Math.round(Math.max(0, Math.min(100, v))) : 50;
    if (!Number.isFinite(v)) return Math.round((c.min + c.max) / 2);
    return Math.round(Math.max(c.min, Math.min(c.max, v)));
}

// LE CAMP D'UNE NOUVELLE PARTIE. `membres` : les héros des joueurs ({ id, nom,
// joueur }) ; Thémès en est toujours, en premier.
export function campInitial({ partie, position, jauge, terrain, membres, maintenant = 0 }) {
    const idT = idThemes(partie);
    const m = { [idT]: { Type: "pnj", Nom: THEMES.nom, Tache: null, Moral: MORAL_DEPART.pnj, Narrateur: true } };
    (membres || []).forEach(h => {
        if (!h || !h.id || m[h.id]) return;
        m[h.id] = { Type: "heros", Nom: String(h.nom || ""), Joueur: String(h.joueur || ""), Tache: null, Moral: MORAL_DEPART.heros };
    });
    return {
        Position: { Region: Number(position.Region), x: Number(position.x), y: Number(position.y) },
        Caisse: CAMP_DEPART.caisse, Provisions: CAMP_DEPART.provisions,
        Ressources: { Jauge: jauge === null || jauge === undefined ? null : Number(jauge), Terrain: String(terrain || ""), Estimee_Le: maintenant },
        Membres: m, Intendant: null, Prochaine_Expedition: 1, Reputation_Regions: {}, Cree_Le: maintenant
    };
}

// La région qui porte ce nom (sans casse ni accents), parmi les cartes régionales
// ({ numéro: { nom } }) : son numéro, ou 0.
export function regionNommee(cartes, nom) {
    const voulu = sansAccent(nom);
    const n = Object.keys(cartes || {}).map(Number).filter(k => k > 0)
        .find(k => sansAccent((cartes[k] || {}).nom).includes(voulu));
    return n || 0;
}

// LE HÉROS PRINCIPAL D'UN JOUEUR (v479) : « le premier personnage d'un joueur est son héros
// principal » ; il peut en changer, « parmi les personnages qui appartiennent uniquement au
// joueur ». `persos` : les personnages de la partie ({ idPersonnage, idJoueur, creeLe, statut,
// estIllusion }) ; `choix` : Heros_Principaux de la partie ({ idJoueur: idPersonnage }).
export function personnagesDuJoueur(joueur, persos) {
    return (persos || []).map((h, i) => ({ h, i }))
        .filter(({ h }) => h && h.idPersonnage && joueur && h.idJoueur === joueur && !h.estIllusion && !h.estMonstre && h.statut !== "Mort" && !h.librePourTous && !estThemesPerso(h))
        .sort((a, b) => ((a.h.creeLe || Infinity) - (b.h.creeLe || Infinity)) || (a.i - b.i))
        .map(x => x.h);
}
export function herosPrincipal(joueur, persos, choix) {
    const siens = personnagesDuJoueur(joueur, persos);
    const voulu = choix && choix[joueur];
    const h = siens.find(x => x.idPersonnage === voulu) || siens[0]
        // (v490) « Si le héros principal meurt, le joueur choisit son nouveau héros principal parmi les PNJ disponibles » :
        // un personnage du camp qu'il joue, « pas exclusif » (un autre joueur peut le prendre à la prochaine expédition).
        || (persos || []).find(x => x && x.librePourTous && x.idPersonnage === voulu && x.idJoueur === joueur && x.statut !== "Mort");
    return h ? h.idPersonnage : null;
}

// =========================================================================
//  (v480) LA PAGE DU CAMP (étape 3) : SES RÈGLES
// =========================================================================
// « Liste des poses possibles » — pour chacune des deux images en scène d'un personnage, une pose
// tirée au hasard, jamais deux fois la même pour un même personnage.
export const POSES_CAMP = [
    "regarder en l'air, les yeux dans les nuages", "s'étirer après une longue nuit", "bâiller en se frottant les yeux", "réchauffer ses mains",
    "goûter un plat du bout de la cuillère", "éplucher des légumes, assis sur un tabouret", "porter un fagot de bois sur l'épaule", "se tenir debout, détendu, les bras le long du corps",
    "aiguiser une lame", "nettoyer une dague avec un chiffon", "recoudre un vêtement déchiré", "tendre une corde d'arc", "empenner des flèches",
    "dépecer un gibier", "porter un seau d'eau", "se laver le visage dans une bassine", "secouer un drap", "lire un vieux livre", "écrire dans un carnet",
    "étudier une carte dépliée", "compter des pièces dans une bourse", "jouer d'un instrument", "chantonner, les mains dans le dos",
    "rire, une main sur le ventre", "boire dans une chope", "croquer dans une pomme", "fumer la pipe", "s'asseoir sur une caisse, pensif",
    "somnoler, assis contre un sac", "faire les cent pas", "observer l'horizon, une main en visière", "s'entraîner seul à l'épée", "faire des étirements",
    "méditer, les yeux fermés", "prier à genoux", "se tenir debout, les mains croisées devant soi, le regard tranquille", "trier des herbes ou des racines", "planter un piquet de tente",
    "ranger des caisses de vivres", "se gratter la tête, perplexe", "faire un signe de la main à quelqu'un", "raconter une histoire en gesticulant",
    "ronchonner, les bras croisés", "sculpter un morceau de bois au couteau"
];
// (v517) Nico : « enlève la pose qui nettoie une armure, remplace-la par le nettoyage d'une dague » (ci-dessus) ; « un algo
// pour varier la direction dans laquelle les personnages sont orientés (de face, gauche, droite) » : chacune des deux
// images a son orientation, jamais la même pour un même personnage.
export const ORIENTATIONS_CAMP = ["de face", "tourné vers la gauche de l'image (de trois quarts)", "tourné vers la droite de l'image (de trois quarts)"];
export function deuxOrientations(alea = Math.random) {
    const n = ORIENTATIONS_CAMP.length, a = Math.floor(alea() * n) % n;
    let b = Math.floor(alea() * (n - 1)) % (n - 1);
    if (b >= a) b++;
    return [ORIENTATIONS_CAMP[a], ORIENTATIONS_CAMP[b]];
}
export function deuxPoses(alea = Math.random) {
    const a = Math.floor(alea() * POSES_CAMP.length) % POSES_CAMP.length;
    let b = Math.floor(alea() * (POSES_CAMP.length - 1)) % (POSES_CAMP.length - 1);
    if (b >= a) b++;
    return [POSES_CAMP[a], POSES_CAMP[b]];
}
// Les deux images d'un personnage sont à (re)faire : il n'en a pas deux, ou son armure a changé
// (« si un personnage change d'armure, on efface ses deux images et on en crée deux nouvelles »).
export function imagesCampAFaire(images, armureFaite, armureActuelle) {
    const ok = Array.isArray(images) && images.filter(i => i && i.url).length >= 2;
    if (!ok) return true;
    return String(armureFaite || "") !== String(armureActuelle || "");
}

// QUI EST AU CAMP : ses membres, les héros principaux des joueurs aussi ; « seuls les membres partis
// en expédition ne sont pas affichés ». `partis` : les identifiants en expédition.
export function presentsAuCamp(camp, herosPrincipaux, partis) {
    const out = new Set(Object.keys((camp && camp.Membres) || {}));
    (herosPrincipaux || []).forEach(id => { if (id) out.add(id); });
    (partis || []).forEach(id => out.delete(id));
    return [...out];
}

// LE PLACEMENT : « les images des personnages présents au camp dans les encarts, de manière
// aléatoire, à chaque fois qu'on revient sur la fenêtre du camp ; s'il y a plus de personnages que
// d'encarts, on en choisit au hasard ». Le compagnon du pisteur va dans l'encart de son gabarit
// (« sol_gros », « sol_petit » ou « air »). `encarts` : { n: { type } } ; `personnages` : [{ id,
// images: [url…] }] ; `compagnons` : [{ id, gabarit, image }]. Rend { n: { id, image } }.
export const TYPE_ENCART_GABARIT = { sol_gros: "compagnon_gros", sol_petit: "compagnon_petit", air: "compagnon_air" };
function melanger(liste, alea) {
    const l = liste.slice();
    for (let i = l.length - 1; i > 0; i--) { const k = Math.floor(alea() * (i + 1)); [l[i], l[k]] = [l[k], l[i]]; }
    return l;
}
// (v494) Nico : « s'il y a un encart de libre pour eux, ils ont 50 % de chance d'apparaître » (compagnons compris).
export const CHANCE_APPARAITRE_CAMP = 0.5;
export function placerAuCamp(encarts, personnages, compagnons, alea = Math.random) {
    const out = {};
    const ids = (type) => melanger(Object.keys(encarts || {}).filter(n => ((encarts[n] || {}).type || "perso") === type), alea);
    const places = ids("perso");
    melanger((personnages || []).filter(p => p && p.id && (p.images || []).length), alea).slice(0, places.length).filter(() => alea() < CHANCE_APPARAITRE_CAMP).forEach((p, i) => {
        out[places[i]] = { id: p.id, image: p.images[Math.floor(alea() * p.images.length) % p.images.length] };
    });
    const libres = {};
    Object.values(TYPE_ENCART_GABARIT).forEach(t => { libres[t] = ids(t); });
    (compagnons || []).forEach(c => {
        const t = TYPE_ENCART_GABARIT[c && c.gabarit];
        if (!t || !c.image || !libres[t].length || !(alea() < CHANCE_APPARAITRE_CAMP)) return;
        out[libres[t].shift()] = { id: c.id, image: c.image, compagnon: true };
    });
    return out;
}

// CLIQUER SUR UN PERSONNAGE DU CAMP : la discussion privée, « sauf sur son propre personnage, et sauf
// sur le personnage d'un autre joueur si ce joueur est connecté ».
export function peutDiscuterAuCamp(perso, moi, connectes) {
    if (!perso || !perso.id) return false;
    if (perso.joueur && perso.joueur === moi) return false;
    if (perso.joueur && connectes && connectes.has(perso.joueur)) return false;
    return true;
}
// Un joueur connecté : il a donné signe de vie il y a moins de 2 min 30.
export const PRESENCE_MS = 150000;
export const estConnecte = (le, maintenant) => Number.isFinite(Number(le)) && maintenant - Number(le) < PRESENCE_MS;

// LE CLAN EST-IL AU CAMP ? « Début de l'expédition quand le groupe quitte la case du camp ; fin
// quand il y revient » (étape 6) — et « un RP dans le camp ne déclenche jamais de combat ».
// Le groupe est au camp s'il n'est pas en expédition et que son pion est sur l'icône du camp
// (même région, à moins de `rayon` — la taille de l'icône — en fraction de la carte régionale),
// ou s'il n'a pas encore de place.
export function groupeAuCamp(camp, position, expedition, rayon = 0.06) {
    if (expedition && expedition.En_Cours) return false;
    if (camp && camp.Deplacement && camp.Deplacement.En_Cours) return false;   // (v487) le camp est sur la route
    return pionSurLeCamp(camp, position, rayon);
}
// (v483) « La case du camp » : le pion du groupe sur l'icône du camp (ou pas encore placé).
export function pionSurLeCamp(camp, position, rayon = 0.06) {
    if (!camp || !camp.Position) return false;
    if (!position || position.x == null || position.y == null) return true;
    if (Number(position.Region) !== Number(camp.Position.Region)) return false;
    return Math.hypot(Number(position.x) - Number(camp.Position.x), Number(position.y) - Number(camp.Position.y)) <= rayon;
}

// =========================================================================
//  (v481) LA GESTION DU CAMP (étape 4) : LES TÂCHES, LE BILAN, LE MORAL
// =========================================================================
// « m = modificateur de la caractéristique, calculé comme dans le jeu : (carac − 10) ÷ 2, arrondi vers
// le bas. Pour une tâche à deux caracs, on prend la meilleure. » Les caracs : { force, dex, con, int, sag, cha }.
// (v490) Les blessures d'une fiche d'aventurier (un héros, ou un personnage du camp qu'un joueur a incarné) guérissent au camp.
const soigneCommeHeros = (i) => !!(i && (i.heros || i.incarne));
export const modificateur = (v) => Math.floor(((Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : 10) - 10) / 2);
// (v538) Nico : « on va changer un peu la mécanique des provisions » : les provisions deviennent les RESSOURCES du camp
// (le même stock, Camp.Provisions) ; le camp ne les mange plus : il paie l'ENTRETIEN de ses PNJ en drachmes (cinq crans,
// le moral suit) ; les ressources se rapportent, se transportent en chariot pour être vendues, et paient le déplacement.
// « Cuisinier (2 max) : baisse le coût de l'entretien et augmente un tout petit peu le moral. Chasser : rapporte des
// ressources, plus des provisions ; renommé Chasseur / Cueilleur, en Dextérité et Force. Forger, réparer : retiré.
// Commercer : retiré. Entraîner : en Charisme seulement. Éclaireur : en Constitution à la place de la Dextérité. »
export const TACHES = {
    cuisiner: { nom: "Cuisiner", caracs: ["int"], max: 2, resume: "rend l'entretien du camp moins cher et remonte un peu le moral", aide: "Chaque cuisinier fait économiser (1 + m) drachmes d'entretien par jour (l'entretien ne descend jamais sous 0) ; ses repas : +1 de moral par jour à tous." },
    chasser: { nom: "Chasseur / Cueilleur", caracs: ["dex", "force"], max: null, resume: "rapporte des ressources et parfois une peau, au risque d'une blessure", aide: "+(3 + m) ressources par jour (1 au moins), selon les ressources naturelles alentour ; parfois une peau (3 drachmes) ; un petit risque de blessure." },
    soigner: { nom: "Soigner", caracs: ["sag"], max: 1, resume: "fait guérir les blessés plus vite", aide: "Si m vaut 1 ou plus : m blessés guérissent deux fois plus vite." },
    eclaireur: { nom: "Éclaireur", caracs: ["con"], max: 1, resume: "repère parfois un lieu intéressant près du camp", aide: "Chaque jour, une chance (20 % à 40 %) de repérer un lieu intéressant près du camp, à raconter au conseil." },
    entrainer: { nom: "Entraîner", caracs: ["cha"], max: 2, resume: "fait gagner de l'XP chaque jour à une recrue de niveau inférieur", aide: "+(20 + 10 × m) XP par jour (10 au moins) à une recrue de niveau inférieur." }
};
export const PLURIEL_TACHES = { cuisiner: "cuisiniers", soigner: "soigneur", eclaireur: "éclaireur", entrainer: "entraîneurs" };
// (v538) Les anciennes tâches : la cueillette rejoint la chasse ; la forge et le commerce n'existent plus.
export const ANCIENNES_TACHES = { cueillir: "chasser", forger: null, commercer: null };
export function tachesMigrees(camp) {
    const maj = {};
    Object.keys((camp && camp.Membres) || {}).forEach(id => { const t = camp.Membres[id] && camp.Membres[id].Tache; if (t && Object.prototype.hasOwnProperty.call(ANCIENNES_TACHES, t)) maj[id] = ANCIENNES_TACHES[t]; });
    return maj;
}

// (v538) L'ENTRETIEN : « un curseur à 5 étapes : 1, grosse baisse de moral ; 2, légère baisse par jour ; 3, pas de baisse ;
// 4, légère augmentation par jour ; 5, augmentation élevée par jour. Le narrateur ne compte pas dans les PNJ, ni les
// personnages des joueurs, ni ceux partis en expédition. » Le coût, par PNJ et par jour, croît avec le cran.
export const ENTRETIEN = {
    1: { cout: 0, moral: -6, texte: "grosse baisse de moral" },
    2: { cout: 1, moral: -2, texte: "légère baisse de moral par jour" },
    3: { cout: 2, moral: 0, texte: "pas de baisse de moral" },
    4: { cout: 3, moral: 2, texte: "légère augmentation du moral par jour" },
    5: { cout: 5, moral: 5, texte: "augmentation élevée du moral par jour" }
};
export const ENTRETIEN_DEFAUT = 3;
export const cranEntretien = (camp) => { const c = Math.round(Number(camp && camp.Entretien)); return c >= 1 && c <= 5 ? c : ENTRETIEN_DEFAUT; };
// Les PNJ entretenus : au camp (pas en expédition), ni Thémès, ni les héros des joueurs, ni les mercenaires (ils ont leur
// solde).
export const pnjEntretenus = (camp, infos, partis) => presentsAuCampSeulementBrut(camp, partis).filter(id => !estThemes(id, camp.Membres[id]) && !((infos || {})[id] || {}).heros
    && !["heros", "mercenaire"].includes((camp.Membres[id] || {}).Type));
// Le coût du jour : { pnj, parPnj, brut, economie (les cuisiniers), total }. `m` : le m de chaque cuisinier au travail.
export function coutEntretien(camp, infos, partis, cran = cranEntretien(camp), mCuisiniers = []) {
    const pnj = pnjEntretenus(camp, infos, partis).length, parPnj = ENTRETIEN[cran].cout, brut = pnj * parPnj;
    const economie = Math.min(brut, mCuisiniers.reduce((t, m) => t + Math.max(0, 1 + m), 0));
    return { pnj, parPnj, brut, economie, total: brut - economie, cran, moral: ENTRETIEN[cran].moral };
}
// (v538) LES RESSOURCES : ce que vaut une ressource quand on la vend (le narrateur le sait), et ce qu'on perd du chariot
// à la défaite : une part qui grandit avec les ennemis encore debout, modulée par la gravité de la scène (0,5 à 1,5).
export const VALEUR_RESSOURCE = { min: 2, max: 4 };
// Le chariot, dit au Narrateur : ce qu'il emporte, ce que vaut une ressource, comment raconter une vente.
export function contexteChariotMJ(exp) {
    const n = Math.max(0, Math.floor(Number(exp && exp.Chariot) || 0));
    if (!n) return "";
    return `LE CHARIOT DE L'EXPÉDITION : il emporte ${n} ressource${n > 1 ? "s" : ""} du camp (gibier séché, peaux, bois, herbes, cuir…) à vendre. UNE RESSOURCE SE VEND ENTRE ${VALEUR_RESSOURCE.min} ET ${VALEUR_RESSOURCE.max} DRACHMES selon l'acheteur, le marchandage et le lieu (un village, une ville, un marchand ou une caravane ; personne n'achète en pleine nature). Quand les héros vendent, dis clairement combien de ressources partent et pour combien de drachmes en tout (jamais plus que le chariot n'en porte) ; l'argent revient à la caisse du camp.`;
}
// La vente racontée : un premier tri par les mots, puis l'IA lit la scène et rend { vente, quantite, drachmes }.
export const PEUT_ETRE_VENTE = /vend|achet|marchand|n[ée]goci|troc|drachme|commer[cç]|acheteu|prix|chariot/i;
export function promptVenteChariot(texteMJ, texteJoueurs, chariot) {
    return `Tu lis une scène d'un jeu de rôle. Le groupe a un chariot de ${chariot} ressource(s) à vendre (une ressource vaut ${VALEUR_RESSOURCE.min} à ${VALEUR_RESSOURCE.max} drachmes).
Dans CETTE scène seulement, le groupe a-t-il CONCLU la vente de ressources du chariot (le marché est fait, l'argent est remis) ? Une simple proposition, un marchandage pas encore conclu, ou un achat fait par le groupe ne comptent pas.
Ce qu'ont écrit les joueurs :
${String(texteJoueurs || "").slice(0, 2500)}
La réponse du narrateur :
${String(texteMJ || "").slice(0, 5000)}
Réponds en JSON : {"vente": true|false, "quantite": nombre de ressources vendues, "drachmes": total reçu en drachmes}.`;
}
// Rend { quantite, drachmes } ou null ; la quantité ne dépasse jamais le chariot, le prix reste dans la fourchette.
export function lireVente(j, chariot) {
    const c = Math.max(0, Math.floor(Number(chariot) || 0));
    if (!j || j.vente !== true || !c) return null;
    const q = Math.max(0, Math.min(c, Math.floor(Number(j.quantite) || 0)));
    if (!q) return null;
    const d = Math.round(Number(j.drachmes));
    const drachmes = Number.isFinite(d) && d > 0 ? Math.max(q * VALEUR_RESSOURCE.min, Math.min(q * VALEUR_RESSOURCE.max, d)) : q * Math.round((VALEUR_RESSOURCE.min + VALEUR_RESSOURCE.max) / 2);
    return { quantite: q, drachmes };
}
// (v538) LA DÉFAITE : « selon la situation et le RP, une IA et un algorithme : en fonction du nombre de monstres vivants
// et du RP, on perd plus ou moins de ressources du chariot ». L'IA rend la gravité de la scène (0,5 : des bêtes qui
// renversent le chariot et s'en vont ; 1,5 : des pillards qui le vident), l'algorithme fait le compte (perteDuChariot).
export function promptGraviteDefaite(resume, chariot, vivants) {
    return `Les héros d'un jeu de rôle viennent de PERDRE un combat ; leur chariot porte ${chariot} ressource(s) (vivres séchés, peaux, bois, herbes) destinées à la vente. ${vivants} adversaire(s) sont encore debout.
Le combat et sa situation :
${String(resume || "").slice(0, 4000)}
D'après la nature des adversaires et la scène, à quel point le chariot est-il pillé ou détruit ? Des bêtes sauvages bousculent le chariot puis s'en vont (gravité faible, 0.5) ; des brigands, des pillards ou une armée le vident (gravité forte, 1.5) ; entre les deux, 1.
Réponds en JSON : {"gravite": nombre entre 0.5 et 1.5, "pourquoi": "une phrase courte, ce qui arrive au chariot"}.`;
}
export function lireGravite(j) {
    const g = Number(j && j.gravite);
    return { gravite: Number.isFinite(g) ? Math.max(0.5, Math.min(1.5, g)) : 1, pourquoi: String((j && j.pourquoi) || "").replace(/\s+/g, " ").trim().slice(0, 240) };
}
export const lignePerteChariotMJ = (perte, reste, pourquoi) => perte
    ? `- LE CHARIOT DE L'EXPÉDITION : ${perte} ressource${perte > 1 ? "s" : ""} perdue${perte > 1 ? "s" : ""} dans la défaite (pillées, gâchées ou renversées)${pourquoi ? ` — ${pourquoi}` : ""} ; il en reste ${reste}. Raconte-le, sans chiffre.`
    : "";
export function perteDuChariot(chariot, monstresVivants, gravite = 1) {
    const c = Math.max(0, Math.floor(Number(chariot) || 0));
    if (!c) return 0;
    const g = Math.max(0.5, Math.min(1.5, Number(gravite) || 1));
    const part = Math.min(1, (0.2 + 0.15 * Math.max(0, Math.floor(Number(monstresVivants) || 0))) * g);
    return Math.max(1, Math.min(c, Math.round(c * part)));
}
export const mDeTache = (tache, caracs) => {
    const t = TACHES[tache];
    if (!t) return 0;
    return Math.max(...t.caracs.map(c => modificateur((caracs || {})[c])));
};
// Le moral : « 80 ou plus : +1 au m de sa tâche ; 10 à 29 : −1 ; moins de 10 : ne travaille plus » (null).
export function mAvecMoral(m, moral) {
    const v = Number.isFinite(Number(moral)) ? Number(moral) : 60;
    if (v < 10) return null;
    if (v < 30) return m - 1;
    if (v >= 80) return m + 1;
    return m;
}
// « Rendement de la chasse et de la cueillette » selon la jauge.
export function rendementJauge(jauge) {
    const j = Number(jauge) || 0;
    return j >= 60 ? 1 : j >= 30 ? 0.5 : j >= 1 ? 0.25 : 0;
}
const presentsAuCampSeulementBrut = (camp, partis) => Object.keys((camp && camp.Membres) || {}).filter(id => !(partis || []).includes(id));
export const estThemes = (id, membre) => !!((membre && membre.Narrateur) || String(id || "").startsWith("PNJ_THEMES_"));
// Les membres restés au camp (pas en expédition).
export const presentsAuCampSeulement = (camp, partis) => Object.keys((camp && camp.Membres) || {}).filter(id => !(partis || []).includes(id));

// LE BILAN DU JOUR : production − consommation, au camp (l'expédition mange sur ses propres provisions).
// `infos` : { id: { caracs, indisponible: { chasser: true… } } }. « Rester au camp : 1 provision par membre et
// par jour » ; les cuisiniers la font baisser, jamais sous 1. La production : (chasse + cueillette) × le
// rendement de la jauge, arrondie vers le bas.
// (v538) Nico : « le bilan du jour (bilan par jour) : on vire tout, on met combien de personnes dans chaque corps de tâches,
// et la production que ça va générer ». Rend { presents, ouvriers, rendement, parTache: { tache: { n, production } },
// ressources (par jour), peaux (drachmes espérées), entretien (le coût du jour), moral (le cran, plus les repas), … }.
export function bilanDuJour(camp, infos, partis) {
    const ici = presentsAuCampSeulement(camp, partis);
    const rendement = rendementJauge(((camp && camp.Ressources) || {}).Jauge);
    const parTache = {}, mCuisiniers = [];
    let chasse = 0, ouvriers = 0, repos = 0;
    ici.forEach(id => {
        const mb = camp.Membres[id] || {}, t = mb.Tache, i = (infos || {})[id] || {};
        if (estThemes(id, mb)) return;
        if (!t || !TACHES[t] || (i.indisponible && i.indisponible[t])) { repos++; return; }
        const m = mAvecMoral(mDeTache(t, i.caracs), mb.Moral);
        const p = parTache[t] = parTache[t] || { n: 0, production: 0, m: [] };
        p.n++;
        if (m === null) return;
        ouvriers++;
        p.m.push(m);
        if (t === "chasser") chasse += Math.max(1, 3 + m);
        if (t === "cuisiner") mCuisiniers.push(m);
    });
    const ressources = Math.floor(chasse * rendement);
    if (parTache.chasser) parTache.chasser.production = ressources;
    const nChasse = (parTache.chasser || { m: [] }).m.length;
    const ent = coutEntretien(camp, infos, partis, cranEntretien(camp), mCuisiniers);
    if (parTache.cuisiner) parTache.cuisiner.production = ent.economie;
    const soigneur = (parTache.soigner || { m: [] }).m[0];
    if (parTache.soigner) parTache.soigner.production = soigneur >= 1 ? soigneur : 0;
    const eclaireur = (parTache.eclaireur || { m: [] }).m[0];
    if (parTache.eclaireur) parTache.eclaireur.production = eclaireur === undefined ? 0 : Math.round(chanceEclaireur(eclaireur) * 100);
    if (parTache.entrainer) parTache.entrainer.production = parTache.entrainer.m.reduce((t, m) => t + Math.max(10, 20 + 10 * m), 0);
    return { presents: ici.length, ouvriers, repos, rendement, parTache, ressources, chasse, peaux: Math.round(nChasse * CHANCE_PEAU * PRIX_PEAU * 10) / 10,
             entretien: ent, repas: mCuisiniers.length ? MORAL_JOUR.repas : 0, production: ressources, net: ressources };
}

// LE COMMERCE : « achat d'1 provision : 3 drachmes, vente : 1 drachme ; ±10 % par point de m, appliqué au total
// de la transaction puis arrondi à la drachme la plus proche ; jusqu'à (5 + 2 × m) provisions échangées (3 au moins). »
export const maxCommerce = (m) => Math.max(3, 5 + 2 * m);
export function prixCommerce(sens, quantite, m) {
    const q = Math.max(0, Math.floor(Number(quantite) || 0));
    return sens === "vente" ? Math.round(q * 1 * (1 + 0.1 * m)) : Math.round(q * 3 * (1 - 0.1 * m));
}

// PEUT-ON DONNER CETTE TÂCHE ? Rend "" ou la raison du refus. `o` : { bloque (une expédition est en cours hors du
// camp), infos ({ id: { caracs, niveau } }), recrue, commerce: { sens, quantite } }.
export function peutAssigner(camp, id, tache, o = {}) {
    if (o.bloque) return "Une expédition est en cours : les postes du camp ne changent pas avant son retour.";
    const membres = (camp && camp.Membres) || {};
    if (!membres[id]) return "Ce personnage n'est pas au camp.";
    if (!tache) return "";
    if (!TACHES[tache]) return "Tâche inconnue.";
    if (estThemes(id, membres[id])) return "Thémès ne prend pas de tâche : il part avec chaque expédition.";
    const t = TACHES[tache];
    if (t.max && Object.keys(membres).filter(x => x !== id && membres[x] && membres[x].Tache === tache).length >= t.max)
        return `Pas plus de ${t.max === 1 ? "un" : t.max} ${PLURIEL_TACHES[tache] || t.nom.toLowerCase()} au camp.`;
    const infos = o.infos || {};
    if (tache === "entrainer") {
        const r = o.recrue;
        if (!r || !membres[r] || r === id) return "Choisis la recrue qu'il entraîne.";
        if (estThemes(r, membres[r])) return "Thémès n'a pas besoin d'entraînement.";
        const nE = Number((infos[id] || {}).niveau) || 1, nR = Number((infos[r] || {}).niveau) || 1;
        if (nR >= nE) return "La recrue doit être d'un niveau inférieur à celui de l'entraîneur.";
    }
    return "";
}
// L'INTENDANT : « en plus d'un autre rôle ; obligatoire dès qu'au moins un personnage reste au camp » ; jamais Thémès.
export function peutEtreIntendant(camp, id, partis) {
    const mb = ((camp && camp.Membres) || {})[id];
    if (!mb) return "Ce personnage n'est pas au camp.";
    if (estThemes(id, mb)) return "Thémès ne peut pas être intendant.";
    if ((partis || []).includes(id)) return "Il est parti en expédition.";
    return "";
}
export function intendantManquant(camp, partis) {
    const restent = presentsAuCampSeulement(camp, partis).filter(id => !estThemes(id, camp.Membres[id]));
    if (!restent.length) return false;
    return !camp.Intendant || !restent.includes(camp.Intendant);
}

// LE MORAL : borné entre 0 et 100 ; « chaque variation est inscrite dans son fil invisible et pèse sur son
// humeur » : une hausse le rend joyeux, une baisse triste (5 points au moins pour toucher l'humeur).
export const MORAL_HISTORIQUE = 12;
export const moralBorne = (v) => Math.max(0, Math.min(MORAL_MAX, Math.round(Number(v) || 0)));
export function humeurDuMoral(delta) {
    const d = Number(delta) || 0;
    if (Math.abs(d) < 5) return null;
    return { emotion: d > 0 ? "joie" : "tristesse", intensite: Math.abs(d) >= 15 ? 3 : Math.abs(d) >= 10 ? 2 : 1 };
}
export function effetDuMoral(moral) {
    const v = Number(moral);
    return v >= 80 ? "+1 au m de sa tâche" : v >= 30 ? "normal" : v >= 10 ? "−1 au m de sa tâche" : "ne travaille plus";
}

// =========================================================================
//  (v482) LA JOURNÉE DU CAMP (étape 5) : à chaque jour de voyage, dans l'ordre du document
// =========================================================================
// « Table des blessures de chasse (d10, jamais de mort). »
export const BLESSURES_CHASSE = [
    { min: 1, max: 4, nom: "Égratignure de ronces", effet: "aucun effet", jours: 0 },
    { min: 5, max: 6, nom: "Cheville foulée", effet: "ne peut plus chasser pendant 2 jours", jours: 2, interdit: "chasser" },
    { min: 7, max: 7, nom: "Coup de corne", effet: "−2 aux jets de Dextérité pendant 3 jours", jours: 3, malus: { dex: -2 } },
    { min: 8, max: 8, nom: "Morsure", effet: "ne peut plus chasser pendant 3 jours", jours: 3, interdit: "chasser" },
    { min: 9, max: 9, nom: "Chute dans un ravin", effet: "repos forcé pendant 4 jours", jours: 4, interdit: "tout" },
    { min: 10, max: 10, nom: "Griffure profonde d'une bête", effet: "−2 aux jets de Force et de Dextérité pendant 5 jours", jours: 5, malus: { force: -2, dex: -2 } }
];
export const blessureChasse = (d10) => BLESSURES_CHASSE.find(b => d10 >= b.min && d10 <= b.max) || BLESSURES_CHASSE[0];
// L'éclaireur : 20 % (m −1), 25 % (m 0), 30 % (m +1), 35 % (m +2), 40 % (m +3).
export const chanceEclaireur = (m) => [20, 25, 30, 35, 40][Math.max(-1, Math.min(3, Math.round(Number(m) || 0))) + 1] / 100;
export const SOLDE_MERCENAIRE = 3, JOURS_SANS_SOLDE_MAX = 5, JOURS_MORAL_ZERO_MAX = 8, PRIX_PEAU = 3, CHANCE_PEAU = 0.25, JOURNAL_JOURS = 60;
export const MORAL_JOUR = { repos: 3, repas: 1, repasMauvais: 1, faim: -10, sansSolde: -5 };   // (v538) les repas : +1 (un tout petit peu)

// « Quand il n'y a pas assez de provisions pour tout le monde, on les distribue dans cet ordre de priorité (au
// hasard à l'intérieur d'un même rang) : Thémès > PNJ > mercenaires > personnages achetés par les joueurs >
// héros principaux des joueurs. » Un héros qui n'est le héros principal de personne est « traité comme un PNJ ».
export function rangProvisions(id, mb, principaux) {
    if (estThemes(id, mb)) return 0;
    if ((principaux || []).includes(id)) return 4;
    if (mb && mb.Type === "achete") return 3;
    if (mb && mb.Type === "mercenaire") return 2;
    return 1;
}
export function distribuer(ids, parts, rang, alea = Math.random) {
    const groupes = {};
    (ids || []).forEach(id => { const r = rang(id); (groupes[r] = groupes[r] || []).push(id); });
    const ordre = Object.keys(groupes).map(Number).sort((a, b) => a - b).flatMap(r => melanger(groupes[r], alea));
    const n = Math.max(0, Math.min(ordre.length, Math.floor(Number(parts) || 0)));
    return { mangent: ordre.slice(0, n), affames: ordre.slice(n) };
}

// LA JOURNÉE. `e` : { camp, infos ({ id: { nom, caracs, niveau, heros, convalescence } }), partis (les membres de
// l'expédition), expedition ({ Provisions, Economie_Provisions } ou null), principaux (les héros principaux),
// jour, dateJeu }. Rend { camp, expedition, journal, moraux, xp, soinsHeros, departs, evenements } ; ne touche pas
// à ses arguments.
export function journeeDuCamp(e, alea = Math.random) {
    const copie = (v) => (v === undefined || v === null ? v : JSON.parse(JSON.stringify(v)));
    const camp = copie(e.camp) || {};
    const membres = camp.Membres = camp.Membres || {};
    const infos = e.infos || {}, principaux = e.principaux || [];
    const partis = (e.partis || []).slice();
    const exp = copie(e.expedition) || null;
    const journal = [], deltas = {}, xp = [], soinsHeros = {}, soinsHorsCamp = {}, departs = [];
    const ev = { production: 0, peaux: 0, blessures: [], lieuRepere: false, conseilExtraordinaire: false, arret: false, commerce: [], affames: [] };
    const nom = (id) => (infos[id] && infos[id].nom) || (membres[id] && membres[id].Nom) || id;
    const liste = (ids) => ids.map(nom).join(", ");
    const de = (n) => 1 + Math.floor(alea() * n);
    const bouger = (id, delta, raison) => { if (delta && membres[id]) (deltas[id] = deltas[id] || []).push({ delta, raison }); };
    camp.Provisions = Math.max(0, Number(camp.Provisions) || 0);
    camp.Caisse = Math.max(0, Number(camp.Caisse) || 0);
    const provisionsAvant = camp.Provisions;
    const ici = presentsAuCampSeulement(camp, partis);
    const rendement = rendementJauge((camp.Ressources || {}).Jauge);

    // Qui travaille aujourd'hui, et à quel m (le moral compris). Une blessure de chasse peut l'en empêcher.
    const travail = {};
    ici.forEach(id => {
        const mb = membres[id], t = mb.Tache, b = mb.Blessure_Chasse;
        if (!t || !TACHES[t] || estThemes(id, mb)) return;
        if (b && b.Jours > 0 && (b.Interdit === "tout" || b.Interdit === t)) return;
        const m = mAvecMoral(mDeTache(t, (infos[id] || {}).caracs), mb.Moral);
        if (m === null) return;
        travail[id] = { tache: t, m };
    });
    const qui = (t) => Object.keys(travail).filter(id => travail[id].tache === t);
    // (v500) Choisi pour l'expédition qui se monte : il a quitté son poste, sans être au repos pour autant.
    const choisis = new Set(e.choisis || []);
    const auRepos = (id) => { const mb = membres[id], b = mb.Blessure_Chasse; return !choisis.has(id) && (!mb.Tache || !TACHES[mb.Tache] || !!(b && b.Jours > 0 && b.Interdit === "tout")); };

    // 1. LA PRODUCTION DES TÂCHES : les chasseurs et cueilleurs rapportent des ressources.
    let chasse = 0;
    qui("chasser").forEach(id => { chasse += Math.max(1, 3 + travail[id].m); });
    ev.production = Math.floor(chasse * rendement);
    camp.Provisions += ev.production;
    if (ev.production) journal.push(`Les chasseurs et cueilleurs rapportent ${ev.production} ressource${ev.production > 1 ? "s" : ""}.`);
    else if (chasse) journal.push("Les alentours sont épuisés : la chasse et la cueillette ne rapportent plus rien.");
    const cuisiniers = qui("cuisiner");

    // 2. (v538) L'ENTRETIEN : le camp ne mange plus ses ressources ; il paie ses PNJ en drachmes, selon le cran choisi
    // (les cuisiniers en font économiser) ; leur moral suit le cran. Une caisse qui ne peut pas payer : personne n'est
    // payé, le moral chute comme au premier cran.
    const affames = new Set();
    const ent = coutEntretien(camp, infos, partis, cranEntretien(camp), cuisiniers.map(id => travail[id].m));
    ev.entretien = { ...ent, paye: true };
    const entretenus = pnjEntretenus(camp, infos, partis);
    if (entretenus.length) {
        let moral = ent.moral;
        if (ent.total > camp.Caisse) {
            ev.entretien.paye = false;
            moral = ENTRETIEN[1].moral;
            journal.push(`La caisse ne peut pas payer l'entretien du clan (${ent.total} drachmes) : personne n'est payé aujourd'hui.`);
        } else if (ent.total > 0) {
            camp.Caisse -= ent.total;
            journal.push(`L'entretien du clan : −${ent.total} drachmes (${ent.pnj} PNJ × ${ent.parPnj}${ent.economie ? `, la cuisine en épargne ${ent.economie}` : ""}).`);
        }
        if (moral) entretenus.forEach(id => bouger(id, moral, ev.entretien.paye ? `l'entretien (${ENTRETIEN[ent.cran].texte})` : "l'entretien impayé"));
    }
    // (v514) Nico : « une expédition ne prend plus de ressources et n'en consomme plus. Juste le camp. »
    if (exp && partis.length) exp.Jours = (Number(exp.Jours) || 0) + 1;
    ev.affames = [...affames];

    // 3. L'USURE DE LA JAUGE : −1 pour le camp, −1 par chasseur-cueilleur.
    if (camp.Ressources) {
        const usure = 1 + qui("chasser").length;
        camp.Ressources.Jauge = Math.max(0, (Number(camp.Ressources.Jauge) || 0) - usure);
    }

    // 4. LA SOLDE DES MERCENAIRES : 3 drachmes par jour ; ils partent après 5 jours sans solde.
    let solde = 0;
    Object.keys(membres).filter(id => membres[id].Type === "mercenaire").forEach(id => {
        const mb = membres[id];
        if (camp.Caisse >= SOLDE_MERCENAIRE) { camp.Caisse -= SOLDE_MERCENAIRE; solde += SOLDE_MERCENAIRE; mb.Jours_Sans_Solde = 0; return; }
        mb.Jours_Sans_Solde = (Number(mb.Jours_Sans_Solde) || 0) + 1;
        bouger(id, MORAL_JOUR.sansSolde, "sa solde n'est pas payée");
        if (mb.Jours_Sans_Solde >= JOURS_SANS_SOLDE_MAX) departs.push({ id, raison: `sans solde depuis ${JOURS_SANS_SOLDE_MAX} jours` });
    });
    if (solde) journal.push(`La solde des mercenaires : −${solde} drachmes.`);

    // 5. LE MORAL : repos, repas cuisiné (pour ceux qui ont mangé), faim (« sans autre pénalité chiffrée que le moral »).
    ici.forEach(id => { if (auRepos(id)) bouger(id, MORAL_JOUR.repos, "le repos"); });
    if (cuisiniers.length) {
        const gain = cuisiniers.length === 1 && travail[cuisiniers[0]].m === -1 ? MORAL_JOUR.repasMauvais : MORAL_JOUR.repas;
        ici.forEach(id => { if (!affames.has(id)) bouger(id, gain, "un repas cuisiné"); });
    }
    affames.forEach(id => bouger(id, MORAL_JOUR.faim, "la faim"));
    const moraux = [];
    Object.keys(deltas).forEach(id => {
        const mb = membres[id], avant = Number.isFinite(Number(mb.Moral)) ? Number(mb.Moral) : 60;
        const total = deltas[id].reduce((s, d) => s + d.delta, 0), apres = moralBorne(avant + total);
        const raison = deltas[id].map(d => d.raison).join(", ");
        mb.Moral = apres;
        if (apres !== avant) {
            mb.Moral_Historique = (Array.isArray(mb.Moral_Historique) ? mb.Moral_Historique : []).concat([{ Delta: apres - avant, Raison: raison, Date_Jeu: e.dateJeu || "", Jour: e.jour || 0 }]).slice(-MORAL_HISTORIQUE);
            moraux.push({ id, avant, apres, delta: apres - avant, raison });
        }
    });
    Object.keys(membres).forEach(id => {
        const mb = membres[id];
        mb.Jours_Moral_Zero = Number(mb.Moral) === 0 ? (Number(mb.Jours_Moral_Zero) || 0) + 1 : 0;
        if (mb.Jours_Moral_Zero >= JOURS_MORAL_ZERO_MAX && !estThemes(id, mb) && !(infos[id] || {}).heros && !departs.some(d => d.id === id))
            departs.push({ id, raison: `son moral est à zéro depuis ${JOURS_MORAL_ZERO_MAX} jours` });
    });

    // 6. LES JETS : la blessure de chasse (d20 + m ≤ 2, puis d10), la peau (1 chance sur 4, 3 drachmes),
    // le lieu repéré par l'éclaireur ; l'entraînement.
    qui("chasser").forEach(id => {
        if (alea() < CHANCE_PEAU) { camp.Caisse += PRIX_PEAU; ev.peaux++; }
        const b0 = membres[id].Blessure_Chasse, malus = b0 && b0.Jours > 0 && b0.Malus ? Number(b0.Malus.dex) || 0 : 0;
        if (de(20) + travail[id].m + malus <= 2) {
            const b = blessureChasse(de(10));
            ev.blessures.push({ id, nom: b.nom });
            journal.push(`${nom(id)} se blesse à la chasse : ${b.nom.toLowerCase()} (${b.effet}).`);
            if (b.jours) membres[id].Blessure_Chasse = { Nom: b.nom, Effet: b.effet, Jours: b.jours, Interdit: b.interdit || null, Malus: b.malus || null };
        }
    });
    if (ev.peaux) journal.push(`${ev.peaux === 1 ? "Une peau vendue" : ev.peaux + " peaux vendues"} : +${ev.peaux * PRIX_PEAU} drachmes.`);
    qui("eclaireur").forEach(id => {
        if (alea() >= chanceEclaireur(travail[id].m)) return;
        ev.lieuRepere = true;
        camp.Lieux_Reperes = (camp.Lieux_Reperes || []).concat([{ Par: id, Jour: e.jour || 0, Date_Jeu: e.dateJeu || "" }]);
        journal.push(`${nom(id)} a repéré un lieu intéressant près du camp : il en parlera au prochain conseil.`);
    });
    qui("entrainer").forEach(id => {
        const r = membres[id].Recrue;
        if (!r || !membres[r] || partis.includes(r) || (Number((infos[r] || {}).niveau) || 1) >= (Number((infos[id] || {}).niveau) || 1)) return;
        const g = Math.max(10, 20 + 10 * travail[id].m);
        xp.push({ id: r, xp: g, par: id });
        journal.push(`${nom(id)} entraîne ${nom(r)} : +${g} XP.`);
    });

    // 7. LA GUÉRISON : le temps (1 jour), le repos (1 de plus), le soigneur (1 de plus pour m patients, ceux qui
    // ont le plus de jours de convalescence d'abord ; rien si son m vaut 0 ou moins).
    const convalescence = (id) => Math.max(Number(((membres[id] || {}).Blessure_Chasse || {}).Jours) || 0, Number((infos[id] || {}).convalescence) || 0);
    const soignes = new Set();
    const soigneur = qui("soigner")[0];
    if (soigneur && travail[soigneur].m >= 1) {
        ici.filter(id => id !== soigneur && convalescence(id) > 0).sort((a, b) => convalescence(b) - convalescence(a))
            .slice(0, travail[soigneur].m).forEach(id => soignes.add(id));
        if (soignes.size) journal.push(`${nom(soigneur)} soigne ${liste([...soignes])}.`);
    }
    Object.keys(membres).forEach(id => {
        const present = ici.includes(id);
        const jours = 1 + (present && auRepos(id) ? 1 : 0) + (soignes.has(id) ? 1 : 0);
        const b = membres[id].Blessure_Chasse;
        // Une blessure reçue aujourd'hui ne commence à guérir que demain.
        if (b && b.Jours > 0 && !ev.blessures.some(x => x.id === id)) {
            b.Jours = Math.max(0, b.Jours - jours);
            if (!b.Jours) { delete membres[id].Blessure_Chasse; journal.push(`${nom(id)} est remis de sa blessure de chasse.`); }
        }
        // (v496) « X jours de repos au camp » : les blessures d'une fiche guérissent au camp ; loin de lui (en
        // expédition), seules celles qui guérissent n'importe où passent un jour (soinsHorsCamp).
        if (soigneCommeHeros(infos[id])) { if (present) soinsHeros[id] = jours; else soinsHorsCamp[id] = 1; }
    });

    // Ceux qui quittent le clan.
    departs.forEach(d => {
        if (!membres[d.id]) return;
        journal.push(`${nom(d.id)} quitte le clan : ${d.raison}.`);
        delete membres[d.id];
        if (camp.Intendant === d.id) camp.Intendant = null;
    });

    // 8. (v538) LA CAISSE VIDE : l'entretien impayé réunit un conseil extraordinaire.
    if (entretenus.length && !ev.entretien.paye && !camp.Conseil_Extraordinaire) {
        camp.Conseil_Extraordinaire = { Raison: "La caisse ne peut plus payer l'entretien du clan.", Jour: e.jour || 0, Date_Jeu: e.dateJeu || "" };
        ev.conseilExtraordinaire = true;
        journal.push("La caisse ne peut plus payer l'entretien du clan : un conseil extraordinaire doit se réunir.");
    }

    // 9. LE JOURNAL de la journée (le rapport de l'intendant, les petits récits).
    if (!journal.length) journal.push(provisionsAvant === camp.Provisions ? "Une journée calme au camp." : "Une journée ordinaire au camp.");
    camp.Journal = (Array.isArray(camp.Journal) ? camp.Journal : []).concat([{ Jour: e.jour || 0, Date_Jeu: e.dateJeu || "", Lignes: journal.slice() }]).slice(-JOURNAL_JOURS);
    camp.Jours_Ecoules = (Number(camp.Jours_Ecoules) || 0) + 1;
    return { camp, expedition: exp, journal, moraux, xp, soinsHeros, soinsHorsCamp, departs, evenements: ev };
}

// =========================================================================
//  (v483) LES EXPÉDITIONS (étape 6)
// =========================================================================
// « La page Expédition montre trois emplacements de personnages actifs (3 joueurs maximum par expédition). »
// « On peut emmener un ou deux suiveurs. » L'expédition sur la partie : { Numero, Montee, En_Cours,
// Emplacements: [{ Perso, Joueur } | null ×3], Suiveurs: [id], Provisions_Prevues, puis au départ Membres,
// Provisions, Economie_Provisions, Bonus, Debut, Jours }.
export const PLACES_EXPEDITION = 3, SUIVEURS_MAX = 3;
// (v524) Nico : « on ne peut jouer en RP que son héros principal ; on ne peut pas prendre un PNJ en expédition… sauf un
// joueur seul connecté, qui doit remplir les trois places principales (le petit + y met un PNJ de son camp) ; au plus 3 PNJ
// dans l'expédition (hors narrateur), suiveurs et places principales comprises ». Une place prise par un PNJ : { Perso,
// Joueur (celui qui l'y a mis, et qui le joue), Pnj: true }.
export const PNJ_MAX_EXPEDITION = 3;
export const pnjEnExpedition = (exp) => ((exp && exp.Emplacements) || []).filter(x => x && x.Pnj).length + ((exp && exp.Suiveurs) || []).length;
export const NOMS_CARACS = { force: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", sag: "Sagesse", cha: "Charisme" };
const ORDRE_CARACS = ["force", "dex", "con", "int", "sag", "cha"];
// « Le bonus dépend de sa caractéristique la plus haute : Force +1 équipement porté ; Constitution, Intelligence,
// Sagesse ou Charisme : +1 aux tests du groupe dans cette caractéristique. » À égalité, l'ordre Force, Dextérité,
// Constitution, Intelligence, Sagesse, Charisme. (v514) L'expédition ne mange plus : la Dextérité, qui faisait
// économiser une provision par jour, donne comme les autres +1 aux tests de Dextérité du groupe.
export function bonusSuiveur(caracs) {
    let meilleure = "force", v = -Infinity;
    ORDRE_CARACS.forEach(c => { const x = Number((caracs || {})[c]); const val = Number.isFinite(x) && (caracs || {})[c] !== null && (caracs || {})[c] !== "" ? x : 10; if (val > v) { v = val; meilleure = c; } });
    const texte = meilleure === "force" ? "+1 équipement porté" : `+1 aux tests de ${NOMS_CARACS[meilleure]} du groupe`;
    return { carac: meilleure, texte };
}
export function bonusExpedition(suiveurs, caracsDe) {
    const b = { equipement: 0, tests: {} };
    (suiveurs || []).forEach(id => {
        const c = bonusSuiveur(caracsDe ? caracsDe(id) : {}).carac;
        if (c === "force") b.equipement++;
        else b.tests[c] = (b.tests[c] || 0) + 1;
    });
    return b;
}
export const expeditionVide = (numero) => ({ Numero: Math.max(1, Number(numero) || 1), Montee: true, En_Cours: false, Emplacements: [null, null, null], Suiveurs: [] });
export const idThemesDuCamp = (camp) => Object.keys((camp && camp.Membres) || {}).find(id => estThemes(id, camp.Membres[id])) || null;
// Ceux qui partent : les personnages des emplacements, Thémès (toujours), les suiveurs.
export function membresExpedition(exp, camp) {
    if (!exp) return [];
    const t = idThemesDuCamp(camp);
    return [...new Set([...(exp.Emplacements || []).filter(Boolean).map(x => x.Perso), ...(t ? [t] : []), ...(exp.Suiveurs || [])])];
}
// (v500) Nico : « les personnages choisis dans l'expédition en cours perdent leur rôle dans le camp » : dès leur place
// prise (ou leur suiveur emmené), pas seulement au départ. Rend les écritures de la partie (chemins pointés), ou {}.
export function sansRolePourExpedition(camp, id) {
    const mb = ((camp || {}).Membres || {})[id];
    if (!mb || estThemes(id, mb)) return {};
    const base = "Camp.Membres." + id + ".", maj = {};
    if (mb.Tache) maj[base + "Tache"] = null;
    if (mb.Recrue) maj[base + "Recrue"] = null;
    if (mb.Commerce && !mb.Commerce.Paye) maj[base + "Commerce"] = null;
    if (camp.Intendant === id) maj["Camp.Intendant"] = null;
    Object.keys(camp.Membres || {}).forEach(x => { if (x !== id && camp.Membres[x].Recrue === id) maj["Camp.Membres." + x + ".Recrue"] = null; });
    return maj;
}
// (v500) Ceux de l'expédition, montée ou partie : la gestion les montre « En Expédition ».
export const enExpedition = (exp, camp) => (exp && (exp.Montee || exp.En_Cours) ? (exp.En_Cours ? (exp.Membres || []) : membresExpedition(exp, camp)) : [])
    .filter(id => !estThemes(id, ((camp || {}).Membres || {})[id]));

// Prendre une place. `jouables` : les personnages que ce joueur peut jouer (les siens).
export function peutPrendrePlace(exp, i, perso, joueur, jouables) {
    if (!exp || !exp.Montee) return "Aucune expédition n'est montée.";
    if (exp.En_Cours) return "L'expédition est déjà partie.";
    if (!(Number.isInteger(i) && i >= 0 && i < PLACES_EXPEDITION)) return "Cette place n'existe pas.";
    const pl = exp.Emplacements || [];
    if (pl[i] && pl[i].Joueur !== joueur) return "Cette place est déjà prise.";
    if (pl.some((x, k) => k !== i && x && x.Joueur === joueur)) return "Tu as déjà une place dans l'expédition.";
    if (pl.some((x, k) => k !== i && x && x.Perso === perso)) return "Ce personnage part déjà.";
    if ((exp.Suiveurs || []).includes(perso)) return "Ce personnage part déjà comme suiveur.";
    if (String(perso || "").startsWith("PNJ_THEMES_")) return "Thémès ne part jamais comme personnage joué : il accompagne l'expédition.";
    if (!(jouables || []).includes(perso)) return "Tu ne peux pas jouer ce personnage.";
    return "";
}
export function peutEmmener(exp, camp, id) {
    if (!exp || !exp.Montee) return "Aucune expédition n'est montée.";
    if (exp.En_Cours) return "L'expédition est déjà partie.";
    const mb = ((camp && camp.Membres) || {})[id];
    if (!mb) return "Ce personnage n'est pas au camp.";
    if (estThemes(id, mb)) return "Thémès part toujours avec l'expédition.";
    if ((exp.Suiveurs || []).includes(id)) return "Il suit déjà l'expédition.";
    if ((exp.Emplacements || []).some(x => x && x.Perso === id)) return "Il part déjà comme personnage actif.";
    if (pnjEnExpedition(exp) >= PNJ_MAX_EXPEDITION) return `Pas plus de ${PNJ_MAX_EXPEDITION} PNJ dans l'expédition (suiveurs et places comprises).`;
    return "";
}
// (v524) Un PNJ du camp à une place principale : seulement pour un joueur seul connecté ; un personnage du camp libre,
// pas déjà parti ; au plus 3 PNJ dans l'expédition.
export function peutPlacerPnj(exp, camp, i, perso, seul) {
    if (!exp || !exp.Montee) return "Aucune expédition n'est montée.";
    if (exp.En_Cours) return "L'expédition est déjà partie.";
    if (!(Number.isInteger(i) && i >= 0 && i < PLACES_EXPEDITION)) return "Cette place n'existe pas.";
    if (!seul) return "Seul un joueur seul connecté peut mettre un PNJ du camp à une place : chacun joue son héros principal.";
    const pl = exp.Emplacements || [];
    if (pl[i]) return "Cette place est déjà prise.";
    const mb = ((camp && camp.Membres) || {})[perso];
    if (!libreAuCamp(perso, mb)) return "Ce personnage ne peut pas partir à une place.";
    if (pl.some(x => x && x.Perso === perso) || (exp.Suiveurs || []).includes(perso)) return "Ce personnage part déjà.";
    if (pnjEnExpedition(exp) >= PNJ_MAX_EXPEDITION) return `Pas plus de ${PNJ_MAX_EXPEDITION} PNJ dans l'expédition (suiveurs et places comprises).`;
    return "";
}
// (v524) « Quand un joueur est connecté, son héros principal se met automatiquement à sa place » : la place à prendre
// (la première libre), ou -1 (déjà parti, pas de héros, plus de place, expédition partie).
export function placeAutoDuHeros(exp, joueur, principal) {
    if (!exp || !exp.Montee || exp.En_Cours || !joueur || !principal) return -1;
    const pl = exp.Emplacements || [];
    if (pl.some(x => x && !x.Pnj && x.Joueur === joueur) || pl.some(x => x && x.Perso === principal) || (exp.Suiveurs || []).includes(principal)) return -1;
    for (let i = 0; i < PLACES_EXPEDITION; i++) if (!pl[i]) return i;
    return -1;
}
// Partir du camp : il faut une expédition montée, quelqu'un dedans, et un intendant si quelqu'un reste.
export function refusDepartDuCamp(d, rayon = 0.06, o = {}) {
    if (!d || !d.Camp) return "";
    if (d.Camp.Deplacement && d.Camp.Deplacement.En_Cours) return "";   // (v487) le clan entier se déplace
    const exp = d.Expedition;
    if (exp && exp.En_Cours) return "";
    if (!pionSurLeCamp(d.Camp, d.Position_Groupe, rayon)) return "";
    if (!exp || !exp.Montee) return "Montez d'abord l'expédition (page Expédition) : qui part, les suiveurs, l'intendant.";
    if (!(exp.Emplacements || []).some(Boolean)) return "Personne n'a encore pris place dans l'expédition.";
    // (v524) Un joueur seul connecté : les trois places principales remplies (son héros et des PNJ du camp).
    if (o.seul && (exp.Emplacements || []).filter(Boolean).length < PLACES_EXPEDITION) return "Tu pars seul : remplis les trois places de l'expédition (le + y met un PNJ du camp) avant de partir.";
    if (intendantManquant(d.Camp, membresExpedition(exp, d.Camp))) return "Il faut nommer un intendant au camp avant de partir (page Expédition).";
    return "";
}
// LE DÉPART : « dès que le groupe quitte la case du camp ». Ceux qui partent quittent leur tâche ; (v514) l'expédition
// n'emporte plus de provisions. L'état du camp au départ est noté, pour le rapport du camp. Rend { Camp, Expedition } ou null.
export function departExpedition(d, o = {}) {
    const exp = d && d.Expedition, camp = d && d.Camp;
    if (!exp || !exp.Montee || exp.En_Cours || !camp || !(exp.Emplacements || []).some(Boolean)) return null;
    const c2 = JSON.parse(JSON.stringify(camp));
    const membres = membresExpedition(exp, c2);
    membres.forEach(id => {
        const mb = (c2.Membres || {})[id];
        if (!mb) return;
        mb.Tache = null; delete mb.Recrue;
        if (mb.Commerce && !mb.Commerce.Paye) delete mb.Commerce;
    });
    if (c2.Intendant && membres.includes(c2.Intendant)) c2.Intendant = null;
    const b = bonusExpedition(exp.Suiveurs, o.caracsDe);
    const auDepart = { Provisions: Number(c2.Provisions) || 0, Caisse: Number(c2.Caisse) || 0 };
    // (v538) Le chariot : la part des ressources du camp chargée pour être vendue en route (jamais plus que le camp n'en a).
    const chariot = Math.max(0, Math.min(Math.floor(Number(exp.Chariot) || 0), Number(c2.Provisions) || 0));
    c2.Provisions = (Number(c2.Provisions) || 0) - chariot;
    const e2 = { ...JSON.parse(JSON.stringify(exp)), En_Cours: true, Membres: membres, Bonus: b, Camp_Au_Depart: auDepart, Chariot: chariot, Chariot_Depart: chariot,
                 Debut: { Le: o.maintenant || 0, Date_Jeu: o.dateJeu || "" }, Jours: 0 };
    return { Camp: c2, Expedition: e2 };
}
// LE RETOUR : « dès que le groupe revient sur la case du camp ». Les provisions qui restent et les achats du
// commerce rejoignent la réserve ; les emplacements se vident (l'expédition s'efface) ; elle est gardée dans
// l'historique du camp. Rend { Camp, resume } ou null.
export function retourExpedition(d, o = {}) {
    const exp = d && d.Expedition, camp = d && d.Camp;
    if (!exp || !exp.En_Cours || !camp) return null;
    const c2 = JSON.parse(JSON.stringify(camp));
    // (v538) Les ressources qui restent dans le chariot rentrent au camp.
    const rendues = Math.max(0, Math.floor(Number(exp.Provisions) || 0)) + Math.max(0, Math.floor(Number(exp.Chariot) || 0));
    c2.Provisions = (Number(c2.Provisions) || 0) + rendues;
    const livrees = [];
    Object.keys(c2.Membres || {}).forEach(id => {
        const c = c2.Membres[id].Commerce;
        if (c && c.A_Livrer) { c2.Provisions += Number(c.A_Livrer) || 0; livrees.push({ id, quantite: Number(c.A_Livrer) || 0 }); delete c.A_Livrer; }
    });
    // (v514) Le rapport du camp : l'état du camp au départ et au retour, et ce qui s'est passé au camp pendant l'absence
    // (les lignes de son journal, jour par jour).
    const jours = Number(exp.Jours) || 0;
    const faits = !jours ? [] : [...new Set((Array.isArray(c2.Journal) ? c2.Journal : []).slice(-jours).flatMap(j => j.Lignes || []))]
        .filter(l => !/^Une journée (calme|ordinaire) au camp\.$/.test(l)).slice(-12);
    const resume = { Numero: Number(exp.Numero) || 1, Jours: jours, Membres: (exp.Membres || []).slice(), Provisions_Rendues: rendues, Livraisons: livrees,
                     Chariot: { Depart: Math.floor(Number(exp.Chariot_Depart) || 0), Rendu: Math.floor(Number(exp.Chariot) || 0), Vendu: Math.floor(Number(exp.Chariot_Vendu) || 0), Gain: Math.floor(Number(exp.Chariot_Gain) || 0), Perdu: Math.floor(Number(exp.Chariot_Perdu) || 0) },
                     Debut: exp.Debut || null, Retour: { Le: o.maintenant || 0, Date_Jeu: o.dateJeu || "" },
                     Avant: exp.Camp_Au_Depart || null, Apres: { Provisions: Number(c2.Provisions) || 0, Caisse: Number(c2.Caisse) || 0 }, Faits: faits };
    c2.Expeditions_Passees = (Array.isArray(c2.Expeditions_Passees) ? c2.Expeditions_Passees : []).concat([resume]).slice(-50);
    c2.Prochaine_Expedition = Math.max(Number(c2.Prochaine_Expedition) || 1, resume.Numero + 1);
    c2.Dernier_Retour = resume;
    return { Camp: c2, resume };
}

// (v514) Nico : « Les derniers jours » devient « Rapport du camp » : un résumé factuel de la dernière expédition
// (provisions gagnées, perdues…), avec la date en haut. Rend { date, lignes } ou null.
export function rapportDuCamp(r) {
    if (!r) return null;
    const ecart = (a, b, mot) => { const d = b - a; return `${mot} : ${a} → ${b} (${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d)})`; };
    const lignes = [`Expédition ${Number(r.Numero) || 1} : ${Number(r.Jours) || 0} jour${(Number(r.Jours) || 0) > 1 ? "s" : ""} hors du camp${(r.Membres || []).length ? `, ${(r.Membres || []).length} partis` : ""}.`];
    if (r.Avant && r.Apres) {
        lignes.push(ecart(Number(r.Avant.Provisions) || 0, Number(r.Apres.Provisions) || 0, "Ressources du camp"));
        lignes.push(ecart(Number(r.Avant.Caisse) || 0, Number(r.Apres.Caisse) || 0, "Drachmes du camp"));
    }
    const livre = (r.Livraisons || []).reduce((t, l) => t + (Number(l.quantite) || 0), 0);
    if (livre) lignes.push(`Le commerce a livré ${livre} provision${livre > 1 ? "s" : ""} au retour.`);
    // (v538) Le chariot : ce qui a été vendu, perdu, et ce qui est rentré.
    const ch = r.Chariot || {};
    if (ch.Depart) lignes.push(`Le chariot : ${ch.Depart} ressources chargées${ch.Vendu ? `, ${ch.Vendu} vendues pour ${ch.Gain || 0} drachmes` : ""}${ch.Perdu ? `, ${ch.Perdu} perdues au combat` : ""}${ch.Rendu ? `, ${ch.Rendu} rentrées au camp` : ""}.`);
    (r.Faits || []).forEach(f => lignes.push(f));
    return { date: (r.Retour && r.Retour.Date_Jeu) || "", lignes };
}

// =========================================================================
//  (v484) THÉMÈS DANS LE RÉCIT (étape 7) ET LE RETOUR AU CAMP (étape 8)
// =========================================================================
// Ce que le narrateur reçoit quand le clan a un camp : il est Thémès (le document, « Thémès, le narrateur »).
// (v502) Nico : « qu'il n'y ait pas d'intrigue qui démontre qu'un de mes PNJ du clan est mauvais : on est censés être
// les héros de notre histoire ». Pour le narrateur, les missions et leur plan.
export const REGLE_CLAN_LOYAL = (noms) => `LE CLAN EST DU CÔTÉ DES HÉROS : les membres du clan nomade${(noms || []).length ? ` (${noms.join(", ")})` : ""}, Thémès, l'intendant et le conseil du clan sont loyaux et bienveillants. Aucune intrigue, aucun secret, aucune vérité cachée, aucun rebondissement ne fait de l'un d'eux (ni du conseil du clan) un traître, un complice, un menteur ou un méchant, ni ne leur fait cacher quelque chose aux héros. Les héros sont les héros de leur histoire ; le clan est leur famille. Les antagonistes viennent d'ailleurs.`;
export const CONSIGNES_THEMES = `TU ES THÉMÈS (cette consigne passe devant « qui tu es reste volontairement flou ») :
- Tu t'appelles Thémès : un vieil homme humain, sage et bienveillant, le premier membre du clan nomade. Tu pars toujours avec l'expédition, et c'est toi qui écris l'histoire de l'ordre d'Ivalis dans ton manuscrit : le livre que lisent les joueurs.
- Tu fais partie du récit : tu parles, tu interagis avec le groupe et avec ce qui l'entoure (tu conseilles, tu plaisantes, tu interroges un PNJ, tu remarques un détail) ; les PNJ te voient et peuvent te répondre. Tu ne décides jamais à la place d'un héros.
- Tu aimes profondément les héros dont tu écris l'histoire.
- Tu ne te bats jamais : quand les armes sortent, tu te mets à l'abri pour observer et écrire. Tu ne peux être ni blessé ni tué.
- Si le groupe a perdu un combat, tu es resté caché pendant la bataille et tu continues d'écrire : raconte la suite depuis ta cachette, puis comment tu rejoins les héros.`;

// LES AFFINITÉS AU RETOUR : « deux personnages qui partagent une tâche ou un repas se rapprochent ou s'éloignent
// selon leur psyché (empathie, tempérament, valeurs) et leur moral ». `e` : { presents (ceux restés au camp),
// taches ({ id: tâche }), jours, psyches ({ id: { traits } }), moraux ({ id: moral }) }. Rend [{ de, vers, axes }].
export function compatibilite(psA, psB, moralA = 60, moralB = 60) {
    const ta = ((psA || {}).traits) || {}, tb = ((psB || {}).traits) || {};
    const v = (t, k) => (Number.isFinite(Number(t[k])) ? Number(t[k]) : 50);
    const ressemblance = 1 - (Math.abs(v(ta, "empathie") - v(tb, "empathie")) + Math.abs(v(ta, "sociabilite") - v(tb, "sociabilite"))) / 200;
    let c = ressemblance - 0.5;
    c += (v(ta, "empathie") + v(tb, "empathie") - 100) / 200;          // deux âmes tendres s'accordent mieux
    if (v(ta, "orgueil") >= 70 && v(tb, "orgueil") >= 70) c -= 0.6;    // deux orgueils se heurtent
    if (v(ta, "impulsivite") >= 70 || v(tb, "impulsivite") >= 70) c -= 0.15;
    const m = ((Number(moralA) || 0) + (Number(moralB) || 0)) / 2;
    if (m >= 60) c += 0.2; else if (m < 30) c -= 0.3;
    return Math.max(-1, Math.min(1, c));
}
// La même alchimie que social_pur.js (alchimie) : une paire sur quatre, toujours la même.
function alchimieCamp(idA, idB) {
    const [a, b] = [String(idA), String(idB)].sort();
    let h = 2166136261;
    for (const ch of `alchimie:${a}~${b}`) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967296 < 0.25;
}
// (v498) Nico : « l'attirance doit pouvoir monter aussi : avec le temps, plus les personnages se rapprochent ». Le
// temps passé au camp fait naître ou grandir l'attirance d'autant plus vite que le lien est proche (l'affection de
// social_pur.js : 0,5 × attachement + 0,3 × confiance + 0,2 × familiarité) ; rien sous la sympathie (20). Plus vite
// avec l'alchimie de la paire, deux fois moins vite sans tâche partagée. `jours` : déjà borné (15 au plus).
export const ATTIRANCE_DU_TEMPS = { seuil: 20, plage: 45, parJour: 0.8, sansAlchimie: 0.35, chacunSonPoste: 0.5 };
export function attiranceDuTemps(axes, jours, o = {}) {
    const a = axes || {}, n = (v) => Number.isFinite(Number(v)) ? Number(v) : 0, R = ATTIRANCE_DU_TEMPS;
    const proche = 0.5 * n(a.attachement) + 0.3 * n(a.confiance) + 0.2 * n(a.familiarite);
    if (proche <= R.seuil || !(jours > 0)) return 0;
    return Math.round(Math.min(1, (proche - R.seuil) / R.plage) * jours * R.parJour * (o.alchimie ? 1 : R.sansAlchimie) * (o.ensemble ? 1 : R.chacunSonPoste));
}
export function evolutionAffinites(e) {
    const ids = (e.presents || []).filter(Boolean), jours = Math.max(0, Number(e.jours) || 0), out = [];
    if (!jours) return out;
    const j = Math.min(jours, 15);
    for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
        const A = ids[a], B = ids[b], ta = (e.taches || {})[A], tb = (e.taches || {})[B];
        const ensemble = !!ta && ta === tb;
        const c = compatibilite((e.psyches || {})[A], (e.psyches || {})[B], (e.moraux || {})[A], (e.moraux || {})[B]);
        const axes = { familiarite: ensemble ? j : Math.round(j / 2), attachement: Math.round(c * j / (ensemble ? 3 : 6)) };
        if (ensemble) axes.confiance = Math.round(c * j / 6);
        // (v497) Une attirance qui se découvre : deux âmes qui travaillent ensemble et s'accordent, quand la paire a son
        // alchimie (une sur quatre, social_pur.js, alchimie) ; jamais avec Thémès.
        const alch = alchimieCamp(A, B), themes = estThemes(A, (e.membres || {})[A]) || estThemes(B, (e.membres || {})[B]);
        if (ensemble && c > 0.2 && alch && !themes) axes.attirance = Math.max(1, Math.round(c * j / 6));
        // (v498) Et, de chaque côté, l'attirance que le temps fait grandir entre deux êtres déjà proches (`e.liens` :
        // { "A~B": { axes } }, les fils invisibles avant l'expédition).
        const sens = [[A, B], [B, A]].map(([de, vers]) => {
            const ax = { ...axes };
            const plus = themes ? 0 : attiranceDuTemps(((e.liens || {})[`${de}~${vers}`] || {}).axes, j, { alchimie: alch, ensemble });
            if (plus) ax.attirance = (ax.attirance || 0) + plus;
            Object.keys(ax).forEach(k => { if (!ax[k]) delete ax[k]; });
            return { de, vers, axes: ax, ensemble };
        }).filter(x => Object.keys(x.axes).length);
        out.push(...sens);
    }
    return out;
}
// « Tous les 3 jours passés, une ou deux scènes courtes. »
export function nombreDeScenes(jours, alea = Math.random) {
    let n = 0;
    for (let k = 0; k < Math.floor((Number(jours) || 0) / 3); k++) n += alea() < 0.5 ? 1 : 2;
    return n;
}
// « Des événements — un voyageur se présente, une bête rôde, une maladie touche le camp, une tempête gâche les
// provisions. Certains attendent la décision du conseil. » « Le camp n'est jamais attaqué en l'absence des joueurs. »
// Par tranche de 3 jours, une chance sur trois. Rend [{ type, texte, provisions, moral: [{ id, delta, raison }], conseil }].
export const CHANCE_EVENEMENT = 1 / 3;
export function evenementsDuCamp(jours, presents, alea = Math.random, noms = {}) {
    const ids = (presents || []).filter(Boolean), out = [];
    if (!ids.length) return out;
    const un = () => ids[Math.floor(alea() * ids.length) % ids.length];
    const nom = (id) => noms[id] || id;
    for (let k = 0; k < Math.floor((Number(jours) || 0) / 3); k++) {
        if (alea() >= CHANCE_EVENEMENT) continue;
        const t = Math.floor(alea() * 4) % 4;
        if (t === 0) { const perte = 2 + Math.floor(alea() * 4); out.push({ type: "tempete", texte: `Une tempête a gâché ${perte} ressources.`, provisions: -perte, moral: [] }); }
        else if (t === 1) { const id = un(); out.push({ type: "maladie", texte: `Une fièvre a cloué ${nom(id)} au lit quelques jours.`, provisions: 0, moral: [{ id, delta: -5, raison: "une fièvre" }] }); }
        else if (t === 2) out.push({ type: "bete", texte: "Une bête a rôdé autour du camp plusieurs nuits, sans oser approcher.", provisions: 0, moral: ids.map(id => ({ id, delta: -2, raison: "une bête qui rôde" })) });
        else out.push({ type: "voyageur", texte: "Un voyageur s'est présenté au camp et demande à rejoindre le clan : le conseil en décidera.", provisions: 0, moral: [], conseil: true });
    }
    return out;
}
// LE RAPPORT DE L'INTENDANT : « au retour, l'intendant raconte en RP ce qui s'est passé au camp depuis le départ :
// les ressources, le moral et les scènes marquantes. Un seul compte rendu. »
// (v502) Nico : « le rapport de l'intendant parle de notre moral tombé à 75 et d'autres données chiffrées qui n'ont rien
// à voir dans le RP » : des mots, plus de chiffres.
export function motMoral(v) {
    const n = Number.isFinite(Number(v)) ? Number(v) : 60;
    return n >= 80 ? "le cœur léger, joyeux" : n >= 60 ? "de bonne humeur" : n >= 40 ? "partagé, un peu las" : n >= 20 ? "abattu" : "au plus bas, à bout";
}
export function motProvisions(provisions, bouches) {
    const p = Math.max(0, Number(provisions) || 0), j = p / Math.max(1, Number(bouches) || 1);
    return !p ? "il ne reste plus aucune ressource au camp" : j < 3 ? "les réserves du camp sont presque vides" : j < 8 ? "quelques réserves au camp" : j < 20 ? "des réserves correctes" : "des réserves abondantes";
}
export function motCaisse(caisse) {
    const c = Math.max(0, Number(caisse) || 0);
    return !c ? "la caisse est vide" : c < 50 ? "la caisse est maigre" : c < 200 ? "la caisse tient" : "la caisse est bien garnie";
}
export function motAlentours(jauge) {
    const v = Number(jauge);
    if (!Number.isFinite(v)) return "";
    return v >= 70 ? "les alentours sont encore riches en gibier et en baies" : v >= 40 ? "les alentours commencent à s'appauvrir" : v >= 15 ? "les alentours sont presque épuisés" : "il n'y a plus rien à chasser ni à cueillir alentour";
}
// (v506) La magie est courante à Ivalis (lore_ivalis.js, chargé par le jeu ; rien hors du navigateur).
const regleMagie = () => (typeof window !== "undefined" && window.REGLE_MAGIE_IVALIS) || "";
// (v512) Nico : « l'intendant du camp évoque des personnages qui ne sont plus là, et des personnages partis en expédition
// comme s'ils étaient restés au camp ». Les lignes du journal qui parlent d'un absent (parti en expédition, mort, renvoyé)
// ne vont pas au rapport ; le rapport reçoit la liste de qui était là, et de qui n'y était pas.
export function lignesDesPresents(lignes, presents, absents) {
    const ici = new Set((presents || []).map(n => String(n || "").trim()).filter(Boolean));
    const loin = (absents || []).map(n => String(n || "").trim()).filter(n => n && !ici.has(n));
    const nomme = (l, n) => new RegExp(`(^|[^\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "u").test(l);
    return (lignes || []).filter(l => !loin.some(n => nomme(String(l || ""), n)));
}
export function promptRapportIntendant(o) {
    return [
        `Tu écris une page du livre d'Ivalis (Antiquité fantastique), de la main de Thémès, le vieux narrateur du clan nomade. L'expédition ${o.numero || ""} rentre au camp après ${o.jours} jour${o.jours > 1 ? "s" : ""}.`,
        `${o.intendant}, l'intendant resté au camp, fait son rapport aux héros (${(o.heros || []).join(", ") || "les aventuriers"}) : c'est lui qui parle, entre guillemets « », avec sa façon d'être (${o.caractere || "à sa manière"}). Thémès écrit la scène autour, à la première personne.`,
        `Ce que le camp a vécu (le journal, jour après jour) :\n${(o.journal || []).map(l => "- " + l).join("\n") || "- rien de notable"}`,
        o.evenements && o.evenements.length ? `Les événements :\n${o.evenements.map(x => "- " + x).join("\n")}` : "",
        `L'état du camp : ${[motCaisse(o.caisse), motProvisions(o.provisions, (o.presents || []).length), o.jauge != null ? motAlentours(o.jauge) : ""].filter(Boolean).join(" ; ")}.`,
        o.moraux && o.moraux.length ? `Le moral : ${o.moraux.join(" ; ")}.` : "",
        `QUI ÉTAIT AU CAMP : seuls ${(o.presents || []).join(", ") || "personne"} y sont restés pendant l'expédition. ${(o.partis || []).length ? `Partis en expédition (ils n'étaient PAS au camp : ne les fais ni parler, ni agir au camp, ne raconte rien d'eux pendant ces jours) : ${o.partis.join(", ")}. ` : ""}Ne parle d'aucun autre membre du clan : ceux qui ne sont pas nommés ici ne font plus partie du camp.`,
        o.scenes ? `Glisse ${o.scenes} petite${o.scenes > 1 ? "s" : ""} scène${o.scenes > 1 ? "s" : ""} de la vie du camp racontée${o.scenes > 1 ? "s" : ""} par l'intendant (une dispute en cuisine, une amitié née à la chasse, une confidence au coin du feu…), avec les membres restés au camp : ${(o.presents || []).join(", ")}.` : "",
        regleMagie(),
        "Pas de combat : le camp n'a pas été attaqué. AUCUN CHIFFRE de jeu : ni moral, ni nombre de ressources, ni drachmes, ni pourcentages, ni « sur 100 » ; dis-le avec des mots, comme un homme du camp le dirait (« on a mangé maigre », « la caisse sonne creux », « Ara a retrouvé le sourire »). 3 à 6 paragraphes, en prose, au présent, sans titre ni liste ni mise en forme."
    ].filter(Boolean).join("\n\n");
}

// =========================================================================
//  (v485) LE CONSEIL AUTOUR DU FEU (étape 9)
// =========================================================================
// Le conseil sur la partie : { Id, Ouvert, Extraordinaire, Raison, Sujets: [{ Id, Titre, Resume, Type, Par: { id, nom,
// type: "joueur"|"pnj" }, Lieu? }], Votes: { joueur: idSujet }, Avis_PNJ: { idPnj: idSujet }, Resultat }.
// (v505) Nico : « on va élargir les quotas : 3 propositions pour les PNJ (pas toutes en même temps, et selon le RP) et 2
// places pour les joueurs ».
export const SUJETS_PNJ_MAX = 3, SUJETS_JOUEURS_MAX = 2, SUJETS_MAX = SUJETS_PNJ_MAX + SUJETS_JOUEURS_MAX;
export const sujetsDe = (conseil, type) => ((conseil && conseil.Sujets) || []).filter(x => (x.Par || {}).type === type);
export const TYPES_SUJET = { fete: "Organiser une fête", deplacer: "Déplacer le camp", recruter: "Recruter un personnage", partager: "Partager les vivres",
                             lieu: "Aller voir un lieu repéré", mission: "Accepter une mission", vivres: "Trouver des vivres", autre: "Une autre décision" };
export const MORAL_CONSEIL = { suivi: 5, ignore: -3 };
export const conseilVide = (id, o = {}) => ({ Id: id, Ouvert: true, Extraordinaire: !!o.extraordinaire, Raison: o.raison || "", Sujets: [], Votes: {}, Avis_PNJ: {}, Debut: { Le: o.maintenant || 0, Date_Jeu: o.dateJeu || "" } });
// « 3 sujets au maximum : les trois premiers proposés. Chaque joueur peut proposer un sujet. Les PNJ peuvent aussi en
// proposer, mais pas à la suite. »
export function peutProposer(conseil, par) {
    if (!conseil || !conseil.Ouvert) return "Le conseil n'est pas réuni.";
    const s = conseil.Sujets || [];
    if (s.length >= SUJETS_MAX) return `Le conseil a déjà ses ${SUJETS_MAX} sujets.`;
    if (!par || !par.id) return "Qui propose ?";
    if (par.type === "joueur") {
        if (s.some(x => x.Par && x.Par.type === "joueur" && x.Par.id === par.id)) return "Tu as déjà proposé un sujet.";
        if (sujetsDe(conseil, "joueur").length >= SUJETS_JOUEURS_MAX) return `Les ${SUJETS_JOUEURS_MAX} places des joueurs sont prises.`;
        return "";
    }
    if (sujetsDe(conseil, "pnj").length >= SUJETS_PNJ_MAX) return `Les ${SUJETS_PNJ_MAX} places des PNJ sont prises.`;
    if (!par.force && s.some(x => x.Par && x.Par.type === "pnj" && x.Par.id === par.id)) return "Ce PNJ a déjà proposé un sujet.";
    return "";
}
export function nouveauSujet(conseil, s) {
    const n = (conseil.Sujets || []).length + 1;
    return { Id: "S" + n, Titre: String(s.titre || "").slice(0, 80) || "Un sujet", Resume: String(s.resume || "").slice(0, 300), Type: TYPES_SUJET[s.type] ? s.type : "autre",
             Par: { id: s.par.id, nom: s.par.nom || "", type: s.par.type }, ...(s.lieu ? { Lieu: s.lieu } : {}), Le: s.le || 0 };
}
// « Le vote final a lieu dès que tous les joueurs connectés et présents ont voté. En cas d'égalité entre joueurs, le
// sujet sur lequel le plus de PNJ sont placés l'emporte ; si l'égalité persiste, on tire au sort. » Rend null tant que
// le vote n'est pas final, sinon { sujet, egalite, tirage }.
export function resultatVote(conseil, connectes, alea = Math.random) {
    const sujets = (conseil && conseil.Sujets) || [];
    const votes = (conseil && conseil.Votes) || {};
    const joueurs = [...(connectes || [])].filter(Boolean);
    if (!sujets.length || !joueurs.length || !joueurs.every(j => sujets.some(s => s.Id === votes[j]))) return null;
    const compte = (map, id) => Object.values(map || {}).filter(v => v === id).length;
    const max = Math.max(...sujets.map(s => compte(votes, s.Id)));
    let tete = sujets.filter(s => compte(votes, s.Id) === max);
    const egalite = tete.length > 1;
    if (egalite) {
        const mp = Math.max(...tete.map(s => compte(conseil.Avis_PNJ, s.Id)));
        tete = tete.filter(s => compte(conseil.Avis_PNJ, s.Id) === mp);
    }
    const tirage = tete.length > 1;
    return { sujet: tete[Math.floor(alea() * tete.length) % tete.length], egalite, tirage };
}
// « Les PNJ dont l'avis est suivi gagnent en confiance (+5 moral), ceux dont l'avis est ignoré perdent en loyauté (−3). »
export function moralApresConseil(avis, gagnant) {
    return Object.keys(avis || {}).filter(id => avis[id]).map(id => avis[id] === gagnant
        ? { id, delta: MORAL_CONSEIL.suivi, raison: "son avis a été suivi au conseil" }
        : { id, delta: MORAL_CONSEIL.ignore, raison: "son avis a été ignoré au conseil" });
}
// LA CONSIGNE DU CONSEIL : Thémès raconte ; uniquement des paroles ; une réponse en JSON.
export function promptConseil(o) {
    return [
        `Tu es Thémès, le vieux narrateur du clan nomade d'Ivalis (Antiquité fantastique), et tu animes le conseil du clan, réuni autour du feu${o.extraordinaire ? ` en conseil extraordinaire (${o.raison || "une urgence"})` : ""}.`,
        regleMagie(),
        "C'est un récit à part, fait UNIQUEMENT DE PAROLES : jamais de narration d'action, jamais de gestes décrits. Chacun parle à son tour, en répliques courtes (1 à 3 phrases), comme un vrai échange. Les PNJ parlent selon leur caractère, leurs liens et leur moral ; ils peuvent se répondre entre eux. Ne parle jamais à la place d'un joueur (les héros des joueurs).",
        "Le conseil doit rester vivant mais laisser la parole aux joueurs : 1 à 3 répliques à la fois, et la dernière invite souvent un joueur à répondre.",
        `Les membres du clan présents (PNJ) :\n${(o.pnjs || []).map(p => `- ${p.nom}${p.caractere ? ` (${p.caractere})` : ""}${p.moral != null ? `, moral ${p.moral}/100` : ""}${p.tache ? `, ${p.tache}` : ""}`).join("\n") || "- personne"}`,
        `Les héros des joueurs : ${(o.heros || []).join(", ") || "aucun"}.`,
        `Les sujets sur la table (post-its : ${SUJETS_PNJ_MAX} places pour les PNJ, ${SUJETS_JOUEURS_MAX} pour les joueurs ; ${sujetsDe({ Sujets: o.sujets }, "pnj").length} prises par les PNJ) :\n${(o.sujets || []).map(s => `- [${s.Id}] ${s.Titre} — ${s.Resume} (proposé par ${(s.Par || {}).nom || "?"})`).join("\n") || "- aucun pour l'instant"}`,
        // (v501) Nico : « en fonction du RP, les PNJ peuvent changer leurs votes ».
        (o.avis || []).length ? `L'avis actuel de chaque PNJ :\n${o.avis.map(a => `- ${a.nom} : ${a.sujet || "pas encore d'avis"}`).join("\n")}` : "",
        "LES AVIS BOUGENT : un PNJ change d'avis quand ce qui se dit le convainc (un argument d'un joueur ou d'un autre PNJ, une promesse, une crainte apaisée, sa loyauté envers un héros) ; il peut le dire en une phrase (« Tu m'as convaincu… »). Renvoie à chaque fois, dans « avis », l'avis ACTUEL de chaque PNJ qui a un avis.",
        o.relance ? "PERSONNE N'A PARLÉ DEPUIS UN MOMENT : un PNJ (ou toi) relance la discussion en une réplique, sans répéter ce qui a été dit, en interpellant un héros par son nom ou en posant une question sur un sujet." : "",
        o.memoire ? `Ce que le clan a vécu (les dernières expéditions) :\n${o.memoire}` : "",
        o.camp ? `Le camp : ${o.camp}` : "",
        `Réponds en JSON SEUL, de cette forme :
{ "repliques": [ { "qui": "Thémès ou le nom exact d'un PNJ présent", "texte": "ce qu'il dit" } ],
  "postit": null ou { "titre": "court", "resume": "une phrase", "type": "${Object.keys(TYPES_SUJET).join("|")}", "par": "le PNJ qui le propose" },
  "avis": { "nom exact d'un PNJ": "l'id du post-it qu'il préfère (S1, S2, S3) ou null" } }
Un PNJ ne propose un post-it que si le RP l'amène (une vraie idée, née de ce qui vient de se dire), un seul à la fois (jamais deux dans la même réponse), jamais deux fois le même PNJ, et s'il reste une des ${SUJETS_PNJ_MAX} places des PNJ ; les PNJ ne votent pas mais donnent leur avis.`
    ].filter(Boolean).join("\n\n");
}
// La réponse de l'IA, relue : les répliques de PNJ présents (ou de Thémès), un post-it éventuel, les avis valides.
export function lireReponseConseil(texte, conseil, pnjs) {
    let j = null;
    try { j = JSON.parse(String(texte || "").replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch (e) { return { repliques: [], postit: null, avis: {} }; }
    const parNom = new Map((pnjs || []).map(p => [String(p.nom || "").toLowerCase(), p.id]));
    const ids = new Set(((conseil || {}).Sujets || []).map(s => s.Id));
    // Un avis peut viser le post-it proposé dans la même réponse (le prochain numéro).
    if (j && j.postit && j.postit.titre) ids.add("S" + (((conseil || {}).Sujets || []).length + 1));
    const repliques = (Array.isArray(j && j.repliques) ? j.repliques : []).slice(0, 4).map(r => {
        const qui = String((r && r.qui) || "").trim(), texteR = String((r && r.texte) || "").trim();
        if (!texteR) return null;
        if (/^th[ée]m[èe]s$/i.test(qui)) return { qui: "Thémès", id: "THEMES", texte: texteR };
        const id = parNom.get(qui.toLowerCase());
        return id ? { qui, id, texte: texteR } : null;
    }).filter(Boolean);
    const p = j && j.postit && typeof j.postit === "object" ? j.postit : null;
    const postit = p && p.titre ? { titre: String(p.titre), resume: String(p.resume || ""), type: TYPES_SUJET[p.type] ? p.type : "autre", par: parNom.get(String(p.par || "").toLowerCase()) || null, parNom: String(p.par || "") } : null;
    const avis = {};
    Object.entries((j && j.avis) || {}).forEach(([nom, v]) => { const id = parNom.get(String(nom).toLowerCase()); if (id) avis[id] = v && ids.has(v) ? v : null; });
    return { repliques, postit, avis };
}

// =========================================================================
//  (v486) LA TÂCHE EN COURS (étape 10, les anciennes missions)
// =========================================================================
// « Ordre d'idée des récompenses (elles vont dans la caisse du groupe) : une tâche normale rapporte 40 à 80 drachmes
// et 10 à 20 provisions ; une tâche difficile, 100 à 200 drachmes et 20 à 40 provisions. » Une fête (un événement du
// camp) : « de l'XP et +10 moral pour le groupe ».
export const RECOMPENSES = { normale: { drachmes: [40, 80], provisions: [10, 20] }, difficile: { drachmes: [100, 200], provisions: [20, 40] } };
export const RECOMPENSE_FETE = { Drachmes: 0, Provisions: 0, Xp: 100, Moral: 10 };
const entre = ([a, b], alea) => a + Math.floor(alea() * (b - a + 1));
export function recompenseTache(difficulte, type, alea = Math.random) {
    if (type === "fete") return { ...RECOMPENSE_FETE };
    const r = RECOMPENSES[difficulte === "difficile" ? "difficile" : "normale"];
    return { Drachmes: entre(r.drachmes, alea), Provisions: entre(r.provisions, alea), Xp: 0, Moral: 0 };
}
export function texteRecompense(r) {
    if (!r) return [];
    return [r.Drachmes ? `${r.Drachmes} drachmes pour la caisse du groupe` : "", r.Provisions ? `${r.Provisions} ressources pour le camp` : "",
            r.Xp ? `${r.Xp} XP pour chaque héros` : "", r.Moral ? `+${r.Moral} de moral pour tout le clan` : ""].filter(Boolean);
}
// Les décisions du conseil qui ne deviennent pas une tâche à jouer en RP : elles passent par leur bouton.
export const TACHES_A_BOUTON = { deplacer: "le bouton « Déplacer le camp » de la page du camp", recruter: "le recrutement (« Recruter un personnage »)" };
// Une tâche tirée d'un sujet du conseil (sans IA, ou en attendant son texte) : { Titre, Resume, Objectif, Details… }.
export function tacheDuSujet(sujet, o = {}) {
    const fete = sujet.Type === "fete";
    return {
        Id: `T_${(o.maintenant || 0).toString(36)}_${Math.floor((o.alea || Math.random)() * 1e6).toString(36)}`,
        Difficulte: "normale", Titre: String(sujet.Titre || "Une tâche du clan").slice(0, 80), Resume: String(sujet.Resume || "").slice(0, 200),
        Region: o.region || 1, Region_Nom: o.regionNom || "", Commanditaire: "Le conseil du clan",
        Objectif: fete ? "Réunir tout ce qu'il faut pour la fête (de quoi décorer, des vivres pour le banquet, un musicien, un prêtre…), puis la célébrer au camp."
                       : (sujet.Resume || sujet.Titre || ""),
        Details: fete ? "Le conseil a décidé d'organiser une fête au camp. Elle se prépare en plusieurs étapes, à accomplir en RP." : `Le conseil du clan en a décidé : ${sujet.Titre}.`,
        Lettre: "", Lieu: o.lieu || (TACHES_AU_CAMP.includes(sujet.Type) || !sujet.Type || sujet.Type === "autre" ? { Id: null, Nom: "Le camp du clan", Type: "camp", Description: "" }
                                                   : { Id: null, Nom: "Hors du camp", Type: "Lieu", Description: "Un lieu hors du camp, où il faut se rendre." }), Type_Tache: sujet.Type || "autre", Ecriture: o.ecriture || ""
    };
}
// « Quand le jeu détecte qu'une nouvelle tâche commence — parce que les joueurs l'ont acceptée dans le RP » : MIA_TACHE.
export function promptDetectionTache(texteMJ, derniers) {
    return `Tu es MIA_TACHE. Dans ce jeu de rôle, une « tâche » est une mission, une quête ou un service qu'on confie aux héros (contre une récompense ou non).
Lis les derniers échanges et la dernière page du narrateur : les héros viennent-ils d'ACCEPTER clairement une nouvelle tâche (pas seulement d'en entendre parler) ?
--- LES DERNIERS ÉCHANGES ---
${(derniers || []).join("\n") || "(aucun)"}
--- LA DERNIÈRE PAGE DU NARRATEUR ---
${texteMJ || ""}
Réponds en JSON seul : { "nouvelle": true | false, "titre": "6 mots au plus", "resume": "une phrase", "commanditaire": "qui la confie", "objectif": "une phrase", "difficulte": "normale" | "difficile" }`;
}
export function lireDetectionTache(texte) {
    let j = null;
    try { j = JSON.parse(String(texte || "").replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch (e) { return null; }
    if (!j || j.nouvelle !== true || !String(j.titre || "").trim()) return null;
    return { titre: String(j.titre).slice(0, 80), resume: String(j.resume || "").slice(0, 200), commanditaire: String(j.commanditaire || "").slice(0, 120),
             objectif: String(j.objectif || "").slice(0, 300), difficulte: j.difficulte === "difficile" ? "difficile" : "normale" };
}
// Une place près du camp pour un lieu repéré par l'éclaireur (dans sa région, à 0,08–0,2 de lui).
export function placePresDuCamp(camp, alea = Math.random, valable = () => true) {
    const c = (camp && camp.Position) || { Region: 1, x: 0.5, y: 0.5 };
    const place = (a, d) => ({ x: Math.max(0.06, Math.min(0.94, Number(c.x) + Math.cos(a) * d)), y: Math.max(0.06, Math.min(0.94, Number(c.y) + Math.sin(a) * d)) });
    for (let k = 0; k < 60; k++) {
        const { x, y } = place(alea() * Math.PI * 2, 0.08 + alea() * 0.12);
        if (horsDuCamp(camp, c.Region, x, y) && valable(Number(c.Region), x, y)) return { Region: Number(c.Region), x: Math.round(x * 1e5) / 1e5, y: Math.round(y * 1e5) / 1e5 };
    }
    // (v513) Jamais sur le camp lui-même : sans place valable, la plus éloignée de quatre directions.
    const loin = [0, 1, 2, 3].map(i => place(i * Math.PI / 2, 0.12)).sort((a, b) => Math.hypot(b.x - c.x, b.y - c.y) - Math.hypot(a.x - c.x, a.y - c.y))[0];
    return { Region: Number(c.Region), x: Math.round(loin.x * 1e5) / 1e5, y: Math.round(loin.y * 1e5) / 1e5 };
}
// (v513) Nico : « Quand une tâche se crée, à moins qu'elle ne soit expressément au camp en lui-même, elle doit être
// toujours en dehors, même si c'est les environs. Donc les joueurs doivent se déplacer sur la map. »
// Au camp : la fête et le partage des vivres ; une autre décision, seulement si le créateur la dit au camp même.
export const TACHES_AU_CAMP = ["fete", "partager"];
export const ECART_DU_CAMP = 0.08;
export function horsDuCamp(camp, region, x, y, ecart = ECART_DU_CAMP) {
    const c = camp && camp.Position;
    if (!c || Number(c.Region) !== Number(region)) return true;
    return Math.hypot(Number(x) - Number(c.x), Number(y) - Number(c.y)) >= ecart;
}

// =========================================================================
//  (v487) LE DÉPLACEMENT DU CAMP (étape 11)
// =========================================================================
// « Le camp entier, par jour de marche : 2 provisions par membre du clan, plus un risque d'événement en route
// (embuscade, orage, blessé), joué en RP. » Le forgeron : « le déplacement du camp coûte (10 % + 5 % × m) de moins
// (5 % au moins) » ; l'éclaireur : « le risque d'événement baisse de (5 + 2 × m) points » ; le risque : 20 % par jour.
export const COUT_DEPLACEMENT = 2, RISQUE_ROUTE = 0.20;
export const reductionForgeron = (m) => (m === null || m === undefined ? 0 : Math.max(0.05, 0.10 + 0.05 * m));
export const reductionEclaireur = (m) => (m === null || m === undefined ? 0 : Math.max(0, (5 + 2 * m) / 100));
// Le m de celui qui tient ce poste (le moral compris), ou null s'il n'y a personne.
export function mDuPoste(camp, infos, tache) {
    const id = Object.keys((camp && camp.Membres) || {}).find(x => (camp.Membres[x] || {}).Tache === tache);
    if (!id) return null;
    return mAvecMoral(mDeTache(tache, ((infos || {})[id] || {}).caracs), camp.Membres[id].Moral);
}
// (v538) Nico : « pour déplacer le camp, ça coûtera maintenant des ressources » : 2 ressources par membre et par jour de
// marche (la forge n'existe plus).
export const coutDuDeplacement = (camp) => {
    const n = Object.keys((camp && camp.Membres) || {}).length;
    return n ? COUT_DEPLACEMENT * n : 0;
};
export const risqueDeLaRoute = (camp, infos) => Math.max(0, RISQUE_ROUTE - reductionEclaireur(mDuPoste(camp, infos, "eclaireur")));
export const EVENEMENTS_ROUTE = [
    { type: "embuscade", texte: "Des silhouettes armées surgissent sur la route du clan : c'est une embuscade !" },
    { type: "orage", texte: "Un orage violent s'abat sur la colonne : les chariots s'embourbent, les bêtes renâclent, tout le monde est trempé." },
    { type: "blesse", texte: "Un membre du clan fait une mauvaise chute sur le chemin : il faut s'arrêter pour le soigner." }
];
export function peutDeplacer(camp, d) {
    if (!camp) return "Le clan n'a pas de camp.";
    if (camp.Deplacement && camp.Deplacement.En_Cours) return "Le camp est déjà en route.";
    if (d && d.Expedition && d.Expedition.En_Cours) return "Une expédition est partie : le camp ne bouge pas avant son retour.";
    if (!camp.Deplacement_Vote) return "Le conseil doit d'abord voter le déplacement du camp.";
    return "";
}
// UN JOUR DE ROUTE : tout le clan marche (pas de chasse ni de cueillette) ; il mange ses 2 provisions par tête ; un
// événement peut survenir ; à zéro, il s'arrête là où il est et un conseil extraordinaire s'ouvre.
export function journeeDuDeplacement(e, alea = Math.random) {
    const camp = JSON.parse(JSON.stringify(e.camp || {}));
    const membres = camp.Membres = camp.Membres || {}, infos = e.infos || {};
    const ids = Object.keys(membres), journal = [], moraux = [], soinsHeros = {};
    const ev = { evenementRoute: null, arret: false, conseilExtraordinaire: false, affames: [], cout: 0 };
    const nom = (id) => (infos[id] && infos[id].nom) || (membres[id] && membres[id].Nom) || id;
    camp.Provisions = Math.max(0, Number(camp.Provisions) || 0);
    camp.Caisse = Math.max(0, Number(camp.Caisse) || 0);
    camp.Deplacement = { ...(camp.Deplacement || {}), En_Cours: true, Jours: (Number((camp.Deplacement || {}).Jours) || 0) + 1 };
    ev.cout = coutDuDeplacement(camp, infos);
    if (camp.Provisions >= ev.cout) camp.Provisions -= ev.cout;
    else {
        const manque = ev.cout - camp.Provisions;
        camp.Provisions = 0;
        const r = distribuer(ids, ids.length - Math.ceil(manque / COUT_DEPLACEMENT), (id) => rangProvisions(id, membres[id], e.principaux || []), alea);
        ev.affames = r.affames;
        if (r.affames.length) journal.push(`Il n'y a plus assez de ressources pour la route : ${r.affames.map(nom).join(", ")} ${r.affames.length > 1 ? "souffrent" : "souffre"} de la marche.`);
    }
    journal.unshift(`Le clan marche (jour ${camp.Deplacement.Jours} du déplacement) : ${ev.cout} ressources dépensées.`);
    // La solde des mercenaires court toujours.
    Object.keys(membres).filter(id => membres[id].Type === "mercenaire").forEach(id => {
        if (camp.Caisse >= SOLDE_MERCENAIRE) { camp.Caisse -= SOLDE_MERCENAIRE; membres[id].Jours_Sans_Solde = 0; }
        else { membres[id].Jours_Sans_Solde = (Number(membres[id].Jours_Sans_Solde) || 0) + 1; ev.affames.includes(id) || moraux.push({ id, delta: MORAL_JOUR.sansSolde, raison: "sa solde n'est pas payée" }); }
    });
    ev.affames.forEach(id => moraux.push({ id, delta: MORAL_JOUR.faim, raison: "la faim sur la route" }));
    moraux.forEach(m => {
        const mb = membres[m.id], avant = Number.isFinite(Number(mb.Moral)) ? Number(mb.Moral) : 60, apres = moralBorne(avant + m.delta);
        mb.Moral = apres; m.avant = avant; m.apres = apres; m.delta = apres - avant;
        mb.Moral_Historique = (Array.isArray(mb.Moral_Historique) ? mb.Moral_Historique : []).concat([{ Delta: m.delta, Raison: m.raison, Date_Jeu: e.dateJeu || "", Jour: e.jour || 0 }]).slice(-MORAL_HISTORIQUE);
    });
    // L'événement de la route (joué en RP).
    if (alea() < risqueDeLaRoute(camp, infos)) {
        ev.evenementRoute = EVENEMENTS_ROUTE[Math.floor(alea() * EVENEMENTS_ROUTE.length) % EVENEMENTS_ROUTE.length];
        journal.push(ev.evenementRoute.texte);
    }
    // Le temps qui passe guérit un peu.
    ids.forEach(id => {
        const b = membres[id].Blessure_Chasse;
        if (b && b.Jours > 0) { b.Jours -= 1; if (b.Jours <= 0) delete membres[id].Blessure_Chasse; }
        if (soigneCommeHeros(infos[id])) soinsHeros[id] = 1;
    });
    if (camp.Provisions === 0) {
        ev.arret = true;
        journal.push("Le camp n'a plus de ressources : il s'arrête là où il est.");
        if (!camp.Conseil_Extraordinaire) { camp.Conseil_Extraordinaire = { Raison: "Le camp n'a plus de ressources pour marcher.", Jour: e.jour || 0, Date_Jeu: e.dateJeu || "" }; ev.conseilExtraordinaire = true; }
    }
    camp.Journal = (Array.isArray(camp.Journal) ? camp.Journal : []).concat([{ Jour: e.jour || 0, Date_Jeu: e.dateJeu || "", Lignes: journal.slice() }]).slice(-JOURNAL_JOURS);
    camp.Jours_Ecoules = (Number(camp.Jours_Ecoules) || 0) + 1;
    if (e.position && e.position.x != null) camp.Position = { Region: Number(e.position.Region), x: Number(e.position.x), y: Number(e.position.y) };
    return { camp, expedition: null, journal, moraux: moraux.filter(m => m.delta), xp: [], soinsHeros, departs: [], evenements: ev };
}
// L'ARRIVÉE (ou l'arrêt) : le camp se pose là où est le clan ; on gardera ce déplacement.
export function finDuDeplacement(camp, position, o = {}) {
    const c = JSON.parse(JSON.stringify(camp || {}));
    const dep = c.Deplacement || {};
    if (position && position.x != null) c.Position = { Region: Number(position.Region), x: Number(position.x), y: Number(position.y) };
    c.Deplacements_Passes = (Array.isArray(c.Deplacements_Passes) ? c.Deplacements_Passes : []).concat([{ Jours: Number(dep.Jours) || 0, Depart: dep.Depart || null, Arrivee: c.Position || null, Arret: !!o.arret, Le: o.maintenant || 0 }]).slice(-20);
    delete c.Deplacement;
    if (c.Tache_Votee && c.Tache_Votee.Type === "deplacer") delete c.Tache_Votee;
    return c;
}

// =========================================================================
//  (v488) LE RECRUTEMENT (étape 12)
// =========================================================================
// « Mercenaires : 30 drachmes à l'embauche, puis une solde de 3 drachmes par jour ; un personnage créé de toutes pièces
// coûte 300 drachmes (acheté par un joueur avec sa bourse, ou recruté pour le groupe avec la caisse). »
export const PRIX_MERCENAIRE = 30, PRIX_PERSONNAGE = 300;
export const TYPES_RECRUE = { invite: "Invité", mercenaire: "Mercenaire", achete: "Acheté", recrue_clan: "Recrue du clan" };
// L'arrivée d'une recrue dans le camp : son moral de départ selon la façon dont elle est venue.
export const membreRecrue = (type, nom, o = {}) => ({ Type: TYPES_RECRUE[type] ? type : "invite", Nom: nom || "", Tache: null,
    Moral: MORAL_DEPART[type] !== undefined ? MORAL_DEPART[type] : MORAL_DEPART.invite, Arrive_Le: o.maintenant || 0, ...(o.par ? { Par: o.par } : {}), ...(o.libre ? { Libre: true } : {}) });
// « Les caractéristiques d'une recrue : niveau 1, des caracs aléatoires, cohérentes avec son background, qui suivent les
// mêmes règles que celles des autres personnages » : l'achat de points du jeu (22 points, de 8 à 16, le coût de app.js).
// `ordre` : les caracs de la plus à la moins marquée (l'IA les range d'après le personnage) ; sinon au hasard.
export const POINTS_CREATION = 22;
export const COUT_CARAC = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9, 16: 12 };
export const coutCaracs = (c) => Object.values(c || {}).reduce((s, v) => s + (COUT_CARAC[v] ?? 99), 0);
export function caracsDeRecrue(ordre, alea = Math.random) {
    const toutes = ["force", "dex", "con", "int", "sag", "cha"];
    const rang = (ordre || []).filter(c => toutes.includes(c));
    const suite = [...new Set([...rang, ...melanger(toutes.filter(c => !rang.includes(c)), alea)])];
    const poids = Object.fromEntries(suite.map((c, i) => [c, 6 - i]));
    const c = Object.fromEntries(toutes.map(k => [k, 8]));
    for (let tour = 0; tour < 60; tour++) {
        const reste = POINTS_CREATION - coutCaracs(c);
        const possibles = toutes.filter(k => c[k] < 16 && COUT_CARAC[c[k] + 1] - COUT_CARAC[c[k]] <= reste);
        if (!possibles.length) break;
        const total = possibles.reduce((s, k) => s + poids[k] * poids[k], 0);
        let x = alea() * total, choisi = possibles[0];
        for (const k of possibles) { x -= poids[k] * poids[k]; if (x <= 0) { choisi = k; break; } }
        c[choisi]++;
    }
    return c;
}
export function peutEngager(camp, prix) {
    if (!camp) return "Le clan n'a pas de camp.";
    const p = Math.max(0, Math.round(Number(prix) || 0));
    if ((Number(camp.Caisse) || 0) < p) return `La caisse du groupe n'a pas ${p} drachmes.`;
    return "";
}
export function peutAcheter(bourses, joueur) {
    const b = Number((bourses || {})[joueur]) || 0;
    return b >= PRIX_PERSONNAGE ? "" : `Il faut ${PRIX_PERSONNAGE} drachmes dans ta bourse (tu en as ${b}).`;
}
export function peutRecruterPourLeGroupe(camp) {
    if (!camp) return "Le clan n'a pas de camp.";
    if (!camp.Recrutement_Vote) return "Le conseil doit d'abord voter le recrutement d'un personnage.";
    if (camp.Recrutement_En_Cours) return "Un joueur est déjà en train de créer la recrue.";
    if ((Number(camp.Caisse) || 0) < PRIX_PERSONNAGE) return `La caisse du groupe n'a pas ${PRIX_PERSONNAGE} drachmes.`;
    return "";
}
// Un héros né après le camp : il le rejoint comme héros (moral 60), comme personnage acheté (moral 100, à son joueur)
// ou comme recrue du clan (moral 60, pour tous). Rend { membre, maj } (ce qui s'efface des attentes).
export function arriveeDuHeros(camp, h, maintenant = 0) {
    const achat = ((camp && camp.Achats_En_Attente) || {})[h.joueur];
    if (achat) return { membre: { ...membreRecrue("achete", h.nom, { maintenant }), Joueur: h.joueur }, efface: "achat" };
    const rec = camp && camp.Recrutement_En_Cours;
    if (rec && rec.Par === h.joueur) return { membre: { ...membreRecrue("recrue_clan", h.nom, { maintenant, libre: true }), Joueur: h.joueur }, efface: "recrutement" };
    return { membre: { Type: "heros", Nom: h.nom, Joueur: h.joueur, Tache: null, Moral: MORAL_DEPART.heros }, efface: "" };
}

// =========================================================================
//  (v489) LA RÉPUTATION PAR RÉGION (étape 13)
// =========================================================================
// « Le groupe a sa propre réputation dans chaque région, sous la forme d'un score chiffré (de −100 à +100). Elle sert
// au RP. » Elle suit les échos des lieux : quand la réputation du groupe change dans un lieu (MIA_REPUTATION, de −10 à
// +10), sa région en garde l'écho, trois fois l'écart.
export const REPUTATION_REGION_MAX = 100, ECHO_REPUTATION = 3;
export const reputationRegion = (camp, n) => Number((((camp || {}).Reputation_Regions) || {})[n]) || 0;
export const echoReputation = (score, ecartLieu) => Math.max(-REPUTATION_REGION_MAX, Math.min(REPUTATION_REGION_MAX, Math.round((Number(score) || 0) + ECHO_REPUTATION * (Number(ecartLieu) || 0))));
export function motReputationRegion(s) {
    const v = Number(s) || 0;
    return v >= 60 ? "adulés" : v >= 25 ? "bien vus" : v > -25 ? "peu connus" : v > -60 ? "mal vus" : "honnis";
}
export function contexteReputationRegion(nomGroupe, nomRegion, score) {
    return `--- LA RÉPUTATION DU CLAN DANS LA RÉGION ---\nDans ${nomRegion || "cette région"}, les membres du clan « ${nomGroupe || "le clan"} » sont ${motReputationRegion(score)} (${score > 0 ? "+" : ""}${score} sur une échelle de −100 à +100) : les habitants réagissent en conséquence (accueil, méfiance, rumeurs), même là où le clan n'est jamais passé.`;
}

// =========================================================================
//  (v490) JOUER UN PERSONNAGE DU CAMP ; LE CAMP À LA CRÉATION DE LA PARTIE
// =========================================================================
// « Tous les autres PNJ du camp peuvent être incarnés par n'importe quel joueur » ; « en cliquant sur un emplacement,
// le joueur ouvre la liste des personnages qu'il peut jouer : d'abord ses propres personnages, puis, en dessous, les
// personnages du camp libres pour tous ». Pas libres : Thémès (il ne se bat jamais), les héros des joueurs et les
// personnages achetés (« jouable que par lui »). Libres : les PNJ, invités, mercenaires et recrues du clan.
export function libreAuCamp(id, membre) {
    if (!id || !membre || estThemes(id, membre)) return false;
    return membre.Libre === true || ["pnj", "invite", "mercenaire", "recrue_clan"].includes(membre.Type);
}
export const personnagesLibres = (camp) => Object.keys((camp && camp.Membres) || {}).filter(id => libreAuCamp(id, camp.Membres[id]))
    .sort((a, b) => String(camp.Membres[a].Nom || "").localeCompare(String(camp.Membres[b].Nom || ""), "fr"));
// Ce que ce joueur peut jouer en expédition : les siens, puis ceux du camp (pas un suiveur qui part déjà, pas un mort).
export function jouablesExpedition(joueur, persos, camp, exp) {
    const siens = personnagesDuJoueur(joueur, persos).map(h => h.idPersonnage);
    const pris = new Set([...(((exp && exp.Suiveurs) || [])), ...(persos || []).filter(h => h && h.statut === "Mort").map(h => h.idPersonnage)]);
    return { siens, libres: personnagesLibres(camp).filter(id => !siens.includes(id) && !pris.has(id)) };
}
// Incarner un PNJ du camp pour la première fois : il lui faut sa classe (« donnée par les joueurs », la Gestion du camp).
// `fichePnj` : sa fiche Monde_PNJ (null pour une recrue du clan, qui a déjà sa fiche d'aventurier).
export function peutIncarner(camp, id, fichePnj) {
    const mb = ((camp && camp.Membres) || {})[id];
    if (!libreAuCamp(id, mb)) return "Ce personnage n'est pas libre pour tous.";
    if (fichePnj && fichePnj.Statut === "Mort") return "Ce personnage est mort.";
    if (fichePnj && !fichePnj.Classe) return `${fichePnj.Nom_PNJ || mb.Nom || "Ce personnage"} n'a pas encore de classe : donnez-lui-en une dans la Gestion du camp.`;
    return "";
}
// Les PV d'un aventurier : le calcul de la création (app.js, pvMaxDepuisConstitution).
export const pvDeConstitution = (con) => 50 + 4 * ((Number.isFinite(Number(con)) && con !== null ? Number(con) : 10) - 10);
// Sa fiche d'aventurier (Personnages), tirée de sa fiche de PNJ : le même identifiant, pour que le camp, l'expédition et
// les fils invisibles parlent du même personnage ; son niveau (son XP), ses caracs, sa classe, ses images. Ses
// compétences : par la Forge, par n'importe quel joueur (Nico : « les compétences des nouvelles recrues, ce sont les
// joueurs qui les feront »). Il naît au repos (Actif) : le jouer l'éveille (basculerActivationPersonnage).
export function ficheIncarnee(id, f, o = {}) {
    const c = o.caracs || {};
    return {
        ID_Personnage: id, ID_Partie: o.partie || "", ID_Joueur: o.joueur || "", Camp: "Allié",
        Prenom_Personnage: (f && f.Nom_PNJ) || "", Nom_Personnage: "", Race: (f && f.Race) || "Humain", Classe: (f && f.Classe) || "",
        URL_Cloudinary: (f && f.URL_Cloudinary) || "", Images_Camp: f && Array.isArray(f.Images_Camp) ? f.Images_Camp : [],
        Statut: "Vivant", Actif: false, Cree_Le: o.maintenant || 0, XP: Math.max(0, Math.floor(Number(f && f.XP) || 0)),
        PV_Max: pvDeConstitution(c.con), Objets_Max: 3 + modificateur(c.force), Fatigue_Max: 100, Regeneration: 35,
        Esquive: 15, Parade: 0, Critique: 10, Def_Physique: 0, Def_Magique: 0, Competences_Max: 6, Deck_Equipe: [], Etats_Alteres: [],
        Libre_Pour_Tous: true, PNJ_Source: id
    };
}
// « À terme : automatique à la création d'une partie (camp à un endroit aléatoire, 100 drachmes, 28 provisions,
// Thémès) » : une région au hasard parmi celles qui ont leur carte (et leurs terrains, quand on sait les lire).
export function regionAuHasard(cartes, jouable = () => true, alea = Math.random) {
    const n = Object.keys(cartes || {}).map(Number).filter(k => k > 0 && cartes[k] && cartes[k].image && jouable(k));
    return n.length ? n[Math.min(n.length - 1, Math.floor(alea() * n.length))] : 0;
}

// =========================================================================
//  (v491) LES IMAGES DU CAMP ROGNÉES EN HAUT ET EN BAS
// =========================================================================
// « Une fois créée, un algo coupe l'image en haut et en bas pour mettre à bord d'image le premier pixel visible. »
// `alpha(x, y)` : l'opacité (0 à 255) du pixel. Rend { haut, bas } (les lignes visibles extrêmes), ou null (image vide).
export function bornesVisibles(l, h, alpha, seuil = 16) {
    const ligneVisible = (y) => { for (let x = 0; x < l; x++) if (alpha(x, y) > seuil) return true; return false; };
    let haut = 0; while (haut < h && !ligneVisible(haut)) haut++;
    if (haut >= h) return null;
    let bas = h - 1; while (bas > haut && !ligneVisible(bas)) bas--;
    return { haut, bas };
}
// Le lien Cloudinary de l'image rognée (une transformation, rien à réenvoyer), compressée.
export function urlRognee(url, largeur, b) {
    if (!b || !/res\.cloudinary\.com\/.+\/upload\//.test(url || "")) return url;
    return url.replace(/\/upload\/(q_auto,f_auto\/)?/, `/upload/c_crop,x_0,y_${b.haut},w_${largeur},h_${b.bas - b.haut + 1}/q_auto,f_auto/`);
}
// Les données du portrait de Thémès pour le générateur des héros (app.js, genererEtStockerPortrait), d'après sa fiche.
export function donneesPortraitThemes(f = {}) {
    return {
        race: f.Race || THEMES.race, genre: f.Genre || "Homme", age: f.Age_Apparent || f.Age || "un vieil homme",
        corpulence: f.Corpulence || "", peau: f.Teint_Peau || "", cheveux: f.Coupe_De_Cheveux || f.Cheveux || "", yeux: f.Yeux || "",
        pilosite: f.Pilosite_Faciale || "", expression: f.Expression_Du_Visage || "sage et bienveillante",
        signes: [f.Description_Physique || THEMES.physique, f.Signes_Distinctif || ""].filter(Boolean).join(" "),
        style: (f.Tenue && (f.Tenue.nom || f.Tenue.Nom)) || f.Style_Vestimentaire || "une tunique de laine simple de vieux conteur",
        couleursDom: f.Couleurs_Dominante || "", urlCloudinary: f.URL_Cloudinary || ""
    };
}

// (v491) LES PNJ DU CONSEIL : les membres restés au camp, sauf Thémès (il anime) et les héros principaux des joueurs
// connectés (ils parlent eux-mêmes). « Tout personnage de joueur qui n'est pas utilisé est traité comme un PNJ » : les
// héros secondaires, et les héros des joueurs absents, y prennent part.
export function pnjsDuConseil(camp, persos, choix, connectes, partis = []) {
    const membres = (camp && camp.Membres) || {};
    const joues = new Set([...(connectes || [])].map(j => herosPrincipal(j, persos, choix)).filter(Boolean));
    return Object.keys(membres).filter(id => !estThemes(id, membres[id]) && !partis.includes(id) && !joues.has(id));
}

// (v491) LE MODE ARÈNE (test) : « la liste de tous les personnages, et un seul joueur choisit les 3 personnages avec qui
// combattre (il peut combattre seul en mode DEV) ». `persos` : les personnages de la partie ; rend les combattants choisis.
export const MAX_COMBATTANTS_ARENE = 3;
export function persosArene(persos) {
    return (persos || []).filter(h => h && h.idPersonnage && !h.estIllusion && !h.estMonstre && !h.estTotem && h.statut !== "Mort" && !estThemesPerso(h));
}
export function choisirCombattantArene(combattants, id, coche) {
    const l = (combattants || []).filter(Boolean).filter(x => x !== id);
    if (coche) l.push(id);
    return l.slice(0, MAX_COMBATTANTS_ARENE);
}
export function combattantsArene(arene, persos) {
    const ids = (arene && arene.Actif && Array.isArray(arene.Combattants)) ? arene.Combattants.slice(0, MAX_COMBATTANTS_ARENE) : [];
    if (!ids.length) return null;
    return persosArene(persos).filter(h => ids.includes(h.idPersonnage));
}

// (v494) LA CARAC DÉTERMINANTE D'UNE TÂCHE (la Gestion du camp l'écrit à la place du modificateur).
export const NOMS_CARACS_CAMP = { force: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", sag: "Sagesse", cha: "Charisme" };
export const caracsDeTache = (t) => ((TACHES[t] || {}).caracs || []).map(c => NOMS_CARACS_CAMP[c] || c).join(" ou ");
// (v514) Nico : « dans la liste des rôles, après la carac courte, un résumé de ce que fait le rôle ».
export const detailDeTache = (t) => [caracsDeTache(t), (TACHES[t] || {}).resume || ""].filter(Boolean).join(" — ");

// (v495) THÉMÈS N'EST JAMAIS UN PERSONNAGE JOUÉ (« il ne se bat jamais ; il part automatiquement en expédition ») : ni sa
// fiche de PNJ, ni une fiche d'aventurier créée à son nom.
export function estThemesPerso(h) {
    if (!h) return false;
    if (String(h.idPersonnage || h.id || "").startsWith("PNJ_THEMES_") || h.narrateur === true || h.Narrateur === true) return true;
    const nom = String([h.prenom, h.nom].filter(Boolean).join(" ") || h.Prenom_Personnage || h.Nom_PNJ || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    return nom === "themes";
}

