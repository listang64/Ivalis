import { consignePionFlux, referencePionFlux } from "./pion_flux.js?v=1";
import { lireGalerie, sauverCase, publierCase } from "./galerie_test_ia.js?v=1";
import { lireCles, sauverCles, oublierCles } from "./cles_test_ia.js?v=1";
import { MODELES, plan, generer, verifierCleFlux, racesTest, traitsRace, sceneGPT, prixGPT } from "./test_ia_api.js?v=13";

const ids = Object.keys(MODELES);
const etapes = ["Portrait", "Pion de combat", "Au camp", "Nouvelle tenue", "Scène du récit"];
const signes = [
    "M8 21v-3c0-2 2-2 2-4a5 5 0 1 1 4 0c0 2 2 2 2 4v3M4 21h16M6 4l-2 5 3 6M18 4l2 5-3 6",
    "M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20ZM7 12V9c1-5 9-5 10 0v7l-4 2v-6l4-2M7 10l4 2v6l-4-2Z",
    "M2 19 12 4l10 15H2ZM8 19l4-7 4 7M10 2l4 5m0-5-4 5",
    "M8 3Q12 10 16 3l6 4-3 5-3-2 2 11H6l2-11-3 2-3-5Z M8 13h8M8 16h8",
    "M2 4q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1ZM12 5v15M5 8h4m-4 4h4m6-4h4m-4 4h4"
];
const ico = i => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${signes[i]}"/></svg>`;
const dollars = n => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 5 }).format(n) + " $";
const tests = new Map();
let fenetre, onglet = "reglages", serie, occupe = false, arret = false, message = "";
const $ = s => fenetre.querySelector(s);
const valeur = id => $("#" + id).value.trim();
// (v684) OpenAI : la clé du jeu (Paramètres > Clés API). Seule la clé FLUX se saisit ici.
const cleDe = id => MODELES[id].cle === "openai" ? window.clesApiIvalis().openai : valeur("flux");
const fractions = ["I", "II", "III", "IV", "V"];

// Une clé FLUX enregistrée chez un prestataire ne doit jamais partir chez l’autre.
let stockageEnCours = false, profil, clesSauvees;
let lectureRaces, habitModifie = false;
// (v689) L'onglet « Carte de combat » : le style lu dans Instructions IA (null : pas encore lu) et la dernière carte dessinée.
const carte = { id: "", style: null, enCours: false, etat: "", image: null, sauvegarde: Promise.resolve() };

function remplirRaces(nom = valeur("ia-race") || "Humain") {
    const noms = racesTest().map(r => r.nom);
    if (!noms.includes(nom)) noms.push(nom);
    $("#ia-race").replaceChildren(...noms.map(n => new Option(n,n)));
    $("#ia-race").value = nom;
    apercuRace();
}
function apercuRace() {
    const fiche = racesTest().find(r => r.nom === valeur("ia-race"));
    const texte = fiche && traitsRace(fiche.nom, fiche.physique);
    $("#ia-source-race").textContent = fiche?.source === "Grimoire" ? "Descriptif physique du Grimoire" : "Fiche du Grimoire absente · description de création";
    $("#ia-physique").textContent = texte || "Aucun descriptif disponible. Seul le nom de la race sera transmis.";
}
function saisie() {
    return { race: valeur("ia-race"), description: valeur("ia-prompt"),
        tenue: valeur("ia-tenue"), scene: valeur("ia-scene") };
}
function modifie() {
    if (!serie) return false;
    return habitModifie || Object.entries(saisie()).some(([k,v]) => v !== (serie[k] || "").trim());
}

function profilCourant() {
    return localStorage.getItem("ID_JOUEUR_COURANT") || "hors-compte";
}
function viderChamps() {
    $("#flux").value = "";
    clesSauvees = null;
    $("#ia-etat-flux").textContent = "";
}
async function gererCles(action) {
    if (occupe || stockageEnCours) return;
    const info = $("#ia-info-cles");
    if (action === "oublier" && !confirm("Effacer les clés de Test IA de ce profil sur ce navigateur ?")) return;
    stockageEnCours = true;
    info.textContent = "";
    afficher();
    try {
        if (action === "lire") profil = profilCourant();
        if (profil !== profilCourant()) {
            viderChamps();
            info.textContent = "Le compte a changé. Rouvre Test IA.";
            return;
        }
        if (action === "verifier-flux" && valeur("ia-flux") === "bfl") {
            const etat = $("#ia-etat-flux");
            etat.classList.remove("ia-valide");
            etat.textContent = "Vérification en cours…";
            try {
                await verifierCleFlux(valeur("flux"));
                etat.classList.add("ia-valide");
                etat.textContent = "Clé reconnue par Black Forest Labs. Aucun crédit utilisé.";
            } catch (e) { etat.textContent = e.message; }
            if (profil !== profilCourant()) viderChamps();
        } else if (action === "lire") {
            await restaurer();
            clesSauvees = await lireCles(profil);
            if (!clesSauvees) return;
            if (!(commence("fast") || commence("quality"))) $("#ia-flux").value = clesSauvees.fournisseur;
            $("#flux").value = clesSauvees[valeur("ia-flux")] || "";
            info.textContent = "Clés restaurées depuis ce navigateur.";
        } else if (action === "sauver") {
            const fournisseur = valeur("ia-flux");
            const donnees = { bfl: clesSauvees?.bfl, fal: clesSauvees?.fal, fournisseur, [fournisseur]: valeur("flux") };
            if (!(donnees.bfl || donnees.fal)) {
                info.textContent = "Renseigne une clé FLUX.";
                return;
            }
            await sauverCles(profil, donnees);
            clesSauvees = donnees;
            info.textContent = "Clés enregistrées sur ce navigateur.";
        } else if (action === "oublier") {
            await oublierCles(profil);
            viderChamps();
            info.textContent = "Clés de test effacées de ce navigateur.";
        }
    } catch {
        info.textContent = action === "lire" ? "Stockage local inaccessible. Tu peux saisir tes clés pour cet essai." :
            action === "oublier" ? "Impossible d’effacer les clés enregistrées." : "Enregistrement impossible. Vérifie le stockage du navigateur.";
    } finally {
        stockageEnCours = false;
        afficher();
    }
}

