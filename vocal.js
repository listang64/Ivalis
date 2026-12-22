// =========================================================================
//  IVALIS — LE CHAT VOCAL DE LA TABLE (v396)
// =========================================================================
//  Nico : « un papier qui sort côté gauche bas du livre, avec les noms des
//  joueurs présents dans la partie. Un point rouge style magique si le micro
//  n'est pas mis, vert s'il est bon ; quand il parle, ça devient plus vert. Un
//  truc pour couper son micro ou couper le son. Quand le narrateur écrit, tant
//  qu'on n'a pas cliqué sur Lecture terminée, le son des autres baisse un peu.
//  Le micro se coupe quand on dicte son RP (les autres n'entendent pas ce
//  qu'on écrit) : là, un point violet magique. » 4 joueurs au plus, un bouton
//  « Rejoindre » sur le papier.
//
//  COMMENT : WebRTC, de poste à poste (chacun parle directement aux 3 autres :
//  rien ne passe par un serveur, donc gratuit). Pour se trouver, les postes
//  s'échangent leurs « offres » par Firestore :
//    Vocal/{partie}/Presents/{joueur} — qui est dans le vocal (Etat, Vu, Session)
//    Vocal/{partie}/Signaux/{auto}    — offre / réponse / ice, lus puis effacés
//    Vocal/{partie}/EnJeu/{joueur}    — (v396) qui a la partie ouverte : son nom
//                                       en noir sur le papier, grisé sinon
//  Des deux postes d'une paire, celui dont l'identifiant est le plus petit
//  appelle l'autre (jamais deux appels croisés). Le son des autres passe par
//  Web Audio : un volume par joueur (sourdine, lecture), et l'écoute du niveau
//  (le point s'allume quand il parle).
//
//  Le site doit être servi en HTTPS (GitHub Pages l'est) : sans lui, le
//  navigateur refuse le micro. Les serveurs STUN de Google suffisent à la
//  plupart des connexions ; un relais TURN (réseaux d'entreprise, 4G stricte)
//  peut s'ajouter dans Firestore : Vocal_Config/ice, { Serveurs: [...] }.
//
//  (v655) Pendant « Paroles » (RP oral), les autres reçoivent la voix du
//  personnage : le micro passe par voix_moteur.js avant de partir (prendreVoix).
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { collection, doc, setDoc, deleteDoc, addDoc, getDoc, onSnapshot, query, where } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const MAX_JOUEURS = 4;
const BATTEMENT_MS = 15000;              // « je suis là », toutes les 15 s
const ABSENT_MS = 50000;                 // sans nouvelles depuis 50 s : parti
const VOLUME_LECTURE = 0.35;             // le son des autres pendant la lecture
const SEUIL_PAROLE = 0.03;               // le niveau (RMS) au-delà duquel on parle
const TENUE_PAROLE_MS = 350;             // le point reste allumé entre deux mots
// (v511) Nico : « à trois, des fois un des joueurs n'entend plus les autres et est obligé de se déconnecter et
// reconnecter du chat vocal ». Ce que le vocal fait désormais tout seul (verifierPairs, toutes les 5 s) :
//  · une liaison « déconnectée » plus de COUPURE_MS, ou tombée : refermée, et rappelée (celui qui ne rappelle pas
//    demande à l'autre de le faire : signal « relance ») ;
//  · une liaison qui ne reçoit plus rien d'un joueur dont le micro est ouvert (SILENCE_MS) : refaite ;
//  · le son de la page (Web Audio) suspendu par le navigateur (une dictée, une autre appli, l'iPad mis en veille) :
//    relancé, au besoin au prochain toucher ;
//  · chaque appel a son numéro (« Appel ») : les morceaux de route (ice) d'un nouvel appel n'allaient plus se
//    perdre dans l'ancienne liaison, et une offre refait toujours la liaison à neuf.
const COUPURE_MS = 8000;
const SILENCE_MS = 20000;
const ICE_PAR_DEFAUT = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

