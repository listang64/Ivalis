import { db } from "./firebase-config.js?v=2";
import { doc, updateDoc, setDoc, deleteDoc, deleteField } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

// LA DISTORSION MENTALE (ex-Mots de pouvoir) : les deux noms la désignent
// (app.js, estDistorsionMentale), un grimoire pas encore mis à jour comme une
// carte forgée avant le renommage.
const estDistorsionNom = (nom) => typeof window.estDistorsionMentale === "function"
    ? window.estDistorsionMentale(nom) : /distorsion|pouvoir/i.test(String(nom || ""));

// =========================================================================
//  IVALIS - MOTEUR DE RÉSOLUTION DES COMBATS (CIBLAGE ET DÉGÂTS)
// =========================================================================

// (v673) Nico : « Durée + s'applique sur un seul effet au choix de la compétence », jamais sur l'Étalement des dégâts ;
// « appliquer partout » : une carte d'avant ne garde que l'effet qui en a le plus. Les durées fixes n'en prennent pas.
// La carte est corrigée en mémoire (composants et texte), jamais dans la base.
window.accepteDureePlus = (nom) => !/immobil|poison|persistance|[ée]talement|^\s*dot\s*$/i.test(nom || "");
window.uneSeuleDuree = function(carte) {
    const actions = carte?.Composants?.actions;
    if (!Array.isArray(actions)) return carte;
    const nomDe = (id) => (window.EFFETS_BDD_CACHE || {})[id]?.Nom || String(id || "").replace(/_/g, " ");
    const poses = [];
    actions.forEach((act, rang) => {
        if (!act) return;
        poses.push({ act, rang, nom: nomDe(act.baseEffetId), n: Number(act.baseDuree) || 0 });
        Object.keys(act.modsDuree || {}).forEach(id => poses.push({ act, rang, id, nom: nomDe(id), n: Number(act.modsDuree[id]) || 0 }));
    });
    const prolonges = poses.filter(p => p.n > 0);
    const garde = prolonges.filter(p => window.accepteDureePlus(p.nom)).sort((a, b) => b.n - a.n)[0];
    // Le texte de la carte : un bloc par action, l'effet de base puis ses sous-effets.
    let rangTexte = -1;
    const lignes = (Array.isArray(carte.Effets_Compiles) ? carte.Effets_Compiles : []).map(e => ({ e, rang: e && !e.isMod ? ++rangTexte : rangTexte }));
    for (const p of prolonges) {
        if (p === garde) continue;
        if (p.id) delete p.act.modsDuree[p.id]; else p.act.baseDuree = 0;
        const e = lignes.find(l => l.rang === p.rang && l.e && !!l.e.isMod === !!p.id && l.e.nom === p.nom)?.e;
        if (e) e.desc = String(e.desc || "").replace(/\s*<span[^>]*>\(\+ ⏳[^<]*<\/span>/, "")
            .replace(/(divisés par |pendant )(\d+)/g, (_, mot, tours) => mot + Math.max(2, tours - p.n));
    }
    return carte;
};

// Les cartes résolues par CE poste : c'est ce qui lui permet de se reconnaître
// comme auteur en rejouant l'animation, et à l'IA de savoir quand une carte a
// vraiment fini de s'appliquer.
window.RESOLUTIONS_LOCALES = [];

window.ETAT_CIBLAGE = {
    actif: false,
    idCarte: null,
    attaques: [], 
    alterations: [],
    cibleUnique: null,
    isZone: false,
    zoneHexesBase: [],
    zoneCenterHex: null,
    zoneRotationStep: 0,
    initialTwistAngle: 0,
    initialZoneStep: 0
};

// =========================================================================
//  QUI LANCE LA CARTE EN COURS DE CIBLAGE
// =========================================================================
//  CE N'EST PAS CELUI QU'ON REGARDE. Six endroits de ce fichier lisaient le
//  combattant AFFICHÉ DANS LE PANNEAU LATÉRAL pour savoir d'où part le sort :
//  les anneaux de ciblage, la portée, les cibles, la résolution. Or ce panneau
//  était une visionneuse — un clic sur un portrait y installait ce
//  combattant-là, créature comprise, en remplaçant COMBAT_PERSOS_JOUEUR.
//
//  Consulter la fiche d'un ennemi au milieu de son tour suffisait donc à
//  déplacer l'origine du sort sur lui : les anneaux se redessinaient depuis sa
//  case, les portées se mesuraient depuis lui, et la carte serait partie à son
//  nom. Depuis que la piste d'initiative est permanente et montre un médaillon
//  par créature, ce geste est devenu le plus naturel du monde.
//
//  Le ciblage sait qui l'a ouvert (demarrerCiblage l'inscrit dans l'état) : on
//  le lui demande. Le repli sur le panneau ne sert qu'aux appels d'avant, quand
//  aucun ciblage n'est ouvert.
window.lanceurDuCiblage = function() {
    const state = window.ETAT_CIBLAGE;
    if (state && state.idLanceur) return state.idLanceur;
    const affiche = (window.COMBAT_PERSOS_JOUEUR || [])[window.COMBAT_INDEX_PERSO];
    return (affiche && affiche.idPersonnage) || null;
};

// D'OÙ PART LE SORT. Après un Bond joué en tête de carte, le lanceur n'est
// plus sur sa case — mais son pion, lui, y est encore : le saut est une
// demande au cerveau, et le plateau ne le montre qu'une fois le cerveau revenu
// (sur iPad, bien après). Tout le ciblage se mesurait pourtant depuis ce pion :
// signalé en partie, « compétence avec bond puis une zone, la sélection de
// zone s'est faite sur mon emplacement avant le bond ». Le ciblage retient
// donc la case d'atterrissage (origineLanceur), et c'est elle qu'on lit pour
// le lanceur — portée, ligne de vue, zone collée à lui, soin sur soi.
window.positionCiblage = function(idCombattant) {
    const state = window.ETAT_CIBLAGE;
    if (state && state.origineLanceur && idCombattant && idCombattant === state.idLanceur) {
        return state.origineLanceur;
    }
    // Un mur de terre se vise aussi (10 PV) : sa case.
    return (window.TOKENS_VTT_DATA || {})[idCombattant] || (window.MURS_TERRE || {})[idCombattant];
};

// (v675) LA PROVOCATION VUE DU HÉROS. Nico : « il ne peut viser que celui qui
// l'a provoqué avec ses attaques (sans zone). Fais une cible rouge autour de
// celui qui l'a provoqué. Pour lancer une attaque de zone, l'ennemi qui a
// provoqué le joueur doit se trouver dans la zone. » La même règle que le
// cerveau (cerveau_combat.js, refusDeProvocation). Rend le provocateur, ou null.
window.provocateurDe = function(idLanceur) {
    const moi = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idLanceur);
    const etat = ((moi && moi.Etats_Alteres) || []).find(e => e && e.nom === "Provocation" && e.idProvocateur);
    const lui = etat ? (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === etat.idProvocateur) : null;
    if (!lui || lui.statut === "Mort" || lui.camp === moi.camp) return null;
    return typeof window.estCombattantMort === "function" && window.estCombattantMort(lui.idPersonnage) ? null : lui;
};
// Celui que le ciblage en cours est obligé de viser (null : un soin, une
// protection, un Transfert, ou personne ne l'a provoqué).
window.provocateurDuCiblage = function() {
    const state = window.ETAT_CIBLAGE;
    if (!state || !state.actif) return null;
    const effets = window.effetsDeLaPhase(state);
    const offensif = [...effets.attaques, ...effets.alterations]
        .some(e => e && !e.isHeal && !e.isShield && !surSoiSeulement(e) && !e.toutCamp);
    return offensif ? window.provocateurDe(window.lanceurDuCiblage()) : null;
};
const nomDuCombattant = (p) => (p && (p.prenom || p.nom)) || "l'ennemi";
window.dessinerProvocation = function() {
    // LA CIBLE ROUGE, autour de l'ennemi qui a provoqué un de mes héros.
    const siens = new Set((window.COMBAT_PERSOS_JOUEUR || [])
        .map(p => p && window.provocateurDe(p.idPersonnage)).filter(Boolean).map(p => p.idPersonnage));
    document.querySelectorAll(".cible-provocation").forEach(el => {
        const pion = el.closest(".token-vtt");
        if (!pion || !siens.has(pion.id.replace("token-", ""))) el.remove();
    });
    siens.forEach(id => {
        const pion = document.getElementById("token-" + id);
        if (!pion || pion.querySelector(".cible-provocation")) return;
        const cible = document.createElement("div");
        cible.className = "cible-provocation";
        cible.style.cssText = "position:absolute; top:50%; left:50%; width:150%; height:150%; transform:translate(-50%,-50%); pointer-events:none; z-index:4;";
        cible.innerHTML = `<svg viewBox="0 0 100 100" width="100%" height="100%" fill="none" stroke="#e01b1b" stroke-width="3.4" stroke-linecap="round"
            style="overflow:visible; filter:drop-shadow(0 0 2px #000);"><circle cx="50" cy="50" r="39"/><path d="M50 1V17M50 83V99M1 50H17M83 50H99"/></svg>`;
        pion.appendChild(cible);
    });
    // L'EXPLICATION, en rouge, le temps du ciblage.
    const lui = window.CALCUL_IA_SILENCIEUX ? null : window.provocateurDuCiblage();
    let msg = document.getElementById("msg-provocation");
    if (!lui) { if (msg) msg.remove(); return; }
    const hote = document.getElementById("conteneur-plateau-vtt");
    if (!hote) return;
    if (!msg) {
        msg = document.createElement("div");
        msg.id = "msg-provocation";
        msg.style.cssText = "position:absolute; left:50%; transform:translateX(-50%); z-index:1000; width:max-content; max-width:92%; box-sizing:border-box; text-align:center;"
            + " font-family:'Cinzel', serif; font-size:17px; font-weight:bold; color:#ff4c4c; text-shadow:1px 1px 3px black;"
            + " background:rgba(0,0,0,0.7); border:1px solid #e01b1b; border-radius:8px; padding:7px 16px; pointer-events:none;";
        hote.appendChild(msg);
    }
    // Au-dessus de la consigne de la zone, quand il y en a une.
    const consigne = document.getElementById("msg-zone-ciblage");
    msg.style.bottom = (consigne ? 28 + consigne.offsetHeight : 20) + "px";
    msg.innerText = window.ETAT_CIBLAGE.isZone
        ? `Provoqué par ${nomDuCombattant(lui)} : ta zone doit le toucher.`
        : `Provoqué par ${nomDuCombattant(lui)} : tu ne peux attaquer que lui.`;
};

// UNE CARTE QUI FRAPPE ET SOUTIENT SE VISE EN DEUX TEMPS. Un soin, un bouclier
// ou une absorption posés sur la même technique qu'une attaque prenaient la
// cible de l'attaque — on soignait l'ennemi qu'on venait de frapper. Signalé en
// partie : « ça devrait soigner soi-même ou un allié après avoir attaqué ».
//
// Le ciblage a donc deux phases. La première vise ce qui frappe (attaques,
// états) — et, sur une zone, le soutien posé DANS la zone, qui soigne les
// alliés qu'elle couvre. La seconde vise le soutien restant : soi-même ou un
// allié. Une carte qui ne fait que l'un ou l'autre n'a qu'une phase, comme avant.
const estEffetDeSoutien = (e) => !!(e && e.isHeal);
// LE CONTRE NE SE POSE QUE SUR SOI (Nico, v255) : il ne se vise pas — ni
// seconde phase de soutien, ni cible à choisir ; il part sur le lanceur.
const surSoiSeulement = (e) => !!(e && e.soiSeulement);
// En présence d'une frappe, les soins et protections reviennent au lanceur.
const carteQuiFrappe = state => (state?.attaques || []).some(a => a && !a.isHeal && !a.isShield);
const soinAuLanceur = (state,e) => !!(e?.isHeal || e?.isShield) && carteQuiFrappe(state);
window.soinAuLanceur = soinAuLanceur;
const effetDeLaPhaseSoutien = (state, e) =>
    estEffetDeSoutien(e) && !surSoiSeulement(e) && !soinAuLanceur(state, e) && !(state.isZone && e.enZone);
// La phase ne porte QUE des effets sur soi (une carte de Contre seul) : seul le
// lanceur se vise.
window.phaseSurSoiSeulement = function(phase) {
    const tous = [...((phase && phase.attaques) || []), ...((phase && phase.alterations) || [])];
    return tous.length > 0 && tous.every(surSoiSeulement);
};

window.effetsDeLaPhase = function(state) {
    state = state || window.ETAT_CIBLAGE;
    if (!state) return { attaques: [], alterations: [] };
    const attaques = (state.attaques || []).filter(a => !soinAuLanceur(state, a)), alterations = state.alterations || [];   // (v558)
    if (!state.soutienDiffere) return { attaques, alterations };
    const enSoutien = state.phaseCiblage === "soutien";
    const garder = (e) => effetDeLaPhaseSoutien(state, e) === enSoutien;
    return { attaques: attaques.filter(garder), alterations: alterations.filter(garder) };
};

// L'effet qui dicte les règles de la phase (portée, camp visé, couleur).
window.configCiblage = function(state) {
    state = state || window.ETAT_CIBLAGE;
    const e = window.effetsDeLaPhase(state);
    // En phase d'attaque, c'est l'attaque qui commande — même si un soin posé
    // dans la zone la précède sur la carte.
    if (state && state.soutienDiffere && state.phaseCiblage !== "soutien") {
        return [...e.attaques, ...e.alterations].find(x => !estEffetDeSoutien(x))
            || e.attaques[0] || e.alterations[0];
    }
    return e.attaques[0] || e.alterations[0];
};

// Une carte a-t-elle besoin de la seconde phase ?
window.soutienADiffere = function(state) {
    const tous = [...(state.attaques || []), ...(state.alterations || [])];
    const seconde = tous.filter(e => effetDeLaPhaseSoutien(state, e));
    const offensifs = tous.filter(e => !estEffetDeSoutien(e));
    return offensifs.length > 0 && seconde.length > 0;
};

// --- OUTILS MATHÉMATIQUES ---
function getHexDistance(a, b) {
    return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
}

// ENGAGÉ AU CORPS-À-CORPS : un ennemi ENCORE DEBOUT sur une case voisine.
// La règle ne lisait que le statut « Mort » — or un combattant tombé sous le
// cerveau est « Inconscient », à 0 PV, et son pion reste sur le plateau. Un
// monstre qu'on venait d'abattre au contact « tenait » donc encore le lanceur :
// sa zone à distance 2 ne se posait plus qu'à côté de lui, son tir ne partait
// plus qu'au contact. Même lecture que la case occupée (estCombattantMort) :
// statut Mort OU plus un seul PV.
// LA TRACTION EN TÊTE VISE À SA PORTÉE, MÊME AU CONTACT (v267, Nico : « je
// ne peux pas faire Traction magique sur des ennemis à distance si je suis
// engagé au càc, alors que je devrais pouvoir »). Engagé au contact, une
// technique qui n'est pas un tir ne vise qu'à une case — sauf la cible qu'une
// Traction en tête va ramener : on la vise jusqu'à sa portée (porteeMinTraction).
window.contactInterditLaCible = function(configSort, state, estEngage, dist) {
    if (!configSort || configSort.isHeal || configSort.isRanged || !estEngage || dist <= 1) return false;
    if (Number(state && state.porteeMinTraction) >= dist) return false;
    return true;
};

window.estEngageAuContact = function(idLanceur, tkLanceur, lanceurData) {
    if (!tkLanceur || !lanceurData) return false;
    const tombe = (p) => (typeof window.estCombattantMort === "function")
        ? window.estCombattantMort(p.idPersonnage)
        : p.statut === "Mort";
    for (let idToken in (window.TOKENS_VTT_DATA || {})) {
        if (idToken === idLanceur) continue;
        const d = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idToken);
        if (!d || d.camp === lanceurData.camp || tombe(d)) continue;
        if (getHexDistance(tkLanceur, window.TOKENS_VTT_DATA[idToken]) === 1) return true;
    }
    return false;
};

// Affiche le message flottant de dégâts/soin + le flash coloré + la mini-barre qui se vide (ou se
// remplit) sur le pion, exactement comme pour une attaque classique (voir jouerAnimationMoteur).
// Réutilisée par les attaques d'opportunité et les tics d'Empoisonnement, qui n'avaient jusqu'ici
// que le message flottant générique, sans le retour visuel de la barre.
//
// `options` ({ pion, ecran }) : le Studio d'animation passe son propre pion et la
// place de son texte (voir afficherMessageFlottantHex) — le même chiffre, le
// même éclat, la même barre qu'en combat.
window.afficherFlashDegatToken = function(idCible, ancienneValeur, nouvelleValeur, valeurMax, texte, couleurTexte, couleurBarre, options) {
    // Même règle que pour les messages flottants : pendant qu'une créature
    // calcule son tour, le plateau ne clignote pas. Le coup se verra à son tour.
    if (window.CALCUL_IA_SILENCIEUX) return;
    const ailleurs = options && options.pion;
    const tkCible = !ailleurs && window.TOKENS_VTT_DATA ? window.TOKENS_VTT_DATA[idCible] : null;
    const tokenDiv = ailleurs ? options.pion : document.getElementById("token-" + idCible);
    // Le chiffre (qui s'envole s'il dit des dégâts, afficherMessageFlottantHex)
    // prend la taille du pion touché.
    const taillePion = tokenDiv ? (tokenDiv.getBoundingClientRect().width || undefined) : undefined;
    if (typeof window.afficherMessageFlottantHex === "function") {
        if (ailleurs && options.ecran) window.afficherMessageFlottantHex(null, null, texte, couleurTexte || "#ff4c4c", { ecran: options.ecran, taillePion });
        else if (tkCible) window.afficherMessageFlottantHex(tkCible.q, tkCible.r, texte, couleurTexte || "#ff4c4c", { taillePion });
    }

    if (!tokenDiv || !valeurMax) return;

    const couleur = couleurBarre || "#ff4c4c";
    const bordure = couleur === "#00ffff" ? "#00ffff" : "#c2a878";
    const hueRotate = couleur === "#00ffff" ? "180deg" : (couleur === "#1b6e3a" ? "90deg" : "-50deg");

    // `sansEclat` : le coup a son propre éclat (la Lumière clignote une seule
    // fois, d'un léger jaune) — la barre, sans le flash.
    const eclat = !(options && options.sansEclat);
    if (eclat) {
        tokenDiv.style.transition = "filter 0.1s";
        tokenDiv.style.filter = `sepia(1) hue-rotate(${hueRotate}) saturate(5) brightness(1.2)`;
    }

    const oldPct = Math.max(0, Math.min(100, (ancienneValeur / valeurMax) * 100));
    const newPct = Math.max(0, Math.min(100, (nouvelleValeur / valeurMax) * 100));

    // CHAQUE BARRE A SA LIGNE (Nico, v251 : « j'ai vu la jauge réaugmenter
    // pour appliquer les dégâts »). L'énergie prenait la place de la vie : en
    // fin de manche, le poison vidait d'abord l'énergie (une barre à 90 %),
    // puis la vie repartait d'une barre pleine posée juste par-dessus — la
    // jauge semblait remonter avant de descendre. L'énergie a maintenant sa
    // ligne, sous celle de la vie (comme les jauges du pion sélectionné), et
    // une barre neuve REMPLACE celle de sa ligne au lieu de s'empiler dessus :
    // elle repart de la valeur où l'autre s'arrêtait.
    const voie = (options && options.voie) || (couleur === "#e2c46a" ? "energie" : "vie");
    let relaie = false;
    tokenDiv.querySelectorAll(".jauge-flash-token").forEach(j => { if (j.dataset.voie === voie) { j.remove(); relaie = true; } });

    const jaugeContainer = document.createElement("div");
jaugeContainer.className = "jauge-flash-token";
    jaugeContainer.dataset.voie = voie;
    jaugeContainer.style.position = "absolute";
    jaugeContainer.style.bottom = voie === "energie" ? "-21px" : "-12px";
    jaugeContainer.style.left = "50%";
    jaugeContainer.style.transform = "translateX(-50%)";
    jaugeContainer.style.width = "75%";
    jaugeContainer.style.height = "6px";
    jaugeContainer.style.backgroundColor = "#111";
    jaugeContainer.style.border = `1px solid ${bordure}`;
    jaugeContainer.style.borderRadius = "3px";
    jaugeContainer.style.zIndex = "5";
    // Une barre qui en relaie une autre est déjà là : pas de fondu d'entrée,
    // sinon la ligne clignote entre deux tics.
    jaugeContainer.style.opacity = relaie ? "1" : "0";
    jaugeContainer.style.transition = "opacity 0.3s ease";
    jaugeContainer.style.boxShadow = "0 2px 4px rgba(0,0,0,0.8)";

    const jaugeFill = document.createElement("div");
    jaugeFill.style.height = "100%";
    jaugeFill.style.width = oldPct + "%";
    jaugeFill.style.backgroundColor = couleur;
    jaugeFill.style.borderRadius = "2px";
    jaugeFill.style.transition = "width 0.5s ease-out";

    jaugeContainer.appendChild(jaugeFill);
    tokenDiv.appendChild(jaugeContainer);

    void jaugeContainer.offsetWidth;
    jaugeContainer.style.opacity = "1";

    if (eclat) setTimeout(() => { tokenDiv.style.filter = ""; }, 300);
    setTimeout(() => { jaugeFill.style.width = newPct + "%"; }, 400);
    setTimeout(() => {
        jaugeContainer.style.opacity = "0";
        setTimeout(() => jaugeContainer.remove(), 300);
    }, 1500);
};

// =========================================================================
//  ZONES PERSISTANTES (Persistance de terrain)
//  Une carte portant le mod "Persistance de terrain" laisse, APRÈS s'être résolue
//  normalement sur sa cible, une zone dangereuse sur la case visée (ou sur toute l'emprise
//  de l'AoE si un mod Zone est présent). Elle dure 3 tours (jamais prolongeable), frappe
//  TOUT LE MONDE sans distinction de camp, et se déclenche à CHAQUE case de la zone qu'un
//  personnage franchit (pas une seule fois par déplacement).
//  Les zones vivent dans Combat_VTT.Zones_Persistantes : tous les clients les reçoivent via
//  le listener déjà en place, comme les Tokens.
// =========================================================================
window.ZONES_PERSISTANTES = window.ZONES_PERSISTANTES || {};

// (v427) Nico : « Possibilité d'établir et changer le coût en fatigue de l'effet
// Persistance : une valeur ou un %, fixe ou % au choix, modifiable. Ensuite, pour
// l'effet, possibilité de modifier librement les dégâts lorsque le sort est lancé
// sur la cible, et lorsque la cible se déplace sur une case de la zone du sort ou
// termine son tour sur la zone, en % des dégâts fixés sur le sort. »
// Les réglages vivent sur l'effet du grimoire (Combat_Effets, éditeur des effets,
// app.js). Un effet enregistré avant la v427 n'a aucun de ces champs : coût fixe
// (son Cout_PT, comme avant), 100 % au lancement, 100 % dans la zone.
window.reglagesPersistance = function(effet) {
    const lire = (v) => {
        if (v === undefined || v === null || v === "") return null;
        const n = parseFloat(String(v).replace(",", "."));
        return Number.isFinite(n) ? Math.max(0, n) : null;
    };
    const e = effet || {};
    const pourcent = lire(e.Persistance_Cout_Pourcent);
    const lancement = lire(e.Persistance_Degats_Lancement);
    const zone = lire(e.Persistance_Degats_Zone);
    return {
        coutEnPourcent: e.Persistance_Cout_Mode === "pourcent" && pourcent !== null,
        coutPourcent: pourcent === null ? 0 : pourcent,
        lancement: lancement === null ? 100 : lancement,
        zone: zone === null ? 100 : zone
    };
};

// (v475) Nico : « dans les effets d'état, un multiplicateur pour l'effet
// persistance, qui change la chance d'appliquer l'état. Exemple : 0,8 au
// lancement et 0,4 dans la zone — de 100 % de base, la chance descend à 80 %
// au lancement et 40 % dans la zone ; les bonus de surpuissance et de classe
// ou de talent s'appliquent après ce multiplicateur ». Les deux réglages vivent
// sur l'effet d'état du grimoire (éditeur des effets, app.js) ; absents, 1.
window.multiplicateursPersistanceEtat = function(effet) {
    const lire = (v) => {
        if (v === undefined || v === null || v === "") return 1;
        const n = parseFloat(String(v).replace(",", "."));
        return Number.isFinite(n) ? Math.max(0, n) : 1;
    };
    const e = effet || {};
    return { lancement: lire(e.Persistance_Mult_Lancement), zone: lire(e.Persistance_Mult_Zone) };
};
// L'effet du grimoire d'un état posé en combat (« Brûlé » → l'effet Brûlé).
window.effetGrimoireDeLEtat = function(nomEtat) {
    const net = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    const cible = net(nomEtat);
    if (!cible) return null;
    const effets = Object.values(window.EFFETS_BDD_CACHE || {}).filter(Boolean);
    return effets.find(e => net(e.Nom) === cible) || effets.find(e => net(e.Cible_Etat) === cible)
        || effets.find(e => net(e.Nom).startsWith(cible.slice(0, 5)) && !net(e.Nom).includes("persistance")) || null;
};
// Les deux chances d'un état sur une carte à persistance : `grimoire` est la
// part du grimoire (crans plafonnés au max), `bonus` ce qui s'y ajoute ensuite
// (élément offert, surpuissance, classe, talents). Arrondies à l'entier.
window.chancesEtatAvecPersistance = function(grimoire, bonus, mult) {
    const m = mult || { lancement: 1, zone: 1 };
    const borne = (v) => Math.max(0, Math.min(100, v));
    return { lancement: borne(Math.round(grimoire * m.lancement) + bonus), zone: borne(Math.round(grimoire * m.zone) + bonus) };
};

// Quel visuel pour quel état embarqué par le sort d'origine.
window.TYPES_ZONES_PERSISTANTES = {
    "Brûlé": "feu",
    "Glacé": "glace",
    "Électrifié": "electrique",
    "Empoisonnement": "poison"
};

window.HABILLAGE_ZONES_PERSISTANTES = {
    feu:         { message: "🔥 Brasier !",         couleur: "#ff7a1a" },
    glace:       { message: "❄️ Gel mordant !",     couleur: "#7fd8ff" },
    electrique:  { message: "⚡ Décharge !",         couleur: "#bfe8ff" },
    poison:      { message: "☠️ Nappe toxique !",   couleur: "#8fdc4c" },
    soin:        { message: "✨ Zone bienfaisante !", couleur: "#4caf50" },
    neutre:      { message: "💥 Terrain piégé !",    couleur: "#ff4c4c" }
};

// ⚠️ Toujours passer par ici pour écrire les zones : setDoc(..., {merge:true}) FUSIONNE les clés
// des maps imbriquées, donc retirer une zone de l'objet ne la supprimait jamais côté Firestore
// (zones éternelles, et bouton "Réinitialiser le combat" sans effet). updateDoc, lui, remplace
// bien la valeur complète du champ.
window.sauvegarderZonesPersistantes = async function(zones) {
    if (!window.ID_PARTIE_COURANTE) return;
    const ref = doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE);
    try {
        await updateDoc(ref, { Zones_Persistantes: zones });
    } catch (e) {
        // Document pas encore créé (début de partie) : on le crée avec le champ.
        try {
            await setDoc(ref, { Zones_Persistantes: zones }, { merge: true });
        } catch (err) {
            console.error("Erreur sauvegarde zones persistantes :", err);
        }
    }
};

// GRANDE SUPPRESSION : window.creerZonePersistante et window.resoudreZonesPersistantesSurCase
// (l'ancien moteur, écriture directe dans Combat_VTT/ZONES_PERSISTANTES depuis le poste qui
// joue la carte ou qui déplace le pion) ont disparu d'ici. La zone entre maintenant dans
// l'état du cerveau au moment de résoudre la carte (voir creerZonePersistante et
// resoudreZonesPersistantesSurCase, moteur_pur.js) : plus aucun poste ne la pose ou n'y
// marche dans son coin. sauvegarderZonesPersistantes, elle, reste : reinitialiserCombat
// (combat.js) l'appelle encore pour vider Combat_VTT.Zones_Persistantes à la fin d'un combat.
// Rejoue chez CHAQUE joueur le résultat déjà tranché ci-dessus. N'écrit rien, ne relance aucun dé.
window.jouerAnimationZonePersistante = async function(res, hexPosition) {
    if (!res || !res.idCible) return;
    const tk = hexPosition || (window.TOKENS_VTT_DATA ? window.TOKENS_VTT_DATA[res.idCible] : null);
    if (!tk || typeof window.afficherMessageFlottantHex !== "function") return;

    const habillage = window.HABILLAGE_ZONES_PERSISTANTES[res.type] || window.HABILLAGE_ZONES_PERSISTANTES.neutre;
    window.afficherMessageFlottantHex(tk.q, tk.r, habillage.message, habillage.couleur);
    await new Promise(r => setTimeout(r, 500));

    if (res.dodged) {
        window.afficherMessageFlottantHex(tk.q, tk.r, res.motDef, "#cccccc");
        await new Promise(r => setTimeout(r, 700));
        return;
    }

    if (res.degats > 0) {
        const cibleData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === res.idCible);
        const couleur = res.viaBouclier ? "#00ffff" : "#ff4c4c";
        const texte = `-${res.degats} ${res.viaBouclier ? "🛡️" : "🩸"}`;
        if (cibleData && typeof window.afficherFlashDegatToken === "function") {
            if (res.viaBouclier) {
                const maxShield = parseInt(cibleData.Bouclier_Max) || 1;
                const newShield = parseInt(cibleData.Bouclier_Actuel) || 0;
                window.afficherFlashDegatToken(res.idCible, newShield + res.degats, newShield, maxShield, texte, couleur, "#00ffff");
            } else {
                const maxPv = ((window.pvMaxCombattant ? window.pvMaxCombattant(cibleData) : (parseInt(cibleData.PV_Max) || 0) + (parseInt(cibleData.Dev_Mod_PV) || 0)) || 1);
                const newPv = parseInt(cibleData.PV_Actuels) || 0;
                window.afficherFlashDegatToken(res.idCible, newPv + res.degats, newPv, maxPv, texte, couleur);
            }
        } else {
            window.afficherMessageFlottantHex(tk.q, tk.r, texte, couleur);
        }
        await new Promise(r => setTimeout(r, 900));
    }

    if (res.soin > 0) {
        const cibleData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === res.idCible);
        const texte = `+${res.soin} ✚`;
        if (cibleData && typeof window.afficherFlashDegatToken === "function") {
            const maxPv = ((window.pvMaxCombattant ? window.pvMaxCombattant(cibleData) : (parseInt(cibleData.PV_Max) || 0) + (parseInt(cibleData.Dev_Mod_PV) || 0)) || 1);
            const newPv = parseInt(cibleData.PV_Actuels) || 0;
            window.afficherFlashDegatToken(res.idCible, newPv - res.soin, newPv, maxPv, texte, "#1b6e3a", "#1b6e3a");
        } else {
            window.afficherMessageFlottantHex(tk.q, tk.r, texte, "#1b6e3a");
        }
        await new Promise(r => setTimeout(r, 900));
    }

    if (res.etatApplique) {
        window.afficherMessageFlottantHex(tk.q, tk.r, `${res.etatApplique} !`, "#9333ea");
        await new Promise(r => setTimeout(r, 900));
    }
};

