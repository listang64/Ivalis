// =========================================================================
//  IVALIS — LES COMBATS DU RÉCIT (v278)
// =========================================================================
//  Nico : « maintenant nous allons connecter les combats au RP ». Le récit
//  lance le combat, l'IA le prépare, on combat, et le récit reprend.
//
//  1. LA DÉTECTION. Le MJ vient de répondre : MIA_COMBAT lit les dernières
//     actions des joueurs et cette réponse — une agression, une embuscade,
//     une action qui mène au combat ? Elle tourne pendant que les joueurs
//     lisent le parchemin, en même temps que les IA d'arrière-plan (Nico :
//     « 2. Ok ») ; la fin du parchemin attend son verdict (« Le destin
//     hésite… »), puis montre le bouton COMBATTRE — ou se referme.
//
//  2. LA PRÉPARATION, sur le poste qui a lancé le MJ (un autre poste qui a
//     les clés reprend s'il disparaît, comme pour les POI). Chaque étape écrit
//     son résultat dans la partie (Combat_RP) : celui qui reprend repart de là.
//       · la remise à zéro : l'arène est mise de côté et le plateau vidé (le
//         combat du récit prend le plateau, Nico : « 1. Ok ») ;
//       · MIA_CHAMP_DE_BATAILLE : les 15 derniers messages, le lieu (ou, dans
//         la nature, le terrain et la région) → la description détaillée du
//         lieu du combat ;
//       · la carte : le style de Paramètres > Instructions IA (« Style map
//         crea », lu par son titre, jamais écrit ici) + cette description,
//         dessinée comme les portraits des héros (gpt-image-2, qualité
//         medium) ;
//       · MIA_ENNEMIS : qui affronte les héros, combien (→ Apparition 1 à 4),
//         puis, le cas tiré au sort selon les règles des apparitions (Nico :
//         « 6. Non, aléatoire selon les règles d'apparitions »), un nom et une
//         apparence pour chaque créature — renforts compris ;
//       · les pions : directement depuis l'apparence (« 5. Token direct »),
//         depuis son portrait pour un PNJ nommé qui en a un ;
//       · la grille : une boîte pour les joueurs en mode DEV, la main à Nico
//         puis à Ben s'ils sont là (« 4. Tous ceux en mode dev la voient,
//         priorité à Nico et Ben ») ; elle les attend, sans minuteur (v279) ;
//       · MIA_TERRAIN_COMBAT (v287) : la carte nue → des cadres autour des
//         murs, des zones infranchissables, du terrain difficile ; le jeu les
//         passe sur la grille (avec ses garde-fous) ;
//       · MIA_SPAWN : la carte aux cases teintées et les 6 derniers messages →
//         les repères des héros et des ennemis, les entrées des renforts (en
//         coordonnées sur l'image) ;
//       · le déploiement : les héros, puis la rencontre (son butin se prépare
//         dès lors, comme dans l'arène).
//
//  3. LE COMBAT : celui de l'arène, tel quel. Le chat ne s'écrit plus et le
//     MJ se tait (« 3. Ok ») ; un bandeau « Combat en cours » y mène.
//
//  4. LA FIN : victoire, sa dernière fenêtre de butin quittée ; défaite, son
//     grand « Défaite » passé. Chacun revient au récit ; quand TOUS les
//     joueurs du combat sont revenus (v279 : sinon, le récit reste en pause),
//     UN poste réveille le MJ avec l'issue, les blessures, le lieu saccagé.
//
//  Toutes les IA de texte prennent la seconde clé Gemini (cles_gemini.js).
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import {
    doc, getDoc, getDocs, setDoc, updateDoc, addDoc, collection, query, where, orderBy,
    runTransaction, deleteField
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
const idJoueur = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || "INVITE"; } catch (e) { return "INVITE"; } };
const nomJoueur = () => (window.COMPTE_JOUEUR && window.COMPTE_JOUEUR.nom) || idJoueur();
const SESSION = Math.random().toString(36).slice(2, 8);
const moi = () => idJoueur() + ":" + SESSION;
const attendre = (ms) => new Promise(r => setTimeout(r, ms));
const echapper = (t) => String(t === undefined || t === null ? "" : t)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const normaliser = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
const sansHtml = (t) => String(t || "").replace(/<img[^>]*>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
const refPartie = () => doc(db, "Systeme_Parties", window.ID_PARTIE_COURANTE);
const refVTT = () => doc(db, "Combat_VTT", window.ID_PARTIE_COURANTE);
const AUTEUR_DESTIN = { Auteur_ID: "DESTIN", Auteur_Nom: "Destin", Auteur_Couleur: "#c2a878" };

// LES RÉGLAGES, en un seul endroit (les bancs les raccourcissent).
const R = window.REGLAGES_COMBAT_RP = {
    messagesLieu: 15,          // Nico : « les 15 derniers messages du chatbox »
    messagesSpawn: 6,          // Nico : « les 6 derniers messages du RP »
    tailleCarte: "1536x1024",  // paysage, comme l'écran de l'iPad
    qualiteCarte: "medium",    // celle des portraits des héros
    visuelsMax: 5,             // au plus cinq pions différents à dessiner
    pionsEnParallele: 2,
    battementMs: 15000,        // le poste qui prépare dit qu'il est là
    relaisMs: 60000,           // au-delà, un autre poste reprend
    narrationApresMs: { victoire: 1500, defaite: 1500 },
    abandonMs: 20000,          // le combat a disparu du plateau (réinitialisé)
    narrationBloqueeMs: 180000
};

// LE GRIMOIRE DES RACES (v309). Nico : « le descriptif des races est inscrit
// dans la BDD, je les rentre dans les Paramètres, onglet Race ». Les fiches de
// Monde_Races (Nom, Descriptif_Physique, Place_Monde) sont relues à chaque
// combat (une modification dans les Paramètres compte au combat suivant), et
// window.contexteEnnemisIvalis (lore_ivalis.js) les donne aux IA des ennemis.
let racesEnLecture = null;
window.chargerRacesDuMonde = function () {
    if (racesEnLecture) return racesEnLecture;
    racesEnLecture = (async () => {
        try {
            const snap = await getDocs(query(collection(db, "Monde_Races")));
            const races = [];
            snap.forEach(d => { const x = d.data() || {}; if (String(x.Nom || "").trim()) races.push({ Nom: x.Nom, Descriptif_Physique: x.Descriptif_Physique || "", Place_Monde: x.Place_Monde || "" }); });
            if (races.length) window.RACES_MONDE = races;
            console.log(`📖 [Races] ${races.length} race(s) du Grimoire : ${races.map(r => r.Nom).join(", ")}.`);
        } catch (e) { console.warn("📖 [Races] Grimoire des Races illisible :", e); }
        return window.RACES_MONDE || [];
    })().finally(() => { racesEnLecture = null; });
    return racesEnLecture;
};

// La description d'un pion à dessiner, complétée par l'apparence que le
// Grimoire donne au peuple qu'elle nomme (« un Vargen… » → son descriptif).
function descriptionAvecRace(description) {
    const texte = String(description || "").trim();
    if (!texte || typeof window.racesNommeesDans !== "function") return texte;
    const races = window.racesNommeesDans(texte).slice(0, 2);
    if (!races.length) return texte;
    return texte + " " + races.map(r => `(What a ${r.nom} looks like in this world: ${r.physique})`).join(" ");
}
window.descriptionPionAvecRace = descriptionAvecRace;

// (v367) LE PEUPLE D'UN VISUEL : celui que l'IA donne s'il est de la liste du
// Grimoire (« bete », « mythe » : une bête ou une créature antique), sinon le
// premier peuple que sa description nomme ; "" si aucun.
function peupleDuVisuel(propose, description) {
    const liste = typeof window.peuplesDuMonde === "function" ? window.peuplesDuMonde() : [];
    const sansAcc = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const p = sansAcc(propose);
    if (p === "bete" || p === "mythe") return p;
    const trouve = liste.find(r => sansAcc(r.nom) === p) || liste.find(r => p && (sansAcc(r.nom).startsWith(p) || p.startsWith(sansAcc(r.nom))));
    if (trouve) return trouve.nom;
    const nommes = typeof window.racesNommeesDans === "function" ? window.racesNommeesDans(description || "") : [];
    return nommes.length ? nommes[0].nom : "";
}
window.peupleDuVisuelCombatRP = peupleDuVisuel;
// (v367, Nico : « le visuel était celui d'un homme avec des cornes : chaque token,
// même les renforts, doit suivre les races de mon monde ») : le peuple et son
// apparence (le Grimoire des Races) passent EN TÊTE de la description du pion.
function descriptionDuPion(v) {
    const d = String((v && v.Description) || "").trim();
    const liste = typeof window.peuplesDuMonde === "function" ? window.peuplesDuMonde() : [];
    const r = v && v.Peuple ? liste.find(x => x.nom === v.Peuple) : null;
    if (r && r.physique) {
        return `A ${r.nom}, one of this world's own peoples. What every ${r.nom} looks like (follow it exactly, skin, face, head and body traits): ${r.physique}. `
            + `Do not turn them into a generic human, nor add horns, animal features or any trait the ${r.nom} description does not have. This individual: ${d}`;
    }
    return descriptionAvecRace(d);
}
window.descriptionDuPionCombatRP = descriptionDuPion;

// (v367, Nico : « pour la génération des images dans le RP, quand il y a des ennemis
// dans l'image, qu'elle prenne en compte le descriptif qu'on envoie à l'IA pour leurs
// tokens ») : les ennemis du combat en cours (ou du dernier de cette séance), un par
// visuel : leurs noms et la description de leur pion.
let derniersEnnemis = null;
window.ennemisDecritsCombatRP = function () {
    const c = etat();
    const e = (c && c.Ennemis) || derniersEnnemis;
    if (!e || !e.Visuels) return [];
    const creatures = [...((e.Tirage && e.Tirage.depart) || []), ...((e.Tirage && e.Tirage.renforts) || [])];
    return Object.keys(e.Visuels).map(cle => ({
        noms: [...new Set(creatures.filter(x => x && x.visuel === cle).map(x => x.nom).filter(Boolean))],
        description: descriptionDuPion(e.Visuels[cle])
    })).filter(x => x.description);
};

// =========================================================================
//  1. L'ÉTAT (Systeme_Parties/{id}.Combat_RP)
// =========================================================================
//  { Id, Etat: "detection" | "aucun" | "preparation" | "en_cours" | "narration",
//    Message (l'horodatage du message du MJ jugé), Raison, Adversaires,
//    Createur { id, t }, Remise, Lieu { Titre, Description, Interieur },
//    Carte, Carte_Le, Grille { Taille, Par, Le }, Ennemis { Apparition, Tirage, Visuels },
//    Tokens { cle: url }, Peinture { murs, inaccessibles, difficiles },
//    Peint, Deploye, ID_Rencontre, Issue, Narrateur }
let partieVue = null;
const lirePartieVue = () => partieVue || window.PARTIE_DATA || {};
const etat = (p) => (p || lirePartieVue()).Combat_RP || null;

window.combatRPActif = (p) => { const c = etat(p); return !!c && ["preparation", "en_cours", "narration"].includes(c.Etat); };
window.combatRPEnPreparation = (p) => (etat(p) || {}).Etat === "preparation";

// Une écriture pointée, aussitôt vue ici (l'écoute de la partie la rapportera).
function appliquerPointe(objet, champs) {
    Object.entries(champs).forEach(([cle, v]) => {
        const parts = cle.split(".");
        let o = objet;
        for (let i = 0; i < parts.length - 1; i++) {
            if (!o[parts[i]] || typeof o[parts[i]] !== "object") o[parts[i]] = {};
            o = o[parts[i]];
        }
        const f = parts[parts.length - 1];
        if (v && typeof v === "object" && v._methodName === "deleteField") delete o[f];
        else if (v && v.__supprimer) delete o[f];
        else o[f] = v;
    });
}
async function maj(champs) {
    await updateDoc(refPartie(), champs);
    const p = partieVue || window.PARTIE_DATA;
    if (p) appliquerPointe(p, champs);
}
// Une transaction sur la partie : `fn(data)` rend { maj, resultat } ou null.
async function transaction(fn) {
    if (!window.ID_PARTIE_COURANTE) return null;
    try {
        const r = await runTransaction(db, async (tx) => {
            const snap = await tx.get(refPartie());
            const data = snap && snap.exists() ? snap.data() : {};
            const x = fn(data || {});
            if (!x) return null;
            if (x.maj && Object.keys(x.maj).length) tx.update(refPartie(), x.maj);
            return { resultat: x.resultat === undefined ? true : x.resultat, maj: x.maj };
        });
        if (!r) return null;
        const p = partieVue || window.PARTIE_DATA;
        if (p && r.maj) appliquerPointe(p, r.maj);
        return r.resultat;
    } catch (e) {
        console.error("Combat du récit :", e);
        return null;
    }
}
async function lirePartie() {
    const snap = await getDoc(refPartie());
    return snap && snap.exists() ? snap.data() : {};
}
const aLesCles = () => {
    const l = (k) => { try { return (localStorage.getItem(k) || "").trim(); } catch (e) { return ""; } };
    return !!(window.cleGemini ? window.cleGemini("combat") : l("ivalis_GEMINI_API_KEY"))
        && !!l("ivalis_OPENAI_API_KEY") && !!l("ivalis_CLOUDINARY_CLOUD_NAME")
        && !!l("ivalis_CLOUDINARY_API_KEY") && !!l("ivalis_CLOUDINARY_API_SECRET");
};

// =========================================================================
//  2. LES IA DE TEXTE (seconde clé, JSON)
// =========================================================================
// `narrateur` (v312) : le modèle du Narrateur (le payant, avec sa réflexion), et
// Flash-Lite s'il est refusé.
async function demanderJSON({ systeme, texte, image, temperature, narrateur }) {
    if (typeof window.fetchGemini !== "function" || !window.cleGemini("combat")) throw new Error("Aucune clé Gemini");
    const parts = [{ text: texte }];
    if (image) parts.push({ inline_data: { mime_type: "image/jpeg", data: image } });
    const corps = (avecReflexion) => {
        const generationConfig = { temperature: temperature === undefined ? 0.4 : temperature, responseMimeType: "application/json" };
        if (avecReflexion) generationConfig.thinkingConfig = { thinkingLevel: avecReflexion };
        return JSON.stringify({ systemInstruction: { parts: [{ text: systeme }] }, contents: [{ role: "user", parts }], generationConfig });
    };
    let res = null;
    if (narrateur && typeof window.reglagesNarrateur === "function") {
        const r = window.reglagesNarrateur(), fiche = (window.MODELES_NARRATEUR || []).find(m => m.id === r.modele);
        res = await window.fetchGemini("combat", corps(fiche && fiche.reflexion ? r.reflexion : null), { modele: r.modele });
        if (!res.ok) { console.warn(`[Combat du récit] ${r.modele} refusé (${res.status}) : Flash-Lite prend le relais.`); res = null; }
    }
    if (!res) res = await window.fetchGemini("combat", corps(null));
    const data = await res.json();
    if (!res.ok || data.error) throw new Error((data.error && data.error.message) || `Gemini ${res.status}`);
    if (typeof window.ajouterTokens === "function" && data.usageMetadata) window.ajouterTokens(data.usageMetadata.totalTokenCount || 0);
    const brut = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
    const debut = brut.indexOf("{"), fin = brut.lastIndexOf("}");
    return JSON.parse(debut >= 0 && fin > debut ? brut.slice(debut, fin + 1) : brut);
}

// Les derniers messages du chat, lisibles (sans les dates du parchemin).
async function lireMessages(n) {
    const snap = await getDocs(query(collection(db, "Messages_Chat"), where("ID_Partie", "==", window.ID_PARTIE_COURANTE), orderBy("Timestamp", "asc")));
    const liste = [];
    snap.forEach(d => liste.push(d.data()));
    return liste.filter(m => m && !["Date", "Système", "Date_En_Jeu"].includes(m.Auteur_Nom) && m.Auteur_ID !== "Date")
        .slice(-n).map(m => `${m.Auteur_Nom || "?"} : ${sansHtml(m.Texte)}`).join("\n");
}

// v306 : Nico, « pour lancer une génération de combat, dis bien à l'IA qu'il
// doit y avoir une intention de combattre : des ennemis à l'air menaçant
// peuvent être marchandés, soudoyés… plein de choses pour esquiver un combat.
// On lance le combat dès qu'il y a dans le RP un acte agressif évident. »
const PROMPT_COMBAT = `Tu es MIA_COMBAT, l'arbitre d'un jeu de rôle tactique (Antique Fantastique). Tu lis les dernières actions des joueurs et la dernière réponse du Maître du Jeu, et tu décides si un COMBAT TACTIQUE commence MAINTENANT.

Un combat ne commence QUE sur un ACTE AGRESSIF ÉVIDENT, une vraie intention de se battre passée à l'acte. Des ennemis menaçants, armés, hostiles ne suffisent pas : on peut encore marchander avec eux, les soudoyer, les convaincre, les intimider, les tromper, fuir, se cacher, se rendre… Tant qu'une de ces issues reste ouverte et que personne n'a frappé, ce n'est pas un combat.

C'EST UN COMBAT (combat = true) quand, dans ces messages :
- un héros attaque pour de bon : il frappe, tire, lance un sort offensif sur quelqu'un (ou quelque chose) capable de se défendre ;
- quelqu'un ou quelque chose attaque réellement les héros : il frappe, tire, bondit sur eux, déclenche une embuscade ;
- les deux camps en viennent aux mains : le premier coup est porté, ou un duel accepté commence.

CE N'EST PAS UN COMBAT (combat = false) :
- des ennemis qui menacent, encerclent, barrent la route, sortent leurs armes, exigent un péage ou une reddition — sans avoir encore frappé ;
- des menaces, une tension, une négociation, un marchandage, une tentative de corruption, une intimidation, un bluff ;
- un combat déjà terminé, raconté au passé, ou réglé en une phrase par le MJ ;
- une bagarre entre PNJ qui n'implique pas les héros, un entraînement, une démonstration, une chasse sans danger ;
- une simple intention (« je m'apprête à… », « je pose la main sur mon épée ») que personne n'a encore mise à exécution.

ATTENTION : le livre raconte toujours une attaque comme une TENTATIVE dont l'issue se jouera aux dés (« Thorin se jette sur l'homme pour tenter de le frapper », « elle tente de le poignarder »). C'est une attaque PORTÉE, pas une intention : c'est un combat (combat = true), même si la cible n'a pas encore riposté et même si c'est un PNJ jusque-là amical. De même pour le joueur qui écrit « j'attaque X », « je frappe X ».

Dans le doute, réponds false : un combat lancé à tort coupe le récit et prive les joueurs d'une autre issue.

Réponds UNIQUEMENT en JSON : {"combat": true ou false, "raison": "une phrase", "adversaires": "qui affronte les héros (vide sans combat)"}`;

// LE VERDICT : ce que les joueurs ont fait depuis la réponse précédente du MJ,
// et la nouvelle réponse.
// (v507) Nico : « on va changer la règle : pas de bagarre entre les membres du camp, mais bagarre possible pour le RP, une
// attaque ou autre, même dans le camp ». Avec un camp, MIA_COMBAT sait qui est du clan : jamais de combat entre eux ;
// tout autre affrontement (un étranger, une bête, une attaque), au camp comme ailleurs, en est un.
function reglesDuClan(auCamp) {
    const noms = window.CAMP && typeof window.CAMP.nomsDuClan === "function" ? window.CAMP.nomsDuClan() : [];
    if (!noms.length) return "";
    return `\n\n(LE CLAN : ${noms.join(", ")}. Un affrontement ENTRE MEMBRES DU CLAN — un héros contre un membre du clan, ou deux membres du clan — n'est JAMAIS un combat : combat = false. Tout autre affrontement (un étranger, une bête, une attaque) en est un${auCamp ? ", même au camp" : ""}.)`;
}
async function demanderVerdict(texteMJ, messages, auCamp) {
    const liste = Array.isArray(messages) ? messages : [];
    let debut = 0;
    liste.forEach((m, i) => { if (m && (m.Est_Narration_IA || m.Auteur_ID === "MJ")) debut = i; });
    const depuis = liste.slice(Math.max(0, debut)).map(m => `${m.Auteur_Nom || "?"} : ${sansHtml(m.Texte)}`).join("\n");
    return demanderJSON({
        systeme: PROMPT_COMBAT, temperature: 0.2,
        texte: `--- LES DERNIERS MESSAGES ---\n${depuis || "(aucun)"}\n\n--- LA RÉPONSE QUE LE MAÎTRE DU JEU VIENT DE DONNER ---\n${sansHtml(texteMJ)}`
            + reglesDuClan(auCamp)
    });
}

// =========================================================================
//  3. LA DÉTECTION
// =========================================================================
// Avant le message du MJ : la partie sait qu'un verdict viendra pour lui.
window.annoncerDetectionCombat = async function(ts) {
    if (!window.ID_PARTIE_COURANTE || typeof window.cleGemini !== "function" || !window.cleGemini("combat")) return false;
    // (v480) Le clan nomade : « un RP dans le camp ne déclenche jamais de combat ». (v506) Nico : « dans mon RP j'ai
    // volontairement attaqué un PNJ, mais ça ne me déclenche pas de combat » : au camp, aucune attaque ne vient de
    // l'extérieur, mais un héros qui attaque délibérément quelqu'un se bat (MIA_COMBAT le sait : demanderVerdict).
    return !!(await transaction((data) => {
        if (window.combatRPActif(data)) return null;
        return { maj: { Combat_RP: { Id: "crp_" + ts + "_" + Math.random().toString(36).slice(2, 6), Etat: "detection", Message: ts, Le: Date.now() } } };
    }));
};

window.detecterCombatRP = async function(o) {
    const { ts, texteMJ, messages } = o || {};
    let verdict = null;
    try { verdict = await demanderVerdict(texteMJ, messages, !!(window.CAMP && typeof window.CAMP.auCamp === "function" && window.CAMP.auCamp())); }
    catch (e) { console.error("[MIA_COMBAT] Verdict impossible :", e); }
    const combat = !!(verdict && verdict.combat === true);
    console.log(`⚔️ [MIA_COMBAT] ${combat ? "COMBAT" : "pas de combat"} — ${(verdict && verdict.raison) || "sans verdict"}`);
    const lance = await transaction((data) => {
        const x = data.Combat_RP;
        if (!x || Number(x.Message) !== Number(ts) || x.Etat !== "detection") return null;
        if (!combat) return { maj: { "Combat_RP.Etat": "aucun", "Combat_RP.Raison": String((verdict && verdict.raison) || "") }, resultat: false };
        return { maj: champsDebut(x.Id, ts, verdict), resultat: true };
    });
    if (lance) poursuivre();
    return !!lance;
};

function champsDebut(id, ts, verdict) {
    return {
        Combat_RP: {
            Id: id, Etat: "preparation", Message: ts || 0, Debut: Date.now(),
            Raison: String((verdict && verdict.raison) || ""), Adversaires: String((verdict && verdict.adversaires) || ""),
            Createur: { id: moi(), t: Date.now() }
        }
    };
}

// DEV : un combat du récit tout de suite, sans attendre le MJ.
window.forcerCombatRP = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    if (!window.ID_PARTIE_COURANTE) return false;
    if (!aLesCles()) {
        if (typeof window.afficherAlerteCles === "function") window.afficherAlerteCles("Le combat du récit a besoin des clés Gemini, OpenAI et Cloudinary.");
        return false;
    }
    const id = "crp_" + Date.now() + "_dev";
    const ok = await transaction((data) => window.combatRPActif(data) ? null
        : { maj: champsDebut(id, 0, { raison: "Combat lancé depuis le mode DEV." }) });
    if (ok) poursuivre();
    actualiserEncarts();
    return !!ok;
};

