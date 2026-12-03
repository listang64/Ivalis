// =========================================================================
//  IVALIS — LA GESTION DU CAMP (v481)
// =========================================================================
//  Le document « Ivalis — Le clan nomade » (CLAN_NOMADE.md, étape 4) :
//    · « Gestion du camp : ouvre une double page de gestion. On y assigne les
//      rôles, on y voit la trésorerie, les provisions, le bilan actuel, etc., et
//      la liste des personnages du camp (cliquer sur l'un d'eux ouvre ses fils
//      invisibles). »
//    · L'assignation des tâches, bloquée pendant qu'une expédition est en cours
//      hors du camp, avec leurs limites (2 cuisiniers, 1 soigneur, 1 forgeron,
//      1 éclaireur, 2 entraîneurs avec chacun sa recrue de niveau inférieur) ;
//      l'intendant (en plus d'un autre rôle), obligatoire dès qu'au moins un
//      personnage reste au camp.
//    · Commercer : à l'assignation, combien de provisions acheter (ou vendre).
//  Les règles : camp_pur.js ; les écritures : camp.js (window.CAMP).
// =========================================================================
const G = () => window.GRIMOIRE;
const C = () => window.CAMP;
const R = () => (window.CAMP && window.CAMP.regles) || null;
const D = () => (window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.dessins) || {};
const lavis = (...a) => (D().lavis ? D().lavis(...a) : "");
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };
const moi = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
const signe = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(v);
const FLEURON = `<svg class="fleuron fleuron-groupe" viewBox="0 0 200 24" aria-hidden="true"><path d="M 8 12 C 40 4 70 4 92 12 M 108 12 C 130 4 160 4 192 12 M 92 12 C 96 6 104 6 108 12 C 104 18 96 18 92 12 Z"/><circle cx="100" cy="12" r="2.2"/></svg>`;
const TEINTE_GESTION = { couleurs: ["#c49a62", "#dcbc8c", "#a87d4c"], opacite: 0.45, nom: "gestion" };
const TEINTE_MEMBRES = { couleurs: ["#5e7f59", "#7d9c6f", "#476944"], opacite: 0.3, nom: "membres-camp" };

let pages = null;                  // { g, d }
let infos = {}, infosLues = 0, brouillons = {}, note = { texte: "", le: 0 };
let choix = null;                  // (v500) la liste de choix ouverte : { quoi: "tache", id }
const cadre = (graine) => (D().cadre ? D().cadre(graine) : "");
// (v500) Les + verts et les − rouges d'un rôle : le modificateur de la carac déterminante (trois au plus).
const signesTache = (m) => m > 0 ? `<span class="plus-choix">${"+".repeat(Math.min(3, m))}</span>` : m < 0 ? `<span class="moins-choix">${"−".repeat(Math.min(3, -m))}</span>` : "";
const enExpe = (camp) => (R() && R().enExpedition ? R().enExpedition((window.PARTIE_DATA || {}).Expedition, camp) : []);
const sig = { g: "", d: "" };

// (v512) LES FEUILLES DU CAMP (camp_feuilles.js) : ces pages s'écrivent aussi sur deux feuilles de parchemin, hors du
// livre ; le temps qu'elles sont sorties, `pages` les désigne, et les pages du livre attendent (pagesLivre).
let pagesLivre = null;
function surFeuilles(g, d) {
    creer();
    if (!pagesLivre) pagesLivre = pages;
    pages = { g, d };
    sig.g = ""; sig.d = "";
    maj(true);
}
function auLivre() {
    if (!pagesLivre) return;
    pages = pagesLivre; pagesLivre = null;
    sig.g = ""; sig.d = "";
    maj(true);
}
function creer() {
    if (pagesLivre) return pagesLivre;
    if (pages) return pages;
    const page = (cote) => { const el = document.createElement("div"); el.className = `page-grimoire page-papier ${cote} page-fiches page-gestion`; el.id = "grimoire-gestion-" + cote[0]; return el; };
    pages = { g: page("gauche"), d: page("droite") };
    return pages;
}
function poser() {
    const g = G();
    if (!g || typeof g.definirGestion !== "function" || !g.enPartie || !g.enPartie()) return;
    const { g: pg, d: pd } = creer();
    const avant = g.pagesGestion();
    if (avant.length === 2 && avant[0] === pg && avant[1] === pd) return;
    g.definirGestion([pg, pd]);
}
async function lireInfos(force) {
    if (!C() || !C().infosMembres) return infos;
    if (!force && Date.now() - infosLues < 15000) return infos;
    infosLues = Date.now();
    try { infos = await C().infosMembres(); } catch (e) { console.warn("[Gestion] Les membres :", e); }
    maj();
    return infos;
}

