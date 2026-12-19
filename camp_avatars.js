// =========================================================================
//  IVALIS — LES AVATARS DU CAMP (v480)
// =========================================================================
//  (v575) À son arrivée, chaque membre reçoit un seul avatar de camp, à partir
//  de son portrait et de son armure. Les anciennes paires de poses restent valides.
//  Le bouton DEV de renouvellement complet peut toujours refaire les deux poses.
//
//  Une veille s'en charge pour tout le camp : un membre à la fois, sur un poste
//  qui a les clés (OpenAI, Cloudinary), avec un verrou de 10 minutes dans sa
//  fiche (Images_Camp_En_Cours) pour que deux postes ne dessinent pas le même.
//  Images_Camp contient les { url, pose, orientation } et Images_Camp_Armure
//  indique l'armure représentée, dans la fiche du
//  héros (Personnages) ou du PNJ (Monde_PNJ).
//
//  « À la création du compagnon, une IA détermine s'il est au sol (gros ou
//  petit gabarit) ou dans les airs » : Compagnon_Gabarit (MIA_GABARIT), fait
//  par la même veille pour un compagnon qui ne l'a pas encore.
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, getDoc, runTransaction, updateDoc } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import * as CP from "./camp_pur.js?v=36";

const VERROU_MS = 10 * 60 * 1000;
const idPartie = () => window.ID_PARTIE_COURANTE || "";
const peutDessiner = () => typeof window.peutIllustrerLesObjets === "function" && window.peutIllustrerLesObjets()
    && typeof window.hebergerDetoure === "function";