// DEV : abandonner le combat du récit (l'arène est rendue, le chat rouvert).
window.abandonnerCombatRP = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const c = etat();
    if (!c || !window.combatRPActif()) return false;
    if (typeof window.confirm === "function" && !window.confirm("Abandonner le combat du récit ? Le récit reprendra sans lui.")) return false;
    // Le plateau se vide de ce combat, puis l'arène retrouve sa carte.
    if (typeof window.reinitialiserCombat === "function") { try { await window.reinitialiserCombat({ rp: true }); } catch (e) { console.error(e); } }
    await rendreLArene(c);
    const ok = await transaction((data) => (data.Combat_RP && data.Combat_RP.Id === c.Id) ? { maj: { Combat_RP: deleteField() } } : null);
    actualiserTout();
    return !!ok;
};

// DEV : PASSER LE COMBAT (v307). Nico : « dans le bouton DEV, un bouton pour
// skip un combat qui s'est lancé ; ça fera comme si le combat était gagné, pour
// continuer le RP sans faire le combat ». Le plateau se vide, l'arène revient,
// et le Narrateur raconte une victoire, comme à la fin d'un vrai combat.
window.passerCombatRP = async function() {
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const c = etat();
    if (!c || !window.combatRPActif()) return false;
    if (typeof window.confirm === "function" && !window.confirm("Passer ce combat ? Il comptera comme gagné, et le récit reprendra.")) return false;
    const pris = await transaction((data) => {
        const x = data.Combat_RP;
        if (!x || x.Id !== c.Id || !["preparation", "en_cours"].includes(x.Etat)) return null;
        return { maj: { "Combat_RP.Etat": "narration", "Combat_RP.Narrateur": moi(), "Combat_RP.Issue": "victoire", "Combat_RP.Passe": true, "Combat_RP.Narration_Le": Date.now() } };
    });
    if (!pris) return false;
    narrationsVues.add(c.Id);
    if (typeof window.reinitialiserCombat === "function") { try { await window.reinitialiserCombat({ rp: true }); } catch (e) { console.error(e); } }
    const resume = window.resumeCombatPourMJ(c, { issue: "victoire" })
        + "\n- (Le combat s'est réglé vite et sans grand mal : raconte la victoire des héros en quelques lignes, sans blessure grave, et reprends le récit.)";
    try {
        const date = window.DATE_EN_JEU_ACTUELLE || {};
        await addDoc(collection(db, "Messages_Chat"), {
            ID_Partie: window.ID_PARTIE_COURANTE, ...AUTEUR_DESTIN,
            Texte: "*Le fracas des armes retombe : les héros ont eu le dessus.* (Narrateur, raconte la fin du combat.)",
            Date_Jour: date.jour || "", Date_An: date.annee || "", Timestamp: Date.now()
        });
    } catch (e) { console.error("Message de fin de combat :", e); }
    try { if (typeof window.declencherTourIA === "function") await window.declencherTourIA({ issueCombat: resume }); }
    catch (e) { console.error("Le MJ après le combat :", e); }
    await rendreLArene(c);
    await transaction((data) => (data.Combat_RP && data.Combat_RP.Id === c.Id) ? { maj: { Combat_RP: deleteField() } } : null);
    actualiserTout();
    return true;
};

// =========================================================================
//  4. LA PRÉPARATION (le poste qui prépare)
// =========================================================================
const enCours = new Set();
const faits = new Set();
const echecsEtape = {};
let minuteurBattement = null;

const estCreateur = (c) => !!(c && c.Createur && c.Createur.id === moi());

function battre() {
    const c = etat();
    if (!c || c.Etat !== "preparation" || !estCreateur(c)) {
        if (minuteurBattement) { clearInterval(minuteurBattement); minuteurBattement = null; }
        return;
    }
    if (minuteurBattement) return;
    minuteurBattement = setInterval(() => {
        const x = etat();
        if (!x || x.Etat !== "preparation" || !estCreateur(x)) { clearInterval(minuteurBattement); minuteurBattement = null; return; }
        maj({ "Combat_RP.Createur.t": Date.now() }).catch(() => {});
    }, R.battementMs);
}

// Un poste qui a les clés reprend une préparation abandonnée.
async function verifierRelais(c) {
    if (!c || c.Etat !== "preparation" || estCreateur(c) || !aLesCles()) return;
    const t = Number(c.Createur && c.Createur.t) || 0;
    if (Date.now() - t < R.relaisMs) return;
    const pris = await transaction((data) => {
        const x = data.Combat_RP;
        if (!x || x.Id !== c.Id || x.Etat !== "preparation") return null;
        if (Date.now() - (Number(x.Createur && x.Createur.t) || 0) < R.relaisMs) return null;
        return { maj: { "Combat_RP.Createur": { id: moi(), t: Date.now() } } };
    });
    if (pris) { console.log("⚔️ [Combat du récit] Le poste qui préparait ne répond plus : ce poste reprend."); poursuivre(); }
}

// LA SUITE, d'après ce qui est déjà écrit. Rappelée après chaque étape et à
// chaque nouvelle de la partie ; une étape en cours ne se relance pas.
function poursuivre() {
    const c = etat();
    if (!c || c.Etat !== "preparation" || !estCreateur(c)) return;
    battre();
    const fait = (cle) => faits.has(c.Id + ":" + cle);
    const lancer = (cle, f) => {
        const k = c.Id + ":" + cle;
        if (enCours.has(k) || faits.has(k)) return;
        enCours.add(k);
        Promise.resolve().then(f).then(() => { faits.add(k); delete echecsEtape[k]; })
            .catch(e => {
                // Une étape qui échoue est reprise, de plus en plus tard.
                echecsEtape[k] = (echecsEtape[k] || 0) + 1;
                console.error(`⚔️ [Combat du récit] Étape « ${cle} » (essai ${echecsEtape[k]}) :`, e);
                return attendre(3000 * Math.min(5, echecsEtape[k]));
            })
            .finally(() => { enCours.delete(k); setTimeout(poursuivre, 0); });
    };
    if (!c.Remise && !fait("remise")) return lancer("remise", remettreAZero);
    if (!c.Lieu && !fait("lieu")) return lancer("lieu", decrireLeLieu);
    if (!c.Carte && !fait("carte")) return lancer("carte", dessinerLaCarte);
    if (!c.Ennemis && !fait("ennemis")) lancer("ennemis", composerLesEnnemis);
    // v313 : Nico, « une page transitoire où l'on valide les PNJ présents dans le
    // combat avant que l'IA ne les génère » : les pions attendent ce oui.
    else if (c.Ennemis && c.Ennemis_Valides && !pionsPrets(c)) lancer("pions", dessinerLesPions);
    // v313 : Nico, « quand un combat commence, valide direct la taille des
    // hexagones, c'est bon » (v279 : elle attendait un joueur en mode DEV).
    if (!c.Grille) {
        if (c.Carte && !fait("grille")) lancer("grille", () => window.validerGrilleCombatRP(Number(c.Taille_Depart) || 60, { auto: true }));
        return;
    }
    // (v457) Les répliques des PNJ nommés qu'on affronte : écrites en fond, le combat ne les attend pas.
    if (c.Ennemis && c.Ennemis_Valides && !c.Repliques && !fait("repliques")) lancer("repliques", ecrireLesRepliques);
    if (!c.Peint && !fait("peinture")) return lancer("peinture", peindreLeTerrain);
    if (c.Ennemis && c.Ennemis_Valides && pionsPrets(c) && c.Peint && !c.Deploye) lancer("deploiement", deployer);
}
window.poursuivreCombatRP = poursuivre;

const pionsPrets = (c) => !!(c && c.Ennemis && Object.keys(c.Ennemis.Visuels || {}).every(k => c.Tokens && c.Tokens[k] !== undefined));

// --- 4.1 LA REMISE À ZÉRO : l'arène de côté, le plateau vidé -------------
const CHAMPS_ARENE = ["URL_Map", "Taille_Hex", "Opacite_Grille", "Tuiles_Supprimees", "Tuiles_Murs", "Tuiles_Difficiles", "Tuiles_Spawn_Ennemis"];
async function remettreAZero() {
    if (typeof window.assurerPlateauCombat === "function") window.assurerPlateauCombat();   // (v335)
    const c = etat();
    const snap = await getDoc(refVTT());
    const vtt = snap && snap.exists() ? snap.data() : {};
    // L'ARÈNE MISE DE CÔTÉ : sa carte, sa grille, ses couches peintes. Le
    // combat du récit prend le plateau ; elle les retrouvera après.
    const arene = vtt.Arene_Sauvegarde || Object.fromEntries(CHAMPS_ARENE.filter(k => vtt[k] !== undefined).map(k => [k, vtt[k]]));
    if (typeof window.reinitialiserCombat === "function") await window.reinitialiserCombat({ rp: true });
    const vide = { Tokens: {}, Tuiles_Supprimees: [], Tuiles_Murs: [], Tuiles_Difficiles: [], Tuiles_Spawn_Ennemis: [], Arene_Sauvegarde: arene, Carte_RP: c.Id };
    if (snap && snap.exists()) await updateDoc(refVTT(), vide);
    else await setDoc(refVTT(), vide);
    window.TOKENS_VTT_DATA = {};
    ["appliquerTuilesSupprimees", "appliquerMurs", "appliquerTerrainDifficile", "appliquerSpawnEnnemis"].forEach(f => {
        if (typeof window[f] === "function") window[f]([]);
    });
    if (typeof window.appliquerTokensVTT === "function") window.appliquerTokensVTT({});
    await maj({ "Combat_RP.Remise": true });
}

// --- 4.2 LE LIEU DU COMBAT (MIA_CHAMP_DE_BATAILLE) ------------------------
const PROMPT_LIEU = `Tu es MIA_CHAMP_DE_BATAILLE, l'IA qui prépare le terrain d'un combat tactique dans un jeu de rôle (Antique Fantastique). Un combat vient d'éclater dans le récit. À partir des derniers messages et de ce que l'on sait du lieu, décris en détail L'ENDROIT EXACT où se déroule le combat, tel qu'on le verrait d'en haut sur une carte de bataille.

Ta description servira à dessiner la carte : sois concret et spatial.
- La forme générale du lieu et sa taille (une salle, une clairière, une rue, un pont, une grotte…).
- Ce qui se trouve où : au nord, au sud, à l'est, à l'ouest, au centre.
- Les obstacles qui bloquent la vue : murs, cloisons, colonnes, rochers, troncs, comptoirs, bâtiments.
- Ce qui empêche de passer sans cacher la vue : eau profonde, gouffres, fosses, lave.
- Les sols difficiles : gravats, boue, broussailles, caisses, escaliers, eau peu profonde.
- Les entrées et sorties : portes, fenêtres, passages, bords ouverts.
- Les matériaux, la végétation, la lumière, l'ambiance.
Reste fidèle au lieu et au récit : n'invente rien qui les contredise. Aucun personnage, aucune créature, aucun texte sur la carte.

Réponds UNIQUEMENT en JSON : {"titre": "nom court du lieu du combat", "description": "8 à 14 phrases", "interieur": true si le combat a lieu à l'intérieur (bâtiment, salle, grotte aménagée), sinon false}`;