function monter() {
    fenetre = document.createElement("dialog");
    fenetre.id = "essai-ia";
    fenetre.setAttribute("aria-labelledby","ia-titre");
    fenetre.innerHTML = `
    <header><span class="ia-sceau">${ico(4)}</span><div><small>Paramètres d’Ivalis</small><h2 id="ia-titre">Test IA</h2></div>
        <div class="ia-filet"></div><button data-ia="fermer" aria-label="Fermer">×</button></header>
    <nav aria-label="Comparateur d’images">
      <button data-tab="reglages">Paramètres</button>
      ${ids.map(id => `<button data-tab="${id}">${MODELES[id].nom} <small></small></button>`).join("")}
      <button data-tab="carte">Carte de combat</button>
    </nav>
    <main>
    <div class="ia-config">
      <section>
        <h3>Le personnage</h3>
        <p>Chaque modèle utilise ta description et la fiche de la race choisie. Modifier ces réglages prépare un nouvel essai. Tes images restent visibles jusqu’à leur remplacement.</p>
        <fieldset>
          <label>Race du personnage
          <select id="ia-race"><option>Humain</option></select></label>
          <details><summary id="ia-source-race"></summary><p id="ia-physique"></p></details>
          <label>Description du personnage
          <textarea id="ia-prompt" rows="4" maxlength="4000" placeholder="Décris son apparence, ses signes distinctifs et sa tenue…">Une éclaireuse de 32 ans, fine cicatrice au sourcil gauche, regard déterminé. Tunique de lin ivoire, cape bleu nuit et fibule en bronze.</textarea></label>
          <label>Nouvelle tenue
          <input id="ia-tenue" maxlength="600" value="Cuirasse de bronze ciselé, jupe de cuir et cape pourpre"></label>
          <label class="ia-fichier">Ou joindre une tenue de référence
            <input id="ia-habit" type="file" accept="image/png,image/jpeg,image/webp"></label>
          <label>Scène du récit
          <textarea id="ia-scene" rows="2" maxlength="1500">Au crépuscule, le personnage observe les navires depuis les marches d’un temple surplombant le port d’Arcaï.</textarea></label>
          <small id="ia-prix-scene"></small>
        </fieldset>
        <div class="ia-frise">${etapes.map((nom,i) => `<span>${ico(i)}${nom}</span>`).join("")}</div>
      </section>
      <section>
        <h3>Clés de test</h3>
        <p>Enregistre ta clé FLUX uniquement sur un appareil personnel. Sans enregistrement, les modifications sont perdues à la fermeture.</p>
        <p><b>OpenAI · GPT Image 2 et 2.5</b><br><span id="ia-cle-openai"></span></p>
        <div class="ia-flux-entete">
          <label for="flux">FLUX 3.1 · Fast et Quality</label>
          <select id="ia-flux" aria-label="Fournisseur FLUX"><option value="bfl">Black Forest Labs</option><option value="fal">fal.ai</option></select>
        </div>
        <input type="password" id="flux" autocomplete="off" placeholder="Clé Black Forest Labs" spellcheck="false">
        <div id="ia-acces-flux" class="ia-cles">
          <button type="button" data-ia="verifier-flux">Vérifier la clé FLUX</button>
          <small>Facultatif et gratuit</small>
          <small id="ia-etat-flux" role="status"></small>
          <small>Tu peux lancer Fast ou Quality directement. Le serveur du jeu transmet ta clé à Black Forest Labs sans la conserver.</small>
        </div>
        <div class="ia-cles">
          <button type="button" class="ia-lancer" data-ia="sauver">Enregistrer sur ce navigateur</button>
          <button type="button" data-ia="oublier">Effacer les clés</button>
        </div>
        <p id="ia-info-cles" aria-live="polite"></p>
        <details><summary>Formats et tarifs en dollars HT</summary>
          <p>GPT Image utilise la qualité Low pour les cinq images. GPT Image et FLUX via Black Forest Labs reprennent les dimensions du jeu. Avec fal.ai, les cinq images sont en 1K. Les qualités propres à OpenAI ne sont pas transposables.</p>
          <p>Calcul selon les unités reçues, sinon estimation indiquée. Tarifs standard du catalogue LiteLLM. Les éventuels changements de janvier 2027 restent à confirmer.</p>
          <p><a href="https://developers.openai.com/api/docs/pricing" target="_blank" rel="noreferrer">OpenAI</a> · 5 / 8 / 30 $ par million de tokens de texte entrant, image entrante et image sortante.</p>
          <p><a href="https://fal.ai/models/blackforestlabs/flux-3.1/text-to-image" target="_blank" rel="noreferrer">fal.ai</a> · 1K. Fast 0,015 $. Quality 0,03 $.</p>
          <p>Pour simuler une hausse annoncée sur ton compte, indique le pourcentage ci-dessous. Le calcul se met à jour sans lancer de génération.</p>
          <div class="ia-taux">${["OpenAI","FLUX"].map((nom,i) => `<label>${nom} (%)<input type="number" step="any" min="0" max="1000" value="0" id="taux-${["openai","flux"][i]}"></label>`).join("")}</div>
          <label>Prix du crédit <a href="https://docs.bfl.ai/" target="_blank" rel="noreferrer">Black Forest Labs</a> en USD
          <input id="ia-credit" type="number" step="any" min="0.000001" value="0.01"></label>
        </details>
      </section>
    </div>
    <section class="ia-galerie" hidden></section>
    <div class="ia-carte" hidden>
      <section>
        <h3>La scène</h3>
        <p>Dans une partie, le jeu écrit cette description d’après le récit. Ici, décris le lieu que tu veux essayer.</p>
        <textarea id="ia-scene-carte" rows="6" maxlength="6000" aria-label="Description de la scène">Une clairière au cœur d’une forêt ancienne, au crépuscule. Au centre, un petit temple de marbre en ruine : quatre colonnes encore debout et des blocs effondrés. Au nord, un ruisseau peu profond coule d’ouest en est, franchi par un pont de pierre étroit. À l’est, des rochers moussus et des troncs couchés. Au sud, un sentier de terre entre dans la clairière. À l’ouest, des broussailles épaisses.</textarea>
        <h3>Le style</h3>
        <p>C’est le vrai style du jeu. Si tu le changes, il s’enregistre aussitôt et sert aux prochains combats de toutes les parties.</p>
        <p id="ia-etat-style" role="status"></p>
        <textarea id="ia-style-carte" rows="12" aria-label="Style des cartes de combat" disabled></textarea>
      </section>
      <section>
        <h3>La carte</h3>
        <div class="ia-image"></div>
        <div class="ia-cout"></div>
      </section>
    </div>
    </main>
    <footer><div role="status" aria-live="polite"></div><button data-ia="vider">Nouvel essai</button>
    <button class="ia-lancer" data-ia="lancer"></button></footer>
    <dialog class="ia-zoom" aria-label="Illustration agrandie"><img alt=""><nav aria-label="Comparer cette illustration"></nav><button data-ia="reduire" aria-label="Fermer l’image">×</button></dialog>`;
    document.body.append(fenetre);
    fenetre.addEventListener("click", agir);
    fenetre.addEventListener("cancel", e => {
        if (e.target === fenetre) { e.preventDefault(); fermer(); }
    });
    fenetre.addEventListener("keydown", e => e.stopPropagation());
    fenetre.addEventListener("change", e => { if (e.target.id === "ia-style-carte") enregistrerStyleCarte(); });
    fenetre.addEventListener("input", e => {
        if (e.target.id === "ia-race") apercuRace();
        if (e.target.id === "ia-flux") {
            $("#flux").value = clesSauvees?.[valeur("ia-flux")] || "";
            afficherFournisseurFlux();
        }
        if (e.target.id === "flux" || e.target.id === "ia-flux") $("#ia-etat-flux").textContent = "";
        if (e.target.id === "flux" || e.target.id === "ia-flux") $("#ia-info-cles").textContent = "";
        if (e.target.id === "ia-habit") {
            habitModifie = true;
            $("#ia-tenue").disabled = !!e.target.files.length;
        }
        message = "";
        pied();
    });
}