const moi = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const frais = (p) => !!p && Date.now() - (Number(p.Vu) || 0) < ABSENT_MS;
// (v404) LE VOLUME DE CHAQUE JOUEUR. Nico : « à côté des noms des joueurs, un petit
// bouton : quand on clique, s'ouvre, fluide, une tirette pour régler le volume de ce
// joueur précisément ». De 0 à 150 %, par-dessus la sourdine et la lecture ; il est
// propre à ce poste (le navigateur s'en souvient : rien ne passe par la base).
const CLE_VOLUMES = "ivalis_vocal_volumes";
function lireVolumesVoix() {
    try { const o = JSON.parse(localStorage.getItem(CLE_VOLUMES) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; }
}
function garderVolumesVoix() { try { localStorage.setItem(CLE_VOLUMES, JSON.stringify(v.volumesVoix)); } catch (e) {} }
const volumeReglé = (id) => { const x = Number(v.volumesVoix[id]); return Number.isFinite(x) ? Math.max(0, Math.min(1.5, x)) : 1; };

const v = {
    partie: null, el: null,
    presents: {},                        // idJoueur -> { Nom, Etat, Vu, Session }
    enJeu: {},                           // idJoueur -> { Nom, Vu } : la partie ouverte
    voixConnues: null,                   // (v401) les voix déjà là : qui arrive, qui part
    volumesVoix: lireVolumesVoix(),      // (v404) le volume de chaque joueur, réglé ici (1 = 100 %)
    reglageOuvert: null,                 // (v404) le joueur dont la tirette est sortie
    ecouteEnJeu: null, battementJeu: null,
    ecoutePresents: null, ecouteSignaux: null, lente: null, battement: null, boucle: null,
    rejoint: false, session: "", ice: ICE_PAR_DEFAUT,
    flux: null, piste: null, micro: "aucun",       // "ok" | "refuse" | "aucun"
    coupe: false, sourdine: false, dictee: false, lecture: false, muets: new Set(),
    pairs: new Map(), attente: [], file: Promise.resolve(),
    ctx: null, analyseLocale: null, sourceLocale: null, parleMoi: false, parleMoiJusqua: 0,
    masque: null,                        // (v655) la voix du personnage : { pret, filtre, piste, parle, retour }
    note: ""
};

// ---------------------------------------------------------------------
//  LE PAPIER
// ---------------------------------------------------------------------
const SVG_MICRO = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2c-1.7 0-2.9 1.3-2.9 2.9v5.6c0 1.7 1.3 2.9 2.9 2.9s2.9-1.3 2.9-2.9V6.1c0-1.6-1.2-2.9-2.9-2.9z"/><path d="M6.2 10.9c0 3.4 2.6 6 5.8 6s5.8-2.6 5.8-6M12 17v3.6M8.8 20.7h6.5"/><path class="barre" d="M4.5 3.8l15 16.6"/></svg>`;
const SVG_HAUT_PARLEUR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.6 9.4h3.6l4.6-4v13.2l-4.6-4H3.6z"/><path d="M14.8 9.6c1.3 1.3 1.3 3.5 0 4.8M17.2 7.4c2.5 2.6 2.5 6.6 0 9.2M19.6 5.2c3.6 3.8 3.6 9.8 0 13.6"/></svg>`;
// (v535) Le filet d'or sous les joueurs : deux traits qui pointent vers un laurier, au milieu.
const SVG_ORNEMENT = `<svg class="vocal-ornement" viewBox="0 0 1100 48" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <path class="filet" d="M0 24 H492 M1100 24 H608"/>
    <path class="pointe" d="M474 16 L498 24 L474 32 L482 24 Z M626 16 L602 24 L626 32 L618 24 Z"/>
    <path class="laurier" d="M550 44 C530 41 516 28 518 8 M550 44 C570 41 584 28 582 8"/>
    <path class="feuille" d="M531 38 c-9 1 -14 -3 -16 -8 c7 -2 13 1 16 8z M524 29 c-8 -1 -12 -6 -12 -11 c7 0 11 4 12 11z M520 19 c-6 -3 -8 -8 -7 -13 c6 2 8 7 7 13z
      M569 38 c9 1 14 -3 16 -8 c-7 -2 -13 1 -16 8z M576 29 c8 -1 12 -6 12 -11 c-7 0 -11 4 -12 11z M580 19 c6 -3 8 -8 7 -13 c-6 2 -8 7 -7 13z
      M541 42 c-6 3 -11 2 -14 -1 c4 -3 9 -3 14 1z M559 42 c6 3 11 2 14 -1 c-4 -3 -9 -3 -14 1z"/></svg>`;
const SVG_CASQUE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 15.4v-3.2c0-4.4 3.5-7.9 7.8-7.9s7.8 3.5 7.8 7.9v3.2"/><path d="M4.2 14.2h2.6c.6 0 1 .4 1 1v4c0 .6-.4 1-1 1H5.2c-.6 0-1-.4-1-1zM19.8 14.2h-2.6c-.6 0-1 .4-1 1v4c0 .6.4 1 1 1h1.6c.6 0 1-.4 1-1z"/><path class="barre" d="M4.5 3.8l15 16.6"/></svg>`;

// (v535) Nico : « la refonte du menu son : exactement ce bandeau ». Le vocal ne vit plus sur un papier : il se pose
// à gauche du bandeau du son (son_postit.js), qui descend du haut de l'écran quand on touche le bouton rond : le
// casque, le micro (ou « Rejoindre »), les joueurs séparés par un trait d'or, chacun avec son haut-parleur (qui
// ouvre sa réglette), et dessous le filet d'or au laurier.
function zoneDuBandeau() {
    const z = document.getElementById("bandeau-vocal");
    if (z) return z;
    return window.SON_POSTIT && typeof window.SON_POSTIT.zoneVocal === "function" ? window.SON_POSTIT.zoneVocal() : null;
}
// Le bandeau (re)construit après le vocal : il y reprend sa place.
function poser() {
    if (!v.el) return;
    const z = zoneDuBandeau();
    if (z && v.el.parentNode !== z) z.appendChild(v.el);
}
function creerPapier() {
    if (v.el) return;
    const zone = zoneDuBandeau();
    if (!zone) { setTimeout(() => { if (v.partie && !v.el) creerPapier(); }, 300); return; }
    const bord = document.createElement("div");
    bord.className = "vocal-bandeau";
    bord.id = "vocal-bandeau";
    bord.setAttribute("aria-label", "La voix de la table");
    bord.innerHTML = `<div class="vocal-ligne">
          <div class="vocal-actions" id="vocal-actions"></div>
          <ul class="vocal-joueurs" id="vocal-joueurs"></ul>
        </div>${SVG_ORNEMENT}
        <div class="vocal-pied"><p class="vocal-note" id="vocal-note"></p><div class="vocal-fin" id="vocal-fin"></div></div>`;
    zone.appendChild(bord);
    v.el = bord;
    toucher(bord, (cible) => {
        const b = cible.closest("[data-vocal]");
        if (!b) return;
        const a = b.dataset.vocal;
        if (a === "rejoindre") rejoindre();
        else if (a === "quitter") quitter();
        else if (a === "micro") couperMicro();
        else if (a === "casque") basculerSourdine();
        else if (a === "muet") basculerMuet(b.dataset.joueur);
        else if (a === "reglage") basculerReglage(b.dataset.joueur);
    });
    // (v404) La tirette : le volume suit le doigt, tout de suite.
    bord.addEventListener("input", (ev) => {
        const t = ev.target;
        if (!t || !t.classList || !t.classList.contains("tirette-voix")) return;
        const id = t.dataset.joueur, pct = Math.max(0, Math.min(150, Math.round(Number(t.value) || 0)));
        v.volumesVoix[id] = pct / 100;
        garderVolumesVoix();
        const valeur = t.parentNode.querySelector(".valeur-voix");
        if (valeur) valeur.textContent = pct + " %";
        t.style.setProperty("--pct", (pct / 1.5).toFixed(1) + "%");
        appliquerVolumes();
    });
    bord.addEventListener("change", () => maj());
    // (v535) Un toucher ailleurs dans le bandeau range la réglette ouverte.
    bord.addEventListener("pointerdown", (ev) => {
        if (v.reglageOuvert && ev.target && ev.target.closest && !ev.target.closest(".reglage-voix, .reglage-voix-bouton")) basculerReglage(v.reglageOuvert);
    });
    maj();
}
// Agir dès que le doigt se lève (Safari retarde le « click », v298).
function toucher(el, faire) {
    let appui = null, dernier = 0;
    el.addEventListener("pointerdown", (ev) => { appui = { x: ev.clientX, y: ev.clientY, t: Date.now(), cible: ev.target }; });
    el.addEventListener("pointerup", (ev) => {
        const a = appui; appui = null;
        if (!a || Date.now() - a.t > 900 || Math.hypot(ev.clientX - a.x, ev.clientY - a.y) > 14) return;
        dernier = Date.now(); faire(a.cible);
    });
    el.addEventListener("click", (ev) => { if (Date.now() - dernier < 1000) return; faire(ev.target); });
}

// Les joueurs de la table : ceux qui ont un héros actif, et ceux qui sont dans le vocal.
function joueursDeLaTable() {
    const ids = [];
    const ajouter = (id) => { if (id && !ids.includes(id)) ids.push(id); };
    ajouter(moi());
    const source = (window.PERSOS_JOUEURS_PARTIE && window.PERSOS_JOUEURS_PARTIE.length ? window.PERSOS_JOUEURS_PARTIE : window.PERSOS_PARTIE) || [];
    source.forEach(h => { if (h && h.idJoueur && !h.estMonstre && !h.estIllusion && h.actif !== false && h.statut !== "Mort") ajouter(h.idJoueur); });
    Object.keys(v.enJeu).forEach(id => { if (frais(v.enJeu[id])) ajouter(id); });
    Object.keys(v.presents).forEach(id => { if (frais(v.presents[id])) ajouter(id); });
    return ids.slice(0, 8);
}
function nomDe(id) {
    if (id === moi() && window.COMPTE_JOUEUR && window.COMPTE_JOUEUR.nom) return window.COMPTE_JOUEUR.nom;
    const nom = typeof window.nomDuJoueurLivre === "function" ? window.nomDuJoueurLivre(id) : "";
    if (nom && nom !== id) return nom;
    if (v.presents[id] && v.presents[id].Nom) return v.presents[id].Nom;
    const source = window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || [];
    return source.filter(h => h && h.idJoueur === id && h.actif !== false).map(h => h.prenom).filter(Boolean).join(" / ") || id;
}
// Nico : « les noms des joueurs grisés s'ils ne sont pas connectés au jeu, en noir s'ils le sont ».
const connecte = (id) => id === moi() || frais(v.enJeu[id]) || frais(v.presents[id]);
// La couleur du point : rouge (pas de micro), vert (micro ouvert), violet (dictée).
function couleurDe(id) {
    if (id === moi()) {
        if (!v.rejoint) return "rouge";
        if (v.dictee) return "violet";
        if (v.lecture) return "orange";   // (v512) tant que « Lecture terminée » n'est pas touchée
        return v.micro === "ok" && !v.coupe ? "vert" : "rouge";
    }
    const p = v.presents[id];
    if (!frais(p)) return "rouge";
    return p.Etat === "dictee" ? "violet" : p.Lecture ? "orange" : p.Etat === "ok" ? "vert" : "rouge";
}
function parle(id) {
    if (id === moi()) return v.parleMoi;
    const pair = v.pairs.get(id);
    return !!(pair && pair.parle);
}
function etatPublie() {
    if (v.dictee) return "dictee";
    if (v.micro === "refuse") return "refuse";
    return v.micro === "ok" && !v.coupe ? "ok" : "coupe";
}

function maj() {
    if (!v.el) return;
    const liste = v.el.querySelector("#vocal-joueurs");
    const ids = joueursDeLaTable();
    const html = ids.map(id => {
        const c = couleurDe(id), lui = id === moi();
        const muet = !lui && (v.muets.has(id) || v.sourdine);
        const titre = lui ? "" : v.muets.has(id) ? "Rendre la voix" : "Couper sa voix";
        // (v535) La réglette sous le haut-parleur, dans un petit cadre doré ; la barre se remplit d'or (--pct, sur 150 %).
        // (v404) le bouton du volume, et sa tirette (sortie ou rangée)
        const ouvert = v.reglageOuvert === id, pct = Math.round(volumeReglé(id) * 100);
        const reglage = lui ? "" : `<button type="button" class="reglage-voix-bouton${ouvert ? " ouvert" : ""}" data-vocal="reglage" data-joueur="${echapper(id)}"
                aria-label="Volume de ${echapper(nomDe(id))}" aria-expanded="${ouvert}" title="Volume de ${echapper(nomDe(id))}">${SVG_HAUT_PARLEUR}</button>
            <div class="reglage-voix${ouvert ? " ouvert" : ""}"><input type="range" class="tirette-voix" min="0" max="150" step="5" value="${pct}" style="--pct:${(pct / 1.5).toFixed(1)}%"
                data-joueur="${echapper(id)}" aria-label="Volume de ${echapper(nomDe(id))}"${ouvert ? "" : ' tabindex="-1"'}><span class="valeur-voix">${pct} %</span></div>`;
        return `<li class="vocal-joueur${lui ? " moi" : ""}${muet ? " muet" : ""}${connecte(id) ? "" : " hors-jeu"}" data-joueur="${echapper(id)}">
            <span class="point-magique ${c}${parle(id) && (c === "vert" || c === "orange") ? " parle" : ""}" aria-hidden="true"><i></i></span>
            ${lui ? `<span class="nom-vocal">${echapper(nomDe(id))}</span>`
                  : `<button type="button" class="nom-vocal" data-vocal="muet" data-joueur="${echapper(id)}" title="${titre}">${echapper(nomDe(id))}</button>`}
            ${reglage}
          </li>`;
    }).join("");
    // (pas pendant qu'on tire la tirette : elle reviendrait sous le doigt)
    const tire = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains("tirette-voix") && liste.contains(document.activeElement);
    if (liste.__html !== html && !tire) { liste.innerHTML = html; liste.__html = html; }
    const actions = v.el.querySelector("#vocal-actions");
    // (v535) Comme l'image : le casque, un trait d'or, le micro ; pas encore rejoint, « Rejoindre » à leur place.
    const voulu = !v.rejoint
        ? `<button type="button" class="bouton-vocal rejoindre" data-vocal="rejoindre">Rejoindre</button>`
        : `<button type="button" class="icone-vocal${v.sourdine ? " coupe" : ""}" data-vocal="casque" aria-label="${v.sourdine ? "Rendre le son des autres" : "Couper le son des autres"}" title="${v.sourdine ? "Rendre le son des autres" : "Couper le son des autres"}">${SVG_CASQUE}</button>
           <i class="separateur-vocal" aria-hidden="true"></i>
           <button type="button" class="icone-vocal${v.coupe || v.micro !== "ok" ? " coupe" : ""}" data-vocal="micro" aria-label="${v.coupe ? "Rouvrir mon micro" : "Couper mon micro"}" title="${v.coupe ? "Rouvrir mon micro" : "Couper mon micro"}"${v.micro === "refuse" ? " disabled" : ""}>${SVG_MICRO}</button>`;
    if (actions.__html !== voulu) { actions.innerHTML = voulu; actions.__html = voulu; }
    // Quitter le vocal : discret, sous le filet d'or.
    const fin = v.el.querySelector("#vocal-fin");
    const voulueFin = v.rejoint ? `<button type="button" class="bouton-vocal partir" data-vocal="quitter" title="Quitter le vocal">Quitter le vocal</button>` : "";
    if (fin && fin.__html !== voulueFin) { fin.innerHTML = voulueFin; fin.__html = voulueFin; }
    v.el.classList.toggle("pas-rejoint", !v.rejoint);
    const note = v.el.querySelector("#vocal-note");
    const texte = v.note || (v.rejoint && v.lecture && !v.sourdine ? "Lecture : les voix se font discrètes" : "");
    if (note.textContent !== texte) note.textContent = texte;
}
// Seuls les points changent quand quelqu'un parle (pas toute la liste).
function majPoints() {
    if (!v.el) return;
    v.el.querySelectorAll(".vocal-joueur").forEach(li => {
        const id = li.dataset.joueur, point = li.querySelector(".point-magique");
        if (point) point.classList.toggle("parle", parle(id) && (point.classList.contains("vert") || point.classList.contains("orange")));
    });
}

// ---------------------------------------------------------------------
//  ENTRER DANS LA PARTIE / EN SORTIR (grimoire.js)
// ---------------------------------------------------------------------
function entrer(idPartie) {
    if (!idPartie) return;
    if (v.partie === idPartie && v.el) return;
    if (v.partie) sortir();
    v.partie = idPartie;
    v.presents = {};
    v.enJeu = {};
    v.voixConnues = null;
    creerPapier();
    // « Je suis dans la partie » : un battement, que les autres postes écoutent.
    const signalerJeu = () => {
        if (!v.partie || !moi()) return;
        setDoc(doc(db, "Vocal", v.partie, "EnJeu", moi()), { Nom: nomDe(moi()), Vu: Date.now() }).catch(e => console.error("Vocal : en jeu", e));
    };
    signalerJeu();
    v.battementJeu = setInterval(signalerJeu, BATTEMENT_MS);
    try {
        v.ecouteEnJeu = onSnapshot(collection(db, "Vocal", idPartie, "EnJeu"), (snap) => {
            const enJeu = {};
            snap.forEach(d => { enJeu[d.id] = d.data(); });
            v.enJeu = enJeu;
            maj();
        }, (e) => console.error("Vocal : en jeu", e));
    } catch (e) { console.error("Vocal : en jeu", e); }
    try {
        v.ecoutePresents = onSnapshot(collection(db, "Vocal", idPartie, "Presents"), (snap) => {
            const presents = {};
            snap.forEach(d => { presents[d.id] = d.data(); });
            v.presents = presents;
            synchroniserPairs();
            annoncerMouvements();
            maj();
        }, (e) => console.error("Vocal : présents", e));
    } catch (e) { console.error("Vocal : présents", e); }
    // Les absents s'effacent d'eux-mêmes (plus de battement).
    v.lente = setInterval(() => { synchroniserPairs(); annoncerMouvements(); verifierPairs(); maj(); }, 5000);
}
// (v401) LES SONS DU VOCAL. Nico : « mets un son quand un joueur se connecte sur le
// vocal, et quand l'un des joueurs quitte le vocal ; un son de cor pour l'arrivée,
// comme ceux des batailles de l'époque ». Un cor de guerre qui appelle quand une
// voix arrive (la sienne aussi) ; le même cor, plus loin, qui sonne la retraite
// quand une voix s'en va (ou n'a plus donné de nouvelles). Les voix déjà là quand
// on entre dans la partie ne sonnent pas ; plusieurs à la fois : un seul son.
// (fabrique_sons.js, SONS_EVENEMENTS : « cor-arrivee », « cor-depart ».)
function annoncerMouvements() {
    const dedans = new Set(Object.keys(v.presents).filter(id => frais(v.presents[id])));
    if (v.voixConnues) {
        const arrive = [...dedans].some(id => !v.voixConnues.has(id));
        const part = [...v.voixConnues].some(id => !dedans.has(id));
        const son = arrive ? "cor-arrivee" : part ? "cor-depart" : "";
        if (son) { try { if (typeof window.jouerSonEvenement === "function") window.jouerSonEvenement(son); } catch (e) {} }
    }
    v.voixConnues = dedans;
}
function sortir() {
    quitter();
    if (v.ecoutePresents) { try { v.ecoutePresents(); } catch (e) {} v.ecoutePresents = null; }
    if (v.ecouteEnJeu) { try { v.ecouteEnJeu(); } catch (e) {} v.ecouteEnJeu = null; }
    clearInterval(v.lente); v.lente = null;
    clearInterval(v.battementJeu); v.battementJeu = null;
    if (v.partie && moi()) deleteDoc(doc(db, "Vocal", v.partie, "EnJeu", moi())).catch(() => {});
    if (v.el) { v.el.remove(); v.el = null; }
    v.partie = null; v.presents = {}; v.enJeu = {}; v.note = ""; v.voixConnues = null;
}

// ---------------------------------------------------------------------
//  REJOINDRE / QUITTER LE VOCAL
// ---------------------------------------------------------------------
async function rejoindre() {
    if (v.rejoint || !v.partie || !moi()) return;
    const autres = Object.keys(v.presents).filter(id => id !== moi() && frais(v.presents[id]));
    if (autres.length >= MAX_JOUEURS) { v.note = `La table est pleine (${MAX_JOUEURS} voix).`; maj(); return; }
    // (iPad) le son ne s'ouvre que dans le geste du joueur : avant tout « await ».
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!v.ctx && Ctx) { v.ctx = new Ctx(); v.ctx.onstatechange = () => { relancerSon(); if (v.masque?.parle) envoyerVoix(); }; }   // (v511)
        if (v.ctx && v.ctx.state !== "running") v.ctx.resume().catch(() => {});
    } catch (e) { console.error("Vocal : le son", e); }
    v.rejoint = true;
    v.note = "";
    v.session = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    v.coupe = false;
    maj();
    if (!v.dictee) await ouvrirMicro();
    try {
        const cfg = await getDoc(doc(db, "Vocal_Config", "ice"));
        const s = cfg.exists() ? cfg.data().Serveurs : null;
        if (Array.isArray(s) && s.length) v.ice = s;
    } catch (e) {}
    if (!v.rejoint) return;
    try {
        v.ecouteSignaux = onSnapshot(query(collection(db, "Vocal", v.partie, "Signaux"), where("A", "==", moi())), (snap) => {
            const recus = [];
            snap.docChanges().forEach(c => { if (c.type === "added") recus.push({ id: c.doc.id, s: c.doc.data() }); });
            recus.sort((a, b) => (Number(a.s.Quand) || 0) - (Number(b.s.Quand) || 0));
            recus.forEach(r => { v.file = v.file.then(() => recevoir(r.id, r.s)).catch(e => console.error("Vocal : signal", e)); });
        }, (e) => console.error("Vocal : signaux", e));
    } catch (e) { console.error("Vocal : signaux", e); }
    await publier();
    v.battement = setInterval(publier, BATTEMENT_MS);
    v.boucle = setInterval(ecouterNiveaux, 120);
    synchroniserPairs();
    maj();
}
function quitter() {
    if (!v.rejoint) return;
    v.rejoint = false;
    clearInterval(v.battement); v.battement = null;
    clearInterval(v.boucle); v.boucle = null;
    if (v.ecouteSignaux) { try { v.ecouteSignaux(); } catch (e) {} v.ecouteSignaux = null; }
    [...v.pairs.keys()].forEach(fermerPair);
    fermerMicro();
    if (v.masque) { clearTimeout(v.masque.retour); v.masque.filtre?.fermer(); v.masque = null; }
    v.parleMoi = false;
    v.attente = [];
    if (v.partie && moi()) deleteDoc(doc(db, "Vocal", v.partie, "Presents", moi())).catch(() => {});
    if (v.ctx) v.ctx.suspend().catch(() => {});
    maj();
}
async function publier() {
    if (!v.rejoint || !v.partie || !moi()) return;
    try {
        await setDoc(doc(db, "Vocal", v.partie, "Presents", moi()), { Nom: nomDe(moi()), Etat: etatPublie(), Lecture: !!v.lecture, Vu: Date.now(), Session: v.session });
    } catch (e) { console.error("Vocal : présence", e); }
}

