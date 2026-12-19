// =========================================================================
//  IVALIS — LE RÉCIT DANS LE GRIMOIRE (v300)
// =========================================================================
//  Nico : « intégration de la partie chatbox au livre ». Le récit de la
//  partie s'écrit dans le grimoire, comme un livre, et non plus en bulles :
//
//    · l'index (« Le récit ») et le marque-page à la plume tournent les
//      pages jusqu'au chapitre en cours ; avant lui, le sommaire du récit (les
//      chapitres finis, chargés seulement quand on en ouvre un) ;
//    · le Narrateur (l'ancien MJ) raconte à la première personne, en témoin
//      qui suit le groupe ; son texte s'écrit sur la page, vite, mot après
//      mot, au bruit de la plume ;
//    · plus de tours de parole : sur les pages du récit, un morceau de
//      parchemin sort du livre côté droit, pour écrire ce que son héros dit
//      ou fait (v301 : un marque-page qui sort du haut de la page de droite) ;
//      validé, le texte part en poussière vers le livre pendant que
//      le Narrateur lite le récrit dans la voix du Narrateur (les 4 dernières
//      lignes du livre lui donnent la scène) ;
//    · le post-it « Narrateur », sur le côté droit, lance la séquence du MJ
//      (l'Arbitre des dés d'abord) ; pendant qu'il écrit, et pendant que les
//      dés demandés attendent, le parchemin rentre dans le livre chez tous ;
//    · les jets et le combat apparaissent dans le sous-bandeau du récit.
//    · le Destin et le Maître du Temps s'écrivent aussi dans la voix du
//      Narrateur ;
//    · un nom (héros ou PNJ) touché : une bande de papier sort du haut de la
//      page de gauche, derrière les marque-pages (v301), avec son portrait ;
//      un toucher ailleurs la fait rentrer.
//
//  Les messages restent ceux de la partie (Messages_Chat, lus par app.js,
//  relayés ici sans nouvelle lecture) : la ligne d'un joueur garde ses mots
//  (Texte, pour l'Arbitre) et ce qu'en écrit le livre (Texte_Livre, pour le
//  Narrateur, ia_master.js ligneDuLivre). Un chapitre fini (l'archivage du
//  chat, ia_master.js) se range dans Recits_Chapitres (le titre, le numéro)
//  et Recits_Textes (ses pages) ; il n'est jamais renvoyé au Narrateur.
//
//  Les pages du livre (grimoire.js) : 3-4 l'index, 5-6 la carte du monde
//  (v302), 7-8 le sommaire du récit, 9… les pages du chapitre, toujours en
//  nombre pair, puis la quatrième de couverture.
// =========================================================================
import { chargerMedaillon } from "./portrait_livre.js?v=3";
import { db } from "./firebase-config.js?v=2";
import { collection, doc, getDoc, getDocs, addDoc, updateDoc, setDoc, deleteDoc, query, where, runTransaction } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const G = () => window.GRIMOIRE || null;
// (v302 : la carte du monde occupe 5-6, juste après l'index, grimoire.js.)
// (v308) Les cartes régionales s'intercalent après la carte du monde : le
// sommaire et le chapitre se décalent d'autant (7 et 9 sans elles).
const premiereSuite = () => { const g = window.GRIMOIRE; const p = g && typeof g.premiereDeLaSuite === "function" ? g.premiereDeLaSuite() : 7; return Number(p) || 7; };
const premiereRecit = () => premiereSuite() + 2;
// (v313) Après le récit viennent les pages des Aventuriers (grimoire_fiches.js) : le récit s'arrête à sa dernière page.
const finDuRecit = () => premiereSuite() + Math.max(2, etat.elements.length);
const MOTS_PAR_SECONDE = 17;           // « les phrases doivent s'écrire quand même vite »
const AUTEURS_RECRITS = ["DESTIN", "SYSTEME_TEMPS"];
const DELAI_LITE_MS = 25000;

const etat = {
    actif: false, idPartie: null, messages: [], initialRecu: false,
    affiches: new Set(),               // les entrées déjà montrées (sans animation)
    ecrits: {},                        // entrée en train de s'écrire -> mots déjà écrits
    totaux: {},                        // entrée -> nombre de mots
    verrou: false,                     // le Narrateur écrit (IA_En_Cours)
    combat: null,                      // le combat du récit (Combat_RP, combat_rp.js)
    envoi: false,                      // mon texte part en poussière
    chapitres: [], lecture: null,      // les chapitres finis ; celui qu'on relit
    elements: [], htmlPages: [],       // les pages de la suite (sommaire + récit)
    pagesRecit: 0,
    heros: null,                       // le héros pour qui j'écris
    lances: new Set(), autoLances: new Set(), reecritures: new Set(),
    pnjImages: {}, notes: {}, ecouteFlip: false, minuteur: null, sonPlume: 0,
    lu: null,                          // (v311) le dernier mot lu, sur ce poste : { e, i }
    suppression: false                 // (v428) mode DEV : les « − » rouges du sommaire
};