function fermer() {
    if (stockageEnCours) return;
    enregistrerStyleCarte();
    if (occupe) {
        arret = true;
        message = "Arrêt après la requête en cours.";
        pied();
        return;
    }
    viderChamps();
    fenetre.close();
}
async function vider() {
    if (occupe || stockageEnCours || !confirm("Préparer un nouvel essai ? Les images restent visibles jusqu’à leur remplacement." +
        (ids.some(reprendre) ? " Le suivi des commandes en attente sera abandonné." : ""))) return;
    for (const lot of tests.values()) for (const r of lot) if (r) {
        delete r.erreur;
        delete r.tache;
    }
    serie = null;
    $("#ia-tenue").disabled = !!$("#ia-habit").files.length;
    message = "";
    stockageEnCours = true;
    changer("reglages");
    await garder();
    stockageEnCours = false;
    afficher();
}
function changer(id) {
    onglet = id;
    for (const b of fenetre.querySelectorAll("[data-tab]")) b.setAttribute("aria-pressed", b.dataset.tab === id);
    const bouton = $('[data-tab="'+id+'"]');
    bouton.closest("nav").scrollLeft = bouton.offsetLeft - (bouton.closest("nav").clientWidth - bouton.offsetWidth)/2;
    $(".ia-config").hidden = id !== "reglages";
    $(".ia-galerie").hidden = id === "reglages" || id === "carte";
    $(".ia-carte").hidden = id !== "carte";
    if (id === "carte") chargerStyleCarte();
    $("main").scrollTop = 0;
    afficher();
}
function tarif(id, resultat) {
    const prix = resultat?.prix;
    if (!prix) return null;
    if (MODELES[id].archive) return prix;
    const taux = $("#taux-" + MODELES[id].cle);
    const hausse = taux.validity.valid ? Number(taux.value) / 100 : 0;
    const usd = prix.credits != null ? prix.credits * (Number(valeur("ia-credit")) > 0 ? Number(valeur("ia-credit")) : .01) : prix.usd;
    return { ...prix, usd: usd * (1 + hausse), estime: prix.estime || hausse > 0, hausse };
}
function montant(prix) {
    return prix ? (prix.estime ? "≈ " : "") + dollars(prix.usd) + (prix.hausse ? " (simulation)" : "") : "Prix indisponible";
}
let profilGalerie, alerteStockage = "";
const termine = r => r?.url && serie && r.essai === serie.uuid;
const reprendre = id => (tests.get(id) || []).some(r => r?.tache?.id);
const commence = id => fait(id) || reprendre(id);
const fait = id => (tests.get(id) || []).filter(termine).length;
function blocageImage(id, i) {
    if (!MODELES[id] || !Number.isInteger(i) || !etapes[i]) return "Image inconnue.";
    const lot = tests.get(id);
    if (MODELES[id].archive) return "Galerie en lecture seule.";
    if (!cleDe(id)) return MODELES[id].cle === "openai" ? "Renseigne la clé OpenAI du jeu dans Paramètres > Clés API." : "Renseigne la clé du modèle dans Paramètres.";
    if (lot?.[i]?.tache?.id) return "";
    if (reprendre(id)) return "Reprends la commande en attente avant de lancer une autre image.";
    if (i !== 0 && !lot?.[0]?.url) return "Génère d’abord le portrait.";
    return "";
}
function cibles() {
    const nouvelleSerie = modifie();
    const choix = (onglet === "reglages" ? ids : [onglet]).filter(id => !MODELES[id].archive && cleDe(id) && (nouvelleSerie || fait(id) < 5 || reprendre(id)));
    return choix.some(reprendre) ? choix.filter(reprendre) : choix;
}