async function contexteDuLieu(partie) {
    const lignes = [];
    let env = null;
    if (typeof window.preparerEnvironnementMJ === "function") {
        try { env = await window.preparerEnvironnementMJ(partie.Lieu_Actuel || null); } catch (e) { env = null; }
    }
    if (env && env.details) {
        const d = env.details;
        const champs = ["Nom_Lieu", "Nom_Batiment", "Type_Lieu", "Descriptif", "Description", "Description_Details", "Stigmates", "Ambiance"]
            .filter(k => d[k]).map(k => `${k} : ${sansHtml(d[k])}`);
        lignes.push(`--- LE LIEU ACTUEL (${env.type}) ---`, ...(champs.length ? champs : [JSON.stringify(d).slice(0, 1500)]));
        if (env.listeBatiments && env.listeBatiments.length) lignes.push(`Bâtiments : ${env.listeBatiments.join(", ")}`);
    } else if (typeof window.contexteEnvironnementMJ === "function") {
        try { lignes.push(await window.contexteEnvironnementMJ(partie, { sansAnalyse: true, silencieux: true })); } catch (e) {}
    }
    return { texte: lignes.join("\n"), env };
}

async function decrireLeLieu() {
    const partie = await lirePartie();
    const [messages, lieu] = await Promise.all([lireMessages(R.messagesLieu), contexteDuLieu(partie)]);
    let r = null;
    try {
        r = await demanderJSON({ systeme: PROMPT_LIEU, temperature: 0.7,
            texte: `${lieu.texte || "--- LE LIEU ---\n(aucune fiche : déduis-le du récit)"}\n\n--- LES ${R.messagesLieu} DERNIERS MESSAGES ---\n${messages}` });
    } catch (e) { console.error("[MIA_CHAMP_DE_BATAILLE] Description impossible :", e); }
    const enBatiment = !!(lieu.env && lieu.env.type === "Bâtiment");
    const description = String((r && r.description) || "").trim()
        || `Le lieu où le combat éclate, tel que le récit le décrit :\n${messages.split("\n").slice(-3).join("\n")}`;
    const fiche = { Titre: String((r && r.titre) || "Le champ de bataille").trim(), Description: description,
                    Interieur: enBatiment || !!(r && r.interieur === true) };
    console.log(`🗺️ [MIA_CHAMP_DE_BATAILLE] ${fiche.Titre}${fiche.Interieur ? " (intérieur)" : ""} :\n${fiche.Description}`);
    await maj({ "Combat_RP.Lieu": fiche });
}

// --- 4.3 LA CARTE ---------------------------------------------------------
// LE STYLE, LU PAR SON TITRE dans Paramètres > Instructions IA (Nico : « ne
// le code pas en dur ») : « Style map crea ».
async function lireStyleCarte() {
    try {
        const snap = await getDocs(collection(db, "Cerveau_IA"));
        const toutes = [];
        snap.forEach(d => toutes.push(d.data()));
        const titre = (x) => normaliser(x.Titre_Menu);
        const trouve = toutes.find(x => titre(x) === "style map crea")
            || toutes.find(x => titre(x).includes("style map"))
            || toutes.find(x => titre(x).includes("map") && titre(x).includes("style"));
        if (trouve && trouve.Contenu_Direct) return String(trouve.Contenu_Direct);
    } catch (e) { console.error("Style des cartes de combat :", e); }
    console.warn("⚠️ [Carte de combat] Aucune instruction « Style map crea » dans Paramètres > Instructions IA : la carte suit la seule description.");
    return "Carte de bataille fantastique vue de dessus, pour un jeu de rôle tactique, sans aucun texte, sans grille, sans personnage.";
}
window.lireStyleCarteCombat = lireStyleCarte;
window.promptCarteCombat = (style, lieu) => `${style}\n\n--- LE LIEU DU COMBAT (décrit par le MJ IA) ---\n${lieu && lieu.Titre ? lieu.Titre + " : " : ""}${(lieu && lieu.Description) || ""}`;

async function sha1(message) {
    const buffer = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(message));
    return Array.from(new Uint8Array(buffer)).map(b => b.toString(16).padStart(2, "0")).join("");
}
async function deposerSurCloudinary(source, dossier) {
    const l = (k) => (localStorage.getItem(k) || "").trim();
    const cloud = l("ivalis_CLOUDINARY_CLOUD_NAME"), cle = l("ivalis_CLOUDINARY_API_KEY"), secret = l("ivalis_CLOUDINARY_API_SECRET");
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const form = new FormData();
    form.append("file", source); form.append("api_key", cle); form.append("timestamp", timestamp);
    form.append("signature", await sha1(`folder=${dossier}&timestamp=${timestamp}${secret}`)); form.append("folder", dossier);
    const json = await (await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: form })).json();
    if (!json.secure_url) throw new Error("Cloudinary : " + JSON.stringify(json).slice(0, 200));
    return json.secure_url.replace("/upload/", "/upload/q_auto,f_auto/");
}

async function genererImageCarte(prompt) {
    const cle = (localStorage.getItem("ivalis_OPENAI_API_KEY") || "").trim();
    if (!cle) throw new Error("Aucune clé OpenAI");
    const delais = [5000, 15000, 30000];
    for (const model of ["gpt-image-2", "gpt-image-1.5", "gpt-image-1"]) {
        for (let tentative = 0; tentative < 3; tentative++) {
            let statut = 0, texte = "";
            try {
                const rep = await fetch("https://api.openai.com/v1/images/generations", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + cle },
                    body: JSON.stringify({ model, prompt, n: 1, size: R.tailleCarte, quality: R.qualiteCarte, output_format: "png", moderation: "low" })
                });
                statut = rep.status; texte = await rep.text();
            } catch (e) { texte = "error code: 1015"; }
            if (statut === 429 || texte.includes("error code: 1015") || texte.includes("Rate Limited")) { await attendre(delais[tentative]); continue; }
            if (statut === 404 || texte.includes("model_not_found")) break;
            let j = null;
            try { j = JSON.parse(texte); } catch (e) {}
            if (j && j.data && j.data.length) return j.data[0].url || ("data:image/png;base64," + j.data[0].b64_json);
            console.error(`🗺️ [Carte de combat] ${model} → HTTP ${statut}`, texte.slice(0, 300));
            break;
        }
    }
    return null;
}

async function dessinerLaCarte() {
    const c = etat();
    const prompt = window.promptCarteCombat(await lireStyleCarte(), c.Lieu);
    console.log("🗺️ [Carte de combat] Dessin du champ de bataille…");
    let url = "";
    try {
        const image = await genererImageCarte(prompt);
        if (image) url = await deposerSurCloudinary(image, "Combats/Cartes");
    } catch (e) { console.error("🗺️ [Carte de combat] Dessin impossible :", e); }
    // SANS DESSIN, LE COMBAT A LIEU QUAND MÊME : sur la carte de l'arène.
    const arene = ((await getDoc(refVTT())).data() || {}).Arene_Sauvegarde || {};
    if (!url) url = arene.URL_Map || "https://res.cloudinary.com/dlkjq4kvg/image/upload/w_1280,c_limit,q_auto,f_auto/v1789076932/arene_s5qs3e.png";
    const taille = Number(arene.Taille_Hex) || (window.PLATEAU_VTT && window.PLATEAU_VTT.hexSize) || 60;
    const opacite = arene.Opacite_Grille !== undefined ? Number(arene.Opacite_Grille) : 0.8;
    await setDoc(refVTT(), { URL_Map: url, Taille_Hex: taille, Opacite_Grille: opacite,
                             Tuiles_Supprimees: [], Tuiles_Murs: [], Tuiles_Difficiles: [], Tuiles_Spawn_Ennemis: [] }, { merge: true });
    if (typeof window.appliquerTerrain === "function") window.appliquerTerrain(url, taille, opacite);
    await maj({ "Combat_RP.Carte": url, "Combat_RP.Carte_Le": Date.now(), "Combat_RP.Taille_Depart": taille });
}

// --- 4.4 LES ENNEMIS (MIA_ENNEMIS) ---------------------------------------
const PROMPT_ENNEMIS = `Tu es MIA_ENNEMIS, l'IA qui dresse la liste des ennemis d'un combat tactique (Antique Fantastique). Un combat vient d'éclater dans le récit. Lis les messages et dis QUI affronte les héros au moment où le combat commence.

- "nombre" : combien d'adversaires sont engagés contre les héros au début du combat (au moins 1). Une meute, une bande : compte-les si le récit le dit, sinon estime.
- "ennemis" : chacun d'eux (au plus 6), avec un nom et une description physique précise pour dessiner son visage (son peuple d'abord, puis carrure, visage, coiffe, tenue, arme, signes distinctifs).

LE MONDE (v287) — tu reçois l'univers, les peuples et la région :
- Ce sont des gens ou des créatures de CE monde. Leur peuple vient du récit ; sinon, choisis-le parmi les peuples d'Elyria selon la région (ses peuples abondants d'abord, ceux qui y sont traqués ou absents rarement) et selon leur rôle dans l'histoire (des esclavagistes d'Arcaï sont humains, des gardes de Volcanisse ankylars ou humains de la Cendre…). Une bête ou un monstre : de la faune de la région ou de la mythologie.
- Tout est ANTIQUE : tenues, armes, armures de l'Antiquité, jamais médiévales.
- L'APPARENCE D'UN PEUPLE (v309) : quand un peuple a une APPARENCE dans la liste (le Grimoire des Races), la description physique la suit fidèlement (peau, traits, taille, signes du peuple), puis y ajoute ce qui est propre à cet individu. Jamais l'apparence d'une race d'un autre univers.
- LE NOM DIT QUI ILS SONT DANS LE RÉCIT : le nom que le récit leur donne ; sinon leur bande, leur peuple, leur métier ou leur fonction dans l'histoire (« Contrebandier gob », « Mercenaire de la Cendre », « Garde du Concordia »), ou un vrai nom propre de leur peuple avec un surnom (« Draxos le Balafré »). Jamais un nom de bestiaire générique sans lien avec le récit (« Ombre sanglante », « Brute », « Guerrier noir »).
- Si l'un d'eux est un des PNJ NOMMÉS listés, recopie son nom EXACT dans "pnj" (sinon laisse vide) et reprends son apparence.
- "renforts" : 2 à 4 idées de renforts pour CET affrontement. (v327) Ce sont TOUS des ALLIÉS DES ENNEMIS DU RÉCIT qui viennent LES aider : des compagnons de la même bande restés en arrière et alertés par le bruit, des gardes de leur camp appelés à l'aide, leurs bêtes de guerre ou de chasse (les molosses des chasseurs d'esclaves), leur réserve, leurs mercenaires. Jamais un passant, un innocent, une créature neutre ou hostile aux ennemis, ni une bête sauvage sans lien avec eux (sauf si les ennemis SONT des bêtes : alors d'autres bêtes de la même meute ou du même nid). Au moins une idée de SOUTIEN de leur camp (leur guérisseur, leur chaman, leur porte-étendard, leur sonneur de cor, leur dresseur). Chacune avec un nom, une description physique, et "lien" : en une phrase, pourquoi elle est du côté des ennemis (« la sœur du capitaine, guérisseuse de la bande, accourue à son cri »).

Réponds UNIQUEMENT en JSON : {"nombre": 2, "ennemis": [{"nom": "...", "description_physique": "...", "pnj": ""}], "renforts": [{"nom": "...", "description_physique": "...", "lien": "..."}]}`;

const PROMPT_HABILLAGE = `Tu es MIA_ENNEMIS, l'IA qui habille les créatures d'un combat tactique (Antique Fantastique). Le tirage des apparitions a fixé la composition exacte du combat : des créatures numérotées, chacune avec son moment (au départ ou en renfort), son rôle de combat et sa stature. Donne à CHACUNE un nom et une apparence.

RÈGLES :
- Les créatures du DÉPART sont les ennemis du récit, dans l'ordre (le LEADER prend le chef). Garde leur nom et leur apparence ; un PNJ nommé garde son nom EXACT dans "pnj".
- S'il y a plus de créatures au départ que d'ennemis dans le récit, invente des compagnons crédibles.
- Les RENFORTS viennent des idées de renforts (ou de ton imagination) : plausibles dans ce lieu et pour cet affrontement.
- (v327) LES RENFORTS SONT DANS LE CAMP DES ENNEMIS DU RÉCIT : ils arrivent pour LES aider — des compagnons de leur bande, leurs gardes, leurs bêtes, leurs mercenaires. Jamais un passant, un innocent, un être neutre ou hostile aux ennemis, ni une bête sauvage sans lien avec eux (sauf si les ennemis sont des bêtes : d'autres bêtes de la même meute). Donne à chaque renfort "lien" : en une phrase, pourquoi il est du côté des ennemis.
- (v327) UN SOUTIEN est le soutien DE CETTE BANDE : son guérisseur, son chaman, son prêtre, son porte-étendard, son sonneur de cor, son dresseur (« Guérisseuse des esclavagistes », « Chamane de la meute ») — jamais un soigneur neutre ou d'un autre camp. Pour une meute de bêtes : un vieux mâle qui hurle et galvanise les autres, une mère qui protège la portée…
- Le rôle de combat oriente l'arme et l'allure (archer, mage, brute au contact, soigneur…) ; la stature donne la taille et la puissance (Petit = mineur, Normal = combattant ordinaire, Boss = légendaire).
- LE MONDE (v287) : tu reçois l'univers, les peuples d'Elyria et la région. Les compagnons et les renforts sont du MÊME groupe que les ennemis du récit (même bande, même cause, même peuple le plus souvent) ; une bête vient de la faune de la région ou de la mythologie. Tout est ANTIQUE (tenues, armes, armures de l'Antiquité, jamais médiévales).
- LE NOM DIT QUI IL EST DANS LE RÉCIT : celui que le récit lui donne ; sinon sa bande, son peuple, son métier ou sa fonction dans l'histoire (« Contrebandier gob », « Archer de la Cendre », « Esclavagiste d'Arcaï »), ou un nom propre de son peuple avec un surnom (« Draxos le Balafré »). Le leader porte un titre de chef de CETTE bande (« Capitaine des contrebandiers »). Jamais un nom de bestiaire générique sans lien avec le récit (« Ombre sanglante », « Brute », « Lame noire »).
- Tous les noms sont différents : 1 à 4 mots, en français, sans chiffre.
- Chaque description physique commence par le peuple ou l'espèce, et décrit une tenue et des armes antiques.
- L'APPARENCE D'UN PEUPLE (v309) : quand un peuple a une APPARENCE dans la liste (le Grimoire des Races), la description physique la suit fidèlement (peau, traits, taille, signes du peuple), puis y ajoute ce qui est propre à cet individu.
- "visuel" : une clé courte, commune aux créatures qui se RESSEMBLENT (trois loups gris identiques partagent la même clé) ; au plus 5 visuels différents. Un PNJ nommé a son propre visuel, que personne d'autre ne partage, et aucune autre créature ne lui ressemble. (v461) Un PNJ nommé n'est qu'UNE créature : ses gardes, ses hommes, ses bêtes ont "pnj" vide et un autre visuel. Chaque visuel a une description physique précise de la tête et du haut du corps (elle servira à sculpter un médaillon).
- (v367) "peuple" : pour CHAQUE visuel, renforts compris, le nom EXACT d'un des peuples d'Elyria de la liste (« Vargen », « Ankylar »…), ou "bete" pour un animal de la faune, ou "mythe" pour une créature de la mythologie antique. Jamais un peuple inventé. Un membre d'un peuple a l'APPARENCE de ce peuple (la liste), pas celle d'un humain avec des cornes ou d'une race d'un autre univers. (v461) Toute race absente de la liste (orques, gobelins, trolls, ogres, kobolds, gnomes, halfelins…) N'EXISTE PAS dans ce monde : jamais ces mots, ni leurs traits (peau verte, défenses…).

Réponds UNIQUEMENT en JSON : {"creatures": [{"numero": 1, "nom": "...", "visuel": "loup", "pnj": "", "lien": ""}], "visuels": [{"cle": "loup", "peuple": "bete", "description_physique": "..."}]}`;

const ROLES = {
    "DPS CAC": "combattant au contact", "TANK CAC": "brute massive qui encaisse au contact",
    "SOUTIEN": "soutien de leur camp (leur guérisseur, chaman, prêtre, porte-étendard ou sonneur de cor)", "DPS MAGE CAC": "lanceur de sorts au contact",
    "DPS DISTANCE": "tireur à distance (arc, fronde, javelots)", "DPS MAGE DISTANCE": "lanceur de sorts à distance"
};
const momentDe = (m) => m.surReleve ? "renfort (quand le leader se relève)" : m.quandVide ? "renfort (quand le terrain se vide)"
    : Number(m.entreeManche) > 0 ? `renfort (manche ${m.entreeManche})` : "renfort";