// ---------------------------------------------------------------------
//  LA PAGE DE GAUCHE : la trésorerie, les provisions, la jauge, le bilan, l'intendant
// ---------------------------------------------------------------------
function htmlGauche() {
    const camp = C() && C().lire(), P = R();
    const retour = `<button type="button" class="lien-fiche retour-gestion" data-action="gestion" data-gc="camp">‹ Le camp</button>`;
    if (!camp || !P) return `<div class="contenu-page page-gestion-gauche">
        <div class="entete-groupe">${lavis(TEINTE_GESTION, "gestion-titre")}<span class="titre-page-fiche">Gestion du camp</span></div>${FLEURON}
        <p class="fiche-attente">Le clan n'a pas encore de camp.</p></div>`;
    const partis = C().partis(), b = P.bilanDuJour(camp, infos, partis);
    const jauge = Number((camp.Ressources || {}).Jauge), terrain = (camp.Ressources || {}).Terrain || "";
    const prov = Number(camp.Provisions) || 0;
    const bloque = C().postesBloques();
    // (v514) La bourse est celle du joueur (Bourses_Joueurs[joueur]), pas celle d'un personnage.
    const bourse = Number(((window.PARTIE_DATA || {}).Bourses_Joueurs || {})[moi()]) || 0;
    // (v538) Nico : « deux petits encarts pour les Drachmes du joueur et celles du camp » ; « un double encart aussi pour
    // les ressources : celles du camp et celles de l'expédition, dans le même ordre que les Drachmes » : le joueur et
    // l'expédition à gauche, le camp à droite. Les ressources de l'expédition : son chariot.
    const chariot = Math.max(0, Math.floor(Number(((window.PARTIE_DATA || {}).Expedition || {}).Chariot) || 0));
    return `<div class="contenu-page page-gestion-gauche defile-fiche">
        <div class="entete-groupe">${lavis(TEINTE_GESTION, "gestion-titre")}<span class="titre-page-fiche">Gestion du camp</span></div>${FLEURON}
        ${retour}
        ${camp.Deplacement && camp.Deplacement.En_Cours ? `<p class="avis-gestion route-gestion">Le camp est en route depuis ${Number(camp.Deplacement.Jours) || 0} jour${(Number(camp.Deplacement.Jours) || 0) > 1 ? "s" : ""} : ${prov} ressources, −${P.coutDuDeplacement(camp, infos)} par jour ; ${Math.round(P.risqueDeLaRoute(camp, infos) * 100)} % de risque d'un événement chaque jour.</p>`
          : bloque ? `<p class="avis-gestion">Une expédition est en cours : les postes du camp ne changent pas avant son retour.</p>` : ""}
        <div class="tresor-gestion">
          <div class="case-gestion"><b data-gestion="bourse">${bourse}</b><span>Drachmes du joueur</span></div>
          <div class="case-gestion"><b data-gestion="caisse">${Number(camp.Caisse) || 0}</b><span>Drachmes du camp</span></div>
        </div>
        <div class="tresor-gestion">
          <div class="case-gestion"><b data-gestion="chariot">${chariot}</b><span>Ressources de l'expédition</span></div>
          <div class="case-gestion"><b data-gestion="provisions">${prov}</b><span>Ressources du camp</span></div>
        </div>
        ${htmlEntretien(camp, b)}
        <div class="encart-fiche encart-gestion">${cadre("ressources-gestion")}
        <div class="sous-titre-groupe">Les ressources naturelles alentour</div>
        <div class="jauge-gestion" title="La jauge des ressources naturelles autour du camp">
          <span class="barre-jauge-gestion"><i style="width:${Number.isFinite(jauge) ? Math.max(0, Math.min(100, jauge)) : 0}%"></i></span>
          <b data-gestion="jauge">${Number.isFinite(jauge) ? jauge : "?"}</b>/100
        </div>
        <p class="ligne-gestion">${terrain ? `${echapper(terrain)} · ` : ""}la chasse et la cueillette rendent <b data-gestion="rendement">${Math.round(b.rendement * 100)} %</b></p>
        </div>
        ${htmlBilan(b)}
        <!-- (v514) L'intendant se choisit dans les pages de l'expédition (grimoire_groupe.js). -->
        ${camp.Conseil_Extraordinaire ? `<p class="avis-gestion">Un conseil extraordinaire doit se réunir : ${echapper(camp.Conseil_Extraordinaire.Raison || "")}</p>` : ""}
        ${(camp.Sujets_Conseil || []).length ? `<p class="avis-gestion">Le prochain conseil devra en parler : ${(camp.Sujets_Conseil || []).map(x => echapper(x.Texte || "")).join(" ")}</p>` : ""}
        ${htmlTache(camp)}
        ${htmlRecrutement(camp)}
        ${htmlJournal(camp)}
        ${htmlOutilsDev(camp)}
        <p class="note-gestion${note.texte && Date.now() - note.le < 4000 ? " visible" : ""}" aria-live="polite">${echapper(note.texte)}</p>
      </div>`;
}
// (v538) L'ENTRETIEN : « un curseur comme dessiné à la main, avec 5 étapes ». Un trait d'encre tremblé, cinq crans
// (des ronds d'encre), le cran choisi noirci ; dessous, ce qu'il coûte et ce qu'il fait au moral.
const TRAIT_ENTRETIEN = "M14 31 C40 28 62 34 92 30 C120 27 140 33 170 31 C200 29 222 34 250 30 C276 27 296 33 326 31 C350 29 370 33 386 30";
const ROND_ENCRE = (x, y, r) => `M${x - r} ${y} C${x - r} ${y - r * 0.9} ${x + r * 0.8} ${y - r * 1.1} ${x + r} ${y - 0.2} C${x + r * 1.05} ${y + r * 0.9} ${x - r * 0.6} ${y + r * 1.15} ${x - r * 0.95} ${y + r * 0.2}`;
function htmlEntretien(camp, b) {
    const P = R(), E = P.ENTRETIEN || {}, cran = P.cranEntretien ? P.cranEntretien(camp) : 3, e = b.entretien || {};
    const xs = [30, 112, 200, 288, 370];
    const crans = [1, 2, 3, 4, 5].map((c, k) => `<g class="cran-entretien${c === cran ? " choisi" : ""}"><path d="${ROND_ENCRE(xs[k], 31, c === cran ? 11 : 7)}"/>
        <text x="${xs[k]}" y="62">${(E[c] || {}).cout ?? "?"}</text></g>`).join("");
    const boutons = [1, 2, 3, 4, 5].map((c, k) => `<button type="button" class="bouton-cran-entretien${c === cran ? " choisi" : ""}" style="left:${(xs[k] / 400 * 100).toFixed(2)}%" data-action="gestion" data-gc="entretien" data-cran="${c}"
        title="Étape ${c} : ${(E[c] || {}).cout ?? "?"} drachme${((E[c] || {}).cout || 0) > 1 ? "s" : ""} par PNJ et par jour — ${echapper((E[c] || {}).texte || "")}" aria-label="Étape ${c} de l'entretien"></button>`).join("");
    const moral = (E[cran] || {}).moral || 0;
    return `<div class="encart-fiche encart-gestion encart-entretien">${cadre("entretien-gestion")}
        <div class="sous-titre-groupe">Entretien</div>
        <div class="curseur-entretien" data-cran="${cran}">
          <svg viewBox="0 0 400 70" preserveAspectRatio="none" aria-hidden="true"><path class="trait-entretien" d="${TRAIT_ENTRETIEN}"/>${crans}</svg>
          ${boutons}
        </div>
        <p class="ligne-gestion">Étape ${cran} : <b data-gestion="entretien-pnj">${(E[cran] || {}).cout ?? "?"}</b> drachme${((E[cran] || {}).cout || 0) > 1 ? "s" : ""} par PNJ et par jour — <span class="${moral < 0 ? "moral-baisse" : moral > 0 ? "moral-hausse" : ""}">${echapper((E[cran] || {}).texte || "")}${moral ? ` (${signe(moral)})` : ""}</span></p>
        <p class="ligne-gestion petite">${e.pnj || 0} PNJ entretenu${(e.pnj || 0) > 1 ? "s" : ""} (ni le narrateur, ni vos personnages, ni ceux en expédition) : <b data-gestion="entretien">−${e.total || 0}</b> drachme${(e.total || 0) > 1 ? "s" : ""} par jour${e.economie ? ` (la cuisine en épargne ${e.economie})` : ""}.</p>
      </div>`;
}
// (v538) Nico : « le bilan du jour : on vire tout et on met combien de personnes dans chaque corps de tâches, et la
// production que ça va générer ».
function htmlBilan(b) {
    const P = R(), pt = b.parTache || {};
    const effet = { chasser: (p) => `+${p.production} ressource${p.production > 1 ? "s" : ""} par jour${b.peaux ? `, parfois une peau` : ""}`,
        cuisiner: (p) => `−${p.production} drachme${p.production > 1 ? "s" : ""} d'entretien, +${b.repas} de moral à tous`,
        soigner: (p) => p.production ? `${p.production} blessé${p.production > 1 ? "s" : ""} guéri${p.production > 1 ? "ssent" : "t"} deux fois plus vite` : "trop peu doué pour aider",
        eclaireur: (p) => `${p.production} % de chance par jour de repérer un lieu`,
        entrainer: (p) => `+${p.production} XP par jour aux recrues` };
    const lignes = Object.keys(P.TACHES).filter(t => pt[t] && pt[t].n).map(t => `<li><span>${echapper(P.TACHES[t].nom)}</span><b data-bilan="${t}">${pt[t].n}</b><small>${echapper(effet[t] ? effet[t](pt[t]) : "")}</small></li>`);
    if (b.repos) lignes.push(`<li><span>Au repos</span><b data-bilan="repos">${b.repos}</b><small>+${(P.MORAL_JOUR || {}).repos || 3} de moral par jour</small></li>`);
    return `<div class="encart-fiche encart-gestion">${cadre("bilan-gestion")}
        <div class="sous-titre-groupe">Le bilan du jour</div>
        ${lignes.length ? `<ul class="bilan-gestion">${lignes.join("")}</ul>` : `<p class="ligne-gestion petite">Personne n'est au camp.</p>`}
      </div>`;
}
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
// (v486) LA TÂCHE EN COURS, et « quand l'expédition revient au camp, on a la possibilité d'annuler la tâche en cours ».
function htmlTache(camp) {
    const mec = (window.PARTIE_DATA || {}).Mission_En_Cours;
    const tv = camp.Tache_Votee, P = R() || {};
    if (!(mec && mec.Id) && !(tv && P.TACHES_A_BOUTON && P.TACHES_A_BOUTON[tv.Type])) return "";
    const annuler = mec && mec.Id && camp.Annulation_Tache && camp.Annulation_Tache.Mission === mec.Id;
    return `<div class="sous-titre-groupe">La tâche en cours</div>
        <p class="ligne-gestion">${mec && mec.Id ? echapper(mec.Titre || "") : `${echapper(tv.Titre)} — par ${echapper(P.TACHES_A_BOUTON[tv.Type])}`}</p>
        ${annuler ? `<button type="button" class="lien-fiche annuler-tache-gestion" data-action="gestion" data-gc="annuler-tache">Annuler la tâche en cours (vote du groupe)</button>` : ""}`;
}
// (v488) LE RECRUTEMENT : un personnage créé de toutes pièces (300 drachmes), recruté pour le groupe (la caisse, après le
// vote du conseil) ou acheté par un joueur (sa bourse).
function htmlRecrutement(camp) {
    const P = R() || {}, prix = P.PRIX_PERSONNAGE || 300;
    // (v514) Nico : « enlève les titres Recruter et Ta bourse » (la bourse est dans la box des drachmes).
    // (v524) Nico : « dans gestion du camp, vire Recruter un mercenaire » (on n'a plus qu'un personnage créé à soi).
    const groupe = camp.Recrutement_Vote ? `<button type="button" class="lien-fiche recruter-gestion" data-action="gestion" data-gc="recruter-groupe"${P.peutRecruterPourLeGroupe && P.peutRecruterPourLeGroupe(camp) ? " disabled" : ""}>Créer la recrue votée au conseil (${prix} drachmes de la caisse)</button>` : "";
    return `${groupe}
        ${camp.Recrutement_En_Cours ? `<p class="ligne-gestion petite">Une recrue du clan est en train d'être créée.</p>` : ""}
