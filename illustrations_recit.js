// =========================================================================
//  IVALIS — MIA_ILLUSTRATEUR : LES CROQUIS DU RÉCIT (v314)
// =========================================================================
//  Nico : « un nouvel agent IA, qui se lance après que le Narrateur a écrit.
//  Il analyse les derniers posts des joueurs et le dernier post du Narrateur,
//  et cherche s'il y a une situation rigolote, dramatique, ou quelque chose de
//  marquant / attachant, pour en faire une petite illustration qui se dessine,
//  de taille aléatoire, dans le livre à la suite du paragraphe en cours. Les
//  mêmes paramètres de qualité que les tokens ; les images des personnages et
//  leurs noms en référence, comme pour les avatars ; un croquis à la plume sur
//  fond violet, détouré comme les avatars. Une scène, ou un personnage en
//  particulier. S'il découvre un PNJ nommé qui n'existe pas dans la base, il
//  crée son image dans ce même style, l'affiche en pleine page sur la
//  prochaine page libre, et range son image dans la base. »
//
//  Le poste qui a fait parler le Narrateur l'appelle (ia_master.js) :
//    1. le texte (Mistral) : y a-t-il un moment à dessiner ? lequel ? quels
//       héros, quels PNJ nommés y apparaissent ?
//    2. l'image (gpt-image, qualité « low » comme les pions) : un croquis à
//       l'encre sur fond magenta, les portraits des héros (et des PNJ connus)
//       en références ; puis le détourage et le dépôt (televerserImageDetouree) ;
//    3. le message du Narrateur reçoit son Illustration (url, proportions,
//       taille au hasard) : le livre la pose après ses paragraphes
//       (grimoire_recit.js) ;
//    4. les PNJ nommés sans portrait : leur croquis en pied, rangé dans leur
//       fiche (Monde_PNJ, créée s'il le faut), et posé en pleine page
//       (Portraits_PNJ du message).
//  Pas à chaque réponse : seulement quand l'IA trouve un vrai moment, et au
//  plus une illustration toutes les deux réponses du Narrateur.
//
//  v315 (Nico : « l'IA n'a pas reçu le design de mes personnages, elle a créé
//  trois personnages inconnus ; utilise le même procédé que pour l'image de
//  référence de l'avatar quand il change d'habit ; l'image est pixelisée ; pas
//  forcément de fond, on ne dessine que ce qui est strictement important ») :
//    · les héros se lisent dans les DEUX listes de la partie (la liste des
//      joueurs pouvait être vide : aucun héros, aucune référence) ; ceux du
//      croquis sont ceux que l'agent nomme, plus ceux dont le prénom est écrit
//      dans sa description ; s'il parle du groupe sans les nommer, ceux que le
//      Narrateur cite ;
//    · comme pour l'avatar rhabillé (objets_ia.js, dessinerAvatarHabille) :
//      chaque portrait de référence (v417 : l'avatar du moment, avec sa tenue,
//      sinon le portrait de référence),
//      mis en PNG carré sur le magenta (imageVersBlobPng), joint en image[] à
//      /v1/images/edits, dans l'ordre annoncé par le texte, qualité
//      « low » ; un héros dont le portrait ne se lit pas : pas de croquis
//      (plutôt rien que trois inconnus) ; un héros qui n'a encore aucun
//      portrait : décrit en mots (genre, race, classe) ;
//    · qualité « low » et dépôt en q_auto:best ;
//    · le croquis ne montre que l'essentiel : les personnages, et un décor
//      seulement s'il sert ce qu'on raconte.
//
//  v346 (Nico : « les images vont se mettre en pleine double page, en dégradé
//  comme les fonds des classes et des races ; il faut le personnage, et on fait
//  le décor derrière ; on garde le côté cinématographique » ; « reprends le style
//  graphique de la base, celui de la création des avatars » ; « un lieu seul sans
//  personnage si besoin » ; « pour les nouveaux PNJ, le même procédé que l'avatar
//  des personnages joueurs, en pleine page de droite ») :
//    · plus de croquis à l'encre : une illustration de concept art en 16:9, les
//      personnages sur la moitié droite, la moitié gauche calme (le texte du
//      carnet s'y écrit) ; le style est celui de Cerveau_IA/INST_76839 ;
//    · déposée telle quelle (pas de détourage) ; le livre la pose sur une double
//      page (grimoire_recit.js) ;
//    · le portrait d'un PNJ nouveau : ia_master.js (portraitPnjFaconAvatar).
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, updateDoc, setDoc, getDocs, collection, query, where } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const R = window.REGLAGES_ILLUSTRATIONS = window.REGLAGES_ILLUSTRATIONS || {
    actif: true,
    ecart: 2,                 // au plus une illustration toutes les N réponses du Narrateur
    qualite: "low",
    portraitsMax: 2,          // portraits pleine page par réponse, au plus
    // (v326) N réponses du Narrateur sans croquis : un gros plan d'un héros, d'office.
    // (v430) Nico : « ça ne va pas, il génère une image à chaque génération du Narrateur » →
    // « les moments forts seulement » : plus de croquis forcé (0), et l'agent est plus strict.
    forcerApres: 0
};
if (R.forcerApres === undefined) R.forcerApres = 0;

const lireCles = () => (typeof window.clesApiIvalis === "function" ? window.clesApiIvalis() : {});
// (v566) Le dépôt des images : le service des images (images_service.js), serveur d'images ou clés du navigateur.
const aLesCles = () => { const c = lireCles(); return !!(c.openai && globalThis.IMAGES.pret()) && typeof window.fetchMistral === "function"; };
const sansAccent = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
// v323 : un nom se reconnaît à ses mots. Le héros « A- Fargus » est « Fargus »
// dans le récit : comparer le premier mot (« a- » contre « fargus ») le perdait,
// aucune image de référence ne partait, et le dessinateur inventait des gens.
const MOTS_VIDES = new Set(["the", "and", "les", "des", "une", "von", "van", "del", "der", "grand", "grande", "petit", "old", "young", "dark", "sir", "dame",
    "maitre", "seigneur", "capitaine", "pretre", "pretresse", "sage", "vieux", "vieille", "pere", "mere", "frere", "soeur", "messire", "sire", "le", "la"]);