async function composerLesEnnemis() {
    const partie = await lirePartie();
    const [messages, lieu] = await Promise.all([lireMessages(R.messagesLieu), contexteDuLieu(partie)]);
    // (v418) Les suiveurs de la compagnie ne sont jamais des ennemis (ils ne combattent que dans le récit).
    const pnjs = Object.values((lieu.env && lieu.env.pnjsPresents) || {}).filter(x => x && x.Nom_PNJ && !x.Suiveur);
    // L'univers, les peuples, la région du groupe (v287).
    const region = Number(partie.Position_Groupe && partie.Position_Groupe.Region) || 0;
    await window.chargerRacesDuMonde();
    const monde = typeof window.contexteEnnemisIvalis === "function" ? window.contexteEnnemisIvalis(region) : "";
    const listePnj = pnjs.length ? pnjs.map(x => `- ${x.Nom_PNJ} (${x.Race || "?"}, ${x.Occupation || "?"}) : ${x.Description_Physique || ""}`).join("\n") : "(aucun)";
    const c = etat();
    // (v421) Les combats des derniers chapitres (rencontres_recit.js) : varier, si le récit ne l'impose pas.
    const combatsRecents = window.RENCONTRES && typeof window.RENCONTRES.contexteEnnemis === "function" ? window.RENCONTRES.contexteEnnemis(partie.Rencontres_Recentes) : "";

    // 1. CEUX DU RÉCIT, ET COMBIEN.
    let analyse = null;
    try {
        analyse = await demanderJSON({ systeme: PROMPT_ENNEMIS, temperature: 0.6,
            texte: `--- LE MONDE ---\n${monde}\n\n--- CE QUI A DÉCLENCHÉ LE COMBAT ---\n${c.Raison || ""} ${c.Adversaires ? "(adversaires : " + c.Adversaires + ")" : ""}\n\n--- LES PNJ NOMMÉS PRÉSENTS ---\n${listePnj}${combatsRecents}\n\n--- LES ${R.messagesLieu} DERNIERS MESSAGES ---\n${messages}` });
    } catch (e) { console.error("[MIA_ENNEMIS] Analyse impossible :", e); }
    const apparition = Math.max(1, Math.min(4, Math.round(Number(analyse && analyse.nombre) || 1)));

    // 2. LE CAS, TIRÉ AU SORT SELON LES RÈGLES DES APPARITIONS.
    if (typeof window.chargerGabaritsMonstres === "function") { try { await window.chargerGabaritsMonstres(); } catch (e) {} }
    const tirage = window.tirerApparition(apparition);
    const tous = [...tirage.depart.map(m => ({ m, moment: "départ" })), ...tirage.renforts.map(m => ({ m, moment: momentDe(m) }))];

    // 3. CHACUN HABILLÉ.
    let habits = null;
    if (tous.length) {
        const slots = tous.map((x, i) => `${i + 1}. ${x.moment} — ${ROLES[x.m.archetype] || x.m.archetype} — stature ${x.m.palier}${x.m.leader ? " — LEADER" : ""}`).join("\n");
        try {
            habits = await demanderJSON({ systeme: PROMPT_HABILLAGE, temperature: 0.8,
                texte: `--- LE MONDE ---\n${monde}\n\n--- CE QUI A DÉCLENCHÉ LE COMBAT ---\n${c.Raison || ""} ${c.Adversaires ? "(adversaires : " + c.Adversaires + ")" : ""}\n\n--- LES ENNEMIS DU RÉCIT ---\n${JSON.stringify((analyse && analyse.ennemis) || [])}\n\n--- LES IDÉES DE RENFORTS ---\n${JSON.stringify((analyse && analyse.renforts) || [])}\n\n--- LES PNJ NOMMÉS PRÉSENTS ---\n${listePnj}\n\n--- LA COMPOSITION TIRÉE (${tous.length} créatures) ---\n${slots}` });
        } catch (e) { console.error("[MIA_ENNEMIS] Habillage impossible :", e); }
    }
    const { creatures, visuels } = habiller(tous, habits, analyse, pnjs);
    const ennemis = {
        Apparition: apparition,
        Tirage: { ...tirage, depart: creatures.slice(0, tirage.depart.length), renforts: creatures.slice(tirage.depart.length) },
        Visuels: visuels
    };
    console.log(`🐲 [MIA_ENNEMIS] Apparition ${apparition} : ${creatures.map(x => x.nom).join(", ")} (${Object.keys(visuels).length} pion(s) à dessiner).`);
    await maj({ "Combat_RP.Ennemis": ennemis, "Combat_RP.Tokens": {} });
}

// Le tirage + ce que l'IA a répondu → les créatures nommées, et les visuels
// à dessiner (au plus R.visuelsMax, des clés sûres : v1, v2…).
function habiller(tous, habits, analyse, pnjs) {
    const parNumero = new Map(((habits && habits.creatures) || []).map(x => [Number(x.numero), x]));
    const descriptions = new Map(((habits && habits.visuels) || []).map(v => [String(v.cle || "").trim(), String(v.description_physique || "").trim()]));
    const peuples = new Map(((habits && habits.visuels) || []).map(v => [String(v.cle || "").trim(), String(v.peuple || "").trim()]));
    const recit = (analyse && analyse.ennemis) || [];
    const pnjParNom = new Map(pnjs.map(x => [normaliser(x.Nom_PNJ), x]));
    const cles = new Map();
    const roleDuVisuel = new Map();
    const visuels = {};
    const pris = new Set();
    // (v327) Sans habillage, un renfort prend une des idées de renforts (des alliés
    // des ennemis, nommés d'après le récit), dans l'ordre — plus de « Soigneur 7 ».
    const idees = ((analyse && analyse.renforts) || []).filter(x => x && x.nom);
    let rangRenfort = 0;
    // (v461) Nico : « un PNJ nommé, qui a un avatar, s'est fait copier l'image de son token pour un ennemi random ».
    // L'IA rattachait parfois une seconde créature au même PNJ (« Garde de Doros », pnj : « Doros ») : elle prenait
    // son visuel, et passait pour lui. Un PNJ nommé n'est qu'UNE créature (la première qui le nomme) ; et la clé de
    // visuel que l'IA lui avait donnée ne sert à personne d'autre (sa description est la sienne).
    const choix = tous.map((x, i) => {
        const h = parNumero.get(i + 1) || {};
        const r = x.moment === "départ" ? (recit[i] || {}) : (!h.nom && idees.length ? idees[rangRenfort++ % idees.length] : {});
        let nom = String(h.nom || r.nom || "").trim() || `${(ROLES[x.m.archetype] || "Créature").split(" ")[0].replace(/^./, l => l.toUpperCase())} ${i + 1}`;
        while (pris.has(normaliser(nom))) nom += " le Second";
        pris.add(normaliser(nom));
        return { h, r, nom };
    });
    const pnjsPris = new Set();
    choix.forEach((c, i) => {
        const x = tous[i];
        const pnj = pnjParNom.get(normaliser(c.h.pnj || c.r.pnj || "")) || (x.moment === "départ" ? pnjParNom.get(normaliser(c.nom)) : null) || null;
        c.pnj = pnj && !pnjsPris.has(pnj.Nom_PNJ) ? pnj : null;
        if (c.pnj) pnjsPris.add(c.pnj.Nom_PNJ);
    });
    const clesDesPnj = new Set(choix.filter(c => c.pnj && c.h.visuel).map(c => String(c.h.visuel).trim()));
    const creatures = tous.map((x, i) => {
        const { h, r, nom, pnj } = choix[i];
        const visuelIA = pnj || !clesDesPnj.has(String(h.visuel || "").trim()) ? String(h.visuel || "").trim() : "";
        // LE VISUEL : le PNJ nommé a le sien (son portrait) ; les autres
        // partagent celui que l'IA leur donne, dans la limite des cinq.
        let brute = pnj ? "pnj:" + pnj.Nom_PNJ : visuelIA || (r.nom ? "recit:" + r.nom : x.m.archetype + ":" + x.m.palier);
        if (!cles.has(brute)) {
            // (v327) Plus de place pour un visuel : celui d'une créature du même rôle
            // (un soutien ne prend pas le dessin d'un molosse), sinon le premier.
            // (v456) Nico : « un ennemi a pris le même token qu'un ennemi qui a un avatar, un PNJ important ;
            // que ça ne se fasse pas sur les PNJ qui ont un avatar ». Le visuel d'un PNJ nommé n'est jamais
            // prêté ; un PNJ nommé a toujours le sien, quitte à dépasser la limite d'un visuel.
            const libres = [...cles.keys()].filter(k => !k.startsWith("pnj:"));
            const semblable = roleDuVisuel.get(x.m.archetype);
            const emprunt = pnj ? null : (semblable && !semblable.startsWith("pnj:") ? semblable : libres[0] || null);
            if (cles.size >= R.visuelsMax && emprunt) brute = emprunt;
            else {
                const cle = "v" + (cles.size + 1);
                cles.set(brute, cle);
                const brut = pnj ? (pnj.Description_Physique || descriptions.get(h.visuel) || "") : ((visuelIA && descriptions.get(visuelIA)) || r.description_physique || `${ROLES[x.m.archetype] || "créature"}, stature ${x.m.palier}`);
                let peuple = peupleDuVisuel((visuelIA && peuples.get(visuelIA)) || (pnj && pnj.Race) || "", brut);
                // (v461) « Un token a l'image d'un orc alors que cette race n'existe pas dans mon JdR » : une race d'un
                // autre univers nommée dans la description s'efface ; sans peuple, celui du monde le plus courant.
                const nettoye = sansRacesEtrangeres(brut, peuple);
                if (!peuple && nettoye.trouvees.length) peuple = peupleParDefaut();
                const description = nettoye.texte;
                visuels[cle] = {
                    Description: description,
                    ...(peuple ? { Peuple: peuple } : {}),
                    ...(pnj ? { PNJ: pnj.Nom_PNJ, Portrait: pnj.URL_Cloudinary || "" } : {})
                };
            }
        }
        const cle = cles.get(brute);
        if (!roleDuVisuel.has(x.m.archetype) && !brute.startsWith("pnj:")) roleDuVisuel.set(x.m.archetype, brute);
        const lien = String(h.lien || r.lien || "").trim();
        return { ...x.m, nom, visuel: cle, description: visuels[cle] ? visuels[cle].Description : "", ...(lien ? { lien } : {}), ...(pnj ? { pnj: pnj.Nom_PNJ, portrait: pnj.URL_Cloudinary || "" } : {}) };
    });
    return { creatures, visuels };
}
window.habillerEnnemisCombatRP = habiller;
// (v461) LES RACES D'AUTRES UNIVERS (orques, gobelins, trolls…) : jamais dans les pions, sauf si le Grimoire
// des Races les a (une race du monde garde son nom). Rend { texte, trouvees }.
const RACES_ETRANGERES = ["demi-orques", "demi-orque", "demi-orcs", "demi-orc", "orques", "orque", "orcs", "orc", "orks", "ork", "hobgobelins", "hobgobelin",
    "gobelins", "gobelin", "goblins", "goblin", "trolls", "troll", "ogres", "ogre", "kobolds", "kobold", "halfelins", "halfelin", "hobbits", "hobbit",
    "gnomes", "gnome", "drows", "drow", "elfes noirs", "elfe noir", "elfes", "elfe", "elves", "elf", "nains", "naine", "nain", "dwarves", "dwarf"];
function sansRacesEtrangeres(description, peuple) {
    const sansAcc = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const monde = (typeof window.peuplesDuMonde === "function" ? window.peuplesDuMonde() : []).map(r => sansAcc(r.nom));
    const duMonde = (mot) => monde.some(m => m && (m === sansAcc(mot) || sansAcc(mot).startsWith(m) || m.startsWith(sansAcc(mot).replace(/s$/, ""))));
    const remplacant = peuple && peuple !== "bete" && peuple !== "mythe" ? peuple : (peupleParDefaut() || "humain");
    let texte = String(description || "");
    const trouvees = [];
    RACES_ETRANGERES.forEach(mot => {
        if (duMonde(mot)) return;
        const re = new RegExp(`(^|[^\\p{L}])${mot.replace(/[-]/g, "[- ]")}(?=$|[^\\p{L}])`, "giu");
        if (re.test(texte)) { trouvees.push(mot); texte = texte.replace(re, (_, avant) => `${avant}${remplacant}`); }
    });
    // …et leurs traits (la peau verte, les défenses de l'orque ; les oreilles pointues de l'elfe) : sans eux.
    if (trouvees.length) {
        TRAITS_ETRANGERS.forEach(re => { texte = texte.replace(re, ""); });
        texte = texte.replace(/\s*,\s*(,\s*)+/g, ", ").replace(/\s+([,.;])/g, "$1").replace(/,\s*\./g, ".").replace(/^\s*,\s*|\s*,\s*$/g, "").replace(/\s{2,}/g, " ").trim();
    }
    return { texte, trouvees };
}
const TRAITS_ETRANGERS = [
    /,?\s*(à la|a la|avec une|avec la|d'une|à|a)?\s*peau (verte|verdâtre|verdatre|vert[- ]de[- ]gris|olivâtre|gris-vert|grisâtre)/giu,
    /,?\s*(aux|avec des|des|de)?\s*(longues |grosses |petites )?(défenses|defenses|crocs) [^,.;]*/giu,
    /,?\s*(aux|avec des|des)?\s*oreilles (longues et )?pointues/giu,
    /,?\s*(tusks?|green skin|pointed ears)[^,.;]*/giu];
// Le peuple le plus courant du monde (Humain s'il existe, sinon le premier du Grimoire).
function peupleParDefaut() {
    const liste = typeof window.peuplesDuMonde === "function" ? window.peuplesDuMonde() : [];
    const h = liste.find(r => /^humain/i.test(String(r.nom || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")));
    return (h || liste[0] || {}).nom || "";
}
window.sansRacesEtrangeresCombatRP = sansRacesEtrangeres;

// --- 4.5 LES PIONS --------------------------------------------------------
async function dessinerLesPions() {
    const c = etat();
    const visuels = (c.Ennemis && c.Ennemis.Visuels) || {};
    const restants = Object.keys(visuels).filter(k => !(c.Tokens && c.Tokens[k] !== undefined));
    const file = [...restants];
    const ouvrier = async () => {
        while (file.length) {
            const cle = file.shift();
            const v = visuels[cle] || {};
            let url = "";
            try {
                url = typeof window.fabriquerTokenIA === "function"
                    ? await window.fabriquerTokenIA({ portrait: v.Portrait || "", description: descriptionDuPion(v), sujet: v.PNJ ? "character" : "creature" })
                    : "";
            } catch (e) { console.error(`⚔️ [Pion ennemi] ${cle} :`, e); }
            // "" : le pion commun des ennemis le remplacera.
            await maj({ [`Combat_RP.Tokens.${cle}`]: url || "" });
            console.log(`⚔️ [Pion ennemi] ${v.PNJ || cle} ${url ? "prêt" : "— pion commun"}.`);
        }
    };
    await Promise.all(Array.from({ length: Math.min(R.pionsEnParallele, file.length) }, ouvrier));
}

// --- 4.6 LA GRILLE --------------------------------------------------------
// Validée d'office à la taille de l'arène (v313 : plus de boîte DEV).
window.validerGrilleCombatRP = async function(taille, options) {
    const c = etat();
    if (!c || c.Etat !== "preparation" || c.Grille) return false;
    const t = Math.max(20, Math.min(250, Math.round(Number(taille) || 60)));
    const auto = !!(options && options.auto);
    if (!auto && typeof window.jouerSonClic === "function") window.jouerSonClic();
    await setDoc(refVTT(), { Taille_Hex: t }, { merge: true });
    const ok = await transaction((data) => {
        const x = data.Combat_RP;
        if (!x || x.Id !== c.Id || x.Grille) return null;
        return { maj: { "Combat_RP.Grille": { Taille: t, Par: auto ? "auto" : idJoueur(), Le: Date.now() } } };
    });
    actualiserTout();
    if (ok) setTimeout(poursuivre, 0);
    return !!ok;
};

// --- 4.7 LA GRILLE ET LES ZONES DU TERRAIN ----------------------------------
// La géométrie du plateau (Plateau.js) : hexagones à bord plat, la case (0,0)
// au centre de l'image. Les cases dont le centre tombe dans l'image, numérotées
// de gauche à droite, demi-rangée par demi-rangée.
window.casesGrilleCombatRP = function(largeur, hauteur, taille) {
    const s = Number(taille) || 60;
    const cases = [];
    const rayon = Math.ceil(Math.sqrt(largeur * largeur + hauteur * hauteur) / 2 / s) + 1;
    for (let q = -rayon; q <= rayon; q++) {
        for (let r = -rayon * 2; r <= rayon * 2; r++) {
            const x = s * 1.5 * q + largeur / 2;
            const y = s * (Math.sqrt(3) / 2 * q + Math.sqrt(3) * r) + hauteur / 2;
            if (x < 0 || x > largeur || y < 0 || y > hauteur) continue;
            cases.push({ q, r, x, y, cle: `${q},${r}` });
        }
    }
    const demi = s * Math.sqrt(3) / 2;
    cases.sort((a, b) => (Math.round(a.y / demi) - Math.round(b.y / demi)) || (a.x - b.x));
    cases.forEach((c, i) => { c.n = i + 1; });
    return cases;
};
const distanceHex = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

function chargerImage(url) {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "Anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
    });
}
const urlAffichee = (url) => typeof window.redimensionnerImageCloudinary === "function" ? window.redimensionnerImageCloudinary(url, 2200) : url;

// LES ZONES DU TERRAIN (v287). Nico : « l'IA qui génère les zones (murs,
// terrain difficile) a fait n'importe quoi, fais un truc mieux ficelé ».
// Avant, trois IA lisaient des centaines de petits numéros sur la grille — une
// vision artificielle s'y perd. Maintenant UNE IA (MIA_TERRAIN_COMBAT) regarde
// la carte nue et ENCADRE ce qu'elle voit (des rectangles, ce qu'elle sait
// faire), et c'est le jeu qui passe ces cadres sur la grille : une case est
// prise quand la moitié d'elle tombe dedans. Des garde-fous derrière : un cadre
// démesuré écarté, des proportions plafonnées, et les deux camps toujours
// reliés par un chemin praticable.
const PROMPT_TERRAIN = `Tu es MIA_TERRAIN_COMBAT. Voici une carte de bataille vue de dessus (sans grille), et la description du lieu. Repère ce qui compte pour un combat tactique, et ENCADRE chaque élément d'un rectangle SERRÉ.

Trois sortes d'éléments :
- "mur" : ce qui BLOQUE la vue ET le passage — murs, cloisons, colonnes, piliers, gros rochers, troncs épais, falaises, bâtiments, statues massives, meubles hauts.
- "infranchissable" : ce où l'on ne peut PAS se tenir mais qui laisse VOIR au travers — eau profonde, rivière, bassin profond, gouffre, fosse, lave, précipice.
- "difficile" : un sol où l'on PEUT marcher, mais lentement — gravats, éboulis, caisses et tonneaux, mobilier renversé, boue, broussailles, ronces, eau peu profonde, escaliers.

RÈGLES :
- Un rectangle par élément, au plus près de ses bords. Un mur long, courbe ou en biais : PLUSIEURS petits rectangles qui le suivent — jamais un grand rectangle qui engloberait le sol autour.
- Le sol libre (dallage, herbe, sable, plancher, tapis), les ombres, les petits objets : rien.
- Les passages restent libres : portes, brèches, ponts, gués, escaliers praticables.
- "box_2d" : [ymin, xmin, ymax, xmax], des entiers de 0 à 1000 (0,0 = coin haut gauche de l'image, 1000,1000 = coin bas droit).
- Au plus 30 éléments. La plus grande partie de la carte doit rester praticable : un combat tactique a besoin d'espace.
- SOBRIÉTÉ (v312) : un "mur" seulement pour ce qui est CLAIREMENT un obstacle haut et solide qu'on voit nettement sur l'image. Une tache sombre, une texture, une ombre, une bordure décorative, un motif du sol, un buisson bas : PAS un mur. Dans le doute, n'encadre rien ; mieux vaut trop peu de murs que trop.

Réponds UNIQUEMENT en JSON : {"elements": [{"sorte": "mur", "nom": "colonne du portique", "box_2d": [120, 80, 180, 130]}]}`;

const PROMPT_SPAWN = `Tu es MIA_SPAWN. Voici une carte de bataille vue de dessus ; ses cases teintées sont des murs (noir), des zones infranchissables (rouge) ou du terrain difficile (violet). Voici aussi les derniers messages du récit.
Place, en coordonnées sur l'image ([y, x], des entiers de 0 à 1000 ; 0,0 = coin haut gauche) :
- "heros" : là où apparaissent les héros ;
- "ennemis" : là où apparaissent les premiers ennemis ;
- "renforts" : 2 à 8 points par où entrent les renforts ennemis — portes, fenêtres, passages, ouvertures ; en terrain ouvert, des endroits libres sur les bords ou dans les coins de la carte.
Inspire-toi du récit (une embuscade rapproche les ennemis, une charge les met face à face, des héros acculés contre un mur…). Jamais sur une case noire ou rouge ; héros et ennemis séparés d'au moins un sixième de la carte.
Réponds UNIQUEMENT en JSON : {"heros": [500, 200], "ennemis": [480, 780], "renforts": [[60, 900], [950, 820]], "raison": "une phrase"}`;

const SORTES = { mur: "murs", infranchissable: "inaccessibles", difficile: "difficiles" };
const PLAFONDS = { bloquees: 0.3, difficiles: 0.35 };   // en part des cases de la carte (v312 : moins de murs)
// Les cadres de l'IA → leurs cases (pure : les bancs l'appellent).
// `elements` : [{ sorte, box_2d: [ymin, xmin, ymax, xmax] (0…1000) }].
window.zonesDepuisCadres = function(elements, cases, L, H, taille) {
    const s = Number(taille) || 60;
    const valides = (Array.isArray(elements) ? elements : []).map(e => {
        const b = Array.isArray(e && e.box_2d) ? e.box_2d.map(Number) : null;
        const sorte = SORTES[String(e && e.sorte || "").toLowerCase().trim()];
        if (!sorte || !b || b.length !== 4 || b.some(v => !Number.isFinite(v))) return null;
        const y0 = Math.max(0, Math.min(b[0], b[2])) / 1000 * H, y1 = Math.min(1000, Math.max(b[0], b[2])) / 1000 * H;
        const x0 = Math.max(0, Math.min(b[1], b[3])) / 1000 * L, x1 = Math.min(1000, Math.max(b[1], b[3])) / 1000 * L;
        const aire = (x1 - x0) * (y1 - y0) / (L * H);
        // Un cadre vide, ou qui couvre le tiers de la carte : une erreur.
        if (aire <= 0 || aire > 0.3) return null;
        return { sorte, x0, x1, y0, y1, aire, nom: String((e && e.nom) || "") };
    }).filter(Boolean);
    // Sept points par case : son centre, et six à mi-chemin de ses coins.
    const points = (c) => [[c.x, c.y], ...Array.from({ length: 6 }, (_, i) => [c.x + 0.55 * s * Math.cos(Math.PI / 3 * i), c.y + 0.55 * s * Math.sin(Math.PI / 3 * i)])];
    const rasteriser = (liste) => {
        const z = { murs: [], inaccessibles: [], difficiles: [] };
        cases.forEach(c => {
            const pts = points(c);
            const part = (sorte) => pts.filter(([x, y]) => liste.some(e => e.sorte === sorte && x >= e.x0 && x <= e.x1 && y >= e.y0 && y <= e.y1)).length / pts.length;
            if (part("murs") >= 0.5) z.murs.push(c.cle);
            else if (part("inaccessibles") >= 0.5) z.inaccessibles.push(c.cle);
            else if (part("difficiles") >= 0.45) z.difficiles.push(c.cle);
        });
        return z;
    };
    // TROP DE CARTE PRISE : on retire les plus grands cadres de la sorte en
    // excès, jusqu'à repasser sous le plafond.
    let liste = valides.slice(), z = rasteriser(liste), garde = 0;
    while (garde++ < 60) {
        const bloquees = (z.murs.length + z.inaccessibles.length) / (cases.length || 1), lentes = z.difficiles.length / (cases.length || 1);
        const enExces = bloquees > PLAFONDS.bloquees ? ["murs", "inaccessibles"] : lentes > PLAFONDS.difficiles ? ["difficiles"] : null;
        if (!enExces) break;
        const grand = liste.filter(e => enExces.includes(e.sorte)).sort((a, b) => b.aire - a.aire)[0];
        if (!grand) break;
        liste = liste.filter(e => e !== grand);
        z = rasteriser(liste);
    }
    return { ...z, gardes: liste.length, ecartes: valides.length - liste.length, refuses: (Array.isArray(elements) ? elements.length : 0) - valides.length };
};

// L'image envoyée à MIA_SPAWN : la carte, ses cases classées teintées (sans numéros).
function imageZones(img, cases, taille, deja) {
    const L = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    const toile = document.createElement("canvas");
    toile.width = L; toile.height = H;
    const ctx = toile.getContext("2d");
    ctx.drawImage(img, 0, 0, L, H);
    const s = Number(taille) || 60;
    cases.forEach(c => {
        const t = deja.murs.has(c.cle) ? "rgba(0,0,0,0.62)" : deja.inaccessibles.has(c.cle) ? "rgba(200,20,20,0.5)" : deja.difficiles.has(c.cle) ? "rgba(140,60,190,0.5)" : null;
        if (!t) return;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; const hx = c.x + s * Math.cos(a), hy = c.y + s * Math.sin(a); if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy); }
        ctx.closePath(); ctx.fillStyle = t; ctx.fill();
    });
    return toile.toDataURL("image/jpeg", 0.85).split(",")[1];
}
function imageNue(img) {
    const L = img.naturalWidth || img.width, H = img.naturalHeight || img.height, k = Math.min(1, 1536 / Math.max(L, H));
    const toile = document.createElement("canvas");
    toile.width = Math.round(L * k); toile.height = Math.round(H * k);
    toile.getContext("2d").drawImage(img, 0, 0, toile.width, toile.height);
    return toile.toDataURL("image/jpeg", 0.88).split(",")[1];
}

