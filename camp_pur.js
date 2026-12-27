// =========================================================================
//  IVALIS — LE CAMP DU CLAN NOMADE : SES RÈGLES (v478)
// =========================================================================
//  Le document « Ivalis — Le clan nomade » (CLAN_NOMADE.md) fait foi. Ce module
//  ne touche ni à la page ni à la base : il dit ce que vaut le camp, et les
//  bancs (tests_monstres/) le vérifient tel quel. camp.js l'écrit dans la partie.
//
//  LA BASE (Systeme_Parties/{partie}) :
//    · Camp — { Position: { Region, x, y }, Caisse (les drachmes de la caisse du
//      groupe),
//      Membres: { [id]: { Type: "pnj" | "heros", Nom, Joueur?, Narrateur? } },
//      Prochaine_Expedition, Reputation_Regions: { [région]: score }, Cree_Le } ;
//    · Bourses_Joueurs — { [idJoueur]: drachmes } : la bourse de chaque joueur (vide
//      pour l'instant) ;
//    · la tâche en cours reste Mission_En_Cours (missions_guilde.js), celle des missions.
// =========================================================================

// « Au début d'une partie, le camp apparaît à un endroit aléatoire de la carte, avec 100 drachmes dans la caisse. »
// (v671) Nico : « supprime du code toute la gestion du camp, les tâches associées aux personnages, les entretiens, plus
// d'intendant » : plus de provisions, de moral, de tâches, de chariot, ni de journée du camp (seule la guérison reste).
export const CAMP_DEPART = { caisse: 100 };

// THÉMÈS : « un vieil homme humain, sage et bienveillant, premier PNJ du clan ; il
// apparaît avec une affection au maximum pour les personnages des joueurs ; il part
// automatiquement en expédition ; ne se bat jamais ; ne peut être ni blessé ni tué ;
// il reste à vie. »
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
    narrateur: true, combat: false, immortel: true, partEnExpedition: true, resteAVie: true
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