const motsDuNom = (t) => sansAccent(t).replace(/[^a-z0-9]+/g, " ").split(" ").filter(m => m.length >= 3 && !MOTS_VIDES.has(m));
const memeNom = (a, b) => {
    const x = sansAccent(a), y = sansAccent(b);
    if (!x || !y) return false;
    if (x === y) return true;
    // (v330) Le premier mot seulement s'il n'est pas un titre (« Grand Prêtre Orsin » ≠ « Grand Maître Varos »).
    const px = x.split(/\s+/)[0], py = y.split(/\s+/)[0];
    if (px === py && !MOTS_VIDES.has(px.replace(/[^a-z0-9]/g, ""))) return true;
    if (typeof window.memeNomPNJIvalis === "function" && window.memeNomPNJIvalis(a, b)) return true;   // (les titres : maître, seigneur…)
    const mx = motsDuNom(a), my = new Set(motsDuNom(b));
    return mx.some(m => my.has(m));
};
// (v315 : les deux listes, réunies — PERSOS_JOUEURS_PARTIE peut être un tableau vide.)
function herosDeLaPartie() {
    const vus = new Set();
    return [...(window.PERSOS_JOUEURS_PARTIE || []), ...(window.PERSOS_PARTIE || [])].filter(p => {
        if (!p || p.estIllusion || p.estMonstre || (p.camp && p.camp !== "Allié") || !p.prenom) return false;
        const cle = p.idPersonnage || p.prenom;
        if (vus.has(cle)) return false;
        vus.add(cle);
        return true;
    });
}
// Le prénom écrit dans un texte, en mot entier (sans accents ni casse).
const nommeDans = (texte, prenom) => {
    const t = " " + sansAccent(texte).replace(/[^a-z0-9]+/g, " ") + " ";
    const n = sansAccent(prenom).replace(/[^a-z0-9]+/g, " ").trim();
    if (!n) return false;
    if (t.includes(" " + n + " ")) return true;
    return motsDuNom(prenom).some(m => t.includes(" " + m + " "));      // (v323) « Fargus » pour « A- Fargus »
};
// LES HÉROS DU CROQUIS : ceux que l'agent nomme, ceux que sa description
// nomme ; s'il parle d'eux sans les nommer (« the heroes », « the group »…),
// ceux que le Narrateur cite.
function herosDuCroquis(avis, texteMJ) {
    const tous = herosDeLaPartie();
    const choisis = tous.filter(h => (avis.heros || []).some(n => memeNom(h.prenom, n)) || nommeDans(avis.description || "", h.prenom));
    if (!choisis.length && /\b(heroes|hero|heroine|adventurers?|companions?|party|group|travell?ers?|friends)\b/i.test(avis.description || "")) {
        return tous.filter(h => nommeDans(texteMJ || "", h.prenom)).slice(0, MAX_FIGURES);
    }
    return choisis.slice(0, MAX_FIGURES);
}
// (v428) Nico : « limiter le plan à deux personnages au plus, avec tout l'équipement qu'ils
// portent ; des plans plus rapprochés, dynamiques ». Deux figures au plus dans l'image.
const MAX_FIGURES = 2;
window.MAX_FIGURES_ILLUSTRATEUR = MAX_FIGURES;
// LES ACTEURS DU CROQUIS (v323) : la mise en scène de l'agent, figure par
// figure, chaque héros relié à sa fiche (son identifiant H1…, sinon son nom).
// Un héros qu'on ne retrouve pas : `perdus` (le croquis ne part pas : plutôt
// rien qu'un inconnu à sa place).
function acteursDuCroquis(avis, texteMJ) {
    const tous = herosDeLaPartie();
    let liste = Array.isArray(avis.acteurs) ? avis.acteurs.filter(a => a && (a.nom || a.id)) : [];
    const res = { heros: [], pnj: [], autres: [], perdus: [], scene: {} };
    const enScene = (a) => [a.place, a.action, a.expression].map(x => String(x || "").trim()).filter(Boolean).join("; ");
    // (v451) Nico : « un homme est allé plus loin, seul, faire des signaux avec une lampe à huile ; l'IA m'a
    // fait une image de lui, mais à côté il y a mon personnage, comme si elle se sentait obligée de mettre
    // deux personnes ». UN personnage (« sujet » : « personnage ») se dessine seul : une figure, la sienne —
    // un héros seulement si la phrase du moment le nomme, sinon le PNJ ou l'être sans nom.
    const seul = String(avis.sujet || "") === "personnage";
    const max = seul ? 1 : MAX_FIGURES;
    const estHeros = (a) => { const id = String(a.id || "").trim().toUpperCase(), type = String(a.type || "").toLowerCase();
        return /^H\d+$/.test(id) || type === "heros" || (type !== "pnj" && type !== "autre" && tous.some(x => memeNom(x.prenom, String(a.nom || "")))); };
    if (seul && liste.length > 1) {
        const extrait = String(avis.extrait || "");
        liste = [liste.find(a => estHeros(a) && nommeDans(extrait, String(a.nom || ""))) || liste.find(a => !estHeros(a)) || liste[0]];
    }
    const place = () => res.heros.length + res.pnj.length + res.autres.length < max;
    if (!liste.length) {
        res.heros = herosDuCroquis(avis, texteMJ);
        if (seul && ((avis.pnj_dans_le_croquis || []).filter(Boolean).length || (Array.isArray(avis.autres) ? avis.autres : []).filter(Boolean).length))
            res.heros = res.heros.filter(h => nommeDans(String(avis.extrait || ""), h.prenom));
        res.heros = res.heros.slice(0, max);
        (avis.pnj_dans_le_croquis || []).filter(Boolean).map(String).forEach(n => { if (place()) res.pnj.push(n); });
        (Array.isArray(avis.autres) ? avis.autres : []).filter(Boolean).map(String).forEach(n => { if (place()) res.autres.push(n); });
        return res;
    }
    liste.slice(0, 6).forEach(a => {
        if (!place()) return;               // (v428) deux figures au plus : les premières de la mise en scène
        const id = String(a.id || "").trim().toUpperCase(), nom = String(a.nom || "").trim();
        const type = String(a.type || "").toLowerCase();
        const parId = /^H\d+$/.test(id) ? tous[Number(id.slice(1)) - 1] : null;
        const h = parId || (type !== "pnj" && type !== "autre" ? tous.find(x => memeNom(x.prenom, nom)) : null);
        if (h) { if (!res.heros.includes(h)) { res.heros.push(h); res.scene[h.prenom] = enScene(a); } return; }
        if (type === "heros" || /^H\d+$/.test(id)) { res.perdus.push(nom || id); return; }
        if (type === "pnj") { res.pnj.push(nom); res.scene[nom] = enScene(a); return; }
        res.autres.push(nom + (enScene(a) ? ` (${enScene(a)})` : ""));
    });
    return res;
}
window.acteursDuCroquisIllustrateur = acteursDuCroquis;   // (pour les bancs)
// LE GROS PLAN FORCÉ (v326) : un héros de la partie qui a son portrait — de
// préférence un que le Narrateur vient de citer —, en gros plan, saisi dans ce
// moment (la phrase du récit qui parle de lui part avec).
// (v417) L'apparence actuelle d'un héros : son avatar du moment (la tenue qu'il porte,
// ses blessures), sinon son portrait de référence.
const apparenceActuelle = (h) => (h && (h.urlCloudinary || h.urlAvatarEquipe || h.urlPortraitReference)) || "";
// (v428) Nico : « pour les images des personnages, propose à l'IA des prises de vue originales
// et dynamiques ». Une au hasard pour le gros plan forcé ; la liste part aussi à l'agent.
const PRISES_DE_VUE = [
    "dynamic close-up, dutch angle, the hero leaning toward the camera, strong rim light",
    "low-angle hero shot from below, the hero towering against the sky, wind in the clothes",
    "over-the-shoulder shot from behind the hero, their face turned in three-quarter view toward the action",
    "tight medium shot in mid-motion, a slight motion blur on the edges, the weapon caught in the movement",
    "high-angle shot looking down at the hero, who looks up at the camera, dramatic shadows",
    "close shot through foreground elements (leaves, smoke, sparks) partially framing the hero",
    "profile shot, the hero's silhouette cut out by a backlight, the eyes catching the light",
    "wide-lens close-up, slight fisheye perspective, the hero's hand reaching toward the viewer"
];
window.PRISES_DE_VUE_ILLUSTRATEUR = PRISES_DE_VUE;
function grosPlanForce(texteMJ) {
    const tous = herosDeLaPartie();
    const avecImage = tous.filter(h => h.urlPortraitReference || h.urlCloudinary);
    const cites = avecImage.filter(h => nommeDans(texteMJ || "", h.prenom));
    const choix = cites.length ? cites : avecImage;
    if (!choix.length) return null;
    const h = choix[Math.floor(Math.random() * choix.length)];
    const phrases = String(texteMJ || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").split(/(?<=[.!?…»])\s+/).filter(Boolean);
    const siennes = phrases.filter(ph => nommeDans(ph, h.prenom));
    const extrait = (siennes.length ? siennes.slice(-2) : phrases.slice(-1)).join(" ").slice(0, 500);
    return {
        illustrer: true, moment: "gros plan", sujet: "personnage", force: true,
        // (v346) Un plan moyen, le héros sur la moitié droite, le décor du moment derrière lui.
        description: `${h.prenom} at this very moment of the story, in the place where it happens: a strong, expressive face and body language reacting to what is happening.`,
        acteurs: [{ id: "H" + (tous.indexOf(h) + 1), nom: h.prenom, type: "heros", place: "right",
                    action: "medium shot, caught in the moment", expression: "the emotion of this moment of the story" }],
        mise_en_scene: `${PRISES_DE_VUE[Math.floor(Math.random() * PRISES_DE_VUE.length)]}; the hero on the right half of the frame, wearing all of their current equipment; the setting of the scene behind, calm and quiet on the left half`,
        extrait, pnj_nommes: []
    };
}
window.grosPlanForceIllustrateur = grosPlanForce;   // (pour les bancs)
// (v367) Ce qu'un héros a en main : main droite, main gauche (une arme, un bouclier).
const armesDuHeros = (h) => [h && h.equipMainDroite, h && h.equipMainGauche].filter(o => o && o.nom)
    .map(o => ({ nom: String(o.nom), type: String(o.type || ""), image: String(o.image || "") }));
window.armesDuHerosIllustrateur = armesDuHeros;   // (pour les bancs)
const decrireHeros = (h) => [h.genre ? (/f/i.test(h.genre) ? "a woman" : "a man") : "", h.race, h.classe].filter(Boolean).join(", ");
window.herosDuCroquisIllustrateur = herosDuCroquis;   // (pour les bancs)
// Le chroniqueur (le « je » du Narrateur) n'est jamais dessiné : ses phrases
// sortent de la description (v318).
function sansLeNarrateur(description) {
    const lui = /\b(narrator|chronicler|storyteller|journal[- ]writer|the writer|I|me|my|myself|we|us|our|ourselves)\b/i;
    const phrases = String(description || "").split(/(?<=[.!?])\s+/).filter(Boolean);
    const garde = phrases.filter(ph => !lui.test(ph));
    if (garde.length) return garde.join(" ").trim();
    // Tout parlait de lui : on garde la phrase, sans lui (« the narrator holds a
    // torch behind Kaya » → « Kaya »… le reste de la scène suffit au dessin).
    return phrases.map(ph => ph.replace(/\b(the )?(narrator|chronicler|storyteller)( of the journal)?\b[^,;.]*?\b(behind|beside|next to|near|with|watching|while)\b/gi, "")
        .replace(/\b(the )?(narrator|chronicler|storyteller)\b/gi, "").replace(/\b(I|me|my|we|us|our)\b/gi, "").replace(/\s{2,}/g, " ").trim())
        .filter(Boolean).join(" ");
}
window.sansLeNarrateurBanc = sansLeNarrateur;

// LA CADENCE : les réponses du Narrateur depuis la dernière illustration (par partie).
const cleCadence = () => "ivalis_illus_ecart_" + (window.ID_PARTIE_COURANTE || "");
const ecrireEcart = (n) => { try { localStorage.setItem(cleCadence(), String(n)); } catch (e) {} };

// ---------------------------------------------------------------------
//  1. LE REGARD : Y A-T-IL UN MOMENT À DESSINER ?
// ---------------------------------------------------------------------
const PROMPT_AGENT = `Tu es MIA_ILLUSTRATEUR, l'illustrateur du carnet de voyage d'un groupe d'aventuriers (jeu de rôle, Antiquité fantastique). Après chaque réponse du Narrateur, tu lis les dernières actions des joueurs et cette réponse, et tu décides s'il y a UN moment qui mérite une illustration cinématographique en double page dans le carnet.

QUAND DESSINER : SEULEMENT LES MOMENTS FORTS, rares — un tournant de l'histoire : un danger mortel, un affrontement qui éclate, une mort, une perte, une trahison, une révélation qui change tout, une rencontre décisive, ou l'arrivée dans un lieu vraiment grandiose vu pour la première fois. Une discussion, une négociation, une scène d'auberge, un trajet, un achat, une plaisanterie, une petite maladresse, un geste aimable, un lieu déjà vu : NE DESSINE PAS. La plupart des réponses du Narrateur ne méritent AUCUNE illustration : au plus une sur cinq environ. Note "force" de 1 à 10 l'intensité du moment ; ne propose "illustrer": true que pour une force de 8 ou plus. Dans le doute, ne dessine pas.

LE MOMENT PRÉCIS (v325) : pas un résumé de la réponse — UN instant, le plus fort, figé comme une photo : celui où tout bascule (le pied qui heurte la jambière du héros camouflé, la lame qui sort du fourreau, le regard qui croise un autre). Reste FIDÈLE au texte : qui fait quoi à qui, avec quoi ; qui est caché, camouflé, couché, debout ; qui voit qui. Un héros caché ou déguisé se dessine caché ou déguisé. Recopie dans "extrait" la ou les phrases exactes du texte qui racontent cet instant (en français, 1 à 3 phrases).

QUOI DESSINER : soit une SCÈNE (les personnages en action), soit UN PERSONNAGE en particulier (un héros, un PNJ) — toujours DANS LE DÉCOR du moment, derrière eux (le lieu où la scène se passe, tel que le texte le décrit) ; soit, seulement si le moment n'a personne à montrer, UN LIEU saisissant seul, sans aucun personnage ("sujet": "lieu"). L'illustration est une image de cinéma, en paysage 16:9 : les personnages TOUJOURS sur la MOITIÉ DROITE de l'image ; la moitié gauche reste un décor sobre, calme et peu détaillé (le texte du carnet s'y écrira). Décris concrètement ce que montre l'image, en anglais, en une ou deux phrases (qui, quoi, l'attitude, le décor) — pas d'abstraction, pas de texte dans l'image.

LE NARRATEUR N'APPARAÎT JAMAIS : la réponse est écrite à la première personne par le chroniqueur du groupe (le « je », le « nous »). Ce chroniqueur ne se dessine JAMAIS : ne le décris pas, ne le compte pas, n'écris jamais « the narrator », « I », « me », « we » ni « us » dans la description. « Nous » ne désigne que les héros présents.

DEUX PERSONNAGES AU PLUS (v428) : jamais plus de DEUX figures dans l'image (héros, PNJ et êtres sans nom confondus) — choisis les deux qui portent le moment. Deux est un MAXIMUM, pas un objectif (v451) : quand le moment ne montre qu'UN personnage (quelqu'un parti seul à l'écart, isolé, qui agit sans les autres), dessine-le SEUL ("sujet": "personnage", une seule figure dans "acteurs", "nombre": 1). N'ajoute JAMAIS un héros qui n'est pas physiquement à ses côtés dans ce passage, juste pour remplir l'image. Des plans RAPPROCHÉS et DYNAMIQUES (gros plan, plan rapproché, plan taille en mouvement), des prises de vue originales : contre-plongée, plongée, angle hollandais, par-dessus l'épaule, à travers un premier plan (feuillage, fumée, étincelles), profil en contre-jour, courte focale… Chaque personnage porte TOUT son équipement du moment (armure, vêtements, armes, accessoires), tel que sur son portrait.

PERSONNE D'AUTRE : le croquis ne montre QUE les héros que tu cites, les PNJ que tu cites et, seulement s'ils sont indispensables et décrits dans la réponse, des êtres sans nom (« a wolf », « two guards ») que tu listes dans "autres". Aucun figurant, aucune foule, aucun témoin, aucune silhouette au loin. Indique le nombre total de personnages et de créatures dessinés dans "nombre".

LES HÉROS : cite TOUS ceux qui apparaissent DANS le croquis (leur prénom exact, dans la liste fournie), et dans la description, désigne chacun par son prénom exact (jamais « a warrior », « the adventurers » : « Kaya », « Thorin »). N'ajoute AUCUN personnage anonyme qui ne serait pas dans la réponse du Narrateur.

LA MISE EN SCÈNE : chaque héros de la liste a un identifiant (H1, H2…). Dans "acteurs", liste CHAQUE figure du croquis, une par une, dans l'ordre de gauche à droite : un héros par son identifiant ("id": "H1") et son prénom, un PNJ par son nom ("type": "pnj"), un être sans nom par ce qu'il est ("type": "autre", "nom": "a wolf"). Pour chacune, en anglais : "place" (toujours dans la moitié droite : center-right, right, far right, foreground right, background right), "action" (ce qu'elle fait, sa posture : debout, accroupie, en mouvement, assise…), "expression" (son visage, son émotion). Puis "mise_en_scene", en anglais, comme un directeur artistique de cinéma : le cadrage et l'angle (plan large, plan moyen, contre-plongée, par-dessus l'épaule…), le point focal (où l'œil va d'abord), qui est au premier plan et qui au fond, comment les figures se tiennent l'une par rapport à l'autre, l'objet clé, le décor derrière elles, et la lumière qui donne de la force à l'image (contre-jour, lumière qui accroche les contours…). Une image lisible d'un coup d'œil. Le dessinateur reçoit le portrait de chaque héros et de chaque PNJ connu : il dessine la scène telle que tu la mets en scène.
LES PNJ CONNUS : la liste « LES PNJ DE LA SCÈNE » donne les noms exacts des PNJ présents dont le dessinateur a le portrait ; si l'un d'eux est dans le croquis, écris son nom EXACT (dans "acteurs", "pnj_dans_le_croquis" et "pnj_nommes" avec "present": true).
LES PNJ NOMMÉS : liste les personnages non-joueurs PRÉSENTS dans la scène (v330 : physiquement là, que les héros voient ou à qui ils parlent ; mets "present": true) et désignés par un VRAI nom propre dans la réponse du Narrateur — jamais un nom lu sur un parchemin, une lettre, un sceau ou une inscription, ni entendu dans une rumeur ou un souvenir (alors "present": false) ; un personnage déjà connu sous un autre titre (« Maître Valerius » pour « Valerius ») garde son nom connu (pas les héros, pas « l'aubergiste », pas un nom inventé par un héros pour bluffer), avec leur race (parmi celles du monde, Humain par défaut) et une description physique précise tirée du texte (ou plausible). Indique aussi ceux qui apparaissent dans le croquis.

Réponds UNIQUEMENT en JSON :
{"illustrer": true, "force": 9, "moment": "drôle|dramatique|attachant|lieu", "sujet": "scene|personnage|lieu", "description": "...", "acteurs": [{"id": "H1", "nom": "Kaya", "type": "heros", "place": "center-right", "action": "crouching behind a fallen trunk, one hand raised to stop the others", "expression": "tense, eyes wide"}, {"nom": "Varos", "type": "pnj", "place": "right", "action": "...", "expression": "..."}], "mise_en_scene": "medium shot, slightly low angle; Kaya in the foreground right turned toward Varos, the tavern behind them…", "extrait": "Varos éclate de rire quand Kaya glisse sur l'amphore.", "heros": ["Kaya"], "pnj_dans_le_croquis": ["Varos"], "autres": [], "nombre": 2, "pnj_nommes": [{"nom": "Varos", "present": true, "race": "Humain", "description_physique": "..."}]}
ou {"illustrer": false, "pnj_nommes": [...]}`;

async function demanderAgent(texteJoueurs, texteMJ, pnjConnus) {
    const heros = herosDeLaPartie().map((h, i) => `H${i + 1} = ${h.prenom}${h.genre ? ` (${/f/i.test(h.genre) ? "femme" : "homme"})` : ""}${h.race ? ", " + h.race : ""}${h.classe ? ", " + h.classe : ""}`).join(" ; ");
    // (v428) les PNJ de la scène qui ont leur portrait : l'agent les nomme exactement
    const pnj = [...new Set(Object.values(pnjConnus || {}).filter(p => p && p.Nom_PNJ && p.URL_Cloudinary && p.Statut !== "Mort").map(p => p.Nom_PNJ))];
    const corps = JSON.stringify({
        systemInstruction: { parts: [{ text: PROMPT_AGENT }] },
        contents: [{ role: "user", parts: [{ text: `--- LES HÉROS ---\n${heros || "(aucun)"}\n\n--- LES PNJ DE LA SCÈNE (avec portrait) ---\n${pnj.join(" ; ") || "(aucun)"}\n\n--- LES DERNIERS MESSAGES DES JOUEURS ---\n${texteJoueurs || "(rien)"}\n\n--- LA RÉPONSE DU NARRATEUR ---\n${texteMJ}` }] }],
        generationConfig: { temperature: 0.5, responseMimeType: "application/json" }
    });
    const rep = await window.fetchMistral("illustrateur", corps);
    if (!rep || !rep.ok) throw new Error("MIA_ILLUSTRATEUR : HTTP " + (rep && rep.status));
    const j = await rep.json();
    const texte = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text || "").join("") || "";
    const debut = texte.indexOf("{"), fin = texte.lastIndexOf("}");
    return JSON.parse(debut >= 0 ? texte.slice(debut, fin + 1) : "{}");
}