// Les cases praticables reliées entre elles (pas de mur, pas d'infranchissable).
function composantes(cases, bloque) {
    const parCle = new Map(cases.map(c => [c.cle, c]));
    const voisins = (c) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].map(([dq, dr]) => parCle.get(`${c.q + dq},${c.r + dr}`)).filter(Boolean);
    const groupe = new Map();
    let n = 0;
    cases.forEach(c => {
        if (bloque(c) || groupe.has(c.cle)) return;
        n++;
        const pile = [c];
        groupe.set(c.cle, n);
        while (pile.length) { const x = pile.pop(); voisins(x).forEach(v => { if (!bloque(v) && !groupe.has(v.cle)) { groupe.set(v.cle, n); pile.push(v); } }); }
    });
    return groupe;
}

async function peindreLeTerrain() {
    const c = etat();
    const taille = Number(c.Grille && c.Grille.Taille) || 60;
    // UNE CARTE ILLISIBLE ICI (ses pixels refusés) : pas de zones, mais des
    // positions quand même, sur les dimensions du plateau.
    const lue = await chargerImage(urlAffichee(c.Carte));
    const img = lue && lue.naturalWidth ? lue : null;
    if (!img) console.warn("🖌️ [Combat du récit] Carte illisible : pas de zones, positions par défaut.");
    const L = img ? img.naturalWidth : ((window.PLATEAU_VTT && window.PLATEAU_VTT.largeurLogique) || 1536);
    const H = img ? img.naturalHeight : ((window.PLATEAU_VTT && window.PLATEAU_VTT.hauteurLogique) || 1024);
    const cases = window.casesGrilleCombatRP(L, H, taille);

    // 1. LES ZONES : la carte nue, encadrée par l'IA, passée sur la grille.
    let elements = [];
    if (img) try {
        // v312 — Nico : « l'IA qui analyse le terrain pour le peindre fait beaucoup trop
        // de murs partout : mets-lui la même IA payante que le narrateur, pour qu'elle
        // réfléchisse et peigne mieux la map ».
        const r = await demanderJSON({ systeme: PROMPT_TERRAIN, temperature: 0.2, image: imageNue(img), narrateur: true,
            texte: `--- LE LIEU DU COMBAT ---\n${(c.Lieu && c.Lieu.Titre) || ""}${c.Lieu && c.Lieu.Interieur ? " (intérieur)" : ""}\n${(c.Lieu && c.Lieu.Description) || ""}` });
        elements = Array.isArray(r && r.elements) ? r.elements : [];
    } catch (e) { console.error("🖌️ [MIA_TERRAIN_COMBAT] Zones impossibles :", e); }
    const z = window.zonesDepuisCadres(elements, cases, L, H, taille);
    const deja = { murs: new Set(z.murs), inaccessibles: new Set(z.inaccessibles), difficiles: new Set(z.difficiles) };
    const champs = { murs: ["Tuiles_Murs", "appliquerMurs"], inaccessibles: ["Tuiles_Supprimees", "appliquerTuilesSupprimees"], difficiles: ["Tuiles_Difficiles", "appliquerTerrainDifficile"] };
    for (const [cle, [champ, appliquer]] of Object.entries(champs)) {
        await setDoc(refVTT(), { [champ]: z[cle] }, { merge: true });
        if (typeof window[appliquer] === "function") window[appliquer](z[cle]);
        await maj({ [`Combat_RP.Peinture.${cle}`]: z[cle].length });
    }
    console.log(`🖌️ [MIA_TERRAIN_COMBAT] ${elements.length} élément(s) vu(s) (${z.refuses} illisible(s), ${z.ecartes} écarté(s)) → ${z.murs.length} mur(s), ${z.inaccessibles.length} infranchissable(s), ${z.difficiles.length} difficile(s).`,
        elements.map(e => `${e.sorte}: ${e.nom || ""}`).join(" · "));

    // 2. LES POSITIONS (MIA_SPAWN), dans la plus grande étendue praticable.
    const bloque = (x) => deja.murs.has(x.cle) || deja.inaccessibles.has(x.cle);
    const groupes = composantes(cases, bloque);
    const tailles = {};
    groupes.forEach(g => { tailles[g] = (tailles[g] || 0) + 1; });
    const principal = Number(Object.keys(tailles).sort((a, b) => tailles[b] - tailles[a])[0]) || 0;
    const libres = cases.filter(x => !bloque(x) && groupes.get(x.cle) === principal);
    const auPlusPres = (cible, parmi) => (parmi || libres).slice().sort((a, b) => Math.hypot(a.x - cible.x, a.y - cible.y) - Math.hypot(b.x - cible.x, b.y - cible.y))[0] || null;
    const point = (yx) => Array.isArray(yx) && yx.length === 2 && yx.every(v => Number.isFinite(Number(v))) ? { x: Number(yx[1]) / 1000 * L, y: Number(yx[0]) / 1000 * H } : null;
    let r = null;
    if (img) try {
        r = await demanderJSON({ systeme: PROMPT_SPAWN, temperature: 0.4, image: imageZones(img, cases, taille, deja),
            texte: `--- LES ${R.messagesSpawn} DERNIERS MESSAGES DU RÉCIT ---\n${await lireMessages(R.messagesSpawn)}` });
    } catch (e) { console.error("[MIA_SPAWN] Placement impossible :", e); }
    const pH = point(r && r.heros), pE = point(r && r.ennemis);
    const heros = auPlusPres(pH || { x: L * 0.22, y: H * 0.5 });
    let ennemis = auPlusPres(pE || (heros && heros.x < L / 2 ? { x: L * 0.78, y: H * 0.5 } : { x: L * 0.22, y: H * 0.5 }));
    if (heros && ennemis && distanceHex(heros, ennemis) < 3) {
        ennemis = auPlusPres(heros.x < L / 2 ? { x: L * 0.78, y: H * 0.5 } : { x: L * 0.22, y: H * 0.5 }, libres.filter(x => distanceHex(x, heros) >= 3));
    }
    let renforts = [];
    ((r && r.renforts) || []).map(point).filter(Boolean).forEach(pt => {
        const x = auPlusPres(pt);
        if (x && !renforts.includes(x) && (!heros || distanceHex(x, heros) >= 2)) renforts.push(x);
    });
    if (renforts.length === 0) {
        // EN TERRAIN OUVERT : les bords, du côté des ennemis d'abord.
        const bord = libres.filter(x => x.x < taille * 1.6 || x.x > L - taille * 1.6 || x.y < taille * 1.6 || x.y > H - taille * 1.6);
        const cote = (x) => ennemis ? Math.hypot(x.x - ennemis.x, x.y - ennemis.y) : 0;
        renforts = bord.sort((a, b) => cote(a) - cote(b)).filter((x, i, l) => l.slice(0, i).every(y => distanceHex(x, y) >= 3)).slice(0, 4);
    }
    const spawns = renforts.slice(0, 8).map(x => x.cle);
    await setDoc(refVTT(), { Tuiles_Spawn_Ennemis: spawns }, { merge: true });
    if (typeof window.appliquerSpawnEnnemis === "function") window.appliquerSpawnEnnemis(spawns);
    const reperes = {
        ...(heros ? { Spawn_Allies: { q: heros.q, r: heros.r } } : {}),
        ...(ennemis ? { Spawn_Ennemis: { q: ennemis.q, r: ennemis.r } } : {})
    };
    if (window.PARTIE_DATA) Object.assign(window.PARTIE_DATA, reperes);
    console.log(`🚩 [MIA_SPAWN] Héros en ${heros ? heros.cle : "?"}, ennemis en ${ennemis ? ennemis.cle : "?"}, ${spawns.length} case(s) de renfort. ${(r && r.raison) || ""}`);
    await maj({ ...reperes, "Combat_RP.Peint": true, "Combat_RP.Positions": { Heros: heros ? heros.n : 0, Ennemis: ennemis ? ennemis.n : 0, Renforts: spawns.length } });
}

// --- 4.8 LE DÉPLOIEMENT ---------------------------------------------------
// Le plateau de CE poste doit porter la carte, la grille et ses couches avant
// d'y poser qui que ce soit.
async function plateauPret(c) {
    if (typeof window.assurerPlateauCombat === "function") window.assurerPlateauCombat();   // (v335)
    const vtt = (await getDoc(refVTT())).data() || {};
    if (typeof window.appliquerTerrain === "function") window.appliquerTerrain(vtt.URL_Map || c.Carte, Number(vtt.Taille_Hex) || 60, vtt.Opacite_Grille !== undefined ? vtt.Opacite_Grille : 0.8);
    const img = $("image-map-vtt");
    for (let i = 0; i < 50 && img && !(img.complete && img.naturalWidth > 0); i++) await attendre(100);
    [["Tuiles_Supprimees", "appliquerTuilesSupprimees"], ["Tuiles_Murs", "appliquerMurs"], ["Tuiles_Difficiles", "appliquerTerrainDifficile"], ["Tuiles_Spawn_Ennemis", "appliquerSpawnEnnemis"]]
        .forEach(([champ, f]) => { if (typeof window[f] === "function") window[f](vtt[champ] || []); });
}

async function deployer() {
    const c = etat();
    const partie = await lirePartie();
    window.PARTIE_DATA = { ...(window.PARTIE_DATA || {}), Spawn_Allies: partie.Spawn_Allies, Spawn_Ennemis: partie.Spawn_Ennemis };
    await plateauPret(c);
    // LES HÉROS autour de leur repère…
    if (typeof window.genererTokensCombat === "function") await window.genererTokensCombat();
    // …PUIS LA RENCONTRE, déjà tirée et habillée, chacun avec son pion.
    const pions = c.Tokens || {};
    const vetir = (m) => ({ ...m, token: pions[m.visuel] || "" });
    const tirage = { ...c.Ennemis.Tirage, depart: c.Ennemis.Tirage.depart.map(vetir), renforts: c.Ennemis.Tirage.renforts.map(vetir) };
    await window.genererRencontreMonstres(c.Ennemis.Apparition, { tirage });
    await transaction((data) => {
        const x = data.Combat_RP;
        if (!x || x.Id !== c.Id || x.Etat !== "preparation") return null;
        return { maj: { "Combat_RP.Etat": "en_cours", "Combat_RP.Deploye": true, "Combat_RP.ID_Rencontre": data.ID_Rencontre || "", "Combat_RP.Pret_Le": Date.now() } };
    });
    console.log("⚔️ [Combat du récit] Tout est prêt : le combat commence.");
    actualiserTout();
}