// LE PROMPT : le personnage entier, des pieds à la tête, dans une pose, sur fond magenta.
// (v506) `trait` : ce que son espèce impose (lore_ivalis.js, traitsImposesRace), prioritaire même sur l'image de référence.
// (v517) Nico : « change le style de l'image (on donne toujours les personnages de référence, mais dans ce style) » : la
// gravure à l'encre sur parchemin (style_gravure.js) ; et « un algo pour varier l'orientation » (camp_pur.js).
export const INTEGRATION_DECOR_CAMP = [
    // (v530) Nico : « Thémès : toute une image carrée, avec lui et un camp en fond ; il n'est pas découpé ». « Posé dans un
    // grand décor » faisait dessiner le décor, et « aucune autre couleur » chassait le magenta : plus rien à détourer.
    "INTÉGRATION AU DÉCOR DU CAMP (PRIORITAIRE SUR LE DÉTAIL DU STYLE CI-DESSUS) : le personnage sera ensuite DÉCOUPÉ puis collé dans un décor gravé à hachures grossières qui existe déjà — NE DESSINE PAS CE DÉCOR (ni camp, ni tente, ni feu, ni sol, ni parchemin autour de lui) ; il doit seulement avoir EXACTEMENT LE MÊME TRAIT que ce décor.",
    "— TRAIT : contours à l'encre épais et appuyés ; ombres et volumes faits UNIQUEMENT de hachures parallèles ou croisées LARGES, ESPACÉES ET BIEN VISIBLES (des traits grossiers, comme une gravure sur bois rapide). Pas d'ombrage fin, pas de dégradé, pas de pointillé minuscule, pas de modelé délicat ni de micro-détails : un dessin SIMPLIFIÉ, moins détaillé qu'une illustration fine.",
    "— DENSITÉ D'ENCRE : aussi foncé et contrasté que le décor : des noirs francs dans les ombres, beaucoup d'encre ; jamais pâle, délavé ou grisé. Les parties claires (peau, tissus clairs, cheveux clairs) prennent le beige chaud du parchemin (#E8C994, #D9B47E), jamais du blanc ni du gris clair.",
    "— STRICTEMENT MONOCHROME : seulement l'encre brun-noir (#1B1712, #342A20, #65513A) et les beiges du parchemin (#E8C994, #F2D9AE, #D9B47E, #C79B65). AUCUNE AUTRE COULEUR, pas même pour les tissus, les voiles, les cheveux, les yeux, les bijoux, la magie ou la peau : ni rose, ni violet, ni bleu, ni vert, ni rouge, ni or. Même si l'image de référence est en couleur, tout est traduit en hachures d'encre sur parchemin. Cette règle vaut pour LE PERSONNAGE ; la SEULE exception est le fond, le magenta uni demandé plus bas."
].join("\n");
export function promptImageCamp(nom, pose, avecReference, description, trait, orientation) {
    return [
        avecReference
            ? `La première image de référence est le personnage « ${nom} » : redessine-le À L'IDENTIQUE (même visage, même silhouette, même race, même coiffure, la même tenue), mais dans le style demandé plus bas. S'il y a une seconde image, c'est son armure : il la porte, bas compris.`
            : `Dessine le personnage « ${nom} » : ${description || "un habitant du clan"}.`,
        trait ? `RÈGLE DE L'ESPÈCE (PRIORITAIRE SUR TOUT, MÊME SUR L'IMAGE DE RÉFÉRENCE) : ${trait}` : "",
        `Le personnage est EN ENTIER, DES PIEDS À LA TÊTE (on voit ses pieds), dans une scène de la vie d'un camp nomade : il est en train de ${pose}.`,
        `VUE ET APPUIS : le personnage est vu à hauteur d'homme, ${orientation || "de face"} ; SES DEUX PIEDS SONT À LA MÊME HAUTEUR, posés sur la même ligne horizontale (le même sol plat), jamais l'un plus haut que l'autre ni en contre-plongée.`,
        "Contexte de l'univers : Antique Fantastique (Antiquité magique, mythologie méditerranéenne).",
        typeof window.styleGravure === "function" ? window.styleGravure({ personnages: true, support: false }) : "",
        // (v521) Nico : « les avatars ne s'intègrent pas bien dans l'image du camp, ils font collés : trop détaillés dans
        // leurs ombres, là où le camp a des hachures plus grossières et visibles ; ils sont plus pâles que le fond ; et un
        // avatar a eu de la couleur : surtout aucune couleur autre que celles du fond de page du camp ».
        INTEGRATION_DECOR_CAMP,
        "🛑 RÈGLE TECHNIQUE DÉFINITIVE (PRIORITAIRE SUR TOUT LE RESTE) : le personnage DOIT ÊTRE PLACÉ SUR UN FOND TOTALEMENT MAGENTA FLUO UNI (#FF00FF), d'un bord à l'autre de l'image. Aucun décor, aucun camp, aucun parchemin, aucun cadre, aucun sol, aucune ombre portée, aucun dégradé : le personnage seul, sur le magenta. Les objets de sa pose (une bûche, un seau, une chope…) restent tenus ou posés contre lui. Le fond magenta n'éclaire rien : aucun reflet rose ou violacé sur le personnage. Aucun texte."
    ].filter(Boolean).join("\n");
}

// Un dessin sans référence (un PNJ qui n'a pas encore de portrait, comme Thémès au début).
async function dessinerSansReference(prompt) {
    const cles = window.clesApiObjets();
    for (const model of ["gpt-image-2", "gpt-image-1.5", "gpt-image-1"]) {
        try {
            const rep = await fetch("https://api.openai.com/v1/images/generations", {
                method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + cles.openai },
                body: JSON.stringify({ model, prompt, n: 1, size: "1024x1536", quality: "low", output_format: "png" })
            });
            const texte = await rep.text();
            if (rep.status === 404 || texte.includes("model_not_found")) continue;
            const j = JSON.parse(texte);
            const image = j && j.data && j.data[0];
            if (image) return image.url || ("data:image/png;base64," + image.b64_json);
        } catch (e) { console.warn("[Camp] Dessin sans référence :", e); }
    }
    return "";
}

// (v491) L'image détourée, rognée en haut et en bas au premier pixel visible (les pieds au bord bas de l'image).
export async function rognerHautBas(url) {
    try {
        const img = await new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = ko; i.src = url; });
        const l = img.naturalWidth, h = img.naturalHeight;
        const c = document.createElement("canvas"); c.width = l; c.height = h;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, l, h).data;
        const b = CP.bornesVisibles(l, h, (px, py) => d[(py * l + px) * 4 + 3]);
        return b && (b.haut > 0 || b.bas < h - 1) ? CP.urlRognee(url, l, b) : url;
    } catch (e) { console.warn("[Camp] Le rognage de l'image :", e); return url; }
}