// ---------------------------------------------------------------------
//  2. L'ILLUSTRATION : gpt-image, un concept art en 16:9 (v346)
// ---------------------------------------------------------------------
// v346 — Nico : « les images vont se mettre en pleine double page ; il faut le
// personnage, et on fait le décor derrière ; on garde le côté cinématographique » ;
// la composition, la zone de texte, la qualité et les contraintes sont les siennes ;
// le style, celui de la base (Cerveau_IA/INST_76839, la création des avatars) — le
// sien en secours si la base ne répond pas.
const STYLE_SECOURS = "Bande dessinée européenne moderne et esthétique d'animation 2D haut de gamme (type Fortiche ou Studio Mir), concept art stylisé dans un univers d'Antiquité fantastique. "
    + "TRAIT : lignes nettes, tranchantes et assurées avec des épaisseurs variées ; contours encrés sombres et marqués pour les sujets au premier plan. "
    + "RENDU ET OMBRAGE : cel-shading sophistiqué combiné à de douces transitions en dégradé ; ombres nettes, géométriques et stylisées ; aplats de couleurs denses et lisses sans bruit visuel. "
    + "ÉCLAIRAGE : éclairage cinématographique très contrasté, fort rim lighting, lumière ambiante diffuse ; séparation très distincte et lisible des plans de profondeur grâce aux valeurs lumineuses. "
    + "FORMES ET DESIGN : réalisme stylisé, proportions anatomiques crédibles et traits du visage très expressifs ; géométrie anguleuse et tranchante dans la découpe des vêtements, des armures, des accessoires et des plis de tissu.";