// =========================================================================
//  5. LA FIN : LE RETOUR AU RÉCIT, LE MJ
// =========================================================================
const retours = new Set();
function retourAuRecit(idRencontre) {
    if (!idRencontre || retours.has(idRencontre)) return;
    retours.add(idRencontre);
    const fenetre = $("fenetre-combat");
    if (fenetre && fenetre.style.display === "block" && typeof window.fermerCombat === "function") {
        try { window.fermerCombat(); } catch (e) { console.error(e); }
    }
    const butin = $("fenetre-butin");
    if (butin) butin.style.display = "none";
    const jeu = $("ecran-jeu");
    if (jeu && jeu.style.display !== "none" && typeof window.ouvrirChatbox === "function") {
        try { window.ouvrirChatbox(); } catch (e) { console.error(e); }
    }
    // CE JOUEUR EST REVENU : le récit reprendra quand tous le seront.
    const c = etat();
    if (c && c.ID_Rencontre === idRencontre && !(c.Sortis || {})[idJoueur()]) {
        // (v423) Le pilote (mode DEV, seul à la table) revient pour tous les joueurs du combat.
        const pour = typeof window.piloteCombat === "function" && window.piloteCombat()
            ? [...new Set([idJoueur(), ...joueursAttendus((lirePartieVue().Fin_Combat || {}).idRencontre === idRencontre ? lirePartieVue().Fin_Combat : null)])] : [idJoueur()];
        maj(Object.fromEntries(pour.map(j => [`Combat_RP.Sortis.${j}`, Date.now()]))).catch(e => console.error("Retour au récit :", e));
    }
    console.log("📜 [Combat du récit] Retour au récit.");
}
window.retourAuRecitCombatRP = retourAuRecit;

// QUI DOIT REVENIR AVANT QUE LE RÉCIT REPRENNE (Nico, v279 : « il faut que
// chacun quitte la fenêtre butin, sinon ça reste sur pause ») : les joueurs
// des héros du combat ; à défaut, ceux qui ont un héros actif dans la partie.
function joueursAttendus(fin) {
    const heros = window.PERSOS_JOUEURS_PARTIE || [];
    let joueurs = ((fin && fin.participants) || []).map(id => (heros.find(h => h && h.idPersonnage === id) || {}).idJoueur).filter(Boolean);
    if (!joueurs.length) joueurs = heros.filter(h => h && h.idJoueur && !h.estIllusion && h.actif !== false && h.statut !== "Mort").map(h => h.idJoueur);
    return [...new Set(joueurs)];
}
window.joueursAttendusCombatRP = joueursAttendus;
const tousRevenus = (c, fin) => {
    const attendus = joueursAttendus(fin), sortis = (c && c.Sortis) || {};
    return attendus.length > 0 && attendus.every(j => sortis[j]);
};

// La défaite : chacun revient quand son grand « Défaite » (et ses blessures)
// s'est refermé.
const attentesDefaite = new Set();
function revenirApresDefaite(idRencontre) {
    if (attentesDefaite.has(idRencontre) || retours.has(idRencontre)) return;
    attentesDefaite.add(idRencontre);
    const debut = Date.now();
    const verifier = () => {
        const v = $("fin-combat-voile");
        const visible = v && v.style.display !== "none" && v.innerHTML.trim() !== "";
        if ((!visible && Date.now() - debut > 3500) || Date.now() - debut > 120000) retourAuRecit(idRencontre);
        else setTimeout(verifier, 500);
    };
    setTimeout(verifier, 1500);
}

// LE RÉSUMÉ ENVOYÉ AU MJ (Nico : « on lui envoie si la bataille a été
// remportée ou non, et si non quelles sont les blessures ; si c'est en
// intérieur, le lieu est saccagé ; en cas de défaite, il compose avec les
// blessures et invente une suite s'ils sont encore en vie »).
window.resumeCombatPourMJ = function(c, fin) {
    const victoire = !fin || fin.issue !== "defaite";
    const tirage = (c && c.Ennemis && c.Ennemis.Tirage) || { depart: [], renforts: [] };
    const adversaires = [...(tirage.depart || []), ...(tirage.renforts || [])];
    const lignes = ["--- LE COMBAT QUI VIENT DE S'ACHEVER ---"];
    lignes.push(victoire ? "Issue : les héros ont REMPORTÉ la bataille." : "Issue : les héros ont PERDU la bataille — tous sont tombés.");
    if (c && c.Lieu) lignes.push(`Lieu du combat : ${c.Lieu.Titre || ""}${c.Lieu.Interieur ? " (à l'intérieur)" : ""}.`);
    // LE BILAN DES PERTES, tel qu'au plateau (v287) : qui est tombé, qui est
    // encore debout — le MJ n'invente plus d'ennemis tués.
    const bilan = fin && fin.bilan;
    const ennemisBilan = (bilan && Array.isArray(bilan.ennemis)) ? bilan.ennemis : null;
    if (ennemisBilan && ennemisBilan.length) {
        const tombes = ennemisBilan.filter(x => x.tombe);
        lignes.push(`Les adversaires engagés (${ennemisBilan.length}) : ${tombes.length === 0 ? "AUCUN n'est tombé" : tombes.length === ennemisBilan.length ? "tous sont tombés" : `${tombes.length} tombé(s), ${ennemisBilan.length - tombes.length} encore debout`}.`);
        ennemisBilan.slice(0, 14).forEach(x => lignes.push(`- ${x.nom} : ${x.etat}${x.pv ? ` (${x.pv})` : ""}`));
    } else if (adversaires.length) lignes.push(`Les adversaires : ${adversaires.slice(0, 12).map(m => m.nom + (m.pnj ? " (PNJ nommé)" : "")).join(", ")}${adversaires.length > 12 ? "…" : ""}.`);
    if (bilan && Array.isArray(bilan.heros) && bilan.heros.length) {
        lignes.push("Les héros à la fin du combat :");
        bilan.heros.forEach(x => lignes.push(`- ${x.nom} : ${x.etat}${x.pv ? ` (${x.pv})` : ""}`));
    }
    const blessures = Object.values((fin && fin.blessures) || {});
    if (!victoire) {
        if (blessures.length) {
            lignes.push("Les blessures des héros tombés :");
            blessures.forEach(b => {
                const t = (b.tirages || []);
                const mort = t.some(x => x.id === "BLE_MORT");
                lignes.push(`- ${b.nom} : ${mort ? "MORT — il ne se relèvera pas" : t.map(x => `${x.nom} (${x.texte})`).join(" ; ")}`);
            });
        } else lignes.push("Aucune blessure durable n'est à signaler.");
        // (v418) La compagnie est tombée avec eux : ses suiveurs et le compagnon du Pisteur.
        const compagnie = Object.values((fin && fin.blessuresCompagnie) || {});
        if (compagnie.length) {
            lignes.push("Les blessures de la compagnie (tombée avec eux) :");
            compagnie.forEach(b => {
                const t = (b.tirages || []);
                const mort = t.some(x => x.id === "BLE_MORT");
                const qui = b.type === "compagnon" ? `${b.nom} (le compagnon de ${b.maitre || "son maître"})` : b.nom;
                lignes.push(`- ${qui} : ${mort ? "MORT — il ne se relèvera pas" : t.map(x => `${x.nom} (${x.texte})`).join(" ; ")}`);
            });
        }
    }
    lignes.push("CONSIGNES ABSOLUES POUR TA RÉPONSE :");
    // (v475) Nico : « il n'a pas besoin d'imaginer le combat qui vient de se passer, les joueurs le vivent
    // directement en gameplay : juste une reprise narrative à partir du résultat réel du combat ».
    lignes.push("- N'imagine pas le combat : les joueurs viennent de le vivre en jeu. Ne raconte ni les coups, ni l'affrontement : fais une reprise narrative courte à partir de son résultat réel (qui est debout, qui est tombé, les blessures ci-dessus), puis ce qui suit immédiatement. Exemple : « Kréon gît dans la mousse, blessé mais vivant. »");
    if (ennemisBilan && ennemisBilan.length) {
        lignes.push("- Respecte EXACTEMENT ce bilan : aucun adversaire tué, blessé ou en fuite au-delà de ce qu'il dit. Ceux « encore debout » le sont toujours.");
        if (!ennemisBilan.some(x => x.tombe)) lignes.push("- Les héros n'ont abattu PERSONNE : ne raconte aucun ennemi tué ni mis à terre par eux.");
    }
    if (victoire) lignes.push("- Les ennemis sont vaincus (morts, à terre ou en fuite, selon ce qui est crédible) ; les héros reprennent leur souffle.");
    else lignes.push("- Les héros ont perdu : compose avec leurs blessures. Pour ceux qui sont encore en vie, invente une suite crédible (capturés, laissés pour morts, dépouillés, secourus, réveillés plus tard…). Ceux qui sont morts ne reviennent pas.");
    if (c && c.Lieu && c.Lieu.Interieur) lignes.push("- Le combat a eu lieu à l'intérieur : le lieu est SACCAGÉ par la violence des combats (mobilier brisé, objets renversés, traces de lutte et de sang). Décris-le et tiens-en compte dans la suite.");
    return lignes.join("\n");
};

// (v538) LE CHARIOT DANS LA DÉFAITE. Nico : « en cas de défaite au combat, selon la situation et le RP, une IA et un
// algorithme : en fonction du nombre de monstres vivants et du RP, on perd plus ou moins de ressources du chariot ».
// L'IA lit la scène (qui a gagné, où, comment) et rend une gravité ; l'algorithme (camp_pur.js, perteDuChariot) compte
// la perte selon les adversaires encore debout. Rend la ligne ajoutée au résumé du Narrateur.
async function perteDuChariotALaDefaite(c, fin, resume) {
    const X = window.EXPEDITION, CP = X && X.regles, e = X && X.expedition && X.expedition();
    const chariot = Math.floor(Number(e && e.Chariot) || 0);
    if (!CP || !e || !e.En_Cours || chariot <= 0) return "";
    const ennemis = (fin && fin.bilan && Array.isArray(fin.bilan.ennemis)) ? fin.bilan.ennemis : null;
    const tirage = (c && c.Ennemis && c.Ennemis.Tirage) || {};
    const vivants = ennemis ? ennemis.filter(x => !x.tombe).length : [...(tirage.depart || []), ...(tirage.renforts || [])].length;
    let g = { gravite: 1, pourquoi: "" };
    try { g = CP.lireGravite(await demanderJSON({ systeme: "Tu arbitres les conséquences d'une défaite dans un jeu de rôle. Réponds seulement en JSON.", texte: CP.promptGraviteDefaite(resume, chariot, vivants), temperature: 0.2 })); }
    catch (err) { console.warn("[Chariot] La gravité de la défaite (sans IA, gravité moyenne) :", err); }
    const perte = CP.perteDuChariot(chariot, vivants, g.gravite);
    const refus = await X.perdreDuChariot(perte);
    if (refus) return "";
    console.log(`📦 [Chariot] Défaite : ${perte} ressource(s) perdue(s) sur ${chariot} (${vivants} adversaire(s) debout, gravité ${g.gravite}).`);
    return CP.lignePerteChariotMJ(perte, chariot - perte, g.pourquoi);
}

const narrationsVues = new Set();
async function raconterLaFin(c, fin) {
    if (narrationsVues.has(c.Id)) return;
    // Le MJ demande toutes les clés : un poste qui ne les a pas laisse la main.
    if (!aLesCles()) { surveillerFinSansNarrateur(c); return; }
    narrationsVues.add(c.Id);
    const pris = await transaction((data) => {
        const x = data.Combat_RP;
        if (!x || x.Id !== c.Id || x.Etat !== "en_cours") return null;
        return { maj: { "Combat_RP.Etat": "narration", "Combat_RP.Narrateur": moi(), "Combat_RP.Issue": fin.issue, "Combat_RP.Narration_Le": Date.now() } };
    });
    if (!pris) return;
    // Tous sont revenus : le butin se referme pour de bon (et le ménage des
    // objets que personne n'a pris se fait, une fois).
    const butin = lirePartieVue().Butin;
    if (fin.issue !== "defaite" && butin && butin.idRencontre === c.ID_Rencontre && butin.ouvert !== false && typeof fermerFenetreButinAvant === "function") {
        try { await fermerFenetreButinAvant(); } catch (e) { console.error("Butin refermé :", e); }
    }
    await attendre((R.narrationApresMs || {})[fin.issue === "defaite" ? "defaite" : "victoire"] || 1500);
    let resume = window.resumeCombatPourMJ(c, fin);
    if (fin.issue === "defaite") { try { const l = await perteDuChariotALaDefaite(c, fin, resume); if (l) resume += "\n" + l; } catch (e) { console.error("[Chariot] La défaite :", e); } }
    console.log("📜 [Combat du récit] Le MJ reprend :\n" + resume);
    try {
        const date = window.DATE_EN_JEU_ACTUELLE || {};
        await addDoc(collection(db, "Messages_Chat"), {
            ID_Partie: window.ID_PARTIE_COURANTE, ...AUTEUR_DESTIN,
            Texte: fin.issue === "defaite"
                ? "*Le fracas des armes retombe. Les héros gisent au sol.* (Narrateur, raconte ce qu'il advient d'eux.)"
                : "*Le fracas des armes retombe : le dernier ennemi est tombé.* (Narrateur, raconte la fin du combat.)",
            Date_Jour: date.jour || "", Date_An: date.annee || "", Timestamp: Date.now()
        });
    } catch (e) { console.error("Message de fin de combat :", e); }
    try { if (typeof window.declencherTourIA === "function") await window.declencherTourIA({ issueCombat: resume }); }
    catch (e) { console.error("Le MJ après le combat :", e); }
    await rendreLArene(c);
    await transaction((data) => (data.Combat_RP && data.Combat_RP.Id === c.Id) ? { maj: { Combat_RP: deleteField() } } : null);
    actualiserTout();
}

// PERSONNE NE PEUT RÉVEILLER LE MJ (aucun poste n'a les clés) : le combat du
// récit se clôt quand même, le chat se rouvre.
const finsSansNarrateur = {};
function surveillerFinSansNarrateur(c) {
    if (finsSansNarrateur[c.Id]) return;
    finsSansNarrateur[c.Id] = setTimeout(async () => {
        const ok = await transaction((data) => (data.Combat_RP && data.Combat_RP.Id === c.Id && data.Combat_RP.Etat === "en_cours")
            ? { maj: { Combat_RP: deleteField() } } : null);
        if (ok) { console.warn("📜 [Combat du récit] Aucun poste n'a les clés du MJ : le récit reprend sans lui."); rendreLArene(c); actualiserTout(); }
    }, R.narrationBloqueeMs / 2);
}

// L'ARÈNE RETROUVE SA CARTE, sa grille et ses couches, une fois le plateau
// nettoyé du combat du récit.
async function rendreLArene(c) {
    try {
        const idR = c && c.ID_Rencontre;
        for (let i = 0; i < 60 && idR && (lirePartieVue().ID_Rencontre === idR); i++) await attendre(500);
        const snap = await getDoc(refVTT());
        const vtt = snap && snap.exists() ? snap.data() : {};
        if (!vtt.Arene_Sauvegarde) return;
        await setDoc(refVTT(), { ...vtt.Arene_Sauvegarde, Arene_Sauvegarde: deleteField(), Carte_RP: deleteField() }, { merge: true });
        console.log("🏛️ [Combat du récit] L'arène retrouve sa carte.");
    } catch (e) { console.error("Retour de l'arène :", e); }
    finally { if (c) effacerImagesDuCombat(c); }
}
// LES IMAGES DU COMBAT S'EN VONT AVEC LUI (v314). Nico : « quand le combat est
// terminé avec le bouton DEV, ça ne supprime pas les images des tokens et des
// maps dans Cloudinary ». La carte dessinée pour ce combat et les pions de ses
// ennemis partent (jamais l'arène, ni le portrait d'un PNJ), à toute fin de
// combat du récit — gagné, perdu, passé ou abandonné. Un instant après : le
// plateau a rendu ses pions.
const imagesEffacees = new Set();
function effacerImagesDuCombat(c) {
    if (!c || !c.Id || imagesEffacees.has(c.Id)) return;
    imagesEffacees.add(c.Id);
    const urls = [];
    if (c.Carte && /Combats\/Cartes/.test(c.Carte)) urls.push(c.Carte);
    Object.values(c.Tokens || {}).forEach(u => { if (u && /Tokens\/Ennemis/.test(u)) urls.push(u); });
    if (!urls.length || typeof window.oublierImages !== "function") return;
    setTimeout(() => {
        Promise.resolve(window.oublierImages(urls, "combat du récit terminé", { seulementHeros: true }))
            .catch(e => console.error("Images du combat :", e));
    }, R.effacerImagesApresMs || 4000);
}
window.effacerImagesDuCombatRP = effacerImagesDuCombat;
// (v397) Nico : « assure-toi que quand un combat est clos, les images des tokens
// ennemis sont supprimées de Cloudinary ». La fin d'un combat se joue sur le
// poste qui la déclenche : gagné ou perdu, c'est celui du MJ (toutes les clés) ;
// mais un combat abandonné, ou disparu du plateau, peut se clore sur un poste
// sans les clés Cloudinary — ses pions restaient alors pour toujours. Chaque
// poste qui a les clés retient donc le dernier combat du récit qu'il a vu, et
// fait le ménage quand il s'en va (ou qu'un autre le remplace), quel que soit
// celui qui l'a clos. (Une autre partie ouverte entre-temps ne compte pas.)
let combatConnu = null;
function surveillerImagesDuCombat(c) {
    const partie = window.ID_PARTIE_COURANTE || "";
    let cles = false;
    try { cles = !!(localStorage.getItem("ivalis_CLOUDINARY_API_SECRET") || "").trim(); } catch (e) {}
    if (combatConnu && combatConnu.partie === partie && (!c || c.Id !== combatConnu.c.Id) && cles) effacerImagesDuCombat(combatConnu.c);
    combatConnu = c && c.Id ? { c, partie } : null;
}

