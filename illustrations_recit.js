// Les doubles pages du récit représentent uniquement le décor. Les portraits
// de PNJ restent des illustrations individuelles. Test IA peut toujours joindre
// le portrait de référence à son propre essai de scène.
import { db } from "./firebase-config.js?v=2";
import { doc, updateDoc, setDoc, getDocs, collection, query, where } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const R = window.REGLAGES_ILLUSTRATIONS = window.REGLAGES_ILLUSTRATIONS || {
    actif: true,
    ecart: 2,                 // au plus une illustration toutes les N réponses du Narrateur
    qualite: "low",
    portraitsMax: 2,          // portraits pleine page par réponse, au plus
};

const lireCles = () => (typeof window.clesApiIvalis === "function" ? window.clesApiIvalis() : {});
function indisponibilite() {
    if (!lireCles().openai) return "clé OpenAI absente";
    if (!globalThis.IMAGES?.pret?.()) return "dépôt Cloudinary indisponible";
    if (typeof window.fetchMistral !== "function") return "module Mistral absent";
    return "";
}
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
// LA CADENCE : les réponses du Narrateur depuis la dernière illustration (par partie).
const cleCadence = () => "ivalis_illus_ecart_" + (window.ID_PARTIE_COURANTE || "");
const ecrireEcart = (n) => { try { localStorage.setItem(cleCadence(), String(n)); } catch (e) {} };

// ---------------------------------------------------------------------
//  1. LE REGARD : Y A-T-IL UN MOMENT À DESSINER ?
// ---------------------------------------------------------------------
const PROMPT_AGENT = `Tu es l'illustrateur du carnet d'aventures d'Ivalis, un monde d'Antiquité fantastique. Relève les PNJ pour leurs fiches séparées et décide si le décor mérite une double page.
Évalue la force visuelle de la NOUVELLE réponse du Narrateur et renvoie un entier "force" de 0 à 10. Les messages antérieurs et le cadre servent uniquement de contexte.
8 à 10 : découverte saisissante, danger qui surgit, révélation, bascule de l'histoire, affrontement. 7 : nouveau panorama marquant, transformation visible du lieu ou indice matériel important. 0 à 6 : conversation ordinaire, trajet banal, décor inchangé ou déjà décrit sans événement nouveau.
Une scène avec des personnages peut être marquante. Note l'événement avant d'en retirer les personnages pour le dessin.
Dans "description", décris en anglais uniquement l'ENVIRONNEMENT VIDE de cet instant. Traduis l'action par les traces sur les objets, la lumière, la météo, la poussière, l'architecture et le paysage. Aucune personne, créature, silhouette, foule ou action d'un protagoniste. N'inclus ni noms ni citations. Reste fidèle aux éléments matériels du texte. Place le point focal à droite.
LES PNJ NOMMÉS : liste les personnages non-joueurs PRÉSENTS dans la scène (v330 : physiquement là, que les héros voient ou à qui ils parlent ; mets "present": true) et désignés par un VRAI nom propre dans la réponse du Narrateur — jamais un nom lu sur un parchemin, une lettre, un sceau ou une inscription, ni entendu dans une rumeur ou un souvenir (alors "present": false) ; un personnage déjà connu sous un autre titre (« Maître Valerius » pour « Valerius ») garde son nom connu (pas les héros, pas « l'aubergiste », pas un nom inventé par un héros pour bluffer), avec leur race (parmi celles du monde, Humain par défaut) et une description physique précise tirée du texte (ou plausible).

Réponds uniquement en JSON :
{"force":9,"moment":"lieu","description":"An empty marble courtyard at dusk, a cracked mosaic on the right, lamplight on wet paving stones","pnj_nommes":[{"nom":"Varos","present":true,"race":"Humain","description_physique":"..."}]}
Pour une scène ordinaire, par exemple {"force":3,"description":"","pnj_nommes":[]}`;

