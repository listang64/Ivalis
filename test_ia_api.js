// Essais isolés des clés et du relevé de dépenses de la partie. Aucune relance payante automatique.
export const MODELES = {
    flare: { nom: "GPT 2.5 Flare", cle: "openai", modele: "gpt-image-2.5-flare" },
    sunburst: { nom: "GPT 2.5 Sunburst", cle: "openai", modele: "gpt-image-2.5-sunburst" },
    gpt: { nom: "GPT Image 2", cle: "openai", modele: "gpt-image-2" },
    fast: { nom: "FLUX 3.1 Fast", cle: "flux", modele: "flux-3.1-image" },
    quality: { nom: "FLUX 3.1 Quality", cle: "flux", modele: "flux-3.1-image" },
    nano: { nom: "Nano Banana 3", archive: true, modele: "Nano Banana 3 · Archives" }
};

// Le plan est partagé avec FLUX et peut venir d'un ancien essai en qualité medium.
// Appliquer la qualité de Test IA au seul adaptateur GPT et à son tarif.
const QUALITE_GPT = "low";
export const sceneGPT = { nom: "Scène du récit", taille: "1792x1024" };

// Les noms de la création sont au singulier. Les fiches du Grimoire peuvent
// être au pluriel ou accentuées différemment (Ethéré, Éthérés).
export function racesTest() {
    const cle = nom => nom.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/s$/, "");
    const races = new Map();
    for (const { nom, description } of window.DONNEES_RACES || []) {
        races.set(cle(nom), { nom, physique: description || "", source: "Création" });
    }
    if (!races.has("humain")) races.set("humain", { nom: "Humain", physique: "" });
    for (const fiche of window.RACES_MONDE || []) {
        const nom = String(fiche.Nom || "").trim();
        if (!nom) continue;
        const id = cle(nom.replace(/^(les?|la)\s+/i, "")), jeu = races.get(id);
        const descriptif = String(fiche.Descriptif_Physique || "").trim();
        races.set(id, { nom: jeu?.nom || nom, physique: descriptif || jeu?.physique || "", source: descriptif ? "Grimoire" : jeu?.source });
    }
    return [...races.values()];
}

export function traitsRace(race, physique) {
    return [physique, window.traitsImposesRace?.(race)].filter(Boolean).join("\n");
}

export function plan({ description, race = "Humain", physique = "", tenue, habit, scene, style }) {
    const portrait = window.TAILLE_PORTRAIT_IVALIS || "1024x1792";
    const etape = (nom, taille, ratio, prompt, qualite = "low") =>
        ({ nom, taille, ratio, prompt, qualite });
    const identite = "Personnage de race " + race + ". " + description;
    const anatomie = traitsRace(race, physique);
    const priorite = "Respecte impérativement la morphologie de la race " + race + " décrite ci-dessus. Les traits individuels ne la remplacent pas.";
    const traitsPion = "\nRace du visage sculpté : " + race + ". " + anatomie +
        "\nNe représente que les traits du visage en relief dans le bois du pion, aucun personnage ajouté, aucun corps, aucun texte.";
    const rappel = ["Conserve les traits du personnage de race " + race + " de la première image.", anatomie].filter(Boolean).join("\n");
    const rhabillage = habit ? window.promptAvatarArmure({}) : window.promptTenueDecrite(tenue);
    return [
        etape("Portrait", portrait, "9:16", window.promptPortraitIvalis(identite + "\n" + priorite, style, anatomie)),
        { ...etape("Pion de combat", "1024x1024", "1:1", window.promptPionIvalis("character") + traitsPion, "low"), traitsPion },
        etape("Au camp", "1024x1536", "2:3", promptImageCamp("Héros", "étudier une carte dépliée", true, identite, rappel, "de face")),
        etape("Nouvelle tenue", "1024x1536", "2:3", rhabillage + "\n" + rappel),
        etape(sceneGPT.nom, sceneGPT.taille, "16:9", window.promptIllustrationRecit(scene,
            [{ nom: "Héros", qui: [race, anatomie].filter(Boolean).join(" — ") }], style, "scene").texte)
    ];
}