// (v530) UNE IMAGE BIEN DÉTOURÉE : le bord de l'image est transparent (au moins la moitié de ses pixels). Une image carrée,
// décor compris, n'a rien de transparent. Rend true / false, ou null quand on ne peut pas la lire (on ne bloque pas).
export function bordTransparent(l, h, alpha, pas = 8) {
    let vus = 0, vides = 0;
    const voir = (x, y) => { vus++; if (alpha(x, y) < 16) vides++; };
    for (let x = 0; x < l; x += pas) { voir(x, 0); voir(x, h - 1); }
    for (let y = 0; y < h; y += pas) { voir(0, y); voir(l - 1, y); }
    return vus ? vides / vus >= 0.5 : null;
}
export async function estDetouree(url) {
    try {
        const img = await new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = ko; i.src = url; });
        const l = img.naturalWidth, h = img.naturalHeight;
        if (!l || !h) return null;
        const c = document.createElement("canvas"); c.width = l; c.height = h;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, l, h).data;
        return bordTransparent(l, h, (px, py) => d[(py * l + px) * 4 + 3]);
    } catch (e) { return null; }
}
const ESSAIS_DETOURAGE = 2;
// À l'intégration, un seul dessin, même si le détourage échoue.
export async function dessinerImagesCamp(m, alea = Math.random, paire = false) {
    const choisir = liste => liste[Math.floor(alea() * liste.length) % liste.length];
    const poses = paire ? CP.deuxPoses(alea) : [choisir(CP.POSES_CAMP)];
    const orientations = paire ? CP.deuxOrientations(alea) : [choisir(CP.ORIENTATIONS_CAMP)];
    let blobPerso = null, blobArmure = null;
    if (m.reference && typeof window.imageVersBlobPng === "function") blobPerso = await window.imageVersBlobPng(m.reference);
    if (blobPerso && m.armure && m.armure.image) blobArmure = await window.imageVersBlobPng(m.armure.image);
    const images = [];
    for (const [k, pose] of poses.entries()) {
        const prompt = promptImageCamp(m.nom, pose, !!blobPerso, m.description, m.trait, orientations[k]);
        let url = "";
        const essais = paire ? ESSAIS_DETOURAGE : 1;
        for (let essai = 0; essai < essais && !url; essai++) {
            const dessin = blobPerso ? await window.dessinerAvecReferences(blobPerso, blobArmure, prompt) : await dessinerSansReference(prompt);
            if (!dessin) return null;
            const brute = await window.hebergerDetoure(dessin);
            if (!brute) return null;
            if (await estDetouree(brute) === false) {
                console.warn(`[Camp] L'image de ${m.nom} (${pose}) n'est pas détourée (un décor carré) : écartée.`);
                if (typeof window.oublierImages === "function") Promise.resolve(window.oublierImages([brute], "image du camp non détourée")).catch(() => {});
                continue;
            }
            url = brute;
        }
        if (!url) return null;
        images.push({ url: await rognerHautBas(url), pose, orientation: orientations[k] });
    }
    return images;
}

// ---------------------------------------------------------------------
//  LE COMPAGNON : SON GABARIT (MIA_GABARIT)
// ---------------------------------------------------------------------
export async function gabaritDuCompagnon(compagnon) {
    if (typeof window.fetchMistral !== "function" || !window.cleMistral || !window.cleMistral("missions")) return "";
    const consigne = `Tu es MIA_GABARIT. Voici le compagnon animal d'un pisteur : « ${compagnon.nom || ""} » — ${compagnon.description || ""}.
Dis s'il se tient au sol et de GROS gabarit (loup, ours, sanglier, grand félin…), au sol et de PETIT gabarit (renard, chat, furet, chien de petite taille…), ou s'il vit dans les AIRS (rapace, corbeau, chouette…).
Réponds en JSON seul : { "gabarit": "sol_gros" | "sol_petit" | "air" }`;
    const corps = JSON.stringify({ contents: [{ role: "user", parts: [{ text: consigne }] }], generationConfig: { temperature: 0.1, responseMimeType: "application/json" } });
    const rep = await window.fetchMistral("missions", corps);
    const j = await rep.json();
    const g = JSON.parse(j.candidates[0].content.parts[0].text || "{}").gabarit;
    return ["sol_gros", "sol_petit", "air"].includes(g) ? g : "";
}