async function demanderAgent({ texteJoueurs, texteMJ, pnjConnus, decorActuel }, seuil) {
    const heros = herosDeLaPartie().map((h, i) => `H${i + 1} = ${h.prenom}${h.genre ? ` (${/f/i.test(h.genre) ? "femme" : "homme"})` : ""}${h.race ? ", " + h.race : ""}${h.classe ? ", " + h.classe : ""}`).join(" ; ");
    // (v428) les PNJ de la scène qui ont leur portrait : l'agent les nomme exactement
    const pnj = [...new Set(Object.values(pnjConnus || {}).filter(p => p && p.Nom_PNJ && p.URL_Cloudinary && p.Statut !== "Mort").map(p => p.Nom_PNJ))];
    const corps = {
        systemInstruction: { parts: [{ text: PROMPT_AGENT + `\nÀ partir de ${seuil}/10 inclus, fournis toujours la description du décor vide. En dessous, laisse-la vide.` }] },
        contents: [{ role: "user", parts: [{ text: `--- LES HÉROS ---\n${heros || "(aucun)"}\n\n--- LES PNJ DE LA SCÈNE (avec portrait) ---\n${pnj.join(" ; ") || "(aucun)"}\n\n--- CADRE ACTUEL ---\n${decorActuel || "(selon le récit)"}\n\n--- HISTORIQUE RÉCENT ---\n${texteJoueurs || "(rien)"}\n\n--- LA RÉPONSE DU NARRATEUR ---\n${texteMJ}` }] }],
        generationConfig: { responseMimeType: "application/json" }
    };
    let rep = await window.fetchMistral("illustrateur", JSON.stringify(corps));
    // Après un refus HTTP des paramètres, réessayer une fois sans imposer le format à l’API.
    if (rep?.status === 400 || rep?.status === 422) {
        rep = await window.fetchMistral("illustrateur", JSON.stringify({ ...corps, generationConfig: {} }));
    }
    if (!rep || !rep.ok) throw new Error("MIA_ILLUSTRATEUR : HTTP " + (rep && rep.status));
    const j = await rep.json();
    const texte = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text || "").join("") || "";
    const debut = texte.indexOf("{"), fin = texte.lastIndexOf("}");
    let avis;
    try { avis = JSON.parse(texte.slice(debut, fin + 1)); } catch {}
    if (!avis || (avis.force == null && typeof avis.illustrer !== "boolean")) {
        throw new Error("Avis de l’illustrateur incomplet ou illisible");
    }
    return avis;
}

// ---------------------------------------------------------------------
//  2. L'ILLUSTRATION : gpt-image, un concept art en 16:9 (v346)
// ---------------------------------------------------------------------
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
    return (lieu ? "Créer un décor d'Antiquité fantastique gréco-romaine, avec une lumière ivoire dans les zones claires, sans voile jaune ni sépia.\n" :
        "Créer une illustration de concept art dans un univers d'Antiquité fantastique (Mythic Ancient Fantasy : Antiquité gréco-romaine et magie — bronze, cuir et lin, casques à cimier, chitons et capes ; jamais d'armure de plates médiévale, jamais d'arbalète ni d'arme à feu).\n\n")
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
    if (sujet === "lieu") {
        const entete = consigneIllustration(style, true);
        const contrainte = "ABSOLUMENT AUCUN PERSONNAGE. Décor entièrement vide. Ignore toute mention d'habitants, de protagonistes ou d'actions. Aucun humain, héros, PNJ, animal, monstre ou créature, aucune foule, silhouette, ombre portée de personne ni reflet, même minuscule ou en arrière-plan. Aucun texte. Uniquement le décor, les objets et la lumière.";
        return { entete, texte: `${entete}${contrainte}\nDécor à représenter : ${prompt}\n${contrainte}` };
    }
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
    const entete = consigneIllustration(style, false);
    return { entete, texte: `${entete}THE ILLUSTRATION SHOWS: ${prompt}${refsTexte}${mise}` };
}
window.promptIllustrationRecit = promptIllustrationRecit;

// Même source de style et même composition que la scène de Test IA.
window.promptDecorRecit = async function (description) {
    let style;
    try { style = await window.instructionStyleIvalis?.(); } catch { style = STYLE_SECOURS; }
    return promptIllustrationRecit(description, [], style, "lieu").texte;
};