// ---------------------------------------------------------------------
//  OUTILS
// ---------------------------------------------------------------------
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sansBalises = (t) => String(t || "").replace(/<[^>]+>/g, " ").replace(/\*\*/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const sansAccent = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const normCarac = (c) => sansAccent(c).toUpperCase();
const nomCaracJoli = (n) => { const s = String(n || "").toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
const moi = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
const son = (id, f) => { try { if (typeof window.jouerSonEvenement === "function") window.jouerSonEvenement(id, f); } catch (e) {} };
const hasard = (graine) => {
    let s = 0;
    for (const c of String(graine)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
};
const idDe = (m) => m.idDoc || m.id || ("t" + (m.Timestamp || 0));

// LE PAPIER OÙ L'ON ÉCRIT, ABÎMÉ (v316, Nico : « améliore le réalisme de la
// texture du post-it où les joueurs écrivent : des bords abîmés, plus
// réalistes »). Un contour déchiré calculé une fois (graine fixe) : le haut
// arraché en dents irrégulières, de petites fibres qui dépassent, un coin mangé,
// des entailles sur les côtés (le bas reste droit, il est sous les pages). Le
// même contour sert de découpe (clip-path) et de dessin : un liseré clair, les
// fibres blanches du papier à l'endroit de la déchirure, et un roussi brun juste
// derrière. En plus : le grain du papier, un pli de coin, les bords foncés.
function contourDechire(graine) {
    const r = hasard(graine);
    for (let i = 0; i < 7; i++) r();
    const pts = [];
    // Le coin haut gauche, mangé en biais.
    const coin = 4 + r() * 3;
    pts.push([0, coin + 6]);
    for (let k = 1; k <= 4; k++) pts.push([coin * k / 4 + (r() - 0.5) * 0.6, coin + 6 - (coin + 4) * k / 4 + (r() - 0.5) * 1.2]);
    // Le haut, arraché : une marche au hasard, des dents fines, deux accrocs.
    let x = coin, y = 2 + r() * 1.5;
    const accrocs = [20 + r() * 25, 60 + r() * 25];
    while (x < 99) {
        x += 0.8 + r() * 1.9;
        y = Math.max(0.2, Math.min(5.5, y + (r() - 0.5) * 1.6));
        let yy = y + (r() < 0.35 ? r() * 1.1 : 0);
        if (accrocs.some(a => Math.abs(a - x) < 1.2)) yy += 3 + r() * 3;
        pts.push([Math.min(100, x), yy]);
    }
    // Le côté droit : presque droit, deux ou trois entailles.
    let yd = 3;
    while (yd < 96) {
        yd += 6 + r() * 10;
        if (yd > 96) break;
        const entaille = r() < 0.45;
        pts.push([100 - (r() * 0.5), yd]);
        if (entaille) { pts.push([100 - 1 - r() * 1.6, yd + 1 + r()]); pts.push([100 - r() * 0.4, yd + 2.4 + r() * 1.2]); }
    }
    pts.push([100, 100], [0, 100]);
    // Le côté gauche, de bas en haut.
    let yg = 100;
    while (yg > coin + 10) {
        yg -= 6 + r() * 10;
        if (yg < coin + 8) break;
        const entaille = r() < 0.4;
        pts.push([r() * 0.5, yg]);
        if (entaille) { pts.push([1 + r() * 1.4, yg - 1 - r()]); pts.push([r() * 0.4, yg - 2.4 - r() * 1.2]); }
    }
    return pts.map(([a, b]) => [+a.toFixed(2), +b.toFixed(2)]);
}
function papierDechire(papier) {
    if (!papier) return;
    const pts = contourDechire("papier-ecriture");
    papier.style.clipPath = "polygon(" + pts.map(([a, b]) => `${a}% ${b}%`).join(", ") + ")";
    // (le haut et les côtés seuls, d'un trait ouvert — gauche, haut, droite :
    // il ne traverse pas le bas, sous les pages)
    const iBas = pts.findIndex(([a, b]) => a === 0 && b === 100);
    const haut = [...pts.slice(iBas + 1), ...pts.slice(0, iBas - 1)];
    const d = "M" + haut.map(([a, b]) => `${a},${b}`).join(" L");
    // Les fibres : de petits poils clairs qui dépassent de la déchirure du haut.
    const r = hasard("fibres-papier");
    let fibres = "";
    haut.filter(([a, b]) => b < 9 && a > 2 && a < 98).forEach(([a, b]) => {
        if (r() < 0.55) return;
        const l = 0.6 + r() * 1.4, ang = -Math.PI / 2 + (r() - 0.5) * 1.6;
        fibres += `M${a},${(b + 0.4).toFixed(2)} l${(Math.cos(ang) * l * 0.4).toFixed(2)},${(Math.sin(ang) * l).toFixed(2)} `;
    });
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "bords-papier");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = `<path class="roussi" d="${d}"/><path class="dechirure" d="${d}"/><path class="fibres" d="${fibres}"/>
        <path class="pli" d="M${(93 + r() * 2).toFixed(1)},100 L100,${(84 + r() * 4).toFixed(1)}"/>`;
    papier.insertBefore(svg, papier.firstChild);
}
const estJet = (m) => /^🎲 Jet de /.test(sansBalises(m.Texte));
const caracDuJet = (m) => ((sansBalises(m.Texte).match(/^🎲 Jet de (.+?) pour /) || [])[1] || "").trim();

// Les héros de la table (pas les monstres, ni les illusions).
function herosDeLaPartie() {
    const source = (window.PERSOS_JOUEURS_PARTIE && window.PERSOS_JOUEURS_PARTIE.length ? window.PERSOS_JOUEURS_PARTIE : window.PERSOS_PARTIE) || [];
    return source.filter(p => p && p.idPersonnage && !p.estMonstre && !p.estIllusion);
}
// (v532) Nico : « les PNJ placés dans les slots principaux ne peuvent pas être joués par les joueurs dans le récit » :
// seulement ses héros actifs (plus les compagnons des places, que v530 lui laissait jouer).
function mesHeros() {
    const id = moi();
    return herosDeLaPartie().filter(p => p.idJoueur === id && p.actif !== false && p.statut !== "Mort");
}
function monHeros() {
    const liste = mesHeros();
    return liste.find(p => p.idPersonnage === etat.heros) || liste[0] || null;
}

// ---------------------------------------------------------------------
//  LES NOMS QUI SE TOUCHENT : héros et PNJ, dans le texte
// ---------------------------------------------------------------------
function nomsConnus() {
    const noms = new Set();
    herosDeLaPartie().forEach(h => { if (h.prenom) noms.add(h.prenom.trim()); });
    Object.keys(etat.pnjImages).forEach(n => { if (n) noms.add(n.trim()); });
    return [...noms].filter(n => n.length > 1).sort((a, b) => b.length - a.length);
}
// v304 : Nico, « les noms des joueurs : ne les souligne pas, juste en gras,
// comme dans l'ancienne interface ». v306 : « les noms cliquables dans le
// texte RP ne marchent toujours pas » — ils restaient muets depuis la v304 :
// en gras, et cliquables (l'avatar sort du livre), comme ceux des PNJ.
const estHeros = (nom) => herosDeLaPartie().some(h => sansAccent(h.prenom) === sansAccent(nom));
const lien = (nom, texte) => estHeros(nom)
    ? `<b class="nom-livre nom-heros" data-nom="${echapper(nom)}">${echapper(texte)}</b>`
    : `<a class="nom-livre" data-nom="${echapper(nom)}">${echapper(texte)}</a>`;
// Un texte en mots (jetons HTML) ; les noms connus deviennent des liens, un seul jeton.
function jetonsDuTexte(texte, noms) {
    const t = String(texte || "");
    const jetons = [];
    const mots = (bout) => bout.split(/\s+/).filter(Boolean).forEach(m => jetons.push(echapper(m)));
    if (!noms.length) { mots(t); return jetons; }
    const re = new RegExp("(?<![\\p{L}])(" + noms.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![\\p{L}])", "giu");
    let i = 0, m;
    while ((m = re.exec(t))) {
        const avant = t.slice(i, m.index);
        // un nom collé à la ponctuation qui suit (« Thorin, ») : la ponctuation reste dans le lien
        const apres = t.slice(m.index + m[0].length).match(/^[,.;:!?»)]*/)[0];
        if (/\S$/.test(avant)) {
            // collé au mot d'avant (« d'Arès ») : le mot d'avant et le nom vont ensemble
            const coupe = avant.match(/^(.*\s)?(\S+)$/s);
            mots(coupe[1] || "");
            jetons.push(echapper(coupe[2]) + lien(noms.find(n => sansAccent(n) === sansAccent(m[0])) || m[0], m[0]) + echapper(apres));
        } else {
            mots(avant);
            jetons.push(lien(noms.find(n => sansAccent(n) === sansAccent(m[0])) || m[0], m[0]) + echapper(apres));
        }
        i = m.index + m[0].length + apres.length;
        re.lastIndex = i;
    }
    mots(t.slice(i));
    return souder(jetons);
}
// La ponctuation française isolée (« » ! ? : ;) reste collée à son mot : jamais
// seule en début de ligne ou de page.
function souder(jetons) {
    const r = [];
    for (let k = 0; k < jetons.length; k++) {
        const t = jetons[k];
        if (/^(&raquo;|»|!|\?|:|;|—)+$/.test(t) && r.length) { r[r.length - 1] += "&nbsp;" + t; continue; }
        if (/^(«|&laquo;|—)$/.test(t) && k + 1 < jetons.length) { jetons[k + 1] = t + "&nbsp;" + jetons[k + 1]; continue; }
        r.push(t);
    }
    return r;
}
// Le texte du Narrateur (formaterTexteMJ, ia_master.js) : des paragraphes, les
// PNJ en étiquettes (leur portrait s'il existe).
function parasDeNarration(html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = String(html || "").replace(/\*\*/g, "");
    const paras = [[]];
    const nouveau = () => { if (paras[paras.length - 1].length) paras.push([]); };
    const marcher = (n) => {
        for (const c of n.childNodes) {
            if (c.nodeType === 3) {
                c.nodeValue.split(/\n/).forEach((t, i) => { if (i) nouveau(); if (t) paras[paras.length - 1].push({ t }); });
            } else if (c.nodeType === 1) {
                if (c.tagName === "BR" || c.tagName === "P" || c.tagName === "DIV") { nouveau(); if (c.tagName !== "BR") { marcher(c); nouveau(); } continue; }
                if (c.classList && c.classList.contains("pnj-chat-hover")) {
                    const nom = ((c.querySelector("strong") || c).textContent || "").trim();
                    const img = c.querySelector("img");
                    if (nom) { if (img && img.getAttribute("src")) etat.pnjImages[nom] = img.getAttribute("src"); else if (!(nom in etat.pnjImages)) etat.pnjImages[nom] = ""; }
                    paras[paras.length - 1].push({ t: nom });
                    continue;
                }
                if (c.tagName === "IMG") continue;
                if (c.tagName === "STRONG" && c.getAttribute("style")) {
                    const nom = (c.textContent || "").trim();
                    if (nom && !(nom in etat.pnjImages)) etat.pnjImages[nom] = "";
                    paras[paras.length - 1].push({ t: nom });
                    continue;
                }
                marcher(c);
            }
        }
    };
    marcher(tpl.content);
    return paras.filter(p => p.length).map(p => p.map(x => x.t).join("").replace(/\s+/g, " ").trim()).filter(Boolean);
}
const parasDeTexte = (t) => String(t || "").split(/\n+/).map(x => x.replace(/\s+/g, " ").trim()).filter(Boolean);

// ---------------------------------------------------------------------
//  LES ENTRÉES DU LIVRE, depuis les messages de la partie
// ---------------------------------------------------------------------
// Chaque entrée : { id, type, auteurId, textes (paragraphes), jets }. Les jets
// de dés se rangent dans la marge de l'action de leur héros ; l'Arbitre ne
// s'écrit pas (ses notes sortent du livre).
function construireEntrees(messages) {
    const liste = (messages || []).slice().sort((a, b) => (a.Timestamp || 0) - (b.Timestamp || 0));
    const idsHeros = new Set(herosDeLaPartie().map(h => h.idPersonnage));
    const entrees = [];
    // (v457) Le sceau « Quête accomplie » : après la narration qui a dit la mission réussie (à défaut,
    // la dernière narration), tant qu'aucune autre mission n'est choisie.
    const quete = etat.queteAccomplie;
    const narrations = liste.filter(m => m.Est_Narration_IA);
    const idQuete = !quete ? null : (quete.Message && narrations.some(m => idDe(m) === quete.Message) ? quete.Message
        : (!quete.Message && narrations.length ? idDe(narrations[narrations.length - 1]) : null));
    for (const m of liste) {
        const id = idDe(m);
        if (m.Auteur_ID === "ARBITRE_DES") continue;
        if (estJet(m)) {
            const brut = sansBalises(m.Texte);
            const r = brut.match(/Résultat\s*:\s*(\d+)\s*([+-]\s*\d+)?\s*=\s*(\d+)/);
            const cible = [...entrees].reverse().find(e => e.auteurId === m.Auteur_ID && (e.type === "joueur" || e.type === "ancien"));
            if (cible && r) cible.jets.push({ de: Number(r[1]), mod: (r[2] || "").replace(/\s/g, ""), total: Number(r[3]), carac: caracDuJet(m) });
            continue;
        }
        if (m.Est_Narration_IA) {
            const textes = parasDeNarration(m.Texte);
            // (v412) Les fils invisibles : les liens que ce paragraphe a fait bouger (social.js).
            if (textes.length) entrees.push({ id, type: "narration", auteurId: "MJ", textes, jets: [], enCours: m.Recit_En_Cours === true,
                                              cerveaux: Array.isArray(m.Social) ? m.Social : [] });
            if (id === idQuete) entrees.push({ id: id + "-quete", type: "quete", image: { Format: "quete", Id: quete.Id }, textes: [], jets: [] });
            // (v314) Le croquis de MIA_ILLUSTRATEUR, après les paragraphes ; les PNJ nouveaux, en pleine page.
            const ill = m.Illustration;
            if (ill && ill.Url) entrees.push({ id: id + "-croquis", type: "illustration", image: ill, textes: [], jets: [] });
            (Array.isArray(m.Portraits_PNJ) ? m.Portraits_PNJ : []).forEach((p, k) => {
                if (p && p.Url) entrees.push({ id: `${id}-pnj${k}`, type: "portrait", image: p, textes: [], jets: [] });
            });
            continue;
        }
        if (m.Texte_Livre && (idsHeros.has(m.Auteur_ID) || m.Livre)) {
            entrees.push({ id, type: "joueur", auteurId: m.Auteur_ID, textes: parasDeTexte(m.Texte_Livre), jets: [] });
            continue;
        }
        if (AUTEURS_RECRITS.includes(m.Auteur_ID)) {
            if (m.Texte_Livre) entrees.push({ id, type: "temps", auteurId: m.Auteur_ID, textes: parasDeTexte(m.Texte_Livre), jets: [] });
            // (v428) l'arrivée dans un lieu : son image, en double page (voyage_groupe.js, annoncerArrivee)
            if (m.Texte_Livre && m.Illustration && m.Illustration.Url) entrees.push({ id: id + "-lieu", type: "illustration", image: m.Illustration, textes: [], jets: [] });
            continue;
        }
        if (["Date", "Système", "Date_En_Jeu"].includes(m.Auteur_Nom) || m.Auteur_ID === "Date") continue;
        const brut = sansBalises(m.Texte);
        if (!brut) continue;
        if (idsHeros.has(m.Auteur_ID)) entrees.push({ id, type: "ancien", auteurId: m.Auteur_ID, textes: [`${m.Auteur_Nom} : « ${brut} »`], jets: [] });
        else entrees.push({ id, type: "note", auteurId: m.Auteur_ID || "", textes: [brut], jets: [] });
    }
    return entrees;
}
// Une entrée en mots (jetons) : [[jetons du paragraphe 1], …].
function jetonsDe(entree) {
    const noms = nomsConnus();
    return (entree.textes || []).map(t => jetonsDuTexte(t, noms));
}

// Les jets demandés depuis la dernière narration, et ceux qui manquent.
function jetsEnAttente(messages) {
    const liste = (messages || []).slice().sort((a, b) => (a.Timestamp || 0) - (b.Timestamp || 0));
    let debut = -1;
    liste.forEach((m, i) => { if (m.Est_Narration_IA) debut = i; });
    const depuis = liste.slice(debut + 1);
    const demandes = [];
    depuis.forEach(m => { if (m.Auteur_ID === "ARBITRE_DES") (m.Jets_Demandes || []).forEach(j => demandes.push({ ...j, t: m.Timestamp || 0 })); });
    const jets = depuis.filter(m => estJet(m));
    const manquants = demandes.filter(d => !jets.some(j => j.Auteur_ID === d.idPerso && (j.Timestamp || 0) >= d.t
        && (!d.caracteristique || normCarac(caracDuJet(j)) === normCarac(d.caracteristique))));
    // (v561) Les paiements de mercenaires à valider (le post-it qui sort du livre, comme pour les dés).
    const paiements = depuis.filter(m => m.Auteur_ID === "ARBITRE_DES" && m.Paiement_Demande && !m.Paiement_Reponse)
        .map(m => ({ ...m.Paiement_Demande, idMessage: idDe(m) }));
    return { demandes, manquants, jets, paiements };
}
const cleDemande = (d) => `${d.t}-${d.idPerso}-${normCarac(d.caracteristique)}`;

// ---------------------------------------------------------------------
//  LA MISE EN PAGES
// ---------------------------------------------------------------------
// Un mesureur caché, de la taille d'une page, avec les styles des pages du
// récit : les paragraphes s'y posent un à un ; celui qui déborde est coupé
// au mot près et continue sur la page suivante.
let mesureur = null;
function boiteDeMesure(gauche) {
    const g = G();
    if (!g || !g.scene()) return null;
    const livre = g.livre();
    if (!mesureur || !mesureur.isConnected) {
        mesureur = document.createElement("div");
        mesureur.className = "page-papier recit-mesureur";
        mesureur.innerHTML = `<div class="contenu-page page-recit"></div>`;
        g.scene().appendChild(mesureur);
    }
    mesureur.style.width = (parseFloat(livre.style.width) || livre.clientWidth || 800) / 2 + "px";
    mesureur.style.height = (parseFloat(livre.style.height) || livre.clientHeight || 500) + "px";
    mesureur.classList.toggle("gauche", gauche);
    mesureur.classList.toggle("droite", !gauche);
    return mesureur.firstElementChild;
}
const SVG_DE = (classe, texte) => `<svg class="${classe}" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2 L36 11 L36 29 L20 38 L4 29 L4 11 Z"/><path d="M20 9 L31 27 L9 27 Z" class="facette"/>${texte != null ? `<text x="20" y="25">${texte}</text>` : ""}</svg>`;
function deDeMarge(jets, id) {
    return jets.map(j => {
        const classe = j.de === 20 ? " critique" : (j.de === 1 ? " fumble" : "");
        return `<span class="de-marge${classe}" data-e="${echapper(id || "")}" title="Jet de ${echapper(nomCaracJoli(j.carac))} : ${j.de} ${echapper(j.mod)} = ${j.total}">${SVG_DE("de-marge-svg", j.total)}</span>`;
    }).join("");
}
// LE CERVEAU À ENGRENAGE DE LA MARGE (v412). Nico : « un petit icône d'un cerveau
// avec dedans un engrenage, en petit, dans la marge ». Un toucher : ce qui a changé.
const SVG_CERVEAU = `<svg class="cerveau-marge-svg" viewBox="0 0 40 40" aria-hidden="true">`
    + `<path class="lobe" d="M20 7.5 C14 5 7.5 8.5 8 14.5 C4.5 16.5 4.5 23.5 8.5 25.5 C8.5 30.5 13.5 33.5 18 31.8 C19 32.6 21 32.6 22 31.8 C26.5 33.5 31.5 30.5 31.5 25.5 C35.5 23.5 35.5 16.5 32 14.5 C32.5 8.5 26 5 20 7.5 Z"/>`
    + `<path class="sillon" d="M12 13.5 C14 15 13 18 15.5 18.5 M28 13.5 C26 15 27 18 24.5 18.5 M11 24 C13 23 14.5 25 16 24 M29 24 C27 23 25.5 25 24 24"/>`
    + `<g class="engrenage"><path d="M20 15.2 L21.3 15.4 L21.7 16.9 L23.1 17.5 L24.4 16.7 L25.3 17.6 L24.5 18.9 L25.1 20.3 L26.6 20.7 L26.6 22 L25.1 22.4 L24.5 23.8 L25.3 25.1 L24.4 26 L23.1 25.2 L21.7 25.8 L21.3 27.3 L20 27.3 L18.7 27.3 L18.3 25.8 L16.9 25.2 L15.6 26 L14.7 25.1 L15.5 23.8 L14.9 22.4 L13.4 22 L13.4 20.7 L14.9 20.3 L15.5 18.9 L14.7 17.6 L15.6 16.7 L16.9 17.5 L18.3 16.9 L18.7 15.4 Z"/>`
    + `<circle cx="20" cy="21.3" r="2.2"/></g></svg>`;
const modeDevRecit = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
function cerveauDeMarge(cerveaux, id) {
    const lignes = cerveaux.flatMap(c => c.lignes || []);
    return `<span class="cerveau-marge" data-e="${echapper(id || "")}" data-social="${echapper(JSON.stringify(lignes))}" title="${echapper(lignes.join(" — "))}">${SVG_CERVEAU}</span>`;
}
// La bulle d'un cerveau touché : les liens qui ont bougé.
function montrerSocial(el) {
    let lignes = [];
    try { lignes = JSON.parse(el.dataset.social || "[]"); } catch (e) {}
    let bulle = document.getElementById("bulle-social");
    if (!bulle) { bulle = document.createElement("div"); bulle.id = "bulle-social"; document.body.appendChild(bulle); }
    bulle.innerHTML = `<div class="titre-bulle-social">Les fils invisibles</div>` + lignes.map(l => `<div class="ligne-bulle-social">${echapper(l)}</div>`).join("");
    const r = el.getBoundingClientRect();
    bulle.style.left = Math.max(8, Math.min(window.innerWidth - 300, r.right + 8)) + "px";
    bulle.style.top = Math.max(8, Math.min(window.innerHeight - 40 - 22 * lignes.length, r.top - 6)) + "px";
    bulle.classList.add("visible");
    son("page-prise", 0.4);
}
document.addEventListener("pointerdown", (ev) => {
    const b = document.getElementById("bulle-social");
    if (b && b.classList.contains("visible") && !(ev.target.closest && (ev.target.closest("#bulle-social") || ev.target.closest(".cerveau-marge")))) b.classList.remove("visible");
}, true);
window.montrerSocialIvalis = montrerSocial;
function enteteChapitre() {
    if (etat.lecture) {
        return `<div class="entete-recit"><span class="numero-chapitre">Chapitre ${romain(etat.lecture.numero)}</span>
                  <span class="titre-chapitre">${echapper(etat.lecture.titre || "")}</span>
                  <a class="lien-recit" data-recit="courant">← Revenir au chapitre en cours</a></div>`;
    }
    return `<div class="entete-recit"><span class="numero-chapitre">Chapitre ${romain(etat.chapitres.length + 1)}</span>
              <span class="titre-chapitre en-cours">en cours d'écriture</span></div>`;
}
function romain(n) {
    n = Math.max(1, Math.floor(Number(n) || 1));
    const t = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
    let r = "";
    t.forEach(([v, s]) => { while (n >= v) { r += s; n -= v; } });
    return r;
}

// LE RÉCIT D'UN SEUL SOUFFLE (v303). Nico : « j'aimerais que le récit soit
// fluide et continu, en intégrant ce que disent ou font les joueurs ». La
// ligne d'un joueur (récrite dans la voix du Narrateur) ne commence pas un
// nouveau paragraphe : elle continue celui qui précède, comme une phrase de
// plus. Chaque mot garde son entrée (data-e) et son rang (data-i) : l'encre
// écrit chaque entrée à son tour, même au milieu d'un paragraphe.
function paragraphesDuChapitre(entrees) {
    const paras = [];
    for (const e of entrees) {
        if (e.image) { etat.totaux[e.id] = 0; paras.push({ e: e.id, type: e.type, image: e.image, mots: [] }); continue; }
        const blocs = jetonsDe(e);
        let i0 = 0;
        etat.totaux[e.id] = blocs.reduce((n, p) => n + p.length, 0);
        blocs.forEach((jetons, k) => {
            const mots = jetons.map((h, x) => ({ h, e: e.id, i: i0 + x }));
            if (k === 0 && e.jets.length && mots.length) mots[0].de = e.jets;
            // (v412) le petit cerveau à engrenage se pose en marge du paragraphe qui a fait bouger un lien
            // (v417) Nico : « le symbole des fils invisibles dans les marges du récit : affiche-le
            // seulement quand le mode DEV est activé ».
            const cerveaux = modeDevRecit() ? (e.cerveaux || []).filter(c => c && Number(c.para) === k) : [];
            if (cerveaux.length && mots.length) mots[0].cerveau = cerveaux;
            // v307 : Nico, « quand les joueurs écrivent leur texte, fais que l'IA saute
            // quand même une ligne pour aérer le texte » — la ligne d'un joueur ouvre
            // son paragraphe (la plume l'écrit toujours dans la continuité du récit).
            paras.push({ e: e.id, type: e.type, mots });
            i0 += jetons.length;
        });
    }
    return paras;
}
// (v457) LE SCEAU « QUÊTE ACCOMPLIE » : un cachet de cire rouge à la suite du texte ; touché, il
// ouvre la page de la mission (en lecture, avec ses récompenses : grimoire_mission.js).
function htmlSceauQuete(para) {
    const M = window.MISSIONS_GUILDE;
    const dessin = M && typeof M.sceauCire === "function" ? M.sceauCire("QUÊTE", "ACCOMPLIE", "quete-recit") : "";
    return `<figure class="sceau-quete-recit" data-e="${echapper(para.e)}" role="button" tabindex="0" title="La mission accomplie" aria-label="Quête accomplie : voir la mission">`
        + `${dessin}<figcaption class="texte-cache">Quête accomplie</figcaption></figure>`;
}
// LES CROQUIS (v314, illustrations_recit.js) : une taille tirée par l'IA, centrés
// sur la page (v318), le tout stable d'un affichage à l'autre.
// Un croquis déjà vu ne se redessine pas.
etat.croquisVus = etat.croquisVus || new Set();
function htmlCroquis(para) {
    const im = para.image, r = hasard("croquis-" + para.e);
    // (v318, Nico : « centre l'image sur la page ») : toujours au milieu.
    const place = "milieu"; r();
    const neuf = !etat.croquisVus.has(para.e);
    if (neuf) setTimeout(() => etat.croquisVus.add(para.e), 4000);
    // (v328, Nico : « l'image du récit, en taille fixe : la moitié d'une page, centrée ;
    // s'il n'y a pas la place, elle se dessine sur la page suivante ») : un cadre
    // d'une demi-page de haut (grimoire_recit.css), l'image centrée dedans.
    const penche = ((r() * 2 - 1) * 2.2).toFixed(1);
    return `<figure class="croquis-recit demi-page place-${place}${neuf ? " neuf" : ""}" data-e="${echapper(para.e)}" style="--penche:${penche}deg">`
        + `<img src="${echapper(globalThis.IMAGES.url(im.Url))}" alt="" draggable="false"></figure>`;
}
function htmlPortraitPleinePage(para) {
    const im = para.image;
    // (v346) Le portrait fait comme l'avatar des héros : il arrive en fondu, préchargé.
    // (v428) Nico : « son image tout en bas de la page, et son nom en plus gros, au-dessus de lui ».
    if (im.Format === "avatar") return `<figure class="portrait-pleine-page portrait-avatar" data-e="${echapper(para.e)}">`
        + `<figcaption>${echapper(im.Nom || "")}</figcaption>${imgDuFond(im.Url, im.Nom || "")}</figure>`;
    const neuf = !etat.croquisVus.has(para.e);
    if (neuf) setTimeout(() => etat.croquisVus.add(para.e), 4000);
    return `<figure class="portrait-pleine-page${neuf ? " neuf" : ""}" data-e="${echapper(para.e)}">`
        + `<img src="${echapper(globalThis.IMAGES.url(im.Url))}" alt="${echapper(im.Nom || "")}" draggable="false"><figcaption>${echapper(im.Nom || "")}</figcaption></figure>`;
}
// LES ILLUSTRATIONS EN DOUBLE PAGE (v346). Nico : « les images vont se mettre en pleine
// double page avec la transition en dégradé, comme les fonds des classes et des races ;
// l'image se pose sur la première page de droite suivante vierge, et le texte suivant ne
// peut pas s'écrire dessus ; la page de gauche, là où il y a le dégradé, on peut écrire
// dessus » ; « elles apparaissent en fondu si le joueur est sur la page, et se préchargent
// comme les images des classes et des races ». Le fond de la double page : les mêmes
// voiles que les classes (grimoire_creation.css, .fond-classe).
etat.fondsPrets = etat.fondsPrets || new Set();     // les images déjà chargées : plus de fondu
function imgDuFond(url, alt) {
    url = globalThis.IMAGES.url(url);
    const u = echapper(url), a = echapper(alt || "");
    return etat.fondsPrets.has(url) ? `<img class="pret" src="${u}" alt="${a}" draggable="false">`
        : `<img data-src="${u}" alt="${a}" draggable="false" decoding="async">`;
}
const htmlFondRecit = (para, cote) => `<div class="fond-classe fond-recit ${cote}" data-e="${echapper(para.e)}" aria-hidden="true">${imgDuFond(para.image.Url)}</div>`;
// Les images de la double page ouverte, de la suivante et de la précédente.
function chargerImagesRecit(el) {
    if (!el) return;
    el.querySelectorAll("img[data-src]").forEach(img => {
        if (img.getAttribute("src")) return;
        const url = img.dataset.src;
        const pret = () => { etat.fondsPrets.add(url); img.classList.add("pret"); };
        img.src = url;
        if (typeof img.decode === "function") img.decode().then(pret, pret); else img.onload = pret;
    });
}
function prechargerImagesRecit() {
    const g = G(), pf = g && g.pageFlip();
    if (!etat.actif || !pf || !etat.elements.length) return;
    const ici = pf.getCurrentPageIndex(), gauche = ici % 2 === 1 ? ici : ici - 1;
    [0, 1, 2, 3, -2, -1].forEach(d => chargerImagesRecit(etat.elements[gauche + d - premiereSuite()]));
}
// Rend les pages du chapitre (HTML) : une page par élément.
const PLACE_ECRITURE = `<div class="place-ecriture"></div>`;
function paginer(entrees) {
    const pages = [];
    let j = 0;
    let boite = boiteDeMesure(true);
    if (!boite) return pages;
    boite.innerHTML = enteteChapitre();
    const deborde = () => boite.scrollHeight > boite.clientHeight + 1;
    const vide = () => !boite.querySelector(".para-recit");
    // (v346) Une page de droite promise à une image : elle se pose dès que sa page de
    // gauche est pleine ; les images qui attendent leur double page, dans l'ordre.
    let reservee = null;
    const enAttente = [];
    // (v451) Nico : « un peu d'écriture en haut de page et beaucoup d'espace libre ; de l'autre côté a
    // poppé l'avatar d'un PNJ, et au lieu de continuer le récit dans l'espace vide, il a écrit sur la
    // page après la photo ». Le portrait d'un PNJ qui ne peut pas aller en face attend la prochaine page
    // libre : le texte finit de remplir la page où il s'écrit, puis le portrait prend la page suivante.
    const portraitsEnAttente = [];
    const ouvrirGauche = () => { const im = enAttente.shift(); if (!im) return; if (im.gauche) boite.innerHTML = im.gauche; reservee = im.droite; };
    const fermer = () => {
        pages.push(boite.innerHTML); j++;
        if (j % 2 === 1 && reservee !== null) { pages.push(reservee); reservee = null; j++; }
        // (une page de gauche promise au dégradé d'une double page passe avant le portrait)
        while (portraitsEnAttente.length && !(j % 2 === 0 && enAttente.length)) {
            pages.push(portraitsEnAttente.shift()); j++;
            if (j % 2 === 1 && reservee !== null) { pages.push(reservee); reservee = null; j++; }
        }
        boite = boiteDeMesure(j % 2 === 0); boite.innerHTML = "";
        if (j % 2 === 0) ouvrirGauche();
    };
    // L'image prend la première page de droite vierge : celle d'en face si on écrit à
    // gauche ; celle-ci si on est sur une page de droite encore blanche (sa gauche reçoit
    // le dégradé) ; sinon la double page suivante.
    const placer = (im) => {
        if (j % 2 === 0 && reservee === null) {
            if (im.gauche) boite.insertAdjacentHTML("afterbegin", im.gauche);
            reservee = im.droite;
        } else if (j % 2 === 1 && !boite.innerHTML.trim()) {
            if (im.gauche) pages[pages.length - 1] = im.gauche + pages[pages.length - 1];
            boite.innerHTML = im.droite;
            fermer();
        } else enAttente.push(im);
    };
    for (const para of paragraphesDuChapitre(entrees)) {
        // (v314) LES IMAGES : le croquis suit le texte (v328 : toujours une demi-page ;
        // sur la page suivante s'il n'y tient pas) ; le portrait d'un PNJ prend une page entière.
        // (v346) Le portrait, en pleine page de droite ; l'illustration, en double page.
        if (para.image) {
            // (v428) Nico : « l'avatar du PNJ peut se mettre sur la première page libre » : une
            // page blanche, celle-ci ; sinon la page d'en face (on écrit à gauche) ; sinon la
            // suivante, de quelque côté qu'elle soit.
            if (para.type === "portrait") {
                const html = htmlPortraitPleinePage(para);
                if (!boite.innerHTML.trim()) { boite.innerHTML = html; fermer(); }
                else if (j % 2 === 0 && reservee === null) reservee = html;
                else portraitsEnAttente.push(html);
                continue;
            }
            if (para.image.Format === "double-page") { placer({ gauche: htmlFondRecit(para, "gauche"), droite: htmlFondRecit(para, "droite") }); continue; }
            const tmp = document.createElement("div");
            tmp.innerHTML = para.image.Format === "quete" ? htmlSceauQuete(para) : htmlCroquis(para);
            const fig = tmp.firstElementChild;
            boite.appendChild(fig);
            if (deborde()) {
                boite.removeChild(fig);
                if (!vide() || boite.querySelector("figure")) fermer();
                boite.appendChild(fig);
            }
            continue;
        }
        const mots = para.mots;
        let debut = 0, premier = true;
        // (le petit dé de la marge se pose sur la ligne du premier mot de son action)
        const remplir = (p, a, b) => {
            p.innerHTML = mots.slice(a, b).map(m => (m.de ? deDeMarge(m.de, m.e) : "") + (m.cerveau ? cerveauDeMarge(m.cerveau, m.e) : "")
                + `<span class="mot" data-e="${echapper(m.e)}" data-i="${m.i}">${m.h}</span>`).join(" ");
        };
        while (debut < mots.length) {
            const p = document.createElement("p");
            p.className = `para-recit type-${para.type}${premier ? " premier" : " suite"}`;
            p.dataset.e = para.e;
            remplir(p, debut, mots.length);
            boite.appendChild(p);
            if (!deborde()) { debut = mots.length; break; }
            let lo = 0, hi = mots.length - debut;
            while (lo < hi) {
                const mid = Math.ceil((lo + hi) / 2);
                remplir(p, debut, debut + mid);
                if (deborde()) hi = mid - 1; else lo = mid;
            }
            if (lo === 0) {
                boite.removeChild(p);
                if (vide()) { remplir(p, debut, debut + 1); boite.appendChild(p); debut += 1; premier = false; }
                fermer();
                continue;
            }
            remplir(p, debut, debut + lo);
            debut += lo;
            premier = false;
            fermer();
        }
    }
    // (v548) Nico : « le gros post-it où les joueurs écrivent leur RP, intègre-le de façon dynamique à la suite du
    // RP » ; « à la place du post-it du narrateur, un bouton discret, comme écrit à la main, toujours à la fin du
    // récit ». Au bout du chapitre en cours, une place gardée sur la page : la plume des joueurs et l'appel du
    // Narrateur s'y posent (placerZoneEcriture). Pas de place assez grande en bas de la page : elle passe à la suivante.
    // Fermer les pages illustrées avant de réserver la plume. Sinon les derniers
    // portraits peuvent se retrouver sur une autre double page après les boutons.
    if (!etat.lecture) {
        while (portraitsEnAttente.length || enAttente.length) fermer();
        boite.insertAdjacentHTML("beforeend", PLACE_ECRITURE);
        if (deborde()) { boite.lastElementChild.remove(); fermer(); boite.insertAdjacentHTML("beforeend", PLACE_ECRITURE); }
    }
    if (boite.innerHTML.trim() || !pages.length) {
        pages.push(boite.innerHTML || `<p class="page-blanche"></p>`);
        if (reservee !== null && pages.length % 2) { pages.push(reservee); reservee = null; }
    }
    // (v451) Les portraits qui attendaient leur page libre : chacun la sienne, à la suite.
    while (portraitsEnAttente.length) {
        pages.push(portraitsEnAttente.shift());
        if (reservee !== null && pages.length % 2) { pages.push(reservee); reservee = null; }
    }
    // (v346) Les images qui attendaient : chacune sa double page, à la suite.
    while (enAttente.length) { const im = enAttente.shift(); if (pages.length % 2) pages.push(""); pages.push(im.gauche, im.droite); }
    boite.innerHTML = "";                  // le mesureur ne garde rien (ses mots ne sont pas ceux du livre)
    if (pages.length % 2) pages.push("");
    // (v304 : la petite flèche noire en bas à droite ; v556 : remplacée par les deux flèches blanches du bas, #recit-fleches.)
    return pages;
}

// LE SOMMAIRE DU RÉCIT (pages 5-6) : les chapitres finis, puis celui en cours.
// (v428) Nico : « à côté de "Le récit", une petite roue crantée rouge, visible en mode dev
// seulement ; un clic affiche des petits − rouges à côté des chapitres ; un clic sur un − 
// supprime le chapitre du livre et de la base, avec les images qui sont dedans (sauf les
// PNJ) ». Les chapitres finis seulement (le chapitre en cours vit dans le chat).
const ROUE_SOMMAIRE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 2h3.4l.5 2.6c.7.2 1.3.5 1.9.9l2.3-1.3 2.4 2.4-1.3 2.3c.4.6.7 1.2.9 1.9l2.6.5v3.4l-2.6.5c-.2.7-.5 1.3-.9 1.9l1.3 2.3-2.4 2.4-2.3-1.3c-.6.4-1.2.7-1.9.9l-.5 2.6h-3.4l-.5-2.6c-.7-.2-1.3-.5-1.9-.9l-2.3 1.3-2.4-2.4 1.3-2.3c-.4-.6-.7-1.2-.9-1.9L2 13.7v-3.4l2.6-.5c.2-.7.5-1.3.9-1.9L4.2 5.6l2.4-2.4 2.3 1.3c.6-.4 1.2-.7 1.9-.9zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/></svg>`;
const SVG_COPIE = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16V5a2 2 0 0 1 2-2h9"/></svg>`;
function sommaireHtml() {
    const dev = modeDevRecit();
    if (!dev) etat.suppression = false;
    // (v463) Nico : « quand on appuie sur la roue crantée rouge, fais aussi apparaître un petit bouton pour copier dans
    // le presse-papier tout le texte du chapitre, lancers de dés et fils invisibles compris, au bon endroit ».
    const copier = (id, numero) => dev && etat.suppression ? `<button type="button" class="copie-sommaire" data-copier="${echapper(id)}" title="Copier le texte du chapitre (DEV)" aria-label="Copier le texte du chapitre ${echapper(romain(numero))}">${SVG_COPIE}</button>` : "";
    // (v529) Nico : « un bouton DEV pour remettre à zéro le chapitre en cours : ça efface le chat / le livre et met juste
    // "Vous êtes au camp." » Sur la ligne du chapitre en cours, avec la roue.
    const remettre = (id) => dev && etat.suppression && id === "courant" ? `<button type="button" class="reset-sommaire" data-reset-chapitre="1" title="Remettre le chapitre en cours à zéro (DEV)" aria-label="Remettre le chapitre en cours à zéro">↺</button>` : "";
    const ligne = (id, numero, titre, classe, idChap) =>
        `<div class="ligne-sommaire-dev">${dev && etat.suppression && idChap ? `<button type="button" class="moins-sommaire" data-supprimer="${echapper(idChap)}" title="Supprimer ce chapitre (DEV)" aria-label="Supprimer le chapitre ${echapper(romain(numero))}">−</button>` : ""}${remettre(id)}${copier(id, numero)}<a class="ligne-sommaire${classe ? " " + classe : ""}" data-recit="${echapper(id)}"><span class="num">${romain(numero)}</span><span class="tit">${echapper(titre)}</span></a></div>`;
    const finis = etat.chapitres.map(c => ligne("chap:" + c.id, c.Numero, c.Titre || "Sans titre", "", c.id));
    // (v483) Avec un camp : l'expédition en cours, ou le camp entre deux expéditions.
    const campRecit = window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null, expRecit = (window.PARTIE_DATA || {}).Expedition;
    const libelleCourant = !campRecit ? "Le chapitre en cours" : expRecit && expRecit.En_Cours ? `Expédition ${expRecit.Numero || ""}, en cours` : "Au camp, entre deux expéditions";
    const courant = ligne("courant", etat.chapitres.length + 1, libelleCourant, "courant");
    const toutes = [...finis, courant];
    const gauche = toutes.slice(0, 8), droite = toutes.slice(8);
    return [
        `<div class="contenu-page page-sommaire">
           <h2 class="titre-sommaire">Le récit${dev ? `<button type="button" class="roue-sommaire${etat.suppression ? " ouverte" : ""}" title="Supprimer des chapitres (DEV)" aria-label="Supprimer des chapitres">${ROUE_SOMMAIRE}</button>` : ""}</h2>
           <svg class="fleuron" viewBox="0 0 200 24" aria-hidden="true"><path d="M 8 12 C 40 4 70 4 92 12 M 108 12 C 130 4 160 4 192 12 M 92 12 C 96 6 104 6 108 12 C 104 18 96 18 92 12 Z"/><circle cx="100" cy="12" r="2.2"/></svg>
           <div class="liste-sommaire">${gauche.join("")}</div>
         </div>`,
        `<div class="contenu-page page-sommaire droite">
           <div class="liste-sommaire">${droite.join("")}</div>
           <p class="note-sommaire">Un chapitre se ferme quand le groupe reprend la route ; son titre s'écrit alors.</p>
         </div>`
    ];
}

// ---------------------------------------------------------------------
//  LE RENDU : les pages de la suite, posées dans le livre
// ---------------------------------------------------------------------
// (v315 : les taches de café des pages du récit sont retirées — Nico : « ce
// n'est pas beau ». Les papiers vieillis restent.)
function creerPage(i) {
    const el = document.createElement("div");
    el.className = `page-grimoire page-papier ${(premiereSuite() + i) % 2 === 1 ? "gauche" : "droite"} page-suite`;
    el.id = "grimoire-suite-" + i;
    return el;
}
function rendre() {
    const g = G();
    if (!etat.actif || !g) return;
    const entrees = etat.lecture ? etat.lecture.entrees : construireEntrees(etat.messages);
    // Les entrées nouvelles s'écrivent ; celles d'avant (et un chapitre relu) sont déjà là.
    if (!etat.lecture) {
        entrees.forEach(e => {
            if (!etat.affiches.has(e.id)) {
                etat.affiches.add(e.id);
                if (etat.initialRecu) etat.ecrits[e.id] = 0;
            }
        });
    }
    etat.totaux = {};
    const recit = paginer(entrees);
    // (Une page de droite garde sa marge basse pour le parchemin d'écriture.)
    const html = [...sommaireHtml(), ...recit.map(h => `<div class="contenu-page page-recit">${h}</div>`)];
    let change = html.length !== etat.elements.length;
    while (etat.elements.length < html.length) etat.elements.push(creerPage(etat.elements.length));
    if (etat.elements.length > html.length) etat.elements.length = html.length;
    html.forEach((h, i) => {
        if (etat.htmlPages[i] !== h) { etat.elements[i].innerHTML = h; etat.htmlPages[i] = h; }
    });
    etat.htmlPages.length = html.length;
    const avant = etat.pagesRecit;
    etat.pagesRecit = recit.length;
    if (change) g.definirSuite(etat.elements);
    placerZoneEcriture();
    prechargerImagesRecit();
    appliquerEcriture();
    // (v304 : le livre ne tourne plus tout seul quand le récit passe à la page
    // suivante — la plume finit la double page ouverte, le lecteur tourne.)
    majInterface();
}
// (v548) La plume des joueurs et l'appel du Narrateur, dans la place gardée au bout du récit (la même zone,
// déplacée : ce qu'on y a écrit reste) ; un chapitre relu n'en a pas.
function placerZoneEcriture() {
    if (!elts || !elts.ecriture) return;
    let place = null;
    for (const el of etat.elements) { place = el.querySelector(".place-ecriture"); if (place) break; }
    if (!place) { if (elts.ecriture.parentNode) elts.ecriture.remove(); return; }
    if (elts.ecriture.parentNode !== place) place.appendChild(elts.ecriture);
}
// Les mots pas encore écrits se cachent (l'encre les écrira).
function appliquerEcriture() {
    Object.keys(etat.ecrits).forEach(id => {
        const n = etat.ecrits[id], total = etat.totaux[id] || 0;
        etat.elements.forEach(el => el.querySelectorAll(`.mot[data-e="${CSS.escape(id)}"]`).forEach(m => {
            m.classList.toggle("a-ecrire", Number(m.dataset.i) >= n);
        }));
        if (n >= total && total > 0 && !etat.lecture) { /* fini : on le garde, il ne se cache plus */ }
    });
    if (Object.keys(etat.ecrits).some(id => etat.ecrits[id] < (etat.totaux[id] || 0))) demarrerPlume();
}

// LA PLUME QUI ÉCRIT : les mots apparaissent un à un, à l'encre, au bruit de
// la plume ; la page suit si le texte passe sur la double page suivante.
function demarrerPlume() {
    if (etat.minuteur) return;
    etat.minuteur = setInterval(ecrireUnMot, 1000 / MOTS_PAR_SECONDE);
}
function ecrireUnMot() {
    const ordre = construireOrdreEcriture();
    const id = ordre.find(x => etat.ecrits[x] < (etat.totaux[x] || 0));
    if (!id) { clearInterval(etat.minuteur); etat.minuteur = null; majInterface(); return; }
    const i = etat.ecrits[id];
    let mot = null;
    for (const el of etat.elements) { mot = el.querySelector(`.mot[data-e="${CSS.escape(id)}"][data-i="${i}"]`); if (mot) break; }
    // LA PLUME FINIT LA DOUBLE PAGE OUVERTE (v304). Nico : « quand le récit
    // va créer une nouvelle page, il tourne de suite la page ; on va faire
    // autrement : il va finir la page en cours et laisser le joueur tourner
    // la page lui-même pour lire la suite ». Un mot qui tombe sur une page
    // pas encore ouverte attend que le lecteur y arrive ; un mot sur une page
    // qu'il a déjà dépassée s'écrit d'un coup.
    // v307 : Nico, « quand le texte s'écrit sur les pages d'après, fais-les écrire
    // directement, pas quand le joueur tourne la page : quand il la tournera, les
    // mots seront déjà écrits ». Hors de la double page ouverte (avant, après, ou
    // le lecteur ailleurs dans le livre), l'encre se pose d'un coup ; seule une
    // page en mouvement fait attendre la plume. (La petite flèche reste.)
    const ou = mot ? placeDuMot(mot) : "ouvert";
    if (ou === "attente") return;
    if (ou !== "ouvert") {
        while (mot && !["ouvert", "attente"].includes(placeDuMot(mot))) {
            mot.classList.remove("a-ecrire");
            etat.ecrits[id] += 1;
            mot = null;
            for (const el of etat.elements) { mot = el.querySelector(`.mot[data-e="${CSS.escape(id)}"][data-i="${etat.ecrits[id]}"]`); if (mot) break; }
        }
        return;
    }
    etat.ecrits[id] = i + 1;
    if (mot) {
        mot.classList.remove("a-ecrire");
        mot.classList.add("ecrit");
        if (Math.random() < 0.6) son("plume-ecrit", 0.8);
    }
}
// Où est ce mot pour le lecteur : sur la double page ouverte, avant, ou après ?
function placeDuMot(mot) {
    const g = G(), pf = g && g.pageFlip();
    if (!pf || etat.lecture) return "ouvert";
    const index = premiereSuite() + etat.elements.indexOf(mot.closest(".page-suite"));
    const ici = pf.getCurrentPageIndex(), gauche = ici % 2 === 1 ? ici : ici - 1;
    if (pf.getState() !== "read" || (g.defileEnCours && g.defileEnCours())) return "attente";
    if (!g.ouvert() || ici < premiereRecit() || ici >= finDuRecit()) return "ailleurs";
    if (index < gauche) return "avant";
    if (index > gauche + 1) return "apres";
    return "ouvert";
}
// L'ordre des entrées dans le livre (celles d'abord, celles d'après ensuite).
function construireOrdreEcriture() {
    const vus = [];
    etat.elements.forEach(el => el.querySelectorAll(".mot[data-e]").forEach(m => { if (!vus.includes(m.dataset.e)) vus.push(m.dataset.e); }));
    Object.keys(etat.ecrits).forEach(id => { if (!vus.includes(id)) vus.push(id); });
    return vus;
}
function allerALaDernierePage() {
    const g = G();
    if (!g) return;
    g.allerALaPage(pageALire);   // (v548) calculée à l'arrivée (grimoire.js, allerALaPage)
}
// LÀ OÙ ON N'A PAS ENCORE LU (v311). Nico : « le narrateur a écrit sur trois
// pages, ça m'a ouvert direct à la troisième ; il faudrait que, si je n'ai pas lu
// la suite, ça s'ouvre là où je n'ai pas encore lu ». Le livre retient (sur ce
// poste, pour chaque partie) le dernier mot écrit qu'on a eu sous les yeux — la
// fin de la double page ouverte, posée, sur le récit ; le récit s'ouvre sur la
// double page du mot suivant. Tout lu (ou rien de retenu) : la dernière page.
const cleLu = () => "ivalis_livre_lu_" + (etat.idPartie || "");
const tousLesMots = () => etat.elements.flatMap(el => [...el.querySelectorAll(".mot[data-e]")]);
const rangDe = (mots, lu) => lu ? mots.findIndex(m => m.dataset.e === lu.e && m.dataset.i === String(lu.i)) : -1;
function noterLecture() {
    const g = G(), pf = g && g.pageFlip();
    if (!pf || !surLeRecit() || pf.getState() !== "read" || (g.defileEnCours && g.defileEnCours())) return;
    const ici = pf.getCurrentPageIndex(), gauche = ici % 2 === 1 ? ici : ici - 1;
    const vus = [gauche, gauche + 1].map(i => etat.elements[i - premiereSuite()]).filter(Boolean)
        .flatMap(el => [...el.querySelectorAll(".mot[data-e]:not(.a-ecrire)")]);
    const dernier = vus[vus.length - 1];
    if (!dernier) return;
    const mots = tousLesMots();
    if (rangDe(mots, etat.lu) >= mots.indexOf(dernier)) return;
    etat.lu = { e: dernier.dataset.e, i: Number(dernier.dataset.i) };
    try { localStorage.setItem(cleLu(), JSON.stringify(etat.lu)); } catch (e) {}
}
function pageALire() {
    const derniere = premiereRecit() + Math.max(etat.pagesRecit, 2) - 1;
    const finale = derniere % 2 === 1 ? derniere : derniere - 1;
    const mots = tousLesMots(), rang = rangDe(mots, etat.lu);
    if (rang < 0 || rang + 1 >= mots.length) return finale;
    const page = premiereSuite() + etat.elements.indexOf(mots[rang + 1].closest(".page-suite"));
    if (page < premiereRecit()) return finale;
    return Math.min(finale, page % 2 === 1 ? page : page - 1);
}

// ---------------------------------------------------------------------
//  LES ÉLÉMENTS DU RÉCIT AUTOUR DU LIVRE
// ---------------------------------------------------------------------
let elts = null;
const SVG_PLUME = `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="plein" d="M34 3 C24 8 15 18 11 31 C18 24 28 16 34 3 Z"/><path d="M34 3 C26 14 18 24 7 37"/></svg>`;
// LA TÊTE QUI PARLE (v312) : Nico, « récupère le bouton du micro pour le mettre
// au-dessus de la plume, dans l'encart où les joueurs écrivent ; un dessin en noir
// dans le même style que la plume, d'un symbole de tête qui parle, discret ».
const SVG_TETE_PARLE = `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="plein" d="M9 33 C8 27 6 24 6.5 18 C7 10 13 5.5 19.5 6 C25 6.4 28.5 10.5 28.6 15.5 C28.7 17.5 30.5 19.5 30.6 20.6 C30.7 21.6 29 21.8 28.7 22.4 C28.5 23 29 24.6 28.4 25.4 C27.8 26.2 26.6 25.8 26.6 26.8 C26.6 28 27.4 29.6 25.8 30.4 C24.2 31.2 21 30.3 20.2 31.3 C19.6 32 19.8 33 19.8 34"/><path d="M32.5 13.5 C34.4 15.2 34.6 18.6 32.6 20.6"/><path d="M35.2 10.6 C38.6 13.8 38.8 20.6 35.4 23.8"/></svg>`;
// (v548) Le cadre du bouton noir : un trait d'encre tracé à la main, qui ne se referme pas tout à fait.
const CADRE_MAIN = `<svg class="cadre-main" viewBox="0 0 200 50" preserveAspectRatio="none" aria-hidden="true"><path d="M7 9 C40 5 95 7 140 5.5 C163 4.8 182 6 194 8.5 C196.5 18 195.5 32 193 42.5 C150 45.5 95 44 52 45.2 C33 45.7 18 45 6.5 43.5 C4.5 33 5 20 8.5 7"/><path class="reprise" d="M186 4 C190 5 193.5 7.5 195 11"/></svg>`;
// (v555) Le ruban du marque-page de gauche (l'image de Nico).
const IMAGE_RUBAN = globalThis.IMAGES.url("img:Marque-page_en_ruban_teal_brod%C3%A9_gibbep.png");
const SILHOUETTE = `<svg class="silhouette" viewBox="0 0 100 140" aria-hidden="true"><path d="M50 18 C64 18 70 30 69 42 C68 56 60 66 50 66 C40 66 32 56 31 42 C30 30 36 18 50 18 Z"/><path d="M14 136 C16 104 30 84 50 82 C70 84 84 104 86 136"/></svg>`;
function creerElements() {
    const g = G();
    const scene = g.scene(), livre = g.livre(), ecran = g.ecran();
    const avantLivre = (el) => scene.insertBefore(el, livre);
    // L'agrafe reste au bord du livre. Le tissu entraîne le portrait et le
    // nom ensemble, y compris quand il remonte sous la ferrure.
    const avatars = document.createElement("div");
    avatars.className = "recit-avatars";
    avatars.id = "recit-avatars";
    const papier = id => `<div class="papier-avatar" id="${id}">
        <div class="cadre-portrait" id="${id}-image"></div>
        <div class="nom-portrait" id="${id}-nom"></div>
    </div>`;
    avatars.innerHTML = `<div class="passant-recit"><div class="tissu-recit">
        <img class="ruban-image" src="${IMAGE_RUBAN}" alt="" draggable="false">
        <div class="broderies-recit" aria-hidden="true"><i></i><i></i></div>
        ${papier("recit-avatar")}${papier("recit-portrait")}
    </div></div>
    <div class="agrafe-recit" aria-hidden="true"><i></i></div>`;
    scene.insertBefore(avatars, document.getElementById("grimoire-marque-page") || livre);
    const portrait = avatars.querySelector("#recit-portrait"), avatar = avatars.querySelector("#recit-avatar");
    const notes = document.createElement("div");
    notes.className = "recit-notes";
    notes.id = "recit-notes";
    avantLivre(notes);
    // (v548) Le papier d'écriture et le post-it du Narrateur ne sortent plus du livre : une zone dans la page, à
    // la suite du récit. Un bouton noir, comme tracé à la main, « prend la plume » ; le premier qui écrit la
    // garde (les autres attendent, v387) ; envoyé, son texte part en poussière dans le livre et s'y récrit.
    // Dessous, discret, l'appel du Narrateur, avec le compte des joueurs qui l'ont demandé (v456).
    const ecriture = document.createElement("div");
    ecriture.className = "zone-ecriture-recit";
    ecriture.id = "recit-ecriture";
    ecriture.innerHTML = `<div class="choix-heros" id="recit-choix-heros"></div>
      <button type="button" class="bouton-main bouton-ecrire" id="recit-ecrire">${CADRE_MAIN}${SVG_PLUME}<span id="recit-ecrire-texte">Prendre la plume</span></button>
      <form class="saisie-livre" id="recit-form" novalidate>
        <textarea id="recit-saisie" rows="3" maxlength="900" placeholder="Ce que ton héros dit ou fait…"></textarea>
        <span class="outils-saisie">
          <button type="button" class="ecriture-micro" id="recit-micro" aria-label="Dicter à voix haute" title="Dicter à voix haute">${SVG_TETE_PARLE}</button>
          <button type="submit" class="ecriture-plume" id="recit-envoyer" aria-label="Écrire dans le livre" title="Écrire dans le livre">${SVG_PLUME}</button>
        </span>
      </form>
      <div class="plume-occupee" id="recit-plume-occupee" aria-live="polite"></div>
      <button type="button" class="bouton-main bouton-narrateur" id="recit-postit" aria-label="Appeler le Narrateur pour la suite">
        <span class="mot-narrateur">Appeler le Narrateur</span><span class="compte-narrateur" id="recit-compte-narrateur"></span></button>
      <button type="button" class="bouton-main bouton-narrateur" id="recit-partir">
        <span class="mot-narrateur">Partir</span><span class="compte-narrateur"></span></button>`;
    const postit = ecriture.querySelector("#recit-postit");
    const partir = ecriture.querySelector("#recit-partir");
    const poussiere = document.createElement("div");
    poussiere.className = "recit-poussiere";
    poussiere.id = "recit-poussiere";
    ecran.appendChild(poussiere);
    // (v556) Nico : « le bouton sur les pages RP pour tourner la page : à la place, au milieu du livre, tout en bas de
    // l'écran, en tout petit, deux petites flèches blanches » : sur le bas de la couverture, sous le dos du livre.
    const fleches = document.createElement("div");
    fleches.className = "fleches-recit";
    fleches.id = "recit-fleches";
    fleches.innerHTML = `<button type="button" class="fleche-recit" data-sens="prec" aria-label="Page précédente" title="Page précédente"><svg viewBox="0 0 10 16" aria-hidden="true"><path d="M7.5 2 L2.5 8 L7.5 14"/></svg></button>`
        + `<button type="button" class="fleche-recit" data-sens="suiv" aria-label="Page suivante" title="Page suivante"><svg viewBox="0 0 10 16" aria-hidden="true"><path d="M2.5 2 L7.5 8 L2.5 14"/></svg></button>`;
    scene.appendChild(fleches);
    toucherVite(fleches, (cible) => { const b = cible.closest && cible.closest(".fleche-recit"); if (!b) return false; tournerLaPageDuRecit(b.dataset.sens === "suiv"); return true; }, true);
    elts = { portrait, avatar, avatars, notes, postit, ecriture, partir, poussiere, fleches, saisie: ecriture.querySelector("textarea"), form: ecriture.querySelector("form") };
    toucherVite(partir, () => demanderDepart());
    elts.form.addEventListener("submit", (ev) => { ev.preventDefault(); envoyer(); });
    elts.saisie.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); envoyer(); } });
    elts.saisie.addEventListener("input", surSaisie);          // (v387) la plume se prend à la première lettre
    // (v548) Le bouton noir ouvre la page d'écriture ; vide et quittée, elle se referme.
    toucherVite(ecriture.querySelector("#recit-ecrire"), () => ouvrirEcriture());
    elts.saisie.addEventListener("blur", () => setTimeout(() => {
        if (elts && !elts.saisie.value.trim() && !etat.envoi && !dictee.voulue && document.activeElement !== elts.saisie) { elts.ecriture.classList.remove("ouverte"); majInterface(); }
    }, 250));
    elts.micro = ecriture.querySelector("#recit-micro");
    toucherVite(elts.micro, () => basculerDictee());
    toucherVite(postit, () => lancerNarrateur());
    // (v312) Les papiers des avatars : un toucher ouvre la fiche du héros.
    toucherVite(avatar, () => ouvrirFicheDuPapier(avatar));
    toucherVite(portrait, () => ouvrirFicheDuPapier(portrait));
    // Les liens du récit (noms, chapitres) et le choix du héros : une seule
    // fois par scène (elle sert à toutes les parties).
    if (scene.__recit) return;
    scene.__recit = true;
    toucherVite(scene, (cible) => {
        if (!etat.actif) return false;
        const nom = cible.closest(".nom-livre");
        if (nom) { montrerPortrait(nom.dataset.nom); return true; }
        // (v457) le sceau « Quête accomplie » : la page de la mission, en lecture
        if (cible.closest(".sceau-quete-recit")) { son("page-prise", 0.4); if (window.GRIMOIRE_MISSION) window.GRIMOIRE_MISSION.ouvrir(); return true; }
        const cerveau = cible.closest(".cerveau-marge");
        if (cerveau) { montrerSocial(cerveau); return true; }
        // (v428) le mode DEV du sommaire : la roue, puis les « − » d'un chapitre
        if (cible.closest(".roue-sommaire")) { if (modeDevRecit()) { etat.suppression = !etat.suppression; son("page-prise", 0.4); rendre(); } return true; }
        const copie = cible.closest("[data-copier]");
        if (copie) { copierLeChapitre(copie.dataset.copier, copie); return true; }
        const moins = cible.closest("[data-supprimer]");
        if (moins) { supprimerChapitre(moins.dataset.supprimer); return true; }
        if (cible.closest("[data-reset-chapitre]")) { reinitialiserChapitre(); return true; }
        const r = cible.closest("[data-recit]");
        if (r) { choisirDansLeSommaire(r.dataset.recit); return true; }
        // (v428) les papiers des avatars portent aussi data-heros : ce n'est pas le choix du héros
        const h = cible.closest("[data-heros]:not(.papier-avatar)");
        if (h) { etat.heros = h.dataset.heros; majInterface(); return true; }
        return false;
    }, true);
}
// LA DICTÉE (v312). L'ancien bouton du chat (app.js, toggleMicro) récrivait, à
// chaque phrase, seulement celle en cours : après une pause, ce qu'on venait de
// dire s'effaçait (Nico : « si je faisais une pause, il effaçait tout ce que je
// venais de dire au lieu d'ajouter à la suite »). Ici, on garde tout : le texte
// d'avant, chaque phrase finie, et celle qu'on dit encore. Si le navigateur coupe
// l'écoute sur un silence, elle reprend toute seule, à la suite, jusqu'au
// prochain toucher.
const dictee = { reco: null, voulue: false, base: "", finies: "", annoncee: false };
// (v396) Le chat vocal (vocal.js) ferme son micro pendant la dictée : les autres
// n'entendent pas ce qu'on écrit (un point violet), et la dictée a le micro.
function annoncerDictee(active) {
    if (dictee.annoncee === active) return;
    dictee.annoncee = active;
    try { window.dispatchEvent(new CustomEvent("ivalis-dictee", { detail: { active } })); } catch (e) {}
}
const joindre = (a, b) => { a = a || ""; b = (b || "").trim(); if (!b) return a; return a + (a && !/\s$/.test(a) ? " " : "") + b; };
function basculerDictee() {
    if (!elts) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { elts.saisie.placeholder = "La dictée à voix haute demande Safari, Chrome ou Edge."; return; }
    if (dictee.voulue) { arreterDictee(); return; }
    dictee.voulue = true;
    dictee.base = elts.saisie.value;
    dictee.finies = "";
    annoncerDictee(true);
    demarrerDictee(SR);
    elts.micro.classList.add("ecoute");
    son("page-prise", 0.4);
}
function demarrerDictee(SR) {
    const reco = new SR();
    reco.lang = "fr-FR"; reco.interimResults = true; reco.continuous = true;
    reco.onresult = (ev) => {
        // (v506) Nico : « plusieurs fois j'ai envoyé le RP dans le récit, mais il ne s'est pas effacé du post-it ». Le
        // navigateur livre encore la dernière phrase APRÈS l'arrêt de la dictée (l'envoi l'arrête) : elle réécrivait le
        // texte envoyé dans le papier qu'on venait de vider. Une dictée arrêtée n'écrit plus rien.
        if (!dictee.voulue || dictee.reco !== reco) return;
        // TOUS les résultats de la séance (pas seulement depuis resultIndex) : les phrases finies restent.
        let finies = "", enCours = "";
        for (let i = 0; i < ev.results.length; i++) {
            const t = ev.results[i][0].transcript;
            if (ev.results[i].isFinal) finies = joindre(finies, t); else enCours = joindre(enCours, t);
        }
        dictee.finies = finies;
        elts.saisie.value = joindre(joindre(dictee.base, finies), enCours);
        surSaisie();
    };
    reco.onend = () => {
        if (dictee.reco !== reco) return;   // (v506) une ancienne séance, déjà arrêtée
        // Une pause a coupé l'écoute : on garde ce qui est dit, et on reprend à la suite.
        dictee.base = joindre(dictee.base, dictee.finies);
        dictee.finies = "";
        if (dictee.voulue && elts) { try { demarrerDictee(SR); return; } catch (e) {} }
        finirDictee();
    };
    reco.onerror = (ev) => { if (ev && (ev.error === "not-allowed" || ev.error === "service-not-allowed")) { dictee.voulue = false; finirDictee(); } };
    dictee.reco = reco;
    try { reco.start(); } catch (e) { dictee.voulue = false; finirDictee(); }
}
function arreterDictee() {
    dictee.voulue = false;
    const reco = dictee.reco;
    dictee.reco = null;                  // (v506) ses derniers résultats, s'ils arrivent, n'écrivent plus rien
    dictee.finies = "";
    if (reco) { try { reco.stop(); } catch (e) { try { reco.abort(); } catch (e2) {} } }
    finirDictee();
}
function finirDictee() {
    if (elts && elts.micro) elts.micro.classList.remove("ecoute");
    if (!dictee.voulue) { dictee.reco = null; annoncerDictee(false); }
    // (comme l'ancien bouton) l'iPad rend le volume du jeu une fois le micro fermé
    setTimeout(() => { if (typeof window.appliquerVolumesAudio === "function") window.appliquerVolumesAudio(); }, 500);
}