// ---------------------------------------------------------------------
//  LA VEILLE : un membre du camp à la fois
// ---------------------------------------------------------------------
// Les membres du camp (héros et PNJ) avec de quoi décider s'il faut les dessiner.
async function membresADessiner() {
    const camp = window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null;
    if (!camp) return [];
    const persos = window.PERSOS_JOUEURS_PARTIE || window.PERSOS_PARTIE || [];
    const out = [];
    for (const id of Object.keys(camp.Membres || {})) {
        const h = persos.find(x => x.idPersonnage === id);
        // (v503) Un personnage du camp libre pour tous (sa fiche d'aventurier) reste un PNJ du camp : ses images sont
        // celles de sa fiche de PNJ, comme la page du camp les lit (camp_scene.js).
        if (h && !h.librePourTous) {
            const armure = h.equipArmure && h.equipArmure.nom ? h.equipArmure : null;
            out.push({ id, nom: h.prenom || camp.Membres[id].Nom || "", collection: "Personnages", reference: h.urlPortraitReference || h.urlCloudinary || "",
                       armure, images: h.imagesCamp, essai: h.imagesCampEssai, armureFaite: h.imagesCampArmure, armureActuelle: armure ? (armure.uid || armure.nom) : "", compagnon: h.compagnon || null,
                       trait: typeof window.traitsImposesRace === "function" ? window.traitsImposesRace(h.race) : "" });
            continue;
        }
        const f = await lirePnj(id);
        if (!f) continue;
        out.push({ id, nom: f.Nom_PNJ || camp.Membres[id].Nom || "", collection: "Monde_PNJ", reference: f.URL_Cloudinary || "", armure: null,
                   description: [f.Race, f.Occupation, f.Description_Physique].filter(Boolean).join(", "),
                   trait: typeof window.traitsImposesRace === "function" ? window.traitsImposesRace(f.Race) : "",
                   images: f.Images_Camp, essai: f.Images_Camp_Essai, armureFaite: f.Images_Camp_Armure || "", armureActuelle: "", enCours: f.Images_Camp_En_Cours });
    }
    return out;
}
const cachePnj = new Map();
async function lirePnj(id) {
    const c = cachePnj.get(id);
    if (c && Date.now() - c.le < 30000) return c.f;
    try { const s = await getDoc(doc(db, "Monde_PNJ", id)); const f = s.exists() ? s.data() : null; cachePnj.set(id, { f, le: Date.now() }); return f; }
    catch (e) { return null; }
}
export const oublierPnj = (id) => cachePnj.delete(id);