// LE MICRO : écho, bruit et gain réglés par le navigateur.
async function ouvrirMicro() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        v.micro = "refuse";
        v.note = location.protocol === "https:" || location.hostname === "localhost" ? "Ce navigateur n'a pas de micro." : "Le micro demande le site en https.";
        maj(); return;
    }
    try {
        const flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
        if (!v.rejoint || v.dictee) { flux.getTracks().forEach(t => t.stop()); return; }
        v.flux = flux;
        v.piste = flux.getAudioTracks()[0] || null;
        if (v.piste) v.piste.enabled = !v.coupe;
        v.micro = v.piste ? "ok" : "refuse";
        if (v.ctx && v.piste) {
            try {
                v.sourceLocale = v.ctx.createMediaStreamSource(flux);
                v.analyseLocale = v.ctx.createAnalyser();
                v.analyseLocale.fftSize = 512;
                v.sourceLocale.connect(v.analyseLocale);          // écouté, jamais rejoué
            } catch (e) { v.analyseLocale = null; }
        }
        envoyerVoix();
    } catch (e) {
        v.micro = "refuse";
        v.note = "Micro refusé : tu entends les autres, eux ne t'entendent pas.";
    }
    maj();
}
function fermerMicro() {
    if (v.sourceLocale) { try { v.sourceLocale.disconnect(); } catch (e) {} v.sourceLocale = null; }
    v.analyseLocale = null;
    if (v.flux) v.flux.getTracks().forEach(t => t.stop());
    v.flux = null; v.piste = null;
    if (v.micro === "ok") v.micro = "aucun";
    v.pairs.forEach(pair => { if (pair.envoi) pair.envoi.replaceTrack(null).catch(() => {}); });
}
// (v655) LA VOIX DU PERSONNAGE. Nico : « en RP oral, quand on clique pour enregistrer ce que dit le personnage (pas ce
// qu'il fait), ça change en direct la voix du joueur pour prendre celle de son personnage, pour que les autres joueurs
// entendent la voix du personnage parler ». Le micro entre dans le filtre de voix_moteur.js, et sa sortie part aux autres à
// la place du micro. Le reste du temps, c'est le micro lui-même qui part, comme avant ; la dictée n'écoute que lui.
// Si le filtre ne peut pas marcher (vieux navigateur, son suspendu par l'appareil), la vraie voix passe : jamais un silence.
const FIN_VOIX_MS = 200;                 // la fin du dernier mot traverse encore le filtre quand le bouton est relâché
const pisteEnvoyee = () => (v.masque?.parle && v.masque.piste && v.sourceLocale && v.ctx.state === "running" ? v.masque.piste : v.piste);
function envoyerVoix() {
    const m = v.masque, piste = pisteEnvoyee();
    if (m?.filtre && v.sourceLocale) {
        if (piste === m.piste) v.sourceLocale.connect(m.filtre.noeud);
        else { try { v.sourceLocale.disconnect(m.filtre.noeud); } catch (e) {} }        // (sans rien qui y entre, il dort)
    }
    v.pairs.forEach(pair => { if (pair.envoi) pair.envoi.replaceTrack(piste).catch(() => {}); });
}
// Le filtre se fabrique une fois, et reste tant qu'on est dans le vocal : il retient la voix du joueur d'une phrase à l'autre.
function preparerMasque() {
    if (v.masque || !v.rejoint || !v.ctx?.audioWorklet) return v.masque;
    const m = v.masque = { filtre: null, piste: null, parle: false, retour: 0 };
    m.pret = import("./voix_moteur.js?v=2").then(async ({ creerFiltreVoix, filtreDe }) => {
        const filtre = await creerFiltreVoix(v.ctx);
        if (v.masque !== m) { filtre.fermer(); return; }                               // le vocal a été quitté entre-temps
        const sortie = v.ctx.createMediaStreamDestination();
        sortie.channelCount = 1;
        filtre.noeud.connect(sortie);
        Object.assign(m, { filtre, filtreDe, piste: sortie.stream.getAudioTracks()[0] });
    }).catch(e => { console.error("Vocal : la voix du personnage", e); if (v.masque === m) v.masque = null; });
    return m;
}
async function prendreVoix(voix) {
    const m = voix && preparerMasque();
    if (!m) return;
    clearTimeout(m.retour);
    m.parle = true;
    await m.pret;
    if (v.masque !== m || !m.parle) return;                                            // déjà relâché
    m.filtre.regler(m.filtreDe(voix));
    m.filtre.profiler(voix.origine);
    envoyerVoix();
}
function rendreVoix() {
    const m = v.masque;
    if (!m?.parle) return;
    clearTimeout(m.retour);
    m.retour = setTimeout(() => { m.parle = false; if (v.masque === m) envoyerVoix(); }, FIN_VOIX_MS);
}
function couperMicro() {
    if (!v.rejoint || v.micro === "refuse") return;
    v.coupe = !v.coupe;
    if (v.piste) v.piste.enabled = !v.coupe;
    publier();
    maj();
}
function basculerSourdine() {
    v.sourdine = !v.sourdine;
    appliquerVolumes();
    maj();
}
// (v404) La tirette sort (ou rentre) en glissant : la classe change sur la ligne en
// place (la liste n'est pas redessinée, sinon pas de glissé). Une seule à la fois.
function basculerReglage(id) {
    if (!id || id === moi() || !v.el) return;
    v.reglageOuvert = v.reglageOuvert === id ? null : id;
    v.el.querySelectorAll(".vocal-joueur").forEach(li => {
        const ouvert = li.dataset.joueur === v.reglageOuvert;
        const b = li.querySelector(".reglage-voix-bouton"), r = li.querySelector(".reglage-voix"), t = li.querySelector(".tirette-voix");
        if (b) { b.classList.toggle("ouvert", ouvert); b.setAttribute("aria-expanded", String(ouvert)); }
        if (r) r.classList.toggle("ouvert", ouvert);
        if (t) { if (ouvert) t.removeAttribute("tabindex"); else t.setAttribute("tabindex", "-1"); }
    });
}
function basculerMuet(id) {
    if (!id || id === moi()) return;
    if (v.muets.has(id)) v.muets.delete(id); else v.muets.add(id);
    appliquerVolumes();
    maj();
}