// =========================================================================
//  ATTAQUES D'OPPORTUNITÉ
//  Déclenchées depuis mouvement.js quand un personnage quitte le corps-à-corps
//  d'un adversaire (camp opposé uniquement). 8 dégâts physiques fixes (l'arme ne
//  compte pas), réduits par l'armure de la cible, soumis à un jet d'esquive/parade
//  et absorbés par un bouclier magique actif comme une attaque normale.
// =========================================================================
// GRANDE SUPPRESSION : window.resoudreAttaqueOpportunite (le jet et les dégâts fixes, tranchés
// et écrits ici par le poste qui déplace le pion) a disparu — c'est resoudreOpportunite
// (mouvement_pur.js) qui tranche maintenant l'attaque, dans le cerveau, avec ses propres dés.
// jouerAnimationOpportunite reste : elle ne fait qu'AFFICHER un résultat déjà tranché, que ce
// résultat vienne d'ici (mort) ou du cerveau (vivant) — regime_cerveau.js et jouerAnimationPas
// (mouvement.js) l'appellent encore pour ça.
window.jouerAnimationOpportunite = async function(data) {
    if (!data || !data.idCible) return;
    const tkCible = data.hexPosition || (window.TOKENS_VTT_DATA ? window.TOKENS_VTT_DATA[data.idCible] : null);
    if (!tkCible || typeof window.afficherMessageFlottantHex !== "function") return;

    window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "⚔️ Attaque d'opportunité !", "#ffaa00");
    await new Promise(r => setTimeout(r, 500));
    // Sous le cerveau, le chiffre vient de l'étape de dégâts qui suit : ici,
    // l'annonce seule, sinon « -7 » s'affichait deux fois.
    if (data.annonceSeule) return;
    if (data.degats === undefined) data = { ...data, degats: Number(data.montant) || 0 };

    if (data.dodged) {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, data.motDef, "#cccccc");
        return;
    }

    const couleur = data.viaBouclier ? "#00ffff" : "#ff4c4c";
    const icone = data.viaBouclier ? "🛡️" : "🩸";
    const texte = `-${data.degats} ${icone}`;

    // Barre qui se vide sur le pion, comme pour une attaque classique. On reconstruit l'ancienne
    // valeur à partir de l'actuelle + les dégâts déjà connus (évite toute course avec le listener
    // Firestore qui a pu déjà appliquer la nouvelle valeur chez ce client au moment du rejeu).
    const cibleData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === data.idCible);
    if (cibleData && typeof window.afficherFlashDegatToken === "function") {
        if (data.viaBouclier) {
            const maxShield = parseInt(cibleData.Bouclier_Max) || 1;
            const newShield = parseInt(cibleData.Bouclier_Actuel) || 0;
            window.afficherFlashDegatToken(data.idCible, newShield + data.degats, newShield, maxShield, texte, couleur, "#00ffff");
        } else {
            const maxPv = ((window.pvMaxCombattant ? window.pvMaxCombattant(cibleData) : (parseInt(cibleData.PV_Max) || 0) + (parseInt(cibleData.Dev_Mod_PV) || 0)) || 1);
            const newPv = parseInt(cibleData.PV_Actuels) || 0;
            window.afficherFlashDegatToken(data.idCible, newPv + data.degats, newPv, maxPv, texte, couleur);
        }
    } else {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, texte, couleur);
        const tokenDiv = document.getElementById("token-" + data.idCible);
        if (tokenDiv) {
            tokenDiv.style.transition = "filter 0.1s";
            tokenDiv.style.filter = "sepia(1) hue-rotate(-50deg) saturate(5) brightness(1.2)";
            setTimeout(() => { tokenDiv.style.filter = ""; }, 300);
        }
    }
};

// GRANDE SUPPRESSION : window.listerEnnemisAuContact ne servait qu'à l'ancien
// validerMouvement (mouvement.js) pour repérer, pas à pas, quel ennemi quitte le
// corps-à-corps. Le cerveau tranche maintenant les opportunités lui-même
// (resoudreOpportunite, mouvement_pur.js) à partir de son propre état.

function verifierLigneDeVue(hexA, hexB) {
    if (!window.PLATEAU_VTT) return true;
    let dist = getHexDistance(hexA, hexB);
    if (dist <= 1) return true; 

    const lerp = (a, b, t) => a + (b - a) * t;
    const cubeRound = (q, r, s) => {
        let rq = Math.round(q), rr = Math.round(r), rs = Math.round(s);
        let q_diff = Math.abs(rq - q), r_diff = Math.abs(rr - r), s_diff = Math.abs(rs - s);
        if (q_diff > r_diff && q_diff > s_diff) rq = -rr - rs;
        else if (r_diff > s_diff) rr = -rq - rs;
        return { q: rq, r: rr };
    };

    let aCube = { q: hexA.q + 1e-6, r: hexA.r + 1e-6, s: -hexA.q - hexA.r - 2e-6 };
    let bCube = { q: hexB.q + 1e-6, r: hexB.r + 1e-6, s: -hexB.q - hexB.r - 2e-6 };

    for (let i = 1; i < dist; i++) { 
        let t = i / dist;
        let q = lerp(aCube.q, bCube.q, t);
        let r = lerp(aCube.r, bCube.r, t);
        let s = lerp(aCube.s, bCube.s, t);
        let pt = cubeRound(q, r, s);
        
        // Un mur de terre (Géomancien) coupe la vue comme un mur de la carte.
        const state = typeof window.etatCaseCombat === "function"
            ? window.etatCaseCombat(pt.q, pt.r) : window.PLATEAU_VTT.getCaseState(pt.q, pt.r);
        if (state && state.isBlocked) return false;
    }
    return true;
}

// =========================================================================
//  ASSOMBRISSEMENT DU PLATEAU
// =========================================================================
//  Le même voile noir partout : tout l'écran s'assombrit sauf les cases où l'on
//  peut cliquer. Le SVG est posé DANS #transform-plateau, donc il suit le pan et
//  le zoom sans le moindre recalcul.
// Les cases où l'on peut poser une zone à distance : c'est la règle du survol
// (VTT_CIBLAGE_MOUSEMOVE), mise au propre pour pouvoir aussi la DESSINER.
window.casesPosablesZone = function(idLanceur, configSort) {
    const tkLanceur = window.positionCiblage(idLanceur);
    const lanceurData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idLanceur);
    if (!tkLanceur || !lanceurData || !window.PLATEAU_VTT || !configSort) return [];

    // UNE ZONE SE POSE À SA PLEINE PORTÉE, ENGAGÉ OU NON. La règle de
    // l'engagement (au contact d'un ennemi, on ne frappe qu'au contact) la
    // ramenait à une case : Nico, collée à un orc, ne pouvait lancer sa zone
    // de foudre à distance 3 qu'à côté d'elle — « j'ai 3 de distance et je ne
    // peux lancer qu'au cac ». La règle reste pour une cible unique ; une
    // zone, elle, part où sa portée l'autorise.
    const limite = Math.max(1, parseInt(configSort.rangeMax) || 1);

    return window.PLATEAU_VTT.getHexesInRadius(tkLanceur.q, tkLanceur.r, limite)
        .filter(h => getHexDistance(tkLanceur, h) <= limite && verifierLigneDeVue(tkLanceur, h));
};

// =========================================================================
//  L'AVEUGLEMENT, CÔTÉ ÉCRAN
// =========================================================================
//  L'icône de l'état : un œil barré, dessiné ici plutôt qu'hébergé ailleurs.
const ICONE_AVEUGLE = "data:image/svg+xml;utf8," + encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>"
    + "<circle cx='32' cy='32' r='30' fill='#141414' stroke='#6b6b6b' stroke-width='3'/>"
    + "<path d='M12 32 Q32 14 52 32 Q32 50 12 32Z' fill='none' stroke='#d8d8d8' stroke-width='4'/>"
    + "<circle cx='32' cy='32' r='6' fill='#d8d8d8'/>"
    + "<line x1='15' y1='49' x2='49' y2='15' stroke='#d33' stroke-width='5' stroke-linecap='round'/></svg>");
window.ICONE_AVEUGLE = ICONE_AVEUGLE;

// Les cases que ce personnage ne voit pas. Même règle que le noyau
// (moteur_pur.js, casesDansLeNoir) : l'état « Aveuglé » porte ses 3 cases,
// FIXES sur le plateau — tirées autour de là où il a été aveuglé.
window.casesDansLeNoirEcran = function(perso) {
    if (!perso) return [];
    const etat = (perso.Etats_Alteres || []).find(e => e && e.nom === "Aveuglé" && (parseInt(e.duree) || 1) > 0);
    if (!etat || !Array.isArray(etat.cases)) return [];
    return etat.cases.map(h => ({ q: Number(h.q), r: Number(h.r) }));
};
window.cibleDansLeNoir = function(perso, _depuis, hexCible) {
    if (!hexCible) return false;
    return window.casesDansLeNoirEcran(perso)
        .some(h => h.q === Number(hexCible.q) && h.r === Number(hexCible.r));
};

// LE BROUILLARD DE L'AVEUGLÉ. Il n'existe QUE sur l'écran de celui qui ne voit
// pas : on ne le dessine que pour les héros de CET appareil
// (COMBAT_PERSOS_JOUEUR). Un noir épais qui ondule, posé AU-DESSUS des pions :
// ce qui se tient là disparaît à ses yeux. Les pions vivent HORS du calque
// zoomé (#conteneur-tokens-vtt, z-index 3) : un z-index à l'intérieur du
// plateau ne pouvait donc jamais passer devant eux, et les ennemis restaient
// visibles par-dessus le noir. Le brouillard a son calque à lui
// (#calque-brouillard-vtt, z-index 4), zoomé comme le plateau. Il reste
// sur ses cases de départ et s'efface avec l'état. Redessiné seulement quand les cases
// changent (signature), pour ne pas relancer l'animation à chaque passage.
window.dessinerBrouillardAveuglement = function() {
    const plateau = document.getElementById("transform-plateau");
    const conteneur = document.getElementById("transform-brouillard") || plateau;
    if (conteneur && plateau && conteneur !== plateau) conteneur.style.transform = plateau.style.transform;
    const fenetre = document.getElementById("fenetre-combat");
    const enCombat = !!fenetre && fenetre.style.display === "block";
    const cases = [];
    if (enCombat && conteneur && window.PLATEAU_VTT) {
        (window.COMBAT_PERSOS_JOUEUR || []).forEach(h => {
            if (!h) return;
            const frais = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === h.idPersonnage) || h;
            if (frais.statut === "Mort") return;
            window.casesDansLeNoirEcran(frais).forEach(c => cases.push(c));
        });
    }
    const signature = cases.map(c => c.q + "," + c.r).sort().join("|");
    let svg = document.getElementById("svg-brouillard-aveugle");
    if (!signature) { if (svg) svg.remove(); return null; }
    if (svg && svg.dataset.signature === signature && svg.parentNode === conteneur) return svg;
    if (svg) svg.remove();

    const hexSize = window.PLATEAU_VTT.hexSize;
    const pointsHex = (q, r) => {
        const px = window.PLATEAU_VTT.hexToPixel(q, r);
        let pts = "";
        for (let i = 0; i < 6; i++) {
            const a = Math.PI / 180 * (60 * i);
            pts += (px.x + hexSize * Math.cos(a)) + "," + (px.y + hexSize * Math.sin(a)) + " ";
        }
        return pts.trim();
    };
    const volutes = cases.map((c, i) => {
        const px = window.PLATEAU_VTT.hexToPixel(c.q, c.r);
        const d = (6 + (i % 3) * 1.7).toFixed(1);
        return `<g class="brouillard-case">
            <polygon points="${pointsHex(c.q, c.r)}" fill="rgba(4,4,8,0.98)" filter="url(#fumee-aveugle)"/>
            <circle cx="${px.x - hexSize * 0.3}" cy="${px.y}" r="${hexSize * 0.45}" fill="rgba(70,70,85,0.35)" filter="url(#flou-aveugle)">
                <animate attributeName="cx" values="${px.x - hexSize * 0.3};${px.x + hexSize * 0.3};${px.x - hexSize * 0.3}" dur="${d}s" repeatCount="indefinite"/>
            </circle>
            <circle cx="${px.x}" cy="${px.y + hexSize * 0.25}" r="${hexSize * 0.35}" fill="rgba(40,40,55,0.4)" filter="url(#flou-aveugle)">
                <animate attributeName="cy" values="${px.y + hexSize * 0.25};${px.y - hexSize * 0.25};${px.y + hexSize * 0.25}" dur="${(d * 1.3).toFixed(1)}s" repeatCount="indefinite"/>
            </circle>
        </g>`;
    }).join("");

    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.id = "svg-brouillard-aveugle";
    svg.dataset.signature = signature;
    svg.style.cssText = "position:absolute; top:0; left:0; overflow:visible; z-index:20; pointer-events:none;";
    svg.innerHTML = `
        <defs>
            <filter id="fumee-aveugle" x="-30%" y="-30%" width="160%" height="160%">
                <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7" result="bruit">
                    <animate attributeName="baseFrequency" values="0.03;0.045;0.03" dur="9s" repeatCount="indefinite"/>
                </feTurbulence>
                <feDisplacementMap in="SourceGraphic" in2="bruit" scale="14"/>
                <feGaussianBlur stdDeviation="2.5"/>
            </filter>
            <filter id="flou-aveugle"><feGaussianBlur stdDeviation="5"/></filter>
        </defs>
        ${volutes}`;
    conteneur.appendChild(svg);
    return svg;
};
if (typeof window !== "undefined" && typeof setInterval === "function" && !window.__brouillardAveugleVeille) {
    window.__brouillardAveugleVeille = setInterval(() => {
        try {
            // (v385) Seulement en combat (ou pour effacer ce qui en resterait), et pas quand
            // l'onglet est caché.
            if (document.hidden) return;
            const fenetre = document.getElementById("fenetre-combat");
            if ((!fenetre || fenetre.style.display !== "block") && !document.getElementById("svg-brouillard-aveugle")) return;
            window.dessinerBrouillardAveuglement();
        } catch (e) {}
    }, 400);
}

window.assombrirCasesJouables = function(idOverlay, hexes) {
    const conteneurTransform = document.getElementById("transform-plateau");
    if (!conteneurTransform || !window.PLATEAU_VTT || !Array.isArray(hexes)) return null;

    window.retirerAssombrissement(idOverlay);

    const hexSize = window.PLATEAU_VTT.hexSize;
    const pointsHex = (q, r) => {
        const px = window.PLATEAU_VTT.hexToPixel(q, r);
        let pts = "";
        for (let i = 0; i < 6; i++) {
            const angle = Math.PI / 180 * (60 * i);
            pts += (px.x + hexSize * Math.cos(angle)) + "," + (px.y + hexSize * Math.sin(angle)) + " ";
        }
        return pts.trim();
    };

    const maskId = "masque-" + idOverlay + "-" + Date.now();
    const trous = hexes.map(h => `<polygon points="${pointsHex(h.q, h.r)}" fill="black"/>`).join("");

    const overlay = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    overlay.id = idOverlay;
    overlay.style.cssText = "position:absolute; top:0; left:0; overflow:visible; z-index:4; pointer-events:none;";
    overlay.innerHTML = `
        <defs>
            <mask id="${maskId}">
                <rect x="-20000" y="-20000" width="40000" height="40000" fill="white"/>
                ${trous}
            </mask>
        </defs>
        <rect x="-20000" y="-20000" width="40000" height="40000" fill="rgba(0,0,0,0.6)" mask="url(#${maskId})"/>
    `;
    conteneurTransform.appendChild(overlay);
    return overlay;
};

window.retirerAssombrissement = function(idOverlay) {
    const ancien = document.getElementById(idOverlay);
    if (ancien) ancien.remove();
};

// =========================================================================
//  BOND
//  Saut de 1 à `portee` cases (pas un déplacement classique : aucune fatigue de mouvement,
//  seul le coût de la carte s'applique). Peut survoler cases supprimées, alliés, ennemis et
//  terrain difficile ; ne peut pas franchir un mur (même check que la ligne de vue). Ne
//  déclenche jamais d'attaque d'opportunité et n'y est jamais sujet (cf. mouvement.js, qui
//  n'appelle pas resoudreAttaqueOpportunite pour ce type d'action).
// =========================================================================
// `options.choisirSeulement` : on rend la case choisie SANS rien demander au
// cerveau. C'est le cas du Bond placé APRÈS une attaque : la carte clôt le
// tour, donc le saut doit partir avec elle (voir declencherResolutionAvecBondEventuel).
window.resoudreBondInteractif = function(idPerso, portee, options) {
    return new Promise((resolve) => {
        const tkDepart = window.TOKENS_VTT_DATA ? window.TOKENS_VTT_DATA[idPerso] : null;
        if (!tkDepart || !window.PLATEAU_VTT) return resolve(false);

        // L'Immobilisation bloque tout mouvement volontaire, y compris le Bond
        // (mais pas les déplacements subis comme Poussée/Traction/Peur).
        const lanceurBond = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idPerso);
        if (lanceurBond && lanceurBond.Etats_Alteres && lanceurBond.Etats_Alteres.some(e => e.nom === "Immobilisation")) {
            if (typeof window.afficherMessageFlottantHex === "function") {
                window.afficherMessageFlottantHex(tkDepart.q, tkDepart.r, "Immobilisé !", "#aaaaaa");
            }
            return resolve(false);
        }

        const hexDepart = options?.depart || { q: tkDepart.q, r: tkDepart.r };

        // 1. Cases d'arrivée valides : à portée, ni mur, ni case supprimée, ni occupée,
        //    et joignables sans franchir un mur (les autres obstacles se survolent).
        const candidats = window.PLATEAU_VTT.getHexesInRadius(hexDepart.q, hexDepart.r, portee);
        const hexesValides = candidats.filter(h => {
            if (h.q === hexDepart.q && h.r === hexDepart.r) return false;

            const state = typeof window.etatCaseCombat === "function"
                ? window.etatCaseCombat(h.q, h.r) : window.PLATEAU_VTT.getCaseState(h.q, h.r);
            if (state.isBlocked || state.isDeleted) return false;

            for (let idAutre in window.TOKENS_VTT_DATA) {
                if (idAutre === idPerso) continue;
                const autre = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idAutre);
                if (!autre || autre.statut === "Mort") continue;
                const tkAutre = window.TOKENS_VTT_DATA[idAutre];
                if (tkAutre.q === h.q && tkAutre.r === h.r) return false;
            }

            return verifierLigneDeVue(hexDepart, h);
        });

        if (hexesValides.length === 0) {
            alert("Aucune case d'atterrissage disponible pour le Bond.");
            return resolve(false);
        }

        // 2. Assombrit tout l'écran sauf la case de départ et les cases d'arrivée valides.
        // SVG placé DANS #transform-plateau : il hérite du pan/zoom sans aucun recalcul JS.
        const conteneur = document.getElementById("conteneur-plateau-vtt");
        if (!conteneur) return resolve(false);

        // La case de départ reste éclairée : c'est elle qu'on tape pour renoncer.
        const overlay = window.assombrirCasesJouables("svg-bond-assombrissement",
            [hexDepart, ...hexesValides]);
        if (!overlay) return resolve(false);
        window.surlignerEffetCarteActif("Bond");

        // 3. Un tap sur une case valide confirme le saut.
        //    Un tap sur soi-même annule le saut (la carte reste quand même consommée).
        //    Un tap sur un autre personnage affiche "Cible invalide" et reste en attente.
        //    Un tap hors de portée ne fait rien : on reste en attente d'un clic valide.
        const nettoyer = () => {
            overlay.remove();
            window.surlignerEffetCarteActif(null);
            window.removeEventListener("click", onClick, { capture: true });
        };

        const onClick = async (e) => {
            if (!conteneur.contains(e.target)) return;
            e.stopPropagation();

            const tokenClique = e.target.closest ? e.target.closest(".token-vtt") : null;
            if (tokenClique) {
                const idClique = tokenClique.id.replace("token-", "");

                if (idClique === idPerso) {
                    nettoyer();
                    return resolve(false); // Annulé, mais la carte reste consommée par l'appelant
                }

                const tkClique = window.TOKENS_VTT_DATA[idClique];
                if (tkClique && typeof window.afficherMessageFlottantHex === "function") {
                    window.afficherMessageFlottantHex(tkClique.q, tkClique.r, "Cible invalide", "#aaaaaa");
                }
                return;
            }

            const canvasX = (e.clientX - window.VTT_POS_X) / window.VTT_SCALE;
            const canvasY = (e.clientY - window.VTT_POS_Y) / window.VTT_SCALE;
            const hex = window.PLATEAU_VTT.pixelToHex(canvasX, canvasY);
            const cible = hexesValides.find(h => h.q === hex.q && h.r === hex.r);

            if (!cible) return; // Hors de portée : ne fait rien

            nettoyer();

            const hexArrivee = { q: cible.q, r: cible.r };
            if (options && options.choisirSeulement) return resolve(hexArrivee);

            // ON DEMANDE — ON N'ÉCRIT PAS. La case choisie, elle, reste
            // choisie ici : c'est du ciblage.
            if (window.regimeDemande && window.regimeDemande.actif()) {
                try {
                    await window.regimeDemande.bond(idPerso, hexArrivee, portee);
                } catch (err) {
                    console.error("Demande de bond :", err);
                }
                // Le cerveau rejouera le saut chez tout le monde, animation
                // comprise : on attend le même temps qu'avant pour que la suite
                // de la carte ne construise pas son ciblage par-dessus.
                await new Promise(r => setTimeout(r, 750));
                // On rend la case d'arrivée : la suite de la carte se vise
                // depuis là (voir positionCiblage), sans attendre que le pion
                // l'ait rejointe à l'écran.
                return resolve(hexArrivee);
            }

            resolve(false);
        };

        window.addEventListener("click", onClick, { capture: true });
    });
};

// =========================================================================
//  REPLI — OÙ SE REPLIER ?
//  Même écran que le Bond : tout s'assombrit, sauf la case du lanceur et les
//  cases qu'il peut atteindre à pied en `portee` pas (ni mur, ni vivant
//  traversé — la marche, pas le saut). Un tap sur une case éclairée la choisit ;
//  un tap sur son propre pion renonce au repli (la carte part quand même).
//  Les cases viennent de la même fonction que celle du cerveau
//  (mouvementPur.cheminsDeRepli), appliquée à ce que l'écran connaît.
// =========================================================================
window.casesDeRepliEcran = function(idPerso, portee, depart) {
    const mp = window.mouvementPur;
    const tk = depart || (window.TOKENS_VTT_DATA || {})[idPerso];
    if (!mp || typeof mp.cheminsDeRepli !== "function" || !tk) return [];
    const combattants = {};
    Object.entries(window.TOKENS_VTT_DATA || {}).forEach(([id, t]) => {
        const p = (window.PERSOS_PARTIE || []).find(x => x.idPersonnage === id);
        const aTerre = !!(p && (p.statut === "Mort" || p.statut === "KO"));
        combattants[id] = { id, q: Number(t.q), r: Number(t.r), aTerre };
    });
    combattants[idPerso] = { ...(combattants[idPerso] || { id: idPerso }), q: Number(tk.q), r: Number(tk.r), aTerre: false };
    const plateau = { etatCase: (q, r) => {
        const e = typeof window.etatCaseCombat === "function" ? window.etatCaseCombat(q, r)
            : ((window.PLATEAU_VTT && window.PLATEAU_VTT.getCaseState) ? (window.PLATEAU_VTT.getCaseState(q, r) || {}) : {});
        return { bloquee: !!e.isBlocked, supprimee: !!e.isDeleted, difficile: !!e.isDifficult };
    } };
    const chemins = mp.cheminsDeRepli({ combattants }, idPerso, portee, plateau);
    return [...chemins.keys()].map(k => { const [q, r] = k.split(",").map(Number); return { q, r }; });
};

window.choisirCaseRepli = function(idPerso, portee, depart) {
    return new Promise((resolve) => {
        const tk = depart || (window.TOKENS_VTT_DATA ? window.TOKENS_VTT_DATA[idPerso] : null);
        if (!tk || !window.PLATEAU_VTT) return resolve(null);
        const hexDepart = { q: Number(tk.q), r: Number(tk.r) };

        const lanceur = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idPerso);
        if (lanceur && (lanceur.Etats_Alteres || []).some(e => e.nom === "Immobilisation")) {
            if (typeof window.afficherMessageFlottantHex === "function") {
                window.afficherMessageFlottantHex(hexDepart.q, hexDepart.r, "Immobilisé !", "#aaaaaa");
            }
            return resolve(null);
        }

        const cases = window.casesDeRepliEcran(idPerso, portee, hexDepart);
        if (cases.length === 0) {
            if (typeof window.afficherMessageFlottantHex === "function") {
                window.afficherMessageFlottantHex(hexDepart.q, hexDepart.r, "Aucune case de repli", "#aaaaaa");
            }
            return resolve(null);
        }

        const conteneur = document.getElementById("conteneur-plateau-vtt");
        if (!conteneur || typeof window.assombrirCasesJouables !== "function") return resolve(null);
        const overlay = window.assombrirCasesJouables("svg-repli-assombrissement", [hexDepart, ...cases]);
        if (!overlay) return resolve(null);
        if (typeof window.surlignerEffetCarteActif === "function") window.surlignerEffetCarteActif("Repli");
        if (typeof window.afficherMessageFlottantHex === "function") {
            window.afficherMessageFlottantHex(hexDepart.q, hexDepart.r, "↩️ Où te replier ?", "#ffaa00");
        }

        const nettoyer = () => {
            overlay.remove();
            if (typeof window.surlignerEffetCarteActif === "function") window.surlignerEffetCarteActif(null);
            window.removeEventListener("click", onClick, { capture: true });
        };

        const onClick = (e) => {
            if (!conteneur.contains(e.target)) return;
            e.stopPropagation();

            const tokenClique = e.target.closest ? e.target.closest(".token-vtt") : null;
            if (tokenClique) {
                const idClique = tokenClique.id.replace("token-", "");
                if (idClique === idPerso) { nettoyer(); return resolve(null); }   // on reste
                const t = window.TOKENS_VTT_DATA[idClique];
                if (t && typeof window.afficherMessageFlottantHex === "function") {
                    window.afficherMessageFlottantHex(t.q, t.r, "Case occupée", "#aaaaaa");
                }
                return;
            }

            const x = (e.clientX - window.VTT_POS_X) / window.VTT_SCALE;
            const y = (e.clientY - window.VTT_POS_Y) / window.VTT_SCALE;
            const hex = window.PLATEAU_VTT.pixelToHex(x, y);
            if (hex.q === hexDepart.q && hex.r === hexDepart.r) { nettoyer(); return resolve(null); }
            const choisie = cases.find(h => h.q === hex.q && h.r === hex.r);
            if (!choisie) return;   // hors d'atteinte : on attend
            nettoyer();
            resolve({ q: choisie.q, r: choisie.r });
        };

        window.addEventListener("click", onClick, { capture: true });
    });
};

// Défait un leurre (un totem du Chaman, v368 ; l'effet Illusion qui les posait aussi est
// retiré depuis la v339) : le document, le pion sur le plateau, et l'entrée dans
// Combat_VTT. Appelée quand il tombe à 0 PV et lors de la réinitialisation du combat, pour qu'il ne reste jamais de leurre fantôme
// ni en base ni sur la carte. N'est exécutée que par un seul client (voir les appels) : les
// autres voient l'illusion disparaître via les écouteurs Firestore déjà en place.
window.detruireIllusion = async function(idIllusion) {
    if (!idIllusion || !window.ID_PARTIE_COURANTE) return;

    if (window.TOKENS_VTT_DATA) delete window.TOKENS_VTT_DATA[idIllusion];
    if (window.SOURCE_COMBATTANTS) delete window.SOURCE_COMBATTANTS[idIllusion];
    if (Array.isArray(window.PERSOS_JOUEURS_PARTIE)) {
        window.PERSOS_JOUEURS_PARTIE = window.PERSOS_JOUEURS_PARTIE.filter(p => p.idPersonnage !== idIllusion);
    }
    if (Array.isArray(window.PERSOS_PARTIE)) {
        window.PERSOS_PARTIE = window.PERSOS_PARTIE.filter(p => p.idPersonnage !== idIllusion);
    }

    await deleteDoc(doc(db, "Personnages", idIllusion)).catch(e => console.error("Suppression illusion :", e));
    await updateDoc(doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE), {
        ["Tokens." + idIllusion]: deleteField()
    }).catch(e => console.error("Retrait du pion illusion :", e));

    if (typeof window.redessinerPions === "function") window.redessinerPions();
    if (typeof window.afficherPisteInitiative === "function") window.afficherPisteInitiative();
};