const sansAccent = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// LE CAMP D'UNE NOUVELLE PARTIE. `membres` : les héros des joueurs ({ id, nom,
// joueur }) ; Thémès en est toujours, en premier.
export function campInitial({ partie, position, membres, maintenant = 0 }) {
    const idT = idThemes(partie);
    const m = { [idT]: { Type: "pnj", Nom: THEMES.nom, Narrateur: true } };
    (membres || []).forEach(h => {
        if (!h || !h.id || m[h.id]) return;
        m[h.id] = { Type: "heros", Nom: String(h.nom || ""), Joueur: String(h.joueur || "") };
    });
    return {
        Position: { Region: Number(position.Region), x: Number(position.x), y: Number(position.y) },
        Caisse: CAMP_DEPART.caisse,
        Membres: m, Prochaine_Expedition: 1, Reputation_Regions: {}, Cree_Le: maintenant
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
function melanger(liste, alea) {
    const l = liste.slice();
    for (let i = l.length - 1; i > 0; i--) { const k = Math.floor(alea() * (i + 1)); [l[i], l[k]] = [l[k], l[i]]; }
    return l;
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
//  LES MEMBRES DU CAMP, LA GUÉRISON
// =========================================================================
export const modificateur = (v) => Math.floor(((Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : 10) - 10) / 2);
export const estThemes = (id, membre) => !!((membre && membre.Narrateur) || String(id || "").startsWith("PNJ_THEMES_"));
// Les membres restés au camp (pas en expédition).
export const presentsAuCampSeulement = (camp, partis) => Object.keys((camp && camp.Membres) || {}).filter(id => !(partis || []).includes(id));

// (v671) CE QUE GUÉRIT UN JOUR QUI PASSE : au camp, le temps et le repos (2 jours) ; en expédition, un jour, et seulement
// pour les blessures qui guérissent n'importe où (v496). Les fiches d'aventurier seules : les héros et les PNJ incarnés.
export function guerisonDuJour(camp, infos, partis) {
    const soinsHeros = {}, soinsHorsCamp = {};
    Object.keys((camp && camp.Membres) || {}).forEach(id => {
        const i = (infos || {})[id];
        if (!i || !(i.heros || i.incarne)) return;
        if ((partis || []).includes(id)) soinsHorsCamp[id] = 1; else soinsHeros[id] = 2;
    });
    return { soinsHeros, soinsHorsCamp };
}

// =========================================================================
//  (v483) LES EXPÉDITIONS (étape 6)
// =========================================================================
// « La page Expédition montre trois emplacements de personnages actifs (3 joueurs maximum par expédition). »
// « On peut emmener un ou deux suiveurs. » L'expédition sur la partie : { Numero, Montee, En_Cours,
// Emplacements: [{ Perso, Joueur } | null ×3], Suiveurs: [id], puis au départ Membres, Bonus, Debut, Jours }.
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
// (v500) Ceux de l'expédition, montée ou partie.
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
// Partir du camp : il faut une expédition montée et quelqu'un dedans.
export function refusDepartDuCamp(d, rayon = 0.06, o = {}) {
    if (!d || !d.Camp) return "";
    const exp = d.Expedition;
    if (exp && exp.En_Cours) return "";
    if (!pionSurLeCamp(d.Camp, d.Position_Groupe, rayon)) return "";
    if (!exp || !exp.Montee) return "Montez d'abord l'expédition (page Expédition) : qui part, les suiveurs.";
    if (!(exp.Emplacements || []).some(Boolean)) return "Personne n'a encore pris place dans l'expédition.";
    // (v524) Un joueur seul connecté : les trois places principales remplies (son héros et des PNJ du camp).
    if (o.seul && (exp.Emplacements || []).filter(Boolean).length < PLACES_EXPEDITION) return "Tu pars seul : remplis les trois places de l'expédition (le + y met un PNJ du camp) avant de partir.";
    return "";
}
// LE DÉPART : « dès que le groupe quitte la case du camp ». Rend l'expédition partie, ou null.
export function departExpedition(d, o = {}) {
    const exp = d && d.Expedition, camp = d && d.Camp;
    if (!exp || !exp.Montee || exp.En_Cours || !camp || !(exp.Emplacements || []).some(Boolean)) return null;
    return { ...JSON.parse(JSON.stringify(exp)), En_Cours: true, Membres: membresExpedition(exp, camp), Bonus: bonusExpedition(exp.Suiveurs, o.caracsDe),
             Debut: { Le: o.maintenant || 0, Date_Jeu: o.dateJeu || "" }, Jours: 0 };
}
// LE RETOUR : « dès que le groupe revient sur la case du camp ». Les emplacements se vident (l'expédition s'efface) ; elle
// est gardée dans l'historique du camp. Rend { Camp, resume } ou null.
export function retourExpedition(d, o = {}) {
    const exp = d && d.Expedition, camp = d && d.Camp;
    if (!exp || !exp.En_Cours || !camp) return null;
    const c2 = JSON.parse(JSON.stringify(camp));
    const resume = { Numero: Number(exp.Numero) || 1, Jours: Number(exp.Jours) || 0, Membres: (exp.Membres || []).slice(),
                     Debut: exp.Debut || null, Retour: { Le: o.maintenant || 0, Date_Jeu: o.dateJeu || "" } };
    c2.Expeditions_Passees = (Array.isArray(c2.Expeditions_Passees) ? c2.Expeditions_Passees : []).concat([resume]).slice(-50);
    c2.Prochaine_Expedition = Math.max(Number(c2.Prochaine_Expedition) || 1, resume.Numero + 1);
    return { Camp: c2, resume };
}

// =========================================================================
//  (v484) THÉMÈS DANS LE RÉCIT (étape 7)
// =========================================================================
// Ce que le narrateur reçoit quand le clan a un camp : il est Thémès (le document, « Thémès, le narrateur »).
// (v502) Nico : « qu'il n'y ait pas d'intrigue qui démontre qu'un de mes PNJ du clan est mauvais : on est censés être
// les héros de notre histoire ». Pour le narrateur, les missions et leur plan.
export const REGLE_CLAN_LOYAL = (noms) => `LE CLAN EST DU CÔTÉ DES HÉROS : les membres du clan nomade${(noms || []).length ? ` (${noms.join(", ")})` : ""}, Thémès et le conseil du clan sont loyaux et bienveillants. Aucune intrigue, aucun secret, aucune vérité cachée, aucun rebondissement ne fait de l'un d'eux (ni du conseil du clan) un traître, un complice, un menteur ou un méchant, ni ne leur fait cacher quelque chose aux héros. Les héros sont les héros de leur histoire ; le clan est leur famille. Les antagonistes viennent d'ailleurs.`;
export const CONSIGNES_THEMES = `TU ES THÉMÈS (cette consigne passe devant « qui tu es reste volontairement flou ») :
- Tu t'appelles Thémès : un vieil homme humain, sage et bienveillant, le premier membre du clan nomade. Tu pars toujours avec l'expédition, et c'est toi qui écris l'histoire de l'ordre d'Ivalis dans ton manuscrit : le livre que lisent les joueurs.
- Tu fais partie du récit : tu parles, tu interagis avec le groupe et avec ce qui l'entoure (tu conseilles, tu plaisantes, tu interroges un PNJ, tu remarques un détail) ; les PNJ te voient et peuvent te répondre. Tu ne décides jamais à la place d'un héros.
- Tu aimes profondément les héros dont tu écris l'histoire.
- Tu ne te bats jamais : quand les armes sortent, tu te mets à l'abri pour observer et écrire. Tu ne peux être ni blessé ni tué.
- Si le groupe a perdu un combat, tu es resté caché pendant la bataille et tu continues d'écrire : raconte la suite depuis ta cachette, puis comment tu rejoins les héros.`;

// (v506) La magie est courante à Ivalis (lore_ivalis.js, chargé par le jeu ; rien hors du navigateur).
const regleMagie = () => (typeof window !== "undefined" && window.REGLE_MAGIE_IVALIS) || "";

// =========================================================================
//  (v485) LE CONSEIL AUTOUR DU FEU (étape 9)
// =========================================================================
// Le conseil sur la partie : { Id, Ouvert, Sujets: [{ Id, Titre, Resume, Type, Par: { id, nom,
// type: "joueur"|"pnj" } }], Votes: { joueur: idSujet }, Avis_PNJ: { idPnj: idSujet }, Resultat }.
// (v505) Nico : « on va élargir les quotas : 3 propositions pour les PNJ (pas toutes en même temps, et selon le RP) et 2
// places pour les joueurs ».
export const SUJETS_PNJ_MAX = 3, SUJETS_JOUEURS_MAX = 2, SUJETS_MAX = SUJETS_PNJ_MAX + SUJETS_JOUEURS_MAX;
export const sujetsDe = (conseil, type) => ((conseil && conseil.Sujets) || []).filter(x => (x.Par || {}).type === type);
export const TYPES_SUJET = { fete: "Organiser une fête", recruter: "Recruter un personnage",
                             lieu: "Aller voir un lieu", mission: "Accepter une mission", autre: "Une autre décision" };
export const conseilVide = (id, o = {}) => ({ Id: id, Ouvert: true, Sujets: [], Votes: {}, Avis_PNJ: {}, Debut: { Le: o.maintenant || 0, Date_Jeu: o.dateJeu || "" } });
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
             Par: { id: s.par.id, nom: s.par.nom || "", type: s.par.type }, Le: s.le || 0 };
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
// LA CONSIGNE DU CONSEIL : Thémès raconte ; uniquement des paroles ; une réponse en JSON.
export function promptConseil(o) {
    return [
        `Tu es Thémès, le vieux narrateur du clan nomade d'Ivalis (Antiquité fantastique), et tu animes le conseil du clan, réuni autour du feu.`,
        regleMagie(),
        "C'est un récit à part, fait UNIQUEMENT DE PAROLES : jamais de narration d'action, jamais de gestes décrits. Chacun parle à son tour, en répliques courtes (1 à 3 phrases), comme un vrai échange. Les PNJ parlent selon leur caractère et leurs liens ; ils peuvent se répondre entre eux. Ne parle jamais à la place d'un joueur (les héros des joueurs).",
        "Le conseil doit rester vivant mais laisser la parole aux joueurs : 1 à 3 répliques à la fois, et la dernière invite souvent un joueur à répondre.",
        `Les membres du clan présents (PNJ) :\n${(o.pnjs || []).map(p => `- ${p.nom}${p.caractere ? ` (${p.caractere})` : ""}`).join("\n") || "- personne"}`,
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
//  (v486) LA QUÊTE EN COURS (étape 10, les anciennes missions)
// =========================================================================
// « Ordre d'idée des récompenses (elles vont dans la caisse du groupe) : une tâche normale rapporte 40 à 80 drachmes ; une
// tâche difficile, 100 à 200 drachmes. » Une fête (un événement du camp) : de l'XP pour le groupe.
export const RECOMPENSES = { normale: { drachmes: [40, 80] }, difficile: { drachmes: [100, 200] } };
export const RECOMPENSE_FETE = { Drachmes: 0, Xp: 100 };
const entre = ([a, b], alea) => a + Math.floor(alea() * (b - a + 1));
export function recompenseTache(difficulte, type, alea = Math.random) {
    if (type === "fete") return { ...RECOMPENSE_FETE };
    const r = RECOMPENSES[difficulte === "difficile" ? "difficile" : "normale"];
    return { Drachmes: entre(r.drachmes, alea), Xp: 0 };
}
export function texteRecompense(r) {
    if (!r) return [];
    return [r.Drachmes ? `${r.Drachmes} drachmes pour la caisse du groupe` : "", r.Xp ? `${r.Xp} XP pour chaque héros` : ""].filter(Boolean);
}
// Les décisions du conseil qui ne deviennent pas une tâche à jouer en RP : elles passent par leur bouton.
export const TACHES_A_BOUTON = { recruter: "le bouton « Créer la recrue votée au conseil » de la page Expédition" };
// Une tâche tirée d'un sujet du conseil (sans IA, ou en attendant son texte) : { Titre, Resume, Objectif, Details… }.
export function tacheDuSujet(sujet, o = {}) {
    const fete = sujet.Type === "fete";
    return {
        Id: `T_${(o.maintenant || 0).toString(36)}_${Math.floor((o.alea || Math.random)() * 1e6).toString(36)}`,
        Difficulte: "normale", Titre: String(sujet.Titre || "Une quête du clan").slice(0, 80), Resume: String(sujet.Resume || "").slice(0, 200),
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
// Une place près du camp, pour le lieu d'une quête (dans sa région, à 0,08–0,2 de lui).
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
// Au camp : la fête ; une autre décision, seulement si le créateur la dit au camp même.
export const TACHES_AU_CAMP = ["fete"];
export const ECART_DU_CAMP = 0.08;
export function horsDuCamp(camp, region, x, y, ecart = ECART_DU_CAMP) {
    const c = camp && camp.Position;
    if (!c || Number(c.Region) !== Number(region)) return true;
    return Math.hypot(Number(x) - Number(c.x), Number(y) - Number(c.y)) >= ecart;
}

// =========================================================================
//  (v488) LE RECRUTEMENT (étape 12)
// =========================================================================
// « Mercenaires : 30 drachmes à l'embauche ; un personnage créé de toutes pièces coûte 300 drachmes (acheté par un joueur
// avec sa bourse, ou recruté pour le groupe avec la caisse). » (v561) Nico : « ya pas de soldes à payer aux mercenaires :
// un paiement unique avec l'argent du joueur qui s'engage ».
export const PRIX_MERCENAIRE = 30, PRIX_PERSONNAGE = 300;
export const TYPES_RECRUE = { invite: "Invité", mercenaire: "Mercenaire", achete: "Acheté", recrue_clan: "Recrue du clan" };
// L'arrivée d'une recrue dans le camp.
export const membreRecrue = (type, nom, o = {}) => ({ Type: TYPES_RECRUE[type] ? type : "invite", Nom: nom || "", Arrive_Le: o.maintenant || 0, ...(o.par ? { Par: o.par } : {}), ...(o.libre ? { Libre: true } : {}) });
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
// (v561) Le mercenaire est payé par la bourse du joueur qui l'engage (plus par la caisse du groupe).
export function peutPayerMercenaire(bourses, joueur, prix) {
    const p = Math.max(0, Math.round(Number(prix) || 0)), b = Number((bourses || {})[joueur]) || 0;
    return b >= p ? "" : `Il faut ${p} drachmes dans ta bourse (tu en as ${b}).`;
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
// Un héros né après le camp : il le rejoint comme héros, comme personnage acheté (à son joueur) ou comme recrue du clan
// (pour tous). Rend { membre, maj } (ce qui s'efface des attentes).
export function arriveeDuHeros(camp, h, maintenant = 0) {
    const achat = ((camp && camp.Achats_En_Attente) || {})[h.joueur];
    if (achat) return { membre: { ...membreRecrue("achete", h.nom, { maintenant }), Joueur: h.joueur }, efface: "achat" };
    const rec = camp && camp.Recrutement_En_Cours;
    if (rec && rec.Par === h.joueur) return { membre: { ...membreRecrue("recrue_clan", h.nom, { maintenant, libre: true }), Joueur: h.joueur }, efface: "recrutement" };
    return { membre: { Type: "heros", Nom: h.nom, Joueur: h.joueur }, efface: "" };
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
// Incarner un PNJ du camp pour la première fois : il lui faut une classe sur sa fiche.
// `fichePnj` : sa fiche Monde_PNJ (null pour une recrue du clan, qui a déjà sa fiche d'aventurier).
export function peutIncarner(camp, id, fichePnj) {
    const mb = ((camp && camp.Membres) || {})[id];
    if (!libreAuCamp(id, mb)) return "Ce personnage n'est pas libre pour tous.";
    if (fichePnj && fichePnj.Statut === "Mort") return "Ce personnage est mort.";
    if (fichePnj && !fichePnj.Classe) return `${fichePnj.Nom_PNJ || mb.Nom || "Ce personnage"} n’a pas encore de classe. Ouvre sa fiche pour la choisir.`;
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
        URL_Cloudinary: (f && f.URL_Cloudinary) || "",
        Statut: "Vivant", Actif: false, Cree_Le: o.maintenant || 0, XP: Math.max(0, Math.floor(Number(f && f.XP) || 0)),
        PV_Max: pvDeConstitution(c.con), Objets_Max: 3 + modificateur(c.force), Fatigue_Max: 100, Regeneration: 35,
        Esquive: 15, Parade: 0, Critique: 10, Def_Physique: 0, Def_Magique: 0, Competences_Max: 6, Deck_Equipe: [], Etats_Alteres: [],
        Libre_Pour_Tous: true, PNJ_Source: id, Equipement_A_Choisir: true
    };
}
// « À terme : automatique à la création d'une partie (camp à un endroit aléatoire, 100 drachmes, Thémès) » : une région au hasard parmi celles qui ont leur carte (et leurs terrains, quand on sait les lire).
export function regionAuHasard(cartes, jouable = () => true, alea = Math.random) {
    const n = Object.keys(cartes || {}).map(Number).filter(k => k > 0 && cartes[k] && cartes[k].image && jouable(k));
    return n.length ? n[Math.min(n.length - 1, Math.floor(alea() * n.length))] : 0;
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

// (v495) THÉMÈS N'EST JAMAIS UN PERSONNAGE JOUÉ (« il ne se bat jamais ; il part automatiquement en expédition ») : ni sa
// fiche de PNJ, ni une fiche d'aventurier créée à son nom.
export function estThemesPerso(h) {
    if (!h) return false;
    if (String(h.idPersonnage || h.id || "").startsWith("PNJ_THEMES_") || h.narrateur === true || h.Narrateur === true) return true;
    const nom = String([h.prenom, h.nom].filter(Boolean).join(" ") || h.Prenom_Personnage || h.Nom_PNJ || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    return nom === "themes";
}