export function prixGPT(modele, u, etape, refs) {
    const connu = u?.input_tokens != null && u?.output_tokens != null;
    return { usd: window.coutImageUSD(QUALITE_GPT, etape.taille, modele, connu ? u : null, refs),
        estime: !connu || (refs > 0 && u.input_tokens_details?.image_tokens == null) };
}

const lire = blob => new Promise((ok, non) => {
    const lecteur = new FileReader();
    lecteur.onload = () => ok(lecteur.result.split(",")[1]);
    lecteur.onerror = () => non(new Error("Référence illisible."));
    lecteur.readAsDataURL(blob);
});

async function requete(url, signal, headers = {}, body) {
    const r = await fetch(url, {
        method: body ? "POST" : "GET", signal, headers, body,
        credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", ivalisUsage: "test-images"
    });
    if (!r.ok) {
        const raison = { 400: "Paramètres ou modèle refusés", 401: "Clé refusée", 402: "Crédits insuffisants",
            403: "Accès au modèle refusé", 404: "Modèle ou tâche introuvable", 429: "Quota ou limite de débit" };
        // Le corps d’erreur peut contenir des informations sensibles : seule la raison reconnue est reprise.
        const motif = r.status === 403 && globalThis.AGENTS_IA?.raisonRefus(await r.text().catch(() => ""));
        throw Object.assign(new Error(`${raison[r.status] || "Erreur du fournisseur"} (${r.status}).` + (motif ? ` Raison : ${motif}.` : "")), { status: r.status });
    }
    return r;
}

const json = (url, signal, headers, data) =>
    requete(url, signal, { "Content-Type": "application/json", ...headers }, JSON.stringify(data)).then(r => r.json());

function image64(data, mime = "image/png") {
    if (!data || !/^image\/(png|webp|jpeg)$/i.test(mime)) throw new Error("Aucune image exploitable reçue.");
    return new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: mime });
}

async function openai(cle, modele, etape, refs, signal) {
    const headers = { Authorization: "Bearer " + cle };
    const options = { model: modele, prompt: etape.prompt, size: etape.taille,
        n: 1, quality: QUALITE_GPT, output_format: "png" };
    const base = "https://api.openai.com/v1/images/";
    let d;
    if (!refs.length) d = await json(base + "generations", signal, headers, { ...options, moderation: "low" });
    else {
        const form = new FormData();
        for (const [k,v] of Object.entries(options)) form.append(k, v);
        refs.forEach((blob, i) => form.append(etape.nom === "Pion de combat" && refs.length === 1 ? "image" : "image[]", blob, "ref" + i + ".png"));
        d = await (await requete(base + "edits", signal, headers, form)).json();
    }
    return { blob: image64(d.data?.[0]?.b64_json), prix: prixGPT(modele, d.usage, etape, refs.length) };
}

const serveurFlux = "https://ivalis-flux.widelorikeet5.chatgpt.site/v1/flux";

async function appelerFlux(cle, demande, signal) {
    if (!cle) throw new Error("Renseigne ta clé Black Forest Labs.");
    let jeton;
    try { jeton = await window.jetonCompteIvalis?.(); }
    catch { throw new Error("Session Ivalis indisponible. Reconnecte-toi au jeu."); }
    if (!jeton) throw new Error("Reconnecte-toi au jeu avec un compte Ivalis validé.");
    // Requête CORS simple, sans secrets dans l’URL ni redirection vers un autre site.
    const r = await fetch(serveurFlux, {
        method: "POST", signal, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
        body: JSON.stringify({ ...demande, jeton, cle }), ivalisUsage: "test-images"
    });
    if (r.ok && demande.action === "suivi" && /^image\/(png|jpeg|webp)\b/i.test(r.headers.get("Content-Type"))) {
        const prix = r.headers.get("X-Flux-Cost");
        return { blob: await r.blob(), cost: prix ? Number(prix) : undefined };
    }
    const d = await r.json().catch(() => null);
    if (r.ok && d) return d;
    const erreurs = {
        session: "Session expirée ou compte non validé. Reconnecte-toi au jeu.",
        firebase: "Vérification du compte Ivalis indisponible. Ta clé n’a pas été envoyée à Black Forest Labs.",
        connexion: "Black Forest Labs ne répond pas.",
        image: "Image indisponible. Utilise Reprendre pour la récupérer.",
        cle: "Vérifie le format de la clé Black Forest Labs.",
        suivi: "Adresse de suivi FLUX refusée.",
        origine: "Ouvre Test IA depuis le site officiel du jeu.",
        format: "Paramètres FLUX incorrects.", taille: "Les images de référence sont trop volumineuses."
    };
    const bfl = d?.erreur === "bfl";
    const status = bfl ? d.statut : r.status;
    const raison = bfl ? ({
        400: "Paramètres ou modèle refusés.", 401: "Clé Black Forest Labs refusée.",
        402: "Crédits Black Forest Labs insuffisants.", 403: "Accès refusé par Black Forest Labs.",
        404: "Modèle ou tâche FLUX introuvable.", 422: "Paramètres FLUX refusés.",
        429: "Limite de requêtes Black Forest Labs atteinte."
    }[status] || "Erreur Black Forest Labs.") : erreurs[d?.erreur] || "Réponse inattendue du serveur FLUX d’Ivalis.";
    throw Object.assign(new Error(raison + " (" + status + ")"), { status, code: d?.erreur });
}