// ---------------------------------------------------------------------
//  LES PAIRES (WebRTC)
// ---------------------------------------------------------------------
// Une paire par joueur présent ; celui qui a le plus petit identifiant appelle.
function synchroniserPairs() {
    if (!v.rejoint) return;
    v.pairs.forEach((pair, id) => {
        const p = v.presents[id];
        if (!frais(p) || p.Session !== pair.session) fermerPair(id);
    });
    Object.keys(v.presents).forEach(id => {
        const p = v.presents[id];
        if (id === moi() || !frais(p) || !p.Session || v.pairs.has(id)) return;
        if (moi() < id) appeler(id, p.Session);
    });
}
const nouvelAppel = () => Math.random().toString(36).slice(2, 10);
function creerPair(id, session, appelant, appel) {
    const pc = new RTCPeerConnection({ iceServers: v.ice });
    const pair = { id, session, pc, appelant, appel: appel || "", envoi: null, candidats: [], distante: false, audio: null, source: null, gain: null, analyseur: null,
                   parle: false, jusqua: 0, cree: Date.now(), coupeDepuis: 0, octets: -1, octetsLe: Date.now() };
    v.pairs.set(id, pair);
    pc.onicecandidate = (ev) => { if (ev.candidate) envoyer(id, session, "ice", ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate, pair.appel); };
    pc.ontrack = (ev) => brancherSon(pair, (ev.streams && ev.streams[0]) || new MediaStream([ev.track]));
    pc.onconnectionstatechange = () => {
        if (v.pairs.get(id) !== pair) return;
        const e = pc.connectionState;
        if (e === "connected") pair.coupeDepuis = 0;
        else if (e === "disconnected") { if (!pair.coupeDepuis) pair.coupeDepuis = Date.now(); }
        else if (e === "failed" || e === "closed") refaire(id, pair, "liaison tombée");
    };
    return pair;
}
// (v511) REFAIRE UNE LIAISON : celui qui appelle rappelle ; l'autre lui demande de le faire.
function refaire(id, pair, pourquoi) {
    if (v.pairs.get(id) !== pair) return;
    const session = pair.session;
    fermerPair(id);
    if (typeof window.tracerCombat === "function") { try { window.tracerCombat("🎙️", `vocal : liaison avec ${id} refaite`, pourquoi || ""); } catch (e) {} }
    if (!v.rejoint) return;
    if (moi() < id) setTimeout(synchroniserPairs, 1500);
    else envoyer(id, session, "relance", { pourquoi: pourquoi || "" });
}
async function appeler(id, session) {
    const pair = creerPair(id, session, true, nouvelAppel());
    const tr = pair.pc.addTransceiver(pisteEnvoyee() || "audio", { direction: "sendrecv", streams: v.flux ? [v.flux] : [] });
    pair.envoi = tr.sender;
    try {
        const offre = await pair.pc.createOffer();
        await pair.pc.setLocalDescription(offre);
        await envoyer(id, session, "offre", { type: offre.type, sdp: offre.sdp }, pair.appel);
    } catch (e) { console.error("Vocal : l'appel", e); fermerPair(id); }
}
function fermerPair(id) {
    const pair = v.pairs.get(id);
    if (!pair) return;
    v.pairs.delete(id);
    try { pair.pc.close(); } catch (e) {}
    if (pair.source) { try { pair.source.disconnect(); } catch (e) {} }
    if (pair.gain) { try { pair.gain.disconnect(); } catch (e) {} }
    if (pair.audio) { pair.audio.srcObject = null; pair.audio.remove(); }
}
async function envoyer(a, aSession, type, donnees, appel) {
    if (!v.partie) return;
    try {
        await addDoc(collection(db, "Vocal", v.partie, "Signaux"), {
            De: moi(), A: a, DeSession: v.session, ASession: aSession, Type: type, Donnees: JSON.stringify(donnees), Quand: Date.now(), Appel: appel || ""
        });
    } catch (e) { console.error("Vocal : envoi", e); }
}
async function recevoir(idDoc, s) {
    if (v.partie) deleteDoc(doc(db, "Vocal", v.partie, "Signaux", idDoc)).catch(() => {});
    if (!v.rejoint || s.ASession !== v.session) return;          // un vieux signal : oublié
    let donnees = null;
    try { donnees = JSON.parse(s.Donnees || "null"); } catch (e) { return; }
    let pair = v.pairs.get(s.De);
    const appel = s.Appel || "";
    if (s.Type === "relance") {
        // (v511) L'autre n'entend plus : on refait l'appel (c'est nous qui appelons).
        const recent = pair && pair.pc.connectionState !== "failed" && pair.pc.connectionState !== "closed" && Date.now() - pair.cree < 6000;   // déjà rappelé
        if (moi() < s.De && frais(v.presents[s.De]) && !recent) { fermerPair(s.De); await appeler(s.De, s.DeSession); }
        return;
    }
    if (s.Type === "offre") {
        // Une offre, c'est toujours un appel neuf : l'ancienne liaison (s'il en reste une) s'efface.
        if (pair) { fermerPair(s.De); pair = null; }
        pair = creerPair(s.De, s.DeSession, false, appel);
        await pair.pc.setRemoteDescription(donnees);
        const tr = pair.pc.getTransceivers().find(t => t.receiver && t.receiver.track && t.receiver.track.kind === "audio") || pair.pc.getTransceivers()[0];
        if (tr) {
            tr.direction = "sendrecv";
            pair.envoi = tr.sender;
            if (v.piste) await tr.sender.replaceTrack(pisteEnvoyee());
            if (v.flux && tr.sender.setStreams) { try { tr.sender.setStreams(v.flux); } catch (e) {} }
        }
        const reponse = await pair.pc.createAnswer();
        await pair.pc.setLocalDescription(reponse);
        await envoyer(s.De, s.DeSession, "reponse", { type: reponse.type, sdp: reponse.sdp }, pair.appel);
        await viderCandidats(pair);
    } else if (s.Type === "reponse") {
        if (!pair || pair.session !== s.DeSession || pair.appel !== appel || pair.pc.signalingState !== "have-local-offer") return;
        await pair.pc.setRemoteDescription(donnees);
        await viderCandidats(pair);
    } else if (s.Type === "ice") {
        if (!pair || pair.session !== s.DeSession || pair.appel !== appel) {
            v.attente.push(s);                                    // arrivé avant l'offre (ou d'un autre appel)
            v.attente = v.attente.slice(-60);
            return;
        }
        if (pair.distante) { try { await pair.pc.addIceCandidate(donnees); } catch (e) {} }
        else pair.candidats.push(donnees);
    }
}
async function viderCandidats(pair) {
    pair.distante = true;
    const enAttente = v.attente.filter(s => s.De === pair.id && s.DeSession === pair.session && (s.Appel || "") === pair.appel);
    v.attente = v.attente.filter(s => !enAttente.includes(s));
    const tous = [...enAttente.map(s => { try { return JSON.parse(s.Donnees); } catch (e) { return null; } }), ...pair.candidats].filter(Boolean);
    pair.candidats = [];
    for (const c of tous) { try { await pair.pc.addIceCandidate(c); } catch (e) {} }
}