// Un toucher ailleurs : le papier du nom touché rentre dans le livre (le sien reste).
document.addEventListener("pointerdown", (ev) => {
    if (!elts || !elts.portrait.classList.contains("sortie")) return;
    if (ev.target.closest && (ev.target.closest(".nom-livre") || ev.target.closest("#recit-portrait"))) return;
    rentrerPortrait();
}, true);
// (v428) Nico : « on clique sur sa fiche (le papier du PNJ) mais les pages tournent déjà sur
// la fiche du personnage ; c'est dû à la superposition des deux images à gauche : quand une
// feuille est sortie, désactive temporairement l'accès à la fiche perso ». Le papier du PNJ
// rentre sous le doigt et Safari envoie son « click » après coup, sur ce qui est dessous : le
// papier du héros. Tant que le papier d'un nom est sorti, et un instant après qu'il est
// rentré, celui du héros n'ouvre rien.
const ATTENTE_APRES_PORTRAIT = 1200;
function rentrerPortrait() {
    if (!elts || !elts.portrait.classList.contains("sortie")) return;
    elts.portrait.classList.remove("sortie");
    elts.avatars.classList.remove("autre");   // (v555) le sien revient en fondu
    elts.portrait.__rentreLe = Date.now();
}
function avatarBloque() {
    if (!elts) return false;
    return elts.portrait.classList.contains("sortie") || Date.now() - (elts.portrait.__rentreLe || 0) < ATTENTE_APRES_PORTRAIT;
}
// (v556) Les deux flèches du bas : la page d'avant, la page d'après (le livre posé).
function tournerLaPageDuRecit(enAvant) {
    const pf = G() && G().pageFlip();
    if (!pf || pf.getState() !== "read") return;
    try { enAvant ? pf.flipNext("bottom") : pf.flipPrev("bottom"); } catch (e) {}
}
// Agir dès que le doigt se lève (Safari retarde le « click », v298) ; le
// « click » qui suit est ignoré. `deleguer` : la cible est cherchée dedans.
function toucherVite(el, faire, deleguer) {
    let appui = null, dernier = 0;
    const lancer = (cible) => (deleguer ? faire(cible) : (faire(cible), true));
    el.addEventListener("pointerdown", (ev) => { appui = { x: ev.clientX, y: ev.clientY, t: Date.now(), cible: ev.target }; });
    el.addEventListener("pointerup", (ev) => {
        const a = appui; appui = null;
        if (!a || Date.now() - a.t > 900 || Math.hypot(ev.clientX - a.x, ev.clientY - a.y) > 14) return;
        if (lancer(a.cible)) dernier = Date.now();
    });
    el.addEventListener("click", (ev) => {
        if (Date.now() - dernier < 1000) return;
        lancer(ev.target);
    });
}