async function garder(id, i) {
    try { await sauverCase(profilGalerie, serie, id, i, tests.get(id)?.[i]); }
    catch { alerteStockage = "Stockage local indisponible. Télécharge les résultats avant de quitter."; }
}

async function synchroniser(id, i, r) {
    if (!r.blob || r.cloud || profilGalerie !== profilCourant()) return;
    try {
        await publierCase(r);
        if (r.cloud) await garder(id, i);
    } catch { /* La copie locale sera renvoyée à la réouverture. */ }
}

async function restaurer() {
    if (profilGalerie !== profil) {
        for (const lot of tests.values()) for (const r of lot) if (r?.url) URL.revokeObjectURL(r.url);
        tests.clear();
        serie = null;
        alerteStockage = "";
        profilGalerie = profil;
        for (const id of ["ia-prompt", "ia-tenue", "ia-scene"]) $("#" + id).value = $("#" + id).defaultValue;
        habitModifie = false;
        remplirRaces("Humain");
        $("#ia-habit").value = "";
        $("#ia-tenue").disabled = false;
        $("#ia-flux").value = "bfl";
        let cases;
        try { cases = await lireGalerie(profil); }
        catch { alerteStockage = "Galerie locale inaccessible."; return; }
        serie = cases.find(c => c.serie)?.serie;
        if (serie) {
            if (!serie.race) {
                serie.race = "Humain";
                // L’ancien modèle de texte imposait le mot « humaine » même après un changement de race.
                if (serie.description === "Une éclaireuse humaine de 32 ans, peau hâlée, cheveux noirs tressés, yeux verts et fine cicatrice au sourcil gauche. Tunique de lin ivoire, cape bleu nuit et fibule en bronze.")
                    serie.description = serie.description.replace("éclaireuse humaine", "éclaireuse");
            }
            remplirRaces(serie.race);
            $("#ia-prompt").value = serie.description;
            $("#ia-tenue").disabled = !!serie.habit;
            $("#ia-tenue").value = serie.tenue;
            $("#ia-scene").value = serie.scene;
            $("#ia-flux").value = serie.flux;
        }
        for (const r of cases) {
            if (!ids.includes(r.id)) continue;
            if (r.blob) r.url = URL.createObjectURL(r.blob);
            if (r.tache && (!serie || r.essaiCommande !== serie.uuid)) delete r.tache;
            if (r.tache) r.erreur = "Commande Black Forest à reprendre.";
            if (!tests.has(r.id)) tests.set(r.id, []);
            tests.get(r.id)[r.i] = r;
        }
    }
    for (const [id, lot] of tests) for (const [i, r] of lot.entries())
        if (r?.blob && !r.cloud) await synchroniser(id, i, r);
}