// (v511) LA GARDE DES LIAISONS, toutes les 5 s (v.lente).
async function verifierPairs() {
    if (!v.rejoint) return;
    relancerSon();
    // (v655) Un de mes héros a sa voix : le filtre se prépare d'avance, pour être là dès le premier mot.
    if ((window.PERSOS_JOUEURS_PARTIE || []).some(h => h && h.voix && h.idJoueur === moi())) preparerMasque();
    const t = Date.now();
    for (const [id, pair] of [...v.pairs.entries()]) {
        const e = pair.pc.connectionState;
        if (e === "failed" || e === "closed") { refaire(id, pair, "liaison tombée"); continue; }
        if (pair.coupeDepuis && t - pair.coupeDepuis > COUPURE_MS) { refaire(id, pair, "déconnectée depuis " + Math.round((t - pair.coupeDepuis) / 1000) + " s"); continue; }
        // Jamais établie au bout de 25 s : on recommence.
        if (e !== "connected" && t - pair.cree > 25000) { refaire(id, pair, "jamais établie"); continue; }
        if (e !== "connected" || typeof pair.pc.getStats !== "function") continue;
        // (v537) Nico : « au bout d'un moment je n'entendais plus mon frère, j'ai dû quitter et rejoindre ». Une voix qui
        // arrive (des octets, de l'énergie sonore dans les statistiques) mais que la page ne fait plus entendre (l'élément
        // audio en pause, le son coupé par l'iPad, un nœud Web Audio mort) : la lecture relancée, puis le son rebranché,
        // puis, si rien n'y fait, la liaison refaite.
        if (pair.audio && pair.audio.paused) pair.audio.play().catch(() => {});
        const piste = pair.audio && pair.audio.srcObject && pair.audio.srcObject.getAudioTracks && pair.audio.srcObject.getAudioTracks()[0];
        if (piste && piste.readyState === "ended") { refaire(id, pair, "la piste de sa voix s'est arrêtée"); continue; }
        // Plus rien ne vient d'un joueur dont le micro est ouvert : la liaison est muette, on la refait.
        try {
            let octets = 0, energie = 0;
            (await pair.pc.getStats()).forEach(r => { if (r.type === "inbound-rtp" && (r.kind === "audio" || r.mediaType === "audio")) { octets += Number(r.bytesReceived) || 0; energie += Number(r.totalAudioEnergy) || 0; } });
            if (v.pairs.get(id) !== pair) continue;
            const entendu = pair.niveauMax || 0;
            pair.niveauMax = 0;
            const sonore = pair.energie !== undefined && energie - pair.energie > 0.002;
            pair.energie = energie;
            if (sonore && v.ctx && !v.sourdine && !v.muets.has(id) && entendu < 0.0005) {
                pair.sourds = (pair.sourds || 0) + 1;
                if (pair.sourds >= 2 && pair.rebrancheLe && t - pair.rebrancheLe < 30000) { pair.sourds = 0; refaire(id, pair, "sa voix arrive mais ne s'entend plus, même rebranchée"); continue; }
                if (pair.sourds >= 2) { pair.sourds = 0; rebrancherSon(pair, "sa voix arrive mais ne s'entend plus"); }
            } else if (entendu >= 0.0005) pair.sourds = 0;
            if (octets !== pair.octets) { pair.octets = octets; pair.octetsLe = t; continue; }
            const p = v.presents[id];
            if (p && p.Etat === "ok" && t - pair.octetsLe > SILENCE_MS) refaire(id, pair, "plus de son depuis " + Math.round((t - pair.octetsLe) / 1000) + " s");
        } catch (e) {}
    }
}
// (v511) Le son de la page suspendu par le navigateur : on le relance (au besoin au prochain toucher).
function relancerSon() {
    if (!v.rejoint || !v.ctx) return;
    if (v.ctx.state !== "running") v.ctx.resume().catch(() => {});
    const coupe = v.ctx.state !== "running";
    const note = "Touche l'écran pour rendre le son des autres.";
    if (coupe && !v.note) { v.note = note; maj(); }
    else if (!coupe && v.note === note) { v.note = ""; maj(); }
}
document.addEventListener("pointerdown", () => { if (v.rejoint && v.ctx && v.ctx.state !== "running") { v.ctx.resume().then(relancerSon).catch(() => {}); } }, true);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && v.rejoint) { relancerSon(); publier(); synchroniserPairs(); } });

