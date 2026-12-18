// Essais isolés des clés et du relevé de dépenses de la partie. Aucune relance payante automatique.
export const MODELES = {
    gpt: { nom: "GPT Image", cle: "openai", modele: "gpt-image-2" },
    fast: { nom: "FLUX 3.1 Fast", cle: "flux", modele: "flux-3.1-image" },
    quality: { nom: "FLUX 3.1 Quality", cle: "flux", modele: "flux-3.1-image" },
    nano: { nom: "Nano Banana", cle: "google", modele: "gemini-3-pro-image" }
};

export function plan({ description, tenue, habit, scene, style }) {
    const portrait = window.TAILLE_PORTRAIT_IVALIS || "1024x1792";
    const etape = (nom, taille, ratio, prompt, qualite = "medium") =>
        ({ nom, taille, ratio, prompt, qualite });
    return [
        etape("Portrait", portrait, "9:16", window.promptPortraitIvalis(description, style)),
        etape("Pion de combat", "1024x1024", "1:1", window.promptPionIvalis("character"), "low"),
        etape("Au camp", "1024x1536", "2:3", window.CAMP_AVATARS.promptImageCamp("Héros", "étudier une carte dépliée", true, "", "", "de face")),
        etape("Nouvelle tenue", "1024x1536", "2:3", habit ? window.promptAvatarArmure({}) : window.promptTenueDecrite(tenue)),
        etape("Scène du récit", "1792x1024", "16:9", window.promptIllustrationRecit(scene, [{ nom: "Héros" }], style, "scene").texte)
    ];
}

// Catalogue LiteLLM 1.114.1, tarifs standard USD hors taxes. Les montants ne sont pas des factures.
// Google facture aussi la sortie texte et les tokens de raisonnement.
export const TARIFS = {
    "gemini-3-pro-image": [2, 120, 12, 0.134],
    "gemini-nano-banana-2.1": [1.5, 30, 7.5, 0.0336]
};
export function prixGoogle(u, modele) {
    const t = TARIFS[modele];
    if (!t) return null;
    const images = u?.candidatesTokensDetails?.filter(d => d.modality === "IMAGE")
        .reduce((n, d) => n + d.tokenCount, 0);
    const texte = Math.max(0, (u?.candidatesTokenCount || 0) - (images || u?.candidatesTokenCount || 0));
    const cout = ((u?.promptTokenCount || 0) * t[0] + (texte + (u?.thoughtsTokenCount || 0)) * t[2]) / 1e6;
    return { usd: cout + (images ? images * t[1] / 1e6 : t[3]), estime: !images || !u?.promptTokenCount };
}
export function prixGPT(u, etape, refs) {
    const connu = u?.input_tokens != null && u?.output_tokens != null;
    return { usd: window.coutImageUSD(etape.qualite, etape.taille, "gpt-image-2", connu ? u : null, refs),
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
        // Le corps d’erreur peut contenir des informations sensibles.
        throw new Error(`${raison[r.status] || "Erreur du fournisseur"} (${r.status}).`);
    }
    return r;
}

const json = (url, signal, headers, data) =>
    requete(url, signal, { "Content-Type": "application/json", ...headers }, JSON.stringify(data)).then(r => r.json());

function image64(data, mime = "image/png") {
    if (!data || !/^image\/(png|webp|jpeg)$/i.test(mime)) throw new Error("Aucune image exploitable reçue.");
    return new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: mime });
}

async function openai(cle, etape, refs, signal) {
    const headers = { Authorization: "Bearer " + cle };
    const options = { model: MODELES.gpt.modele, prompt: etape.prompt, size: etape.taille,
        n: 1, quality: etape.qualite, output_format: "png" };
    const base = "https://api.openai.com/v1/images/";
    let d;
    if (!refs.length) d = await json(base + "generations", signal, headers, { ...options, moderation: "low" });
    else {
        const form = new FormData();
        for (const [k,v] of Object.entries(options)) form.append(k, v);
        refs.forEach((blob, i) => form.append(etape.qualite === "low" ? "image" : "image[]", blob, "ref" + i + ".png"));
        d = await (await requete(base + "edits", signal, headers, form)).json();
    }
    return { blob: image64(d.data?.[0]?.b64_json), prix: prixGPT(d.usage, etape, refs.length) };
}