// GRANDE SUPPRESSION : window.declencherPousseeCible, window.declencherTractionCible,
// window.diffuserEchecDeplacementForce et window.declencherPeurCible n'existent plus.
// C'étaient les déplacements forcés de l'ancien moteur — calculés en local par le
// lanceur, écrits dans Action_Poussee/Action_Traction/Action_Peur, puis rejoués par
// jouerAnimationPoussee/jouerAnimationPeur (mouvement.js) chez chacun. Le cerveau les
// calcule maintenant lui-même, une fois pour tout le monde (destinationTraction et
// resoudreCarte pour la Poussée/Traction, resoudrePeur pour la Peur — moteur_pur.js /
// mouvement_pur.js), et les diffuse comme des étapes de son journal — plus aucun
// Action_Poussee/Action_Traction/Action_Peur n'est écrit. jouerAnimationPoussee et
// jouerAnimationPeur restent, elles : ce sont des fonctions d'AFFICHAGE, réutilisées
// par le pont du cerveau (pont_combat.js / regime_cerveau.js) pour montrer le résultat.

function rotateHex(hex, steps) {
    let q = hex.q, r = hex.r;
    for(let i = 0; i < steps; i++) {
        let nq = -r;
        let nr = q + r;
        q = nq;
        r = nr;
    }
    return {q, r};
}

// Partagées avec l'IA des monstres : elle doit poser ses zones exactement comme
// un joueur le fait à la souris (même rotation, même règle de ligne de vue).
window.rotateHexVTT = rotateHex;
window.verifierLigneDeVueVTT = verifierLigneDeVue;
window.hexDistanceCiblage = getHexDistance;

// =========================================================================
//  1. ÉVÉNEMENTS GLOBAUX
// =========================================================================

window.VTT_CIBLAGE_MOUSEMOVE = function(e) {
    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;
    const state = window.ETAT_CIBLAGE;
    if (!state || !state.actif || !state.isZone || state.phaseCiblage === "soutien") return;

    const idLanceur = window.lanceurDuCiblage();
    const tkLanceur = window.positionCiblage(idLanceur);
    const lanceurData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idLanceur);
    const configSort = window.configCiblage(state);

    const canvasX = (e.clientX - window.VTT_POS_X) / window.VTT_SCALE;
    const canvasY = (e.clientY - window.VTT_POS_Y) / window.VTT_SCALE;
    const hoverHex = window.PLATEAU_VTT.pixelToHex(canvasX, canvasY);

    if (configSort && configSort.isRanged) {
        const dist = getHexDistance(tkLanceur, hoverHex);
        
        // Pas de règle d'engagement pour une zone (voir casesPosablesZone).
        if (dist > configSort.rangeMax) state.zoneCenterHex = null; 
        else if (!verifierLigneDeVue(tkLanceur, hoverHex)) state.zoneCenterHex = null; 
        else state.zoneCenterHex = hoverHex; 

    } else {
        state.zoneCenterHex = { q: tkLanceur.q, r: tkLanceur.r };
        const pxLanceur = window.PLATEAU_VTT.hexToPixel(tkLanceur.q, tkLanceur.r);
        const screenPxX = window.VTT_POS_X + pxLanceur.x * window.VTT_SCALE;
        const screenPxY = window.VTT_POS_Y + pxLanceur.y * window.VTT_SCALE;
        const dy = e.clientY - screenPxY;
        const dx = e.clientX - screenPxX;
        let angleDeg = Math.atan2(dy, dx) * 180 / Math.PI;
        let step = Math.round(angleDeg / 60);
        if (step < 0) step += 6;
        state.zoneRotationStep = step % 6;
    }
    window.actualiserVisuelCiblage();
};

window.VTT_CIBLAGE_WHEEL = function(e) {
    const state = window.ETAT_CIBLAGE;
    if (!state || !state.actif || !state.isZone || state.phaseCiblage === "soutien") return;
    const configSort = window.configCiblage(state);
    
    if (configSort && configSort.isRanged) {
        e.preventDefault();
        e.stopPropagation(); 
        let delta = Math.sign(e.deltaY);
        state.zoneRotationStep = (state.zoneRotationStep + delta + 6) % 6;
        window.actualiserVisuelCiblage();
    }
};

window.VTT_CIBLAGE_CLICK = function(e) {
    const state = window.ETAT_CIBLAGE;
    if (!state || !state.actif || !state.isZone || state.phaseCiblage === "soutien") return;
    // LA CROIX D'ANNULATION N'EST PAS UNE VISÉE. Elle est posée sur le pion du
    // lanceur, donc DANS le plateau : sans cette ligne, ce guetteur — qui court
    // en phase de capture, avant tout le monde — avalerait son clic, et la
    // seule sortie d'un ciblage de zone resterait la fin du tour.
    if (e.target && e.target.closest && e.target.closest(".croix-annuler-ciblage, .coche-valider-zone")) return;
    const conteneur = document.getElementById("conteneur-plateau-vtt");
    if (!conteneur || !conteneur.contains(e.target)) return;
    e.stopPropagation(); 

    const configSort = window.configCiblage(state);

    if (configSort && configSort.isRanged) {
        const canvasX = (e.clientX - window.VTT_POS_X) / window.VTT_SCALE;
        const canvasY = (e.clientY - window.VTT_POS_Y) / window.VTT_SCALE;
        const targetHex = window.PLATEAU_VTT.pixelToHex(canvasX, canvasY);
        
        const idLanceur = window.lanceurDuCiblage();
        const tkLanceur = window.positionCiblage(idLanceur);
        const lanceurData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idLanceur);
        const dist = getHexDistance(tkLanceur, targetHex);
        
        // Pas de règle d'engagement pour une zone (voir casesPosablesZone).
        if (dist > configSort.rangeMax) state.zoneCenterHex = null; 
        else if (!verifierLigneDeVue(tkLanceur, targetHex)) state.zoneCenterHex = null; 
        else state.zoneCenterHex = targetHex; 
    }

    window.actualiserVisuelCiblage();

    if (state.zoneCenterHex && window.matchMedia("(hover: hover)").matches) {
        window.validerZoneAoE();
    }
};

window.VTT_CIBLAGE_TOUCHSTART = function(e) {
    const state = window.ETAT_CIBLAGE;
    if (!state || !state.actif || !state.isZone || state.phaseCiblage === "soutien") return;
    if (e.touches.length === 2) {
        e.preventDefault();
        e.stopPropagation();
        const dx = e.touches[1].clientX - e.touches[0].clientX;
        const dy = e.touches[1].clientY - e.touches[0].clientY;
        state.initialTwistAngle = Math.atan2(dy, dx) * 180 / Math.PI;
        state.initialZoneStep = state.zoneRotationStep;
    }
};

window.VTT_CIBLAGE_TOUCHMOVE = function(e) {
    const state = window.ETAT_CIBLAGE;
    if (!state || !state.actif || !state.isZone || state.phaseCiblage === "soutien") return;
    if (e.touches.length === 2) {
        e.preventDefault(); 
        e.stopPropagation();
        const dx = e.touches[1].clientX - e.touches[0].clientX;
        const dy = e.touches[1].clientY - e.touches[0].clientY;
        const currentAngle = Math.atan2(dy, dx) * 180 / Math.PI;
        
        let diff = currentAngle - state.initialTwistAngle;
        if (diff > 180) diff -= 360;
        if (diff < -180) diff += 360;
        
        let stepDelta = Math.round((diff * 2) / 60);
        let newStep = (state.initialZoneStep + stepDelta) % 6;
        if (newStep < 0) newStep += 6;
        
        if (state.zoneRotationStep !== newStep) {
            state.zoneRotationStep = newStep;
            window.actualiserVisuelCiblage();
        }
    }
};

// =========================================================================
//  2. DÉMARRAGE ET UI DU CIBLAGE
// =========================================================================

// `options` ouvre une seconde porte à cette fonction, sans rien changer à la
// première : `{ extraire: true, idLanceur }` fait TOUT le travail d'extraction —
// les sept cents lignes qui lisent la carte forgée et en tirent des attaques,
// des altérations, une zone, un bond — puis rend le résultat SANS toucher à
// l'écran ni au ciblage.
//
// C'est ce dont le cerveau a besoin. Une créature lance une carte forgée par la
// Forge : sans cette extraction, elle lançait une carte VIDE, marchait, et
// « renonçait » — aucune animation, aucun dégât, exactement ce qu'on voyait à la
// table. Réécrire l'extracteur en pur aurait été le dupliquer, donc le laisser
// dériver ; on lui ouvre une porte au lieu d'en faire une copie.
// Le choix reste local jusqu’à l’envoi de la carte. Chaque déplacement
// prend comme origine la destination du précédent, même avant l’animation.
async function choisirTrajetCarte(id, liste, depart) {
    const trajet = [];
    for (const pas of liste) {
        const vers = pas.type === "bond"
            ? await window.resoudreBondInteractif(id,pas.portee,{choisirSeulement:true,depart})
            : await window.choisirCaseRepli(id,pas.portee,depart);
        if (vers && vers.q !== undefined) {
            depart = {q:vers.q,r:vers.r};
            trajet.push({...pas,vers:depart});
        }
    }
    return trajet;
}