// LE PAPIER D'UN NOM TOUCHÉ : il sort par-dessus le sien, un peu décalé.
function remplirPapier(idImage, idNom, nom, h) {
    const url = h ? (h.urlCloudinary || h.urlPortraitReference || "") : (etat.pnjImages[nom] || etat.pnjImages[Object.keys(etat.pnjImages).find(n => sansAccent(n) === sansAccent(nom))] || "");
    const cadre = document.getElementById(idImage);
    chargerMedaillon(cadre, url, nom, SILHOUETTE);
    // (v555) le prénom seul : il s'écrit à la verticale, une lettre sous l'autre
    const el = document.getElementById(idNom), texte = h ? (h.prenom || `${h.prenom} ${h.nom || ""}`).trim() : nom;
    if (el.textContent !== texte) { el.textContent = texte; ajusterNom(el); }
    else if (!el.__ajuste) ajusterNom(el);
    // (v312) un héros : un toucher sur son papier ouvre sa fiche
    const papier = cadre.closest(".papier-avatar");
    if (papier) papier.dataset.heros = h ? h.idPersonnage : "";
    // (v414) un PNJ : un toucher sur son papier ouvre sa fiche (les fils invisibles)
    if (papier) papier.dataset.pnj = h ? "" : nom;
}
// LE NOM (v312 : sur une ligne ; v555 : à la verticale, lettres empilées). Nico : « que les lettres ajustent leur
// taille en fonction de la place qu'elles ont (selon la grandeur du nom) » : la taille se règle sur la hauteur libre
// sous l'avatar (et la largeur du ruban, pour un nom très court).
function ajusterNom(el) {
    if (!el) return;
    el.style.fontSize = "";
    const hauteur = el.clientHeight, voulue = el.scrollHeight;
    if (!hauteur) { el.__ajuste = false; return; }
    el.__ajuste = true;
    if (voulue > hauteur) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * hauteur / voulue * 0.97).toFixed(2) + "px";
}
const ajusterLesNoms = () => document.querySelectorAll(".papier-avatar .nom-portrait").forEach(ajusterNom);
window.addEventListener("resize", () => setTimeout(ajusterLesNoms, 300));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajusterLesNoms).catch(() => {});
function ouvrirFicheDuPapier(papier) {
    // (v428) le papier du héros, sous celui d'un nom sorti (ou qui vient de rentrer) : rien
    if (elts && papier === elts.avatar && avatarBloque()) { rentrerPortrait(); return; }
    // (v414) Nico : « un clic sur cette image fait apparaître sa fiche » — celle d'un PNJ aussi.
    if (papier && !papier.dataset.heros && papier.dataset.pnj && window.GRIMOIRE_LIENS) {
        son("page-prise", 0.5);
        if (papier === elts.portrait) rentrerPortrait(); else papier.classList.remove("sortie");
        window.GRIMOIRE_LIENS.ouvrir({ nom: papier.dataset.pnj, depuisRecit: true });
        return;
    }
    const id = papier && papier.dataset.heros;
    const h = id && herosDeLaPartie().find(p => p.idPersonnage === id);
    if (!h || typeof window.ouvrirFichePerso !== "function") return;
    son("page-prise", 0.5);
    try { window.ouvrirFichePerso(h.idPersonnage, h.prenom, h.nom, h.couleur); } catch (e) { console.error("Le livre : la fiche", e); }
}
function montrerPortrait(nom) {
    if (!elts || !nom) return;
    const h = herosDeLaPartie().find(p => sansAccent(p.prenom) === sansAccent(nom) || sansAccent(`${p.prenom} ${p.nom}`) === sansAccent(nom));
    remplirPapier("recit-portrait-image", "recit-portrait-nom", nom, h);
    elts.portrait.classList.remove("sortie");
    void elts.portrait.offsetWidth;
    elts.portrait.classList.add("sortie");
    elts.avatars.classList.add("autre");   // (v555) le sien s'efface sous celui du nom touché
    son("page-prise", 0.6);
}