const debutsAbandon = {};
function suivreLaFin(c, p) {
    const idR = c.ID_Rencontre;
    if (!idR) return;
    const fin = p.Fin_Combat && p.Fin_Combat.idRencontre === idR ? p.Fin_Combat : null;
    if (!fin) {
        // LE COMBAT A DISPARU DU PLATEAU (réinitialisé à la main) : le récit
        // reprend sans lui.
        if (p.ID_Rencontre !== idR && !p.Reinitialisation_En_Cours) {
            debutsAbandon[c.Id] = debutsAbandon[c.Id] || Date.now();
            if (Date.now() - debutsAbandon[c.Id] > R.abandonMs) {
                delete debutsAbandon[c.Id];
                transaction((data) => (data.Combat_RP && data.Combat_RP.Id === c.Id && !(data.Fin_Combat && data.Fin_Combat.idRencontre === idR)) ? { maj: { Combat_RP: deleteField() } } : null)
                    .then(ok => { if (ok) { console.log("⚔️ Le combat du récit a disparu du plateau : le récit reprend."); rendreLArene(c); } });
            } else setTimeout(() => suivreLaFin(etat() || c, lirePartieVue()), R.abandonMs + 200);
        } else delete debutsAbandon[c.Id];
        return;
    }
    if (fin.issue === "defaite") {
        revenirApresDefaite(idR);
    } else {
        // La victoire : chacun revient en quittant sa dernière fenêtre de
        // butin, une fois le butin réparti (la croix ou « Fermer »).
        const butin = p.Butin && p.Butin.idRencontre === idR ? p.Butin : null;
        if (butin && butin.ouvert === false) retourAuRecit(idR);
    }
    // TOUS REVENUS : un poste réveille le MJ.
    if (tousRevenus(c, fin)) raconterLaFin(c, fin);
}

// LA DERNIÈRE FENÊTRE DE BUTIN : ce joueur revient au récit (Nico : « quand
// on ferme la dernière fenêtre de loot »). Dans un combat du récit, « Fermer »
// ne referme le butin que pour SOI : chacun le quitte à son tour.
const butinRepartiDuRecit = () => {
    const c = etat();
    const butin = lirePartieVue().Butin;
    return c && c.ID_Rencontre && ["en_cours", "narration"].includes(c.Etat) && butin && butin.idRencontre === c.ID_Rencontre
        && (butin.etape === "termine" || butin.resolu) ? c : null;
};
const fermerButinLocalementAvant = window.fermerButinLocalement;
if (typeof fermerButinLocalementAvant === "function") {
    window.fermerButinLocalement = function(...args) {
        const r = fermerButinLocalementAvant.apply(this, args);
        const c = butinRepartiDuRecit();
        if (c) retourAuRecit(c.ID_Rencontre);
        return r;
    };
}
const fermerFenetreButinAvant = window.fermerFenetreButin;
if (typeof fermerFenetreButinAvant === "function") {
    window.fermerFenetreButin = function(...args) {
        const c = butinRepartiDuRecit();
        if (!c) return fermerFenetreButinAvant.apply(this, args);
        if (typeof window.jouerSonClic === "function") window.jouerSonClic();
        retourAuRecit(c.ID_Rencontre);
        return Promise.resolve(null);
    };
}

// =========================================================================
//  6. CE QUE CHACUN VOIT
// =========================================================================
// --- 6.2 REJOINDRE LE COMBAT ----------------------------------------------
window.rejoindreCombatRP = function() {
    const c = etat();
    if (!c || !["preparation", "en_cours"].includes(c.Etat)) return false;
    // (v388) Tant que le champ de bataille se prépare, on le suit dans le livre (sa double
    // page des combats : l'avancement, les belligérants) ; la carte prête, on y entre.
    if (c.Etat === "preparation" && window.GRIMOIRE_COMBATS && window.GRIMOIRE_COMBATS.ouvrir()) {
        if (typeof window.fermerPopupRencontre === "function") { const m = $("modale-pre-combat"); if (m && m.style.display !== "none") window.fermerPopupRencontre(); }
        actualiserTout();
        return true;
    }
    if (typeof window.fermerPopupRencontre === "function") { const m = $("modale-pre-combat"); if (m && m.style.display !== "none") window.fermerPopupRencontre(); }
    if (typeof window.ouvrirCombat === "function") window.ouvrirCombat();
    actualiserTout();
    return true;
};

// --- 6.3 LES DEUX ENCARTS (le bouton de combat) ---------------------------
function actualiserEncarts() {
    const c = etat();
    const encart = $("encart-combat-en-cours");
    const texte = $("encart-combat-en-cours-texte");
    const arene = $("encart-arene");
    const dev = $("encart-combat-dev");
    if (!encart) return;
    const actif = window.combatRPActif();
    const rejoignable = !!c && ["preparation", "en_cours"].includes(c.Etat);
    encart.classList.toggle("inactif", !rejoignable);
    encart.classList.toggle("en-preparation", !!c && c.Etat === "preparation");
    if (texte) texte.innerHTML = !c || !actif ? "Aucun combat en cours dans cette partie."
        : c.Etat === "preparation" ? `Le champ de bataille se prépare…${c.Adversaires ? `<br><em>${echapper(c.Adversaires)}</em>` : ""}<br><strong>Rejoindre</strong>`
        : c.Etat === "en_cours" ? `La bataille fait rage${c.Lieu && c.Lieu.Titre ? ` — ${echapper(c.Lieu.Titre)}` : ""}.<br><strong>Rejoindre le combat</strong>`
        : "Le combat s'achève : le récit reprend…";
    if (arene) {
        arene.classList.toggle("inactif", actif);
        const note = arene.querySelector(".encart-combat-note");
        if (note) note.textContent = actif ? "Fermée tant que le combat du récit n'est pas terminé." : "";
    }
    if (dev) {
        dev.style.display = estDev() ? "flex" : "none";
        const forcer = $("btn-forcer-combat-rp"), abandon = $("btn-abandonner-combat-rp");
        if (forcer) forcer.style.display = actif ? "none" : "inline-block";
        if (abandon) abandon.style.display = actif ? "inline-block" : "none";
    }
}
window.actualiserEncartsCombatRP = actualiserEncarts;

// --- 6.5 LA FENÊTRE DE COMBAT PENDANT LA PRÉPARATION -----------------------
const MOTS_ATTENTE = [
    "Les éclaireurs reconnaissent le terrain…",
    "Le sol se dessine sous vos pieds…",
    "Des silhouettes se dessinent dans la pénombre…",
    "Les armes sortent des fourreaux…",
    "Le vent apporte l'odeur du fer…"
];
function etapesPreparation(c) {
    return [
        { nom: "Le champ de bataille", fait: !!c.Carte },
        { nom: "Les ennemis", fait: !!c.Ennemis },
        { nom: "Les ennemis validés", fait: !!c.Ennemis_Valides },
        { nom: "Leurs pions", fait: !!c.Ennemis_Valides && pionsPrets(c) },
        { nom: "La grille", fait: !!c.Grille },
        { nom: "Le terrain étudié", fait: !!c.Peint },
        { nom: "Les positions", fait: !!c.Deploye }
    ];
}
let voileMontre = false;
function actualiserFenetreCombat() {
    const c = etat();
    const fenetre = $("fenetre-combat");
    if (!fenetre) return;
    let voile = $("voile-combat-rp");
    const ouverte = fenetre.style.display === "block";
    const prep = ouverte && !!c && c.Etat === "preparation";
    if (!prep) {
        // Tout est en place sous les yeux du joueur : le « Tour 1 » qu'on avait
        // retenu pendant la préparation.
        if (voileMontre && ouverte && c && c.Etat === "en_cours" && typeof window.verifierChangementTour === "function") {
            window.DERNIER_TOUR_AFFICHE = 0;
            window.verifierChangementTour(Number(lirePartieVue().Tour_Combat) || 1);
        }
        voileMontre = false;
        if (voile) voile.style.display = "none";
        return;
    }
    if (!voile) {
        voile = document.createElement("div");
        voile.id = "voile-combat-rp";
        voile.className = "voile-combat-rp";
        fenetre.appendChild(voile);
    }
    voile.style.display = "flex";
    voileMontre = true;
    voile.classList.toggle("plein", !c.Carte);
    voile.classList.toggle("bandeau", !!c.Carte);
    const mot = MOTS_ATTENTE[Math.floor(Date.now() / 6000) % MOTS_ATTENTE.length];
    const contenu = `<div class="voile-combat-rp-titre">${c.Carte ? "Les ennemis se préparent…" : "Création du champ de bataille en cours…"}</div>
        <div class="voile-combat-rp-sous">${echapper(c.Lieu && c.Lieu.Titre ? c.Lieu.Titre : mot)}</div>
        <div class="voile-combat-rp-etapes">${etapesPreparation(c).map(e => `<span class="${e.fait ? "fait" : ""}">${e.fait ? "✔" : "…"} ${e.nom}</span>`).join("")}</div>`;
    if (voile.dataset.contenu !== contenu) { voile.dataset.contenu = contenu; voile.innerHTML = contenu; }
    actualiserValidationEnnemis(c);
}

// --- 6.5 bis LA PAGE DES ENNEMIS À VALIDER (v313) ---------------------------
// Nico : « j'aimerais une page transitoire où l'on valide les PNJ en présence
// dans le combat avant que l'IA ne les génère ». MIA_ENNEMIS a composé le
// combat : chacun le voit (au départ, en renfort), peut retoucher un nom ou une
// apparence, et un joueur valide ; alors seulement les pions se dessinent.
// « Tirer d'autres ennemis » renvoie la composition à l'IA.
// v314 : Nico, « pas besoin de leur apparence, juste une liste à décocher si on
// ne les veut pas ». Chacun coché d'avance ; un décoché quitte le combat.
function htmlValidationEnnemis(c) {
    const t = (c.Ennemis || {}).Tirage || {};
    const ligne = (m, i, groupe) => `<li><label class="ennemi-a-valider">
        <input type="checkbox" class="garder-ennemi" data-groupe="${groupe}" data-i="${i}" checked>
        <span class="nom-ennemi-valider">${echapper(m.nom || "")}</span>
        <span class="role-ennemi-valider">${echapper(ROLES[m.archetype] || m.archetype || "")}${m.leader ? " · chef" : ""}</span></label></li>`;
    const depart = (t.depart || []).map((m, i) => ligne(m, i, "depart")).join("");
    const renforts = (t.renforts || []).map((m, i) => ligne(m, i, "renforts")).join("");
    return `<div class="feuille-ennemis">
        <div class="titre-feuille-ennemis">Qui vous fait face ?</div>
        <p class="aide-feuille-ennemis">Décochez ceux que vous ne voulez pas dans ce combat, puis validez : les pions des autres seront dessinés.</p>
        <div class="colonnes-ennemis">
          <div><div class="sous-titre-ennemis">Au départ</div><ul class="liste-ennemis-valider">${depart || "<li><i>personne</i></li>"}</ul></div>
          <div><div class="sous-titre-ennemis">En renfort</div><ul class="liste-ennemis-valider">${renforts || "<li><i>aucun renfort</i></li>"}</ul></div>
        </div>
        <p class="note-feuille-ennemis" id="note-ennemis-rp"></p>
        <div class="boutons-feuille-ennemis">
          <button type="button" class="relancer-ennemis" id="btn-relancer-ennemis">Tirer d'autres ennemis</button>
          <button type="button" class="valider-ennemis" id="btn-valider-ennemis">Valider</button>
        </div></div>`;
}
// (v525) « QUI JOUES-TU ? » Nico : « pour les PNJ suiveurs (page de droite), au début d'un combat un joueur peut décider de
// jouer soit son personnage soit un des PNJ suiveurs ». Pendant une expédition, avant que les pions ne se posent : son
// héros, ou un suiveur (pas déjà pris par un autre joueur). Le choix : Combat_RP.Choix_Suiveurs (expedition.js,
// combattantsDuRecit, en fait le combattant).
function suiveursDuCombat() {
    const e = (window.PARTIE_DATA || {}).Expedition;
    if (!e || !e.En_Cours) return [];
    const morts = new Set((window.PERSOS_JOUEURS_PARTIE || []).filter(h => h && h.statut === "Mort").map(h => h.idPersonnage));
    return (e.Suiveurs || []).filter(id => !morts.has(id));
}
function nomDuMembre(id) {
    const h = (window.PERSOS_JOUEURS_PARTIE || []).find(x => x && x.idPersonnage === id);
    return (h && [h.prenom, h.nom].filter(Boolean).join(" ").trim()) || (window.CAMP && window.CAMP.nomConnu && window.CAMP.nomConnu(id)) || id;
}
function htmlChoixSuiveurs(c) {
    const suiveurs = suiveursDuCombat();
    if (!suiveurs.length) return "";
    const moi = idJoueur(), choix = (c && c.Choix_Suiveurs) || {}, mien = choix[moi] || "";
    const pris = new Set(Object.keys(choix).filter(j => j !== moi).map(j => choix[j]).filter(Boolean));
    const principal = window.EXPEDITION && window.EXPEDITION.principalDe ? window.EXPEDITION.principalDe(moi) : "";
    const bouton = (id, texte) => `<button type="button" class="choix-combattant-rp${mien === id ? " choisi" : ""}" data-combattant="${echapper(id)}"${id && pris.has(id) ? " disabled" : ""}>${echapper(texte)}</button>`;
    return `<div class="sous-titre-ennemis">Qui joues-tu ?</div>
        <div class="choix-combattants-rp">${bouton("", principal ? nomDuMembre(principal) + " (ton héros)" : "Ton héros")}${suiveurs.map(id => bouton(id, nomDuMembre(id) + (pris.has(id) ? " (pris)" : ""))).join("")}</div>`;
}
window.choisirCombattantRP = async function(id) {
    const c = etat();
    if (!c || c.Etat !== "preparation" || c.Ennemis_Valides) return "Le combat a commencé.";
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const moi = idJoueur();
    if (id) {
        if (!suiveursDuCombat().includes(id)) return "Ce personnage ne suit pas l'expédition.";
        const refus = window.EXPEDITION && window.EXPEDITION.incarner ? await window.EXPEDITION.incarner(id) : "";
        if (refus) return refus;
    }
    let refus = "";
    await transaction((data) => {
        const x = data.Combat_RP;
        if (!x || x.Id !== c.Id || x.Etat !== "preparation") return null;
        const choix = { ...(x.Choix_Suiveurs || {}) };
        if (id && Object.keys(choix).some(j => j !== moi && choix[j] === id)) { refus = "Un autre joueur le joue déjà."; return null; }
        if (id) choix[moi] = id; else delete choix[moi];
        return { maj: { "Combat_RP.Choix_Suiveurs": choix } };
    });
    actualiserTout();
    return refus;
};
function actualiserValidationEnnemis(c) {
    let f = $("validation-ennemis-rp");
    const montrer = !!c && c.Etat === "preparation" && !!c.Ennemis && !c.Ennemis_Valides;
    if (!montrer) { if (f) f.style.display = "none"; return; }
    if (!f) {
        f = document.createElement("div");
        f.id = "validation-ennemis-rp";
        f.className = "validation-ennemis-rp";
        f.addEventListener("click", (e) => e.stopPropagation());
        $("fenetre-combat").appendChild(f);
    }
    f.style.display = "flex";
    // Rien n'est réécrit sous les doigts de celui qui retouche.
    const cle = JSON.stringify(c.Ennemis);
    if (f.dataset.cle !== cle) {
        f.dataset.cle = cle;
        f.innerHTML = htmlValidationEnnemis(c);
        $("btn-valider-ennemis").onclick = () => window.validerEnnemisCombatRP();
        $("btn-relancer-ennemis").onclick = () => window.relancerEnnemisCombatRP();
    }
    // (v525) Qui joues-tu ? (son héros ou un suiveur), à part : il suit les choix de chacun.
    const feuille = f.querySelector(".feuille-ennemis");
    let bloc = $("choix-suiveurs-rp");
    if (!bloc && feuille) {
        bloc = document.createElement("div");
        bloc.id = "choix-suiveurs-rp";
        feuille.insertBefore(bloc, feuille.querySelector(".note-feuille-ennemis"));
        bloc.addEventListener("click", async (e) => {
            const b = e.target.closest("[data-combattant]");
            if (!b || b.disabled) return;
            const refus = await window.choisirCombattantRP(b.dataset.combattant);
            const n = $("note-ennemis-rp");
            if (n) n.textContent = refus || "";
        });
    }
    if (bloc) { const h = htmlChoixSuiveurs(c); if (bloc.dataset.h !== h) { bloc.dataset.h = h; bloc.innerHTML = h; } }
}
// (v388) `choix` : ceux qu'on a écartés ailleurs ({ depart, renforts } : des Set d'indices),
// depuis la double page des combats du livre (grimoire_combats.js) ; sans lui, les cases
// de la fenêtre de combat.
window.validerEnnemisCombatRP = async function(choix) {
    const c = etat();
    if (!c || c.Etat !== "preparation" || !c.Ennemis || c.Ennemis_Valides) return false;
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const f = $("validation-ennemis-rp");
    const retires = { depart: new Set(choix && choix.depart ? choix.depart : []), renforts: new Set(choix && choix.renforts ? choix.renforts : []) };
    if (f && !choix) f.querySelectorAll(".garder-ennemi").forEach(el => { if (!el.checked) retires[el.dataset.groupe].add(Number(el.dataset.i)); });
    const t0 = c.Ennemis.Tirage || {};
    const restants = (t0.depart || []).length - retires.depart.size + (t0.renforts || []).length - retires.renforts.size;
    if (restants <= 0 || (t0.depart || []).length - retires.depart.size <= 0) {
        const n = $("note-ennemis-rp");
        if (n) n.textContent = "Gardez au moins un adversaire au départ.";
        return false;
    }
    const ok = await transaction((data) => {
        const x = data.Combat_RP;
        if (!x || x.Id !== c.Id || !x.Ennemis || x.Ennemis_Valides) return null;
        const e = JSON.parse(JSON.stringify(x.Ennemis));
        ["depart", "renforts"].forEach(g => { e.Tirage[g] = (e.Tirage[g] || []).filter((m, i) => !retires[g].has(i)); });
        // Les apparences que plus personne ne porte : leurs pions ne seront pas dessinés.
        const portes = new Set([...(e.Tirage.depart || []), ...(e.Tirage.renforts || [])].map(m => m.visuel));
        Object.keys(e.Visuels || {}).forEach(k => { if (!portes.has(k)) delete e.Visuels[k]; });
        return { maj: { "Combat_RP.Ennemis": e, "Combat_RP.Ennemis_Valides": { Par: idJoueur(), Nom: nomJoueur(), Le: Date.now(), Retires: retires.depart.size + retires.renforts.size } } };
    });
    actualiserTout();
    if (ok) setTimeout(poursuivre, 0);
    return !!ok;
};
window.relancerEnnemisCombatRP = async function() {
    const c = etat();
    if (!c || c.Etat !== "preparation" || !c.Ennemis || c.Ennemis_Valides) return false;
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    const ok = await transaction((data) => {
        const x = data.Combat_RP;
        if (!x || x.Id !== c.Id || x.Ennemis_Valides) return null;
        return { maj: { "Combat_RP.Ennemis": deleteField(), "Combat_RP.Tokens": {} } };
    });
    faits.delete(c.Id + ":ennemis");
    actualiserTout();
    if (ok) setTimeout(poursuivre, 0);
    return !!ok;
};