window.demarrerCiblage = async function(idCarte, options) {
    const extraireSeulement = !!(options && options.extraire);
    if (!extraireSeulement && typeof window.jouerSonClic === "function") window.jouerSonClic();

    // Le cache des effets n'est chargé qu'une fois, au tout premier chargement de la page.
    // S'il a raté (réseau lent/instable) ou est resté vide, on le recharge ici avant de continuer :
    // sinon, aucun effet de la carte n'est reconnu et elle se valide à vide, sans jamais proposer de cible.
    if (!window.EFFETS_BDD_CACHE || Object.keys(window.EFFETS_BDD_CACHE).length === 0) {
        if (typeof window.chargerCacheEffetsBDD === "function") {
            await window.chargerCacheEffetsBDD();
        }
    }
    if (!window.EFFETS_BDD_CACHE || Object.keys(window.EFFETS_BDD_CACHE).length === 0) {
        return alert("Grimoire non synchronisé. Vérifie ta connexion et réessaie.");
    }

    // Le cache d'affichage n'est rempli que pour le combattant montré dans le
    // panneau gauche. Quand une créature joue, c'est l'IA qui l'y met — et si ce
    // chargement a pris du retard, la carte manquait ici et le sort partait…
    // nulle part, sans un mot : la créature passait son tour sans rien faire.
    // Le cache global, lui, contient les techniques de TOUS les combattants.
    // QUI LANCE. Le panneau gauche le dit pour un joueur ; pour une extraction
    // demandée par le cerveau, c'est l'appelant qui le nomme — on ne va pas
    // déplacer le panneau d'un joueur pour lire la carte d'une créature.
    const persoLanceur = (options && options.idLanceur)
        ? ((window.PERSOS_PARTIE || []).find(p => p.idPersonnage === options.idLanceur) || null)
        : (window.COMBAT_PERSOS_JOUEUR[window.COMBAT_INDEX_PERSO] || null);
    const idPourCache = (persoLanceur || {}).idPersonnage;
    const dataCarte = window.COMPETENCES_CACHE[idCarte]
        || ((window.CACHE_COMPETENCES_GLOBAL || {})[idPourCache] || {})[idCarte]
        || (typeof window.carteTechniqueClasse === "function" ? window.carteTechniqueClasse(idCarte) : null);
    window.uneSeuleDuree(dataCarte);
    if (!dataCarte) {
        console.warn(`Ciblage impossible : la technique ${idCarte} de ${idPourCache} est introuvable.`);
        return;
    }

    // La Paralysie a été retirée du jeu : plus personne n'est empêché de jouer
    // sa carte par un état. Le lanceur, lui, sert encore juste après (sa race
    // peut allonger la portée de ses sorts).
    const lanceurCarte = persoLanceur;

    // DEBUG POUR NICO (Pour comprendre la structure si ça rate un jour)
    console.log("=== STRUCTURE DE LA CARTE ===", JSON.parse(JSON.stringify(dataCarte)));

    const attaquesExtraites = [];
    const alterationsExtraites = [];
    // De quelle action de la carte vient chaque attaque / altération (les
    // éléments de deux Attaques Magiques ne se mélangent pas).
    const actionSource = new Map();
    let isZone = false;
    let zoneHexesBase = [];
    // La portée de placement de la zone, lue sur l'action qui la dessine.
    let zoneEstADistance = false;
    let zonePortee = 0;
    // LA PLUS LONGUE PORTÉE DE TOUTE LA CARTE, quelle que soit l'action qui la
    // porte. La carte, elle, se lit en entier : afficherApercuCarteHD décide de
    // détacher la zone du lanceur dès qu'un effet « Distance » apparaît
    // N'IMPORTE OÙ dans la carte. L'extraction, elle, ne regardait que l'action
    // qui dessine la zone — d'où « un soin à distance 3 avec persistance
    // terrain, mais je ne peux poser la zone qu'au corps-à-corps ».
    let porteeDeLaCarte = 0;
    const bloc = Array.isArray(dataCarte.Composants?.bloc) ? dataCarte.Composants.bloc : null;
    const avant = [], apres = [];
    const enregistrerPas = (i,pas) => (bloc.length && i > Math.min(...bloc) ? apres : avant).push(pas);
    let isBond = false;
    let porteeBond = 2;
    // LE REPLI : une marche de quelques cases APRÈS l'attaque. Il ne frappe ni
    // ne soigne ; la carte l'emporte avec elle jusqu'au cerveau, case d'arrivée
    // choisie juste avant l'envoi (voir choisirCaseRepli).
    let repliCarte = null;
    // Pour que la carte se résolve dans l'ordre où elle est construite : on retient à quel
    // rang du tableau se trouve le Bond, et à quel rang apparaît le premier autre effet
    // (attaque/soin/altération). Si le Bond est après, on le joue après la résolution de l'attaque.
    let indexBond = -1;
    let indexPremierAutreEffet = -1;
    let indexTraction = -1;
    let indexPremiereAttaque = -1;
    // Persistance de terrain : le sort laisse derrière lui une zone dangereuse sur la ou les
    // cases visées (voir creerZonePersistante). Détecté ici, appliqué après la résolution.
    let aPersistanceTerrain = false;
    // (v427) L'effet du grimoire qui l'a donnée : ses réglages de dégâts (reglagesPersistance).
    let effetPersistance = null;
    // Un Étalement posé sur une action Distance ou Zone ne frappe ni ne soigne
    // lui-même : il étale ce que CETTE CARTE fait passer par sa portée ou sa
    // zone. On le retient ici, et il se reporte sur les dégâts et les soins de
    // la carte une fois toutes les actions lues (plus bas).
    let toursEtalementDeLaCarte = 0;

    const parseFrFloat = (val) => {
        if (val === undefined || val === null || val === "") return 0;
        const res = parseFloat(val.toString().replace(',', '.'));
        return isNaN(res) ? 0 : res;
    };

    // 🔻 L'EXTRACTEUR UNIVERSEL (Comprend tous les formats de sauvegarde de la Forge) 🔻
    const extraireMods = (modsBruts) => {
        let liste = [];
        if (!modsBruts) return liste;
        if (Array.isArray(modsBruts)) {
            modsBruts.forEach(m => {
                if (typeof m === "string") liste.push({ id: m, count: 1 });
                else if (m.id) liste.push({ id: m.id, count: m.count || 1 });
                else if (m.effetId) liste.push({ id: m.effetId, count: m.count || 1 });
            });
        } else if (typeof modsBruts === "object") {
            Object.keys(modsBruts).forEach(k => {
                liste.push({ id: k, count: modsBruts[k] });
            });
        }
        return liste;
    };

    // La Forge stocke les tours du bouton ⏳ dans act.baseDuree / act.modsDuree,
    // et jamais comme un effet "Durée +" dans act.mods.
    const estEtatEtourdi = (eff) => {
        if (!eff) return false;
        const champs = [eff.Nom, eff.Cible_Etat, eff.Type_Mecanique, eff.Type_Mecanique_2, eff.Type_Mecanique_3];
        return champs.some(v => {
            const s = (v || "").toLowerCase();
            return s.includes("étourdi") || s.includes("etourdi");
        });
    };

    // LE PLAFOND DE CHANCE D'UN ÉTAT VIENT DU GRIMOIRE. Il était écrit en dur,
    // effet par effet (40 %, 60 %…), et ne suivait plus la base quand Nico
    // rééquilibrait : l'Immobilisation montée à 50 % restait bloquée à 40 en
    // combat alors que la Forge en annonçait 50. Le chiffre d'avant ne sert
    // plus que de secours, si la base n'en donne pas.
    //
    // (v427) Nico : « première surpuissance +5 % max pour les effets associés
    // au sort. Deuxième surpuissance > +8 % […] (+8 qui se rajoute sans prendre
    // en compte max autorisé). » LA SURPUISSANCE DES EFFETS (app.js), lue sur la
    // puissance de la carte comme celle des dégâts. (v429) « +5 % et augmente le
    // max de 5 %, ou 8 % si surpuissance 100 » : `bonus` s'ajoute par-dessus le
    // max, une fois les actions lues (plus bas). Une carte de créature n'en a pas.
    const surpEffets = (typeof window.surpuissanceDesEffets === "function")
        ? window.surpuissanceDesEffets(typeof window.fatigueDeSurpuissance === "function"
            ? window.fatigueDeSurpuissance(dataCarte, lanceurCarte) : dataCarte.Fatigue, lanceurCarte)
        : { bonus: 0 };
    const plafondDuGrimoire = (motCle, defaut) => {
        const e = Object.values(window.EFFETS_BDD_CACHE || {})
            .find(x => x && (x.Nom || "").toLowerCase().includes(motCle));
        const p = e ? parseFrFloat(e.Pourcent_Max) : 0;
        return p > 0 ? Math.min(100, p) : defaut;
    };

    // Même principe que estEtatEtourdi, pour l'état Confusion.
    const estEtatConfusion = (eff) => {
        if (!eff) return false;
        const champs = [eff.Nom, eff.Cible_Etat, eff.Type_Mecanique, eff.Type_Mecanique_2, eff.Type_Mecanique_3];
        return champs.some(v => (v || "").toLowerCase().includes("confus"));
    };

    // L'ASSAUT MORTEL (Assassin) : une zone de deux cases au contact, qu'on
    // fait tourner autour de soi comme toute zone de mêlée. Ce qu'elle porte
    // n'est là que pour l'aperçu du ciblage : à la validation, seuls les
    // ennemis de la zone partent au cerveau, qui refait l'attaque lui-même
    // (actionAssautMortel, moteur_pur.js).
    if (dataCarte.techniqueClasse === "CLASSE_ASSAUT_MORTEL") {
        isZone = true;
        zoneHexesBase = [{ q: 1, r: 0 }, { q: 1, r: -1 }];
        attaquesExtraites.push({ nom: "Assaut mortel", typeRes: "Physique", valeurBrute: 10, pourcentPV: 0,
                                 isRanged: false, rangeMax: 1, isHeal: false, isShield: false,
                                 enZone: true, cibles: [] });
        alterationsExtraites.push({ nom: "Empoisonnement", chance: 100, duree: 2, isRanged: false, rangeMax: 1,
                                    estPoison: true, malgreEsquive: true, enZone: true, cibles: [] });
    }

    // LES POINTES DE GLACE (Profanateur) : un cône de trois rangs devant lui
    // (2, 3 puis 4 cases), qu'il tourne autour de lui comme une zone de mêlée.
    // L'attaque n'est là que pour l'aperçu ; à la validation, les cases du cône
    // partent au cerveau, qui pose la zone de pics (pointesDeGlace, moteur_pur.js).
    if (dataCarte.techniqueClasse === "CLASSE_POINTES_GLACE") {
        isZone = true;
        zoneHexesBase = [];
        for (let k = 1; k <= 3; k++) for (let b = 0; b <= k; b++) zoneHexesBase.push({ q: k, r: -b });
        attaquesExtraites.push({ nom: "Pointes de glace", typeRes: "Brut", valeurBrute: 0, pourcentPV: 5,
                                 isRanged: false, rangeMax: 1, isHeal: false, isShield: false,
                                 enZone: true, cibles: [] });
        alterationsExtraites.push({ nom: "Glacé", chance: 75, duree: 2, isRanged: false, rangeMax: 1,
                                    enZone: true, cibles: [] });
    }

    // LA COULÉE DE LAVE (Géomancien, v350) : une ligne de trois cases devant
    // lui, qu'il tourne autour de lui comme les Pointes de glace. L'aperçu
    // montre la lave ; les cases partent au cerveau (couleeDeLave, moteur_pur.js).
    if (dataCarte.techniqueClasse === "CLASSE_COULEE_LAVE") {
        isZone = true;
        zoneHexesBase = [{ q: 1, r: 0 }, { q: 2, r: 0 }, { q: 3, r: 0 }];
        attaquesExtraites.push({ nom: "Coulée de lave", typeRes: "Magique", valeurBrute: 5, pourcentPV: 0,
                                 isRanged: false, rangeMax: 1, isHeal: false, isShield: false,
                                 enZone: true, cibles: [] });
        alterationsExtraites.push({ nom: "Brûlé", chance: 50, duree: 2, isRanged: false, rangeMax: 1,
                                    enZone: true, cibles: [] });
    }

    // LE TIR PRÉCIS (Pisteur) se vise comme une compétence ordinaire, sur le
    // plateau (Nico : « plutôt qu'une fenêtre avec les noms de la cible »).
    // Un ennemi à `portee` cases, en vue : l'Immobilisation n'est là que pour
    // l'aperçu ; à la validation, la cible part au cerveau, qui pose l'état
    // lui-même (declencherResolutionAvecBondEventuel, plus bas).
    if (dataCarte.techniqueClasse === "CLASSE_TIR_PRECIS") {
        const tir = (window.TECHNIQUES_CLASSE || {}).CLASSE_TIR_PRECIS || {};
        alterationsExtraites.push({ nom: "Immobilisation", chance: 100, duree: 2, isRanged: true,
                                    rangeMax: Math.max(1, parseInt(tir.portee) || 5),
                                    malgreEsquive: true, cibles: [] });
    }
    // LES AUTRES TECHNIQUES QUI VISENT UN COMBATTANT se visent de même (Nico :
    // « Charme fratricide, pour cibler, enlève les noms et fais un ciblage
    // visuel comme n'importe quel autre sort ; pareil pour le Transfert et
    // toutes les compétences qui utilisent les noms des ennemis ») : le Charme
    // fratricide (un ennemi à 3 cases), le Baiser du vampire (un ennemi au
    // contact), le Transfert (n'importe quel autre combattant à 5 cases, allié
    // ou ennemi, même hors de vue : `toutCamp`, `sansVue`). L'altération n'est
    // là que pour le ciblage ; à la validation, la cible part au cerveau.
    const VISEE = window.TECHNIQUES_VISEES && window.TECHNIQUES_VISEES[dataCarte.techniqueClasse];
    if (VISEE) {
        const t = (window.TECHNIQUES_CLASSE || {})[dataCarte.techniqueClasse] || {};
        const portee = Math.max(1, parseInt(t.portee) || 1);
        alterationsExtraites.push({ nom: VISEE.nom, chance: 100, duree: 0, isRanged: portee > 1, rangeMax: portee,
                                    malgreEsquive: true, techniqueVisee: true,
                                    ...(VISEE.toutCamp ? { toutCamp: true } : {}), ...(VISEE.sansVue ? { sansVue: true } : {}),
                                    cibles: [] });
    }

    if (dataCarte.Composants && dataCarte.Composants.actions) {
        // Chaque effet retient si l'action qui l'a produit porte la zone. C'est
        // ce qui départage, sur une carte qui frappe ET soigne, un soin posé
        // DANS la zone (il soigne les alliés qu'elle couvre) d'un soin posé à
        // côté (il se vise à part, une fois l'attaque ciblée).
        const lireAction = (act, idxAction) => {
            if (act.zoneHexes && act.zoneHexes.length > 0) {
                isZone = true;
                zoneHexesBase = act.zoneHexes;
            }

            const effBase = window.EFFETS_BDD_CACHE[act.baseEffetId];
            if (!effBase) return;

            const nomLower = (effBase.Nom || "").toLowerCase();
            const listeMods = extraireMods(act.mods);
            const modsDuree = act.modsDuree || {};

            // L'ÉLÉMENT D'UNE ATTAQUE MAGIQUE (Nico) : choisi dans la Forge, il
            // offre 5 % de chance de poser son état — Brûlé, Électrifié ou
            // Glacé — en plus des crans qu'on y a mis comme sous-effet.
            const elementAct = (act.element && typeof window.elementMagique === "function"
                                && window.estAttaqueElementaire(effBase.Nom))
                ? window.elementMagique(act.element) : null;
            // (La Distorsion mentale n'a plus d'état du charisme lié depuis la
            // v260 : un `etatMental` resté sur une carte d'avant est ignoré.)
            const lienAct = elementAct;
            // (v358) 10 % de Brûlé pour l'Inquisiteur (chanceElementOfferte, app.js).
            const chanceOfferte = (etat) => (lienAct && lienAct.etat === etat)
                ? (typeof window.chanceElementOfferte === "function" ? window.chanceElementOfferte(lanceurCarte, etat)
                                                                     : (window.CHANCE_ELEMENT_OFFERTE || 5)) : 0;
            const dureeOfferte = () => {
                const e = lienAct && window.EFFETS_BDD_CACHE[lienAct.effetId];
                return (e && parseFrFloat(e.Tours)) || 2;
            };

            // Persistance de terrain : simple drapeau de carte (mod ou effet de base). La zone
            // qu'elle laisse derrière elle est construite après la résolution, à partir des
            // dégâts/états de la carte (voir declencherResolution).
            if (nomLower.includes("persistance")) {
                aPersistanceTerrain = true;
                effetPersistance = effetPersistance || effBase;
            }
            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").toLowerCase().includes("persistance")) {
                    aPersistanceTerrain = true;
                    effetPersistance = effetPersistance || modEff;
                }
            });

            // Repli : sa Valeur est le nombre de cases, son Pourcentage de base
            // la chance d'éviter chaque attaque d'opportunité (un seul cran,
            // plafonné par le Pourcentage max). Posé en modificateur d'une
            // attaque, l'attaque reste ; posé en effet de base, il n'est que ça.
            const lireRepli = (eff, n) => {
                const portee = Math.max(1, Math.round(parseFrFloat(eff.Valeur) || 3));
                let chance = (parseFrFloat(eff.Pourcent_Base) || 60) * (n || 1);
                const plafond = parseFrFloat(eff.Pourcent_Max);
                if (plafond > 0) chance = Math.min(chance, plafond);
                repliCarte = { portee: Math.max((repliCarte || {}).portee || 0, portee),
                               chance: Math.min(100, Math.max((repliCarte || {}).chance || 0, chance)) };
            };
            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").trim().toLowerCase() === "repli") lireRepli(modEff, m.count);
            });
            if (nomLower.trim() === "repli") {
                lireRepli(effBase, act.count);
                if (bloc) {
                    enregistrerPas(idxAction,{type:"repli",...repliCarte});
                    repliCarte = null;
                }
                return;
            }

            // Bond : pas une attaque/alteration, traité à part avant tout le reste de la carte.
            if (nomLower.includes("bond")) {
                porteeBond = Math.round(parseFrFloat(effBase.Valeur) * (act.count || 1)) || 2;
                if (bloc) enregistrerPas(idxAction,{type:"bond",portee:porteeBond});
                else { isBond = true; indexBond = idxAction; }
                return;
            }

            // LA DISTANCE A DEUX SOURCES, ET LE COMBAT N'EN LISAIT QU'UNE.
            //
            // La Forge, elle, en reconnaît deux (voir actionHasDistance,
            // competences.js) : « Distance » posée comme MOD sur une action, ou
            // « Distance » choisie comme EFFET DE BASE d'une action à part
            // entière. Les deux sont des façons normales de construire une
            // carte, et la Forge dessine la zone de la même manière dans les
            // deux cas.
            //
            // Ici, seule la première comptait. Une carte dont la portée vient
            // d'une action « Distance » repartait donc en combat avec une portée
            // de 1 — et une zone à portée 1 se colle au lanceur. C'est très
            // exactement « il ne prend pas en compte la distance mise sur la
            // capacité ».
            let isRanged = false;
            let rangeMax = 1;
            const porteeDe = (eff, count) => 1 + ((parseFrFloat(eff.Valeur) || 0) * (count || 1));

            if ((effBase.Nom || "") === "Distance") {
                isRanged = true;
                rangeMax = porteeDe(effBase, act.count);
            }
            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && modEff.Nom === "Distance") {
                    isRanged = true;
                    // Deux sources sur la même action : on garde la plus longue
                    // plutôt que d'écraser l'une par l'autre.
                    rangeMax = Math.max(rangeMax, porteeDe(modEff, m.count));
                }
            });

            // Illusion : pas une attaque/altération, pas de cible ennemie — un effet auto-centré
            // traité à part, comme le Bond, mais toujours résolu en DERNIER sur la carte (voir plus
            // bas). Sa portée de placement suit la portée normale de l'action (1 par défaut, plus
            // si un mod Distance est posé dessus).
            // Une Illusion posée en MOD sur une autre action compte aussi : un
            // leurre de plus, l'action qui la porte se joue normalement.
            // (v339) Nico : « enlève l'effet de combat Illusion ». Une ancienne carte
            // qui la porte se joue sans leurre : l'action Illusion ne fait plus rien,
            // et posée en mod, elle est ignorée.
            if (nomLower.includes("illusion")) return;

            // L'arme équipée peut transformer l'action en tir, et allonger sa
            // portée. Posé ICI, avant que isRanged et rangeMax ne servent :
            // attaques et altérations partent donc avec la bonne portée, et une
            // attaque devenue tir encaisse bien le malus au contact.
            ({ isRanged, rangeMax } = window.porteeAvecArme(lanceurCarte, isRanged, rangeMax,
                                                            dataCarte.Arme));

            // LA ZONE PORTE SA PROPRE DISTANCE. C'est l'action qui dessine la
            // zone qui dit à quelle distance on peut la poser — pas forcément
            // celle qui soigne ou qui frappe. Sur une carte où la Distance est
            // une action à part et le soin une autre, la zone n'avait aucune
            // portée à elle : elle héritait de celle du soin, c'est-à-dire une
            // case, et restait collée au lanceur.
            if (act.zoneHexes && act.zoneHexes.length > 0 && isRanged) {
                zoneEstADistance = true;
                zonePortee = Math.max(zonePortee, rangeMax);
            }
            if (isRanged) porteeDeLaCarte = Math.max(porteeDeLaCarte, rangeMax);

            // A. Détection Attaques, Soins & Purifications
            //
            // LA PURIFICATION ENLÈVE UN NOMBRE D'ÉTATS, À COUP SÛR. Le grimoire
            // la décrit ainsi (« Enlève un état aléatoire sur la cible ») : sa
            // Valeur est le nombre d'états retirés (1), sans pourcentage, pour
            // un coût fixe. Elle se lisait autrefois comme une CHANCE de tout
            // purger (Pourcent_Base) — avec la base actuelle, ce pourcentage
            // vaut 0 et la purification ne se serait plus jamais déclenchée.
            // Un Pourcent_Base encore renseigné reste lu comme une chance.
            let isPurification = false;
            let purifChance = 0;
            let purifNombre = 0;
            const lirePurification = (eff, n) => {
                isPurification = true;
                const pct = parseFrFloat(eff.Pourcent_Base) || 0;
                purifChance = Math.min(100, purifChance + (pct > 0 ? pct * n : 100));
                purifNombre += Math.max(1, Math.round(parseFrFloat(eff.Valeur) || 1)) * n;
            };

            if (nomLower.includes("purification")) lirePurification(effBase, act.count || 1);

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").toLowerCase().includes("purification")) {
                    lirePurification(modEff, m.count || 1);
                }
            });

            let isShield = nomLower.includes("bouclier");

            // Étalement (mod "DOT" / "Durée étalement dégâts") : la carte coûte moins de
            // fatigue (déjà géré par la Forge : divisée par la ristourne du grimoire, « Cout / 1.x »), mais ses dégâts — ou
            // ses soins — ne tombent plus d'un coup : ils sont DIVISÉS PAR LE NOMBRE DE TOURS
            // de l'étalement, une part à chaque fin de manche. 10 dégâts étalés sur 2 tours,
            // c'est 5 puis 5. Le nombre de tours est celui de l'effet (colonne Tours, 2), plus
            // les crans du bouton ⏳ posés dessus dans la Forge.
            let toursEtalement = 0;
            const estModEtalement = (nom) => {
                const n = (nom || "").toLowerCase().trim();
                return n === "dot" || n.includes("étalement") || n.includes("etalement");
            };
            const toursDe = (eff, crans) => Math.max(2, Math.round(parseFrFloat(eff.Tours) || 2) + Math.round(parseFrFloat(crans)));
            if (estModEtalement(effBase.Nom)) toursEtalement = Math.max(toursEtalement, toursDe(effBase, act.baseDuree));
            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && estModEtalement(modEff.Nom)) toursEtalement = Math.max(toursEtalement, toursDe(modEff, modsDuree[m.id]));
            });
            if (toursEtalement > 0 && (effBase.Nom === "Distance" || nomLower.includes("zone")
                    || listeMods.some(m => ((window.EFFETS_BDD_CACHE[m.id] || {}).Nom || "") === "Zone")
                    || (act.zoneHexes && act.zoneHexes.length > 0))) {
                toursEtalementDeLaCarte = Math.max(toursEtalementDeLaCarte, toursEtalement);
            }

            // Ténèbres (Nécromancien) : une attaque magique qui boit l'énergie.
            const estTenebres = typeof window.estEffetTenebres === "function" && window.estEffetTenebres(effBase.Nom);
            // Vampirisme (Vampire) : une attaque magique qui soigne son lanceur.
            const estVampirisme = typeof window.estEffetVampirisme === "function" && window.estEffetVampirisme(effBase.Nom);
            // LUMIÈRE (Chasseur de mages) : la chance que ce sort passe outre la
            // défense magique de sa cible — 15 % par cran, plafond du grimoire.
            let chanceLumiere = 0;
            const lireLumiere = (eff, n) => {
                if (!eff || !(eff.Nom || "").toLowerCase().startsWith("lumi")) return;
                chanceLumiere += (parseFrFloat(eff.Pourcent_Base) || 15) * (n || 1);
                const plafond = parseFrFloat(eff.Pourcent_Max) || 60;
                chanceLumiere = Math.min(chanceLumiere, plafond);
            };
            lireLumiere(effBase, act.count);
            listeMods.forEach(m => lireLumiere(window.EFFETS_BDD_CACHE[m.id], m.count));
            if (nomLower.includes("attaque") || estDistorsionNom(nomLower) || estTenebres || estVampirisme || nomLower.includes("soin") || nomLower.includes("guérison") || isPurification || isShield) {
                let isHeal = nomLower.includes("soin") || nomLower.includes("guérison") || isPurification || isShield;
                // Les dégâts et les SOINS s'étalent ; un bouclier ou une purification, non —
                // ce ne sont pas des montants qui tombent sur la vie. La division se fait sur le
                // montant FINAL (après résistances, ou après ce que la cible fait d'un soin),
                // pas ici : diviser la valeur brute gonflerait le total à l'arrondi.
                const etalementActif = toursEtalement > 0 && !isShield && !isPurification;

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                if (indexPremiereAttaque === -1) indexPremiereAttaque = idxAction;
                const typeRes = (nomLower.includes("magique") || estDistorsionNom(nomLower) || estTenebres || estVampirisme || isHeal)
                    ? "Magique" : "Physique";
                // Atout de l'Ondari : ses sorts magiques portent une case plus loin,
                // dès lors qu'un cran de Distance est posé dessus.
                // rangeMax porte déjà ce que l'arme apporte (window.porteeAvecArme,
                // plus haut) : il ne reste que l'atout de l'Ondari.
                const porteeReelle = rangeMax + window.bonusPorteeMagique(
                    lanceurCarte, typeRes === "Magique", isRanged);

                // LE BOUCLIER EST UN POURCENTAGE, PAS UN NOMBRE DE POINTS. Sa
                // « Valeur » dans le grimoire est la part des PV RESTANTS de la
                // cible qu'il couvre, par cran (« Créer un bouclier de X % des
                // pv restants »), plafonnée par son « Pourcentage max ». Le
                // moteur la lisait comme des points : 30 de bouclier, quelle
                // que soit la cible. Le calcul se fait à la résolution, sur les
                // PV de la cible à cet instant (moteur_pur.js).
                let pourcentPV = 0;
                if (isShield) {
                    pourcentPV = (parseFrFloat(effBase.Valeur) || 0) * (act.count || 1);
                    const plafond = parseFrFloat(effBase.Pourcent_Max);
                    if (plafond > 0) pourcentPV = Math.min(pourcentPV, plafond);
                }

                // LA SURPUISSANCE (app.js) : une technique de héros qui coûte 70
                // de fatigue ou plus frappe et soigne plus fort. Ni bouclier ni
                // purification. Posée ICI, sur la valeur de la carte, avant ce
                // que l'équipement y ajoute.
                const valeurDeLaCarte = nomLower.includes("purification")
                    ? 0 : (parseFrFloat(effBase.Valeur) || 0) * (act.count || 1);
                const surpuissanceClassique = (!isShield && !isPurification && !(lanceurCarte && lanceurCarte.estMonstre)
                                      && typeof window.multiplicateurSurpuissance === "function")
                    // Sa puissance d'avant l'étalement (v241) : un sort mis en
                    // DOT garde la surpuissance de ce qu'il pèse.
                    ? window.multiplicateurSurpuissance(typeof window.fatigueDeSurpuissance === "function"
                        ? window.fatigueDeSurpuissance(dataCarte, lanceurCarte) : dataCarte.Fatigue) : 1;
                // (v362) LE MAUDIT : ses attaques offensives n'ont pas la
                // surpuissance classique ; avec la Magie du sang (niveau 3),
                // ×1,2 — et la carte le marque (le cerveau lui prend ses PV).
                const atoutsMaudit = (lanceurCarte && typeof window.atoutRace === "function") ? (window.atoutRace(lanceurCarte) || {}) : {};
                const offensiveMaudit = !isHeal && !isShield && !isPurification && !!atoutsMaudit.sansSurpuissanceOffensive;
                const sangMaudit = offensiveMaudit && !!atoutsMaudit.magieDuSang && typeof window.carteAMagieDuSang === "function"
                                   && window.carteAMagieDuSang(dataCarte);
                const surpuissance = offensiveMaudit ? (sangMaudit ? (window.MULTIPLICATEUR_MAGIE_DU_SANG || 1.2) : 1) : surpuissanceClassique;

                attaquesExtraites.push({
                    nom: effBase.Nom,
                    typeRes: typeRes,
                    // La Valeur d'une Purification est un nombre d'états, pas
                    // des points de vie : elle ne soigne rien.
                    valeurBrute: surpuissance > 1 ? Math.round(valeurDeLaCarte * surpuissance) : valeurDeLaCarte,
                    ...(surpuissance > 1 ? { surpuissance } : {}),
                    pourcentPV: pourcentPV,
                    // Le Sorcier allonge TOUS ses sorts d'une case, même ceux
                    // de contact : un sort qui porte à deux cases se vise
                    // comme un tir (sans malus au contact, voir moteur_pur).
                    isRanged: isRanged || porteeReelle > 1,
                    rangeMax: porteeReelle,
                    isHeal: isHeal,
                    isShield: isShield,
                    purifChance: purifChance,
                    purifNombre: purifNombre,
                    estEtalement: etalementActif,
                    toursEtalement: etalementActif ? toursEtalement : 0,
                    // Ses dégâts vont à l'énergie d'abord (moteur_pur.js).
                    ...(estTenebres ? { versEnergie: true } : {}),
                    // La part de ce que la carte inflige qui soigne le lanceur.
                    ...(estVampirisme ? { vampirisme: window.PART_VAMPIRISME || 70 } : {}),
                    // LA DISTORSION MENTALE (v240, ex-Mots de pouvoir) frappe BRUT
                    // depuis la v260 (Nico) : ni armure, ni absorption, et la
                    // cible ne peut ni l'esquiver ni la parer (moteur_pur.js).
                    ...(estDistorsionNom(effBase.Nom) && !isHeal ? { distorsion: true, brut: true } : {}),
                    // Un sort de lumière : il ne vaut que sur des dégâts magiques.
                    ...(chanceLumiere > 0 && typeRes === "Magique" && !isHeal
                        ? { chanceLumiere: Math.min(100, chanceLumiere), iconeAveugle: ICONE_AVEUGLE } : {}),
                    // L'élément d'une Attaque Magique (Feu, Foudre, Glace) et
                    // l'état qui va avec : qui y résiste en prend 15 % (v260)
                    // de moins (chaineDeDegats, moteur_pur.js).
                    ...(elementAct && !isHeal ? { element: elementAct.id, etatElement: elementAct.etat } : {}),
                    ...(sangMaudit ? { magieDuSang: true } : {}),
                    cibles: []
                });
            }

            // B. Détection États Altérés
            let isStun = false;
            let stunChance = 0;
            let stunDuree = 0;

            if (estEtatEtourdi(effBase)) {
                isStun = true;
                stunChance += parseFrFloat(effBase.Pourcent_Base) * (act.count || 1);
                const bonus = parseFrFloat(act.baseDuree);
                const d = parseFrFloat(effBase.Tours) + bonus;
                if (d > stunDuree) stunDuree = d;
                console.log(`⏱️ Étourdi (effet de base ${effBase.Nom}) : Tours(${parseFrFloat(effBase.Tours)}) + ⏳Forge(${bonus}) = ${d}`);
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (!estEtatEtourdi(modEff)) return;

                isStun = true;
                const baseChance = parseFrFloat(modEff.Pourcent_Base) || parseFrFloat(modEff.Pourcent_Max);
                stunChance += baseChance * m.count;

                const bonus = parseFrFloat(modsDuree[m.id]);
                const d = parseFrFloat(modEff.Tours) + bonus;
                if (d > stunDuree) stunDuree = d;
                console.log(`⏱️ Étourdi (mod ${modEff.Nom}) : Tours(${parseFrFloat(modEff.Tours)}) + ⏳Forge(${bonus}) = ${d}`);
            });

            if (isStun) {
                if (stunDuree <= 0) stunDuree = 2; // Sécurité si la BDD n'a pas de durée
                console.log(`⚡ État Étourdi configuré : ${stunDuree} tours (chance ${stunChance}%).`);

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Étourdi",
                    icone: globalThis.IMAGES.url("img:ETOURDIT_2_j7w36h.png"),
                    desc: "-30% Esquive/Parade, 20% de chance d'échec d'attaque.",
                    chance: stunChance,
                    duree: stunDuree,
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: []
                });
            }

            // L'AVEUGLEMENT : un état comme l'Étourdi — chance par cran plafonnée
            // par le Pourcentage max du grimoire (70 %), durée = Tours + ⏳. Les
            // 4 cases de noir se tirent au moment où il prend (moteur_pur.js,
            // tirerDesCarte), pas ici.
            let aveugleChance = 0, aveugleDuree = 0, aveuglePlafond = 0, estAveuglement = false;
            const lireAveuglement = (eff, n, crans) => {
                estAveuglement = true;
                aveugleChance += (parseFrFloat(eff.Pourcent_Base) || 0) * (n || 1);
                aveuglePlafond = Math.max(aveuglePlafond, parseFrFloat(eff.Pourcent_Max) || 0);
                aveugleDuree = Math.max(aveugleDuree, (parseFrFloat(eff.Tours) || 2) + (parseFrFloat(crans) || 0));
            };
            if (nomLower.includes("aveugl")) lireAveuglement(effBase, act.count, act.baseDuree);
            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").toLowerCase().includes("aveugl")) lireAveuglement(modEff, m.count, modsDuree[m.id]);
            });
            if (estAveuglement) {
                if (aveuglePlafond > 0) aveugleChance = Math.min(aveugleChance, aveuglePlafond);
                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Aveuglé",
                    icone: ICONE_AVEUGLE,
                    desc: "4 cases autour de lui sont dans le noir : il ne peut y cibler personne (les zones y frappent quand même).",
                    chance: Math.min(100, aveugleChance),
                    duree: aveugleDuree || 2,
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: []
                });
            }

            // 🔻 NOUVEAU : DÉTECTION IMMOBILISATION 🔻
            // État persistant classique (comme Étourdi), mais durée FIXE de 2 tours : contrairement
            // à Étourdi, on ignore volontairement tout bonus de durée (act.baseDuree/modsDuree) —
            // la Forge masque de toute façon le bouton ⏳ pour cet effet, mais on se protège aussi
            // ici au cas où. Pas de cumul : la fusion par nom dans la boucle d'altérations (déjà en
            // place pour tous les états) prend simplement le max des deux durées, jamais l'addition.
            let isImmobilisation = false;
            let immobilisationChance = 0;

            if (nomLower.includes("immobil")) {
                isImmobilisation = true;
                immobilisationChance += (parseFrFloat(effBase.Pourcent_Base) || 0) * (act.count || 1);
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").toLowerCase().includes("immobil")) {
                    isImmobilisation = true;
                    immobilisationChance += (parseFrFloat(modEff.Pourcent_Base) || 0) * m.count;
                }
            });

            if (chanceOfferte("Immobilisation") > 0) {
                isImmobilisation = true;
                immobilisationChance += chanceOfferte("Immobilisation");
            }

            if (isImmobilisation) {
                immobilisationChance = Math.min(immobilisationChance, plafondDuGrimoire("immobil", 40)); // plafond du grimoire

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Immobilisation",
                    icone: globalThis.IMAGES.url("img:IMG_2076_vze0an.png"),
                    desc: "Ne peut plus se déplacer volontairement, gagne 20 fatigue par tour immobilisé.",
                    chance: immobilisationChance,
                    duree: 2, // Fixe, jamais modifiable par un bonus de durée
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: []
                });
            }

            // 🔻 NOUVEAU : DÉTECTION CONFUSION 🔻
            // État persistant classique (comme Étourdi), avec le même bonus de durée standard
            // (act.baseDuree/modsDuree, +1 par Durée+). Ici on ne fait que détecter l'effet et
            // calculer sa chance/durée : le jet "auto-cible / cible au hasard / dissipée" se joue
            // une seule fois pour toute la carte au moment de la résoudre (voir declencherResolution).
            let isConfusion = false;
            let confusionChance = 0;
            let confusionDuree = 0;

            if (estEtatConfusion(effBase)) {
                isConfusion = true;
                confusionChance += parseFrFloat(effBase.Pourcent_Base) * (act.count || 1);
                const bonus = parseFrFloat(act.baseDuree);
                const d = parseFrFloat(effBase.Tours) + bonus;
                if (d > confusionDuree) confusionDuree = d;
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (!estEtatConfusion(modEff)) return;

                isConfusion = true;
                const baseChance = parseFrFloat(modEff.Pourcent_Base) || parseFrFloat(modEff.Pourcent_Max);
                confusionChance += baseChance * m.count;

                const bonus = parseFrFloat(modsDuree[m.id]);
                const d = parseFrFloat(modEff.Tours) + bonus;
                if (d > confusionDuree) confusionDuree = d;
            });

            if (chanceOfferte("Confusion") > 0) {
                isConfusion = true;
                confusionChance += chanceOfferte("Confusion");
                confusionDuree = Math.max(confusionDuree, dureeOfferte());
            }

            if (isConfusion) {
                confusionChance = Math.min(confusionChance, plafondDuGrimoire("confus", 40)); // plafond du grimoire
                if (confusionDuree <= 0) confusionDuree = 2; // Sécurité si la BDD n'a pas de durée

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Confusion",
                    icone: globalThis.IMAGES.url("img:IMG_2078_mi79mz.png"),
                    desc: "À chaque technique, un jet sur 100 : 40% de s'attaquer lui-même ou un allié autour de lui, 20% de s'enfuir (comme la Peur), 20% de ne plus être confus, 20% rien.",
                    chance: confusionChance,
                    duree: confusionDuree,
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: []
                });
            }

            // LA PARALYSIE A ÉTÉ RETIRÉE DU JEU (demande de Nico). Elle bloquait
            // tout — mouvement ET technique — pendant quatre tours : trop long,
            // et un joueur privé de son tour n'a plus de jeu du tout. Son effet
            // a disparu de la base ; il n'y a donc plus rien à extraire ici.

            // 🔻 NOUVEAU : DÉTECTION EMPOISONNEMENT 🔻
            // Doit toujours accompagner une attaque à dégâts quelque part sur la carte (voir
            // verrouillage en Forge) : c'est cette attaque qui détermine le type de dégât du
            // poison, résolu plus tard dans jouerAnimationMoteur (via state.attaques[0]). Chance
            // cumulable comme les autres états (10%/action, cap 70%), durée fixe de 2 tours,
            // jamais prolongeable. Un seul tic, en fin de manche (cerveau_combat.js) : 10% de
            // l'énergie max et 8% des PV max en dégâts bruts, aucune défense.
            let isPoison = nomLower.includes("poison");
            let poisonChance = 0;
            if (isPoison) {
                poisonChance += (parseFrFloat(effBase.Pourcent_Base) || 0) * (act.count || 1);
            }
            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").toLowerCase().includes("poison")) {
                    isPoison = true;
                    poisonChance += (parseFrFloat(modEff.Pourcent_Base) || 0) * m.count;
                }
            });

            if (isPoison) {
                poisonChance = Math.min(poisonChance, plafondDuGrimoire("poison", 70)); // plafond du grimoire
                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Empoisonnement",
                    icone: globalThis.IMAGES.url("img:IMG_2083_pebnup.png"),
                    desc: "10% de l'énergie max et 8% des PV max en dégâts bruts (aucune défense), en fin de manche. Pas de cumul.",
                    chance: poisonChance,
                    duree: 2,
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: [],
                    estPoison: true,
                    estDot: true, // Bloque l'Étalement des dégâts : pas deux DoT sur la même cible
                    tickFait: false
                });
            }

            // 🔻 NOUVEAU : DÉTECTION BRÛLURE 🔻
            // État persistant classique (comme Étourdi/Confusion) : chance cumulable (10%/action,
            // cap 60%), durée de base 2 tours + bonus Durée+ normal (act.baseDuree/modsDuree).
            // Pas de dégâts propres : -50% sur les soins reçus tant que l'état est actif (voir la
            // branche SOINS de jouerAnimationMoteur).
            let isBrule = false;
            let bruleChance = 0;
            let bruleDuree = 0;

            if (nomLower.includes("brûl") || nomLower.includes("brul")) {
                isBrule = true;
                bruleChance += parseFrFloat(effBase.Pourcent_Base) * (act.count || 1);
                const bonus = parseFrFloat(act.baseDuree);
                const d = parseFrFloat(effBase.Tours) + bonus;
                if (d > bruleDuree) bruleDuree = d;
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                const modNomLower = (modEff && modEff.Nom || "").toLowerCase();
                if (!modEff || !(modNomLower.includes("brûl") || modNomLower.includes("brul"))) return;

                isBrule = true;
                const baseChance = parseFrFloat(modEff.Pourcent_Base) || parseFrFloat(modEff.Pourcent_Max);
                bruleChance += baseChance * m.count;

                const bonus = parseFrFloat(modsDuree[m.id]);
                const d = parseFrFloat(modEff.Tours) + bonus;
                if (d > bruleDuree) bruleDuree = d;
            });

            if (chanceOfferte("Brûlé") > 0) {
                isBrule = true;
                // (v474) Nico : « les 5 % d'effet d'un élément, quand on sélectionne un élément avec une attaque magique, c'est une
                // augmentation max » : ils s'ajoutent APRÈS le plafond du grimoire (le max monte d'autant), plus dedans.
                bruleDuree = Math.max(bruleDuree, dureeOfferte());
            }

            if (isBrule) {
                bruleChance = Math.min(100, Math.min(bruleChance, plafondDuGrimoire("brûl", 60)) + chanceOfferte("Brûlé")); // plafond du grimoire, puis l'élément (v474)
                if (bruleDuree <= 0) bruleDuree = 2; // Sécurité si la BDD n'a pas de durée

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Brûlé",
                    icone: globalThis.IMAGES.url("img:IMG_2087_q6chof.png"),
                    desc: "-50% de soins reçus, et 8% des PV max en dégâts magiques à chaque fin de manche (défense magique appliquée).",
                    chance: bruleChance,
                    bonusElement: chanceOfferte("Brûlé"),   // (v475) au-delà du grimoire : hors du multiplicateur de persistance
                    duree: bruleDuree,
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: []
                });
            }

            // 🔻 NOUVEAU : DÉTECTION GLACÉ 🔻
            // Même formule que Brûlé (10%/action, cap 60%, durée de base 2 tours + bonus Durée+).
            // Pas de dégâts propres : double le coût en fatigue du mouvement à pied tant que
            // l'état est actif (voir estGlace dans ajouterEtapeMouvement, mouvement.js).
            let isGlace = false;
            let glaceChance = 0;
            let glaceDuree = 0;

            if (nomLower.includes("glac")) {
                isGlace = true;
                glaceChance += parseFrFloat(effBase.Pourcent_Base) * (act.count || 1);
                const bonus = parseFrFloat(act.baseDuree);
                const d = parseFrFloat(effBase.Tours) + bonus;
                if (d > glaceDuree) glaceDuree = d;
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                const modNomLower = (modEff && modEff.Nom || "").toLowerCase();
                if (!modEff || !modNomLower.includes("glac")) return;

                isGlace = true;
                const baseChance = parseFrFloat(modEff.Pourcent_Base) || parseFrFloat(modEff.Pourcent_Max);
                glaceChance += baseChance * m.count;

                const bonus = parseFrFloat(modsDuree[m.id]);
                const d = parseFrFloat(modEff.Tours) + bonus;
                if (d > glaceDuree) glaceDuree = d;
            });

            if (chanceOfferte("Glacé") > 0) {
                isGlace = true;
                // (v474) l'élément : une augmentation max (après le plafond)
                glaceDuree = Math.max(glaceDuree, dureeOfferte());
            }

            if (isGlace) {
                glaceChance = Math.min(100, Math.min(glaceChance, plafondDuGrimoire("glac", 60)) + chanceOfferte("Glacé")); // plafond du grimoire, puis l'élément (v474)
                if (glaceDuree <= 0) glaceDuree = 2; // Sécurité si la BDD n'a pas de durée

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Glacé",
                    icone: globalThis.IMAGES.url("img:IMG_2089_isgcrs.png"),
                    desc: "Coût en fatigue du mouvement doublé, et 20% de dégâts physiques subis en plus.",
                    chance: glaceChance,
                    bonusElement: chanceOfferte("Glacé"),   // (v475) au-delà du grimoire : hors du multiplicateur de persistance
                    duree: glaceDuree,
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: []
                });
            }

            // LE SAIGNEMENT (tableau de Nico) : même formule que le Glacé —
            // chance par cran plafonnée par le Pourcentage max du grimoire (75 %),
            // durée de base 2 tours + ⏳. 8 % des PV max en dégâts physiques à
            // chaque fin de manche (cerveau_combat.js), et +2 de fatigue par case
            // de déplacement (coutDuPas, mouvement_pur.js).
            let saignChance = 0, saignDuree = 0, estSaignement = false;
            if (nomLower.includes("saign")) {
                estSaignement = true;
                saignChance += parseFrFloat(effBase.Pourcent_Base) * (act.count || 1);
                saignDuree = Math.max(saignDuree, parseFrFloat(effBase.Tours) + parseFrFloat(act.baseDuree));
            }
            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (!modEff || !(modEff.Nom || "").toLowerCase().includes("saign")) return;
                estSaignement = true;
                saignChance += (parseFrFloat(modEff.Pourcent_Base) || parseFrFloat(modEff.Pourcent_Max)) * m.count;
                saignDuree = Math.max(saignDuree, parseFrFloat(modEff.Tours) + parseFrFloat(modsDuree[m.id]));
            });
            if (estSaignement) {
                saignChance = Math.min(saignChance, plafondDuGrimoire("saign", 75));
                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Saignement",
                    icone: ICONE_SAIGNEMENT,
                    desc: "8% des PV max en dégâts physiques à chaque fin de manche (armure appliquée), et chaque case de déplacement coûte 2 de fatigue de plus.",
                    chance: saignChance,
                    duree: saignDuree > 0 ? saignDuree : 2,
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: []
                });
            }

            // 🔻 NOUVEAU : DÉTECTION ÉLECTRIFIÉ 🔻
            // v267 (Nico : « Électrifié = 15 % de chance d'être électrifié (max 75 %), on
            // retire la baisse d'initiative ») : 15 % par cran (REGLES_EFFETS_IMPOSEES,
            // app.js), plafond 75 %, durée de base 2 tours + bonus Durée+. L'état dure ses
            // tours ; la cible subit 20 % de dégâts magiques en plus (REGLES_ETATS).
            let isElectrifie = false;
            let electrifieChance = 0;
            let electrifieDuree = 0;

            if (nomLower.includes("électrif") || nomLower.includes("electrif")) {
                isElectrifie = true;
                electrifieChance += parseFrFloat(effBase.Pourcent_Base) * (act.count || 1);
                const bonus = parseFrFloat(act.baseDuree);
                const d = parseFrFloat(effBase.Tours) + bonus;
                if (d > electrifieDuree) electrifieDuree = d;
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                const modNomLower = (modEff && modEff.Nom || "").toLowerCase();
                if (!modEff || !(modNomLower.includes("électrif") || modNomLower.includes("electrif"))) return;

                isElectrifie = true;
                const baseChance = parseFrFloat(modEff.Pourcent_Base) || parseFrFloat(modEff.Pourcent_Max);
                electrifieChance += baseChance * m.count;

                const bonus = parseFrFloat(modsDuree[m.id]);
                const d = parseFrFloat(modEff.Tours) + bonus;
                if (d > electrifieDuree) electrifieDuree = d;
            });

            if (chanceOfferte("Électrifié") > 0) {
                isElectrifie = true;
                // (v474) l'élément : une augmentation max (après le plafond)
                electrifieDuree = Math.max(electrifieDuree, dureeOfferte());
            }

            if (isElectrifie) {
                electrifieChance = Math.min(100, Math.min(electrifieChance, plafondDuGrimoire("électri", 75)) + chanceOfferte("Électrifié")); // plafond du grimoire (75 %, v267), puis l'élément (v474)
                if (electrifieDuree <= 0) electrifieDuree = 2; // Sécurité si la BDD n'a pas de durée

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Électrifié",
                    icone: globalThis.IMAGES.url("img:IMG_2081_p5xenm.png"),
                    desc: "Subit 20% de dégâts magiques en plus tant qu'il dure.",
                    chance: electrifieChance,
                    bonusElement: chanceOfferte("Électrifié"),   // (v475) au-delà du grimoire : hors du multiplicateur de persistance
                    duree: electrifieDuree,
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: []
                });
            }

            // 🔻 NOUVEAU : DÉTECTION POUSSÉE 🔻
            // Chance de repousser la cible de 2 cases en ligne droite depuis le lanceur. Pas un état
            // persistant (aucune entrée dans Etats_Alteres) : résolue et animée à part dans
            // jouerAnimationMoteur / declencherPousseeCible, avec sa propre diffusion (comme le Bond)
            // pour que tous les joueurs voient le même résultat.
            let isPoussee = false;
            let pousseeChance = 0;

            if (nomLower.includes("pouss")) {
                isPoussee = true;
                pousseeChance += (parseFrFloat(effBase.Pourcent_Base) || 0) * (act.count || 1);
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").toLowerCase().includes("pouss")) {
                    isPoussee = true;
                    pousseeChance += (parseFrFloat(modEff.Pourcent_Base) || 0) * m.count;
                }
            });

            if (isPoussee) {
                // Plafond de chance : celui du grimoire (Pourcentage max), que la
                // Forge affiche aussi ; 50 % si la base n'en donne pas. La distance,
                // elle, reste de 2 cases quel que soit le nombre de points.
                const effPoussee = Object.values(window.EFFETS_BDD_CACHE || {})
                    .find(x => x && (x.Nom || "").toLowerCase().includes("pouss"));
                const plafondPoussee = effPoussee ? parseFrFloat(effPoussee.Pourcent_Max) : 0;
                pousseeChance = Math.min(pousseeChance, plafondPoussee > 0 ? Math.min(100, plafondPoussee) : 50);

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Poussée",
                    icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"),
                    desc: `${pousseeChance}% de chance de repousser la cible de 2 cases en ligne droite, `
                        + `dont 15% de la bousculer (-20% d'énergie).`,
                    chance: pousseeChance,
                    duree: 0, // Instantané : jamais ajouté à Etats_Alteres
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: [],
                    estPoussee: true
                });
            }

            // 🔻 NOUVEAU : DÉTECTION TRACTION 🔻
            // Chance de tirer la cible de 3 cases vers le lanceur (l'inverse de la Poussée). Porte
            // la portée NORMALE de la carte (1 par défaut, comme un contact), qui s'étend avec le
            // mod "Distance" tout à fait normalement — plus de portée fixe imposée, c'est au joueur
            // de la poser lui-même s'il veut tirer une cible de loin. Pas un état persistant :
            // résolue et diffusée à part comme la Poussée (même animation, sens inverse), voir
            // declencherTractionCible / jouerAnimationPoussee.
            let isTraction = false;
            let tractionChance = 0;
            // Le nombre de cases tirées : la Valeur du grimoire (3), jamais
            // multipliée par les crans — les crans n'achètent que la chance.
            let tractionCases = 0;
            // LES CRANS RESTENT COMPTÉS (Nico) : le joueur les répartit sur une
            // ou plusieurs cibles au ciblage — 3 crans, c'est 1 cible à 45 %,
            // 2 cibles à 30 et 15 %, ou 3 cibles à 15 %.
            let tractionCrans = 0, tractionParCran = 0;

            if (nomLower.includes("traction")) {
                isTraction = true;
                tractionChance += (parseFrFloat(effBase.Pourcent_Base) || 0) * (act.count || 1);
                tractionCases = Math.max(tractionCases, Math.round(parseFrFloat(effBase.Valeur)) || 3);
                tractionCrans += (act.count || 1);
                tractionParCran = tractionParCran || parseFrFloat(effBase.Pourcent_Base) || 0;
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").toLowerCase().includes("traction")) {
                    isTraction = true;
                    tractionChance += (parseFrFloat(modEff.Pourcent_Base) || 0) * m.count;
                    tractionCases = Math.max(tractionCases, Math.round(parseFrFloat(modEff.Valeur)) || 3);
                    tractionCrans += m.count;
                    tractionParCran = tractionParCran || parseFrFloat(modEff.Pourcent_Base) || 0;
                }
            });

            if (isTraction) {
                tractionChance = Math.min(tractionChance, plafondDuGrimoire("traction", 60)); // plafond du grimoire

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                indexTraction = idxAction;
                alterationsExtraites.push({
                    nom: "Traction",
                    icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"),
                    desc: `${tractionChance}% de chance de tirer la cible de ${tractionCases || 3} cases vers soi.`,
                    chance: tractionChance,
                    duree: 0, // Instantané : jamais ajouté à Etats_Alteres
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cases: tractionCases || 3,
                    crans: tractionCrans,
                    chanceParCran: tractionParCran,
                    plafond: plafondDuGrimoire("traction", 60),
                    cibles: [],
                    estTraction: true
                });
            }

            // 🔻 NOUVEAU : DÉTECTION PEUR 🔻
            // Chance de faire fuir la cible de 4 cases dans un sens aléatoire, en s'éloignant
            // toujours du lanceur (jamais de ligne droite imposée comme la Poussée). Pas un état
            // persistant. Déclenche les attaques d'opportunité de tous les ennemis quittés SAUF
            // celle du lanceur (c'est lui qui fait peur, il n'en profite pas d'un coup en plus).
            // Coûte de la fatigue à la cible (comme un déplacement normal), contrairement à
            // Poussée/Traction qui sont gratuites. Voir declencherPeurCible / jouerAnimationPeur.
            let isPeur = false;
            let peurChance = 0;

            if (nomLower.includes("peur")) {
                isPeur = true;
                peurChance += (parseFrFloat(effBase.Pourcent_Base) || 0) * (act.count || 1);
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").toLowerCase().includes("peur")) {
                    isPeur = true;
                    peurChance += (parseFrFloat(modEff.Pourcent_Base) || 0) * m.count;
                }
            });

            if (chanceOfferte("Peur") > 0) {
                isPeur = true;
                peurChance += chanceOfferte("Peur");
            }

            if (isPeur) {
                peurChance = Math.min(peurChance, plafondDuGrimoire("peur", 60)); // plafond du grimoire

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Peur",
                    icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"),
                    desc: `${peurChance}% de chance de faire fuir la cible de 4 cases.`,
                    chance: peurChance,
                    duree: 0, // Instantané : jamais ajouté à Etats_Alteres
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: [],
                    estPeur: true
                });
            }

            // 🔻 NOUVEAU : DÉTECTION PROVOCATION 🔻
            // État persistant classique (comme Étourdi/Immobilisation), durée fixe de 2 tours.
            // Oblige la cible à n'attaquer QUE le lanceur tant que l'état dure (lu par l'IA des
            // monstres dans choisirCible, ia_pure.js). L'idProvocateur est fixé UNE FOIS
            // ici, au moment où la carte est composée : c'est lui que l'IA compare à ses candidats.
            // (v675) Un monstre peut la lancer aussi : le héros provoqué suit la
            // même règle (provocateurDuCiblage, et le cerveau).
            let isProvocation = false;
            let provocationChance = 0;

            if (nomLower.includes("provocation")) {
                isProvocation = true;
                provocationChance += (parseFrFloat(effBase.Pourcent_Base) || 0) * (act.count || 1);
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").toLowerCase().includes("provocation")) {
                    isProvocation = true;
                    provocationChance += (parseFrFloat(modEff.Pourcent_Base) || 0) * m.count;
                }
            });

            if (isProvocation) {
                provocationChance = Math.min(provocationChance, plafondDuGrimoire("provoc", 40)); // plafond du grimoire

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Provocation",
                    icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"),
                    desc: "Ne peut viser que celui qui l'a provoqué tant que l'état dure.",
                    chance: provocationChance,
                    duree: 2, // Fixe, jamais modifiable par un bonus de durée
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    cibles: [],
                    idProvocateur: lanceurCarte.idPersonnage
                });
            }

            // 🔻 NOUVEAU : DÉTECTION ABSORPTION 🔻
            const DUREE_CONTRE_ABSORPTION = Number(window.DUREE_CONTRE_ABSORPTION) || 2;
            // (v431) Nico : « se guérit de 25 %, puis de 40 % au 2e cumul, des dégâts magiques
            // subis après réduction de la résistance magique ; 2 cumuls max ». Les crans
            // (effet de base et modificateurs) donnent la part : 1 → 25 %, 2 et plus → 40 %.
            const partCA = (crans) => (window.moteurPur && typeof window.moteurPur.partContreAbsorption === "function")
                ? window.moteurPur.partContreAbsorption(crans) : [25, 40][Math.min(2, Math.max(1, Math.round(crans) || 1)) - 1];
            let isAbsorption = false;
            let absorptionCrans = 0;

            if (nomLower.includes("absorption")) {
                isAbsorption = true;
                absorptionCrans += (act.count || 1);
            }

            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && (modEff.Nom || "").toLowerCase().includes("absorption")) {
                    isAbsorption = true;
                    absorptionCrans += m.count;
                }
            });

            if (isAbsorption) {
                const absorptionValeur = partCA(absorptionCrans);

                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Absorption",
                    icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"), // NOTE: Remplace par le lien d'une belle icône Cloudinary !
                    desc: `Soigne de ${absorptionValeur}% des dégâts magiques subis (après la résistance magique). Dure 2 tours.`,
                    chance: 100, // Toujours 100% d'application pour un buff
                    // (v467) Nico : « Absorption et Contre : préciser qu'ils durent 2 tours ; vérifie que ce soit bien le cas
                    // en vrai ». Ils ne duraient qu'une manche (celle où on les pose) : deux maintenant (DUREE_CONTRE_ABSORPTION).
                    duree: DUREE_CONTRE_ABSORPTION,
                    valeurAbs: absorptionValeur,
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    isHeal: true, // ✅ IMPORTANT : Permet de cibler un allié ou soi-même
                    cibles: []
                });
            }

            // CONTRE — le pendant physique de l'Absorption. Il n'existait nulle
            // part dans le moteur : une carte « Contre » ne faisait rien. Il
            // annule sa part des dégâts PHYSIQUES reçus, et renvoie 10 % de la
            // frappe à celui qui l'a portée (moteur_pur.js, chaineDeDegats).
            // (v431) « inflige 25 % puis 40 % à la deuxième obtention de Contre (2 cumuls max)
            // des dégâts physiques subis après réduction de l'armure » : plus rien d'annulé.
            let isContre = false;
            let contreCrans = 0;
            const estContre = (nom) => (nom || "").toLowerCase().trim() === "contre";
            if (estContre(effBase.Nom)) {
                isContre = true;
                contreCrans += (act.count || 1);
            }
            listeMods.forEach(m => {
                const modEff = window.EFFETS_BDD_CACHE[m.id];
                if (modEff && estContre(modEff.Nom)) {
                    isContre = true;
                    contreCrans += m.count;
                }
            });
            if (isContre) {
                const contreValeur = partCA(contreCrans);
                if (indexPremierAutreEffet === -1) indexPremierAutreEffet = idxAction;
                alterationsExtraites.push({
                    nom: "Contre",
                    icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"),
                    desc: `Renvoie ${contreValeur}% des dégâts physiques subis (après l'armure) à l'attaquant. Dure 2 tours.`,
                    chance: 100,
                    duree: DUREE_CONTRE_ABSORPTION,   // (v467) 2 manches
                    valeurContre: contreValeur,
                    isRanged: isRanged,
                    rangeMax: rangeMax,
                    isHeal: true,
                    // Sur soi seulement (v255 : « l'effet Contre ne peut être mis
                    // que pour soi-même ») — plus jamais sur un allié.
                    soiSeulement: true,
                    cibles: []
                });
            }
        };
        // Les deux attaques partagent leur visée et leur étalement, sans
        // dupliquer les états élémentaires ni les coûts dans la sauvegarde.
        const [iSource, iSuite] = dataCarte.Composants.typesPartages || [];
        const indices = bloc || dataCarte.Composants.typesPartages || [];
        const source = dataCarte.Composants.actions[indices[0]];
        dataCarte.Composants.actions.forEach((act, idxAction) => {
            if (source && indices.includes(idxAction) && idxAction !== indices[0]) {
                const mods = {...act.mods}, modsDuree = {...act.modsDuree};
                for (const [id,n] of Object.entries(source.mods || {})) {
                    const nom = window.EFFETS_BDD_CACHE[id]?.Nom || "";
                    if (!/^(Distance|Zone|DOT)$|[ée]talement/i.test(nom)) continue;
                    mods[id] = n;
                    if (source.modsDuree?.[id]) modsDuree[id] = source.modsDuree[id];
                }
                act = {...act, mods, modsDuree, zoneHexes:source.zoneHexes};
            }
            const avantA = attaquesExtraites.length, avantAlt = alterationsExtraites.length;
            // Une purification en modificateur sur une ancienne attaque ne
            // doit jamais transformer la frappe entière en soutien.
            const restants = {...act.mods};
            const protections = [];
            for (const [id,count] of Object.entries(restants)) {
                if (!/^(purification|bouclier(?: magique)?)$/i.test(window.EFFETS_BDD_CACHE[id]?.Nom || "")) continue;
                protections.push({...act,baseEffetId:id,count,mods:{},element:null});
                delete restants[id];
            }
            lireAction({...act,mods:restants}, idxAction);
            for (const protection of protections) lireAction(protection,idxAction);
            // (v475) La part du grimoire de chaque état, avant ce qui s'y ajoute
            // (élément, surpuissance…) : c'est elle que multiplie la persistance.
            alterationsExtraites.slice(avantAlt).forEach(alt => {
                if ((Number(alt.chance) || 0) > 0) alt.chanceGrimoire = Math.max(0, Number(alt.chance) - (Number(alt.bonusElement) || 0));
            });
            // (v429) LA SURPUISSANCE DES EFFETS : +5 points (70+) ou +8 (100+) sur
            // les chances des effets de l'action, une fois plafonnées au max du
            // grimoire — le max monte d'autant (100 au plus) — états, Poussée,
            // Traction, Lumière.
            if (surpEffets.bonus > 0) {
                alterationsExtraites.slice(avantAlt).forEach(alt => {
                    if ((Number(alt.chance) || 0) > 0) alt.chance = Math.min(100, Number(alt.chance) + surpEffets.bonus);
                    if (alt.estTraction) alt.bonusSurpuissance = surpEffets.bonus;
                });
                attaquesExtraites.slice(avantA).forEach(a => {
                    if ((Number(a.chanceLumiere) || 0) > 0) a.chanceLumiere = Math.min(100, Number(a.chanceLumiere) + surpEffets.bonus);
                });
            }
            const enZone = !!(act.zoneHexes && act.zoneHexes.length > 0);
            attaquesExtraites.slice(avantA).forEach(a => {
                a.enZone = enZone;
                if (idxAction === iSource || idxAction === iSuite) a.typesPartages = true;
                actionSource.set(a, idxAction);
            });
            alterationsExtraites.slice(avantAlt).forEach(a => { a.enZone = enZone; actionSource.set(a, idxAction); });
        });
        // (v429) Le Repli de la carte aussi : +5 / +8 par-dessus son max.
        if (surpEffets.bonus > 0 && repliCarte) repliCarte.chance = Math.min(100, repliCarte.chance + surpEffets.bonus);
    }

    // UN SORT À PLUSIEURS ÉLÉMENTS (Nico) : l'élément choisi pour l'Attaque
    // Magique, plus chaque état élémentaire que la carte pose aussi (une
    // Attaque de Feu qui glace et électrifie est Feu, Glace et Foudre). La
    // réduction d'un résistant se partage : −15 % × résistés ÷ éléments (v260)
    // (chaineDeDegats, moteur_pur.js). L'état offert de l'élément est toujours
    // parmi les altérations : l'élément choisi compte donc toujours.
    //
    // DEUX ATTAQUES MAGIQUES SUR LA CARTE (Feu puis Glace) : chacune garde son
    // élément. Un état qu'une AUTRE Attaque Magique de la carte pose (son état
    // offert, ou un cran monté sur elle) est à elle, pas à celle-ci ; un état
    // élémentaire posé par une action à part reste à toute la carte.
    const actionsCarte = ((dataCarte && dataCarte.Composants && dataCarte.Composants.actions) || []);
    const estAttaqueMagiqueDe = (idx) => {
        const act = actionsCarte[idx];
        const eff = act && window.EFFETS_BDD_CACHE && window.EFFETS_BDD_CACHE[act.baseEffetId];
        return !!(eff && typeof window.estAttaqueElementaire === "function" && window.estAttaqueElementaire(eff.Nom));
    };
    const estEtatElementaire = (nom) => (window.ELEMENTS_MAGIQUES || []).some(e => e.etat === nom);
    attaquesExtraites.forEach(a => {
        if (!a.etatElement) return;
        const source = actionSource.get(a);
        const etatsElementairesCarte = [...new Set(alterationsExtraites.filter(alt => {
            if (!estEtatElementaire(alt.nom)) return false;
            const autre = actionSource.get(alt);
            return autre === undefined || autre === source || !estAttaqueMagiqueDe(autre);
        }).map(alt => alt.nom))];
        a.etatsElements = [...new Set([a.etatElement, ...etatsElementairesCarte])];
        a.elements = a.etatsElements.map(etat => ((window.ELEMENTS_MAGIQUES || []).find(e => e.etat === etat) || {}).id).filter(Boolean);
    });

    // LA PERSISTANCE DE TERRAIN SE POSE COMME UNE ZONE (demande de Nico). Une
    // carte « 8 dégâts + Persistance » sans mod Zone visait une CRÉATURE, et la
    // nappe naissait sous elle : impossible de la poser sur une case vide. Elle
    // devient une zone d'UNE case : au contact, l'une des six cases voisines
    // (on tourne autour du lanceur, comme une zone de mêlée) ; avec de la
    // Distance, n'importe quelle case à portée. Ce qui s'y trouve est frappé,
    // et la nappe reste — créature ou pas. Tous les effets de la carte vont
    // dans cette case (enZone), un soin compris : c'est un remous qui soigne.
    // Les créatures, elles, gardent leur façon de viser (analyserCarteMonstre).
    if (aPersistanceTerrain && !isZone && !(persoLanceur && persoLanceur.estMonstre)) {
        isZone = true;
        zoneHexesBase = [{ q: 1, r: 0 }];
        attaquesExtraites.forEach(a => { a.enZone = true; });
        alterationsExtraites.forEach(a => { a.enZone = true; });
    }

    // (v427) Nico : « les dégâts lorsque le sort est lancé sur la cible […] et
    // lorsque la cible se déplace sur une case de la zone du sort, ou termine son
    // tour sur la zone, en % des dégâts fixés sur le sort (exemple : 40 %) ».
    // Les deux parts voyagent sur chaque attaque qui frappe, jusqu'au cerveau :
    // partLancement (chaineDeDegats) et partZone (creerZonePure), moteur_pur.js.
    // À 100 % (réglage absent), rien n'est posé : la carte reste celle d'avant.
    // Créatures comprises : elles passent par cette même extraction.
    // (v475) LE MULTIPLICATEUR DE PERSISTANCE DES ÉTATS : la part du grimoire
    // de chaque état est multipliée (au lancement, et dans la zone), puis ce qui
    // s'y ajoutait revient par-dessus. La zone retient son écart avec le
    // lancement (ecartZone) : les bonus de talent posés plus tard
    // (enrichissement du lanceur) s'ajoutent aux deux (creerZonePure).
    if (aPersistanceTerrain) {
        alterationsExtraites.forEach(alt => {
            if (alt.chanceGrimoire === undefined) return;
            const mult = window.multiplicateursPersistanceEtat(window.effetGrimoireDeLEtat(alt.nom));
            if (mult.lancement === 1 && mult.zone === 1) return;
            const bonus = Math.max(0, (Number(alt.chance) || 0) - alt.chanceGrimoire);
            const c = window.chancesEtatAvecPersistance(alt.chanceGrimoire, bonus, mult);
            alt.chance = c.lancement;
            alt.ecartZone = Math.round(alt.chanceGrimoire * mult.lancement) - Math.round(alt.chanceGrimoire * mult.zone);
        });
    }
    if (aPersistanceTerrain) {
        const parts = window.reglagesPersistance(effetPersistance);
        attaquesExtraites.forEach(a => {
            if (a.isHeal || a.isShield || a.purifChance > 0) return;
            if (parts.lancement !== 100) a.partLancement = parts.lancement;
            if (parts.zone !== 100) a.partZone = parts.zone;
        });
    }

    // Bond : résolu à part (choix de la case, animation). On respecte l'ordre de la carte :
    // si le Bond est avant le premier autre effet (ou qu'il n'y a rien d'autre), il se joue
    // maintenant ; s'il est après une attaque/altération, on le reporte après leur résolution
    // (voir declencherResolutionAvecBondEventuel plus bas). Dans tous les cas la carte reste
    // consommée, saut annulé ou pas.
    // L'étalement posé sur la Distance ou la Zone gagne tous les dégâts et soins
    // de la carte (jamais un bouclier, une purification, ni un état).
    if (toursEtalementDeLaCarte > 0) {
        attaquesExtraites.forEach(a => {
            if (a.isShield || a.purifChance > 0) return;
            a.estEtalement = true;
            a.toursEtalement = Math.max(a.toursEtalement || 0, toursEtalementDeLaCarte);
        });
    }

    // LA TRICHE DES SORTS DES CRÉATURES (app.js, v241) : une fois la carte
    // lue, ses chances d'ÉTAT valent 20 % de plus (au-delà du plafond du
    // grimoire, jamais au-delà de 100). Ses dégâts, ses soins et ses boucliers
    // restent ceux de la carte (Nico, v253 : « 20 % uniquement sur leurs effets
    // d'état, style Glacé, Peur… pas les dégâts ni les soins »). Sa fatigue,
    // elle, reste celle de sa création.
    const tricheSorts = typeof window.multiplicateurSortsMonstre === "function"
        ? window.multiplicateurSortsMonstre(persoLanceur) : 1;
    if (tricheSorts !== 1) {
        alterationsExtraites.forEach(alt => {
            if ((Number(alt.chance) || 0) > 0) alt.chance = Math.min(100, Math.round(alt.chance * tricheSorts));
            if (alt.ecartZone) alt.ecartZone = Math.round(alt.ecartZone * tricheSorts);   // (v475)
        });
    }

    if (carteQuiFrappe({attaques:attaquesExtraites})) {
        for (const alt of alterationsExtraites) {
            if (alt.nom === "Absorption" || alt.nom === "Contre") alt.soiSeulement = true;
        }
    }
    if (bloc?.length) {
        const cibles = [...attaquesExtraites,...alterationsExtraites].filter(e=>!e.soiSeulement);
        const portee = Math.max(1,...cibles.map(e=>Number(e.rangeMax)||1));
        for (const e of cibles) { e.rangeMax=portee; if (portee>1) e.isRanged=true; }
    }
    const idLanceurBond = (persoLanceur || {}).idPersonnage;
    const bondEnPremier = isBond && (indexPremierAutreEffet === -1 || indexBond < indexPremierAutreEffet);
    const bondApresLeReste = isBond && !bondEnPremier;

    // EXTRAIRE NE DOIT JAMAIS OUVRIR UN CIBLAGE. `{ extraire: true }` sert à
    // regime_cerveau.js (preparerLesCartes) pour lire la STRUCTURE d'une
    // carte de créature à l'avance, en arrière-plan, bien avant que ce soit
    // son tour — jamais pour la jouer. resoudreBondInteractif, lui, assombrit
    // l'écran et ATTEND UN CLIC : appelé ici, il attendait un clic qui ne
    // viendrait jamais, et `preparerLesCartes` (une boucle `for…await`)
    // restait pendue dessus pour de bon — non seulement cette créature ne
    // recevait jamais sa carte, mais AUCUNE créature suivante dans la liste
    // n'en recevait une non plus, le tour entier suivant restant bloqué. Un
    // Bond en tête de carte est un cas parmi d'autres, comme une Paralysie ou
    // une technique sans effet : « pas de carte jouable ce tour-ci », pas un
    // blocage pour tout le monde.
    const trajet = extraireSeulement ? [] : await choisirTrajetCarte(idLanceurBond,avant,null);
    let arriveeBond = trajet.at(-1)?.vers || null;
    if (bondEnPremier) {
        if (extraireSeulement) return null;
        const saut = await window.resoudreBondInteractif(idLanceurBond, porteeBond);
        if (saut && typeof saut === "object" && saut.q !== undefined) arriveeBond = { q: saut.q, r: saut.r };
    }

    if (attaquesExtraites.length === 0 && alterationsExtraites.length === 0) {
        if (extraireSeulement) return null;   // rien à frapper : pas de carte
        // Un Repli seul sur la carte : on choisit quand même où se replier.
        let repliSeul = null;
        if (repliCarte) {
            const vers = await window.choisirCaseRepli(idLanceurBond, repliCarte.portee, arriveeBond);
            if (vers) repliSeul = { ...repliCarte, vers };
        }
        if (apres.length) trajet.push(...await choisirTrajetCarte(idLanceurBond,apres,arriveeBond));
        window.validerCarteCombat(idCarte, undefined, trajet.length ? {trajet} : repliSeul ? { repli: repliSeul } : undefined);
        return;
    }

    // La phase de l'attaque dicte la portée et le placement de la zone : sur une
    // carte qui frappe ET soigne, c'est l'attaque qui se vise d'abord.
    const enDeuxTemps = window.soutienADiffere({ attaques: attaquesExtraites,
                                                 alterations: alterationsExtraites, isZone });
    const configSort = enDeuxTemps
        ? (attaquesExtraites.find(e => !e.isHeal) || alterationsExtraites.find(e => !e.isHeal))
        : (attaquesExtraites.find(e => !soinAuLanceur({ attaques: attaquesExtraites }, e)) || alterationsExtraites[0]);   // (v558) le soin au lanceur ne dicte pas la visée

    // La portée de la zone l'emporte sur celle de l'effet, quand elle est plus
    // longue. Pour une carte de zone, `rangeMax` ne sert QU'au placement — la
    // résolution ignore la portée (voir « if (!action.isZone && dist >
    // attaque.rangeMax) » dans jouerAnimationMoteur) —, donc la reporter ici ne
    // change rien d'autre que l'endroit où la zone peut se poser.
    //  Et si AUCUNE action portant la zone n'est à distance, mais qu'une autre
    //  action de la carte l'est, c'est la carte qui gagne : c'est ce que le
    //  joueur lit dessus, et c'est ce que l'aperçu lui montre.
    if (isZone && configSort && (zoneEstADistance || porteeDeLaCarte > 1)) {
        configSort.isRanged = true;
        configSort.rangeMax = Math.max(parseInt(configSort.rangeMax) || 1,
                                       zonePortee, porteeDeLaCarte);
    }

    if (isZone && configSort && configSort.isRanged) {
        let sumQ = 0, sumR = 0;
        zoneHexesBase.forEach(h => { sumQ += h.q; sumR += h.r; });
        let avgQ = sumQ / zoneHexesBase.length;
        let avgR = sumR / zoneHexesBase.length;
        
        let s = -avgQ - avgR;
        let rq = Math.round(avgQ), rr = Math.round(avgR), rs = Math.round(s);
        let qDiff = Math.abs(rq - avgQ), rDiff = Math.abs(rr - avgR), sDiff = Math.abs(rs - s);
        if (qDiff > rDiff && qDiff > sDiff) rq = -rr - rs;
        else if (rDiff > sDiff) rr = -rq - rs;
        
        zoneHexesBase = zoneHexesBase.map(h => ({ q: h.q - rq, r: h.r - rr }));
    }

    // Après un Bond en tête de carte, le sort part de la case d'arrivée.
    const tkLanceur = arriveeBond || window.TOKENS_VTT_DATA[(persoLanceur || {}).idPersonnage] || { q: 0, r: 0 };

    // Traction impose sa propre portée (3, ligne de vue dégagée) à toute la carte, même si
    // l'attaque qui l'accompagne est en mêlée : comme les deux visent obligatoirement la même
    // cible unique, la portée effective de ciblage doit être au moins celle de Traction.
    const tractionAlt = alterationsExtraites.find(a => a.estTraction);
    // Si Traction est écrite avant la première attaque sur la carte, elle se résout AVANT elle
    // (on tire la cible, PUIS on la frappe) : le drapeau voyage sur l'altération elle-même
    // jusqu'au cerveau (resoudreCarte, moteur_pur.js), qui la joue en tête.
    const tractionAvantAttaque = !!tractionAlt && (indexPremiereAttaque === -1 || indexTraction < indexPremiereAttaque);
    if (tractionAvantAttaque) {
        tractionAlt.avantAttaque = true;
        // Carte à cible unique : le coup qui suit n'atteint que si la cible a
        // bien été ramenée à sa portée. Une zone, elle, frappe son emprise.
        if (!isZone) tractionAlt.coupAPortee = true;
    }
    // LA PORTÉE DE CIBLAGE. Traction en tête : on vise aussi loin qu'elle tire
    // (3 cases), même sans Distance — c'est tout l'intérêt de tirer avant de
    // frapper (demande de Nico : « traction est censée la tracter »). Traction
    // après l'attaque : la portée reste celle de l'attaque, sinon un coup de
    // contact partirait à trois cases.
    const porteeMinTraction = !tractionAlt ? 0
        : tractionAvantAttaque ? Math.max(tractionAlt.rangeMax || 1, tractionAlt.cases || 3)
        : (tractionAlt.rangeMax || 1);

    const carteConstruite = {
        actif: true,
        idCarte: idCarte,
        // LA CATÉGORIE D'ARME DE LA CARTE VOYAGE AVEC ELLE, pour la même raison
        // que son coût : au moment de la résolution, il n'y a plus de dataCarte
        // sous la main, et c'est pourtant là que l'équipement enrichit la carte.
        // Sans elle, une technique « Sans arme / Arme rp » reprendrait les
        // dégâts de l'épée qu'elle n'utilise pas (voir objets.js).
        armeDeLaCarte: dataCarte.Arme || "",
        // LE COÛT DE LA CARTE VOYAGE AVEC LA CARTE, et c'est tout le correctif.
        //
        // Il était lu dans window.COUT_COMPETENCE_SELECTIONNEE, une globale que
        // pose le clic sur la bannière d'une carte. Ça tenait tant que le
        // ciblage démarrait par « Appliquer », posé SUR la carte qu'on venait
        // de cliquer : les deux gestes se suivaient. Depuis que la carte part
        // du bouton fin de tour, en pleine résolution, il s'écoule toute une
        // phase de préparation entre les deux — et finDeTourCombat remet cette
        // globale à zéro à chaque tour clos. Le cerveau recevait donc
        // `coutFatigue: 0` et l'énergie ne descendait plus jamais.
        //
        // La fiche de la carte est là, à portée de main, depuis le début de
        // cette fonction. On la lit.
        coutFatigue: window.coutFatigueCarte(dataCarte, persoLanceur),
        // QUI LANCE, retenu au moment où le ciblage s'ouvre. Tout le moteur le
        // relit ensuite par lanceurDuCiblage : les anneaux, les portées, les
        // cibles, la résolution. Sans ce champ, chacun retombait sur le panneau
        // gauche — le combattant qu'on REGARDE — et un clic sur le portrait
        // d'un ennemi déplaçait l'origine du sort sur lui.
        idLanceur: (persoLanceur || {}).idPersonnage || null,
        // La case d'où part le sort quand un Bond vient de la changer
        // (null sinon : on lit alors le pion). Voir positionCiblage.
        origineLanceur: arriveeBond,
        trajet, apres,
        attaques: attaquesExtraites,
        alterations: alterationsExtraites,
        cibleUnique: null,
        isZone: isZone,
        zoneHexesBase: zoneHexesBase,
        zoneCenterHex: isZone && configSort && !configSort.isRanged ? {q: tkLanceur.q, r: tkLanceur.r} : null,
        zoneRotationStep: 0,
        initialTwistAngle: 0,
        initialZoneStep: 0,
        bondApresAttaque: bondApresLeReste ? { idLanceur: idLanceurBond, portee: porteeBond } : null,
        bondChoisi: null,
        porteeMinTraction: porteeMinTraction,
        tractionAvantAttaque: tractionAvantAttaque,
        repartitionTraction: {},
        ordreTraction: [],
        // { portee, chance } si la carte porte un Repli ; la case, elle, est
        // choisie au moment de résoudre (repliChoisi).
        repli: repliCarte,
        repliChoisi: null,
        persistanceTerrain: aPersistanceTerrain,
        // Une technique de classe (l'Assaut mortel) part au cerveau par sa
        // propre demande, pas comme une carte (validerZoneAoE).
        techniqueClasse: dataCarte.techniqueClasse || null,
        zoneHexesFinaux: null,
        // Attaque ET soutien sur la même carte : deux phases de ciblage.
        phaseCiblage: "offensive",
        soutienDiffere: false
    };
    carteConstruite.soutienDiffere = window.soutienADiffere(carteConstruite);

    // ICI, ET NULLE PART AILLEURS. La carte est lue, ses effets sont extraits,
    // et rien n'a encore touché l'écran. C'est exactement ce que le cerveau
    // demande : la carte, sans le ciblage.
    if (extraireSeulement) return carteConstruite;

    // LE VOLET S'EFFACE DEVANT LE CIBLAGE. On va viser sur le plateau : la
    // lanière remonte d'elle-même, et le clic suivant sur la carte est un clic
    // de cible, pas une fermeture de volet.
    if (typeof window.fermerVoletCompetences === "function") window.fermerVoletCompetences();

    window.ETAT_CIBLAGE = carteConstruite;

    // LES PIONS SE REDESSINENT : c'est ce qui fait apparaître la croix rouge
    // sous le lanceur (combat.js, appliquerTokensVTT). Elle ne naît pas toute
    // seule — les pions ne se refont qu'à la demande.
    if (typeof window.appliquerTokensVTT === "function" && window.TOKENS_VTT_DATA) {
        window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
    }

    if (configSort) window.surlignerEffetCarteActif(configSort.nom);

    if (isZone) {
        const estPC = window.matchMedia("(hover: hover)").matches;

        // (v393) Plus de boîte « Valider la Zone » en haut de l'écran : la coche verte sous
        // le pion du lanceur valide (majCocheZone), sa croix rouge annule.
        const bulleZone = document.getElementById("bulle-validation-zone");
        if (bulleZone) bulleZone.remove();

        let msgZone = document.getElementById("msg-zone-ciblage");
        if (!msgZone) {
            msgZone = document.createElement("div");
            msgZone.id = "msg-zone-ciblage";
            msgZone.style.cssText = "position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 1000; font-family: 'Cinzel', serif; font-size: 18px; color: #ff4c4c; font-weight: bold; text-shadow: 1px 1px 3px black, 0 0 10px #ffaa00; background: rgba(0,0,0,0.8); padding: 10px 20px; border-radius: 12px; pointer-events: none;";
            document.getElementById("conteneur-plateau-vtt").appendChild(msgZone);
        }
        if (estPC) {
            msgZone.innerText = (configSort && configSort.isRanged)
                ? "Déplacez la souris pour viser. Molette pour pivoter. Clic pour valider."
                : "Molette pour pivoter la zone. Clic n'importe où pour valider.";
        } else {
            msgZone.innerText = (configSort && configSort.isRanged)
                ? "Placez la zone (1 doigt). Pivotez la zone (2 doigts)."
                : "Faites pivoter la zone (Rotation à 2 doigts).";
        }

        // Zone à distance : on montre noir sur blanc où elle peut se poser. Sans ça
        // le joueur tâtonne, et la zone disparaît dès qu'il sort de la portée ou
        // de la ligne de vue sans qu'il sache pourquoi.
        if (configSort && configSort.isRanged) {
            const posables = window.casesPosablesZone(idLanceurBond, configSort);
            if (posables.length > 0) window.assombrirCasesJouables("svg-zone-assombrissement", posables);
        }

        window.addEventListener("mousemove", window.VTT_CIBLAGE_MOUSEMOVE, {capture: true});
        window.addEventListener("wheel", window.VTT_CIBLAGE_WHEEL, {passive: false, capture: true});
        window.addEventListener("click", window.VTT_CIBLAGE_CLICK, {capture: true});
        window.addEventListener("touchstart", window.VTT_CIBLAGE_TOUCHSTART, {capture: true, passive: false});
        window.addEventListener("touchmove", window.VTT_CIBLAGE_TOUCHMOVE, {capture: true, passive: false});

    } else {
        window.poserBoutonsCibleUnique(idCarte);
    }

    // Le ciblage est ouvert : le bouton fin de tour passe en « fin de tour » —
    // la seule chose qu'il propose encore est de renoncer à la carte.
    if (typeof window.actualiserBoutonFinTour === "function") window.actualiserBoutonFinTour();
    window.actualiserVisuelCiblage();
};