// ---------------------------------------------------------------------
//  LE SON DES AUTRES : un volume par joueur, et l'écoute de leur niveau
// ---------------------------------------------------------------------
// (v537) Le son d'un joueur rebranché à neuf (l'élément audio et ses nœuds Web Audio), sur le même flux.
function rebrancherSon(pair, pourquoi) {
    const flux = pair.audio && pair.audio.srcObject;
    if (!flux) return false;
    if (pair.source) { try { pair.source.disconnect(); } catch (e) {} }
    if (pair.gain) { try { pair.gain.disconnect(); } catch (e) {} }
    try { pair.audio.srcObject = null; pair.audio.remove(); } catch (e) {}
    pair.audio = pair.source = pair.gain = pair.analyseur = null;
    brancherSon(pair, flux);
    pair.rebrancheLe = Date.now();
    if (typeof window.tracerCombat === "function") { try { window.tracerCombat("🎙️", `vocal : son de ${pair.id} rebranché`, pourquoi || ""); } catch (e) {} }
    return true;
}
function brancherSon(pair, flux) {
    if (pair.audio) return;
    // (Chrome) un flux distant ne s'entend dans Web Audio que s'il est aussi
    // joué par un élément audio — muet ici : c'est Web Audio qui le fait entendre.
    const audio = document.createElement("audio");
    audio.autoplay = true; audio.playsInline = true; audio.muted = true;
    audio.srcObject = flux;
    audio.className = "vocal-son";
    document.body.appendChild(audio);
    audio.play().catch(() => {});
    pair.audio = audio;
    if (!v.ctx) { audio.muted = false; return; }              // sans Web Audio : l'élément joue seul
    try {
        pair.source = v.ctx.createMediaStreamSource(flux);
        pair.gain = v.ctx.createGain();
        pair.analyseur = v.ctx.createAnalyser();
        pair.analyseur.fftSize = 512;
        pair.source.connect(pair.analyseur);
        pair.source.connect(pair.gain);
        pair.gain.connect(v.ctx.destination);
        appliquerVolumes(true);
    } catch (e) { audio.muted = false; }
}
function volumeDe(id) {
    if (v.sourdine || v.muets.has(id)) return 0;
    return (v.lecture ? VOLUME_LECTURE : 1) * volumeReglé(id);   // (v404) × le volume réglé de ce joueur
}
function appliquerVolumes(net) {
    v.pairs.forEach((pair, id) => {
        const cible = volumeDe(id);
        if (pair.gain && v.ctx) {
            if (net) pair.gain.gain.value = cible;
            else pair.gain.gain.setTargetAtTime(cible, v.ctx.currentTime, 0.25);   // en douceur
        } else if (pair.audio && !pair.audio.muted) pair.audio.volume = Math.min(1, cible);   // (un élément audio ne dépasse pas 100 %)
    });
}
const tampon = new Float32Array(512);
function niveau(analyseur) {
    if (!analyseur) return 0;
    analyseur.getFloatTimeDomainData(tampon);
    let s = 0;
    for (let i = 0; i < tampon.length; i++) s += tampon[i] * tampon[i];
    return Math.sqrt(s / tampon.length);
}
function ecouterNiveaux() {
    const t = Date.now();
    let change = false;
    const ouvert = v.micro === "ok" && !v.coupe && !v.dictee;
    if (ouvert && niveau(v.analyseLocale) > SEUIL_PAROLE) v.parleMoiJusqua = t + TENUE_PAROLE_MS;
    const parleMoi = ouvert && t < v.parleMoiJusqua;
    if (parleMoi !== v.parleMoi) { v.parleMoi = parleMoi; change = true; }
    v.pairs.forEach(pair => {
        const n = pair.analyseur ? niveau(pair.analyseur) : 0;
        pair.niveauMax = Math.max(pair.niveauMax || 0, n);   // (v537) ce que la page a vraiment entendu, depuis la dernière vérification
        if (n > SEUIL_PAROLE) pair.jusqua = t + TENUE_PAROLE_MS;
        const p = t < pair.jusqua;
        if (p !== pair.parle) { pair.parle = p; change = true; }
    });
    if (change) majPoints();
}