function consigneIllustration(style, lieu) {
    const compo = lieu
        ? "COMPOSITION ET CADRAGE :\nImage horizontale, format paysage 16:9.\nAucun personnage : le lieu lui-même. Son élément principal est placé sur la moitié droite de l'image, en laissant une large zone libre sur la moitié gauche.\n"
        : "COMPOSITION ET CADRAGE :\nImage horizontale, format paysage 16:9.\n"
          + "Le ou les personnages principaux doivent être positionnés exclusivement sur la moitié droite de l'image, en laissant une large zone libre sur la moitié gauche.\n"
          + "Les personnages peuvent être représentés dans différentes postures naturelles et dynamiques : debout, accroupis, en mouvement, assis ou dans une mise en scène particulière.\n"
          + "Si plusieurs personnages sont présents, les disposer harmonieusement sur la partie droite, sans qu'ils se chevauchent excessivement.\n"
          + "Les personnages doivent être suffisamment grands et détaillés pour être clairement identifiables.\n"
          + "Le décor du moment se tient derrière eux.\n";
    return "Créer une illustration de concept art dans un univers d'Antiquité fantastique (Mythic Ancient Fantasy : Antiquité gréco-romaine et magie — bronze, cuir et lin, casques à cimier, chitons et capes ; jamais d'armure de plates médiévale, jamais d'arbalète ni d'arme à feu).\n\n"
        + compo
        + "Conserver une marge de sécurité sur les quatre côtés de l'image. Aucun élément important ne doit être coupé par les bords.\n\n"
        + "ZONE DE TEXTE :\nLa moitié gauche de l'image doit rester largement dégagée, avec un arrière-plan sobre, peu détaillé et visuellement calme.\n"
        + "Cette zone est destinée à accueillir ultérieurement du texte descriptif.\n"
        + "Éviter les éléments visuels trop contrastés ou complexes dans cette partie. Le décor peut légèrement se prolonger derrière " + (lieu ? "l'élément principal" : "les personnages") + ", mais doit rester discret à gauche.\n\n"
        + "STYLE ARTISTIQUE (directives obligatoires) :\n" + (String(style || "").trim() || STYLE_SECOURS) + "\n\n"
        + "QUALITÉ :\nIllustration de concept art professionnelle, finition soignée, silhouettes lisibles, détails maîtrisés et cohérence visuelle entre " + (lieu ? "les éléments du lieu" : "les personnages et leur environnement") + ".\n\n"
        + "CONTRAINTES :\n"
        + (lieu ? "- Respecter la composition avec l'élément principal à droite.\n" : "- Respecter la composition avec les personnages à droite.\n")
        + "- Conserver une grande zone libre à gauche.\n- Aucun texte, titre, logo ou inscription.\n- Aucun élément important coupé par les bords.\n"
        + "- Conserver une marge périphérique.\n- Format paysage 16:9.\n- Ne pas utiliser de rendu photoréaliste ou de photographie.\n- Conserver une esthétique d'animation 2D haut de gamme.\n\n";
}
window.consigneIllustrationRecit = consigneIllustration;   // (pour les bancs)