function raisonFlux(e, signal) {
    if (signal.aborted) return "Délai dépassé.";
    if (e instanceof TypeError) return "Impossible de joindre le serveur FLUX d’Ivalis.";
    return e.message;
}

export async function verifierCleFlux(cle) {
    const signal = AbortSignal.timeout(20000);
    try {
        const d = await appelerFlux(cle, { action: "credits" }, signal);
        if (!d.ok) throw new Error("Vérification FLUX impossible.");
    } catch (e) { throw new Error(raisonFlux(e, signal)); }
}

async function bfl(cle, mode, etape, refs, signal, { credit, commandeCreee }, tache) {
    let phase = "Envoi";
    try {
        // Seul le suivi d’une commande identifiée peut être retenté automatiquement.
        if (!tache.id) {
            const [width, height] = etape.taille.split("x").map(Number);
            const d = await appelerFlux(cle, {
                action: "generer", prompt: etape.prompt, mode, width, height,
                images: refs.length ? await Promise.all(refs.map(lire)) : undefined
            }, signal);
            if (!d.id) throw new Error("Aucun identifiant de commande reçu.");
            Object.assign(tache, { id: d.id, cout: d.cost, suivi: d.polling_url });
            await commandeCreee?.();
        }
        phase = "Suivi";
        let suivi = tache.suivi, echecs = 0, absences = 0;
        while (!signal.aborted) {
            await new Promise(resolve => setTimeout(resolve, 1500));
            let reponse;
            try {
                reponse = await appelerFlux(cle, { action: "suivi", id: tache.id, suivi }, signal);
                echecs = 0;
            } catch (e) {
                if (signal.aborted) throw e;
                if (e.code === "image") phase = "Téléchargement";
                else if (e.status === 404 && ++absences < 6) { suivi = undefined; continue; }
                else if ((e instanceof TypeError || e.status >= 500 || e.code === "suivi") && ++echecs <= 2) {
                    suivi = undefined;
                    continue;
                }
                throw e;
            }
            if (reponse.blob) {
                const cout = tache.cout ?? reponse.cost;
                const prix = Number.isFinite(cout) ? { usd: cout * credit, credits: cout, estime: true } : null;
                return { blob: reponse.blob, prix };
            }
            const etat = reponse.status;
            if (["Pending", "Generating", "Reasoning", "Queued", "Processing"].includes(etat)) continue;
            if (etat === "Task not found" && ++absences < 6) { suivi = undefined; continue; }
            if (["Error", "Failed", "Request Moderated", "Content Moderated"].includes(etat)) delete tache.id;
            throw new Error(etat === "Task not found" ? "Tâche introuvable." : "Génération interrompue.");
        }
        throw new Error("Délai dépassé.");
    } catch (e) {
        const incertain = phase === "Envoi" && (signal.aborted || e instanceof TypeError || e.code === "connexion");
        throw new Error("Black Forest · " + phase + " · " + raisonFlux(e, signal) +
            (incertain ? " Envoi non confirmé. Vérifie tes commandes avant de relancer." : ""));
    }
}