// RÉSOUDRE et ANNULER, posés dans la barre de résolution : le ciblage d'une cible
// unique les ouvre, et la phase du soin (voir passerAuCiblageDuSoutien) aussi —
// même quand l'attaque, elle, s'est visée en zone et ne les avait pas posés.
window.poserBoutonsCibleUnique = function(idCarte) {
    // (v367, Nico : « quand on fait la compétence pour la lancer, en bas il y a un
    // encart Résoudre, faut le virer : on sélectionne la cible, on valide, et ça
    // lance la compétence ») : plus de barre RÉSOUDRE / ANNULER. La cible choisie
    // porte sa bulle ✔ (actualiserVisuelCiblage), le lanceur sa croix ✖ (combat.js).
    const barre = document.getElementById("barre-ciblage-resolution");
    if (barre) barre.remove();
};

// LA SECONDE PHASE : LE SOUTIEN SE VISE À PART. Appelée juste avant de
// résoudre ; si la carte porte un soin (ou un bouclier, une absorption) resté
// sans cible pendant l'attaque, on démonte le ciblage de l'attaque — zone
// comprise — et on ouvre celui du soin : soi-même ou un allié. Le lanceur est
// présélectionné (un tap sur ✔ se soigne soi-même), un tap sur un allié
// change la cible. Rend `true` si la phase s'est ouverte : la résolution
// attend alors le prochain ✔.
window.passerAuCiblageDuSoutien = function() {
    const state = window.ETAT_CIBLAGE;
    if (!state || !state.actif || !state.soutienDiffere || state.phaseCiblage === "soutien") return false;

    state.phaseCiblage = "soutien";
    state.cibleUnique = null;

    // Le ciblage de zone s'efface : son dessin, son voile, son message, ses
    // écoutes. Ce qui a été touché par la zone, lui, reste retenu.
    if (state.isZone) {
        const svgZone = document.getElementById("svg-zone-ciblage");
        if (svgZone) svgZone.remove();
        window.retirerAssombrissement("svg-zone-assombrissement");
        const msgZone = document.getElementById("msg-zone-ciblage");
        if (msgZone) msgZone.remove();
        const bulleZone = document.getElementById("bulle-validation-zone");
        if (bulleZone) bulleZone.style.display = "none";
        document.querySelectorAll(".coche-valider-zone").forEach(el => el.remove());
        window.removeEventListener("mousemove", window.VTT_CIBLAGE_MOUSEMOVE, {capture: true});
        window.removeEventListener("wheel", window.VTT_CIBLAGE_WHEEL, {capture: true});
        window.removeEventListener("click", window.VTT_CIBLAGE_CLICK, {capture: true});
        window.removeEventListener("touchstart", window.VTT_CIBLAGE_TOUCHSTART, {capture: true, passive: false});
        window.removeEventListener("touchmove", window.VTT_CIBLAGE_TOUCHMOVE, {capture: true, passive: false});
    }
    document.querySelectorAll(".anneau-ciblage, .bulle-validation-cible, .jauge-cible-ciblage").forEach(el => el.remove());

    window.poserBoutonsCibleUnique(state.idCarte);
    const config = window.configCiblage(state);
    if (config) window.surlignerEffetCarteActif(config.nom);

    const hote = document.getElementById("conteneur-plateau-vtt");
    if (hote) {
        let msg = document.getElementById("msg-ciblage-soutien");
        if (!msg) {
            msg = document.createElement("div");
            msg.id = "msg-ciblage-soutien";
            msg.style.cssText = "position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 1000; font-family: 'Cinzel', serif; font-size: 18px; color: #7bd66a; font-weight: bold; text-shadow: 1px 1px 3px black, 0 0 10px #1b6e3a; background: rgba(0,0,0,0.8); padding: 10px 20px; border-radius: 12px; pointer-events: none; text-align: center;";
            hote.appendChild(msg);
        }
        msg.innerText = "Qui reçoit le soin ? Toi-même ou un allié.";
    }

    // Le lanceur d'abord : c'est le cas le plus courant, un seul tap le confirme.
    const idLanceur = state.idLanceur || window.lanceurDuCiblage();
    if (idLanceur) {
        state.cibleUnique = idLanceur;
        const phase = window.effetsDeLaPhase(state);
        phase.attaques.forEach(a => a.cibles = [idLanceur]);
        phase.alterations.forEach(alt => alt.cibles = [idLanceur]);
    }
    if (typeof window.actualiserBoutonFinTour === "function") window.actualiserBoutonFinTour();
    window.actualiserVisuelCiblage();
    return true;
};