// LE SOMMAIRE : un chapitre fini se charge (et seulement lui) ; « en cours »
// revient au chapitre vivant.
async function choisirDansLeSommaire(cle) {
    if (cle === "courant") { allerAuRecit(); return; }
    if (!cle.startsWith("chap:")) return;
    const id = cle.slice(5);
    const fiche = etat.chapitres.find(c => c.id === id);
    if (!fiche) return;
    try {
        const snap = await getDoc(doc(db, "Recits_Textes", id));
        const data = snap.exists() ? snap.data() : {};
        const entrees = (data.Entrees || []).map(e => ({ id: e.id, type: e.type || "narration", auteurId: e.auteurId || "",
            textes: (e.textes || []).slice(), jets: (e.jets || []).slice(), cerveaux: (e.cerveaux || []).slice(), ...(e.image ? { image: e.image } : {}) }));
        etat.lecture = { id, numero: fiche.Numero, titre: fiche.Titre, entrees };
        rendre();
        G().allerALaPage(premiereRecit());
    } catch (e) { console.error("Le livre : chapitre", e); }
}
// (v463) LE TEXTE D'UN CHAPITRE, À COPIER (mode DEV) : ses paragraphes dans l'ordre du livre ; les jets de dés là où
// la marge les pose (au début de l'action du joueur), les fils invisibles après le paragraphe qu'ils ont fait bouger.
function texteDuChapitre(entrees, titre) {
    const blocs = titre ? [titre] : [];
    for (const e of entrees || []) {
        if (e.image) { if (e.type === "quete") blocs.push("[Sceau : Quête accomplie]"); continue; }
        (e.textes || []).forEach((t, k) => {
            let p = sansBalises(t);
            if (!p) return;
            if (k === 0 && (e.jets || []).length)
                p = e.jets.map(j => `[🎲 Jet de ${nomCaracJoli(j.carac) || "dé"} : ${j.de}${j.mod ? " " + j.mod : ""} = ${j.total}${j.de === 20 ? ", réussite critique" : j.de === 1 ? ", échec critique" : ""}]`).join(" ") + " " + p;
            blocs.push(p);
            (e.cerveaux || []).filter(c => c && Number(c.para) === k).forEach(c => (c.lignes || []).forEach(l => blocs.push(`[🧠 Fils invisibles : ${l}]`)));
        });
    }
    return blocs.join("\n\n");
}
window.texteDuChapitreRecit = texteDuChapitre;
async function copierLeChapitre(cle, bouton) {
    if (!modeDevRecit()) return false;
    let texte = "";
    try {
        if (cle === "courant") texte = texteDuChapitre(construireEntrees(etat.messages), `Chapitre ${romain(etat.chapitres.length + 1)} — Le chapitre en cours`);
        else if (cle.startsWith("chap:")) {
            const id = cle.slice(5), fiche = etat.chapitres.find(c => c.id === id) || {};
            const snap = await getDoc(doc(db, "Recits_Textes", id));
            texte = texteDuChapitre((snap.exists() && snap.data().Entrees) || [], `Chapitre ${romain(fiche.Numero || 0)} — ${fiche.Titre || "Sans titre"}`);
        }
    } catch (e) { console.error("Le livre : copier le chapitre", e); }
    if (!texte) return false;
    let ok = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(texte); ok = true; } } catch (e) {}
    if (!ok) {
        const zone = document.createElement("textarea");
        zone.value = texte; zone.setAttribute("readonly", ""); zone.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
        document.body.appendChild(zone); zone.select();
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        zone.remove();
    }
    etat.dernierTexteCopie = texte;
    son("page-prise", 0.4);
    if (bouton) { bouton.classList.add(ok ? "copie-ok" : "copie-ratee"); setTimeout(() => bouton.classList.remove("copie-ok", "copie-ratee"), 1600); }
    console.log(`📋 [Le livre] Chapitre copié (${texte.length} caractères)${ok ? "" : " — le presse-papier a refusé"}.`);
    return ok;
}
// (v428) SUPPRIMER UN CHAPITRE FINI (mode DEV) : sa fiche, ses pages, ses croquis (les
// portraits des PNJ restent : ce sont les leurs) ; les chapitres suivants reprennent les numéros.
async function supprimerChapitre(id) {
    if (!modeDevRecit() || !etat.suppression) return false;
    const fiche = etat.chapitres.find(c => c.id === id);
    if (!fiche) return false;
    if (!confirm(`Supprimer le chapitre ${romain(fiche.Numero)} « ${fiche.Titre || "Sans titre"} » du livre et de la base, avec ses images (sauf les PNJ) ?`)) return false;
    son("page-prise", 0.5);
    try {
        const snap = await getDoc(doc(db, "Recits_Textes", id));
        const entrees = (snap.exists() && snap.data().Entrees) || [];
        // (l'image d'un lieu, posée à l'arrivée, reste au lieu)
        const images = [...new Set(entrees.filter(e => e && e.type === "illustration" && e.image && e.image.Url && !e.image.Lieu).map(e => e.image.Url))];
        await deleteDoc(doc(db, "Recits_Textes", id));
        await deleteDoc(doc(db, "Recits_Chapitres", id));
        const suivants = etat.chapitres.filter(c => c.id !== id && (c.Numero || 0) > (fiche.Numero || 0));
        for (const c of suivants) { c.Numero = (c.Numero || 0) - 1; await updateDoc(doc(db, "Recits_Chapitres", c.id), { Numero: c.Numero }); }
        etat.chapitres = etat.chapitres.filter(c => c.id !== id);
        if (etat.lecture && etat.lecture.id === id) etat.lecture = null;
        // (v566) Le service des images (images_service.js).
        if (globalThis.IMAGES) for (const url of images) await globalThis.IMAGES.supprimer(url);
        console.log(`🗑️ [Le livre] Chapitre ${fiche.Numero} supprimé (DEV), ${images.length} image(s).`);
        rendre();
        return true;
    } catch (e) { console.error("Le livre : supprimer le chapitre", e); alert("Le chapitre n'a pas pu être supprimé : " + (e.message || e)); return false; }
}
// (v529) REMETTRE LE CHAPITRE EN COURS À ZÉRO (mode DEV) : tous les messages du chat de la partie s'effacent (sans être
// rangés en chapitre), et le livre repart d'une seule ligne du Narrateur : « Vous êtes au camp. »
const TEXTE_CHAPITRE_REMIS = "Vous êtes au camp.";
async function reinitialiserChapitre() {
    const idPartie = window.ID_PARTIE_COURANTE;
    if (!modeDevRecit() || !etat.suppression || !idPartie) return false;
    if (!confirm("Remettre le chapitre en cours à zéro ? Le chat et les pages du chapitre s'effacent ; il ne reste que « " + TEXTE_CHAPITRE_REMIS + " »")) return false;
    son("page-prise", 0.5);
    try {
        const snap = await getDocs(query(collection(db, "Messages_Chat"), where("ID_Partie", "==", idPartie)));
        const ids = []; snap.forEach(d => ids.push(d.id));
        for (const id of ids) await deleteDoc(doc(db, "Messages_Chat", id));
        const date = window.DATE_EN_JEU_ACTUELLE || {};
        await addDoc(collection(db, "Messages_Chat"), {
            ID_Partie: idPartie, Auteur_ID: "MJ", Auteur_Nom: "MJ", Auteur_Couleur: "#ffffff",
            Texte: TEXTE_CHAPITRE_REMIS, Est_Narration_IA: true, Chapitre_Remis: true,
            Date_Jour: date.jour || "", Date_An: date.annee || "", Timestamp: Date.now()
        });
        console.log(`↺ [Le livre] Chapitre en cours remis à zéro (DEV) : ${ids.length} message(s) effacé(s).`);
        etat.suppression = false;
        rendre();
        return true;
    } catch (e) { console.error("Le livre : remettre le chapitre à zéro", e); alert("Le chapitre n'a pas pu être remis à zéro : " + (e.message || e)); return false; }
}
function allerAuDepart() {
    if (!etat.actif) return;
    if (etat.lecture) { etat.lecture = null; rendre(); }
    G().allerALaPage(() => finDuRecit() - 2);
}
function titreDepart(v) {
    if (v?.Analyse) return "Préparation du trajet…";
    if (!v?.Destination) return "Partir";
    return (v.Destination.mode === "chercher" ? "Chercher " : "Partir vers ") + v.Destination.nom;
}
async function demanderDepart() {
    if (!elts || etat.departEnCours || !window.VOYAGE_RP) return;
    const vote = window.VOYAGE_RP.voteDepart();
    if (!vote && elts.partir.disabled) return;
    etat.departEnCours = true;
    son("page-prise", .6);
    majInterface();
    try {
        const r = await window.VOYAGE_RP.voterDepart(etat.messages, null, vote?.Id);
        if (r?.refus) window.annoncerVoyage?.(r.refus);
    } catch (e) { window.annoncerVoyage?.("Impossible d’enregistrer le départ. Réessaie."); }
    finally { etat.departEnCours = false; majInterface(); }
}
function allerAuRecit() {
    if (!etat.actif) return;
    if (etat.lecture) { etat.lecture = null; rendre(); }
    allerALaDernierePage();
}
// v313 : Nico, « quand on clique sur Le récit dans le sommaire, ça envoie à la
// page du sommaire des chapitres du récit ».
function allerAuSommaireDuRecit() {
    if (!etat.actif) return;
    if (etat.lecture) { etat.lecture = null; rendre(); }
    G().allerALaPage(premiereSuite);   // (v548) calculée à l'arrivée
}
// LE MARQUE-PAGE DU RÉCIT (v307). Nico : « ça amène à la dernière page du récit ;
// fais que si on rappuie une deuxième fois, ça amène à l'index des chapitres ».
function marqueDuRecit() {
    if (!etat.actif) return;
    const g = G(), pf = g && g.pageFlip();
    if (pf && !etat.lecture) {
        // (v311) la double page à lire : la première pas encore lue, sinon la dernière.
        const gauche = pageALire();
        const ici = pf.getCurrentPageIndex();
        if (ici === gauche || ici === gauche + 1) { g.allerALaPage(premiereSuite); return; }   // (v548) calculée à l'arrivée
    }
    allerAuRecit();
}