`;
}
// (v500) Nico : « tous les trucs pour les dev visibles qu'en mode dev, une séparation rouge DEV, et groupés ensemble après ».
function htmlOutilsDev(camp) {
    if (!estDev()) return "";
    const prix = (R() || {}).PRIX_PERSONNAGE || 300;
    return `<div class="outils-dev-gestion">
        <div class="separation-dev-gestion"><span>DEV</span></div>
        <button type="button" class="lien-dev jour-dev-gestion" data-action="gestion" data-gc="jour-dev">Faire passer un jour au camp</button>
        <button type="button" class="lien-dev" data-action="gestion" data-gc="provisions-dev">+20 ressources au camp</button>
        <button type="button" class="lien-dev" data-action="gestion" data-gc="caisse-dev">+100 drachmes dans la caisse du camp</button>
        <button type="button" class="lien-dev" data-action="gestion" data-gc="bourse-dev">+${prix} drachmes dans ma bourse</button>
        ${htmlRecrueDev()}
      </div>`;
}
// (v500) Nico : « la liste pour sélectionner un rôle : le fond de liste en beige clair, un + vert (ou plusieurs) selon sa
// carac pour cette occupation, un ou plusieurs − s'il n'est pas bon dans le domaine » ; l'intendant aussi en beige.
// `options` : [{ valeur, nom, detail, signes, plein }].
function htmlChoix(quoi, id, libelle, bloque, options, actuel) {
    const ouvert = choix && choix.quoi === quoi && (choix.id || "") === (id || "");
    return `<div class="choix-gestion${ouvert ? " ouvert" : ""}">
        <button type="button" class="bouton-choix-gestion" data-action="gestion" data-gc="ouvrir-choix" data-quoi="${quoi}" data-id="${echapper(id || "")}"${bloque ? " disabled" : ""}>${libelle}<span class="fleche-choix">▾</span></button>
        ${ouvert ? `<ul class="liste-choix-gestion">${options.map(o => `<li><button type="button" class="option-choix-gestion${o.valeur === actuel ? " actuelle" : ""}" data-action="gestion" data-gc="choisir"
            data-quoi="${quoi}" data-id="${echapper(id || "")}" data-valeur="${echapper(o.valeur)}"${o.plein ? " disabled" : ""}><span class="nom-choix">${echapper(o.nom)}</span>${o.signes || ""}${o.detail ? `<small>${echapper(o.detail)}</small>` : ""}</button></li>`).join("")}</ul>` : ""}
      </div>`;
}
// (v514) Nico : « Les derniers jours » devient « Rapport du camp » : un résumé factuel de la dernière expédition (les
// provisions gagnées ou perdues…), la date en haut (camp_pur.js, rapportDuCamp). Sans expédition revenue : le dernier jour.
function htmlJournal(camp) {
    const r = R() && R().rapportDuCamp ? R().rapportDuCamp(camp.Dernier_Retour) : null;
    const dernier = (Array.isArray(camp.Journal) ? camp.Journal : []).slice(-1)[0];
    const date = r ? r.date : dernier ? (dernier.Date_Jeu || `Jour ${dernier.Jour || "?"}`) : "";
    const lignes = r ? r.lignes : dernier ? (dernier.Lignes || []) : [];
    if (!lignes.length) return "";
    return `<div class="sous-titre-groupe">Rapport du camp</div>
        <div class="journal-gestion rapport-camp-gestion"><div class="jour-gestion">${date ? `<b>${echapper(date)}</b>` : ""}
          <ul>${lignes.map(l => `<li>${echapper(l)}</li>`).join("")}</ul></div></div>`;
}
// (v497) Une amitié profonde (✦) ou un amour (❤) : sa marque à côté du nom (liens_forts.js).
function marqueLien(id) {
    const LF = window.LIENS_FORTS, i = LF ? LF.icone(id) : "";
    if (!i) return "";
    const type = i === LF.ICONES.amour ? "amour" : "amitie";
    return `<span class="marque-lien-fort ${type}" title="${type === "amour" ? "Un amour" : "Une amitié profonde"}">${i}</span>`;
}
// (v494) Les personnages principaux des joueurs (le cadre doré de leur portrait).
function estPrincipal(id) {
    const P = R(), persos = window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || [];
    if (!P || !P.herosPrincipal) return false;
    const choix = (window.PARTIE_DATA || {}).Heros_Principaux || {};
    return [...new Set(persos.map(h => h && h.idJoueur).filter(Boolean))].some(j => P.herosPrincipal(j, persos, choix) === id);
}
// (v494) DEV : un PNJ de la partie recruté dans le camp, gratuitement (comme le bouton des fils invisibles).
let pnjsDev = [], pnjsDevLus = 0;
async function lirePnjsDev() {
    if (!estDev() || !window.RECRUTEMENT || !window.RECRUTEMENT.pnjsHorsDuCamp || Date.now() - pnjsDevLus < 20000) return;
    pnjsDevLus = Date.now();
    try { pnjsDev = await window.RECRUTEMENT.pnjsHorsDuCamp(); maj(true); } catch (e) { console.warn("[Gestion] Les PNJ :", e); }
}
function htmlRecrueDev() {
    if (!estDev()) return "";
    lirePnjsDev();
    return `<div class="recrue-dev-gestion">
        <div class="sous-titre-groupe dev-rouge">Recruter un PNJ pour le camp, gratuitement</div>
        ${pnjsDev.length ? `<select class="select-gestion select-recrue-dev" data-gc="choix-recrue-dev">${pnjsDev.map(p => `<option value="${echapper(p.id)}">${echapper(p.nom)}</option>`).join("")}</select>
        <button type="button" class="lien-dev recruter-dev-gestion" data-action="gestion" data-gc="recruter-dev">Le faire entrer au camp</button>`
          : `<p class="ligne-gestion petite dev-rouge">Aucun PNJ de la partie hors du camp.</p>`}
      </div>`;
}
const nomDe = (id, camp) => ((infos[id] || {}).nom) || (((camp || {}).Membres || {})[id] || {}).Nom || id;

// ---------------------------------------------------------------------
//  LA PAGE DE DROITE : les membres du camp et leur tâche
// ---------------------------------------------------------------------
function htmlMembre(id, camp, partis, bloque) {
    const P = R(), mb = camp.Membres[id] || {}, i = infos[id] || {};
    const moral = Number.isFinite(Number(mb.Moral)) ? Number(mb.Moral) : 60;
    const themes = P.estThemes(id, mb), parti = !themes && (partis.includes(id) || enExpe(camp).includes(id));
    // (v514) Nico : « cache les avatars des membres en expédition » : leur portrait ne s'affiche pas (le tampon reste).
    const portrait = parti ? "" : i.portrait ? `<img src="${echapper(i.portrait)}" alt="" draggable="false">` : `<span>${echapper(String(nomDe(id, camp)).slice(0, 1).toUpperCase())}</span>`;
    // (v514) Nico : « le nom de mes propres personnages en rouge ».
    const mien = !!i.joueur && i.joueur === moi() && (i.heros || i.incarne);
    // (v494) À qui appartient le héros ; son joueur en fait son personnage principal d'une case (les siens seulement).
    const nomJoueur = (j) => j === moi() ? "toi" : ((typeof window.nomDuJoueurLivre === "function" && window.nomDuJoueurLivre(j)) || "un joueur");
    const qui = themes ? "Le narrateur du clan" : i.heros ? `Héros${i.joueur ? ` de ${nomJoueur(i.joueur)}` : ""}` : (i.occupation || "Membre du clan");
    const principal = estPrincipal(id);
    const casePrincipal = i.heros && i.joueur && i.joueur === moi()
        ? `<label class="principal-gestion"><input type="checkbox" data-gc="principal" data-id="${echapper(id)}"${principal ? " checked disabled" : ""}> Personnage principal</label>` : "";
    const vouluBrut = (brouillons[id] && brouillons[id].tache) !== undefined ? brouillons[id].tache : (mb.Tache || "");
    const voulu = P.TACHES[vouluBrut] ? vouluBrut : "";   // (v538) une tâche retirée (cueillir, forger, commercer) : le repos
    let controle;
    if (themes) controle = `<span class="tache-fixe">Part avec chaque expédition</span>`;
    else if (parti) controle = "";
    else {
        const options = [{ valeur: "", nom: "Repos", detail: "+3 de moral par jour" }].concat(Object.keys(P.TACHES).map(t => {
            const T = P.TACHES[t], m = P.mDeTache(t, i.caracs);
            const plein = T.max && Object.keys(camp.Membres).filter(x => x !== id && camp.Membres[x].Tache === t).length >= T.max && voulu !== t;
            return { valeur: t, nom: T.nom, signes: signesTache(m), detail: `${P.detailDeTache ? P.detailDeTache(t) : P.caracsDeTache ? P.caracsDeTache(t) : ""}${plein ? " — complet" : ""}`, plein };
        }));
        const libelle = voulu ? `${echapper(P.TACHES[voulu].nom)} ${signesTache(P.mDeTache(voulu, i.caracs))}` : "Repos";
        controle = htmlChoix("tache", id, libelle, bloque, options, voulu);
        if (voulu === "entrainer") controle += htmlRecrue(id, camp, partis, bloque, mb);
    }
    const histo = (Array.isArray(mb.Moral_Historique) ? mb.Moral_Historique : []).slice(-1)[0];
    // (v500) Parler en privé (un PNJ du camp, resté au camp) ; DEV : le renvoyer du camp.
    const parler = !parti && !i.heros && window.DISCUSSION && window.DISCUSSION.ouvrir
        ? `<button type="button" class="parler-gestion" data-action="gestion" data-gc="parler" data-id="${echapper(id)}" title="Lui parler en privé" aria-label="Lui parler en privé">💬</button>` : "";
    const renvoyer = estDev() && !themes ? `<button type="button" class="renvoyer-gestion" data-action="gestion" data-gc="renvoyer-dev" data-id="${echapper(id)}" title="Le renvoyer du camp (DEV)" aria-label="Le renvoyer du camp (DEV)">−</button>` : "";
    return `<li class="membre-gestion${parti ? " parti" : ""}" data-membre="${echapper(id)}">
        ${parti ? `<span class="tampon-expedition">En Expédition</span>` : ""}
        ${parler || renvoyer ? `<span class="coin-membre-gestion">${parler}${renvoyer}</span>` : ""}
        <button type="button" class="portrait-gestion${principal ? " principal" : ""}" data-action="gestion" data-gc="ame" data-id="${echapper(id)}" title="Ses fils invisibles${principal ? " — personnage principal d'un joueur" : ""}">${portrait}</button>
        <div class="corps-membre-gestion">
          <div class="ligne-nom-gestion"><button type="button" class="nom-gestion${mien ? " mien" : ""}" data-action="gestion" data-gc="fiche" data-id="${echapper(id)}" title="Sa fiche">${echapper(nomDe(id, camp))}</button>${marqueLien(id)}
            <span class="qui-gestion">${echapper(qui)} · niv. ${Number(i.niveau) || 1}</span>${camp.Intendant === id ? `<span class="badge-intendant est-intendant">intendant</span>` : ""}</div>
          <div class="moral-gestion" title="Moral : ${moral}/100 (${echapper(P.effetDuMoral(moral))})${histo ? ` — dernier changement : ${histo.Delta > 0 ? "+" : ""}${histo.Delta}, ${echapper(histo.Raison)}` : ""}">
            <span>Moral</span><span class="barre-moral-gestion${moral < 30 ? " bas" : moral >= 80 ? " haut" : ""}"><i style="width:${moral}%"></i></span><b>${moral}</b></div>
          ${htmlRetablissement(id, i)}
          <div class="tache-gestion">${controle}</div>
          ${casePrincipal}
          ${i.incarne && i.joueur ? `<div class="classe-gestion">Classe : ${echapper(i.classe || "—")}${i.joueur ? ` · joué par ${echapper(i.joueur === moi() ? "toi" : ((typeof window.nomDuJoueurLivre === "function" && window.nomDuJoueurLivre(i.joueur)) || "un joueur"))}` : ""}</div>` : ""}
          ${!i.heros && !(i.incarne && i.joueur) && !themes && !parti ? `<div class="classe-gestion">Classe : <b>${echapper(i.classe || "—")}</b>
            <button type="button" class="lien-fiche choisir-classe-gestion" data-action="gestion" data-gc="choisir-classe" data-id="${echapper(id)}">${i.classe ? "Changer" : "Choisir sa classe"}</button></div>` : ""}
        </div></li>`;
}
// (v504) Nico : « quand il y a une blessure sur un personnage, faire apparaître sa jauge de rétablissement sous la jauge
// de moral » (blessures.js, retablissement) : la part guérie, et les jours qui restent.
function htmlRetablissement(id, i) {
    if (typeof window.retablissement !== "function" || typeof window.blessuresDuPerso !== "function") return "";
    const h = (window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || []).find(x => x && x.idPersonnage === id);
    const r = window.retablissement(window.blessuresDuPerso(h || (i.fiche || {})));
    if (!r) return "";
    const pct = Math.round(r.pct * 100);
    return `<div class="retablissement-gestion" title="${echapper(r.nom)} : encore ${r.jours} jour${r.jours > 1 ? "s" : ""} de repos (${pct} % guéri)">
            <span>Rétablissement</span><span class="barre-retablissement-gestion"><i style="width:${pct}%"></i></span><b>${r.jours} j</b></div>`;
}
function htmlRecrue(id, camp, partis, bloque, mb) {
    const P = R(), nE = Number((infos[id] || {}).niveau) || 1;
    const possibles = Object.keys(camp.Membres).filter(r => r !== id && !partis.includes(r) && !P.estThemes(r, camp.Membres[r]) && (Number((infos[r] || {}).niveau) || 1) < nE);
    const choisie = (brouillons[id] && brouillons[id].recrue) || mb.Recrue || "";
    if (!possibles.length) return `<span class="avis-gestion petit">Personne au camp n'a un niveau inférieur au sien.</span>`;
    return `<select class="select-gestion select-recrue" data-gc="recrue" data-id="${echapper(id)}"${bloque ? " disabled" : ""}>
        <option value="">— sa recrue —</option>${possibles.map(r => `<option value="${echapper(r)}"${choisie === r ? " selected" : ""}>${echapper(nomDe(r, camp))} (niv. ${Number((infos[r] || {}).niveau) || 1})</option>`).join("")}</select>`;
}
// (v532) Le trait d'encre qui sépare deux tâches : une ligne ondulée, un losange au milieu, deux vrilles.
const DESSIN_SEPARATION = `<svg class="trait-separation-tache" viewBox="0 0 300 22" preserveAspectRatio="none" aria-hidden="true">
    <path class="trait" d="M6 11 C40 6 80 15 118 11 C128 10 134 8 140 11 M160 11 C166 14 172 12 182 11 C220 7 260 16 294 11"/>
    <path class="vrille" d="M140 11 C136 4 128 5 129 10 C130 14 136 13 135 9 M160 11 C164 18 172 17 171 12 C170 8 164 9 165 13"/>
    <path class="losange" d="M150 4 L156 11 L150 18 L144 11 Z"/></svg>`;