let occupe = false;
// (v521) `seul` : l'identifiant du seul membre à dessiner (le bouton DEV de Thémès).
export async function veiller(seul = "", refairePaire = false) {
    if (occupe || document.hidden || !idPartie() || !peutDessiner()) return false;
    occupe = true;
    try {
        const membres = await membresADessiner();
        // Le gabarit d'un compagnon qui ne l'a pas encore (un appel de texte, vite fait).
        const sansGabarit = membres.find(m => m.compagnon && !m.compagnon.mort && (m.compagnon.nom || m.compagnon.description) && !m.compagnon.gabarit);
        if (sansGabarit) {
            const g = await gabaritDuCompagnon(sansGabarit.compagnon).catch(() => "");
            if (g) { await updateDoc(doc(db, "Personnages", sansGabarit.id), { Compagnon_Gabarit: g }); sansGabarit.compagnon.gabarit = g; }
        }
        const m = membres.find(x => (!seul || x.id === seul) && !x.essai && CP.imagesCampAFaire(x.images, x.armureFaite, x.armureActuelle) && !(x.enCours && Date.now() - Number(x.enCours) < VERROU_MS));
        if (!m) return false;
        const ref = doc(db, m.collection, m.id);
        // La veille, le recrutement et un second joueur peuvent arriver en même temps.
        // Réserver la fiche à partir de son état réel, avant tout appel de dessin.
        const anciennes = await runTransaction(db, async tx => {
            const s = await tx.get(ref);
            if (!s.exists()) return null;
            const d = s.data();
            if (d.Images_Camp_Essai || !CP.imagesCampAFaire(d.Images_Camp, d.Images_Camp_Armure, m.armureActuelle)) return null;
            if (d.Images_Camp_En_Cours && Date.now() - Number(d.Images_Camp_En_Cours) < VERROU_MS) return null;
            const urls = (Array.isArray(d.Images_Camp) ? d.Images_Camp : []).map(i => i && i.url).filter(Boolean);
            // L'essai initial reste consommé même si l'onglet ferme ou si le détourage échoue.
            // Seule une relance DEV peut alors le réinitialiser.
            tx.update(ref, { Images_Camp_En_Cours: Date.now(), Images_Camp_Essai: !refairePaire && !urls.length });
            return urls;
        });
        if (!anciennes) { oublierPnj(m.id); return false; }
        const paire = refairePaire || anciennes.length >= 2;
        const images = await dessinerImagesCamp(m, Math.random, paire).catch(e => {
            console.error("[Camp] Dessin de " + m.nom, e);
            return null;
        });
        if (!images) {
            await updateDoc(ref, { Images_Camp_En_Cours: 0 });
            oublierPnj(m.id);
            return false;
        }
        await updateDoc(ref, { Images_Camp: images, Images_Camp_Armure: m.armureActuelle || "", Images_Camp_En_Cours: 0, Images_Camp_Essai: false });
        oublierPnj(m.id);
        // Les anciennes (une armure changée) : effacées.
        if (anciennes.length && typeof window.oublierImages === "function") Promise.resolve(window.oublierImages(anciennes, "images du camp refaites")).catch(() => {});
        console.log(`✅ [Camp] ${m.nom} : ${images.map(i => i.pose).join(" ; ")}.`);
        return true;
    } catch (e) { console.error("[Camp] Les images en scène :", e); return false; }
    finally { occupe = false; }
}
setInterval(() => { veiller(); }, 20000);