// 16:9 pour gpt-image-2 (la taille des bâtiments, ia_master.js) ; les modèles de
// secours n'ont que le 3:2. Le livre cadre l'image sur la double page.
const TAILLES = { "gpt-image-2": "1792x1024" };
const ratioDe = (taille) => { const [w, h] = taille.split("x").map(Number); return +(w / h).toFixed(4); };

function promptIllustrationRecit(prompt, blobs, style, sujet, o = {}) {
    const persos = blobs.filter(b => !b.arme), armes = blobs.filter(b => b.arme);
    const refsTexte = (persos.length ? ` The first ${persos.length} attached reference image${persos.length > 1 ? "s show" : " shows"} the EXACT character${persos.length > 1 ? "s" : ""} to draw, in this order: `
        + persos.map((b, i) => `image ${i + 1} is ${b.nom}${b.qui ? " (" + b.qui + ")" : ""}${b.scene ? " — in the scene: " + b.scene : ""}`).join("; ")
        + ". Each of them must be clearly recognisable as the person in their reference image: same face, hairstyle, hair colour, beard or not, build, "
        + "age, clothing, colours and equipment — in the illustration's style. Do not copy the references' backgrounds or poses: "
        + "pose them as the staging says. "
        + "Do not add any other person than those named here and in the description." : "")
        // (v367, Nico : « rajouter les armes dans la génération des images du RP, donne
        // les armes en référence ») : l'arme de chaque héros, telle qu'en jeu.
        + (armes.length ? ` The next ${armes.length} reference image${armes.length > 1 ? "s are" : " is"} the heroes' WEAPONS, in this order: `
        + armes.map((b, i) => `image ${persos.length + i + 1} is ${b.nom}`).join("; ")
        + ". Each hero carries exactly their own weapon (same shape, materials and colours), held or worn naturally at the right hand-held scale; never draw a weapon as a separate object lying around, and never swap weapons between heroes." : "");
    const mise = (o.miseEnScene ? ` STAGING: ${o.miseEnScene}.` : "")
        + (o.extrait ? ` The moment, exactly as the journal tells it (French; its writer, the "je"/"nous", is never drawn): « ${o.extrait} ». Stay faithful to it: who does what to whom, who hides, who sees whom.` : "");
    const entete = consigneIllustration(style, sujet === "lieu") + (sujet === "lieu"
        ? "Pour ce lieu, privilégie un blanc ivoire lumineux dans les zones claires, sans voile jaune ni sépia. " : "");
    return { entete, texte: `${entete}THE ILLUSTRATION SHOWS: ${prompt}${refsTexte}${mise}` };
}
window.promptIllustrationRecit = promptIllustrationRecit;