// ---------------------------------------------------------------------
//  LE PARCHEMIN D'ÉCRITURE, LE POST-IT, LES NOTES DES DÉS
// ---------------------------------------------------------------------
function surLeRecit() {
    const g = G(), pf = g && g.pageFlip();
    const ici = pf ? pf.getCurrentPageIndex() : -1;
    return !!(etat.actif && pf && g.ouvert() && ici >= premiereRecit() && ici < finDuRecit() && !etat.lecture);
}
function majInterface() {
    if (!elts) return;
    prechargerImagesRecit();
    noterLecture();
    const g = G(), pf = g && g.pageFlip();
    const attente = jetsEnAttente(etat.messages);
    const ecrit = Object.keys(etat.ecrits).some(id => etat.ecrits[id] < (etat.totaux[id] || 0) && etat.messages.some(m => idDe(m) === id && m.Est_Narration_IA));
    // (v304 : la détection d'un combat — « le destin hésite » — ne se voit plus et ne bloque rien.)
    const combat = etat.combat && ["preparation", "en_cours", "narration"].includes(etat.combat.Etat);
    const bloque = etat.verrou || attente.manquants.length > 0 || attente.paiements.length > 0 || combat;
    const posee = pf && pf.getState() === "read";
    // v312 — Nico : « quand on tourne la page du RP, l'encart de l'avatar, les
    // post-its et l'encart pour écrire sursautent, comme s'ils s'enlevaient
    // brièvement avant de reprendre leur place ; laisse-les juste en place ».
    // Tant qu'une page tourne (ou que les pages défilent), ils ne bougent pas :
    // on regarde de nouveau quand le livre s'est posé.
    const fige = !posee || !!(g && g.defileEnCours && g.defileEnCours());
    const heros = monHeros();
    const recit = surLeRecit();
    // v307 : Nico, « quand un joueur écrit et que l'animation se joue, ne replie pas
    // de suite le morceau de papier dans le livre ; on le replie quand le narrateur
    // écrit ». Pendant l'envoi il reste là (sans rien prendre de plus) ; il rentre
    // quand le Narrateur prend la plume (son tour, ou sa page qui s'écrit).
    // (v369) Après chaque réponse du Narrateur : « Lecture terminée », puis le
    // papier d'écriture s'ouvre pour tout le monde en même temps.
    const lecture = etatLecture();
    // (v548) La zone d'écriture est dans la page, au bout du récit : elle ne dépend plus de la page ouverte.
    const ouvrir = !bloque && !ecrit && !!heros && !lecture.enAttente;
    etat.lectureDisponible = !ecrit && !combat && lecture.enAttente;
    // (v396) Le Narrateur écrit, ou sa page attend encore ma « Lecture terminée » :
    // le chat vocal (vocal.js) baisse la voix des autres.
    annoncerLecture(!!ecrit || (lecture.enAttente && lecture.attenduMoi && !lecture.luMoi));
    // (v387) Un autre joueur a pris la plume : le papier se grise, le temps qu'il envoie.
    const autre = plumeDUnAutre();
    // (v456) Nico : « l'encart où écrivent les joueurs n'est disponible qu'une fois le texte du joueur
    // précédent totalement écrit sur le livre ». Tant que la plume écrit le texte d'un joueur, le papier
    // reste gris et on n'y écrit pas.
    const texteEnCours = texteDeJoueurEnEcriture();
    elts.ecriture.classList.toggle("grise", !!autre || !!texteEnCours);
    elts.saisie.readOnly = !!etat.envoi || !!autre || !!texteEnCours;
    const occupee = elts.ecriture.querySelector("#recit-plume-occupee");
    if (occupee) occupee.textContent = autre ? `${autre.Nom || "Un autre joueur"} écrit… attends la fin de son message.`
        : texteEnCours ? `La plume écrit le texte de ${texteEnCours.Auteur_Nom || "ton compagnon"}… attends qu'elle ait fini.` : "";
    if (autre && dictee.voulue) arreterDictee();
    clearTimeout(etat.revoirPlume);
    if (autre) etat.revoirPlume = setTimeout(majInterface, Math.max(500, (Number(autre.Depuis) || 0) + DELAI_PLUME_MS - Date.now() + 200));
    if (!fige) elts.ecriture.classList.toggle("sortie", ouvrir);
    // (v548) La page d'écriture reste ouverte tant qu'on y a écrit, ou qu'on tient la plume.
    if (!ouvrir || autre || texteEnCours) { if (!elts.saisie.value.trim() && !etat.envoi) elts.ecriture.classList.remove("ouverte"); }
    else if (elts.saisie.value.trim() || etat.plumeMoi) elts.ecriture.classList.add("ouverte");
    if (heros) {
        elts.saisie.placeholder = `Ce que ${heros.prenom} dit ou fait…`;
        const ecrire = elts.ecriture.querySelector("#recit-ecrire-texte");
        if (ecrire) ecrire.textContent = `Écrire pour ${heros.prenom}`;
        const liste = mesHeros();
        elts.ecriture.querySelector("#recit-choix-heros").innerHTML = liste.map(h =>
            `<a class="heros-choix${h.idPersonnage === heros.idPersonnage ? " choisi" : ""}" data-heros="${echapper(h.idPersonnage)}">${echapper(h.prenom)}</a>`).join("");
    }
    // v307 : Nico, « quand on clique sur le marque-page du narrateur, fais-le rentrer
    // complètement dans le livre, et qu'il ressorte quand le narrateur a fini de
    // parler ». Touché, il rentre ; il reste rentré tant que le Narrateur a la main
    // (son tour, les dés qu'il attend, sa page qui s'écrit).
    if (etat.narrateurDemande && (etat.verrou || attente.manquants.length || Date.now() - etat.narrateurDemande > 15000)) etat.narrateurDemande = 0;
    // (v370) Tant que tout le monde n'a pas fini de lire, on ne relance pas le Narrateur.
    const vote = window.VOYAGE_RP?.voteDepart?.();
    const enRoute = !!window.PARTIE_DATA?.Voyage_Groupe?.Etat;
    const narrateurOccupe = !!etat.narrateurDemande || bloque || ecrit || lecture.enAttente;
    const partir = elts.partir;
    const nb = vote ? Object.keys(vote.Votes).length : 0;
    const appels = appelsNarrateur();
    const total = vote ? vote.Votants.length : appels.attendus.length;
    partir.querySelector(".mot-narrateur").textContent = titreDepart(vote);
    partir.querySelector(".compte-narrateur").textContent = total ? " (" + nb + "/" + total + ")" : "";
    partir.disabled = narrateurOccupe || enRoute || etat.envoi || etat.departEnCours ||
        !!(vote && (vote.Analyse || vote.Votes[moi()] || !vote.Votants.some(j => j.id === moi())));
    partir.classList.toggle("rappel", !!vote && !partir.disabled);
    partir.classList.toggle("eteint", !!partir.disabled);
    if (!fige) partir.classList.toggle("sortie", !narrateurOccupe && !enRoute);
    if (!fige) elts.postit.classList.toggle("sortie", !narrateurOccupe);
    // (v456) Le compte des appels ; le rappel qui tremble chez ceux qui n'ont pas encore appelé ; le mien, éteint.
    const jAppele = appels.qui.includes(moi());
    const compte = elts.postit.querySelector("#recit-compte-narrateur");
    // (v548) Nico : « avec le nombre de votes des joueurs qui demandent à l'envoyer ».
    if (compte) compte.textContent = appels.attendus.length ? ` (${appels.qui.length}/${appels.attendus.length})` : "";
    const motNarrateur = elts.postit.querySelector(".mot-narrateur");
    if (motNarrateur) motNarrateur.textContent = jAppele && appels.manquants.length ? "Narrateur appelé, on attend les autres" : "Appeler le Narrateur";
    elts.postit.classList.toggle("rappel", !narrateurOccupe && appels.qui.length > 0 && !jAppele);
    elts.postit.classList.toggle("appele", !narrateurOccupe && jAppele && appels.manquants.length > 0);
    elts.postit.title = jAppele && appels.manquants.length ? `En attente : ${appels.manquants.map(nomJoueurLecture).join(", ")}` : "";
    if (etat.narrateurDemande) { clearTimeout(etat.revoirNarrateur); etat.revoirNarrateur = setTimeout(majInterface, 15200); }
    // (v306) Son papier : sorti tant qu'on est dans le récit, avec l'avatar de son héros.
    if (heros) remplirPapier("recit-avatar-image", "recit-avatar-nom", heros.prenom, heros);
    if (!fige) elts.avatar.classList.toggle("sortie", !!(recit && posee && heros));
    // Garder le ruban en place pendant le feuilletage du récit.
    if (!fige) elts.avatars.classList.toggle("visible", !!(recit && posee));
    if (!fige) elts.fleches.classList.toggle("visible", !!(recit && posee));   // (v556) les flèches du bas, de même
    elts.postit.classList.toggle("eteint", narrateurOccupe || etat.envoi || !!vote);
    elts.postit.disabled = narrateurOccupe || etat.envoi || !!vote;
    elts.notes.classList.toggle("visible", !!(etat.actif && g && g.ouvert() && pf && pf.getCurrentPageIndex() > 0));
    majNotes(attente);
    if (!fige) majActionsRecit(recit, attente);
    // Une page encore en mouvement : on regarde de nouveau quand elle s'est posée
    // (l'événement de StPageFlip peut arriver avant son état « read »).
    clearTimeout(etat.revoir);
    if (etat.actif && pf && fige) etat.revoir = setTimeout(majInterface, 120);
}
// =====================================================================
//  « LECTURE TERMINÉE » (v369)
// =====================================================================
//  Nico : « après chaque texte que le narrateur envoie, à la toute fin, un petit
//  encart Lecture terminée, avec les noms des joueurs en attente. Une fois que
//  tous les joueurs ont cliqué, l'encart disparaît et le post-it où l'on écrit
//  son RP apparaît : chacun peut écrire en même temps, peu importe sa vitesse
//  de lecture. » Attendus : les joueurs qui ont un héros actif (un clic par
//  joueur). Personne ne reste bloqué par un absent : 3 minutes après la réponse,
//  le papier s'ouvre de lui-même. Les clics vivent sur le message du Narrateur
//  (Lectures.<idJoueur>), que tous les postes écoutent déjà. Seules les réponses
//  marquées « Lecture_Attendue » (ia_master.js) attendent : les anciennes, non.
const DELAI_LECTURE_MS = 3 * 60 * 1000;
const lusIci = {};                       // ce poste a cliqué, avant que la base ne le redise
function derniereNarration() {
    let derniere = null;
    etat.messages.forEach(m => { if (m && m.Est_Narration_IA) derniere = m; });
    return derniere;
}
function joueursAttendusLecture() {
    const ids = [];
    herosDeLaPartie().forEach(h => {
        if (!h.idJoueur || h.actif === false || h.statut === "Mort" || ids.includes(h.idJoueur)) return;
        ids.push(h.idJoueur);
    });
    return ids;
}
function nomJoueurLecture(id) {
    const nom = typeof window.nomDuJoueurLivre === "function" ? window.nomDuJoueurLivre(id) : "";
    if (nom && nom !== id) return nom;
    const siens = herosDeLaPartie().filter(h => h.idJoueur === id && h.actif !== false).map(h => h.prenom).filter(Boolean);
    return siens.join(" / ") || id;
}
function etatLecture() {
    const m = derniereNarration();
    if (!m || m.Lecture_Attendue !== true) return { enAttente: false };
    const id = idDe(m);
    const lus = { ...(m.Lectures || {}), ...(lusIci[id] || {}) };
    const attendus = joueursAttendusLecture();
    const manquants = attendus.filter(j => !lus[j]);
    const echeance = (Number(m.Timestamp) || 0) + DELAI_LECTURE_MS;
    const expire = Date.now() >= echeance;
    // (Un rappel juste après l'échéance : le papier s'ouvre de lui-même.)
    clearTimeout(etat.revoirLecture);
    if (manquants.length && !expire) etat.revoirLecture = setTimeout(() => majInterface(), Math.min(echeance - Date.now() + 200, 60000));
    return { enAttente: manquants.length > 0 && !expire, message: m, id, manquants, attenduMoi: attendus.includes(moi()), luMoi: !!lus[moi()] };
}
let lectureAnnoncee = false;
function annoncerLecture(active) {
    if (lectureAnnoncee === active) return;
    lectureAnnoncee = active;
    try { window.dispatchEvent(new CustomEvent("ivalis-lecture", { detail: { active } })); } catch (e) {}
}
function actionsLecture(actions) {
    const lecture = etatLecture();
    if (!etat.lectureDisponible || !lecture.enAttente) return;
    const fini = !lecture.attenduMoi || lecture.luMoi;
    const noms = lecture.manquants.map(nomJoueurLecture).join(", ");
    actions.push({ id: "lecture", nom: fini ? "Lecture terminée · En attente de " + noms : "Terminer la lecture",
        icone: "lecture", aide: "En attente de " + noms, agir: terminerLecture, inactif: fini });
    if (modeDevRecit()) actions.push({ id: "forcer-lecture", nom: "", icone: "engrenage", aide: "Terminer la lecture pour tous (DEV)", agir: forcerLecturePourTous });
}
function terminerLecture() {
    const lecture = etatLecture();
    if (!lecture.message || lecture.luMoi) return;
    const id = lecture.id, qui = moi();
    if (!qui) return;
    son("page-prise", 0.5);
    lusIci[id] = { ...(lusIci[id] || {}), [qui]: Date.now() };
    majInterface();
    if (lecture.message.idDoc) {
        updateDoc(doc(db, "Messages_Chat", lecture.message.idDoc), { [`Lectures.${qui}`]: Date.now() })
            .catch(e => { delete lusIci[id][qui]; majInterface(); console.error("Le livre : lecture terminée", e); });
    }
}

// (v430) Nico : « en dessous du bouton Lecture terminée, et uniquement en mode Dev, un truc
// pour forcer la lecture finie pour tous, en tout petit et en rouge ». Chaque joueur attendu
// est marqué comme ayant lu : le Narrateur peut reprendre.
function forcerLecturePourTous() {
    if (!modeDevRecit()) return;
    const lecture = etatLecture();
    if (!lecture.message || !(lecture.manquants || []).length) return;
    const id = lecture.id, quand = Date.now();
    son("page-prise", 0.5);
    lusIci[id] = { ...(lusIci[id] || {}), ...Object.fromEntries(lecture.manquants.map(j => [j, quand])) };
    majInterface();
    if (lecture.message.idDoc) {
        updateDoc(doc(db, "Messages_Chat", lecture.message.idDoc), Object.fromEntries(lecture.manquants.map(j => [`Lectures.${j}`, quand])))
            .catch(e => console.error("Le livre : lecture forcée", e));
    }
    console.log(`📖 [DEV] Lecture forcée pour : ${lecture.manquants.join(", ")}`);
}

// Le récit partage le registre des découvertes avec les fiches du livre.
// Lieu_Actuel contient l'identifiant du bâtiment lorsqu'on y entre.
function destinationRecit() {
    if (window.CAMP?.auCamp?.()) {
        return { id: "position", nom: "Camp", icone: "gestion", agir: () => window.CAMP_SCENE.ouvrir() };
    }
    const ici = window.PARTIE_DATA?.Lieu_Actuel;
    const registre = window.DECOUVERTES;
    if (!ici || !registre) return null;
    let lieu = registre.entree(ici), batiment;
    if (!lieu) {
        for (const e of registre.liste()) {
            batiment = e.Batiments_Connus?.find(b => b.Id === ici);
            if (batiment || e.ID_Lieu === ici) { lieu = e; break; }
        }
    }
    if (!lieu) return null;
    const nom = lieu.Nom_Connu || window.VILLAGES_REGIONAUX?.[lieu.ID_Lieu || lieu.id]?.nom;
    if (!nom) return null;
    return { id: "position", nom: batiment?.Nom ? nom + " : " + batiment.Nom : nom, icone: "lieu",
        aide: "Ouvrir la fiche de " + nom, agir: () => window.GRIMOIRE_LIEUX.ouvrir({ fiche: lieu.id }) };
}

// Le sous-bandeau suit la page du récit. Un joueur voit aussi les jets
// attendus de ses compagnons, mais seul le propriétaire peut lancer le dé.
function majActionsRecit(visible, attente) {
    const position = visible && destinationRecit();
    const actions = position ? [position] : [];
    if (visible) {
        actionsLecture(actions);
        const v = window.VOYAGE_RP?.voteDepart?.();
        if (v) {
            const titre = titreDepart(v);
            const participe = v.Votants.some(j => j.id === moi());
            actions.push({ id: "depart", nom: titre + " · " + Object.keys(v.Votes).length + "/" + v.Votants.length,
                icone: "expedition", agir: demanderDepart, inactif: !!v.Votes[moi()] || !participe || v.Analyse });
            if (participe && !v.Analyse) actions.push({ id: "refus-depart", nom: "Rester",
                agir: () => window.VOYAGE_RP.annulerDepart(v.Id).catch(() => window.annoncerVoyage?.("Annulation impossible.")) });
        } else actions.push(...(window.VOYAGE_RP?.actionsRoute?.() || []));
    }
    if (visible && ["preparation", "en_cours"].includes(etat.combat?.Etat)) {
        actions.push({ id: "combat", nom: "Rejoindre le combat", icone: "combat", agir: () => {
            son("gong-blessure", .6);
            window.rejoindreCombatRP?.();
        } });
    }
    if (visible && attente.manquants.length) {
        const equipe = herosDeLaPartie();
        for (const d of attente.manquants) {
            const id = cleDemande(d);
            const perso = equipe.find(p => p.idPersonnage === d.idPerso);
            const aMoi = !!perso && perso.idJoueur === moi();
            const jet = [d.heros || perso?.prenom, nomCaracJoli(d.caracteristique), d.difficulte].filter(Boolean).join(" · ");
            const inactif = !aMoi || etat.lances.has(id);
            actions.push({ id, icone: "de", nom: (inactif ? "En attente" : "Lancer le dé") + " · " + jet,
                aide: d.action, inactif, agir: () => lancerLeDe(d) });
        }
    }
    window.SOUS_MENU.afficher("recit", actions);
}

// Un déplacement et la découverte du bâtiment peuvent arriver séparément.
function actualiserLieuRecit() {
    if (surLeRecit() && G().pageFlip().getState() === "read" && !G().defileEnCours()) {
        majActionsRecit(true, jetsEnAttente(etat.messages));
    }
}
window.addEventListener("decouvertes-maj", actualiserLieuRecit);

function majNotes(attente) {
    const voulues = new Map(attente.paiements.map(p => ["paie-" + p.idMessage, p]));
    Object.keys(etat.notes).forEach(cle => {
        if (voulues.has(cle)) return;
        const el = etat.notes[cle];
        delete etat.notes[cle];
        el.classList.remove("sortie");
        setTimeout(() => el.remove(), 700);
    });
    voulues.forEach((d, cle) => {
        if (etat.notes[cle]) return;
        const perso = herosDeLaPartie().find(p => p.idPersonnage === d.idPerso);
        const aMoi = d.joueur ? d.joueur === moi() : !!perso && perso.idJoueur === moi();
        const el = document.createElement("div");
        notePaiement(el, d, aMoi, hasard(cle));
        etat.notes[cle] = el;
    });
}
// (v561) LE POST-IT DU MERCENAIRE. Nico : « pour payer, faut sortir un post-it du livre comme pour lancer les dés, pour
// que le joueur valide ou non la transaction dans ses fonds propres ». Seul le joueur du héros qui engage peut répondre.
function notePaiement(el, d, aMoi, r) {
    el.className = "note-de note-paiement" + (aMoi ? " a-moi" : "");
    el.dataset.cle = "paie-" + d.idMessage;
    el.style.setProperty("--penche", ((r() * 2 - 1) * 7).toFixed(1) + "deg");
    el.style.setProperty("--decale", ((r() * 2 - 1) * 4).toFixed(1));
    el.innerHTML = `<div class="papier-note">
        <div class="note-heros">${echapper(d.heros || "")}</div>
        <div class="note-jet">engager ${echapper(d.nom || "")}</div>
        <div class="note-prix">${Number(d.prix) || 0} drachmes${aMoi ? " de ta bourse" : ""}</div>
        <div class="note-choix-paiement">
          <button type="button" class="note-payer" ${aMoi ? "" : "disabled"}>Payer</button>
          <button type="button" class="note-refuser" ${aMoi ? "" : "disabled"}>Refuser</button>
        </div>
        <div class="note-refus-paiement" hidden></div>
      </div>`;
    elts.notes.appendChild(el);
    if (aMoi) {
        const repondre = async (payer) => {
            if (el.classList.contains("occupe")) return;
            el.classList.add("occupe");
            let refus = "";
            try { refus = window.RECRUTEMENT && window.RECRUTEMENT.repondreMercenaire ? await window.RECRUTEMENT.repondreMercenaire(d.idMessage, payer) : "Le recrutement n'est pas prêt."; }
            catch (e) { console.error("Le livre : le paiement", e); refus = "La base n'a pas répondu."; }
            el.classList.remove("occupe");
            const msg = el.querySelector(".note-refus-paiement");
            msg.hidden = !refus; msg.textContent = refus || "";
            if (refus) return;
            son("page-prise", 0.5);
            // Comme après le dernier dé : plus rien en attente, le Narrateur repart tout seul.
            const reste = jetsEnAttente(etat.messages);
            if (!reste.manquants.length && !reste.paiements.some(p => p.idMessage !== d.idMessage))
                setTimeout(() => { if (typeof window.declencherTourIA === "function") Promise.resolve(window.declencherTourIA({ auto: true })).catch(e => console.error("Le Narrateur :", e)); }, 900);
        };
        toucherVite(el.querySelector(".note-payer"), () => repondre(true));
        toucherVite(el.querySelector(".note-refuser"), () => repondre(false));
    }
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("sortie")));
    son("page-prise", 0.5);
}
async function lancerLeDe(d) {
    const cle = cleDemande(d);
    if (etat.lances.has(cle)) return;
    etat.lances.add(cle);
    majInterface();
    try {
        if (await window.lancerJetPourHeros?.(d.idPerso, d.caracteristique)) return;
    } catch (e) { console.error("Le livre : le dé", e); }
    etat.lances.delete(cle);
    majInterface();
}

// LE POST-IT : le Narrateur écrit la suite (l'Arbitre des dés d'abord).
// (v456) Nico : « il faut que les joueurs aient tous cliqué sur le Narrateur pour l'envoyer. Dès qu'un
// premier joueur a cliqué dessus, le marque-page du Narrateur tremble un peu de temps en temps pour
// rappeler aux autres de cliquer. » Chaque appel se range sur la partie (Appel_Narrateur : le joueur,
// l'heure) ; seuls comptent ceux d'après la dernière page du Narrateur. Le dernier qui appelle lance.
// En mode DEV, trois touchers de plus (v512 : quatre en tout) l'envoient sans attendre les autres.
// (v505) Nico : « pour envoyer le narrateur, sa demande est que tous les joueurs de cette partie connectés soient d'accord ;
// si je suis tout seul, ça lance le narrateur » : les joueurs absents (sans signe de vie depuis 2 min 30, camp.js,
// joueursConnectes) ne sont plus attendus.
let connectesNarrateur = null, connectesLus = 0;
function rafraichirConnectes(force) {
    if (!window.CAMP || typeof window.CAMP.joueursConnectes !== "function" || (!force && Date.now() - connectesLus < 15000)) return Promise.resolve(connectesNarrateur);
    connectesLus = Date.now();
    return Promise.resolve(window.CAMP.joueursConnectes()).then(s => { connectesNarrateur = s instanceof Set ? s : null; if (elts) majInterface(); return connectesNarrateur; }).catch(() => connectesNarrateur);
}
setInterval(() => { if (!document.hidden && window.ID_PARTIE_COURANTE) rafraichirConnectes(); }, 15000);
export const attendusConnectes = (attendus, connectes, ici) => (connectes ? attendus.filter(j => j === ici || connectes.has(j)) : attendus);
function appelsNarrateur() {
    const depuis = Number((derniereNarration() || {}).Timestamp) || 0;
    rafraichirConnectes();
    const attendus = attendusConnectes(joueursAttendusLecture(), connectesNarrateur, moi());
    const appels = Object.entries(etat.appelsNarrateur || {}).filter(([j, t]) => Number(t) > depuis && attendus.includes(j));
    const qui = appels.map(([j]) => j);
    return { attendus, qui, manquants: attendus.filter(j => !qui.includes(j)), dernier: appels.reduce((a, [j, t]) => (!a || Number(t) > a.t ? { j, t: Number(t) } : a), null) };
}
function envoyerNarrateur() {
    if (!elts || etat.verrou) return;
    etat.narrateurDemande = Date.now();         // (v307) il rentre dans le livre
    majInterface();
    if (typeof window.declencherTourIA === "function") {
        Promise.resolve(window.declencherTourIA()).catch(e => console.error("Le Narrateur :", e))
            .finally(() => { etat.narrateurDemande = 0; majInterface(); });
    }
}
async function lancerNarrateur() {
    if (!elts || elts.postit.disabled || etat.verrou) return;
    await rafraichirConnectes(true);   // (v505) qui est là, au moment de l'appel
    if (!elts || elts.postit.disabled || etat.verrou) return;
    const qui = moi(), avant = appelsNarrateur();
    if (qui && avant.qui.includes(qui) && avant.manquants.length) {
        // (v512) Nico : « le narrateur déclenché en forcé avec quatre clics au lieu de deux, et seulement en mode DEV » :
        // l'appel, puis trois touchers rapprochés (moins de 3 s entre deux).
        if (modeDevRecit()) {
            const t = Date.now();
            etat.forceNarrateur = (etat.forceNarrateur && t - etat.forceNarrateur.le < 3000) ? { n: etat.forceNarrateur.n + 1, le: t } : { n: 1, le: t };
            if (etat.forceNarrateur.n >= 3) { etat.forceNarrateur = null; son("page-prise", 0.6); envoyerNarrateur(); }
        }
        return;
    }
    son("page-prise", 0.6);
    if (!qui || !etat.idPartie || etat.voteEnCours) return;
    const partie = etat.idPartie, ref = doc(db, "Systeme_Parties", partie);
    const depuis = Number(derniereNarration()?.Timestamp) || 0;
    etat.voteEnCours = true;
    try {
        // Firestore relit les voix concurrentes. Seul le dernier votant lance
        // le tour, même quand les deux joueurs cliquent au même instant.
        const lancer = await runTransaction(db, async tx => {
            const d = (await tx.get(ref)).data();
            if (!d || d.IA_En_Cours || d.Depart_Recit?.Expire > Date.now()) return false;
            const votes = { ...d.Appel_Narrateur, [qui]: Math.max(Date.now(), depuis + 1) };
            const complet = avant.attendus.every(j => Number(votes[j]) > depuis);
            tx.update(ref, { Appel_Narrateur: complet ? {} : votes });
            return complet;
        });
        if (lancer && etat.idPartie === partie) envoyerNarrateur();
    } catch (e) { window.annoncerVoyage?.("Le vote du narrateur n’a pas pu être enregistré."); }
    finally { etat.voteEnCours = false; majInterface(); }
}