function afficherImage(img, r) {
    if (r.cloud) img.onerror = () => { img.onerror = null; img.src = r.url; };
    img.src = r.cloud || r.url;
}
function nombreImages(liste) {
    return modifie() ? liste.length * etapes.length : liste.reduce((n,id) => n + etapes.length - fait(id), 0);
}
const texteCarte = () => valeur("ia-scene-carte") && valeur("ia-style-carte");
function etatStyle(texte) { $("#ia-etat-style").textContent = texte; }
async function chargerStyleCarte() {
    const champ = $("#ia-style-carte");
    // Un texte que l'enregistrement a refusé reste à l'écran.
    if (carte.style !== null && champ.value !== carte.style) return;
    champ.disabled = true;
    etatStyle("Lecture du style…");
    try {
        await carte.sauvegarde;
        const lu = await window.ESSAI_CARTE.lireStyle();
        carte.id = lu.id;
        champ.value = lu.texte;
        carte.style = champ.value;
        champ.disabled = false;
        etatStyle("");
    } catch { etatStyle("Style du jeu illisible. Vérifie ta connexion, puis rouvre cet onglet."); }
    pied();
}
function enregistrerStyleCarte() {
    return carte.sauvegarde = carte.sauvegarde.then(async () => {
        const texte = $("#ia-style-carte").value;
        if (carte.style === null || texte === carte.style) return;
        if (!texte.trim()) { etatStyle("Le style est vide : le jeu garde l’ancien."); return; }
        etatStyle("Enregistrement…");
        try {
            carte.id = await window.ESSAI_CARTE.enregistrerStyle(carte.id, texte);
            carte.style = texte;
            etatStyle("Enregistré. Les prochains combats utilisent ce style.");
        } catch { etatStyle("Enregistrement impossible : le jeu garde l’ancien style."); }
    });
}
async function dessinerCarte() {
    if (carte.enCours || !texteCarte()) return;
    const style = valeur("ia-style-carte"), scene = valeur("ia-scene-carte");
    carte.enCours = true;
    carte.etat = "";
    afficher();
    $(".ia-carte .ia-image").scrollIntoView({ block: "nearest" });
    try {
        await enregistrerStyleCarte();
        carte.image = await window.ESSAI_CARTE.dessiner(style, scene);
    } catch (e) { carte.etat = e.message; }
    carte.enCours = false;
    afficher();
}
const nomReglage = (modele, qualite) => window.AGENTS_IA.MODELES.image[modele] + " · qualité " + window.AGENTS_IA.EFFORTS.image[qualite].toLowerCase();
function afficherCarte() {
    const cadre = $(".ia-carte .ia-image"), legende = $(".ia-carte .ia-cout"), im = carte.image;
    cadre.classList.toggle("ia-attente", carte.enCours);
    legende.classList.toggle("ia-echec", !!carte.etat);
    if (im && !carte.enCours) {
        cadre.innerHTML = '<button data-ia="zoom-carte"><img alt="Carte de combat"></button>';
        cadre.querySelector("img").src = im.url;
    } else cadre.innerHTML = ico(4);
    legende.textContent = carte.etat || (carte.enCours ? "Dessin en cours…" : im ? nomReglage(im.model, im.quality) + " · " + dollars(im.prix) : "En attente");
    if (im && !carte.enCours) {
        const lien = document.createElement("a");
        lien.href = im.url; lien.download = "carte-de-combat.png"; lien.textContent = "Télécharger";
        legende.append(" ", lien);
    }
}
function piedCarte() {
    const { modele, effort } = window.AGENTS_IA.lire("image-carte"), cle = window.clesApiIvalis().openai;
    const bouton = $('[data-ia="lancer"]');
    bouton.hidden = false;
    bouton.disabled = carte.enCours || !cle || !texteCarte();
    bouton.textContent = carte.enCours ? "Dessin en cours…" : "Générer la carte";
    $('[data-ia="vider"]').hidden = true;
    $('footer [role="status"]').textContent = occupe ? message : !cle ? "Renseigne la clé OpenAI du jeu dans Paramètres > Clés API."
        : nomReglage(modele, effort) + " (Réglages des IA) · ≈ " + dollars(window.coutImageUSD(effort, window.ESSAI_CARTE.taille, modele));
}
function pied() {
    if (onglet === "carte") return piedCarte();
    if (window.coutImageUSD) {
        const prix = ids.filter(id => MODELES[id].cle === "openai").map(id =>
            MODELES[id].nom + " " + montant(tarif(id, { prix: prixGPT(MODELES[id].modele, null, sceneGPT, 1) })));
        $("#ia-prix-scene").textContent = "GPT Image · Les 5 images en Low. Scène avec le portrait en référence, HT · " + prix.join(" · ");
    }
    const liste = cibles();
    const nombre = nombreImages(liste);
    const bouton = $('[data-ia="lancer"]');
    const archive = MODELES[onglet]?.archive;
    bouton.hidden = archive && !occupe;
    bouton.disabled = stockageEnCours || (occupe ? arret : !liste.length);
    bouton.textContent = occupe ? (arret ? "Arrêt demandé" : "Arrêter après cette image")
        : liste.some(reprendre) ? "Reprendre" : nombre ? `Générer ${nombre} image${nombre > 1 ? "s" : ""}` : "Générer";
    $('[data-ia="vider"]').hidden = !serie || occupe || !!archive;
    if (archive) { $('footer [role="status"]').textContent = "Archives · Consultation et téléchargement uniquement."; return; }
    const modeles = onglet === "reglages" ? ids.filter(id => !MODELES[id].archive && cleDe(id)) : [onglet];
    const essaiTermine = !modifie() && modeles.length > 0 && modeles.every(id => fait(id) === 5);
    const aide = onglet === "reglages" ? "Renseigne au moins une clé pour commencer." : MODELES[onglet].cle === "openai" ? "Renseigne la clé OpenAI du jeu dans Paramètres > Clés API." : "Ajoute la clé dans Paramètres.";
    $('footer [role="status"]').textContent = alerteStockage || message || (liste.some(reprendre) ? "Récupération uniquement · Aucune nouvelle commande." : nombre ?
        `${liste.length} modèle${liste.length > 1 ? "s" : ""} · Générations payantes · ${modifie() ? "Nouvel essai avec tes modifications." : "5 images par modèle."}` :
        essaiTermine ? "« Régénérer » refait une image. « Nouvel essai » prépare une série complète." : aide);
}