async function dessiner(description) {
    const cles = lireCles();
    const texte = await window.promptDecorRecit(description);
    const modeles = ["gpt-image-2", "gpt-image-1.5", "gpt-image-1"];
    const delais = [5000, 15000, 30000];
    let json = null, taille = "", dernierStatut = 0;
    for (const model of modeles) {
        taille = TAILLES[model] || "1536x1024";
        for (let essai = 0; essai < 3 && !json; essai++) {
            let statut = 0, rep = "";
            try {
                const r = await fetch("https://api.openai.com/v1/images/generations", {
                    method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + cles.openai },
                    body: JSON.stringify({ model, prompt: texte, n: 1, size: taille, quality: R.qualite, output_format: "png", moderation: "low" })
                });
                statut = r.status; rep = await r.text();
            } catch (e) { rep = "error code: 1015"; }
            dernierStatut = statut;
            if (statut === 401 || statut === 403) throw new Error("OpenAI : HTTP " + statut);
            if (statut === 429 || rep.includes("error code: 1015") || rep.includes("Rate Limited")) { await new Promise(ok => setTimeout(ok, delais[essai])); continue; }
            if (statut === 404 || rep.includes("model_not_found") || rep.includes("does not support")) break;
            try { const j = JSON.parse(rep); if (j && j.data && j.data.length) json = j; } catch (e) {}
            break;
        }
        if (json) break;
    }
    if (!json?.data?.[0]?.url && !json?.data?.[0]?.b64_json) throw new Error("OpenAI : aucune image (" + (dernierStatut ? "HTTP " + dernierStatut : "réseau") + ")");
    const source = json.data[0].url || ("data:image/png;base64," + json.data[0].b64_json);
    // (v346) Une image pleine, avec son décor : déposée telle quelle.
    const url = typeof window.televerserImageDetoureeIvalis === "function"
        ? await window.televerserImageDetoureeIvalis(source, "Recit/Illustrations", cles, { fond: "aucun" }) : "";
    if (!url) throw new Error("MIA_ILLUSTRATEUR : dépôt impossible");
    return { url, ratio: ratioDe(taille) };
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
    if (!R.actif || !o.idMessage || !o.texteMJ) return null;
    const manque = indisponibilite();
    if (manque) {
        console.warn("[MIA_ILLUSTRATEUR]", manque);
        return null;
    }
    const brut = (() => { try { return localStorage.getItem(cleCadence()); } catch { return null; } })();
    const partage = Number.isFinite(o.narrationsSansCroquis);
    const premiere = partage ? o.premiereImage === true : brut === null;
    const ecart = (partage ? o.narrationsSansCroquis : Number(brut) || 0) + 1;
    ecrireEcart(o.entreeBatiment ? 0 : ecart);
    // Après trois réponses sans décor, accepter aussi une découverte visuelle
    // marquante. La cadence seule ne déclenche jamais une génération.
    const seuil = R.forceMin ?? (ecart > 3 ? 7 : 8);
    let avis;
    try { avis = await demanderAgent(o, seuil); }
    catch (e) { console.warn("[MIA_ILLUSTRATEUR]", e); return null; }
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
    resultat.portraits = (await Promise.all(sansPortrait.map(p => portraitDuPnj(p, fiches[p.nom])
        .catch(e => { console.warn("[MIA_ILLUSTRATEUR] Portrait de " + p.nom, e); return null; })))).filter(Boolean);

    // Seul un portrait effectivement obtenu réserve la page.
    const description = typeof avis.description === "string" ? avis.description.trim() : "";
    const force = Number(avis.force);
    const fort = avis.force == null ? avis.illustrer === true : force >= seuil && force <= 10;
    const motif = o.entreeBatiment ? "image du bâtiment" :
        o.portraitsPoses?.length || resultat.portraits.length ? "portrait de PNJ" :
        !premiere && ecart < R.ecart ? "illustration récente" :
        !fort || avis.illustrer === false ? "scène non retenue" :
        !description ? "description du décor absente" : "";
    if (motif) {
        console.info("[MIA_ILLUSTRATEUR]", motif, { force, seuil, ecart });
    } else {
        try {
            const img = await dessiner(description);
            const illustration = { Url: img.url, Ratio: img.ratio, Format: "double-page", Moment: String(avis.moment || ""),
                Sujet: "lieu", Le: Date.now(), References: [], Consigne: String(avis.description).slice(0, 1800) };
            await updateDoc(ref, { Illustration: illustration });
            resultat.illustration = illustration;
            ecrireEcart(0);
        } catch (e) { console.warn("[MIA_ILLUSTRATEUR] Décor :", e); }
    }
    if (resultat.portraits.length) {
        // (v408) Après ceux que le tour du Narrateur a déjà posés (ia_master.js), sans les effacer.
        const poses = Array.isArray(o.portraitsPoses) ? o.portraitsPoses : [];
        try { await updateDoc(ref, { Portraits_PNJ: [...poses, ...resultat.portraits] }); } catch (e) { console.error("[MIA_ILLUSTRATEUR] Les portraits :", e); }
        console.log(`🖋️ [MIA_ILLUSTRATEUR] ${resultat.portraits.length} portrait(s) en pleine page : ${resultat.portraits.map(p => p.Nom).join(", ")}`);
    }
    return resultat;
};