async function fal(cle, mode, etape, refs, signal) {
    const url = "https://fal.run/blackforestlabs/flux-3.1/" + (mode === "fast" ? "fast/" : "") +
        (refs.length ? "edit-image" : "text-to-image");
    const resolution = etape.qualite === "low" ? "1k" : "2k";
    const images = await Promise.all(refs.map(async b => "data:image/png;base64," + await lire(b)));
    const d = await json(url, signal, { Authorization: "Key " + cle }, {
        prompt: etape.prompt, aspect_ratio: etape.ratio, resolution, sync_mode: true, output_format: "png",
        image_urls: images.length ? images : undefined
    });
    const source = d.images?.[0]?.url;
    const match = source?.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
    if (!match && !source?.startsWith("https://")) throw new Error("Image FLUX absente.");
    const blob = match ? image64(match[2], match[1]) : await (await requete(source, signal)).blob();
    const usd = mode === "fast" ? (resolution === "1k" ? .015 : .04) : (resolution === "1k" ? .03 : .06);
    return { blob, prix: { usd, estime: true } };
}

export async function generer(id, cle, config, etape, refs, tache = {}) {
    const controle = new AbortController();
    const attente = setTimeout(() => controle.abort(), 240000);
    const signal = controle.signal;
    try {
        if (MODELES[id]?.cle === "openai") return await openai(cle, MODELES[id].modele, etape, refs, signal);
        if (!MODELES[id] || MODELES[id].archive) throw new Error("Galerie en lecture seule.");
        if (config.flux === "fal") return await fal(cle, id, etape, refs, signal);
        return await bfl(cle, id, etape, refs, signal, config, tache);
    } catch (e) {
        if (signal.aborted && !(MODELES[id].cle === "flux" && config.flux !== "fal")) throw new Error("Délai dépassé. Vérifie la facturation avant de relancer.");
        if (e instanceof TypeError) throw new Error("Connexion impossible. Vérifie le réseau et l’accès depuis le navigateur.");
        throw e;
    } finally { clearTimeout(attente); }
}

// Illustration volontaire du banc de test uniquement, sans lien avec les membres du camp.
const INTEGRATION_DECOR_CAMP = [
    // (v530) Nico : « Thémès : toute une image carrée, avec lui et un camp en fond ; il n'est pas découpé ». « Posé dans un
    // grand décor » faisait dessiner le décor, et « aucune autre couleur » chassait le magenta : plus rien à détourer.
    "INTÉGRATION AU DÉCOR DU CAMP (PRIORITAIRE SUR LE DÉTAIL DU STYLE CI-DESSUS) : le personnage sera ensuite DÉCOUPÉ puis collé dans un décor gravé à hachures grossières qui existe déjà — NE DESSINE PAS CE DÉCOR (ni camp, ni tente, ni feu, ni sol, ni parchemin autour de lui) ; il doit seulement avoir EXACTEMENT LE MÊME TRAIT que ce décor.",
    "— TRAIT : contours à l'encre épais et appuyés ; ombres et volumes faits UNIQUEMENT de hachures parallèles ou croisées LARGES, ESPACÉES ET BIEN VISIBLES (des traits grossiers, comme une gravure sur bois rapide). Pas d'ombrage fin, pas de dégradé, pas de pointillé minuscule, pas de modelé délicat ni de micro-détails : un dessin SIMPLIFIÉ, moins détaillé qu'une illustration fine.",
    "— DENSITÉ D'ENCRE : aussi foncé et contrasté que le décor : des noirs francs dans les ombres, beaucoup d'encre ; jamais pâle, délavé ou grisé. Les parties claires (peau, tissus clairs, cheveux clairs) prennent le beige chaud du parchemin (#E8C994, #D9B47E), jamais du blanc ni du gris clair.",
    "— STRICTEMENT MONOCHROME : seulement l'encre brun-noir (#1B1712, #342A20, #65513A) et les beiges du parchemin (#E8C994, #F2D9AE, #D9B47E, #C79B65). AUCUNE AUTRE COULEUR, pas même pour les tissus, les voiles, les cheveux, les yeux, les bijoux, la magie ou la peau : ni rose, ni violet, ni bleu, ni vert, ni rouge, ni or. Même si l'image de référence est en couleur, tout est traduit en hachures d'encre sur parchemin. Cette règle vaut pour LE PERSONNAGE ; la SEULE exception est le fond, le magenta uni demandé plus bas."
].join("\n");
function promptImageCamp(nom, pose, avecReference, description, trait, orientation) {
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