function afficherFournisseurFlux() {
    const bfl = valeur("ia-flux") === "bfl";
    $("#ia-acces-flux").hidden = !bfl;
    $("#flux").placeholder = bfl ? "Clé Black Forest Labs" : "Clé fal.ai";
}

function afficher() {
    for (const id of ids) {
        const tab = $('[data-tab="'+id+'"] small');
        if (MODELES[id].archive) {
            tab.parentElement.hidden = !tests.get(id)?.some(r => r?.url);
            tab.textContent = " · Archives";
            continue;
        }
        const disponibles = serie ? fait(id) : (tests.get(id) || []).filter(r => r?.url).length;
        tab.textContent = tests.has(id) ? disponibles + "/5" : "";
    }
    $("#ia-cle-openai").textContent = window.clesApiIvalis().openai ? "La clé du jeu est utilisée." : "Aucune clé. Renseigne-la dans Paramètres > Clés API.";
    afficherFournisseurFlux();
    $("fieldset").disabled = occupe || stockageEnCours || ids.some(reprendre);
    for (const el of fenetre.querySelectorAll(".ia-config input, .ia-config select")) {
        if (el.closest("fieldset")) continue;
        const fige = el.id === "ia-flux" && (commence("fast") || commence("quality"));
        el.disabled = occupe || stockageEnCours || fige;
    }
    for (const b of fenetre.querySelectorAll(".ia-cles button")) b.disabled = occupe || stockageEnCours;
    $('[data-ia="fermer"]').disabled = stockageEnCours;
    if (onglet === "carte") afficherCarte();
    else if (onglet !== "reglages") galerie();
    pied();
}

function galerie() {
    const id = onglet, lot = tests.get(id) || [];
    const visibles = lot.filter(r => r?.url);
    const couts = visibles.map(r => tarif(id,r)).filter(Boolean);
    const total = couts.reduce((s,r) => s + r.usd, 0);
    const cfg = config();
    const nom = MODELES[id].cle !== "flux" ? MODELES[id].modele :
        (cfg.flux === "fal" ? "fal.ai" : "Black Forest Labs") + " · " + id;
    const g = $(".ia-galerie");
    g.innerHTML = `<div class="ia-bilan"><h3></h3><span></span></div>
        <div class="ia-grille">${etapes.map((titre,i) => `<article>
          <h4>${fractions[i]} <b>${titre}</b></h4>
          <div class="ia-image"></div><div class="ia-cout"></div><small></small>
        </article>`).join("")}</div>
        <p>« Régénérer » remplace uniquement l’image choisie avec les réglages actuels. Les autres illustrations utilisent le portrait de cet onglet comme référence. Le total correspond aux images affichées, en dollars hors taxes. Le signe ≈ indique une estimation.</p>`;
    if (MODELES[id].archive) g.querySelector("p").textContent = "Ces images sont conservées sur ce navigateur. Clique pour les comparer en grand.";
    g.querySelector("h3").textContent = nom + (MODELES[id].cle === "openai" ? " · Low" : "");
    g.querySelector(".ia-bilan span").textContent = couts.length
        ? (couts.length < visibles.length ? "Sous-total " : "Total affiché ") + (couts.some(r => r.estime) ? "≈ " : "") + dollars(total) : "5 illustrations";
    g.querySelectorAll("article").forEach((a,i) => {
        const r = lot[i], cadre = a.querySelector(".ia-image");
        if (r?.url) {
            cadre.innerHTML = `<button data-zoom="${i}"><img alt="${etapes[i]}"></button>`;
            const img = cadre.querySelector("img");
            afficherImage(img, r);
            img.onload = () => { a.querySelector("small").textContent = img.naturalWidth + " × " + img.naturalHeight; };
            a.querySelector(".ia-cout").textContent = montant(tarif(id,r)) + (r.prix?.credits != null ? " · " + r.prix.credits + " crédits" : "");
            const lien = document.createElement("a");
            lien.href = r.url; lien.download = id + "-" + (i+1) + "." + r.extension;
            lien.textContent = "Télécharger";
            a.append(lien);
            const info = document.createElement("div");
            info.textContent = r.erreur || (r.enCours ? "Remplacement en cours…" : [
                !termine(r) && "Essai précédent", !r.cloud && "Copie locale", r.fournisseur === "fal" && "fal.ai",
                r.fournisseur === "bfl" && "Black Forest Labs"].filter(Boolean).join(" · "));
            if (r.erreur) info.className = "ia-echec";
            a.append(info);
        } else {
            cadre.innerHTML = ico(i);
            const statut = a.querySelector(".ia-cout");
            statut.textContent = r?.erreur || (r?.enCours ? "Dessin en cours…" : "En attente");
            if (r?.enCours) cadre.classList.add("ia-attente");
            if (r?.erreur) statut.classList.add("ia-echec");
        }
        const b = document.createElement("button");
        b.type = "button";
        if (MODELES[id].archive) return;
        b.dataset.ia = "image";
        b.dataset.index = i;
        b.textContent = r?.tache?.id ? "Reprendre" : r?.url ? "Régénérer" : "Générer";
        b.setAttribute("aria-label", b.textContent + " · " + etapes[i]);
        const blocage = blocageImage(id, i);
        b.disabled = occupe || stockageEnCours || !!blocage;
        b.title = blocage || (r?.tache?.id ? "Récupérer la commande existante" : "Une seule génération payante");
        a.append(b);
    });
}