// ---------------------------------------------------------------------
//  (v491) LE BOUTON DEV : THÉMÈS ET TOUTES LES IMAGES DU CAMP REFAITES
// ---------------------------------------------------------------------
// Nico : « remplace le bouton DEV provisoire par un bouton qui efface les images de camp de Thémès, lui crée un avatar
// qui suit le même modèle qu'un personnage joueur, puis refait ses images de camp ; et qui supprime toutes les images
// de camp des personnages actuels pour les refaire avec les nouvelles directives ». Les images effacées, la veille les
// refait une à une (un membre à la fois, sur un poste qui a les clés).
export async function refaireTout(o = {}) {
    const camp = window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null;
    if (!idPartie() || !camp) { alerte("Aucun camp dans cette partie."); return null; }
    if (!o.sansConfirmer && !(typeof window.confirm === "function" && window.confirm("Refaire l'avatar de Thémès, puis effacer et refaire TOUTES les images du camp ?"))) return null;
    const idT = CP.idThemesDuCamp(camp);
    const membres = await membresADessiner();
    const anciennes = [];
    // 1. Toutes les images du camp effacées (Thémès compris).
    for (const m of membres) {
        (Array.isArray(m.images) ? m.images : []).forEach(i => { if (i && i.url) anciennes.push(i.url); });
        try { await updateDoc(doc(db, m.collection, m.id), { Images_Camp: [], Images_Camp_Armure: "", Images_Camp_En_Cours: 0, Images_Camp_Essai: false }); } catch (e) { console.warn("[Camp] Effacer les images de " + m.nom + " :", e); }
        oublierPnj(m.id);
    }
    if (anciennes.length && typeof window.oublierImages === "function") Promise.resolve(window.oublierImages(anciennes, "images du camp refaites (DEV)")).catch(() => {});
    // 2. L'avatar de Thémès, comme celui d'un personnage joueur (app.js, genererEtStockerPortrait), d'après sa fiche.
    let portrait = "";
    if (idT && typeof window.genererPortraitHeros === "function") {
        const s = await getDoc(doc(db, "Monde_PNJ", idT));
        const f = s.exists() ? s.data() : {};
        portrait = await window.genererPortraitHeros(CP.donneesPortraitThemes(f)).catch(e => { console.error("[Camp] L'avatar de Thémès :", e); return ""; });
        if (portrait) { await updateDoc(doc(db, "Monde_PNJ", idT), { URL_Cloudinary: portrait }); oublierPnj(idT); }
    }
    // 3. La veille refait tout, Thémès d'abord (sa fiche est la première relue).
    setTimeout(() => { veiller(); }, 500);
    alerte(`${portrait ? "Thémès a son avatar. " : "L'avatar de Thémès n'a pas pu être fait (clés OpenAI / Cloudinary ?). "}Les images du camp (${membres.length} membres) sont effacées : elles se refont une à une.`);
    return { portrait, membres: membres.length, effacees: anciennes.length };
}
// (v517) Nico : « dans le camp, dans l'encart DEV, un bouton qui supprime les images actuelles des avatars du camp et en
// recrée deux pour chacun dans le nouveau style ; une liste d'attente, car ça va faire beaucoup de générations d'un
// coup ». Tout est effacé, puis les membres se dessinent l'un après l'autre (la file) ; `suivre` dit où elle en est.
// (v521) Nico : « modifie le bouton refaire image dans DEV, pour qu'il ne change que les deux avatars de Thémès ; on
// fera les tests d'images sur lui » : la file ne compte plus que Thémès.
// (v530) Nico : « refais le bouton DEV pour que quand on clique, ça refasse l'avatar de TOUS les personnages du camp » :
// tous les membres, l'un après l'autre.
let file = null;
export const fileAvatars = () => (file ? { ...file } : null);
export async function refaireAvatarsCamp(o = {}) {
    if (file) return fileAvatars();
    const camp = window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null;
    if (!idPartie() || !camp) { alerte("Aucun camp dans cette partie."); return null; }
    const membres = await membresADessiner();
    if (!membres.length) { alerte("Personne à dessiner au camp."); return null; }
    if (!o.sansConfirmer && !(typeof window.confirm === "function" && window.confirm(`Effacer les avatars des ${membres.length} personnages du camp et les refaire, l'un après l'autre ?`))) return null;
    const anciennes = [];
    for (const m of membres) {
        (Array.isArray(m.images) ? m.images : []).forEach(i => { if (i && i.url) anciennes.push(i.url); });
        try { await updateDoc(doc(db, m.collection, m.id), { Images_Camp: [], Images_Camp_Armure: "", Images_Camp_En_Cours: 0, Images_Camp_Essai: false }); } catch (e) { console.warn("[Camp] Effacer les images de " + m.nom + " :", e); }
        oublierPnj(m.id);
    }
    if (anciennes.length && typeof window.oublierImages === "function") Promise.resolve(window.oublierImages(anciennes, "avatars du camp refaits (DEV)")).catch(() => {});
    file = { total: membres.length, faits: 0, echecs: 0 };
    const suivre = typeof o.suivre === "function" ? o.suivre : () => {};
    suivre(fileAvatars());
    (async () => {
        try {
            for (const m of membres) {
                while (occupe) await new Promise(r => setTimeout(r, 500));
                const ok = await veiller(m.id, true);
                if (ok) file.faits++; else file.echecs++;
                suivre(fileAvatars());
                if (!peutDessiner()) break;
            }
        } finally { const fin = fileAvatars(); file = null; suivre({ ...fin, fini: true }); }
    })();
    return fileAvatars();
}
function alerte(t) { console.log("🏕️ [Camp] " + t); try { if (typeof window.alert === "function") window.alert(t); } catch (e) {} }

window.CAMP_AVATARS = { veiller, dessinerImagesCamp, promptImageCamp, bordTransparent, estDetouree, gabaritDuCompagnon, oublierPnj, rognerHautBas, refaireTout, refaireAvatarsCamp, fileAvatars };