// =========================================================================
//  7. À CHAQUE NOUVELLE DE LA PARTIE (app.js)
// =========================================================================
// --- 6.6 LE BOUTON POUR TOUS (v367) ----------------------------------------
// Nico : « quand le combat se lance, fais en sorte que tous les joueurs puissent
// avoir le bouton pour se téléporter dans la map de combat ». La note du livre ne
// se voit que dans le récit : ce bouton-ci flotte au-dessus de tout, pour chaque
// joueur de la partie, tant que le combat se prépare ou se joue et que sa fenêtre
// de combat n'est pas ouverte.
function actualiserBoutonRejoindre() {
    const c = etat();
    const fenetre = $("fenetre-combat");
    const dansLeCombat = !!(fenetre && fenetre.style.display === "block");
    const enPartie = !!window.ID_PARTIE_COURANTE;
    // (v388) Pas sur la double page des combats du livre : elle a son propre bouton.
    const surLaPage = !!(window.GRIMOIRE_COMBATS && window.GRIMOIRE_COMBATS.ouverte());
    const voulu = enPartie && !!c && ["preparation", "en_cours"].includes(c.Etat) && !dansLeCombat && !surLaPage;
    let b = $("bouton-rejoindre-combat");
    if (!voulu) { if (b) b.remove(); return; }
    if (!b) {
        b = document.createElement("button");
        b.type = "button";
        b.id = "bouton-rejoindre-combat";
        b.className = "bouton-rejoindre-combat";
        b.addEventListener("click", () => { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); window.rejoindreCombatRP(); });
        document.body.appendChild(b);
    }
    const texte = c.Etat === "preparation" ? (window.GRIMOIRE_COMBATS ? "⚔️ Le combat se prépare" : "⚔️ Le combat se prépare — Rejoindre") : "⚔️ Rejoindre le combat";
    if (b.textContent !== texte) b.textContent = texte;
}
setInterval(() => { if (document.hidden) return; try { actualiserBoutonRejoindre(); } catch (e) {} }, 1000);   // (v385) endormi en arrière-plan

function actualiserTout() {
    try { actualiserBoutonRejoindre(); } catch (e) { console.error("Combat du récit (bouton) :", e); }
    try { if (window.GRIMOIRE_COMBATS) window.GRIMOIRE_COMBATS.maj(); } catch (e) { console.error("Combat du récit (livre) :", e); }
    try { actualiserEncarts(); } catch (e) { console.error("Combat du récit (encarts) :", e); }
    try { actualiserFenetreCombat(); } catch (e) { console.error("Combat du récit (fenêtre) :", e); }
}
window.actualiserCombatRPAffichage = actualiserTout;
// (v388) Ce que la double page des combats du livre lit (grimoire_combats.js).
window.combatRPLivre = {
    etat: () => etat(), etapes: (c) => etapesPreparation(c), roles: ROLES,
    motAttente: () => MOTS_ATTENTE[Math.floor(Date.now() / 6000) % MOTS_ATTENTE.length]
};

window.appliquerCombatRPDeLaPartie = function(p) {
    partieVue = p || {};
    const c = etat(partieVue);
    if (c && c.Ennemis && c.Ennemis.Visuels) derniersEnnemis = c.Ennemis;
    surveillerImagesDuCombat(c);
    // (v335) Un combat du récit se prépare ou se joue : le plateau de combat se charge.
    if (c && ["preparation", "en_cours"].includes(c.Etat) && typeof window.assurerPlateauCombat === "function") window.assurerPlateauCombat();
    actualiserTout();
    if (!c) return;
    if (c.Etat === "preparation") {
        if (estCreateur(c)) poursuivre();
        else verifierRelais(c);
    } else if (c.Etat === "en_cours") {
        suivreLaFin(c, partieVue);
    } else if (c.Etat === "narration") {
        // (v367, Nico : « après le combat perdu, j'ai été téléporté sur le RP, niquel,
        // mais pas mes deux frères ») : le récit reprend dès qu'un poste croit tout le
        // monde revenu ; un poste encore au combat revient lui aussi (sa défaite vue,
        // ou son butin refermé), au lieu d'y rester. (Seulement avec sa fin connue :
        // sans elle, suivreLaFin croirait le combat abandonné.)
        if (partieVue.Fin_Combat && partieVue.Fin_Combat.idRencontre === c.ID_Rencontre) suivreLaFin(c, partieVue);
        if (Date.now() - (Number(c.Narration_Le) || 0) > R.narrationBloqueeMs)
            transaction((data) => (data.Combat_RP && data.Combat_RP.Id === c.Id && data.Combat_RP.Etat === "narration") ? { maj: { Combat_RP: deleteField() } } : null);
    }
};

// Le texte du bandeau d'attente change de temps en temps.
setInterval(() => { if (window.combatRPEnPreparation()) actualiserFenetreCombat(); }, 6000);

// =========================================================================
//  6. (v457) LES RÉPLIQUES DES PNJ ENNEMIS
// =========================================================================
//  Nico : « en combat RP, que les PNJ ennemis parlent de temps en temps en balançant une phrase
//  rôle play : au début de leur tour, une chance sur quatre, selon leur caractère et la situation.
//  L'écran devient noir comme le dialogue privé, on voit l'avatar ennemi et sa phrase ; un clic
//  n'importe où ferme la fenêtre et le combat se poursuit. Pareil quand un joueur tombe KO : une
//  phrase d'un des PNJ nommés encore présents. »
//    · écrites une fois, pendant la préparation (Combat_RP.Repliques : [{ Nom, Debut, Blesse, Seul, Ko }]) ;
//    · rejouées par le pont du combat (pont_combat.js, `replique`) : le même tirage sur chaque poste
//      (le combat, la manche, le combattant), la fenêtre attend le clic.
const PROMPT_REPLIQUES = `Tu écris les répliques de combat de PNJ nommés, dans un jeu de rôle d'heroic fantasy antique (Ivalis).
Pour chaque PNJ, des phrases courtes (une ou deux phrases, 25 mots au plus) qu'il lance à voix haute pendant le combat contre les héros,
fidèles à son caractère, à sa façon de parler et à ce qui a déclenché le combat. Pas de description, seulement ce qu'il dit ;
un geste bref peut s'écrire entre astérisques (*il crache par terre*). En français, tutoiement ou vouvoiement selon le personnage.
JAMAIS LE NOM D'UN HÉROS : le PNJ ne le connaît pas forcément. Il les interpelle autrement (« toi », « l'étranger », « la grande gueule », « vermine »…).
Réponds en JSON : { "pnj": [ { "nom": "son nom exact", "debut": [3 phrases quand son tour commence et qu'il est en forme],
"blesse": [2 phrases quand il est grièvement blessé], "seul": [2 phrases quand il est le dernier de son camp debout],
"ko": [3 phrases quand un des héros tombe à terre, sans le nommer] } ] }`;
async function ecrireLesRepliques() {
    const c = etat();
    const tirage = (c && c.Ennemis && c.Ennemis.Tirage) || {};
    const noms = [...new Set([...(tirage.depart || []), ...(tirage.renforts || [])].filter(x => x && x.pnj).map(x => x.pnj))];
    if (!noms.length) { await maj({ "Combat_RP.Repliques": [] }); return; }
    const partie = await lirePartie();
    const [messages, lieu] = await Promise.all([lireMessages(R.messagesLieu), contexteDuLieu(partie)]);
    let fiches = Object.values((lieu.env && lieu.env.pnjsPresents) || {}).filter(f => f && noms.some(n => normaliser(n) === normaliser(f.Nom_PNJ)));
    const ids = fiches.map(f => f.idDoc).filter(Boolean);
    if (ids.length && window.SOCIAL && typeof window.SOCIAL.lireAmes === "function") {
        const ames = await window.SOCIAL.lireAmes(window.ID_PARTIE_COURANTE, ids).catch(() => ({}));
        fiches = fiches.map(f => { const a = (ames || {})[f.idDoc]; return a && a.psyche ? { ...f, __caractere: window.SOCIAL.caractere(a.psyche), __humeur: a.humeur && a.humeur.emotion ? a.humeur.emotion : "" } : f; });
    }
    const decrire = (nom) => { const f = fiches.find(x => normaliser(x.Nom_PNJ) === normaliser(nom)) || {};
        return `- ${nom} (${[f.Race, f.Occupation].filter(Boolean).join(", ") || "?"})` + (f.__caractere ? ` — caractère : ${f.__caractere}` : "")
            + (f.__humeur ? ` — humeur : ${f.__humeur}` : "") + (f.Style_De_Parole ? ` — façon de parler : ${f.Style_De_Parole}` : "")
            + (f.Description_Physique ? ` — allure : ${String(f.Description_Physique).slice(0, 200)}` : ""); };
    const r = await demanderJSON({ systeme: PROMPT_REPLIQUES, temperature: 0.9,
        texte: `--- CE QUI A DÉCLENCHÉ LE COMBAT ---\n${c.Raison || ""}\n\n--- LES PNJ NOMMÉS QU'AFFRONTENT LES HÉROS ---\n${noms.map(decrire).join("\n")}\n\n--- LES ${R.messagesLieu} DERNIERS MESSAGES ---\n${messages}` });
    const phrases = (l, n) => (Array.isArray(l) ? l : []).map(x => String(x || "").trim().slice(0, 240)).filter(Boolean).slice(0, n);
    const repliques = noms.map(nom => {
        const x = ((r && r.pnj) || []).find(y => y && normaliser(y.nom) === normaliser(nom)) || {};
        return { Nom: nom, Debut: phrases(x.debut, 4), Blesse: phrases(x.blesse, 3), Seul: phrases(x.seul, 3), Ko: phrases(x.ko, 4) };
    }).filter(x => x.Debut.length || x.Ko.length);
    await maj({ "Combat_RP.Repliques": repliques });
    console.log(`💬 [Combat du récit] Les répliques de ${repliques.map(x => x.Nom).join(", ") || "personne"}.`);
}
window.ecrireLesRepliquesCombatRP = ecrireLesRepliques;

const CHANCE_REPLIQUE = 4;             // une chance sur quatre, au début du tour d'un PNJ nommé
const DUREE_MAX_REPLIQUE = 25000;      // sans clic, la fenêtre se ferme d'elle-même
// Un tirage que chaque poste refait à l'identique (FNV-1a) : 0 ≤ x < 1.
function tirageCommun(cle) {
    let h = 2166136261;
    for (let i = 0; i < cle.length; i++) { h ^= cle.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 100000) / 100000;
}
const ficheDe = (id) => (window.PERSOS_PARTIE || []).find(f => f && f.idPersonnage === id) || null;
const repliquesDe = (nom) => ((etat() || {}).Repliques || []).find(x => x && normaliser(x.Nom) === normaliser(nom)) || null;
const choisir = (liste, cle) => (liste && liste.length ? liste[Math.floor(tirageCommun(cle) * liste.length) % liste.length] : "");
// Ce que le PNJ dit, ou rien : `etape` du journal du combat, `etatAvant` l'état d'avant elle.
function repliqueDuMoment(etape, etatAvant) {
    const c = etat();
    if (!c || c.Etat !== "en_cours" || !Array.isArray(c.Repliques) || !c.Repliques.length || !etape) return null;
    const combattants = (etatAvant && etatAvant.combattants) || {};
    const pnjDe = (id) => { const f = ficheDe(id), x = combattants[id]; return f && f.pnjNomme && x && x.estMonstre !== false && !x.aTerre ? { id, f, x, r: repliquesDe(f.pnjNomme) } : null; };
    if (etape.type === "tour") {
        if (etape.phase && etape.phase !== "Resolution") return null;
        const tete = (etape.file || [])[0], id = tete && (tete.id || tete.idPersonnage);
        const p = id ? pnjDe(id) : null;
        if (!p || !p.r) return null;
        const cle = `${c.Id}|${etape.manche}|${id}|${(etape.ontJoue || []).length}`;
        if (tirageCommun(cle + "|parle") >= 1 / CHANCE_REPLIQUE) return null;
        const pv = Number(p.x.pv), pvMax = Number(p.x.pvMax);
        const allies = Object.values(combattants).filter(x => x && x.id !== id && x.estMonstre && !x.aTerre && !x.estIllusion && !x.totem);
        const liste = !allies.length && p.r.Seul.length ? p.r.Seul : pvMax > 0 && pv / pvMax <= 0.35 && p.r.Blesse.length ? p.r.Blesse : p.r.Debut;
        const texte = choisir(liste, cle + "|phrase");
        return texte ? { nom: p.f.pnjNomme, image: p.f.urlCloudinary || "", texte } : null;
    }
    if (etape.type === "chute") {
        const heros = combattants[etape.cible], fh = ficheDe(etape.cible);
        if (!heros || heros.estMonstre || heros.estIllusion || !fh || fh.estMonstre) return null;
        const pnjs = Object.keys(combattants).map(pnjDe).filter(p => p && p.r && p.r.Ko.length).sort((a, b) => (a.id < b.id ? -1 : 1));
        if (!pnjs.length) return null;
        const cle = `${c.Id}|ko|${etape.cible}|${etatAvant.manche || 0}`;
        const p = pnjs[Math.floor(tirageCommun(cle + "|qui") * pnjs.length) % pnjs.length];
        // (v459) Nico : « ne lui fais pas dire son nom : ce n'est pas dit que le personnage connaisse le nom du héros ».
        // (Une réplique écrite avant, avec la marque {heros}, la perd.)
        const brut = choisir(p.r.Ko, cle + "|phrase").replace(/\s*,?\s*\{heros\}\s*,?\s*/gi, " ").replace(/\s+([.,])/g, "$1").trim();
        const texte = brut.charAt(0).toUpperCase() + brut.slice(1);
        return texte ? { nom: p.f.pnjNomme, image: p.f.urlCloudinary || "", texte } : null;
    }
    return null;
}
window.repliqueDuMomentCombatRP = repliqueDuMoment;
// LA FENÊTRE : le fond noir et l'avatar du dialogue privé (discussion_privee.css) ; un clic la ferme.
const htmlPhrase = (t) => echapper(t).replace(/\*([^*]+)\*/g, '<span class="geste-dp">$1</span>');
function montrerReplique(r) {
    return new Promise((fini) => {
        const f = document.createElement("div");
        f.className = "discussion-privee replique-combat";
        f.dataset.tour = "pnj";
        f.innerHTML = (r.image ? `<img class="avatar-dp pnj" src="${echapper(r.image)}" alt="" draggable="false">`
                               : `<div class="avatar-dp pnj sans-image"><span>${echapper(String(r.nom).charAt(0))}</span></div>`)
            + `<div class="encart-dp pnj"><div class="nom-dp">${echapper(r.nom)}</div><div class="texte-dp">${htmlPhrase(r.texte)}</div>`
            + `<div class="suite-dp">Toucher pour continuer</div></div>`;
        let ferme = false;
        const fermer = () => { if (ferme) return; ferme = true; clearTimeout(minuteur); f.remove(); fini(true); };
        const minuteur = setTimeout(fermer, DUREE_MAX_REPLIQUE);
        f.addEventListener("pointerup", fermer);
        f.addEventListener("click", fermer);
        document.body.appendChild(f);
    });
}
window.repliqueCombatRP = async function (etape, etatAvant) {
    const r = repliqueDuMoment(etape, etatAvant);
    if (!r) return false;
    console.log(`💬 [Combat du récit] ${r.nom} : « ${r.texte} »`);
    return montrerReplique(r);
};