function config() {
    return { flux: valeur("ia-flux"), credit: Number(valeur("ia-credit")) };
}
async function preparer() {
    const habit = $("#ia-habit").files[0];
    const cfg = { ...config(), ...saisie(), uuid: crypto.randomUUID() };
    if (!habitModifie && serie?.habit) cfg.habit = serie.habit;
    if (!valeur("ia-prompt") || !valeur("ia-scene") || (!habit && !cfg.habit && !valeur("ia-tenue")))
        throw new Error("Complète les descriptions dans Paramètres.");
    if (cfg.flux === "bfl" && !(cfg.credit > 0)) throw new Error("Vérifie le prix d’un crédit.");
    if (habit) {
        if (!["image/png","image/jpeg","image/webp"].includes(habit.type)) throw new Error("Utilise un fichier PNG, JPEG ou WebP.");
        const url = URL.createObjectURL(habit);
        try {
            const image = new Image();
            image.src = url;
            await image.decode();
            cfg.habit = await window.imageVersBlobPng(url);
            if (!cfg.habit) throw new Error();
        } catch { throw new Error("La tenue de référence est illisible."); }
        finally { URL.revokeObjectURL(url); }
    }
    await lectureRaces;
    const fiche = racesTest().find(r => r.nom === cfg.race);
    if (!fiche) throw new Error("Choisis une race disponible dans le Grimoire.");
    cfg.etapes = plan({ ...cfg, physique: fiche.physique, style: await window.instructionStyleIvalis() });
    return cfg;
}

async function illustrer(id, lot, i) {
    const refs = [];
    // Adapter aussi les essais déjà enregistrés avec l’ancienne consigne.
    const pionFlux = i === 1 && MODELES[id].cle === "flux";
    let etape = pionFlux ? { ...serie.etapes[i], prompt: consignePionFlux + (serie.etapes[i].traitsPion || "") } : serie.etapes[i];
    if (i && !lot[i].tache.id) {
        const png = pionFlux ? await referencePionFlux(lot[0].url)
            : await window.imageVersBlobPng(lot[0].url, i === 4 ? "#FFFFFF" : "#FF00FF");
        if (!png) throw new Error("Portrait illisible.");
        refs.push(png);
        if (i === 3 && serie.habit) refs.push(serie.habit);
    }
    // (v697) L'image de référence de la race part avec son descriptif, comme en jeu.
    const imageRace = !lot[i].tache.id && await window.imageDeRace?.(serie.race);
    if (imageRace) {
        refs.push(imageRace);
        etape = { ...etape, prompt: etape.prompt + "\n\n" + window.consigneImageRace(serie.race, refs.length) };
    }
    const { blob, prix } = await generer(id, cleDe(id), { ...serie,
        commandeCreee: () => garder(id, i) }, etape, refs, lot[i].tache);
    if (!/^image\/(png|webp|jpeg)$/i.test(blob.type)) throw new Error("Format d’image inattendu.");
    const source = URL.createObjectURL(blob);
    try {
        const img = new Image();
        img.src = source;
        await img.decode();
        const final = i === 4 ? source : await window.detourerFondMagenta(source);
        if (final === source) return { blob, url: source, prix, extension: blob.type.split("/")[1] };
        const detouree = await (await fetch(final)).blob();
        URL.revokeObjectURL(source);
        return { blob: detouree, url: URL.createObjectURL(detouree), prix, extension: "png" };
    } catch {
        URL.revokeObjectURL(source);
        throw new Error("Image reçue illisible. Vérifie la facturation.");
    }
}