window.validerZoneAoE = function() {
    const state = window.ETAT_CIBLAGE;
    if (!state || !state.actif || !state.isZone) return;
    if (!state.zoneCenterHex) return alert("Zone invalide (hors de portée ou obstruée).");
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();

    const finalHexes = state.zoneHexesBase.map(h => {
        const rot = rotateHex(h, state.zoneRotationStep);
        return { q: state.zoneCenterHex.q + rot.q, r: state.zoneCenterHex.r + rot.r };
    });

    // Mémorisé pour la Persistance de terrain : c'est exactement l'emprise que gardera la zone
    // résiduelle, sans avoir à refaire le calcul de rotation ailleurs.
    state.zoneHexesFinaux = finalHexes;

    const idLanceur = window.lanceurDuCiblage();
    const configSort = window.configCiblage(state);
    const lanceurData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idLanceur);
    const phase = window.effetsDeLaPhase(state);

    // Une Illusion encaisse les dégâts (même en zone) mais reste insensible à tout le reste.
    const carteEstAttaqueSimple = !!configSort && !configSort.isHeal && !configSort.isShield
        && phase.alterations.length === 0 && phase.attaques.every(a => !a.isHeal);

    // DEUX LISTES, UNE PAR SORTE D'EFFET. Ce qui frappe touche tout ce que la
    // zone couvre, sauf le lanceur ; ce qui soutient (soin, bouclier,
    // absorption) ne touche que son camp, lanceur compris. Une zone qui frappe
    // ET soigne blesse donc les ennemis et soigne les alliés — elle ne soigne
    // plus jamais un ennemi parce que l'attaque passait en premier.
    const touchesFrappe = [], touchesSoutien = [];
    for (let idToken in window.TOKENS_VTT_DATA) {
        const cibleData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idToken);
        if (!cibleData || cibleData.statut === "Mort") continue;
        // UN COMBATTANT À TERRE N'EST PLUS SUR LE PLATEAU. Son pion n'est plus
        // dessiné, mais sa case reste dans les Tokens : une zone posée dessus
        // le ramassait quand même, et le cerveau refusait toute la carte
        // (« n'est pas un ennemi valable » — l'Assaut mortel planté).
        if (typeof window.estCombattantMort === "function" && window.estCombattantMort(idToken)) continue;

        const tk = window.positionCiblage(idToken);
        if (!tk || !finalHexes.some(h => h.q === tk.q && h.r === tk.r)) continue;

        if (cibleData.camp === lanceurData.camp && !cibleData.estIllusion) touchesSoutien.push(idToken);
        if (idToken !== idLanceur && (!cibleData.estIllusion || carteEstAttaqueSimple)) touchesFrappe.push(idToken);
    }

    // (v675) PROVOQUÉ : la zone ne part que si elle touche le provocateur.
    const provocateur = window.provocateurDuCiblage();
    if (provocateur && !touchesFrappe.includes(provocateur.idPersonnage)) {
        window.afficherMessageFlottantHex(state.zoneCenterHex.q, state.zoneCenterHex.r,
            `Provoqué : ${nomDuCombattant(provocateur)} doit être dans la zone !`, "#ff4c4c");
        return;
    }

    // LES MURS DE TERRE de la zone prennent ses coups (pas ses soins).
    Object.values(window.MURS_TERRE || {}).forEach(m => {
        if (finalHexes.some(h => h.q === m.q && h.r === m.r)) touchesFrappe.push(m.id);
    });

    // L'ASSAUT MORTEL ne frappe que les ennemis de sa zone, et part au cerveau
    // comme technique de classe : il fabrique l'attaque à partir des cibles.
    if (state.techniqueClasse === "CLASSE_ASSAUT_MORTEL") {
        const ennemis = touchesFrappe.filter(id => {
            const p = (window.PERSOS_PARTIE || []).find(x => x.idPersonnage === id);
            return p && !p.estIllusion && p.camp !== lanceurData.camp;
        });
        if (ennemis.length === 0) return alert("Aucun ennemi dans la zone de l'Assaut mortel : tournez-la vers eux.");
        const idCarte = state.idCarte;
        window.nettoyerCiblage();
        if (window.regimeDemande && typeof window.regimeDemande.techniqueClasse === "function") {
            window.regimeDemande.techniqueClasse(idLanceur, idCarte, null, ennemis);
        }
        return;
    }

    // LES POINTES DE GLACE : leur cône part au cerveau tel quel (des cases,
    // pas des cibles) — la zone se pose même vide.
    if (state.techniqueClasse === "CLASSE_POINTES_GLACE" || state.techniqueClasse === "CLASSE_COULEE_LAVE") {
        const idCarte = state.idCarte;
        window.nettoyerCiblage();
        if (window.regimeDemande && typeof window.regimeDemande.techniqueClasse === "function") {
            window.regimeDemande.techniqueClasse(idLanceur, idCarte, null, null, { cases: finalHexes.map(h => ({ q: h.q, r: h.r })) });
        }
        return;
    }

    const ciblesPour = (e) => e.isHeal ? [...touchesSoutien] : [...touchesFrappe];
    phase.attaques.forEach(a => a.cibles = ciblesPour(a));
    phase.alterations.forEach(alt => alt.cibles = ciblesPour(alt));
    window.declencherResolutionAvecBondEventuel();
};

window.actualiserVisuelCiblage = function() {
    if (!window.ETAT_CIBLAGE || !window.ETAT_CIBLAGE.actif) return;
    // Pendant qu'une créature CALCULE son tour, viser ne se voit pas : le
    // spectacle appartient à la relecture du journal, à son tour de jouer.
    if (window.CALCUL_IA_SILENCIEUX) return;
    window.dessinerProvocation();
    if (window.ETAT_CIBLAGE.isZone && window.ETAT_CIBLAGE.phaseCiblage !== "soutien") window.dessinerZoneAoE();
    else window.dessinerAnneauxCiblage();
    window.majCocheZone();
};

// (v393) LA COCHE QUI VALIDE UNE ZONE. Nico : « pour la validation d'une zone, mets plutôt
// la coche verte, comme pour valider un sort sur quelqu'un, et enlève la boîte en haut
// Valider la zone ; sur le token, il y a déjà une croix rouge pour annuler ». La coche
// se pose sous le pion du LANCEUR, à gauche, en miroir de sa croix (combat.js, poserCroix) ;
// elle n'est là que si la zone peut se poser (hors de portée ou sans ligne de vue : rien).
window.majCocheZone = function() {
    const state = window.ETAT_CIBLAGE;
    const voulue = !!(state && state.actif && state.isZone && state.phaseCiblage !== "soutien" && state.zoneCenterHex && !window.CALCUL_IA_SILENCIEUX);
    const idLanceur = voulue && typeof window.lanceurDuCiblage === "function" ? window.lanceurDuCiblage() : null;
    const divToken = idLanceur ? document.getElementById("token-" + idLanceur) : null;
    const porteur = divToken ? (window.porteurAuDessus ? window.porteurAuDessus(divToken) : divToken) : null;
    document.querySelectorAll(".coche-valider-zone").forEach(el => { if (!porteur || el.parentElement !== porteur) el.remove(); });
    if (!porteur || porteur.querySelector(".coche-valider-zone")) return;
    const coche = document.createElement("div");
    coche.className = "coche-valider-zone";
    coche.title = "Valider la zone";
    coche.style.cssText = "position: absolute; bottom: -14px; left: -6px; width: 26px; height: 26px; background: #1b6e3a; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 14px; border: 2px solid #e8d5a5; box-shadow: 0 0 10px #1b6e3a, 0 4px 6px rgba(0,0,0,0.5); cursor: pointer; pointer-events: auto; z-index: 6;";
    coche.innerText = "✔";
    coche.onclick = (e) => { e.stopPropagation(); window.validerZoneAoE(); };
    porteur.appendChild(coche);
};

window.dessinerZoneAoE = function() {
    if (window.CALCUL_IA_SILENCIEUX) return;
    let svg = document.getElementById("svg-zone-ciblage");
    if (!svg) {
        svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.id = "svg-zone-ciblage";
        svg.style.position = "absolute";
        svg.style.top = "0";
        svg.style.left = "0";
        svg.style.width = "100%";
        svg.style.height = "100%";
        svg.style.zIndex = "4"; 
        svg.style.pointerEvents = "none";
        svg.style.overflow = "visible";
        document.getElementById("transform-plateau").appendChild(svg);
    }
    svg.innerHTML = ""; 
    
    const state = window.ETAT_CIBLAGE;
    if (!state.zoneCenterHex) return;
    const hexRadius = window.PLATEAU_VTT.hexSize;

    const configSort = window.configCiblage(state);
    const estSoin = configSort && configSort.isHeal;

    const finalHexes = state.zoneHexesBase.map(h => {
        const rot = rotateHex(h, state.zoneRotationStep);
        return { q: state.zoneCenterHex.q + rot.q, r: state.zoneCenterHex.r + rot.r };
    });

    window.dessinerHexesZoneCiblage(svg, finalHexes, hexRadius, (q, r) => window.PLATEAU_VTT.hexToPixel(q, r), estSoin);
};

// LE DESSIN DE LA ZONE VISÉE : les cases teintées, et un trait sur le seul bord
// extérieur de la zone. `pixel(q, r)` : le centre d'une case. Le Studio
// d'animation (studio_animation.js) dessine son aperçu de zone avec.
window.dessinerHexesZoneCiblage = function(svg, finalHexes, hexRadius, pixel, estSoin) {
    const couleurRemplissage = estSoin ? "rgba(27, 110, 58, 0.35)" : "rgba(255, 76, 76, 0.35)";
    const couleurBordure = estSoin ? "#1b6e3a" : "#ff4c4c";

    finalHexes.forEach(h => {
        const px = pixel(h.q, h.r);
        const polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
        let points = "";
        for(let i=0; i<6; i++) {
            let angle_rad = Math.PI / 180 * (60 * i);
            points += `${px.x + hexRadius * Math.cos(angle_rad)},${px.y + hexRadius * Math.sin(angle_rad)} `;
        }
        polygon.setAttribute("points", points.trim());
        polygon.setAttribute("fill", couleurRemplissage);
        polygon.setAttribute("stroke", couleurRemplissage);
        polygon.setAttribute("stroke-width", "1");
        svg.appendChild(polygon);
    });

    const dirs = [ {q: 1, r: 0}, {q: 0, r: 1}, {q: -1, r: 1}, {q: -1, r: 0}, {q: 0, r: -1}, {q: 1, r: -1} ];

    finalHexes.forEach(h => {
        const px = pixel(h.q, h.r);
        const corners = [];
        for(let i=0; i<6; i++) {
            let angle_rad = Math.PI / 180 * (60 * i);
            corners.push({ x: px.x + hexRadius * Math.cos(angle_rad), y: px.y + hexRadius * Math.sin(angle_rad) });
        }

        for(let i=0; i<6; i++) {
            const nQ = h.q + dirs[i].q;
            const nR = h.r + dirs[i].r;
            if (!finalHexes.some(fh => fh.q === nQ && fh.r === nR)) {
                const c1 = corners[i];
                const c2 = corners[(i + 1) % 6];
                const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
                line.setAttribute("x1", c1.x); line.setAttribute("y1", c1.y);
                line.setAttribute("x2", c2.x); line.setAttribute("y2", c2.y);
                line.setAttribute("stroke", couleurBordure);
                line.setAttribute("stroke-width", "3");
                line.setAttribute("stroke-linecap", "round");
                svg.appendChild(line);
            }
        }
    });
};

// Fait clignoter en doré, sur l'aperçu HD de la carte, la ligne de l'effet en cours de
// résolution (ex. "Bond" pendant le choix de la case, ou l'attaque pendant son ciblage).
// Passe null pour tout éteindre.
window.surlignerEffetCarteActif = function(nomEffet) {
    const conteneur = document.getElementById("apercu-carte-hd-competence");
    if (!conteneur) return;
    const lignes = conteneur.querySelectorAll('[id^="effet-hd-ligne-"]');
    lignes.forEach(el => el.classList.remove("effet-hd-actif"));
    if (!nomEffet) return;
    const cible = Array.from(lignes).find(el => el.textContent.toLowerCase().includes(nomEffet.toLowerCase()));
    if (cible) cible.classList.add("effet-hd-actif");
};

// La petite jauge de vie sous une cible potentielle : elle dit d'un coup d'œil
// s'il reste de quoi l'achever, ou s'il vaut mieux viser ailleurs. Même dessin
// que la jauge qui apparaît quand un coup porte, mais celle-ci reste affichée
// tant qu'on choisit sa cible.
function dessinerJaugeCible(divToken, cibleData) {
    const pvMax = (window.pvMaxCombattant ? window.pvMaxCombattant(cibleData) : (parseInt(cibleData.PV_Max) || 0) + (parseInt(cibleData.Dev_Mod_PV) || 0));
    if (pvMax <= 0) return;
    const pv = cibleData.PV_Actuels !== undefined ? parseInt(cibleData.PV_Actuels) : pvMax;
    const pct = Math.max(0, Math.min(100, (pv / pvMax) * 100));

    // Au-dessus des murs, à la place du pion (combat.js, porteurAuDessus) : une
    // cible à demi cachée par la roche garde sa jauge lisible.
    const porteur = window.porteurAuDessus ? window.porteurAuDessus(divToken) : divToken;
    let jauge = porteur.querySelector(".jauge-cible-ciblage");
    if (!jauge) {
        // Enveloppe SANS "overflow:hidden" : le chiffre des points de vie est posé
        // au-dessus de la barre, donc en dehors de ses limites. S'il était placé dans
        // l'élément qui découpe le remplissage, il serait purement et simplement rogné.
        jauge = document.createElement("div");
        jauge.className = "jauge-cible-ciblage";
        jauge.style.cssText = "position:absolute; bottom:-12px; left:50%; transform:translateX(-50%);"
            + " width:75%; height:6px; z-index:20; pointer-events:none;";
        jauge.innerHTML = `<div class="fond-jauge-cible" style="position:absolute; inset:0;`
            + ` background-color:#111; border:1px solid #c2a878; border-radius:3px;`
            + ` overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.8);">`
            + `<div class="remplissage-jauge-cible" style="height:100%; width:100%;`
            + ` background:linear-gradient(to right, #e63946, #ff8b8b); transition:width 0.3s ease;"></div>`
            + `</div>`
            + `<div class="texte-jauge-cible" style="position:absolute; bottom:9px; left:50%;`
            + ` transform:translateX(-50%); font-family:'Cinzel', serif; font-size:11px; font-weight:bold;`
            + ` color:#ffffff; text-shadow:0 0 3px black, 0 0 5px black, 1px 1px 2px black; white-space:nowrap;`
            + ` line-height:1;"></div>`;
        porteur.appendChild(jauge);
    }
    jauge.querySelector(".remplissage-jauge-cible").style.width = pct + "%";
    jauge.querySelector(".texte-jauge-cible").innerText = pv + " / " + pvMax;
}

window.dessinerAnneauxCiblage = function() {
    // Une créature qui calcule son tour ne montre pas sa visée : cette
    // animation-là se joue au moment du tour, pas avant.
    if (window.CALCUL_IA_SILENCIEUX) return;
    if (!window.ETAT_CIBLAGE || !window.ETAT_CIBLAGE.actif) {
        document.querySelectorAll(".anneau-ciblage, .bulle-validation-cible, .jauge-cible-ciblage").forEach(el => el.remove());
        return;
    }

    const configSort = window.configCiblage(window.ETAT_CIBLAGE);
    if (!configSort) return;
    const phase = window.effetsDeLaPhase(window.ETAT_CIBLAGE);

    const idLanceur = window.lanceurDuCiblage();
    const tkLanceur = window.positionCiblage(idLanceur);
    const lanceurData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idLanceur);

    if (!tkLanceur || !lanceurData) return;

    // Une Illusion encaisse les dégâts (même en zone) mais reste insensible à tout le reste : ni
    // soin, ni bouclier, ni aucune autre altération accrochée à la carte (Poussée, Traction, Peur,
    // Étourdi...). La zone en elle-même n'est donc plus disqualifiante, seulement ces effets-là.
    const carteEstAttaqueSimple = !configSort.isHeal && !configSort.isShield
        && phase.alterations.length === 0;

    const estEngage = window.estEngageAuContact(idLanceur, tkLanceur, lanceurData);

    const couleurAnneau = configSort.isHeal ? '#1b6e3a' : '#ff4c4c';

    // Poussée et Traction peuvent aussi viser un allié (l'écarter d'un danger, le
    // ramener vers soi) : seule une carte SANS attaque qui les porte l'autorise —
    // une carte qui frappe ET pousse reste une agression, donc réservée aux ennemis.
    const cartePousseeOuTraction = phase.attaques.length === 0
        && phase.alterations.some(a => a.estPoussee || a.estTraction || a.toutCamp);
    const sansVue = phase.alterations.some(a => a.sansVue);
    const soiSeulement = window.phaseSurSoiSeulement(phase);
    // Le Sorcier ne perd rien au contact (sortsSansMalusContact) : pas d'étiquette « -30% ».
    const sansMalusContact = !!(typeof window.atoutRace === "function" && (window.atoutRace(lanceurData) || {}).sortsSansMalusContact);
    // L'ENGAGEMENT (v260) : le malus d'un tir ne vaut que si le lanceur est
    // engagé — −30 % au contact, −15 % sur une cible éloignée (malusTirEngage,
    // moteur_pur.js). L'étiquette le dit sur chaque cible.
    const lanceurEngage = typeof window.estEngageCombat === "function" && window.estEngageCombat(idLanceur);
    const provocateur = window.provocateurDuCiblage();   // (v675) provoqué : lui seul se vise

    const ciblesValides = new Set();
    for (let idToken in window.TOKENS_VTT_DATA) {
        const cibleData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idToken);
        if (!cibleData || cibleData.statut === "Mort") continue;
        if (phase.alterations.some(a => a.techniqueVisee) && typeof window.estCombattantMort === "function"
            && window.estCombattantMort(idToken)) continue;
        if (cibleData.estIllusion && !carteEstAttaqueSimple) continue;
        if (provocateur && cibleData.camp !== lanceurData.camp && idToken !== provocateur.idPersonnage) continue;
        // Pas d'anneau dans le noir d'un aveuglé : il ne peut pas y viser.
        if (window.cibleDansLeNoir(lanceurData, tkLanceur, window.positionCiblage(idToken))) continue;

        if (soiSeulement) {
            if (idToken !== idLanceur) continue;
        } else if (configSort.isHeal) {
            if (cibleData.camp !== lanceurData.camp) continue;
        } else if (cartePousseeOuTraction) {
            if (idToken === idLanceur) continue;
        } else {
            if (idToken === idLanceur) continue;
            if (cibleData.camp === lanceurData.camp) continue;
        }

        const tk = window.positionCiblage(idToken);
        const dist = getHexDistance(tkLanceur, tk);

        // Traction impose sa portée de 3 à toute la carte (même cible unique pour l'attaque
        // éventuelle), sans jamais réduire la portée normale de l'attaque elle-même.
        const porteeEffective = Math.max(configSort.rangeMax, window.ETAT_CIBLAGE.porteeMinTraction || 0);

        if (dist > porteeEffective) continue;
        // ENGAGÉ AU CONTACT, on frappe au contact — SAUF un TIR : il peut viser
        // un ennemi plus loin, à portée, et sans malus (le malus de 30 % ne
        // vaut que pour un tir à bout portant, chaineDeDegats).
        if (window.contactInterditLaCible(configSort, window.ETAT_CIBLAGE, estEngage, dist)) continue;
        if (!sansVue && !verifierLigneDeVue(tkLanceur, tk)) continue;

        ciblesValides.add(idToken);
        
        const repTraction = window.ETAT_CIBLAGE.phaseCiblage === "soutien" ? 0
            : ((window.ETAT_CIBLAGE.repartitionTraction || {})[idToken] || 0);
        const estSelectionne = window.ETAT_CIBLAGE.cibleUnique === idToken || repTraction > 0;
        const tractionRestante = window.tractionRestanteCiblage(window.ETAT_CIBLAGE, phase);
        const divToken = document.getElementById("token-" + idToken);
        
        if (divToken) {
            dessinerJaugeCible(divToken, cibleData);

            let anneau = divToken.querySelector(".anneau-ciblage");
            if (!anneau) {
                anneau = document.createElement("div");
                anneau.className = "anneau-ciblage";
                anneau.style.position = "absolute";
                anneau.style.top = "50%";
                anneau.style.left = "50%";
                anneau.style.width = "110%";
                anneau.style.height = "110%";
                anneau.style.transform = "translate(-50%, -50%)";
                anneau.style.borderRadius = "50%";
                anneau.style.pointerEvents = "none";
                anneau.style.zIndex = "-1";
                anneau.style.transition = "width 0.3s ease, height 0.3s ease, border 0.3s ease";
                divToken.appendChild(anneau);
                void anneau.offsetWidth; 
            }

            let malusLabel = anneau.querySelector(".malus-cac");
            const malusTir = (configSort.isRanged && lanceurEngage && phase.attaques.length > 0 && !configSort.isHeal && !sansMalusContact)
                ? (dist === 1 ? 30 : 15) : 0;
            if (malusTir > 0) {
                if (!malusLabel) {
                    malusLabel = document.createElement("div");
                    malusLabel.className = "malus-cac";
                    malusLabel.style.position = "absolute";
                    malusLabel.style.top = "-20px";
                    malusLabel.style.left = "50%";
                    malusLabel.style.transform = "translateX(-50%)";
                    malusLabel.style.color = "#ff4c4c";
                    malusLabel.style.fontWeight = "bold";
                    malusLabel.style.fontSize = "14px";
                    malusLabel.style.textShadow = "1px 1px 2px black";
                    malusLabel.style.whiteSpace = "nowrap";
                    anneau.appendChild(malusLabel);
                }
                malusLabel.innerText = `-${malusTir}% Dégâts`;
            } else if (malusLabel) {
                malusLabel.remove();
            }

            // La part de Traction posée sur cette cible (répartition) ; la
            // première porte aussi l'attaque de la carte.
            let badgeTraction = anneau.querySelector(".badge-traction");
            if (repTraction > 0) {
                if (!badgeTraction) {
                    badgeTraction = document.createElement("div");
                    badgeTraction.className = "badge-traction";
                    anneau.appendChild(badgeTraction);
                }
                const porteAttaque = phase.attaques.length > 0 && window.ETAT_CIBLAGE.cibleUnique === idToken;
                badgeTraction.textContent = `${porteAttaque ? "⚔️ " : ""}🧲 ${window.chanceTractionPosee(window.ETAT_CIBLAGE, phase, idToken)} %`;
            } else if (badgeTraction) {
                badgeTraction.remove();
            }

            if (estSelectionne) {
                anneau.style.width = "85%";
                anneau.style.height = "85%";
                anneau.style.border = `4px solid ${couleurAnneau}`;
                anneau.style.animation = "none"; 
                
                // La bulle ✔ passe au-dessus des murs, à la place du pion
                // (combat.js, porteurAuDessus) : elle seule s'y clique.
                const porteur = window.porteurAuDessus ? window.porteurAuDessus(divToken) : divToken;
                let bulle = porteur.querySelector(".bulle-validation-cible");
                // DES TRACTIONS RESTENT À POSER (v253) : pas encore de ✔ — il
                // se touchait en visant la cible d'à côté et lançait tout avec
                // une seule cible. (v367 : plus de RÉSOUDRE en bas. Des LOTS de
                // Traction veulent chacun leur cible : s'il en reste à poser, le ✔
                // vient quand même, sinon faute de cibles on ne lancerait jamais.)
                if (tractionRestante > 0 && !window.tractionEnLots(window.ETAT_CIBLAGE, phase)) {
                    if (bulle) bulle.remove();
                } else if (!bulle) {
                    bulle = document.createElement("div");
                    bulle.className = "bulle-validation-cible";
                    bulle.style.position = "absolute";
                    bulle.style.bottom = "-25px"; 
                    bulle.style.left = "50%";
                    bulle.style.transform = "translateX(-50%)";
                    bulle.style.width = "28px";
                    bulle.style.height = "28px";
                    bulle.style.backgroundColor = "#1b6e3a";
                    bulle.style.borderRadius = "50%";
                    bulle.style.border = "2px solid #e8d5a5";
                    bulle.style.boxShadow = "0 0 10px #1b6e3a, 0 4px 6px rgba(0,0,0,0.5)";
                    bulle.style.display = "flex";
                    bulle.style.justifyContent = "center";
                    bulle.style.alignItems = "center";
                    bulle.style.cursor = "pointer";
                    bulle.style.pointerEvents = "auto";
                    bulle.style.zIndex = "100";
                    bulle.style.color = "white";
                    bulle.style.fontWeight = "bold";
                    bulle.style.fontSize = "16px";
                    bulle.innerHTML = "✔"; 
                    bulle.style.animation = "popBulle 0.3s ease-out forwards";
                    
                    bulle.onclick = function(e) {
                        e.stopPropagation();
                        window.declencherResolutionAvecBondEventuel();
                    };
                    porteur.appendChild(bulle);
                }
            } else {
                anneau.style.width = "110%";
                anneau.style.height = "110%";
                anneau.style.border = `3px dashed ${couleurAnneau}`;
                anneau.style.animation = "pulsationCible 1.2s infinite alternate ease-in-out";
                [divToken, document.getElementById("porteur-" + idToken)].forEach(parent => {
                    const bulle = parent && parent.querySelector(".bulle-validation-cible");
                    if (bulle) bulle.remove();
                });
            }
        }
    }
    
    document.querySelectorAll(".anneau-ciblage, .bulle-validation-cible, .jauge-cible-ciblage").forEach(el => {
        // Dans le pion ou dans son porteur au-dessus des murs.
        const parent = el.parentElement;
        const tokenId = parent ? (parent.dataset.pion || parent.id.replace("token-", "")) : "";
        if (!ciblesValides.has(tokenId)) el.remove();
    });
};