// (v548) Le bouton noir : la page d'écriture s'ouvre sous le récit, le curseur dedans.
function ouvrirEcriture() {
    if (!elts || !elts.ecriture.classList.contains("sortie") || elts.ecriture.classList.contains("grise")) return;
    son("page-prise", 0.4);
    elts.ecriture.classList.add("ouverte");
    try { elts.saisie.focus({ preventScroll: true }); } catch (e) {}
}

// ---------------------------------------------------------------------
//  ÉCRIRE DANS LE LIVRE : le texte part en poussière, le Narrateur lite le
//  récrit, la ligne s'écrit dans le livre.
// ---------------------------------------------------------------------
async function envoyer() {
    if (!elts || etat.envoi) return;
    if (dictee.voulue) arreterDictee();          // (v312) on écrit : la dictée s'arrête
    const texte = elts.saisie.value.trim();
    const heros = monHeros();
    if (!texte || !heros || !window.ID_PARTIE_COURANTE || plumeDUnAutre() || texteDeJoueurEnEcriture()) return;
    etat.envoi = true;
    const vol = poussiere(elts.saisie, pointDArrivee());
    elts.saisie.value = "";
    majInterface();
    son("poussiere-envol");
    let livre = null;
    try { livre = await Promise.race([reformuler(texte, heros), new Promise(r => setTimeout(() => r(null), DELAI_LITE_MS))]); }
    catch (e) { console.warn("Le Narrateur lite :", e); }
    if (!livre) livre = `${heros.prenom} : « ${texte} »`;
    await vol;
    if (elts && !elts.saisie.value.trim()) elts.ecriture.classList.remove("ouverte");   // (v548)
    const date = window.DATE_EN_JEU_ACTUELLE || {};
    try {
        await addDoc(collection(db, "Messages_Chat"), {
            ID_Partie: window.ID_PARTIE_COURANTE,
            Auteur_ID: heros.idPersonnage, Auteur_Nom: heros.prenom, Auteur_Couleur: heros.couleur || "#4a2e1b",
            Texte: texte, Texte_Livre: livre, Livre: true,
            Date_Jour: date.jour || "", Date_An: date.annee || "", Timestamp: Date.now()
        });
        rendrePlume();                            // (v387) envoyé : la plume est libre pour les autres
    } catch (e) {
        console.error("Le livre : écrire", e);
        elts.saisie.value = texte;
    } finally {
        etat.envoi = false;
        majInterface();
    }
}
// Où va la poussière : là où le récit s'arrête, sur la double page ouverte.
function pointDArrivee() {
    const g = G(), pf = g && g.pageFlip();
    if (pf) {
        const ici = pf.getCurrentPageIndex(), gauche = ici % 2 === 1 ? ici : ici - 1;
        for (const index of [gauche + 1, gauche]) {
            const el = etat.elements[index - premiereSuite()];
            const mots = el ? el.querySelectorAll(".mot") : [];
            if (mots.length) { const r = mots[mots.length - 1].getBoundingClientRect(); if (r.width) return { x: r.right + 6, y: r.top + r.height / 2 }; }
        }
        const el = etat.elements[gauche - premiereSuite()];
        if (el) { const r = el.getBoundingClientRect(); if (r.width) return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.25 }; }
    }
    return { x: innerWidth * 0.45, y: innerHeight * 0.4 };
}
// LA POUSSIÈRE : chaque lettre se détache, se trouble et s'envole vers le
// livre, semant des grains d'encre. Rend une promesse (la fin du vol).
function poussiere(zone, cible) {
    const couche = elts && elts.poussiere;
    const texte = zone.value;
    if (!couche || !texte || typeof Element.prototype.animate !== "function") return new Promise(r => setTimeout(r, 400));
    const r = zone.getBoundingClientRect(), st = getComputedStyle(zone);
    const clone = document.createElement("div");
    clone.className = "poussiere-texte";
    Object.assign(clone.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", font: st.font, lineHeight: st.lineHeight,
                                 padding: st.padding, letterSpacing: st.letterSpacing, color: st.color });
    const lettres = [...texte].slice(0, 320);
    clone.innerHTML = lettres.map(c => c === "\n" ? "<br>" : `<span>${c === " " ? "&nbsp;" : echapper(c)}</span>`).join("");
    couche.appendChild(clone);
    const spans = [...clone.querySelectorAll("span")];
    let fin = 0;
    const anims = [];
    spans.forEach((sp, i) => {
        const b = sp.getBoundingClientRect();
        const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
        const dx = cible.x - cx, dy = cible.y - cy;
        const jx = (Math.random() - 0.5) * 60, jy = -20 - Math.random() * 50;
        // (v303 : plus lent, le temps que la plume du Narrateur récrive la ligne)
        const duree = 1500 + Math.random() * 900, delai = i * 12 + Math.random() * 140;
        fin = Math.max(fin, duree + delai);
        anims.push(sp.animate([
            { transform: "translate(0,0) scale(1)", opacity: 1, filter: "blur(0)" },
            { offset: 0.3, transform: `translate(${jx}px, ${jy}px) scale(0.85) rotate(${(Math.random() - 0.5) * 40}deg)`, opacity: 0.85, filter: "blur(0.6px)" },
            { transform: `translate(${dx}px, ${dy}px) scale(0.15)`, opacity: 0, filter: "blur(2px)" }
        ], { duration: duree, delay: delai, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" }));
        if (i % 2 === 0) {
            for (let k = 0; k < 2; k++) {
                const grain = document.createElement("i");
                grain.className = "grain-poussiere";
                grain.style.left = cx + "px"; grain.style.top = cy + "px";
                couche.appendChild(grain);
                const gx = (Math.random() - 0.5) * 90, gy = (Math.random() - 0.5) * 70;
                const d2 = 1300 + Math.random() * 1200;
                fin = Math.max(fin, d2 + delai);
                anims.push(grain.animate([
                    { transform: "translate(0,0)", opacity: 0.9 },
                    { offset: 0.4, transform: `translate(${gx}px, ${gy}px)`, opacity: 0.7 },
                    { transform: `translate(${dx + gx * 0.2}px, ${dy + gy * 0.2}px) scale(0.3)`, opacity: 0 }
                ], { duration: d2, delay: delai, easing: "ease-in-out", fill: "forwards" }));
            }
        }
    });
    return new Promise(res => setTimeout(() => {
        couche.querySelectorAll(".poussiere-texte, .grain-poussiere").forEach(n => n.remove());
        res();
    }, Math.min(fin, 3800) + 40));
}

// ---------------------------------------------------------------------
//  LE NARRATEUR LITE (Mistral 5 Flash) : la ligne d'un joueur, dans la voix du
//  Narrateur. Il ne reçoit que les 4 dernières lignes du livre.
// ---------------------------------------------------------------------
// LA PLUME DU NARRATEUR (v303). Nico : « l'IA qui retravaille le texte des
// joueurs commence toujours par "Je vois Untel faire…", et tous les
// paragraphes : ça casse le récit, ça ne fait pas la continuité. J'aimerais
// que le récit soit fluide et continu, en intégrant ce que disent ou font les
// joueurs — quitte à mettre la version payante. » Elle écrit maintenant la
// suite de la dernière phrase du livre, dans le même paragraphe (voir
// paragraphesDuChapitre), et c'est le modèle du Narrateur (Mistral 5 Flash,
// réflexion basse) qui tient la plume.
// v304 : la plume écrit comme un compagnon du groupe (« je », « nous », une
// émotion ou la réaction des autres), d'après le guide de style du propriétaire.
const PROMPT_NARRATEUR_LITE = `Tu es la plume du Narrateur d'Ivalis. Le Narrateur est un membre à part entière d'un groupe d'aventuriers, dans un monde d'Antiquité fantastique, et il écrit le livre de leurs aventures de l'intérieur : de la prose, au présent, à la première personne (« je » pour ce qu'il ressent et fait, « nous » pour ce que le groupe vit ensemble). Il vit la scène avec eux, mais il ne décide rien à leur place.
Un joueur vient d'écrire ce que fait ou dit son héros. Écris la ou les phrases qui l'intègrent au livre, comme si le Narrateur poursuivait sa propre page, à côté du héros :
- Tes phrases viennent JUSTE APRÈS la dernière ligne du livre, en ouvrant un nouveau paragraphe (pour aérer le texte) qui en est la suite directe : enchaîne avec elle naturellement (le rythme, le lieu, le moment, une liaison si elle sert), sans répéter ce qu'elle dit et sans recommencer la scène.
- Raconte directement l'action ou la réplique du héros (« Thorin abat son poing sur le comptoir… », « Sans attendre, Lyra… », « C'est le moment que choisit Thorin pour… », ou la réplique d'abord). Ne commence JAMAIS par « Je vois », « Je regarde », « J'observe », « Je remarque » ni aucune formule de ce genre, et varie tes débuts d'une fois sur l'autre.
- Le Narrateur peut ensuite réagir en une demi-phrase, s'il le sent : une émotion, une sensation, la réaction visible des autres, une remarque complice (« À côté de moi, Lyra retient son souffle. », « Je ne peux pas m'empêcher de sourire. »). Son « je » n'est jamais pour dire qu'il voit ou qu'il entend : il ressent, il réagit.
- Garde au mieux l'essence de ce que le joueur a voulu faire ou dire, ni plus ni moins. N'invente ni la suite, ni le résultat (on ne sait pas encore si ça réussit), ni de nouveaux personnages, ni les pensées du héros.
- S'il parle, ses paroles restent entre guillemets « », à peine corrigées, avec le nom de celui qui parle dans la phrase.
- UNE ACTION À L'ISSUE INCERTAINE (frapper, plaquer, désarmer, crocheter, escalader, se cacher, voler, tromper, convaincre par la ruse ou la force…) : raconte la TENTATIVE, jamais le résultat. Pas « Thorin attrape l'homme et le plaque au sol », mais « Thorin se jette sur l'homme pour tenter de le plaquer au sol ». Ni la cible ni personne ne réagit encore au résultat : le Narrateur le dira, après les dés.
- LES PNJ PRÉSENTS PARLENT : si le héros s'adresse à un des PNJ présents (une question, une demande, une remarque, une provocation), fais répondre ce PNJ juste après, du tac au tac, en une ou deux répliques courtes, fidèles à son caractère, à sa façon de parler, à son humeur et à ce qu'il sait. Il garde ses secrets, ne fait aucune révélation majeure et ne prend aucune décision qui engage l'histoire.
- TU NE FAIS PAS AVANCER L'HISTOIRE : pas de nouvel événement, pas d'arrivée, pas de départ, pas de combat, pas de scène qui change. Tu fais vivre le dialogue et les gestes ; c'est le Narrateur, à sa prochaine page, qui fait avancer le fil de l'histoire.
- Une écriture fluide et naturelle, sans poésie forcée ni dramatisation excessive, et pas de roman : une à trois phrases pour le héros, et si un PNJ lui répond, une ou deux répliques de plus (cinq phrases au plus en tout). Sans mise en forme, sans titre, sans guillemets autour de l'ensemble.`;
const PROMPT_ANNONCE_LITE = `Tu es la plume du Narrateur d'Ivalis : membre à part entière d'un groupe d'aventuriers, il écrit le livre de leurs aventures de l'intérieur, en prose, au présent, à la première personne (« je », « nous »).
Une annonce du jeu (le temps qui passe, le destin, la route) doit entrer dans le livre. Écris-la en une ou deux phrases qui enchaînent avec la dernière ligne du livre, comme le groupe la vit (« Nous marchons jusqu'à la nuit… »), sans rien ajouter d'important, sans mise en forme, sans commencer par « Je vois ».`;
function dernieresLignes(n) {
    return construireEntrees(etat.messages).slice(-n).map(e => (e.textes || []).join(" ")).filter(Boolean).join("\n");
}
// La plume dispose de plus de place que les annonces de jeu.
async function appelLite(systeme, texte, plume) {
    const cle = (() => { try { return localStorage.getItem("ivalis_MISTRAL_API_KEY"); } catch (e) { return null; } })();
    if (!cle) return null;
    const generationConfig = { temperature: 0.85, maxOutputTokens: plume ? 1200 : 400 };
    if (plume) generationConfig.thinkingConfig = { thinkingLevel: "low" };
    const rep = await window.fetchMistral("plume", JSON.stringify({
            systemInstruction: { parts: [{ text: systeme }] },
            contents: [{ role: "user", parts: [{ text: texte }] }],
            generationConfig
        }));
    if (!rep.ok) throw new Error("statut " + rep.status);
    const data = await rep.json();
    if (data.usageMetadata && typeof window.ajouterTokens === "function") window.ajouterTokens(data.usageMetadata.totalTokenCount || 0);
    const t = ((data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [])
        .filter(p => typeof p.text === "string" && !p.thought).map(p => p.text).join("").replace(/\*+/g, "").trim();
    return t || null;
}
// (v456) Nico : « envoyer à l'IA qui retravaille le RP d'un joueur les caractères des PNJ : ces joueurs posent
// des questions aux PNJ, il les fait répondre directement, sans faire un roman ». Les PNJ du lieu (ceux que
// le livre ou le joueur vient de nommer d'abord, six au plus), avec leur caractère (leur âme, social.js),
// leur métier et leur façon de parler. Gardés une minute par lieu.
const cachePnjScene = { cle: "", t: 0, pnjs: [] };
async function pnjsDeLaScene() {
    const lieu = (window.PARTIE_DATA && window.PARTIE_DATA.Lieu_Actuel) || "";
    const cle = (window.ID_PARTIE_COURANTE || "") + "|" + lieu;
    if (cachePnjScene.cle === cle && Date.now() - cachePnjScene.t < 60000) return cachePnjScene.pnjs;
    let pnjs = [];
    try {
        if (typeof window.preparerEnvironnementIvalis === "function") {
            const env = await window.preparerEnvironnementIvalis(lieu || null);
            pnjs = Object.values((env && env.pnjsPresents) || {}).filter(f => f && f.Nom_PNJ && f.Statut !== "Mort");
            const ids = pnjs.map(f => f.idDoc).filter(Boolean);
            if (ids.length && window.SOCIAL && typeof window.SOCIAL.lireAmes === "function" && window.ID_PARTIE_COURANTE) {
                const ames = await window.SOCIAL.lireAmes(window.ID_PARTIE_COURANTE, ids).catch(() => ({}));
                pnjs = pnjs.map(f => { const a = (ames || {})[f.idDoc]; return a && a.psyche ? { ...f, __caractere: window.SOCIAL.caractere(a.psyche), __humeur: a.humeur && a.humeur.emotion ? `${a.humeur.emotion}${a.humeur.cause ? ` (${a.humeur.cause})` : ""}` : "" } : f; });
            }
        }
    } catch (e) { console.warn("[La plume du Narrateur] Les PNJ de la scène :", e); }
    cachePnjScene.cle = cle; cachePnjScene.t = Date.now(); cachePnjScene.pnjs = pnjs;
    return pnjs;
}
function textePnjsDeLaScene(pnjs, texte, lignes) {
    const ici = sansAccent(texte + " " + lignes);
    const nomme = (f) => ici.includes(sansAccent(String(f.Nom_PNJ).split(/\s+/)[0]));
    const tries = pnjs.slice().sort((a, b) => Number(nomme(b)) - Number(nomme(a))).slice(0, 6);
    return tries.map(f => `- ${f.Nom_PNJ} (${[f.Race, f.Occupation].filter(Boolean).join(", ") || "?"})`
        + (f.__caractere ? ` — caractère : ${f.__caractere}` : "") + (f.__humeur ? ` — humeur : ${f.__humeur}` : "")
        + (f.Style_De_Parole ? ` — façon de parler : ${f.Style_De_Parole}` : "")).join("\n");
}
async function reformuler(texte, heros) {
    // (v312) son genre aussi : la plume accorde (« elle », « il »).
    const fem = typeof window.estGenreFeminin === "function" ? window.estGenreFeminin(heros.genre) : /^f/i.test(String(heros.genre || ""));
    const genre = heros.genre ? (fem ? "une femme — accorde au féminin" : "un homme") : "";
    const details = [genre, heros.race, heros.classe && (typeof window.nomClasseGenre === "function" ? window.nomClasseGenre(heros.classe, heros.genre) : heros.classe)].filter(Boolean).join(", ");
    const qui = [heros.prenom, heros.nom].filter(Boolean).join(" ") + (details ? ` (${details})` : "");
    const lignes = dernieresLignes(6);
    const pnjs = await Promise.race([pnjsDeLaScene(), new Promise(r => setTimeout(() => r([]), 2500))]).catch(() => []);
    const presents = textePnjsDeLaScene(pnjs || [], texte, lignes);
    // (v505) Nico : « l'IA qui retranscrit les paroles des joueurs n'a pas l'air d'avoir le genre des personnages : il m'a
    // dit il alors que le personnage est une femme ». Le genre de chaque héros du groupe, et la consigne d'accorder.
    const estF = (g) => (typeof window.estGenreFeminin === "function" ? window.estGenreFeminin(g) : /^f/i.test(String(g || "")));
    const groupe = herosDeLaPartie().filter(h => h && h.prenom).map(h => `- ${[h.prenom, h.nom].filter(Boolean).join(" ")} : ${h.genre ? (estF(h.genre) ? "une femme (elle)" : "un homme (il)") : "genre non précisé"}`).join("\n");
    const accord = heros.genre ? `\nACCORDE ${String(heros.prenom || "le héros").toUpperCase()} AU ${fem ? "FÉMININ (elle, une aventurière, prête, assise…)" : "MASCULIN (il)"}.` : "";
    return appelLite(PROMPT_NARRATEUR_LITE + (window.REGLE_MAGIE_IVALIS ? `\n- ${window.REGLE_MAGIE_IVALIS}` : ""), `LES DERNIÈRES LIGNES DU LIVRE (tu continues la dernière) :\n${lignes || "(le livre commence)"}\n\n`
        + (groupe ? `LES HÉROS DU GROUPE (accorde chacun selon son genre) :\n${groupe}\n\n` : "")
        + (presents ? `LES PNJ PRÉSENTS (s'il s'adresse à l'un d'eux, il lui répond) :\n${presents}\n\n` : "")
        + `LE HÉROS : ${qui}${accord}\nCE QU'ÉCRIT SON JOUEUR : ${texte}`, true);
}
// Le Destin et le Maître du Temps : un seul poste récrit chaque annonce
// (il la réserve d'abord), les autres attendent sa ligne.
async function recrireAnnonce(m) {
    const id = idDe(m);
    if (etat.reecritures.has(id) || !m.idDoc) return;
    etat.reecritures.add(id);
    const ref = doc(db, "Messages_Chat", m.idDoc);
    let aMoi = false;
    try {
        await runTransaction(db, async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists()) return;
            const d = snap.data();
            if (d.Texte_Livre || (d.Livre_Plume && Date.now() - (d.Livre_Plume_T || 0) < 30000)) return;
            tx.update(ref, { Livre_Plume: moi() || "?", Livre_Plume_T: Date.now() });
            aMoi = true;
        });
    } catch (e) { console.warn("Le livre : annonce", e); }
    if (!aMoi) return;
    let t = null;
    try { t = await appelLite(PROMPT_ANNONCE_LITE, `LES DERNIÈRES LIGNES DU LIVRE :\n${dernieresLignes(3) || "(le livre commence)"}\n\nL'ANNONCE : ${sansBalises(m.Texte)}`, true); }
    catch (e) { console.warn("Le Narrateur lite (annonce) :", e); }
    try { await updateDoc(ref, { Texte_Livre: t || sansBalises(m.Texte).replace(/^[⏳\s*]+|\*+$/g, "") }); }
    catch (e) { console.error("Le livre : annonce", e); }
}

// ---------------------------------------------------------------------
//  LES CHAPITRES FINIS : rangés dans le livre, chargés à la demande
// ---------------------------------------------------------------------
async function chargerChapitres(idPartie) {
    try {
        const snap = await getDocs(query(collection(db, "Recits_Chapitres"), where("ID_Partie", "==", idPartie)));
        const liste = [];
        snap.forEach(d => liste.push({ id: d.id, ...d.data() }));
        if (etat.idPartie !== idPartie) return;
        etat.chapitres = liste.sort((a, b) => (a.Numero || 0) - (b.Numero || 0));
        rendre();
    } catch (e) { console.error("Le livre : les chapitres", e); }
}
// Appelée par l'archivage du chat (ia_master.js), avant qu'il ne se vide : le
// chapitre, son titre (écrit d'après ce qui y a été vécu) et ses pages.
async function archiverChapitre(messages, options) {
    const o = options || {};
    const idPartie = window.ID_PARTIE_COURANTE;
    if (!idPartie) return null;
    const entrees = construireEntrees((messages || []).map(m => ({ idDoc: m.idDoc || m.id, ...m })));
    if (!entrees.some(e => e.type === "narration" || e.type === "joueur")) return null;
    const texte = entrees.map(e => e.textes.join(" ")).join("\n").slice(-14000);
    // (v421) MIA_RENCONTRES lit le chapitre en même temps que son titre (rencontres_recit.js) :
    // les types de rencontre, rangés en secret pour que le Narrateur varie.
    const promesseRencontres = window.RENCONTRES && typeof window.RENCONTRES.analyserChapitre === "function"
        ? window.RENCONTRES.analyserChapitre(texte).catch(e => { console.warn("[MIA_RENCONTRES] :", e); return []; }) : null;
    let titre = null;
    try {
        titre = await appelLite(`Tu donnes leur titre aux chapitres du livre d'Ivalis (un jeu de rôle d'Antiquité fantastique). Lis ce chapitre et donne-lui un titre de 3 à 8 mots, évocateur, à la manière d'un vieux roman d'aventures, d'après ce qui y a été vécu. Réponds par le titre seul, sans guillemets ni ponctuation finale.`, texte);
    } catch (e) { console.warn("Le titre du chapitre :", e); }
    titre = String(titre || "").split("\n")[0].replace(/^["«\s]+|["»\s.]+$/g, "").slice(0, 90) || "Un chapitre sans titre";
    // (v483) Le clan nomade : « l'expédition remplace le chapitre dans le livre : Expédition 1, Expédition 2… ».
    if (o.expedition) titre = `Expédition ${o.expedition} — ${titre}`;
    let numero = 1;
    try {
        const snap = await getDocs(query(collection(db, "Recits_Chapitres"), where("ID_Partie", "==", idPartie)));
        numero = snap.size + 1;
    } catch (e) {}
    const date = window.DATE_EN_JEU_ACTUELLE || {};
    const fiche = await addDoc(collection(db, "Recits_Chapitres"), {
        ID_Partie: idPartie, Numero: numero, Titre: titre, Nb_Entrees: entrees.length, ...(o.expedition ? { Expedition: Number(o.expedition) } : {}),
        Date_Jour: date.jour || "", Date_An: date.annee || "", Timestamp: Date.now()
    });
    await setDoc(doc(db, "Recits_Textes", fiche.id), {
        ID_Partie: idPartie,
        // (v428) les croquis et les portraits gardent leur image (le sommaire peut l'effacer avec le chapitre)
        Entrees: entrees.map(e => ({ id: e.id, type: e.type, auteurId: e.auteurId || "", textes: e.textes, jets: e.jets, cerveaux: e.cerveaux || [], ...(e.image ? { image: e.image } : {}) }))
    });
    console.log(`📖 [Le livre] Chapitre ${numero} rangé : « ${titre} ».`);
    if (promesseRencontres) window.RENCONTRES.apresChapitre(idPartie, promesseRencontres, numero, titre);
    if (etat.idPartie === idPartie) {
        etat.chapitres.push({ id: fiche.id, ID_Partie: idPartie, Numero: numero, Titre: titre });
        rendre();
    }
    return { id: fiche.id, numero, titre };
}

// ---------------------------------------------------------------------
//  CE QUE LE JEU RELAIE (app.js) : les messages, l'état de la partie
// ---------------------------------------------------------------------
window.livreRecitMessages = function (messages, options) {
    const initial = !!(options && options.initial);
    const avant = new Set(etat.messages.map(idDe));
    etat.messages = (messages || []).slice();
    if (!etat.actif) { if (initial) etat.initialRecu = false; return; }
    if (initial || !etat.initialRecu) {
        // Ce qui était déjà écrit à l'arrivée : posé tel quel, sans plume.
        construireEntrees(etat.messages).forEach(e => etat.affiches.add(e.id));
        etat.initialRecu = true;
    }
    // Les annonces du Destin et du Temps, à récrire dans la voix du Narrateur.
    etat.messages.forEach(m => { if (AUTEURS_RECRITS.includes(m.Auteur_ID) && !m.Texte_Livre) recrireAnnonce(m); });
    rendre();
    // LES DÉS LANCÉS : le dernier jet demandé est tombé (par un de mes héros) :
    // le Narrateur repart tout seul.
    if (initial) return;
    const attente = jetsEnAttente(etat.messages);
    const mesIds = new Set(mesHeros().map(h => h.idPersonnage));
    const nouveauJet = etat.messages.find(m => !avant.has(idDe(m)) && estJet(m) && mesIds.has(m.Auteur_ID));
    if (nouveauJet && attente.demandes.length && !attente.manquants.length && !etat.autoLances.has(idDe(nouveauJet))) {
        etat.autoLances.add(idDe(nouveauJet));
        setTimeout(() => { if (typeof window.declencherTourIA === "function") Promise.resolve(window.declencherTourIA({ auto: true })).catch(e => console.error("Le Narrateur :", e)); }, 700);
    }
};
window.livreRecitPartie = function (data) {
    const v = !!(data && data.IA_En_Cours === true);
    // Fermer aussi un ancien verrou laissé par une déconnexion, uniquement
    // si le tour observé n’a pas changé entre-temps. Les instantanés suivants
    // de la même partie ne doivent pas repousser cette récupération.
    const tour = v ? (data.IA_Tour || "ancien") : null;
    if (etat.tourSurveille !== tour) {
        clearTimeout(etat.surveillanceIA);
        etat.tourSurveille = tour;
        if (v && window.ID_PARTIE_COURANTE) {
            const ref = doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE);
            const delai = data.IA_Depuis ? Math.max(1000, data.IA_Depuis + 12 * 60000 - Date.now()) : 180000;
            etat.surveillanceIA = setTimeout(() => runTransaction(db, async tx => {
                const d = (await tx.get(ref)).data();
                if (d?.IA_En_Cours && (d.IA_Tour || "ancien") === tour)
                    tx.update(ref, { IA_En_Cours: false, Appel_Narrateur: {}, IA_Tour: null, IA_Depuis: null });
            }).catch(e => console.warn("Reprise du récit", e)), delai);
        }
    }
    const c = (data && data.Combat_RP) || null;
    const pl = (data && data.Plume_Recit) || null;
    // (v456) Les appels au Narrateur : tous là, c'est le poste du dernier qui l'a appelé qui l'envoie.
    const appels = (data && data.Appel_Narrateur) || {};
    const appelsChange = JSON.stringify(appels) !== JSON.stringify(etat.appelsNarrateur || {});
    // (v457) La mission accomplie (son sceau dans le récit), jusqu'à la suivante.
    const quete = (data && data.Mission_Accomplie && data.Mission_Accomplie.Id) ? data.Mission_Accomplie : null;
    if (JSON.stringify(quete) !== JSON.stringify(etat.queteAccomplie || null)) { etat.queteAccomplie = quete; if (etat.actif) rendre(); }
    etat.appelsNarrateur = { ...appels };
    const trajet = JSON.stringify([data?.Depart_Recit, data?.Voyage_Groupe?.Etat, data?.Voyage_A_Reprendre]);
    const trajetChange = trajet !== etat.trajet;
    etat.trajet = trajet;
    if (trajetChange) {
        clearTimeout(etat.expirationDepart);
        const reste = data?.Depart_Recit?.Expire - Date.now();
        if (reste > 0) etat.expirationDepart = setTimeout(majInterface, reste + 100);
    }
    const avant = JSON.stringify(etat.combat && [etat.combat.Etat, etat.combat.Adversaires]);
    const combatChange = avant !== JSON.stringify(c && [c.Etat, c.Adversaires]);
    const plumeChange = JSON.stringify(pl) !== JSON.stringify(etat.plume);
    etat.plume = pl;
    // (v387) La plume à mon nom dans la base, mais plus rien d'écrit ici (la page
    // rechargée) : elle est rendue, les autres n'attendent pas l'échéance.
    if (pl && pl.Joueur === moi() && !etat.plumeMoi && elts && !elts.saisie.value.trim()) rendrePlume(true);
    if (v === etat.verrou && !combatChange && !plumeChange && !appelsChange && !trajetChange) {
        actualiserLieuRecit();
        return;
    }
    etat.verrou = v;
    etat.combat = c;
    majInterface();
};