async function lancer(index = null) {
    if (occupe) { arret = true; pied(); return; }
    if (stockageEnCours || profilCourant() !== profil) return;
    const individuelle = index !== null;
    if (individuelle && blocageImage(onglet, index)) return;
    const liste = individuelle ? [onglet] : cibles();
    if (!liste.length) return;
    const reprise = individuelle ? !!tests.get(onglet)?.[index]?.tache?.id : liste.some(reprendre);
    const nombre = individuelle ? 1 : nombreImages(liste);
    const modeles = liste.map(id => MODELES[id].nom);
    if (individuelle && !reprise) {
        const remplacement = tests.get(onglet)?.[index]?.url;
        const action = remplacement ? "Régénérer" : "Générer";
        const detail = remplacement ? " La nouvelle image remplacera celle de la galerie et de Cloudinary." : "";
        if (!confirm(action + " uniquement « " + etapes[index] + " » avec " + modeles[0] +
            " et les réglages actuels ? Une seule génération payante." + detail + " Les autres images seront conservées.")) return;
    } else if (!reprise && !confirm((modifie() ? "Nouvel essai avec tes modifications. " : "") + "Lancer " + nombre + (nombre === 1 ? " génération payante" : " générations payantes") +
        " ?\n" + modeles.join(" · ") + "\nLes références seront envoyées aux fournisseurs sélectionnés. Les nouvelles images remplaceront les précédentes dans la galerie et sur Cloudinary.")) return;
    occupe = true;
    arret = false;
    message = "Préparation des références…";
    afficher();
    try {
        // Une relance à l’unité conserve les quatre autres cases de l’essai, même
        // après édition de la tenue ou de la scène. Un lot modifié démarre un nouvel essai.
        // Relire les traits même si la galerie a enregistré les anciennes consignes.
        const memeSerie = serie && (individuelle || !modifie());
        const prochaine = reprise ? { ...serie, ...config() } : await preparer();
        if (memeSerie) prochaine.uuid = serie.uuid;
        serie = prochaine;
        habitModifie = false;
        let erreurs = 0, echecBfl = "";
        for (const id of liste) {
            if (arret || profilCourant() !== profil) break;
            const bfl = MODELES[id].cle === "flux" && serie.flux === "bfl";
            if (bfl && echecBfl && !reprise) continue;
            const lot = tests.get(id) || [];
            tests.set(id, lot);
            if (!individuelle && id === liste[0]) changer(id);
            const indices = individuelle ? [index] : etapes.keys();
            for (const i of indices) {
                if (arret) break;
                if (!individuelle && (reprise ? !lot[i]?.tache?.id : termine(lot[i]))) continue;
                if (profilCourant() !== profil) break;
                message = MODELES[id].nom + " · " + etapes[i] + " · " + (i+1) + "/5";
                const ancien = lot[i];
                const tache = ancien?.tache || {};
                lot[i] = { ...ancien, tache, enCours: true, erreur: "" };
                afficher();
                try {
                    const image = await illustrer(id, lot, i);
                    lot[i] = { ...image, emplacement: ancien?.emplacement || crypto.randomUUID(),
                        essai: serie.uuid, fournisseur: MODELES[id].cle === "flux" ? serie.flux : id };
                    if (ancien?.url) URL.revokeObjectURL(ancien.url);
                    await garder(id, i);
                    await synchroniser(id, i, lot[i]);
                } catch (e) {
                    lot[i] = { ...ancien, tache, erreur: e.message };
                    erreurs++;
                    if (bfl) {
                        echecBfl = e.message;
                        await garder(id, i);
                        break;
                    }
                    if (!i) break;
                }
            }
        }
        message = arret ? "Essai arrêté. Les images terminées sont conservées." :
            erreurs ? (ids.some(reprendre) ? "Reprendre récupère la commande existante sans nouvel achat." :
                echecBfl || "Certaines images ont échoué. Vérifie les coûts avant de relancer les images manquantes.") : "";
    } catch (e) {
        message = e instanceof TypeError ? "Accès au modèle impossible. Vérifie tes réglages." : e.message;
    } finally {
        if (!ids.some(commence)) { serie = null; await garder(); }
        occupe = false;
        afficher();
    }
}
function agrandir(i, actif) {
    const grand = $(".ia-zoom");
    const visuel = grand.querySelector("img");
    visuel.onerror = null;
    afficherImage(visuel, tests.get(actif)[i]);
    visuel.alt = etapes[i] + " · " + MODELES[actif].nom;
    const nav = grand.querySelector("nav");
    nav.replaceChildren();
    for (const id of ids) {
        const r = tests.get(id)?.[i];
        if (!r?.url) continue;
        const b = document.createElement("button");
        b.dataset.zoom = i;
        b.dataset.modele = id;
        b.setAttribute("aria-pressed", id === actif);
        b.textContent = MODELES[id].nom + " · " + montant(tarif(id,r));
        nav.append(b);
    }
    if (!grand.open) grand.showModal();
    nav.querySelector('[aria-pressed="true"]').focus();
}

function agir(e) {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.tab) changer(b.dataset.tab);
    if (b.dataset.zoom != null) agrandir(Number(b.dataset.zoom), b.dataset.modele || onglet);
    if (b.dataset.ia === "reduire") $(".ia-zoom").close();
    if (b.dataset.ia === "fermer") fermer();
    if (["sauver", "oublier", "verifier-flux"].includes(b.dataset.ia)) gererCles(b.dataset.ia);
    if (b.dataset.ia === "vider") vider();
    if (b.dataset.ia === "lancer") onglet === "carte" ? dessinerCarte() : lancer();
    if (b.dataset.ia === "zoom-carte") {
        const visuel = $(".ia-zoom img");
        visuel.onerror = null;
        visuel.src = carte.image.url;
        visuel.alt = "Carte de combat";
        $(".ia-zoom nav").replaceChildren();
        $(".ia-zoom").showModal();
    }
    if (b.dataset.ia === "image") lancer(Number(b.dataset.index));
}

window.ouvrirTestIA = () => {
    if (!fenetre) monter();
    if (fenetre.open) return;
    message = "";
    remplirRaces();
    lectureRaces = Promise.resolve().then(() => window.chargerRacesDuMonde?.()).catch(() => {}).then(() => remplirRaces());
    fenetre.showModal();
    changer("reglages");
    gererCles("lire");
};