// ---------------------------------------------------------------------
//  LE RÉCIT (grimoire_recit.js) : la dictée et la lecture
// ---------------------------------------------------------------------
// Le récit public utilise sa propre copie locale du micro. Seule la piste
// d'origine est transmise par WebRTC et suit le bouton de sourdine du joueur.
function copierMicroPourRecit() {
    if (!v.rejoint || v.dictee || v.piste?.readyState !== "live") return null;
    const copie = v.piste.clone();
    copie.enabled = true;
    return new MediaStream([copie]);
}

// Seules les dictées confidentielles (discussions privées et conseil)
// réservent le micro et interrompent la transmission au groupe.
window.addEventListener("ivalis-dictee", (ev) => {
    const active = !!(ev.detail && ev.detail.active);
    if (active === v.dictee) return;
    v.dictee = active;
    if (v.rejoint) {
        if (active) fermerMicro();
        else { ouvrirMicro().then(publier); relancerSon(); }   // (v511) la dictée a pu suspendre le son
        if (active) publier();
    }
    maj();
});
// Le Narrateur écrit, ou sa page attend ma « Lecture terminée » : les voix baissent.
window.addEventListener("ivalis-lecture", (ev) => {
    const active = !!(ev.detail && ev.detail.active);
    if (active === v.lecture) return;
    v.lecture = active;
    appliquerVolumes();
    if (v.rejoint) publier();   // (v512) les autres voient mon point orange
    maj();
});
window.addEventListener("pagehide", () => {
    if (!v.partie || !moi()) return;
    if (v.rejoint) deleteDoc(doc(db, "Vocal", v.partie, "Presents", moi())).catch(() => {});
    deleteDoc(doc(db, "Vocal", v.partie, "EnJeu", moi())).catch(() => {});
});