window.ajouterCibleCiblage = function(idCible) {
    if (typeof window.estIdMur === "function" && window.estIdMur(idCible)) return window.ajouterMurCiblage(idCible);
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const state = window.ETAT_CIBLAGE;
    const configSort = window.configCiblage(state);
    const phase = window.effetsDeLaPhase(state);
    if (!configSort) return;
    
    const idLanceur = window.lanceurDuCiblage();
    const tkLanceur = window.positionCiblage(idLanceur);
    const tkCible = window.positionCiblage(idCible);

    const lanceurData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idLanceur);
    const cibleData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idCible);

    if (!tkLanceur || !tkCible || !lanceurData || !cibleData) return;

    // Une technique visée (Charme, Baiser, Transfert) ne prend jamais un
    // combattant à terre, même s'il n'est pas « Mort » (un KO du cerveau).
    const aTerre = phase.alterations.some(a => a.techniqueVisee)
        && typeof window.estCombattantMort === "function" && window.estCombattantMort(idCible);
    if (cibleData.statut === "Mort" || aTerre) {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Cible invalide", "#aaaaaa");
        return;
    }

    // (v675) PROVOQUÉ : ses attaques ne visent que celui qui l'a provoqué.
    const provocateur = window.provocateurDuCiblage();
    if (provocateur && cibleData.camp !== lanceurData.camp && idCible !== provocateur.idPersonnage) {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, `Provoqué : tu ne peux viser que ${nomDuCombattant(provocateur)} !`, "#ff4c4c");
        return;
    }

    // AVEUGLÉ : ce qui se tient dans son noir ne se vise pas — ni ennemi, ni
    // allié. (Une zone, elle, frappe quand même : elle ne passe pas par ici.)
    if (window.cibleDansLeNoir(lanceurData, tkLanceur, tkCible)) {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Dans le noir 🌫️", "#aaaaaa");
        return;
    }

    // Une Illusion encaisse les dégâts (même en zone) mais reste insensible à tout le reste : ni
    // soin, ni bouclier, ni aucune autre altération accrochée à la carte.
    const carteEstAttaqueSimple = !configSort.isHeal && !configSort.isShield
        && phase.alterations.length === 0;
    if (cibleData.estIllusion && !carteEstAttaqueSimple) {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Cible invalide", "#aaaaaa");
        return;
    }

    // Poussée et Traction peuvent aussi viser un allié (voir dessinerAnneauxCiblage) :
    // seule une carte SANS attaque qui les porte l'autorise. Le Transfert vise
    // n'importe quel autre combattant (`toutCamp`), même hors de vue (`sansVue`).
    const cartePousseeOuTraction = phase.attaques.length === 0
        && phase.alterations.some(a => a.estPoussee || a.estTraction || a.toutCamp);
    const sansVue = phase.alterations.some(a => a.sansVue);

    if (window.phaseSurSoiSeulement(phase) && idCible !== idLanceur) {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Sur soi seulement", "#aaaaaa");
        return;
    }

    if (configSort.isHeal) {
        if (cibleData.camp !== lanceurData.camp) {
            window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Cible invalide", "#aaaaaa");
            return;
        }
    } else if (cartePousseeOuTraction) {
        if (idCible === idLanceur) {
            window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Cible invalide", "#aaaaaa");
            return;
        }
    } else {
        if (idCible === idLanceur || cibleData.camp === lanceurData.camp) {
            window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Cible invalide", "#aaaaaa");
            return;
        }
    }
    
    const dist = getHexDistance(tkLanceur, tkCible);

    // Traction impose sa portée de 3 à toute la carte (voir demarrerCiblage)
    const porteeEffective = Math.max(configSort.rangeMax, window.ETAT_CIBLAGE.porteeMinTraction || 0);

    if (dist > porteeEffective) {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Hors de portée", "#aaaaaa");
        return;
    }

    const estEngage = window.estEngageAuContact(idLanceur, tkLanceur, lanceurData);

    if (window.contactInterditLaCible(configSort, window.ETAT_CIBLAGE, estEngage, dist)) {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Engagé au CAC !", "#aaaaaa");
        return;
    }

    if (!sansVue && !verifierLigneDeVue(tkLanceur, tkCible)) {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Vue obstruée", "#aaaaaa");
        return;
    }

    // LA TRACTION RÉPARTIE : plusieurs crans se posent cible par cible.
    if (window.cransTractionCiblage(state, phase) > 1) {
        window.repartirTractionCiblage(state, phase, idCible, tkCible);
        window.dessinerAnneauxCiblage();
        return;
    }

    // Seuls les effets de la phase en cours prennent cette cible : en phase
    // d'attaque, le soin de la carte n'est pas concerné (il se vise ensuite).
    if (state.cibleUnique === idCible) {
        state.cibleUnique = null; 
        phase.attaques.forEach(a => a.cibles = []);
        phase.alterations.forEach(alt => alt.cibles = []);
    } else {
        state.cibleUnique = idCible; 
        phase.attaques.forEach(a => a.cibles = [idCible]);
        phase.alterations.forEach(alt => alt.cibles = [idCible]);
    }
    window.dessinerAnneauxCiblage();
};

// =========================================================================
//  LA TRACTION RÉPARTIE (Nico)
// =========================================================================
//  Plusieurs crans de Traction magique se répartissent au choix du joueur :
//  3 crans, c'est 1 cible à 45 %, 2 cibles à 30 et 15 %, ou 3 cibles à 15 %
//  (chance par cran du grimoire, plafond du grimoire par cible). Chaque
//  toucher pose un cran ; toucher une cible déjà tirée lui en ajoute un tant
//  qu'il en reste, puis la retire. L'attaque de la carte frappe la PREMIÈRE
//  cible choisie ; les autres ne sont que tirées. Une zone ne répartit rien.
//
//  LES TRACTIONS EN LOTS (Nico, v253 : « j'ai un sort avec trois fois
//  Traction magique ; on devrait pouvoir sélectionner les trois cibles une à
//  une et ensuite ça tracte les trois en même temps »). Une carte qui porte
//  PLUSIEURS lignes « Traction » à la Forge ne fond plus leurs crans en un
//  seul tas : chaque ligne est un lot, posé entier sur une cible, dans l'ordre
//  de la carte — la 1re cible prend la 1re Traction (60 %), la 2e la suivante
//  (15 %)… Retoucher une cible la retire ; les suivantes remontent d'un lot.
//  La bulle ✔ n'apparaît qu'une fois tout posé (RÉSOUDRE part plus tôt).
window.tractionsDeLaPhase = function(phase) {
    return ((phase && phase.alterations) || []).filter(a => a.estTraction);
};
window.tractionEnLots = function(state, phase) {
    return !!state && !state.isZone && window.tractionsDeLaPhase(phase).length > 1;
};
window.cransTractionCiblage = function(state, phase) {
    if (!state || state.isZone) return 0;
    const tractions = window.tractionsDeLaPhase(phase);
    if (window.tractionEnLots(state, phase)) return tractions.length;
    return tractions.reduce((n, a) => n + Math.max(1, parseInt(a.crans) || 1), 0);
};
// Ce qu'il reste à poser (crans ou lots) : tant qu'il en reste, pas de ✔.
window.tractionRestanteCiblage = function(state, phase) {
    const total = window.cransTractionCiblage(state, phase);
    if (total <= 1 || (state && state.phaseCiblage === "soutien")) return 0;
    if (window.tractionEnLots(state, phase)) return Math.max(0, total - ((state.ordreTraction || []).length));
    const poses = Object.values(state.repartitionTraction || {}).reduce((a, b) => a + b, 0);
    return Math.max(0, total - poses);
};
// La chance de Traction posée sur une cible (0 si elle n'en porte pas).
window.chanceTractionPosee = function(state, phase, id) {
    const rep = (state && state.repartitionTraction) || {};
    if (!rep[id]) return 0;
    const tractions = window.tractionsDeLaPhase(phase);
    if (window.tractionEnLots(state, phase)) {
        const lot = tractions[(state.ordreTraction || []).indexOf(id)];
        return lot ? (Number(lot.chance) || 0) : 0;
    }
    return window.chanceTractionRepartie(tractions[0], rep[id]);
};
window.chanceTractionRepartie = function(alt, crans) {
    const parCran = Number(alt && alt.chanceParCran) || 0;
    if (!(parCran > 0)) return Number(alt && alt.chance) || 0;
    const plafond = Number(alt.plafond) || 60;
    // (v429) +5 / +8 par-dessus le plafond pour une carte surpuissante.
    return Math.min(100, Math.min(plafond, parCran * crans) + (Number(alt.bonusSurpuissance) || 0));
};
window.repartirTractionCiblage = function(state, phase, idCible, tkCible) {
    const total = window.cransTractionCiblage(state, phase);
    const rep = state.repartitionTraction || (state.repartitionTraction = {});
    const ordre = state.ordreTraction || (state.ordreTraction = []);
    if (window.tractionEnLots(state, phase)) return window.poserLotTraction(state, phase, idCible, tkCible);
    const poses = Object.values(rep).reduce((a, b) => a + b, 0);
    if (rep[idCible]) {
        if (poses < total) rep[idCible]++;
        else { delete rep[idCible]; ordre.splice(ordre.indexOf(idCible), 1); }
    } else {
        if (poses >= total) {
            window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Plus de traction à poser", "#aaaaaa");
            return;
        }
        rep[idCible] = 1;
        ordre.push(idCible);
    }
    const premier = ordre[0] || null;
    state.cibleUnique = premier;
    phase.attaques.forEach(a => a.cibles = premier ? [premier] : []);
    phase.alterations.forEach(alt => alt.cibles = alt.estTraction ? [...ordre] : (premier ? [premier] : []));
    if (rep[idCible]) {
        const modele = phase.alterations.find(a => a.estTraction);
        const restants = total - Object.values(rep).reduce((a, b) => a + b, 0);
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r,
            `🧲 ${window.chanceTractionRepartie(modele, rep[idCible])} %${restants > 0 ? ` · ${restants} à poser` : ""}`, "#b39ddb");
    }
};
// UN LOT PAR CIBLE (tractionEnLots) : la cible touchée prend le lot suivant ;
// retouchée, elle le rend, et les cibles d'après remontent d'un lot.
window.poserLotTraction = function(state, phase, idCible, tkCible) {
    const lots = window.tractionsDeLaPhase(phase);
    const ordre = state.ordreTraction;
    const i = ordre.indexOf(idCible);
    if (i >= 0) ordre.splice(i, 1);
    else if (ordre.length >= lots.length) {
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r, "Plus de traction à poser", "#aaaaaa");
        return;
    } else ordre.push(idCible);
    // Chaque cible porte les crans de SON lot (les anneaux, les badges).
    state.repartitionTraction = Object.fromEntries(ordre.map((id, k) => [id, Math.max(1, parseInt(lots[k].crans) || 1)]));
    const premier = ordre[0] || null;
    state.cibleUnique = premier;
    phase.attaques.forEach(a => a.cibles = premier ? [premier] : []);
    phase.alterations.forEach(alt => {
        const k = lots.indexOf(alt);
        alt.cibles = k >= 0 ? (ordre[k] ? [ordre[k]] : []) : (premier ? [premier] : []);
    });
    if (i < 0) {
        const restants = lots.length - ordre.length;
        window.afficherMessageFlottantHex(tkCible.q, tkCible.r,
            `🧲 ${Number(lots[ordre.length - 1].chance) || 0} %${restants > 0 ? ` · ${restants} à poser` : ""}`, "#b39ddb");
    }
};
// À l'envoi : une Traction par cible, avec la chance de ses crans.
window.eclaterTractionRepartie = function(state) {
    const rep = state && state.repartitionTraction;
    const ordre = (state && state.ordreTraction) || [];
    if (!rep || ordre.length === 0) return;
    const alterations = state.alterations || [];
    const modele = alterations.find(a => a.estTraction);
    if (!modele) return;
    // EN LOTS : chaque Traction de la carte garde sa chance et part sur SA
    // cible ; celles restées sans cible tombent. Toutes se jouent ensemble,
    // au rang de la première (avant l'attaque si elle l'est) ; seule la
    // première cible porte l'attaque, donc le coup « à portée ».
    if (alterations.filter(a => a.estTraction).length > 1 && !state.isZone) {
        const lots = alterations.filter(a => a.estTraction);
        const parLot = new Map(lots.map((alt, k) => [alt, ordre[k]]));
        const enLots = [];
        alterations.forEach(alt => {
            if (!alt.estTraction) { enLots.push(alt); return; }
            const k = lots.indexOf(alt), id = parLot.get(alt);
            if (!id) return;
            enLots.push({ ...alt, cibles: [id], avantAttaque: !!modele.avantAttaque,
                          coupAPortee: k === 0 ? !!modele.coupAPortee : false });
        });
        state.alterations = enLots;
        return;
    }
    const eclatees = ordre.map((id, i) => ({
        ...modele, crans: rep[id], chance: window.chanceTractionRepartie(modele, rep[id]), cibles: [id],
        // Seule la première cible porte l'attaque : le coup « à portée » ne vaut que pour elle.
        ...(i > 0 ? { coupAPortee: false } : {}),
        desc: `${window.chanceTractionRepartie(modele, rep[id])}% de chance de tirer la cible de ${modele.cases || 3} cases vers soi.`
    }));
    const premiere = alterations.findIndex(a => a.estTraction);
    state.alterations = [...alterations.slice(0, premiere).filter(a => !a.estTraction), ...eclatees,
                         ...alterations.slice(premiere).filter(a => !a.estTraction)];
};

// UN MUR DE TERRE VISÉ (Géomancien) : 10 PV, aucune défense. Seule une
// attaque le frappe (ni soin, ni bouclier) ; portée, engagement et ligne de
// vue comme pour un ennemi. Le cerveau lui porte ses coups (frapperMurs).
window.ajouterMurCiblage = function(idMur) {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const state = window.ETAT_CIBLAGE;
    const configSort = window.configCiblage(state);
    const phase = window.effetsDeLaPhase(state);
    const mur = (window.MURS_TERRE || {})[idMur];
    if (!configSort || !mur) return;
    const idLanceur = window.lanceurDuCiblage();
    const tkLanceur = window.positionCiblage(idLanceur);
    const lanceurData = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idLanceur);
    if (!tkLanceur || !lanceurData) return;
    const dire = (texte) => window.afficherMessageFlottantHex(mur.q, mur.r, texte, "#aaaaaa");
    if (configSort.isHeal || configSort.isShield || !phase.attaques.some(a => !a.isHeal && !a.isShield)) return dire("Cible invalide");
    const provocateur = window.provocateurDuCiblage();
    if (provocateur) return window.afficherMessageFlottantHex(mur.q, mur.r, `Provoqué : tu ne peux viser que ${nomDuCombattant(provocateur)} !`, "#ff4c4c");
    const dist = getHexDistance(tkLanceur, mur);
    const porteeEffective = Math.max(configSort.rangeMax, state.porteeMinTraction || 0);
    if (dist > porteeEffective) return dire("Hors de portée");
    if (window.contactInterditLaCible(configSort, state, window.estEngageAuContact(idLanceur, tkLanceur, lanceurData), dist)) return dire("Engagé au CAC !");
    if (!verifierLigneDeVue(tkLanceur, mur)) return dire("Vue obstruée");
    if (state.cibleUnique === idMur) {
        state.cibleUnique = null;
        phase.attaques.forEach(a => a.cibles = []);
        phase.alterations.forEach(alt => alt.cibles = []);
    } else {
        state.cibleUnique = idMur;
        phase.attaques.forEach(a => a.cibles = [idMur]);
        phase.alterations.forEach(alt => alt.cibles = [idMur]);
    }
    window.dessinerAnneauxCiblage();
    if (typeof window.appliquerMursTerre === "function") window.appliquerMursTerre();
};

window.nettoyerCiblage = function() {
    window.ETAT_CIBLAGE.actif = false;
    window.surlignerEffetCarteActif(null);
    document.querySelectorAll(".anneau-ciblage, .bulle-validation-cible, .jauge-cible-ciblage").forEach(el => el.remove());
    
    const svgZone = document.getElementById("svg-zone-ciblage");
    if (svgZone) svgZone.remove();
    window.retirerAssombrissement("svg-zone-assombrissement");
    const msgZone = document.getElementById("msg-zone-ciblage");
    if (msgZone) msgZone.remove();
    const msgSoutien = document.getElementById("msg-ciblage-soutien");
    if (msgSoutien) msgSoutien.remove();
    const msgProvocation = document.getElementById("msg-provocation");
    if (msgProvocation) msgProvocation.remove();
    const bulleZone = document.getElementById("bulle-validation-zone");
    if (bulleZone) bulleZone.style.display = "none";
    document.querySelectorAll(".coche-valider-zone").forEach(el => el.remove());

    window.removeEventListener("mousemove", window.VTT_CIBLAGE_MOUSEMOVE, {capture: true});
    window.removeEventListener("wheel", window.VTT_CIBLAGE_WHEEL, {capture: true});
    window.removeEventListener("click", window.VTT_CIBLAGE_CLICK, {capture: true});
    window.removeEventListener("touchstart", window.VTT_CIBLAGE_TOUCHSTART, {capture: true, passive: false});
    window.removeEventListener("touchmove", window.VTT_CIBLAGE_TOUCHMOVE, {capture: true, passive: false});

    // Et les pions avec, pour que la croix rouge du lanceur s'en aille en même
    // temps que le ciblage qu'elle annulait.
    if (typeof window.appliquerTokensVTT === "function" && window.TOKENS_VTT_DATA) {
        window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
    }

    // La fenêtre de tour et le bouton fin de tour suivent le même sort que les
    // boutons de ciblage : ciblage annulé (ou résolu), l'écran doit refléter
    // tout de suite le nouvel état — le bouton repasse alors sur « lancer »
    // si la carte attend toujours d'être jouée.
    if (typeof window.rafraichirVoileTour === "function") window.rafraichirVoileTour();
    if (typeof window.actualiserBoutonFinTour === "function") window.actualiserBoutonFinTour();
};

// =========================================================================
//  TOUS LES DÉS D'UNE CARTE, TIRÉS UNE SEULE FOIS
// =========================================================================
//  Chaque navigateur rejoue l'animation de la carte de son côté. Tant qu'il
//  relançait ses propres dés, deux postes voyaient deux combats différents :
//  chez l'un la cible esquivait, chez l'autre elle encaissait ; un état
//  s'appliquait ici et pas là. Seul le poste qui a lancé la carte écrivait le
//  résultat en base, si bien que les autres affichaient une scène qui n'avait
//  jamais eu lieu — et gardaient en mémoire des points de vie et des états faux
//  jusqu'à la notification suivante. D'où « le bouclier ne se fait pas » ou
//  « l'effet n'est pas passé » à trois postes, jamais en solo.
//
//  Les dés sont donc tirés ICI, une fois, et embarqués dans l'action diffusée.
// =========================================================================
//  CE QUE L'ÉQUIPEMENT AJOUTE À UNE CARTE
// =========================================================================
//  Une arme ne joue pas de carte à part : elle enrichit celle que le héros
//  vient de lancer. Deux greffes, faites AU MOMENT DE LA RÉSOLUTION (donc
//  avant la diffusion de l'action, pour que les trois postes rejouent les
//  mêmes chiffres) :
//    - ses dégâts plats s'ajoutent à la valeur brute des attaques ;
//    - les états qu'elle inflige sont injectés dans la liste des altérations
//      de la carte, avec la même forme que ceux de la Forge. Ils empruntent
//      ensuite TOUT le circuit existant : jet partagé, immunités de race,
//      tic de poison, résolution particulière de Peur/Poussée/Traction,
//      icône sur le pion. Rien n'est réécrit en parallèle.

// Une arme qui TIRE (fronde, arc) tire toujours, même quand la technique n'a
// aucune portée : elle ajoute d'office l'équivalent d'un cran de Distance.
// C'est autant une contrainte qu'un avantage — l'attaque devient un tir, elle
// encaisse donc le malus de tir à bout portant si l'ennemi est au contact.
// Sa portée S'AJOUTE à celle que le joueur a posée sur la carte.
//
// L'allonge, elle, ne transforme rien : l'attaque reste au contact (pas de
// malus à bout portant), elle atteint simplement une case de plus.
// =========================================================================
//  LA PORTÉE D'UNE CARTE, TELLE QU'ELLE SERA VRAIMENT
// =========================================================================
//  UNE CARTE DOIT DIRE CE QU'ELLE FAIT. Une arme à distance — fronde, arc —
//  donne une portée de base à CHAQUE technique de son porteur : une carte
//  écrite au corps à corps devient un tir, avec tout ce que ça implique (elle
//  atteint plus loin, et elle perd trente pour cent au contact). La carte, elle,
//  n'en disait pas un mot : elle n'affichait une portée que si le joueur avait
//  posé un effet « Distance » dessus. On lisait donc « attaque lourde, 10 dégâts
//  physiques » sur une technique qui tirait à deux cases et se prenait un malus.
//
//  Cette fonction dit la vérité, et elle la dit en refaisant EXACTEMENT le
//  calcul du moteur (voir demarrerCiblage) : les deux sources de Distance de la
//  carte, puis l'arme, puis l'atout de portée magique. Une seule règle, deux
//  lecteurs — sans quoi la carte finirait par annoncer autre chose que ce que
//  le combat applique, et ce serait pire que de ne rien dire.
window.porteeReelleCarte = function(dataCarte, lanceur) {
    const vide = { portee: 1, isRanged: false, porteeCarte: 1, apportArme: 0 };
    if (!dataCarte || !dataCarte.Composants || !Array.isArray(dataCarte.Composants.actions)) return vide;
    const effets = window.EFFETS_BDD_CACHE || {};
    if (Object.keys(effets).length === 0) return vide;

    const nombreFr = (v) => {
        const n = parseFloat(String(v === undefined || v === null ? "" : v).replace(",", "."));
        return Number.isFinite(n) ? n : 0;
    };
    const porteeDe = (eff, count) => 1 + (nombreFr(eff.Valeur) * (count || 1));
    const mods = (bruts) => {
        if (!bruts) return [];
        if (Array.isArray(bruts)) {
            return bruts.map(m => (typeof m === "string" ? { id: m, count: 1 }
                                 : { id: m.id || m.effetId, count: m.count || 1 }))
                        .filter(m => m.id);
        }
        return Object.keys(bruts).map(k => ({ id: k, count: bruts[k] }));
    };

    let meilleure = vide;
    dataCarte.Composants.actions.forEach(act => {
        const effBase = effets[act.baseEffetId];
        if (!effBase) return;
        const nomLower = (effBase.Nom || "").toLowerCase();
        // Le Bond a sa propre portée de saut, qui n'est pas une portée de tir.
        if (nomLower.includes("bond")) return;

        let isRanged = false;
        let rangeMax = 1;
        if ((effBase.Nom || "") === "Distance") { isRanged = true; rangeMax = porteeDe(effBase, act.count); }
        mods(act.mods).forEach(m => {
            const modEff = effets[m.id];
            if (modEff && modEff.Nom === "Distance") {
                isRanged = true;
                rangeMax = Math.max(rangeMax, porteeDe(modEff, m.count));
            }
        });

        const porteeCarte = rangeMax;
        ({ isRanged, rangeMax } = window.porteeAvecArme(lanceur, isRanged, rangeMax,
                                                       dataCarte.Arme));

        // L'atout de portée magique, comme dans demarrerCiblage : il ne joue
        // que sur une action magique qui a déjà de la distance.
        const estMagique = nomLower.includes("magique") || estDistorsionNom(nomLower)
            || (typeof window.estSortDeClasse === "function" && window.estSortDeClasse(nomLower));
        const totale = rangeMax + (typeof window.bonusPorteeMagique === "function"
            ? window.bonusPorteeMagique(lanceur, estMagique, isRanged) : 0);

        if (totale > meilleure.portee) {
            meilleure = { portee: totale, isRanged: isRanged || totale > 1, porteeCarte,
                          apportArme: totale - porteeCarte };
        }
    });
    return meilleure;
};

// UNE ARME NE PRÊTE RIEN À UNE TECHNIQUE QUI NE S'EN SERT PAS.
//
// La règle entière — quels objets profitent à quelle carte — vit dans
// objets.js (`bonusEquipPourCarte`), parce que c'est le module qui sait ce
// qu'est une arme tenue en main, par opposition à une bague, un bouclier ou une
// armure. Ici on ne fait que lire.
//
// Sans elle, le porteur d'arc voyait TOUTES ses cartes devenir des tirs, y
// compris celle qui décrit un coup de coude — et elle encaissait au passage le
// malus de tir à bout portant, ce qui est exactement l'inverse de ce qu'une
// technique de corps-à-corps doit faire.
//
// (v476) Nico : « on ne peut pas faire d'attaque sans portée avec une arme à
// distance » : une technique forgée pour une arme à distance part toujours avec
// au moins 1 de portée d'arme — la portée de l'arme tenue, ou 1 sans elle — en
// plus de la Distance posée à la Forge. Elle tire donc toujours de loin, ses
// zones comprises (jamais au corps à corps).
window.porteeAvecArme = function(lanceur, isRanged, rangeMax, armeDeLaCarte) {
    const carteADistance = String(armeDeLaCarte || "").includes("Distance");
    if (!lanceur || typeof window.bonusEquip !== "function") {
        return carteADistance ? { isRanged: true, rangeMax: rangeMax + 1 } : { isRanged, rangeMax };
    }
    const bonus = (cle) => (typeof window.bonusEquipPourCarte === "function")
        ? window.bonusEquipPourCarte(lanceur, cle, armeDeLaCarte)
        : window.bonusEquip(lanceur, cle);
    const portee = carteADistance ? Math.max(1, bonus("portee")) : bonus("portee");
    const allonge = bonus("allonge");
    const r = portee > 0 ? { isRanged: true, rangeMax: rangeMax + portee + allonge }
                         : { isRanged, rangeMax: rangeMax + allonge };
    // L'AMPUTATION DE DOIGTS (blessures.js) : −1 de portée aux attaques à
    // distance — jamais sous 2, une attaque à distance reste à distance.
    const moins = (typeof window.atoutRace === "function") ? (Number((window.atoutRace(lanceur) || {}).porteeDistance) || 0) : 0;
    if (moins < 0 && r.isRanged && r.rangeMax > 2) r.rangeMax = Math.max(2, r.rangeMax + moins);
    return r;
};