// ---------------------------------------------------------------------
//  LA PLUME DU RÉCIT (v387)
// ---------------------------------------------------------------------
//  Nico : « quand un joueur a écrit la première lettre sur le papier où l'on
//  écrit son RP, ça grise l'encart de tous les autres joueurs de la partie. Une
//  fois que le joueur a envoyé son texte ça redevient disponible : que les
//  joueurs ne parlent pas en même temps et ne créent pas des situations sans
//  queue ni tête. » La plume vit sur la partie (Plume_Recit : le joueur, le nom
//  de son héros, l'heure), que tous les postes écoutent déjà. Prise par une
//  transaction (deux premières lettres en même temps : un seul l'a), rafraîchie
//  pendant qu'on écrit, rendue à l'envoi ou quand on efface tout. Personne ne
//  reste bloqué par un absent : sans une lettre pendant 90 s, elle est libre.
const DELAI_PLUME_MS = 90 * 1000;
const RAFRAICHIR_PLUME_MS = 20 * 1000;
// (v456) Le message d'un joueur que la plume est encore en train d'écrire dans le livre (ou rien).
function texteDeJoueurEnEcriture() {
    const id = Object.keys(etat.ecrits).find(x => etat.ecrits[x] < (etat.totaux[x] || 0)
        && etat.messages.some(m => idDe(m) === x && !m.Est_Narration_IA && (m.Texte_Livre || m.Livre)));
    return id ? etat.messages.find(m => idDe(m) === id) : null;
}
function plumeDUnAutre() {
    const p = etat.plume;
    if (!p || !p.Joueur || p.Joueur === moi()) return null;
    if (Date.now() - (Number(p.Depuis) || 0) >= DELAI_PLUME_MS) return null;
    return p;
}
function surSaisie() {
    if (!elts || plumeDUnAutre()) return;
    if (elts.saisie.value.trim()) prendrePlume(); else rendrePlume();
}
function prendrePlume() {
    const qui = moi(), heros = monHeros();
    if (!qui || typeof window.modifierPartie !== "function" || !window.ID_PARTIE_COURANTE) return;
    if (etat.plumeMoi && Date.now() - (etat.plumeRafraichie || 0) < RAFRAICHIR_PLUME_MS) return;
    etat.plumeMoi = true;
    etat.plumeRafraichie = Date.now();
    const plume = { Joueur: qui, Nom: (heros && heros.prenom) || "", Depuis: Date.now() };
    Promise.resolve(window.modifierPartie((data) => {
        const p = data.Plume_Recit;
        if (p && p.Joueur && p.Joueur !== qui && Date.now() - (Number(p.Depuis) || 0) < DELAI_PLUME_MS) return { resultat: false };
        return { maj: { Plume_Recit: plume }, resultat: true };
    })).then((pris) => {
        // Un autre l'a prise juste avant : mon papier se grise (mon texte reste).
        if (pris === false) { etat.plumeMoi = false; majInterface(); }
    }).catch(e => console.warn("Le livre : la plume", e));
}
function rendrePlume(force) {
    if (!etat.plumeMoi && !force) return;
    etat.plumeMoi = false;
    etat.plumeRafraichie = 0;
    const qui = moi();
    if (!qui || typeof window.modifierPartie !== "function" || !window.ID_PARTIE_COURANTE) return;
    Promise.resolve(window.modifierPartie((data) => {
        const p = data.Plume_Recit;
        if (!p || p.Joueur !== qui) return null;
        return { maj: { Plume_Recit: null } };
    })).catch(e => console.warn("Le livre : la plume", e));
}
window.plumeRecit = () => ({ autre: plumeDUnAutre(), moi: !!etat.plumeMoi });

// ---------------------------------------------------------------------
//  ENTRER, SORTIR
// ---------------------------------------------------------------------
// L'ancien chat parlait par-dessus tout (le parchemin du MJ, l'écran
// d'attente, le bandeau des dés) : dans le livre, il se tait.
function faireTaireLAncienChat() {
    const envelopper = (nom, taire) => {
        const f = window[nom];
        if (typeof f !== "function" || f.__livre) return;
        const g = function (...a) { if (etat.actif && taire(...a)) return undefined; return f.apply(this, a); };
        g.__livre = true;
        window[nom] = g;
    };
    envelopper("annoncerJetsDemandes", () => true);
    envelopper("afficherEcranAttente", (texte) => !texte);
    // (v311) L'arrivée au POI, le feu de camp, le retour d'un combat ouvraient
    // l'ancien chat : depuis la v377, ouvrirChatbox (app.js) va au récit du livre.
}
function entrer(idPartie) {
    const g = G();
    if (!g || !g.scene()) return;
    if (etat.actif && etat.idPartie === idPartie) return;
    if (etat.actif) sortir();
    etat.actif = true;
    etat.idPartie = idPartie || null;
    etat.lecture = null;
    etat.chapitres = [];
    etat.affiches = new Set(); etat.ecrits = {}; etat.totaux = {};
    etat.lances = new Set(); etat.autoLances = new Set(); etat.reecritures = new Set();
    etat.elements = []; etat.htmlPages = []; etat.pagesRecit = 0; etat.notes = {};
    try { etat.lu = JSON.parse(localStorage.getItem(cleLu()) || "null"); } catch (e) { etat.lu = null; }
    etat.initialRecu = etat.messages.length > 0 && etat.messages.every(m => m.ID_Partie === idPartie);
    if (!etat.initialRecu) etat.messages = [];
    else construireEntrees(etat.messages).forEach(e => etat.affiches.add(e.id));
    faireTaireLAncienChat();
    creerElements();
    const ecran = g.ecran();
    ecran.addEventListener("grimoire-page", majInterface);
    const pf = g.pageFlip();
    if (pf && !etat.ecouteFlip) { etat.ecouteFlip = true; pf.on("changeState", () => majInterface()); }
    rendre();
    if (idPartie) chargerChapitres(idPartie);
}
function sortir() {
    if (!etat.actif) return;
    rendrePlume();
    annoncerLecture(false);
    etat.actif = false;
    window.SOUS_MENU.afficher("recit");
    clearInterval(etat.minuteur); etat.minuteur = null;
    clearTimeout(etat.expirationDepart);
    clearTimeout(etat.surveillanceIA); etat.tourSurveille = null;
    const g = G();
    if (g && g.ecran()) g.ecran().removeEventListener("grimoire-page", majInterface);
    if (elts) ["avatars", "notes", "postit", "ecriture", "poussiere"].forEach(k => { if (elts[k]) elts[k].remove(); });
    elts = null;
    if (mesureur) { mesureur.remove(); mesureur = null; }
    etat.elements = []; etat.htmlPages = []; etat.pagesRecit = 0;
    etat.idPartie = null; etat.lecture = null; etat.notes = {};
}

let redim = null;
window.addEventListener("resize", () => { clearTimeout(redim); redim = setTimeout(() => { if (etat.actif) { etat.htmlPages = []; rendre(); } }, 250); });

window.GRIMOIRE_RECIT = { imageRuban: IMAGE_RUBAN, attendusConnectes, rafraichirConnectes,
    entrer, sortir, allerAuDepart, allerAuRecit, allerAuSommaireDuRecit, marqueDuRecit, archiverChapitre, supprimerChapitre, rendre, envoyer,
    construireEntrees, jetsEnAttente, reformuler, mesHeros,
    etat: () => ({ actif: etat.actif, idPartie: etat.idPartie, pagesRecit: etat.pagesRecit, verrou: etat.verrou, envoi: etat.envoi,
                   lecture: etat.lecture ? etat.lecture.id : null, chapitres: etat.chapitres.length,
                   ecrits: { ...etat.ecrits }, totaux: { ...etat.totaux } }),
    get PREMIERE_RECIT() { return premiereRecit(); }, PROMPT_NARRATEUR_LITE
};