window.GRIMOIRE_VOCAL = {
    verifierPairs, copierMicroPourRecit, relancerSon, prendreVoix, rendreVoix, ctx: () => v.ctx,
    // (bancs) une liaison coupée net, de ce côté seulement, sans prévenir
    __couper: (id) => { const p = v.pairs.get(id); if (p) { try { p.pc.close(); } catch (e) {} } },
    entrer, sortir, rejoindre, quitter, couperMicro, basculerSourdine, basculerMuet, basculerReglage, poser,
    __rebrancher: (id) => { const p = v.pairs.get(id); return p ? rebrancherSon(p, "banc") : false; },
    etat: () => ({ partie: v.partie, rejoint: v.rejoint, micro: v.micro, coupe: v.coupe, sourdine: v.sourdine, dictee: v.dictee,
                   lecture: v.lecture, parleMoi: v.parleMoi, masque: pisteEnvoyee() !== v.piste ? "parle" : v.masque?.piste ? "pret" : "", muets: [...v.muets], session: v.session, volumesVoix: { ...v.volumesVoix }, reglageOuvert: v.reglageOuvert,
                   pairs: [...v.pairs.values()].map(p => ({ id: p.id, etat: p.pc.connectionState, parle: p.parle, volume: volumeDe(p.id), appel: p.appel,
                       gain: p.gain ? p.gain.gain.value : null })),
                   joueurs: joueursDeLaTable().map(id => ({ id, nom: nomDe(id), couleur: couleurDe(id), parle: parle(id), connecte: connecte(id) })) })
};
// Déjà en partie quand ce module arrive (il se charge après grimoire.js) : il entre.
try {
    const g = window.GRIMOIRE;
    if (g && g.enPartie && g.enPartie() && window.ID_PARTIE_COURANTE) entrer(window.ID_PARTIE_COURANTE);
} catch (e) {}