async function dessiner(prompt, references, sujet, options) {
    const o = options || {};
    const cles = lireCles();
    // LES RÉFÉRENCES, comme l'avatar rhabillé : le portrait mis en PNG carré sur
    // le blanc (v325 ; imageVersBlobPng), joint dans l'ordre que le texte annonce.
    // (v367) Les personnages d'abord (4 au plus), puis les armes des héros (4 au plus).
    const blobs = [];
    const refs = [...(references || []).filter(r => !r.arme), ...(references || []).filter(r => r.arme)];
    for (const r of refs) {
        if (!r.url || typeof window.imageVersBlobPng !== "function") continue;
        if (blobs.filter(b => !!b.arme === !!r.arme).length >= 4) continue;
        const b = await window.imageVersBlobPng(r.url, "#FFFFFF").catch(() => null);
        if (b) blobs.push({ ...r, blob: b });
        else console.warn(`[MIA_ILLUSTRATEUR] ${r.arme ? "L'image de l'arme" : "Le portrait"} de ${r.nom} est illisible (${r.url}).`);
    }
    // Des héros sans leur image : on ne dessine pas des inconnus à leur place.
    if (o.herosAttendus && blobs.filter(b => b.heros).length < o.herosAttendus) {
        throw new Error(`MIA_ILLUSTRATEUR : ${o.herosAttendus} héros attendus, ${blobs.filter(b => b.heros).length} référence(s) lisible(s) — pas d'illustration`);
    }
    console.log(`🖋️ [MIA_ILLUSTRATEUR] ${blobs.length} référence(s) jointe(s)${blobs.length ? " : " + blobs.map(b => b.nom).join(", ") : ""}.`);
    const style = typeof window.instructionStyleIvalis === "function" ? await window.instructionStyleIvalis().catch(() => "") : "";
    const { entete, texte } = promptIllustrationRecit(prompt, blobs, style, sujet, o);
    console.log(`🖋️ [MIA_ILLUSTRATEUR] La consigne du dessinateur : ${texte.slice(entete.length).trim()}`);
    const modeles = ["gpt-image-2", "gpt-image-1.5", "gpt-image-1"];
    const delais = [5000, 15000, 30000];
    let json = null, taille = "";
    for (const model of modeles) {
        taille = TAILLES[model] || "1536x1024";
        for (let essai = 0; essai < 3 && !json; essai++) {
            let statut = 0, rep = "";
            try {
                let r;
                if (blobs.length) {
                    const form = new FormData();
                    form.append("model", model);
                    form.append("prompt", texte);
                    blobs.forEach((b, i) => form.append("image[]", b.blob, `ref${i + 1}.png`));
                    form.append("n", "1"); form.append("size", TAILLES[model] || "1536x1024"); form.append("quality", R.qualite); form.append("output_format", "png");
                    if (model !== "gpt-image-2") form.append("input_fidelity", "high");
                    r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { "Authorization": "Bearer " + cles.openai }, body: form });
                } else {
                    r = await fetch("https://api.openai.com/v1/images/generations", {
                        method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + cles.openai },
                        body: JSON.stringify({ model, prompt: texte, n: 1, size: TAILLES[model] || "1536x1024", quality: R.qualite, output_format: "png", moderation: "low" })
                    });
                }
                statut = r.status; rep = await r.text();
            } catch (e) { rep = "error code: 1015"; }
            if (statut === 429 || rep.includes("error code: 1015") || rep.includes("Rate Limited")) { await new Promise(ok => setTimeout(ok, delais[essai])); continue; }
            if (statut === 404 || rep.includes("model_not_found") || rep.includes("does not support")) break;
            try { const j = JSON.parse(rep); if (j && j.data && j.data.length) json = j; } catch (e) {}
            break;
        }
        if (json) break;
    }
    if (!json) throw new Error("MIA_ILLUSTRATEUR : aucune image");
    const source = json.data[0].url || ("data:image/png;base64," + json.data[0].b64_json);
    // (v346) Une image pleine, avec son décor : déposée telle quelle.
    const url = typeof window.televerserImageDetoureeIvalis === "function"
        ? await window.televerserImageDetoureeIvalis(source, "Recit/Illustrations", cles, { fond: "aucun" }) : "";
    if (!url) throw new Error("MIA_ILLUSTRATEUR : dépôt impossible");
    return { url, ratio: ratioDe(taille), references: blobs.map(b => b.nom), consigne: texte.slice(entete.length).trim() };
}

// ---------------------------------------------------------------------
//  LES PNJ : ceux de la base, ceux qui manquent
// ---------------------------------------------------------------------
async function fichesPnj(noms, connus) {
    const trouves = {};
    // (ceux qui ont déjà leur portrait suffisent ; les autres, on cherche leur fiche pour la compléter)
    Object.values(connus || {}).forEach(p => { if (p && p.Nom_PNJ && p.URL_Cloudinary) noms.forEach(n => { if (memeNom(n, p.Nom_PNJ)) trouves[n] = { ...p }; }); });
    let restent = noms.filter(n => !trouves[n]);
    // (v330) « Maître Valerius » est Valerius : on le cherche par le cœur de son nom.
    if (restent.length && typeof window.pnjExistantIvalis === "function") {
        const vus = await Promise.all(restent.map(n => window.pnjExistantIvalis(n).catch(() => null)));
        vus.forEach((f, i) => { if (f) trouves[restent[i]] = { ...f }; });
        restent = restent.filter(n => !trouves[n]);
    }
    if (restent.length) {
        try {
            // (le nom exact ; les PNJ de la scène, eux, arrivent par `connus`)
            const snap = await getDocs(query(collection(db, "Monde_PNJ"), where("Nom_PNJ", "in", restent.slice(0, 10))));
            // (v409) Seulement les PNJ de cette partie.
            const deLaPartie = (x) => (typeof window.estDeLaPartiePNJ === "function" ? window.estDeLaPartiePNJ(x) : true);
            snap.forEach(d => { const x = d.data() || {}; if (!deLaPartie(x)) return; restent.forEach(n => { if (memeNom(n, x.Nom_PNJ)) trouves[n] = { ...x, __id: d.id }; }); });
        } catch (e) { console.warn("[MIA_ILLUSTRATEUR] Lecture des PNJ :", e); }
    }
    return trouves;
}
// Un PNJ nommé sans portrait : son portrait, rangé dans sa fiche (créée s'il le faut).
// (v346) Le procédé de l'avatar des héros (ia_master.js : le style de la base, le
// fond magenta détouré, 1024 × 1792) ; le livre le pose en pleine page de droite.
async function portraitDuPnj(p, fiche) {
    const description = (fiche && fiche.Description_Physique) || p.description_physique || "";
    // (v455) Nico : « pour la création des PNJ, s'assurer qu'il gère bien les races » et « le même algo pour le
    // skin des fringues que les personnages » : la race, celle du Grimoire (son nom exact) ; la tenue, celle de
    // sa fiche, sinon une tirée dans les listes des héros (variations_tenues.js).
    let race = (fiche && fiche.Race) || p.race || "Humain";
    if (typeof window.raceDuGrimoirePNJ === "function") race = await window.raceDuGrimoirePNJ(race).catch(() => race);
    const tenue = (fiche && fiche.Tenue) || (typeof window.choisirTenuePNJ === "function" && typeof window.tenuesProposeesPNJ === "function"
        ? window.choisirTenuePNJ("", window.tenuesProposeesPNJ(2)) : null);
    const url = typeof window.portraitPnjFaconAvatar === "function" ? await window.portraitPnjFaconAvatar(description, race, tenue) : "";
    // (Un dépôt manqué rend l'image brute, en data: : elle ne va pas dans la fiche.)
    if (!url || String(url).startsWith("data:")) throw new Error("MIA_ILLUSTRATEUR : pas de portrait");
    const img = { url, ratio: ratioDe("1024x1792") };
    let id = fiche && fiche.__id;
    try {
        if (id) await updateDoc(doc(db, "Monde_PNJ", id), { URL_Cloudinary: img.url, ...(tenue && !(fiche && fiche.Tenue) ? { Tenue: tenue } : {}) });
        else {
            id = `PNJ_${Math.floor(Math.random() * 10000).toString().padStart(4, "0")}_${p.nom.replace(/[^a-zA-Z0-9]/g, "_")}`;
            // (v462) Né dans la scène : dans le lieu du groupe (le Narrateur l'aura parmi les présents), et
            // aussitôt connu de la recherche des PNJ de la partie (pas de double au passage suivant).
            const lieuActuel = (window.PARTIE_DATA && window.PARTIE_DATA.Lieu_Actuel) || "";
            const place = lieuActuel && typeof window.placeDuLieuPNJIvalis === "function" ? await window.placeDuLieuPNJIvalis(lieuActuel).catch(() => null) : null;
            const fichePnj = {
                Nom_PNJ: p.nom, Race: race, Description_Physique: description, URL_Cloudinary: img.url, ...(tenue ? { Tenue: tenue } : {}),
                Statut: "Vivant", Occupation: "", Secret_Mental: "", Style_De_Parole: "", ID_Lieu: (place && place.ID_Lieu) || "", ID_Batiment: (place && place.ID_Batiment) || "",
                Origine: "MIA_ILLUSTRATEUR", ID_Partie: window.ID_PARTIE_COURANTE || "", Cree_Le: Date.now(),
                Version_Creation: Number(window.VERSION_IVALIS) || 0   // (v409) né avec la refonte des PNJ
            };
            await setDoc(doc(db, "Monde_PNJ", id), fichePnj);
            if (typeof window.retenirPnjDeLaPartieIvalis === "function") window.retenirPnjDeLaPartieIvalis({ ...fichePnj, __id: id });
        }
    } catch (e) { console.error("[MIA_ILLUSTRATEUR] La fiche du PNJ :", e); }
    return { Nom: p.nom, Url: img.url, Ratio: img.ratio, Format: "avatar" };
}