let groupesAffiches = new Set();
function htmlDroite() {
    const camp = C() && C().lire(), P = R();
    if (!camp || !P) return `<div class="contenu-page page-gestion-droite"></div>`;
    const partis = C().partis(), bloque = C().postesBloques();
    const loin = new Set([...partis, ...enExpe(camp)]);
    // (v514) Nico : « les membres classés par tâche, dans l'ordre de la liste de choix ; ceux au repos tout en bas, avant le
    // narrateur, tout en bas ; par ordre alphabétique dans une même tâche » (ceux en expédition, entre le repos et le narrateur).
    const ordreTaches = Object.keys(P.TACHES), n = ordreTaches.length;
    const ordre = (id) => { const mb = camp.Membres[id] || {};
        if (P.estThemes(id, mb)) return n + 3;
        if (loin.has(id)) return n + 2;
        const t = ordreTaches.indexOf(mb.Tache || "");
        return t >= 0 ? t : n + 1; };
    const ids = Object.keys(camp.Membres || {}).sort((a, b) => ordre(a) - ordre(b) || String(nomDe(a, camp)).localeCompare(String(nomDe(b, camp)), "fr"));
    const ici = ids.filter(id => !loin.has(id)).length;
    // (v532) Nico : « sépare par un dessin les membres selon leurs tâches dans le camp ; fais apparaître / disparaître ce
    // dessin selon les tâches ». Un trait d'encre et le nom de la tâche avant chaque groupe ; un groupe qui naît se
    // dessine, un groupe qui se vide s'efface (le narrateur, tout en bas, n'en a pas).
    const groupe = (id) => { const mb = camp.Membres[id] || {};
        if (P.estThemes(id, mb)) return "";
        if (loin.has(id)) return "expedition";
        return ordreTaches.includes(mb.Tache || "") ? mb.Tache : "repos"; };
    const rang = (k) => k === "expedition" ? n + 2 : k === "repos" ? n + 1 : ordreTaches.indexOf(k);
    const titreGroupe = (k) => k === "expedition" ? "En expédition" : k === "repos" ? "Au repos" : (P.TACHES[k] || {}).nom || k;
    const presents = [...new Set(ids.map(groupe).filter(Boolean))];
    const partants = [...groupesAffiches].filter(k => !presents.includes(k));
    const nouveaux = new Set(presents.filter(k => !groupesAffiches.has(k)));
    groupesAffiches = new Set(presents);
    if (partants.length) setTimeout(() => maj(true), 700);   // le trait effacé, la liste se resserre
    const separation = (k, classe) => `<li class="separation-tache${classe ? " " + classe : ""}" data-groupe="${echapper(k)}" aria-hidden="true">
        <span class="nom-separation-tache">${echapper(titreGroupe(k))}</span>${DESSIN_SEPARATION}</li>`;
    const lignes = [];
    let avant = null;
    const fantomes = partants.slice().sort((a, b) => rang(a) - rang(b));
    const poserFantomes = (jusque) => { while (fantomes.length && rang(fantomes[0]) < jusque) lignes.push(separation(fantomes.shift(), "disparait")); };
    ids.forEach(id => {
        const k = groupe(id);
        if (k && k !== avant) { poserFantomes(rang(k)); lignes.push(separation(k, nouveaux.has(k) ? "apparait" : "")); }
        if (!k) poserFantomes(Infinity);
        avant = k;
        lignes.push(htmlMembre(id, camp, partis, bloque));
    });
    poserFantomes(Infinity);
    return `<div class="contenu-page page-gestion-droite defile-fiche">
        <div class="entete-groupe">${lavis(TEINTE_MEMBRES, "membres-camp-titre")}<span class="titre-page-fiche">Les membres du camp</span></div>${FLEURON}
        <div class="compte-suiveurs">${ids.length} membre${ids.length > 1 ? "s" : ""}${ici !== ids.length ? `, dont ${ici} au camp` : ""}</div>
        <ul class="liste-membres-gestion">${lignes.join("")}</ul>
      </div>${(window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.FLECHE_DEFILE) || ""}`;
}