// Le nom commercial peut arriver avant son identifiant public. Ne jamais substituer un autre modèle.
export async function chercherNanoBanana3(cle) {
    const controle = new AbortController();
    const attente = setTimeout(() => controle.abort(), 20000);
    try {
        const url = new URL("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000");
        do {
            const rep = await requete(url.href, controle.signal, { "x-goog-api-key": cle });
            const d = await rep.json();
            const trouve = d.models?.find(m => [m.displayName, m.name].some(n =>
                /(?:^|[^a-z])nano[ _-]*banana[ _-]*3(?:$|[ _-]+preview$)/i.test(n || "")));
            if (trouve?.name) return trouve.name.replace(/^models\//, "");
            if (!d.nextPageToken) break;
            url.searchParams.set("pageToken", d.nextPageToken);
        } while (!controle.signal.aborted);
        throw new Error("Nano Banana 3 introuvable pour cette clé. Vérifie le modèle dans Paramètres.");
    } finally { clearTimeout(attente); }
}

async function google(cle, modele, etape, refs, signal) {
    if (!/^[\w.-]+$/.test(modele)) throw new Error("Identifiant Google invalide.");
    const parts = [{ text: etape.prompt }];
    for (const ref of refs) parts.push({ inlineData: { mimeType: "image/png", data: await lire(ref) } });
    const d = await json("https://generativelanguage.googleapis.com/v1beta/models/" + modele + ":generateContent",
        signal, { "x-goog-api-key": cle }, { contents: [{ role: "user", parts }],
            generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: etape.ratio, imageSize: "1K" } } });
    const img = d.candidates?.[0]?.content?.parts?.find(p => !p.thought && p.inlineData)?.inlineData;
    return { blob: image64(img?.data, img?.mimeType), prix: prixGoogle(d.usageMetadata, modele) };
}

async function bfl(cle, mode, etape, refs, signal, credit) {
    const headers = { "x-key": cle };
    const [width, height] = etape.taille.split("x").map(Number);
    const d = await json("https://api.bfl.ai/v1/flux-3.1-image", signal, headers, {
        prompt: etape.prompt, mode, width, height, output_format: "png",
        images: refs.length ? await Promise.all(refs.map(lire)) : undefined
    });
    if (!d.id) throw new Error("La tâche FLUX n’a pas été créée.");
    const url = new URL(d.polling_url || "https://api.bfl.ai/v1/get_result");
    if (url.protocol !== "https:" || !url.hostname.endsWith(".bfl.ai") || url.port || url.username || url.password)
        throw new Error("Adresse de suivi FLUX refusée.");
    if (!url.searchParams.has("id")) url.searchParams.set("id", d.id);
    while (!signal.aborted) {
        await new Promise(resolve => setTimeout(resolve, 1500));
        const reponse = await (await requete(url.href, signal, headers)).json();
        const etat = reponse.status || reponse.state;
        if (["Pending", "Generating", "Reasoning", "Task not found"].includes(etat)) continue;
        const source = reponse.result?.sample;
        if (etat !== "Ready" || !source?.startsWith("https://")) throw new Error("FLUX a interrompu la génération.");
        // Le lien de téléchargement signé ne reçoit jamais la clé.
        const blob = await (await requete(source, signal)).blob();
        const cout = d.cost ?? reponse.cost;
        return { blob, prix: Number.isFinite(cout) ? { usd: cout * credit, credits: cout, estime: true } : null };
    }
    throw new Error("Délai FLUX dépassé.");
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

export async function generer(id, cle, config, etape, refs) {
    const controle = new AbortController();
    const attente = setTimeout(() => controle.abort(), 240000);
    const signal = controle.signal;
    try {
        if (id === "gpt") return await openai(cle, etape, refs, signal);
        if (id === "nano") return await google(cle, config.google, etape, refs, signal);
        if (config.flux === "fal") return await fal(cle, id, etape, refs, signal);
        return await bfl(cle, id, etape, refs, signal, config.credit);
    } catch (e) {
        if (signal.aborted) throw new Error("Délai dépassé. Vérifie la facturation avant de relancer.");
        if (e instanceof TypeError) throw new Error("Connexion impossible. Vérifie le réseau et l’accès depuis le navigateur.");
        throw e;
    } finally { clearTimeout(attente); }
}