// ---------------------------------------------------------------------
//  L'APPEL (ia_master.js, après la réponse du Narrateur)
// ---------------------------------------------------------------------
// `options` : { idMessage, texteMJ, texteJoueurs, pnjConnus, portraitsPoses }.
window.illustrerLeRecit = async function (options) {
    const o = options || {};
    if (!R.actif || !o.idMessage || !o.texteMJ || !aLesCles()) return null;
    // (v326) Les réponses du Narrateur sans croquis, comptées dans les messages de la
    // partie (ia_master.js) : le même compte sur tous les postes. Sinon, ce poste-ci.
    // (Sans compte enregistré sur ce poste : le croquis est permis, mais rien n'est
    // encore forcé — le premier passage compte pour un.)
    const brut = (() => { try { return localStorage.getItem(cleCadence()); } catch (e) { return null; } })();
    const partage = Number.isFinite(o.narrationsSansCroquis);
    const ecart = partage ? o.narrationsSansCroquis + 1 : (brut === null ? 99 : (Number(brut) || 0) + 1);
    const ecartForce = partage ? ecart : (brut === null ? 1 : (Number(brut) || 0) + 1);
    ecrireEcart(ecartForce);
    let avis;
    try { avis = await demanderAgent(o.texteJoueurs || "", o.texteMJ, o.pnjConnus); }
    catch (e) { console.warn("[MIA_ILLUSTRATEUR]", e); avis = { illustrer: false, pnj_nommes: [] }; }
    avis = avis && typeof avis === "object" ? avis : { illustrer: false };
    const ref = doc(db, "Messages_Chat", o.idMessage);
    const resultat = { illustration: null, portraits: [] };

    // LES PNJ NOMMÉS SANS PORTRAIT : en pleine page (au plus deux).
    // (v330) Seulement ceux qui sont LÀ : un nom lu sur un parchemin ne fait pas de portrait.
    // (v529) …et seulement un nom ÉCRIT dans cette narration (pas un prénom inventé), jamais celui d'un héros.
    const ecritIci = (nom) => typeof window.nomCiteDansIvalis === "function" ? window.nomCiteDansIvalis(nom, o.texteMJ || "") : true;
    let nommes = (Array.isArray(avis.pnj_nommes) ? avis.pnj_nommes : []).filter(p => p && p.nom && p.present === true
        && !herosDeLaPartie().some(h => memeNom(h.prenom, p.nom) || (h.nom && memeNom(h.nom, p.nom))) && ecritIci(p.nom));
    // (v417) Un nom de lieu (« Sylvarion ») n'est jamais un PNJ : pas de fiche, pas de portrait.
    if (nommes.length && typeof window.estNomDeLieuIvalis === "function") {
        const lieux = await Promise.all(nommes.map(p => window.estNomDeLieuIvalis(p.nom).catch(() => false)));
        nommes = nommes.filter((p, i) => !lieux[i]);
    }
    const fiches = nommes.length ? await fichesPnj(nommes.map(p => p.nom), o.pnjConnus) : {};
    const sansPortrait = nommes.filter(p => !(fiches[p.nom] && fiches[p.nom].URL_Cloudinary)).slice(0, R.portraitsMax);
    const promessesPortraits = sansPortrait.map(p => portraitDuPnj(p, fiches[p.nom]).catch(e => { console.warn("[MIA_ILLUSTRATEUR] Portrait de " + p.nom, e); return null; }));

    // LE CROQUIS DU MOMENT.
    const croquer = async (a, force) => {
        // (v318) Le chroniqueur du carnet ne se dessine jamais : les phrases de la
        // description qui parlent de lui (ou d'un « I/me/we ») sont retirées.
        a.description = sansLeNarrateur(a.description);
        const refs = [];
        // (v346) Un lieu seul : personne dans l'image.
        const lieu = a.sujet === "lieu";
        const sujet = lieu ? "lieu" : a.sujet === "personnage" ? "personnage" : "scene";
        const acteurs = lieu ? { heros: [], pnj: [], autres: [], perdus: [], scene: {} } : acteursDuCroquis(a, o.texteMJ);
        // (v326) Un héros qu'on ne retrouve pas n'est pas dessiné — ni personne à sa
        // place ; les autres le sont (avant, tout le croquis tombait).
        if (acteurs.perdus.length) console.warn(`[MIA_ILLUSTRATEUR] Héros introuvable(s) dans la partie, laissé(s) hors du croquis : ${acteurs.perdus.join(", ")}.`);
        const heros = acteurs.heros;
        if (acteurs.perdus.length && !heros.length && !acteurs.pnj.length && !acteurs.autres.length) {
            console.warn("[MIA_ILLUSTRATEUR] Plus personne à dessiner : pas de croquis.");
            return null;
        }
        // (v417) Nico : « l'IA d'image du récit n'a pas pris en référence la nouvelle tenue de mon
        // personnage ; donne-lui l'apparence actuelle ». L'avatar du moment (urlCloudinary : la
        // tenue portée, les blessures) d'abord ; le portrait de référence seulement à défaut.
        heros.forEach(h => refs.push({ nom: h.prenom, qui: decrireHeros(h), url: apparenceActuelle(h), heros: true, scene: acteurs.scene[h.prenom] || "" }));
        // (v367) Leurs armes : en image quand l'objet en a une, sinon en mots.
        const enMots = [];
        heros.forEach(h => armesDuHeros(h).forEach(o => {
            if (o.image) refs.push({ nom: `${h.prenom}'s weapon (${o.nom})`, url: o.image, arme: true });
            else enMots.push(`${h.prenom} carries ${o.nom}${o.type ? " (" + o.type + ")" : ""}.`);
        }));
        if (enMots.length) a.description += " " + enMots.join(" ");
        // (v367) Les ennemis du combat, s'ils sont dans l'image : comme sur leurs pions.
        const ennemis = typeof window.ennemisDecritsCombatRP === "function" ? window.ennemisDecritsCombatRP() : [];
        if (ennemis.length && !lieu) {
            const scene = [a.description, a.extrait, ...(acteurs.autres || [])].join(" ");
            let montres = ennemis.filter(x => x.noms.some(n => nommeDans(scene, n)));
            if (!montres.length && (acteurs.autres || []).length) montres = ennemis;
            if (montres.length) a.description += " The enemies in this scene look exactly like this (the same creatures as on the battle map tokens): "
                + montres.slice(0, 3).map(x => `${x.noms.length ? x.noms.join(", ") + ": " : ""}${String(x.description).slice(0, 700)}`).join(" | ");
        }
        // Les héros du croquis se nomment dans la description (le dessinateur
        // relie ainsi chaque prénom à son image).
        const manquants = heros.filter(h => !nommeDans(a.description, h.prenom)).map(h => h.prenom);
        if (manquants.length) a.description += ` (With ${manquants.join(" and ")}.)`;
        // (v428) Nico : « l'IA n'a pas pris le PNJ à côté alors qu'il avait déjà son image ».
        // Un PNJ du croquis se cherche aussi hors des « nommés » de l'agent : les PNJ de la
        // scène, les portraits posés à ce tour, sa fiche dans la base.
        const portraitDe = async (n) => {
            const avecImage = (x) => x && x.URL_Cloudinary && !String(x.URL_Cloudinary).startsWith("data:");
            let f = Object.values(fiches).find(x => avecImage(x) && memeNom(x.Nom_PNJ, n)) || Object.values(o.pnjConnus || {}).find(x => avecImage(x) && memeNom(x.Nom_PNJ, n));
            if (!f) { const pose = (o.portraitsPoses || []).find(x => x && x.Url && memeNom(x.Nom, n)); if (pose) f = { Nom_PNJ: pose.Nom, URL_Cloudinary: pose.Url }; }
            if (!f) { const t = (await fichesPnj([n], {}).catch(() => ({})))[n]; if (avecImage(t)) f = t; }
            return f || null;
        };
        for (const n of acteurs.pnj) {
            const f = await portraitDe(n);
            if (f) refs.push({ nom: f.Nom_PNJ, qui: f.Race || "", url: f.URL_Cloudinary, scene: acteurs.scene[n] || "" });
            else console.warn(`[MIA_ILLUSTRATEUR] Pas de portrait connu pour ${n} : il est décrit en mots.`);
        }
        try {
            // (Un héros qui n'a encore aucun portrait se dit en mots ; celui dont le
            // portrait existe mais ne se lit pas arrête le croquis.)
            const sansImage = heros.filter(h => !apparenceActuelle(h));
            if (sansImage.length) a.description += " " + sansImage.map(h => `${h.prenom} is ${decrireHeros(h) || "an adventurer"}.`).join(" ");
            // (v318) Qui est dessiné, et combien : personne d'autre.
            const noms = [...heros.map(h => h.prenom), ...acteurs.pnj];
            const autres = acteurs.autres.slice(0, 4);
            const nombre = noms.length + autres.length;
            const qui = nombre
                ? ` EXACTLY ${nombre} figure${nombre > 1 ? "s" : ""} in the whole drawing: ${[...noms, ...autres].join(", ")}. No other person or creature anywhere: no narrator, no chronicler, no onlooker, no crowd, no figure in the distance.`
                : " No person at all in the drawing: no narrator, no onlooker, no figure in the distance.";
            const miseEnScene = String(a.mise_en_scene || "").trim();
            const extrait = String(a.extrait || "").replace(/\s+/g, " ").trim().slice(0, 600);
            const img = await dessiner(a.description + qui, refs, sujet, { herosAttendus: heros.length - sansImage.length, miseEnScene, extrait });
            // (v346) Format « double-page » : le livre la pose en fond d'une double page.
            const illustration = { Url: img.url, Ratio: img.ratio, Format: "double-page", Moment: String(a.moment || ""), Sujet: sujet, Le: Date.now(),
                // (v323) Pour vérifier après coup : les portraits joints, la consigne envoyée.
                References: img.references || [], Consigne: String(img.consigne || "").slice(0, 1800), ...(force ? { Force: true } : {}) };
            await updateDoc(ref, { Illustration: illustration });
            ecrireEcart(0);
            console.log(`🖋️ [MIA_ILLUSTRATEUR] Un croquis${force ? " forcé (gros plan)" : ""} (${illustration.Moment}) : ${a.description}`);
            return illustration;
        } catch (e) { console.warn("[MIA_ILLUSTRATEUR] Le croquis :", e); return null; }
    };
    // (v430) Un moment fort seulement : une force de 8 ou plus (un avis sans force reste permis).
    const fort = !(Number.isFinite(Number(avis.force)) && avis.force !== undefined && avis.force !== null) || Number(avis.force) >= (R.forceMin || 8);
    // (v456) Nico : « s'il y a un nouveau PNJ qui se crée avec son image, qu'il n'y ait pas de génération d'image
    // de scène dans le RP ». Un portrait posé à ce tour (par le Narrateur) ou peint ici : pas de croquis, même forcé.
    const nouveauPortrait = (Array.isArray(o.portraitsPoses) && o.portraitsPoses.length > 0) || sansPortrait.length > 0;
    if (nouveauPortrait) console.log(`🖋️ [MIA_ILLUSTRATEUR] Pas de croquis cette fois : un nouveau PNJ a son portrait (${[...(o.portraitsPoses || []).map(p => p.Nom), ...sansPortrait.map(p => p.nom)].join(", ")}).`);
    else if (avis.illustrer && fort && avis.description && ecart >= R.ecart) resultat.illustration = await croquer(avis, false);
    else console.log(`🖋️ [MIA_ILLUSTRATEUR] Pas de croquis cette fois (${!avis.illustrer ? "l'agent n'a pas vu de moment" : !fort ? `moment pas assez fort (${avis.force})` : ecart < R.ecart ? "le dernier est trop récent" : "sans description"}) — ${ecartForce} réponse(s) du Narrateur sans croquis.`);
    // (v326) Nico : « s'il n'y a pas eu de dessin après 3 réponses du MJ, ça force le
    // dessin, sur un gros plan d'un des aventuriers ».
    if (!resultat.illustration && !nouveauPortrait && R.forcerApres > 0 && ecartForce >= R.forcerApres) {
        const gros = grosPlanForce(o.texteMJ);
        if (gros) resultat.illustration = await croquer(gros, true);
    }
    resultat.portraits = (await Promise.all(promessesPortraits)).filter(Boolean);
    if (resultat.portraits.length) {
        // (v408) Après ceux que le tour du Narrateur a déjà posés (ia_master.js), sans les effacer.
        const poses = Array.isArray(o.portraitsPoses) ? o.portraitsPoses : [];
        try { await updateDoc(ref, { Portraits_PNJ: [...poses, ...resultat.portraits] }); } catch (e) { console.error("[MIA_ILLUSTRATEUR] Les portraits :", e); }
        console.log(`🖋️ [MIA_ILLUSTRATEUR] ${resultat.portraits.length} portrait(s) en pleine page : ${resultat.portraits.map(p => p.Nom).join(", ")}`);
    }
    return resultat;
};