function maj(force) {
    if (!pages) return;
    const camp = C() && C().lire();
    const base = JSON.stringify([camp, infos, brouillons, C() && C().postesBloques && C().postesBloques(), C() && C().partis && C().partis(), (window.PARTIE_DATA || {}).Mission_En_Cours || null, (window.PARTIE_DATA || {}).Bourses_Joueurs || null, (window.PARTIE_DATA || {}).Expedition || null, choix, estDev(), window.LIENS_FORTS ? window.LIENS_FORTS.liste().map(l => l.id + ":" + l.fort.type) : null]);
    const actif = document.activeElement;
    // Ne pas redessiner sous les doigts de celui qui tape une quantité.
    if (!force && actif && pages.d.contains(actif) && actif.matches("input")) return;
    const sg = base + note.texte + (Date.now() - note.le < 4000);
    // (v505) Nico : « quand on clique sur un des menus déroulants, ça remonte en haut de page ; ça devrait rester là où
    // on est » : la page redessinée garde son défilement.
    const redessiner = (page, html) => {
        const avant = page.querySelector(".defile-fiche"), haut = avant ? avant.scrollTop : 0;
        page.innerHTML = html;
        const apres = page.querySelector(".defile-fiche");
        if (apres && haut) apres.scrollTop = haut;
    };
    if (force || sg !== sig.g) { sig.g = sg; redessiner(pages.g, htmlGauche()); }
    if (force || base !== sig.d) { sig.d = base; glisserMembres(pages.d, () => redessiner(pages.d, htmlDroite())); }
}
// (v514) Nico : « quand on change la tâche d'un membre, il glisse jusqu'à sa nouvelle place » : chaque membre part de son
// ancienne position et glisse vers la nouvelle (FLIP).
function glisserMembres(page, dessiner) {
    const places = (p) => new Map([...p.querySelectorAll(".membre-gestion[data-membre]")].map(li => [li.dataset.membre, li.getBoundingClientRect().top]));
    const avant = places(page);
    dessiner();
    if (!avant.size) return;
    page.querySelectorAll(".membre-gestion[data-membre]").forEach(li => {
        const a = avant.get(li.dataset.membre);
        if (a === undefined || typeof li.animate !== "function") return;
        const d = a - li.getBoundingClientRect().top;
        if (Math.abs(d) > 2) li.animate([{ transform: `translateY(${d}px)` }, { transform: "translateY(0)" }], { duration: 450, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    });
}
// Un mot, puis la page suit la base (l'écoute de la partie revient juste après l'écriture).
function noter(texte) { note = { texte, le: Date.now() }; maj(true); setTimeout(() => maj(), 300); setTimeout(() => maj(), 4100); }

// ---------------------------------------------------------------------
//  LES GESTES
// ---------------------------------------------------------------------
async function agir(cible) {
    const gc = cible.dataset.gc, id = cible.dataset.id;
    if (gc === "ouvrir-choix") {
        son();
        const q = { quoi: cible.dataset.quoi, id: id || "" };
        choix = choix && choix.quoi === q.quoi && choix.id === q.id ? null : q;
        return maj(true);
    }
    if (gc === "choisir") {
        choix = null;
        return surChangement({ dataset: { gc: cible.dataset.quoi, id: id || undefined }, value: cible.dataset.valeur || "" });
    }
    // (v503) Sa classe : la première page des classes de la création ; validée, retour aux membres du camp.
    if (gc === "choisir-classe") {
        const f = (infos[id] || {}).fiche || {};
        son();
        if (window.GRIMOIRE_CREATION && window.GRIMOIRE_CREATION.commencer({ pourPnj: { id, nom: nomDe(id, C().lire()), race: f.Race || "Humain", genre: f.Genre || null } })) return;
        return noter("Le choix des classes n'est pas disponible.");
    }
    if (gc === "parler") {
        const f = (infos[id] || {}).fiche || {};
        son();
        if (window.DISCUSSION && window.DISCUSSION.ouvrir) window.DISCUSSION.ouvrir({ id, nom: nomDe(id, C().lire()), fiche: f, depuis: "" });
        return;
    }
    if (gc === "renvoyer-dev") {
        if (!estDev() || !confirm(`Renvoyer ${nomDe(id, C().lire())} du camp ? (DEV)`)) return;
        son();
        const refus = C().renvoyerDuCampDev ? await C().renvoyerDuCampDev(id) : "Indisponible.";
        return noter(refus || `${nomDe(id, C().lire())} a quitté le camp.`);
    }
    if (gc === "provisions-dev" || gc === "caisse-dev") {
        son();
        const refus = C().ajouterAuCampDev ? await C().ajouterAuCampDev(gc === "provisions-dev" ? { provisions: 20 } : { caisse: 100 }) : "Indisponible.";
        return noter(refus || (gc === "provisions-dev" ? "+20 ressources au camp (DEV)." : "+100 drachmes dans la caisse (DEV)."));
    }
    if (gc === "entretien") {
        son();
        const c = Number(cible.dataset.cran), E = (R() || {}).ENTRETIEN || {};
        const refus = C().choisirEntretien ? await C().choisirEntretien(c) : "Indisponible.";
        return noter(refus || `Entretien, étape ${c} : ${(E[c] || {}).texte || ""}.`);
    }
    if (gc === "camp") { son(); if (window.CAMP_SCENE) window.CAMP_SCENE.ouvrir(); return; }
    if (gc === "recruter-dev") {
        son();
        const sel = document.querySelector(".page-gestion .select-recrue-dev"), pnj = sel && sel.value;
        if (!pnj || !window.RECRUTEMENT) return;
        const refus = await window.RECRUTEMENT.rejoindreLeCamp(pnj, { type: "invite", par: moi() });
        pnjsDevLus = 0; pnjsDev = pnjsDev.filter(p => p.id !== pnj);
        noter(refus || "Il rejoint le camp.");
        setTimeout(() => lireInfos(true), 300);
        return;
    }
    if (gc === "ame") {
        son();
        marquerRetour("liens");
        if (window.GRIMOIRE_LIENS) window.GRIMOIRE_LIENS.ouvrir({ id, nom: nomDe(id, C().lire()), depuisGestion: true, exact: true });
        return;
    }
    // (v491) Son nom : sa fiche de personnage (un héros, ou un personnage du camp qui a sa fiche d'aventurier) ; un PNJ
    // qui n'en a pas encore : ses fils invisibles.
    if (gc === "fiche") {
        son();
        let aSaFiche = (window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || []).some(h => h && h.idPersonnage === id);
        // (v503) Un PNJ du camp sans fiche d'aventurier (recruté avant la v503) : elle est créée (comme quand on l'incarne).
        const mb = (C().lire().Membres || {})[id];
        if (!aSaFiche && mb && !R().estThemes(id, mb) && window.RECRUTEMENT && window.RECRUTEMENT.assurerFiche) aSaFiche = !(await window.RECRUTEMENT.assurerFiche(id));
        if (aSaFiche && window.GRIMOIRE_FICHES) { marquerRetour("fiches"); window.GRIMOIRE_FICHES.ouvrir(id); return; }
        marquerRetour("liens");
        if (window.GRIMOIRE_LIENS) window.GRIMOIRE_LIENS.ouvrir({ id, nom: nomDe(id, C().lire()), depuisGestion: true, exact: true });
        return;
    }
    if (gc === "recruter-groupe") {   // (v524) plus d'achat de personnage (« Recruter un mercenaire » retiré)
        son();
        const X = window.RECRUTEMENT;
        if (!X) return;
        const refus = await X.recruterPourLeGroupe();
        return noter(refus || "La recrue du clan t'attend : crée-la (elle sera jouable par tous).");
    }
    if (gc === "bourse-dev") { son(); if (window.RECRUTEMENT) await window.RECRUTEMENT.remplirBourseDev(); return noter("Ta bourse est remplie (DEV)."); }
    if (gc === "annuler-tache") {
        son();
        const r = window.TACHE_EN_COURS ? await window.TACHE_EN_COURS.annulerTache() : null;
        return noter(r && r.abandon ? "La tâche est abandonnée." : r ? "Le vote pour annuler la tâche est lancé : chacun doit l'accepter (Tâche en cours)." : "La tâche n'a pas pu être annulée.");
    }
    if (gc === "jour-dev") {
        if (!estDev() || !C().journeeDuCamp) return;
        son();
        const r = await C().journeeDuCamp({ cle: "dev_" + Date.now() });
        return noter(r ? r.journal.join(" ") : "La journée n'a pas pu passer.");
    }
}
async function surChangement(el) {
    const gc = el.dataset.gc, id = el.dataset.id;
    if (gc === "principal") {
        son();
        if (!el.checked) { el.checked = true; return; }
        const ok = window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.definirHerosPrincipal ? await window.GRIMOIRE_FICHES.definirHerosPrincipal(id) : false;
        noter(ok ? `${nomDe(id, C().lire())} est ton personnage principal.` : "Ce personnage ne peut pas être ton personnage principal.");
        return maj(true);
    }
    if (gc === "choix-recrue-dev") return;
    if (gc === "tache") {
        son();
        const t = el.value || "";
        // Entraîner demande un détail (la recrue) avant d'être donné.
        if (t === "entrainer") { brouillons[id] = { tache: t }; return maj(true); }
        delete brouillons[id];
        const refus = await C().assignerTache(id, t || null);
        if (refus) { noter(refus); return maj(true); }
        return noter(t ? `${nomDe(id, C().lire())} : ${R().TACHES[t].nom.toLowerCase()}.` : `${nomDe(id, C().lire())} se repose.`);
    }
    if (gc === "recrue") {
        son();
        if (!el.value) return;
        const refus = await C().assignerTache(id, "entrainer", { recrue: el.value });
        if (refus) return noter(refus);
        delete brouillons[id];
        return noter(`${nomDe(id, C().lire())} entraîne ${nomDe(el.value, C().lire())}.`);
    }
}
document.addEventListener("change", (ev) => {
    const el = ev.target && ev.target.closest && ev.target.closest(".page-gestion [data-gc]");
    if (el) surChangement(el);
});

// ---------------------------------------------------------------------
//  ALLER À LA GESTION
// ---------------------------------------------------------------------
function ouvrir() {
    // (v512) Le livre reprend ses pages si elles étaient sur les feuilles du camp.
    if (window.CAMP_FEUILLES && window.CAMP_FEUILLES.ouvertes()) window.CAMP_FEUILLES.fermer(true);
    if (pagesLivre) auLivre();
    const g = G();
    if (!g || !g.enPartie || !g.enPartie() || typeof g.definirGestion !== "function") return false;
    poser();
    brouillons = {};
    maj(true);
    lireInfos(true);
    const aller = (essai) => {
        const i = g.indexDe(pages.g);
        if (i < 0) { if (essai < 30) setTimeout(() => aller(essai + 1), 100); return; }
        g.allerALaPage(i);
    };
    aller(0);
    return true;
}
function ouverte() {
    const g = G(), pf = g && g.pageFlip && g.pageFlip();
    if (!pages || !pf || !g.ouvert || !g.ouvert() || !g.enPartie()) return false;
    const i = g.indexDe(pages.g), ici = pf.getCurrentPageIndex();
    return i >= 0 && (ici === i || ici === i + 1);
}
// (v495) LE RETOUR À LA GESTION : une fiche ou des fils invisibles ouverts depuis la gestion, tourner la page en arrière
// (au-delà de leur première page) ramène à la gestion — les fils invisibles, rangés après les fiches, y tombaient sinon.
let retour = null, ecouteRetour = false;
function marquerRetour(quoi) {
    retour = { quoi, le: Date.now() };
    const g = G(), e = g && g.ecran && g.ecran();
    if (ecouteRetour || !e) return;
    ecouteRetour = true;
    e.addEventListener("grimoire-page", (ev) => {
        const gg = G();
        if (!retour || !gg || !pages) return;
        const premieres = retour.quoi === "liens" ? (gg.pagesLiens ? gg.pagesLiens() : []) : (gg.pagesFiches ? gg.pagesFiches() : []);
        const i0 = premieres.length ? gg.indexDe(premieres[0]) : -1, ig = gg.indexDe(pages.g), i = Number(ev.detail && ev.detail.index);
        if (i0 < 0 || ig < 0 || !Number.isFinite(i)) { retour = null; return; }
        if (i >= i0) { retour.arrive = true; return; }   // arrivé sur la fiche (ou les fils), ou plus loin
        if (!retour.arrive) return;                         // le livre tourne encore vers la page ouverte
        retour = null;
        if (i !== ig && i !== ig + 1) gg.allerALaPage(ig);
    });
}
// La veille : en partie et avec un camp, la double page est dans le livre ; ouverte, elle suit la base.
setInterval(() => {
    if (document.hidden) return;
    try {
        const g = G();
        if (!g || !g.enPartie || !g.enPartie() || !(C() && C().lire())) return;
        poser();
        if (ouverte()) { lireInfos(false); maj(); }
    } catch (e) { console.warn("Le livre : la gestion du camp", e); }
}, 1000);

window.GESTION_CAMP = { ouvrir, ouverte, agir, surFeuilles, auLivre, classesPages: () => creer().g.className, maj: () => maj(true), pages: () => (pages ? [pages.g, pages.d] : []), lireInfos, infos: () => infos };