// LE COÛT EN FATIGUE D'UNE CARTE, POUR CE LANCEUR-LÀ. Celui de la Forge, plus
// la Main endolorie (blessures.js) : +5 sur une compétence magique ou à
// distance. Une seule règle, lue par le volet, la carte en grand, le choix et
// le cerveau (carteConstruite.coutFatigue).
window.coutFatigueCarte = function(dataCarte, lanceur) {
    const base = parseInt(dataCarte && dataCarte.Fatigue) || 0;
    if (!dataCarte || !lanceur || typeof window.atoutRace !== "function") return base;
    const surcout = Number((window.atoutRace(lanceur) || {}).coutCarteMagieDistance) || 0;
    if (surcout <= 0) return base;
    const arme = String(dataCarte.Arme || "");
    const loin = /magie|distance/i.test(arme)
        || (typeof window.porteeReelleCarte === "function" && !!(window.porteeReelleCarte(dataCarte, lanceur) || {}).isRanged);
    return loin ? base + surcout : base;
};

// =========================================================================
//  CE QU'IL FAUT ÉCRIRE SUR LA LIGNE « DISTANCE » D'UNE CARTE
// =========================================================================
//  La portée d'une carte se lisait à DEUX endroits sur le même écran : la
//  ligne « Distance » de la carte, qui annonçait ce que le joueur avait posé
//  dans la Forge, et une ligne bleue ajoutée au-dessus, qui annonçait la portée
//  vraie. Deux nombres différents pour une seule et même chose.
//
//  Il n'y en a plus qu'un : la ligne existante est RÉÉCRITE avec la portée que
//  la carte aura vraiment, arme et atout de peuple compris. Et quand la carte
//  n'a pas de ligne de Distance alors qu'elle porte loin — c'est l'arme qui le
//  fait — la ligne est ajoutée, dans le même format que si elle y était.
//
//  Les deux fonctions ci-dessous sont la SEULE source de ce texte, et elles
//  servent aux deux lecteurs : la carte en grand (competences.js) et l'encart
//  de tour (combat.js). Deux copies finiraient par annoncer deux portées.
// =========================================================================

// Rien à annoncer quand la carte reste au contact : on ne va pas écrire
// « 1 hexagone » sur toutes les techniques du jeu.
window.distanceAAfficher = function(dataCarte, lanceur) {
    if (typeof window.porteeReelleCarte !== "function") return null;
    const p = window.porteeReelleCarte(dataCarte, lanceur);
    if (!p || p.portee <= 1) return null;
    return p;
};

// La formulation vient de la base, jamais d'ici : le jour où l'effet Distance
// dira « 1 case » au lieu de « 1 hexagone », la ligne ajoutée suivra.
window.gabaritTexteDistance = function() {
    const effets = window.EFFETS_BDD_CACHE || {};
    const distance = Object.keys(effets).map(k => effets[k])
                           .find(e => e && e.Nom === "Distance");
    return (distance && distance.Effet_Base) || "1 hexagone";
};

// Le texte d'origine est conservé mot pour mot : on n'y remplace que le NOMBRE.
// C'est ce qui garantit que la ligne réécrite ressemble à s'y méprendre à celle
// qu'elle remplace — et que la ligne ajoutée ressemble aux vraies.
window.texteDistanceReelle = function(texteOrigine, p) {
    const base = String(texteOrigine || window.gabaritTexteDistance());
    const avecNombre = /\d/.test(base)
        ? base.replace(/\d+(?:[.,]\d+)?/, String(p.portee))
        : (p.portee + " " + base).trim();
    return p.apportArme > 0
        ? avecNombre + " (dont " + p.apportArme + " de l'arme)"
        : avecNombre;
};

// L'icône du Saignement : une goutte de sang, dessinée ici (aucune image
// hébergée pour lui).
const ICONE_SAIGNEMENT = "data:image/svg+xml," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#2a0a0a" stroke="#c9a227" stroke-width="3"/>'
    + '<path d="M32 12 C32 12 18 30 18 39 a14 14 0 0 0 28 0 C46 30 32 12 32 12 Z" fill="#c4141c"/>'
    + '<path d="M26 38 a6 6 0 0 0 5 6" stroke="#ff8a8a" stroke-width="3" fill="none" stroke-linecap="round"/></svg>');
window.ICONE_SAIGNEMENT = ICONE_SAIGNEMENT;

const GABARITS_ETATS_EQUIPEMENT = {
    "Étourdi":        { duree: 2, icone: globalThis.IMAGES.url("img:ETOURDIT_2_j7w36h.png"), desc: "-30% Esquive/Parade, 20% de chance d'échec d'attaque." },
    "Immobilisation": { duree: 2, icone: globalThis.IMAGES.url("img:IMG_2076_vze0an.png"), desc: "Ne peut plus se déplacer volontairement, gagne 20 fatigue par tour immobilisé." },
    "Empoisonnement": { duree: 2, icone: globalThis.IMAGES.url("img:IMG_2083_pebnup.png"), desc: "10% de l'énergie max et 8% des PV max en dégâts bruts (aucune défense), en fin de manche. Pas de cumul.", estPoison: true, estDot: true },
    "Brûlé":          { duree: 2, icone: globalThis.IMAGES.url("img:IMG_2087_q6chof.png"), desc: "-50% de soins reçus, et 8% des PV max en dégâts magiques à chaque fin de manche (défense magique appliquée)." },
    "Glacé":          { duree: 2, icone: globalThis.IMAGES.url("img:IMG_2089_isgcrs.png"), desc: "Coût en fatigue du mouvement doublé, et 20% de dégâts physiques subis en plus." },
    "Saignement":     { duree: 2, icone: ICONE_SAIGNEMENT, desc: "8% des PV max en dégâts physiques à chaque fin de manche (armure appliquée), et chaque case de déplacement coûte 2 de fatigue de plus." },
    "Poussée":        { duree: 0, icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"), desc: "", estPoussee: true },
    "Traction":       { duree: 0, icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"), desc: "", estTraction: true },
    "Peur":           { duree: 0, icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"), desc: "", estPeur: true },
    "Provocation":    { duree: 2, icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"), desc: "Ne peut viser que celui qui l'a provoqué tant que l'état dure.", estProvocation: true }
};
window.GABARITS_ETATS_EQUIPEMENT = GABARITS_ETATS_EQUIPEMENT;

// Les attaques qui portent réellement un coup : ni soin, ni bouclier, ni
// purification. Ce sont les seules que l'arme peut enrichir.
function attaquesFrappantes(state) {
    return (state.attaques || []).filter(a => !a.isHeal && !a.isShield && (a.valeurBrute || 0) > 0);
}

// `armeDeLaCarte` est la catégorie d'arme de la technique (dataCarte.Arme).
// Elle décide de ce que la carte a le droit d'emprunter : une technique
// « Sans arme / Arme rp » ne prend ni les dégâts plats de l'épée qu'on ne
// dégaine pas, ni l'état que le gourdin resté à la ceinture inflige en
// frappant. L'armure, le bouclier, les bagues et les états du personnage, eux,
// continuent de compter — voir objets.js, qui porte la règle.
window.appliquerEquipementALaCarte = function(state, lanceur, armeDeLaCarte) {
    if (!state || !lanceur || state.equipementApplique) return;
    if (typeof window.bonusEquip !== "function") return;
    state.equipementApplique = true;   // une carte relancée ne doit pas cumuler deux fois

    const bonus = (cle) => (typeof window.bonusEquipPourCarte === "function")
        ? window.bonusEquipPourCarte(lanceur, cle, armeDeLaCarte)
        : window.bonusEquip(lanceur, cle);

    // Ce que la CLASSE ajoute aux cartes (app.js, ATOUTS_CLASSES) : +1 à
    // chaque soin du Médicus, la provocation du Protecteur, +1 aux tirs du
    // Pisteur.
    const atouts = (typeof window.atoutRace === "function") ? (window.atoutRace(lanceur) || {}) : {};

    const degatsTous = bonus("degats");
    const degatsPhys = bonus("degatsPhys");
    const degatsMag  = bonus("degatsMag");
    const soin       = bonus("soin") + (Number(atouts.bonusSoin) || 0);
    const bonusDegatsPct = bonus("degatsPct");
    // LE PISTEUR : +1 à chaque attaque d'une compétence à arme à distance.
    const bonusDistance = String(armeDeLaCarte || "").includes("Distance") ? (Number(atouts.bonusDistance) || 0) : 0;

    (state.attaques || []).forEach(attaque => {
        if (attaque.isShield) return;
        if (attaque.isHeal) {
            if (soin > 0 && (attaque.valeurBrute || 0) > 0) attaque.valeurBrute += soin;
            return;
        }
        if ((attaque.valeurBrute || 0) <= 0) return;
        // La bague de dégâts sert les attaques magiques ET les attaques
        // brutes (Nico) ; une attaque brute physique garde aussi les dégâts
        // physiques de l'arme.
        const estMagique = attaque.typeRes === "Magique";
        // LES TALENTS (talents.js) : Taillé pour la guerre et le Pugiliste en
        // physique, Archimage sur la magie, Langage arcanique sur la Distorsion
        // mentale, ex-Mots de pouvoir (qui ne prend pas l'Archimage).
        const estMotDePouvoir = (typeof window.estDistorsionMentale === "function" ? window.estDistorsionMentale(attaque.nom || "") : /distorsion|pouvoir/i.test(attaque.nom || ""));
        const talentDegats = estMotDePouvoir ? (Number(atouts.degatsMotsPouvoir) || 0)
            : estMagique ? (Number(atouts.degatsMagiques) || 0) : (Number(atouts.degatsPhysiques) || 0);
        // LES BLESSURES (blessures.js) : Entaille musculaire, Bras fracturé —
        // des dégâts en moins au corps à corps, jamais sous zéro.
        const blessureMelee = attaque.isRanged ? 0 : (Number(atouts.degatsMelee) || 0);
        attaque.valeurBrute = Math.max(0, attaque.valeurBrute + degatsTous + bonusDistance + (estMagique ? degatsMag : degatsPhys)
            + (attaque.brut && !estMagique ? degatsMag : 0) + talentDegats + blessureMelee);
        // Bénédiction offensive d'une bague de soin : un pourcentage en plus,
        // appliqué APRÈS les dégâts plats, comme un dernier multiplicateur.
        if (bonusDegatsPct > 0) attaque.valeurBrute = Math.round(attaque.valeurBrute * (1 + bonusDegatsPct / 100));
    });

    // LE PROTECTEUR PROVOQUE (v431) : Nico, « niveau 1 et niveau 5, le bonus passe de 10 %
    // à 5 %, mais devient une augmentation max ». Une augmentation max ne sert QUE l'effet du
    // même nom que porte le sort : +5 % (+10 % au niveau 5) par-dessus le max, sur une carte
    // qui provoque déjà ; une carte sans Provocation ne provoque plus.
    const provoc = Number(atouts.provocationAttaques) || 0;
    const dejaProvoc = provoc > 0 ? (state.alterations || []).find(a => a.nom === "Provocation" && (Number(a.chance) || 0) > 0) : null;
    if (dejaProvoc) {
        dejaProvoc.chance = Number(dejaProvoc.chance) + provoc;
        dejaProvoc.idProvocateur = lanceur.idPersonnage;
    }

    // LES TALENTS QUI POUSSENT LES ÉTATS (talents.js) : le Maître des éléments
    // sur Brûlé / Électrifié / Glacé, le Maître illusionniste sur Confusion /
    // Peur / Immobilisation — au-delà du plafond du grimoire (100 au plus).
    const pousserEtats = (noms, bonusPct) => {
        if (!(bonusPct > 0)) return;
        (state.alterations || []).forEach(alt => {
            if (noms.includes(alt.nom) && (alt.chance || 0) > 0) alt.chance = Math.min(100, (alt.chance || 0) + bonusPct);
        });
    };
    pousserEtats((window.ELEMENTS_MAGIQUES || []).map(e => e.etat), Number(atouts.chanceElementaire) || 0);
    pousserEtats(window.ETATS_CHARISME_TALENT || ["Confusion", "Peur", "Immobilisation"], Number(atouts.chanceEtatsCharisme) || 0);
    // LE PUGILISTE VARGEN : +15 % de faire saigner sur TOUS ses sorts —
    // en plus du Saignement de la carte, ou un Saignement à lui s'il n'y en a
    // pas. Nico : « Pour la race Vargen > le boost qui leur boost
    // l'empoisonnement, mettre plutôt le même boost pour le saignement. »
    // (v427) Nico : « Wargen, talent pugilat > +15 % de saignement (pas max)
    // sur tous les sorts, à la place d'empoisonnement. » Les sorts magiques
    // aussi, et le +15 ne compte pas dans le max du grimoire (le jet,
    // chanceFaceA dans moteur_pur.js, ne tire de toute façon jamais au-delà
    // de 100). (v429) « Retire la condition pour les sorts : c'est juste quand
    // il y a un dégât physique, avec mains nues » : une carte qui frappe
    // physiquement le demande à mains nues (chanceSaignementPhysique, talents.js) ;
    // un sort qui ne frappe que par la magie l'a toujours (chanceSaignementSort).
    const talentSaignement = (Number(atouts.chanceSaignementPhysique) || 0) + (Number(atouts.chanceSaignementSort) || 0) > 0;
    const frappes = talentSaignement ? attaquesFrappantes(state) : [];
    const physique = frappes.some(a => a.typeRes !== "Magique");
    const saignementTalent = physique ? (Number(atouts.chanceSaignementPhysique) || 0) : (Number(atouts.chanceSaignementSort) || 0);
    // (v431) Nico : « pugilat : retire l'augmentation de 15 % de saignement et mets à la place
    // une augmentation max de 10 % » — seulement sur le Saignement que porte le sort (plus de
    // Saignement ajouté à une carte qui n'en a pas).
    if (saignementTalent > 0 && frappes.length > 0) {
        const saignement = (state.alterations || []).find(a => a.nom === "Saignement" && (Number(a.chance) || 0) > 0);
        if (saignement) saignement.chance = Number(saignement.chance) + saignementTalent;
    }

    // (v476) LES ÉTATS DE L'ÉQUIPEMENT SONT DES AUGMENTATIONS MAX (tableau de
    // Nico : « +5 % de chance de saignement max »). Comme celle du Protecteur ou
    // du Pugiliste, une augmentation max ne sert QUE l'état du même nom que la
    // carte porte déjà : elle s'ajoute à sa chance, par-dessus le plafond du
    // grimoire (le jet ne tire jamais au-delà de 100, chanceFaceA). Une carte
    // sans cet état ne le gagne pas. Seule une carte qui se sert de l'arme y a
    // droit (etatsEquipementPourCarte) ; plusieurs sources s'additionnent.
    const etatsArme = typeof window.etatsEquipementPourCarte === "function"
        ? window.etatsEquipementPourCarte(lanceur, armeDeLaCarte)
        : (typeof window.etatsEquipement === "function" ? window.etatsEquipement(lanceur) : []);
    etatsArme.forEach(e => {
        const plus = Number(e.chance) || 0;
        if (plus <= 0) return;
        (state.alterations || []).forEach(a => {
            if (a.nom === e.etat && (Number(a.chance) || 0) > 0) a.chance = Number(a.chance) + plus;
        });
    });
};

// Ce que l'équipement laisse DERRIÈRE une carte : l'élan d'initiative gagné en
// frappant, les bénédictions posées sur ceux qu'on vient de soigner, et le pas
// de retraite offert par certaines armes. Tous des états temporaires ordinaires
// : ils portent un "bonusEquip" que window.bonusEquip additionne aux stats, et
// s'éteignent tout seuls quand la transition de round épuise leur durée.
window.appliquerSuitesEquipement = async function(action, jeSuisLAuteur) {
    const jets = (action && action.jets) || {};
    const buffs = jets.equipLanceur || [];
    const benedictions = jets.equipBenedictions || [];
    const pasOfferts = jets.equipPasOfferts || 0;
    if (buffs.length === 0 && benedictions.length === 0 && pasOfferts === 0) return;

    const poser = async (idCombattant, etat) => {
        const cible = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idCombattant);
        if (!cible) return;
        const etats = [...(cible.Etats_Alteres || [])];
        const existant = etats.find(e => e.nom === etat.nom);
        if (existant) {
            existant.duree = Math.max(existant.duree || 0, etat.duree);
            existant.bonusEquip = etat.bonusEquip;
        } else {
            etats.push(etat);
        }
        cible.Etats_Alteres = etats;
        if (jeSuisLAuteur) {
            await updateDoc(window.refCombattant(idCombattant), { Etats_Alteres: etats })
                .catch(e => console.error("État d'équipement :", e));
        }
        const tk = window.TOKENS_VTT_DATA[idCombattant];
        if (tk) window.afficherMessageFlottantHex(tk.q, tk.r, etat.nom + " !", "#ffd700");
    };

    for (const buff of buffs) {
        await poser(action.idLanceur, {
            nom: "Élan", duree: buff.tours || 2,
            bonusEquip: { initiative: buff.initiative || 0 },
            icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"),
            desc: `+${buff.initiative || 0} d'initiative sur les prochaines cartes.`
        });
    }

    if (benedictions.length > 0) {
        const soignes = [...new Set((action.attaques || [])
            .filter(a => a.isHeal).flatMap(a => a.cibles || []))];
        for (const beni of benedictions) {
            const bonus = {};
            if (beni.resPhys) bonus.resPhys = beni.resPhys;
            if (beni.resMag) bonus.resMag = beni.resMag;
            if (beni.degatsPct) bonus.degatsPct = beni.degatsPct;
            if (beni.initiative) bonus.initiative = beni.initiative;   // (v492) la hâte, sur le personnage soigné
            const detail = [beni.resPhys ? `+${beni.resPhys}% résistance physique` : null,
                            beni.resMag ? `+${beni.resMag}% résistance magique` : null,
                            beni.degatsPct ? `+${beni.degatsPct}% de dégâts` : null,
                            beni.initiative ? `+${beni.initiative} d'initiative` : null].filter(Boolean).join(", ");
            for (const id of soignes) {
                await poser(id, { nom: "Béni", duree: beni.tours || 1, bonusEquip: bonus,
                                  icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"), desc: detail });
            }
        }
    }

    // Le pas de retraite : les premières cases du prochain déplacement ne
    // coûtent rien (cf. mouvement.js). L'état dure le tour, pas plus.
    if (pasOfferts > 0) {
        await poser(action.idLanceur, {
            nom: "Repli", duree: 1, bonusEquip: { hexApresAttaque: pasOfferts },
            icone: globalThis.IMAGES.url("img:bandeau_carte_normal_qlziou.png"),
            desc: `${pasOfferts} case(s) de déplacement gratuite(s) après avoir frappé.`
        });
    }
};

window.declencherResolution = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const state = window.ETAT_CIBLAGE;
    // Une Traction répartie part en autant de Tractions que de cibles.
    window.eclaterTractionRepartie(state);

    document.querySelectorAll(".bulle-validation-cible").forEach(el => el.style.display = "none");
    const bulleZone = document.getElementById("bulle-validation-zone");
    if (bulleZone) bulleZone.style.display = "none";
    document.querySelectorAll(".coche-valider-zone").forEach(el => el.remove());

    const idLanceur = window.lanceurDuCiblage();
    if (!idLanceur) {
        console.error("Résolution sans lanceur : le ciblage ne dit pas qui joue.");
        return;
    }
    // Ce qui ne se pose que sur soi (le Contre) part sur le lanceur, quelle
    // que soit la cible retenue pour le reste de la carte.
    (state.alterations || []).forEach(a => { if (a && a.soiSeulement) a.cibles = [idLanceur]; });

    // 🔻 COUP CRITIQUE — un jet invisible par carte jouée, réservé aux héros 🔻
    // Tiré ICI, une seule fois, puis embarqué dans l'action : chaque navigateur
    // rejoue l'animation de son côté, et s'il relançait son propre dé, les
    // joueurs ne verraient pas tous le même coup partir.
    // Les créatures n'y ont pas droit : elles frappent toujours normalement.
    let critique = false;
    const lanceurCrit = (window.PERSOS_PARTIE || []).find(p => p.idPersonnage === idLanceur);
    if (lanceurCrit && !window.estUneCreature(lanceurCrit, idLanceur)) {
        const chanceCrit = window.critiqueCombattant(lanceurCrit);
        const jetCrit = Math.floor(Math.random() * 100) + 1;
        critique = jetCrit <= chanceCrit;
        console.log(`🎲 Jet de critique de ${lanceurCrit.prenom || idLanceur} : ${jetCrit} (Chance : ${chanceCrit}%)`
                    + (critique ? " → CRITIQUE !" : ""));
    }

    // L'arme et l'armure enrichissent la carte AVANT que les dés ne tombent et
    // avant la diffusion : les dégâts plats et les états ajoutés partent donc
    // dans l'action, identiques pour tous les postes.
    window.appliquerEquipementALaCarte(state, lanceurCrit, state.armeDeLaCarte);

    // ON DEMANDE, ON NE RÉSOUT PAS.
    //
    // Le point de coupure est ici, et il est choisi : la carte est enrichie par
    // l'équipement et ses cibles sont arrêtées (y compris redirigées par la
    // Confusion), mais AUCUN dé n'est encore tombé. Les dés, le critique, les
    // esquives, les dégâts et les états sont tirés par le cerveau — une fois,
    // pour les trois écrans.
    //
    // C'est ce qui tue les dégâts doublés à la racine : il n'y a plus de
    // « poste auteur » à distinguer d'un poste qui rejoue, plus de
    // RESOLUTIONS_LOCALES, plus de timestamp à reconnaître. Personne ne résout
    // deux fois, parce qu'un seul résout.
    //
    // L'enrichissement par l'équipement, lui, reste ici : il ne dépend que de
    // la fiche du joueur qui joue sa propre carte, un seul poste l'exécute, et
    // il ne peut donc pas diverger. C'est une couture assumée, à ramener dans
    // le noyau avec le reste.
    if (window.regimeDemande && window.regimeDemande.actif()) {
        try {
            // LA ZONE PERSISTANTE PART AVEC LA CARTE, elle ne s'écrit plus à
            // côté. creerZonePersistante posait la nappe directement dans
            // Combat_VTT et dans ZONES_PERSISTANTES, sans passer par le
            // cerveau : l'état du combat ne la connaissait donc pas, et
            // personne ne pouvait marcher dedans — le feu était un décor.
            //
            // On marque ici les altérations qui font zone (la table vit côté
            // jeu, le noyau ne la connaît pas) et on envoie les cases visées.
            const TYPES = window.TYPES_ZONES_PERSISTANTES || {};
            const alterations = (state.alterations || []).map(a => (
                TYPES[a.nom] ? { ...a, persistante: true, typeZone: TYPES[a.nom] } : a
            ));

            // L'emprise : l'AoE complète si la carte porte un mod Zone, sinon la
            // seule case de chaque cible.
            let zoneHexes = [];
            if (state.persistanceTerrain) {
                if (state.isZone && Array.isArray(state.zoneHexesFinaux) && state.zoneHexesFinaux.length > 0) {
                    zoneHexes = state.zoneHexesFinaux.map(h => ({ q: h.q, r: h.r }));
                } else {
                    const ids = new Set();
                    (state.attaques || []).forEach(a => (a.cibles || []).forEach(c => ids.add(c)));
                    (state.alterations || []).forEach(a => (a.cibles || []).forEach(c => ids.add(c)));
                    ids.forEach(id => {
                        const tk = (window.TOKENS_VTT_DATA || {})[id];
                        if (tk) zoneHexes.push({ q: tk.q, r: tk.r });
                    });
                }
            }

            await window.regimeDemande.carte(idLanceur, {
                idCarte: state.idCarte,
                attaques: (state.attaques || []).map(a => soinAuLanceur(state, a) ? { ...a, cibles: [idLanceur] } : a),   // (v558) le soin, sur le lanceur
                alterations,
                // La carte dit son coût (voir carteConstruite). Les deux
                // sources d'avant restent en secours, pour un état de ciblage
                // fabriqué ailleurs — mais la première est désormais toujours
                // renseignée, y compris à zéro, d'où le test explicite : un
                // `||` ferait retomber une carte gratuite sur la globale.
                coutFatigue: parseInt(state.coutFatigue !== undefined && state.coutFatigue !== null
                                      ? state.coutFatigue
                                      : (state.fatigue || window.COUT_COMPETENCE_SELECTIONNEE)) || 0,
                persistanceTerrain: !!state.persistanceTerrain,
                zoneHexes,
                // L'emprise d'une attaque de zone : ses cases flamboient à
                // l'écran (animations_jeu.js), qu'elle laisse une nappe ou non.
                zoneVisee: (state.isZone && Array.isArray(state.zoneHexesFinaux))
                    ? state.zoneHexesFinaux.map(h => ({ q: h.q, r: h.r })) : [],
                trajet: state.trajet,
                repli: (state.repli && state.repliChoisi)
                    ? { ...state.repli, vers: state.repliChoisi } : null,
                bond: (state.bondApresAttaque && state.bondChoisi)
                    ? { vers: state.bondChoisi, portee: state.bondApresAttaque.portee } : null
            });
        } catch (e) {
            console.error("Demande de carte :", e);
        }
        window.nettoyerCiblage();
    }
};

// Si la carte porte un Bond placé APRÈS l'attaque/altération, on le déclenche juste après
// avoir lancé la résolution de celle-ci (le jet est déjà figé côté serveur) : l'ordre de la
// carte est respecté, et le saut interactif ne bloque jamais le lancement de l'attaque.
window.declencherResolutionAvecBondEventuel = async function() {
    // LE TIR PRÉCIS VISÉ (et le Charme fratricide, le Baiser du vampire, le
    // Transfert) : sa cible part au cerveau comme technique de classe.
    const ciblage = window.ETAT_CIBLAGE;
    const visee = ciblage && (ciblage.techniqueClasse === "CLASSE_TIR_PRECIS"
                              || (window.TECHNIQUES_VISEES || {})[ciblage.techniqueClasse]);
    if (visee) {
        const idCible = ciblage.cibleUnique
            || ((ciblage.alterations || []).find(a => (a.cibles || []).length) || { cibles: [] }).cibles[0];
        if (!idCible) {
            const t = (window.TECHNIQUES_CLASSE || {})[ciblage.techniqueClasse] || {};
            return alert(`${t.Nom || "Technique"} : touchez ${ciblage.techniqueClasse === "CLASSE_TIR_PRECIS" ? "l'ennemi à immobiliser" : "votre cible"}.`);
        }
        const idLanceur = window.lanceurDuCiblage();
        const idCarte = ciblage.idCarte;
        window.nettoyerCiblage();
        if (window.regimeDemande && typeof window.regimeDemande.techniqueClasse === "function") {
            window.regimeDemande.techniqueClasse(idLanceur, idCarte, idCible);
        }
        return;
    }
    // L'attaque est visée, mais la carte porte aussi un soin à viser à part :
    // on ouvre la seconde phase au lieu de résoudre.
    if (window.passerAuCiblageDuSoutien()) return;
    const bondEnAttente = window.ETAT_CIBLAGE && window.ETAT_CIBLAGE.bondApresAttaque;
    // LE REPLI SE CHOISIT AVANT D'ENVOYER LA CARTE. Il se joue après l'attaque,
    // mais la carte clôt le tour : une demande envoyée après elle serait
    // refusée. La case part donc avec la carte, et le cerveau fait marcher le
    // lanceur une fois l'attaque jouée.
    // LE BOND APRÈS L'ATTAQUE, MÊME RÈGLE QUE LE REPLI. Il était demandé au
    // cerveau APRÈS la carte — qui venait de clore le tour : « c'est au tour
    // de X », refusé, et le saut n'avait jamais lieu. La case se choisit
    // maintenant avant l'envoi et part avec la carte.
    const etatRepli = window.ETAT_CIBLAGE;
    if (etatRepli?.apres?.length) {
        const suite = await choisirTrajetCarte(etatRepli.idLanceur,etatRepli.apres,etatRepli.origineLanceur);
        etatRepli.trajet.push(...suite.map(pas=>({...pas,apres:true})));
        etatRepli.apres = [];
    }
    if (etatRepli && bondEnAttente && !etatRepli.bondChoisi) {
        const saut = await window.resoudreBondInteractif(bondEnAttente.idLanceur, bondEnAttente.portee,
                                                         { choisirSeulement: true });
        etatRepli.bondChoisi = (saut && saut.q !== undefined) ? { q: saut.q, r: saut.r } : null;
    }
    if (etatRepli && etatRepli.repli && !etatRepli.repliChoisi) {
        const idRepli = etatRepli.idLanceur;
        // Après un Bond de fin de carte, le repli part de la case d'atterrissage.
        etatRepli.repliChoisi = await window.choisirCaseRepli(idRepli, etatRepli.repli.portee,
                                                              etatRepli.bondChoisi || etatRepli.origineLanceur);
    }
    await window.declencherResolution();
};

// =========================================================================
//  GRANDE SUPPRESSION — l'ancien moteur d'animation et de dégâts
// =========================================================================
//  Ici vivait window.jouerAnimationMoteur (828 lignes) : le tirage des dés en
//  local, l'application des dégâts/soins/états, l'écriture Personnages et
//  Monstres, et l'animation à l'écran — tout ce que declencherResolution
//  écrivait autrefois dans Action_Moteur pour que chaque poste le rejoue de
//  son côté. Le régime cerveau a remplacé cette étape entière : resoudreCarte
//  (moteur_pur.js) calcule une fois, pour tout le monde, et appliquerEtape /
//  appliquerEntree (combat_etat.js) rejouent le résultat sans un seul dé —
//  ce que cette fonction essayait d'imiter avec RESOLUTIONS_LOCALES et des
//  jets partagés est aujourd'hui garanti par construction.
//
//  window.RESOLUTIONS_LOCALES et window.ANIMATION_MOTEUR_EN_COURS restent
//  déclarés (plus haut dans ce fichier / dans app.js) mais ne sont plus
//  jamais alimentés : leurs derniers lecteurs vivants (monstres_ia.js,
//  attendreFinResolution) étaient déjà inatteignables sous le régime cerveau
//  avant cette suppression — RESOLUTIONS_LOCALES ne grossit plus depuis que
//  declencherResolution ne l'utilise plus (voir plus haut).

